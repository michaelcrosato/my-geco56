// 52in1.com: the tags a page needs there, rounds in the hub's own harness on this machine, and the package that its checker takes. The files in tools/hub/ are the hub's
// own (https://52in1.com/lib/hub/), unchanged: its client, which goes into every game with hub: { … }, the harness and the checker. ./geco hub needs no internet.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, UsageError } from './build.mjs'
import { esbuild } from './bundle.mjs'

const OWN = path.join(import.meta.dirname, 'hub')
let table
/** The table of game({ hub }), as the running game reads it. */
const readers = () => table ??= esbuild({ stdin: { contents: "export * from './net/hub/table'; export { tableOf } from './kit/challenge/table'", resolveDir: path.join(ROOT, 'engine'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))

/**
 * What the head of a game's page holds for 52in1, or nothing for a game that does not name it: { title, tags: [[name, value], …], first, join, table, missing, warnings }.
 * config: what the game gives to game(), its functions too. uses: what of a DualSense it reads by itself.
 */
export async function headFor(config, uses = []) {
  if (!config?.hub) return; const T = await readers(); try {
    const about = { title: String(config.title), tagline: config.tagline, players: config.players, controls: config.controls, page: config.page, scenes: ['title', 'play', ...Object.keys(config.scenes ?? {})], challenges: T.tableOf(config.challenges), uses }, t = T.hubOf(config.hub, about), head = T.headOf(t, about)
    return { ...head, table: t, first: t.session ? fs.readFileSync(path.join(OWN, 'session.js'), 'utf8') : '', join: t.session ? `/* What the player has set in 52in1, window.AIHubSettings, is read by the engine, which comes packed further down. */\nwindow.__gecoHub=AIHub.active?AIHub.connect(${JSON.stringify(T.askOf(t))}):null` : '', warnings: t.notes }
  } catch (e) { throw e.name === 'GecoError' ? new UsageError(e.message.split('\n  Fix: ')[0], e.fix) : e }
}

// ---- rounds in the harness ----
/** What each check of the harness that failed means for a game made with this engine: the check, and what to do. */
const WHY = [
  [/^the game named|^head metas/, 'The page says nothing of 52in1. Give the game hub: { genre, goal, play: [ … ] } and build it again.'],
  [/^every copy says hello|says hello$/, 'The page did not ask for its round within ten seconds. An error in page/first.js or an early script stops it: see the messages below.'],
  [/^ready without a key|ready without a key press/, 'The scene did not stand in time. ./geco check <game> tells what is wrong with it; a scene that waits for the player before it is built never gets there: leave that out where g.challenge is set.'],
  [/reports its progress/, 'Nothing was counted. Say what: hub: { score: (g, p) => g.state.coins, label: \'coins\' }.'],
  [/ends with a valid result|its result adds up|result adds up/, 'The round did not end as it should: look for errors in what the game does when it is over.'],
  [/other players keep moving|do not jump|shown close behind|draws the other players where|own player moves before/, 'Smooth others and a hero of one\'s own who answers at once are the engine\'s work, for characters, creatures, vehicles and whoever goes where the stick points. A g.actor with a step of its own needs ahead: true (./geco docs 52in1).'],
  [/sends at least/, 'The page drew too few pictures to keep up, or was stopped by an error.'],
  [/errors, dialogs/, 'The game threw an error, or opened a window: see the message.'],
  [/client had nothing to warn/, 'The client dropped a message.'],
]
/** What a round can miss by a little because of the keys that the harness presses: heroes who are shoved about cannot be foreseen. Then it is played again, up to three times. */
const CHANCE = /other players keep moving|do not jump/
const list = (n, all) => all.filter((x) => x >= n[0] && x <= n[1])
/** The rounds that the hub's own test plays with a game: every way at each number of players, a host who leaves, another host, a host without a player, each size of challenge, and every challenge. only.film: one of each way is enough, for two if nothing else was asked for. */
export function roundsOf(table, sizes, only = {}) {
  const out = []; for (const w of table.online) {
    const most = w.seats[1], add = (n, more = {}) => { if (n >= w.seats[0] && n <= most && !out.some((r) => r.way === w && r.n === n && JSON.stringify(r.more) === JSON.stringify(more))) out.push({ way: w, n, more }) }, last = Math.min(most, w.where === 'ghost' || w.where === 'shared-world' ? 3 : 2)
    if (w.where === 'moments') { for (const n of list(w.seats, [1, 2])) add(n); add(last, { scenario: 'host-leave' }); for (const k of sizes) if (k !== 'moment') add(last, { kind: k }); add(1, { scenario: 'every' }); continue }
    for (const n of list(w.seats, w.where === 'parallel' ? [1, 2] : [2, 3, 4])) add(n); add(last, { scenario: 'host-leave' }); if (w.where === 'shared-world') { add(last, { host: '1' }); add(2, { scenario: 'server' }) }
  }
  const fit = out.filter((r) => (!only.mode || r.way.where === only.mode || r.way.word === only.mode) && (!only.players || r.n === +only.players) && (!only.run || only.run === (r.more.scenario ?? (r.more.host ? 'host' : r.more.kind ?? 'round'))))
  return only.film ? table.online.flatMap((w) => fit.filter((r) => r.way === w && (only.run || r.more.scenario !== 'every')).sort((a, b) => Math.abs(a.n - 2) - Math.abs(b.n - 2)).slice(0, 1)) : fit
}
const nameOf = ({ way, n, more }) => `${way.where}${way.how ? ` ${way.how}` : ''}, ${n} player${n > 1 ? 's' : ''}${more.scenario ? { 'host-leave': ', the first one leaves', server: ', hosted by a copy without a player', every: ', every challenge' }[more.scenario] : more.host ? ', the second one hosts' : more.kind ? `, a ${more.kind} challenge` : ''}`
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript' }
/** Serves the harness and one page beside it, to this machine alone. */
export async function serve(html) {
  const { createServer } = await import('node:http'), server = createServer((q, a) => {
    const name = path.basename(new URL(q.url, 'http://x').pathname), file = name === 'game.html' ? html : path.join(OWN, name); if (!fs.existsSync(file)) { a.writeHead(404).end(); return }
    a.writeHead(200, { 'content-type': `${TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(a)
  }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); return { server, port: server.address().port }
}
/** For a round that somebody wants to see: on which seconds of play, and with nothing drawn in between. */
const FILM = `async ({ at }) => {
  const H = window.__held, left = [...at]; let drawn = 0; const time = () => { try { return document.querySelector('iframe')?.contentWindow.AIHub?.time() ?? -Infinity } catch { return -Infinity } }
  H.after = async () => { const all = [...document.querySelectorAll('iframe')]; if (!all.length || !all.every((f) => f.contentWindow.__geco?.ready)) return; H.draws = false; if (!left.length || time() < left[0] * 1000) return; if (++drawn < 6) { H.draws = true; if (drawn === 3) await H.shown() /* and with the shaders of all that is new */; return } drawn = 0; await H.shown(); await window.__hubSeen(left.shift()) }
}`
/**
 * Plays one round in the harness, with its poor network unless told otherwise: { pass, checks, log, smooth, errors, shots }. Time is held (held.js) unless live is set: then a busy machine
 * changes nothing of what comes out. film: seconds of play to take a picture of, with everybody's screen on it. tell: an expression that every copy works out at the end; the answers are told.
 * langs: what the players read, one after the other.
 */
export async function round(ctx, port, { way, n, more }, { net = {}, live = false, film, time = 240000, tell, langs = [] } = {}) {
  const { newWindow, unseen, patience } = await import('./browser.mjs'), page = await newWindow(ctx), errors = [], shots = []; if (!film) await unseen(page); if (!live) await page.addInitScript({ path: path.join(import.meta.dirname, 'held.js') })
  if (langs.length) await page.addInitScript((langs) => { const i = window === top || !/^http/.test(location.href) /* a frame is empty for a moment */ ? -1 : [...top.document.querySelectorAll('iframe')].findIndex((f) => f.contentWindow === window); if (i >= 0) { const u = new URL(location.href); u.searchParams.set('lang', langs[i % langs.length]); history.replaceState(null, '', u) } }, langs)
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()) }); await page.setViewportSize({ width: film && n > 1 ? 1880 : 1280, height: film && n > 2 ? 1080 : 760 })
  const q = new URLSearchParams({ game: 'game.html', auto: '1', latency: 150, jitter: 50, loss: 5, upload: 3, players: n, mode: way.where, ...(way.how ? { how: way.how } : {}), ...more, ...net })
  try {
    if (film) await page.exposeFunction('__hubSeen', async (at) => { const { here, ...clip } = await page.evaluate(() => { const all = [...document.querySelectorAll('iframe')].map((f) => f.getBoundingClientRect()), x = Math.min(...all.map((r) => r.left)), y = Math.min(...all.map((r) => r.top)); return { here: all.length, x, y, width: Math.max(...all.map((r) => r.right)) - x, height: Math.max(...all.map((r) => r.bottom)) - y } }); shots.push({ png: await page.screenshot({ clip }), label: `${nameOf({ way, n, more })}: ${at} s${here < n ? ', one has left' : ''}` /* the harness sends somebody away from every round of three or four */ }) })
    await page.goto(`http://127.0.0.1:${port}/harness.html?${q}`); if (film) await page.evaluate(`(${FILM})(${JSON.stringify({ at: film })})`); await page.waitForFunction(() => document.body.dataset.complete === 'true', null, { timeout: await patience(time), polling: 500 })
    const all = page.frames().slice(1), apart = way.where === 'shared-world' ? (await Promise.all(all.map((f) => f.evaluate(() => window.__geco?.g.net.session?.differ?.step ?? 0).catch(() => 0)))).filter(Boolean) : [], told = tell ? await Promise.all(all.map((f) => f.evaluate(tell))) : []
    return { ...await page.evaluate(() => ({ pass: window.__hubCheck.pass, checks: window.__hubCheck.checks, log: window.__hubCheck.log ?? [], smooth: window.__hubCheck.smooth ?? null })), errors, shots, told, /** The step after which the worlds of the machines were not the same any more. */ apart: apart.length ? Math.min(...apart) : 0 }
  } catch (e) { if (/crashed|has been closed/i.test(e.message)) throw e /* the system has taken the page: the game did not fail */; const got = await page.evaluate(() => ({ checks: window.__hubCheck?.checks ?? [], log: window.__hubCheck?.log ?? [] })).catch(() => ({ checks: [], log: [] })); return { pass: false, ...got, checks: [...got.checks, { name: 'the round came to its end', pass: false, detail: String(e.message).split('\n')[0] }], errors, shots } } finally { await page.close().catch(() => {}) }
}
/** How the others move on everybody's screen, and how long before the others somebody sees themselves move: the worst of a round, in words. */
function moves(smooth) {
  const all = (smooth?.pictures ?? []).filter((p) => p.judged); if (!all.length) return ''; const most = (f) => Math.max(...all.map(f))
  return `the others stand still in ${Math.round(most((p) => p.still) * 100)}% of the pictures, jump ${most((p) => p.jumps).toFixed(1)} times a second, are ${Math.round(most((p) => p.lag - p.network))} ms later than the network makes them`
}
/** The command ./geco hub: every round, one after the other, each with its verdict. */
export async function hub(game, flags = {}) {
  const { browser, roomy, mapStack } = await import('./browser.mjs'), { language, prepare, rel, shotsOf, twice } = await import('./run.mjs'), b = await prepare(game), t = game.html ? undefined : b.page.hub; for (const w of b.warnings) console.log('warning: ' + w)
  if (!t) throw new UsageError(`${game.name} says nothing of 52in1.`, "Add it: game({ hub: { genre: 'Racing', goal: 'Cross the line first', play: ['parallel', 'ghost 2-4'] } }). ./geco docs 52in1")
  if (!t.table.session) throw new UsageError(`${game.name} is not played in sessions of 52in1: hub.play is empty.`, "Name a way: play: ['parallel'].")
  const sizes = t.tags.filter(([k]) => /^hub:(moment|short|medium|long)$/.test(k)).map(([k]) => k.slice(4)), rounds = roundsOf(t.table, sizes, { mode: flags.mode, players: flags.players, run: flags.run, film: !!flags.shots }); if (!rounds.length) throw new UsageError('No round is played like that.', `Ways: ${t.table.online.map((w) => w.word).join(', ')}, at ${t.table.online.map((w) => w.seats.join('-')).join(', ')} players.`)
  const langs = flags.lang ? String(flags.lang).split(',') : []; for (const lang of langs) language({ lang }, b)
  const film = flags.shots ? (flags.shots === true ? [-1, 2, 5] : String(flags.shots).split(',').map(Number)) : undefined; if (film?.some(Number.isNaN)) throw new UsageError(`--shots ${flags.shots} are no seconds.`, 'Seconds of play, below 0 while everybody waits for the start: --shots -1,2,5')
  const ctx = await roomy(await browser(), 1, b.file) /* all of them share one page, and so one processor */, { server, port } = await serve(b.file), shots = []; let bad = 0
  console.log(`${game.name} in the harness of 52in1: ${rounds.length} round${rounds.length > 1 ? 's' : ''}${flags.clean ? '' : ', messages take 100 to 200 ms and one in twenty is lost'}.`)
  try {
    for (const r of rounds) {
      const t0 = Date.now(), tries = []; let x; do { x = await twice(() => round(ctx, port, r, { net: flags.clean ? { latency: 20, jitter: 5, loss: 0 } : {}, live: !!flags.real, film, langs })); tries.push(moves(x.smooth)) } while (!x.pass && !x.apart && tries.length < 3 && x.checks.every((c) => c.pass || c.held === false || CHANCE.test(c.name)))
      const wrong = x.checks.filter((c) => !c.pass && c.held !== false), notes = x.checks.filter((c) => !c.pass && c.held === false), blind = x.checks.filter((c) => /was not measured/.test(c.name)), how = tries.at(-1); shots.push(...x.shots)
      const fine = x.pass && !x.apart; console.log(`${fine ? 'pass' : 'FAIL'}  ${nameOf(r)}  (${x.checks.length} checks, ${Math.round((Date.now() - t0) / 1000)} s)${how ? `\n      ${how}` : ''}`); if (!fine) bad++; if (tries.length > 1) console.log(`      Played ${tries.length} times, for the harness presses keys by chance. Before: ${tries.slice(0, -1).map((t) => t.replace(/^the others /, '')).join('; ')}`)
      if (x.apart) console.log(`      ✗ after ${(x.apart / 60).toFixed(0)} s the world was not the same on all machines any more, and was played again from its beginning: a jolt for whoever plays.\n        Something in the rules differs between machines. ./geco net ${game.name} says what, and where.`)
      for (const c of [...wrong, ...notes]) { console.log(`      ${c.held === false ? 'note' : '✗'} ${c.name}${c.detail ? `: ${String(c.detail).slice(0, 400)}` : ''}`); const why = WHY.find(([is]) => is.test(c.name)); if (why && c.held !== false) console.log(`        ${why[1]}`) }
      for (const c of blind) console.log(`      ${c.name}`); for (const e of [...new Set(x.errors)].slice(0, 4)) console.log(`      ${mapStack(b, { text: e.split('\n')[0], stack: e }).split('\n').slice(0, 3).join('\n      ')}`)
      if (flags.log && !x.pass || flags.log === 'all') console.log(x.log.slice(-60).map((l) => '        ' + l).join('\n'))
    }
  } finally { server.close(); await ctx.close() }
  if (shots.length) { const { sheets } = await import('./sheet.mjs'); for (const f of await sheets(shots, path.join(shotsOf(game), 'hub.jpg'), { columns: 2 })) console.log(`${rel(f)}   (look at it)`) }
  console.log(bad ? `${bad} of ${rounds.length} rounds failed.` : rounds.length > 1 ? `All ${rounds.length} rounds pass.` : 'The round passes.'); return !bad
}

// ---- the package ----
/** Three pictures of 1920 × 1440 for the wall: the title, and two moments of play that differ, out of the clips of attract mode, or as somebody plays who tries everything. */
async function covers(b, dir, quality) {
  const { need } = await import('./run.mjs'), { filmClip } = await import('./tour.mjs'), { change, empty } = await import('./sheet.mjs'), sharp = (await import('sharp')).default, size = { width: 960, height: 720, dpr: 2 }, open = (tool) => need(b, { page: size, tool: { hub: true, lenient: true, quality, ...tool } }); let s = await open({})
  try {
    await s.pilot('async (t) => { await t.wait(2.5); await t.shot("title") }', { limit: 200 }); const title = s.shots[0], names = await s.page.evaluate(() => window.attract?.clips ?? []); for (const n of names.slice(0, 3)) await filmClip(s, n, names.length > 1 ? [0.55] : [0.3, 0.75]); let play = s.shots.slice(1)
    if (play.length < 2) { await s.close(); s = await open({ scene: 'play' }); await s.pilot('async (t) => { for (const n of [3, 9]) { if (t.explore) await t.explore({ seconds: n }).catch(() => {}); else await t.mash(n); await t.shot("play") } }', { limit: 300 }); play = [...play, ...s.shots] }
    const good = []; for (const x of play) if (!await empty(x.png)) good.push(x); let best = [good[0] ?? play[0], good[1] ?? play[1]], most = -1; for (const [i, x] of good.entries()) for (const y of good.slice(i + 1)) { const d = await change(x.png, y.png); if (d > most) { most = d; best = [x, y] } }
    fs.mkdirSync(dir, { recursive: true }); for (const [i, x] of [title, ...best].entries()) if (x) await sharp(x.png).jpeg({ quality: 90, progressive: false }).toFile(path.join(dir, `${i}.jpg`))
  } finally { await s.close() }
}
/**
 * ./geco build my-game --for 52in1: games/FILE.html and covers/SLUG/0.jpg to 2.jpg in one folder, and what the hub's own checker says of it. Gives whether it takes the package.
 */
export async function pack(b, flags = {}) {
  const { game } = b, t = b.page.hub, { rel } = await import('./run.mjs'); if (!t) throw new UsageError(`${game.name} says nothing of 52in1.`, "Add it: game({ hub: { genre: 'Racing', goal: 'Cross the line first', play: ['parallel', 'ghost 2-4'] } }). ./geco docs 52in1")
  if (t.missing.length) throw new UsageError(`The table hub in game() still lacks ${t.missing.map((x) => x.split(':')[0]).join(' and ')}.`, t.missing.join('\n       '))
  const dir = path.resolve(String(flags.out ?? path.join(game.dir, 'dist', '52in1'))), slug = game.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), file = path.join(dir, 'games', `${game.name}.html`); if (/\.html?$/i.test(dir)) throw new UsageError(`--out ${flags.out} is a file.`, 'The package is a folder: --out path/to/folder')
  if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => !['games', 'covers'].includes(f))) throw new UsageError(`${rel(dir)} holds other files.`, 'Give a folder of its own: --out path/to/folder')
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.copyFileSync(b.file, file); await covers(b, path.join(dir, 'covers', slug), String(flags.quality ?? 'high')) // others in the same package stay as they are
  const { spawnSync } = await import('node:child_process'), said = spawnSync(process.execPath, [path.join(OWN, 'catalogue-check.mjs'), '--offline', '--json', dir], { encoding: 'utf8', maxBuffer: 1e8 }); let r; try { r = JSON.parse(said.stdout) } catch { throw new Error(`The checker of 52in1 did not answer: ${(said.stderr || said.stdout).slice(0, 400)}`) }
  const all = [...r.problems ?? [], ...(r.games ?? []).flatMap((x) => x.problems)], wrong = all.filter((x) => x.level === 'error'), look = all.filter((x) => x.level !== 'error'); console.log(`${rel(dir)}: games/${path.basename(file)} and three pictures in covers/${slug}. The checker of 52in1 ${wrong.length ? `finds ${wrong.length} mistake${wrong.length > 1 ? 's' : ''}` : 'takes it'}.`)
  for (const x of wrong) console.log('✗ ' + x.text); for (const x of look) console.log('! ' + x.text); const mb = fs.statSync(file).size / 2 ** 20; if (mb > 15) console.log(`note: the file has ${mb.toFixed(1)} MiB. Uploaded by hand, one of over 15 waits until a person has looked at it. ./geco build ${game.name} --assets tells what takes the room.`)
  return { ok: !wrong.length, dir, file, slug }
}
