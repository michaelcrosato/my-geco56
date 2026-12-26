// Fighting in the air and in space: how craft fly, what weapons do, how pilots behave, and what is drawn.
import assert from 'node:assert/strict'
import { test } from './part.mjs'
import { play } from './harness.mjs'

const small = { page: { width: 480, height: 270 } }, SHIP = { ...small, imports: 'flightControls, vehicleControls, VEHICLES', config: `controls: flightControls('ship', { order: true })` }
const clean = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }

test('a drift keeps the course while the nose turns, a roll slips aside and lets shots through', async () => {
  const s = await play(`g.sky({ space: true }); const v = g.state.v = g.vehicle('ship', { pos: [0, 0, 0], hp: 50, cruise: 1 }); v.vel.set(0, 0, 70); g.state.gun = g.vehicle('ship', { pos: [0, 0, 400], team: 'red' })`, SHIP)
  const r = await s.eval(async (g) => {
    const v = g.state.v, T = (n) => window.__geco.tick(n), way = () => Math.atan2(v.vel.x, v.vel.z), out = {}; v.drive({ gas: 1 }); await T(30); v.aimYaw = 1.5; v.drive({ drift: true }); await T(60); out.nose = v.yaw; out.course = way(); out.sliding = v.sliding
    v.drive({ drift: false }); await T(70); out.after = way(); const x = v.pos.clone(); out.rolled = v.dodge(1); await T(12); g.shoot({ from: g.state.gun, pos: v.center.add({ x: 0, y: 8, z: 0 }), dir: { x: v.vel.x / 60 / 8, y: -1, z: v.vel.z / 60 / 8 }, speed: 480, sfx: false, damage: 10 }); await T(4); out.hp = v.hp; out.again = v.dodge(1); void x
    await T(120); g.shoot({ from: g.state.gun, pos: v.center.add({ x: 0, y: 8, z: 0 }), dir: { x: v.vel.x / 480, y: -1, z: v.vel.z / 480 }, speed: 480, sfx: false, damage: 10 }); await T(6); out.hurt = v.hp; return out
  })
  assert.ok(r.nose > 1.2, `the nose came round to ${r.nose}`); assert.ok(Math.abs(r.course) < 0.1, `the course bent to ${r.course}`); assert.ok(r.sliding > 0.9); assert.ok(r.after > 1.1, `it takes hold again: ${r.after}`)
  assert.equal(r.rolled, true); assert.equal(r.again, false, 'no second roll at once'); assert.equal(r.hp, 50, 'shots pass while it rolls'); assert.equal(r.hurt, 40, 'and hit when it does not'); await clean(s)
})

test('guns lead, missiles lock and follow, shields take hits first and fill up again', async () => {
  const s = await play(`g.sky({ space: true }); const st = g.state; st.me = g.vehicle('ship', { control: true, arms: ['pulse', 'cannon', 'missile'], team: 'blue', cruise: 0 }); st.foe = g.vehicle('ship', { pos: [60, 10, 220], team: 'red', hp: 100, shield: 20 }); st.foe.vel.set(-30, 0, 0); st.foe.update = () => { if (st.go) st.foe.vel.set(-30, 0, 0) }; st.ev = []; for (const e of ['locked', 'draw', 'overheat']) st.me.on(e, () => st.ev.push(e))`, SHIP)
  const r = await s.eval(async (g) => {
    const st = g.state, me = st.me, foe = st.foe, T = (n) => window.__geco.tick(n), out = {}, p = g.player, aim = () => { const L = me.leadOf(foe).sub(me.center).normalize(); p.input.set({ yaw: Math.atan2(L.x, L.z), pitch: -Math.asin(L.y) }) }; st.go = true
    for (let i = 0; i < 70; i++) { aim(); await T(1) } out.target = me.target === foe; out.lock = me.lock; const was = foe.hp + foe.shield; for (let i = 0; i < 60; i++) { aim(); p.input.set({ hold: ['fire'] }); await T(1) } out.gun = was - foe.hp - foe.shield; out.first = foe.shield
    p.input.set({ hold: [], press: ['missile'] }); await T(2); out.rack = me.arms[2].loaded; const h = foe.hp; out.hunted = foe._hunted.length; for (let i = 0; i < 200; i++) await T(1); out.missile = h - foe.hp; await T(420); out.shield = foe.shield
    p.input.set({ press: ['next'] }); await T(2); out.name = me.gun.name; for (let i = 0; i < 260; i++) { p.input.set({ hold: ['fire'] }); await T(1) } out.ev = st.ev; return out
  })
  assert.ok(r.target); assert.equal(r.lock, 1); assert.ok(r.gun >= 27, `seven shots a second took ${r.gun}`); assert.equal(r.first, 0); assert.equal(r.rack, 3); assert.equal(r.hunted, 1); assert.ok(r.missile > 20, `the missile took ${r.missile}`); assert.equal(r.shield, 20); assert.equal(r.name, 'Cannon')
  for (const e of ['locked', 'draw', 'overheat']) assert.ok(r.ev.includes(e), `no ${e}`); await clean(s)
})

test('pilots hunt, take turns, keep apart, stay near, and lose to a good player', async () => {
  const s = await play(`g.sky({ space: true }); const st = g.state; st.me = g.vehicle('ship', { control: true, arms: 'pulse', team: 'blue', hp: 100, shield: 60 }); st.fired = 0; for (let i = 0; i < 4; i++) g.vehicle('ship', { pos: [i * 25 - 40, 10, 330], rot: Math.PI, team: 'red', tag: 'enemy', hp: 40, brain: { kind: 'fighter', skill: 0.4 } }).on('fire', () => st.fired++)
    st.near = 99; st.most = 0; g.update(() => { const l = g.all('enemy'); for (const a of l) for (const b of l) if (a !== b) st.near = Math.min(st.near, a.pos.distanceTo(b.pos)); st.most = Math.max(st.most, l.filter((e: any) => e.brain.mem.turn).length) })`, SHIP)
  const r = await s.eval(async (g) => {
    const st = g.state, me = st.me; g.autopilot().skill = 0.9; let f; while (g.time < 120 && me.alive && g.count('enemy')) { if (!f?.alive) { f = g.nearest(me.pos, 'enemy'); g.autopilot().attack(f, { timeout: 300 }).catch(() => {}) } await window.__geco.tick(30) } return { left: g.count('enemy'), alive: me.alive, time: g.time, fired: st.fired, near: st.near, most: st.most, far: me.pos.length() }
  })
  assert.equal(r.left, 0, `${r.left} left after ${r.time} s`); assert.ok(r.alive); assert.ok(r.fired > 10, `they fired ${r.fired} times`); assert.ok(r.near > 3, `two came within ${r.near} m`); assert.ok(r.most <= 2, `${r.most} attacked at once`); assert.ok(r.far < 900, `the fight went ${r.far} m away`); await clean(s)
})

test('every kind of pilot does its work, wingmen take orders, planes stay out of the hills', async () => {
  const s = await play(`g.world({ biome: 'island', size: 300, trees: 0, grass: 0, details: 0, landmarks: false }); const st = g.state; st.me = g.vehicle('plane', { control: true, arms: 'cannon', team: 'blue', pos: [0, 120, 0], hp: 1e6 }); const big = g.vehicle(g.model((m) => { m.paint('#888', 'hull'); m.loft([[-30, 10, 8], [0, 14, 10], [30, 4, 4]], { square: 4 }) }), { kind: 'ship', pos: [0, 200, 300], team: 'blue', hp: 5000, speed: 4, brain: 'cruiser', name: 'big' })
    st.big = big; st.wing = g.vehicle('plane', { pos: [20, 120, -20], team: 'blue', brain: 'wingman' }); st.low = 99; for (const [i, kind] of (['fighter', 'bomber', 'sniper', 'drone', 'escort'] as const).entries()) st[kind] = g.vehicle(i === 1 || i === 2 || i === 3 ? 'ship' : 'plane', { pos: [i * 60 - 120, 150, 420], rot: Math.PI, team: 'red', hp: 1e6, brain: kind === 'bomber' ? { kind, foe: (e: any) => e === big } : kind }); g.update(() => { for (const v of g.vehicles) if (v.alive) st.low = Math.min(st.low, v.pos.y - (g.terrainHeight?.(v.pos.x, v.pos.z) ?? 0)) })
    st.hit = {}; g.on('incoming', (_e: any, i: any) => { const k = i.from?.brain?.kind; if (k) st.hit[k] = (st.hit[k] ?? 0) + 1 })`, { ...small, imports: 'flightControls', config: `controls: flightControls('plane', { order: true })` })
  const r = await s.eval(async (g) => {
    const st = g.state, T = (n) => window.__geco.tick(n); st.wing.brain.order('form'); for (let i = 0; i < 600; i += 30) await T(30); const formed = st.wing.pos.distanceTo(st.me.pos), quiet = st.hit.wingman ?? 0; st.wing.brain.order('attack', st.fighter); for (let i = 0; i < 2400; i += 30) await T(30)
    return { formed, quiet, on: st.wing.brain.target === st.fighter, hit: st.hit, low: st.low, drone: st.drone.alive, states: g.vehicles.map((v) => v.brain?.state) }
  })
  assert.ok(r.formed < 60, `the wingman flew ${r.formed} m away`); assert.equal(r.quiet, 0, 'in formation it holds fire'); assert.ok(r.on, 'it goes for the one it was sent after'); for (const k of ['fighter', 'bomber', 'sniper', 'drone']) assert.ok(r.hit[k] > 0, `the ${k} never hit anything: ${JSON.stringify(r)}`); assert.equal(r.drone, false); assert.ok(r.low > 1, `down to ${r.low} m`); await clean(s)
})

test('what a pilot shows ends with it, and whoever sits in a craft is no target of their own', async () => {
  const s = await play(`g.plane({ size: [4000, 0, 4000] }); const S = g.state, hero: any = S.hero = g.creature('fox', { pos: [300, 300], control: true, hp: 100 }), heli: any = S.heli = g.vehicle('heli', { pos: [303, 0, 300], arms: 'pulse', hp: 1e6 }), one: any = S.one = g.vehicle('ship', { pos: [300, 80, 600], rot: Math.PI, brain: 'sniper' }), seen: string[] = S.seen = []
    g.vehicle('ship', { pos: [10, 60, 10], brain: 'fighter' }).on('see', (e: any) => seen.push(e === hero ? 'hero' : 'heli')); heli.enter(hero); const beam = g.beam; S.beams = 0; g.beam = ((...a: any) => { const b = (beam as any)(...a), stop = b.stop.bind(b); S.beams++; b.stop = (...q: any) => { S.beams--; return stop(...q) }; return b }) as any`, small)
  const r = await s.eval(async (g) => { const { one, seen } = g.state; for (let i = 0; i < 40 && one.brain.state !== 'aim'; i++) await window.__geco.run(0.5); const aims = g.state.beams; one.die(); await window.__geco.run(1); return { aims, left: g.state.beams, seen: [...new Set(seen)], n: seen.length } }); assert.deepEqual([r.aims, r.left, r.seen], [1, 0, ['heli']], JSON.stringify(r)); assert.ok(r.n < 4, JSON.stringify(r)); await clean(s)
})
test('turrets defend a hull and can be shot off; a weak spot takes the hull with it', async () => {
  const s = await play(`g.sky({ space: true }); const st = g.state; const hull = st.hull = g.vehicle(g.model((m) => { m.paint('#777', 'windows'); m.loft([[-40, 16, 12], [0, 20, 14], [40, 6, 5]], { square: 5 }) }), { kind: 'ship', pos: [0, 0, 260], team: 'red', hp: 300, speed: 0.1, name: 'Hull' }); st.gun = g.mount(hull, { at: [0, 7, -20], skill: 1, hp: 20 }); st.weak = g.mount(hull, { kind: 'weak', at: [0, 0, -42], hp: 30, pays: 1 }); st.me = g.vehicle('ship', { control: true, team: 'blue', arms: 'pulse', cruise: 0, hp: 500, pos: [0, 30, 0] }); st.lost = []; hull.on('lost', (m: any) => st.lost.push(m.kind)); let shots = 0; st.gun.on('fire', () => st.shots = ++shots)
    st.miss = g.shoot({ from: st.me, pos: [0, 40, 260], dir: { x: 0, y: -1, z: 0 }, speed: 200, damage: 7, sfx: false, hit: (e: any, p: any) => { st.top = [e?.name, Math.round(p.y)] } })`, SHIP)
  const r = await s.eval(async (g) => {
    const st = g.state, T = (n) => window.__geco.tick(n); for (let i = 0; i < 30; i++) await T(30); const top = st.top, hp = st.hull.hp, hurt = 500 - st.me.hp; g.autopilot().skill = 1; g.autopilot().attack(st.gun, { timeout: 60 }).catch(() => {}); for (let i = 0; i < 90 && st.gun.alive; i++) await T(30); const gun = st.gun.alive, rest = st.hull.hp; g.autopilot().attack(st.weak, { timeout: 90 }).catch(() => {}); for (let i = 0; i < 120 && st.weak.alive; i++) await T(30); await T(260); return { top, hp, hurt, gun, rest, lost: st.lost, hull: st.hull.alive, shots: st.shots, there: g.entities.includes(st.hull) }
  })
  assert.deepEqual(r.top, ['Hull', 7], 'shots meet the surface of a big hull'); assert.equal(r.hp, 293); assert.ok(r.shots > 5 && r.hurt > 0, `turret: ${JSON.stringify(r)}`); assert.equal(r.gun, false); assert.deepEqual(r.lost, ['turret', 'weak']); assert.equal(r.hull, false); assert.equal(r.there, false, 'a wreck goes in the end'); await clean(s)
})

test('hundreds of shots are one draw call and hit the same things', async () => {
  const s = await play(`g.sky({ indoor: true }); g.plane({ size: 200 }); const st = g.state; st.crate = g.box({ pos: [0, 1, 40], size: 2, hp: 100000, body: 'static' }); st.n = 0; st.crate.on('hurt', () => st.n++); st.fire = () => { for (let i = 0; i < 40; i++) g.shoot({ pos: [i % 8 - 4, 1 + (i >> 3), 0], dir: { x: 0, y: 0, z: 1 }, speed: 60, life: 2, sfx: false, fx: false }) }; g.camera.look([20, 10, -20], [0, 1, 20])`, small)
  const r = await s.eval(async (g) => {
    const calls = () => { window.__geco.draw(); return g.render.info.calls }; window.__geco.draw(); const none = calls(); for (let i = 0; i < 9; i++) { g.state.fire(); await window.__geco.tick(2) } const many = g.count('shot'), some = calls(), one = g.all('shot')[0]; const ob = one.object, shown = ob.parent === g.scene; await window.__geco.tick(120); return { none, some, many, n: g.state.n, left: g.count('shot'), shown }
  })
  assert.equal(r.many, 360); assert.ok(r.some - r.none <= 3, `${r.many} shots cost ${r.some - r.none} draw calls`); assert.equal(r.n, 9 * 6, `${r.n} of 54 hit the crate`); assert.equal(r.left, 0); assert.ok(r.shown, 'asking for its object puts it in the scene'); await clean(s)
})

test('no set of controls causes a warning, and none needs the Ctrl key', async () => {
  for (const kind of ['kart', 'car', 'racer', 'truck', 'buggy', 'bike', 'hover', 'board', 'tank', 'boat', 'plane', 'heli', 'ship']) {
    const s = await play(`g.state.keys = Object.keys(VEHICLES)`, { ...small, imports: 'vehicleControls, VEHICLES', config: `controls: vehicleControls('${kind}')` }); assert.ok((await s.eval((g) => g.state.keys)).includes(kind)); assert.equal(await s.eval((g) => g.inputs.actions.some((a) => a.keys.some((k) => k.startsWith('Control')))), false, kind); await clean(s)
  }
  for (const kind of ['ship', 'plane']) { const s = await play(`void flightControls`, { ...small, imports: 'flightControls', config: `controls: flightControls('${kind}', { order: true })` }); assert.equal(await s.eval((g) => g.inputs.actions.every((a) => a.pads.length > 0 && a.keys.length > 0)), true); await clean(s) }
})

test('lofts, wings and pipes are closed, faced outwards and told off when they are wrong', async () => {
  const s = await play(`const vol = (f: any) => { const o = g.model(f, { shade: 0, vary: 0 }).copy(), m = o.children[0] as any, p = m.geometry.attributes.position, i = m.geometry.index; let v = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let k = 0; k < i.count; k += 3) { a.fromBufferAttribute(p, i.getX(k)); b.fromBufferAttribute(p, i.getX(k + 1)); c.fromBufferAttribute(p, i.getX(k + 2)); v += a.dot(b.cross(c)) / 6 } return v }
    const t = (f: any) => { try { g.model(f); return '' } catch (e: any) { return e.message } }
    g.state.r = { box: vol((m: any) => m.box(2, 2, 2, 0)), loft: vol((m: any) => m.loft([[-1, 2, 2], [1, 2, 2]], { square: 9 })), wing: vol((m: any) => m.wing(4, 2, 1, { thick: 0.4 })), pipe: vol((m: any) => m.pipe([[0, 0, 0], [0, 2, 0], [0, 2, 2]], 0.2)), both: vol((m: any) => m.both(() => m.wing(4, 2, 1, { thick: 0.4 }).at(1))), few: t((m: any) => m.loft([[0, 1, 1]])), odd: t((m: any) => m.loft([[0, 1, 1], [1, 2]])), name: t((m: any) => m.loft([[0, 1, 1], [1, 1, 1]], { sqare: 3 })) }`, small)
  const r = await s.eval((g) => g.state.r); assert.ok(Math.abs(r.box - 8) < 0.01); assert.ok(r.loft > 6.8 && r.loft < 8.1, `loft ${r.loft}`); assert.ok(r.wing > 1 && r.wing < 2.4, `wing ${r.wing}`); assert.ok(r.pipe > 0.35 && r.pipe < 0.55, `pipe ${r.pipe}`); assert.ok(Math.abs(r.both - 2 * r.wing) < 0.01)
  assert.match(r.few, /two slices/); assert.match(r.odd, /not a slice/); assert.match(r.name, /square/); await clean(s)
})

test('mistakes in the air are answered', async () => {
  const s = await play(`const t = (f: any) => { try { f(); return '' } catch (e: any) { return e.message } }, v = g.vehicle('ship')
    g.state.r = [t(() => v.arm('plse' as any)), t(() => v.fire()), t(() => g.vehicle('ship', { brain: 'melee' })), t(() => g.vehicle('ship', { brain: 'fihter' as any })), t(() => g.character('knight_m', { brain: 'bomber' })), t(() => g.vehicle(g.model((m) => m.box(1)))), t(() => g.mount(v, {})), t(() => g.sky({ space: 'embr' as any })), t(() => g.sky({ picture: 'nowhere' })), t(() => g.asteroids({ r: [5, 2] })), t(() => flightControls('car' as any))]`, { ...small, imports: 'flightControls', config: `assets: ['knight_m']` })
  const r = await s.eval((g) => g.state.r); for (const [i, like] of [/pulse/, /v?arm\('pulse'\)/, /for a vehicle/, /fighter/, /for vehicles/, /kind: 'ship'/, /at: \[x, y, z\]/, /ember/, /assets folder/, /smallest first/, /vehicleControls\('car'/].entries()) assert.match(r[i], like, `mistake ${i}: ${r[i]}`); await s.close()
})

test('one thumb flies and the guns fire by themselves on a touch screen; the right stick or mouse aims elsewhere', async () => {
  const body = `g.sky({ space: true }); g.state.v = g.vehicle('ship', { control: true, arms: 'pulse', team: 'blue' }); g.state.foe = g.vehicle('ship', { pos: [0, 0, 200], team: 'red', hp: 1000 }); g.state.n = 0; g.state.v.on('fire', () => g.state.n++)`
  const run = (s) => s.eval(async (g) => { const v = g.state.v; for (let i = 0; i < 40; i++) await window.__geco.run(1 / 30, false); const shots = g.state.n; for (let i = 0; i < 30; i++) { g.player.input.set({ move: [1, 0] }); await window.__geco.run(1 / 30, false) } return { shots, yaw: v.yaw, x: v.pos.x, device: g.player.device } })
  const touch = await play(body, { ...SHIP, device: 'phone', page: undefined }), a = await run(touch); assert.equal(a.device, 'touch'); assert.ok(a.shots > 2, `fired ${a.shots} by itself`); assert.ok(a.yaw < -0.5, `the stick turned it to ${a.yaw}`); await clean(touch)
  const mouse = await play(body, SHIP), b = await run(mouse); assert.equal(b.device, 'keyboard'); assert.equal(b.shots, 0); assert.ok(Math.abs(b.yaw) < 0.05 && b.x < -4, `with keys it slips sideways: ${JSON.stringify(b)}`); await clean(mouse)
})

test('a helicopter hits what is below it, and its bot wins', async () => {
  const s = await play(`g.sky(); g.plane({ size: 600 }); const st = g.state; st.me = g.vehicle('heli', { control: true, pos: [0, 30, 0], team: 'blue', arms: 'cannon', hp: 100 }); st.foe = g.vehicle('truck', { pos: [0, 60], team: 'red', tag: 'enemy', hp: 40 }); st.y = 99; g.update(() => { st.y = Math.min(st.y, st.me.pos.y) })`, { ...small, imports: 'vehicleControls', config: `controls: vehicleControls('heli', { fire: true })` })
  const r = await s.eval(async (g) => { const st = g.state; g.autopilot().attack(st.foe, { timeout: 40 }).catch(() => {}); for (let i = 0; i < 40 && st.foe.alive; i++) await window.__geco.tick(30); return { alive: st.foe.alive, y: st.y, time: g.time } })
  assert.equal(r.alive, false, `the truck still drives after ${r.time} s`); assert.ok(r.y > 12, `it went down to ${r.y} m`); await clean(s)
})

test('a pilot can change its mind without getting slower, and a wingman without a team is on the player\'s side', async () => {
  const s = await play(`g.sky({ space: true }); const st = g.state, me = g.vehicle('ship', { control: true, arms: ['pulse', 'missile'] }), v = g.vehicle('ship', { pos: [30, 0, 0], brain: { kind: 'wingman' } }), turn = v.tune.turn; for (const k of ['fighter', 'wingman', 'fighter', 'wingman'] as const) g.brain(v, k)
    st.r = { was: turn, now: v.tune.turn, team: v.team, mine: me.team, named: me.fire('missile'), left: me.arms[1].loaded, look: typeof (me as any).eye }; g.brain(v, 'fighter').order('attack')`, SHIP)
  const r = await s.eval((g) => g.state.r); assert.ok(Math.abs(r.was - r.now) < 1e-9, `${r.was} became ${r.now}`); assert.ok(r.team && r.team === r.mine, `${r.team} and ${r.mine}`); assert.equal(r.named, true); assert.equal(r.left, 3); assert.equal(r.look, 'undefined', 'eye is the height of a head everywhere else')
  const said = await s.errors(true); assert.equal(said.length, 1); assert.match(JSON.stringify(said), /Only a wingman takes orders/); await s.close()
})

test('lists of the wrong length are told off before they become NaN', async () => {
  const s = await play(`const t = (f: any) => { try { f(); return '' } catch (e: any) { return e.message } }, v = g.vehicle('ship')
    g.state.r = [t(() => g.mount(v, { at: [0, 1] as any })), t(() => g.asteroids({ size: [100, 100] as any })), t(() => v.arm({ barrels: [1, 0, 0] as any })), t(() => g.vehicle('ship', { jets: [1, 2, 3] as any })), t(() => v.arm({ rate: 0 })), t(() => g.vehicle('ship', { cruise: 7 })), t(() => { v.arm('pulse'); v.fire('bomb') })]`, SHIP)
  const r = await s.eval((g) => g.state.r); for (const [i, like] of [/\[number, number, number\]|at: \[x, y, z\]/, /\[number, number, number\]/, /barrels/, /jets/, /above 0/, /0 to 1/, /does not carry/].entries()) assert.match(r[i], like, `mistake ${i}: ${r[i]}`); await s.close()
})
