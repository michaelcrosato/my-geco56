// What the water does to whoever is in it: people swim wherever it is deep and get out by themselves, blows throw outwards, what floats stays upright, waves carry everybody and set down on the beach what they bring there.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'

const BLIND = { blind: true }, OPEN = `g.sky({ time: 'noon', weather: 'clear' }); const sea = g.state.sea = g.water({ level: 0, kind: 'ocean', waves: 0.5 }); sea.waves = 0;`
/** A lopsided thing, as games have them: a duck with its head far forward. */
const DUCK = `const duck = () => g.model((m) => { m.blob([[0, 0.3, -0.1, 0.42], [0, 0.36, -0.5, 0.2], [0, 0.34, 0.2, 0.36], [0, 0.82, 0.24, 0.3]], 0.16) });`
/** In the page: how far something leans from upright, in degrees. */
const LEAN = () => { window.lean = (e) => Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (e.quat.x ** 2 + e.quat.z ** 2)))) * 57.3 }

test('on a sea without ground whoever goes overboard swims; [x, z] on water is its surface for whatever floats or swims, and its bed for all else', async () => {
  const s = await play(`${OPEN} sea.waves = 0.2; ${DUCK} g.state.raft = g.box({ pos: [0, 0, 0], size: [3, 0.5, 3] }).float({ draught: 0.3 }); g.state.hero = g.character('adventurer_f', { pos: [0, 0.4, 0], control: true }); g.state.fox = g.creature('fox', { pos: [2.6, 1, 0] })
    g.after(3, () => { g.plane({ pos: [100, -5, 0], size: 60 }); g.state.at = { boat: g.vehicle('boat', { pos: [100, 0] }), crate: g.box({ pos: [106, 0], size: 1, body: 'dynamic' }), duck: duck().put({ pos: [112, 0], body: 'dynamic' }).float(), person: g.character('adventurer_f', { pos: [118, 0] }), fox: g.creature('fox', { pos: [94, 0] }), pier: g.box({ pos: [88, 0], size: 1 }), anvil: g.box({ pos: [82, 0], size: 1, body: 'dynamic', tag: 'sinks' }) } })`, BLIND)
  const over = await s.eval(async (g) => { const { hero, fox } = g.state; g.input.set({ dir: { x: 0, z: 1 } }); let low = 0; for (let i = 0; i < 170; i++) { await __geco.tick(1); low = Math.min(low, hero.pos.y) } g.input.set({ dir: { x: 0, z: 0 } }); return { low, doing: hero.doing, fox: fox.doing, y: hero.pos.y, deep: g.water.depth(0, 40) } })
  assert.ok(over.doing === 'swim' && over.fox === 'swim' && over.low > -4 && over.y > -1 && over.deep === 200, JSON.stringify(over)); await s.run(0.5)
  const at = await s.eval((g) => Object.fromEntries(Object.entries(g.state.at).map(([k, e]) => [k, e.pos.y]))); for (const k of ['boat', 'crate', 'duck', 'person', 'fox']) assert.ok(Math.abs(at[k]) < 0.95, `${k} lies at ${at[k]}`); assert.ok(at.pier < -4 && at.anvil < -4, JSON.stringify(at))
  const hop = await s.eval(async (g) => { const { boat } = g.state.at; boat.reset([100, 12]); let high = -9, low = 9; for (let i = 0; i < 90; i++) { await __geco.tick(1); high = Math.max(high, boat.pos.y); low = Math.min(low, boat.pos.y) } return { high, low } }); assert.ok(hop.high < 0.6 && hop.low > -0.5, JSON.stringify(hop)); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a blow throws what floats away from it, from close by as well as from some metres off, and it stays upright', async () => {
  const s = await play(`${OPEN} ${DUCK} g.state.at = [0.3, 0.8, 1.5, 2.2, 3]; g.state.ducks = g.state.at.map((d: number, i: number) => duck().put({ pos: [i * 30, 0, 0], scale: 0.75, body: 'dynamic' }).float()); g.state.buoy = g.model((m) => { m.lathe([[0, -0.6], [0.7, 0], [0.5, 0.6], [0.12, 1.6]]) }).put({ pos: [0, 0, 30] }).float({ drift: 1.5 }); g.state.swims = g.character('ranger_f', { pos: [30, 0, 30] })`, BLIND); await s.eval(LEAN); await s.run(3)
  const r = await s.eval(async (g) => {
    const { at, ducks, buoy, swims } = g.state, x = ducks.map((d) => d.pos.x), b = buoy.pos.x, h = swims.pos.x; ducks.forEach((d, i) => g.water.splash([d.pos.x - at[i], 0], 2)); g.water.splash([b - 1.2, 30], 2); g.water.splash([h - 1.2, 30], 2); let far = 0, back = 0, wild = 0
    for (let i = 0; i < 240; i++) { await __geco.tick(1); far = Math.max(far, buoy.pos.x - b); back = Math.min(back, buoy.pos.x - b, ...ducks.map((d, k) => d.pos.x - x[k])); wild = Math.max(wild, ...ducks.map((d) => lean(d))) } return { off: ducks.map((d, i) => d.pos.x - x[i]), far, back, wild, lean: ducks.map((d) => lean(d)), swims: swims.pos.x - h }
  })
  assert.ok(r.off.every((d) => d > 1), `they went ${r.off.map((d) => d.toFixed(1))} m`); assert.ok(r.off[1] > r.off[4], 'further off it is weaker'); assert.ok(r.back > -0.4, `something was drawn ${r.back} m towards the blow`); assert.ok(r.lean.every((l) => l < 8), `they lean ${r.lean.map(Math.round)} degrees after four seconds`)
  assert.ok(r.far > 0.4 && r.far < 2, `the buoy went ${r.far} m on a rope of 1.5`); assert.ok(r.swims > 0.8, `the swimmer went ${r.swims} m`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a wake carries a swimmer, a creature and a boat that lies there, each less than a loose duck; whoever lies still leaves the water alone', async () => {
  const s = await play(`${OPEN} ${DUCK} g.state.boat = g.vehicle('boat', { style: 'speed', pos: [0, 0, -40] }); g.state.who = [duck().put({ pos: [3, 0, 20], scale: 0.75, body: 'dynamic' }).float(), g.character('adventurer_f', { pos: [3, 0, 32] }), g.creature('fox', { pos: [3, 0, 44] }), g.vehicle('boat', { style: 'speed', driver: false, pos: [4, 0, 58] })]`, BLIND); await s.run(4)
  const r = await s.eval(async (g) => { const { boat, who } = g.state, x = who.map((e) => e.pos.x), awake = g._wakes.waves.tiles.length; boat.drive({ gas: 1 }); for (let i = 0; i < 660; i++) { if (boat.pos.z > 90) boat.drive({ gas: 0 }); await __geco.tick(1) } return { awake, off: who.map((e, i) => e.pos.x - x[i]) } })
  const [duck, person, fox, boat] = r.off; assert.equal(r.awake, 0, 'boats, ducks and swimmers that lie still wake no water'); assert.ok(duck > 3 && person > 1 && fox > 1 && boat > 0.3 && duck > person && person > boat, `they went ${r.off.map((d) => d.toFixed(1))} m`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('what is washed to a beach comes to lie on the sand', async () => {
  const s = await play(`${DUCK} const w = g.world({ biome: 'beach', size: 180, waves: 0.4, landmarks: false, trees: 0, paths: false, height: (x: number, z: number) => Math.max(-5, 2 - (z + 27) * 0.09) }), sea = g.state.sea = w.sea!; sea.waves = 0; const z = g.state.z = -27 + (3 - sea.level) / 0.09; g.state.boat = g.vehicle('boat', { style: 'speed', pos: [60, 0, z + 8] }); g.state.who = [duck().put({ pos: [10, z], scale: 0.75, body: 'dynamic' }).float(), g.prop('crate_wood', { pos: [-4, z], body: 'dynamic' })]`, BLIND); await s.run(2)
  const deep = await s.eval(async (g) => { const { boat, who, z, sea } = g.state, out = []; for (let pass = 0; pass < 4; pass++) { boat.reset([55, z + 5], -Math.PI / 2); for (let i = 0; i < 600; i++) { const near = who.filter((e) => e.pos.x < boat.pos.x + 2)[0], to = Math.max(z - 2, near ? near.pos.z + 2.6 : z), d = Math.atan2(-14, to - boat.pos.z) - boat.yaw; boat.drive({ gas: boat.pos.x > -30 ? 1 : 0, steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(d), Math.cos(d)) * 2.5)) }); await __geco.tick(1) } out.push(who.map((e) => sea.level - g.terrainHeight(e.pos.x, e.pos.z))) } return out })
  assert.ok(deep.at(-1).every((d) => d < 0.18), `they lie where it is ${deep.map((l) => l.map((d) => d.toFixed(2)).join(' and ')).join(', then ')} m deep`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('whoever swims against an edge gets out: creatures up to their own height, and up a ladder everybody', async () => {
  const s = await play(`${OPEN} g.plane({ pos: [0, -5, 0], size: 200 }); [0.4, 0.9, 2.6].forEach((h, i) => g.box({ pos: [i * 10, h / 2 - 2, -8], size: [6, h + 4, 6] })); g.ladder({ at: [20, -3, -4.9], h: 5.6, rot: 0 })`, { ...BLIND, config: `controls: ['jump'], assets: ['adventurer_f', 'fox']` })
  const r = await s.eval(async (g) => { const out = {}; for (const who of ['fox', 'person']) { const e = g.state.e = who === 'fox' ? g.creature('fox', { pos: [0, 0, 9], control: true }) : g.character('adventurer_f', { pos: [0, 0, 9], control: true }); for (const [i, h] of [0.4, 0.9, 2.6].entries()) { e.pos = [i * 10, -0.4, -1]; e.vel = [0, 0, 0]; g.input.set({ dir: { x: 0, z: 0 } }); await __geco.tick(40); g.input.set({ dir: { x: 0, z: -1 } }); let t = 0; while (t < 360 && !(e.pos.y > h - 0.1 && e.grounded)) { await __geco.tick(1); t++ } out[`${who} ${h}`] = t / 60 } g.input.set({ dir: { x: 0, z: 0 } }); e.remove(); await __geco.tick(2) } return out })
  assert.ok(Object.values(r).every((t) => t < 5), JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})

test('at low tide buoys and boats lie over on their side, a raft lies flat, and all float again when the water is back', async () => {
  const s = await play(`const w = g.world({ biome: 'beach', size: 160, waves: 0.2, landmarks: false, trees: 0, paths: false }), sea = g.state.sea = w.sea!; sea.waves = 0; let z = 0; while (g.water.depth(0, z) < 1.1) z += 0.5
    g.state.all = [g.model((m) => { m.lathe([[0, -0.7], [0.62, -0.1], [0.62, 0.2], [0.3, 0.5], [0.14, 1.7]]) }).put({ pos: [0, z] }).float({ drift: 1 }), g.model((m) => { m.loft([[-1.7, 1.1, 0.6, 0.12], [0, 1.4, 0.62, 0.12], [1.3, 1, 0.7, 0.18], [2, 0.08, 0.78, 0.26]], { square: 4, belly: 1.8 }) }).put({ pos: [5, z] }).float(), g.box({ pos: [10, z], size: [2.5, 0.4, 2.5] }).float()]`, BLIND); await s.eval(LEAN); await s.run(2)
  const all = () => s.eval((g) => g.state.all.map((e) => lean(e))); assert.ok((await all()).every((l) => l < 6)); await s.eval((g) => { void g.state.sea.rise(g.state.sea.level - 2.2, 4) }); await s.run(9); const [buoy, boat, raft] = await all(); assert.ok(buoy > 30 && buoy < 65 && boat > 15 && boat < 40 && raft < 12, `they lean ${[buoy, boat, raft].map(Math.round)} degrees`)
  await s.eval((g) => { void g.state.sea.rise(g.state.sea.level + 2.2, 4) }); await s.run(8); assert.ok((await all()).every((l) => l < 6), `afloat again they lean ${(await all()).map(Math.round)}`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a stream carries whatever floats as fast as its flow says, in its middle, and tells it; who stands in it gives way slowly', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 120, water: false, landmarks: false, paths: false, trees: 0, height: (x: number, z: number) => 5 - z * 0.02 }); ${DUCK} g.water({ path: [[0, 5.9, -55], [0, 5, -20], [0, 4.4, 20], [0, 4, 55]], width: 8, flow: 3, depth: 0.95 }); g.state.duck = duck().put({ pos: [0, -40], scale: 0.75, body: 'dynamic' }).float(); g.state.stands = g.character('adventurer_f', { pos: [0.5, -30], control: true })`, BLIND); await s.run(2)
  const r = await s.eval(async (g) => { const { duck, stands } = g.state, a = duck.pos.z, b = stands.pos.z; await __geco.run(4); return { duck: (duck.pos.z - a) / 4, stands: (stands.pos.z - b) / 4, middle: g.water.flow(0, 0).toArray(), bank: g.water.flow(3.6, 0).z, dry: g.water.flow(20, 0).toArray() } })
  assert.ok(r.duck > 2.4 && r.duck < 3.2 && r.stands > 0.1 && r.stands < 1.6, JSON.stringify(r)); assert.ok(Math.abs(r.middle[2] - 3) < 0.1 && r.bank > 0.5 && r.bank < 2, JSON.stringify(r)); assert.deepEqual(r.dry, [0, 0, 0]); assert.deepEqual(await s.errors(), []); await s.close()
})

test('the line of a stream never turns back on itself, however unevenly its points stand; two pools that touch stand equally high there', async () => {
  const code = (await build({ stdin: { contents: `export { smoothLine } from './land'`, resolveDir: path.join(import.meta.dirname, '../engine/world'), loader: 'ts' }, bundle: true, write: false, format: 'esm' })).outputFiles[0].text, { smoothLine } = await import(`data:text/javascript,${encodeURIComponent(code)}`)
  for (const points of [[[0, 7.6, -60], [4, 7.2, -30], [0, 6.8, -4], [0, 6.6, -1], [0, 2.7, 3], [0, 2.6, 8], [-6, 2, 30], [4, 1.4, 60]], [[0, 14, -20], [0, 13, 0], [1, 2, 2]], [[0, 5, -60], [14, 5, -20], [0, 5, -4], [0, 5, -0.5], [0, 2, 3.2], [0, 2, 4], [-16, 2, 20]]]) {
    const line = smoothLine(points.map(([x, , z]) => ({ x, z })), 0.8); assert.ok(line.every((p, i) => !i || p.z > line[i - 1].z - 1e-6), `it runs back at ${JSON.stringify(line.find((p, i) => i && p.z <= line[i - 1].z - 1e-6))}`)
  }
  const s = await play(`g.sky(); g.water({ level: 2, area: { at: [0, -10], size: [8, 20] }, dig: false, waves: 0.3 }); g.water({ level: 2, area: { at: [0, 10], size: [8, 20] }, dig: false, waves: 0 }); g.water({ level: 2, area: { at: [40, 0], size: [8, 20] }, dig: false, waves: 0.3 })`, BLIND)
  const step = await s.eval(async (g) => { let most = 0, high = 0, lone = 0; const [a, b, c] = g.water.all; for (let i = 0; i < 40; i++) { await __geco.tick(7); for (let x = -3.5; x < 4; x += 0.5) { most = Math.max(most, Math.abs(a.height(x, 0) - b.height(x, 0))); high = Math.max(high, Math.abs(a.height(x, -10) - 2)); lone = Math.max(lone, Math.abs(c.height(40 + x, 10) - 2)) } } return { most, high, lone } }); assert.ok(step.most < 1e-6 && step.high > 0.1 && step.lone > 0.1, JSON.stringify(step)); assert.deepEqual(await s.errors(), []); await s.close()
})
