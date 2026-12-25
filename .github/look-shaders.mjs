// For a while only: what every shader costs on a machine that has never seen it. Run once per machine: the system keeps what it has translated.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { browser, closeBrowser } from '../tools/browser.mjs'
await browser(); await closeBrowser(); const { exe, args } = JSON.parse(fs.readFileSync('.cache/browser3.json', 'utf8')), out = path.resolve('out'); fs.mkdirSync(out, { recursive: true })
for (const [which, name] of process.argv.slice(2).map((x) => x.split(':'))) {
  // not ./geco build: that opens the file to prove it, and then the system knows the shaders
  const m = await import(pathToFileURL(path.resolve(which === 'old' ? 'old' : '.', 'tools/build.mjs')).href), b = await m.buildGame(m.findGame(name)); fs.copyFileSync(b.file, path.join(out, `${which}-${name}.html`))
}
for (const [which, name] of process.argv.slice(2).map((x) => x.split(':'))) {
  const file = path.join(out, `${which}-${name}.html`), home = fs.mkdtempSync(path.join(os.tmpdir(), 'shaders-')), ctx = await chromium.launchPersistentContext(home, { executablePath: exe, args, headless: true, viewport: { width: 1280, height: 720 } }), p = await ctx.newPage()
  await p.addInitScript(() => {
    window.news = []; const w = setInterval(() => { const r = document.getElementById('geco'); if (!r) return; clearInterval(w); for (const k of ['geco-loading', 'geco-ready', 'geco-fatal']) r.addEventListener(k, (e) => { const d = e.detail ?? {}, l = news.at(-1), what = k === 'geco-loading' ? d.words : k; if (l?.[1] !== what) news.push([Math.round(performance.now()), what]) }) }, 1)
    window.pipes = []; if (window.GPUDevice) for (const k of ['createRenderPipeline', 'createComputePipeline']) {
      const now = GPUDevice.prototype[k], later = GPUDevice.prototype[k + 'Async'], size = (d) => 0
      GPUDevice.prototype[k] = function (d) { const at = performance.now(); this.pushErrorScope('internal'); const r = now.call(this, d), x = { name: d.label, how: 'now', at }; pipes.push(x); this.popErrorScope().then(() => { x.done = performance.now() }); return r }
      GPUDevice.prototype[k + 'Async'] = function (d) { const x = { name: d.label, how: 'later', at: performance.now() }; pipes.push(x); const r = later.call(this, d); r.then(() => { x.done = performance.now() }, () => {}); return r }
    }
  })
  const t = Date.now(); await p.goto(pathToFileURL(file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 180000, polling: 16 }); await p.waitForTimeout(1500); const r = await p.evaluate(() => ({ news, pipes }))
  console.log(`\n${which} ${name}: ${r.news.map(([t, w]) => `${t} ${w}`).join(' · ')}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); let last = 0
  for (const x of r.pipes.sort((a, b) => a.done - b.done)) { console.log(`  ${x.how.padEnd(6)}${Math.round(x.at).toString().padStart(6)} → ${Math.round(x.done).toString().padStart(6)}  ${Math.round(x.done - Math.max(last, x.at)).toString().padStart(5)} ms after the one before  ${x.name}`); last = x.done }
  await ctx.close()
}
process.exit(0)
