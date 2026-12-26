// Texts that players read, in their own language: t`Mushroom ${found} of ${all}`. The text itself is the key, so a game needs no table, and nothing breaks where nobody has translated it.
// The build finds every t in the code and lists it in the page (tools/lines.mjs); core/tongue.ts reads that list, and what somebody has made of it.
import { suggest, warn } from '../core/errors'
import { fill, formOf, idOf, joined, number, rightToLeft, shownFor, speak, texts, tongue, TRIALS, tried, type Blank, type Forms, type Line, type Shown } from '../core/tongue'
export type { Blank, Forms } from '../core/tongue'
export { texts } from '../core/tongue'

export interface LineOptions {
  /** The text, or its forms for a number: { one: '{count} life left', other: '{count} lives left' }. */
  text: string | Forms
  /** For whoever translates it: what it is, or who says it to whom. 'A button', 'The guard at the gate, gruff'. */
  note?: string
  /** Room for so many letters, where it is tight. */
  max?: number
}
export interface BriefOptions {
  /** What somebody has to know who translates the game without having seen it: the tone, who the player is (a man, a woman, chosen), how people talk to each other, what is a joke. */
  text?: string
  /** Names that stay as they are, beside those the build finds: ['Vex', 'Meridian']. */
  names?: string[]
  /** True for a game that is played with the words themselves: a quiz, a crossword. It stays in its language. */
  wordPlay?: boolean
}
declare module '../game' {
  interface GameConfig {
    /** Texts under ids of your own: { 'guard.greet': 'Nobody gets past me, {player}.' }, read with t('guard.greet', { player }). Others only need a t before the backtick (docs: words). */
    lines?: Record<string, string | Forms | LineOptions>
    /** What a translator has to know: the tone, who the player is, what is a joke. */
    brief?: string | BriefOptions
  }
}
export interface Translate {
  /** A text for players that can be translated: g.hud.toast(t`Mushroom ${found} of ${all}`). Write whole sentences, and only names and numbers into the blanks. A comment beside it is a note for whoever translates it; 'max 12' in it says that there is room for so many letters. */
  (text: TemplateStringsArray, ...blanks: Blank[]): string
  /** One of game({ lines }) by its id: t('guard.greet', { player: hero.name }). */
  (id: string, blanks?: Record<string, Blank>): string
  /** A text that counts something, in the forms the number asks for: t.n(coins, { zero: 'No coins', one: '{count} coin', other: '{count} coins' }). More blanks as a third argument. */
  n(count: number, forms: Forms, blanks?: Record<string, Blank>): string
  /** A number as it is written in the player's language, with so many digits behind the point if you say so. In a blank it happens by itself. */
  num(n: number, digits?: number): string
  /** Several things in a row: t.list(['Ada', 'Bo', 'Cy']) is 'Ada, Bo, and Cy', with 'or' as the second argument 'Ada, Bo, or Cy'. */
  list(things: string[], how?: 'and' | 'or'): string
  /** The code of the player's language: 'en', 'pt-BR'. */ readonly lang: string
  /** The list of languages one can choose from, each by its own name: [{ id: 'de', label: 'Deutsch' }]. Empty where there is only one. For a menu of your own: { label: 'Language', pick: t.langs, get: () => t.lang, set: (id) => g.ui.language(id) }. */ readonly langs: { id: string; label: string }[]
  /** It runs from right to left. */ readonly rtl: boolean
}

// ---- where a text comes from ----
/** How a text came about: what it is in the source, and how to make it again when the language has changed. */
interface Made { id: string; v: unknown[]; source: () => string; again: () => string }
/** Of texts without blanks there are as many as the code has; of those with blanks the last ones are remembered. */
const plain = new Map<string, Made>(), filled = new Map<string, Made>(), MOST = 3000
/** Is there any other language than that of the source? If not, a text is what it is, and nothing has to be remembered. */ let roams = false
/** The language has been changed since the page was opened. */ let turned = false
type Found = Shown & { id: string }
let templates = new WeakMap<TemplateStringsArray, Found>(), counted = new Map<string, Found>(), words = new Map<string, string>()
/**
 * Remembers a text. Two that come to the same words in a translation stay apart by a mark that nobody sees: a choice in a list is known by what it was in the source, and whoever
 * gives two of them one name must not stop the game.
 */
function keep(out: string, id: string, v: unknown[], source: () => string, again: () => string): string {
  if (!roams) return out; const home = tongue().code === tongue().own, had = () => { const m = plain.get(out) ?? filled.get(out); return !!m && !home && !(m.id === id && m.v.length === v.length && m.v.every((x, i) => x === v[i])) }; while (had()) out += '\u2060'
  if (!v.length) plain.set(out, { id, v, source, again }); else { filled.delete(out); filled.set(out, { id, v, source, again }); if (filled.size > MOST) for (const k of filled.keys()) { filled.delete(k); if (filled.size < MOST * 0.8) break } } return out
}
/** What a text is in the language of the source, for whatever has to be the same for everybody: ids, records, recordings, how long it stands there. Any other text is what it is. */
export function sourceOf(text: string): string { const m = roams ? plain.get(text) ?? filled.get(text) : undefined; return m ? m.source() : text }
/** A text as it has to be shown now: made again if the language was changed since, a name in the letters of this language, a word that is in the list although no t stood before it. The interface sends every text through here. */
export function shown(text: string): string {
  if (!roams) return text; const m = plain.get(text) ?? filled.get(text); if (m) return turned ? m.again() : text
  const { names, lines } = tongue(); if (Object.hasOwn(names, text)) return String(names[text]); return !lines || text.length > 400 ? text : plainly(text)
}
/** A text in quotes, as it is said now. */
function plainly(text: string): string { let to = words.get(text); if (to === undefined) { if (words.size > MOST) words.clear(); words.set(text, to = asLine(text)) } return to }
/** @internal For ./geco check --lang: what has been shown so far, each text with what it is in the source, and the words that were filled into blanks without being texts themselves. as: how anything else would look in a test language. */
export function told(): { texts: [string, string][]; words: string[]; as: (text: string) => string } {
  const all = [...plain, ...filled], known = new Set(all.map(([x]) => x)), loose = all.flatMap(([, m]) => m.v).filter((v): v is string => typeof v === 'string' && !known.has(v))
  return { texts: all.map(([x, m]) => [x, m.source()]), words: [...new Set(loose)].filter((v) => !Object.hasOwn(tongue().names, v)), as: (s) => TRIALS.includes(tongue().code) ? tried(s, tongue().code) : s }
}
/** What the engine calls people. */ const CALLED: Record<string, string> = texts({ Player: 'Player {n}' /* what somebody is called who has given no name */, CPU: 'CPU {n}' /* what a player is called who is played by the computer */ })
/** A line of the list, or what the engine calls somebody: Player 2, CPU 1, Goblin 3. Such names are the same on all machines of a round, and are written in the language of each only when they are shown. */
function asLine(text: string): string {
  const id = idOf(text), s = shownFor(id); if (s) return typeof s.line === 'string' ? keep(fill(s, s.line, () => undefined), id, [], () => text, () => plainly(text)) : text
  const m = /^(\S.*) (\d{1,3})$/.exec(text); if (!m) return text; if (Object.hasOwn(CALLED, m[1])) return say(CALLED[m[1]], { n: +m[2] })
  const one = shown(m[1]); return one === m[1] ? text : `${one} ${inDigits(m[2])}`
}

// ---- texts ----
const empty = (v: unknown) => v === undefined || v === null || v !== v, short = (s: string) => s.length > 60 ? s.slice(0, 58) + ' …' : s
const atHome = (v: unknown) => typeof v === 'string' ? sourceOf(v) : typeof v === 'number' || typeof v === 'bigint' ? number(v, tongue().own) : String(v)
/** A value for a blank: a name is spelled as the language spells it, and a word that is a line of its own is said in it. */ const inWords = <T>(v: T) => typeof v === 'string' ? shown(v) as T : v
/** The table of game({ lines }), for a page that does not list it. */ let table: Record<string, Line> = {}
/** @internal */ export function givenLines(all: Record<string, string | Forms | LineOptions> = {}) { table = Object.fromEntries(Object.entries(all).map(([k, l]) => [k, typeof l === 'object' && 'text' in l ? l.text : l as Line])) }
/** Fills a line whose blanks have names. */
function byName(id: string, s: Shown, o: Record<string, Blank>, again: () => string): string {
  const n = Number(o.count ?? 0), at = (k: string) => Object.hasOwn(o, k) ? empty(o[k]) ? '' : inWords(o[k]) : undefined
  return keep(fill(s, formOf(s.line, n, s.code), at), id, Object.values(o), () => formOf(s.source, n, tongue().own).replace(/\{(\w+)\}/g, (tag, k) => Object.hasOwn(o, k) ? atHome(o[k]) : tag), again)
}
function lineOf(id: string, o: Record<string, Blank> = {}): string {
  const s = shownFor(id, table[id]); if (!s) { warn(`t('${id}'): there is no line with this id.`, `${suggest(id, Object.keys(table).length ? Object.keys(table) : Object.keys(tongue().lines ?? {}))} Add it: game({ lines: { '${id}': '…' } }), or put the text itself behind the t: t\`…\`.`.trim()); return id }
  const gap = s.blanks.find((b) => empty(o[b])) ?? (typeof s.source !== 'string' && empty(o.count) ? 'count' : undefined); if (gap) warn(`t('${id}'): its blank {${gap}} has no value.`, `Give all of them: t('${id}', { ${[...new Set([...s.blanks, gap])].join(', ')} }).`)
  return byName(id, s, o, () => lineOf(id, o))
}
function template(text: TemplateStringsArray, v: any[]): string {
  let s = templates.get(text); if (!s) { const source = text.reduce((a, x, i) => `${a}{${i - 1}}${x}`), id = idOf(source); templates.set(text, s = { ...shownFor(id, source)!, id }) }
  const gap = v.findIndex(empty); if (gap >= 0) { warn(`t\`${short(text.join('${…}'))}\`: ${v.length > 1 ? `blank number ${gap + 1}` : 'its blank'} is ${v[gap]}.`, 'Make the text when the value is there, or write another one for when it is not.'); v = v.map((x) => empty(x) ? '' : x) } if (roams) v = v.map(inWords)
  const { line, blanks, id, code } = s, own = line === s.source // then the text is put together as any other
  const out = own && !s.turned && !rightToLeft(code) ? text.reduce((a, x, i) => a + (typeof v[i - 1] === 'string' ? v[i - 1] : number(v[i - 1], code)) + x) : fill(s, line as string, (k) => v[own ? +k : blanks.indexOf(k)])
  return keep(out, id, v, () => text.reduce((a, x, i) => a + atHome(v[i - 1]) + x), () => template(text, v))
}
/** The language that numbers are written in: a test language writes them as the source does. */
const written = () => TRIALS.includes(tongue().code) ? tongue().own : tongue().code
/** A text for players, so that it can be translated. */
export const t: Translate = Object.defineProperties(Object.assign((text: TemplateStringsArray | string, ...v: any[]) => typeof text === 'string' ? lineOf(text, v[0]) : template(text, v), {
  n(count: number, forms: Forms, o: Record<string, Blank> = {}): string {
    if (empty(count)) warn(`t.n(${count}, { other: '${short(String(forms?.other))}' }) has nothing to count.`, 'The first argument is a number: t.n(coins, { one: \'{count} coin\', other: \'{count} coins\' }).')
    return say(forms, { ...o, count })
  },
  num: (n: number, digits?: number) => number(n, written(), digits),
  list: (things: string[], how: 'and' | 'or' = 'and') => { try { return new Intl.ListFormat(written(), { type: how === 'or' ? 'disjunction' : 'conjunction' }).format(things) } catch { return things.join(', ') } },
}), { lang: { get: () => tongue().code }, langs: { get: () => languages().map((id) => ({ id, label: languageName(id) })) }, rtl: { get: () => rightToLeft(tongue().code) } }) as unknown as Translate

// ---- for the engine ----
export const { num } = t
/** One of such a table in the language of now, with its blanks filled: say(WORDS.sure, { count: 3 }). */
export function say(line: Line, o: Record<string, Blank> = {}): string {
  const k = typeof line === 'string' ? line : Object.values(line).join('|'); let s = counted.get(k); if (!s) { const id = idOf(line); counted.set(k, s = { ...shownFor(id, line)!, id }) } return byName(s.id, s, o, () => say(line, o))
}
/** Puts values into the blanks of a text that is nobody's line, such as a game's own word for one of ours. */
export const blanks = (text: string, values: Record<string, Blank> = {}) => text.replace(/\{(\w+)\}/g, (tag, k) => !Object.hasOwn(values, k) ? tag : typeof values[k] === 'string' ? shown(values[k]) : number(values[k], written()))
/** +200 or −50, with the sign where the language has it. */
export const signed = (n: number) => new Intl.NumberFormat(written(), { signDisplay: 'exceptZero' }).format(n).replace('-', '−')
/** 0.5 is 50%. */
export const percent = (k: number) => new Intl.NumberFormat(written(), { style: 'percent' }).format(k)
let digits: { code: string; of?: string[] } = { code: '' }
/** The digits of a clock or a score that is put together already, as the language writes them: ۱:۲۳. */
export function inDigits(text: string): string {
  const code = written(); if (digits.code !== code) { const of = Array.from({ length: 10 }, (_, i) => number(i, code)); digits = { code, of: of[1] === '1' ? undefined : of } } const { of } = digits; return of ? text.replace(/\d/g, (d) => of[+d]) : text
}
/** 83 seconds are 1:23; with tenths 1:23.0. */
export function clock(seconds: number, tenths = false): string { const s = Math.max(0, tenths ? Math.floor(seconds * 10) / 10 : Math.floor(seconds)); return inDigits(`${Math.floor(s / 60)}:${tenths ? (s % 60).toFixed(1).padStart(4, '0') : String(s % 60).padStart(2, '0')}`) }
/** Capitals as the language has them: in Turkish i becomes İ. */
export const capitals = (s: string) => s.toLocaleUpperCase(written())
/** May its letters stand apart? Those of Latin, Greek and Cyrillic do; those of others are built of parts, or join. */
export const apart = () => { try { return ['Latn', 'Grek', 'Cyrl'].includes(new Intl.Locale(tongue().code).maximize().script!) } catch { return true } }
/** Is it written without spaces between words, so that a line may break anywhere? */
export const dense = () => { try { return ['Hans', 'Hant', 'Jpan', 'Thai', 'Laoo', 'Khmr', 'Mymr'].includes(new Intl.Locale(tongue().code).maximize().script!) } catch { return false } }
/** What of a text appears one after the other: whole letters, or whole words where letters join. */
export function pieces(text: string): string[] { const { code } = tongue(); return Intl.Segmenter ? [...new Intl.Segmenter(code, { granularity: joined(code) ? 'word' : 'grapheme' }).segment(text)].map((s) => s.segment) : Array.from(text) }
/** What a language calls itself: Deutsch, Español latinoamericano. */
export function languageName(code: string): string { try { const n = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code; return n.charAt(0).toLocaleUpperCase(code) + n.slice(1) } catch { return code } }
/** The languages a player can choose from: none where there is only one, or where the address of the page says which. */
export const languages = () => { const { all, asked } = tongue(); return all.length > 1 && !asked ? all : [] }
const settle = () => { const { all, code, own, names } = tongue(); roams = all.length > 1 || code !== own || Object.keys(names).length > 0 }
/** @internal Another language from now on. What stands on the screen has to be written anew: g.ui.language(code) does both. */
export function change(code: string) { speak(code); templates = new WeakMap(); counted = new Map(); words = new Map(); turned = true; settle() }
settle()
