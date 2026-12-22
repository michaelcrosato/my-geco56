// Pictures of worlds to wrap around a ball (the way THREE.SphereGeometry lays them out), painted from noise on the sphere, so there is no seam.
import path from 'node:path'
import { blur, clamp, flip, hex, lin, mix, percentiles, smooth, srgb, webp } from './img.mjs'
import { fbm3, noise3, rng } from './noise.mjs'

const W = 1024, H = 512, N = W * H, C = (s) => hex(s).map(lin), ramp = (list) => { const c = list.map(([t, s]) => [t, C(s)]); return (t) => { let i = 0; while (i < c.length - 2 && t > c[i + 1][0]) i++; const u = clamp((t - c[i][0]) / (c[i + 1][0] - c[i][0])); return [0, 1, 2].map((k) => mix(c[i][1][k], c[i + 1][1][k], u)) } }
const mix3 = (a, b, t) => [0, 1, 2].map((k) => mix(a[k], b[k], t)), sphere = (fn) => { for (let y = 0; y < H; y++) { const f = (0.5 - (y + 0.5) / H) * Math.PI, c = Math.cos(f), s = Math.sin(f); for (let x = 0; x < W; x++) { const a = (x + 0.5) / W * 2 * Math.PI; fn(y * W + x, Math.cos(a) * c, s, Math.sin(a) * c, f, a) } } }
const planes = (k = 3) => Array.from({ length: k }, () => new Float32Array(N)), put = (P, i, c) => { P[0][i] = c[0]; P[1][i] = c[1]; P[2][i] = c[2] }
const save = (file, P, o) => webp(file, flip(P.map((p, i) => i < 3 && !o?.raw ? p.map((v) => srgb(clamp(v))) : p), W, H), W, H, { quality: 82, max: 90e3, least: 55, ...o, raw: undefined })
/** Distance to the nearest and second nearest scattered point, for cracks and cells. */
function cells3(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let a = 9, b = 9
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { let h = Math.imul(xi + i, 374761393) ^ Math.imul(yi + j, 668265263) ^ Math.imul(zi + k, 1440662683) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const dx = xi + i + (h & 1023) / 1023 - x, dy = yi + j + ((h >>> 10) & 1023) / 1023 - y, dz = zi + k + ((h >>> 20) & 1023) / 1023 - z, d = dx * dx + dy * dy + dz * dz; if (d < a) { b = a; a = d } else if (d < b) b = d }
  return [Math.sqrt(a), Math.sqrt(b)]
}
/** Bends a point by noise, so that shapes curl instead of looking like clouds. */
const warp = (x, y, z, f, k, s) => [x + fbm3(x * f, y * f, z * f, 3, s) * k, y + fbm3(x * f, y * f, z * f, 3, s + 50) * k, z + fbm3(x * f, y * f, z * f, 3, s + 90) * k]
/** Bowls with raised rims, many small and few large. */
function craters(h, count, seed, { from = 0.006, to = 0.16, deep = 1 } = {}) {
  const R = rng(seed), bright = new Float32Array(N)
  for (let q = 0; q < count; q++) {
    const r = Math.min(to, from * (1 - R()) ** -0.62), sy = R() * 2 - 1, a = R() * 6.2831853, c = Math.sqrt(1 - sy * sy), cx = Math.cos(a) * c, cz = Math.sin(a) * c, lat = Math.asin(sy), reach = r * (r > 0.05 ? 3.2 : 1.9), y0 = Math.max(0, Math.floor((0.5 - (lat + reach) / Math.PI) * H)), y1 = Math.min(H - 1, Math.ceil((0.5 - (lat - reach) / Math.PI) * H)), fresh = R() < 0.16 && r > 0.015, wob = R() * 40
    for (let y = y0; y <= y1; y++) {
      const f = (0.5 - (y + 0.5) / H) * Math.PI, cf = Math.cos(f), sf = Math.sin(f), span = Math.min(Math.PI, reach / Math.max(0.02, cf) * 1.05), x0 = Math.floor((a - span) / 6.2831853 * W), x1 = Math.ceil((a + span) / 6.2831853 * W)
      for (let xx = x0; xx <= x1 && xx < x0 + W; xx++) {
        const x = ((xx % W) + W) % W, b = (x + 0.5) / W * 6.2831853, d = Math.hypot(Math.cos(b) * cf - cx, sf - sy, Math.sin(b) * cf - cz) / r * (1 + 0.1 * noise3(Math.cos(b) * cf * 14 + wob, sf * 14, Math.sin(b) * cf * 14, seed)); if (d > reach / r) continue; const i = y * W + x
        h[i] += r * deep * (d < 1 ? mix(-0.55, 0.32, smooth(0.35, 1, d)) + (r > 0.045 ? 0.25 * Math.exp(-d * d * 60) : 0) : 0.32 * Math.exp(-(d - 1) * 3.4) * smooth(reach / r, 1, d))
        if (fresh) bright[i] = Math.max(bright[i], d < 1 ? 0.5 : smooth(reach / r, 1, d) * 0.7 * clamp(0.35 + noise3(Math.atan2(sf - sy, b - a) * 4 + wob, q, 0, 5) * 1.3))
      }
    }
  }
  return bright
}
/** Darker hollows and lighter crests, so that relief shows without a normal map. */
function relief(P, h, k) { const b = blur(h, W, H, 3, false); let m = 0; for (let i = 0; i < N; i++) m += Math.abs(h[i] - b[i]) / N; for (let i = 0; i < N; i++) { const s = 1 + clamp((h[i] - b[i]) / (m * 4), -1, 1) * k; for (const p of P) p[i] *= s } }
function normals(h, k) { const out = planes(); for (let y = 0; y < H; y++) { const c = Math.max(0.15, Math.sin((y + 0.5) / H * Math.PI)); for (let x = 0; x < W; x++) { const i = y * W + x, sx = -(h[y * W + (x + 1) % W] - h[y * W + (x + W - 1) % W]) * k / c, sy = (h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]) * k, l = 1 / Math.hypot(1, sx, sy); out[0][i] = sx * l * 0.5 + 0.5; out[1][i] = sy * l * 0.5 + 0.5; out[2][i] = l * 0.5 + 0.5 } } return out }
const cloudAt = (x, y, z, s) => { const [a, b, c] = warp(x, y * 1.5, z, 1.7, 0.75, s), [u, v, w] = warp(a, b, c, 5, 0.16, s + 7); return fbm3(u * 2.6, v * 3.6, w * 2.6, 7, s + 11, 0.56) }

function earthy(o) { // continents, seas, ice, plants and cover
  const P = planes(), h = new Float32Array(N), wet = new Float32Array(N); sphere((i, x, y, z) => { const [a, b, c] = warp(x, y, z, 1.4, 0.5, o.seed); h[i] = fbm3(a * 1.35, b * 1.35, c * 1.35, 8, o.seed + 3, 0.55); wet[i] = fbm3(x * 2.4, y * 2.4, z * 2.4, 4, o.seed + 20) })
  const [lo, sea, hi] = percentiles(h, [0.002, o.sea, 0.998]), deep = ramp(o.water), land = ramp(o.dry), green = ramp(o.lush), snow = C(o.snow ?? '#eef4f8')
  sphere((i, x, y, z, f) => {
    const cold = Math.abs(f) / 1.5708, rough = noise3(x * 9, y * 9, z * 9, 3) * 0.06; let c
    if (h[i] < sea) { const t = clamp((h[i] - lo) / (sea - lo)); c = deep(t ** 2.2); const ice = smooth(o.ice + 0.04, o.ice + 0.09, cold + rough); c = mix3(c, snow, ice * 0.9) }
    else { const t = clamp((h[i] - sea) / (hi - sea)), dry = clamp(0.5 - wet[i] * 1.6 + 0.5 * Math.exp(-(((cold - 0.27) / 0.1) ** 2)) - 0.45 * smooth(0.45, 0.65, cold) - 0.35 * Math.exp(-((cold / 0.13) ** 2))); c = mix3(green(t), land(t), smooth(0.3, 0.7, dry)); c = mix3(c, snow, clamp(smooth(o.ice - 0.05, o.ice + 0.03, cold + rough + t * 0.18) + smooth(0.62, 0.75, t + rough))) ; c = c.map((v) => v * (0.92 + 0.35 * noise3(x * 30, y * 30, z * 30, 8) * 0.4)) }
    put(P, i, c)
  })
  relief(P, h.map((v) => Math.max(v, sea)), 0.22)
  if (o.cover) sphere((i, x, y, z) => { const c = smooth(o.cover, o.cover + 0.34, cloudAt(x, y, z, o.seed + 60)) * 0.94; for (const p of P) p[i] = mix(p[i], 0.86, c) })
  return P
}
function banded(o) { // wind belts drawn out by eddies, with storms
  const P = planes(), R = rng(o.seed), belts = Array.from({ length: 64 }, () => R()), belt = (t) => { const x = clamp((t * 0.5 + 0.5) * o.belts, 0, 62.99), i = Math.floor(x), u = smooth(0.25, 0.75, x - i); return mix(belts[i], belts[i + 1], u) }, col = ramp(o.colors)
  sphere((i, X, Y, Z, f, a) => {
    let x = X, y = Y, z = Z, white = 0
    for (const [la, lo, r, k, w] of o.storms ?? []) { let da = a - lo; da -= Math.round(da / 6.2831853) * 6.2831853; const dy = (f - la) * 1.9, d = Math.hypot(da * Math.cos(la), dy) / r; if (d < 1.6) { const t = smooth(1.6, 0.2, d) * k, cs = Math.cos(t), sn = Math.sin(t), nx = da * cs - dy * sn, ny = da * sn + dy * cs, f2 = la + ny / 1.9, a2 = lo + nx; x = Math.cos(a2) * Math.cos(f2); y = Math.sin(f2); z = Math.sin(a2) * Math.cos(f2); white = Math.max(white, w * smooth(1.05, 0.55, d + 0.12 * noise3(X * 9, Y * 9, Z * 9, 2))) } }
    for (let q = 0; q < 7; q++) { const s = 2.6 + q * 0.9, k = o.eddy * (0.35 + 0.65 * Math.abs(Math.sin(y * o.belts * 1.5 + 0.6))) / (1 + q * 0.5), e = 0.03, g = (u, v, w) => noise3(u * s, v * s * 2.2, w * s, o.seed + q * 5), n = g(x, y, z), dx = (g(x + e, y, z) - n) / e, dy = (g(x, y + e, z) - n) / e, dz = (g(x, y, z + e) - n) / e; x += (dy * z - dz * y) * k * 0.028; y += (dz * x - dx * z) * k * 0.012; z += (dx * y - dy * x) * k * 0.028; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l }
    const fine = fbm3(x * 2.2, y * 22, z * 2.2, 4, o.seed + 40, 0.5), t = clamp(belt(Math.asin(clamp(y, -1, 1)) / 1.5708) * 0.9 + 0.05 + fine * o.fine); let c = col(t); if (white) c = mix3(c, C(o.storm ?? '#f4e2c8'), white * 0.8); put(P, i, c.map((v) => v * (0.94 + 0.3 * fine * o.fine) * mix(1, 0.72, smooth(0.72, 1, Math.abs(f) / 1.5708))))
  })
  return P
}

const MAKE = {
  planet_terra: () => earthy({ seed: 7, sea: 0.63, ice: 0.72, cover: 0.1, water: [[0, '#0a2350'], [0.55, '#0d3a74'], [0.85, '#176a94'], [1, '#3aa3ad']], dry: [[0, '#c4a873'], [0.35, '#a98a58'], [0.7, '#7f6a4f'], [1, '#8d8478']], lush: [[0, '#6d8a45'], [0.3, '#41662f'], [0.65, '#5f6a42'], [1, '#8d8478']] }),
  planet_ocean: () => earthy({ seed: 23, sea: 0.93, ice: 0.86, cover: 0.12, water: [[0, '#06205c'], [0.6, '#0b4aa0'], [0.88, '#1a8fc4'], [1, '#6fe0d8']], dry: [[0, '#e0cf9a'], [1, '#a08a5a']], lush: [[0, '#8fb05a'], [0.5, '#3f7a3a'], [1, '#7a7a5a']] }),
  planet_toxic: () => earthy({ seed: 41, sea: 0.45, ice: 1.2, cover: 0.22, snow: '#d8f07a', water: [[0, '#1c0b33'], [0.6, '#4a1a6e'], [0.9, '#9a3aa8'], [1, '#e07ad0']], dry: [[0, '#b8a83a'], [0.4, '#7a7a2a'], [1, '#4a3a4a']], lush: [[0, '#a8d83a'], [0.4, '#4f8a2a'], [1, '#3a5a3a']] }),
  planet_gas: () => banded({ seed: 3, belts: 15, eddy: 1, fine: 0.5, colors: [[0, '#7a4a30'], [0.22, '#a96c42'], [0.42, '#d6a874'], [0.62, '#efdcb8'], [0.82, '#e6c596'], [1, '#b87a52']], storms: [[-0.38, 2.2, 0.3, 5, 0.0], [-0.38, 2.2, 0.17, 3, 0.9], [0.5, 4.4, 0.1, 4, 0.6], [-0.72, 0.8, 0.08, 4, 0.7], [0.22, 5.5, 0.09, 4, 0.5]], storm: '#c25a34' }),
  planet_ice: () => banded({ seed: 9, belts: 9, eddy: 0.9, fine: 0.4, colors: [[0, '#1c48a4'], [0.35, '#2f70cc'], [0.65, '#5f9fe4'], [1, '#a4d2f4']], storms: [[-0.35, 1.4, 0.22, 4, 0.0], [-0.3, 1.45, 0.07, 3, 0.8], [0.6, 4.2, 0.08, 3, 0.7]], storm: '#eaf6ff' }),
  planet_mars: () => {
    const P = planes(), h = new Float32Array(N), d = new Float32Array(N); sphere((i, x, y, z) => { const [a, b, c] = warp(x, y, z, 1.6, 0.45, 5); h[i] = fbm3(a * 1.8, b * 1.8, c * 1.8, 7, 6) * 0.5; d[i] = fbm3(a * 1.3 + 9, b * 1.6, c * 1.3, 6, 8) })
    craters(h, 700, 31, { from: 0.007, to: 0.09, deep: 0.8 }); sphere((i, x, y, z) => { const v = Math.abs(noise3(x * 2.2 + 5, y * 5.5, z * 2.2, 14)) + 0.5 * Math.abs(y + 0.12 + 0.1 * noise3(x * 3, 0, z * 3, 15)); h[i] -= 0.2 * smooth(0.05, 0.0, v - 0.015) })
    const col = ramp([[0, '#5a2f22'], [0.35, '#9a5232'], [0.6, '#c07a4e'], [1, '#e2ac7c']]), [lo, hi] = percentiles(d, [0.01, 0.99]); sphere((i, x, y, z, f) => { let c = col(clamp((d[i] - lo) / (hi - lo) + h[i] * 0.3)); const cap = Math.abs(f) / 1.5708 + 0.05 * noise3(x * 7, y * 7, z * 7, 4); c = mix3(c, C('#f2ebe6'), smooth(f > 0 ? 0.86 : 0.9, f > 0 ? 0.91 : 0.95, cap)); put(P, i, c) }); relief(P, h, 0.42); return P
  },
  planet_moon: () => {
    const P = planes(), h = new Float32Array(N), sea = new Float32Array(N); sphere((i, x, y, z) => { const [a, b, c] = warp(x, y, z, 1.5, 0.35, 2); sea[i] = smooth(0.0, 0.34, fbm3(a * 1.25 + 0.4, b * 1.25, c * 1.25 + 0.9, 7, 3)) * smooth(-0.5, 0.3, x); h[i] = fbm3(x * 5, y * 5, z * 5, 6, 4) * 0.03 })
    const old = h.slice(), rays = craters(h, 2600, 12, { from: 0.0062, to: 0.13 }); for (let i = 0; i < N; i++) h[i] = mix(h[i], old[i] * 0.4 - 0.02, sea[i] * 0.82); craters(h, 420, 14, { from: 0.005, to: 0.03 })
    sphere((i, x, y, z) => { const n = fbm3(x * 4, y * 4, z * 4, 6, 9); let c = mix3(C('#a9a7a3'), C('#c9c6c0'), clamp(0.5 + n)); c = mix3(c, C('#6b6a69'), sea[i] * 0.9); const m = 1 + 0.35 * fbm3(x * 11, y * 11, z * 11, 4, 17); put(P, i, c.map((v) => v * m * (1 + rays[i] * 0.55))) }); relief(P, h, 0.5); P.height = h; return P
  },
  planet_lava: () => {
    const P = planes(), g = planes(); sphere((i, x, y, z) => { const [a, b, c] = warp(x, y, z, 2.2, 0.3, 4), big = cells3(a * 3, b * 3, c * 3, 5), sm = cells3(a * 9, b * 9, c * 9, 6), heat = fbm3(x * 1.6, y * 1.6, z * 1.6, 4, 7), k = Math.max(smooth(0.09, 0.0, big[1] - big[0]) , 0.6 * smooth(0.12, 0.0, sm[1] - sm[0]) * smooth(-0.05, 0.25, heat)), lake = smooth(0.24, 0.36, heat + 0.1 * noise3(x * 12, y * 12, z * 12, 8)), glow = clamp(k * (0.55 + heat * 1.6) + lake), n = fbm3(x * 9, y * 9, z * 9, 5, 12); const crust = mix3(C('#1a1312'), C('#4a3630'), clamp(0.45 + n)); const hot = [0, 1, 2].map((q) => C('#ff6a14')[q] * glow + C('#ffe08a')[q] * glow ** 3 * 0.9); put(P, i, mix3(crust, hot, clamp(glow * 1.1))); put(g, i, hot) }); P.glow = g; return P
  },
  planet_sun: () => { const P = planes(), col = ramp([[0, '#8a1a04'], [0.3, '#e0520a'], [0.6, '#ff9a22'], [0.85, '#ffd45a'], [1, '#fff4c4']]); sphere((i, x, y, z) => { const [a, b, c] = warp(x, y, z, 3, 0.25, 6), cell = cells3(a * 16, b * 16, c * 16, 4), n = fbm3(a * 3, b * 3, c * 3, 6, 5), spot = smooth(0.3, 0.42, fbm3(x * 2.4, y * 2.4, z * 2.4, 5, 21)) * smooth(0.75, 0.4, Math.abs(y)); put(P, i, col(clamp(0.62 + n * 0.75 - cell[0] * 0.35 + (cell[1] - cell[0]) * 0.25 - spot * 0.55))) }); return P },
}

export async function makePlanet(name, file) {
  if (name === 'planet_clouds') { const a = new Float32Array(N), w = new Float32Array(N).fill(1); sphere((i, x, y, z) => { a[i] = smooth(0.02, 0.4, cloudAt(x, y, z, 77)) }); await webp(file, flip([w, w, w, a], W, H), W, H, { quality: 60, alphaQuality: 45, exact: true }); return { meta: { about: 'white with cover in alpha; put it on a slightly larger ball and turn it slowly' } } }
  if (name === 'planet_ring') { const w = 512, h = 4, R = rng(8), P = [0, 1, 2, 3].map(() => new Float32Array(w * h)), warm = ramp([[0, '#8a7458'], [0.5, '#d8c4a0'], [1, '#f2e8d4']]); for (let x = 0; x < w; x++) { const t = x / w, n = 0.5 + 0.5 * noise3(t * 14, 1, 1, 3), m = 0.5 + 0.5 * noise3(t * 60, 2, 1, 4), f = 0.5 + 0.5 * noise3(t * 170, 3, 1, 5), gap = smooth(0.0, 0.012, Math.abs(t - 0.66) - 0.022) * smooth(0, 0.006, Math.abs(t - 0.87) - 0.004), a = clamp((0.25 + 0.6 * n + 0.35 * (m - 0.5) + 0.25 * (f - 0.5))) * gap * smooth(0, 0.06, t) * smooth(1, 0.97, t), c = warm(clamp(n * 0.6 + m * 0.4)); void R; for (let y = 0; y < h; y++) { for (let j = 0; j < 3; j++) P[j][y * w + x] = srgb(c[j]); P[3][y * w + x] = a } } await webp(file, P, w, h, { lossless: true, quality: 100, exact: true, smartSubsample: false }); return { meta: { clamp: true, about: 'a strip with cover in alpha; use a RingGeometry whose u runs from the inner to the outer edge' } } }
  const P = MAKE[name](); await save(file, P); const dir = path.dirname(file), files = [], assets = {}
  if (P.height) { files.push(`${name}_normal.webp`); await save(path.join(dir, `${name}_normal.webp`), normals(P.height, 26), { raw: true, quality: 78, max: 110e3 }); assets[`texture:${name}_normal`] = { f: `textures/util/${name}_normal.webp`, t: 'webp', src: 'geco_surfaces', tags: `${name} normal relief`, linear: true } }
  if (P.glow) { files.push(`${name}_glow.webp`); await save(path.join(dir, `${name}_glow.webp`), P.glow, { max: 60e3 }); assets[`texture:${name}_glow`] = { f: `textures/util/${name}_glow.webp`, t: 'webp', src: 'geco_surfaces', tags: `${name} glow emissive` } }
  return { files, assets }
}
