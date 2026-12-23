// The realistic trees: trunks and boughs grown from numbers and wrapped in scanned bark, crowns of folded cards whose pictures are laid together
// from scanned leaves and sprigs (lib/boughs.mjs). Fetch the scans with fetch-woods.mjs. The flat picture for afar is taken by the engine itself.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { Bough, sheet, sprites } from '../lib/boughs.mjs'
import { rng } from '../lib/leaves.mjs'
import { Textures } from '../lib/textures.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..'), SRC = path.join(ROOT, '.cache/src/woods'), PAINT = path.join(ROOT, '.cache/models/woods')
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mul = (a, k) => a.map((x) => x * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a) => Math.hypot(...a), unit = (a) => mul(a, 1 / (len(a) || 1)), mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((x, k) => mix(x, b[k], t)), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }, UP = [0, 1, 0]

// ---- pictures ----
const grid = (cols, rows, turn, pad = 0.01) => Array.from({ length: cols * rows }, (_, i) => [(i % cols) / cols + pad, Math.floor(i / cols) / rows + pad, 1 / cols - 2 * pad, 1 / rows - 2 * pad, turn])
const S = 1024, WOOD = [0.055, 0.04, 0.028]
/** A bough with side twigs, leaves along and at the ends of all of them. */
function leafy(b, L, { long, side = 6, spread = 48, every, droop = 0, stem = 0.006, wood = WOOD, tones = [0.8, 1.15], pitch = 28, roll = 34, tint }) {
  const m = b.m, twigs = [], main = [[m / 2, 0, 0]]; let x = m / 2, y = 0, a = b.rand(-5, 5); const n = 9, step = (m * 0.8 - long * 0.5) / n
  for (let i = 0; i < n; i++) { a += b.rand(-9, 9) - a * 0.12; x += Math.sin(a * Math.PI / 180) * step; y += Math.cos(a * Math.PI / 180) * step; main.push([x, y, 0.02 * Math.sin(i)]) }
  twigs.push({ pts: main, r: stem }); for (let i = 0; i < side; i++) {
    const t = 0.12 + 0.8 * (i + b.rand(0.1, 0.9)) / side, k = Math.min(n - 1, Math.floor(t * n)), p = main[k], s = i % 2 ? 1 : -1, l = m * mix(0.56, 0.22, t) * b.rand(0.85, 1.15); let q = s * (spread + b.rand(-12, 12)), px = p[0], py = p[1], z = b.rand(-0.05, 0.05); const pts = [[px, py, p[2]]]
    for (let j = 0; j < 5; j++) { q += b.rand(-10, 10) - s * 4; px += Math.sin(q * Math.PI / 180) * l / 5; py += Math.cos(q * Math.PI / 180) * l / 5; pts.push([px, py, p[2] + z * (j + 1) / 5 - droop * j * 0.01]) } twigs.push({ pts, r: stem * 0.6 })
  }
  for (const t of twigs) { b.stalk(t.pts, t.r, t.r * 0.35, wood); let run = 0, alt = b.r() < 0.5 ? 1 : -1, next = every
    for (let i = 1; i < t.pts.length; i++) { const [ax, ay, az] = t.pts[i - 1], [bx, by, bz] = t.pts[i], l = Math.hypot(bx - ax, by - ay), dir = Math.atan2(bx - ax, by - ay) * 180 / Math.PI; while (next < run + l) { const f = (next - run) / l; alt = -alt; put(ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f, dir + alt * b.rand(32, 68)); next += every * b.rand(0.6, 1.4) } run += l }
    const e = t.pts.at(-1), p = t.pts.at(-2), dir = Math.atan2(e[0] - p[0], e[1] - p[1]) * 180 / Math.PI; for (const o of [-52, 44, 0]) put(e[0], e[1], e[2] + 0.01, dir + o + b.rand(-9, 9)) }
  function put(x, y, z, dir) { const s = L[Math.floor(b.r() * L.length)]; b.leaf(s, x, y, z + b.rand(-0.02, 0.05), dir, long * b.rand(0.72, 1.12), { pitch: b.rand(-pitch, pitch * 0.7), roll: b.rand(-roll, roll), fold: b.rand(0.1, 0.4), tone: b.rand(...tones), tint: tint?.(b), curl: b.rand(-0.5, 0.5) }) }
  b.shade(0.045, 0.35)
}
/** A flat bough of a fir or spruce: sprigs left and right of a stem, shorter towards the tip. */
function needled(b, L, { wide = 0.46, n = 13, spread = 52, stem = 0.007, sag = 0, tones = [0.75, 1.15], thin = 0 }) {
  const m = b.m, top = m * 0.97, pts = Array.from({ length: 8 }, (_, i) => [m / 2 + Math.sin(i * 0.9 + b.rand(0, 1)) * 0.012 * m, top * 0.86 * i / 7, 0]); b.stalk(pts, stem, stem * 0.3, WOOD)
  const sprig = (x, y, z, dir, l) => b.leaf(L[Math.floor(b.r() * L.length)], x, y, z, dir, l, { pitch: b.rand(-14, 8) - sag, roll: b.rand(-28, 28), fold: -0.12, tone: b.rand(...tones), curl: b.rand(-0.5, 0.5) })
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { if (b.r() < thin) continue; const t = (i + b.rand(0, 0.7)) / n, k = Math.min(1, 0.4 + t * 3) * (1 - t * 0.72), l = m * wide * k * b.rand(0.8, 1.12); let dir = s * (spread + b.rand(-9, 9) - t * 12), x = m / 2, y = 0.03 * m + t * top * 0.8, z = b.rand(-0.02, 0.02); const parts = Math.max(2, Math.round(l / 0.085)), pts = [[x, y, z]]
    for (let q = 0; q < parts; q++) { dir -= s * b.rand(0, 5); x += Math.sin(dir * Math.PI / 180) * l * 0.8 / parts; y += Math.cos(dir * Math.PI / 180) * l * 0.8 / parts; pts.push([x, y, z]); if (q < parts - 1) for (const e of [-1, 1]) if (b.r() < 0.9) sprig(x, y, z + b.rand(-0.015, 0.02), dir + e * b.rand(34, 56), mix(0.17, 0.1, q / parts) * b.rand(0.8, 1.15)) } sprig(x, y, z + 0.02, dir, 0.18 * b.rand(0.85, 1.15)); b.stalk(pts, stem * 0.45, stem * 0.2, WOOD) }
  for (let q = 0; q < 8; q++) sprig(m / 2, top * (0.5 + q * 0.05), 0.02, (q % 2 ? 1 : -1) * b.rand(28, 50), 0.2)
  sprig(m / 2, top * 0.84, 0.03, b.rand(-5, 5), 0.24); b.shade(0.04, 0.4)
}
/** Tufts of long needles at the ends of a few twigs. */
function tufts(b, L, { n = 15, long }) {
  const m = b.m, ends = []; const grow = (x, y, z, dir, l, d) => { const pts = [[x, y, z]]; for (let i = 0; i < 4; i++) { dir += b.rand(-11, 11); x += Math.sin(dir * Math.PI / 180) * l / 4; y += Math.cos(dir * Math.PI / 180) * l / 4; pts.push([x, y, z + b.rand(-0.03, 0.03)]) } b.stalk(pts, 0.008 * (d + 1) / 3, 0.004, [0.12, 0.07, 0.04]); ends.push([...pts.at(-1), dir], [...pts[2], dir + b.rand(-40, 40)]); if (d) for (const s of [-1, 0, 1]) if (b.r() < 0.85) grow(x, y, z, dir + s * b.rand(34, 58) + b.rand(-7, 7), l * b.rand(0.55, 0.78), d - 1) }
  grow(m / 2, 0, 0, b.rand(-6, 6), m * 0.3, 2); void n
  for (const [x, y, z, dir] of ends) for (const o of [-52, 46, 0]) b.leaf(L[Math.floor(b.r() * L.length)], x, y, z + b.rand(-0.03, 0.06), dir + o + b.rand(-14, 14), long * b.rand(0.8, 1.15), { pitch: b.rand(-30, 20), roll: b.rand(-30, 30), fold: 0.1, tone: b.rand(0.75, 1.2) })
  b.shade(0.07, 0.5)
}
/** Twigs without leaves. */
function bare(b, tone) { const go = (x, y, dir, l, r, d) => { const pts = [[x, y, 0]]; for (let i = 0; i < 6; i++) { dir += b.rand(-15, 15); x += Math.sin(dir * Math.PI / 180) * l / 6; y += Math.cos(dir * Math.PI / 180) * l / 6; pts.push([x, y, b.rand(-0.02, 0.02)]) } b.stalk(pts, r, r * 0.45, tone); if (d) for (let i = 1; i < 7; i++) if (b.r() < 0.88) go(pts[i][0], pts[i][1], dir + (i % 2 ? 1 : -1) * b.rand(24, 58), l * b.rand(0.32, 0.6), r * 0.55, d - 1) }; go(b.m / 2, 0, b.rand(-5, 5), b.m * 0.62, 0.0075 * b.m, 3) }

const four = (id, metres, paint) => [0, 1, 2, 3].map((n) => { const b = new Bough(S, metres, id + n); paint(b, n); return b })
const PICTURES = {
  oak: async () => { const L = await sprites(`${SRC}/ambientcg-leafset016`, [[0.02, 0.02, 0.27, 0.48, 0], [0.31, 0.02, 0.29, 0.48, 0], [0.63, 0.02, 0.33, 0.48, 0], [0.01, 0.52, 0.32, 0.47, 0], [0.36, 0.52, 0.28, 0.47, 0], [0.67, 0.52, 0.28, 0.47, 0]], { tone: [0.36, 0.4, 0.3], sat: 0.8 }); return four('oak', 1.05, (b) => leafy(b, L, { long: 0.1, every: 0.044, side: 9 })) },
  oak_autumn: async () => { const L = await sprites(`${SRC}/ambientcg-leafset030`, grid(4, 4, 90), { tone: [0.8, 0.72, 0.6], sat: 0.95 }); return four('oak_autumn', 1.05, (b) => leafy(b, L, { long: 0.115, every: 0.05, side: 9, tint: (q) => [1, q.rand(0.85, 1.25), 1] })) },
  beech: async () => { const L = await sprites(`${SRC}/ambientcg-leafset024`, grid(3, 3, 0, 0.004), { tone: [0.62, 0.6, 0.5], sat: 0.85 }); return four('beech', 1.0, (b) => leafy(b, L, { long: 0.075, every: 0.036, side: 10, spread: 46, pitch: 18, roll: 22 })) },
  birch: async () => { const L = await sprites(`${SRC}/ambientcg-leafset024`, grid(3, 3, 0, 0.004), { tone: [0.78, 0.74, 0.5], sat: 0.9 }); return four('birch', 0.95, (b) => leafy(b, L, { long: 0.05, every: 0.03, side: 12, spread: 44, pitch: 40, roll: 45, stem: 0.0035, wood: [0.05, 0.028, 0.024] })) },
  birch_autumn: async () => { const L = await sprites(`${SRC}/ambientcg-leafset007`, [[0.01, 0.13, 0.49, 0.24, -90], [0.5, 0.13, 0.48, 0.24, -90], [0.01, 0.46, 0.48, 0.24, -90], [0.5, 0.46, 0.47, 0.24, -90], [0.05, 0.75, 0.46, 0.23, -90], [0.5, 0.75, 0.48, 0.23, -90]], { tone: [0.72, 0.74, 0.75], sat: 0.85 }); return four('birch_autumn', 0.95, (b) => leafy(b, L, { long: 0.052, every: 0.034, side: 12, spread: 44, pitch: 40, roll: 45, stem: 0.0035, wood: [0.05, 0.028, 0.024], tint: (q) => [1, q.rand(0.82, 1.08), 1] })) },
  maple_autumn: async () => { const L = await sprites(`${SRC}/ambientcg-leafset021`, [[0.01, 0.02, 0.2, 0.47, 0], [0.26, 0.02, 0.19, 0.47, 0], [0.5, 0.02, 0.2, 0.47, 0], [0.74, 0.02, 0.25, 0.47, 0], [0.01, 0.5, 0.2, 0.48, 0], [0.26, 0.5, 0.19, 0.48, 0], [0.74, 0.5, 0.25, 0.48, 0]], { tone: [0.95, 0.75, 0.5], sat: 0.95 }); return four('maple_autumn', 1.05, (b) => leafy(b, L, { long: 0.12, every: 0.052, side: 9, tint: (q) => { const r = q.r(); return [1, mix(0.36, 0.95, r), mix(0.5, 0.8, r)] } })) },
  fir: async () => { const L = await sprites(`${SRC}/ambientcg-leafset019`, [[0.05, 0.28, 0.87, 0.33, 90], [0.03, 0.62, 0.92, 0.33, 90]], { tone: [0.62, 0.62, 0.55], sat: 0.8 }); return four('fir', 1.6, (b, n) => needled(b, L, { n: 9, wide: [0.5, 0.44, 0.52, 0.46][n], thin: [0, 0.12, 0, 0.25][n] })) },
  fir_snow: async () => { const L = await sprites(`${SRC}/ambientcg-leafset019`, [[0.05, 0.28, 0.87, 0.33, 90], [0.03, 0.62, 0.92, 0.33, 90]], { tone: [0.5, 0.56, 0.6], sat: 0.7 }); return four('fir', 1.6, (b, n) => { needled(b, L, { n: 9, wide: [0.5, 0.44, 0.52, 0.46][n], thin: [0, 0.12, 0, 0.25][n] }); b.snow([0.5, 0.42, 0.54, 0.38][n], 'snow' + n) }) },
  pine: async () => { const L = await sprites(`${SRC}/polyhaven-pine_tree_01_twig`, [[0.02, 0.02, 0.23, 0.44, 0], [0.64, 0.33, 0.32, 0.2, -90]], { tone: [0.72, 1.25, 1.0], sat: 0.95 }); return four('pine', 0.95, (b) => tufts(b, L, { long: 0.17 })) },
  bare: async () => four('bare', 1.4, (b) => bare(b, [0.075, 0.062, 0.052])),
}
/** Paints a sheet once; the next run takes it from the cache. */
async function picture(id) { const at = path.join(PAINT, id); if (!fs.existsSync(at + '_n.png')) await sheet(await PICTURES[id](), at); return { map: at + '.png', normal: at + '_n.png' } }
/** Birch: smooth pale bark, with the dark bands and scars a birch has. */
async function birchBark() {
  const at = path.join(PAINT, 'bark_birch'); if (fs.existsSync(at + '.png')) return at + '.png'; const N = 1024, { data } = await sharp(`${SRC}/ambientcg-bark005/color.jpg`).resize(N, N).removeAlpha().raw().toBuffer({ resolveWithObject: true }), r = rng('birch'), dark = new Float32Array(N * N)
  const band = (x, y, w, h, k) => { for (let j = -h * 2; j <= h * 2; j++) for (let i = -w; i <= w; i++) { const e = 1 - Math.hypot(i / w, j / (h * (0.6 + 0.4 * Math.sin(i * 0.21 + x)))); if (e <= 0) continue; const q = ((y + j + N) % N) * N + ((x + i + N) % N); dark[q] = Math.max(dark[q], Math.min(1, e * 2.4) * k) } }
  for (let i = 0; i < 520; i++) band(Math.floor(r() * N), Math.floor(r() * N), 6 + Math.floor(r() ** 2 * 60), 1 + Math.floor(r() * 2.4), 0.35 + r() * 0.5); for (let i = 0; i < 16; i++) { const x = Math.floor(r() * N), y = Math.floor(r() * N), w = 40 + r() * 90; for (let k = 0; k < 14; k++) band(Math.floor(x + (r() - 0.5) * w), Math.floor(y + (r() - 0.5) * w * 0.5 + N) % N, 14 + Math.floor(r() * 34), 3 + Math.floor(r() * 9), 0.95) }
  for (let q = 0; q < N * N; q++) { const l = (data[q * 3] * 0.3 + data[q * 3 + 1] * 0.6 + data[q * 3 + 2] * 0.1) / 255, v = clamp(0.74 + (l - 0.62) * 1.0, 0.3, 0.93), d = dark[q], g = r() * 0.03; data[q * 3] = 255 * mix(v * 1.0, 0.13 + g, d); data[q * 3 + 1] = 255 * mix(v * 0.975, 0.115 + g, d); data[q * 3 + 2] = 255 * mix(v * 0.935, 0.1 + g, d) }
  fs.mkdirSync(PAINT, { recursive: true }); await sharp(data, { raw: { width: N, height: N, channels: 3 } }).png().toFile(at + '.png'); return at + '.png'
}

// ---- growing ----
const CELLS = { oak: 1.05, oak_autumn: 1.05, beech: 1, birch: 0.95, birch_autumn: 0.95, maple_autumn: 1.05, fir: 1.6, fir_snow: 1.6, pine: 0.95, bare: 1.4 }
class Tree {
  constructor(seed, o) { this.r = rng(seed); this.o = o; this.g = new Map(); this.cards = []; this.wood = [] }
  rand(a, b) { return a + (b - a) * this.r() }
  geo(mat, level) { const k = mat + level; let g = this.g.get(k); if (!g) this.g.set(k, g = { mat, level, pos: [], nor: [], uv: [], col: [], sway: [], idx: [] }); return g }
  vert(g, p, n, u, v, c, s) { g.pos.push(...p); g.nor.push(...n); g.uv.push(u, v); g.col.push(...c); g.sway.push(s); return g.pos.length / 3 - 1 }
  /** Remembers a branch; branches are drawn once per level when the crown is known. min: the last level that still shows it. */
  branch(pts, rad, sides, last, flare = 0) { this.wood.push({ pts, rad, sides, last, flare }); return pts }
  card(at, dir, side, size, cell, o = {}) { this.cards.push({ at, dir: unit(dir), side: unit(side), size, cell, luck: this.r(), ...o }) }
  /** A winding line. up: how much it turns towards the light, or down when negative. */
  line(p, d, l, n, { wob = 0.12, up = 0 } = {}) { const pts = [p]; d = unit(d); for (let i = 0; i < n; i++) { d = unit(add(add(d, [this.rand(-1, 1), this.rand(-1, 1), this.rand(-1, 1)], wob), UP, up / n)); p = add(p, d, l / n); pts.push(p) } return pts }
  /** Light that reaches a place in the crown, from the leaves around and above it. */
  light() {
    const C = 0.55, D = new Map(), key = (x, y, z) => Math.floor(x / C) * 73856093 ^ Math.floor(y / C) * 19349663 ^ Math.floor(z / C) * 83492791; for (const c of this.cards) if (!c.bare) for (const t of [0.35, 0.75]) { const p = add(c.at, c.dir, t * c.size); const k = key(...p); D.set(k, (D.get(k) ?? 0) + c.size * c.size * 0.5) }
    const dirs = Array.from({ length: 16 }, (_, i) => { const y = 1 - (i + 0.5) / 16 * 1.35, s = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; return [Math.cos(a) * s, y, Math.sin(a) * s] })
    return (p) => { let sum = 0, all = 0; for (const d of dirs) { let t = 0; for (let k = 1; k <= 7; k++) t += D.get(key(p[0] + d[0] * C * k, p[1] + d[1] * C * k, p[2] + d[2] * C * k)) ?? 0; const w = 0.6 + d[1] * 0.4; sum += w * Math.exp(-t * (this.o.thick ?? 0.36)); all += w } return sum / all }
  }
  build(leaf, bark, tile) {
    const { o } = this, light = this.light(), lit = this.cards.filter((c) => !c.bare), tall = Math.max(...this.wood.flatMap((w) => w.pts.map((p) => p[1])), ...this.cards.map((c) => c.at[1])); let lo = 1e9, hi = -1e9, R = 0.5; for (const c of lit) { lo = Math.min(lo, c.at[1]); hi = Math.max(hi, c.at[1]); R = Math.max(R, Math.hypot(c.at[0], c.at[2])) }
    const mid = [0, mix(lo, hi, o.heart ?? 0.35), 0], half = Math.max(1, (hi - lo) / 2), sway = (p, more = 0) => clamp(clamp(p[1] / tall) ** 1.6 * (o.give ?? 0.5) + more), shade = (k, floor) => { const v = mix(floor, 1, clamp(k * 1.25)); return [v * mix(0.9, 1, v), v, v * mix(0.86, 1, v)] }
    for (const level of [0, 1, 2]) {
      for (const w of this.wood) {
        if (level > w.last) continue; const sides = Math.max(3, Math.round(w.sides * [1, 0.6, 0.4][level])), keep = w.pts.map((_, i) => i).filter((i) => level === 0 || i === 0 || i === w.pts.length - 1 || i % (level + 1) === 0), g = this.geo(bark, level), start = g.pos.length / 3, round = Math.max(1, Math.round(w.rad[0] * 6.283 / tile)); let run = 0, ref = null
        keep.forEach((i, k) => {
          const p = w.pts[i], d = unit(sub(w.pts[Math.min(i + 1, w.pts.length - 1)], w.pts[Math.max(0, i - 1)])); if (k) run += len(sub(p, w.pts[keep[k - 1]])); const x = unit(cross(ref ?? (Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP), d)), y = cross(d, x); ref = y
          const a0 = this.o.thickBark ?? 1; void a0; const c = shade(light(p), 0.42), foot = w.flare ? 1 + w.flare * Math.max(0, 1 - run / (w.rad[0] * 4)) ** 2 : 1
          for (let s = 0; s <= sides; s++) { const a = s / sides * Math.PI * 2, n = unit(add(mul(x, Math.cos(a)), y, Math.sin(a))), lobes = foot > 1 ? 1 + (foot - 1) * (0.55 + 0.45 * Math.cos(a * 5 + 1.3)) : 1; this.vert(g, add(p, n, w.rad[i] * lobes), n, s / sides * round, run / tile, w.flare && run < 0.01 ? mul(c, 0.7) : c, sway(p)) }
        }); const W = sides + 1; for (let k = 0; k + 1 < keep.length; k++) for (let s = 0; s < sides; s++) { const a = start + k * W + s; g.idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W) }
      }
      const [share, grow] = (o.lod ?? [[1, 1], [0.32, 1.6], [0.12, 2.4]])[level], list = this.cards.filter((c) => c.luck < share && !(c.near && level > 0))
      for (const c of list) {
        const mat = c.bare ? 'bare' : leaf, g = this.geo(mat, level), L = c.size * grow, W = L * (c.wide ?? 1), f = unit(cross(c.side, c.dir)), n = level === 0 ? c.seg ?? 2 : 1, fold = level === 2 ? 0 : c.fold ?? 0.18, across = level === 2 ? [-1, 1] : [-1, 0, 1], u0 = (c.cell % 2) / 2, v0 = (c.cell >> 1) / 2, droop = c.droop ?? 0.1, row = []
        for (let i = 0; i <= n; i++) { const t = i / n, mid_ = add(add(c.at, c.dir, (t - (grow - 1) * 0.12) * L), UP, -droop * t * t * L); for (const s of across) {
          const p = add(add(mid_, c.side, s * W / 2), f, Math.abs(s) * -fold * W / 2), q = sub(p, mid), out = unit([q[0] / R, q[1] / half * 0.8 + 0.18, q[2] / R]), face = dot(f, out) < 0 ? mul(f, -1) : f, nn = unit(add(mul(out, 0.72), face, c.flat ?? 0.42)), k = light(add(p, out, 0.25)); row.push(this.vert(g, p, nn, u0 + 0.004 + (s + 1) / 2 * 0.492, v0 + 0.496 - t * 0.492, c.bare ? shade(k, 0.5) : shade(k, o.dark ?? 0.3), sway(p, 0.05 + t * 0.09))) } }
        const w = across.length; for (let i = 0; i < n; i++) for (let s = 0; s + 1 < w; s++) { const a = row[i * w + s], b = row[i * w + s + 1], d = row[(i + 1) * w + s], e = row[(i + 1) * w + s + 1]; g.idx.push(a, b, e, a, e, d) }
      }
    }
    return [...this.g.values()].filter((g) => g.idx.length).map((g) => ({ mat: g.mat, level: g.level || undefined, path: [], pos: Float32Array.from(g.pos), nor: Float32Array.from(g.nor), uv: Float32Array.from(g.uv), col: Float32Array.from(g.col), sway: Float32Array.from(g.sway), idx: Uint32Array.from(g.idx) }))
  }
}
const along = (pts, t) => { const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return { p: mix3(pts[i], pts[i + 1], f - i), d: unit(sub(pts[i + 1], pts[i])) } }
const taper = (r0, r1, n, pow = 1) => Array.from({ length: n }, (_, i) => mix(r0, r1, (i / (n - 1)) ** pow))

/** Broadleaf trees and pines: a trunk, limbs that spread to fill the crown's outline, boughs on them, cards on those. */
function broad(seed, o) {
  const T = new Tree(seed, o), H = o.tall * T.rand(0.92, 1.08), n = 10, lean = [T.rand(-1, 1) * (o.lean ?? 0.05), 1, T.rand(-1, 1) * (o.lean ?? 0.05)], trunk = T.line([0, -0.25, 0], lean, H * 0.94 + 0.25, n, { wob: o.wob ?? 0.06, up: 0.35 }), rad = taper(o.r, o.r * 0.1, n + 1, 0.85)
  T.branch(trunk, rad, o.r > 0.2 ? 12 : 8, 2, o.flare ?? 0.45); const turn = T.rand(0, 6), size = o.card ?? 1, cards = (pts, k, from, l) => { for (let i = 0; i < k; i++) { const { p, d } = along(pts, mix(from, 1, (i + T.rand(0.2, 0.9)) / k)), a = T.rand(0, 6.283), side0 = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP)), out = add(mul(side0, Math.cos(a)), cross(side0, d), Math.sin(a)), dir = o.hang ? unit(add(add(mul(d, 0.35), out, 0.45), UP, -o.hang)) : unit(add(add(mul(d, 0.8), out, 0.75), UP, o.lift ?? 0.15)); let side = unit(cross(dir, add(UP, [T.rand(-1, 1), 0, T.rand(-1, 1)], o.tumble ?? 0.7))); if (T.r() < 0.5) side = mul(side, -1); T.card(p, dir, side, l * size * T.rand(0.8, 1.2), Math.floor(T.r() * 4), { fold: T.rand(0.1, 0.35), droop: o.hang ? 0.05 : T.rand(0.05, 0.25), ...(o.leafless ? { bare: true } : {}) }) } }
  for (let i = 0; i < o.limbs; i++) {
    const t = (i + T.rand(0, 0.7)) / o.limbs, h = mix(o.from, 0.96, t ** (o.even ?? 0.9)), { p } = along(trunk, h), a = turn + i * 2.39996 + T.rand(-0.45, 0.45), env = o.shape(clamp((h - o.from) / (1 - o.from))), L = o.wide * env * T.rand(0.78, 1.12), rise = mix(o.rise[0], o.rise[1], t) + T.rand(-0.12, 0.12), d = [Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise)], r0 = Math.max(0.018, mix(o.r, o.r * 0.1, h ** 0.85) * T.rand(0.42, 0.6))
    if (L < 0.25) continue; const limb = T.branch(T.line(p, d, L, 5, { wob: o.bend ?? 0.16, up: o.curve ?? 0.35 }), taper(r0, r0 * 0.25, 6), 6, L > o.wide * 0.55 ? 2 : 1); const subs = Math.max(2, Math.round((o.subs ?? 5) * (0.5 + 0.5 * L / o.wide)))
    for (let k = 0; k < subs; k++) { const t2 = mix(o.inner ?? 0.3, 0.98, (k + T.rand(0, 0.6)) / subs), q = along(limb, t2), side = unit(cross(q.d, UP)), s = k % 2 ? 1 : -1, dir = unit(add(add(mul(q.d, 0.75), side, s * T.rand(0.5, 1)), UP, T.rand(-0.1, 0.45))), l = L * mix(0.52, 0.3, t2) * T.rand(0.8, 1.15); const bough = T.branch(T.line(q.p, dir, l, 3, { wob: 0.18, up: o.hang ? -0.3 : 0.2 }), taper(r0 * 0.4 * (1 - t2 * 0.5), 0.007, 4), 3, 0); cards(bough, o.per ?? 7, 0.2, 1)
      if (o.leafless) for (let j = 0; j < 2; j++) { const e = along(bough, T.rand(0.3, 0.8)); T.branch(T.line(e.p, add(e.d, [T.rand(-1, 1), T.rand(-0.3, 1), T.rand(-1, 1)], 0.8), l * 0.6, 3, { wob: 0.25 }), taper(r0 * 0.2, 0.005, 4), 3, 0) } }
    cards(limb, o.per ?? 7, 0.55, 1.05)
  }
  if (!o.leafless) cards(trunk, 6, 0.86, 0.95)
  if (o.snags) for (let i = 0; i < o.snags; i++) { const { p } = along(trunk, T.rand(0.16, o.from)), a = T.rand(0, 6.283), d = [Math.cos(a), T.rand(-0.35, 0.2), Math.sin(a)]; T.card(p, d, cross(d, [T.rand(-1, 1), 1, T.rand(-1, 1)]), T.rand(0.5, 1.1), i % 4, { bare: true, near: i % 2 === 0, fold: 0 }) }
  return T
}
/** Firs and spruces: whorls of drooping boughs on a straight trunk. */
function conifer(seed, o) {
  const T = new Tree(seed, { give: 0.4, heart: 0.1, dark: 0.26, thick: 0.3, lod: [[1, 1], [0.5, 1.3], [0.22, 1.8]], ...o }), H = o.tall * T.rand(0.92, 1.08), trunk = T.line([0, -0.25, 0], UP, H + 0.25, 8, { wob: 0.012, up: 0.5 }), top = 0.985; T.branch(trunk, taper(o.r, 0.02, 9, 0.9), 9, 2, 0.35)
  let a = T.rand(0, 6), h = o.from * H; while (h < H * top) {
    const t = (h - o.from * H) / (H * (top - o.from)), R = o.wide * (1 - t) ** 0.82 * mix(0.75, 1, smooth(0, 0.12, t)) + 0.25, n = Math.round(mix(o.whorl ?? 6, 3.4, t)); for (let i = 0; i < n; i++) {
      a += 6.283 / n + T.rand(-0.25, 0.25); if (T.r() < (o.gaps ?? 0.08)) continue; const L = R * T.rand(0.72, 1.12), up = mix(-0.32 - (o.sag ?? 0.12), 0.55, t ** 1.4) + T.rand(-0.12, 0.12), d = unit([Math.cos(a), up, Math.sin(a)]), { p } = along(trunk, (h + 0.25 + T.rand(-0.12, 0.12)) / (H + 0.25)), side = unit(cross(d, UP)), sway = T.rand(-0.35, 0.35), tilt = (s, k) => unit(add(s, UP, k))
      if (L > 0.9) T.branch([p, add(p, d, L * 0.35), add(add(p, d, L * 0.7), UP, -0.04 * L)], [0.012 + L * 0.009, 0.01 + L * 0.005, 0.006], 3, 0)
      T.card(add(p, d, L * 0.08), d, tilt(side, sway), L, Math.floor(T.r() * 4), { seg: 3, wide: clamp(1.15 / L + 0.42, 0.7, 1), fold: 0.42, droop: 0.12 + (o.sag ?? 0.12), flat: 0.6, luck: T.r() * 0.7 }); const more = L > 1.7 ? 4 : L > 0.8 ? 2 : 1
      for (let k = 0; k < more; k++) { const s = k % 2 ? 1 : -1, t2 = 0.16 + 0.17 * k + T.rand(0, 0.1), dir = unit(add(add(d, side, s * T.rand(0.45, 0.85)), UP, T.rand(-0.35, 0.05))); T.card(add(p, d, L * t2), dir, tilt(unit(cross(dir, UP)), s * T.rand(0.3, 0.9)), L * T.rand(0.5, 0.68), Math.floor(T.r() * 4), { wide: 0.9, fold: 0.35, droop: 0.2, flat: 0.6, luck: 0.12 + T.r() * 0.88 }) }
    } h += mix(o.step ?? 0.52, 0.24, t) * T.rand(0.85, 1.15)
  }
  T.card(add(trunk.at(-1), UP, -0.75), UP, [1, 0, 0], 1, 0, { wide: 0.7, droop: 0, luck: 0 }); T.card(add(trunk.at(-1), UP, -0.75), UP, [0, 0, 1], 1, 1, { wide: 0.7, droop: 0, luck: 0 })
  for (let i = 0; i < (o.snags ?? 0); i++) { const { p } = along(trunk, T.rand(0.05, o.from + 0.06)), q = T.rand(0, 6.283), d = [Math.cos(q), T.rand(-0.5, 0.05), Math.sin(q)]; T.card(p, d, cross(d, [T.rand(-1, 1), 1, T.rand(-1, 1)]), T.rand(0.6, 1.3), i % 4, { bare: true, near: i % 3 > 0, fold: 0 }) }
  return T
}
/** Many stems from one root: hazel, young beech. */
function shrub(seed, o) {
  const T = new Tree(seed, { give: 0.35, dark: 0.34, lod: [[1, 1], [0.45, 1.4], [0.16, 2.2]], ...o }); for (let i = 0; i < o.stems; i++) { const a = i * 2.39996 + T.rand(-0.4, 0.4), out = T.rand(0.25, 0.95) * o.wide, d = [Math.cos(a) * out, o.tall, Math.sin(a) * out], stem = T.branch(T.line([Math.cos(a) * 0.12, -0.05, Math.sin(a) * 0.12], d, o.tall * T.rand(0.65, 1), 4, { wob: 0.16, up: -0.25 }), taper(0.02, 0.006, 5), 4, 1); for (let k = 0; k < o.per; k++) { const { p, d: q } = along(stem, mix(0.18, 1, (k + T.r()) / o.per)), b = T.rand(0, 6.283), dir = unit(add(add(mul(q, 0.55), [Math.cos(b), 0, Math.sin(b)], 0.9), UP, T.rand(-0.1, 0.3))); T.card(p, dir, unit(cross(dir, add(UP, [T.rand(-1, 1), 0, T.rand(-1, 1)], 0.6))), o.card * T.rand(0.75, 1.2), Math.floor(T.r() * 4), { fold: 0.25, droop: 0.2 }) } } return T
}
const dome = (t) => Math.sin(Math.PI * mix(0.3, 0.97, t)) ** 0.75, egg = (t) => Math.sin(Math.PI * mix(0.22, 0.98, t ** 0.85)) ** 0.8, slim = (t) => mix(0.75, 0.25, t) * smooth(-0.25, 0.2, t) + 0.12, flatTop = (t) => mix(0.65, 1, smooth(0, 0.6, t)) * Math.sqrt(1 - t * t * 0.75)
const OAK = { tall: 13, r: 0.36, wide: 5.6, from: 0.24, limbs: 15, rise: [0.18, 1.1], shape: dome, subs: 6, per: 8, card: 1.2, bend: 0.24, wob: 0.09, thick: 0.3 }
const BEECH = { tall: 16, r: 0.3, wide: 4.6, from: 0.3, limbs: 17, rise: [0.35, 1.2], shape: egg, subs: 6, per: 7, card: 1.15, bend: 0.12, tumble: 0.45, thick: 0.3 }
const BIRCH = { tall: 14, r: 0.145, wide: 2.9, from: 0.3, limbs: 20, rise: [0.75, 1.15], shape: slim, subs: 5, per: 7, card: 1.0, hang: 0.75, curve: -0.35, bend: 0.12, wob: 0.05, lean: 0.12, flare: 0.3, dark: 0.42, thick: 0.26, give: 0.7 }
const PINE = { tall: 17, r: 0.24, wide: 3.5, from: 0.58, limbs: 15, rise: [0.05, 0.9], shape: flatTop, subs: 5, per: 6, card: 1.0, bend: 0.3, wob: 0.05, lift: 0.45, dark: 0.32, snags: 14, flare: 0.3, curve: 0.5, thick: 0.34 }
const FIR = { tall: 15, r: 0.21, wide: 2.7, from: 0.12, snags: 14 }
/** three shapes of each: what differs */
const OF = {
  oak: { grow: broad, base: OAK, leaf: 'oak', bark: 'bark_oak', forms: [{}, { tall: 11, wide: 6.2, from: 0.2, r: 0.42 }, { tall: 15, wide: 4.6, from: 0.36, r: 0.3 }], tags: 'broadleaf summer forest park' },
  beech: { grow: broad, base: BEECH, leaf: 'beech', bark: 'bark_beech', forms: [{}, { tall: 18, wide: 4.2, from: 0.42, r: 0.33 }, { tall: 11, wide: 3.6, from: 0.22, r: 0.19 }], tags: 'broadleaf summer forest smooth grey trunk' },
  birch: { grow: broad, base: BIRCH, leaf: 'birch', bark: 'bark_birch', forms: [{}, { tall: 16, wide: 2.7, from: 0.38 }, { tall: 10, wide: 2.2, from: 0.24, r: 0.1 }], tags: 'broadleaf white trunk summer forest' },
  pine: { grow: broad, base: PINE, leaf: 'pine', bark: 'bark_scots', forms: [{}, { tall: 20, from: 0.66, wide: 3.2, r: 0.27 }, { tall: 13, from: 0.45, wide: 3.7, r: 0.21 }], tags: 'conifer needles tall forest scots' },
  fir: { grow: conifer, base: FIR, leaf: 'fir', bark: 'bark_fir', forms: [{}, { tall: 19, wide: 3, r: 0.27, from: 0.2 }, { tall: 11, wide: 2.3, r: 0.15, from: 0.06 }], tags: 'conifer spruce needles forest christmas' },
  fir_small: { grow: conifer, base: { tall: 3.4, r: 0.045, wide: 1.05, from: 0.03, step: 0.3, whorl: 5 }, leaf: 'fir', bark: 'bark_fir', forms: [{}, { tall: 2.2, wide: 0.8 }], tags: 'conifer spruce young sapling undergrowth' },
  fir_snow: { grow: conifer, base: { ...FIR, sag: 0.24, dark: 0.45 }, leaf: 'fir_snow', bark: 'bark_fir', forms: [{}, { tall: 19, wide: 3, r: 0.27, from: 0.18 }, { tall: 11, wide: 2.3, r: 0.15, from: 0.05 }], seed: 'fir', tags: 'conifer spruce snow winter needles forest' },
  fir_small_snow: { grow: conifer, base: { tall: 3.4, r: 0.045, wide: 1.05, from: 0.03, step: 0.3, whorl: 5, sag: 0.24, dark: 0.5 }, leaf: 'fir_snow', bark: 'bark_fir', forms: [{}, { tall: 2.2, wide: 0.8 }], seed: 'fir_small', tags: 'conifer spruce snow winter young sapling' },
  oak_autumn: { grow: broad, base: { ...OAK, per: 5 }, leaf: 'oak_autumn', bark: 'bark_oak', forms: [{}, { tall: 11, wide: 6.2, from: 0.2, r: 0.42 }, { tall: 15, wide: 4.6, from: 0.36, r: 0.3 }], tags: 'broadleaf fall brown red leaves forest' },
  birch_autumn: { grow: broad, base: { ...BIRCH, per: 5 }, leaf: 'birch_autumn', bark: 'bark_birch', forms: [{}, { tall: 16, wide: 2.7, from: 0.38 }, { tall: 10, wide: 2.2, from: 0.24, r: 0.1 }], tags: 'broadleaf fall yellow gold leaves white trunk forest' },
  maple_autumn: { grow: broad, base: { ...BEECH, tall: 14, card: 1.35 }, leaf: 'maple_autumn', bark: 'bark_beech', forms: [{}, { tall: 16, wide: 4.4, from: 0.38 }, { tall: 10, wide: 3.7, from: 0.22, r: 0.19 }], tags: 'broadleaf fall red orange leaves forest' },
  tree_dead: { grow: broad, base: { ...OAK, tall: 10, r: 0.27, wide: 3.6, limbs: 11, per: 3, card: 1.5, leafless: true, bend: 0.32, wob: 0.12, give: 0.2 }, leaf: 'bare', bark: 'bark_dead', forms: [{}, { tall: 13, wide: 2.8, from: 0.4 }, { tall: 7.5, wide: 4, from: 0.3, lean: 0.25 }], tags: 'bare leafless winter horror spooky swamp' },
  hazel: { grow: shrub, base: { stems: 9, tall: 2.4, wide: 0.75, per: 7, card: 0.75 }, leaf: 'beech', bark: 'bark_beech', forms: [{}, { stems: 7, tall: 1.5, wide: 1 }, { stems: 12, tall: 3.2, wide: 0.7, per: 8 }], tags: 'bush shrub undergrowth hedge summer' },
}
export default {
  family: 'real', credit: 'woods', tags: 'tree plant wood forest nature realistic',
  async build(pack) {
    const bark = (id, dir, o = {}) => pack.textured(id, { map: `${SRC}/${dir}/color.jpg`, normal: `${SRC}/${dir}/normalgl.jpg`, size: 1024, normalSize: 512, quality: 74, rough: 0.94, ...o }), grey = (sat, k) => (r, g, b) => { const l = r * 0.3 + g * 0.6 + b * 0.1; return [r, g, b].map((v, i) => Math.min(255, (l + (v - l) * sat) * k[i])) }
    const BARK = { bark_oak: ['ambientcg-bark001', { grade: grey(0.8, [0.72, 0.68, 0.6]) }, 1.1], bark_beech: ['ambientcg-bark005', { grade: grey(0.25, [0.66, 0.68, 0.64]) }, 1.3], bark_fir: ['ambientcg-bark014', { grade: grey(0.75, [0.62, 0.56, 0.5]) }, 0.9], bark_dead: ['ambientcg-bark014', { grade: grey(0.2, [0.72, 0.7, 0.68]) }, 0.9] }, tile = { bark_birch: 0.95, bark_scots: 1.1 }
    // Grounds the material library lacks. Their height goes where the library keeps it, into the third channel of the orm picture.
    for (const [name, dir, tags, tile, avg] of [['leaves_brown', 'forest_leaves_04', 'leaves litter beech forest floor autumn ground', 2.6, '#6a5136'], ['snow_trodden', 'snow_03', 'snow trodden tracks footprints path winter ground', 2.4, '#b9bec6'], ['mud_tracks', 'muddy_tracks', 'mud tracks ruts wet road ground', 3, '#4a3b2c'], ['forest_soil', 'forest_ground_04', 'soil forest path dirt stones ground', 2.8, '#5e4b38']]) {
      const t = new Textures(name), src = `${SRC}/polyhaven-${dir}`, arm = await sharp(`${src}/arm.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer(), height = await sharp(`${src}/height.jpg`).resize(1024, 1024).toColourspace('b-w').extractChannel(0).normalise().raw().toBuffer(); for (let i = 0; i < height.length; i++) arm[i * 3 + 2] = height[i]
      const orm = path.join(PAINT, name + '_orm.png'); fs.mkdirSync(PAINT, { recursive: true }); await sharp(arm, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toFile(orm); await t.color('color', `${src}/color.jpg`, { quality: 76 }); await t.normal('normal', `${src}/normalgl.jpg`, { quality: 78, size: 1024 }); await t.orm('orm', { orm, size: 512 })
      Object.assign(pack.tex.assets, t.assets, { [`material:${name}`]: { use: 'ground', tags, src: 'woods', needs: ['color', 'normal', 'orm'].map((k) => `texture:${name}/${k}`), tile, bump: 1, metal: 0, avg, rough: 0.9, height: 'orm.b' } })
    }
    const only = process.argv.includes('--only') ? new RegExp('^' + process.argv[process.argv.indexOf('--only') + 1].replace(/\*/g, '.*') + '$') : /./
    for (const [name, t] of Object.entries(OF)) {
      if (!t.forms.some((_, i) => only.test(`real_${name}_${i + 1}`))) continue
      if (t.bark === 'bark_birch') await pack.textured('bark_birch', { map: await birchBark(), normal: `${SRC}/ambientcg-bark005/normalgl.jpg`, size: 1024, normalSize: 512, quality: 76, rough: 0.85 })
      else if (t.bark === 'bark_scots') pack.material('bark_scots', { extras: { map: 'bark_pine/color', normalMap: 'bark_pine/normal' } })
      else { tile[t.bark] = BARK[t.bark][2]; await bark(t.bark, BARK[t.bark][0], BARK[t.bark][1]) }
      for (const id of new Set([t.leaf, 'bare'])) { const p = await picture(id); await pack.textured(id, { map: p.map, normal: p.normal, size: id === 'bare' ? 512 : 1024, normalSize: 512, quality: 80, alpha: true, cutoff: 0.4, rough: 0.75 }); pack.materials[`woods/${id}`].extras.leaf = 1 }
      for (const [i, form] of t.forms.entries()) {
        const o = { ...t.base, ...form }, T = t.grow(`${t.seed ?? name}/${i}`, o), geos = T.build(`woods/${t.leaf}`, `woods/${t.bark}`, tile[t.bark]); for (const g of geos) if (g.mat === 'bare') g.mat = 'woods/bare'
        await pack.add(`${name}_${i + 1}`, geos, { origin: 'keep', max: 1e6, foliage: [], woodMax: 1e6, double: false, type: 'nature', col: t.grow === shrub ? 'none' : 'trunk', trunk: [+(o.r ?? 0.1).toFixed(2), 3], tags: t.tags })
      }
      if (name === 'tree_dead') for (const i of [0, 1]) { // the same trees after a storm
        const o = { ...t.base, tall: [11, 9][i], wide: [2.4, 2][i], from: 0.45, r: 0.24, flare: 1.1 }, geos = broad(`fallen/${i}`, o).build('woods/bare', 'woods/bark_dead', 0.9); for (const g of geos) if (g.mat === 'bare') g.mat = 'woods/bare'; for (const g of geos) for (const a of [g.pos, g.nor]) for (let k = 0; k < a.length; k += 3) { const x = a[k], y = a[k + 1]; a[k] = y; a[k + 1] = -x + (a === g.pos ? 0.34 : 0); if (a === g.pos && a[k + 1] < -0.25) a[k + 1] = -0.25 - (a[k + 1] + 0.25) * 0.1 }; for (const g of geos) g.sway = null
        await pack.add(`tree_fallen_${i + 1}`, geos, { origin: 'keep', max: 1e6, foliage: [], woodMax: 1e6, double: false, type: 'nature', col: 'hull', tags: 'fallen dead log storm obstacle' })
      }
    }
  },
}
