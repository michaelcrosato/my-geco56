// Moves that take two, and what somebody feels, suffers, rides on and works with (sets/two.ts, feelings.ts, ails.ts, toys.ts, works.ts, char/borne.ts,
// char/toys.ts). The real engine without a page: rules in steps, and every picture worked out where hands are measured.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'

const cm = (x) => `${(x * 100).toFixed(1)} cm`, V = (x, z) => ({ x, z }), STEP = 1 / 60, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
/** A lawn with two on it: the one is played, the other one stands before him and looks at him. */
async function lawn(code = '', { who = 'adventurer_f', other = 'ranger_m', tall = 0, creature = false } = {}) {
  const s = await bare(`g.plane({ size: [300, 0, 300], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, skills: true, hp: 100, team: 'us', camera: { mode: 'third', yaw: 0 } })
    const b: any = g.state.b = ${creature ? `g.creature('${other}', { pos: [0, 2.2], rot: Math.PI, hp: 100, team: 'us' })` : `g.character('${other}', { pos: [0, 2.2], rot: Math.PI, hp: 100, skills: true, team: 'us'${tall ? `, tall: ${tall}` : ''} })`}; ${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact'], assets: ['open_door', 'sit', 'dance2', 'dance_charleston', 'sing', 'cry', 'drums', 'guitar', 'fist_pump', 'win']`, tool: { quality: 'high' } })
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
  for (const o of [{}, { who: 'ranger_m', tall: 1.15 }, { other: 'toy_knight' }, { who: 'toy_barbarian', other: 'adventurer_f' }]) {
    const L = await lawn('', o), { h, b, g } = L
    for (const [move, least] of [['high_five', 4], ['handshake', 30], ['hug', 60], ['help_up', 25]]) for (const gap of [1, 2.4]) {
      await L.put(gap); if (move === 'help_up') { void b.do('asleep'); await L.go(1.6) } const r = await L.does(move), say = `${o.who ?? 'adventurer_f'} and ${o.other ?? 'ranger_m'}${o.tall ? ` of ${o.tall} m` : ''}, ${move} from ${gap} m`
      assert.equal(r.ok, true, `${say}: ${r.why}`); assert.ok(r.held >= least, `${say}: they hold each other for ${r.held} pictures`); assert.ok(r.short < (/toy/.test(say) ? 0.1 /* short arms come as near as they can */ : 0.06), `${say}: a hand is ${cm(r.short)} off`); assert.ok(r.seconds < 4.6, `${say}: ${r.seconds.toFixed(1)} s`)
      await L.go(0.3); assert.deepEqual([L.name(h), L.name(b)], ['go', 'go'], say); assert.ok(!h.skills.by.made && flat(h.pos, b.pos) > 0.3 && b.pos.y < 0.02, say)
    }
    // Whoever is played goes when he likes; and there is a reason when it cannot be.
    await L.put(1.2); void h.do('hug', b); await L.go(1); assert.equal(L.name(h), 'hugs'); await L.go(0.4, { dir: V(0, -1) }); assert.ok(L.name(h) === 'go' && L.name(b) === 'go' && h.pos.z < -0.2, `${L.name(h)}, ${h.pos.z}`); assert.equal(await L.do(h, 'help_up', b), false); await L.close()
  }
})

test('rough: a tackle and a throw lay him on his back, and a blow of the game falls with them; a driver is dragged out of his car', async () => {
  const L = await lawn(`g.state.car = g.vehicle('real_sedan', { pos: [60, 0], rot: 0 })`), { h, b, g } = L
  for (const move of ['tackle', 'throw']) { await L.put(2.4); let hit = 0; const use = { how: move, run: () => { hit = g.time } }, t0 = g.time; assert.ok(h.skills.by.offers(move, b, use)); let down = 0; await L.go(2.4, { each: () => { if (!down && L.name(b) === 'floored') down = g.time } }); assert.ok(hit > t0 && down > t0 && Math.abs(hit - down) < 0.4, `${move}: hit after ${(hit - t0).toFixed(2)}, down after ${(down - t0).toFixed(2)}`); await L.go(1.6); assert.deepEqual([L.name(h), L.name(b)], ['go', 'go'], move) }
  const { car } = g.state; await L.go(0.5); car.enter(b, false); h.pos.copy(car.pos).x += 2.4; h._snap(); await L.go(0.2); let held = 0, sits; void car.board(h).then((ok) => { sits = ok }); await L.go(3.4, { each: () => { if (L.name(b) === 'hauled' && L.seen(h).held.handL) held++ } }); assert.ok(sits && held > 10 && car.rider === h && !b.parent && b.alive, `${sits}, held for ${held}`); await L.close()
})

test('somebody is carried: on the back, in both arms, over a shoulder, an animal too; he weighs, hands stay on him, and he is where he was set down, awake or asleep', async () => {
  for (const [how, o, before] of [['carry', {}, ''], ['carry', {}, 'asleep'], ['shoulder', {}, ''], ['carry', { tall: 1 }, ''], ['carry', { other: 'fox', creature: true }, '']]) {
    const L = await lawn('', o), { h, b } = L, say = `${how}${before ? `, ${before}` : ''}${o.tall ? ', a child' : o.other ?? ''}`; await L.put(1.6); if (before) { b.afflict('sleep', { seconds: 30 }); await L.go(1.6) }
    assert.equal(await L.do(h, how, b), true, `${say}: ${h.why(how)}`); assert.equal(L.name(b), 'borne', say); let short = 0, off = 0, on = 0; await L.go(1.6, { dir: V(1, 0), each: (i) => { if (i < 12) return; short = Math.max(short, L.seen(h).short); off = Math.max(off, flat(h.pos, b.pos)); if (L.seen(h).held.handR) on++ } })
    const pace = Math.hypot(h.vel.x, h.vel.z); assert.ok(on > 75 && short < 0.09, `${say}: hands on him for ${on}, ${cm(short)} off`); assert.ok(off < 0.62 && b.pos.y > (o.creature || o.tall ? 0.1 : -0.05), `${say}: ${off.toFixed(2)} m from him, ${b.pos.y.toFixed(2)} up`); let about = 0; await L.go(0.5, { dir: V(-1, 0), each: () => { about = Math.max(about, L.seen(h).short) } }); assert.ok(about < (o.creature ? 0.21 /* an animal bends as it comes round, for some pictures */ : 0.06), `${say}: ${cm(about)} off as she turns about`); assert.ok(pace < (o.tall || o.creature ? 5.2 : 4) && pace > 2.6, `${say}: ${pace.toFixed(1)} m/s`)
    await L.go(0.4); await L.go(1, { press: ['crouch'] }); assert.equal(L.name(b), before || 'go', say); assert.ok(b.pos.y < 0.06 && flat(h.pos, b.pos) > 0.3 && h.pace === 1 && !h.skills.by.carries, `${say}: at ${b.pos.y.toFixed(2)}, ${flat(h.pos, b.pos).toFixed(2)} m off`); if (o.creature) { void b.do('dance'); await L.go(0.4); assert.ok(b._pose.plays.some((p) => p.move.name === 'dance'), 'it dances in its own way') } await L.close()
  }
})

test('up a wall together: a leg up carries over three metres and more, a hand from above fetches whom his own leap does not; hand in hand they run at one pace; what one throws the other catches', async () => {
  const L = await lawn(`g.box({ pos: [0, 1.65, 22], size: [6, 3.3, 4], body: 'static' }); const ball: any = g.state.ball = g.ball({ r: 0.2, pos: [40, 0.2, 0], body: 'dynamic' }); g.carry(ball)`), { h, b, g } = L, wall = 20
  h.pos.set(0, 0, wall - 2.4); h.yaw = 0; b.pos.set(0, 0, wall - 0.75); b.yaw = Math.PI; h._snap(); b._snap(); await L.go(0.3); assert.equal(await L.do(h, 'leg_up', b), true); await L.go(2); assert.ok(h.pos.y > 3.2 && h.pos.z > wall, `she is at ${h.pos.y.toFixed(2)}, ${h.pos.z.toFixed(2)}`)
  void h.do('hand_up', b); let held = 0; await L.go(6, { each: () => { if (L.name(b) === 'pulled_up' && L.seen(b).held.handR && L.seen(h).held.handR) held++; return b.pos.y < 3.2 || L.name(b) !== 'go' } }); assert.ok(b.pos.y > 3.2 && b.pos.z > wall && held > 25, `he is at ${b.pos.y.toFixed(2)}, held for ${held}`)
  await L.put(1.4); assert.equal(await L.do(h, 'lead', b), true); let far = 0, on = 0; await L.go(2.5, { dir: V(-1, 0), each: (i) => { if (i > 40) { far = Math.max(far, flat(h.pos, b.pos)); if (L.seen(b).held.handR) on++ } } }); assert.ok(Math.hypot(b.vel.x, b.vel.z) > 5 && far < 1.1 && on > 95, `${far.toFixed(2)} m apart, held for ${on}`); await L.go(0.5, { press: ['roll'] }); assert.ok(!h.skills.by.made)
  const { ball } = g.state; await L.put(6); ball.pos.set(0.7, 0.2, 0.5); ball._snap(); await L.go(0.2); await L.do(h, 'lift', ball); await L.go(0.5); h.yaw = 0; let got = 0; b.on('catch', () => { got = g.time }); const t0 = g.time; await L.do(h, 'toss'); await L.go(1.5); assert.ok(got > t0 && got - t0 < 1.4 && b.skills.by.carries && flat(ball.pos, b.pos) < 0.9, `caught after ${(got - t0).toFixed(2)} s`); await L.close()
})

test('feelings go over his legs: he dances at the pace he walks, to the beat, and stops for the next thing; who weeps gets up by the stick', async () => {
  const L = await lawn(), { h, b, g } = L; await L.put(6); assert.equal(await L.do(h, 'dance'), true); await L.go(1); assert.equal(h.skills.by.job, 'dance'); await L.go(1, { dir: V(0.5, 0) }); assert.ok(h.pos.x > 1.2 && h.skills.by.job === 'dance', `he walks on, ${h.pos.x.toFixed(2)} m`); await L.go(0.3, { press: ['roll'] }); assert.notEqual(h.skills.by.job, 'dance')
  // Two who begin at different times are in the same step.
  await L.put(4); void h.do('sing'); await L.go(0.7); void b.do('sing'); await L.go(1.5, { each: () => {} }); const A = h._look.pose.G, B = b._look.pose.G; let off = 0; for (const i of [3, 7, 8, 11, 12]) off = Math.max(off, 1 - Math.abs([0, 1, 2, 3].reduce((s, k) => s + A[i * 4 + k] * B[i * 4 + k], 0))); assert.ok(off < 0.02, `they are ${off.toFixed(3)} apart`)
  await L.put(4); void h.do('weep'); await L.go(1.2); assert.equal(h.skills.by.job, 'weep'); await L.go(1.2, { dir: V(0, -1) }); assert.ok(h.skills.by.job === '' && h.pos.z < -0.5); await L.close()
})

test('what ails him shows in his way: a drunk one strays, who sleeps lies there until a blow, a friend or a button wakes him, and fear makes him run', async () => {
  const L = await lawn(), { h, b, g } = L; await L.put(60); await L.go(3, { dir: V(0, 0.5) }); assert.ok(Math.abs(h.pos.x) < 0.02); await L.put(60); h.afflict('drunk', { seconds: 9 }); let aside = 0; await L.go(6, { dir: V(0, 0.5), each: () => { aside = Math.max(aside, Math.abs(h.pos.x)) } }); assert.ok(aside > 0.25 && h.pos.z > 4, `${aside.toFixed(2)} m aside, ${h.pos.z.toFixed(1)} on`); h.cure(); await L.go(0.2)
  await L.put(2); h.afflict('sleep', { seconds: 30 }); await L.go(0.6); await L.go(2, { dir: V(0, 1) }); assert.ok(L.name(h) !== 'asleep' && !h.afflicted('sleep'), 'the stick wakes him'); await L.put(2); b.afflict('sleep', { seconds: 30 }); await L.go(2); assert.equal(L.name(b), 'asleep'); b.hurt(5); await L.go(1.2); assert.ok(L.name(b) !== 'asleep' && !b.afflicted('sleep'), 'a blow wakes him')
  await L.put(2); b.afflict('sleep', { seconds: 30 }); await L.go(2); assert.equal((await L.does('help_up')).ok, true); assert.ok(!b.afflicted('sleep')); await L.put(3); b.team = 'foe'; b.afflict('fear', { seconds: 3, from: h }); await L.go(2); assert.ok(flat(h.pos, b.pos) > 6, `he has run ${flat(h.pos, b.pos).toFixed(1)} m`); await L.close()
})

test('toys: a board outruns him, turns in arcs, jumps and stays under his feet, a wall throws him off it; a sledge needs a hill; an instrument sounds while he plays it', async () => {
  const L = await lawn(`g.state.t = { board: g.toy('board', { pos: [0, 20] }), sledge: g.toy('sledge', { pos: [30, 0] }), skates: g.toy('skates', { pos: [0, 40] }), drum: g.toy('drum', { pos: [0, 60] }) }; g.box({ pos: [0, 1, 110], size: [30, 2, 1], body: 'static' }); g.box({ pos: [30, 2, -24], size: [8, 0.5, 40], rot: [-0.2, 0, 0], body: 'static' }); g.rail([[-20, 0.7, 28], [-20, 0.7, 40]])`), { h, b, g } = L, { board, sledge, skates, drum } = g.state.t; b.pos.set(-50, 0, 0); b._snap()
  const at = async (x, z) => { await L.go(3, { each: () => L.name(h) !== 'go' }); h.vel.set(0, 0, 0); h.pos.set(x, g.physics.ground(x, z, 20, h)?.y ?? 0, z); h.yaw = 0; h._snap(); await L.go(0.3) }
  await at(0, 19); assert.equal(await L.do(h, 'ride', board), true); await L.go(3.5, { dir: V(0, 1) }); const fast = h.vel.z; assert.ok(L.name(h) === 'rides' && fast > 6.6 && fast < 9, `${fast.toFixed(1)} m/s`); await L.go(0.25, { dir: V(1, 0) }); assert.ok(h.vel.z > 3 && h.vel.x > 1, 'an arc, no corner'); await L.go(0.2, { press: ['jump'], dir: V(0, 1) }); assert.ok(h.pos.y > 0.4 && flat(board.pos, h.pos) < 0.05); await L.go(1, { dir: V(0, 1) }); assert.equal(L.name(h), 'rides'); await L.go(9, { dir: V(-h.pos.x * 0.02, 1), each: () => !!board.data.$rider }); assert.ok(!board.data.$rider && h.pos.z > 106, `thrown off at ${h.pos.z.toFixed(1)}`)
  board.pos.set(-20, 0, 20); board._snap(); await at(-20, 19); await L.do(h, 'ride', board); await L.go(4, { dir: V(0, 1), each: () => h.pos.z < 25.6 }); let low = 9, high = -9; await L.go(0.75, { dir: V(0, 1), press: ['jump'] }); assert.equal(L.name(h), 'rail'); await L.go(0.4, { dir: V(0, 1), each: () => { low = Math.min(low, board._ob.position.y - 0.7); high = Math.max(high, board._ob.position.y - 0.7) } }); assert.ok(low > -0.045 && high < 0.03, `on a rail the board is ${cm(low)} to ${cm(high)} over it`); await L.go(2, { dir: V(0, 1) }); await L.do(h, 'gets_off')
  await at(0, 39.5); await L.do(h, 'ride', skates); await L.go(4, { dir: V(0, 1) }); assert.ok(h.vel.z > 7.5, `${h.vel.z.toFixed(1)} m/s on skates`); assert.equal(await L.do(h, 'gets_off'), true); assert.ok(!skates.data.$rider)
  await at(30, 0); await L.do(h, 'ride', sledge); await L.go(1.5, { dir: V(0, 1) }); assert.ok(h.vel.z < 2.4, 'hands push it slowly'); await L.do(h, 'gets_off'); const up = g.physics.ground(30, -6, 20, h).y; sledge.pos.set(30, up, -6); sledge._snap(); await at(30, -5.4); await L.do(h, 'ride', sledge); await L.go(2.2, { dir: V(0, -0.3) }); const down = Math.hypot(h.vel.x, h.vel.z); assert.ok(down > 3.4, `${down.toFixed(1)} m/s down the hill`); await L.do(h, 'gets_off')
  await at(0, 59.3); const n = g.audio.log.length; assert.equal(await L.do(h, 'drums', drum), true); await L.go(3); assert.ok(g.audio.log.length - n > 4, `${g.audio.log.length - n} strokes`); assert.ok(drum.data.$rider === h); await L.go(0.5, { press: ['interact'] }); assert.ok(!drum.data.$rider && drum.pos.y < 0.3); await L.close()
})

test('tools lie where the work wants them: a broom with its brush on the floor and its stick in both hands, a saw along its cut; the blow is heard when it falls, once', async () => {
  const L = await lawn(`g.state.beam = g.model((m: any) => { m.paint('wood'); m.box(1.6, 0.16, 0.2).at(0, 0.72) }, { shape: 'box' }).put({ pos: [0, 1.4], name: 'beam' }); g.state.broom = g.model((m: any) => { m.paint('wood'); m.cylinder(0.014, 1.4).at(0, 0.75); m.box(0.4, 0.1, 0.08).at(0, 0.05) }).copy(); g.state.saw = g.model((m: any) => { m.paint('metal'); m.box(0.004, 0.09, 0.5).at(0, 0.08, 0.33); m.paint('wood'); m.box(0.03, 0.16, 0.12).at(0, 0.08, 0.02) }).copy()`), { h, b, g } = L; b.pos.set(-50, 0, 0); b._snap()
  const ends = (o) => { const l = []; o.updateWorldMatrix(true, true); o.traverse((x) => { const P = x.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) l.push(h.pos.clone().fromBufferAttribute(P, i).applyMatrix4(x.matrixWorld)) }); return l }
  h.pos.set(20, 0, 0); h._snap(); h.hold('right', g.state.broom); await L.go(0.2); void h.do('sweep'); let low = 0, high = 9; await L.go(1.6, { hold: ['interact'], each: (i) => { if (i < 24 || i % 6) return; const y = Math.min(...ends(h.holding('right')).map((p) => p.y)); low = Math.max(low, y); high = Math.min(high, y) } }); assert.ok(low < 0.06 && high > -0.05, `the brush is ${cm(high)} to ${cm(low)} over the floor`)
  h.pos.set(0, 0, 0.2); h.yaw = 0; h._snap(); h.hold('right', g.state.saw); await L.go(0.3); let hit, heard = 0; h.on('work', (_e, p) => { hit = p; heard = g.audio.log.length }); void h.do('saw', g.state.beam); let near = 0, n = 0; await L.go(2.4, { hold: ['interact'], each: (i) => { if (!hit || i % 5) return; n++; const l = ends(h.holding('right')).sort((p, q) => p.z - q.z), a = l[0], z = l[l.length - 1], k = Math.min(1, Math.max(0, (hit.z - a.z) / (z.z - a.z))); near = Math.max(near, Math.hypot(a.x + (z.x - a.x) * k - hit.x, (a.z + (z.z - a.z) * k) - hit.z)) } })
  assert.ok(n > 8 && near < 0.09, `the blade is ${cm(near)} from its cut, ${n} pictures`); assert.ok(L.seen(h).held.handL && heard > 0, 'one hand holds the beam'); await L.close()
})

test('two friends: whom nobody plays comes along, makes a step of his hands at a wall, helps up and dances with her; the button says what the other one needs', async () => {
  const L = await lawn(`g.box({ pos: [0, 1.6, 12], size: [8, 3.2, 8], body: 'static' }); g.buddies(hero, b)`), { h, b, g } = L, says = () => g.players[0].data.$says, until = (f, most = 6) => L.go(most, { each: () => !f() })
  await L.put(2); assert.equal(says(), 'High five'); await L.go(1.05, { dir: V(0, 1) }); assert.ok(h.pos.z > 5 && h.pos.z < 8, `she is at ${h.pos.z}`); h.pos.set(0, 0, 7.5); h.yaw = 0; h._snap(); await until(() => L.name(b) === 'cups'); assert.equal(L.name(b), 'cups'); await L.go(0.2); assert.equal(says(), 'Leg up')
  await L.go(0.1, { press: ['interact'] }); await until(() => h.pos.y > 3.1 && h.grounded); assert.ok(h.pos.y > 3.1, `up at ${h.pos.y.toFixed(2)}`); await L.go(0.6); assert.equal(says(), 'Pull up'); await L.go(0.1, { press: ['interact'] }); await until(() => b.pos.y > 3.1 && L.name(b) === 'go', 8); assert.ok(b.pos.y > 3.1, `he is at ${b.pos.y.toFixed(2)}`)
  h.pos.set(0, 3.2, 12); b.pos.set(0, 3.2, 13.4); h.yaw = 0; h._snap(); b._snap(); await L.go(1); void b.do('downed'); await L.go(1.6); assert.equal(says(), 'Help up'); await L.go(0.1, { press: ['interact'] }); await until(() => L.name(b) === 'go' && !h.skills.by.made); assert.equal(L.name(b), 'go')
  await L.go(1); void h.do('downed'); await L.go(1); assert.equal(L.name(h), 'downed'); await until(() => L.name(h) === 'go', 8); assert.equal(L.name(h), 'go', 'he helps her by himself'); await L.go(3); void h.do('dance'); await L.go(1); assert.equal(b.skills.by.job, 'dance'); await L.go(0.4, { dir: V(1, 0) }); await L.go(0.1, { press: ['roll'] }); await L.go(2)
  assert.throws(() => g.buddies(h, g.box({ pos: [30, 1] })), /no moves of his own/); await L.close()
})

test('through a portal goes with her who sits on her back, and the board she stands on; put elsewhere by hand she leaves the board where it was', async () => {
  const L = await lawn(`g.portal({ at: [0, 8], yaw: Math.PI }, { at: [60, 0], yaw: 0 }); g.state.board = g.toy('board', { pos: [0, -20] })`), { h, b, g } = L, { board } = g.state
  await L.put(1.6); assert.equal(await L.do(h, 'carry', b), true); await L.go(5, { dir: V(-0.1 * h.pos.x, 1), each: () => h.pos.x < 30 }); await L.go(0.6, { dir: V(0, 1) }); assert.ok(h.pos.x > 55 && L.name(b) === 'borne' && flat(h.pos, b.pos) < 0.5 && L.seen(h).short < 0.03, `${L.name(b)}, ${flat(h.pos, b.pos).toFixed(2)} m from her`); await L.go(1, { press: ['crouch'] })
  b.pos.set(-30, 0, 0); b._snap(); board.pos.set(0, 0, 1); board._snap(); h.pos.set(0, 0, 0); h.yaw = 0; h._snap(); await L.go(0.3); assert.equal(await L.do(h, 'ride', board), true); await L.go(4, { dir: V(0, 1), each: () => h.pos.x < 30 }); await L.go(0.4, { dir: V(0, 1) }); assert.ok(h.pos.x > 55 && board.data.$rider === h && flat(board.pos, h.pos) < 0.1, 'on the board')
  h.pos.set(-60, 0, 0); h._snap(); await L.go(0.2); assert.ok(!board.data.$rider && board.pos.x > 55, 'left behind'); const { z } = board.pos; await L.go(0.5); assert.equal(board.pos.z, z, 'and lies still'); await L.close()
})
