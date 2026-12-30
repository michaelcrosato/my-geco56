// The commands agents work with: many plays at once, tests, tour, the proof of the shipped file, and what they say when something is wrong.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import sharp from 'sharp'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { plainLetters } from '../tools/letters.mjs'
import { gzip } from '../tools/gzip.mjs'
import { browser, closeBrowser } from '../tools/browser.mjs'
import { compile, openPlay } from '../tools/session.mjs'
import { balance, field } from '../tools/play.mjs'
import { faint, sheets } from '../tools/sheet.mjs'
import { typecheck } from '../tools/typecheck.mjs'

const dirs = []; let n = 0
test.after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
/** Writes a game into a folder of its own. */
function make(main, files = {}) { const dir = path.join(ROOT, '.cache', 'tests', `tools-${process.pid}-${++n}`); dirs.push(dir); for (const [f, text] of Object.entries({ 'main.ts': main, ...files })) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text) } return dir }
/** Runs ./geco and gives what it printed. */
const geco = (...args) => new Promise((res) => { const p = spawn(process.execPath, ['tools/cli.mjs', ...args], { cwd: ROOT }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => res({ out, code })) })
const open = async (dir, o = {}) => { const s = await openPlay(await buildGame(findGame(dir)), { tool: { scene: 'play', quality: 'low' }, ...o }); assert.equal(s.state, 'ready', JSON.stringify(await s.problems())); return s }
const run = async (s, src) => { const r = await s.pilot(await compile(src, 'script')); assert.equal(r.error, undefined, JSON.stringify(r.error)); return r.lines }
const pictures = async (file) => { const m = await sharp(file).metadata(); return m.width * m.height }

const LEVELS = `import { game } from 'geco'
import { GOAL } from './data'
game({ title: 'Three Steps', controls: ['jump'], music: 'calm', menu: { levels: [{ id: 'one', params: { far: 3 } }, { id: 'two', params: { far: 6 } }], inOrder: true, options: { pace: ['Slow', 'Fast'] }, howto: 'Walk.' }, scenes: { shop(g, p) { if (!p.of) throw new Error('a shop of what?') } },
  play(g, p) { g.plane({ size: [40, 0, 40], mat: '#6a8f5a' }); const hero = g.character('ranger_f', { control: true, hp: 10 }); g.state.far = p.far; g.state.goal = GOAL; g.state.pace = g.option('pace')
    g.update(() => { if (hero.pos.z > p.far && !g.over) g.win({ stars: 2 }) }); hero.on('death', () => g.lose({ text: 'Gone.' })) } })
`, DATA = { 'data.ts': 'export const GOAL = { made: Math.floor(Math.random() * 1e9) }\n' }

test('the computer says whether a race is close, and whether it pays to drive well', () => {
  const run = (level, skill, place, near) => ({ level, skill, place, near, of: 8 }), good = ['Easy', 'Normal', 'Hard'].flatMap((l, i) => [run(l, 0.4, 3 + i * 2, 0.9), run(l, 0.75, 2 + i, 0.95), run(l, 1, 1 + (i >> 1), 0.9)])
  const fine = field(good); assert.match(fine[0], /^Fits/); assert.match(fine.at(-1), /Hard +place 7\.0, near 90%/); const bad = field([run('Normal', 0.4, 1, 0.4), run('Normal', 0.75, 1, 0.9), run('Normal', 1, 6, 0.9)]).join('\n')
  assert.match(bad, /Lonely: a beginner on Normal has somebody within 30 m for only 40%/); assert.match(bad, /Too easy: a beginner wins on Normal/); assert.match(bad, /Too hard: even an expert comes 6\.0 of 8/); assert.deepEqual(field([]), []); assert.ok(!/Lonely/.test(field([{ ...run('', 0.4, 1, 0.1), of: 1 }]).join()), 'a time trial is no lonely race')
})
test('play names what is wrong before it starts: types, a missing file, broken JSON; and leaves no old picture', async () => {
  const dir = make(LEVELS.replace('hp: 10', "hp: 'ten'"), DATA), old = path.join(dir, 'dist/shots/play.jpg'); fs.mkdirSync(path.dirname(old), { recursive: true }); fs.writeFileSync(old, 'old')
  assert.match((await geco('play', dir, 'nowhere.js')).out, /There is no script file nowhere\.js/); assert.ok(!fs.existsSync(old), 'the picture of an earlier run is gone')
  assert.match((await geco('play', dir, 't.log(1)', '--each', '{level:1}')).out, /--each is not JSON[\s\S]*Example/)
  const { out } = await geco('play', dir, 't.log("ran")', '--quality', 'low'); assert.match(out, /1 type error:[\s\S]*main\.ts:4[\s\S]*ran/)
  // A word of another engine: the type check says ours, and so does the game when the types were cast away.
  const foreign = await geco('play', make(LEVELS.replace('const hero =', "g.playSound('pop'); (g as any).random(0, 1); const hero ="), DATA), 't.log(1)', '--quality', 'low'); assert.match(foreign.out, /Property 'playSound' does not exist[\s\S]*Fix: Here it is g\.sfx\(/); assert.match(foreign.out, /playSound is not a function[\s\S]*Fix: Here it is g\.sfx\(/)
})
test('levels may come from tables: nobody has to cast words and positions, and real mistakes are still found', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `tables-${process.pid}`); fs.mkdirSync(dir, { recursive: true })
  const look = async (play) => { fs.writeFileSync(path.join(dir, 'main.ts'), `import { game } from 'geco'
const L = [{ biome: 'meadow', time: 'dusk', weather: 'rain', music: 'battle', style: 'dungeon', look: 'cinematic', camera: 'iso', start: [0, 4], posts: [[1, 2], [3, 4]], foe: { kind: 'cat', hat: 'cap', brain: 'melee', event: 'found' } }], part = { size: [1, 2, 3], pos: [0, 1, 0] }
game({ title: 'T', play(g) { const l = L[g.sceneParams.n ?? 0]\n${play}\n} })\n`); return typecheck({ dir, name: 'tables' }) }
  try {
    assert.deepEqual(await look(`g.world({ biome: l.biome, size: 90 }); g.sky({ time: l.time, weather: l.weather }); g.music({ style: l.music }); g.look(l.look); g.level(['####', '#..#', '####'], { style: l.style }); g.box(part)
      const h = g.character('knight_m', { pos: l.start, control: true, camera: l.camera }), e = g.creature({ kind: l.foe.kind, hat: l.foe.hat }, { pos: l.start }); g.brain(e, { kind: l.foe.brain }); g.brain(e, l.foe.brain); g.camera.follow(h, l.camera); for (const p of l.posts) g.prop('barrel', { pos: p }); g.on(l.foe.event, () => {}); g.fx('dust', l.start)`), [])
    for (const [code, says] of [["g.creature('kat')", /kat/], ["g.box({ posn: [1, 2] })", /posn/], ["g.sky({ time: 'dask' })", /dask/], ["g.box({ pos: 'here' })", /pos/], ["g.add(l.look)", /string/], ["g.character('knight_m', { player: g.players[0] })", /Fix: Here it is control/], ["g.hud.count('coins', { value: () => 1, player: g.players[0] })", /Fix: .*p\.hud\.count\(…\)/], ["g.hud.count('coins', { value: 1 })", /Fix: Give a function, not what it returns: \(\) => …/], ['g.after(1, g.win())', /Fix: Give a function/]]) { const t = await look(code); assert.equal(t.length, 1, code); assert.match(t[0], says) }
    // TypeScript names the first wrong thing of a call; whoever corrects it would meet the next one a check later.
    const all = await look("g.level(['###'], { style: l.style, windowz: 1, outside: { chimney: 2, windows: 3, walls: 'brik' } })"); assert.equal(all.length, 4, all.join('\n')); [/windowz/, /chimney[\s\S]*chimneys/, /"windows" is no option here \(OutsideOptions\)/, /brik[\s\S]*brick/].forEach((x, i) => assert.match(all[i], x))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
test('a mistake in ten places is told once, with the right option; and what stops the build hides no other mistake', async () => {
  const dir = make(`import { game } from 'geco'
game({ title: 'Wrong', hub: { genre: 'Party', tags: 'arcade, bombs', goal: 'Win' }, play(g) {
  const m = g.model((m) => { m.box(1, 1, 1) }); m.put({ solid: false }); m.put({ pos: [1, 0], solid: false })
  g.box({ pos: [0, 1], bouncy: 2 }); const v = g.vector3([1, 2]); g.light({ pos: [0, 3], type: 'spot' }); void v
} })\n`), all = await typecheck(findGame(dir)); assert.equal(all.length, 5, all.join('\n'))
  const [genre, solid, bouncy, vector, light] = all; assert.match(genre, /main\.ts:2:\d+ {2}"Party" is no HubGenre\.\n {2}Fix: There are: Action, /); assert.match(solid, /main\.ts:3:\d+, 3:\d+ {2}"solid" is no option here \(PropOptions\)\.\n {2}Fix: Here it is body: .*'none' is not there at all/)
  assert.match(bouncy, /"bouncy" is no option here[\s\S]*Did you mean bounce\?/); assert.match(vector, /Property 'vector3' does not exist[\s\S]*import \{ toVec \} from 'geco', then toVec\(p: Place/); assert.match(light, /"type" is no option here[\s\S]*toward: \[0, 0\] makes it a spotlight/)
  const { out, code } = await geco('check', dir); assert.equal(code, 1); assert.match(out, /5 type errors:[\s\S]*"solid" is no option[\s\S]*NOT READY/); assert.match((await geco('check', dir, '--anyway')).out, /"solid" is no option[\s\S]*no tag 'bombs'/)
})
test('a call with too much, too little or the wrong thing in it is told how it goes; what the game itself has made is not taken for ours', async () => {
  const dir = make(`import { game, toVec } from 'geco'
game({ title: 'Calls', players: { max: 2 }, play(g) {
  for (const p of g.players) p.hud.count('coins', () => 7, { icon: 'coin' })
  g.sfx('coin', g.player.entity!.pos)
  g.fx('smoke')
  g.every(1); toVec()
  const m = { box(a: number) { return a } }, bank = { count(a: string, b: string) { return a + b } }; m.box(); bank.count('x')
} })\n`), all = await typecheck(findGame(dir)), said = [
    /Expected 2 arguments, but got 3\.\n {2}Fix: p\.hud\.count\(id: string, o: \{ [^}]*icon[^}]*\} \| \(\(\) => string \| number\)\)/, /in common with type 'SfxOptions'\.\n {2}Fix: g\.sfx\(name: [\s\S]*, o\?: \{ at, /, /but got 1\.\n {2}Fix: g\.fx\(name: [^)]*, at: Entity \| Place, o\?: \{ color, scale, /,
    /Fix: g\.every\(seconds: number, fn: \(\) => void\)\./, /but got 0\.\n {2}Fix: toVec\(p: Place, out\?: Vector3/, /^\S+main\.ts:7:\d+ {2}Expected 1 arguments, but got 0\.\n {4}const/, /Expected 2 arguments, but got 1\.\n {4}const/]
  assert.equal(all.length, said.length, all.join('\n')); said.forEach((x, i) => assert.match(all[i], x))
})
test('what takes no picture is played unseen, on every machine; whoever looks, and whatever stops, is drawn', async () => {
  const dir = make(LEVELS, { ...DATA, 'tests/play.ts': `import { test } from 'geco/test'\nconst look = (t: any) => t.shot('by a helper')\ntest('plain', async (t) => { await t.wait(1); t.log('GPU ' + !!(window as any).__blind) })\ntest('looks', async (t) => { t.log('SHOT ' + !!(window as any).__blind); await t.shot('here') })\ntest('helped', async (t) => { await look(t) })\ntest('stops', async (t) => { await t.wait(0.5); t.expect(false, 'on purpose') })\n` })
  const soft = (await browser()).gpu === 'software', { out } = await geco('test', dir); assert.match(out, /GPU true/); assert.match(out, /SHOT false/); assert.match(out, /3 of 4 tests passed/); assert.match(out, /FAIL stops[\s\S]*on purpose/); assert.match(out, /test\.jpg/); assert.equal(/played unseen/.test(out), soft)
})
test('shaders and other texts may lie in files of their own: they are checked, packed and there', async () => {
  const dir = make(`import { game, hook, THREE } from 'geco'\nimport glow from './glow.wgsl'\nimport rules from './rules.md'\ngame({ title: 'Texts', play(g) { g.state.rules = rules; g.add(new THREE.Mesh(new THREE.BoxGeometry(), hook(new THREE.MeshStandardMaterial(), { name: 'glow', surface: glow })), { pos: [0, 1, 0] }) } })\n`, { 'glow.wgsl': "// The sun's own colour.\ns.glow += vec3f(1.0, 0.8, 0.3);\n", 'rules.md': '# Rules\n' })
  assert.deepEqual(await typecheck(findGame(dir)), []); const s = await open(dir); await run(s, `t.equal(g.state.rules, '# Rules\\n'); await t.wait(0.2)`); assert.deepEqual(await s.problems(), []); await s.close()
})
test('a level started by a script counts like one from the menu', async () => {
  const s = await open(make(LEVELS, DATA)); const out = await run(s, `await t.start('play', { level: 'one', pace: 'Fast' }); t.move(0, 1); await t.until(() => g.over, 20); await t.wait(2); t.equal(g.save.$won.one.stars, 2); t.equal(g.option('pace'), 'Fast')
    await t.click('Next'); await t.wait(1); t.equal(g.state.far, 6); await t.start('title'); await t.wait(0.3); await t.click('Play'); await t.wait(0.3)
    t.log(document.querySelectorAll('.ui-card.ui-off').length)`); assert.deepEqual(out, ['0'], 'the second level is open'); await s.close()
})
test('a scene that loads something of its own is ready when the script goes on; one that waits for game time holds nobody up', async () => {
  const s = await open(make(`import { game } from 'geco'\ngame({ title: 'Loads', async play(g) { await createImageBitmap(new ImageData(4, 4)); await new Promise((r) => requestAnimationFrame(r)); g.state.there = 1 }, scenes: { async slow(g) { g.state.a = 1; await g.wait(2); g.state.b = 1 } } })\n`))
  await run(s, `t.equal(g.state.there, 1); await t.start('play'); t.equal(g.state.there, 1); await t.start('slow'); t.equal(g.state.b, undefined); await t.wait(2.1); t.equal(g.state.b, 1)`); assert.ok(Math.abs(await s.played() - 2.1) < 0.2, 'time is counted over all scenes'); await s.close()
})
test('random play leaves a menu that it opened', async () => {
  const s = await open(make(`import { game } from 'geco'\ngame({ title: 'Shop', controls: ['interact'], async play(g) { g.state.n = 0; g.update(() => { g.state.n++ }); await g.wait(1); await g.menu({ title: 'Shop', items: ['Sword', 'Bow'] }) } })\n`))
  await run(s, `await t.mash(12); t.expect(!g.paused && !g.ui.nav.top, 'the menu is closed'); t.expect(g.state.n > 300, 'and play went on: ' + g.state.n)`); await s.close()
})
test('tests may import the files of the game and see its values; a failure names the line', async () => {
  const dir = make(LEVELS, { ...DATA, 'tests/play.ts': `import { test } from 'geco/test'\nimport { vec } from 'geco'\nimport { GOAL } from '../data'\ntest('same file', async (t, g) => { t.equal(g.state.goal.made, GOAL.made); t.expect(vec(1, 2, 3).y === 2) })\ntest('level two on a phone', async (t, g) => {\n  t.equal(g.state.far, 6)\n  t.expect(false, 'on purpose')\n}, { device: 'phone', params: { level: 'two' } })\n` })
  const { out, code } = await geco('test', dir); assert.equal(code, 1, out); assert.match(out, /ok {3}same file/); assert.match(out, /FAIL level two on a phone[\s\S]*tests\/play\.ts:7 {2}t\.expect\(false[\s\S]*on purpose/); assert.match(out, /1 of 2 tests passed/); assert.ok(!/type error/.test(out), out)
})
test('the first test of a new game holds for it', async () => {
  const name = `zz-tools-${process.pid}`; dirs.push(path.join(ROOT, 'games', name)); assert.equal((await geco('new', name)).code, 0); const text = fs.readFileSync(path.join(ROOT, 'games', name, 'tests/play.ts'), 'utf8'); assert.ok(!/found|kettle/.test(text)); const { out, code } = await geco('test', name); assert.equal(code, 0, out)
})
test('the audit: lists that scroll are fine, cut touch labels and faint texts are not', async () => {
  const s = await open(make(`import { game } from 'geco'\ngame({ title: 'Looks', controls: { jump: { label: 'Dash through' }, dash: { label: 'Transmogrification' } }, play(g) { g.plane({ size: [40, 0, 40], mat: '#ffffff' })
    const p = document.createElement('div'); p.style.cssText = 'position:absolute;left:300px;top:40px;width:200px;height:60px;overflow:auto;font-size:16px;background:#fff;color:#000;z-index:9'; p.innerHTML = Array.from({ length: 30 }, (_, i) => '<p>Line ' + i + '</p>').join(''); g.root.append(p)
    const q = (text, css) => { const e = document.createElement('div'); e.textContent = text; e.style.cssText = 'position:absolute;left:300px;font-size:18px;z-index:9;background:#fff;' + css; g.root.append(e) }
    q('Hardly there', 'top:120px;color:#ddd'); q('Clear', 'top:150px;color:#222'); q('Outlined', 'top:180px;color:#fff;text-shadow:0 0 3px #000'); q('Locked', 'top:210px;color:#ddd'); g.root.lastElementChild.className = 'ui-off' } })\n`), { device: 'phone' })
  await run(s, 'await t.wait(0.5)'); const a = await s.page.evaluate(() => window.__gecoAudit()), f = await faint(s.page); assert.deepEqual(a.out.filter((x) => /Line/.test(x)), []); assert.ok(a.out.some((x) => /Transmogrification.*touch button|touch button.*Transmogrification/.test(x)), a.out.join('\n')); assert.ok(!a.out.some((x) => /Dash through/.test(x)))
  assert.deepEqual(f.map((x) => x.text), ['Hardly there']); assert.equal(await s.page.evaluate(() => getComputedStyle([...document.querySelectorAll('#geco div')].find((e) => e.textContent === 'Clear')).color), 'rgb(34, 34, 34)', 'the texts are back'); await s.close()
})
test('a driver that crashes again and again takes the card from no other game', async () => {
  const b = await browser(), c = await b.newBrowserCDPSession(), p = await b.newPage(); await p.goto(pathToFileURL(path.join(ROOT, 'tools', 'blind.js')).href) // the browser of a player gives none after the second crash
  const ask = () => p.evaluate(async () => { for (const until = performance.now() + 9000; performance.now() < until;) { if (await (await navigator.gpu.requestAdapter().catch(() => null))?.requestDevice().catch(() => null)) return true; await new Promise((r) => setTimeout(r, 300)) } return false }) /* a driver that starts again takes its time, and a game waits for it as well */, told = [await ask()]
  for (let i = 0; i < 3; i++) { process.kill((await c.send('SystemInfo.getProcessInfo')).processInfo.find((x) => x.type === 'GPU').id, 'SIGABRT'); await new Promise((r) => setTimeout(r, 1500)); told.push(await ask()) }
  assert.deepEqual(told, [true, true, true, true]); await p.close()
})
test('t.picture saves a card for the menus', async () => {
  const dir = make(LEVELS, DATA), s = await open(dir); const out = await run(s, `await t.wait(0.2); await t.picture('card_one', { size: [320, 180] }); await t.wait(0.1)`); assert.match(out[0], /image: 'card_one'/); const m = await sharp(path.join(dir, 'assets/card_one.jpg')).metadata(); assert.deepEqual([m.width, m.height], [320, 180]); assert.equal(s.page.viewportSize().width, 1280); await s.close()
})
test('a picture of a game that runs on is taken soon: it waits for what is under way and for the newest behind that, not until nothing comes any more', async () => {
  // What lays pictures onto the page (flat.js), with a make-believe card: each picture is there when the game has drawn three more, so one is always on its way.
  const tick = () => new Promise((r) => setImmediate(r)), code = fs.readFileSync(path.join(ROOT, 'tools/flat.js'), 'utf8'), shown = [], window = {}; let drawn = 0, due = []
  class Canvas { width = 4; height = 2; getContext() { return { putImageData: (im) => shown.push(new Uint32Array(im.data.buffer)[0] & 0xffffff) } } toDataURL() { return '' } }
  class Picture { constructor(width, height) { Object.assign(this, { width, height, data: new Uint8ClampedArray(width * height * 4) }) } }
  const buffer = ({ size }) => { const all = new Uint32Array(size / 4); return { take: () => { all[0] = drawn }, mapAsync: () => new Promise((there) => due.push({ at: drawn + 3, there })), getMappedRange: () => all.buffer, unmap() {}, destroy() {} } }
  const device = { createTexture: ({ size: [width, height], format }) => ({ width, height, format, destroy() {} }), createBuffer: buffer, createCommandEncoder: () => ({ copyTextureToBuffer: (_, to) => to.buffer.take(), finish() {} }), queue: { submit() {} } }
  new Function('window', 'navigator', 'HTMLCanvasElement', 'ImageData', 'document', 'GPUTextureUsage', 'GPUBufferUsage', 'GPUMapMode', code)(window, { gpu: {} }, Canvas, Picture, { images: [] }, {}, {}, {})
  const c = new Canvas().getContext('webgpu'); c.configure({ device, format: 'rgba8unorm' }); const draw = async () => { drawn++; c.getCurrentTexture(); await tick(); due = due.filter((x) => x.at > drawn || x.there()); await tick() }
  for (let i = 0; i < 20; i++) await draw(); const at = drawn; let back = 0; void window.__flat().then(() => { back = drawn }); while (!back && drawn < at + 200) await draw()
  assert.ok(back && back - at < 12, `it came back ${back ? `after ${back - at} pictures` : 'never'}`); assert.ok(shown.at(-1) >= at, `picture ${shown.at(-1)} is older than ${at}`)
})
test('sheets: as few as can be read, upright pictures beside wide ones', async () => {
  const pic = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#88a' } }).png().toBuffer(), wide = await pic(640, 360), tall = await pic(195, 422), file = path.join(make(''), 's.jpg'), of = (x, k) => Array.from({ length: k }, (_, i) => ({ png: x, label: `${i}` }))
  assert.equal((await sheets([...of(wide, 12), ...of(tall, 3)], file)).length, 1); const many = await sheets(of(wide, 60), file); assert.ok(many.length > 1 && many.length < 4); for (const f of many) assert.ok((await sharp(f).metadata()).height <= 1500)
  for (const [w, n] of [[1100, 2], [1200, 3], [1500, 2]]) await sheets(of(await pic(w, 400), n), file) // a picture alone in its row once came out a pixel wider than the sheet
  const [three] = await sheets([await pic(1524, 957), await pic(1524, 462), await pic(1524, 462)].map((png, i) => ({ png, label: `three play, ${i}` })), file, { columns: 2 }); assert.equal((await sharp(three).metadata()).width, 1160)
})
test('balance adds up what the explorer found', () => {
  const foe = (met, beaten, seconds, taken) => ({ met, beaten, seconds, dealt: 0, taken }), out = balance([{ end: 'won', seconds: 60, foes: { goblin: foe(4, 4, 20, 8) } }, { end: 'lost', seconds: 30, killedBy: 'orc', foes: { goblin: foe(2, 1, 10, 4), orc: foe(1, 0, 12, 40) } }]).join('\n')
  assert.match(out, /2 runs: 1 won, 1 lost; a win takes 60 s/); assert.match(out, /orc +1 +0% +12\.0 +40\.0 +1/); assert.match(out, /goblin +6 +83% +5\.0 +2\.0 +0/); assert.ok(out.indexOf('orc') < out.indexOf('goblin'), 'the most dangerous first')
})
test('--auto plays games of building with a careful, a casual and a clumsy builder on every difficulty, and says when the first level is too hard', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Siege', controls: { pointer: true }, menu: { options: { difficulty: ['Easy', 'Hard'] } }, play(g) { g.board({ size: [20, 12], paths: [[[-11, -3], [0, 3], [11, -2]]], plots: 5, sights: [], plants: 0 }); g.builder({ kinds: { archer: {}, cannon: {} } }); g.siege({ waves: ['4 grunt', '6 grunt'], calm: 3 }) } })\n`)
  const r = await geco('play', dir, '--auto'); for (const w of ['Easy · plain', 'Easy · casual', 'Easy · clumsy', 'Hard · plain', 'Hard · casual', 'Hard · clumsy']) assert.ok(r.out.includes(w), r.out); assert.match(r.out, /won +Easy · clumsy.*wave 2 of 2, \d+ of 30 lives/); assert.match(r.out, /foe +came +beaten +lives lost/); assert.match(r.out, /Grunt +60 /)
  const run = (clumsy, level, end) => ({ end, clumsy, level, stage: 1, seconds: 60, foes: {} }); assert.match(balance([run(false, 'easy', 'won'), run(true, 'easy', 'lost')]).join('\n'), /Too hard: the clumsy builder loses/); assert.doesNotMatch(balance([run(false, 'easy', 'won'), run(true, 'easy', 'won'), run(true, 'hard', 'lost')]).join('\n'), /Too/)
  const of = (stage, clumsy, lives) => ({ ...run(clumsy, 'normal', lives ? 'won' : 'lost'), stage, lives, of: 10 }), says = (...l) => balance(l).join('\n'); assert.match(says(of('a', true, 7), of('a', false, 9), of('b', false, 3)), /^Fits/); assert.match(says(of('a', true, 10), of('a', false, 10)), /Too easy: even the clumsy.*hp: 1\.2/); assert.match(says(of('a', true, 8), of('a', false, 9), of('b', false, 0), of('c', false, 0)), /Too hard: jump from level 1 to 2.*more gold/)
})
test('find: a leading word sets the kind; a reader that stops early is no error', async () => {
  assert.match((await geco('find', 'icon', 'bell,', 'bone,', 'sound', 'door', 'creak')).out, /^bell: icon bell[\s\S]*^bone: icon bone[\s\S]*^door creak: sfx door_creak/m); assert.match((await geco('find', 'icon', 'zzzz')).out, /no icon for "zzzz"/)
  const out = await new Promise((res) => { const p = spawn('bash', ['-c', `"${process.execPath}" tools/cli.mjs find wood --max 400 | head -1`], { cwd: ROOT }); let s = ''; p.stdout.on('data', (d) => { s += d }); p.stderr.on('data', (d) => { s += d }); p.on('close', () => res(s)) }); assert.equal(out.trim().split('\n').length, 1, out)
})
test('find: what has only a part of the word in its name is not passed off as the thing', async () => {
  const { out } = await geco('find', 'lighthouse,', 'windmill,', 'rowing', 'boat'); assert.match(out, /^lighthouse: icon lighthouse, nothing else by that name; near it: .*low_traffic_light/m); assert.match(out, /^windmill: model windmill/m); assert.match(out, /^rowing boat: nothing by that name; near it: .*real_boat/m); assert.match((await geco('find', 'lighthouse')).out, /^Nothing goes by the name "lighthouse"[\s\S]*docs models/)
})
test('type errors name the right word, also of the other list, and new lines wait with their recording until there are none', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'T', cast: { Ann: 'nova' }, play(g) {\n  g.floor({ pos: [0, 1, 0] })\n  g.creature({ kind: 'fox', speed: 3 }, { pos: [0, 0] })\n  g.model('barrel').put({ pos: [1, 2] })\n  g.hud.goal(() => 'Go')\n  void g.say('Ann', 'This line is new and nobody has it.')\n} })\n`), said = (await typecheck(findGame(dir))).join('\n')
  assert.match(said, /"pos" is no option here[^\n]*\n  Fix: Here it is at: Middle/); assert.match(said, /"speed" is no option here[^\n]*\n  Fix: speed belongs to the second list, beside pos/); assert.doesNotMatch(said, /Did you mean to write/); assert.match(said, /g\.prop\('barrel', \{ pos/); assert.match(said, /what is counted goes behind them/)
  const { out } = await geco('play', dir, 't.log(1)'); assert.match(out, /type errors[\s\S]*1 new line is recorded as soon as the types are right/); assert.doesNotMatch(out, /Recording/)
})
test('a type error tells how the call goes, which words there are, what an option is for and where a name comes from', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'T', look: 'western', play(g) {\n  g.hud.timer(120, () => {})\n  g.hud.count('eggs', 'Eggs', { icon: 'egg' })\n  g.sky({ time: 7, haze: 'thick' }); g.sky({ fog: 1 })\n  const at = vec(1, 0, 2), seen = g.spot({ r: 9 }); for (const x of g.scatter('oak', { count: 3 })) x.remove()\n  g.shake(1, 2, 3, 4); g.camera.wobble(at, seen)\n  const own = (n: number) => n; own('a')\n} })\n`), l = await typecheck(findGame(dir)), of = (n) => l.filter((x) => x.includes(`main.ts:${n}:`)).join('\n')
  assert.match(of(2), /Fix: There are: .*candy.*storybook/); assert.match(of(3), /Fix: g\.hud\.timer\(id: string, o\?: number \| \{ [^}]*from[^}]*\}\)\. A clock/); assert.match(of(4), /Fix: g\.hud\.count\(id: string/); assert.match(of(5), /'string' is not assignable to type 'number'\.\n  Fix: haze: /); assert.match(of(5), /"fog" is no option here[^\n]*\n  Fix: Here it is haze/); assert.match(of(6), /import \{ vec \} from 'geco'/); assert.match(of(6), /world\.random\(/); assert.match(of(6), /It is no list\. Scatter has: /); assert.match(of(7), /Fix: g\.shake\(/); assert.match(of(7), /'wobble'[^\n]*\n  Fix: (Did you mean|CameraRig has|See what there is)/)
  const long = make(`import { game } from 'geco'\ngame({ title: 'T', play(g) {\n  g.sphere({}); g.sphere({}); ${'g.plane({ size: 9 }); '.repeat(9)}g.cube({})\n} })\n`), out = await typecheck(findGame(long)); assert.equal(out.length, 2); assert.match(out[0], /main\.ts:3:5, 3:19  Property 'sphere'/, 'the same mistake twice is told once'); assert.match(out[1], /\n    … .*g\.cube\(\{\}\)$/, 'a long line is shown where it is wrong')
  const first = await geco('check', long); assert.equal(first.code, 1); assert.match(first.out, /2 type errors:[\s\S]*NOT READY: the game was not run/); assert.doesNotMatch(first.out, /Played/)
  assert.match(of(8), /not assignable to parameter of type 'number'/); assert.doesNotMatch(of(8), /Fix/, 'a function of the game itself is known to whoever wrote it')
})
test('a script that asks for no picture is played without drawing where the processor would have to draw, and finds people by their name', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'T', controls: ['interact'], play(g) { g.plane({ size: 40, mat: 'olive' }); g.character('ranger_f', { control: true }); const ann = g.character('villager_f_1', { name: 'Ann', pos: [0, 9] }); g.use(ann, { label: 'Talk', run: () => { g.state.met = true } }) } })\n`), soft = (await browser()).gpu === 'software'
  const { out, code } = await geco('play', dir, "await t.use('Ann'); t.expect(g.state.met); t.log('met', t.hero.dist(g.all('player')[0]))"); assert.equal(code, 0, out); assert.match(out, /met 0/); if (soft) assert.match(out, /Nothing was drawn/); assert.match((await geco('play', dir, "await t.goTo('Bob')")).out, /nothing has that tag or name\.\n\s+Fix: Tags in use: .*Names: Ann\./)
})
test('two people at one machine: a script seats them and steers either', async () => {
  const s = await open(make(`import { game } from 'geco'\ngame({ title: 'Two', controls: ['jump'], players: { max: 4, bots: true, split: true }, play(g) { g.plane({ size: [40, 0, 40], mat: 'olive' }); for (const p of g.players) g.character('ranger_f', { pos: [p.index * 2, 0], control: p }) } })\n`))
  assert.equal(await s.page.evaluate(() => window.__geco.g.players[1].name), 'CPU 1')
  const out = await run(s, `const who = () => g.players.map((p) => p.name + (p.bot ? '' : '!')).join(' '), at = () => t.hero.pos.z
    await t.start('play', { players: 2 }); t.log(who()); t.who = 1; const z = at(); t.move(0, 1); await t.wait(1); t.log(at() - z > 1); t.who = 0; t.log(Math.abs(at()) < 0.5); await t.start('play', { players: 1 }); t.log(who())`)
  assert.deepEqual(out, ['Player 1! Player 2! CPU 1 CPU 2', 'true', 'true', 'Player 1! CPU 1 CPU 2 CPU 3'])
  assert.match((await s.pilot(await compile('await t.start("play", { players: 7 })', 'x.js'))).error.message, /players: 7 is not possible, 4 can play/); await s.close()
})
test('wrong scenes, levels, options and flags are named', async () => {
  const dir = make(LEVELS, DATA), s = await open(dir), stop = async (src, o) => (await s.pilot(await compile(src, 'x.js'), o)).error
  assert.match((await stop("await t.start('shpo')")).message, /no scene called "shpo"[\s\S]*Did you mean "shop"/); assert.match((await stop('t.who = 1; t.hero')).message, /only one person plays/)
  await run(s, "await t.start('play', { level: 'three', pace: 'Medium' })"); const said = (await s.problems()).map((p) => p.text).join('\n'); assert.match(said, /no level "three"[\s\S]*one, two/); assert.match(said, /option pace cannot be "Medium"[\s\S]*Slow, Fast/)
  const slow = await stop('const never = () => false\nawait t.until(never, 1e7)', { limit: 1 }); assert.match(slow.message, /still running after \d+ sec/); assert.match(slow.script, /^x\.js:2/); await s.close()
  assert.match((await geco('play', dir, 't.log(1)', '--devices', 'phone')).out, /no --devices[\s\S]*Did you mean --device\?/); assert.match((await geco('play', dir, 't.log(1)', '--limit', 'long')).out, /--limit long is not a number/); assert.match((await geco('tour', dir, '--device')).out, /--device needs a value/)
})
test('a command that is told to end does, and its browser with it: agents give their commands a time limit', { skip: process.platform === 'win32' }, async () => {
  const p = spawn(process.execPath, ['tools/cli.mjs', 'play', make(LEVELS, DATA), 'await new Promise(() => {})', '--quality', 'low'], { cwd: ROOT, stdio: 'ignore' }), over = new Promise((r) => p.on('exit', (code, by) => r(code ?? by))), soon = (ms, x) => new Promise((r) => setTimeout(() => r(x), ms))
  const below = () => { const all = execFileSync('ps', ['-eo', 'pid=,ppid=']).toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)), own = new Set([p.pid]); for (let i = 0; i < 6; i++) for (const [a, b] of all) if (own.has(b)) own.add(a); own.delete(p.pid); return [...own] }
  for (let i = 0; i < 900 && below().length < 5; i++) await soon(100); const kids = below(); assert.ok(kids.length >= 5, 'a browser is open'); p.kill('SIGTERM')
  assert.equal(await Promise.race([over, soon(15000, 'still there')]), 143); await soon(1500); const left = execFileSync('ps', ['-eo', 'pid=,stat=,args=']).toString().split('\n').map((l) => l.trim()).filter((l) => kids.includes(parseInt(l)) && /chrom|headless/i.test(l) && !/^\d+\s+Z/.test(l) /* ended, but not yet cleared away */); assert.deepEqual(left, [])
})
test('all runs of a user see each other\'s open games, also from boxes that count their processes by themselves', async () => {
  const { DIR, open: games } = await import('../tools/room.mjs'), file = path.join(DIR, `7-test${process.pid}-1.json`), there = () => games().some((p) => p.run === `test${process.pid}`); fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); 
  const own = fs.mkdtempSync(path.join(ROOT, '.cache', 'tmp-')); dirs.push(own); if (process.platform !== 'win32') assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', `console.log((await import(${JSON.stringify(path.join(ROOT, 'tools/room.mjs'))})).DIR)`], { env: { ...process.env, TMPDIR: own } }).toString().trim(), DIR, 'a temp folder of its own does not hide a run')
  fs.writeFileSync(file, JSON.stringify({ pid: 7, ns: 'another box', run: `test${process.pid}`, at: Date.now(), games: 1, ram: 1, card: 0 })); assert.ok(there(), 'it counts as long as it gives signs of life')
  const long = new Date(Date.now() - 60000); fs.utimesSync(file, long, long); assert.ok(!there(), 'and no longer'); assert.ok(!fs.existsSync(file))
})
test('a program is written in plain letters, or each of its millions would take two bytes: texts, patterns and marks stay what they were, and every error still names its place', async () => {
  const { esbuild: build } = await import('../tools/bundle.mjs'), code = `const tag = (l, ...x) => l.join('|') + x, one = 'é — ü', two = \`Größe \${one}\`, three = tag\`Straße \${2} ñ\`
globalThis.said = [one, two, three, /[ä-ü]+/.exec('xyäöü')[0], /^[^😀]$/u.test('😀'), /^.$/u.test('😀'), /\\u00e9|–/.source.length, 'a–b'.replace(/–/, '-'), /[\\“\\”]+/.exec('a“”\\\\')[0], /\\\\“/.test('\\\\“'), /\\–\\é/.exec('–é').index, tag\`\\ü\`] // – nobody reads this
globalThis.where = /ß/.test('ß') && (() => { throw new Error('here') })`
  const run = ({ js }) => { const g = {}; new Function('globalThis', js)(g); return g }, out = await build({ stdin: { contents: code, sourcefile: 'a.js' }, bundle: true, minify: true, sourcemap: 'external', outfile: 'x.js', write: false, charset: 'ascii' }), was = { js: out.outputFiles.find((f) => f.path.endsWith('.js')).text, map: out.outputFiles.find((f) => f.path.endsWith('.map')).text }, now = plainLetters(was)
  assert.match(was.js, /[^\x00-\x7f]/, 'esbuild has learnt it itself'); assert.doesNotMatch(now.js, /[^\x00-\x7f]/); const a = run(was), b = run(now); assert.deepEqual(b.said.with(6, 0), a.said.with(6, 0)); assert.equal(b.said[1], 'Größe é — ü'); assert.equal(b.said[4], false); assert.deepEqual(b.said.slice(8), ['“”', true, 0, 'ü'])
  const raw = { js: 'x = String.raw`Größe`', map: was.map }; assert.equal(plainLetters(raw), raw, 'what is handed on as it is written stays so')
  const { SourceMap } = await import('node:module'), spots = (x) => { const m = new SourceMap(JSON.parse(x.map)), l = []; for (const w of ['throw', 'said', 'where', 'replace']) { const lines = x.js.split('\n'), row = lines.findIndex((t) => t.includes(w)), e = m.findEntry(row, lines[row].indexOf(w)); l.push([w, e.originalLine, e.originalColumn]) } return l }; assert.deepEqual(spots(now), spots(was))
})

test('whoever has something built calls the one who counts: a helper of esbuild that is stopped in the middle of a build never answers', () => {
  const past = ['tools', 'tests'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.m?js$/.test(f) && f !== 'bundle.mjs').map((f) => path.join(d, f))).filter((f) => /(import (?!\{ buildSync \})[^\n]* from|import\()\s*'esbuild'/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')))
  assert.deepEqual(past.filter((f) => f !== path.join('tests', 'tools.test.mjs')), [], 'Fix: import { esbuild } from tools/bundle.mjs')
})
test('what is packed in pieces comes out as it went in, is as small as in one go, and is the same each time', async () => {
  const M = 2 ** 20, words = Buffer.alloc(3.3 * M); let x = 7; for (let i = 0; i < words.length; i++) { x = Math.imul(x, 1103515245) + 12345 >>> 0; words[i] = i % 97 < 60 ? 97 + (i * 7 % 26) : 97 + (x >>> 16) % 26 }
  for (const n of [0, 1, M - 1, M, M + 1, 2 * M, words.length]) { const b = words.subarray(0, n), z = await gzip(b); assert.ok(gunzipSync(z).equals(b), `${n} bytes`); assert.ok(z.length < gzipSync(b, { level: 9 }).length * 1.002 + 64, `${n}: ${z.length}`); assert.ok(z.equals(await gzip(b))) }
  assert.equal(gunzipSync(await gzip('läuft'.repeat(3e5))).toString(), 'läuft'.repeat(3e5))
})
