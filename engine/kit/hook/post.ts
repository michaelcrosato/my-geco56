// Something for a hook to hold on to: an iron ring on a post, and in the air one that hangs from what is above it, or floats where nothing is.
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { fail } from '../../core/errors'
import { toVec, type Place, type Tint } from '../../core/math'
import { Vector3 } from 'three'
import type { Prop } from '../../world/props'
import type { Sculpture } from '../../render/sculpt'

export interface HookPostOptions {
  /** Metres tall, for one that stands on the ground. Default 2.4. */
  h?: number
  /** Colour of its band, or of its light. Default a warm orange. */
  color?: Tint
  tag?: string | string[]
}
/** Metres of chain at most: farther up nothing holds it, and it floats. */
const CHAIN = 14, HUE = '#ff9a2e', BOB = 0.12
const _v = new Vector3(), models = new WeakMap<Game, Map<string, Sculpture>>()
/** A ring standing upright, as thick as an arm: it is seen from afar. */
const post = (g: Game, h: number, hue: string) => g.model((m) => {
  m.paint('#7a5a3c', 'wood'); m.cylinder(0.17, h, { top: 0.135, sides: 9 }).noise(0.012, 5).at(0, h / 2, 0).to('#93704d'); m.paint('#5f5a55', 'stone'); m.around(6, 0.24, () => m.rock(0.17, 0.2).at(0, 0.06, 0)); m.paint('#3f454d', 'iron'); m.cylinder(0.18, 0.09, { top: 0.175 }).at(0, h * 0.42, 0); m.cylinder(0.165, 0.16, { top: 0.15 }).at(0, h - 0.06, 0); m.ring(0.17, 0.035).turn(Math.PI / 2, 0, 0).at(0, h + 0.17, 0)
  m.paint(hue, 'cloth'); m.cylinder(0.168, 0.26, { top: 0.16, bevel: 0.02 }).at(0, h - 0.32, 0); m.plate([[0, 0], [0.34, -0.05], [0.27, -0.13], [0.36, -0.21], [0, -0.17]], 0.02).turn(0, 0.5, 0).at(0.1, h - 0.24, 0.1)
}, { wobble: 0.012, shape: 'cylinder' })
/** Hung up by a chain: iron, with a lamp in it that says where it is by night. */
const hung = (g: Game, long: number, hue: string) => g.model((m) => {
  m.paint('#454c55', 'iron'); m.ring(0.3, 0.055).turn(Math.PI / 2, 0, 0).at(0, 0, 0); m.ring(0.09, 0.03).turn(Math.PI / 2, 0, Math.PI / 2).at(0, 0.38, 0); for (let i = 0, n = Math.round(long / 0.17); i < n; i++) m.ring(0.062, 0.02).turn(Math.PI / 2, 0, i % 2 ? Math.PI / 2 : 0).scale(1, 1.45, 1).at(0, 0.52 + i * 0.17, 0)
  m.paint(hue, 'glow'); m.ball(0.1).at(0, 0, 0); m.paint('#454c55', 'iron'); m.cylinder(0.014, 0.6, { sides: 6 }).at(0, 0, 0)
}, { shape: 'none' })
/** Nothing above it: a stone that floats, in a ring of brass. */
const afloat = (g: Game, hue: string) => g.model((m) => {
  m.part('ring', [0, 0, 0], () => { m.paint('#d9a441', 'gold'); m.ring(0.4, 0.052).turn(Math.PI / 2, 0, 0); m.around(4, 0.4, () => m.ball(0.075)).turn(Math.PI / 2, 0, 0) }); m.part('core', [0, 0, 0], () => { m.paint(hue, 'glow'); m.cone(0.13, 0.26, 6).at(0, 0.13, 0).facets(); m.cone(0.13, 0.26, 6).turn(Math.PI, 0, 0).at(0, -0.13, 0).facets() })
}, { shape: 'none' })

export function postOf(g: Game, where: Place, o: HookPostOptions): Entity {
  if (where === undefined || where === null) fail('g.hook.post() was not told where.', 'Example: g.hook.post([4, 12]) stands on the ground, g.hook.post([4, 7, 20]) hangs in the air.')
  const at = toVec(where, new Vector3(), (x, z) => g.groundAt(x, z), 'g.hook.post').clone(), foot = g.physics.ground(at.x, at.z, at.y + 0.5)?.y ?? g.terrainHeight?.(at.x, at.z), ground = Array.isArray(where) && where.length === 2 || foot !== undefined && Math.abs(at.y - foot) < 0.7, hue = typeof o.color === 'string' ? o.color : HUE, tag = ['post', ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])]; let all = models.get(g); if (!all) models.set(g, all = new Map()); const once = (key: string, make: () => Sculpture) => { let s = all!.get(key); if (!s) all!.set(key, s = make()); return s }
  if (ground) { const h = o.h ?? 2.4; if (!(h > 0.6)) fail(`g.hook.post(): h is ${h}.`, 'It is how tall it is, in metres: 2.4.'); const e = once(`post ${h} ${hue}`, () => post(g, h, hue)).put({ pos: [at.x, at.y, at.z], rot: (at.x * 1.7 + at.z) % 6, tag, body: 'static' }); e.data.hook = [0, h + 0.17, 0]; return e }
  const above = g.physics.ray(at, [0, 1, 0], { max: CHAIN, tag: '\u0000none' }), e: Prop = above ? once(`hung ${Math.round(above.dist * 6)} ${hue}`, () => hung(g, above.dist, hue)).put({ pos: [at.x, at.y, at.z], rot: (at.x + at.z * 1.3) % 3, tag, body: 'none' }) : once(`afloat ${hue}`, () => afloat(g, hue)).put({ pos: [at.x, at.y, at.z], tag, body: 'none' })
  // The claw goes into the ring from below, wherever a picture shows it.
  e.data.hook = [0, -0.3, 0]; if (above) return e; const ring = e.part('ring'), core = e.part('core'), lamp = g.light({ pos: [at.x, at.y, at.z], color: hue, power: 0.5, range: 5 }); e.on('remove', () => lamp.remove())
  const show = (dt: number) => { const t = g.time + e.id * 1.7, near = e.data.$aimed ? 1 : 0; ring.rotation.y += dt * (0.7 + near * 5); core.rotation.y = -t * 0.9; ring.position.y = core.position.y = Math.sin(t * 1.6) * BOB * 0.4; const k = 1 + near * 0.12; ring.scale.lerp(_v.set(k, k, k), Math.min(1, dt * 14)); lamp.power = 0.5 + near * 0.6 }; show.of = e; g.frame(show); return e
}
