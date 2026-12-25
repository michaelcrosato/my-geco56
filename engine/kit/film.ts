// A recording shown as a film: solid copies go their way again, seen by cameras that change every few seconds. Whoever was recorded waits out of sight meanwhile.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { STEP } from '../core/time'
import { clamp, toVec } from '../core/math'
import { Lens, type ClipView } from '../play/shots'
import type { Recording } from './record'
import type { ReplayOptions } from './replay'
import { Shade } from './shade'

/** Cameras of a film, in turn: mostly from a spot that they pass. */
const CUTS: [ClipView, number][] = [['stand', 5], ['low', 3.6], ['stand', 5], ['high', 4.4], ['side', 3.8], ['stand', 5], ['behind', 3.6], ['turn', 4.6]]
const NAMED: Record<string, ClipView> = { low: 'side', high: 'high', front: 'front' }

export class Film {
  private shades: Shade[]; private lens: Lens; private at: number; private from: number; private to: number; private last: number; private left = 0; private n = 0
  constructor(readonly g: Game, readonly runs: Recording[], readonly o: ReplayOptions) {
    const like = o.like === undefined ? [] : Array.isArray(o.like) ? o.like : [o.like]; this.to = Math.max(...runs.map((r) => r.seconds)) - Math.max(0, o.cut ?? 0); this.from = this.at = this.last = Math.max(0, Math.min(...runs.map((r) => r.start)), o.seconds ? this.to - o.seconds : 0); if (!(this.to > this.from)) fail('g.replay(): there is nothing in this recording yet.', 'It grows while g.record(…) is on. Show it when the run is over.')
    this.shades = runs.map((r, i) => new Shade(g, r, { like: like[i] ?? like.at(-1), color: false, time: () => this.last + (this.at - this.last) * g.alpha })); this.lens = new Lens(g)
  }
  /** One step of the rules. False when it has come to its end; behind a panel that ends the game it begins again. */
  tick(): boolean { this.last = this.at; this.at += STEP * clamp(this.o.slow ?? 1, 0.05, 4); if (this.at < this.to) return true; if (!this.g.over) return false; this.at = this.last = this.from; this.left = 0; return true }
  /** Once a picture, before the cameras move. */
  frame(dt: number) {
    for (const s of this.shades) s.frame(dt); if ((this.left -= dt) > 0) return; const cam = this.o.camera ?? 'film', { g } = this, who = this.shades.filter((s) => s.visible), of = (who[this.n % 3 === 2 ? 1 : 0] ?? who[0] ?? this.shades[0]) as unknown as Entity
    if (typeof cam === 'string') { if (cam !== 'film' && !NAMED[cam]) fail(`g.replay: camera is "${cam}".`, "Use 'film', 'low', 'high', 'front' or a place."); const [view, seconds] = cam === 'film' ? CUTS[this.n++ % CUTS.length] : [NAMED[cam], 1e9] as const; this.left = seconds; this.lens.cut(view, of); return }
    this.left = 1e9; const seat = toVec(cam, new Vector3(), (x, z) => g.groundAt(x, z), 'g.replay → camera'); g.render.whole = g.render.rigs.length > 1; g.render.rigs[0].director = (c, aim) => { c.position.copy(seat); aim.copy(of._ob.position).y += 0.6; return clamp(700 / Math.max(6, seat.distanceTo(aim)), 14, 58) }
  }
  stop() { for (const s of this.shades) s.remove(); this.lens.cut('play'); this.g.render.whole = false }
}
