// How long a picture takes, for people who work on the engine: node tools/bench.mjs kart walk levels --against ../another-checkout
// Plays each example for some seconds, then measures script and card apart. --size 1280x720 --quality medium --gl (the WebGL2 way) --seconds 4
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const given = process.argv.slice(2), take = (name, or) => { const i = given.indexOf(name); return i < 0 ? or : given.splice(i, 2)[1] }, flag = (name) => { const i = given.indexOf(name); return i >= 0 && !!given.splice(i, 1) }
const ROOT = path.resolve(import.meta.dirname, '..'), other = take('--against'), [width, height] = take('--size', '1920x1080').split('x').map(Number), quality = take('--quality', 'high'), seconds = +take('--seconds', 4), webgl = flag('--gl'), names = given.length ? given : ['walk', 'biomes', 'kart', 'dungeon', 'levels', 'town', 'fx-gallery', 'creatures', 'battle', 'arena']
/** Runs in the page, of this engine or of one that still drew with three.js. */
const measure = async (pictures) => {
  const g = __geco.g, R = g.render, gl = R.gpu ? null : R.gl.getContext(), px = new Uint8Array(4), done = () => gl ? gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) : R.gpu.device.queue.onSubmittedWorkDone(), mid = (l) => l.sort((a, b) => a - b)[l.length >> 1]
  const step = async () => { const a = performance.now(); await g._tick(); const b = performance.now(); __geco.draw(1 / 60); return [b - a, performance.now() - b] }
  for (let i = 0; i < 60; i++) { await step(); if (i % 4 === 3) await done() }
  const rules = [], looks = []; for (let i = 0; i < pictures; i++) { const [a, b] = await step(); rules.push(a); looks.push(b); if (i % 2) await done() }
  await done(); const t = performance.now(), n = Math.ceil(pictures / 2); for (let i = 0; i < n; i++) __geco.draw(0); await done(); const whole = (performance.now() - t) / n, i = R.gpu ? R.info : null, I = R.gl?.info
  return { rules: mid(rules), looks: mid(looks), whole, calls: i?.calls ?? I.render.calls, tris: i?.triangles ?? I.render.triangles, shaders: i?.shaders ?? I.programs.length, mb: i?.mb, card: i?.ms, late: i?.late, w: R.canvas.width, h: R.canvas.height }
}
async function bench(root, name) {
  const { buildGame, findGame } = await import(pathToFileURL(path.join(root, 'tools/build.mjs')).href), { openGame, browser } = await import(pathToFileURL(path.join(root, 'tools/browser.mjs')).href)
  const s = await openGame(await buildGame(findGame(path.join(root, 'examples', name))), { page: { width, height }, tool: { scene: 'play', quality, webgl } }); try { if (s.state !== 'ready') throw new Error(s.state); await s.page.evaluate((n) => __geco.run(n), seconds); return { ...await s.page.evaluate(measure, (await browser()).gpu === 'software' ? 6 : 120), gpu: s.gpu } } finally { await s.close() }
}
const f = (x, n = 1) => x === undefined ? '-' : typeof x === 'number' ? x.toFixed(n) : String(x), row = (...l) => console.log(l.map((x, i) => i ? String(x).padStart([0, 8, 9, 9, 9, 8, 10, 9, 7][i]) : String(x).padEnd(24)).join(''))
row('ms for one picture', 'rules', 'script', 'whole', 'card', 'calls', 'triangles', 'shaders', 'MB')
for (const n of names) for (const root of other ? [path.resolve(other), ROOT] : [ROOT]) try { const r = await bench(root, n); row(`${n}${other ? root === ROOT ? ', this' : ', other' : ''}`, f(r.rules, 2), f(r.looks, 2), f(r.whole, 2), f(r.card, 2), r.calls, Math.round(r.tris / 1000) + 'k', r.shaders, f(r.mb)); if (r.late?.length) console.log(`  shaders first needed in play: ${r.late.join(', ')}`) } catch (e) { console.log(`${n}: ${String(e.message ?? e).split('\n')[0].slice(0, 300)}`) }
for (const root of other ? [path.resolve(other), ROOT] : [ROOT]) { const { browser, closeBrowser } = await import(pathToFileURL(path.join(root, 'tools/browser.mjs')).href); console.log(`${root === ROOT ? 'this' : 'other'}: ${(await browser()).gpu}, ${width} by ${height}, ${quality}`); await closeBrowser(true) }
