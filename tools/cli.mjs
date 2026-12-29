import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import os from 'node:os'
import { buildGame, findGame, listGames, ROOT, UsageError } from './build.mjs'
import { closeBrowser, DEVICES } from './browser.mjs'
import { loadCatalog } from './catalog.mjs'
import { wordList } from './lines.mjs'
import { idle, listing, playing } from './parts.mjs'
import { voices, voiceSummary } from './voice.mjs'
import { hint, outOf, prepare, refused, rel, shotsOf, size } from './run.mjs'

const [cmd, ...rest] = process.argv.slice(2), flags = {}, args = [], SWITCHES = ['anyway', 'auto', 'fit', 'assets', 'words', 'large', 'help', 'public', 'fast', 'engine', 'real', 'clean'], MAYBE = ['clips', 'log', 'shots'] /* alone, or with a value */
Object.assign(voices, { install: true, tell: (t) => console.log(t) }); playing.command = cmd
process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0) }) // ./geco … | head
// Told to end, by the time limit an agent gives a command for one, it ends. The browser's library would close its browser then and leave the command waiting for it for ever.
for (const x of ['SIGTERM', 'SIGHUP']) process.once(x, () => { process.stderr.write(`Stopped after ${Math.round(performance.now() / 1000)} s, before it was done: whoever called ./geco ${cmd} ended it. Give it a longer limit, up to ten minutes where no graphics card draws.\n`); setTimeout(() => process.exit(143), 800) })
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) { const [k, v] = rest[i].slice(2).split(/=(.*)/s); flags[k] = v ?? (!SWITCHES.includes(k) && rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : true) } else args.push(rest[i]) }

/** The first test of a new game: true for any game. */
const TEST = `import { test } from 'geco/test'
// Holds for any game. Add one that plays yours from start to win: ./geco docs testing
test('a minute of random play breaks nothing', async (t, g) => { await t.mash(60); t.expect(g.entities.length > 0, 'something is there') })
`
/** takes: the flags it knows. */
const COMMANDS = {
  new: { takes: 'from', use: 'new <name> [--from <example>]', about: 'start a game in games/<name>/main.ts' , run() {
    const name = args[0]; if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new UsageError('Give the game a short name.', 'Lower case letters, digits and dashes: ./geco new star-farm')
    const dir = path.join(ROOT, 'games', name); if (fs.existsSync(dir)) throw new UsageError(`games/${name} exists already.`, 'Pick another name, or edit that game.')
    const from = path.join(ROOT, 'examples', String(flags.from ?? 'starter')); if (!fs.existsSync(path.join(from, 'main.ts'))) throw new UsageError(`There is no example called "${flags.from}".`, `Examples: ${fs.readdirSync(path.join(ROOT, 'examples')).filter((f) => fs.existsSync(path.join(ROOT, 'examples', f, 'main.ts'))).join(', ')}.`)
    fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(from)) if (f !== 'dist' && f !== 'tests') fs.cpSync(path.join(from, f), path.join(dir, f), { recursive: true })
    fs.mkdirSync(path.join(dir, 'tests')); fs.writeFileSync(path.join(dir, 'tests', 'play.ts'), TEST)
    console.log(`Made ${rel(path.join(dir, 'main.ts'))}. Edit it, then: ./geco check ${name}`)
  } },
  check: { takes: 'out scene params seed quality limit tune query lang anyway', use: 'check <game | file.html> [--anyway] [--lang en-XA]', about: 'types, which take seconds: while some are wrong it stops there (--anyway goes on); then build, a run on computer and phone, problems, what a critic would say, your tests, one sheet of pictures', async run() { await (await import('./check.mjs')).check(args, flags) } },
  tour: { takes: 'out device seed quality clips tune size query lang', use: "tour <game> [--device desktop,phone] [--clips | --clips 'first boss']", about: 'one sheet with every screen: title, modes, levels, how to play, settings, each level at its start and after 5 s, pause, win, lose. --clips: three moments of every clip of attract mode instead, or eight of those you name', async run() { await (await import('./tour.mjs')).tour(args, flags) } },
  play: { takes: 'out name file device each seeds seed params scene quality limit auto fit seconds tune size query lang real shots', use: "play <game | file.html> '<script>' | a.js b.js … | --auto [--fit]  [--device desktop,phone] [--each '[{\"level\":1},{\"level\":2}]' | --each levels | --each challenges | --each tune.run=4,5,6] [--tune run=7,lives=1] [--seeds 1,2,3]", about: 'plays by scripts with t and g, every script with every device, params and seed at the same time; t.shot() takes pictures, all on one sheet. --auto: the computer plays, for the balance; with --fit it finds the health of every wave of a tower defence. --size 1024x600, --query "?noui" for the address, --real: the page runs by itself and tells how evenly', async run() { await (await import('./play.mjs')).play(args, flags) } },
  shot: { takes: 'out name at view eval device each seeds seed params scene quality limit tune size query lang', use: 'shot <game> [--at 1,5,20] [--view x,y,z:x,y,z] [--eval "g.time"]', about: 'pictures at moments of an untouched run; --device, --each and --seeds as in play', async run() { await (await import('./play.mjs')).shot(args, flags) } },
  test: { takes: 'limit engine tune shots', use: 'test <game> [name] [--shots] | --engine [group …]', about: "runs the game's own tests (games/<name>/tests/*.ts); --engine: those of the engine, as npm test does", async run() {
    if (flags.engine) { const { spawnSync } = await import('node:child_process'); process.exitCode = spawnSync(process.execPath, [path.join(ROOT, 'tools/test-all.mjs'), ...args], { stdio: 'inherit' }).status ?? 1; return }
    if (await (await import('./check.mjs')).test(args, flags)) process.exitCode = 1 } },
  build: { takes: 'out assets words fast for quality', use: 'build <game> --out file.html [--assets] [--words] [--fast]  |  build <game> --for 52in1 [--out folder]  |  build <file.html>', about: 'writes the one HTML file to ship and proves it: opened offline on computer and phone, played with real clicks, keys, touch and a controller, every menu clicked through (--fast: only writes it). Given a file it proves that one. --assets: what is packed, how large it is, which word of your code brought it, and what nobody ever used. --words: every text that players read, for translators, and how far each language is. --for 52in1: the package that 52in1.com takes, with its pictures, and what its checker says', async run() {
    const game = findGame(args[0]); if (game.html) { if (!await (await import('./ship.mjs')).prove(await prepare(game), game.html, path.join(shotsOf(game), 'build.jpg'))) process.exitCode = 1; return }
    if (flags.out && !flags.for) { flags.out = outOf(flags.out, `${game.name}.html`); if (!/\.html?$/i.test(flags.out)) throw new UsageError(`--out ${rel(flags.out)}: without .html at its end no browser shows it as a page.`, `--out ${rel(flags.out)}.html`) }
    if (flags.for !== undefined && flags.for !== '52in1') throw new UsageError(`--for ${flags.for} is unknown.`, 'There is --for 52in1.'); const b = await prepare(game, undefined, true), pack = flags.for ? await (await import('./hub.mjs')).pack(b, flags) : undefined, out = pack ? pack.file : flags.out ? path.resolve(String(flags.out)) : b.file; if (pack && !pack.ok) process.exitCode = 1; if (flags.out && !pack) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(b.file, out) }
    console.log(`${rel(out)}  ${size(b.html.length)}  (${b.sizes.length} assets, ${b.ms} ms)`); if (flags.assets) { const all = path.join(game.dir, 'dist', 'assets.txt'); fs.writeFileSync(all, listing(b, true).join('\n') + '\n'); console.log([...listing(b), `Every part on a line of its own: ${rel(all)}`].join('\n')) } if (flags.words) for (const l of wordList(b, path.join(game.dir, 'dist', 'words.json'))) console.log(l); if (b.voice?.lines) console.log(voiceSummary(b.voice)); for (const w of b.warnings) console.log('warning:', w); { const more = idle(b); if (more) console.log('note:', more) }
    if ((flags.out || pack) && !flags.fast && !await (await import('./ship.mjs')).prove(b, out, path.join(shotsOf(game), 'build.jpg'))) process.exitCode = 1
  } },
  find: { takes: 'kind kit style max', use: 'find [icon|sound|model|music|character|…] <words> [--style hero|toy|low|real]', about: 'searches the asset library; with commas several things at once: ./geco find old door, lantern, wolf howl · ./geco find icon bell, bone, candle', async run() { (await import('./library.mjs')).find(args.join(' '), flags) } },
  look: { takes: 'out moves large', use: 'look <asset> [asset…] | <game> [body…]  [--moves attack,roll] [--out file.jpg]', about: 'pictures of models, materials, moves, fonts and icons side by side (the red post is a person, 1.8 m); of a game: the bodies it makes with g.body, from all sides, in a T, close by and in motion', async run() {
    const { lookAt } = await import('./library.mjs'); if (!args.length) throw new UsageError('Say which assets.', 'Example: ./geco look barrel chest_wood ranger_f, or ./geco look my-game for the bodies it has made'); await hint(); const own = ownGame(args[0]), moves = flags.moves ? String(flags.moves).split(',') : []
    if (own) { console.log(rel(await (await import('./bodies.mjs')).lookBodies(await prepare(own), args.slice(1), flags.out ? outOf(flags.out, 'bodies.jpg') : path.join(shotsOf(own), 'bodies.jpg'), moves))); return }
    console.log(rel(await lookAt(args.slice(0, 30), flags.out ? outOf(flags.out, 'look.jpg') : path.join(ROOT, '.cache', 'look.jpg'), { moves }))) } },
  docs: { takes: '', use: 'docs [topic | g.method | words]', about: 'explains a topic, or one method with all its options', async run() { const { asked, tally } = await import('./docs.mjs'), text = asked(args); console.log(text + tally(text.length)) } },
  brief: { takes: 'job', use: 'brief <game> [--job player|tester|designer]', about: 'the game on one page, for a helper who has not seen it: what is where, scenes, levels, controls, state, what check, tour and tests said last, your NOTES.md. With --job also what that helper has to do', async run() {
    const { JOBS, jobText } = await import('./jobs.mjs'), job = flags.job && String(flags.job); if (job && !JOBS[job]) throw new UsageError(`There is no job "${job}".`, `Jobs: ${Object.keys(JOBS).join(', ')}.`); (await import('./docs.mjs')).unread()
    const { ask, brief } = await import('./brief.mjs'), { need } = await import('./run.mjs'), b = await buildGame(findGame(args[0])), s = await need(b, { sees: false, tool: { scene: 'play', quality: 'low' } }); console.log((job ? jobText(job, b.game.name) + '\nTHE GAME\n' : '') + brief(b.game, b, await s.page.evaluate(ask)))
  } },
  net: { takes: 'players ping jitter loss seconds public relay scene engine', use: 'net <game> [--players 3] [--ping 80]', about: 'plays online with itself and checks that everyone sees the same game', async run() { const { net } = await import('./net.mjs'); process.exitCode = await net(findGame(args[0]), flags) ? 0 : 1 } },
  hub: { takes: 'mode players run clean real log shots lang', use: 'hub <game> [--mode ghost] [--players 3] [--shots] [--lang de,ar-XB]', about: 'plays every round of 52in1.com that the game offers in the harness of the hub, on this machine, over a poor network, and says what failed; --lang: what each of the players reads', async run() { if (!await (await import('./hub.mjs')).hub(findGame(args[0]), flags)) process.exitCode = 1 } },
  serve: { takes: 'port', use: 'serve <game> [--port 8017]', about: 'serves the built game to phones and other computers on this network', async run() {
    const g = findGame(args[0]), port = +(flags.port ?? 8017), server = http.createServer(async (q, r) => { try { const b = await buildGame(g); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(b.html) } catch (e) { r.statusCode = 500; r.end(String(e.message)) } })
    await new Promise((_, no) => { server.once('error', (e) => no(/EADDRINUSE|EACCES/.test(e.code) ? new UsageError(`Port ${port} is ${e.code === 'EACCES' ? 'only for administrators' : 'taken'}.`, `Take another one: ./geco serve ${args[0]} --port ${port < 1024 ? 8017 : port + 1}`) : e)); server.listen(port, () => { for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4') console.log(`http://${l.address}:${port}/`) }) })
  } },
}

/** The game of that name, if there is one and no asset is called so. */
function ownGame(name) { if (loadCatalog().names('model').includes(name)) return; try { const g = findGame(name); return g.html ? undefined : g } catch { /* then it is an asset, or nothing */ } }
/** A flag that is misspelt or lacks its value would otherwise do nothing, and nobody would know. */
async function known(takes) {
  for (const [k, v] of Object.entries(flags)) {
    if (k !== 'large' && !takes.includes(k)) { const { closest } = await import('./words.mjs'); throw new UsageError(`./geco ${cmd} has no --${k}.`, `${closest(k, takes).slice(0, 1).map((x) => `Did you mean --${x}? `).join('')}${takes.length ? `It takes: ${takes.map((x) => '--' + x).join(' ')}.` : 'It takes no flags.'}`) }
    if (v === true && !SWITCHES.includes(k) && !MAYBE.includes(k)) throw new UsageError(`--${k} needs a value.`, 'All flags with examples: ./geco help')
    if (['limit', 'seconds', 'max', 'port'].includes(k) && !(+v > 0)) throw new UsageError(`--${k} ${v} is not a number above 0.`, `Example: --${k} ${{ limit: 90, seconds: 180, max: 40, port: 8017 }[k]}`)
  }
}
/** How many words a command takes; the others take any number. One too many would be dropped, and nobody would know. */
const MOST = { new: 1, check: 1, tour: 1, shot: 1, test: 2, build: 1, brief: 1, net: 1, hub: 1, serve: 1 }
const tooMany = (cmd, [game, more]) => cmd === 'build' && /\.html?$/i.test(more) ? `Where the file goes stands behind --out: ./geco build ${game} --out ${more}` : DEVICES[more] ? `./geco ${cmd} ${game}${cmd === 'check' ? ', which looks at computer and phone by itself' : ` --device ${more}`}` : cmd === 'test' ? `A name of several words stands in quotes: ./geco test ${game} '${args.slice(1).join(' ')}'` : cmd === 'new' ? `Join the words: ./geco new ${args.join('-').toLowerCase()}` : `Several games one after the other: ./geco ${cmd} ${game}; ./geco ${cmd} ${more}`
const help = () => `geco: make 3D games that ship as one HTML file. Start with GUIDE.md.\n\n${Object.values(COMMANDS).map((c) => `  ./geco ${c.use}\n      ${c.about}`).join('\n')}\n\nFor check, play, shot: --scene name --params '{"level":3}'. With tour too: --seed 7 --quality low --out file.jpg --large (a bigger picture). play, shot, test: --limit 90 (seconds of real time).\nGames: ${listGames().join(', ') || 'none yet'}. Devices: ${Object.keys(DEVICES).join(', ')}.`
try {
  if (/^(-h|--help|help)$/.test(cmd ?? 'help') || flags.help || args.includes('-h')) console.log(help())
  else if (!COMMANDS[cmd]) { const { closest } = await import('./words.mjs'); throw new UsageError(`There is no command "${cmd}".`, `${closest(cmd, Object.keys(COMMANDS)).map((c) => `Did you mean ./geco ${c}? `).join('')}Commands: ${Object.keys(COMMANDS).join(', ')}.`) }
  else {
    await known(COMMANDS[cmd].takes.split(' ').filter(Boolean)); if (args.length > MOST[cmd] && !flags.engine) throw new UsageError(`./geco ${cmd} takes ${MOST[cmd] > 1 ? 'a game and one name' : 'one game'}: nobody would look at "${args[MOST[cmd]]}".`, tooMany(cmd, args)); const lines = [], say = console.log, kept = ['check', 'tour', 'test'].includes(cmd) && !args[1]; if (kept) console.log = (...a) => { lines.push(a.join(' ')); say(...a) }
    try { await COMMANDS[cmd].run() } finally { if (kept && lines.length) { console.log = say; const { keep } = await import('./brief.mjs'); try { const game = findGame(args[0]); if (!game.html) keep(game, cmd, lines) } catch { /* no such game: that has been said */ } } }
  }
} catch (e) { console.error(e.name === 'UsageError' ? e.message : refused(e) ?? e.stack); process.exitCode = 1 } finally { await closeBrowser(true) }
