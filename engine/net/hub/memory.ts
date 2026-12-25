// What a body knows of itself, put aside and given back: its place and speed, its moves, its timers, down to the last number, whatever classes they are kept in. It is found by going through
// all that hangs on it, and ends where something is not its own: the game, others, pictures, shapes of the physics library, tables that everybody shares.
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { Rig } from '../../char/anim'
import { Player } from '../../input/input'
import { CameraRig } from '../../render/camera'

/** One object as it was: its keys, or none for a list, and what stood there. */
export interface Page { o: any; keys?: string[]; was: unknown[] }
/** Longer lists are tables that nobody changes, or poses that every picture makes anew. */
const LONG = 256
/** Names under which others hang on a body, or what the game itself keeps with it. */
const NOT = new Set(['g', 'body', 'parent', 'children', 'handlers', 'player', 'data', 'opts'])
const same = (a: unknown, b: unknown) => a === b || a !== a && b !== b
const own = (x: any): boolean => typeof x === 'object' && x !== null && !(x instanceof Entity || x instanceof Player || x instanceof CameraRig || x instanceof Rig || x instanceof Promise || x.isObject3D || x.isMaterial || x.isBufferGeometry || x.isTexture || x.raw !== undefined || x.nodeType !== undefined || x.length > LONG)

export class Memory {
  /** What pictures have changed by themselves is theirs, and never given back. */ private readonly looks = new WeakMap<object, Set<string> | true>()
  constructor(readonly g: Game, private readonly roots: object[]) {}
  /** Writes all of it down. */
  take(): Page[] {
    const out: Page[] = [], seen = new Set<object>([this.g]), todo = [...this.roots]
    for (let o: any; (o = todo.pop());) {
      if (seen.has(o)) continue; seen.add(o)
      if (Array.isArray(o) || ArrayBuffer.isView(o)) { const was = Array.from(o as unknown[]); out.push({ o, was }); if (Array.isArray(o)) for (const x of was) if (own(x)) todo.push(x as object) }
      else if (o instanceof Map || o instanceof Set) { const was = [...o]; out.push({ o, was }); if (o instanceof Map) for (const [, x] of was as [unknown, unknown][]) if (own(x)) todo.push(x as object) }
      else { const keys = Object.keys(o), was = keys.map((k) => o[k]); out.push({ o, keys, was }); for (let i = 0; i < keys.length; i++) if (!NOT.has(keys[i]) && own(was[i])) todo.push(was[i] as object) }
    } return out
  }
  /** Makes everything as it was then, but for what belongs to the picture. */
  give(pages: Page[]) {
    for (const { o, keys, was } of pages) {
      const L = this.looks.get(o); if (L === true) continue
      if (keys) { for (let i = 0; i < keys.length; i++) if (!same(o[keys[i]], was[i]) && !L?.has(keys[i])) o[keys[i]] = was[i]; for (const k of more(o, keys)) if (!L?.has(k)) delete o[k] }
      else if (o instanceof Map || o instanceof Set) { if (!alike(o, was)) { o.clear(); for (const x of was) if (o instanceof Map) o.set((x as [unknown, unknown])[0], (x as [unknown, unknown])[1]); else o.add(x) } }
      else { if (Array.isArray(o)) o.length = was.length; for (let i = 0; i < was.length; i++) o[i] = was[i] }
    }
  }
  /** A picture was drawn since that was written down: what is different now is its doing. */
  learn(pages: Page[]) {
    for (const { o, keys, was } of pages) {
      const L = this.looks.get(o); if (L === true) continue
      if (keys) { const mark = (k: string) => { let s = this.looks.get(o) as Set<string> | undefined; if (!s) this.looks.set(o, s = new Set()); s.add(k) }; for (let i = 0; i < keys.length; i++) if (!same(o[keys[i]], was[i])) mark(keys[i]); for (const k of more(o, keys)) mark(k) }
      else if (o instanceof Map || o instanceof Set ? !alike(o, was) : o.length !== was.length || was.some((x, i) => !same(o[i], x))) this.looks.set(o, true)
    }
  }
}
/** What it has by now that it did not have then. */
const more = (o: object, keys: string[]) => { const now = Object.keys(o); return now.length === keys.length ? [] : now.filter((k) => !keys.includes(k)) }
/** Does it hold the same things in the same order? */
function alike(o: Map<unknown, unknown> | Set<unknown>, was: unknown[]) {
  if (o.size !== was.length) return false; let i = 0; if (o instanceof Set) { for (const x of o) if (x !== was[i++]) return false; return true }
  for (const [k, x] of o) { const [k2, x2] = was[i++] as [unknown, unknown]; if (k !== k2 || !same(x, x2)) return false } return true
}
