// For a while only: what keeps the graphics card busy at the start of a game, pass by pass, measured by the card's own clock.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame } from '../tools/build.mjs'
const text = fs.readFileSync('tests/rooms.test.mjs', 'utf8'), { KINDS, level } = new Function(text.slice(text.indexOf('const MAP'), text.indexOf('\n', text.indexOf('const level = '))) + '\nreturn { KINDS, level }')()
fs.mkdirSync('out', { recursive: true }); const dir = '.cache/tests/slow-plant'; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/main.ts', `import { game } from 'geco'\ngame({ title: 'Plant', look: 'horror', play(g) {\n${level('plant', KINDS.plant)}\n} })\n`)
// The card of these machines has no clock that a page may read. So every hand-over is timed from the end of the one before to its own.
const spy = () => {
  if (!window.GPUQueue) return; const E = GPUCommandEncoder.prototype, names = new WeakMap(), of = (o) => { let l = names.get(o); if (!l) names.set(o, l = []); return l }, jobs = window.jobs = []; let last = 0
  for (const k of ['beginRenderPass', 'beginComputePass']) { const was = E[k]; E[k] = function (d) { of(this).push(d?.label || '?'); return was.call(this, d) } }
  const end = E.finish; E.finish = function (d) { const b = end.call(this, d); names.set(b, of(this)); return b }
  const give = GPUQueue.prototype.submit; GPUQueue.prototype.submit = function (l) { const x = { at: performance.now(), what: l.flatMap((b) => of(b)) }; jobs.push(x); give.call(this, l); this.onSubmittedWorkDone().then(() => { const t = performance.now(); x.ms = t - Math.max(last, x.at); last = t; x.done = t }, () => {}) }
  // When the card is taken away: what was handed over and never finished. The first of those is what took too long.
  const get = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...a) { const d = await get.apply(this, a); d.lost.then((i) => { const t = performance.now(), open = jobs.filter((x) => !x.done); (window.losses ??= []).push(`${i.message.slice(0, 120)} at ${Math.round(t)} ms; ${jobs.length} handed over, ${open.length} not done: ${open.slice(0, 4).map((x) => `[${x.what.length} passes: ${[...new Set(x.what)].slice(0, 9).join(' + ')}, ${Math.round(t - x.at)} ms ago]`).join(' ')}`) }); return d }
  window.told = async () => { await new Promise((r) => setTimeout(r, 1500)); return { passes: jobs.filter((x) => x.ms !== undefined).map((x) => { const n = new Map(); for (const k of x.what) n.set(k, (n.get(k) ?? 0) + 1); return [[...n].map(([k, c]) => c > 1 ? `${k} ×${c}` : k).slice(0, 7).join(' + ') || 'copies', x.ms, x.at] }) } }
}
const b = await browser(), show = async (name, game, tool, wait) => {
  const built = await buildGame(game), ctx = await b.newContext({ viewport: { width: tool.small ? 320 : 1280, height: tool.small ? 180 : 720 } }), p = await ctx.newPage(); await p.addInitScript(spy); await p.addInitScript((t) => { window.__GECO_TOOL = t }, { mute: true, ...tool })
  const t0 = Date.now(); await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 240000, polling: 50 }); const ready = Date.now() - t0; if (wait) { await p.screenshot({ path: `out/${name.replace(/\W+/g, '-')}-at-once.png` }); await p.waitForTimeout(wait); await p.screenshot({ path: `out/${name.replace(/\W+/g, '-')}-later.png` }) } else await p.evaluate(async () => { await __geco.run(0.3); await __geco.run(0.5) })
  const r = await Promise.race([p.evaluate(() => window.told()), new Promise((r) => setTimeout(() => r('no answer for 90 s'), 90000))]); if (typeof r === 'string' || !r) { console.log(`== ${name}: ${r}`); await ctx.close(); return }
  const by = new Map(); let all = 0; for (const [k, ms] of r.passes) { if (!(ms >= 0 && ms < 1e5)) continue; all += ms; const x = by.get(k) ?? by.set(k, { ms: 0, n: 0, most: 0 }).get(k); x.ms += ms; x.n++; x.most = Math.max(x.most, ms) }
  console.log(`== ${name}: ready after ${ready} ms; ${r.passes.length} passes, ${all.toFixed(0)} ms from the first to the last hand-over that waited`); for (const [k, x] of [...by].sort((a, b) => b[1].ms - a[1].ms).slice(0, 22)) console.log(`   ${x.ms.toFixed(1).padStart(8)} ms in ${String(x.n).padStart(4)} of  ${k}  (the longest ${x.most.toFixed(1)})`); await ctx.close()
}
const plant = { dir: fs.realpathSync(dir), entry: fs.realpathSync(dir) + '/main.ts', name: 'plant' }
for (let i = 0; i < 3; i++) await show(`plant, low, as a test sees it, ${i + 1}`, plant, { quality: 'low', scene: 'play', hold: true, small: true })
for (const [n, q] of [['shapes', 'high'], ['shapes', 'high'], ['starter', 'high'], ['dungeon', 'high'], ['town', 'high']]) await show(`${n}, ${q}, as a player sees it`, findGame('examples/' + n), { quality: q }, 4000)
// Three pages side by side, as the tests run: this is where the card is taken away.
for (let i = 0; i < 6; i++) { const built = await buildGame(plant), l = await Promise.all([0, 1, 2].map(async (k) => {
  const ctx = await b.newContext({ viewport: { width: 320, height: 180 } }), p = await ctx.newPage(); await p.addInitScript(spy); await p.addInitScript(() => { window.__GECO_TOOL = { mute: true, quality: 'low', scene: 'play', hold: true } })
  try { await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 100000, polling: 50 }); await p.evaluate(async () => { await __geco.run(0.5) }) } catch (e) { /* what was lost says why */ }
  const r = await Promise.race([p.evaluate(() => { const l = jobs.filter((x) => x.ms > 250).sort((a, b) => b.ms - a.ms).slice(0, 4); return { losses: window.losses ?? [], long: l.map((x) => `${Math.round(x.ms)} ms: ${x.what.length} passes, ${[...new Set(x.what)].slice(0, 9).join(' + ') || 'copies'}`) } }), new Promise((r) => setTimeout(() => r({ losses: ['no answer'], long: [] }), 20000))]).catch((e) => ({ losses: [String(e).slice(0, 200)], long: [] })); await ctx.close(); return r
})); console.log(`== three at once, ${i + 1}`); for (const r of l) { for (const x of r.losses) console.log(`   LOST ${x}`); for (const x of r.long) console.log(`   long ${x}`) } }
await closeBrowser(); process.exit(0)
