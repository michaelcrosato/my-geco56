// What floats: loose things by the push of the water on every corner of them, whatever else is told to with e.float(). And what happens when somebody falls in.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, warn } from '../core/errors'
import { clamp, smooth } from '../core/math'
import { boxOf } from '../char/motion/knobs'
import type { Body } from '../physics/physics'
import { corners, girthOf, LASTS, wakesOf } from './wakes'
import type { Water } from './water'
import { FALL } from './waves'

export interface FloatOptions {
  /** Metres of it that lie under the water. Default: up to where its pos is, as for boats built with their waterline at 0; what stands on its pos lies a third deep. */
  draught?: number
  /** How much of the waves it goes up and down with, 0 to 1. Default 1. */
  bob?: number
  /** How far it leans with them, 0 to 1. Default 1; tall things, such as a lighthouse buoy, look better with 0.5. */
  sway?: number
  /** Metres that waves, wakes and currents may push it off its place, like a boat on its rope. It comes back by itself. Default 0. */
  drift?: number
}
/** Something that rides on the water without being loose. */
export interface Afloat {
  o: FloatOptions; /** How high its pos is over the water while that lies still, how deep it lies in it, and where along its sides and ends it is carried. */ up: number; deep: number; w: number; l: number; /** How quickly it follows the water, in radians per second. */ quick: number
  /** Where it is moored, and where it was put last. */ home: Vector3; at: Vector3; vel: Vector3; /** Which way its top leans from upright, how fast that changes, how it stands when it does not, and how it was turned last. */ lean: Vector3; turns: Vector3; level: Quaternion; tilt: Quaternion; set: Quaternion; /** Along its length, and how far below its pos its underside is: there it comes to lie where the water leaves it. */ sin: number; cos: number; low: number; /** How steeply it leans then, until its side rests on the ground as well: 0 for whatever stands on a flat bottom. */ rests: number
}

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _r = new Vector3(), _t = new Vector3(), _w = new Vector3(), _q = new Quaternion(), UP = new Vector3(0, 1, 0), AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const, ONLY = [AXES[1]]
/** How waves carry along what floats on them: a crest that passes takes it with it a little. */
const CARRY = 9

/** Height of all water at a place, and how steeply it rises along x and z, over so many metres. */
function lies(g: Game, x: number, z: number, over: number, out: Vector3): number {
  const y = g.water.height(x, z); if (y === -Infinity) return y; const a = g.water.height(x + over, z), b = g.water.height(x - over, z), c = g.water.height(x, z + over), d = g.water.height(x, z - over), far = 1 / (2 * over)
  out.set((Number.isFinite(a) ? a : y) - (Number.isFinite(b) ? b : y), 0, (Number.isFinite(c) ? c : y) - (Number.isFinite(d) ? d : y)).multiplyScalar(far); return y
}
/** The water that something lies in. g.water.at() would find the thing itself, which stands out of it. */
export const poolAt = (g: Game, x: number, z: number) => { let top: Water | undefined, high = -Infinity; for (const w of g.water.all) { const y = w.alive ? w.still(x, z) : -Infinity; if (y > high) { high = y; top = w } } return top }
/** Which way the water pushes what floats there, in metres per second squared: down the slope of a wave, and with the crests that pass. */
function pushes(g: Game, x: number, z: number, slope: Vector3 | undefined, out: Vector3) {
  wakesOf(g).height(x, z, _w); const k = -_w.y * CARRY, s = slope ?? _w; out.set(-FALL * s.x + clamp(k * _w.x, -6, 6), 0, -FALL * s.z + clamp(k * _w.z, -6, 6)); return out
}
/** What a blow on the water beside it does to something that floats: it throws it outwards, and for a while the hollow that is left does not draw it back in. push loses what goes that way, vel gets the rest at once. heavy: how much less it hears of that. */
function blasts(g: Game, x: number, z: number, push: Vector3, vel: Vector3, heavy: number) {
  for (const b of wakesOf(g).blows) {
    const dx = x - b.x, dz = z - b.z, d2 = dx * dx + dz * dz; if (d2 >= b.reach * b.reach || d2 < 0.0025) continue; const d = Math.sqrt(d2), k = 1 - d2 / (b.reach * b.reach), into = -(push.x * dx + push.z * dz) / d
    if (into > 0) { push.x += dx / d * into; push.z += dz / d * into } if (b.age === 0) { vel.x += dx / d * b.speed * k * heavy; vel.z += dz / d * b.speed * k * heavy }
  }
}
/** Turns something loose the right way up on the water: what float() was told of stands on its own underside, everything else on whichever of its sides is lowest already. The larger, the slower. */
function rights(b: Body, slope: Vector3, own: Entity['_ballast'], r: number, under: number, dt: number) {
  const { quat: q } = b.e; let up = 0; for (const [x, y, z] of own ? ONLY : AXES) { _r.set(x, y, z).applyQuaternion(q); if (Math.abs(_r.y) > Math.abs(up)) { up = _r.y; _w.copy(_r) } } if (up < 0 && !own) _w.negate(); if (!up) _w.set(1, 0, 0).applyQuaternion(q)
  const sway = own?.sway ?? 1, wet = Math.min(1, under * 2.5); _t.set(-slope.x * sway, 1, -slope.z * sway).normalize(); const over = _w.dot(_t) < 0; _w.cross(_t); const l = _w.length(); if (over) { if (l > 1e-3) _w.divideScalar(l); else _w.set(0, 0, 1).applyQuaternion(q).setY(0) }
  b.spin.addScaledVector(_w, 30 / Math.max(0.4, r) * wet * dt); const calms = 1 - 2.6 * wet * dt; b.spin.x *= calms; b.spin.z *= calms
}
/** Metres of water in which waves carry things ashore, and in which they do so with all they have. */
const SURF = 1.7, BREAKS = 0.7
/** Close to a beach a wave no longer goes to and fro: every crest takes along whatever floats, up the beach, and the water that runs back leaves most of it there. What has touched ground already is picked up once more by the next crest and set down further up. So what one washes to the shore comes to lie on the sand. */
function surf(g: Game, x: number, z: number, top: number, own: number, out: Vector3, low: number, vel: Vector3) {
  const land = g.terrainHeight; if (!land) return; const bed = land(x, z), deep = top - bed; if (deep > SURF || deep < -0.2) return; const gx = (land(x + 1, z) - land(x - 1, z)) / 2, gz = (land(x, z + 1) - land(x, z - 1)) / 2, l = Math.sqrt(gx * gx + gz * gz); if (l < 0.015 || l > 1.2) return
  // The last water of a wave runs up further than its crest is to be seen: so one looks for that a few metres out as well.
  const W = wakesOf(g), k = 1 - smooth(BREAKS, SURF, deep), ux = gx / l, uz = gz / l; let wave = 0, rise = 0; for (const [far, share] of RUNS) { const h = W.height(x - ux * far, z - uz * far, _w) * share; if (h > wave) wave = h; if (h > 0.02 && _w.y > rise) rise = _w.y }
  const back = Math.max(0, -(out.x * ux + out.z * uz)) * 0.85 * k, on = k * (own * 0.7 + 16 * Math.min(wave, 0.5)); out.x += ux * (back + on); out.z += uz * (back + on)
  if (low < bed + 0.1 && rise > 0.12 && vel.x * ux + vel.z * uz < 0.8) { vel.x += ux * 1.6; vel.z += uz * 1.6; vel.y = Math.max(vel.y, 1.4) }
}
const RUNS = [[0, 1], [2, 0.8], [4, 0.6]] as const

/** On every step: loose things are pushed up by the water they are in, corner by corner, slowed by it and carried by its current. */
export function float(g: Game, dt: number) {
  const { gravity } = g.physics, W = wakesOf(g)
  for (const b of g.physics.bodies) {
    if (b.kind !== 'dynamic') continue; const e = b.e; if (e.tags.has('sinks')) continue
    const s = girthOf(b), { pos: p, quat: q, vel: v, _ballast: own } = e, rest = own?.share ?? 0.55, hull = 'half' in e /* a vehicle keeps itself upright, by rules of its own */, small = Math.max(0.05, Math.min(s.half.x, s.half.y, s.half.z)), top = g.water.height(p.x, p.z); if (top === -Infinity) continue
    // Half its height as it is turned now: of a crate on its edge other than of one that lies flat.
    const { half: h } = s, high = hull ? small : Math.max(0.05, Math.abs(2 * (q.x * q.y + q.w * q.z)) * h.x + Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) * h.y + Math.abs(2 * (q.y * q.z - q.w * q.x)) * h.z), mid = _c.copy(s.mid).applyQuaternion(q).add(p); if (hull) mid.copy(p); if (top < mid.y - high - 0.5) continue
    let under: number; const pool = poolAt(g, p.x, p.z) ?? g.water.all[0]; pool.flowAt(p.x, p.z, _a)
    const kind = hull ? (e as { kind?: string }).kind : undefined; if (kind === 'hover') continue; const boat = kind === 'boat' /* its own rules hold it on the water, which only slows it */
    if (boat) { // the waves of others shove it about while it lies there or goes slowly
      under = p.y - top > 0.8 ? 0 : 0.17; const still = under && 1 - smooth(2, 7, Math.sqrt(v.x * v.x + v.z * v.z)); if (still > 0 && (W.waves.tiles.length || W.blows.length)) { const light = 0.6 * Math.min(1, 900 / b.mass) * still; pushes(g, p.x, p.z, undefined, _t); blasts(g, p.x, p.z, _t, v, light * 0.7); v.x += _t.x * light * dt; v.z += _t.z * light * dt }
    } else if (hull) under = clamp((top - (p.y - high)) / (2 * high)); else {
      const y = lies(g, mid.x, mid.z, Math.max(0.3, s.r * 0.7), _b); under = 0
      for (let i = 0; i < 8; i++) { _r.set(i & 1 ? h.x : -h.x, i & 2 ? h.y : -h.y, i & 4 ? h.z : -h.z).multiplyScalar(0.62).applyQuaternion(q); under += clamp((y + _b.x * _r.x + _b.z * _r.z - (mid.y + _r.y)) / high + 0.5) / 8 } // eight corners, each of which has its share of the weight
      if (under > 0) {
        if (!s.ball) rights(b, _b, own, s.r, under, dt); pushes(g, mid.x, mid.z, _b, _t); surf(g, mid.x, mid.z, y, pool.look.waves, _t, mid.y - high, v); if (W.blows.length) blasts(g, mid.x, mid.z, _t, v, Math.min(1, 1.2 / s.r))
        v.x += _t.x * under / rest * dt; v.z += _t.z * under / rest * dt
      }
    }
    if (under <= 0) continue; const drag = 1 - Math.min(0.9, 2.6 * under * dt)
    if (!boat) { v.y += gravity * under / rest * dt; v.y *= drag } v.x = _a.x + (v.x - _a.x) * drag; v.z = _a.z + (v.z - _a.z) * drag; b.spin.multiplyScalar(drag)
  }
  for (const e of g.entities) if (e._afloat) ride(g, e, e._afloat, dt); else if ('mover' in e && e.body?.kind !== 'dynamic') wafts(g, e as Swims, dt)
  let k = 0; for (const b of W.blows) if (++b.age <= LASTS) W.blows[k++] = b; W.blows.length = k
}
interface Swims extends Entity { mover: { blown: Vector3 }; swimming?: boolean; /** People feel a current by themselves (char/motion/people.ts). */ cues?: unknown; radius?: number }
/** Seconds after he came in from which on waves begin to carry somebody, and from which on they do so with all they have: until then he lies in what he has thrown up himself. */
const OWN = [1.5, 5] as const
/** Waves carry whoever swims as well, less than what is loose, for he works against them, and the larger the less. His speed by them is kept apart from what he does himself. What comes towards him while he swims does not hold him up: it is his own bow wave. */
function wafts(g: Game, e: Swims, dt: number) {
  const W = wakesOf(g), { x, z } = e.pos; let a = e._adrift; if (e.parent) return; if (e.swimming && !e.cues && e.alive) { poolAt(g, x, z)?.flowAt(x, z, _a); e.mover.blown.x += _a.x; e.mover.blown.z += _a.z } if (!a && !W.waves.tiles.length && !W.blows.length) return
  if (e.alive && e.swimming) {
    a ??= e._adrift = new Vector3(); const light = 0.55 * Math.min(1, 0.5 / (e.radius ?? 0.4)), { x: vx, z: vz } = e.vel, fast = Math.sqrt(vx * vx + vz * vz), long = smooth(OWN[0], OWN[1], g.time - (soaked.get(e)?.since ?? -9)); pushes(g, x, z, undefined, _b).multiplyScalar(long)
    if (fast > 0.2) { const into = Math.max(0, -(_b.x * vx + _b.z * vz)) / (fast * fast); _b.x += vx * into; _b.z += vz * into } blasts(g, x, z, _b, a, light * long); a.x += _b.x * light * dt; a.z += _b.z * light * dt
  } else if (!a) return
  const k = 1 - 1.3 * dt; a.x *= k; a.z *= k; if (a.x * a.x + a.z * a.z < 1e-4) { e._adrift = undefined; return } e.mover.blown.x += a.x; e.mover.blown.z += a.z
}
/** Which way it points when it stands like that: whichever of its own axes lies, the last first. */
function heads(f: { sin: number; cos: number }, q: Quaternion) { for (const [x, y, z] of [AXES[2], AXES[1], AXES[0]]) { _r.set(x, y, z).applyQuaternion(q); const l = Math.sqrt(_r.x * _r.x + _r.z * _r.z); if (l > 0.5) { f.sin = _r.x / l; f.cos = _r.z / l; return } } }
/** How something lies on dry land that has a keel or a point below: over on its side, as a slope. */
function bilge(b: Body | undefined, q: Quaternion, { sin, cos }: { sin: number; cos: number }, long: boolean): number {
  if (!b) return 0; const at: number[] = []; let low = 1e9, wide = 0.01; corners(b, (v) => { v.applyQuaternion(q); const side = Math.abs(v.x * cos - v.z * sin); low = Math.min(low, v.y); wide = Math.max(wide, side); at.push(side, v.y) })
  let least = 9; for (let i = 0; i < at.length; i += 2) if (at[i] > wide * 0.55) least = Math.min(least, (at[i + 1] - low) / at[i]); return least < 0.06 ? 0 : clamp(Math.max(least, long ? 0.42 : 0), 0, 1)
}
/** Keeps something on the water that nobody else moves. It follows as a weight on a spring: small things at once, large ones slowly, and long ones do not hear of short waves. */
function ride(g: Game, e: Entity, f: Afloat, dt: number) {
  const { pos: p } = e, top = g.water.height(p.x, p.z); if (!e.alive || e.parent || top === -Infinity) return; const { bob = 1, drift = 0 } = f.o, { l, w, vel: v, lean: n, turns: u, home, level } = f
  if (Math.abs(e.quat.dot(f.set)) < 0.9999999) { heads(f, level.copy(f.tilt).conjugate().multiply(e.quat)) } /* the game has turned it */ home.x += p.x - f.at.x; home.z += p.z - f.at.z
  const { sin, cos } = f, at = (x: number, z: number) => { const y = g.water.height(x, z); return y === -Infinity ? top : y }, pool = poolAt(g, p.x, p.z), still = pool && !pool.line ? pool.level : top
  const bow = at(p.x + sin * l, p.z + cos * l), stern = at(p.x - sin * l, p.z - cos * l), left = at(p.x + cos * w, p.z - sin * w), right = at(p.x - cos * w, p.z + sin * w), ground = g.terrainHeight?.(p.x, p.z) ?? -Infinity, wet = f.up + still + ((top * 2 + bow + stern + left + right) / 6 - still) * bob, dry = ground + f.low / Math.sqrt(1 + n.x * n.x + n.z * n.z), y = Math.max(wet, dry)
  let rises = (bow - stern) / (2 * l), leans = (left - right) / (2 * w), sway = f.o.sway ?? 1, k = f.quick; if (dry > wet) { // the tide has left it: it lies as the ground does, and falls over on its side the less water there is to hold it
    const land = (x: number, z: number) => g.terrainHeight!(x, z); rises = (land(p.x + sin * l, p.z + cos * l) - land(p.x - sin * l, p.z - cos * l)) / (2 * l); leans = (land(p.x + cos * w, p.z - sin * w) - land(p.x - cos * w, p.z + sin * w)) / (2 * w) + f.rests * clamp((dry - wet) / Math.max(0.1, f.deep * 0.8)); sway = 1; k = Math.min(k, 4)
  }
  v.y += ((y - p.y) * k * k - v.y * 1.3 * k) * dt; if (Math.abs(y - p.y) > 4) { p.y = y; v.y = 0 } p.y += v.y * dt
  u.x += ((-(rises * sin + leans * cos) * sway - n.x) * k * k - u.x * 0.6 * k) * dt; u.z += ((-(rises * cos - leans * sin) * sway - n.z) * k * k - u.z * 0.6 * k) * dt; n.x = clamp(n.x + u.x * dt, -1.2, 1.2); n.z = clamp(n.z + u.z * dt, -1.2, 1.2)
  if (drift > 0 && wet >= dry) { // on its rope: free for a while, then held ever harder
    _b.set(rises * sin + leans * cos, 0, rises * cos - leans * sin); pushes(g, p.x, p.z, _b, _a); blasts(g, p.x, p.z, _a, v, Math.min(1, 1.2 / Math.sqrt(l * w))); if (pool) pool.flowAt(p.x, p.z, _r); else _r.set(0, 0, 0); const dx = p.x - home.x, dz = p.z - home.z, off = Math.sqrt(dx * dx + dz * dz), tight = 0.25 + 9 * Math.max(0, off / drift - 0.6), out = off > drift ? Math.max(0, v.x * dx + v.z * dz) / (off * off) * 0.35 : 0 /* the rope is out: hardly any further */; v.x -= dx * out; v.z -= dz * out
    v.x += (_a.x + (_r.x - v.x) * 0.9 - dx * tight) * dt; v.z += (_a.z + (_r.z - v.z) * 0.9 - dz * tight) * dt; p.x += v.x * dt; p.z += v.z * dt
  }
  e.quat.copy(f.tilt.setFromUnitVectors(UP, _t.set(n.x, 1, n.z).normalize())).multiply(level); e._yaw = null; f.set.copy(e.quat); f.at.copy(p)
}
/** Who is in the water, and since when. */
const soaked = new WeakMap<Entity, { wet: boolean; since: number }>()
/** Whoever drops or wades into water tells the game: g.on('splash', (e, { kind, speed, at }) => …). */
export function plunge(g: Game) {
  for (const e of g.entities) {
    const kind = e.body?.kind; if (e.asleep || !kind && !e.tags.size && !('mover' in e)) continue /* most of what there is neither falls nor wades */; if (e.tags.has('shot')) { if (e.vel.y < 0) struck(g, _a.copy(e.pos).addScaledVector(e.vel, -1 / 60), e.pos, 0.2); continue }
    const walks = 'mover' in e; if (!walks && kind !== 'dynamic' && kind !== 'kinematic') continue
    const was = soaked.get(e), top = g.water.height(e.pos.x, e.pos.z), wet = top > e.pos.y + (was?.wet ? -0.6 : walks ? 0.2 : 0); if (wet === was?.wet) continue
    soaked.set(e, { wet, since: was ? g.time : -9 }); if (!wet || !was || e._afloat) continue
    const speed = e.vel.length(), at = new Vector3(e.pos.x, top, e.pos.z); e.emit('splash', { kind: g.water.at(at.x, at.z)?.kind ?? 'lake', speed, at }); if ((e as { kind?: string }).kind === 'boat' && 'half' in e) continue /* a hull that comes down throws up its own (Vehicle.land) */; const r = (e as { radius?: number }).radius ?? (e.body && !('half' in e) ? girthOf(e.body).r : 0.4)
    // Whoever drops into deep water shows it himself (char/motion/people.ts), so that it comes at once where the world comes after him.
    const shown = 'cues' in e && e.vel.y < -6 && g.water.depth(e.pos.x, e.pos.z) > ((e as { height?: number }).height ?? 1.8) * 0.7; if (speed > 1.5) spray(g, at, clamp((walks ? Math.min(speed, 8.5) /* a body slips in, however fast it comes */ : speed) * 0.13 * r / 0.4, 0.2, 3), e.vel, r, shown)
  }
}
/** A shot that comes through the surface on its way: the water jumps up there. */
export function struck(g: Game, from: Vector3, to: Vector3, power: number) {
  const top = g.water.height(to.x, to.z); if (top === -Infinity || to.y > top || from.y < g.water.height(from.x, from.z) || power <= 0) return; let a = 0, b = 1
  for (let i = 0; i < 9; i++) { const k = (a + b) / 2, y = g.water.height(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k); if (from.y + (to.y - from.y) * k > y) a = k; else b = k } spray(g, _c.copy(from).lerp(to, b), power)
}
/** Water that is thrown up, never larger than somebody who jumps in. What comes in fast throws it to both sides and leaves it behind. */
export function spray(g: Game, at: Vector3, power: number, vel?: Vector3, r = 0.4, shown = false) {
  const w = g.water.at(at.x, at.z), fast = vel ? Math.hypot(vel.x, vel.z) : 0, o = { scale: Math.min(1, 0.4 + power * 0.7), ...(w && !['lake', 'river', 'ocean'].includes(w.kind) ? { color: w.tint } : {}) }; wakesOf(g).hold(at.x, at.z, Math.min(20, 0.4 + power * 0.5), 0.08 + power * Math.sqrt(power) * 0.3, 0.2, clamp((power - 0.6) * 0.6, 0.1, 1) /* somebody who jumps in throws up a little that is gone in a moment, a boulder whitens the place */); if (shown) return
  try {
    if (!vel || fast < 5) return void g.fx?.('plunge' /* its rings are real ones */, at, o); const x = vel.x / fast, z = vel.z / fast
    for (const s of [-1, 1]) g.fx?.('spray', [at.x + z * r * s, at.y, at.z - x * r * s], { ...o, dir: [z * s - x * 0.4, 0.9, -x * s - z * 0.4], ...(s > 0 ? { sfx: false } : {}) })
  } catch { /* this build has no such effect */ }
}
/** Lets something ride on the water: see Entity.float below. */
export function floats() {
  Entity.prototype.float = function (this: Entity, o: FloatOptions | false = {}): Entity {
    if (o === false) { this._afloat = this._ballast = undefined; return this } check(o, 'FloatOptions', `${this.label}.float`); for (const k of ['draught', 'bob', 'sway', 'drift'] as const) if (o[k]! < 0) fail(`${this.label}.float(): ${k} is ${o[k]}.`, `Give 0 or more: ${k === 'drift' ? 'how many metres it may be pushed off its place' : k === 'draught' ? 'how many metres of it lie under the water' : 'how much of the waves it goes along with, 1 is all of them'}.`)
    if ('mover' in this) fail(`${this.label}.float(): people and creatures swim by themselves.`, 'Leave it out. float() is for things: buoys, rafts, moored boats, crates.'); if ('controls' in this && 'rider' in this) fail(`${this.label}.float(): a vehicle goes by rules of its own.`, "Leave it out: g.vehicle('boat') lies on the water by itself, and so does what a g.actor settles there. A car needs a raft: raft.float() under it.")
    if (this.g.water.height(this.pos.x, this.pos.z) === -Infinity) fail(`${this.label}.float(): there is no water at [${Math.round(this.pos.x)}, ${Math.round(this.pos.z)}].`, 'Make the water first, g.water({ … }), and put the thing on it: pos: [x, 0, z].')
    const { min: a, max: b } = boxOf(this), way = { sin: 0, cos: 1 }; heads(way, this.quat); let low = 1e9, high = -1e9, w = 0.15, l = 0.15
    for (let i = 0; i < 8; i++) { _r.set(i & 1 ? a.x : b.x, i & 2 ? a.y : b.y, i & 4 ? a.z : b.z).applyQuaternion(this.quat); low = Math.min(low, _r.y); high = Math.max(high, _r.y); l = Math.max(l, Math.abs(_r.x * way.sin + _r.z * way.cos)); w = Math.max(w, Math.abs(_r.x * way.cos - _r.z * way.sin)) } const tall = Math.max(0.05, high - low); if (this.body?.kind === 'dynamic') { this._ballast = { share: clamp(o.draught !== undefined ? o.draught / tall : 0.42, 0.05, 0.95), sway: o.sway ?? 1 }; if (o.drift || o.bob !== undefined) warn(`${this.label}.float(): drift and bob are for what is moored. This is loose, so waves carry it wherever they go.`, "Leave them out, or make it with body: 'kinematic'."); return this }
    this.body?._loosen(); const size = Math.sqrt(w * l), up = o.draught !== undefined ? -low - o.draught : low < -0.03 * tall ? 0 : -low - tall * 0.33
    this._afloat = { o, up, deep: Math.max(0.02, -low - up), w: w * 0.7, l: l * 0.7, quick: clamp(9 / Math.sqrt(size), 1.6, 12), home: this.pos.clone(), at: this.pos.clone(), vel: new Vector3(), lean: new Vector3(), turns: new Vector3(), level: this.quat.clone(), tilt: new Quaternion(), set: this.quat.clone(), low: -low, rests: bilge(this.body, this.quat, way, l > w * 1.3), ...way }; this.pos.y = Math.max(this.g.water.height(this.pos.x, this.pos.z) + up, (this.g.terrainHeight?.(this.pos.x, this.pos.z) ?? -Infinity) - low); this._snap(); return this
  }
}
declare module '../core/entity' {
  interface Entity {
    /** Rides on the water, as buoys, rafts and moored boats do; what is loose keeps upright. See docs wakes. false: no more. */
    float(o?: FloatOptions | false): this
    /** @internal */ _afloat?: Afloat; /** @internal What is loose and has been told to float: how much of it lies in the water, and how far it leans with the waves. The side that was made to be on top comes back up. */ _ballast?: { share: number; sway: number }; /** @internal Metres per second at which waves carry somebody who swims. */ _adrift?: Vector3
  }
}
