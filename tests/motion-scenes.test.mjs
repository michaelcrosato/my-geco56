// Every move in a scene of a second or two, without a browser: no hand or foot goes faster than a body can, no joint leaps, no sole and no knee
// is in the ground, and nobody slides on a foot that is down. A move that is new gets a line here, and so does a way of doing it that once
// looked wrong. To see one: node tools/strip.mjs adventurer_f "<keys>" --code "<what stands there>" --hero "<his options>".
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film } from '../tools/strip.mjs'

const block = (tall, z = 6, more = '') => `g.box({ pos: [0, ${tall / 2}, ${z}], size: [6, ${tall}, 3]${more} });`, roof = (y) => `g.box({ pos: [0, ${y / 2}, 0], size: [6, ${y}, 6] })`, SWORD = `hold: { right: 'sword_long' }, fight: true`
/** What he does (keys as in tests/motion-kit.mjs) and which moves that has to bring; what stands there; his options; and where it cannot go softly metres a second of a hand, and what its speed changes by, m/s2. */
const SCENES = {
  going: {
    'turns at a walk': { keys: 'walk 0.8, left+walk 0.6, back+walk 0.6, right+walk 0.6, ahead+walk 0.5, stop 0.5' }, 'turns at a run': { keys: 'run 0.8, left+run 0.5, ahead+run 0.5, right+run 0.5, back+run 0.5, stop 0.6' }, 'turning on the spot': { keys: 'wait 0.2, turn 170, creep 0.05, stop 0.7, turn -60, creep 0.05, stop 0.7' },
    'tiptoe to sprint and back': { keys: 'creep 0.8, sprint 0.9, creep 0.8, stop 0.4' }, 'a sprint, let go': { keys: 'sprint 0.9, stop 1' }, 'a skid': { keys: 'sprint 0.9, back+sprint 1', brings: 'skid' }, 'against a wall': { keys: 'run 1.4, stop 0.4', code: 'g.box({ pos: [0, 1.5, 5], size: [8, 3, 1] })' }, 'along a wall': { keys: 'turn 20, run 1.6, stop 0.4', code: 'g.box({ pos: [1.4, 1.5, 5], size: [1, 3, 12] })' },
    'up a low step': { keys: 'run 1.4', code: 'g.box({ pos: [0, 0.4, 5], size: [6, 0.8, 4] })' }, 'across a slope': { keys: 'turn 90, run 1.6, stop 0.4', code: 'g.ramp({ pos: [0, 1.5, 0], size: [40, 3, 8] })', hero: 'pos: [-8, 2, 0]' }, 'onto a raft': { keys: 'wait 0.4, run 0.4, jump 0.25, until land, stop 0.8', code: 'g.platform({ at: [0, 0.3, 4.6], move: [[0, 0.3, 4.6], [6, 0.3, 4.6]], size: [4, 0.4, 3] })', brings: 'jump' },
  },
  'jumps and landings': {
    'on the spot': { keys: 'wait 0.2, jump 0.3, until land, stop 0.6', brings: 'jump' }, 'a hop': { keys: 'wait 0.2, jump 0.03, until land, stop 0.5', brings: 'jump' }, 'turned about in the air': { keys: 'run 0.5, jump 0.2, back+run 0.4, until land, back+run 0.4, stop 0.5', brings: 'jump' }, 'again in the air': { keys: 'run 0.5, jump 0.3, wait 0.1, jump 0.3, until land, run 0.4', hero: 'jumps: 2', brings: 'air_jump' }, 'one jump after another': { keys: 'run 0.3, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.4', brings: 'jump' },
    gliding: { keys: 'run 0.5, jump 1.6, until land, run 0.4', brings: 'jump' }, 'off a roof, rolling': { keys: 'run 1.4, stop 0.4', code: roof(4), hero: 'pos: [0, 4, 0]', brings: 'fall land_roll' }, 'off a roof, on one knee': { keys: 'run 0.62, stop 1.6', code: roof(4), hero: 'pos: [0, 4, 0]', brings: 'fall land_hard' }, 'far down': { keys: 'run 0.6, stop 2', code: roof(10), hero: 'pos: [0, 10, 0]', brings: 'fall land_hard' },
    'a pound': { keys: 'run 0.4, jump 0.3, wait 0.1, crouch 0.2, until land, stop 0.8', brings: 'pound land_hard', jerk: 3000 }, 'a pound, and up again': { keys: 'run 0.4, jump 0.3, wait 0.1, crouch 0.2, until land, wait 0.05, jump 0.3, until land, stop 0.6', brings: 'pound pound_jump', jerk: 3000 },
  },
  'low and quick': {
    'crouched, and up': { keys: 'wait 0.2, hold crouch, wait 0.3, walk 0.8, stop 0.3, drop crouch, stop 0.4', brings: 'crouch' }, 'a slide, and a jump out of it': { keys: 'sprint 0.8, crouch 0.3, jump 0.3, until land, run 0.4', brings: 'slide jump' }, 'a roll': { keys: 'run 0.5, roll 0.1, run 0.9, stop 0.5', brings: 'roll' }, 'a roll from standing': { keys: 'wait 0.2, roll 0.1, wait 1.2', brings: 'roll' }, 'roll after roll': { keys: 'run 0.5, roll 0.1, run 0.55, roll 0.1, run 0.9', brings: 'roll' },
    'a dash': { keys: 'run 0.5, dash 0.2, wait 0.4, stop 0.5', brings: 'dash' }, 'a dash in the air': { keys: 'run 0.5, jump 0.3, dash 0.2, until land, run 0.4', brings: 'jump dash' }, 'a dive, and out of it': { keys: 'run 0.5, jump 0.25, roll 0.1, until land, run 0.9', brings: 'dive belly roll', fast: 36 },
  },
  edges: {
    'up a low edge': { keys: 'run 0.55, jump 0.3, run 1', code: block(2.7), brings: 'scramble' }, 'up a lower one': { keys: 'run 0.6, jump 0.3, run 1', code: block(1.9), brings: 'scramble' }, 'up an edge': { keys: 'run 0.55, jump 0.35, run 1.2', code: block(3.2), brings: 'hang pull_up' }, 'hanging, along, and up': { keys: 'run 0.55, jump 0.35, until hang, stop 0.3, left+run 0.8, stop 0.1, jump 0.2, wait 0.8, run 0.4', code: block(3.2), brings: 'hang pull_up' },
    'hanging, and down': { keys: 'run 0.55, jump 0.35, until hang, stop 0.4, crouch 0.2, until land, stop 0.5', code: block(3.2), brings: 'hang let_go' }, 'round a corner': { keys: 'run 0.55, jump 0.35, until hang, left+run 2.2, stop 0.3', code: 'g.box({ pos: [0, 1.6, 6], size: [2, 3.2, 3] })', brings: 'hang' }, 'off an edge with a jump': { keys: 'run 0.55, jump 0.35, until hang, stop 0.2, back+run 0.08, jump 0.3, until land, run 0.3', code: block(3.2), brings: 'kick_off' },
    'over the edge, and down': { keys: 'walk 0.1, stop 0.1, crouch 0.2, until hang, wait 0.4, crouch, until land, stop 0.4', code: roof(3.5), hero: 'pos: [0, 3.5, 2.4]', brings: 'lower hang let_go' }, 'a hop down': { keys: 'walk 0.05, walk+jump 0.1, until land, walk 0.5, stop 0.4', code: roof(2.2), hero: 'pos: [0, 2.2, 2.7]', brings: 'hop_down' },
    'over a fence': { keys: 'run 0.72, jump 0.15, run 0.8', code: 'g.box({ pos: [0, 0.45, 5], size: [5, 0.9, 0.3] })', brings: 'vault' }, 'over a fence at a sprint': { keys: 'sprint 1.4', code: 'g.box({ pos: [0, 0.45, 5], size: [5, 0.9, 0.3] })', brings: 'vault' }, 'onto a low block': { keys: 'run 0.72, jump 0.15, run 0.7', code: 'g.box({ pos: [0, 0.45, 6.3], size: [5, 0.9, 3] })', brings: 'vault' },
  },
  walls: {
    'from wall to wall': { keys: 'run 0.35, jump 0.3, wait 0.25, back+jump 0.3, wait 0.3', code: 'g.box({ pos: [0, 3, 4.2], size: [8, 6, 1] })', brings: 'two_steps wall_kick' }, 'down a wall': { keys: 'run 0.5, jump 0.3, run 1.3, stop 0.5', code: block(8, 5), brings: 'wall_slide' }, 'two steps up': { keys: 'run 0.6, jump 0.35, until hang, stop 0.3', code: block(4, 6.4), brings: 'two_steps hang' },
    'along a wall, and off it': { keys: 'sprint 0.7, turn 14, sprint+jump 0.3, sprint 0.3, jump 0.3, until land, run 0.3', code: 'g.box({ pos: [1.05, 2, 11], size: [0.6, 4, 14] })', brings: 'wall_run wall_kick' }, 'up a cliff': { keys: 'run 0.5, jump 0.3, until climb, run 0.6, jump, run 0.5, left+run 0.4, ahead+run 1.2, stop 0.4', code: block(4.8, 6, ', climb: true'), brings: 'climb climb_leap pull_up' }, 'a blow on a cliff': { keys: 'run 0.6, jump 0.3, until climb, stop 1.6', code: block(4.8, 6, ', climb: true') + ' g.after(1.4, () => hero.hurt(12))', hero: 'hp: 100', brings: 'grip_slip climb' },
  },
  'ladders, poles, ropes, bars, lines': {
    'up a ladder and over': { keys: 'run 1.7, stop 0.4', code: 'g.ladder({ at: [0, 0, 2.5], h: 3.5, rot: Math.PI }); g.box({ pos: [0, 1.75, 3.6], size: [6, 3.5, 2] })', brings: 'ladder pull_up' }, 'down a ladder': { keys: 'walk 0.6, until ladder, run 0.4, sprint 0.6, stop 0.4', code: roof(4.5) + '; g.ladder({ at: [0, 0, 3.1], h: 4.5 })', hero: 'pos: [0, 4.5, 2.1]', brings: 'lower ladder' }, 'off a ladder': { keys: 'run 0.9, stop 0.1, jump 0.3, until land, stop 0.4', code: 'g.ladder({ at: [0, 0, 2.5], h: 6, rot: Math.PI })', brings: 'ladder leap_off' },
    'up a pole, and off its top': { keys: 'run 0.35, jump 0.3, until pole, run 1.4, stop 0.3, jump 0.3, until land, stop 0.4', code: 'g.pole({ at: [0, 0, 3.6], h: 3 })', brings: 'pole pole_top leap_off' }, 'round a pole and down': { keys: 'run 0.35, jump 0.3, until pole, run 0.6, left+run 0.8, stop 0.1, back+run 1', code: 'g.pole({ at: [0, 0, 3.6], h: 5 })', brings: 'pole' }, 'on a rope': { keys: 'run 0.5, jump 0.3, until rope, run 2.6, jump 0.3, until land, run 0.3', code: 'g.rope({ at: [0, 5, 4.5], h: 4 })', brings: 'rope leap_off' },
    'under bars': { keys: 'run 0.4, jump 0.3, until bars, run 1.6, jump 0.3, until land, run 0.3', code: 'g.bars([0, 2.6, 3], [0, 2.6, 9])', brings: 'bars leap_off' }, 'round a bar': { keys: 'run 0.45, jump 0.3, until high_bar, run 1.75, jump 0.3, until land, run 0.3', code: 'g.bar({ at: [0, 2.7, 4.2] })', brings: 'high_bar leap_off' }, 'down a line': { keys: 'run 0.5, jump 0.3, until zip, wait 1, jump 0.3, until land, run 0.3', code: 'g.rail([[0, 3.3, 3], [0, 2.8, 16]], { hang: true })', brings: 'zip leap_off' },
    'on a rail': { keys: 'run 0.5, jump 0.3, until rail, wait 0.8, jump 0.3, until land, run 0.3', code: 'g.rail([[0, 0.8, 3], [0, 1.2, 8], [3, 0.8, 14]])', brings: 'rail leap_off' }, 'under a cloth, round a curve': { keys: 'run 0.4, jump 0.3, wait 0.1, jump 1, left+jump 0.8, until land, run 0.3', code: roof(4), hero: 'pos: [0, 4, 2.6]', brings: 'glide' },
  },
  'fights and gestures': {
    'a blow while he runs': { keys: 'run 1.2, stop 0.6', code: 'g.after(0.6, () => hero.hurt(20, { from: [hero.pos.x + 1, hero.pos.z], push: 7 }))', hero: 'hp: 100' }, 'a blow while he stands': { keys: 'wait 1.2', code: 'g.after(0.3, () => hero.hurt(20, { from: [0, 1], push: 5 }))', hero: 'hp: 100' }, strikes: { keys: 'wait 0.2, attack 0.1, wait 0.35, attack 0.1, wait 0.35, attack 0.1, wait 0.9', hero: SWORD, fast: 42 }, 'strikes at a run': { keys: 'run 0.5, attack 0.1, wait 0.3, attack 0.1, wait 0.5, stop 0.5', hero: SWORD, fast: 42 },
    'dead, and up again': { keys: 'wait 2.4', code: 'g.after(0.2, () => hero.die()); g.after(1.4, () => hero.revive())', hero: 'hp: 100', fast: 30 }, 'waving at a run': { keys: 'wait 0.2, run 0.8, stop 0.8', code: `g.after(0.1, () => hero.play('wave', { upper: true }))` }, 'a dance that he runs out of': { keys: 'wait 1.4, run 0.4', code: `g.after(0.1, () => hero.play('dance', { loop: true }))` }, 'lifting and throwing': { keys: 'run 0.75, stop 0.2, use 0.1, wait 0.7, run 0.6, attack 0.1, wait 0.6', code: `g.box({ pos: [0, 0.3, 4.4], size: 0.5, body: 'dynamic', mass: 4, tag: 'crate' })` },
  },
}
const HEAD = 2, KNEES = [9, 10], LIMBS = [3, 4, 11, 12], most = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Plays such a scene and says what an animator would find fault with. */
async function watch(who, name, { keys, brings = '', code = '', hero = '', fast = 25, jerk = 2300 }, fps = 60) {
  const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { ${hero.includes('pos:') ? '' : 'pos: [0, 0], '}${hero ? hero + ', ' : ''}skills: true, control: true, camera: { mode: 'third', yaw: 0 } })\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ['wave', 'dance']`, tool: { quality: 'high' } }), { frames } = await film(s, keys, { fps }), found = [], moves = new Set(), size = s.g.state.hero.height / 1.8
  for (let k = Math.round(fps / 10) /* he has just been made */; k < frames.length; k++) {
    const [A, B, C] = [frames[k - 2], frames[k - 1], frames[k]].map((f) => f.joints), f = frames[k], v = most(LIMBS.map((j) => far(C[j].map((x, i) => x - C[0][i]), B[j].map((x, i) => x - B[0][i])) * fps)), a = most(C.map((c, j) => j === HEAD && who.startsWith('toy') ? 0 : Math.hypot(...[0, 1, 2].map((i) => A[j][i] - 2 * B[j][i] + c[i])) * 60 * fps)), low = f.on === 'ground' ? most(KNEES.map((j) => f.at[1] - C[j][1])) : 0; moves.add(f.move)
    if (v > fast || a > jerk || f.under > 0.01 || f.slip > 0.02 || low > 0.03 * size) found.push(`${who}, ${name}, ${f.t.toFixed(2)} s, ${f.move}${f.beat && ':' + f.beat}: hands and feet ${v.toFixed(0)} m/s, joints ${a.toFixed(0)} m/s2, a sole ${(f.under * 100).toFixed(1)} and a knee ${(low * 100).toFixed(1)} cm under the ground, a foot slips ${(f.slip * 100).toFixed(1)} cm`)
  }
  for (const m of brings.split(' ').filter(Boolean)) if (!moves.has(m)) found.push(`${who}, ${name}: he never comes to "${m}", but does ${[...moves].join(', ')}`)
  found.push(...s.errors(true)); await s.close(); return found
}
for (const [group, scenes] of Object.entries(SCENES)) test(`${group}: ${Object.keys(scenes).join(', ')}`, async () => { const found = []; for (const [name, o] of Object.entries(scenes)) found.push(...await watch('adventurer_f', name, o)); assert.deepEqual(found, []) })
test('the same on a quick screen, for a goblin and for a toy: a hop, off a roof, over an edge, a roll, a skid', async () => {
  const S = SCENES['jumps and landings'], pick = { 'a hop': S['a hop'], 'off a roof, on one knee': S['off a roof, on one knee'], 'up an edge': SCENES.edges['up an edge'], 'a roll': SCENES['low and quick']['a roll'], 'a skid': SCENES.going['a skid'] }, found = []
  for (const [name, all] of Object.entries(pick)) { const o = name === 'up an edge' ? { ...all, code: block(2.7) /* as high as they reach */ } : all; found.push(...await watch('adventurer_f', name, { ...all, fast: 30, jerk: 2600 }, 144), ...await watch('goblin', name, o), ...await watch('toy_knight', name, { ...o, fast: 40, jerk: 4000 /* arms as long as a hand, over an edge as high as he */ })) } assert.deepEqual(found, [])
})
test('bodies of another make: feet that point outwards, and not both alike; long legs, long arms', async () => {
  const pick = { 'turns at a walk': SCENES.going['turns at a walk'], 'a skid': SCENES.going['a skid'], 'a hop': SCENES['jumps and landings']['a hop'] }, found = []
  for (const who of ['toon_tiki', 'toon_teddy_hiphop', 'toon_pitcher_plant', 'real_brute']) for (const [name, o] of Object.entries(pick)) found.push(...await watch(who, name, { ...o, fast: 28 })); assert.deepEqual(found, [])
})
test('whoever turns at once by the rules goes round by and by in the picture, without joins too: realistic people, creatures, models of a game; nobody whom no player steers', async () => {
  const YOU = `{ pos: [0, 0], control: true, camera: { mode: 'third', yaw: 0 } }`, SELF = '{ pos: [0, 0] }', BOX = '(m) => { m.box(0.6, 1, 0.4).at(0, 0.8, 0); m.part("leg", [0, 0.5, 0], () => m.capsule(0.08, 0.4).at(0, 0.25, 0)) }'
  for (const [name, make] of [['realistic', (o) => `g.character('real_casual_f', ${o})`], ['creature', (o) => `g.creature('panda', ${o})`], ['own model', (o) => `g.model(${BOX}).put(${o})`]]) for (const played of [true, false]) {
    const s = await bare(`g.plane({ size: [200, 0, 200] }); g.state.it = ${make(played ? YOU : SELF)}`), { g } = s, it = g.state.it, seen = []
    for (let i = 0; i < 70; i++) {
      if (played) g.player.input.set({ dir: i < 36 ? { x: 0, z: 0.15 } : { x: 0, z: -0.15 } }); else if (i === 36) it.yaw += Math.PI
      await s.api.tick(1); s.frame(1 / 60, 1); it._ob.updateWorldMatrix(true, true); const e = it._ob.matrixWorld.elements; seen.push(Math.atan2(e[8], e[10]) * 180 / Math.PI)
    }
    const steps = seen.map((a, i) => i ? Math.abs(((a - seen[i - 1]) % 360 + 540) % 360 - 180) : 0), most = Math.max(...steps.slice(1)); assert.ok(Math.abs(Math.abs(seen.at(-1)) - 180) < 1, `${name}: he has turned about: ${seen.at(-1)}`)
    assert.ok(played ? most > 15 && most < 50 : most > 179, `${name}, ${played ? 'played' : 'by the game'}: ${most.toFixed(0)} degrees in one picture`); assert.deepEqual(s.errors(true), []); await s.close()
  }
})
