// Environment pictures: high-range panoramas packed into WebP, with the sun taken out and described in the catalogue instead.
//
// A packed value v (0..1 per channel) stands for the light  x = (2^(v·A) − 1)·B  with [A, B] = meta.hdr. In GLSL: (exp2(v * uHdr.x) - 1.0) * uHdr.y
import fs from 'node:fs'
import path from 'node:path'
import { blur, clamp, half, hex, lin, load, lum, percentiles, smooth, webp } from './img.mjs'

// name: [source, brightness of its sky, strength of its sun, colour of its sun, words, options]
// The numbers fit the engine's: a sunny day has a sky of 0.42 and a sun of 3.3, and a white wall in full sun reflects about 1.
// Options: air  a sky without a ground: the light gets a plain ground, the picture a hazy horizon · at [across, down] where to look for the
// strongest light (0..1) · tint colour grade · black how much of the glow of a night picture is taken away · less how far a strong cast is taken back.
const LIST = {
  sky_clear: ['kloofendal_43d_clear_puresky', 0.42, 3.3, '#fff3e2', 'sky clear blue sunny day noon summer', { air: 1 }],
  sky_clouds: ['kloofendal_48d_partly_cloudy_puresky', 0.45, 3.2, '#fff2df', 'sky clouds cumulus blue sunny day afternoon summer', { air: 1 }],
  sky_summer: ['sunflowers_puresky', 0.48, 2.8, '#ffeccc', 'sky small clouds soft sunny day afternoon', { air: 1, tint: [0.98, 0.96, 1.14] }],
  sky_golden: ['wasteland_clouds_puresky', 0.44, 2.6, '#ffbf70', 'sky golden hour low sun teal yellow evening wasteland', { air: 1 }],
  sky_sunset: ['belfast_sunset_puresky', 0.34, 2.1, '#ff9c5c', 'sky sunset violet purple evening clouds dramatic', { air: 1 }],
  sky_sunrise: ['syferfontein_0d_clear_puresky', 0.36, 1.9, '#ffb581', 'sky sunrise dawn clear orange horizon blue', { air: 1 }],
  sky_pastel: ['citrus_orchard_road_puresky', 0.36, 1.1, '#ffcdb4', 'sky pastel pink clouds dusk dawn calm', { air: 1, at: [0.63, 0.49] }],
  sky_dusk: ['qwantani_dusk_2_puresky', 0.32, 0.9, '#ffc4ba', 'sky dusk twilight pink violet haze calm', { air: 1 }],
  sky_mist: ['kloofendal_misty_morning_puresky', 0.6, 0.9, '#fff5e8', 'sky mist fog morning white soft', { air: 1 }],
  sky_overcast: ['kloofendal_overcast_puresky', 0.6, 0.8, '#f6f7ff', 'sky overcast cloudy grey soft neutral', { air: 1 }],
  sky_storm: ['dayskyhdri020b', 0.34, 0.6, '#e6eef6', 'sky storm dark clouds rain grey gloomy', { air: 1, tint: [0.94, 0.97, 1.08], at: [0.6, 0.2] }],
  sky_moonlight: ['kloppenheim_02_puresky', 0.055, 0.6, '#c3d6ff', 'sky night moon moonlight stars blue', { air: 1, tint: [0.62, 0.8, 1.2], black: 0.5 }],
  sky_milkyway: ['nightskyhdri008', 0.034, 0.3, '#c8d6ff', 'sky night stars milky way space galaxy', { stars: 1, tint: [0.92, 0.97, 1.12], black: 0.75, at: [0.4, 0.2] }],
  sky_nebula: ['nightskyhdri009', 0.04, 0.3, '#d2ccff', 'sky night stars nebula galaxy space purple green fantasy', { stars: 1, black: 0.75, at: [0.4, 0.2] }],
  sky_aurora: ['nightskyhdri007', 0.045, 0.3, '#c4e4ff', 'sky night aurora northern lights stars arctic', { stars: 1, black: 0.7, at: [0.4, 0.2] }],
  env_meadow: ['alps_field', 0.4, 3.3, '#fff3e2', 'meadow field mountains alps grass day sunny', {}],
  env_forest: ['forest_slope', 0.36, 1.7, '#fff0d2', 'forest woods pine trees sun rays day', {}],
  env_forest_mist: ['misty_pines', 0.36, 0.6, '#f2f6ff', 'forest woods pine trees mist fog grey horror', {}],
  env_jungle: ['rainforest_trail', 0.4, 1.4, '#fff4da', 'jungle rainforest trees green tropical', {}],
  env_desert: ['goegap', 0.34, 3.5, '#fff1da', 'desert sand rocks sunny day canyon mars', {}],
  env_beach: ['spiaggia_di_mondello', 0.42, 3.3, '#fff1da', 'beach sand sea coast sunny summer', {}],
  env_lake: ['bell_park_pier', 0.52, 1, '#ffeeda', 'lake pier water hills evening calm', {}],
  env_snow: ['snowy_field', 0.46, 2.8, '#ffe9cc', 'snow field winter sunny cold', {}],
  env_street: ['urban_street_04', 0.46, 2.8, '#ffedd0', 'street city town houses day london', {}],
  env_street_night: ['cobblestone_street_night', 0.13, 1.1, '#ffb676', 'street city town night lamps orange', { less: 0.25 }],
  env_city_night: ['shanghai_bund', 0.13, 0.7, '#ffe0bc', 'city skyline night neon lights water promenade', {}],
  env_cave: ['small_cave', 0.2, 1.1, '#eef4ff', 'cave rock opening dark adventure', {}],
  env_cellar: ['drachenfels_cellar', 0.17, 1.3, '#fff0e0', 'cellar dungeon cave stone dark', {}],
  env_tunnel: ['concrete_tunnel_02', 0.3, 1.1, '#fff6ea', 'tunnel bunker concrete underground', {}],
  env_warehouse: ['empty_warehouse_01', 0.4, 0.9, '#fff4e4', 'warehouse factory hall industrial lamps', {}],
  env_garage: ['autoshop_01', 0.45, 0.9, '#f6fbff', 'garage workshop car factory hall bright', {}],
  env_cloister: ['historic_cloister_passage', 0.34, 1.2, '#fff3e2', 'cloister church monastery castle arches', {}],
  env_room: ['lythwood_room', 0.4, 1.2, '#fff6e6', 'room living bedroom hotel warm house', { less: 0.3 }],
  env_fireplace: ['fireplace', 0.22, 1.2, '#ffb56a', 'fireplace room warm cosy night fire lamp', { less: 0.22, tint: [1.02, 0.9, 1.6] }],
  studio_soft: ['studio_small_09', 0.75, 1.3, '#ffffff', 'studio softbox white product neutral reflections', {}],
  studio_dark: ['monochrome_studio_02', 0.45, 1.6, '#ffffff', 'studio dark contrast car product reflections', {}],
  studio_neon: ['ferndale_studio_12', 0.3, 1, '#b4beff', 'studio neon blue purple cyberpunk club lights', { at: [0.755, 0.27] }],
}
export const LIGHTS = Object.entries(LIST).map(([name, [src, sky, sun, hue, tags, o]]) => ({ name, src, sky, sun, hue, tags, ...o }))

/** Reads a Radiance .hdr picture as three planes of light. */
export function readHdr(file) {
  const b = fs.readFileSync(file); let at = 0; const line = () => { const e = b.indexOf(10, at), s = b.toString('latin1', at, e); at = e + 1; return s }
  let dim; for (;;) { const m = /^-Y (\d+) \+X (\d+)/.exec(line()); if (m) { dim = m; break } if (at >= b.length) throw new Error(`${file} is no .hdr picture`) }
  const h = +dim[1], w = +dim[2], p = [0, 1, 2].map(() => new Float32Array(w * h)), row = new Uint8Array(w * 4)
  for (let y = 0; y < h; y++) {
    if (b[at] === 2 && b[at + 1] === 2) { at += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[at++]; if (n > 128) { n -= 128; const v = b[at++]; while (n--) row[x++ * 4 + c] = v } else while (n--) row[x++ * 4 + c] = b[at++] } }
    else { row.set(b.subarray(at, at + w * 4)); at += w * 4 }
    for (let x = 0; x < w; x++) { const e = row[x * 4 + 3], k = e ? 2 ** (e - 136) : 0; for (let c = 0; c < 3; c++) p[c][y * w + x] = row[x * 4 + c] * k }
  }
  return { w, h, p }
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }, r3 = (v) => v.map((x) => +x.toPrecision(3))
const LUM = (p, i) => lum(p[0][i], p[1][i], p[2][i])

/** Packs light into 0..1 with the curve at the top of this file. */
export function pack(p, peak) {
  const n = p[0].length, y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = LUM(p, i)
  const B = clamp(percentiles(y, [0.5])[0] / 10, 0.0008, 0.04), A = Math.log2(1 + peak / B)
  return { hdr: [+A.toFixed(4), +B.toPrecision(3)], planes: p.map((s) => s.map((v) => Math.log2(1 + Math.min(v, peak) / B) / A)) }
}

export async function makeLight(job, SRC, OUT) {
  const dir = path.join(SRC, `hdri-${job.src}`), files = fs.readdirSync(dir), { w, h, p } = readHdr(path.join(dir, files.find((f) => f.endsWith('.hdr')))), n = w * h
  // Direction and solid angle of every point, as three.js maps panoramas: the middle is +X, a quarter to the right +Z.
  const D = new Float32Array(n * 3), O = new Float32Array(n), Y = new Float32Array(n)
  for (let y = 0; y < h; y++) { const f = (0.5 - (y + 0.5) / h) * Math.PI, c = Math.cos(f), s = Math.sin(f); for (let x = 0; x < w; x++) { const a = ((x + 0.5) / w - 0.5) * 2 * Math.PI, i = y * w + x; D[i * 3] = Math.cos(a) * c; D[i * 3 + 1] = s; D[i * 3 + 2] = Math.sin(a) * c; O[i] = 2 * Math.PI / w * Math.PI / h * c; Y[i] = LUM(p, i) } }
  const dir3 = (i) => [D[i * 3], D[i * 3 + 1], D[i * 3 + 2]]

  // Colour grade.
  if (job.black) { const low = p.map((s) => percentiles(s, [0.12])[0] * job.black); p.forEach((s, c) => { for (let i = 0; i < n; i++) s[i] = Math.max(s[i] * 0.03, s[i] - low[c]) }) }
  if (job.less) { const m = p.map((s) => { let t = 0; for (let i = 0; i < n; i++) t += Math.min(s[i], 4 * Y[i]) * O[i]; return t }), g = lum(...m); p.forEach((s, c) => { const k = (g / m[c]) ** job.less; for (let i = 0; i < n; i++) s[i] *= k }) }
  if (job.tint) p.forEach((s, c) => { for (let i = 0; i < n; i++) s[i] *= job.tint[c] })
  for (let i = 0; i < n; i++) Y[i] = LUM(p, i); const full = p.map((s) => s.slice())
  // The strongest light: the sun or moon, or the brightest window or lamp.
  const soft = blur(Y, w, h, 2.5, false), look = job.at && dir3(Math.floor(job.at[1] * h) * w + Math.floor(job.at[0] * w)); let top = -1
  for (let i = 0; i < n; i++) if (D[i * 3 + 1] > -0.05 && (!look || dot(dir3(i), look) > 0.94) && (top < 0 || soft[i] > soft[top])) top = i
  let key = job.stars || job.name === 'sky_storm' ? look : dir3(top)
  const [mid, high] = percentiles(Y, [0.5, 0.97]), wide = job.air || job.stars || soft[top] > 40 * high ? 0.24 : 0.5
  if (!look) for (let t = 0; t < 6; t++) { const s = [0, 0, 0]; for (let i = 0; i < n; i++) if (dot(dir3(i), key) > Math.cos(wide)) { const k = Math.max(0, Y[i] - high) * O[i]; for (let c = 0; c < 3; c++) s[c] += D[i * 3 + c] * k } if (Math.hypot(...s) > 0) key = unit(s) }
  // Light above what lies around it goes out of the picture; the sun lamp stands for it.
  const ring = []; for (let i = 0; i < n; i++) { const d = dot(dir3(i), key); if (d < Math.cos(wide * 0.6) && d > Math.cos(wide)) ring.push(Y[i]) } ring.sort((a, b) => a - b)
  const around = Math.max(ring[Math.floor(ring.length * 0.5)] ?? mid, mid); let taken = 0
  if (!job.stars) for (let i = 0; i < n; i++) { const a = Math.acos(clamp(dot(dir3(i), key), -1, 1)); if (a > wide) continue; const cap = around * (1 + 5 * Math.exp(-a / (wide * 0.25))); if (Y[i] > cap) { const k = cap / Y[i]; taken += (Y[i] - cap) * O[i]; for (let c = 0; c < 3; c++) p[c][i] *= k; Y[i] = cap } }
  // Brightness: what the sky gives to a level floor.
  const floor = (q) => { const s = [0, 0, 0]; for (let i = 0; i < n / 2; i++) for (let c = 0; c < 3; c++) s[c] += q[c][i] * O[i] * D[i * 3 + 1]; return s.map((v) => v / Math.PI) }
  let whole = 0; for (let i = 0; i < n; i++) whole += Y[i] * O[i] / (4 * Math.PI)
  const was = Math.max(lum(...floor(p)), job.air || job.stars ? 0 : whole * 0.6), scale = job.sky / was, hue = hex(job.hue).map(lin), lamp = unit([key[0], Math.max(key[1], 0.16 * Math.hypot(key[0], key[2])), key[2]])
  for (const q of [p, full]) for (const s of q) for (let i = 0; i < n; i++) s[i] *= scale
  if (job.air) { // a plain ground under the sky, which gives back a quarter of what falls on it
    const f = floor(p).map((v, c) => (v + job.sun * hue[c] * lamp[1] * 0.6 / Math.PI) * [0.27, 0.25, 0.22][c])
    for (let i = n >> 1; i < n; i++) { const t = smooth(0, 0.16, -D[i * 3 + 1]); for (let c = 0; c < 3; c++) p[c][i] += (f[c] - p[c][i]) * t }
    // and for the eye, haze that starts as the horizon and slowly darkens
    for (const s of full) { const r = new Float32Array(w); for (let y = (h >> 1) - 7; y < h >> 1; y++) for (let x = 0; x < w; x++) r[x] += Math.min(s[y * w + x], 3) / 7; const b = blur(r, w, 1, 80); let m = 0; for (const v of b) m += v / w; for (let y = (h >> 1) - 7; y < h; y++) { const e = (y + 0.5) / h - 0.5, t = smooth(-0.014, 0.004, e), d = smooth(0.01, 0.25, e); for (let x = 0; x < w; x++) s[y * w + x] += ((b[x] + (m - b[x]) * d) * (1 - 0.55 * d) - s[y * w + x]) * t } }
  }
  const mean = (from, to) => { const s = [0, 0, 0]; let t = 0; for (let i = 0; i < n; i++) { const e = D[i * 3 + 1]; if (e < from || e > to) continue; for (let c = 0; c < 3; c++) s[c] += p[c][i] * O[i]; t += O[i] } return s.map((v) => v / t) }
  const meta = { tags: job.tags, src: job.src.includes('skyhdri') ? 'ambientcg' : 'polyhaven', t: 'webp', linear: true, sunDir: lamp.map((v) => +v.toFixed(4)), sun: lamp.map((v) => +v.toFixed(4)), sunColor: hue.map((v) => +v.toFixed(3)), sunPower: job.sun, sunDisc: lamp[1] - key[1] > 0.01 ? key.map((v) => +v.toFixed(4)) : undefined, sunSoft: +clamp(1 - taken / (was * Math.PI * 1.5)).toFixed(2), sky: r3(mean(0, 1)), ground: r3(mean(-1, 0)), horizon: r3(mean(0, 0.09)) }

  const peak = Math.min(64, p.reduce((m, s) => s.reduce((a, v) => Math.max(a, v), m), 0)), a = pack(p, peak), f1 = `${job.name}.webp`, size = await webp(path.join(OUT, f1), a.planes, w, h, { quality: job.air ? 98 : 94, least: 70, max: 110e3 })
  // The picture to look at: twice as large, its detail from the 4K photograph, its light from the panorama.
  const jpg = files.find((f) => /tonemapped/.test(f)), assets = { [`hdri:${job.name}`]: { f: `hdris/${f1}`, ...meta, hdr: a.hdr } }, out = [f1]
  if (jpg && !job.name.startsWith('studio')) {
    const W = w * 2, H = h * 2, big = await load(path.join(dir, jpg), { w: W, h: H, light: true, channels: 3 }), q = []
    for (let c = 0; c < 3; c++) {
      const small = half(big.p[c], W, H), d = new Float32Array(W * H), at = (s, x, y) => { x = (x + w) % w; y = clamp(y, 0, h - 1); const x0 = Math.floor(x), y0 = Math.floor(y), x1 = (x0 + 1) % w, y1 = Math.min(h - 1, y0 + 1), fx = x - x0, fy = y - y0; return (s[y0 * w + x0] * (1 - fx) + s[y0 * w + x1] * fx) * (1 - fy) + (s[y1 * w + x0] * (1 - fx) + s[y1 * w + x1] * fx) * fy }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / 2 - 0.25, v = y / 2 - 0.25, base = at(full[c], u, v), t = (big.p[c][y * W + x] + 0.004) / (at(small, u, v) + 0.004); const k = job.air ? smooth(0.004, -0.012, (y + 0.5) / H - 0.5) : 1; d[y * W + x] = base * (1 + (clamp(t, 0.3, 3.2) ** 1.1 - 1) * k) }
      q.push(d)
    }
    const b = pack(q, 20), f2 = `${job.name}_backdrop.webp`; await webp(path.join(OUT, f2), b.planes, W, H, { quality: job.air ? 98 : 92, least: 55, max: 240e3 }); out.push(f2)
    assets[`hdri:${job.name}/backdrop`] = { f: `hdris/${f2}`, t: 'webp', src: meta.src, linear: true, hdr: b.hdr }; assets[`hdri:${job.name}`].backdrop = `${job.name}/backdrop`; assets[`hdri:${job.name}`].needs = [`hdri:${job.name}/backdrop`]
  }
  void size; return { name: job.name, files: out, assets, note: { sunToSky: +(taken / was / Math.PI).toFixed(2), wide, peak: +peak.toFixed(1), disc: key.map((v) => +v.toFixed(2)) } }
}
