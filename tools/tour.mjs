// ./geco tour: every screen of a game on one sheet. It learns from the game's own menu options what there is to see.
import path from 'node:path'
import { findGame } from './build.mjs'
import { printProblems, stopped } from './session.mjs'
import { change, faint, forget, sheets } from './sheet.mjs'
import { devices } from './play.mjs'
import { hint, LEVELS, need, pool, prepare, rel, say } from './run.mjs'

/** What can be opened from the title. */
const MENU = `(() => { const g = window.__geco.g, s = g.ui?.shell, o = s?.o, home = g.sceneName === 'title' && !g.config.scenes?.title && !!s, p = g.config.players, most = typeof p === 'number' ? p : p?.max ?? 1, first = o?.modes.find((m) => s.levelsOf(m).length)
  return { title: g.sceneName === 'title', home, modes: home && o.modes.length && (o.modes.length > 3 || !!first), levels: home ? [...(o.levels.length ? [{ label: 'levels', mode: o.modes.find((m) => !m.levels && m.levels !== false)?.id }] : []), ...o.modes.filter((m) => m.levels).map((m) => ({ label: 'levels of ' + m.label, mode: m.id }))] : [], choose: home && (most > 1 ? 'players' : Object.keys(o.picks).length ? 'choices' : ''), others: Object.keys(g.config.scenes ?? {}).filter((k) => k !== 'title' && k !== 'play'), menu: g.config.menu !== false } })()`
/** Who has just pressed Play on a device: the lobby shows it. */
const HAND = { phone: 'touch', portrait: 'touch', tablet: 'touch', tv: 'remote' }
/** Opens a screen of the title, gives its animation time, takes the picture, goes back. */
const panel = (open, label) => `async (t, g) => { const s = g.ui.shell, nav = g.ui.nav, n = nav.layers.length; ${open}; for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 90)); await t.wait(0.1); g._frame(0.1, 1, false) } if (nav.layers.length > n) { await t.shot(${JSON.stringify(label)}); window.__open = true } else window.__open = false }`

export async function tour(args, flags) {
  const game = findGame(args[0]), file = flags.out ? path.resolve(String(flags.out)) : path.join(game.dir, 'dist', 'shots', 'tour.jpg'), list = devices(flags); forget(file)
  const [, b] = await Promise.all([hint(), prepare(game)]), tool = { lenient: true, ...(flags.seed ? { seed: flags.seed } : {}), ...(flags.quality ? { quality: String(flags.quality) } : {}) }
  const first = await need(b, { device: list[0], tool }), menu = await first.page.evaluate(MENU), levels = await first.page.evaluate(LEVELS), notes = new Map(), all = []; let kept = first
  if (!levels.length) levels.push({ scene: 'play', params: {} }); const begin = levels[0], brief = levels.length > 8
  const look = async (s, job, what) => { const a = await s.page.evaluate(() => window.__gecoAudit()), f = await faint(s.page), at = `${what}${list.length > 1 ? ` on ${job.device}` : ''}`; for (const x of a.out) { const [t, fix] = x.split('|'); if (!notes.has(t)) notes.set(t, `${at}: ${t}\n  Fix: ${fix}`) } for (const x of f.slice(0, 3)) if (!notes.has(x.text)) notes.set(x.text, `${at}: the text "${x.text}" can hardly be read, its contrast to what is behind it is ${x.contrast.toFixed(1)}.`) }
  const go = async (s, js, quiet) => { const r = await s.pilot(js, { limit: 60 }); if (r.error && !quiet) all.push({ level: 'error', text: stopped(r.error).join('\n') }); return !r.error }
  const jobs = list.flatMap((device) => [
    { device, async run(s) {
      if (!menu.title) return; await go(s, 'async (t) => { await t.wait(2); await t.shot("title") }'); await look(s, this, 'title')
      const open = async (js, label) => { if (await go(s, panel(js, label)) && await s.page.evaluate(() => window.__open)) { await look(s, this, label); await go(s, 'async (t, g) => { const l = g.ui.nav.top; l?.back?.(); await new Promise((r) => setTimeout(r, 250)); await t.wait(0.3) }') } }
      if (menu.modes) await open('s.play()', 'modes'); for (const l of menu.levels.slice(0, 3)) await open(`s.begin(s.o.modes.find((m) => m.id === ${JSON.stringify(l.mode ?? null)}))`, l.label)
      if (menu.home) { await open('s.howto()', 'how to play'); await open('s.settings()', 'settings') } if (menu.choose) await open(`${HAND[device] ? `nav.use('${HAND[device]}'); nav.from = { hand: '${HAND[device]}', id: '${HAND[device]}' }; ` : ''}s.seats(undefined, undefined, [])`, menu.choose)
    } },
    ...levels.map(({ scene, params }) => ({ device, tool: { scene, params }, async run(s) {
      const name = say(params) || 'play'; await go(s, `async (t) => { await t.wait(1); ${brief ? '' : `await t.shot(${JSON.stringify(`${name}: start`)})`} }`); if (!brief) await look(s, this, name)
      await go(s, `async (t) => { if (t.explore) await t.explore({ seconds: 5 }).catch(() => {}); else await t.mash(5); await t.shot(${JSON.stringify(`${name}: after 5 s`)}) }`); await look(s, this, `${name} after 5 s`)
    } })),
    ...(menu.choose === 'players' && !HAND[device] ? [{ device, tool: { scene: begin.scene, params: { ...begin.params, players: 2 } }, async run(s) { await go(s, 'async (t) => { await t.wait(1); await t.shot("two players") }'); await look(s, this, 'two players') } }] : []),
    ...menu.others.filter((x) => !levels.some((l) => l.scene === x)).map((scene) => ({ device, scene, tool: { scene }, async run(s) { this.left = !await go(s, `async (t, g) => { await t.wait(2); await t.shot(${JSON.stringify(`scene ${scene}`)}); t.expect(g.sceneName === ${JSON.stringify(scene)}) }`, true) } })),
    ...(menu.menu ? [['pause', 'await t.wait(3); g.ui.shell.pause()'], ['lose', 'await t.wait(1); const h = t.hero; if (h?.hurt && h.alive) { h.safe = 0; h.hurt(1e9); for (let i = 0; i < 60 && !g.over; i++) await t.wait(0.1) } if (!g.over) g.lose(); await t.wait(3)'], ['win', 'await t.wait(1); g.win({ stars: 3 }); await t.wait(3)']] : []).map(([what, js]) => ({ device, tool: begin, async run(s) {
      await go(s, `async (t, g) => { ${js}; for (let i = 0; i < 9; i++) { g._frame(0.25, 1, false); await new Promise((r) => setTimeout(r, 90)) } await t.shot(${JSON.stringify(what === 'win' ? 'win (without your text)' : what)}) }`); await look(s, this, what)
    } })),
  ])
  const done = await pool(jobs, async (job) => {
    const s = kept && job === jobs[0] ? kept : await need(b, { device: job.device, tool: { ...tool, ...job.tool } }); kept = undefined; await job.run(s)
    const p = await s.problems(), x = { shots: s.shots, problems: p }; await s.close(); return x
  })
  const bad = []; done.forEach((d, i) => { const j = jobs[i]; if (j.scene && (j.left || d.problems.some((p) => p.level === 'error'))) { if (!bad.includes(j.scene)) bad.push(j.scene); d.shots = [] } else all.push(...d.problems) })
  // Scenes that only lead to one that is there already show nothing new.
  for (const [i, d] of done.entries()) if (jobs[i].scene && d.shots.length) for (const [k, o] of done.entries()) if (jobs[k].device === jobs[i].device && jobs[k].tool?.params && o.shots.length && await change(o.shots[0].png, d.shots[0].png) < 0.03) { d.shots = []; break }
  const shots = done.flatMap((d, i) => d.shots.map((x) => ({ ...x, label: list.length > 1 ? `${jobs[i].device} ${x.label}` : x.label })))
  if (printProblems(all)) process.exitCode = 1; for (const n of [...notes.values()].slice(0, 12)) console.log('note: ' + n)
  if (bad.length) console.log(`Not shown: scene ${bad.join(', ')}, which need${bad.length > 1 ? '' : 's'} params or lead${bad.length > 1 ? '' : 's'} elsewhere. See one with ./geco shot ${args[0]} --scene ${bad[0]} --params '{…}'`)
  if (brief) console.log(`${levels.length} levels: each is shown after 5 s of play only.`)
  const files = await sheets(shots, file); console.log(`${files.map(rel).join('\n')}   ${files.length > 1 ? `${shots.length} pictures on ${files.length} sheets` : `${shots.length} pictures`} (look at them)`)
}
