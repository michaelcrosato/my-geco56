// What he does by himself (engine/char/motion/habits.ts): the hand along the wall above all. Everything runs in this process, without a
// browser (tools/bare.mjs). To see one: node tools/strip.mjs adventurer_f "sprint 2" --code "g.box({ pos: [0.95, 1.5, 20], size: [1, 3, 40] })" --view behind,top
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film } from '../tools/strip.mjs'

const most = (l) => l.reduce((a, b) => Math.max(a, b), 0), share = (l, k) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * k))] ?? 0, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** A lawn with somebody on it whom keys steer, and what stands there. */
const lawn = (code = '', { who = 'adventurer_f', hero = '', config = '', before = '', tool } = {}) => bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { ${/\bpos:/.test(hero) ? '' : 'pos: [0, 0], '}control: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { before, config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ['idle_calm', 'walk_cautious', 'walk_relaxed', 'walk_happy', 'rifle_run', 'run_woman', 'crouch_walk', 'freefall']${config && ', ' + config}`, tool: { quality: 'high', ...tool } })
const wall = (x, z, size) => `g.box({ pos: [${x}, ${size[1] / 2}, ${z}], size: [${size}], mat: 'stone_wall' });`
/** Plays keys and notes on every picture which habits last, and whatever else is asked. */
async function watch(s, keys, { fps = 60, look = () => ({}) } = {}) {
  const h = s.g.state.hero, log = [], f = await film(s, keys, { fps, take: (x) => { const H = h._look.habits; log.push({ t: x.t, z: h.pos.z, on: (H?.all ?? []).filter((d) => d.on).map((d) => d.name + (d.h.limb === 'arm' ? 'LR'[d.s] : '')), ...look(h, x, H) }); return false } }); return { log, film: f }
}
/** Metres a second of hands and feet against the hips, what 95 of 100 stay below and the most, once he goes. */
const haste = ({ frames, fps }, from = 20) => { const l = []; for (let i = from; i < frames.length; i++) { const A = frames[i - 1].joints, C = frames[i].joints; for (const j of [3, 4, 11, 12]) l.push(far(C[j].map((x, k) => x - C[0][k]), A[j].map((x, k) => x - A[0][k])) * fps) } return [share(l, 0.95), most(l)] }
/** Where the palm of a hand is in the world, and degrees that its wrist is bent: between the forearm and the back of the hand. */
const palm = (h, s, V) => {
  const L = h._look, { x, y, z } = L.limbs.palm(s), p = new V(x, y, z).applyMatrix4(h.pivot.matrixWorld), n = 'lr'[s], at = (k) => { const b = h.anim.bones[h.rig.index.get(`${k}_${n}`) ?? -1]?.matrixWorld.elements; return b && [b[12], b[13], b[14]] }, [e, w, f] = ['lowerarm', 'hand', 'middle_01'].map(at)
  const u = w && e && w.map((v, i) => v - e[i]), v = f && w && f.map((v, i) => v - w[i]); return { p, bend: u && v ? Math.acos(Math.min(1, u.reduce((n, a, i) => n + a * v[i], 0) / Math.hypot(...u) / Math.hypot(...v))) * 57.3 : 0 }
}

test('trail: along thirty metres of wall his hand lies on it in 95 of 100 pictures, walking, running and sprinting, near it and far, for every body, and comes and goes softly', async () => {
  const found = [], say = []
  for (const [who, k, runs] of [['adventurer_f', 1, [['walk', 3, 0.48], ['run', 5.5, 0.37], ['run', 5.5, 0.6], ['sprint', 8.25, 0.48]]], ['knight_m', 1.07, [['run', 5.5, 0.48]]], ['orc', 1.1, [['sprint', 8.25, 0.48]]], ['goblin', 0.72, [['walk', 3, 0.48], ['run', 5.5, 0.48]]], ['toy_knight', 0.83, [['run', 5.5, 0.48]]]]) for (const [key, v, gap] of runs) {
    const s = await lawn(wall(gap * k + 0.5, 21, [1, 3, 30]), { who, hero: `speed: 5.5, walk: 3, sprint: 8.25, radius: ${0.3 * k}` }), V = s.g.state.hero.pos.constructor, { log, film: f } = await watch(s, `${key} ${(42 / v).toFixed(1)}`, { look: (h) => palm(h, 0, V) })
    const by = log.filter((x) => x.z > 7 && x.z < 35), on = by.filter((x) => x.on.includes('trailL')), lies = on.filter((x) => Math.abs(gap * k - x.p.x) < 0.04 * k + 0.02), part = lies.length / by.length, bend = share(on.map((x) => x.bend), 0.95), [quick, top] = haste(f), first = log.find((x) => x.on.length)?.z, left = log.filter((x) => x.on.includes('trailR')).length
    say.push(`${who} ${key} ${gap}: on it ${(100 * part).toFixed(1)}, from ${(first ?? 0).toFixed(1)} m, wrist ${bend.toFixed(0)}, hands ${quick.toFixed(1)} most ${top.toFixed(1)} m/s`); if (part < 0.95 || bend > (who === 'goblin' ? 95 : 82) || quick > 20 || top > 25 || left) found.push(say.at(-1)); assert.deepEqual(s.errors(), []); await s.close()
  }
  console.log(say.join('\n')); assert.deepEqual(found, [])
})

test('trail: on top of rails and crates, over a rough wall without going into it, away over a gap and back, on either side, and not for a post or the last yard of a wall', async () => {
  const say = [], found = [], run = async (what, code, keys, ask, o = {}) => {
    const s = await lawn(code, { hero: 'radius: 0.3', ...o }), V = s.g.state.hero.pos.constructor, { log, film: f } = await watch(s, keys, { look: (h, x, H) => ({ l: palm(h, 0, V).p, r: palm(h, 1, V).p, low: H?.all.some((d) => d.on && d.mind.low) }) }), [quick, top] = haste(f), starts = (n) => log.filter((x, i) => i && x.on.includes(n) && !log[i - 1].on.includes(n)).length
    const [good, words] = ask(log, starts); say.push(`${what}: ${words}, hands ${quick.toFixed(1)} most ${top.toFixed(1)} m/s`); if (!good || quick > 20 || top > 25) found.push(say.at(-1)); assert.deepEqual(s.errors(), []); await s.close()
  }, all = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''), pc = (l, f) => l.length ? l.filter(f).length / l.length : 0, cm = (x) => (100 * x).toFixed(1)
  const fence = (x) => all(16, (i) => `g.box({ pos: [${x}, 0.5, ${5 + i * 1.6}], size: [0.12, 1, 0.12] });`) + [0.4, 0.7, 0.95].map((y) => `g.box({ pos: [${x}, ${y}, 17], size: [0.06, 0.1, 24.2] });`).join('')
  for (const [key, sec] of [['run', 5], ['sprint', 3.4]]) await run(`fence, ${key}`, fence(0.6), `${key} ${sec}`, (log, n) => { const by = log.filter((x) => x.z > 6.5 && x.z < 26), on = pc(by, (x) => x.on.includes('trailL') && x.l.y > 0.985 && x.l.y < 1.06 && Math.abs(x.l.x - 0.6) < 0.09); return [on > 0.9 && n('trailL') === 1, `on the rail ${cm(on)}`] })
  await run('crates on his right', all(20, (i) => `g.box({ pos: [-0.85, 0.5, ${6 + i}], size: [0.96, 1, 0.96] });`), 'run 5', (log, n) => { const by = log.filter((x) => x.z > 7 && x.z < 24), on = pc(by, (x) => x.on.includes('trailR') && x.r.y > 0.98 && x.r.y < 1.07 && x.r.x < -0.36); return [on > 0.85 && n('trailR') === 1, `on top ${cm(on)}, begun ${n('trailR')} times`] })
  await run('a rough wall', all(48, (i) => `g.box({ pos: [${1 - [0, 0.05, 0.02, 0.07][i % 4]}, 1.5, ${6 + i / 2}], size: [1, 3, 0.5] });`), 'run 5', (log, n) => { const by = log.filter((x) => x.z > 7.5 && x.z < 28), at = (z) => 0.5 - [0, 0.05, 0.02, 0.07][Math.round((z - 6) * 2) & 3], out = (x) => Math.max(at(x.l.z - 0.03), at(x.l.z + 0.03)) - x.l.x, deep = -Math.min(...by.map(out)), on = pc(by, (x) => x.on.includes('trailL') && out(x) < 0.1); return [deep < 0.015 && on > 0.85 && n('trailL') === 1, `on it ${cm(on)}, ${cm(deep)} cm deep at worst`] })
  await run('a wall with a gap', wall(1, 11, [1, 3, 12]) + wall(1, 27, [1, 3, 12]), 'sprint 3.8', (log, n) => { const over = log.filter((x) => x.z > 18.8 && x.z < 19.2); return [n('trailL') === 2 && over.every((x) => !x.on.includes('trailL')), `begun ${n('trailL')} times`] })
  await run('posts', all(8, (i) => `g.box({ pos: [0.7, 1.5, ${5 + 3 * i}], size: [0.3, 3, 0.3] });`), 'sprint 3', (log, n) => [n('trailL') === 0, `begun ${n('trailL')} times`])
  await run('the last yard', wall(1, 3, [1, 3, 9]), 'wait 0.1, run 0.9, stop 0.1, turn -30, run 0.3', (log) => { const from = log.find((x) => x.on.includes('trailL')); return [!from || from.z < 6.5, `from ${from?.z.toFixed(1)}`] }, { hero: 'pos: [0, 5.5], radius: 0.3' })
  console.log(say.join('\n')); assert.deepEqual(found, [])
})
