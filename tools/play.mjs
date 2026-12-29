// ./geco play: any number of scripts, times params, seeds and devices; one build, one browser, one sheet.
import fs from 'node:fs'
import path from 'node:path'
import { findGame, UsageError } from './build.mjs'
import { browser, DEVICES } from './browser.mjs'
import { fit } from './fit.mjs'
import { compile, lines, printProblems, stopped } from './session.mjs'
import { film, forget, sheets } from './sheet.mjs'
import { CHALLENGES, again, hint, json, LEVELS, LOOKS, need, opening, pool, prepare, rel, say, sheetOf, summary, tuned, value } from './run.mjs'

export function devices(flags, otherwise = 'desktop') { const l = String(flags.device ?? otherwise).split(','); for (const d of l) if (!DEVICES[d]) throw new UsageError(`There is no device "${d}".`, `Use one or more of: ${Object.keys(DEVICES).join(',')}.`); return l }
/** Which runs the flags ask for: [{ device, seed, params, name }]. name tells a run from the others; it is empty when there is only one. */
async function runs(built, flags) {
  let each = [undefined]; const turn = /^tune\.([\w$.]+)(?:=(.+))?$/.exec(String(flags.each ?? ''))
  if (turn) {
    // Without values: the least, as it is, and the most that its slider allows.
    let list = turn[2]?.split(',').map(value); if (!list) { const s = await need(built, { tool: { scene: 'play', lenient: true, quality: 'low' } }), all = await s.page.evaluate(() => window.__geco.g.dev.numbers), n = all[turn[1]]; await s.close(); if (!n) throw new UsageError(`--each ${flags.each}: the game has no such number.`, Object.keys(all).length ? `There are: ${Object.keys(all).join(', ')}.` : 'Write one: const T = tune({ run: 5.2 }). See: ./geco docs dev'); list = n.least === undefined ? typeof n.first === 'boolean' ? [true, false] : undefined : [...new Set([n.least, n.first, n.most])]; if (!list) throw new UsageError(`--each ${flags.each}: say which words to compare.`, `Example: --each ${flags.each}=${n.first},…`) }
    each = list.map((v) => ({ tune: { [turn[1]]: v } }))
  } else if (flags.each === 'levels' || flags.each === 'challenges') {
    const dares = flags.each === 'challenges', s = await need(built, { tool: { lenient: true, quality: 'low' } }); each = await s.page.evaluate(dares ? CHALLENGES : LEVELS); await s.close(); if (!each.length) throw dares ? new UsageError('--each challenges: this game has none.', 'Add some: game({ challenges: [ … ] }). See: ./geco docs challenges') : new UsageError('--each levels: this game has no levels or modes in its menu.', `Give the params yourself: --each '[{"level":1},{"level":2}]'`)
  } else if (flags.each) { each = json(flags.each, '--each', '[{"level":1},{"level":2}]'); if (!Array.isArray(each) || !each.length) throw new UsageError('--each needs a list, one entry for each run.', `Example: --each '[{"level":1},{"level":2}]', --each levels for all of the menu, --each challenges, or --each tune.run=4,5,6 for a number of tune().`); each = each.map((x) => ({ params: x && typeof x === 'object' ? x : { level: x } })) }
  const base = flags.params ? json(flags.params, '--params', '{"level":3}') : undefined, seeds = flags.seeds ?? flags.seed ? String(flags.seeds ?? flags.seed).split(',').flatMap((x) => { const m = /^(\d+)-(\d+)$/.exec(x); return m && +m[2] >= +m[1] && m[2] - m[1] < 100 ? Array.from({ length: m[2] - m[1] + 1 }, (_, i) => String(+m[1] + i)) : [x] }) : [undefined], on = devices(flags), out = []
  for (const { scene, params: e, tune } of each.map((x) => x ?? {})) for (const seed of seeds) for (const device of on) out.push({ device, seed, scene, tune, params: base || e ? { ...base, ...e } : undefined, name: [each.length > 1 && say(e ?? tune), seeds.length > 1 && `seed ${seed}`, on.length > 1 && device].filter(Boolean).join(' · ') })
  return out
}
/** Without a scene a game begins with its first one: its title, or play where it has menus of its own. */
const open = (b, run, flags, sees = !run.blind, scene = String(flags.scene ?? run.scene ?? 'play')) => need(b, { ...opening(flags, b), device: run.device, sees, tool: { ...(scene === 'title' ? {} : { scene }), lenient: true, ...(run.params ? { params: run.params } : {}), ...(run.seed !== undefined ? { seed: run.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}), ...tuned(flags.tune, run.tune) } })

/** The scripts of a command line: files and text, in any mixture. */
async function scripts(given, flags) {
  const list = [...String(flags.file ?? '').split(',').filter(Boolean), ...given].map((x, i, all) => {
    if (/^\S+\.(m?js|ts)$/.test(x) || /\.(m?js|ts)$/.test(x) && fs.existsSync(x) /* a folder may have a space in its name */) { if (!fs.existsSync(x)) throw new UsageError(`There is no script file ${x}.`, 'Give a path from the folder you are in, or the script itself in quotes.'); return { name: path.basename(x), src: fs.readFileSync(x, 'utf8') } }
    return { name: all.length > 1 ? `script ${i + 1}` : 'script', src: x }
  }); return Promise.all(list.map((x) => compile(x.src, x.name)))
}

export async function play(args, flags) {
  const game = findGame(args[0]), file = sheetOf(game, flags, flags.name ?? 'play'); forget(file)
  const list = await scripts(args.slice(1), flags); if (!list.length && !flags.auto) throw new UsageError('There is no script.', `Example: ./geco play ${args[0]} 't.move(0, 1); await t.wait(2); await t.shot("running")'   Or let the computer play: ./geco play ${args[0]} --auto   Methods: ./geco docs testing`)
  const unseen = !!flags.auto && !flags.shots && !flags.quality && !flags.real && !list.some((x) => LOOKS.test(x.src)), [, b] = await Promise.all([hint(unseen), prepare(game)]), limit = +(flags.limit ?? 90), ways = await runs(b, flags); if (flags.auto) return auto(b, ways, list[0], flags, file, !unseen)
  // Where the processor draws, a script that asks for no picture is played without drawing: most of the time would go into what nobody looks at.
  const soft = !flags.out && (await browser()).gpu === 'software', blind = (script) => soft && !/\b(shot|film|picture)\s*\(/.test(script.src.join('\n'))
  const jobs = list.flatMap((script) => ways.map((run) => ({ ...run, script, blind: blind(script), name: [list.length > 1 && script.name, run.name].filter(Boolean).join(' · ') }))), many = jobs.length > 1, told = new Map(); let bad = 0
  const done = await pool(jobs, (job) => again(async () => {
    const t0 = Date.now(), s = await open(b, job, flags), r = await s.pilot(job.script, { limit, arg: job.params }); if (job.blind); else if (r.error) await s.shoot(many ? 'stopped here' : 'where it stopped'); else if (!s.shots.length && !s.rolls.length) await s.shoot(many ? '' : 'end')
    const x = { r, text: await summary(s, many), out: lines(r, s, many ? 25 : 60), problems: await s.problems(), shots: s.shots, rolls: s.rolls, ms: Date.now() - t0 - s.ctx.waited }; await s.close(); return x
  }), ({ r, text, out, ms }, job) => {
    if (r.error) bad++; if (many) console.log(`${r.error ? 'STOP' : 'ok  '} ${job.name}  ${text}  (${(ms / 1000).toFixed(1)} s)`); const pad = many ? '     ' : ''
    const all = [...out, ...(r.error ? stopped(r.error).map((l, i) => i || many ? l : `The script ${l}`) : [])], key = all.join('\n'), was = told.get(key)
    if (was && key.length > 60) console.log(`${pad}as in ${was}`); else { told.set(key, job.name); for (const l of all) console.log(pad + l) } if (!many) console.log(text)
  })
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: jobs[i].name }))), 8, jobs.length) || bad) process.exitCode = 1
  if (many) console.log(`${jobs.length - bad} of ${jobs.length} runs finished.`)
  if (jobs.some((j) => j.blind)) console.log("Nothing was drawn, because the script asks for no picture: that takes a fraction of the time here. Put await t.shot('…') where you want to look.")
  const shots = done.flatMap((d, i) => d.shots.map((s) => ({ ...s, label: [jobs[i].name, s.label].filter(Boolean).join(': ') }))); for (const f of shots.length ? await sheets(shots, file) : []) console.log(rel(f))
  const rolls = done.flatMap((d, i) => d.rolls.map((r) => ({ ...r, label: [jobs[i].name, r.label].filter(Boolean).join(': ') }))); for (const [i, r] of rolls.entries()) console.log(`${r.label}: ${rel(await film(r, file.replace(/(\.\w+)?$/, `-film-${i + 1}.jpg`)))}`)
}

/** The computer plays: one line for every run, one for every kind of enemy. */
async function auto(b, ways, script, flags, file, sees) {
  const seconds = +(flags.seconds ?? 180), limit = +(flags.limit ?? 120)
  // Games of building are played by a careful, a casual and a clumsy builder, on every difficulty the menu offers.
  const first = await open(b, ways[0], flags, false), board = await first.page.evaluate(() => { const g = window.__geco.g, o = g.config.menu?.options ?? {}, k = Object.keys(o).find((x) => /difficult|challenge|hardness/i.test(x)); return !g.players[0]?.entity && (g.towns?.length || g.sieges?.length || g.builders?.length || g._pickers?.length || g.battles?.length || g.campaigns?.length) ? { town: !!g.towns?.length, siege: !!g.sieges?.length, key: k, list: k ? (o[k].choices ?? []).map((x) => x.id) : [] } : null }), race = board ? null : await first.page.evaluate(() => { const g = window.__geco.g, o = g.config.menu?.options ?? {}, k = Object.keys(o).find((x) => /difficult|rival/i.test(x)); return g.race?.now?.people ? { key: k, list: k ? (o[k].choices ?? []).map((x) => x.id ?? x) : [] } : null })
  // A match whose computer players have a mind that the game gave them: they know its rules, whoever explores does not. So all seats are theirs.
  const party = !board && !race && await first.page.evaluate(() => { const g = window.__geco.g, p = g.config.players; return !!g._match && !!p?.bots && g.players.length > 1 && g.players.slice(1).every((x) => x.bot && x.think) }); await first.close()
  if (race && !ways.some((w) => w.params?.challenge) /* these have a goal of their own */) return drivers(b, ways, race, script, flags, file, sees)
  if (flags.fit) {
    if (!board?.siege) throw new UsageError('--fit is for tower defences: this game has no g.siege.', './geco play my-game --auto --each levels says for any game whether it is too easy or too hard.')
    const plain = board.list.find((x) => /normal|medium/i.test(x)) ?? board.list[board.list.length >> 1]; const { found, whole } = await fit(b, ways, flags, plain && !ways[0].params?.[board.key] ? { [board.key]: plain } : {}, console.log)
    for (const l of balance(found)) if (whole || !/^Too/.test(l) /* one level out of several is neither the first nor the last */) console.log(l); return
  }
  if (board) { const set = board.key && ways.some((w) => w.params?.[board.key]) ? [] : board.list; ways = ways.flatMap((w) => (set.length ? set : [null]).flatMap((d) => (board.siege ? ['plain', 'casual', 'clumsy'] : ['plain', 'clumsy']).map((who) => ({ ...w, clumsy: who === 'clumsy', casual: who === 'casual', params: d ? { ...w.params, [board.key]: d } : w.params, name: [w.name, d, who].filter(Boolean).join(' · ') })))) }
  const body = (run) => party && !run.params?.challenge ? `async (t, g) => { await t.start(${JSON.stringify(run.scene ?? 'play')}, { ...${JSON.stringify(run.params ?? {})}, players: 0 }); ${script ? 'await window.__body(t, g); ' : ''}await t.until(() => g.over, ${seconds}).catch(() => {}); window.__found = { end: g.over ? 'done' : 'time', seconds: g.time, party: g.players.map((p) => [p.name, p.score]) } }`
    : `async (t, g) => { ${script ? 'await window.__body(t, g); ' : ''}if (!t.explore) return; const r = await ${board ? `t.command({ seconds: ${flags.seconds ?? (board.town ? 4800 : 900)}, clumsy: ${run.clumsy}${run.casual ? ', casual: true' : ''} })` : `t.explore({ seconds: ${seconds} })`}; const c = g.challenge; if (c) { for (let i = c.left * 10 + 5; c.state !== 'over' && i > 0; i--) await t.wait(0.1); r.end = c.state !== 'over' ? 'stuck' : c.cleared ? 'won' : 'lost'; r.dare = g.challenges.screen.told(c) } t.found = r; window.__found = r }`
  const done = await pool(ways, (run) => again(async () => {
    const s = await open(b, run, flags, sees); if (script) await s.page.evaluate(script.js); const able = await s.pilot('async (t) => { t.expect(t.explore, "none") }')
    if (able.error) { await s.close(); return { none: true } }
    const r = await s.pilot(body(run), { limit, arg: run.params }), found = s.dead ? null : await s.page.evaluate(() => window.__found ?? null); if (s.sees && (r.error || !/^(won|time)$/.test(found?.end))) await s.shoot(r.error ? 'stopped' : `${found.end} after ${Math.round(found.seconds)} s`)
    const x = { r, found, out: lines(r, s, 12), problems: await s.problems(), shots: s.shots }; await s.close(); return x
  }), (x, run) => { if (x.none) return; for (const l of result(x, run.name)) console.log(l) })
  if (done.some((d) => d.none)) throw new UsageError('This engine cannot play by itself: t.explore is missing.', "Play by script instead: ./geco play my-game 'await t.fight(\"enemy\"); t.log(t.hero.hp)' --seeds 1,2,3")
  for (const l of balance(done.map((d) => d.found).filter(Boolean))) console.log(l)
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: ways[i].name }))), 8, ways.length) || done.some((d) => d.r.error)) process.exitCode = 1
  const shots = done.flatMap((d, i) => d.shots.map((s) => ({ ...s, label: [ways[i].name, s.label].filter(Boolean).join(': ') }))); for (const f of shots.length ? await sheets(shots, file) : []) console.log(rel(f))
}
/** The days of a game with g.days, a line each: what was done, and the money that was left. */
const diary = (days = []) => days.map((d) => `${d.name}: ${[...Object.entries(d.did).map(([k, n]) => `${k.toLowerCase()} ${n}`), ...(d.money === undefined ? [] : [`money ${d.money}`])].join(', ') || 'nothing done'}`)
/** Who drives in a race game, and what they are called. */
const DRIVERS = [[0.4, 'beginner'], [0.75, 'good driver'], [1, 'expert']]
/** Races are driven by three people of different skill, on every difficulty: is somebody always near, do places change, who wins? */
async function drivers(b, ways, race, script, flags, file, sees) {
  const set = race.key && ways.some((w) => w.params?.[race.key]) ? [] : race.list, limit = +(flags.limit ?? 240)
  const jobs = ways.flatMap((w) => (set.length ? set : [null]).flatMap((d) => DRIVERS.map(([skill, who]) => ({ ...w, skill, who, level: d ?? '', params: d ? { ...w.params, [race.key]: d } : w.params, name: [w.name, d, who].filter(Boolean).join(' · ') }))))
  const done = await pool(jobs, async (run) => {
    const s = await open(b, run, flags, sees); if (script) await s.page.evaluate(script.js); const r = await s.pilot(`async (t, g) => { ${script ? 'await window.__body(t, g); ' : ''}window.__found = await t.drive({ skill: ${run.skill} }) }`, { limit, arg: run.params }), found = s.dead ? null : await s.page.evaluate(() => window.__found ?? null); if (r.error && s.sees) await s.shoot('stopped')
    const x = { r, found, out: lines(r, s, 12), problems: await s.problems(), shots: s.shots }; await s.close(); return x
  }, ({ r, found: f, out }, run) => { console.log(`${(r.error ? 'STOP' : f ? `${f.place}/${f.of}` : '-').padEnd(5)} ${run.name}${f ? `  ${f.time.toFixed(1)} s, near ${Math.round(f.near * 100)}%, in front ${Math.round(f.lead * 100)}%, places changed ${f.swaps} times, ${f.late} at the end, ${f.hits} hits` : ''}`); for (const l of [...(r.error ? stopped(r.error) : []), ...out]) console.log('      ' + l) })
  for (const l of field(done.map((d, i) => d.found && { ...d.found, level: jobs[i].level, skill: jobs[i].skill, who: jobs[i].who }).filter(Boolean))) console.log(l)
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: jobs[i].name }))), 8, jobs.length) || done.some((d) => d.r.error)) process.exitCode = 1
  const shots = done.flatMap((d, i) => d.shots.map((s) => ({ ...s, label: [jobs[i].name, s.label].filter(Boolean).join(': ') }))); for (const f of shots.length ? await sheets(shots, file) : []) console.log(rel(f))
}
/** Is a race close for everybody, and does it matter how one drives? Gives lines that begin with Fits, Lonely, Too easy or Too hard. */
export function field(found) {
  if (!found.length) return []; const out = [], mean = (l, k) => l.reduce((a, f) => a + f[k], 0) / l.length, levels = [...new Set(found.map((f) => f.level))], on = (level, skill) => found.filter((f) => f.level === level && f.skill === skill), pc = (x) => `${Math.round(x * 100)}%`
  for (const level of levels) for (const [skill, who] of DRIVERS) {
    const l = on(level, skill); if (!l.length || l[0].of < 3) continue; const near = mean(l, 'near'), place = mean(l, 'place'), of = l[0].of, at = `on ${level || 'this difficulty'}`
    if (near < 0.75) out.push(`Lonely: a ${who} ${at} has somebody within 30 m for only ${pc(near)} of the race. Leave catchup to the engine, or set it to 'strong'; bring at least six racers; give your own racers feel within 5 per cent of 1.`)
    if (/hard/i.test(level) ? skill < 0.5 && place < 2 : !/easy/i.test(level) && skill < 0.5 && place < 1.5) out.push(`Too easy: a beginner wins ${at}. Are hazards, pads or shortcuts missing from what the others use?`)
    if (skill === 1 && place > (/hard/i.test(level) ? of * 0.6 : of * 0.45)) out.push(`Too hard: even an expert comes ${place.toFixed(1)} of ${of} ${at}. Fewer things that hit only the person, or slower rivals: feel: { speed: 0.98 }.`)
  }
  tips.push(...out); const row = (a) => a.map((x, i) => i ? String(x).padStart(24) : String(x).padEnd(12)).join('')
  return [...(out.length ? out : ['Fits: somebody is always near, and good driving pays.']), row(['', ...DRIVERS.map(([, who]) => who)]), ...levels.map((level) => row([level || 'race', ...DRIVERS.map(([skill]) => { const l = on(level, skill); return l.length ? `place ${mean(l, 'place').toFixed(1)}, near ${pc(mean(l, 'near'))}` : '-' })]))]
}
const result = ({ r, found: f, out }, name) => [`${(r.error ? 'STOP' : f?.end ?? 'nothing').padEnd(5)} ${name ? name + '  ' : ''}${f?.town ? `day ${f.town.days}, ${f.town.people} people, joy ${f.town.joy}, ${f.town.money} money, goal ${f.town.goal} of ${f.town.goals}${f.town.loan ? ', took the loan' : ''}${f.killedBy ? `: ${f.killedBy}` : ''}` : f?.dare ? f.dare : f?.party ? `${Math.round(f.seconds)} s: ${f.party.map(([n, score]) => `${n} ${score}`).join(', ')}` : f ? `${Math.round(f.seconds)} s${f.killedBy ? `, ${f.waves ? 'most got through' : 'killed by'}: ${f.killedBy}` : ''}${f.waves ? `, wave ${f.wave} of ${f.waves}, ${f.lives} of ${f.of} lives, ${f.built ?? 0} built, ${f.gold ?? 0} left over` : ''}${f.stuckAt ? `${f.end === 'time' ? ', on the way to ' : ': '}${f.stuckAt}` : ''}` : ''}`, ...(r.error ? stopped(r.error) : []).map((l) => '      ' + l), ...diary(f?.days).map((l) => '      ' + l), ...out.map((l) => '      ' + l)]
const tips = []
/**
 * Does the difficulty of a game of building fit? The clumsy builder should win level one on Easy and Normal, the casual one with half the lives, and level two just so. Every level
 * should cost the careful one a little more, and the last one on Normal about two thirds. Gives lines that begin with Fits, Too easy or Too hard.
 */
export function curve(found) {
  if (found.some((f) => f.town)) return mayors(found)
  const share = (f) => f.end === 'won' ? (f.of ? f.lives / f.of : 1) : 0, stages = [...new Set(found.map((f) => f.stage))], at = (s, clumsy, level, casual = false) => { const l = found.filter((f) => f.stage === s && f.clumsy === clumsy && !!f.casual === casual && (f.level ?? 'normal') === level); return l.length ? l.reduce((a, f) => a + share(f), 0) / l.length : undefined }, pc = (x) => `${Math.round(x * 100)}%`, name = (s) => s === undefined ? 'the level' : `level ${stages.indexOf(s) + 1}${typeof s === 'string' ? ` (${s})` : ''}`
  const out = [], hp = (x) => (Math.round(x * 20) / 20).toFixed(2).replace(/0$/, ''), first = stages[0], last = stages.at(-1), plain = stages.map((s) => at(s, false, 'normal'))
  for (const level of ['easy', 'normal']) { const c = at(first, true, level), L = level === 'easy' ? 'Easy' : 'Normal'; if (c === undefined) continue; if (c <= 0) out.push(`Too hard: the clumsy builder loses ${name(first)} on ${L}. Give about 40 more gold at the start, or hp: 0.8 on waves 1 to 4.`); else if (level === 'normal' && c >= 0.99) out.push(`Too easy: even the clumsy builder loses nothing in ${name(first)} on Normal. Put hp: 1.2 on its later waves, or give 20 gold less.`); else if (level === 'normal' && c < 0.3) out.push(`Too hard: ${name(first)} leaves the clumsy builder ${pc(c)} of the lives on Normal. Give 20 more gold, or hp: 0.9.`) }
  { const a = at(first, false, 'normal', true), b = stages.length > 2 ? at(stages[1], false, 'normal', true) : undefined; if (a !== undefined && a < 0.45 && !out.length) out.push(`Too hard: ${name(first)} ${a ? `leaves the casual builder ${pc(a)} of the lives` : 'beats the casual builder'} on Normal; about half and more carries people on. Give 20 more gold, or hp: 0.9 on its later waves.`); if (b !== undefined && b <= 0) out.push(`Too hard: ${name(stages[1])} beats the casual builder on Normal; it should be won just so. Give 30 more gold, or hp: 0.85 on its later waves.`) }
  for (let i = 1; i < stages.length; i++) { const a = plain[i - 1], b = plain[i]; if (a === undefined || b === undefined) continue; if (a - b > (i === stages.length - 1 ? 0.7 : 0.5) || (a > 0.4 && b <= 0)) out.push(`Too hard: jump from level ${i} to ${i + 1}: the careful builder keeps ${pc(a)} of the lives, then ${b <= 0 ? 'loses' : pc(b)} (Normal). In ${name(stages[i])} give about ${Math.round((a - b) * 80 / 10) * 10} more gold, or hp: ${hp(1 - (a - b) * 0.25)} on its waves.`); else if (b > a + 0.12) out.push(`Too easy: ${name(stages[i])} costs less than the one before (${pc(b)} of the lives kept, before ${pc(a)}, careful, Normal). Put hp: ${hp(1.1 + (b - a) * 0.3)} on its waves.`) }
  const end = plain.at(-1); if (end !== undefined) { if (end <= 0) { if (!out.some((l) => l.includes(`to ${stages.length}:`))) out.push(`Too hard: not even the careful builder holds ${name(last)} on Normal. Give 40 more gold, or hp: 0.85 on its later waves.`) } else if (end > 0.65 && !found.some((f) => f.stage === last && !f.clumsy && !f.casual && f.far?.at(-1) > 0.85) /* who was held just so was hard enough */) out.push(`Too easy: the careful builder ends ${name(last)} on Normal with ${pc(end)} of the lives; about a third is right for a last level. Put hp: ${hp(1 + (end - 0.33) * 0.35)} on its later waves.`) }
  if (found.some((f) => f.level === 'hard') && found.filter((f) => f.level === 'hard').every((f) => share(f) > 0.8)) out.push('Too easy: nobody loses much on Hard. Later waves could bring more.')
  const row = stages.map((s, i) => { const c = at(s, true, 'normal'), q = at(s, false, 'normal', true), p = plain[i]; return `${name(s)}: clumsy ${c === undefined ? '-' : c ? pc(c) : 'lost'}${q === undefined ? '' : `, casual ${q ? pc(q) : 'lost'}`}, careful ${p === undefined ? '-' : p ? pc(p) : 'lost'}` }).join(' · '); return [...out, `${out.length ? 'Lives' : 'Fits. Lives'} kept on Normal: ${row}`]
}
/**
 * Do the battles of a game fit? A careless commander should win the first on Easy and Normal and lose somebody, a careful one should win
 * them all on Normal, the last with losses. Each battle was tried eight times.
 */
export function battles(found) {
  const pc = (x) => `${Math.round(x * 100)}%`, rows = new Map(), out = []; for (const f of found) for (const [i, m] of f.missions.entries()) { const k = `${f.stage ?? ''}/${i}`, r = rows.get(k) ?? { name: m.name, first: !rows.size }; r[`${f.level}${f.clumsy ? ' careless' : ''}`] = m; rows.set(k, r) }
  const list = [...rows.values()]; for (const [i, r] of list.entries()) { const a = r.normal, c = r['normal careless'], e = r['easy careless'], h = r.hard, last = i === list.length - 1 && list.length > 1, why = a?.why ? ` It ends with: ${a.why}` : ''; if (!a) continue
    if (a.won < (last ? 0.6 : 0.85)) out.push(`Too hard: ${r.name}: even the careful commander wins only ${pc(a.won)} on Normal.${why} Take one foe out, or let a wave come later.`); else if (i === 0 && e && e.won < 0.75) out.push(`Too hard: ${r.name} comes first, and the careless commander wins only ${pc(e.won)} on Easy.`); else if (i > 0 && c && c.won === 1 && c.fell < 0.2 && c.stars > 2.6) out.push(`Too easy: ${r.name}: even the careless commander wins it with ${c.stars.toFixed(1)} stars on Normal and loses nobody. Add a foe with another habit, or a wave.`); if (h && h.won === 1 && h.fell < 0.1 && i > 0) out.push(`Too easy on Hard: ${r.name} costs the careful commander nobody.`) }
  tips.push(...out); const cell = (m) => (m ? `${pc(m.won).padStart(4)} ${m.stars.toFixed(1)}* ${m.turns.toFixed(0)}t ${m.fell.toFixed(1)}f` : '-').padEnd(20), cols = ['easy careless', 'normal careless', 'normal', 'hard'].filter((k) => list.some((r) => r[k]))
  return [...(out.length ? out : ['Fits.']), 'won, stars, turns, heroes who fell, eight tries each:', `${''.padEnd(22)}${cols.map((k) => (/careless/.test(k) ? k : `${k} careful`).padEnd(20)).join('')}`, ...list.map((r) => `${r.name.slice(0, 21).padEnd(22)}${cols.map((k) => cell(r[k])).join('')}`)]
}
/** Do the numbers of a town fit? A careful mayor should win in 15 to 40 days on Normal, a careless one should neither win nor be ruined within ten days. */
function mayors(found) {
  const out = [], on = (clumsy, level) => found.filter((f) => f.clumsy === clumsy && (level === 'normal' ? !/easy|hard/.test(f.level ?? 'normal') : (f.level ?? 'normal') === level)), mean = (l, k) => Math.round(l.reduce((s, f) => s + f.town[k], 0) / l.length), days = (l) => mean(l, 'days')
  for (const level of ['easy', 'normal', 'hard']) {
    const L = level[0].toUpperCase() + level.slice(1), good = on(false, level), bad = on(true, level); if (!good.length || !bad.length) continue; const won = good.filter((f) => f.end === 'won'), ends = good[0].town.goals > 0
    if (ends && won.length < good.length / 2) { const f = good.find((x) => x.end !== 'won'); out.push(`Too hard: the careful mayor does not finish on ${L} (${f.end === 'lost' ? f.killedBy : `goal ${f.town.goal + 1} of ${f.town.goals} after ${f.town.days} days`}). Give more money at the start, lower the costs of what that goal asks for, or ease: 1.1.`) } else if (ends && level === 'normal' && days(won) < 12) out.push(`Too easy: the careful mayor is done after ${days(won)} days on ${L}. Let landmarks open later (opens: 120), cost more, or ease: 0.9.`); else if (ends && level === 'normal' && days(won) > 45) out.push(`Too slow: the careful mayor needs ${days(won)} days on ${L}. Raise taxes, or make the landmark cheaper.`)
    const ruined = bad.filter((f) => f.end === 'lost'), soon = ruined.filter((f) => f.town.days < 10); if (soon.length > bad.length / 2) out.push(`Too hard: a careless mayor is ruined after ${days(soon)} days on ${L}. Give more money and food at the start: money: 500, start: { bread: 40 }.`); if (bad.some((f) => f.end === 'won') && level !== 'easy') out.push(`Too easy: even a careless mayor wins on ${L}. Homes should need more (kinds.home.needs), or ease: 0.9.`)
  }
  const g = on(false, 'normal'), b = on(true, 'normal'); return [...out, `${out.length ? 'Towns' : 'Fits. Towns'} on Normal: careful ${g.length ? `${mean(g, 'people')} people on day ${days(g)}` : '-'}, careless ${b.length ? `${mean(b, 'people')} people on day ${days(b)}` : '-'}`]
}
/** Adds up what t.explore found in several runs. */
export function balance(found) {
  tips.length = 0; if (!found.length) return []
  // Four computer players of one skill: does it matter which seat one has?
  if (found.every((f) => f.party)) {
    const over = found.filter((f) => f.end === 'done'), seats = found[0].party.map((_, i) => over.filter((f) => f.party[i]?.[1] === Math.max(...f.party.map((x) => x[1]))).length), times = over.map((f) => f.seconds), mean = times.reduce((a, b) => a + b, 0) / Math.max(1, times.length), top = Math.max(...seats)
    return [...(over.length < found.length ? [`Too long: ${found.length - over.length} of ${found.length} matches had no winner in time. Fewer rounds (to: 2), or seconds: 60 for each.`] : []), ...(over.length >= 6 && top > over.length * 0.6 ? [`Unfair: seat ${seats.indexOf(top) + 1} wins ${top} of ${over.length}. Turn the places round with every round: m.place(spots.slice(n % 4).concat(spots.slice(0, n % 4)), …).`] : []), `${found.length} match${found.length > 1 ? 'es' : ''} among computer players${over.length ? `, ${Math.round(mean)} s each` : ''}. Won by seat: ${seats.join(', ')}${over.length < 6 ? '; --seeds 1-8 tells whether every seat is as good' : ''}`]
  }
  const n = found.length, count = (end) => found.filter((f) => f.end === end).length, ends = [...new Set(found.map((f) => f.end))], times = found.filter((f) => f.end === 'won').map((f) => f.seconds), kinds = new Map()
  for (const f of found) { for (const [k, x] of Object.entries(f.foes ?? {})) { const a = kinds.get(k) ?? { met: 0, beaten: 0, seconds: 0, dealt: 0, taken: 0, kills: 0 }; for (const p of ['met', 'beaten', 'seconds', 'dealt', 'taken']) a[p] += x[p] ?? 0; kinds.set(k, a) } }
  for (const f of found) if (f.killedBy && kinds.has(f.killedBy)) kinds.get(f.killedBy).kills++
  if (found.some((f) => f.missions)) return battles(found)
  const slow = found.filter((f) => f.clumsy !== undefined), fit = slow.length ? curve(slow) : []; if (slow.length) tips.push(...fit.filter((l) => /^Too/.test(l)))
  const out = [...(slow.length ? fit : tips), `${n} run${n > 1 ? 's' : ''}: ${ends.map((e) => `${count(e)} ${e}`).join(', ')}${times.length ? `; a win takes ${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} s${times.length > 1 ? ` (${Math.round(Math.min(...times))} to ${Math.round(Math.max(...times))})` : ''}` : ''}`]
  if (kinds.size) { const row = (a) => a.map((x, i) => i ? String(x).padStart(9) : String(x).padEnd(16)).join(''); if (slow.length) { out.push(row(['foe', 'came', 'beaten', '  lives lost'])); for (const [k, a] of [...kinds].sort((x, y) => y[1].taken - x[1].taken)) out.push(row([k, a.met, `${Math.round(a.beaten / Math.max(1, a.met) * 100)}%`, a.taken])); return out } out.push(row(['enemy', 'met', 'beaten', 's each', 'hurts', 'kills'])); for (const [k, a] of [...kinds].sort((x, y) => y[1].taken / y[1].met - x[1].taken / x[1].met)) out.push(row([k, a.met, `${Math.round(a.beaten / Math.max(1, a.met) * 100)}%`, (a.seconds / Math.max(1, a.met)).toFixed(1), (a.taken / Math.max(1, a.met)).toFixed(1), a.kills])); out.push('s each: seconds of fighting; hurts: damage the player takes from one of them.') }
  return out
}

/** ./geco shot: pictures at moments of an untouched run. */
export async function shot(args, flags) {
  const game = findGame(args[0]), file = sheetOf(game, flags, flags.name ?? 'shot'); forget(file)
  const times = String(flags.at ?? '2').split(',').map(Number); if (times.some((t) => !(t >= 0))) throw new UsageError(`--at ${flags.at} is no list of seconds.`, 'Example: --at 1,8,20')
  const view = flags.view ? String(flags.view).split(':').map((v) => v.split(',').map(Number)) : undefined; if (view?.flat().some(Number.isNaN)) throw new UsageError(`--view ${flags.view} is no place.`, 'Give where the camera stands and what it looks at: --view 0,20,18:0,0,0')
  const ask = flags.eval && await compile(`t.log(${flags.eval})`, '--eval'), limit = +(flags.limit ?? 90), [, b] = await Promise.all([hint(), prepare(game)]), jobs = await runs(b, flags)
  const done = await pool(jobs, async (job) => {
    const s = await open(b, job, flags), said = [], bad = [], go = async (what, how) => { const r = await s.pilot(how, { limit }); said.push(...r.lines); if (r.error) bad.push({ level: 'error', text: `${what} ${stopped(r.error).join('\n')}` }); return !r.error }; let t = 0
    for (const at of [...times].sort((x, y) => x - y)) {
      if (!await go(`Between ${t} and ${at} s it`, `(t) => t.wait(${at - t})`)) break; t = at; if (view) await s.page.evaluate(([a, c]) => { window.__geco.g.camera.look(a, c ?? [0, 1, 0]); window.__geco.draw() }, view)
      if (ask) await go(`After ${at} s --eval`, ask); s.shots.push({ png: await s.page.screenshot(), label: [job.name, `${at} s`].filter(Boolean).join(': ') })
    }
    const x = { shots: s.shots, out: [...said, ...lines({ lines: [] }, s, 25)], problems: [...await s.problems(), ...bad] }; await s.close(); return x
  }, (x, job) => { for (const l of x.out) console.log(job.name ? `${job.name}: ${l}` : l) })
  if (printProblems(done.flatMap((d, i) => d.problems.map((p) => ({ ...p, run: jobs[i].name }))), 8, jobs.length)) process.exitCode = 1
  const all = done.flatMap((d) => d.shots); for (const f of all.length ? await sheets(all, file) : []) console.log(rel(f))
}
