// Light in the air and banks of fog: what rules may count on, the same with every card and none; and that light is seen on its way, with shadows in it, quiet, without a trail and without a veil over everything.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected ${b}`)

// ---- fog as a rule ----
test('fog is as thick at a place, and hides as much, at every quality; it thins out upwards and to its sides', async () => {
  const all = []; for (const quality of ['low', 'high']) {
    const s = await play(`g.sky(); g.plane({ size: 80, mat: 'olive' }); g.state.m = g.mist({ at: [0, 10], size: [12, 2, 8] }); g.state.ball = g.mist({ at: [30, 0], r: 3, density: 2 })`, { tool: { quality } }); await s.run(0.5)
    all.push(await s.eval((g) => { const m = g.state.m, at = (x, y, z) => +m.at([x, y, z]).toFixed(4); return { foot: at(0, 0.1, 10), half: at(0, 1.2, 10), top: at(0, 1.9, 10), side: at(5.6, 0.1, 10), out: at(0, 0.1, 20), sum: +g.mist.at([30, 2.5, 0]).toFixed(4), through: +g.mist.clear([0, 0.3, 0], [0, 0.3, 20]).toFixed(4), over: g.mist.clear([0, 2.5, 0], [0, 2.5, 20]), short: +g.mist.clear([0, 0.3, 8], [0, 0.3, 10]).toFixed(4), sees: g.canSee([0, 0.3, 0], [0, 0.3, 20]), above: g.canSee([0, 2.5, 0], [0, 2.5, 20]) } })); assert.deepEqual(await s.errors(true), []); await s.close()
  }
  const a = all[0]; assert.deepEqual(a, all[1]); assert.equal(a.foot, 1); assert.ok(a.half < 1 && a.half > 0.05 && a.top === 0 && a.side < 0.6 && a.out === 0, JSON.stringify(a)); assert.equal(a.sum, 2)
  assert.ok(a.through < 0.12 && a.over === 1 && a.short > 0.4 && a.short < 0.5, JSON.stringify(a)); assert.deepEqual([a.sees, a.above], [false, true])
})
test('a guard sees somebody in the open, nobody in the fog, and somebody who stands up out of it', async () => {
  const s = await play(`g.sky(); g.plane({ size: 80, mat: 'olive' }); const guy = (z: number, tag: string) => g.capsule({ pos: [0, 0.9, z], r: 0.35, h: 1.8, body: 'kinematic', hp: 50, tag })
    const e = guy(0, 'guard'), me: any = guy(9, 'player'); me.team = 'us'; g.brain(e, { kind: 'melee', sight: 16, notice: 0.2, speed: 0.01 }); g.state.b = e.brain; g.state.me = me; g.state.m = g.mist({ at: [0, 9], size: [16, 3, 12], density: 1.2 })`)
  const seen = () => s.eval((g) => { const b = g.state.b; return [b.senses.canSee(g.state.me), b.level] }); await s.run(2); assert.deepEqual(await seen(), [false, 'calm'], 'deep in the fog'); await s.eval((g) => { g.state.m.size.y = 0.9 }); assert.equal((await seen())[0], true, 'the fog reaches only to the knees')
  await s.eval((g) => { g.state.m.size.y = 3; g.state.m.density = 0 }); await s.run(1.5); assert.deepEqual(await seen(), [true, 'alert'], 'no fog'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('smoke comes, stays and goes; a bank moves, changes and ends; a level has fog on its floors', async () => {
  const s = await play(`g.sky(); const l = g.state.l = g.level('#####\\n#...#\\n#...#\\n#####', { style: 'crypt', mist: 0.5 }); g.state.c = l.at(2, 1); g.state.smoke = null`); await s.run(1)
  const at = (y = 0.2) => s.eval((g, y) => g.mist.at([g.state.c.x, g.state.c.y + y, g.state.c.z]), y); assert.ok(await at() > 0.8 && await at(1.5) === 0, `on the floor ${await at()}`); await s.eval((g) => { g.state.l.mist = 0 }); assert.equal(await at(), 0); await s.eval((g) => { g.state.l.mist = 1 }); assert.ok(await at(0.4) > 1, `up to the hips ${await at(0.4)}`); await s.eval((g) => { g.state.l.mist = 0 })
  await s.eval((g) => { g.state.smoke = g.mist({ at: [40, 1, 40], r: 2, density: 3, seconds: 4 }) }); const smoke = () => s.eval((g) => +g.state.smoke.at([40, 2.7, 40]).toFixed(2)), life = [await smoke()]; for (const t of [0.7, 1, 1.6, 1]) { await s.run(t); life.push(await smoke()) }
  assert.ok(life[0] === 0 && life[1] === 3 && life[2] === 3 && life[3] < 2 && life[3] > 0 && life[4] === 0, life.join()); assert.equal(await s.eval((g) => g.state.smoke.alive), false)
  await s.eval((g) => { const m = g.state.m = g.mist({ at: [60, 0, 0], size: [4, 2, 4] }); m.pos.x = 70 }); await s.run(3); assert.deepEqual(await s.eval((g) => [g.mist.at([60, 0.1, 0]), g.mist.at([70, 0.1, 0])]), [0, 1]); await s.eval((g) => g.state.m.remove(1)); await s.run(0.5); const going = await s.eval((g) => g.mist.at([70, 0.1, 0])); assert.ok(going > 0.2 && going < 0.8, `going: ${going}`); await s.run(1); assert.equal(await s.eval((g) => g.state.m.alive), false)
  await s.eval((g) => g.state.l.remove()); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('where clouds stand for fog, on weak devices, every player in split screen has them on their own floor', async () => {
  const s = await play(`g.state.l = g.level(['#'.repeat(26), '#' + '.'.repeat(24) + '#', '#'.repeat(26)], { style: 'crypt', mist: 0.8, dress: 0 })`, { blind: true, config: `controls: ['jump'], players: { min: 2, max: 2, split: true }`, tool: { quality: 'low' } }), n = await s.eval(async (g) => {
    const { l } = g.state, at = [l.at(2, 1), l.at(23, 1)]; at.forEach((p, i) => g.players[i].camera.look([p.x, p.y + 1.6, p.z], [0, p.y + 1, p.z])); await __geco.run(0.3); __geco.draw(); const { geometry: { attributes: { spot }, instanceCount: n } } = g.render.pipeline.late.children.find((x) => x.name === 'mist'); return at.map((p) => Array.from({ length: n }, (_, i) => Math.abs(spot.array[i * 4] - p.x) < 8).filter(Boolean).length)
  }); assert.ok(n[0] > 5 && n[1] > 5, `${n} clouds round the two`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('mistakes about fog say how to mend them', async () => {
  const s = await play(`g.sky()`), wrong = async (o) => s.eval((g, o) => { try { g.mist(o); return 'it was fine' } catch (e) { return e.message } }, o)
  assert.match(await wrong({ size: [1, 1, 1] }), /"at" is missing[\s\S]*rests on the ground/); assert.match(await wrong({ at: [0, 0], size: [3, 1, 3], r: 2 }), /size and r/); assert.match(await wrong({ at: [0, 0], size: [3, 0, 3] }), /three lengths/); assert.match(await wrong({ at: [0, 0], thickness: 2 }), /thickness/); assert.match(await wrong({ at: [0, 0], pos: [1, 1] }), /pos/); await s.close()
})
test('every shader of the air is sound, in rooms and outside, and is ready before the scene is shown', async () => {
  for (const place of [`g.sky({ time: 'golden' }); g.plane({ size: 50, mat: 'olive' })`, `g.level('#####\\n#.*.#\\n#...#\\n#####', { style: 'asylum' })`]) {
    const s = await play(`${place}; g.mist({ at: [0, 0], size: [4, 1, 4] }); g.camera.look([0, 1.5, 0], [0, 1, 5], 60)`, { tool: { quality: 'high' }, blind: true }); await s.run(0.3); assert.deepEqual(await s.eval((g) => { const P = g.render.pipeline; return [P.eyes.air.value.w, P.air.banks.length, g.render.gpu.turns.AIR, g.render.info.late] }), [1, 1, true, []]); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})

test('four players at one screen share the cells of one, and what a view kept is given back when it ends', async () => {
  const s = await play(`g.sky({ time: 'golden' }); g.plane({ size: 50, mat: 'olive' })`, { tool: { quality: 'high' }, blind: true, page: { width: 1280, height: 720 } }), cells = () => s.eval((g) => { const l = [...g.render.pipeline.air.grids.values()]; return [l.length, l.reduce((n, q) => n + q.w * q.h, 0), l[0].d] })
  await s.run(0.2); const [one, own, deep] = await cells(); assert.equal(one, 1); assert.ok(own > 12000 && own < 16000 && deep === 64, `${own} cells in ${deep} layers`); await s.eval((g) => { g.render.split(4) }); await s.run(0.2); const [, all] = await cells(); assert.ok(all < own * 2.3, `${all} cells for four, ${own} for one`)
  await s.run(3); const [four, shared] = await cells(); assert.equal(four, 4); assert.ok(shared < own * 1.3, `${shared} cells for four, ${own} for one`); assert.deepEqual(await s.errors(true), []); await s.close()
})

// ---- what one sees ----
/** The mean brightness of parts of the picture, 0..255, each [x, y, width, height] from 0 to 1. */
const parts = async (s, ...list) => { const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H, channels: n } = info; return list.map(([x, y, w, h]) => { let sum = 0, k = 0; for (let j = Math.floor(y * H); j < (y + h) * H; j++) for (let i = Math.floor(x * W); i < (x + w) * W; i++, k++) sum += data[(j * W + i) * n] * 0.2126 + data[(j * W + i) * n + 1] * 0.7152 + data[(j * W + i) * n + 2] * 0.0722; return sum / k }) }
/** All pixels, and how far two pictures lie apart: on the whole, and the hundredth part that differs most. */
const pixels = async (s) => (await sharp(await s.page.screenshot()).removeAlpha().greyscale().raw().toBuffer()), apart = (a, b) => { const d = [...a].map((v, i) => Math.abs(v - b[i])).sort((x, y) => y - x); return [d.reduce((n, v) => n + v, 0) / d.length, d[d.length / 100 | 0]] }
const draw = (s, n = 1, fresh = false) => s.page.evaluate(([n, fresh]) => { if (fresh) __geco.g.render.pipeline.cut(); for (let i = 0; i < n; i++) __geco.draw(1e-6) }, [n, fresh])
/** A black wall, and a beam before it from the right to the left, past a post in the middle. */
const HALL = `g.render.pipeline.air.dust = 0.02; g.box({ pos: [0, 2, 9], size: [14, 6, 0.4], mat: '#101010' }); g.box({ pos: [0, -0.1, 5], size: [14, 0.2, 9], mat: '#101010' }); g.box({ pos: [0, 1.5, 6], size: [0.5, 1.6, 4], mat: '#101010' }); const l = g.state.l = g.light({ pos: [-5, 1.5, 6], toward: [5, 1.5, 6], cone: 0.5, power: 12, range: 16, shadow: true }); g.camera.look([0, 1.5, -1], [0, 1.5, 6], 60); g.render.pipeline.post.grain = 0; g.render.pipeline.post.auto = 0`

test('a beam is seen from the side with the shadow of what stands in it; it stands still when nothing moves, is right at once, and leaves nothing behind when it swings away', async () => {
  const s = await play(HALL, { sees: true, tool: { quality: 'high' } }); await s.run(0.2); await draw(s, 1, true); const first = await pixels(s); await draw(s, 40); const later = await pixels(s), [before, behind, over, beside] = await parts(s, [0.6, 0.47, 0.1, 0.06], [0.33, 0.47, 0.06, 0.06], [0.6, 0.24, 0.1, 0.06], [0.33, 0.3, 0.06, 0.04])
  assert.ok(before > over + 6, `the beam ${before.toFixed(1)} is no brighter than the dark above it ${over.toFixed(1)}`); assert.ok(behind < over + (before - over) * 0.45, `behind the post it is ${behind.toFixed(1)}, before it ${before.toFixed(1)}`); assert.ok(beside > behind + 2, `beside the shadow ${beside.toFixed(1)}, in it ${behind.toFixed(1)}`)
  const start = apart(first, later); assert.ok(start[0] < 0.6 && start[1] <= 4, `the first picture differs from the fortieth by ${start}`); await draw(s, 1); const still = apart(later, await pixels(s)); assert.ok(still[0] < 0.15 && still[1] <= 1, `it flickers: ${still}`)
  // the lamp turns away between two pictures: what it lit has to be dark again in the next ones
  const old = [0.6, 0.47, 0.1, 0.06]; await s.eval((g) => g.state.l.dir.set(-0.3, 1, -0.4).normalize()); await draw(s, 2); const [after] = await parts(s, old); await draw(s, 1, true); await draw(s, 6); const [never] = await parts(s, old); assert.ok(after - never < (before - never) * 0.05, `two pictures later there is a trail: ${after.toFixed(1)}, without one ${never.toFixed(1)}, the beam was ${before.toFixed(1)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a strong lamp glows where it hangs, and the air half-way across its room stays dark', async () => {
  const s = await play(`g.sky({ indoor: '#060606' }); g.box({ pos: [0, 2, 9], size: [22, 7, 0.4], mat: '#101010' }); g.box({ pos: [0, -0.1, 5], size: [22, 0.2, 9], mat: '#101010' }); g.light({ pos: [-3.4, 1.6, 8], color: '#ffb060', power: 8, range: 12 }); g.camera.look([0, 1.5, -1], [0, 1.5, 6], 60); Object.assign(g.render.pipeline.post, { grain: 0, auto: 0, bloom: 0, rays: 0.7 })`, { sees: true, page: { width: 480, height: 270 }, tool: { quality: 'high' }, config: "look: 'cinematic'" }); await s.run(0.2)
  const at = await s.eval((g) => [[-3.4, 2.1, 8], [0, 2.4, 8.7]].map(([x, y, z]) => { const p = g.render.toScreen(g.camera.three.position.clone().set(x, y, z)); return [p.x / g.render.width - 0.02, p.y / g.render.height - 0.03, 0.04, 0.06] })); await draw(s, 8, true); const lit = await parts(s, ...at); await s.eval((g) => { g.render.pipeline.post.rays = 0 }); await draw(s, 8, true); const [beside, across] = (await parts(s, ...at)).map((v, i) => lit[i] - v)
  assert.ok(beside > 1, `beside the lamp the air adds ${beside.toFixed(1)}`); assert.ok(across < beside * 0.5, `half-way across the room it adds ${across.toFixed(1)}, beside the lamp ${beside.toFixed(1)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the sun cuts a beam through a slit in a roof', async () => {
  const s = await play(`g.sky({ time: 11, weather: 'clear' }); const M = { mat: '#141414' }; g.box({ pos: [0, -0.1, 5], size: [18, 0.2, 18], ...M }); g.box({ pos: [0, 3, 13], size: [18, 6, 0.4], ...M }); g.box({ pos: [0, 3, -4], size: [18, 6, 0.4], ...M }); for (const x of [-1, 1]) { g.box({ pos: [x * 9, 3, 5], size: [0.4, 6, 18], ...M }); g.box({ pos: [x * 4.9, 6, 5], size: [8.8, 0.3, 18], ...M }) } g.camera.look([0, 1.6, -3], [0, 2.6, 8], 60); g.render.pipeline.post.grain = 0`, { sees: true, tool: { quality: 'high' } }); await s.run(0.3); await draw(s, 6, true)
  const [beam, left, right] = await s.eval((g) => { const d = g.render.sun.position.clone().normalize(), at = d.clone().multiplyScalar(-3.4 / d.y).add({ x: 0, y: 6, z: 7 }); return [0, -3, 3].map((x) => { const p = g.render.toScreen(at.clone().setX(at.x + x)); return [p.x / g.render.width - 0.015, p.y / g.render.height - 0.02, 0.03, 0.04] }) }), [lit, a, b] = await parts(s, beam, left, right); assert.ok(lit > a + 4 && lit > b + 4, `in the beam ${lit.toFixed(1)}, beside it ${a.toFixed(1)} and ${b.toFixed(1)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a meadow at noon does not turn milky; fog hides what stands in it, on good cards and on weak ones', async () => {
  for (const quality of ['high', 'low']) {
    const s = await play(`g.sky({ time: 13, weather: 'clear' }); g.plane({ size: 200, mat: 'grass_lawn' }); g.box({ pos: [-2.5, 1, 9], size: [2, 2, 1], mat: '#0c0c0c' }); g.box({ pos: [2.5, 1, 9], size: [2, 2, 1], mat: '#0c0c0c' }); g.camera.look([0, 1.6, 0], [0, 1.2, 9], 50); g.render.pipeline.post.grain = 0`, { sees: true, tool: { quality } }); await s.run(0.3); await draw(s, 2, true); const with_ = await pixels(s), box = [0.24, 0.42, 0.08, 0.12], other = [0.68, 0.42, 0.08, 0.12], [dark, same] = await parts(s, box, other)
    if (quality === 'high') { await s.eval((g) => { g.state.air = g.render.pipeline.quality.air; g.render.pipeline.quality.air = [0, 0] }); await draw(s, 2, true); const d = apart(with_, await pixels(s)); assert.ok(d[0] < 3, `the air changes the meadow by ${d}`); await s.eval((g) => { g.render.pipeline.quality.air = g.state.air }) }
    await s.eval((g) => { g.mist({ at: [3.2, 7], size: [4.4, 4, 3], density: 2.5 }) }); await s.run(2.2); await draw(s, 3, true); const [hidden, open] = await parts(s, box, other); assert.ok(hidden > dark + 60, `${quality}: in the fog a black box is ${hidden.toFixed(0)}, without it ${dark.toFixed(0)}`); assert.ok(open < same + 25, `${quality}: beside the fog it is ${open.toFixed(0)}, before ${same.toFixed(0)}`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
