// Flipbooks: short animations as sheets of small pictures. Smoke and fire come from simulations by Unity Labs (CC0), magic from fluid.mjs,
// water from splash.mjs.
//
// Frame 0 is top left, then along the rows. blend 'premultiplied' has cover in alpha and colour already multiplied by it; 'add' has no
// alpha and is only light. Colours are sRGB; after decoding multiply them by peak, so that fire is brighter than white and glows.
// grey ones take any colour; heat ones are temperatures: colour = pow(vec3(t), mix(vec3(4.5), vec3(1.0), tint)) * peak.
import fs from 'node:fs'
import path from 'node:path'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { FloatType } from 'three'
import { FLUIDS, toFrames } from './fluid.mjs'
import { clamp, mix, smooth, srgb, webp } from './img.mjs'
import { SPLASHES, splashFrames } from './splash.mjs'

const U = 'misc/unity-vfx-flipbooks'
// name: [file, its columns, its rows, frames kept, columns out, cell [w, h], words, options]
const LIST = {
  explosion_big: [`${U}/Explosion02HD/Explosion02HD_5x5.exr`, 5, 5, 25, 5, [256, 256], 'explosion fireball blast bomb boom fire smoke', { fps: 20, peak: 5 }],
  explosion_dark: [`${U}/Explosion01/Explosion01_5x5.exr`, 5, 5, 25, 5, [192, 192], 'explosion blast black smoke fire fuel grenade', { fps: 22, peak: 4 }],
  explosion_quick: [`${U}/Explosion00/Explosion00_5x5.exr`, 5, 5, 25, 5, [192, 192], 'explosion blast rising fire smoke missile', { fps: 24, peak: 4 }],
  smoke_burst: [`${U}/Explosion01-light-nofire/Explosion01-light-nofire_5x5.exr`, 5, 5, 25, 5, [192, 192], 'smoke puff burst dust poof cloud impact grey', { fps: 22, grey: true, gain: 1.7 }],
  smoke_loop: [`${U}/WispySmoke02/WispySmoke02_8x8.exr`, 8, 8, 32, 8, [128, 128], 'smoke steam fog cloud loop grey dense', { fps: 16, grey: true, loop: true, gain: 1.7 }],
  smoke_wisp: [`${U}/WispySmoke03/WispySmoke03_8x8.exr`, 8, 8, 32, 8, [128, 128], 'smoke steam mist wisp loop grey thin', { fps: 16, grey: true, loop: true, gain: 1.7 }],
  smoke_column: [`${U}/DiscSmoke01/DiscSmoke01_16x4.exr`, 16, 4, 32, 8, [128, 256], 'smoke column chimney rising plume loop grey fire', { fps: 18, grey: true, loop: true, top: 0.6, foot: true }],
  smoke_candle: [`${U}/CandleSmoke01/CandleSmoke01_20x4.exr`, 20, 4, 40, 10, [64, 128], 'smoke thin candle incense cigarette trail loop grey', { fps: 20, grey: true, loop: true, gain: 1.6, foot: true }],
  smoke_puffs: [[1, 2, 3, 4].map((i) => `${U}/Cloud0${i}/Cloud0${i}_8x8.exr`), 8, 8, 4, 4, [192, 192], 'puffs cloud smoke dust soft static variants grey', { fps: 0, grey: true, gain: 1.7, still: true }],
  fireball_hot: [`${U}/FireBall01/FireBall01-temperature_8x8.exr`, 8, 8, 32, 8, [128, 128], 'fireball fire ball burning projectile sun loop', { fps: 18, heat: true, loop: true, top: 26, peak: 5 }],
  fireball_wispy: [`${U}/FireBall04/FireBall04-temperature_8x8.exr`, 8, 8, 32, 8, [128, 128], 'fireball fire gas burning magic projectile loop', { fps: 18, heat: true, loop: true, top: 2.2, peak: 4 }],
  flame_torch: [`${U}/Flame02/../Flame02-temperature/Flame02-temperature_16x4.exr`, 16, 5, 40, 10, [112, 180], 'flame fire torch brazier burning loop tall', { fps: 20, heat: true, loop: true, top: 3, peak: 5, foot: true }],
  flame_licks: [`${U}/Flame03-hollow/Flame03-hollow-temperature_16x4.exr`, 16, 5, 40, 10, [112, 180], 'flame fire bonfire house burning detailed loop', { fps: 20, heat: true, loop: true, top: 2.2, peak: 5, foot: true }],
  flame_campfire: [`${U}/SmallFlame01-smaller/SmallFlame01-smaller-temperature_16x4.exr`, 15, 4, 30, 10, [120, 224], 'flame fire campfire fireplace burning loop', { fps: 18, heat: true, loop: true, top: 1.7, peak: 5, foot: true }],
  flame_candle: [`${U}/SmallFlame01-mini/SmallFlame01-mini-temperature_16x4.exr`, 15, 4, 30, 10, [96, 180], 'flame fire candle lantern lamp small loop', { fps: 16, heat: true, loop: true, top: 1.6, peak: 5, foot: true }],
}
export const FLIPBOOKS = [...Object.entries(LIST).map(([name, [file, cols, rows, keep, across, cell, tags, o]]) => ({ name, file, cols, rows, keep, across, cell, tags, ...o })), ...Object.entries(FLUIDS).map(([name, o]) => ({ name, src: 'geco_surfaces', ...o })), ...Object.entries(SPLASHES).map(([name, o]) => ({ name, src: 'geco_surfaces', grey: true, ...o }))]

/** Reads an EXR picture. Some of these files state the wrong size for their channel list, which is put right first. */
export function readExr(file) {
  const b = fs.readFileSync(file); let p = 8; const text = () => { const e = b.indexOf(0, p), s = b.toString('latin1', p, e); p = e + 1; return s }
  for (;;) { const n = text(); if (!n) break; text(); const at = p, size = b.readUInt32LE(p); p += 4; if (n !== 'channels') { p += size; continue } const s = p; while (b[p]) { text(); p += 16 } p++; b.writeUInt32LE(p - s, at) }
  const L = new EXRLoader(); L.setDataType(FloatType); const r = L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), n = r.width * r.height, c = r.data.length / n
  const planes = Array.from({ length: c }, (_, j) => { const d = new Float32Array(n); for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) d[(r.height - 1 - y) * r.width + x] = r.data[(y * r.width + x) * c + j]; return d })
  return { w: r.width, h: r.height, p: planes }
}
/** One picture of a sheet, brought to a new size by averaging. */
function cellOf(s, W, H, cols, rows, i, w, h) {
  const cw = W / cols, ch = H / rows, x0 = (i % cols) * cw, y0 = Math.floor(i / cols) * ch, d = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ax = x0 + x / w * cw, bx = x0 + (x + 1) / w * cw, ay = y0 + y / h * ch, by = y0 + (y + 1) / h * ch; let t = 0, k = 0
    for (let v = Math.floor(ay); v < by - 1e-6; v++) for (let u = Math.floor(ax); u < bx - 1e-6; u++) { const q = (Math.min(u + 1, bx) - Math.max(u, ax)) * (Math.min(v + 1, by) - Math.max(v, ay)); t += s[Math.min(H - 1, v) * W + Math.min(W - 1, u)] * q; k += q }
    d[y * w + x] = t / k
  }
  return d
}

/** Lays frames ({ rgb: 3 planes of light already multiplied by cover, a }) out as a sheet, and saves it with its meta. */
export async function saveSheet(job, frames, OUT) {
  const [w, h] = job.cell, cols = job.across, rows = Math.ceil(frames.length / cols), W = cols * w, H = rows * h, add = !frames[0].a, peak = job.peak ?? 1, P = Array.from({ length: job.grey || job.heat ? add ? 1 : 2 : add ? 3 : 4 }, () => new Float32Array(W * H))
  frames.forEach((f, i) => {
    const ox = (i % cols) * w, oy = Math.floor(i / cols) * h
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // The last pixels fade out, so that nothing bleeds into the next picture. A foot stays whole at the bottom.
      const m = smooth(0, 3, Math.min(x, w - 1 - x) + 0.5) * smooth(0, 3, Math.min(y, job.foot ? 99 : h - 1 - y) + 0.5), i2 = (oy + y) * W + ox + x, j = y * w + x
      if (P.length < 3) P[0][i2] = srgb(clamp(f.rgb[0][j] * m / peak)); else for (let c = 0; c < 3; c++) P[c][i2] = srgb(clamp(f.rgb[c][j] * m / peak))
      if (!add) P[P.length - 1][i2] = clamp(f.a[j] * m)
    }
  })
  const planes = P.length === 2 ? [P[0], P[0], P[0], P[1]] : P.length === 1 ? [P[0], P[0], P[0]] : P, file = `${job.name}.webp`
  await webp(path.join(OUT, file), planes, W, H, { quality: 82, least: 55, max: job.max ?? 190e3, alphaQuality: 72, exact: true })
  const meta = { f: `flipbooks/${file}`, t: 'webp', src: job.src ?? 'unity_flipbooks', tags: job.tags, cols, rows, frames: frames.length, fps: job.fps, loop: job.loop, blend: add ? 'add' : 'premultiplied', peak: peak === 1 ? undefined : peak, grey: job.grey, heat: job.heat, aspect: w === h ? undefined : +(w / h).toFixed(3), foot: job.foot, clamp: true }
  return { name: job.name, files: [file], assets: { [`flipbook:${job.name}`]: meta } }
}
/** Blends the end of a loop into its beginning when the simulation did not close it. */
export function closeLoop(frames, over = 6) {
  const far = (a, b) => { let t = 0; for (let i = 0; i < a.rgb[0].length; i++) t += Math.abs(a.rgb[0][i] - b.rgb[0][i]); return t }; let step = 0; for (let i = 1; i < frames.length; i++) step += far(frames[i], frames[i - 1]) / (frames.length - 1)
  if (far(frames.at(-1), frames[0]) < step * 1.8) return frames
  const n = frames.length - over, planes = (f) => f.a ? [...f.rgb, f.a] : f.rgb
  return frames.slice(0, n).map((f, i) => { if (i >= over) return f; const t = (i + 1) / (over + 1), g = frames[n + i], a = planes(f), b = planes(g), m = a.map((p, c) => p.map((v, j) => mix(b[c][j], v, t))); return { rgb: m.slice(0, 3), a: f.a && m[3] } })
}

/** Runs the fluid for each job and saves its sheet. */
export async function makeFluids(jobs, OUT) {
  const { withPage } = await import('./sheet.mjs'), out = []
  await withPage('page-fluid.ts', { width: 64, height: 64 }, async (page) => {
    await page.evaluate(() => window.S.init())
    for (const job of jobs) { const list = await page.evaluate((o) => window.S.simulate(o), { ...job.sim, w: job.cell[0], h: job.cell[1], frames: job.frames }); out.push(await saveSheet(job, toFrames(job, list), OUT)) }
  }); return out
}

export async function makeFlipbook(job, SRC, OUT) {
  if (job.scene) return saveSheet(job, splashFrames(job), OUT)
  const files = [].concat(job.file).map((f) => readExr(path.join(SRC, f))), [w, h] = job.cell, all = job.cols * job.rows, frames = []
  for (const im of files) for (let k = 0; k < job.keep; k++) {
    const i = Math.floor(k * all / job.keep), cell = (c) => cellOf(im.p[c], im.w, im.h, job.cols, job.rows, i, w, h), a = im.p.length > 3 && !job.heat ? cell(3) : null
    // The files hold plain colour next to their cover, so multiply first and average afterwards.
    if (a) { im.multiplied ??= (() => { for (let c = 0; c < 3; c++) for (let j = 0; j < im.p[c].length; j++) im.p[c][j] *= im.p[3][j]; return true })() }
    const g = job.gain ?? 1, top = job.top, rgb = job.grey || job.heat ? [cell(0)] : [0, 1, 2].map(cell)
    if (job.heat) for (let j = 0; j < rgb[0].length; j++) rgb[0][j] = (clamp(rgb[0][j] / top)) * (job.peak ?? 1)
    else for (const p of rgb) for (let j = 0; j < p.length; j++) p[j] = (top ? Math.min(p[j], top * a[j]) / top : p[j]) * g
    while (rgb.length < 3) rgb.push(rgb[0]); frames.push({ rgb, a })
  }
  return saveSheet(job, job.loop ? closeLoop(frames) : frames, OUT)
}
