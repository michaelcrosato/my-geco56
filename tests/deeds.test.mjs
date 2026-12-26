// Deeds of a first-person game: hiding, what shots and blows do, endings, prompts, papers, the map, captions.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const HERO = `g.plane({ size: [40, 0, 40] }); const hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); g.state.hero = hero; `
const ROOM = `for (const [x, z, w, d] of [[0, 7, 14, 0.3], [0, -7, 14, 0.3], [7, 0, 0.3, 14], [-7, 0, 0.3, 14]]) g.box({ pos: [x, z], size: [w, 3, d], mat: '#d8d2c0', body: 'static' }); g.light({ pos: [0, 2.6, 0], power: 3, range: 14 }); ${HERO}`
const config = `look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'interact', 'sprint', 'journal', 'map']`
/** What the picture consists of: parts of very dark, of light and of strongly red dots, 0..1. */
const looks = (s) => s.eval(async (g) => { const { w, h, data: b } = await g.render.pixels(); let dark = 0, light = 0, red = 0; for (let i = 0; i < b.length; i += 4) { const m = Math.max(b[i], b[i + 1], b[i + 2]); if (m < 34) dark++; else if (m > 60) light++; if (b[i] > 60 && b[i + 1] < b[i] * 0.4) red++ } const n = w * h; return { dark: dark / n, light: light / n, red: red / n } })

test('from inside a hiding place one sees the room through its slats, whatever its colour, turn or model', async () => {
  const s = await play(`${ROOM}
    g.state.make = (o) => { const h = g.hide(o); return h }; g.state.box = () => g.model((m) => { m.paint('#c01010'); m.box(1.4, 2.3, 0.9).at(0, 1.15, 0) }).put({ pos: [4, 0], body: 'static', shape: 'box' }); g.state.low = () => g.model((m) => { m.paint('#c01010'); m.box(2.4, 0.5, 1.2).at(0, 0.25, 0) }).put({ pos: [4, 0], rot: 0.7, body: 'static', shape: 'box' })`, { config, sees: true, page: { width: 480, height: 270 } })
  const see = async (what, make) => {
    const how = await s.eval(new Function('g', `const S = g.state, h = S.h = (${make})(g, S), e = h.entity, u = g._usable.find((x) => x.e === e); S.hero.pos.set(e.pos.x - 1.6, 0, e.pos.z); S.hero._snap(); u.o.run(S.hero, e); return e.data.$inside`)); await s.run(1.6)
    const p = await looks(s); if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/hide-${what}.png`); assert.ok(p.light > 0.1 && p.light < 0.8, `${what} (${how}): room to be seen ${JSON.stringify(p)}`); assert.ok(p.dark > 0.13, `${what} (${how}): dark round it ${JSON.stringify(p)}`); assert.ok(p.red < 0.02, `${what} (${how}): its own colour is in the way ${JSON.stringify(p)}`)
    await s.eval((g) => { g.state.h.leave() }); await s.run(1); assert.ok(await s.eval((g) => !g.state.hero.hiding && g.state.hero.visible && g.state.hero.steers), `${what}: out again`); await s.eval((g) => { g.state.h.entity.remove() }); await s.run(0.05)
  }
  for (let i = 0; i < 8; i++) await see(`turn${i}`, `(g) => g.hide({ at: [5.9, 0], rot: ${i} * Math.PI / 4, color: '#c01010' })`)
  for (const look of ['closet', 'bed', 'crate']) await see(look, `(g) => g.hide({ at: [4, 0], look: '${look}', color: '#c01010' })`)
  await see('own-tall', '(g, S) => g.hide({ model: S.box() })'); await see('own-low', '(g, S) => g.hide({ model: S.low() })'); assert.deepEqual(await s.errors(), []); await s.close()
})
const WALLS = `${ROOM} g.sky.set({ time: 'night' }); `
test('a shot lights the whole room for a moment, leaves a hole, smoke and an open slide; the last one is told', async () => {
  const s = await play(`g.level('########\\n#......#\\n#......#\\n#......#\\n#......#\\n########', { style: 'asylum', light: 0.15 }); const l = g._levels()[0]; const hero = g.state.hero = g.character('soldier_m', { pos: l.at(2, 2), control: true, camera: 'first', hp: 100 }); hero.arm({ kind: 'pistol', mag: 2, ammo: 0 }); hero.on('last_shot', () => { g.state.last = true })`, { config: `${config}, sounds: {}`, sees: true, page: { width: 640, height: 360 } }); await s.run(1); assert.deepEqual(await s.errors(), [])
  const shot = async (n) => { if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/shot-${n}.png`) }
  const a = await looks(s); await shot('0'); await s.eval((g) => { const h = g.state.hero; h.gun.cool = 0; h.gun.fire(h.aim, h.eyes) }); await s.run(1 / 60); const b = await looks(s); await shot('1'); await s.run(0.3); await shot('2'); await s.run(1.2); const c = await looks(s); await shot('3')
  assert.ok(b.light > a.light + 0.15 || b.dark < a.dark - 0.15, `flash ${JSON.stringify([a, b])}`); assert.ok(Math.abs(c.dark - a.dark) < 0.15, 'dark again'); assert.ok(!await s.eval((g) => g.state.last))
  await s.eval((g) => { const h = g.state.hero; h.gun.cool = 0; h.gun.fire(h.aim, h.eyes) }); await s.run(0.1); assert.ok(await s.eval((g) => g.state.last), 'the last one'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a gun drawn in the dark brings a point to aim with, but not where the game wants none', async () => {
  for (const [none, n] of [['', 1], [`g.hud.crosshair('none');`, 0]]) { const s = await play(`${HERO} ${none} hero.arm('pistol')`, { config }); await s.run(0.6); assert.equal(await s.eval(() => document.querySelectorAll('.ui-aim').length), n, none); assert.deepEqual(await s.errors(), []); await s.close() }
})
test('thrown things fly, break or burn, and are heard where they fall', async () => {
  const s = await play(`${WALLS} g.state.heard = []; g.on('noise', (at, r) => g.state.heard.push([at.x, at.z, r]))`, { config, sees: true, page: { width: 640, height: 360 } }); await s.run(0.5)
  for (const look of ['bottle', 'can', 'flare']) { await s.eval((g, look) => { g.state.e = g.toss(g.state.hero, { look, speed: 9 }) }, look); await s.run(0.16); if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/toss-${look}1.png`); const p = await s.eval((g) => { const e = g.state.e, h = g.state.hero; return [e.pos.z - h.pos.z, e.pos.y] }); assert.ok(p[0] > 1 && p[1] > 0.8, `${look} flies ${p}`); await s.run(1.8); if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/toss-${look}2.png`); const h = await s.eval((g) => { const r = [g.state.heard.length, g.state.heard[0]?.[1], g.state.e.alive]; g.state.heard.length = 0; return r }); assert.equal(h[0], 1, `${look} heard once`); assert.ok(h[1] > 2, `${look} ${h}`); assert.equal(h[2], look !== 'bottle') }
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('real ones bleed where they are hit, stumble, limp, and stand still in poses of their own', async () => {
  const s = await play(`${ROOM} const a = g.state.a = g.character('real_husk', { pos: [0, 4], rot: Math.PI, hp: 100, team: 'foe', tag: 'enemy', brain: { kind: 'melee', damage: 0 } }); g.state.st = [0, 1, 2].map((i) => g.character('real_frozen', { pos: [-2 + i * 2, 5.5], rot: 1, team: 'foe' }))`, { config, sees: true, page: { width: 640, height: 360 } }); await s.eval((g) => { g.player.camera.yaw = 0; g.state.hero.yaw = 0 }); await s.run(0.6)
  if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/still.png`); const poses = await s.eval((g) => g.state.st.map((e) => e.anim.actions.at(-1)?.clip.name)); assert.equal(new Set(poses).size, 3, String(poses))
  const v = await s.eval((g) => { const a = g.state.a, was = a.speed; a.hurt(70, { from: g.state.hero, kind: 'shot', point: a.pos.clone().add({ x: 0.05, y: 1.3, z: -0.15 }) }); let n = 0; a._ob.traverse((x) => { if (x.isMesh && x.parent.isBone && x.geometry.type === 'DodecahedronGeometry') n++ }); return [a.speed < was, a.rooted > 0.2, a.vel.z > 1, n] }); assert.deepEqual(v, [true, true, true, 1]); await s.run(0.3); if (process.env.DEEDS) await s.shot(`${process.env.DEEDS}/wound.png`)
  await s.eval((g) => { g.state.a.remove(); g.player.camera.yaw = Math.PI }); await s.run(1.2); const turned = await s.eval((g) => g.state.st.map((e) => Math.cos(e.yaw - Math.atan2(g.state.hero.pos.x - e.pos.x, g.state.hero.pos.z - e.pos.z)))); assert.ok(turned.every((c) => c > 0.99), `turned to the player ${turned}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('dark looks end slowly and without a party; mood decides in every look', async () => {
  const end = async (look, how, won = true) => { const s = await play(`${HERO}`, { config: `look: '${look}'` }); await s.run(0.2); await s.eval(new Function('g', `g.${won ? 'win' : 'lose'}(${how})`)); await s.run(1.5); await s.page.waitForSelector('.ui-end'); const r = await s.eval(() => { const e = document.querySelector('.ui-end'); return [e.classList.contains('ui-slow'), e.classList.contains('ui-calm'), !!e.querySelector('canvas:not(.ui-res *)'), e.querySelector('.ui-headline').textContent.replace(/\s/g, '').toLowerCase()] }); assert.deepEqual(await s.errors(), []); await s.close(); return r }
  for (const look of ['horror', 'noir', 'cinematic', 'dusty']) { const r = await end(look, '{}'); assert.ok(r[0] && !r[2], `${look} ${r}`); assert.match(r[3], /theend/) }
  assert.deepEqual((await end('storybook', '{}')).slice(0, 3), [false, false, true]); assert.deepEqual((await end('storybook', `{ mood: 'calm' }`)).slice(0, 3), [true, true, false]); assert.equal((await end('horror', '{}', false))[0], true)
})
test('what must be held says so and fills a ring; keys are not white in a dark look', async () => {
  const s = await play(`${HERO} const b = g.box({ pos: [0, 1.5], size: [0.5, 1, 0.3] }); g.use(b, { label: 'Pull', hold: 1, run: () => { g.state.done = true } })`, { config }); await s.run(0.4); await s.page.waitForSelector('.ui-prompt.ui-holds')
  assert.match(await s.eval(() => document.querySelector('.ui-prompt').textContent), /^Hold.*Pull$/); const c = await s.eval(() => getComputedStyle(document.querySelector('.ui-prompt .geco-key')).backgroundColor); assert.match(c, /rgba\(6, 6, 6/)
  await s.page.keyboard.down('KeyE'); await s.run(0.5); const k = +await s.eval(() => document.querySelector('.ui-prompt').style.getPropertyValue('--k')); assert.ok(k > 0.3 && k < 0.7, `ring ${k}`); await s.run(0.7); await s.page.keyboard.up('KeyE'); assert.ok(await s.eval((g) => g.state.done)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a long paper is read to its end on every screen', async () => {
  for (const page of [{ width: 1280, height: 720 }, { width: 844, height: 390 }]) {
    const s = await play(`${HERO} if (g.time < 0) void g.read({ text: '' })`, { config, page }); await s.run(0.2); await s.eval((g) => { void g.read({ look: 'report', title: 'Ward', stamp: 'SECRET', text: 'He listens when the lamp goes out. '.repeat(6).concat('\n\n').repeat(9) }) }); await s.page.waitForSelector('.ui-paper.ui-goes .ui-goon')
    let n = 0; for (; n < 40 && await s.page.$('.ui-paper .ui-goon'); n++) { const last = await s.eval(() => { const b = document.querySelector('.ui-paper .ui-body'); b.style.scrollBehavior = 'auto'; b.scrollBy = (o) => { b.scrollTop += o.top; b.dispatchEvent(new Event('scroll')) }; return b.scrollHeight - b.clientHeight - b.scrollTop < 7 }); await s.page.keyboard.press('KeyE'); if (last) break } assert.ok(n > 1, `parts ${n}`); await s.page.waitForFunction(() => !document.querySelector('.ui-paper:not(.ui-out) .ui-goon')); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('the map knows the rooms seen, the doors, papers and the goal; sounds are written with their direction', async () => {
  const s = await play(`const l = g.level('#########\\n#S..+...#\\n#...#...#\\n####+####\\n#.......#\\n#########', { style: 'asylum', legend: { S: 'mark' } }); const hero = g.state.hero = g.character('soldier_m', { pos: l.find('S')[0], control: true, camera: 'first', hp: 100 }); g.state.l = l; g.hud.goal('Find it', { of: [l.at(2, 4)] })`, { config }); await s.run(0.6)
  const seen = () => s.eval((g) => g.state.$seen[0].length); assert.equal(await seen(), 1); await s.eval((g) => { g.state.hero.pos.copy(g.state.l.at(6, 2)); g.state.hero._snap() }); await s.run(0.5); assert.equal(await seen(), 2); await s.page.keyboard.press('KeyM'); await s.run(0.1); await s.page.waitForSelector('.ui-plan canvas'); await s.page.keyboard.press('Escape'); await s.page.waitForFunction(() => !document.querySelector('.ui-plan:not(.ui-out)')); await s.run(0.2)
  await s.eval((g) => { const h = g.state.hero, y = g.player.camera.yaw; g.sfx('growl', { at: [h.pos.x - Math.sin(y) * 3, h.pos.z - Math.cos(y) * 3] }) }); await s.run(0.1); assert.equal(await s.eval(() => document.querySelector('.ui-caps')?.textContent), '[growling]'); await s.eval((g) => { g.save.$captions = false }); await s.run(0.1); assert.equal(await s.eval(() => document.querySelector('.ui-caps')), null); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the key that opens the journal or the map closes it again, also where there is no map, and the map opens from the journal', async () => {
  const LEVEL = `const l = g.level('#########\\n#S..+...#\\n#...#...#\\n#########', { style: 'asylum', legend: { S: 'mark' }, dress: 0 }); g.state.hero = g.character('soldier_m', { pos: l.find('S')[0], control: true, camera: 'first', hp: 100 })`
  for (const [code, plan] of [[HERO, '.ui-journal'], [LEVEL, '.ui-plan']]) {
    const s = await play(code, { config }), press = async (k) => { await s.page.keyboard.press(k); await s.run(0.1); return s.eval((g) => [...document.querySelectorAll('.ui-journal:not(.ui-out),.ui-plan:not(.ui-out)')].map((e) => e.classList.contains('ui-plan') ? 'map' : e.querySelector('h2').textContent).concat(g.paused ? [] : 'play')) }
    await s.run(0.6); const map = plan === '.ui-plan' ? 'map' : 'Map'; assert.deepEqual(await press('KeyJ'), ['Journal']); assert.deepEqual(await press('KeyG'), ['Journal'], 'other keys do nothing'); assert.deepEqual(await press('KeyJ'), ['play']); assert.deepEqual(await press('KeyM'), [map]); assert.deepEqual(await press('KeyM'), ['play'])
    assert.deepEqual(await press('KeyJ'), ['Journal']); assert.deepEqual(await press('KeyM'), ['Journal', map]); assert.deepEqual(await press('KeyM'), ['Journal']); assert.deepEqual(await press('KeyJ'), ['play']); await s.run(0.5); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('nobody reads of a shot while a generator is started or a gun is loaded, only when one is fired', async () => {
  const loads = ['rifle_mag_insert', 'pistol_slide_rack_1', 'shotgun_pump_1', 'revolver_hammer_cock'], s = await play(`${ROOM} g.device('generator', { at: [0, 1.4], rot: Math.PI, run: () => { g.state.on = true } })`, { config: `${config}, assets: ${JSON.stringify([...loads, 'shot_rifle_1'])}` }); await s.run(0.4)
  const said = async (n, by) => { const all = new Set(); for (let i = 0; i < n; i++) { await s.run(by); all.add(await s.eval(() => document.querySelector('.ui-caps')?.textContent ?? '')) } return [...all].filter(Boolean) }, sound = (n) => s.eval((g, n) => { g.sfx(n, { at: [0, -5] }) }, n)
  await s.page.keyboard.down('KeyE'); assert.deepEqual(await said(24, 0.2), []); await s.page.keyboard.up('KeyE'); assert.equal(await s.eval((g) => g.state.on), true)
  for (const n of loads) await sound(n); assert.deepEqual(await said(2, 0.1), []); await sound('shot_rifle_1'); assert.deepEqual(await said(1, 0.1), ['[a shot]']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a hunter comes and looks, passes close by and finds only who breathes; two hunters keep apart', async () => {
  const s = await play(`${ROOM} hero.pos.set(0, 0, -5); const h = g.state.h = g.hide({ at: [5.5, -3], rot: -Math.PI / 2 }); g.state.z = [0, 1].map((i) => g.character('real_husk', { pos: [i * 0.6 - 3, 4], hp: 90, team: 'foe', tag: 'enemy', brain: { kind: 'melee', damage: 1, relentless: true } })); hero.on('found', () => { g.state.found = g.time })`, { config }); await s.run(0.2)
  await s.eval((g) => { for (const z of g.state.z) z.brain.senses.tell(g.state.hero) }); await s.run(3); const gap = await s.eval((g) => g.state.z[0].dist(g.state.z[1])); assert.ok(gap > 0.75, `apart ${gap}`)
  await s.eval((g) => { const S = g.state; for (const z of S.z) { z.pos.set(-5 + S.z.indexOf(z) * 1.5, 0, 5); z._snap(); z.brain.senses.sees = false } const e = S.h.entity; S.hero.pos.set(4.4, 0, -3); S.hero._snap(); g._usable.find((x) => x.e === e).o.run(S.hero, e); S.in = g.time }); let near = 99; for (let i = 0; i < 40 && !await s.eval((g) => g.state.found); i++) { await s.run(0.25); near = Math.min(near, await s.eval((g) => Math.min(...g.state.z.map((z) => z.dist(g.state.h.entity))))) }
  assert.ok(near < 3.2, `passes at ${near}`); const f = await s.eval((g) => (g.state.found ? g.state.found - g.state.in : 99)); assert.ok(f > 2.5, `found after ${f}`); assert.deepEqual(await s.errors(), []); await s.close()
})
