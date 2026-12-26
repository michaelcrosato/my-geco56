// All sounds that are worked out from numbers, as orders: the name of a maker and plain data for it.
// So an order can be carried out in small slices beside the game or in a thread of its own (thread.ts), and the same comes out.
import { cook, polish, reverberate, type RecipeOptions } from './dsp'
import type { RoomKind } from './mixer'
import { motorLoops } from './motors'

// seconds of echo, size, loudness, how dull, extra slaps [seconds, loudness]
export const ROOMS: Record<Exclude<RoomKind, 'auto'>, [number, number, number, number, [number, number][]] | null> = {
  none: null, room: [0.45, 0.6, 0.16, 0.45, []], hall: [1.7, 1.5, 0.24, 0.35, [[0.031, 0.4]]], cathedral: [4.2, 2.4, 0.34, 0.3, [[0.06, 0.4]]], tunnel: [1.5, 1, 0.34, 0.3, [[0.045, 0.6], [0.09, 0.4]]],
  cave: [2.4, 1.9, 0.34, 0.5, [[0.085, 0.5], [0.19, 0.35], [0.31, 0.2]]], outdoor: [0.9, 2.6, 0.07, 0.6, [[0.13, 0.7], [0.27, 0.4], [0.41, 0.2]]],
}
/** The echo of a room, as samples. */
function* impulse(kind: Exclude<RoomKind, 'auto' | 'none'>, sr: number, longest = 9): Generator<void, Float32Array[]> {
  const [t, size, , damp, slaps] = ROOMS[kind]!, seconds = Math.min(longest, t), x = new Float32Array(Math.round(sr * (0.01 + (slaps.at(-1)?.[0] ?? 0)))); x[0] = 1
  slaps.forEach(([at, g]) => { const i = Math.round(at * sr); for (let k = 0; k < 24; k++) if (i + k * 7 < x.length) x[i + k * 7] += g * (k & 1 ? -1 : 1) * Math.exp(-k / 7) * 0.5 })
  const out = yield* reverberate([x, x], sr, seconds, size, 1, damp, 0); let e = 0; for (const c of out) for (let i = 0; i < c.length; i++) e += c[i] * c[i]
  const g = 1 / Math.sqrt(e / 2 + 1e-9); for (const c of out) { for (let i = 0; i < c.length; i++) c[i] *= g; const f = Math.round(c.length * 0.1); for (let i = 0; i < f; i++) c[c.length - 1 - i] *= i / f } return out
}
/** Makes the end of a held stretch flow into its beginning. */
function round(ch: Float32Array[], sr: number, [a, b]: [number, number]) {
  const e = Math.min(ch[0].length - 1, Math.round(b * sr)), n = e - Math.round(a * sr), f = Math.min(Math.round(0.35 * sr), n >> 1, e - n)
  for (const x of ch) for (let i = 0; i < f; i++) { const t = (i + 1) / f, k = e - f + i; x[k] = x[k] * Math.cos(t * Math.PI / 2) + x[k - n] * Math.sin(t * Math.PI / 2) }
}
/** A recipe at a loudness. hold: the stretch that goes round while a note is held. */
function* recipe(r: RecipeOptions, sr: number, seed: number, level: number, loops = false, hold?: [number, number]): Generator<void, Float32Array[]> { const s = yield* polish(yield* cook(r, sr, seed), sr, level, loops); if (hold) { yield; round(s, sr, hold) } return s }

export const MAKERS = { recipe, room: impulse, motor: motorLoops }
type Maker = keyof typeof MAKERS
export type Order<K extends Maker = Maker> = [K, ...Parameters<typeof MAKERS[K]>]
/** What comes out of an order. */
export type Made<K extends Maker> = ReturnType<typeof MAKERS[K]> extends Generator<void, infer T> ? T : never
/** Carries an order out, slice by slice. */
export const make = ([name, ...given]: Order): Generator<void, any> => (MAKERS[name] as (...a: any[]) => Generator<void, any>)(...given)
