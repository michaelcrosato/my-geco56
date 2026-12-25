// Only what is seen, and only as finely as one sees it: copies that the card chooses, simpler shapes, and what stands behind a wall.
import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { play } from './harness.mjs'

/** Has all simpler shapes made that anybody has asked for, as they come by and by while one plays. */
const ready = (s) => s.eval((g) => { const { gpu } = g.render; for (let k = 0; k < 4; k++) { __geco.draw(0); gpu.frame += 200; for (let i = 0; i < 2000 && gpu.shapes.thinking; i++) gpu.shapes.think(1e9, 1e6) } __geco.draw(0) })
const KNOT = `const geo = new THREE.TorusKnotGeometry(0.4, 0.14, 90, 14), mat = new THREE.MeshStandardMaterial({ color: '#c96a3a' })`

test('thousands of props are a few draw calls, and cost what one sees of them', async () => {
  const s = await play(`g.plane({ size: 300 }); for (let i = 0; i < 1500; i++) g.prop(['barrel', 'crate_wood', 'bench'][i % 3], { pos: [(i % 50 - 25) * 3, 0, Math.floor(i / 50) * 3], body: 'none' })`, { tool: { quality: 'high' } }); await s.run(0.1); await ready(s)
  const cost = (from, to) => s.eval((g, [from, to]) => { g.camera.look(from, to, 60); for (let i = 0; i < 4; i++) __geco.draw(0) /* the first after a jump is drawn more than once */; const { calls, triangles } = g.render.info; return { calls, triangles } }, [from, to])
  const all = await cost([0, 6, -8], [0, 0, 20]), none = await cost([0, 6, -8], [0, 6, -40]), far = await cost([0, 30, -200], [0, 0, 40]), full = await s.eval((g) => { g.render.quality.rough = [0, 0]; __geco.draw(0); __geco.draw(0); return g.render.info.triangles })
  assert.ok(all.calls < 60, `${all.calls} calls`); assert.ok(none.triangles < all.triangles * 0.05, `${none.triangles} triangles with one's back to them, ${all.triangles} before`); assert.ok(far.triangles < full * 0.35, `${far.triangles} from afar, ${full} if nothing were simpler`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a thing in a batch moves, hides, is changed by hand and goes, and nothing else does', async () => {
  const s = await play(`g.state.p = [0, 1, 2, 3].map((i) => g.prop('barrel', { pos: [i * 2, 0, 5], body: 'none', name: 'b' + i }))`); await s.run(0.1)
  const there = () => s.eval((g) => { __geco.draw(0); const C = [...g.batches.stands.values()][0].copies; return [...Array(C.n).keys()].map((i) => C.sizes[i] ? Math.round(C.balls[i * 4]) : null) })
  assert.deepEqual(await there(), [0, 2, 4, 6]); await s.eval((g) => { const [a, b, c] = g.state.p; a.pos.x = -3; b.visible = false; c.object.position.y = 1 }); await s.run(0.1); assert.deepEqual(await there(), [-3, null, null, 6]); assert.equal(await s.eval((g) => g.scene.children.includes(g.state.p[2]._ob) && !g.scene.children.includes(g.state.p[3]._ob)), true)
  await s.eval((g) => { const p = g.state.p[3]; g.batches.move(p.slot, p._ob.matrix.clone().setPosition(40, 0, 0)) }); assert.deepEqual(await there(), [-3, null, null, 6], 'whoever else moves it, as a replay does, only borrows it')
  await s.eval((g) => { g.state.p[1].visible = true; g.state.p[3].remove(); const o = g.state.p[0].object; o.add(o.clone()) }); await s.run(0.1); assert.deepEqual(await there(), [null, 2, null, null]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('simpler shapes: fewer and fewer triangles, coarser ones for shadows, none for what has nothing to lose', async () => {
  const s = await play(`${KNOT}; g.state.o = []; const put = (geo, x, m = mat) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.position.set(x, 1, 8); g.scene.add(o); g.state.o.push(o) }; g.sky({ time: 'noon' }); g.plane({ size: 50 }); put(geo, 0); put(new THREE.BoxGeometry(), 3); put(geo.clone(), -3, hook(mat.clone(), { vertex: 'p.y += sin(p.x * 9.0 + g.time) * 0.3;' })); const cut = mat.clone(); cut.alphaTest = 0.5; put(geo.clone(), 6, cut);  g.camera.look([0, 1, -20], [0, 1, 8], 60)`, { imports: 'hook', tool: { quality: 'high' } }); await s.run(0.1); await ready(s)
  const [knot, box, waves, leaves] = await s.eval((g) => g.state.o.map((o) => { const r = g.render.gpu.shapes.use(o.geometry).rungs, list = (k) => r?.get(k) && { off: r.get(k).off, tris: r.get(k).at.map((a) => (a.at(-1) - a[0]) / 3) }; return { seen: list(-2) ?? null, dark: list(-1) ?? null } }))
  const falls = (l) => l.off.every((x, i) => !i || x > l.off[i - 1]) && l.tris.every((x, i) => !i || x < l.tris[i - 1]); assert.ok(falls(knot.seen) && falls(knot.dark), JSON.stringify(knot)); assert.ok(knot.seen.tris.length > 3 && knot.dark.tris.at(-1) <= knot.seen.tris.at(-1))
  const at = (l, off) => l.tris[l.off.findLastIndex((x) => x <= off)]; assert.ok(at(knot.dark, 0.03) < at(knot.seen, 0.03), 'a shadow needs less'); for (const [what, x] of Object.entries({ box, waves, leaves })) assert.deepEqual(x, { seen: null, dark: null }, what); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('large ground is drawn in squares, only those in sight; and none of it goes into the maps of the sun where all of it lies in the light', async () => {
  const s = await play(`g.sky({ time: 'noon' }); const geo = new THREE.PlaneGeometry(400, 400, 120, 120).rotateX(-Math.PI / 2), P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, Math.sin(P.getX(i) * 0.05) * 2); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, g.mat({ color: '#7a5' })); m.castShadow = m.receiveShadow = m.userData.ground = true; g.scene.add(m); g.camera.look([0, 12, 0], [0, 4, 60], 50)`, { tool: { quality: 'high' } }); await s.run(0.1)
  const before = await s.eval((g) => g.render.info.triangles); await ready(s); const after = await s.eval((g) => g.render.info.triangles); assert.ok(before > 28800 && after < before * 0.25, `${before} triangles, then ${after}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the card chooses the same copies as the processor, for the eye and for shadows, and leaves out what stands behind a wall', async () => {
  const s = await play(`g.sky({ time: 'morning', weather: 'clear' }); g.plane({ size: 200 }); ${KNOT}; const m = new THREE.InstancedMesh(geo, mat, 300), q = new THREE.Matrix4(); m.castShadow = true; for (let i = 0; i < 300; i++) m.setMatrixAt(i, q.makeRotationY(i).setPosition((i % 20 - 10) * 1.3, 0.6, Math.floor(i / 20) * 1.3 + 2)); g.scene.add(m); g.state.m = m
    const wall = g.box({ size: [16, 6, 0.4], pos: [-8.5, 3, 1], body: 'none' }); g.camera.look([0, 3, -9], [0, 0, 8], 60)`, { sees: true, page: { width: 400, height: 225 }, tool: { quality: 'medium' } }); await s.run(0.2); await ready(s)
  const shot = async (js) => { const r = await s.eval(async (g, js) => { const C = g.render.gpu.chooser; await (0, eval)(`(async (g, C) => { ${js} })`)(g, C); for (let i = 0; i < 3; i++) __geco.draw(0); await g.render.gpu.device.queue.onSubmittedWorkDone(); return { said: { ...C.said }, able: C.able, by: g.state.m._thing.copies.choices.map((c) => c.card) } }, js); return { ...r, px: await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer() } }
  const apart = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n / (a.length / 3) }
  const card = await shot('g.render.gpu.frame = Math.ceil(g.render.gpu.frame / 24) * 24 - 3'); await new Promise((r) => setTimeout(r, 300)); const { said } = await shot(''), open = await shot('C.hide = () => {}'), hand = await shot("Object.defineProperty(C, 'able', { get: () => false })")
  assert.ok(card.able && card.by.some(Boolean) && !hand.by.some(Boolean)); assert.ok(said.hidden > 1000 && said.drawn > 1000, JSON.stringify(said)); assert.ok(apart(card.px, open.px) < 0.002, `${apart(card.px, open.px)} of the picture is another one without what is hidden`); assert.ok(apart(open.px, hand.px) < 0.002, `${apart(open.px, hand.px)} of it is another one by hand`); assert.deepEqual(await s.errors(true), []); await s.close()
})
