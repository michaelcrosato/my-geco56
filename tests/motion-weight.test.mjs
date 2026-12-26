// What looks like weight, in numbers and without a browser: landings meet the ground whenever a picture falls, first steps and stops do not hang
// on chance, a turn on the spot takes time, stairs are climbed, whoever is hurt limps, and nothing of anybody is in the ground when he rolls.
// To see what a number means: node tools/strip.mjs adventurer_f "<keys>".
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { bodyOf, film, yard } from '../tools/strip.mjs'

const HIPS = 0, CHEST = 1, THIGH_L = 7, THIGH_R = 8, BALL_L = 13, BALL_R = 14, deg = 180 / Math.PI, most = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), least = (l) => -most(l.map((x) => -x)), cm = (x) => `${(x * 100).toFixed(1)} cm`
const lawn = (who = 'adventurer_f', hero = '', code = '') => bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], skills: true, control: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint']`, tool: { quality: 'high' } })
/** Back to a place, at rest. */
async function rest(s, at = [0, 0, 0], yaw = 0, seconds = 0.5) { const h = s.g.state.hero, i = s.g.player.input; i.set({ hold: [], dir: { x: 0, z: 0 } }); h.pos.set(...at); h.vel.set(0, 0, 0); h.yaw = yaw; h._snap(); for (let k = 0; k < seconds * 60; k++) { i.set({ hold: [], dir: { x: 0, z: 0 } }); await s.api.tick(1); s.frame(1 / 60, 1) } }
/** How far his trunk leans ahead, in degrees. */
const lean = (f) => { const [a, b] = [f.joints[HIPS], f.joints[CHEST]]; return Math.atan2((b[0] - a[0]) * Math.sin(f.yaw) + (b[2] - a[2]) * Math.cos(f.yaw), b[1] - a[1]) * deg }

test('a landing meets the ground in the picture in which he is down, wherever between two steps it falls, and his hips come down no faster than he fell', async () => {
  const s = await lawn(), rows = [['wait 0.2, jump 0.35, until land, wait 0.2', 4], ['walk 0.6, jump 0.3, until land, walk 0.2', 5], ['run 0.6, jump 0.3, until land, run 0.2', 20], ['sprint 0.8, jump 0.3, until land, sprint 0.2', 5]], found = []
  for (const [keys, n] of rows) for (let q = 0; q < n; q++) {
    await rest(s, [0, 0, 0], 0, 0.3); const { frames: F } = await film(s, keys, { phase: q / n }), toe = Math.min(F[0].joints[BALL_L][1], F[0].joints[BALL_R][1]), top = F.reduce((a, f, k) => f.high > F[a].high ? k : a, 0), down = F.findIndex((f, k) => k > top && f.shows === 'ground'), v = (k, j) => (F[k - 1].joints[j][1] - F[k].joints[j][1]) * 60
    const sole = Math.min(F[down].joints[BALL_L][1], F[down].joints[BALL_R][1]) - toe, fell = (F[down - 3].high - F[down - 2].high) * 60, hips = most([-1, 0, 1, 2, 3, 4].map((k) => v(down + k, HIPS)))
    if (!(sole < 0.035) || !(hips < 1.3 * fell)) found.push(`${keys}, ${q}/${n} of a step: the lower sole ${cm(sole)} up, hips at ${hips.toFixed(1)} m/s after a fall at ${fell.toFixed(1)}`)
  }
  assert.deepEqual(found, []); await s.close()
})

test('first steps look alike wherever the last ones ended, and nobody who stops hangs in the air', async () => {
  const s = await lawn(), h = s.g.state.hero, b = h._rules.b, found = []
  for (const [pace, long, soon, sinks] of [['creep', [0.35, 0.65], 0.75, 0.03], ['walk', [0.8, 1.15], 0.36, 0.07], ['run', [1.2, 1.8], 0.36, 0.13]]) for (const q of [0.05, 0.3, 0.6, 0.85]) {
    await rest(s); b.phase = q; const { frames: F } = await film(s, `${pace} 1`), y = F[0].joints[HIPS][1]; let first
    for (let k = 1; k < F.length && !first; k++) for (const [n, j] of [['footL', BALL_L], ['footR', BALL_R]]) if (F[k].held[n] && !F[k - 1].held[n]) first = [F[k].joints[j][2], F[k].t - F[0].t]
    const low = y - least(F.slice(0, 30).map((f) => f.joints[HIPS][1])); if (!first || first[0] < long[0] || first[0] > long[1] || first[1] > soon || low > sinks) found.push(`${pace} from ${q} of a round: first step ${first?.[0].toFixed(2)} m after ${first?.[1].toFixed(2)} s, hips ${cm(low)} down`)
  }
  for (const [pace, back] of [['run', 8], ['sprint', 4]]) for (let k = 0; k < 6; k++) {
    await rest(s); const { frames: F } = await film(s, `${pace} ${0.9 + k * 0.06}, stop 0.8`), let0 = F.findIndex((f) => f.t - F[0].t > 0.9 + k * 0.06), stands = F.findIndex((f, i) => i > let0 && f.v < 0.05), floats = F.slice(stands).filter((f) => Math.min(f.joints[BALL_L][1], f.joints[BALL_R][1]) - F[0].at[1] > 0.06).length, mid = lean(F[Math.round((let0 + stands) / 2)])
    if (floats > 2 || mid > back) found.push(`${pace} ${k}: ${floats} pictures at rest with no foot down, trunk ${mid.toFixed(0)} degrees ahead in the middle of the stop`)
  }
  assert.deepEqual(found, []); await s.close()
})

test('whoever turns on the spot comes round to it, and whoever only stands lives', async () => {
  const s = await lawn(), across = (f) => { const [a, b] = [f.joints[THIGH_L], f.joints[THIGH_R]]; return Math.atan2(b[2] - a[2], a[0] - b[0]) * deg }
  await rest(s); const { frames: F } = await film(s, 'wait 0.1, turn 178, creep 0.05, stop 0.7'), way = [0]; for (let k = 1; k < F.length; k++) way.push(way[k - 1] + ((across(F[k]) - across(F[k - 1])) % 360 + 540) % 360 - 180); const all = Math.abs(way.at(-1)), at = (share) => F[way.findIndex((a) => Math.abs(a) > share * all)].t
  assert.ok(all > 165 && all < 195, `${all.toFixed(0)} degrees`); assert.ok(at(0.9) - at(0.1) > 0.18 && at(0.9) - at(0.1) < 0.35, `his hips take ${(at(0.9) - at(0.1)).toFixed(2)} s for it`)
  s.g.state.hero.habits.idle = false // what he finds to do when he is bored has its own tests
  await rest(s); const { frames: G } = await film(s, 'wait 16'), wide = (j, a) => { const l = G.map((f) => f.joints[j][a]); return most(l) - least(l) }; assert.ok(wide(HIPS, 0) > 0.025, `in 16 s his hips move ${cm(wide(HIPS, 0))} aside`); assert.ok(G.every((f) => f.held.footL && f.held.footR), 'he shifts his weight, and his feet stay'); await s.close()
})

test('stairs: two treads a step at a walk, slower than on the level and leaning into them; an edge as high as a knee is a short fall', async () => {
  const { s } = await yard('stairs', 'stop 0.1', { quality: 'high' }), Y = s.g.state.yard, face = Y.stations.find((x) => x.id === 'stairs').face ?? 0, y0 = s.g.state.hero.pos.y; await rest(s, s.g.state.hero.pos.toArray(), face)
  const { frames: F } = await film(s, `turn ${face * deg}, walk 3.4`), on = F.filter((f) => f.at[1] - y0 > 0.2 && f.at[1] - y0 < 1.2), feet = []; for (let k = 1; k < F.length; k++) for (const [n, j] of [['footL', BALL_L], ['footR', BALL_R]]) if (F[k].held[n] && !F[k - 1].held[n]) feet.push(Math.round((F[k].joints[j][1] - y0) / 0.17 - 0.2)); const up = feet.filter((t, i) => t > 0 && t !== feet[i - 1]).slice(0, 4)
  assert.ok(on.length > 20, 'he gets up there'); const v = on.reduce((a, f) => a + f.v, 0) / on.length, l = on.reduce((a, f) => a + lean(f), 0) / on.length; assert.ok(v < 1.75, `${v.toFixed(2)} m/s`); assert.ok(l > 7 && l < 20, `leans ${l.toFixed(0)} degrees ahead`); assert.ok(most(up.map((t, i) => t - (up[i - 1] ?? 0))) <= 3 && up.at(-1) - up[0] <= 2 * (up.length - 1) + 1, `treads: ${feet}`); await s.close()
  const e = await lawn('adventurer_f', '', `g.box({ pos: [0, 0.175, 0], size: [3, 0.35, 3] })`); await rest(e, [0, 0.35, -1.2], 0, 0.3); const { frames: G } = await film(e, 'run 1.4'), falls = most(G.slice(1).map((f, k) => (G[k].joints[HIPS][1] - f.joints[HIPS][1]) * 60)); assert.ok(falls < 5, `his hips come down at ${falls.toFixed(1)} m/s`); await e.close()
})

test('whoever is hurt limps: his good leg stands longer than the bad one', async () => {
  const s = await lawn('adventurer_f', 'hp: 100'); s.g.state.hero.hp = 12; await rest(s); const { frames: F } = await film(s, 'walk 3'), stands = { footL: [], footR: [] }; for (const n of ['footL', 'footR']) { let from = null; for (let k = 40; k < F.length; k++) { if (F[k].held[n] && !F[k - 1].held[n]) from = F[k].t; if (!F[k].held[n] && F[k - 1].held[n] && from !== null) stands[n].push(F[k].t - from) } }
  const [L, R] = ['footL', 'footR'].map((n) => stands[n].reduce((a, b) => a + b, 0) / stands[n].length); assert.ok(L > 1.2 * R && L < 2 * R, `left ${L.toFixed(2)} s, right ${R.toFixed(2)} s`); await s.close()
})

test('nothing of anybody is in the ground when he rolls or slides, and toys, who have fewer bones, are drawn as their pose says', async () => {
  const found = []
  for (const [who, deep] of [['adventurer_f', 0.06], ['goblin', 0.1 /* for two pictures, as he goes down into a slide */], ['toy_knight', 0.2 /* the plume on his helmet, and his cape */]]) {
    const s = await lawn(who), h = s.g.state.hero, { P } = h._look.pose, head = h._look.body.bones[5]; if (who === 'adventurer_f') h.wear('cape', false); await rest(s); let low = 0, off = 0
    for (const keys of ['run 0.5, roll, run 0.5', 'sprint 0.7, hold crouch, sprint 0.6, drop crouch, stop 0.3']) await film(s, keys, { take: () => { for (const { P: skin } of bodyOf(h)) for (let i = 1; i < skin.length; i += 3) low = Math.max(low, -skin[i]); const m = h.pivot.matrixWorld.clone().invert().multiply(head.matrixWorld).elements; off = Math.max(off, Math.hypot(m[12] - P[15], m[13] - P[16], m[14] - P[17])); return false } })
    if (low > deep || off > 0.005) found.push(`${who}: ${cm(low)} of him in the ground, his head ${cm(off)} from where the pose has it`); await s.close()
  }
  assert.deepEqual(found, [])
})
