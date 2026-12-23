// ./geco play: any number of scripts, times params, seeds and devices; one build, one browser, one sheet.
import fs from 'node:fs'
import path from 'node:path'
import { findGame, UsageError } from './build.mjs'
import { DEVICES } from './browser.mjs'
import { compile, lines, printProblems, stopped } from './session.mjs'
import { forget, sheets } from './sheet.mjs'
import { hint, json, LEVELS, need, pool, prepare, rel, say, summary } from './run.mjs'

export function devices(flags, otherwise = 'desktop') { const l = String(flags.device ?? otherwise).split(','); for (const d of l) if (!DEVICES[d]) throw new UsageError(`There is no device "${d}".`, `Use one or more of: ${Object.keys(DEVICES).join(',')}.`); return l }
/** Which runs the flags ask for: [{ device, seed, params, name }]. name tells a run from the others; it is empty when there is only one. */
async function runs(built, flags) {
  let each = [undefined]
  if (flags.each === 'levels') { const s = await need(built, { tool: { scene: 'title', lenient: true, quality: 'low' } }); each = await s.page.evaluate(LEVELS); await s.close(); if (!each.length) throw new UsageError('--each levels: this game has no levels or modes in its menu.', `Give the params yourself: --each '[{"level":1},{"level":2}]'`) }
  else if (flags.each) { each = json(flags.each, '--each', '[{"level":1},{"level":2}]'); if (!Array.isArray(each) || !each.length) throw new UsageError('--each needs a list, one entry for each run.', `Example: --each '[{"level":1},{"level":2}]', or --each levels for all of the menu.`); each = each.map((x) => ({ params: x && typeof x === 'object' ? x : { level: x } })) }
  const base = flags.params ? json(flags.params, '--params', '{"level":3}') : undefined, seeds = flags.seeds ?? flags.seed ? String(flags.seeds ?? flags.seed).split(',').flatMap((x) => { const m = /^(\d+)-(\d+)$/.exec(x); return m && +m[2] >= +m[1] && m[2] - m[1] < 100 ? Array.from({ length: m[2] - m[1] + 1 }, (_, i) => String(+m[1] + i)) : [x] }) : [undefined], on = devices(flags), out = []
  for (const { scene, params: e } of each.map((x) => x ?? {})) for (const seed of seeds) for (const device of on) out.push({ device, seed, scene, params: base || e ? { ...base, ...e } : undefined, name: [each.length > 1 && say(e), seeds.length > 1 && `seed ${seed}`, on.length > 1 && device].filter(Boolean).join(' · ') })
  return out
}
const open = (b, run, flags) => need(b, { device: run.device, tool: { scene: String(flags.scene ?? run.scene ?? 'play'), lenient: true, ...(run.params ? { params: run.params } : {}), ...(run.seed !== undefined ? { seed: run.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}) } })

/** The scripts of a command line: files and text, in any mixture. */
async function scripts(given, flags) {
  const list = [...String(flags.file ?? '').split(',').filter(Boolean), ...given].map((x, i, all) => {
    if (/^\S+\.(m?js|ts)$/.test(x)) { if (!fs.existsSync(x)) throw new UsageError(`There is no script file ${x}.`, 'Give a path from the folder you are in, or the script itself in quotes.'); return { name: path.basename(x), src: fs.readFileSync(x, 'utf8') } }
    return { name: all.length > 1 ? `script ${i + 1}` : 'script', src: x }
  }); return Promise.all(list.map((x) => compile(x.src, x.name)))
}

export async function play(args, flags) {
  const game = findGame(args[0]), file = flags.out ? path.resolve(String(flags.out)) : path.join(game.dir, 'dist', 'shots', `${flags.name ?? 'play'}.jpg`); forget(file)
  const list = await scripts(args.slice(1), flags); if (!list.length && !flags.auto) throw new UsageError('There is no script.', `Example: ./geco play ${args[0]} 't.move(0, 1); await t.wait(2); await t.shot("running")'   Or let the computer play: ./geco play ${args[0]} --auto   Methods: ./geco docs testing`)
  const [, b] = await Promise.all([hint(), prepare(game)]), limit = +(flags.limit ?? 90), ways = await runs(b, flags); if (flags.auto) return auto(b, ways, list[0], flags, file)
  const jobs = list.flatMap((script) => ways.map((run) => ({ ...run, script, name: [list.length > 1 && script.name, run.name].filter(Boolean).join(' · ') }))), many = jobs.length > 1, told = new Map(); let bad = 0
  const done = await pool(jobs, async (job) => {
    const t0 = Date.now(), s = await open(b, job, flags), r = await s.pilot(job.script, { limit, arg: job.params }); if (r.error) await s.shoot(many ? 'stopped here' : 'where it stopped'); else if (!s.shots.length) await s.shoot(many ? '' : 'end')
    const x = { r, text: await summary(s, many), out: lines(r, s, many ? 25 : 60), problems: await s.problems(), shots: s.shots, ms: Date.now() - t0 }; await s.close(); return x
  }, ({ r, text, out, ms }, job) => {
    if (r.error) bad++; if (many) console.log(`${r.error ? 'STOP' : 'ok  '} ${job.name}  ${text}  (${(ms / 1000).toFixed(1)} s)`); const pad = many ? '     ' : ''
    const all = [...out, ...(r.error ? stopped(r.error).map((l, i) => i || many ? l : `The script ${l}`) : [])], key = all.join('\n'), was = told.get(key)
    if (was && key.length > 60) console.log(`${pad}as in ${was}`); else { told.set(key, job.name); for (const l of all) console.log(pad + l) } if (!many) console.log(text)
  })
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: jobs[i].name }))), 8, jobs.length) || bad) process.exitCode = 1
  if (many) console.log(`${jobs.length - bad} of ${jobs.length} runs finished.`)
  const shots = done.flatMap((d, i) => d.shots.map((s) => ({ ...s, label: [jobs[i].name, s.label].filter(Boolean).join(': ') }))); for (const f of shots.length ? await sheets(shots, file) : []) console.log(rel(f))
}

/** The computer plays: one line for every run, one for every kind of enemy. */
async function auto(b, ways, script, flags, file) {
  const seconds = +(flags.seconds ?? 180), limit = +(flags.limit ?? 120)
  // Games of building are played by a careful and by a clumsy builder, on every difficulty the menu offers.
  const first = await open(b, ways[0], flags), board = await first.page.evaluate(() => { const g = window.__geco.g, o = g.config.menu?.options ?? {}, k = Object.keys(o).find((x) => /difficult|challenge|hardness/i.test(x)); return !g.players[0]?.entity && (g.sieges?.length || g.builders?.length || g._pickers?.length) ? { key: k, list: k ? (o[k].choices ?? []).map((x) => x.id) : [] } : null }); await first.close()
  if (board) { const set = board.key && ways.some((w) => w.params?.[board.key]) ? [] : board.list; ways = ways.flatMap((w) => (set.length ? set : [null]).flatMap((d) => [false, true].map((clumsy) => ({ ...w, clumsy, params: d ? { ...w.params, [board.key]: d } : w.params, name: [w.name, d, clumsy ? 'clumsy' : 'plain'].filter(Boolean).join(' · ') })))) }
  const body = (run) => `async (t, g) => { ${script ? 'await window.__body(t, g); ' : ''}if (!t.explore) return; const r = await ${board ? `t.command({ seconds: ${flags.seconds ?? 900}, clumsy: ${run.clumsy} })` : `t.explore({ seconds: ${seconds} })`}; t.found = r; window.__found = r }`
  const done = await pool(ways, async (run) => {
    const s = await open(b, run, flags); if (script) await s.page.evaluate(script.js); const able = await s.pilot('async (t) => { t.expect(t.explore, "none") }')
    if (able.error) { await s.close(); return { none: true } }
    const r = await s.pilot(body(run), { limit, arg: run.params }), found = s.dead ? null : await s.page.evaluate(() => window.__found ?? null); if (r.error || !/^(won|time)$/.test(found?.end)) await s.shoot(r.error ? 'stopped' : `${found.end} after ${Math.round(found.seconds)} s`)
    const x = { r, found, out: lines(r, s, 12), problems: await s.problems(), shots: s.shots }; await s.close(); return x
  }, (x, run) => { if (x.none) return; for (const l of result(x, run.name)) console.log(l) })
  if (done.some((d) => d.none)) throw new UsageError('This engine cannot play by itself: t.explore is missing.', "Play by script instead: ./geco play my-game 'await t.fight(\"enemy\"); t.log(t.hero.hp)' --seeds 1,2,3")
  for (const l of balance(done.map((d) => d.found).filter(Boolean))) console.log(l)
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: ways[i].name }))), 8, ways.length) || done.some((d) => d.r.error)) process.exitCode = 1
  const shots = done.flatMap((d, i) => d.shots.map((s) => ({ ...s, label: [ways[i].name, s.label].filter(Boolean).join(': ') }))); for (const f of shots.length ? await sheets(shots, file) : []) console.log(rel(f))
}
const result = ({ r, found: f, out }, name) => [`${(r.error ? 'STOP' : f?.end ?? 'nothing').padEnd(5)} ${name ? name + '  ' : ''}${f ? `${Math.round(f.seconds)} s${f.killedBy ? `, ${f.waves ? 'most got through' : 'killed by'}: ${f.killedBy}` : ''}${f.waves ? `, wave ${f.wave} of ${f.waves}, ${f.lives} of ${f.of} lives, ${f.built ?? 0} built, ${f.gold ?? 0} left over` : ''}${f.stuckAt ? `${f.end === 'time' ? ', on the way to ' : ': '}${f.stuckAt}` : ''}` : ''}`, ...(r.error ? stopped(r.error) : []).map((l) => '      ' + l), ...out.map((l) => '      ' + l)]
const tips = []
/** Adds up what t.explore found in several runs. */
export function balance(found) {
  tips.length = 0; if (!found.length) return []
  const n = found.length, count = (end) => found.filter((f) => f.end === end).length, ends = [...new Set(found.map((f) => f.end))], times = found.filter((f) => f.end === 'won').map((f) => f.seconds), kinds = new Map()
  for (const f of found) { for (const [k, x] of Object.entries(f.foes ?? {})) { const a = kinds.get(k) ?? { met: 0, beaten: 0, seconds: 0, dealt: 0, taken: 0, kills: 0 }; for (const p of ['met', 'beaten', 'seconds', 'dealt', 'taken']) a[p] += x[p] ?? 0; kinds.set(k, a) } }
  for (const f of found) if (f.killedBy && kinds.has(f.killedBy)) kinds.get(f.killedBy).kills++
  const slow = found.filter((f) => f.clumsy !== undefined); if (slow.length) { const lost = (l) => l.filter((f) => f.end === 'lost').length, easy = slow.filter((f) => f.clumsy && (f.level ?? 'easy') === 'easy' && f.stage === slow[0].stage), plain = slow.filter((f) => !f.clumsy); tips.length = 0; if (easy.length && lost(easy)) tips.push('A clumsy player loses on the easiest setting: the first level should let them win. Give more money or lives, fewer foes in the first waves, or a longer road.'); if (plain.length > 1 && lost(plain) === plain.length) tips.push('Not even the plain builder wins anywhere.'); if (slow.filter((f) => f.clumsy && f.level === 'hard').length && !lost(slow.filter((f) => f.level === 'hard'))) tips.push('Even a clumsy player wins on the hardest setting: later waves could bring more.') }
  const out = [...tips, `${n} run${n > 1 ? 's' : ''}: ${ends.map((e) => `${count(e)} ${e}`).join(', ')}${times.length ? `; a win takes ${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} s${times.length > 1 ? ` (${Math.round(Math.min(...times))} to ${Math.round(Math.max(...times))})` : ''}` : ''}`]
  if (kinds.size) { const row = (a) => a.map((x, i) => i ? String(x).padStart(9) : String(x).padEnd(16)).join(''); if (slow.length) { out.push(row(['foe', 'came', 'beaten', '  lives lost'])); for (const [k, a] of [...kinds].sort((x, y) => y[1].taken - x[1].taken)) out.push(row([k, a.met, `${Math.round(a.beaten / Math.max(1, a.met) * 100)}%`, a.taken])); return out } out.push(row(['enemy', 'met', 'beaten', 's each', 'hurts', 'kills'])); for (const [k, a] of [...kinds].sort((x, y) => y[1].taken / y[1].met - x[1].taken / x[1].met)) out.push(row([k, a.met, `${Math.round(a.beaten / Math.max(1, a.met) * 100)}%`, (a.seconds / Math.max(1, a.met)).toFixed(1), (a.taken / Math.max(1, a.met)).toFixed(1), a.kills])); out.push('s each: seconds of fighting; hurts: damage the player takes from one of them.') }
  return out
}

/** ./geco shot: pictures at moments of an untouched run. */
export async function shot(args, flags) {
  const game = findGame(args[0]), file = flags.out ? path.resolve(String(flags.out)) : path.join(game.dir, 'dist', 'shots', `${flags.name ?? 'shot'}.jpg`); forget(file)
  const times = String(flags.at ?? '2').split(',').map(Number); if (times.some((t) => !(t >= 0))) throw new UsageError(`--at ${flags.at} is no list of seconds.`, 'Example: --at 1,8,20')
  const view = flags.view ? String(flags.view).split(':').map((v) => v.split(',').map(Number)) : undefined; if (view?.flat().some(Number.isNaN)) throw new UsageError(`--view ${flags.view} is no place.`, 'Give where the camera stands and what it looks at: --view 0,20,18:0,0,0')
  const [, b] = await Promise.all([hint(), prepare(game)]), jobs = await runs(b, flags)
  const done = await pool(jobs, async (job) => {
    const s = await open(b, job, flags), said = []; let t = 0
    for (const at of [...times].sort((x, y) => x - y)) {
      await s.page.evaluate((n) => window.__geco.run(n), at - t); t = at; if (view) await s.page.evaluate(([a, c]) => { window.__geco.g.camera.look(a, c ?? [0, 1, 0]); window.__geco.draw() }, view)
      if (flags.eval) said.push(JSON.stringify(await s.page.evaluate(String(flags.eval)))); s.shots.push({ png: await s.page.screenshot(), label: [job.name, `${at} s`].filter(Boolean).join(': ') })
    }
    const x = { shots: s.shots, out: [...said, ...lines({ lines: [] }, s, 25)], problems: await s.problems() }; await s.close(); return x
  }, (x, job) => { for (const l of x.out) console.log(job.name ? `${job.name}: ${l}` : l) })
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: jobs[i].name }))), 8, jobs.length)) process.exitCode = 1
  for (const f of await sheets(done.flatMap((d) => d.shots), file)) console.log(rel(f))
}
