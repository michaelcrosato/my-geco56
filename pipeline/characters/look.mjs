// Contact sheets of characters and moves, drawn in a hidden browser: the eyes of this pipeline.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
export const ROOT = path.resolve(import.meta.dirname, '..', '..')
export async function openLook() {
  const js = (await build({ entryPoints: [path.join(import.meta.dirname, 'look-page.js')], bundle: true, write: false, format: 'iife', minify: true, logLevel: 'error' })).outputFiles[0].text
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, '.cache', 'browser.json'), 'utf8'))
  const b = await chromium.launch({ executablePath: saved.exe, args: ['--hide-scrollbars', '--force-color-profile=srgb', ...saved.args], headless: true })
  const page = await b.newPage({ viewport: { width: 800, height: 600 } })
  const said = new Set(), say = (t) => { if (!said.has(t)) { said.add(t); console.log('PAGE', t) } }
  page.on('pageerror', (e) => say(e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') say(m.text().slice(0, 300)) })
  await page.route('http://look.local/**', (r) => {
    const u = r.request().url(); if (u.endsWith('/index.html')) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' })
    const f = decodeURIComponent(new URL(u).pathname.slice(5)); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://look.local/index.html'); await page.addScriptTag({ content: js }); await page.waitForFunction(() => window.ready)
  return {
    page,
    async sheet(job, out) {
      const r = await page.evaluate((j) => window.sheet(j), job); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(r.img, 'base64')); return r.info
    },
    forget: () => page.evaluate(() => window.forget()),
    close: () => b.close(),
  }
}
// node look.mjs job.json out.jpg
if (process.argv[1] === import.meta.filename) { const l = await openLook(); try { console.log(await l.sheet(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.argv[3])) } finally { await l.close() } }
