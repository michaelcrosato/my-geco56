// What all commands that open a game share: building with a type check beside it, many pages at once, short words for a run.
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { buildGame, UsageError } from './build.mjs'
import { browser } from './browser.mjs'
import { fits } from './room.mjs'
import { openPlay, printProblems } from './session.mjs'
import { typecheck } from './typecheck.mjs'

export const rel = (f) => path.relative(process.cwd(), f) || '.', size = (n) => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'
export const json = (text, flag, example) => { try { return JSON.parse(text) } catch { throw new UsageError(`${flag} is not JSON: ${String(text).slice(0, 80)}`, `Example: ${flag} '${example}'`) } }

/** Tells why pictures take a while where the processor has to draw them. */
export const hint = async () => { if ((await browser()).gpu === 'software') console.log('No graphics card was found, so the processor draws: each picture takes seconds and is in low quality. With --quality high it looks as it does for most players, and takes three times as long.') }
export const typeErrors = (types, max) => { if (!types.length) return; console.log(`${types.length} type error${types.length > 1 ? 's' : ''}${types.length > max ? `, the first ${max}` : ''}:`); for (const e of types.slice(0, max)) console.log(e) }
/** Builds a game and checks its types at the same time. Type errors come first: they usually explain whatever goes wrong afterwards. */
export async function prepare(game, o) {
  const types = typecheck(game), [b, t] = await Promise.allSettled([buildGame(game, o), types]); if (b.status === 'rejected') throw b.reason
  if (t.status === 'fulfilled') typeErrors(t.value, 3); return b.value
}

/** How many pages this machine can play at once without them slowing each other down or filling its memory. */
export async function lanes() { const n = os.cpus().length; return fits((await browser()).gpu === 'software' ? Math.max(1, Math.min(4, Math.floor(n / 4))) : Math.max(2, Math.min(6, Math.floor(n / 4))), 12) }
/** Runs fn for every job, several at a time. Results keep the order of the jobs; told hears each as soon as all before it are there. */
export async function pool(jobs, fn, told, most) {
  const out = [], n = Math.min(jobs.length, most ?? await lanes()); let next = 0, said = 0
  await Promise.all(Array.from({ length: n }, async () => { while (next < jobs.length) { const i = next++; out[i] = { r: await fn(jobs[i], i) }; while (out[said]) { told?.(out[said].r, jobs[said]); said++ } } }))
  return out.map((x) => x.r)
}
/** Opens a game, or says why it did not start. */
export async function need(built, o) {
  const s = await openPlay(built, o); if (s.state === 'ready') return s
  const p = await s.problems(); await s.close(); if (p.length) printProblems(p); else console.log(s.state); throw Object.assign(new UsageError('The game did not start.', p.length || /endless/.test(s.state) ? 'Correct the error above.' : 'See above.'), { told: true })
}

const short = (v) => typeof v === 'object' && v ? JSON.stringify(v).replace(/"/g, '').slice(0, 24) : String(v)
/** { level: 2, weapon: 'sword' } becomes "level 2, weapon sword". */
export const say = (params) => Object.entries(params ?? {}).map(([k, v]) => `${k} ${short(v)}`).join(', ')
/** What the player sees at the end: one line about the state of a run. */
export async function summary(s, brief = false) {
  if (s.dead) return 'It had to be stopped.'
  const a = await s.page.evaluate(() => { const x = window.__gecoAudit(), h = window.__geco.g.player?.entity; return { ...x, played: window.__geco.played, won: window.__geco.g.won, hp: h?.maxHp ? `${Math.ceil(h.hp)} of ${h.maxHp} health` : '' } })
  if (brief) return `${a.played.toFixed(0)} s${a.over ? `, ${a.won ? 'won' : 'lost'}` : ''}${a.scene === 'play' ? '' : `, in "${a.scene}"`}${a.hero ? `, at ${a.hero.join(', ')}` : ''}${a.hp ? `, ${a.hp}` : ''}`
  return `${a.played.toFixed(1)} s played${a.over ? `, ${a.won ? 'won' : 'lost'}` : ''}. In "${a.scene}"${Math.abs(a.played - a.time) > 1 ? ` for ${a.time.toFixed(1)} s` : ''}: ${a.entities} entities, ${a.calls} draw calls, ${(a.tris / 1000).toFixed(0)}k triangles${a.hero ? `, player at ${a.hero.join(', ')}${a.hp ? `, ${a.hp}` : ''}` : ''}.`
}
/** Every level of the game's menu and every mode that has none, as the menu would start them: [{ scene, params }]. */
export const LEVELS = `(() => {
  const s = window.__geco.g.ui?.shell, o = s?.o; if (!o) return []; const run = (m, l) => ({ scene: l?.scene ?? m?.scene ?? 'play', params: { ...(m ? { mode: m.id } : {}), ...(l ? { level: l.id } : {}) } })
  const shared = o.modes.find((m) => m.levels === undefined); return [...(shared || !o.modes.length ? o.levels.map((l) => ({ scene: run(shared, l).scene, params: { level: l.id } })) : []), ...o.modes.flatMap((m) => m.levels ? m.levels.map((l) => run(m, l)) : s.levelsOf(m).length ? [] : [run(m)])]
})()`
export const codeFiles = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => /\.[tj]s$/.test(f) && !/^(dist|tests|assets|tools|art|node_modules)[\\/]/.test(f)).map((f) => path.join(dir, f))
