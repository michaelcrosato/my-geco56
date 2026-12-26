// How the first eight seconds of play go where shaders are translated in the way of the picture. node pace.mjs <root of the repository> [slow ms]
import path from 'node:path'; import { pathToFileURL } from 'node:url'
const WT = path.resolve(process.argv[2] ?? '.'), at = (f) => import(pathToFileURL(path.join(WT, f)).href); process.env.GECO_ROOM = 'off'
const { openGame, closeBrowser } = await at('tools/browser.mjs'), { buildGame, findGame } = await at('tools/build.mjs')
const s = await openGame(await buildGame(findGame('examples/shapes')), { sees: false, blind: true, live: true, tool: { quality: 'high', mute: true, slow: +(process.argv[3] ?? 150), blocks: true, scene: 'play' } })
const r = await s.page.evaluate(async () => {
  const { gpu } = __geco.g.render, t0 = performance.now(); for (let i = 0; i < 400 && gpu.pending().length; i++) await new Promise((f) => setTimeout(f, 50)); const waited = performance.now() - t0
  const from = performance.now(), had = __blind.asked.length, log = []; let last = from, still = 0, n = 0, seen = had, over = 0; await new Promise((done) => { const f = () => { const t = performance.now(), gap = t - last; last = t; n++; if (gap > 90) { still += gap; over++ } if (__blind.asked.length > seen || gap > 90) { log.push([Math.round(t - from), Math.round(gap), __blind.asked.slice(seen).map((x) => typeof x === 'string' ? x : x?.label ?? x?.name ?? JSON.stringify(x)).join(', '), gpu.line.length, gpu.busy, gpu.hands, Math.round(gpu.usual)]); seen = __blind.asked.length } if (t - from < 8000) requestAnimationFrame(f); else done() }; requestAnimationFrame(f) })
  return { waited, still: still / 8000, over, pictures: n, came: __blind.asked.length - had, log }
}); const { log, ...sum } = r; console.log(JSON.stringify(sum)); for (const l of log) console.log(l.join(' | ')); console.log((await s.problems()).filter((p) => p.level === 'error').map((p) => p.text.slice(0, 300)).join('\n')); await s.close(); await closeBrowser(true); process.exit(0)
