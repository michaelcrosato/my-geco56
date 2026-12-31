import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

/** Somebody in light clothes and somebody in dark ones, still as statues, on light or dark ground; and how much of the difference between them and what is behind them is left. */
const YARD = (ground) => `g.plane({ size: 120, mat: '${ground}' }); g.render.pipeline.post.grain = 0
  const who = ['doctor_f', 'ninja'].map((n, i) => g.character(n, { pos: [i * 1.5 - 0.75, 0], rot: Math.PI, hp: 100, tag: 'who' })); g.players[0].entity = who[0]; g.after(0.4, () => { for (const w of who as any[]) w._animate = () => {} })
  const S: any = (g.state.S = {}), apart = (a: any, b: any, i: number) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]), see = (on: boolean) => { for (const w of who) w.visible = on }
  S.shot = async () => (await g.render.pixels()).data; S.sight = () => { const c = g.fx.system.sight as any; g.camera.three.updateMatrixWorld(); c.turn = 0; c.frame(1) }
  S.pair = async () => { S.sight(); const a = await S.shot(); see(false); const b = await S.shot(); see(true); return [a, b] }
  S.look = async () => { const [a, b] = await S.pair(); S.there = []; for (let i = 0; i < a.length; i += 4) if (apart(a, b, i) > 60) S.there.push(i); S.was = S.there.reduce((n: number, i: number) => n + apart(a, b, i), 0); S.bare = a }
  S.left = async () => { const [a, b] = await S.pair(); return S.there.reduce((n: number, i: number) => n + apart(a, b, i), 0) / S.was }`

test('heroes and foes are seen through every blast, smoke and flash, from behind and from above, by day and at night', async () => {
  for (const [ground, time] of [['#d9d0be', 14], ['#34312e', 23]]) {
    const s = await play(`g.sky({ time: ${time} }); ${YARD(ground)}`, { sees: true, page: { width: 320, height: 180 } }); await s.run(0.6)
    const r = await s.eval(async (g) => {
      const S = g.state.S, F = g.fx.system, P = g.render.pipeline.post, out = {}
      for (const [view, from] of [['behind', [0, 2.4, -5]], ['above', [0, 9, -5]]]) {
        g.camera.look(from, [0, 0.9, 0], 42); await S.look()
        for (const n of ['explosion', 'explosion_huge', 'bonfire', 'smoke', 'blow_big', 'hit_crit']) { F.clear(); F.decals.clear(); if (/^(blow|hit)/.test(n)) for (const w of g.all('who')) g.fx(n, w, { sfx: false, shake: false }); else g.fx(n, [0, 0, -0.6], { sfx: false, shake: false }); await __geco.run(n === 'bonfire' || n === 'smoke' ? 1.4 : 0.15, false); const now = await S.left(); P.clear = 0; const hidden = await S.left(); P.clear = 0.6; out[`${n} ${view}`] = [now, hidden] }
      } return out
    })
    for (const [k, [now, hidden]] of Object.entries(r)) { assert.ok(now > (/huge/.test(k) ? 0.18 /* a figure in the largest blast of all, still plain to see: dark on bright sand is much to begin with */ : 0.27), `${k} at ${time}: only ${now.toFixed(2)} of them is left`); assert.ok(now > hidden - 0.06, `${k} at ${time}: ${now.toFixed(2)}, and ${hidden.toFixed(2)} without`) }
    assert.ok(r['explosion_huge behind'][0] > r['explosion_huge behind'][1] + 0.15, JSON.stringify(r)); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  }
})
test('only whoever fights near the hero counts, and only while something large lies before them', async () => {
  const s = await play(`g.plane({ size: 200 }); const c = (x: number, z: number, o: any = {}) => g.capsule({ pos: [x, 0.9, z], h: 1.8, hp: 50, body: 'kinematic', ...o }); const hero = c(0, 0, { tag: 'hero', name: 'hero' }); g.players[0].entity = hero
    c(1, 0, { name: 'foe' }); c(-1, 0, { name: 'guest', hp: undefined }); c(0, 70, { name: 'far' }); g.box({ name: 'crate', pos: [2, 0.5, 0], hp: 20, body: 'static' }); g.camera.look([0, 2, -6], [0, 1, 0])`)
  const seen = (sec) => s.eval(async (g, sec) => { await __geco.run(sec); return g.render.pipeline.clear.who.findIndex((x) => x.w <= 0) }, sec)
  await s.run(0.6); assert.equal(await seen(0.3), 0, 'nothing is before them'); await s.eval((g) => { g.fx.define('grit', { layers: [{ sprite: 'dot', count: 60, size: 0.05, speed: 2 }] }); g.fx('grit', [0, 1, -2]) }); assert.equal(await seen(0.1), 0, 'grit hides nobody')
  await s.eval((g) => { g.state.f = g.fx('smoke', [0, 0, -2], { scale: 2 }) }); assert.equal(await seen(1.5), 2, 'the hero and the foe'); await s.eval((g) => { g.state.f.stop(0.1) }); assert.equal(await seen(6), 0, 'it is over'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a blast at one metre does not blind: most of the scene is still there', async () => {
  const s = await play(`g.sky({ time: 14 }); ${YARD('#d9d0be')}; for (let i = 0; i < 14; i++) g.box({ pos: [i * 2 - 14, 1.5, 9 + (i % 3) * 3], size: [1, 3, 1], mat: i % 2 ? '#5a3f2c' : '#e8e2d4' }); g.camera.look([0, 1.6, -1.6], [0, 1.4, 4], 70)`, { sees: true, page: { width: 320, height: 180 } }); await s.run(0.6)
  const [white, same] = await s.eval(async (g) => { const S = g.state.S, a = await S.shot(); g.fx('explosion', [0, 0.6, -0.6], { sfx: false, shake: false }); await __geco.run(0.12, false); const b = await S.shot(); let white = 0, ab = 0, aa = 0, bb = 0, ma = 0, mb = 0, n = a.length / 4, L = (q, i) => q[i] * 0.3 + q[i + 1] * 0.59 + q[i + 2] * 0.11
    for (let i = 0; i < a.length; i += 4) { if (Math.min(b[i], b[i + 1], b[i + 2]) > 244 && Math.min(a[i], a[i + 1], a[i + 2]) < 230) white++; ma += L(a, i) / n; mb += L(b, i) / n } for (let i = 0; i < a.length; i += 4) { const p = L(a, i) - ma, q = L(b, i) - mb; ab += p * q; aa += p * p; bb += q * q } return [white / n, ab / Math.sqrt(aa * bb)] })
  assert.ok(white < 0.05, `${white} of the picture is white`); assert.ok(same > 0.6, `the scene is lost: ${same}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('marks of attacks stand out from every ground, cover little of it, and show how much they take', async () => {
  for (const [ground, time] of [['#d9d0be', 14], ['#34312e', 14], ['#34312e', 23], ['#b8341c', 14]]) {
    const s = await play(`g.sky({ time: ${time} }); ${YARD(ground)}; g.camera.look([0, 12, -0.1], [0, 0, 0], 30); for (const w of who) w.pos.z = 30`, { sees: true, page: { width: 240, height: 240 } }); await s.run(0.6)
    const r = await s.eval(async (g) => {
      const S = g.state.S, a = await S.shot(), out = {}, off = (b, i) => Math.max(Math.abs(b[i] - a[i]), Math.abs(b[i + 1] - a[i + 1]), Math.abs(b[i + 2] - a[i + 2])); for (const [k, damage] of [['light', 4], ['heavy', 45], ['deadly', 200]]) {
        const t = g.telegraph({ at: [0, 0], size: 2.6, seconds: 1, damage }); await __geco.run(0.5, false); const b = await S.shot(); t.cancel(); await __geco.run(0.4, false); let rim = 0, much = 0, all = 0, mid = 0, n = 0; const metre = 120 / (12 * Math.tan(15 * Math.PI / 180))
        for (let y = 0; y < 240; y++) for (let x = 0; x < 240; x++) { const d = Math.hypot(x - 119.5, y - 119.5) / metre, i = (y * 240 + x) * 4, o = off(b, i); if (d < 2.6) { all++; if (o > 70) much++ } if (d > 2.4 && d < 2.6) rim = Math.max(rim, o); if (d > 1.0 && d < 1.2) { mid += o; n++ } } out[k] = { rim, much: much / all, mid: mid / n }
      } return out
    })
    for (const [k, x] of Object.entries(r)) assert.ok(x.rim > 60, `${k} on ${ground} at ${time}: the rim is lost, ${JSON.stringify(x)}`)
    assert.ok(r.light.much < 0.25 && r.heavy.much < 0.5 && (ground === '#b8341c' /* red on red */ || r.light.much < r.heavy.much), `${ground} at ${time}: ${JSON.stringify(r)}`); assert.ok(r.light.mid < 80, `the ground within is hidden: ${JSON.stringify(r)}`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  }
})
test('however many blasts burn one place, a third of the ground is left', async () => {
  const s = await play(`g.sky({ time: 14 }); g.plane({ size: 60, mat: '#9a9488' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 9, -0.1], [0, 0, 0], 30)`, { sees: true, page: { width: 160, height: 160 } }); await s.run(0.4)
  const least = await s.eval(async (g) => { const a = (await g.render.pixels()).data; for (let i = 0; i < 9; i++) g.decal('scorch', [Math.sin(i) * 0.4, Math.cos(i) * 0.4], { size: 4, seconds: 0 }); await __geco.run(0.5); const b = (await g.render.pixels()).data, line = (v) => (v / 255) ** 2.2; let least = 1; for (let i = 0; i < a.length; i += 4) least = Math.min(least, line(b[i + 1]) / line(a[i + 1])); return least })
  assert.ok(least > 0.24 && least < 0.6, `${least} of the light is left`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a beacon is seen from far away and goes when it is stopped; a fire far off shows one flame', async () => {
  const s = await play(`g.sky({ time: 14 }); g.plane({ size: 900, mat: '#5d7a3c' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 3, -300], [0, 20, 0], 40); g.state.b = g.fx.beacon([0, 0], { color: '#ff3a5a' }); g.state.f = g.fx('bonfire', [30, 0], { sfx: false })`, { sees: true, page: { width: 320, height: 180 } }); await s.run(3)
  const r = await s.eval(async (g) => { const shot = async () => (await g.render.pixels()).data, on = await shot(), lit = g.render.pipeline.late.children.find((m) => m.name === 'beacons').geometry, n = lit.instanceCount; g.state.b.stop(0.2); g.state.f.stop(); await __geco.run(6); const off = await shot(); let there = 0; for (let y = 20; y < 88; y++) { let most = 0; for (let x = 150; x < 170; x++) { const i = (y * 320 + x) * 4; most = Math.max(most, Math.abs(on[i] - off[i]) + Math.abs(on[i + 2] - off[i + 2])) } if (most > 40) there++ } return { there, n, left: lit.instanceCount, alive: g.state.b.alive } })
  assert.ok(r.there > 45, `rows of the picture in which the pillar shows: ${JSON.stringify(r)}`); assert.deepEqual([r.n, r.left, r.alive], [2, 0, false], JSON.stringify(r)); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('a line that starts something endless again and again is told once, with its place; those that are meant to stay are not', async () => {
  const s = await play(`g.plane({ size: 40 }); const foe = g.capsule({ pos: [4, 0.9, 0], h: 1.8, body: 'none' }); for (let i = 0; i < 16; i++) g.fx('torch', [i - 8, 1, 5], { sfx: false }) // a row of torches
    g.every(0.5, () => { g.fx('embers', [0, 1, 0], { loop: true }); g.fx('fire', foe, { sfx: false }); g.fx('steam', [2, 1, 0], { seconds: 1 }) }); g.after(1, () => { g.every(0.5, () => { if (g.state.on) g.fx('smoke', [g.range(-5, 5), 0, 3]) }) })`)
  await s.run(9); assert.deepEqual(await s.errors(true), []); await s.eval((g) => { g.state.on = true }); await s.run(9); const told = await s.errors(true); assert.equal(told.length, 1, told.join('\n')); assert.match(told[0], /g\.fx\('smoke'\)[^]*started it 11 times[^]*stop[^]*seconds[^]*loop: true/); assert.match(told[0], /At: .*main\.ts:\d+/); await s.close()
})
test('the dust behind the heels of somebody who runs hides nobody, and no pass is drawn for it; a cloud before them does', async () => {
  const s = await play(`g.plane({ size: 200, mat: '#c2ad8e' }); const h = g.character('knight_m', { control: true, camera: 'third' }); g.player.input.set({ move: [0, 1] }); let t = 0; g.update((dt) => { if (h.vel.length() > 2 && (t -= dt) < 0) { t = 0.2; g.fx('step', h.pos) } }); g.state.cloud = () => g.fx('smoke', [h.pos.x, 0.2, h.pos.z], { scale: 2 })`); await s.run(1)
  const count = (seconds) => s.eval(async (g, seconds) => { let on = 0, dust = 0; for (let i = 0; i < seconds * 60; i++) { await __geco.run(1 / 60); if (g.render.pipeline.clear.who[0].w > 0) on++; if (g.fx.system.particles.n) dust++ } return { on, dust } }, seconds)
  const run = await count(2); assert.ok(run.dust > 60, `there is dust in ${run.dust} pictures`); assert.equal(run.on, 0); await s.eval((g) => { g.player.input.set({ move: [0, 0] }) }); await s.run(0.5); await s.eval((g) => g.state.cloud()); assert.ok((await count(1.5)).on > 30); assert.deepEqual(await s.errors(true), []); await s.close()
})
