// Hair: a cap that covers the skull and locks that are combed over it, each a slender body of its own, wide in the middle and pointed at its
// end. A comb leads every lock over the head: it starts at its root, goes where the style wants it, stays outside of the skin and falls down
// where there is no head under it any more. Whatever hangs lower than the chin swings (sway.ts).
import { Rng } from '../../core/math'
import type { Blob, V3 } from '../creature-mesh'
import { band, cross, hang, pinned, strand } from './cloth'
import { add, HEAD, shade, size, sub, unit, type Figure } from './figure'
import type { Head } from './head'
import { ball } from './limbs'
import type { Dab, Patch } from './knit'

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** A growing list of triangles that all belong together. */
export class Heap {
  pos: number[] = []; nor: number[] = []; idx: number[] = []; col: number[] = []; lie: number[] = []; bones: number[] = []; shares: number[] = []; /** If all of it is one sheet: its triangles from further away, and which of its corners are the lining. */ less?: Uint32Array[]; back: [from: number, to: number] = [0, 0]
  get n() { return this.pos.length / 3 }
  corner(p: V3, n: V3, c: number | V3 = 1, l: V3 = [0, 0, 0]) { this.pos.push(...p); this.nor.push(...n); if (typeof c === 'number') this.col.push(c, c, c); else this.col.push(...c); this.lie.push(...l); return this.n - 1 }
  /** Two triangles; turned over if they look the other way than their corners. */
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d) }
  tri(a: number, b: number, c: number) {
    const { pos: P, nor: N } = this, x = (i: number, k: number) => P[i * 3 + k] - P[a * 3 + k], u: V3 = [x(b, 0), x(b, 1), x(b, 2)], v: V3 = [x(c, 0), x(c, 1), x(c, 2)], m = cross(u, v), s = m[0] * (N[a * 3] + N[b * 3] + N[c * 3]) + m[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + m[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2])
    if (m[0] * m[0] + m[1] * m[1] + m[2] * m[2] < 1e-18) return; s >= 0 ? this.idx.push(a, b, c) : this.idx.push(a, c, b)
  }
  get arrays(): Pick<Patch, 'pos' | 'nor' | 'idx' | 'col' | 'lie' | 'bones' | 'shares'> { return { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), idx: Uint32Array.from(this.idx), col: Float32Array.from(this.col), lie: Float32Array.from(this.lie), ...(this.bones.length ? { bones: Uint8Array.from(this.bones), shares: Float32Array.from(this.shares) } : {}) } }
}
/** One lock along a path. out: which way its broad side faces at each point; wide and thick: at most, in metres; blunt: how wide its end is; c: how light it is. */
export function lock(H: Heap, path: V3[], out: V3[], wide: number, thick: number, c: number, blunt = 0, root = 0.55) {
  const n = path.length - 1, S = 8, from = H.n; let run = 0
  for (let i = 0; i <= n; i++) {
    const t = i / n, d = unit(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)])), side = unit(cross(d, out[i])), up = unit(cross(side, d)), body = t < 0.3 ? root + (1 - root) * Math.sin(t / 0.3 * Math.PI / 2) : blunt + (1 - blunt) * Math.pow(1 - ((t - 0.3) / 0.7) ** 2.1, 0.8), w = Math.max(1e-4, wide * body), h = Math.max(1e-4, thick * (0.35 + 0.65 * body)); if (i) run += size(sub(path[i], path[i - 1]))
    for (let j = 0; j < S; j++) { const q = j / S * Math.PI * 2, x = Math.cos(q), y = Math.sin(q), low = y < 0 ? 0.55 : 1, m = unit(add([side[0] * x * h + up[0] * y * w * low, side[1] * x * h + up[1] * y * w * low, side[2] * x * h + up[2] * y * w * low], d, t > 0.8 ? 0.3 * h : 0)); H.corner(add(add(path[i], side, x * w), up, y * h * low), m, c * (0.8 + 0.26 * t) * (0.82 + 0.18 * y), [run + from * 0.013 % 3, x * 0.5 * wide / 0.05, x * 0.5 * wide / 0.05]) }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = from + i * S + j, b = from + i * S + (j + 1) % S; H.quad(a, b, b + S, a + S) } const tip = H.corner(path[n], unit(sub(path[n], path[n - 1])), c * 1.05, [run, 0, 0.3]); for (let j = 0; j < S; j++) H.tri(tip, from + n * S + j, from + n * S + (j + 1) % S)
}

export interface HairPlan { kind: string; c: V3; /** What long hair lies on beside the head. */ over: Blob[]; /** How long, 1 is the usual, and how full. */ long: number; full: number; seed: string; /** What he wears on it. */ hat?: { press(p: V3): V3; c: V3; up: V3; open: boolean; close: boolean } }
/** What combs: gives the next step of a lock from where it is, how far along it is (0 to 1) and which way it faces the head. */
type Comb = (p: V3, t: number, out: V3) => V3

/** Hair that is cut so short that it is a colour of the skin: down to a line from the forehead over the ears to the nape. */
export const shaven = (h: Head, c: V3, much: number): Dab => ({ at: h.at(0, 0.17, -0.045), r: [0.095 * h.K * h.s.wide, 0.125 * h.K * h.s.high, 0.125 * h.K * h.s.deep], c, much, soft: 0.13 })
/** Puts hair on a head. Gives what else is as hard as the head to whoever has to fit on it. */
export function hair(f: Figure, h: Head, o: HairPlan) {
  const { K } = h, H = new Heap(), rng = new Rng(`hair ${o.seed}`), F = f.field(o.kind === 'long' || o.kind === 'bob' ? [...h.blobs, ...o.over] : h.blobs), { all } = F, region = f.region('hair', o.c), C = h.at(0, 0.135, -0.004), full = o.full, look = { region, c: o.c, rough: 0.5, stuff: 6 }
  const deep = (p: V3) => F.at(p[0], p[1], p[2], all), G = new Float64Array(3), away = (p: V3): V3 => { F.slope(p[0], p[1], p[2], all, G, 0.004 * K); return unit([G[0], G[1], G[2]]) }
  /** Where a line from the middle of the skull to the outside comes out: a turns to his left from ahead, b is how high, both in degrees. */
  const scalp = (a: number, b: number): V3 => { const x = a * Math.PI / 180, y = b * Math.PI / 180, d: V3 = [Math.sin(x) * Math.cos(y), Math.sin(y), Math.cos(x) * Math.cos(y)]; return f.meet(h.blobs, add(C, d, 0.4 * K), [-d[0], -d[1], -d[2]]) ?? add(C, d, 0.09 * K) }
  /** Leads a lock over the head. lift: metres that it stays off the skin, at its root and at its end. */
  const comb = (root: V3, long: number, by: Comb, lift: [number, number] = [0.006, 0.01], steps = 9, wave = 0, turn = 0, hug = 0): [V3[], V3[]] => {
    const path: V3[] = [], outs: V3[] = [], step = long * K / steps; let p = root, o2 = away(root), d: V3 = [0, 0, 0]
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, up = (lift[0] + (lift[1] - lift[0]) * t) * K; for (let j = 0; j < 3; j++) { const v = deep(p); if (v >= up && i) break; const g = away(p); p = add(p, g, up - v) }
      const near = Math.max(0, 1 - Math.max(0, deep(p) - up) / (0.04 * K)); o2 = unit(add(o2, away(p), 0.2 + near)); const q = wave ? add(p, unit(cross(size(d) ? d : [0, 1, 0], o2)), Math.sin(t * 9 + turn) * wave * K * t) : p; path.push(q); outs.push(o2)
      let w = by(p, t, o2); w = unit(add(w, o2, -dot(w, o2) * near)); if (hug) { const gap = Math.max(0, deep(p) - up) / (0.012 * K), l = Math.hypot(o2[0], o2[2]) || 1; w = add(w, [-o2[0] / l, -0.4, -o2[2] / l], Math.min(1.3, gap) * hug) } d = unit(add(unit(w), d, 0.5)); p = add(p, d, step)
    } return [path, outs]
  }
  const one = (p: V3[], q: V3[], wide: number, thick: number, c: number, blunt?: number, root?: number) => lock(H, o.hat ? p.map((x) => o.hat!.press(x)) : p, q, wide, thick, c, blunt, root), put = (a: number, b: number, long: number, by: Comb, wide: number, thick: number, m: { lift?: [number, number]; blunt?: number; wave?: number; steps?: number; root?: number; hug?: number } = {}) => { const [p, q] = comb(scalp(a, b), long, by, m.lift, m.steps, m.wave, rng.range(0, 6), m.hug); one(p, q, wide * K, thick * K * full, rng.range(0.84, 1.1), m.blunt, m.root) }
  /** Under a hat there is no hair on top. */ const lid = (): Blob[] => o.hat && !o.hat.open ? [{ form: 'box', at: add(o.hat.c, o.hat.up, 0.126 * K), r: [0.2 * K, 0.12 * K, 0.2 * K], round: 0.01 * K, rot: [Math.atan2(o.hat.up[2], o.hat.up[1]), 0, 0], k: 0.004 * K, bone: HEAD, carve: true }] : []
  /** The cap: hair that lies close, down to a line from the forehead to the nape. thick: metres; front and nape: heights of that line; */
  const cap = (thick: number, front = 0.186, nape = 0.045, puff = 0) => {
    const a = h.at(0, front, 0.09), b = h.at(0, nape, -0.09), mid = h.at(0, 0.143 + puff * 0.4, -0.008 - puff * 0.3), n = unit([0, a[2] - b[2], -(a[1] - b[1])]), tilt = Math.atan2(n[2], n[1]), s = h.s, r: V3 = [(0.0775 * s.wide + thick) * K, (0.0935 * s.high + thick + puff) * K, (0.0985 * s.deep + thick + puff * 0.6) * K]
    // The plane is seen in the frame of the ball, which is turned until it lies level there.
    const cut = (a[1] - mid[1]) * Math.cos(tilt) + (a[2] - mid[2]) * Math.sin(tilt); f.layer({ ...look, blobs: [{ ...ball(HEAD, mid, r, 0.02 * K), rot: [tilt, 0, 0], cut: [cut, 0.012 * K] }, ...lid()], h: 0.011 * h.K / (f.n.tall / 1.78), even: true, covers: true, deep: [0.3, 0.2, 0.2], c: shade(o.c, 0.78) })
  }
  const down: V3 = [0, -1, 0], jitter = (r: number): V3 => [rng.range(-r, r), rng.range(-r, r), rng.range(-r, r)], L = o.long

  /** Locks round the head in rows: from how high, how many, how long; skip leaves some out. */
  const rows = (list: [high: number, many: number, long: number][], by: (a: number) => Comb, wide: number, thick: number, m: Parameters<typeof put>[6] = {}, skip: (a: number, b: number) => boolean = () => false) => list.forEach(([b, n, long], r) => { for (let i = 0; i < n; i++) { const a = -180 + (i + (r % 2) * 0.5) * 360 / n + rng.range(-5, 5); if (!skip(Math.abs(a), b)) put(a, b + rng.range(-3, 3), long * rng.range(0.88, 1.12), by(a), wide, thick, m) } })
  const crown = h.at(0.008, 0.235, -0.03), away2: Comb = (p, _t, u) => { const d = sub(p, crown), o1 = unit([d[0], 0, d[2]]), k = 0.25 + Math.max(0, u[1]); return add([o1[0] * k, 0, o1[2] * k], down, 0.7) }
  if (o.hat?.close) { // cloth all round: only what comes out over the forehead
    for (let i = 0; i < 8; i++) { const u = i / 7 * 2 - 1; put(u * 34 + 6, 43 - 4 * u * u, 0.05 * L, (_p, t) => [0.9, 0.3 - 1.2 * t, 0.3], 0.017, 0.007, { lift: [0.002, 0.004], blunt: 0.1 }) }
  } else if (o.kind === 'short' || o.kind === 'swept') { // over the skull from the crown; the fringe goes aside, or up and back
    cap(0.0075); const swept = o.kind === 'swept', side = rng.next() < 0.5 ? 1 : -1
    rows([[-8, 17, 0.055 * L], [12, 17, 0.07 * L], [32, 15, 0.08 * L], [52, 12, 0.085 * L], [70, 8, 0.085 * L]], () => (p, t, u) => add(away2(p, t, u), swept ? [0, 0.1, -0.7] : [side * 0.55, 0, 0.1], 1), 0.0185, 0.0092, { lift: [0.0045, 0.0105], blunt: 0.12 }, (a, b) => a < 74 && b < 40 || a < 105 && b < 0)
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const u = i / 8 * 2 - 1; put(u * 58 + r * 6, 41 + r * 13 - 5 * u * u, rng.range(0.085, 0.105) * L, swept ? (_p, t) => [u * 0.5, 1.25 - 1.7 * t, 0.25 - 1.5 * t] : (_p, t) => [side * 1, 0.55 - 1.5 * t, 0.42 - 0.35 * t], 0.0195, 0.0125, { lift: [0.005, swept ? 0.024 : 0.015], blunt: 0.1 }) }
  } else if (o.kind === 'bun') { // drawn to a knot on top of the back of the head
    cap(0.008); const knot = h.at(0, 0.215, -0.092), by: Comb = (p) => sub(knot, p)
    for (let i = 0; i < 30; i++) { const a = -180 + i * 360 / 30, ahead = Math.abs(a) < 80; const [p, q] = comb(scalp(a, ahead ? 31 + 4 * Math.cos(a * 0.05) : Math.abs(a) < 118 ? 4 : -39), 0.2, by, [0.006, 0.0085], 10); let n = p.findIndex((x) => size(sub(x, knot)) < 0.032 * K); if (n < 4) n = p.length; one(p.slice(0, n), q.slice(0, n), 0.0165 * K, 0.0082 * K, rng.range(0.86, 1.08), 0.5) }
    const r = 0.038 * full; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, p: V3[] = [], q: V3[] = []; for (let j = 0; j <= 9; j++) { const t = j / 9, b = a + t * 2.4, e = Math.cos(t * 2.9 - 0.2), s = Math.sqrt(Math.max(0, 1 - e * e)), d: V3 = [Math.cos(b) * s, e, Math.sin(b) * s]; p.push(add(knot, [d[0], d[1] * 0.86 + 0.25, d[2]], r * K)); q.push(d) } one(p, q, 0.0175 * K, 0.0125 * K, rng.range(0.86, 1.1), 0.35, 0.3) }
  } else if (o.kind === 'bob' || o.kind === 'long') {
    const long = o.kind === 'long', part = 0.016 * (rng.next() < 0.5 ? 1 : -1), seam = (z: number) => h.at(part, 0.26, z); cap(0.0095, 0.186, long ? 0.03 : 0.055)
    const by = (a: number): Comb => { const side = Math.sin(a * Math.PI / 180) >= 0 ? 1 : -1; return (p, t, u) => { const c = seam(Math.max(-0.06, Math.min(0.07, (p[2] - h.J[2]) / K))), d = unit([side * Math.max(0.02 * K, side * (p[0] - c[0])), 0, (p[2] - c[2]) * 0.75 - 0.03 * K]), k = Math.max(0, u[1]) * 1.6; return add(add([d[0] * k, 0, d[2] * k], down, 1), !long && t > 0.72 ? [(C[0] - p[0]) / K * 12, 0, (C[2] - p[2]) / K * 8] : [0, 0, 0], 1) } }
    const len = long ? 0.5 * L : 0.215 * L; rows([[14, 19, len * 0.72], [34, 18, len * 0.84], [54, 15, len * 0.95], [74, 11, len]], by, 0.0215, 0.0105, { lift: [0.007, long ? 0.013 : 0.019], blunt: long ? 0.2 : 0.55, steps: long ? 15 : 11, wave: long ? 0.0035 : 0.001, hug: 0.8 }, (a, b) => a < 52 && b < 60 || a < 82 && b < 25)
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) put(part * 500 + s * (4 + i * 11), 63 - i * 4.5, (0.15 + 0.022 * i) * (long ? 1.35 : 1), (_p, t) => [s * (1.1 - 1.15 * t), 0.1 - 2.1 * t, 0.42 - t * 0.9], 0.0205, 0.0105, { lift: [0.007, 0.0135], steps: 11, blunt: 0.12, hug: 0.6 })
    if (long) swing(f, h, H, h.at(0, 0.035, 0)[1], 0.5)
  } else if (o.kind === 'ponytail' || o.kind === 'braids') {
    cap(0.008); const two = o.kind === 'braids', knots = two ? [h.at(0.074, 0.05, -0.045), h.at(-0.074, 0.05, -0.045)] : [h.at(0, 0.185, -0.105)]
    for (let i = 0; i < 32; i++) { const a = -180 + i * 360 / 32, ahead = Math.abs(a) < 80, x = Math.sin(a * Math.PI / 180), knot = two ? knots[x >= 0 ? 0 : 1] : knots[0], root = two && Math.abs(a) > 100 ? 40 : ahead ? 33 + 4 * Math.cos(a * 0.05) : Math.abs(a) < 118 ? 4 : -38, over = h.at(x >= 0 ? 0.082 : -0.082, 0.14, -0.02), aside: Comb = (z, t) => two && t < 0.5 && Math.abs(a) < 100 ? sub(over, z) : sub(knot, z); const [p, q] = comb(scalp(a, root), 0.24, aside, [0.006, 0.0085], 11); let n = p.findIndex((z) => size(sub(z, knot)) < 0.018 * K); if (n < 4) n = p.length; one(p.slice(0, n), q.slice(0, n), 0.0165 * K, 0.0082 * K, rng.range(0.86, 1.08), 0.45) }
    if (two) for (let i = 0; i < 9; i++) for (const s of [1, -1]) { const [p, q] = comb(scalp(s * (i > 2 ? 177 : 3), i > 2 ? 85 - (i - 3) * 17 : 45 + i * 18), 0.24, (z, t) => t < 0.45 ? sub(h.at(s * 0.084, 0.145, -0.02), z) : sub(knots[s > 0 ? 0 : 1], z), [0.006, 0.0085], 11); let n = p.findIndex((z) => size(sub(z, knots[s > 0 ? 0 : 1])) < 0.018 * K); if (n < 3) n = p.length; one(p.slice(0, n), q.slice(0, n), 0.0165 * K, 0.0082 * K, rng.range(0.86, 1.08), 0.45) }
    // Where such a path would go into him, as beside the neck of a giant, it lies on his chest instead, or on his back; it is as long as before.
    const B = f.field(o.over), lies = (path: V3[], r: number): V3[] => {
      const z = two ? 1 : -1, far = f.n.tall, step = path.reduce((n, p, i) => i ? n + size(sub(p, path[i - 1])) : 0, 0) / (path.length - 1), out = (p: V3): V3 => { if (B.at(p[0], p[1], p[2], B.all) > r) return p; const m = f.meet(o.over, [p[0], p[1], z * far], [0, 0, -z], 2 * far); return m ? [m[0], m[1], m[2] + z * r * 1.1] : p }, q = path.map((p, i) => i ? out(p) : p); if (q.every((p, i) => p === path[i])) return path
      const to = [path[0]]; let i = 1, at = path[0]; while (to.length < path.length) { let left = step; while (i < q.length && size(sub(q[i], at)) < left) { left -= size(sub(q[i], at)); at = q[i++] } at = i < q.length ? add(at, unit(sub(q[i], at)), left) : add(at, [0, -1, 0], left); to.push(out(at)) } return to
    }
    knots.forEach((knot, i) => { const s = i ? -1 : 1, end = 0.3 * L, r = (two ? 0.0165 : 0.027) * K * full, path = lies(Array.from({ length: 6 }, (_, j): V3 => { const t = j / 5; return two ? add(knot, [s * (0.028 * Math.sin(t * 2.6) + 0.004), -end * t, -0.004 + 0.02 * t], K) : add(knot, [0.006 * Math.sin(t * 5), -end * (t * t * 0.75 + t * 0.25) + 0.022 * Math.sin(t * Math.PI), -0.062 * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2)], K) }), r), S = strand(f, 'hair', 'head', path, 1.15), T = new Heap()
      if (two) for (let q = 0; q < 3; q++) hang(T, S, (t) => [r * 0.72 * (1 - 0.3 * t), r * 0.6 * (1 - 0.3 * t)], [s, 0, 0.2], 34, (t) => 0.9 + 0.12 * Math.sin(q * 2 + t * 3), 7, (t) => { const a = t * 17 + q * 2.094; return [Math.cos(a) * r * 0.62, Math.sin(a * 2) * r * 0.42] })
      else for (let q = 0; q < 6; q++) hang(T, S, (t) => { const w = r * (0.52 + 0.55 * Math.sin(Math.min(1, t * 1.6 + 0.12) * Math.PI * 0.62)) * (1 - 0.86 * Math.pow(t, 3)); return [w * 0.62, w * 0.5] }, [0, 0, -1], 18, (t) => (0.86 + 0.05 * q) * (0.94 + 0.16 * t), 7, (t) => { const a = q * 1.047 + t * 1.3, e = r * 0.62 * Math.min(1, 0.35 + t * 2) * (1 - 0.55 * t * t); return q ? [Math.cos(a) * e, Math.sin(a) * e * 0.8] : [0, 0] })
      f.patch({ ...look, ...T.arrays }); const B = new Heap(), d = unit(sub(path[1], path[0])); band(B, Array.from({ length: 14 }, (_, j) => { const a = j / 14 * Math.PI * 2, x = unit(cross(d, [0.3, 0.2, 1])), y = cross(d, x), w: V3 = add([x[0] * Math.cos(a), x[1] * Math.cos(a), x[2] * Math.cos(a)], y, Math.sin(a)); return { p: add(add(path[0], d, 0.008 * K), w, r * 0.95), out: w } }), 0.012 * K, 0.005 * K, { closed: true, round: 1 }); f.patch({ region: f.region('trim', TIE), c: TIE, rough: 0.7, stuff: 0, ...B.arrays, bone: f.bone('head') }) })
  } else if (o.kind === 'spiky' || o.kind === 'mohawk') {
    const comb1 = o.kind === 'mohawk'; if (!comb1) cap(0.008); if (comb1) for (let i = 0; i < 15; i++) for (const e of [-1, 0, 1]) put(e * 5 + (i > 8 ? 180 : 0), i > 8 ? 85 - (i - 9) * 17 : 42 + i * 6, rng.range(0.07, 0.09) * L * (1 - 0.25 * Math.abs(i - 7) / 7), (_p, _t, u) => add(add(u, [e * 0.12, 0.4, -0.3], 1), jitter(0.12)), 0.0165, 0.013, { lift: [0.002, 0.06], steps: 6, root: 0.9 })
    else rows([[-4, 14, 0.055 * L], [16, 14, 0.066 * L], [36, 13, 0.075 * L], [56, 11, 0.082 * L], [76, 7, 0.082 * L]], () => (_p, _t, u) => add(add(u, [0, 0.62, 0.05], 0.95), jitter(0.3)), 0.0185, 0.0135, { lift: [0.003, 0.05], steps: 6, root: 0.92 }, (a, b) => a < 68 && b < 30 || a < 100 && b < 5)
  } else if (o.kind === 'curly') {
    cap(0.012)
    for (let r = 0; r < 6; r++) for (let i = 0; i < 15 - r; i++) { const a = -180 + (i + r * 0.5) * 360 / (15 - r), b = -14 + r * 18; if (Math.abs(a) < 62 && b < 34 || Math.abs(a) < 100 && b < 6) continue; const s0 = scalp(a, b), s = add(s0, away(s0), 0.012 * K * full), u = away(s), x = unit(cross(u, [0.2, 1, 0.1])), y = cross(u, x), p: V3[] = [], q: V3[] = [], w = rng.range(0.0145, 0.02) * L, k = rng.range(0, 6); for (let j = 0; j <= 9; j++) { const t = j / 9, e = k + t * 7.5, v = w * (1 - 0.55 * t); p.push(add(add(add(s, x, Math.cos(e) * v * K), y, Math.sin(e) * v * K), u, (0.004 + 0.02 * t) * K * full)); q.push(u) } one(p, q, 0.0096 * K, 0.0096 * K, rng.range(0.82, 1.12), 0.4, 0.8) }
  } else if (o.kind === 'rim') rows([[8, 22, 0.05 * L], [-10, 22, 0.05 * L], [-28, 20, 0.045 * L], [-42, 16, 0.04 * L]], () => (_p, _t, u) => add(add(down, [0, 0, -0.55], 1), u, 0.3), 0.018, 0.0115, { lift: [0.004, 0.013], steps: 6 }, (a) => a < 72)
  else if (o.kind === 'afro') { const r = 0.126 * K * full * (0.6 + 0.4 * L); f.layer({ ...look, blobs: [ball(HEAD, h.at(0, 0.165, -0.022), [r * 1.03, r * 0.98, r], 0.02 * K), { ...ball(HEAD, h.at(0, 0.082, 0.078), [0.073 * K, 0.1 * K, 0.07 * K], 0.02 * K), carve: true }, ...lid()], h: 0.012 * K / (f.n.tall / 1.78), even: true, covers: true, deep: [0.35, 0.25, 0.25], rocky: 0.0065 * K, stuff: 7, rough: 1 }) }
  if (H.n) f.patch({ ...look, ...H.arrays, bone: f.bone('head') })
}
const TIE: V3 = [0.4, 0.06, 0.07]
/** Lets all of some hair that hangs lower than a height swing: on bones in rows behind and beside the neck. */
function swing(f: Figure, h: Head, H: Heap, y0: number, stiff: number) {
  let y1 = y0; for (let i = 1; i < H.pos.length; i += 3) y1 = Math.min(y1, H.pos[i]); const { K } = h, cols = 6, rows = 3, on = f.bone('head'), z = h.at(0, 0, -0.01)[2], wide = 2.3, at = (u: number, t: number): V3 => { const a = Math.PI + (u * 2 - 1) * wide; return [Math.sin(a) * 0.1 * K, y0 + (y1 - y0) * t, z + Math.cos(a) * 0.1 * K] }; if (y0 - y1 < 0.05 * K) return
  const pins = pinned(f, 'hair', 'head', cols, rows, false, at, stiff).bones
  for (let v = 0; v < H.n; v++) { const x = H.pos[v * 3], y = H.pos[v * 3 + 1], q = H.pos[v * 3 + 2], a = Math.atan2(-x, -(q - z)) /* 0 behind him */, u = Math.min(1, Math.max(0, 0.5 + -a / wide / 2)) * (cols - 1), i = Math.min(cols - 2, Math.floor(u)), w = u - i, t = Math.max(0, (y0 - y) / (y0 - y1)) * rows, r = Math.min(rows - 1, Math.floor(t)), e = t - r, pin = (c: number, j: number) => j ? pins[(j - 1) * cols + c] : on; H.bones.push(pin(i, r), pin(i + 1, r), pin(i, r + 1), pin(i + 1, r + 1)); H.shares.push((1 - w) * (1 - e), w * (1 - e), (1 - w) * e, w * e) }
}
