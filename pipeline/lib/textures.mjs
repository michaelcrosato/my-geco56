// Turns source images into the library's shared webp textures. Results are kept in .cache/models/tex, so a second run is quick.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '../..'), CACHE = path.join(ROOT, '.cache', 'models', 'tex')
sharp.concurrency(2)
const VERSION = 3
const sha = (...x) => { const h = crypto.createHash('sha1'); for (const v of x) h.update(typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v)); return h.digest('hex') }
const raw = async (img, channels) => { let s = sharp(img, { limitInputPixels: false }); s = channels === 4 ? s.ensureAlpha() : s.removeAlpha(); const { data, info } = await s.toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height, c: info.channels } }

/** Fills the colour under transparent pixels from their neighbours, so edges have no dark fringe. */
export function bleed({ data, w, h }) {
  const levels = [{ w, h, d: Float32Array.from({ length: w * h * 4 }, (_, i) => { const a = data[(i >> 2) * 4 + 3] / 255; return i % 4 === 3 ? a : data[i] * a }) }]
  while (levels.at(-1).w > 1 || levels.at(-1).h > 1) {
    const s = levels.at(-1), W = Math.max(1, s.w >> 1), H = Math.max(1, s.h >> 1), d = new Float32Array(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) { let v = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) v += s.d[(Math.min(s.h - 1, y * 2 + b) * s.w + Math.min(s.w - 1, x * 2 + a)) * 4 + k]; d[(y * W + x) * 4 + k] = v / 4 }
    levels.push({ w: W, h: H, d })
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (data[i + 3] > 200) continue
    for (const l of levels) { const j = (Math.min(l.h - 1, Math.floor(y * l.h / h)) * l.w + Math.min(l.w - 1, Math.floor(x * l.w / w))) * 4, a = l.d[j + 3]; if (a > 0.15) { for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, l.d[j + k] / a); break } }
  }
}

export class Textures {
  /** family is the first part of every name, such as 'village'. */
  constructor(family) { this.family = family; this.assets = {}; this.known = new Map(); this.byKey = new Map() }
  async put(name, key, meta, make) {
    const full = `${this.family}/${name}`, had = this.known.get(full); if (had && had !== key) throw new Error(`Two different images want the name ${full}.`)
    if (had) return full; this.known.set(full, key); const same = this.byKey.get(key); if (same) return same; this.byKey.set(key, full)
    const cached = path.join(CACHE, key + '.webp'), out = path.join(ROOT, 'assets', 'textures', this.family, name + '.webp'); fs.mkdirSync(CACHE, { recursive: true }); fs.mkdirSync(path.dirname(out), { recursive: true })
    if (!fs.existsSync(cached)) fs.writeFileSync(cached, await make())
    fs.copyFileSync(cached, out)
    this.assets[`texture:${full}`] = { f: path.relative(path.join(ROOT, 'assets'), out), t: 'webp', b: fs.statSync(out).size, ...meta }
    return full
  }
  /** Colours. alpha: keeps transparency. exact: flat palettes, stored without loss. tint: multiplies by a colour. white: keeps only the shape. */
  async color(name, file, { size = 1024, quality = 82, alpha = false, exact = false, crop, tint, white = false, grade, alphaQuality = 90 } = {}) {
    const src = Buffer.isBuffer(file) ? file : fs.readFileSync(file), key = sha(String(VERSION), src, { size, quality, alpha, exact, crop, tint, white, grade: String(grade), ...(alphaQuality === 90 ? {} : { alphaQuality }) }, 'color')
    return this.put(name, key, {}, async () => {
      let s = sharp(src, { limitInputPixels: false }); if (crop) s = s.extract(crop)
      const m = await s.metadata(), side = Math.min(size, Math.max(m.width, m.height)), im = await raw(await s.png().toBuffer(), alpha ? 4 : 3)
      if (tint || grade) for (let i = 0; i < im.data.length; i += im.c) { if (tint) for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, im.data[i + k] * tint[k]); if (grade) { const v = grade(im.data[i], im.data[i + 1], im.data[i + 2]); im.data[i] = v[0]; im.data[i + 1] = v[1]; im.data[i + 2] = v[2] } }
      if (alpha) { if (white) for (let i = 0; i < im.data.length; i += 4) im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; else bleed(im) }
      let o = sharp(im.data, { raw: { width: im.w, height: im.h, channels: im.c } })
      if (alpha) { // colour and shape are resized apart, so transparent pixels keep their colour
        const box = { width: side, height: side, fit: 'inside' }, rgb = await o.clone().removeAlpha().resize(box).raw().toBuffer({ resolveWithObject: true }), a = await o.clone().extractChannel(3).resize(box).raw().toBuffer()
        o = sharp(rgb.data, { raw: { width: rgb.info.width, height: rgb.info.height, channels: 3 } }).joinChannel(a, { raw: { width: rgb.info.width, height: rgb.info.height, channels: 1 } })
      } else o = o.resize({ width: side, height: side, fit: 'inside', kernel: exact ? 'nearest' : 'lanczos3' })
      return o.webp(exact ? { lossless: true, effort: 6, exact: true } : { quality, alphaQuality, effort: 6, smartSubsample: true, exact: true }).toBuffer()
    })
  }
  /** Bumps. flip: the source has green pointing down (DirectX). */
  async normal(name, file, { size = 1024, quality = 84, flip = false } = {}) {
    const src = fs.readFileSync(file), key = sha(String(VERSION), src, { size, quality, flip }, 'normal')
    return this.put(name, key, { linear: true }, async () => {
      const im = await raw(await sharp(src, { limitInputPixels: false }).resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).png().toBuffer(), 3)
      for (let i = 0; i < im.data.length; i += 3) { if (flip) im.data[i + 1] = 255 - im.data[i + 1]; const x = im.data[i] / 127.5 - 1, y = im.data[i + 1] / 127.5 - 1, z = Math.max(0.02, im.data[i + 2] / 127.5 - 1), l = Math.hypot(x, y, z); im.data[i] = (x / l + 1) * 127.5; im.data[i + 1] = (y / l + 1) * 127.5; im.data[i + 2] = (z / l + 1) * 127.5 }
      return sharp(im.data, { raw: { width: im.w, height: im.h, channels: 3 } }).webp({ quality, effort: 6, smartSubsample: true }).toBuffer()
    })
  }
  /** Occlusion, roughness and metal in one image. Give orm (already packed) or any of occ, rough, metal (grey images). */
  async orm(name, { orm, occ, rough, metal, size = 512, quality = 78, metalness, roughness, metalScale = 1 } = {}) {
    const files = { orm, occ, rough, metal }, key = sha(String(VERSION), ...Object.entries(files).flatMap(([k, f]) => f ? [k, fs.readFileSync(f)] : []), { size, quality, metalness, roughness: String(roughness), ...(metalScale === 1 ? {} : { metalScale }) }, 'orm')
    return this.put(name, key, { linear: true }, async () => {
      const box = { width: size, height: size, fit: 'inside', withoutEnlargement: true }, get = async (f) => f && raw(await sharp(f, { limitInputPixels: false }).resize(box).png().toBuffer(), 3), [a, o, r, m] = await Promise.all([orm, occ, rough, metal].map(get)), any = a ?? r ?? o ?? m, d = Buffer.alloc(any.w * any.h * 3)
      for (let i = 0; i < d.length; i += 3) { d[i] = a ? a.data[i] : o ? o.data[i] : 255; d[i + 1] = roughness ? Math.max(0, Math.min(255, roughness(a ? a.data[i + 1] : r ? r.data[i] : 200))) : a ? a.data[i + 1] : r ? r.data[i] : 200; d[i + 2] = metalness !== undefined ? metalness * 255 : (a ? a.data[i + 2] : m ? m.data[i] : 0) * metalScale }
      return sharp(d, { raw: { width: any.w, height: any.h, channels: 3 } }).webp({ quality, effort: 6, smartSubsample: true }).toBuffer()
    })
  }
  /** A small data image kept without loss. */
  async exactLinear(name, png) { return this.put(name, sha(String(VERSION), png, 'exact'), { linear: true }, () => sharp(png).webp({ lossless: true, effort: 6, exact: true }).toBuffer()) }
  /** Average colour of a grey or colour image, 0..1. */
  static async mean(file) { const s = await sharp(file, { limitInputPixels: false }).stats(); return s.channels.map((c) => c.mean / 255) }
}
