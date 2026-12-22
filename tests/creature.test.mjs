import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const KIT = { imports: 'KINDS' }, floor = `g.plane({ size: 80, mat: 'olive' });`
const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not ${b} ± ${e}`)

test('every kind grows: feet on the ground, head at the asked height, within the triangle budget', async () => {
  const s = await play(`${floor} void KINDS; for (const [i, k] of Object.keys(KINDS).entries()) g.creature(k as any, { pos: [(i % 8) * 3, Math.floor(i / 8) * 3], tall: 1.5, tag: 'c' })`, { ...KIT, tool: { quality: 'high' } })
  await s.run(0.6); assert.deepEqual(await s.errors(true), [])
  const list = await s.eval((g) => g.all('c').map((c) => { const P = c._pose, r = c.plant.rig, sh = g.herd.shape(c.grown, 0); let lo = 9, hi = -9; for (let i = 0; i < sh.pos.length; i += 3) { lo = Math.min(lo, sh.pos[i + 1]); hi = Math.max(hi, sh.pos[i + 1]) } return { k: c.made.kind, tris: c.grown.tris, bones: r.name.length, lo, hi: hi / r.top, plan: c.made.look.plan, height: c.height, bad: P.out.some((x) => !Number.isFinite(x)) } }))
  assert.equal(list.length, 56)
  for (const c of list) { assert.ok(c.tris > 2500 && c.tris < 16000, `${c.k} has ${c.tris} triangles`); assert.ok(c.bones <= 48, `${c.k} has ${c.bones} bones`); assert.ok(c.hi > 0.97, `${c.k} is only ${c.hi} of its height`); if (!['fly', 'swim'].includes(c.plan)) assert.ok(Math.abs(c.lo) < 0.05, `${c.k} starts at ${c.lo}`); near(c.height, 1.5, 1e-6, c.k); assert.ok(!c.bad, `${c.k} has a broken pose`) }
  assert.ok(await s.eval((g) => g.render.gl.info.render.calls) < 40, 'one draw call for all'); await s.close()
})
test('mistakes say how to fix them', async () => {
  const s = await play(`const t = (f: () => any) => { try { const r = f(); if (r?.catch) r.catch((e: any) => g.state.e.push(e.message)); else g.state.e.push('no error') } catch (e: any) { g.state.e.push(e.message) } }; g.state.e = []
    t(() => g.creature('pandda' as any)); t(() => g.creature('cat', { colour: 'red' } as any)); t(() => g.creature('cat', { ears: 'elefant' as any })); t(() => g.creature({ legs: 3 })); t(() => g.creature('cat').play('atack')); t(() => g.creature('cat').expression('hapy')); t(() => g.creature('cat', { sizes: { head: -1 } })); t(() => g.creature('cat').move({ x: NaN, z: 1 })); t(() => g.creature('cat').socket('hed')); t(() => g.creature({ body: 'rund' as any }))`)
  await s.run(0.1); const e = await s.eval((g) => g.state.e), has = (i, ...w) => { for (const x of w) assert.ok(e[i].includes(x), `${i}: ${e[i]}`) }
  has(0, 'pandda', '"panda"'); has(1, 'colour', 'color'); has(2, 'elefant', 'elephant'); has(3, '3 legs', '0, 2, 4'); has(4, 'atack', '"attack"'); has(5, 'hapy', 'happy'); has(6, 'sizes.head'); has(7, 'NaN'); has(8, 'hed', 'head'); has(9, 'rund', 'round'); await s.close()
})
test('it walks, runs, stops, turns, jumps and lands', async () => {
  const s = await play(`${floor} const c = g.creature('fox', { pos: [0, 0], speed: 2, run: 5, jump: 1.2, tag: 'fox' }); g.state.log = []; c.on('jump', () => g.state.log.push('jump')); c.on('land', () => g.state.log.push('land')); c.on('step', () => g.state.steps = (g.state.steps ?? 0) + 1)`)
  const at = () => s.eval((g) => { const c = g.find('fox'); return { x: c.pos.x, y: c.pos.y, z: c.pos.z, v: Math.hypot(c.vel.x, c.vel.z), yaw: c.yaw, on: c.grounded } }), go = (x, z, r) => s.eval((g, a) => { g.find('fox').move({ x: a[0], z: a[1] }, a[2]) }, [x, z, r])
  await s.run(0.3); let a = await at(); assert.ok(a.on); near(a.y, 0, 0.03, 'height'); await go(1, 0, false); await s.run(1); a = await at(); near(a.v, 2, 0.1, 'walk'); near(a.yaw, Math.PI / 2, 0.05, 'yaw'); assert.ok(a.x > 1.5 && a.x < 2.1)
  await go(1, 0, true); await s.run(1); near((await at()).v, 5, 0.15, 'run'); await go(0, 0); await s.run(0.5); a = await at(); near(a.v, 0, 0.01, 'stop'); assert.ok(await s.eval((g) => g.state.steps) > 4)
  await s.eval((g) => { g.find('fox').jump() }); let top = 0; for (let i = 0; i < 24; i++) { await s.eval(() => window.__geco.tick(2)); top = Math.max(top, (await at()).y) } near(top, 1.2, 0.15, 'jump'); await s.run(0.4); assert.ok((await at()).on); assert.deepEqual(await s.eval((g) => g.state.log), ['jump', 'land']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('walls stop it, steps and slopes do not, platforms carry it', async () => {
  const s = await play(`${floor} g.box({ pos: [4, 1, 0], size: [0.5, 2, 6], mat: 'red' }); g.box({ pos: [0, 0.12, 5], size: [4, 0.24, 2] }); g.ramp({ pos: [-10, 1, 4], size: [3, 2, 5] })
    const lift = g.box({ pos: [-20, 0.25, 0], size: [3, 0.5, 3], body: 'kinematic' }); g.update(() => { lift.pos.x += 1 / 60; lift.pos.y = 0.25 + Math.min(1, g.time * 0.5) })
    const go = (k: any, pos: any, d: any) => { const c = g.creature(k, { pos, tag: 'c', speed: 3 }); c.move(d); return c }; go('cat', [0, 0], { x: 1, z: 0 }); go('dog', [0, 2.5], { x: 0, z: 1 }); go('pig', [-10, 0.6], { x: 0, z: 1 }); go('cow', [-20, 0.5, 0], null); g.state.top = 0; g.update(() => { g.state.top = Math.max(g.state.top, g.all('c')[1].pos.y) })`)
await s.run(1.6); const [cat, dog, pig, cow] = await s.eval((g) => g.all('c').map((c) => ({ x: c.pos.x, y: c.pos.y, z: c.pos.z })))
  assert.ok(cat.x < 3.75 && cat.x > 3, `wall ${cat.x}`); assert.ok(dog.z > 6 && await s.eval((g) => g.state.top) > 0.2, `step ${JSON.stringify(dog)}`); assert.ok(pig.y > 0.8, `slope ${JSON.stringify(pig)}`); near(cow.x, -18.4, 0.15, 'carried'); near(cow.y, 1.3, 0.1, 'lifted'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('moves report when they end, when they are replaced and what happens on the way', async () => {
  const s = await play(`${floor} const c = g.creature('bear', { pos: [0, 0], moves: { bob: { dur: 0.5, c: { y: '0 0 .5 .2 1 0' } } } }), log: any[] = (g.state.log = []), t = () => Math.round(g.time * 100) / 100; g.state.c = c; void c
    ;(async () => { log.push(['wave', await c.play('wave', { at: [[0.5, () => log.push(['mark', t()])]] }), t()]); const a = c.play('dance'); g.after(1, () => { c.play('bob') }); log.push(['dance', await a, t()]); log.push(['acting', c.acting]); await g.wait(1); log.push(['after', c.acting ?? 'nothing']) })()`)
  await s.run(5); const l = await s.eval((g) => g.state.log); assert.equal(l[0][0], 'mark'); near(l[0][1], 0.5, 0.04); assert.deepEqual(l[1].slice(0, 2), ['wave', true]); near(l[1][2], 1.4, 0.05); assert.deepEqual(l[2].slice(0, 2), ['dance', false]); assert.deepEqual(l[3], ['acting', 'bob']); assert.deepEqual(l[4], ['after', 'nothing']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('strikes land at the moment of the blow, spare friends, throw back, and kill', async () => {
  const s = await play(`${floor} const a = g.creature('dinosaur', { pos: [0, 0], team: 'a', hp: 50 }), b = g.creature('pig', { pos: [0, 1.9], team: 'b', hp: 20, tag: 'pig' }), f = g.creature('cat', { pos: [1, 1.2], team: 'a', hp: 20 }); g.state.o = { a, b, f }; g.state.log = []
    b.on('hurt', (h: any) => g.state.log.push(['hurt', h.amount, Math.round((g.time - 0.5) * 100) / 100])); b.on('death', () => g.state.log.push(['death'])); g.after(0.5, async () => { const h = await a.strike({ power: 12, push: 6 }); g.state.log.push(['hits', h.length]); await a.strike({ power: 12, range: 6 }) }); g.state.t = a.hitTime()`)
  await s.run(1.2); let l = await s.eval((g) => g.state.log); assert.equal(l[0][0], 'hurt'); near(l[0][2], await s.eval((g) => g.state.t), 0.04, 'moment'); assert.ok(await s.eval((g) => g.state.o.b.pos.z) > 2.15, 'thrown back'); assert.equal(await s.eval((g) => g.state.o.f.hp), 20)
  await s.run(1); l = await s.eval((g) => g.state.log.map((x) => x[0])); assert.deepEqual(l, ['hurt', 'hits', 'hurt', 'death']); await s.run(2); assert.equal(await s.eval((g) => g.count('pig')), 0); assert.equal(await s.eval((g) => g.entities.filter((e) => e.made?.kind === 'pig').length), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('balls bump each other and heavy ones win', async () => {
  const s = await play(`${floor} const a = g.creature('elephant', { pos: [-3, 0], physics: 'ball', mass: 200, tall: 1.2 }), b = g.creature('mouse', { pos: [0, 0], physics: 'ball', mass: 30, tall: 1 }); g.state.o = { a, b }; g.after(0.3, () => a.dash({ x: 1, z: 0 }, { speed: 9 })); g.update(() => { if (g.time > 0.3 && g.time < 0.8) a.move({ x: 1, z: 0 }, true); else a.move(null) })`)
  await s.run(1.5); const [a, b] = await s.eval((g) => [g.state.o.a, g.state.o.b].map((c) => [c.pos.x, c.pos.y, c.grounded])); assert.ok(b[0] > 2.2, `mouse went to ${b[0]}`); assert.ok(a[0] < b[0]); near(b[1], 0, 0.1, 'on the ground'); assert.ok(b[2]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('drawing never changes the rules: with and without frames, and twice, everybody ends up in the same place', async () => {
  const code = `${floor} g.box({ pos: [0, 1, 0], size: 2 }); const k = ['panda', 'slime', 'bee', 'crab', 'cow', 'frog', 'dragon', 'ghost'] as const; for (let i = 0; i < 16; i++) g.creature(k[i % 8], { pos: [g.range(-6, 6), g.range(-6, 6)], tag: 'c', hp: 30, team: i % 2 ? 'a' : 'b' })
    g.update(() => { for (const c of g.all('c')) { if (g.chance(0.02)) c.move(g.chance(0.3) ? null : { x: g.range(-1, 1), z: g.range(-1, 1) }, g.chance(0.5)); if (g.chance(0.005)) c.jump(); if (g.chance(0.005)) c.dash(); if (!c.acting && g.chance(0.02)) c.strike() } })`, out = []
  for (const draw of [true, false, true]) { const s = await play(code); if (draw) await s.run(6); else await s.eval(() => window.__geco.tick(360)); out.push(await s.eval((g) => g.all('c').map((c) => [c.made.kind, c.pos.x, c.pos.y, c.pos.z, c.hp, c._phase]))); assert.deepEqual(await s.errors(), []); await s.close() }
  assert.deepEqual(out[0], out[2]); assert.deepEqual(out[0], out[1])
})
test('looks can change, things can be held, scenes can restart, seeds repeat', async () => {
  const s = await play(`${floor} const c = g.creature('duck', { pos: [0, 0], tag: 'c', scale: 1.2 }); const hat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)); c.hold('right', hat); g.state.hat = hat; g.creature({ seed: 5 }, { pos: [2, 0], tag: 'n' }); g.creature({ seed: 5 }, { pos: [4, 0], tag: 'n' }); g.creature({ body: 'pear', eyes: 'big', eyeCount: 3, horns: 'ram', color: 'teal', legs: 4 }, { pos: [6, 0] })`)
  await s.run(0.3); const r = await s.eval((g) => { const c = g.find('c'), v = g.state.hat.getWorldPosition(c.pos.clone()); c.restyle({ color: 'gold', hat: 'crown' }); const m = c.still(), n = g.all('n').map((x) => JSON.stringify(x.made.look)); return { hand: [v.x, v.y, v.z], hat: c.made.look.hat, main: c.made.colors.main.getHexString(), still: m.geometry.attributes.position.count, same: n[0] === n[1], h: c.height, rows: g.herd.mesh.instanceCount } })
  assert.ok(Math.abs(r.hand[0]) > 0.1 && r.hand[1] > 0.1 && r.hand[1] < 1, JSON.stringify(r.hand)); assert.equal(r.hat, 'crown'); assert.equal(r.main, 'ffd700'); assert.ok(r.still > 500); assert.ok(r.same); near(r.h, 0.85 * 1.2, 1e-6); assert.equal(r.rows, 4)
  await s.eval((g) => { g.restart(0) }); await s.run(0.5); assert.equal(await s.eval((g) => g.herd.mesh.instanceCount), 4); assert.deepEqual(await s.errors(), []); await s.close()
})
test('portraits are pictures and leave the world alone; sizes, moods and hats change on the fly', async () => {
  const s = await play(`${floor} const c = g.creature('pig', { pos: [0, 0], tall: 1, tag: 'c' }), d = g.creature('cat', { pos: [3, 0], tag: 'd' }); d.emote('love', 0.6); g.after(0.2, () => { c.resize(2); c.wear('party') })`)
  await s.run(0.4); const before = await s.eval((g) => [g.entities.length, g.herd.mesh.instanceCount, g.render.pipeline.post.auto, g.scene.children.map((x) => x.visible).join()]), url = await s.eval((g) => [g.portrait('fox'), g.portrait('fox'), g.portrait({ seed: 9 }, { view: 'body', move: 'cheer', expression: 'joy' })]); assert.deepEqual(await s.eval((g) => [g.entities.length, g.herd.mesh.instanceCount, g.render.pipeline.post.auto, g.scene.children.map((x) => x.visible).join()]), before)
  for (const u of url) assert.match(u, /^data:image\/(webp|png);base64,.{800,}/); assert.equal(url[0], url[1]); assert.notEqual(url[0], url[2]); await s.run(1)
  const r = await s.eval((g) => { const c = g.find('c'), d = g.find('d'); return { h: c.height, r: c.r, top: c.body.colliders[0].halfHeight() + c.body.colliders[0].radius(), hat: c.made.look.hat, on: c.grounded, y: c.pos.y, act: d.acting ?? '', face: d._pose.faceName } }); assert.equal(r.h, 2); assert.ok(r.r > 0.5 && r.top > 0.9 && r.top < 1.05, JSON.stringify(r)); assert.equal(r.hat, 'party'); assert.ok(r.on); near(r.y, 0, 0.05); assert.equal(r.act, ''); assert.equal(r.face, 'neutral'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('it paddles where water is deep and walks out again', async () => {
  const s = await play(`${floor} (g as any).water = { height: (x: number) => x < 4 ? 2 : -9 }; const c = g.creature('dog', { pos: [0, 0], tag: 'c', speed: 3 }); g.after(1.5, () => c.move({ x: 1, z: 0 }))`)
  await s.run(1.4); const a = await s.eval((g) => { const c = g.find('c'); return [c.walker.swimming, c.pos.y + c.height] }); assert.ok(a[0]); assert.ok(a[1] > 2.1, `head at ${a[1]}`); await s.run(3); const b = await s.eval((g) => { const c = g.find('c'); return [c.walker.swimming, c.pos.x, c.pos.y, c.grounded] }); assert.ok(!b[0] && b[3] && b[1] > 4.5, JSON.stringify(b)); near(b[2], 0, 0.05); assert.deepEqual(await s.errors(), []); await s.close()
})
test('forty of them are cheap', async () => {
  const s = await play(`${floor} void KINDS; const k = Object.keys(KINDS); for (let i = 0; i < 40; i++) g.creature(k[i % k.length] as any, { pos: [(i % 8) * 2 - 8, Math.floor(i / 8) * 2 - 5], tag: 'c' }); g.update(() => { for (const c of g.all('c')) c.move({ x: Math.sin(g.time + c.id), z: Math.cos(g.time + c.id) }) }); g.camera.look([0, 12, 18], [0, 0, 0])`, { ...KIT, tool: { quality: 'high' } })
  await s.run(0.5); const ms = await s.eval(async (g) => { const f = g.plugins.find((p) => p.name === 'creature').frame, t = performance.now(); for (let i = 0; i < 120; i++) f(g, 1 / 60, 1); return (performance.now() - t) / 120 }); console.log(`40 creatures: ${ms.toFixed(2)} ms of animation per frame`); assert.ok(ms < 6, `${ms} ms`); await s.close()
})
