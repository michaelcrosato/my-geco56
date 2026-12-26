// Small bits by the thousand (engine/fx/swarm.ts): how the processor keeps its books, and what the card does with them, read back from it.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

/** Brings into the page peek(g): all bits that are alive, as the card has them now. */
const PEEK = `(globalThis as any).peek = async (g: any) => {
  const s = g.fx.system.swarm, d = g.render.gpu.device, n = s.on.bits.size, b = d.createBuffer({ size: n, usage: 9 }), e = d.createCommandEncoder(); e.copyBufferToBuffer(s.on.bits, 0, b, 0, n); d.queue.submit([e.finish()]); await b.mapAsync(1); const f = new Float32Array(b.getMappedRange().slice(0)), u = new Uint32Array(f.buffer), out: any[] = []; b.destroy()
  s.ends.forEach((t: number, k: number) => { if (t > s.clock) for (let i = k * 64; i < k * 64 + 64; i++) { const a = i * 12; if (f[a + 3] >= 0 && f[a + 3] < f[a + 7]) out.push({ x: f[a], y: f[a + 1], z: f[a + 2], lies: (u[a + 11] >> 22 & 3) === 1, rings: (u[a + 11] >> 22 & 3) === 2 }) } }); return out }`
const small = { width: 320, height: 180 }

test('a swarm is one order for the card, takes room for as long as it lasts, and is a tenth of it where the processor has to move it', async () => {
  const code = `g.plane({ size: 40 }); g.camera.look([0, 3, -8], [0, 1, 0]); g.fx.define('many', { layers: [{ swarm: 'spark', count: 1000, life: [0.5, 1] }] }); g.fx.define('flow', { loop: true, layers: [{ swarm: 'dust', rate: 600, life: 1 }] })`, look = (s) => s.eval((g) => { const y = g.fx.system; return [y.swarm.count, y.particles.n, y.swarm.mesh.geometry.instanceCount] })
  const s = await play(code, { tool: { quality: 'high' } }); await s.eval((g) => { g.fx('many', [0, 1, 0]) }); await s.run(0.1); let [bits, dots, drawn] = await look(s); assert.ok(bits >= 1000 && bits <= 1100 && dots === 0 && drawn === bits, `${bits} ${dots} ${drawn}`); await s.run(1.3); assert.deepEqual(await look(s), [0, 0, 0])
  await s.eval((g) => { g.state.f = g.fx('flow', [0, 1, 0]) }); await s.run(4); [bits] = await look(s); assert.ok(bits > 550 && bits < 1100, `a stream holds ${bits}`); await s.eval((g) => g.state.f.stop()); await s.run(3); assert.deepEqual(await look(s), [0, 0, 0])
  await s.eval((g) => { g.fx('many', [0, 1, 0]); g.restart(0) }); await s.run(0.5); assert.deepEqual(await look(s), [0, 0, 0], 'a new scene begins without them'); await s.eval((g) => { g.fx('many', [0, 1, 0]) }); await s.run(0.1); assert.ok((await look(s))[2] >= 1000, 'and has its own'); assert.deepEqual(await s.errors(true), []); await s.close()
  for (const tool of [{ quality: 'low' }, { quality: 'high', webgl: true }]) { const s = await play(code, { tool }); await s.eval((g) => { g.fx('many', [0, 1, 0]) }); await s.run(0.1); const [bits, dots] = await look(s); assert.ok(bits === 0 && dots >= 40 && dots <= 100, `${JSON.stringify(tool)}: ${bits} ${dots}`); assert.deepEqual(await s.errors(true), []); await s.close() }
})
test('when there are more than there is room for the oldest make room, and nothing else suffers', async () => {
  const s = await play(`g.plane({ size: 40 }); g.fx.define('many', { layers: [{ swarm: 'dust', count: 9000, life: 20 }] })`, { tool: { quality: 'medium' } }); await s.run(0.1)
  const r = await s.eval(async (g) => { const y = g.fx.system.swarm, out = []; for (let i = 0; i < 4; i++) { g.fx('many', [i, 1, 0], { amount: 3 }); await __geco.run(0.2); out.push(y.count) } return { out, most: y.most() } }); assert.ok(r.out.every((n) => n <= r.most), JSON.stringify(r)); assert.ok(r.out[3] > r.most * 0.9); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('when the graphics card is lost, or quality changes, there are swarms again: it rains, and what is thrown flies', async () => {
  const s = await play(`g.sky({ weather: 'storm' }); g.plane({ size: 40 }); g.camera.look([0, 3, -8], [0, 1, 0]); g.fx.define('many', { layers: [{ swarm: 'spark', count: 1000, life: 3 }] })`, { tool: { quality: 'high' } }), count = () => s.eval((g) => [g.fx.system.swarm.count, g.fx.system.swarm.mesh.geometry.instanceCount]); await s.run(0.3); const [rain] = await count(); assert.ok(rain > 5000, `${rain} drops`)
  for (let i = 0; i < 2; i++) { await s.eval((g, x) => { g.fx('many', [x, 1, 0]) }, i * 3); await s.run(0.1); const all = await count(); assert.ok(all[0] >= rain + 1000 && all[1] === all[0], `${all}, and ${rain} before`); await s.eval(async (g) => { await g.render.lose(); await g.assets.settled() }); await s.run(0.3); assert.deepEqual(await count(), [rain, rain]) }
  for (const [q, n] of [['low', 0], ['high', rain]]) { await s.eval((g, q) => g.render.setQuality(q), q); await s.run(0.3); assert.equal((await count())[0], n, `rain of the card on ${q}`) }
  await s.eval((g) => { g.restart(0) }); await s.run(0.5); assert.deepEqual(await count(), [rain, rain], 'in a new scene it rains once, not twice')
  assert.deepEqual((await s.errors(true)).filter((e) => !/card was lost/.test(e)), []); await s.close()
})
test('mistakes in a swarm say how to mend them', async () => {
  const s = await play(`const t = (l: any) => { try { g.fx.define('x', { layers: [l] }); return 'nothing' } catch (e: any) { return e.message } }
    g.state.log = [t({ swarm: 'sparks', count: 5 }), t({ swarm: 'leaf', mesh: 'leaf', count: 5 }), t({ swarm: 'drop', count: 5, land: { decal: 'splat' } }), t({ swarm: 'drop', count: 5, trail: { sprite: 'dot' } }), t({ sprite: 'drop', count: 5, land: 'ring' }), t({ swarm: 'drop', count: 5, land: 'splash' }), t({ swarm: 'star', count: 5, bounce: 0.3 })]`)
  const log = await s.eval((g) => g.state.log); [/no swarm of "sparks"[^]*"spark"/, /a swarm and a mesh/, /leaves nothing behind[^]*land: 'lie'/, /leaves nothing behind[^]*trail/, /only a swarm lands by a word[^]*swarm: 'drop'/, /land/, /^nothing$/].forEach((re, i) => assert.match(log[i], re)); for (const m of log.slice(0, 6)) assert.match(m, /Fix: /); await s.close()
})
test('what is thrown lies on what is seen: on the floor, on a box, and nowhere in between', async () => {
  const s = await play(`${PEEK}; g.sky({ time: 'noon', weather: 'clear', wind: 0 }); g.plane({ size: 40, pos: [0, 0, 0] }); g.box({ pos: [0, 0.5, 0], size: 1 }); g.camera.look([0, 2.6, -4.5], [0, 0.4, 0], 50)
    g.fx.define('chips', { layers: [{ swarm: 'shard', count: 600, shape: 'box', r: 1.2, h: 0.5, speed: [0, 1], life: 60, size: 0.02 }] }); g.fx('chips', [0, 1.4, 0])`, { sees: true, tool: { quality: 'high' }, page: small }); await s.run(0.5); await s.run(1.5); await s.run(1)
  const bits = await s.eval((g) => peek(g)), lie = bits.filter((b) => b.lies), floor = lie.filter((b) => Math.abs(b.y - 0.012) < 0.02), top = lie.filter((b) => Math.abs(b.y - 1.012) < 0.02); assert.ok(lie.length > 400, `${lie.length} lie`); assert.ok(top.length > 40, `${top.length} on the box`); assert.ok(top.every((b) => Math.abs(b.x) < 0.55 && Math.abs(b.z) < 0.55), 'on the box itself')
  assert.ok(floor.length + top.length > lie.length * 0.97, `${lie.length - floor.length - top.length} of ${lie.length} hang in the air`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('rain lands on a roof and leaves dry what is below it, and leaves are whirled up by whoever runs by', async () => {
  const s = await play(`${PEEK}; g.sky({ time: 'noon', weather: 'storm', wind: 0 }); g.plane({ size: 60 }); g.box({ pos: [0, 3, 4], size: [6, 0.2, 6], body: 'static' }); g.camera.look([0, 1.7, -5], [0, 1.5, 4], 60)`, { sees: true, tool: { quality: 'high' }, page: small }); for (let i = 0; i < 4; i++) await s.run(0.4)
  const bits = await s.eval((g) => peek(g)), in1 = (b) => Math.abs(b.x) < 2.4 && Math.abs(b.z - 4) < 2.4, under = bits.filter((b) => in1(b) && b.y < 2.8), roof = bits.filter((b) => in1(b) && b.rings && Math.abs(b.y - 3.1) < 0.06), street = bits.filter((b) => !in1(b) && b.rings && Math.abs(b.y) < 0.06)
  assert.ok(bits.length > 3000, `${bits.length} drops`); assert.ok(roof.length > 20, `${roof.length} on the roof`); assert.ok(street.length > 200, `${street.length} on the street`); assert.ok(under.length <= bits.length * 0.002, `${under.length} under the roof`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  const w = await play(`${PEEK}; g.sky({ time: 'noon', weather: 'clear', wind: 0 }); g.plane({ size: 60 }); g.camera.look([0, 4, -7], [0, 0, 1], 60); g.fx.define('litter', { layers: [{ swarm: 'leaf', count: 900, shape: 'box', r: 4, h: 0.3, life: 60 }] }); g.fx('litter', [0, 0.1, 0]); g.state.cart = g.box({ pos: [-9, 0.6, 0], size: [1.6, 1.2, 1], body: 'none' }); g.update((dt) => { const c = g.state.cart; c.vel.x = g.state.go ? 14 : 0; c.pos.x += c.vel.x * dt })`, { sees: true, tool: { quality: 'high' }, page: small }); for (let i = 0; i < 4; i++) await w.run(0.6)
  const up = async () => (await w.eval((g) => peek(g))).filter((b) => b.y > 0.35), before = (await up()).length; await w.eval((g) => { g.state.go = true }); for (let i = 0; i < 72; i++) await w.run(1 / 60); const now = await up(); assert.ok(before < 25, `${before} in the air before`); assert.ok(now.length > 50, `only ${now.length} fly up`); const beside = now.filter((b) => Math.abs(b.z) > 3).length; assert.ok(beside < now.length * 0.15, `${beside} of ${now.length} fly where it did not drive`); assert.deepEqual([...await w.errors(true), ...w.complaints], []); await w.close()
})
test('whoever takes one single picture in the rain, seconds after it began, sees it fall; from high above the drops are larger, as the room is that they fill', async () => {
  for (const [y, grow] of [[3, 1], [60, 3]]) {
    const s = await play(`${PEEK}; g.sky({ time: 12 }); g.plane({ size: 200 }); g.camera.follow([0, 0, 0], { mode: 'top', distance: ${y} }); g.after(0.1, () => g.sky.set({ weather: 'rain' }))`, { sees: true, page: small, tool: { quality: 'medium' } }); await s.run(4)
    const r = await s.eval(async (g) => { const all = await window.peek(g), { f } = g.fx.system.swarm.falls[0]; return { n: all.length, falls: all.filter((b) => !b.rings && !b.lies).length, grow: f.grow, box: f.box.y, focus: g.render.rigs[0].focus } }), at = `${y} m up: ${JSON.stringify(r)}`
    assert.ok(r.falls > 2000, at); assert.ok(y < 18 ? r.grow === 1 : r.grow > grow, at); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
