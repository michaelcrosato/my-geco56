// Light that goes from thing to thing, the darkness where they touch, and what a view keeps of its last picture for that.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

/** A pale floor before a red wall, or a room of one colour with a lamp in it. */
const WALL = `g.sky({ time: 15, clouds: 0 } as any); g.plane({ size: 60, mat: '#c9c4ba' }); g.box({ size: [7, 3, 0.3], pos: [0, 1.5, 4], mat: '#d02a20' }); g.box({ size: 0.7, pos: [1.5, 0.35, 1.6], mat: '#eeeae2' }); g.camera.look([0, 2.1, -5], [0, 1, 2], 50)`
const ROOM = `const box = (size: any, pos: any) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size as [number, number, number]), new THREE.MeshLambertMaterial({ color: new THREE.Color(0.85, 0.85, 0.85) })); m.position.set(...pos as [number, number, number]); g.scene.add(m) }
  box([4.4, 0.2, 4], [0, -0.1, 0]); box([4.4, 0.2, 4], [0, 4.1, 0]); box([4.4, 4.4, 0.2], [0, 2, 2.1]); box([0.2, 4, 4], [2.1, 2, 0]); box([0.2, 4, 4], [-2.1, 2, 0]); g.light({ pos: [0, 3.6, 0], color: '#ffffff', range: 30 }); g.render.look = { ...g.render.look, ambient: 0, sun: 0 }; g.camera.look([0, 2, -7.4], [0, 2, 0], 38)`
const FINE = { sees: true, page: { width: 240, height: 136 }, tool: { quality: 'high' } }
/** Draws, and reads what the view has kept: the light of the scene and what was found out about things near by, as means over parts of the picture (x, y, width, height in shares of it). */
const kept = (s, parts, o = {}) => s.eval(async (g, { parts, cut = true, more = 0 }) => {
  const P = g.render.pipeline, half = (b) => { const u = new Uint16Array(b.buffer), out = new Float32Array(u.length); for (let i = 0; i < u.length; i++) { const h = u[i], e = h >> 10 & 31, f = h & 1023; out[i] = (h >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : f * 2 ** -24) } return out }
  if (g.time < 1) await __geco.run(1) /* a lamp comes on */; g.render.gpu.card.software = false /* as thorough as with a card */; if (cut) P.cut(); __geco.draw(0); for (let i = 0; i < more; i++) __geco.draw(0); const [w, h] = P.past.small, sheet = P.past.picture(), a = half(await g.render.gpu.pictures.read(sheet.tex)), mean = ([x, y, dx, dy], down) => { const m = [0, 0, 0, 0]; let n = 0; for (let j = Math.floor(y * h); j < (y + dy) * h; j++) for (let i = Math.floor(x * w); i < (x + dx) * w; i++) { n++; for (let k = 0; k < 4; k++) m[k] += a[((j + down) * sheet.w + i) * 4 + k] } return m.map((v) => v / n) }
  return parts.map((p) => ({ scene: mean(p, 0), near: mean(p, sheet.h / 2) }))
}, { parts, ...o })

test('a red wall reddens the floor before it, by day, and not the floor far from it; bounce: 0 leaves only the darkness of corners', async () => {
  const s = await play(WALL, FINE), before = [0.3, 0.62, 0.2, 0.05], far = [0.3, 0.92, 0.2, 0.05], foot = [0.3, 0.57, 0.2, 0.015], [a, b, c] = await kept(s, [before, far, foot]); await s.eval((g) => { g.render.pipeline.post.bounce = 0 }); const [d, e, f] = await kept(s, [before, far, foot])
  const red = (q) => q.scene[0] / (q.scene[1] + q.scene[2]); assert.ok(red(a) > red(d) * 1.04, `before the wall ${red(a).toFixed(3)}, without ${red(d).toFixed(3)}`); assert.ok(Math.abs(red(b) / red(e) - 1) < 0.03, `far away ${red(b).toFixed(3)}, without ${red(e).toFixed(3)}`)
  assert.ok(a.near[0] > a.near[2] + 0.02, `the light itself: ${a.near.map((x) => x.toFixed(3))}`); assert.deepEqual(d.near.slice(0, 3), [0, 0, 0]); assert.ok(f.near[3] < 0.9 && e.near[3] > 0.97, `what is left of the light from all around: ${f.near[3].toFixed(2)} at the foot of the wall, ${e.near[3].toFixed(2)} in the open`); assert.ok(Math.abs(c.near[3] - f.near[3]) < 0.02, `as dark with bounced light as without: ${c.near.map((x) => x.toFixed(3))} and ${f.near.map((x) => x.toFixed(3))}`)
  await s.eval(async (g) => { g.render.pipeline.post.bounce = 1; await g.render.lose(); await g.assets.settled() }); const [back] = await kept(s, [before]); assert.ok(Math.abs(back.near[0] / a.near[0] - 1) < 0.06, `after the card was lost ${back.near[0].toFixed(3)}, before ${a.near[0].toFixed(3)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a white room gets brighter by what its walls throw back and no more, and a picture drawn alone looks like one of a row', async () => {
  const s = await play(ROOM, FINE), all = [0.1, 0.1, 0.8, 0.8], [alone] = await kept(s, [all]), [row] = await kept(s, [all], { cut: false, more: 20 }), [later] = await kept(s, [all], { cut: false, more: 40 }); await s.eval((g) => { g.render.pipeline.post.bounce = 0 }); const [none] = await kept(s, [all])
  const k = alone.scene[1] / none.scene[1]; assert.ok(k > 1.15 && k < 2.6, `${k.toFixed(2)} times as bright as by the lamp alone; true would be 3.2 with the room closed`); assert.ok(Math.abs(row.scene[1] / alone.scene[1] - 1) < 0.08, `alone ${alone.scene[1].toFixed(3)}, after 20 more ${row.scene[1].toFixed(3)}`); const more = later.scene[1] / row.scene[1]; assert.ok(more < 1.02 && more > 0.94, `it does not stay as it is: ${row.scene[1].toFixed(3)}, 40 pictures later ${later.scene[1].toFixed(3)}`); await s.close()
})
test('a view keeps the nearest and farthest depths of ever larger squares, of any size of picture, and gives the room back', async () => {
  const s = await play(`${WALL}; g.render.pipeline.keeps.deep++`, { ...FINE, page: { width: 251, height: 139 } }); const r = await s.eval(async (g) => {
    const P = g.render.pipeline, G = g.render.gpu; __geco.draw(0); const { deep, w, h } = P.past, out = []; let prev
    const level = async (i) => { const W = Math.max(1, deep.w >> i), H = Math.max(1, deep.h >> i), b = G.device.createBuffer({ size: Math.ceil(W * 8 / 256) * 256 * H, usage: 9 }), e = G.device.createCommandEncoder(), row = Math.ceil(W * 8 / 256) * 256; e.copyTextureToBuffer({ texture: deep.tex, mipLevel: i }, { buffer: b, bytesPerRow: row }, [W, H]); G.device.queue.submit([e.finish()]); await b.mapAsync(1); const f = new Float32Array(b.getMappedRange().slice(0)); return { W, H, at: (x, y) => [f[y * row / 4 + x * 2], f[y * row / 4 + x * 2 + 1]] } }
    for (let i = 0; i < deep.tex.mipLevelCount; i++) { const l = await level(i); if (prev) { let wrong = 0; for (let y = 0; y < l.H; y++) for (let x = 0; x < l.W; x++) { let lo = Infinity, hi = 0; for (let v = y * 2; v < (y === l.H - 1 ? prev.H : y * 2 + 2); v++) for (let u = x * 2; u < (x === l.W - 1 ? prev.W : x * 2 + 2); u++) { const [a, b] = prev.at(u, v); lo = Math.min(lo, a); hi = Math.max(hi, b) } const [a, b] = l.at(x, y); if (a !== lo || b !== hi) wrong++ } out.push(wrong) } prev = l }
    return { out, size: [w, h, deep.w, deep.h, deep.tex.mipLevelCount], last: prev.at(0, 0), far: g.camera.three.far }
  }); assert.deepEqual(r.size, [251, 139, 125, 69, 7]); assert.ok(r.out.length === 6 && r.out.every((n) => n === 0), `wrong ones in each copy: ${r.out}`); assert.ok(r.last[0] > 1 && r.last[0] < 5.5 && Math.abs(r.last[1] - r.far) < r.far * 0.01, `from ${r.last[0]} to ${r.last[1]} metres`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('nothing is kept for looks and devices that do without, and nothing stays behind', async () => {
  const count = (s) => s.eval((g) => { __geco.draw(); const P = g.render.pipeline, all = [...P.gpu.pictures.sheets].filter((x) => /^last (picture|depth)/.test(x.name)).length; return { near: P.gpu.turns.NEAR, kept: P.past.kept, views: P.seens.size, pictures: all } })
  const low = await play(WALL, { blind: true, tool: { quality: 'low' } }); assert.deepEqual([(await count(low)).near, (await count(low)).kept], [false, false]); await low.close()
  const s = await play(WALL, { blind: true, tool: { quality: 'high' } }), first = await count(s); assert.deepEqual([first.near, first.kept, first.views], [true, true, 1])
  const two = await s.eval((g) => { for (let i = 0; i < 4; i++) { g.render.split(2); __geco.draw(); g.render.split(1); __geco.draw() } return g.render.pipeline.seens.size }); assert.equal(two, 5, 'every camera has its own'); await s.eval(() => { for (let i = 0; i < 400; i++) __geco.draw() }); const later = await count(s); assert.equal(later.views, 1); assert.equal(later.pictures, first.pictures)
  await s.eval((g) => { g.render.pipeline.post.bounce = g.render.pipeline.post.ao = 0; __geco.run(4) }); assert.equal((await count(s)).near, false); assert.deepEqual(await s.errors(true), []); await s.close()
})
