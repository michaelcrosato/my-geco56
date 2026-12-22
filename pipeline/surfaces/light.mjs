// Environment pictures: high-range panoramas packed into WebP, with the sun taken out and described in the catalogue instead.
//
// A packed value v (0..1 per channel) stands for the light  x = (2^(v·A) − 1)·B  with [A, B] = meta.hdr. In GLSL: (exp2(v * uHdr.x) - 1.0) * uHdr.y
import fs from 'node:fs'
import path from 'node:path'
import { blur, clamp, half, load, lum, percentiles, smooth, webp } from './img.mjs'

// name: [source, light level (1 = a sunny day), words, options]. air: the lower half is only a mirrored sky, so the light gets a ground there.
const LIST = {
  sky_clear: ['kloofendal_43d_clear_puresky', 1.05, 'sky clear blue sunny day noon summer', { air: 1 }],
  sky_clouds: ['kloofendal_48d_partly_cloudy_puresky', 1.05, 'sky clouds cumulus blue sunny day afternoon summer', { air: 1 }],
  sky_summer: ['sunflowers_puresky', 1, 'sky small clouds soft sunny day afternoon', { air: 1 }],
  sky_golden: ['wasteland_clouds_puresky', 0.75, 'sky golden hour low sun teal yellow evening wasteland', { air: 1 }],
  sky_sunset: ['belfast_sunset_puresky', 0.5, 'sky sunset violet purple evening clouds dramatic', { air: 1 }],
  sky_sunrise: ['syferfontein_0d_clear_puresky', 0.5, 'sky sunrise dawn clear orange horizon blue', { air: 1 }],
  sky_pastel: ['citrus_orchard_road_puresky', 0.55, 'sky pastel pink clouds dusk dawn calm', { air: 1 }],
  sky_dusk: ['qwantani_dusk_2_puresky', 0.42, 'sky dusk twilight pink violet haze calm', { air: 1 }],
  sky_mist: ['kloofendal_misty_morning_puresky', 0.65, 'sky mist fog morning white soft', { air: 1 }],
  sky_overcast: ['kloofendal_overcast_puresky', 0.7, 'sky overcast cloudy grey soft neutral', { air: 1 }],
  sky_storm: ['dayskyhdri020b', 0.45, 'sky storm dark clouds rain grey gloomy', { air: 1 }],
  sky_moonlight: ['kloppenheim_02_puresky', 0.16, 'sky night moon moonlight stars blue', { air: 1 }],
  sky_milkyway: ['nightskyhdri008', 0.09, 'sky night stars milky way space galaxy', { air: 1, stars: 1 }],
  sky_nebula: ['nightskyhdri009', 0.1, 'sky night stars nebula galaxy space purple green fantasy', { air: 1, stars: 1 }],
  sky_aurora: ['nightskyhdri007', 0.12, 'sky night aurora northern lights stars arctic', { air: 1, stars: 1 }],
  env_meadow: ['alps_field', 1, 'meadow field mountains alps grass day sunny', {}],
  env_forest: ['forest_slope', 0.7, 'forest woods pine trees sun rays day', {}],
  env_forest_mist: ['misty_pines', 0.55, 'forest woods pine trees mist fog grey horror', {}],
  env_jungle: ['rainforest_trail', 0.6, 'jungle rainforest trees green tropical', {}],
  env_desert: ['goegap', 1.1, 'desert sand rocks sunny day canyon mars', {}],
  env_beach: ['spiaggia_di_mondello', 1.05, 'beach sand sea coast sunny summer', {}],
  env_lake: ['bell_park_pier', 0.7, 'lake pier water hills evening calm', {}],
  env_snow: ['snowy_field', 1.05, 'snow field winter sunny cold', {}],
  env_street: ['urban_street_04', 0.75, 'street city town houses day london', {}],
  env_street_night: ['cobblestone_street_night', 0.22, 'street city town night lamps orange', {}],
  env_city_night: ['shanghai_bund', 0.2, 'city skyline night neon lights water promenade', {}],
  env_cave: ['small_cave', 0.35, 'cave rock opening dark adventure', {}],
  env_cellar: ['drachenfels_cellar', 0.3, 'cellar dungeon cave stone dark', {}],
  env_tunnel: ['concrete_tunnel_02', 0.4, 'tunnel bunker concrete underground', {}],
  env_warehouse: ['empty_warehouse_01', 0.5, 'warehouse factory hall industrial lamps', {}],
  env_garage: ['autoshop_01', 0.65, 'garage workshop car factory hall bright', {}],
  env_cloister: ['historic_cloister_passage', 0.5, 'cloister church monastery castle arches', {}],
  env_room: ['lythwood_room', 0.5, 'room living bedroom hotel warm house', {}],
  env_fireplace: ['fireplace', 0.3, 'fireplace room warm cosy night fire lamp', {}],
  studio_soft: ['studio_small_09', 0.9, 'studio softbox white product neutral reflections', {}],
  studio_dark: ['monochrome_studio_02', 0.55, 'studio dark contrast car product reflections', {}],
  studio_neon: ['ferndale_studio_12', 0.4, 'studio neon blue purple cyberpunk club lights', {}],
}
export const LIGHTS = Object.entries(LIST).map(([name, [src, level, tags, o]]) => ({ name, src, level, tags, ...o }))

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
  const dir3 = (i) => [D[i * 3], D[i * 3 + 1], D[i * 3 + 2]], full = p.map((s) => s.slice())

  // The strongest light: the sun or moon, or the brightest window or lamp.
  const soft = blur(Y, w, h, 2.5, false); let top = 0; for (let i = 0; i < n; i++) if (soft[i] > soft[top] && (D[i * 3 + 1] > -0.05)) top = i
  let key = dir3(top)
  const [mid, high] = percentiles(Y, [0.5, 0.97]), wide = job.air || soft[top] > 40 * high ? 0.24 : 0.7
  for (let t = 0; t < 6; t++) { const s = [0, 0, 0]; for (let i = 0; i < n; i++) if (dot(dir3(i), key) > Math.cos(wide)) { const k = Math.max(0, Y[i] - high) * O[i]; for (let c = 0; c < 3; c++) s[c] += D[i * 3 + c] * k } if (Math.hypot(...s) > 0) key = unit(s) }
  // Light above what lies around it goes out of the picture and into the sun.
  const ring = []; for (let i = 0; i < n; i++) { const d = dot(dir3(i), key); if (d < Math.cos(wide * 0.6) && d > Math.cos(wide)) ring.push(Y[i]) } ring.sort((a, b) => a - b)
  const around = Math.max(ring[Math.floor(ring.length * 0.5)] ?? mid, mid), E = [0, 0, 0]
  for (let i = 0; i < n; i++) { const a = Math.acos(clamp(dot(dir3(i), key), -1, 1)); if (a > wide) continue; const cap = around * (1 + 5 * Math.exp(-a / (wide * 0.25))); if (Y[i] > cap) { const k = 1 - cap / Y[i]; for (let c = 0; c < 3; c++) { E[c] += p[c][i] * k * O[i]; p[c][i] *= 1 - k } Y[i] = cap } }
  // What reaches a level floor, without and with the sun.
  const floor = (q) => { const s = [0, 0, 0]; for (let i = 0; i < n / 2; i++) for (let c = 0; c < 3; c++) s[c] += q[c][i] * O[i] * D[i * 3 + 1]; return s }
  const fromSky = lum(...floor(p)), sunLum = lum(...E), up = Math.max(key[1], 0.12)
  // Real suns are up to ten times stronger than their sky; four times still reads as sunshine and keeps shadows open. Soft skies get a faint sun for grounding.
  let sun = clamp(sunLum, fromSky * 0.35, fromSky * 4 / Math.max(up, 0.35)); if (job.stars) sun = fromSky * 0.5
  const scale = job.level * Math.PI / (fromSky + sun * up), hue = sunLum > fromSky * 0.02 ? E.map((v) => v / Math.max(...E)) : (() => { const f = floor(p); return f.map((v) => v / Math.max(...f)) })()
  for (const s of p) for (let i = 0; i < n; i++) s[i] *= scale; for (const s of full) for (let i = 0; i < n; i++) s[i] *= scale
  if (job.air) { // ground under a sky: it gives back a quarter of what falls on it
    const f = floor(p).map((v, c) => (v + sun * scale * hue[c] * up * 0.6) / Math.PI * [0.27, 0.25, 0.22][c])
    for (let i = n >> 1; i < n; i++) { const t = smooth(0, 0.16, -D[i * 3 + 1]); for (let c = 0; c < 3; c++) p[c][i] += (f[c] - p[c][i]) * t }
  }
  const mean = (from, to) => { const s = [0, 0, 0]; let t = 0; for (let i = 0; i < n; i++) { const e = D[i * 3 + 1]; if (e < from || e > to) continue; for (let c = 0; c < 3; c++) s[c] += p[c][i] * O[i]; t += O[i] } return s.map((v) => v / t) }
  const meta = { tags: job.tags, src: job.src.includes('skyhdri') ? 'ambientcg' : 'polyhaven', t: 'webp', sunDir: key.map((v) => +v.toFixed(4)), sunColor: hue.map((v) => +v.toFixed(3)), sunPower: +(sun * scale).toPrecision(3), sunSoft: +clamp(1 - sunLum / (fromSky * 0.8)).toFixed(2), sky: r3(mean(0, 1)), ground: r3(mean(-1, 0)), horizon: r3(mean(0, 0.09)), level: job.level }

  const peak = Math.min(64, p.reduce((m, s) => s.reduce((a, v) => Math.max(a, v), m), 0)), a = pack(p, peak), f1 = `${job.name}.webp`, size = await webp(path.join(OUT, f1), a.planes, w, h, { quality: 86, least: 62, max: 90e3 })
  // The picture to look at: twice as large, its detail from the 4K photograph, its light from the panorama.
  const jpg = files.find((f) => /tonemapped/.test(f)), assets = { [`hdri:${job.name}`]: { f: `hdris/${f1}`, ...meta, hdr: a.hdr } }, out = [f1]
  if (jpg && !job.name.startsWith('studio')) {
    const W = w * 2, H = h * 2, big = await load(path.join(dir, jpg), { w: W, h: H, light: true, channels: 3 }), q = []
    for (let c = 0; c < 3; c++) {
      const small = half(big.p[c], W, H), d = new Float32Array(W * H), at = (s, x, y) => { x = (x + w) % w; y = clamp(y, 0, h - 1); const x0 = Math.floor(x), y0 = Math.floor(y), x1 = (x0 + 1) % w, y1 = Math.min(h - 1, y0 + 1), fx = x - x0, fy = y - y0; return (s[y0 * w + x0] * (1 - fx) + s[y0 * w + x1] * fx) * (1 - fy) + (s[y1 * w + x0] * (1 - fx) + s[y1 * w + x1] * fx) * fy }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / 2 - 0.25, v = y / 2 - 0.25, base = at(full[c], u, v), t = (big.p[c][y * W + x] + 0.004) / (at(small, u, v) + 0.004); d[y * W + x] = base * clamp(t, 0.3, 3.2) ** 1.1 }
      q.push(d)
    }
    const b = pack(q, 16), f2 = `${job.name}_backdrop.webp`; await webp(path.join(OUT, f2), b.planes, W, H, { quality: 84, least: 50, max: 230e3 }); out.push(f2)
    assets[`hdri:${job.name}/backdrop`] = { f: `hdris/${f2}`, t: 'webp', src: meta.src, hdr: b.hdr }; assets[`hdri:${job.name}`].backdrop = `${job.name}/backdrop`; assets[`hdri:${job.name}`].needs = [`hdri:${job.name}/backdrop`]
  }
  void size; return { name: job.name, files: out, assets, note: { sunToSky: +(sunLum / fromSky).toFixed(2), wide, peak: +peak.toFixed(1) } }
}
