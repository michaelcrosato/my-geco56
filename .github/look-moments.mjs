// Moments of scenes on this machine's card, and what the effects in them cost. node look-moments.mjs <out folder>; the list stands in look-moments.json: [{ name, example, scene, params, quality, at: [seconds…], js, cost: { name: script } }]
import fs from 'node:fs'
import path from 'node:path'
import { closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame } from '../tools/build.mjs'
import { openPlay } from '../tools/session.mjs'
const out = process.argv[2] ?? 'out', list = JSON.parse(fs.readFileSync(new URL('look-moments.json', import.meta.url), 'utf8')); fs.mkdirSync(out, { recursive: true })
const measure = async (js) => {
  const g = __geco.g, R = g.render, P = R.pipeline, back = js ? (0, eval)(`(${js})`)(g, R, P) : undefined, done = () => R.gpu.device.queue.onSubmittedWorkDone(), l = []
  for (let k = 0; k < 7; k++) { const t = performance.now(); for (let i = 0; i < 16; i++) { g.clock.time += 1 / 60; __geco.draw(1 / 60) } await done(); l.push((performance.now() - t) / 16) }
  if (typeof back === 'function') back(); __geco.draw(1 / 60); await done(); return l.sort((a, b) => a - b)[3]
}
for (const x of list) try {
  const s = await openPlay(await buildGame(findGame('examples/' + x.example)), { device: x.device ?? 'desktop', page: x.size ? { width: x.size[0], height: x.size[1] } : { width: 1280, height: 720 }, tool: { quality: x.quality ?? 'high', scene: x.scene ?? 'play', params: x.params ?? {}, lenient: true } }); if (s.state !== 'ready') { console.log(x.name, 'did not start:', s.state); await s.close(); continue }
  let now = 0; if (x.js) await s.page.evaluate(x.js); for (const at of x.at) { const r = await s.pilot(`async (t, g) => { await t.wait(${at - now}) }`); if (r.error) console.log(x.name, r.error.message); now = at; await s.page.evaluate(() => { for (let i = 0; i < 3; i++) __geco.draw(0) }); fs.writeFileSync(path.join(out, `${x.name}-${at}.jpg`), await s.page.screenshot({ type: 'jpeg', quality: 92 })) }
  let was = await s.page.evaluate(measure, ''); was = await s.page.evaluate(measure, ''); const told = [`all ${was.toFixed(1)} ms`]; for (const [k, js] of Object.entries(x.cost ?? {})) { const less = await s.page.evaluate(measure, js), now = await s.page.evaluate(measure, ''); told.push(`${k} ${((was + now) / 2 - less).toFixed(1)} (${was.toFixed(1)}, ${less.toFixed(1)}, ${now.toFixed(1)})`); was = now }
  console.log(x.name.padEnd(22), told.join(', '), ' ', JSON.stringify(await s.page.evaluate(() => { const i = __geco.g.render.info; return { calls: i.calls, triangles: i.triangles, card: i.ms, late: i.late } })), (await s.problems()).map((p) => p.level + ': ' + p.text.slice(0, 240)).join(' ## ')); await s.close()
} catch (e) { console.log(x.name, String(e.stack ?? e).slice(0, 600)) }
await closeBrowser(true); process.exit(0)
