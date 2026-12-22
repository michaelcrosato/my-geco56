// One material → color.webp, normal.webp, orm.webp (and glow.webp): scanned ones are cleaned, evened out and brought to believable
// colours; built ones (built.mjs) come as shapes and go through the same finish.
import fs from 'node:fs'
import path from 'node:path'
import { bilinear, blur, clamp, flip, fromLab, half, hex, lin, load, lum, mix, paint, percentiles, smooth, square, srgb, stats, toHex, toLab, webp } from './img.mjs'

const N = 1024, n = N * N, plane = (v = 0) => new Float32Array(n).fill(v)
const FIND = { color: /_Color\.|_diff_|_diffuse_|_col(or)?_/i, normal: /NormalGL|_nor_gl_/i, rough: /Roughness|_rough_/i, ao: /AmbientOcclusion|_ao_/i, height: /Displacement|_disp_/i, metal: /Metalness|_metal_/i, alpha: /Opacity|_mask_|_alpha_/i, glow: /Emission|_emi/i }

/** Cuts out a part of a tiling picture and blends its left and right edges so that it tiles again. */
function crop(s, [x0, y0, x1, y1], seam = 0.12) {
  const d = plane(), W = (x1 - x0) * N, H = (y1 - y0) * N, S = seam * W
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * (W - S), v = y0 * N + y / N * H, a = bilinear(s, N, N, x0 * N + S + u, v), t = smooth(0, 1, clamp((W - S - u) / S))
    d[y * N + x] = t >= 1 ? a : a * t + bilinear(s, N, N, x0 * N + u - (W - S) + S, v) * (1 - t)
  }
  return d
}
/** The maps of a scanned material as planes of 1024 × 1024: colour in linear light, relief as slopes. */
async function scanned(r, SRC) {
  const dir = path.join(SRC, `mat-${r.src}`), files = fs.readdirSync(dir)
  const read = async (k, light, channels) => {
    const f = files.find((x) => FIND[k].test(x)); if (!f) return null
    let q = await load(path.join(dir, f), { light, channels }); q = Math.max(q.w, q.h) / Math.min(q.w, q.h) > 1.5 ? square(q) : q.w === N && q.h === N ? q : await load(path.join(dir, f), { size: N, light, channels })
    return r.crop ? q.p.map((p) => crop(p, r.crop, r.seam)) : q.p
  }
  const [color, normal, rough, ao, height, metal, alpha, glow] = await Promise.all([read('color', true, 3), read('normal', false, 3), read('rough', false, 1), read('ao', false, 1), read('height', false, 1), r.metal ? read('metal', false, 1) : null, r.cut || r.cutless ? read('alpha', false, 1) : null, r.glow ? read('glow', true, 3) : null])
  const sx = plane(), sy = plane(); for (let i = 0; i < n; i++) { const z = Math.max(0.12, normal[2][i] * 2 - 1); sx[i] = clamp((normal[0][i] * 2 - 1) / z, -5, 5); sy[i] = clamp((normal[1][i] * 2 - 1) / z, -5, 5) }
  return { color, sx, sy, rough: rough?.[0] ?? plane(0.8), ao: ao?.[0], height: height?.[0] ?? plane(0.5), metal: metal?.[0], alpha: alpha?.[0], glow }
}
/** Relief from height, in metres, the way the scans have it: x to the right, y up in the picture. */
export function slopes(h, tile) {
  const sx = plane(), sy = plane(), k = N / tile / 2
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; sx[i] = -(h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * k; sy[i] = (h[(y + 1) % N * N + x] - h[(y + N - 1) % N * N + x]) * k }
  return [sx, sy]
}

export async function makeSurface(r, SRC, OUT) {
  const out = path.join(OUT, r.name); fs.mkdirSync(out, { recursive: true })
  const S = r.build ? await (await import('./built.mjs')).build(r) : await scanned(r, SRC), { color, height: h0, rough, metal, alpha } = S; let { sx, sy } = S; if (!sx) [sx, sy] = slopes(h0, r.tile)

  // Height: large swells away, stretched to use the whole range.
  const swell = r.flat ? blur(h0, N, N, 150) : null, h = swell ? h0.map((v, i) => v - swell[i] * 0.75) : h0.slice(), [lo, hi] = percentiles(h, [0.01, 0.99]); for (let i = 0; i < n; i++) h[i] = clamp((h[i] - lo) / Math.max(1e-6, hi - lo))
  // Hollows and rims, at two sizes.
  const cav = plane(); if (r.edge || !S.ao) for (const [s, k] of [[3, 0.45], [11, 0.55]]) { const b = blur(h, N, N, s); for (let i = 0; i < n; i++) b[i] = h[i] - b[i]; const { sd } = stats(b); if (sd > 1e-4) for (let i = 0; i < n; i++) cav[i] += clamp(b[i] / sd, -2.5, 2.5) * k }
  const ao = S.ao ?? (r.ao ? cav.map((v) => clamp(0.92 + Math.min(0, v) * 0.16)) : plane(1))

  // Colour, in a space where lightness and hue can be changed alone.
  const [L, A, B] = toLab(color)
  if (r.grey) for (let i = 0; i < n; i++) { A[i] *= 1 - r.grey; B[i] *= 1 - r.grey; if (metal) L[i] = mix(L[i], L[i] * 0.62, metal[i]) }
  const mean = [stats(L).mean, stats(A).mean, stats(B).mean]
  if (r.flat) {
    // Take away blotches larger than a seventh of the tile, half of those half that size, and even out where the detail is strong and weak.
    const big = [L, A, B].map((p) => blur(p, N, N, 105)), mid = blur(L, N, N, 42)
    for (let i = 0; i < n; i++) { L[i] -= r.flat * (big[0][i] - mean[0]) + r.flat * 0.4 * (mid[i] - big[0][i]); A[i] -= r.flat * 0.85 * (big[1][i] - mean[1]); B[i] -= r.flat * 0.85 * (big[2][i] - mean[2]) }
    const v = blur(L.map((x) => (x - mean[0]) ** 2), N, N, 80), all = stats(v).mean; for (let i = 0; i < n; i++) L[i] = mean[0] + (L[i] - mean[0]) * clamp((all / Math.max(1e-6, v[i])) ** (0.28 * r.flat), 0.6, 1.5)
  }
  if (r.paint) { const p = paint([L, A, B], N, N, r.stroke ?? 5), c = Math.min(1, r.paint * 1.2); for (let i = 0; i < n; i++) { L[i] = mix(L[i], p[0][i], r.paint); A[i] = mix(A[i], p[1][i], c); B[i] = mix(B[i], p[2][i], c) } }
  // Single specks far lighter or darker than the rest give a repeat away.
  if (r.flat) { const { mean: m, sd } = stats(L), k = 2.6 * sd; for (let i = 0; i < n; i++) { const d = L[i] - m; if (Math.abs(d) > k) L[i] = m + Math.sign(d) * (k + (Math.abs(d) - k) * 0.35) } }
  const sat = r.sat ?? 1, con = r.con ?? 1; for (let i = 0; i < n; i++) { L[i] = Math.max(0.01, mean[0] + (L[i] - mean[0]) * con) * (1 + 0.028 * r.edge * cav[i]); A[i] = mean[1] + (A[i] - mean[1]) * sat; B[i] = mean[2] + (B[i] - mean[2]) * sat }
  const rgb = fromLab([L, A, B]); if (r.ao) for (const p of rgb) for (let i = 0; i < n; i++) p[i] *= mix(1, ao[i], r.ao)
  if (alpha && r.cutless) for (const p of rgb) for (let i = 0; i < n; i++) p[i] *= mix(0.12, 1, alpha[i]) // the gaps stay solid, but dark
  // To the colour we want, inside what real surfaces reflect.
  const top = metal ? 0.98 : 0.87, knee = top - 0.17, w = r.cut ? alpha : null
  if (r.to) { const want = hex(r.to).map(lin); for (let pass = 0; pass < 4; pass++) rgb.forEach((p, c) => {
    let s = 0, t = 0; for (let i = 0; i < n; i++) { const k = w ? w[i] : 1; s += p[i] * k; t += k }
    const g = want[c] * t / Math.max(1e-6, s); for (let i = 0; i < n; i++) { const v = p[i] * g; p[i] = Math.max(v > knee ? knee + (top - knee) * (1 - Math.exp(-(v - knee) / (top - knee))) : v, 0.012) }
  }) }
  const avg = rgb.map((p) => stats(p).mean), col = rgb.map((p) => p.map(srgb)); if (r.cut) col.push(alpha)
  const sizes = {}, save = async (k, planes, W, o) => { sizes[k] = await webp(path.join(out, `${k}.webp`), flip(planes, W, W), W, W, o) }
  await save('color', col, N, { quality: r.q ?? 76, least: 56, max: 165e3, alphaQuality: 90, exact: true })

  // Relief: large slopes away, then stretched so that eight bits hold it well. bump undoes the stretch.
  const k = r.flat ? 0.9 : 0; if (!r.build) { const a = blur(sx, N, N, 110), b = blur(sy, N, N, 110), ma = stats(a).mean, mb = stats(b).mean; for (let i = 0; i < n; i++) { sx[i] -= k * a[i] + (1 - k) * ma; sy[i] -= k * b[i] + (1 - k) * mb } }
  const spread = sx.map((v, i) => v * v + sy[i] * sy[i]), loose = blur(spread, N, N, 1.5), ax = blur(sx, N, N, 1.5), ay = blur(sy, N, N, 1.5)
  let W = N; const soft = r.soft ?? 0.7; if (soft) { sx = blur(sx, N, N, soft); sy = blur(sy, N, N, soft) } if (r.n < N) { sx = half(sx, N, N); sy = half(sy, N, N); W = N / 2 }
  const steep = Math.sqrt(percentiles(spread, [0.985])[0]), stretch = clamp(1.1 / Math.max(0.02, steep), 0.7, r.build ? 4 : 10), nx = new Float32Array(W * W), ny = new Float32Array(W * W), nz = new Float32Array(W * W)
  for (let i = 0; i < W * W; i++) { const x = sx[i] * stretch, y = sy[i] * stretch, l = 1 / Math.sqrt(1 + x * x + y * y); nx[i] = x * l * 0.5 + 0.5; ny[i] = y * l * 0.5 + 0.5; nz[i] = l * 0.5 + 0.5 }
  await save('normal', [nx, ny, nz], W, W === N ? { quality: r.nq ?? 62, least: 40, max: 120e3 } : { quality: r.nq ?? 88, least: 70, max: 90e3 })

  // Occlusion, roughness (rougher where fine relief will be lost at a distance, which stops sparkling), and metal or height.
  const [r0, r1] = r.rough, bump = r.bump ?? 1, R = rough.map((v, i) => { const a = clamp(v, r0, r1); return clamp(Math.sqrt(a * a + 0.35 * bump * bump * Math.max(0, loose[i] - ax[i] * ax[i] - ay[i] * ay[i])), r0, 1) })
  let orm = [ao, R, metal ?? h], M = N; if (r.m < N) { orm = orm.map((p) => half(blur(p, N, N, 0.8), N, N)); M = N / 2 }
  await save('orm', orm, M, { quality: 74, least: 50, max: M === N ? 75e3 : 30e3 })
  if (S.glow || r.lamp) {
    const g = S.glow ?? (() => { const l = hex(r.lamp).map(lin), out = [0, 1, 2].map(() => plane()); for (let i = 0; i < n; i++) { const [a, b, c] = color.map((p) => p[i]), q = smooth(0.12, 0.35, Math.min(a, b) - c); for (let j = 0; j < 3; j++) out[j][i] = l[j] * q } return out })()
    await save('glow', g.map((p) => half(p, N, N).map((v) => srgb(clamp(v)))), N / 2, { quality: 78, max: 45e3, least: 55 })
  }
  const meta = { tile: r.tile, bump: +(bump / stretch).toFixed(3), metal: metal ? 1 : 0, avg: toHex(avg.map(srgb)), rough: +stats(R).mean.toFixed(2), height: metal ? undefined : 'orm.b', cut: r.cut, glow: r.glow }
  return { name: r.name, use: r.use, src: r.build ? undefined : r.src, style: r.style, tags: r.tags, sizes, meta, light: +lum(...avg).toFixed(3) }
}
