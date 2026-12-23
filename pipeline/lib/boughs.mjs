// Paints boughs for the realistic trees out of scanned leaves and sprigs: every leaf is a picture laid down in space, one above the other,
// so that a bough has real overlaps, slopes for the light and shade between its leaves. Gives colour with transparency, and normals.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { rng } from './leaves.mjs'

const file = (dir, n) => path.join(dir, fs.readdirSync(dir).find((f) => f.startsWith(n + '.')))
const RAD = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))

/** Single leaves or sprigs out of a scan. boxes: [x, y, w, h, turn] in parts of the picture; turn is how many degrees to turn it so that its stalk is below and its tip above. */
export async function sprites(dir, boxes, { tone = [1, 1, 1], sat = 1 } = {}) {
  const color = file(dir, 'color'), { width: W, height: H } = await sharp(color).metadata(), rgb = await sharp(color).removeAlpha().toColourspace('srgb').raw().toBuffer(), al = await sharp(file(dir, 'opacity')).resize(W, H).toColourspace('b-w').extractChannel(0).raw().toBuffer()
  return boxes.map(([x, y, w, h, turn = 0]) => {
    const X = Math.round(x * W), Y = Math.round(y * H), w0 = Math.round(w * W), h0 = Math.round(h * H), quarter = Math.abs(Math.round(turn / 90)) % 2, sw = quarter ? h0 : w0, sh = quarter ? w0 : h0, d = new Float32Array(sw * sh * 4), c = Math.cos(turn * RAD), s = Math.sin(turn * RAD)
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
      const u = i - (sw - 1) / 2, v = j - (sh - 1) / 2, a = Math.round(c * u + s * v + (w0 - 1) / 2), b = Math.round(-s * u + c * v + (h0 - 1) / 2), k = (j * sw + i) * 4; if (a < 0 || b < 0 || a >= w0 || b >= h0) continue
      const q = (Y + b) * W + X + a; if (Y + b >= H || X + a >= W) continue; const p = [0, 1, 2].map((n) => (rgb[q * 3 + n] / 255) ** 2.2), g = p[0] * 0.3 + p[1] * 0.6 + p[2] * 0.1
      for (let n = 0; n < 3; n++) d[k + n] = Math.max(0, mix(g, p[n], sat)) * tone[n]; d[k + 3] = al[q] / 255
    }
    // specks beside the leaf are dust on the scanner: only the largest patch stays
    const id = new Int32Array(sw * sh).fill(-1); let best = -1, most = 0; for (let k = 0, n = 0; k < id.length; k++) if (id[k] < 0 && d[k * 4 + 3] > 0.3) { const st = [k]; id[k] = n; let size = 0; while (st.length) { const e = st.pop(); size++; const ex = e % sw; for (const f of [ex ? e - 1 : -1, ex < sw - 1 ? e + 1 : -1, e - sw, e + sw]) if (f >= 0 && f < id.length && id[f] < 0 && d[f * 4 + 3] > 0.3) { id[f] = n; st.push(f) } } if (size > most) { most = size; best = n } n++ }
    for (let k = 0; k < id.length; k++) if (id[k] !== best && !(d[k * 4 + 3] > 0 && [1, -1, sw, -sw].some((o) => id[k + o] === best))) d[k * 4 + 3] = 0
    return { d, w: sw, h: sh }
  })
}

/** One picture in the making: S pixels wide for `metres` metres; x to the right, y up from the lower edge, z towards the eye. */
export class Bough {
  constructor(S, metres, seed) { this.S = S; this.k = S / metres; this.m = metres; this.r = rng(seed); const n = S * S; this.c = new Float32Array(n * 3); this.a = new Float32Array(n); this.z = new Float32Array(n).fill(-1e9); this.n = new Float32Array(n * 3) }
  rand(a = 0, b = 1) { return a + (b - a) * this.r() }
  dot(q, rgb, alpha, z, nx, ny, nz) { if (alpha < 0.35 || z < this.z[q]) { if (this.a[q] < alpha && this.a[q] < 0.35) { this.a[q] = alpha; for (let i = 0; i < 3; i++) this.c[q * 3 + i] = rgb[i]; this.n[q * 3] = nx; this.n[q * 3 + 1] = ny; this.n[q * 3 + 2] = nz } return } this.z[q] = z; this.a[q] = Math.max(this.a[q], alpha); for (let i = 0; i < 3; i++) this.c[q * 3 + i] = rgb[i]; this.n[q * 3] = nx; this.n[q * 3 + 1] = ny; this.n[q * 3 + 2] = nz }
  /** Lays a leaf down. dir: where its tip points, 0 is up, in degrees; pitch lifts the tip, roll turns it about its rib; fold bends the halves up. */
  leaf(sp, x, y, z, dir, long, { pitch = 0, roll = 0, fold = 0.25, tone = 1, tint = [1, 1, 1], curl = 0 } = {}) {
    const S = this.S, k = this.k, px = long * k / sp.h, wide = sp.w * px, cp = Math.cos(pitch * RAD), cr = Math.cos(roll * RAD), sr = Math.sin(roll * RAD), sp_ = Math.sin(pitch * RAD), c = Math.cos(dir * RAD), s = Math.sin(dir * RAD), L = long * k * Math.max(0.2, cp), Wd = wide * Math.max(0.25, Math.abs(cr)), X = x * k, Y = S - y * k, R = Math.hypot(L, Wd / 2) + 1
    for (let j = Math.max(0, Math.floor(Y - R)); j <= Math.min(S - 1, Y + R); j++) for (let i = Math.max(0, Math.floor(X - R)); i <= Math.min(S - 1, X + R); i++) {
      const dx = i - X, dy = Y - j, v = (dx * s + dy * c) / L, u = (dx * c - dy * s) / Wd + curl * v * v * 0.3; if (v < 0 || v >= 1 || u <= -0.5 || u >= 0.5) continue
      const fx = (u + 0.5) * sp.w - 0.5, fy = (1 - v) * sp.h - 0.5, x0 = Math.max(0, Math.floor(fx)), y0 = Math.max(0, Math.floor(fy)), x1 = Math.min(sp.w - 1, x0 + 1), y1 = Math.min(sp.h - 1, y0 + 1), tx = clamp(fx - x0), ty = clamp(fy - y0); let al = 0; const rgb = [0, 0, 0]
      for (const [a, b, w] of [[x0, y0, (1 - tx) * (1 - ty)], [x1, y0, tx * (1 - ty)], [x0, y1, (1 - tx) * ty], [x1, y1, tx * ty]]) { const q = (b * sp.w + a) * 4, m = w * sp.d[q + 3]; al += m; for (let n = 0; n < 3; n++) rgb[n] += sp.d[q + n] * m } if (al < 0.02) continue
      const side = u * 2, h = z + v * long * sp_ + u * wide / k * sr + Math.abs(side) * fold * wide / k * 0.4, tn = roll * RAD - fold * side * 1.6, nx0 = -Math.sin(tn), ny0 = -sp_ + (v - 0.5) * curl * 0.6, nz = Math.max(0.25, Math.cos(tn)), nx = nx0 * c + ny0 * s, ny = -nx0 * s + ny0 * c, l = Math.hypot(nx, ny, nz)
      this.dot(j * S + i, rgb.map((q, n) => q / al * tone * tint[n]), al, h, nx / l, ny / l, nz / l)
    }
  }
  /** A stalk through points [x, y, z] with a radius at its beginning and end. */
  stalk(pts, r0, r1, rgb) {
    const S = this.S, k = this.k; let run = 0; const len = pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay, az] = pts[i - 1], [bx, by, bz] = pts[i], l = Math.hypot(bx - ax, by - ay) || 1e-6, n = Math.ceil(l * k * 1.5), ux = (bx - ax) / l, uy = (by - ay) / l
      for (let q = 0; q <= n; q++) { const t = q / n, r = Math.max(0.55 / k, mix(r0, r1, (run + t * l) / len)), w = Math.ceil(r * k); for (let o = -w; o <= w; o++) { const f = o / (r * k); if (Math.abs(f) > 1) continue; const x = Math.round((ax + (bx - ax) * t + uy * f * r) * k), y = Math.round(S - (ay + (by - ay) * t - ux * f * r) * k); if (x < 0 || y < 0 || x >= S || y >= S) continue; const h = Math.sqrt(1 - f * f * 0.95), g = 0.75 + 0.5 * Math.abs(Math.sin((run + t * l) * 420 + f * 2)) * 0.5; this.dot(y * S + x, rgb.map((v) => v * g), 1, az + (bz - az) * t + h * r, uy * f, -ux * f, h) } }
      run += l
    }
  }
  /** Snow on what lies on top: in lumps that also close the gaps between needles. */
  snow(amount, seed) {
    const S = this.S, R = Math.round(S * 0.011), blur = box(box(this.a, S, R), S, R), n = lumps(S, seed, S / 26), n2 = lumps(S, seed + 'b', S / 90)
    const cover = new Float32Array(S * S); for (let q = 0; q < cover.length; q++) cover[q] = blur[q] < 0.3 ? 0 : clamp((blur[q] * 1.25 + (n[q] - 0.5) * 0.85 + (n2[q] - 0.5) * 0.3 - (1 - amount) * 1.15) * 7)
    const h = box(cover, S, Math.round(R * 0.8)); for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const q = j * S + i, m = cover[q]; if (m < 0.02) continue; const sx = (h[q - 1] - h[q + 1]) * 9, sy = (h[q + S] - h[q - S]) * 9, l = Math.hypot(sx, sy, 1), tone = 0.66 + 0.16 * n2[q]; for (const [e, v] of [[0, tone * 0.97], [1, tone], [2, tone * 1.045]]) this.c[q * 3 + e] = mix(this.a[q] > 0.3 ? this.c[q * 3 + e] : v, v, m); this.a[q] = Math.max(this.a[q], m); this.n[q * 3] = mix(this.n[q * 3], sx / l, m); this.n[q * 3 + 1] = mix(this.n[q * 3 + 1], -sy / l, m); this.n[q * 3 + 2] = mix(this.n[q * 3 + 2] || 1, 1 / l, m) }
  }
  /** Leaves that lie under others get less light. */
  shade(depth, dark = 0.5) {
    const S = this.S, n = S * S, z = new Float32Array(n), w = new Float32Array(n); for (let q = 0; q < n; q++) if (this.a[q] > 0.35 && this.z[q] > -1e8) { z[q] = this.z[q]; w[q] = 1 }
    const R = Math.max(2, Math.round(S * 0.014)), Z = box(box(z, S, R), S, R), W = box(box(w, S, R), S, R); for (let q = 0; q < n; q++) if (w[q]) { const d = (Z[q] / Math.max(1e-3, W[q]) - z[q]) / depth, m = clamp(1 - d * 0.55, dark, 1.12); for (let i = 0; i < 3; i++) this.c[q * 3 + i] *= m }
  }
}
function box(a, S, R) { const b = new Float32Array(a.length), c = new Float32Array(a.length), n = 2 * R + 1; for (let j = 0; j < S; j++) { let s = 0; for (let i = -R; i < S; i++) { if (i + R < S) s += a[j * S + i + R]; if (i - R - 1 >= 0) s -= a[j * S + i - R - 1]; if (i >= 0) b[j * S + i] = s / n } } for (let i = 0; i < S; i++) { let s = 0; for (let j = -R; j < S; j++) { if (j + R < S) s += b[(j + R) * S + i]; if (j - R - 1 >= 0) s -= b[(j - R - 1) * S + i]; if (j >= 0) c[j * S + i] = s / n } } return c }
function lumps(S, seed, size) { const r = rng('lumps' + seed), N = Math.ceil(S / size) + 2, g = Float32Array.from({ length: N * N }, () => r()), o = new Float32Array(S * S), e = (t) => t * t * (3 - 2 * t); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i / size, y = j / size, a = Math.floor(x), b = Math.floor(y), u = e(x - a), v = e(y - b); o[j * S + i] = mix(mix(g[b * N + a], g[b * N + a + 1], u), mix(g[(b + 1) * N + a], g[(b + 1) * N + a + 1], u), v) } return o }

/** Puts four pictures on one sheet, two by two, half as large as they were painted. Files are written for the texture tools: colour with transparency, and normals. */
export async function sheet(cells, to) {
  const S = cells[0].S, W = S * 2, rgba = Buffer.alloc(W * W * 4), nor = Buffer.alloc(W * W * 3, 128); for (let i = 2; i < nor.length; i += 3) nor[i] = 255
  cells.forEach((b, n) => { const X = (n % 2) * S, Y = (n >> 1) * S; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = j * S + i, p = ((Y + j) * W + X + i); for (let e = 0; e < 3; e++) rgba[p * 4 + e] = Math.round(255 * clamp(b.c[q * 3 + e]) ** (1 / 2.2)); rgba[p * 4 + 3] = Math.round(255 * clamp(b.a[q])); if (b.a[q] > 0.1) for (let e = 0; e < 3; e++) nor[p * 3 + e] = Math.round(127.5 + 127.5 * clamp(b.n[q * 3 + e], -1, 1)) } })
  fs.mkdirSync(path.dirname(to), { recursive: true }); await sharp(rgba, { raw: { width: W, height: W, channels: 4 } }).png({ compressionLevel: 6 }).toFile(to + '.png'); await sharp(nor, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 6 }).toFile(to + '_n.png'); return { map: to + '.png', normal: to + '_n.png' }
}
