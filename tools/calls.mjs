// Library assets that a call asks for, not a name: g.city() needs houses though its code names none.
// Keys in engine/needs/*.json: '.level|.dungeon+crypt' means a call of either method and the word 'crypt'; '.city+' means a call with none of the words
// that other keys pair it with; ':enterable' means an option set to true. All parts must be there.
import fs from 'node:fs'

/** The methods a game calls, as '.name', and the options it sets to true, as ':name'. */
export function callsIn(files) {
  const calls = new Set()
  for (const f of files) { const code = fs.readFileSync(f, 'utf8'); for (const m of code.matchAll(/\.([a-z]\w*)\s*(?:\?\.\s*)?\(/g)) calls.add('.' + m[1]); for (const m of code.matchAll(/\b([a-z]\w*)\s*:\s*true\b/g)) calls.add(':' + m[1]); if (/\bskills\b/.test(code)) calls.add(':skills'); if (/\brhythm\s*:\s*\{/.test(code)) calls.add(':rhythm'); if (/\btown\s*:\s*(\{|true)/.test(code)) calls.add('.town') }
  return calls
}
/** Adds what the keys made of calls ask for. says(word) tells whether the game's code has a word. */
export function addByCalls(table, calls, says, add) {
  const said = (part) => part.split('|').filter((w) => /^[.:]/.test(w) ? calls.has(w) : says(w)), all = Object.entries(table).filter(([k]) => /^[.:]/.test(k)), served = new Set()
  for (const [key, list] of all) { const parts = key.split('+'); if (key.endsWith('+') || !parts.every((p) => said(p).length)) continue; for (const k of list) add(k, `"${key}"`); if (parts.length > 1) for (const w of said(parts[0])) served.add(w) }
  for (const [key, list] of all) if (key.endsWith('+') && said(key.slice(0, -1)).some((w) => !served.has(w))) for (const k of list) add(k, `"${key}"`)
}
