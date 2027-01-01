import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const FLOOR = `
  g.plane({ size: [90, 0, 90], mat: 'olive' })
  const wall = (x: number, z: number, w: number, d: number, h = 3, y = 0) => g.box({ pos: [x, y + h / 2, z], size: [w, h, d], mat: '#aaa' })
  const guy = (x: number, z: number, o: any = {}) => g.capsule({ pos: [x, 0.9, z], r: 0.35, h: 1.8, body: 'kinematic', hp: 50, tag: 'guy', mat: 'tomato', ...o })\n`
/** A two-storey house at x, z: a door on the near side, stairs inside. */
const HOUSE = `
  const house = (x: number, z: number) => {
    wall(x, z + 4, 10, 0.2); wall(x - 2.8, z - 4, 4.4, 0.2); wall(x + 2.8, z - 4, 4.4, 0.2); wall(x - 5, z, 0.2, 8); wall(x + 5, z, 0.2, 8)
    for (let i = 0; i < 15; i++) g.box({ pos: [x - 3.5 + i * 0.28, 0.1 * (i + 1), z + 3.2], size: [0.28, 0.2 * (i + 1), 1.2] })
    g.box({ pos: [x, 2.9, z - 0.8], size: [10, 0.2, 6.4] }); g.box({ pos: [x + 2.8, 2.9, z + 3.3], size: [4.4, 0.2, 1.4] })
  }\n`
/** The smallest body a player can steer: runs, jumps, falls, is stopped by walls. */
const HERO = `
  const hero: any = g.capsule({ pos: [0, 0.9, 0], r: 0.35, h: 1.8, body: 'kinematic', tag: 'player', hp: 500, mat: 'royalblue' }); g.player.entity = hero; Object.assign(hero, { speed: 5.5, jumpHeight: 1.5, grounded: true })
  g.update((dt) => {
    const i = g.input, v = hero.vel, p = hero.pos; v.x += (i.dir.x * 5.5 - v.x) * 0.25; v.z += (i.dir.z * 5.5 - v.z) * 0.25
    if (hero.grounded && g.inputs.index.has('jump') && i.pressed('jump')) { v.y = 8.3; hero.grounded = false }
    for (let k = 0; k < 2; k++) { const s = Math.hypot(v.x, v.z), hit = s > 0.1 ? g.physics.sweep([p.x, p.y + 0.12, p.z], { x: v.x, y: 0, z: v.z }, 0.33, { max: s * dt + 0.06, ignore: hero, tag: '-' }) : undefined; if (hit) { const n = v.x * hit.normal.x + v.z * hit.normal.z; if (n < 0) { v.x -= hit.normal.x * n; v.z -= hit.normal.z * n } } }
    const floor = g.physics.ground(p.x + v.x * dt, p.z + v.z * dt, p.y - 0.4, hero)?.y ?? -50; if (hero.grounded || v.y <= 0) { if (floor > p.y - 0.9 - (hero.grounded ? 0.45 : 0) + v.y * dt) { p.y = floor + 0.9; v.y = 0; hero.grounded = true; return } hero.grounded = false }
    v.y -= (v.y > 0 ? 23 : 29) * dt
  })\n`
const len = (p) => p.slice(1).reduce((s, v, i) => s + Math.hypot(v[0] - p[i][0], v[1] - p[i][1], v[2] - p[i][2]), 0)
const path = (s, a, b, o) => s.eval((g, x) => g.path(x.a, x.b, x.o)?.map((p) => p.toArray()) ?? null, { a, b, o })
const clean = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }

test('finds the short way round walls, and says so when there is none', async () => {
  const s = await play(FLOOR + `wall(0, 5, 20, 0.5); wall(30, 0, 6, 0.4); wall(30, 6, 6, 0.4); wall(27, 3, 0.4, 6); wall(33, 3, 0.4, 6)`)
  const p = await path(s, [0, 0], [0, 10]); assert.ok(p && p.length >= 3); const best = 2 * Math.hypot(10.3, 5); assert.ok(len(p) < best * 1.03, `${len(p)} m, the best is about ${best}`)
  assert.equal((await path(s, [0, 0], [5, 0])).length, 2); assert.equal(await path(s, [0, 0], [30, 3]), null); assert.equal(await s.eval((g) => g.nav.reachable([0, 0], [30, 3])), false)
  const near = await path(s, [0, 0], [30, 3], { partial: true }); assert.ok(Math.hypot(near.at(-1)[0] - 30, near.at(-1)[2] - 3) < 5, 'stops close to it')
  assert.ok(await s.eval((g) => Array.from({ length: 40 }, () => g.nav.random([0, 0, 0], 8)).every((q) => q && Math.hypot(q.x, q.z) <= 8.01 && g.nav.reachable([0, 0, 0], q)))); await clean(s)
})
test('goes up stairs to another storey; every storey has ground of its own', async () => {
  const s = await play(FLOOR + HOUSE + `house(0, 0); const a = guy(0, -10); g.state.done = null; a.goTo([-3, 3, -2]).then((ok) => { g.state.done = ok })`)
  assert.deepEqual(await s.eval((g) => [g.nav.floor([2, 3, 0]).y, g.nav.floor([2, 0, 0]).y].map((v) => Math.round(v * 10) / 10)), [3, 0]); const p = await path(s, [0, 0, -10], [-3, 3, -2]); assert.ok(p && Math.abs(p.at(-1)[1] - 3) < 0.05 && len(p) > 16)
  await s.run(9); assert.equal(await s.eval((g) => g.state.done), true); assert.ok(Math.abs(await s.eval((g) => g.find('guy').pos.y) - 3.9) < 0.05, 'stands upstairs'); await clean(s)
})
test('notices walls that come and go, gates that move, doors, zones and links', async () => {
  const s = await play(FLOOR + `wall(-11, 5, 20, 0.5); wall(11, 5, 20, 0.5); const gate = g.box({ pos: [0, 1.5, 5], size: [2.2, 3, 0.4], body: 'kinematic', tag: 'gate' }); g.box({ pos: [30, 2, 0], size: [6, 4, 6] })`), way = () => path(s, [0, 0], [0, 10]).then((p) => p && len(p))
  assert.ok(await way() > 40, 'the gate is shut'); await s.eval((g) => { g.find('gate').pos.y = 6 }); await s.run(0.6); assert.ok(await way() < 11, 'raised, it lets you through')
  await s.eval((g) => { g.state.block = g.box({ pos: [0, 1.5, 6], size: [2.4, 3, 0.4] }) }); assert.ok(await way() > 40, 'a new wall is noticed at once'); await s.eval((g) => g.state.block.remove()); assert.ok(await way() < 11)
  await s.eval((g) => { const d = g.state.door = g.box({ pos: [0, 1.2, 5], size: [2, 2.4, 0.2], tag: 'door' }); d.opened = 0; d.open = () => { d.opened++; d.remove() }; const a = g.capsule({ pos: [0, 0.9, 0], r: 0.35, h: 1.8, body: 'kinematic', tag: 'guest' }); a.goTo([0, 10]) }); await s.run(0.1); assert.ok(await way() < 11, 'ways lead through doors')
  await s.eval((g) => { g.state.door.locked = true }); assert.ok(await way() > 40, 'but not through locked ones'); await s.eval((g) => { g.state.door.locked = false }); await s.run(4); assert.ok(await s.eval((g) => g.state.door.opened === 1 && g.find('guest').pos.z > 9), 'and walkers open them')
  await s.eval((g) => { g.state.zone = g.nav.zone([0, 0, 5], 2, { block: true }) }); assert.ok(await way() > 40); await s.eval((g) => g.state.zone.remove()); assert.ok(await way() < 11)
  assert.equal(await path(s, [20, 0, 0], [30, 4, 0]), null); await s.eval((g) => { g.state.link = g.nav.link([26, 0, 0], [28, 4, 0]) }); assert.ok(await path(s, [20, 0, 0], [30, 4, 0]), 'a ladder leads up'); await clean(s)
})
test('jumps and drops only for those who can', async () => {
  const s = await play(FLOOR + `g.box({ pos: [10, 0.55, 0], size: [2, 1.1, 2] }); g.box({ pos: [13.5, 1.1, 0], size: [4, 2.2, 4] }); g.box({ pos: [20.5, 1.1, 0], size: [4, 2.2, 4] })`)
  assert.equal(await path(s, [0, 0, 0], [20.5, 2.2, 0]), null); const up = await path(s, [0, 0, 0], [20.5, 2.2, 0], { jump: 4 }); assert.ok(up && up.at(-1)[1] > 2.1, 'by the crates and over the gap'); assert.equal(await path(s, [20.5, 2.2, 0], [20.5, 0, 9]), null); assert.ok(await path(s, [20.5, 2.2, 0], [20.5, 0, 9], { drop: 3 })); await clean(s)
})
test('plain entities follow orders: go, chase, flee, circle, patrol, wander, stop', async () => {
  const s = await play(FLOOR + `wall(0, 5, 12, 0.5); const a = guy(0, 0), b = guy(12, 0, { tag: 'b' }), c = guy(-20, -20, { tag: 'c' }), d = guy(20, -20, { tag: 'd' }), w = guy(-20, 20, { tag: 'w' }), r = guy(24, 20, { tag: 'r' }); g.state.log = [] as any[]
    a.goTo([0, 9]).then((ok) => { g.state.log.push(ok); return a.goTo(b, { near: 2 }) }).then((ok) => g.state.log.push(ok, a.dist(b) < 2.5)); c.patrol([[-20, -20], [-14, -20]], { speed: 4, wait: 0.2 }); d.flee([20, -22], { far: 10 }); w.wander(5, { rest: [0, 0.2] }); r.circle([20, 20], 4)
    const seen = { c: [9, -99], w: 0, r: [99, 0] }; g.state.seen = seen; g.update(() => { seen.c = [Math.min(seen.c[0], c.pos.x), Math.max(seen.c[1], c.pos.x)]; seen.w = Math.max(seen.w, w.dist([-20, 20])); if (g.time > 2) seen.r = [Math.min(seen.r[0], r.dist([20, 20])), Math.max(seen.r[1], r.dist([20, 20]))] })`)
  await s.run(9); const r = await s.eval((g) => ({ log: g.state.log, seen: g.state.seen, d: g.find('d').dist([20, -22]) })); assert.deepEqual(r.log, [true, true, true]); assert.ok(r.seen.c[0] < -19 && r.seen.c[1] > -15, `patrol ${r.seen.c}`); assert.ok(r.d >= 9.9 && r.d < 12); assert.ok(r.seen.w > 1 && r.seen.w < 5.6, `wander ${r.seen.w}`); assert.ok(r.seen.r[0] > 3 && r.seen.r[1] < 5, `circle ${r.seen.r}`)
  await s.eval((g) => { const w = g.find('w'); w.stop(); g.state.at = w.pos.clone() }); await s.run(1); assert.ok(await s.eval((g) => g.find('w').pos.distanceTo(g.state.at)) < 0.2, 'stop() stops'); await clean(s)
})
test('crowds do not jam: forty through one door, and two groups head on in a corridor', async () => {
  const s = await play(FLOOR + `wall(-7.7, 0, 14, 0.4); wall(7.7, 0, 14, 0.4); for (let i = 0; i < 40; i++) guy(-7 + (i % 10) * 1.5, -5 - Math.floor(i / 10) * 1.5).goTo([-7 + (i % 10) * 1.5, 6 + Math.floor(i / 10) * 1.5])
    wall(25, 27.8, 40, 0.4); wall(25, 32.2, 40, 0.4); for (let i = 0; i < 20; i++) { const left = i < 10; guy(left ? 12 + (i % 5) : 34 + (i % 5), 29.3 + Math.floor(i % 10 / 5) * 1.4, { tag: 'half' }).data.want = left ? 1 : -1 } for (const e of g.all('half')) e.goTo([e.data.want > 0 ? 38 : 12, 30])`)
  await s.run(12); assert.ok(await s.eval((g) => g.all('guy').filter((e) => e.pos.z > 0.6).length) >= 39, 'through the door in 12 s'); assert.ok(await s.eval((g) => g.all('half').filter((e) => (e.pos.x - 25) * e.data.want > 0).length) >= 18, 'past each other'); await clean(s)
})
test('sees with a cone and not through walls, hears, remembers, forgets', async () => {
  const s = await play(FLOOR + HERO + `hero.pos.set(0, 0.9, -8); const a = guy(0, 0), b = guy(20, 0, { rot: Math.PI }); wall(20, -4, 6, 0.4); g.state.log = [] as string[]
    for (const [n, e] of [['a', a], ['b', b]] as const) { g.brain(e, 'guard', { notice: 0.4, sight: 14, memory: 1.5 }); e.on('alert', (l) => g.state.log.push(n + ' ' + l)); e.on('hear', () => g.state.heard = (g.state.heard ?? 0) + 1) }`)
  await s.run(1); assert.deepEqual(await s.eval((g) => g.state.log), [], 'behind its back and behind a wall it notices nothing')
  assert.equal(await s.eval((g) => g.noise([0, 0, 40], 12)), 0, 'too far to hear'); assert.equal(await s.eval((g) => g.noise([20, 0, -8], 12)), 0, 'a wall muffles it'); assert.equal(await s.eval((g) => g.noise([20, 0, -8], 20)), 1, 'unless it is loud'); assert.equal(await s.eval((g) => g.ai.brains[1].level), 'suspicious')
  await s.eval((g) => { g.player.entity.pos.set(20, 0.9, -8) }); await s.eval((g) => { g.ai.brains[0].homeYaw = g.ai.brains[0].e.yaw = Math.PI; g.player.entity.pos.set(0, 0.9, -8) }); await s.run(1); assert.ok((await s.eval((g) => g.state.log)).includes('a alert'), 'in front it sees')
  await s.eval((g) => g.player.entity.pos.set(-40, 0.9, -40)); await s.run(2.6); const log = await s.eval((g) => g.state.log); assert.ok(log.includes('a lost')); await s.run(6); assert.equal(await s.eval((g) => g.ai.brains[0].level), 'calm'); await clean(s)
})
test('fights fairly: a few at a time, announced, blows apart, the first shot goes past', async () => {
  const s = await play(FLOOR + HERO + `hero.legs; const st = g.state as any; Object.assign(st, { most: 0, hits: [], warned: 0, early: 0, shots: [] }); for (let i = 0; i < 6; i++) { const e: any = guy(i * 1.4 - 3.5, 8, { rot: Math.PI, tag: 'enemy' }); let at = -1; g.brain(e, 'melee', { skill: 0.5, damage: 1 }); e.on('windup', () => { at = g.time; st.warned++ }); e.on('attack', () => { if (g.time - at < 0.24) st.early++ }) }
    const bow = guy(0, 14, { rot: Math.PI, tag: 'archer' }); g.brain(bow, 'ranged', { skill: 0.5, damage: 2 }); bow.on('attack', () => st.shots.push(hero.hp)); let was = hero.hp; hero.on('hurt', (i: any) => { if (i.from !== bow) st.hits.push(g.time) })
    g.update(() => { st.most = Math.max(st.most, g.all('enemy').filter((e) => e.brain.busy).length) }); void was`)
  await s.run(20); const r = await s.eval((g) => ({ ...g.state, hp: g.player.entity.hp })); assert.ok(r.most <= 2, `${r.most} struck at once`); assert.ok(r.hits.length > 6, `${r.hits.length} hits`); assert.equal(r.early, 0); assert.ok(Math.min(...r.hits.slice(1).map((t, i) => t - r.hits[i])) > 0.25, 'no two at the same moment'); assert.ok(r.shots.length > 2); await clean(s)
})
test('every behaviour runs, and difficulty changes how good they are', async () => {
  const s = await play(FLOOR + HERO + `hero.hp = hero.maxHp = 1e6; const kinds = ['melee', 'ranged', 'charger', 'swarm', 'zombie', 'ambusher', 'guard', 'sniper', 'healer', 'coward', 'flyer', 'hunter', 'stalker', 'turret', 'animal', 'villager', 'companion', 'boss', 'wander', 'flee'] as const
    for (let i = 0; i < 12; i++) wall(Math.sin(i) * 15, Math.cos(i * 1.7) * 15, 2.4, 1); g.state.seen = {} as any; kinds.forEach((k, i) => { const a = i / kinds.length * 6.283, e = guy(Math.sin(a) * 9, Math.cos(a) * 9, { rot: a + Math.PI }); g.brain(e, k); g.state.seen[k] = new Set(); e.on('state', (x: string) => g.state.seen[k].add(x)); e.on('stuck', () => 0) }); hero.legs; g.autopilot().goTo([6, 6]).then(() => g.autopilot().goTo([-7, 2]))`, { config: `controls: ['jump', 'attack']` })
  await s.run(16); const seen = await s.eval((g) => Object.fromEntries(Object.entries(g.state.seen).map(([k, v]) => [k, [...v]]))); for (const k of ['melee', 'charger', 'swarm', 'flyer', 'guard']) assert.ok(seen[k].length >= 3, `${k} only did ${seen[k]}`); assert.ok(await s.eval((g) => g.player.entity.hp) < 1e6)
  assert.deepEqual(await s.eval((g) => { const a = g.ai; const out = []; for (const v of ['Easy', 'Normal', 'Hard', 'Nightmare', undefined]) { g.option = () => v; a.level = undefined; out.push(a.skill) } return out }), [0.2, 0.5, 0.8, 1, 0.5]); await clean(s)
})
test('brains of your own: states, a function, and mistakes that say what to do', async () => {
  const s = await play(FLOOR + HERO + `const e = guy(0, 6), f = guy(6, 6, { tag: 'f' }); g.state.log = [] as string[]
    g.brain(e, { sight: 0, states: { sleep: (b) => { if (b.heard) return 'wake' }, wake: { enter: (b) => { g.state.log.push('wake'); b.e.goTo(b.heard!.at) }, tick: (b) => { if (b.t > 1) return 'sleep' } } } }); let n = 0; g.brain(f, (b) => { n++; g.state.n = n; b.e.chase(hero) }); g.after(0.5, () => g.noise([0, 0], 10))
    const t = (fn: () => void) => { try { fn(); g.state.log.push('nothing') } catch (x: any) { g.state.log.push(x.message) } }; t(() => g.brain(guy(1, 1), 'mele' as any)); t(() => g.brain(guy(1, 1), 'melee', { rang: 3 } as any)); t(() => e.brain!.go('slep')); t(() => (e as any).goTo()); t(() => g.waves([] as any)); t(() => g.path([0, 0], [1, NaN] as any)); t(() => g.bot(g.player, 'figther' as any))`)
  await s.run(3); const log = await s.eval((g) => g.state.log); assert.match(log[0], /"mele"[\s\S]*Fix: Did you mean "melee"/); assert.match(log[1], /unknown option "rang"[\s\S]*range/); assert.match(log[2], /no state "slep"[\s\S]*sleep/); assert.match(log[3], /nowhere to go[\s\S]*Fix/); assert.match(log[4], /list of waves[\s\S]*Example/); assert.match(log[5], /NaN/); assert.match(log[6], /"figther"[\s\S]*fighter/); assert.ok(log.includes('wake')); assert.ok(await s.eval((g) => g.state.n) > 150); await clean(s)
})
test('waves come out of sight, wait for each other, and end', async () => {
  const s = await play(FLOOR + HERO + `for (let i = 0; i < 10; i++) wall(Math.sin(i) * 12, Math.cos(i * 1.3) * 12, 3, 1); g.state.log = [] as any[]; g.state.far = 99
    const w = g.waves([{ enemies: { grunt: 5 }, delay: 0.5 }, { enemies: '3 grunt, brute', delay: 1, group: 2 }], { most: 3, spawn: (name, at) => { g.state.far = Math.min(g.state.far, hero.dist(at)); const e = guy(at[0], at[2], { hp: 10, tag: 'enemy', name }); g.brain(e, 'zombie'); return e }, onWave: (n) => g.state.log.push('wave ' + n), onClear: (n) => g.state.log.push('clear ' + n), onDone: () => g.state.log.push('done') }); g.state.most = 0; g.update(() => { g.state.most = Math.max(g.state.most, g.count('enemy')); g.state.left = w.left }); g.every(0.7, () => g.find('enemy')?.hurt(99))`)
  await s.run(14); assert.deepEqual(await s.eval((g) => g.state.log), ['wave 1', 'clear 1', 'wave 2', 'clear 2', 'done']); assert.ok(await s.eval((g) => g.state.most) <= 3); assert.ok(await s.eval((g) => g.state.far) > 9); await clean(s)
})
test('waves: the next one at once, but none after the last; whoever is left over still counts; an attack that goes wrong is told, and the next one comes', async () => {
  const s = await play(FLOOR + HERO + `const S = g.state; S.log = []; const spawn = (_: string, at: any) => guy(at[0], at[2], { hp: 10, tag: 'enemy' }), say = { onWave: (n: number) => S.log.push('wave ' + n), onClear: (n: number) => S.log.push('clear ' + n), onDone: () => S.log.push('done') }
    S.w = g.waves([{ enemies: '3 grunt', delay: 0.1, every: 0.1 }, { enemies: '1 grunt', delay: 2 }], { left: 1, spawn, at: [[30, 30]], ...say }); S.n = 0; const boss = guy(3, 0, { hp: 900 }), deer = guy(-6, 0, {}); deer.on('scared', () => S.log.push('scared'))
    S.start = () => { g.brain(deer, 'animal'); g.brain(boss, { kind: 'melee', cooldown: 0.3, attacks: [async () => { if (!S.n++) throw new Error('a slip') }] }) }`)
  await s.run(1); await s.eval((g) => { const l = g.all('enemy'); l[0].die(); l[1].die() }); await s.run(0.3); await s.eval((g) => { g.find('enemy').die() }); await s.run(2.5); await s.eval((g) => { g.state.w.next() }); await s.run(0.5); await s.eval((g) => { g.find('enemy').die() }); await s.run(0.3); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), ['wave 1', 'clear 1', 'wave 2', 'clear 2', 'done'])
  await s.eval((g) => { g.state.start() }); await s.run(6); assert.ok(await s.eval((g) => g.state.n) > 1, 'it goes on'); assert.deepEqual(await s.eval((g) => g.state.log), ['scared']); const said = await s.errors(true); assert.ok(said.length === 1 && /a slip/.test(said[0]), said.join()); await s.close()
})
test('the autopilot plays a level by the player\'s own buttons, and says why when it cannot', async () => {
  const s = await play(FLOOR + HOUSE + HERO + `house(0, 12); for (let i = 0; i < 5; i++) g.box({ pos: [14, 0.15 + i * 0.3, -4 + i * 0.5], size: [3, 0.3, 0.5] }); g.box({ pos: [14, 0.75, 0], size: [3, 1.5, 3.4] }); g.box({ pos: [14, 0.75, 5.6], size: [3, 1.5, 2.6] }); g.box({ pos: [14, 1.1, 10.6], size: [3, 2.2, 2.6] })
    const foe = guy(-14, -6, { hp: 30, tag: 'enemy' }); g.brain(foe, 'melee', { sight: 7, calls: 0 }); g.update(() => { if (g.input.pressed('attack')) for (const e of g.near(hero.pos, 2.2, 'enemy')) e.hurt(10, { from: hero, push: 3 }); if (g.input.pressed('interact') && hero.dist([-3, 9]) < 2.4) g.state.used = true })
    const chest = g.box({ pos: [-3, 3.35, 9], size: [1, 0.7, 0.6], mat: 'gold' }), a = g.autopilot(); g.state.log = [] as string[]; (async () => { const step = async (n: string, p: Promise<any>) => { try { await p; g.state.log.push(n + ' ok') } catch (e: any) { g.state.log.push(n + ' ' + e.message) } }
      await step('upstairs', a.goTo([3, 3, 11])); await step('chest', a.use(chest)); await step('over the gaps', a.goTo([14, 2.2, 10.6])); await step('fight', a.attack(foe)); await step('sky', a.goTo([0, 30, 0])); g.state.end = true })()`, { config: `controls: ['jump', 'attack', 'interact']` })
  for (let i = 0; i < 40 && !await s.eval((g) => g.state.end); i++) await s.run(2); const log = await s.eval((g) => g.state.log)
  assert.deepEqual(log.slice(0, 4), ['upstairs ok', 'chest ok', 'over the gaps ok', 'fight ok']); assert.match(log[4], /could not reach[\s\S]*too low[\s\S]*Fix/); assert.equal(await s.eval((g) => g.state.used), true); await clean(s)
})
test('bots play for absent players; the same seed plays out the same way', async () => {
  const code = FLOOR + `const team = g.players.map((p, i) => { const e: any = guy(i * 6 - 6, 0, { hp: 60, tag: 'p' + i }); p.entity = e; Object.assign(e, { speed: 5, grounded: true }); g.update(() => { const d = p.input.dir; e.vel.set(d.x * 5, 0, d.z * 5); if (p.input.pressed('attack')) for (const x of g.players) if (x.entity !== e && x.entity!.alive && e.dist(x.entity) < 2) x.entity!.hurt(5, { from: e }) }); return e })
    for (let i = 0; i < 8; i++) { const c = g.ball({ pos: [i * 3 - 10, 0.4, 9], r: 0.3, body: 'none', tag: 'pickup' }); g.update(() => { if (c.alive && team[2].dist(c) < 1) { c.remove(); g.state.got = (g.state.got ?? 0) + 1 } }) }
    g.bot(g.players[0], 'fighter'); g.bot(g.players[1], 'fighter'); g.bot(g.players[2], 'collector')`, out = []
  // The second run draws at another rate, shows the map and asks for ways from outside the rules. None of that may change what happens.
  for (let i = 0; i < 2; i++) { const s = await play(code, { config: `controls: ['attack'], players: { min: 3, max: 3 }`, tool: { seed: 11 } }); await s.eval(async (g, odd) => { for (let k = 0; k < 720; k++) { await window.__geco.tick(1); if (odd ? k % 2 : k % 9 === 0) g._frame(odd ? 0.004 : 0.03, 0.4, false); if (odd && k % 60 === 0) { g.nav.show(k % 120 === 0); g.path([k % 30, 0, 4], [-20, 0, k % 25]); g.ai.mark([3, 0, 3], 2, 0.5) } if (!odd && k % 60 === 0) g.ai.mark([3, 0, 3], 2, 0.5) } }, i); out.push(await s.eval((g) => [g.state.got, ...g.players.flatMap((p) => [p.entity.hp, p.entity.pos.x, p.entity.pos.z])])); await clean(s) }
  assert.ok(out[0][0] >= 4, `collected ${out[0][0]}`); assert.ok(out[0][1] < 60 || out[0][4] < 60, 'the fighters fought'); assert.deepEqual(out[0], out[1])
})
test('sixty minds cost little', async () => {
  const s = await play(FLOOR + HERO + `hero.hp = hero.maxHp = 1e6; hero.legs; for (let i = 0; i < 80; i++) { const x = g.range(-40, 40), z = g.range(-40, 40); if (Math.hypot(x, z) > 4) wall(x, z, g.range(0.6, 4), g.range(0.6, 3)) } const kinds = ['melee', 'ranged', 'swarm', 'guard'] as const; for (let i = 0; i < 60; i++) { const p = g.nav.random([0, 0, 0], 32)!, e = guy(p.x, p.z, { tag: 'enemy' }); g.brain(e, kinds[i % 4], { sight: 60, memory: 99 }).senses.tell(hero) }`)
  await s.run(2); const ms = await s.cost(300, (g) => [g.ai, 'tick']); console.log(`    60 minds: ${ms.toFixed(2)} ms per step`); assert.ok(ms < 1.5, `${ms.toFixed(2)} ms`); await clean(s)
})
test('anything can be given a mind by its brain option', async () => {
  const s = await play(FLOOR + HERO + `const a: any = g.capsule({ pos: [0, 0.9, 6], r: 0.35, h: 1.8, body: 'kinematic', hp: 20, brain: 'melee' }), b: any = g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), g.mat('red')), { pos: [5, 0.5, 6], body: 'kinematic', hp: 20, brain: { kind: 'guard', sight: 9 } }); g.state.kinds = [a.brain.kind, b.brain.kind, b.brain.o.sight, a.team]
    try { g.box({ pos: [0, 5, 0], brain: 'mele' as any }) } catch (e: any) { g.state.err = e.message }; g.emit('noise', hero.pos, 30, hero); g.state.heard = a.brain.level`)
  assert.deepEqual(await s.eval((g) => g.state.kinds), ['melee', 'guard', 9, 'enemy']); assert.match(await s.eval((g) => g.state.err), /brain[\s\S]*"melee"/); assert.equal(await s.eval((g) => g.state.heard), 'suspicious', 'hears the noise event of guns'); await clean(s)
})
test('a plain prop that is given orders comes loose from the ground; the dead let go of theirs', async () => {
  const s = await play(FLOOR + `const b = g.box({ pos: [0, 0.5, 0], size: 1, mat: 'red', hp: 5 }), c = guy(5, 0); g.state.log = []; b.goTo([0, 6]).then((ok) => g.state.log.push(ok)); g.state.b = b; c.goTo([5, 30]).then((ok) => g.state.log.push(ok)); g.after(1, () => { c.alive = false }); for (let i = 0; i < 300; i++) { const z = g.nav.zone([20, 0, 20], 1, { cost: 3 }); z.remove() }`)
  await s.run(3); assert.ok(await s.eval((g) => g.state.b.pos.z) > 5.5); assert.deepEqual(await s.eval((g) => g.state.log), [false, true]); await clean(s)
})
test('bodies with ways of their own: creatures walk, wind up, dash and show moods; characters aim, stand ready and look', async () => {
  const s = await play(FLOOR + HERO + `const log: any[] = g.state.log = []; const at = (n: string) => (...a: any[]) => { log.push([n, ...a.map((x) => typeof x === 'object' && x ? JSON.parse(JSON.stringify(x, (k, v) => typeof v === 'function' || k === 'target' ? undefined : v?.isVector3 ? [v.x, v.z] : v)) : x)]) }
    // A real creature whose calls are noted down, and a stand-in for a character with a rifle.
    const beast: any = g.creature('wolf', { pos: [-3, 7], hp: 50, tag: 'enemy' }); g.state.walk = beast.walkSpeed; for (const n of ['charge', 'strike']) { const own = beast[n]; beast[n] = function (o: any) { at(n)(typeof o === 'object' ? { damage: o.damage, range: o.range } : o); return own.call(this, o) } } const face = beast.expression; beast.expression = function (n: string, s?: number) { log.push(['face', n]); return face.call(this, n, s) }
    g.brain(beast, 'melee', { speed: 5, windup: 0.6 }); g.state.beast = beast
    const man: any = guy(4, 9, { tag: 'enemy' }); const act = (n: string) => ({ ending: false, n }); Object.assign(man, { speed: 5, walkSpeed: 2, radius: 0.35, height: 1.8, rest: 'idle', gun: { o: { kind: 'rifle', mag: 0, rate: 5 }, spare: 9, fire: () => { log.push(['fire']) } }, anim: { actions: [] as any[], stop: (a: any) => { a.ending = true } }, can: (n: string) => ['idle_fight', 'idle_look', 'rifle_aim'].includes(n), watching: undefined, look(x: any) { this.watching = x },
      move() {}, play(n: string, o: any) { log.push(['man plays', n]); const a = act(n); this.anim.actions = [a]; return { action: a } } }); g.brain(man, 'ranged'); g.state.man = man; hero.hp = hero.maxHp = 1e6`)
  await s.run(5); const { log, run, walk, was, rest, watching } = await s.eval((g) => ({ log: g.state.log, run: g.state.beast.speed, walk: g.state.beast.walkSpeed, was: Math.min(3, g.state.walk), rest: g.state.man.rest, watching: !!g.state.man.watching })), names = log.map((l) => l[0])
  assert.deepEqual([run, walk], [5, was], 'speed sets the run and leaves the walk'); assert.ok(names.includes('charge') && names.includes('strike'), 'crouches, then strikes'); const c = names.indexOf('charge'), k = names.indexOf('strike'); assert.ok(c < k); assert.deepEqual(log[c], ['charge', 1]); assert.deepEqual(log[k - 1], ['charge', 0])
  assert.equal(log[k][1].damage, 10); assert.ok(log.some((l) => l[0] === 'face' && l[1] === 'angry')); assert.equal(rest, 'idle_fight'); assert.ok(watching); assert.ok(log.some((l) => l[0] === 'man plays' && l[1] === 'rifle_aim'), 'holds the rifle up'); assert.ok(names.includes('fire')); assert.ok(!log.some((l) => l[1] === 'shoot'), 'no other pose while it aims')
  await clean(s)
})
test('whoever fights keeps to the ground: no charge, blow or rush of its own ends in an abyss, but a push does', async () => {
  // One stands on a pillar in the middle and is out of reach; round it four plates, a fighter on each that would love to run to him.
  const s = await play(`const S = g.state, hero = S.hero = g.character('knight_m', { pos: [0, 6, 0], control: true, hp: 1e6 }); g.update(() => { hero.pos.set(0, 6, 0); hero.vel.set(0, 0, 0) }); g.box({ pos: [0, 5.5, 0], size: [2, 1, 2] }); S.tries = [0, 0, 0, 0]
    const plate = (i: number) => { const a = i * Math.PI / 2, p = [Math.sin(a) * 11, 5.5, Math.cos(a) * 11] as [number, number, number]; g.box({ pos: p, size: [11, 1, 11] }); return [p[0], 6, p[2]] as [number, number, number] }
    const B = { sight: 40, damage: 5, cooldown: 0.5 }, big = g.creature('golem', { pos: plate(0), tall: 3, hp: 500, tag: 'enemy' }), man = g.character('barbarian', { pos: plate(1), hp: 500, tag: 'enemy' }), beast = g.creature('wolf', { pos: plate(2), hp: 500, tag: 'enemy' }), thing = g.capsule({ pos: plate(3).map((v, k) => v + (k === 1 ? 0.9 : 0)) as any, r: 0.4, h: 1.8, body: 'kinematic', hp: 500, tag: 'enemy' })
    g.brain(big, { kind: 'boss', ...B }); g.brain(man, { kind: 'melee', attacks: ['charge', 'cone'], ...B }); g.brain(beast, { kind: 'charger', ...B }); g.brain(thing, { kind: 'melee', attacks: ['charge', 'leap'], ...B }); S.foes = [big, man, beast, thing]; S.foes.forEach((e: any, i: number) => e.on('windup', () => S.tries[i]++))`, { config: `controls: ['attack']` })
  await s.run(45); const at = () => s.eval((g) => g.state.foes.map((e) => +(e.pos.y - (e._legs.foot ?? 0)).toFixed(1))); assert.deepEqual(await at(), [6, 6, 6, 6], 'nobody has fallen'); const tries = await s.eval((g) => g.state.tries); assert.ok(tries[0] > 1, `the boss attacked ${tries} times`)
  await s.eval((g) => { for (const e of g.state.foes) e.legs.rush(-e.pos.x, -e.pos.z, 12, 2) }); await s.run(2.5); assert.deepEqual(await at(), [6, 6, 6, 6], 'a rush ends at the edge')
  await s.eval((g) => { const [big, man, beast] = g.state.foes; g.state.foes = [man, beast]; big.brain.stop?.(); for (const e of g.state.foes) { e.brain?.daze(9); e.pos.set(e.pos.x * 1.42, e.pos.y, e.pos.z * 1.42) } }); await s.run(0.3); await s.eval((g) => { for (const e of g.state.foes) e.hurt(5, { from: g.state.hero, push: 24 }) }); await s.run(2); assert.ok((await at()).every((y) => y < 0), `a push still throws them down: ${await at()}`); await clean(s)
})
test('a horde that is held back by a rule of the game marks the ground only while there is room for it', async () => {
  const s = await play(FLOOR + HERO + `for (let i = 0; i < 246; i++) g.nav.zone([40, 40], 0.3, { cost: 2 }); const S = g.state; S.l = Array.from({ length: 8 }, (_, i) => { const a = i * 0.785, e = guy(Math.sin(a) * 9, Math.cos(a) * 9); e.chase(hero); return e }); g.update(() => { for (const e of S.l) { const d = Math.hypot(e.pos.x, e.pos.z); if (d < 8) { e.pos.x *= 8 / d; e.pos.z *= 8 / d } } })`)
  await s.run(16); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('swimmers keep to the water, and a horde of three hundred stays affordable', async () => {
  const s = await play(`const G = g as any; G.water = { height: (x: number) => (x > -20 ? 0 : -Infinity) }; g.plane({ pos: [0, -4, 0], size: [60, 0, 60], mat: 'olive' }); g.box({ pos: [0, -2, 0], size: [8, 4.4, 8], mat: '#aaa' })
    const hero = g.capsule({ pos: [0, 1.1, 0], r: 0.35, h: 1.8, body: 'kinematic', hp: 1e6, tag: 'player' }); g.player.entity = hero; g.state.dry = 0
    const fish = Array.from({ length: 6 }, (_, i) => g.capsule({ pos: [i * 3 - 8, -1, 14], r: 0.3, h: 0.8, body: 'kinematic', hp: 5, tag: 'enemy', brain: i < 3 ? { kind: 'melee', swim: true, sight: 60 } : { kind: 'animal', swim: 1, foe: 'nobody', roam: 12 } })); g.state.fish = fish
    g.update(() => { for (const e of fish) if (e.pos.x < -20 || (Math.abs(e.pos.x) < 3.7 && Math.abs(e.pos.z) < 3.7) || e.pos.y > 0 || e.pos.y < -4) g.state.dry++ })`)
  await s.run(12); const r = await s.eval((g) => ({ dry: g.state.dry, near: Math.min(...g.state.fish.slice(0, 3).map((e) => e.dist(g.player.entity))), moved: g.state.fish.slice(3).some((e) => Math.abs(e.pos.z - 14) > 1.5), y: g.state.fish.map((e) => e.pos.y) })); assert.equal(r.dry, 0, 'never on land'); assert.ok(r.near < 7.5, `came as near as the shore allows: ${r.near}`); assert.ok(r.moved); assert.ok(r.y[0] > -0.7 && r.y[4] < -0.85, `keep their depth: ${r.y}`); await clean(s)
  const h = await play(FLOOR + HERO + `hero.hp = hero.maxHp = 1e9; for (let i = 0; i < 300; i++) { const a = i / 300 * 6.28, r = g.range(14, 38); g.brain(guy(Math.sin(a) * r, Math.cos(a) * r, { tag: 'enemy' }), 'swarm', { sight: 60 }) } g.state.bites = 0; hero.on('hurt', () => g.state.bites++); g.update(() => { hero.vel.x = Math.sin(g.time) * 3 })`)
  await h.run(3); const ms = await h.cost(240, (g) => [g.ai, 'tick']); console.log(`    300 minds: ${ms.toFixed(2)} ms per step`); assert.ok(ms < 5, `${ms.toFixed(2)} ms`)
  await h.run(5); const [close, bites] = await h.eval((g) => [g.all('enemy').filter((e) => e.dist(g.player.entity) < 14).length, g.state.bites]); assert.ok(close > 200, `they get there: ${close}`); assert.ok(bites > 4, `and bite somebody who keeps moving: ${bites}`); await clean(h)
})
test('the map of ways lets go of what nobody has used for long, a little in each step; a way that is asked for again is the same to the bit, and a search that goes on meanwhile does not begin anew', async () => {
  const s = await play(`g.plane({ size: [900, 0, 900], mat: 'olive' }); for (let i = 0; i < 260; i++) { const x = g.range(-420, 420), z = g.range(-420, 420), long = g.range(8, 40); g.box({ pos: [x, 1.5, z], size: i % 2 ? [long, 3, 1] : [1, 3, long] }) } g.state.L = (g.capsule({ pos: [0, 0.9, 0], r: 0.35, h: 1.8, body: 'kinematic' }) as any).legs.L`, { blind: true })
  const r = await s.eval(async (g) => {
    const { nav } = g, { L } = g.state, kept = () => [...nav.layers.values()].reduce((n, x) => n + x.patches.size, 0), at = (k) => [((k * 7919) % 100) * 8 - 400, ((k * 104729) % 100) * 8 - 400], P = Object.getPrototypeOf(nav), { aim } = P; let begun = 0; P.aim = function (...a) { begun++; return aim.apply(this, a) }
    const ask = async (from, to) => { let way, n = 0; nav.ask({ L, can: { jump: 0, drop: 0, swim: false }, from: { x: from[0], y: 0.05, z: from[1] }, to, done: (r) => { way = r?.pts.map((p) => p.toArray()) ?? null } }); while (way === undefined && n++ < 4000) await __geco.tick(1); return way }
    const far = () => ask([-430, -430], [430, 425]), some = async () => { const l = []; for (let k = 0; k < 12; k++) l.push(await ask(at(k), at(k + 31))); return l }; await __geco.tick(2); const long = await far(), first = await some()
    // All of that ground once more for somebody small, so that there is far too much, and the long way again on ground that nobody has seen.
    g.nav.reset(); const M = nav.layer(0.2, 1.8, 0.4, 0.87, true), R = Math.ceil(450 / (32 * M.s)); for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) nav.patch(M, i, j); nav.layers.set(L.id, L); L.patches.clear(); const full = kept(); begun = 0; const again = await far(), times = begun
    let most = 0, was = kept(); for (let i = 0; i < 4200; i++) { await __geco.tick(1); const n = kept(); most = Math.max(most, was - n); was = n } const left = kept(), then = await some(); P.aim = aim; return { full, left, most, times, corners: long.length, long: JSON.stringify(long) === JSON.stringify(again), same: first.filter((w, i) => JSON.stringify(w) === JSON.stringify(then[i])).length }
  })
  assert.ok(r.full > 15000 && r.left <= 2000 && r.most < 60, JSON.stringify(r)); assert.ok(r.long && r.corners > 3 && r.times === 1 && r.same === 12, JSON.stringify(r)); await clean(s)
})
test('half a kilometre over ground that is not on the map yet is looked over in a few steps, and whoever is sent there sets out at once and straight on', async () => {
  const s = await play(`g.plane({ size: [900, 0, 900], mat: 'olive' }); g.state.w = g.character('villager_f_1', { pos: [-420, 3] })`, { blind: true }); await s.run(0.5)
  const r = await s.eval(async (g) => { const { w } = g.state, { nav } = g; void w.goTo([400, 3]); let most = 0, sets = 0; for (let i = 1; i <= 90; i++) { const was = nav.made; await __geco.tick(1); most = Math.max(most, nav.made - was); if (!sets && w.pos.x > -419.99) sets = i } return { most, sets, x: w.pos.x, z: w.pos.z } })
  assert.ok(r.most <= 20, `${r.most} pieces of the map in one step`); assert.ok(r.sets > 0 && r.sets < 15 && r.x > -419 && Math.abs(r.z - 3) < 0.01, JSON.stringify(r)); await clean(s)
})
test('whoever is sent round a wall gets there, however much longer that is than straight on', async () => {
  const s = await play(`g.plane({ size: [500, 0, 900], mat: 'olive' }); const S = g.state; S.ends = {}; [30, 60, 240].forEach((long, i) => { const z = i * 200 - 200; g.box({ pos: [0, 1.5, z], size: [long, 3, 1] }); const e = g.character('villager_f_1', { pos: [0, z - 5] }); g.after(0.5, () => void e.goTo([0, z + 5]).then((ok) => { S.ends[long] = ok })) })`, { blind: true }); await s.run(55)
  assert.deepEqual(await s.eval((g) => g.state.ends), { 30: true, 60: true, 240: true }); await clean(s)
})
test('an order comes to its end, even where every way is shut by something that is not on the map', async () => {
  const s = await play(`g.plane({ size: [300, 0, 300], mat: 'olive' }); const S = g.state; for (const [a, b] of [[-120, -9.5], [-6.5, 6.5], [9.5, 120]]) g.box({ pos: [(a + b) / 2, 1.5, 0], size: [b - a, 3, 1] }); for (const x of [-8, 8]) g.box({ pos: [x, 1.25, 0.2], size: [2.8, 2.5, 2], body: 'dynamic', mass: 90000 })
    S.e = g.character('villager_f_1', { pos: [0, -12] }); g.after(0.5, () => void S.e.goTo([0, 12]).then((ok) => { S.end = [ok, g.time] }))`, { blind: true })
  await s.run(90); const end = await s.eval((g) => g.state.end); assert.ok(end && end[0] === false && end[1] > 20, JSON.stringify(end)); await clean(s)
})
test('when many wait in line an answer takes long: whoever has set out meanwhile stands still before a wall, goes on from there, and nobody asks more than twice', async () => {
  const s = await play(`g.plane({ size: [600, 0, 600], mat: 'olive' }); const S = g.state; S.ends = {}; g.box({ pos: [0, 1.5, -60], size: [60, 3, 1] }); g.box({ pos: [200, 3, 270], size: [8, 6, 8] }); const send = (k: string, e: any, to: [number, number, number]) => void e.goTo(to).then((ok: boolean) => { S.ends[k] = ok })
    S.round = g.character('villager_f_1', { pos: [0, -90] }); S.up = g.character('villager_f_1', { pos: [200, -100] }); g.after(0.5, () => { send('round', S.round, [0, 0, 60]); send('up', S.up, [200, 6, 270]) })`, { blind: true })
  const r = await s.eval(async (g) => {
    // Every answer comes twelve seconds after the last question.
    const P = Object.getPrototypeOf(g.nav), { work, ask } = P, asked = {}, S = g.state; let last = 0; P.ask = function (q) { last = g.clock.tick; asked[q.to.x] = (asked[q.to.x] ?? 0) + 1; return ask.call(this, q) }; P.work = function () { if (g.clock.tick > last + 720) work.call(this) }
    await __geco.run(10); const stands = S.round.pos.z, x = S.round.pos.x; await __geco.run(2); const moved = Math.hypot(S.round.pos.x - x, S.round.pos.z - stands); await __geco.run(80); Object.assign(P, { work, ask }); return { stands, moved, asked, ends: S.ends }
  })
  assert.ok(r.stands > -75 && r.stands < -60 && r.moved < 0.2, JSON.stringify(r)); assert.ok(r.asked[0] <= 2 && r.asked[200] <= 2, JSON.stringify(r)); assert.deepEqual(r.ends, { round: true, up: false }); await clean(s)
})
test('a search that goes on for too long gives the first piece of the way, and from its end the next one is looked for', async () => {
  const s = await play(`g.plane({ size: [400, 0, 400], mat: 'olive' }); for (let i = 0; i < 9; i++) g.box({ pos: [i % 2 ? 12 : -12, 1.5, i * 16 - 64], size: [60, 3, 1] }); const S = g.state; S.e = g.character('villager_f_1', { pos: [0, -76] }); g.after(0.5, () => void S.e.goTo([0, 76]).then((ok) => { S.end = ok }))`, { blind: true })
  const r = await s.eval(async (g) => { const f = g.nav.asker, { go } = f; let cut = 0; f.go = function (n) { const r = go.call(this, n); if (r === 'busy' && this.visited > 40 && this.visited < 9000) { this.visited = 9000; cut++ } return r }; await __geco.run(110); return { cut, end: g.state.end, z: g.state.e.pos.z } })
  assert.ok(r.cut > 1 && r.end === true && r.z > 75, JSON.stringify(r)); await clean(s)
})
test('the map of ways is the same whenever it is made, whatever the waves do just then', async () => {
  const s = await play(`g.world({ biome: 'swamp', size: 400, seed: 'far', sky: false, ambience: false }); g.state.L = g.nav.layer(0.35, 1.8, 0.4, 0.87, true)`, { blind: true }); await s.run(0.5)
  const r = await s.eval(async (g) => { const { L } = g.state, all = []; for (let i = -22; i < 22; i++) for (let j = -22; j < 22; j++) all.push(g.nav.patch(L, i, j)); await __geco.run(7.3); L.patches.clear(); const wet = all.filter((p) => p.area.includes(1)).length; return { wet, other: all.filter((p) => { const q = g.nav.patch(L, p.cx, p.cz); return p === q || p.area.length !== q.area.length || p.area.some((a, i) => a !== q.area[i]) }).length } })
  assert.ok(r.wet > 50, JSON.stringify(r)); assert.equal(r.other, 0, `${r.other} pieces came out otherwise`); await clean(s)
})
test('finds its way over a landscape, round what stands on it', async () => {
  const s = await play(`const w = g.world({ biome: 'meadow', size: 80, flat: [{ at: [0, 0], r: 12 }] }); void w; g.box({ pos: [0, g.groundAt(0, 3) + 1, 3], size: [7, 2.4, 0.5] }); g.state.v = g.character('toy_knight', { pos: [0, 0] })`)
  await s.run(0.2); const r = await s.eval(async (g) => { const p = g.path([0, 0], [0, 6]); let ok; g.state.v.goTo([0, 6]).then((x) => { ok = x }); for (let i = 0; i < 20 && ok === undefined; i++) await __geco.run(0.25); return { n: p?.length, ok, z: g.state.v.pos.z } })
  assert.ok(r.n > 2 && r.ok === true && r.z > 5, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a companion to whom the game names nobody stays with the same person on every machine, whoever plays there', async () => {
  const s = await play(FLOOR + `const S = g.state; S.all = g.players.map((p, i) => g.character('ranger_f', { pos: [i * 16 - 8, 0], control: p, team: 'us' })); S.dog = g.creature('dog', { pos: [1, 3], brain: { kind: 'companion' } }); for (const p of g.players) (p as any).local = p.index === 1 /* so it is where the second one sits */`, { config: 'players: { min: 2, max: 2, split: true }', tool: { players: 2 }, blind: true })
  await s.run(3); const [own, a, b] = await s.eval((g) => [g.player.index, ...g.state.all.map((e) => +g.state.dog.dist(e).toFixed(1))]); assert.equal(own, 1); assert.ok(a < 5.5 && b > 9, `${a} m from the first one, ${b} m from the one who plays here`); assert.deepEqual(await s.errors(), []); await s.close()
})
