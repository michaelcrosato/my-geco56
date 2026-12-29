// What carries somebody down a way: skis, a tray, a board, skates, a raft, or a model of the game's own under his feet. It lies on the way as he goes, leans into bends,
// lifts its nose on a leap, and throws up snow or water behind it.
import { Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp, damp } from '../../core/math'
import { STANCES } from '../../char/motion/stances'
import type { Maker } from '../../render/sculpt'
import { figure } from '../figure'
import type { Palette } from './models'
import { AIR, DUCK } from './rules'
import type { RunnerGame, RunnerState } from './run'
import type { RunnerRide } from './setup'
import type { RunnerModel } from './stretch'

/** Metres that his feet, or his seat, are over the way, how he holds himself on it, and metres that it is wide. */
export const SEATS: Record<RunnerRide, { up: number; stance: string; wide: number }> = { skis: { up: 0.05, stance: 'way_ski', wide: 1.05 }, tray: { up: 0.1, stance: 'hill_slide', wide: 1.2 }, board: { up: 0.12, stance: 'way_board', wide: 1.05 }, raft: { up: 0.3, stance: 'way_raft', wide: 1.8 }, skates: { up: 0.09, stance: 'way_ski', wide: 1.05 } }
/** Up and down once in so many seconds. */ const wave = (t: number, seconds: number, late = 0) => Math.sin((t - late) / seconds * 2 * Math.PI)
const lean = (turn: number) => clamp(0.16 * turn, -0.5, 0.5), pace = (v: { x: number; z: number }) => Math.sqrt(v.x * v.x + v.z * v.z)
/** Poses that only a ride needs: they are added when the first one begins. */
export function poses() {
  if (STANCES.way_ski) return
  // Knees bent, over his skis, poles under his arms; the faster, the smaller he makes himself.
  STANCES.way_ski = (s, b, c) => {
    const t = c.body.t, k = Math.min(1, Math.max(0, (pace(c.vel) - 13) / 9)) * 0.8 + (c.tall < 0.9 ? 0.6 : 0), q = lean(c.turn), v = 0.012 * wave(t, 0.7) + 0.006 * wave(t, 0.23)
    s.hips(0, (-0.24 - 0.14 * k + v) * b.hip, -0.14 * b.hip).body(0.34 + 0.34 * k, 0, -0.8 * q).chest(0.24 + 0.22 * k, 0.25 * q, 0.3 * q).head(-0.36 - 0.42 * k, 0, 0.4 * q); s.footL(0.62 * b.wide, 0, 0.06 * b.hip + 0.2 * q * b.hip).soleL(0, 0).footR(-0.62 * b.wide, 0, 0.06 * b.hip - 0.2 * q * b.hip).soleR(0, 0).kneeL(0.05, 0, 1).kneeR(-0.05, 0, 1)
    s.armL(0.34, -0.5 + 0.25 * k + 0.4 * q, 0.62).elbowL(0.7, -0.8, -0.5).armR(-0.34, -0.5 + 0.25 * k - 0.4 * q, 0.62).elbowR(-0.7, -0.8, -0.5)
  }
  // Sideways on a board, low, the arms for balance.
  STANCES.way_board = (s, b, c) => {
    const t = c.body.t, q = lean(c.turn), v = wave(t, 0.9), low = c.tall < 0.9 ? 0.25 : 0; s.hips(0, (-0.24 - low + 0.015 * v) * b.hip, 0).body(0.16, -1.1, -0.9 * q).chest(0.2, -0.6, -0.3 * q).head(0.04, -0.15 - 0.3 * q); s.armL(0.86, 0.05 + 0.5 * q + 0.08 * v, 0.4).armR(-0.86, 0.1 - 0.5 * q - 0.08 * v, -0.3).elbowR(0, -1, -0.2).elbowL(0, -1, 0.2)
    s.footL(0, 0, 0.42 * b.hip).soleL(0, -0.95).kneeL(-0.6, 0, 1).footR(0, 0, -0.4 * b.hip).soleR(0, -1.3).kneeR(-1, 0, -0.35)
  }
  // On his knees, a paddle in both hands, dipped on the side to which he steers.
  STANCES.way_raft = (s, b, c) => {
    const t = c.body.t, q = clamp(c.turn * 0.5, -1, 1), p = wave(t, 0.85), r = 0.5 + 0.5 * wave(t, 0.85, 0.2), d = q >= 0 ? 1 : -1; s.hips(0, -0.5 * b.hip, -0.02 * b.hip).body(0.12 + 0.16 * r, 0.2 * d * p, -0.12 * q).chest(0.16 + 0.12 * r, 0.35 * d * p).head(-0.16, -0.3 * d * p); s.footL(0.9 * b.wide, 0.06 * b.hip, -0.42 * b.hip).soleL(1.2, 0).kneeL(0.4, -0.4, 1).footR(-0.9 * b.wide, 0.06 * b.hip, -0.42 * b.hip).soleR(1.2, 0).kneeR(-0.4, -0.4, 1)
    s.armL(0.35 + 0.25 * d, -0.35 + 0.25 * p, 0.6 - 0.2 * p).elbowL(0.8, -0.8, -0.2).armR(-0.35 + 0.25 * d, -0.35 - 0.25 * p, 0.6 + 0.2 * p).elbowR(-0.8, -0.8, -0.2)
  }
}
const DRAWN: Record<RunnerRide, (m: Maker, p: Palette) => void> = {
  skis: (m, p) => m.both(() => { m.paint(p.main, 'gloss'); m.loft([[-0.85, 0.075, 0.02, 0.012], [0.6, 0.085, 0.024, 0.012], [0.86, 0.075, 0.02, 0.05], [1.02, 0.03, 0.014, 0.14]], { square: 5 }).at(0.125, 0, 0); m.paint('#23262c', 'plastic'); m.box(0.09, 0.05, 0.3, 0.015).at(0.125, 0.04, -0.02); m.paint(p.metal, 'metal'); m.cylinder(0.009, 1.05, { sides: 6 }).turn(1.25, 0, 0.1).at(0.36, 0.66, -0.25); m.paint(p.accent, 'plastic'); m.cylinder(0.035, 0.012, { sides: 8 }).turn(1.25, 0, 0).at(0.32, 0.52, -0.68) }),
  tray: (m, p) => { m.paint(p.main, 'gloss'); m.lathe([[0, 0.02], [0.46, 0.02], [0.56, 0.1], [0.6, 0.11], [0.57, 0.13], [0.46, 0.045], [0, 0.045]], 30).scale(0.86, 1, 1.12); m.paint(p.second, 'gloss'); m.ring(0.36, 0.012).scale(0.86, 1, 1.12).at(0, 0.05, 0) },
  board: (m, p) => { m.paint(p.accent, 'gloss'); m.loft([[-0.78, 0.12, 0.02, 0.14], [-0.6, 0.27, 0.03, 0.06], [0, 0.25, 0.034, 0.045], [0.6, 0.27, 0.03, 0.06], [0.8, 0.12, 0.02, 0.15]], { square: 4 }); m.paint(p.main, 'paint'); m.loft([[-0.34, 0.2, 0.01, 0.064], [0.34, 0.2, 0.01, 0.064]], { square: 6 }); m.paint('#23262c', 'plastic'); for (const z of [-0.33, 0.33]) m.box(0.2, 0.05, 0.12, 0.02).at(0, 0.075, z) },
  skates: (m, p) => m.both(() => { m.paint(p.metal, 'metal'); m.box(0.012, 0.05, 0.32, 0.004).at(0.125, 0.025, 0.02); m.paint(p.main, 'paint'); m.box(0.08, 0.03, 0.28, 0.01).at(0.125, 0.065, 0) }),
  raft: (m, p) => { m.row(6, 0.27, (i) => { const r = 0.135, l = 2.5 + (i % 2) * 0.16; m.paint(p.bark, 'wood'); m.cylinder(r, l, { sides: 10 }).noise(0.014, 2).turn(Math.PI / 2, 0, 0); m.paint(p.wood, 'wood'); m.cylinder(r * 0.82, l + 0.02, { sides: 10 }).turn(Math.PI / 2, 0, 0) }).at(0, 0.13, 0); m.paint('#e6d3a4', 'cloth'); for (const z of [-0.8, 0.8]) m.row(6, 0.27, () => m.ring(0.15, 0.022).turn(Math.PI / 2, 0, 0)).at(0, 0.13, z); m.paint(p.bark, 'wood'); for (const z of [-0.85, 0.75]) m.cylinder(0.05, 1.7, { sides: 8 }).turn(0, 0, Math.PI / 2).at(0, 0.3, z); m.cylinder(0.035, 1.6, { sides: 7 }).at(-0.62, 1.05, -0.95); m.paint(p.main, 'cloth'); m.plate([[0, 0], [0.72, -0.2], [0, -0.42]], 0.02, 0).turn(0, Math.PI / 2, 0).at(-0.62, 1.82, -0.95) },
}
const _q = new Quaternion(), _y = new Quaternion(), _z = new Quaternion(), _p = new Vector3(), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0)

/** A ride under somebody. */
export class Ride {
  readonly ob = new Object3D(); private roll = 0; private nose = 0; private owed = 0
  constructor(readonly g: Game, readonly run: RunnerGame, readonly w: RunnerState, readonly kind: RunnerRide | RunnerModel, pal: Palette) {
    const own = typeof kind === 'string' && kind in DRAWN ? g.model((m) => DRAWN[kind as RunnerRide](m, pal)).copy() : undefined; if (own) this.ob.add(own); else { const e = figure(g, kind as never, 'g.runner ride'), o = e._ob; e.body?.remove(); o.removeFromParent(); o.position.set(0, 0, 0); this.ob.add(o) } this.ob.matrixAutoUpdate = false; this.ob.traverse((o) => { o.castShadow = true }); g.scene.add(this.ob)
  }
  frame(dt: number) {
    const { w, ob, g, run } = this, { who, legs: r, going: go } = w, at = who.drawnAt, water = run.o.style.water, t = g.time + g.alpha / 60, k = clamp(go.turn / 2.4, -1, 1); this.roll = damp(this.roll, k * (water ? 0.16 : 0.4), 7, dt); this.nose = damp(this.nose, r.mode === AIR ? clamp(-r.vy * 0.035, -0.32, 0.3) : 0, 8, dt)
    _q.setFromUnitVectors(Y, go.up).multiply(_y.setFromAxisAngle(Y, go.yaw)).multiply(_z.setFromAxisAngle(Z, -this.roll + (water ? Math.sin(t * 1.7) * 0.035 : 0))).multiply(_y.setFromAxisAngle(X, this.nose + (water ? Math.sin(t * 2.3 + 1) * 0.03 : 0))); ob.matrix.compose(_p.set(at.x, at.y - w.lift, at.z), _q, _s); ob.matrixWorldNeedsUpdate = true; ob.visible = who.visible
    // Snow or water that it throws up: more in bends, and while he brakes.
    if (r.mode === AIR || !(w.speed > 4) || go.ended > 0) return; this.owed += dt * w.speed * (0.3 + Math.abs(k) * 1.5 + (r.mode === DUCK ? 0.4 : 0)); while (this.owed > 1) { this.owed--; g.fx(water ? 'drip' : 'skate', _p.set(at.x, at.y - w.lift + 0.05, at.z), { scale: water ? 1.5 : 1.1, sfx: false }) }
  }
  dispose() { this.ob.removeFromParent() }
}
const _s = new Vector3(1, 1, 1)
