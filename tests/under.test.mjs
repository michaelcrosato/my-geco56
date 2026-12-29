// Under the ground: vaults that are closed, tracks one can walk on, rooms that are there at two times, and what one carries through them. Without a browser.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { bare } from '../tools/bare.mjs'

const CELLAR = ['#################', '#......#........#', '#......+........#', '#......#........#', '#......#........#', '#......####+#####', '####:###   #.#   ', '   #.#######.####', '   #............#', '   ######:#####.#', '        #.#   #.#', '   ######+#####.#', '   #............#', '   ##############'].join('\n')
const LINE = ['##########################', '#....#..............#....#', '#....#..............#....#', '#....+..P...........+....#', '#~~~~:~~~~~~~~~~~~~~:~~~~#', '####~#..............######', '   #~#..............#     ', '   #~########:#######     ', '   #~~~#   #........#     ', '   ###~#   #........#     ', '     #~#   ##########     ', '     ###                  '].join('\n')
const HERO = `const hero = g.hero = g.character('soldier_m', { pos: [0, 0, 0], control: true, hp: 100 }); `

test('nobody looks out of a vault: whatever way one looks in a room, there is a wall, and overhead the ceiling that the level tells of', async () => {
  for (const style of ['winecellar', 'crypt', 'sewer', 'metro']) {
    const s = await bare(`${HERO} g.l = g.level(${JSON.stringify(style === 'metro' ? LINE : CELLAR)}, { style: '${style}', dress: 0, rooms: ${style === 'metro' ? "{ P: 'platform' }" : '{}'} })`); const { g } = s, { l } = g, bad = []; for (const d of l.doors) d.lock(); await s.run(0.4)
    for (const c of l.cells) if (c.room && c.kind !== 'pillar' && l.inside([c.pos.x, c.pos.y + 0.3, c.pos.z])) {
      const eye = c.pos.clone().setY(c.pos.y + 1.4), out = []; for (let i = 0; i < 40; i++) { const a = i * 2.4, y = i / 39 * 2 - 1, r = Math.sqrt(1 - y * y), hit = g.physics.ray(eye, { x: Math.cos(a) * r, y, z: Math.sin(a) * r }, { max: 90, ignore: g.hero }); if (!hit) out.push([a, y].map((v) => +v.toFixed(2))) }
      const up = g.physics.ray(eye, { x: 0, y: 1, z: 0 }, { max: 20, ignore: g.hero }), high = l.ceiling(eye); if (out.length) bad.push(`${c.col},${c.row} open towards ${JSON.stringify(out[0])}`); if (!up || Math.abs(up.point.y - high) > 0.35) bad.push(`${c.col},${c.row} ceiling at ${up?.point.y.toFixed(2)}, told ${high.toFixed(2)}`)
    }
    assert.deepEqual(bad.slice(0, 5), [], style); assert.deepEqual(s.errors(), [], style); await s.close()
  }
})
test('one goes from the platform down to the track, through the carriage and the tunnel round its bends, and up again', async () => {
  const s = await bare(`${HERO} g.l = g.level(${JSON.stringify(LINE)}, { style: 'metro', rooms: { P: { theme: 'platform', sign: 'ELM ROW' } }, seed: 3 })`), { g } = s, { l } = g, car = l.thing('carriage'), go = async (at, what) => { const a = g.autopilot(g.player); void a.goTo(at, { near: 0.6 }); for (let i = 0; i < 80 && g.hero.dist(at) > 0.8; i++) await s.run(0.5); assert.ok(g.hero.dist(at) < 0.9, `${what}: ${g.hero.dist(at).toFixed(1)} m away, at ${g.hero.pos.toArray().map((v) => v.toFixed(1))}`) }
  g.hero.pos.copy(l.at(8, 2)); g.hero._snap?.(); await s.run(0.3); const track = l.at(6, 4); assert.ok(track.y < l.at(8, 2).y - 0.8, 'the track lies deeper'); assert.ok(l.rooms.some((r) => r.narrow && r.way), 'a tunnel')
  await go(car.pos, 'into the carriage'); assert.ok(g.hero.pos.y > track.y + 0.5, `on its floor: ${g.hero.pos.y}`); await go(l.at(4, 7), 'round the first bend'); await go(l.at(6, 10), 'to the end of the tunnel'); await go(l.at(8, 6), 'back up on the other platform'); assert.ok(Math.abs(g.hero.pos.y - l.at(8, 6).y) < 0.1); assert.deepEqual(s.errors(), []); await s.close()
})

test('the example leads out: by the key of another time, through the gate, the carriage and three bends to the light of day', async () => {
  const s = await bare(fs.readFileSync(new URL('../examples/bend/main.ts', import.meta.url), 'utf8')), { g } = s, [l] = g._levels(), h = g.player.entity, at = (c) => l.find(c)[0], way = (a, b) => !!g.nav.path(a, b, { as: h }), out = l.at(13, 11), blink = async () => { g.player.input.set({ press: ['blink'] }); await s.run(0.3) }
  await s.run(0.5); assert.ok(way(at('S'), at('x'))); assert.ok(!way(at('S'), out), 'the gate is shut'); assert.ok(!way(at('S'), at('K')), 'and so is the past'); h.pos.copy(at('x')); h._snap(); await blink(); assert.ok(way(h.pos, at('K'))); h.pos.copy(at('K')); h._snap(); await s.run(0.4); assert.ok(g.state.key); await blink(); assert.ok(way(h.pos, out)); assert.ok(way(out, l.at(24, 6))); assert.deepEqual(s.errors(), []); await s.close()
})
const TWICE = ['################', '#......#.......#', '#..A...+...B...#', '#......#.......#', '####+###########', '#..............#', '################', '#......#.......#', '#..a...+...b...#', '#......#.......#', '#+##############', '#......#        ', '########        '].join('\n')
test('a room at another time has the same things in the same places, and what lies behind its doors comes along', async () => {
  for (const style of ['hospital', 'manor', 'mine']) {
    const s = await bare(`${HERO} g.l = g.level(${JSON.stringify(TWICE)}, { style: '${style}', wear: 0, rooms: { A: {}, a: { twin: 'A', wear: 1 } }, legend: { B: 'mark', b: 'mark' } }); g.hop = (o: any) => g.l.cross(hero, o)`), { g } = s, { l } = g, h = g.hero, [A, B, a, b] = 'ABab'.split('').map((c) => l.roomAt(l.find(c)[0])), d = l.find('a')[0].sub(l.find('A')[0])
    assert.deepEqual([a.twins, b.twins, A.twins, a.theme, b.theme], [[A], [B], [a], A.theme, B.theme], style); const of = (r) => l.things.filter((t) => t.room === r), both = of(a).filter((t) => t.twin), here = both.filter((t) => t.pos.distanceTo(t.twin.pos.clone().add(d)) < 0.02).length
    assert.ok(both.length > of(A).length * 0.45, `${style}: ${both.length} of ${of(A).length} are left`); assert.ok(here > both.length * 0.4 && here < both.length, `${style}: ${here} of ${both.length} where they stood`); assert.ok(both.every((t) => t.twin.twin === t && t.twin.name === t.name)); assert.deepEqual([l.wearOf(A), l.wearOf(a), l.wearOf(b)], [0, 1, 1])
    // The same step, years later, and back; a place that somebody stands in the way of is left by a hand's breadth.
    h.pos.copy(l.random({ room: A })); h.yaw = 1; h._snap(); await s.run(0.2); const was = h.pos.clone(); assert.equal(g.hop({ look: 'none' }), a); assert.ok(h.pos.distanceTo(was.clone().add(d)) < 1.2, style); assert.ok(l.inside(h.pos)); assert.equal(l.roomAt(h.pos), a); await s.run(0.3); assert.equal(g.hop({ look: 'dark', to: 'A' }), A); assert.ok(h.pos.distanceTo(was) < 1.5)
    const spot = l.find('B')[0]; assert.ok(l.twin(spot).distanceTo(l.find('b')[0]) < 1e-3); h.pos.copy(l.at(8, 5)); h._snap(); assert.equal(g.hop(), undefined, 'the corridor is there once'); assert.equal(l.twin(h.pos), undefined); assert.deepEqual(s.errors(), []); await s.close()
  }
})
test('what cannot be a twin says so', async () => {
  const s = await bare(`${HERO} g.hop = () => { const l = g.level(['####', '#..#', '####'], { style: 'dungeon', at: [60, 0] }); l.cross(hero) }; g.make = (rooms: any, map = ['########', '#A.#a..#', '#..#...#', '########']) => g.level(map, { style: 'dungeon', rooms, at: [30, 30] })`), { g } = s, says = (f, re) => assert.throws(f, (e) => { assert.match(e.message, re); return true })
  says(() => g.make({ A: 'store', a: { twin: 'A' } }), /2 × 2|3 × 2[\s\S]*same floor/); says(() => g.make({ A: 'store', a: { twin: 'Z' } }), /no "Z" in a room/); says(() => g.make({ A: { twin: 'a' }, a: { twin: 'A' } }, ['#######', '#A.#a.#', '#######']), /same room/); says(() => g.make({ A: 'store', a: { twin: 'A', wear: 5 } }), /wear goes from 0/); says(() => g.make({ A: { like: 'store' }, a: 'store' }), /theme/); says(() => g.hop(), /there twice/); await s.close()
})
test('supplies are counted, found, explained, refused and thrown', async () => {
  const s = await bare(`${HERO} g.plane({ size: 60 }); const S = g.state; S.flares = g.supply('flare', { count: 2, max: 3, toss: { land: (at: any) => { S.fell = at.toArray() } } }); S.salt = g.supply('salt', { count: 0, max: 9, label: 'Salt', icon: 'salt_shaker', action: 'item', hint: 'Lay a line with [item].', run: (who: any, at: any) => { S.line = at.z; return S.line < 5 } }); S.aid = g.supply('medkit', { count: 1 })
    g.wrong = [() => g.supply('flare'), () => g.supply('sugar'), () => g.supply('stone'), () => g.supply('bottle', { action: 'flare' }), () => g.pickup({ shape: 'can', pos: [9, 9] })]; g.lie = () => { g.pickup({ shape: 'medkit', pos: [0, 12], float: false }); S.salt.drop([0, 9], 4); S.flares.drop([0, 6], 2) }`, { config: `controls: ['flare', 'item', 'heal', 'interact', 'jump']` }), { g } = s, { flares, salt, aid } = g.state, h = g.hero, press = async (a) => { g.player.input.set({ press: [a] }); await s.run(0.3) }
  await s.run(0.2); assert.deepEqual([flares.count, salt.count, aid.of(h)], [2, 0, 1]); await press('flare'); assert.equal(flares.count, 1); assert.equal(g.count('tossed'), 1); await s.run(2); assert.ok(g.state.fell && Math.hypot(g.state.fell[0], g.state.fell[2]) > 3, 'it flies'); assert.ok(g.lit([g.state.fell[0], 0.4, g.state.fell[2]]) > 0.1, 'and burns')
  await press('heal'); assert.equal(aid.count, 1, 'nobody binds what is whole'); h.hp = 50; await press('heal'); assert.deepEqual([aid.count, h.hp], [0, 90])
  // Three can be carried: of two that lie there one stays.
  g.lie(); h.pos.set(0, 0, 6); h._snap(); await s.run(0.3); assert.equal(flares.count, 3); h.pos.set(0, 0, 9); h._snap(); await s.run(0.3); assert.equal(salt.count, 4); h.pos.set(0, 0, 12); h._snap(); await s.run(0.3); assert.equal(aid.count, 1, 'a medkit waits in the pocket')
  await press('item'); assert.deepEqual([g.state.line, salt.count], [12, 4], 'given back'); h.pos.set(0, 0, 2); h._snap(); await s.run(0.1); assert.equal(salt.use(), true); assert.equal(salt.count, 3); assert.equal(flares.give(5), 0); flares.count = 1; assert.deepEqual([flares.use(), flares.use()], [true, false]); assert.deepEqual(s.errors(), [])
  for (const [i, re] of [[0, /called before/], [1, /what it does[\s\S]*run/], [2, /no action called "throw"/], [3, /taken by flare/], [4, /g\.supply\('can'/]]) assert.throws(g.wrong[i], (e) => { assert.match(e.message, re); return true }); await s.close()
})
test('a place where nothing stands can be used', async () => {
  const s = await bare(`${HERO} g.plane({ size: 30 }); g.state.n = 0; g.state.use = g.use([0, 1.2, 1.5], { label: 'Knock', run: () => { g.state.n++ } }); g.use([8, 8], { label: 'Dig', once: true, run: (_: any, at: any) => { g.state.dug = at.pos.y } })`, { config: `controls: ['interact']` }), { g } = s; await s.run(0.3); assert.equal(g.player.data.$use?.o.label, 'Knock'); g.player.input.set({ press: ['interact'] }); await s.run(0.6); assert.equal(g.state.n, 1)
  g.state.use.remove(); await s.run(0.2); assert.equal(g.player.data.$use, undefined); assert.equal(g.count('spot'), 1); g.hero.pos.set(8, 0, 7); g.hero._snap(); await s.run(0.2); g.player.input.set({ press: ['interact'] }); await s.run(0.6); assert.ok(Math.abs(g.state.dug - 1) < 0.1); assert.throws(() => g.use('door', { run() {} }), (e) => /a thing or a place/.test(e.message)); assert.deepEqual(s.errors(), []); await s.close()
})
