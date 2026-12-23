// The rhythm of hunters in the look horror: a sign, a visit, peace; one at a time; and somebody clumsy gets through.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const MAP = `g.level('#########################\\n#.......#.......#.......#\\n#.......#.......#.......#\\n#.......#.......#.......#\\n####+#######+#######+####\\n#.......................#\\n#.......................#\\n####+#######+#######+####\\n#.......#.......#.......#\\n#.......#.......#.......#\\n#.......#.......#.......#\\n#########################', { style: 'asylum', dress: 0 })`
const HOUSE = `const l = ${MAP}, S = g.state; S.log = []; S.most = 0; const hero = S.hero = g.character('real_nurse_f', { pos: l.at(4, 2), control: true, camera: 'first', hp: 100, speed: 3.4 }); S.at = (c, r) => l.at(c, r)
  const foe = (at, brain) => g.character('real_gaunt', { pos: at, hp: 200, team: 'foe', tag: 'enemy', brain }); S.a = foe(l.at(20, 9), { kind: 'hunter', damage: 30, ...S.more }); S.b = foe(l.at(12, 9), { kind: 'melee', damage: 30 })
  g.on('hunt', (what, e) => S.log.push([what, +g.time.toFixed(1), e === S.a ? 'a' : 'b'])); hero.on('hurt', () => S.log.push(['hurt', +g.time.toFixed(1)])); hero.on('death', () => { S.log.push(['death', +g.time.toFixed(1)]) })
  g.update(() => { S.most = Math.max(S.most, g.ai.brains.filter((b) => b.level === 'alert').length); if (S.first === undefined && g.ai.brains.some((b) => b.level === 'alert')) S.first = g.time }); `
const config = (d = 'Normal') => `look: 'horror', controls: ['interact', 'sprint', 'light'], menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } }`

test('somebody clumsy reaches the third room in four of five rounds, and hunters come one at a time', async () => {
  let through = 0; const told = []
  for (let seed = 1; seed <= 5; seed++) {
    const s = await play(`${HOUSE} S.rooms = 0
      ;(async () => { const pilot = g.autopilot(g.player); for (const [c, r] of [[4, 3], [12, 2], [20, 2]]) { for (const [x, z] of [[c + 2, r === 3 ? 1 : 3], [c - 2, 2], [c, r]]) { await pilot.goTo(l.at(x, z), { near: 0.8, timeout: 40 }); await g.wait(g.range(5, 9)) } S.rooms++; await g.wait(6) } })()`, { config: config(), tool: { seed } })
    for (let i = 0; i < 16; i++) { await s.run(12); if (await s.eval((g) => g.state.rooms >= 3 || !g.state.hero.alive)) break }
    const r = await s.eval((g) => ({ rooms: g.state.rooms, alive: g.state.hero.alive, most: g.state.most, first: g.state.first ?? 999, log: g.state.log, t: g.time })); told.push(`${seed}: rooms ${r.rooms} ${r.alive ? 'alive' : 'dead'} ${r.t.toFixed(0)} s, first ${r.first.toFixed?.(0)}, ${r.log.map((x) => x.join(' ')).join(', ')}`)
    if (process.env.PACE) console.log(told.at(-1)); if (r.rooms >= 3 && r.alive) through++; assert.ok(r.first > 60, `nobody in the first minute: ${told.at(-1)}`); assert.ok(r.most <= 1, `one at a time: ${told.at(-1)}`); assert.ok(r.log.some((x) => x[0] === 'sign'), `it announces itself: ${told.at(-1)}`)
    assert.deepEqual(await s.errors(), []); await s.close()
  }
  assert.ok(through >= 4, `${through} of 5 came through\n${told.join('\n')}`)
})
test('visits are followed by peace, a blow ends one, and difficulty stretches it', async () => {
  const run = async (level, seconds) => {
    const s = await play(`${HOUSE} hero.on('death', () => {}); g.update(() => { if (hero.hp < 70) hero.hp = 100 })
      ;(async () => { const pilot = g.autopilot(g.player); for (;;) for (const [x, z] of [[4, 2], [12, 6], [12, 2], [20, 2], [20, 6], [4, 6], [4, 9], [12, 9]]) { await pilot.goTo(l.at(x, z), { near: 0.8, timeout: 40 }); await g.wait(g.range(3, 8)) } })()`, { config: config(), tool: { seed: 3, params: {} } })
    await s.eval((g, v) => { g.ai.skill = v }, level); for (let t = 0; t < seconds; t += 30) await s.run(30)
    const log = await s.eval((g) => g.state.log), most = await s.eval((g) => g.state.most); assert.deepEqual(await s.errors(), []); await s.close(); return { log, most }
  }
  const [normal, hard] = await Promise.all([run(0.5, 360), run(0.8, 360)]), of = (r, what) => r.log.filter((x) => x[0] === what); if (process.env.PACE) console.log(normal.log.join(' | '), '\nHARD', hard.log.join(' | '))
  for (const [r, k] of [[normal, 1], [hard, 0.6]]) {
    assert.ok(r.most <= 1); assert.ok(of(r, 'visit').length >= 3, 'they do come'); assert.ok(of(r, 'hurt').length >= 1, 'and strike')
    r.log.forEach((x, i) => { if (x[0] !== 'leave') return; const next = r.log.slice(i + 1).find((y) => y[0] === 'sign'); if (next) assert.ok(next[1] - x[1] > 19 * k, `peace after ${x}: ${next}`) })
    for (const h of of(r, 'hurt')) assert.ok(r.log.some((x) => x[0] === 'leave' && x[1] >= h[1] && x[1] < h[1] + 2), `it goes after its blow at ${h[1]}`)
  }
  assert.ok(of(hard, 'sign').length > of(normal, 'sign').length, `more on Hard: ${of(hard, 'sign').length}, ${of(normal, 'sign').length}`)
})
test('relentless knows no mercy, hunts brings the rhythm elsewhere, waves do not wait', async () => {
  const at = (look, brain, more = '') => play(`g.plane({ size: [80, 0, 80] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 1e5 }); ${more || `g.state.it = g.character('real_gaunt', { pos: [0, 9], rot: Math.PI, hp: 99, team: 'foe', brain: ${brain} })`}`, { config: `look: '${look}'` })
  const level = async (s) => { await s.run(4); const v = await s.eval((g) => g.ai.brains.map((b) => b.level)); assert.deepEqual(await s.errors(), []); await s.close(); return v }
  assert.deepEqual(await level(await at('horror', `{ kind: 'melee', relentless: true }`)), ['alert']); assert.deepEqual(await level(await at('horror', `'melee'`)), ['calm'])
  assert.deepEqual(await level(await at('neon', `'melee'`)), ['alert']); assert.deepEqual(await level(await at('neon', `{ kind: 'melee', hunts: true }`)), ['calm'])
  assert.ok((await level(await at('horror', '', `g.waves([{ enemies: '2 real_husk' }], { at: [[0, 9], [3, 9]], spawn: (n, p) => g.character(n, { pos: p, hp: 9, team: 'foe', tag: 'enemy', brain: 'melee' }) })`))).every((x) => x === 'alert'))
})
test('nobody comes nearer to the eye than three quarters of a metre, not even dead', async () => {
  for (const [who, kind] of [['real_gaunt', 'melee'], ['real_hound', 'swarm'], ['real_husk', 'zombie'], ['real_brute', 'hunter'], ['real_guard_m', 'melee']]) {
    const s = await play(`g.plane({ size: [80, 0, 80] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 1e6 }); g.state.it = g.character('${who}', { pos: [0, 5], rot: Math.PI, hp: 99, team: 'foe', brain: { kind: '${kind}', relentless: true, range: 1.2 } }); g.state.hits = 0; hero.on('hurt', () => g.state.hits++); hero.speed = 3; g.update(() => { if (g.state.push) hero.move({ x: 0, z: 1 }) })`, { config: `look: 'horror', controls: ['interact']` })
    const near = (seconds) => s.eval(async (g, sec) => { const V = new g.scene.position.constructor(); let body = 9, hand = 9; for (let i = 0; i < sec * 20; i++) { window.__geco.run(0.05); g._frame(1 / 60, 1, true); const eye = g.player.camera.three.position; g.state.it._ob.updateMatrixWorld(true); g.state.it._ob.traverse((b) => { if (!b.isBone) return; const d = V.setFromMatrixPosition(b.matrixWorld).distanceTo(eye); if (/arm|hand|finger|thumb|index|middle|ring|pinky|paw|elbow|wrist/i.test(b.name)) hand = Math.min(hand, d); else body = Math.min(body, d) }) } return [+body.toFixed(2), +hand.toFixed(2), g.state.hits] }, seconds)
    const alive = await near(7); await s.eval((g) => { g.state.it.hp = 1; g.state.it.hurt(9, { from: g.state.hero }) }); const dead = await near(1.5); if (process.env.PACE) console.log(who, kind, alive, dead)
    assert.ok(alive[0] >= 0.72, `${who}: body ${alive[0]} m`); assert.ok(dead[0] >= 0.72, `${who} dead: ${dead[0]} m`); assert.ok(alive[2] > 0, `${who} still strikes`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
