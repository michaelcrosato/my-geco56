// Crows: by day they come for seeds that lie open in the earth, sit down on a square and peck, until somebody comes near. They keep away from
// a scarecrow. Where they are is worked out in steps; the picture only beats their wings.
import { Vector3, type Object3D } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { clamp, smooth, wrapAngle } from '../../core/math'
import { STEP } from '../../core/time'
import type { Sculpture } from '../../render/sculpt'
import type { Field } from '../field'
import type { FieldSquare } from './rules'
import { hoursOf } from '../days/hours'

/** Seconds from one visit to the next, on the whole; of the way here; of pecking until a seed is gone; of the way off. */
const EVERY = 80, COMES = 2.8, EATS = 12, GOES = 2.6
/** Metres: so near one may come; so far a scarecrow is feared; how far away and how high they begin. */
const SHY = 2.7, FEARS = 7, FAR = 20, HIGH = 9
/** Below this age a plant is still a seed to them. */ const YOUNG = 0.22
interface Crow { s: FieldSquare; way: number; phase: 'comes' | 'eats' | 'goes'; t: number; body?: Object3D; hop: number }
const _p = new Vector3(), _q = new Vector3()

export class Crows {
  private here: Crow[] = []; private wait: number
  constructor(private readonly field: Field) { this.wait = this.g.rng.range(0.3, 0.8) * EVERY }
  private get g(): Game { return this.field.g }
  tick() {
    const { g, field: F } = this; for (const c of [...this.here]) {
      c.t += STEP; if (c.phase === 'comes' && c.t > COMES) { c.phase = 'eats'; c.t = 0 } else if (c.phase === 'goes' && c.t > GOES) { c.body?.removeFromParent(); this.here.splice(this.here.indexOf(c), 1) }
      else if (c.phase === 'eats') { const who = this.near(F.place(c.s, _p), SHY); if (who || !c.s.crop) this.flies(c, who); else if (c.t > EATS) { const { crop } = c.s; F.plot.do('clear', c.s); F._draw(); g.emit('eaten', crop, c.s, F); this.flies(c) } }
    }
    if ((this.wait -= STEP) > 0) return; this.wait = g.rng.range(0.5, 1.5) * EVERY; if (hoursOf(g).weather.dark > 0.5 || g.filming) return
    const open = F.squares.filter((s) => s.crop && !s.dead && s.age < YOUNG && !this.here.some((c) => c.s === s)), s = open.length ? g.rng.pick(open) : undefined; if (!s) return; F.place(s, _p); if (this.near(_p, SHY + 2) || g.near(_p, FEARS, 'scarecrow').length) return
    this.here.push({ s, way: g.rng.range(0, 6.283), phase: 'comes', t: 0, hop: g.rng.range(0, 6) }); g.sfx?.('crow_caw', { at: _p, volume: 0.5 })
  }
  private near(at: Vector3, r: number): Entity | undefined { return this.g.entities.find((e) => !!e.actor && e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < r) }
  private flies(c: Crow, who?: Entity) {
    const { g, field: F } = this, at = F.place(c.s, _p); c.phase = 'goes'; c.t = 0; if (who) { c.way = Math.atan2(at.x - who.pos.x, at.z - who.pos.z); g.emit('scared', who, c.s, F) } g.sfx?.('wings_flap', { at, volume: 0.6 }); if (who) g.sfx?.('crow_caw', { at, volume: 0.7 })
  }
  frame(dt: number) {
    const { g, field: F } = this; for (const c of this.here) {
      const b = c.body ??= g.scene.add(crowModel(g).copy()).children.at(-1)!, at = F.place(c.s, _p), up = F.top + 0.02, s = Math.sin(c.way), k = Math.cos(c.way); b.userData.noCollide = true; at.y += up
      const u = c.phase === 'comes' ? 1 - smooth(0, 1, c.t / COMES) : c.phase === 'goes' ? smooth(0, 1, c.t / GOES) ** 1.3 : 0, far = c.phase === 'comes' ? -FAR : FAR; b.position.set(at.x + s * far * u, at.y + HIGH * u ** 0.8, at.z + k * far * u)
      const beat = u > 0.015 ? Math.sin(g.time * (c.phase === 'goes' ? 26 : 17)) * (c.phase === 'comes' && u > 0.25 ? 0.35 : 0.85) + 0.15 : -1.35, L = b.getObjectByName('left')!, R = b.getObjectByName('right')!, turn = 1 - Math.exp(-18 * dt); L.rotation.z += (beat - L.rotation.z) * turn; R.rotation.z = -L.rotation.z
      const pecks = c.phase === 'eats' ? Math.max(0, Math.sin(c.t * 5.2 + c.hop) - 0.35) * 1.4 : 0, hop = c.phase === 'eats' ? Math.max(0, Math.sin(c.t * 1.9 + c.hop) - 0.8) * 0.5 : 0; b.position.y += hop * 0.3; b.rotation.x = pecks * 0.75 + (c.phase === 'goes' ? -0.35 * clamp(1 - u) : 0); b.rotation.y += wrapAngle(c.way + (c.phase === 'eats' ? Math.sin(c.t * 0.7) * 0.9 : 0) - b.rotation.y) * (1 - Math.exp(-7 * dt)); b.getObjectByName('head')!.rotation.x = pecks * 0.6
    }
  }
  clear() { for (const c of this.here) c.body?.removeFromParent(); this.here = [] }
}
const models = new WeakMap<Game, Sculpture>()
/** Looks along +Z; its wings turn at its shoulders. */
function crowModel(g: Game): Sculpture {
  let s = models.get(g); if (!s) models.set(g, s = g.model((m) => {
    const BLACK = '#23232c', SHEEN = '#34364a'; m.paint(BLACK, 'paint'); m.ball(0.1).scale(0.82, 0.8, 1.55).turn(-0.28).at(0, 0.17, 0); m.paint(SHEEN, 'paint'); m.box(0.1, 0.016, 0.2, 0.008).turn(0.16).at(0, 0.135, -0.21)
    m.part('head', [0, 0.25, 0.12], () => { m.paint(BLACK, 'paint'); m.ball(0.062).scale(1, 0.95, 1.12).at(0, 0.27, 0.15); m.paint('#4a4744', 'paint'); m.cone(0.024, 0.1, 7).turn(Math.PI / 2 + 0.12).at(0, 0.262, 0.25); m.paint('#f4f0e0', 'gloss'); for (const x of [-1, 1]) m.ball(0.0115).at(x * 0.045, 0.288, 0.178) })
    for (const [name, x] of [['left', 1], ['right', -1]] as const) m.part(name, [x * 0.07, 0.215, 0.03], () => { m.paint(SHEEN, 'paint'); m.box(0.2, 0.016, 0.17, 0.008).at(x * 0.17, 0.215, 0.02); m.paint(BLACK, 'paint'); m.box(0.17, 0.013, 0.13, 0.006).turn(0, x * 0.22, 0).at(x * 0.34, 0.215, -0.015) })
    m.paint('#3a3734'); for (const x of [-1, 1]) m.cylinder(0.008, 0.09, { sides: 5 }).at(x * 0.035, 0.045, 0.02)
  }, { shape: 'none' })); return s
}
