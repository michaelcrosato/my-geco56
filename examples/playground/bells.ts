// Bells that only the right move reaches: small ones on posts beside the way, and the great one in the tower, which the whole valley hears.
// A game hears of them as g.on('bell', (place, who) => …) and g.on('great', (bell, who) => …).
import { THREE, type Character, type Game, type Prop, type RecipeOptions } from 'geco'
import type { Yard } from './builder'
import type { V3 } from './mason'

const ACROSS = new THREE.Vector3(1, 0, 0), SHAPE = [[0.02, 0.3], [0.1, 0.29], [0.13, 0.2], [0.16, 0.06], [0.23, 0], [0.21, 0], [0.13, 0.08]] as [number, number][], molds = new WeakMap<Game, { put(o: { pos: V3; rot?: number; scale?: number; name?: string; shadow?: boolean }): Prop }>()
/** It hangs from where it is put. */
function mold(g: Game) { let m = molds.get(g); if (!m) molds.set(g, m = g.model((m) => { m.paint('gold'); m.lathe(SHAPE).at(0, -0.34); m.ball(0.05).at(0, -0.35); m.cylinder(0.015, 0.1).at(0, -0.02) }, { shape: 'none' }) as never); return m! }
/** Deep and long, with the tones that a large bell has besides its own. */
const GREAT: RecipeOptions = { body: 'bell', freq: 98, seconds: 7, ring: 5.5, hit: 0.004, room: 0.7, volume: 1 }

/** Rings when somebody comes up to its rim with their head. y: the height of the rim. */
function rings(g: Game, e: Prop, [x, y, z]: V3, r: number, ring: (who: Character) => void) {
  const still = e.quat.clone(); let swing = 0, rest = 0
  g.update((dt) => {
    rest -= dt; if (swing > 0.01) { swing *= Math.exp(-1.4 * dt); e.quat.setFromAxisAngle(ACROSS, Math.sin(g.time * 9 / Math.sqrt(e.scale.x)) * swing * 0.7).premultiply(still) } if (rest > 0) return
    for (const p of g.players) {
      const h = p.entity as Character | undefined; if (!h?.alive || Math.hypot(h.pos.x - x, h.pos.z - z) > r || h.pos.y + h.height < y - 0.35 || h.pos.y > y + 0.2) continue
      rest = 0.8; swing = 1; ring(h); g.fx('sparkle', [x, y + 0.2, z]); g.emit('bell', [x, y, z], h); return
    }
  })
}
/** On a post to the left of the way that somebody comes; face: that way. */
export function bell(y: Yard, [x, up, z]: V3, face = 0) {
  const { g } = y, at = y.to(x, up, z), wood = (left: number, h: number, size: V3, tip = 0, shade = false) => y.block('oak', [x + Math.cos(face) * left, h, z - Math.sin(face) * left], size, { turn: face + Math.PI / 2, tip, air: !shade, shade }); wood(1.5, (up + 0.6) / 2, [0.16, up + 0.6, 0.16], 0, true /* nobody runs into it, but it hides whoever stands behind it */); wood(0.75, up + 0.5, [0.12, 0.12, 1.7]); wood(1.21, up + 0.23, [0.09, 0.09, 0.72], 0.78)
  rings(g, mold(g).put({ pos: y.to(x, up + 0.44, z), rot: face + y.turn, shadow: false }), at, 0.55, () => { g.sfx('bell_ding', { at }) })
}
/** A rope that hangs out of a bell, so many metres down. It rings whenever somebody on it swings through its lowest point. */
export function bellRope(y: Yard, [x, up, z]: V3, h: number) {
  const { g } = y, rope = y.rope({ at: [x, up, z], h }), e = mold(g).put({ pos: y.to(x, up + 0.1, z), scale: 1.8, shadow: false, name: 'bell' }); let was = 0
  g.update(() => { const { rider, x: a, z: b } = rope.swing, now = Math.abs(a) > Math.abs(b) ? a : b; if (rider && was * now < 0) g.sfx('bell_ding', { at: e, pitch: 0.72, volume: 0.5 }); was = now })
}
/** The great one, by the middle of its rim. */
export function greatBell(y: Yard, [x, up, z]: V3) {
  const { g } = y, at = y.to(x, up, z), e = mold(g).put({ pos: y.to(x, up + 0.38 * 3.6, z), scale: 3.6, name: 'great bell', shadow: false }); rings(g, e, at, 1.1, (who) => { g.sfx(GREAT, { at, range: 400, priority: 9 }); g.sfx('bell_ding', { at, pitch: 0.5, range: 400 }); g.shake(0.25); g.emit('great', e, who) })
}
