// What somebody did, written down as numbers: where they were, which way they were turned and a few numbers of their own, twenty times a second.
// There is one form for all of it: the ghost of a best run, the replay behind a result, the picture of somebody far away. As text a minute takes about 5 KB.
// Writing runs in steps, so that every machine writes the same. Reading gives any moment between two entries.
import { Euler, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { HZ } from '../core/time'
import { clamp, lerp, wrapAngle } from '../core/math'
import { Shade, type ShadeOptions } from './shade'

export interface RecordOptions {
  /** A few numbers of its own that go along, for ghosts and replays to show: names of what it has or keeps in data (['steer', 'nitro']), or a function that gives them: (e) => ({ steer: e.steer }). Default: all the numbers of an actor. */
  numbers?: string[] | ((e: any) => Record<string, number>)
  /** Seconds it keeps. What is older goes. Default 900. */
  seconds?: number
}
/** One moment of a recording. */
export interface Moment {
  /** Seconds since it began. */ t: number
  pos: Vector3; quat: Quaternion; /** Metres per second. */ vel: Vector3
  /** Heading, nose up and lean to the right, in radians. */ yaw: number; pitch: number; roll: number
  /** Its own numbers, by name. */ n: Record<string, number>
  /** Was it to be seen? */ visible: boolean
}
export const moment = (): Moment => ({ t: 0, pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), yaw: 0, pitch: 0, roll: 0, n: {}, visible: true })

/** Entries a second. */
const RATE = 20
/** An entry: place, turn and state, then the numbers of its own. Metres are kept to 2 cm, angles to a quarter of a degree, the rest to a hundredth. */
const FIRST = 7, GRID = 50, ARC = 250, FINE = 100
/** What its state can be: put here from somewhere else, and not to be seen. */
const PUT = 1, HIDDEN = 2

// ---- as text ----
// What comes next is guessed from the last two entries, as if it went on just so. Only how far the guess is off is written: two or three small misses share one letter.
const SET = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter((c) => !`"'\\<&;\``.includes(c)), PLACE = new Map(SET.map((c, i) => [c, i])), N = SET.length
const PAIR = 27, SINGLE = PAIR + 49, LONG = N - 1
function letters(m: number[]): string {
  let out = ''
  for (let i = 0; i < m.length;) {
    const a = m[i], b = m[i + 1] ?? 0, c = m[i + 2] ?? 0, z = a < 0 ? -2 * a - 1 : 2 * a
    if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) < 2) { out += SET[(a + 1) * 9 + (b + 1) * 3 + c + 1]; i += 3 }
    else if (Math.max(Math.abs(a), Math.abs(b)) < 4) { out += SET[PAIR + (a + 3) * 7 + b + 3]; i += 2 }
    else { if (z < (LONG - SINGLE) * N) out += SET[SINGLE + Math.floor(z / N)] + SET[z % N]; else { out += SET[LONG]; for (let k = N ** 3; k >= 1; k /= N) out += SET[Math.floor(z / k) % N] } i++ }
  }
  return out
}
function misses(text: string, many: number): number[] | undefined {
  const m: number[] = []; let i = 0; const next = () => PLACE.get(text[i++]) ?? NaN, back = (z: number) => z % 2 ? -(z + 1) / 2 : z / 2
  while (i < text.length && m.length < many) { const v = next(); if (v < PAIR) m.push(Math.floor(v / 9) - 1, Math.floor(v / 3) % 3 - 1, v % 3 - 1); else if (v < SINGLE) m.push(Math.floor((v - PAIR) / 7) - 3, (v - PAIR) % 7 - 3); else if (v < LONG) m.push(back((v - SINGLE) * N + next())); else m.push(back(((next() * N + next()) * N + next()) * N + next())) }
  return m.length < many || m.some(Number.isNaN) ? undefined : m
}

const _q = new Quaternion(), _p = new Vector3(), _v = new Vector3(), _e = new Euler(0, 0, 0, 'YXZ'), turned = (q: Quaternion, yaw: number, pitch: number, roll: number) => q.setFromEuler(_e.set(-pitch / ARC, yaw / ARC, roll / ARC, 'YXZ'))

/** Where somebody went. run.at(3.5) is any moment of it, run.text() all of it as a short text for g.save or a message, g.record.read(text) the way back. */
export class Recording {
  /** Names of the numbers that go along. */ names: string[] = []
  /** Whom it is about, while they are here. */ who?: Entity
  /** Is it still being written? */ on = false
  private rows: number[] = []; private from = 0; private sent = 0
  constructor(text = '') { if (text) this.take(text) }
  private get wide() { return FIRST + this.names.length }
  /** @internal entries so far, those that have gone included */ get count() { return this.from + this.rows.length / this.wide }
  /** How long it is, in seconds. */ get seconds() { return Math.max(0, this.count - 1) / RATE }
  /** Where it begins: above 0 once its oldest part has gone. */ get start() { return this.from / RATE }

  // ---- writing ----
  /** @internal one entry more */
  note(e: Entity, own: number[] = [], keep = Infinity) {
    const { rows, wide } = this, was = rows.length - wide; let top = e; _p.copy(e.pos); _q.copy(e.quat); for (let p = e.parent; p; p = p.parent) { _p.applyQuaternion(p.quat).add(p.pos); _q.premultiply(p.quat); top = p }
    _e.setFromQuaternion(_q, 'YXZ'); const near = (v: number, c: number) => { const last = was < 0 ? 0 : rows[was + c] / ARC; return Math.round((last + wrapAngle(v - last)) * ARC) } // angles go on past a full turn, so that nothing ever spins back
    const flew = was < 0 ? 0 : Math.hypot(_p.x - rows[was] / GRID, _p.y - rows[was + 1] / GRID, _p.z - rows[was + 2] / GRID), put = flew > 4 + top.vel.length() * 3 / RATE
    rows.push(Math.round(_p.x * GRID), Math.round(_p.y * GRID), Math.round(_p.z * GRID), near(_e.y, 3), near(-_e.x, 4), near(_e.z, 5), (put ? PUT : 0) + (e.visible ? 0 : HIDDEN)); for (let i = 0; i < this.names.length; i++) rows.push(Math.round((own[i] || 0) * FINE))
    this.forget(keep)
  }
  /** @internal One number more goes along; until now it was 0. */
  learn(name: string) { const { rows: r, wide: w } = this, all: number[] = []; for (let i = 0; i < r.length; i += w) all.push(...r.slice(i, i + w), 0); this.names.push(name); this.rows = all }
  /** Lets go of what is older, a good piece at a time. */
  private forget(keep: number) { const n = this.rows.length / this.wide, most = Math.ceil(keep * RATE); if (n > most * 1.2 + 20) { this.rows.splice(0, (n - most) * this.wide); this.from += n - most } }
  /** Ends it. The last moment stays. */
  stop() { this.on = false; return this }

  // ---- reading ----
  /** Where it was t seconds after it began. Between two entries it moves on a smooth curve. Pass the last result as out to use it again. */
  at(t: number, out: Moment = moment()): Moment {
    const { rows: r, wide: w } = this, n = r.length / w; if (!n) return out; const f = clamp(t * RATE - this.from, 0, n - 1), put = (k: number) => (r[k * w + 6] & PUT) > 0; let i = Math.min(Math.floor(f), Math.max(0, n - 2)), j = Math.min(i + 1, n - 1), k = f - i
    // Nobody flies to where they are put: until then they stand where they were.
    if (j > i && put(j)) { if (k < 1) j = i; else i = j; k = 0 }
    const a = i * w, b = j * w, h = i > 0 && !put(i) ? a - w : a, l = j < n - 1 && !put(j + 1) ? b + w : b, k2 = k * k, k3 = k2 * k, pos = [0, 0, 0], vel = [0, 0, 0]
    for (let c = 0; c < 3; c++) {
      const p1 = r[a + c], p2 = r[b + c], m1 = (p2 - r[h + c]) / Math.max(1, (b - h) / w), m2 = (r[l + c] - p1) / Math.max(1, (l - a) / w)
      pos[c] = ((2 * k3 - 3 * k2 + 1) * p1 + (k3 - 2 * k2 + k) * m1 + (3 * k2 - 2 * k3) * p2 + (k3 - k2) * m2) / GRID; vel[c] = (a === b ? m1 : (6 * k2 - 6 * k) * (p1 - p2) + (3 * k2 - 4 * k + 1) * m1 + (3 * k2 - 2 * k) * m2) * RATE / GRID
    }
    out.t = clamp(t, this.start, this.seconds); out.pos.fromArray(pos); out.vel.fromArray(vel); out.yaw = lerp(r[a + 3], r[b + 3], k) / ARC; out.pitch = lerp(r[a + 4], r[b + 4], k) / ARC; out.roll = lerp(r[a + 5], r[b + 5], k) / ARC; turned(out.quat, r[a + 3], r[a + 4], r[a + 5]).slerp(turned(_q, r[b + 3], r[b + 4], r[b + 5]), k); out.visible = !(r[(k < 1 ? a : b) + 6] & HIDDEN)
    // Whole numbers count or name something: there is nothing between two of them.
    this.names.forEach((name, c) => { const x = r[a + FIRST + c] / FINE, y = r[b + FIRST + c] / FINE; out.n[name] = Number.isInteger(x) && Number.isInteger(y) ? k < 1 ? x : y : lerp(x, y, k) }); return out
  }

  // ---- as text ----
  /** All of it as a short text: letters, digits and signs that need no care in JSON, in an address or in a page. */
  text() { return this.part(this.from) }
  /** What has come since the last time you asked, for sending it to others while it goes on: they add it with take(). On a line that loses messages say again: 0.3, and the last 0.3 seconds go along once more. Empty when there is nothing new. */
  more(again = 0) { if (this.sent >= this.count) return ''; const t = this.part(Math.max(this.from, this.sent - Math.round(again * RATE))); this.sent = this.count; return t }
  private part(from: number) {
    const { rows: r, wide: w } = this, m: number[] = []; for (let i = (from - this.from) * w; i < r.length; i++) { const k = i - (from - this.from) * w, a = k >= w ? r[i - w] : 0, b = k >= 2 * w && k % w < 6 ? r[i - 2 * w] : a; m.push(r[i] - 2 * a + b) }
    return `g1;${this.names.join()};${from};${m.length / w};${letters(m)}`
  }
  /** Adds what more() gave on another machine, or all of a text. What it has already is left out, and what got lost on the way is filled in. */
  take(text: string) {
    const bad = (): never => fail(`This is no recording: ${JSON.stringify(String(text).slice(0, 40))}.`, 'Give the text that run.text() or run.more() gave, whole and unchanged.'), [head, names, first, many, code] = typeof text === 'string' ? text.split(';') : []; if (head !== 'g1' || code === undefined) bad()
    const list = names ? names.split(',') : [], from = +first, n = +many, m = misses(code, n * (FIRST + list.length)); if (!m || !(from >= 0)) return bad(); if (!this.rows.length) { this.names = list; this.from = from } else if (this.names.every((x, i) => x === (list[i] ?? x))) for (const x of list.slice(this.names.length)) this.learn(x); else fail(`This text has other numbers (${names || 'none'}) than the recording it is added to (${this.names.join() || 'none'}).`, 'Record both with the same numbers.')
    const { rows: r, wide } = this, w = FIRST + list.length, more = new Array(wide - w).fill(0), all: number[] = []; for (let i = 0; i < n * w; i++) { const a = i >= w ? all[i - w] : 0, b = i >= 2 * w && i % w < 6 ? all[i - 2 * w] : a; all.push(m[i] + 2 * a - b) }
    for (let i = 0; i < n; i++) { const gap = from + i - this.count; if (gap < 0) continue; const now = [...all.slice(i * w, (i + 1) * w), ...more], was = r.slice(-wide); for (let k = 1; k <= gap; k++) r.push(...now.map((x, c) => c === 6 || !was.length ? x : Math.round(lerp(was[c], x, k / (gap + 1))))); r.push(...now) } return this
  }
  /** Kept in g.save as it is, it becomes its text. */ toJSON() { return this.text() }
}

interface Pen { run: Recording; e: Entity; own: () => number[]; keep: number; wait: number }
/** What is written down of somebody beside their way: gives the numbers of now, in the order of the names in the recording. */
function own(run: Recording, e: Entity, { numbers }: RecordOptions): () => number[] {
  const x = e as any, given = typeof numbers === 'function' ? numbers as (e: any) => Record<string, number> : undefined, read = (k: string, all?: Record<string, number>) => k === '$doing' ? Math.max(0, DOING.indexOf(x.doing)) : all ? all[k] : x[k] ?? x.n?.[k] ?? x.data[k]
  const add = (k: string) => { if (/[;,]/.test(k)) fail(`g.record(): a number cannot be called "${k}".`, 'Use a plain word.'); run.learn(k) }, first = given?.(e)
  for (const k of Array.isArray(numbers) ? numbers : Object.keys(first ?? x.n ?? {})) { const v = read(k, first); if (!Number.isFinite(v)) fail(`g.record(): ${e.label} has no number called "${k}": it is ${v}.`, `Name what it has (['speed']) or keeps in data, or give a function: numbers: (e) => ({ ${k}: … }).`); add(k) }
  // How it moves is told in a word: a ghost with legs needs that one too.
  if (typeof x.doing === 'string') add('$doing')
  // Its rules may think of a number later: from then on that goes along as well.
  return () => { if (!numbers) for (const k in x.n) if (!run.names.includes(k)) add(k); const all = given?.(e); return run.names.map((k) => read(k, all)) }
}
/** What those who walk can be doing. */
export const DOING = ['stand', 'walk', 'run', 'crouch', 'jump', 'fall', 'swim', 'dash', 'wall', 'hang', 'pull', 'climb', 'rope', 'rail', 'zip', 'glide', 'pound', 'slide', 'dead', 'hook', 'swing']

export interface RecordCall {
  /** Writes down where something goes from now on, twenty times a second, until stop() or until it is gone: const run = g.record(sled). run.text() is all of it as a short text. */
  (who: Entity, o?: RecordOptions): Recording
  /** A recording from the text that run.text() gave: g.record.read(g.save.best). */
  read(text: string): Recording
}
declare module '../game' {
  interface Game {
    /** Writes down where something goes from now on, twenty times a second, until stop() or until it is gone: const run = g.record(sled), later g.save.best = run.text(). For ghosts (g.ghost), replays (g.replay) and pictures of players far away. */
    record: RecordCall
    /** Shows a recording as a see-through figure that goes the same way again and touches nothing: g.ghost(g.save.best, { like: sled, time: () => race.time }). */
    ghost(run: Recording | string, o?: ShadeOptions): Shade
  }
}
const pens = new WeakMap<Game, Pen[]>(), shades = new WeakMap<Game, Shade[]>()
export const recordPlugin: Plugin = {
  name: 'record', order: 18,
  install(g) {
    pens.set(g, []); shades.set(g, [])
    g.record = Object.assign((e: Entity, o: RecordOptions = {}) => {
      if (!(e instanceof Entity)) fail('g.record() needs the one whose way it writes down.', 'Example: const run = g.record(hero).'); check(o, 'RecordOptions', 'g.record'); const keep = o.seconds ?? 900; if (!(keep > 0)) fail(`g.record: seconds is ${o.seconds}.`, 'How many it keeps, such as 120.')
      const run = new Recording(), get = own(run, e, o); run.who = e; run.on = true; run.note(e, get(), keep); pens.get(g)!.push({ run, e, own: get, keep, wait: HZ / RATE }); return run
    }, { read: (text: string) => new Recording(text || ' ') })
    const flash = g.ghost; g.ghost = ((x: Entity | Recording | string, o?: any) => { if (x instanceof Entity || !(x instanceof Recording || typeof x === 'string')) return flash?.(x, o); const s = new Shade(g, typeof x === 'string' ? new Recording(x || ' ') : x, check(o, 'ShadeOptions', 'g.ghost') ?? {}); shades.get(g)!.push(s); return s }) as Game['ghost']
  },
  postTick(g) { const l = pens.get(g)!; for (let i = l.length - 1; i >= 0; i--) { const p = l[i]; if (!p.run.on || !g.entities.includes(p.e)) { p.run.on = false; l.splice(i, 1) } else if (--p.wait <= 0) { p.wait = HZ / RATE; p.run.note(p.e, p.own(), p.keep) } } },
  frame(g, dt) { const l = shades.get(g)!; for (let i = l.length - 1; i >= 0; i--) if (!l[i].frame(g.paused ? 0 : dt)) l.splice(i, 1) },
  sceneEnd(g) { for (const p of pens.get(g)!) p.run.on = false; pens.set(g, []); shades.set(g, []) },
}
