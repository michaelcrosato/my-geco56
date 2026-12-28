// Matches: one card at a time, short breaks, a replay that the rules never notice, computer players who leave newcomers alone, blows by power.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const MATCH = (more = '', bot = `g.bot(p, 'brawler', { skill: 0.5, middle: [0, 0] })`) => `
  g.cylinder({ pos: [0, -1, 0], r: 7, h: 2, mat: '#e9c9a4' })
  const m = g.state.m = g.match({ to: 3, seconds: 30, countdown: 1, ${more} round(n, m) { m.place([[-4, -4], [4, 4], [4, -4], [-4, 4]], (p, at) => { const c = g.creature(['panda', 'pig', 'frog', 'cat'][p.index], { pos: at, scale: 1.6, mass: 60, control: p, camera: false, hp: 100 }); if (p.bot) ${bot}; return c }); g.camera.follow(g.players.map((p) => p.entity), 'group') } })
  g.update(() => { if (m.running) for (const p of g.players) if (p.entity?.alive && p.input.pressed('attack') && !(p.data.rest > g.time)) { p.data.rest = g.time + 0.6; g.shove(p.entity, { power: 0.7 }) } })
  g.state.log = []; g.on('round', (n) => g.state.log.push('round ' + n + ' ' + g.time.toFixed(3))); g.on('roundover', (by, n) => g.state.log.push('over ' + n + ' ' + by?.name + ' ' + g.time.toFixed(3)))`
const CONFIG = `controls: ['attack', 'jump'], players: { max: 4, bots: true }`
const STILL = `p.think = () => {}`
/** Puts everybody but the first over the edge, the last one by a blow. */
const finish = (g) => { const l = g.players.map((p) => p.entity); l[2].die(); l[3].die(); l[0].pos.set(4.6, 0, 0); l[1].pos.set(6.1, 0, 0); l[1].data.$guest = 0; g.after(0.3, () => g.blow(l[1], { from: l[0], power: 1 })) }

test('the rules never notice a replay, nor whether anything is drawn', async () => {
  const end = async (drawn) => { const s = await play(MATCH(), { config: CONFIG, tool: { seed: 5 } }); if (drawn) await s.run(45); else await s.eval(async () => { await window.__geco.tick(45 * 60) }); const out = await s.eval((g) => [g.state.log, g.players.map((p) => [p.entity?.pos.x, p.entity?.pos.z, p.entity?._ob.visible]), g.rng.next()]); assert.deepEqual(await s.errors(), []); await s.close?.(); return out }
  const [a, b] = await Promise.all([end(true), end(false)]); assert.ok(a[0].length > 2, a[0].join()); assert.deepEqual(a[0], b[0]); assert.deepEqual(a[1].map((x) => x.slice(0, 2)), b[1].map((x) => x.slice(0, 2))); assert.equal(a[2], b[2])
})

test('whoever waited for a replay goes on within the step it ends in, however the steps come', async () => {
  const at = async (apart) => {
    const s = await play(`g.replay.keep(); g.plane({ size: 20 }); const b = g.ball({ pos: [0, 3, 0], body: 'dynamic' }), deep = async (n: number): Promise<void> => { if (n) await deep(n - 1); else await g.replay({ of: b, seconds: 0.6 }) }; g.after(1.5, async () => { await deep(4); g.state.at = g.time })`)
    await s.eval(async (g, apart) => { if (!apart) await window.__geco.tick(420); else for (let i = 0; i < 420; i++) { await window.__geco.tick(1); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }) } }, apart); const t = await s.eval((g) => g.state.at); await s.close(); return t
  }
  const t = await at(false); assert.ok(t > 1.5, String(t)); assert.equal(await at(true), t)
})

test('blow, replay, score, next round: one thing at a time, within seven seconds, and any button hurries it', async () => {
  const s = await play(MATCH('', STILL), { config: CONFIG }); const watch = async (hurry) => {
    return s.eval(async (g, [hurry, src]) => {
      const G = window.__geco; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); eval(`(${src})`)(g); for (let i = 0; i < 400 && g.state.m.running; i++) await G.run(1 / 30, false); const from = g.time, seen = new Set(); let most = 0
      for (let i = 0; i < 1200 && !g.state.m.running; i++) { if (hurry && i % 12 === 0) g.players[0].input.set({ press: ['jump'] }); await G.run(1 / 30, false); const on = ['.ui-mt-card:not(.ui-out)', '.ui-board:not(.ui-out)', '.geco-rp', '.ui-banner:not(.ui-out)'].filter((q) => document.querySelector(q)); on.forEach((x) => seen.add(x)); most = Math.max(most, on.length) }
      return { seconds: g.time - from, most, seen: [...seen] }
    }, [hurry, String(finish)])
  }
  const a = await watch(false), b = await watch(true); assert.equal(a.most, 1, a.seen.join()); assert.equal(b.most, 1); assert.deepEqual(a.seen.sort(), ['.geco-rp', '.ui-board:not(.ui-out)', '.ui-mt-card:not(.ui-out)']); assert.ok(a.seconds < 7.2, `${a.seconds} s`); assert.ok(b.seconds < a.seconds * 0.6, `${b.seconds} s hurried`); assert.deepEqual(await s.errors(), [])
})

test('a floor that leans or sinks stays the arena; other ground beside it does not', async () => {
  const s = await play(`const floor = g.cylinder({ pos: [0, -1, 0], r: 7, h: 2, mat: '#e9c9a4', body: 'kinematic' }); g.box({ pos: [12, -2, 0], size: [8, 2, 8] })
    const m = g.state.m = g.match({ to: 3, seconds: 60, countdown: 1, arena: { at: [0, 0, 0], r: 7 }, round(n, m) { m.place([[-3, -3], [3, 3], [3, -3], [-3, 3]], (p, at) => { p.think = () => {}; return g.creature(['panda', 'pig', 'frog', 'cat'][p.index], { pos: at, control: p, camera: false, hp: 100 }) }) } })
    g.update((dt) => { if (m.running) floor.pos.y = Math.max(-1.9, floor.pos.y - 0.6 * dt) })`, { config: CONFIG })
  const r = await s.eval(async (g) => { const G = window.__geco, m = g.state.m; for (let i = 0; i < 600 && !m.running; i++) await G.tick(1); const e = g.players[1].entity; await G.tick(240); const sunk = { left: m.left.length, y: e.pos.y }; e.pos.set(11, -0.9, 0); await G.tick(90); return { sunk, then: m.left.length } })
  assert.equal(r.sunk.left, 4, JSON.stringify(r)); assert.ok(r.sunk.y < -0.8, JSON.stringify(r)); assert.equal(r.then, 3, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a replay shows those who are gone, gives everybody back and can be left out', async () => {
  const s = await play(`g.replay.keep(3); const a = g.creature('pig', { pos: [0, 0], tag: 'a' }), b = g.character('knight_m', { pos: [2, 0], tag: 'b' }); g.floor?.(); g.box({ pos: [0, -0.5, 0], size: [20, 1, 20] })
    g.update(() => { a.pos.x = Math.sin(g.time * 3) * 2 }); g.after(1.5, () => b.remove()); g.after(2, async () => { g.state.at = g.time; g.state.seen = await g.replay({ of: a, seconds: 1.5, slow: 0.5 }); g.state.took = g.time - g.state.at })`, { config: `controls: ['jump']` })
  await s.run(2.5); const mid = await s.eval((g) => ({ on: g.replay.playing, mark: !!document.querySelector('.geco-rp') })); assert.deepEqual(mid, { on: true, mark: true }); await s.run(4)
  const end = await s.eval((g) => ({ seen: g.state.seen, took: g.state.took, on: g.replay.playing, same: Math.abs(g.find('a')._ob.position.x - g.find('a').pos.x) < 0.2, left: !!document.querySelector('.geco-rp') })); assert.equal(end.seen, true); assert.ok(end.took > 1.5 && end.took < 3.2, `${end.took}`); assert.deepEqual([end.on, end.same, end.left], [false, true, false]); assert.deepEqual(await s.errors(), [])
  const off = await play(MATCH(`replay: false,`, STILL), { config: CONFIG }); assert.equal(await off.eval(async (g, src) => { const G = window.__geco; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); eval(`(${src})`)(g); let any = false; for (let i = 0; i < 600; i++) { await G.tick(1); any ||= g.replay.playing } return any }, String(finish)), false)
})

test('one round that nobody has won is not won by whoever comes first in the list: another one is played', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); const S = g.state, m = S.m = g.match({ rounds: 1, still: false, seconds: 2, arena: false, countdown: 0, replay: false, done: (w: any) => { S.won = w?.index ?? 'nobody' }, round(_n, m) { m.place([[-4, 0], [4, 0], [0, 4], [0, -4]], (p, at) => g.creature('panda', { pos: at, control: p, camera: false })) } })`, { config: CONFIG }); await s.run(1)
  const r = await s.eval(async (g) => { const { m } = g.state; for (let i = 0; i < 80 && m.n < 2 && g.state.won === undefined; i++) await window.__geco.run(0.5); const again = [m.n, g.state.won ?? null]; m.point(g.players[2]); for (let i = 0; i < 80 && g.state.won === undefined; i++) await window.__geco.run(0.5); return [...again, g.state.won] }); assert.deepEqual(r, [2, null, 2]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('somebody alone who falls begins again', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); g.state.m = g.match({ countdown: 0, replay: false, round(_n, m) { m.place([[0, 0]], (p, at) => g.creature('panda', { pos: at, control: p, camera: false, hp: 10 })) } })`, { config: `controls: ['jump']` })
  await s.run(1); await s.eval((g) => { g.player.entity.die() }); assert.deepEqual(await s.eval(async (g) => { for (let i = 0; i < 24 && g.state.m.n < 2; i++) await window.__geco.run(0.5); const p = g.player; return [g.state.m.n, p.entity.alive, g.state.m.wins(p)] }), [2, true, 0])
  // Whoever sits in a car when the next round begins is not left standing where it was.
  assert.deepEqual(await s.eval(async (g) => { const p = g.player, T = window.__geco; for (let i = 0; i < 40 && !g.state.m.running; i++) await T.run(0.1); g.vehicle('car', { pos: [5, 0] }).enter(p.entity); await T.run(0.1); const sat = !!p.entity.rider; g.state.m.end(); for (let i = 0; i < 24 && g.state.m.n < 3; i++) await T.run(0.5); return [sat, g.entities.filter((e) => e.player === p).length, p.entity.alive && !p.entity.rider] }), [true, 1, true]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('in teams the points of all count: for the lead when time is up, and for the round', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); const S = g.state; S.by = []; g.on('roundover', (p: any) => S.by.push(p?.index ?? null)); S.m = g.match({ to: 9, still: false, points: 4, seconds: 2, arena: false, countdown: 0, replay: false, team: (p) => p.index % 2 ? 'Blue' : 'Red', round(_n, m) { m.place([[-4, 0], [4, 0], [0, 4], [0, -4]], (p, at) => g.creature('panda', { pos: at, control: p, camera: false })) } })`, { config: CONFIG })
  assert.deepEqual(await s.eval(async (g) => { const { m, by } = g.state, T = window.__geco, on = async (n) => { for (let i = 0; i < 300 && !(m.n === n && m.running); i++) await T.run(0.1) }, [a, b, c] = g.players; await on(1); for (const p of [a, c, b]) m.point(p); await on(2); for (const p of [a, c, a, c]) m.point(p); await T.run(0.2); return [...by] }), [0, 2]); assert.deepEqual(await s.errors(), []); await s.close()
})

test('nobody lays hands on a newcomer at first, then one at a time, and steps end at the edge', async () => {
  const s = await play(MATCH(), { config: CONFIG, tool: { seed: 3 } }); const r = await s.eval(async (g) => {
    const G = window.__geco, me = () => g.players[0].entity; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); let first = Infinity, hits = []; g.on('blow', (e, by) => { if (e === me()) { first = Math.min(first, g.state.m.time); hits.push([g.time, by?.player?.index]) } })
    for (let i = 0; i < 60 * 5.5 && g.state.m.running; i++) { g.players[0].input.set({ dir: { x: 1, z: 0 } }); await G.tick(1) } return { first, hits, y: me()?.pos.y, x: me()?.pos.x }
  }); assert.ok(r.first > 3 || !r.hits.length, `struck after ${r.first} s`); for (let i = 1; i < r.hits.length; i++) if (r.hits[i][1] !== r.hits[i - 1][1]) assert.ok(r.hits[i][0] - r.hits[i - 1][0] > 1, JSON.stringify(r.hits)); if (!r.hits.length) assert.ok(r.y > -0.5 && r.x < 7.6, JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})

test('a strong blow throws further, lasts longer and is louder than a weak one', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [80, 1, 80] }); g.state.a = g.creature('pig', { pos: [0, 0] }); g.state.b = g.creature('pig', { pos: [0, 20] }); g.state.me = g.creature('frog', { pos: [-1, 0] })`, { config: `controls: ['jump']` }); await s.run(0.5)
  const r = await s.eval(async (g) => { const { a, b, me } = g.state, n = g.audio.log.length; g.blow(a, { from: me, power: 0.1 }); const m = g.audio.log.length; g.blow(b, { power: 1, dir: { x: 1, z: 0 } }); const sum = (l) => l.reduce((t, x) => t + (x.volume || 0), 0), log = g.audio.log; await window.__geco.tick(60); return { weak: a.pos.x, strong: b.pos.x, layers: [m - n, log.slice(m).filter((x) => /hit|land/.test(x.name)).length] } })
  assert.ok(r.weak > 0.1 && r.strong > r.weak * 2, JSON.stringify(r)); assert.ok(r.layers[1] >= 3 && r.layers[0] < r.layers[1], JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})

const YARD = (from) => `g.box({ pos: [0, -0.5, 0], size: [12, 1, 12] }); for (const [x, z, w, d] of [[0, 6, 12, 0.5], [0, -6, 12, 0.5], [6, 0, 0.5, 12], [-6, 0, 0.5, 12]]) g.box({ pos: [x, 2, z], size: [w, 4, d], tag: 'wall' }); g.replay.keep(3)
    const a = g.character('knight_m', { pos: [${from}], tag: 'a', control: true }), b = g.character('orc', { pos: [${from[0] > 0 ? from[0] - 1 : from[0] + 1}, ${from[1]}], tag: 'b' }); g.state.a = a; g.state.b = b`
test('the camera of a replay stays on this side of every wall and sees whom it is about', async () => {
  for (const at of [[5.2, 5.2], [-5.2, 0], [0, 0]]) {
    const s = await play(YARD(at), { config: `controls: ['jump']` }); await s.run(1.2)
    const r = await s.eval(async (g) => { const { a, b } = g.state; g.replay({ of: [b, a], seconds: 1, slow: 0.4 }); let out = 0, blind = 0, n = 0; for (let i = 0; i < 90; i++) { await window.__geco.run(1 / 30, false); if (!g.replay.playing) break; const c = g.camera.three.position; n++; if (Math.abs(c.x) > 5.8 || Math.abs(c.z) > 5.8 || c.y < 0.1) out++; if (!g.physics.clear(c, [b.pos.x, b.pos.y + 1, b.pos.z], [a, b])) blind++ } return { n, out, blind } })
    assert.ok(r.n > 20, JSON.stringify(r)); assert.deepEqual([r.out, r.blind], [0, 0], `${at}: ${JSON.stringify(r)}`); assert.deepEqual(await s.errors(), [])
  }
})

test('two people: both must want to go on; and a new round in the middle of a replay leaves nothing of the old one', async () => {
  const s = await play(MATCH('', STILL), { config: `controls: ['attack', 'jump'], players: { max: 4, bots: true }` }); const go = () => s.eval(async (g, src) => { const G = window.__geco; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); g.players[2].bot = false; eval(`(${src})`)(g); for (let i = 0; i < 200 && !g.replay.playing; i++) await G.run(1 / 30, false); await G.run(0.9, false); return g.replay.playing }, String(finish)); assert.equal(await go(), true)
  const on = await s.eval(async (g) => { const G = window.__geco, out = []; g.players[0].input.set({ press: ['jump'] }); await G.run(0.1); out.push(g.replay.playing, document.querySelector('.geco-rp u').textContent); g.players[2].input.set({ press: ['jump'] }); await G.run(0.1); out.push(g.replay.playing); return out }); assert.deepEqual(on, [true, 'Skip › 1/2', false])
  await s.run(3); assert.equal(await go(), true); const left = await s.eval(async (g) => { await g.go(g.sceneName, g.sceneParams); await window.__geco.run(1.2); return { on: g.replay.playing, whole: g.render.whole, el: !!document.querySelector('.geco-rp'), board: !!document.querySelector('.ui-board'), root: g.root.className, n: g.state.m.n } })
  assert.deepEqual({ ...left, root: /geco-replay|ui-boarded/.test(left.root) }, { on: false, whole: false, el: false, board: false, root: false, n: 1 }); assert.deepEqual(await s.errors(), [])
})

test('whoever is struck down is seen falling: the replay goes on after the blow', async () => {
  const s = await play(MATCH('', STILL), { config: CONFIG }); const r = await s.eval(async (g) => {
    const G = window.__geco; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); const l = g.players.map((p) => p.entity); l[2].die(); l[3].die(); await G.run(0.5, false); let args; const real = g.replay; g.replay = Object.assign((o) => { args = o; return real(o) }, { keep: real.keep, playing: false }); const at = g.time; l[1].hurt(999, { from: l[0] }); for (let i = 0; i < 200 && !args; i++) await G.tick(1); return { after: args.at - (args.cut ?? 0), seconds: args.seconds, who: args.of.map((e) => e.player.index), late: g.time - at } })
  assert.ok(r.after > 0.8 && r.seconds > r.after + 0.4, JSON.stringify(r)); assert.deepEqual(r.who, [1, 0]); assert.deepEqual(await s.errors(), [])
})

test('computer players come along from a lobby where nobody has anything to choose', async () => {
  const s = await play(`for (const p of g.players) p.entity = g.creature('pig', { pos: [p.index * 2, 0], control: p, camera: false })`, { config: `controls: ['jump'], players: { max: 4, bots: true }`, tool: { scene: 'title' } }); await s.run(0.5)
  await s.eval((g) => g.ui.shell.seats(undefined, undefined, [])); await s.run(0.3); await s.eval(() => [...document.querySelectorAll('.ui-lobby .ui-btn.ui-main')].at(-1).click()); await s.run(1.5); assert.deepEqual(await s.eval((g) => [g.demo, g.players.map((p) => p.bot)]), [false, [false, true, true, true]]); assert.deepEqual(await s.errors(), [])
})

test('everybody begins with their eyes on the middle, unless the game turned them', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [20, 1, 20] }); g.match({ round: (n, m) => m.place([[-5, 0], [5, 0], [0, 5], [0, -5]], (p, at) => g.creature('pig', { pos: at, control: p, camera: p.index ? false : 'third', ...(p.index === 2 ? { rot: 1 } : {}) })) })`, { config: CONFIG }); await s.run(0.6)
  const r = await s.eval((g) => [...g.players.map((p) => p.entity.yaw), g.camera.yaw]); assert.ok(Math.abs(r[0] - Math.PI / 2) < 0.02 && r[1] < -1.2 && Math.abs(r[2] - 1) < 0.01 && Math.abs(r[4] - r[0]) < 0.05, JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})

test('in a match everybody can hurt everybody but their own team, health stands at the top, and the winner stays where they are', async () => {
  const FIGHT = (more = '') => `g.cylinder({ pos: [0, -1, 0], r: 7, h: 2, mat: '#e9c9a4' }); g.state.m = g.match({ ${more} countdown: 0, replay: false, round(n, m) { m.place([[-3, 0], [3, 0], [0, 3], [0, -3]], (p, at) => g.character('knight_m', { pos: at, control: p, camera: false, hp: 40, hold: { right: 'sword_1' }, fight: true })) } })`
  const hit = (s) => s.eval(async (g) => { await window.__geco.run(0.3); const l = g.players.map((p) => p.entity); return [l[1].hurt(10, { from: l[0] }) || 0, l[2].hurt(10, { from: l[0] }) || 0].map((x) => x > 0) })
  const a = await play(FIGHT(), { config: CONFIG }), b = await play(FIGHT(`team: (p) => p.index % 2 ? 'Blue' : 'Red',`), { config: CONFIG }); assert.deepEqual(await hit(a), [true, true]); assert.deepEqual(await hit(b), [true, false]); await a.run(0.5); assert.equal(await a.eval(() => document.querySelectorAll('.ui-mt-hp').length), 4)
  const r = await a.eval(async (g) => { const l = g.players.map((p) => p.entity), G = window.__geco; for (const e of l.slice(1)) e.die(); await G.run(0.3); const x = l[0].pos.x; for (let i = 0; i < 20; i++) { g.players[0].input.set({ dir: { x: -1, z: 0 } }); await G.run(0.05) } return Math.abs(l[0].pos.x - x) }); assert.ok(r < 0.4, `walked ${r} m`); assert.deepEqual([...await a.errors(), ...await b.errors()], [])
})
test('a replay reaches back to the moment it is asked for, and shows who is played from outside', async () => {
  const s = await play(`g.replay.keep(6); g.plane({ size: 40 }); const b = g.box({ pos: [0, 1, 6] }), h = g.h = g.character('soldier_m', { control: true, camera: 'first' }); h.arm('rifle'); g.update(() => { b.pos.x = g.time }); g.at = []; g.show = (o) => { g.at.length = 0; void g.replay({ of: [b, h], ...o }) }; g.plugins.push({ name: 'look', order: 990, draw() { if (g.replay.playing) g.at.push([b._ob.position.x, h.model.visible, h._fp.root.visible]) } }); (g as any).byOrder = undefined`, { config: `controls: ['fire', 'jump']` })
  await s.run(10); const show = async (o) => { const t = await s.eval((g, o) => { g.show(o); return g.time }, o); for (let i = 0; i < 90 && await s.eval((g) => g.replay.playing); i++) { await s.run(0.1) } const l = await s.eval((g) => g.at); return [t - Math.min(...l.map((x) => x[0])), t - Math.max(...l.map((x) => x[0])), l] }
  const [a, b, l] = await show({ at: 4, seconds: 2 }); assert.ok(a > 4.5 && a < 5.5 && b < 3.9, `from ${a} to ${b} s ago`); assert.ok(l.every((x) => x[1] && !x[2]), 'the body, not the hands'); await s.run(0.2); assert.deepEqual(await s.eval((g) => [g.h.model.visible, g.h._fp.root.visible]), [false, true])
  await s.run(7); const [c, d] = await show({ at: 1, seconds: 2.5 }); assert.ok(c > 2.3 && c < 2.7 && d < 0.2, `from ${c} to ${d} s ago`); assert.deepEqual(await s.errors(true), []); await s.run(7); await show({ at: 9, seconds: 2 }); assert.match((await s.errors(true)).join(), /no longer written down[\s\S]*keep\(11\)/); await s.close()
})

test('the shaders of clouds are there before anybody is out, and the second round wears the same', async () => {
  const s = await play(MATCH('replay: false,', STILL), { config: CONFIG, tool: { seed: 5 } }); await s.run(3)
  const r = await s.eval(async (g) => {
    const m = g.state.m, coats = () => g.render.gpu.names().filter((n) => n === 'vehicle').length, out = [], over = async () => { const l = g.players.map((p) => p.entity); l[2].die(); l[3].die(); await __geco.run(1.6); __geco.draw(); out.push([m.spirits.size, `${coats()}`]); l[1].die() }
    const made = `${coats()}`; await over(); const n = m.n; for (let i = 0; i < 40 && (m.n === n || !m.running); i++) await __geco.run(0.5); out.push([m.spirits.size]); await over(); out.push(made); return out
  })
  assert.equal(r[0][0], 2); assert.equal(r[1][0], 0); assert.equal(r[2][0], 2); assert.notEqual(r[3], '0'); assert.equal(r[0][1], r[3]); assert.equal(r[2][1], r[3]); await s.close()
})
test('another arena is looked at before its first round, the same one is not', async () => {
  const s = await play(`g.cylinder({ pos: [0, -1, 0], r: 7, h: 2, mat: '#e9c9a4' }); g.cylinder({ pos: [60, -1, 0], r: 5, h: 2, mat: '#a4c9e9' }); const shots = g.state.shots = [], m = g.state.m = g.match({ to: 9, countdown: 0.5, replay: false, gentle: false, round(n, m) { const x = n > 2 ? 60 : 0; m.place([[x - 3, 0], [x + 3, 0]], (p, at) => g.box({ pos: [at.x ?? at[0], 0.5, at.z ?? at[1]], size: 1, body: 'dynamic', hp: 10 })); g.camera.follow(g.players.map((p) => p.entity), 'group') } })
    const shot = g.camera.shot.bind(g.camera); g.camera.shot = (...a) => { shots.push(m.n); return shot(...a) }`, { config: `players: { max: 2, bots: true }` })
  await s.eval(async (g) => { const m = g.state.m; for (let r = 1; r < 4; r++) { for (let i = 0; i < 40 && !(m.running && m.n === r); i++) await window.__geco.run(0.25, false); g.players[1].entity.die(); await window.__geco.run(0.5, false) } })
  assert.deepEqual(await s.eval((g) => [...new Set(g.state.shots)]), [1, 3]); await s.close()
})
test('a gentle computer player does not let go of a blow it winds up, and holds back actions of the game as well', async () => {
  const s = await play(`g.cylinder({ pos: [0, -1, 0], r: 14, h: 2 }); const m = g.state.m = g.match({ to: 3, countdown: 0, replay: false, strikes: ['slap'], round(n, m) { m.place([[-9, 0], [1, 0]], (p, at) => { const e = g.box({ pos: [at.x ?? at[0], 0.5, 0], size: 1, body: 'kinematic', hp: 10 }); if (p.bot) g.autopilot(p).skill = 0.3; if (p.bot) p.think = (q) => q.input.set({ hold: g.state.wind ? ['shove'] : [], press: ['slap'] }); return e }); g.camera.follow(g.players.map((p) => p.entity), 'group') } })
    g.state.log = []; g.update(() => { const i = g.players[1].input; g.state.log.push([i.down('shove'), i.pressed('slap')]) })`, { config: `controls: ['shove', 'slap'], players: { max: 2, bots: true }` })
  const step = (fn, sec) => s.eval(async (g, [fn, sec]) => { eval(`(${fn})`)(g); g.state.log.length = 0; await window.__geco.run(sec); return { held: g.state.log.filter((x) => x[0]).length / g.state.log.length, slaps: g.state.log.filter((x) => x[1]).length } }, [String(fn), sec])
  const far = await step((g) => { g.state.wind = true }, 0.4); assert.ok(far.held > 0.8 && far.slaps > 0, `nobody near: ${JSON.stringify(far)}`)
  const near = await step((g) => { g.players[0].entity.pos.x = -1.5 }, 0.6); assert.equal(near.held, 1, 'the blow stays wound up'); assert.ok(near.slaps < 3, `${near.slaps} slaps at somebody new`)
  await step((g) => { g.state.wind = false }, 0.1); const anew = await step((g) => { g.state.wind = true }, 0.4); assert.equal(anew.held, 0, 'a new one does not begin'); await s.close()
})

test('where points count they stand beside the names with the time, a team counts together, and arena: true puts whoever falls back', async () => {
  const s = await play(`
    const m = g.state.m = g.match({ to: 2, points: 6, seconds: 9, countdown: 0, still: false, arena: true, team: (p) => p.index % 2 ? 'Blue' : 'Red', round(n, m) { m.place([[-3, 0], [3, 0]], (p, at) => g.creature('pig', { pos: at, control: p, camera: false })) } })
    g.floor({ r: 6 }); for (const p of g.players) p.think = () => {}; g.state.log = []; g.on('fell', (p, by) => { g.state.log.push(['fell', p.index]); m.point(p, -1) }); g.on('roundover', (p, n) => g.state.log.push(['over', n, p?.index ?? null, +m.time.toFixed(1)]))`, { config: CONFIG })
  await s.run(0.5); const seen = () => s.eval((g) => ({ points: [...g.root.querySelectorAll('.ui-mt-pts')].map((e) => [e.textContent, e.classList.contains('ui-lead')]), clock: g.root.querySelector('.ui-timer')?.textContent ?? null }))
  assert.deepEqual(await seen(), { points: [['0', false], ['0', false]], clock: '0:09' })
  await s.eval((g) => { const m = g.state.m, [a, b, c] = g.players; m.point(a, 2); m.point(b); m.point(c); b.entity.pos.set(9, 0, 0) }); await s.run(1.5); assert.deepEqual(await seen(), { points: [['3', true], ['0', false]], clock: '0:08' })
  assert.deepEqual(await s.eval((g) => [g.state.log, g.players[1].entity.alive, g.players[1].entity.dist([0, 0]) < 4]), [[['fell', 1]], true, true], 'back where they began')
  await s.eval((g) => { g.state.m.point(g.players[2], 3) }); await s.run(0.2); assert.deepEqual((await s.eval((g) => g.state.log)).at(-1).slice(0, 3), ['over', 1, 2], 'two and four make six'); assert.equal((await seen()).clock, null)
  await s.page.waitForFunction(() => { const g = window.__geco.g; void window.__geco.tick(30); return g.state.m.n === 2 && g.state.m.running }); await s.eval((g) => { g.state.m.point(g.players[1]) }); await s.run(9.5); const last = (await s.eval((g) => g.state.log)).at(-1); assert.deepEqual(last.slice(0, 3), ['over', 2, 1], 'the lead decides when time is up'); assert.ok(Math.abs(last[3] - 9) < 0.2); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('computer players follow the rules of a game and keep their feet on the floor', async () => {
  const s = await play(`
    const st = g.state, m = g.match({ to: 9, seconds: 40, countdown: 0, still: false, arena: true, replay: false, round(n, m) { m.place([[-4, -4], [4, 4], [4, -4], [-4, 4]], (p, at) => g.creature('fox', { pos: at, physics: 'ball', mass: 60, control: p, camera: false })) } })
    g.floor({ r: 7, shape: 'disc' }); g.hazard('sweeper', { arms: 1, starts: 1 }); g.on('fell', () => st.falls++); Object.assign(st, { falls: 0, tags: 0, it: g.players[0] })
    // Tag: whoever is it wants to touch somebody, all others want to be elsewhere.
    for (const p of g.players) g.bot(p, 'brawler', { skill: 0.8, wants: (p) => { const others = g.players.filter((q) => q !== p).map((q) => q.entity!); return st.it === p ? { to: others, dash: true } : { from: st.it.entity!, dash: true } } }); let rest = 0
    g.update((dt) => { rest -= dt; if (!m.running) return; const it = st.it.entity as any; for (const p of g.players) (p.entity as any).pace = p === st.it ? 1.25 : 1; for (const p of g.players) if (p !== st.it) { const d = p.entity!.dist(it); if (rest <= 0 && d < 1.2) { st.it = p; st.tags++; rest = 1.2; break } } })`, { config: `controls: ['dash', 'jump'], players: { max: 4, bots: true }`, tool: { seed: 3 } })
  await s.run(38); const r = await s.eval((g) => ({ falls: g.state.falls, tags: g.state.tags })); assert.ok(r.tags >= 12, `touched ${r.tags} times`); assert.ok(r.falls <= 9, `${r.falls} falls: brawlers who shove each other have 13`); assert.deepEqual(await s.errors(true), []); await s.close()
  const straight = await play(`g.floor({ r: 8, shape: 'disc', spin: 0.4 }); const [a, b] = g.players, me = g.creature('pig', { pos: [-4.5, -4], control: a, physics: 'ball' }), it = g.creature('fox', { pos: [4.5, 4], control: b, physics: 'ball' }); g.bot(b, 'brawler', { skill: 0.6, wants: () => ({ to: me }) }); g.state.at = 0; g.update(() => { if (!g.state.at && it.dist(me) < 1.5) g.state.at = g.time })`, { config: `controls: ['dash', 'jump'], players: { min: 2, max: 2 }` })
  await straight.run(4); const at = await straight.eval((g) => g.state.at); assert.ok(at > 0 && at < 3, `there after ${at} s`); await straight.close()
  // In a match computer players keep off a newcomer at first; one that follows a rule of the game does not.
  const guest = await play(`g.floor({ r: 8, shape: 'disc' }); g.state.at = 0; g.match({ countdown: 0, seconds: 60, still: false, arena: true, round(n, m) { m.place([[-4, 0], [4, 0]], (p, at) => { if (p.bot) g.bot(p, 'brawler', { skill: 0.5, wants: () => ({ to: g.player.entity! }) }); return g.creature('pig', { pos: at, control: p, camera: false, physics: 'ball' }) }) } }); g.update(() => { if (!g.state.at && g.players[1].entity!.dist(g.player.entity!) < 1.5) g.state.at = g.time })`, { config: `controls: ['dash', 'jump'], players: { max: 2, bots: true }` })
  await guest.run(5); const met = await guest.eval((g) => [g.players[1].bot, g.state.at]); assert.ok(met[0] && met[1] > 0 && met[1] < 4, `the newcomer is met after ${met[1]} s`); await guest.close()
  const wrong = await play(`g.floor({ r: 7 }); g.creature('pig', { control: true }); g.bot(g.player, 'brawler', { wants: () => ({ too: [1, 2] }) as any })`, { config: CONFIG }); await wrong.run(1); assert.match((await wrong.errors()).join(), /unknown option "too"[\s\S]*Did you mean "to"/); await wrong.close()
})
test('a game that ends while a round is being announced takes the card of the round away', async () => {
  const s = await play(`g.plane({ size: 40 }); g.state.m = g.match({ to: 2, round: (n, m) => { m.place([[-3, 0, 0], [3, 0, 0]], (p, at) => g.creature('fox', { pos: at, control: p, camera: false })) } })`, { blind: true, config: `players: { min: 2, max: 2, bots: true }` })
  const card = () => s.eval(() => document.querySelectorAll('.ui-mt-card:not(.ui-out)').length); for (let i = 0; i < 60 && !await card(); i++) await s.run(0.1); assert.equal(await card(), 1); await s.eval((g) => g.win()); await s.run(0.3); assert.equal(await card(), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
