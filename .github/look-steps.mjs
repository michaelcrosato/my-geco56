// For a while only: where the time goes until a player sees the game. The steps of the loading screen, what the card has to translate, and which functions work longest.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame } from '../tools/build.mjs'
await browser(); await closeBrowser(); const { exe, args } = JSON.parse(fs.readFileSync('.cache/browser3.json', 'utf8'))
for (const name of process.argv.slice(2)) {
  const built = await buildGame(findGame('examples/' + name), { minify: false }), home = fs.mkdtempSync(path.join(os.tmpdir(), 'steps-')), ctx = await chromium.launchPersistentContext(home, { executablePath: exe, args, headless: true, viewport: { width: 1280, height: 720 } })
  for (const visit of ['first', 'second', 'third, with a profile']) {
    const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); await p.addInitScript(() => {
      window.news = []; const w = setInterval(() => { const r = document.getElementById('geco'); if (!r) return; clearInterval(w); for (const k of ['geco-loading', 'geco-ready', 'geco-fatal']) r.addEventListener(k, (e) => { const d = e.detail ?? {}, l = news.at(-1), what = k === 'geco-loading' ? d.words : k; if (l?.[1] !== what) news.push([Math.round(performance.now()), what]) }) }, 1)
      if (window.GPUDevice) for (const k of ['createRenderPipelineAsync', 'createComputePipelineAsync']) { const was = GPUDevice.prototype[k]; window.told ??= []; GPUDevice.prototype[k] = function (d) { const x = { name: d.label, at: performance.now() }; told.push(x); const r = was.call(this, d); void r.then(() => { x.done = performance.now() }, () => {}); return r } }
      if (window.GPUDevice) for (const k of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule', 'createTexture']) { const was = GPUDevice.prototype[k]; window.asked ??= {}; asked[k] = [0, 0]; GPUDevice.prototype[k] = function (d) { const t = performance.now(), r = was.call(this, d); asked[k][0]++; asked[k][1] += performance.now() - t; return r } }
      const long = window.long = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ entryTypes: ['longtask'] }) } catch { /* not here */ }
    })
    if (visit.startsWith('third')) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start') }
    await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 120000, polling: 16 }); const r = await p.evaluate(() => ({ news, asked, told: window.told ?? [], marks: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('geco')).map((m) => `${Math.round(m.startTime)} ${m.name.slice(5)}`), long: long.filter((x) => x[1] > 60) }))
    console.log(`${name}, ${visit} visit: ${r.news.map(([t, w]) => `${t} ${w}`).join(' · ')}\n   asked of the card: ${Object.entries(r.asked ?? {}).map(([k, [n, ms]]) => `${k} ${n} in ${ms.toFixed(0)} ms`).join(', ')}\n   marks: ${r.marks.join(' · ')}\n   shaders asked at > there at: ${r.told.map((x) => `${Math.round(x.at)}>${Math.round(x.done)}`).join(' ')}\n   longest pieces of work: ${r.long.map(([t, d]) => `${d} ms at ${t}`).join(', ')}`)
    if (visit.startsWith('third')) {
      const { profile } = await cdp.send('Profiler.stop'), self = new Map(), all = new Map(), by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id)
      profile.samples.forEach((id, i) => { const dt = profile.timeDeltas[i] / 1000, key = (n) => `${n.callFrame.functionName || '(no name)'} ${n.callFrame.url.split('/').pop().slice(0, 20)}:${n.callFrame.lineNumber + 1}`; self.set(key(by.get(id)), (self.get(key(by.get(id))) ?? 0) + dt); const seen = new Set(); for (let k = id; k !== undefined; k = up.get(k)) { const q = key(by.get(k)); if (!seen.has(q)) { seen.add(q); all.set(q, (all.get(q) ?? 0) + dt) } } })
      const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `     ${v.toFixed(0).padStart(5)} ms ${k}`).join('\n'); console.log(`   by itself:\n${top(self, 28)}\n   with all it calls:\n${top(all, 60)}`)
    }
    await p.waitForTimeout(800); await p.close()
  }
  await ctx.close(); fs.rmSync(home, { recursive: true, force: true })
}
process.exit(0)
