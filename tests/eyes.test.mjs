// First person: hands that close round what they hold, torch, dread, papers, hiding, dying.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const ROOM = `g.plane({ size: [40, 0, 40] }); const hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); g.state.hero = hero; `
const config = `look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'interact', 'sprint', 'journal']`
const KINDS = ['pistol', 'revolver', 'smg', 'rifle', 'shotgun', 'sniper', 'launcher', 'plasma', 'crossbow', 'melee']

test('hands close round every kind of gun', async () => {
  const s = await play(`${ROOM} hero.arm('pistol')`, { config })
  for (const k of KINDS) {
    await s.eval((g, k) => { g.state.hero.arm(k) }, k); await s.run(0.2)
    const r = await s.eval((g) => { const f = g.state.hero._fp; return { on: f.on, fine: f.right.want.flat().every(Number.isFinite), bent: f.right.want[2][0] + f.right.want[2][1], left: f.left.root.visible } })
    assert.ok(r.on && r.fine, k); assert.ok(r.bent > 0.6, `${k}: the fingers stay open (${r.bent})`); assert.equal(r.left, k !== 'melee', `${k}: left hand`)
  }
})
const look = (g) => { const p = g.render.pipeline.post; return { post: [p.vignette, p.saturation, p.rush, p.fringe, p.exposure], edges: [...document.querySelectorAll('.geco-dread i')].map((x) => +x.style.opacity) } }
const same = (a, b, what) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 0.01, `${what}: ${x} and not ${b[i]}`))
test('pain and dread show, and leave nothing behind after healing, dying and starting again', async () => {
  const s = await play(ROOM, { config }); await s.run(0.3); const was = await s.eval(look)
  await s.eval((g) => { g.dread(1); g.dread(0.8, 'poison'); g.state.hero.hp = 10 }); await s.run(2); const mid = await s.eval(look)
  assert.ok(mid.post[0] > was.post[0] && mid.post[1] < was.post[1]); assert.ok(mid.edges[0] > 0.3 && mid.edges[1] > 0.5 && mid.edges[2] > 0.3, mid.edges.join())
  await s.eval((g) => { g.dread(0); g.dread(0, 'poison'); g.state.hero.hp = 100 }); await s.run(6); const after = await s.eval(look); same(after.post, was.post, 'healed'); assert.ok(after.edges.every((x) => x === 0), after.edges.join())
  await s.eval((g) => { g.dread(1) }); await s.run(1); await s.eval((g) => { g.go(g.sceneName) }); await s.run(0.5); const again = await s.eval(look); same(again.post, was.post, 'started again'); assert.ok(again.edges.every((x) => x === 0))
})
test('a battery runs down, a locker hides, a killer is named', async () => {
  const s = await play(`${ROOM} g.state.torch = hero.torch({ battery: 1 }); g.state.hide = g.hide({ at: [0, 1.4], rot: Math.PI }); g.state.it = g.character('zombie_m', { pos: [0, 9], hp: 50, name: 'Bed Four', brain: { kind: 'melee' } }); hero.on('death', () => g.lose({ tip: 'Hide.' }))`, { config })
  await s.run(1.3); assert.deepEqual(await s.eval((g) => [g.state.torch.on, g.state.torch.charge]), [false, 0])
  await s.page.keyboard.down('KeyE'); await s.run(0.2); await s.page.keyboard.up('KeyE'); await s.run(0.6)
  assert.ok(await s.eval((g) => g.state.hero.hiding === g.state.hide.entity), 'got in'); assert.equal(await s.eval((g) => g.state.it.senses?.canSee(g.state.hero) ?? false), false)
  await s.page.keyboard.down('KeyE'); await s.run(0.2); await s.page.keyboard.up('KeyE'); await s.run(0.3); assert.ok(await s.eval((g) => !g.state.hero.hiding && g.state.hero.steers), 'got out')
  await s.eval((g) => { const h = g.state.hero; h.safe = 0; h.hurt(500, { from: g.state.it }) }); await s.run(2); const eye = await s.eval((g) => [g.camera.three.position.y, g.state.hero.alive, g.camera.mode]); assert.ok(eye[0] < 0.6, `lies on the floor: ${eye}`); await s.run(1.5)
  const end = await s.eval(() => document.querySelector('.ui-end')?.textContent ?? ''); assert.match(end, /Killed by Bed Four/); assert.match(end, /Hide\./)
})
test('a paper is read, put away and kept in the journal', async () => {
  const s = await play(ROOM, { config, page: { width: 1000, height: 640 } }); await s.run(0.2)
  await s.eval((g) => { g.state.done = false; g.read({ title: 'Ward 6', look: 'report', date: '14 March 1987, 02:40', stamp: 'CONFIDENTIAL', stained: true, by: 'Dr. E. Harrow', text: 'The patient in bed four stopped breathing at 01:10. At 01:25 he asked for *water*.\n\nHe hears everything. The lockers hold, if you keep still.' }).then(() => { g.state.done = true }) })
  await s.page.waitForSelector('.ui-paper .ui-txt'); const px = await s.eval(() => parseFloat(getComputedStyle(document.querySelector('.ui-paper .ui-txt')).fontSize)); assert.ok(px >= 18, `${px}px`)
  if (process.env.SHOT) { await s.page.waitForTimeout(700); await s.page.screenshot({ path: process.env.SHOT }) }
  assert.equal(await s.eval((g) => g.state.done), false); await s.page.keyboard.press('Escape'); await s.run(0.5); assert.equal(await s.eval((g) => g.state.done), true)
  await s.eval((g) => { g.journal() }); await s.page.waitForSelector('.ui-journal .ui-list > *'); assert.match(await s.eval(() => document.querySelector('.ui-journal .ui-list').textContent), /Ward 6/)
})

/** Share of the picture that hands and what they hold cover, and whether an arm ends in it. */
const covered = (g) => {
  const f = g.state.hero._fp, cam = g.camera.three, W = 160, H = Math.round(W / cam.aspect), px = new Uint8Array(W * H), V = cam.position.clone(); cam.updateMatrixWorld(); f.root.updateMatrixWorld(true); const el = cam.projectionMatrix.clone().multiply(cam.matrixWorld.clone().invert()).elements, parts = []
  f.root.traverse((n) => { let v = true; for (let q = n; q && q !== f.root; q = q.parent) if (!q.visible) v = false; if (n.isMesh && v && !/_lod\d/.test(n.name)) parts.push(n) })
  for (const m of parts) {
    const P = m.geometry.attributes.position, ix = m.geometry.index, S = []; for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, V); V.applyMatrix4(m.matrixWorld); const w = el[3] * V.x + el[7] * V.y + el[11] * V.z + el[15]; S.push(w > 0.02 ? [((el[0] * V.x + el[4] * V.y + el[8] * V.z + el[12]) / w * 0.5 + 0.5) * W, (0.5 - (el[1] * V.x + el[5] * V.y + el[9] * V.z + el[13]) / w * 0.5) * H] : null) }
    for (let i = 0, N = ix ? ix.count : P.count; i < N; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => S[ix ? ix.getX(i + k) : i + k]); if (!a || !b || !c) continue; const lo = (k, most) => Math.max(0, Math.min(most, Math.floor(Math.min(a[k], b[k], c[k])))), hi = (k, most) => Math.max(0, Math.min(most, Math.ceil(Math.max(a[k], b[k], c[k])))); for (let y = lo(1, H); y < hi(1, H); y++) for (let x = lo(0, W); x < hi(0, W); x++) { const d = (p, q) => (q[0] - p[0]) * (y + 0.5 - p[1]) - (q[1] - p[1]) * (x + 0.5 - p[0]), u = d(a, b), v = d(b, c), w = d(c, a); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) px[y * W + x] = 1 } }
  }
  const ends = [f.right, f.left].filter((a) => a?.root.visible).filter((a) => { V.set(0, 0, -a.long.arm * 0.88).applyMatrix4(a.bones.arm.matrixWorld).project(cam); return Math.abs(V.x) < 1 && Math.abs(V.y) < 1 && V.z < 1 }).length
  return { share: px.reduce((a, b) => a + b, 0) / W / H, ends }
}
test('hands leave the picture to the place, on every screen, and never end in it', async () => {
  for (const [width, height, most] of [[1280, 720, 0.08], [844, 390, 0.08], [390, 844, 0.15]]) {
    const s = await play(`${ROOM} hero.torch(); hero.arm('pistol')`, { config, page: { width, height } }), see = async (what) => { await s.run(1.2); const r = await s.eval(covered); assert.ok(r.share > 0.005 && r.share < most, `${what} at ${width} x ${height}: ${(r.share * 100).toFixed(1)}% of the picture`); assert.equal(r.ends, 0, `${what} at ${width} x ${height}: a sleeve ends in the picture`) }
    await see('torch and pistol'); await s.eval((g) => { g.state.hero.arm('melee') }); await see('torch and axe'); await s.eval((g) => { const h = g.state.hero; g.torches.get(h).remove(); g.torches.delete(h); h.arm('shotgun') }); await see('shotgun'); await s.eval((g) => { g.state.hero.arm('rifle') }); await see('rifle'); await s.eval((g) => { g.state.hero.arm('pistol') }); await see('pistol'); await s.close()
  }
})
test('a blow is heard and pointed at before it lands, and the hit shows on its side', async () => {
  const s = await play(`${ROOM} hero.hp = hero.maxHp = 1000; g.state.log = []; g.state.it = g.character('zombie_m', { pos: [0, -1.6], hp: 50, team: 'foe', name: 'Bed Four', brain: { kind: 'melee', damage: 20, fov: 6.3, relentless: true } }); g.on('windup', (e, i) => g.state.log.push(['before', g.time, i.seconds])); hero.on('hurt', () => g.state.log.push(['hurt', g.time]))`, { config })
  const until = async (what) => { for (let i = 0; i < 200; i++) { if (await s.eval((g, w) => g.state.log.some((x) => x[0] === w), what)) return; await s.run(0.05) } assert.fail(`no ${what}`) }, seen = () => s.eval(() => [...document.querySelectorAll('.geco-blows b')].filter((p) => +p.style.opacity > 0.02).map((p) => { const r = p.getBoundingClientRect(); return [p.style.color, r.y + r.height / 2 > innerHeight * 0.7] }))
  await until('before'); await s.run(0.25); let arcs = await seen(); assert.ok(arcs.length && arcs.every((a) => a[1]), `an arc below, for what is behind: ${JSON.stringify(arcs)}`); assert.ok(await s.eval((g) => g.audio.log.some((x) => x.name === 'moan' && x.volume > 0.5)), 'heard behind')
  await until('hurt'); await s.run(0.05); const red = await seen(); assert.ok(red.some((a) => a[1] && a[0] !== arcs[0][0]), 'a red arc'); const log = await s.eval((g) => g.state.log); assert.ok(log[0][2] >= 0.5, `warned ${log[0][2]} s`)
  const hits = async (sec) => { const n = () => s.eval((g) => g.state.log.filter((x) => x[0] === 'hurt').length), a = await n(); await s.run(sec); return await n() - a }; assert.equal(await hits(0.75), 0, 'a moment of mercy')
  await s.eval((g) => { g.state.it.remove(); g.state.hero.safe = 0; g.state.hero.hurt(20) }); await s.run(0.05); assert.ok(await s.eval(() => +document.querySelector('.geco-blows i').style.opacity > 0.2), 'a rule of the game: all round'); await s.run(3); assert.equal((await seen()).length, 0)
})
test('a shut door holds a hunter up, not a player', async () => {
  const s = await play(`${ROOM} hero.safe = 1e9; g.box({ pos: [-5.6, 1.5, 4], size: [10, 3, 0.3] }); g.box({ pos: [5.6, 1.5, 4], size: [10, 3, 0.3] }); const d = g.state.door = g.door({ at: [0, 4], look: 'steel' }); g.state.beats = 0; d.on('beat', () => g.state.beats++); d.on('open', () => { g.state.opened = g.time }); const z = g.state.z = g.character('real_husk', { pos: [0, 7], hp: 50, team: 'foe', brain: { kind: 'melee' } }); z.brain.senses.tell(hero)`, { config })
  await s.run(0.4); const from = await s.eval((g) => { g.state.z.brain.senses.tell(g.state.hero); return g.time }); for (let i = 0; i < 60 && !await s.eval((g) => g.state.opened); i++) { await s.eval((g) => { g.state.z.brain.senses.tell(g.state.hero) }); await s.run(0.1) }
  const r = await s.eval((g) => [g.state.opened, g.state.beats]); assert.ok(r[0] - from > 1 && r[0] - from < 4, `opened after ${r[0] - from} s`); assert.ok(r[1] >= 2, 'it beats against it')
  await s.eval((g) => { g.state.z.remove(); g.state.opened = 0; g.state.door.close() }); await s.run(3); await s.eval((g) => { g.state.opened = 0; g.state.hero.pos.set(0, 0, 3) }); await s.run(0.3); assert.ok(await s.eval((g) => g.state.opened), 'a player walks through')
})
test('the difficulty changes blows and ears', async () => {
  const of = async (d) => { const s = await play(`${ROOM} g.save.$options = { difficulty: '${d}' }; const z = g.character('zombie_m', { pos: [0, 30], team: 'foe', brain: { kind: 'melee', damage: 20, relentless: true } }); g.state.r = [z.brain.o.damage, z.brain.o.hearing]`, { config: `${config}, menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } }` }); const r = await s.eval((g) => g.state.r); await s.close(); return r }
  const [e, n, h] = [await of('Easy'), await of('Normal'), await of('Hard')]; assert.equal(n[0], 20); assert.ok(e[0] < 15 && h[0] > 23, `${e} ${n} ${h}`); assert.ok(e[1] < n[1] && n[1] < h[1])
})
test('signs make themselves small in the middle and near, keep off the hands, and only one is large', async () => {
  const s = await play(`${ROOM} hero.arm('pistol'); g.hud.marker([0, 14], { label: 'Exit', distance: true }); g.hud.marker([6, 9], { icon: 'key' }); g.hud.marker([0.3, -1, 5], { icon: 'star', height: 0 })`, { config, page: { width: 1000, height: 600 } }); await s.run(1)
  const marks = () => s.eval(() => [...document.querySelectorAll('.ui-mark')].filter((m) => m.style.visibility !== 'hidden').map((m) => { const r = m.querySelector('.ui-dot').getBoundingClientRect(); return { w: r.width, y: r.bottom, o: +(m.style.opacity || 1) } })), a = await marks()
  assert.equal(a.length, 3); assert.ok(a[0].o < 0.6, `in the middle ${a[0].o}`); assert.ok(a.every((m) => m.y < 400), 'above the hands'); assert.equal(a.filter((m) => m.w > 22).length, 1, JSON.stringify(a)); await s.eval((g) => { g.state.hero.pos.set(0, 0, 12.6) }); await s.run(0.5); assert.ok((await marks())[0].o < 0.1, 'there already')
})
test('papers are written in packed fonts on one sheet of their own', async () => {
  const s = await play(ROOM + ` if (g.time < 0) void g.read({ text: '' })`, { config, page: { width: 900, height: 600 } }); await s.run(0.2)
  for (const [look, font] of Object.entries({ letter: 'Caveat', note: 'Caveat', photo: 'Caveat', report: 'Special Elite', newspaper: 'Playfair Display', screen: 'VT323' })) {
    await s.eval((g, look) => { void g.read({ look, title: 'Über Zoë', text: 'Ça va, señor? Größe: 3,5 m.', image: look === 'photo' ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : undefined }) }, look); await s.page.waitForSelector('.ui-paper .ui-txt')
    const r = await s.eval((_g, font) => { const t = document.querySelector('.ui-paper .ui-txt'), c = document.querySelector('.ui-paper canvas'), l = document.querySelector('.ui-leaf'); return [getComputedStyle(t).fontFamily.replace(/"/g, '').startsWith(font), [...document.fonts].some((f) => f.family.replace(/"/g, '') === font && f.status === 'loaded'), !c || Math.abs(c.width / c.height - l.offsetWidth / l.offsetHeight) < 0.02, parseFloat(getComputedStyle(t).fontSize) >= 17] }, font); assert.deepEqual(r, [true, true, true, true], look); await s.page.keyboard.press('Escape'); await s.run(0.4)
  }
})
test('taking the mouse does not throw the view at the ceiling', async () => {
  const s = await play(ROOM, { config }); await s.run(0.2); const move = (y) => s.eval((_g, y) => { dispatchEvent(new MouseEvent('mousemove', { movementX: 0, movementY: y, bubbles: true })) }, y)
  await s.eval((g) => { const k = g.inputs.devices.keys; k.started = true; Object.defineProperty(k, 'locked', { value: true, writable: true }); k.heldAt = performance.now() + 5000 /* just now, however long the way to the next line takes here */ }); await move(-230); await s.run(0.05); assert.equal(await s.eval((g) => g.player.camera.pitch), 0)
  await s.eval((g) => { g.inputs.devices.keys.heldAt = -1e4 }); await move(-30); await s.run(0.05); assert.ok(await s.eval((g) => g.player.camera.pitch) < 0, 'afterwards it looks')
})
