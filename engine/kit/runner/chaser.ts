// Whoever comes after those who run: far behind and out of the picture, until somebody stumbles. It goes exactly where the one before it went, so it never runs through
// anything, and jumps where he jumped.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { fail } from '../../core/errors'
import { clamp, damp } from '../../core/math'
import { KINDS } from '../../char/creature-kinds'
import { figure } from '../figure'
import { going, takes, type Going } from './feet'
import { AIR, Legs, RUN } from './rules'
import type { RunnerGame, RunnerState } from './run'
import type { RunnerChaserOptions } from './setup'

export class Chaser {
  readonly e: Entity; private readonly going: Going; private readonly drop: () => void; private near = false; private s = -6; private over = 0
  constructor(readonly g: Game, readonly run: RunnerGame, readonly o: RunnerChaserOptions) {
    const { model } = o, tall = o.tall, kind = typeof model === 'string' ? model : (model as { kind?: string })?.kind, pos: [number, number, number] = [0, 0, 0]
    this.e = typeof kind === 'string' && kind in KINDS ? g.creature(model as never, { pos, tag: 'chaser', ...(tall ? { tall } : {}) }) : typeof model === 'string' && g.assets.meta('model', model)?.rig ? g.character(model, { pos, tag: 'chaser', ...(tall ? { tall } : {}) }) : figure(g, model, 'g.runner chaser', { pos, tag: 'chaser', tall })
    this.going = going(new Legs(), run.o.wings ? 'wings' : 'feet'); this.drop = takes(this.e, this.going); if (o.move) { const e = this.e as { play?: (move: string, o: object) => unknown }; if (!e.play) fail(`g.runner chaser: a model has no move "${o.move}".`, 'Creatures and people have moves. Leave move out, or move its parts in g.frame.'); e.play(o.move, { loop: true }) } this.s = run.all[0].s - this.gap(run.all[0]); this.lay(run.all[0], 0)
  }
  private get tall() { return (this.e as { height?: number }).height ?? this.o.tall ?? 1.5 }
  private gap(w: RunnerState) { const near = this.o.gap ?? 2.4; return near + (17 - near) * (1 - w.chased) }
  /** The one it is after: whoever it is nearest to, of those who still run. */
  private prey(): RunnerState { let best = this.run.all[0]; for (const w of this.run.all) if (w.alive && (!best.alive || w.chased > best.chased)) best = w; return best }
  tick(dt: number) {
    const w = this.prey(), want = w.s - this.gap(w); if (w.alive) { this.s = want; this.over = 0; this.leap = -1 } else { this.over += dt; if (w.end === 'caught') this.pounces(w, dt); else this.s = Math.min(w.end === 'finish' || w.end === 'fell' ? this.s : w.s - 1.9, this.s + 7 * dt) } this.lay(w, dt)
    const near = w.alive && w.chased > 0.55; if (near !== this.near) { this.near = near; if (near) { this.e.emit('near', w.who); const { cry } = this.e as { cry?: string }; if (cry) this.g.sfx(cry, { at: this.e, volume: 0.8 }) } }
  }
  /** Seconds since it leapt at him, below 0: it has not. */ private leap = -1; private from = 0
  /** It has him: a few steps, a leap, and it lands beside him so that the ground shakes. */
  private pounces(w: RunnerState, dt: number) {
    const e = this.e as Entity & { play?(move: string, o?: object): unknown; can?(move: string): boolean }, plays = (move: string, o?: object) => { if (e.can?.(move)) e.play!(move, o) }
    if (this.leap < 0) { this.s = Math.min(w.s - 1.8, this.s + 12 * dt); if (this.s > w.s - 1.9 || this.over > 0.5) { this.leap = 0; this.from = this.s; plays('way_pounce') } return }
    const was = this.leap; this.leap += dt; const u = clamp(this.leap / LEAP); this.s = this.from + (w.s - 0.25 - this.from) * u; if (was < LEAP && this.leap >= LEAP) { const { g } = this; g.shake(0.5, e); g.sfx('impact_soft', { at: e, volume: 0.9, pitch: 0.7 }); g.fx('land', e, { scale: 1 + this.tall * 0.4, sfx: false }); plays('laugh', { loop: true }) }
  }
  private lay(w: RunnerState, dt: number) {
    const { going: c, run } = this, { way } = run, at = c.at, x = at.x, y = at.y, z = at.z, k = (Math.floor(Math.max(0, this.s) * 2) & 255) * 2, d = w.legs.x > 0.5 ? -1 : 1, u = clamp(this.leap / LEAP), up = this.leap < 0 ? 0 : u < 1 ? Math.sin(u * Math.PI) * (0.5 + 0.35 * this.tall) : 'restyle' in this.e ? 0 : 0.12 * Math.abs(Math.sin(this.leap * 9)) /* a thing without a face hops for joy */
    // A little aside, or it would stand before him in the picture.
    const off = w.chased * d * (0.55 + 0.22 * this.tall), side = (this.s > 1 ? w.trace[k] : w.legs.x) + off, high = (this.s > 1 ? w.trace[k + 1] : run.o.wings ? w.legs.y : 0) + up, r = c.legs; r.x = dt ? damp(r.x, side, 14, dt) : side; const was = r.y; r.y = high; r.mode = high > 0.12 && !run.o.wings && Math.abs(high - was) > 0.004 ? AIR : RUN; r.vy = dt ? (high - was) / dt : 0; r.t = r.mode === AIR ? r.t + dt : 0; r.off = 1
    way.place(this.s, r.x, r.y + (this.o.y ?? 0) + (run.o.wings ? 0.4 - this.tall / 2 : 0), at); c.yaw = way.yaw(this.s) + d * 1.15 * u * u; if (dt > 0) { c.vel.set((at.x - x) / dt, (at.y - y) / dt, (at.z - z) / dt); if (c.vel.lengthSq() > 3600) c.vel.set(0, 0, 0) } c.v = Math.hypot(c.vel.x, c.vel.z); c.due = r.mode === AIR ? 0.2 : 0; c.brim = way.level(this.s) + Math.max(0, high); const g = way.rise(this.s), a = way.yaw(this.s); c.up.set(-Math.sin(a) * g, 1, -Math.cos(a) * g).normalize()
    // Far behind nobody sees it, and it need not be drawn.
    this.e.visible = w.chased > 0.12 || !w.alive || clamp(this.over) > 0
  }
  stop() { this.drop(); if (this.e.alive) this.e.remove() }
}
/** Seconds of its last leap. */ const LEAP = 0.38
