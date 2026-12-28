// A little of everything, really drawn, also where there is no graphics card: every shader can be translated and every draw is legal.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

/** Runs a game in a tiny window, looks at it from some places ([from, to], or what the game says in g.state.views), and expects no word of complaint from the engine or the browser. */
const fine = async (what, code, views, o = {}) => {
  const s = await play(code, { sees: true, page: { width: 240, height: 135 }, ...o }); await s.run(0.2)
  for (const v of views ?? await s.eval((g) => g.state.views)) await s.eval(async (g, [from, to]) => { g.camera.look(from, to, 70); await __geco.run(0.05) }, v)
  await s.page.screenshot(); assert.deepEqual([...await s.errors(true), ...s.complaints], [], what); await s.close()
}
const CAST = `g.character('knight_m', { pos: [0, 4], hold: 'sword_1' }); g.character('toy_knight', { pos: [-2, 6] }); g.creature('fox', { pos: [2, 4] }); g.vehicle('kart', { pos: [-4, 5] }); g.prop('barrel', { pos: [1, 6] }); g.light({ pos: [0, 2, 5], glow: true }); g.fx('fire', [3, 0, 7])`

test('a game that nobody looks at does and counts the same as one that is drawn', async () => {
  const out = []; for (const blind of [false, true]) { const s = await play(`g.sky({ weather: 'rain' }); g.world({ biome: 'forest', size: 100, seed: 5 }); ${CAST}; g.water({ level: 0.4, area: { at: [15, 15], r: 4 } }); g.creature('cat', { pos: [4, 8] }).move({ x: 0, z: 1 })`, { sees: !blind, blind, page: { width: 240, height: 135 } }); await s.run(1); out.push(await s.eval((g) => ({ calls: g.render.info.calls, triangles: g.render.info.triangles, shaders: g.render.gpu.names(), at: g.entities.map((e) => e.pos.toArray()) }))); assert.deepEqual(await s.errors(true), []); await s.close() }
  const [n, m] = out.map((x) => x.triangles); assert.ok(out[0].calls > 30 && n > 1e4 && Math.abs(n - m) < n * 0.002, `${n} triangles drawn, ${m} counted blind`) // a spark more or less is no mistake
  // Where the processor draws, a last pass smooths the edges instead of several samples: one call and one shader more.
  assert.ok(Math.abs(out[0].calls - out[1].calls) <= 1, `calls: ${out[0].calls} drawn, ${out[1].calls} blind`)
  // What is drawn needs the same shaders; as for a player with a card, a few more are made ready for what has not been seen yet.
  const less = (a, b) => { const l = [...b]; return a.filter((x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); return i < 0 }) }, [drawn, blind] = out.map((x) => x.shaders), more = less(blind, drawn); assert.ok(less(drawn, blind).length <= 1, `only drawn: ${less(drawn, blind)}`); assert.ok(more.length <= 4, `only blind: ${more}`)
  assert.deepEqual(out[1].at, out[0].at)
})
test('the listener hears a shader that is wrong', async () => {
  const s = await play(`g.add(new THREE.Mesh(new THREE.BoxGeometry(), new Shader({ name: 'odd', code: '#include globals\\nstruct In { position: vec3f }\\n@vertex fn corner(in: In) -> @builtin(position) vec4f { return g.viewProj * vec4f(in.position, 1); }\\n@fragment fn paint() -> @location(0) vec4f { return vec4f(nonsense); }' })), { pos: [0, 1, 0] })`, { sees: true, page: { width: 240, height: 135 }, imports: 'Shader' })
  let said = ''; for (let i = 0; i < 40 && !/nonsense/.test(said); i++) { await s.run(0.1); await s.page.waitForTimeout(100); said = [...await s.errors(true), ...s.complaints].join('\n') } // a real card tells about it when it has got to it
  assert.match(said, /nonsense/); await s.close()
})
for (const [biome, look, quality, weather] of [['island', 'natural', 'high', 'rain'], ['swamp', 'toon', 'low', 'storm'], ['snow', 'storybook', 'medium', 'snow']]) test(`a landscape with ${weather}, plants, water, people, animals and a kart draws (${biome}, ${look}, ${quality})`, async () => {
  await fine(biome, `g.sky({ weather: '${weather}', time: 17 }); g.world({ biome: '${biome}', size: 120, seed: 3 }); ${CAST}`, [[[0, 6, -10], [0, 1, 5]], [[0, 30, 0], [0, 0, 40]]], { config: `look: '${look}'`, tool: { quality } })
})
test('swarms of every kind draw, by day and at night, for one player and for two', async () => {
  const KINDS = ['spark', 'drop', 'rain', 'dust', 'shard', 'snow', 'leaf', 'petal', 'paper', 'star', 'glint'], code = (time) => `g.sky({ time: ${time}, weather: 'snow', motes: 'leaves' }); g.plane({ size: 40 }); g.box({ pos: [0, 0.5, 4], size: 1 }); g.light({ pos: [2, 2, 3] }); g.fx.define('all', { layers: ${JSON.stringify(KINDS.map((swarm) => ({ swarm, count: 60, shape: 'box', r: 2, h: 2 })))} as any }); g.fx('all', [0, 0.5, 3], { on: g.box({ pos: [0, 0.2, 2], size: 0.2, body: 'none' }), to: [0, 2, 2] })`, views = [[[0, 2, -4], [0, 1, 3]], [[3, 5, 0], [0, 0, 3]]]
  await fine('swarms by day', code(15), views, { tool: { quality: 'high' } }); await fine('swarms at night', `${code(23)}; g.render.split(2); g.render.rigs[1].look([-3, 2, 0], [0, 1, 4])`, views, { tool: { quality: 'medium' } })
})
test('rooms, streets and liquids draw', async () => {
  const MAP = ['##=###=###', '#...#....#', '=...+....=', '#...#..o.#', '##+####+##', '#..~~....#', '#..~~....#', '##=####=##']
  await fine('levels', `g.sky(); const l = ['dungeon', 'house', 'scifi', 'cave', 'city'].map((style, i) => g.level(${JSON.stringify(MAP)}, { style: style as any, at: [i * 60, 0, 0], liquid: (['water', 'lava', 'acid', 'pit', 'water'] as const)[i] })); g.state.views = l.map((x) => [x.at(7, 6).setY(1.8).toArray(), x.at(3, 5).toArray()])`)
})
test('a city that lives draws: cars, lights and people by day, umbrellas and headlights in the rain at night, a dented car without its doors, for one player and for two', async () => {
  const code = (sky, more) => `g.sky(${sky}); const c = g.city({ blocks: [2, 2], cars: 18, people: 50, seed: 3, take: true }), T = c.traffic as any, s = c.streets[0], v = g.vehicle('car', { body: 'real_sedan', breaks: true, lights: true, pos: [s.x, s.z] }); g.player.entity = v; for (let i = 0; i < 6; i++) (v as any)._damage.blow(v.forward.clone().multiplyScalar(i % 2 ? 1 : -1), 18); const [a] = T.near.autos.values(); if (a) T.near.wake(a); ${more}; g.state.views = [[[s.x + 7, 1.7, s.z + 9], [s.x, 1, s.z]], [[s.x + 30, 26, s.z - 30], [s.x, 0, s.z]]]`, o = { imports: 'cityControls', config: 'controls: cityControls()' }
  await fine('a city by day', code('{ time: 15 }', ''), undefined, { ...o, tool: { quality: 'high' } }); await fine('a city at night', code(`{ time: 22, weather: 'rain' }`, 'g.render.split(2); g.render.rigs[1].look([s.x + 20, 3, s.z + 20], [s.x, 1, s.z])'), undefined, { ...o, tool: { quality: 'medium' } })
})
for (const [biome, look, edge, quality] of [['meadow', 'diorama', 'table', 'high'], ['volcano', 'storybook', 'sea', 'low'], ['snow', 'natural', 'land', 'medium'], ['jungle', 'toon', 'clouds', 'high']]) test(`a living board draws: ${biome}, ${edge}`, async () => {
  await fine(biome, `g.board({ biome: '${biome}', edge: '${edge}', size: [18, 12], paths: [[[-10, -3], [0, 2], [10, -1]]], plots: 5, water: [[[-10, 4], [0, -2], [10, 4]]] }); const b = g.builder({ kinds: { archer: {}, mage: {}, tesla: {}, fire: {} } }); ['archer', 'mage', 'tesla', 'fire'].forEach((k, i) => b.build(g.boards[0].plots[i], k, undefined, true)); const s = g.siege({ waves: 3 }); for (const [i, k] of ['shell', 'bat', 'brute'].entries()) s.spawn(k, 0, 4 + i)`, [[[0, 14, -11], [0, 0, 0]], [[3, 2, -6], [0, 0.5, 0]]], { config: `look: '${look}', controls: { pointer: true, confirm: true, cancel: true }`, tool: { quality } })
})
test('arenas draw: floors of every style that warn and fall, every danger, rings along the ground, ice, mud and glue', async () => {
  await fine('arena', `g.sky({ time: 16 }); (['toy', 'cake', 'wood', 'stone', 'metal', 'scifi', 'grass', 'ice', 'glue'] as const).forEach((style, i) => g.floor({ at: [(i % 3 - 1) * 9, 0, Math.floor(i / 3) * 9], r: 4, style, layers: i ? 1 : 2, shape: (['hexagons', 'slices', 'squares'] as const)[i % 3], crumble: { every: 0.1, warn: 0.1, back: 0.3 } }))
    for (const k of ['sweeper', 'hammer', 'spinner', 'cannon', 'fan', 'laser'] as const) g.hazard(k, { starts: 0, warn: 0.1, every: 0.3 }); (['ice', 'oil', 'water', 'mud', 'glue'] as const).forEach((k, i) => g.puddle(k, { at: [i * 2 - 4, 0, 0], r: 0.9 })); g.shockwave([0, 0, 0], { r: 9, power: 0.5 }); g.character('toy_knight', { pos: [0, 0.05, 1], tag: 'player' })`, [[[0, 17, -8], [0, 0, 8]], [[0, 4, -5], [0, 0, 2]], [[-6, 3, 14], [0, 0, 20]]])
})
test('the way there draws: over somebody, over a place, behind a wall, far away, along the ground and up a slope, with and without depth of view', async () => {
  for (const [quality, camera] of [['low', 'third'], ['high', 'iso']]) await fine(`guide ${quality}`, `g.sky({ time: 15 }); g.plane({ size: 300 }); g.box({ pos: [0, 1.5, 9], size: [8, 3, 0.5] }); g.ramp({ pos: [-9, 1, 8], size: [4, 2, 8] }); g.camera.follow(g.character('ranger_f', { pos: [0, 0], control: true }), '${camera}'); g.guide([-9, 2, 16], { route: true }); g.guide(g.character('knight_m', { pos: [3, 14] }), { player: g.player, color: '#7a2010', route: true }); g.after(0.1, () => { g.guide([0, 0, 24], { route: true, r: 5 }) })`, [[[0, 5, -7], [0, 1, 9]], [[0, 4, 90], [0, 0, 24]], [[2, 1, 23], [0, 1, 24]]], { config: `controls: ['jump']`, tool: { quality } })
})
test('abilities draw: a place with its wall of light and how far it goes, a lane, a fan, strength that gathers, whom they strike, dials over heads', async () => {
  const yard = (list) => `g.sky({ time: 15 }); g.plane({ size: 80 }); for (const x of [-6, 0, 6]) g.box({ pos: [x, 0.8, 5], hp: 50, tag: 'enemy' }); g.players.forEach((p, i) => { const h: any = g.character('knight_m', { pos: [i * 6 - 6, 0], control: p, hp: 100, camera: 'third' }), [name, o] = (${list} as any)[i]; g.abilities(h, { [name]: { run() {}, ...o } }); h.power('Haste', { seconds: 60, color: '#6fd0ff' }); p.input.set({ hold: [name] }) })`, names = `controls: ['slam', 'lance', 'sweep']`
  await fine('one', yard(`[['slam', { aim: { size: 2.5, reach: 9 }, charge: 0.1 }]]`), [[[-6, 3, -5], [-6, 0, 5]], [[-6, 14, 0], [-6, 0, 3]]], { config: names }); await fine('three', yard(`[['slam', { aim: true }], ['lance', { aim: { shape: 'line' } }], ['sweep', { aim: { shape: 'cone' } }]]`), [[[0, 3, -8], [0, 0, 5]], [[0, 16, 0], [0, 0, 4]]], { config: `${names}, players: { min: 3, max: 3 }`, tool: { players: 3 } })
})
test('fires, shells and ropes draw: ash and flames, a shell that grows, is struck, breaks and comes back on every kind of body, a hook on its way, holding and coming home, a flask at the mouth', async () => {
  await fine('camp', `g.sky({ time: 21 }); g.plane({ size: 80 }); const hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100, hold: 'sword_1' }), h = g.hook(hero), ring = g.hook.post([0, 6, 8]), foes = [g.character('toy_guard', { pos: [-3, 5], hp: 50 }), g.creature('slime', { pos: [0, 5], hp: 50 }), g.box({ pos: [3, 1, 5], hp: 50 })]; g.hook.post([4, 9]); g.rest([-3, 1]); g.rest([3, 1], { lit: true }); hero.flask = { of: 2 }; hero.hp = 9
    foes.forEach((e, i) => { e.ward({ breaks: ['fire', 'ice', 'heavy'][i], back: 0.15 }); g.after(0.15, () => e.hurt(3, { from: hero, kind: 'shot' })); g.after(0.25, () => e.ward()!.break(hero)) }); g.after(0.05, () => { hero.flask!.drink() }); g.after(0.2, () => { h.throw(ring) })`, [[[0, 3, -5], [0, 1, 4]], [[3, 1.6, 3], [0, 1.4, 0]], [[-5, 3, 8], [0, 1, 4]], [[0, 5, -3], [0, 5, 8]], [[0, 3, -5], [0, 1, 4]]], { config: `controls: ['hook', 'flask', 'interact']` })
})
test('a race track draws', async () => { for (const style of ['neon', 'ice']) await fine(style, `g.sky({ time: 21 }); g.track({ seed: 4, style: '${style}' }); ${CAST}`, [[[0, 40, -60], [0, 0, 0]], [[0, 3, 0], [30, 1, 30]]]) })
test('songs, towns, battles and matches draw, with every mark and light they have', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Kits', look: 'neon', rhythm: { lanes: 4 }, town: true, controls: { pointer: true, confirm: true, cancel: true }, players: { max: 4, bots: true }, assets: ['toy_knight'], play() {}, scenes: {
  song(g, { look }) { const r = g.rhythm({ look, song: 'Neon Harbour', level: 'hard', part: 'chorus' }) as any; g.after(0.2, () => { for (let i = 0; i < 4; i++) r.boards[0].burst(i, i); r.boards[0].miss(1, true); r.tracks[0].power = 5; r.tracks[0].down[2] = true }) },
  town(g, { family }) { const T = g.town({ family, land: family === 'village' ? 'snow' : undefined, season: 'winter', people: 30, hud: false, music: false, keep: false }) as any; T.map('joy'); T.view.land.u.uGrid.value = 1; T.view.land.u.uRing.value.set(0, 0, 5, 1); const h = T.sim.houses[1]; if (h) h.up = 0.5 },
  battle(g, { place, hex }) { const b = g.battle({ place, hex, seed: 5, heroes: ['knight'], foes: '1 raider', music: false }) as any; g.after(0.1, () => b.stage.region('warn', [0, 1, 2], { color: '#ff3a2a', stripes: true, pulse: true })) },
  match(g) { g.sky(); g.cylinder({ pos: [0, -1, 0], r: 8, h: 2 }); const m = g.match({ countdown: 0, arena: { at: [0, 0, 0], r: 8 }, round(_n, m) { m.place([[-2, 0], [2, 0], [0, 2], [0, -2]], (p, at) => { p.think = () => {}; return g.character('toy_knight', { pos: at, control: p, camera: false }) }) } }); g.after(0.3, () => m.arena.close(20)); g.camera.look([0, 8, -9], [0, 0, 0]) },
} })`, { sees: true, page: { width: 320, height: 180 }, tool: { quality: 'high' } })
  for (const [name, p] of [...['road', 'ring', 'fall'].map((look) => ['song', { look }]), ...['village', 'city', 'colony'].map((family) => ['town', { family }]), ['battle', { place: 'roofs' }], ['battle', { place: 'station', hex: true }], ['match', {}]]) {
    await s.eval(async (g, [name, p]) => { await g._enter(name, p); await __geco.run(0.6) }, [name, p]); await s.page.screenshot(); assert.deepEqual([...await s.errors(), ...s.complaints.filter((c) => /shader|wgsl|GPU|WebG/i.test(c))], [], `${name} ${JSON.stringify(p)}`)
  } await s.close()
})
test('what stands on a mark covers it, bumps of the ground do not, and soot on soot does not get black', async () => {
  const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.plane({ size: 40, mat: '#9a9a9a' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 6, -0.01], [0, 0, 0], 40); while (g.players.length > 1) g.players.pop()
    g.box({ pos: [0.93, 0.02, 0], size: [0.5, 0.04, 0.5], mat: '#9a9a9a', body: 'none', shadow: false }); g.box({ pos: [-0.93, 0.2, 0], size: [0.5, 0.4, 0.5], mat: '#9a9a9a', body: 'none', shadow: false })
    const me = g.add(new THREE.Object3D(), { pos: [0, 0, 0] }) as any; me.height = 2.15; me.hp = me.maxHp = 1; g.match({ countdown: 0, still: false, arena: { at: [0, 0, 0], r: 9 }, round() { g.player.entity = me } })`, { sees: true, page: { width: 200, height: 200 }, config: `players: { max: 2, bots: true }` })
  await s.run(1.2); const at = (x, z) => s.eval(async (g, [x, z]) => { const { w, h, data } = await g.render.pixels(), q = g.render.toScreen(new (g.camera.three.position.constructor)(x, 0, z)), i = (Math.round(q.y / g.render.height * h) * w + Math.round(q.x / g.render.width * w)) * 4; return [...data.slice(i, i + 3)] }, [x, z]), grey = (c) => Math.max(...c) - Math.min(...c)
  const free = await at(0, -0.93), low = await at(0.93, 0), high = await at(-0.93, 0); assert.ok(grey(free) > 60 && grey(low) > 60, `the ring is seen on the ground (${free}) and on a slab of four centimetres (${low})`); assert.ok(grey(high) < 25, `but not on a box (${high})`)
  const was = (await at(1.6, 1.6))[1]; await s.eval((g) => { g.decal('scorch', [1.6, -1.6], { size: 1, rot: 1 }); for (let i = 0; i < 8; i++) g.decal('scorch', [1.6, 1.6], { size: 1, rot: 1 }) }); await s.run(1); const one = (await at(1.6, -1.6))[1], all = (await at(1.6, 1.6))[1]
  assert.ok(one < was * 0.85 && all <= one + 3 && all > was * 0.55, `${was} before, ${one} after a fire, ${all} after eight`) // a third of the light is 0.6 of the number
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('a level seen from above draws everything in it: the hero behind walls, unlit things, effects, marks', async () => {
  const s = await play(`const l = g.level(['#########', '#...#...#', '#...+...#', '#...#...#', '#########'], { style: 'cave' }); const h = g.character('toy_knight', { pos: l.at(2, 2), control: true, camera: 'top', tag: 'h' }); g.character('orc', { pos: l.at(6, 2), tag: 'enemy', brain: { attacks: ['ring'] } }); g.creature('slime', { pos: l.at(2, 3) })
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#fff' })); m.position.copy(l.at(3, 1)); g.scene.add(m); g.fx('fire', l.at(1, 1)); g.fx.beacon(l.at(2, 1), { tall: 3 }); g.telegraph({ at: l.at(1, 2), size: 1, seconds: 5, damage: 400 }); g.ghost?.(h); h.wear?.(0.2)`, { sees: true, page: { width: 320, height: 200 } })
  for (let i = 0; i < 4; i++) { await s.run(0.4); await s.eval(() => window.__geco.draw()) } assert.deepEqual(s.complaints.slice(0, 2), []); await s.close()
})
