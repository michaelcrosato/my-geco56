// Numbers that somebody can turn while the game runs. A game writes its tables with tune() in any of its files and reads them where it needs them:
// T.run is the number as it stands in the source, or as it was set since: on the developer's page (ui/dev.ts), by a tool (--tune run=7), by the host of an online game.
import { fail, suggest } from './errors'

/** What a number, a switch or a choice may be. */
export type TuneValue = number | boolean | string
/** What tune() gives: the same names, each read as it is now. */
export type Tuned<T> = {
  readonly [K in keyof T]: T[K] extends number | readonly [number, ...unknown[]] ? number : T[K] extends boolean ? boolean
    : T[K] extends readonly string[] ? T[K][number] : T[K] extends readonly (number | string)[] ? number : T[K] extends string | ((...a: any[]) => any) ? T[K] : T[K] extends object ? Tuned<T[K]> : T[K]
}
/** One number of a game. */
export interface Dial {
  /** What everybody calls it: 'run', or 'guard.sight' for a table in the table. */ path: string
  name: string; /** The heading it stands under. */ group: string
  kind: 'slide' | 'toggle' | 'pick'; /** As the source has it. */ first: TuneValue; /** As it is on this machine. */ now: TuneValue
  least: number; most: number; /** Left out: whatever suits the range. */ step?: number; /** What there is to choose from. */ all?: string[]
  /** The words of the source, to write them again. */ as: unknown; /** In which scene it was made; 0 while the files load. */ born: number; /** When somebody read it: see WHEN. */ read: number
}
/** Moments in which a number may be read: while the files load, while a scene is built, while it is played. */
export const WHEN = { load: 1, build: 2, play: 4 }

/** Round numbers, to end a slider with. */
const ROUND = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
const round = (v: number) => { if (!(v > 0)) return 0; const e = 10 ** Math.floor(Math.log10(v)), near = (r: number) => Math.abs(Math.log(v / e / r)); return +(ROUND.reduce((a, r) => near(r) < near(a) ? r : a) * e).toPrecision(3) }
/** How far a slider goes when the source gives only the number: from a quarter of it to three times as much. Whole numbers stay whole, shares stay below 1. */
export function reach(v: number): [least: number, most: number] {
  if (v < 0) { const [a, b] = reach(-v); return [-b, -a] } if (v === 0 || v === 1) return [0, v ? 3 : 1]
  if (v < 1) return [v < 0.3 ? round(v / 4) : 0, Math.min(1, round(v * 3))]
  return Number.isInteger(v) ? [Math.max(1, Math.round(round(v / 4))), Math.round(round(v * 3))] : [round(v / 4), round(v * 3)]
}
/** Names of things that are counted: there is no half of a life. */ const COUNTED = /(lives|life|count|number|waves|jumps|levels?|players|ammo|slots|stars|laps|tries|rounds|shots|hits|max)$/i
const say = (v: unknown) => typeof v === 'string' ? `'${v}'` : Array.isArray(v) ? `[${v.map(say).join(', ')}]` : String(typeof v === 'number' ? +v.toFixed(6) : v)

class Tuning {
  readonly dials = new Map<string, Dial>()
  /** Whom to tell of a change. */ heard?: (d: Dial) => void
  /** The moment it is: see WHEN. */ when = WHEN.load; /** Counts the scenes. */ scene = 0
  /** The numbers of somebody else, by name: of the host online, or none, which means as the source has them. */ private lent?: Record<string, TuneValue>
  /** What was set before the file with the number had been read. */ private due = new Map<string, TuneValue>()
  /** What this machine has kept from the last visit: [now, as the source had it then]. */ private saved: Record<string, [TuneValue, TuneValue]> = {}

  /** Do the numbers of this machine count just now? */ get own() { return !this.lent }
  value(d: Dial): TuneValue { return this.lent ? this.lent[d.path] ?? d.first : d.now }
  /** Uses the numbers of somebody else until it is called with nothing. {}: all as the source has them, which is fair for everybody. */
  lend(all?: Record<string, TuneValue>) { this.lent = all }
  /** Every number that is not as the source has it. */
  get changed() { return [...this.dials.values()].filter((d) => d.now !== d.first) }
  /** The same, as the online module and the tools send it: { run: 7 }. */
  get differs(): Record<string, TuneValue> { return Object.fromEntries([...this.dials.values()].flatMap((d) => this.value(d) === d.first ? [] : [[d.path, this.value(d)]])) }
  /** Those that somebody set and no file has. */ get unknown() { return [...this.due.keys()] }

  /** Takes up what was turned on an earlier visit. Where the source has another number since, that one counts. */
  keep(saved?: Record<string, [TuneValue, TuneValue]>) { this.saved = { ...saved }; for (const d of this.dials.values()) this.recall(d) }
  private recall(d: Dial) { const s = this.saved[d.path]; if (Array.isArray(s) && s[1] === d.first && typeof s[0] === typeof d.first && (d.kind !== 'pick' || d.all!.includes(s[0] as string))) d.now = s[0] }
  /** Sets one by name. early: its file may still come. */
  set(path: string, v: TuneValue, where = `g.dev.set('${path}')`, early = false) {
    const d = this.dials.get(path); if (!d) { if (early) { this.due.set(path, v); return } fail(`${where}: there is no number called "${path}".`, this.dials.size ? suggest(path, this.dials.keys()) || `There are: ${[...this.dials.keys()].join(', ')}.` : 'Write one: const T = tune({ run: 5.2 }), and read T.run where it is needed.') }
    d.now = this.fit(d, v, where); this.heard?.(d)
  }
  /** What comes from a command line is text. */
  private fit(d: Dial, v: TuneValue, where: string): TuneValue {
    const bad = (fix: string) => fail(`${where}: "${d.path}" cannot be ${say(v)}.`, fix)
    if (d.kind === 'toggle') return typeof v === 'boolean' ? v : /^(true|on|1)$/.test(String(v)) ? true : /^(false|off|0)$/.test(String(v)) ? false : bad('It is true or false.')
    if (d.kind === 'pick') return d.all!.includes(String(v)) ? String(v) : bad(suggest(String(v), d.all!) || `It is one of: ${d.all!.join(', ')}.`)
    const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : bad('It is a number.')
  }

  /** Takes in a table of a game. */
  take(table: object, base = '', group = ''): any {
    if (!table || typeof table !== 'object' || Array.isArray(table)) fail(`tune() needs a table, but got ${say(table)}.`, "Example: const T = tune({ run: 5.2, gravity: [27, 10, 50, 1, 'Feel'] }), and T.run where the number is needed.")
    const out = {}
    for (const [name, as] of Object.entries(table)) {
      const path = base + name, at = `tune(): ${path}`; if (/[.,=]/.test(name)) fail(`${at} has a dot, a comma or = in its name.`, 'Use letters and digits. A table in the table gives a group: { guard: { sight: 11 } }, read as T.guard.sight.')
      const plain = !!as && typeof as === 'object' && !Array.isArray(as) && [Object.prototype, null].includes(Object.getPrototypeOf(as)); if (plain) { Object.defineProperty(out, name, { enumerable: true, value: this.take(as as object, `${path}.`, base ? `${group} · ${name}` : name) }); continue }
      const d = this.dial(path, name, group, as, at); if (!d) { Object.defineProperty(out, name, { enumerable: true, value: as }); continue }
      Object.defineProperty(out, name, { enumerable: true, get: () => { d.read |= this.when; return this.value(d) }, set: () => fail(`"${path}" of tune() was written to.`, `It is a number to turn, the same for every round. What changes in play belongs to the round: g.state.${name} = T.${path}. By code it is turned with g.dev.set('${path}', …).`) })
    }
    return Object.freeze(out)
  }
  /** Reads one entry. Words, functions, vectors and the like are nothing to turn: they stay as they are. */
  private dial(path: string, name: string, group: string, as: unknown, at: string): Dial | undefined {
    const list = Array.isArray(as) ? as as unknown[] : undefined, first = list ? list[0] : as, like = `${name}: [5, 1, 20]`; let d: Omit<Dial, 'now' | 'born' | 'read'>
    if (list && list.length > 1 && list.every((x) => typeof x === 'string')) d = { path, name, group, kind: 'pick', first: first as string, least: 0, most: 0, all: list as string[], as }
    else if (typeof as === 'boolean') d = { path, name, group, kind: 'toggle', first: as, least: 0, most: 1, as }
    else if (typeof first !== 'number') { if (list) fail(`${at} is ${say(as)}.`, "A list is [value, least, most, step, group] for a number, or words to choose from, the first of which counts: ['Rain', 'Snow']."); return }
    else {
      const all = list ?? [first], head = typeof all.at(-1) === 'string' ? all.at(-1) as string : undefined, nums = (head === undefined ? all : all.slice(0, -1)) as number[], [, a, b, own] = nums
      if (nums.some((x) => typeof x === 'number' && !Number.isFinite(x))) fail(`${at} is ${say(as)}.`, 'A calculation before it went wrong, often undefined + number or 0 / 0.')
      if (nums.some((x) => typeof x !== 'number') || nums.length === 2 || nums.length > 4) fail(`${at} is ${say(as)}.`, `Write [value, least, most], then a step and a group if you like: ${like}. The value alone is enough, too: ${name}: ${say(first)}. Positions and other lists do not belong in here.`)
      const one = a === undefined && (first === 0 || first === 1) && COUNTED.test(name), [least, most] = one ? [first, 5] : a === undefined ? reach(first) : [a, b]
      if (!(least < most) || first < least || first > most) fail(`${at}: ${first} is not between ${least} and ${most}.`, `The order is [value, least, most, step, group]: ${like}.`); if (own !== undefined && !(own > 0)) fail(`${at}: its step is ${own}.`, `Give one above 0, or leave it out: ${like}.`)
      const whole = [first, least, most].every(Number.isInteger) && most - least <= 5 && (first > 1 || COUNTED.test(name)); d = { path, name, group: head ?? group, kind: 'slide', first, least, most, step: own ?? (whole ? 1 : undefined), as }
    }
    const was = this.dials.get(path); if (was) {
      if (say(was.as) === say(as)) return was // the same table again: made in play(), it comes with every round
      if (was.born === this.scene) fail(`tune(): "${path}" stands in two tables, once as ${say(was.as)} and once as ${say(as)}.`, `Give one of them a group: tune({ guard: { ${path}: ${say(as)} } }), read as T.guard.${path}. Or another name.`)
      Object.assign(was, d, { now: was.now === was.first ? d.first : was.now, born: this.scene }); return was
    }
    const made: Dial = { ...d, now: d.first, born: this.scene, read: 0 }; this.dials.set(path, made); this.recall(made); const v = this.due.get(path); if (v !== undefined) { this.due.delete(path); this.set(path, v, '--tune') } return made
  }

  /** What was changed, as text to put into the source: run: [6.4, 3, 9],   // was 5.2 */
  text(): string {
    type Tree = { [name: string]: Tree | Dial }; const tree: Tree = {}, leaf = (x: Tree | Dial): x is Dial => 'as' in x && 'first' in x
    for (const d of this.changed) { const way = d.path.split('.'), last = way.pop()!; let at = tree; for (const k of way) at = (at[k] ??= {}) as Tree; at[last] = d }
    const key = (k: string) => /^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`, now = (d: Dial) => !Array.isArray(d.as) ? say(d.now) : say(d.kind === 'pick' ? [d.now, ...d.all!.filter((x) => x !== d.now)] : [d.now, ...d.as.slice(1)])
    const write = (t: Tree): string => Object.entries(t).map(([k, x]) => `${key(k)}: ${leaf(x) ? now(x) : `{ ${write(x)} }`}`).join(', '), olds = (t: Tree): string => Object.values(t).map((x) => leaf(x) ? say(x.first) : olds(x)).join(', ')
    const rows = Object.entries(tree).map(([k, x]) => [`${write({ [k]: x })},`, olds({ [k]: x })]), wide = Math.min(60, Math.max(0, ...rows.map(([a]) => a.length))); return rows.map(([a, b]) => `${a.padEnd(wide)}  // was ${b}`).join('\n')
  }
}
/** @internal All numbers of the game that is in this page. */
export const tuning = new Tuning()

/**
 * Numbers that can be turned while the game runs: const T = tune({ run: 5.2, gravity: [27, 10, 50, 1, 'Feel'] }), in any file, before or after game(). Read T.run where it is needed, each time anew:
 * then a slider on the page Developer of the pause menu works at once, and ./geco play --tune run=7 as well. The value alone is enough; [value, least, most, step, group] says how far it goes.
 * true or false makes a switch, ['Rain', 'Snow'] a choice, a table in the table a group (T.guard.sight). Everything else in it stays as it is.
 */
export function tune<const T extends object>(table: T): Tuned<T> { return tuning.take(table) }
