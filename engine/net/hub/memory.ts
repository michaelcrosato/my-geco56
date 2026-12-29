// What a body knows of itself, put aside and given back: its place and speed, its moves, its timers, down to the last number, whatever classes they are kept in. It is found by going through
// all that hangs on it, and ends where something is not its own: the game, others, pictures, sound, shapes of the physics library, tables that nobody changes.
// What pictures change by themselves, such as how far somebody leans, is a thing of its own: it goes on from picture to picture, whatever is given back meanwhile.
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { Rig } from '../../char/anim'
import { Player } from '../../input/input'
import { Body } from '../../physics/physics'
import { CameraRig } from '../../render/camera'

/** One object as it was: its keys, or none for a list, and what stood there. loose: it may get and lose keys, as tables do and those made of a class do not. */
export interface Page { o: any; keys?: string[]; was: unknown[]; loose?: boolean }
/** Longer lists are tables. */
const LONG = 64
/** Names under which something hangs on a body that is not its own: others, what the game keeps with it, what it was made with, which moves there are and by which numbers they go, how it looks and sounds. */
const NOT = new Set(['g', 'parent', 'children', 'handlers', 'player', 'data', 'opts', 'tune', 'fight', 'clipOf', 'rig', 'made', 'plant', 'lods', 'levels', 'shades', 'hidden', 'bones', 'mood', 'veil', 'paint', '_juice', '_damage', '_boards', 'held', '_fp', '_asked', '_look', 'ways', 'lists', 'both', 'hand'])
const same = (a: unknown, b: unknown) => a === b || a !== a && b !== b
/** Of which classes is it known whether they hold what is a body's own? Lists, tables and the classes of the engine and the game do; not what belongs to the browser. */
const KINDS = new Map<unknown, boolean>()
const sort = (x: any) => !(x instanceof Entity || x instanceof Body || x instanceof Player || x instanceof CameraRig || x instanceof Rig || x instanceof Promise || x.isObject3D || x.isMaterial || x.isBufferGeometry || x.isTexture || x.raw !== undefined) && /^\[object (Object|Array|Map|Set)\]$/.test(Object.prototype.toString.call(x))
/** What is frozen nobody changes. */
function own(x: any): boolean { if (typeof x !== 'object' || x === null || Object.isFrozen(x)) return false; if (ArrayBuffer.isView(x)) return (x as Float64Array).length <= LONG; const c = x.constructor; let k = KINDS.get(c); if (k === undefined) KINDS.set(c, k = sort(x)); return k && !(x.length > LONG) }

export class Memory {
  /** What pictures have changed: all of a list, or some names of an object, and how that stands in the last one. */ private readonly looks = new Map<object, Set<string> | true>(); private seen: Page[] = []
  constructor(readonly g: Game, readonly roots: object[]) {}
  /** Writes all of it down. */
  take(): Page[] {
    const out: Page[] = [], done = new Set<object>([this.g]), todo = [...this.roots]
    for (let o: any; (o = todo.pop());) {
      if (done.has(o)) continue; done.add(o)
      if (Array.isArray(o)) { const was = o.slice(); out.push({ o, was }); for (const x of was) if (own(x)) todo.push(x) }
      else if (o instanceof Map) { const was = [...o]; out.push({ o, was }); for (const [, x] of was) if (own(x)) todo.push(x) }
      else if (o instanceof Set || ArrayBuffer.isView(o)) out.push({ o, was: [...o as Set<unknown>] })
      else { const keys = Object.keys(o), n = keys.length, was = new Array(n); for (let i = 0; i < n; i++) { const x = was[i] = o[keys[i]]; if (typeof x === 'object' && x !== null && !NOT.has(keys[i]) && own(x)) todo.push(x) } out.push({ o, keys, was, loose: o.constructor === Object || this.roots.includes(o) }) }
    } return out
  }
  /** Makes everything as it was then, but for what belongs to the picture. */
  give(pages: Page[]) { for (const p of pages) { const L = this.looks.get(p.o); if (L !== true) back(p, L) } }

  // ---- what belongs to the picture ----
  /** A picture was drawn since that was written down: what is different now is its doing. */
  learn(pages: Page[]) {
    for (const { o, keys, was } of pages) {
      let L = this.looks.get(o); if (L === true) continue
      if (keys) { for (let i = 0; i < keys.length; i++) if (!same(o[keys[i]], was[i])) { if (!L) this.looks.set(o, L = new Set()); L.add(keys[i]) } }
      else if (o instanceof Map || o instanceof Set ? !alike(o, was) : o.length !== was.length || was.some((x, i) => !same(o[i], x))) this.looks.set(o, true)
    }
  }
  /** Keeps how it looks now, for wear() to give back. */
  keep() { this.seen = [...this.looks].map(([o, L]): Page => { if (L !== true) { const keys = [...L]; return { o, keys, was: keys.map((k) => (o as any)[k]) } } return { o, was: [...o as any[]] } }) }
  wear() { for (const p of this.seen) back(p) }
}
/** Puts one object back as it was, but for some of its names. */
function back({ o, keys, was, loose }: Page, but?: Set<string>) {
  if (keys) { for (let i = 0; i < keys.length; i++) { const k = keys[i]; if (!same(o[k], was[i]) && !but?.has(k)) o[k] = was[i] } if (loose) { const now = Object.keys(o); if (now.length !== keys.length) for (const k of now) if (!keys.includes(k) && !but?.has(k)) delete o[k] } }
  else if (ArrayBuffer.isView(o)) (o as Float64Array).set(was as number[])
  else if (Array.isArray(o)) { o.length = was.length; for (let i = 0; i < was.length; i++) o[i] = was[i] }
  else if (!alike(o, was)) { o.clear(); for (const x of was) if (o instanceof Map) o.set((x as [unknown, unknown])[0], (x as [unknown, unknown])[1]); else o.add(x) }
}
/** Does it hold the same things in the same order? */
function alike(o: Map<unknown, unknown> | Set<unknown>, was: unknown[]) {
  if (o.size !== was.length) return false; let i = 0; if (o instanceof Set) { for (const x of o) if (x !== was[i++]) return false; return true }
  for (const [k, x] of o) { const [k2, x2] = was[i++] as [unknown, unknown]; if (k !== k2 || !same(x, x2)) return false } return true
}
