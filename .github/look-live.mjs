// Games as a player gets them in Chrome on this Mac: the title at once, after two seconds and after six; then in play. node look-live.mjs <example…>
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame } from '../tools/build.mjs'
fs.mkdirSync('out', { recursive: true }); const b = await browser()
for (const n of process.argv.slice(2)) {
  const built = await buildGame(findGame('examples/' + n)), ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(); await p.addInitScript(() => { window.__GECO_TOOL = { mute: true } }); const t0 = Date.now(), shot = (k) => p.screenshot({ path: `out/${n}-${k}.jpg`, type: 'jpeg', quality: 90 })
  await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 240000, polling: 50 }); const ready = Date.now() - t0; await shot('1-title-at-once'); await p.waitForTimeout(2000); await shot('2-title-after-2'); await p.waitForTimeout(4000); await shot('3-title-after-6')
  const about = () => p.evaluate(() => { const { info } = __geco.g.render; return { marks: performance.getEntriesByType('mark').map((m) => m.name.replace('geco ', '') + ' ' + (m.startTime / 1000).toFixed(1)).join(', '), late: info.late, waits: info.waits, reports: __geco.reports.map((r) => r.text.slice(0, 300)) } }); console.log(n, 'ready after', ready, 'ms', JSON.stringify(await about()))
  await p.click('.ui-home .ui-btn').catch(() => {}); await p.waitForTimeout(2500); await p.evaluate(() => { [...document.querySelectorAll('.ui-btn')].find((x) => /^\s*start\s*$/i.test(x.innerText))?.click() }); await p.waitForTimeout(9000); await shot('4-play'); console.log(n, 'in play', JSON.stringify(await about()).slice(0, 900)); await ctx.close()
}
await closeBrowser(); process.exit(0)
