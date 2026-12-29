// Parts every design shares: wheels, lamps, pipes, seats, steering. Metres, front towards +z, left towards +x, standing on y = 0.
import { block, coil, egg, join, lathe, move, onto, patch, rbox, tube, warp, type Coat, type Geo, type P3, type Shop, type Slice } from './bodyshop'
import { seatDriver } from './driver'

export interface Built {
  size: P3; wheels: { bone: string; r: number; x: number; y: number; z: number; steer?: boolean; lean?: boolean }[]
  seat: P3; pose: string; exhausts?: P3[]; flame?: number; rotors?: { bone: string; axis: P3; speed: number }[]
  muzzle?: { pivot: P3; length: number }; squash?: boolean; ride?: number; /** Metres of a boat below its waterline. */ keel?: number
  /** Handlebars that turn about the up axis. */ bars?: boolean
}
export interface Order { number: string; driver: string | false }
export type Maker = (s: Shop, o: Order) => Built
export const TAU = Math.PI * 2, FLAT: P3 = [-Math.PI / 2, 0, 0], SIDE: P3 = [0, Math.PI / 2, 0]
export const add = (a: P3, x: number, y: number, z: number): P3 => [a[0] + x, a[1] + y, a[2] + z]

// ---- parts every design shares ----
export type WheelStyle = 'alloy' | 'dish' | 'knobby' | 'disc' | 'mag' | 'wire' | 'steelie'
/** A wheel on its own bone. Positive x is the left side. */
export function wheel(s: Shop, name: string, at: P3, r: number, w: number, style: WheelStyle, more: { steer?: boolean; /** Leans with the body, as a bike's wheels do; seen from both sides. */ lean?: boolean } = {}): Built['wheels'][0] {
  const bone = s.bone('wheel_' + name, more.lean ? 'chassis' : 'root', at); let side = at[0] < -0.01 ? -1 : 1; const h = w / 2, slim = style === 'knobby' ? 0.55 : style === 'disc' ? 0.7 : style === 'wire' ? 0.74 : 0.64, ri = r * slim
  // Drawn facing +z, then turned to face outwards.
  const p = (g: Geo, coat: string | Coat, dz = 0, rot: P3 = [0, 0, 0]) => {
    const c = Math.cos(rot[2]), n = Math.sin(rot[2]), P = new Float32Array(g.p.length), N = new Float32Array(g.p.length); for (let k = 0; k < P.length; k += 3) { const x = g.p[k], y = g.p[k + 1], a = g.n[k], b = g.n[k + 1]; P[k] = (g.p[k + 2] + dz) * side; P[k + 1] = x * n + y * c; P[k + 2] = -(x * c - y * n) * side; N[k] = g.n[k + 2] * side; N[k + 1] = a * n + b * c; N[k + 2] = -(a * c - b * n) * side }
    s.put({ p: P, n: N, i: g.i, uv: g.uv }, coat, { bone, at })
  }
  const lug = style === 'knobby' ? 0.93 : 1, R = r * lug
  p(lathe([[ri, -h * 0.8], [r * 0.8, -h * 1.0], [R * 0.93, -h * 0.92], [R * 0.985, -h * 0.7], [R, -h * 0.4], ...(style === 'knobby' ? [] : [[R, -h * 0.3], [R * 0.95, -h * 0.26], [R * 0.95, -h * 0.17], [R, -h * 0.13], [R, h * 0.13], [R * 0.95, h * 0.17], [R * 0.95, h * 0.26], [R, h * 0.3]] as [number, number][]), [R, h * 0.4], [R * 0.985, h * 0.7], [R * 0.93, h * 0.92], [r * 0.8, h * 1.0], [ri, h * 0.8]], 28, 0.9), 'rubber')
  if (style === 'knobby') { const n = 14; for (let j = 0; j < n; j++) for (const q of [-1, 1]) { const a = (j + (q > 0 ? 0.5 : 0)) / n * TAU; p(move(block(r * 0.1, TAU * r / n * 0.56, h * 0.82), r * 0.945, 0, 0), 'rubber', q * h * 0.42, [0, 0, a]) } }
  for (side of more.lean ? [1, -1] : [side]) {
  const ring = (r0: number, r1: number, out: number, coat: string) => p(lathe([[r1, h * (out - 0.05)], [r1 - (r1 - r0) * 0.25, h * (out + 0.02)], [r0 + (r1 - r0) * 0.25, h * (out + 0.02)], [r0, h * (out - 0.05)]], 28), coat)
  if (style === 'dish' || style === 'mag') ring(ri * 1.06, r * 0.86, 1.0, 'white'); else if (style !== 'knobby' && style !== 'steelie') ring(r * 0.765, r * 0.82, 1.02, 'accent')
  if (!more.lean) p(lathe([[ri, -h * 0.78], [ri * 0.5, -h * 0.45], [0, -h * 0.45]], 14), 'dark')
  const lip = style === 'alloy' || style === 'disc' ? 'white' : style === 'steelie' ? 'steel' : 'chrome'
  p(lathe([[ri * 1.03, h * 0.78], [ri * 1.03, h * 0.94], [ri * 0.96, h * 0.99], [ri * 0.9, h * 0.88], [ri * 0.87, h * 0.3], [ri * 0.3, h * 0.22], [0, h * 0.22]], 26), lip === 'white' ? 'chrome' : lip)
  if (style === 'disc') { p(lathe([[ri * 0.95, h * 0.82], [ri * 0.6, h * 0.98], [ri * 0.25, h * 1.04], [0, h * 1.05]], 26), 'paint'); for (let j = 0; j < 3; j++) p(warp(patch(ri * 0.3, ri * 0.62, 3, 3), (x, y) => { const a = 0.55 * (y / (ri * 0.31)), q = ri * 0.68 + x; return [Math.cos(a) * q, Math.sin(a) * q, h * 1.0 + 0.004] }), 'accent', -h * 0.02, [0, 0, j / 3 * TAU]) }
  else if (style === 'dish') p(lathe([[ri * 0.72, h * 0.5], [ri * 0.7, h * 0.78], [ri * 0.5, h * 1.02], [ri * 0.2, h * 1.14], [0, h * 1.16]], 22), 'chrome')
  else if (style === 'steelie') { p(lathe([[ri * 0.92, h * 0.55], [ri * 0.62, h * 0.72], [ri * 0.5, h * 0.5], [0, h * 0.5]], 20), 'steel'); for (let j = 0; j < 6; j++) { p(move(egg(ri * 0.12, ri * 0.12, 0.012, { seg: 8 }), ri * 0.77, 0, 0), 'hole', h * 0.655, [0, 0, j / 6 * TAU]) } }
  else { const n = style === 'wire' ? 12 : style === 'mag' ? 8 : 5, ww = style === 'wire' ? 0.05 : style === 'mag' ? 0.15 : 0.26; for (let j = 0; j < n; j++) p(warp(rbox(ri * 0.84, ri * ww, h * 0.34, 0.012), (x, y, z) => [x + ri * 0.46, y * (1.25 - (x / ri + 0.42) * 0.62), z - (0.42 + x / ri) * h * 0.1]), style === 'alloy' || style === 'knobby' ? 'white' : 'chrome', h * 0.62, [0, 0, j / n * TAU]) }
  if (style !== 'dish') p(lathe([[ri * 0.24, h * 0.45], [ri * 0.24, h * 0.88], [ri * 0.19, h * 1.0], [0, h * 1.04]], 14), 'accent')
  }
  return { bone: 'wheel_' + name, r, x: at[0], y: at[1], z: at[2], steer: more.steer, lean: more.lean }
}
/** A round lamp in a chrome ring, looking along +z before turning. */
export function lamp(s: Shop, at: P3, r: number, o: { rot?: P3; coat?: string; ring?: string; mirror?: boolean; pod?: string } = {}) {
  const q = { at, rot: o.rot, mirror: o.mirror ?? true }
  if (o.pod) s.put(egg(r * 1.12, r * 1.12, r * 1.5, { lon: [0.25, 0.75] }), o.pod, q); s.put(lathe([[r * 1.12, -r * 0.2], [r * 1.18, r * 0.22], [r * 1.05, r * 0.4], [r * 0.95, r * 0.2]], 20), o.ring ?? 'chrome', q); s.put(warp(egg(r, r, r * 0.45, { seg: 16, lon: [-0.25, 0.25] }), (x, y, z) => [x, y, z + r * 0.12]), o.coat ?? 'lamp', q)
}
/** Exhaust pipes with a flared mouth at the last point. */
export function pipe(s: Shop, pts: P3[], r: number, o: { coat?: string; mirror?: boolean } = {}) {
  const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]], d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), rot: P3 = [-Math.asin(d[1] / l), Math.atan2(d[0], d[2]), 0], coat = o.coat ?? 'chrome', q = { at: b, rot, mirror: o.mirror ?? true }
  s.put(tube(pts, pts.map((_, k) => r * (0.8 + 0.2 * k / (pts.length - 1))), { seg: 12, open: true }), coat, { mirror: q.mirror }); s.put(lathe([[r, -r * 0.6], [r * 1.02, r * 0.3], [r * 1.35, r * 1.5], [r * 1.42, r * 1.55], [r * 1.2, r * 1.3], [r * 0.85, r * 0.2]], 16), coat, q); s.put(lathe([[r * 0.9, r * 0.3], [0, r * 0.25]], 12), 'hole', q)
}
/** Steering wheel on its own bone, with a column down to the dash. */
export function steering(s: Shop, at: P3, r: number, tilt: number, dash: P3, coat = 'dark') {
  s.bone('steering', 'chassis', at); const c = Math.cos(tilt), n = Math.sin(tilt), pts: P3[] = []; for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r; pts.push([at[0] + x, at[1] + y * c, at[2] + y * n]) }
  s.put(tube([dash, at], 0.018, { seg: 8 }), 'steel'); s.put(tube(pts, r * 0.15, { closed: true, seg: 8, steps: 3 }), coat, { bone: 'steering' }); s.put(egg(r * 0.34, r * 0.34, r * 0.18, { seg: 12 }), 'accent', { bone: 'steering', at, rot: [tilt, 0, 0] }); s.put(rbox(r * 1.8, r * 0.2, r * 0.12, 0.008), 'steel', { bone: 'steering', at, rot: [tilt, 0, 0] })
}
/** Seat, steering wheel and whoever drives. */
export function cockpit(s: Shop, o: Order, c: { seat: P3; wheel: P3; dash: P3; feet: P3; r?: number; tilt?: number; big?: number; knee?: P3; lean?: number }) {
  const r = c.r ?? 0.125, tilt = c.tilt ?? 0.62; steering(s, c.wheel, r, tilt, c.dash)
  if (o.driver) seatDriver(s, o.driver, c.seat, { hands: [r * 0.95, c.wheel[1] + 0.02, c.wheel[2] + 0.01], feet: c.feet, knee: c.knee, big: c.big, lean: c.lean })
}
export const bucketSeat = (s: Shop, at: P3, w: number, h: number, trim = 'accent', coat = 'seat') => {
  s.put(rbox(w * 0.9, 0.1, 0.4, 0.045, 2), coat, { at: add(at, 0, -0.04, 0.04) }); s.put(warp(rbox(w, h, 0.13, 0.055, 2), (x, y, z) => [x * (1 - 0.18 * Math.max(0, y / (h / 2))), y, z + x * x * 1.1 - Math.max(0, y) * 0.12]), coat, { at: add(at, 0, h * 0.42, -0.21), rot: [-0.2, 0, 0] })
  const k = h / 0.56, q = (x: number, y: number, z: number): P3 => [at[0] + x * w / 0.46, at[1] + y * k, at[2] + z]; s.put(tube([q(0.2, -0.05, -0.14), q(0.235, 0.18, -0.22), q(0.2, 0.44, -0.3), q(0, 0.5, -0.34), q(-0.2, 0.44, -0.3), q(-0.235, 0.18, -0.22), q(-0.2, -0.05, -0.14)], 0.018, { seg: 6 }), trim)
}
/** Number on a white roundel, laid onto a body: on top at z, or standing on both flanks. */
export function roundel(s: Shop, o: Order, body: Slice[], z: number, turn: number, h: number, flanks = false) {
  if (o.number) for (const side of (flanks ? [1, -1] : [0]) as (0 | 1 | -1)[]) { s.put(onto(patch(h * 1.42, h * 1.42), body, z, turn, 0.006, side), 'white'); s.digits(o.number, h, {}, (g) => onto(g, body, z, turn, 0.009, side)) }
}
export const four = (s: Shop, x: number, f: [r: number, z: number, w: number], b: [r: number, z: number, w: number], style: WheelStyle, xb = x) => [wheel(s, 'fl', [x, f[0], f[1]], f[0], f[2], style, { steer: true }), wheel(s, 'fr', [-x, f[0], f[1]], f[0], f[2], style, { steer: true }), wheel(s, 'bl', [xb, b[0], b[1]], b[0], b[2], style), wheel(s, 'br', [-xb, b[0], b[1]], b[0], b[2], style)]
/** Struts and a spring from the body to a wheel. */
export const suspension = (s: Shop, w: P3, inner: number, coat = 'accent') => { s.put(tube([[inner, w[1] - 0.05, w[2] - 0.14], [w[0] - 0.06, w[1], w[2]]], 0.017, { seg: 6 }), 'steel', { mirror: true }); s.put(tube([[inner, w[1] - 0.05, w[2] + 0.14], [w[0] - 0.06, w[1], w[2]]], 0.017, { seg: 6 }), 'steel', { mirror: true }); s.put(coil([w[0] - 0.17, w[1] - 0.02, w[2]], [inner + 0.03, w[1] + 0.17, w[2] - 0.05], 0.034, 5, 0.009), coat, { mirror: true }) }
export const mesh = (w: number, h: number, nx: number, ny: number, t = 0.006): Geo => join(...Array.from({ length: nx }, (_, k) => tube([[(k / (nx - 1) - 0.5) * w, -h / 2, 0], [(k / (nx - 1) - 0.5) * w, h / 2, 0]], t, { seg: 5, open: true })), ...Array.from({ length: ny }, (_, k) => tube([[-w / 2, (k / Math.max(1, ny - 1) - 0.5) * h, 0], [w / 2, (k / Math.max(1, ny - 1) - 0.5) * h, 0]], t, { seg: 5, open: true })))
