// Vehicles, tracks and races: driven by code, measured, and compared with what the docs promise.
import assert from 'node:assert/strict'
import path from 'node:path'
import { bare } from '../tools/bare.mjs'
import { esbuild } from '../tools/bundle.mjs'
import { test } from './part.mjs'
import { play } from './harness.mjs'

const small = { page: { width: 320, height: 180 } }, floor = `g.plane({ size: [4000, 0, 4000], mat: '#889988' })`
const clean = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }

test('every kind that drives gets to its top speed in time, stays level and stops', async () => {
  const s = await play(`${floor}
    const kinds = ['kart', 'car', 'racer', 'truck', 'buggy', 'bike', 'hover', 'board', 'tank'] as const
    g.state.v = kinds.map((k, i) => g.vehicle(k, { pos: [(i - 4) * 12, 0, -1500], driver: false }))`, small)
  const rows = await s.eval(async (g) => {
    const V = g.state.v, out = V.map((v) => ({ kind: v.kind, top: v.tune.speed, accel: v.tune.accel, when: Infinity, low: 1, max: 0, x: v.pos.x })); let t = 0; for (const v of V) v.drive({ gas: 1 })
    for (let i = 0; i < 720; i++) { await window.__geco.tick(1); t += 1 / 60; V.forEach((v, k) => { const o = out[k]; o.max = Math.max(o.max, v.speed); o.low = Math.min(o.low, v.up.y); if (v.speed > v.tune.speed * 0.95) o.when = Math.min(o.when, t) }) }
    V.forEach((v, k) => { out[k].drift = Math.abs(v.pos.x - out[k].x); out[k].y = v.pos.y; v.drive({ gas: 0, brake: 1 }) }); await window.__geco.tick(30); for (const v of V) v.drive({ brake: v.speed > 1 ? 1 : 0 }); await window.__geco.tick(30); V.forEach((v, k) => { out[k].slower = v.speed }); return out
  })
  for (const r of rows) {
    assert.ok(r.max > r.top * 0.97 && r.max < r.top * 1.03, `${r.kind} reached ${r.max.toFixed(1)} of ${r.top}`); assert.ok(r.when < r.accel * 1.5, `${r.kind} took ${r.when.toFixed(1)} s, its table says ${r.accel}`)
    assert.ok(r.low > 0.98 && Math.abs(r.y) < 0.7 && r.drift < 0.5, `${r.kind} left its line: ${JSON.stringify(r)}`); assert.ok(r.slower < r.top * 0.75, `${r.kind} brakes`)
  }
  await clean(s)
})

test('a drift locks its direction, charges in three stages and pays out a boost', async () => {
  const s = await play(`${floor}\n const v = g.state.v = g.vehicle('kart', { pos: [0, 0] }); g.state.ev = [] as string[]; for (const e of ['hop', 'drift', 'charge', 'miniturbo', 'boost']) v.on(e, (i: any) => g.state.ev.push(e + (i?.level ?? '')))`, small)
  const r = await s.eval(async (g) => {
    const v = g.state.v, T = (n) => window.__geco.tick(n), radius = async (steer) => { v.drive({ steer }); await T(40); const a = Math.atan2(v.vel.x, v.vel.z); await T(30); let d = Math.atan2(v.vel.x, v.vel.z) - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return v.vel.length() * 0.5 / Math.abs(d) }
    v.drive({ gas: 1 }); await T(200); v.drive({ steer: 1, drift: true }); await T(20); const dir = v.drifting, tight = await radius(1), wide = await radius(-1), still = v.drifting; v.drive({ steer: 1 }); await T(170); const level = v.level, slip = Math.abs(v.slip); v.drive({ drift: false, steer: 0 }); let fast = 0; for (let i = 0; i < 60; i++) { await T(1); fast = Math.max(fast, v.speed) } return { dir, still, tight, wide, level, slip, fast, top: v.tune.speed, ev: g.state.ev }
  })
  assert.equal(r.dir, 1); assert.equal(r.still, 1); assert.equal(r.level, 3); assert.ok(r.tight < 20 && r.wide > r.tight * 2, `radius ${r.tight.toFixed(0)} m tight, ${r.wide.toFixed(0)} m wide`); assert.ok(r.slip > 0.4, `slides at ${r.slip}`)
  assert.ok(r.fast > r.top * 1.15, `boosted to ${r.fast}`); for (const e of ['hop', 'drift', 'charge1', 'charge2', 'charge3', 'miniturbo3', 'boost']) assert.ok(r.ev.includes(e), `no ${e} in ${r.ev}`)
  await clean(s)
})

test('walls are glanced off, square hits come free by themselves, and weight wins a shove', async () => {
  const s = await play(`${floor}\n g.box({ pos: [0, 1, 200], size: [600, 2, 1] }); g.state.v = g.vehicle('kart', { pos: [0, 0] }); g.state.k = g.vehicle('kart', { pos: [300, 0] }); g.state.t = g.vehicle('truck', { pos: [330, 0] })`, small)
  const run = (deg) => s.eval(async (g, a) => { const v = g.state.v, yaw = (90 - a) * Math.PI / 180; v.reset([-Math.sin(yaw) * 40, 0, 198 - Math.cos(yaw) * 40], yaw); v.pos.y = 0.02; v.vel.set(Math.sin(yaw) * 28, 0, Math.cos(yaw) * 28); v.drive({ gas: 1, steer: 0 }); let low = 99; for (let i = 0; i < 300; i++) { await window.__geco.tick(1); if (i > 60) low = Math.min(low, v.vel.length()) } return { low, end: v.vel.length(), z: v.pos.z } }, deg)
  const soft = await run(12), hard = await run(90); assert.ok(soft.low > 25, `a 12 degree graze keeps ${soft.low.toFixed(1)} m/s`); assert.ok(hard.end > 18 && hard.z < 200, `five seconds after a square hit: ${hard.end.toFixed(1)} m/s`)
  const push = await s.eval(async (g) => { const { v, k, t } = g.state, out = []; for (const [o, x] of [[k, 300], [t, 330]]) { o.reset([x, 0, -100], 0); v.reset([x - 4.5, 0, -100], Math.PI / 2); o.drive({ gas: 0 }); v.drive({ gas: 1, steer: 0 }); v.pos.y = o.pos.y = 0.02; v.vel.set(12, 0, 0); await window.__geco.tick(60); out.push(Math.abs(o.pos.x - x)) } return out })
  assert.ok(push[0] > push[1] * 4, `kart shoved ${push[0].toFixed(2)} m, truck ${push[1].toFixed(2)} m`); await clean(s)
})

test('boats float, planes and helicopters fly, ships go where they look, riders get in and out', async () => {
  const s = await play(`${floor}\n const sea = (x: number, z: number) => x > 500 ? 3 + Math.sin(x * 0.2 + g.time) * 0.2 : -Infinity; (g as any).water = Object.assign(() => 0, { height: sea })
    const st = g.state; st.boat = g.vehicle('boat', { pos: [700, 3, 0] }); st.plane = g.vehicle('plane', { pos: [0, 60, 0] }); st.heli = g.vehicle('heli', { pos: [40, 20, 0] }); st.ship = g.vehicle('ship', { pos: [-40, 30, 0] }); st.car = g.vehicle('car', { pos: [0, 0, 50] }); st.man = g.box({ size: [0.5, 1.7, 0.5], pos: [3, 0.9, 50], body: 'dynamic', name: 'man' })`, small)
  const r = await s.eval(async (g) => {
    const st = g.state, T = (n) => window.__geco.tick(n); st.boat.drive({ gas: 1 }); st.plane.drive({ gas: 1 }); st.heli.drive({ gas: 1, lift: 1 }); st.ship.drive({ gas: 1 }); st.ship.aimYaw = 1.2; st.ship.aimPitch = -0.3; st.car.enter(st.man); await T(240)
    const inside = st.man.object.getWorldPosition(new g.scene.position.constructor()).distanceTo(st.car.pos), out = st.car.leave(), at = out.pos.distanceTo(st.car.pos), left = st.car.pos.clone(); await T(30); const was = st.man.pos.y; await T(150); st.rolled = st.car.pos.distanceTo(left)
    return { rolled: st.rolled, boat: [st.boat.speed, st.boat.pos.y], plane: [st.plane.speed, st.plane.pos.y, st.plane.up.y], heli: [st.heli.pos.y, st.heli.speed], ship: [st.ship.yaw, st.ship.speed, st.ship.pos.y], inside, at, stands: was, rider: st.car.rider === undefined }
  })
  assert.ok(r.boat[0] > 20 && Math.abs(r.boat[1] - 3) < 0.6, `boat ${r.boat}`); assert.ok(r.plane[0] > 45 && Math.abs(r.plane[1] - 60) < 14 && r.plane[2] > 0.95, `plane ${r.plane}`); assert.ok(r.heli[0] > 40 && r.heli[1] > 20, `heli ${r.heli}`)
  assert.ok(Math.abs(r.ship[0] - 1.2) < 0.1 && r.ship[1] > 50 && r.ship[2] > 60, `ship ${r.ship}`); assert.ok(r.inside < 1.5 && r.at < 3 && r.rider && r.stands > 0.5 && r.stands < 1.3, `rider ${JSON.stringify(r)}`); assert.ok(r.rolled < 0.3, `a car somebody got out of rolled ${r.rolled} m`); await clean(s)
})

test('whoever drives sits in one thing at a time, is put out of a wreck, and stands up where they should; nobody drives who is no longer there', async () => {
  const s = await play(`${floor}\n const S = g.state, hero: any = S.hero = g.creature('fox', { pos: [4, 4], control: true, hp: 100 }); S.log = []; for (const n of ['death', 'remove'] as const) hero.on(n, () => S.log.push(n)); [S.a, S.b, S.c] = [2, 9, 40].map((x) => g.vehicle('car', { pos: [x, 4], hp: 50 })); S.crab = g.actor('crab', { pos: [15, 4], step: (dt, _i, me) => { me.settle(dt) } })`, { ...small, config: `controls: { ...vehicleControls('car'), interact: true }`, imports: 'vehicleControls' })
  const r = await s.eval(async (g) => {
    const { hero, a, b, c, crab, log } = g.state, T = (n) => window.__geco.tick(n), who = () => [a, b, c, crab].map((x) => (x.rider === hero ? 'r' : '') + (x.player ? 'p' : '')).join('|') + (g.player.entity === hero ? ' hero' : ''), out = []; await T(5)
    a.enter(hero); b.enter(hero); out.push(who()); crab.enter(hero); out.push(who()); a.enter(hero); await T(20); a.hurt(80); await T(5); out.push(who(), g.entities.includes(hero), !!hero.parent, hero.dist([2, 4]) < 4, [...log])
    g.checkpoint([20, 20]); b.enter(hero); await T(5); hero.die(); await T(20); out.push(who()); g.respawn(hero); await T(2); out.push(hero.alive, !!hero.parent, hero.dist([20, 20]) < 0.5); c.enter(hero); await T(5); hero.remove(); await T(2); out.push(who()); return out
  })
  assert.deepEqual(r, ['|rp||', '|||rp', '||| hero', true, false, true, [], '||| hero', true, false, true, '|||']); await clean(s)
})

test('what drives between a chase camera and its own vehicle is seen through, whatever it is made of and with whoever sits in it', async () => {
  const s = await play(`${floor}\n const st = g.state; st.own = g.vehicle('kart', { pos: [0, 0] }); g.camera.follow(st.own, 'chase'); st.all = [g.vehicle('kart', { pos: [20, 0] }), g.vehicle('car', { body: 'real_sedan', pos: [30, 0] }), g.vehicle('low_car_police', { kind: 'car', pos: [40, 0] })]; for (const v of st.all) v.enter(g.character('ranger_f', { pos: [0, 9] }), false)`, small)
  await s.run(0.5); const r = await s.eval((g) => {
    const cam = g.render.rigs[0].three.position, there = (o) => { const l = new Set(); o.traverse((x) => { if (x.isMesh) l.add(x.paint?.there) }); return [...l] }, look = () => { g.render.draw(0); return [g.state.own, ...g.state.all].map((v) => [...there(v.rig.chassis), ...v.rider ? there(v.rider._ob) : []]) }
    const far = look(), near = g.state.all.map((v, i) => { const x = v._ob.position.x; v._ob.position.set(cam.x, 0, cam.z + 1.5); const l = look(); v._ob.position.x = x; return l[i + 1] }); return { far, near, own: look()[0], black: g.materials.paint(g.state.own._ob).flash.w }
  })
  for (const l of r.far) assert.ok(l.every((x) => x === 1), JSON.stringify(r.far)); for (const l of r.near) assert.ok(l.length > 1 && l.every((x) => x < 0.7 && x === l[0]), JSON.stringify(r.near)); assert.ok(r.own.every((x) => x === 1)); assert.equal(r.black, 0, 'nobody is struck')
  // In the dark each has a little light of its own, the one that the eye follows the most: red and black ones would be holes in a road of neon.
  const [day, night] = await s.eval(async (g) => { const fill = () => { g.render.draw(0); return [g.state.own, g.state.all[0]].map((v) => g.materials.paint(v._ob).fill) }, day = fill(); g.sky.set({ time: 'night' }, 0); await window.__geco.run(0.2); return [day, fill()] })
  assert.ok(day.every((x) => x < 0.02) && night[1] > 0.02 && night[0] > night[1] * 2, JSON.stringify([day, night])); await clean(s)
})

test('whoever is put back on the road blinks for a moment; at the start of a scene nobody has been, and all of everything is there', async () => {
  const s = await play(`g.plane({ size: 200 }); const kart = g.vehicle('kart', { control: true }), ship = g.vehicle('ship', { pos: [8, 6, 20] }), least = g.state.least = [1, 1]; g.state.all = [kart, ship]; g.on('view', () => { [kart, ship].forEach((v: any, i) => { least[i] = Math.min(least[i], v.paint.there) }) }); for (const v of [kart, ship]) v.reset()`)
  const seen = async (sec) => s.eval(async (g, sec) => { g.state.least.fill(1); for (let t = 0; t < sec; t += 0.05) { await __geco.run(0.05, false); __geco.draw(0.05) } return [...g.state.least] }, sec)
  assert.deepEqual(await seen(1.5), [1, 1]); await s.eval((g) => { g.state.all[0].reset() }); const [kart, ship] = await seen(1); assert.ok(kart < 0.6, `it blinks: ${kart}`); assert.equal(ship, 1); await seen(1); assert.deepEqual(await seen(0.5), [1, 1])
  await s.eval((g) => { g.state.all[1].safe = 9 }); assert.deepEqual(await seen(1), [1, 1], 'behind a title and after a win nothing can hurt it, and it does not blink for that'); await s.eval((g) => { g.state.all[0].spinOut(0.4) }); assert.ok((await seen(1.2))[0] < 0.6, 'whoever was hit does'); assert.deepEqual(await s.errors(), []); await s.close()
})

test('tracks know every place on them', async () => {
  const s = await play(`g.state.t = [g.track({ seed: 4, scenery: 0 }), g.track({ seed: 9, generate: { bridge: true, hills: 1.5 }, scenery: 0, shortcuts: 1 }), g.track({ points: [[-90, -40], [90, -50], [110, 60], [0, 20], [-100, 70]], width: 10, style: 'neon', scenery: 0 })]`, small)
  const r = await s.eval((g) => g.state.t.map((t) => { let worst = 0, bank = 0; for (let k = 0; k < 400; k++) { const u = k / 400, side = Math.sin(k * 1.7) * t.widthAt(u) * 0.45, a = t.at(u, side), n = t.nearest(a.pos, Math.floor(u * t.line.n)); let d = Math.abs(n.t - u); d = Math.min(d, 1 - d) * t.length; worst = Math.max(worst, d, Math.abs(n.side - side), Math.abs(t.level(n) - a.pos.y)); bank = Math.max(bank, Math.abs(a.bank)) } return { worst, bank, length: t.length, outline: t.outline.length, pads: t.pads.length, boxes: t.boxes.length } }))
  for (const t of r) { assert.ok(t.worst < 0.6, `off by ${t.worst.toFixed(2)} m`); assert.ok(t.length > 250 && t.outline > 50 && t.boxes > 4, JSON.stringify(t)) } await clean(s)
})

/** Hands every kart of a race to a computer driver and runs it to the end. Returns what happened. */
const finish = (s, seconds) => s.eval(async (g, seconds) => {
  const r = g.state.r, T = r.track, D = r.racers.find((x) => x.driver).driver.constructor, me = r.racers.find((x) => x.player), on_ = new Map(), o = { fell: 0, up: 1, fast: 0, rescues: 0, high: 0 }; if (me) { me.driver = new D(me.vehicle, T, { skill: 0.8, nerve: 0.5, lane: 0 }, 'me'); me.vehicle.player = undefined } g.on('rescue', () => o.rescues++)
  while (r.time < seconds && !r.racers.every((x) => x.done)) { await window.__geco.tick(1); for (const x of r.racers) { const v = x.vehicle, h = v.pos.y - T.level(v.near); const on = Math.abs(v.near.side) < T.width / 2 - 0.4; if (on && h < -0.6 && on_.get(x)) o.fell++; on_.set(x, on && h > -0.6); o.high = Math.max(o.high, h); o.up = Math.min(o.up, v.up.y); o.fast = Math.max(o.fast, v.vel.length()) } }
  return { ...o, time: r.time, done: r.racers.filter((x) => x.done).length, all: r.racers.length, places: r.racers.map((x) => x.place).sort((a, b) => a - b), laps: r.racers.map((x) => x.laps.length), times: r.order.map((x) => x.time) }
}, seconds)

for (const [name, track, race] of [
  ['a plain circuit', `{ seed: 1 }`, `{ laps: 2 }`], ['hills, a bridge, ramps and a shortcut', `{ seed: 9, generate: { bridge: true, hills: 1.5 }, ramps: 2, shortcuts: 1 }`, `{ laps: 2 }`],
  ['ice', `{ seed: 3, style: 'ice' }`, `{ laps: 1 }`], ['a small ring with a big field', `{ seed: 5, width: 11, generate: { length: 380, turns: 5 } }`, `{ laps: 3, racers: 12 }`],
]) test(`computer drivers finish on ${name}`, async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ ...${track}, scenery: 0 }), countdown: false, hud: false, ...${race} } as any)`, small), r = await finish(s, 150)
  assert.equal(r.done, r.all, `${r.done} of ${r.all} finished in ${r.time.toFixed(0)} s`); assert.equal(r.fell, 0, 'fell through the road'); assert.ok(r.rescues <= 1, `${r.rescues} had to be rescued`); assert.ok(r.up > 0.3, `tipped to ${r.up}`)
  assert.ok(r.places.every((p, i) => p === i + 1 || p === r.places[i - 1] /* who cannot be told apart shares a place */), `places ${r.places}`); assert.deepEqual(r.times, [...r.times].sort((a, b) => a - b)); await clean(s)
})

test('fast cars hold the road at 60 m/s and more', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ seed: 6, width: 20, scenery: 0, generate: { length: 2400, turns: 9, hills: 1.2 } }), kind: 'racer', racers: 6, laps: 1, countdown: false, hud: false, difficulty: 'hard' })`, small), r = await finish(s, 120)
  assert.equal(r.done, 6); assert.ok(r.fast > 60, `fastest ${r.fast.toFixed(0)} m/s`); assert.equal(r.fell, 0); assert.ok(r.high < 3, `flew ${r.high.toFixed(1)} m`); assert.ok(r.up > 0.6, `tipped to ${r.up}`); await clean(s)
})

test('the same race runs the same way every time, drawn or not', async () => {
  const run = async (draw) => { const s = await play(`g.state.r = g.race({ track: g.track({ seed: 2, ramps: 1, scenery: 0 }), countdown: false })`, { ...small, tool: { seed: 11 }, config: `controls: ['gas', 'drift', 'item']` }); const out = await s.eval(async (g, draw) => { g.input.set({ hold: ['gas'], move: [0.1, 0] }); for (let i = 0; i < 12; i++) draw ? await window.__geco.run(2) : await window.__geco.tick(120); return g.vehicles.map((v) => [v.pos.x, v.pos.y, v.pos.z, v.yaw, v.speed].join()).join('|') + g.state.r.order.map((r) => r.name).join() }, draw); await clean(s); return out }
  const a = await run(false), b = await run(true); assert.equal(a, b)
})

test('a race counts down, rewards timing, gives results, and a cup adds them up', async () => {
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Cup', controls: vehicleControls('kart', { item: true }), play(g) { const cup = g.cup({ races: ['asphalt', 'ice'], points: [10, 5, 1] }); g.state.cup = cup; g.state.r = g.race({ track: g.track({ style: cup.now, seed: 5, scenery: 0, generate: { length: 340, turns: 5 } }), laps: 1, racers: cup.racers ?? 4, cup }) } })`, small)
  const start = await s.eval(async (g) => { const r = g.state.r, me = r.of(); let moved = 0; while (r.time < -0.75) { await window.__geco.tick(1); moved = Math.max(moved, Math.hypot(me.vehicle.vel.x, me.vehicle.vel.z)) } g.input.set({ hold: ['gas'], move: [0, 0] }); while (r.state !== 'run') await window.__geco.tick(1); await window.__geco.tick(3); return { moved, boost: me.vehicle.boosting, name: me.name } })
  assert.ok(start.moved < 0.2, `held on the grid, moved at ${start.moved}`); assert.ok(start.boost > 1, `perfect start boosts for ${start.boost}`)
  const done = await finish(s, 60); assert.equal(done.done, 4); const next = await s.eval(async (g) => { for (let i = 0; i < 900 && g.state.r?.results.length !== 4; i++) await window.__geco.tick(1); const points = g.state.cup.standings.map((x) => x.points), mine = g.state.r.results.find((x) => x.player), cup = g.state.cup; for (let i = 0; i < 900 && (g.state.r === undefined || g.state.cup.index === 0); i++) await window.__geco.tick(1); await window.__geco.tick(40); return { points, mine: mine?.name, same: g.state.cup === cup, index: g.state.cup.index, style: g.state.r.track.styleName, me: g.state.r.of()?.name } })
  assert.deepEqual(next.points, [10, 5, 1, 0]); assert.equal(next.mine, start.name); assert.ok(next.same); assert.equal(next.index, 1); assert.equal(next.style, 'ice'); assert.equal(next.me, start.name, 'the player keeps their driver'); await clean(s)
})

test('all items work, shields stop a hit, and a game adds its own', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ seed: 1, scenery: 0 }), countdown: false, hud: false, items: { add: { frog: { label: 'Frog jump', use(race: any, racer: any) { racer.vehicle.jump(9) } }, boost: { label: 'Chilli' } } } })`, small)
  const r = await s.eval(async (g) => {
    const r = g.state.r, T = (n) => window.__geco.tick(n); await T(400); let me = r.order[4]; const out = { used: [], names: Object.keys(r.items.defs), label: r.items.defs.boost.label, art: !!r.items.defs.boost.art }
    for (const n of out.names) { me = r.order[r.order.length - 1]; me.star = me.shield = 0; me.vehicle.spinT = 0; r.items.give(me, n); await T(3); if (r.items.use(me)) out.used.push(n); await T(50) }
    const o = r.order.find((x) => x !== me); o.star = 0; o.vehicle.safe = 0; o.shield = 5; out.shielded = r.strike(o, { by: me }); out.left = o.shield; o.vehicle.safe = 0; out.hit = r.strike(o, { by: me }); out.spins = o.vehicle.spinning > 0; await T(200); out.after = o.vehicle.spinning; return out
  })
  assert.deepEqual(r.used, r.names); assert.ok(r.names.length === 11 && r.label === 'Chilli' && r.art); assert.equal(r.shielded, false); assert.equal(r.left, 0); assert.ok(r.hit && r.spins); assert.equal(r.after, 0); await clean(s)
})

test('whoever drives is where the car is: for signs on the screen, for the map, and for a beast that strikes in the middle of the world', async () => {
  const s = await play(`g.plane({ size: 300 }); const h = g.state.h = g.character('knight_m', { pos: [80, 40], control: true, hp: 100 }), v = g.state.v = g.vehicle('car', { pos: [82, 40] }); v.enter(h); g.state.bear = g.creature('bear', { pos: [0, -1.5], rot: 0, hp: 50 }); g.hud.marker([82, 60], { label: 'Mill', distance: true }); g.hud.minimap()`, { ...small, config: 'physics: true', sees: false })
  await s.run(0.5); const r = await s.eval(async (g) => { const { h, v, bear } = g.state; for (let i = 0; i < 4; i++) { bear.strike(); await __geco.run(0.7) } return { off: h.drawnAt.distanceTo(v._ob.position), within: Math.hypot(h.pos.x, h.pos.z), hp: h.hp, far: document.querySelector('.ui-mark')?.textContent } })
  assert.ok(r.within < 3 && r.off < 3, JSON.stringify(r)); assert.equal(r.hp, 100); assert.match(r.far, /(19|20|21) ?m/); await clean(s)
})

test('whoever sits in something is drawn there, wherever the middle of the world lies, and as finely as the nearest player wants it; from above nobody shines through their own car', async () => {
  const s = await play(`g.plane({ size: 400 }); g.box({ pos: [0, 5, 0], size: [16, 10, 16], body: 'static' }); const S = g.state, hero = S.hero = g.character('ranger_f', { pos: [58, 60], control: true }), kart = S.kart = g.vehicle('kart', { pos: [60, 60] }), raft = g.box({ pos: [66, 0.2, 67], size: [3, 0.4, 4], body: 'static' }), mate = S.mate = g.character('knight_m', { pos: [66, 67] }); kart.enter(hero); raft.attach(mate, [0, 0.2, 0])`, { ...small, sees: false, config: `players: { min: 1, max: 2, split: true }, controls: ['jump']` })
  const seen = async (...views) => { await s.eval((g, l) => { l.forEach(([from, to], i) => g.players[i].camera.look(from, to)) }, views); await s.run(0.1); return s.eval((g) => { __geco.draw(); return ['hero', 'mate'].map((k) => { const e = g.state[k]; let on = e.levels[e.lv].visible; for (let o = e._ob; o; o = o.parent) on &&= o.visible; return [on, Math.round(e.far / 10)] }) }) }
  assert.deepEqual(await seen([[55, 3, 55], [70, 0, 70]]), [[true, 1], [true, 2]], 'the middle of the world lies behind the eye'); assert.deepEqual(await seen([[70, 3, 70], [90, 0, 90]]), [[false, 1], [true, 1]], 'whoever is behind it costs nothing') // eight metres around it everybody is drawn: they throw shadows
  await s.eval((g) => { g.camera.follow(g.state.kart, 'top') }); await s.run(0.5); assert.equal(await s.eval((g) => { for (let i = 0; i < 60; i++) __geco.draw(1 / 60); return g.state.hero.veil.k }), 0)
  await s.eval((g) => { g.inputs.setPlayers(2); return g.restart(0) }); await s.run(0.3); assert.deepEqual((await seen([[-90, 3, -90], [0, 0, 0]], [[62, 3, 63], [66, 0, 67]]))[1], [true, 1], 'the second player stands beside him'); await clean(s)
})
test('whoever rides strikes, shoots, blocks and is struck where that is, and not in the middle of the world; at the wheel the buttons are not for fists; a car that the game itself calls player stays it', async () => {
  const s = await play(`g.plane({ size: 300 }); const S = g.state, hero = S.hero = g.character('ranger_f', { pos: [54, 0], control: true, hp: 100, fight: true }), car = S.car = g.vehicle('car', { pos: [56, 0], tag: ['player', 'mine'] }), foe = (at: any) => g.character('goblin', { pos: at, hp: 100, tag: 'enemy' }); S.kart = g.vehicle('kart', { pos: [70, 30] }); S.mid = foe([0.5, 1.2]); S.near = foe([58.6, 0.5]); S.log = []
    for (const k of ['mid', 'near']) S[k].on('hurt', () => S.log.push(k)); hero.on('hurt', (i: any) => S.log.push([i.dir.x, i.dir.z].map((v) => Math.round(v) + 0))); car.enter(hero); const ship = S.ship = g.box({ pos: [0, 40, 20], size: [4, 1, 4], body: 'static' }); S.gunner = g.character('knight_m', { pos: [9, 9], hp: 50, fight: true }); S.gun = g.box({ size: 0.4 }); ship.attach(S.gunner, [0, 0.5, 0]); ship.attach(S.gun, [1, 1, 0])`, { ...small, sees: false, config: `controls: ['attack', 'block', 'interact']` })
  await s.run(0.3); await s.eval((g) => { g.player.input.set({ press: ['attack'] }) }); await s.run(1); assert.deepEqual(await s.eval((g) => [g.state.log.splice(0), g.state.hero._fightT.comboAt]), [[], -9])
  await s.eval((g) => { g.state.hero.strike({ range: 3, arc: 6, damage: 5 }) }); await s.run(1); await s.eval((g) => { g.state.hero.hurt(5, { from: g.state.near }) }); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), ['near', [-1, 0]])
  assert.deepEqual(await s.eval((g) => ['gunner', 'gun'].map((k) => { const y = g.shoot({ from: g.state[k], dir: [0, 0, 1], speed: 9 }).pos.y; return y > 41 && y < 43 })), [true, true], 'high up on the ship'); await s.eval((g) => { const { gunner: e, near } = g.state; e.blocking = true; near.pos.set(0, 40.5, 23); near._snap(); e._fightT.blockAt = -9; e.stamina = e.maxStamina = 100; e.hurt(20, { from: near }) }); assert.ok(await s.eval((g) => g.state.gunner.hp) > 45, 'he saw it come')
  assert.deepEqual(await s.eval((g) => { const { car, kart } = g.state, was = [car.is('player'), kart.is('player')]; car.leave(); kart.control(g.player); const on = kart.is('player'); kart.control(false); return [was, car.is('player'), on, kart.is('player')] }), [[true, false], true, true, false]); await clean(s)
})
test('whoever drives is himself still, and not the car: days and checkpoints keep his health, his guns and his place, on the ground below if he flew; what lies on the road goes into his own pockets and bag, what heals heals him, and the night finds him beside his bed without the car', async () => {
  const s = await bare(`${floor}; const S: any = g.state; S.h = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }); S.h.arm('pistol'); S.flares = g.supply('flare', { count: 1, max: 5 }); S.bag = g.bag({ slots: 2, bar: 2, items: { bread: { label: 'Bread', heals: 30, stack: 2 }, log: { label: 'Log', icon: 'log', stack: 3 } }, start: { bread: 2 } }); S.car = g.vehicle('car', { pos: [300, 200] }); S.plane = g.vehicle('plane', { pos: [320, 200] }); S.bed = g.box({ pos: [-9, 0.3, 4], size: [1, 0.6, 2], body: 'static' }); S.fire = g.rest([0, 20], { lit: true, foes: false, upgrades: [{ id: 'heart', run: (who: any, level: number) => { who.maxHp = 100 + 25 * level } }] }); S.days = g.days({ music: false, report: false, seasons: false, bed: S.bed })`, { config: `controls: ['hero', 'bag', 'interact', 'fire', 'flare', 'gas']` })
  const { h, flares, bag, car, plane, bed, fire, days } = s.g.state, g = s.g, near = (e, x, z, r = 3) => Math.hypot(e.place.x - x, e.place.z - z) < r, note = () => JSON.parse(JSON.stringify(g.save.$days)); await s.run(0.3); h.arm('shotgun'); flares.give(2); car.enter(h); await s.run(0.3); h.hp = 72; assert.equal(g.player.entity, car)
  // What he finds and uses on the way is his.
  flares.drop([300, 200], 2); await s.run(0.5); assert.equal(flares.of(h), 5); assert.equal(flares.count, 5); bag.use(0); assert.equal(h.hp, 100); h.hp = 72; assert.equal(bag.give(h, { log: 9 }), 6); await s.run(0.3); const logs = g.entities.filter((e) => e.data.pickup); assert.ok(logs.length && logs.every((e) => near(e, 300, 200, 6)), 'what finds no room lies beside the car')
  fire.mend(h); assert.equal(h.hp, 100, 'a rest heals him'); g.state.upgrades = { heart: 1 }; g.emit('resume', 'Road'); assert.deepEqual([h.maxHp, car.maxHp], [125, 0], 'what he has bought makes him stronger'); h.maxHp = 100; g.state.upgrades = {}; h.hp = 72; g.checkpoint('Road'); await s.run(0.3); const P = JSON.parse(JSON.stringify(g.save.$point)); assert.deepEqual([P.who[0].hp, P.who[0].guns.map((x) => x.kind), P.who[0].pocket.flare, P.at.map(Math.round)], [72, ['pistol', 'shotgun'], 5, [300, 0, 200]])
  days.saves(); const N = note(); assert.deepEqual([N.who[0].hp, N.who[0].at.map(Math.round)], [72, [300, 0, 200]]); car.leave(); assert.equal(flares.count, 5); h.pos.set(0, 0.05, 0); h.hp = 9; days.resumes(N); assert.equal(h.hp, 72); assert.ok(near(h, 300, 200)); N.who[0].hp = 0; h.hp = 100; days.resumes(N); assert.equal(h.hp, 100, 'kept by an earlier version: the health of the car')
  plane.enter(h); plane.pos.set(900, 150, 900); plane.vel.set(0, 0, 50); plane._snap(); await s.run(0.5); days.saves(); const F = note(); plane.leave(); days.resumes(F); assert.ok(near(h, 900, 925, 10) && h.pos.y < 0.1, `he stands on the ground below: ${h.pos.toArray()}`)
  car.enter(h); h.hp = 20; days.hour = 25.99; for (let i = 0; i < 20 && days.day < 2; i++) await s.run(0.5); await s.run(1); assert.deepEqual([days.day, h.parent, h.hp, g.player.entity === h], [2, undefined, 100, true]); assert.ok(h.dist(bed) < 2 && near(car, 300, 200), 'he wakes beside his bed, and the car is where he left it'); assert.deepEqual(s.errors(), []); await s.close()
})
test('a parked car switches its motor off once, and on again when somebody drives it', async () => {
  const s = await play(`g.plane({ size: 60 }); g.state.cars = [0, 1, 2].map((i) => g.vehicle('car', { pos: [i * 5, 0] })); g.state.n = 0; const { engine } = g.audio; g.audio.engine = (...a: any[]) => { g.state.n++; return (engine as any).apply(g.audio, a) }`, { ...small, config: 'physics: true' }), made = () => s.eval((g) => [g.state.n, g.audio.mixer.engines.size])
  await s.run(8); assert.deepEqual(await made(), [3, 0]); await s.eval((g) => { g.state.cars[1].drive({ gas: 1 }) }); await s.run(1); assert.deepEqual(await made(), [4, 1]); await clean(s)
})

test('mistakes say how to fix them', async () => {
  const s = await play(`g.state.x = 1`, { ...small, config: 'physics: true' })
  const said = await s.eval((g) => { const say = (f) => { try { f(); return 'no error' } catch (e) { return e.message } }; return { kind: say(() => g.vehicle('kartt')), speed: say(() => g.vehicle('kart', { speeed: 3 })), style: say(() => g.vehicleModel({ kind: 'kart', style: 'bolted' })), points: say(() => g.track({ points: [[0, 0]] })), track: say(() => g.track({ style: 'asphallt' })), laps: say(() => g.race({ track: g.track({ seed: 1, scenery: 0 }), laps: 0 })), item: say(() => g.race({ track: g.track({ seed: 1, scenery: 0 }), items: { only: ['banana'] } })), cup: say(() => g.cup({ races: [] })) } })
  assert.match(said.kind, /Did you mean "kart"/); assert.match(said.speed, /speed/); assert.match(said.style, /bolt/); assert.match(said.points, /at least 3/); assert.match(said.track, /asphalt/); assert.match(said.laps, /from 1 up/); assert.match(said.item, /add/); assert.match(said.cup, /asphalt/); await s.close()
})

test('two that differ only in their number share a body: the second is what it would have been if it had been built by itself', async () => {
  const ROOT = path.resolve(import.meta.dirname, '..'), built = await esbuild({ stdin: { contents: "export { atDetail, renumber, Shop } from './engine/kit/garage/bodyshop'; export { SHAPES } from './engine/kit/garage/shapes'", resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'silent' })
  const { atDetail, renumber, Shop, SHAPES } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64')), make = (maker, number, driver, k) => atDetail(k, () => { const s = new Shop(), what = maker(s, { number, driver }); return { g: s.geometry(), marks: s.marks, what: JSON.stringify([what, s.bones]) } })
  const told = (g) => ({ ...Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array.constructor.name, a.itemSize, a.normalized, Buffer.from(a.array.buffer).toString('base64')]])), index: Buffer.from(g.index.array.buffer).toString('base64'), box: g.boundingBox, ball: g.boundingSphere }); let numbered = 0, all = 0
  for (const [kind, styles] of Object.entries(SHAPES)) for (const [style, maker] of Object.entries(styles)) for (const k of [1, 0.28]) for (const [a, b] of [['7', '3'], ['12', '90'], ['4x', '5x'], ['', '']]) {
    const one = make(maker, a, 'racer', k), two = make(maker, b, 'racer', k), taken = renumber(one.g, one.marks, b), name = `${kind} ${style} ${a} → ${b} at ${k}`
    assert.equal(one.what, two.what, name); assert.deepEqual(Object.keys(taken.attributes), Object.keys(two.g.attributes)); const x = told(taken), y = told(two.g); for (const key in y) assert.ok(typeof y[key] === 'string' ? x[key] === y[key] : JSON.stringify(x[key]) === JSON.stringify(y[key]), `${name}: ${key}`); all++; if (one.marks.length) { numbered++; assert.notEqual(told(one.g).uv[3], y.uv[3], name) }
  }
  assert.ok(numbered > 60 && all > numbered, `${numbered} of ${all}`)
})
