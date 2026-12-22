// The picture set for clothes and gear made by this pipeline: folds borrowed from the painted outfits, weaves and metals drawn by rule.
import { UO } from './src.mjs'
import { Pic, lum } from './paint.mjs'
import { MID } from './people.mjs'
const N = 1024, TAU = Math.PI * 2
/** [x, y, size] of every patch in the 1024 picture. */
export const WEAR = { shirt: [0, 0, 512], denim: [512, 0, 512], knit: [0, 512, 256], plaid: [256, 512, 256], camo: [512, 512, 256], hide: [768, 512, 256], steel: [0, 768, 256], mail: [256, 768, 256], nylon: [512, 768, 256], straw: [768, 768, 128], fur: [896, 768, 128], suit: [768, 896, 128], rubber: [896, 896, 128] }
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }, vn = (x, y, w) => { const m = (v) => ((v % w) + w) % w, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hash(m(i), m(j)), b = hash(m(i + 1), m(j)), c = hash(m(i), m(j + 1)), d = hash(m(i + 1), m(j + 1)); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }
const fbm = (x, y, w, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y, w); n += a; x *= 2; y *= 2; w *= 2; a *= 0.5 } return s / n }
const tri = (x) => Math.abs((x - Math.floor(x)) * 2 - 1), st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Rules: u, v 0..1 → { h: height, c: brightness, r: roughness, m: metal }. */
const RULES = {
  knit: (u, v) => { const X = u * 26, Y = v * 34, col = X - Math.floor(X), s = Math.abs(col - 0.5) * 2, y = Y + s * 0.55, k = tri(y); return { h: 0.55 * (1 - s * s) + 0.3 * k * (1 - s * 0.6), c: 0.82 + 0.25 * (1 - s) * (0.5 + 0.5 * k), r: 0.95 } },
  plaid: (u, v) => { const b = (t) => { const x = (t * 4) % 1; return x < 0.42 ? 0.55 : x > 0.66 && x < 0.71 ? 1.5 : 1.12 }, w = 0.04 * Math.sin(u * TAU * 90) * Math.sin(v * TAU * 90); return { h: 0.12 * fbm(u * 6, v * 6, 6), c: Math.sqrt(b(u) * b(v)) + w, r: 0.92 } },
  camo: (u, v) => { const a = fbm(u * 5 + 3, v * 5, 5, 3), b = fbm(u * 6, v * 6 + 9, 6, 3); return { h: 0.14 * fbm(u * 5, v * 5 + 2, 5), c: a > 0.56 ? 0.52 : b > 0.56 ? 1.42 : b < 0.4 ? 0.78 : 1.02, r: 0.9 } },
  steel: (u, v) => { const s = fbm(u * 3, v * 40, 3, 3) * 0.12 + fbm(u * 4, v * 4, 4) * 0.4, d = st(0.7, 0.86, fbm(u * 9, v * 9, 9)); return { h: 0.1 * s - 0.12 * d, c: 0.78 + 0.45 * s - 0.2 * d, r: 0.3 + 0.28 * fbm(u * 6, v * 6 + 3, 6), m: 1 } },
  mail: (u, v) => { const X = u * 30, Y = v * 34, o = Math.floor(Y) % 2 * 0.5, x = (X + o) % 1 - 0.5, y = Y % 1 - 0.5, d = Math.hypot(x, y * 0.9), ring = Math.exp(-(((d - 0.36) / 0.13) ** 2)); return { h: 0.9 * ring, c: 0.4 + 0.85 * ring, r: 0.42, m: 0.9 } },
  nylon: (u, v) => { const g = Math.max(Math.exp(-((tri(u * 16) / 0.09) ** 2)), Math.exp(-((tri(v * 16) / 0.09) ** 2))), f = fbm(u * 4, v * 4, 4); return { h: 0.12 * g + 0.5 * f, c: 0.86 + 0.18 * g + 0.2 * (f - 0.5), r: 0.62 } },
  straw: (u, v) => { const X = u * 12, Y = v * 12, a = (Math.floor(X) + Math.floor(Y)) % 2, s = a ? Math.sin((X % 1) * Math.PI) : Math.sin((Y % 1) * Math.PI), l = a ? tri(Y * 3) : tri(X * 3); return { h: 0.7 * s + 0.15 * l, c: 0.62 + 0.5 * s + 0.12 * l, r: 0.85 } },
  fur: (u, v) => { const n = fbm(u * 24 + 2 * fbm(u * 4, v * 4, 4), v * 7, 24, 3); return { h: 0.9 * n, c: 0.45 + 1.05 * n, r: 0.98 } },
  suit: (u, v) => { const X = u * 14, Y = v * 16, o = Math.floor(Y) % 2 * 0.5, x = Math.abs((X + o) % 1 - 0.5), y = Math.abs(Y % 1 - 0.5), e = Math.max(x * 1.15 + y * 0.58, y * 1.16), g = st(0.42, 0.5, e); return { h: 0.35 * (1 - g), c: 1.04 - 0.3 * g, r: 0.42 + 0.25 * g } },
  rubber: (u, v) => { const f = fbm(u * 3, v * 3, 3); return { h: 0.05 * f, c: 0.94 + 0.12 * f, r: 0.34 } },
}
/** Pieces cut from the painted outfits: [file, u0, v0, u1, v1, turn]. */
const CUTS = { shirt: ['Ranger', 0.303, 0.732, 0.507, 0.962], denim: ['Ranger', 0.018, 0.715, 0.238, 0.962], hide: ['Peasant', 0.475, 0.67, 0.58, 0.95] }
export async function buildWear() {
  const color = new Pic(N, N, [MID, MID, MID]), normal = new Pic(N, N, [0.5, 0.5, 1]), orm = new Pic(N, N, [1, 0.8, 0]), o = [0, 0, 0]; const set = (p, x, y, r, g, b) => { const j = (y * N + x) * 3; p.d[j] = r; p.d[j + 1] = g; p.d[j + 2] = b }
  for (const [name, [x0, y0, s]] of Object.entries(WEAR)) {
    const h = new Float32Array(s * s), c = new Float32Array(s * s), r = new Float32Array(s * s), m = new Float32Array(s * s), extra = new Float32Array(s * s * 2)
    if (CUTS[name]) {
      const [f, u0, v0, u1, v1] = CUTS[name], base = `${UO}Textures/${f}/T_${f}_`, C = await Pic.load(base + 'BaseColor.png', 2048), M = await Pic.load(base + 'Normal.png', 2048, true), Q = await Pic.load(base + 'ORM.png', 1024, true); let mean = 0
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = u0 + (u1 - u0) * (x + 0.5) / s, v = v0 + (v1 - v0) * (y + 0.5) / s, i = y * s + x; C.at(u, v, o); c[i] = lum(...o); mean += c[i] / (s * s); M.at(u, v, o); extra[i * 2] = o[0] * 2 - 1; extra[i * 2 + 1] = o[1] * 2 - 1; Q.at(u, v, o); r[i] = o[1] }
      for (let i = 0; i < s * s; i++) { const k = c[i] / mean; c[i] = 1 + (k - 1) * 0.75 } if (name === 'denim') for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const w = Math.sin((x + y) * TAU / 5); c[y * s + x] *= 1 + 0.07 * w + 0.05 * (hash(x, y) - 0.5); h[y * s + x] = 0.03 * w; r[y * s + x] = 0.92 }
    } else for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const q = RULES[name]((x + 0.5) / s, (y + 0.5) / s), i = y * s + x; h[i] = q.h; c[i] = q.c; r[i] = q.r; m[i] = q.m ?? 0 }
    { let a = 0; for (const v of c) a += v / c.length; for (let i = 0; i < c.length; i++) c[i] /= a }
    const H = (x, y) => h[((y + s) % s) * s + (x + s) % s], amp = name === 'mail' ? 3 : name === 'fur' ? 2.2 : 2.6
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = y * s + x, v = Math.min(1, c[i] * MID), nx = (H(x - 1, y) - H(x + 1, y)) * amp + extra[i * 2], ny = (H(x, y + 1) - H(x, y - 1)) * amp + extra[i * 2 + 1], l = Math.hypot(nx, ny, 1); set(color, x0 + x, y0 + y, v, v, v); set(normal, x0 + x, y0 + y, (nx / l + 1) / 2, (ny / l + 1) / 2, (1 / l + 1) / 2); set(orm, x0 + x, y0 + y, 1, r[i], m[i]) }
  } return { color, normal, orm }
}
