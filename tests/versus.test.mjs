// Matches: one card at a time, short breaks, a replay that the rules never notice, computer players who leave newcomers alone, blows by power.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const MATCH = (more = '', bot = `g.bot(p, 'brawler', { skill: 0.5, middle: [0, 0] })`) => `
  g.cylinder({ pos: [0, -1, 0], r: 7, h: 2, mat: '#e9c9a4' })
  const m = g.state.m = g.match({ to: 3, seconds: 30, countdown: 1, ${more} round(n, m) { m.place([[-4, -4], [4, 4], [4, -4], [-4, 4]], (p, at) => { const c = g.creature(['panda', 'pig', 'frog', 'cat'][p.index], { pos: at, scale: 1.6, mass: 60, control: p, camera: false, hp: 100 }); if (p.bot) ${bot}; return c }); g.camera.follow(g.players.map((p) => p.entity), 'group') } })
  g.update(() => { if (m.running) for (const p of g.players) if (p.entity?.alive && p.input.pressed('attack') && !(p.data.rest > g.time)) { p.data.rest = g.time + 0.6; g.shove(p.entity, { power: 0.7 }) } })
  g.state.log = []; g.on('round', (n) => g.state.log.push('round ' + n + ' ' + g.time.toFixed(3))); g.on('roundover', (by, n) => g.state.log.push('over ' + n + ' ' + by?.name + ' ' + g.time.toFixed(3)))`
const CONFIG = `controls: ['attack', 'jump'], players: { min: 4, max: 4, bots: true },`
const STILL = `p.think = () => {}`
/** Puts everybody but the first over the edge, the last one by a blow. */
const finish = (g) => { const l = g.players.map((p) => p.entity); l[2].die(); l[3].die(); l[0].pos.set(4.6, 0, 0); l[1].pos.set(6.1, 0, 0); l[1].data.$guest = 0; g.after(0.3, () => g.blow(l[1], { from: l[0], power: 1 })) }

test('the rules never notice a replay, nor whether anything is drawn', async () => {
  const end = async (drawn) => { const s = await play(MATCH(), { config: CONFIG, tool: { seed: 5 } }); if (drawn) await s.run(45); else await s.eval(async () => { await window.__geco.tick(45 * 60) }); const out = await s.eval((g) => [g.state.log, g.players.map((p) => [p.entity?.pos.x, p.entity?.pos.z, p.entity?._ob.visible]), g.rng.next()]); assert.deepEqual(await s.errors(), []); await s.close?.(); return out }
  const [a, b] = await Promise.all([end(true), end(false)]); assert.ok(a[0].length > 3, a[0].join()); assert.deepEqual(a[0], b[0]); assert.deepEqual(a[1].map((x) => x.slice(0, 2)), b[1].map((x) => x.slice(0, 2))); assert.equal(a[2], b[2])
})

test('blow, replay, score, next round: one thing at a time, within seven seconds, and any button hurries it', async () => {
  const s = await play(MATCH('', STILL), { config: CONFIG }); const watch = async (hurry) => {
    await s.eval((g) => g.until(() => g.state.m.running)).catch(() => {}); return s.eval(async (g, [hurry, src]) => {
      const G = window.__geco; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); eval(`(${src})`)(g); for (let i = 0; i < 400 && g.state.m.running; i++) await G.run(1 / 30, false); const from = g.time, seen = new Set(); let most = 0
      for (let i = 0; i < 1200 && !g.state.m.running; i++) { if (hurry && i % 12 === 0) g.players[0].input.set({ press: ['jump'] }); await G.run(1 / 30, false); const on = ['.mt-card:not(.out)', '.ui-board:not(.out)', '.g-rp', '.ui-banner:not(.out)'].filter((q) => document.querySelector(q)); on.forEach((x) => seen.add(x)); most = Math.max(most, on.length) }
      return { seconds: g.time - from, most, seen: [...seen] }
    }, [hurry, String(finish)])
  }
  const a = await watch(false), b = await watch(true); assert.equal(a.most, 1, a.seen.join()); assert.equal(b.most, 1); assert.deepEqual(a.seen.sort(), ['.g-rp', '.mt-card:not(.out)', '.ui-board:not(.out)']); assert.ok(a.seconds < 7.2, `${a.seconds} s`); assert.ok(b.seconds < a.seconds * 0.6, `${b.seconds} s hurried`); assert.deepEqual(await s.errors(), [])
})

test('a replay shows those who are gone, gives everybody back and can be left out', async () => {
  const s = await play(`g.replay.keep(3); const a = g.creature('pig', { pos: [0, 0], tag: 'a' }), b = g.character('knight_m', { pos: [2, 0], tag: 'b' }); g.floor?.(); g.box({ pos: [0, -0.5, 0], size: [20, 1, 20] })
    g.update(() => { a.pos.x = Math.sin(g.time * 3) * 2 }); g.after(1.5, () => b.remove()); g.after(2, async () => { g.state.at = g.time; g.state.seen = await g.replay({ of: a, seconds: 1.5, slow: 0.5 }); g.state.took = g.time - g.state.at })`, { config: `controls: ['jump'],` })
  await s.run(2.5); const mid = await s.eval((g) => ({ on: g.replay.playing, mark: !!document.querySelector('.g-rp') })); assert.deepEqual(mid, { on: true, mark: true }); await s.run(4)
  const end = await s.eval((g) => ({ seen: g.state.seen, took: g.state.took, on: g.replay.playing, same: Math.abs(g.find('a')._ob.position.x - g.find('a').pos.x) < 0.2, left: !!document.querySelector('.g-rp') })); assert.equal(end.seen, true); assert.ok(end.took > 1.5 && end.took < 3.2, `${end.took}`); assert.deepEqual([end.on, end.same, end.left], [false, true, false]); assert.deepEqual(await s.errors(), [])
  const off = await play(MATCH(`replay: false,`, STILL), { config: CONFIG }); assert.equal(await off.eval(async (g, src) => { const G = window.__geco; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); eval(`(${src})`)(g); let any = false; for (let i = 0; i < 600; i++) { await G.tick(1); any ||= g.replay.playing } return any }, String(finish)), false)
})

test('nobody lays hands on a newcomer at first, then one at a time, and steps end at the edge', async () => {
  const s = await play(MATCH(), { config: CONFIG, tool: { seed: 3 } }); const r = await s.eval(async (g) => {
    const G = window.__geco, me = () => g.players[0].entity; for (let i = 0; i < 600 && !g.state.m.running; i++) await G.tick(1); let first = Infinity, hits = []; g.on('blow', (e, by) => { if (e === me()) { first = Math.min(first, g.state.m.time); hits.push([g.time, by?.player?.index]) } })
    for (let i = 0; i < 60 * 12 && g.state.m.running; i++) { g.players[0].input.set({ dir: { x: 1, z: 0 } }); await G.tick(1) } return { first, hits, y: me()?.pos.y, x: me()?.pos.x }
  }); assert.ok(r.first > 3, `struck after ${r.first} s`); for (let i = 1; i < r.hits.length; i++) if (r.hits[i][1] !== r.hits[i - 1][1]) assert.ok(r.hits[i][0] - r.hits[i - 1][0] > 1, JSON.stringify(r.hits)); if (!r.hits.length) assert.ok(r.y > -0.5 && r.x < 7.6, JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})

test('a strong blow throws further, lasts longer and is louder than a weak one', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [80, 1, 80] }); g.state.a = g.creature('pig', { pos: [0, 0] }); g.state.b = g.creature('pig', { pos: [0, 20] }); g.state.me = g.creature('frog', { pos: [-1, 0] })`, { config: `controls: ['jump'],` }); await s.run(0.5)
  const r = await s.eval(async (g) => { const { a, b, me } = g.state, n = g.audio.log.length; g.blow(a, { from: me, power: 0.1 }); const m = g.audio.log.length; g.blow(b, { power: 1, dir: { x: 1, z: 0 } }); const sum = (l) => l.reduce((t, x) => t + (x.volume || 0), 0), log = g.audio.log; await window.__geco.tick(60); return { weak: a.pos.x, strong: b.pos.x, layers: [m - n, log.slice(m).filter((x) => /hit|land/.test(x.name)).length] } })
  assert.ok(r.weak > 0.1 && r.strong > r.weak * 2, JSON.stringify(r)); assert.ok(r.layers[1] >= 3 && r.layers[0] < r.layers[1], JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})
