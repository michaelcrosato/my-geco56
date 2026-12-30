import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browser, patience } from '../tools/browser.mjs'
import { play } from './harness.mjs'

/** What the library pictures of the page take: MB on the graphics card by their sizes (a graphics card that packs them needs a byte for each pixel), how many still hold their pixels in the page. */
const TAKES = (g) => { const all = [...g.assets.textures.values()]; return { n: all.length, mb: all.reduce((n, p) => n + p.wide * p.high * (g.render.gpu.card.packs ? 1 : /normal$|_n$/.test(p.name) ? 2 : 4) * 4 / 3, 0) / 2 ** 20, held: all.filter((p) => p.full).map((p) => p.name), least: Math.min(...all.map((p) => Math.max(p.wide, p.high))), big: Math.max(...all.map((p) => p.image.width)) } }
const STATION = `g.level(\`
#########
#A..#B..#
#...+...#
#...#...#
#########\`, { style: 'outpost', legend: { A: 'mark', B: 'mark' }, rooms: { A: 'bunkroom', B: 'messhut' }, wear: 0.6 })
g.character('real_engineer_m', { pos: [0, 0], control: true, camera: 'first' })`

test('the pictures of a furnished level fit a weak device, and the page does not keep what the graphics card has', async () => {
  for (const [quality, room] of [['low', 58], ['medium', 185]]) {
    const s = await play(STATION, { tool: { quality } }), r = await s.eval(TAKES); assert.ok(r.n > 150, `${r.n} pictures`); assert.ok(r.mb <= room + 1, `${quality}: ${r.mb.toFixed(0)} MB`); assert.deepEqual(r.held, []); assert.ok(r.big <= 64)
    const left = await s.eval(() => [...document.querySelectorAll('template[data-asset]')].filter((e) => /^texture:|^data:/.test(e.dataset.asset)).length); assert.equal(left, 0, 'the text of pictures is still in the page')
    const [face, tin] = await s.eval((g) => ['real_engineer_m/color', 'things/russian_food_cans_01'].map((n) => g.assets.texture(n).wide)); assert.ok(face > tin * 1.5, `a face ${face}, a tin ${tin}`)
    assert.deepEqual(await s.errors(true), []); await s.close()
  }
})

test('a picture comes back whole for a copy, after a change of its settings and after the graphics card lost its memory', async () => {
  const s = await play(`g.sky({ time: 12 }); g.camera.look([0, 0, 1.9], [0, 0, 0], 50)
    const board = (map: any, x: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map })); m.position.x = x; g.scene.add(m); return m }
    const t = g.assets.texture('brick_old/color'); board(t, -0.85); const c = g.state.copy = board(t, 0); g.state.t = t; g.after(0.5, () => { const k = t.clone(); k.repeat.set(1, 1); k.offset.set(0.0001, 0); k.wrapS = THREE.ClampToEdgeWrapping; c.material.map = k })
    void g.mat('brick_old')`, { sees: true, tool: { quality: 'low' }, page: { width: 480, height: 270 } })
  // How much neighbouring pixels differ: a tiny copy drawn large is smooth.
  const detail = (x0) => s.page.evaluate(async (x0) => { __geco.draw(); await window.__flat?.(); /* where the page is given its pictures by hand, they come a moment later: tools/flat.js */ const c = document.createElement('canvas'); c.width = 60; c.height = 60; const x = c.getContext('2d'); x.drawImage(__geco.g.render.canvas, x0, 100, 60, 60, 0, 0, 60, 60); const d = x.getImageData(0, 0, 60, 60).data; let n = 0; for (let i = 0; i < d.length - 4; i += 4) n += Math.abs(d[i] - d[i + 4]); return n / 3600 }, x0)
  await s.run(0.3); const whole = await detail(95), was = await detail(212); await s.run(0.5); assert.ok(Math.abs(await detail(212) - was) < was * 0.3, 'the copy is not as sharp')
  await s.eval((g) => { g.state.t.anisotropy = 1; g.state.t.needsUpdate = true }); await s.run(0.1); assert.ok(await detail(95) > whole * 0.7, 'gone after needsUpdate')
  await s.page.evaluate(() => __geco.g.render.lose())
  await s.run(0.1); assert.ok(await detail(95) > whole * 0.7, 'gone with the context'); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a menu card and a paper show a library picture sharp', async () => {
  const s = await play(`void g.read({ title: 'Wall', text: 'Look.', image: 'brick_old/color' }); const el = document.createElement('div'); g.root.append(el); g.state.el = el; g.ui.studio.picture(el, 'brick_old/color'); void g.mat('brick_old')`)
  await s.run(0.2); const r = await s.eval(async (g) => { const c = g.state.el.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length - 4; i += 4) n += Math.abs(d[i] - d[i + 4]); const im = document.querySelector('.ui-paper img'); await im.decode(); return { w: c.width, n: n / d.length * 4, im: im.naturalWidth } })
  assert.equal(r.w, 512); assert.ok(r.n > 6, `blurred: ${r.n}`); assert.equal(r.im, 900); await s.close()
})

test('the page carries its code packed, and starts in a browser that cannot unpack by itself', async () => {
  const s = await play(`g.box({ pos: [0, 0] })`), html = s.built.html; assert.match(html, /id="geco-code">H4sI/); assert.ok(s.built.sizes.length < 60, `${s.built.sizes.length} things of the library for a box`); await s.close()
  const ctx = await (await browser()).newContext(), page = await ctx.newPage(); await page.addInitScript(() => { delete window.DecompressionStream; delete Uint8Array.fromBase64; window.__GECO_TOOL = { hold: true, mute: true, scene: 'play', quality: 'low' } })
  await page.goto('file://' + s.built.file, { waitUntil: 'commit' }); await page.waitForFunction(() => window.__geco?.ready || window.__geco?.failed, null, { timeout: await patience(30000) }); assert.equal(await page.evaluate(() => window.__geco.failed), undefined); await ctx.close()
})

test('a device that cannot keep up draws on a smaller set of pictures instead of the old one, not beside it', async () => {
  const s = await play(`g.box({ pos: [0, 0] })`, { tool: { quality: 'medium' }, page: { width: 1280, height: 900 } }); await s.run(0.2)
  const n = await s.eval(async (g) => { const r = g.render, out = []; for (const k of [1, 0.85, 0.72, 0.61, 0.66]) { r.scale = k; r.resize(); __geco.draw(); out.push(r.info.pictures) } r.lean = 2; r.afford(); __geco.draw(); out.push(r.info.pictures); return out })
  assert.ok(Math.max(...n) <= n[0] + 1, n.join()); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('Quality in the settings goes through all of its values and back to what suits the device', async () => {
  const s = await play(`g.box({ pos: [0, 0] })`), seen = await s.eval(async (g) => {
    g.ui.shell.settings(); await __geco.run(0.2); const own = g.render.quality.name, row = [...document.querySelectorAll('.ui-settings .ui-row')].find((r) => /Quality/.test(r.textContent)), out = []; g.save.$quality = 'high'; g.render.setQuality('high')
    for (let i = 0; i < 5; i++) { row.dispatchEvent(new Event('pick')); await __geco.run(0.1); out.push([g.save.$quality ?? 'auto', g.render.quality.name]) } return { own, out }
  })
  assert.deepEqual(new Set(seen.out.map((x) => x[0])), new Set(['auto', 'low', 'medium', 'high', 'ultra'])); for (const [set, is] of seen.out) if (set !== 'auto') assert.equal(is, set); else assert.match(is, /low|medium|high/)
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('a clock that runs does not have the whole display measured again and again', async () => {
  const s = await play(`g.hud.html('clock', '<b style="font-size:40px"></b>', { at: 'top-right' }); g.hud.text?.('left', 'Lap 1', { at: 'top-left' })`); await s.run(0.5)
  const n = await s.eval(async (g) => {
    const b = document.querySelector('.ui-hud b'), E = Element.prototype, was = E.getBoundingClientRect; let n = 0; E.getBoundingClientRect = function () { if (this.closest('.ui-hud')) n++; return was.call(this) }; const rest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    for (let i = 0; i < 25; i++) { b.textContent = `0:${String(11 + i * 3).padStart(2, '0')}.${String(i * 37 % 100).padStart(2, '0')}`; await rest(); __geco.draw() } const quiet = n; b.textContent = 'A much longer line of words than any clock'; await rest(); __geco.draw(); await rest(); __geco.draw(); E.getBoundingClientRect = was; return [quiet, n - quiet]
  }); assert.ok(n[0] <= 15, `${n[0]} boxes measured for 25 figures: each layout asks for about three`); assert.ok(n[1] >= 1, 'and yet when it needs room'); await s.close()
})
