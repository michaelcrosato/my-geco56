// The sea that the graphics card makes: its waves are what they should be, carry nothing astray, leave foam, close without a gap, never repeat, and go on to the horizon.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { openGame } from '../tools/browser.mjs'
import { play } from './harness.mjs'

const FINE = { sees: true, page: { width: 240, height: 136 }, tool: { quality: 'high' } }, SEA = (o = '') => `g.sky({ time: 'noon', weather: 'clear' }); g.state.sea = g.water({ level: 0, kind: 'ocean', ${o} }); g.render.pipeline.post.grain = 0;`
/** Reads the squares of waves as numbers. In the page: squares() gives { n, size: metres of each, layer: (which) => (x, y, channel) => number }. */
const HELP = () => {
  window.squares = async () => { const g = __geco.g, G = g.render.gpu, u = g.water.all[0].material.uniforms, sheet = u.tSwell.value, half = (u) => { const e = u >> 10 & 31, f = u & 1023; return (u >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : f * 2 ** -24) }, n = sheet.w, all = []; for (let i = 0; i < sheet.tex.depthOrArrayLayers; i++) { const b = await G.pictures.read(sheet.tex, 0, 0, n, n, i); all.push(Float32Array.from(new Uint16Array(b.buffer), half)) } return { n, size: u.uSquares.value.map((v) => 1 / v.x), steep: u.uSquares.value.map((v) => v.y), at: (i) => (x, y, c) => all[i][((y & n - 1) * n + (x & n - 1)) * 4 + c], many: all.length - 2 } }
  window.shot = async () => { const { w, h, data } = await __geco.g.render.pixels(); return { w, h, lum: (x, y) => { const i = (y * w + x) * 4; return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 }, rgb: (x, y) => [...data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)] } }
}

test('the waves of the card: their slopes are those of their heights, as steep as this wind makes them, they run with it, and go on without a seam', async () => {
  const s = await play(`${SEA('waves: 0.5')} g.camera.look([0, 3, 0], [0, 0, 20])`, FINE); await s.eval(HELP); await s.run(2)
  const r = await s.eval(async (g) => {
    __geco.draw(1 / 60); const a = await squares(), n = a.n; await __geco.run(0.15); __geco.draw(1 / 60); const b = await squares(), wind = g.water.all[0].material.uniforms.uWave.value[0], out = []
    for (let i = 0; i < a.many; i++) {
      const S = a.at(i), H = a.at(a.many), K = b.at(b.many), dx = a.size[i] / n; let ff = 0, ss = 0, fs = 0, steep = 0, foam = 0, seam = 0, inner = 0, hh = 0
      for (let y = 0; y < n; y += 2) for (let x = 0; x < n; x += 2) { const f = (H(x + 1, y, i) - H(x - 1, y, i)) / 2 / dx, q = S(x, y, 0); ff += f * f; ss += q * q; fs += f * q; steep += S(x, y, 2); foam += S(x, y, 3); hh += H(x, y, i) ** 2 } for (let y = 0; y < n; y++) { seam += Math.abs(H(0, y, i) - H(n - 1, y, i)); inner += Math.abs(H(99, y, i) - H(98, y, i)) }
      let best = -1, way; const speed = Math.sqrt(9.81 * a.size[i] / (i === a.many - 1 ? 5 : 8) / 6.28) * 0.15 / dx; for (let k = 0; k < 16; k++) { const t = k / 16 * 6.283, u = Math.round(Math.cos(t) * speed), v = Math.round(Math.sin(t) * speed); let c = 0; for (let y = 0; y < n; y += 5) for (let x = 0; x < n; x += 5) c += H(x, y, i) * K(x + u, y + v, i); if (c > best) { best = c; way = [Math.cos(t), Math.sin(t)] } }
      const m = (n / 2) ** 2; out.push({ like: fs / Math.sqrt(ff * ss), steep: steep / m, wanted: a.steep[i], foam: foam / m, seam: seam / inner, high: Math.sqrt(hh / m), along: (way[0] * wind.x + way[1] * wind.y) / Math.hypot(wind.x, wind.y) })
    } return { n, many: a.many, out }
  })
  assert.ok(r.n === 256 || r.n === 128 /* where the processor draws */, `${r.n} points`); assert.equal(r.many, 3); r.out.forEach((o, i) => { const say = `square ${i}: ${JSON.stringify(o)}`; assert.ok(o.like > (i ? 0.95 : 0.8), say); assert.ok(o.steep > o.wanted * 0.45 && o.steep < o.wanted * 1.5, say); assert.ok(o.seam > 0.5 && o.seam < 2, say); assert.ok(o.along > 0.5, say); assert.ok(o.foam < 0.12, say) }); assert.ok(r.out[2].foam > 0.0005 && r.out[2].high > 0.05 && r.out[0].high < 0.02, JSON.stringify(r.out)); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})

test('whichever way the wind blows, there is a number at every point of every square', async () => {
  const s = await play(`${SEA('waves: 0.5')} g.camera.look([0, 3, 0], [0, 0, 20])`, FINE); await s.eval(HELP); await s.run(0.5)
  const r = await s.eval(async (g) => { // along the rows, along the columns and across them: there a wave runs straight against it, and roundings show
    const out = []; for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -2.4, 0.4636]) { g.sky.set({ windYaw: yaw }); await __geco.run(0.2); for (let i = 0; i < 40; i++) await __geco.run(0.05); __geco.draw(1 / 60); const a = await squares(); let bad = 0, most = 0; for (let i = 0; i < a.many + 1; i++) { const S = a.at(i); for (let y = 0; y < a.n; y += 3) for (let x = 0; x < a.n; x++) for (let c = 0; c < 4; c++) { const v = Math.abs(S(x, y, c)); if (!(v < 60000)) bad++; else most = Math.max(most, v) } } out.push([yaw.toFixed(2), bad, most > 0.01]) } return out
  }); assert.deepEqual(r.filter(([, bad, waves]) => bad || !waves), [], JSON.stringify(r)); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('a picture that is drawn alone has as much foam as one after many; a lost card gets its waves back', async () => {
  const s = await play(`${SEA('waves: 1')} g.camera.look([0, 3, 0], [0, 0, 20])`, FINE); await s.eval(HELP); await s.run(5)
  const foam = () => s.eval(async () => { const a = await squares(), S = a.at(a.many - 1); let sum = 0; for (let y = 0; y < a.n; y++) for (let x = 0; x < a.n; x++) sum += S(x, y, 3); return sum / a.n ** 2 }), alone = await (s.eval(() => { __geco.draw(1 / 60) }), foam())
  await s.eval(async (g) => { for (let i = 0; i < 40; i++) { await __geco.run(0.1); __geco.draw(1 / 60); if (i % 8 === 7) await g.render.gpu.device.queue.onSubmittedWorkDone() } }); const many = await foam(); assert.ok(alone > many * 0.4 && alone < many * 2.5 && many > 0.001, `alone ${alone}, after four seconds ${many}`)
  await s.eval(async (g) => { await g.render.lose(); await g.assets.settled(); await __geco.run(0.5); __geco.draw(1 / 60) }); const back = await foam(); assert.ok(back > many * 0.3 && back < many * 3, `after the card was lost ${back}`); await s.close()
})

test('things float on the water that is drawn: what ends a hand above it shows, what ends a hand below does not', async () => {
  const s = await play(`${SEA('waves: 0.6, clear: 0.02')} g.state.posts = Array.from({ length: 9 }, (_, i) => g.box({ pos: [(i % 3 - 1) * 3.4, -9, 5 + Math.floor(i / 3) * 4], size: [0.26, 3, 0.26], mat: '#ff2010', body: 'none' })); g.camera.look([0, 5, -1], [0, 0, 8], 60)`, { ...FINE, page: { width: 480, height: 270 } }); await s.eval(HELP)
  const seen = (up) => s.eval(async (g, up) => { for (const p of g.state.posts) p.pos.y = g.water.height(p.pos.x, p.pos.z) + up - 1.5; __geco.draw(0); __geco.draw(0); const { w, h, rgb } = await shot(); return g.state.posts.map((p) => { const q = g.render.toScreen(p.pos.clone().setY(p.pos.y + 1.5 - 0.02)), x = Math.round(q.x / g.render.width * w), y = Math.round(q.y / g.render.height * h); let red = -255; for (let b = -3; b <= 3; b++) for (let a = -2; a <= 2; a++) { const c = rgb(x + a, y + b); red = Math.max(red, c[0] - c[2]) } return red }) }, up)
  for (const t of [1, 1.7]) { await s.run(t); const over = await seen(0.13), under = await seen(-0.13); assert.ok(over.every((r) => r > 40), `a hand above: ${over}`); assert.ok(under.every((r) => r < 25), `a hand below: ${under}`) } await s.close()
})

test('a hull that leans in under the water has a thin rim of foam, not a white belly, and nothing is white where the sea ends', async () => {
  const s = await play(`${SEA('waves: 0.2, clear: 8')} const hull = g.model((m) => { m.paint('#b01808'); m.lathe([[0.02, -0.5], [0.5, -0.4], [0.8, 0.1], [0.86, 0.35], [0.76, 0.35], [0.6, 0], [0, -0.1]], 20).scale(1, 1, 2.4) }).put({ pos: [0, 0, 6], rot: Math.PI / 2, body: 'none' }); g.frame(() => { hull.pos.y = g.water.height(0, 6) }); g.camera.look([0, 1.6, 0], [0, 0, 6], 50)`, { ...FINE, page: { width: 480, height: 270 } }); await s.eval(HELP); await s.run(0.4)
  const r = await s.eval(async (g) => { __geco.draw(0); __geco.draw(0); const { w, h, rgb } = await shot(), at = (x, y, z) => { const q = g.render.toScreen({ x, y, z, isVector3: true }); return [Math.round(q.x / g.render.width * w), Math.round(q.y / g.render.height * h)] }, white = (x, y) => Math.min(...rgb(x, y)) > 135, [l, top] = at(1.8, 0.3, 5.3), [e, low] = at(-1.8, -0.9, 5.6) /* +x is on the left */; let n = 0, all = 0, rows = 0; for (let y = top; y < low; y++) { let k = 0; for (let x = l; x < e; x++) { all++; if (white(x, y)) { n++; k++ } } if (k > (e - l) * 0.3) rows++ } const [, sky] = at(0, 1.6, 900); let far = 0; for (let y = sky + 3; y < sky + 14; y++) for (let x = 0; x < w; x++) if (white(x, y) && Math.abs(rgb(x, y)[2] - rgb(x, y)[0]) < 25) far++; return { n, all, rows, far: far / w / 11 } })
  assert.ok(r.n > 25 && r.n < r.all * 0.07 && r.rows <= 6, `round the hull ${JSON.stringify(r)}`); assert.ok(r.far < 0.02, `${r.far} of the sea before the horizon is white`); await s.close()
})

test('the net of the sea has no gap, from any height and wherever the eye stands', async () => {
  const s = await play(`${SEA('waves: 0.8, clear: 0.02, foam: 0')} void 0; g.plane({ size: 3000, pos: [0, -30, 0], mat: { color: '#ff00ff', glow: '#ff00ff', power: 3 }, body: 'none' })`.replace(', foam: 0', ''), { ...FINE, page: { width: 320, height: 320 } }); await s.eval(HELP)
  for (const [x, y, z] of [[0, 3, 0], [13.7, 6, -9.3], [-101.2, 11, 55.5], [40.1, 47, 7.9], [0.3, 333, 0.2]]) { const n = await s.eval(async (g, [x, y, z]) => { g.camera.look([x, y, z], [x, 0, z + y * 0.4], 90); await __geco.run(0.05); __geco.draw(0); const { w, h, rgb } = await shot(); let n = 0; for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const c = rgb(a, b); if (c[0] > c[1] + 40 && c[2] > c[1] + 40) n++ } return n }, [x, y, z]); assert.equal(n, 0, `${n} pixels show what lies under the sea from ${[x, y, z]}`) } await s.close()
})

test('ink lines run round a boat, not round waves, and none lies along the horizon', async () => {
  const s = await play(`${SEA('waves: 0.8')} g.state.box = g.box({ pos: [0, 0, 9], size: [2, 2, 2], mat: '#e8e0d0', body: 'none' }); g.camera.look([0, 2, 0], [0, 0.6, 12], 60)`, { ...FINE, page: { width: 480, height: 270 } }); await s.run(0.5)
  const inked = (y) => s.eval(async (g, y) => { g.state.box.pos.y = y; await __geco.run(0.05); const P = g.render.pipeline.post, shot = async (ink) => { P.ink = ink; __geco.draw(0); return (await g.render.pixels()).data }, a = await shot(0), b = await shot(2); let n = 0; for (let i = 0; i < a.length; i += 4) if (b[i] + b[i + 1] + b[i + 2] < (a[i] + a[i + 1] + a[i + 2]) * 0.8) n++; return n }, y)
  const waves = await inked(-60), boat = await inked(0.4); assert.ok(waves < 160 /* a line along the horizon would be 480 */ && boat > waves + 200, `${waves} pixels of ink on waves alone, ${boat} with a boat among them`); await s.close()
})

test('breakers need a shore: in a storm the open sea beyond the land and a level sea floor carry white caps only', async () => {
  const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.world({ biome: 'beach', size: 80, waves: 1.5, height: () => -5 }); g.render.pipeline.post.grain = 0; g.camera.look([40, 50, 0], [40, 0, 0.01], 60)`, { ...FINE, page: { width: 240, height: 160 } })
  const white = await s.eval(async (g) => { const out = []; for (let i = 0; i < 4; i++) { await __geco.run(2); __geco.draw(0); const { data } = await g.render.pixels(); let n = 0; for (let k = 0; k < data.length; k += 4) if (Math.min(data[k], data[k + 1], data[k + 2]) > 205) n++; out.push(n / data.length * 4) } return out })
  assert.ok(white.every((k) => k < 0.05), `white is ${white.map((k) => (k * 100).toFixed(1) + '%')} of the sea`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('from the air the sea never repeats, and goes on to the horizon', async () => {
  const s = await play(`${SEA('waves: 0.5')} void 0`, { ...FINE, page: { width: 360, height: 360 } }); await s.eval(HELP)
  const far = await s.eval(async (g) => { g.camera.look([0, 400, 0], [0, 0, 900], 60); await __geco.run(1); __geco.draw(0); const { w, h, lum } = await shot(), rows = [], sides = []; for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { a += lum(x, y); if (x < w / 4 || x >= w * 3 / 4) b += lum(x, y) } rows.push(a / w); sides.push(b / w * 2) } return { rows, sides, horizon: h * (0.5 - Math.tan(Math.atan2(400, 900)) / 2 / Math.tan(Math.PI / 6)) } })
  const at = Math.round(far.horizon); assert.ok(at > 20 && at < 80, `horizon at ${at}`); for (let y = at + 2; y < 356; y++) { assert.ok(Math.abs(far.rows[y] - far.rows[y + 1]) < 7, `a line at row ${y}: ${far.rows.slice(y - 2, y + 3).map(Math.round)}`); assert.ok(Math.abs(far.rows[y] - far.sides[y]) < 6, `the rim of the sea is round at row ${y}: ${far.rows[y].toFixed(1)} and ${far.sides[y].toFixed(1)}`) } assert.ok(far.rows[at + 40] < far.rows[at] - 8, 'the sea is darker than the haze it ends in')
  const like = await s.eval(async (g) => { g.camera.look([0, 330, 0], [0, 0, 1], 40); await __geco.run(0.1); __geco.draw(0); const { w, h, lum } = await shot(), per = w / (2 * 330 * Math.tan(Math.PI / 9)), B = 8, f = new Float32Array(w * h), out = {}; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0, n = 0; for (let b = -B; b <= B; b += 4) for (let a = -B; a <= B; a += 4) if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) { m += lum(x + a, y + b); n++ } f[y * w + x] = lum(x, y) - m / n }
    for (const metres of [0, 23, 97]) for (const [dx, dy] of [[1, 0], [0, 1]]) { const u = Math.round(metres * per * dx), v = Math.round(metres * per * dy); let best = -1; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { let c = 0, a = 0, b = 0; for (let y = 2; y < h - v - 2; y++) for (let x = 2; x < w - u - 2; x++) { const p = f[y * w + x], q = f[(y + v + j) * w + x + u + i]; c += p * q; a += p * p; b += q * q } best = Math.max(best, c / Math.sqrt(a * b)) } out[`${metres} ${dx ? 'x' : 'z'}`] = best } return out })
  assert.ok(like['0 x'] > 0.99); for (const k of ['23 x', '23 z', '97 x', '97 z']) assert.ok(like[k] < 0.35, `shifted by ${k} it looks the same: ${JSON.stringify(like)}`); await s.close()
})

test('three squares of waves, two on a phone, none on what is weak; a lake costs nothing while nobody sees it', async () => {
  const many = async (tool) => { const s = await play(`g.water({ level: 0, kind: 'ocean' }); g.camera.look([0, 3, 0], [0, 0, 20])`, { tool, ...(tool.webgl ? { sees: true, page: { width: 160, height: 90 } } : { blind: true }) }); await s.run(0.1); const n = await s.eval((g) => g.water.all[0].material.flags.SWELL); assert.deepEqual(await s.errors(), []); await s.close(); return n }
  assert.deepEqual([await many({ quality: 'high' }), await many({ quality: 'medium' }), await many({ quality: 'low' }), await many({ quality: 'high', webgl: true })], [3, 2, 0, 0])
  const s = await play(`g.world({ biome: 'meadow', landmarks: false }); const P = g.render.pipeline, work = P.work.bind(P); g.state.did = []; P.work = (x: any, ...a: any[]) => { g.state.did.push(x.o.name); return (work as any)(x, ...a) }`, { blind: true, tool: { quality: 'high' } })
  const did = (away) => s.eval(async (g, away) => { const l = g.land.land.lakes[0], y = g.land.level + 6, d = away ? 1 : -1; g.camera.look([l.x + d * (l.r * 1.5 + 20), y, l.z], [l.x + (away ? 190 : 0), y - 2, l.z]); await __geco.run(0.2); __geco.draw(1 / 60); g.state.did.length = 0; await __geco.run(0.1); __geco.draw(1 / 60); return g.state.did.filter((n) => /^waves/.test(n)).length }, away)
  assert.ok(await did(false) > 3); assert.equal(await did(true), 0); await s.close()
})

test('the waves of a sea grow and fall in play, for all that floats', async () => {
  const s = await play(`const sea = g.state.sea = g.water({ level: 0, kind: 'ocean', waves: 1.5 }); sea.waves = 0.3; g.tween(sea, { waves: 1.5 }, 1); g.camera.look([0, 3, 0], [0, 0, 20])`), high = () => s.eval((g) => { let a = 0; for (let x = -90; x < 90; x += 3) for (let z = -90; z < 90; z += 3) a = Math.max(a, Math.abs(g.water.height(x, z))); return a })
  const low = await high(); await s.run(1.2); const top = await high(); assert.ok(low > 0.18 && low < 0.31, `${low} m`); assert.ok(top > 1 && top < 1.51, `${top} m`); assert.equal(await s.eval((g) => g.state.sea.material.uniforms.uSea.value.y), 1.5); assert.deepEqual(await s.errors(true), [])
  await s.eval((g) => { g.state.sea.waves = 4 }); assert.match((await s.errors(true)).join(), /far higher than the 1\.5 m[\s\S]*Fix: Make it with the highest waves/); assert.match(await s.eval((g) => { try { g.state.sea.waves = -1 } catch (e) { return e.message } }), /set to -1[\s\S]*Fix: Give their height in metres/); await s.close()
  const w = await play(`g.world({ biome: 'beach', size: 100, waves: 1.2, landmarks: false, trees: 0 })`); assert.equal(await w.eval((g) => g.land.sea.waves), 1.2); await w.close()
})

test('on a card that has never seen a shader the waves are there in the first picture, nothing is forced through, and the sea stays in the picture while a weak device gives up its finer waves', async () => {
  const s = await openGame(await buildGame(findGame(path.join(ROOT, 'examples', 'sea'))), { sees: false, blind: true, live: true, tool: { quality: 'high', mute: true, slow: 200 } })
  const r = await s.page.evaluate(() => { const { first, asked: all } = window.__blind, open = performance.getEntriesByType('mark').find((x) => x.name === 'geco first shaders').startTime, own = all.filter((x) => /^(waves|caustics)/.test(x.name)); return { waits: first.waits, own: own.length, late: own.filter((x) => x.done > open + 1).map((x) => x.name), forced: all.filter((x) => x.forced && !/^halve/.test(x.name)).map((x) => x.name) } })
  assert.deepEqual(r, { waits: 0, own: 8, late: [], forced: [] })
  for (const lean of [1, 2, 0]) assert.deepEqual(await s.page.evaluate(async (lean) => { const { drawn, asked } = window.__blind, next = () => new Promise(requestAnimationFrame), began = performance.now(), { render } = window.__geco.g, busy = () => asked.some((x) => x.done > performance.now() - 300); let gone = 0, all = 0; render.lean = lean; render.afford(); while (performance.now() < began + 1000 || busy() && performance.now() < began + 15000) { drawn.clear(); for (let i = 0; i < 3; i++) await next(); all++; if (![...drawn].some((x) => /^water ocean/.test(x))) gone++ } return [all > 1, gone, window.__geco.g.water.all[0].material.flags.SWELL <= [3, 2, 0][Math.min(lean, render.lean)]] /* it may have given up more by itself meanwhile, or have got something back */ }, lean), [true, 0, true], `while the device gives up ${lean}`)
  // A device so slow that the new shader is not there after hundreds of pictures goes on with the old waves.
  assert.deepEqual(await s.page.evaluate(async () => { window.__GECO_TOOL.slow = 13000; const { drawn } = window.__blind, { render } = window.__geco.g, from = render.gpu.frame, next = () => new Promise(requestAnimationFrame); render.lean = 1; render.afford(); let gone = 0; while (render.gpu.frame < from + 640) { drawn.clear(); for (let i = 0; i < 8; i++) await next(); if (![...drawn].some((x) => /^water ocean/.test(x))) gone++ } return [gone, render.gpu.pending().length > 0] }), [0, true])
  assert.deepEqual((await s.problems()).filter((p) => p.level === 'error'), []); await s.close()
})
