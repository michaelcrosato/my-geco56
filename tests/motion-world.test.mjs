// The world pushes back (engine/char/motion/sets/falls.ts, low.ts, water.ts): blows, walls and kerbs, ice and coals, narrow places, water.
// Each thing does to him what it should, and only where it is; he has himself again soon; and whatever comes together, he is never lost.
// How each of them looks is watched in tests/motion-scenes.test.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a}, not ${b} ± ${d}`)
/** A wide floor, a hero whom a player steers, and things. */
const lawn = (code = '', hero = 'skills: true', tool) => play(`const floor = g.box({ size: [600, 1, 600], pos: [0, -0.5, 0], body: 'static' }); const h: any = g.state.h = g.character('adventurer_f', { control: true, camera: { mode: 'third', yaw: 0 }, ${hero} }); const box = (x: number, y: number, z: number, w: number, k: number, d: number, more: any = {}) => g.box({ pos: [x, y + k / 2, z], size: [w, k, d], body: 'static', ...more }); void h; void box; void floor\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact']`, tool })
/** In the page: what a test does with him. go(keys, steps) holds the stick and buttons so long and gives back the moves he came to. */
const KIT = `const h = g.state.h, b = h._rules.b, T = (n) => window.__geco.tick(n), set = (x, z, hold = [], press = []) => g.player.input.set({ dir: { x, z }, hold, press }), speed = () => Math.hypot(h.vel.x, h.vel.z), name = () => b.body.name
  const put = async (x, y, z, yaw = 0) => { set(0, 0); h.vel.set(0, 0, 0); h.pos.set(x, y, z); h.yaw = yaw; h._snap(); await T(40) }, until = async (f, most = 300) => { let n = 0; while (!f() && n < most) { await T(1); n++ } return n }
  const go = async (steps, x, z, hold = [], press = []) => { const moves = []; for (let i = 0; i < steps; i++) { set(x, z, hold, i ? [] : press); await T(1); if (moves.at(-1) !== name()) moves.push(name()) } return moves }, blow = (o, from = [0, h.pos.y, h.pos.z + 5]) => h.hurt(0, { from, ...o })`
const ask = (s, code, arg) => s.eval(`async (g, arg) => { ${KIT}\n${code} }`, arg)
const clean = async (s) => { assert.deepEqual(await s.errors(), []); await s.close() }

test('blows: a light one is only felt, a hard one makes him stagger, a very hard one throws him off his feet; on the ground and just before it a press brings him on', async () => {
  const s = await lawn(''), r = await ask(s, `const out = {}, hit = async (o, from) => { await put(0, 0, 0); blow(o, from); return go(1, 0, 0) }
    // Pushed, but not lifted: he stays on his feet.
    await hit({ weight: 0.3, push: 6 }); out.light = [name(), h.grounded, speed()]
    await hit({ weight: 0.6, push: 6 }); out.hard = [name(), h.grounded]; out.back = await go(40, 0, 0); out.gone = h.pos.z; await hit({ weight: 0.6, push: 6 }); await go(15, 0, 0); out.leap = await go(2, 0, 1, [], ['jump'])
    // From before him onto his back, from behind onto his face, high up head over heels.
    for (const [k, o, from] of [['front', { weight: 1, push: 7 }], ['behind', { weight: 1, push: 7 }, [0, 0, -5]], ['high', { weight: 1, push: 5, lift: 9 }]]) { await hit(o, from); out[k] = [name(), ...await go(190, 0, 0)] }
    // Down for so long with the stick held, and with a press.
    out.lies = {}; for (const [k, press] of [['stick', []], ['jump', ['jump']], ['roll', ['roll']]]) { await hit({ weight: 1, push: 7 }); await until(() => b.on === 'down'); await go(5, 1, 0); const t = g.time, m = await go(1, 1, 0, [], press); await until(() => { set(1, 0); return b.on === 'ground' && speed() > 1 }, 200); out.lies[k] = [g.time - t, m[0]] }
    // The first press counts, if it comes in time.
    out.saves = {}; for (const early of [24, 9, 3]) { await hit({ weight: 1, push: 5, lift: 9 }); let was; for (let n = 0; !h.grounded && n < 200; n++) { const l = b.around.landing(); const at = l && l.t * 60 <= early && !was; set(0, 0, [], at ? ['roll'] : []); if (at) was = true; await T(1) } out.saves[early] = await go(25, 0, 1) }
    // Somebody without the skill, and somebody who holds up a shield.
    h.skills.falls = false; await hit({ weight: 1, push: 7 }); out.today = await go(30, 0, 0); return out`)
  assert.deepEqual(r.light.slice(0, 2), ['go', true]); assert.ok(r.light[2] > 1, 'he feels it'); assert.deepEqual(r.hard, ['stagger', true]); assert.deepEqual(r.back, ['stagger', 'go']); assert.ok(r.gone < -0.7 && r.gone > -2.2, `thrown back ${r.gone} m`); assert.equal(r.leap.at(-1), 'jump')
  assert.deepEqual(r.front.filter((x, i, l) => l.indexOf(x) === i), ['knockdown', 'floored', 'get_up', 'go']); assert.deepEqual(r.behind.filter((x, i, l) => l.indexOf(x) === i), ['pitched', 'face_down', 'push_up', 'go']); assert.equal(r.high[0], 'flung')
  assert.ok(r.lies.stick[0] < 0.9 && r.lies.jump[0] < 0.5 && r.lies.roll[0] < 0.8, JSON.stringify(r.lies)); assert.equal(r.lies.jump[1], 'spring_up'); assert.equal(r.lies.roll[1], 'roll_aside')
  assert.ok(r.saves[24].includes('floored'), `too early: ${r.saves[24]}`); for (const k of [9, 3]) assert.ok(r.saves[k].includes('roll_off') && !r.saves[k].includes('floored'), `${k} steps before the ground: ${r.saves[k]}`); assert.ok(!r.today.some((m) => /knock|floor/.test(m)), `without the skill: ${r.today}`); await clean(s)
})

test('walls and kerbs: only who flies into a wall bounces off it, a jump at once kicks him away from it; a sill trips him at a run, and a landing between soft and hard he rolls off', async () => {
  const s = await lawn(`box(0, 0, 12, 8, 6, 1); box(40, 0, 6, 8, 0.12, 0.25, { tag: 'trips' }); box(60, 0, 6, 8, 0.12, 0.25); box(80, 0, -4, 6, 3.4, 8)`), r = await ask(s, `const out = {}
    await put(0, 0, 0); out.run = await go(150, 0, 1); await put(0, 0, 0); out.sprint = await go(150, 0, 1, ['sprint']); await put(0, 0, 9); out.turns = [...await go(26, 0, 1, ['sprint']), ...await go(12, 0, -1, ['sprint'])]; out.away = h.vel.z
    const dive = async (then) => { await put(0, 0, 4); await go(40, 0, 1, ['sprint']); const m = await go(20, 0, 1, ['sprint'], ['roll']); await until(() => name() === 'bonk', 60); out.wall = Math.max(out.wall ?? -9, h.pos.z); return [...m, ...await then()] }
    out.dive = await dive(() => go(140, 0, 0)); out.kick = await dive(async () => { await go(8, 0, 0); return go(20, 0, -1, [], ['jump']) })
    for (const [k, x, push, hold] of [['sill', 40, 1, ['sprint']], ['stroll', 40, 0.4, []], ['step', 60, 1, ['sprint']]]) { await put(x, 0, 0); out[k] = await go(push < 1 ? 260 : 110, 0, push, hold); if (k === 'sill') out.pace = speed() }
    await put(80, 3.4, -2); out.drop = await go(70, 0, 1); return out`)
  assert.deepEqual(r.run, ['go'], 'against a wall he only leans'); assert.deepEqual(r.sprint, ['go', 'rebuff', 'go'], 'and at a sprint it pushes him off once'); assert.ok(r.turns.includes('rebuff') && r.turns.at(-1) === 'go' && r.away < -2, `the stick has him away from it at once: ${r.turns}, ${r.away}`); assert.ok(r.dive.includes('bonk') && r.dive.includes('dazed') && r.dive.at(-1) === 'go', `${r.dive}`); assert.ok(r.wall < 11.5 - 0.3, `his middle is at ${r.wall}`); assert.ok(r.kick.includes('wall_kick'), `${r.kick}`)
  assert.ok(r.sill.includes('stumble') && r.pace > 7.5, `${r.sill}, ${r.pace}`); assert.deepEqual([r.stroll, r.step], [['go'], ['go']]); assert.ok(r.drop.includes('land_roll') && !r.drop.includes('stumble'), `${r.drop}`); await clean(s)
})

test('underfoot: ice takes him on, oil throws him, a steep hill slides him down but not whoever climbs it, coals make him hop, a roll puts out the fire', async () => {
  const s = await lawn(`box(0, -0.4, 0, 30, 0.41, 60, { data: { grip: 0.15 } }); box(40, -0.4, 0, 30, 0.41, 60, { data: { grip: 0.06 } }); box(80, -0.4, 6, 8, 0.45, 6, { tag: 'hot' }); g.ramp({ pos: [120, 3, 0], size: [12, 6, 6.2] }); box(120, 0, 6, 12, 6, 6)`, `skills: true, hp: 100`), r = await ask(s, `const out = {}
    await put(0, 0.01, -20); out.on = await go(90, 0, 1); out.turn = await go(20, 1, 0); out.slides = Math.abs(h.vel.z); out.off = await go(3, 1, 0, [], ['jump'])
    await put(40, 0.01, -20); await go(150, 0, 1, ['sprint']); out.oil = await go(200, 0, -1)
    await put(80, 0, 0); out.hot = await go(130, 0, 1); await put(80, 0.05, 6); out.stands = await go(30, 0, 0); out.steps = b.steps; await go(30, 0, 0); out.steps = b.steps - out.steps
    // Down the ramp of 44 degrees, and up it.
    await put(120, 6, 5); out.down = await go(130, 0, -1); out.fast = speed(); await put(120, 0, -6); out.up = await go(140, 0, 1); out.top = h.pos.y
    await put(200, 0, 0); h.afflict('burn', { seconds: 9 }); out.fire = await go(20, 0, 1); await go(1, 0, 1, [], ['roll']); await go(50, 0, 1); out.out = [name(), h._ill?.has('burn') ?? false]; return out`)
  assert.deepEqual(r.on, ['go'], 'straight on he only runs'); assert.ok(r.turn.includes('slip') && r.slides > 1.5, `${r.turn}, on at ${r.slides} m/s`); assert.equal(r.off.at(-1), 'jump'); assert.ok(r.oil.includes('whoops') && r.oil.includes('dazed'), `${r.oil}`)
  assert.ok(r.hot.includes('hot_foot') && r.hot.at(-1) === 'go', `${r.hot}`); assert.ok(r.stands.at(-1) === 'hot_foot' && r.steps >= 2, `on the spot ${r.stands}, ${r.steps} steps in half a second`)
  assert.ok(r.down.includes('hill_slide') && r.down.at(-1) !== 'hill_slide', `${r.down}`); assert.ok(!r.up.includes('hill_slide') && r.top > 5.9, `up it: ${r.up}, to ${r.top}`); assert.ok(r.fire.includes('ablaze'), `${r.fire}`); assert.deepEqual(r.out, ['go', false]); await clean(s)
})

test('narrow places: sideways through a gap and out again at either end, to the side where a wall stands across it, along a ledge and off it when he wants to; neither where there is room, nor where there is none', async () => {
  const gap = (x, w) => `box(${x - 2 - w / 2}, 0, 6, 4, 3, 3); box(${x + 2 + w / 2}, 0, 6, 4, 3, 3);`, s = await lawn(`${gap(0, 0.44)} ${gap(20, 0.3)} ${gap(40, 0.8)} box(60, 0, 6, 0.4, 2, 6); box(60.7, 0, 6, 1, 6, 6); box(60, 0, 1.5, 4, 2, 3); box(60, 0, 14, 4, 2, 10); box(80, 0, 6, 1.1, 2, 6); box(81.05, 0, 6, 1, 6, 6); box(80, 0, 1.5, 4, 2, 3); box(101.1, 0, 7.5, 2.2, 3, 3); box(101.585, 0, 4.86, 1.23, 3, 1.52); box(98.415, 0, 5.4, 2.63, 3, 2.6)`), r = await ask(s, `const out = {}
    await put(104, 0, 5.81); out.across = await go(200, -1, 0); out.free = await go(60, 0, -1); out.gone = h.pos.z
    await put(0, 0, 2); out.through = await go(260, 0, 1); out.far = h.pos.z; await put(0, 0, 2); await until(() => { set(0, 1); return h.pos.z > 5.4 }); out.back = await go(200, 0, -1); out.home = h.pos.z; await put(20, 0, 2); out.shut = await go(200, 0, 1); await put(40, 0, 2); out.wide = await go(160, 0, 1); out.past = h.pos.z
    await put(60, 2, 2); out.ledge = await go(330, 0, 1); out.along = [h.pos.y, h.pos.z]; const half = async () => { await put(60, 2, 2); await until(() => { set(0, 1); return h.pos.z > 5.5 }, 400); return name() }
    out.half = await half(); out.away = await go(60, -1, 0); await half(); out.jump = await go(4, 0, 1, [], ['jump']); await half(); await go(60, 0, 0); out.stays = [name(), h.pos.y]; await put(80, 2, 2); out.walks = await go(60, 0, 1); return out`)
  assert.ok(r.across.includes('squeeze') && r.free.at(-1) === 'go' && r.gone < 3, `where a wall stands across the end: ${r.across}, ${r.free}, to ${r.gone}`)
  assert.ok(r.through.includes('squeeze') && r.through.at(-1) === 'go' && r.far > 8, `${r.through}, to ${r.far}`); assert.equal(r.back.at(-1), 'go'); assert.ok(r.home < 4, `back out at ${r.home}`); assert.deepEqual([r.shut, r.wide], [['go'], ['go']]); assert.ok(r.past > 8)
  assert.ok(r.ledge.includes('sidle') && r.ledge.at(-1) === 'go' && r.along[0] > 1.9 && r.along[1] > 9, `${r.ledge}, to ${r.along}`); assert.equal(r.half, 'sidle'); assert.ok(r.away.includes('fall'), `${r.away}`); assert.equal(r.jump.at(-1), 'jump'); assert.deepEqual(r.stays[0], 'sidle'); near(r.stays[1], 2, 0.02, 'he stands there'); assert.deepEqual(r.walks, ['go'], 'a wide one he walks'); await clean(s)
})

test('water: he wades slower the deeper it is, swims, is carried off by a current, dives in, sinks and comes up, shoots out of it and climbs out, and can always do it again', async () => {
  // A basin 4 m deep between two blocks, and one to wade in.
  const s = await lawn(`box(0, 0, -6, 20, 4, 12); box(0, 0, 26, 20, 4, 12); g.water({ level: 3.6, kind: 'lake', area: { at: [0, 10], size: [20, 20] }, dig: false, plants: false }); g.water({ level: 0.8, kind: 'lake', area: { at: [60, 0], size: [20, 60] }, dig: false, plants: false })
    g.state.race = g.water({ level: 3, kind: 'river', area: { at: [120, 0], size: [20, 60] }, dig: false, plants: false }); g.state.race.current.set(0, 0, 2)`), r = await ask(s, `const out = {}
    await put(60, 0, -10); out.wade = await go(60, 0, 1); out.slow = speed()
    // In he goes: feet first, head first, flat.
    const top = async () => { await go(200, 0, 0); return h.pos.y }; await put(0, 4, -3); out.feet = await go(100, 0, 1); out.floats = await top(); await go(80, 0, 1); out.swims = speed(); await go(70, 0, 1, ['sprint']); out.crawls = speed()
    await put(0, 4, -5); await go(28, 0, 1, ['sprint']); out.head = await go(70, 0, 1, ['sprint'], ['roll']); await put(0, 4, -1); blow({ weight: 1, push: 6, lift: 4 }, [0, 4, -9]); out.flat = await go(90, 0, 0)
    // Under it as long as crouch is held; up by himself, or with a kick.
    await put(0, 3.5, 10); await top(); out.down = await go(150, 0, 0, ['crouch']); out.deep = h.pos.y; await go(110, 0, 0); out.up = h.pos.y; await top(); await go(70, 0, 0, ['crouch']); out.from = h.pos.y; const kick = await go(60, 0, 0, [], ['jump']); out.kick = kick
    // Out of it by a leap, and into it again: it carries him every time.
    await top(); out.again = []; for (let i = 0; i < 3; i++) { await go(20, 0, 0, ['jump'], ['jump']); let high = 0; for (let k = 0; k < 90; k++) { if (!k) set(0, 0); await T(1); high = Math.max(high, h.pos.y) } out.again.push(high, h.pos.y) }
    // Against the edge, and up; at the edge with a press.
    await put(0, 3.5, 17); await top(); out.out = await go(140, 0, 1); out.stands = [h.pos.y, h.pos.z]; await put(0, 3.5, 18.9); await top(); h.yaw = 0; out.press = await go(4, 0, 0, [], ['jump'])
    // Crashing down he is caught by it as well.
    await put(0, 16, 10); out.crash = [...await go(3, 0, 0, ['crouch'], ['crouch']), ...await go(90, 0, 0)]; out.held = h.pos.y > 0.5
    await put(120, 2.9, 0); await top(); const z = h.pos.z; await go(60, 0, 0); out.drift = h.pos.z - z; await go(60, 0, -1, ['sprint']); const w = h.pos.z; await go(60, 0, -1, ['sprint']); out.against = h.pos.z - w; return out`)
  assert.deepEqual(r.wade, ['go']); assert.ok(r.slow > 2.4 && r.slow < 4.2, `wading at ${r.slow}`); assert.ok(r.feet.includes('plunge_in') && !r.feet.includes('sink'), `${r.feet}`); near(r.floats, 3.54, 0.04, 'at the surface'); near(r.swims, 2.86, 0.1, 'breast stroke'); near(r.crawls, 4.12, 0.15, 'crawl')
  assert.ok(r.head.includes('dive') && r.head.includes('dive_in'), `${r.head}`); assert.ok(r.flat.includes('belly_flop'), `${r.flat}`); assert.ok(r.down.includes('sink') && r.deep < 0.7, `down to ${r.deep}`); assert.ok(r.up > r.deep + 1, `up to ${r.up}`); assert.ok(r.kick.includes('kick_up') && r.kick.includes('breach'), `${r.kick} from ${r.from}`)
  for (const [i, y] of r.again.entries()) if (i % 2) assert.ok(y > 0.4, `after a leap he sinks to ${y}`); else assert.ok(y > 4.5, `leaps to ${y}`)
  assert.ok(r.out.includes('climb_out') && r.stands[0] > 3.99 && r.stands[1] > 20, `${r.out}, to ${r.stands}`); assert.ok(r.press.includes('climb_out'), `${r.press}`); assert.ok(r.crash.includes('pound') && r.held && !r.crash.some((m) => m.startsWith('land')), `${r.crash}`); near(r.drift, 2, 0.15, 'the current carries him'); near(r.against, -2.1, 0.4, 'against it'); await clean(s)
})

test('water: his place goes from his feet to his hips and back without a leap; how deep he goes in follows from how far he fell; no steep bank under water holds him up; whatever hangs over it he climbs out on', async () => {
  // A basin 6 m deep, with a bank inside it that is too steep to stand on and a shelf behind that; a beach; and a deck on posts, half a metre over the water.
  const s = await lawn(`box(0, 0, -6, 20, 6, 12); g.water({ level: 5.6, kind: 'lake', area: { at: [0, 20], size: [20, 40] }, dig: false, plants: false }); g.ramp({ pos: [0, 2.65, 27.6], size: [20, 5.3, 3.2] }); box(0, 0, 34.6, 20, 5.3, 10.8); box(0, 5.95, 11, 3, 0.16, 5)
    g.ramp({ pos: [60, 1.5, 0], size: [20, 3, 10], rot: Math.PI }); box(60, 0, -10, 20, 3, 10); g.water({ level: 2.6, kind: 'lake', area: { at: [60, 6], size: [20, 20] }, dig: false, plants: false })`), r = await ask(s, `const out = { deep: {} }, hips = () => h.pos.y + (h.swimming ? 0 : b.hips), W = g.water
    for (const fall of [0.5, 2, 6, 12]) { await put(9, 5.6 + fall, 8); let low = 9, back = 0; for (let i = 0; i < 400; i++) { set(0, 0); await T(1); if (!h.swimming) continue; const y = h.pos.y - 5.6; low = Math.min(low, y); if (y < -0.95) back++ } out.deep[fall] = [low, back / 60, h.pos.y - W.height(h.pos.x, h.pos.z) /* his splash still rocks him */] }
    // Along the beach into it and out again: no step in his hips, nor in his speed.
    await put(60, 3, -7); let was = hips(), most = 0, slow = 9, n = 0; for (const z of [1, -1]) for (let i = 0; i < (z > 0 ? 200 : 420); i++) { const before = h.swimming; set(0, z); await T(1); const y = hips(); most = Math.max(most, Math.abs(y - was)); was = y; if (h.swimming !== before) n = 12; if (n-- > 0) slow = Math.min(slow, speed()); if (z < 0 && h.pos.z < -6) break } out.beach = [most, slow, h.pos.y]
    await put(0, 5.5, 20); out.bank = []; await until(() => { set(0, 1); if (out.bank.at(-1) !== name()) out.bank.push(name()); return h.pos.z > 33 }, 420); out.shelf = [h.pos.z, W.depth(0, h.pos.z)]
    const upon = async (x, z, dx, dz) => { await put(x, 5.5, z); await go(60, 0, 0); const n = await until(() => { set(dx, dz); return name() === 'climb_out' }, 200); await go(50, 0, 0); return [n, h.pos.y, name()] }; out.side = await upon(4, 11, -1, 0); out.end = await upon(0, 17, 0.3, -1); return out`)
  const at = (k) => r.deep[k]; near(at(0.5)[0], -0.65, 0.1, 'from half a metre he goes in to his chest'); assert.equal(at(0.5)[1], 0, 'and his head stays dry'); near(at(2)[0], -1, 0.15, 'from two metres his head is just under'); assert.ok(at(2)[1] < 0.5, `for ${at(2)[1]} s`); assert.ok(at(6)[0] < at(2)[0] - 0.4 && at(12)[0] < at(6)[0] - 0.4 && at(12)[0] > -3, `the further the deeper: ${JSON.stringify(r.deep)}`); assert.ok(at(12)[1] < 2, `from twelve metres he is up again after ${at(12)[1]} s`); for (const k in r.deep) near(at(k)[2], -0.06, 0.03, 'then he floats')
  assert.ok(r.beach[0] < 0.16 && r.beach[1] > 2 && r.beach[2] > 2.8, `his hips leap by ${r.beach[0]} m in a step, he slows down to ${r.beach[1]} m/s, and gets to ${r.beach[2]} m`)
  assert.ok(r.bank.length <= 4 && r.shelf[0] > 32, `against the steep bank: ${r.bank}, to ${r.shelf}`); for (const k of ['side', 'end']) assert.ok(r[k][0] < 200 && r[k][1] > 6 && r[k][2] === 'go', `the ${k} of the deck: ${r[k]}`); await clean(s)
})

test('puddles hold feet exactly where they are seen: their outline is that of the picture, for a rectangle, a turned one and a round one', async () => {
  const s = await lawn(`g.state.all = [g.puddle('ice', { at: [0, 0], size: [9.4, 2] }), g.puddle('mud', { at: [30, 0], size: [3, 7], rot: 0.6 }), g.puddle('oil', { at: [60, 0], r: 3 })]`), r = await ask(s, `const out = []; for (const p of g.state.all) {
    const m = p.mesh, a = m.geometry.attributes.position, n = a.count / 8, V = p.pos.constructor, rim = Array.from({ length: n }, (_, k) => new V().fromBufferAttribute(a, a.count - n + k)); let off = 0
    for (const v of rim) for (const [k, yes] of [[0.96, true], [1.04, false]]) if (p.has(new V(p.pos.x + v.x * k, p.pos.y, p.pos.z + v.z * k)) !== yes) off++; out.push([n, off, Math.max(...rim.map((v) => Math.hypot(v.x, v.z))), p.r]) } return out`)
  for (const [n, off, far, half] of r) { assert.ok(n > 30); assert.equal(off, 0, 'the picture ends elsewhere than the rule'); near(far, half, 0.45 + half * 0.1, 'it reaches as far as it was made') } await clean(s)
})

/** Whoever plays at random: when he pushes the stick where, and presses what. Runs in the page as well. */
const RANDOM = `const rnd = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const player = (seed, acts) => { const r = rnd(seed * 7919 + 13), hold = new Set(); let dir = { x: 0, z: 0 }, at = 12; return { get dir() { return dir }, r, next(i) { if (i < at) return; if (r() < 0.55) { const a = Math.round(r() * 8) * Math.PI / 4, k = r() < 0.25 ? 0.5 : 1; dir = r() < 0.15 ? { x: 0, z: 0 } : { x: Math.sin(a) * k, z: Math.cos(a) * k } } const press = []; for (const a of acts) { const k = r(); if (hold.has(a)) { if (k < 0.45) hold.delete(a) } else if (k < (a === 'jump' ? 0.3 : a === 'sprint' ? 0.3 : 0.12)) { if (r() < 0.75) hold.add(a); else press.push(a) } } at = i + 2 + Math.floor(r() * r() * 54); return { dir, hold: [...hold], press } } } }`

test('false starts: ten minutes among houses, crates and fences, and the world begins nothing that he did not ask for', async () => {
  // Alleys and corners as a village has them, and gaps between crates and walls into which he may squeeze.
  const TOWN = `for (const [x, z] of [[-10, 8], [0, 9], [10, 8], [-10, -8], [1, -9], [10, -7]]) { box(x, 0, z, 5, 3.4, 5); box(x + 3.4, 0, z, 0.9, 0.9, 0.9); box(x + 3.4, 0.9, z, 0.6, 0.6, 0.6) } for (let i = 0; i < 4; i++) box(-6 + i * 1.3, 0, 0, 0.9, 0.9, 0.9); for (let i = 0; i < 6; i++) box(4 + i * 0.4, 0, 1, 0.4, 0.2 * (i + 1), 2)
    for (let i = 0; i < 8; i++) box(-14 + i * 4, 0, 14, 3.6, 1, 0.12); g.ramp({ pos: [-13, 0.75, 0], size: [3, 1.5, 4] }); for (let i = 0; i < 3; i++) g.box({ pos: [6 + i, 0.4, -2], size: 0.7, body: 'dynamic', mass: 12 }); g.water({ level: 0.25, kind: 'lake', area: { at: [0, -15], size: [40, 5] }, dig: false, plants: false })`, begun = [], MINE = ['squeeze', 'sidle', 'stumble', 'slip', 'hot_foot', 'hill_slide', 'bonk', 'slumped', 'knockdown', 'stagger', 'startle', 'dive_in', 'swim', 'climb_out'], LEAPS = ['dive', 'long', 'wall_run', 'jump', 'triple', 'double']
  for (let seed = 1; seed <= 5; seed++) {
    const s = await lawn(TOWN, 'skills: true', { seed }), r = await ask(s, `${RANDOM}
      const P = player(arg.seed, arg.wild ? ['jump', 'crouch', 'roll', 'sprint'] : ['sprint']), out = []; let was = ''; for (let i = 0; i < 7200; i++) {
        const k = P.next(i); if (k) g.player.input.set(k); const hard = b.hard; await T(1); const n = name(); if (n !== was) { if (arg.mine.includes(n)) out.push({ n, was: n === 'bonk' && arg.leaps.find((m) => b.since(m) < 0.03) /* it began and met the wall on the same step */ || was, hard: b.hard || hard, t: g.time, at: h.pos.toArray().map((v) => +v.toFixed(2)), ...n === 'squeeze' && { gap: b.span, into: b.along.x * P.dir.x + b.along.z * P.dir.z } }); was = n }
        if (Math.abs(h.pos.x) > 18 || Math.abs(h.pos.z) > 18) { h.pos.set(0, 0.05, 4); h.vel.set(0, 0, 0); h._snap() }
      } return out`, { seed, wild: seed % 2 === 0, mine: MINE, leaps: LEAPS }); for (const x of r) begun.push({ seed, ...x }); await clean(s)
  }
  // Whoever leaps or dives at a wall meets it: that he did ask for.
  const odd = begun.filter((x) => !(x.n === 'bonk' && LEAPS.includes(x.was)) && !(x.n === 'squeeze' && x.gap < 0.66 && Math.abs(x.into) > 0.35)); assert.deepEqual(odd, []); assert.ok(begun.filter((x) => x.n === 'squeeze').length < 15, 'he is drawn into gaps all the time')
})

test('monkey: ten random players with ice, oil, coals, water, sills, gaps, ledges, a raft, a belt and fists, a minute each: nobody is lost, stuck, or in a wall', async () => {
  const WILD = `box(0, 0, 12, 6, 4, 1); for (const s of [-1, 1]) box(8 + s * 1.22, 0, 6, 2, 2.4, 2.4); g.puddle('ice', { at: [-7, 0, 0], size: [7, 6] }); g.puddle('oil', { at: [-7, 0, 7], size: [7, 6] }); g.puddle('mud', { at: [0, 0, 6], size: [5, 4] }); box(7, 0, -1, 5, 0.05, 4, { tag: 'hot' }); for (const z of [-3, -6]) box(0, 0, z, 8, 0.13, 0.22, { tag: 'trips' })
    box(12.2, 0, 0, 0.4, 1.2, 6); box(12.8, 0, 0, 0.8, 4, 8); box(12, 0, 4, 2, 1.2, 2); g.ramp({ pos: [-13, 2.4, 0], size: [5, 4.8, 5] }); for (const [x, z, w, d] of [[-9.5, -14, 1, 11], [9.5, -14, 1, 11], [0, -20, 20, 1], [0, -9, 18, 1]]) box(x, 0, z, w, 2.6, d); g.water({ level: 2.2, kind: 'lake', area: { at: [0, -14.5], size: [18, 10] }, dig: false, plants: false }); box(6, 0, -8, 3, 1.3, 1); g.platform({ at: [0, 0.5, 18], move: [[8, 0.5, 18], [8, 2.5, 20]], size: [4, 0.4, 4], seconds: 3 }); g.platform({ at: [-9, 0.3, 14], size: [6, 0.3, 3], belt: [2.5, 0] })`, bad = [], seen = new Set()
  for (let seed = 1; seed <= 10; seed++) {
    const s = await lawn(WILD, 'skills: true, hp: 100, jumps: 2', { seed }), r = await ask(s, `${RANDOM}
      const P = player(arg, ['jump', 'crouch', 'roll', 'dash', 'sprint']), out = { bad: [], seen: {} }, R = g.physics.R, own = h.body?.rb, V = h.pos.constructor, mid = new V(); let still = 0, inside = 0
      for (let i = 0; i < 3600; i++) {
        const k = P.next(i); if (k) g.player.input.set(k); if (P.r() < 0.006) { const a = P.r() * 7, w = P.r(); h.hurt(0, { weight: w, push: 3 + 5 * w, lift: P.r() < 0.3 ? 9 : undefined, from: [h.pos.x + Math.sin(a), 0, h.pos.z + Math.cos(a)] }) } if (P.r() < 0.001) h.afflict('burn', { seconds: 3 }); h.hp = 100
        await T(1); const n = name(), p = h.pos; out.seen[n] = 1; if (![p.x, p.y, p.z, h.vel.x, h.vel.y, h.vel.z, h.yaw].every(Number.isFinite) || p.y < -1.5 || speed() > 22) { out.bad.push('lost at ' + g.time.toFixed(2) + ' in ' + n + ' ' + p.toArray()); break }
        // Half a metre over his feet there is air, and he comes on wherever he wants to go.
        mid.set(p.x, p.y + Math.min(0.5, 0.45 * h.mover.s.height), p.z); const q = g.physics.world.projectPoint(mid, true, R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, own); inside = q?.isInside && b.on !== 'hold' ? inside + 1 : 0; if (inside === 12) out.bad.push('in a wall at ' + g.time.toFixed(2) + ' in ' + n + ' ' + p.toArray())
        still = b.on !== 'hold' && Math.hypot(P.dir.x, P.dir.z) > 0.4 && speed() < 0.12 && !b.m.wall && !b.m.gust.lengthSq() ? still + 1 : 0; if (still === 150) out.bad.push('stuck at ' + g.time.toFixed(2) + ' in ' + n + ' ' + p.toArray()); if (Math.hypot(p.x, p.z) > 30) { p.set(0, 0.1, 0); h.vel.set(0, 0, 0); h._snap() }
      } return out`, seed); bad.push(...r.bad.map((x) => `player ${seed}: ${x}`)); for (const k in r.seen) seen.add(k); await clean(s)
  }
  assert.deepEqual(bad, []); for (const m of ['stagger', 'knockdown', 'floored', 'get_up', 'stumble', 'slip', 'hot_foot', 'swim', 'sink']) assert.ok(seen.has(m), `nobody came to "${m}": ${[...seen]}`)
})
