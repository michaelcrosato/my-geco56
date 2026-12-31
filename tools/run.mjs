// What all commands that open a game share: building with a type check beside it, many pages at once, short words for a run.
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { buildGame, ROOT, UsageError } from './build.mjs'
import { browser, died } from './browser.mjs'
import { size } from './parts.mjs'
import { fits } from './room.mjs'
import { openPlay, printProblems } from './session.mjs'
import { typecheck } from './typecheck.mjs'
import { voices } from './voice.mjs'

export { size }
export const rel = (f) => path.relative(process.cwd(), f) || '.'
export const json = (text, flag, example) => { try { return JSON.parse(text) } catch { throw new UsageError(`${flag} is not JSON: ${String(text).slice(0, 80)}`, `Example: ${flag} '${example}'`) } }

/** What the system refuses says nothing about the game: a line about this machine, or nothing for any other error. */
export function refused({ code, syscall, path: at, dest, message }) {
  if (/(target|page) crashed|has been closed/i.test(message)) return died(undefined, 'A page died').message
  const f = dest ?? at, what = f ? ` (${rel(String(f))})` : '', no = (why, fix) => `${why}${what}.\n  Fix: ${fix}`
  if (code === 'ENOSPC' || code === 'EDQUOT') return no('The disk is full', `Make room, then run the command again. What the tools keep and can make anew: ${rel(path.join(ROOT, '.cache', 'maps'))}, ${rel(path.join(ROOT, '.cache', 'tests'))} and the folders dist of the games.`)
  if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM' || code === 'ENOENT' && syscall === 'mkdir' /* Node's word for the same, below a folder that is not there */) return no('This may not be written', 'The tools write into the folder of the engine (.cache) and of the game (dist): work in a copy that belongs to you.')
  if (code === 'EMFILE' || code === 'ENFILE' || code === 'ENOMEM' || code === 'EAGAIN') return no(`This machine has no ${code === 'ENOMEM' ? 'memory' : code === 'EAGAIN' ? 'room for another program' : 'more files to open'} left`, 'Close other programs, or run fewer commands at the same time.')
}

/** 'false' becomes false, '7' a number, anything else stays a word. */
export const value = (s) => s === 'true' || s === 'false' ? s === 'true' : s.trim() && !Number.isNaN(+s) ? +s : s.trim()
/** --tune run=7,weather=Rain: numbers of the game's tune() for this run. Gives what openPlay takes, or nothing. */
export function tuned(flag, more) {
  if (flag === undefined && !more) return {}; const out = {}, bad = (what) => new UsageError(what, 'Write name=value, several with commas: --tune run=7,guard.sight=14,fog=false. ./geco brief <game> lists the names.')
  if (flag === true) throw bad('--tune needs a name and a value.'); for (const part of String(flag ?? '').split(',').filter(Boolean)) { const m = /^\s*([\w$.]+)\s*=(.+)$/.exec(part); if (!m) throw bad(`--tune does not understand "${part}".`); out[m[1]] = value(m[2]) }
  return { tune: { ...out, ...more } }
}

/** Languages made of the game's own, to try it in them. */
const TRIALS = { 'en-XA': 'accents, a third longer', 'zh-XC': 'Chinese characters', 'ar-XB': 'right to left' }
/** --lang de, or ar-XB: the address says it, as it does on a hub. */
export function language(flags, b) {
  const { lang } = flags; if (lang === undefined) return ''; const own = b?.texts ? [b.texts.list.language, ...Object.keys(b.texts.more)] : []
  if (!TRIALS[lang] && !own.includes(lang) && !b?.finished) throw new UsageError(`The game does not speak "${lang}".`, `${own.length > 1 ? `It speaks ${own.join(', ')}. ` : ''}To try it: ${Object.entries(TRIALS).map(([k, v]) => `--lang ${k} (${v})`).join(', ')}. A translation goes into translations/de.json in its folder: ./geco docs words`)
  return `lang=${encodeURIComponent(lang)}`
}
/** What --size 1024x600, --query '?noui', --lang and --real say about how a page is opened. */
export function opening(flags, b) {
  const m = flags.size === undefined ? undefined : /^(\d{2,5})\s*[x×,]\s*(\d{2,5})$/i.exec(String(flags.size)); if (m === null) throw new UsageError(`--size ${flags.size} is no size.`, 'Width and height in pixels: --size 1024x600')
  const [, asked, at] = /^\??([^#]*)(#.*)?$/.exec(String(flags.query ?? '')), all = [asked, language(flags, b)].filter(Boolean).join('&'), query = all || at ? { query: `${all && '?' + all}${at ?? ''}` } : {}
  return { ...(m ? { page: { width: +m[1], height: +m[2] } } : {}), ...query, ...(flags.real ? { live: true } : {}) }
}
/** Where the pictures of a game go: into its folder, or beside a finished file. */
export const shotsOf = (game) => game.html ? path.join(game.dir, `${game.name}-shots`) : path.join(game.dir, 'dist', 'shots')

/** Where --out says: a file, or a folder in which it gets its usual name. */
export const outOf = (out, name) => { const f = path.resolve(String(out)); return /[\\/]$/.test(out) || fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, name) : f }
/** The sheet of a command: where --out says, else beside the others, with the language in its name. */
export const sheetOf = (game, flags, name, file = `${name}${flags.lang ? '-' + flags.lang : ''}.jpg`) => flags.out ? outOf(flags.out, file) : path.join(shotsOf(game), file)

/** Does a script or a test look at anything? Where the processor draws, whatever does not is played unseen (blind.js), which takes a tenth of the time. */
export const LOOKS = /\.(shot|film|picture)\s*\(/
/** Tells why pictures take a while where the processor has to draw them. unseen: nobody has asked for any. */
export const hint = async (unseen = false) => { if ((await browser()).gpu === 'software') console.log(unseen ? 'No graphics card was found: whatever takes no picture is played unseen, which is quick. --shots lets the processor draw how each ends.' : 'No graphics card was found, so the processor draws: each picture takes seconds and is in low quality. With --quality high it looks as it does for most players, and takes three times as long. Give check and tour a limit of ten minutes.') }
export const typeErrors = (types, max) => { if (!types.length) return; console.log(`${types.length} type error${types.length > 1 ? 's' : ''}${types.length > max ? `, the first ${max}` : ''}:`); for (const e of types.slice(0, max)) console.log(e) }
/** Checks the types of a game, tells what is wrong as soon as it is known, and keeps new lines from being recorded before all is right: that takes a second for each of them. */
export const typed = (game, max) => { const types = typecheck(game).then((t) => { typeErrors(t, max); return t }, unchecked); voices.later = async () => (await types).length ? 'the types are right' : undefined; return types }
/** TypeScript itself does not run here: no reason to stop, but nobody should take it for a game without wrong types. */
const unchecked = (e) => { console.log(`warning: The types were not checked, because TypeScript does not run here: ${String(e?.message ?? e).split('\n')[0]}\n  Fix: run ./setup, which puts back what is missing. Wrong options are still named while the game runs.`); return Object.assign([], { unknown: true }) }
/** Builds a game and checks its types at the same time. Type errors come first: they usually explain whatever goes wrong afterwards. ships: a file for players, in which every line is spoken. */
export async function prepare(game, o, ships = false) {
  if (game.html) return buildGame(game)
  const types = typed(game, 3); if (ships) voices.later = undefined
  const [b] = await Promise.allSettled([buildGame(game, o), types]); if (b.status === 'rejected') throw b.reason; return b.value
}

/** How many pages this machine can play at once without them slowing each other down or filling its memory. unseen: they draw nothing, and need one processor each. */
export async function lanes(unseen = false) { const n = os.cpus().length; return fits(unseen ? Math.max(1, Math.min(6, n - 1)) : (await browser()).gpu === 'software' ? Math.max(1, Math.min(4, Math.floor(n / 4))) : Math.max(2, Math.min(6, Math.floor(n / 4))), 12) }
/** Runs fn for every job, several at a time. Results keep the order of the jobs; told hears each as soon as all before it are there. */
export async function pool(jobs, fn, told, most) {
  const out = [], n = Math.min(jobs.length, most ?? await lanes()); let next = 0, said = 0
  await Promise.all(Array.from({ length: n }, async () => { while (next < jobs.length) { const i = next++; out[i] = { r: await fn(jobs[i], i) }; while (out[said]) { told?.(out[said].r, jobs[said]); said++ } } }))
  return out.map((x) => x.r)
}
/** Does a job, and once more if its page has died: that is the machine's fault, not the game's. fn gives { r } with what the pilot said. */
export async function again(fn) { const x = await fn(); return x.r?.crashed ? fn() : x }
/** The same for a job that throws. */
export async function twice(fn, fix) { for (let n = 0; ; n++) try { return await fn() } catch (e) { if (!e.crashed && !/crashed|has been closed/i.test(e.message)) throw e; if (n) throw died(fix) } }
/** Opens a game, or says why it did not start. */
export async function need(built, o) {
  const s = await openPlay(built, o.sees === false ? { ...o, blind: true } /* nobody looks at it: then it is quicker not to draw at all, also where there is a card */ : o); if (s.state === 'ready') return s
  const p = await s.problems(); await s.close(); if (p.length) printProblems(p); else console.log(s.state); throw Object.assign(new UsageError('The game did not start.', p.length || /endless/.test(s.state) ? 'Correct the error above.' : 'See above.'), { told: true })
}

const short = (v) => typeof v === 'object' && v ? JSON.stringify(v).replace(/"/g, '').slice(0, 24) : String(v)
/** { level: 2, weapon: 'sword' } becomes "level 2, weapon sword". */
export const say = (params) => Object.entries(params ?? {}).map(([k, v]) => `${k} ${short(v)}`).join(', ')
/** How many of the draw calls of a picture are for what mirrors, cameras and portals show: they take turns, and it is the dearest turn. */
export const viewed = ({ views }) => views?.most ? ` (${views.most} of them for the turn of ${views.count === 1 ? 'one mirror, camera or portal' : `${views.count} mirrors, cameras or portals`})` : ''
/** What the player sees at the end: one line about the state of a run. */
export async function summary(s, brief = false) {
  if (s.dead) return 'It had to be stopped.'
  const a = await s.page.evaluate(() => { const x = window.__gecoAudit(), h = window.__geco.g.player?.entity; return { ...x, played: window.__geco.played, won: window.__geco.g.won, hp: h?.maxHp ? `${Math.ceil(h.hp)} of ${h.maxHp} health` : '' } })
  const p = await s.page.evaluate(() => window.__gecoPace()), pace = p ? ` ${p.fps.toFixed(0)} pictures a second${p.slow ? `, ${p.slow} took over 50 ms, the longest ${p.worst.ms.toFixed(0)} ms at ${p.worst.at.toFixed(1)} s in "${p.worst.scene}"` : ', none took over 50 ms'}${s.gpu === 'software' ? ' (without a graphics card: that says nothing about players)' : ''}.` : ''
  if (brief) return `${a.played.toFixed(0)} s${a.over ? `, ${a.won ? 'won' : 'lost'}` : ''}${a.scene === 'play' ? '' : `, in "${a.scene}"`}${a.hero ? `, at ${a.hero.join(', ')}` : ''}${a.hp ? `, ${a.hp}` : ''}${pace && `;${pace}`}`
  return `${a.played.toFixed(1)} s played${a.over ? `, ${a.won ? 'won' : 'lost'}` : ''}. In "${a.scene}"${Math.abs(a.played - a.time) > 1 ? ` for ${a.time.toFixed(1)} s` : ''}: ${a.entities} entities, ${a.calls} draw calls${viewed(a)}, ${(a.tris / 1000).toFixed(0)}k triangles${a.hero ? `, player at ${a.hero.join(', ')}${a.hp ? `, ${a.hp}` : ''}` : ''}.${pace}`
}
/** Every level of the game's menu and every mode that has none, as the menu would start them: [{ scene, params }]. */
export const LEVELS = `(window.__geco.g.ui?.shell?.rounds?.() ?? []).map(({ scene, params }) => ({ scene, params }))`
/** Every challenge of the game, in the same way. */
export const CHALLENGES = `(window.__geco.g.challenges?.list ?? []).map(({ id, scene, seconds }) => ({ scene, params: { challenge: id }, seconds }))`
/** The code a game is written in: what its first file leads to, also outside its folder. */
export const codeFiles = (b) => b.files.filter((f) => /\.[tj]sx?$/.test(f))
