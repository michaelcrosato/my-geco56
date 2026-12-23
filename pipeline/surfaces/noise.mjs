// Small tiling helpers for shaders (noise, caustics, water, foam, colour ramps) and pictures of planets. All made here, all CC0.
import path from 'node:path'
import { blur, clamp, half, hex, lin, lum, mix, percentiles, sharp, smooth, srgb, stats, webp } from './img.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..')

/** Repeatable random numbers. */
export function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const wrap = (i, p) => ((i % p) + p) % p, hash = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0 }
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10)
/** Gradient noise about -1..1 that repeats every p steps. */
export function noise2(x, y, p, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = ease(fx), v = ease(fy), g = (i, j) => { const a = hash(wrap(xi + i, p), wrap(yi + j, p), 0, seed) * 1.4629180792671596e-9; return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j) }
  return mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v) * 1.5
}
export const fbm2 = (x, y, p, oct, seed = 0, gain = 0.5) => { let s = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { s += noise2(x, y, p, seed + o * 17) * a; t += a; a *= gain; x *= 2; y *= 2; p *= 2 } return s / t }
/** Distance to the nearest and second nearest of one random point per cell, and the nearest cell's number. Repeats every p cells. */
export function cells2(x, y, p, seed = 0, jitter = 1) {
  const xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9, id = 0
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h = hash(wrap(xi + i, p), wrap(yi + j, p), 7, seed), dx = xi + i + 0.5 + ((h & 0xffff) / 65535 - 0.5) * jitter - x, dy = yi + j + 0.5 + ((h >>> 16) / 65535 - 0.5) * jitter - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; id = h } else if (d < b) b = d }
  return [Math.sqrt(a), Math.sqrt(b), id]
}
const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]]
export function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi, u = ease(fx), v = ease(fy), w = ease(fz)
  const g = (i, j, k) => { const d = G3[hash(xi + i, yi + j, zi + k, seed) % 12]; return d[0] * (fx - i) + d[1] * (fy - j) + d[2] * (fz - k) }
  return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v), mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v), w)
}
export const fbm3 = (x, y, z, oct, seed = 0, gain = 0.5) => { let s = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { s += noise3(x, y, z, seed + o * 17) * a; t += a; a *= gain; x = x * 2.02 + 3.1; y = y * 2.02 - 1.7; z = z * 2.02 + 7.3 } return s / t }
const field = (n, fn) => { const d = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[y * n + x] = fn((x + 0.5) / n, (y + 0.5) / n); return d }
/** Spreads a plane evenly over 0..1 by its own range. */
const stretch = (s, a = 0.002, b = 0.998) => { const [lo, hi] = percentiles(s, [a, b]); return s.map((v) => clamp((v - lo) / (hi - lo))) }

/** Blue noise by void and cluster: every threshold of it is an even scatter of dots. */
function blueNoise(n, seed) {
  const N = n * n, R = rng(seed), s2 = 2 * 1.9 * 1.9, r = 8, ker = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) ker.push([x, y, Math.exp(-(x * x + y * y) / s2)])
  const on = new Uint8Array(N), e = new Float32Array(N), put = (i, v) => { const x = i % n, y = (i / n) | 0; for (const [dx, dy, k] of ker) e[((y + dy + n) % n) * n + (x + dx + n) % n] += v * k }
  const best = (want, sign) => { let b = -1, m = Infinity; for (let i = 0; i < N; i++) if (on[i] === want) { const v = e[i] * sign; if (v < m) { m = v; b = i } } return b }
  const first = Math.floor(N * 0.1); for (let k = 0; k < first;) { const i = Math.floor(R() * N); if (!on[i]) { on[i] = 1; put(i, 1); k++ } }
  for (;;) { const c = best(1, -1); on[c] = 0; put(c, -1); const v = best(0, 1); on[v] = 1; put(v, 1); if (v === c) break }
  const rank = new Float32Array(N), start = on.slice(), e0 = e.slice(); for (let k = first - 1; k >= 0; k--) { const c = best(1, -1); on[c] = 0; put(c, -1); rank[c] = k } on.set(start); e.set(e0)
  for (let k = first; k < N; k++) { const v = best(0, 1); on[v] = 1; put(v, 1); rank[v] = k } return rank.map((v) => (v + 0.5) / N)
}

/** Slopes of a calm sea that repeats over the tile and, with whole turns, over time. */
function sea(n, t, seed, { waves = 28, from = 2, to = 9, spread = 1.2 } = {}) {
  const R = rng(seed), sx = new Float32Array(n * n), sy = new Float32Array(n * n), h = new Float32Array(n * n)
  for (let w = 0; w < waves; w++) {
    const k = from + (to - from) * (w / waves) ** 1.3, a = R() * 6.283, kx = Math.round(Math.cos(a) * k * (0.6 + 0.8 * R())), ky = Math.round(Math.sin(a) * k * (0.6 + 0.8 * R())), K = Math.hypot(kx, ky); if (!K) continue
    const amp = 1 / K ** spread, turns = Math.max(1, Math.round(Math.sqrt(K) * 0.8)) * (R() < 0.5 ? -1 : 1), ph = R() * 6.283 + turns * t * 6.2831853
    for (let y = 0; y < n; y++) { const py = 6.2831853 * ky * (y + 0.5) / n + ph; for (let x = 0; x < n; x++) { const q = 6.2831853 * kx * (x + 0.5) / n + py, s = Math.sin(q) * amp, i = y * n + x; h[i] += Math.cos(q) * amp; sx[i] -= s * kx; sy[i] -= s * ky } }
  }
  return { sx, sy, h }
}
/** Light through moving water: rays bent by the surface pile up into bright threads. */
function caustic(n, t, seed, depth, colour = 0.05, rays = 1536) {
  const G = 256, { sx, sy } = sea(G, t, seed, { waves: 34, from: 3, to: 9, spread: 1.25 }), out = [0, 1, 2].map(() => new Float32Array(n * n)), k = n / rays
  const at = (s, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, a = wrap(x0, G), b = wrap(x0 + 1, G), c = wrap(y0, G) * G, d = wrap(y0 + 1, G) * G; return (s[c + a] * (1 - fx) + s[c + b] * fx) * (1 - fy) + (s[d + a] * (1 - fx) + s[d + b] * fx) * fy }
  for (let y = 0; y < rays; y++) for (let x = 0; x < rays; x++) {
    const u = (x + 0.5) / rays, v = (y + 0.5) / rays, dx = at(sx, u * G - 0.5, v * G - 0.5) * depth, dy = at(sy, u * G - 0.5, v * G - 0.5) * depth
    for (let c = 0; c < 3; c++) { const q = 1 + (c - 1) * colour, X = (u + dx * q) * n - 0.5, Y = (v + dy * q) * n - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, a = wrap(x0, n), b = wrap(x0 + 1, n), e = wrap(y0, n) * n, f = wrap(y0 + 1, n) * n, o = out[c]; o[e + a] += (1 - fx) * (1 - fy); o[e + b] += fx * (1 - fy); o[f + a] += (1 - fx) * fy; o[f + b] += fx * fy }
  }
  return out.map((p) => p.map((v) => v * k * k)) // 1 is the light that falls on the water
}

const RAMPS = {
  fire: ['#000000', '#5a0b02', '#d43a05', '#ff9a1f', '#ffe48a', '#ffffff'], lava: ['#120404', '#6b0f04', '#e0400a', '#ffb02a', '#fff2b0'], ember: ['#000000', '#3b0a05', '#b3300a', '#ff7a2a'],
  ice: ['#04102a', '#0d4a8c', '#3fa9e0', '#b8ecff', '#ffffff'], magic: ['#12031f', '#5a16a8', '#c23be8', '#ff9df2', '#ffffff'], poison: ['#050f04', '#1f5a12', '#6fc21a', '#dcff6a'], holy: ['#3a2400', '#c98a1a', '#ffe27a', '#fffbe0'],
  water: ['#021428', '#07466e', '#1a8fb0', '#8fe0e0', '#ffffff'], blood: ['#120000', '#5c0406', '#b0121a', '#ff5a4a'], electric: ['#020420', '#1a3cff', '#6fc0ff', '#ffffff'], shadow: ['#000000', '#1a0f2e', '#43306b', '#8a78b8'], nature: ['#0d1f0a', '#2f6b1f', '#8cbf3a', '#f2f2a0'],
  heat_map: ['#0b0b55', '#1470d8', '#1fc9a0', '#b8e02a', '#ffb01f', '#e02a1a'], sunset: ['#1b1140', '#6b2a6e', '#d9566a', '#ffa861', '#ffe9b0'], rainbow: ['#ff3b3b', '#ffb03b', '#f4f03b', '#3be06a', '#3bb0ff', '#7a5cff', '#ff5cd0'], gold: ['#2a1400', '#8a5200', '#e0a52a', '#fff0a8'],
}

const DIR = 'textures/util', self = 'geco_surfaces'
const T = {
  noise_soft: { tags: 'noise perlin fbm cloud smooth tiling shader', about: 'three different soft noises: red large, green middle, blue fine', async make(f) { const n = 256; return webp(f, [[3, 5, 1], [6, 5, 2], [14, 4, 3]].map(([p, o, s]) => stretch(field(n, (x, y) => fbm2(x * p, y * p, p, o, s)))), n, n, { quality: 92 }) } },
  noise_cells: { tags: 'noise worley cells voronoi cracks bubbles tiling shader', about: 'red distance to the nearest point, green distance to the nearest border, blue billowing puffs', async make(f) { const n = 256; return webp(f, [field(n, (x, y) => clamp(cells2(x * 8, y * 8, 8, 4)[0])), field(n, (x, y) => { const c = cells2(x * 8, y * 8, 8, 4); return clamp((c[1] - c[0]) * 1.2) }), stretch(field(n, (x, y) => { let s = 0, a = 1, p = 5; for (let o = 0; o < 4; o++) { s += (1 - cells2(x * p, y * p, p, 9 + o)[0]) * a; a *= 0.5; p *= 2 } return s }))], n, n, { quality: 92 }) } },
  noise_ridges: { tags: 'noise ridged veins lightning marble tiling shader', about: 'red sharp ridges, green warped marble, blue wood-like streaks along u', async make(f) { const n = 256; return webp(f, [stretch(field(n, (x, y) => { let s = 0, a = 1, p = 4; for (let o = 0; o < 5; o++) { s += (1 - Math.abs(noise2(x * p, y * p, p, 21 + o))) ** 2 * a; a *= 0.5; p *= 2 } return s })), stretch(field(n, (x, y) => { const u = fbm2(x * 4, y * 4, 4, 4, 31) * 0.5, v = fbm2(x * 4, y * 4, 4, 4, 37) * 0.5; return fbm2((x + u) * 4, (y + v) * 4, 4, 4, 41) })), stretch(field(n, (x, y) => { let s = 0, a = 1; for (let o = 0; o < 4; o++) { const p = 3 * 2 ** o, q = 24 * 2 ** o, X = x * p, Y = y * q, xi = Math.floor(X), yi = Math.floor(Y), fx = ease(X - xi), fy = ease(Y - yi), h = (i, j) => hash(wrap(xi + i, p), wrap(yi + j, q), 3, 51 + o) / 4294967295; s += mix(mix(h(0, 0), h(1, 0), fx), mix(h(0, 1), h(1, 1), fx), fy) * a; a *= 0.55 } return s }))], n, n, { quality: 92 }) } },
  noise_blue: { tags: 'noise blue dither sampling tiling shader', about: 'three independent blue noises for dithering and sampling; read it with texelFetch', aniso: 1, async make(f) { const n = 128; return webp(f, [1, 2, 3].map((s) => blueNoise(n, s)), n, n, { lossless: true, quality: 100, smartSubsample: false }) } },
  noise_flow: { tags: 'flow map curl wind current tiling shader', about: 'red, green: a gentle current without sources (0.5 is still), blue its strength', async make(f) { const n = 128, h = field(n, (x, y) => fbm2(x * 3, y * 3, 3, 3, 61)), a = new Float32Array(n * n), b = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { a[y * n + x] = h[wrap(y + 1, n) * n + x] - h[wrap(y - 1, n) * n + x]; b[y * n + x] = h[y * n + wrap(x - 1, n)] - h[y * n + wrap(x + 1, n)] } const m = percentiles(a.map((v, i) => Math.hypot(v, b[i])), [0.99])[0]; return webp(f, [a.map((v) => clamp(v / m * 0.5 + 0.5)), b.map((v) => clamp(v / m * 0.5 + 0.5)), a.map((v, i) => clamp(Math.hypot(v, b[i]) / m))], n, n, { lossless: true, quality: 100, smartSubsample: false }) } },
  noise_macro: { tags: 'noise macro variation large terrain blotches tiling shader', about: 'grey blotches around 0.5 to multiply over large grounds, 40 to 120 m a tile, so that repeats vanish', async make(f) { const n = 256, s = field(n, (x, y) => { const u = fbm2(x * 3, y * 3, 3, 2, 71) * 0.12, v = fbm2(x * 3, y * 3, 3, 2, 73) * 0.12; return fbm2((x + u) * 5, (y + v) * 5, 5, 6, 79, 0.55) }), { mean, sd } = stats(s), p = s.map((v) => clamp(0.5 + (v - mean) / sd * 0.17)); return webp(f, [p, p, p], n, n, { quality: 88 }) } },
  water_caustics: { tags: 'caustics water light pool underwater sea tiling', about: 'one still picture of light under water, tiling. Multiply sunlight by it times peak. For motion take min() of two copies that drift apart', size: 512, tile: 4, peak: 4, linear: false, async make(f) { const n = 512, c = caustic(n * 2, 0.13, 5, 0.0125, 0.05, 2560).map((p) => half(p, n * 2, n * 2)); return webp(f, c.map((p) => p.map((v) => srgb(clamp(v / 4)))), n, n, { quality: 80 }) } },
  water_normal: { tags: 'water normal waves ripples sea lake river tiling', about: 'normal map of small waves, tiling. Lay two copies over each other at different sizes and let them drift', tile: 6, async make(f) { const n = 512, a = sea(n, 0, 11, { waves: 56, from: 4, to: 24, spread: 1.35 }), b = sea(n, 0, 12, { waves: 48, from: 18, to: 64, spread: 1.42 }), k = 0.6 / Math.sqrt(percentiles(a.sx.map((v, i) => (v + b.sx[i]) ** 2 + (a.sy[i] + b.sy[i]) ** 2), [0.98])[0]), P = [0, 1, 2].map(() => new Float32Array(n * n)); for (let i = 0; i < n * n; i++) { const x = -(a.sx[i] + b.sx[i]) * k, y = -(a.sy[i] + b.sy[i]) * k, l = 1 / Math.hypot(1, x, y); P[0][i] = x * l * 0.5 + 0.5; P[1][i] = y * l * 0.5 + 0.5; P[2][i] = l * 0.5 + 0.5 } return webp(f, P, n, n, { quality: 86 }) } },
  water_foam: { tags: 'foam water shore waves bubbles sea tiling', about: 'red lacy foam, green soft bubbles, blue breakup noise. Cut red with a threshold that follows depth', tile: 5, async make(f) { const n = 512, w = (x, y, s) => [fbm2(x * 4, y * 4, 4, 3, s) * 0.09, fbm2(x * 4, y * 4, 4, 3, s + 5) * 0.09]; const lace = field(n, (x, y) => { const [u, v] = w(x, y, 81); let m = 0; for (const [p, k, s] of [[7, 1, 82], [15, 0.7, 83], [31, 0.45, 84]]) { const c = cells2((x + u) * p, (y + v) * p, p, s); m = Math.max(m, k * (1 - smooth(0, 0.34, c[1] - c[0]))) } return m }), dots = field(n, (x, y) => { let m = 0; for (const [p, s] of [[24, 91], [48, 92]]) { const c = cells2(x * p, y * p, p, s, 0.9), r = 0.16 + 0.26 * ((c[2] >>> 8 & 255) / 255); m = Math.max(m, 1 - smooth(r * 0.6, r, c[0])) } return m }); return webp(f, [lace, dots, stretch(field(n, (x, y) => fbm2(x * 6, y * 6, 6, 5, 95)))], n, n, { quality: 78, least: 50, max: 80e3 }) } },
  color_ramps: { tags: 'gradient ramp colour lookup fire ice magic lut', about: 'colour ramps, one per row, dark to bright along u. rows lists them from the first row; read row i at v = (i + 0.5) / rows.length', clampEdge: true, linear: false, rows: Object.keys(RAMPS), async make(f) { const list = Object.values(RAMPS), w = 128, h = list.length * 4, P = [0, 1, 2].map(() => new Float32Array(w * h)); list.forEach((r, k) => { const c = r.map((s) => hex(s).map(lin)); for (let x = 0; x < w; x++) { const t = x / (w - 1) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(t)), u = smooth(0, 1, t - i) * 0.5 + (t - i) * 0.5; for (let j = 0; j < 3; j++) for (let y = 0; y < 4; y++) P[j][(k * 4 + y) * w + x] = srgb(mix(c[i][j], c[i + 1][j], u)) } }); return webp(f, P, w, h, { lossless: true, quality: 100, smartSubsample: false }) } },
  worn_scans: { tags: 'scan wear paint rust steel wood canvas leather paper relief furniture', about: 'seven scanned surfaces under one another, each square and tiling: painted steel, bare steel, wood, canvas, leather, crumpled paper, rust. Red and green are the relief (as in a normal map), blue the tone around 0.5; for painted steel blue says how far it is to the edge of the paint (0.5 is the edge, more is paint)', make: scans },
  lens_dirt: { tags: 'lens dirt dust smudge camera bloom glass', about: 'specks and smears to multiply into bloom, grey', clampEdge: true, linear: false, async make(f) { const w = 512, h = 288, R = rng(5), d = new Float32Array(w * h), dot = (x, y, r, a, e) => { for (let j = Math.floor(y - r - 1); j <= y + r + 1; j++) for (let i = Math.floor(x - r - 1); i <= x + r + 1; i++) if (i >= 0 && j >= 0 && i < w && j < h) { const q = Math.hypot(i - x, j - y) / r; if (q < 1) d[j * w + i] += a * (e ? smooth(1, 0.9, q) * (0.35 + 0.65 * q ** 4) : smooth(1, 0, q)) } }
    for (let i = 0; i < 46; i++) dot(R() * w, R() * h, 8 + R() ** 2 * 44, 0.05 + R() * 0.09, true); for (let i = 0; i < 900; i++) dot(R() * w, R() * h, 0.8 + R() ** 3 * 3.5, 0.1 + R() * 0.35, false); for (let i = 0; i < 26; i++) { let x = R() * w, y = R() * h, a = R() * 6.28; const n = 20 + R() * 60, s = 0.04 + R() * 0.08; for (let k = 0; k < n; k++) { a += (R() - 0.5) * 0.35; x += Math.cos(a) * 2; y += Math.sin(a) * 2; dot(x, y, 1.1, s, false) } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = clamp(2.2 * d[y * w + x] * (0.7 + 0.6 * noise2(x / 60, y / 60, 64, 3)) + 0.03 * (1 + fbm2(x / 90, y / 90, 64, 4, 9))); return webp(f, [d, d, d], w, h, { quality: 80 }) } },
}
/** Scanned surfaces for things made in code (engine/world/level/fit.ts), from the materials of the library. */
async function scans(file) {
  const n = 512, P = [0, 1, 2].map(() => new Float32Array(n * n * 7)), at = (m, k) => path.join(ROOT, 'assets/textures/materials', m, `${k}.webp`)
  for (const [i, [m, q, strong]] of [['metal_painted_rusty', 1, 1], ['metal_galvanized', 2, 1.6], ['wood_oak', 1, 1.2], ['fabric_canvas', 1, 1], ['leather_black', 1, 1], ['paper', 2, 0.6], ['rust', 1, 1]].entries()) {
    const read = async (k) => { const { data, info } = await sharp(at(m, k)).removeAlpha().resize(1024 / q, 1024 / q).raw().toBuffer({ resolveWithObject: true }), w = info.width; return (x, y, c) => data[((y % w) * w + (x % w)) * 3 + c] / 255 }
    const nor = await read('normal'), col = await read('color'), step = 2 / (q === 2 ? 2 : 1), two = (f, x, y, c) => (f(x * step, y * step, c) + f(x * step + 1, y * step, c) + f(x * step, y * step + 1, c) + f(x * step + 1, y * step + 1, c)) / 4
    let tone = field(n, (u, v) => { const x = Math.floor(u * n), y = Math.floor(v * n); return i ? lum(two(col, x, y, 0), two(col, x, y, 1), two(col, x, y, 2)) : two(col, x, y, 1) - two(col, x, y, 0) }); const s = stats(tone)
    if (i) tone = tone.map((v) => clamp(0.5 + (v - s.mean) / s.sd * 0.2)); else { // how far to the nearest bit of rust, or of paint
      const inside = tone.map((v) => v > 0.02 ? 1 : 0), R = 44, d = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const me = inside[y * n + x]; let best = R * R; for (let b = -R; b <= R; b += 2) { if (b * b >= best) continue; for (let a = -R; a <= R; a += 2) if (a * a + b * b < best && inside[wrap(y + b, n) * n + wrap(x + a, n)] !== me) best = a * a + b * b } d[y * n + x] = 0.5 + (me ? 0.5 : -0.5) * Math.sqrt(best) / R }
      const rough = field(n, (x, y) => fbm2(x * 24, y * 24, 24, 3, 5)), rs = stats(rough); tone = blur(d, n, n, 1.1).map((v, k) => clamp(v + (rough[k] - rs.mean) / rs.sd * 0.02)) }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = i * n * n + y * n + x; for (const c of [0, 1]) P[c][k] = clamp(0.5 + (two(nor, x, y, c) - 0.5) * strong); P[2][k] = tone[y * n + x] }
  }
  await webp(file, P, n, n * 7, { quality: 82, max: 520e3, least: 60, smartSubsample: true })
}
const PLANETS = { planet_moon: 'moon craters grey', planet_terra: 'planet earth like oceans continents clouds blue green', planet_mars: 'planet mars red desert rusty', planet_gas: 'planet gas giant jupiter bands storm', planet_ice: 'planet ice giant neptune blue frozen', planet_lava: 'planet lava volcanic glowing cracks hell', planet_ocean: 'planet ocean water world islands', planet_toxic: 'planet toxic alien green purple swamp', planet_clouds: 'clouds for a planet, white on nothing', planet_ring: 'rings of a planet, from the inner edge to the outer along u', planet_sun: 'sun star surface hot plasma' }
export const TEXTURES = [...Object.entries(T).map(([name, { tags }]) => ({ name, tags })), ...Object.entries(PLANETS).map(([name, tags]) => ({ name, tags: `${tags} space equirect`, planet: true })), { name: 'water_caustics_loop', tags: 'caustics water light pool underwater sea animated tiling loop' }]

export async function makeTexture(job, SRC, OUT) {
  void SRC; const f = `${job.name}.webp`, file = path.join(OUT, f)
  if (job.planet) { const P = await import('./planets.mjs'), extra = await P.makePlanet(job.name, file); return { name: job.name, files: [f, ...(extra?.files ?? [])], assets: { [`texture:${job.name}`]: { f: `${DIR}/${f}`, t: 'webp', src: self, tags: job.tags, ...extra?.meta } , ...extra?.assets } } }
  if (job.name === 'water_caustics_loop') { // 32 moments of the same water; every picture tiles, with a rim of 4 pixels so that it can be read smoothly
    const n = 184, rim = 4, c = n + 2 * rim, cols = 8, rows = 4, W = c * cols, H = c * rows, P = [0, 1, 2].map(() => new Float32Array(W * H)), peak = 4
    for (let i = 0; i < 32; i++) { const im = caustic(n * 2, i / 32, 5, 0.0125).map((p) => half(p, n * 2, n * 2)); for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) for (let j = 0; j < 3; j++) P[j][(Math.floor(i / cols) * c + y) * W + (i % cols) * c + x] = srgb(clamp(im[j][wrap(y - rim, n) * n + wrap(x - rim, n)] / peak)) }
    await webp(file, P, W, H, { quality: 76, max: 200e3, least: 50 }); return { name: job.name, files: [f], assets: { [`flipbook:${job.name}`]: { f: `${DIR}/${f}`, t: 'webp', src: self, tags: job.tags, cols, rows, frames: 32, fps: 9, loop: true, blend: 'add', peak, tile: 3, rim: +(rim / c).toFixed(5), clamp: true } } }
  }
  const { tags, about, make, clampEdge, linear = true, tile, peak, aniso, rows } = T[job.name]; await make(file)
  return { name: job.name, files: [f], assets: { [`texture:${job.name}`]: { f: `${DIR}/${f}`, t: 'webp', src: self, tags, about, linear: linear || undefined, clamp: clampEdge, tile, peak, aniso, rows } } }
}
