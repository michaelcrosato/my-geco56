// The commands agents work with: many plays at once, tests, tour, the proof of the shipped file, and what they say when something is wrong.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import sharp from 'sharp'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { closeBrowser } from '../tools/browser.mjs'
import { compile, openPlay } from '../tools/session.mjs'
import { balance } from '../tools/play.mjs'
import { faint, sheets } from '../tools/sheet.mjs'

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

test('play: scripts times params times devices, one line for each, every picture on one sheet', async () => {
  const dir = make(LEVELS, { ...DATA, 'a.js': "t.log('far', g.state.far, t.arg.level, g.state.pace); await t.shot('here')", 'b.js': "t.move(0, 1)\nawait t.wait(0.2)\nif (t.arg.level === 'two') g.state.nothing.at = 1" })
  const { out, code } = await geco('play', dir, path.join(dir, 'a.js'), path.join(dir, 'b.js'), '--each', '[{"level":"one","pace":"Fast"},{"level":"two"}]', '--device', 'desktop,portrait', '--quality', 'low', '--name', 'many')
  assert.equal(code, 1); assert.match(out, /ok {3}a\.js · level one, pace Fast · desktop/); assert.match(out, /far 3 one Fast/); assert.match(out, /far 6 two Slow/); assert.match(out, /6 of 8 runs finished/)
  assert.match(out, /STOP b\.js · level two · portrait/); assert.match(out, /stopped at b\.js:3 {2}if \(t\.arg\.level/); assert.ok(await pictures(path.join(dir, 'dist/shots/many.jpg')) > 3e5)
})
test('play names what is wrong before it starts: types, a missing file, broken JSON; and leaves no old picture', async () => {
  const dir = make(LEVELS.replace('hp: 10', "hp: 'ten'"), DATA), old = path.join(dir, 'dist/shots/play.jpg'); fs.mkdirSync(path.dirname(old), { recursive: true }); fs.writeFileSync(old, 'old')
  assert.match((await geco('play', dir, 'nowhere.js')).out, /There is no script file nowhere\.js/); assert.ok(!fs.existsSync(old), 'the picture of an earlier run is gone')
  assert.match((await geco('play', dir, 't.log(1)', '--each', '{level:1}')).out, /--each is not JSON[\s\S]*Example/)
  const { out } = await geco('play', dir, 't.log("ran")', '--quality', 'low'); assert.match(out, /1 type error:[\s\S]*main\.ts:4[\s\S]*ran/)
})
test('a stopped script tells its own line and the line of the game', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Stops', play(g) {\n  g.state.go = (x) => {\n    return x.deep.down\n  }\n  g.state.spin = () => { for (;;) g.range(0, 1) }\n} })\n`), s = await open(dir), stop = async (src, o) => (await s.pilot(await compile(src, 'x.js'), o)).error
  const a = await stop('const n = 1\nawait t.wait(0.1)\ng.state.go({})'); assert.match(a.script, /^x\.js:3 {2}g\.state\.go/); assert.match(a.game, /main\.ts:4 {2}return x\.deep\.down/)
  assert.match((await stop('await t.wait(0.1)\nawait t.goTo("chest")')).script, /^x\.js:2/); assert.match((await stop('t.fly()')).message, /t\.fly\(\): there is no such method\. t has: .*goTo/)
  const late = await stop('t.click("Play")\nawait t.wait(0.5)'); assert.match(late.message, /no such button[\s\S]*scene "play"; the title is one step away: await t\.start\('title'\)[\s\S]*Is an await missing/); assert.match(late.script, /^x\.js:1/)
  assert.match((await stop('await t.tap("nobody")')).message, /nothing has that tag/); assert.match((await stop('await t.tap([0, 900, 0])')).message, /outside the picture/)
  const loop = await stop('await t.wait(0.1)\ng.after(0.1, g.state.spin); await t.wait(1)', { limit: 1 }); assert.match(loop.message, /endless loop/); assert.match(loop.script, /main\.ts:6/); await s.close()
})
test('a level started by a script counts like one from the menu', async () => {
  const s = await open(make(LEVELS, DATA)); const out = await run(s, `await t.start('play', { level: 'one', pace: 'Fast' }); t.move(0, 1); await t.until(() => g.over, 20); await t.wait(2); t.equal(g.save.$won.one.stars, 2); t.equal(g.option('pace'), 'Fast')
    await t.click('Next'); await t.wait(1); t.equal(g.state.far, 6); await t.start('title'); await t.wait(0.3); await t.click('Play'); await t.wait(0.3)
    t.log(document.querySelectorAll('.ui-card.off').length)`); assert.deepEqual(out, ['0'], 'the second level is open'); await s.close()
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
  const name = `zz-tools-${process.pid}`; dirs.push(path.join(ROOT, 'games', name)); assert.equal((await geco('new', name)).code, 0); const text = fs.readFileSync(path.join(ROOT, 'games', name, 'tests/play.ts'), 'utf8'); assert.ok(!/ember|beacon/.test(text)); const { out, code } = await geco('test', name); assert.equal(code, 0, out)
})
test('the audit: lists that scroll are fine, cut touch labels and faint texts are not', async () => {
  const s = await open(make(`import { game } from 'geco'\ngame({ title: 'Looks', controls: { jump: { label: 'Dash through' }, dash: { label: 'Transmogrification' } }, play(g) { g.plane({ size: [40, 0, 40], mat: '#ffffff' })
    const p = document.createElement('div'); p.style.cssText = 'position:absolute;left:300px;top:40px;width:200px;height:60px;overflow:auto;font-size:16px;background:#fff;color:#000;z-index:9'; p.innerHTML = Array.from({ length: 30 }, (_, i) => '<p>Line ' + i + '</p>').join(''); g.root.append(p)
    const q = (text, css) => { const e = document.createElement('div'); e.textContent = text; e.style.cssText = 'position:absolute;left:300px;font-size:18px;z-index:9;background:#fff;' + css; g.root.append(e) }
    q('Hardly there', 'top:120px;color:#ddd'); q('Clear', 'top:150px;color:#222'); q('Outlined', 'top:180px;color:#fff;text-shadow:0 0 3px #000'); q('Locked', 'top:210px;color:#ddd'); g.root.lastElementChild.className = 'off' } })\n`), { device: 'phone' })
  await run(s, 'await t.wait(0.5)'); const a = await s.page.evaluate(() => window.__gecoAudit()), f = await faint(s.page); assert.deepEqual(a.out.filter((x) => /Line/.test(x)), []); assert.ok(a.out.some((x) => /Transmogrification.*touch button|touch button.*Transmogrification/.test(x)), a.out.join('\n')); assert.ok(!a.out.some((x) => /Dash through/.test(x)))
  assert.deepEqual(f.map((x) => x.text), ['Hardly there']); assert.equal(await s.page.evaluate(() => getComputedStyle([...document.querySelectorAll('#geco div')].find((e) => e.textContent === 'Clear')).color), 'rgb(34, 34, 34)', 'the texts are back'); await s.close()
})
test('t.picture saves a card for the menus', async () => {
  const dir = make(LEVELS, DATA), s = await open(dir); const out = await run(s, `await t.wait(0.2); await t.picture('card_one', { size: [320, 180] }); await t.wait(0.1)`); assert.match(out[0], /image: 'card_one'/); const m = await sharp(path.join(dir, 'assets/card_one.jpg')).metadata(); assert.deepEqual([m.width, m.height], [320, 180]); assert.equal(s.page.viewportSize().width, 1280); await s.close()
})
test('tour shows the title, the panels, every level, pause, win and lose', async () => {
  const dir = make(LEVELS, DATA), { out, code } = await geco('tour', dir, '--quality', 'low'); assert.equal(code, 0, out); assert.match(out, /11 pictures/, out); assert.match(out, /Not shown: scene shop/); assert.ok(await pictures(path.join(dir, 'dist/shots/tour.jpg')) > 5e5)
})
test('build proves the file: offline, with a real click, keys and a finger', async () => {
  const dir = make(LEVELS.replace('p.far &&', '30 &&'), DATA), file = path.join(dir, 'out', 'game.html'), { out, code } = await geco('build', dir, '--out', file); assert.equal(code, 0, out)
  assert.match(out, /Opened offline \(computer\): title after [\d.]+ s, .*no errors, no requests\. Play clicked, W and D moved the player \d/); assert.match(out, /\(phone\).*Play tapped, the stick moved the player \d/); assert.ok(fs.existsSync(path.join(dir, 'dist/shots/build.jpg')))
})
test('sheets: as few as can be read, upright pictures beside wide ones', async () => {
  const pic = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#88a' } }).png().toBuffer(), wide = await pic(640, 360), tall = await pic(195, 422), file = path.join(make(''), 's.jpg'), of = (x, k) => Array.from({ length: k }, (_, i) => ({ png: x, label: `${i}` }))
  assert.equal((await sheets([...of(wide, 12), ...of(tall, 3)], file)).length, 1); const many = await sheets(of(wide, 60), file); assert.ok(many.length > 1 && many.length < 4); for (const f of many) assert.ok((await sharp(f).metadata()).height <= 1500)
})
test('balance adds up what the explorer found', () => {
  const foe = (met, beaten, seconds, taken) => ({ met, beaten, seconds, dealt: 0, taken }), out = balance([{ end: 'won', seconds: 60, foes: { goblin: foe(4, 4, 20, 8) } }, { end: 'lost', seconds: 30, killedBy: 'orc', foes: { goblin: foe(2, 1, 10, 4), orc: foe(1, 0, 12, 40) } }]).join('\n')
  assert.match(out, /2 runs: 1 won, 1 lost; a win takes 60 s/); assert.match(out, /orc +1 +0% +12\.0 +40\.0 +1/); assert.match(out, /goblin +6 +83% +5\.0 +2\.0 +0/); assert.ok(out.indexOf('orc') < out.indexOf('goblin'), 'the most dangerous first')
})
test('find: a leading word sets the kind; a reader that stops early is no error', async () => {
  assert.match((await geco('find', 'icon', 'bell,', 'bone,', 'sound', 'door', 'creak')).out, /^bell: icon bell[\s\S]*^bone: icon bone[\s\S]*^door creak: sfx door_creak/m); assert.match((await geco('find', 'icon', 'zzzz')).out, /no icon for "zzzz"/)
  const out = await new Promise((res) => { const p = spawn('bash', ['-c', `"${process.execPath}" tools/cli.mjs find wood --max 400 | head -1`], { cwd: ROOT }); let s = ''; p.stdout.on('data', (d) => { s += d }); p.stderr.on('data', (d) => { s += d }); p.on('close', () => res(s)) }); assert.equal(out.trim().split('\n').length, 1, out)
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
  const slow = await stop('await t.wait(0.1)\nawait t.until(() => false, 1e7)', { limit: 1 }); assert.match(slow.message, /still running after \d+ sec/); assert.match(slow.script, /^x\.js:2/); await s.close()
  assert.match((await geco('play', dir, 't.log(1)', '--devices', 'phone')).out, /no --devices[\s\S]*Did you mean --device\?/); assert.match((await geco('play', dir, 't.log(1)', '--limit', 'long')).out, /--limit long is not a number/); assert.match((await geco('tour', dir, '--device')).out, /--device needs a value/)
})
test('--each levels: every level, every mode without levels, each in its own scene; seeds as a range', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Modes', menu: { levels: ['one', { id: 'two', scene: 'cave' }], modes: ['story', { id: 'endless', levels: false }, { id: 'race', levels: 2, scene: 'track' }] }, play(g) { g.plane({ size: 9 }) }, scenes: { cave(g) { g.plane({ size: 9 }) }, track(g) { g.plane({ size: 9 }) } } })\n`)
  const { out, code } = await geco('play', dir, "t.log(g.sceneName, g.sceneParams.mode, g.sceneParams.level)", '--each', 'levels', '--quality', 'low'); assert.equal(code, 0, out)
  for (const x of ['play story one', 'cave story two', 'play endless ', 'track race 1', 'track race 2']) assert.ok(out.includes(`     ${x}\n`), `${x} in\n${out}`)
  const seeds = (await geco('play', dir, "t.log('the same words from every run, which are long enough to be worth it')", '--seeds', '1-3', '--quality', 'low')).out; assert.match(seeds, /3 of 3/); assert.equal(seeds.match(/the same words/g).length, 1); assert.equal(seeds.match(/as in seed 1/g).length, 2)
})
test('check names every name that nobody knows, before the game stumbles over the first', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Names', play(g) {\n  g.plane({ size: 20 }); if (g.time > 99) { g.prop('barrle', { pos: [1, 1] }); g.sfx('jmup'); g.fx('explosoin', [0, 0]) }\n  g.sfx('jump'); g.fx('hearts', [0, 0]); if (g.time > 99) g.win()\n} })\n`), { out } = await geco('check', dir)
  assert.match(out, /Unknown names, 3/); assert.match(out, /g\.prop\('barrle'\) {2}\S+main\.ts:3 {2}close: barrel/); assert.match(out, /g\.sfx\('jmup'\)/); assert.match(out, /g\.fx\('explosoin'\).*explosion/); assert.ok(!/'jump'|'hearts'/.test(out), out)
})
