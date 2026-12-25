// The library's people and animals in the engine: places for held things, colours, wearable parts, detail levels, faces, moves.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const cfg = { config: `controls: ['jump'], assets: ['attack', 'rifle_aim']` }, GROUND = `g.plane({ size: [200, 0, 200], mat: 'olive' });\n`

test('things are held the way they are used', async () => {
  const s = await play(GROUND + `const c = g.character('ranger_f', { tag: 'c' }); c.hold('left', 'shield_heater'); c.hold('right', 'sword_1'); const d = g.character('soldier_m', { pos: [2, 0], tag: 'd', hold: 'rifle_1' }); d.play('rifle_aim', { loop: true })`, cfg)
  await s.run(0.5); assert.deepEqual(await s.eval((g) => ['left', 'right'].map((k) => g.find('c').holding(k).parent.name)), ['lowerarm_l', 'hand_r'])
  const ahead = await s.eval((g) => { g._frame?.(1 / 60, 1); const d = g.find('d'), o = d.holding('right'), V = d.pos.constructor, a = new V(0, 0, 0).applyMatrix4((o.updateWorldMatrix(true, false), o.matrixWorld)), b = new V(0, 0, 1).applyMatrix4(o.matrixWorld); return b.sub(a).normalize().dot(d.forward) }); assert.ok(ahead > 0.97, `the barrel points ahead: ${ahead}`)
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('a model of your own goes into any hand, as an option and as a call, with a turn and a size', async () => {
  const s = await play(GROUND + `const staff = g.model((m) => { m.paint('wood'); m.cylinder(0.04, 1.6).at(0, 0.3) }), ob = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)); g.character('ranger_f', { tag: 'a', hold: staff }); g.character('ranger_f', { pos: [2, 0], tag: 'b', hold: { left: staff, back: 'sword_1' } }).hold('right', ob, { scale: 2, rot: [0, 1, 0], pos: [0, 0.2, 0] })
    g.creature('fox', { pos: [4, 0], tag: 'c', hold: staff }).hold('left', staff, { scale: 0.5 }); g.pickup({ model: staff, pos: [6, 3] }); g.state.ob = ob; g.state.said = [() => g.find('a')!.hold('right', { sword: 1 }), () => (g.prop as any)(staff, { pos: [0, 0] }), () => (g.model as any)('barrel')].map((f) => { try { f(); return '' } catch (e: any) { return e.message } })`, cfg)
  await s.run(0.4); const r = await s.eval((g) => { const wide = (e, slot) => { const b = g.find(e).holding(slot); if (!b) return null; let n = 0; b.traverse((x) => { if (x.isMesh) n++ }); return n }; return { a: wide('a', 'right'), left: wide('b', 'left'), back: wide('b', 'back'), right: wide('b', 'right'), fox: [wide('c', 'right'), wide('c', 'left')], ob: [g.state.ob.scale.x, +g.state.ob.rotation.y.toFixed(1), g.state.ob.position.y], said: g.state.said } }), say = JSON.stringify(r)
  for (const n of [r.a, r.left, r.back, r.right, ...r.fox]) assert.ok(n > 0, say); assert.deepEqual(r.ob, [2, 1, 0.2]); assert.match(r.said[0], /cannot be held[\s\S]*g\.model/); assert.match(r.said[1], /tower\.put\(\{ pos/); assert.match(r.said[2], /g\.prop\('barrel', \{ pos/); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('people take other colours and leave off hoods and capes', async () => {
  const s = await play(GROUND + `g.character('villager_m_1', { tag: 'a' }); g.character('villager_m_1', { pos: [2, 0], tag: 'b', colors: { top: '#204080' } }); g.character('ranger_f', { pos: [4, 0], tag: 'c' }).wear('hood', false)`, cfg)
  await s.run(0.2); const sums = await s.eval((g) => ['a', 'b', 'c'].map((t) => { let red = 0, tris = 0; g.find(t).model.traverse((o) => { if (!o.isMesh || !o.parent.visible) return; const c = o.geometry.attributes.color; tris += o.geometry.index.count / 3; if (c) for (let i = 0; i < c.count; i++) red += c.getX(i) }); return { red, tris } }))
  assert.ok(sums[1].red < sums[0].red - 20, `less red in a blue shirt: ${sums[1].red} of ${sums[0].red}`); assert.ok(sums[2].tris > 3000); assert.deepEqual(await s.errors(), []); await s.close()
  const t = await play(GROUND + `g.character('villager_m_1', { colors: { shirt: 'red' } })`, cfg); assert.match((await t.errors())[0], /no colour called "shirt"[\s\S]*Its colours: .*top/); await t.close()
})
test('every family knows the moves that games always use', async () => {
  const who = ['knight_m', 'toon_tiger', 'toy_mage', 'toy_robot_large', 'low_knight', 'fox', 'horse', 'eagle', 'dragon', 'spider', 'snake', 'shark', 'kaiju', 'low_cow', 'low_trex', 'low_fish_1', 'low_bat', 'low_slime', 'drone_eye', 'mech_quad']
  const s = await play(GROUND + `${JSON.stringify(who)}.forEach((n, i) => g.character(n, { pos: [(i % 7) * 4 - 12, Math.floor(i / 7) * 6], tag: n }))`, cfg)
  await s.run(0.4); assert.deepEqual(await s.errors(), []); const lacks = await s.eval((g, l) => l.flatMap((n) => ['idle', 'walk', 'run', 'attack', 'hit', 'die'].filter((m) => !g.find(n).can(m)).map((m) => n + ' ' + m)), who); assert.deepEqual(lacks, []); assert.deepEqual(await s.errors(), []); await s.close()
})
test('faces blink and show feelings', async () => {
  const s = await play(GROUND + `const c = g.character('casual_f_1', { tag: 'c' }); c.feel('shock', 0); g.camera.look([0, 1.7, 1.2], [0, 1.6, 0], 40)`, cfg)
  await s.run(0.6); const open = await s.eval((g) => { for (let i = 0; i < 20; i++) g._frame(1 / 60, 1); const j = g.find('c').model.getObjectByName('jaw'); return j ? Math.abs(j.quaternion.x) + Math.abs(j.quaternion.y) + Math.abs(j.quaternion.z) : -1 }); assert.ok(open > 0.02, `the mouth opens: ${open}`); assert.deepEqual(await s.errors(), []); await s.close()
})
