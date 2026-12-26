// What games of sneaking stand on: light as a number for rules, eyes that go by it, guards with rounds and an alarm, takedowns, fear and music that follow the hunters.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'

const near = (v, want, by, what) => assert.ok(Math.abs(v - want) <= by, `${what}: ${v} is not about ${want}`)
const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v} is not between ${a} and ${b}`)
/** Several scenes in one game, so that one page shows many things: each begins with a hero far away and writes down what guards do. */
const scenes = (all, config = '') => `import { game, type Game, type Place, type GuardOptions } from 'geco'
const guard = (g: Game, name: string, [x, z]: [number, number], o: GuardOptions = {}) => { const e: any = g.capsule({ pos: [x, 0.9, z], r: 0.35, h: 1.8, body: 'kinematic', hp: 60, tag: 'enemy', name }); g.guard(e, o); g.state[name] = e; return e }
const ground = (g: Game, hero: Place = [0, -40]) => { g.plane({ size: [160, 0, 160], mat: 'olive' }); g.sky({ time: 'night', weather: 'clear' }); const S: any = g.state; S.log = []; const say = (t: string) => S.log.push(t); S.say = say
  g.on('alarm', (l: string, was: string) => say('alarm ' + was + ' ' + l)); g.on('notice', (e: any, i: any) => say(e.name + ' notices ' + i.what)); for (const n of ['fix', 'wake', 'sleep', 'taken'] as const) g.on(n, (e: any) => say(e.name + ' ' + n))
  return S.hero = g.character('toy_rogue_hooded', { pos: hero, control: true, hp: 100, camera: 'top' }) }
game({ title: 'Sneaking', controls: ['interact', 'crouch', 'sprint', 'light', 'throw'], ${config} scenes: { play(g) { ground(g) }, ${all} } })
void guard`
const start = async (all, scene, config) => { const s = await play(scenes(all, config), { tool: { scene } }); return { ...s, go: async (n) => { await s.eval((g, n) => { g.go(n) }, n); await s.run(0.6) }, log: () => s.eval((g) => g.state.log), clean: async () => { assert.deepEqual(await s.errors(), []); await s.close() } } }

/** A meadow with a long hill in the east, a tall block, a shut house, two lamps and a wall between them. */
const WORLD = `
  g.world({ biome: 'meadow', size: 200, height: (x) => x > 74 && x < 96 ? 14 : 0, water: false, trees: 0, grass: 0, details: 0, landmarks: false, paths: false, sky: false }); g.box({ pos: [30, 4, 0], size: [10, 8, 10] }); g.box({ pos: [-56, 3.1, 0], size: [8.4, 0.2, 8.4] })
  for (const [x, z, w, d] of [[-60, 0, 0.3, 8], [-52, 0, 0.3, 8], [-56, 4, 8, 0.3], [-56, -4, 8, 0.3]]) g.box({ pos: [x, 1.5, z], size: [w, 3, d] })
  g.state.hero = g.character('toy_knight', { pos: [60, 60], control: true, hp: 100 }); g.state.lamp = g.light({ pos: [0, 4.2, 40], power: 1.6, range: 12, flicker: 0.6 }); g.light({ pos: [20, 3, 40], power: 1 }); g.box({ pos: [22, 1.5, 40], size: [0.3, 3, 4] })
  g.state.see = (time: any, weather: any = 'clear') => { g.sky({ time, weather }); return { open: g.lit([0, 0]), shade: g.lit([30, 7]), house: g.lit([-56, 0]), lamp: g.lit([0, 40]), beside: g.lit([4, 40]), wall: g.lit([24, 40]) } }`
test('light is a number rules can trust: sun, shade, dusk, moon, lamps, fires and torches, nothing through walls, the same at every quality', async () => {
  const all = []
  for (const quality of ['low', 'ultra']) {
    const s = await play(WORLD, { config: "controls: ['interact', 'light']", tool: { quality } }), at = (...a) => s.eval((g, a) => g.state.see(...a), a), list = []
    const noon = await at('noon'), dull = await at('noon', 'overcast'), dusk = await at('dusk'), night = await at('night'); list.push(noon, dull, dusk, night)
    assert.equal(noon.open, 1, 'in the sun'); near(noon.shade, 0.45, 0.15, 'in the shade by day'); between(dull.open, 0.5, 0.75, 'under clouds'); between(dusk.open, 0.2, 0.35, 'at dusk'); near(night.open, 0.15, 0.02, 'in moonlight')
    for (const x of [noon, dull, dusk, night]) assert.ok(x.house < 0.05, `a room without light is dark: ${x.house}`)
    near(night.lamp, 0.6, 0.06, 'under a lamp'); between(night.beside, 0.3, 0.5, 'four metres beside it'); assert.ok(night.wall < 0.16, `a wall keeps a lamp's light away: ${night.wall}`)
    const hill = await s.eval((g) => { g.sky({ time: 'morning', weather: 'clear' }); const v = [g.lit([71, 0]), g.lit([99, 0])]; g.sky({ time: 'night', weather: 'clear' }); return v }); assert.ok(hill[0] > 0.9 && hill[1] < 0.6, `a hill stands before the morning sun: ${hill}`); list.push(hill)
    // No flicker, whatever the picture does; a lamp that is out gives nothing.
    const steady = []; for (let i = 0; i < 5; i++) { await s.run(0.13); steady.push(await s.eval((g) => g.lit([0, 40]))) } assert.equal(new Set(steady).size, 1, `it does not flicker: ${steady}`)
    near(await s.eval((g) => { g.state.lamp.enabled = false; return g.lit([0, 40]) }), 0.15, 0.02, 'the lamp is out')
    // A torch lights what it points at, and gives away who holds it; a flare and a fire shine for as long as they burn.
    await s.eval((g) => { const h = g.state.hero; h.torch({}); h.yaw = 0; h.player.input.set({ yaw: 0, pitch: 0 }) }); await s.run(0.3)
    const beam = await s.eval((g) => { const h = g.state.hero, p = h.pos; return { near: g.lit([p.x, p.z + 4]), far: g.lit([p.x, p.z + 10]), side: g.lit([p.x + 4, p.z + 3]), back: g.lit([p.x, p.z - 4]), own: g.lit(h) } }); list.push(beam)
    assert.ok(beam.near > 0.7 && beam.far > 0.4 && beam.far < beam.near, `the beam: ${JSON.stringify(beam)}`); assert.ok(beam.side < 0.25 && beam.back < 0.2, 'beside and behind the beam it is dark'); assert.ok(beam.own > 0.3)
    const fire = await s.eval((g) => { g.torches.get(g.state.hero).on = false; const f = g.fx('fire', [-20, 0, 40]), v = [g.lit([-18, 40]), g.lit([-8, 40])]; f.stop(); return [...v, g.lit([-18, 40]), g.lit(g.state.hero)] }); list.push(fire)
    assert.ok(fire[0] > 0.45 && fire[1] < 0.3, `a fire: ${fire}`); near(fire[2], 0.15, 0.02, 'the fire is out'); near(fire[3], 0.15, 0.02, 'the torch is off')
    all.push(list); assert.deepEqual(await s.errors(), []); await s.close()
  }
  assert.deepEqual(all[0], all[1], 'the best picture and the plainest give the same numbers')
})
test('a lamp is not shaded by what it hangs on or stands in, but a house keeps its light', async () => {
  const s = await play(`g.sky({ time: 'midnight', weather: 'overcast', moon: false }); g.plane({ size: 80 }); const post = g.model((m) => { m.cylinder(0.45, 0.4).at(0, 0.2); m.cylinder(0.09, 2.7).at(0, 1.6); m.box(0.46, 0.7, 0.46).at(0, 3.3); m.cone(0.4, 0.34, 4).at(0, 3.8) })
    const on = post.put({ pos: [0, 0] }); g.light({ on, pos: [0, 3.3, 0], power: 1.6, range: 13 }); post.put({ pos: [30, 0] }); g.light({ pos: [30, 3.3, 0], power: 1.6, range: 13 }); g.box({ pos: [0, 3, 30], size: 6 }); g.light({ pos: [0, 3, 30], power: 3, range: 20 })
    const w = g.creature('ghost', { pos: [2, 0.05], physics: 'none' }); g.state.see = () => [0.8, 1.5, 2.2, 3, 5].map((d) => [+g.lit([d, 0]).toFixed(2), +g.lit([30 + d, 0]).toFixed(2)]); g.state.who = () => g.lit(w); g.state.house = () => g.lit([4.5, 30])`)
  await s.run(0.3); const r = await s.eval((g) => ({ see: g.state.see(), who: g.state.who(), house: g.state.house() })), say = JSON.stringify(r); for (const [hung, placed] of r.see) { assert.ok(Math.abs(hung - placed) < 0.02, say); assert.ok(hung > 0.3, say) } assert.ok(r.see[1][0] > r.see[4][0], say); assert.ok(r.who > 0.45, say); assert.ok(r.house < 0.25, say); await s.close()
})
test('light in a level: lamps that burn, one that is off, a power cut, red lamps', async () => {
  const s = await play(`const l = g.state.l = g.level(\`
############
#....#.....#
#.S..+..E..#
#....#.....#
##########+#
#..........#
############\`, { style: 'bunker', legend: { S: 'mark', E: 'mark' }, dress: 0 }); g.character('toy_knight', { pos: l.find('S')[0], control: true, hp: 100, camera: false })
    g.state.room = () => [1, 2, 3].flatMap((r) => [1, 2, 3, 4].map((c) => g.lit(l.at(c, r))))`)
  const room = (fn) => s.eval(`(g) => { (${fn})(g.state.l, g); return g.state.room() }`), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length
  const lit = await room('() => {}'); assert.ok(Math.min(...lit) > 0.4 && Math.max(...lit) < 0.95, `a room with its lamps on: ${lit}`)
  const one = await room('(l) => { l.lamps[0].on = false }'); assert.ok(mean(one) < mean(lit) - 0.02, 'one lamp is off')
  const cut = await room('(l) => { l.lamps[0].on = true; l.power = 0 }'); between(mean(cut), 0.06, 0.4, 'the power is cut, red lamps burn')
  const dark = await room('(l) => { for (const q of l.lamps) if (q.backup || q.always) q.on = false }'); assert.ok(Math.max(...dark) < 0.05, `no lamp at all: ${dark}`)
  assert.deepEqual(await s.errors(), []); await s.close()
})

const VIEWS = `views(g) { const hero: any = ground(g, [0, 10]), e = guard(g, 'A', [0, 0]), S = e.brain.senses; e.brain.on = false; const old: any = g.capsule({ pos: [0, 0.9, 0], r: 0.35, h: 1.8, body: 'none', hp: 9, tag: 'enemy' }); g.brain(old, 'guard'); old.brain.on = false
  const lamp = g.light({ pos: [0, 4.2, 0], power: 1.6, range: 12 }), HOW: Record<string, [number, boolean]> = { walks: [2, false], runs: [5.5, false], crouches: [1.6, true], still: [0, true] }
  g.state.far = (sky: any, lit: boolean) => { g.sky(sky); lamp.enabled = lit; const out: any = {}; for (const k in HOW) { const [v, c] = HOW[k]; hero.vel.set(v, 0, 0); hero.crouching = c; let best = 0; for (let d = 1; d < 32; d += 0.25) { hero.pos.set(0, 0, d); lamp.pos.set(0, 4.2, d); if (S.view(hero) > 0) best = d } out[k] = best }
    hero.vel.set(0, 0, 0); hero.crouching = false; let plain = 0; for (let d = 1; d < 32; d += 0.25) { hero.pos.set(0, 0, d); if (old.brain.senses.view(hero) > 0) plain = d } out.old = plain; return out } }`
test('guards see people in the light from afar and people in the dark close by, as the page says; minds without shadows see as ever', async () => {
  const s = await start(VIEWS, 'views'), page = fs.readFileSync(new URL('../docs/stealth.md', import.meta.url), 'utf8')
  const SKIES = { 'in the sun': [{ time: 'noon', weather: 'clear' }], 'under a lamp': [{ time: 'night', weather: 'clear' }, true], 'at dusk': [{ time: 'dusk', weather: 'clear' }], 'in moonlight': [{ time: 'night', weather: 'clear' }], 'in a dark room': [{ indoor: '#1c1822' }] }
  for (const [where, [sky, lamp]] of Object.entries(SKIES)) {
    const got = await s.eval((g, a) => g.state.far(...a), [sky, !!lamp]), row = new RegExp(`^\\| ${where} \\|(.*)\\|$`, 'm').exec(page)?.[1].split('|').map(parseFloat); assert.ok(row, `docs/stealth.md has a line "${where}"`)
    ;['walks', 'runs', 'crouches', 'still'].forEach((k, i) => near(got[k], row[i], 0.8, `${where}, ${k}`)); assert.equal(got.old, 16, `without shadows light changes nothing (${where})`)
  }
  await s.clean()
})

const WATCH = `
  round(g) { ground(g); guard(g, 'A', [0, 0], { patrol: [[0, 0], { at: [8, 0], wait: 3, look: [8, 9] }, [8, 8]] }) },
  see(g) { ground(g); g.light({ pos: [0, 4, 10], power: 1.6, range: 12 }); for (const [n, x] of [['A', 0], ['B', -16], ['C', 16], ['D', 30], ['E', -30]] as const) guard(g, n, [x, 0]) },
  take(g) { ground(g); guard(g, 'A', [0, 0], { patrol: [[0, 0], [0, 12]] }); guard(g, 'B', [14, 12], { patrol: [[14, 12], [2, 12], [2, 4]] }) },
  kill(g) { ground(g); const a: any = g.state.A = g.character('toy_guard', { pos: [0, 0], hp: 60, tag: 'enemy', name: 'A' }); g.guard(a, { takedown: 'kill' }); guard(g, 'B', [14, 3], { patrol: [[14, 3], [3, 3]] }) },
  hide(g) { ground(g); g.light({ pos: [0, 4, 9], power: 1.6, range: 12 }); guard(g, 'A', [0, 0]); const box = g.hide({ at: [2, 10], rot: Math.PI }); g.state.go = () => { (g as any)._usable.find((q: any) => q.e === box.entity).o.run(g.state.hero) } },
  things(g) { ground(g); for (const x of [-3.2, 3.2]) g.box({ pos: [x, 1.3, 8], size: [4, 2.6, 0.3] }); g.state.door = g.door({ at: [0, 8], auto: false }); g.state.lamp = g.light({ pos: [10, 3.4, 4], power: 1.4, range: 11 }); guard(g, 'A', [0, 0]); guard(g, 'B', [16, 0], { patrol: [[16, 0], [16, -8]] }) },
  lazy(g) { ground(g); g.state.lamp = g.light({ pos: [4, 3.4, 2], power: 1.4, range: 11 }); guard(g, 'A', [0, 0], { minds: false, alarm: false, takedown: false }) }`
test('a guard walks a round with stops and glances, goes to see what it hears, and shares an alarm that calms down in stages', async () => {
  const s = await start(WATCH, 'round'), seen = []
  for (let i = 0; i < 60; i++) { await s.run(0.5); seen.push(await s.eval((g) => { const e = g.state.A; return [e.pos.x, e.pos.z, e.yaw, e.brain.senses.turned, Math.hypot(e.vel.x, e.vel.z)] })) }
  for (const [x, z] of [[0, 0], [8, 0], [8, 8]]) assert.ok(seen.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1), `it comes to ${x}, ${z}`)
  const stop = seen.filter((p) => Math.hypot(p[0] - 8, p[1]) < 1 && p[4] < 0.2); assert.ok(stop.length >= 5, `it stands there for three seconds: ${stop.length / 2}`); assert.ok(stop.slice(1).every((p) => Math.abs(Math.atan2(Math.sin(p[2]), Math.cos(p[2]))) < 1), 'and looks where it was told to')
  assert.ok(seen.some((p) => p[4] > 1 && Math.abs(p[3]) > 0.4), 'it glances to the side while it walks')
  await s.eval((g) => { g.noise([4, -9], 14, g.state.hero) }); await s.run(0.2); assert.equal(await s.eval((g) => g.state.A.brain.level), 'suspicious'); let close = 99; for (let i = 0; i < 24; i++) { await s.run(0.5); close = Math.min(close, await s.eval((g) => g.state.A.dist([4, -9]))) } assert.ok(close < 2.6, `it went to look: ${close}`)
  await s.run(3); assert.equal(await s.eval((g) => g.state.A.brain.state), 'idle', 'nothing there: back to its round')

  await s.go('see'); await s.eval((g) => { g.state.hero.pos.set(0, 0, 10) }); const t = {}; let most = 0
  for (let i = 0; i < 40; i++) { await s.run(0.1); const x = await s.eval((g) => [g.state.A.brain.level, g.alarm.level, g.state.hero.seen]); most = Math.max(most, x[2]); for (const k of [x[0], 'alarm ' + x[1]]) t[k] ??= i / 10 } assert.ok(most > 0.3, `hero.seen: ${most}`)
  between(t.suspicious, 0.1, 1, 'seconds until it wonders'); between(t.alert, t.suspicious + 0.2, 2.5, 'seconds until it is sure'); between(t['alarm alert'] - t.alert, 0.6, 1.4, 'it takes a moment to call the others')
  await s.run(1); assert.deepEqual(await s.eval((g) => ['A', 'B', 'C', 'D', 'E'].filter((n) => g.state[n].brain.level === 'alert')), ['A', 'B', 'C'], 'the three nearest come, the others stay at their posts')
  await s.eval((g) => { g.state.hero.hidden = true; g.state.hero.pos.set(0, 0, -70); g.state.log.length = 0; g.state.at = []; g.on('alarm', () => g.state.at.push(g.time)) }); await s.run(70)
  assert.deepEqual((await s.log()).filter((l) => l.startsWith('alarm')), ['alarm alert search', 'alarm search caution', 'alarm caution calm']); const [a, b, c] = await s.eval((g) => g.state.at); near(b - a, 22, 0.5, 'they search'); near(c - b, 30, 0.5, 'they are careful')
  assert.ok(await s.eval((g) => g.ai.brains.every((b) => b.level === 'calm' && b.e.dist(b.home) < 2)), 'everybody is back at their post'); await s.clean()
})
test('a takedown works from behind and unseen; who sleeps is found and woken, who is dead is searched for; silenced before the call nobody comes', async () => {
  const s = await start(WATCH, 'take'); await s.run(1.2)
  assert.equal(await s.eval((g) => { const h = g.state.hero, a = g.state.A; h.pos.copy(a.pos).addScaledVector(a.forward, -1.2).setY(0); h.face(a); return a.brain.senses.view(h) }), 0, 'behind its back')
  await s.run(0.1); await s.eval((g) => { g.player.input.set({ press: ['interact'] }) }); await s.run(0.6); assert.ok(await s.eval((g) => g.state.A.brain.asleep) > 40, 'the button does it'); assert.ok(await s.eval((g) => { g.noise(g.state.A.pos, 9, g.state.hero); return g.state.A.brain.level }) === 'calm', 'it hears nothing')
  await s.eval((g) => { g.state.hero.pos.set(0, 0, -60) }); await s.run(28); const log = await s.log(); for (const l of ['A sleep', 'B notices body', 'A wake', 'alarm calm caution']) assert.ok(log.includes(l), `${l}: ${log}`)
  await s.go('take'); await s.run(1); const front = await s.eval((g) => { const h = g.state.hero, a = g.state.A; h.pos.copy(a.pos).addScaledVector(a.forward, 1.4).setY(0); return [a.brain.takedown(h), a.brain.asleep, a.brain.level] }); assert.deepEqual(front, [false, 0, 'alert'], 'from the front it fails, and then it knows')
  // Whoever has seen somebody needs a moment to call. Put to sleep before that, it calls nobody.
  await s.go('take'); await s.eval((g) => { const b = g.state.A.brain; b.senses.tell(g.state.hero); g.after(0.4, () => b.sleep(3)) }); await s.run(2); assert.equal(await s.eval((g) => g.alarm.level), 'calm'); await s.run(3); assert.equal(await s.eval((g) => g.state.A.brain.asleep), 0, 'it wakes by itself')
  await s.go('kill'); await s.eval((g) => { const h = g.state.hero, a = g.state.A; h.pos.copy(a.pos).addScaledVector(a.forward, -1.2).setY(0); a.brain.takedown(h) }); await s.run(0.5); assert.equal(await s.eval((g) => g.state.A.alive), false); await s.eval((g) => { g.state.hero.pos.set(0, 0, -60) }); await s.run(20); const l2 = await s.log(); assert.ok(l2.includes('B notices body') && l2.includes('alarm calm search'), `${l2}`); await s.clean()
})
test('a guard opens the locker it saw somebody step into, shuts doors, lights lamps again; each of it can be switched off', async () => {
  const s = await start(WATCH, 'hide'); await s.eval((g) => { g.state.hero.pos.set(1.8, 0, 8.8) }); await s.run(2.2); assert.equal(await s.eval((g) => { const l = g.state.A.brain.level; g.state.go(); return l }), 'alert'); await s.run(0.1); assert.ok(await s.eval((g) => !!g.state.hero.hiding), 'the hero is inside')
  let out = false; for (let i = 0; i < 16 && !out; i++) { await s.run(0.5); out = !await s.eval((g) => !!g.state.hero.hiding) } assert.ok(out, 'it comes and opens')
  await s.go('hide'); await s.eval((g) => { g.state.A.yaw = Math.PI; g.state.A.brain.homeYaw = Math.PI; g.state.hero.pos.set(1.8, 0, 9.4) }); await s.run(0.1); await s.eval((g) => { g.state.go() }); await s.run(0.2); await s.eval((g) => { g.noise([1, 9], 14, g.state.hero) }); await s.run(12)
  assert.ok(await s.eval((g) => !!g.state.hero.hiding), 'whoever was not seen stepping in stays hidden, even when it looks around there'); assert.ok((await s.log()).includes('A notices noise'))
  await s.go('things'); await s.eval((g) => { g.state.hero.pos.set(0, 0, 12); g.state.door.open(g.state.hero) }); await s.run(0.4); await s.eval((g) => { g.state.hero.pos.set(0, 0, -60) }); await s.run(11); assert.equal(await s.eval((g) => g.state.door.isOpen), false, 'the door is shut again')
  await s.eval((g) => { g.state.lamp.enabled = false }); await s.run(12); assert.equal(await s.eval((g) => g.state.lamp.enabled), true, 'the lamp burns again'); const log = (await s.log()).join(); for (const l of [/A notices door,A fix/, /(A|B) notices lamp,(A|B) fix/]) assert.match(log, l)
  await s.go('lazy'); await s.run(1); await s.eval((g) => { g.state.lamp.enabled = false }); await s.run(4); assert.deepEqual([await s.log(), await s.eval((g) => [g.state.lamp.enabled, !!g.state.A.brain.alarm, g.state.A.brain.takedown(g.state.hero)])], [[], [false, false, false]]); await s.clean()
})
test('creatures that mind light: one cannot move in it, one fears it, one hunts it; fear and music follow whoever hunts, with one switch', async () => {
  const s = await start(`
    moth(g) { ground(g); g.state.lamp = g.light({ pos: [20, 4, 8], power: 1.6, range: 12 }); for (const [n, x, light] of [['still', 0, 'freeze'], ['shy', 20, 'flee'], ['moth', 40, 'seek']] as const) { const e: any = g.capsule({ pos: [x, 0.9, 0], r: 0.35, h: 1.8, body: 'kinematic', hp: 60, tag: 'enemy', name: n }); g.brain(e, { kind: 'melee', light, damage: 1 }); g.state[n] = e; for (const k of ['held', 'free', 'shy']) e.on(k, () => g.state.say(n + ' ' + k)) } },
    guards(g) { ground(g); guard(g, 'A', [0, 0]) }, off(g) { ground(g); g.dread.auto = false; guard(g, 'A', [0, 0]) }, own(g) { ground(g); g.music.mood(0.7); guard(g, 'A', [0, 0]) },
    none(g) { ground(g); const e: any = g.capsule({ pos: [0, 0.9, 0], r: 0.35, h: 1.8, body: 'kinematic', hp: 60, tag: 'enemy' }); g.brain(e, 'guard') }`, 'moth')
  const aim = (n) => s.eval((g, n) => { const h = g.state.hero, e = g.state[n]; h.player.input.set({ yaw: Math.atan2(e.pos.x - h.pos.x, e.pos.z - h.pos.z), pitch: 0 }) }, n), x = (n) => s.eval((g, n) => [g.state[n].pos.x, g.state[n].pos.z, g.lit(g.state[n])], n)
  // Held by the beam, free again without it.
  await s.eval((g) => { const h = g.state.hero; h.maxHp = h.hp = 1e6; h.pos.set(0, 0, -9); h.torch({}) }); await aim('still'); await s.run(0.4); const a = await x('still'); await s.run(1.5); const b = await x('still'); assert.ok(b[2] > 0.5 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.15, `light holds it: ${a} ${b}`)
  await s.eval((g) => { g.torches.get(g.state.hero).on = false }); await s.run(1.5); const c = await x('still'); assert.ok(Math.hypot(c[0] - b[0], c[1] - b[1]) > 1.5, 'and it comes in the dark'); const log = await s.log(); assert.ok(log.includes('still held') && log.includes('still free'), `${log}`)
  // The shy one never goes under the lamp, not even for somebody who stands there.
  await s.eval((g) => { g.state.still.remove(); g.state.hero.pos.set(20, 0, 8) }); let most = 0; for (let i = 0; i < 16; i++) { await s.run(0.5); most = Math.max(most, (await x('shy'))[2]) } assert.ok(most < 0.45, `it stays out of the light: ${most}`)
  // The moth goes to what shines, and to whoever carries it.
  await s.eval((g) => { g.state.hero.pos.set(0, 0, -60); g.state.lamp.enabled = false; g.state.moth.pos.set(40, 0.9, 0); g.state.flare = g.light({ pos: [34, 0.5, 14], power: 1.2, range: 9 }) }); let d = 99; for (let i = 0; i < 24; i++) { await s.run(0.5); d = Math.min(d, await s.eval((g) => g.state.moth.dist([34, 0.9, 14]))) } assert.ok(d < 2.5, `it went to the flare: ${d}`)

  const hunt = (dt) => s.eval((g) => { g.state.hero.pos.set(0, 0, 6) }).then(() => s.run(dt)), F = () => s.eval((g) => { const M = g.audio.music; return { fear: +(document.querySelector('.geco-dread .ui-f')?.style.opacity || 0), hunted: Math.max(0, ...g._follows.of.values()), mood: M.want } })
  await s.go('guards'); await s.run(1); const calm = await F(); await hunt(3); const chase = await F(); assert.ok(calm.mood < 0.3 && chase.mood > 0.7 && chase.hunted > 0.7 && calm.fear === 0 && chase.fear > 0.05, `music follows: ${JSON.stringify([calm, chase])}`)
  await s.go('off'); await hunt(3); assert.equal((await F()).hunted, 0, 'switched off'); await s.go('own'); await hunt(3); near((await F()).mood, 0.7, 0.01, 'the music of a game that leads it itself'); await s.go('none'); await hunt(3); assert.equal((await F()).hunted, 0, 'a game without g.guard is as it was'); await s.clean()
})
test('the eye on the display opens in the light, fills while somebody grows sure and shows the clock of the alarm; each player has their own', async () => {
  const s = await start(`eye(g) { ground(g); g.light({ pos: [0, 4, 10], power: 1.6, range: 12 }); guard(g, 'A', [0, 0]); g.hud.eye() }`, 'eye'), eye = () => s.eval(() => { const c = [...document.querySelector('.geco-eye').children]; return { ring: parseFloat(c[1].getAttribute('stroke-dasharray')), color: c[1].getAttribute('stroke'), iris: +c[3].getAttribute('r'), ear: +c[4].getAttribute('opacity'), arcs: [...document.querySelectorAll('.geco-arcs svg')].filter((x) => +x.style.opacity > 0).length } })
  await s.run(1.5); const dark = await eye(); await s.eval((g) => { g.state.hero.pos.set(0, 0, 10) }); await s.run(0.9); const seen = await eye(); assert.ok(seen.iris > dark.iris + 1, `it opens: ${JSON.stringify([dark, seen])}`); assert.ok(dark.ring < 5 && seen.ring > 30 && seen.arcs === 1, 'the ring fills, an arc points to the guard')
  await s.run(3); const hot = await eye(); assert.ok(hot.ring > 160 && hot.color !== seen.color, 'all of it is red'); await s.eval((g) => { g.state.hero.hidden = true; g.state.hero.pos.set(0, 0, -70) }); await s.run(20); const later = await eye(); assert.ok(later.ring > 10 && later.ring < 160, `the clock runs down: ${later.ring}`)
  await s.eval((g) => { g.hud.eye(false) }); assert.equal(await s.eval(() => document.querySelectorAll('.geco-eye, .geco-arcs').length), 0); await s.clean()
  // On a shared screen the one in the light sees an open eye, the other in the dark a small one, each in their own half.
  const two = await start(`eyes(g) { g.plane({ size: [160, 0, 160], mat: 'olive' }); g.sky({ time: 'night', weather: 'clear' }); for (const p of g.players) g.character('toy_knight', { pos: [p.index * 30, 10], control: p, hp: 100 }); g.light({ pos: [0, 4, 10], power: 1.6, range: 12 }); guard(g, 'A', [0, 0]); g.hud.eye() }`, 'eyes', 'players: { min: 2, max: 2, split: true },'); await two.run(1.2)
  const each = await two.eval(() => [...document.querySelectorAll('.geco-eye')].map((e) => { const r = e.getBoundingClientRect(); return [+e.children[3].getAttribute('r'), r.left + r.width / 2, r.top + r.height / 2, parseFloat(e.children[1].getAttribute('stroke-dasharray'))] })); assert.equal(each.length, 2, 'two eyes'); assert.ok(each[0][0] > each[1][0] + 1 && each[0][3] > 30 && each[1][3] < 5, `${JSON.stringify(each)}`); assert.ok(Math.hypot(each[0][1] - each[1][1], each[0][2] - each[1][2]) > 200, 'in different halves'); await two.clean()
})
const garden = async () => { const text = fs.readFileSync(new URL('../examples/garden/main.ts', import.meta.url), 'utf8'), s = await play(text); await s.eval((g) => { g.state.log = []; g.on('alarm', (l) => g.state.log.push(l)) }); return s }
/** Has the computer do something for the player, and waits for it. */
const go = async (s, to, o, seconds) => { await s.eval((g, [to, o]) => { g.state.did = ''; const a = g.autopilot(), t = typeof to === 'string' ? g.find(to) : to; a.goTo(t, o).then(() => { g.state.did = 'there' }, (e) => { g.state.did = String(e.message) }) }, [to, o]); for (let t = 0; t < seconds; t++) { await s.run(1); const did = await s.eval((g) => g.state.did || (g.over ? 'over' : '')); if (did) return did } return 'still under way' }
test('the garden: whoever creeps in the dark takes the pear and leaves unseen, whoever runs through the light is noticed and finds the gate shut', async () => {
  const s = await garden(), pear = () => s.eval((g) => !!g.state.pear)
  for (let i = 0; i < 4 && !await pear(); i++) { assert.equal(await go(s, 'pear', { sneak: true, near: 1.3 }, 90), 'there'); await s.eval((g) => { g.player.input.set({ hold: ['interact', 'crouch'] }) }); await s.run(1.1); await s.eval((g) => { g.player.input.set({ hold: ['crouch'] }) }) }
  assert.ok(await pear(), 'the pear is taken'); assert.ok(['there', 'over'].includes(await go(s, [0, -12.8], { sneak: true }, 120))); await s.run(0.5); assert.deepEqual(await s.eval((g) => [g.over, g.won, g.state.log]), [true, true, []], 'out again, and nobody knows'); assert.deepEqual(await s.errors(), []); await s.close()
  const r = await garden(); await go(r, 'pear', { near: 1.3 }, 20); await r.run(5); assert.ok(await r.eval((g) => g.state.log.includes('alert')), 'the alarm is raised'); assert.ok(await r.eval((g) => g.find('bars').pos.y) > -0.5, 'the gate is shut'); assert.deepEqual(await r.errors(), []); await r.close()
})
