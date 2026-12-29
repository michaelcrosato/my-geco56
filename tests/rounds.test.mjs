// What a round leaves behind when it is over: nothing on the graphics card, nothing in the page, no notes on the players.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const ROOMS = `const l = g.level('#################\\n#.......#.......#\\n#.......#.......#\\n#.......#.......#\\n####+#######+####\\n#...............#\\n#...............#\\n########+########\\n#...............#\\n#...............#\\n#################', { style: 'asylum', dress: 0 }), S = g.state, hero = g.char = g.character('real_nurse_f', { pos: l.at(2, 2), rot: Math.PI / 2, control: true, camera: 'first', hp: 100 }); g.at = (c, r) => l.at(c, r); `
const HORROR = { config: `look: 'horror', controls: ['interact', 'light', 'sprint', 'fire']` }
const hold = (s, on) => s.eval((g, on) => { g.player.input.set({ hold: on ? ['interact'] : [] }) }, on)

/** Every kind of kit in a few small scenes, each with something under way when it is left. */
const KITS = `import { game, THREE } from 'geco'
const ROAD = [[14, -4], [6, -4], [4, 0], [6, 4], [-2, 4], [-4, 0], [-8, 0], [-14, 0]] as any
game({ title: 'Rounds', controls: { move: true, pointer: true, confirm: true, cancel: true, interact: true, fire: true, jump: true, sprint: true, slam: true, dash: true, heal: true, hook: true, flask: true, flare: true, bag: true, placing: true }, players: { max: 2, bots: true }, play(g) { g.plane({ size: 20 }) }, scenes: {
  ward(g: any) {
    const l = g.level('#########\\n#A..#a..#\\n#...+...#\\n#...#...#\\n#########', { style: 'asylum', rooms: { A: 'records', a: { twin: 'A', wear: 1 } } }), all = g.supply('flare', { count: 2 }), hero = g.character('real_nurse_f', { pos: l.at(2, 2), control: true, camera: 'first', hp: 100 }); hero.torch({ battery: 60 }); hero.arm('pistol'); hero.arm('shotgun')
    for (const [k, c, r] of [['safe', 1, 1], ['lever', 6, 1], ['valve', 7, 3], ['generator', 5, 3], ['fusebox', 7, 1]] as const) g.device(k, { at: l.at(c, r), ...(k === 'safe' ? { code: '1934' } : {}) })
    const h = g.hide({ at: l.at(1, 3) }); g.paper({ at: l.at(3, 3), title: 'A', text: 'Hello ' + g.time }); g.pickup({ shape: 'battery', pos: l.at(3, 2) }); g.pickup({ shape: 'medkit', pos: l.at(2, 3) }); g.pickup({ shape: 'coin', pos: l.at(3, 1) })
    g.character('real_mannequin', { pos: l.at(6, 2) }).statue(); g.replay.keep(3); g.dread(0.5, 'cold'); all.drop(l.at(2, 1)); g.use([l.at(1, 2).x, 1, 0], { run() {} }); g.after(0.2, () => all.use()); g.after(1.4, () => l.cross(hero)); g.after(0.3, () => { hero.hurt(20); g._usable.find((u: any) => u.e === h.entity).o.run(hero, h.entity) }); g.after(0.9, () => { void g.replay({ of: hero, seconds: 0.5 }) })
  },
  watch(g: any) {
    g.plane({ size: 40 }); g.sky({ time: 'night' }); g.light({ pos: [0, 4, 5] }); g.character('toy_rogue_hooded', { pos: [0, 5], control: true, hp: 100 }); g.hide({ at: [6, 6], rot: 3 }); g.hud.eye()
    for (const x of [-4, 0, 4]) g.guard(g.character('toy_guard', { pos: [x, 0], hp: 40, tag: 'enemy' }), { cone: true, patrol: [[x, 0], [x, 6]] }); g.after(0.6, () => g.ai.brains[0].sleep(9)); g.after(0.9, () => g.alarm.raise([0, 5], g.player.entity))
  },
  board(g: any) {
    const board = g.board({ size: [24, 16], paths: [ROAD], plots: 7 }); g.state.gold = 900; const b = g.builder({ kinds: { archer: {}, cannon: {}, frost: {} } }), s = g.siege({ waves: ['14 grunt', '6 slime', '4 brute'] }); ['archer', 'cannon', 'frost'].forEach((k, i) => b.build(board.plots[i + 2], k, undefined, true))
    const r = s.ride(), a = s.giant({ waves: [] }), t = s.train({ every: 0 }); s.storm({ waves: [] }); g.after(0.3, () => s.call()); g.after(1, () => { a.now(); t.now(); r.take(b.built[0]) })
  },
  track(g: any) {
    const r = g.race({ track: g.track({ style: 'asphalt', seed: 1, width: 14, shortcuts: 1, gaps: 1, zones: [{ t: 0.4, kind: 'oil' }], pads: [{ t: 0.1, open: () => g.time > 1 }], ramps: [{ t: 0.6, open: () => g.time < 1 }] }), laps: 1, racers: [{ driver: 'crab' }, {}, {}, { player: true }] }); r.hazard({ t: 0.98, every: 1, warn: 0.3, seconds: 0.3 }); r.hazard({ t: 0.96, model: 'pig', path: 'across' }); r.sweep({ t: 0.9 })
  },
  gates(g: any) {
    g.sky({ time: 'night' }); g.save['ghost:g:1'] ??= { time: 9, run: 'g1;;0;1;!!!!!!!' }; const body = g.model((m: any) => { m.box(1, 0.4, 2).at(0, 0.2) }); g.race({ gates: [[0, 0], [0, 40], [30, 30]], laps: 1, racers: 3, intro: false, countdown: false, ghost: 'g', craft: (who: any) => g.actor(body, { pos: who.pos, rider: who.kind, step(dt: number, input: any, me: any) { me.settle(dt); me.vel.z = 6 } }) })
    const c = g.creature('crab', { pos: [9, 0] }), run = g.record(c); g.after(0.6, () => { g.ghost(run.text(), { like: c, loop: true }); g.ghost(run, { like: 'fox', color: false }); void g.replay({ of: run }) })
  },
  finale(g: any) { g.ceremony({ standings: [{ name: 'A', who: 'crab' }, { name: 'B', who: 'fox', player: true }, { name: 'C', racer: { driver: 'cat' } }] }) },
  ring(g: any) { g.cylinder({ pos: [0, -1, 0], r: 7, h: 2 }); g.match({ to: 2, countdown: 0.2, round(n: number, m: any) { m.place([[-3, 0], [3, 0]], (p: any, at: any) => g.creature(p.index ? 'pig' : 'panda', { pos: at, control: p, camera: false, hp: 50 })) } }); g.vehicle('kart', { pos: [0, 1, 4] }) },
  arena(g: any) {
    g.floor({ r: 5, layers: 2, crumble: { every: 0.3, warn: 0.2, back: 0.5 }, lean: 0.1, style: 'ice' }); for (const k of ['sweeper', 'hammer', 'spinner', 'cannon', 'fan', 'laser']) g.hazard(k, { starts: 0, warn: 0.2, every: 0.6 })
    for (const [i, k] of ['ice', 'oil', 'water', 'mud', 'glue'].entries()) g.puddle(k, { at: [i - 2, 0], r: 0.6, seconds: 1 }); g.shockwave([0, 0, 0], { r: 6, power: 0.5 }); g.creature('pig', { pos: [1, 0.1, 1], physics: 'ball', tag: 'player' })
  },
  errand(g: any) {
    g.plane({ size: 90 }); g.roads.add([[0, -20], [0, 30], [30, 30]], 8); const hero = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }), van = g.vehicle('car', { pos: [4, 0], driver: false }), ann = g.character('villager_f_1', { pos: [-4, 4] })
    void g.lessons([{ say: 'Hold [sprint] to run', seconds: 5 }, { say: 'Press [jump]' }]); void g.mission('Milk', async (m: any) => { m.goal('Get in', { at: van }); m.own(g.box({ pos: [2, 1, 9] })); g.on('ping', () => {}); g.every(0.2, () => {}); g.light({ pos: [0, 2, 9] }); void m.say(ann, 'It is late.'); await m.until(() => van.rider === hero); m.limit(40); m.goal('To the end', { at: [30, 30], route: true }); m.fail(() => g.time > 1.2, 'No'); await m.near([30, 30]) })
    void g.mission('Letters', async (m: any) => { m.goal('Three letters', { of: 'letter' }); for (let i = 0; i < 3; i++) g.pickup({ shape: 'gem', pos: [i * 3, 8], tag: 'letter' }); await m.wait(60) }, { follow: false }); g.after(0.5, () => { van.enter(hero) })
  },
  spells(g: any) {
    g.plane({ size: 60 }); const hero = g.character('knight_m', { pos: [0, 0], control: g.players[0], hp: 100 }); g.camera.follow(hero, 'top'); for (const x of [3, 4, 5]) g.box({ pos: [x, 5], hp: 50, tag: 'enemy' })
    g.abilities(hero, { slam: { every: 3, stock: 2, aim: true, run: (at: any) => { g.explode(at, { r: 2, damage: 9, from: hero }) } }, dash: { charge: 0.3, run() {} }, heal: { every: 5, run() {} } }); hero.power('Chilli', { seconds: 1, speed: 1.5, fx: 'aura' }); hero.power('Snow', { uses: 3 }); hero.mod('mud', { speed: 0.5 })
    const i = g.players[0].input; i.set({ hold: ['slam'] }); g.after(0.4, () => i.set({ hold: [] })); g.after(0.6, () => i.set({ hold: ['dash'] })); g.after(1.2, () => i.set({ hold: ['dash', 'slam'] })); g.after(1.4, () => { i.set({ hold: [] }); void g.aim({ text: 'Where?' }) })
  },
  camp(g: any) {
    g.plane({ size: 60 }); const hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100, hold: 'sword_1', fight: true }), h = g.hook(hero), ring = g.hook.post([0, 6, 8]), foe = g.creature('slime', { pos: [3, 5], hp: 30, tag: 'enemy', brain: 'melee' }), camp = g.rest([-2, 1], { name: 'Camp', upgrades: [{ id: 'a', run() {} }] })
    g.hook.post([4, 9]); hero.flask = { of: 2 }; hero.hp = 50; hero.target = foe; foe.ward({ breaks: 'fire', back: 0.5 }); g.creature('fox', { pos: [9, 9], hp: 5, tag: 'enemy', brain: 'melee' }).die(); g.after(0.1, () => hero.flask.drink()); g.after(0.4, () => { foe.ward().break(); h.throw(ring) }); g.after(0.8, () => { void camp.rest(hero) })
  },
  way(g: any) {
    g.save.$ran = true; const hero = g.creature('fox', { control: g.players[0], tall: 1.5 }); g.runner(hero, { style: 'forest', seed: 1, chaser: 'bear', hearts: 2, ride: 'board', pieces: { all(p: any) { p.low(6, 'left'); p.high(9, 'middle'); p.gap(14); p.mover(20, 'left', { model: { kind: 'pig' } }); p.gift(12, 'middle', 'wings'); p.target(8, 'left'); p.put((at: any) => g.creature('duck', at), 10, 6) } }, patterns: 0.3 }); g.bot(g.players[0], 'runner', { skill: 1 }); hero.power('magnet', { seconds: 1 })
  },
  city(g: any) {
    g.sky({ time: 21, weather: 'rain' }); const c = g.city({ blocks: [2, 2], cars: 14, people: 30, seed: 3, take: true }), T = c.traffic, hero = g.character('casual_m_3', { pos: c.streets[0], control: true, hp: 100 }), law = g.wanted(); g.camera.follow(hero, 'third')
    g.after(0.2, () => { const a = [...T.near.autos.values()][0]; if (a) { hero.pos.set(a.pos.x + Math.cos(a.yaw) * 2.2, a.pos.y + 0.1, a.pos.z - Math.sin(a.yaw) * 2.2); void T.near.take(a, hero) } }); g.after(0.6, () => { law.crime(hero.player, 2); T.scare(hero, 20); for (const v of g.vehicles) v._damage?.blow(new THREE.Vector3(0, 0, 1), 20) })
  },
  garden(g: any) {
    g.world({ biome: 'meadow', size: 60 }); const f = g.field({ at: [0, 6], size: [5, 4], weeds: true, crows: true, warm: true }), b = g.bag({ start: { spade: 1, can: 1, carrot_seeds: 9, lamp: 1 }, money: 50 }), home = g.placing(), hero = g.character('farmer_f', { pos: [0, 2.6], control: g.players[0] }), i = g.players[0].input; g.camera.follow(hero, 'third'); home.put('bed', [5, 0]); home.put('chest', [-5, 0]); home.put('lantern', [3, 0])
    f.squares.forEach((s: any, k: number) => { if (k % 2) { f.do('dig', s); f.do('sow', s, { crop: ['carrot', 'apple', 'pumpkin'][k % 3] }); f.do('water', s) } }); f.pass(40); g.days({ minutes: 1, music: false, letterbox: home.things[1].e, letters: [{ day: 1, from: 'A', text: 'B' }] }); f.crows.wait = 0.1; i.set({ hold: ['interact'] }); g.after(0.6, () => { i.set({ hold: [] }); b.light(3, hero) }); g.after(1.1, () => { void b.trade({ sells: ['carrot_seeds', 'lamp'] }) })
  },
  yard(g: any) {
    g.world({ biome: 'meadow', size: 80 }); const hero = g.character('knight_m', { pos: [0, 0], control: true, hold: { right: 'sword_long' }, fight: true }); for (let i = 0; i < 9; i++) g.box({ pos: [i - 4, 3 + i, 6], size: 0.5 + i / 9, body: 'dynamic' }); g.foe = g.character('orc', { pos: [3, 3], brain: 'melee', hp: 9, corpse: 0.1 })
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(document.createElement('canvas')) })); g.scene.add(mesh); const many = new THREE.InstancedMesh(new THREE.BoxGeometry(), mesh.material, 9); g.scene.add(many); g.after(0.3, () => { g.foe.die(); g.shatter(g.box({ pos: [2, 1, 2] })) })
  },
} })`
test('six rounds of every kit leave as much behind as one: nothing', async () => {
  const s = await play(KITS, { tool: { scene: 'ward' } })
  const round = (name) => s.eval(async (g, name) => { g.over = false; g.go(name, {}, 0); await __geco.run(1.7); const m = g.render.info; let nodes = 0; g.scene.traverse(() => nodes++); return { geometries: m.shapes, textures: m.pictures, entities: g.entities.length, nodes, bodies: g.physics.world.bodies.len(), lamps: g.render.lamps.length, page: document.querySelectorAll('*').length } }, name)
  const most = (a) => Object.fromEntries(Object.keys(a[0]).map((k) => [k, Math.max(...a.map((x) => x[k]))])), names = ['ward', 'watch', 'board', 'track', 'gates', 'finale', 'ring', 'arena', 'errand', 'spells', 'camp', 'city', 'garden', 'yard', 'way'], bad = []
  for (const name of names) { const r = []; for (let i = 0; i < 7; i++) r.push(await round(name)); const first = most(r.slice(1, 4)), last = most(r.slice(4)); for (const k in last) if (last[k] > first[k] + (k === 'nodes' || k === 'entities' || k === 'page' ? 6 : 0)) bad.push(`${name}: ${k} ${r.map((x) => x[k]).join(' ')}`) }
  assert.deepEqual(bad, []); assert.deepEqual(await s.errors(), []); await s.close()
})
test('nothing the engine noted about a player lives on in the next round; what they chose does', async () => {
  const s = await play(`${ROOMS} g.lever = g.device('lever', { at: l.at(6, 2), hold: 0.5, run: () => { S.n = (S.n ?? 0) + 1 } }); const e = g.lever; hero.pos.set(e.pos.x + Math.sin(e.yaw), 0, e.pos.z + Math.cos(e.yaw)); const c = hero.player.camera; c.yaw = hero.player.input.yaw = e.yaw + Math.PI; c.pitch = 0.2`, HORROR)
  await s.eval((g) => { g.player.data.car = 'taxi' }); await s.run(5); await s.eval((g) => { g.char.safe = 0; g.char.hurt(20); g.player.data.$rides = true }); assert.ok(await s.eval((g) => g.player.data.$jolt) > 5)
  await s.eval((g) => g.restart(0)); await s.run(0.4); await hold(s, true); await s.run(1.2); assert.deepEqual(await s.eval((g) => [g.state.n, g.player.data.car, g.player.data.$rides]), [1, 'taxi', undefined]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('whoever is taken out of the world takes torch, hands and gun along', async () => {
  const s = await play(`${ROOMS} g.now = () => { const h = g.char = g.character('real_nurse_f', { pos: l.at(2, 2), control: true, camera: 'first', hp: 100 }); h.torch(); h.arm('pistol') }; hero.torch(); hero.arm('pistol')`, HORROR), look = () => s.eval((g) => [g.torches.size, g.render.lamps.filter((l) => l.enabled && l.beam).length, g.scene.children.filter((o) => o.name === 'first person').length])
  await s.run(0.5); const was = await look(), mem = () => s.eval((g) => { const m = g.render.info; return [m.shapes, m.pictures] }), swap = async () => { await s.eval((g) => { g.char.remove(); g.now() }); await s.run(0.4) }; assert.deepEqual(was, [1, 1, 1]); await swap(); assert.deepEqual(await look(), was)
  await swap(); const a = await mem(); for (let i = 0; i < 3; i++) await swap(); const b = await mem(); assert.ok(b[1] <= a[1] && b[0] <= a[0] + 21, `${a} then ${b}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a fire burns in the second round as in the first, also when the round brings new effects of its own', async () => {
  // The looks of all effects are one table on the graphics card. It is given back between rounds, and comes again whole.
  const s = await play(`g.sky({ indoor: '#000000' }); g.camera.look([0, 1.4, 4], [0, 0.9, 0]); if ((g.sceneParams as any)?.more) { g.fx.define('own', { ...g.fx.recipe('sparkle'), seconds: 1 }); g.fx('own', [0, -20, 0]) } g.state.light = () => g.fx('fire', [0, 0, 0], { light: false, sfx: false })`, { sees: true })
  const sharp = (await import('sharp')).default, burns = async () => { const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let n = 0; for (let i = 0; i < info.width * info.height * 3; i += 3) if (data[i] > 150 && data[i] > data[i + 2] + 60) n++; return Math.round(n / (info.width * info.height) * 1e6) }
  const round = async () => { await s.run(0.3); await s.eval((g) => { g.state.light() }); await s.run(1.2); return burns() }, first = await round(); assert.ok(first > 150, `${first} bright points in a million in the first round`)
  await s.eval((g) => { g.go('play', { more: true }) }); await s.run(0.5); const second = await round(); assert.ok(second > first * 0.5, `${second} bright points in a million in the second round, ${first} in the first`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('rounds of a second, one after the other: what the old ones drew and wore does not wait for its time to be forgotten', async () => {
  const s = await play(KITS, { tool: { scene: 'yard' } }), r = []
  for (let i = 0; i < 7; i++) r.push(await s.eval(async (g) => { g.over = false; g.go('yard', {}, 0); await __geco.run(1); const { drawer } = g.render.pipeline; return { things: drawer.all.size, materials: g.render.gpu.dresses.size } }))
  for (const k of ['things', 'materials']) assert.ok(r[6][k] <= Math.max(r[2][k], r[3][k]) + 2, `${k}: ${r.map((x) => x[k]).join(' ')}`); await s.close()
})
test('a round that is over can go: nothing the engine has kept leads back to what stood in it', async () => {
  const s = await play(`g.plane({ size: 20 }); g.character('ranger_f', { control: true }); const place = new THREE.Group(), m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 3); place.add(m); g.scene.add(place); ((window as any).old ??= []).push(new WeakRef(place))`)
  for (let i = 0; i < 4; i++) await s.eval(async (g) => { g.go('play', {}, 0); await __geco.run(0.6) })
  const cdp = await s.page.context().newCDPSession(s.page); let left; for (let i = 0; i < 6 && (!left || left.slice(0, 3).includes(true)); i++) { await cdp.send('HeapProfiler.collectGarbage'); left = await s.eval(async () => { await new Promise((r) => setTimeout(r, 60)); return window.old.map((r) => !!r.deref()) }) }
  assert.equal(left.length, 5); assert.deepEqual(left.slice(0, 3), [false, false, false], left.join()); await s.close()
})
