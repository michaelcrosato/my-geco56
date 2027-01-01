// The Playground as a place, and what one takes from it for a game of one's own. Its first guest found what must not come back: a house hides whoever goes in, the first steps run into something, one falls
// where no way leads out, stones flicker, two cannot play, a piece of it that stands elsewhere loses half of itself. Its moves, its signs and the lap: motion-yard.test.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'

const dir = new URL('../examples/playground/', import.meta.url), read = (f) => fs.readFileSync(new URL(f, dir), 'utf8'), files = Object.fromEntries(fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts') && f !== 'main.ts').map((f) => [f, read(f)]))
const main = `import { drive, keys } from './keys'\n${read('main.ts').replace('tools(g, place)', 'tools(g, place); g.state.T = { drive, keys }')}`
const open = async (o = {}) => { const s = await play(main, { files, ...o }); await s.eval((g) => { window.put = async (x, y, z, yaw, p = g.player) => { g.state.yard.begin({ id: '', pos: [x, y, z], yaw }, p); await window.__geco.run(0.5) }; window.does = async (text, ahead, each) => { let over = false; g.state.T.drive(g, g.state.T.keys(text, ahead)).then(() => { over = true }); for (let i = 0; i < 900 && !over; i++) { await window.__geco.tick(1); each?.() } } }); return s }
const fine = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }

test('no house hides whom one plays: neither in the lane, nor before the wall at its end, nor in the hall', async () => {
  const s = await open({ sees: true, page: { width: 480, height: 270 } }), r = await s.eval(async (g) => {
    const y = g.state.yard, h = g.player.entity, V = h.pos.constructor, out = [], pixels = async () => { window.__geco.draw(); return g.render.pixels() }
    // How much of her there is in the picture: what changes when she is taken out of it, as a share of what somebody so tall fills.
    const seen = async () => { const { data: a, w, h: H } = await pixels(); h._ob.visible = false; const { data: b } = await pixels(); h._ob.visible = true; const at = (up) => g.render.toScreen(new V(h.pos.x, h.pos.y + up, h.pos.z)).y / g.render.height * H, tall = Math.max(9, Math.abs(at(0) - at(1.7))); let n = 0; for (let i = 0; i < w * H * 4; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 40) n++; return n / (tall * tall * 0.17) }
    for (const id of ['door', 'locked', 'talk']) { let over = false, t = 0, after = 0; y.show(id).then(() => { over = true }); while (after < 3) { for (let i = 0; i < 24; i++) { await window.__geco.tick(1); if (i % 2) window.__geco.draw() } t += 0.4; if (over) after++; out.push([id, +t.toFixed(1), over, +(await seen()).toFixed(2)]) } } return out
  }), hid = r.filter((x) => x[3] < 0.2)
  assert.ok(r.length > 20 && hid.length <= 1 && !hid.some((x) => x[2]), JSON.stringify(hid)); assert.ok(r.reduce((a, x) => a + x[3], 0) / r.length > 0.6, JSON.stringify(r)); await fine(s)
})

test('forward is free from the first step on and leads towards the tower; from beside it one walks out, and a leap straight out from its second storey finds the bars', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    const h = g.player.entity, from = h.pos.clone(), left = () => Math.hypot(h.pos.x - 22, h.pos.z - 38), far = left(); let slow = 0; g.player.input.set({ move: [0, 1], yaw: g.player.camera.yaw }); for (let i = 0; i < 300; i++) { await window.__geco.tick(1); if (i > 40 && Math.hypot(h.vel.x, h.vel.z) < 5) slow++ } g.player.input.free(); const way = h.pos.distanceTo(from), nearer = far - left()
    await window.put(27, 9.4, 36.9, Math.PI); await window.does('until go, run 1.2, stop 0.2', Math.PI); const out = h.pos.toArray(), caught = []
    for (const x of [23.9, 24.3, 24.7]) { await window.put(x, 12.35, 35.5, Math.PI); let got = false; await window.does('run+jump 0.4, run 0.5', Math.PI, () => { got ||= h.motion.name === 'bars' }); caught.push(got); await window.__geco.run(1.5) } return { slow, way, nearer, out, caught }
  })
  assert.ok(r.slow < 12 && r.way > 24 && r.nearer > 20, JSON.stringify(r)); assert.ok(r.out[2] < 35.6 && r.out[1] > 4.8, `beside the tower: ${r.out}`); assert.deepEqual(r.caught, [true, true, true]); await fine(s)
})

test('nothing that is built lies in one plane with something else, or it would flicker', async () => {
  const s = await open({ tool: { quality: 'high' } }), r = await s.eval((g) => {
    // Every triangle by its plane, then pairs that share one, and how much of one lies on the other.
    const tris = [], cells = new Map(); g.scene.traverse((o) => { if (!o.isBatchedMesh || !/^(st|pl|sa|ro)\w+$/.test(o.name)) return; const { position: p, color: c } = o.geometry.attributes, idx = o.geometry.index; for (let i = 0; i + 2 < idx.count; i += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => idx.getX(i + k)), P = [a, b, d].map((k) => [p.getX(k), p.getY(k), p.getZ(k)]), u = P[1].map((v, k) => v - P[0][k]), w = P[2].map((v, k) => v - P[0][k]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N); if (l < 0.01) continue; const m = N.map((v) => v / l); if (m[1] > -0.5) tris.push({ P, m, of: o.name, hue: [c.getX(a), c.getY(a), c.getZ(a)] })
    } })
    tris.forEach((q, n) => { const lo = [0, 1, 2].map((k) => Math.floor(Math.min(...q.P.map((p) => p[k])) / 2)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(...q.P.map((p) => p[k])) / 2)), way = q.m.map((v) => Math.round(v * 8)).join(); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = `${x},${y},${z},${way}`, l = cells.get(k); if (l) l.push(n); else cells.set(k, [n]) } })
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], common = (A, B) => { const s0 = Math.sign((B[1][0] - B[0][0]) * (B[2][1] - B[0][1]) - (B[2][0] - B[0][0]) * (B[1][1] - B[0][1])); let l = A; for (let e = 0; e < 3 && l.length; e++) { const [a, b] = [B[e], B[(e + 1) % 3]], side = (p) => s0 * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); l = l.flatMap((p, i) => { const q = l[(i + 1) % l.length], u = side(p), v = side(q), mid = u >= 0 !== v >= 0 ? [[0, 1].map((k) => p[k] + (q[k] - p[k]) * u / (u - v))] : []; return u >= 0 ? [p, ...mid] : mid }) } return Math.abs(l.reduce((sum, p, i) => { const q = l[(i + 1) % l.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0)) / 2 }
    const known = new Set(), bad = new Map(); for (const l of cells.values()) l.forEach((n, i) => { for (const k of l.slice(i + 1)) {
      const a = tris[n], b = tris[k], key = n * 1e6 + k; if (known.has(key) || dot(a.m, b.m) < 0.999999 || Math.abs(dot(b.P[0], a.m) - dot(a.P[0], a.m)) > 1.5e-4 || a.of === b.of && a.hue.every((v, j) => Math.abs(v - b.hue[j]) < 0.02)) continue; known.add(key)
      const t = Math.abs(a.m[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = [a.m[1] * t[2] - a.m[2] * t[1], a.m[2] * t[0] - a.m[0] * t[2], a.m[0] * t[1] - a.m[1] * t[0]].map((v, _, w) => v / Math.hypot(...w)), y = [a.m[1] * x[2] - a.m[2] * x[1], a.m[2] * x[0] - a.m[0] * x[2], a.m[0] * x[1] - a.m[1] * x[0]], on = (q) => q.P.map((p) => [dot(p, x), dot(p, y)]), area = common(on(a), on(b)); if (area > 0.004) { const at = `${a.of} and ${b.of} near ${a.P[0].map((v) => Math.round(v))}`; bad.set(at, (bad.get(at) ?? 0) + area) }
    } }); return { n: tris.length, bad: [...bad].filter((x) => x[1] > 0.06).map(([k, v]) => `${v.toFixed(2)} m²: ${k}`) }
  }); assert.ok(r.n > 20000, `${r.n}`); assert.deepEqual(r.bad, []); await fine(s)
})

test('the great bell strikes the evening and the lamps go on one after another; at the sundial anybody turns the hours; in the town people are at work for whoever comes', async () => {
  const s = await open({ tool: { quality: 'high' } }), r = await s.eval(async (g) => {
    const lit = () => g.render.lamps.filter((l) => l.enabled && l.power > 0.05).length, hour = () => +g.sky.now.hour.toFixed(1), folk = () => [...g.entities].filter((e) => e.actor && e !== g.player.entity && Math.hypot(e.pos.x + 22, e.pos.z - 80) < 14).length, out = { day: [hour(), lit(), folk()] }, lamps = []
    g.emit('great', undefined, g.player.entity); for (let i = 0; i < 17; i++) { await window.__geco.run(1); lamps.push(lit()) } out.evening = [hour(), lamps]; g.emit('great'); await window.__geco.run(3); lamps.push(lit()); out.again = hour(); await window.__geco.run(2); g.emit('great'); await window.__geco.run(20); out.morning = [hour(), lit()]
    await window.put(1, 0.05, -1, 5.5); g.player.input.set({ press: ['interact'] }); await window.__geco.run(9); out.turned = hour(); await window.put(-22, g.groundAt(-22, 73), 73, 0); await window.__geco.run(4); out.town = folk(); return out
  })
  assert.deepEqual([r.day, r.evening[0], r.again, r.morning, r.turned], [[15, r.day[1], 0], 19.3, 19.3, [7.6, r.day[1]], 15], JSON.stringify(r)); const [, l] = r.evening; assert.ok(r.day[1] <= 2 && l.at(-1) > 12 && new Set(l).size > 5, `lamps: ${r.day[1]} by day, then ${l}`); assert.equal(r.town, 6, 'four people and two hens'); await fine(s)
})

test('whom the title seats are all there when it begins, though somebody of the computer runs behind it in a place of his own', async () => {
  for (const [device, two] of [['phone', true], ['phone', false], ['desktop', true]]) {
    const s = await open({ blind: true, device, tool: { scene: 'title' } }), p = s.page, tap = (text) => s.eval((g, text) => { const l = [...g.root.querySelectorAll('button, .ui-seat, [data-id], [role=button]')].filter((x) => x.textContent.includes(text) && x.getBoundingClientRect().width), e = l.at(-1); if (!e) throw new Error(`nothing says "${text}"`); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, text).then(async ([x, y]) => { await (device === 'phone' ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)); await s.run(0.8) })
    await s.run(1); assert.equal(await s.eval((g) => g.players.filter((q) => q.bot).length), 1, 'one of the computer runs there'); await tap(device === 'phone' && two ? 'Who is playing?' : 'Play'); if (two) { if (device === 'phone') await tap('Player 2'); else { await p.keyboard.press('KeyJ', { delay: 60 }); await s.run(0.8) } await tap('Start') } else await s.run(0.5); if (await s.eval((g) => g.demo || g.sceneName !== 'play')) await s.run(1)
    assert.deepEqual(await s.eval((g) => [!!g.demo, g.players.length, g.players.filter((q) => q.bot).length, g.players.every((q) => q.entity?.alive), g.render.rigs.length]), [false, two ? 2 : 1, 0, true, two ? 2 : 1], `${device}, ${two ? 'two' : 'one'}`); await fine(s)
  }
})
test('two play at one machine: each has a place on the pier, a view with a roof of its own, signs of their own, and is shown things without a third picture', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    await g._enter('play', g.ui.shell.chosen('play', { players: 2 })); await window.__geco.run(0.5); const [a, b] = g.players, out = { pier: a.entity.pos.distanceTo(b.entity.pos), views: g.render.rigs.length }, roof = g.scene.children.find((o) => o.name === 'roof_dark').userData.looks, open = [9, 9]
    // One in the hall, one before it.
    await window.put(33, 0.05, -26, Math.PI, a); await window.put(33, 0.05, -13.5, Math.PI, b); g.on('view', (rig) => { open[g.render.rigs.indexOf(rig)] = Math.min(...roof.map((x) => x?.paint.there ?? 1)) }); for (let i = 0; i < 60; i++) { await window.__geco.tick(1); window.__geco.draw() } out.roofs = [...open]
    const spot = (id) => { const { at, post, face = 0 } = g.state.yard.stations.find((x) => x.id === id); return [at[0] + post[0] - Math.sin(face) * 1.3, 0.05, at[1] + post[1] - Math.cos(face) * 1.3, face] }; await window.put(...spot('hoop'), a); await window.put(...spot('long'), b); await window.__geco.run(1); out.cards = g.players.map((p) => p.hud.el.textContent)
    b.input.set({ press: ['show'] }); await window.__geco.run(1.5); out.shown = [!!g.state.double, g.render.rigs.length, a.camera.target === a.entity]; return out
  })
  assert.ok(r.pier > 0.7 && r.pier < 1.6 && r.views === 2, JSON.stringify(r)); assert.ok(r.roofs[0] < 0.05 && r.roofs[1] > 0.95, `roofs: ${r.roofs}`); assert.ok(/Through the paper/.test(r.cards[0]) && !/Through the paper/.test(r.cards[1]) && r.cards[1].length > 20, JSON.stringify(r.cards)); assert.deepEqual(r.shown, [true, 2, true]); await fine(s)
})

const SITE = (body) => `import { game } from 'geco'; import { site } from './builder'; import { tower } from './castle'; import { house } from './houses'\ngame({ title: 'Mine', play(g) { void house; ${body} } })`
test('a piece of it stands turned as it stands here, with all that hangs on it, on whatever height the ground has there; and who forgets to finish it is told', async () => {
  const s = await play(SITE(`g.world({ biome: 'meadow', trees: 0, flat: [{ at: [-34, 0], r: 26 }, { at: [34, 0], r: 26 }] }); const two: any[] = g.state.two = []; for (const [x, turn] of [[-34, 0], [34, 1.1]]) {
    const was = new Set(g.entities), y = site(g, { at: [x, 0], turn }), h = y.turned([12, 0, 12], 0.4); tower(y, { line: [[-12, 11, -14], [-16, 4, -18]] }); house(h, { size: [6, 5], walls: ['wdw', '//', 'x.x', '//'], rise: 2 }); h.door({ at: [0, 0, 2.5] }); y.done(); two.push({ y, turn, all: [...g.entities].filter((e) => !was.has(e)) }) }`), { files })
  const [a, b] = await s.eval(async (g) => { await window.__geco.tick(3); const { terrain: t } = g.land; return g.state.two.map(({ y, turn, all }) => ({
    things: all.filter((e) => e.object.children.length || e.body).map((e) => [e.name, ...y.from(e.pos).map((v) => +v.toFixed(2))]).filter((x) => !['stone', 'wood', 'dirt'].includes(x[0])),
    // What is solid there, from all sides and at the height of each storey; and whether grass grows in the house.
    walls: [1, 6, 11, 16, 21].flatMap((up) => Array.from({ length: 12 }, (_, i) => { const w = i / 6 * Math.PI, [x, h, z] = y.to(Math.sin(w) * 15, up, Math.cos(w) * 15); return +(g.physics.ray([x, h, z], [-Math.sin(w + turn), 0, -Math.cos(w + turn)], { max: 15 })?.dist ?? 99).toFixed(1) })), grass: (() => { const [x, , z] = y.to(12, 0, 12); let n = 0; t.each(x - 1.5, z - 1.5, x + 1.5, z + 1.5, (k) => { n += t.mask[k * 4 + 3] }); return n })(), up: y.up
  })) })
  for (const name of ['ivy', 'bars', 'pole', 'bar', 'rail', 'great bell', 'door']) assert.ok(a.things.some((x) => x[0] === name), `no ${name} in ${JSON.stringify(a.things)}`); assert.deepEqual(b.things, a.things); assert.deepEqual(b.walls, a.walls); assert.deepEqual([a.grass, b.grass], [0, 0]); assert.ok(a.up !== 0 && a.up !== b.up, `floors at ${a.up} and ${b.up}`); await fine(s)
  const told = async (body) => { const s = await play(SITE(`g.plane({ size: 200 }); ${body}`), { files }); await s.run(0.2); const l = (await s.errors()).join('\n'); await s.close(); return l }
  assert.match(await told('tower(site(g))'), /stones of a site were built and never drawn[^]*done\(\)/); assert.match(await told(`const y = site(g); tower(y); y.done(); y.block('oak', [9, 1, 0], [1, 1, 1])`), /built on a site that is done/)
  const less = await play(main.replace('yard(g, STATIONS)', "yard(g, STATIONS.filter((s) => s.id !== 'rail'))"), { files }); assert.match(await less.eval((g) => { try { g.state.yard.way('chain'); return '' } catch (e) { return e.message } }), /way "chain" leads over stations that are not there: rail/); await less.close()
})
