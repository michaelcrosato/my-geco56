// The picture on geco56's page at 52in1.com/lab: five worlds under glass and a gecko, drawn by the engine.
//   node pipeline/page/render.mjs <out folder> [wide,card,near]     prints where the five boxes are, in percent of the wide picture
import fs from 'node:fs'
import path from 'node:path'
import { buildGame } from '../../tools/build.mjs'
import { closeBrowser } from '../../tools/browser.mjs'
import { openPlay } from '../../tools/session.mjs'
const [out = '.cache/page', only] = process.argv.slice(2), dir = path.join(import.meta.dirname, 'terrarium'), built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'terrarium' })
const VIEWS = { wide: [2560, 1040], card: [1280, 960, [[1.1, 2.75, 9.4], [0.95, 1.95, 0], 25]], near: [1280, 960, [[2.0, 3.35, 5.6], [1.55, 2.62, 0.4], 27]] }
fs.mkdirSync(out, { recursive: true })
await Promise.all(Object.entries(VIEWS).filter(([name]) => !only || only.split(',').includes(name)).map(async ([name, [width, height, look]]) => {
  const s = await openPlay(built, { page: { width, height }, sees: true, tool: { scene: 'play', params: {}, quality: 'ultra' } })
  await s.page.evaluate(async (look) => { await __geco.run(1.6); if (look) __geco.g.camera.look(...look); await __geco.run(0.4) }, look); await s.page.screenshot({ path: path.join(out, `${name}.png`) })
  if (name === 'wide') console.log(JSON.stringify(await s.page.evaluate(() => __geco.g.state.spots()))); await s.close?.()
}))
await closeBrowser(); process.exit(0)
