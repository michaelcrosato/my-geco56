// dev helper: runs a game with scripted input and saves a film strip
import { buildGame, findGame } from '../tools/build.mjs'; import { openGame, closeBrowser } from '../tools/browser.mjs'; import sharp from 'sharp'; import fs from 'node:fs'
const [name, script, out='strip.jpg', cols='4', w='640'] = process.argv.slice(2)
const b = await buildGame(findGame(name)), s = await openGame(b, { tool: { scene: 'play' } }), shots = [], info = []
if (s.state !== 'ready') console.log(s.state)
for (const step of JSON.parse(script)) {
  await s.page.evaluate(async ([sec, set]) => { const g = __geco.g; if (set) { if (set.free) g.input.free(); else if (set.js) (0, eval)(set.js); else g.input.set(set) } await __geco.run(sec) }, step)
  shots.push(await s.page.screenshot()); info.push(await s.page.evaluate(() => { const e = __geco.g.player.entity; return e ? { t: +__geco.g.time.toFixed(2), pos: e.pos.toArray().map((v) => +v.toFixed(2)), v: e.pacing && +e.pacing.toFixed(2), gr: e.grounded } : { t: __geco.g.time } }))
}
const W = +w, H = Math.round(W * 720 / 1280), C = +cols, rows = Math.ceil(shots.length / C)
const comp = await Promise.all(shots.map(async (p, i) => ({ input: await sharp(p).resize(W, H).toBuffer(), left: (i % C) * W, top: Math.floor(i / C) * H })))
await sharp({ create: { width: W * C, height: H * rows, channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 82 }).toFile(out)
console.log(info.map((x) => JSON.stringify(x)).join('\n')); for (const p of await s.problems()) console.log(p.level, p.text); await closeBrowser()
