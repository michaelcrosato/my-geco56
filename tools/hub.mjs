// 52in1.com: the tags a page needs there, rounds in the hub's own harness on this machine, and the package that its checker takes. The files in tools/hub/ are the hub's
// own (https://52in1.com/lib/hub/), unchanged: its client, which goes into every game with hub: { … }, the harness and the checker. ./geco hub needs no internet.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, UsageError } from './build.mjs'
import { esbuild } from './bundle.mjs'

const OWN = path.join(import.meta.dirname, 'hub')
let table
/** The table of game({ hub }), as the running game reads it. */
const readers = () => table ??= esbuild({ stdin: { contents: "export * from './net/hub/table'; export { tableOf } from './kit/challenge/table'; export { reports, GecoError } from './core/errors'", resolveDir: path.join(ROOT, 'engine'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'node20', logLevel: 'silent' }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')))

/**
 * What the head of a game's page holds for 52in1, or nothing for a game that does not name it: { title, tags: [[name, value], …], first, join, table, missing, warnings }.
 * config: what the game gives to game(), its functions too. uses: what of a DualSense it reads by itself.
 */
export async function headFor(config, uses = []) {
  if (!config?.hub) return; const T = await readers(), { warn } = console, from = T.reports.length
  console.warn = () => {}; try {
    const about = { title: String(config.title), tagline: config.tagline, players: config.players, controls: config.controls, page: config.page, scenes: ['title', 'play', ...Object.keys(config.scenes ?? {})], challenges: T.tableOf(config.challenges), uses }, t = T.hubOf(config.hub, about), head = T.headOf(t, about)
    return { ...head, table: t, first: t.session ? fs.readFileSync(path.join(OWN, 'session.js'), 'utf8') : '', join: t.session ? `/* What the player has set in 52in1, window.AIHubSettings, is read by the engine, which comes packed further down. */\nwindow.__gecoHub=AIHub.active?AIHub.connect(${JSON.stringify(T.askOf(t))}):null` : '', warnings: T.reports.slice(from).filter((r) => r.level === 'warn').map((r) => r.text) }
  } catch (e) { throw e.name === 'GecoError' ? new UsageError(e.message.split('\n  Fix: ')[0], e.fix) : e } finally { console.warn = warn }
}

// ---- rounds in the harness ----
/** What each check of the harness that failed means for a game made with this engine: the check, and what to do. */
const WHY = [
  [/^the game named|^head metas/, 'The page says nothing of 52in1. Give the game hub: { genre, goal, play: [ … ] } and build it again.'],
  [/^every copy says hello|says hello$/, 'The page did not ask for its round within ten seconds. An error in page/first.js or an early script stops it: see the messages below.'],
  [/^ready without a key|ready without a key press/, 'The scene did not stand in time. ./geco check <game> tells what is wrong with it; a scene that waits for the player before it is built never gets there: leave that out where g.challenge is set.'],
  [/reports its progress/, 'Nothing was counted. Say what: hub: { score: (g, p) => g.state.coins, label: \'coins\' }.'],
  [/ends with a valid result|its result adds up|result adds up/, 'The round did not end as it should: look for errors in what the game does when it is over.'],
  [/other players keep moving|do not jump|shown close behind|draws the other players where|own player moves before/, 'How the others move is the engine\'s work. In a shared world a game that moves its hero by itself, in place of g.character, g.creature or g.vehicle, gives up what the engine does for it. If the machine was busy, run it again alone.'],
  [/sends at least/, 'The page drew too few pictures to keep up, or was stopped by an error.'],
  [/errors, dialogs/, 'The game threw an error, or opened a window: see the message.'],
  [/client had nothing to warn/, 'The client dropped a message.'],
]
const list = (n, all) => all.filter((x) => x >= n[0] && x <= n[1])
/** The rounds that the hub's own test plays with a game: every way at each number of players, a host who leaves, another host, a host without a player, each size of challenge, and every challenge. */
export function roundsOf(table, sizes, only = {}) {
  const out = []; for (const w of table.online) {
    const most = w.seats[1], add = (n, more = {}) => { if (n >= w.seats[0] && n <= most && !out.some((r) => r.way === w && r.n === n && JSON.stringify(r.more) === JSON.stringify(more))) out.push({ way: w, n, more }) }, last = Math.min(most, w.where === 'ghost' || w.where === 'shared-world' ? 3 : 2)
    if (w.where === 'moments') { for (const n of list(w.seats, [1, 2])) add(n); add(last, { scenario: 'host-leave' }); for (const k of sizes) if (k !== 'moment') add(last, { kind: k }); add(1, { scenario: 'every' }); continue }
    for (const n of list(w.seats, w.where === 'parallel' ? [1, 2] : [2, 3, 4])) add(n); add(last, { scenario: 'host-leave' }); if (w.where === 'shared-world') { add(last, { host: '1' }); add(2, { scenario: 'server' }) }
  }
  return out.filter((r) => (!only.mode || r.way.where === only.mode || r.way.word === only.mode) && (!only.players || r.n === +only.players) && (!only.run || only.run === (r.more.scenario ?? (r.more.host ? 'host' : r.more.kind ?? 'round'))))
}
const nameOf = ({ way, n, more }) => `${way.where}${way.how ? ` ${way.how}` : ''}, ${n} player${n > 1 ? 's' : ''}${more.scenario ? { 'host-leave': ', the first one leaves', server: ', hosted by a copy without a player', every: ', every challenge' }[more.scenario] : more.host ? ', the second one hosts' : more.kind ? `, a ${more.kind} challenge` : ''}`
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript' }
/** Serves the harness and one page beside it, to this machine alone. */
async function serve(html) {
  const { createServer } = await import('node:http'), server = createServer((q, a) => {
    const name = path.basename(new URL(q.url, 'http://x').pathname), file = name === 'game.html' ? html : path.join(OWN, name); if (!fs.existsSync(file)) { a.writeHead(404).end(); return }
    a.writeHead(200, { 'content-type': `${TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(a)
  }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); return { server, port: server.address().port }
}
/**
 * Plays one round in the harness, with its poor network unless told otherwise: { pass, checks, log, smooth, errors }. page: what the round was played in, still open where keep is set.
 */
export async function round(ctx, port, { way, n, more }, { net = {}, seen = false, look, time = 240000 } = {}) {
  const { newWindow, unseen, patience } = await import('./browser.mjs'), page = await newWindow(ctx), errors = []; if (!seen) await unseen(page)
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()) }); await page.setViewportSize({ width: 1280, height: 800 })
  const q = new URLSearchParams({ game: 'game.html', auto: '1', latency: 150, jitter: 50, loss: 5, upload: 3, players: n, mode: way.where, ...(way.how ? { how: way.how } : {}), ...more, ...net })
  try {
    await page.goto(`http://127.0.0.1:${port}/harness.html?${q}`); if (look) await look(page); await page.waitForFunction(() => document.body.dataset.complete === 'true', null, { timeout: await patience(time), polling: 500 })
    return { ...await page.evaluate(() => ({ pass: window.__hubCheck.pass, checks: window.__hubCheck.checks, log: window.__hubCheck.log ?? '', smooth: window.__hubCheck.smooth ?? null })), errors }
  } catch (e) { const got = await page.evaluate(() => ({ checks: window.__hubCheck?.checks ?? [], log: document.getElementById('log')?.textContent ?? '' })).catch(() => ({ checks: [], log: '' })); return { pass: false, ...got, checks: [...got.checks, { name: 'the round came to its end', pass: false, detail: String(e.message).split('\n')[0] }], errors } } finally { await page.close().catch(() => {}) }
}
/** The command ./geco hub: every round, one after the other, each with its verdict. */
export async function hub(game, flags = {}) {
  const { browser, roomy, mapStack } = await import('./browser.mjs'), { prepare } = await import('./run.mjs'), b = await prepare(game), t = game.html ? undefined : b.page.hub; for (const w of b.warnings) console.log('warning: ' + w)
  if (!t) throw new UsageError(`${game.name} says nothing of 52in1.`, "Add it: game({ hub: { genre: 'Racing', goal: 'Cross the line first', play: ['parallel', 'ghost 2-4'] } }). ./geco docs 52in1")
  if (!t.table.session) throw new UsageError(`${game.name} is not played in sessions of 52in1: hub.play is empty.`, "Name a way: play: ['parallel'].")
  const sizes = t.tags.filter(([k]) => /^hub:(moment|short|medium|long)$/.test(k)).map(([k]) => k.slice(4)), rounds = roundsOf(t.table, sizes, { mode: flags.mode, players: flags.players, run: flags.run }); if (!rounds.length) throw new UsageError(`No round is played like that.`, `Ways: ${t.table.online.map((w) => w.word).join(', ')}, at ${t.table.online.map((w) => w.seats.join('-')).join(', ')} players.`)
  const most = Math.max(...rounds.map((r) => r.n + (r.more.scenario === 'server' ? 1 : 0))), ctx = await roomy(await browser(), most, b.file), { server, port } = await serve(b.file); let bad = 0
  console.log(`${game.name} in the harness of 52in1: ${rounds.length} rounds, messages take 100 to 200 ms and one in twenty is lost.`)
  try {
    for (const r of rounds) {
      const t0 = Date.now(), x = await round(ctx, port, r, { net: flags.clean ? { latency: 20, jitter: 5, loss: 0 } : {} }), wrong = x.checks.filter((c) => !c.pass && c.held !== false), notes = x.checks.filter((c) => !c.pass && c.held === false), blind = x.checks.filter((c) => /was not measured/.test(c.name))
      console.log(`${x.pass ? 'pass' : 'FAIL'}  ${nameOf(r)}  (${x.checks.length} checks, ${Math.round((Date.now() - t0) / 1000)} s)`); if (!x.pass) bad++
      for (const c of [...wrong, ...notes]) { console.log(`      ${c.held === false ? 'note' : '✗'} ${c.name}${c.detail ? `: ${String(c.detail).slice(0, 400)}` : ''}`); const why = WHY.find(([is]) => is.test(c.name)); if (why && c.held !== false) console.log(`        ${why[1]}`) }
      for (const c of blind) console.log(`      ${c.name}`); for (const e of [...new Set(x.errors)].slice(0, 4)) console.log(`      ${mapStack(b, { text: e }).split('\n').slice(0, 3).join('\n      ')}`)
      if (flags.log && !x.pass || flags.log === 'all') console.log(String(x.log).split('\n').slice(-60).map((l) => '        ' + l).join('\n'))
    }
  } finally { server.close(); await ctx.close() }
  console.log(bad ? `${bad} of ${rounds.length} rounds failed.` : `All ${rounds.length} rounds pass.`); return !bad
}
