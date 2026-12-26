// What a player sees while the window changes its size: every picture that Chrome shows, how bright it is, and those that fall out of line. node look-resize.mjs <example…>
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame } from '../tools/build.mjs'
fs.mkdirSync('out', { recursive: true }); const b = await browser()
for (const n of process.argv.slice(2)) for (const quality of ['low', 'high']) {
  const built = await buildGame(findGame('examples/' + n)), ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(), got = []; await p.addInitScript((quality) => { window.__GECO_TOOL = { mute: true, scene: 'play', quality } }, quality)
  await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 240000, polling: 50 }); await p.waitForTimeout(5000)
  const cdp = await ctx.newCDPSession(p); cdp.on('Page.screencastFrame', (f) => { got.push({ at: f.metadata.timestamp, data: Buffer.from(f.data, 'base64') }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) }); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 })
  await p.waitForTimeout(700); const marks = []; for (const [w, h] of [[640, 720], [1280, 720], [720, 400], [1280, 720]]) { marks.push([got.length, `${w}x${h}`]); await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(1200) }
  await cdp.send('Page.stopScreencast'); const line = []; for (const f of got) { const { data, info } = await sharp(f.data).resize(16, 9, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let m = 0; for (const x of data) m += x; line.push(m / data.length); f.size = info }
  const usual = [...line].sort((a, b) => a - b)[line.length >> 1]; line.forEach((v, i) => { if (Math.abs(v - usual) > 0.35 * usual) fs.writeFileSync(`out/${n}-${quality}-odd-${i}.jpg`, got[i].data) }); marks.forEach(([i, s], k) => { for (const j of [i, i + 1, i + 2, i + 4]) if (got[j]) fs.writeFileSync(`out/${n}-${quality}-${k}-${s}-${j}.jpg`, got[j].data) })
  console.log(n, quality, got.length, 'pictures; brightness', line.map((v) => v.toFixed(0)).join(' '), '| sizes change at', marks.map((m) => m.join(':')).join(' ')); console.log((await p.evaluate(() => __geco.reports.map((r) => r.text.slice(0, 300)))).join('\n')); await ctx.close()
}
await closeBrowser(); process.exit(0)
