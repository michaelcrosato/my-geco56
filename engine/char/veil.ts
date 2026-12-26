// A hero behind a wall, seen from above or from the side, shows through it as a soft shape: only when most of the body has been out of
// sight for a moment. A post, a fence or a crop in front of it never counts, and neither do its feet.
import { Color, Vector3 } from 'three'
import { damp } from '../core/math'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import type { RayOptions } from '../physics/physics'
import { ABOVE } from './skills'

const _d = new Vector3(), _a = new Vector3(), ask: RayOptions = { max: 1, ignore: [], tag: '\u0000none' }, one = new Color('#d5dbe4')
/** Head, both sides of the chest and of the hips: share of the height, and of the radius to the side. */
const SPOTS = [[0.88, 0], [0.62, 0.85], [0.62, -0.85], [0.42, 0.85], [0.42, -0.85]] as const
/** Seconds out of sight before it shows, and how strongly. */
const AFTER = 0.2, ONE = 0.3, MANY = 0.45

export class Veil {
  /** How strongly it shows now, as an opacity. */ k = 0
  private out = 0; private wait = 0; private covered = false
  constructor(readonly e: Entity & { readonly height: number; readonly radius: number; player?: Player }) {}
  /** One colour for somebody who plays alone, their own for each of several. */
  get color(): string | Color { return this.e.player && this.e.g.players.length > 1 ? this.e.player.color : one }
  /** Once per drawn frame. */
  update(dt: number): number {
    const e = this.e, g = e.g, p = e.player, rig = p && g.render.rigs[Math.min(p.view, g.render.rigs.length - 1)]
    if (!rig || p.bot || !e.alive || !e.visible || e.parent /* whoever sits in something is hidden by that, and it is what one looks for */ || g.filming || rig.inShot || g.demo || g.sceneName === 'title' || !ABOVE.has(rig.mode)) { this.out = this.wait = this.k = 0; this.covered = false; return 0 }
    if ((this.wait -= dt) <= 0) { this.wait = 0.05; this.covered = this.hidden(rig.three.position) }
    this.out = this.covered ? this.out + dt : 0; this.k = damp(this.k, this.out > AFTER ? g.players.length > 1 ? MANY : ONE : 0, this.covered ? 9 : 14, dt); if (this.k < 0.01 && !this.covered) this.k = 0
    return this.k
  }
  /** Does something solid stand before the head and most of the rest? */
  private hidden(eye: Vector3) {
    const { e } = this, at = e._ob.position, l = Math.hypot(eye.x - at.x, eye.z - at.z) || 1, sx = (eye.z - at.z) / l * e.radius, sz = -(eye.x - at.x) / l * e.radius; let n = 0; (ask.ignore as Entity[])[0] = e
    for (let i = 0; i < SPOTS.length; i++) {
      const [up, side] = SPOTS[i]; _a.set(at.x + sx * side, at.y + e.height * up, at.z + sz * side); _d.copy(eye).sub(_a); const far = _d.length(); ask.max = far - 0.1
      if (far > 0.5 && e.g.physics.ray(_a, _d, ask)) n++; else if (!i || i > n) return false
    }
    return true
  }
}
