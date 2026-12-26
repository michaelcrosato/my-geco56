// The commands that open many pages and take many pictures: play, tour, check, build. (The others: tools.test.mjs.)
import test from './part.mjs'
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
test('a stopped script tells its own line and the line of the game', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Stops', play(g) {\n  g.state.go = (x) => {\n    return x.deep.down\n  }\n  g.state.spin = () => { for (;;) g.range(0, 1) }\n} })\n`), s = await open(dir), stop = async (src, o) => (await s.pilot(await compile(src, 'x.js'), o)).error
  const a = await stop('const n = 1\nawait t.wait(0.1)\ng.state.go({})'); assert.match(a.script, /^x\.js:3 {2}g\.state\.go/); assert.match(a.game, /main\.ts:4 {2}return x\.deep\.down/)
  assert.match((await stop('await t.wait(0.1)\nawait t.goTo("chest")')).script, /^x\.js:2/); assert.match((await stop('t.fly()')).message, /t\.fly\(\): there is no such method\. t has: .*goTo/)
  const late = await stop('t.click("Play")\nawait t.wait(0.5)'); assert.match(late.message, /no such button[\s\S]*scene "play"; the title is one step away: await t\.start\('title'\)[\s\S]*Is an await missing/); assert.match(late.script, /^x\.js:1/)
  assert.match((await stop('await t.tap("nobody")')).message, /nothing has that tag/); assert.match((await stop('await t.tap([0, 900, 0])')).message, /outside the picture/)
  const loop = await stop('await t.wait(0.1)\ng.after(0.1, g.state.spin); await t.wait(1)', { limit: 1 }); assert.match(loop.message, /endless loop/); assert.match(loop.script, /main\.ts:6/); await s.close()
})
test('tour shows the loading screen, the title, the panels, every level, a full display, pause, win and lose', async () => {
  const dir = make(LEVELS.replace('g.state.goal = GOAL;', "g.state.goal = GOAL; g.hud.goal('Walk to the north');") /* only what has a display of its own is seen with a full one */, DATA), { out, code } = await geco('tour', dir, '--quality', 'low'); assert.equal(code, 0, out); assert.match(out, /14 pictures/, out); assert.match(out, /Not shown: scene shop/); assert.ok(await pictures(path.join(dir, 'dist/shots/tour.jpg')) > 5e5)
})
test('build proves the file: offline, with a real click, keys and a finger, after the film it begins with', async () => {
  const dir = make(LEVELS.replace('p.far &&', '30 &&').replace("hero.on('death'", "void g.cutscene(async () => { await g.say('Ada', 'Long ago.'); await g.wait(40) }); hero.on('death'"), DATA), file = path.join(dir, 'out', 'game.html'), { out, code } = await geco('build', dir, '--out', file); assert.equal(code, 0, out)
  assert.match(out, /Opened offline \(computer\): title after [\d.]+ s, .*no errors, no requests\. Play clicked, the opening film passed, W and D moved the player \d/); assert.match(out, /\(phone\).*Play tapped, the opening film passed, the stick moved the player \d/); assert.ok(fs.existsSync(path.join(dir, 'dist/shots/build.jpg')))
})
test('--each levels: every level, every mode without levels, each in its own scene; seeds as a range', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Modes', menu: { levels: ['one', { id: 'two', scene: 'cave' }], modes: ['story', { id: 'endless', levels: false }, { id: 'race', levels: 2, scene: 'track' }] }, play(g) { g.plane({ size: 9 }) }, scenes: { cave(g) { g.plane({ size: 9 }) }, track(g) { g.plane({ size: 9 }) } } })\n`)
  const { out, code } = await geco('play', dir, "t.log(g.sceneName, g.sceneParams.mode, g.sceneParams.level)", '--each', 'levels', '--quality', 'low'); assert.equal(code, 0, out)
  for (const x of ['play story one', 'cave story two', 'play endless ', 'track race 1', 'track race 2']) assert.ok(out.includes(`     ${x}\n`), `${x} in\n${out}`)
  const seeds = (await geco('play', dir, "t.log('the same words from every run, which are long enough to be worth it')", '--seeds', '1-3', '--quality', 'low')).out; assert.match(seeds, /3 of 3/); assert.equal(seeds.match(/the same words/g).length, 1); assert.equal(seeds.match(/as in seed 1/g).length, 2)
})
test('a game that was busy with something long goes on after the tools looked where it is', async () => {
  const s = await open(make(LEVELS, DATA), { sees: false }), long = s.page.evaluate(() => 3n ** 450000000n > 5n); await new Promise((r) => setTimeout(r, 200)); await s.whereStuck(undefined, false) // the browser can stop the page only after the long sum
  assert.equal(await Promise.race([long.then(() => s.page.evaluate(() => 'answers')), new Promise((r) => setTimeout(() => r('held for ever'), 60000).unref())]), 'answers'); await s.close()
})
test('check names every name that nobody knows, before the game stumbles over the first', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'Names', play(g) {\n  g.plane({ size: 20 }); if (g.time > 99) { g.prop('barrle', { pos: [1, 1] }); g.sfx('jmup'); g.fx('explosoin', [0, 0]); g.pickup({ pos: [2, 0], model: 'lantern', get: () => {} }) }\n  g.sfx('jump'); g.fx('hearts', [0, 0]); if (g.time > 99) g.win()\n} })\n`), { out } = await geco('check', dir)
  assert.match(out, /Unknown names, 4/); assert.match(out, /g\.pickup\(\{ model: 'lantern' \}\).*close: .*lantern_/); assert.match(out, /g\.prop\('barrle'\) {2}\S+main\.ts:3 {2}close: barrel/); assert.match(out, /g\.sfx\('jmup'\)/); assert.match(out, /g\.fx\('explosoin'\).*explosion/); assert.ok(!/'jump'|'hearts'/.test(out), out)
})
