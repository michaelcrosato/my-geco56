// Sounds are worked out beside the game, in a thread of its own, where the browser lets a page have one: the motors of a race alone take two seconds of a fast processor.
import type { Game } from '../game'
import type { Order } from './makers'

let thread: Worker | null | undefined, last = 0, heard = false; const waits = new Map<number, (got?: any) => void>()
/** There is none, or none any more: whoever waits has to do it here. */
const without = () => { thread?.terminate(); thread = null; const all = [...waits.values()]; waits.clear(); for (const f of all) f() }
async function open(g: Game) {
  thread = null; const code = await g.assets.bytes('data', 'thread').catch(() => undefined); if (!code) return
  try {
    const url = URL.createObjectURL(new Blob([code as any], { type: 'text/javascript' })), w = new Worker(url); w.onerror = (e) => { e.preventDefault(); without() }
    w.onmessage = ({ data: [id, got] }) => { if (!heard) { heard = true; URL.revokeObjectURL(url) } const f = waits.get(id); waits.delete(id); f?.(got) }; thread = w
  } catch { /* the page around the game forbids it */ }
}
/** Hands an order to the thread. `done` gets what came out of it, or nothing if it has to be made here after all. False: there is no thread, or not yet. */
export function aside(g: Game, order: Order, done: (got?: any) => void): boolean {
  if (thread === undefined) void open(g); if (!thread) return false; const id = ++last
  try { thread.postMessage([id, order]) } catch { return false /* something in it cannot be sent */ }
  waits.set(id, done); if (!heard) setTimeout(() => { if (!heard) without() }, 4000) /* some pages swallow a thread without a word */; return true
}
