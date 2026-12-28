// Sieges and builders: one can count who comes, see where they walk and understand why they got through; towers take paths and help each other, foes have phases, gate and keep may be one's own.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { next, press } from '../tools/fit.mjs'
import { table, written } from '../tools/towers.mjs'
import { play } from './harness.mjs'
const ROAD = `[[-13, -4], [-6, -4], [-3, 1], [3, 3], [6, -2], [13, -1]]`, PLOTS = `[[-7, -1.4], [-1.6, -2.4], [0.4, 0], [3, -0.8], [8, 1.6], [-5, 3.6], [-10.6, 6.2], [10.6, -6.4]]`
const BOARD = `const board = g.board({ size: [24, 16], paths: [${ROAD}], plots: ${PLOTS} });`, CONTROLS = `controls: { pointer: true, confirm: true, cancel: true }`
/** A straight road, a board without anything else, a builder and a siege that sends nobody by itself: g.b, g.s. */
const YARD = (kinds, siege = '') => `const board = g.board({ size: [30, 10], sights: [], life: 0, plants: 0, paths: [[[-16, 0], [16, 0]]], plots: [[-5, 2], [-2.5, 2], [0, 2], [2.5, 2], [5, 2], [0, -1.9], [2.5, -1.9], [-2.5, -1.9]] }); g.state.gold = 9000; const b = g.builder({ kinds: ${kinds} }), s = g.siege({ level: 'normal', lives: 99, day: false, waves: ['1 grunt'], ${siege} }); (g as any).b = b; (g as any).s = s`

test('roads part from their land by 12 points of lightness in every biome, at every hour', { timeout: 900000 }, async () => {
  const s = await play(`g.board({ biome: (g as any).sceneParams.biome ?? 'meadow', name: false, size: [24, 16], life: 0, plants: 0, sights: [], paths: [${ROAD}], day: false })`, { config: CONTROLS, sees: true, page: { width: 400, height: 250 } }), bad = []
  for (const biome of ['meadow', 'autumn', 'cherry', 'snow', 'desert', 'jungle', 'swamp', 'volcano', 'graveyard']) {
    const all = await s.eval(async (g, biome) => {
      await g.go('play', { biome }, 0); await __geco.run(0.2); const out = [], B = g.boards[0], R = B.routes[0], half = B.width / 2, V = R.pts[0].clone(), at = { pos: V.clone(), dir: V.clone() }, mean = (l) => l.reduce((a, b) => a + b, 0) / l.length
      const line = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }, light = (r, G, b) => { const y = 0.2126 * line(r) + 0.7152 * line(G) + 0.0722 * line(b); return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y }
      for (const h of [5.8, 8, 12, 18.6, 21.5]) {
        g.sky.set({ time: h }, 0); await __geco.run(0.2); const { w, h: H, data } = await g.render.pixels(), see = (x, z) => { const p = g.render.toScreen(V.set(x, B.height(x, z), z)), X = Math.round(p.x / g.render.width * w), Y = Math.round(p.y / g.render.height * H); if (X < 1 || Y < 1 || X >= w - 1 || Y >= H - 1) return; const k = (Y * w + X) * 4; return light(data[k], data[k + 1], data[k + 2]) }
        const road = [], land = []; for (let d = 2; d < R.length - 2; d += 0.25) { R.at(d, at); const { x, z } = at.pos, { x: dx, z: dz } = at.dir; for (const k of [-0.6, -0.3, 0, 0.3, 0.6]) { const v = see(x - dz * k * half, z + dx * k * half); if (v !== undefined) road.push(v) } for (const q of [-1, 1]) for (const e of [0.5, 0.75, 1]) { const a = x - dz * q * (half + e), b = z + dx * q * (half + e); if (B.toRoad(a, b) < 0.4 || B.room(a, b) < 0) continue; const v = see(a, b); if (v !== undefined) land.push(v) } }
        out.push([h, Math.round(mean(road)), Math.round(mean(land)), +(mean(road) - mean(land)).toFixed(1)])
      } return out
    }, biome)
    for (const [h, road, land, by] of all) if (Math.abs(by) < 12) bad.push(`${biome} at ${h}: road ${road}, land ${land}`); assert.ok(all.every((x) => Math.sign(x[3]) === Math.sign(all[0][3])), `${biome}: at some hour between the two they are alike: ${JSON.stringify(all)}`)
  } assert.deepEqual(bad, []); assert.deepEqual(await s.errors(), []); await s.close()
})

test('portraits that arrive while a wave is waited for are put into the card as it stands: nobody presses a button that is no longer there', async () => {
  const s = await play(YARD('{ archer: {} }', `waves: ['3 slime, 2 bat', '4 grunt'],`), { config: CONTROLS, live: true, tool: { quality: 'medium' } })
  const r = await s.page.evaluate(async () => {
    const pics = () => [...document.querySelectorAll('.geco-siege .ui-n em')].map((e) => !!e.querySelector('img')), next = () => new Promise(requestAnimationFrame); while (!pics().length || pics().includes(false)) await next(); const { s, herd } = __geco.g, { likeness } = herd, { card } = s, k = s.kinds.slime; herd.likeness = (of, o, put) => likeness(of, o, (src) => setTimeout(() => put(src), 200)); Object.assign(k, { tint: true, color: '#ff40ff' }) /* one that nobody has taken yet */; card.faces.clear(); card.is = ''; await next(); await next(); const before = pics(), start = document.querySelector('.geco-siege button'); let same = true
    for (const end = performance.now() + 9000; pics().includes(false) && performance.now() < end;) { await next(); same &&= start.isConnected } return { before, after: pics(), same, waits: __geco.g.render.gpu.card.kind === 'webgpu' }
  }); assert.deepEqual([r.after, r.same], [[true, true], true]); if (r.waits) assert.ok(r.before.includes(false), 'they were there at once'); assert.deepEqual(await s.errors(), []); await s.close()
})

test('foes march in ranks: twenty of them are twenty, nobody walks in another, whoever is quicker passes beside', async () => {
  const s = await play(`${BOARD} (g as any).s = g.siege({ level: 'normal', lives: 999, calm: 0, waves: ['20 swarm', '12 grunt', '8 runner', '5 brute', '8 shell', '8 bat', '6 slime', '6 ghost', '6 healer', '6 brute, 8 runner'] })`, { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const S = g.s, out = {}; for (let n = 0; n < 10; n++) {
      S.call(); let worst = 0, off = 0, most = 0; for (let i = 0; i < 40; i++) {
        await __geco.run(0.4, false); most = Math.max(most, S.foes.length); for (const [k, a] of S.foes.entries()) { const A = S.ranks.body(a), R = S.roads[0]; off = Math.max(off, Math.abs(a._route.o.side) + A.wide / 2); for (const b of S.foes.slice(k + 1)) { const B = S.ranks.body(b), ds = Math.abs(a._route.o.side - b._route.o.side), da = Math.abs(a.along - b.along), w = Math.max(0, (A.wide + B.wide) / 2 - ds) / Math.min(A.wide, B.wide), l = Math.max(0, (A.long + B.long) / 2 - da) / Math.min(A.long, B.long); worst = Math.max(worst, Math.min(1, w) * Math.min(1, l)) } }
      } out[S.waves[n].foes.map((f) => `${f[1]} ${f[0]}`).join(', ')] = [most, +worst.toFixed(2), +off.toFixed(2)]; for (const f of [...S.foes]) f.remove(); S.todo.length = 0; await __geco.run(0.1)
    } return out
  })
  for (const [who, [most, worst, off]] of Object.entries(r)) { const mixed = who.includes(','); assert.ok(most >= (mixed ? 10 : parseInt(who) * 0.7), `${who}: ${most} at once`); assert.ok(worst < (mixed ? 0.75 : 0.2), `${who}: one covers ${worst} of another`); assert.ok(off < (mixed ? 2 : 1.35), `${who}: up to ${off} m from the middle of a road 1.5 m wide`) } assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whom a game leads another way has not got through: at its end it goes on along its road, and counts when it comes to the castle', async () => {
  const s = await play(YARD('{ archer: {} }'), { config: CONTROLS }), now = () => s.eval((g) => { const e = g.state.e; return { lives: g.state.lives, leaked: g.s.leaked, x: e.pos.x, z: e.pos.z, there: g.s.foes.includes(e) } })
  await s.eval((g) => { const e = g.state.e = g.s.spawn('grunt', 0, 6); e.follow(g.route([[-10, 0], [-8, 3.5], [-2, 3.5], [0, 0.6]]), { speed: 6 }) }); await s.run(1); const away = await now(); assert.ok(away.there && away.lives === 99 && away.z > 1.5, JSON.stringify(away))
  await s.run(2.5); const back = await now(); assert.ok(back.there && back.lives === 99 && Math.abs(back.z) < 1 && back.x > -1, JSON.stringify(back)); await s.eval((g) => { g.state.e.haste = 12 }); await s.run(3); const end = await now(); assert.ok(!end.there && end.lives < 99 && end.leaked === 1, JSON.stringify(end)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a heap of them has one bar with its number, and one ring around all; apart each has its own again', async () => {
  const s = await play(YARD('{ archer: {} }', `waves: ['24 swarm']`), { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const S = g.s, M = S.marks, now = () => [M.crowds.length, Math.max(...M.crowds.map((c) => c.n)), M.meshes[2].geometry.instanceCount, M.meshes[1].geometry.instanceCount], near = () => { const a = M.rings[3].array; return Array.from({ length: M.list.length }, (_, i) => a[i * 4] < 90).filter(Boolean).length }, out = {}
    for (let i = 0; i < 12; i++) { const f = S.spawn('swarm', 0, 6 + i * 2, 1, 0); f.haste = 0; f.hurt(4) } await __geco.run(0.6); __geco.draw(); out.apart = [...now(), near()]; for (const [i, f] of S.foes.entries()) { f.along = 14 + (i % 4) * 0.3; f._route.o.side = Math.floor(i / 4) * 0.3 - 0.3 } for (let i = 0; i < 6; i++) { await __geco.tick(2); __geco.draw(1 / 30) } out.heap = [...now(), near()]; return out
  })
  assert.deepEqual(r.apart, [12, 1, 12, 12, 0]); assert.ok(r.heap[0] <= 3 && r.heap[1] >= 8, `${r.heap}`); assert.equal(r.heap[3], 12, 'every one of them still has his part of the ring'); assert.equal(r.heap[4], 12); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('plots, gate and castle never lie under the display, whatever the device; roads and gates lie in the sharp part of the picture', async () => {
  for (const [width, height, device] of [[1280, 720], [undefined, undefined, 'phone'], [undefined, undefined, 'portrait'], [undefined, undefined, 'tablet']]) {
    const s = await play(`g.board({ edge: 'table', size: [26, 16], paths: [[[14, -4.6], [7, -4.2], [4, 0], [7, 4], [1, 5], [-3, 1], [-2, -4], [-7, -5], [-9, 0], [-14, 2.4]]], plots: [[7.2, -1.4], [2.4, -3], [0.5, 3], [-5.6, 2.2], [9.8, 4], [-11.2, -2], [9.6, -6.6], [-9.4, -6.6], [0, -6.8]] }); g.builder({ kinds: { archer: {} } }); g.siege({ waves: 3, power: { label: 'Bell', icon: 'bell', run: () => {} } }); g.abilities(g.player, { star: { every: 9, run: () => {} }, wind: { every: 9, run: () => {} }, help: { every: 9, run: () => {} } })`, { config: `controls: { pointer: true, confirm: true, cancel: true, star: { label: 'Star', icon: 'star', key: 'q' }, wind: { label: 'Wind', icon: 'next', key: 'e' }, help: { label: 'Help', icon: 'help', key: 'r' } }`, device, page: device ? undefined : { width, height } }); await s.run(2.5)
    const r = await s.eval((g) => {
      const { width: W, height: H } = g.render, S = g.sieges[0], V = g.boards[0].plots[0].pos.clone(), at = (x, y, z) => { const p = g.render.toScreen(V.set(x, y, z)); return [p.x, p.y] }, boxes = g.ui.room.stays(), out = [], P = g.render.pipeline.post, cam = g.camera.three, eye = cam.position, look = cam.getWorldDirection(V.clone())
      const see = (name, p, r, tall) => { const [x, y] = at(p.x, p.y, p.z), [a] = at(p.x + r, p.y, p.z), [, t] = at(p.x, p.y + tall, p.z), w = Math.abs(a - x), b = { l: x - w, r: x + w, t: Math.min(y - w * 0.5, t), b: y + w * 0.5 }; for (const q of boxes) if (b.l < q.r && b.r > q.l && b.t < q.b && b.b > q.t) out.push(`${name} lies under the display`); if (b.l < 0 || b.r > W || b.t < 0 || b.b > H) out.push(`${name} leaves the picture`) }
      g.boards[0].plots.forEach((p, i) => see('plot ' + i, p.pos, 0.8, 0)); see('the gate', S.gates[0].pos, 0.9, 1.7); see('the castle', S.keep.pos, 1, 1.8)
      const blur = (p) => { const z = (p.x - eye.x) * look.x + (p.y - eye.y) * look.y + (p.z - eye.z) * look.z; return (Math.abs(z - P.focus) - P.focusRange * 0.35) / (P.focusRange + z * 0.35) }; for (let d = 1.5; d < S.roads[0].length - 1.5; d += 0.5) { const p = S.roads[0].at(d).pos; if (blur(p) > 0.02) out.push(`the road is blurred ${blur(p).toFixed(2)} at ${d}`) } if (blur(S.gates[0].pos) > 0.02) out.push('the gate is blurred'); return [boxes.length, out]
    }); assert.ok(r[0] >= 3, `${r[0]} parts of the display`); assert.deepEqual(r[1], [], device ?? `${width} × ${height}`)
    // A card that is as large as the screen for a moment, while its faces load, moves nothing for good.
    const far = await s.eval(async (g) => { const was = g.camera.distance, all = { l: 0, t: 0, r: g.render.width, b: g.render.height * 0.8 }; g.ui.room.hold('flicker', 5, [all], true); await __geco.run(0.1); g.ui.room.hold('flicker', 5, [], true); await __geco.run(1); return g.camera.distance / was }); assert.ok(Math.abs(far - 1) < 0.06, `the view went ${far.toFixed(2)} times as far`); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})

test('from the third stage on a tower takes one of two paths, chosen in its ring; own ones, none, and mistakes', async () => {
  const s = await play(`${BOARD} g.state.gold = 5000; (g as any).b = g.builder({ kinds: { archer: {}, plain: { like: 'cannon', paths: false }, tent: { model: 'barrel', turret: { range: 4, damage: 10 }, stages: [], paths: { far: { text: 'Far.', cost: 70, turret: { range: 8 } }, hard: { like: 'lance', label: 'Hard' } } } } })`, { config: CONTROLS, page: { width: 1280, height: 720 } }); await s.run(0.3)
  const names = await s.eval(async (g) => { const P = g.boards[0].plots, B = g.b; B.build(P[2], 'archer'); await __geco.run(1.2); B.upgrade(B.built[0]); await __geco.run(1.2); void B.open(B.built[0]); await __geco.run(0.2); g.ui.nav.focus(document.querySelectorAll('.geco-wheel>button')[1]); await __geco.run(0.1); return [[...document.querySelectorAll('.geco-wheel>button em')].map((e) => e.textContent), document.querySelector('.geco-wheel p').textContent] })
  assert.deepEqual(names[0], ['Hunters', 'Arrow rain', 'Target', 'Sell']); assert.match(names[1], /Arrow rain III.*four at once.*Targets at once– → 4/s); await s.page.keyboard.press('Digit2'); await s.run(1.2)
  const r = await s.eval(async (g) => {
    const P = g.boards[0].plots, B = g.b, a = B.built[0], out = { took: [a.path, a.stage, a.name, a.is('rain'), a.gun.o.shots, B.paths(a)] }; B.upgrade(a); await __geco.run(1); out.top = [a.stage, a.gun.o.shots, B.next(a), B.upgrade(a)]
    const p = B.build(P[3], 'plain'); await __geco.run(1.2); B.upgrade(p); await __geco.run(1); out.plain = [B.paths(p), B.upgrade(p)]; await __geco.run(1); out.third = [p.stage, p.path, p.gun.o.damage]; const t = B.build(P[4], 'tent'); await __geco.run(1.2); out.own = [B.paths(t), B.next(t, 'far')]; B.upgrade(t, undefined, false, 'far'); await __geco.run(1); out.far = [t.gun.o.range, t.gun.o.damage, B.next(t)]; try { B.upgrade(t, undefined, false, 'farr') } catch (e) { out.no = e.message } return out
  })
  assert.deepEqual(r.took, ['rain', 3, 'Arrow rain', true, 4, []]); assert.deepEqual(r.top, [4, 6, undefined, false]); assert.deepEqual(r.plain, [[], true]); assert.deepEqual(r.third, [3, '', 68]); assert.deepEqual(r.own, [['far', 'hard'], 70]); assert.deepEqual(r.far, [8, 10, undefined]); assert.match(r.no, /no path called "farr"[^]*far/); assert.deepEqual(await s.errors(true), []); await s.close()
  for (const [kinds, says] of [[`{ archer: { paths: { hunter: { like: 'huntrs' as any }, b: { like: 'rain' } } } }`, /"like" cannot be "huntrs"[^]*hunters/], [`{ archer: { paths: { far: { text: 'Far.' }, b: { like: 'rain' } } } }`, /paths\.far changes nothing[^]*turret/], [`{ archer: { paths: { rain: {} } } }`, /only one path[^]*stages/]]) { const e = await play(`${BOARD} g.builder({ kinds: ${kinds} })`, { config: CONTROLS }); assert.match((await e.errors(true)).join('\n'), says); await e.close() }
})
test('the table in docs/strategy.md has the numbers of the towers', async () => { assert.equal(written(), await table(), 'node tools/towers.mjs writes it anew') })
test('what a shot does where it lands is written in numbers of its turret', async () => {
  const s = await play(YARD('{ archer: {} }'), { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const S = g.s, out = {}, clear = async () => { for (const f of [...S.foes]) f.remove(); for (const e of g.all('post')) e.remove(); await __geco.run(0.3) }, foe = (kind, x, hp = 100, side = 0) => { const f = S.spawn(kind, 0, x + 16, 1, side); f.maxHp = f.hp = hp; f.haste = 0; return f }, post = (o) => { const e = g.box({ size: [0.4, 1.5, 0.4], pos: [0, 0.75, 2], body: 'none', tag: 'post' }); return e.turret({ range: 7, rate: 0.01, damage: 20, ...o }) }, lost = (l) => l.map((f) => Math.round((f.maxHp - f.hp) * 10) / 10), wait = () => __geco.run(1.6)
    let l = [foe('grunt', 1), foe('grunt', -1), foe('grunt', 2.5), foe('grunt', -2.5)], t = post({ shots: 3 }); await wait(); out.shots = lost(l).filter(Boolean).length; await clear()
    l = [foe('brute', 0, 1000)]; t = post({ salvo: 3 }); await wait(); out.salvo = lost(l); out.total = [t.total, t.beaten]; await clear()
    l = [foe('grunt', 0), foe('grunt', 1), foe('grunt', 4)]; t = post({ splash: 2, pick: 'near' }); await wait(); out.splash = lost(l).map((x) => Math.sign(x)); out.rim = lost(l)[1] < lost(l)[0]; await clear()
    l = [foe('grunt', 0), foe('grunt', 1.8), foe('grunt', 3.6), foe('grunt', 8)]; t = post({ jumps: 2, pick: 'near' }); await wait(); out.jumps = lost(l); await clear()
    l = [foe('grunt', 0)]; t = post({ leaves: ['burn', { seconds: 5, damage: 1 }], marks: 1.5 }); await wait(); const hp = l[0].hp, on = l[0].afflicted('burn'); l[0].cure(); l[0].hurt(10); out.leaves = [on, Math.round(hp - l[0].hp)]; await clear()
    l = [foe('grunt', 0), foe('bat', 0, 100)]; t = post({ against: { flying: 3 }, shots: 2 }); await wait(); out.against = lost(l); await clear()
    l = [foe('brute', 0, 900)]; const d = l[0].along; t = post({ pushes: 3 }); await wait(); out.pushes = Math.round((d - l[0].along) * 10) / 10; await clear()
    l = [foe('bat', 0, 900)]; t = post({ grounds: 3 }); await wait(); const low = l[0].pos.y; out.grounds = [l[0].is('flying'), low < 0.4]; await __geco.run(4); out.up = [l[0].is('flying'), l[0].pos.y > 1]; await clear()
    l = [foe('grunt', 0, 900), foe('grunt', 1, 900)]; t = post({ round: true, spills: ['ice', 3], can: (e) => !e.is('flying') }); await wait(); out.round = [lost(l), l.every((f) => f.afflicted('slow'))]; await clear()
    l = [foe('brute', 0, 9000)]; t = post({ rate: 4, grows: 3 }); await __geco.run(1); const a = lost(l)[0]; await __geco.run(4); const b = lost(l)[0]; await __geco.run(1); out.grows = (lost(l)[0] - b) / a > 1.7; await clear()
    l = [foe('grunt', 0, 900)]; l[0].data.$tar = g.time + 9; l[0].hurt(20, { kind: 'fire' }); out.tar = lost(l); return out
  })
  assert.deepEqual(r, { shots: 3, salvo: [60], total: [60, 0], splash: [1, 1, 0], rim: true, jumps: [20, 16, 12.8, 0], leaves: [true, 15], against: [20, 60], pushes: 3, grounds: [false, true], up: [true, true], round: [[20, 20], true], grows: true, tar: [30] }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('neighbours lend speed, reach, strength, fire and cheaper work, as long as they stand and nobody holds them', async () => {
  const s = await play(YARD(`{ archer: {}, banner: {}, fire: {}, mint: {}, own: { model: 'barrel', helps: { r: 4, damage: 2 } } }`), { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const B = g.b, P = g.boards[0].plots, out = {}, a = B.build(P[2], 'archer'), up = async (b, path) => { while (B.next(b) !== undefined && b.stage < 3) { B.upgrade(b, undefined, false, B.paths(b).length ? path : undefined); await __geco.run(1.1) } }, G = () => [a.gun.boost, a.gun.reach, a.gun.might, a.gun.lends ? 1 : 0].map((x) => +x.toFixed(2)); await __geco.run(1.2); out.alone = G()
    const w = B.build(P[1], 'banner'); await __geco.run(1.2); out.fast = G(); await up(w, 'lookout'); out.far = G(); const f = B.build(P[3], 'fire'); await __geco.run(1.2); await up(f, 'bearers'); out.fire = G(); const o = B.build(P[5], 'own'); await __geco.run(1.2); out.own = G(); o.hold('ice', { seconds: 60 }); await __geco.run(0.1); out.held = G(); o.free(); await __geco.run(0.1); out.free = G(); B.sell(w); await __geco.run(0.1); out.sold = G()
    const full = B.next(a), m = B.build(P[1], 'mint'); await __geco.run(1.2); await up(m, 'yard'); out.price = [full, B.next(a)]; const foe = g.s.spawn('brute', 0, 16); foe.haste = 0; foe.maxHp = foe.hp = 9000; await __geco.run(1.5); out.burns = foe.afflicted('burn'); return out
  })
  assert.deepEqual(r, { alone: [1, 1, 1, 0], fast: [1.2, 1, 1, 0], far: [1, 1.2, 1.2, 0], fire: [1, 1.2, 1.2, 1], own: [1, 1.2, 2, 1], held: [1, 1.2, 1.2, 1], free: [1, 1.2, 2, 1], sold: [1, 1, 2, 1], price: [60, 45], burns: true }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('foes with phases: they call others, run, hide in their shell, heal, come down, hold towers; mistakes are told at once', async () => {
  const s = await play(YARD('{ archer: {}, cannon: {} }', `foes: { grunt: {}, bat: { phases: [{ at: 0.5, fly: 0 }] }, shell: { like: 'brute', phases: [{ at: 0.8, calls: '3 grunt' }, { at: 0.6, speed: 2 }, { at: 0.4, armour: 0.9, seconds: 2 }, { at: 0.2, heals: 0.5, holds: [1, 'web'], run: (e) => { e.data.ran = true } }] }, warlord: {} }`), { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const S = g.s, B = g.b, out = {}, t = B.build(g.boards[0].plots[2], 'archer'); await __geco.run(1.2); t.pause('test', true); const f = S.spawn('shell', 0, 14), to = (k) => { f.hurt(f.hp - f.maxHp * k, { force: true, kind: 'magic' }) }, v = f._slow; await __geco.run(0.1); to(0.79); await __geco.run(1.5); out.calls = S.foes.map((x) => x.data.kind).sort(); to(0.59); await __geco.run(0.1); out.speed = f._slow / v
    to(0.39); await __geco.run(0.1); const hp = f.hp; f.hurt(20, { kind: 'shot' }); out.armour = Math.round(hp - f.hp); await __geco.run(2.2); const q = f.hp; f.hurt(20, { kind: 'shot' }); out.bare = Math.round(q - f.hp); to(0.19); out.healed = +(f.hp / f.maxHp).toFixed(1); await __geco.run(1.2); out.held = [t.held, f.data.ran]
    const n = g.b.built[0]; out.no = B.upgrade(n); for (let i = 0; i < 3; i++) await B.open(n); out.free = [n.held, n.gun.paused]; n.pause('test', false); out.shoots = !n.gun.paused
    const b = S.spawn('bat', 0, 10); b.hurt(b.hp * 0.6); await __geco.run(1); out.down = [b.is('flying'), b.pos.y < 0.3]; const k = S.spawn('warlord', 0, 8); out.king = S.kinds.warlord.phases.map((p) => p.at); const m = S.tally.grunt.met; k.hurt(k.hp * 0.45, { force: true, kind: 'magic' }); await __geco.run(2.5); out.guard = S.tally.grunt.met - m; return out
  })
  assert.deepEqual(r, { calls: ['grunt', 'grunt', 'grunt', 'shell'], speed: 2, armour: 2, bare: 20, healed: 0.7, held: ['web', true], no: false, free: ['', true], shoots: true, down: [false, true], king: [0.6, 0.3], guard: 4 }); assert.deepEqual(await s.errors(true), []); await s.close()
  for (const [phases, says] of [[`[{ at: 50 }]`, /phases\[0\]\.at is 50[^]*0\.5/], [`[{ at: 0.5, calls: '3 grnt' }]`, /no foe called "grnt"[^]*grunt/], [`[{ at: 0.5, calls: 'some' }]`, /cannot read "some"[^]*4 grunt/], [`[{ at: 0.5, holds: [2, 'icee' as any] }]`, /icee[^]*ice/]]) { const e = await play(`${BOARD} g.siege({ foes: { brute: { phases: ${phases} } }, waves: ['1 brute'] })`, { config: CONTROLS }); assert.match((await e.errors(true)).join('\n'), says, phases); await e.close() }
})
test('a tower that is held rests, shows what holds it, and is pressed free or freed by time', async () => {
  const s = await play(YARD('{ archer: {}, banner: {} }'), { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const B = g.b, P = g.boards[0].plots, t = B.build(P[2], 'archer'), out = {}, heard = []; g.on('held', (b, how) => heard.push(how)); g.on('freed', (b, by) => heard.push(by)); await __geco.run(1.2)
    for (const how of ['ice', 'web', 'vines', 'sleep', 'fire', 'none']) { t.hold(how, { seconds: 1 }); await __geco.run(0.5); const was = [t.held, t.gun.paused]; await __geco.run(0.8); out[how] = [...was, t.held, t.gun.paused] } out.heard = [...heard]; let left = []; t.hold('ice', { taps: 2, press: (n) => left.push(n), end: (by) => left.push(by) }); out.again = t.hold('web'); await B.open(t); await B.open(t); out.left = left
    t.hold('web', { taps: 0, seconds: 2 }); await B.open(t); await B.open(t); await B.open(t); out.stays = t.held; try { t.hold('icy') } catch (e) { out.no = e.message } B.sell(t); await __geco.run(0.2); return out
  })
  for (const how of ['ice', 'web', 'vines', 'sleep', 'fire', 'none']) assert.deepEqual(r[how], [how, true, '', false], how); assert.deepEqual(r.heard, ['ice', false, 'web', false, 'vines', false, 'sleep', false, 'fire', false, 'none', false]); assert.equal(r.again, false); assert.deepEqual(r.left, [1, 0, true]); assert.equal(r.stays, 'web'); assert.match(r.no, /icy[^]*ice/); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a gate and a keep of one\'s own stand at the ends of the road and look the right way; the keep shows how it goes with it', async () => {
  const s = await play(`${BOARD} const well = g.model((m) => { m.paint('stone'); m.cylinder(0.8, 0.6).at(0, 0.3) }); (g as any).s = g.siege({ level: 'normal', lives: 9, waves: ['9 grunt'], gate: 'barrel', keep: () => well })`, { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => { const S = g.s, R = S.roads[0], [a, z] = [S.gates[0], S.keep], out = { gate: [a.is('gate'), +a.pos.distanceTo(R.at(S.from[0]).pos).toFixed(1)], keep: [z.is('keep'), +z.pos.distanceTo(R.at(S.to[0]).pos).toFixed(1)] }, d = R.at(S.from[0]).dir; out.faces = +(Math.sin(a.yaw) * d.x + Math.cos(a.yaw) * d.z).toFixed(2); a.data.$run(); await __geco.run(0.2); out.called = S.n; out.fx = [S.harm.fx.length]; for (let i = 0; i < 4; i++) S.spawn('grunt', 0, S.to[0]); await __geco.run(0.3); out.fx.push(S.harm.fx.length); for (let i = 0; i < 3; i++) S.spawn('grunt', 0, S.to[0]); await __geco.run(0.3); out.fx.push(S.harm.fx.length); return out })
  assert.deepEqual(r, { gate: [true, 0], keep: [true, 0], faces: 1, called: 1, fx: [0, 1, 3] }); assert.deepEqual(await s.errors(true), []); await s.close(); const e = await play(`${BOARD} g.siege({ keep: (() => 5) as any })`, { config: CONTROLS }); assert.match((await e.errors()).join('\n'), /g\.siege keep is no model[^]*g\.model/); await e.close()
})
test('a wave that breaks through says why and what would help; the card counts who is left and warns of whom nobody can hit; summary() tells all of it', async () => {
  const s = await play(YARD(`{ archer: {}, cannon: {}, frost: {}, mage: {} }`, `lives: 60, calm: 30, waves: ['4 bat', '4 runner', '3 shell', '2 grunt']`), { config: CONTROLS }); await s.run(0.3)
  const r = await s.eval(async (g) => {
    const S = g.s, B = g.b, P = g.boards[0].plots, out = { why: [] }, end = S.to[0], card = () => document.querySelector('.geco-siege').innerText.replace(/\\s+/g, ' '); g.on('why', (w) => out.why.push([w.kind, w.count, w.reason, w.tower])); B.build(P[2], 'cannon'); await __geco.run(1.2); out.warns = document.querySelectorAll('.geco-siege .ui-nohit').length
    S.call(); await __geco.run(0.6); out.left = S.left; out.card = /4 left/.test(card()); for (let i = 0; i < 200 && S.left; i++) await __geco.run(0.25); await __geco.run(0.2); out.text = S.notes.list[0].why.text; out.toast = [...document.querySelectorAll('.ui-toast')].some((e) => /reaches fliers/.test(e.textContent)); S.call(); for (let i = 0; i < 300 && S.left; i++) await __geco.run(0.2); await __geco.run(0.2); S.call(); for (let i = 0; i < 300 && S.left; i++) await __geco.run(0.2); await __geco.run(0.2)
    const x = S.summary(); out.sum = [x.won, x.wave, x.waves, x.lives, x.most, x.leaked, x.list.map((n) => [n.n, n.leaked, n.lost])]; out.rows = x.rows.length > 3; out.stats = Object.keys(x.stats)[0]; out.towers = x.towers.map((t) => t.kind); S.call(); for (let i = 0; i < 200 && !g.over; i++) await __geco.run(0.25); const y = S.summary(); out.won = [y.won, g.won, y.wave]; return out
  })
  assert.deepEqual(r.why.map((w) => w.slice(0, 3)).slice(0, 2), [['bat', 4, 'fly'], ['runner', r.why[1][1], 'fast']]); assert.notEqual(r.why[0][3], 'cannon'); assert.equal(r.why[1][3], 'frost'); assert.equal(r.why[2]?.[0], 'shell'); assert.equal(r.why[2][2], 'armour'); assert.equal(r.why[2][3], 'mage'); assert.equal(r.warns, 1); assert.deepEqual([r.left, r.card, r.toast], [4, true, true]); assert.match(r.text, /4 × Bat got through: too little of yours reaches fliers\. \w+ would help\./)
  assert.equal(r.sum[0], false); assert.equal(r.sum[5], r.sum[6].reduce((n, w) => n + w[1], 0)); assert.equal(r.sum[4] - r.sum[3], r.sum[6].reduce((n, w) => n + w[2], 0)); assert.ok(r.rows); assert.equal(r.stats, 'Wave'); assert.deepEqual(r.towers, ['cannon']); assert.deepEqual(r.won, [true, true, 4]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a tower that chooses its foes by what stands in their data is asked in the same way before a wave: for its arrows on the road and for the warning', async () => {
  const s = await play(YARD(`{ archer: { turret: { range: 4.6, can: (e: any) => !e.data.hexed && e.data.kind !== 'bat' && !e.data.holy && !e.afflicted('freeze') && e.hp > 20 } } }`, `calm: 30, foes: { grunt: {}, bat: {}, shell: { data: { holy: true } }, swarm: {}, warlord: {} }, waves: ['4 grunt, 2 bat', '1 warlord']`), { config: CONTROLS }); await s.run(0.3)
  const r = await s.eval(async (g) => { const S = g.s, P = g.boards[0].plots, size = () => { const m = S.arrows, a = m.instanceMatrix.array, x = []; for (let i = 0; i < m.count; i++) if (Math.abs(a[i * 16 + 12]) < 3) x.push(Math.hypot(a[i * 16], a[i * 16 + 1], a[i * 16 + 2])); return +Math.max(...x).toFixed(1) }; g.b.build(P[2], 'archer'); await __geco.run(1.2); const out = { helpless: Object.keys(S.kinds).filter((k) => S.notes.helpless(k)), some: size() }; S.waves[0].foes = [['grunt', 4]]; await __geco.run(0.1); out.all = size(); return out })
  assert.deepEqual(r, { helpless: ['bat', 'shell', 'swarm'], some: 0.6, all: 1 }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whatever comes by itself can be switched off', async () => {
  const s = await play(`${BOARD} g.state.gold = 900; (g as any).b = g.builder({ kinds: { archer: {} }, paths: false }); (g as any).s = g.siege({ level: 'normal', lives: 40, calm: 4, waves: ['3 bat', '2 warlord'], foes: { bat: {}, warlord: { phases: [] } }, card: false, marks: false, why: false, lean: false, day: false, relief: 0, streaks: false, keep: false, gate: false })`, { config: CONTROLS }); await s.run(0.3)
  const r = await s.eval(async (g) => { const S = g.s, says = []; g.on('why', (w) => says.push(w.kind)); S.call(); await __geco.run(1.5); __geco.draw(); const out = { card: !!document.querySelector('.geco-siege'), marks: S.marks.meshes.map((m) => m.geometry.instanceCount), gates: g.all('gate').length, keep: !!S.keep, eye: !!S.eye, phases: S.kinds.warlord.phases.length }; for (let i = 0; i < 200 && S.left; i++) await __geco.run(0.25); await __geco.run(0.2); return { ...out, says, toast: [...document.querySelectorAll('.ui-toast')].map((e) => e.textContent).filter((x) => /got through/.test(x)).length } })
  assert.deepEqual(r, { card: false, marks: [0, 0, 0], gates: 0, keep: false, eye: false, phases: 0, says: ['bat'], toast: 0 }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('g.builder() and g.siege() alone are a whole game', async () => {
  const s = await play(`${BOARD} (g as any).b = g.builder(); (g as any).s = g.siege()`, { config: CONTROLS }); await s.run(0.3); const r = await s.eval(async (g) => { const P = g.boards[0].plots; g.b.build(P[2], 'archer'); await __geco.run(3); g.s.call(); await __geco.run(4); return [Object.keys(g.b.kinds), g.s.waves.length, g.s.foes.length > 1, g.state.gold < 150] })
  assert.deepEqual(r, [['archer', 'cannon', 'mage', 'frost', 'ballista', 'tesla'], 10, true, true]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('--fit finds the health of the waves: each level presses as much as its place in the menu asks', () => {
  // A made-up siege: how near a wave comes grows with its health, for the casual builder faster than for the careful one, and more in some waves than in others.
  const hard = [0.1, 0.3, 0.16, 0.22, 0.12, 0.2, 0.09, 0.15], round = (hp, skill) => { const hit = hard.map((_, i) => 0.2 + i % 3 * 0.1), far = hp.map((x, i) => Math.min(1, hit[i] + (1 - hit[i]) * x * hard[i] * skill)); return { hit, far, lost: hp.map((x, i) => x * hard[i] * skill > 1 ? 3 : 0), of: 15 } }
  const levels = [0, 0.5, 1].map((place) => { let hp = hard.map(() => 1), last; for (let n = 0; n < 7; n++) { last = press([['careful', round(hp, 1)], ['casual', round(hp, 1.35)]], hp.length, place); hp = next(hp, last.k) } assert.ok(last.off < 0.12, `still ${last.off.toFixed(2)} away`); return hp })
  assert.ok(levels[0].every((x, i) => x < levels[2][i]), 'later levels are harder'); const first = round(levels[0], 1.35), end = round(levels[2], 1); assert.ok(first.lost.reduce((a, b) => a + b) <= 3, 'the casual builder holds the first level'); assert.ok(end.far.at(-1) > 0.9, 'the last wave of all comes to the castle')
})
test('played unseen, with a picture every four seconds instead of thirty a second, a siege goes the very same way', async () => {
  const s = await play(`${BOARD} g.state.gold = 300; (g as any).b = g.builder({ kinds: { archer: {}, cannon: {}, frost: {} } }); (g as any).s = g.siege({ level: 'normal', waves: ['9 grunt, 6 runner', '4 brute, 6 bat'] })`, { config: CONTROLS })
  const [often, seldom] = await s.eval(async (g) => { const go = async (stride) => { __geco.stride = stride; await g.go('play', { seed: 3 }, 0); await __geco.run(0.1); const P = g.boards[0].plots; for (const [i, k] of [[1, 'archer'], [2, 'cannon'], [4, 'frost']]) g.b.build(P[i], k); await __geco.run(2); g.s.call(); await __geco.run(20, false); g.s.call(); await __geco.run(14, false); return [g.s.beaten, g.s.leaked, g.state.gold, g.state.lives, g.b.built.map((b) => b.gun.total), g.s.foes.map((f) => [f.data.kind, f.along, f.hp])] }; const a = await go(2), b = await go(240); __geco.stride = 2; return [a, b] })
  assert.ok(often[0] > 5 && often[5].length, `${often}`); assert.deepEqual(seldom, often); assert.deepEqual(await s.errors(true), []); await s.close()
})
