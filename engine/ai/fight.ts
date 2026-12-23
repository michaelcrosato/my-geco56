// Blows and shots: who may attack when, how it is announced, and what makes it fair.
import { armsLength } from './space'
import { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { clamp } from '../core/math'
import type { Ai } from './ai'
import type { Brain } from './brain'
import { knock, swing } from './body'
import { fairness } from '../kit/fair'

/** Those who are after the same target take turns, and spread out around it while they wait. */
export class Ring {
  private on = new Map<Brain, boolean>(); private waiting = new Map<Brain, { since: number; at: number; shot: boolean }>(); private last = [-9, -9]
  constructor(readonly ai: Ai, readonly target: Entity) {}
  /** How many may attack at once. */
  room(b: Brain) { return this.ai.most ?? (eyes(b.target) && b.def.start !== 'shoot' ? 1 : undefined) ?? (b.skill < 0.35 ? 1 : b.skill < 0.75 ? 2 : 3) }
  /** Blows and shots have turns of their own, so archers do not wait for swordsmen. */
  ask(b: Brain, shot = false): boolean {
    const now = this.ai.g.time, k = shot ? 1 : 0; if (this.on.has(b)) return true
    let w = this.waiting.get(b); if (!w || now - w.at > 0.6) this.waiting.set(b, w = { since: now, at: now, shot }); w.at = now
    let busy = 0; for (const [x, s] of this.on) if (!x.on || x.target !== this.target) this.on.delete(x); else if (s === shot) busy++
    if (busy >= this.room(b) || !b.ready || now - this.last[k] < (shot ? 0.8 : 1) - 0.65 * b.skill) return false
    const waited = now - w.since, far = b.dist
    // The nearest first, and those the player can see before those behind their back; but nobody waits for ever.
    for (const [x, v] of this.waiting) if (x !== b && v.shot === shot && !this.on.has(x) && x.on && now - v.at < 0.6 && waited < 2.6 && x.ready) { if (x.watched && !b.watched) return false; if (x.watched === b.watched && x.dist < far - 0.8) return false }
    if (!b.watched && waited < 1.2) return false
    this.on.set(b, shot); this.waiting.delete(b); this.last[k] = now; return true
  }
  leave(b: Brain) { this.on.delete(b); this.waiting.delete(b) }
  private near: Brain[] = []; private angles: number[] = []; private seen = -1
  /** Who stands around the target, and where. Looked up ten times a second for all of them together. */
  private look() {
    const T = this.target.pos, now = this.ai.g.clock.tick; if (now - this.seen < 6 && now >= this.seen) return; this.seen = now; this.near.length = this.angles.length = 0
    for (const x of this.ai.brains) { if (!x.on || x.target !== this.target || x.level !== 'alert') continue; const dx = x.e.pos.x - T.x, dz = x.e.pos.z - T.z; if (dx * dx + dz * dz < 81) { this.near.push(x); this.angles.push(Math.atan2(dx, dz)) } }
  }
  /** Which way round to go to stand where there is most room: above 0 to the left, below 0 to the right, near 0 when it is well spread. */
  side(b: Brain): number {
    this.look(); const T = this.target.pos, a = Math.atan2(b.e.pos.x - T.x, b.e.pos.z - T.z); let left = 1.8, right = 1.8
    for (let i = 0; i < this.near.length; i++) if (this.near[i] !== b) { const d = wrap(this.angles[i] - a); if (d >= 0) left = Math.min(left, d); if (d <= 0) right = Math.min(right, -d) }
    return left - right
  }
  private lands: number[] = []
  /** A free moment for a blow, at the wanted time or a little later: two at once cannot be dodged. Nothing when that moment is taken too; then it has to go on waiting. */
  slot(at: number): number | undefined { this.lands = this.lands.filter((t) => t > this.ai.g.time - 0.7); for (let i = 0; i < 2; i++, at += 0.15) if (!this.lands.some((t) => Math.abs(t - at) < (eyes(this.target) ? 0.7 : 0.3))) { this.lands.push(at); return at } return undefined }
}
const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI }

/** Seconds of warning: longer for beginners and when it comes from behind the player's back. */
/** Through one's own eyes one sees less and turns slower: there is always time for a step back. */
/** @internal The shortest warning: what comes from outside the view needs time to turn round. */
export const least = (b: Brain, seen = 0.25) => !eyes(b.target) ? 0.25 : b.watched ? seen : Math.max(seen, fairness(b.g)?.sign ?? 0.5)
const eyes = (T: any) => T?.player?.camera.mode === 'first'
const warning = (b: Brain, seconds: number) => Math.max(least(b, seconds >= 0.25 ? 0.5 : 0.25), seconds * (1.3 - 0.6 * b.skill) * (b.watched ? 1 : 1.7))

/** One blow. A character swings with its own strike(); anything else leans back, lunges and hits what is in front of it. */
export function strike(ai: Ai, b: Brain, T: any, o: Record<string, any>): boolean {
  const g = ai.g, e = b.e as any, O = b.o, now = g.time, damage = o.damage ?? O.damage, range = o.range ?? O.range, push = o.push ?? O.push, rest = (o.recover ?? 0.35) + (1 - b.skill) * 0.35, at = ai.ring(T).slot(now + warning(b, o.windup ?? O.windup)); if (at === undefined) return false; let lands = at - now
  if (typeof e.strike === 'function' && !O.onAttack) {
    const more = { ...O.strike, ...o.strike }; if (!(lands = swing(e, { move: o.move ?? more.move ?? 'attack', lands, rest, damage, range: range + armsLength(e, T), push, arc: o.arc ?? 1.5, more, target: T, later: (s, fn) => b.after(s, fn) }))) return false
    b.act = { hit: now + lands, until: now + lands + rest, done: false, run: () => e.emit('attack', T) }
  } else {
    b.face(T, 60); const s0 = e.scale.clone(), yaw = e.yaw, flat = !e.move
    if (flat && lands > 0.2) { g.tween(e.scale, { x: s0.x * 1.12, y: s0.y * 0.84, z: s0.z * 1.12 }, lands * 0.8, { ease: 'out' }); g.after(lands * 0.85, () => { if (e.alive) g.tween(e.scale, { x: s0.x, y: s0.y, z: s0.z }, 0.12, { ease: 'back' }) }) }
    b.act = { hit: now + lands, until: now + lands + rest, done: false, run: () => {
      e.scale.copy(s0); if (O.onAttack) O.onAttack(T, b); else blow(b, T, { damage, range, push, arc: o.arc ?? 1.7, yaw: o.track ? undefined : yaw })
      if (flat && !b.o.fly && !o.track) e.vel.addScaledVector(_v.set(Math.sin(yaw), 0, Math.cos(yaw)), 3.2); e.emit('attack', T)
    } }
    b.play(o.move ?? 'attack', { seconds: lands + rest })
  }
  b.warn(lands, { name: o.name }); b.cool('attack', lands + rest + O.cooldown * (o.cooldown ?? 1) * (1.35 - 0.6 * b.skill) * g.range(0.85, 1.2)); return true
}
/** Hurts whoever is in reach in front. */
export function blow(b: Brain, T: any, o: { damage: number; range: number; push: number; arc?: number; yaw?: number; at?: Vector3 }) {
  const e = b.e; let any = false
  for (const t of new Set<any>([T, ...b.ai.foesOf(b)])) {
    if (!t?.alive || Math.abs(t.pos.y - e.pos.y) > 2.2) continue
    if (o.at) { if (Math.hypot(t.pos.x - o.at.x, t.pos.z - o.at.z) > o.range + b.size(t)) continue }
    else { if (b.gap(t) > o.range) continue; const a = Math.abs(wrap(Math.atan2(t.pos.x - e.pos.x, t.pos.z - e.pos.z) - (o.yaw ?? e.yaw))); if (b.gap(t) > 0.25 && a > (o.arc ?? 1.7) / 2 + Math.asin(clamp(b.size(t) / Math.max(0.2, e.dist(t))))) continue }
    if (t.hurt(o.damage, { from: e, push: knock(t, o.push) }) > 0) any = true
  }
  return any
}

/** Has it something to shoot with? */
export const armed = (b: Brain) => !!b.o.shot || !!(b.e as any).gun && (b.e as any).gun.o?.kind !== 'melee'
/** One shot, or a short burst from a gun that fires by itself. The first one at a target it has just found goes past it, as a warning. */
export function shoot(ai: Ai, b: Brain, T: any, o: Record<string, any>): boolean {
  const g = ai.g, e = b.e as any, O = b.o, now = g.time, shot = { ...O.shot, ...o.shot }, gun = !O.shot && e.gun?.fire ? e.gun : undefined, fast = gun ? gun.o.speed ?? 0 : shot.speed ?? 22, lands = warning(b, o.windup ?? O.windup), many = gun?.o.auto ? 3 + Math.round(b.skill * 3) : 1, pause = gun ? 1 / gun.o.rate : 0, rest = o.recover ?? 0.25
  const fire = () => {
    if (!T.alive || !b.on) return; const h = T.height ?? 1.6, foot = T._legs?.foot ?? 0, p = e.pos, tall = e.height ?? e._legs?.h ?? 1.6, from = new Vector3(p.x, p.y - (e._legs?.foot ?? 0) + tall * 0.68, p.z), t = isFinite(fast) && fast > 0 ? from.distanceTo(T.pos) / fast : 0, lead = t * clamp(b.skill * 1.3, 0.1, 1)
    const at = new Vector3(T.pos.x + T.vel.x * lead, T.pos.y - foot + h * 0.55 + (T.grounded === false ? T.vel.y * lead * 0.5 : 0), T.pos.z + T.vel.z * lead), d = at.distanceTo(from), dx = (at.x - from.x) / (d || 1), dz = (at.z - from.z) / (d || 1)
    let off = g.rng.bell() * (1 - b.skill) * 0.085 * d; const first = b.mem.shotAt === undefined || g.time - b.mem.shotAt > 6; if (first && b.skill < 0.95 && !o.true) { const side = T.vel.x * dz - T.vel.z * dx; off = (h * 0.35 + 0.75) * (side > 0 ? -1 : side < 0 ? 1 : g.chance(0.5) ? 1 : -1) }
    b.mem.shotAt = g.time; at.x += dz * off; at.z -= dx * off; at.y += g.rng.bell() * (1 - b.skill) * 0.03 * d; from.x += dx * (b.size(e) + 0.25); from.z += dz * (b.size(e) + 0.25)
    if (O.onAttack) O.onAttack(T, b)
    else if (gun) {
      // Guns are made for players. In other hands each hit does a share of the damage, unless the game asked for a number.
      if (gun.spare < gun.o.mag) gun.give(gun.o.mag * 4); const full = gun.o.damage; gun.o.damage = b.asked.damage ?? full * 0.3; gun.fire(at.sub(from).normalize(), from, true); gun.o.damage = full
    }
    else if ((g as any).shoot) (g as any).shoot({ from: e, pos: [from.x, from.y, from.z], at: [at.x, at.y, at.z], damage: o.damage ?? O.damage, push: o.push ?? O.push * 0.5, speed: fast, ...shot })
    else if (Math.abs(off) < b.size(T) + 0.2 && g.physics.clear(from, at)) T.hurt(o.damage ?? O.damage, { from: e, push: knock(T, O.push * 0.5) })
    if (!gun) ai.noise(e, 28, e); e.emit('attack', T)
  }
  b.face(T, 60); if (!gun) b.play('shoot', { upper: 0.9, seconds: Math.max(0.35, lands + rest) }); const all = lands + pause * (many - 1)
  b.act = { hit: now + lands, until: now + all + rest, done: false, run: () => { fire(); for (let i = 1; i < many; i++) b.after(i * pause, fire) } }; b.warn(lands, { name: o.name })
  b.cool('attack', all + rest + O.cooldown * (o.cooldown ?? 1) * (1.4 - 0.7 * b.skill) * g.range(0.8, 1.25)); return true
}
const _v = new Vector3()
