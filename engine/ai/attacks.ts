// Attacks that show on the ground where they will land, so that players can step out of them. Anybody with a mind can have them; whatever stuns the attacker calls them off.
import { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { clamp, type Tint } from '../core/math'
import type { Telegraph, TelegraphOptions } from '../fx/decals'
import { leave, type Leaves } from '../kit/status'
import type { Brain, BossAttack } from './brain'
import { daze, knock, ready } from './body'
import { least } from './fight'

export type AttackKind = 'cone' | 'slam' | 'ring' | 'charge' | 'leap' | 'volley' | 'shot' | 'fan' | 'burst'
export interface AttackOptions {
  /** 'cone' a wide swing, 'slam' a heavy blow in front, 'ring' a wave with a safe middle, 'charge' runs down a lane, 'leap' jumps on you, 'volley' strikes several places one after another, 'shot' aims along a line and fires, 'fan' fires a spread, 'burst' runs up and blows itself up. */
  kind: AttackKind
  /** Seconds the mark takes to fill before it lands. */
  windup?: number
  /** Health one hit takes. Default the brain's damage, more for the heavy ones. */
  damage?: number
  push?: number
  /** Metres: radius of the round ones, length of a cone, a charge, a shot or a fan. */
  r?: number
  /** Width of a cone or fan, in radians. */
  arc?: number
  /** Radius of the safe middle of a ring. */
  hole?: number
  /** Width of the lane of a charge or shot. */
  w?: number
  /** Places a volley strikes, or bolts in a fan. */
  count?: number
  /** Metres per second of a charge or of what is fired. */
  speed?: number
  /** Seconds before its next attack. Default the brain's cooldown. */
  cooldown?: number
  /** Seconds it stands open afterwards: the moment to hit back. */
  rest?: number
  /** From how far away it starts, in metres from edge to edge. */
  far?: number
  /** What it leaves behind: 'burn', 'poison', 'slow', 'freeze', 'stun', or ['burn', { seconds: 5 }]. */
  afflict?: Leaves
  /** Colour of the mark. Default red, icy or poisonous to suit afflict. */
  color?: Tint
  /** The move it plays. */
  move?: string
  /** Effect where it lands. */
  fx?: string
  /** Passed on to g.shoot: { model: 'arrow', color: 'cyan' }. */
  shot?: Record<string, any>
  /** Runs for each one it hits. */
  hit?: (target: any, b: Brain) => void
}
export type Attack = AttackKind | AttackOptions | Exclude<BossAttack, string>
interface Def { windup: number; r: number; far: number; damage: number; push: number; rest: number; arc?: number; hole?: number; w?: number; count?: number; speed?: number; shots?: boolean }
const DEFS: Record<AttackKind, Def> = {
  cone: { windup: 0.62, r: 2.3, arc: 1.75, far: 1.75, damage: 1, push: 6, rest: 0.4 },
  slam: { windup: 0.95, r: 2.1, far: 2, damage: 1.4, push: 9, rest: 0.75 },
  ring: { windup: 1.15, r: 5.4, hole: 2, far: 4.5, damage: 1.1, push: 6, rest: 0.8 },
  charge: { windup: 0.85, r: 9, w: 1, far: 8, damage: 1.2, push: 11, rest: 0.6, speed: 0 },
  leap: { windup: 0.5, r: 1.9, far: 6, damage: 1.2, push: 8, rest: 0.6 },
  volley: { windup: 0.95, r: 1.6, count: 3, far: 11, damage: 1, push: 5, rest: 0.7, shots: true },
  shot: { windup: 0.7, r: 14, w: 0.5, far: 12, damage: 1, push: 5, rest: 0.4, speed: 24, shots: true },
  fan: { windup: 0.75, r: 5.5, arc: 1.3, count: 5, far: 7, damage: 0.8, push: 4, rest: 0.6, speed: 12, shots: true },
  burst: { windup: 1.1, r: 2.8, far: 1.3, damage: 1.8, push: 12, rest: 0 },
}
export const ATTACKS = Object.keys(DEFS)
const HUE: Record<string, string> = { slow: '#4db4ff', freeze: '#4db4ff', poison: '#7fe03a', stun: '#ffc62e' }
const _v = new Vector3()

type Move = (b: Brain, a: AttackOptions & Def, T: any) => Promise<void>
const flat = (e: Entity, d: { x: number; z: number }, m: number) => new Vector3(e.pos.x + d.x * m, e.pos.y - (e._legs?.foot ?? 0), e.pos.z + d.z * m)
/** Metres until something solid stands in the way. */
const lane = (b: Brain, d: { x: number; z: number }, most: number, r = 0.2) => { const p = b.e.pos, h = b.g.physics.sweep([p.x, p.y - (b.e._legs?.foot ?? 0) + Math.max(0.7, r + 0.35), p.z], { x: d.x, y: 0, z: d.z }, r, { max: most, ignore: b.e, tag: '\u0000none' }); return h ? Math.max(1, h.dist) : most }
const aimed = (b: Brain, T: any) => { const d = b.e.dirTo(T); if (d.x === 0 && d.z === 0) d.copy(b.e.forward).setY(0).normalize(); b.e.yaw = Math.atan2(d.x, d.z); return d }
const show = (b: Brain, a: AttackOptions & Def, o: TelegraphOptions) => b.mark({ color: a.color ?? (a.afflict ? HUE[typeof a.afflict === 'string' ? a.afflict : a.afflict[0]] : undefined), seconds: a.windup, damage: a.damage, ...o })
const land = (b: Brain, a: AttackOptions & Def, t: Telegraph) => { b.hit(t, { damage: a.damage, push: a.push, afflict: a.afflict, each: a.hit }) }
const boom = (b: Brain, a: AttackOptions & Def, at: Vector3, fx: string, scale: number, sound: string, shake: number) => { const g = b.g as any; g.fx?.(a.fx ?? fx, at, { scale, shake: false }); g.sfx?.(sound, { at }); g.shake?.(shake, at) }
const fire = (b: Brain, a: AttackOptions & Def, x: number, z: number) => { const e = b.e as any, p = e.pos, s = b.size(e) + 0.3, tall = e.height ?? e._legs?.h ?? 1.6, y = p.y - (e._legs?.foot ?? 0) + Math.min(1.25, tall * 0.62); (b.g as any).shoot?.({ from: e, pos: [p.x + x * s, y, p.z + z * s], dir: { x, y: 0, z }, speed: a.speed, damage: a.damage, push: a.push, afflict: a.afflict, r: 0.16, ...b.o.shot, ...a.shot, ...(a.hit ? { hit: (t: any) => { if (t) a.hit!(t, b) } } : {}) }) }

/** How it aims and lets go with what it holds; a wand or an empty hand casts. */
const hands = (e: any): [string?, string?] => { const n = ['left', 'right'].map((s) => String(e.holding?.(s)?.userData?.model ?? '')).join(); return /bow/.test(n) ? ['bow_aim', 'bow_shoot'] : e.gun || /gun|pistol|rifle/.test(n) ? ['aim', 'shoot'] : [] }
const MOVES: Record<AttackKind, Move> = {
  async cone(b, a, T) {
    const d = aimed(b, T), r = a.r + b.size(b.e), t = show(b, a, { shape: 'cone', at: flat(b.e, d, 0), dir: [d.x, 0, d.z], size: r, angle: a.arc }); ready(b.e, a.move ?? 'attack', a.windup, a.rest)
    await b.wait(Math.max(0, a.windup - 0.1)); b.shove(d, 5.5, 0.16); (b.g as any).sfx?.('whoosh', { at: b.e, volume: 0.8 }); await t
    ;(b.g as any).fx?.(a.fx ?? 'swing', _v.copy(flat(b.e, d, r * 0.34)).setY(b.e.pos.y - (b.e._legs?.foot ?? 0) + Math.min(1.1, ((b.e as any).height ?? 1.6) * 0.55)).clone(), { dir: d, scale: r * 0.35, color: a.color ?? '#c9b8a4', sfx: false, shake: false, light: false }); land(b, a, t)
  },
  async slam(b, a, T) {
    const d = aimed(b, T), at = flat(b.e, d, clamp(b.e.dist(T), 0.2, b.size(b.e) + a.r * 0.75)), t = show(b, a, { shape: 'circle', at, size: a.r }); for (const m of a.move ? [a.move] : ['ground_pound', 'slam', 'heavy', 'attack']) if (ready(b.e, m, a.windup, a.rest)) break
    await t; boom(b, a, at, 'slam', a.r / 2.4, 'impact_stone', 0.4); (b.g as any).decal?.('crack', at, { size: a.r * 1.7, seconds: 9 }); land(b, a, t); b.e.emit('slam', { at, r: a.r })
  },
  async ring(b, a) {
    const at = flat(b.e, { x: 0, z: 0 }, 0), hole = Math.min(a.r * 0.8, a.hole! + b.size(b.e) * 0.5), t = show(b, a, { shape: 'ring', at, size: a.r, hole }); (b.g as any).sfx?.('charge', { at: b.e, volume: 0.5, pitch: 0.8 }); for (const m of a.move ? [a.move] : ['cast_raise', 'cast_big', 'cast', 'stomp', 'attack']) if (ready(b.e, m, a.windup, a.rest)) break
    await t; boom(b, a, at, 'shockwave', a.r / 5, 'explosion_small', 0.35); land(b, a, t); b.e.emit('slam', { at, r: a.r })
  },
  async charge(b, a, T) {
    const e = b.e, d = aimed(b, T), size = b.size(e), w = Math.max(a.w!, size * 2 + 0.35), free = lane(b, d, a.r, size * 0.8), far = Math.min(free, Math.max(1, e.legs.ground(d.x, d.z, free + 1) - 1)), speed = a.speed || Math.max(11, e.legs.speed * 2.9), t = show(b, a, { shape: 'line', at: flat(e, d, 0), dir: [d.x, 0, d.z], size: [w, far + size] }); t.stay((far + 0.6) / speed)
    b.play('angry', { seconds: a.windup }) || b.play('roar', { seconds: a.windup }) || (e as any).charge?.(1); (b.g as any).sfx?.('growl', { at: e, volume: 0.7 }); await t; (e as any).charge?.(0); b.play(a.move ?? 'dash_attack', { seconds: Math.max(0.35, far / speed) }); (b.g as any).sfx?.('dash', { at: e, pitch: 0.75 }); (b.g as any).fx?.('dash', e.pos, { dir: { x: -d.x, y: 0, z: -d.z } })
    const x0 = e.pos.x, z0 = e.pos.z, hit = new Set<any>(); let lx = x0, lz = z0, slow = 0, crash = false; e.legs.rush(d.x, d.z, speed, (far + 0.6) / speed)
    for (let i = 0; i < 180; i++) {
      await b.wait(0); const p = e.pos, went = Math.hypot(p.x - x0, p.z - z0), step = Math.hypot(p.x - lx, p.z - lz); lx = p.x; lz = p.z; slow = i > 8 && step < speed / 60 * 0.3 ? slow + 1 : 0
      for (const q of b.ai.foesOf(b) as any[]) if (!hit.has(q) && b.gap(q) < 0.45 && Math.abs(q.pos.y - p.y) < 2) { hit.add(q); if (q.safe > 0) continue; if (q.hurt(a.damage, { from: e, push: knock(q, a.push), kind: 'charge' }) > 0) e.emit('attack', q); a.hit?.(q, b); if (!q.blocking) leave(q, a.afflict, e) }
      if (slow > 4) { crash = true; break } if (went >= far + 0.2 || i > (far / speed + 0.5) * 60) { crash = far < a.r - 0.3 && lane(b, d, 1.2, size * 0.7) < 1.1; break }
    }
    e.legs.stop(); if (crash) { boom(b, a, flat(e, d, size + 0.2), 'hit_wall', 1.4, 'impact_stone', 0.4); e.emit('crash'); b.after(0, () => { daze(e, 1.6); b.daze(1.6) }); await b.wait(1.6) }
  },
  async leap(b, a, T) {
    const e = b.e, to = _v.copy(T.pos).addScaledVector(T.vel, 0.35 * b.skill + 0.1), d = e.dirTo(to), m = Math.min(a.far + 1.5, e.dist(to)), free = Math.max(0, lane(b, d, m, 0.3) - 0.2), at = b.g.nav.floor(flat(e, d, Math.min(m, free)), 3) ?? flat(e, d, 0), air = 0.46
    aimed(b, at.distanceTo(e.pos) > 0.5 ? at : T); const t = show(b, a, { shape: 'circle', at, size: a.r, seconds: a.windup + air }); (e as any).charge?.(1); b.play('crouch', { seconds: a.windup }); await b.wait(a.windup); (e as any).charge?.(0)
    b.play(a.move ?? 'jump_attack', { seconds: air + 0.35 }); (b.g as any).sfx?.('jump', { at: e, pitch: 0.75 }); e.legs.leapTo(at, air); await t; boom(b, a, at, 'slam', a.r / 2.6, 'impact_soft', 0.3); land(b, a, t); e.emit('slam', { at, r: a.r })
  },
  async volley(b, a, T) {
    const n = a.count!; aimed(b, T); b.play('cast_loop', { seconds: a.windup + n * 0.3 }) || ready(b.e, a.move ?? 'cast', a.windup, a.rest); (b.g as any).sfx?.('charge', { at: b.e, volume: 0.5 })
    for (let i = 0; i < n && T.alive; i++) {
      const lead = i ? 0.35 + i * 0.2 : 0, spread = i ? 0.6 + i * 0.35 : 0, at = b.g.nav.floor([T.pos.x + T.vel.x * lead + b.g.range(-spread, spread), T.pos.y, T.pos.z + T.vel.z * lead + b.g.range(-spread, spread)], 3)
      if (at) { const t = show(b, a, { shape: 'circle', at, size: a.r }); t.then(() => { boom(b, a, at, 'explosion_magic', a.r / 3, 'magic', 0.15); land(b, a, t); b.e.emit('strike_ground', { at, r: a.r }) }) } b.face(T, 60); await b.wait(0.34)
    }
    await b.wait(Math.max(0, a.windup - 0.34) + 0.02)
  },
  async shot(b, a, T) {
    const d = aimed(b, T), t = show(b, a, { shape: 'line', at: flat(b.e, d, b.size(b.e)), dir: [d.x, 0, d.z], size: [a.w!, lane(b, d, a.r)] }); t.stay(a.r / a.speed! * 0.8); const [up, go] = hands(b.e); if (!(a.move ? ready(b.e, a.move, a.windup, a.rest) : up && b.play(up, { seconds: a.windup }))) ready(b.e, 'cast', a.windup, a.rest); (b.g as any).sfx?.('reload', { at: b.e, volume: 0.3 })
    await t; if (!a.move && go) b.play(go, { speed: 1.4 }); fire(b, a, d.x, d.z); b.e.emit('attack', T)
  },
  async fan(b, a, T) {
    const d = aimed(b, T), t = show(b, a, { shape: 'cone', at: flat(b.e, d, 0), dir: [d.x, 0, d.z], size: a.r, angle: a.arc! + 0.15 }); ready(b.e, a.move ?? 'cast', a.windup, a.rest); (b.g as any).sfx?.('charge', { at: b.e, volume: 0.5 }); await t
    const n = a.count!, yaw = Math.atan2(d.x, d.z); for (let i = 0; i < n; i++) { const q = yaw + (n > 1 ? (i / (n - 1) - 0.5) * a.arc! : 0); fire(b, a, Math.sin(q), Math.cos(q)) } b.e.emit('attack', T)
  },
  async burst(b, a, T) {
    const e = b.e, g = b.g as any, t = show(b, a, { shape: 'circle', at: flat(e, { x: 0, z: 0 }, 0), size: a.r, on: e }); if (T) e.chase(T, { near: 0.4, speed: e.legs.speed * 0.55 })
    for (let i = 0; i < 5; i++) { e.flash(i % 2 ? '#ffffff' : '#ff4a1e', 0.55, a.windup / 7); g.sfx?.('tick', { at: e, pitch: 1 + i * 0.15 }); await b.wait(a.windup / 5.001) } await t
    const at = flat(e, { x: 0, z: 0 }, 0); boom(b, a, at, 'explosion', a.r / 3.4, 'explosion', 0.55); land(b, a, t); e.die({ amount: e.hp, kind: 'burst' })
  },
}
const full = new WeakSet<object>()
/** Fills in what the game left out. */
export function attackOf(what: Attack, where: string, more: string[] = []): (AttackOptions & Def) | Exclude<BossAttack, string> {
  if (typeof what === 'function') return what; if (full.has(what as object)) return what as AttackOptions & Def; const o = typeof what === 'string' ? { kind: what as AttackKind } : what, D = DEFS[o?.kind]; if (!D) fail(`${where}: there is no attack called "${o?.kind ?? what}".`, `${suggest(String(o?.kind ?? what), [...ATTACKS, ...more])} Or write your own: async (b) => { const t = b.mark({ shape: 'circle', at: b.target, size: 3 }); await t; b.hit(t, { damage: 20 }) }.`)
  check(o, 'AttackOptions', `${where} → ${o.kind}`); const far = o.r && !o.far ? D.far * (D.shots ? 1 : o.r / D.r) : D.far; const out = { ...D, ...o, far: o.far ?? far, damage: o.damage ?? -D.damage }; full.add(out); return out
}
/** Runs one attack from the first warning to the end of its recovery. pace makes it quicker. */
export async function perform(b: Brain, what: AttackOptions & Def, windup = 1, pace = 1) {
  const T = b.target; if (!T) return; if (what.kind === 'charge') { const d = b.e.dirTo(T); if (b.e.legs.ground(d.x, d.z, 2) < 2) return b.wait(0.4) /* before an abyss it thinks better of it */ }
  const a = { ...what, windup: Math.max(least(b), what.windup * windup), damage: what.damage < 0 ? -what.damage * b.o.damage : what.damage, rest: what.rest / pace }; b.e._legs?.stop(); b.warn(a.windup, { name: a.kind, ...(a.kind === 'slam' || a.kind === 'ring' || a.kind === 'burst' ? { at: b.e.pos.clone(), r: a.r } : {}) }); await MOVES[a.kind](b, a, T); if (a.rest > 0) await b.wait(a.rest)
}
export const isShot = (a: AttackOptions & Def | Function) => typeof a !== 'function' && !!(a as any).shots
