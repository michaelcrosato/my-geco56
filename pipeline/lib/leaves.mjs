// Trees and plants: one picture with all leaf shapes, colours painted into the vertices, normals that make a crown look soft and round.
import sharp from 'sharp'
import * as M from './mesh.mjs'
import { hex } from './flat.mjs'

/** A small steady random source. */
export function rng(seed) { let a = [...String(seed)].reduce((s, c) => (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0, 1779033703); return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const WHITE = hex('#f4f8fc'), mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t)
/** A colour from a list of colours, dark first. */
export const ramp = (list, t) => { t = Math.max(0, Math.min(1, t)) * (list.length - 1); const i = Math.min(list.length - 2, Math.floor(t)); return mix(list[i], list[i + 1], t - i) }

/** Cells of the leaf picture: 4 across, 2 down. Shapes are white, so that the colour comes from the vertices. */
export const CELL = 512, COLS = 4, ROWS = 2
export async function leafPicture(cells) {
  const W = CELL * COLS, H = CELL * ROWS, out = Buffer.alloc(W * H * 4); for (let i = 0; i < out.length; i += 4) out[i] = out[i + 1] = out[i + 2] = 255
  for (const [n, c] of cells.entries()) {
    if (!c) continue; const { data } = await sharp(c.file).ensureAlpha().resize(CELL, CELL, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }), light = new Float32Array(CELL * CELL), A = (i) => data[i * 4 + 3]
    if (c.painted) { let top = 0; for (let i = 0; i < light.length; i++) if (A(i) > 128) { light[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255; top = Math.max(top, light[i]) } for (let i = 0; i < light.length; i++) light[i] = A(i) > 40 ? Math.min(1, 0.3 + 0.72 * light[i] / (top * 0.92)) : 0.8 } else { // a flat shape: every leaf gets its own brightness and is darker towards its rim
      const id = new Int32Array(CELL * CELL).fill(-1), tone = [], r = rng('leaf' + n)
      for (let s = 0; s < id.length; s++) if (id[s] < 0 && A(s) > 128) { const stack = [s]; id[s] = tone.length; while (stack.length) { const p = stack.pop(), x = p % CELL; for (const q of [x > 0 ? p - 1 : -1, x < CELL - 1 ? p + 1 : -1, p - CELL, p + CELL]) if (q >= 0 && q < id.length && id[q] < 0 && A(q) > 128) { id[q] = tone.length; stack.push(q) } } tone.push(0.8 + 0.2 * r()) }
      const depth = new Float32Array(CELL * CELL); for (let k = 0; k < 2; k++) for (let i = 0; i < depth.length; i++) { const p = k ? depth.length - 1 - i : i, x = p % CELL, y = (p / CELL) | 0; if (id[p] < 0) continue; const near = k ? [x < CELL - 1 ? depth[p + 1] : 0, y < CELL - 1 ? depth[p + CELL] : 0] : [x > 0 ? depth[p - 1] : 0, y > 0 ? depth[p - CELL] : 0]; depth[p] = k ? Math.min(depth[p], near[0] + 1, near[1] + 1) : Math.min(near[0], near[1]) + 1 }
      for (let i = 0; i < light.length; i++) light[i] = id[i] < 0 ? 0.85 : tone[id[i]] * (0.84 + 0.16 * Math.min(1, depth[i] / (c.rim ?? 16)))
    }
    const x0 = (n % COLS) * CELL, y0 = Math.floor(n / COLS) * CELL
    for (let i = 0; i < light.length; i++) { const o = ((y0 + ((i / CELL) | 0)) * W + x0 + i % CELL) * 4, v = light[i] * 255; out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = A(i) }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()
}
/** Moves texture coordinates of a whole-picture leaf into its cell. */
export const toCell = (n) => (u, v) => { const f = (x) => Math.min(0.998, Math.max(0.002, x)); return [(f(u) + n % COLS) / COLS, (f(v) + Math.floor(n / COLS)) / ROWS] }

/** Middles of the round masses that a crown is made of. */
function masses(points, k, seed) {
  const r = rng(seed); let c = [points[Math.floor(r() * points.length)]]
  while (c.length < k) { let best = null, far = -1; for (const p of points) { const d = Math.min(...c.map((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)); if (d > far) { far = d; best = p } } c.push(best) }
  for (let it = 0; it < 8; it++) { const s = c.map(() => [0, 0, 0, 0]); for (const p of points) { const i = nearest(c, p); for (let a = 0; a < 3; a++) s[i][a] += p[a]; s[i][3]++ } c = c.map((q, i) => s[i][3] ? s[i].slice(0, 3).map((x) => x / s[i][3]) : q) }
  return c
}
const nearest = (c, p) => { let b = 0, d = Infinity; for (let i = 0; i < c.length; i++) { const e = (p[0] - c[i][0]) ** 2 + (p[1] - c[i][1]) ** 2 + (p[2] - c[i][2]) ** 2; if (e < d) { d = e; b = i } } return b }

/**
 * Paints a crown. colors: from the shaded inside to the sunlit top. round: how much every mass is shaded as a ball of its own.
 * Leaves turn their normals outwards, so the crown is lit like a soft ball and not like loose cards.
 */
export function crown(g, { colors, blobs = 5, round = 0.65, keepNormals = 0.15, seed = 'x', vary = 0.1, snow = 0, lift = 0.25 }) {
  const p = M.pieces(g, 1e-6), pal = colors.map((c) => typeof c === 'string' ? hex(c) : c), b = M.bounds([g]), mid = [b.mid[0], b.lo[1] + b.size[1] * 0.42, b.mid[2]], cards = Array.from({ length: p.n }, () => [0, 0, 0, 0]), of = new Int32Array(M.count(g)).fill(-1)
  for (let t = 0; t < p.of.length; t++) for (let k = 0; k < 3; k++) { const v = g.idx[t * 3 + k]; if (of[v] < 0) { of[v] = p.of[t]; const c = cards[p.of[t]]; for (let a = 0; a < 3; a++) c[a] += g.pos[v * 3 + a]; c[3]++ } }
  const at = cards.map((c) => c.slice(0, 3).map((x) => x / Math.max(1, c[3]))), C = masses(at, Math.min(blobs, at.length), seed), R = C.map((c, i) => { let r = 0, n = 0; for (const q of at) if (nearest(C, q) === i) { r += Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); n++ } return Math.max(0.1, r / Math.max(1, n) * 1.35) }), rand = rng(seed + 'c'), tone = at.map(() => rand())
  const flat = Float32Array.from({ length: M.count(g) }, (_, v) => Math.abs(g.nor[v * 3 + 1])) // how much each leaf looks up, before the normals change
  g.col = new Float32Array(g.pos.length); const r0 = Math.max(...b.size) / 2
  for (let v = 0; v < M.count(g); v++) {
    const q = [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], i = nearest(C, at[of[v] < 0 ? 0 : of[v]]), d1 = q.map((x, a) => x - C[i][a]), d0 = q.map((x, a) => x - mid[a]), l1 = Math.hypot(...d1) || 1, l0 = Math.hypot(...d0) || 1
    const n = [0, 1, 2].map((a) => round * d1[a] / l1 + (1 - round) * d0[a] / l0 + keepNormals * g.nor[v * 3 + a]); n[1] += lift; const l = Math.hypot(...n) || 1; for (let a = 0; a < 3; a++) g.nor[v * 3 + a] = n[a] / l
    const high = (q[1] - b.lo[1]) / b.size[1], out = Math.min(1, l1 / R[i]), far = Math.min(1, l0 / r0), up = 0.5 + 0.5 * d1[1] / l1, e = 0.12 + 0.34 * high + 0.3 * up * out + 0.2 * far + 0.12 * out + (tone[of[v] < 0 ? 0 : of[v]] - 0.5) * vary * 2
    let c = ramp(pal, e); if (snow) c = mix(c, WHITE, Math.max(0, Math.min(0.92, (flat[v] - 0.5) * 2.6 * snow * (0.55 + 0.7 * tone[of[v]]) * (0.65 + 0.35 * high)))); g.col.set(c, v * 3)
  }
  return g
}
/** Fewer, larger leaves: keeps a share of the cards, spread evenly, each grown so that the crown stays full. New vertices are added; the index list is returned. */
export function fewer(g, share, grow, seed) {
  const p = M.pieces(g, 1e-6), list = Array.from({ length: p.n }, () => []); for (let t = 0; t < p.of.length; t++) list[p.of[t]].push(t)
  const mids = list.map((ts) => { const c = [0, 0, 0]; for (const t of ts) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) c[a] += g.pos[g.idx[t * 3 + k] * 3 + a] / (ts.length * 3); return c }), order = mids.map((_, i) => i), s = Math.max(...M.bounds([g]).size) / 6, key = (m) => Math.floor(m[1] / s) * 1e6 + Math.floor(m[0] / s) * 1e3 + Math.floor(m[2] / s)
  const r = rng(seed); order.sort((a, b) => key(mids[a]) - key(mids[b]) || a - b); const keep = []; let acc = r(); for (const i of order) { acc += share; if (acc >= 1) { acc -= 1; keep.push(i) } }
  const pos = [], nor = [], uv = [], col = [], sway = [], idx = []; let base = M.count(g); const map = new Map()
  for (const i of keep) for (const t of list[i]) for (let k = 0; k < 3; k++) { const v = g.idx[t * 3 + k]; let n = map.get(v); if (n === undefined) { map.set(v, n = base++); for (let a = 0; a < 3; a++) { pos.push(mids[i][a] + (g.pos[v * 3 + a] - mids[i][a]) * grow); nor.push(g.nor[v * 3 + a]) } uv.push(g.uv[v * 2], g.uv[v * 2 + 1]); if (g.col) col.push(g.col[v * 3], g.col[v * 3 + 1], g.col[v * 3 + 2]); if (g.sway) sway.push(g.sway[v]) } idx.push(n) }
  const join = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o }
  g.pos = join(g.pos, pos); g.nor = join(g.nor, nor); g.uv = join(g.uv, uv); if (g.col) g.col = join(g.col, col); if (g.sway) g.sway = join(g.sway, sway)
  return Uint32Array.from(idx)
}
