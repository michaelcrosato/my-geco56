// Contact sheets of effects: one row for each effect, one column for each moment.
//   node examples/fx-gallery/sheet.mjs out.png explosion,fire 0.05,0.15,0.3,0.6,1.2 [look=toon] [time=21] [how=hold|move] [near=0.8] [quality=low] [w=480] [h=320] [o='{"scale":2}']
//   node examples/fx-gallery/sheet.mjs out.png all
import { createRequire } from 'node:module'
import { buildGame, findGame } from '../../tools/build.mjs'
import { closeBrowser, openGame } from '../../tools/browser.mjs'
const sharp = createRequire(import.meta.url)('sharp')
const [out, names, times = '0.05,0.15,0.3,0.6,1.2', ...rest] = process.argv.slice(2), P = Object.fromEntries(rest.map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)] }))
if (!out || !names) { console.error('Say where to save and which effects: node examples/fx-gallery/sheet.mjs out.png explosion,fire'); process.exit(1) }
const W = +(P.w ?? 480), H = +(P.h ?? 320), at = times.split(',').map(Number)
const s = await openGame(await buildGame(findGame('fx-gallery')), { page: { width: W, height: H }, tool: { quality: P.quality ?? 'high', scene: 'studio', params: { time: +(P.time ?? 15), look: P.look, near: +(P.near ?? 1) } } })
s.page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 1200)) })
const list = names === 'all' ? await s.page.evaluate(() => __geco.g.fx.names()) : names.split(','), tiles = []
for (let r = 0; r < list.length; r++) {
  await s.page.evaluate(async ([n, o, how]) => { const g = __geco.g; g.fx.system.clear(); g.fx.system.decals.clear(); await __geco.run(0.4); globalThis.one = g.state.show(n, o, how) }, [list[r], JSON.parse(P.o ?? '{}'), P.how ?? '']); let t = 0
  for (let c = 0; c < at.length; c++) { await s.page.evaluate((n) => __geco.run(n), at[c] - t); t = at[c]; tiles.push({ input: await s.page.screenshot(), left: c * W, top: r * H }) }
  await s.page.evaluate(() => globalThis.one?.stop(0.01))
  tiles.push({ input: Buffer.from(`<svg width="${W}" height="26"><rect width="${list[r].length * 9 + 14}" height="24" fill="#000a"/><text x="7" y="17" font-family="monospace" font-size="15" fill="#fff">${list[r]}</text></svg>`), left: 0, top: r * H })
}
await sharp({ create: { width: W * at.length, height: H * list.length, channels: 3, background: '#000' } }).composite(tiles).png().toFile(out)
for (const p of await s.problems()) console.log(`${p.level}: ${p.text}`)
console.log(out); await closeBrowser()
