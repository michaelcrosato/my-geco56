import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import os from 'node:os'
import { build as esbuild } from 'esbuild'
import { buildGame, findGame, listGames, ROOT, UsageError } from './build.mjs'
import { browser, closeBrowser, DEVICES, patience } from './browser.mjs'
import { openPlay, printProblems } from './session.mjs'
import { change, light, sheet } from './sheet.mjs'
import { typecheck } from './typecheck.mjs'
import { voices, voiceSummary } from './voice.mjs'

const [cmd, ...rest] = process.argv.slice(2), flags = {}, args = []
Object.assign(voices, { install: true, tell: (t) => console.log(t) })
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) { const [k, v] = rest[i].slice(2).split(/=(.*)/s); flags[k] = v ?? (rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : true) } else args.push(rest[i]) }
const rel = (f) => path.relative(process.cwd(), f) || '.', size = (n) => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'
const shotFile = (b, name) => flags.out && name !== 'test' && cmd !== 'build' ? path.resolve(String(flags.out)) : path.join(b.game.dir, 'dist', 'shots', `${name}.jpg`)
const need = async (session) => { if (session.state === 'ready') return; const p = await session.problems(); printProblems(p); if (!p.length) console.log(session.state); throw new UsageError('The game did not start.', 'Correct the error above.') }
/** Tells why pictures take a while where the processor has to draw them, and how to see what players will see. */
const hint = async (choice = true) => { if ((await browser()).gpu === 'software' && !(choice && flags.quality)) console.log(`No graphics card was found, so the processor draws: each picture takes seconds${choice ? ' and is in low quality. With --quality high it looks as it does for most players, and takes three times as long' : ''}.`) }
const tool = () => ({ ...(flags.seed ? { seed: flags.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}), ...(flags.scene ? { scene: String(flags.scene) } : {}), ...(flags.params ? { params: JSON.parse(flags.params) } : {}) })

const COMMANDS = {
  new: { use: 'new <name> [--from <example>]', about: 'start a game in games/<name>/main.ts' , run() {
    const name = args[0]; if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new UsageError('Give the game a short name.', 'Lower case letters, digits and dashes: ./geco new star-farm')
    const dir = path.join(ROOT, 'games', name); if (fs.existsSync(dir)) throw new UsageError(`games/${name} exists already.`, 'Pick another name, or edit that game.')
    const from = path.join(ROOT, 'examples', String(flags.from ?? 'starter')); if (!fs.existsSync(path.join(from, 'main.ts'))) throw new UsageError(`There is no example called "${flags.from}".`, `Examples: ${fs.readdirSync(path.join(ROOT, 'examples')).filter((f) => fs.existsSync(path.join(ROOT, 'examples', f, 'main.ts'))).join(', ')}.`)
    fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(from)) if (f !== 'dist') fs.cpSync(path.join(from, f), path.join(dir, f), { recursive: true })
    console.log(`Made ${rel(path.join(dir, 'main.ts'))}. Edit it, then: ./geco check ${name}`)
  } },
  check: { use: 'check <game>', about: 'types, build, a run on computer, phone and TV, problems, one sheet of pictures', run: check },
  shot: { use: 'shot <game> [--at 1,5,20] [--device phone] [--scene play] [--view x,y,z:x,y,z] [--out file.jpg]', about: 'pictures at moments of an untouched run', async run() {
    const game = findGame(args[0]); await hint(); const b = await buildGame(game), devices = String(flags.device ?? 'desktop').split(','), shots = [], times = String(flags.at ?? '2').split(',').map(Number); let all = []
    for (const device of devices) {
      const s = await openPlay(b, { device, tool: { scene: 'play', lenient: true, ...tool() } }); await need(s); let t = 0
      for (const at of times) { await s.page.evaluate((n) => window.__geco.run(n), Math.max(0, at - t)); t = at; if (flags.view) { const [a, c] = String(flags.view).split(':').map((v) => v.split(',').map(Number)); await s.page.evaluate(([a, c]) => { window.__geco.g.camera.look(a, c ?? [0, 1, 0]); window.__geco.draw() }, [a, c]) } if (flags.eval) console.log(JSON.stringify(await s.page.evaluate(String(flags.eval)))); shots.push({ png: await s.page.screenshot(), label: `${devices.length > 1 ? device + ' ' : ''}${at} s` }) }
      for (const l of s.log) if (!l.startsWith('PAGE ERROR')) console.log(l); all.push(...await s.problems()); await s.close()
    }
    if (printProblems(all)) process.exitCode = 1; console.log(rel(await sheet(shots, shotFile(b, String(flags.name ?? 'shot')))))
  } },
  play: { use: "play <game> '<script>' | --file script.js [--device phone] [--limit 90] [--out file.jpg]", about: 'plays the game by a script with t and g; t.shot() takes pictures', async run() {
    const game = findGame(args[0]), src = flags.file ? fs.readFileSync(String(flags.file), 'utf8') : args[1]; if (!src) throw new UsageError('There is no script.', `Example: ./geco play ${args[0]} 't.move(0, 1); await t.wait(2); await t.shot("running")'   Methods: ./geco docs testing`)
    await hint(); const b = await buildGame(game)
    const js = (await esbuild({ stdin: { contents: `async function body(t, g) {\n${src}\n}`, loader: 'ts' }, write: false, logLevel: 'silent' }).catch((e) => { throw new UsageError(`The script does not parse: ${e.errors?.[0]?.text ?? e.message} (line ${(e.errors?.[0]?.location?.line ?? 2) - 1})`, 'Correct it. It is the inside of an async function with t and g.') })).outputFiles[0].text
    const s = await openPlay(b, { device: String(flags.device ?? 'desktop'), tool: { scene: 'play', lenient: true, ...tool() } }); await need(s)
    const r = await s.pilot(`${js}\nawait body(t, g)`, flags.limit ? +flags.limit : await patience(90)); for (const l of r.lines) console.log(l); for (const l of s.log) if (!l.startsWith('PAGE ERROR')) console.log(l)
    if (r.error) { console.log(`The script stopped: ${r.error.message}`); await s.shoot('where it stopped'); process.exitCode = 1 } else if (!s.shots.length) await s.shoot('end')
    if (printProblems(await s.problems())) process.exitCode = 1; console.log(await summary(s)); console.log(rel(await sheet(s.shots, shotFile(b, String(flags.name ?? 'play')))))
  } },
  test: { use: 'test <game> [name]', about: "runs the game's own tests (games/<name>/tests/*.ts)", async run() { const game = findGame(args[0]); await hint(false); process.exitCode = await runTests(game, args[1]) ? 1 : 0 } },
  build: { use: 'build <game> [--assets] [--out file.html]', about: 'writes the one HTML file to ship', async run() {
    const b = await buildGame(findGame(args[0])); if (flags.out) fs.copyFileSync(b.file, String(flags.out)); console.log(`${rel(flags.out ? String(flags.out) : b.file)}  ${size(b.html.length)}  (${b.sizes.length} assets, ${b.ms} ms)`); if (flags.assets) for (const [k, n] of b.sizes) console.log(`  ${size(n).padStart(8)}  ${k}`); if (b.voice?.lines) console.log(voiceSummary(b.voice)); for (const w of b.warnings) console.log('warning:', w)
  } },
  find: { use: 'find <words> [--kind character|creature|material|sfx|music|clip|…] [--style hero|toy|low|real]', about: 'searches the asset library; with commas several things at once: ./geco find old door, lantern, wolf howl', async run() {
    const { searchLibrary, describeAsset, foldVariants } = await import('./library.mjs'), { loadCatalog } = await import('./catalog.mjs')
    if (!args.length && !flags.kind && !flags.kit) { const c = loadCatalog(), n = {}; for (const [k, m] of c.map) { const kind = m.type && m.type !== 'prop' ? m.type : k.split(':')[0]; if (kind !== 'texture') n[kind] = (n[kind] ?? 0) + 1 } console.log(`The library has ${Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', ')}, ${Object.keys(c.icons).length} icons.\nSearch: ./geco find wooden barrel`); return }
    if (args.join(' ').includes(',')) { // several searches at once, one line each
      for (const q of args.join(' ').split(',').map((x) => x.trim()).filter(Boolean)) { const hits = foldVariants(searchLibrary(q, { kind: flags.kind && String(flags.kind), style: flags.style && String(flags.style), kit: flags.kit && String(flags.kit) })), by = new Map(); for (const h of hits) { const l = by.get(h.kind) ?? []; if (l.length < 6) l.push(h.name + (h.more?.length ? ` (${h.more.slice(0, 5).join(' ')}${h.more.length > 5 ? ' …' : ''})` : '')); by.set(h.kind, l) } if (!flags.kind || flags.kind === 'icon') { const w = q.toLowerCase().split(/\s+/), all = Object.keys(loadCatalog().icons), l = [...all.filter((n) => n === w.join('_')), ...all.filter((n) => n !== w.join('_') && w.every((x) => n.split('_').some((p) => p.startsWith(x))))].slice(0, 5); if (l.length) by.set('icon', l) } console.log(`${q}: ${[...by].slice(0, 6).map(([k, l]) => `${k} ${l.join(', ')}`).join(' · ') || 'nothing'}`) } return }
    const q = args.join(' '), hits = foldVariants(searchLibrary(q, { kind: flags.kind && String(flags.kind), style: flags.style && String(flags.style), kit: flags.kit && String(flags.kit) })), max = +(flags.max ?? 24), kinds = [...new Set(hits.slice(0, max).map((h) => h.kind))]
    for (const k of kinds) { console.log(`${k}:`); for (const h of hits.slice(0, max)) if (h.kind === k) console.log('  ' + describeAsset(h)) }
    const icons = !flags.kind || flags.kind === 'icon' ? Object.keys(loadCatalog().icons).filter((n) => args.every((w) => n.includes(w.toLowerCase()))).slice(0, 12) : []; if (icons.length && q) console.log(`icon:\n  ${icons.join(' ')}`)
    if (!hits.length && !icons.length) throw new UsageError(`The library has nothing for "${q}".`, 'Try a broader word, or build it: ./geco docs shapes, ./geco docs creatures.'); if (hits.length > max) console.log(`… ${hits.length - max} more; narrow it with --kind or --style, or --max 60`)
  } },
  look: { use: 'look <asset> [asset…] [--moves attack,roll] [--out file.jpg]', about: 'pictures of models, materials and moves side by side (the red post is a person, 1.8 m)', async run() { const { lookAt } = await import('./library.mjs'); if (!args.length) throw new UsageError('Say which assets.', 'Example: ./geco look barrel chest_wood ranger_f'); await hint(false); console.log(rel(await lookAt(args.slice(0, 30), flags.out ? path.resolve(String(flags.out)) : path.join(ROOT, '.cache', 'look.jpg'), { moves: flags.moves ? String(flags.moves).split(',') : [] }))) } },
  docs: { use: 'docs [topic | g.method | words]', about: 'explains a topic, or one method with all its options', async run() { const { docs } = await import('./docs.mjs'); console.log(docs(args.join(' '))) } },
  brief: { use: 'brief <game>', about: 'the game on one page, for a helper who has not seen it: files, scenes, levels, controls, tests, your NOTES.md', async run() { const { ask, brief } = await import('./brief.mjs'), b = await buildGame(findGame(args[0])), s = await openPlay(b, { sees: false, tool: { scene: 'play', quality: 'low', ...tool() } }); await need(s); console.log(brief(b.game, b, await s.page.evaluate(ask))) } },
  net: { use: 'net <game> [--players 3] [--ping 80]', about: 'plays online with itself and checks that everyone sees the same game', async run() { const { net } = await import('./net.mjs'); process.exitCode = await net(findGame(args[0]), flags) ? 0 : 1 } },
  serve: { use: 'serve <game> [--port 8017]', about: 'serves the built game to phones and other computers on this network', async run() {
    const g = findGame(args[0]), port = +(flags.port ?? 8017); http.createServer(async (q, r) => { try { const b = await buildGame(g); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(b.html) } catch (e) { r.statusCode = 500; r.end(String(e.message)) } }).listen(port, () => { for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4') console.log(`http://${l.address}:${port}/`) }); await new Promise(() => {})
  } },
}

async function summary(s) { const a = await s.page.evaluate(() => window.__gecoAudit()); return `At ${a.time.toFixed(1)} s in "${a.scene}": ${a.entities} entities, ${a.calls} draw calls, ${(a.tris / 1000).toFixed(0)}k triangles${a.hero ? `, player at ${a.hero.join(', ')}` : ''}${a.over ? ', the round is over' : ''}.` }

async function runTests(game, only) {
  const dir = path.join(game.dir, 'tests'), files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(ts|js|mjs)$/.test(f)) : []
  if (!files.length) throw new UsageError(`${game.name} has no tests.`, `Write ${rel(path.join(dir, 'play.ts'))}:\n    import { test } from 'geco/test'\n    test('can be won', async (t, g) => { await t.goTo('exit'); t.expect(g.over) })\n  Methods: ./geco docs testing`)
  const b = await buildGame(game), out = await esbuild({ stdin: { contents: files.map((f) => `import ${JSON.stringify('./' + f)}`).join('\n'), resolveDir: dir }, bundle: true, write: false, format: 'iife', logLevel: 'silent', plugins: [{ name: 't', setup(x) { x.onResolve({ filter: /^geco\/test$/ }, () => ({ path: 'geco/test', namespace: 't' })); x.onLoad({ filter: /.*/, namespace: 't' }, () => ({ contents: 'export const test = (name, fn, o = {}) => (window.__gecoTests ??= []).push({ name, fn, o })' })); x.onResolve({ filter: /^geco$/ }, () => ({ path: 'geco', namespace: 'g' })); x.onLoad({ filter: /.*/, namespace: 'g' }, () => ({ contents: 'throw new Error("Tests use t and g; they cannot import the engine itself.")' })) } }] }).catch((e) => { throw new UsageError(`The tests do not build: ${(e.errors ?? []).map((x) => `${x.location?.file}:${x.location?.line} ${x.text}`).join('\n')}`, 'Correct the lines above.') })
  const js = out.outputFiles[0].text, probe = await openPlay(b, { tool: { scene: 'play' } }); await need(probe); await probe.page.evaluate(js); const list = await probe.page.evaluate(() => (window.__gecoTests ?? []).map((t) => ({ name: t.name, o: t.o }))); await probe.close()
  const pick = list.map((t, i) => ({ ...t, i })).filter((t) => !only || t.name.toLowerCase().includes(only.toLowerCase())); let failed = 0; const shots = []
  const one = async (t) => {
    const s = await openPlay(b, { device: t.o.device ?? 'desktop', tool: { scene: 'play', ...(t.o.seed ? { seed: t.o.seed } : {}), quality: 'low' } }), t0 = Date.now(); await s.page.evaluate(js)
    const r = await s.pilot(`await window.__gecoTests[${t.i}].fn(t, g)`, flags.limit ? +flags.limit : await patience(150)), problems = (await s.problems()).filter((p) => p.level === 'error'), time = await s.page.evaluate(() => window.__geco.g.time)
    if (r.error) await s.shoot(`${t.name}: failed here`); shots.push(...s.shots.map((x) => ({ ...x, label: s.shots.length > 1 || !r.error ? `${t.name}: ${x.label}`.slice(0, 60) : x.label }))); await s.close(); return { t, r, problems, time, ms: Date.now() - t0 }
  }
  for (let i = 0; i < pick.length; i += 4) for (const { t, r, problems, time, ms } of await Promise.all(pick.slice(i, i + 4).map(one))) { const bad = r.error || problems.length; if (bad) failed++; console.log(`${bad ? 'FAIL' : 'ok  '} ${t.name}  (${time.toFixed(0)} s of play in ${(ms / 1000).toFixed(1)} s)`); for (const l of r.lines) console.log('     ' + l); if (r.error) console.log('     ' + r.error.message); for (const p of problems) console.log('     ERROR: ' + p.text) }
  console.log(`${pick.length - failed} of ${pick.length} tests passed.`); if (shots.length) console.log(rel(await sheet(shots, shotFile(b, 'test')))); return failed
}

async function check() {
  const game = findGame(args[0]), t0 = Date.now(), notes = []; await hint(); const [types, b] = await Promise.all([typecheck(game), buildGame(game)])
  if (types.length) { console.log(`${types.length} type error${types.length > 1 ? 's' : ''}:`); for (const e of types.slice(0, 12)) console.log(e); if (types.length > 12) console.log(`… and ${types.length - 12} more`) }
  for (const w of b.warnings) notes.push(w)
  const shots = [], all = [], audits = [], note = (what, fix) => notes.push(fix ? `${what}\n  Fix: ${fix}` : what), hasTitle = !flags.scene
  const visit = async (device, secs, label) => {
    const s = await openPlay(b, { device, tool: { lenient: true, ...tool(), scene: undefined } }); if (s.state !== 'ready') { await need(s) }
    const first = await s.page.evaluate(() => window.__geco.g.sceneName); await s.page.evaluate(() => window.__geco.run(1)); if (first !== 'play') { await s.shoot(`${label} title`); audits.push([label, 'title', await s.page.evaluate(() => window.__gecoAudit())]) }
    await s.page.evaluate(([scene, params]) => window.__gecoStart(scene, params).then(() => window.__geco.run(1.5)), [flags.scene ? String(flags.scene) : 'play', JSON.parse(flags.params ?? '{}')]); await s.shoot(`${label} 1.5 s`); audits.push([label, 'start', await s.page.evaluate(() => window.__gecoAudit())])
    let still = shotsOf(s).at(-1).png
    for (const at of secs) { const ms = await s.page.evaluate((n) => window.__gecoMonkey(n), at), png = await s.page.screenshot(); shotsOf(s).push({ png, label: `${label} after ${at} s of random play` }); const a = await s.page.evaluate(() => window.__gecoAudit()); a.ms = ms; audits.push([label, 'play', a]); if (device === 'desktop' && await change(still, png) < 0.004) note('The picture hardly changed during play.', 'Check that the player can move, and that something moves by itself.'); still = png }
    if (device === 'desktop') { const l = await light(still); if (l.mean < 0.09) note(`The picture is very dark (average brightness ${(l.mean * 100).toFixed(0)}%).`, "Add lamps with g.light, choose an earlier hour in g.sky, or raise post: { exposure }."); if (l.bright > 0.3) note(`${(l.bright * 100).toFixed(0)}% of the picture is burnt out to white.`, 'Lower post: { exposure } or bloom, or use darker materials.') }
    shots.push(...s.shots); all.push(...await s.problems()); await s.close(); return s
  }
  await Promise.all([visit('desktop', [6, 14], 'computer'), visit('phone', [5], 'phone'), visit('portrait', [], 'upright phone'), visit('tv', [], 'TV')])
  const order = ['computer', 'phone', 'upright phone', 'TV']; shots.sort((a, c) => order.findIndex((o) => a.label.startsWith(o + ' ')) - order.findIndex((o) => c.label.startsWith(o + ' ')))
  const seen = new Set(); for (const [label, when, a] of audits) for (const x of a.out) { const [what, fix] = x.split('|'); if (!seen.has(what)) { seen.add(what); note(`On the ${label} (${when}): ${what}`, fix) } }
  const none = { calls: 0, tris: 0, entities: 0, ms: 0 }, most = (l) => audits.filter((x) => x[0] === l && x[1] === 'play').map((x) => x[2]).reduce((m, a) => a.calls > m.calls ? a : m, none), desk = most('computer'), pocket = most('phone')
  if (pocket.calls > 260) note(`${pocket.calls} draw calls on a phone.`, 'Aim for under 200. Use g.prop and g.scatter for repeated things (they are drawn together), and fewer different people at once.'); if (pocket.tris > 1.2e6) note(`${(pocket.tris / 1e6).toFixed(1)} million triangles on a phone.`, 'Aim for under a million. Use fewer or simpler models, or a smaller world.')
  if (desk.ms > 7) note(`One step of the game takes ${desk.ms.toFixed(1)} ms; it must stay well under 16.`, 'Look for loops over all entities inside loops over all entities; use g.near and g.nearest.')
  if (desk.sounds === 0) note('No sound was played.', "Add g.sfx('…') to the things that happen, and g.music('…'). Search: ./geco find --kind sfx jump"); if (desk.music === '' || desk.music === null && desk.sounds !== null) note('There is no music.', "Add music: { play: '…' } to game({ … }). Search: ./geco find --kind music calm")
  const code = fs.readdirSync(game.dir).filter((f) => f.endsWith('.ts')).map((f) => fs.readFileSync(path.join(game.dir, f), 'utf8')).join('\n'), bare = code.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ''))
  for (const [re, what, fix] of FOREIGN) { const m = re.exec(bare); if (m) note(`Your code uses ${what} (line ${bare.slice(0, m.index).split('\n').length} of the code).`, fix) }
  if (!/\b(win|lose)\s*\(/.test(code)) note('The game never calls g.win() or g.lose().', 'Give it an ending; the engine shows the result and offers to play again.')
  const errors = printProblems(all); for (const n of notes) console.log('note: ' + n)
  console.log(`${rel(b.file)}  ${size(b.html.length)}. Biggest: ${b.sizes.filter(([k]) => k !== 'data:rapier').slice(0, 4).map(([k, n]) => `${k} ${size(n)}`).join(', ')}.`); console.log(`Played ${desk.time?.toFixed(0) ?? 0} s: ${desk.entities} entities, ${desk.ms?.toFixed(2)} ms per step. Drawn: ${desk.calls} calls and ${(desk.tris / 1000).toFixed(0)}k triangles, ${pocket.calls} and ${(pocket.tris / 1000).toFixed(0)}k on a phone.`); if (b.voice?.lines) console.log(voiceSummary(b.voice))
  console.log(`${rel(await sheet(shots, shotFile(b, 'check')))}   (look at it)`)
  const tests = path.join(game.dir, 'tests'); if (fs.existsSync(tests)) { if (await runTests(game)) process.exitCode = 1 } else console.log(`No tests yet. Write one that plays the game through: ./geco docs testing`)
  if (errors || types.length) process.exitCode = 1
  console.log(`${process.exitCode ? 'NOT READY: correct the errors above.' : notes.length ? 'No errors. Consider the notes above.' : 'All good.'}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
}
const shotsOf = (s) => s.shots
/** What works in other engines and breaks here: pausing, bots, replays and online play all count in the game's own time. */
const FOREIGN = [[/\bset(Timeout|Interval)\s*\(/, 'setTimeout or setInterval', 'Use g.after(seconds, fn), g.every(seconds, fn) or await g.wait(seconds): they stop with the pause menu and the scene.'], [/\b(Date\.now|performance\.now|new Date)\b/, 'the clock of the computer', 'Use g.time, the seconds since the scene started.'], [/\brequestAnimationFrame\s*\(/, 'requestAnimationFrame', 'Use g.frame((dt) => …) for looks and g.update((dt) => …) for rules.'], [/addEventListener\(\s*['"](key|mouse|pointer|touch|click|gamepad)/, 'its own listeners for keys, mouse or touch', 'List the actions in controls and read g.input: then controllers, phones, bots and online players work too.'], [/\blocalStorage\b/, 'localStorage', 'Write to g.save instead: g.save.best = 12. It is kept between visits.']]

const help = () => `geco: make 3D games that ship as one HTML file. Start with GUIDE.md.\n\n${Object.values(COMMANDS).map((c) => `  ./geco ${c.use}\n      ${c.about}`).join('\n')}\n\n--large makes any picture bigger.\nGames: ${listGames().join(', ') || 'none yet'}. Devices: ${Object.keys(DEVICES).join(', ')}.`
try {
  if (!cmd || cmd === 'help' || flags.help) console.log(help())
  else if (!COMMANDS[cmd]) { const { closest } = await import('./words.mjs'); throw new UsageError(`There is no command "${cmd}".`, `${closest(cmd, Object.keys(COMMANDS)).map((c) => `Did you mean ./geco ${c}? `).join('')}Commands: ${Object.keys(COMMANDS).join(', ')}.`) }
  else await COMMANDS[cmd].run()
} catch (e) { console.error(e.name === 'UsageError' ? e.message : e.stack); process.exitCode = 1 } finally { await closeBrowser(true) }
