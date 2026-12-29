// Whoever comes after those who run: far behind and out of the picture, until somebody stumbles. It goes exactly where the one before it went, so it never runs through
// anything, and jumps where he jumped.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { fail } from '../../core/errors'
import { clamp, damp } from '../../core/math'
import { KINDS } from '../../char/creature-kinds'
import { figure } from '../figure'
import { takes, type Going } from './feet'
import { AIR, Legs, RUN } from './rules'
import type { RunnerGame, RunnerState } from './run'
import type { RunnerChaserOptions } from './setup'

export class Chaser {
  readonly e: Entity; private readonly going: Going; private readonly drop: () => void; private near = false; private s = -6; private over = 0
  constructor(readonly g: Game, readonly run: RunnerGame, readonly o: RunnerChaserOptions) {
    const { model } = o, tall = o.tall, kind = typeof model === 'string' ? model : (model as { kind?: string })?.kind, pos: [number, number, number] = [0, 0, 0]
    this.e = typeof kind === 'string' && kind in KINDS ? g.creature(model as never, { pos, tag: 'chaser', ...(tall ? { tall } : {}) }) : typeof model === 'string' && g.assets.meta('model', model)?.rig ? g.character(model, { pos, tag: 'chaser', ...(tall ? { tall } : {}) }) : figure(g, model, 'g.runner chaser', { pos, tag: 'chaser', tall })
    this.going = { at: new Vector3(), vel: new Vector3(), up: new Vector3(0, 1, 0), yaw: 0, turn: 0, legs: new Legs(), on: true, how: run.o.wings ? 'wings' : 'feet', tripped: 9, ended: 0, why: '', brim: 0, due: 0, leaps: 0, v: 0 }; this.drop = takes(this.e, this.going); if (o.move) { const e = this.e as { play?: (move: string, o: object) => unknown }; if (!e.play) fail(`g.runner chaser: a model has no move "${o.move}".`, 'Creatures and people have moves. Leave move out, or move its parts in g.frame.'); e.play(o.move, { loop: true }) } this.s = run.all[0].s - this.gap(run.all[0]); this.lay(run.all[0], 0)
  }
  private get tall() { return (this.e as { height?: number }).height ?? this.o.tall ?? 1.5 }
  private gap(w: RunnerState) { const near = this.o.gap ?? 2.4; return near + (17 - near) * (1 - w.chased) }
  /** The one it is after: whoever it is nearest to, of those who still run. */
  private prey(): RunnerState { let best = this.run.all[0]; for (const w of this.run.all) if (w.alive && (!best.alive || w.chased > best.chased)) best = w; return best }
  tick(dt: number) {
    const w = this.prey(), want = w.s - this.gap(w); if (w.alive) { this.s = want; this.over = 0 } else { this.over += dt; const to = w.end === 'caught' ? w.s - 1.1 : w.end === 'finish' || w.end === 'fell' ? this.s : w.s - 1.9; this.s = Math.min(to, this.s + Math.max(0, w.end === 'caught' ? 9 : 7) * dt) } this.lay(w, dt)
    const near = w.alive && w.chased > 0.55; if (near !== this.near) { this.near = near; if (near) { this.e.emit('near', w.who); const cry = this.e as { sound?: unknown; cry?: string }; if (cry.cry) this.g.sfx(cry.cry, { at: this.e, volume: 0.8 }) } }
  }
  private lay(w: RunnerState, dt: number) {
    const { going: c, run } = this, { way } = run, at = c.at, x = at.x, y = at.y, z = at.z, k = (Math.floor(Math.max(0, this.s) * 2) & 255) * 2, off = w.chased * (w.legs.x > 0.5 ? -1 : 1) * (0.55 + 0.22 * this.tall) /* a little aside, or it would stand before him in the picture */, side = (this.s > 1 ? w.trace[k] : w.legs.x) + off, up = this.s > 1 ? w.trace[k + 1] : run.o.wings ? w.legs.y : 0, r = c.legs; r.x = dt ? damp(r.x, side, 14, dt) : side; const was = r.y; r.y = up; r.mode = up > 0.12 && run.o.wings === false && Math.abs(up - was) > 0.004 ? AIR : RUN; r.vy = dt ? (up - was) / dt : 0; r.t = r.mode === AIR ? r.t + dt : 0; r.off = 1
    way.place(this.s, r.x, r.y + (this.o.y ?? 0) + (run.o.wings ? 0.4 - this.tall / 2 : 0), at); c.yaw = way.yaw(this.s); if (dt > 0) { c.vel.set((at.x - x) / dt, (at.y - y) / dt, (at.z - z) / dt); if (c.vel.lengthSq() > 3600) c.vel.set(0, 0, 0) } c.v = Math.hypot(c.vel.x, c.vel.z); c.due = r.mode === AIR ? 0.2 : 0; c.brim = way.level(this.s) + Math.max(0, up); const g = way.rise(this.s), a = way.yaw(this.s); c.up.set(-Math.sin(a) * g, 1, -Math.cos(a) * g).normalize()
    // Far behind nobody sees it, and it need not be drawn.
    this.e.visible = w.chased > 0.12 || !w.alive || clamp(this.over) > 0
  }
  stop() { this.drop(); if (this.e.alive) this.e.remove() }
}
