// What goes on another day. A kit says under a name what it holds, in plain values, and takes it back when a game goes on:
// for g.days, which keeps all of it by itself, for checkpoints, and for whoever keeps a bag under a name of its own.
import type { Game } from '../game'

export interface Kept { /** Plain values: numbers, words, lists, objects. */ get(): unknown; /** What get() gave once; undefined where there was nothing. */ set(was: any): void; /** Takes it back when somebody tries again in the same world, too, where doors stay open and bags stay full; undefined where there was nothing yet. */ again?(was: any): void }
export class Keeps {
  private readonly parts = new Map<string, Kept>()
  /** The second one of a name is name2 and so on: the same in every round that is built alike. Gives what takes it away again. */
  put(name: string, part: Kept): () => void { let id = name; for (let i = 2; this.parts.has(id); i++) id = name + i; this.parts.set(id, part); return () => { if (this.parts.get(id) === part) this.parts.delete(id) } }
  all(): Record<string, unknown> { return Object.fromEntries([...this.parts].map(([k, p]) => [k, p.get()])) }
  /** In the order in which they were made. all: a copy, for they keep what they get. */
  give(all: Record<string, unknown>) { for (const [k, p] of [...this.parts]) p.set(all[k]) }
  /** The same for what goes back in the same world. */
  again(all: Record<string, unknown>) { for (const [k, p] of [...this.parts]) p.again?.(all[k]) }
}
const known = new WeakMap<Game, Keeps>()
export const keepsOf = (g: Game): Keeps => { let k = known.get(g); if (!k) known.set(g, k = new Keeps()); return k }
/** Another scene, other things. */
export const noKeeps = (g: Game) => { known.delete(g) }
