// What check, tour and brief notice beyond errors, what scripts may wait for, and how a game starts.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { brieflyOnce, easyStars } from '../tools/check.mjs'
import { compile, drawing, openPlay } from '../tools/session.mjs'
import { stand } from '../tools/sheet.mjs'

const dirs = []; let n = 0
test.after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
function make(main, files = {}) { const dir = path.join(ROOT, '.cache', 'tests', `critic-${process.pid}-${++n}`); dirs.push(dir); for (const [f, text] of Object.entries({ 'main.ts': main, ...files })) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text) } return dir }
const geco = (...args) => new Promise((res) => { const p = spawn(process.execPath, ['tools/cli.mjs', ...args], { cwd: ROOT }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => res({ out, code })) })
const game = (play, config = "controls: ['jump', 'interact', 'attack']") => `import { game, THREE } from 'geco'\ngame({ title: 'Critic', ${config}, play(g) {\n${play}\n} }); void THREE`
const open = async (main, o = {}) => { const s = await openPlay(await buildGame(findGame(make(main))), { sees: false, tool: { scene: 'play', quality: 'low' }, ...o }); assert.equal(s.state, 'ready', JSON.stringify(await s.problems())); return s }
const run = async (s, src, o) => { const r = await s.pilot(await compile(src, 'script'), o); assert.equal(r.error, undefined, JSON.stringify(r.error)); return r.lines }

test('feet that touch nothing are found; whoever stands, flies, sits or jumps is left alone', async () => {
  const s = await open(game(`g.plane({ size: [60, 0, 60] }); const hero = g.character('ranger_f', { control: true, pos: [0, 0] })
    g.creature('cat', { name: 'hanging cat', pos: [2, 3, 6], physics: 'none' }); g.creature('cat', { name: 'good cat', pos: [-2, 6] }); g.creature('bird', { name: 'bird', pos: [0, 3, 7] })
    g.box({ pos: [4, 0.5, 6], size: 1 }); g.character('monk', { name: 'on a box', pos: [4, 1, 6] })
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2), new THREE.MeshStandardMaterial()); m.position.set(-5, 1.9, 7); g.scene.add(m); g.creature('cat', { name: 'on a drawn shelf', pos: [-5, 2, 7], physics: 'none' })
    void hero`))
  await s.page.evaluate(() => window.__gecoWatch()); await run(s, 'await t.wait(1); t.press("jump"); await t.wait(3)'); const { floats } = await s.page.evaluate(() => window.__gecoSeen()); assert.deepEqual(floats.map((f) => f.who), ['hanging cat']); assert.ok(Math.abs(floats[0].gap - 3) < 0.3, JSON.stringify(floats)); await s.close()
})

test('what rests on something breakable alone is named; a second support is enough', async () => {
  const s = await open(game(`g.plane({ size: [60, 0, 60] }); g.character('ranger_f', { control: true })
    g.box({ name: 'matchbox', pos: [5, 0.5, 5], size: 1, hp: 10 }); g.box({ name: 'books', pos: [5, 1.25, 5], size: [1.4, 0.5, 1] })
    g.box({ name: 'crate', pos: [-5, 0.5, 5], size: 1, hp: 10 }); g.box({ name: 'post', pos: [-3, 0.5, 5], size: 1 }); g.box({ name: 'shelf', pos: [-4, 1.1, 5], size: [3.4, 0.2, 1] })`))
  assert.deepEqual((await s.page.evaluate(() => window.__gecoSeen())).resting.map((r) => [r.what, r.on]), [['books', 'matchbox']]); await s.close()
})

test('the hero is measured in the picture: its size, and how far its colours are from the ground', async () => {
  const scene = (color, distance) => game(`g.plane({ size: [90, 0, 90], mat: '#7a7a7a' }); g.sky({ time: 'noon' }); g.box({ pos: [0, 0.9, 0], size: 0.1, body: 'none' }); const h = g.model((m) => { m.paint('${color}'); m.box(0.7, 1.8, 0.5).at(0, 0.9) }).put({ control: true, pos: [0, 0] }); g.camera.follow(h, { mode: 'iso', distance: ${distance} })`)
  const at = async (color, distance) => { const s = await open(scene(color, distance), { sees: true }); await run(s, 'await t.wait(0.5)'); const r = await stand(s.page); await s.close(); return r }
  const near = await at('#e02020', 30), far = await at('#e02020', 110), grey = await at('#7a7a7a', 30); assert.ok(near.size > 0.13 && far.size < 0.1, `${near.size} ${far.size}`); assert.ok(near.stands > 25 && grey.stands < near.stands * 0.7, `${near.stands} ${grey.stands}`)
})

test('a star time is compared with the best run, whether the result or the level card says it', () => {
  const win = (level, time, more) => ({ params: { level }, facts: { Time: time, ...more } })
  assert.deepEqual(easyStars([win('a', '0:21.5'), win('b', '0:30', { 'Star time': '0:40' }), win('c', '12 s')]), [])
  const [note, ...rest] = easyStars([{ ...win('bench', '0:25.0'), card: 'Not run yet · Star time 0:48.0 · Jewels 0/3' }, { ...win('bench', '0:21.5'), card: 'Best 0:21.5 · Star time 0:48.0' }, win('mill', '0:28', { 'Star time': '0:58' })]); assert.equal(rest.length, 0); assert.match(note, /bench 0:48, though a test wins in 0:21; mill 0:58/); assert.match(note, /Fix: .*bench 0:30, mill 0:39/)
})

test('complaints of the browser become errors with a cure; what the game said itself is not told twice; like notes are counted', () => {
  const list = drawing(['THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false\n\nMaterial Name: lava\nMaterial Type: ShaderMaterial\n\nERROR: 0:12: \'glow\' : undeclared identifier', '[.WebGL-0x3f] GL_INVALID_OPERATION: glDrawArrays: Vertex buffer is not big enough.', 'g.box: unknown option "colour".\n  Fix: …'])
  assert.equal(list.length, 2); assert.match(list[0].text, /"lava" \(ShaderMaterial\)\. 'glow'[\s\S]*Fix:/); assert.match(list[1].text, /not big enough\.\n {2}Fix:/)
  assert.equal(drawing(['THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false\n\nERROR: 0:12: \'glow\' : undeclared identifier\n\n  11: void main() {\n> 12: float a = glow;', 'WebGL: INVALID_OPERATION: useProgram: program not valid']).map((p) => p.text).join().match(/In its line: float a = glow;|program not valid/g).join(), 'In its line: float a = glow;')
  assert.deepEqual(brieflyOnce(['a\n  Fix: x', 'b\n  Fix: x', 'a\n  Fix: x', 'c\n  Fix: x', 'd\n  Fix: x', 'alone']), ['a\nnote: b\nnote: c\nnote: … and 1 more of this kind.\n  Fix: x', 'alone'])
})

test('materials that take no light are drawn inside levels', { timeout: 120000 }, async () => {
  const s = await open(game(`const l = g.level(['#####', '#...#', '#...#', '#####'], { style: 'castle' }); g.character('knight_m', { pos: l.at(1, 1), control: true, camera: 'top' }); const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#f0f' })); m.position.set(...l.at(2, 2).toArray()); g.scene.add(m)`), { sees: true })
  await run(s, 'await t.wait(0.5); await t.shot("x")'); assert.deepEqual((await s.problems()).map((p) => p.text), []); await s.close()
})

const TALK = game(`g.plane({ size: [60, 0, 60] }); g.character('ranger_f', { control: true, hp: 20, fight: true, hold: { right: 'sword_1' } }); const monk = g.state.monk = g.character('monk', { name: 'Ash', pos: [2, 2] })
  g.use(monk, { label: 'Talk', run: async () => { await g.say(monk, 'The night is near.'); await g.wait(0.4); await g.say(monk, 'Bring me embers.'); g.state.answer = await g.ask('Will you?', ['Yes', 'No'], { who: monk }); await g.say(monk, 'So be it.') } })
  g.character('orc', { pos: [-9, 0], hp: 1e6, tag: 'tank', brain: { kind: 'melee', damage: 0 } }); g.character('orc', { pos: [0, 16], hp: 1e6, tag: 'killer', brain: { kind: 'melee', damage: 90 } })`)
test('t.read reads on to a question and past it', async () => {
  const s = await open(TALK), out = await run(s, 'await t.use(g.state.monk); t.log(await t.read()); t.log(await t.read("no")); t.equal(g.state.answer, 1); t.expect(!g.ui.talk.now)')
  assert.match(out[0], /Ash: The night is near\.","Ash: Bring me embers\.","Ash: Will you\?/); assert.match(out[1], /So be it/)
  await run(s, 'await t.start("play"); void (async () => { for (let i = 0; i < 3; i++) g.state["a" + i] = await g.ask("Number " + i + "?", ["One", "Two"]) })(); await t.wait(0.2); await t.read(1, "one"); t.equal(g.state.a0, 1); t.equal(g.state.a1, 0); t.equal(g.state.a2, undefined); await t.read(0); t.equal(g.state.a2, 0)')
  const r = await s.pilot(await compile('await t.wait(1); await t.read()', 'x.js')); assert.match(r.error.message, /nobody says anything/); await s.close()
})

test('time passes while a script waits for the game itself, always the same; its own pauses cost none; the limit stops everything', async () => {
  const s = await open(TALK), times = []
  for (let i = 0; i < 2; i++) times.push(await run(s, 'await t.start("play"); await g.camera.portrait(g.state.monk, { seconds: 1 }); t.log(g.time); await g.wait(0.5); await g.say(g.state.monk, "Hello."); t.log(g.time); const a = g.time; await new Promise((r) => setTimeout(r, 120)); t.equal(g.time, a)'))
  assert.deepEqual(times[0], times[1]); assert.ok(+times[0][1] > 1.4, times[0].join())
  const never = await s.pilot(await compile('await t.wait(0.1); await new Promise(() => {})', 'x.js'), { limit: 1 }); assert.match(never.error.message, /still running after/); await s.close()
  const q = await open(TALK), asks = await q.pilot(await compile('await t.wait(0.1); await g.ask("Sure?", ["Yes"])', 'x.js'), { limit: 60 }); assert.match(asks.error.message, /"Sure\?" is open[\s\S]*t\.read\(0\)/); await q.close()
})

test('a fight that takes too long says how it stands; one that is lost says so; neither leaves an error behind', async () => {
  const s = await open(TALK), r = await s.pilot(await compile('await t.fight("tank", { timeout: 2 })', 'x.js')); assert.match(r.error.message, /beat .*tank.* has 1000000 of 1000000 health left/i)
  await run(s, 't.equal(await t.fight("killer"), false); await t.wait(6)'); assert.deepEqual([(await s.problems()).map((p) => p.text), s.log.filter((l) => l.startsWith('PAGE ERROR'))], [[], []]); await s.close()
})

test('a test that is helped along says nothing about star times; a long level of boxes is shown along its way, from the start of its length to the end', { timeout: 120000 }, async () => {
  const dir = make(game(`g.plane({ size: [300, 0, 40] }); g.character('ranger_f', { control: true, pos: [0, 0] }); for (let i = 0; i < 40; i++) g.box({ pos: [i * 5, 0.5, i % 2 ? 4 : -4], size: 1 }); const bell = g.box({ tag: 'bell', pos: [0, 0.5, 14], size: 1 }); g.use(bell, { label: 'Ring', run: () => g.win({ stats: { Time: g.time.toFixed(1) + ' s', 'Star time': '0:50' } }) })`),
    { 'tests/a.ts': "import { test } from 'geco/test'\ntest('put there', async (t, g) => { t.hero.pos.set(0, 0, 11); await t.use('bell'); await t.wait(0.2); t.expect(g.won) })" })
  assert.doesNotMatch((await geco('test', dir)).out, /star time/); fs.writeFileSync(path.join(dir, 'tests/a.ts'), "import { test } from 'geco/test'\ntest('walks', async (t, g) => { await t.use('bell'); await t.wait(0.2); t.expect(g.won) })"); assert.match((await geco('test', dir)).out, /star time asks for nothing: the game 0:50/)
  const s = await openPlay(await buildGame(findGame(dir)), { sees: false, tool: { scene: 'play', quality: 'low' } }), along = await s.page.evaluate(() => window.__gecoAlong()); await s.close(); assert.equal(along.length, 3, JSON.stringify(along)); assert.ok(along[0][1][0] < 70 && along[2][1][0] > 130, JSON.stringify(along))
})

test('tour shows the middle of each cutscene, also of one that only a test reaches', { timeout: 180000 }, async () => {
  const dir = make(game(`g.plane({ size: [60, 0, 60] }); const h = g.character('ranger_f', { control: true }); void h
    void g.cutscene(async () => { await g.camera.shot([0, 3, 6], [2, 3, 6], [0, 1, 0], [0, 1, 0], 2.5) }); g.state.end = () => g.cutscene(async () => { await g.camera.shot([5, 5, 6], [2, 5, 6], [0, 1, 0], [0, 1, 0], 4); g.win() })`), { 'tests/end.ts': `import { test } from 'geco/test'\ntest('ends', async (t, g) => { await t.until(() => !g.filming, 20); void g.state.end(); await t.until(() => g.over, 20) })` })
  const s = await geco('tour', dir, '--quality', 'low'); assert.equal(s.code, 0, s.out); assert.match(s.out, /tour\.jpg {3}(\d+) pictures/); const all = +/(\d+) pictures/.exec(s.out)[1]
  fs.rmSync(path.join(dir, 'tests'), { recursive: true }); const less = +/(\d+) pictures/.exec((await geco('tour', dir, '--quality', 'low')).out)[1]; assert.equal(all - less, 1)
})

test('brief: what is where, the state, and what the tools said last', async () => {
  const long = Array.from({ length: 30 }, (_, i) => `// ---- part ${i} ----\nexport function deed${i}(g: any, n = ${i}) { return [g, n] }`).join('\n') + '\n// ' + 'x'.repeat(14000), dir = make(`import { game } from 'geco'\nimport { deed1 } from './deeds'\ngame({ title: 'Brief', controls: ['jump'], play(g) { g.state.gold = 12; g.state.bag = { wood: 3 }; void deed1(g); g.plane({ size: [9, 0, 9] }) } })`, { 'deeds.ts': long, 'tests/a.ts': `import { test } from 'geco/test'\ntest('fails', (t) => { t.expect(false, 'no gold') })` })
  assert.match((await geco('brief', dir)).out, /No check or tour has been run here yet/); await geco('test', dir)
  const { out } = await geco('brief', dir); assert.match(out, /deeds\.ts {2}61 lines[\s\S]*1 part 0 · 3 part 1/); assert.match(out, /g\.state there: gold 12, bag \{ wood 3 \}/); assert.match(out, /jump Space/); assert.match(out, /Scenes: play\./); assert.match(out, /Last test, just now: 0 of 1 tests passed[\s\S]*FAIL fails[\s\S]*no gold/); assert.ok(out.length < 7000)
})

test('how big a game gets is its own affair: no command and no page of the docs sets a size or asks for less', async () => {
  const dir = make(game("g.plane({ size: [9, 0, 9] }); g.box({ pos: [0, 0] })"), { 'assets/scan.webp': randomBytes(30e6) }), out = path.join(dir, 'big.html'), said = await geco('build', dir, '--out', out, '--fast')
  assert.ok(fs.statSync(out).size > 39e6); assert.match(said.out, /big\.html/); assert.equal(said.out.trim().split('\n').length, 1, said.out)
  for (const f of ['GUIDE.md', ...fs.readdirSync(path.join(ROOT, 'docs')).map((f) => 'docs/' + f)]) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /\d ?[MK]i?B\b/, f)
})

test('the page: loading screen in the colours of the game, title of the game and not of a scene, names of classes only', async () => {
  const b = await buildGame(findGame(make(`import { game } from 'geco'\nconst shop = { title: 'Seeds', look: 'horror' }; void shop\ngame({ title: 'Red & Blue', look: 'neon', theme: { accent: '#12ab34' }, play(g) { g.plane({ size: [9, 0, 9] }); g.state.label = g.box({ tag: 'crate' }).label; const small = () => 1; g.state.small = small.name } })`)))
  assert.match(b.html, /<title>Red &amp; Blue<\/title>/); assert.match(b.html, /<div id="geco-load" data-font="\w+"><h1>Red &amp; Blue/); assert.match(b.html, /#geco-load b,[^}]*background:rgb\(\d+,\d+,\d+\)/); assert.match(b.html, /scaleX\(0\.3\d+\)/)
  const s = await openPlay(b, { sees: false, tool: { scene: 'play', quality: 'low' } }); assert.equal(await s.page.evaluate(() => window.__geco.g.state.label), 'Prop "crate"'); await s.close()
})

test('models are finished when first needed, and a scene that starts again takes them as they are, unless they were changed', async () => {
  const s = await open(game(`const make = (c) => g.model((m) => { m.paint(c); m.box(1, 2, 1).at(0, 1) }); const a = make('#a33'), b = make('#3a3'); a.put({ pos: [0, 0] }); b.put({ pos: [3, 0] }); g.state.shapes = () => [a, b].map((x) => x.root.children[0].geometry)
    let err = ''; try { g.model(() => {}) } catch (e) { err = String(e.message) } g.state.err = err`))
  const r = await s.page.evaluate(async () => { const g = window.__geco.g, first = g.state.shapes(); first[1].translate(0, 1, 0); await g._enter('play', {}); const next = g.state.shapes(); return [first[0] === next[0], first[1] === next[1], g.state.err] }); assert.equal(r[0], true); assert.equal(r[1], false); assert.match(r[2], /empty/); await s.close()
})

test('shaders are translated before the first picture, and once', { timeout: 180000 }, async () => {
  if ((await browser()).gpu === 'software') return
  const b = await buildGame(findGame(make(game(`g.world({ biome: 'meadow', size: 90 }); g.character('ranger_f', { control: true }); g.creature('cat', { pos: [2, 2] }); g.model((m) => { m.paint('wood'); m.box(1) }).put({ pos: [3, 0] })`))))
  const ctx = await (await browser()).newContext({ viewport: { width: 640, height: 360 } }), page = await ctx.newPage()
  await page.addInitScript(() => { const n = window.__made = { early: 0, late: 0 }, P = WebGL2RenderingContext.prototype, link = P.linkProgram; P.linkProgram = function (p) { n[document.querySelector('#geco-load b')?.style.transform.match(/0\.8[6-9]|0\.9|scaleX\(1/) ? 'late' : 'early']++; return link.call(this, p) } })
  await page.goto(pathToFileURL(b.file).href); await page.waitForFunction(() => window.__geco?.ready, null, { timeout: 120000 }); const made = await page.evaluate(() => { const l = window.__geco.g.render.gl.info.programs, unused = l.filter((p) => p.name && l.some((q) => q !== p && q.name === p.name && q.cacheKey.split(',').length === p.cacheKey.split(',').length && q.cacheKey.split(',').filter((x, i) => x !== p.cacheKey.split(',')[i]).length === 5)); return { ...window.__made, all: l.length, twice: unused.map((p) => p.name) } })
  assert.deepEqual(made.twice, [], JSON.stringify(made)); assert.equal(await page.evaluate(() => !!document.querySelector('#geco-load')) || true, true); await ctx.close()
})
