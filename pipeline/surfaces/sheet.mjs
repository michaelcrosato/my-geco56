// Contact sheets of what the pipeline made, drawn with three.js as a game would draw it: node pipeline/materials.mjs sheets
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { browser, closeBrowser } from '../../tools/browser.mjs'
import { lin, sharp, srgb } from './img.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..')
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', js: 'text/javascript', html: 'text/html', hdr: 'application/octet-stream' }

/** Opens a page that can read files of this project and calls fn with it. */
export async function withPage(entry, size, fn) {
  const js = (await build({ entryPoints: [path.join(import.meta.dirname, entry)], bundle: true, write: false, format: 'iife', globalName: 'S', target: 'chrome120', logLevel: 'error', absWorkingDir: ROOT })).outputFiles[0].text
  const b = await browser(), ctx = await b.newContext({ viewport: size }), page = await ctx.newPage()
  page.on('pageerror', (e) => console.error('PAGE', e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('PAGE', m.text()) })
  await page.route('http://geco.local/**', (r) => { const p = decodeURIComponent(new URL(r.request().url()).pathname); if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><style>body{margin:0;background:#1b1d20}canvas{display:block}</style><body></body>' }); const f = path.join(ROOT, p); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: MIME[f.split('.').pop()] ?? 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }) })
  await page.goto('http://geco.local/'); await page.addScriptTag({ content: js })
  try { return await fn(page) } finally { await ctx.close(); await closeBrowser() }
}
const label = (t, w, h = 18, size = 13) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#1b1d20"/><text x="4" y="${h - 5}" font-size="${size}" font-family="sans-serif" fill="#e8eaed">${t.replace(/[<&]/g, ' ')}</text></svg>`)
/** Lays pictures out in a grid, each under its name. */
export async function grid(file, cells, W, H, cols, quality = 88) {
  const L = 18, rows = Math.ceil(cells.length / cols), comp = cells.flatMap(([name, buf], i) => [{ input: label(name, W, L), left: (i % cols) * W, top: Math.floor(i / cols) * (H + L) }, { input: buf, left: (i % cols) * W, top: Math.floor(i / cols) * (H + L) + L }])
  fs.mkdirSync(path.dirname(file), { recursive: true }); await sharp({ create: { width: W * cols, height: (H + L) * rows, channels: 3, background: '#1b1d20' } }).composite(comp).jpeg({ quality }).toFile(file); return file
}

/** Every material on a ball, on a 10 m floor seen at a flat angle, and on a wall behind it. */
export async function materialSheets(list, dir, { W = 500, H = 300, cols = 4, rows = 5, name = 'materials', env, sun } = {}) {
  const out = []
  await withPage('page-materials.ts', { width: W, height: H }, async (page) => {
    await page.evaluate((o) => window.S.init(o), { W, H, env, sun }); const cells = []
    for (const m of list) { const url = await page.evaluate((x) => window.S.show(x), m); cells.push([`${m.name}  ·  ${m.tile} m  ·  ${m.kb} KB`, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')]) }
    for (let i = 0; i * cols * rows < cells.length; i++) out.push(await grid(path.join(dir, `${name}-${i + 1}.jpg`), cells.slice(i * cols * rows, (i + 1) * cols * rows), W, H, cols))
  })
  return out
}

/** Every environment with its sun: three balls seen towards the light and away from it. */
export async function lightSheets(list, dir, { W = 480, H = 270, name = 'lights', ground = '/assets/textures/materials/paving_slabs' } = {}) {
  const out = []
  await withPage('page-lights.ts', { width: W, height: H }, async (page) => {
    await page.evaluate((o) => window.S.init(o), { W, H, ground }); const cells = []
    for (const m of list) { const two = await page.evaluate((x) => window.S.show(x), m); const pair = two.map((u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')); cells.push([`${m.name}  ·  ${m.kb} KB  ·  sun ${m.sunPower}`, await sharp({ create: { width: W * 2, height: H, channels: 3, background: '#000' } }).composite([{ input: pair[0], left: 0, top: 0 }, { input: pair[1], left: W, top: 0 }]).png().toBuffer()]) }
    for (let i = 0; i * 12 < cells.length; i++) out.push(await grid(path.join(dir, `${name}-${i + 1}.jpg`), cells.slice(i * 12, i * 12 + 12), W * 2, H, 2))
  })
  return out
}

/** Every flipbook as a game would blend it, over a dark and a light ground. */
export async function flipbookSheets(list, dir, { W = 640, H = 480, name = 'flipbooks' } = {}) {
  const cells = [], film = (x) => { const v = x * 0.95 * 1.1; return Math.min(1, Math.max(0, (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)) * 1.02) }
  for (const m of list) {
    const { data, info } = await sharp(path.join(ROOT, 'assets', m.f)).raw().toBuffer({ resolveWithObject: true }), c = info.channels, k = Math.min(W / info.width, H / info.height), w = Math.floor(info.width * k), h = Math.floor(info.height * k), out = Buffer.alloc(info.width * info.height * 3)
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const i = y * info.width + x, back = x < info.width / 2 ? [0.02, 0.025, 0.035] : [0.24, 0.32, 0.4], q = [0, 1, 2].map((j) => lin(data[i * c + j] / 255)), a = c > 3 ? data[i * c + 3] / 255 : 0, tint = [1, 0.52, 0.16]
      for (let j = 0; j < 3; j++) { const v = m.heat ? Math.pow(q[j], 4.5 - 3.5 * tint[j]) * (m.peak ?? 1) : q[j] * (m.peak ?? 1); out[i * 3 + j] = srgb(film(v + back[j] * (1 - a))) * 255 }
    }
    cells.push([`${m.name}  ·  ${m.cols}×${m.rows}  ${m.frames} frames  ${m.fps} fps  ${m.blend}${m.grey ? ' grey' : ''}${m.heat ? ' heat' : ''}${m.loop ? ' loop' : ''}  ·  ${m.kb} KB`, await sharp(await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).resize(w, h).png().toBuffer()).extend({ right: W - w, bottom: H - h, background: '#1b1d20' }).png().toBuffer()])
  }
  const out = []; for (let i = 0; i * 9 < cells.length; i++) out.push(await grid(path.join(dir, `${name}-${i + 1}.jpg`), cells.slice(i * 9, i * 9 + 9), W, H, 3)); return out
}

/** The small textures as they are, tiled twice, and the planets on balls. */
export async function textureSheets(list, dir, { name = 'textures' } = {}) {
  const W = 480, H = 360, cells = [], out = []
  for (const m of list.filter((x) => !x.planet)) {
    const i = sharp(path.join(ROOT, 'assets', m.f)), s = await i.metadata(), k = Math.min(W / s.width, H / s.height), small = await i.flip(!!m.v).resize(Math.floor(s.width * k), Math.floor(s.height * k), { fit: 'fill', kernel: s.width < 200 ? 'nearest' : 'lanczos3' }).flatten({ background: '#203040' }).toColourspace('srgb').png().toBuffer()
    cells.push([`${m.name}  ·  ${s.width}×${s.height}  ·  ${m.kb} KB`, await sharp({ create: { width: W, height: H, channels: 3, background: '#1b1d20' } }).composite([{ input: small, left: 0, top: 0 }]).png().toBuffer()])
  }
  if (cells.length) out.push(await grid(path.join(dir, `${name}.jpg`), cells, W, H, 4))
  const balls = list.filter((x) => x.planet); if (balls.length) await withPage('page-planets.ts', { width: W, height: H }, async (page) => {
    await page.evaluate((o) => window.S.init(o), { W, H }); const c = []; for (const m of balls) { const u = await page.evaluate((x) => window.S.show(x), m); c.push([`${m.name}  ·  ${m.kb} KB`, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')]) }
    out.push(await grid(path.join(dir, `${name}-planets.jpg`), c, W, H, 4))
  })
  return out
}
