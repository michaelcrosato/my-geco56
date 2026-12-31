// ./geco check and ./geco test.
import fs from 'node:fs'
import path from 'node:path'
import { buildGame, findGame, UsageError } from './build.mjs'
import { loadCatalog } from './catalog.mjs'
import { namedIn, surfaces, told, unknownOf } from './strangers.mjs'
import { DEVICES } from './browser.mjs'
import { lines, openPlay, printProblems, stopped } from './session.mjs'
import { readConfig } from './config.mjs'
import { place } from './names.mjs'
import { change, faint, forget, light, sheets, stand } from './sheet.mjs'
import { voiceSummary } from './voice.mjs'
import { tryAll, verdict } from './dares.mjs'
import { PLAY_SCREENS, TITLE_SCREENS } from './screens.mjs'
import { again, codeFiles, hint, json, lanes, LEVELS, LOOKS, need, opening, pool, prepare, rel, say, sheetOf, shotsOf, tuned, twice, typed, viewed } from './run.mjs'
import { bareCode, doubles, drawing, fills, goals, grows, idleThings, lateThings, ownHands, playRounds, sounds, strange, unkept } from './critic.mjs'

export const testFiles = (game) => { const dir = path.join(game.dir, 'tests'); return !game.html && fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(ts|js|mjs)$/.test(f)).sort().map((f) => path.join(dir, f)) : [] }
/** A test that gives itself health, things or a place near the end says nothing about how fast the game can be won. */
const HELPED = /\.pos\s*(=[^=]|\.(set|copy|add|[xyz]\s*[-+]?=[^=]))|\.hp\s*=[^=]|\bstate(\.\w+|\[[^\]]*\])+\s*([-+*/]?=[^=]|\+\+|--)|\.win\(/
/** What a test may say about itself. */
const OWN = ['device', 'seed', 'scene', 'params', 'tune', 'quality', 'limit']

/** ./geco test. Returns how many failed. */
export async function test(args, flags) {
  const game = findGame(args[0]), files = testFiles(game); if (!files.length) throw none(game); await hint(!flags.shots); return runTests(game, files, await prepare(game, { tests: files }), flags, args[1])
}
const none = (game) => new UsageError(`${game.name} has no tests.`, `Write ${rel(path.join(game.dir, 'tests', 'play.ts'))}:\n    import { test } from 'geco/test'\n    test('can be won', async (t, g) => { await t.goTo('exit'); t.expect(g.won) })\n  Methods: ./geco docs testing`)
/** made hears which challenges the tests have cleared, notes what a critic would say of them, tell every line. most: so many at once. */
async function runTests(game, files, b, flags, only, made, notes = [], tell = console.log, most) {
  const file = path.join(shotsOf(game), 'test.jpg'); forget(file)
  const begin = (o = {}, sees = !!flags.shots) => { const wrong = Object.keys(o).find((k) => !OWN.includes(k)); if (wrong) throw new UsageError(`A test has the option "${wrong}", which does not exist.`, `Options: ${OWN.join(', ')}. Example: test('…', fn, { device: 'phone' }).`); if (o.device && !DEVICES[o.device]) throw new UsageError(`A test asks for the device "${o.device}".`, `Use one of: ${Object.keys(DEVICES).join(', ')}.`); return need(b, { device: o.device ?? 'desktop', sees, tool: { scene: o.scene ?? 'play', quality: o.quality ?? 'low', ...(o.seed !== undefined ? { seed: o.seed } : {}), ...(o.params ? { params: o.params } : {}), ...tuned(flags.tune, o.tune) } }) }
  // The page that lists the tests also plays the first one.
  let first = await begin(); const list = await first.page.evaluate(() => (window.__gecoTests ?? []).map((t, i) => ({ name: t.name, o: t.o, i, src: String(t.fn) }))), pick = list.filter((t) => !only || t.name.toLowerCase().includes(String(only).toLowerCase()))
  if (!pick.length) { const p = await first.problems(); await first.close(); printProblems(p); throw new UsageError(list.length ? `No test is called "${only}".` : 'The test files hold no tests.', list.length ? `Tests: ${list.map((t) => t.name).join(' | ')}` : "Each file calls test('what holds', async (t, g) => { … }), with test from 'geco/test'.") }
  const looks = (t) => !!flags.shots || LOOKS.test(t.src), plain = pick.findIndex((t) => !Object.keys(t.o).some((k) => k !== 'limit') && looks(t) === !!flags.shots), t0 = Date.now(); if (plain < 0) { await first.close(); first = undefined }
  for (const t of list) t.helped = HELPED.test(t.src)
  const once = (t, sees, ready) => again(async () => {
    const t1 = Date.now(), had = !!ready, s = ready ?? await begin(t.o, sees); ready = undefined /* one that has died is not ready again */; await s.page.evaluate(() => window.__gecoWatch()); const r = await s.pilot(`window.__gecoTests[${t.i}].fn`, { limit: +(flags.limit ?? t.o.limit ?? 150) }), time = await s.played(), problems = (await s.problems()).filter((p) => p.level === 'error')
    if (r.error && s.sees) await s.shoot('failed here'); const seen = s.dead ? undefined : await s.page.evaluate(() => window.__gecoSeen()).catch(() => undefined), x = { sees: s.sees || s.dead /* there is no picture of a page that is caught in a loop */, wins: t.helped ? [] : seen?.wins ?? [], dares: t.helped ? [] : seen?.dares ?? [], ways: seen?.ways, t, r, time, problems, out: lines(r, s, 25), shots: s.shots.map((k) => ({ ...k, label: `${t.name}: ${k.label}` })), ms: Date.now() - t1 - (had ? 0 : s.ctx.waited) }; await s.close(); return x
  })
  let failed = 0; const told = new Set(), done = await pool(pick, async (t, i) => {
    const x = await once(t, looks(t), i === plain ? first : undefined); if (x.sees || !x.r.error) return x
    // It stopped unseen: once more for the picture, if that is quickly done, or because a helper of the test wants to look at something.
    if (x.time < 20 || /Nothing is drawn on this page/.test(x.r.error.message)) { tell(`     "${t.name}" ${x.time < 20 ? `stopped (${x.r.error.message.split('\n')[0].slice(0, 200)}), and` : 'looks at something, and so'} is played once more, drawn this time …`); return once(t, true) }
    x.out.push(`It was played unseen. A picture of where it stopped: ./geco test ${game.name} '${t.name}' --shots`); return x
  }, ({ t, r, problems, time, out, ms }) => {
    const bad = r.error || problems.length; if (bad) failed++; tell(`${bad ? 'FAIL' : 'ok  '} ${t.name}  (${time.toFixed(0)} s of play in ${(ms / 1000).toFixed(1)} s)`)
    const fresh = out.filter((l) => !told.has(l)); for (const l of out) told.add(l) // what several tests say is said once
    for (const l of [...fresh, ...(r.error ? stopped(r.error) : []), ...problems.slice(0, 4).flatMap((p) => `ERROR: ${p.text}`.split('\n'))]) tell('     ' + l)
  }, most ?? await lanes(!flags.shots))
  tell(`${pick.length - failed} of ${pick.length} tests passed, ${done.reduce((a, d) => a + d.time, 0).toFixed(0)} s of play in ${((Date.now() - t0) / 1000).toFixed(0)} s.`)
  for (const n of [...easyStars(done.flatMap((d) => d.wins)), ...signs(done.map((d) => d.ways))]) { tell('note: ' + n); notes.push(n) }
  if (made) for (const id of done.flatMap((d) => d.dares)) made.add(id)
  const shots = done.flatMap((d) => d.shots); for (const f of shots.length ? await sheets(shots, file) : []) tell(rel(f)); return failed
}
const seconds = (t) => { const m = /(?:(\d+):)?(\d+(?:\.\d+)?)/.exec(t ?? ''); return m ? (+m[1] || 0) * 60 + +m[2] : 0 }, clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** Star times that ask for nothing compared with the best run of the tests. wins: what the page saw when g.win() was called. */
export function easyStars(wins) {
  const best = new Map(); for (const w of wins) {
    const facts = Object.entries(w.facts ?? {}), goal = facts.find(([k, v]) => /\b(star|gold|par|target)\b/i.test(k) && /time|\d:\d\d/i.test(k + v)), said = goal ? goal[1] : /\b(?:star|gold|par|target)\b[^\d·]{0,14}?((?:\d+:\d\d|\d+(?= ?s\b))(?:\.\d+)?)/i.exec(w.card ?? '')?.[1], own = facts.find(([k, v]) => /^(your |run )?time$/i.test(k) && /^\d+(:\d\d)?(\.\d+)?( ?s)?$/.test(v)); if (!said || !own) continue
    const id = [w.params?.mode, w.params?.level].filter((x) => x !== undefined).join(' ') || 'the game', time = seconds(own[1]), star = seconds(said); if (time > 1 && star > 1 && !(best.get(id)?.time <= time)) best.set(id, { time, star })
  }
  const easy = [...best].filter(([, b]) => b.star > b.time * 1.6); return easy.length ? [`The star time asks for nothing: ${easy.map(([id, b]) => `${id} ${clock(b.star)}, though a test wins in ${clock(b.time)}`).join('; ')}.\n  Fix: give the star at 1.3 to 1.5 times the best run: ${easy.map(([id, b]) => `${id} ${clock(b.time * 1.4)}`).join(', ')}.`] : []
}

/** Are players told where to go, and rightly? ways: what the pages saw, one for each game that was played. */
export function signs(ways) {
  const all = ways.filter(Boolean), bare = new Map(), out = []; for (const w of all) for (const [text, s] of w.bare) bare.set(text, Math.max(bare.get(text) ?? 0, s))
  const none = [...bare].filter(([, s]) => s >= 10).map(([t]) => `"${t.replace(/\*/g, '')}"`); if (none.length) out.push(`${none.length > 1 ? 'The goals' : 'The goal'} ${none.slice(0, 3).join(', ')} stood there for 10 s, and nothing showed where.\n  Fix: Say where: g.hud.goal('Talk to the miller', { at: miller }), or what it is about: { of: 'key' }. If to find it is the game: { at: null }.`)
  for (const { led } of all) {
    const sum = (k) => led.reduce((n, w) => n + w[k], 0), run = sum('run'), back = sum('back'); if (run < 10 || back < run * 0.65) continue
    // A sign that is set where the player just is, and from then on only gets further away, shows what lies behind them.
    const late = led.filter((w) => w.min < 9 && w.last > w.min + 8 && w.last > w.first), share = `for ${back.toFixed(0)} of the ${run.toFixed(0)} s in which the player ran`, name = (late[0] ?? led[0]).name
    if (late.length) out.push(`The sign to ${name} lay behind ${share}, and they had been there before.\n  Fix: Does it still show the last place? Lead to the next one once the state has changed: g.guide(next). A loop cannot get it wrong: for (const gate of gates) { m.goal('…', { at: gate }); await m.near(gate, 6) }.`)
    else if (led[0].away) out.push(`The sign to ${name} lay behind ${share}: at the start they look the other way.\n  Fix: Let them look towards it when they begin, rot: Math.atan2(dx, dz), or put it ahead of them.`); break
  } return out
}

/** What works in other engines and breaks here: pausing, bots, replays and online play all count in the game's own time. */
/** Something the engine is given is cast: g.creature({ … } as any), also at the end of a list over several lines. */
const CAST = /\bg\.[\w.]+\([^;]*[\w}\]] as (any|never)\s*[,)]|^\s*[}\]]+ as (any|never)\s*[,)]/
const FOREIGN = [[/\bset(Timeout|Interval)\s*\(/, 'setTimeout or setInterval', 'Use g.after(seconds, fn), g.every(seconds, fn) or await g.wait(seconds): they stop with the pause menu and the scene.'], [/\b(Date\.now|performance\.now|new Date)\b/, 'the clock of the computer', 'Use g.time, the seconds since the scene started.'], [/\brequestAnimationFrame\s*\(/, 'requestAnimationFrame', 'Use g.frame((dt) => …) for looks and g.update((dt) => …) for rules.'], [/addEventListener\(\s*['"](key|mouse|pointer|touch|click|gamepad)/, 'its own listeners for keys, mouse or touch', 'List the actions in controls and read g.input: then controllers, phones, bots and online players work too.'], [/\blocation\.(reload|assign|replace)\s*\(|\blocation\.href\s*=[^=]/, 'location to load a page', "A new round is g.restart(), the title g.go('title'): the page stays."], [/\blocalStorage\b/, 'localStorage', 'Write to g.save instead: g.save.best = 12. It is kept between visits.']]

/** Three notes with the same cure say enough. */
export function brieflyOnce(notes) {
  const kinds = new Map(); for (const n of new Set(notes)) { const [what, fix = ''] = n.split('\n  Fix: '), l = kinds.get(fix || what) ?? []; l.push(what); kinds.set(fix || what, l) }
  return [...kinds].map(([fix, l]) => l.slice(0, 3).join('\nnote: ') + (l.length > 3 ? `\nnote: … and ${l.length - 3} more of this kind.` : '') + (fix === l[0] ? '' : `\n  Fix: ${fix}`))
}
/** Kills whoever is played. Gives a name if ten seconds later the round still goes on, nobody has come back and nothing is asked. */
const DIES = String(async (t) => {
  const { g } = t, me = g.player.entity; if (!me?.alive || !(me.maxHp > 0) || !isFinite(me.maxHp) || g.over) return; const start = g.sceneName, n = g.clock.tick; me.hp = 0; me.die(); if (me.alive) return
  for (let i = 0; i < 20; i++) { await t.wait(0.5); if (g.over || g.sceneName !== start || g.clock.tick < n || g.ui.busy || g.players.some((p) => p.entity?.alive)) return } return me.name || 'The hero'
})
/**
 * What nobody looks at: a phone that somebody puts down for a minute and on which they then play round after round, to see what each leaves behind; then every level and mode of the menu, which has to begin at least.
 * Gives { played, first, rounds, found, levels: { of, begun }, problems }. seconds: how long levels are begun, limit: how long each step of all this may take, both in real time.
 */
export async function unseenPlay(b, flags = {}, { scene = 'play', params = {}, hands, seconds = 40, limit = 60 } = {}) {
  const s = await need(b, { ...opening(flags, b), device: b.config?.orientation === 'landscape' ? 'phone' : 'portrait', sees: false, tool: { lenient: true, quality: 'low', scene, params, ...(flags.seed ? { seed: flags.seed } : {}) } })
  const x = { played: 0, rounds: [], levels: { of: 0, begun: 0 }, problems: [] }, go = (js) => s.pilot(`async (t) => { ${js} }`, { limit }), told = async () => (await s.problems()).filter((p) => !x.problems.some((q) => q.text === p.text)), ends = []
  // A page that is caught in a loop, or that was loaded anew, tells nothing any more: what became of it is told here.
  const over = (what, r) => { if (r.crashed) throw Object.assign(new Error(r.error.message), { crashed: true }); const end = s.dead || r.anew; if (end) ends.push({ level: 'error', text: r.anew ? `${what} loaded its page anew.\n  Fix: g.restart() begins a new round and g.go('title') leads to the title; the page stays.` : `${what} ${stopped(r.error).join('\n')}` }); return end }
  try {
    await s.page.evaluate((own) => { window.__gecoWatch({ idle: true }); window.__gecoOwn = own }, hands)
    if (over('While nobody touches anything, the game', await go('await t.wait(60)'))) return { ...x, problems: [...await told(), ...ends] }
    x.played = await s.played(); x.first = await s.page.evaluate(() => window.__gecoSeen().first); await s.page.evaluate(() => window.__gecoCritic()); const r = await playRounds(s, scene, params); x.rounds = r.out
    if (over(`Played ${r.out.length + 1} times without leaving the page, the game`, r)) return { ...x, problems: [...await told(), ...ends] }
    x.found = { ...await s.page.evaluate(() => window.__gecoFound()), label: 'upright phone' }; x.problems = await told()
    const levels = await s.page.evaluate(LEVELS), t0 = Date.now(); x.levels.of = levels.length; for (const l of levels) {
      if (Date.now() - t0 > seconds * 1000) break; const run = say(l.params), gone = over(`In ${run}, the game`, await go(`await t.start(${JSON.stringify(l.scene)}, ${JSON.stringify(l.params)}); await t.wait(0.5)`))
      x.problems.push(...(await told()).map((p) => ({ ...p, run }))); if (gone) break; x.levels.begun++
    }
    // Whoever plays dies: does anything come of it?
    if (!ends.length && !hands) { const r = await s.pilot(`async (t) => { window.__gecoDead = undefined; await t.start(${JSON.stringify(scene)}, ${JSON.stringify(params)}); await t.wait(1); window.__gecoDead = await (${DIES})(t) }`, { limit }); if (!r.error && !s.dead) x.dead = await s.page.evaluate(() => window.__gecoDead); x.problems.push(...await told()) }
    return { ...x, problems: [...x.problems, ...ends] }
  } finally { await s.close() }
}
/** ./geco check: everything at once. */
export async function check(args, flags) {
  const game = findGame(args[0]), t0 = Date.now(), notes = [], file = sheetOf(game, flags, 'check'), files = testFiles(game), params = flags.params ? json(flags.params, '--params', '{"level":3}') : {}; forget(file)
  // Types take two seconds, a run minutes, and a wrong call mostly stops it: nobody waits for that.
  const types = game.html ? [] : await typed(game, flags.anyway ? 12 : 25); if (types.length && !flags.anyway) { process.exitCode = 1; const names = await surfaces((await readConfig(game.entry).catch(() => ({ files: [game.entry] }))).files, loadCatalog()); if (names.length) console.log(`Unknown names, ${names.length}:\n${names.join('\n')}`); console.log(`NOT READY: the game was not run, because wrong types mostly stop it sooner or later. Correct them and check again; with --anyway it runs as it is.`); return }
  const testing = files.length ? buildGame(game, { tests: files }).catch((e) => e) : undefined, [b] = await Promise.all([buildGame(game), hint()])
  if (types.unknown) notes.push('The types were not checked: see the warning at the top.'); for (const w of b.warnings) notes.push(w)
  let hands = ownHands(b); const found = [], shots = [], all = [], audits = [], note = (what, fix) => { if (!(b.finished || hands) || !/never calls g\.win|There is no music/.test(what) && !(b.config?.controls === false && /uses its own listeners/.test(what))) notes.push(fix ? `${what}\n  Fix: ${fix}` : what) }, scene = String(flags.scene ?? 'play')
  /** body: how the hero stands out is measured as well, which takes one more picture. */ const audit = async (s, label, when, body = false, more = {}) => { audits.push([label, when, { ...await s.page.evaluate(() => window.__gecoAudit()), faint: await faint(s.page), stand: body ? await stand(s.page) : null, ...more }]) }
  /** One device: a computer, or a phone that is held sideways first and then upright, which has to translate its shaders only once. A page that the system has ended is opened once more. */ const visit = (ways, started) => twice(async () => { const open = []; try { return await look(ways, started, open) } finally { for (const s of open) await s.close() } })
  const look = async (ways, started, open) => {
    const s = await need(b, { ...opening(flags, b), device: ways[0][0], tool: { lenient: true, ...(flags.seed ? { seed: flags.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}), ...tuned(flags.tune) } }); open.push(s)
    if (ways[0][0] === 'desktop') { const l = await s.page.evaluate(unknownOf, namedIn(codeFiles(b))); if (l.length) { const names = told(l, loadCatalog(), await s.page.evaluate(() => window.__geco.g.fx?.names?.() ?? [])); process.exitCode = 1; console.log(`Unknown names, ${names.length}:\n${names.slice(0, 20).join('\n')}\n  Search: ./geco find old lantern, wolf howl`) } }
    await s.page.evaluate((own) => { window.__gecoWatch(); window.__gecoCritic(); const { controls, menu } = window.__geco.g.config; return window.__gecoOwn = own ?? (controls === false || menu === false ? { why: controls === false ? 'controls: false' : 'menu: false', codes: [] } : null) }, hands).then((h) => { hands = h ?? undefined }); const step = async (js) => { const r = await s.pilot(js, { limit: 60 }); if (r.error) throw Object.assign(new UsageError(`On the ${label}, ${stopped(r.error).slice(1).join('\n').trim()}`, 'Correct this first.'), { told: true, crashed: r.crashed }) }
    let label = ways[0][2]; const name = await s.page.evaluate(() => window.__geco.g.sceneName), dares = await s.page.evaluate(() => (window.__geco.g.challenges?.list ?? []).map((c) => c.id)); started?.(dares.length); for (const way of ways) {
    const [device, secs] = way; label = way[2]; if (way !== ways[0]) { if (!flags.size) await s.page.setViewportSize({ width: DEVICES[device].width, height: DEVICES[device].height }); await step(`async (t) => { await t.start(${JSON.stringify(name)}) }`) }
    await step('async (t) => { await t.wait(1) }'); if (name !== 'play') { await s.shoot(`${label} title`); await audit(s, label, 'title'); await step(TITLE_SCREENS) }
    await step(`async (t) => { await t.start(${JSON.stringify(scene)}, ${JSON.stringify(params)}); await t.wait(1.5) }`); await s.shoot(`${label} 1.5 s`); if (scene !== 'title' && await s.page.evaluate(() => window.__geco.g.sceneName) === 'title') note('Whoever presses Play is back on the title a moment later.', `Something leaves the scene "${scene}" as soon as it has begun: look for g.go('title').`); await audit(s, label, 'start', true); if (device === 'desktop') await step(PLAY_SCREENS)
    let still = s.shots.at(-1).png
    for (const at of secs) { const w = await s.worked(), n = await s.played(); await step(`async (t) => { window.__ms = await window.__gecoMonkey(${at}) }`); const ms = (await s.worked() - w) * 1000 / Math.max(1, (await s.played() - n) * 60); await s.shoot(`${label} after ${at} s of random play`); const png = s.shots.at(-1).png; await audit(s, label, 'play', at === secs.at(-1), { ms: Math.min(ms || Infinity, await s.page.evaluate(() => window.__ms)) /* what it works, or what the clock says where that is less */ }); if (device === 'desktop' && await change(still, png) < 0.004) note('The picture hardly changed during play.', 'Check that the player can move, and that something moves by itself.'); still = png }
    found.push({ ...await s.page.evaluate(() => window.__gecoFound()), label })
    if (device === 'desktop') { const l = await light(still); if (l.mean < 0.09) note(`The picture is very dark (average brightness ${(l.mean * 100).toFixed(0)}%).`, "Add lamps with g.light, choose an earlier hour in g.sky, or raise post: { exposure }."); if (l.bright > 0.3) note(`${(l.bright * 100).toFixed(0)}% of the picture is burnt out to white.`, 'Lower post: { exposure } or bloom, or use darker materials.') }
    // Everything the display may hold at once, as it comes about sooner or later: what lies on what?
    const fill = () => s.page.evaluate((k) => window.__gecoCrowd(k ?? undefined), kinds)
    if (kinds !== null) { if (await fill() || (await step(`async (t) => { await t.start(${JSON.stringify(scene)}, ${JSON.stringify(params)}); await t.wait(1) }`), await fill())) { const a = await s.page.evaluate(() => window.__gecoAudit()); a.out = a.out.filter((x) => FULL.test(x)); audits.push([label, 'with everything on the display at once', { ...a, faint: [], stand: null }]); if (a.out.length) { await s.page.evaluate(() => window.__geco.draw(0)); await s.shoot(`${label}: everything at once`) } } }
    // One of its challenges, another one on every device.
    const dare = dares.length && dares[['desktop', 'phone', 'portrait'].indexOf(device) % dares.length]; if (dare) { await step(`async (t) => { await t.start('challenge', '${dare}'); await t.wait(1) }`); await s.shoot(`${label}, challenge ${dare}`); await audit(s, label, 'challenge') }
    }
    return { shots: s.shots, problems: await s.problems(), played: await s.played(), seen: await s.page.evaluate(() => window.__gecoSeen()) }
  }
  const FULL = / lies on | is cut: | column of single words/, own = codeFiles(b).map((f) => fs.readFileSync(f, 'utf8')).join('\n'), kinds = fills(own)
  // The computer goes first: a game that does not start there says so once, not three times.
  let begun; const ready = new Promise((r) => { begun = r }), one = visit([['desktop', [6, 14], 'computer']], begun); await Promise.race([ready, one]); const cleared = new Set(), said = []
  // From here on everything goes on at once: what draws waits for the card most of the time, and what does not is done meanwhile.
  const tests = testing?.then((t) => { if (t instanceof Error) throw t; return runTests(game, files, t, flags, undefined, cleared, notes, (l) => said.push(l), 2) }); tests?.catch(() => {}) /* it is waited for below */
  const [idle, dares, ...seenAll] = await Promise.all([twice(() => unseenPlay(b, flags, { scene, params, hands })), await ready ? tryAll(b, flags.seed ? { seed: flags.seed } : {}) : undefined, one, visit([['phone', [5], 'phone'], ['portrait', [5, 14], 'upright phone']])])
  for (const v of seenAll) { shots.push(...v.shots); all.push(...v.problems) } if (idle.found) found.push(idle.found); all.push(...idle.problems, ...dares?.problems ?? [])
  const seen = new Set(); for (const [label, when, a] of audits) {
    for (const x of a.out) { const [what, fix] = x.split('|'); if (!seen.has(what)) { seen.add(what); note(`On the ${label} (${when}): ${what}`, fix) } }
    for (const x of a.faint.slice(0, 4)) if (!seen.has(x.text)) { seen.add(x.text); note(`On the ${label} (${when}): the text "${x.text}" can hardly be read, its contrast to what is behind it is ${x.contrast.toFixed(1)}.`, 'Use a lighter or darker colour, or put a panel behind it; 4.5 is comfortable.') }
  }
  const bareOf = (x) => x.replace(/\d+/g, '#'), known = new Set([...seen].map(bareOf)); for (const f of found) for (const { text, state } of f.words) { const [what, fix] = text.split('|'); if (!known.has(bareOf(what))) { known.add(bareOf(what)); note(`On the ${f.label} (${state}): ${what}`, fix) } }
  // Too small, or too much like what is behind: only when every picture of a device says so.
  const tiny = [['computer', 0.1], ['phone', 0.11]].flatMap(([label, least]) => { const l = audits.filter((x) => x[0] === label && x[2].stand).map((x) => x[2].stand), h = l.sort((a, b) => b.size - a.size)[0]; return h && h.size < (l.length > 1 ? least : least * 0.6) ? [{ label, least, ...h }] : [] })
  if (tiny.length) { const h = tiny.at(-1), most = Math.max(...tiny.map((x) => x.least / x.size)); note(`${tiny[0].name} takes only ${[...new Set(tiny.map((x) => `${(x.size * 100).toFixed(0)}%`))].join(' and ')} of the picture's height in normal play (${tiny.map((x) => x.label).join(', ')}); faces and moves are lost below ${tiny.map((x) => `${x.least * 100}%`).join(' and ')}.`, h.mode === 'free' || h.mode === 'fixed' ? `Bring your camera about ${(most * 1.3).toFixed(1)} times closer.` : `g.camera.follow(hero, { mode: '${h.mode}', distance: ${(h.away / most / 1.25).toFixed(0)} }) instead of ${h.away.toFixed(0)} m, or make the hero taller.`) }
  { const l = audits.filter((x) => x[2].stand?.stands !== undefined).map(([label, when, x]) => [label, when, x.stand]).sort((a, b) => a[2].stands - b[2].stands), low = l.filter((x) => x[2].stands < 13); if (l[0]?.[2].stands < 9 || low.length > l.length / 2) note(`${l[0][2].name} can hardly be told from what is behind (on the ${l[0][0]}, ${l[0][1]}: a difference of ${l[0][2].stands.toFixed(0)}; 25 reads well).`, 'Give the hero colours that the place does not have, light the ground, or calm the background: post: { backdrop: 0.6 }.') }
  const hung = new Map(seenAll.flatMap((v) => [...v.seen.floats.map((f) => [f.who, `${f.who} hangs in the air at ${f.at} while it plays "${f.move}"${f.gap ? `, ${f.gap} m over the ground` : ', with nothing below'} (${f.time} s).|Put something under it, set pos.y to the ground there (g.groundAt(x, z)), or give it a move of the air: flies, 'jump', 'hang'.`]), ...v.seen.resting.map((r) => [r.what + r.at, `${r.what} at ${r.at} stays in the air when ${r.on} below it is broken.|Give it a second support, or let it fall: ${r.on}.on('death', () => …) with body: 'dynamic'.`])])); for (const x of [...hung.values()].slice(0, 4)) note(...x.split('|'))
  for (const n of signs(seenAll.map((v) => v.seen.ways))) notes.push(n)
  const f = idle.first ?? { over: null, bad: [] }, slow = [f.hurt && `is hurt after ${f.hurt.time.toFixed(0)} s${f.hurt.by ? ` (${f.hurt.by})` : ''}`, f.over !== null && `has lost after ${f.over.toFixed(0)} s`, ...f.bad.map((x) => `reads "${x.text}" after ${x.time.toFixed(0)} s`)].filter(Boolean)
  const runs = codeFiles(b).some((x) => /\.runner\s*\(/.test(fs.readFileSync(x, 'utf8'))) /* there one has to step aside from the first seconds on */
  if (!runs && (f.over !== null && f.over < 15 || f.hurt && f.hurt.time < 5)) note(`A player who only looks around ${slow.slice(0, 2).join(' and ')}.`, 'Let nothing hurt, end or run out before the first lesson has been done once: start waves and clocks from it.')
  if (f.won !== undefined) note(`A player who does nothing wins after ${f.won.toFixed(0)} s.`, 'Let g.win() wait for something that only the player can do. A round that ends by the clock may give no stars for it: g.win({ stars: 0 }).')
  if (idle.dead) note(`${idle.dead} can die, and nothing follows: ten seconds later the round still goes on, and no button does anything.`, "Say what comes then: hero.on('death', () => g.lose()), or bring him back: hero.on('death', async () => { await g.wait(2); g.respawn(hero) }).")
  const none = { calls: 0, tris: 0, entities: 0, ms: 0 }, most = (l) => audits.filter((x) => x[0] === l && x[1] === 'play').map((x) => x[2]).reduce((m, a) => a.calls > m.calls ? a : m, none), desk = most('computer'), pocket = most('phone')
  if (pocket.calls > 260) note(`${pocket.calls} draw calls on a phone${viewed(pocket)}.`, `Aim for under 200. Use g.prop and g.scatter for repeated things (they are drawn together), and fewer different people at once.${pocket.views?.most > 100 ? ' Whatever a mirror, a camera or a portal shows is drawn once more: a smaller room, or fewer things in it.' : ''}`); if (pocket.tris > 1.2e6) note(`${(pocket.tris / 1e6).toFixed(1)} million triangles on a phone.`, 'Aim for under a million. Use fewer or simpler models, or a smaller world.')
  if (desk.ms > 7) note(`One step of the game takes ${desk.ms.toFixed(1)} ms; it must stay well under 16.`, 'Look for loops over all entities inside loops over all entities; use g.near and g.nearest.')
  const code = codeFiles(b).map((f) => [f, fs.readFileSync(f, 'utf8')]), bare = bareCode(codeFiles(b))
  if (desk.sounds === 0) note('No sound was played.', "Add g.sfx('…') to the things that happen, and g.music('…'). Search: ./geco find sound jump"); if ((desk.music === '' || desk.music === null && desk.sounds !== null) && !code.some(([, t]) => /\.rhythm\s*\(|\.music\.note\s*\(/.test(t))) note('There is no music.', "Add music: { play: '…' } to game({ … }). Search: ./geco find music calm")
  for (const n of [...lateThings(found, bare), ...sounds(found, bare), ...goals(found), ...drawing(found, b), ...doubles(found), ...bare.length ? idleThings(found, bare, b.config) : [], ...unkept(found), ...grows(idle.rounds, b)]) note(...n)
  for (const [re, what, fix] of FOREIGN) for (const [f, text] of code) { const bare = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/.*$/gm, (c) => ' '.repeat(c.length)), m = re.exec(bare); if (m) { note(`${rel(f)}:${bare.slice(0, m.index).split('\n').length} uses ${what}.`, fix); break } }
  { // a cast of what the engine is given: whoever has the habit switches off the check that finds mistakes
    const l = code.flatMap(([f, t]) => t.split('\n').flatMap((x, i) => CAST.test(x) ? [`${rel(f)}:${i + 1}`] : [])); if (l.length) note(`${l.length} line${l.length > 1 ? 's cast' : ' casts'} what the engine is given with "as any" or "as never" (${l.slice(0, 3).join(', ')}${l.length > 3 ? ' …' : ''}): there nobody finds a misspelt option before the game runs.`, "Take the casts away and see what is left: { kind: foe.kind, pos: foe.at } from a table of levels needs none.")
  }
  { const x = seenAll.find((v) => v.seen.alone)?.seen.alone; if (x && !code.some(([, t]) => /\.(grid|battle|encounter|campaign|siege|town|match|rhythm)\s*\(/.test(t))) note(`The camera follows ${x}, but nothing belongs to the player: signs, sounds, tests and computer players cannot know what is theirs.`, 'Make what your own code moves with g.actor(model, { control: true, step(dt, input, me) { … } }), or say whose it is: g.player.entity = thing. See: ./geco docs actors') }
  if (!code.some(([, t]) => /\b(win|lose|race|cup|match|siege|rhythm|battle|campaign|encounter|runner|days)\s*\(/.test(t))) note('The game never calls g.win() or g.lose().', 'Give it an ending; the engine shows the result and offers to play again.')
  // Played in another language: what stayed as it was, and what cannot be translated as it stands.
  if (flags.lang && !b.finished) { if (!b.texts) note('No text of this game can be translated yet.', "import { game, t } from 'geco', and a t before the backtick of every text that players read: g.hud.toast(t`Mushroom ${n} of ${NEED}`). See: ./geco docs words"); else for (const n of [...b.texts.faults.map((x) => [`${place([x.file, x.at])}: ${x.what}`, x.fix]), ...strange(found, codeFiles(b))]) note(...n) }
  const errors = printProblems(all, 8, Infinity); for (const n of brieflyOnce(notes)) console.log('note: ' + n)
  if (hands) console.log(`Played with real keys, mouse and fingers, because of ${hands.why}. In scripts: t.key('KeyJ'), t.pad(0), t.touch(x, y), t.click('…').`)
  console.log(rel(b.file)); console.log(`Played ${seenAll.reduce((a, v) => a + v.played, 0).toFixed(0)} s in all. On the computer: ${desk.entities} entities, ${desk.ms?.toFixed(2)} ms per step, ${desk.calls} draw calls, ${(desk.tris / 1000).toFixed(0)}k triangles; on a phone ${pocket.calls}${viewed(pocket)} and ${(pocket.tris / 1000).toFixed(0)}k.${slow.length ? ` Who does nothing for a minute ${slow.join(', ')}.` : ''}${idle.levels.of ? ` ${idle.levels.begun} of the ${idle.levels.of} levels and modes of the menu ${idle.levels.begun === 1 ? 'was' : 'were'} begun${idle.levels.begun < idle.levels.of ? `, for more there was no time: ./geco tour ${args[0]}` : ''}.` : ''}`); if (b.voice?.lines) console.log(voiceSummary(b.voice))
  for (const f of await sheets(shots, file)) console.log(`${rel(f)}   (look at it)`)
  if (tests) { const failed = await tests; console.log([`Your tests, in ${files.length > 1 ? `${files.length} files` : rel(files[0])}:`, ...said].join('\n')); if (failed) process.exitCode = 1 } else if (!game.html) console.log('No tests yet. Write one that plays the game through: ./geco docs testing')
  if (dares) { const v = verdict(dares, cleared, game.name); notes.push(...v.notes); console.log(v.line); for (const n of v.notes) console.log('note: ' + n) }
  if (errors || types.length) process.exitCode = 1; const open = [all.some((p) => p.level !== 'error') && 'warnings', notes.length && 'notes'].filter(Boolean).join(' and ')
  console.log(`${process.exitCode ? 'NOT READY: correct the errors above.' : open ? `No errors. Consider the ${open} above.` : 'All good.'}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
}
