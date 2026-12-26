// Sounds are worked out beside the game, in a thread of its own, where the browser lets a page have one: the motors of a race alone take two seconds of a fast processor.
import type { Game } from '../game'
import type { Order } from './makers'

let thread: Worker | undefined, last = 0; const waits = new Map<number, (got?: any) => void>()
/** There is none, or none any more: whoever waits has to do it here. */
const without = () => { thread?.terminate(); thread = undefined; const all = [...waits.values()]; waits.clear(); for (const f of all) f() }
/** Starts it. In tools everything is made step by step, so nobody needs it. */
export async function open(g: Game) {
  if (g.tool.hold) return g.assets.skip('data:thread'); const code = await g.assets.bytes('data', 'thread').catch(() => undefined); if (!code) return
  try {
    const url = URL.createObjectURL(new Blob([code as any], { type: 'text/javascript' })), w = new Worker(url); w.onerror = (e) => { e.preventDefault(); without() }
    w.onmessage = ({ data: [id, got] }) => { if (!id) { thread = w; URL.revokeObjectURL(url); return } /* it says that it is there: some pages swallow a thread without a word */ const f = waits.get(id); waits.delete(id); f?.(got) }
  } catch { /* the page around the game forbids it */ }
}
/** Hands an order to the thread. `done` gets what came out of it, or nothing if it has to be made here after all. False: there is no thread, or not yet. */
export function aside(order: Order, done: (got?: any) => void): boolean {
  if (!thread) return false; const id = ++last
  try { thread.postMessage([id, order]) } catch { return false /* something in it cannot be sent */ }
  waits.set(id, done); return true
}
