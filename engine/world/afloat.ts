// What floats: loose things by the push of the water on every corner of them, whatever else is told to with e.float(). And what happens when somebody falls in.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, warn } from '../core/errors'
import { clamp } from '../core/math'
import { boxOf } from '../char/motion/knobs'
import { girthOf, wakesOf } from './wakes'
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
  /** Where it is moored, and where it was put last. */ home: Vector3; at: Vector3; vel: Vector3; /** Which way its top leans from upright, how fast that changes, and how it stands when it does not. */ lean: Vector3; turns: Vector3; level: Quaternion; set: Quaternion
}

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _r = new Vector3(), _t = new Vector3(), _w = new Vector3(), _q = new Quaternion(), UP = new Vector3(0, 1, 0), AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const, ONLY = [AXES[1]]
/** How waves carry along what floats on them: a crest that passes takes it with it a little. */
const CARRY = 9

/** Height of all water at a place, and how steeply it rises along x and z, over so many metres. */
function lies(g: Game, x: number, z: number, over: number, out: Vector3): number {
  const y = g.water.height(x, z); if (y === -Infinity) return y; const a = g.water.height(x + over, z), b = g.water.height(x - over, z), c = g.water.height(x, z + over), d = g.water.height(x, z - over), far = 1 / (2 * over)
  out.set((Number.isFinite(a) ? a : y) - (Number.isFinite(b) ? b : y), 0, (Number.isFinite(c) ? c : y) - (Number.isFinite(d) ? d : y)).multiplyScalar(far); return y
}
/** Which way the water pushes what floats there, in metres per second squared: down the slope of a wave, and with the crests that pass. */
function pushes(g: Game, x: number, z: number, slope: Vector3, out: Vector3) { wakesOf(g).height(x, z, _w); const k = -_w.y * CARRY; return out.set(-FALL * slope.x + clamp(k * _w.x, -6, 6), 0, -FALL * slope.z + clamp(k * _w.z, -6, 6)) }

/** On every step: loose things are pushed up by the water they are in, corner by corner, slowed by it and carried by its current. */
export function float(g: Game, dt: number) {
  const { gravity } = g.physics
  for (const b of g.physics.bodies) {
    if (b.kind !== 'dynamic') continue; const e = b.e; if (e.tags.has('sinks')) continue
    const s = girthOf(b), { pos: p, quat: q, vel: v, _ballast: own } = e, rest = own?.share ?? 0.55, hull = 'half' in e /* a vehicle keeps itself upright, by rules of its own */, small = Math.max(0.05, Math.min(s.half.x, s.half.y, s.half.z)), top = g.water.height(p.x, p.z); if (top === -Infinity) continue
    // Half its height as it is turned now: of a crate on its edge other than of one that lies flat.
    const { half: h } = s, high = hull ? small : Math.max(0.05, Math.abs(2 * (q.x * q.y + q.w * q.z)) * h.x + Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) * h.y + Math.abs(2 * (q.y * q.z - q.w * q.x)) * h.z), mid = _c.copy(s.mid).applyQuaternion(q).add(p); if (hull) mid.copy(p); if (top < mid.y - high - 0.5) continue
    let under: number; const w = g.water.at(p.x, p.z) ?? g.water.all[0]; w.flowAt(p.x, p.z, _a)
    const kind = hull ? (e as { kind?: string }).kind : undefined; if (kind === 'hover') continue; const boat = kind === 'boat' /* its own rules hold it on the water, which only slows it */
    if (boat) under = p.y - top > 0.8 ? 0 : 0.17; else if (hull) under = clamp((top - (p.y - high)) / (2 * high)); else {
      const y = lies(g, mid.x, mid.z, Math.max(0.3, s.r * 0.7), _b); under = 0; _t.set(0, 0, 0)
      for (let i = 0; i < 8; i++) { // eight corners, each of which has its share of the weight
        _r.set(i & 1 ? h.x : -h.x, i & 2 ? h.y : -h.y, i & 4 ? h.z : -h.z).multiplyScalar(0.62).applyQuaternion(q); const at = y + _b.x * _r.x + _b.z * _r.z, deep = clamp((at - (mid.y + _r.y)) / high + 0.5) / 8; under += deep; if (!s.ball) { _t.x -= _r.z * deep; _t.z += _r.x * deep }
      }
      if (under > 0) { // what turns it, against its own weight: along its own axes
        const lift = gravity / rest; _t.multiplyScalar(lift * dt).applyQuaternion(_q.copy(q).conjugate()); _t.set(_t.x * 3 / (h.y * h.y + h.z * h.z), _t.y * 3 / (h.x * h.x + h.z * h.z), _t.z * 3 / (h.x * h.x + h.y * h.y)).applyQuaternion(q); b.spin.add(_t)
        // A cube of wood really floats on its edge. Here it is ballasted: the side that is nearly on top comes to lie flat on the water.
        if (!s.ball) { let up = 0; for (const [x, y, z] of own ? ONLY : AXES) { _r.set(x, y, z).applyQuaternion(q); if (Math.abs(_r.y) > Math.abs(up)) { up = _r.y; _w.copy(_r) } } if (up < 0 && !own) _w.negate(); b.spin.add(_w.cross(_t.set(-_b.x * (own?.sway ?? 1), 1, -_b.z * (own?.sway ?? 1)).normalize()).multiplyScalar((own ? 34 : 22) * under * dt)) }
        pushes(g, mid.x, mid.z, _b, _t); v.x += _t.x * under / rest * dt; v.z += _t.z * under / rest * dt
      }
    }
    if (under <= 0) continue; const drag = 1 - Math.min(0.9, 2.6 * under * dt)
    if (!boat) { v.y += gravity * under / rest * dt; v.y *= drag } v.x = _a.x * under + (v.x - _a.x * under) * drag; v.z = _a.z * under + (v.z - _a.z * under) * drag; b.spin.multiplyScalar(drag)
  }
  for (const e of g.entities) if (e._afloat) ride(g, e, e._afloat, dt)
}
/** A turn round the up axis alone, from whichever way something faces. */
function upright(q: Quaternion, out: Quaternion) { const s = 2 * (q.x * q.z + q.w * q.y), c = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.sqrt(s * s + c * c) || 1, w = Math.sqrt(Math.max(0, (1 + c / l) / 2)); return w > 1e-4 ? out.set(0, s / l / (2 * w), 0, w) : out.set(0, 1, 0, 0) }
/** Keeps something on the water that nobody else moves. It follows as a weight on a spring: small things at once, large ones slowly, and long ones do not hear of short waves. */
function ride(g: Game, e: Entity, f: Afloat, dt: number) {
  const { pos: p } = e, top = g.water.height(p.x, p.z); if (!e.alive || e.parent || top === -Infinity) return; const { bob = 1, sway = 1, drift = 0 } = f.o, { l, w, quick: k, vel: v, lean: n, turns: u, home, level } = f
  if (Math.abs(e.quat.dot(f.set)) < 0.9999999) upright(e.quat, level) /* the game has turned it */; home.x += p.x - f.at.x; home.z += p.z - f.at.z
  const sin = 2 * level.w * level.y, cos = 1 - 2 * level.y * level.y, at = (x: number, z: number) => { const y = g.water.height(x, z); return y === -Infinity ? top : y }, still = g.water.at(p.x, p.z)?.level ?? top
  const bow = at(p.x + sin * l, p.z + cos * l), stern = at(p.x - sin * l, p.z - cos * l), left = at(p.x + cos * w, p.z - sin * w), right = at(p.x - cos * w, p.z + sin * w), y = f.up + still + ((top * 2 + bow + stern + left + right) / 6 - still) * bob, rises = (bow - stern) / (2 * l), leans = (left - right) / (2 * w)
  v.y += ((y - p.y) * k * k - v.y * 1.3 * k) * dt; if (Math.abs(y - p.y) > 4) { p.y = y; v.y = 0 } p.y += v.y * dt
  u.x += ((-(rises * sin + leans * cos) * sway - n.x) * k * k - u.x * 0.6 * k) * dt; u.z += ((-(rises * cos - leans * sin) * sway - n.z) * k * k - u.z * 0.6 * k) * dt; n.x = clamp(n.x + u.x * dt, -0.7, 0.7); n.z = clamp(n.z + u.z * dt, -0.7, 0.7)
  if (drift > 0) { // on its rope: free for a while, then held ever harder
    _b.set(rises * sin + leans * cos, 0, rises * cos - leans * sin); pushes(g, p.x, p.z, _b, _a); g.water.at(p.x, p.z)?.flowAt(p.x, p.z, _r); const dx = p.x - home.x, dz = p.z - home.z, tight = 0.25 + 9 * Math.max(0, Math.sqrt(dx * dx + dz * dz) / drift - 0.6)
    v.x += (_a.x + (_r.x - v.x) * 0.9 - dx * tight) * dt; v.z += (_a.z + (_r.z - v.z) * 0.9 - dz * tight) * dt; p.x += v.x * dt; p.z += v.z * dt
  }
  e.quat.setFromUnitVectors(UP, _t.set(n.x, 1, n.z).normalize()).multiply(level); e._yaw = null; f.set.copy(e.quat); f.at.copy(p)
}
const soaked = new WeakMap<Entity, boolean>()
/** Whoever drops or wades into water tells the game: g.on('splash', (e, { kind, speed, at }) => …). */
export function plunge(g: Game) {
  for (const e of g.entities) {
    if (e.tags.has('shot')) { if (e.vel.y < 0) struck(g, _a.copy(e.pos).addScaledVector(e.vel, -1 / 60), e.pos, 0.2); continue }
    const walks = 'mover' in e; if (!walks && e.body?.kind !== 'dynamic' && e.body?.kind !== 'kinematic') continue
    const was = soaked.get(e), top = g.water.height(e.pos.x, e.pos.z), wet = top > e.pos.y + (was ? -0.6 : walks ? 0.2 : 0); if (wet === was) continue
    soaked.set(e, wet); if (!wet || was === undefined || e._afloat) continue
    const speed = e.vel.length(), at = new Vector3(e.pos.x, top, e.pos.z); e.emit('splash', { kind: g.water.at(at.x, at.z)?.kind ?? 'lake', speed, at }); const r = (e as { radius?: number }).radius ?? (e.body && !('half' in e) ? girthOf(e.body).r : 0.4)
    if (speed > 1.5) spray(g, at, clamp(speed * 0.13 * r / 0.4, 0.2, 3), e.vel, r)
  }
}
/** A shot that comes through the surface on its way: the water jumps up there. */
export function struck(g: Game, from: Vector3, to: Vector3, power: number) {
  const top = g.water.height(to.x, to.z); if (top === -Infinity || to.y > top || from.y < g.water.height(from.x, from.z) || power <= 0) return; let a = 0, b = 1
  for (let i = 0; i < 9; i++) { const k = (a + b) / 2, y = g.water.height(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k); if (from.y + (to.y - from.y) * k > y) a = k; else b = k } spray(g, _c.copy(from).lerp(to, b), power)
}
/** Water that is thrown up, never larger than somebody who jumps in. What comes in fast throws it to both sides and leaves it behind. */
export function spray(g: Game, at: Vector3, power: number, vel?: Vector3, r = 0.4) {
  const w = g.water.at(at.x, at.z), fast = vel ? Math.hypot(vel.x, vel.z) : 0, o = { scale: Math.min(1, 0.4 + power * 0.7), ...(w && !['lake', 'river', 'ocean'].includes(w.kind) ? { color: w.tint } : {}) }; wakesOf(g).hold(at.x, at.z, 0.4 + power * 0.6, 0.3 + power * 0.9, 0.2, Math.min(1, power * 0.8))
  try {
    if (!vel || fast < 5) return void g.fx?.('plunge', at, o); const x = vel.x / fast, z = vel.z / fast
    for (const s of [-1, 1]) g.fx?.('spray', [at.x + z * r * s, at.y, at.z - x * r * s], { ...o, dir: [z * s - x * 0.4, 0.9, -x * s - z * 0.4], ...(s > 0 ? { sfx: false } : {}) })
  } catch { /* this build has no such effect */ }
}
/** Lets something ride on the water: see Entity.float below. */
export function floats() {
  Entity.prototype.float = function (this: Entity, o: FloatOptions | false = {}): Entity {
    if (o === false) { this._afloat = this._ballast = undefined; return this } check(o, 'FloatOptions', `${this.label}.float`); if (this.g.water.height(this.pos.x, this.pos.z) === -Infinity) fail(`${this.label}.float(): there is no water at [${Math.round(this.pos.x)}, ${Math.round(this.pos.z)}].`, 'Make the water first, g.water({ … }), and put the thing on it: pos: [x, 0, z].')
    const { min: a, max: b } = boxOf(this), low = a.y, tall = Math.max(0.05, b.y - a.y); if (this.body?.kind === 'dynamic') { this._ballast = { share: clamp(o.draught !== undefined ? o.draught / tall : 0.42, 0.05, 0.95), sway: o.sway ?? 1 }; if (o.drift || o.bob !== undefined) warn(`${this.label}.float(): drift and bob are for what is moored. This is loose, so waves carry it wherever they go.`, "Leave them out, or make it with body: 'kinematic'."); return this }
    this.body?._loosen(); const w = Math.max(0.15, (b.x - a.x) / 2), l = Math.max(0.15, (b.z - a.z) / 2), size = Math.sqrt(w * l), up = o.draught !== undefined ? -low - o.draught : low < -0.03 * tall ? 0 : -low - tall * 0.33
    this._afloat = { o, up, deep: Math.max(0.02, -low - up), w: w * 0.7, l: l * 0.7, quick: clamp(9 / Math.sqrt(size), 1.6, 12), home: this.pos.clone(), at: this.pos.clone(), vel: new Vector3(), lean: new Vector3(), turns: new Vector3(), level: upright(this.quat, new Quaternion()), set: this.quat.clone() }; this.pos.y = this.g.water.height(this.pos.x, this.pos.z) + up; this._snap(); return this
  }
}
declare module '../core/entity' {
  interface Entity {
    /** Lets it ride on the water: buoy.float(). It rises, falls and leans with the waves, and wakes rock it. For buoys, moored boats, a raft one stands on. Loose things float by themselves; told so they also keep upright, as a toy duck does. false: no more. */
    float(o?: FloatOptions | false): this
    /** @internal */ _afloat?: Afloat; /** @internal What is loose and has been told to float: how much of it lies in the water, and how far it leans with the waves. The side that was made to be on top comes back up. */ _ballast?: { share: number; sway: number }
  }
}
