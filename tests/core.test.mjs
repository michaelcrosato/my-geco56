import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { play } from './harness.mjs'

test('bodies fall and land; the same seed plays out the same way', async () => {
  const code = `g.plane({ size: 40, mat: 'olive' }); for (let i = 0; i < 12; i++) g.box({ pos: [g.range(-1, 1), 3 + i * 1.2, g.range(-1, 1)], size: 0.8, body: 'dynamic', tag: 'crate' })`
  const pos = []
  for (let i = 0; i < 2; i++) { const s = await play(code); await s.run(4); pos.push(await s.eval((g) => g.all('crate').map((e) => [e.pos.x, e.pos.y, e.pos.z]))); assert.deepEqual(await s.errors(), []); await s.close() }
  assert.ok(pos[0].every((p) => p[1] > -0.2 && p[1] < 12)); assert.deepEqual(pos[0], pos[1])
})
test('what is made, seen by a ray and taken away before the first step does no harm', async () => {
  for (const end of ['a.remove()', 'a.body.sleep(); a.remove()', 'b.remove(); a.remove()']) {
    const s = await play(`const a = g.box({ pos: [0, 3, 0], body: 'dynamic' }), b = g.character('knight_m', { pos: [5, 0] }), c = g.box({ pos: [9, 3, 0], body: 'dynamic' }); g.state.seen = !!g.ray([0, 9, 0], [0, -1, 0]); ${end}; g.state.c = c; g.plane({ size: [60, 0, 60] })`)
    await s.run(1.5); assert.deepEqual(await s.eval((g) => [g.state.seen, g.state.c.pos.y < 1]), [true, true], end); assert.deepEqual(await s.errors(), [], end); await s.close()
  }
})
test('what is made and moved is found in the same step, and what stands still is not lost', async () => {
  const s = await play(`g.plane({ size: 200 }); g.box({ pos: [40, 0, 30], size: 2 }); g.state.lost = []; const down = (x: number, z: number) => g.physics.ray([x, 9, z], [0, -1, 0], { max: 20 })?.point.y ?? NaN; let n = 0
    g.update(() => { const x = (++n * 7) % 20, b = g.box({ pos: [0, 1, 0], body: 'dynamic' }); b.pos.set(x, 3, -5); const seen = [down(x, -5) - 3.5, down(40, 30) - 1, down(-60, 50)]; if (!seen.every((v) => Math.abs(v) < 0.6)) g.state.lost.push(seen.join()); b.remove() })`); await s.run(1); assert.deepEqual(await s.eval((g) => g.state.lost), []); assert.deepEqual(await s.errors(), []); await s.close()
})
test('where a mouse points a machine finds out for itself, and nothing of that is left in the physics or in the dice: they go on as on a machine on which nobody points', async () => {
  const at = async (local) => {
    const s = await play(`g.plane({ size: 90 }); const hero: any = g.add(new THREE.Object3D(), { pos: [0, 0, 0] }), w = g.physics.world as any, was = w.step.bind(w); let n = 0; w.step = (e: any) => { n++; return was(e) }; g.player.entity = hero; g.camera.follow(hero, 'third'); g.player.local = ${local}
      void (async () => { for (let i = 0; i < 12; i++) { await g.wait(0.08); g.box({ pos: [i, 1, 9], body: 'dynamic' }) } g.state.trace = [n, g.clock.tick, g.rng.next()] })()`, { live: true, blind: true })
    await s.page.waitForFunction(() => window.__geco.g.state.trace, null, { timeout: 60000 }); const trace = await s.eval((g) => g.state.trace); assert.deepEqual(await s.errors(), []); await s.close(); return trace
  }
  assert.deepEqual(await at(true), await at(false))
})
test('what pictures turn is measured as it was made, however many of them there were: by the hands of whoever uses it and by what it breaks into, the sails of a mill too; the picture is left as it was, and whoever rides on a thing is no part of it', async () => {
  const play = async (often) => {
    const s = await bare(`g.plane({ size: 90 }); const S: any = g.state, G = new THREE.Group(), part = (size: number, y: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial()); m.position.y = y; G.add(m); return m }; part(1, 0.5); const gem = S.$gem = part(0.4, 1.4), e = S.$e = g.add(G, { pos: [0, 5], body: 'static' }), h = S.$h = g.character('ranger_f', { pos: [0, 0], control: true, skills: true } as any)
      g.frame((dt) => { gem.position.set(Math.cos(g.time * 7) * 2, 1.4 + Math.sin(g.time * 5), 0); gem.rotation.y += dt * 9 }); g.use(e, { label: 'Pray', run: () => { S.n = (S.n ?? 0) + 1 } }); g.update(() => { const far = h.dist(e) > 1.3; g.player.input.set({ dir: { x: 0, z: far ? 1 : 0 }, press: !far && g.clock.tick % 50 === 0 ? ['interact'] : [] }) })
      const mill: any = g.prop('windmill', { pos: [30, 0] }); mill.spin(3); g.after(1, () => { g.shatter(mill); S.$bits = g.all('debris').map((b) => b.pos.toArray()) })`, { config: `controls: ['hero', 'interact', 'crouch']` })
    for (let i = 1; i <= 300; i++) { await s.tick(1); if (often && i % often === 0) s.g._frame(often / 60, 1 / often) } assert.deepEqual(s.errors(), []); return s
  }, end = async (often) => { const s = await play(often), { $h: h, $bits: bits, n } = s.g.state; await s.close(); assert.ok(n > 1 && bits.length > 5, `${n} prayers, ${bits.length} pieces`); return [h.pos.toArray(), h.yaw, bits] }
  const none = await end(0); assert.deepEqual(await end(1), none); assert.deepEqual(await end(3), none)
  const s = await play(1), { $e: e, $gem: gem } = s.g.state, tree = () => e._true((ob) => { let n = 0; ob.traverse(() => n++); return n }), all = tree(), was = [gem.rotation.y, gem.matrixWorld.toArray()]; assert.ok(was[0] > 9); e.attach(s.g.character('ranger_f', { pos: [9, 9] })); assert.equal(tree(), all); assert.equal(e.object.children.length, 3)
  assert.equal(e._true(() => gem.matrixWorld.elements[12]), 0); assert.deepEqual([gem.rotation.y, gem.matrixWorld.toArray()], was); await s.close()
})
test('whatever is made, moved and taken away in a step, questions of the physics are answered', async () => {
  const s = await play(`for (let i = 0; i < 9; i++) g.box({ pos: [i * 7 - 28, 0, (i * 13) % 40 - 20], size: 2 }); const l: any[] = []; g.state.blind = []; g.update(() => {
    for (let i = g.int(0, 4); i > 0; i--) { const k = g.int(0, 2); if (!k && l.length < 30) l.push(g.creature('pig', { pos: [g.range(-20, 20), 2, g.range(-20, 20)], physics: 'ball' })); else if (k === 1 && l.length) l.splice(g.int(0, l.length - 1), 1)[0].remove(); else if (l.length) g.pick(l).pos.x += g.range(-3, 3) }
    for (let i = 0; i < 9; i++) if (!g.physics.ray([i * 7 - 28, 60, (i * 13) % 40 - 20], [0, -1, 0], { max: 80 })) { g.state.blind.push(g.clock.tick); break } })`, { tool: { seed: 4 } })
  await s.eval(async () => { await window.__geco.tick(3000) }); assert.deepEqual(await s.eval((g) => g.state.blind), [], 'steps in which nothing was seen'); await s.close()
})
test('events, tags, timers, tweens and async code run in game time', async () => {
  const s = await play(`
    const log: string[] = (g.state.log = [])
    const a = g.box({ pos: [0, 1, 0], tag: 'door', hp: 10 })
    g.after(0.5, () => log.push('after'))
    g.on('hurt', 'door', (d: any, info: any) => log.push('hurt ' + info.amount))
    g.on('death', 'door', () => log.push('death'));
    (async () => { await g.wait(1); log.push('waited'); await g.tween(a.pos, { y: 4 }, 0.5); log.push('y' + a.pos.y); a.hurt(4); a.hurt(20); log.push('count' + g.count('door')) })()`)
  await s.run(2); assert.deepEqual(await s.eval((g) => g.state.log), ['after', 'waited', 'y4', 'hurt 4', 'hurt 20', 'death', 'count0']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('an error in game code is reported with its line and the game goes on', async () => {
  const s = await play(`g.box({ pos: [0, 1, 0], tag: 'a' })\ng.update(() => { if (g.time > 0.5) (undefined as any).boom() })`)
  await s.run(1.5); const e = await s.errors(); assert.equal(e.length, 1); assert.match(e[0], /main\.ts:4:/); assert.ok(await s.eval((g) => g.time) > 1.4); await s.close()
})
test('input can be played by code', async () => {
  const s = await play(`g.state.jumps = 0; g.update(() => { if (g.input.pressed('jump')) g.state.jumps++ })`, { config: `controls: ['jump']` })
  await s.eval((g) => g.input.set({ dir: { x: 0, z: 1 }, press: ['jump'] })); await s.run(0.5)
  assert.equal(await s.eval((g) => g.state.jumps), 1); assert.ok(await s.eval((g) => g.input.dir.z) > 0.98); await s.close()
})

test('[x, z] stands on top of thick ground, on the floor of a room and on a rock', async () => {
  const s = await play(`g.box({ pos: [0, -1, 0], size: [18, 2, 18] }); g.cylinder({ pos: [30, -3, 0], r: 6, h: 6 }); g.plane({ pos: [60, 0, 0], size: 20 }); g.box({ pos: [60, 3, 0], size: [8, 0.4, 8] }); g.ball({ pos: [66, 0.5, 6], r: 1.5 })`)
  const r = await s.eval((g) => [g.groundAt(3, 3), g.groundAt(31, 1), g.groundAt(60, 0), g.groundAt(66, 6)].map((v) => +v.toFixed(2))); assert.deepEqual(r, [0, 0, 0.01, 2]); await s.close()
})
test('a tween reports its progress under every name people try', async () => {
  const s = await play(`g.box({ pos: [0, 0, 0] }); g.state.n = [0, 0, 0]; const o = { x: 0 }; g.tween(o, { x: 1 }, 0.2, { step: () => { g.state.n[0]++ } }); g.tween(o, { x: 1 }, 0.2, { update: () => { g.state.n[1]++ } }); g.tween(o, { x: 1 }, 0.2, { onUpdate: () => { g.state.n[2]++ } })`)
  await s.run(0.5); const n = await s.eval((g) => g.state.n); assert.ok(n[0] > 8 && n[0] === n[1] && n[1] === n[2]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a body taken out by hand does not trouble the end of the scene', async () => {
  const s = await play(`const gate = g.box({ pos: [0, 1, 0], body: 'static' }), b = gate.body!; b.remove(); g.state.none = gate.body === undefined && b.colliders.length === 0 /* nobody who still holds it reaches into shapes that are gone */; b.remove(); gate.remove(); g.character('knight_m', { pos: [3, 0] })`)
  await s.run(0.2); assert.equal(await s.eval((g) => g.state.none), true); await s.eval(async (g) => { await g._enter('play', {}) }); await s.run(0.5); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('things with the same corners share what the physics makes of them, and so does the next scene; each stands where it was put, and what a whole scene has not asked for goes', async () => {
  const s = await play(`const { R } = g.physics, corners = new Float32Array([-1, 0, -1, 1, 0, -1, 0, 0, 1, 0, 1, 0]), order = new Uint32Array([0, 1, 3, 1, 2, 3, 2, 0, 3, 0, 2, 1])
    window.raw = (net, big = 1, flags) => { const v = corners.map((x) => x * big); return (net ? new R.TriMesh(v, order.slice(), flags) : new R.ConvexPolyhedron(v, null)).intoRaw() }
    window.look = () => [-6, 0, 6, 3].map((x) => { const h = g.physics.ray({ x, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, { max: 9 }); return h ? +h.dist.toFixed(3) : 0 }); window.put = (x) => g.physics.addWorld(R.ColliderDesc.trimesh(corners, order).setTranslation(x, 0, 0)); if (g.sceneParams?.bare) return
    for (const [x, d] of [[-6, R.ColliderDesc.trimesh(corners, order)], [0, R.ColliderDesc.trimesh(corners, order)], [6, R.ColliderDesc.convexHull(corners)]]) g.physics.addWorld(d.setTranslation(x, 0, 0))`)
  await s.run(0.1); assert.deepEqual(await s.eval(() => window.look()), [4, 4, 4, 0])
  assert.deepEqual(await s.eval((g) => { const { raw } = window, one = window.held = raw(true); return [raw(true) === one, raw(false) === raw(false), raw(false) === one, raw(true, 2) === one, raw(true, 1, g.physics.R.TriMeshFlags.FIX_INTERNAL_EDGES) === one] }), [true, true, false, false, false])
  await s.eval(async (g) => { await g._enter('play', {}) }); await s.run(0.1); assert.deepEqual(await s.eval(() => [window.look(), window.held === window.raw(true)]), [[4, 4, 4, 0], true])
  await s.eval(async (g) => { await g._enter('play', { bare: true }) }); await s.run(0.1); assert.deepEqual(await s.eval(() => [window.look(), !!window.held.__wbg_ptr]), [[0, 0, 0, 0], true]); await s.eval(async (g) => { await g._enter('play', { bare: true }) }); await s.run(0.1); assert.deepEqual(await s.eval(() => [!!window.held.__wbg_ptr, window.held === window.raw(true), !!window.raw(true).__wbg_ptr]), [false, false, true])
  // a scene that asks for more and more of them: what was asked for longest ago goes, and whoever stands there stands on
  assert.deepEqual(await s.eval(() => { const { raw } = window, first = raw(true); window.put(0); const again = raw(true, 2); let last; for (let i = 0; i < 1000; i++) { last = raw(true, 3 + i); if (i === 500) raw(true, 2) } return [first, again, last].map((x) => !!x.__wbg_ptr).concat(raw(true, 1002) === last) }), [false, true, true, true]); await s.run(0.1); assert.deepEqual(await s.eval(() => window.look()), [0, 4, 0, 0])
  assert.deepEqual(await s.errors(true), []); await s.close()
})
test('when the curtain opens for a player the game is a tenth of a second old, for its first steps take longest; not where it stands still, and tools see its first moment', async () => {
  const age = async (code, o) => { const s = await play(`g.on('fade', (way) => { if (way === 'in') window.age = g.time }); ${code}`, o), r = await s.eval(async (g, live) => { window.age = undefined; if (live) g.go('play', {}); else await g._enter('play', {}); while (window.age === undefined) await new Promise((r) => setTimeout(r, 10)); return window.age }, !!o); assert.deepEqual(await s.errors(true), []); await s.close(); return r }
  const lively = await age('', { live: true }); assert.ok(lively > 0.03 && lively < 0.101, `${lively} s`); assert.deepEqual([await age('g.speed = 0', { live: true }), await age('')], [0, 0])
})
test('what a plugin listens to from its install on stays when the scene changes; what a scene listens to ends with it', async () => {
  const s = await play(`import { game, type Plugin } from 'geco'
const heard: string[] = []; (window as any).heard = heard
const mine: Plugin = { name: 'mine', install(g) { g.on('ring', () => { heard.push('plugin') }); const off = g.on('ring', () => { heard.push('gone') }); off(); g.update(() => { (window as any).steps = ((window as any).steps ?? 0) + 1 }) } }
game({ title: 'Stays', plugins: [mine], play(g) { g.on('ring', () => { heard.push('scene') }) } })`)
  await s.eval(async (g) => { g.emit('ring'); await g._enter('play', {}); g.emit('ring'); window.steps = 0 }); await s.run(0.5)
  assert.deepEqual(await s.eval(() => window.heard), ['plugin', 'scene', 'plugin', 'scene']); assert.equal(await s.eval(() => window.steps), 30); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a part that a game brings itself may get something to do later, also at a moment at which it had nothing', async () => {
  const s = await play(`import { game, type Plugin } from 'geco'
const mine: Plugin = { name: 'mine' }; (window as any).mine = mine
game({ title: 'Later', plugins: [mine], play() {} })`)
  await s.run(0.2); await s.eval(() => { window.n = 0; window.mine.postTick = () => { window.n++ } }); await s.run(0.5); assert.equal(await s.eval(() => window.n), 30); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('what stands on something looks, points and turns as the world sees it, wherever that goes', async () => {
  const s = await play(`const boat = g.box({ size: [3, 1, 6], pos: [40, 0.5, 40], rot: Math.PI / 2, body: 'none' }), gun = g.state.gun = g.box({ size: 0.5, body: 'none' }); boat.attach(gun, [0, 1, 2])`)
  const r = await s.eval((g) => { const { gun } = g.state, l = (v) => [v.x, v.y, v.z].map((n) => Math.round(n * 100) / 100 + 0), out = [l(gun.place), l(gun.local(0, 0, 1)), l(gun.forward), l(gun.right), gun.sees([50, 40]), gun.sees([40, 50])]; gun.face([42, 60]); return [...out, l(gun.forward), l(gun.dirTo([42, 60]))] })
  assert.deepEqual(r, [[42, 1.5, 40], [43, 1.5, 40], [1, 0, 0], [0, 0, 1], true, false, [0, 0, 1], [0, 0, 1]]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a bench of the game\'s own on board is sat on where it stands, wherever the ship lies', async () => {
  const s = await bare(`g.plane({ size: 200 }); const box = (x: number, y: number, z: number) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshStandardMaterial()), ship = g.state.$ship = g.add(box(10, 0.4, 10), { pos: [50, 1, 30], rot: 1, body: 'kinematic' }), G = new THREE.Group(), seat = box(1.4, 0.45, 0.5); seat.position.y = 0.225; G.add(seat); const bench = ship.attach(g.add(G), [2, 0.2, 2])
    const h = g.state.$h = g.character('ranger_f', { pos: [0, 0], control: true, skills: true } as any); h.pos.copy(ship.local(2, 0.25, 0.9)); h.yaw = ship.yaw; h._snap(); g.use(bench, { label: 'Sit', run: () => {} }); g.update(() => g.player.input.set({ press: g.clock.tick === 30 ? ['interact'] : [] }))`, { config: `controls: ['hero', 'interact', 'crouch']` })
  await s.run(3); const { $h: h, $ship: ship } = s.g.state, at = h.place.clone().sub(ship.local(2, 0.2, 2)); assert.ok(at.length() < 0.8, `he sits ${at.length().toFixed(1)} m from it`); assert.deepEqual(s.errors(), []); await s.close()
})
test('a boat that has turned round can still roll', async () => {
  const s = await play(`const boat = g.box({ pos: [0, 1, 0], size: [1, 1, 3], rot: 2.6 }); g.frame(() => { boat.object.rotation.z = 0.2 }); g.state.up = () => new THREE.Vector3(0, 1, 0).applyQuaternion(boat.object.quaternion).y; g.state.yaw = () => boat.object.rotation.y`)
  await s.run(0.3); assert.ok(await s.eval((g) => g.state.up()) > 0.95); assert.ok(Math.abs(await s.eval((g) => g.state.yaw()) - 2.6) < 1e-3); await s.close()
})
test('speeds are vectors or lists, and nothing else moves a thing out of sight', async () => {
  const s = await play(`const c = g.creature('wolf', { pos: [0, 0] }), b = g.ball({ pos: [4, 2, 0], r: 0.4, body: 'dynamic' }), t = (f: () => void) => { try { f(); return '' } catch (e: any) { return e.message } }
    b.push([0, 5, 0]); c.launch([0, 6, 0]); g.state.v = [b.vel.y, c.vel.y]; g.state.e = [t(() => c.launch({ x: 1, y: NaN, z: 0 })), t(() => b.push(5 as any)), t(() => c.push([1, 2] as any))]`)
  const r = await s.eval((g) => [g.state.v, g.state.e]); assert.deepEqual(r[0], [5, 6]); for (const e of r[1]) assert.match(e, /speed in three directions.*\n {2}Fix: .*\[0, 8, 0\]/); await s.run(0.5); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('place, speed and size can be written like any value; what is no place says so, and the thing stays where it was', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); g.box({ pos: [5, 0.5, 5], size: [4, 1, 4], body: 'static' }); const b = g.state.b = g.box({ pos: [0, 3, 0], body: 'dynamic', tag: 'b' }), v = b.pos, h = g.state.h = g.character('ranger_f', { pos: [-5, 0] }); b.pos = [1, 2, 3]; b.vel = [0, 0, 2]; b.scale = 2; h.pos = [5, 5]; g.state.same = v === b.pos
    const say = (fn: () => void) => { try { fn(); return '' } catch (e: any) { return e.message } }; g.state.said = [() => { b.pos = 'there' as any }, () => { b.vel = 3 as any }, () => { b.scale = 'big' as any }, () => { b.scale = [1, 2] as any }].map(say); g.state.at = [...b.pos.toArray(), ...b.vel.toArray(), ...b.scale.toArray()]; b.pos = h; g.state.on = b.pos.y; b.pos = [1, 2, 3]`)
  const r = await s.eval((g) => ({ at: g.state.at, same: g.state.same, said: g.state.said, on: g.state.on, h: g.state.h.pos.y })); assert.deepEqual(r.at, [1, 2, 3, 0, 0, 2, 2, 2, 2]); assert.ok(r.same, 'it is still the same vector'); assert.ok(Math.abs(r.h - 1) < 0.02 && Math.abs(r.on - 1) < 0.02, 'two numbers are a place on the ground, or on what stands there; an entity is a place too')
  assert.match(r.said[0], /got there/); assert.match(r.said[1], /three directions/); assert.match(r.said[2], /Give one number/); assert.match(r.said[3], /Give one number/); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a call that is set like a value says so; a function may take its place', async () => {
  const s = await play(`const c: any = g.creature('cat', { pos: [0, 0] }), b: any = g.box({ pos: [3, 1] }), t = (f: () => void) => { try { f(); return '' } catch (e: any) { return e.message } }
    g.state.e = [t(() => { c.expression = 'joy' }), t(() => { b.tint = '#f00' })]; b.die = () => { g.state.own = 1 }; b.die(); c.expression('joy'); g.state.dist = b.dist([3, 1])`)
  const r = await s.eval((g) => [g.state.e, g.state.own, g.state.dist]); assert.match(r[0][0], /expression is a call, not a value\.\n {2}Fix: Write \.expression\('joy'\)/); assert.match(r[0][1], /tint is a call/); assert.equal(r[1], 1); assert.equal(r[2], 0); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the display keeps the time that is played, in many short runs as in one long one', async () => {
  const s = await play(`g.box({ pos: [0, 1] }); g.state.shown = 0; g.frame((dt) => { g.state.shown += dt })`), go = (sec, n) => s.eval(async (g, [sec, n]) => { const t = g.time, was = g.state.shown; for (let i = 0; i < n; i++) await window.__geco.run(sec); return (g.state.shown - was) / (g.time - t) }, [sec, n])
  for (const [sec, n] of [[0.05, 20], [1 / 60, 30], [1, 1], [0.1, 10]]) { const k = await go(sec, n); assert.ok(Math.abs(k - 1) < 0.07, `${n} runs of ${sec.toFixed(3)} s: shown ${k.toFixed(2)} of it`) } await s.close()
})

test('a device that is too slow for all steps of a picture plays more slowly instead of standing still', async () => {
  const s = await play(`g.state.n = 0; g.state.most = 0; g.update(() => { const end = performance.now() + g.state.ms; while (performance.now() < end); g.state.n++ }); g.frame(() => { g.state.most = Math.max(g.state.most, g.state.n); g.state.n = 0 }); g.state.ms = 0`, { live: true })
  const r = await s.eval(async (g) => { g.state.ms = 22; await new Promise((r) => setTimeout(r, 300)); g.state.most = 0; await new Promise((r) => setTimeout(r, 900)); const { most } = g.state; g.state.ms = 0; return most }); assert.ok(r >= 1 && r <= 2, `${r} steps in one picture`); await s.close()
})
test('after a step the physics does not go through all there is once more, and what has been taken away is in none of its lists', async () => {
  const s = await play(`g.plane({ size: 200 }); for (let i = 0; i < 40; i++) g.box({ pos: [i * 2 - 40, 3, 0], tag: 'box' })`)
  const r = await s.eval(async (g) => {
    const w = g.physics.world, all = () => [w.bodies.len(), w.bodies.map.len(), w.colliders.len(), w.colliders.map.len()]; let n = 0; await __geco.tick(2); for (const [set, k] of [[w.bodies, 'mapNewBodies'], [w.colliders, 'mapNewColliders']]) { const was = set[k]; set[k] = function (...a) { n++; return was.apply(this, a) } }
    const before = all(); await __geco.tick(20); g.all('box').slice(0, 10).forEach((e) => e.remove()); await __geco.tick(3); return { n, before, after: all() }
  }); assert.equal(r.n, 0); assert.deepEqual(r.after, r.before.map((x) => x - 10)); assert.equal(r.after[2], r.after[3]); assert.deepEqual(await s.errors(), [])
})
