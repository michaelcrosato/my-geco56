// Pilots played by the computer. They fly with the same controls as a person: aim the nose, throttle, boost, drift, roll, trigger.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { fail, suggest, warn } from '../../core/errors'
import { clamp, toVec } from '../../core/math'
import { Brain, type KindDef } from '../../ai/brain'
import type { Alert } from '../../ai/sense'
import { Vehicle, waterOf } from '../vehicle'
import { gunWay, hostile, middle, sizeOf } from './arms'
import { t } from '../../ui/lines'

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _l = new Vector3(), UP = new Vector3(0, 1, 0)

// ---- flying ----
/** What a pilot wants: a direction, a share of full speed, and whether to burn. */
export interface Wish { dir: Vector3; gas: number; boost: boolean; fire: boolean; missile: boolean; roll: number; /** Slide on while the nose turns round. */ slide: boolean }
export const wish = (): Wish => ({ dir: new Vector3(0, 0, 1), gas: 1, boost: false, fire: false, missile: false, roll: 0, slide: false })
/** Bends a direction away from the ground, from hulls and rocks ahead, and from others in the air. */
export function steerClear(v: Vehicle, dir: Vector3, to?: Entity) {
  const g = v.g, speed = Math.max(12, v.vel.length()), R = sizeOf(v), at = middle(v, _a), ram = v.brain?.kind === 'drone' ? to : undefined
  for (const o of g.vehicles) {
    if (o === v || !o.alive || o.grounded || o === to && (!o.big || ram)) continue; const near = sizeOf(o); if (o.big) { hull(v, o, dir, speed); continue }
    // Those who race each other fly wing to wing.
    const close = v.data.racer && o.data.racer, room = (R + near) * (close ? 1.1 : 1.6) + (close ? 1.5 : 6), d = _b.copy(at).sub(middle(o, _c)).length(); if (d > room + speed * 1.6 || d < 1e-3) continue
    // Where will they be closest to each other?
    _c.copy(v.vel).sub(o.vel); const t = clamp(-_b.dot(_c) / Math.max(1, _c.lengthSq()), 0, 1.4), miss = _d.copy(_b).addScaledVector(_c, t), m = miss.length(); if (m < room) { if (m < 0.5) miss.set(v.id % 2 ? 1 : -1, 0.6, 0.2); dir.addScaledVector(miss.normalize(), (1 - m / room) * (1.5 - t * 0.6) * (close ? 0.6 : 1)) }
  }
  // Rocks, towers and anything else solid: look ahead now and then, and remember where it was clear.
  const m = v._mind ??= { away: new Vector3(), t: 0 }; if ((g.clock.tick + v.id) % 5 === 0) { const h = g.physics.sweep(at, _c.copy(v.vel).lengthSq() > 9 ? _c : dir, R * 0.8 + 1, { max: speed * 1.5 + R, ignore: ram ? [v, ram] : [v], tag: '\u0000none' }); if (h) { m.away.copy(h.normal).addScaledVector(_c.normalize(), -h.normal.dot(_c)); if (m.away.lengthSq() < 0.05) m.away.copy(UP); m.away.normalize().addScaledVector(h.normal, 0.7); m.t = 0.7 } }
  if (m.t > 0) { m.t -= 1 / 60; dir.addScaledVector(m.away, 1.5) }
  const land = g.terrainHeight, sea = waterOf(g); if (land || sea) { let need = 0; for (const t of [0.5, 1.4, 2.6]) { const x = at.x + v.vel.x * t, z = at.z + v.vel.z * t, floor = Math.max(land?.(x, z) ?? -1e9, sea?.(x, z) ?? -1e9) + 14 + R, y = at.y + v.vel.y * t; if (y < floor) need = Math.max(need, (floor - y) / (speed * t)) } if (need > 0) dir.y = Math.max(dir.y, Math.min(1.2, dir.y * 0.2 + need * 1.6)) }
  return dir.normalize()
}
/** Round a big hull, not through it. */
function hull(v: Vehicle, o: Vehicle, dir: Vector3, speed: number) {
  _b.set(0, 0, 1).applyQuaternion(o.quat); middle(o, _c); _d.copy(_a).sub(_c); const along = clamp(_d.dot(_b), -o.half.z, o.half.z); _d.addScaledVector(_b, -along); const d = _d.length() || 1, room = Math.hypot(o.half.x, o.half.y) + sizeOf(v) + 12, far = room + speed * 1.3; if (d > far) return; _d.divideScalar(d); const into = -_d.dot(dir); if (into > -0.15 || d < room) dir.addScaledVector(_d, (1 - (d - room) / (far - room)) * (d < room ? 2.4 : 1.3) * Math.max(0.35, into))
}
/** How much a helicopter has to climb: with somebody in its sights only as far as its guns do not tilt. */
const climb = (v: Vehicle, y: number) => v.target?.alive ? Math.max(0, y - 0.2) + Math.min(0, y + 0.6) : y
/** Hands a wish to the controls of a vehicle. */
export function obey(v: Vehicle, w: Wish) {
  const d = w.dir; v.aimYaw = Math.atan2(d.x, d.z); v.aimPitch = -Math.asin(clamp(d.y, -1, 1))
  if (v.kind === 'heli' || !v.flies) { const off = Math.atan2(Math.sin(v.aimYaw - v.yaw), Math.cos(v.aimYaw - v.yaw)); v.drive({ steer: clamp(-off * 2, -1, 1), gas: Math.abs(off) > 1.6 ? 0.25 : clamp(w.gas), pitch: 0, lift: v.kind === 'heli' ? clamp(climb(v, d.y) * 3, -1, 1) : 0, boost: w.boost, brake: 0 }); return }
  const c = v.controls; c.drift = w.slide; w.slide = false; c.steer = c.pitch = c.lift = 0; c.boost = w.boost; if (v.kind === 'plane') { c.gas = w.gas > 0.7 ? 1 : 0; c.brake = w.gas < 0.45 ? 1 : 0 } else { c.gas = clamp(w.gas); c.brake = 0 } if (w.roll) v.dodge(w.roll)
}

// ---- a dogfight ----
/** What a fighter remembers of the fight it is in. */
export interface Duel { mode: 'in' | 'out' | 'jink'; t: number; way: Vector3; seed: number; burst: number; gap: number; sharp: number; err: Vector3; since: number; hp: number; next: number; /** Bursts it has behind it when a pass begins: a person needs no warning shots. */ keen: number }
export const duel = (g: Game, keen = 0): Duel => ({ keen, mode: 'in', t: 0, way: new Vector3(), seed: g.range(0, 99), burst: 0, gap: g.range(0.3, 1), sharp: keen, err: new Vector3(), since: 0, hp: Infinity, next: 0 })
const aside = (g: Game, f: Vector3, out: Vector3) => { out.set(g.range(-1, 1), g.range(-0.7, 0.9), g.range(-1, 1)); out.addScaledVector(f, -out.dot(f)); if (f.y * out.y > 0) out.y *= -1; return out.lengthSq() < 0.04 ? out.set(-f.z, 0.3, f.x).normalize() : out.normalize() }
/**
 * One step of fighting T: come in weaving, hold it in front, fire short bursts whose first shots go wide, then break off and turn round. Hurt or hunted, it jinks.
 * mayShoot false keeps it circling: a few attack while the others wait their turn.
 */
export function dogfight(v: Vehicle, T: Entity, m: Duel, skill: number, dt: number, w: Wish, mayShoot = true) {
  const g = v.g, at = middle(v, _a).clone(), f = _b.set(0, 0, 1).applyQuaternion(v.quat).clone(), gun = v.gun, reach = gun?.o.range ?? 300, big = T instanceof Vehicle && T.big, spot = (T as any).hull as Vehicle | undefined, size = sizeOf(T), P = middle(T, new Vector3()), d = P.distanceTo(at) - (big ? Math.min(T.half.x, T.half.y) : size * 0.5), L = v.leadOf(T, gun?.o.speed, _l)
  w.boost = w.fire = w.missile = false; w.roll = 0; w.gas = 0.9; m.t -= dt; m.gap -= dt; m.next -= dt; if (v.hp < m.hp - v.maxHp * 0.12) { if (m.hp < Infinity && m.mode !== 'jink' && m.next <= 0 && g.chance(0.3 + skill * 0.5)) { m.mode = 'jink'; m.t = 0.9 + skill * 0.5; aside(g, f, m.way); m.next = 4 - skill * 1.5; if (g.chance(0.25 + skill * 0.6)) w.roll = g.pick([-1, 1]) } m.hp = v.hp } else m.hp = Math.min(m.hp, v.hp) === Infinity ? v.hp : m.hp
  const hunted = v._hunted.find((s) => s.pos.distanceTo(at) < 70); if (hunted && v.rolling <= 0 && g.rng.next() < dt * (0.8 + skill * 5)) w.roll = g.pick([-1, 1])
  if (m.mode === 'jink') { w.dir.copy(f).multiplyScalar(0.5).addScaledVector(m.way, 0.9); w.gas = 1; w.boost = skill > 0.4; if (m.t <= 0) { m.mode = 'in'; m.since = 0 } return w }
  if (m.mode === 'out') { w.dir.copy(f).multiplyScalar(0.6).addScaledVector(m.way, 0.5); _c.copy(at).sub(P).normalize(); w.dir.addScaledVector(_c, 0.7); w.gas = 1; w.boost = d < reach * 0.3; if (m.t <= 0 || d > reach * 1.1) { m.mode = 'in'; m.since = 0; m.sharp = m.keen || Math.min(1, m.sharp) } return w }
  // Coming in: straight at where it will be, with a weave that dies down in range.
  const wide = clamp(d / reach, 0.15, 1), q = g.time * 1.1 + m.seed; w.dir.copy(L).sub(at).normalize(); if (v.kind === 'heli') gunWay(v, w.dir, f); const true_ = Math.acos(clamp(w.dir.dot(f), -1, 1)); _c.set(Math.sin(q), Math.cos(q * 1.3) * 0.7, Math.cos(q)); w.dir.addScaledVector(_c, mayShoot ? 0.16 * wide : 0.55); if (!mayShoot && d < reach * 0.7) { _c.crossVectors(w.dir, UP).multiplyScalar(m.seed > 50 ? 1 : -1); w.dir.addScaledVector(_c, 1.4) }
  m.since += dt; const closing = -_c.copy(v.vel).sub(T.vel).dot(_d.copy(at).sub(P).normalize()); w.gas = d > reach || spot ? 1 : d < 90 && closing > 0 ? 0.35 : 0.8; w.boost = d > reach * 1.6 && true_ < 0.5
  if (d < (big ? 45 : spot ? 55 : 16 + size) + Math.max(0, closing) * 0.55 || m.since > 9 - skill * 2 && d < reach) { m.mode = 'out'; m.t = m.keen ? (spot || big ? 2.6 : 0.7) : g.range(1.5, 2.8) - skill * 0.5; aside(g, f, m.way); m.burst = 0; return w }
  if (!mayShoot || !gun) return w; if (true_ > 1.2 && d < reach * 0.6 && v.kind === 'ship' && (m.keen || skill > 0.55)) { w.slide = true; w.boost = false }
  if (m.gap <= 0 && m.burst <= 0 && d < reach * (m.keen ? 0.7 : 0.95) && true_ < 0.09 + size / Math.max(20, d)) { m.burst = gun.o.charge ? 0.1 : g.range(0.35, 0.8) + skill * 0.3; m.sharp++; aside(g, f, m.err) }
  if (m.burst > 0) {
    m.burst -= dt; w.fire = true; if (m.burst <= 0) m.gap = m.keen ? 0.12 : g.range(0.7, 1.5) * (1.45 - skill * 0.8)
    // The first burst goes past, and shows where it comes from. Then the aim closes in, and turning hard throws it off again.
    const dodging = T instanceof Vehicle && (T.rolling > 0 || T.sliding > 0) ? 0.05 : 0, e = m.keen ? (1 - skill) * 0.03 : (1 - skill * 0.8) * 0.024 + 0.036 / m.sharp ** 1.5 + dodging; w.dir.copy(L).sub(at).normalize().addScaledVector(m.err, e * (m.sharp < 2 ? 1 : 1.3 * Math.sin(g.time * 6 + m.seed)))
  }
  w.missile = v.lock >= 1 && g.rng.next() < dt * 0.5; return w
}

// ---- minds ----
/** Knows who is there without looking through walls: in the air everybody sees everybody. */
class Radar {
  target?: Entity; sees = false; sure = 1; level: Alert = 'calm'; readonly last = new Vector3(); readonly heading = new Vector3(); heard = undefined; seenAt = -1e9; since = 0; readonly s
  constructor(readonly b: Brain) { this.s = b.o as any }
  get unseen() { return this.b.g.time - this.seenAt }
  canSee(t: any) { return t.alive }
  set(l: Alert) { this.level = l; if (l === 'calm') this.target = undefined }
  tell(t: Entity) { if (!this.target || !this.b.mem.order) this.take(t) }
  take(t?: Entity) { if (t === this.target) return; const was = this.target; this.target = t; this.sees = !!t; this.level = t ? 'alert' : 'calm'; const b = this.b, v = b.e as Vehicle; v.target = t; v.lock = 0; if (t) { b.e.emit('see', t); b.o.onSee?.(t, b) } else if (was) b.o.onLose?.(was, b) }
  hear() { return false }
  tick() { const T = this.target; if (T && (!T.alive || T.parent)) this.take(undefined); if (this.target) { this.last.copy(this.target.pos); this.seenAt = this.b.g.time } }
}
interface Mem { duel: Duel; wish: Wish; pick: number; slot: Vector3; order?: string; t: number; side: number; [k: string]: any }
const M = (b: Brain) => b.mem as Mem, V = (b: Brain) => b.e as Vehicle, eye = (b: Brain) => b.senses as any as Radar
/** Whom it may hurt, nearest to a place first. */
function prey(b: Brain, near: Vector3, far: number, want?: (e: Entity) => number): Entity | undefined {
  const v = V(b), f = b.o.foe, all = f === undefined ? b.g.entities : undefined; let best: Entity | undefined, bs = Infinity
  for (const e of all ?? b.ai.foesOf(b)) { if (all ? !hostile(v, e) : !e.alive || e.maxHp <= 0) continue; const d = e.pos.distanceTo(near); if (d > far) continue; let s = d; if ((e as any).hull) s += 150; s += hunters(b, e) * 160; if (e === b.target) s -= 120; if (want) s += want(e); if (s < bs) { bs = s; best = e } } return best
}
/** How many others are on it. */
function hunters(b: Brain, t: Entity) { let n = 0; for (const x of b.ai.brains) if (x !== b && x.on && x.target === t && x.e.team === b.e.team) n++; return n }
/** Is it its turn to shoot? One or two at a time go for a person, more for the strong. */
function turn(b: Brain) {
  const t = b.target; if (!t || !(t as Vehicle).player) return true; const m = M(b), most = 1 + Math.round(b.skill * 2.4); let n = 0
  for (const x of b.ai.brains) if (x !== b && x.on && x.target === t && x.mem.turn && x.e.alive) n++
  if (m.turn && m.duel.mode !== 'out') return true; return m.turn = n < most && m.duel.mode === 'in'
}
function go(b: Brain, to?: Entity) { const w = M(b).wish; steerClear(V(b), w.dir, to); obey(V(b), w) }
function shoot(b: Brain) {
  const v = V(b), w = M(b).wish; if (!w.fire && !w.missile) return; if (b.o.onAttack && w.fire) { if (b.every('attack', b.o.cooldown)) b.o.onAttack(b.target, b); return }
  if (w.fire && v.gun) { const d = w.dir, f = gunWay(v, d, _a); if (f.dot(d) > 0.965) v.gun.fire(undefined, d) } if (w.missile) { const s = v.arms.find((a) => a.seeks); if (s) s.fire(v.target) }
}
/** Round and round its place, or along its patrol. */
function cruise(b: Brain) {
  const v = V(b), m = M(b), P = b.o.patrol, w = m.wish; if (P?.length) { toVec(P[m.step = (m.step ?? 0) % P.length], _c, () => v.pos.y); if (_c.distanceTo(v.pos) < 25 + sizeOf(v)) m.step++ } else { const r = b.o.roam || 140, a = Math.atan2(v.pos.x - b.home.x, v.pos.z - b.home.z) + 0.7 * m.side; _c.set(b.home.x + Math.sin(a) * r, b.home.y + Math.sin(b.g.time * 0.3 + m.side) * r * 0.12, b.home.z + Math.cos(a) * r) }
  w.dir.copy(_c).sub(v.pos).normalize(); w.gas = 0.55; w.boost = w.fire = w.missile = false; go(b)
}
/** Its place beside the leader: behind and to one side, further out for every other. */
function form(b: Brain, L: any) {
  const v = V(b), m = M(b), w = m.wish; if ((b.g.clock.tick + v.id) % 30 === 0 || !m.placed) { m.placed = true; const mates = b.ai.brains.filter((x) => x.on && x.e.alive && x.mem.leads === L.id), i = Math.max(0, mates.indexOf(b)), s = i % 2 ? -1 : 1, row = 1 + (i >> 1), gap = Math.max(12, sizeOf(L) * (L.big ? 1.2 : 1.8) + sizeOf(v) * 2.4); m.slot.set(s * gap * row, (i % 3 - 1) * 3 + 1, L.big ? sizeOf(L) * (0.4 - 0.5 * (i >> 1)) : -gap * 0.75 * row) }
  const q = L.quat, to = _c.copy(m.slot).applyQuaternion(q).add(L.pos), f = _d.set(0, 0, 1).applyQuaternion(q), speed = L.vel.length(), top = v.tune.speed, d = _l.copy(to).sub(v.pos), far = d.length(), ahead = d.dot(f)
  w.boost = far > 220; w.fire = w.missile = false; w.dir.copy(f).multiplyScalar(Math.max(30, speed * 0.9)).addScaledVector(d, 1).normalize(); if (far > 90) w.dir.copy(d).addScaledVector(L.vel, 0.8).normalize(); w.gas = clamp((speed + ahead * 0.9) / top, 0, 1); go(b, L); if (L.rolling > 0.55 && far < 60) v.dodge(L.rollDir)
}
export const leaderOf = (b: Brain): Entity | undefined => { const l = b.o.leader ?? b.g.players.find((p) => p.entity?.alive && p.entity.team === b.e.team)?.entity, x = l?.alive ? l : undefined; M(b).leads = x?.id; return x }
/** Looks for somebody now and then. */
const scan = (b: Brain, near: Vector3, far: number, want?: (e: Entity) => number) => { const m = M(b); if ((m.pick -= 1) <= 0 || !b.target) { if (m.pick > 0 && b.t > 0.2 && !b.target && b.g.clock.tick % 12) return b.target; m.pick = 70 + b.e.id % 30; eye(b).take(prey(b, near, far, want)) } return b.target as Entity | undefined }

const start = (arms: any, more?: (b: Brain, v: Vehicle) => void): NonNullable<KindDef['init']> => (b) => {
  const v = V(b), g = b.g; (b as any).senses = new Radar(b); Object.assign(b.mem, { duel: duel(g), wish: wish(), pick: b.e.id % 20, slot: new Vector3(), t: 0, side: b.e.id % 2 ? 1 : -1 }); v.steerBy = 'look'; v.cruise = 0; if (!v.maxHp) v.hp = v.maxHp = 40; if (b.asked.speed) v.tune.speed = b.asked.speed; const first = v._turn === undefined, own = v._turn ??= v.tune.turn; if (v._asked.turn === undefined && v.kind === 'ship') v.tune.turn = own * (b.kind === 'drone' ? 0.75 : 0.42) + b.skill * 0.3 // one that turns on a coin cannot be hit, and is no fun
  const plane = v.kind === 'plane', heavy = b.asked.damage; if (!v.arms.length) for (const a of arms(plane)) v.arm({ color: v.team && g.players.some((p) => p.entity?.team === v.team) ? undefined : a.kind === 'cannon' ? '#ff9a5a' : '#ff4a5e', ...a }); for (const a of v.arms) if (heavy !== undefined && !a.seeks) (a.o as any).damage = heavy
  if (plane && !v.grounded && v.vel.lengthSq() < 1) v.vel.set(0, 0, 1).applyQuaternion(v.quat).multiplyScalar(v.tune.speed * 0.6); if (first) more?.(b, v)
}
const guns = (damage: number) => (plane: boolean) => [{ kind: plane ? 'cannon' : 'pulse', damage: plane ? damage * 0.6 : damage, rate: plane ? 9 : 5 }]
const fightTick = (b: Brain, dt: number, idle: () => unknown, near = V(b).pos, far = b.o.sight) => {
  const m = M(b), T = scan(b, near, far); if (!T) { m.turn = false; return idle() } dogfight(V(b), T, m.duel, b.skill, dt, m.wish, turn(b))
  // Fights stay where they began, near somebody's home, instead of wandering off for ever.
  if (m.duel.mode !== 'in') { const far = _c.copy(T instanceof Vehicle && T.player ? T.pos : b.home).sub(V(b).pos).length(), most = b.o.leash ?? 450; if (far > most * 0.6) m.wish.dir.addScaledVector(_c.divideScalar(far), clamp((far - most * 0.6) / most) * 1.6) }
  go(b, T); shoot(b)
}
/** What pilots of vehicles are made from. The words are the same as for minds on foot. */
export const PILOTS: Record<string, KindDef> = {
  fighter: { about: 'comes in weaving, fires bursts, breaks off and turns round', set: { sight: 1500, damage: undefined }, start: 'patrol', init: start(guns(5)), states: { patrol(b) { if (scan(b, V(b).pos, b.o.sight)) return 'fight'; cruise(b) }, fight(b, dt) { if (!b.target) return 'patrol'; fightTick(b, dt, () => 0) } } },
  drone: { about: 'swirls at its target and bursts on it', set: { sight: 1500, damage: 18 }, start: 'patrol', init: start(() => []), states: {
    patrol(b) { if (scan(b, V(b).pos, b.o.sight)) return 'chase'; cruise(b) },
    chase(b) {
      const v = V(b), m = M(b), T = scan(b, v.pos, b.o.sight), w = m.wish; if (!T) return 'patrol'; middle(T, _c).addScaledVector(T.vel, 0.35); const d = _d.copy(_c).sub(v.pos), far = d.length(), q = b.g.time * 1.7 + m.duel.seed; w.dir.copy(d).normalize(); _l.set(Math.sin(q * 1.3), Math.cos(q * 1.7), Math.sin(q * 0.9 + 2)); w.dir.addScaledVector(_l, clamp(far / 340, 0.03, 0.6)); w.gas = far < 140 && v.forward.dot(d) < far * 0.5 ? 0.35 : 1; w.boost = far < 120 && b.skill > 0.5; w.fire = w.missile = false; go(b, T)
      if (middle(T, _c).distanceTo(v.pos) < sizeOf(T) * (T instanceof Vehicle && T.big ? 0 : 0.8) + sizeOf(v) + 3 || T instanceof Vehicle && T.big && b.g.physics.ray(v.center, v.forward, { max: sizeOf(v) + 6, ignore: v })?.entity === T) { if (!(T instanceof Vehicle && T.rolling > 0)) { T.hurt(b.o.damage, { from: v, kind: 'blast', point: v.center }); v.die({ amount: 0, kind: 'burst' }) } }
    } } },
  bomber: { about: 'goes for the biggest thing, lets go of its load, and leaves for another round', set: { sight: 3000, damage: undefined }, start: 'run', init: start((plane: boolean) => plane ? [{ kind: 'bomb', ammo: 2, refill: 7, damage: 70 }] : [{ kind: 'missile', name: t`Torpedoes` /* a weapon, max 12 */, ammo: 2, refill: 8, damage: 70, blast: 12, speed: 85, homing: 0.7, r: 0.6, lock: 0.5, color: '#ff5a7a' }]), states: {
    run(b) {
      const v = V(b), m = M(b), T = scan(b, v.pos, b.o.sight, (e) => -sizeOf(e) * 40), w = m.wish; w.boost = w.fire = w.missile = false; if (!T) return cruise(b); const P = middle(T, _c), d = P.distanceTo(v.pos), a = v.arms[0], bomb = a?.o.kind === 'bomb'; if (bomb) P.y += 60 + sizeOf(T); w.dir.copy(P).sub(v.pos).normalize(); w.gas = 0.75; go(b, T); if (!a || a.loaded < 1) return 'away'
      if (bomb) { const h = Math.max(1, v.pos.y - T.pos.y), t = Math.sqrt(2 * h / (b.g.physics.gravity * 0.9)); if (Math.hypot(T.pos.x + T.vel.x * t - v.pos.x - v.vel.x * t, T.pos.z + T.vel.z * t - v.pos.z - v.vel.z * t) < 9 + sizeOf(T) * 0.6) a.fire() } else if (d < a.o.range * 0.75 && v.lock >= 1 && b.every('load', 1.6)) a.fire(T)
      if (d < 70 + sizeOf(T) && !bomb) return 'away'
    },
    away: { enter(b) { aside(b.g, V(b).forward, M(b).duel.way) }, tick(b) { const m = M(b), w = m.wish, v = V(b); w.dir.copy(v.forward).addScaledVector(m.duel.way, 0.5); if (b.target) w.dir.addScaledVector(_c.copy(v.pos).sub(b.target.pos).normalize(), 0.8); w.gas = 1; w.boost = b.t < 2; w.fire = w.missile = false; go(b); if (b.t > 6 && (v.arms[0]?.loaded ?? 0) >= 1) return 'run' } },
  } },
  sniper: { about: 'keeps far away, draws a thin line on you, and fires along it', set: { sight: 2000, damage: undefined, cooldown: 3.4, windup: 1.5 }, start: 'stalk', init: start(() => [{ kind: 'beam', damage: 26, charge: 0, rate: 5, color: '#ff4a8a' }]), states: {
    stalk(b) {
      const v = V(b), m = M(b), T = scan(b, v.pos, b.o.sight), w = m.wish; if (!T) return cruise(b); const P = middle(T, _c), d = P.distanceTo(v.pos), reach = Math.min(650, (v.gun?.o.range ?? 900) * 0.7); w.dir.copy(P).sub(v.pos).normalize(); w.boost = w.fire = w.missile = false; const f = v.forward; w.gas = 0
      if (d > reach) w.gas = 0.9; else if (d < reach * 0.35) { w.dir.negate(); w.gas = 1; go(b, T); return } steerClear(v, w.dir, T); obey(v, w); if (v.kind === 'ship') v.controls.steer = m.side * 0.55; if (d < reach && f.dot(w.dir) > 0.99 && b.t > b.o.cooldown * (1.3 - b.skill * 0.5) && !b.ai.brains.some((x) => x !== b && x.on && x.state === 'aim' && x.target === T)) return 'aim'
    },
    aim: { enter(b) { const v = V(b); b.warn(b.o.windup); M(b).beam = b.g.beam(v.pos, v.local(0, 0, 900), { color: '#ff4a8a', width: 0.12, seconds: 0, power: 1.2 }) }, exit(b) { M(b).beam?.stop(0.1); M(b).turn = false }, tick(b) { const v = V(b), T = b.target, w = M(b).wish, left = b.o.windup - b.t; if (!T) return 'stalk'; if (left > 0.4) middle(T, w.dir).addScaledVector(T.vel, left).sub(v.center).normalize(); else if (M(b).beam) M(b).beam.width = 0.3; // from here on it no longer follows: change course now
      w.gas = 0; w.boost = false; obey(v, w); const aim = v.forward.dot(w.dir) > 0.97 ? w.dir : v.forward; M(b).beam?.set(v.center.addScaledVector(aim, v.half.z), v.center.addScaledVector(aim, 900)); if (left <= 0) { v.gun?.fire(undefined, aim); return 'stalk' } } },
  } },
  wingman: { about: 'flies beside its leader, covers it, and takes orders', set: { sight: 420, damage: undefined }, start: 'fly', init: start((plane: boolean) => [{ kind: plane ? 'cannon' : 'pulse', damage: plane ? 2.5 : 4, rate: plane ? 9 : 5 }], (_b, v) => { if (v._asked.hp === undefined) v.hp = v.maxHp = 120; if (v._asked.shield === undefined) v.shield = v.maxShield = 60 }), states: { fly: (b, dt) => { const L = leaderOf(b), m = M(b), v = V(b), o = m.order; if (!L) return fightTick(b, dt, () => cruise(b), v.pos, 1500); if (o === 'form' || v.pos.distanceTo(L.pos) > (o === 'attack' ? 2500 : 700)) { eye(b).take(undefined); return form(b, L) } if (o === 'attack' && m.mark?.alive) eye(b).take(m.mark); else { if (o === 'attack') m.order = undefined; const after = (e: Entity) => (e as any).brain?.target === L || (e as Vehicle).target === L ? -260 : 0; if (!scan(b, L.pos, b.o.sight, after)) return form(b, L) } dogfight(v, b.target, m.duel, b.skill, dt, m.wish, true); go(b, b.target); shoot(b) } } },
  escort: { about: 'stays with what it guards and goes for whoever comes near it', set: { sight: 500, damage: undefined }, start: 'fly', init: start(guns(5)), states: { fly: (b, dt) => { const L = b.o.leader ?? b.g.entities.find((e) => e instanceof Vehicle && e.big && e.alive && e.team === b.e.team); if (!L?.alive) return fightTick(b, dt, () => cruise(b)); M(b).leads = L.id; return fightTick(b, dt, () => form(b, L), L.pos, b.o.sight) } } },
  cruiser: { about: 'holds its course, or circles its target, and lets its turrets talk', set: { sight: 1200, damage: undefined }, start: 'fly', init: start(() => []), states: { fly: (b) => { const v = V(b), m = M(b), w = m.wish; if (b.asked.patrol) return cruise(b); const T = scan(b, v.pos, b.o.sight, (e) => -sizeOf(e) * 10); w.boost = w.fire = w.missile = false; if (!T || !b.asked.foe) { w.dir.copy(v.forward).setY(0).normalize(); w.gas = 0.6; obey(v, w); return } const d = _c.copy(T.pos).sub(v.pos), far = d.length(); w.dir.copy(d.normalize()); _d.crossVectors(w.dir, UP).multiplyScalar(m.side); w.dir.addScaledVector(_d, clamp((420 + v.half.z - far) / 200, 0, 2)).normalize(); w.gas = 0.7; obey(v, w) } } },
}
const ORDERS = ['attack', 'cover', 'form', 'free']
declare module '../../ai/brain' { interface Brain {
  /** Tells a wingman what to do: 'attack' (a target, else its leader's), 'cover' its leader, 'form' up and hold fire, 'free'. */
  order(what: 'attack' | 'cover' | 'form' | 'free', target?: Entity): void
} }
Brain.prototype.order = function (this: Brain, what, target) {
  if (!ORDERS.includes(what)) fail(`brain.order('${what}'): there is no such order.`, suggest(what, ORDERS)); if (this.kind !== 'wingman') { warn(`${this.e.label} got the order '${what}', but its brain is '${this.kind}'.`, "Only a wingman takes orders: brain: 'wingman'."); return } const m = this.mem; if (what === 'attack') { m.mark = target ?? (leaderOf(this) as Vehicle | undefined)?.target; if (!m.mark) return } m.order = what === 'cover' || what === 'free' ? undefined : what; m.placed = false; this.e.emit('order', { what, target: m.mark })
}
declare module '../vehicle' { interface Vehicle { /** @internal */ _mind?: { away: Vector3; t: number }; /** @internal how sharply it turns when no pilot holds it back */ _turn?: number; /** @internal minds that can steer it */ _minds: Record<string, KindDef> } }
Vehicle.prototype._minds = PILOTS

// ---- a person's place taken by the computer: it presses the player's own buttons ----
const hands = new WeakMap<Vehicle, { d: Duel; w: Wish; t: number }>()
/** Flies a player's craft towards a place, or fights somebody, through the player's input. Says true while it is at it. */
export function pressButtons(v: Vehicle, to: Entity | Vector3, fight: boolean, skill: number, dt: number) {
  const g = v.g, p = v.player!, i = p.input, has = (a: string) => g.inputs.index.has(a); let h = hands.get(v); if (!h) hands.set(v, h = { d: duel(g, 6), w: wish(), t: 0 }); const w = h.w, T = to instanceof Entity ? to : undefined
  if (fight && T) { v.target = T; v._sure = true; dogfight(v, T, h.d, skill, dt, w) } else { const P = T ? middle(T, _c) : _c.copy(to as Vector3), d = P.distanceTo(v.center); w.dir.copy(P).sub(v.center).normalize(); w.gas = d < v.vel.length() * 1.2 ? 0.45 : 1; w.boost = d > 400; w.fire = w.missile = false; w.roll = 0 }
  steerClear(v, w.dir, T); const yaw = Math.atan2(w.dir.x, w.dir.z), pitch = -Math.asin(clamp(w.dir.y, -1, 1)), hold: string[] = [], press: string[] = []; h.t -= dt
  if (w.fire && has('fire') && gunWay(v, w.dir, _d).dot(w.dir) > 0.9975) hold.push('fire'); if (w.boost && has('boost') && v.nitro > 0.15) hold.push('boost'); if (w.slide && has('drift')) hold.push('drift'); w.slide = false; if (w.missile && has('missile') && h.t <= 0) { press.push('missile'); h.t = 1.2 } if (w.roll && has('roll')) press.push('roll')
  const looks = v.steerBy === 'look' && (v.kind === 'ship' || v.kind === 'plane'), go = w.gas > 0.8 ? 1 : w.gas < 0.5 ? -0.6 : 0
  if (looks) { i.set({ yaw, pitch, move: [0, p.device === 'touch' || v.kind === 'plane' && p.device === 'gamepad' ? 0 : go], hold, press }); if (p.local && !p.bot) { p.camera.yaw = yaw; p.camera.pitch = pitch } }
  else { const off = Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw)), nose = Math.asin(clamp(v.forward.y, -1, 1)); if (go > 0 && has('gas')) hold.push('gas'); if (go < 0 && has('brake') && v.kind !== 'heli') hold.push('brake'); const rise = fight ? climb(v, w.dir.y) : w.dir.y; if (v.kind === 'heli' && Math.abs(rise) > 0.12) { const b = rise > 0 ? 'up' : 'down'; if (has(b)) hold.push(b) } i.set({ move: [clamp(-off * 2, -1, 1), v.kind === 'heli' ? (Math.abs(off) > 1.4 ? 0 : w.gas) : clamp((-pitch - nose) * 2.5, -1, 1) * (v.invert ? -1 : 1)], hold, press }) }
}
Vehicle.prototype._buttons = function (to, fight, skill, dt) { pressButtons(this, to, fight, skill, dt) }
declare module '../vehicle' { interface Vehicle { /** @internal flies it for its player, through the player's buttons */ _buttons(to: Entity | Vector3, fight: boolean, skill: number, dt: number): void } }
