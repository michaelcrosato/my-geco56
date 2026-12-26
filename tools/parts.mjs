// What is packed into a game's file: which words brought it, how large it is, and whether anybody has ever used it.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
import { place } from './names.mjs'

export const size = (n) => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'
/** '*' stands for anything. Without a kind in front it is about names of every kind: 'cave*', 'music:cave*'. */
export const like = (pattern) => { const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`); return pattern.includes(':') ? (key) => re.test(key) : (key) => re.test(key.slice(key.indexOf(':') + 1)) }

/** In words, what brought a part: "barrel" in main.ts:12, or what needs it. b: a build. */
export function reason(b, key) {
  const w = b.why.get(key); if (!w || typeof w === 'string') return w ?? ''
  if (w.for || w.of) { const by = root(b, key), more = by !== (w.for ?? w.of) || typeof b.why.get(by) !== 'string' ? reason(b, by) : ''; return `${w.move ? `the move ${w.move} of` : 'for'} ${w.for ?? w.of}${more ? `, ${more}` : ''}` }
  const at = (x) => /^[.:]/.test(x) ? b.words.calls?.at.get(x) : b.words.at.get(x), said = w.word.split(/[+|]/).map((x) => [x, at(x)]).filter(([x, p]) => p || w.word === x)
  return said.map(([x, p]) => `${x[0] === '.' ? `g${x}()` : x[0] === ':' ? `${x.slice(1)}: true` : `"${x}"`}${p ? ` in ${place(p)}` : ''}`).join(' and ')
}
/** The first in the line of those that brought a part along: the one a word of the code stands for. */
function root(b, key) { for (let k = key, n = 0; ; n++) { const w = b.why.get(k), up = w?.for ?? w?.of; if (!up || n > 9) return k; k = up } }

// ---- what is used ----
/** The command that runs: what it plays is written down under its name. */
export const playing = { command: '' }
const COUNTS = ['check', 'tour', 'test', 'play'], mine = new Map(), fileOf = (game) => path.join(ROOT, '.cache', 'used', `${game.name}-${createHash('sha1').update(game.dir).digest('hex').slice(0, 8)}.json`)
const kept = (game) => { try { return JSON.parse(fs.readFileSync(fileOf(game), 'utf8')) } catch { return {} } }
/** Writes down what a page of a game has used. used: keys such as 'model:barrel', as the page tells them. */
export function keepUsed(b, used) {
  if (!COUNTS.includes(playing.command) || !b.parts) return; const f = fileOf(b.game); let all = mine.get(f); if (!all) mine.set(f, all = new Set()); for (const k of used) all.add(k)
  fs.mkdirSync(path.dirname(f), { recursive: true }); const own = `${f}.${process.pid}`; fs.writeFileSync(own, JSON.stringify({ ...kept(b.game), [playing.command]: { packed: b.parts.map((p) => p.key), used: [...all] } })); fs.renameSync(own, f)
}
/** The parts that check and a tour or tests had at hand and never used, largest first; nothing if they have not run. Voices are left out: whatever a game says is meant to be heard. */
export function unused(b) {
  const runs = Object.entries(kept(b.game)); if (!runs.some(([k]) => k === 'check') || runs.length < 2) return []
  const had = runs.map(([, r]) => [new Set(r.packed), new Set(r.used)]), family = (k) => k.replace(/_\d+$/, ''), used = new Set(had.flatMap(([, u]) => [...u])), kin = new Set([...used].filter((k) => k.startsWith('sfx:')).map(family)), users = new Map()
  for (const [k, m] of [...b.chosen, ...b.own]) for (const n of m.needs ?? []) users.set(n, [...users.get(n) ?? [], k])
  const seen = (k, deep = 0) => used.has(k) || k.startsWith('sfx:') && kin.has(family(k)) || deep < 4 && (users.get(k) ?? []).some((u) => seen(u, deep + 1))
  return b.parts.filter((p) => !/^(voice|font|flipbook):|^data:(?!band_)/.test(p.key) && had.filter(([packed]) => packed.has(p.key)).length > 1 && !seen(p.key)).sort((x, y) => y.bytes - x.bytes)
}
const sum = (l) => l.reduce((n, p) => n + p.bytes, 0)
/** The note of a build whose file carries much that nobody has seen. */
export function idle(b) {
  const l = unused(b), n = sum(l); if (n < Math.min(2 ** 20, Math.max(4e5, sum(b.parts) / 10))) return // a megabyte, or a tenth of a small game
  return `${size(n)} of it were never used by check, tour, play or tests: ${l.slice(0, 5).map((p) => `${p.key} ${size(p.bytes)} (${reason(b, p.key)})`).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more, which --assets lists` : ''}.\n  Fix: if the game does not need them, take them out: game({ assets: [${l.slice(0, 3).map((p) => `'!${p.key}'`).join(', ')}${l.length > 3 ? ', …' : ''}] }). If it does, reach the place in a test.`
}
/** What is packed, for ./geco build --assets: how much of each kind, then what each word of the code brings along, then what nobody used. every: one line for each part. */
export function listing(b, every = false) {
  const lost = unused(b), dead = new Set(lost.map((p) => p.key)), by = (of) => { const m = new Map(); for (const p of b.parts) { const k = of(p); m.set(k, [...m.get(k) ?? [], p]) } return [...m].sort((x, y) => sum(y[1]) - sum(x[1])) }, down = (l) => [...l].sort((x, y) => y.bytes - x.bytes)
  if (every) return down(b.parts).map((p) => `${size(p.bytes).padStart(8)}  ${p.key}  ${reason(b, p.key)}${dead.has(p.key) ? '  NEVER USED' : ''}`)
  const few = (l, most) => `${down(l).slice(0, most).map((p) => `${p.key} ${size(p.bytes)}`).join(', ')}${l.length > most ? `, ${l.length - most} smaller` : ''}`
  return [`${b.parts.length} parts beside the program (${size(b.code)}): ${by((p) => p.key.slice(0, p.key.indexOf(':'))).map(([k, l]) => `${k} ${size(sum(l))}`).join(', ')}`,
    ...by((p) => reason(b, root(b, p.key)) || 'the engine').slice(0, 40).map(([w, l]) => `${size(sum(l)).padStart(8)}  ${w}: ${few(l, 4)}`),
    ...(lost.length ? [`Never used by check, tour, play or tests, ${size(sum(lost))}: ${few(lost, 30)}`] : [])]
}
