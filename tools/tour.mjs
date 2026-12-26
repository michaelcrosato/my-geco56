// ./geco tour: every screen of a game on one sheet. It learns from the game's own menu options what there is to see.
import fs from 'node:fs'
import path from 'node:path'
import { findGame, UsageError } from './build.mjs'
import { DEVICES, patience } from './browser.mjs'
import { loadingShots } from './page.mjs'
import { printProblems, stopped } from './session.mjs'
import { change, empty, faint, forget, sheets } from './sheet.mjs'
import { devices } from './play.mjs'
import { testFiles } from './check.mjs'
import { fills, ownHands } from './critic.mjs'
import { CHALLENGES, codeFiles, hint, LEVELS, need, opening, pool, prepare, rel, say, sheetOf, shotsOf, tuned, twice } from './run.mjs'

/** What can be opened from the title. */
const MENU = `(() => { const g = window.__geco.g, s = g.ui?.shell, o = s?.o, home = g.sceneName === 'title' && !g.config.scenes?.title && !!s, p = g.config.players, most = typeof p === 'number' ? p : p?.max ?? 1, first = o?.modes.find((m) => s.levelsOf(m).length)
  return { title: g.sceneName === 'title', home, own: !home && (g.config.menu === false || !!g.config.scenes?.title), modes: home && o.modes.length && (o.modes.length > 3 || !!first), levels: home ? [...(o.levels.length ? [{ label: 'levels', mode: o.modes.find((m) => !m.levels && m.levels !== false)?.id }] : []), ...o.modes.filter((m) => m.levels).map((m) => ({ label: 'levels of ' + m.label, mode: m.id }))] : [], choose: home && (most > 1 ? 'players' : Object.keys(o.picks).length ? 'choices' : ''), others: Object.keys(g.config.scenes ?? {}).filter((k) => k !== 'title' && k !== 'play'), menu: g.config.menu !== false } })()`
/** Who has just pressed Play on a device: the lobby shows it. */
const HAND = { phone: 'touch', portrait: 'touch', tablet: 'touch' }
/** Opens a screen of the title, gives its animation time, takes the picture, goes back. */
const panel = (open, label) => `async (t, g) => { const s = g.ui.shell, nav = g.ui.nav, n = nav.layers.length; ${open}; for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 90)); await t.wait(0.1); g._frame(0.1, 1, false) } if (nav.layers.length > n) { await t.shot(${JSON.stringify(label)}); window.__open = true } else window.__open = false }`

/**
 * Plays a clip of attract mode in a page that openPlay opened, and takes pictures at these parts of it, 0 to 1. Gives { ended: seconds, won } when it was over before its time.
 */
export async function filmClip(s, name, parts, label = (sec) => `${name}: ${sec.toFixed(1)} s`) {
  const r = await s.pilot(`async (t, g) => {
    const A = g.attract, name = ${JSON.stringify(name)}; let over = false, bad; const on = () => A.now === name && A.time > 0; if (A.now) { A.stop(); for (let i = 0; i < 40 && A.now; i++) await t.wait(0.1) }
    A.play(name).then(() => { over = true }, (e) => { bad = e }); for (let i = 0; i < 100 && !on() && !over && !bad; i++) await t.wait(0.05); if (bad) throw bad; const out = window.__clip = { seconds: A.seconds, ended: null, won: null }
    for (const p of ${JSON.stringify(parts)}) { const at = Math.max(0.6, p * out.seconds) /* the picture before has gone by then */; while (!over && on() && A.time < at) { await t.wait(Math.min(0.2, Math.max(1 / 60, at - A.time))); if (g.over && out.ended === null && on()) { out.ended = A.time; out.won = g.won } } if (!on()) break; await t.shot(String(A.time)) } }`, { limit: 120 })
  for (const x of s.shots) if (/^[\d.]+$/.test(x.label)) x.label = label(+x.label); return r.error ? { error: stopped(r.error).join('\n') } : s.page.evaluate(() => window.__clip)
}
/** ./geco tour my-game --clips: the clips that show the game on the title and in films, each in one row. */
async function clips(b, on, flags, tool) {
  const file = sheetOf(b.game, flags, 'clips'), wanted = typeof flags.clips === 'string' ? flags.clips.split(',').map((x) => x.trim()) : undefined, problems = [], notes = new Map(), idle = new Map(on.map((d) => [d, []])), note = (at, text) => { if (!notes.has(text)) notes.set(text, `${at}: ${text}`) }
  const open = async (device) => idle.get(device).pop() ?? need(b, { device, tool: { ...tool, scene: undefined } }), first = await open(on[0]), all = await first.page.evaluate(() => window.attract?.clips ?? []); idle.get(on[0]).push(first); for (const d of on) forget(on.length > 1 ? file.replace(/(\.\w+)$/, `-${d}$1`) : file)
  const odd = wanted?.find((x) => !all.includes(x)); if (odd !== undefined || !all.length) { await first.close(); throw new UsageError(all.length ? `There is no clip "${odd}".` : 'This game has no clips.', all.length ? `Clips: ${all.join(', ')}.` : "Add some: game({ attract: [{ name: 'first boss', params: { level: 3 }, play: (g, bot) => bot.fight('boss') }] }). See: ./geco docs attract") }
  const parts = wanted ? [0.02, 0.15, 0.29, 0.43, 0.57, 0.71, 0.85, 0.97] : [0.1, 0.5, 0.9], some = wanted ?? all.slice(0, 9), jobs = on.flatMap((device) => some.map((name) => ({ device, name }))); if (!wanted && all.length > some.length) console.log(`${all.length} clips, the first ${some.length} are on the sheet. Others: --clips '${all.slice(some.length, some.length + 2).join(',')}'`)
  const done = await pool(jobs, async ({ device, name }) => {
    const s = await open(device), from = s.shots.length, had = (await s.problems()).length, at = `clip '${name}'${on.length > 1 ? ` on ${device}` : ''}`, r = await filmClip(s, name, parts), shots = s.shots.slice(from)
    if (r.error) problems.push({ level: 'error', text: `${at} ${r.error}` }); else {
      for (const x of (await s.page.evaluate(() => window.__gecoAudit())).out) { const [t, fix] = x.split('|'); note(at, `${t}\n  Fix: ${fix}`) } for (const x of (await faint(s.page)).slice(0, 2)) note(at, `the text "${x.text}" can hardly be read, its contrast to what is behind it is ${x.contrast.toFixed(1)}.`)
      if (r.ended !== null && r.ended + 2.6 < r.seconds * 0.85) note(at, `the round is ${r.won ? 'won' : 'lost'} after ${r.ended.toFixed(0)} of ${r.seconds} s, and the clip ends there.\n  Fix: write seconds: ${Math.ceil(r.ended + 2)}, or begin earlier: a smaller skip.`)
      for (const [i, x] of shots.entries()) if (await empty(x.png)) note(at, `there is next to nothing in the picture at ${x.label.split(': ').pop()}.\n  Fix: another camera, another skip, or bot.look(…).`); else if (i && await change(shots[i - 1].png, x.png) < 0.012) { note(at, `hardly anything moves around ${x.label.split(': ').pop()}.\n  Fix: give the bot something to do in play: (g, bot) => …, or another skip.`); break }
    }
    problems.push(...(await s.problems()).slice(had)); idle.get(device).push(s); return shots
  })
  for (const l of idle.values()) for (const s of l) await s.close(); if (printProblems(problems)) process.exitCode = 1; for (const n of [...notes.values()].slice(0, 12)) console.log('note: ' + n)
  for (const d of on) {
    const shots = done.flatMap((x, i) => jobs[i].device === d ? x : []), tall = DEVICES[d].height > DEVICES[d].width, rows = some.length, across = wanted ? tall ? 8 : 4 : parts.length * (tall ? Math.min(3, rows) : rows > 5 ? 2 : 1)
    for (const f of shots.length ? await sheets(shots, on.length > 1 ? file.replace(/(\.\w+)$/, `-${d}$1`) : file, { columns: across }) : []) console.log(`${rel(f)}   (look at it)`)
  }
}

export async function tour(args, flags) {
  if (/,/.test(flags.lang)) { for (const lang of flags.lang.split(',')) await tour(args, { ...flags, lang, ...(flags.out ? { out: String(flags.out).replace(/(\.\w+)$/, `-${lang}$1`) } : {}) }); return }
  const game = findGame(args[0]), file = sheetOf(game, flags, 'tour'), list = devices(flags)
  if (flags.clips) { const [, b] = await Promise.all([hint(), prepare(game)]); return clips(b, list, flags, { lenient: true, ...(flags.seed ? { seed: flags.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}), ...tuned(flags.tune) }) } forget(file)
  const tests = testFiles(game), [, b] = await Promise.all([hint(), prepare(game, tests.length ? { tests } : undefined)]), tool = { lenient: true, ...(flags.seed ? { seed: flags.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}), ...tuned(flags.tune) }
  const first = await need(b, { ...opening(flags, b), device: list[0], tool }), menu = await first.page.evaluate(MENU), levels = await first.page.evaluate(LEVELS), dares = await first.page.evaluate(CHALLENGES), own = codeFiles(b).some((f) => /\bcutscene\s*\(/.test(fs.readFileSync(f, 'utf8'))) ? await first.page.evaluate(() => (window.__gecoTests ?? []).map((t) => t.o)) : [], notes = new Map(), all = []; let kept = first
  if (!levels.length) levels.push({ scene: 'play', params: {} }); const begin = levels[0], brief = levels.length > 8, kinds = fills(codeFiles(b).map((f) => fs.readFileSync(f, 'utf8')).join('\n'))
  // Five seconds of play: exploring, with the engine's buttons, or where a game reads its devices itself real hands at random, and what they have opened is closed.
  const hands = ownHands(b), five = hands && hands.why !== 'menu: false' ? `window.__gecoOwn = ${JSON.stringify(hands)}; await t.mash(5); for (let i = 0; i < 4 && g.ui.nav.top && !g.ui.nav.top.loose; i++) { g.ui.nav.top.back?.(); await t.wait(0.3) }` : 't.films = true; await t.explore({ seconds: 5 }).catch(() => {}); for (let i = 0; g.filming && i < 60; i++) await t.wait(0.5)'
  const look = async (s, job, what) => { const a = await s.page.evaluate(() => window.__gecoAudit()), f = await faint(s.page), at = `${what}${list.length > 1 ? ` on ${job.device}` : ''}`; for (const x of a.out) { const [t, fix] = x.split('|'); if (!notes.has(t)) notes.set(t, `${at}: ${t}\n  Fix: ${fix}`) } for (const x of f.slice(0, 3)) if (!notes.has(x.text)) notes.set(x.text, `${at}: the text "${x.text}" can hardly be read, its contrast to what is behind it is ${x.contrast.toFixed(1)}.`) }
  const go = async (s, js, quiet) => { if (s.dead) return false /* caught in a loop: said once, and every further try would take minutes */; const r = await s.pilot(js, { limit: 60 }); if (r.crashed) throw Object.assign(new Error(r.error.message), { crashed: true }); if (r.error && !quiet) all.push({ level: 'error', text: stopped(r.error).join('\n') }); return !r.error }
  const jobs = list.flatMap((device) => [
    { device, async run(s) {
      if (!menu.title) return; await go(s, 'async (t) => { await t.wait(2); await t.shot("title") }'); await look(s, this, 'title')
      const open = async (js, label) => { if (await go(s, panel(js, label)) && await s.page.evaluate(() => window.__open)) { await look(s, this, label); await go(s, 'async (t, g) => { const l = g.ui.nav.top; l?.back?.(); await new Promise((r) => setTimeout(r, 250)); await t.wait(0.3) }') } }
      if (menu.modes) await open('s.play()', 'modes'); for (const l of menu.levels.slice(0, 3)) await open(`s.begin(s.o.modes.find((m) => m.id === ${JSON.stringify(l.mode ?? null)}))`, l.label)
      if (menu.home && dares.length) await open('void g.challenges.open()', 'challenges'); if (menu.home) { await open('s.howto()', 'how to play'); await open('s.settings()', 'settings'); await open('s.credits()', 'credits') } if (menu.choose) await open(`${HAND[device] ? `nav.use('${HAND[device]}'); nav.from = { hand: '${HAND[device]}', id: '${HAND[device]}' }; ` : ''}s.seats(undefined, undefined, [])`, menu.choose)
    } },
    // Menus that the game has made itself: every screen that somebody finds who presses all there is.
    ...(menu.own ? [{ device, async run(s) {
      const most = Math.round(await patience(40000) / 1000), r = await s.pilot(`async (t, g) => { const seen = new Set(), found = window.__own = []; let first = ${menu.title}; const { left } = await t.menus({ seconds: ${most}, cards: 3, each: async (name) => { if (first || name === 'the display' || seen.has(name) || seen.size > 11) { first = false; return } seen.add(name); await t.shot('menu: ' + name); found.push([name, window.__gecoAudit().out]) } }); window.__late = left }`, { limit: most + 40 })
      if (r.error) all.push({ level: 'error', text: stopped(r.error).join('\n') }); const [own, late] = await s.page.evaluate(() => [window.__own ?? [], window.__late ?? []]).catch(() => [[], []]); for (const [name, out] of own) for (const x of out) { const [t, fix] = x.split('|'); if (!notes.has(t)) notes.set(t, `the screen "${name}"${list.length > 1 ? ` on ${device}` : ''}: ${t}\n  Fix: ${fix}`) }
      if (late.length) notes.set('late', `there was no time for ${late.slice(0, 4).join(', ')}${late.length > 4 ? ` and ${late.length - 4} more` : ''}${list.length > 1 ? ` on ${device}` : ''}: what is behind it is not on the sheet.\n  Fix: one device at a time takes less: --device ${device}.`)
    } }] : []),
    ...levels.map(({ scene, params }) => ({ device, tool: { scene, params }, async run(s) {
      const name = say(params) || 'play'; await go(s, `async (t) => { await t.wait(1); ${brief ? '' : `await t.shot(${JSON.stringify(`${name}: start`)})`} }`); if (!brief) await look(s, this, name)
      await go(s, `async (t, g) => { ${five}; await t.shot(${JSON.stringify(`${name}: after 5 s`)}) }`); await look(s, this, `${name} after 5 s`)
      if (!brief && device === list[0]) await go(s, `async (t, g) => { if (g.over) { await t.start(${JSON.stringify(scene)}, ${JSON.stringify(params)}); await t.wait(1) } if (g.sceneName !== ${JSON.stringify(scene)}) return; const all = window.__gecoAlong(); if (!all.length) return; const fov = g.camera.three.fov, css = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '#geco > :not(canvas) { visibility: hidden !important }' })); for (const [eye, at, share] of all) { t.view(eye, at); for (let i = 0; i < 12; i++) g._frame(0.1, 1, false); const c = g.camera.three; c.position.set(...eye); c.lookAt(...at); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.render.draw(0); await window.__gecoShot(${JSON.stringify(name)} + ': ' + share + ' % along') } css.remove(); t.view() }`, true)
      for (const x of s.shots.filter((x) => / % along$/.test(x.label))) if (await empty(x.png)) s.shots.splice(s.shots.indexOf(x), 1)
      if (kinds !== null && scene === begin.scene && params === begin.params) { await go(s, `async (t) => { const all = ${JSON.stringify(kinds ?? [])}; if (!await t.crowd(...all)) { await t.start(${JSON.stringify(scene)}, ${JSON.stringify(params)}); await t.wait(1); if (!await t.crowd(...all)) return } await t.shot('everything at once') }`, true); await look(s, this, 'with everything on the display at once') }
    } })),
    // A challenge as somebody plays it who has pressed its card: what to do, on the way, and the end.
    ...dares.slice(0, 1).map(({ params: { challenge: id }, seconds }) => ({ device, async run(s) {
      const shot = (label) => `await t.shot(${JSON.stringify(`${id}: ${label}`)})`; await go(s, `async (t, g) => { g.challenges.start('${id}'); await t.wait(1); ${shot('what to do')} }`); await look(s, this, `challenge ${id}, before it starts`)
      await go(s, `async (t, g) => { await t.until(() => g.challenge.state === 'run', 9); await t.explore({ seconds: 3 }).catch(() => {}); ${shot('after 3 s')} }`); await look(s, this, `challenge ${id}`)
      if (seconds < 100) { await go(s, `async (t, g) => { await t.explore({ seconds: ${seconds} }).catch(() => {}); await t.until(() => g.over, ${seconds + 30}); for (let i = 0; i < 9; i++) { await t.wait(0.2); g._frame(0.25, 1, false); await new Promise((r) => setTimeout(r, 90)) } ${shot('the end')} }`); await look(s, this, `challenge ${id}, its end`) }
    } })),
    ...(menu.choose === 'players' && !HAND[device] ? [{ device, tool: { scene: begin.scene, params: { ...begin.params, players: 2 } }, async run(s) { await go(s, 'async (t) => { await t.wait(1); await t.shot("two players") }'); await look(s, this, 'two players') } }] : []),
    ...menu.others.filter((x) => !levels.some((l) => l.scene === x)).map((scene) => ({ device, scene, tool: { scene }, async run(s) { this.left = !await go(s, `async (t, g) => { await t.wait(2); await t.shot(${JSON.stringify(`scene ${scene}`)}); t.expect(g.sceneName === ${JSON.stringify(scene)}) }`, true) } })),
    ...(menu.menu ? [['pause', 'await t.wait(3); g.ui.shell.pause()'], ['lose', 'await t.wait(1); const h = t.hero; if (h?.hurt && h.alive) { h.safe = 0; h.hurt(1e9); for (let i = 0; i < 60 && !g.over; i++) await t.wait(0.1) } if (!g.over) g.lose(); await t.wait(3)'], ['win', 'await t.wait(1); g.win({ stars: 3 }); await t.wait(3)']] : []).map(([what, js]) => ({ device, tool: begin, async run(s) {
      await go(s, `async (t, g) => { ${js}; for (let i = 0; i < 9; i++) { g._frame(0.25, 1, false); await new Promise((r) => setTimeout(r, 90)) } await t.shot(${JSON.stringify(what === 'win' ? 'win (without your text)' : what)}) }`); await look(s, this, what)
      // What the game's own buttons in the pause menu open.
      if (what === 'pause') await go(s, `async (t, g) => { const S = g.ui.shell, nav = g.ui.nav, wait = async () => { for (let i = 0; i < 4; i++) { g._frame(0.25, 1, false); await new Promise((r) => setTimeout(r, 60)) } }; for (const r of S.o.pause ?? []) { const b = S.pausing && [...S.pausing.el.querySelectorAll('[data-f]')].find((x) => x.textContent.trim().startsWith(r.label)); if (!b || !r.run) continue; b.click(); await wait(); if (nav.top !== S.pausing?.layer) await t.shot('pause: ' + r.label); for (let i = 0; i < 6 && S.pausing && nav.top !== S.pausing.layer; i++) { const l = nav.top; if (l.back) l.back(); else nav.close(l); await wait() } } }`)
    } })),
  ])
  const done = await pool(jobs, (job) => twice(async () => {
    const s = kept && job === jobs[0] ? kept : await need(b, { ...opening(flags, b), device: job.device, tool: { ...tool, ...job.tool } }); kept = undefined
    try { await s.page.evaluate(() => window.__gecoWatch({ films: true })); await job.run(s); return { shots: s.shots, films: s.films, problems: await s.problems() } } finally { await s.close() }
  }))
  // The game's own tests reach what nobody finds in five seconds: every other cutscene, up to the last one.
  const films = done.flatMap((d) => d.films)
  await pool(own, async (o, i) => { const s = await need(b, { device: list[0], tool: { ...tool, scene: o.scene ?? 'play', ...(o.params ? { params: o.params } : {}), ...(o.seed !== undefined ? { seed: o.seed } : {}) } }); await s.page.evaluate(() => window.__gecoWatch({ films: true })); await s.pilot(`(t, g) => { t.films = true; return window.__gecoTests[${i}].fn(t, g) }`, { limit: 40 }); films.push(...s.films); await s.close() })
  const bad = []; done.forEach((d, i) => { const j = jobs[i]; if (j.scene && (j.left || d.problems.some((p) => p.level === 'error'))) { if (!bad.includes(j.scene)) bad.push(j.scene); d.shots = [] } else all.push(...d.problems) })
  // Scenes that only lead to one that is there already show nothing new.
  for (const [i, d] of done.entries()) if (jobs[i].scene && d.shots.length) for (const [k, o] of done.entries()) if (jobs[k].device === jobs[i].device && jobs[k].tool?.params && o.shots.length && await change(o.shots[0].png, d.shots[0].png) < 0.03) { d.shots = []; break }
  const loads = await loadingShots(b, list, opening(flags, b).query); for (const x of loads) for (const t of x.bad) if (!notes.has(t)) notes.set(t, `${x.label} screen: ${t}.\n  Fix: write less, or make it smaller, with loading: { css: '.geco-first h1 { font-size: 9vmin }' } or in page/load.html.`)
  const shots = [...loads, ...done.flatMap((d, i) => d.shots.map((x) => ({ ...x, label: list.length > 1 ? `${jobs[i].device} ${x.label}` : x.label })))]
  if (printProblems(all)) process.exitCode = 1; for (const n of [...notes.values()].slice(0, 12)) console.log('note: ' + n)
  if (bad.length) console.log(`Not shown: scene ${bad.join(', ')}, which need${bad.length > 1 ? '' : 's'} params or lead${bad.length > 1 ? '' : 's'} elsewhere. See one with ./geco shot ${args[0]} --scene ${bad[0]} --params '{…}'`)
  if (brief) console.log(`${levels.length} levels: each is shown after 5 s of play only.`)
  for (const f of films) if (films.find((x) => x.id === f.id) === f) shots.push(f)
  const files = await sheets(shots, file); console.log(`${files.map(rel).join('\n')}   ${files.length > 1 ? `${shots.length} pictures on ${files.length} sheets` : `${shots.length} pictures`} (look at them)`)
}
