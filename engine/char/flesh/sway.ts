// What hangs on a body swings: skirts, coats, capes, aprons, hair, beards, tails, the ears of a dog. Each hangs on rows of pins that would rather
// stay where they were modelled: they lag behind when he starts, fly on when he stops, stream in the wind of his own speed; legs push a skirt,
// a back holds a cape, and nothing goes into the ground. Wings beat. All of it only for the eye: rules never ask.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import { clamp } from '../../core/math'

/** What stands on the model for each: which bone it hangs on and how that is turned at rest, its pins row by row, where its columns hang from (in the space of that bone), how stiff it is, whether legs push it, and how deep its folds are, 0 for whatever is no cloth. big: metres of thigh, shin and trunk under the cloth, from their middle; k: how large he is beside somebody grown. */
export interface Hangs { list: { on: string; lies: number[]; cols: number; rows: number; closed: boolean; pins: string[]; top: number[]; stiff: number; legs?: boolean; deep: number }[]; wings: string[]; big: [thigh: number, shin: number, trunk: number]; /** How wide a skirt is at his hips and at its hem, and how far below them that is. */ skirt?: [number, number, number]; k: number; /** How much larger than his family's his bones are. */ s: number }

/** How hard the first row and those below it come back to their shape, 1/s2; how soon they are still, 1/s; how much of still air they feel, 1/s; and radians that each row may stand off from where it would be. */
const STIFF = [150, 74, 48, 36, 30], CALM = 7.5, AIR = [1.5, 0.9], FALL = 9.8, MOST = [0.42, 0.72, 0.92, 1.05, 1.15], LEGS = ['thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'], BACK = ['pelvis', 'spine_03', 'neck_01']
const _t = new Vector3(), _u = new Vector3(), _d = new Vector3(), _w = new Vector3(), _pull = new Vector3(), _m = new Matrix4(), _n = new Matrix4(), _o = new Vector3(), _k = new Vector3(), _v = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), _up = new Vector3(0, 1, 0), _down = new Vector3(0, -1, 0)
/** Pushes a point out of a rod between two others, as thick as r there and s here. */
function clear(p: Vector3, a: Vector3, b: Vector3, r: number, s: number) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1))), dx = p.x - a.x - x * t, dy = p.y - a.y - y * t, dz = p.z - a.z - z * t, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, far = r + (s - r) * t
  if (d >= far) return; const k = far / d - 1; p.x += dx * k; p.y += dy * k; p.z += dz * k
}
/** Moves a pin along o, until what is held by it is as far from the middle of a leg as that is thick. on: how far it is that way, off: and otherwise, squared; past: how much of that is beyond the end of the leg or of the cloth, squared; gap: metres to the next pin beside it, for cloth between two of them is pushed as well, and below 0 where it is open and may fall aside; share: how much of it that pin holds. */
function push(p: Vector3, o: Vector3, on: number, off: number, past: number, far: number, gap: number, share: number) {
  const side = gap < 0 ? Math.sqrt(Math.max(0, off)) / Math.max(far * 1.75, far - gap * 0.55) : Math.hypot(Math.max(0, Math.sqrt(Math.max(0, off - past)) - gap * 0.7), Math.sqrt(past)) / far; if (side >= 1) return
  const least = far * Math.sqrt(1 - side * side); if (on < least) p.addScaledVector(o, Math.min((least - on) / share, far * 5))
}
/** One of the rods of his legs: from a to b, and the turn from a leg that hangs straight down. */
class Rod {
  readonly a = new Vector3(); readonly b = new Vector3(); readonly turn = new Quaternion(); /** From 0 to 1: how far it has been raised. */ private high = 0; constructor(readonly r: number, readonly s: number, /** Cloth hangs before the tip of it and behind its heel. */ readonly foot = false) {}
  set() { if (this.foot) return; const d = _u.copy(this.b).sub(this.a).normalize(), h = clamp((Math.acos(clamp(-d.y, -1)) - 0.5) / 0.6); this.turn.setFromUnitVectors(_down, d); this.high = h * h * (3 - 2 * h) }
  /** Which way cloth goes to get off it: out, as that is for cloth on a leg that hangs, and where a coat is open to its side, once he raises the leg. */
  way(out: Vector3, aside: Vector3) { return _o.copy(out).lerp(aside, this.high).normalize().applyQuaternion(this.turn) }
  /** Keeps cloth outside of it on the side on which that hangs, whatever way it got to the other one: a knee that comes up has it on top. */
  clear(p: Vector3, out: Vector3, aside: Vector3, gap: number) {
    const { a, b, r, s } = this, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = this.foot ? +(x * out.x + z * out.z > 0) : Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1))), o = this.way(out, aside), dx = p.x - a.x - x * t, dy = p.y - a.y - y * t, dz = p.z - a.z - z * t, on = dx * o.x + dy * o.y + dz * o.z, past = this.foot ? dy * dy : (dx * x + dy * y + dz * z) ** 2 / (x * x + y * y + z * z || 1)
    push(p, o, on, dx * dx + dy * dy + dz * dz - on * on, past, r + (s - r) * t, gap, 1)
  }
}
class Drape {
  /** Where each pin is in the world and how fast it goes, and where it would be at rest. */ private readonly p: Vector3[]; private readonly v: Vector3[]; private readonly aim: Vector3[]; private readonly rest: Vector3[]; private readonly turn: Quaternion[]; private readonly long: number[]; private readonly top: Vector3[]; /** From where it comes at each pin at rest, and how that pin is turned beside cloth that lies there. */ private readonly dir: Vector3[]; private readonly flat: Quaternion[]; private floor = 0; private big = 1
  private readonly root: Vector3[]; /** Which way is outwards for each column, in the bone and in the world. */ private readonly away: Vector3[]; private readonly out: Vector3[]; /** And which way to the side of him, in front where it is open. */ private readonly off: Vector3[]; private readonly aside: Vector3[]; /** How far the pins of each row are from one another; below 0 for a coat that is open. */ private readonly gap: number[]; private readonly upright = new Quaternion()
  constructor(readonly on: Object3D, readonly pins: Object3D[], readonly o: Hangs['list'][number]) {
    const vs = () => pins.map(() => new Vector3()); this.p = vs(); this.v = vs(); this.aim = vs(); this.rest = pins.map((x) => x.position.clone()); this.turn = pins.map((x) => x.quaternion.clone()); this.top = Array.from({ length: o.cols }, (_, i) => new Vector3().fromArray(o.top, i * 3)); this.root = this.top.map(() => new Vector3())
    this.upright.fromArray(o.lies).invert(); const lies = new Quaternion().fromArray(o.lies); this.away = this.top.map((_, i) => { const v = this.rest[i].clone().applyQuaternion(lies); return v.setY(0).normalize().applyQuaternion(this.upright) }); this.out = this.away.map(() => new Vector3())
    this.off = this.away.map((x) => { const v = x.clone().applyQuaternion(lies); if (!o.closed && v.z > 0) v.lerp(_t.set(Math.sign(v.x), 0, 0), clamp(v.z * 2.5)).normalize(); return v.applyQuaternion(this.upright) }); this.aside = this.off.map(() => new Vector3())
    this.gap = Array.from({ length: o.rows }, (_, r) => o.cols > 1 ? this.rest[r * o.cols].distanceTo(this.rest[r * o.cols + 1]) * (o.closed ? 1 : -1) : 0)
    this.long = this.rest.map((x, i) => x.distanceTo(i < o.cols ? this.top[i] : this.rest[i - o.cols])); this.dir = pins.map((_, i) => this.comes(i, new Vector3())); this.flat = pins.map((x, i) => { const q = new Quaternion(); if (o.deep) this.lies(i, this.dir[i], q); return q.invert().multiply(x.quaternion) })
  }
  step(s: Sway, fresh: boolean, dt: number, ground: number) {
    const { on, o, p, v, aim, rest, root, top, long } = this, { cols, rows } = o, M = on.matrixWorld, big = this.big = M.getMaxScaleOnAxis(), floor = this.floor = ground + (o.deep || 0.01) * big; fresh ||= _t.copy(rest[0]).applyMatrix4(M).distanceTo(aim[0]) > 2 * s.k /* he was put somewhere else */; for (let c = 0; c < cols; c++) root[c].copy(top[c]).applyMatrix4(M)
    // His weight pulls at it as far as what it hangs on leans from where it was modelled.
    _q.setFromRotationMatrix(_m.extractRotation(M)); for (let c = 0; c < cols; c++) { this.out[c].copy(this.away[c]).applyQuaternion(_q); this.aside[c].copy(this.off[c]).applyQuaternion(_q) } _pull.set(0, FALL, 0).applyQuaternion(_q.multiply(this.upright)); _pull.y -= FALL; const lean = _pull.length() / FALL /* whoever lies has his skirt fall aside */
    const calm = Math.exp(-CALM * dt); for (let i = 0; i < p.length; i++) {
      const r = i / cols | 0, a = _t.copy(rest[i]).applyMatrix4(M); if (fresh) { p[i].copy(a); aim[i].copy(a); v[i].set(0, 0, 0); continue }
      // How fast it goes beside what holds it dies away soon; the air around it stands still, but for a gust now and then.
      const w = v[i], K = (STIFF[r] ?? 26) * o.stiff / s.k / (1 + lean * 0.8), held = _w.copy(a).sub(aim[i]).divideScalar(dt).clampLength(0, 30); aim[i].copy(a); w.sub(held).multiplyScalar(calm).add(held); const gust = Math.sin(s.time * 7.3 + i * 1.7) * 0.16 * Math.min(9, held.length())
      _d.copy(a).sub(p[i]).multiplyScalar(K).addScaledVector(_pull, 1).addScaledVector(w, -AIR[o.legs ? 1 : 0]); _d.x += gust; _d.z -= gust * 0.7; w.addScaledVector(_d, dt)
      const was = _d.copy(p[i]), x = p[i].addScaledVector(w, dt), from = r ? p[i - cols] : root[i]; this.near(x, from, _w.copy(a).sub(r ? aim[i - cols] : root[i]), (MOST[r] ?? 1.2) * (o.legs ? 0.75 : 1) * (1 + lean)); this.held(x, from, long[i] * big); if (o.legs) s.apart(x, from, this.out[i % cols], this.aside[i % cols], this.gap[r] * big); else if (cols > 1) s.off(x); if (x.y < floor) this.lays(x, from, this.out[i % cols], long[i] * big, floor); w.copy(x).sub(was).divideScalar(dt).clampLength(0, 40)
    }
    // Cloth is woven: what pushes one of them takes its neighbours along.
    if (o.legs && !fresh) { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, l = c ? i - 1 : o.closed ? i + cols - 1 : i, n = c < cols - 1 ? i + 1 : o.closed ? i - cols + 1 : i; _d.copy(p[l]).sub(aim[l]).add(p[n]).sub(aim[n]).multiplyScalar(0.5).sub(_w.copy(p[i]).sub(aim[i])); const out = _d.dot(_w); p[i].addScaledVector(_d, out > 0 ? 0.35 : 0.12); const from = r ? p[i - cols] : root[c]; this.held(p[i], from, long[i] * big); const wide = this.gap[r] * big; s.apart(p[i], from, this.out[c], this.aside[c], wide < 0 ? wide : Math.min(wide * 1.8, Math.max(wide, p[i].distanceTo(p[l]), p[i].distanceTo(p[n])))); this.held(p[i], from, long[i] * big); if (p[i].y < floor) this.lays(p[i], from, this.out[c], long[i] * big, floor) } }
  }
  /** Turns it back towards where it would be, if it stands off too far. */ private near(x: Vector3, from: Vector3, way: Vector3, most: number) { const d = _u.copy(x).sub(from), n = d.length() || 1, l = way.length() || 1, far = d.angleTo(way); if (far > most) x.copy(d.divideScalar(n).lerp(way.divideScalar(l), 1 - most / far)).normalize().multiplyScalar(n).add(from) }
  /** Keeps it as far from what it hangs on as it is long. */ private held(x: Vector3, from: Vector3, l: number) { const d = _u.copy(x).sub(from), n = d.length() || 1; x.copy(from).addScaledVector(d, Math.min(1.04, Math.max(0.86, n / l)) * l / n) }
  /** What is too long for where he is lies on the ground, away from him: pushed together it would turn its lining out. */
  private lays(x: Vector3, from: Vector3, out: Vector3, l: number, floor: number) {
    x.y = floor; const h = from.y - floor, far = Math.sqrt(Math.max(0, 0.94 * l * l - h * h)), dx = x.x - from.x, dz = x.z - from.z; if (dx * dx + dz * dz >= far * far) return
    const a = dx + out.x * 0.3 * l, b = dz + out.z * 0.3 * l, n = Math.sqrt(a * a + b * b) || 1; x.x = from.x + a / n * far; x.z = from.z + b / n * far
  }
  /** Moves the pins there. */
  write() {
    const { on, pins, p, turn, dir, flat, long, o, floor, big } = this, up = _o.set(0, 1, 0).transformDirection(_m.copy(on.matrixWorld).invert()); for (let i = 0; i < pins.length; i++) pins[i].position.copy(p[i]).applyMatrix4(_m)
    for (let i = 0; i < pins.length; i++) { const q = pins[i].quaternion, low = o.deep ? clamp((p[i].y - floor) / (long[i] * big)) : 1, d = this.comes(i, _d, up, low); if (o.deep && this.lies(i, d, q, up, low)) q.multiply(flat[i]); else q.setFromUnitVectors(dir[i], d).multiply(turn[i]) }
  }
  /** From where it comes at a pin: from the pin below it to the one above, so that it bends evenly. low: from 0 on the ground to 1 as high above it as the next pin is away: so much flatter it is, or it would swing into the ground before that. */
  private comes(i: number, d: Vector3, up = _up, low = 1) {
    const { pins, top, o: { cols } } = this; d.copy(i < cols ? top[i] : pins[i - cols].position).sub(pins[i + cols < pins.length ? i + cols : i].position).normalize(); const s = low < 1 ? d.dot(up) : 0; if (s <= low || s > 0.97) return d
    return d.addScaledVector(up, -s).multiplyScalar(Math.sqrt((1 - low * low) / (1 - s * s))).addScaledVector(up, low)
  }
  /** How cloth lies there, that way and across to its neighbours: a flap that falls over shows its lining. False: they have come together. */
  private lies(i: number, d: Vector3, q: Quaternion, up = _up, low = 1) {
    const { pins, o: { cols, closed } } = this, c = i % cols, l = c ? i - 1 : closed ? i + cols - 1 : i, n = c < cols - 1 ? i + 1 : closed ? i - cols + 1 : i, x = _w.copy(pins[n].position).sub(pins[l].position); x.addScaledVector(up, -x.dot(up) * (1 - low)); x.addScaledVector(d, -x.dot(d))
    if (x.lengthSq() < 1e-8) return false; q.setFromRotationMatrix(_n.makeBasis(x.normalize(), d, _u.crossVectors(x, d))); return true
  }
  clear() { this.pins.forEach((x, i) => { x.position.copy(this.rest[i]); x.quaternion.copy(this.turn[i]) }) }
}
export class Sway {
  /** Found on a model of one's own; nothing on all others, or where nothing hangs. */
  static of(model: Object3D): Sway | null { let h: Hangs | undefined, at: Object3D | undefined; model.traverse((o) => { if (o.userData.hangs) { h ??= o.userData.hangs as Hangs; at ??= o } }); return h && at && (h.list.length || h.wings.length) ? new Sway(at, h) : null }
  private readonly drapes: Drape[]; private readonly legs: Object3D[]; private readonly back: Object3D[]; private readonly L = LEGS.map(() => new Vector3()); private readonly rods: Rod[]; private readonly B = BACK.map(() => new Vector3()); private readonly wings: { o: Object3D; rest: Quaternion; side: number }[]; private spread = 0; private beat = 0
  /** @internal */ readonly k: number; /** @internal */ time = 0; private readonly big: number[]; private readonly skirt?: number[]; private readonly hem = new Vector3(); private fresh = true
  private constructor(private readonly root: Object3D, h: Hangs) {
    const by = new Map<string, Object3D>(); root.traverse((o) => { by.set(o.name, o) }); root.updateWorldMatrix(true, false); const size = root.matrixWorld.getMaxScaleOnAxis() / h.s; this.k = h.k * size; this.big = h.big.map((x) => x * size); this.skirt = h.skirt?.map((x) => x * size * 1.04); const [a, b] = this.big; this.rods = [0, 1].flatMap(() => [new Rod(a * 1.12, b * 1.3), new Rod(b * 1.25, b * 0.85), new Rod(b * 1.1, b * 1.2, true)])
    this.drapes = h.list.map((d) => new Drape(by.get(d.on)!, d.pins.map((n) => by.get(n)!), d)); this.legs = LEGS.map((n) => by.get(n)!); this.back = BACK.map((n) => by.get(n)!); this.wings = h.wings.map((n) => { const o = by.get(n)!; return { o, rest: o.quaternion.clone(), side: n.endsWith('_l') ? 1 : -1 } })
  }
  /** @internal */ apart(x: Vector3, from: Vector3, out: Vector3, aside: Vector3, gap: number) {
    const { rods, big } = this, knee = big[1] * 1.3, toe = big[1] * 1.2; for (const r of rods) r.clear(x, out, aside, gap)
    for (let i = 0; i < 6; i += 3) {
      const thigh = rods[i], shin = rods[i + 1], foot = rods[i + 2]; if (gap < 0) { this.over(x, from, thigh.a, thigh.b, thigh.r, thigh.s, thigh.way(out, aside), gap); this.over(x, from, shin.a, shin.b, shin.r, shin.s, shin.way(out, aside), gap); continue }
      this.over(x, from, thigh.b, thigh.b, knee, knee, _k.copy(out).applyQuaternion(thigh.turn).add(_u.copy(out).applyQuaternion(shin.turn)).normalize(), gap); this.over(x, from, foot.b, foot.b, toe, toe, out, gap)
    }
  }
  /** What stands out between two rows of pins, knees and toes, has the cloth from one to the next go over it as well: a rod from a to b, or a point. */
  private over(x: Vector3, from: Vector3, a: Vector3, b: Vector3, r: number, s: number, o: Vector3, gap: number) {
    const l = _w.copy(x).sub(from), m = _v.copy(b).sub(a), d = _t.copy(from).sub(a), A = l.lengthSq() || 1, E = m.lengthSq(), B = l.dot(m), C = l.dot(d), F = m.dot(d), n = A * E - B * B
    let u = n > 1e-9 ? clamp((B * F - C * E) / n) : 0; const t = E ? clamp((B * u + F) / E) : 0; u = clamp((B * t - C) / A); if (u < 0.12) return
    d.addScaledVector(l, u).addScaledVector(m, -t); const on = d.dot(o); push(x, o, on, d.lengthSq() - on * on, d.dot(l) ** 2 / A, r + (s - r) * t, gap, Math.max(0.5, u))
  }
  /** @internal */ off(x: Vector3) { const { B, big, skirt } = this; clear(x, B[0], B[1], big[2], big[2]); clear(x, B[1], B[2], big[2] * 0.95, big[2] * 0.4); if (skirt) clear(x, B[0], this.hem, skirt[0], skirt[1]) }
  /** As it was modelled: for whoever was put somewhere, or is too far away for more. */ clear() { if (!this.fresh) for (const d of this.drapes) d.clear(); this.fresh = true }
  /** Lets all of it come to rest on him as he stands now, on the ground: for a picture. */ settle() { this.clear(); for (let i = 0; i < 60; i++) this.frame(this.root.getWorldPosition(_t).y, false, 1 / 30) }
  /** After his bones have been written. floor: how high the ground is below him, far down while he flies; flies: he is in the air. */
  frame(floor: number, flies: boolean, dt: number) {
    if (dt <= 0) return; const { drapes, legs, back, L, B, wings } = this, n = Math.min(3, Math.max(1, Math.ceil(dt * 60 - 0.1))); this.time += dt
    if (wings.length) { this.spread += ((flies ? 1 : 0) - this.spread) * (1 - Math.exp(-dt * 9)); this.beat += dt * (3 + 17 * this.spread); const s = this.spread, b = Math.sin(this.beat) * (0.035 + 0.5 * s); for (const w of wings) { _q.setFromAxisAngle(_up, w.side * (0.85 * (1 - s))); _r.set(0, 0, Math.sin((w.side * (b + 0.12 * s)) / 2), 1).normalize(); w.o.quaternion.copy(w.rest).multiply(_q).multiply(_r) } }
    if (!drapes.length) return; for (const d of drapes) d.on.updateWorldMatrix(true, false); legs.forEach((o, i) => { o.updateWorldMatrix(true, false); L[i].setFromMatrixPosition(o.matrixWorld) })
    this.rods.forEach((r, i) => { const toe = i % 3 === 2, j = (i > 2 ? 4 : 0) + i % 3; r.a.copy(L[j]); r.b.copy(L[j + 1]); if (toe) r.b.addScaledVector(_d.copy(r.b).sub(r.a), 0.6); r.set() }); back.forEach((o, i) => { o.updateWorldMatrix(true, false); B[i].setFromMatrixPosition(o.matrixWorld) })
    if (this.skirt) { this.hem.copy(L[2]).add(L[6]).multiplyScalar(0.5).sub(B[0]).normalize().multiplyScalar(this.skirt[2]).add(B[0]) }
    for (const d of drapes) { for (let i = 0; i < n; i++) d.step(this, this.fresh, dt / n, floor); d.write() } this.fresh = false
  }
}
