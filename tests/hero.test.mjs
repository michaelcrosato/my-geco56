// Anything can be a hero, and every hero can do the moves of platform games.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'

const cfg = { config: `controls: ['jump', 'dash', 'crouch', 'interact'], assets: ['toy_knight', 'ranger_f']` }
const BODY = { model: `robo.put(o)`, creature: `g.creature('fox', { ...o, tall: 1.2 })`, character: `g.character('toy_knight', { ...o, tall: 1.4 })` }
const yard = (body) => `
  const robo = g.model((m) => { m.paint('#ff8a3d'); m.box(0.7, 0.8, 0.5, 0.1).at(0, 0.7, 0); m.part('leg_l', [0.18, 0.36, 0], () => m.box(0.2, 0.36, 0.26).at(0.18, 0.18, 0)); m.part('leg_r', [-0.18, 0.36, 0], () => m.box(0.2, 0.36, 0.26).at(-0.18, 0.18, 0)) })
  g.box({ pos: [0, -0.5, 0], size: [90, 1, 6] }); g.box({ pos: [8, 1.5, 0], size: [2, 3, 3] }); g.box({ pos: [13, 5, 0], size: [1, 10, 3] }); g.box({ pos: [-3, 1.35, 0], size: [2, 1, 3] })
  g.platform({ at: [-8, 1.8, 0], size: [3, 0.4, 3], through: true, tag: 'thin' }); g.platform({ at: [20, 1, 0], size: [4, 0.4, 3], belt: 2 })
  g.ladder({ at: [-13, 0, -0.5], h: 4 }); g.platform({ at: [-15, 4, 0], size: [3, 0.4, 3] }); g.rope({ at: [-22, 9, 0], h: 5 }); g.rail([[-28, 2, 0], [-38, 2, 0]])
  const o: any = { pos: [0, 0, 0], control: true, camera: 'side', jump: 2.2, jumps: 2, speed: 7, skills: true, hp: 100 }, hero: any = ${body}
  const said: string[] = g.state.said = []; for (const e of ['jump', 'land', 'wall', 'hang', 'climb', 'rope', 'rail', 'glide', 'pound', 'slide', 'dash', 'stomp']) hero.on(e, (x: any) => said.push(e + (typeof x === 'string' ? ':' + x : '')))
  g.state.hero = hero`
const at = (s, x, y) => s.eval(async (g, p) => { const h = g.state.hero; g.player.input.set({ move: [0, 0], hold: [] }); h.skills.stop(); h.vel.set(0, 0, 0); h.pos.set(p[0], p[1], 0); h._snap(); await __geco.run(0.3, false); g.state.said.length = 0 }, [x, y])
const put = (s, o) => s.eval((g, a) => g.player.input.set(a), o)
const now = (s) => s.eval((g) => { const h = g.state.hero; return { x: h.pos.x, y: h.pos.y, z: h.pos.z, vx: h.vel.x, vy: h.vel.y, doing: h.doing, said: [...g.state.said], tall: h.mover.s.height } })
/** Runs until the hero does something, at most so many seconds. */
const until = (s, doing, sec = 2) => s.eval(async (g, a) => { for (let i = 0; i < a.sec * 60 && g.state.hero.doing !== a.doing; i++) await __geco.tick(1); return g.state.hero.doing }, { doing, sec })

for (const [kind, body] of Object.entries(BODY)) test(`${kind}: jumps, walls, ledges, dashes, glides, pounds and slides`, async () => {
  const s = await play(yard(body), cfg); await s.run(0.3); let p
  await put(s, { move: [1, 0] }); await s.run(0.6); p = await now(s); assert.ok(p.x > 3 && p.z === 0 && p.doing === 'run', `runs along x: ${JSON.stringify(p)}`)
  await at(s, 1, 0); await put(s, { hold: ['jump'] }); await s.run(0.35); await put(s, { hold: [] }); await s.run(0.05); await put(s, { hold: ['jump'] }); await s.run(0.9); p = await now(s); assert.equal(p.doing, 'glide'); assert.ok(p.vy > -2.2 && p.y > 2.5, `sails: ${p.vy}`); assert.deepEqual(p.said.slice(0, 3), ['jump:ground', 'jump:air', 'glide'])
  await at(s, 4.5, 0); await put(s, { move: [1, 0], hold: ['jump'] }); assert.equal(await until(s, 'hang'), 'hang', 'takes hold of the edge'); await s.run(0.45); p = await now(s); assert.ok(Math.abs(p.y - 3) < 0.05, `pulls itself up: ${p.y}`)
  await at(s, 11.6, 8); await put(s, { move: [1, 0] }); assert.equal(await until(s, 'wall'), 'wall'); await s.run(0.3); p = await now(s); assert.ok(p.vy > -3.2, `slides slowly: ${p.vy}`); await put(s, { hold: ['jump'] }); await s.run(0.15); p = await now(s); assert.ok(p.vx < -5 && p.vy > 0 && p.said.includes('jump:wall'), `jumps off: ${JSON.stringify(p)}`)
  await at(s, 1, 0); await put(s, { hold: ['jump'] }); await s.run(0.3); const y = (await now(s)).y; await put(s, { move: [1, 1], press: ['dash'] }); await s.run(0.17); p = await now(s); assert.ok(p.x > 2.5 && p.y > y + 1.4, `dashes up and across: ${p.x}, ${p.y - y}`); await put(s, { move: [1, 0] }); await s.run(0.3); await put(s, { press: ['dash'] }); await s.run(0.05); assert.equal((await now(s)).said.filter((x) => x === 'dash').length, 1, 'one dash in the air')
  await at(s, 1, 0); await put(s, { hold: ['jump'] }); await s.run(0.3); await put(s, { hold: ['crouch'] }); await s.run(0.45); p = await now(s); assert.ok(p.y < 0.05 && p.said.includes('pound') && p.said.includes('land'), JSON.stringify(p))
  await at(s, -7, 0); await put(s, { move: [1, 0] }); await s.run(0.35); await put(s, { hold: ['crouch'] }); await s.run(0.55); await put(s, { hold: [] }); await s.run(0.6); p = await now(s); assert.ok(p.x > -1.5 && p.said.includes('slide'), `slides under a bar 0.85 m high: ${JSON.stringify(p)}`); const full = await s.eval((g) => g.state.hero.mover.s.height); assert.ok(full > 1.1, 'and stands up again')
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('ladders, ropes, rails, thin platforms and belts', async () => {
  const s = await play(yard(BODY.model), cfg); let p; await s.run(0.2)
  await at(s, -8, 0); await put(s, { hold: ['jump'] }); await s.run(0.9); p = await now(s); assert.ok(Math.abs(p.y - 1.8) < 0.05, `up through it: ${p.y}`); await put(s, { move: [0, -1], hold: [] }); await s.run(0.1); await put(s, { hold: ['jump'] }); await s.run(0.5); assert.ok((await now(s)).y < 0.05, 'and down again')
  await at(s, -13, 0); await put(s, { move: [0, 1] }); await s.run(0.4); assert.equal((await now(s)).doing, 'climb'); await s.run(1.2); await put(s, { move: [-1, 0] }); await s.run(0.5); p = await now(s); assert.ok(Math.abs(p.y - 4) < 0.05 && p.x < -13.6, `off at the top: ${p.x}, ${p.y}`)
  await at(s, -20.3, 4.6); await put(s, { move: [-1, 0], hold: ['jump'] }); assert.equal(await until(s, 'rope', 1), 'rope'); const swing = await s.eval(async (g) => { let most = 0; const w = g.find('rope').swing; for (let i = 0; i < 360; i++) { g.player.input.set({ move: [Math.sign(w.vx) || 1, 0], hold: [] }); await __geco.tick(1); most = Math.max(most, Math.abs(w.x)) } return most }); assert.ok(swing > 0.7 && swing <= 1.16, `swings: ${swing}`)
  await put(s, { press: ['jump'] }); await s.run(0.05); assert.ok((await now(s)).said.includes('jump:rope'))
  await at(s, -29, 3.2); assert.equal(await until(s, 'rail', 1), 'rail'); await put(s, { hold: ['jump'] }); await s.run(0.05); p = await now(s); assert.ok(p.said.includes('jump:rail') && Math.abs(p.vx) > 4, JSON.stringify(p))
  await at(s, 19, 1); await s.run(0.5); p = await now(s); assert.ok(p.x > 19.8, `carried by the belt: ${p.x}`); await put(s, { hold: ['jump'] }); await s.run(0.3); const x = (await now(s)).x; assert.ok(x - p.x > 0.4, 'and keeps its speed in a jump')
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('treads on enemies, lifts things and throws them', async () => {
  const s = await play(yard(BODY.character) + `
    g.creature('slime', { pos: [3, 0, 0], hp: 15, tag: 'foe', team: 'x' }); g.creature('slime', { pos: [40, 0, 0], hp: 15, tag: 'far', team: 'x', rot: 1 }); g.carry(g.box({ pos: [35, 0.4, 0], size: 0.7, body: 'dynamic', tag: 'crate' }), { damage: 30 })`, cfg)
  await s.run(0.2); await at(s, 3, 2.6); await s.run(0.5); assert.equal(await s.eval((g) => g.count('foe')), 0); assert.ok((await now(s)).said.includes('stomp'))
  await at(s, 34, 0); await put(s, { move: [0.3, 0] }); await s.run(0.1); await put(s, { move: [0, 0], press: ['interact'] }); await s.run(0.5); assert.ok(await s.eval((g) => g.find('crate').pos.y > 0.6), 'carries it'); await put(s, { press: ['interact'] }); await s.run(0.9); assert.ok(await s.eval((g) => !g.find('far') && g.find('crate').pos.x > 37), 'throws it at somebody'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('without a player it goes where the code says, and mistakes are answered', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [40, 1, 40] }); const e = g.box({ pos: [0, 0, 0], size: [0.6, 1, 0.6], control: false, jump: 1, tag: 'e' }); e.update = () => { e.move({ x: 1, z: 0 }) }; g.after(0.5, () => { e.jump() })
    g.character('toy_knight', { pos: [0, -14], tag: 'prey', hp: 100, control: true, camera: false }); g.model((m) => { m.paint('red'); m.box(0.6, 1, 0.5).at(0, 0.5, 0) }).put({ pos: [0, -7], rot: Math.PI, control: false, hp: 20, tag: 'foe', brain: 'melee' })
    g.box({ pos: [0, 0, 5], size: 1, control: true, skills: ['wal' as any], camera: false })`, cfg)
  await s.run(1); const e = await s.eval((g) => { const e = g.find('e'); return [e.pos.x, e.pos.y, e.doing] }); assert.ok(e[0] > 4 && e[1] > 0.1, `${e}`); await s.run(4); assert.ok(await s.eval((g) => g.find('prey').hp < 100 || g.find('foe').dist(g.find('prey')) < 4), 'a mind can use its legs'); assert.match((await s.errors()).join('\n'), /no skill "wal"[\s\S]*"wall"/); await s.close()
})
test('the clock keeps the best run, its splits and its ghost, and changes nothing in the world', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [90, 1, 90] }); const h = g.character('toy_knight', { pos: [0, 0], control: true, camera: { mode: 'third', yaw: 0 } }); g.state.h = h; const r = g.state.r = g.run(h, { name: 'test' }); g.update(() => { if (h.pos.z > 4) r.split('gate'); if (h.pos.z > 9 && !r.over) g.state.end = r.finish() })`, cfg)
  const go = async (wait) => { await s.run(0.6); await s.eval((g) => g.player.input.set({ dir: { x: 0, z: 1 } })); await s.run(0.4); await s.eval((g, w) => g.player.input.set({ dir: { x: 0, z: w } }), wait); await s.run(0.5); await s.eval((g) => g.player.input.set({ dir: { x: 0, z: 1 } })); await s.run(2.2); return s.eval((g) => ({ end: g.state.end, splits: { ...g.state.r.splits }, ghost: g.scene.children.some((c) => c.name === 'ghost of the best run'), n: g.entities.length })) }
  const a = await go(1); assert.ok(a.end.record && a.end.before === undefined && a.splits.gate > 0.5 && !a.ghost, JSON.stringify(a)); await s.eval(async (g) => { g.go('play', {}, 0); await __geco.run(0.05) })
  const b = await go(0); assert.ok(!b.end.record && b.end.gap > 0.3 && b.ghost && b.n === a.n, JSON.stringify(b)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the side view stays calm in small jumps, the view from behind stays out of walls, one glides into the other', async () => {
  const s = await play(yard(BODY.model) + `; const W = (x: number, z: number, w: number, d: number) => g.box({ pos: [x, 2, z], size: [w, 4, d], tag: 'block' }); g.box({ pos: [0, -0.5, 60], size: [60, 1, 60] }); W(-2, 60, 0.3, 20); W(2, 58, 0.3, 16); W(6, 70, 16, 0.3); W(10, 66, 16, 0.3)`, cfg)
  const film = (sec) => s.eval(async (g, n) => { const c = g.camera.three.position, out = []; for (let i = 0; i < n * 60; i++) { await __geco.tick(1); __geco.draw(1 / 60); out.push([c.x, c.y, c.z]) } return out }, sec)
  await film(0.5); await put(s, { press: ['jump'], hold: ['jump'] }); let f = await film(0.45); assert.ok(Math.max(...f.map((p) => p[1])) - f[0][1] < 0.45, 'a jump does not lift the view'); await at(s, 8, 3); f = await film(1.6); assert.ok(f.at(-1)[1] - f[0][1] > 1 || f.at(-1)[1] > 4.2, `but standing higher does: ${f.at(-1)[1]}`)
  await s.eval((g) => { const h = g.state.hero; h.skills.plane = undefined; h.pos.set(0, 0, 53); g.camera.follow(h, { mode: 'third', yaw: 0 }) }); f = await film(1); const leap = Math.max(...f.slice(1).map((p, i) => Math.hypot(p[0] - f[i][0], p[1] - f[i][1], p[2] - f[i][2]))); assert.ok(leap < 4, `glides over: ${leap}`)
  const bad = await s.eval(async (g) => { let bad = 0; for (const [x, z, n] of [[0, 1, 120], [1, 0, 90], [-1, 0, 60], [0, -1, 90]]) { g.player.input.set({ dir: { x, z } }); for (let i = 0; i < n; i++) { await __geco.tick(1); __geco.draw(1 / 60); if (g.physics.overlap(g.camera.three.position, 0.08).some((e) => e.is('block'))) bad++ } } return bad }); assert.equal(bad, 0, 'never inside a wall')
  await s.eval((g) => g.camera.follow(g.state.hero, { mode: 'rail', path: [[0, 0, 40], [0, 0, 80]] })); await put(s, { dir: { x: 0, z: 0 } }); await film(1.5); const d = await s.eval((g) => g.camera.three.position.z - g.state.hero.pos.z); assert.ok(Math.abs(d + 7) < 0.8, `follows behind on the line: ${d}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('every kind of hero shows behind a wall when seen from above, but not behind a post, over a low wall, at once or in a film', async () => {
  const look = (g, at) => { const [wall] = g.all(at), h = g.state.hero, y = g.camera.yaw; h.pos.set(wall.pos.x + Math.sin(y) * 0.9, 0, wall.pos.z + Math.cos(y) * 0.9); h.vel.set(0, 0, 0); h._snap() }, seen = (g) => { let n = 0; g.scene.traverseVisible((x) => { if (x.name === 'hidden') n++ }); return n > 0 }
  for (const body of Object.values(BODY)) {
    const s = await play(yard(body).replace(`camera: 'side'`, `camera: 'iso'`) + `; const W = (x: number, w: number, h: number, tag: string) => g.box({ pos: [x, h / 2, -40], size: [w, h, 0.3], tag }); g.box({ pos: [0, -0.5, -40], size: [90, 1, 30] }); W(0, 6, 4, 'wall'); W(20, 0.2, 4, 'post'); W(-20, 6, 0.3, 'low')`, cfg)
    const at = async (tag, frames) => { await s.eval(look, tag); return s.eval(async (g, [n, f]) => { for (let i = 0; i < n; i++) { await __geco.tick(1); __geco.draw(1 / 60) } return eval(f)(g) }, [frames, String(seen)]) }
    assert.equal(await at('wall', 5), false, 'not at once'); assert.equal(await at('wall', 40), true, 'behind a wall'); assert.equal(await at('post', 40), false, 'not behind a post'); assert.equal(await at('low', 40), false, 'not for its feet')
    await s.eval((g) => { g.filming = true }); assert.equal(await at('wall', 40), false, 'not in a film'); await s.close()
  }
})
test('seen from above, dark heroes and bosses on dark ground have a soft edge of light; on bright ground they need none', async () => {
  const edges = async (floor) => {
    const s = await play(`g.sky({ time: 12 }); g.plane({ size: 90, mat: '${floor}' }); const dark = (tag, x, o) => g.model((m) => { m.paint('#101214'); m.cylinder(0.5, 1.5).at(0, 0.75) }).put({ pos: [x, 0], hp: 9, tag, ...o }); g.state.all = [dark('hero', -3, { control: true, camera: false }), dark('other', 0, {}), dark('boss', 3, {})]; g.camera.follow([0, 0, 0], { mode: 'top', distance: 12 })`, { sees: true, page: { width: 480, height: 270 } }); await s.run(0.5)
    // Where the picture is brighter than without what is drawn for it, and whom of the three that is next to.
    const r = await s.eval(async (g) => { const { late } = g.render.pipeline, lum = (d, i) => d[i] * 0.2 + d[i + 1] * 0.7 + d[i + 2] * 0.1, { w, data: a } = await g.render.pixels(); late.visible = false; const { data: b } = await g.render.pixels(), at = g.state.all.map((e) => (e.pos.clone().project(g.camera.three).x / 2 + 0.5) * w), n = [0, 0, 0]; let most = 0; for (let i = 0; i < a.length; i += 4) { const d = lum(a, i) - lum(b, i), far = at.map((x) => Math.abs(x - i / 4 % w)); most = Math.max(most, d); if (d > 5) n[far.indexOf(Math.min(...far))]++ } return { n, most, at } }); assert.deepEqual(await s.errors(), []); await s.close(); return r
  }
  const dark = await edges('#141618'), bright = await edges('#8fae72'); assert.ok(dark.n[0] > 60 && dark.n[2] > 60 && dark.n[1] === 0 && dark.most < 90, JSON.stringify(dark)); assert.ok(bright.n.every((n) => n < 10), JSON.stringify(bright))
})
test('a round shadow lies below whoever is in the air, on the first thing there, and goes when it lands', async () => {
  for (const body of Object.values(BODY)) {
    const s = await play(yard(body) + `; g.box({ pos: [30, 1, 0], size: [4, 2, 4] }); g.box({ pos: [30, -0.5, 0], size: [40, 1, 9] }); g.ball({ pos: [36, 3, 0], r: 0.3, body: 'none', shadow: 'drop' })`, cfg); await s.run(0.5)
    const marks = () => s.eval(async (g) => { __geco.draw(1 / 60); return g.fx.system.decals.list.filter((d) => d._kind === 8 && d._life === Infinity).map((d) => [d.pos.x, d.pos.y, d.w, d.opacity]) }), go = (y) => s.eval(async (g, y) => { const h = g.state.hero; h.pos.set(30, y, 0); h.vel.set(0, 0, 0); await __geco.tick(5); h.vel.set(0, 0, 0) }, y)
    assert.equal((await marks()).length, 1, 'only the ball, which asked for it'); await go(4); const low = (await marks()).find((m) => Math.abs(m[0] - 30) < 0.5); await go(9); const high = (await marks()).find((m) => Math.abs(m[0] - 30) < 0.5)
    assert.ok(low && high && Math.abs(low[1] - 2) < 0.02 && high[2] < low[2] && high[3] < low[3], JSON.stringify([low, high])); await s.run(3); assert.equal((await marks()).length, 1, 'gone after landing'); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('a hero fills a good part of the picture from the side and from above, more on a phone; tall says how many metres are seen', async () => {
  const share = async (device, camera) => { const s = await play(`g.box({ pos: [0, -0.5, 0], size: [90, 1, 90] }); g.state.h = g.character('ranger_f', { pos: [0, 0], control: true, camera: ${JSON.stringify(camera)} })`, { ...cfg, device }); await s.run(0.5); const k = await s.eval((g) => { __geco.draw(1 / 60); const h = g.state.h, c = g.camera.three; c.updateMatrixWorld(); const a = h.pos.clone().project(c), p = h.pos.clone(); p.y += h.height; return (p.project(c).y - a.y) / 2 }); assert.deepEqual(await s.errors(true), []); await s.close(); return k }
  const side = await share('desktop', 'side'), iso = await share('desktop', 'iso'), phone = await share('phone', 'side'), own = await share('desktop', { mode: 'side', tall: 18 })
  assert.ok(side > 0.14 && side < 0.19, `side ${side}`); assert.ok(iso > 0.1 && iso < 0.18, `iso ${iso}`); assert.ok(phone > side * 1.15, `phone ${phone}`); assert.ok(Math.abs(own - 1.79 / 18) < 0.012, `tall ${own}`)
})
test('both courses of the example can be won', async () => {
  const dir = new URL('../examples/climb/', import.meta.url), files = Object.fromEntries(['models', 'bot', 'course', 'ridge', 'peak'].map((f) => [f + '.ts', fs.readFileSync(new URL(f + '.ts', dir), 'utf8')])), main = fs.readFileSync(new URL('main.ts', dir), 'utf8')
  for (const level of [1, 2]) {
    const s = await play(main, { files, tool: { params: { level, auto: true } } }); const end = await s.eval(async (g) => { for (let i = 0; i < 150 && !g.over; i++) await __geco.run(1, false); return { won: g.won, time: g.time, letters: g.state.letters } })
    assert.ok(end.won, `level ${level}: ${JSON.stringify(end)}`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('creatures that hover or roll dash as well, and take a turning rate and a radius', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [90, 1, 90] }); const st = g.state; st.bee = g.creature('bee', { control: true, camera: false }); st.ball = g.creature('panda', { pos: [9, 0], physics: 'ball' }); st.fat = g.creature('dog', { pos: [-9, 0], radius: 0.9, turn: 3 })`, { config: `controls: ['jump', 'dash']` })
  const r = await s.eval(async (g) => {
    const { bee, ball, fat } = g.state, T = (n) => window.__geco.tick(n), dash = async (e) => { e.possess(g.player, false); await T(60); const at = e.pos.clone(); g.player.input.set({ press: ['dash'] }); await T(24); e.player = undefined; return e.pos.distanceTo(at) }
    return { bee: await dash(bee), ball: await dash(ball), radius: fat.radius, turn: fat.turnRate }
  })
  assert.ok(r.bee > 1, `the bee dashed ${r.bee} m`); assert.ok(r.ball > 1, `the ball dashed ${r.ball} m`); assert.equal(r.radius, 0.9); assert.equal(r.turn, 3); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('things without legs, ropes without a height and lines without a length are told off', async () => {
  const s = await play(`const t = (f: any) => { try { f(); return '' } catch (e: any) { return e.message } }, h = g.box({ pos: [0, 0], size: 1, control: false })
    g.state.r = [t(() => g.rope({ at: [5, 5] })), t(() => g.rope({ at: [5, 9, 0], h: -3 })), t(() => g.rail([[0, 0, 0], [0, 0, 0]])), t(() => g.updraft({ at: [0, 0], r: -1 })), t(() => g.camera.follow(h, { mode: 'rail', path: [[0, 0], [0, 0]] }))]; g.box({ pos: [0, 5], skills: true })`, cfg)
  const r = await s.eval((g) => g.state.r); for (const [i, like] of [/how high/, /h is -3/, /0\.00 metres/, /r is -1/, /no length/].entries()) assert.match(r[i], like, `mistake ${i}: ${r[i]}`)
  assert.match(JSON.stringify(await s.errors(true)), /has no legs[\s\S]*control: true/); await s.close()
})
test('hands and feet are where the hero holds on: walls, edges, rails and lines, on long and on short limbs', async () => {
  for (const who of ['toy_knight', 'ranger_f', 'toon_tiger']) {
    const s = await play(yard(`g.character('${who}', o)`) + `; g.rail([[30, 7, 0], [46, 5, 0]], { hang: true })`, { ...cfg, config: cfg.config.replace("'ranger_f'", "'ranger_f', 'toon_tiger'") })
    const hold = (x, y, move, doing) => s.eval(async (g, [x, y, move, doing]) => {
      const h = g.state.hero, V = h.pos.constructor; g.player.input.set({ move: [0, 0], hold: [] }); h.skills.stop(); h.skills.again = 0; h.vel.set(0, 0, 0); h.pos.set(x, y, 0); h._snap(); g.player.input.set({ move })
      for (let i = 0; i < 90 && h.doing !== doing; i++) await __geco.tick(1); if (doing === 'hang') g.player.input.set({ move: [0, 0] }); for (let i = 0; i < 18; i++) { await __geco.tick(1); if (i === 0) g.camera.cut(); __geco.draw(1 / 60) } const p = (n) => h.part(n).toArray(); return { doing: h.doing, H: h.height, top: h.pos.y + h.height * (h._strap ?? h._reach), hands: [p('left'), p('right')], feet: [p('footL'), p('footR')], pos: h.pos.toArray() }
    }, [x, y, move, doing])
    const wall = await hold(11.4, 6, [1, 0], 'wall'); assert.equal(wall.doing, 'wall'); for (const [x] of wall.hands) assert.ok(Math.abs(x - 12.5) < 0.24, `${who}: hands on the wall, ${x}`)
    const edge = await hold(6.5, who === 'toy_knight' ? 1.8 : 1.2, [1, 0], 'hang'); assert.equal(edge.doing, 'hang'); for (const [x, y] of edge.hands) assert.ok(Math.abs(y - 3) < 0.22 && Math.abs(x - 7) < 0.4, `${who}: hands on the edge, ${x} ${y}`)
    const rail = await hold(-29, 2.4, [-1, 0], 'rail'); assert.equal(rail.doing, 'rail'); const f = rail.feet; assert.ok(Math.abs(f[0][0] - f[1][0]) > rail.H * 0.07, `${who}: one foot before the other`); for (const [, y] of f) assert.ok(y - rail.pos[1] < rail.H * 0.13, `${who}: feet on the rail, ${y - rail.pos[1]}`)
    const line = await hold(31, 7 - rail.H, [1, 0], 'zip'); assert.equal(line.doing, 'zip'); const low = line.top - Math.max(...line.hands.map((p) => p[1])); assert.ok(low < line.H * (who === 'toy_knight' ? 0.6 : 0.16), `${who}: hangs by its hands, ${low}`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('a throw reaches its height without a button, a pressed jump that is let go does not', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); const h = g.model((m) => { m.paint('#c84'); m.capsule(0.3, 1.2).at(0, 0.6) }).put({ pos: [0, 0], control: true, jump: 2, tag: 'h' }), k = g.character('knight_m', { pos: [3, 0], tag: 'k' })`, { config: `controls: ['jump']` }); await s.run(0.3)
  const top = (tag, go) => s.eval(async (g, [tag, go]) => { const e = g.find(tag); let y = 0; if (go) e.jumpUp(go, 'spring'); else g.player.input.set({ press: ['jump'] }); for (let i = 0; i < 90; i++) { await __geco.tick(1); y = Math.max(y, e.pos.y) } return y }, [tag, go])
  for (const t of ['h', 'k']) { const y = await top(t, 5); assert.ok(y > 4.5 && y < 5.6, `${t} thrown 5 m up reached ${y}`) } assert.ok(await top('h') < 1.5, 'a tap on jump is a small hop'); await s.close()
})
test('a stunned glider falls, and nothing goes round in circles', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); g.model((m) => { m.paint('#c84'); m.capsule(0.3, 1.2).at(0, 0.6) }).put({ pos: [0, 12, 0], control: true, skills: ['glide'], tag: 'h' })`, { config: `controls: ['jump']` })
  await s.run(0.4); await s.eval(async (g) => { g.player.input.set({ press: ['jump'], hold: ['jump'] }); await __geco.run(0.8) }); assert.equal(await s.eval((g) => g.find('h').doing), 'glide'); await s.eval(async (g) => { g.find('h').rooted = 1; await __geco.run(0.5) }); assert.notEqual(await s.eval((g) => g.find('h').doing), 'glide'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('things that keep turning are not taken for degrees, degrees are', async () => {
  const s = await play(`const a = g.box({ pos: [0, 1, 0] }); g.update(() => a.setRot(g.clock.tick * 0.2))`); await s.run(6); assert.deepEqual(await s.errors(true), []); await s.eval((g) => g.box({ pos: [2, 1, 0], rot: 90 })); await s.eval((g) => { g.light({ pos: [0, 3, 0], cone: 52 }); g.light({ pos: [0, 3, 0], cone: 0.8 }) }); assert.match((await s.errors(true)).join(' '), /looks like degrees/); assert.match((await s.errors(true)).join('\n'), /g\.light: "cone" is 52, which looks like degrees\.[\s\S]*deg\(52\) from 'geco', or 0\.91/); await s.close()
})
