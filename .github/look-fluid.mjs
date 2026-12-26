// Live play in Chrome on this Mac, second by second: pictures, the longest gap between two, and how long the page itself works on one. node look-fluid.mjs <example[@quality]…>; the old engine (in old/) and this one.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
fs.mkdirSync('out', { recursive: true })
for (const root of ['old', '.']) {
  const at = (f) => import(pathToFileURL(path.resolve(root, f)).href), { browser, closeBrowser } = await at('tools/browser.mjs'), { buildGame, findGame } = await at('tools/build.mjs'), b = await browser(), which = root === 'old' ? 'old' : 'new'
  for (const x of process.argv.slice(2)) try {
    const [n, quality = 'high'] = x.split('@'), built = await buildGame(findGame(path.resolve(root, 'examples', n))), ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage()
    await p.addInitScript((quality) => { window.__GECO_TOOL = { mute: true, scene: 'play', quality }; const raf = window.requestAnimationFrame.bind(window), log = window.__log = []; let spent = 0; window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); try { f(t) } finally { spent += performance.now() - a } }); let last = 0; const tick = (t) => { if (last) log.push([t, t - last, spent]); last = t; spent = 0; raf(tick) }; raf(tick) }, quality)
    const t0 = Date.now(); await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 240000, polling: 50 }); const ready = Date.now() - t0, from = await p.evaluate(() => performance.now()); await p.keyboard.down('KeyW'); await p.waitForTimeout(21000)
    const log = await p.evaluate(() => __log), rows = []; for (let s = 0; s < 20; s++) { const l = log.filter(([t]) => t >= from + s * 1000 && t < from + s * 1000 + 1000); rows.push(`${String(s + 1).padStart(2)} s: ${String(l.length).padStart(2)} pictures, longest gap ${Math.max(0, ...l.map((x) => x[1])).toFixed(0)} ms, script ${(l.reduce((a, x) => a + x[2], 0) / Math.max(1, l.length)).toFixed(1)} ms a picture, at most ${Math.max(0, ...l.map((x) => x[2])).toFixed(0)}`) }
    console.log(`== ${n} ${quality}, ${which} engine, ready after ${ready} ms\n${rows.join('\n')}`); await p.screenshot({ path: `out/fluid-${n}-${quality}-${which}.jpg`, type: 'jpeg', quality: 85 }); await ctx.close()
  } catch (e) { console.log(x, which, String(e.stack ?? e).slice(0, 700)) }
  await closeBrowser()
}
process.exit(0)
