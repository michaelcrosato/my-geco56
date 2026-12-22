// Number pictures for the surface pipeline: planes of floats that wrap around at the edges, as tiling textures do.
import fs from 'node:fs'
import sharp from 'sharp'
sharp.concurrency(1); sharp.cache(false)

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const lin = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
export const srgb = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255)
export const toHex = (c) => '#' + c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('')
export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const LIN8 = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255))
const plane = (n) => new Float32Array(n)

/** Reads an image as planes of 0..1. srgb: true gives linear light. */
export async function load(file, { size, w = size, h = size, light = false, channels } = {}) {
  const src = sharp(file), m = await src.metadata(), deep = m.depth === 'ushort'
  let s = src; if (w && (m.width !== w || m.height !== h)) s = s.resize(w, h, { fit: 'fill', kernel: 'lanczos3' })
  const { data, info } = await (deep ? s.toColourspace(m.channels === 1 ? 'grey16' : 'rgb16').raw({ depth: 'ushort' }) : s.raw()).toBuffer({ resolveWithObject: true })
  const px = deep ? new Uint16Array(data.buffer, data.byteOffset, data.length / 2) : data, c = info.channels, n = info.width * info.height, k = 1 / (deep ? 65535 : 255), out = []
  for (let j = 0; j < Math.min(c, channels ?? c); j++) { const p = plane(n); for (let i = 0; i < n; i++) { const v = px[i * c + j]; p[i] = light ? deep ? lin(v * k) : LIN8[v] : v * k } out.push(p) }
  return { w: info.width, h: info.height, p: out }
}
/** Puts copies of a picture beside or below each other until it is square. For brickwork, course is the row of a joint (0..1) and slide how far the second copy is moved along it, so that it does not stand under the first. */
export function square(im, course = 0, slide = 0) {
  const { w, h } = im; if (w === h) return im
  const n = Math.max(w, h), c = Math.round(course * h), p = im.p.map((s) => { const d = plane(n * n); for (let y = 0; y < n; y++) { const k = Math.floor(y / h), o = ((y + c) % h) * w, m = Math.round(k * slide * w); for (let x = 0; x < n; x++) d[y * n + x] = s[o + (x + m) % w] } return d })
  return { w: n, h: n, p }
}

/** Gaussian blur that wraps around. Three running averages, so the cost does not depend on the width. */
export function blur(src, w, h, sigma, wrapY = true) {
  if (sigma < 0.3) return src.slice()
  if (sigma < 2.2) return smallBlur(src, w, h, sigma, wrapY)
  const ideal = Math.sqrt(4 * sigma * sigma + 1); let lo = Math.floor(ideal); if (lo % 2 === 0) lo--
  const m = Math.round((12 * sigma * sigma - 3 * lo * lo - 12 * lo - 9) / (-4 * lo - 4)), sizes = [0, 1, 2].map((i) => i < m ? lo : lo + 2)
  let a = src.slice(), b = plane(w * h)
  for (const s of sizes) { boxH(a, b, w, h, s >> 1); [a, b] = [b, a] }
  for (const s of sizes) { boxV(a, b, w, h, s >> 1, wrapY); [a, b] = [b, a] }
  return a
}
function boxH(s, d, w, h, r) {
  const k = 1 / (2 * r + 1)
  for (let y = 0; y < h; y++) { const o = y * w; let t = 0; for (let i = -r; i <= r; i++) t += s[o + ((i % w) + w) % w]; for (let x = 0; x < w; x++) { d[o + x] = t * k; t += s[o + (x + r + 1) % w] - s[o + (((x - r) % w) + w) % w] } }
}
function boxV(s, d, w, h, r, wrap) {
  const k = 1 / (2 * r + 1), at = wrap ? (y) => ((y % h) + h) % h * w : (y) => clamp(y, 0, h - 1) * w, t = new Float64Array(w)
  for (let i = -r; i <= r; i++) { const o = at(i); for (let x = 0; x < w; x++) t[x] += s[o + x] }
  for (let y = 0; y < h; y++) { const o = y * w, a = at(y + r + 1), b = at(y - r); for (let x = 0; x < w; x++) { d[o + x] = t[x] * k; t[x] += s[a + x] - s[b + x] } }
}
function smallBlur(s, w, h, sigma, wrapY) {
  const r = Math.ceil(sigma * 2.6), ker = []; let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); ker.push(v); sum += v } for (let i = 0; i < ker.length; i++) ker[i] /= sum
  const a = plane(w * h), b = plane(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let i = -r; i <= r; i++) t += s[y * w + (x + i + w) % w] * ker[i + r]; a[y * w + x] = t }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const o = (wrapY ? (y + i + h) % h : clamp(y + i, 0, h - 1)) * w, k = ker[i + r]; for (let x = 0; x < w; x++) b[y * w + x] += a[o + x] * k }
  return b
}
/** Halves a plane with a soft filter, wrapping around. */
export function half(s, w, h) {
  const W = w >> 1, H = h >> 1, t = plane(W * h), d = plane(W * H), K = [0.125, 0.375, 0.375, 0.125]
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = 0; i < 4; i++) v += s[y * w + (2 * x - 1 + i + w) % w] * K[i]; t[y * W + x] = v }
  for (let y = 0; y < H; y++) for (let i = 0; i < 4; i++) { const o = (2 * y - 1 + i + h) % h * W; for (let x = 0; x < W; x++) d[y * W + x] += t[o + x] * K[i] }
  return d
}
/** Reads a plane between its points, wrapping around. */
export function bilinear(s, w, h, x, y, wrapY = true) {
  x -= Math.floor(x / w) * w; if (wrapY) y -= Math.floor(y / h) * h; else y = clamp(y, 0, h - 1)
  const x0 = Math.floor(x) % w, y0 = Math.floor(y) % h, x1 = (x0 + 1) % w, y1 = wrapY ? (y0 + 1) % h : Math.min(h - 1, y0 + 1), fx = x - Math.floor(x), fy = y - Math.floor(y)
  return (s[y0 * w + x0] * (1 - fx) + s[y0 * w + x1] * fx) * (1 - fy) + (s[y1 * w + x0] * (1 - fx) + s[y1 * w + x1] * fx) * fy
}
export function stats(s) { let m = 0, v = 0; for (const x of s) m += x; m /= s.length; for (const x of s) v += (x - m) ** 2; return { mean: m, sd: Math.sqrt(v / s.length) } }
/** The values below which these shares of a plane lie. */
export function percentiles(s, shares) { const step = Math.max(1, Math.floor(s.length / 65536)), a = []; for (let i = 0; i < s.length; i += step) a.push(s[i]); a.sort((x, y) => x - y); return shares.map((q) => a[Math.min(a.length - 1, Math.floor(q * a.length))]) }

// ---- OKLab: lightness and colour as the eye sees them ----
export function toLab([R, G, B]) {
  const n = R.length, L = plane(n), A = plane(n), C = plane(n)
  for (let i = 0; i < n; i++) { const r = R[i], g = G[i], b = B[i], l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); L[i] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; A[i] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; C[i] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s }
  return [L, A, C]
}
export function fromLab([L, A, C]) {
  const n = L.length, R = plane(n), G = plane(n), B = plane(n)
  for (let i = 0; i < n; i++) { const l = (L[i] + 0.3963377774 * A[i] + 0.2158037573 * C[i]) ** 3, m = (L[i] - 0.1055613458 * A[i] - 0.0638541728 * C[i]) ** 3, s = (L[i] - 0.0894841775 * A[i] - 1.291485548 * C[i]) ** 3; R[i] = Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s); G[i] = Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s); B[i] = Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) }
  return [R, G, B]
}
export const labOf = (c) => toLab(c.map((v) => Float32Array.of(v))).map((p) => p[0])

/**
 * Turns photographic grain into small clean patches with crisp borders, as a painter would: each point takes the
 * average of the calmest of eight wedges around it (generalised Kuwahara filter).
 */
export function paint(planes, w, h, radius) {
  const R = Math.ceil(radius), zeta = 2 / radius, eta = (zeta + Math.cos(Math.PI / 8)) / Math.sin(Math.PI / 8) ** 2, taps = []
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    let vx = x / radius, vy = y / radius; const d2 = vx * vx + vy * vy; if (d2 > 1) continue
    const W = new Array(8); let sum = 0
    const four = (o) => { const xx = zeta - eta * vx * vx, yy = zeta - eta * vy * vy; for (const [k, v] of [[0, vy + xx], [2, -vx + yy], [4, -vy + xx], [6, vx + yy]]) { const z = Math.max(0, v); sum += W[k + o] = z * z } }
    four(0); [vx, vy] = [Math.SQRT1_2 * (vx - vy), Math.SQRT1_2 * (vx + vy)]; four(1)
    if (sum > 0) { const g = Math.exp(-3.125 * d2) / sum; for (let k = 0; k < 8; k++) if (W[k] * g > 1e-4) taps.push([x, y, k, W[k] * g]) }
  }
  const total = new Float64Array(8); for (const t of taps) total[t[2]] += t[3]
  const nt = taps.length, tx = Int16Array.from(taps, (t) => t[0]), ty = Int16Array.from(taps, (t) => t[1]), tk = Uint8Array.from(taps, (t) => t[2]), tw = Float32Array.from(taps, (t) => t[3] / total[t[2]])
  const [P, Q, S] = planes, out = planes.map(() => plane(w * h)), m0 = new Float64Array(8), m1 = new Float64Array(8), m2 = new Float64Array(8), sq = new Float64Array(8)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    m0.fill(0); m1.fill(0); m2.fill(0); sq.fill(0)
    for (let t = 0; t < nt; t++) { const i = ((y + ty[t] + h) % h) * w + (x + tx[t] + w) % w, k = tk[t], g = tw[t], a = P[i], b = Q[i], c = S[i]; m0[k] += a * g; m1[k] += b * g; m2[k] += c * g; sq[k] += (a * a + b * b + c * c) * g }
    let s = 0, r0 = 0, r1 = 0, r2 = 0
    for (let k = 0; k < 8; k++) { const v = Math.max(0, sq[k] - m0[k] ** 2 - m1[k] ** 2 - m2[k] ** 2) * 65025, g = 1 / (1 + v * v * v * v * 1e-4 + v * v); s += g; r0 += m0[k] * g; r1 += m1[k] * g; r2 += m2[k] * g }
    const i = y * w + x; out[0][i] = r0 / s; out[1][i] = r1 / s; out[2][i] = r2 / s
  }
  return out
}

/** Bottom row first: these files are drawn with v = 0 at their first row. */
export function flip(planes, w, h) { return planes.map((s) => { const d = plane(w * h); for (let y = 0; y < h; y++) d.set(s.subarray(y * w, y * w + w), (h - 1 - y) * w); return d }) }
/** Packs 0..1 planes into bytes. */
export function bytes(planes) { const c = planes.length, n = planes[0].length, b = Buffer.alloc(n * c); for (let j = 0; j < c; j++) { const s = planes[j]; for (let i = 0; i < n; i++) { const v = s[i] * 255 + 0.5; b[i * c + j] = v < 0 ? 0 : v > 255 ? 255 : v } } return b }
/** Saves planes as WebP at the quality asked for, or lower (down to least) until it is at most max bytes. */
export async function webp(file, planes, w, h, { quality = 80, least = quality, max = Infinity, ...o } = {}) {
  const raw = bytes(planes), at = (q, effort) => sharp(raw, { raw: { width: w, height: h, channels: planes.length } }).webp({ smartSubsample: true, ...o, quality: q, effort }).toBuffer()
  let q = quality, b = await at(q, 4)
  if (b.length > max) { let lo = least, hi = quality; while (hi - lo > 2) { const m = (lo + hi) >> 1; if ((await at(m, 4)).length > max) hi = m; else lo = m } q = lo }
  b = await at(q, 6); fs.writeFileSync(file, b); return b.length
}
export { sharp }
