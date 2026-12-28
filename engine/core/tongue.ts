// In which language the game speaks, and its lines: the two blocks in the head of the page that https://52in1.com/lib/hub/languages.md describes, "game-lines" (written by the build) and "game-translations"
// (by whoever translates). The loading screen is a program of its own that runs before the engine, and where the engine does not run (first.ts). It reads its words here too: so this file imports nothing.

/** A text in the forms that a number asks for, named as Intl.PluralRules names them. zero is for exactly none, in any language. */
export interface Forms { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string }
export type Line = string | Forms
/** What can stand in a blank. */
export type Blank = string | number | bigint
export interface Tongue {
  /** The language that is shown, or one of the three for trying. */ code: string
  /** The language the game is written in. */ own: string
  /** All that the game speaks, its own first. */ all: string[]
  /** The address of the page says which: then there is nothing to choose. */ asked: boolean
  /** The game's lines by id, and how wide some of them may be. Without the block every text stands for itself. */ lines?: Record<string, Line>; max: Record<string, number>
  /** The same in the language that is shown, as far as somebody has translated them. */ told: Record<string, Line>
  /** How names are spelled in it. */ names: Record<string, string>
}

/** Made of the game's own lines, to try them: accents and a third longer, Chinese characters, right to left. */
export const TRIALS = ['en-XA', 'zh-XC', 'ar-XB']
export const rightToLeft = (code: string) => /^(ar|fa|ur|he|ps|sd|ug|yi|ckb|dv)\b/i.test(code)
/** The letters of a word join: one by one, or apart, they are something else. */ export const joined = (code: string) => /^(ar|fa|ur|ps|sd|ug|ckb)\b/i.test(code)
const has = (o: unknown, k: string) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k)
const table = (o: unknown): Record<string, any> => o && typeof o === 'object' ? o as Record<string, any> : {}
/** A line that cannot be used counts as none: the original is shown. */
const usable = (v: unknown): v is Line => typeof v === 'string' ? v !== '' : !!v && typeof v === 'object' && Object.values(v).length > 0 && Object.values(v).every((s) => typeof s === 'string' && s !== '')
// Most games have none. Nothing is thrown then, not even to be caught: this runs while the program is still being started, and to say where an error came from the browser would read all of it once more, for a quarter of a second.
const block = (id: string): any => { const text = document.getElementById?.(id)?.textContent; if (text) try { return JSON.parse(text) } catch { /* it is broken: the game goes on in its own language */ } }
const KEPT = () => 'lang:' + location.pathname, chosen = () => { try { return localStorage.getItem(KEPT()) } catch { return null /* storage is blocked */ } }

/** The first of what somebody wants that is there: in full, else the same language in the same writing, else the same language. */
export function pick(all: string[], wanted: string[]): string | undefined {
  const parts = (code: string) => { try { const l = new Intl.Locale(code).maximize(); return [l.language, l.script] } catch { return [code.toLowerCase().split('-')[0]] } }
  for (const want of wanted) {
    const [language, script] = parts(want), hit = all.find((a) => a.toLowerCase() === want.toLowerCase()) ?? all.find((a) => parts(a)[0] === language && parts(a)[1] === script) ?? all.find((a) => parts(a)[0] === language)
    if (hit) return hit
  }
}
/** Reads the blocks. The language is the one that is asked for, or that of the address, else what the player chose, else what the browser prefers, else the game's own. */
function open(now?: string): Tongue {
  if (typeof document === 'undefined') return { code: 'en', own: 'en', all: ['en'], asked: false, max: {}, told: {}, names: {} }
  const list = block('game-lines'), more = table(block('game-translations')), home = typeof list?.language === 'string' ? list.language : page.__gecoTongue?.own ?? (document.documentElement.lang || 'en'), all = [home, ...Object.keys(more).filter((k) => k !== home && has(more[k], 'lines'))]
  const asked = new URLSearchParams(location.search).get('lang'), wants = [asked, chosen(), ...navigator.languages ?? []].filter((x): x is string => !!x), code = now ?? (asked && TRIALS.includes(asked) ? asked : pick(all, wants) ?? home), its = has(more, code) ? table(more[code]) : {}
  document.documentElement.lang = code; return { code, own: home, all, asked: !!asked, lines: list && table(list.lines), max: table(list?.max), told: table(its.lines), names: table(its.names) }
}
const page = globalThis as { __gecoTongue?: Tongue }
/** What is spoken now. The loading screen opens it, and the engine goes on with the same. */
export const tongue = (): Tongue => page.__gecoTongue ??= open()
/** Another language from now on, and at the next visit. */
export function speak(code: string) { try { localStorage.setItem(KEPT(), code) } catch { /* for this visit only */ } page.__gecoTongue = open(code) }

// ---- lines ----
/** Marks a table of words as texts for players, with their blanks by name. The build lists them; a comment beside a word is its note. Of a row the first entry is the text. */
export const texts = <T extends Record<string, Line> | readonly (Line | readonly [string, ...unknown[]])[]>(all: T): T => all
/** The id of a text: its first words, and a short mark of all of it. What its blanks are called does not count: the build knows that, the running game does not, and both have to come to the same. */
export function idOf(line: Line): string {
  const text = (typeof line === 'string' ? line : Object.values(line).join('|')).replace(/\{\w+\}/g, '{}'), words = text.replace(/\{\}/g, ' ').normalize('NFD').toLowerCase().replace(/[^\x00-\x7f]/g, '').match(/[a-z0-9]+/g) ?? []
  let h = 0x811c9dc5, slug = ''; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 13
  for (const w of words.slice(0, 4)) if ((slug + w).length < 28) slug += (slug && '_') + w; return `${slug || 'line'}.${(h >>> 0).toString(36).padStart(4, '0').slice(-4)}`
}
/** A text as the page lists it: there a button is written {key:jump} and an icon {icon:coin}, so that translators leave them alone. */
export const listed = (s: string, icon: (name: string) => boolean = () => true) => s.replace(/\[(\w+)\]/g, '{key:$1}').replace(/:([a-z]\w*):/gi, (all, n) => icon(n) ? `{icon:${n}}` : all)
const unlisted = (s: string) => s.replace(/\{key:(\w+)\}/g, '[$1]').replace(/\{icon:(\w+)\}/g, ':$1:')
/** A text as it stands on the screen, in a test language: its buttons and icons stay what they are. */
export const tried = (s: string, code: string, max?: number) => unlisted(trial(listed(s), code, max))
const each = (line: Line, f: (s: string) => string): Line => typeof line === 'string' ? f(line) : Object.fromEntries(Object.entries(line).map(([k, s]) => [k, f(s)])) as unknown as Forms

/** A line as it is shown, before its blanks are filled: in which language it is, and whether it stands in a page of the other direction. source: the same in the game's own; blanks: their names, in the order in which they stand there. */
export interface Shown { line: Line; code: string; source: Line; blanks: string[]; turned: boolean }
/** What is shown for the line with this id. source: its text, where the game has it at hand. In the list the engine's own lines begin with geco, and those for developers with dev. */
export function shownFor(id: string, source?: Line): Shown | undefined {
  const { code, own, lines, told, max } = tongue(), key = !lines ? id : ['', 'geco.', 'dev.'].map((p) => p + id).find((k) => has(lines, k)), listing = key !== undefined && has(lines, key) ? lines![key] : undefined, first = usable(listing) ? listing : source; if (first === undefined) return
  const blanks = (typeof first === 'string' ? first : Object.values(first).join()).match(/\{\w+\}/g)?.map((b) => b.slice(1, -1)) ?? [], s = { code: own, source: source ?? each(first, unlisted), blanks, turned: false }
  if (key !== undefined && TRIALS.includes(code)) return { ...s, line: each(first, (x) => tried(x, code, has(max, key) ? max[key] : undefined)) }
  const hit = key !== undefined && has(told, key) ? told[key] : undefined; if (usable(hit)) return { ...s, line: each(hit, unlisted), code }
  // A game in another language than ours may bring our words in its own: then the list has them, under the ids of the English ones.
  const given = listing !== undefined && usable(listing) && source !== undefined && each(listing, unlisted); return { ...s, line: given && idOf(given) !== id ? given : s.source, turned: rightToLeft(own) !== rightToLeft(code) }
}
const rules: Record<string, Intl.PluralRules> = {}, formats: Record<string, Intl.NumberFormat> = {}
/** The form that a number asks for. */
export const formOf = (line: Line, n: number, code: string): string => typeof line === 'string' ? line : (n === 0 ? line.zero : undefined) ?? line[(rules[code] ??= new Intl.PluralRules(code)).select(n)] ?? line.other ?? Object.values(line)[0]
/** 12500 as it is written in a language: 12,500 or 12.500. digits: always so many behind the point. */
export function number(n: number | bigint, code: string, digits?: number): string { const k = `${code} ${digits ?? ''}`; return (formats[k] ??= new Intl.NumberFormat(code, digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits })).format(n) }
/** Fills the blanks. In a language that runs right to left each value stands apart, so that a Latin name or a number cannot turn the words around it; so does a whole line that runs the other way. */
export function fill(s: Pick<Shown, 'code' | 'turned'>, text: string, value: (name: string) => Blank | undefined): string {
  const iso = rightToLeft(tongue().code), out = text.replace(/\{(\w+)\}/g, (tag, name) => { const v = value(name); if (v === undefined) return tag; const t = typeof v === 'string' ? v : number(v, s.code); return iso ? `\u2068${t}\u2069` : t }); return s.turned ? `\u2068${out}\u2069` : out
}
/** One of a table of words, with its blanks filled: say('About {seconds} seconds to go.', { seconds: 5 }). A text in several forms takes the one for `count`. */
export function say(source: Line, values: Record<string, Blank> = {}): string {
  const s = shownFor(idOf(source), source)!; return fill(s, formOf(s.line, Number(values.count ?? 0), s.code), (k) => has(values, k) ? values[k] : undefined)
}

/** How wide a line is, for its limit: whole letters, those of China, Japan and Korea twice; tags count nothing. */
export function width(line: string): number {
  const text = line.replace(/\{[^{}]*\}/g, ''), wide = new RegExp('[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\u3000-\\u303f\\uff00-\\uffef]', 'u'), cut = (Intl as any).Segmenter ? [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment) : Array.from(text)
  return cut.reduce((n, g) => n + (wide.test(g) ? 2 : 1), 0)
}
const HAN = '的一是不了人我在有他这中大来上国个到说们为子和你地出道也时年得就那要下以生会自着去之过家学对', ARABIC = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', ACCENTS = 'aáeéiíoóuúnñcçAÁEÉIÍOÓUÚNÑ'
/** A line in one of the languages for trying, made before its blanks are filled. (The patterns are made here, because the oldest browsers that see the loading screen would stumble over them.) */
export function trial(line: string, code: string, max?: number): string {
  const part = (s: string) => code === 'zh-XC' ? s.replace(new RegExp('[\\p{L}\\p{M}]+', 'gu'), (w) => Array.from({ length: Math.ceil([...w].length / 2) }, (_, k) => HAN[(w.codePointAt(k)! * 7 + k) % HAN.length]).join('')).replace(/[,.!?:;]/g, (p) => '，。！？：；'[',.!?:;'.indexOf(p)]).replace(/[ \t]+/g, '')
    : code === 'ar-XB' ? s.replace(new RegExp('\\p{L}\\p{M}*', 'gu'), (c) => ARABIC[c.codePointAt(0)! % ARABIC.length]) : s.replace(/[aeiouncAEIOUN]/g, (c) => ACCENTS[ACCENTS.indexOf(c) + 1])
  const out = line.split(/(\{[^{}]*\})/).map((s, i) => i % 2 ? s : part(s)).join(''); if (code !== 'en-XA') return out
  if (max) return `[${out}${'·'.repeat(Math.max(0, max - width(out) - 2))}]`; return out.split('\n').map((p) => `[${p} ${'·'.repeat(Math.ceil(width(p) * 0.4))}]`).join('\n')
}
