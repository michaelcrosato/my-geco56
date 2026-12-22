// Contact sheets of what the pipeline made, drawn with three.js as a game would draw it: node pipeline/materials.mjs sheets
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { browser, closeBrowser } from '../../tools/browser.mjs'
import { sharp } from './img.mjs'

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
