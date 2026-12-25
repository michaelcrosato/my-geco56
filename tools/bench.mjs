// How long a picture takes, for people who work on the engine: node tools/bench.mjs kart walk levels --against ../another-checkout
// Plays each example for some seconds, then measures script and card apart. --size 1280x720 --quality medium --gl (the WebGL2 way) --seconds 4
// --parts tells as well what each part of the picture costs: how much sooner it is there without it. --also file.mjs adds parts of your own: export default { 'its name': (render, quality) => { … return () => back } }
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const given = process.argv.slice(2), take = (name, or) => { const i = given.indexOf(name); return i < 0 ? or : given.splice(i, 2)[1] }, flag = (name) => { const i = given.indexOf(name); return i >= 0 && !!given.splice(i, 1) }
const ROOT = path.resolve(import.meta.dirname, '..'), other = take('--against'), [width, height] = take('--size', '1920x1080').split('x').map(Number), quality = take('--quality', 'high'), seconds = +take('--seconds', 4), webgl = flag('--gl'), parts = flag('--parts'), also = take('--also'), names = given.length ? given : ['walk', 'biomes', 'kart', 'dungeon', 'levels', 'town', 'fx-gallery', 'creatures', 'battle', 'arena']
/** Runs in the page, of this engine or of one that still drew with three.js. */
const measure = async (pictures) => {
  const g = __geco.g, R = g.render, gl = R.gpu ? null : R.gl.getContext(), px = new Uint8Array(4), done = () => gl ? gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) : R.gpu.device.queue.onSubmittedWorkDone(), mid = (l) => l.sort((a, b) => a - b)[l.length >> 1]
  const step = async () => { const a = performance.now(); await g._tick(); const b = performance.now(); __geco.draw(1 / 60); return [b - a, performance.now() - b] }
  for (let i = 0; i < 60; i++) { await step(); if (i % 4 === 3) await done() }
  const rules = [], looks = []; for (let i = 0; i < pictures; i++) { const [a, b] = await step(); rules.push(a); looks.push(b); if (i % 2) await done() }
  await done(); const t = performance.now(), n = Math.ceil(pictures / 2); for (let i = 0; i < n; i++) __geco.draw(0); await done(); const whole = (performance.now() - t) / n, i = R.gpu ? R.info : null, I = R.gpu ? null : R.gl.info
  return { rules: mid(rules), looks: mid(looks), whole, calls: i?.calls ?? I.render.calls, tris: i?.triangles ?? I.render.triangles, shaders: i?.shaders ?? I.programs.length, mb: i?.mb, card: i?.ms, late: i?.late, w: R.canvas.width, h: R.canvas.height }
}
/** What a picture costs without one of its parts, in the page. */
const PARTS = { 'half the width and height': (R) => { R.scale = 0.5; R.resize() }, 'four samples a pixel': (R, Q) => { Q.msaa = 0 }, 'soft shadows': (R, Q) => { Q.taps = 4 }, 'all sun shadows': (R, Q) => { Q.shadow = 0 }, 'shadow maps drawn anew': (R) => { R.pipeline.shadows = () => {} }, 'contact shadows and light from thing to thing': (R, Q) => { Q.ao = false }, 'light from thing to thing': (R, Q) => { Q.bounce = false }, 'rays and beams': (R, Q) => { Q.rays = false }, 'light in the air': (R) => { const A = R.pipeline.air; A.fill = (cam) => A.grids.get(cam).upto.card.view; return () => { delete A.fill } }, glow: (R, Q) => { Q.bloom = false }, 'smooth edges': (R, Q) => { Q.smooth = false }, lamps: (R, Q) => { Q.lights = 0 }, 'water, glass, effects': (R) => { R.pipeline.late.visible = false }, 'the whole scene': (R) => { for (const o of R.g.scene.children) o.visible = false } }
if (also) Object.assign(PARTS, (await import(pathToFileURL(path.resolve(also)).href)).default)
const without = async ([name, change, pictures]) => {
  const g = __geco.g, R = g.render, P = R.pipeline, was = P.quality, scale = R.scale, late = P.late.visible, seen = g.scene.children.map((o) => [o, o.visible]), done = () => R.gpu.device.queue.onSubmittedWorkDone()
  P.quality = { ...was }; const back = change && (0, eval)(`(${change})`)(R, P.quality), draw = (n) => { for (let i = 0; i < n; i++) __geco.draw(0) }; draw(4); await done(); const l = []; for (let k = 0; k < 5; k++) { const t = performance.now(); draw(pictures); await done(); l.push((performance.now() - t) / pictures) }
  P.quality = was; if (typeof back === 'function') back(); delete P.shadows; P.late.visible = late; for (const [o, v] of seen) o.visible = v; if (R.scale !== scale) { R.scale = scale; R.resize() } draw(2); await done(); return l.sort((a, b) => a - b)[2]
}
async function bench(root, name) {
  const { buildGame, findGame } = await import(pathToFileURL(path.join(root, 'tools/build.mjs')).href), { openGame, browser } = await import(pathToFileURL(path.join(root, 'tools/browser.mjs')).href)
  const s = await openGame(await buildGame(findGame(path.join(root, 'examples', name))), { page: { width, height }, tool: { scene: 'play', quality, webgl } }); try { if (s.state !== 'ready') throw new Error(s.state); await s.page.evaluate((n) => __geco.run(n), seconds); const soft = (await browser()).gpu === 'software', r = { ...await s.page.evaluate(measure, soft ? 6 : 120), gpu: s.gpu }
    if (parts && root === ROOT) { const n = soft ? 2 : 24, all = r.all = await s.page.evaluate(without, ['', '', n]); r.parts = {}; for (const [k, f] of Object.entries(PARTS)) r.parts[k] = all - await s.page.evaluate(without, [k, String(f), n]) } return r } finally { await s.close() }
}
const f = (x, n = 1) => x === undefined ? '-' : typeof x === 'number' ? x.toFixed(n) : String(x), row = (...l) => console.log(l.map((x, i) => i ? String(x).padStart([0, 8, 9, 9, 9, 8, 10, 9, 7][i]) : String(x).padEnd(24)).join(''))
row('ms for one picture', 'rules', 'script', 'whole', 'card', 'calls', 'triangles', 'shaders', 'MB')
for (const n of names) for (const root of other ? [path.resolve(other), ROOT] : [ROOT]) try { const r = await bench(root, n); row(`${n}${other ? root === ROOT ? ', this' : ', other' : ''}`, f(r.rules, 2), f(r.looks, 2), f(r.whole, 2), f(r.card, 2), r.calls, Math.round(r.tris / 1000) + 'k', r.shaders, f(r.mb)); if (r.parts) console.log(`  of ${f(r.all, 2)} ms, ${Object.entries(r.parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${f(v, 2)}`).join(', ')}`); if (r.late?.length) console.log(`  shaders first needed in play: ${r.late.join(', ')}`) } catch (e) { console.log(`${n}: ${String(e.message ?? e).split('\n')[0].slice(0, 300)}`) }
for (const root of other ? [path.resolve(other), ROOT] : [ROOT]) { const { browser, closeBrowser } = await import(pathToFileURL(path.join(root, 'tools/browser.mjs')).href); console.log(`${root === ROOT ? 'this' : 'other'}: ${(await browser()).gpu}, ${width} by ${height}, ${quality}`); await closeBrowser(true) }
