// What takes long is worked out beside the game, where the browser lets a page have threads: one makes sounds, for the motors of a race alone take two seconds of a fast processor, and one makes simpler shapes.
import type { Game } from '../game'

type What = 'sound' | 'shape'
interface Hand { thread?: Worker; /** It was started, and has not said a word yet. */ soon?: boolean; waits: Map<number, (got?: any) => void> }
const hands: Record<What, Hand> = { sound: { waits: new Map() }, shape: { waits: new Map() } }; let last = 0
/** There is none, or none any more: whoever waits has to do it here. */
const without = (h: Hand) => { h.thread?.terminate(); h.thread = undefined; h.soon = false; const all = [...h.waits.values()]; h.waits.clear(); for (const f of all) f() }
/** Starts them. In tools everything is made step by step, so nobody needs them. */
export async function open(g: Game) {
  if (g.tool.hold) return g.assets.skip('data:thread'); const all = Object.values(hands); for (const h of all) h.soon = true
  try {
    const url = URL.createObjectURL(new Blob([await g.assets.bytes('data', 'thread') as any], { type: 'text/javascript' })); let there = 0
    for (const h of all) {
      const w = new Worker(url); w.onerror = (e) => { e.preventDefault(); without(h) }
      w.onmessage = ({ data: [id, got] }) => { if (!id) { h.thread = w; if (++there === all.length) URL.revokeObjectURL(url); return } /* it says that it is there: some pages swallow a thread without a word */ const f = h.waits.get(id); h.waits.delete(id); f?.(got) }
    }
  } catch { for (const h of all) if (!h.thread) h.soon = false /* the page around the game forbids it */ }
}
/** Is somebody there for it? 'soon': it was started, but nobody has heard of it yet, and perhaps never will. */
export const helped = (what: What): boolean | 'soon' => !!hands[what].thread || !!hands[what].soon && 'soon'
/** Hands an order to its thread. `done` gets what came out of it, or nothing if it has to be made here after all. False: there is no thread, or not yet. give: lists that the page has no use for any more, which go over without being copied. */
export function aside(what: What, order: unknown, done: (got?: any) => void, give: Transferable[] = []): boolean {
  const h = hands[what]; if (!h.thread) return false; const id = ++last
  try { h.thread.postMessage([id, what, order], give) } catch { return false /* something in it cannot be sent */ }
  h.waits.set(id, done); return true
}
