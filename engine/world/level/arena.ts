// A walled place to fight in, in any style that a level can have: gates, torches, rows for whoever watches, and cover.
import { Color, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { fail, pickNamed } from '../../core/errors'
import { clamp, Rng, toVec, type Place, type Tint } from '../../core/math'
import { Body } from '../../physics/physics'
import { Bits } from './course'
import { Door } from './doors'
import { Glow } from './glow'
import { siteOf } from './land'
import { Drawn } from './pool'
import { STYLES, type LevelStyle } from './styles'
import { darkness, surfacesOf, type Surf } from './surface'

let serial = 0
const UP = new Vector3(0, 1, 0)
export interface ArenaOptions {
  /** 'round', 'square', 'hex' or 'octagon'. Default 'round'. */
  shape?: 'round' | 'square' | 'hex' | 'octagon'
  /** Metres from the middle to the wall. Default 14. */
  r?: number
  /** Any style of g.level(): 'dungeon', 'temple', 'castle', 'scifi', 'toy' … Default 'dungeon'. */
  style?: LevelStyle
  /** Middle, on the ground. Default [0, 0]. */
  at?: Place
  /** Height of the wall. Default 3.6. */
  tall?: number
  /** Barred gates, evenly spaced; the first looks along +Z. Open them with arena.gates[0].open(). Default 2. */
  gates?: number
  /** Pillars to hide behind. Default 0. */
  cover?: number
  /** Torches or lamps along the wall. Default true. */
  lamps?: boolean
  /** Rows of seats rising behind the wall. Default 4 for places of stone, 0 for others. */
  stands?: number
  /** Colour of the banners. false for none. */
  banners?: Tint | false
}
export interface Arena { at: Vector3; r: number; gates: Door[]; /** In front of every gate, inside. */ doors: Vector3[]; /** Where cover stands. */ cover: Vector3[]; /** A place on its floor, away from walls and cover. */ random(margin?: number): Vector3; inside(p: Place): boolean; remove(): void }
export function makeArena(g: Game, o: ArenaOptions = {}): Arena {
  const sides = pickNamed({ round: 24, square: 4, hex: 6, octagon: 8 }, o.shape ?? 'round', 'shape', 'g.arena'), style = pickNamed(STYLES, o.style ?? 'dungeon', 'style', 'g.arena'), k = style.skin, r = o.r ?? 14, H = o.tall ?? 3.6, C = siteOf(g, o.at, r + 3 + (o.stands ?? 4) * 1.05, 'g.arena at'), S = surfacesOf(g), B = new Bits(S), R = g.physics.R, shapes: any[] = [], T = 0.9, base = k.wall[0].s, face = k.wall[k.wall.length - 1].s, trim = k.moldings[0]?.s ?? { ...base }, glow = new Glow(g), gates: Door[] = [], doors: Vector3[] = [], cover: Vector3[] = [], rng = new Rng(`${g.seed}/arena`); if (!(r >= 3)) fail(`g.arena: r is ${o.r}.`, 'Give at least 3 metres.')
  const lights: any[] = [], tiers = o.stands ?? (style.era === undefined || style.era === 'old' ? 4 : 0), cloth: Surf = { map: 'fabric_canvas', plain: true, tile: 1, tint: o.banners || '#a8342c', rough: 0.9, both: true }, half = Math.PI / sides, w = 2 * (r + T / 2) * Math.tan(half), poly: [number, number][] = Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) * 2 * half; return [Math.sin(a) * (r + 0.4) / Math.cos(half), Math.cos(a) * (r + 0.4) / Math.cos(half)] }), F = B.sheet(k.floor), mid = F.vert(0, 0.03, 0, 0, 1, 0, 0, 0), ids = poly.map(([x, z]) => F.vert(x, 0.03, z, 0, 1, 0, x, -z)); ids.forEach((q, i) => F.idx.push(mid, q, ids[(i + 1) % sides])); const hull: number[] = []; for (const [x, z] of poly) hull.push(x, 0.03, z, x, -0.6, z); shapes.push(R.ColliderDesc.convexHull(new Float32Array(hull))!)
  const n = clamp(o.gates ?? 2, 0, sides), at = new Set(Array.from({ length: n }, (_, i) => Math.round(i * sides / n) % sides)), GW = Math.min(3, w - 1.4), GH = Math.min(3, H - 0.4), torch = o.lamps !== false, every = Math.max(1, Math.round(9 / w)), root = new Object3D(); g.scene.add(root)
  for (let i = 0; i < sides; i++) {
    const a = i * 2 * half, sx = Math.sin(a), cz = Math.cos(a), p = (u: number, d: number): [number, number] => [sx * (r + d) + cz * u, cz * (r + d) - sx * u], put = (s: Surf, u: number, bw: number, y0: number, y1: number, d: number, t: number, solid = true) => { const [x, z] = p(u, d); B.box(s, bw, y1 - y0, t, x, (y0 + y1) / 2, z, { yaw: a }); if (solid) shapes.push(R.ColliderDesc.cuboid(bw / 2, (y1 - y0) / 2, t / 2).setTranslation(x, (y0 + y1) / 2, z).setRotation(new Quaternion().setFromAxisAngle(UP, a))) }
    const wall = (u: number, bw: number, y0: number) => { if (bw < 0.05) return; put(face, u, bw, y0, H, T / 2, T); if (!y0) put(trim, u, bw + 0.02, 0, 0.55, T / 2 - 0.02, T + 0.16, false); put(trim, u, bw + 0.02, H - 0.05, H + 0.26, T / 2, T + 0.26, false) }
    if (at.has(i) && GW > 1) { const side = (w - GW) / 2; wall(-(GW + side) / 2, side, 0); wall((GW + side) / 2, side, 0); put(face, 0, GW, GH, H, T / 2, T); put(trim, 0, GW, H - 0.05, H + 0.26, T / 2, T + 0.26, false); for (const e of [-1, 1]) put(trim, e * (GW / 2 + 0.14), 0.34, 0, GH + 0.3, T / 2, T + 0.3, false); put(trim, 0, GW + 0.62, GH, GH + 0.36, T / 2, T + 0.3, false); const [x, z] = p(0, T / 2), [ix, iz] = p(0, -1.6); gates.push(new Door(g, { at: [C.x + x, C.y + 0.03, C.z + z], rot: a, size: [GW, GH], look: style.era === 'next' ? 'scifi' : 'bars', auto: false, stay: true, tag: 'gate' }, S)); doors.push(new Vector3(C.x + ix, C.y, C.z + iz)) } else wall(0, w + 0.02, 0)
    for (let t = 0; t < tiers; t++) { const d = T + 0.55 + t * 1.05, y = H * 0.62 + t * 0.62, bw = 2 * (r + d + 0.55) * Math.tan(half) + 0.02; put(t % 2 ? face : trim, 0, bw, 0, y, d, 1.08, t === tiers - 1) } if (tiers) { const d = T + 0.55 + tiers * 1.05, bw = 2 * (r + d + 0.4) * Math.tan(half) + 0.02; put(face, 0, bw, 0, H * 0.62 + tiers * 0.62 + 1.1, d - 0.28, 0.55); put(trim, 0, bw, H * 0.62 + tiers * 0.62 + 1.05, H * 0.62 + tiers * 0.62 + 1.3, d - 0.28, 0.75, false) }
    if (o.banners !== false && style.era !== 'next' && !at.has(i) && (sides < 10 || i % every === 0)) for (const u of sides < 10 ? [-w / 4, w / 4] : [0]) { const [bx, bz] = p(u, -0.06), S2 = B.sheet(cloth), n: [number, number, number] = [-sx, 0, -cz], q = (du: number, y: number): [number, number, number] => [bx + cz * du, y, bz - sx * du], hw = Math.min(0.55, w * 0.2), top = H - 0.35, low = H * 0.36; S2.quad(q(hw, low + 0.3), q(-hw, low + 0.3), q(-hw, top), q(hw, top), n, [0, 0, 1, 0, 1, 2, 0, 2]); S2.quad(q(hw, low + 0.3), q(0, low), q(0, low), q(-hw, low + 0.3), n, [0, 0, 0.5, 0, 0.5, 0, 1, 0]); B.box({ tint: '#d9a83c', metal: 0.8, rough: 0.4 }, hw * 2 + 0.2, 0.07, 0.07, bx, top, bz, { yaw: a }) }
    const [px, pz] = [Math.sin(a + half) * (r + T / 2) / Math.cos(half), Math.cos(a + half) * (r + T / 2) / Math.cos(half)]; if (!tiers && (i % every === 0 || sides < 10)) { B.box(trim, 0.95, H + 0.55, 0.95, px, (H + 0.55) / 2, pz, { yaw: a + half }); B.box(trim, 1.15, 0.24, 1.15, px, H + 0.6, pz, { yaw: a + half }) }
    if (torch && !at.has(i) && i % every === Math.floor(every / 2)) { const [x, z] = p(0, -0.35), y = C.y + Math.min(2.4, H * 0.66), hot = style.era === 'next'; if (hot) { B.box({ tint: '#bfeaff', glow: '#7fd4ff', power: 3 }, Math.min(1.6, w * 0.6), 0.09, 0.05, ...([sx * (r - 0.03), y - C.y, cz * (r - 0.03)] as [number, number, number]), { yaw: a, round: 0.01 }) } else { B.box({ tint: '#2f2b28', metal: 0.6, rough: 0.5 }, 0.09, 0.5, 0.09, sx * (r - 0.16), y - C.y - 0.2, cz * (r - 0.16), { yaw: a, pitch: 0.3 }); glow.flame(C.x + sx * (r - 0.24), y, C.z + cz * (r - 0.24), 0.4, new Color('#ff8a30')) } glow.halo(C.x + x, y + 0.2, C.z + z, 2, new Color(hot ? '#8fdcff' : '#ffb873')); const l = g.light?.({ pos: [C.x + sx * (r - 0.7), y + 0.3, C.z + cz * (r - 0.7)], color: hot ? '#a8dcff' : '#ffb06a', power: 0, range: r * 1.2 }); if (l) lights.push(l) }
  }
  for (let i = 0, t = 0; i < (o.cover ?? 0) && t < 400; t++) { const a = rng.range(0, 6.283), q = r * rng.range(0.3, 0.72), x = Math.sin(a) * q, z = Math.cos(a) * q; if (cover.some((c) => Math.hypot(c.x - C.x - x, c.z - C.z - z) < 3.4) || doors.some((d) => Math.hypot(d.x - C.x - x, d.z - C.z - z) < 3)) continue; i++; cover.push(new Vector3(C.x + x, C.y, C.z + z)); const low = rng.chance(0.45), h = low ? 1.1 : H * 0.85, bw = low ? 2 : 0.95, yaw = rng.range(0, 3); B.box(face, bw, h, 0.95, x, h / 2, z, { yaw }); B.box(trim, bw + 0.2, 0.3, 1.15, x, 0.15, z, { yaw }); B.box(trim, bw + 0.2, 0.2, 1.15, x, h, z, { yaw }); shapes.push(R.ColliderDesc.cuboid(bw / 2, h / 2, 0.475).setTranslation(x, h / 2, z).setRotation(new Quaternion().setFromAxisAngle(UP, yaw))) }
  glow.finish(root); const e = new Drawn(g, { pos: C, tag: ['arena'], name: 'arena' }, `arena:${++serial}`, () => B.root(), 900); e.body = new Body(g.physics, e, { body: 'static', friction: 0.8 }, shapes); e.data.surface = style.ground; e.update = () => { const k = 0.12 + 0.88 * darkness(g); for (const l of lights) l.power = 9 * k; glow.shine.value = k }
  const inside = (p: Place, m = 0) => { const v = toVec(p); v.sub(C); for (let i = 0; i < sides; i++) { const a = i * 2 * half; if (Math.sin(a) * v.x + Math.cos(a) * v.z > r - m) return false } return true }
  return { at: C, r, gates, doors, cover, inside, random(m = 1.2) { for (let i = 0; i < 80; i++) { const p = new Vector3(C.x + g.range(-r, r), C.y, C.z + g.range(-r, r)); if (inside(p, m) && cover.every((c) => c.distanceTo(p) > 1.4 + m * 0.5)) return p } return C.clone() }, remove() { e.remove(); for (const d of gates) d.remove(); for (const l of lights) l.remove(); glow.dispose(); root.removeFromParent() } }
}

