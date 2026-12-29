// What carries somebody down a way: skis, a tray, a board, skates, a raft, or a model of the game's own under his feet. It lies on the way as he goes, leans into bends,
// lifts its nose on a leap, and throws up snow or water behind it.
import { Color, Object3D, Quaternion, Vector3, type Material } from 'three'
import type { Game } from '../../game'
import { clamp, damp } from '../../core/math'
import type { Maker } from '../../render/sculpt'
import { figure } from '../figure'
import { Marks } from '../garage/fx'
import type { FxRecipeOptions } from '../../fx/recipe'
import type { Palette } from './models'
import { AIR, DUCK } from './rules'
import type { RunnerGame, RunnerState } from './run'
import type { RunnerRide } from './setup'
import type { RunnerModel } from './stretch'

/** Metres that his feet, or his seat, are over the way, how he holds himself on it, and metres that it is wide. cuts: the lines that it leaves in snow and sand, so far from its middle, so wide, so deep. */
export const SEATS: Record<RunnerRide, { up: number; stance: string; wide: number; cuts?: [at: number[], wide: number, deep: number] }> = { skis: { up: 0.05, stance: 'way_ski', wide: 1.05, cuts: [[-0.125, 0.125], 0.1, 0.8] }, tray: { up: 0.1, stance: 'hill_slide', wide: 1.2, cuts: [[0], 0.86, 0.45] }, board: { up: 0.12, stance: 'way_board', wide: 1.05, cuts: [[0], 0.26, 0.7] }, raft: { up: 0.3, stance: 'way_raft', wide: 1.8 }, skates: { up: 0.09, stance: 'way_ski', wide: 1.05, cuts: [[-0.125, 0.125], 0.03, 0.7] } }
/** Ground in which something is left behind. */ const SOFT = new Set(['snow', 'sand', 'dirt', 'mud', 'gravel'])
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
  readonly ob = new Object3D(); private roll = 0; private nose = 0; private owed = 0; private readonly marks?: Marks; private readonly tone = new Color(); private readonly lines: { l: Vector3; r: Vector3; on: boolean }[] = []
  constructor(readonly g: Game, readonly run: RunnerGame, readonly w: RunnerState, readonly kind: RunnerRide | RunnerModel, pal: Palette) {
    const own = typeof kind === 'string' && kind in DRAWN ? g.model((m) => DRAWN[kind as RunnerRide](m, pal)).copy() : undefined; if (own) this.ob.add(own); else { const e = figure(g, kind as never, 'g.runner ride'), o = e._ob; e.body?.remove(); o.removeFromParent(); o.position.set(0, 0, 0); this.ob.add(o) } this.ob.matrixAutoUpdate = false; this.ob.traverse((o) => { o.castShadow = true }); g.scene.add(this.ob)
    const { style } = run.o, seat = SEATS[kind as RunnerRide]; if (!g.fx.names().includes('carve')) g.fx.define('carve', CARVE); if (seat?.cuts && SOFT.has(style.surface ?? '')) { this.marks = new Marks(260); this.tone.set(style.colors?.[0] ?? '#c3d6ec').multiplyScalar(0.62); for (const _ of seat.cuts[0]) this.lines.push({ l: new Vector3(), r: new Vector3(), on: false }); g.scene.add(this.marks.mesh) }
  }
  frame(dt: number) {
    const { w, ob, g, run } = this, { who, legs: r, going: go } = w, at = who.drawnAt, water = run.o.style.water, t = g.time + g.alpha / 60, k = clamp(go.turn / 2.4, -1, 1); this.roll = damp(this.roll, k * (water ? 0.16 : 0.4), 7, dt); this.nose = damp(this.nose, r.mode === AIR ? clamp(-r.vy * 0.035, -0.32, 0.3) : 0, 8, dt)
    _q.setFromUnitVectors(Y, go.up).multiply(_y.setFromAxisAngle(Y, go.yaw)).multiply(_z.setFromAxisAngle(Z, -this.roll + (water ? Math.sin(t * 1.7) * 0.035 : 0))).multiply(_y.setFromAxisAngle(X, this.nose + (water ? Math.sin(t * 2.3 + 1) * 0.03 : 0))); ob.matrix.compose(_p.set(at.x, at.y - w.lift, at.z), _q, _s); ob.matrixWorldNeedsUpdate = true; ob.visible = who.visible
    this.cuts(at, r.mode !== AIR && go.on && go.ended <= 0)
    // Snow or water that it throws up: more in bends, and there it flies off to the outer side.
    if (r.mode === AIR || !(w.speed > 4) || go.ended > 0) return; const steep = Math.abs(k); if (!water && steep > 0.16 && (this.fan -= dt) < 0) { this.fan = 0.035; const d = Math.sign(k), sin = Math.sin(go.yaw), cos = Math.cos(go.yaw); g.fx('carve', _p.set(at.x - cos * d * 0.2, at.y - w.lift + 0.06, at.z + sin * d * 0.2), { dir: _d.set(-cos * d * 0.9 + sin * 0.35, 0.55, sin * d * 0.9 + cos * 0.35), scale: 0.7 + steep * 0.9, amount: 0.5 + steep * 0.6, color: this.powder, sfx: false }) } this.owed += dt * w.speed * (0.3 + Math.abs(k) * 1.5 + (r.mode === DUCK ? 0.4 : 0)); while (this.owed > 1) { this.owed--; g.fx(water ? 'drip' : 'skate', _p.set(at.x, at.y - w.lift + 0.05, at.z), { scale: water ? 1.5 : 1.1, sfx: false }) }
  }
  private fan = 0; private get powder() { return this.run.o.style.surface === 'snow' ? '#f4faff' : this.run.o.style.colors?.[1] ?? '#d9c7a0' }
  /** Draws its lines on, as long as it is on the ground. */
  private cuts(at: Vector3, down: boolean) {
    const { marks, w, lines, g } = this; if (!marks) return; const [off, wide, deep] = SEATS[this.kind as RunnerRide].cuts!, yaw = w.going.yaw, x = -Math.cos(yaw), z = Math.sin(yaw), y = at.y - w.lift + 0.015; lines.forEach((q, i) => {
      if (!down) { q.on = false; return } const a = off[i] - wide / 2, b = off[i] + wide / 2; _l.set(at.x + x * a, y, at.z + z * a); _r.set(at.x + x * b, y, at.z + z * b); const far = _l.distanceTo(q.l); if (q.on && far < 0.3) return; if (q.on && far < 3) marks.add(q.l, q.r, _l, _r, deep, deep, this.tone, g.time); q.l.copy(_l); q.r.copy(_r); q.on = true
    }); marks.flush()
  }
  dispose() { this.ob.removeFromParent(); if (this.marks) { const { mesh } = this.marks; mesh.removeFromParent(); mesh.geometry.dispose(); (mesh.material as Material).dispose() } }
}
/** Powder that flies off in a bend: a fan of it, and crumbs that fall sooner. */
const CARVE: FxRecipeOptions = { color: '#f4faff', dir: [0, 0.5, 1], where: 'feet', layers: [{ sprite: 'puff', count: 5, shape: 'disc', r: 0.12, go: 'dir', spread: 0.5, speed: [1.5, 6], drag: 2.4, gravity: 5, life: [0.25, 0.65], size: [0.06, 0.34], alpha: [0.7, 0], wear: [0.05, 0.7] }, { sprite: 'dot', count: 10, shape: 'disc', r: 0.1, go: 'dir', spread: 0.55, speed: [2.5, 8], gravity: 12, life: [0.3, 0.65], size: [0.035, 0.018], alpha: [1, 0.3] }] }
const _d = new Vector3(), _l = new Vector3(), _r = new Vector3()
const _s = new Vector3(1, 1, 1)
