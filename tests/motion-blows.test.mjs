// Sets of moves for a fight (sets/blade.ts, fists.ts, guard.ts, aim.ts, stealth.ts; strokes.ts, steel.ts, fighting.ts): what a rule reads of a blow is what it always
// was, and what one sees of it meets. The real engine without a page: rules in steps, and every picture worked out where a blade is measured.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'

const STEP = 1 / 60, cm = (x) => `${(x * 100).toFixed(1)} cm`, V = (x, z) => ({ x, z }), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), r3 = (x) => Math.round(x * 1e3) / 1e3
/** A lawn with somebody who is played, and before him a foe who takes what comes. */
async function ring(hero = '', { who = 'adventurer_f', foe = 'knight_m', code = '', config = '' } = {}) {
  const s = await bare(`g.plane({ size: [300, 0, 300], mat: 'olive' }); g.state.hero = g.character('${who}', { pos: [0, 0], control: true, hp: 100, team: 'us', camera: { mode: 'third', yaw: 0 }, skills: true, fight: true, ${hero} })
    g.state.foe = g.character('${foe}', { pos: [0, 1.7], rot: Math.PI, hp: 1e6, tag: 'enemy', team: 'them' }); ${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'heavy', 'block', 'lock', 'aim', 'fire'], assets: ['dual', 'dagger', 'bow_aim', 'rifle_aim', 'aim']${config}`, tool: { quality: 'high' } })
  const { g } = s, h = g.state.hero, { foe: f } = g.state, draw = () => { s.frame(STEP, 1); for (const e of [h, f]) e._ob.updateWorldMatrix(true, true) }, told = []; g.on('hurt', (e, i) => { told.push({ at: g.clock.tick, e, i }) })
  const L = {
    s, g, h, f, draw, told, name: (e = h) => e.motion.name, joint: (n, e = h) => { const b = e.anim.bones[e.rig.index.get(n)].matrixWorld.elements; return { x: b[12], y: b[13], z: b[14] } },
    async go(seconds, { dir = V(0, 0), press = [], hold = [], each } = {}) { for (let i = 0, n = Math.round(seconds * 60); i < n; i++) { g.player.input.set({ dir, press: i ? [] : press, hold }); await s.tick(1); if (each) { draw(); if (each(i) === false) return i } } },
    async put(gap = 1.7) { h.stop(0); for (const [e, z, y] of [[h, 0, 0], [f, gap, Math.PI]]) { e.vel.set(0, 0, 0); e.pos.set(0, 0, z); e.yaw = y; e.rooted = 0; e._snap() } await L.go(0.9); f.pos.set(0, 0, gap); f.vel.set(0, 0, 0); f.yaw = Math.PI; f._snap(); told.length = 0; await s.tick(2); draw() },
    /** What he strikes with, from his hand to its end, in this picture; and how far that is off the skin of the other one. */
    edge() { const l = h._look.steel?.limb ?? 1, a = L.joint(['hand_l', 'hand_r', 'foot_l', 'foot_r'][l]), item = h.holding('right'); if (l > 1) return [a, L.joint(l > 2 ? 'ball_r' : 'ball_l')]; if (!l || !item) { const e = L.joint(l ? 'lowerarm_r' : 'lowerarm_l'), d = 0.09 / Math.hypot(a.x - e.x, a.y - e.y, a.z - e.z); return [a, { x: a.x + (a.x - e.x) * d, y: a.y + (a.y - e.y) * d, z: a.z + (a.z - e.z) * d }] /* his knuckles */ } const P = new f.pos.constructor(), at = new f.pos.constructor(a.x, a.y, a.z), tip = at.clone(); let most = 0; item.updateWorldMatrix(true, true); item.traverse((o) => { const p = o.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i += 3) { P.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const d = P.distanceTo(at); if (d > most) { most = d; tip.copy(P) } } }); return [a, tip] },
    off() { const [a, b] = L.edge(), c = f._ob.position, r = 0.52 * f.radius; let d = 9; for (let k = 0.3; k <= 1; k += 0.02) { const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k; d = Math.min(d, Math.hypot(Math.max(0, Math.hypot(x - c.x, z - c.z) - r), Math.max(0, y - c.y - 0.95 * f.height, c.y - y))) } return d },
    /** The way in which something is longest. */
    along(item) { const V3 = f.pos.constructor, all = [], mid = new V3(); item.updateWorldMatrix(true, true); item.traverse((o) => { const p = o.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i += 2) { const v = new V3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); all.push(v); mid.add(v) } }); mid.divideScalar(all.length); const way = new V3(0.3, 0.2, 1); for (let k = 0; k < 12; k++) { const sum = new V3(); for (const v of all) { const d = v.clone().sub(mid); sum.addScaledVector(d, d.dot(way)) } way.copy(sum).normalize() } return way },
    async close(said = []) { assert.deepEqual(s.errors(), said); await s.close() },
  }; return L
}

test('what a rule reads of a blow is the same whoever is seen from behind: when it lands, whom it reaches, what it does and costs, and when he is free again', async () => {
  const seen = {}
  for (const handling of ['flow', 'crisp']) for (const hold of ['sword_1', 'claymore_red', '']) {
    const L = await ring(`handling: '${handling}'${hold && `, hold: { right: '${hold}' }`}`), { h, f, g, told } = L
    for (const move of ['attack', 'attack2', 'attack3', 'heavy']) for (const gap of [1.1, 1.9, 2.8, 3.6]) {
      await L.put(gap); const t0 = g.clock.tick; let free = 0; assert.equal(h.strike({ move }), true); await L.go(1.6, { each: (i) => { if (!free && h.rooted <= 0) free = i } })
      const [x] = told; (seen[`${hold || 'fists'}, ${move} from ${gap} m`] ??= {})[handling] = [free, ...(x ? [x.at - t0, x.i.amount, x.i.kind, r3(x.i.push?.x ?? x.i.push ?? 0), r3(x.i.push?.z ?? 0)] : ['nobody'])]
    } await L.close()
  }
  for (const [k, { flow, crisp }] of Object.entries(seen)) assert.deepEqual(flow, crisp, k); assert.ok(Object.values(seen).filter((x) => x.flow[1] !== 'nobody').length > 24 && Object.values(seen).some((x) => x.flow[1] === 'nobody'), JSON.stringify(seen))
})

test('a blade, a fist and a boot are on whom they hit in the very picture in which the blow lands, come from outside and stay for a moment, and he gives way to that side', async () => {
  const bad = []
  for (const [who, hold] of [['adventurer_f', 'sword_1'], ['knight_m', 'claymore_red'], ['goblin', 'axe_battle'], ['toy_knight', 'sword_1'], ['adventurer_f', '']]) {
    const L = await ring(hold && `hold: { right: '${hold}' }`, { who }), { h, f, told } = L, toy = /^toy/.test(who)
    for (const [move, side] of [['attack', 1], ['attack2', -1], ['attack3', 0], ['heavy', 0]]) for (const gap of [1.2, 1.9]) {
      await L.put(gap); const way = [], lean = () => L.joint('spine_03', f).x - L.joint('pelvis', f).x, rest = lean(); let hit = -1, gave = 0; h.strike({ move })
      await L.go(1.2, { each: (i) => { way.push({ off: L.off(), tip: L.edge()[1] }); if (hit < 0 && told.length) hit = i; if (hit >= 0 && i <= hit + 6 && Math.abs(lean() - rest) > Math.abs(gave)) gave = lean() - rest } })
      const v = (i) => Math.hypot(...['x', 'y', 'z'].map((k) => way[i].tip[k] - way[i - 1].tip[k])) * 60, came = Math.max(v(hit - 1), v(hit)), say = `${who}, ${hold || 'fists'}, ${move} from ${gap} m`
      if (way[hit].off > (toy ? 0.22 /* short arms come as near as they can */ : 0.13)) bad.push(`${say}: ${cm(way[hit].off)} off him as it lands`); if (way[hit - 4].off < way[hit].off + 0.1) bad.push(`${say}: it was there before, ${cm(way[hit - 4].off)} off`)
      if (v(hit + 2) > Math.max(5, 0.35 * came)) bad.push(`${say}: it comes at ${came.toFixed(0)} m/s and goes on at ${v(hit + 2).toFixed(0)}`); if (hold && side && gave * side < 0.02) bad.push(`${say}: he gives way by ${cm(gave * side)}`)
    } await L.close()
  } assert.deepEqual(bad, [])
})

test('what somebody holds brings its set; a recording that a game has chosen, and a body that has none for it, keep the blow that they have', async () => {
  const shows = async (hero, move, o) => { const L = await ring(hero, o); await L.put(); L.h.strike({ move }); await L.go(0.1); const r = L.name(); await L.close(); return r }
  assert.deepEqual([await shows(`hold: { right: 'sword_1' }`, 'attack'), await shows(`hold: { right: 'axe_battle' }`, 'heavy'), await shows('', 'attack'), await shows(`hold: { left: 'shield_round' }`, 'attack2'), await shows(`hold: { right: 'pistol_1' }`, 'attack')], ['cut', 'smash', 'jab', 'cross', 'jab'])
  assert.deepEqual([await shows(`hold: { right: 'sword_1' }, moves: { attack: 'dagger' }`, 'attack'), await shows('', 'attack3', { who: 'toy_knight' }), await shows(`hold: { right: 'sword_1' }`, 'dual')], ['strikes', 'strikes', 'strikes'])
})

/** Presses, one after the other: seconds, what is held and pressed, and the stick. Says what he did, by name. */
const plays = async (L, ...parts) => { const did = []; for (const [seconds, o = {}] of parts) await L.go(seconds, { ...o, each: () => { const n = L.name(); if (n !== did.at(-1)) did.push(n) } }); return did.join(' ') }
const ON = V(0, 1), HIT = { press: ['attack'] }

test('[attack] goes on out of a sprint, a dash, a crouch, a leap and a fall, and once round himself; its numbers are those of a strike, each can be tuned and switched off', async () => {
  const SWORD = `hold: { right: 'sword_1' }`, L = await ring(SWORD), { h, f, g, told } = L, hurts = () => told.map((x) => x.i.amount), at = async (gap) => { await L.put(gap); told.length = 0 }
  await at(8); assert.match(await plays(L, [0.75, { dir: ON, hold: ['sprint'] }], [0.1, { dir: ON, hold: ['sprint'], ...HIT }], [0.8]), /dash_cut/); assert.deepEqual(hurts(), [14])
  await at(5.5); assert.match(await plays(L, [0.05, { dir: ON, press: ['dash'] }], [0.24, { dir: ON }], [0.1, HIT], [0.7]), /dash.* thrust/); assert.deepEqual(hurts(), [14])
  await at(1.7); let up = 0; assert.match(await plays(L, [0.3, { hold: ['crouch'] }], [0.1, { hold: ['crouch'], ...HIT }], [0.25]), /rising_cut/); await L.go(0.3, { each: () => { up = Math.max(up, f.pos.y) } }); assert.ok(up > 0.35, `thrown up ${up} m`); assert.deepEqual(hurts(), [12])
  await at(1.7); assert.match(await plays(L, [0.25, { press: ['jump'], hold: ['jump'] }], [0.1, HIT], [0.8]), /jump/); assert.deepEqual(hurts(), [10])
  await at(1.2); h.pos.y = 4; h._snap(); assert.match(await plays(L, [0.25], [0.1, { hold: ['crouch'], press: ['crouch', 'attack'] }], [1]), /plunge .*plunge_hit/); assert.deepEqual(hurts(), [24])
  // Two of them, one behind his back.
  const b = g.character('knight_m', { pos: [0, -1.5], hp: 1e6, tag: 'enemy', team: 'them' }); await at(1.5); b.pos.set(0, 0, -1.5); b._snap(); assert.match(await plays(L, [0.1, HIT], [1.4, { hold: ['attack'] }], [0.9]), /cut.* whirlwind/); assert.deepEqual([...new Set(told.filter((x) => x.i.amount === 18).map((x) => x.e))].length, 2); b.remove()
  await at(1.7); f.stun(1.4); await L.go(0.1); assert.match(await plays(L, [0.1, HIT], [0.7]), /finish/); assert.deepEqual(hurts(), [30]); await L.close()
  for (const [hero, want, n] of [[`${SWORD}, skills: { attack: true, dash_cut: { damage: 33 } }`, /dash_cut/, 33], [`${SWORD}, skills: { attack: true, dash_cut: false }`, /cut/, 10], [`${SWORD}, skills: false`, /cut/, 10], [`${SWORD}, handling: 'crisp'`, /cut/, 10]]) {
    const M = await ring(hero); await M.put(6.5); const did = await plays(M, [0.75, { dir: ON, hold: ['sprint'] }], [0.1, { dir: ON, hold: ['sprint'], ...HIT }], [0.8]); assert.match(did, want, hero); if (n < 33) assert.doesNotMatch(did, /dash_cut/, hero); assert.deepEqual([...new Set(M.told.map((x) => x.i.amount))], [n], hero); await M.close()
  }
})

test('blows chain: a press that comes early counts, a roll and a dash cut one short as soon as it has landed and not before, and he walks out of it when he is free', async () => {
  const L = await ring(`hold: { right: 'sword_1' }`), { h, told } = L; await L.put()
  assert.match(await plays(L, [0.1, HIT], [0.25], [0.1, HIT] /* .13 s before he is free */, [0.4], [0.1, HIT], [0.9]), /cut backhand cleave/); assert.equal(told.length, 3)
  await L.put(); assert.match(await plays(L, [0.1, HIT], [0.05, { dir: V(0, -1), press: ['roll'] }], [0.6, { dir: V(0, -1) }]), /cut roll/); assert.equal(told.length, 1, 'it has landed before he rolls')
  await L.put(); let left = -1; await L.go(0.1, HIT); await L.go(1, { dir: V(1, 0), each: (i) => { if (left < 0 && Math.abs(h.vel.x) > 0.5) left = i } }); assert.ok(left > 18 && left < 30, `he walks after ${left} steps`); await L.close()
})

test('a guard takes a blow with what he has and beats one aside; a quick step and a sway let it pass, and out of them he thrusts', async () => {
  for (const [hold, how] of [[`hold: { right: 'sword_1', left: 'shield_round' }`, 'shield'], [`hold: { right: 'claymore_red' }`, 'blade'], ['', 'fists']]) {
    const L = await ring(hold), { h, f, told } = L, UP = { hold: ['block'] }, strike = () => f.strike({ damage: 20, at: 0.4, lunge: 0.3, range: 2.4 }), chest = () => L.joint('spine_03').z - L.joint('pelvis').z
    await L.put(1.5); await L.go(0.6, UP); L.draw(); assert.equal(h.cues.now.guard.how, how); const rest = chest(); let gave = 0; h.hp = 100; strike(); await L.go(0.7, { ...UP, each: () => { gave = Math.min(gave, chest() - rest) } }); assert.equal(h.hp, 98, `${how}: nine tenths are blocked`); assert.ok(gave < -0.02, `${how}: his chest gives way by ${cm(gave)}`)
    let parried = 0; h.on('parry', () => { parried++ }); await L.put(1.5); h.hp = 100; strike(); await L.go(0.3); await L.go(0.6, UP); assert.deepEqual([parried, h.hp], [1, 100], how); assert.ok(f._fightT.next - L.g.time > 0.5, 'he sees stars')
    for (const [out, name] of [[{ dir: V(1, 0), press: ['dash'] }, 'quick_step'], [{ press: ['roll'] }, 'sway']]) { await L.put(1.5); f.rooted = 0; f._fightT.next = 0; await L.go(0.3, UP); told.length = 0; h.hp = 100; strike(); await L.go(0.3, UP); const did = await plays(L, [0.05, { ...out, hold: ['block'] }], [name === 'sway' ? 0.2 : 0.25, UP], [0.1, HIT], [0.6]); assert.match(did, new RegExp(`${name}.* thrust`), how); assert.equal(h.hp, 100, `${how}, ${name}: it goes past him`) }
    await L.close()
  }
})

test('who aims turns his chest and his arms to it and not his spine: a pistol, a rifle, a bow, up, down and to the side', async () => {
  for (const [hold, bow] of [[`right: 'pistol_1'`], [`right: 'rifle_1'`], [`left: 'bow_wood'`, true]]) {
    const L = await ring(`hold: { ${hold} }`), { h, f } = L; let level; f.remove()
    for (const [side, up] of [[0, 0], [0.5, 0], [1.4, 0.1], [-0.9, 0.1], [0, 0.5], [0, -0.45]]) {
      h.yaw = 0; h._snap(); const from = h.pos.clone().setY(1.4), at = from.clone().add({ x: Math.sin(side) * Math.cos(up) * 9, y: Math.sin(up) * 9, z: Math.cos(side) * Math.cos(up) * 9 }); h.takeAim(at); await L.go(0.8, { each: () => {} }); const say = `${hold}, ${side} aside, ${up} up`
      // Which way it points: a gun along its longest side, as all its corners have it; with a bow from the hand at the string to that at the bow.
      const r = L.joint('hand_r'), l = L.joint('hand_l'), a = at.clone(), b = at.clone().sub(r); if (bow) a.set(l.x - r.x, l.y - r.y, l.z - r.z); else a.copy(L.along(h.holding('right'))); if (a.dot(b) < 0) a.negate()
      const to = (v) => [Math.atan2(v.x, v.z), Math.atan2(v.y, Math.hypot(v.x, v.z))].map((x) => x * 57.3), [x, y] = to(a).map((v, i) => v - to(b)[i]); level ??= y /* the shape of a gun is not quite level itself */; assert.ok(Math.abs(x) < 3.5 && Math.abs(y - level) < 6, `${say}: ${x.toFixed(1)} degrees off to the side, ${(y - level).toFixed(1)} up`)
      const s = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map((n) => { const e = h.anim.bones[h.rig.index.get(n)].matrixWorld.elements; return Math.atan2(e[8], e[10]) }), twist = Math.max(...s.slice(1).map((x, i) => Math.abs(Math.atan2(Math.sin(x - s[i]), Math.cos(x - s[i])))))
      assert.ok(twist < 0.5, `${say}: one joint of his spine is twisted by ${twist.toFixed(2)}`); const lean = L.joint('head'), hip = L.joint('pelvis'), back = Math.hypot(lean.x - hip.x, lean.z - hip.z) / (lean.y - hip.y); assert.ok(back < 0.6, `${say}: his back leans by ${back.toFixed(2)}`)
    } h.takeAim(false); await L.go(0.5); assert.equal(h.cues.now.aim, undefined); await L.close()
  }
})

test('cover: he goes to the wall, wholly behind it, his back to it, low where it is low, along it with the stick, leans out where it ends, and is off it when he pulls away', async () => {
  const L = await ring(`hold: { right: 'pistol_1' }, hp: 100`, { code: `g.state.foe.pos.set(40, 0, 40); g.box({ pos: [-1.1, 1.1, 3], size: [2.2, 2.2, 0.5] }); g.box({ pos: [1.1, 0.45, 3], size: [2.2, 0.9, 0.5] })` }), { h, g } = L, back = () => { const p = L.joint('spine_03'); return 2.75 - p.z }, top = () => L.joint('head').y
  h.pos.set(-0.1, 0, 0.4); h._snap(); await L.go(0.2); assert.equal(h.why('cover'), ''); void h.do('cover'); await L.go(1.6, { each: () => {} }); assert.equal(L.name(), 'covers'); assert.ok(back() > 0.05 && back() < 0.32, `his back is ${cm(back())} off the wall`); assert.ok(Math.abs(Math.abs(h.yaw) - Math.PI) < 0.05); const tall = top()
  await L.go(1.1, { dir: V(1, 0), each: () => {} }); await L.go(0.4, { each: () => {} }); assert.ok(h.pos.x > 0.4 && top() < 0.86 && top() < tall - 0.5, `at ${h.pos.x.toFixed(2)}, his head at ${top().toFixed(2)} m`); await L.go(3, { dir: V(1, 0) }); assert.ok(h.pos.x > 1.2 && h.pos.x < 2.2, `he does not run out of it: ${h.pos.x}`)
  await L.go(4.5, { dir: V(-1, 0) }); await L.go(0.3, { each: () => {} }); const x = h.pos.x; assert.ok(x > -2.2 && x < -1.2 && top() > 1.3, `${x}, ${top()}`); h.takeAim({ x: -2, y: 1.2, z: 12 }); await L.go(0.8, { each: () => {} }); assert.ok(h.pos.x < x - 0.25, `he leans out by ${cm(x - h.pos.x)}`)
  const hand = L.joint('hand_r'); assert.equal(g.physics.ray([hand.x, hand.y, hand.z], [0, 0, 1], { max: 6, ignore: [h] }) ?? null, null, 'and has nothing before his gun'); h.takeAim(false); await L.go(0.8); assert.ok(Math.abs(h.pos.x - x) < 0.12, 'and back'); await L.go(0.4, { dir: V(0, -1) }); assert.equal(L.name(), 'go'); assert.ok(h.pos.z < 2)
  h.pos.set(20, 0, 20); h._snap(); await L.go(0.2); assert.match(h.why('cover'), /no wall/); await L.close()
})

test('from behind somebody is taken down without a sound: one arm round his neck, let to the ground, and nobody hears of it', async () => {
  const L = await ring('', { code: `const a = g.state.foe; a.hp = 60; g.guard(a, {}); g.state.other = g.guard(g.character('knight_m', { pos: [9, 6], rot: 1, hp: 60, tag: 'enemy', team: 'them' }), {})` }), { h, f, g } = L
  f.pos.set(0, 0, 1.3); f.yaw = 0; f._snap(); h.pos.set(0, 0, 0); h._snap(); await L.go(0.1); assert.equal(f.brain.takedown(h), true); let near = 9; const did = []; await L.go(1.6, { each: () => { const n = L.name(f); if (n !== did.at(-1)) did.push(n); const a = L.joint('hand_l'), b = L.joint('neck_01', f); if (n === 'taken_down') near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)) } })
  assert.ok(did.includes('taken_down'), did.join(' ')); assert.ok(near < 0.24, `his hand is ${cm(near)} from the neck`); assert.ok(f.brain.asleep > 0 && L.joint('head', f).y < 0.6, `his head is at ${L.joint('head', f).y.toFixed(2)} m`); assert.equal(L.name(), 'go'); assert.equal(g.state.other.brain.level, 'calm'); await L.close()
})
