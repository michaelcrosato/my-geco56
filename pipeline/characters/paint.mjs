// Texture work on plain arrays: baking pieces of many pictures into one, packing, filling gaps, taking the colour out so that it can be put back per region.
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
export const LIN = Float32Array.from({ length: 256 }, (_, i) => { const a = i / 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4 })
export const toLin = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, toSrgb = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055
export const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => LIN[v]) }
export const toHex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, toSrgb(v))) * 255).toString(16).padStart(2, '0')).join('')
export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** A picture as floats. Colour pictures are linear light, others plain 0..1. */
export class Pic {
  constructor(w, h, fill = [0, 0, 0]) { this.w = w; this.h = h; this.d = new Float32Array(w * h * 3); this.on = new Uint8Array(w * h); if (fill.some((v) => v)) for (let i = 0; i < w * h; i++) this.d.set(fill, i * 3) }
  static async load(file, size, linear) { const s = sharp(file, { limitInputPixels: false }).removeAlpha().toColourspace('srgb'); if (size) s.resize(size, size, { kernel: 'lanczos3', fit: 'fill' }); const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }), p = new Pic(info.width, info.height); for (let i = 0, n = info.width * info.height; i < n; i++) for (let c = 0; c < 3; c++) { const v = data[i * info.channels + Math.min(c, info.channels - 1)]; p.d[i * 3 + c] = linear ? v / 255 : LIN[v] } p.on.fill(1); return p }
  /** Bilinear sample at u, v (0..1, wrapping). */
  at(u, v, out) { const x = u * this.w - 0.5, y = v * this.h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, W = this.w, H = this.h, a = ((y0 % H + H) % H) * W, b = (((y0 + 1) % H + H) % H) * W, l = (x0 % W + W) % W, r = ((x0 + 1) % W + W) % W; for (let c = 0; c < 3; c++) out[c] = (this.d[(a + l) * 3 + c] * (1 - fx) + this.d[(a + r) * 3 + c] * fx) * (1 - fy) + (this.d[(b + l) * 3 + c] * (1 - fx) + this.d[(b + r) * 3 + c] * fx) * fy; return out }
  /** Fills everything not yet painted with the nearest painted colour. */
  bleed(max = 1e9) {
    const { w, h, on, d } = this; let front = []; for (let i = 0; i < w * h; i++) if (on[i]) front.push(i)
    for (let step = 0; front.length && step < max; step++) { const next = []; for (const i of front) { const x = i % w, y = (i / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (on[j]) continue; on[j] = 1; d[j * 3] = d[i * 3]; d[j * 3 + 1] = d[i * 3 + 1]; d[j * 3 + 2] = d[i * 3 + 2]; next.push(j) } } front = next }
    return this
  }
  /** Averages down by a whole number. */
  half(k = 2) { const p = new Pic(this.w / k, this.h / k); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += this.d[((y * k + j) * this.w + x * k + i) * 3 + c]; p.d[(y * p.w + x) * 3 + c] = s / (k * k) } p.on.fill(1); return p }
  unit() { const d = this.d; for (let i = 0; i < d.length; i += 3) { const x = d[i] * 2 - 1, y = d[i + 1] * 2 - 1, z = Math.max(0.05, d[i + 2] * 2 - 1), l = Math.hypot(x, y, z); d[i] = (x / l + 1) / 2; d[i + 1] = (y / l + 1) / 2; d[i + 2] = (z / l + 1) / 2 } return this }
  async save(file, { linear = false, quality = 82, effort = 6, chroma } = {}) { const b = Buffer.alloc(this.w * this.h * 3); for (let i = 0; i < b.length; i++) b[i] = Math.round(Math.min(1, Math.max(0, linear ? this.d[i] : toSrgb(this.d[i]))) * 255); fs.mkdirSync(path.dirname(file), { recursive: true }); await sharp(b, { raw: { width: this.w, height: this.h, channels: 3 } }).webp({ quality, effort, smartSubsample: chroma ?? true }).toFile(file); return fs.statSync(file).size }
}
/** Calls fn(x, y, u, v, w) for every pixel a triangle covers, grown by a little so that seams are safe. Points are in pixels. */
export function eachPixel(ax, ay, bx, by, cx, cy, W, H, fn, grow = 0.75) {
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-9) return
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - grow)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + grow)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - grow)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + grow)), la = Math.hypot(cx - bx, cy - by) * grow / Math.abs(area), lb = Math.hypot(ax - cx, ay - cy) * grow / Math.abs(area), lc = Math.hypot(bx - ax, by - ay) * grow / Math.abs(area)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, a = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, b = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, c = 1 - a - b; if (a >= -la && b >= -lb && c >= -lc) fn(x, y, a, b, c, a >= 0 && b >= 0 && c >= 0) }
}
/** Packs rectangles [{ w, h }] into a square; gives x, y to each. Returns false when they do not fit. */
export function pack(rects, size) {
  let free = [{ x: 0, y: 0, w: size, h: size }]
  for (const r of [...rects].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h)) {
    let best, bs = 1e9; for (const f of free) if (r.w <= f.w && r.h <= f.h) { const s = Math.min(f.w - r.w, f.h - r.h); if (s < bs || (s === bs && f.y + f.x < best.y + best.x)) { bs = s; best = f } } if (!best) return false
    r.x = best.x; r.y = best.y; const next = []
    for (const f of free) { if (r.x >= f.x + f.w || r.x + r.w <= f.x || r.y >= f.y + f.h || r.y + r.h <= f.y) { next.push(f); continue } if (r.x > f.x) next.push({ x: f.x, y: f.y, w: r.x - f.x, h: f.h }); if (r.x + r.w < f.x + f.w) next.push({ x: r.x + r.w, y: f.y, w: f.x + f.w - r.x - r.w, h: f.h }); if (r.y > f.y) next.push({ x: f.x, y: f.y, w: f.w, h: r.y - f.y }); if (r.y + r.h < f.y + f.h) next.push({ x: f.x, y: r.y + r.h, w: f.w, h: f.y + f.h - r.y - r.h }) }
    free = next.filter((a, i) => !next.some((b, j) => i !== j && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (i > j || a.w * a.h < b.w * b.h)))
  }
  return true
}
