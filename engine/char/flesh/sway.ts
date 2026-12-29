// What hangs on a body swings: skirts, coats, capes, aprons, hair, beards, tails, the ears of a dog. Each hangs on rows of pins that would rather
// stay where they were modelled: they lag behind when he starts, fly on when he stops, stream in the wind of his own speed; legs push a skirt,
// a back holds a cape, and nothing goes into the ground. Wings beat. All of it only for the eye: rules never ask.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import { clamp } from '../../core/math'
import { B as BONES, reach, type Pose } from '../motion/pose'

/** What stands on the model for each: which bone it hangs on and how that is turned at rest, its pins row by row, where its columns hang from (in the space of that bone), how stiff it is, whether legs push it, whether it hangs down his back, and how deep its folds are, 0 for whatever is no cloth. big: metres of thigh, shin, trunk and forearm with what he wears there, from their middle; k: how large he is beside somebody grown. */
export interface Hangs { list: { on: string; lies: number[]; cols: number; rows: number; closed: boolean; pins: string[]; top: number[]; stiff: number; legs?: boolean; back?: boolean; deep: number; /** Another bone that holds its upper edge by a share, and where its columns hang from in the space of that. */ waist?: { on: string; share: number; top: number[] } }[]; wings: string[]; /** Metres that a belly reaches ahead and to either side, if it is bigger than usual. */ belly?: [front: number, flank: number]; /** Rods that hold a cape off his back, each from a place in the space of one bone to one in that of another. */ props: { a: string; from: number[]; b: string; to: number[]; r: number; s: number }[]; big: [thigh: number, shin: number, trunk: number, arm: number]; /** How wide a skirt is at his hips and at its hem, and how far below them that is. */ skirt?: [number, number, number]; /** Which way things stand up that he holds, left and right, in the axes of the body at rest. */ grip: number[]; k: number; /** How much larger than his family's his bones are. */ s: number }

/** How hard the first row and those below it come back to their shape, 1/s2; how soon they are still, 1/s; how much of still air they feel, 1/s; and radians that each row may stand off from where it would be. */
const STIFF = [150, 74, 48, 36, 30], CALM = 7.5, AIR = [1.5, 0.9], FALL = 9.8, MOST = [0.42, 0.72, 0.92, 1.05, 1.15], LEGS = ['thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'], BACK = ['pelvis', 'spine_03', 'neck_01'], ARMS = ['lowerarm_l', 'hand_l', 'middle_02_l', 'lowerarm_r', 'hand_r', 'middle_02_r']
const _t = new Vector3(), _u = new Vector3(), _d = new Vector3(), _w = new Vector3(), _pull = new Vector3(), _m = new Matrix4(), _n = new Matrix4(), _o = new Vector3(), _k = new Vector3(), _v = new Vector3(), _y = new Vector3(), _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), _p = new Quaternion(), _up = new Vector3(0, 1, 0), _ahead = new Vector3(0, 0.97, 0.24), _down = new Vector3(0, -1, 0)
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
  private readonly root: Vector3[]; /** Where its columns hang from by now, in the space of the bone. */ private readonly edge: Vector3[]; /** Which way is outwards for each column, as he was modelled and in the world. */ private readonly away: Vector3[]; private readonly out: Vector3[]; /** And which way to the side of him, in front where it is open. */ private readonly off: Vector3[]; private readonly aside: Vector3[]; /** How far the pins of each row are from one another; below 0 for a coat that is open. */ private readonly gap: number[]; private readonly upright = new Quaternion(); /** How far his legs turn a skirt from where his hips would have it. */ private readonly lead = new Quaternion()
  /** Which way his hips face, and whether a column hangs before him (1), behind him (-1) or beside him. */ private readonly face = new Vector3(); private readonly side: number[]
  constructor(readonly on: Object3D, readonly pins: Object3D[], readonly o: Hangs['list'][number], private readonly high?: Object3D) {
    const vs = () => pins.map(() => new Vector3()); this.p = vs(); this.v = vs(); this.aim = vs(); this.rest = pins.map((x) => x.position.clone()); this.turn = pins.map((x) => x.quaternion.clone()); this.top = Array.from({ length: o.cols }, (_, i) => new Vector3().fromArray(o.top, i * 3)); this.edge = this.top.map((v) => v.clone()); this.root = this.top.map(() => new Vector3())
    this.upright.fromArray(o.lies).invert(); const lies = new Quaternion().fromArray(o.lies); this.away = this.top.map((_, i) => this.rest[i].clone().applyQuaternion(lies).setY(0).normalize()); this.out = this.away.map(() => new Vector3()); this.side = this.away.map((v) => Math.abs(v.z) > 0.4 ? Math.sign(v.z) : 0)
    this.off = this.away.map((x) => { const v = x.clone(); if (!o.closed && v.z > 0) v.lerp(_t.set(Math.sign(v.x), 0, 0), clamp(v.z * 2.5)).normalize(); return v }); this.aside = this.off.map(() => new Vector3())
    this.gap = Array.from({ length: o.rows }, (_, r) => o.cols > 1 ? this.rest[r * o.cols].distanceTo(this.rest[r * o.cols + 1]) * (o.closed ? 1 : -1) : 0)
    this.long = this.rest.map((x, i) => x.distanceTo(i < o.cols ? this.top[i] : this.rest[i - o.cols])); this.dir = pins.map((_, i) => this.comes(i, new Vector3())); this.flat = pins.map((x, i) => { const q = new Quaternion(); if (o.deep) this.lies(i, this.dir[i], q); return q.invert().multiply(x.quaternion) })
  }
  step(s: Sway, fresh: boolean, dt: number, ground: number) {
    const { on, o, p, v, aim, rest, root, top, long, lead } = this, { cols, rows } = o, M = on.matrixWorld, big = this.big = M.getMaxScaleOnAxis(), floor = this.floor = ground + (o.deep || 0.01) * big; fresh ||= _t.copy(rest[0]).applyMatrix4(M).distanceTo(aim[0]) > 2 * s.k /* he was put somewhere else */; for (let c = 0; c < cols; c++) root[c].copy(top[c]).applyMatrix4(M); if (o.waist && this.high) for (let c = 0; c < cols; c++) root[c].lerp(_t.fromArray(o.waist.top, c * 3).applyMatrix4(this.high.matrixWorld), o.waist.share)
    // Its weight pulls at it as far as what it hangs on leans from where it was modelled; of cloth round his legs, as far as that would lie otherwise by itself.
    _q.setFromRotationMatrix(_m.extractRotation(M)).multiply(this.upright); const face = this.face.set(0, 0, 1).applyQuaternion(_q); if (o.legs) { s.leads(_q, lead, _p); _q.premultiply(lead) } else _p.copy(_q); for (let c = 0; c < cols; c++) { this.out[c].copy(this.away[c]).applyQuaternion(_p); this.aside[c].copy(this.off[c]).applyQuaternion(_p) }
    _pull.set(0, FALL, 0).applyQuaternion(_q); _pull.y -= FALL; const lean = _pull.length() / FALL /* whoever lies has his skirt fall aside */
    const calm = Math.exp(-(o.back ? 13 : CALM) * dt) /* a cape is heavy: it does not fly up when he sets off */, air = o.back ? 2.5 : AIR[o.legs ? 1 : 0]; for (let i = 0; i < p.length; i++) {
      const r = i / cols | 0, a = _t.copy(rest[i]).applyMatrix4(M); if (o.legs) a.sub(s.hips).applyQuaternion(lead).add(s.hips); if (fresh) { p[i].copy(a); aim[i].copy(a); v[i].set(0, 0, 0); continue }
      // How fast it goes beside what holds it dies away soon; the air around it stands still, but for a gust now and then.
      const w = v[i], K = (STIFF[r] ?? 26) * o.stiff / s.k / (1 + lean * 0.8), held = _w.copy(a).sub(aim[i]).divideScalar(dt).clampLength(0, 30); aim[i].copy(a); w.sub(held).multiplyScalar(calm).add(held); const gust = Math.sin(s.time * 7.3 + i * 1.7) * 0.16 * Math.min(9, held.length())
      _d.copy(a).sub(p[i]).multiplyScalar(K).addScaledVector(_pull, 1).addScaledVector(w, -air); _d.x += gust; _d.z -= gust * 0.7; w.addScaledVector(_d, dt)
      const was = _d.copy(p[i]), x = p[i].addScaledVector(w, dt), from = r ? p[i - cols] : root[i]; this.near(x, from, _w.copy(a).sub(r ? aim[i - cols] : root[i]), (MOST[r] ?? 1.2) * (o.back ? 0.62 : (o.legs ? 0.75 : 1) * (1 + lean))); this.held(x, from, long[i] * big); if (o.legs) { s.round(x, from, this.out[i % cols], this.aside[i % cols], this.gap[r] * big, Math.abs(this.gap[r]) * big); if (this.side[i % cols]) s.body(x, _y.copy(face).multiplyScalar(this.side[i % cols]), Math.abs(this.gap[r]) * big) } else if (o.back) { s.behind(x, from, r / (rows - 1), -this.gap[r] * big); this.held(x, from, long[i] * big) } else if (o.on !== 'pelvis') s.off(x); if (x.y < floor) this.lays(x, from, this.out[i % cols], long[i] * big, floor); w.copy(x).sub(was).divideScalar(dt).clampLength(0, 40)
    }
    // Cloth is woven: what pushes one of them takes its neighbours along.
    const tuck = o.legs ? 0.8 * s.tucked : 0 // over an edge or in a somersault it keeps the shape it was made in, along his legs: there is no room for it to swing
    if ((o.legs || o.back) && !fresh) { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, l = c ? i - 1 : o.closed ? i + cols - 1 : i, n = c < cols - 1 ? i + 1 : o.closed ? i - cols + 1 : i; _d.copy(p[l]).sub(aim[l]).add(p[n]).sub(aim[n]).multiplyScalar(0.5).sub(_w.copy(p[i]).sub(aim[i])); const out = _d.dot(_w); p[i].addScaledVector(_d, out > 0 ? 0.35 : 0.12); const from = r ? p[i - cols] : root[c]; this.held(p[i], from, long[i] * big); const wide = this.gap[r] * big; if (o.back) s.behind(p[i], from, r / (rows - 1), -wide); else { s.round(p[i], from, this.out[c], this.aside[c], wide < 0 ? wide : Math.min(wide * 1.8, Math.max(wide, p[i].distanceTo(p[l]), p[i].distanceTo(p[n]))), Math.abs(wide)); if (this.side[c]) s.body(p[i], _y.copy(face).multiplyScalar(this.side[c]), Math.abs(wide)) } this.held(p[i], from, long[i] * big); if (p[i].y < floor) this.lays(p[i], from, this.out[c], long[i] * big, floor); if (tuck) p[i].lerp(aim[i], tuck) } }
  }
  /** Which way is behind him where it hangs from. */ rear(to: Vector3) { to.set(0, 0, -1).applyQuaternion(this.upright).transformDirection(this.on.matrixWorld) }
  /** Turns it back towards where it would be, if it stands off too far. */ private near(x: Vector3, from: Vector3, way: Vector3, most: number) { const d = _u.copy(x).sub(from), n = d.length() || 1, l = way.length() || 1, far = d.angleTo(way); if (far > most) x.copy(d.divideScalar(n).lerp(way.divideScalar(l), 1 - most / far)).normalize().multiplyScalar(n).add(from) }
  /** Keeps it as far from what it hangs on as it is long. */ private held(x: Vector3, from: Vector3, l: number) { const d = _u.copy(x).sub(from), n = d.length() || 1; x.copy(from).addScaledVector(d, Math.min(1.04, Math.max(0.86, n / l)) * l / n) }
  /** What is too long for where he is lies on the ground, away from him: pushed together it would turn its lining out. */
  private lays(x: Vector3, from: Vector3, out: Vector3, l: number, floor: number) {
    x.y = floor; const h = from.y - floor, far = Math.sqrt(Math.max(0, 0.94 * l * l - h * h)), dx = x.x - from.x, dz = x.z - from.z; if (dx * dx + dz * dz >= far * far) return
    const a = dx + out.x * 0.3 * l, b = dz + out.z * 0.3 * l, n = Math.sqrt(a * a + b * b) || 1; x.x = from.x + a / n * far; x.z = from.z + b / n * far
  }
  /** Moves the pins there. */
  write() {
    const { on, pins, p, turn, dir, flat, long, o, floor, big } = this, up = _o.set(0, 1, 0).transformDirection(_m.copy(on.matrixWorld).invert()); for (let i = 0; i < pins.length; i++) pins[i].position.copy(p[i]).applyMatrix4(_m); if (o.waist) for (let c = 0; c < o.cols; c++) this.edge[c].copy(this.root[c]).applyMatrix4(_m)
    for (let i = 0; i < pins.length; i++) { const q = pins[i].quaternion, low = o.deep ? clamp((p[i].y - floor) / (long[i] * big)) : 1, d = this.comes(i, _d, up, low); if (o.deep && this.lies(i, d, q, up, low)) q.multiply(flat[i]); else q.setFromUnitVectors(dir[i], d).multiply(turn[i]) }
  }
  /** From where it comes at a pin: from the pin below it to the one above, so that it bends evenly. low: from 0 on the ground to 1 as high above it as the next pin is away: so much flatter it is, or it would swing into the ground before that. */
  private comes(i: number, d: Vector3, up = _up, low = 1) {
    const { pins, edge, o: { cols } } = this; d.copy(i < cols ? edge[i] : pins[i - cols].position).sub(pins[i + cols < pins.length ? i + cols : i].position).normalize(); const s = low < 1 ? d.dot(up) : 0; if (s <= low || s > 0.97) return d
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
  static of(model: Object3D): Sway | null { let h: Hangs | undefined, at: Object3D | undefined; model.traverse((o) => { if (o.userData.hangs) { h ??= o.userData.hangs as Hangs; at ??= o } }); return h && at && (h.list.length || h.wings.length || h.belly) ? new Sway(at, h) : null }
  private readonly drapes: Drape[]; private readonly legs: Object3D[]; private readonly back: Object3D[]; private readonly L = LEGS.map(() => new Vector3()); private readonly rods: Rod[]; private readonly B = BACK.map(() => new Vector3()); private readonly fore: Object3D[]; private readonly F = ARMS.map(() => new Vector3()); private readonly arms = [0, 1, 3, 4].map((i) => [this.F[i], this.F[i + 1]] as const); private readonly wings: { o: Object3D; rest: Quaternion; side: number }[]; private spread = 0; private beat = 0
  private readonly props: { a: Object3D; from: Vector3; b: Object3D; to: Vector3; A: Vector3; B: Vector3; r: number; s: number }[]; /** Which way is behind him: at his shoulders, and at his hips. */ private readonly rear = [new Vector3(), new Vector3()]; private readonly heels = new Vector3()
  /** @internal */ readonly k: number; /** @internal */ time = 0; private readonly big: number[]; private readonly skirt?: number[]; /** The same in metres of the model, and how large he is in those. */ private readonly wide?: number[]; private readonly tall: number; private readonly flesh: number[]; private readonly belly?: number[]; private readonly grip: number[]; private readonly hem = new Vector3(); private fresh = true
  private constructor(private readonly root: Object3D, h: Hangs) {
    const by = new Map<string, Object3D>(); root.traverse((o) => { by.set(o.name, o) }); root.updateWorldMatrix(true, false); const size = root.matrixWorld.getMaxScaleOnAxis() / h.s; this.k = h.k * size; this.tall = h.k; this.wide = h.skirt; this.flesh = h.big; this.belly = h.belly; this.grip = h.grip; this.big = h.big.map((x) => x * size); this.skirt = h.skirt?.map((x) => x * size * 1.04); const [a, b] = this.big; this.rods = [0, 1].flatMap(() => [new Rod(a * 1.12, b * 1.3), new Rod(b * 1.25, b * 0.85), new Rod(b * 1.1, b * 1.2, true)])
    this.props = h.props.map((p) => ({ a: by.get(p.a)!, from: new Vector3().fromArray(p.from), b: by.get(p.b)!, to: new Vector3().fromArray(p.to), A: new Vector3(), B: new Vector3(), r: p.r * size, s: p.s * size }))
    this.drapes = h.list.map((d) => new Drape(by.get(d.on)!, d.pins.map((n) => by.get(n)!), d, d.waist && by.get(d.waist.on))); this.legs = LEGS.map((n) => by.get(n)!); this.back = BACK.map((n) => by.get(n)!); this.fore = h.list.some((d) => d.legs) ? ARMS.map((n) => by.get(n)!) : []; this.wings = h.wings.map((n) => { const o = by.get(n)!; return { o, rest: o.quaternion.clone(), side: n.endsWith('_l') ? 1 : -1 } })
  }
  /** @internal Between his hips. */ readonly hips = new Vector3(); private readonly way = new Vector3(); /** From 0 to 1: how far he has turned over, as over an edge or in a tuck. */ private deep = 0; /** @internal */ get tucked() { return this.deep }
  /** @internal Cloth round his legs hangs down even when he has turned over, if his legs do. It never leaves the way from his hips to his legs, so that it lies along them when he does. hips: how they are turned from where he was modelled; to: how much further the cloth is; stands: how he would be turned if it hung straight down. */
  leads(hips: Quaternion, to: Quaternion, stands: Quaternion) {
    const a = _o.set(0, -1, 0).applyQuaternion(hips); this.deep = clamp((0.62 + a.y) * 3.3); const c = clamp(a.dot(this.way), -1), b = _k.copy(this.way).addScaledVector(a, -c), l = b.length(); to.identity()
    if (l > 0.05) { const turn = clamp(Math.atan2(-b.y / l, -a.y), 0, Math.acos(c)); to.setFromUnitVectors(a, _v.copy(a).multiplyScalar(Math.cos(turn)).addScaledVector(b, Math.sin(turn) / l)) } stands.setFromUnitVectors(_down, _v.copy(a).applyQuaternion(to)).invert().multiply(to).multiply(hips)
  }
  private apart(x: Vector3, from: Vector3, out: Vector3, aside: Vector3, gap: number) {
    const { rods, big } = this, knee = big[1] * 1.3, toe = big[1] * 1.2; for (const r of rods) r.clear(x, out, aside, gap)
    for (let i = 0; i < 6; i += 3) {
      const thigh = rods[i], shin = rods[i + 1], foot = rods[i + 2]; if (gap < 0) { this.over(x, from, thigh.a, thigh.b, thigh.r, thigh.s, thigh.way(out, aside), gap); this.over(x, from, shin.a, shin.b, shin.r, shin.s, shin.way(out, aside), gap); continue }
      this.over(x, from, thigh.b, thigh.b, knee, knee, _k.copy(out).applyQuaternion(thigh.turn).add(_u.copy(out).applyQuaternion(shin.turn)).normalize(), gap); this.over(x, from, foot.b, foot.b, toe, toe, out, gap)
    }
  }
  /** @internal Cloth round his legs goes between those and his arms. Where there is no way through, as between a knee and a hand on it, the hand may press it as far into a leg as nobody sees (see Cover in knit.ts); otherwise it goes round his legs. */
  round(x: Vector3, from: Vector3, out: Vector3, aside: Vector3, gap: number, wide: number) {
    const was = _a.copy(x); if (this.press(x, from, out, wide)) { const pressed = _b.copy(x); this.apart(x, from, out, aside, gap); x.copy(x.distanceToSquared(pressed) < (0.055 * this.k) ** 2 ? pressed : was); if (x.equals(pressed)) return } this.apart(x, from, out, aside, gap)
  }
  /** Arms hang beside a skirt and not in it: where one would, it presses the cloth in. */
  private press(x: Vector3, from: Vector3, o: Vector3, gap: number) {
    let did = false; const r = this.big[3], reach = r + 0.24 * this.k; for (const [a, b] of this.arms) {
      const l = _w.copy(x).sub(from), m = _v.copy(b).sub(a), d = _t.copy(from).sub(a), A = l.lengthSq() || 1, E = m.lengthSq() || 1, B = l.dot(m), C = l.dot(d), F = m.dot(d), n = A * E - B * B
      let u = n > 1e-9 ? clamp((B * F - C * E) / n) : 0; const t = clamp((B * u + F) / E); u = clamp((B * t - C) / A); if (u < 0.12) continue
      d.addScaledVector(l, u).addScaledVector(m, -t); const on = d.dot(o), side = Math.max(0, Math.sqrt(Math.max(0, d.lengthSq() - on * on)) - gap * 0.45) / r; if (side >= 1 || on > reach) continue; const most = -r * Math.sqrt(1 - side * side); if (on > most) { x.addScaledVector(o, (most - on) / Math.max(0.5, u)); did = true }
    } return did
  }
  /** What stands out between two rows of pins, knees and toes, has the cloth from one to the next go over it as well: a rod from a to b, or a point. */
  private over(x: Vector3, from: Vector3, a: Vector3, b: Vector3, r: number, s: number, o: Vector3, gap: number) {
    const l = _w.copy(x).sub(from), m = _v.copy(b).sub(a), d = _t.copy(from).sub(a), A = l.lengthSq() || 1, E = m.lengthSq(), B = l.dot(m), C = l.dot(d), F = m.dot(d), n = A * E - B * B
    let u = n > 1e-9 ? clamp((B * F - C * E) / n) : 0; const t = E ? clamp((B * u + F) / E) : 0; u = clamp((B * t - C) / A); if (u < 0.12) return
    d.addScaledVector(l, u).addScaledVector(m, -t); const on = d.dot(o); push(x, o, on, d.lengthSq() - on * on, d.dot(l) ** 2 / A, r + (s - r) * t, gap, Math.max(0.5, u))
  }
  /** @internal What hangs from his head or his neck, a scarf, braids, a beard, lies on his chest and in his lap. */ off(x: Vector3) { const { B, big, skirt, rods } = this; clear(x, B[0], B[1], big[2], big[2]); clear(x, B[1], B[2], big[2] * 0.95, big[2] * 0.4); for (let i = 0; i < 6; i += 3) clear(x, rods[i].a, rods[i].b, rods[i].r, rods[i].s); if (skirt) clear(x, B[0], this.hem, skirt[0], skirt[1]) }
  /** @internal Keeps a cape behind him, whatever way it got to where he is: back, seat, legs and what he wears round them push it off to that side. low: from 0 at his shoulders to 1 at its hem; gap: metres to the pin beside it. */
  behind(x: Vector3, from: Vector3, low: number, gap: number) {
    const { rear, props, rods, B, heels, k, skirt, hem } = this, o = _k.copy(rear[0]).lerp(rear[1], clamp(low * 1.6)).normalize()
    // Nowhere is it before the line from his neck over his hips to his heels, however far beside him.
    const up = _v.copy(B[2]).sub(B[0]), at = _t.copy(x).sub(B[0]), high = at.dot(up) / (up.lengthSq() || 1); if (high < 0) { up.copy(heels).sub(B[0]); at.addScaledVector(up, -clamp(at.dot(up) / (up.lengthSq() || 1))) } else at.addScaledVector(up, -Math.min(1, high))
    const on = at.dot(o); if (on < -0.02 * k) x.addScaledVector(o, -0.02 * k - on)
    for (const p of props) this.shove(x, from, p.A, p.B, p.r, p.s, o, gap); for (const r of rods) if (!r.foot) this.shove(x, from, r.a, r.b, r.r, r.s, o, gap); if (skirt) this.shove(x, from, B[0], hem, skirt[0], skirt[1], o, gap)
  }
  /** Moves a pin along o until a rod does not reach through the cloth there, nor between that pin and the one above. */
  private shove(x: Vector3, from: Vector3, a: Vector3, b: Vector3, r: number, s: number, o: Vector3, gap: number) { this.free(x, a, b, r, s, o, gap); this.over(x, from, a, b, r, s, o, gap) }
  /** The same without what lies between them. */
  private free(x: Vector3, a: Vector3, b: Vector3, r: number, s: number, o: Vector3, gap: number) { const m = _v.copy(b).sub(a), l = m.lengthSq() || 1, t = clamp(_t.copy(x).sub(a).dot(m) / l), d = _t.copy(x).sub(a).addScaledVector(m, -t), on = d.dot(o); push(x, o, on, d.lengthSq() - on * on, d.dot(m) ** 2 / l, r + (s - r) * t, gap, 1) }
  /** @internal In a tuck belly and seat have the last word, to the front and to the back of him: a thigh that comes up to his chest pushes no cloth through him. */
  body(x: Vector3, o: Vector3, gap: number) { const { B, L, big, deep } = this, r = big[2] * deep; if (deep) { this.free(x, B[0], B[1], r, r, o, gap); this.free(x, L[0], L[4], r, r, o, gap) } }
  /** Whoever has something wide round his legs carries his arms beside it, and what he holds in a hand that hangs down he lifts before him: else it would be in the cloth. p: how he stands, in metres of his model; free: may that hand move, has: does it hold something. */
  room(p: Pose, side: 1 | -1, free: boolean, has: boolean) {
    const { wide } = this; if (!free) return; const { P, G } = p, k = this.tall, H = P[1], up = clamp((H / p.size.hip - 0.72) / 0.14); if (up < 1) this.lap(p, side, 1 - up); if (!up || !wide) return; const [r0, r1, deep] = wide // who crouches or sits has it lying on his legs
    const a = side > 0 ? BONES.armL : BONES.armR, b = (a + 1) * 3, c = (a + 2) * 3, x = P[c], y = P[c + 1], z = P[c + 2], X = x - P[0], Z = z - P[2], fx = (x - P[b]) * 0.4, fy = (y - P[b + 1]) * 0.4, fz = (z - P[b + 2]) * 0.4 /* from there to the middle of his hand */
    const low = clamp((H - y - fy) / deep), far = Math.hypot(X + fx, Z + fz) || 1e-3, most = (low > 0 ? r0 + (r1 - r0) * Math.pow(low, 0.85) : 0) + 0.035 * k, out = Math.max(0, most - far) * up / far, w = has ? up * (1 - clamp((y - H - 0.06 * k) / (0.24 * k))) * clamp((r1 - r0 * 0.9) / (0.1 * k)) : 0; if (out < 1e-4 && w < 1e-3) return
    const nx = x + (X + fx) * out, nz = z + (Z + fz) * out, tx = P[0] + side * (0.21 * k) + 0.3 * X, tz = P[2] + r0 + 0.13 * k + 0.25 * Z, was = _q.set(G[(a + 1) * 4], G[(a + 1) * 4 + 1], G[(a + 1) * 4 + 2], G[(a + 1) * 4 + 3]).invert(), e = w * w * (3 - 2 * w)
    reach(p, a, nx + (tx - nx) * e, y + (H + 0.16 * k - y) * e, nz + (tz - nz) * e, side * 0.5, -0.4, -1); const o = (a + 2) * 4, t = _r.set(G[(a + 1) * 4], G[(a + 1) * 4 + 1], G[(a + 1) * 4 + 2], G[(a + 1) * 4 + 3]).multiply(was).multiply(_p.set(G[o], G[o + 1], G[o + 2], G[o + 3])); const g = side > 0 ? 0 : 3; _t.fromArray(this.grip, g).applyQuaternion(t); t.premultiply(_q.setFromUnitVectors(_t.normalize(), _u.copy(_t).lerp(_ahead, 0.92 * e).normalize())) /* and what he holds stands upright */; G[o] = t.x; G[o + 1] = t.y; G[o + 2] = t.z; G[o + 3] = t.w
  }
  /** A hand in his lap lies on that cloth and not in it, and goes there round his belly. by: how far he is down. */
  private lap(p: Pose, side: 1 | -1, by: number) {
    const { P } = p, k = this.tall, [r0, r1, , fore] = this.flesh, { belly } = this, a = side > 0 ? BONES.armL : BONES.armR, b = (a + 1) * 3, c = (a + 2) * 3, x = P[c] + (P[c] - P[b]) * 0.36, y = P[c + 1] + (P[c + 1] - P[b + 1]) * 0.36, z = P[c + 2] + (P[c + 2] - P[b + 2]) * 0.36, M = _t.set(x, y, z) // the middle of his hand
    if (belly && y > P[1] - 0.12 * k && y < P[1] + 0.32 * k) {
      // Seen from above: from his elbow along the side of it. In lengths of the belly that is a round one.
      const w = belly[1] + fore + 0.012 * k, d = belly[0] + fore + 0.012 * k, ex = (P[b] - P[0]) * side / w, ez = (P[b + 2] - P[2]) / d, mx = (x - P[0]) * side / w, mz = (z - P[2]) / d, vx = mx - ex, vz = mz - ez, t = clamp(-(ex * vx + ez * vz) / (vx * vx + vz * vz || 1))
      if (Math.hypot(ex + vx * t, ez + vz * t) < 1) {
        const far = Math.max(1.02, Math.hypot(ex, ez)), at = Math.min(Math.atan2(ez, Math.max(ex, 0.2)) + Math.acos(1 / far), 1.1), X = Math.cos(at) * w, Z = Math.sin(at) * d, lx = X - (P[b] - P[0]) * side, lz = Z - (P[b + 2] - P[2]), l = Math.hypot(lx, lz) || 1, on = Math.max(0, Math.hypot(x - P[b], z - P[b + 2]) - l)
        M.x = P[0] + side * (X - Math.sin(at) * on * 0.6); M.z = P[2] + Z + lz / l * on
      }
    }
    for (const h of [BONES.thighL * 3, BONES.thighR * 3]) {
      _u.set(P[h], P[h + 1], P[h + 2]); const m = _v.set(P[h + 3], P[h + 4], P[h + 5]).sub(_u), long = m.length() || 1; m.divideScalar(long); const on = _w.copy(M).sub(_u).dot(m); if (on > long + 0.08 * k) continue
      const t = clamp(on / long), r = (r0 + (r1 - r0) * t) * 1.12 + (this.wide ? 0.045 : 0.03) * k; _w.addScaledVector(m, -t * long); if (_w.lengthSq() >= r * r) continue
      const o = _k.set(0, 1, 0).addScaledVector(m, -m.y); if (o.lengthSq() < 0.05) continue; o.normalize(); const d = _w.dot(o); M.addScaledVector(o, Math.sqrt(Math.max(0, d * d + r * r - _w.lengthSq())) - d)
    }
    M.x -= x; M.y -= y; M.z -= z; if (M.lengthSq() < 1e-6) return; M.multiplyScalar(by); reach(p, a, P[c] + M.x, P[c + 1] + M.y, P[c + 2] + M.z, side, -0.5, -0.6)
  }
  /** As it was modelled: for whoever was put somewhere, or is too far away for more. */ clear() { if (!this.fresh) for (const d of this.drapes) d.clear(); this.fresh = true }
  /** Lets all of it come to rest on him as he stands now, on the ground: for a picture. */ settle() { this.clear(); for (let i = 0; i < 60; i++) this.frame(this.root.getWorldPosition(_t).y, false, 1 / 30) }
  /** After his bones have been written. floor: how high the ground is below him, far down while he flies; flies: he is in the air. */
  frame(floor: number, flies: boolean, dt: number) {
    if (dt <= 0) return; const { drapes, legs, back, L, B, wings } = this, n = Math.min(3, Math.max(1, Math.ceil(dt * 60 - 0.1))); this.time += dt
    if (wings.length) { this.spread += ((flies ? 1 : 0) - this.spread) * (1 - Math.exp(-dt * 9)); this.beat += dt * (3 + 17 * this.spread); const s = this.spread, b = Math.sin(this.beat) * (0.035 + 0.5 * s); for (const w of wings) { _q.setFromAxisAngle(_up, w.side * (0.85 * (1 - s))); _r.set(0, 0, Math.sin((w.side * (b + 0.12 * s)) / 2), 1).normalize(); w.o.quaternion.copy(w.rest).multiply(_q).multiply(_r) } }
    if (!drapes.length) return; for (const d of drapes) d.on.updateWorldMatrix(true, false); legs.forEach((o, i) => { o.updateWorldMatrix(true, false); L[i].setFromMatrixPosition(o.matrixWorld) })
    this.rods.forEach((r, i) => { const toe = i % 3 === 2, j = (i > 2 ? 4 : 0) + i % 3; r.a.copy(L[j]); r.b.copy(L[j + 1]); if (toe) r.b.addScaledVector(_d.copy(r.b).sub(r.a), 0.6); r.set() }); back.forEach((o, i) => { o.updateWorldMatrix(true, false); B[i].setFromMatrixPosition(o.matrixWorld) })
    this.fore.forEach((o, i) => { o.updateWorldMatrix(true, false); this.F[i].setFromMatrixPosition(o.matrixWorld) }); this.hips.copy(L[0]).add(L[4]).multiplyScalar(0.5); this.way.copy(L[1]).add(L[5]).multiplyScalar(0.5).sub(this.hips).normalize()
    if (this.props.length) {
      for (const p of this.props) { p.a.updateWorldMatrix(true, false); p.b.updateWorldMatrix(true, false); p.A.copy(p.from).applyMatrix4(p.a.matrixWorld); p.B.copy(p.to).applyMatrix4(p.b.matrixWorld) }
      this.heels.copy(L[2]).add(L[6]).multiplyScalar(0.5); const left = _t.copy(L[0]).sub(L[4]); this.rear[1].copy(B[1]).sub(B[0]).cross(left).normalize(); for (const d of drapes) if (d.o.back) d.rear(this.rear[0])
    }
    if (this.skirt) { this.hem.copy(L[2]).add(L[6]).multiplyScalar(0.5).sub(B[0]).normalize().multiplyScalar(this.skirt[2]).add(B[0]) }
    for (const d of drapes) { for (let i = 0; i < n; i++) d.step(this, this.fresh, dt / n, floor); d.write() } this.fresh = false
  }
}
