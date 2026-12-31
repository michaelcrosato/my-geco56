// Prints: whoever walks on soft ground leaves them, the list of the rules is what is seen, snow fills them, wet soles dry, and whoever hunts can follow them.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const BLIND = { blind: true }, SNOW = `g.world({ biome: 'snow', size: 120, landmarks: false, trees: 0, details: 0, water: false, flat: [{ at: [0, 0], r: 50 }] });`

test('feet, paws, wheels and a sledge leave prints in snow, a left one and a right one in turn, on the way that somebody went; on rock and grass there are none', async () => {
  const s = await play(`${SNOW} g.state.a = g.character('toy_knight', { pos: [0, 0] }); g.state.b = g.creature('dog', { pos: [6, 0] }); g.state.c = g.vehicle('buggy', { pos: [-8, 0] }); g.state.d = g.character('toy_rogue', { pos: [14, 0], skills: true }); g.state.sledge = g.toy('sledge', { pos: [14, 1] })`, { ...BLIND, config: 'controls: { jump: true, interact: true }' })
  const r = await s.eval(async (g) => {
    const { a, b, c, d, sledge } = g.state, foot = () => g.prints.of(a), at = c.pos.clone(); await __geco.tick(20); g._alone = true; for (let i = 0; i < 30; i++) { c.pos.z += 0.2; c._move(1 / 60) } g._alone = false; c.pos.copy(at); const foreseen = g.prints.of(c).filter((p) => p.place.z > 1).length; a.goTo([0, 12]); b.goTo?.([6, 12]); for (let i = 0; i < 240; i++) { b.move({ x: 0, z: 1 }); c.drive({ gas: 0.5 }); await __geco.tick(1) } const l = foot(), k = g.prints.of(b), w = g.prints.of(c)
    void d.do('ride', sledge); for (let i = 0; i < 300; i++) { if (d.doing !== 'stand') d.move({ x: 0, z: 1 }, true); if (i === 200) void d.do('jump'); await __geco.tick(1) } const run = g.prints.of(sledge)
    return { foreseen, runs: run.length, runner: run[0]?.kind, begins: run.filter((p) => p.foot).length, n: l.length, turns: l.every((p, i) => !i || p.foot !== l[i - 1].foot), way: l.every((p) => Math.abs(p.place.x) < 0.3 && Math.abs(p.yaw) < 0.3), newest: l.every((p, i) => !i || p.age >= l[i - 1].age && p.place.z <= l[i - 1].place.z + 0.1), snow: l.every((p) => p.surface === 'snow' && p.left > 0.95), paw: k[0]?.kind, wheel: w[0]?.kind, wheels: w.length, near: g.prints.near([0, 6], 2).filter((p) => p.who === a).length, next: g.prints.next(l[3])?.n === l[2].n }
  })
  assert.ok(r.n > 5 && r.wheels > 5 && r.near > 0 && r.near < r.n, JSON.stringify(r)); assert.ok(r.turns && r.way && r.newest && r.snow && r.next, JSON.stringify(r)); assert.deepEqual([r.paw, r.wheel, r.runner], ['paw', 'wheel', 'runner']); assert.ok(!r.foreseen, 'a step that is only foreseen leaves prints'); assert.ok(r.runs > 5 && r.begins === 2, `a jump breaks the track of a sledge: ${JSON.stringify(r)}`); assert.deepEqual(await s.errors(true), []); await s.close()
  const m = await play(`g.world({ biome: 'meadow', size: 100, landmarks: false, trees: 0, water: false, paths: false }); g.state.a = g.character('toy_knight', { pos: [0, 0] })`, BLIND); assert.equal(await m.eval(async (g) => { g.state.a.goTo([0, 10]); await __geco.run(3); return g.prints.of(g.state.a).filter((p) => p.surface !== 'dust').length }), 0); await m.close()
})

test('falling snow fills prints, clearing the snow takes them away, wet soles leave some on stone until they are dry, and prints: false leaves none', async () => {
  const s = await play(`${SNOW} g.state.a = g.character('toy_knight', { pos: [0, 0] })`, BLIND)
  const r = await s.eval(async (g) => { const { a } = g.state; a.goTo([0, 8]); await __geco.run(3); const n = g.prints.of(a).length, [p] = g.prints.of(a).slice(-1); g.sky.set({ weather: 'snow' }, 0); await __geco.run(15); const half = g.prints.of(a).slice(-1)[0]?.left; await __geco.run(60); return { n, was: p.left, half, gone: g.prints.of(a).length } })
  assert.ok(r.n > 4 && r.was > 0.95 && r.half > 0.1 && r.half < 0.9 && r.gone === 0, JSON.stringify(r)); await s.close()
  const v = await play(`g.world({ biome: 'meadow', size: 100, landmarks: false, trees: 0, water: false }); const ash = g.state.ash = g.veil('ash'); ash.fill(); g.state.a = g.character('toy_knight', { pos: [0, 0] })`, BLIND)
  const w = await v.eval(async (g) => { const { a, ash } = g.state; a.goTo([0, 10]); await __geco.run(3); const l = g.prints.of(a), n = l.length, kind = l[0].surface; ash.clear([0, 0], { r: 6, seconds: 0 }); await __geco.run(2); const left = g.prints.of(a); return { n, kind, left: left.length, far: left.every((p) => p.place.z > 4) } })
  assert.ok(w.kind === 'ash' && w.left > 0 && w.left < w.n && w.far, JSON.stringify(w)); await v.close()
  // Whatever the rules find has to be there for the eye as well, also beside the print: dry earth and rot show them, and those go with the region.
  const u = await play(`g.world({ biome: 'meadow', size: 100, landmarks: false, trees: 0, water: false, paths: false }); g.state.dry = g.veil('dry'); g.state.rot = g.veil('corrupt'); g.state.dry.fill(); g.state.a = g.character('toy_knight', { pos: [0, 0] })`, BLIND)
  const k = await u.eval(async (g) => {
    const { a, dry, rot } = g.state, out = []; for (const v of [dry, rot]) { a.goTo([0, v === dry ? 10 : 0]); await __geco.run(3); __geco.draw(1 / 60); const l = g.prints.of(a), s = g.prints.stamps, deep = (x, z) => { const X = Math.floor(x / 0.8), Z = Math.floor(z / 0.8), t = s.tiles.find((t) => t.x === X && t.z === Z); return t ? t.field[(Math.floor((z / 0.8 - Z) * 58) + 1) * 60 + Math.floor((x / 0.8 - X) * 58) + 1] / 255 : 0 }
      const seen = l.slice(1, -1).map((p) => [deep(p.place.x, p.place.z) > 0.5, deep(p.place.x, p.place.z + 0.55) > 0.1, deep(p.place.x + 1.2, p.place.z) === 0]); v.clear(); if (v === dry) rot.fill(); await __geco.run(2); __geco.draw(1 / 60); out.push({ kind: l[0].surface, n: l.length, seen: seen.every((q) => q.every(Boolean)), left: g.prints.of(a).filter((p) => p.surface === l[0].surface).length, tiles: s.tiles.some((t) => t.field.some((x) => x)) }) } return out
  })
  assert.deepEqual(k.map((x) => [x.kind, x.n > 4, x.seen, x.left, x.tiles]), [['dust', true, true, 0, false], ['rot', true, true, 0, false]], JSON.stringify(k)); await u.close()
  const f = await play(`g.sky({}); g.box({ pos: [0, -0.5, 0], size: [60, 1, 60], mat: 'concrete' }); g.water({ area: { at: [0, 0], size: [8, 4] }, level: 0.12 }); g.state.a = g.character('toy_knight', { pos: [0, 0] })`, BLIND)
  const t = await f.eval(async (g) => { const { a } = g.state; a.goTo([0, 20]); await __geco.run(4.5); const l = g.prints.of(a); __geco.draw(1 / 60); const seen = g.fx.system.decals.list.filter((d) => l.some((p) => p.place.distanceTo(d.pos) < 0.05 && Math.abs(d._life - p.left * 20) < 0.1)).length, wants = g.render.gpu.wants.prints; await __geco.run(22); return { seen, wants: !!wants, n: l.length, wet: l.every((p) => p.surface === 'wet' && p.place.z > 1.9), dry: g.prints.of(a).length } })
  assert.ok(t.n > 3 && t.n < 18 && t.wet && t.dry === 0, JSON.stringify(t)); assert.ok(t.seen === t.n && !t.wants, `what the list has is what is seen, and no shader has to know of it: ${JSON.stringify(t)}`); await f.close()
  const o = await play(`${SNOW.replace('water: false', 'water: false, prints: false')} g.state.a = g.character('toy_knight', { pos: [0, 0] })`, BLIND); assert.equal(await o.eval(async (g) => { g.state.a.goTo([0, 8]); await __geco.run(3); return g.prints.of(g.state.a).length }), 0); await o.close()
})

test('a guard who comes across prints follows them to whoever left them; one that is told not to does not', async () => {
  const code = (o) => `${SNOW} g.sky({ time: 'noon' }); const h = g.state.h = g.character('toy_rogue_hooded', { pos: [14, 24], control: true }); g.box({ pos: [8, 2, 24], size: [0.6, 6, 14] }); g.prints.lay([[0, 0], [0, 14], [14, 14], [14, 24]], { who: h }); g.state.b = g.guard(g.character('toy_barbarian', { pos: [-6, 4] }), { patrol: [[-6, 4], [6, 4]], sight: 7, ${o} })`
  const run = async (o) => { const s = await play(code(o), BLIND); const r = await s.eval(async (g) => { const { b, h } = g.state, seen = []; b.e.on('notice', (n) => seen.push(n.what)); let near = 99, at = 0; for (let i = 0; i < 400 && b.level !== 'alert'; i++) { await __geco.run(0.1); near = Math.min(near, b.e.dist(h)); at = g.time } return { seen, level: b.level, near, at } }); assert.deepEqual(await s.errors(true), []); await s.close(); return r }
  const yes = await run(''), no = await run('tracks: false'); assert.ok(yes.seen[0] === 'print' && yes.level === 'alert', JSON.stringify(yes)); assert.ok(!no.seen.includes('print') && no.level !== 'alert', JSON.stringify(no))
})
