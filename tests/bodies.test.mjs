// Bodies of a game's own (g.body): every part and garment is knitted without a hole in its numbers, stands on its feet, keeps what it is given, and says what was wrong.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { bare } from '../tools/bare.mjs'
import { esbuild } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { readPack } from '../pipeline/characters/pack.mjs'

const ROOT = path.join(import.meta.dirname, '..'), code = (await esbuild({ stdin: { contents: "export { compose } from './compose'\nexport { knit, outline } from './knit'\nexport * from './maker'\nexport { bonesOf } from './bones'\nexport { Sway } from './sway'\nexport { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'", resolveDir: path.join(ROOT, 'engine/char/flesh') }, bundle: true, write: false, format: 'esm', platform: 'node' })).outputFiles[0].text
const F = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`); await F.M.ready; const turns = new Map(readPack(path.join(ROOT, 'assets/clips/universal.pack')).head.bones.map(([n, , ...q]) => [n, q]))
const body = (name, o = {}, tell = () => {}) => { const r = { o, seed: name, wear: [], bare: [], without: [], lumps: [], own: [] }; tell(new F.BodyMaker(r, name)); return F.compose(r, turns) }

/** Every number is one, every corner hangs on bones that are there, and nothing lies far from him. */
function sound(name, k, plan, bones) {
  const n = k.pos.length / 3; assert.ok(n > 300, `${name}: ${n} corners`); for (const l of [k.nor, k.col, k.mat, k.lie, k.dye, k.bone, k.wei]) assert.equal(l.length, n * 4, name); let far = 0, low = 9, high = -9
  for (let i = 0; i < n; i++) { const [x, y, z] = k.pos.subarray(i * 3, i * 3 + 3); far = Math.max(far, Math.abs(x), Math.abs(z)); low = Math.min(low, y); high = Math.max(high, y); assert.ok(x + y + z < 1e6, `${name}: corner ${i} is nowhere`); assert.equal(k.wei[i * 4] + k.wei[i * 4 + 1] + k.wei[i * 4 + 2] + k.wei[i * 4 + 3], 255, `${name}: corner ${i} hangs on nothing`); for (let j = 0; j < 4; j++) assert.ok(k.bone[i * 4 + j] < bones, `${name}: bone ${k.bone[i * 4 + j]}`) }
  assert.ok(far < plan.tall * 1.1 && low > -0.25 * plan.tall && high < plan.tall * 1.45, `${name}: from ${low.toFixed(2)} to ${high.toFixed(2)}, ${far.toFixed(2)} wide, ${plan.tall} tall`); for (const i of k.idx) assert.ok(i < n, `${name}: a triangle without a corner`)
}
test('every head, part, garment and hat is knitted whole', () => {
  const all = [], wear = [...F.WEARS], take = (l, i) => l[i % l.length]
  for (let i = 0; wear.length; i++) { const on = [wear.shift(), wear.splice(Math.floor(wear.length / 2), 1)[0], wear.pop()].filter(Boolean); all.push([on.join(' and '), { build: take(['person', 'hero', 'child', 'toy', 'elder', 'dwarf', 'giant', 'ghost'], i) }, (b) => { b.hair(take(F.HAIRS, i)).beard(take(F.BEARDS, i)).nose(take(F.NOSES, i)).mouth(take(F.MOUTHS, i)).brows(take(F.BROWS, i)); for (const w of on) b.wear(w) }]) }
  for (const [i, h] of F.HEADS.entries()) all.push([h, {}, (b) => { b.head(h).eyes(take(F.EYES, i), { count: 1 + i % 4 }).ears(take(F.EARS, i)).hands(take(F.HANDS, i)).feet(take(F.FEET, i)).tail(take(F.TAILS, i)).wings(take(F.WINGS, i)).horns(take(F.HORNS, i)) }])
  for (const w of ['cape', 'bag', 'satchel', 'belt', 'sash', 'scarf', 'coat']) all.push([`${w} on an invisible man`, {}, (b) => { b.without('trunk', 'arms', 'legs').bare('top', 'legs', 'feet').wear(w) }]) // there is nothing under it on which it could lie
  for (const none of ['brow', 'cheeks', 'chin']) all.push([`no ${none}`, {}, (b) => { b.head({ [none]: 0 }).mouth({ lips: 0 }).hair('long') }])
  for (const [name, o, tell] of all) { const { f } = body(name, o, tell), plan = f.plan(); assert.ok(f.frame.list.length < 256, `${name}: ${f.frame.list.length} bones`); sound(name, F.knit(plan, 2), plan, f.frame.list.length); assert.ok(F.outline(plan).pos.length > 300, name) }
})
test('no garment has a hole: at the nape, round the upper arm and between lapel and collar neither skin nor what is worn beneath comes through', () => {
  for (const [i, [top, under]] of [['jacket', 'tshirt'], ['coat', 'jumper'], ['waistcoat', 'tshirt'], ['jacket', 'blouse'], ['tshirt'], ['blouse']].entries()) for (const o of [{ fat: 0 }, { build: 'giant' }, i % 2 ? { build: 'child' } : { build: 'elder', fat: 1 }]) {
    const say = `${top} on ${JSON.stringify(o)}`, { f } = body(say, o, (b) => { b.hair('none').wear(top); if (under) b.wear(under) }), { pos, idx, region } = F.knit(f.plan(), 0), { k } = f, N = f.at('neck_01'), S = f.at('upperarm_l'), E = f.at('lowerarm_l'), at = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const near = []; for (let t = 0; t < idx.length; t += 3) { const a = at(idx[t]); if (a[0] > -0.1 * k && a[1] > E[1] - 0.05 * k && a[1] < N[1] + 0.1 * k) near.push([a, sub(at(idx[t + 1]), a), sub(at(idx[t + 2]), a), region[idx[t]]]) }
    /** What a line comes upon first. */ const first = (from, dir) => { let far = Infinity, r; for (const [a, e, g, c] of near) { const h = cross(dir, g), d = dot(e, h); if (Math.abs(d) < 1e-12) continue; const w = sub(from, a), u = dot(w, h) / d; if (u < 0 || u > 1) continue; const q = cross(w, e), v = dot(dir, q) / d; if (v < 0 || u + v > 1) continue; const t = dot(g, q) / d; if (t > 0 && t < far) { far = t; r = c } } return f.regions[r] }
    const inner = under ? ['skin', 'top'] : ['skin']; for (const x of [0, 0.02, 0.045]) for (const h of [-0.055, -0.075, -0.1]) { const r = first([x * k, N[1] + h * k, -2], [0, 0, 1]); assert.ok(r && !inner.includes(r), `${say}: ${r} shows at the nape, ${x} beside it, ${h} up`) }
    if (top !== 'waistcoat') for (const t of [0.35, 0.45, 0.55]) for (const g of [-0.2, 0.4, 1, 1.6, 2.4, 3.1]) { const p = S.map((v, j) => v + (E[j] - v) * t), u = sub(E, S), l = Math.hypot(...u), side = [-u[1] / l, u[0] / l, 0] /* square to his arm */, d = [side[0] * Math.sin(g), side[1] * Math.sin(g), Math.cos(g)], r = first(p.map((v, j) => v + d[j] * 0.15 * k), d.map((v) => -v)); assert.ok(r && !inner.includes(r), `${say}: ${r} shows at the arm, ${t} down, ${g} round`) }
    if (['jacket', 'coat'].includes(top)) for (const g of [0.2, 0.4, 0.6]) for (const h of [-0.01, -0.022, -0.034, -0.05]) for (const x of [0.07, 0.078, 0.09]) { const d = [-Math.sin(g), 0, -Math.cos(g)] /* from the side of the lapel, or one looks into the opening */, r = first([x * k, N[1] + h * k, N[2] + 0.06 * k].map((v, j) => v - d[j] * 2), d); assert.ok(!inner.includes(r), `${say}: ${r} shows between lapel and collar, ${x} beside his middle, ${h} up, seen from ${g}`) }
  }
})
test('three degrees of detail keep to their budget, and the same name always looks the same', () => {
  for (const tell of [() => {}, (b) => b.wear('coat').wear('waistcoat').wear('top').beard('long'), (b) => b.wear('robe').hair('long').wear('wizard')]) { const plan = body('ann', {}, tell).f.plan(), n = [0, 1, 2].map((l) => F.knit(plan, l).idx.length / 3); assert.ok(n[0] < 95e3 && n[1] < 32e3 && n[2] < 10e3, `${n}`); assert.ok(n[0] > n[1] * 1.8 && n[1] > n[2] * 1.8, `${n}`) }
  const a = F.knit(body('ann').f.plan(), 2), b = F.knit(body('ann').f.plan(), 2), c = F.knit(body('bob').f.plan(), 2); assert.deepEqual(a.pos, b.pos); assert.notDeepEqual(a.pos, c.pos)
})
test('whoever is built otherwise stands on his soles, runs, sits and holds things where they belong', async () => {
  const s = await bare(`g.plane({ size: 80, mat: 'olive' }); const B = ['person', 'child', 'toy', 'dwarf', 'giant', 'ghost'] as const
    g.state.all = B.map((build, i) => { g.body('b' + build, { build }, (b) => { b.wear('dress').hair('long') }); const c = g.character('b' + build, { pos: [i * 3, 0], habits: false }); c.hold('right', g.model((m) => { m.ball(0.1) })); c.hold('shoulderL', g.box({ size: 0.2, mat: 'red' })); return c })
    g.state.guard = g.character('casual_f_1', { pos: [-3, 0], habits: false }); g.state.guard.hold('footR', g.model((m) => { m.ball(0.1) })); g.state.guard.hold('shoulderL', 'bird_blue')`, { tool: { motion: 'look' } })
  try {
    await s.run(1); const look = () => s.eval((g) => { const V = g.camera.three.position.constructor, at = (o) => o.getWorldPosition(new V()); return g.state.all.map((c) => { c._ob.updateMatrixWorld(true); const pins = []; c.model.traverse((o) => { if (/^(top|hair)_\d/.test(o.name)) pins.push(at(o).distanceTo(c.pos)) }); return { name: c.modelName, h: c.height, foot: c.part('foot_l').y - c.pos.y, head: c.part('head').y - c.pos.y, held: at(c.holding('right')).distanceTo(c.part('hand_r')), bird: at(c.holding('shoulderL')).y - c.pos.y, child: c.children.length, pins: pins.length, far: Math.max(...pins) } }) })
    for (const b of await look()) { assert.ok(b.foot > 0.01 * b.h && b.foot < 0.09 * b.h, `${b.name}: his ankle is ${b.foot} high`); assert.ok(b.head > 0.6 * b.h, `${b.name}: his head is at ${b.head} of ${b.h}`); assert.ok(b.held < 0.09 * b.h, `${b.name}: what he holds is ${b.held} from his wrist`); assert.ok(b.bird > 0.55 * b.h && b.bird < b.h && b.child === 1, `${b.name}: a thing on his shoulder is at ${b.bird}`); assert.ok(b.pins > 20 && b.far < 1.2 * b.h, `${b.name}: cloth is ${b.far} away`) }
    await s.eval((g) => { g.update(() => { for (const c of g.state.all) c.move({ x: 0, z: 1 }, true) }) }); await s.run(1.5); for (const b of await look()) assert.ok(b.far > 0 && b.far < 1.35 * b.h, `${b.name}: running, his cloth is ${b.far} away`)
    assert.ok(await s.eval((g) => { const c = g.state.guard, V = c.pos.constructor; c._ob.updateMatrixWorld(true); return c.holding('footR').getWorldPosition(new V()).distanceTo(c.part('foot_r')) < 0.2 }), 'people of the library hold things there, too')
    const bird = await s.eval((g) => { const c = g.state.guard, V = c.pos.constructor, at = []; c._ob.updateMatrixWorld(true); c.holding('shoulderL').traverse((o) => { if (o.isSkinnedMesh) at.push(o.skeleton.bones[0].getWorldPosition(new V()).distanceTo(c.part('head'))) }); return Math.max(-1, ...at) }); assert.ok(bird > 0 && bird < 0.5, `the bones of a bird on his shoulder are ${bird} from his head`); assert.deepEqual(s.errors(), [])
  } finally { s.close() }
})
test('hands meet however long the arms and however round the bellies, and a skirt keeps clear of what she holds', async () => {
  const s = await bare(`g.plane({ size: 80, mat: 'olive' }); g.body('kid', { build: 'child' }); g.body('big', { build: 'giant' }); g.body('round', { fat: 1 }, (b) => { b.wear('gown') }); g.state.all = ['kid', 'big', 'round'].map((n, i) => g.character(n, { pos: [i * 9, 0], skills: true, habits: false, team: 'us', hold: n === 'round' ? { left: g.model((m) => { m.box(0.05, 0.4, 0.05).at(0, 0.2) }) } : undefined }))`, { config: "controls: ['interact']", tool: { quality: 'high' } })
  try {
    const { g } = s, [kid, big, round] = g.state.all; g.camera.look([4, 1.6, 1.2], [0, 1.2, 1.2]); for (const [a, b] of [[kid, big], [round, kid], [big, round]]) {
      for (const [move, least] of [['high_five', 4], ['handshake', 30], ['hug', 60], ['help_up', 25]]) {
        a.pos.set(0, 0, 0); b.pos.set(0, 0, 2.4); a.yaw = 0; b.yaw = Math.PI; a._snap(); b._snap(); if (move === 'help_up') { void b.do('asleep'); await s.tick(96) } else await s.tick(20); let ok, held = 0; void a.do(move, b).then((x) => { ok = x })
        for (let i = 0; i < 400 && ok === undefined; i++) { await s.tick(1); s.frame(1 / 60, 1); const A = a._look.seen.held.handR, B = b._look.seen.held.handR; if (move === 'hug' ? A || B : A && B) held++ }
        assert.ok(ok && held >= least, `${a.modelName} and ${b.modelName}, ${move}: ${ok}, they hold each other for ${held} pictures`); await s.tick(30)
      } a.pos.set(-20, 0, 0); b.pos.set(20, 0, 0); a._snap(); b._snap()
    }
    round.pos.set(0, 0, 0); round._snap(); await s.tick(60); for (let i = 0; i < 30; i++) s.frame(1 / 60, 1); round._ob.updateMatrixWorld(true); const V = round.pos.constructor, at = round.holding('left').getWorldPosition(new V()), up = new V(0, 1, 0).transformDirection(round.holding('left').matrixWorld); assert.ok(up.y > 0.8 && at.y > round.part('hips').y, `it stands up by ${up.y.toFixed(2)}, ${(at.y - round.part('hips').y).toFixed(2)} over her hips`)
    // In her lap both hands lie on the cloth over her legs, beside her belly and not in it.
    void round.do('sit', g.box({ pos: [0, 0.23, 1.2], size: [0.6, 0.46, 0.5], body: 'static', mat: 'olive' })); await s.tick(120); for (let i = 0; i < 120; i++) { await s.tick(1); s.frame(1 / 60, 1) } round._ob.updateMatrixWorld(true); assert.equal(round.motion.name, 'seated'); let belly; round.model.traverse((o) => { belly ??= o.userData.hangs?.belly })
    for (const h of ['handL', 'handR']) { const p = round.part(h), hips = round.part('hips'), side = Math.abs((p.x - hips.x) * Math.cos(round.yaw) - (p.z - hips.z) * Math.sin(round.yaw)); assert.ok(side > belly[1] * 0.9 && p.y > hips.y, `${h} is ${side.toFixed(2)} beside her middle, ${(p.y - hips.y).toFixed(2)} over her hips`) } assert.deepEqual(s.errors(), [])
  } finally { await s.close() }
})
test('cloth stays outside of whoever wears it: no knee and no heel leaves a skirt while she runs, leaps and stops, a cape hangs behind him, and braids lie on a shawl', async () => {
  const s = await bare(`g.plane({ size: 400, mat: 'olive' }); g.body('lady', { seed: 'marit' }, (b) => { b.wear('gown').wear('shawl').hair('braids') }); g.body('sage', { build: 'elder' }, (b) => { b.wear('robe') }); g.body('maid', { build: 'child' }, (b) => { b.wear('dress') }); g.body('duke', { seed: 'duke' }, (b) => { b.wear('shirt').wear('cape') }); g.state.all = ['lady', 'sage', 'maid', 'duke'].map((n, i) => g.character(n, { pos: [i * 40, 0], skills: true, habits: false, control: i === 0 }))`, { config: "controls: ['hero']", tool: { quality: 'high' } }), { g } = s
  /** Metres by which a joint stands outside of the ring that the pins of a skirt make at its height; below the hem it may be anywhere. */
  const outside = (pins, { rows, cols }, p) => {
    const ring = []; for (let c = 0; c < cols; c++) { let r = 1; while (r < rows && pins[r * cols + c].y > p.y) r++; if (r === rows) return 0; const a = pins[(r - 1) * cols + c], b = pins[r * cols + c], k = Math.max(0, Math.min(1, (a.y - p.y) / (a.y - b.y || 1))); ring.push([a.x + (b.x - a.x) * k - p.x, a.z + (b.z - a.z) * k - p.z]) }
    let round = 0, near = 9; ring.forEach((a, i) => { const b = ring[(i + 1) % cols], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dz) / (dx * dx + dz * dz || 1))); round += Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); near = Math.min(near, Math.hypot(a[0] + dx * t, a[1] + dz * t)) }); return Math.abs(round) > 3 ? 0 : near
  }
  try {
    for (const c of g.state.all) {
      c.possess(g.player); await s.tick(20); let hangs; const bones = new Map(); c.model.traverse((o) => { hangs ??= o.userData.hangs; if (!bones.has(o.name)) bones.set(o.name, o) }); const V = c.pos.constructor, d = hangs.list.find((x) => x.legs || x.back), pins = d.pins.map((n) => bones.get(n)), { props, drapes } = c._look.sway, strands = drapes.filter((x) => x.o.cols === 1)
      for (const [does, n, z, hold, press = []] of [['runs', 90, 1, []], ['sprints', 90, 1, ['sprint']], ['leaps', 1, 1, ['sprint', 'jump'], ['jump']], ['flies and lands', 60, 1, ['sprint', 'jump']], ['stops', 60, 0, []], ['dives', 1, 1, [], ['roll']], ['rolls', 40, 1, []]]) for (let i = 0; i < n; i++) {
        g.player.input.set({ dir: { x: 0, z }, hold, press, yaw: 0 }); await s.tick(1); s.frame(1 / 60, 1); c._ob.updateMatrixWorld(true); for (const x of strands) for (const q of x.p) for (const { A, B, r, s: r1 } of props) { const l = B.clone().sub(A), t = Math.max(0, Math.min(1, q.clone().sub(A).dot(l) / l.lengthSq())), w = r + (r1 - r) * t - A.clone().addScaledVector(l, t).distanceTo(q); assert.ok(w < 0.02 * c.height, `${c.modelName} ${does}, picture ${i}: a braid is ${w.toFixed(3)} deep in what lies on her back`) }
        const at = pins.map((b) => b.getWorldPosition(new V())), part = (n) => c.part(n, new V())
        if (/dives|rolls/.test(does)) continue // there neither a ring nor a back is upright
        if (d.legs) for (const j of ['shinL', 'shinR', 'footL', 'footR']) { const w = outside(at, d, part(j)); assert.ok(w < 0.03 * c.height, `${c.modelName} ${does}, picture ${i}: ${j} is ${w.toFixed(3)} outside of what she wears`) }
        else { const H = part('hips'), N = part('neck'), ahead = (q) => (q.x - H.x) * Math.sin(c.yaw) + (q.z - H.z) * Math.cos(c.yaw), lean = ahead(N) / (N.y - H.y); for (const [i2, q] of at.entries()) if (i2 % d.cols > 1 && i2 % d.cols < d.cols - 2 /* its sides go with his shoulders */) { const w = ahead(q) - lean * Math.max(0, q.y - H.y); assert.ok(w < 0.03 * c.height, `${c.modelName} ${does}, picture ${i}: his cape is ${w.toFixed(3)} ahead of his back`) } }
      } g.player.input.set({ dir: { x: 0, z: 0 }, hold: [], press: [], yaw: 0 }); await s.tick(5)
    } assert.deepEqual(s.errors(), [])
  } finally { await s.close() }
})
test('a face blinks, feels and speaks by itself', async () => {
  const s = await bare(`g.plane({ size: 20, mat: 'olive' }); g.body('ann'); g.state.a = g.character('ann', { habits: false }); g.camera.look([0, 1.6, 2], [0, 1.5, 0])`, { tool: { motion: 'look' } })
  try {
    const face = () => s.eval((g) => { const m = g.state.a.model, q = (n) => m.getObjectByName(n).quaternion.toArray(); return { lid: q('lid_up_0'), jaw: q('jaw'), brow: q('brow_l') } }), off = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s2, x, i) => s2 + x * b[i], 0)))); await s.run(0.5); const calm = await face(); let most = 0
    for (let i = 0; i < 60; i++) { await s.run(0.1); most = Math.max(most, off((await face()).lid, calm.lid)) } assert.ok(most > 0.4, `its lids moved by ${most}`)
    await s.eval((g) => g.state.a.feel('rage', 0)); await s.run(0.6); const rage = await face(); assert.ok(off(rage.brow, calm.brow) > 0.2 && off(rage.jaw, calm.jaw) > 0.05, 'rage shows'); await s.eval((g) => { g.state.a.feel('calm', 0); g.state.a.talk(3) }); most = 0; for (let i = 0; i < 20; i++) { await s.run(0.1); most = Math.max(most, off((await face()).jaw, calm.jaw)) } assert.ok(most > 0.16 /* so that one sees it from across a street */, `its mouth opened by ${most}`)
  } finally { s.close() }
})
test('from one of the cast to the next: possess hands the controls over, and whoever was played before stands still', async () => {
  const s = await bare(`g.plane({ size: 80, mat: 'olive' }); g.body('pia', { build: 'elder' }); g.state.all = [g.character('pia', { control: true, pos: [0, 0], habits: false }), g.character('pia', { pos: [3, 0], habits: false }), g.creature('fox', { pos: [6, 0] })]`)
  try {
    const { g } = s, { all } = g.state, go = async (n) => { const from = all.map((e) => e.pos.z); for (let i = 0; i < n; i++) { g.player.input.set({ dir: { x: 0, z: 1 }, press: [], hold: [] }); await s.tick(1) } return all.map((e, i) => e.pos.z - from[i] > 0.6) }
    assert.deepEqual(await go(60), [true, false, false]); all[1].possess(g.player); await go(20); assert.deepEqual(await go(60), [false, true, false]); all[2].possess(g.player); await go(20); assert.deepEqual(await go(60), [false, false, true]); all[0].possess(g.player); await go(20); assert.deepEqual(await go(60), [true, false, false])
    assert.deepEqual(all.map((e) => [!!e.player, e.tags.has('player')]), [[true, true], [false, false], [false, false]]); assert.equal(g.player.entity, all[0]); assert.deepEqual(s.errors(), [])
  } finally { await s.close() }
})
test('two guests of one name in a round are themselves, each with his own moves and measures, and the same on a machine that has played before; the model is called what the game called it', async () => {
  const s = await bare(`g.plane({ size: 20 }); g.state.$guest = (build: any, attack: string, x: number) => g.character(g.body('guest', { build, moves: { attack } }), { pos: [x, 0] })`, { config: `assets: ['data:body_f', 'data:body_m', 'wave', 'punch', 'walk_heavy']` })
  const round = async () => { const all = [s.g.state.$guest('child', 'wave', 0), s.g.state.$guest('giant', 'punch', 3)]; await s.run(0.2); return all.map((e) => { const r = [e.modelName, e.timing('attack').seconds, e._clip('walk').name, e.height, e.girth()]; e.remove(); return r }) }
  const first = await round(); assert.deepEqual(first.map((x) => [x[0], x[1] > 2, x[2]]), [['guest', true, 'universal/walk_happy'], ['guest', false, 'universal/walk_heavy']]); assert.deepEqual(await round(), first); assert.deepEqual(s.errors(), []); await s.close()
})
test('mistakes say what to do', async () => {
  const s = await bare(`g.plane({ size: 20, mat: 'olive' }); g.body('ann')`); try {
    const says = (src) => s.eval((g, x) => { try { new Function('g', x)(g); return 'nothing' } catch (e) { return e.message } }, src)
    for (const [src, want] of [["g.body('frog')", /a kind of creature of that name[\s\S]*my_frog/], ["g.body('a b')", /letters and digits/], ["g.body('x', { bulid: 'child' })", /build/], ["g.body('x', (b) => b.wear('hat'))", /nothing like that to wear/], ["g.body('x', (b) => b.hair('bub'))", /bob/], ["g.body('x', (b) => b.put('tummy', (m) => m.ball(1)))", /no such place/], ["g.body('x', (b) => b.put('head', () => {}))", /nothing was made/], ["g.body('x', { voice: 'nova' })", /recorded voice[\s\S]*g\.character\('x'/], ["g.body('x', { mood: 'banana' })", /"mood" cannot be "banana"[\s\S]*smile/], ["g.body('x', { moves: { idle: 'idle_calmly' } })", /no such move[\s\S]*idle_calm/], ["g.body('x', { moves: { stand: 'idle_calm' } })", /nobody ever makes[\s\S]*idle, walk, run/], ["g.body('x', { tall: 178 })", /too much[\s\S]*Metres/], ["g.body('x', (b) => b.wear('shirt', { sleeves: 5 }))", /0 to 2/], ["g.character('ann').part('forarmL')", /nobody has a part[\s\S]*forearmL/], ["g.character('ann').hold('nose', 'x')", /no such place/], ["g.city({ folk: ['tiger'] })", /tiger/]]) assert.match(await says(src), want, src)
    assert.equal(await s.eval((g) => { g.body('ann'); const a = g.assets.model('ann').name; g.body('ann', (b) => { b.hair('afro') }); return [a, g.assets.model('ann').name].join() }), 'ann~1,ann~2', 'other words make another one under the same name')
  } finally { s.close() }
})
test('a cast stands in the picture, on screens and in streets, for one draw call each', async () => {
  const s = await play(`import { game } from 'geco'
    game({ title: 'Cast', bodies: { ann: [{ build: 'child' }, (b) => { b.wear('raincoat').wear('rainhat') }], bob: (b) => { b.head('bear').wear('waistcoat') } }, menu: { picks: { who: { items: [{ id: 'ann', model: 'ann' }, { id: 'bob', model: 'bob' }] } } },
      play(g) { g.sky({ time: 12 }); g.plane({ size: 30, mat: '#777777' }); g.state.before = 0; g.camera.look([0, 1.4, -5], [0, 0.8, 0], 40); g.state.add = () => { g.character('ann', { pos: [-0.8, 0], rot: Math.PI }); g.character('bob', { pos: [0.8, 0], rot: Math.PI, colors: { cloak: '#1040ff' } }) } } })`, { sees: true })
  try {
    const calls = () => s.eval((g) => g.render.info.calls); await s.run(0.3); const a = await calls(); await s.eval((g) => g.state.add()); await s.run(0.4); const b = await calls(); assert.ok(b > a && b - a <= 12, `two of them take ${b - a} calls, with their shadows`); assert.deepEqual((await s.problems()).filter((p) => p.level === 'error').map((p) => p.text), [])
    const url = await s.eval(async (g) => { for (let i = 0; i < 300; i++) { const u = g.picture('ann', { view: 'face', size: 64 }); if (!u.includes('geco-still-')) return u; await new Promise((r) => setTimeout(r, 10)) } return '' }); assert.match(url, /^data:image/, 'its portrait')
  } finally { await s.close() }
  const c = await play(`import { game } from 'geco'
    game({ title: 'Street', bodies: { ann: [{ build: 'child' }, (b) => { b.wear('raincoat') }], bob: (b) => { b.head('frog').wear('crown') } }, play(g) { g.sky({ time: 12 }); g.state.city = g.city({ blocks: [2, 1], folk: ['ann', 'bob'] }); g.camera.look([0, 3, -12], [0, 1, 0], 60) } })`, { sees: true })
  try {
    await c.run(1); const seats = await c.eval((g) => { const T = g.state.city.traffic, all = []; for (const s of T.seats(T.fleet)) all.push({ kind: s.dress.kind, rides: s.rides }) /* it is the same seat every time */; return { of: T.figures.length, wheel: all.filter((d) => !d.rides).map((d) => d.kind), beside: all.filter((d) => d.rides).map((d) => d.kind) } }); assert.ok(seats.wheel.length && seats.beside.length, JSON.stringify(seats)); assert.ok([...seats.wheel, ...seats.beside].every((k) => k < seats.of), `whoever drives or rides along is one of ${seats.of}: ${JSON.stringify(seats)}`)
    assert.deepEqual((await c.problems()).filter((p) => p.level === 'error').map((p) => p.text), [])
  } finally { await c.close() }
})
