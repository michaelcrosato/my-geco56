// Every mistake a game can make ends here: say what went wrong, where, and how to fix it.
import { SCHEMAS, told as aboutOption } from '../generated/schemas'

/** An error a game author can act on. The message always ends with the fix. */
export class GecoError extends Error {
  constructor(what: string, public fix = '') {
    super(fix ? `${what}\n  Fix: ${fix}` : what)
    this.name = 'GecoError'
  }
}

/** Stops with a clear message. Always say how to fix it. */
export function fail(what: string, fix: string): never { throw new GecoError(what, fix) }

export type Report = { level: 'error' | 'warn'; text: string; stack?: string; count: number; time: number }
/** Everything reported so far, for the tools and tests to read. */
export const reports: Report[] = []
let clock = () => 0
export const setReportClock = (f: () => number) => { clock = f }

function push(level: 'error' | 'warn', text: string, stack?: string) {
  const seen = reports.find((r) => r.level === level && r.text === text)
  if (seen) { seen.count++; return }
  if (reports.length < 200) reports.push({ level, text, stack, count: 1, time: clock() })
  if (level === 'error') console.error(stack && !stack.startsWith('GecoError') ? stack : text)
  else console.warn(text)
}
/** Warns once per message. The tools show warnings to the agent; players never see them. */
export function warn(what: string, fix = '') { push('warn', fix ? `${what}\n  Fix: ${fix}` : what) }
/** The same with the place in the game's code that called: for what is wrong with one line and not with others like it. at: where that was, if it only turns out now. */
export function warnHere(what: string, fix: string, at = new Error().stack) { push('warn', `${what}\n  Fix: ${fix}`, at) }
/** Records an error without stopping the game. */
export function report(err: any, where = '') {
  const e = err instanceof Error ? err : new Error(String(err))
  push('error', (where ? `${where}: ` : '') + (e.name === 'GecoError' ? e.message : `${e.name}: ${e.message}`), e.stack)
}
/** Runs a callback that belongs to the game; an error in it is reported and the game goes on. */
export function guard<T>(where: string, fn: () => T): T | undefined {
  try { return fn() } catch (e) { report(e, where) }
}

/** Edit distance, capped, for "did you mean". */
function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 4) return 9
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), old = prev
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], old[j - 2] + 1) // two letters the wrong way round are one slip
    }
    old = prev; prev = row
  }
  return prev[b.length]
}
/** The closest names to a misspelt one, best first. */
export function closest(word: string, names: Iterable<string>, max = 3): string[] {
  const w = String(word).toLowerCase(), parts = w.split(/[^a-z0-9]+/).filter((p) => p.length > 2)
  const scored: [number, string][] = []
  for (const n of names) {
    const l = n.toLowerCase(), words = l.split('_'), short = w.length < 5
    let s = distance(w, l)
    if (w.length > 1 && words.includes(w)) s = Math.min(s, 0.5) // bow → bow_evil, not fox
    else if (w.length > 2 && words.some((p) => p.startsWith(w))) s = Math.min(s, 1.5)
    else if ((w.length > 3 && l.includes(w)) || (l.length > 2 && w.includes(l))) s = Math.min(s, 2)
    // A slip in one word of several: oke → tree_oak_1. Short words with two slips have to begin alike.
    if (words.length > 1) for (const p of words) if (p.length > 2) { const d = distance(w, p); if (d < 2 || d === 2 && (!short || p[0] === w[0])) s = Math.min(s, d + 0.4) }
    // explode → explosion, vanishing → vanish: the same beginning
    let same = 0; while (same < w.length && w[same] === l[same]) same++; if (same >= 4 && same >= w.length * 0.6) s = Math.min(s, 2)
    const shared = parts.filter((p) => l.includes(p)).length
    if (shared && (!short || shared > 1 || words.includes(parts[0]))) s = Math.min(s, 4 - shared)
    if (s <= (short ? words.some((p) => p[0] === w[0]) ? 2.4 : 1.5 : Math.max(2.4, Math.floor(w.length / 3)))) scored.push([s, n])
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, max).map((x) => x[1])
}
/** `Did you mean "x"?` or the full list when it is short. */
export function suggest(word: string, names: Iterable<string>): string {
  const all = [...names], near = closest(word, all)
  if (near.length) return `Did you mean ${near.map((n) => `"${n}"`).join(' or ')}?`
  return all.length && all.length <= 40 ? `Choose one of: ${all.join(', ')}.` : ''
}
/** Looks a name up in a table and fails with a suggestion when it is not there. */
export function pickNamed<T>(table: Record<string, T>, name: string, kind: string, where: string, more = ''): T {
  if (Object.prototype.hasOwnProperty.call(table, name)) return table[name]
  fail(`${where}: there is no ${kind} called "${name}".`, `${suggest(name, Object.keys(table))} ${more}`.trim())
}

// ---- option checking, driven by the TypeScript interfaces (see tools/gen-schemas.mjs) ----

type TypeSpec = string | { lit: (string | number | boolean)[] } | { any: TypeSpec[] } | { ref: string } | { arr: TypeSpec; /** How many, for [x, y, z]. */ n?: number }
export type Schema = { props: Record<string, { t: TypeSpec; o?: 1; /** an angle */ r?: 1 }>; open?: 1; doc?: string }

// Words other engines use for the same thing.
const ALSO: Record<string, string[]> = {
  color: ['mat', 'tint', 'kind'], colour: ['color', 'mat'], opacity: ['mat'], alpha: ['mat'], material: ['mat'], texture: ['mat', 'map'], position: ['pos', 'at'], location: ['pos', 'at'], at: ['pos'], pos: ['at'], place: ['pos', 'at'], where: ['pos', 'at'], x: ['pos'], z: ['pos'], rotation: ['rot', 'yaw'], angle: ['rot', 'yaw', 'cone'], heading: ['yaw', 'rot'],
  radius: ['r', 'range'], width: ['size'], height: ['h', 'size', 'tall'], depth: ['size', 'draught'], draft: ['draught'], moor: ['drift'], rope: ['drift'], tilt: ['sway'], rock: ['sway'], dimensions: ['size'], length: ['h', 'size', 'reach'], health: ['hp', 'holds'], maxHealth: ['hp'], life: ['hp', 'seconds'], tags: ['tag'], type: ['biome', 'kind', 'mode', 'shape', 'style', 'body'], physics: ['body'], dynamic: ['body'], static: ['body'], rigid: ['body'], solid: ['body'], collide: ['body'], collides: ['body'], collisions: ['body'], noclip: ['body'], collider: ['shape'], collision: ['body', 'shape'], onHit: ['touch', 'hit'], onTouch: ['touch'], onDeath: ['death'], onUpdate: ['update'], onCollide: ['touch'], onCollect: ['get'], onPickup: ['get'], onTake: ['get'], onEnter: ['enter'], onLeave: ['leave'], onExit: ['leave'], lifetime: ['life'], duration: ['seconds', 'life'], time: ['seconds'],
  intensity: ['power', 'amount'], strength: ['power', 'amount'], density: ['amount', 'trees'], force: ['push', 'power'], impulse: ['push', 'power'], knockback: ['push'], direction: ['dir', 'yaw'], target: ['at', 'to', 'on'], size: ['scale', 'r'], distance: ['range', 'far', 'reach'], range: ['reach'], emissive: ['glow', 'mat'], roughness: ['rough', 'mat'], metalness: ['metal', 'mat'], restitution: ['bounce'], damping: ['drag'], weight: ['mass'], follow: ['target', 'on'], speed: ['speed', 'spin', 'pace'], pace: ['speed'], topSpeed: ['speed'], maxSpeed: ['speed'], jumpHeight: ['jump'], voice: ['kind'], effect: ['as'], filter: ['as'], volume: ['volume', 'gain'], name: ['title', 'label'], text: ['label', 'title'], anim: ['play'], animation: ['play'], model: ['model', 'look'], sound: ['sfx'], rate: ['pitch', 'speed'], weapon: ['hold'], cooldown: ['every'], interval: ['every'], karts: ['racers'], cars: ['racers'], opponents: ['racers'], ai: ['brain'], behaviour: ['brain'], behavior: ['brain'], player: ['control', 'who', 'by', 'players'], playable: ['control'], view: ['sight', 'fov'], vision: ['sight'], aggro: ['sight'], count: ['count', 'amount'], amount: ['count'], value: ['amount'], price: ['cost'], y: ['pos', 'level'], icon: ['icon'],
  min: ['slide'], max: ['slide'], step: ['slide'], slider: ['slide'], options: ['pick', 'items', 'choices'], choices: ['pick', 'items'], select: ['pick'], checkbox: ['toggle'], switch: ['toggle'], checked: ['toggle'], default: ['value'], onClick: ['run', 'set'], click: ['run'], action: ['run'], onSelect: ['run'], onChange: ['set', 'change'], onEnd: ['done', 'end'], onDone: ['done'], onFinish: ['done'], onComplete: ['done'], callback: ['done', 'run'], easing: ['ease'], repeat: ['loop', 'times'], get: ['value'], current: ['value'], message: ['text'], reason: ['text'], seconds: ['life', 'from'], disabled: ['locked'], enabled: ['locked'], items: ['rows'], pages: ['tabs'], section: ['group'], title: ['label'], description: ['note', 'text', 'tagline'], subtitle: ['note', 'text', 'tagline'], slogan: ['tagline'], fog: ['haze'], mist: ['haze'], hour: ['time'], timeOfDay: ['time'], skybox: ['hdri', 'picture'], side: ['at'],
  key: ['action'], button: ['action'], anchors: ['posts'], points: ['posts'], targets: ['posts'], enemies: ['foes', 'pulls'], charges: ['of', 'stock'], uses: ['of', 'uses'], sips: ['of'], doses: ['of'], capacity: ['of'], healing: ['heals'], restores: ['heals'], resist: ['blocks'], reduction: ['blocks'], absorbs: ['blocks'], protection: ['blocks'], weakness: ['breaks'], weakTo: ['breaks'], brokenBy: ['breaks'], element: ['breaks', 'kind'], regenerates: ['back'], respawns: ['back', 'foes'], stun: ['daze'], onBreak: ['broken'], onRest: ['run'], checkpoint: ['saves'], fire: ['flame'], burning: ['lit'], currency: ['money'], fastTravel: ['travel'], shop: ['upgrades'],
}
const kindOf = (v: any) => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v
function matches(v: any, t: TypeSpec): boolean {
  if (typeof t === 'string') {
    switch (t) {
      case 'any': return true
      case 'number': return typeof v === 'number' && !Number.isNaN(v)
      case 'object': return typeof v === 'object' && v !== null
      case 'null': return v === null
      default: return typeof v === t
    }
  }
  if ('lit' in t) return t.lit.includes(v)
  if ('arr' in t) return Array.isArray(v) && (t.n === undefined || v.length === t.n && v.every((x) => matches(x, t.arr))) && (typeof t.arr !== 'object' || !('arr' in t.arr) || v.every((x) => matches(x, t.arr)))
  if ('ref' in t) return typeof v === 'object' && v !== null
  return t.any.some((x) => matches(v, x))
}
function describe(t: TypeSpec): string {
  if (typeof t === 'string') return t
  if ('lit' in t) return t.lit.map((x) => JSON.stringify(x)).join(' | ')
  if ('arr' in t) return t.n ? `[${Array(t.n).fill(describe(t.arr)).join(', ')}]` : `array of ${describe(t.arr)}`
  if ('ref' in t) return `{ ${Object.keys((SCHEMAS as any)[t.ref]?.props ?? {}).slice(0, 8).join(', ')} }`
  return t.any.map(describe).join(' or ')
}
/** Which list of options these are. Where several would do, a creature or { model, gap }, the one that knows most of what stands there. */
function refIn(t: TypeSpec, v: any): string | undefined {
  if (typeof t === 'string') return
  if ('ref' in t) return t.ref
  if (!('any' in t) || typeof v !== 'object' || !v || Array.isArray(v)) return
  let best: string | undefined, most = -1; for (const x of t.any) { const r = refIn(x, v); if (!r) continue; const props = (SCHEMAS as Record<string, Schema>)[r]?.props ?? {}, n = Object.keys(v).filter((k) => k in props).length; if (n > most) { most = n; best = r } } return best
}
/** The options that the entries of a list are made of. */
const refOf = (t: TypeSpec): string | undefined => typeof t === 'string' ? undefined : 'arr' in t ? (typeof t.arr === 'object' && 'ref' in t.arr ? t.arr.ref : undefined) : 'any' in t ? t.any.map(refOf).find(Boolean) : undefined
const literals = (t: TypeSpec): any[] => typeof t === 'string' ? [] : 'lit' in t ? t.lit : 'any' in t ? t.any.flatMap(literals) : []

/** g.creature takes two lists of options. What stands in the wrong one is told where it belongs. */
const BESIDE: Record<string, [type: string, where: string]> = { CreatureLookOptions: ['CreatureOptions', "the second list, beside pos: g.creature({ kind: 'cat' }, { pos: [0, 3], #: … })"], CreatureOptions: ['CreatureLookOptions', "the first list, with the kind: g.creature({ kind: 'cat', #: … }, { pos: [0, 3] })"] }
/** In check, shot and play a wrong option is reported and left out, so that one run finds them all. Everywhere else it stops the game. */
export const wrong = (what: string, fix: string) => { if ((globalThis as any).__GECO_TOOL?.lenient) report(new GecoError(what, fix)); else fail(what, fix) }
/** What to write for an option that a list does not have: the word of another engine in ours, the closest names, or all there are. The type check answers with it as well (tools/typecheck.mjs). */
export function inPlaceOf(type: string, key: string): string {
  const props = (SCHEMAS as Record<string, Schema>)[type]?.props, shown = /^Hud(\w+)Options$/.exec(type)?.[1]; if (!props) return ''
  if (key === 'player' && shown) return `Every player has a display: write p.hud.${shown.toLowerCase()}(…), with p out of g.players.`
  const names = Object.keys(props), also = (ALSO[key] ?? ALSO[key.toLowerCase()] ?? []).find((n) => names.includes(n))
  return also ? `Use "${also}"${aboutOption(type, also) ? `: ${aboutOption(type, also)}` : '.'}` : suggest(key, names) || `Options are: ${names.join(', ')}.`
}
/**
 * Checks an options object against the interface it is typed with, by name.
 * Unknown options, wrong types and NaN stop with a message that names the option and the fix.
 */
export function check<T>(value: T, type: string, where: string): T {
  const schema = (SCHEMAS as Record<string, Schema>)[type]
  if (!schema) return value
  if (value === undefined || value === null) return value
  if (typeof value !== 'object' || Array.isArray(value)) fail(`${where} expects an options object, but got ${JSON.stringify(value)}.`, `Pass { ${Object.keys(schema.props).slice(0, 6).join(', ')}, … }.`)
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return value
  const told = new Set<string>(), bad = (key: string, what: string, fix: string) => { wrong(`${where}: ${what}`, fix); told.add(key); delete (value as any)[key] }
  for (const key of Object.keys(value as any)) {
    const v = (value as any)[key], p = schema.props[key]
    if (v === undefined) continue
    if (!p) {
      if (schema.open) continue
      const pair = where.startsWith('g.creature') ? BESIDE[type] : undefined
      if (pair && (SCHEMAS as Record<string, Schema>)[pair[0]]?.props[key]) bad(key, `"${key}" stands in the wrong list.`, `It belongs to ${pair[1].replace('#', key)}.`)
      else bad(key, `unknown option "${key}".`, inPlaceOf(type, key))
      continue
    }
    if (!matches(v, p.t)) {
      const lits = literals(p.t).filter((x) => typeof x === 'string') as string[]
      if (typeof v === 'number' && Number.isNaN(v)) bad(key, `option "${key}" is NaN.`, 'A calculation before this call went wrong, often undefined + number or 0 / 0. Log the values that feed it.')
      else if (typeof v === 'string' && lits.length) bad(key, `"${key}" cannot be "${v}".`, (suggest(v, lits) || `Use one of: ${lits.join(', ')}.`) + (matches(1, p.t) ? ' Or give a number.' : ''))
      else bad(key, `option "${key}" should be ${describe(p.t)}, but got ${kindOf(v)} ${short(v)}.`, aboutOption(type, key) ? `${key}: ${aboutOption(type, key)}` : `Pass ${describe(p.t)}.`)
      continue
    }
    if (p.r) for (const x of [v].flat()) if (Number.isInteger(x) && Math.abs(x) > 6) warn(`${where}: "${key}" is ${short(v)}, which looks like degrees.`, `Angles are in radians: deg(${x}) from 'geco', or ${+(x * Math.PI / 180).toFixed(2)}. A full turn is TAU.`)
    const ref = refIn(p.t, v)
    if (ref) check(v, ref, `${where} → ${key}`)
    else if (Array.isArray(v)) { const each = refOf(p.t); if (each) v.forEach((x, i) => { if (x && typeof x === 'object' && !Array.isArray(x)) check(x, each, `${where} → ${key}[${i}]`) }) }
  }
  for (const [key, p] of Object.entries(schema.props)) if (!p.o && !told.has(key) && (value as any)[key] === undefined) fail(`${where}: "${key}" is missing.`, aboutOption(type, key) ? `${key}: ${aboutOption(type, key)}` : `Add ${key}: ${describe(p.t)}.`)
  return value
}
/** Numbers that a table of [least, most] knows by the names of options: what lies beyond is told, with what the option means, and brought back to the end. */
export function within<T extends object>(value: T, spans: Record<string, readonly [number, number]>, type: string, where: string): T {
  for (const [key, v] of Object.entries(value)) { const s = Object.hasOwn(spans, key) ? spans[key] : undefined; if (!s || typeof v !== 'number' || v >= s[0] && v <= s[1]) continue; wrong(`${where}: ${key}: ${v} is too ${v < s[0] ? 'little' : 'much'}, it goes from ${s[0]} to ${s[1]}.`, `${key}: ${aboutOption(type, key) || '1 is the usual.'}`); (value as any)[key] = v < s[0] ? s[0] : s[1] }
  return value
}
function short(v: any) { try { const s = JSON.stringify(v); return s && s.length < 60 ? s : '' } catch { return '' } }

const LEGS = ['speed', 'walk', 'sprint', 'jump', 'jumps', 'turn', 'strafe', 'handling', 'skills', 'plane', 'dashes', 'step', 'camera']
/** Options for walking, given to something that has no legs. */
export function legless(o: any, where: string) { if (o.control !== undefined || o.brain) return; const k = LEGS.find((n) => o[n] !== undefined); if (k) warn(`${where}: "${k}" does nothing, because this thing has no legs.`, 'Add control: true and the player steers it, or control: false and your code does, with move(dir) and jump().') }

/** cat.expression = 'joy' would put a word where a call was, and nothing would ever change: that says so. Functions may still be put in their place. */
export function callsStay(...classes: { prototype: object; name: string }[]) {
  for (const { prototype: P } of classes) for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(P))) {
    const call = d.value; if (typeof call !== 'function' || name === 'constructor' || name[0] === '_' || !d.configurable) continue
    Object.defineProperty(P, name, { configurable: true, enumerable: false, get: () => call, set(v) {
      if (typeof v !== 'function') fail(`${this.label ?? `This ${this.constructor?.name}`}.${name} is a call, not a value.`, `Write .${name}(${typeof v === 'string' ? `'${v}'` : JSON.stringify(v) ?? ''}).`)
      Object.defineProperty(this, name, { value: v, writable: true, configurable: true, enumerable: true })
    } })
  }
}
