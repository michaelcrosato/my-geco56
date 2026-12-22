// ./geco check and ./geco test.
import fs from 'node:fs'
import path from 'node:path'
import { buildGame, findGame, UsageError } from './build.mjs'
import { DEVICES } from './browser.mjs'
import { lines, openPlay, printProblems, stopped } from './session.mjs'
import { change, faint, forget, light, sheets } from './sheet.mjs'
import { typecheck } from './typecheck.mjs'
import { voiceSummary } from './voice.mjs'
import { codeFiles, hint, json, need, pool, prepare, rel, size, typeErrors } from './run.mjs'

const testFiles = (game) => { const dir = path.join(game.dir, 'tests'); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(ts|js|mjs)$/.test(f)).sort().map((f) => path.join(dir, f)) : [] }
/** What a test may say about itself. */
const OWN = ['device', 'seed', 'scene', 'params', 'quality', 'limit']

/** ./geco test. Returns how many failed. */
export async function test(args, flags) {
  const game = findGame(args[0]); await hint(); return runTests(game, testFiles(game), await prepare(game, { tests: testFiles(game) }), flags, args[1])
}
async function runTests(game, files, b, flags, only) {
  if (!files.length) throw new UsageError(`${game.name} has no tests.`, `Write ${rel(path.join(game.dir, 'tests', 'play.ts'))}:\n    import { test } from 'geco/test'\n    test('can be won', async (t, g) => { await t.goTo('exit'); t.expect(g.won) })\n  Methods: ./geco docs testing`)
  const file = path.join(game.dir, 'dist', 'shots', 'test.jpg'); forget(file)
  const begin = (o = {}) => { const wrong = Object.keys(o).find((k) => !OWN.includes(k)); if (wrong) throw new UsageError(`A test has the option "${wrong}", which does not exist.`, `Options: ${OWN.join(', ')}. Example: test('…', fn, { device: 'phone' }).`); if (o.device && !DEVICES[o.device]) throw new UsageError(`A test asks for the device "${o.device}".`, `Use one of: ${Object.keys(DEVICES).join(', ')}.`); return need(b, { device: o.device ?? 'desktop', tool: { scene: o.scene ?? 'play', quality: o.quality ?? 'low', ...(o.seed !== undefined ? { seed: o.seed } : {}), ...(o.params ? { params: o.params } : {}) } }) }
  // The page that lists the tests also plays the first one.
  let first = await begin(); const list = await first.page.evaluate(() => (window.__gecoTests ?? []).map((t, i) => ({ name: t.name, o: t.o, i }))), pick = list.filter((t) => !only || t.name.toLowerCase().includes(String(only).toLowerCase()))
  if (!pick.length) { const p = await first.problems(); await first.close(); printProblems(p); throw new UsageError(list.length ? `No test is called "${only}".` : 'The test files hold no tests.', list.length ? `Tests: ${list.map((t) => t.name).join(' | ')}` : "Each file calls test('what holds', async (t, g) => { … }), with test from 'geco/test'.") }
  const plain = pick.findIndex((t) => !Object.keys(t.o).some((k) => k !== 'limit')), t0 = Date.now(); if (plain < 0) { await first.close(); first = undefined }
  let failed = 0; const done = await pool(pick, async (t, i) => {
    const t1 = Date.now(), s = i === plain ? first : await begin(t.o), r = await s.pilot(`window.__gecoTests[${t.i}].fn`, { limit: +(flags.limit ?? t.o.limit ?? 150) }), time = await s.played(), problems = (await s.problems()).filter((p) => p.level === 'error')
    if (r.error) await s.shoot('failed here'); const x = { t, r, time, problems, out: lines(r, s, 25), shots: s.shots.map((k) => ({ ...k, label: `${t.name}: ${k.label}` })), ms: Date.now() - t1 }; await s.close(); return x
  }, ({ t, r, problems, time, out, ms }) => {
    const bad = r.error || problems.length; if (bad) failed++; console.log(`${bad ? 'FAIL' : 'ok  '} ${t.name}  (${time.toFixed(0)} s of play in ${(ms / 1000).toFixed(1)} s)`)
    for (const l of [...out, ...(r.error ? stopped(r.error) : []), ...problems.slice(0, 4).flatMap((p) => `ERROR: ${p.text}`.split('\n'))]) console.log('     ' + l)
  })
  console.log(`${pick.length - failed} of ${pick.length} tests passed, ${done.reduce((a, d) => a + d.time, 0).toFixed(0)} s of play in ${((Date.now() - t0) / 1000).toFixed(0)} s.`)
  const shots = done.flatMap((d) => d.shots); for (const f of shots.length ? await sheets(shots, file) : []) console.log(rel(f)); return failed
}

/** What works in other engines and breaks here: pausing, bots, replays and online play all count in the game's own time. */
const FOREIGN = [[/\bset(Timeout|Interval)\s*\(/, 'setTimeout or setInterval', 'Use g.after(seconds, fn), g.every(seconds, fn) or await g.wait(seconds): they stop with the pause menu and the scene.'], [/\b(Date\.now|performance\.now|new Date)\b/, 'the clock of the computer', 'Use g.time, the seconds since the scene started.'], [/\brequestAnimationFrame\s*\(/, 'requestAnimationFrame', 'Use g.frame((dt) => …) for looks and g.update((dt) => …) for rules.'], [/addEventListener\(\s*['"](key|mouse|pointer|touch|click|gamepad)/, 'its own listeners for keys, mouse or touch', 'List the actions in controls and read g.input: then controllers, phones, bots and online players work too.'], [/\blocalStorage\b/, 'localStorage', 'Write to g.save instead: g.save.best = 12. It is kept between visits.']]

/** ./geco check: everything at once. */
export async function check(args, flags) {
  const game = findGame(args[0]), t0 = Date.now(), notes = [], file = flags.out ? path.resolve(String(flags.out)) : path.join(game.dir, 'dist', 'shots', 'check.jpg'), files = testFiles(game), params = flags.params ? json(flags.params, '--params', '{"level":3}') : {}; forget(file)
  const testing = files.length ? buildGame(game, { tests: files }).catch((e) => e) : undefined, [types, b] = await Promise.all([typecheck(game), buildGame(game), hint()]); typeErrors(types, 12)
  for (const w of b.warnings) notes.push(w)
  const shots = [], all = [], audits = [], note = (what, fix) => notes.push(fix ? `${what}\n  Fix: ${fix}` : what), scene = String(flags.scene ?? 'play')
  const audit = async (s, label, when, more = {}) => { audits.push([label, when, { ...await s.page.evaluate(() => window.__gecoAudit()), faint: await faint(s.page), ...more }]) }
  const visit = async ([device, secs, label], started) => {
    const s = await need(b, { device, tool: { lenient: true, ...(flags.seed ? { seed: flags.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}) } }); started?.()
    const step = async (js) => { const r = await s.pilot(js, { limit: 60 }); if (r.error) throw Object.assign(new UsageError(`On the ${label}, ${stopped(r.error).slice(1).join('\n').trim()}`, 'Correct this first.'), { told: true }) }
    const name = await s.page.evaluate(() => window.__geco.g.sceneName); await step('async (t) => { await t.wait(1) }'); if (name !== 'play') { await s.shoot(`${label} title`); await audit(s, label, 'title') }
    await step(`async (t) => { await t.start(${JSON.stringify(scene)}, ${JSON.stringify(params)}); await t.wait(1.5) }`); await s.shoot(`${label} 1.5 s`); await audit(s, label, 'start')
    let still = s.shots.at(-1).png
    for (const at of secs) { await step(`async (t) => { window.__ms = await window.__gecoMonkey(${at}) }`); await s.shoot(`${label} after ${at} s of random play`); const png = s.shots.at(-1).png; await audit(s, label, 'play', { ms: await s.page.evaluate(() => window.__ms) }); if (device === 'desktop' && await change(still, png) < 0.004) note('The picture hardly changed during play.', 'Check that the player can move, and that something moves by itself.'); still = png }
    if (device === 'desktop') { const l = await light(still); if (l.mean < 0.09) note(`The picture is very dark (average brightness ${(l.mean * 100).toFixed(0)}%).`, "Add lamps with g.light, choose an earlier hour in g.sky, or raise post: { exposure }."); if (l.bright > 0.3) note(`${(l.bright * 100).toFixed(0)}% of the picture is burnt out to white.`, 'Lower post: { exposure } or bloom, or use darker materials.') }
    const x = { shots: s.shots, problems: await s.problems(), played: await s.played() }; await s.close(); return x
  }
  // The computer goes first: a game that does not start there says so once, not four times.
  let begun; const ready = new Promise((r) => { begun = r }), one = visit(['desktop', [6, 14], 'computer'], begun); await Promise.race([ready, one])
  const seenAll = await Promise.all([one, ...[['phone', [5], 'phone'], ['portrait', [], 'upright phone'], ['tv', [], 'TV']].map((v) => visit(v))]); for (const v of seenAll) { shots.push(...v.shots); all.push(...v.problems) }
  const seen = new Set(); for (const [label, when, a] of audits) {
    for (const x of a.out) { const [what, fix] = x.split('|'); if (!seen.has(what)) { seen.add(what); note(`On the ${label} (${when}): ${what}`, fix) } }
    for (const x of a.faint.slice(0, 4)) if (!seen.has(x.text)) { seen.add(x.text); note(`On the ${label} (${when}): the text "${x.text}" can hardly be read, its contrast to what is behind it is ${x.contrast.toFixed(1)}.`, 'Use a lighter or darker colour, or put a panel behind it; 4.5 is comfortable.') }
  }
  const none = { calls: 0, tris: 0, entities: 0, ms: 0 }, most = (l) => audits.filter((x) => x[0] === l && x[1] === 'play').map((x) => x[2]).reduce((m, a) => a.calls > m.calls ? a : m, none), desk = most('computer'), pocket = most('phone')
  if (pocket.calls > 260) note(`${pocket.calls} draw calls on a phone.`, 'Aim for under 200. Use g.prop and g.scatter for repeated things (they are drawn together), and fewer different people at once.'); if (pocket.tris > 1.2e6) note(`${(pocket.tris / 1e6).toFixed(1)} million triangles on a phone.`, 'Aim for under a million. Use fewer or simpler models, or a smaller world.')
  if (desk.ms > 7) note(`One step of the game takes ${desk.ms.toFixed(1)} ms; it must stay well under 16.`, 'Look for loops over all entities inside loops over all entities; use g.near and g.nearest.')
  if (desk.sounds === 0) note('No sound was played.', "Add g.sfx('…') to the things that happen, and g.music('…'). Search: ./geco find sound jump"); if (desk.music === '' || desk.music === null && desk.sounds !== null) note('There is no music.', "Add music: { play: '…' } to game({ … }). Search: ./geco find music calm")
  const code = codeFiles(game.dir).map((f) => [f, fs.readFileSync(f, 'utf8')])
  for (const [re, what, fix] of FOREIGN) for (const [f, text] of code) { const bare = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/.*$/gm, (c) => ' '.repeat(c.length)), m = re.exec(bare); if (m) { note(`${rel(f)}:${bare.slice(0, m.index).split('\n').length} uses ${what}.`, fix); break } }
  if (!code.some(([, t]) => /\b(win|lose)\s*\(/.test(t))) note('The game never calls g.win() or g.lose().', 'Give it an ending; the engine shows the result and offers to play again.')
  const errors = printProblems(all); for (const n of notes) console.log('note: ' + n)
  console.log(`${rel(b.file)}  ${size(b.html.length)}. Biggest: ${b.sizes.filter(([k]) => k !== 'data:rapier').slice(0, 4).map(([k, n]) => `${k} ${size(n)}`).join(', ')}.`); console.log(`Played ${seenAll.reduce((a, v) => a + v.played, 0).toFixed(0)} s in all. On the computer: ${desk.entities} entities, ${desk.ms?.toFixed(2)} ms per step, ${desk.calls} draw calls, ${(desk.tris / 1000).toFixed(0)}k triangles; on a phone ${pocket.calls} and ${(pocket.tris / 1000).toFixed(0)}k.`); if (b.voice?.lines) console.log(voiceSummary(b.voice))
  for (const f of await sheets(shots, file)) console.log(`${rel(f)}   (look at it)`)
  if (testing) { const t = await testing; if (t instanceof Error) throw t; if (await runTests(game, files, t, flags)) process.exitCode = 1 } else console.log('No tests yet. Write one that plays the game through: ./geco docs testing')
  if (errors || types.length) process.exitCode = 1
  console.log(`${process.exitCode ? 'NOT READY: correct the errors above.' : notes.length ? 'No errors. Consider the notes above.' : 'All good.'}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
}
