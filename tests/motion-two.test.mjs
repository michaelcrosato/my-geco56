// Moves that take two, and what somebody feels, suffers, rides on and works with (sets/two.ts, feelings.ts, ails.ts, toys.ts, works.ts, char/borne.ts,
// char/toys.ts). The real engine without a page: rules in steps, and every picture worked out where hands are measured.
import test from './part.mjs'
import assert from './assert.mjs'
import { bare } from '../tools/bare.mjs'

const cm = (x) => `${(x * 100).toFixed(1)} cm`, V = (x, z) => ({ x, z }), STEP = 1 / 60, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
/** A lawn with two on it: the one is played, the other one stands before him and looks at him. */
async function lawn(code = '', { who = 'adventurer_f', other = 'ranger_m', tall = 0, creature = false, hp = 'hp: 100, ', view = 'third' } = {}) {
  const s = await bare(`g.plane({ size: [300, 0, 300], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, skills: true, ${hp}team: 'us', camera: { mode: '${view}', yaw: 0 } })
    const b: any = g.state.b = ${creature ? `g.creature('${other}', { pos: [0, 2.2], rot: Math.PI, ${hp}team: 'us' })` : `g.character('${other}', { pos: [0, 2.2], rot: Math.PI, ${hp}skills: true, team: 'us'${tall ? `, tall: ${tall}` : ''} })`}; ${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact'], assets: ['open_door', 'sit', 'dance2', 'dance_charleston', 'sing', 'cry', 'drums', 'guitar', 'fist_pump', 'win']`, tool: { quality: 'high' } })
  const { g } = s, h = g.state.hero, { b } = g.state, draw = () => s.frame(STEP, 1), seen = (e) => e._look.seen
  return {
    s, g, h, b, seen, name: (e) => e.motion.name,
    async go(seconds, { dir = V(0, 0), press = [], hold = [], each } = {}) { for (let i = 0, n = Math.round(seconds * 60); i < n; i++) { g.player.input.set({ dir, press: i ? [] : press, hold }); await s.tick(1); if (each) { draw(); if (each(i) === false) return i } } },
    async put(gap = 1.8, yaw = Math.PI) { g.player.input.set({ dir: V(0, 0), press: [], hold: [] }); for (const [e, z, y] of [[h, 0, 0], [b, gap, yaw]]) { e.vel.set(0, 0, 0); e.pos.set(0, 0, z); e.yaw = y; e._snap() } await s.tick(20); draw() },
    /** hero.do, and the time goes on until it is done. */
    async do(e, move, at, most = 5) { let ok; void e.do(move, at).then((x) => { ok = x }); await this.go(most, { each: () => ok === undefined }); return ok },
    /** Does it, and says when both had hold of each other, how far a hand was off its place meanwhile, and when it was over. */
    async does(move, most = 6) { let ok; void h.do(move, b).then((x) => { ok = x }); const r = { held: 0, short: 0, seconds: 0 }; await this.go(most, { each: (i) => { const H = seen(h).held, B = b._look.seen?.held; if (h.skills.by.made && H.handR && (!B || B.handR || B.handL)) { r.held++; r.short = Math.max(r.short, seen(h).short, b._look.seen?.short ?? 0) } r.seconds = i / 60; return ok === undefined } }); return { ...r, ok, why: h.why(move) } },
    async close(said = []) { assert.deepEqual(s.errors(), said); await s.close() },
  }
}

test('two of any size meet with their hands: a slap, a handshake, a hug, a hand up from the ground; both are done at the same time and stand on their own feet', async () => {
  for (const o of [{}, { who: 'ranger_m', tall: 1.15 }, { other: 'toy_knight' }, { who: 'toy_barbarian', other: 'adventurer_f' }, { who: 'real_nurse_f', other: 'real_old_m' /* drawn as before but for that */ }]) {
    const L = await lawn('', o), { h, b, g } = L
    for (const [move, least] of [['high_five', 4], ['handshake', 30], ['hug', 60], ['help_up', 25]]) for (const gap of [1, 2.4]) {
      await L.put(gap); if (move === 'help_up') { void b.do('asleep'); await L.go(1.6) } const r = await L.does(move), say = `${o.who ?? 'adventurer_f'} and ${o.other ?? 'ranger_m'}${o.tall ? ` of ${o.tall} m` : ''}, ${move} from ${gap} m`
      assert.equal(r.ok, true, `${say}: ${r.why}`); assert.ok(r.held >= least, `${say}: they hold each other for ${r.held} pictures`); assert.ok(r.short < (/toy/.test(say) ? 0.1 /* short arms come as near as they can */ : 0.06), `${say}: a hand is ${cm(r.short)} off`); assert.ok(r.seconds < 4.6, `${say}: ${r.seconds.toFixed(1)} s`)
      await L.go(0.3); assert.deepEqual([L.name(h), L.name(b)], ['go', 'go'], say); assert.ok(!h.skills.by.made && flat(h.pos, b.pos) > 0.3 && b.pos.y < 0.02, say)
    }
    // A sleeper is woken by a hand on him, and lies still until it is there, from whichever side one comes.
    if (!o.tall) for (const [from, yaw] of [[1.05, 0], [0.35, 1.57], [3.14, 3.14], [4.2, 4.4]]) { await L.put(2); b.pos.set(1.5 * Math.sin(from), 0, 1.5 * Math.cos(from)); b.yaw = yaw; b._snap(); b.afflict('sleep', { seconds: 60 }); await L.go(1.6); let ok, on = 0, woke = 0; void h.do('help_up', b).then((x) => { ok = x }); await L.go(5, { each: () => { if (L.seen(h).held.handR && L.name(h) === 'wakes') on++; if (L.name(b) !== 'asleep' && !woke) woke = on; return ok === undefined } }); assert.ok(ok && woke > 12 && !b.afflicted('sleep'), `${o.who ?? ''} from ${from}: ${ok}, a hand on him for ${woke} pictures`); await L.go(0.4) }
    // Whoever is played goes when he likes; and there is a reason when it cannot be.
    await L.put(1.2); void h.do('hug', b); await L.go(1); assert.equal(L.name(h), 'hugs'); await L.go(0.4, { dir: V(0, -1) }); assert.ok(L.name(h) === 'go' && L.name(b) === 'go' && h.pos.z < -0.2, `${L.name(h)}, ${h.pos.z}`); assert.equal(await L.do(h, 'help_up', b), false)
    // Whom nobody plays does it as well, and stays there afterwards.
    await L.put(1.8); assert.equal(await L.do(b, 'high_five', h), true); await L.go(1); assert.ok(flat(h.pos, b.pos) < 1.3 && Math.hypot(b.vel.x, b.vel.z) < 0.05, `${flat(h.pos, b.pos).toFixed(2)} m from her, ${Math.hypot(b.vel.x, b.vel.z).toFixed(1)} m/s`); await L.close()
  }
})

test('nobody stands in anybody: heads as wide as those of toys stay beside each other in a greeting, in the arms and on a back; who is too big is not lifted, and why() says so', async () => {
  for (const [who, other] of [['toy_knight', 'toy_barbarian'], ['adventurer_f', 'toy_knight'], ['toy_knight', 'goblin']]) {
    const L = await lawn('', { who, other }), { h, b } = L, wide = (c) => c._girth.head * c.height, both = wide(h) + wide(b), gap = () => { const p = h.part('head'), q = b.part('head'); p.y += wide(h); q.y += wide(b); return p.distanceTo(q) - both } /* balls that stand on their necks */
    for (const [move, least] of [['high_five', -0.03], ['handshake', -0.05], ['hug', -0.32 * both], ['help_up', -0.22 * both], ['carry', -0.2 * both]]) {
      await L.put(1.8); if (move === 'help_up') { void b.do('downed'); await L.go(1.4) } let near = 9, ok, on = 0; void h.do(move, b).then((x) => { ok = x }); await L.go(5, { each: () => { if (h.skills.by.made || h.skills.by.carries) near = Math.min(near, gap()); return ok === undefined || move === 'carry' && ++on < 50 } }); assert.ok(ok && near > least, `${who} and ${other}, ${move}: ${ok}, their heads are ${cm(-near)} in each other`); await L.go(1, { press: ['crouch'] }); await L.go(0.5)
    } await L.close()
  }
  const L = await lawn(`g.box({ pos: [0, 1.65, 22], size: [6, 3.3, 4], body: 'static' })`, { other: 'orc', tall: 2.9 }), { h, b } = L; for (const move of ['carry', 'throw', 'boost']) { await L.put(1.8); assert.equal(await L.do(h, move, b), false); assert.match(h.why(move), /too big/, move) } await L.put(1.8); assert.equal(await L.do(b, 'throw', h), true); await L.go(2); await L.close()
  // To a hand that he cannot reach however high he leaps nobody is called: she would lie there for ever.
  const far = await lawn(`g.box({ pos: [0, 2.4, 22], size: [6, 4.8, 4], body: 'static' })`); far.h.pos.set(0, 4.8, 20.5); far.b.pos.set(0, 0, 18.6); far.h._snap(); far.b._snap(); await far.go(0.4); assert.equal(await far.do(far.h, 'hand_up', far.b), false); assert.match(far.h.why('hand_up'), /reach/); await far.close()
  // Nor does he leap at it for ever when a beam keeps him from it: then she gets up again.
  const beam = await lawn(`g.box({ pos: [0, 1.65, 22], size: [6, 3.3, 4], body: 'static' }); g.box({ pos: [0, 2.2, 19.6], size: [6, 0.2, 0.8], body: 'static' })`); beam.h.pos.set(0, 3.3, 20.5); beam.b.pos.set(0, 0, 18.6); beam.h._snap(); beam.b._snap(); await beam.go(0.4); let leaps = 0; beam.b.on('move', (m) => { if (m === 'jump') leaps++ }); assert.equal(await beam.do(beam.h, 'hand_up', beam.b, 8), false); assert.ok(leaps > 0 && leaps < 4, `${leaps} leaps`); await beam.close()
})

test('an animal is stroked with the hand on its head, however big it is, and its muzzle is not in whoever strokes it; what that hand does moves no other', async () => {
  for (const kind of ['cat', 'chick', 'wolf', 'horse', 'giraffe']) {
    const L = await lawn('', { other: kind, creature: true }), { h, b } = L, V3 = h.pos.constructor, w = b._girth, k = b.height, ball = b._skin('head', 0, 0, 0, new V3()); await L.put(1.6); let off = 0, n = 0, near = 9, ok; void h.do('pet', b).then((x) => { ok = x })
    await L.go(5, { each: () => { if (h.motion.beat === 'stroke' && h.motion.t > 0.7) { n++; near = Math.min(near, flat(h.pos, b.pos) - (w.pokes + w.head + w.snout) * k); if (kind !== 'giraffe' /* she gets no higher than its chest */) off = Math.max(off, h.part('handR').distanceTo(b.local(ball.x, ball.y, ball.z)) - w.head * k) } return ok === undefined } })
    assert.ok(ok && n > 60 && off < 0.17 /* from the wrist, and the hand is lifted to come back */, `${kind}: ${ok}, her wrist is ${cm(off)} from its skin`); assert.ok(kind === 'giraffe' || near > 0.1, `${kind}: the muzzle ends ${cm(near)} before her`)
    // In a hug both hands lie on it, and she goes down on a knee only for a small one.
    await L.put(1.8); let held = 0, low = 9; ok = undefined; void h.do('hug', b).then((x) => { ok = x }); await L.go(5, { each: () => { if (h.motion.beat === 'hold' && h.motion.t > 0.9) { if (L.seen(h).held.handL && L.seen(h).held.handR) held++; low = Math.min(low, h.part('hips').y) } return ok === undefined } }); assert.ok(ok && held > 50 && (low < 0.62) === (k < 1.2), `${kind}: held for ${held}, her hips ${low.toFixed(2)} m high`)
    // It is over before its time, and the next hand lies where it should.
    await L.go(0.4); void h.do('pet', b); await L.go(1.6); await L.go(0.4, { dir: V(-1, 0) }); await L.put(1.6); void h.do('pet', b); await L.go(1.2, { each: () => !h.skills.by.b.holds.handR }); const { at } = h.skills.by.b.holds.handR.grip; assert.ok(Math.hypot(at.x, at.y, at.z) < 0.07, JSON.stringify(at)); await L.close()
  }
})

test('somebody with a big head gives a leg up: she is not in his helmet, and she goes on up while the stick is pushed on, but not when it is pulled away', async () => {
  const L = await lawn(`g.box({ pos: [0, 1.6, 21], size: [3, 3.2, 2], body: 'static' })`, { other: 'toy_knight' }), { h, b } = L, wide = b._girth.head * b.height
  for (const [push, after] of [[0, 9], [1, 0.45], [-1, 0.45]]) {
    h.pos.set(0, 0, 18.2); h.yaw = 0; b.pos.set(0, 0, 19.25); b.yaw = Math.PI; h._snap(); b._snap(); await L.go(0.3); let ok, near = 9, up = 0, t = 0; void h.do('leg_up', b).then((x) => { ok = x })
    const each = () => { t += 1 / 60; up = Math.max(up, h.pos.y); if (L.name(h) !== 'climbs') return; const m = b.part('head'); m.y += wide; for (const p of ['head', 'chest']) near = Math.min(near, h.part(p).distanceTo(m) - wide) }; await L.go(Math.min(after, 1.2), { each }); if (push) await L.go(0.9, { dir: V(0, push), each }); await L.go(2, { each: () => { each(); return ok === undefined /* it is answered when she has ground under her feet again */ } })
    assert.ok(near > 0.03, `stick ${push}: her head or her chest is ${cm(-near)} in his`); assert.ok(push < 0 ? ok === false && up < 1.5 : ok && up > 3.1, `stick ${push}: ${ok}, up to ${up.toFixed(2)}`); await L.go(1.5)
  } await L.close()
})

/** Somebody small and a giant, a grown woman and a toy: who, by whom. */
const BY = [['kid', 'big'], ['kid', 'kid'], ['adventurer_f', 'ranger_m'], ['adventurer_f', 'big'], ['toy_knight', 'big']], CAST = `g.body('kid', { build: 'child', tall: 1.05 }); g.body('big', { build: 'giant', tall: 2.35 });`
test('with a friend one always gets clearly higher than alone, by a giant higher than by one of her own size; climbs() says how high, do() says whether she is up there, and why() why not', async () => {
  const gets = {}; for (const [who, by] of BY) {
    const s = await bare(`${CAST} g.plane({ size: [300, 0, 300], mat: 'olive' }); g.state.h = g.character('${who}', { pos: [0, 0], control: true, skills: true, team: 'us' }); g.state.b = g.character('${by}', { pos: [0, 2], rot: Math.PI, skills: true, team: 'us' })`, { config: `controls: ['jump', 'crouch', 'interact']`, tool: { quality: 'high' } }), { g } = s, { h, b } = g.state; let x = -100
    for (const skills of [true, false]) {
      if (!skills) for (const word of ['ledge', 'tricks', 'wallrun']) h.skills[word] = false; await s.tick(10); const say = `${who} by ${by}${skills ? '' : ', who only leaps'}`, alone = h.climbs(), help = h.climbs(b); gets[`${who} ${by} ${skills}`] = help; assert.ok(help > alone + 0.35 * h.height, `${say}: ${help.toFixed(2)} m, and alone ${alone.toFixed(2)}`)
      for (const [i, high] of [1.9, help - 0.04, help + 0.4].entries()) {
        x += 25; g.box({ pos: [x, high / 2, 20.8], size: [8, high, 1.6], body: 'static' }); for (const [e, z, yaw] of [[h, 18.2, 0], [b, 19.2, Math.PI]]) { e.vel.set(0, 0, 0); e.pos.set(x, 0, z); e.yaw = yaw; e._snap() } await s.tick(20)
        let ok, y = 0, top = 0; void h.do('leg_up', b).then((v) => { ok = v; y = h.pos.y }); for (let t = 0; t < 400 && ok === undefined; t++) { await s.tick(1); top = Math.max(top, h.pos.y) } const up = Math.abs(y - high) < 0.06; assert.equal(ok, i < 2, `${say}, ${high.toFixed(2)} m: ${ok}, ${h.why('leg_up')}`); assert.equal(up, ok, `${say}: do() said ${ok}, and she is at ${y.toFixed(2)} of ${high.toFixed(2)} m`)
        if (!i) assert.ok(top < Math.max(high, b.height) + 0.5 * h.height, `${say}: no higher than it takes, and that was ${top.toFixed(2)} m`); if (!ok) assert.match(h.why('leg_up'), /higher than [\d.]+ m, which is as high as/, say); await s.tick(40)
      }
    } assert.deepEqual(s.errors(), []); await s.close()
  }
  for (const k of ['true', 'false']) assert.ok(gets[`adventurer_f big ${k}`] > gets[`adventurer_f ranger_m ${k}`] + 0.2 && gets[`kid big ${k}`] > gets[`kid kid ${k}`] + 1, JSON.stringify(gets))
  // Whoever throws is told when the other one is up there, or down again.
  const L = await lawn(`g.box({ pos: [0, 1.65, 22], size: [6, 3.3, 4], body: 'static' }); g.box({ pos: [30, 5, 22], size: [6, 10, 4], body: 'static' })`), { h, b } = L
  for (const [x, up] of [[0, true], [30, false]]) { h.pos.set(x, 0, 19.2); h.yaw = Math.PI; b.pos.set(x, 0, 17.6); b.yaw = 0; h._snap(); b._snap(); await L.go(0.3); let at; void h.do('boost', b).then((ok) => { at = [ok, b.pos.y > 3.2, b.grounded] }); await L.go(5, { each: () => !at }); assert.deepEqual(at, [up, up, true], `boost: ${at}`) } await L.close()
})

test('the giant\'s hands are under her foot until she flies, she leaves them no faster and no slower than she came, and is not in his head', async () => {
  const s = await bare(`${CAST} g.plane({ size: [300, 0, 300], mat: 'olive' }); g.box({ pos: [0, 2.2, 22], size: [6, 4.4, 3], body: 'static' }); g.state.h = g.character('kid', { pos: [0, 18.2], control: true, skills: true, team: 'us' }); g.state.b = g.character('big', { pos: [0, 19.2], rot: Math.PI, skills: true, team: 'us' })`, { config: `controls: ['jump', 'interact']`, tool: { quality: 'high' } }), { g } = s, { h, b } = g.state
  await s.tick(20); let ok, was, held = 0, off = 0, up = [], near = 9; void h.do('leg_up', b).then((v) => { ok = v })
  for (let t = 0; t < 300 && ok === undefined; t++) {
    await s.tick(1); s.frame(STEP, 1); const { name, beat } = h.motion, v = was && (h.pos.y - was) / STEP; was = h.pos.y; if (name === 'climbs' && beat === 'up' || name === 'boosted') { up.push([name, v]); const head = b.part('head'), foot = h.part('footL'); if (Math.abs(foot.x - head.x) + Math.abs(foot.z - head.z) < 0.3) near = Math.min(near, foot.y - head.y) }
    if (name === 'climbs' && beat === 'up') { const S = b._look.seen; if (S.held.handL && S.held.handR) held++; off = Math.max(off, S.short) }
  } const i = up.findIndex(([n]) => n === 'boosted'), jolt = Math.abs(up[i + 1][1] - up[i - 1][1]); assert.ok(ok && held > 20 && off < 0.08, `${ok}: his hands had her for ${held} pictures, at most ${cm(off)} off`); assert.ok(jolt < 2.5, `she leaves them at ${up[i + 1][1].toFixed(1)} m/s and came at ${up[i - 1][1].toFixed(1)}`); assert.ok(near > 0.1, `her foot is ${cm(near)} over the middle of his head`); await s.close()
})

test('rough: a tackle and a throw lay him on his back, and a blow of the game falls with them; a driver is dragged out of his car', async () => {
  const L = await lawn(`g.state.car = g.vehicle('real_sedan', { pos: [60, 0], rot: 0 })`), { h, b, g } = L
  for (const move of ['tackle', 'throw']) { await L.put(2.4); let hit = 0; const use = { how: move, run: () => { hit = g.time } }, t0 = g.time; assert.ok(h.skills.by.offers(move, b, use)); let down = 0; await L.go(2.4, { each: () => { if (!down && L.name(b) === 'floored') down = g.time } }); assert.ok(hit > t0 && down > t0 && Math.abs(hit - down) < 0.4, `${move}: hit after ${(hit - t0).toFixed(2)}, down after ${(down - t0).toFixed(2)}`); await L.go(1.6); assert.deepEqual([L.name(h), L.name(b)], ['go', 'go'], move) }
  const { car } = g.state; await L.go(0.5); car.enter(b, false); h.pos.copy(car.pos).x += 2.4; h._snap(); await L.go(0.2); let held = 0, sits; void car.board(h).then((ok) => { sits = ok }); await L.go(3.4, { each: () => { if (L.name(b) === 'hauled' && L.seen(h).held.handL) held++ } }); assert.ok(sits && held > 10 && car.rider === h && !b.parent && b.alive, `${sits}, held for ${held}`); await L.close()
})

test('somebody is carried: on the back, in both arms, over a shoulder, an animal too; he weighs, hands stay on him, and he is where he was set down, awake or asleep', async () => {
  for (const [how, o, before] of [['carry', {}, ''], ['carry', {}, 'asleep'], ['shoulder', {}, ''], ['shoulder', {}, 'asleep'], ['carry', { tall: 1 }, ''], ['carry', { other: 'fox', creature: true }, '']]) {
    const L = await lawn('', o), { h, b } = L, say = `${how}${before ? `, ${before}` : ''}${o.tall ? ', a child' : o.other ?? ''}`; await L.put(1.6); if (before) { b.afflict('sleep', { seconds: 30 }); await L.go(1.6) }
    assert.equal(await L.do(h, how, b), true, `${say}: ${h.why(how)}`); assert.equal(L.name(b), 'borne', say); let short = 0, off = 0, on = 0; await L.go(1.6, { dir: V(1, 0), each: (i) => { if (i < 12) return; short = Math.max(short, L.seen(h).short); off = Math.max(off, flat(h.pos, b.pos)); if (L.seen(h).held.handR) on++ } })
    const pace = Math.hypot(h.vel.x, h.vel.z); assert.ok(on > 75 && short < 0.09, `${say}: hands on him for ${on}, ${cm(short)} off`); assert.ok(off < 0.62 && b.pos.y > (o.creature || o.tall ? 0.1 : -0.05), `${say}: ${off.toFixed(2)} m from him, ${b.pos.y.toFixed(2)} up`); let about = 0; await L.go(0.5, { dir: V(-1, 0), each: () => { about = Math.max(about, L.seen(h).short) } }); assert.ok(about < (o.creature ? 0.21 /* an animal bends as it comes round, for some pictures */ : 0.06), `${say}: ${cm(about)} off as she turns about`); assert.ok(pace < (o.tall || o.creature ? 5.2 : 4) && pace > 2.6, `${say}: ${pace.toFixed(1)} m/s`)
    await L.go(0.4); let fast = 0, low = 9, was; await L.go(before ? 2 : 1, { press: ['crouch'], each: () => { const { y } = b.part('hips'); if (was) fast = Math.max(fast, (was - y) * 60); was = y; low = Math.min(low, y) } }); assert.equal(L.name(b), before || 'go', say); if (before) assert.ok(fast < 3 && was - low < 0.07, `${say}: he is dropped, ${fast.toFixed(1)} m/s, and comes up again by ${cm(was - low)}`); assert.ok(b.pos.y < 0.06 && flat(h.pos, b.pos) > 0.3 && h.pace === 1 && !h.skills.by.carries, `${say}: at ${b.pos.y.toFixed(2)}, ${flat(h.pos, b.pos).toFixed(2)} m off`); if (o.creature) { void b.do('dance'); await L.go(0.4); assert.ok(b._pose.plays.some((p) => p.move.name === 'dance'), 'it dances in its own way') } await L.close()
  }
})

test('who carries whom is seen and felt: a strong one goes on with a woman in his arms, she goes slowly under him, bends, and leaps lower', async () => {
  const of = async (who, other) => { const L = await lawn('', { who, other }), { h, b } = L; await L.put(1.6); await L.do(h, 'carry', b); await L.go(1.2, { each: () => {} }); const lean = () => { const c = h.part('chest'), p = h.part('hips'); return Math.atan2((c.x - p.x) * Math.sin(h.yaw) + (c.z - p.z) * Math.cos(h.yaw), c.y - p.y) }, stood = lean(); await L.go(2, { dir: V(0, 1) }); const v = Math.hypot(h.vel.x, h.vel.z); await L.go(1); const y = h.pos.y; let high = 0; await L.go(1, { press: ['jump'], hold: ['jump'], each: () => { high = Math.max(high, h.pos.y - y) } }); await L.close(); return { stood, v, high } }
  const she = await of('farmer_f', 'blacksmith'), he = await of('blacksmith', 'farmer_f'), say = JSON.stringify([she, he]); assert.ok(she.v < 0.75 * he.v && she.high < 0.6 * he.high && she.high > 0.2, say); assert.ok(she.stood > he.stood + 0.03 && he.stood > 0.2 /* 0.14 with nobody on his back */, say)
})

test('up a wall together: a leg up carries over three metres and more, a hand from above fetches whom his own leap does not; hand in hand they run at one pace; what one throws the other catches', async () => {
  const L = await lawn(`g.box({ pos: [0, 1.65, 22], size: [6, 3.3, 4], body: 'static' }); const ball: any = g.state.ball = g.ball({ r: 0.2, pos: [40, 0.2, 0], body: 'dynamic' }); g.carry(ball)`), { h, b, g } = L, wall = 20
  h.pos.set(0, 0, wall - 2.4); h.yaw = 0; b.pos.set(0, 0, wall - 0.75); b.yaw = Math.PI; h._snap(); b._snap(); await L.go(0.3); assert.equal(await L.do(h, 'leg_up', b), true); await L.go(2); assert.ok(h.pos.y > 3.2 && h.pos.z > wall, `she is at ${h.pos.y.toFixed(2)}, ${h.pos.z.toFixed(2)}`)
  void h.do('hand_up', b); let held = 0; await L.go(6, { each: () => { if (L.name(b) === 'pulled_up' && L.seen(b).held.handR && L.seen(h).held.handR) held++; return b.pos.y < 3.2 || L.name(b) !== 'go' } }); assert.ok(b.pos.y > 3.2 && b.pos.z > wall && held > 25, `he is at ${b.pos.y.toFixed(2)}, held for ${held}`)
  // Down there the hand is where it can be taken, whoever lies there; and only when he stands beside her has she done it.
  b.pos.set(0, 0, wall - 1.4); b._snap(); h.pos.set(0, 3.3, wall + 0.5); h._snap(); await L.go(0.4); let up; void h.do('hand_up', b).then((x) => { up = { ok: x, y: b.pos.y } }); let lack = 9; await L.go(8, { each: () => { const P = h.skills.by.b.pair; if (P && L.name(h) === 'pulls_up' && h.motion.beat === 'catch' && h.motion.t > 0.12) lack = Math.min(lack, h.part('handR').distanceTo(P.meet.now)); return !up } }); assert.ok(up.ok && up.y > 3.2 && lack < 0.13, `${JSON.stringify(up)}, her wrist is ${cm(lack)} from the place`)
  // Whom one throws up stops there, a step in from the edge: nobody steers him.
  h.pos.set(0, 0, wall - 0.75); h.yaw = Math.PI; b.pos.set(0, 0, wall - 2.4); b.yaw = 0; h._snap(); b._snap(); await L.go(0.3); assert.equal(await L.do(h, 'boost', b), true); await L.go(5); assert.ok(b.pos.y > 3.2 && b.pos.z > wall + 0.15 && b.pos.z < wall + 1.5 && b.speed && Math.hypot(b.vel.x, b.vel.z) < 0.1, `he is at ${b.pos.y.toFixed(2)}, ${(b.pos.z - wall).toFixed(2)} m in`)
  // Wherever the two stand by that wall, each goes to his place, not through the other one: she is up there, and not thrown backwards.
  for (const [move, hz, bx, bz] of [['leg_up', -0.8, 0, -2.1], ['leg_up', -1, 0.4, -2.4], ['boost', -2, 0, -0.8]]) { h.pos.set(0, 0, wall + hz); b.pos.set(bx, 0, wall + bz); h.yaw = b.yaw = 0; h._snap(); b._snap(); await L.go(0.3); const up = move === 'boost' ? b : h; let near = 9, ok; void h.do(move, b).then((x) => { ok = x }); await L.go(6, { each: () => { if (up.pos.y < 0.3) near = Math.min(near, flat(h.pos, b.pos)); return ok === undefined } }); await L.go(2); assert.ok(ok && up.pos.y > 3.2 && near > 0.45, `${move} from ${hz}, ${bz}: ${ok}, up to ${up.pos.y.toFixed(2)}, ${near.toFixed(2)} m from each other`) }
  // Hand in hand their arms hang: bent any more, an elbow would come out of a back.
  await L.put(1.4); assert.equal(await L.do(h, 'lead', b), true); await L.go(1, { each: () => {} }); for (const [e, side, k] of [[h, 'L', 1], [b, 'R', -1]]) { const p = e.part('forearm' + side).sub(e.part('arm' + side)), into = -k * (p.x * Math.cos(e.yaw) - p.z * Math.sin(e.yaw)); assert.ok(into < 0.045 * e.height, `an elbow is ${cm(into)} further in than its shoulder`) }
  let far = 0, on = 0; await L.go(2.5, { dir: V(-1, 0), each: (i) => { if (i > 40) { far = Math.max(far, flat(h.pos, b.pos)); if (L.seen(b).held.handR) on++ } } }); assert.ok(Math.hypot(b.vel.x, b.vel.z) > 5 && far < 1.1 && on > 95, `${far.toFixed(2)} m apart, held for ${on}`); assert.equal(h.skills.by.says, 'Let go'); await L.go(0.5, { press: ['interact'] }); assert.ok(!h.skills.by.made)
  const { ball } = g.state; await L.put(6); ball.pos.set(0.7, 0.2, 0.5); ball._snap(); await L.go(0.2); await L.do(h, 'lift', ball); await L.go(0.5); h.yaw = 0; let got = 0; b.on('catch', () => { got = g.time }); const t0 = g.time; await L.do(h, 'toss'); await L.go(1.5); assert.ok(got > t0 && got - t0 < 1.4 && b.skills.by.carries && flat(ball.pos, b.pos) < 0.9, `caught after ${(got - t0).toFixed(2)} s`); await L.close()
})

test('feelings go over his legs: he dances at the pace he walks, to the beat, and stops for the next thing; who weeps gets up by the stick', async () => {
  const L = await lawn(), { h, b, g } = L; await L.put(6); assert.equal(await L.do(h, 'dance'), true); await L.go(1); assert.equal(h.skills.by.job, 'dance'); await L.go(1, { dir: V(0.5, 0) }); assert.ok(h.pos.x > 1.2 && h.skills.by.job === 'dance', `he walks on, ${h.pos.x.toFixed(2)} m`)
  // It ends as the page says: by the stick pushed anew, all the way, and by any button, which does what it is for.
  await L.go(0.4); await L.go(0.4, { dir: V(1, 0) }); assert.equal(h.skills.by.job, ''); for (const press of ['roll', 'jump', 'crouch']) { await L.put(6); await L.do(h, 'dance'); await L.go(0.6); await L.go(0.3, { press: [press] }); assert.equal(h.skills.by.job, '', press) } await L.put(6); await L.do(h, 'sing'); await L.go(0.6); h.stop(); await L.go(0.1); assert.equal(h.skills.by.job, '')
  // Two who begin at different times are in the same step.
  await L.put(4); void h.do('sing'); await L.go(0.7); void b.do('sing'); await L.go(1.5, { each: () => {} }); const A = h._look.pose.G, B = b._look.pose.G; let off = 0; for (const i of [3, 7, 8, 11, 12]) off = Math.max(off, 1 - Math.abs([0, 1, 2, 3].reduce((s, k) => s + A[i * 4 + k] * B[i * 4 + k], 0))); assert.ok(off < 0.02, `they are ${off.toFixed(3)} apart`)
  await L.put(4); void h.do('weep'); await L.go(1.2); assert.equal(h.skills.by.job, 'weep'); await L.go(1.2, { dir: V(0, -1) }); assert.ok(h.skills.by.job === '' && h.pos.z < -0.5); await L.close()
})

test('what ails him shows in his way: a drunk one strays, who sleeps lies there until a blow, a friend or a button wakes him, and fear makes him run', async () => {
  const L = await lawn(), { h, b, g } = L; await L.put(60); await L.go(3, { dir: V(0, 0.5) }); assert.ok(Math.abs(h.pos.x) < 0.02); await L.put(60); h.afflict('drunk', { seconds: 9 }); let aside = 0; await L.go(6, { dir: V(0, 0.5), each: () => { aside = Math.max(aside, Math.abs(h.pos.x)) } }); assert.ok(aside > 0.25 && h.pos.z > 4, `${aside.toFixed(2)} m aside, ${h.pos.z.toFixed(1)} on`); h.cure(); await L.go(0.2)
  await L.put(2); h.afflict('sleep', { seconds: 30 }); await L.go(0.6); await L.go(2, { dir: V(0, 1) }); assert.ok(L.name(h) !== 'asleep' && !h.afflicted('sleep'), 'the stick wakes him'); await L.put(2); b.afflict('sleep', { seconds: 30 }); await L.go(2); assert.equal(L.name(b), 'asleep'); b.hurt(5); await L.go(1.2); assert.ok(L.name(b) !== 'asleep' && !b.afflicted('sleep'), 'a blow wakes him')
  await L.put(2); b.afflict('sleep', { seconds: 30 }); await L.go(2); assert.equal((await L.does('help_up')).ok, true); assert.ok(!b.afflicted('sleep')); await L.put(3); b.team = 'foe'; b.afflict('fear', { seconds: 3, from: h }); await L.go(2); assert.ok(flat(h.pos, b.pos) > 6, `he has run ${flat(h.pos, b.pos).toFixed(1)} m`); await L.close()
  // Whoever has no health falls asleep and is dizzy all the same; what takes health is told. In a bed he sleeps where he is, and gets out of it by himself when somebody has woken him.
  const P = await lawn(`g.state.bed = g.box({ pos: [0, 0.25, 6], size: [2.1, 0.5, 1], body: 'static' })`, { hp: '' }), { bed } = P.g.state; await P.put(2); assert.ok(P.b.afflict('dizzy') && P.b.afflicted('dizzy') && !P.b.afflict('poison')); P.b.cure(); P.b.pos.set(0, 0, 4.6); P.b._snap(); await P.do(P.b, 'lie', bed); await P.go(1.6); assert.equal(P.name(P.b), 'lying'); const at = { ...P.b.pos }; assert.ok(P.b.afflict('sleep', { seconds: 60 })); await P.go(1); assert.ok(P.name(P.b) === 'lying' && flat(at, P.b.pos) < 0.01, 'the sleep leaves him in his bed')
  P.h.pos.set(1.5, 0, 3); P.h._snap(); assert.equal(await P.do(P.h, 'help_up', P.b, 8), true); await P.go(1.6); assert.ok(P.name(P.b) === 'go' && !P.b.afflicted('sleep'), P.name(P.b))
  // What is only played ends with stop(); from the ground he gets up when that is meant by name.
  for (const m of ['dizzy', 'sick']) { void P.b.do(m); await P.go(0.6); assert.equal(P.b.skills.by.job, m); P.b.stop(); await P.go(0.2); assert.equal(P.b.skills.by.job, '') } void P.b.do('downed'); await P.go(1.4); P.b.stop(); await P.go(0.2); assert.equal(P.name(P.b), 'downed'); P.b.stop('downed'); await P.go(1.4); assert.equal(P.name(P.b), 'go'); await P.close()
})

test('a move that is asked for in the first moment of a game begins as soon as both have the ground under their feet', async () => {
  const L = await lawn(`g.state.said = []; const say = (p) => void p.then((ok) => { g.state.said.push(ok) }); b.pos.z = 1.8; say(b.do('hug', hero)); say(g.character('farmer_f', { pos: [8, 0], skills: true }).do('carry', g.character('farmer_m', { pos: [8, 1.5], skills: true }))); say(g.character('farmer_f', { pos: [16, 0], skills: true }).do('carry'))`), { said } = L.g.state
  await L.go(4); assert.deepEqual([...said].sort(), [false, true, true] /* the third has nobody to carry */); await L.close()
})

test('toys: a board outruns him, turns in arcs, jumps and stays under his feet, a wall throws him off it; a sledge needs a hill; an instrument sounds while he plays it', async () => {
  const L = await lawn(`g.state.t = { board: g.toy('board', { pos: [0, 20] }), sledge: g.toy('sledge', { pos: [30, 0] }), skates: g.toy('skates', { pos: [0, 40] }), drum: g.toy('drum', { pos: [0, 60] }) }; g.box({ pos: [0, 1, 110], size: [30, 2, 1], body: 'static' }); g.box({ pos: [30, 2, -24], size: [8, 0.5, 40], rot: [-0.2, 0, 0], body: 'static' }); g.rail([[-20, 0.7, 28], [-20, 0.7, 40]])`), { h, b, g } = L, { board, sledge, skates, drum } = g.state.t; b.pos.set(-50, 0, 0); b._snap(); const heard = []; for (const what of ['enter', 'exit']) drum.on(what, () => heard.push(what))
  const at = async (x, z) => { await L.go(3, { each: () => L.name(h) !== 'go' }); h.vel.set(0, 0, 0); h.pos.set(x, g.physics.ground(x, z, 20, h)?.y ?? 0, z); h.yaw = 0; h._snap(); await L.go(0.3) }
  await at(0, 19); assert.equal(await L.do(h, 'ride', board), true); await L.go(3.5, { dir: V(0, 1) }); const fast = h.vel.z; assert.ok(L.name(h) === 'rides' && fast > 6.6 && fast < 9, `${fast.toFixed(1)} m/s`); await L.go(0.25, { dir: V(1, 0) }); assert.ok(h.vel.z > 3 && h.vel.x > 1, 'an arc, no corner'); await L.go(0.2, { press: ['jump'], dir: V(0, 1) }); assert.ok(h.pos.y > 0.4 && flat(board.pos, h.pos) < 0.05); await L.go(1, { dir: V(0, 1) }); assert.equal(L.name(h), 'rides'); await L.go(9, { dir: V(-h.pos.x * 0.02, 1), each: () => !!board.data.$rider }); assert.ok(!board.data.$rider && h.pos.z > 106, `thrown off at ${h.pos.z.toFixed(1)}`)
  board.pos.set(-20, 0, 20); board._snap(); await at(-20, 19); await L.do(h, 'ride', board); await L.go(4, { dir: V(0, 1), each: () => h.pos.z < 25.6 }); let low = 9, high = -9; await L.go(0.75, { dir: V(0, 1), press: ['jump'] }); assert.equal(L.name(h), 'rail'); await L.go(0.4, { dir: V(0, 1), each: () => { low = Math.min(low, board._ob.position.y - 0.7); high = Math.max(high, board._ob.position.y - 0.7) } }); assert.ok(low > -0.045 && high < 0.03, `on a rail the board is ${cm(low)} to ${cm(high)} over it`); await L.go(2, { dir: V(0, 1) }); await L.do(h, 'gets_off')
  await at(0, 39.5); await L.do(h, 'ride', skates); await L.go(4, { dir: V(0, 1) }); assert.ok(h.vel.z > 7.5, `${h.vel.z.toFixed(1)} m/s on skates`); assert.equal(await L.do(h, 'gets_off'), true); assert.ok(!skates.data.$rider)
  await at(30, 0); await L.do(h, 'ride', sledge); await L.go(1.5, { dir: V(0, 1) }); assert.ok(h.vel.z < 2.4, 'hands push it slowly'); await L.do(h, 'gets_off'); const up = g.physics.ground(30, -6, 20, h).y; sledge.pos.set(30, up, -6); sledge._snap(); await at(30, -5.4); await L.do(h, 'ride', sledge); await L.go(2.2, { dir: V(0, -0.3) }); const down = Math.hypot(h.vel.x, h.vel.z); assert.ok(down > 3.4, `${down.toFixed(1)} m/s down the hill`); await L.do(h, 'gets_off')
  await at(0, 59.3); const n = g.audio.log.length; assert.equal(await L.do(h, 'drums', drum), true); await L.go(3); assert.ok(g.audio.log.length - n > 4, `${g.audio.log.length - n} strokes`); assert.ok(drum.data.$rider === h); await L.go(0.5, { press: ['interact'] }); assert.ok(!drum.data.$rider && drum.pos.y < 0.3); assert.deepEqual(heard, ['enter', 'exit']); assert.ok(!L.s.errors(true).some((x) => /no event/.test(x)), 'nobody says that there are no such events'); await L.close()
})

test('what is in hand says what [use] does; a fish is told of when there is one; and can() knows moves that have no recording', async () => {
  const L = await lawn(`g.water({ area: { at: [0, 12], r: 7 }, level: 0.6 }); g.state.t = { rod: g.toy('rod', { pos: [0.4, 3] }), board: g.toy('board', { pos: [20, 1] }) }; g.creature('fox', { pos: [30, 30] }); g.state.third = g.character('farmer_f', { pos: [60, 0], skills: true }); g.state.crawler = g.character('real_crawler', { pos: [40, 40], hp: 50, skills: true })`), { h, b, g } = L, { rod, board } = g.state.t, says = () => g.player.data.$says; b.pos.set(-50, 0, 0); b._snap()
  const told = []; h.on('bite', () => told.push('bite')); h.on('fish', (x) => told.push(x === rod ? 'fish' : `fish without one: ${x}`)); h.pos.set(0, 0, 2.6); h.yaw = 0; h._snap(); await L.go(0.4); assert.equal(says(), 'Fish'); await L.go(0.2, { press: ['interact'] }); await L.go(3, { each: () => says() !== 'Reel in' }); assert.equal(says(), 'Reel in'); await L.go(12, { each: () => says() !== 'Pull!' }); assert.deepEqual([says(), told], ['Pull!', ['bite']]); await L.go(0.1, { press: ['interact'] }); await L.go(3); assert.deepEqual(told, ['bite', 'fish'])
  h.pos.set(20, 0, 0); h._snap(); await L.go(0.4); assert.equal(says(), 'Ride'); await L.go(1.2, { press: ['interact'] }); assert.equal(says(), 'Get off'); await L.go(0.6, { press: ['interact'] }); assert.ok(!board.data.$rider && L.name(h) === 'go')
  // Hand in hand it lets go. Of whom somebody else has hold nothing is offered, and a crouch that sets somebody down does not stay down on glass.
  g.use(b, { label: 'Take hands', run: () => {} }); const { third } = g.state, seat = g.inputs.devices.seat(g.player); await L.put(1.5); for (const e of [h, b]) { e.pos.x = -20; e._snap() } await L.go(0.4); assert.equal(says(), 'Take hands'); await L.go(1.2, { press: ['interact'] }); assert.equal(says(), 'Let go'); await L.go(0.6, { press: ['interact'] }); assert.ok(!h.skills.by.made); assert.equal(says(), 'Take hands')
  third.pos.set(b.pos.x + 1.2, 0, b.pos.z + 1); third._snap(); b.afflict('sleep', { seconds: 60 }); await L.go(2); assert.equal(await L.do(third, 'carry', b), true); h.pos.set(third.pos.x, 0, third.pos.z - 1.4); h._snap(); await L.go(0.3); assert.equal(says(), undefined, 'he is in her arms'); await L.do(third, 'set_down'); third.pos.set(60, 0, 0); third._snap(); await L.go(0.3); assert.equal(seat.low, true); assert.equal(await L.do(h, 'carry', b), true); await L.go(0.2); assert.equal(seat.low, false); await L.go(2, { press: ['crouch'] }); assert.equal(seat.low, true); b.cure(); await L.go(1); b.pos.set(-50, 0, 0); b._snap()
  assert.deepEqual(['high_five', 'fish', 'saw', 'dance2', 'nothing'].map((m) => h.can(m)), [true, true, true, true, false]); assert.throws(() => h.play('hug'), /not? recording|no recording/); const { crawler } = g.state; assert.equal(crawler.can('hug'), false); assert.equal(await L.do(crawler, 'hug', h), false); assert.equal(await L.do(h, 'hug', crawler), false); await L.close()
})

test('tools lie where the work wants them: a broom with its brush on the floor and its stick in both hands, a saw along its cut; the blow is heard when it falls, once', async () => {
  const L = await lawn(`g.state.beam = g.model((m: any) => { m.paint('wood'); m.box(1.6, 0.16, 0.2).at(0, 0.72) }, { shape: 'box' }).put({ pos: [0, 1.4], name: 'beam' }); g.state.broom = g.model((m: any) => { m.paint('wood'); m.cylinder(0.014, 1.4).at(0, 0.75); m.box(0.4, 0.1, 0.08).at(0, 0.05) }).copy(); g.state.saw = g.model((m: any) => { m.paint('metal'); m.box(0.004, 0.09, 0.5).at(0, 0.08, 0.33); m.paint('wood'); m.box(0.03, 0.16, 0.12).at(0, 0.08, 0.02) }).copy()`), { h, b, g } = L; b.pos.set(-50, 0, 0); b._snap()
  const ends = (o) => { const l = []; o.updateWorldMatrix(true, true); o.traverse((x) => { const P = x.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) l.push(h.pos.clone().fromBufferAttribute(P, i).applyMatrix4(x.matrixWorld)) }); return l }
  h.pos.set(20, 0, 0); h._snap(); h.hold('right', g.state.broom); await L.go(0.2); void h.do('sweep'); let low = 0, high = 9; await L.go(1.6, { hold: ['interact'], each: (i) => { if (i < 24 || i % 6) return; const y = Math.min(...ends(h.holding('right')).map((p) => p.y)); low = Math.max(low, y); high = Math.min(high, y) } }); assert.ok(low < 0.06 && high > -0.05, `the brush is ${cm(high)} to ${cm(low)} over the floor`)
  h.pos.set(0, 0, 0.2); h.yaw = 0; h._snap(); h.hold('right', g.state.saw); await L.go(0.3); let hit, heard = 0; h.on('work', (_e, p) => { hit = p; heard = g.audio.log.length }); void h.do('saw', g.state.beam); let near = 0, n = 0; await L.go(2.4, { hold: ['interact'], each: (i) => { if (!hit || i % 5) return; n++; const l = ends(h.holding('right')).sort((p, q) => p.z - q.z), a = l[0], z = l[l.length - 1], k = Math.min(1, Math.max(0, (hit.z - a.z) / (z.z - a.z))); near = Math.max(near, Math.hypot(a.x + (z.x - a.x) * k - hit.x, (a.z + (z.z - a.z) * k) - hit.z)) } })
  assert.ok(n > 8 && near < 0.09, `the blade is ${cm(near)} from its cut, ${n} pictures`); assert.ok(L.seen(h).held.handL && heard > 0, 'one hand holds the beam'); await L.close()
})

test('seen through his own eyes hands meet in the picture: a little below them, before him and rather to his right', async () => {
  const L = await lawn('', { view: 'first' }), { h, b } = L; for (const [move, beat, low] of [['high_five', 'rest', 0.16], ['handshake', 'shake', 0.32]]) for (const lead of [true, false]) {
    await L.put(1.8); let at; void (lead ? h.do(move, b) : b.do(move, h)); await L.go(3, { each: () => { const P = h.skills.by.b.pair; if (P && h.motion.beat === beat && h.motion.t > 0.32 && !at) { const x = P.meet.now.x - h.pos.x, z = P.meet.now.z - h.pos.z, s = Math.sin(h.yaw), c = Math.cos(h.yaw); at = { down: h.eye - P.meet.now.y, ahead: x * s + z * c, right: z * s - x * c } } return !at } })
    assert.ok(at && at.down > 0.02 && at.down < low && at.ahead > 0.38 && at.ahead < 0.62 && at.right > 0 && at.right < 0.16, `${move}, ${lead ? 'she' : 'he'} begins: ${JSON.stringify(at)}`); await L.go(1)
  } await L.close()
})

test('two friends: whom nobody plays comes along, makes a step of his hands at a wall, helps up and dances with her; the button says what the other one needs', async () => {
  const L = await lawn(`g.box({ pos: [0, 1.6, 12], size: [8, 3.2, 8], body: 'static' }); const said: string[] = g.state.said = []; g.buddies(hero, b, { run: (what: string) => { said.push(what) } }); const crate: any = g.state.crate = g.box({ pos: [90, 0.25], size: 0.5, body: 'dynamic' }); g.carry(crate, { throw: 0 })`), { h, b, g } = L, says = () => g.players[0].data.$says, until = (f, most = 6) => L.go(most, { each: () => !f() })
  // Where she stops he stops beside her, never in the quarter from which she is seen, also when she carries something.
  const { said, crate } = g.state, beside = async (what) => { for (const dir of [V(0, 1), V(0.6, 0.8), V(-0.6, 0.8), V(1, 0)]) { await L.go(1.3, { dir }); await L.go(1.6); const off = Math.abs(Math.atan2(b.pos.x - h.pos.x, b.pos.z - h.pos.z)), d = flat(b.pos, h.pos); assert.ok(d < 2.3 && (off < 1.95 || d > 4.5), `${what}: ${d.toFixed(1)} m from her, ${off.toFixed(1)} radians round from where the picture looks`) } }
  h.pos.set(40, 0, 0); b.pos.set(41, 0, 1); h._snap(); b._snap(); await L.go(0.6); await beside('with empty hands'); crate.pos.copy(h.pos).z += 0.7; crate._snap(); await L.go(0.2); await L.do(h, 'lift', crate); await L.go(0.6); assert.ok(h.skills.by.carries); await beside('with a crate'); await L.do(h, 'set_down'); await L.go(0.6); crate.pos.x = 90; crate._snap()
  await L.put(2); assert.equal(says(), 'High five'); await L.go(1.05, { dir: V(0, 1) }); assert.ok(h.pos.z > 5 && h.pos.z < 8, `she is at ${h.pos.z}`); h.pos.set(0, 0, 7.5); h.yaw = 0; h._snap(); await until(() => L.name(b) === 'cups'); assert.equal(L.name(b), 'cups'); await L.go(0.2); assert.equal(says(), 'Leg up')
  await L.go(0.1, { press: ['interact'] }); await until(() => h.pos.y > 3.1 && h.grounded); assert.ok(h.pos.y > 3.1, `up at ${h.pos.y.toFixed(2)}`); await L.go(0.6); assert.equal(says(), 'Pull up'); await L.go(0.1, { press: ['interact'] }); await until(() => b.pos.y > 3.1 && L.name(b) === 'go', 8); assert.ok(b.pos.y > 3.1, `he is at ${b.pos.y.toFixed(2)}`)
  h.pos.set(0, 3.2, 12); b.pos.set(0, 3.2, 13.4); h.yaw = 0; h._snap(); b._snap(); await L.go(1); void b.do('downed'); await L.go(1.6); assert.equal(says(), 'Help up'); await L.go(0.1, { press: ['interact'] }); await until(() => L.name(b) === 'go' && !h.skills.by.made); assert.equal(L.name(b), 'go')
  await L.go(1); void h.do('downed'); await L.go(1); assert.equal(L.name(h), 'downed'); await until(() => L.name(h) === 'go', 8); assert.equal(L.name(h), 'go', 'he helps her by himself'); assert.deepEqual(said, ['Leg up', 'Pull up', 'Help up', 'Help up'], 'told of each deed once, by its own name'); await L.go(3); void h.do('dance'); await L.go(1); assert.equal(b.skills.by.job, 'dance'); await L.go(0.4, { dir: V(1, 0) }); assert.equal(h.skills.by.job, ''); await L.go(0.4); assert.equal(b.skills.by.job, '', 'he stops when she does')
  assert.throws(() => g.buddies(h, g.box({ pos: [30, 1] })), /no moves of his own/); await L.close()
})

test('a friend makes a step of his hands at a wall that stands aslant as well, though whoever came to it goes along it and looks past it', async () => {
  for (const turn of [0.3, -0.5, 0.9]) {
    const L = await lawn(`g.box({ pos: [0, 1.6, 12], size: [14, 3.2, 1.2], rot: ${turn}, body: 'static' }); const S = g.state; S.did = []; g.buddies(hero, b, { greets: [], run: (what: string) => { S.did.push(what) } })`), { h, b, g } = L
    h.pos.set(0, 0, 6); h.yaw = 0; b.pos.set(1, 0, 4.6); h._snap(); b._snap(); await L.go(1.3, { dir: V(0, 1) }); await L.go(5, { each: () => L.name(b) !== 'cups' }); assert.equal(L.name(b), 'cups', `turned by ${turn}`); await L.go(0.3); assert.equal(g.player.data.$says, 'Leg up'); await L.go(0.1, { press: ['interact'] }); await L.go(2.4); assert.deepEqual(g.state.did, ['Leg up']); assert.ok(h.pos.y > 3.1, `${h.pos.y} m up`); await L.close()
  }
})
test('nobody is offered himself, and what the game offers of a friend on another button stands beside what the two can do; on the same button the need of the moment comes first, unless the game prefers its own', async () => {
  // Carried one can be by the others only: she has her button for the chest, and so has the computer when it plays her.
  const C = await lawn(`g.state.n = 0; g.carry(hero, { hold: 'back', throw: 0, label: 'Carry Ann' }); g.use(hero, { label: 'Hug', run: () => { g.state.n += 100 } }); g.use(g.prop('chest', { pos: [0, 1.4], rot: Math.PI, tag: 'chest' }), { label: 'Open', run: () => { g.state.n++ } })`); C.b.pos.set(-9, 0, 0); C.b._snap()
  await C.go(0.4); assert.equal(C.g.player.data.$says, 'Open'); await C.go(1.2, { press: ['interact'] }); assert.equal(C.g.state.n, 1); C.b.pos.set(0, 0, -1.2); C.b.yaw = 0; C.b._snap(); assert.equal(await C.do(C.b, 'carry', C.h), true, 'and the others carry her')
  // Never give an entity to assert.equal: if it fails, Node writes out both of them, and with them the whole engine, until there is no memory left.
  C.g.use(C.b, { label: 'Hug', run: () => {} }); C.b.pos.set(20, 0, 0); C.b._snap(); await C.go(0.5); assert.ok(C.h.carriedBy === C.b && flat(C.h.pos, C.b.pos) < 0.6, 'she is still on his back, also when he has been put elsewhere'); assert.equal(C.g.player.data.$says, undefined, 'on his back she is not offered to hug him'); await C.close()
  const wall = `g.box({ pos: [0, 1.6, 12], size: [8, 3.2, 8], body: 'static' }); const S = g.state; S.did = []; g.buddies(hero, b, { run: (what: string) => { S.did.push(what) } }); g.on('usable', (_p: any, u: any, more: any) => { S.now = [u?.label ?? '', ...(more ?? []).map((o: any) => o.action + ': ' + o.label)] });`
  for (const [own, sees, does] of [["action: 'dash', prefer: -1", ['Leg up', 'dash: Whistle'], ['Leg up']], ["prefer: -1", ['Leg up'], ['Leg up']], ["prefer: 3", ['Whistle'], ['whistled']]]) {
    const L = await lawn(`${wall} g.use(b, { label: 'Whistle', ${own}, run: () => { S.did.push('whistled') } })`), { h, b, g } = L, S = g.state; h.pos.set(0, 0, 7.5); h.yaw = 0; b.pos.set(1, 0, 6); h._snap(); b._snap(); await L.go(4, { each: () => L.name(b) !== 'cups' }); await L.go(0.3); assert.deepEqual(S.now, sees, own)
    if (/dash/.test(own)) { await L.go(0.4, { press: ['dash'] }); assert.deepEqual(S.did, ['whistled'], 'each button does its own'); S.did.length = 0; h.pos.set(0, 0, 7.5); h.yaw = 0; h._snap(); await L.go(4, { each: () => L.name(b) !== 'cups' }); await L.go(0.3) }
    await L.go(0.1, { press: ['interact'] }); await L.go(2.4); assert.deepEqual(S.did, does, own); assert.equal(h.pos.y > 3.1, does[0] === 'Leg up', own)
    // By its name a move runs what is said of that move, and nothing else that is offered of him.
    void b.do('go'); await L.put(1.6); S.did.length = 0; if (!/dash/.test(own)) { assert.equal(await L.do(h, 'high_five', b), true, h.why('high_five')); assert.ok(!S.did.includes('whistled'), `${own}: ${S.did}`) } await L.close()
  }
  const L = await lawn(); assert.throws(() => L.g.buddies(L.h, L.h), /given twice/); await L.close()
})

test('through a portal goes with her who sits on her back, and the board she stands on; put elsewhere by hand she leaves the board where it was', async () => {
  const L = await lawn(`g.portal({ at: [0, 8], yaw: Math.PI }, { at: [60, 0], yaw: 0 }); g.state.board = g.toy('board', { pos: [0, -20] })`), { h, b, g } = L, { board } = g.state
  await L.put(1.6); assert.equal(await L.do(h, 'carry', b), true); await L.go(5, { dir: V(-0.1 * h.pos.x, 1), each: () => h.pos.x < 30 }); await L.go(0.6, { dir: V(0, 1) }); assert.ok(h.pos.x > 55 && L.name(b) === 'borne' && flat(h.pos, b.pos) < 0.5 && L.seen(h).short < 0.03, `${L.name(b)}, ${flat(h.pos, b.pos).toFixed(2)} m from her`); await L.go(1, { press: ['crouch'] })
  b.pos.set(-30, 0, 0); b._snap(); board.pos.set(0, 0, 1); board._snap(); h.pos.set(0, 0, 0); h.yaw = 0; h._snap(); await L.go(0.3); assert.equal(await L.do(h, 'ride', board), true); await L.go(4, { dir: V(0, 1), each: () => h.pos.x < 30 }); await L.go(0.4, { dir: V(0, 1) }); assert.ok(h.pos.x > 55 && board.data.$rider === h && flat(board.pos, h.pos) < 0.1, 'on the board')
  h.pos.set(-60, 0, 0); h._snap(); await L.go(0.2); assert.ok(!board.data.$rider && board.pos.x > 55, 'left behind'); const { z } = board.pos; await L.go(0.5); assert.equal(board.pos.z, z, 'and lies still'); await L.close()
})

test('each passage through a portal is told once to everybody who goes through, and to whoever is carried by whom: in the arms, on the back, in the hands, under the feet; and one can ask who carries whom', async () => {
  for (const [what, o] of [['arms', { tall: 1 }], ['back', {}], ['crate', {}], ['board', {}]]) {
    const L = await lawn(`g.portal({ at: [0, 8], yaw: Math.PI }, { at: [60, 0], yaw: 0 }, { size: [2.4, 2.6] }); g.state.thing = ${what === 'board' ? `g.toy('board', { pos: [0, -1] })` : `g.box({ pos: [0, 0.25, -1], size: 0.5, body: 'dynamic' })`}; ${what === 'crate' ? 'g.carry(g.state.thing)' : ''}; const S = g.state; S.heard = []; g.on('portal', (e: any, from: any, by: any) => { S.heard.push([e, by, from.pos.x]) }); S.own = []; for (const e of [hero, b, S.thing]) e.on('portal', (_from: any, self: any, by: any) => { S.own.push([self, by]) })`, o), { h, b, g } = L, { thing, heard, own } = g.state, friend = what === 'arms' || what === 'back' ? b : thing
    if (friend === b) await L.put(1.6); else { b.pos.set(-30, 0, 0); b._snap() } assert.ok(h.carries === undefined && friend.carriedBy === undefined, `${what}: nobody is carried yet`)
    h.pos.set(0, 0, friend === b ? 0 : -1.7); h.yaw = 0; h._snap(); await L.go(0.3); assert.equal(await L.do(h, { crate: 'lift', board: 'ride' }[what] ?? 'carry', friend), true, `${what}: ${h.why('carry')}`); await L.go(0.6); if (what !== 'board') assert.deepEqual([h.carries === friend, friend.carriedBy === h], [true, true], what)
    let near = 9; await L.go(5, { dir: V(-0.1 * h.pos.x, 1), each: () => h.pos.x < 30 }); await L.go(0.5, { dir: V(0, 1), each: () => { near = Math.min(near, 2 - flat(h.pos, friend.pos)) } }); assert.ok(h.pos.x > 55 && near > 0.9, `${what}: at ${h.pos.x.toFixed(1)}, ${(2 - near).toFixed(2)} m apart`)
    // And back again by the same way.
    await L.go(0.2); await L.go(3, { dir: V(0, -1), each: () => h.pos.x > 30 }); await L.go(0.4, { dir: V(0, -1) }); assert.ok(h.pos.x < 5, `${what}: back at ${h.pos.x.toFixed(1)}`)
    const names = heard.map(([e, by, x]) => `${e === h ? 'she' : 'it'}${by ? by === h ? ' by her' : ' by somebody' : ''} from ${x < 30 ? 'here' : 'there'}`); assert.deepEqual(names, ['she from here', 'it by her from here', 'she from there', 'it by her from there'], what); assert.deepEqual(own.map(([e, by]) => [e === h, by === h]), [[true, false], [false, true], [true, false], [false, true]], what); await L.close()
  }
})

test('somebody who is played stays in the arms and on the back of whoever takes her through a portal, and looks on the same way as before', async () => {
  for (const what of ['back', 'arms']) {
    const L = await lawn(`g.carry(hero, { hold: '${what}' }); g.portal({ at: [0, 8], yaw: Math.PI }, { at: [60, 0], yaw: 1 }, { size: [2.4, 2.8] }); const S = g.state; S.heard = []; g.on('portal', (e: any, _from: any, by: any) => { S.heard.push([e === hero ? 'she' : 'he', by === b ? 'by him' : by ? 'by somebody' : 'alone'].join(' ')) })`), { h, b, g } = L
    h.pos.set(0, 0, 3.4); b.pos.set(0, 0, 2); b.yaw = 0; h._snap(); b._snap(); await L.go(0.3); assert.equal(await L.do(b, 'carry', h), true, b.why('carry')); await L.go(0.6); assert.equal(h.skills.by.b.rider.hold, what); let apart = 0, leaps = 0, turns = 0, through = 0, was
    for (let i = 0; i < 300 && L.name(h) === 'borne' && !(b.pos.x > 30 && b.dist([60, 0]) > 3); i++) {
      const way = b.pos.x > 30 ? 1 : 0; b.move({ x: Math.sin(way), z: Math.cos(way) }); await L.go(1 / 60, { each: () => {} }); apart = Math.max(apart, flat(h.pos, b.pos)); const now = [g.camera.three.position.clone(), g.player.input.yaw - b.yaw, b.pos.x]
      if (was && now[2] - was[2] > 30 /* this very step has taken them through */) { const turn = now[1] - was[1]; leaps = now[0].distanceTo(was[0]); turns = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))); through++ } was = now
    }
    assert.ok(L.name(h) === 'borne' && h.carriedBy === b && b.pos.x > 55, `${what}: ${L.name(h)} at ${h.pos.x.toFixed(1)}, he at ${b.pos.x.toFixed(1)}`); assert.ok(apart < 0.9, `${what}: ${apart.toFixed(2)} m from him`); assert.ok(through === 1 && turns < 0.1 && leaps < 0.3, `${what}: in that step her view turns by ${turns.toFixed(2)} radians against his way, and her camera leaps by ${leaps.toFixed(2)} m`); assert.deepEqual(L.g.state.heard, ['he alone', 'she by him'], what); await L.close()
  }
})

test('whoever comes out of a portal and goes round its frame keeps the camera near her, on her own feet and carried', async () => {
  for (const what of ['alone', 'back', 'arms']) {
    const L = await lawn(`${what === 'alone' ? '' : `g.carry(hero, { hold: '${what}' });`} g.portal({ at: [0, 8], yaw: Math.PI }, { at: [60, 0], yaw: 0 }, { size: [2.4, 2.8] })`), { h, b, g } = L, who = what === 'alone' ? h : b
    h.pos.set(0, 0, 3.4); b.pos.set(0, 0, 2); b.yaw = 0; h._snap(); b._snap(); await L.go(0.3); if (who === b) assert.equal(await L.do(b, 'carry', h), true, b.why('carry')); let most = 0, n = 0
    const go = async (x, z, until) => { for (let i = 0; i < 240 && !until(); i++, n++) { if (who === b) b.move({ x, z }); await L.go(1 / 60, { dir: V(who === h ? x : 0, who === h ? z : 0), each: () => {} }); const c = g.camera.three.position, near = ({ x, z }) => Math.hypot(c.x - x, c.z - z); most = Math.max(most, Math.min(near(h._ob.position), near({ x: 0, z: 8 }))) } }
    await go(0, 1, () => who.pos.x > 30 && who.pos.z > 0.6); await go(1, 0, () => who.pos.x > 62); await go(0, -1, () => who.pos.z < -1.6); const end = n + 60; await go(0, 0, () => n >= end)
    assert.ok(who.pos.x > 61 && who.pos.z < -1.5, `${what}: ${who.pos.x.toFixed(1)}, ${who.pos.z.toFixed(1)}`); assert.ok(most < 9, `${what}: ${most.toFixed(1)} m from her and from the other end`); const d = g.camera.three.position.distanceTo(h._ob.position); assert.ok(d < 7, `${what}: at the end ${d.toFixed(1)} m`); await L.close()
  }
})

test('one player who changes between two friends steers the one he has: that one goes nowhere by himself, whatever he was on his way to or a script has made of him, and the other one comes along on his own feet', async () => {
  const L = await lawn(`g.buddies(hero, b)`), { h, b, g } = L, p = g.player, still = async (e, say) => { const at = e.pos.clone(); await L.go(2.5); assert.ok(flat(at, e.pos) < 0.3 && Math.hypot(e.vel.x, e.vel.z) < 0.05, `${say}: he has gone ${flat(at, e.pos).toFixed(2)} m by himself`) }
  await L.put(1.6); let there; void g.autopilot(p).goTo([-7, 3]).then(() => { there = true }); for (let i = 0; i < 400 && !there; i++) await L.s.tick(1); assert.ok(there && flat(h.pos, { x: -7, z: 3 }) < 1)
  for (const [now, other, say] of [[b, h, 'he whom a script did not steer'], [h, b, 'she who was led by it'], [b, h, 'and back']]) {
    now.possess(p); await L.go(0.1); await still(now, say); await L.go(1.4, { dir: V(1, 0) }); assert.ok(now.pos.x - other.pos.x < 6 && now.vel.x > 3, say); await L.go(0.1); await L.go(1.6); assert.ok(flat(now.pos, other.pos) < 2.4 && !p.input.dir.lengthSq(), `${say}: the other one is ${flat(now.pos, other.pos).toFixed(1)} m off`)
  }
  // Sent somewhere by the game, and taken over on the way there: from then on the stick says where he goes.
  void h.goTo([60, 0]); await L.go(0.6); assert.ok(h.vel.x > 2 || Math.hypot(h.vel.x, h.vel.z) > 2); h.possess(p); await L.go(0.5); await still(h, 'sent by the game'); assert.ok(h.legs.pilot === undefined, 'the script has let go'); assert.equal(h.legs.can.drop, 3.2, 'what he can do on his own feet is what it was'); await L.close()
})
