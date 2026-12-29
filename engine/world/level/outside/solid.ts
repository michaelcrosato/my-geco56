// Convex solids made of planes, and what is left of a face or a line where solids stand in it. Roofs of any plan are put together from them:
// every wing is one, and where two of them meet the valley comes by itself.
export type V3 = [number, number, number]
/** A side of a solid: n points out of it, and every place p on it has n·p = d. tag says what is seen there. */
export interface Side { n: V3; d: number; tag: string }
export type Solid = Side[]
/** A flat face: its corners against the clock as one sees it from outside. */
export interface Face { p: V3[]; n: V3; tag: string; /** Which of the solid's sides it is. */ i: number }

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** Which way a flat face looks by the order of its corners, as long as twice its size. */
export const area = (p: V3[]): V3 => { const n: V3 = [0, 0, 0]; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]) } return n }
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** The side that faces n and goes through a place. */
export const side = (tag: string, n: V3, at: V3): Side => { const u = unit(n); return { n: u, d: dot(u, at), tag } }
/** The same solid, larger by e metres on every side, or smaller. */
export const grown = (S: Solid, e: number): Solid => S.map((s) => ({ ...s, d: s.d + e }))

/** What of a face lies behind a side. */
function behind(p: V3[], s: Side, eps: number): V3[] {
  const out: V3[] = [], n = p.length, h = p.map((q) => dot(s.n, q) - s.d); if (h.every((x) => x <= eps)) return p; if (h.every((x) => x >= -eps)) return []
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = h[i], b = h[j]; if (a <= 0) out.push(p[i]); if (a < 0 && b > 0 || a > 0 && b < 0) out.push(mix(p[i], p[j], a / (a - b))) } return tidy(out)
}
const tidy = (p: V3[]) => { const out = p.filter((q, i) => { const o = p[(i + p.length - 1) % p.length]; return Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) > 1e-4 }); return out.length < 3 ? [] : out }
const flip = (s: Side): Side => ({ n: [-s.n[0], -s.n[1], -s.n[2]], d: -s.d, tag: s.tag })
/** Its faces. Sides that nothing is left of are not among them. far: the largest there may be, counted from the middle of the world: houses stand at the far end of a large land as well. */
export function facesOf(S: Solid, far = 12000): Face[] {
  const out: Face[] = []; S.forEach((s, i) => {
    const u = unit(Math.abs(s.n[1]) > 0.9 ? cross(s.n, [0, 0, 1]) : cross([0, 1, 0], s.n)), v = cross(s.n, u), m: V3 = [s.n[0] * s.d, s.n[1] * s.d, s.n[2] * s.d], at = (a: number, b: number): V3 => [m[0] + (u[0] * a + v[0] * b) * far, m[1] + (u[1] * a + v[1] * b) * far, m[2] + (u[2] * a + v[2] * b) * far]
    let p = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]; for (let k = 0; k < S.length && p.length; k++) if (k !== i) { if (k < i && dot(S[k].n, s.n) > 1 - 1e-9 && Math.abs(S[k].d - s.d) < 1e-6) p = []; else p = behind(p, S[k], 1e-6) } if (p.length) out.push({ p, n: s.n, tag: s.tag, i })
  }); return out
}
/** What of a face lies in a solid. */
export function within(p: V3[], S: Solid, eps = 1e-5): V3[] { for (const s of S) { p = behind(p, s, eps); if (!p.length) return p } return p }
/** What of a face lies outside a solid, in pieces. Faces that lie on its skin stay. */
export function without(p: V3[], S: Solid, eps = 1e-5): V3[][] {
  const out: V3[][] = []; let rest = p; for (const s of S) { const off = behind(rest, flip(s), eps); if (off === rest) return [p]; if (off.length) out.push(off); rest = behind(rest, s, eps); if (!rest.length) return [p] } return out
}
/** The same for many solids. */
export const outside = (p: V3[], all: Solid[]): V3[][] => { let l = [p]; for (const S of all) { if (!l.length) break; l = l.flatMap((q) => without(q, S)) } return l }
/** What of a line lies outside solids. */
export function lines(a: V3, b: V3, all: Solid[]): [V3, V3][] {
  let l: [number, number][] = [[0, 1]]; for (const S of all) { let t0 = 0, t1 = 1; for (const s of S) { const x = dot(s.n, a) - s.d, y = dot(s.n, b) - s.d; if (x > -1e-5 && y > -1e-5) { t1 = -1; break } if (x > 0) t0 = Math.max(t0, x / (x - y)); else if (y > 0) t1 = Math.min(t1, x / (x - y)) } if (t1 - t0 < 1e-4) continue; l = l.flatMap(([p, q]): [number, number][] => t1 <= p || t0 >= q ? [[p, q]] : [[p, Math.max(p, t0)], [Math.min(q, t1), q]]) }
  return l.filter(([p, q]) => (q - p) * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.02).map(([p, q]) => [mix(a, b, p), mix(a, b, q)])
}
/** Is a place in a solid? */
export const holds = (S: Solid, p: V3, eps = 1e-4) => S.every((s) => dot(s.n, p) <= s.d + eps)
