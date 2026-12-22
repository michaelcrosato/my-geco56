// One scanned material → color.webp, normal.webp, orm.webp (and glow.webp), cleaned, evened out and brought to believable colours.
import fs from 'node:fs'
import path from 'node:path'
import { bilinear, blur, clamp, flip, fromLab, half, hex, lin, load, lum, mix, paint, percentiles, smooth, square, srgb, stats, toHex, toLab, webp } from './img.mjs'

const N = 1024
const FIND = { color: /_Color\.|_diff_|_diffuse_|_col(or)?_/i, normal: /NormalGL|_nor_gl_/i, rough: /Roughness|_rough_/i, ao: /AmbientOcclusion|_ao_/i, height: /Displacement|_disp_/i, metal: /Metalness|_metal_/i, alpha: /Opacity|_mask_|_alpha_/i, glow: /Emission|_emi/i }

/** Cuts out a part of a tiling picture and blends its left and right edges so that it tiles again. */
function crop(s, [x0, y0, x1, y1], seam = 0.12) {
  const d = new Float32Array(N * N), W = (x1 - x0) * N, H = (y1 - y0) * N, S = seam * W
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * (W - S), v = y0 * N + y / N * H, a = bilinear(s, N, N, x0 * N + S + u, v)
    // Past the seam the picture is itself; inside it fades over from what lies beyond the right edge.
    const t = smooth(0, 1, clamp((W - S - u) / S)); d[y * N + x] = t >= 1 ? a : a * t + bilinear(s, N, N, x0 * N + u - (W - S) + S, v) * (1 - t)
  }
  return d
}

export async function makeSurface(r, SRC, OUT) {
  const dir = path.join(SRC, `mat-${r.src}`), files = fs.readdirSync(dir), out = path.join(OUT, r.name); fs.mkdirSync(out, { recursive: true })
  const read = async (k, light, ch) => {
    const f = files.find((x) => FIND[k].test(x)); if (!f) return null
    const im = await load(path.join(dir, f), { light, channels: ch }), long = Math.max(im.w, im.h) / Math.min(im.w, im.h) > 1.5
    let q = long ? square(im) : im.w === N && im.h === N ? im : await load(path.join(dir, f), { size: N, light, channels: ch })
    return r.crop ? q.p.map((p) => crop(p, r.crop, r.seam)) : q.p
  }
  const [color, normal, rough, ao0, height, metal0, alpha, glow] = await Promise.all([read('color', true, 3), read('normal', false, 3), read('rough', false, 1), read('ao', false, 1), read('height', false, 1), r.metal ? read('metal', false, 1) : null, r.cut || r.cutless ? read('alpha', false, 1) : null, r.glow ? read('glow', true, 3) : null])
  const n = N * N, h0 = height?.[0] ?? new Float32Array(n).fill(0.5), rf = rough?.[0] ?? new Float32Array(n).fill(0.8)

  // Height: large swells away, stretched to use the whole range.
  const swell = blur(h0, N, N, 150), h = h0.map((v, i) => v - swell[i] * 0.75), [lo, hi] = percentiles(h, [0.01, 0.99]); for (let i = 0; i < n; i++) h[i] = clamp((h[i] - lo) / Math.max(1e-4, hi - lo))
  // Hollows and rims, at two sizes.
  const cav = new Float32Array(n); for (const [s, k] of [[3, 0.45], [11, 0.55]]) { const b = blur(h, N, N, s); for (let i = 0; i < n; i++) b[i] = h[i] - b[i]; const { sd } = stats(b); if (sd > 1e-4) for (let i = 0; i < n; i++) cav[i] += clamp(b[i] / sd, -2.5, 2.5) * k }
  const ao = ao0?.[0] ?? cav.map((v) => clamp(0.92 + Math.min(0, v) * 0.16))

  // Colour, in a space where lightness and hue can be changed alone.
  let [L, A, B] = toLab(color)
  if (r.grey) { const m = percentiles(L, [0.5])[0], mt = metal0?.[0]; for (let i = 0; i < n; i++) { const k = 1 - r.grey * (mt ? 1 - mt[i] : 1); A[i] *= k; B[i] *= k; if (mt) L[i] = mix(L[i], L[i] * 0.55, mt[i]) } void m }
  const mean = [stats(L).mean, stats(A).mean, stats(B).mean]
  if (r.flat) {
    // Take away blotches larger than a seventh of the tile, half of those half that size, and even out where the detail is strong and weak.
    const big = [L, A, B].map((p) => blur(p, N, N, 105)), mid = blur(L, N, N, 42)
    for (let i = 0; i < n; i++) { L[i] -= r.flat * (big[0][i] - mean[0]) + r.flat * 0.4 * (mid[i] - big[0][i]); A[i] -= r.flat * 0.85 * (big[1][i] - mean[1]); B[i] -= r.flat * 0.85 * (big[2][i] - mean[2]) }
    const v = blur(L.map((x) => (x - mean[0]) ** 2), N, N, 80), all = stats(v).mean; for (let i = 0; i < n; i++) L[i] = mean[0] + (L[i] - mean[0]) * clamp((all / Math.max(1e-6, v[i])) ** (0.28 * r.flat), 0.6, 1.5)
  }
  if (r.paint) { const p = paint([L, A, B], N, N, r.stroke ?? 5); for (let i = 0; i < n; i++) { L[i] = mix(L[i], p[0][i], r.paint); A[i] = mix(A[i], p[1][i], r.paint * 1.2 > 1 ? 1 : r.paint * 1.2); B[i] = mix(B[i], p[2][i], r.paint * 1.2 > 1 ? 1 : r.paint * 1.2) } }
  // Single specks far lighter or darker than the rest give a repeat away.
  if (r.flat) { const { mean: m, sd } = stats(L), k = 2.6 * sd; for (let i = 0; i < n; i++) { const d = L[i] - m; if (Math.abs(d) > k) L[i] = m + Math.sign(d) * (k + (Math.abs(d) - k) * 0.35) } }
  const sat = r.sat ?? 1, con = r.con ?? 1; for (let i = 0; i < n; i++) { L[i] = Math.max(0.01, mean[0] + (L[i] - mean[0]) * con) * (1 + 0.028 * r.edge * cav[i]); A[i] = mean[1] + (A[i] - mean[1]) * sat; B[i] = mean[2] + (B[i] - mean[2]) * sat }
  const rgb = fromLab([L, A, B]); if (r.ao) for (const p of rgb) for (let i = 0; i < n; i++) p[i] *= mix(1, ao[i], r.ao)
  if (alpha && r.cutless) for (const p of rgb) for (let i = 0; i < n; i++) p[i] *= mix(0.12, 1, alpha[0][i]) // the gaps stay solid, but dark
  // To the colour we want, inside what real surfaces reflect.
  const want = hex(r.to).map(lin), w = r.cut ? alpha[0] : null
  for (let pass = 0; pass < 4; pass++) rgb.forEach((p, c) => {
    let s = 0, t = 0; for (let i = 0; i < n; i++) { const k = w ? w[i] : 1; s += p[i] * k; t += k }
    const g = want[c] * t / Math.max(1e-6, s), top = metal0 ? 0.98 : 0.87, knee = top - 0.17
    for (let i = 0; i < n; i++) { let v = p[i] * g; if (v > knee) v = knee + (top - knee) * (1 - Math.exp(-(v - knee) / (top - knee))); p[i] = Math.max(v, 0.012) }
  })
  const avg = rgb.map((p) => stats(p).mean), col = rgb.map((p) => p.map(srgb)); if (r.cut) col.push(alpha[0])
  const sizes = {}, save = async (k, planes, w, o) => { sizes[k] = await webp(path.join(out, `${k}.webp`), flip(planes, w, w), w, w, o) }
  await save('color', col, N, { quality: r.q ?? 80, alphaQuality: 90, exact: true })

  // Relief: large slopes away, then stretched so that eight bits hold it well. bump undoes the stretch.
  let sx = new Float32Array(n), sy = new Float32Array(n), W = N
  for (let i = 0; i < n; i++) { const x = normal[0][i] * 2 - 1, y = normal[1][i] * 2 - 1, z = Math.max(0.12, normal[2][i] * 2 - 1); sx[i] = clamp(x / z, -5, 5); sy[i] = clamp(y / z, -5, 5) }
  { const k = r.flat ? 0.9 : 0, a = blur(sx, N, N, 110), b = blur(sy, N, N, 110), ma = stats(a).mean, mb = stats(b).mean; for (let i = 0; i < n; i++) { sx[i] -= k * a[i] + (1 - k) * ma; sy[i] -= k * b[i] + (1 - k) * mb } }
  const spread = sx.map((v, i) => v * v + sy[i] * sy[i]), loose = blur(spread, N, N, 1.5), ax = blur(sx, N, N, 1.5), ay = blur(sy, N, N, 1.5)
  if (r.n < N) { sx = half(sx, N, N); sy = half(sy, N, N); W = N / 2 }
  const p99 = Math.sqrt(percentiles(spread, [0.985])[0]), stretch = clamp(1.1 / Math.max(0.02, p99), 0.7, 10), nx = new Float32Array(W * W), ny = new Float32Array(W * W), nz = new Float32Array(W * W)
  for (let i = 0; i < W * W; i++) { const x = sx[i] * stretch, y = sy[i] * stretch, l = 1 / Math.sqrt(1 + x * x + y * y); nx[i] = x * l * 0.5 + 0.5; ny[i] = y * l * 0.5 + 0.5; nz[i] = l * 0.5 + 0.5 }
  await save('normal', [nx, ny, nz], W, { quality: r.nq ?? 88 })

  // Occlusion, roughness (rougher where fine relief will be lost at a distance, which stops sparkling), and metal or height.
  const [r0, r1] = r.rough, bump = r.bump ?? 1; const R = rf.map((v, i) => { const a = clamp(v, r0, r1); return clamp(Math.sqrt(a * a + 0.35 * bump * bump * Math.max(0, loose[i] - ax[i] * ax[i] - ay[i] * ay[i])), r0, 1) })
  let orm = [ao, R, metal0 ? metal0[0] : h], M = N; if (r.m < N) { orm = orm.map((p) => half(p, N, N)); M = N / 2 }
  await save('orm', orm, M, { quality: 80 })
  if (glow || r.lamp) {
    const g = glow ?? (() => { const l = hex(r.lamp).map(lin), out = [0, 1, 2].map(() => new Float32Array(n)); for (let i = 0; i < n; i++) { const [a, b, c] = color.map((p) => p[i]), k = smooth(0.12, 0.35, Math.min(a, b) - c); for (let j = 0; j < 3; j++) out[j][i] = l[j] * k } return out })()
    await save('glow', g.map((p) => half(p, N, N).map((v) => srgb(clamp(v)))), N / 2, { quality: 80 })
  }
  const meta = { tile: r.tile, bump: +(bump / stretch).toFixed(3), metal: metal0 ? 1 : 0, avg: toHex(avg.map(srgb)), rough: +stats(R).mean.toFixed(2), height: metal0 ? undefined : 'orm.b', cut: r.cut, glow: r.glow }
  return { name: r.name, use: r.use, src: r.src, tags: r.tags, sizes, meta, light: +lum(...avg).toFixed(3) }
}
