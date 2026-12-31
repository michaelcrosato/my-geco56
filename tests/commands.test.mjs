// What the commands say when they are used wrongly, or when the machine is at fault and not the game; and what they must not call good.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import sharp from 'sharp'
import { spawn } from 'node:child_process'
import { buildGame, findGame, ownAssets, ROOT, whole } from '../tools/build.mjs'
import { browser, candidates, closeBrowser, openGame, unwilling } from '../tools/browser.mjs'
import { unseenPlay } from '../tools/check.mjs'
import { plain } from '../tools/config.mjs'
import { refused } from '../tools/run.mjs'
import { openPlay, printProblems } from '../tools/session.mjs'

const dirs = []; let n = 0
test.after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
/** Writes a game into a folder of its own. */
function make(main, files = {}) { const dir = path.join(ROOT, '.cache', 'tests', `commands-${process.pid}-${++n}`); dirs.push(dir); for (const [f, text] of Object.entries({ 'main.ts': main, ...files })) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text) } return dir }
const geco = (...args) => new Promise((res) => { const p = spawn(process.execPath, ['tools/cli.mjs', ...args], { cwd: ROOT }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => res({ out, code })) })
const game = (play, config = '') => `import { game } from 'geco'\ngame({ title: 'Commands', ${config} play(g) {\n  g.plane({ size: 40 }); g.player.entity = g.box({ pos: [0, 1], name: 'hero' })\n${play}\n} })\n`

test('help is there whatever somebody types for it, and a word too many is named instead of dropped', async () => {
  for (const args of [['--help'], ['-h'], ['help'], [], ['check', '--help'], ['check', '-h']]) { const { out, code } = await geco(...args); assert.equal(code, 0, `${args}: ${out}`); assert.match(out, /\.\/geco new <name>[\s\S]*\.\/geco check <game/) }
  const wrong = async (...args) => { const { out, code } = await geco(...args); assert.equal(code, 1, out); assert.doesNotMatch(out, /\n {4}at /); return out }
  assert.match(await wrong('build', 'starter', 'mine.html'), /"mine\.html"[\s\S]*\.\/geco build starter --out mine\.html/); assert.match(await wrong('check', 'starter', 'kart'), /takes one game[\s\S]*\.\/geco check starter; \.\/geco check kart/)
  assert.match(await wrong('tour', 'starter', 'phone'), /--device phone/); assert.match(await wrong('test', 'starter', 'can', 'be', 'won'), /'can be won'/); assert.match(await wrong('new', 'My', 'Game'), /\.\/geco new my-game/)
  assert.match(await wrong('build', 'starter', '--out', 'game'), /without \.html[\s\S]*--out game\.html/)
})
test('what the system refuses is told as that and not as a fault of the game, and nothing half done stays', async () => {
  assert.match(refused({ code: 'ENOSPC' }), /^The disk is full[\s\S]*Fix: Make room/); assert.match(refused({ code: 'EROFS', path: path.join(process.cwd(), 'a/b.html') }), /^This may not be written \(a[\\/]b\.html\)/); assert.equal(refused(new Error('mine')), undefined); assert.match(refused(new Error('page.evaluate: Target crashed ')), /^A page died: this machine has run out of memory, or the game[\s\S]*Fix: Close other games/)
  const dir = make(''), file = path.join(dir, 'taken'); fs.mkdirSync(path.join(file, 'full'), { recursive: true }); assert.throws(() => whole(file, 'x'.repeat(1000))); assert.deepEqual(fs.readdirSync(dir).sort(), ['main.ts', 'taken'], 'half a file is gone again')
  const server = http.createServer(() => {}); await new Promise((r) => server.listen(0, r)); const { port } = server.address(), { out, code } = await geco('serve', 'starter', '--port', String(port)); server.close(); assert.equal(code, 1); assert.match(out, new RegExp(`^Port ${port} is taken\\.\\n {2}Fix: .*--port ${port + 1}`))
})
test('a browser that does not start says why, and what helps', () => {
  const log = (err) => `browserType.launch: Target page, context or browser has been closed\nBrowser logs:\n\n<launching> /x/chrome --headless\n<launched> pid=7\n[pid=7][err] ${err}\nCall log:\n`
  assert.match(unwilling(log('/x/chrome: error while loading shared libraries: libnss3.so: cannot open shared object file: No such file or directory')).join('\n'), /lacks what it needs: libnss3\.so[\s\S]*install-deps chromium/); assert.match(unwilling(log('/x/chrome: cannot execute binary file'))[0], /did not start: \/x\/chrome: cannot execute binary file/); assert.match(unwilling('EROFS: read-only file system')[0], /EROFS/)
})
test("the browser that ./setup has fetched is found on every system", () => {
  const dir = path.join(make(''), 'browsers'), was = process.env.PLAYWRIGHT_BROWSERS_PATH, all = ['chrome-linux64/chrome', 'chrome-linux-arm64/chrome', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-win64/chrome.exe', 'chrome-headless-shell-linux-arm64/chrome-headless-shell']
  for (const [i, f] of all.entries()) { const at = path.join(dir, `chromium-${i + 1}`, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, '') }
  process.env.PLAYWRIGHT_BROWSERS_PATH = dir; try { const found = candidates().filter((f) => f.startsWith(dir)); assert.equal(found.length, all.length, found.join('\n')) } finally { if (was === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH; else process.env.PLAYWRIGHT_BROWSERS_PATH = was }
})
test('a game that never begins says so at once, and why', async () => {
  const start = async (main) => { const s = await openGame(await buildGame(findGame(make(main))), { sees: false }), said = [s.state, ...(await s.problems()).map((p) => p.text)].join('\n'); await s.close(); return said }
  await assert.rejects(start("export const config = { title: 'Mine' }\n"), /main\.ts begins no game: it never calls game\(\)[\s\S]*import \{ game \} from 'geco'/)
  assert.match(await start("import { game } from 'geco'\nconst LEVELS: any = {}\nconst first = LEVELS.one.name\ngame({ title: first, play() {} })\n"), /^failed\nTypeError: Cannot read properties of undefined \(reading 'name'\)\n {2}At: .*main\.ts:3/)
  assert.match(await start("import { game, vec } from 'geco'\nexport const at = vec(1, 2, 3), begin = () => game({ title: 'Later', play() {} })\n"), /^Nobody has called game\(\)[\s\S]*Fix:/)
})
test('what breaks while nobody plays, in a later round or in another level is an error, and tells where', async () => {
  const look = async (play, config, o) => unseenPlay(await buildGame(findGame(make(game(play, config)))), {}, o), errors = (x) => x.problems.filter((p) => p.level === 'error')
  const LEVELS = "menu: { levels: [{ id: 'mill' }, { id: 'pier' }, { id: 'tower' }] },", l = await look("  if (g.sceneParams.level === 'pier') { const boats: any = undefined; boats.push(1) }\n  g.after(9, () => g.win())", LEVELS)
  assert.deepEqual(l.levels, { of: 3, begun: 3 }); assert.deepEqual(errors(l).map((p) => p.run), ['level pier']); assert.match(errors(l)[0].text, /reading 'push'[\s\S]*main\.ts:4/); assert.ok(Math.abs(l.first.won - 9) < 0.5, 'it is won by doing nothing')
  assert.equal((await look('  g.win()')).first.won, 0, 'also at once'); assert.equal((await look('  g.lose()')).first.over, 0)
  const said = [], { log } = console; console.log = (t) => said.push(t); try { printProblems(l.problems, 8, Infinity) } finally { console.log = log } assert.match(said.join('\n'), /^ERROR in level pier: scene "play": TypeError/)
  assert.match(errors(await look('  g.after(5, () => location.reload())'))[0]?.text, /^While nobody touches anything, the game loaded its page anew\.[\s\S]*g\.restart\(\)/)
  // Rounds of a moment: a loop is told from slow work by the clock. It begins at once, for a slow machine may need all of that moment to play five seconds.
  const idle = errors(await look('  g.after(0.2, () => { for (let i = 1; i > 0; i = i % 9 + 1); })', '', { limit: 2 })); assert.equal(idle.length, 1); assert.match(idle[0].text, /^While nobody touches anything, the game stopped at .*main\.ts:4 [\s\S]*an endless loop/)
})
test('somebody who can die and after whose death nothing follows is named; who comes back, and a round that is lost, are not', async () => {
  const dead = async (more) => (await unseenPlay(await buildGame(findGame(make(game(`  g.plane({ size: 30 }); const hero = g.box({ pos: [0, 1, 0], hp: 20, name: 'Block' }); g.player.entity = hero\n${more}`)))), {}, { seconds: 1 })).dead
  assert.equal(await dead(''), 'Block'); assert.equal(await dead("  hero.on('death', () => g.lose())"), undefined); assert.equal(await dead("  hero.on('death', async () => { await g.wait(3); const h = g.box({ pos: [0, 1, 0], hp: 20 }); g.player.entity = h })"), undefined)
})
test('what a game loads from beside its page or from the network is named, with the way to pack it', async () => {
  await assert.rejects(buildGame(findGame(make("import { game } from 'geco'\nimport * as C from 'https://geco.invalid/cannon.js'\ngame({ title: 'Far', play() { void C } })\n"))), /main\.ts:2.*takes no code from the network/)
  const s = await openGame(await buildGame(findGame(make(game("  new THREE.TextureLoader().load('textures/old wood.png'); new Image().src = 'https://geco.invalid/a.png?x=1'").replace('{ game }', '{ game, THREE }')))), { sees: false, tool: { scene: 'play' } }); let l = []
  for (let i = 0; i < 40 && l.length < 2; i++) { await new Promise((r) => setTimeout(r, 100)); l = await s.problems() } await s.close(); assert.deepEqual(l.map((p) => p.level).sort(), ['error', 'warn'], JSON.stringify(l))
  assert.match(l.find((p) => p.level === 'error').text, /^The game loads old wood\.png from beside its page[\s\S]*Fix: .*g\.assets\.texture\('old wood'\)/); assert.match(l.find((p) => p.level === 'warn').text, /^The game loads https:\/\/geco\.invalid\/a\.png/)
})
test('files of the assets folder that nobody reads, and two of one name, are named; a licence beside them is not', () => {
  const said = [], own = ownAssets(make('', { 'assets/wolf.fbx': 'x', 'assets/a/tree.png': '1', 'assets/b/tree.png': '2', 'assets/b/LICENSE.txt': 'CC0', 'assets/.DS_Store': 'x', 'assets/music/calm.mp3': 'x' }), (w) => said.push(w))
  assert.deepEqual([...own.keys()].sort(), ['music:calm', 'texture:tree']); assert.equal(said.length, 2, said.join('\n')); assert.match(said.find((w) => /wolf/.test(w)), /wolf\.fbx is not packed[\s\S]*Fix: Save it as \.glb/); assert.match(said.find((w) => /tree/.test(w)), /a[\\/]tree\.png and .*b[\\/]tree\.png have one name/)
})
test('what a game says of itself may go in circles: levels that know the next one and the one before', () => {
  const a = { id: 'a' }, b = { id: 'b', before: a, run: () => {} }; a.next = b; assert.deepEqual(plain({ levels: [a, b] }), { levels: [{ id: 'a', next: { id: 'b' } }, { id: 'b' }] })
})
test('shot answers a question about g, and ends when the game does not', async () => {
  const { out, code } = await geco('shot', make(game('  g.after(0.3, () => { for (let i = 1; i > 0; i = i % 9 + 1); })')), '--at', '0.1,5', '--eval', 'g.time.toFixed(1)', '--quality', 'low', '--limit', '2'); assert.equal(code, 1, out); assert.match(out, /^0\.1$/m); assert.match(out, /ERROR: Between 0.1 and 5 s it stopped at .*main\.ts:4[\s\S]*an endless loop/); assert.match(out, /shot\.jpg/)
})
test('a film shows how somebody moves: cut out round them, ten in a row, with time, move and speed; without anybody it says what to do', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'T', controls: ['jump'], play(g) { g.plane({ size: [40, 0, 40] }); g.character('ranger_f', { control: true }) } })\n`), out = path.join(dir, 'shots/a.jpg')
  const r = await geco('play', dir, "t.move(0, 1); await t.film(0.55, 'the first steps'); t.press('jump'); await t.film(0.1, '', { every: 6 }); const at = g.time; await t.press('jump', 0.5); const long = g.time - at; await t.wait(0.05); t.log('held', long.toFixed(1), g.player.input.held('jump') ? 'still' : 'and let go')", '--quality', 'low', '--size', '640x360', '--out', out); assert.equal(r.code, 0, r.out); assert.match(r.out, /the first steps: \S+a-film-1\.jpg/); assert.ok(!fs.existsSync(out), 'nobody asked for a picture of the whole'); assert.match(r.out, /held 0\.5 and let go/, 'a number at the end of press: so many seconds')
  const long = await sharp(out.replace('.jpg', '-film-1.jpg')).metadata(), short = await sharp(out.replace('.jpg', '-film-2.jpg')).metadata(); assert.equal(long.width, 1400, 'ten in a row'); assert.ok(long.height > 1.8 * short.height, 'and the eleventh below them')
  assert.match((await geco('play', dir, "g.player.entity = undefined; await t.film()", '--quality', 'low')).out, /nobody to film\. Say whom/)
})
test('a film of somebody else shows them, wherever the player looks, and the view is his again after it; one picture with --large is as large as the window', async () => {
  // A red hero looks at a wall; a blue one stands behind him, forty metres off.
  const dir = make(`import { game } from 'geco'\ngame({ title: 'T', controls: ['jump'], play(g) { g.sky({ time: 'noon' }); g.plane({ size: 200, mat: '#888880' }); g.box({ pos: [0, 3, 6], size: [30, 6, 1], mat: '#d02010' }); g.character('ranger_f', { control: true }); g.state.b = g.character('knight_m', { pos: [0, -40] }) } })\n`), out = path.join(dir, 'shots/a.jpg')
  const r = await geco('play', dir, "await t.wait(0.3); const at = () => g.camera.three.position.toArray().map((v) => v.toFixed(1)).join(), was = at(); await t.film(0.4, 'the other', { of: g.state.b, every: 6 }); await t.wait(0.2); t.log('the view', was === at() ? 'is back' : `is at ${at()}, was at ${was}`); await t.shot('all')", '--quality', 'low', '--size', '1600x900', '--large', '--out', out); assert.equal(r.code, 0, r.out); assert.match(r.out, /the view is back/)
  assert.deepEqual([(({ width, height }) => [width, height])(await sharp(out).metadata())], [[1600, 900]]); const { data, info } = await sharp(out.replace('.jpg', '-film-1.jpg')).raw().toBuffer({ resolveWithObject: true }); let red = 0, n = 0; for (let y = 60; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * info.channels; n++; if (data[i] > 110 && data[i] > data[i + 1] * 2.2) red++ } assert.ok(red / n < 0.02, `${(100 * red / n).toFixed(1)}% of the film is the wall that the player looks at`)
})
test('random play with other seeds is another game each time, and the same one with the same seed', async () => {
  const dir = make(`import { game } from 'geco'\ngame({ title: 'T', controls: ['jump', 'sprint'], play(g) { g.plane({ size: 400 }); g.character('ranger_f', { control: true }) } })\n`), ends = async (...seeds) => (await geco('play', dir, "await t.mash(3); t.log('ends at', t.hero.pos.toArray().map((v) => v.toFixed(2)).join(' '))", '--quality', 'low', ...seeds)).out.match(/ends at .*/g)
  const three = await ends('--seeds', '1-3'); assert.equal(three.length, 3); assert.equal(new Set(three).size, 3, three.join()); assert.deepEqual(await ends('--seeds', '2-3'), three.slice(1))
})
test('a loop is stopped also on a machine so busy that the browser does not say in time where it is', async () => {
  const b = await browser(), was = b.newContext; b.newContext = async (x) => { const ctx = await was.call(b, x), own = ctx.newCDPSession; ctx.newCDPSession = async (p) => { const c = await own.call(ctx, p), { send } = c; c.send = (what, o) => what === 'Debugger.pause' ? new Promise(() => {}) : send.call(c, what, o); return c }; return ctx }
  try {
    const s = await openPlay(await buildGame(findGame(make(game('  g.state.spin = () => { for (let i = 1; i > 0; i = i % 9 + 1); }')))), { sees: false, tool: { scene: 'play' } }), r = await s.pilot('async (t, g) => g.state.spin()' /* at once: on such a machine a second of play may take longer than the limit */, { limit: 1 }); assert.match(r.error.message, /^an endless loop/)
    assert.notEqual(await Promise.race([s.problems(), new Promise((r) => setTimeout(() => r('no answer'), 30000).unref())]), 'no answer', 'the page can be asked again'); await s.close()
  } finally { b.newContext = was }
})
test('a page that dies at its start is opened once more while the others play on; if it dies again nobody takes the machine for the game, nor the game for the machine', async () => {
  const b = await browser(), was = b.newContext, game1 = await buildGame(findGame(make(game('')))), o = { sees: false, tool: { scene: 'play' } }, a = await openGame(game1, o), crash = async (page) => (await page.context().newCDPSession(page)).send('Page.crash').catch(() => {}); let dies = 1, opened = 0
  b.newContext = async (x) => { const ctx = await was.call(b, x); opened++; if (dies-- > 0) ctx.on('page', (p) => p.on('framenavigated', (f) => { if (f.url().startsWith('file:')) void crash(p) })); return ctx }
  try {
    const s = await openGame(game1, o); assert.equal(s.state, 'ready'); assert.equal(opened, 2); await s.close(); dies = 2; await assert.rejects(openGame(game1, o), /The page died twice: this machine has run out of memory, or the game takes more[\s\S]*Fix:/); assert.equal(opened, 4)
    assert.equal(await a.page.evaluate(() => window.__geco.ready), true, 'the first is still there')
    // What is asked of a page that has died in the meantime is refused, and not waited for.
    assert.ok(await a.worked() > 0); const gone = a.page.waitForEvent('crash'); void crash(a.page); await gone; await assert.rejects(Promise.race([a.worked(), new Promise((r) => setTimeout(r, 20000).unref())]), /crashed/)
  } finally { b.newContext = was; await a.close() }
})
