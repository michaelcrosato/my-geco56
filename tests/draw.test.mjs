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
  const out = []; for (const blind of [false, true]) { const s = await play(`g.sky({ weather: 'rain' }); g.world({ biome: 'forest', size: 100, seed: 5 }); ${CAST}; g.water({ level: 0.4, area: { at: [15, 15], r: 4 } }); g.creature('cat', { pos: [4, 8] }).move({ x: 0, z: 1 })`, { sees: !blind, blind, page: { width: 240, height: 135 } }); await s.run(1); out.push(await s.eval((g) => ({ calls: g.render.info.calls, triangles: g.render.info.triangles, shaders: g.render.info.shaders, at: g.entities.map((e) => e.pos.toArray()) }))); assert.deepEqual(await s.errors(true), []); await s.close() }
  const [n, m] = out.map((x) => x.triangles); assert.ok(out[0].calls > 30 && n > 1e4 && Math.abs(n - m) < n * 0.002, `${n} triangles drawn, ${m} counted blind`) // a spark more or less is no mistake
  // Where the processor draws, a last pass smooths the edges instead of several samples: one call and one shader more.
  for (const k of ['calls', 'shaders']) assert.ok(Math.abs(out[0][k] - out[1][k]) <= 1, `${k}: ${out[0][k]} drawn, ${out[1][k]} blind`)
  assert.deepEqual(out[1].at, out[0].at)
})
test('the listener hears a shader that is wrong', async () => {
  const s = await play(`g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ fragmentShader: 'void main() { gl_FragColor = nonsense; }' })), { pos: [0, 1, 0] })`, { sees: true, page: { width: 240, height: 135 } })
  await s.page.screenshot(); assert.match(s.complaints.join('\n'), /nonsense/); await s.close()
})
for (const [biome, look, quality, weather] of [['island', 'natural', 'high', 'rain'], ['swamp', 'toon', 'low', 'storm'], ['snow', 'storybook', 'medium', 'snow']]) test(`a landscape with ${weather}, plants, water, people, animals and a kart draws (${biome}, ${look}, ${quality})`, async () => {
  await fine(biome, `g.sky({ weather: '${weather}', time: 17 }); g.world({ biome: '${biome}', size: 120, seed: 3 }); ${CAST}`, [[[0, 6, -10], [0, 1, 5]], [[0, 30, 0], [0, 0, 40]]], { config: `look: '${look}'`, tool: { quality } })
})
test('rooms, streets and liquids draw', async () => {
  const MAP = ['##=###=###', '#...#....#', '=...+....=', '#...#..o.#', '##+####+##', '#..~~....#', '#..~~....#', '##=####=##']
  await fine('levels', `g.sky(); const l = ['dungeon', 'house', 'scifi', 'cave', 'city'].map((style, i) => g.level(${JSON.stringify(MAP)}, { style: style as any, at: [i * 60, 0, 0], liquid: (['water', 'lava', 'acid', 'pit', 'water'] as const)[i] })); g.state.views = l.map((x) => [x.at(7, 6).setY(1.8).toArray(), x.at(3, 5).toArray()])`)
})
for (const [biome, look, edge, quality] of [['meadow', 'diorama', 'table', 'high'], ['volcano', 'storybook', 'sea', 'low'], ['snow', 'natural', 'land', 'medium'], ['jungle', 'toon', 'clouds', 'high']]) test(`a living board draws: ${biome}, ${edge}`, async () => {
  await fine(biome, `g.board({ biome: '${biome}', edge: '${edge}', size: [18, 12], paths: [[[-10, -3], [0, 2], [10, -1]]], plots: 5, water: [[[-10, 4], [0, -2], [10, 4]]] }); const b = g.builder({ kinds: { archer: {}, mage: {}, tesla: {}, fire: {} } }); ['archer', 'mage', 'tesla', 'fire'].forEach((k, i) => b.build(g.boards[0].plots[i], k, undefined, true)); const s = g.siege({ waves: 3 }); for (const [i, k] of ['shell', 'bat', 'brute'].entries()) s.spawn(k, 0, 4 + i)`, [[[0, 14, -11], [0, 0, 0]], [[3, 2, -6], [0, 0.5, 0]]], { config: `look: '${look}', controls: { pointer: true, confirm: true, cancel: true }`, tool: { quality } })
})
test('arenas draw: floors of every style that warn and fall, every danger, rings along the ground, ice, mud and glue', async () => {
  await fine('arena', `g.sky({ time: 16 }); (['toy', 'cake', 'wood', 'stone', 'metal', 'scifi', 'grass', 'ice', 'glue'] as const).forEach((style, i) => g.floor({ at: [(i % 3 - 1) * 9, 0, Math.floor(i / 3) * 9], r: 4, style, layers: i ? 1 : 2, shape: (['hexagons', 'slices', 'squares'] as const)[i % 3], crumble: { every: 0.1, warn: 0.1, back: 0.3 } }))
    for (const k of ['sweeper', 'hammer', 'spinner', 'cannon', 'fan', 'laser'] as const) g.hazard(k, { starts: 0, warn: 0.1, every: 0.3 }); (['ice', 'oil', 'water', 'mud', 'glue'] as const).forEach((k, i) => g.puddle(k, { at: [i * 2 - 4, 0, 0], r: 0.9 })); g.shockwave([0, 0, 0], { r: 9, power: 0.5 }); g.character('toy_knight', { pos: [0, 0.05, 1], tag: 'player' })`, [[[0, 17, -8], [0, 0, 8]], [[0, 4, -5], [0, 0, 2]], [[-6, 3, 14], [0, 0, 20]]])
})
test('a race track draws', async () => { for (const style of ['neon', 'ice']) await fine(style, `g.sky({ time: 21 }); g.track({ seed: 4, style: '${style}' }); ${CAST}`, [[[0, 40, -60], [0, 0, 0]], [[0, 3, 0], [30, 1, 30]]]) })
test('a level seen from above draws everything in it: the hero behind walls, unlit things, effects, marks', async () => {
  const s = await play(`const l = g.level(['#########', '#...#...#', '#...+...#', '#...#...#', '#########'], { style: 'cave' }); const h = g.character('toy_knight', { pos: l.at(2, 2), control: true, camera: 'top', tag: 'h' }); g.character('orc', { pos: l.at(6, 2), tag: 'enemy', brain: { attacks: ['ring'] } }); g.creature('slime', { pos: l.at(2, 3) })
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#fff' })); m.position.copy(l.at(3, 1)); g.scene.add(m); g.fx('fire', l.at(1, 1)); g.ghost?.(h); h.wear?.(0.2)`, { sees: true, page: { width: 320, height: 200 } })
  for (let i = 0; i < 4; i++) { await s.run(0.4); await s.eval(() => window.__geco.draw()) } assert.deepEqual(s.complaints.slice(0, 2), []); await s.close()
})
