// What takes long is worked out beside the game, where the browser lets a page have threads: one makes sounds, for the motors of a race alone take two seconds of a fast processor, and one makes simpler shapes. How open the corners of models are, and what the bodies of creatures and of people of the game's own look like, is found out by whoever has less to do. While a game is being opened neither has anything to do yet, and both unpack its pictures.
import type { Game } from '../game'

type What = 'sound' | 'shape' | 'open' | 'body' | 'flesh' | 'land' | 'picture' | 'block' | 'bytes'
/** How long each takes, roughly: a sound may take a second. */ const MUCH: Record<What, number> = { sound: 100, shape: 10, open: 1, body: 5, flesh: 20, land: 4, picture: 1, block: 2, bytes: 1 }
interface Hand { thread?: Worker; /** It was started, and has not said a word yet. */ soon?: boolean; waits: Map<number, { what: What; done(got?: any): void }> }
const hands: Record<'sound' | 'shape', Hand> = { sound: { waits: new Map() }, shape: { waits: new Map() } }; let last = 0, early = true, come = () => {}
/** Resolves as soon as the first is there; never, if there will be none. */ export const here = new Promise<void>((r) => { come = r })
/** There is none, or none any more: whoever waits has to do it here. */
const without = (h: Hand) => { h.thread?.terminate(); h.thread = undefined; h.soon = false; const all = [...h.waits.values()]; h.waits.clear(); for (const w of all) w.done() }
const load = (h: Hand) => { let n = 0; for (const { what } of h.waits.values()) n += MUCH[what]; return n }
/** Whose work it is. now: somebody waits for it, so whoever has less to do takes it. */
const handOf = (what: What, now = false): Hand => { const { sound, shape } = hands; return what === 'sound' && !now || (now || what === 'open' || what === 'body' || what === 'flesh' || what === 'land' || what === 'block' || what === 'bytes' || what === 'picture' && early) && sound.thread && (!shape.thread || load(sound) < load(shape)) ? sound : shape }
/** Starts them. In tools everything is made step by step, so nobody needs them. */
export async function open(g: Game) {
  if (g.tool.hold) return g.assets.skip('data:thread'); const all = Object.values(hands); for (const h of all) h.soon = true
  try {
    const url = URL.createObjectURL(new Blob([await g.assets.bytes('data', 'thread') as any], { type: 'text/javascript' })); let there = 0
    for (const h of all) {
      const w = new Worker(url); w.onerror = (e) => { e.preventDefault(); without(h) }
      w.onmessage = ({ data: [id, got] }) => { if (!id) { h.thread = w; come(); if (++there === all.length) URL.revokeObjectURL(url); return } /* it says that it is there: some pages swallow a thread without a word */ const one = h.waits.get(id); h.waits.delete(id); one?.done(got) }
    }
  } catch { for (const h of all) if (!h.thread) h.soon = false /* the page around the game forbids it */ }
}
/** All is unpacked: from now on nobody waits for a picture where sounds are made. */
export const unpacked = () => { early = false }
/** Is somebody there for it? 'soon': it was started, but nobody has heard of it yet, and perhaps never will. */
export const helped = (what: What): boolean | 'soon' => { const h = handOf(what); return !!h.thread || !!h.soon && 'soon' }
/** Hands an order to its thread. `done` gets what came out of it, or nothing if it has to be made here after all. False: there is no thread, or not yet. give: lists that the page has no use for any more, which go over without being copied. */
export function aside(what: What, order: unknown, done: (got?: any) => void, give: Transferable[] = [], now = false): boolean {
  const h = handOf(what, now); if (!h.thread) return false; const id = ++last
  try { h.thread.postMessage([id, what, order], give) } catch { return false /* something in it cannot be sent */ }
  h.waits.set(id, { what, done }); return true
}
/** Lets go of an unpacked picture. To give its memory back takes half a millisecond, which a thread has. */
export function spent(b: ImageBitmap) { const { thread } = hands.shape; if (thread) try { thread.postMessage([0, 'spent', b], [b]); return } catch { /* then here */ } b.close() }
