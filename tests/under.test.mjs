// Under the ground: vaults that are closed, tracks one can walk on, rooms that are there at two times, and what one carries through them. Without a browser.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { esbuild as build } from '../tools/bundle.mjs'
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

test('a track goes on where it only steps aside, and two beside each other stay two', async () => {
  const code = (await build({ entryPoints: [path.join(import.meta.dirname, '../engine/world/level/lines.ts')], bundle: true, write: false, format: 'esm' })).outputFiles[0].text, { linesOf } = await import(`data:text/javascript,${encodeURIComponent(code)}`)
  const lay = (...rows) => { const cells = rows.flatMap((r, row) => [...r].map((ch, col) => ({ ch, col, row }))), { lines, corners } = linesOf({ cells, at: (c, r) => cells.find((q) => q.col === c && q.row === r) }, (c) => c.ch === '~', 1, 3); return [lines.length, corners.length] }
  assert.deepEqual(lay('~~~~  ', '   ~~~'), [3, 2]); assert.deepEqual(lay('~~~~~', '~~~~~'), [2, 0]); assert.deepEqual(lay('~~~', '  ~', '~~~'), [3, 2])
})
test('behind the round wall of a bend nothing is drawn and nobody stands, and light ends at its face', async () => {
  const s = await bare(`g.l = g.level(['##############', '#............#', '#.##########.#', '#.#', '#.#', '###'], { style: 'sewer', dress: 0, seed: 2 })`), { l } = s.g, { corners } = l.vaults, left = []; assert.equal(corners.length, 2)
  const behind = (t, x, z) => { const u = (x - t.x) * t.a[0] + (z - t.z) * t.a[1], v = (x - t.x) * t.b[0] + (z - t.z) * t.b[1]; return Math.min(u, v) > 0.2 && Math.max(u, v) < t.r + 0.05 ? Math.hypot(u, v) - t.r : 0 }
  l.stills.root.traverse((m) => { const p = m.geometry?.attributes?.position; for (let i = 0; i < (p?.count ?? 0); i++) { const y = p.getY(i); if (y > 0.1 && y < 3.7 && corners.some((t) => behind(t, p.getX(i), p.getZ(i)) > 0.15)) left.push(`${m.material.name} at ${y.toFixed(1)}`) } }); assert.deepEqual(left, [])
  for (const t of corners) for (const far of [-2, -0.4, 0.4]) { const d = (t.r + far) * Math.SQRT1_2, x = t.x + (t.a[0] + t.b[0]) * d, z = t.z + (t.a[1] + t.b[1]) * d; assert.equal(l.inside([x, 0.2, z]), far < 0); assert.ok(Math.abs(l.light.wall[0].smooth(x, z) + far) < 0.12, `${far}: ${l.light.wall[0].smooth(x, z)}`) } assert.deepEqual(s.errors(), []); await s.close()
})
test('the example leads out: by the key of another time, through the gate, the carriage and three bends to the light of day', async () => {
  const s = await bare(fs.readFileSync(new URL('../examples/bend/main.ts', import.meta.url), 'utf8')), { g } = s, [l] = g._levels(), h = g.player.entity, at = (c) => l.find(c)[0], way = (a, b) => !!g.nav.path(a, b, { as: h }), out = l.at(13, 11), blink = async () => { g.player.input.set({ press: ['blink'] }); await s.run(0.3) }
  await s.run(0.5); assert.deepEqual([...l.boards.names], [['ELM ROW', 0]], 'one name at both times'); assert.ok(way(at('S'), at('x'))); assert.ok(!way(at('S'), out), 'the gate is shut'); assert.ok(!way(at('S'), at('K')), 'and so is the past'); h.pos.copy(at('x')); h._snap(); await blink(); assert.ok(way(h.pos, at('K'))); h.pos.copy(at('K')); h._snap(); await s.run(0.4); assert.ok(g.state.key); await blink(); assert.ok(way(h.pos, out)); assert.ok(way(out, l.at(24, 6))); assert.deepEqual(s.errors(), []); await s.close()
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
test('a place deep below another one keeps whoever is sent there; stairs that begin at a wall, and rooms that stand in a land, are told of', async () => {
  const s = await bare(`${HERO} g.world({ biome: 'meadow', size: 120 }); g.up = g.level(['#######', '#.....#', '#.....#', '###+###'], { style: 'crypt', at: [0, 0] }); g.low = g.level(['#######', '#.....#', '#.....#', '#######'], { style: 'winecellar', at: [0, -30, 0] }); g.deep = () => g.level([['#####', '#...#', '#####', '#v#', '#v#', '###'], ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####']], { style: 'crypt', at: [40, g.groundAt(40, 0) - 3.8, 0], outside: false })`), { g } = s, h = g.hero
  h.pos.copy(g.up.at(2, 1)); h._snap(); await s.run(0.5); h.pos.copy(g.low.at(3, 2)); h._snap(); await s.run(1.5); assert.ok(h.pos.y < -25, `he was fetched back to ${h.pos.y}`); assert.equal(g.low.roomAt(h.pos), g.low.rooms[0]); assert.equal(g.up.roomAt(h.pos), undefined); assert.deepEqual(s.errors(true), []); g.deep(); const said = s.errors(true).join('\n'); assert.match(said, /lower end is at a wall/); assert.match(said, /m deep in the land/); await s.close()
})
test('what cannot be a twin says so', async () => {
  const s = await bare(`${HERO} g.hop = () => { const l = g.level(['####', '#..#', '####'], { style: 'dungeon', at: [60, 0] }); l.cross(hero) }; g.make = (rooms: any, map = ['########', '#A.#a..#', '#..#...#', '########']) => g.level(map, { style: 'dungeon', rooms, at: [30, 30] })`), { g } = s, says = (f, re) => assert.throws(f, (e) => { assert.match(e.message, re); return true })
  says(() => g.make({ A: 'store', a: { twin: 'A' } }), /2 × 2|3 × 2[\s\S]*same floor/); says(() => g.make({ A: 'store', a: { twin: 'Z' } }), /no "Z" in a room/); says(() => g.make({ A: { twin: 'a' }, a: { twin: 'A' } }, ['#######', '#A.#a.#', '#######']), /same room/); says(() => g.make({ A: 'store', a: { twin: 'A', wear: 5 } }), /wear goes from 0/); says(() => g.make({ A: { like: 'store' }, a: 'store' }), /theme/); says(() => g.hop(), /there twice/); await s.close()
})
test('the water of a sewer takes along what floats, and nobody who stands in it', async () => {
  const s = await bare(`${HERO} g.l = g.level(['################', '#..............#', '#.##############', '#.#', '#.#', '###'], { style: 'sewer', dress: 0, seed: 2 }); hero.pos.copy(g.l.at(8, 1)).setY(-0.3); g.man = g.character('soldier_m', { pos: g.l.at(10, 1) }); g.b = g.box({ pos: g.l.at(6, 1).setY(0), size: 0.3, body: 'dynamic' })`), { g } = s, b = g.b.pos.clone(); await s.run(0.5); const h = g.hero.pos.clone(), m = g.man.pos.clone(); await s.run(6)
  const far = Math.abs(g.b.pos.x - b.x); assert.ok(far > 1.5, `the box went ${far.toFixed(1)} m`); assert.ok(g.b.pos.y > -0.3, `it swims: ${g.b.pos.y}`); for (const [e, was] of [[g.hero, h], [g.man, m]]) assert.ok(e.pos.distanceTo(was) < 0.05, `${e.pos.distanceTo(was).toFixed(2)} m`); assert.deepEqual(s.errors(), []); await s.close()
})
test('a torch seen from above lies on what is before whoever holds it, and rules know that', async () => {
  const s = await bare(`const hero = g.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'top' }); g.l = g.level(['######################', '#....................#', '#....................#', '######################'], { style: 'crypt', dress: 0, light: 0, at: [0, 0] }); g.l.power = 0; for (const l of g.l.lamps) l.on = false; hero.pos.copy(g.l.at(4, 1)); hero.yaw = Math.PI / 2; g.t = hero.torch({ battery: Infinity })`), { g } = s; await s.run(0.5)
  const p = g.hero.pos, at = (d) => g.lit([p.x + d, 0, p.z]); assert.deepEqual(s.errors(), []); assert.ok(g.t.way.y < -0.1 && g.t.way.x > 0.9, `it goes ${g.t.way.toArray()}`); assert.ok(at(2) > 0.4 && at(5) > 0.3, `${at(2)}, ${at(5)}`); assert.ok(at(-4) < 0.1, `behind him ${at(-4)}`); assert.deepEqual(s.errors(), []); await s.close()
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
test('computer players use what they carry, and only what is theirs', async () => {
  const s = await bare(`g.plane({ size: 60 }); g.who = g.players.map((p: any) => g.character('soldier_m', { pos: [p.index * 4, 0], control: p, hp: 100 })); g.aid = g.supply('medkit', { count: 2 }); g.who[1].hp = 30; g.character('orc', { pos: [4, 14], hp: 50, tag: 'enemy', team: 'foe' }); g.players[1].bot = true; g.bot(g.players[1], 'fighter', { foe: 'enemy' })`, { config: `controls: ['heal', 'jump'], players: { min: 2, max: 2 }` }), { g } = s
  await s.run(6); assert.equal(g.aid.of(g.who[1]), 1); assert.ok(g.who[1].hp > 40); assert.equal(g.aid.of(g.who[0]), 2); assert.deepEqual(s.errors(), []); await s.close()
})
test('a place where nothing stands can be used', async () => {
  const s = await bare(`${HERO} g.plane({ size: 30 }); g.state.n = 0; g.state.use = g.use([0, 1.2, 1.5], { label: 'Knock', run: () => { g.state.n++ } }); g.use([8, 8], { label: 'Dig', once: true, run: (_: any, at: any) => { g.state.dug = at.pos.y } })`, { config: `controls: ['interact']` }), { g } = s; await s.run(0.3); assert.equal(g.player.data.$use?.o.label, 'Knock'); g.player.input.set({ press: ['interact'] }); await s.run(0.6); assert.equal(g.state.n, 1)
  g.state.use.remove(); await s.run(0.2); assert.equal(g.player.data.$use, undefined); assert.equal(g.count('spot'), 1); g.hero.pos.set(8, 0, 7); g.hero._snap(); await s.run(0.2); g.player.input.set({ press: ['interact'] }); await s.run(0.6); assert.ok(Math.abs(g.state.dug - 1) < 0.1); assert.throws(() => g.use('door', { run() {} }), (e) => /a thing or a place/.test(e.message)); assert.deepEqual(s.errors(), []); await s.close()
})
