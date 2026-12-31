// What threads work out beside the game, and what becomes of it where there are none, or where they die.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
import { strict } from './strict.mjs'

/** A renderer whose threads answer when they are told to: line holds their orders, go() does the first of them, dies() ends them all. */
async function slowly(o = {}) {
  const k = await strict(o), line = [], threads = []
  globalThis.Worker = class { constructor() { threads.push(this); queueMicrotask(() => this.onmessage({ data: [0] })) } terminate() {} postMessage([id, what, order]) { line.push(() => this.onmessage({ data: [id, what === 'open' ? k.crease.openness(order) : what === 'body' ? k.net(k.grow(order.look).shape, order.h, order.level) : undefined] })) } }
  await k.aside.open({ tool: {}, assets: { bytes: async () => new Uint8Array(), skip() {} } }); await k.aside.here
  // What lies on the card, buffer by buffer.
  const { queue } = k.gpu.device, write = queue.writeBuffer.bind(queue), on = new Map(); queue.writeBuffer = (b, at, d, from = 0, n) => { if (b.label !== 'corners') return write(b, at, d, from, n); const each = d.BYTES_PER_ELEMENT ?? 1, x = new Uint8Array(d.buffer ?? d, (d.byteOffset ?? 0) + from * each, n === undefined ? undefined : n * each); if (!on.has(b)) on.set(b, new Uint8Array(b.size)); on.get(b).set(x, at); write(b, at, d, from, n) }
  return { ...k, line, go: () => line.shift()(), all: () => { while (line.length) line.shift()() }, dies: () => { line.length = 0; for (const t of threads) t.onerror({ preventDefault() {} }) }, worn: () => [...on].map(([, x]) => x.slice()) }
}
/** Some pieces that throw shade on each other. */
const model = ({ sculpt, THREE }, k = 0) => { const m = new sculpt.Maker(k + 1); m.paint('#c84'); m.box(1, 2 + k * 0.1, 1).at(0, 1); m.paint('#48c'); m.ball(0.6).at(0.5, 1, 0.5); m.paint('lamp'); m.cylinder(0.2, 0.5).at(0, 2.2); void THREE; return sculpt.finishSculpt(m, {}, 12) }

test('a model that is new in play is drawn at once and gets its shading when a thread has it: then all is as if it had waited, and nothing had to be made anew for it', async () => {
  const of = async (waits) => { const k = await slowly(), m = model(k); k.scene.add(m); if (waits) k.all(); k.draw(); const before = k.worn(); assert.equal(k.line.length, waits ? 0 : 1, 'one order for all of it'); k.all(); k.draw(); assert.deepEqual(await k.said(), []); assert.ok(!m.children[0].geometry.attributes.color.late); return { before, after: k.worn() } }
  const a = await of(true), b = await of(false); assert.equal(a.before.length, 1); assert.notDeepEqual(b.before, a.before, 'the first picture has no shading'); assert.deepEqual(b.after, a.after); assert.equal(b.after.length, 1)
})
test('a batch that grows takes in what is late, in the order in which it comes, and stays as long as its neighbours need it', async () => {
  const of = async (waits) => {
    const k = await slowly(), { THREE, late } = k, mesh = new THREE.BatchedMesh(9, 9000, 30000, new THREE.MeshStandardMaterial({ vertexColors: true })), put = (i, read) => { const { geometry } = model(k, i).children[0]; if (read) void geometry.attributes.color.array; mesh.addInstance(late.into(mesh, geometry)); if (waits) k.all() }
    k.scene.add(mesh); put(0); put(1); k.draw(); put(2); k.draw(); if (!waits) k.go(); k.draw(); late.grow(mesh, 12000, 40000); put(3); put(4, true /* nothing of it is late, and it lies where the old batch had room */); k.draw(); k.all(); k.draw(); assert.deepEqual(await k.said(), []); return k.worn().at(-1)
  }
  assert.deepEqual(await of(false), await of(true))
})
test('of a shape in a batch only the colours may come later: what else is late in it is there from the beginning', async () => {
  const k = await slowly(), { THREE, late } = k, { geometry: g } = model(k).children[0], { gMat, color } = g.attributes, n = gMat.count * 3, far = new THREE.BufferGeometry(); far.attributes = { ...g.attributes }; far.setIndex(g.index); far.setAttribute('gMat', new late.Late(new Float32Array(n), 3, { of: gMat, from: 0, n, put: (to, all) => to.set(all) }))
  const mesh = new THREE.BatchedMesh(2, 9000, 30000, new THREE.MeshStandardMaterial({ vertexColors: true })); late.into(mesh, far); const on = mesh.geometry.attributes; assert.ok(gMat.array.some((x) => x)); assert.deepEqual(on.gMat.array.slice(0, n), gMat.array.slice(0, n)); assert.ok(on.color.late); k.all(); assert.deepEqual(on.color.array.slice(0, n), color.array.slice(0, n))
})
test('a picture that somebody keeps is never without its shading, and whoever reads the colours has them at once', async () => {
  const k = await slowly(), m = model(k), photo = new k.THREE.RenderTarget(8, 8); k.scene.add(m); k.draw(); const plain = k.worn(); k.P.picture(k.scene, k.camera, photo); const kept = k.worn(); assert.equal(k.line.length, 1, 'no thread has said anything'); assert.notDeepEqual(kept, plain)
  k.all(); k.draw(); assert.deepEqual(k.worn(), kept); assert.deepEqual(await k.said(), [])
  const other = await slowly(), { geometry } = model(other).children[0], { color } = geometry.attributes; assert.ok(color.late); const { array } = color, now = array.slice(); assert.ok(!color.late); other.all(); assert.deepEqual(color.array, now); assert.equal(color.array, array)
  // Who reads them after they were drawn as they were does not keep the card from getting them; and nobody makes a simpler shape of what is not there yet.
  const third = await slowly(), t = model(third), { color: c } = t.children[0].geometry.attributes; third.scene.add(t); third.draw(); assert.deepEqual(third.worn(), plain); for (let i = 0; i < 5; i++) { third.gpu.shapes.think(20); await new Promise((r) => setTimeout(r, 1)) } assert.ok(c.late, 'something else has read them'); void c.array; assert.ok(!c.late); third.draw(); assert.deepEqual(third.worn(), kept); third.all(); third.draw(); assert.deepEqual(third.worn(), kept); assert.deepEqual(await third.said(), [])
})
test('where the threads die the page does all they had still to do, and all that comes later', async () => {
  const good = await slowly(); good.scene.add(model(good)); good.all(); good.draw(); const k = await slowly(), m = model(k); k.scene.add(m); k.draw(); k.dies(); k.draw(); assert.deepEqual(k.worn(), good.worn()); assert.equal(k.aside.helped('open'), false)
  const next = model(k).children[0].geometry.attributes.color; assert.ok(next.there, 'nobody is waited for'); assert.deepEqual(next.array, m.children[0].geometry.attributes.color.array)
})
test('the body of a creature comes from the threads form by form, the simplest first, and whoever cannot wait has the rest at once', async () => {
  const k = await slowly(), { look } = k.resolve('fox'), plant = k.grow(look), detail = [1 / 30, 1 / 20, 1 / 12], lists = (b) => b.made.map((g) => [...Object.values(g.attributes).map((a) => a.array), g.index.array]), here = new k.Body(plant, look, detail).whole(), body = new k.Body(plant, look, detail); let told = 0; body.tell(() => told++)
  assert.ok(body.ask()); assert.equal(k.line.length, 3); assert.deepEqual(body.made.map(Boolean), [false, false, false]); k.go(); assert.deepEqual(body.made.map(Boolean), [false, false, true]); let ready = false; void body.ready().then(() => { ready = true }); k.go(); await null; assert.ok(!ready && !body.there); k.go(); await null; assert.ok(ready && body.there); assert.equal(told, 3); assert.deepEqual(lists(body), lists(here)); assert.equal(body.ready(), undefined)
  const other = new k.Body(plant, look, detail); other.ask(); k.go(); const first = other.made[2]; other.whole(); assert.ok(other.there && !other.ask()); k.all(); assert.equal(other.made[2], first, 'what comes too late is not taken'); assert.deepEqual(lists(other), lists(here)); k.dies(); const last = new k.Body(plant, look, detail); assert.equal(last.ask(), false); assert.ok(!last.there)
})

/** Everything that threads may have worked out for a small scene, as one number for each thing. */
const SCENE = `const tower = g.model((m) => { m.paint('stone'); m.box(2, 3, 2).at(0, 1.5); m.paint('wood'); m.cylinder(1.3, 0.4).at(0, 3.2); m.ball(0.5).at(0, 3.8) }); for (let i = 0; i < 3; i++) tower.put({ pos: [i * 3 - 3, -4] })
  g.model((m) => { m.paint('#48c'); m.blob([[0, 0.5, 0, 0.5], [0.6, 0.6, 0, 0.4]]); m.box(3, 0.2, 2) }).put({ pos: [0, 4], body: 'none' }); g.prop('crate_wood', { pos: [4, 4] }); g.state.who = g.creature('panda', { pos: [2, 1] }); g.creature({ kind: 'dragon', color: 'teal' }, { pos: [-2, 1] })`
const SUMS = `async (g) => {
  const sum = (l) => { let h = 7; for (const a of l) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) } return h }, wait = async (f) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); return f() }
  const pics = [], x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), look = (b) => { x.canvas.width = b.width; x.canvas.height = b.height; x.drawImage(b, 0, 0); return b.width + ' x ' + b.height + ' ' + sum([x.getImageData(0, 0, b.width, b.height).data]) }, P = g.assets.pictures; await wait(() => !P.working); for (const p of P.all) { const full = new Promise((r) => { const { fill } = p; p.fill = function (b) { r(look(b)); delete p.fill; fill.call(this, b) } }); await P.load(p); pics.push([p.name, await full, look(p.tiny)].join(' ')) }
  const paints = []; g.scene.traverse((o) => { const c = o.geometry?.attributes.color; if (o.isMesh && c && 'late' in c) paints.push(c) }); const all = await wait(() => paints.every((c) => !c.late) && [...g.herd.grown.values()].every((f) => f.body.there))
  g.render.pipeline.air.ready(true); const curls = g.render.pipeline.late.getObjectByName('particles')?.userData.curls, drifts = g.render.pipeline.air.noise?.image.data, blocks = await wait(() => curls?.some((x) => x) && drifts?.some((x) => x !== 128)) ? [curls, drifts].map((a) => sum([a])) : 'not there'
  return { all, blocks, pics, paints: paints.length, colours: paints.map((c) => sum([c.array.slice(0, c.count * c.itemSize)])).sort(), bodies: [...g.herd.grown].flatMap(([k, f]) => [0, 1, 2].map((l) => k.slice(0, 40) + l + ' ' + sum(f.body.made[Math.min(l, f.body.made.length - 1)].attributes.position ? [...Object.values(f.body.made[l].attributes), f.body.made[l].index].map((a) => a.array) : []))).sort() }
}`
test('with threads, without them, with some that die, and in a tool: colours, bodies and pictures are the same', async () => {
  const none = '<script>window.Worker = undefined</script>', dead = '<script>{ const W = window.Worker; window.Worker = class extends W { postMessage() { setTimeout(() => this.onerror(new Event("error", { cancelable: true })), 5) } } }</script>', got = []
  for (const [what, head, live] of [['threads', '', true], ['none', none, true], ['dead', dead, true], ['a tool', '', false]]) { const s = await play(SCENE, { live, files: head ? { 'page/head.html': head } : {}, tool: { quality: 'medium' } }), r = await s.eval(eval(SUMS)); assert.deepEqual(await s.errors(), [], what); assert.ok(r.all && r.blocks.length === 2 && r.paints > 1 && r.bodies.length === 6 && r.pics.length > 1, `${what}: ${JSON.stringify(r)}`); got.push([what, r]); await s.close() }
  for (const [what, r] of got.slice(1)) assert.deepEqual(r, got[0][1], what)
})
