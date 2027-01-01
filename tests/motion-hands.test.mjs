// Hands: doors in passing, whatever g.use offers, things that are carried and thrown, crates, seats, work and gestures (sets/hands.ts, crates.ts,
// seats.ts, works.ts, char/carry.ts, world/level/doors.ts). The real engine without a page: rules in steps, and every picture worked out.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { bodyOf, film, yard } from '../tools/strip.mjs'

const cm = (x) => `${(x * 100).toFixed(1)} cm`, V = (x, z) => ({ x, z }), STEP = 1 / 60
/** Things to work on, with a part that moves: their game says how, or leaves it to be guessed. */
const THINGS = `const thing = (name: string, at: any, make: (m: any) => void, o: any) => { const e: any = g.model(make).put({ pos: at, name }); g.use(e, { run: () => { e.data.n = (e.data.n ?? 0) + 1; e.data.at = g.clock.tick }, ...o }); return e }
const M: any = g.state.make = {
  lever: (at: any, o = {}) => thing('lever', at, (m) => { m.paint('#6b6f78', 'metal'); m.box(0.3, 0.5, 0.26).at(0, 0.25, 0); m.part('arm', [0, 0.45, 0], () => { m.cylinder(0.022, 0.62).turn(-0.3, 0, 0).at(0, 0.74, -0.09) }) }, { label: 'Pull the lever', how: 'lever', ...o }),
  button: (at: any, o = {}) => thing('button', at, (m) => { m.paint('#6b6f78', 'metal'); m.box(0.3, 1.05, 0.24).at(0, 0.525, 0); m.part('button', [0, 1.05, 0], () => { m.cylinder(0.09, 0.07).at(0, 1.08, 0) }) }, { label: 'Press', how: 'button', ...o }),
  valve: (at: any, o = {}) => thing('valve', at, (m) => { m.paint('#596163', 'metal'); m.cylinder(0.08, 1).at(0, 0.5, 0); m.part('wheel', [0, 1.05, -0.2], () => { m.ring(0.23, 0.02).turn(Math.PI / 2).at(0, 1.05, -0.2) }) }, { label: 'Turn the valve', how: 'valve', ...o }),
  crank: (at: any, o = {}) => thing('winch', at, (m) => { m.paint('#6b6f78', 'metal'); m.box(0.26, 1.15, 0.2).at(0, 0.575, 0); m.part('crank', [0, 1, -0.12], () => { m.box(0.035, 0.24, 0.03).at(0, 1.09, -0.12); m.cylinder(0.022, 0.13).turn(Math.PI / 2).at(0, 1.19, -0.19) }) }, { label: 'Turn', how: 'crank', ...o }),
  gate: (at: any, o = {}) => thing('grille', at, (m) => { m.paint('#4a4d55', 'metal'); m.part('gate', [0, 0, 0], () => { for (let i = -3; i <= 3; i++) m.cylinder(0.028, 1.94).at(i * 0.24, 1.12, 0); for (const up of [0.16, 2.05]) m.box(1.6, 0.08, 0.07).at(0, up, 0) }) }, { label: 'Lift', how: 'gate', ...o }),
  drawer: (at: any, o = {}) => thing('desk', at, (m) => { m.paint('#a8773f', 'wood'); m.box(0.8, 0.9, 0.45).at(0, 0.45, 0.02); m.part('drawer', [0, 0.72, -0.2], () => { m.box(0.7, 0.22, 0.04).at(0, 0.72, -0.22) }) }, { label: 'Open the drawer', how: 'drawer', ...o }),
}; `
/** A lawn, somebody on it who is played, and the keys he gets. */
async function lawn(code = '', { who = 'adventurer_f', hero = '', slow = false } = {}) {
  const s = await bare(`g.plane({ size: [200, 0, 200], mat: 'olive' }); ${THINGS}; const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, skills: true, camera: { mode: 'third', yaw: 0 }, ${hero} }); ${code}`, { before: `import { guess } from 'geco/char/motion/knobs'`, config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact']`, tool: { quality: 'high' } })
  const { g } = s, h = g.state.hero, b = h.skills.by.b, moves = [], bones = []; h.on('move', (n) => { moves.push(n) }); h.model.traverse((o) => { if (o.isBone) bones.push(o) })
  const draw = () => { s.frame(STEP, 1); for (const o of bones) if (!Number.isFinite(o.quaternion.x + o.quaternion.w + o.position.y)) assert.fail(`${o.name} is nowhere in ${b.job.name || b.body.name}`) }
  return {
    s, g, h, b, moves, seen: h._look.seen, job: () => b.job.name, move: () => b.body.name,
    /** So many seconds with the stick there. pictures: every step is drawn too, and each hears of it. */
    async go(seconds, { dir = V(0, 0), press = [], hold = [], each, pictures = slow } = {}) { for (let i = 0, n = Math.round(seconds * 60); i < n; i++) { g.player.input.set({ dir, press: i ? [] : press, hold }); await s.tick(1); if (pictures || each) draw(); if (each?.(i) === false) return } },
    async put(x, z, yaw = 0) { g.player.input.set({ dir: V(0, 0), press: [], hold: [] }); h.vel.set(0, 0, 0); h.pos.set(x, 0, z); h.yaw = yaw; h._snap(); moves.length = 0; await s.tick(20); s.frame(STEP, 1) },
    async close(said = []) { assert.deepEqual(s.errors(), said); await s.close() },
  }
}

test('doors open in passing: from a walk to a sprint nobody loses a step, a hand is on the leaf, and it shuts behind him', async () => {
  for (const [look, size, hand] of [['wood', [1.2, 2.2], true], ['manor', [2.4, 2.3], true], ['office', [1, 2.1], true], ['glass', [1.2, 2.2], false]]) {
    const L = await lawn(`g.state.door = g.door({ at: [0, 8], look: '${look}', size: ${JSON.stringify(size)} }); for (const s of [-1, 1]) g.box({ pos: [s * (${size[0] / 2} + 2), 1.25, 8], size: [4, 2.5, 0.2], body: 'static' })`), { g, h, moves } = L, door = g.state.door
    for (const [push, sprint] of [[0.5, false], [0.75, false], [1, false], [1, true]]) {
      await L.put(0, 0); let before = 0, least = 99, on = 0; await L.go(7, { dir: V(0, push), hold: sprint ? ['sprint'] : [], each: () => { const v = Math.hypot(h.vel.x, h.vel.z); if (h.pos.z > 5 && h.pos.z < 6) before = Math.max(before, v); if (h.pos.z > 6 && h.pos.z < 9.5) least = Math.min(least, v); if (L.seen.held.handL || L.seen.held.handR) on++; return h.pos.z < 11 } })
      const what = `${look} at ${before.toFixed(1)} m/s`; assert.ok(h.pos.z > 10.9 && Math.abs(h.pos.x) < 0.3, `${what}: he is at ${h.pos.z.toFixed(1)}`); assert.ok(least > 0.97 * before, `${what}: he slows down to ${least.toFixed(2)}`); if (hand) { assert.ok(moves.includes('door'), `${what}: ${moves}`); assert.ok(on >= (sprint ? 3 : 5), `${what}: his hand is on it for ${on} pictures`) }
      await L.go(3); assert.ok(door.t === 0, `${what}: it stands open`)
    } await L.close()
  }
})

test('a door that waits: the button, a pull from the side to which it swings, a lock that rattles, and a shoulder at a sprint', async () => {
  const L = await lawn(`g.state.doors = { button: g.door({ at: [0, 8], auto: false }), pull: g.door({ at: [10, 8], auto: false, swing: -1 }), lock: g.door({ at: [20, 8], auto: false, lock: 'gold' }), shut: g.door({ at: [30, 8], auto: false }) }; const said: any = g.state.said = []; for (const [k, d] of Object.entries(g.state.doors) as any) for (const e of ['open', 'locked', 'burst']) d.on(e, () => said.push(k + ' ' + e))`), { g, h, moves } = L, { doors, said } = g.state
  await L.put(0, 6.6); await L.go(1.2, { dir: V(0, 1) }); assert.ok(h.pos.z < 7.8 && !doors.button.want, 'it does not open by itself'); await L.put(0, 6.9); await L.go(1, { press: ['interact'] }); assert.ok(moves.includes('door') && doors.button.isOpen); await L.go(1, { dir: V(0, 1) }); assert.ok(h.pos.z > 9)
  await L.put(10, 7); assert.ok(doors.pull.depth(h) > 0, 'it swings towards him'); await L.go(1.4, { press: ['interact'] }); assert.ok(doors.pull.isOpen); assert.ok(Math.hypot(h.pos.x - 10.6, h.pos.z - 8) > 0.9, 'he stands out of its way'); await L.go(1.2, { dir: V((10 - h.pos.x) * 0.5, 1) }); assert.ok(h.pos.z > 8.6, `he goes through: ${h.pos.z}`)
  await L.put(20, 7); await L.go(1, { press: ['interact'] }); assert.ok(said.includes('lock locked') && doors.lock.t === 0 && moves.includes('door')); doors.lock.unlock(); await L.go(1, { press: ['interact'] }); assert.ok(doors.lock.isOpen)
  await L.put(30, 0); let least = 99; await L.go(1.6, { dir: V(0, 1), hold: ['sprint'], each: () => { if (h.pos.z > 6) least = Math.min(least, h.vel.z) } }); assert.ok(moves.includes('burst') && said.includes('shut burst') && h.pos.z > 9 && least > 6.5, `${moves}, ${least}`); await L.close()
})

test('the next press shuts an open door: from past the end of its leaf, never through that, and on his own side of the wall; in a narrow passage and with two leaves as well', async () => {
  const L = await lawn(`g.state.doors = [0, 20, 40].map((x) => g.door({ at: [x, 8], auto: false, swing: 1, ...(x === 20 && { look: 'manor', size: [2.2, 2.2] }) })); for (const s of [-1, 1]) g.box({ pos: [40 + s * 0.85, 0.5, 9.6], size: [0.1, 1, 3], body: 'static' })`), { g, h } = L
  for (const [i, d] of g.state.doors.entries()) for (const z of [7, 7.8, 8.4, 9]) {
    await L.put(i * 20, 0); d.open(); await L.go(1); await L.put(i * 20, z, z < 8 ? 0 : Math.PI); let shut = 0, n = 0, through = 0
    await L.go(1.6, { press: ['interact'], each: () => { n++; if (!shut && d.t === 0) shut = n; const own = h.pos.x - i * 20, deep = h.pos.z - 8; if (d.t === 1 && i !== 1 && deep > 0.1 && deep < 1.1 && Math.abs(own - 0.68) < 0.1) through++ } })
    const say = `${['one leaf', 'two leaves', 'a passage'][i]}, from ${(z - 8).toFixed(1)} m: shut after ${(shut / 60).toFixed(2)} s, he is at ${(h.pos.x - i * 20).toFixed(2)}, ${(h.pos.z - 8).toFixed(2)}`; assert.ok(shut && shut < 80, say); assert.ok(z < 8 ? h.pos.z < 7.75 : h.pos.z > 8.3, say); assert.equal(through, 0, say)
  } await L.close()
})

test('how a thing is worked is guessed from its prompt, its name and its parts, and it answers when a hand is on it, no sooner and hardly later', async () => {
  const L = await lawn(`g.state.guess = guess; const box = (name: string, size: any) => g.box({ pos: [60, 1, 60], size, name }); g.state.t = { crate: box('crate', 0.8), man: g.character('ranger_m', { pos: [64, 60] }) }`), { g, h } = L, { guess, t } = g.state
  for (const [label, how] of Object.entries({ 'Pull the lever': 'lever', 'Turn the valve': 'valve', 'Wind it up': 'crank', Pump: 'pump', Unlock: 'key', 'Ring the bell': 'cord', 'Press the button': 'button', 'Call the lift': 'button', 'Open the drawer': 'drawer', 'Open the chest': 'chest', 'Open the hatch': 'chest', 'Open the gate': 'door', 'Lift the gate': 'gate', 'Read the note': 'read', 'Look at it': 'look', 'Take the key': 'key', 'Pick up': 'take', 'Put it down': 'put', Cook: 'work', 'Sit down': 'sit', Sleep: 'lie', Pray: 'kneel', Chop: 'chop', Mine: 'mine', Dig: 'dig', 'Water the flowers': 'pour', Hmm: 'touch' })) assert.equal(guess(t.crate, label), how, label)
  assert.equal(guess(t.man, 'Talk'), 'talk'); assert.equal(guess(t.man, 'Give him the letter'), 'give'); assert.equal(guess(t.man), 'talk')
  for (const [k, own] of [['lever', false], ['button', false], ['valve', false], ['drawer', false], ['lever', true], ['button', true]]) {
    // Two steps away, and within arm's length: there the reach is all that it takes.
    for (const [z, most] of [[1.3, 0.45], [0.75, 0.27]]) {
      const e = g.state.make[k]([0, 0, z], own ? {} : { how: undefined }); await L.put(0, 0); const t0 = g.clock.tick; let on; await L.go(1.6, { press: ['interact'], each: () => { if (e.data.at === g.clock.tick) on = L.seen.held.handL || L.seen.held.handR } })
      const after = (e.data.at - t0) / 60, say = `${k}${own ? ', told' : ''}, ${z} m off: ${after.toFixed(2)} s`; assert.equal(e.data.n, 1, `${say}: once`); assert.ok(on, `${say}: no hand is on it`); assert.ok(after < most, say); assert.ok(L.moves.includes(k), `${k}: ${L.moves}`); e.remove()
    }
  }
  // Pressed is pressed: also if a jump takes him away before his hand is there. Who hammers on the button uses it once more, and not twice more.
  const e = g.state.make.lever([0, 0, 1.6]); await L.put(0, 0); await L.go(0.07, { press: ['interact'] }); await L.go(1, { press: ['jump'] }); assert.equal(e.data.n, 1, 'a use, and a jump at once'); await L.put(0, 0); await L.go(0.12, { press: ['interact'] }); await L.go(1.4, { press: ['interact'] }); assert.equal(e.data.n, 2, 'pressed twice in a tenth of a second'); await L.close()
})

// "Hand over the letter" once did nothing at all: the prompt stood there, one pressed, and no error came.
test('whatever a prompt says, at a person and at a thing, what the game wants happens within a second of the press', async () => {
  const SAY = ['Talk', 'Trade', 'Knock', 'Unlock it', 'Turn the valve', 'Wind the crank', 'Pump', 'Ring the bell', 'Pull the lever', 'Open the drawer', 'Open the chest', 'Raise the gate', 'Enter', 'Press the button', 'Lie down', 'Sit', 'Read the letter', 'Look', 'Take the letter', 'Harvest', 'Chop', 'Mine', 'Dig', 'Hammer', 'Sweep', 'Water', 'Plant', 'Give the letter', 'Hand over the letter', 'Hand him the key', 'Feed', 'Put it down', 'Open', 'Cook', 'Search', 'Heal', 'Eat', 'Drink', 'Lean on it', 'Kneel', 'Push', 'Follow me', 'Wake', 'Help him up', 'Revive']
  const l = await lawn(`g.state.did = {}; ${JSON.stringify(SAY)}.forEach((label, i) => { for (const [k, e] of [['person', g.character('villager_f_2', { pos: [i * 4 - 90, 1.7], rot: Math.PI })], ['thing', g.box({ pos: [i * 4 - 90, 0.4, 31.7], size: [0.7, 0.8, 0.5] })]] as const) g.use(e, { label, run: () => { g.state.did[label + ', ' + k] ??= g.clock.tick } }) })`), late = []
  for (const [i, label] of SAY.entries()) for (const [k, z] of [['person', 0.55], ['thing', 30.6]]) { await l.put(i * 4 - 90, z); const from = l.g.clock.tick; await l.go(1, { press: ['interact'] }); const at = l.g.state.did[`${label}, ${k}`]; if (!(at - from <= 60)) late.push(`${label}, ${k}`) }
  await l.close()
  // What takes two: each begins with somebody else, for the one before is still in his arms. It may take a quarter of a second longer: whoever throws somebody over his shoulder steps up, seizes and swings him, and the game hears of it when he lands.
  for (const label of ['Hug', 'High five', 'Shake hands', 'Carry him', 'Lead the way', 'Take her hand', 'Pet', 'Boost', 'Leg up', 'Tackle', 'Throw']) { const m = await lawn(`g.use(g.character('villager_f_2', { pos: [0, 1.7], rot: Math.PI }), { label: '${label}', run: () => { g.state.did ??= g.clock.tick } })`); await m.put(0, 0.55); const from = m.g.clock.tick; await m.go(1.25, { press: ['interact'] }); if (!(m.g.state.did - from <= 75)) late.push(`${label}, with somebody`); await m.close() }
  assert.deepEqual(late, [])
})
test('whoever wears a cape is searched, helped and talked to like anybody else', async () => {
  const SAY = ['Search', 'Help', 'Examine', 'Talk', 'Wake'], l = await lawn(`g.state.did = {}; ${JSON.stringify(SAY)}.forEach((label, i) => g.use(g.character('adventurer_f', { pos: [i * 4, 1.7], rot: Math.PI }), { label, run: () => { g.state.did[label] = true } }))`)
  for (const i of SAY.keys()) { await l.put(i * 4, 0.55); await l.go(1, { press: ['interact'] }) } assert.deepEqual(Object.keys(l.g.state.did), SAY); await l.close()
})
test('the button says what the next press does: Close at a door or a drawer that is open, and whatever a game says by a function', async () => {
  const L = await lawn(`const S: any = g.state; S.said = []; g.on('usable', (_: any, u: any) => { if (u) S.said.push(u.label) }); g.door({ at: [0, 8], auto: false }); M.drawer([20, 0, 1.1], { label: 'Open' }); M.lever([40, 0, 1.1], { label: () => S.on ? 'Lights off' : 'Lights on', run: () => { S.on = !S.on } })`), { said } = L.g.state
  for (const [x, z, shut, open] of [[0, 7, 'Open', 'Close'], [20, 0, 'Open', 'Close'], [40, 0, 'Lights on', 'Lights off']]) { said.length = 0; await L.put(x, z); for (let i = 0; i < 3; i++) await L.go(1.5, { press: ['interact'] }); assert.deepEqual(said, [shut, open, shut, open]) }
  await L.close()
})

test('in passing the nearer hand slaps it: at once, without a lost step, and its part goes all the way; who walks makes haste, who presses too late turns back to it; hammering on the button is answered again and again', async () => {
  const L = await lawn(), { g, h, b } = L
  for (const k of ['lever', 'button']) for (const [push, sprint] of [[0.5, false], [1, false], [1, true]]) for (const aside of [0.6, 0.85, 1.1]) for (const before of [1.2, 0.5, 0, -0.2]) {
    const late = before <= (sprint ? 0.5 : 0) /* before his arm is out he is past it: he brakes for it, and turns back */; if (before <= 0 && aside > 1) continue
    const e = g.state.make[k]([aside, 0, 6]), part = e.object.getObjectByName(k === 'lever' ? 'arm' : 'button'), q = part.quaternion.clone(), y = part.position.y; await L.put(0, 0); let t0 = 0, least = 99, far = 0, near = 99
    await L.go(8, { dir: V(0, push), hold: sprint ? ['sprint'] : [], each: () => { if (t0) { least = Math.min(least, h.pacing); far = Math.max(far, part.quaternion.angleTo(q), y - part.position.y); if (e.data.at === g.clock.tick) near = Math.hypot(e.pos.x - h.pos.x, e.pos.z - h.pos.z) } return h.pos.z < 6 - before } })
    t0 = g.clock.tick; const fast = h.pacing; await L.go(1, { dir: V(0, push), hold: sprint ? ['sprint'] : [], press: ['interact'], each: () => { least = Math.min(least, h.pacing); far = Math.max(far, part.quaternion.angleTo(q), y - part.position.y); if (e.data.at === g.clock.tick) near = Math.hypot(e.pos.x - h.pos.x, e.pos.z - h.pos.z) } })
    const after = (e.data.at - t0) / 60, say = `${k} at ${fast.toFixed(1)} m/s, ${aside} m aside, pressed ${before} m before it: after ${after.toFixed(2)} s, ${near.toFixed(2)} m off, least ${least.toFixed(1)} m/s, moved ${far.toFixed(2)}`
    assert.equal(e.data.n, 1, say); assert.ok(near < 1.15, say); assert.ok(after < (late ? sprint ? 0.65 : 0.45 : push < 1 ? 0.35 : 0.3), say); assert.ok(late || least > (aside > 1 ? 0.35 /* he has to turn to it */ : 0.8) * fast, say); assert.ok(far > (k === 'lever' ? 0.5 : 0.03), say); e.remove()
  }
  // Ten presses in two seconds.
  for (const [k, least] of [['lever', 5], ['button', 8]]) { const e = g.state.make[k]([0, 0, 1]); await L.put(0, 0); let on = 0, all = 0; await L.go(0.3, { press: ['interact'] }); for (let i = 0; i < 9; i++) await L.go(0.2, { press: ['interact'], each: () => { all++; if (h._look.limbs.hands.some((x) => x.grip && x.t > x.way && x.lack < 0.03 /* as a lever springs back past its place his arm is 2 cm short of it */)) on++ } }); assert.ok(e.data.n >= least && e.data.n <= 10, `${k}: ${e.data.n} answers`); assert.ok(on > 0.95 * all, `${k}: his hand stays on it for ${on} of ${all}`); await L.go(0.6); e.remove() }
  await L.close()
})

test('what he picks up he does not kick away, however fast he comes: it stops him, and goes up only in his hands', async () => {
  const L = await lawn(`const it = (size: number, mass: number, ball = false) => { const e: any = ball ? g.ball({ pos: [0, size, 60], r: size, mass, body: 'dynamic' }) : g.box({ pos: [0, size / 2, 60], size, mass, body: 'dynamic' }); g.carry(e); return e }; g.state.all = { ball: it(0.15, 3, true), box: it(0.5, 12), big: it(0.88, 24) }`), { g, h, b } = L
  for (const [k, e] of Object.entries(g.state.all)) for (const [sprint, held] of [[false, false], [false, true], [true, true]]) for (const before of [1.4, 0.8]) {
    e.pos.set(0, k === 'ball' ? 0.15 : e.scale.y * (k === 'box' ? 0.25 : 0.44), 5); e.vel.set(0, 0, 0); e.quat.identity(); await L.put(0, 0); const hold = sprint ? ['sprint'] : [], at = e.pos.clone(); await L.go(3, { dir: V(0, 1), hold, each: () => h.pos.z < 5 - before }); let up = 0, away = 0, on = false; const t0 = g.clock.tick
    await L.go(1.1, { dir: V(0, held ? 1 : 0), hold, press: ['interact'], each: () => { if (up) return; if (b.load) { up = (g.clock.tick - t0) / 60; on = b.load.limbs.every((l) => L.seen.held[l]) } else away = Math.max(away, Math.hypot(e.pos.x - at.x, e.pos.z - at.z)) } })
    const say = `${k}, ${sprint ? 'sprint' : 'run'}${held ? ', stick held' : ''}, pressed ${before} m before it: up after ${up.toFixed(2)} s, pushed ${cm(away)}`; assert.ok(b.load?.e === e, `${say}: he does not have it`); assert.ok(on, `${say}: not in his hands`); assert.ok(away < 0.06 && up < 0.62, say); await L.go(0.7, { press: ['crouch'] }); assert.ok(!b.load)
  } await L.close()
})

test('a press after he has run into it is not too late: it slows down as he does and is in his hands, however it lies by then', async () => {
  const L = await lawn(`const it = (size: number, mass: number, ball = false) => { const e: any = ball ? g.ball({ pos: [0, size, 60], r: size, mass, body: 'dynamic' }) : g.box({ pos: [0, size / 2, 60], size, mass, body: 'dynamic' }); g.carry(e); return e }; g.state.all = { ball: it(0.15, 3, true), box: it(0.5, 12), big: it(0.88, 24) }; g.state.tall = g.box({ pos: [0, 0.35, 64], size: [0.3, 0.7, 0.4], mass: 8, body: 'dynamic' }); g.carry(g.state.tall)`), { g, h, b } = L, half = { ball: 0.15, box: 0.25, big: 0.44 }
  for (const [k, e] of Object.entries(g.state.all)) for (const [push, sprint] of [[0.5, false], [1, false], [1, true]]) for (const late of [2, 7, 16]) {
    e.pos.set(0, half[k], 6); e.vel.set(0, 0, 0); e.quat.identity(); await L.put(0, 0); const o = { dir: V(0, push), hold: sprint ? ['sprint'] : [] }; await L.go(6, { ...o, each: () => e.pos.z - h.pos.z > half[k] + h.radius + 0.02 }); await L.go(late / 60, o); let up = 0; const t0 = g.clock.tick
    await L.go(1.6, { ...o, press: ['interact'], each: () => { if (b.load) up = (g.clock.tick - t0) / 60; return !up } }); assert.ok(up && up < (sprint ? 1.25 /* he has run past it by then, and turns back */ : 0.6), `${k}, push ${push}${sprint ? ', sprint' : ''}, pressed ${late} steps after he touched it: up after ${up.toFixed(2)} s, he does ${L.move()} ${L.job()}`); await L.go(0.7, { press: ['crouch'] })
  }
  // On its side, upside down, rolled half round: he takes it as it lies, and that side stays up.
  const Q = h.quat.constructor, P = h.pos.constructor, up = new P(0, 1, 0)
  for (const [e, x, z, high] of [[g.state.all.box, 1, 0, 0.25], [g.state.all.box, 0, 1, 0.25], [g.state.all.big, 1, 1, 0.44], [g.state.all.ball, 1, 0, 0.15], [g.state.all.ball, 2, 0, 0.15], [g.state.tall, 1, 0, 0.2], [g.state.tall, 0, 1, 0.15]]) {
    for (const [i, o] of [...Object.values(g.state.all), g.state.tall].entries()) o.pos.set(3 * i, 0.5, 60); e.vel.set(0, 0, 0); e.quat.setFromAxisAngle(up, 0.4).multiply(new Q().setFromAxisAngle(new P(1, 0, 0), x * Math.PI / 2)).multiply(new Q().setFromAxisAngle(new P(0, 0, 1), z * Math.PI / 2)); e._yaw = null; e.pos.set(0, high, 2); await L.put(0, 0.95); const side = up.clone().applyQuaternion(e.quat.clone().invert())
    await L.go(0.9, { press: ['interact'], pictures: true }); const say = `${Object.keys(g.state.all).find((k) => g.state.all[k] === e) ?? 'tall'} turned ${x} and ${z} quarters`; assert.ok(b.load?.e === e, `${say}: he does not have it`); assert.ok(b.load.limbs.every((l) => L.seen.held[l]), `${say}: not in his hands`); assert.ok(e === g.state.all.ball || side.applyQuaternion(e.quat).y > 0.98, `${say}: it has turned over`); await L.go(0.7, { press: ['crouch'] })
  } await L.close()
})

test('what his hands do beside it leaves alone what his body goes by, and is over as soon as that needs them', async () => {
  const L = await lawn(`g.state.low = g.model((m) => { m.paint('#8a6a44'); m.box(0.6, 0.9, 0.6).at(0, 0.45, 0) }).put({ pos: [0, 6], body: 'static' }); g.use(g.state.low, { label: 'Chop', how: 'chop', run: () => {} }); g.state.bed = g.box({ pos: [20, 0.25, 6], size: [1, 0.5, 2], body: 'static' }); g.use(g.state.bed, { label: 'Sleep', how: 'lie', run: () => {} })`), { g, h, b } = L, { low, bed } = g.state
  // [use] and a moment later [jump]: he vaults over it, and comes down.
  for (const push of [0.4, 0.62, 1]) for (const gap of [0.02, 0.05, 0.1]) { await L.put(0, 3); await L.go(5, { dir: V(0, push), each: () => h.pos.z < 4.5 }); await L.go(gap, { dir: V(0, push), press: ['interact'] }); await L.go(1.6, { dir: V(0, push), press: ['jump'] }); assert.ok(L.move() !== 'vault', `push ${push}, ${gap} s later: he is still at it`); const z = h.pos.z; await L.go(0.6, { dir: V(0, -1) }); assert.ok(h.pos.z < z - 1, `push ${push}, ${gap} s later: the stick does nothing`) }
  // To bed at a run and at a sprint, which takes him over it: wherever he ends, he is somewhere, and gets away from there.
  for (const hold of [[], ['sprint']]) for (const before of [2, 1.6, 1.2, 0.7]) {
    await L.put(20.2, 0); await L.go(3, { dir: V(0, 1), hold, each: () => h.pos.z < 5 - before }); await L.go(1.8, { dir: V(0, 1), hold, press: ['interact'], each: (i) => i < 6 || L.move() !== 'lying' }); const say = `${hold[0] ?? 'run'} to bed from ${before} m`, lies = L.move() === 'lying'; assert.ok(Number.isFinite(h.pos.x + h.pos.z), `${say}: he is nowhere`)
    if (!hold.length) assert.ok(lies, `${say}: ${L.move()}`); await L.go(1.2); const x = h.pos.x; await L.go(1.8, { dir: V(1, 0) }); assert.ok(h.pos.x > x + 1, `${say}: he does not get away, ${L.move()}`)
  }
  const own = ['stick', 'dust', 'mark', 'span', 'brim', 'due', 'climbs', 'host'], ways = ['from', 'to', 'out', 'along', 'hostAt']
  for (const how of ['touch', 'button', 'lever', 'valve', 'crank', 'pump', 'key', 'cord', 'plate', 'drawer', 'chest', 'gate', 'take', 'put', 'work', 'read', 'look', 'knock', 'talk', 'chop', 'mine', 'hammer', 'dig', 'sweep', 'pour', 'plant', 'pluck', 'eat', 'drink', 'give', 'wave', 'point', 'beckon', 'sit', 'lie', 'lean', 'kneel']) {
    await L.put(0, 4.7); const to = how === 'lie' || how === 'sit' ? bed : low, were = own.map((k, i) => typeof b[k] === 'number' ? (b[k] = 0.125 * (i + 1)) : b[k]), at = ways.map((k) => b[k].clone()); void h.do(how, to); let begun = false
    await L.go(1.2, { each: () => { if (L.move() !== 'go') return false; begun ||= !!L.job(); assert.ok(!b.work || b.work.e === to, `${how}: he works on another thing than he was told`); for (const [i, k] of own.entries()) assert.ok(b[k] === were[i], `${how} writes ${k} of his body`); for (const [i, k] of ways.entries()) assert.ok(b[k].equals(at[i]), `${how} writes ${k} of his body`) } }); assert.ok(begun, how); await L.go(0.5, { dir: V(0, -1) })
  } await L.close()
})

test('with a post between him and the thing he goes round to where he can stand; nobody walks on the spot', async () => {
  const L = await lawn(`g.box({ pos: [-0.45, 1.5, 6], size: [0.16, 3, 0.16], body: 'static' }); for (const s of [-1, 1]) g.box({ pos: [20, 1.5, 6 + s * 1.1], size: [0.4, 3, 0.5], body: 'static' })`), { g, h } = L
  const button = g.state.make.button([0, 0, 6]), gate = g.state.make.gate([20, 0, 6]); gate.yaw = Math.PI / 2; g.box({ pos: [0, 0.45, 6], size: [0.32, 0.9, 0.26], body: 'static' })
  for (const [e, x, z, yaw, most] of [[button, -0.95, 6, Math.PI / 2, 0.7], [button, 0.8, 6, -Math.PI / 2, 0.45], [button, 0.85, 6.1, -Math.PI / 2, 0.45], [gate, 20, 4.3, 0, 1.1], [gate, 20.1, 7.7, Math.PI, 1.1]]) {
    await L.put(x, z, yaw); const was = h.pos.clone(), from = h.pos.clone(), t0 = g.clock.tick, n = e.data.n ?? 0; let way = 0, on = false; await L.go(1.6, { press: ['interact'], each: () => { if ((e.data.n ?? 0) > n) { on ||= !!(L.seen.held.handL || L.seen.held.handR); return !on && g.clock.tick < e.data.at + 16 /* he has to get down to it */ } way += h.pos.distanceTo(was); was.copy(h.pos) } })
    const after = (e.data.at - t0) / 60, say = `${e.name} from ${x}, ${z}: after ${after.toFixed(2)} s, ${way.toFixed(2)} m walked to come ${h.pos.distanceTo(from).toFixed(2)} m`; assert.equal(e.data.n, n + 1, say); assert.ok(on, `${say}: no hand is on it`); assert.ok(after < most && way < h.pos.distanceTo(from) * 1.7 + 0.2, say); await L.go(0.6)
  } await L.close()
})

test('nobody is led over an edge: to what lies or drifts beyond it he goes as far as the ground does, and no step further; down a low step he goes', async () => {
  const l = await lawn(`g.box({ pos: [0, 4, 10], size: [6, 0.4, 6], body: 'static' }); const at = (z: number, y = 4.2, v = 0) => { const e: any = g.box({ pos: [0, y + 0.2, z], size: 0.4, body: 'kinematic' }); g.use(e, { label: 'Take', r: 4, run: () => { e.data.n = 1 } }); if (v) g.update((dt) => { e.pos.z += v * dt }); return e }; g.state.at = at`), { h, g } = l
  for (const [z, v] of [[14, 0], [13.6, 0.8]]) { const e = g.state.at(z, 4.2, v); h.pos.set(0, 4.21, 11); h._snap(); await l.go(0.3); await l.go(2.5, { press: ['interact'] }); assert.ok(h.pos.y > 4.1 && h.pos.z < 13, `he stands at ${h.pos.toArray().map((x) => x.toFixed(2))}`); assert.ok(h.pos.z > 12.7, `right at the edge: ${h.pos.z}`); assert.ok(e.data.n, 'and takes it'); e.remove(); await l.go(0.2) }
  g.box({ pos: [0, 0.2, -5], size: [4, 0.4, 4], body: 'static' }); const e = g.state.at(-1.6, 0); h.pos.set(0, 0.41, -4.2); h.yaw = 0; h._snap(); await l.go(0.3); await l.go(2.5, { press: ['interact'] }); assert.ok(h.pos.z > -2.6 && e.data.n, `down a step to what lies there: ${h.pos.z}`); await l.close()
})

test('pressed in a leap, a box is picked up once he is down, or let be; his arm points at nothing that he leaves behind', async () => {
  const L = await lawn(`const e: any = g.state.box = g.box({ pos: [0, 0.44, 60], size: 0.88, mass: 24, body: 'dynamic' }); g.carry(e)`), { g, h, b } = L, e = g.state.box
  for (const [x, before] of [[1.2, 1.6], [0.6, 0.4], [1.4, 0]]) {
    e.pos.set(x, 0.44, 6); e.vel.set(0, 0, 0); e.quat.identity(); await L.put(0, 0); let at = 0, idle = 0, slow = 0; await L.go(3, { dir: V(0, 1), each: () => h.pos.z < 6 - before - 1.2 }); await L.go(3, { dir: V(0, 1), press: ['jump'], hold: ['jump'], each: () => h.pos.z < 6 - before })
    assert.ok(!h.grounded); await L.go(1.6, { dir: V(0, 1), press: ['interact'], each: (i) => { if (b.load && !at) at = i / 60; if (b.job.name === 'lift' && h.grounded) { if (h.pacing < 0.8) slow++; if (b.work.out >= 0 && h.pos.distanceTo(e.pos) > 2.2) idle++ } } })
    const say = `${x} m aside, pressed ${before} m before it: he has it after ${at.toFixed(2)} s, stood ${(slow / 60).toFixed(2)} s, reached for what is far off for ${(idle / 60).toFixed(2)} s`; assert.ok(b.load ? at < 1.6 /* half a second of it in the air, and then he has to brake and turn back */ : b.job.name !== 'lift', say); assert.ok(slow < 32 && idle < 3, say); if (b.load) await L.go(0.7, { press: ['crouch'] })
  } await L.close()
})

test('no leaf goes through anybody: with the stick held against a door that he pulls he steps aside and goes in, and one that shuts waits for whoever stands there', async () => {
  const L = await lawn(`g.state.doors = [1.2, 2.2].map((w, i) => { for (const k of [-1, 1]) g.box({ pos: [i * 12 + k * (w / 2 + 2), 1.25, 8], size: [4, 2.5, 0.2], body: 'static' }); return g.door({ at: [i * 12, 8], look: 'wood', auto: false, swing: -1, size: [w, 2.2] }) }); g.state.far = g.door({ at: [24, 8], look: 'wood', auto: false, seconds: 0.3 }); for (const k of [-1, 1]) g.box({ pos: [24 + k * 2.6, 1.25, 8], size: [4, 2.5, 0.2], body: 'static' })`), { g, h } = L, m = h._ob.matrixWorld.clone(), p = h.pos.clone()
  /** Metres that his middle, as wide as his chest is deep, is in a leaf. */
  const within = (d) => { let deep = 0; for (const l of d.leaves) { d._leaf(l, true, m).invert(); p.copy(h._ob.position).applyMatrix4(m); const [a, z] = d._span(l), x = Math.max(Math.min(a, z) - p.x, p.x - Math.max(a, z), 0); deep = Math.max(deep, 0.16 - Math.hypot(x, p.z)) } return deep }
  for (const [i, d] of g.state.doors.entries()) for (const before of [0.45, 1.3]) {
    await L.put(i * 12, 4.5); await L.go(3, { dir: V(0, 1), each: (n) => h.pos.z < 8 - before && n < 90 }); let deep = 0, t = 0; await L.go(1.6, { dir: V(0, 1), press: ['interact'], each: () => { t += STEP; deep = Math.max(deep, within(d)); return h.pos.z < 8.6 } })
    assert.ok(h.pos.z > 8.5 && t < 1.15, `door ${i}, pressed ${before} m before it: he is at ${h.pos.z.toFixed(2)} after ${t.toFixed(2)} s`); assert.ok(deep <= 0, `door ${i}: ${cm(deep)} of him in the leaf`); await L.put(i * 12, 2); d.close(); await L.go(1.2); assert.equal(d.t, 0)
  }
  const [d] = g.state.doors; d.open(); await L.go(0.8); await L.put(0, 8); d.close(); let deep = 0; await L.go(2, { each: () => { deep = Math.max(deep, within(d)) } }); assert.ok(deep <= 0 && d.t > 0.1 && Math.hypot(h.pos.x, h.pos.z - 8) < 0.1, `he stands in the doorway: open ${d.t}, ${cm(deep)} in the leaf`); await L.go(0.6, { dir: V(0, 1) }); await L.go(1.4); assert.equal(d.t, 0, 'and then it shuts')
  // Opened from afar as he runs up to it: it swings away from him, and is open in time.
  const { far } = g.state; await L.put(24, 1); let least = 99; await L.go(1.8, { dir: V(0, 1), each: () => { if (!far.want && h.pos.z > 6.3) far.open(); if (h.pos.z > 5) least = Math.min(least, h.pacing); assert.ok(within(far) <= 0, 'the leaf is in him') } }); assert.ok(h.pos.z > 9.5 && least > 5.2, `${h.pos.z.toFixed(1)}, least ${least.toFixed(1)}`); await L.close()
})

test('a pickup removed on use meets the hand on time and the hand stays above the floor', async () => {
  for (const [who, fps] of [['adventurer_f', 60], ['toy_knight', 30], ['toy_knight', 144], ['goblin', 144]]) {
    const L = await lawn(`
      const key = g.model(m => { m.paint('#ffcc22'); m.ring(0.05, 0.014).turn(Math.PI / 2).at(0, 0.05, 0); m.cylinder(0.012, 0.16).at(0, -0.06, 0) }).put({ pos: [0.12, 1.3, 0.66] })
      g.state.count = 0
      g.use(key, { label: 'Take the key', run() { g.state.count++; g.state.when = g.clock.tick; key.pos.y -= 9 } })
    `, { who })
    const { g, h } = L
    await L.put(0, 0)
    const start = g.clock.tick, pose = h._look, hand = pose.limbs.hands
    let last, reach, met, released = false, speed = 0, low = 9
    await film(L.s, 'use, wait 0.9', { fps, take: (f) => {
      const at = f.joints[0], wrists = [3, 4].map((k) => f.joints[k].map((x, i) => x - at[i]))
      if (last) for (let j = 0; j < 2; j++) speed = Math.max(speed, fps * Math.hypot(...wrists[j].map((x, i) => x - last[j][i])))
      last = wrists; low = Math.min(low, f.joints[3][1], f.joints[4][1])
      const palm = hand.find((x) => x.grip)
      if (palm && !g.state.count) reach = palm.at.clone().applyMatrix4(h.pivot.matrixWorld)
      if (g.state.count && met === undefined) {
        const point = palm?.felt.clone().applyQuaternion(palm.drawn).add(palm.wrist).applyMatrix4(h.pivot.matrixWorld)
        met = point && reach ? point.distanceTo(reach) : Infinity
      }
      if (g.state.count && !palm && g.clock.tick - g.state.when <= 4) released = true
      return false
    } })
    const elapsed = g.state.when - start, say = JSON.stringify({ who, fps, elapsed, met, released, speed, low })
    assert.equal(g.state.count, 1, say)
    // It goes when the hand is there, not by the clock: short legs have a step more to go.
    assert.ok(elapsed > 0 && elapsed <= (who === 'goblin' ? 22 : 18) && met < 0.015 && released && speed < 25 && low > 0.05, say)
    await L.close()
  }
})

test('hands are on what they work: people of six kinds and a toy, on things that stand and on one that drives along', async () => {
  for (const who of ['adventurer_f', 'adventurer_m', 'goblin', 'knight_dark', 'knight_m', 'ranger_f', 'toy_knight']) {
    const L = await lawn(`const cart = g.state.cart = g.box({ pos: [20, 0.1, 0], size: [5, 0.2, 5], body: 'kinematic' }); let on = false; g.state.drive = () => { on = true }; cart.update = (dt) => { if (on) cart.pos.x += dt * 1.5 }`, { who }), { g, h, b } = L
    for (const k of ['lever', 'button', 'valve', 'drawer', 'crank', 'gate']) {
      const e = g.state.make[k]([0, 0, 1.15]); await L.put(0, 0); let on = 0, all = 0, fast = 0, was; const least = (who === 'toy_knight' ? { valve: 0.64 } : { lever: 0.66, crank: 0.7, gate: 0.7 })[k] ?? 0.88
      await L.go(2, { press: ['interact'], each: (i) => { const { held } = L.seen, l = b.job; if (l.name === k && l.beat !== 'reach' && b.work?.limbs.length) { all++; if (held.handL || held.handR) on++ } const p = ['left', 'right'].map((n) => h.part(n).clone().sub(h.pos)); if (was && i > 1) fast = Math.max(fast, ...p.map((v, j) => v.distanceTo(was[j]) * 60)); was = p } })
      assert.ok(all > 5 && on >= least * all, `${who} has his hand on the ${k} for ${on} of ${all} pictures`); assert.ok(fast < 16, `${who}, ${k}: a hand goes ${fast.toFixed(1)} m/s`); e.remove()
    }
    // On a cart that drives off while he turns a wheel on it.
    if (who === 'adventurer_f') { const e = g.state.make.button([20, 0.2, 1]); g.state.cart.add?.(e); await L.put(20, 0); h.pos.y = 0.2; h._snap(); await L.go(0.3); assert.ok(h.grounded) } await L.close()
  }
})

test('the lid swings away from both palms and the drawer follows the hand, on either axis of the model', async () => {
  const L = await lawn(`
    g.state.open = (lid: boolean, across: boolean) => {
      const how = lid ? 'chest' : 'drawer', part = lid ? 'lid' : 'drawer'
      const e = thing(how, [0, 0, 1.12], (m: any) => {
        const offset = lid ? 0.28 : -0.22, y = lid ? 0.45 : 0.86
        m.part(part, across ? [offset, y, 0] : [0, y, offset], () => {
          m.paint('#ad7332', 'wood')
          const d = lid ? 0.6 : 0.04, face = lid ? 0 : -0.24
          m.box(across ? d : 1, 0.2, across ? 1 : d).at(across ? face : 0, lid ? 0.55 : y, across ? 0 : face)
        })
      }, { label: 'Open', how })
      if (across) e.yaw = -Math.PI / 2
      return e
    }`)
  for (const across of [false, true]) for (const lid of [true, false]) {
    const e = L.g.state.open(lid, across), part = e.object.getObjectByName(lid ? 'lid' : 'drawer'), axis = across ? 'x' : 'z'
    const before = part.position[axis], name = (lid ? 'lid' : 'drawer') + ' along ' + axis
    await L.put(0.15, 0)
    let held = 0, active = 0
    await L.go(1.8, { press: ['interact'], each: () => {
      if (!L.b.work?.limbs.length || L.b.job.beat === 'reach') return
      active++
      const { handL, handR } = L.seen.held
      if (lid ? handL && handR : handL || handR) held++
    } })
    assert.equal(e.data.n, 1, name)
    if (lid) {
      const front = L.h.pos.clone().set(0, 0, 0); front[axis] = -0.56
      assert.ok(front.applyQuaternion(part.quaternion).y > 0.5, name)
    } else assert.ok(part.position[axis] < before - 0.3, name)
    assert.ok(active > 8 && held >= 0.88 * active, `${name}: hands on for ${held} of ${active} frames`)
    e.remove()
  }
  await L.close()
})

test('the object stays against the right number of hands, clear of his face, from pickup through the windup', async () => {
  const { s } = await yard('carry'), { g } = s, h = g.player.entity, v = h.pos.clone()
  let done = false, ball = 0, crate = 0, passes = 0
  g.state.yard.show('carry').then(() => { done = true })
  for (let i = 0; !done && i < 480; i++) {
    await s.tick(1); s.frame(STEP, 0)
    const load = h.cues.now.load
    if (!load) continue
    const one = load.hold === 'one', { _ob: ob } = load.e, inverse = ob.quaternion.clone().invert()
    if (one) ball++
    else crate++
    if (h.cues.now.job?.name === 'toss') passes++
    // The actual skin in the space of the moving object. A wrist at its target alone can hide a gap.
    const near = [Infinity, Infinity, Infinity]
    for (const { P, part } of bodyOf(h)) for (let j = 0; j < part.length; j++) {
      const k = part[j] - 2
      if (k < 0 || k > 2) continue
      v.fromArray(P, j * 3).add(h._ob.position).sub(ob.position).applyQuaternion(inverse)
      const d = one ? v.length() - 0.15 : Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) - 0.25
      near[k] = Math.min(near[k], d)
    }
    assert.ok(near[2] > 0.02, `${load.hold} passes through his face at ${i}`)
    for (const limb of load.limbs) {
      const gap = near[limb === 'handL' ? 0 : 1], hand = h._look.limbs.all[limb]
      assert.ok(gap < 0.018 && gap > -0.055 && hand.lack < 0.045, `${load.hold} ${limb} at ${i} skin ${cm(gap)} hold ${cm(hand.lack)}`)
    }
  }
  assert.ok(done && ball > 40 && crate > 70 && passes >= 20)
  assert.deepEqual(s.errors(true), [])
  await s.close()
})

test('both hands support the load as it goes up over his head and back down to the floor', async () => {
  const L = await lawn(`const e = g.box({ pos: [0, 0.46, 1.15], size: [0.8, 0.9, 0.7], mass: 20, body: 'dynamic' }); g.carry(e); g.state.e = e`)
  const { h, b, g } = L, { e } = g.state, v = h.pos.clone()
  let high = 0, on = 0, down = 0
  const each = () => {
    if (!b.load) return
    const ob = e._ob, inverse = ob.quaternion.clone().invert()
    if (ob.position.y > h.height + 0.36) high++
    if (b.job.name === 'set_down') down++
    if (h._look.limbs.hands.every((a) => a.held)) on++
    for (const { P, part } of bodyOf(h)) for (let i = 0; i < part.length; i++) if (part[i] === 4) {
      v.fromArray(P, i * 3).add(h._ob.position).sub(ob.position).applyQuaternion(inverse)
      assert.ok(Math.abs(v.x) > 0.395 || Math.abs(v.y) > 0.445 || Math.abs(v.z) > 0.345, `head in box on step ${g.clock.tick}`)
    }
  }
  await L.put(0, 0)
  await L.go(1.4, { press: ['interact'], each })
  await L.go(0.6, { press: ['crouch'], each })
  assert.ok(high > 18 && down >= 18 && on > 50 && !b.load && e.pos.y < 0.46, `high ${high} down ${down} held ${on}`)
  await L.close()
})

test('the crate turns with him through a reversal, including a throw while braking', async () => {
  const L = await lawn(`const e = g.box({ pos: [0, 0.26, 1.15], size: 0.5, mass: 10, body: 'dynamic' }); g.carry(e); g.state.e = e`)
  const { h, b, g } = L, { e } = g.state
  for (const end of ['back+run 0.6, left+run 0.5, right+run 0.46', 'back+run+use 0.4']) {
    e.pos.set(0, 0.26, 1.15); e.vel.set(0, 0, 0); e.quat.identity(); await L.put(0, 0)
    let last, turn, held = 0, reverse = false, cast = false
    await film(L.s, 'use, wait 1.4, run 0.52, ' + end, { fps: 144, take: () => {
      if (cast || !b.load && !last) return false
      const { position, quaternion } = e._ob
      if (last) {
        const d = position.distanceTo(last), angle = quaternion.angleTo(turn)
        assert.ok(d < 0.18 && angle < 0.38, `step ${g.clock.tick} crate jumped ${cm(d)}, turned ${Math.round(angle * 180 / Math.PI)} degrees`)
      }
      if (!b.load) { cast = true; return false }
      if (b.body.name === 'skid') reverse = true
      if (b.job.name !== 'lift') {
        held++
        assert.ok(h._look.limbs.hands.every((a) => a.lack < 0.03), `crate came out of his hands on step ${g.clock.tick}`)
      }
      last = position.clone(); turn = quaternion.clone()
      return false
    } })
    assert.ok(held > 120 && reverse)
    if (end.includes('use')) assert.ok(cast && e.vel.z < -6)
    else { assert.ok(!cast); await L.go(0.6, { press: ['crouch'] }) }
  }
  await L.close()
})

test('things are lifted in one hand, before the chest or over the head, stay in his hands while he runs, and are thrown or set down', async () => {
  const L = await lawn(`const it = (k: string, x: number, size: any, mass: number, o: any = {}) => { const e = g.box({ pos: [x, (Array.isArray(size) ? size[1] : size) / 2 + 0.01, 1.2], size, mass, body: 'dynamic', name: k }); g.carry(e, o); return e }; g.state.things = { one: it('one', 0, 0.24, 2), front: it('front', 10, 0.55, 10), over: it('over', 20, [0.8, 0.9, 0.7], 20), soft: it('soft', 30, 0.3, 2, { throw: 0 }) }; g.state.foe = g.creature('slime', { pos: [40, 9], hp: 5, brain: undefined }); g.state.foe2 = it('foe2', 40, 0.4, 5, { damage: 20 }); g.state.b = M.button([50, 0, 3.8])`), { g, h, b, moves } = L, { things } = g.state
  for (const [k, x, hands] of [['one', 0, 1], ['front', 10, 2], ['over', 20, 2]]) {
    const e = things[k]; await L.put(x, 0); await L.go(1.3, { press: ['interact'] }); assert.ok(b.load?.e === e && b.load.hold === k && b.load.limbs.length === hands, `${k}: ${b.load?.hold}`); const mid = e.pos.y - h.pos.y; assert.ok(k === 'over' ? mid > h.height + 0.3 : mid > 0.6 && mid < 1.5, `${k} is carried at ${mid.toFixed(2)}`)
    let on = 0, all = 0; await L.go(1.2, { dir: V(0, 1), each: (i) => { if (i < 25) return; all++; if (['handL', 'handR'].filter((l) => L.seen.held[l]).length === hands) on++ } }); assert.ok(on > 0.9 * all, `${k}: his hands are on it for ${on} of ${all} pictures`); assert.ok(h.pacing < 0.85 * h.speed && h.pacing > 0.7 * h.speed, `${k} slows him a little: ${h.pacing.toFixed(1)}, ${h.pace}`)
    const z = h.pos.z; await L.go(0.3, { dir: V(0, 1), press: ['interact'] }); assert.ok(moves.includes('toss') && !b.load && e.vel.z > 8, `${k} flies: ${e.vel.z}`); await L.go(1); assert.ok(e.pos.z > z + 4, `${k} comes ${(e.pos.z - z).toFixed(1)} m far`)
  }
  // Crouch sets it down before him; one that cannot be thrown is set down by the same button.
  await L.put(30, 0); await L.go(1.1, { press: ['interact'] }); assert.ok(b.load); await L.go(0.7, { press: ['interact'] }); assert.ok(moves.includes('set_down') && !b.load && Math.abs(things.soft.pos.y - 0.15) < 0.05 && things.soft.vel.length() < 0.5); await L.go(1.1, { press: ['interact'] }); assert.ok(b.load); await L.go(0.7, { press: ['crouch'] }); assert.ok(!b.load && things.soft.pos.y < 0.2, 'crouch sets it down')
  // The hand that is free still presses a button; whoever dives or is knocked over drops it.
  things.one.pos.set(50, 0.15, 1.2); things.one.vel.set(0, 0, 0); await L.put(50, 0); await L.go(1.2, { press: ['interact'] }); assert.ok(b.load?.e === things.one); await L.go(0.42, { dir: V(0, 1) }); { const [full] = b.load.limbs; let lost = 0, other = false; await L.go(0.8, { press: ['interact'], each: () => { if (!L.seen.held[full]) lost++; if (b.work?.limbs.length && !b.work.limbs.includes(full)) other = true } }); assert.equal(g.state.b.data.n, 1); assert.ok(other && lost < 3, `with the other hand; the full one lets go for ${lost} pictures`) } assert.ok(b.load, 'he still has it'); await L.go(0.4, { dir: V(1, 0), press: ['roll'] }); assert.ok(!b.load, 'a roll drops it')
  // Thrown at somebody it hurts.
  await L.put(40, 0); await L.go(1.2, { press: ['interact'] }); await L.go(0.5, { dir: V(0, 1) }); await L.go(1.4, { press: ['interact'] }); assert.ok(!g.state.foe.alive || g.state.foe.hp < 5, 'it hits'); await L.close()
})

test('what he carries goes through a doorway with him: the leaf keeps out of its way, and from over his head he takes it down under a lintel', async () => {
  const L = await lawn(`const it = (x: number, size: number) => { const e = g.box({ pos: [x, size / 2, 1], size, mass: 10, body: 'dynamic' }); g.carry(e); return e }; g.state.front = it(0, 0.55); g.state.door = g.door({ at: [0, 8], look: 'wood' }); g.state.over = it(20, 0.8); g.box({ pos: [20, 2.7, 8], size: [5, 1, 0.2], body: 'static' })`), { g, h, b } = L, { front, over, door } = g.state, p = h.pos.clone(), m = h._ob.matrixWorld.clone()
  for (const [push, hold] of [[0.5, []], [1, []], [1, ['sprint']]]) {
    front.pos.set(0, 0.3, 1); front.quat.identity(); await L.put(0, 0); await L.go(1.2, { press: ['interact'] }); assert.ok(b.load?.e === front); let deep = 0
    await L.go(9, { dir: V(0, push), hold, each: () => { const [l] = door.leaves, z = []; door._leaf(l, true, m).invert(); front._ob.updateMatrixWorld(true); for (const x of [-0.27, 0, 0.27]) for (const y of [-0.27, 0.27]) { p.set(x, 0, y).applyMatrix4(front._ob.matrixWorld).applyMatrix4(m); if (p.x < 0 && p.x > -1.2) z.push(p.z) } if (z.length) deep = Math.max(deep, Math.min(Math.max(...z), -Math.min(...z))); return h.pos.z < 10 } }); assert.ok(h.pos.z > 9.9 && b.load, 'he is through'); assert.ok(deep < 0.05, `at ${push}, ${hold}: ${cm(deep)} in the leaf`)
    await L.go(0.6, { press: ['crouch'] }); over.pos.set(20, 0.4, 1); over.quat.identity(); await L.put(20, 0); await L.go(1.2, { press: ['interact'] }); assert.ok(over.pos.y > h.height + 0.3); let into = -1, low = 0; await L.go(9, { dir: V(0, push), hold, each: () => { const { y, z } = over._ob.position; if (Math.abs(z - 8) < 0.5) into = Math.max(into, y + 0.4 - 2.2); if (y < 1.5) low++; return h.pos.z < 10.5 } })
    assert.ok(into < 0, `at ${push}, ${hold}: ${cm(into)} in the lintel`); assert.ok(low > 4 && over.pos.y > h.height + 0.3 && b.load, 'and up again behind it'); await L.go(0.6, { press: ['crouch'] })
  } await L.close()
})

test('crates are pushed by whoever leans on them, pulled with the button, and stop at a wall; nobody takes hold of one in passing', async () => {
  const L = await lawn(`const box = (k: string, at: any, size: any, mass: number) => g.box({ pos: at, size, mass, body: 'dynamic', name: k }); g.state.box = { crate: box('crate', [0, 0.5, 2], 1, 60), sack: box('sack', [10, 0.2, 2], [0.7, 0.4, 1], 45), light: box('light', [20, 0.3, 2], 0.6, 5), wall: box('wall', [30, 0.5, 2], 1, 60) }; g.box({ pos: [30, 0.6, 3.6], size: [4, 1.2, 0.4], body: 'static' })`), { g, h, b, moves } = L, { crate, sack, light, wall } = g.state.box
  await L.go(0.45, { dir: V(0, 1) }); assert.ok(!moves.includes('push'), 'he has only just met it'); await L.go(2.2, { dir: V(0, 1) }); assert.equal(L.move(), 'push'); assert.ok(crate.pos.z > 3.2 && Math.abs(crate.pos.x) < 0.1, `it goes ${(crate.pos.z - 2).toFixed(1)} m`); let on = 0; await L.go(0.5, { dir: V(0, 1), each: () => { if (L.seen.held.handL && L.seen.held.handR) on++ } }); assert.ok(on > 27, `both hands are on it for ${on} of 30 pictures`)
  await L.go(0.6); assert.equal(L.move(), 'go'); const z = crate.pos.z; await L.go(1.6, { dir: V(0, -1), press: ['interact'], hold: ['interact'] }); assert.ok(moves.includes('pull') && crate.pos.z < z - 0.7, `he pulls it ${(z - crate.pos.z).toFixed(1)} m back`); await L.go(0.4); assert.equal(L.move(), 'go')
  await L.put(10, 0.8); await L.go(1.8, { dir: V(0, -1), press: ['interact'], hold: ['interact'] }); assert.ok(moves.includes('drag') && sack.pos.z < 1.6, `${moves}: ${sack.pos.z}`)
  await L.put(20, 0); await L.go(2, { dir: V(0, 1) }); assert.ok(!moves.includes('push') && light.pos.z > 3, 'what is light he runs out of his way')
  await L.put(30, 0); await L.go(3, { dir: V(0, 1) }); assert.ok(wall.pos.z < 3 && h.pos.z < 2.2, 'neither goes through a wall')
  crate.pos.set(0, 0.5, 2); crate.vel.set(0, 0, 0); await L.put(-1.2, 0); await L.go(1.2, { dir: V(0.15, 1) }); assert.ok(!moves.includes('push') && h.pos.z > 3, `past it he goes on: ${moves}`); await L.close()
})

test('what he pulls comes when both his hands have it, and he leans away from it; with the stick at it he leans into it', async () => {
  for (const [who, size] of [['adventurer_f', 0.96], ['knight_m', 1], ['goblin', 0.7], ['toy_knight', 0.7]]) {
    const L = await lawn(`g.state.box = g.box({ pos: [0, ${size / 2}, ${0.75 + size / 2}], size: ${size}, mass: 60, body: 'dynamic' })`, { who }), { g, h, b } = L, { box } = g.state, { all } = h._look.limbs, z = box.pos.z, at = (n) => h.anim.bones[h.rig.bones[n]].getWorldPosition(h.pos.clone()).z; let first = '', on = 0, back = 0, ahead = 0, pushed = 0, pulled = 0; await L.go(0.2, { pictures: true }); const upright = at('chest') - at('hips')
    await L.go(1.7, { dir: V(0, -1), press: ['interact'], hold: ['interact'], each: (i) => { if (!first && box.pos.z < z - 0.01) first = `${all.handL.share} ${all.handR.share}`; if (i >= 50) { pulled++; if (L.seen.held.handL && L.seen.held.handR) on++; back += (at('chest') - at('hips')) / 52 } } })
    await L.go(1.5, { dir: V(0, 1), hold: ['interact'], each: (i) => { if (i >= 45) { pushed++; ahead += (at('chest') - at('hips')) / 45 } } }); const say = `${who}: hands ${first} as it moves, both on it for ${on} of ${pulled}, chest ${cm(back)} ahead of the hips as he pulls, ${cm(ahead)} as he pushes, ${cm(upright)} as he stands`
    assert.equal(first, '1 1', say); assert.ok(on > 0.9 * pulled, say); assert.ok(back < upright + 0.005 && ahead > back + 0.1, say); assert.ok(L.moves.includes('pull') && L.moves.includes('push') && box.pos.z > z - 1.6, `${L.moves}`); await L.close()
  }
})

test('a tool comes down on top of what is worked on, however high that is, and on(work) hears where', async () => {
  for (const [how, tool, heights] of [['mine', 'pickaxe_bronze', [0.4, 0.7, 0.95]], ['hammer', 'real_hammer_claw', [0.7, 0.81, 1]]]) for (const high of heights) {
    const L = await lawn(`const e = g.box({ pos: [0, ${high / 2}, 1.5], size: [1, ${high}, 0.9], body: 'static' }); g.use(e, { label: 'Work', how: '${how}', run() {} }); hero.hold('right', '${tool}')`, { slow: true }), { g, h } = L, v = h.pos.clone(), hand = h.pos.clone(), hits = []; let blow
    h.on('work', (e, at) => { blow = at }); const each = () => {
      if (!blow) return; h._ob.updateWorldMatrix(true, true); h.anim.bones[h.rig.bones.handR].getWorldPosition(hand); const all = []; h.holding('right').traverse((o) => { const P = o.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); all.push([v.distanceTo(hand), v.y]) } })
      const far = Math.max(...all.map((x) => x[0])); hits.push([Math.min(...all.filter((x) => x[0] > 0.8 * far).map((x) => x[1])) - high, blow.y - high, blow.z]); blow = undefined
    }
    // Held; and pressed again and again.
    if (high < heights[2]) await L.go(2.6, { press: ['interact'], hold: ['interact'], each }); else for (let i = 0; i < 6; i++) await L.go(0.4, { press: ['interact'], each })
    assert.ok(hits.length >= 2, `${hits.length} blows`); for (const [low, y, z] of hits) assert.ok(Math.abs(low) < 0.09 && Math.abs(y) < 0.01 && z > 1 && z < 1.95, `${tool} at ${high} m: its head is ${cm(low)} over it, the place ${cm(y)}, at ${z.toFixed(2)}`); await L.close()
  }
})

test('a crate comes with him whenever he begins to pull, and goes on as soon as nothing stands in its way; whoever is put somewhere at once pushes nothing on the way', async () => {
  const L = await lawn(`g.state.c = [20, 60, 200].map((mass, i) => g.box({ pos: [i * 10, 0.5, 1.4], size: 1, body: 'dynamic', mass })); g.state.wall = g.box({ pos: [0, 1, 2.6], size: [4, 2, 0.6], body: 'static' })`), { g, h } = L, { c, wall } = g.state, use = { hold: ['interact'] }
  for (const [i, e] of c.entries()) { const far = []; for (const wait of [0.1, 0.5, 1.5]) { await L.put(i * 10, 0.3); await L.go(0.02, { press: ['interact'], ...use }); await L.go(wait, use); const z = e.pos.z; await L.go(1.2, { dir: V(0, -1), ...use }); far.push(z - e.pos.z); e.pos.z = 1.4; e.vel.set(0, 0, 0); await L.put(i * 10, -2) } assert.ok(Math.min(...far) > (i < 2 ? 1 : 0.3) && Math.max(...far) - Math.min(...far) < 0.15, `${[20, 60, 200][i]} kg came ${far.map((x) => x.toFixed(2))} m`) }
  await L.put(0, 0.3); await L.go(3, { dir: V(0, 1) }); assert.ok(Math.abs(c[0].pos.z - 1.8) < 0.02, `against the wall: ${c[0].pos.z}`); wall.remove(); await L.go(1, { dir: V(0, 1) }); assert.ok(c[0].pos.z > 2.6, `the wall has gone: ${c[0].pos.z}`)
  await L.put(10, 3); h.pos.set(10, 0, -0.3); h._snap(); await L.go(0.5); assert.ok(Math.abs(c[1].pos.z - 1.4) < 0.05, `he was put on its other side, and it is at ${c[1].pos.z}`); await L.close()
})

test('a ball flies off before his feet at any pace and never comes under them, a heavy one rolls before him; and what he was about to pick up is no ghost when something has taken him from it', async () => {
  const L = await lawn(`const ball = (x: number, r: number, mass: number) => g.ball({ pos: [x, r, 8], r, mass, body: 'dynamic' }); g.state.balls = [ball(0, 0.15, 0.6), ball(20, 0.3, 5), ball(40, 0.45, 30)]; const box: any = g.state.box = g.box({ pos: [60, 0.25, 1.2], size: 0.5, mass: 12, body: 'dynamic' }); g.carry(box); g.state.car = g.vehicle('car', { pos: [80, 0] })`), { g, h } = L, { balls, box, car } = g.state
  for (const [i, e] of balls.entries()) for (const sprint of [false, true]) {
    e.pos.set(i * 20, e.pos.y, 8); e.vel.set(0, 0, 0); await L.put(i * 20, 0); let least = 99, fast = 0; await L.go(1.9, { dir: V(0, 1), hold: sprint ? ['sprint'] : [], each: () => { if (Math.abs(e.pos.x - h.pos.x) < 0.2 /* one that has gone aside he runs past */) least = Math.min(least, e.pos.z - h.pos.z); fast = Math.max(fast, e.vel.z / Math.max(1, h.vel.z)) } })
    assert.ok(least > 0.15 && fast > (i < 2 ? 1.1 : 0.9) && fast < 1.4, `${['a small one', 'a big one', 'a heavy one'][i]}, ${sprint ? 'sprint' : 'run'}: nearest ${cm(least)} before him, ${fast.toFixed(2)} times as fast`)
  }
  const groups = () => box.body.colliders.map((c) => c.collisionGroups()).join(), was = groups(); for (const taken of [() => { h.pos.set(66, 0, 9); h._snap() }, () => car.enter(h), () => h.remove()]) { if (car.rider) { car.leave(); await L.go(1, { press: ['jump'] }) } await L.put(60, 0); await L.go(0.2, { press: ['interact'] }); assert.equal(L.job(), 'lift'); assert.notEqual(groups(), was); taken(); await L.s.tick(3); assert.equal(groups(), was, String(taken)) } await L.close()
})

test('the blade of an axe goes into the bark and no further, from wherever he comes; on what is low it comes down from above; and no helmet goes into the wood with it', async () => {
  for (const [who, high, r] of [['adventurer_f', 2.6, 0.28], ['adventurer_f', 2.6, 0.5], ['adventurer_f', 0.9, 0.28], ['knight_m', 2.6, 0.16], ['knight_m', 0.6, 0.3], ['toy_knight', 2.6, 0.28], ['toy_knight', 0.9, 0.28]]) for (const from of [1.5, r + 0.4]) {
    const L = await lawn(`const e = g.cylinder({ pos: [0, ${high / 2}, 2], r: ${r}, h: ${high}, mat: '#8a6a44', body: 'static' }); g.use(e, { label: 'Chop', how: 'chop', run() {} }); hero.hold('right', 'axe_small'); void g.prepare(() => { g.prop('axe_small', { pos: [0, 0, 90], body: 'none' }) })`, { slow: true, who }), { g, h } = L, v = h.pos.clone(), hand = h.pos.clone(), low = high < 0.7 * h.height, { head: helmet } = h._look.body, skull = h.anim.bones[h.rig.bones.head]; let blow, was, hits = 0, wood = 0
    h.on('work', () => { blow = true }); await L.put(0, 2 - from); await L.go(2.2, { press: ['interact'], hold: ['interact'], each: () => {
      if (helmet) { h._ob.updateWorldMatrix(true, true); for (let i = 0; i < helmet.length; i += 3) { v.fromArray(helmet, i).applyMatrix4(skull.matrixWorld); if (v.y < high) wood = Math.max(wood, Math.min(high - v.y, r - Math.hypot(v.x, v.z - 2))) } }
      if (!blow) return; blow = false; hits++; h._ob.updateWorldMatrix(true, true); h.anim.bones[h.rig.bones.handR].getWorldPosition(hand); const all = []; h.holding('right').traverse((o) => { const P = o.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); all.push([v.distanceTo(hand), v.y, r - Math.hypot(v.x, v.z - 2)]) } }); const far = Math.max(...all.map((x) => x[0])), head = all.filter((x) => x[0] > 0.8 * far)
      was = { deep: Math.max(...head.map((x) => x[2])), over: Math.min(...head.map((x) => x[1])) - high, hand: r - Math.hypot(hand.x, hand.z - 2) }
    } }); const say = `${who}, a trunk ${2 * r} m thick and ${high} m high, from ${from.toFixed(1)} m: ${JSON.stringify(was, (_, x) => typeof x === 'number' ? +x.toFixed(2) : x)}`
    assert.ok(hits >= 2, `${say}: ${hits} blows`); assert.ok(low ? Math.abs(was.over) < 0.09 && was.deep > 0 : was.deep > 0.02 && was.deep < 0.26 && was.hand < -0.04, say); assert.ok(wood < 0.04, `${say}: his helmet is ${cm(wood)} in the wood`); await L.close()
  }
})

test('a press in the middle of a roll waits for his hands; what he carries comes before what stands about', async () => {
  const L = await lawn(`g.state.ball = g.ball({ pos: [20, 0.15, 1], r: 0.15, mass: 3, body: 'dynamic' }); g.carry(g.state.ball)`), { g, h, b } = L
  for (const first of ['roll', 'dash', 'jump']) { const e = g.state.make.lever([0, 0, 3]); await L.put(0, 0); await L.go(0.1, { dir: V(0, 1) }); await L.go(0.1, { dir: V(0, 1), press: [first] }); let on; await L.go(1.6, { press: ['interact'], each: () => { if (e.data.at === g.clock.tick) on = L.seen.held.handL || L.seen.held.handR } }); assert.equal(e.data.n, 1, `after a ${first}`); assert.ok(on, `after a ${first} his hand is on it`); e.remove() }
  const e = g.state.make.lever([21.6, 0, 1]); await L.put(20, 0); await L.go(1.2, { press: ['interact'] }); assert.ok(b.load?.e === g.state.ball); assert.equal(g.player.data.$use, undefined, 'the lever beside him does not take the button'); await L.go(0.6, { press: ['interact'] }); assert.ok(!b.load && !e.data.n, 'it is thrown'); await L.close()
})

test('he sits where the seat is, beside others, on what moves, and gets up by the stick or a button', async () => {
  const L = await lawn(`const seat = (name: any, at: any, rot = 0) => { const e = g.prop(name, { pos: at, rot, body: 'static' }); g.use(e, { label: 'Sit', run: () => {} }); return e }; g.state.seats = { chair: seat('chair', [0, 1.6], Math.PI), stool: seat('stool', [10, 1.4]), bench: seat('bench', [20, 1.4]) }; const bed = g.prop('bed_1' as any, { pos: [30, 2], rot: Math.PI / 2, body: 'static' }); g.use(bed, { label: 'Sleep', run: () => {} }); g.state.pal = g.character('ranger_f', { pos: [20.3, 0], skills: true }); const nook = g.prop('chair', { pos: [40, 1.4], body: 'static' }); g.box({ pos: [40, 1, 2], size: [3, 2, 0.3], body: 'static' }); g.use(nook, { label: 'Rest', run: () => { g.state.rested = true } })`), { g, h, b, moves } = L, { seats, pal } = g.state
  for (const [x, up] of [[0, 0.5], [10, 0.59], [20, 0.51]]) {
    await L.put(x, 0); await L.go(2.6, { press: ['interact'], pictures: true }); assert.equal(L.move(), 'seated'); const hip = h.anim.bones[h.rig.bones.hips].getWorldPosition(h.pos.clone()); assert.ok(Math.abs(hip.y - up - 0.09) < 0.05, `at ${x} his hips are ${cm(hip.y - up)} over the seat`); assert.ok(Math.abs(hip.z - (x ? 1.4 : 1.6)) < 0.32, `and at ${hip.z.toFixed(2)}`)
    if (x === 20) { pal.do('sit', seats.bench); await L.go(3); assert.equal(pal.motion.name, 'seated'); assert.ok(Math.abs(pal.pos.x - h.pos.x) > 0.55, 'side by side') }
    if (x === 0) { await L.go(0.6, { dir: V(1, 0) }); assert.ok(h.pos.x > 0.8, 'the stick gets him up') } else if (x === 10) { await L.go(0.3, { press: ['jump'] }); assert.ok(h.pos.y > 0.3, 'so does a jump') } else { await L.go(0.9, { press: ['interact'] }); assert.equal(L.move(), 'go') } assert.ok(moves.includes('seated'))
  }
  // Pressed at a run, with the stick still held: he sits all the same, and stays until it is pushed anew.
  await L.put(0, -1.6); await L.go(0.35, { dir: V(0, 1) }); await L.go(2.2, { dir: V(0, 1), press: ['interact'] }); assert.equal(L.move(), 'seated', 'he sits though the stick is held'); await L.go(0.2); await L.go(0.7, { dir: V(1, 0) }); assert.equal(L.move(), 'go')
  await L.put(30, 0); await L.go(3.4, { press: ['interact'], pictures: true }); assert.equal(L.move(), 'lying'); const [hips, head] = ['hips', 'head'].map((n) => h.anim.bones[h.rig.bones[n]].getWorldPosition(h.pos.clone())); assert.ok(Math.abs(hips.y - 0.62) < 0.12 && Math.abs(head.y - hips.y) < 0.25 && Math.hypot(head.x - hips.x, head.z - hips.z) > 0.5, `${hips.toArray()} ${head.toArray()}`); await L.go(0.8, { dir: V(0, -1) }); assert.ok(h.pos.z < 0)
  await L.put(40, 0); await L.go(2.5, { press: ['interact'] }); assert.ok(g.state.rested && L.move() === 'go', 'a seat with its face to the wall: he cannot sit there, and the game hears of it all the same'); await L.close()
})

test('work strikes when the blade is there and goes on while the button is held; gestures and seats go by name', async () => {
  const L = await lawn(`const tree = g.box({ pos: [0, 1.5, 1.6], size: [0.4, 3, 0.4], body: 'static', name: 'tree' }); g.state.n = 0; g.use(tree, { label: 'Chop', run: () => { g.state.n++ } }); g.state.pal = g.character('ranger_f', { pos: [10, 3] })`, { slow: true }), { g, h, moves } = L; let hits = 0; h.on('work', () => { hits++ })
  await L.put(0, 0); await L.go(1.2, { press: ['interact'] }); assert.equal(g.state.n, 1, 'it answers once'); assert.equal(hits, 1, 'one blow'); await L.go(1); await L.go(2.4, { press: ['interact'], hold: ['interact'] }); assert.ok(hits >= 4, `${hits} blows`); await L.go(0.3, { dir: V(0, -1) }); assert.equal(L.job(), '', 'the stick ends it')
  await L.put(10, 0); for (const n of ['wave', 'nod', 'shake', 'point', 'beckon', 'shrug', 'give', 'eat', 'drink', 'dig', 'sweep', 'plant', 'pluck', 'pour', 'mine', 'hammer', 'knock', 'kneel']) { let done; h.do(n, ['wave', 'point', 'beckon', 'give', 'knock'].includes(n) ? g.state.pal : undefined).then((ok) => { done = ok }); await L.go(4.2, { each: () => done === undefined }); assert.equal(done, true, `${n}: ${h.why?.(n) ?? ''}`); assert.ok(moves.includes(n), n) } await L.go(0.3, { dir: V(1, 0) }); await L.close()
})

test('one piece of work after the other: he turns to the next thing while he is still in the move of the last', async () => {
  const p = await lawn(`g.state.rows = [0, 1, 2].map((i) => thing('bed', [i, 0.9], (m) => { m.paint('#6a4a30'); m.box(0.8, 0.1, 0.8).at(0, 0.05, 0) }, { label: 'Dig', how: 'dig' }))`), { g, h } = p
  await p.put(0, 0); const said = []; for (const e of g.state.rows) { void h.do('dig', e).then((ok) => said.push(ok)); await p.go(6, { each: () => !e.data.n }); assert.equal(e.data.n, 1, 'the spade comes down on this one'); await p.go(0.3) }
  await p.go(2); assert.equal(said.length, 3, 'every order was answered'); assert.deepEqual(g.state.rows.map((e) => e.data.n), [1, 1, 1], 'and each was struck once'); await p.close()
})

test('a press that finds nothing does nothing, also where he has just been told to do something with somebody and is still in the air', async () => {
  const L = await lawn(`g.state.pal = g.character('adventurer_f', { pos: [0, 1.6], rot: Math.PI, skills: true } as any)`), { h, g } = L
  for (let n = 1; n < 50; n += 3) { await L.put(0, 0); await L.go(n / 60, { press: ['jump'] }); void h.do('hug', g.state.pal).catch(() => {}); await L.go(0.5, { press: ['interact'] }); assert.ok(!L.moves.includes('pull'), `pulls at nothing ${n} steps after the leap`) }
  await L.close()
})
test('nothing begins unasked, and all of it is the same twice', async () => {
  const run = async () => {
    const L = await lawn(`for (let i = 0; i < 10; i++) { const a = i * 0.63, at = [Math.sin(a) * 6, 0, Math.cos(a) * 6]; M[['lever', 'button', 'valve', 'drawer'][i % 4]](at) } for (const [x, z] of [[3, 2], [-3, -2], [2, -4]]) g.box({ pos: [x, 0.5, z], size: 1, mass: 60, body: 'dynamic' }); for (const [x, z] of [[-3, 3], [0, 4]]) g.carry(g.box({ pos: [x, 0.3, z], size: 0.5, mass: 8, body: 'dynamic' })); const c = g.prop('chair', { pos: [-4, 0], body: 'static' }); g.use(c, { label: 'Sit', run: () => {} }); g.door({ at: [0, -5] })`), { g, h, moves } = L
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, asked = new Set(), track = []; let quiet = true
    for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, p = rnd(), press = i < 45 ? (rnd() < 0.3 ? [['jump', 'roll', 'dash', 'crouch'][rnd() * 4 | 0]] : []) : rnd() < 0.5 ? ['interact'] : []; if (i === 45) quiet = false; await L.go(0.2 + rnd() * 0.5, { dir: p < 0.2 ? V(0, 0) : V(Math.sin(a) * p, Math.cos(a) * p), press, hold: rnd() < 0.3 ? ['sprint'] : [] }); if (quiet) for (const m of moves) asked.add(m); track.push(h.pos.x, h.pos.y, h.pos.z); if (Math.hypot(h.pos.x, h.pos.z) > 12) { h.pos.set(0, 0, 0); h._snap() } }
    await L.close(); return { track, asked: [...asked], moves: moves.length }
  }
  const a = await run(), b = await run(); assert.deepEqual(a.track, b.track); assert.equal(a.moves, b.moves); for (const m of ['lever', 'button', 'valve', 'drawer', 'lift', 'sit', 'pull', 'touch', 'toss']) assert.ok(!a.asked.includes(m), `${m} began by itself`); assert.ok(a.moves > 30)
})

test('a bell rope meets shoulders of different heights and returns after a pull or an interruption', async () => {
  for (const who of ['adventurer_f', 'toy_knight']) {
    const L = await lawn(`g.state.bell = thing('bell', [0, 0, 1.08], (m: any) => {
      m.paint('#dbbe72')
      m.part('bell', [0, 2.8, 0], () => m.cylinder(0.25, 0.26).at(0, 2.7, 0))
      m.cylinder(0.014, 0.6).at(0, 2.4, 0)
      m.part('rope', [0, 2.4, 0], () => m.cylinder(0.018, 1.65).at(0, 1.575, 0))
    }, { how: 'cord', label: 'Ring' })`, { who })
    const { g, h, b } = L, bell = g.state.bell, rope = bell.object.getObjectByName('rope')
    const y = rope.position.y
    let peak = 0, met = 0, many = 0, pause = 0, last = 0, high
    await L.put(0, 0)
    await film(L.s, 'use, wait 1.3', { fps: 144, take: () => {
      if (b.job.name !== 'cord' || b.job.beat === 'reach') return false
      const stroke = y - rope.position.y, hand = h._look.limbs.hands.find((x) => x.grip)
      if (stroke > 0.02 && stroke < 0.22 && Math.abs(stroke - last) < 1e-6) pause++
      last = stroke; peak = Math.max(peak, stroke); many++
      if (hand?.held) {
        const at = hand.felt.clone().applyQuaternion(hand.drawn).add(hand.wrist).applyMatrix4(h.pivot.matrixWorld)
        high ??= at.y + stroke
        if (Math.hypot(at.x, at.y + stroke - high, at.z - 1.08) < 0.016) met++
      }
      return false
    } })
    const say = JSON.stringify({ who, peak, met, many, pause, high })
    assert.ok(many > 50 && met > 0.9 * many && peak > 0.23 && !pause, say)
    assert.ok(high >= b.shoulder && high < 1.3 * b.shoulder && Math.abs(rope.position.y - y) < 0.001, say)
    for (const interrupt of [true, false]) {
      let low = 0
      await L.go(1, { press: ['interact'], each: () => {
        low = Math.max(low, y - rope.position.y)
        if (interrupt && low > 0.12) return false
      } })
      assert.ok(low > (interrupt ? 0.12 : 0.23), `${who} pulls down again`)
      if (interrupt) {
        // The spring keeps moving between ticks even after the hand lets go.
        let last = rope.position.y, speed = 0
        for (let i = 0; i < 15; i++) {
          g.player.input.set({ press: i ? [] : ['jump'] })
          await L.s.tick(1)
          for (let j = 1; j <= 4; j++) {
            L.s.frame(1 / 240, j / 4)
            speed = Math.max(speed, 240 * Math.abs(rope.position.y - last)); last = rope.position.y
          }
        }
        assert.ok(speed > 0.3 && speed < 2.7, `${who} releases the knot at ${speed} m/s`)
        await L.go(1.1, { pictures: true }); await L.put(0, 0)
      }
      assert.ok(Math.abs(rope.position.y - y) < 0.001, `${who} leaves the rope at rest`)
    }
    assert.equal(bell.data.n, 3)
    await L.close()
  }
})

test('a turning crank carries the hand smoothly between simulation steps', async () => {
  for (const who of ['adventurer_f', 'toy_knight']) {
    const L = await lawn('', { who }), { g, h, b } = L
    const e = g.state.make.crank([0, 0, 1.15]), part = e.object.getObjectByName('crank')
    await L.put(0, 0)
    let last, peak = 0, angle = 0, still = 0, count = 0, contact = 0
    await film(L.s, 'use, wait 2.1', { fps: 144, take: () => {
      if (b.job.name !== 'crank' || b.job.beat !== 'turn') return false
      if (last) {
        const step = part.quaternion.angleTo(last)
        angle += step; peak = Math.max(peak, step)
        if (step < 1e-6) still++
      }
      last = part.quaternion.clone()
      count++
      if (h._look.seen.held.handL || h._look.seen.held.handR) contact++
      return false
    } })
    const say = JSON.stringify({ who, count, angle, peak, still, contact })
    assert.ok(count >= 170 && Math.abs(angle - 2 * Math.PI) < 0.04, say)
    assert.ok(peak < 0.06 && still < 3 && contact > 0.95 * count, say)
    await L.close()
  }
})

test('a wheel with a long axle keeps a palm on the rim while the other hand passes', async () => {
  for (const who of ['adventurer_f', 'toy_knight', 'knight_dark']) {
    const L = await lawn(`const valve = g.state.valve = g.model((m: any) => {
      m.paint('#ffbe20')
      m.part('wheel', [0, 1, -0.16], () => {
        m.ring(0.22, 0.02).turn(Math.PI / 2).at(0, 1, -0.16)
        m.cylinder(0.03, 0.16).turn(Math.PI / 2).at(0, 1, -0.08)
      })
    }).put({ pos: [0, 0, 1.15], shadow: false })
    g.use(valve, { how: 'valve', label: 'Turn', run() {} })`, { who })
    const { h, g, b } = L
    let wheel
    await L.put(0, 0)
    let gap = 0, apart = 1, count = 0, speed = 0, before
    const changed = [0, 0]
    await film(L.s, 'use, wait 1.9', { fps: 144, take: () => {
      if (b.job.name !== 'valve' || b.job.beat !== 'turn') return false
      wheel ??= g.state.valve.object.getObjectByName('wheel')
      count++
      const hands = h._look.limbs.hands.map((x) => x.felt.clone().applyQuaternion(x.drawn).add(x.wrist).applyMatrix4(h.pivot.matrixWorld))
      if (before) hands.forEach((p, i) => { speed = Math.max(speed, p.distanceTo(before[i]) * 144) })
      before = hands
      apart = Math.min(apart, hands[0].distanceTo(hands[1]))
      const off = hands.map((p, i) => {
        const v = wheel.worldToLocal(p.clone()), d = Math.hypot(Math.hypot(v.x, v.y) - 0.22, v.z)
        if (d > 0.045) changed[i]++
        return d
      })
      gap = Math.max(gap, Math.min(...off))
      return false
    } })
    const say = JSON.stringify({ who, gap, apart, speed, count, changed })
    assert.ok(count > 120 && changed.every((n) => n > 5), say)
    assert.ok(gap < 0.025 && apart > 0.12 && speed < 5.5, say)
    wheel.traverse((part) => { if (part.isMesh) assert.equal(part.castShadow, false, 'working the wheel turned its shadow on') })
    await L.close()
  }
})

test('a solid key on a wall can be taken from both sides without pushing a helmet through the wall', async () => {
  const L = await lawn(`
    const key = g.state.key = g.model(m => {
      m.paint('#ffc42e', 'paint'); m.ring(0.05, 0.014).turn(Math.PI / 2).at(0, 0.05, 0)
      m.cylinder(0.012, 0.16).at(0, -0.06, 0)
    }).put({ pos: [0, 1.3, 0.4] })
    g.use(key, { label: 'Take the key', run: () => { g.state.when = g.clock.tick; key.pos.y = -8 } })
    g.box({ pos: [0, 1.9, 0.6], size: [6, 3.8, 0.26], body: 'static' })
  `, { who: 'toy_knight' })
  const { h, g } = L, { body, limbs } = h._look
  for (const [x, yaw, fps] of [[-0.56, -Math.PI / 2, 60], [0.56, Math.PI / 2, 144], [0, 0, 30]]) {
    g.state.key.pos.y = 1.3; g.state.when = -1
    await L.put(x, 0, yaw)
    const tick = g.clock.tick, vertex = h.pos.clone()
    let held, reach, gap, z = -Infinity
    await film(L.s, 'use, wait 0.55', { fps, take: () => {
      const arm = limbs.hands.find((a) => a.grip)
      if (arm && g.state.when < 0) reach = arm.at.clone().applyMatrix4(h.pivot.matrixWorld)
      if (g.state.when >= 0 && gap === undefined) {
        const at = arm?.felt.clone().applyQuaternion(arm.drawn).add(arm.wrist).applyMatrix4(h.pivot.matrixWorld)
        gap = at && reach ? at.distanceTo(reach) : Infinity
        held = arm?.name
      }
      const head = body.bones[5]
      head.updateWorldMatrix(true, false)
      for (let k = 0; k < body.head.length; k += 3) {
        vertex.fromArray(body.head, k).applyMatrix4(head.matrixWorld)
        z = Math.max(z, vertex.z)
      }
      return false
    } })
    const say = JSON.stringify({ x, yaw, fps, held, gap, z })
    assert.ok(g.state.when > tick && g.state.when - tick <= 22 /* from the side he turns and takes a step first, and nothing goes before his hand is there */ && gap < 0.015, say)
    if (x) assert.equal(held, x < 0 ? 'handL' : 'handR', say)
    assert.ok(z > 0.25 && z < 0.5, say)
  }
  await L.close()
})

test('a pull takes the ring on either hinge and both handles on a pair of leaves', async () => {
  for (const who of ['adventurer_f', 'toy_knight']) {
    const L = await lawn(`g.state.doors = [1, -1, -1].map((swing, i) => g.door({
      at: [i * 6, 0], auto: false, swing, look: 'wood', size: [i === 2 ? 1.95 : 1.2, 2.2]
    }))`, { who })
    const { b, h, g } = L
    // With the stick at rest, and held against a single leaf.
    for (const [i, push] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]]) {
      const door = g.state.doors[i], near = push ? 0.6 : 1.15
      door.close(); await L.go(1.5); await L.put(i * 6, i ? -near : near, i ? 0 : Math.PI)
      let pairs = 0, held = 0, moved = 0
      await L.go(1.5, { dir: V(0, i ? push : -push), press: ['interact'], each: () => {
        if (b.job.name !== 'door' || door.t <= 0 || door.t >= 0.25) return
        const [l, r] = h._look.limbs.hands
        moved++
        if (l.held || r.held) held++
        if (l.held && r.held) pairs++
      } })
      const say = JSON.stringify({ who, i, push, moved, held, pairs })
      assert.ok(door.isOpen && moved >= 6 && held >= 0.8 * moved, say)
      if (i === 2) assert.ok(pairs >= 0.75 * moved && h.pos.z < -1.18, say)
    }
    await L.close()
  }
})

test('the last step before pulling a door does not climb the stone trim beside it', async () => {
  const { s } = await yard('pull'), { g } = s, h = g.player.entity
  let done = false, high = 0, held = 0
  g.state.yard.show('pull').then(() => { done = true })
  for (let i = 0; !done && i < 270; i++) {
    await s.tick(1); s.frame(1 / 60, 0)
    if (h.cues.now.job?.name !== 'door') continue
    const { limbs, pose } = h._look
    if (limbs.hands.some((a) => a.held)) held++
    if (h.pacing > 2.4) continue
    for (const j of [16, 20]) high = Math.max(high, Math.min(pose.P[j * 3 + 1], pose.P[j * 3 + 4]))
  }
  assert.ok(done && high < 0.3 && held > 7, JSON.stringify({ high, held }))
  assert.deepEqual(s.errors(true), [])
  await s.close()
})

test('steering takes over from the step back at a double door', async () => {
  const L = await lawn(`g.state.gate = g.door({ at: [0, 1.15], auto: false, swing: -1, size: [1.95, 2.2] })`)
  const { g, b, h } = L, gate = g.state.gate
  await L.put(0, 0)
  await L.go(1, { press: ['interact'], each: () => gate.t > 0.05 ? false : undefined })
  assert.ok(gate.t > 0.05 && b.lead, 'he has begun pulling both leaves')
  const x = h.pos.x
  await L.go(1 / 60, { dir: V(1, 0) })
  assert.ok(!b.lead, 'the stick has the next step')
  await L.go(0.45, { dir: V(1, 0) })
  assert.ok(h.pos.x > x + 0.6, 'he goes where he steers')
  await L.close()
})

test('nobody is held for good: after a while of play by dice at everything there is for hands he lets go of all buttons, and the stick alone takes him away', async () => {
  const { s } = await yard('handles'), { g } = s, Y = g.state.yard, h = g.player.entity, i = g.player.input, all = Y.stations.filter((x) => /^(ledges|twosteps|lower|ladders|bars|highbar|rope|vault|door|pull|locked|burst|chair|bed|drawers|counter|handles|chest|carry|crates|work)$/.test(x.id)); assert.ok(all.length > 18, `${all.length} stations`)
  let n = 1234; const dice = () => (n = n * 16807 % 2147483647) / 2147483647, go = async (steps, x, z, press = [], hold = []) => { for (let k = 0; k < steps; k++) { i.set({ dir: { x, z }, press: k ? [] : press, hold }); await s.tick(1) } }
  for (let round = 0; round < 2 * all.length; round++) {
    const at = all[round % all.length], did = [], keys = { jump: 0, interact: 0, crouch: 0 }; await go(3, 0, 0); Y.begin(Y.start(at.id)); let to = at.at, still = 0
    for (let k = 0, long = 100 + 160 * dice(); k < long; k++) {
      if (Math.hypot(to[0] - h.pos.x, to[1] - h.pos.z) < 0.5 || dice() < 0.01) to = [at.at[0] + 5 * dice() - 2.5, at.at[1] + 5 * dice() - 2.5]; if (dice() < 0.02) still = k + 40 * dice()
      const a = Math.atan2(to[0] - h.pos.x, to[1] - h.pos.z), push = still > k ? 0 : 1, press = Object.keys(keys).filter((b) => keys[b] <= k && dice() < (b === 'interact' ? 0.04 : 0.012)); for (const b of press) keys[b] = k + 2 + 24 * dice(); await go(1, Math.sin(a) * push, Math.cos(a) * push, press, Object.keys(keys).filter((b) => keys[b] > k))
      const now = [h.motion.name, h.skills.by.job].filter(Boolean).join('+'); if (did.at(-1) !== now) did.push(now)
    }
    await go(24, 0, 0); const from = h.pos.clone(); let far = 0; for (let w = 0; w < 4 && far < 0.25; w++) { await go(70, Math.sin(w * Math.PI / 2 + 0.3), Math.cos(w * Math.PI / 2 + 0.3)); far = h.pos.distanceTo(from); await go(6, 0, 0) }
    assert.ok(far >= 0.25, `${at.id}, round ${round}: he is in ${h.motion.name} ${h.skills.by.job} at ${from.toArray().map((v) => v.toFixed(2))} and does not get away; before that ${did.slice(-6).join(' > ')}`)
  }
  assert.deepEqual(s.errors(), []); await s.close()
})
