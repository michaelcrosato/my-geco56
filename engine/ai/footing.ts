// What the ground holds in store: where there is something to stand on and how long it will be there, what sweeps over it, what blows. Floors of pieces and the dangers of an arena
// sign up here and answer for themselves. Computer players ask, and so do rescues and whatever falls from the sky. It is all part of the rules: steps only, the same on every machine.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'

/** A floor that can say what will become of it. */
export interface Ground extends Entity {
  /** Metres from its middle to the edge. */ r: number
  /** Height of its lowest storey. */ readonly lowest: number
  /** Is it there, at this height, and will it still be in so many seconds? */ firm(x: number, y: number, z: number, soon: number): boolean
  /** There now, and not any more in so many seconds, for whoever is there then? */ goes(x: number, y: number, z: number, soon: number): boolean
  /** A place on it near by that stays. */ refuge(at: Vector3 | Entity, soon?: number, care?: number, bad?: (x: number, z: number) => boolean): Vector3
  /** Whole again, at once. */ mend(): void
}
/** Something that comes at whoever stands there. */
export interface Threat {
  readonly alive: boolean
  /** Will a body as wide as r be struck at this place within so many seconds, if it stays? For what one has to keep out of. */ hot?(x: number, y: number, z: number, r: number, soon: number): boolean
  /** Seconds until something low comes through here, over which one has to jump. Infinity: never. */ sweep?(x: number, y: number, z: number, r: number): number
  /** Seconds until something passes overhead that strikes whoever is in the air there just then. Infinity: never. */ above?(x: number, y: number, z: number, r: number): number
  /** The way it comes from, seen from there: who jumps towards it is over it sooner. */ against?(x: number, z: number): { x: number; z: number }
  /** Carries along whoever is here now, in metres per second. */ carries?(x: number, y: number, z: number): { x: number; z: number } | undefined
  /** Pushes whoever stands here, in metres per second squared. */ wind?(x: number, y: number, z: number): { x: number; z: number } | undefined
  /** Back to its beginning, for another round. */ mend?(): void
}
const WAYS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((k) => k * Math.PI / 6)
export class Footing {
  readonly floors: Ground[] = []; readonly perils: Threat[] = []
  /** Does play go on? A match says no while it counts down and after a round: then nothing falls and nobody is struck. */ live: () => boolean = () => true
  /** Seconds of play in this round. */ time = 0
  constructor(readonly g: Game) {}
  tick(dt: number) { if (this.live()) this.time += dt; this.tidy() }
  /** Whatever was removed counts no longer. */
  private tidy() { for (const l of [this.floors, this.perils] as { alive: boolean }[][]) for (let i = l.length - 1; i >= 0; i--) if (!l[i].alive) l.splice(i, 1) }
  /** A new round: everything as it was at first. */
  mend() { this.tidy(); this.time = 0; for (const f of this.floors) f.mend(); for (const p of this.perils) p.mend?.() }
  /** The floor of pieces whose middle is nearest. */
  nearest(at: Vector3) { let best: Ground | undefined, d = Infinity; for (const f of this.floors) { const q = f.pos.distanceToSquared(at); if (q < d) { d = q; best = f } } return best }
  /** Is there something to stand on, a step up or down included, and will it be there in so many seconds? */
  firm(x: number, y: number, z: number, soon = 0, who?: Entity): boolean {
    const h = this.g.physics.ground(x, z, y + 1, who); if (!h || h.y < y - 2.2) return false; const f = h.entity && this.floors.find((q) => q === h.entity); return !f || f.firm(x, h.y, z, soon)
  }
  /** Will whoever stays here be struck soon? */
  hot(x: number, y: number, z: number, r: number, soon: number) { for (const p of this.perils) if (p.hot?.(x, y, z, r, soon)) return true; return false }
  /** Seconds until one has to be in the air here. */
  sweep(x: number, y: number, z: number, r: number) { let s = Infinity; this.next = undefined; for (const p of this.perils) if (p.sweep) { const t = p.sweep(x, y, z, r); if (t < s) { s = t; this.next = p } } return s }
  /** What that is. */ next?: Threat
  /** Seconds until one had better not be in the air here. */
  above(x: number, y: number, z: number, r: number) { let s = Infinity; for (const p of this.perils) if (p.above) s = Math.min(s, p.above(x, y, z, r)); return s }
  /** What blows here. */
  wind(x: number, y: number, z: number, out: Vector3) { out.set(0, 0, 0); for (const p of this.perils) { const w = p.wind?.(x, y, z); if (w) { out.x += w.x; out.z += w.z } } return out }
  /** Both at once: firm, and nothing about to land there. */
  safe(x: number, y: number, z: number, r: number, soon: number, who?: Entity) { return this.firm(x, y, z, soon, who) && !this.hot(x, y, z, r, soon) }
  /** A safe place near by to run to: on a floor of pieces one with others round it, the more care the more; elsewhere what is found by looking round in wider and wider circles, first towards mid. */
  refuge(e: Entity, r: number, mid: { x: number; z: number }, soon = 1.4, care = 1): Vector3 {
    const { x, y, z } = e.pos, f = this.nearest(e.pos); if (f && Math.hypot(x - f.pos.x, z - f.pos.z) < f.r + 5) return f.refuge(e, soon, care, (X, Z) => this.hot(X, y, Z, r, soon))
    const a0 = Math.atan2(mid.x - x, mid.z - z); for (const d of [0, 1.1, 2, 3, 4.2, 5.6, 7.2, 9]) for (const w of d ? WAYS : [0]) { const s = Math.sin(a0 + w), c = Math.cos(a0 + w), X = x + s * d, Z = z + c * d; if (this.safe(X, y, Z, r, soon, e) && this.firm(X + s * 0.6, y, Z + c * 0.6, 0.6, e)) return new Vector3(X, y, Z) } return new Vector3(mid.x, y, mid.z)
  }
}
const all = new WeakMap<Game, Footing>()
export const footingOf = (g: Game): Footing => { let f = all.get(g); if (!f) all.set(g, f = new Footing(g)); return f }
export const forgetFooting = (g: Game) => { all.delete(g) }
