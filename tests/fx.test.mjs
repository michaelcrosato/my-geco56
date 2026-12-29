import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'

for (const look of ['natural', 'toon']) test(`every effect plays without a complaint in the ${look} look, and leaves nothing behind but what lies on the floor for a minute`, async () => {
  const s = await play(`g.plane({ size: 60 }); g.capsule({ pos: [0, 0.9, 0], h: 1.8, tag: 'dummy', body: 'none' }); g.camera.look([0, 4, -12], [0, 1, 0])`, { sees: true, config: `look: '${look}'`, tool: { quality: look === 'toon' ? 'low' : 'medium' /* where the card moves what is small */ } })
  const out = await s.eval(async (g) => {
    const quiet = [], sys = g.fx.system; await __geco.run(0.2)
    for (const n of g.fx.names()) {
      const a = g.fx(n, [0, 0.5, 0]), b = g.fx(n, g.find('dummy'), { scale: 1.4, color: '#40a0ff', amount: 0.5 }); await __geco.run(0.12)
      if (!sys.particles.n && !sys.bits.count && !sys.decals.list.length && !sys.ribbons.beams.length && !sys.swarm.count) quiet.push(n)
      a.stop(); b.stop(0.1)
    }
    await __geco.run(14)
    // Chips and stains of realistic bodies stay a while: they lie still, cost no light, and go by themselves.
    const lies = sys.live.map((e) => e.name ?? '').filter((n) => !/^(wound_\w+|blood|pool)$/.test(n)), air = sys.particles.n; await __geco.run(50)
    return { quiet, lies: [...new Set(lies)], air, names: g.fx.names().length, live: sys.live.length, particles: sys.particles.n, bits: sys.bits.count, swarm: sys.swarm.count, ribbons: sys.ribbons.trails.length + sys.ribbons.beams.length, lamps: g.render.lamps.length }
  })
  assert.deepEqual(out.quiet, []); assert.ok(out.names >= 60); assert.deepEqual({ ...out, quiet: 0, names: 0 }, { quiet: 0, lies: [], air: 0, names: 0, live: 0, particles: 0, bits: 0, swarm: 0, ribbons: 0, lamps: 0 })
  assert.deepEqual(await s.errors(true), []); assert.deepEqual(s.complaints, []); await s.close()
})
test('effects never touch the rules: the same game with and without them ends the same', async () => {
  const code = (fx) => `g.plane({ size: 40 }); for (let i = 0; i < 10; i++) g.box({ pos: [g.range(-1, 1), 2 + i * 1.1, g.range(-1, 1)], size: 0.8, body: 'dynamic', tag: 'crate' })
    g.state.log = []; g.every(0.1, () => { g.state.log.push(g.rng.next(), Math.random()); ${fx ? `const c = g.pick(g.all('crate')); g.fx('explosion', c.pos); g.fx('fire', c, { seconds: 0.2 }); g.decal('scorch', c.pos); g.ghost(c, { count: 2 }); g.beam([0, 5, 0], c, { kind: 'lightning' }); g.trail(c, { seconds: 0.2 }); g.shockwave(c.pos); g.flash('red', 0.3); g.shake(0.4); g.hitstop(0.05); g.slowmo(0.5, 0.2)` : `g.pick(g.all('crate'))`} })`
  const end = []; for (const fx of [true, false]) { const s = await play(code(fx)); await s.run(3); end.push(await s.eval((g) => ({ log: g.state.log, at: g.all('crate').map((e) => [e.pos.x, e.pos.y, e.pos.z]) }))); assert.deepEqual(await s.errors(), []); await s.close() }
  assert.deepEqual(end[0], end[1])
})
test('an explosion hurts less further away, spares friends and pushes things', async () => {
  const s = await play(`g.plane({ size: 40 }); const at = (x: number, o: any = {}) => g.box({ pos: [x, 0.5, 0], size: 0.8, hp: 100, ...o })
    g.state.a = at(1); g.state.b = at(3); g.state.c = at(9); g.state.d = at(-1.5, { team: 'us' }); g.state.me = at(-2.5, { team: 'us' }); g.state.e = at(-3.4, { hp: undefined, body: 'dynamic' })
    g.after(0.2, () => { g.state.hit = g.explode([0, 0.5, 0], { r: 4, damage: 60, from: g.state.me }).length })`)
  await s.run(0.25); const r = await s.eval((g) => ({ hit: g.state.hit, hp: ['a', 'b', 'c', 'd', 'me'].map((k) => g.state[k].hp), v: g.state.e.vel.x })); assert.deepEqual(await s.errors(), [])
  assert.ok(r.hp[0] < r.hp[1] && r.hp[1] < 100, JSON.stringify(r)); assert.deepEqual(r.hp.slice(2), [100, 100, 100]); assert.equal(r.hit, 3); assert.ok(r.v < -1); await s.close()
})
test('a telegraph resolves when it is full and knows who stands inside', async () => {
  const s = await play(`g.plane({ size: 40 }); for (const [x, z] of [[0, 3], [3, 0], [0, 7]]) g.ball({ pos: [x, 0.5, z], r: 0.3, tag: 'p', body: 'none' })
    const log: any = (g.state.log = {}), n = (t: any) => t.inside('p').map((e: any) => e.pos.x + ',' + e.pos.z).join(' ')
    for (const o of [{ shape: 'circle', at: [0, 0], size: 4 }, { shape: 'cone', at: [0, 0], dir: [0, 0, 1], size: 5, angle: 1 }, { shape: 'line', at: [0, 0], dir: [0, 0, 1], size: [1, 9] }, { shape: 'ring', at: [0, 0], size: 8, hole: 4 }] as any[]) (async () => { const t = g.telegraph({ ...o, seconds: 0.5 }); await t; log[o.shape] = [Math.round(g.time * 10) / 10, n(t)] })()
    const gone = g.telegraph({ at: [0, 0], seconds: 0.4 }); (async () => { await gone; log.gone = true })(); g.after(0.2, () => gone.cancel())`)
  await s.run(1); assert.deepEqual(await s.eval((g) => g.state.log), { circle: [0.5, '0,3 3,0'], cone: [0.5, '0,3'], line: [0.5, '0,3 0,7'], ring: [0.5, '0,7'] }); assert.deepEqual(await s.errors(), []); await s.close()
})
test('lasting effects follow, move and end; an effect ends with its entity', async () => {
  const s = await play(`g.plane({ size: 40 }); const e = g.state.e = g.ball({ pos: [0, 1, 0], r: 0.3, body: 'none' }); g.state.f = g.fx('fire', [0, 0.5, 0], { on: e }); g.state.t = g.trail(e, { width: 0.2 }); g.state.s = g.fx('smoke', [5, 0, 5], { seconds: 0.5 }); g.update((dt) => { e.pos.x += 2 * dt })`)
  await s.run(1); const a = await s.eval((g) => ({ x: g.state.f.pos.x, y: g.state.f.pos.y, ex: g.state.e.pos.x, on: g.state.f.alive, knots: g.state.t._knots.length })); assert.ok(Math.abs(a.x - a.ex) < 0.05 && Math.abs(a.y - 1.5) < 0.05 && a.on && a.knots > 5, JSON.stringify(a))
  await s.eval((g) => g.state.e.remove()); await s.run(6); assert.deepEqual(await s.eval((g) => [g.state.f.alive, g.state.s.alive, g.state.t.alive, g.fx.system.particles.n, g.render.lamps.length]), [false, false, false, 0, 0]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a swing follows the blade that is held, and ends when it stops', async () => {
  const s = await play(`g.plane({ size: 40 }); const who: any = g.capsule({ pos: [0, 0.9, 0], h: 1.8, body: 'none' }), arm = new THREE.Group(), sword = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.1).translate(0, 0.5, 0)); arm.position.y = 0.5; sword.position.z = 0.6; sword.rotation.x = 1.57; arm.add(sword); who.object.add(arm)
    who.holding = (side: string) => side === 'right' ? sword : undefined; g.state.t = g.trail(who, { kind: 'swing' }); g.update((dt) => { if (g.time < 0.25) arm.rotation.y += 14 * dt }); g.trail(g.box({ pos: [5, 0.5, 0], body: 'none' }), { kind: 'swing' })`)
  await s.run(0.2); const a = await s.eval((g) => ({ knots: g.state.t._knots.length, reach: Math.hypot(g.state.t._knots[0].b.x, g.state.t._knots[0].b.z), arcs: g.fx.system.live.filter((e) => e.name === 'swing').length })); assert.ok(a.knots > 4 && a.reach > 1.6 && a.reach < 2 && a.arcs === 1, JSON.stringify(a))
  await s.run(0.8); assert.equal(await s.eval((g) => g.fx.system.ribbons.trails.length), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('slow motion and frozen instants change the pace and give it back', async () => {
  const s = await play(`g.state.on = true`, { live: true }), look = () => s.eval((g) => [g.time, g.speed]), rest = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f) => { for (let i = 0; i < 100; i++) { const v = await look(); if (f(v)) return v; await rest(50) } return look() }
  await until(([t]) => t > 0.3); await s.eval((g) => g.slowmo(0.2, 0.6)); assert.ok((await until(([, v]) => v < 0.5))[1] < 0.5); assert.equal((await until(([, v]) => v === 1))[1], 1)
  assert.equal(await s.eval((g) => { g.speed = 2; g.hitstop(0.3); return g.speed }), 0); assert.equal((await until(([, v]) => v > 0))[1], 2); const a = (await look())[0]; assert.ok((await until(([t]) => t > a))[0] > a); assert.deepEqual(await s.errors(), []); await s.close()
})
test('your own effects, and mistakes that say how to fix them', async () => {
  const s = await play(`g.plane({ size: 40 }); const t = (f: () => void) => { try { f(); return 'nothing' } catch (e: any) { return e.message } }
    g.fx.define('bubble_pop', { color: 'pink', layers: [{ sprite: 'bubble', count: 8, speed: 2, size: [0.2, 0.4], end: { sprite: 'ring', size: [0.1, 0.5], life: 0.2 } }, { mesh: 'gem', count: 3, speed: 3 }] }); g.fx('bubble_pop', [0, 1, 0])
    const blue = g.fx.recipe('fire'); blue.color = 'blue'; g.fx.define('blue_fire', blue); g.fx('blue_fire', [2, 0])
    g.state.log = [t(() => g.fx('explosoin' as any, [0, 0, 0])), t(() => g.fx('fire', undefined as any)), t(() => g.fx('fire', [0, 0], { size: 2 } as any)), t(() => g.fx.define('x', { layers: [{ sprite: 'pufff' }] })), t(() => g.fx.define('x', { layers: [{ sprite: 'puff', speeed: 2 } as any] })), t(() => g.fx.define('x', { layers: [] })), t(() => g.decal('scorhc', [0, 0])), t(() => g.telegraph({} as any)), t(() => g.trail(5 as any)), t(() => g.slowmo(0))]`)
  await s.run(1); const log = await s.eval((g) => g.state.log); [/Did you mean "explosion"/, /not told where/, /unknown option "size"[\s\S]*scale/, /no sprite called "pufff"[\s\S]*"puff"/, /unknown option "speeed"[\s\S]*speed/, /no layers/, /"scorch"/, /not told where/, /something that moves/, /not possible/].forEach((re, i) => assert.match(log[i], re)); for (const m of log) assert.match(m, /Fix: /)
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('nothing raises dust under water: in the shallows it splashes, on the bank, on a jetty and deep down it does not', async () => {
  const s = await play(`g.plane({ size: 60, pos: [0, -0.4, 0] }); g.box({ size: [2, 0.2, 2], pos: [6, 0.6, 0], body: 'static' }); g.water({ level: 0, kind: 'lake' }); g.camera.look([0, 4, -12], [0, 0, 0])
    g.fx.define('soot', { wet: ['paddle', 2], layers: [{ sprite: 'puff', count: 2, speed: 1 }] }); const t = (f: () => void) => { try { f(); return 'nothing' } catch (e: any) { return e.message } }, who = (e: any) => [e.name, +e.scale.toFixed(2), Math.round(e.pos.y * 5) / 5 + 0].join(' ') /* a lake has small waves */
    g.after(0.2, () => { g.state.log = [g.fx('land', [0, -0.4, 0]), g.fx('slam', [2, -0.4, 0], { scale: 0.5, color: 'red' }), g.fx('soot', [4, -0.4, 0]), g.fx('land', [6, 0.7, 0]), g.fx('land', [0, -5, 0]), g.fx('explosion', [0, -0.4, 3])].map(who); g.state.said = t(() => g.fx.define('y', { wet: ['plash', 1], layers: [{ sprite: 'puff', count: 1 }] })) })`, { sees: true })
  await s.run(0.6); const { log, said } = await s.eval((g) => ({ log: g.state.log, said: g.state.said }))
  assert.deepEqual(log.slice(0, 5), ['splash 0.5 0', 'splash 0.65 0', 'paddle 2 0', 'land 1 0.8', 'land 1 -5']); assert.match(log[5], /^explosion/); assert.match(said, /"plash"[\s\S]*Fix: Did you mean "splash"/); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the guide names every effect and marks the lasting ones', async () => {
  const s = await play(''), all = await s.eval((g) => Object.fromEntries(g.fx.names().map((n) => [n, !!g.fx.recipe(n).loop]))); await s.close()
  const table = fs.readFileSync(new URL('../docs/fx.md', import.meta.url), 'utf8').split('|---|---|\n')[1].split('\n\n')[0].split('\n').flatMap((row) => row.split('|')[2].trim().split(' '))
  assert.deepEqual(table.sort(), Object.entries(all).map(([n, lasts]) => n + (lasts ? '∞' : '')).sort(), 'Correct the table in docs/fx.md.')
})
test('five thousand particles and as many small bits stay within a handful of draw calls', async () => {
  const s = await play(`g.plane({ size: 60 }); g.camera.look([0, 8, -22], [0, 1, 6])`, { sees: true, tool: { quality: 'high' } })
  const r = await s.eval(async (g) => {
    const names = ['fire', 'smoke', 'steam', 'snow', 'fountain', 'poison'], P = g.fx.system.particles; for (let k = 0; P.n < 5000 && k < 260; k++) { g.fx(names[k % 6], [(k % 9) * 3 - 12, 0, Math.floor(k / 9) * 3], { amount: 2, loop: true /* all of them are to stay */ }); if (k % 3 === 2) await __geco.run(0.4) }
    g.fx('explosion', [0, 0, 0]); g.trail(() => [Math.sin(g.time * 5), 2, 0]); await __geco.run(0.2); const late = g.render.pipeline.late, count = () => { __geco.draw(); return g.render.info.calls }, all = count(); late.visible = false; const calls = all - count(); late.visible = true; return { live: P.n, bits: g.fx.system.swarm.count, calls }
  })
  assert.ok(r.live >= 4500 && r.bits >= 5000 && r.calls >= 2 && r.calls <= 8 /* one of them the flames of all fires that are far off */, JSON.stringify(r)); assert.deepEqual(s.complaints, []); await s.close()
})
test('smoke, fire, marks and beams are drawn with WebGL2 as with WebGPU', async () => {
  const out = [], apart = (a, b) => a.reduce((n, x, i) => n + Math.abs(x - b[i]), 0) / a.length; for (const webgl of [false, true]) {
    const s = await play(`g.sky({ time: 'afternoon', weather: 'clear' }); g.plane({ size: 40, mat: '#808080' }); g.camera.look([0, 2, -7], [0, 1, 0]); g.render.pipeline.post.grain = 0`, { sees: true, page: { width: 240, height: 135 }, tool: { webgl } }), look = async () => { await s.run(0.25); return s.eval(async (g) => Array.from((await g.render.pixels()).data).filter((_, i) => i % 4 < 3)) }
    const bare = await look(); await s.eval((g) => { g.fx('smoke', [-2, 0, 0]); g.fx('fire', [2, 0, 0]); g.fx('explosion', [0, 0.5, 0]); g.decal('circle', [0, 0, -3], { size: 2, rot: 0 }); g.beam([-3, 2.4, 0], [3, 2.4, 0], { seconds: 0 }) }); const now = await look()
    assert.ok(apart(bare, now) > 8, `with ${webgl ? 'WebGL2' : 'WebGPU'} hardly anything is seen (${apart(bare, now)})`); out.push(now); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  }
  assert.ok(apart(...out) < 3, `apart ${apart(...out)}`)
})
test('after-images of people glow in their colour: no black holes, no glare', async () => {
  const sharp = (await import('sharp')).default, raw = async (s) => (await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer())
  for (const who of ['toy_knight', 'ranger_f']) {
    const s = await play(`g.box({ size: [30, 1, 30], pos: [0, -0.5, 0], mat: '#8a8f98' }); const c = g.character('${who}', { pos: [0, 0], rot: 0.6 }); g.camera.look([0, 1.4, 4], [0, 0.9, 0]); g.state.go = () => { c.pos.x = 1.1; g.ghost(c, { color: '#20d8ff', seconds: 60 }) }; g.state.back = () => { c.pos.x = -1.1 }`, { tool: { quality: 'medium' }, page: { width: 1280, height: 720 }, sees: true })
    await s.run(0.5); await s.eval((g) => g.state.back()); await s.run(0.1); const a = await raw(s); await s.eval((g) => g.state.go()); await s.run(0.1); await s.eval((g) => g.state.back()); await s.run(0.1); const b = await raw(s)
    // The right half shows the empty floor before, and only the after-image now.
    let black = 0, white = 0, blue = 0; for (let y = 0; y < 720; y++) for (let x = 680; x < 1280; x++) { const i = (y * 1280 + x) * 3, d = b[i + 2] - a[i + 2], sum = b[i] + b[i + 1] + b[i + 2], was = a[i] + a[i + 1] + a[i + 2]; if (sum < was * 0.55) black++; if (sum > 740 && was < 700) white++; if (d > 12 && b[i + 2] > b[i]) blue++ }
    assert.ok(blue > 6000, `${who}: the after-image is hardly there (${blue})`); assert.ok(black < 200, `${who}: ${black} black pixels`); assert.ok(white < 400, `${who}: ${white} glaring pixels`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('an own effect of rates without an end is reported once, and not when its length is known', async () => {
  const s = await play(`g.plane({ size: 20 }); const L = [{ sprite: 'puff', rate: 20, size: 0.3 }]; g.fx.define('a', { loop: true, layers: L }); g.fx.define('b', { seconds: 2, layers: L }); g.fx.define('c', { layers: [...L, { sprite: 'puff', count: 4 }] }); g.fx.define('d', { layers: L })
    for (const n of ['a', 'b', 'c']) g.fx(n, [0, 1, 0]); g.fx('d', [0, 1, 0], { loop: true }); g.fx('d', [0, 1, 0], { seconds: 1 }); g.state.go = () => { g.fx('d', [0, 1, 0]); g.fx('d', [0, 1, 0]) }`)
  await s.run(0.5); assert.deepEqual(await s.errors(true), []); await s.eval((g) => g.state.go()); const told = await s.errors(true); assert.equal(told.length, 1); assert.match(told[0], /ends after half a second[^]*loop: true/); await s.close()
})
test('a picture for own effects is not taken for an effect', async () => {
  const s = await play(`g.fx('glint', [0, 1, 0])`); const e = (await s.errors()).join(' '); assert.match(e, /"glint" is a picture for effects of your own/); assert.match(e, /g\.fx\.define\('my_glint'/); await s.close()
})

test('the first shot, chip and streak of a scene need no shader that was not made ready with it', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [40, 1, 40], body: 'static' }); const h = g.character('ranger_f', { pos: [0, 0], control: true, camera: 'first' }); h.arm({ kind: 'pistol', ammo: 20 }); g.state.h = h; g.box({ pos: [0, 4], size: 2, body: 'static' })`, { live: true, config: `controls: ['fire']` })
  await s.page.waitForFunction(() => window.__geco?.g?.time > 0.3); const late = await s.eval(async (g) => {
    const made = () => g.render.gpu.names(), was = made(); g.input.set({ press: ['fire'] }); g.fx('explosion', [2, 0.5, 4]); g.fx('coins', [1, 0.5, 4]); g.fx('confetti', [1, 0.5, 4]); g.telegraph({ at: [1, 3] }); g.shoot({ pos: [0, 1, 1], dir: { x: 0, y: 0, z: 1 }, speed: 20 })
    const t = g.time; await new Promise((r) => { const f = () => g.time > t + 0.6 ? r() : requestAnimationFrame(f); f() }); return made().slice(was.length)
  }); assert.deepEqual(late, []); await s.close()
})
test('an effect goes out once, also where time stands still, and takes its light and its sparks along when it is put out', async () => {
  const s = await play(`g.plane({ size: 60 }); g.camera.look([0, 4, -12], [0, 1, 0])`, { tool: { quality: 'high' } }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const { particles: P } = g.fx.system, seen = (n) => { for (let i = 0; i < n; i++) __geco.draw(1 / 60); return P.n }, ball = (x) => g.ball({ pos: [x, 0.3, 0], r: 0.3, body: 'none' }), r = {}
    g.paused = true; g.fx('explosion', [0, 0.5, 0]); r.paused = [seen(1), seen(20)]; g.paused = false; await __geco.run(8)
    g.speed = 0; g.fx('explosion', [0, 0.5, 0]); r.still = [seen(1), seen(20)]; g.speed = 1; await __geco.run(8)
    const a = g.fx('fire', [0, 0, 0]); await __geco.run(1); const lit = a._lamp.power; a.stop(); await __geco.run(0.8); r.lamp = (a._lamp?.power ?? 0) / lit; await __geco.run(8)
    const b = g.fx('fire', ball(0)); await __geco.run(1); b.stop(0.2); await __geco.run(0.4); const c = g.fx('fire', ball(9)); __geco.draw(1 / 60)
    r.place = b._slot === c._slot && !b.alive; r.old = [...Array(P.n).keys()].filter((i) => P.d[i * 20] < 5).length; return r
  })
  assert.ok(r.paused[0] > 20 && r.still[0] > 20, JSON.stringify(r)); assert.equal(r.paused[1], r.paused[0]); assert.equal(r.still[1], r.still[0]); assert.ok(r.lamp < 0.1, `the light of a fire that is out: ${r.lamp}`); assert.deepEqual([r.place, r.old], [true, 0], 'sparks of the fire before'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a fire is heard by whoever comes near, goes on where it is carried, and a blow far from the first player looks and sounds the same to the second', async () => {
  const s = await play(`g.plane({ size: 900 }); for (const p of g.players) { const h: any = p.entity = g.add(new THREE.Object3D(), { pos: [p.index * 300, 0, 0] }); p.camera.follow(h, 'third') } g.state.fire = g.fx('fire', [0, 0, 160])`, { config: `controls: ['jump'], players: { min: 2, max: 2, split: true }`, tool: { quality: 'high' } }); await s.run(0.5)
  const r = await s.eval(async (g) => {
    const { fire } = g.state, on = () => (fire._sound?.emitter?.heard ?? 0) > 0, r = { far: on() }, [one, two] = g.players, blow = (x) => { const n = g.audio.log.length, was = g.fx.system.particles.n; g.fx('hit', [x, 1, 2]); __geco.draw(1 / 60); return [g.audio.log.length > n, g.fx.system.particles.n - was] }
    one.entity.pos.z = 158; await __geco.run(1.5); r.near = on(); fire.pos.x = 7; await __geco.run(0.1); r.carried = fire._sound?.emitter.pos.x; one.entity.pos.z = -60; await __geco.run(2.5); r.left = on(); one.entity.pos.z = 158; await __geco.run(1.5); r.back = on(); fire.stop(); await __geco.run(1); r.out = on(); r.first = blow(one.entity.pos.x); await __geco.run(2); r.second = blow(two.entity.pos.x); return r
  })
  assert.deepEqual([r.far, r.near, Math.round(r.carried), r.left, r.back, r.out], [false, true, 7, false, true, false], JSON.stringify(r)); assert.ok(r.second[0] && r.second[1] >= 5, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('what happens to somebody who rides is seen and heard where they sit', async () => {
  const s = await play(`g.plane({ size: 300 }); const cart = g.box({ pos: [90, 1, 40] }); cart.attach(g.capsule({ h: 1.8, body: 'none', tag: 'man' }), [0, 1, 0]); g.camera.look([90, 4, 30], [90, 1, 40])`); await s.run(0.2)
  const r = await s.eval((g) => { const man = g.find('man'), { particles: P } = g.fx.system, off = (x, z) => Math.hypot(x - 90, z - 40); g.fx('hit', man); g.sfx('coin', { at: man }); __geco.draw(1 / 60); const h = g.audio.log.find((x) => x.name === 'coin'); return { seen: P.n, far: Math.max(...[...Array(P.n).keys()].map((i) => off(P.d[i * 20], P.d[i * 20 + 2]))), lost: h.lost ?? '', at: off(h.at[0], h.at[2]) } })
  assert.ok(r.seen > 3 && r.far < 4 && r.at < 0.5 && !r.lost, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
  // Marks go along with them, and a warning round them means the ground they are over.
  const m = await play(`g.plane({ size: 300 }); const cart = g.state.cart = g.box({ pos: [90, 1, 40] }), man: any = g.capsule({ h: 1.8, body: 'none', tag: 'man' }); cart.attach(man, [0, 1, 0]); g.state.d = [g.decal('scorch', man, { on: man }), g.decal('scorch', [92, 40], { on: man })]; g.state.t = g.telegraph({ shape: 'circle', on: man, size: 3, seconds: 9 })`)
  assert.deepEqual(await m.eval(async (g) => { const { cart, d, t } = g.state, at = (p) => [Math.round(p.x), Math.round(p.z)]; await __geco.run(0.1); __geco.draw(); const was = [...d, t._decal].map((x) => at(x.pos)); cart.pos.x = 60; await __geco.run(0.1); __geco.draw(); return [was, [...d, t._decal].map((x) => at(x.pos)), t.has([61, 40]), t.has([0, 0])] }), [[[90, 40], [92, 40], [90, 40]], [[60, 40], [62, 40], [60, 40]], true, false]); await m.close()
})
test('what burns on somebody burns where he is, also where nobody sees his body: on one who looks out of his own eyes, and on one behind him', async () => {
  const s = await play(`g.plane({ size: 200 }); g.state.all = [g.character('ranger_f', { pos: [0, 0], control: true, camera: 'first' }), g.character('knight_m', { pos: [0, -30] })]`); await s.run(0.4)
  const far = await s.eval(async (g) => { const out = [], P = g.fx.system.particles; for (const e of g.state.all) { e.pos.x += 25; e._snap(); await __geco.run(0.1); const f = g.fx('burn', e); await __geco.run(0.3); let off = 0; for (let i = 0; i < P.n; i++) off = Math.max(off, Math.hypot(P.d[i * 20] - e.pos.x, P.d[i * 20 + 2] - e.pos.z)); out.push([P.n > 5, Math.round(off)]); f.stop(); await __geco.run(4) } return out })
  assert.ok(far.every(([some, off]) => some && off < 3), JSON.stringify(far)); assert.deepEqual(await s.errors(true), []); await s.close()
})
