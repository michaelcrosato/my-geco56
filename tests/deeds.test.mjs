// Deeds of a first-person game: hiding, what shots and blows do, endings, prompts, papers, the map, captions.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const HERO = `const hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); g.state.hero = hero; `
const ROOM = `for (const [x, z, w, d] of [[0, 7, 14, 0.3], [0, -7, 14, 0.3], [7, 0, 0.3, 14], [-7, 0, 0.3, 14]]) g.box({ pos: [x, z], size: [w, 3, d], mat: '#d8d2c0', body: 'static' }); g.plane({ size: [14, 0, 14], mat: '#8f8a7c' }); g.light({ pos: [0, 2.6, 0], power: 3, range: 14 }); ${HERO}`
const config = `look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'interact', 'sprint', 'journal', 'map']`
/** What the picture consists of: parts of very dark, of light and of strongly red dots, 0..1. */
const looks = (s) => s.eval((g) => { g._frame(1 / 60, 1, true); const gl = g.render.gl.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); let dark = 0, light = 0, red = 0; for (let i = 0; i < b.length; i += 4) { const m = Math.max(b[i], b[i + 1], b[i + 2]); if (m < 34) dark++; else if (m > 60) light++; if (b[i] > 60 && b[i + 1] < b[i] * 0.4) red++ } const n = w * h; return { dark: dark / n, light: light / n, red: red / n } })

test('from inside a hiding place one sees the room through its slats, whatever its colour, turn or model', async () => {
  const s = await play(`${ROOM}
    g.state.make = (o) => { const h = g.hide(o); return h }; g.state.box = () => g.model((m) => { m.paint('#c01010'); m.box(1.4, 2.3, 0.9).at(0, 1.15, 0) }).put({ pos: [4, 0], body: 'static', shape: 'box' }); g.state.low = () => g.model((m) => { m.paint('#c01010'); m.box(2.4, 0.5, 1.2).at(0, 0.25, 0) }).put({ pos: [4, 0], rot: 0.7, body: 'static', shape: 'box' })`, { config, sees: true, page: { width: 480, height: 270 } })
  const see = async (what, make) => {
    const how = await s.eval(new Function('g', `const S = g.state, h = S.h = (${make})(g, S), e = h.entity, u = g._usable.find((x) => x.e === e); S.hero.pos.set(e.pos.x - 1.6, 0, e.pos.z); S.hero._snap(); u.o.run(S.hero, e); return e.data.$inside`)); await s.run(1.6)
    const p = await looks(s); if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/hide-${what}.png`); assert.ok(p.light > 0.1 && p.light < 0.8, `${what} (${how}): room to be seen ${JSON.stringify(p)}`); assert.ok(p.dark > 0.13, `${what} (${how}): dark round it ${JSON.stringify(p)}`); assert.ok(p.red < 0.02, `${what} (${how}): its own colour is in the way ${JSON.stringify(p)}`)
    await s.eval((g) => { g.state.h.leave() }); await s.run(1); assert.ok(await s.eval((g) => !g.state.hero.hiding && g.state.hero.visible && g.state.hero.steers), `${what}: out again`); await s.eval((g) => { g.state.h.entity.remove() }); await s.run(0.05)
  }
  for (let i = 0; i < 8; i++) await see(`turn${i}`, `(g) => g.hide({ at: [5.9, 0], rot: ${i} * Math.PI / 4, color: '#c01010' })`)
  for (const look of ['closet', 'bed', 'crate']) await see(look, `(g) => g.hide({ at: [4, 0], look: '${look}', color: '#c01010' })`)
  await see('own-tall', '(g, S) => g.hide({ model: S.box() })'); await see('own-low', '(g, S) => g.hide({ model: S.low() })'); assert.deepEqual(await s.errors(), []); await s.close()
})
