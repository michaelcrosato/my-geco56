// Library assets that a call asks for, not a name: g.city() needs houses though its code names none.
// Keys in engine/needs/*.json: '.level|.dungeon+crypt' means a call of either method and the word 'crypt'; '.city+' means a call with none of the words
// that other keys pair it with; ':enterable' means an option set to true. All parts must be there.
import fs from 'node:fs'

/** The methods a game calls, as '.name', and the options it sets to true, as ':name'. Where each stands first is in .at. Those of its own classes, this.ask(…), are not ours. */
export function callsIn(files) {
  const calls = new Set(); calls.at = new Map()
  for (const f of files) { const code = fs.readFileSync(f, 'utf8'); for (const m of code.matchAll(/(?<!\bthis)\.([a-z]\w*)\s*(?:\?\.\s*)?\(/g)) { if (!calls.has('.' + m[1])) calls.at.set('.' + m[1], [f, m.index]); calls.add('.' + m[1]) } for (const m of code.matchAll(/\b([a-z]\w*)\s*:\s*true\b/g)) calls.add(':' + m[1]); if (/\bskills\b/.test(code)) calls.add(':skills'); if (/\bletters\s*:/.test(code)) calls.add(':letters'); if (/\bcontrol\s*:(?!\s*false\b)/.test(code)) calls.add(':control') /* also control: player */; if (/\brhythm\s*:\s*\{/.test(code)) calls.add(':rhythm'); if (/\btown\s*:\s*(\{|true)/.test(code)) calls.add('.town'); if (/\bchallenges\s*:\s*\[/.test(code)) calls.add(':challenges'); if (/\boutside\s*:\s*\{/.test(code)) calls.add(':outside'); if (/\bbodies\s*:\s*\{/.test(code)) calls.add('.body'); if (/\bstyles\s*:\s*\{/.test(code) || /\bMusicStyleOptions\b/.test(code)) calls.add(':styles') }
  return calls
}
/** Options of game() that hold tables, and the call each stands for. */
const TABLES = { bodies: '.body', town: '.town', rhythm: ':rhythm', challenges: ':challenges', styles: ':styles' }
/** What game({ … }) is given counts however it got there: a cast in a file of its own is a cast. config: what a game says of itself, where that can be known; else its main file is asked. */
export function addByOptions(calls, config, main) {
  for (const [k, call] of Object.entries(TABLES)) if (config ? config[k] : new RegExp(`\\bgame\\s*\\(\\s*\\{[^]*?\\b${k}\\s*[,:}]`).test(fs.readFileSync(main, 'utf8'))) calls.add(call); return calls
}
/** Adds what the keys made of calls ask for. says(word) tells whether the game's code has a word. */
export function addByCalls(table, calls, says, add) {
  const said = (part) => part.split('|').filter((w) => /^[.:]/.test(w) ? calls.has(w) : says(w)), all = Object.entries(table).filter(([k]) => /^[.:]/.test(k)), served = new Set()
  for (const [key, list] of all) { const parts = key.split('+'); if (key.endsWith('+') || !parts.every((p) => said(p).length)) continue; for (const k of list) add(k, `"${key}"`); if (parts.length > 1) for (const w of said(parts[0])) served.add(w) }
  for (const [key, list] of all) if (key.endsWith('+') && said(key.slice(0, -1)).some((w) => !served.has(w))) for (const k of list) add(k, `"${key}"`)
}

/** What a game asks of g itself, by name, with the place: g.box(…), this.g.box, (g as any).box(…), const { box } = g. */
export function askedOf(files) {
  const out = new Map()
  for (const f of files) {
    const code = fs.readFileSync(f, 'utf8'), names = ['g', 'G', 'game', ...[...code.matchAll(/([\w$]+)\??\s*:\s*Game\b/g)].map((m) => m[1].replace(/\$/g, '\\$'))].join('|'), note = (k, at) => { if (!out.has(k)) out.set(k, [f, at]) }
    for (const m of code.matchAll(new RegExp(`(?<![\\w$])(?:${names})!?(?:\\s+as\\s+[^()]+\\))?\\s*\\??\\.\\s*([a-z]\\w*)`, 'g'))) note(m[1], m.index)
    for (const m of [...code.matchAll(new RegExp(`\\{([^{}=;]*)\\}\\s*(?::\\s*Game\\b|=\\s*(?:\\w+\\.)*(?:${names})\\b)`, 'g')), ...code.matchAll(/\bplay\s*\(\s*\{([^{}]*)\}/g)]) for (const k of m[1].match(/[a-z]\w*/g) ?? []) note(k, m.index)
  }
  return out
}
/** What in a game's code wants something solid, as [what, place], or nothing where the physics library can stay out: engine/needs/physics.json names what of g never makes a body. */
export function solidIn(files, calls, { air }) {
  for (const [k, at] of askedOf(files)) if (!air.has(k)) return [`g.${k}`, at]
  if (calls.has('.put')) return ['.put()', calls.at.get('.put')]; if (calls.has('.town')) return ['town']
  for (const f of files) { const m = /\b(?:body|control)\s*:\s*(?!\s*(['"`])none\1)|\bnew\s+(?:Prop|Body|Character|Creature|Vehicle)\b|\bcollider\b|\brapier/i.exec(fs.readFileSync(f, 'utf8')); if (m) return [m[0].trim(), [f, m.index]] }
}
