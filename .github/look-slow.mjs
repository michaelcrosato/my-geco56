// For a while only: what keeps the graphics card busy at the start of a game, pass by pass, measured by the card's own clock.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame } from '../tools/build.mjs'
const text = fs.readFileSync('tests/rooms.test.mjs', 'utf8'), { KINDS, level } = new Function(text.slice(text.indexOf('const MAP'), text.indexOf('\n', text.indexOf('const level = '))) + '\nreturn { KINDS, level }')()
fs.mkdirSync('out', { recursive: true }); const dir = '.cache/tests/slow-plant'; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/main.ts', `import { game } from 'geco'\ngame({ title: 'Plant', look: 'horror', play(g) {\n${level('plant', KINDS.plant)}\n} })\n`)
const spy = () => {
  if (!window.GPUAdapter) return; const ask = GPUAdapter.prototype.requestDevice; const E = GPUCommandEncoder.prototype, MOST = 4096
  GPUAdapter.prototype.requestDevice = async function (d = {}) { const f = new Set([...d.requiredFeatures ?? []]); if (this.features.has('timestamp-query')) f.add('timestamp-query'); const dev = await ask.call(this, { ...d, requiredFeatures: [...f] }); if (f.has('timestamp-query')) window.clock = { dev, set: dev.createQuerySet({ type: 'timestamp', count: MOST }), n: 0, names: [] }; return dev }
  for (const k of ['beginRenderPass', 'beginComputePass']) { const was = E[k]; E[k] = function (d = {}) { const c = window.clock; if (c && !d.timestampWrites && c.n + 2 <= MOST) { const i = c.n; c.n += 2; c.names[i / 2] = `${d.label || '?'}${d.colorAttachments?.[0]?.view?.size ?? ''}`; d = { ...d, timestampWrites: { querySet: c.set, beginningOfPassWriteIndex: i, endOfPassWriteIndex: i + 1 } } } return was.call(this, d) } }
  window.told = async () => { const c = window.clock; if (!c) return null; const { dev } = c, n = c.n, a = dev.createBuffer({ size: n * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), b = dev.createBuffer({ size: n * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = dev.createCommandEncoder(); for (let i = 0; i < n; i += 256) e.resolveQuerySet(c.set, i, Math.min(256, n - i), a, i * 8); e.copyBufferToBuffer(a, 0, b, 0, n * 8); dev.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); const t = new BigUint64Array(b.getMappedRange()); return { n, passes: c.names.map((name, i) => [name, Number(t[i * 2 + 1] - t[i * 2]) / 1e6, Number(t[i * 2] - t[0]) / 1e6]) } }
}
const b = await browser(), show = async (name, game, tool, wait) => {
  const built = await buildGame(game), ctx = await b.newContext({ viewport: { width: tool.small ? 320 : 1280, height: tool.small ? 180 : 720 } }), p = await ctx.newPage(); await p.addInitScript(spy); await p.addInitScript((t) => { window.__GECO_TOOL = t }, { mute: true, ...tool })
  const t0 = Date.now(); await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 240000, polling: 50 }); const ready = Date.now() - t0; if (wait) { await p.screenshot({ path: `out/${name.replace(/\W+/g, '-')}-at-once.png` }); await p.waitForTimeout(wait); await p.screenshot({ path: `out/${name.replace(/\W+/g, '-')}-later.png` }) } else await p.evaluate(async () => { await __geco.run(0.3); await __geco.run(0.5) })
  const r = await Promise.race([p.evaluate(() => window.told()), new Promise((r) => setTimeout(() => r('no answer for 90 s'), 90000))]); if (typeof r === 'string' || !r) { console.log(`== ${name}: ${r}`); await ctx.close(); return }
  const by = new Map(); let all = 0; for (const [k, ms] of r.passes) { if (!(ms >= 0 && ms < 1e5)) continue; all += ms; const x = by.get(k) ?? by.set(k, { ms: 0, n: 0, most: 0 }).get(k); x.ms += ms; x.n++; x.most = Math.max(x.most, ms) }
  console.log(`== ${name}: ready after ${ready} ms; ${r.passes.length} passes, ${all.toFixed(0)} ms on the card`); for (const [k, x] of [...by].sort((a, b) => b[1].ms - a[1].ms).slice(0, 22)) console.log(`   ${x.ms.toFixed(1).padStart(8)} ms in ${String(x.n).padStart(4)} of  ${k}  (the longest ${x.most.toFixed(1)})`); await ctx.close()
}
const plant = { dir: fs.realpathSync(dir), entry: fs.realpathSync(dir) + '/main.ts', name: 'plant' }
for (let i = 0; i < 3; i++) await show(`plant, low, as a test sees it, ${i + 1}`, plant, { quality: 'low', scene: 'play', hold: true, small: true })
for (const [n, q] of [['shapes', 'high'], ['shapes', 'high'], ['starter', 'high'], ['dungeon', 'high'], ['town', 'high']]) await show(`${n}, ${q}, as a player sees it`, findGame('examples/' + n), { quality: q }, 4000)
await closeBrowser(); process.exit(0)
