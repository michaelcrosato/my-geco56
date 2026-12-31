// Heads and faces. All places are in metres of a grown head from the joint on which it turns: x to his left, y up, z ahead. A head is modelled
// with its mouth open (OPEN in frame.ts): what belongs to the jaw is turned down with it, and the face closes it (mien.ts).
import { lathe, orb, tube, type Blob, type Piece, type V3 } from '../creature-mesh'
import { add, HEAD, mix, sub, unit, type Figure } from './figure'
import { OPEN } from './frame'
import { CORNER, type Stuff } from './knit'
import { ball, limb } from './limbs'

/** The numbers of a head, as shares of the usual one. */
export interface Skull { wide: number; high: number; deep: number; /** Width of the jaw, length of the chin, how full the cheeks are, how far brows stand out. */ jaw: number; chin: number; cheeks: number; brow: number; /** Height of the eyes and distance between them, how large they are. */ eyes: number; apart: number; eye: number; /** Height of the mouth and how wide it is. */ mouth: number; wideMouth: number; /** From 0 to 1, how much of a child is in it: a high round forehead, all of the face below it and short, full cheeks, hardly a chin. */ young: number }
const USUAL: Skull = { wide: 1, high: 1, deep: 1, jaw: 1, chin: 1, cheeks: 1, brow: 1, eyes: 1, apart: 1, eye: 1, mouth: 1, wideMouth: 1, young: 0 }
export const SKULLS: Record<string, Partial<Skull>> = {
  egg: {}, round: { wide: 1.08, high: 0.96, jaw: 1.1, chin: 0.85, cheeks: 1.16, eye: 1.08 }, long: { wide: 0.92, high: 1.08, jaw: 0.96, chin: 1.35, cheeks: 0.75 }, square: { wide: 1.03, jaw: 1.32, chin: 1.12, cheeks: 0.85, brow: 1.5, eye: 0.9 },
  heart: { wide: 1.04, jaw: 0.78, chin: 1, cheeks: 1.15, eye: 1.12 }, pear: { wide: 0.97, high: 0.97, jaw: 1.34, chin: 0.9, cheeks: 1.22, eye: 0.96 },
}
export const skull = (kind: string, own: Partial<Skull> = {}): Skull => ({ ...USUAL, ...SKULLS[kind], ...own })

/** Where the jaw turns. */ export const HINGE: V3 = [0, 0.05, 0.006]
/** A place of the jaw as it is while the mouth is open. share: of how far it is turned down with that. */
export const jawed = ([x, y, z]: V3, share = 1): V3 => { const c = Math.cos(OPEN * share), s = Math.sin(OPEN * share), dy = y - HINGE[1], dz = z - HINGE[2]; return [x, HINGE[1] + dy * c - dz * s, HINGE[2] + dy * s + dz * c] }
/** How far the lips come apart across a mouth, from -1 to 1: 1 in its middle, 0 in its corners, which begin at CORNER. */
const apart = (t: number) => { const a = Math.min(1, Math.max(0, (Math.abs(t) - CORNER) / (1 - CORNER))); return 1 - a * a * (3 - 2 * a) }

/** Places in a head, as they are in the body. */
export class Head {
  readonly J: V3; readonly K: number; readonly blobs: Blob[] = []
  constructor(readonly f: Figure, readonly s: Skull) { this.J = f.at('head'); this.K = f.K }
  /** */ at(x: number, y: number, z: number): V3 { const { s, J, K } = this; return [J[0] + x * s.wide * K, J[1] + y * s.high * K, J[2] + z * s.deep * K] }
  jaw(x: number, y: number, z: number, share = 1) { const p = jawed([x, y, z], share); return this.at(p[0], p[1], p[2]) }
  /** Where the skin is before or beside a place: as far ahead as it goes there. */
  front(x: number, y: number, dir: V3 = [0, 0, -1]): V3 { const p = this.at(x, y, 0.4), q = this.f.meet(this.blobs, dir[2] ? p : this.at(x, y, 0), dir); return q ?? this.at(x, y, 0.09) }
}
const r3 = (h: Head, x: number, y: number, z: number): V3 => [x * h.K * h.s.wide, y * h.K * h.s.high, z * h.K * h.s.deep]

/** The bare head of a person, without eyes and ears. */
export function person(h: Head) {
  const { s, K, blobs: B } = h, b = (at: V3, r: V3, k: number, o: Partial<Blob> = {}) => B.push(ball(HEAD, at, r, k * K, o)), l = (at: V3, to: V3, a: number, c: number, k: number, o: Partial<Blob> = {}) => B.push(limb(HEAD, at, to, a * K, c * K, k * K, o))
  const y = s.young, m = (grown: number, child: number) => grown + (child - grown) * y
  b(h.at(0, m(0.146, 0.142), m(-0.006, -0.004)), r3(h, m(0.0755, 0.082), m(0.09, 0.094), m(0.096, 0.1)), 0.05); b(h.at(0, 0.078, m(0.027, 0.03)), r3(h, m(0.064, 0.067), m(0.09, 0.066), m(0.0665, 0.06)), 0.05)
  b(h.jaw(0, m(0.034, 0.042), m(0.036, 0.034)), r3(h, 0.051 * s.jaw, m(0.038, 0.033), m(0.054, 0.05)), 0.04); b(h.jaw(0, m(0.004, 0.0135) - 0.01 * (s.chin - 1), m(0.077, 0.071)), r3(h, 0.02 * (0.5 + 0.5 * s.jaw), 0.0165 * s.chin, m(0.0175, 0.015)), 0.03)
  for (const x of [1, -1]) {
    b(h.at(x * m(0.045, 0.046), m(0.074, 0.066), m(0.054, 0.05)), r3(h, 0.0215, 0.017, m(0.022, 0.02)), 0.035); b(h.at(x * m(0.033, 0.037), m(0.052, 0.05), m(0.062, 0.058)), r3(h, 0.0255 * s.cheeks, 0.024 * s.cheeks, 0.022 * (0.4 + 0.6 * s.cheeks)), 0.035)
    l(h.at(x * 0.012, 0.128, 0.0855), h.at(x * 0.048, 0.131, 0.0685), 0.0078 * s.brow, 0.0076 * s.brow, 0.022)
  }
  b(h.at(0, 0.038, 0.066), r3(h, 0.032 * s.wideMouth, 0.02, 0.0315), 0.028)
}

/** What a mouth is like. */
/** Lips, the hollow behind them, teeth and tongue. */
export function mouth(h: Head, o: { size: number; lips: number; curl: number; /** How high it is, if not as in a person. */ y?: number; /** Of a beast: its jaw drops as a whole, and its lips do not meet in the corners. */ muzzle?: boolean }): { at: V3; wide: number; from: number; y: number; maw: { at: V3; r: V3 }; lips: [number, number]; /** Metres that the line of the lips lies behind its middle, from -1 to 1 across it. */ bow(t: number): number } {
  const { K, s, blobs: B } = h, w = 0.0225 * o.size * s.wideMouth, y = o.y ?? 0.0345 * s.mouth, z0 = h.front(0, y + 0.004)[2], zs = [0, 0.4, 0.75, 1].map((t) => h.front(t * w, y + 0.004)[2] - z0), to = (p: V3): V3 => [(p[0] - h.J[0]) / K / s.wide, (p[1] - h.J[1]) / K / s.high, (p[2] - h.J[2]) / K / s.deep], Z = to([0, 0, z0])[2]
  const lip = (t: number, dy: number, out: number): V3 => { const a = Math.abs(t), i = a < 0.4 ? 0 : a < 0.75 ? 1 : 2, u = [0, 0.4, 0.75, 1], q = (a - u[i]) / (u[i + 1] - u[i]), dz = (zs[i] + (zs[i + 1] - zs[i]) * q) / K / s.deep; return [t * w, y + (0.3 + o.curl) * a * a * 0.008 + dy, Z + dz + out] }
  // The hollow: as wide as the mouth, and as high as it stands open.
  const top = h.at(...lip(0, 0.001, 0)), low = h.jaw(...lip(0, -0.001, 0)), mid = mix(top, low, 0.5), high = (top[1] - low[1]) / 2, maw = { at: [mid[0], mid[1], mid[2] - 0.016 * K] as V3, r: [w * (o.muzzle ? 0.97 : 0.93) * K * s.wide, high + 0.001 * K, 0.034 * K] as V3 }
  const R = 0.0052 * o.lips, seg = (f: (t: number) => V3, r: (t: number) => number, k: number) => { const t = [-1, -0.9, -0.75, -0.3, 0.3, 0.75, 0.9, 1]; for (let i = 0; i < 7; i++) B.push(limb(HEAD, f(t[i]), f(t[i + 1]), r(t[i]) * K, r(t[i + 1]) * K, k * K, { fine: false })) }
  B.push({ ...ball(HEAD, maw.at, maw.r, 0.004 * K), carve: true }); const first = B.length
  const open = o.muzzle ? () => 0.5 : (t: number) => 0.5 * apart(t), thin = (t: number) => o.muzzle ? 0.45 * t * t : 0.2 * t * t + 0.55 * t ** 6
  seg((t) => h.jaw(...lip(t, 0.0028 * o.lips * (1 - 0.35 * t * t), -0.0022), 0.5 - open(t)), (t) => R * (0.95 - thin(t)), 0.009); seg((t) => h.jaw(...lip(t, -0.0038 * o.lips * (1 - 0.35 * t * t), -0.003), 0.5 + open(t)), (t) => R * (1.2 - 1.25 * thin(t)), 0.009)
  const c = to(mid), a0 = Math.atan2(HINGE[1] - c[1], c[2] - HINGE[2]); return { at: mid, wide: w * K * s.wide, from: a0, y, maw, lips: [first, B.length], bow: (t) => { const a = Math.min(1, Math.abs(t)), i = a < 0.4 ? 0 : a < 0.75 ? 1 : 2, u = [0, 0.4, 0.75, 1]; return zs[i] + (zs[i + 1] - zs[i]) * (a - u[i]) / (u[i + 1] - u[i]) } }
}

/** Noses by kind: the bridge, the tip and the wings. */
export function nose(h: Head, kind: string, size: number) {
  const { K, blobs: B } = h, z = (y: number) => (h.front(0, y)[2] - h.J[2]) / K / h.s.deep, top = 0.106 * h.s.eyes, base = 0.066 - 0.0035 * h.s.young, Z = z(base), u = size, b = (x: number, y: number, dz: number, r: V3, k: number, o: Partial<Blob> = {}) => B.push(ball(HEAD, h.at(x, y, Z + dz), [r[0] * K, r[1] * K, r[2] * K], k * K, o)), l = (y0: number, d0: number, y1: number, d1: number, a: number, c: number, k: number, o: Partial<Blob> = {}) => B.push(limb(HEAD, h.at(0, y0, Z + d0), h.at(0, y1, Z + d1), a * K, c * K, k * K, o))
  if (kind === 'none') return
  const wings = (x: number, y: number, dz: number, r: number) => { for (const s of [1, -1]) { b(s * x * u, y, dz, [r * u, r * 0.86 * u, r * 1.1 * u], 0.012) } }
  if (kind === 'button') { l(top, -0.006, base + 0.008, 0.004 * u, 0.0065, 0.0085 * u, 0.018); b(0, base, 0.0085 * u, [0.0122 * u, 0.0105 * u, 0.0105 * u], 0.009); wings(0.0095, base - 0.0025, 0.001, 0.0066) }
  else if (kind === 'long') { l(top, -0.003, base - 0.002, 0.021 * u, 0.0075, 0.0086 * u, 0.014); b(0, base - 0.006, 0.0235 * u, [0.0098 * u, 0.0092 * u, 0.0098 * u], 0.007); wings(0.0092, base - 0.006, 0.0085 * u, 0.0074) }
  else if (kind === 'hook') { l(top, 0.0, 0.086, 0.021 * u, 0.0078, 0.0098 * u, 0.012); l(0.086, 0.021 * u, base - 0.012, 0.024 * u, 0.0098 * u, 0.0078 * u, 0.01); wings(0.0094, base - 0.003, 0.009 * u, 0.0076) }
  else if (kind === 'potato') { l(top, -0.004, base + 0.006, 0.01 * u, 0.0085, 0.013 * u, 0.018); b(0, base - 0.002, 0.018 * u, [0.0195 * u, 0.0175 * u, 0.0175 * u], 0.012); wings(0.0165, base - 0.005, 0.008 * u, 0.0098) }
  else if (kind === 'flat') { l(top, -0.007, base + 0.006, 0.001, 0.0085, 0.0118 * u, 0.018); b(0, base, 0.006 * u, [0.0165 * u, 0.0105 * u, 0.0105 * u], 0.01); wings(0.0155, base - 0.002, 0.0005, 0.0088) }
  else if (kind === 'pointed') { l(top, -0.003, base + 0.004, 0.018 * u, 0.0068, 0.0066 * u, 0.014); b(0, base + 0.003, 0.0235 * u, [0.0066 * u, 0.0066 * u, 0.0088 * u], 0.007); wings(0.0078, base - 0.003, 0.006 * u, 0.0062) }
  else { l(top, -0.004, base + 0.002, 0.013 * u, 0.0072, 0.0088 * u, 0.016); b(0, base - 0.003, 0.016 * u, [0.0114 * u, 0.0102 * u, 0.0106 * u], 0.008); wings(0.0106, base - 0.0045, 0.0055 * u, 0.0076) }
}

/** Ears by kind. */
export function ears(h: Head, kind: string, size: number) {
  if (kind === 'none') return; const { K, blobs: B } = h, u = size * K
  for (const x of [1, -1]) {
    const y = 0.088 - 0.01 * h.s.young, side = h.f.meet(h.blobs, h.at(x * 0.2, y, -0.004), [-x, 0, 0]) ?? h.at(x * 0.075, y, 0), e = (dx: number, dy: number, dz: number): V3 => [x * (Math.abs(side[0]) + dx * u), h.at(0, y, 0)[1] + dy * u, h.J[2] + (0.0 + dz) * K * h.s.deep], rot: V3 = [0.12, -0.5 * x, -0.16 * x]
    if (kind === 'pointed') { B.push(ball(HEAD, e(0.004, 0.004, -0.004), [0.0085 * u, 0.026 * u, 0.017 * u], 0.012 * K, { rot }), limb(HEAD, e(0.007, 0.012, -0.01), e(0.03, 0.062, -0.034), 0.0145 * u, 0.0028 * u, 0.01 * K, { flat: 0.55 })) }
    else B.push(ball(HEAD, e(0.0035, 0, -0.003), [0.009 * u, 0.031 * u, 0.0205 * u], 0.012 * K, { rot }), ball(HEAD, e(0.0045, 0.009, -0.006), [0.0095 * u, 0.0215 * u, 0.0195 * u], 0.008 * K, { rot }))
    B.push({ ...ball(HEAD, e(0.0145, 0.004, 0.004), [0.0085 * u, 0.0185 * u, 0.0105 * u], 0.005 * K, { rot }), carve: true, fine: true })
  }
}

/** A piece of a creature as triangles of a body. */
export function pieceOf(p: Piece) { return { pos: Float32Array.from(p.pos), nor: Float32Array.from(p.nor), idx: Uint32Array.from(p.idx) } }
/** Turns something about the upright axis. */ const turned = (a: number) => { const c = Math.cos(a), s = Math.sin(a); return ([x, y, z]: V3): V3 => [x * c + z * s, y, z * c - x * s] }
/** An eyeball: where a corner lies on it says the shader what of an eye is there. */
export function eyeball(at: V3, r: number, yaw = 0, seg = 24) {
  const turn = turned(yaw)
  const p = orb([0, 0, 0], 0, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0], seg, 0.62), n = p.pos.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), lie = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; pos.set(add(at, turn([x, y, z]), r), i * 3); nor.set(turn([p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]]), i * 3); lie.set([z < 0 ? 4 : 0, x, y], i * 3) } return { pos, nor, idx: Uint32Array.from(p.idx), lie }
}
/** A lid: a strip of a ball from edge to edge, from the angle where it ends (above the middle, in radians) up or down behind the brow. dark: how dark its rim is. */
export function lid(at: V3, r: number, from: number, to: number, rim: number, dark: V3, tilt = 0, yaw = 0) {
  const turn = turned(yaw)
  const A = 18, S = 6, pos: number[] = [], nor: number[] = [], idx: number[] = [], col: number[] = [], up = to > from ? 1 : -1, c = Math.cos(tilt), s = Math.sin(tilt), rows: [number, number, number][] = [[from, r - rim, 1], [from, r, 1], [from + up * 0.05, r, 0.9], ...Array.from({ length: S }, (_, i): [number, number, number] => [from + (to - from) * (i + 1) / S, r, 0])]
  rows.forEach(([b, R, d], j) => { for (let i = 0; i <= A; i++) { const a = Math.PI * i / A, x = Math.cos(a), y = Math.sin(a) * Math.sin(b), z = Math.sin(a) * Math.cos(b), X = x * c - y * s, Y = x * s + y * c; pos.push(...add(at, turn([X, Y, z]), R)); if (j) nor.push(...turn(up > 0 ? [X, Y, z] : unit([X * 0.7, Y * 0.35, z * 0.7 + 0.45]))); else { const ey = -Math.cos(b) * up, ez = Math.sin(b) * up; nor.push(...turn([-ey * s, ey * c, ez])) } col.push(1 + (dark[0] - 1) * d, 1 + (dark[1] - 1) * d, 1 + (dark[2] - 1) * d) } })
  const w = A + 1; for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < A; i++) { const a = j * w + i; up < 0 ? idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) : idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx), col: Float32Array.from(col) }
}
/** A row of teeth along a bow, w metres to each side: bow says how far behind its middle it is, high how long they are (below 0: from above). kind: how they are cut. */
export function teeth(at: V3, w: number, bow: (t: number) => number, high: number, n: number, kind = 'even') {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], per = 6, S = n * per, down = -Math.sign(high); for (let i = 0; i <= S; i++) {
    const t = i / S * 2 - 1, x = t * w, z = at[2] + bow(t), lean = (bow(t - 0.05) - bow(t + 0.05)) / (0.1 * w), l = Math.hypot(1, lean), nx = lean / l, nz = 1 / l, j = Math.min(n - 1, Math.floor(i / per)), q = Math.abs((i / per) % 1 - 0.5) * 2, e = i % per === 0 ? 1 : q, mid = Math.abs(j - (n - 1) / 2)
    let long = 1 - 0.16 * e * e * e; if (kind === 'sharp') long = 1.35 * (1 - e * 0.94); if (kind === 'gap' && mid < 0.6 && down > 0 && (n % 2 ? mid < 0.1 : j === n >> 1)) long = 0.06; if (kind === 'buck' && mid < 0.6 && high < 0) long *= 1.9; if (kind === 'fangs' && Math.abs(mid - Math.max(1, n / 2 - 1.5)) < 0.3) long = 1.9 * (1 - e * 0.8); const edge = high * long, dent = -0.03 * w * e * e * e * e
    for (const [y, ny] of [[0, 0], [edge * 0.92, down * 0.3], [edge, down * 0.9]] as const) { pos.push(at[0] + x, at[1] + y, z + dent - (Math.abs(ny) > 0.5 ? 0.05 * w : 0)); const m = Math.hypot(1, ny); nor.push(nx / m, ny / m, nz / m) }
  } for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; high > 0 ? idx.push(a, a + 3, a + 1, a + 3, a + 4, a + 1) : idx.push(a, a + 1, a + 3, a + 3, a + 1, a + 4) }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx) }
}
export { lathe, orb, tube, unit, sub, type Stuff }

/** A brow: a flat bow on the skin from the inside to the outside. at(t): where it runs, 0 to 1. */
export function brow(path: V3[], out: V3[], thick: number, high: number) {
  const n = path.length - 1, S = 8, pos: number[] = [], nor: number[] = [], idx: number[] = []; path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n, i + 1)], d = unit(sub(b, a)), o = out[i], up = unit([d[1] * o[2] - d[2] * o[1], d[2] * o[0] - d[0] * o[2], d[0] * o[1] - d[1] * o[0]]), e = up[1] < 0 ? -1 : 1, t = i / n, w = (t < 0.12 ? 0.75 + t * 2 : 1 - 0.72 * ((t - 0.12) / 0.88) ** 2) * high, h = thick * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)))
    for (let j = 0; j < S; j++) { const q = j / S * Math.PI * 2, u = Math.cos(q) * e, v = Math.sin(q); pos.push(p[0] + up[0] * u * w + o[0] * v * h, p[1] + up[1] * u * w + o[1] * v * h, p[2] + up[2] * u * w + o[2] * v * h); const m = unit([up[0] * u * h + o[0] * v * w, up[1] * u * h + o[1] * v * w, up[2] * u * h + o[2] * v * w]); nor.push(...m) }
  }); 
  const cap = (i: number, back: boolean) => { const c = pos.length / 3; pos.push(...path[i]); const a = path[Math.max(0, i - 1)], b = path[Math.min(n, i + 1)], d = unit(sub(b, a)); nor.push(...(back ? [-d[0], -d[1], -d[2]] : d)); return c }, A = cap(0, true), B = cap(n, false)
  const face = (a: number, b: number, c: number) => { const p = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], u = sub(p(b), p(a)), v = sub(p(c), p(a)), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], q = [nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]]; m[0] * q[0] + m[1] * q[1] + m[2] * q[2] >= 0 ? idx.push(a, b, c) : idx.push(a, c, b) }
  for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S; face(a, b, a + S); face(b, b + S, a + S) } for (let j = 0; j < S; j++) { face(A, j, (j + 1) % S); face(B, n * S + j, n * S + (j + 1) % S) }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx) }
}
