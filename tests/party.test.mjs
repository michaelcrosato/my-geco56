// Rounds of different kinds: arenas and races take turns in one match, every place counts, and what a round needed goes with it.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const CONFIG = (people = 1) => `controls: { ...vehicleControls('boat'), dash: true, jump: true }, players: { min: ${people}, max: 4, bots: true }`
/** A pool with a raft in the middle and gates round it. One is a race, the other a fight on the raft. */
const PARTY = (kinds, more = '') => `g.box({ pos: [0, -7, 0], size: [120, 1, 120] }); g.water({ level: 0, dig: false }); const log: any[] = g.state.log = [], KINDS = ['frog', 'pig', 'penguin', 'crab'] as const
  const m: any = g.state.m = g.match({ places: [5, 3, 2, 1], rounds: ${kinds.length}, countdown: 1, seconds: 20, replay: false, who: (p) => ({ kind: KINDS[p.index], color: 'teal' }), ${more}
    round(n, m) {
      if (${JSON.stringify(kinds)}[n - 1] === 'race') { const r = g.race({ gates: [[-20, 24], [20, 24], [40, 0], [20, -24], [-20, -24], [-40, 0]], laps: 1, width: 12 }); g.state.races = [...(g.state.races ?? []), r]; return }
      m.own(g.floor({ r: 7, at: [0, 1.4, 0], crumble: { after: 0.7 } })); m.own(g.hazard('sweeper', { starts: 4 })); m.place([[-3, -3], [3, 3], [3, -3], [-3, 3]]); g.state.y = g.players.map((p) => p.entity!.pos.y)
    } })
  const going = () => [...g._going()].length; g.on('round', (n) => log.push({ n, race: !!g.race.now, views: g.render.rigs.length, eye: g.camera.mode, sees: [g.camera.target].flat().filter((e) => g.entities.includes(e as any)).length, cars: g.all('vehicle').length, things: g.entities.length, words: document.querySelectorAll('.ui-rc-call, .ui-rc-news, .ui-rc').length, going: going(), display: ['race', 'race-time', 'race-speed'].filter((id) => (g.player.hud as any).items.has(id)).length, bodies: g.players.map((p) => p.entity?.constructor.name).join() }))
  g.on('roundover', (by, n) => log.push({ n, by: by?.index, score: g.players.map((p) => p.score) }))`
/** Drives for everybody at this machine, and waits until something is so. */
const until = (s, test, seconds = 240) => s.eval(`async (g) => { for (let i = 0; i < ${seconds * 4}; i++) { if ((${test})(g)) return true; const r = g.race.now; if (r && r.state === 'run') for (const p of g.players) if (!p.bot && r.of(p) && !r.of(p).done) g.race.drive({ skill: 0.7 }, p); await window.__geco.run(0.25) } return false }`)

test('a race in a round is a race of everybody who plays: it counts in, its places count, and it leaves nothing behind', async () => {
  const s = await play(PARTY(['race', 'raft', 'race', 'raft']), { imports: 'vehicleControls', config: CONFIG(), tool: { seed: 5 } })
  assert.ok(await until(s, `(g) => g.race.now?.state === 'run'`, 20)); const start = await s.eval((g) => { const r = g.race.now; return { racers: r.racers.map((x) => [x.player?.index ?? x.bot?.index, x.name, !!x.driver, x.vehicle.rider?.constructor.name]), huds: r.huds.length, mode: g.camera.mode, bodies: g.players.map((p) => p.entity === r.of(p).who) } })
  assert.deepEqual(start.racers.map((x) => x[0]).sort(), [0, 1, 2, 3], JSON.stringify(start)); assert.deepEqual(start.racers.map((x) => x[2]), start.racers.map((x) => x[0] !== 0), 'computers drive for computer players, people for themselves'); assert.ok(start.racers.every((x) => x[3] === 'Creature'), JSON.stringify(start)); assert.equal(start.racers.at(-1)[0], 0, 'people start at the back'); assert.equal(start.huds, 1); assert.equal(start.mode, 'chase'); assert.deepEqual(start.bodies, [true, true, true, true])
  assert.ok(await until(s, `(g) => g.state.log.filter((x) => x.score).length > 2`)); const { log, y, old } = await s.eval((g) => ({ log: g.state.log, y: g.state.y, old: g.state.races.map((r) => [r.gone, r.results.map((x) => (x.racer.player ?? x.racer.bot).index)]) })), say = JSON.stringify(log), rounds = log.filter((x) => 'race' in x), ends = log.filter((x) => x.score)
  assert.deepEqual(rounds.map((r) => r.race), [true, false, true], say); for (const r of rounds) { assert.equal(r.views, 1, say); assert.equal(r.display, r.race ? 3 : 0, say) } assert.deepEqual(rounds.map((r) => [r.eye, r.sees]), [['chase', 1], ['group', 4], ['chase', 1]], say); assert.equal(rounds[1].cars, 0, say); assert.equal(rounds[1].words, 0, say); assert.equal(rounds[2].things, rounds[0].things, say); assert.ok(Math.abs(rounds[2].going - rounds[0].going) < 4, say); assert.ok(y.every((v) => Math.abs(v - 1.4) < 0.05), `[x, z] rests on the raft, not on the bottom of the pool: ${y}`)
  // First 5, then 3, 2 and 1, in the order in which they came home.
  const first = old[0][1]; assert.equal(old[0][0], true); assert.deepEqual(ends[0].score, [0, 1, 2, 3].map((i) => [5, 3, 2, 1][first.indexOf(i)]), say); assert.equal(ends[0].by, first[0]); const sum = (l) => l.reduce((a, b) => a + b, 0); assert.deepEqual(ends.map((e) => sum(e.score)), [11, 22, 33], say)
  assert.ok(await until(s, `(g) => g.sceneName === 'podium'`)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('two people get a view each for the race, and share one picture again on the raft; who is behind starts in front', async () => {
  const s = await play(PARTY(['raft', 'race', 'raft'], 'gentle: false,'), { imports: 'vehicleControls', config: CONFIG(2), tool: { seed: 9, params: { players: 2 } } }); await s.eval((g) => { g.players[1].bot = false })
  assert.ok(await until(s, `(g) => g.race.now?.state === 'run'`)); const race = await s.eval((g) => ({ views: g.render.rigs.length, huds: g.race.now.huds.length, grid: g.race.now.racers.map((r) => (r.player ?? r.bot).score) })); assert.deepEqual([race.views, race.huds], [2, 2]); assert.deepEqual(race.grid, [...race.grid].sort((a, b) => a - b), JSON.stringify(race))
  assert.ok(await until(s, `(g) => g.state.log.filter((x) => 'race' in x).length > 2`)); assert.equal(await s.eval((g) => g.render.rigs.length), 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the picture goes on with the new bodies, as the game has set it, and stays where it was put', async () => {
  const s = await play(`g.plane({ size: 30 }); const how = g.sceneParams.how, m: any = g.state.m = g.match({ to: 9, countdown: 0, arena: false, replay: false, round(n, m) { m.place([[-3, 0], [3, 0], [0, 3]], (p, at) => g.creature('pig', { pos: at, control: p, camera: false })); if (n === 1 && how === 'own') g.camera.follow(g.player.entity!, { mode: 'third', distance: 7 }); if (n === 1 && how === 'put') g.camera.look([0, 9, 9], [0, 0, 0]) } })`, { config: `players: { max: 3, bots: true }` })
  for (const [how, mode, body, far] of [['own', 'third', true, 7], ['put', 'free', false], ['', 'group', true]]) {
    const r = await s.eval(`async (g) => { g.go('play', { how: '${how}' }); await window.__geco.run(0.5); const m = g.state.m; for (let i = 0; i < 600 && !m.running; i++) await window.__geco.tick(1); m.end(g.player); for (let i = 0; i < 900 && !(m.n === 2 && m.running); i++) await window.__geco.tick(1); const c = g.camera, t = [c.target].flat(); return [c.mode, t[0] === g.player.entity, c.o.distance ?? null, m.n] }`)
    assert.deepEqual(r, [mode, body, far ?? null, 2], how)
  } assert.deepEqual(await s.errors(true), []); await s.close()
})
test('places by hand, ties, what is owned, and mistakes', async () => {
  const s = await play(`g.plane({ size: 30 }); const m: any = g.state.m = g.match({ places: [3, 2, 1], to: 6, still: false, arena: false, countdown: 0, seconds: 90, done: (w) => { g.state.won = w.index }, round(n, m) { g.state.old?.push(g.state.thing.alive); g.state.old ??= []; g.state.thing = m.own(g.box({ pos: [0, 5, 0], body: 'none' })); m.place([[-3, 0], [3, 0], [0, 3]], (p, at) => g.creature('pig', { pos: at, control: p, camera: false })) } })`, { config: `players: { max: 3, bots: true }`, tool: { seed: 2 } })
  const end = (js) => s.eval(`async (g) => { const m = g.state.m, P = g.players; for (let i = 0; i < 900 && !m.running; i++) await window.__geco.tick(1); ${js}; await window.__geco.tick(30); return P.map((p) => [m.score(p), m.wins(p)]) }`)
  assert.deepEqual(await end('m.end([P[2], P[0], P[1]])'), [[2, 0], [1, 0], [3, 1]]); assert.deepEqual(await end('m.point(P[1], 4); m.point(P[0], 1); m.end(P[1])'), [[4, 0], [4, 1], [4, 1]]); assert.deepEqual(await end('m.end()'), [[7, 0], [7, 1], [7, 1]], 'a draw: all share the first place')
  await s.run(4); assert.equal(await s.eval((g) => g.state.won), 1, 'even on points: whoever has won a round is in front, then the last round'); assert.deepEqual(await s.eval((g) => g.state.old), [false, false]); assert.deepEqual(await s.errors(true), []); await s.close()
  const bad = async (body) => { const s = await play(body, { imports: 'vehicleControls', config: CONFIG() }); await s.run(0.5); const e = (await s.errors()).join('\n'); await s.close(); return e }
  assert.match(await bad(`g.match({ places: [2, 1], round(n, m) { m.place([[0, 0]]) } })`), /does not know whom to make[\s\S]*who: \(p\) => p\.data\.animal/); assert.match(await bad(`g.match({ places: [2, 1], round(n, m) { m.own(undefined as any) } })`), /m\.own\(undefined\) has nothing to own/)
})
