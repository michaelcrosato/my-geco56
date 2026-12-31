// What he does by himself (engine/char/motion/habits.ts): the hand along the wall above all. Everything runs in this process, without a
// browser (tools/bare.mjs). To see one: node tools/strip.mjs adventurer_f "sprint 2" --code "g.box({ pos: [0.95, 1.5, 20], size: [1, 3, 40] })" --view behind,top
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film, yard } from '../tools/strip.mjs'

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
    const s = await lawn(code, { hero: 'radius: 0.3', ...o }), V = s.g.state.hero.pos.constructor, { log, film: f } = await watch(s, keys, { look: (h, x, H) => ({ air: !h.grounded, l: palm(h, 0, V).p, r: palm(h, 1, V).p, low: H?.all.some((d) => d.on && d.mind.low) }) }), [quick, top] = haste(f), starts = (n) => log.filter((x, i) => i && x.on.includes(n) && !log[i - 1].on.includes(n)).length
    const [good, words] = ask(log, starts); say.push(`${what}: ${words}, hands ${quick.toFixed(1)} most ${top.toFixed(1)} m/s`); if (!good || quick > 20 || top > 25) found.push(say.at(-1)); assert.deepEqual(s.errors(), []); await s.close()
  }, all = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''), pc = (l, f) => l.length ? l.filter(f).length / l.length : 0, cm = (x) => (100 * x).toFixed(1)
  const fence = (x) => all(16, (i) => `g.box({ pos: [${x}, 0.5, ${5 + i * 1.6}], size: [0.12, 1, 0.12] });`) + [0.4, 0.7, 0.95].map((y) => `g.box({ pos: [${x}, ${y}, 17], size: [0.06, 0.1, 24.2] });`).join('')
  for (const [key, sec] of [['run', 5], ['sprint', 3.4]]) await run(`fence, ${key}`, fence(0.6), `${key} ${sec}`, (log, n) => { const by = log.filter((x) => x.z > 6.5 && x.z < 26), on = pc(by, (x) => x.on.includes('trailL') && x.l.y > 0.985 && x.l.y < 1.06 && Math.abs(x.l.x - 0.6) < 0.09); return [on > 0.9 && n('trailL') === 1, `on the rail ${cm(on)}`] })
  await run('crates on his right', all(20, (i) => `g.box({ pos: [-0.85, 0.5, ${6 + i}], size: [0.96, 1, 0.96] });`), 'run 5', (log, n) => { const by = log.filter((x) => x.z > 7 && x.z < 24), on = pc(by, (x) => x.on.includes('trailR') && x.r.y > 0.98 && x.r.y < 1.07 && x.r.x < -0.36); return [on > 0.85 && n('trailR') === 1, `on top ${cm(on)}, begun ${n('trailR')} times`] })
  await run('a rough wall', all(48, (i) => `g.box({ pos: [${1 - [0, 0.05, 0.02, 0.07][i % 4]}, 1.5, ${6 + i / 2}], size: [1, 3, 0.5] });`), 'run 5', (log, n) => { const by = log.filter((x) => x.z > 7.5 && x.z < 28), at = (z) => 0.5 - [0, 0.05, 0.02, 0.07][Math.round((z - 6) * 2) & 3], out = (x) => Math.max(at(x.l.z - 0.03), at(x.l.z + 0.03)) - x.l.x, deep = -Math.min(...by.map(out)), on = pc(by, (x) => x.on.includes('trailL') && out(x) < 0.1); return [deep < 0.015 && on > 0.85 && n('trailL') === 1, `on it ${cm(on)}, ${cm(deep)} cm deep at worst`] })
  await run('leaps beside a wall', wall(0.95, 20, [1, 6, 36]), 'run 1.3, jump 0.25, until land, run 0.7, jump 0.25, until land, sprint 0.6, jump 0.25, until land, run 0.4', (log, n) => { const flies = log.filter((x) => x.air), on = pc(flies, (x) => x.on.includes('trailL')), deep = Math.max(...flies.map((x) => x.l.x)) - 0.45; return [flies.length > 90 && on > 0.9 && deep < 0.02 && n('trailL') === 1, `${flies.length} pictures in the air, on it in ${cm(on)}, ${cm(deep)} cm deep at worst, begun ${n('trailL')} times`] })
  await run('a wall with a gap', wall(1, 11, [1, 3, 12]) + wall(1, 27, [1, 3, 12]), 'sprint 3.8', (log, n) => { const over = log.filter((x) => x.z > 18.8 && x.z < 19.2); return [n('trailL') === 2 && over.every((x) => !x.on.includes('trailL')), `begun ${n('trailL')} times`] })
  await run('posts', all(8, (i) => `g.box({ pos: [0.7, 1.5, ${5 + 3 * i}], size: [0.3, 3, 0.3] });`), 'sprint 3', (log, n) => [n('trailL') === 0, `begun ${n('trailL')} times`])
  await run('the last yard', wall(1, 3, [1, 3, 9]), 'wait 0.1, run 0.9, stop 0.1, turn -30, run 0.3', (log) => { const from = log.find((x) => x.on.includes('trailL')); return [!from || from.z < 6.5, `from ${from?.z.toFixed(1)}`] }, { hero: 'pos: [0, 5.5], radius: 0.3' })
  console.log(say.join('\n')); assert.deepEqual(found, [])
})

/** A small town with a wall round it: houses in rows with lanes between them, crates and posts, and keys for somebody who strolls, runs and jumps about in it as he likes. */
const town = (seed) => {
  let n = seed; const dice = () => (n = (n * 16807) % 2147483647) / 2147483647, out = [[0, 30], [0, -30], [30, 0], [-30, 0]].map(([x, z]) => `g.box({ pos: [${x}, 2, ${z}], size: [${x ? 1 : 61}, 4, ${x ? 61 : 1}] });`); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { if (!i && !j) continue; const w = 3.4 + dice() * 1.8, d = 3.4 + dice() * 1.8; out.push(`g.box({ pos: [${i * 8 + dice()}, 1.6, ${j * 8 + dice()}], size: [${w}, 3.2, ${d}], rot: ${dice() < 0.3 ? dice() * 0.5 : 0}, mat: 'stone_wall' });`); if (dice() < 0.5) out.push(`g.box({ pos: [${i * 8 + 3.6}, 0.5, ${j * 8 + dice() * 4}], size: [1, 1, 1], mat: 'wood_oak' });`); if (dice() < 0.3) out.push(`g.box({ pos: [${i * 8 - 3.7}, 1.2, ${j * 8 - dice() * 4}], size: [0.24, 2.4, 0.24] });`) }
  const keys = []; let way = 0; for (let i = 0; i < 90; i++) { way += (dice() - 0.5) * 150; if (Math.abs(way) > 180) way -= Math.sign(way) * 360; keys.push(`turn ${way.toFixed(0)}`, `${['walk', 'run', 'run', 'sprint'][Math.floor(dice() * 4)]} ${(0.4 + dice() * 1.8).toFixed(1)}`); if (dice() < 0.2) keys.push('jump 0.2'); if (dice() < 0.12) keys.push(`stop ${(0.3 + dice()).toFixed(1)}`) } return [out.join('\n'), keys.join(', ')]
}
test('whoever runs into a wall is caught by his arms: his face stays off it, at a run, at a sprint and at an angle', async () => {
  for (const who of ['adventurer_f', 'knight_m', 'goblin', 'toy_knight']) for (const [hold, x] of [[[], 0], [['sprint'], 0], [[], 0.45]]) {
    const s = await lawn(`g.box({ pos: [0, 3, 6], size: [12, 6, 2], body: 'static' })`, { who }), { g } = s, h = g.state.hero, v = h.pos.clone(), skins = []; let deep = -9, on = 0
    h.model.traverse((m) => { if (m.isSkinnedMesh) skins.push([m, [...Array(m.geometry.attributes.position.count).keys()].filter((i) => { const { skinIndex: b, skinWeight: w } = m.geometry.attributes, k = [0, 1, 2, 3].reduce((k, n) => w.getComponent(i, n) > w.getComponent(i, k) ? n : k, 0); return i % 3 === 0 && /head|jaw|brow|lid|eye|mouth/i.test(m.skeleton.bones[b.getComponent(i, k)].name) })]) })
    for (let i = 0; i < 110; i++) {
      g.player.input.set({ dir: { x, z: Math.sqrt(1 - x * x) }, press: [], hold }); await s.tick(1); s.frame(1 / 60, 1); if (h.pos.z < 4) continue; on++; h._ob.updateMatrixWorld(true)
      for (const [m, list] of skins) for (const i of list) deep = Math.max(deep, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).z - 5)
    }
    // Until here his face went 5 to 21 cm into it as he braked.
    assert.ok(on > 30 && deep < 0.02, `${who}${hold.length ? ' at a sprint' : ''}${x ? ' at an angle' : ''}: his face is ${(100 * deep).toFixed(0)} cm in the wall, ${on} pictures`); assert.deepEqual(s.errors(), []); await s.close()
  }
})
test('hands go with what they lie on: a wall that comes and goes, a wall on a train, and palms on one that pushes back', async () => {
  const say = []; for (const [what, code, keys, pos, most] of [
    ['a wall that comes and goes', "const w = g.state.w = g.box({ pos: [1, 1.5, 12], size: [1, 3, 24], body: 'kinematic' }); w.update = () => { w.pos.x = 1 + 0.12 * Math.sin(g.time * 2) }", 'run 3.4', '0, 0, 0', 0.015],
    ['a wall on a train', "const f = g.box({ pos: [0, 0.5, 12], size: [3, 1, 30], body: 'kinematic' }), w = g.state.w = g.box({ pos: [1, 2.5, 12], size: [1, 3, 30], body: 'kinematic' }); g.update(() => { for (const e of [f, w]) e.pos.z = 12 + 3 * Math.sin(g.time * 0.9) })", 'wait 0.5, run 2.4, stop 1', '0, 1, 0', 0.005],
    ['palms on a wall that pushes', "const w = g.state.w = g.box({ pos: [0, 1.5, 4], size: [6, 3, 1], body: 'kinematic' }); w.update = () => { w.pos.z = 4 - 0.25 * Math.sin(g.time * 1.4) }", 'run 3.4', '0, 0, 0', 0.005]]) {
    const s = await lawn(code, { hero: `pos: [${pos}], radius: 0.3` }), V = s.g.state.hero.pos.constructor, off = []; await film(s, keys, { take: () => { const h = s.g.state.hero, w = s.g.state.w._ob.position; for (const d of h._look.habits?.all ?? []) if (d.on && d.share >= 1 && /trail|palms/.test(d.name)) { const { p } = palm(h, d.s, V); off.push(Math.abs(d.name === 'trail' ? w.x - 0.5 - p.x : w.z - 0.5 - p.z)) } return false } })
    say.push(`${what}: ${off.length} pictures, ${(100 * share(off, 1)).toFixed(1)} cm off at worst`); assert.ok(off.length > 100 && share(off, 1) < most, say.at(-1)); assert.deepEqual(s.errors(), []); await s.close()
  } console.log(say.join('\n'))
})

test('it is heard: one brushing that lasts as long as the hand lies there, of what the wall is made of, louder the faster he goes; and nobody hears that of somebody who is not played', async () => {
  const heard = async (what, o = {}) => { const s = await lawn(`g.box({ pos: [0.95, 1.5, 9], size: [1, 3, 12], data: { surface: '${what}' } }); ${o.code ?? ''}`), all = [], { g } = s, was = g.sfx; g.sfx = function (name, q) { const h = was.call(this, name, q); if (/^(rub|pat)/.test(name)) { const r = { name, loop: !!q.loop, from: g.time, to: 0, loud: q.volume }; all.push(r); return { ...h, set: (x) => { r.loud = Math.max(r.loud, x.volume ?? 0); h?.set?.(x) }, stop: (t) => { r.to = g.time; h?.stop?.(t) } } } return h }; await film(s, o.keys ?? 'sprint 2.3, stop 0.4'); assert.deepEqual(s.errors(), []); await s.close(); return all }
  const said = {}; for (const [what, name] of [['stone', 'rub_stone'], ['wood', 'rub_wood'], ['metal', 'rub_metal'], ['glass', 'rub_glass'], ['leaves', 'rub_leaves'], ['carpet', 'rub_cloth'], ['dirt', 'rub_stone']]) { const l = await heard(what), loops = l.filter((x) => x.loop); said[what] = l.map((x) => x.name).join('+'); assert.deepEqual(loops.map((x) => x.name), [name], what); assert.equal(l.filter((x) => x.name === 'pat').length, 1); assert.ok(loops[0].to - loops[0].from > 0.8 && loops[0].to < 2.5, `${what}: ${JSON.stringify(loops[0])}`) } console.log(JSON.stringify(said))
  const [walk] = (await heard('stone', { keys: 'walk 4, stop 0.4' })).filter((x) => x.loop), [run] = (await heard('stone')).filter((x) => x.loop); assert.ok(run.loud > 1.6 * walk.loud, `${walk.loud} and ${run.loud}`); assert.deepEqual(await heard('stone', { code: 'hero.player = undefined; g.update(() => hero.move({ x: 0, z: 1 }, true))' }), [])
})

test('false starts: whoever strolls about among houses and crates for two minutes, and changes his course forty times in each, does not wave his hands about', async () => {
  // Three towns: in a single one a chance course decides.
  const all = {}, short = []; let minutes = 0
  for (const seed of [7, 1234, 777]) {
    const [code, keys] = town(seed), s = await lawn(code), { log } = await watch(s, keys, { fps: 30 }); minutes += (log.at(-1).t - log[0].t) / 60
    for (const n of ['trailL', 'trailR', 'palms']) { const l = all[n] ??= []; let from = -1; log.forEach((x, i) => { const on = x.on.includes(n); if (on && from < 0) from = i; if ((!on || i === log.length - 1) && from >= 0) { const long = (i - from) / 30; l.push(long); if (long < (n === 'palms' ? 0.15 : 0.5)) short.push(long); from = -1 } }) }
    assert.deepEqual(s.errors(), []); await s.close()
  }
  const say = Object.entries(all).map(([n, l]) => [n, l.length / minutes, l.length ? l.reduce((a, b) => a + b) / l.length : 0]), words = say.map(([n, often, long]) => `${n} ${often.toFixed(1)} times a minute, ${long.toFixed(1)} s each`).join('; '); console.log(`${minutes.toFixed(1)} minutes: ${words}; ${short.length} that hardly began`)
  // Whoever turns round along a wall brakes there and goes, where he slid on along it before: so a hand leaves it a little sooner.
  // Since he leans in a corner, instead of turning from wall to wall there, another chance course decides: 26 minutes in twelve towns gave palms 11.6 times a minute before and 12.1 after, longer each time and fewer that hardly began. Three towns are up to 1.5 off that.
  assert.ok(say.every(([n, often, long]) => often < (n === 'palms' ? 14 : 12) && long > 0.5), words); assert.ok(short.length / minutes < 4.8, `${short.length} that hardly began in ${minutes.toFixed(1)} minutes`)
})

test('whoever holds on and waits changes the leg that bears him, looks about and shakes out a hand, one at a time; by the rules nothing happens', async () => {
  for (const [code, keys, move] of [["g.box({ pos: [0, 1.6, 5], size: [6, 3.2, 2], body: 'static' })", 'run 0.45, jump 0.35, until hang', 'hang'], ["g.box({ pos: [0, 3, 5], size: [6, 6, 2], body: 'static', climb: true })", 'run 0.5, jump 0.3, until climb, run 0.8', 'climb'], ['g.ladder({ at: [0, 0, 2.5], h: 6, rot: Math.PI })', 'run 1.2', 'ladder']]) {
    const ends = []; for (const habits of [true, false]) {
      const s = await lawn(code, { hero: `skills: true, habits: ${habits}` }), h = s.g.state.hero, { seen } = h._look, l = [], off = [0, 0]; let none = 0
      await film(s, `${keys}, stop 22`, { fps: 30, take: (x) => { if (x.t < 3 || h.motion.name !== move) return false; h._ob.updateWorldMatrix(true, true); const p = (n) => h.anim.bones[h.rig.bones[n]].getWorldPosition(h.pos.clone()); l.push([p('hips').x, p('footL').y - p('footR').y]); const a = !seen.held.handL, b = !seen.held.handR; if (a) off[0]++; if (b) off[1]++; if (a && b) none++; return false } })
      const w = (k) => Math.max(...l.map((x) => x[k])) - Math.min(...l.map((x) => x[k])), say = `${move}, habits ${habits}: hips go ${(100 * w(0)).toFixed(0)} cm from side to side, one foot against the other ${(100 * w(1)).toFixed(0)} cm, pictures without the left and the right hand ${off}, with none ${none} of ${l.length}`
      assert.ok(l.length > 400, say); assert.equal(none, 0, say); if (habits) assert.ok(w(0) > 0.06 && off[0] + off[1] > 20 && off[0] + off[1] < 0.4 * l.length && (move === 'ladder' || w(1) > 0.3), say); else assert.ok(w(0) < 0.04 && off[0] + off[1] < 4, say); ends.push(h.pos.toArray().map((x) => x.toFixed(6)).join()); assert.deepEqual(s.errors(), []); await s.close()
    } assert.equal(ends[0], ends[1])
  }
})

test('the same bits: with his habits and without them, at 30, 60 and 144 pictures a second and without a picture he does the same, and nobody hears of them', async () => {
  const code = `${wall(1.05, 9, [1, 3, 10])} g.box({ pos: [0, 1.35, 21], size: [6, 2.7, 3] }); g.box({ pos: [0, 0.5, 31], size: [0.3, 1, 8] }); g.ramp({ pos: [0, 0.5, 26], size: [2, 1, 2] }); const other: any = g.character('knight_m', { pos: [-0.8, 14], rot: 3.1 }); g.state.log = []; g.on('any' as any, () => {}); g.update(() => g.state.log.push([...hero.pos.toArray(), ...hero.vel.toArray(), hero.yaw, hero.doing, hero.motion.name, ...other.pos.toArray(), other.yaw]))`
  const keys = 'wait 0.2, sprint 1.55, stop 6.2, run 0.75, jump 0.3, run 2.4, left+walk 0.8, stop 0.8, back+sprint 1.2, stop 0.5', runs = []
  for (const [habits, fps] of [[true, 60], [false, 60], [true, 30], [true, 144], [true, 0]]) {
    const s = await lawn(code, { hero: `skills: true, habits: ${habits}` }), seen = new Set(), say = s.g._emit, told = []; s.g._emit = function (what, e, a) { told.push(what); return say.call(this, what, e, a) }; if (!fps) s.frame = () => {}
    await film(s, keys, { fps: fps || 60, take: () => { for (const d of s.g.state.hero._look.habits?.all ?? []) if (d.on) seen.add(d.name); return false } }); runs.push({ what: `habits ${habits}, ${fps} pictures`, log: JSON.stringify([s.g.state.log, s.g.rng.next(), told]), seen: [...seen].sort().join(' ') }); assert.deepEqual(s.errors(), []); await s.close()
  }
  console.log(runs.map((r) => `${r.what}: ${r.log.length} letters, ${r.seen}`).join('\n')); for (const r of runs.slice(1)) assert.ok(r.log === runs[0].log, `${r.what} is not ${runs[0].what}`); assert.equal(runs[1].seen, ''); assert.match(runs[0].seen, /beam.*idle.*look.*reach.*trail/)
})

test('one word: no habits, only some, all but one; for good, and while he plays; a name that is none says so', async () => {
  const on = async (hero, change = '') => { const s = await lawn(wall(1, 12, [1, 3, 20]), { hero }), h = s.g.state.hero; if (change) s.eval((g, c) => { new Function('hero', c)(g.state.hero) }, change); const seen = new Set(); await watch(s, 'sprint 1.4, stop 0.3', { look: () => { for (const d of h._look.habits?.all ?? []) if (d.on) seen.add(d.name); return {} } }); const e = s.errors(true); await s.close(); return e.length ? e.join(' ') : [...seen].sort().join(' ') }
  assert.match(await on(''), /trail/); assert.equal(await on('habits: false'), ''); assert.equal(await on("habits: ['trail']"), 'trail'); assert.doesNotMatch(await on('habits: { trail: false }'), /trail/); assert.equal(await on('habits: { all: false, trail: true }'), 'trail'); assert.equal(await on('', 'hero.habits = false'), ''); assert.doesNotMatch(await on('', 'hero.habits.trail = false'), /trail/)
  const s = await lawn(); assert.throws(() => { s.g.state.hero.habits = ['trial'] }, /no habit called "trial".*trail/s); assert.throws(() => { s.g.state.hero.habits = { idel: false } }, /no habit called "idel".*idle/s); await s.close()
})

/** Lets him stand for so many seconds, at a few pictures a second, and writes down what he does with his time. */
const alone = async (seconds, code = '', o = {}) => { const s = await lawn(code, o), did = [], log = []; await film(s, `wait ${seconds}`, { fps: 20, take: (x) => { const h = s.g.state.hero, d = h._look.habits?.all.find((q) => q.name === 'idle'), what = d?.mind.doing ?? ''; if (what && what !== did.at(-1)?.[0]) did.push([what, x.t]); log.push({ t: x.t, what, hips: x.joints[0][1], face: h.mood.lasting }); return false } }); const e = s.errors(true); await s.close(); return { did, log, e } }
test('idle hands rest on hips, clasp behind the back and cross without folding back over a wrist', async () => {
  const s = await lawn(), h = s.g.state.hero, V = h.pos.constructor, Q = h.quat.constructor
  await film(s, 'wait 1.1')
  const { mind } = h._look.habits.all.find((d) => d.name === 'idle')
  mind.tires = Infinity
  for (const name of ['tap', 'rock', 'crossed', 'stretch', 'scratch', 'rub', 'side']) {
    mind.next = name
    let frames = 0, bend = 0, twist = 0
    for (let i = 0; i < 600; i++) {
      await s.tick(1); s.frame(1 / 60, 1)
      if (mind.doing !== name) { if (frames) break; continue }
      const { G, P } = h._look.pose
      for (const j of [9, 13]) {
        const arm = new V().fromArray(P, j * 3).sub(new V().fromArray(P, j * 3 - 3))
        const q = new Q().fromArray(G, 4 * j), fingers = new V(j === 9 ? 1 : -1, 0, 0).applyQuaternion(q)
        const local = new Q().fromArray(G, 4 * (j - 1)).invert().multiply(q)
        bend = Math.max(bend, fingers.angleTo(arm))
        twist = Math.max(twist, 2 * Math.atan2(Math.abs(local.x), Math.abs(local.w)))
      }
      frames++
    }
    assert.ok(frames > 60 && bend < 1.48 && twist < 1.15, `${name}: ${frames} frames, wrist bend ${bend}, twist ${twist}`)
  }
  assert.deepEqual(s.errors(), []); await s.close()
})

test('waking, rolling and turning from rest start from the pose that was visible', async () => {
  const s = await lawn('', { hero: 'skills: true' }), { g } = s, h = g.state.hero, L = h._look
  await film(s, 'wait 1.2')
  const idle = L.habits.all.find((x) => x.name === 'idle'), { mind } = idle
  const still = () => g.player.input.set({ dir: { x: 0, z: 0 }, hold: [], press: [] })
  const wait = async (frames) => { for (let i = 0; i < frames; i++) { still(); await s.tick(1); s.frame(1 / 60, 0) } }
  const at = (k) => L.body.bones[k].getWorldPosition(h.pos.clone())
  const joints = [8, 9, 12, 13, 15, 16, 19, 20]
  for (const [name, frames, move] of [['sit', 990, 'turn'], ['sit', 128, 'roll'], ['stretch', 100, 'roll'], ['kick', 35, 'crouch'], ['yawn', 82, 'turn']]) {
    await wait(75)
    h.feel('joy', 0)
    mind.next = name
    await wait(2)
    mind.pace = mind.much = 1; mind.mirrored = false
    await wait(frames)
    assert.equal(mind.doing, frames > 900 ? 'doze' : name)
    if (name === 'yawn') assert.ok(h.mood.yawn > 0.8)
    if (frames > 900) assert.equal(h.mood.lasting, 'asleep')
    const fps = 144, turn = move === 'turn', z = Math.cos(h.yaw) > 0 ? -1 : 1, prev = joints.map((j) => at(j).sub(at(0)))
    let phase = 0, pressed = false, acted = false, fast = 0, jumped = 0, head = L.body.bones[5].getWorldQuaternion(h.quat.clone())
    for (let i = 0; i < 90; i++) {
      phase += 60 / fps
      if (phase >= 1 - 1e-6) {
        phase = Math.max(0, phase - 1)
        g.player.input.set({ dir: { x: 0, z: turn ? z : 0 }, hold: move === 'crouch' ? [move] : [], press: pressed || turn ? [] : [move] })
        pressed = true; await s.tick(1)
      }
      s.frame(1 / fps, phase)
      acted ||= turn ? h.cues.now.going : h.motion.name === move
      const hip = at(0), q = L.body.bones[5].getWorldQuaternion(h.quat.clone())
      jumped = Math.max(jumped, head.angleTo(q)); head = q
      for (const [j, bone] of joints.entries()) {
        const v = at(bone).sub(hip)
        fast = Math.max(fast, fps * v.distanceTo(prev[j])); prev[j].copy(v)
      }
    }
    assert.ok(acted && fast < 25 && jumped < 0.7, `${name} into ${move} reached ${fast.toFixed(1)} m/s and turned the head by ${jumped.toFixed(2)} radians`)
    assert.equal(h.mood.yawn, 0)
    if (turn) assert.equal(h.mood.lasting, 'joy')
    assert.ok(!idle.on && !idle.share)
  }
  assert.deepEqual(s.errors(true), [])
  await s.close()
})

test('left alone: he finds something to do, never the same twice in a row; whoever is played sits down after a while and nods off, others do not; by mood, by health, by the weather', async () => {
  const { did, log, e } = await alone(48), names = did.map(([n]) => n); console.log('calm:', did.map(([n, t]) => `${n} ${t.toFixed(0)}`).join(', ')); assert.deepEqual(e, []); assert.ok(names.length >= 4 && did[0][1] > 3.5 && did[0][1] < 9, names.join()); assert.ok(names.every((n, i) => n !== names[i - 1])); assert.deepEqual(names.slice(-2), ['sit', 'doze']); assert.ok(log.at(-1).hips < 0.35 && log.at(-1).face === 'asleep', JSON.stringify(log.at(-1)))
  // What he feels, and what he would then do how often of a thousand times.
  const often = async (code, o) => { const s = await lawn(code, o), h = s.g.state.hero; await film(s, 'wait 1.5'); const H = h._look.habits, { mind } = H.all.find((d) => d.name === 'idle'), moods = {}, n = {}; mind.last = '' /* what he has just greeted the mood with he would not do again */; for (let i = 0; i < 1000; i++) { const m = mind.mood(H), x = mind.pick(m, true, true); moods[m] = (moods[m] ?? 0) + 1; n[x] = (n[x] ?? 0) + 1 } assert.deepEqual(s.errors(), []); await s.close(); return [Object.keys(moods).sort((a, b) => moods[b] - moods[a])[0], Object.keys(n).sort((a, b) => n[b] - n[a])] }
  const seen = {}; for (const [what, mood, first, never, code, o] of [['calm', 'calm', '', 'sigh', ''], ['glad', 'merry', 'rock', 'sigh', "hero.feel('joy', 0)"], ['sad', 'sad', 'sigh', 'rock', "hero.feel('sad', 0)"], ['stern', 'stern', 'crossed', 'yawn', "hero.feel('stern', 0)"], ['hurt', 'hurt', 'side', 'kick', 'hero.hp = 20', { hero: 'hp: 100' }], ['rain', 'wet', 'sky', '', "g.sky({ weather: 'rain' })"], ['snow', 'cold', 'rub', '', "g.sky({ weather: 'snow' })"]]) {
    const [m, l] = await often(code, o); seen[what] = `${m}: ${l.slice(0, 4).join(', ')}`; assert.equal(m, mood, what); if (first) assert.equal(l[0], first, `${what}: ${l}`); if (never) assert.ok(!l.includes(never), `${what}: ${l}`)
  } console.log(JSON.stringify(seen))
  const guard = await alone(30, "const other: any = g.character('knight_m', { pos: [0, 3] }); g.state.hero = other"); assert.ok(!guard.did.some(([n]) => n === 'sit'), 'who is not played stays on his feet'); const foe = await alone(30, "g.character('goblin', { pos: [0, 9], team: 'foes', hp: 10 })"); assert.ok(!foe.did.some(([n]) => n === 'sit'), 'nobody sits down before a foe')
})
test('nothing begins unasked: jumping from block to block, up stairs, under beams and across the lawn his hands stay his own', async () => {
  for (const [id, may] of [['ring', /^$/], ['drops', /^(palms,?)?(trail)?$/ /* he meets the next block before he leaps, and a higher one stands beside him */], ['beams', /^$/], ['stairs', /^$/], ['slopes', /^$/]]) {
    const { s, text } = await yard(id, undefined, { quality: 'low' }), h = s.g.state.hero, on = new Set(); await film(s, text, { fps: 30, take: () => { for (const d of h._look.habits?.all ?? []) if (d.on && !/^(look|hill|idle)$/.test(d.name)) on.add(d.name); return false } }); assert.match([...on].join(), may, id); assert.deepEqual(s.errors(), []); await s.close()
  }
})
test('stations: the beam brings arms out and a fight for balance at its end, the quiet place something to do in the mood of the mask', async () => {
  for (const [id, brings, ends] of [['beam', ['beam', 'teeter'], (h) => h.pos.y < 0.1 && h.pos.z > 1.8], ['rest', ['idle'], (h) => h.mood.lasting === 'joy']]) {
    const { s, text } = await yard(id, undefined, { quality: 'low' }), h = s.g.state.hero, on = new Set(); await film(s, text, { take: () => { for (const d of h._look.habits?.all ?? []) if (d.on) on.add(d.name); return false } })
    for (const n of brings) assert.ok(on.has(n), `${id} brings ${[...on]}, not ${n}`); assert.ok(ends(h), `${id} ends at ${h.pos.toArray().map((x) => x.toFixed(1))}, ${h.mood.lasting}`); assert.deepEqual(s.errors(), []); await s.close()
  }
})

test('changing the cape keeps the hair on the head even when the first character has no pigtails', async () => {
  const s = await bare(`g.plane({ size: 60 }); g.character('ranger_m', { pos: [6, 0] }); g.state.hero = g.character('adventurer_f', { pos: [0, -9] })`), h = s.g.state.hero
  const hair = ['tail_01_l', 'tail_02_l', 'tail_01_r', 'tail_02_r'].map((n) => h.model.getObjectByName(n))
  for (const on of [false, true]) {
    if (on) h.hold('head', hair[0].clone()) // A hat can have bones with the same names.
    h.wear('cape', on)
    const skins = []; h.model.traverse((m) => { if (m.isSkinnedMesh) skins.push(m) })
    assert.ok(skins.length)
    for (const m of skins) for (const b of hair) assert.ok(b && m.skeleton.bones.includes(b), `${m.name} lost ${b?.name} with cape ${on}`)
  }
  assert.deepEqual(s.errors(), []); await s.close()
})

test('hair that swings: as it was modelled while she stands, behind her at a sprint, up in a fall, still again soon after; the same at every rate of pictures, never into the head, and only on those who are near', async () => {
  const ends = {}; for (const fps of [30, 60, 144]) {
    const s = await lawn('g.box({ pos: [0, 2, 24], size: [8, 4, 8] })', { hero: 'pos: [0, 4, 21]' }), h = s.g.state.hero, V = h.pos.constructor, Q = h.quat.constructor, bone = (n) => h.model.getObjectByName(n), tails = ['tail_01_l', 'tail_02_l', 'tail_01_r', 'tail_02_r'].map(bone), log = []; assert.ok(tails.every(Boolean))
    await film(s, 'wait 1, sprint 1, until land, stop 2.5', { fps, take: (x) => { const head = bone('head').getWorldQuaternion(new Q()).invert(), at = tails.map((b) => b.getWorldPosition(new V())), tip = [1, 3].map((i) => new V(i > 1 ? 0.026 : -0.026, -0.098, -0.024).applyQuaternion(tails[i].getWorldQuaternion(new Q())).add(at[i])), off = tip.map((p, i) => p.sub(at[i * 2])), seen = off.map((d) => d.clone().applyQuaternion(head)); log.push({ t: x.t, on: x.on, back: off.map((d) => -d.z / d.length()), up: off.map((d) => d.y / d.length()), bend: Math.max(...tails.map((b) => 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) * 57.3)), out: [seen[0].x, -seen[1].x] }); return false } })
    const part = (a, b) => log.filter((x) => x.t > a && x.t < b), stands = part(0.4, 1), runs = part(1.3, 1.6), last = log.at(-1), falls = log.filter((x) => x.on === 'air'), top = Math.max(...falls.flatMap((x) => x.up)), bend = Math.max(...stands.map((x) => x.bend)), back = runs.reduce((n, x) => n + x.back[0] + x.back[1], 0) / runs.length / 2, rest = stands[0]
    ends[fps] = { bend, back, top, last: last.bend, inside: Math.max(...log.map((x) => Math.max(rest.out[0] - x.out[0], rest.out[1] - x.out[1]))) }; assert.ok(bend < 4 && back > rest.back[0] + 0.2 && top > rest.up[0] + 0.5 && last.bend < 4, `${fps}: ${JSON.stringify(ends[fps])}`); assert.ok(ends[fps].inside < 0.05, `${fps}: ${ends[fps].inside.toFixed(3)} m into the head`); assert.deepEqual(s.errors(), []); await s.close()
  }
  console.log(JSON.stringify(ends, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v)); for (const k of ['back', 'top']) assert.ok(Math.abs(ends[30][k] - ends[144][k]) < 0.15 && Math.abs(ends[60][k] - ends[144][k]) < 0.1, k)
  const s = await lawn("g.state.far = g.character('amazon', { pos: [0, 40] })", {}), { far } = s.g.state; await film(s, 'wait 0.4', { take: () => { far.move({ x: 1, z: 0 }); return false } }); assert.ok(['l', 'r'].every((n) => far.model.getObjectByName(`tail_01_${n}`).quaternion.w === 1)); await s.close()
})
