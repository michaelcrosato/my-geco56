// Pieces of a playground, one call each: platforms that move, islands, springs, traps, bridges, stairs, fences and arenas.
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity, type EntityOptions } from '../../core/entity'
import { footingOf } from '../../ai/footing'
import { fail, pickNamed } from '../../core/errors'
import { clamp, noise2, Rng, toColor, toVec, type Place, type Tint } from '../../core/math'
import { Body } from '../../physics/physics'
import { finishSculpt, Maker } from '../../render/sculpt'
import { boxGeometry } from '../props'
import { Door } from './doors'
import { Glow } from './glow'
import { siteOf } from './land'
import { darkness, surfacesOf } from './level'
import { Sheet } from './mesh'
import { Drawn, Rig } from './pool'
import { STYLES, type LevelStyle } from './styles'
import type { Surf, Surfaces } from './surface'

let serial = 0
const _q = new Quaternion(), _v = new Vector3(), UP = new Vector3(0, 1, 0)
/** Collects bevelled boxes and other shapes, one mesh for each surface. */
export class Bits {
  private sheets = new Map<string, { s: Sheet; surf: Surf }>(); private boxes = new Map<string, BufferGeometry>()
  constructor(readonly surfaces: Surfaces) {}
  sheet(s: Surf) { const k = JSON.stringify(s); let x = this.sheets.get(k); if (!x) this.sheets.set(k, x = { s: new Sheet(this.surfaces.tile(s)), surf: s }); return x.s }
  box(s: Surf, w: number, h: number, d: number, x: number, y: number, z: number, o: { yaw?: number; pitch?: number; roll?: number; round?: number } = {}) { const r = o.round ?? Math.min(0.05, Math.min(w, h, d) * 0.14), t = this.surfaces.tile(s), k = [w, h, d, r, t].map((v) => v.toFixed(3)).join(); let g = this.boxes.get(k); if (!g) this.boxes.set(k, g = boxGeometry(w, h, d, r, t)); this.sheet(s).add(g, new Matrix4().compose(new Vector3(x, y, z), _q.set(0, 0, 0, 1).setFromAxisAngle(UP, o.yaw ?? 0).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), o.pitch ?? 0)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), o.roll ?? 0)), new Vector3(1, 1, 1))) }
  root() { const o = new Object3D(); for (const { s, surf } of this.sheets.values()) { const m = new Mesh(s.geometry(), this.surfaces.get(surf)); m.castShadow = m.receiveShadow = true; o.add(m) } return o }
}
const LOOKS: Record<string, { top: Surf; side: Surf; trim: Surf; sound: string }> = {
  toy: { top: { tint: '#35b56a', rough: 0.55 }, side: { tint: '#e6ebf0', rough: 0.6 }, trim: { tint: '#ffffff', rough: 0.5 }, sound: 'wood' },
  wood: { top: { map: 'planks_worn', tile: 2.2 }, side: { map: 'wood_dark', tile: 1.6, tint: '#d0a070' }, trim: { map: 'wood_dark', tile: 1.6, tint: '#b88858' }, sound: 'wood' },
  stone: { top: { map: 'stone_blocks', tile: 3, tone: 0.3 }, side: { map: 'stone_blocks', tile: 3, tint: '#c8c4bc', tone: 0.3 }, trim: { map: 'concrete_worn', tile: 2.6, tint: '#c4c2bc' }, sound: 'stone' },
  metal: { top: { map: 'metal_diamond', tile: 1.6 }, side: { map: 'metal_painted', tile: 2.4, tint: '#c8ccd2' }, trim: { tint: '#e0b02c', rough: 0.5 }, sound: 'metal' },
  scifi: { top: { map: 'scifi_floor', tile: 2 }, side: { map: 'scifi_wall', tile: 3, tint: '#8a949e' }, trim: { tint: '#5fe0ff', glow: '#3fc8ff', power: 2.4 }, sound: 'metal' },
  grass: { top: { map: 'grass_lush', tile: 3, tone: 0.3 }, side: { map: 'dirt', tile: 3 }, trim: { map: 'grass_lush', tile: 3 }, sound: 'grass' },
  ice: { top: { map: 'ice', tile: 4 }, side: { map: 'ice', tile: 4, tint: '#a8d4ec' }, trim: { tint: '#eaf8ff', rough: 0.2 }, sound: 'snow' },
}
export type CourseStyle = 'toy' | 'wood' | 'stone' | 'metal' | 'scifi' | 'grass' | 'ice'
const lookOf = (style: string | undefined, where: string) => pickNamed(LOOKS, style ?? 'toy', 'style', where)
/** An entity whose parts move by themselves. */
export class Rigged extends Entity {
  private rig: Rig; readonly moving: Object3D[]
  constructor(g: Game, o: EntityOptions, key: string, root: Object3D, parts: Object3D[]) { super(g, o, root); super._place(1); this.moving = parts; this.rig = new Rig(g, key, root, parts) }
  _place(alpha: number) { super._place(alpha); this.rig?.place() }
  /** @internal */ _dispose() { this.rig.dispose() }
}
/** Everybody a thing can carry, throw or hurt. */
const people = (g: Game, tag: string) => { const out: any[] = []; for (const e of g.entities as any[]) if (e.alive && !e.parent /* carried: a trap meets its carrier */ && e.maxHp !== undefined && e.is(tag)) out.push(e); return out }

// ---- platforms ----
export interface PlatformOptions {
  /** Middle of its top. With move it starts there. Default [0, 1, 0]. */
  at?: Place
  /** Places it travels to, one after the other, and back again. People ride along. */
  move?: Place[]
  /** Seconds for the whole way there. Default from a speed of 2.5 metres per second. */
  seconds?: number
  /** Seconds it rests at each place. Default 0.6. */
  wait?: number
  /** Goes round in a circle instead of back. */
  loop?: boolean
  /** Where in its journey it starts, 0 to 1. */
  phase?: number
  /** [width, depth] or [width, thickness, depth] in metres. Default [3, 0.6, 3]. */
  size?: [number, number] | [number, number, number]
  /** 'toy', 'wood', 'stone', 'metal', 'scifi', 'grass' or 'ice'. */
  style?: CourseStyle
  /** Colour of the top, for toy platforms or to tint another style. */
  color?: Tint
  /** Turns, radians per second. */
  spin?: number
  /** Breaks away this many seconds after somebody steps on it, and comes back. true is 0.7. */
  falls?: boolean | number
  /** Waits until somebody stands on it before it moves. */
  waits?: boolean
  /** Can be jumped through from below, and dropped through with down and jump. */
  through?: boolean
  /** A conveyor belt: metres per second along x, or [x, z]. */
  belt?: number | [number, number]
  /** How firmly feet hold on it: 1 is firm ground, 0.15 ice; above 1 it holds them back: 1.5 mud, 2 glue. */
  grip?: number
  tag?: string | string[]
}
export class Platform extends Drawn {
  /** Stops and starts it. */ moving = true; private s = 0; private way = 1; private rest = 0; private shake = -1; private gone = 0; private readonly home = new Vector3(); private readonly len: number[] = [0]
  constructor(g: Game, readonly o: PlatformOptions, readonly points: Vector3[], key: string, root: () => Object3D, readonly dims: [number, number, number], private speed: number) {
    super(g, { pos: points[0], tag: ['platform', ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: 'platform' }, key, root); for (let i = 1; i < points.length; i++) this.len.push(this.len[i - 1] + points[i].distanceTo(points[i - 1])); const L = this.len[this.len.length - 1]; if (o.phase && L) { this.s = L * clamp(o.phase); this.travel() } this.home.copy(this.pos); this._snap(); if (o.waits) this.moving = false
    const R = g.physics.R, [w, h, d] = dims; this.body = new Body(g.physics, this, { body: points.length > 1 || o.spin || o.falls ? 'kinematic' : 'static', friction: 0.9 * Math.min(1, o.grip ?? 1), grip: o.grip }, [R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(0, -h / 2, 0)])
    if (points.length > 1 || o.spin || o.falls) this.update = (dt) => this.run(dt)
  }
  /** Is somebody standing on it? */
  get ridden() { return (this.g.entities as any[]).some((e) => e.mover?.ground === this && e.mover.grounded && !e.parent) }
  private travel() { const { points: p, len } = this; let i = 1; while (i < p.length - 1 && this.s > len[i]) i++; const a = len[i - 1], b = len[i], t = b > a ? clamp((this.s - a) / (b - a)) : 0; this.pos.lerpVectors(p[i - 1], p[i], t * t * (3 - 2 * t) * 0.6 + t * 0.4) }
  _place(alpha: number) { const k = this._ob.userData.shake; if (k) { const x = this.pos.x, z = this.pos.z; this.pos.x += Math.sin(this.g.time * 61) * k; this.pos.z += Math.cos(this.g.time * 53) * k; super._place(alpha); this.pos.x = x; this.pos.z = z } else super._place(alpha) }
  private run(dt: number) {
    const { o, len } = this, L = len[len.length - 1]; if (o.spin) this.yaw += o.spin * dt
    if (o.waits && !this.moving && this.ridden) this.moving = true
    if (L && this.moving && this.gone <= 0) {
      if (this.rest > 0) this.rest -= dt; else { const was = this.s; this.s += this.way * this.speed * dt; const stop = len.find((v) => (was < v && this.s >= v) || (was > v && this.s <= v)); if (stop !== undefined) { this.s = stop; if (!o.loop || (stop !== 0 && stop !== L)) this.rest = o.wait ?? 0.6 } if (this.s >= L) { if (o.loop) this.s = 0; else { this.s = L; this.way = -1 } } else if (this.s <= 0 && this.way < 0) { this.s = 0; this.way = 1 } }
      this.travel()
    }
    if (o.falls) {
      if (this.gone > 0) { this.gone -= dt; this.vel.y -= 22 * dt; this.pos.y += this.vel.y * dt; if (this.gone <= 0) { this.pos.copy(this.home); this.vel.set(0, 0, 0); this._snap(); this.shake = -1; for (const c of this.body!.colliders) c.setEnabled(true); this.g.physics.dirty = true; this.visible = true; this.scale.setScalar(0.01); this.g.tween(this.scale, { x: 1, y: 1, z: 1 }, 0.35) } else if (this.gone < 1.6) this.visible = false }
      else if (this.shake < 0) { if (this.ridden) { this.shake = o.falls === true ? 0.7 : o.falls as number; this.emit('crumble') } }
      else { this.shake -= dt; this._ob.userData.shake = 0.03; if (this.shake <= 0) { this.gone = 3; this.vel.y = 0; this._ob.userData.shake = 0; for (const c of this.body!.colliders) c.setEnabled(false); this.g.physics.dirty = true; (this.g as any).sfx?.(o.style === 'wood' ? 'break_wood' : 'break_stone', { at: this, volume: 0.6 }) } }
    }
  }
}
export function makePlatform(g: Game, o: PlatformOptions): Platform {
  const s = o.size ?? [3, 0.6, 3], [w, h, d] = s.length === 2 ? [s[0], 0.6, s[1]] : s; if (!(w > 0 && h > 0 && d > 0)) fail(`g.platform: size is [${o.size}].`, 'Give metres: [3, 3] or [3, 0.5, 3].')
  const look = lookOf(o.style, 'g.platform'), up = (p: Place) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z) + h, 'g.platform'), first = o.at !== undefined ? [up(o.at)] : o.move?.length ? [] : [new Vector3(0, 1, 0)], points = [...first, ...(o.move ?? []).map(up)]; if (o.loop && points.length > 1) points.push(points[0].clone())
  const L = points.reduce((a, p, i) => a + (i ? p.distanceTo(points[i - 1]) : 0), 0), top = o.color !== undefined ? { ...look.top, tint: o.color } : look.top, lip = Math.min(0.24, h * 0.42)
  const draw = () => { const B = new Bits(surfacesOf(g)); B.box(top, w, lip, d, 0, -lip / 2, 0, { round: Math.min(0.07, lip * 0.4) }); if (h > lip + 0.02) B.box(look.side, w - 0.1, h - lip, d - 0.1, 0, -lip - (h - lip) / 2, 0); if (look.trim.glow) B.box(look.trim, w - 0.02, 0.05, d - 0.02, 0, -lip - 0.03, 0, { round: 0.01 }); return B.root() }
  const e = new Platform(g, o, points, `platform:${o.style ?? 'toy'},${JSON.stringify(o.color ?? '')},${w},${h},${d}`, draw, [w, h, d], L ? L / Math.max(0.2, o.seconds ?? L / 2.5) : 0); e.data.surface = look.sound; if (o.through) e.data.through = 0; if (o.belt) runBelt(g, e, typeof o.belt === 'number' ? [o.belt, 0] : o.belt, w, d); return e
}

/** A moving surface: arrows that run along it, and a push for loose things that lie on it. People are carried by their own legs' reckoning (Mover). */
function runBelt(g: Game, e: Platform, [vx, vz]: [number, number], w: number, d: number) {
  const speed = Math.hypot(vx, vz); if (!(speed > 0)) return; e.data.belt = { x: vx, z: vz }; const ux = vx / speed, uz = vz / speed, len = Math.abs(ux) * w + Math.abs(uz) * d, wide = Math.min(1.1, (Math.abs(uz) * w + Math.abs(ux) * d) * 0.7), n = Math.max(1, Math.round(len / 0.8)), geo = new BufferGeometry(), pos = new Float32Array(n * 18), nor = new Float32Array(n * 18), idx: number[] = []; for (let i = 0; i < n * 6; i++) nor[i * 3 + 1] = 1
  for (let i = 0; i < n; i++) { const b = i * 6; idx.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 4, b + 1, b + 3, b + 4, b + 3, b + 5) } geo.setIndex(idx); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new Float32BufferAttribute(nor, 3)); const mat = (g.materials.get({ color: '#ffd23f', glow: '#ffb81f', power: 0.5, rough: 0.5 } as any, 'g.platform belt') as any).clone(); mat.side = 2; const m = new Mesh(geo, mat); m.receiveShadow = true; m.frustumCulled = false; g.scene.add(m)
  const show = () => {
    m.visible = e.visible; if (!m.visible) return; m.position.copy(e._ob.position); m.quaternion.copy(e._ob.quaternion); const p = geo.attributes.position.array as Float32Array, sx = uz * wide / 2, sz = -ux * wide / 2, t = (g.time * speed / len) % (1 / n), a = 0.3
    for (let i = 0; i < n; i++) { const c = (i / n + t - 0.5) * len, k = i * 18, cl = (v: number) => clamp(v, -len / 2 + 0.02, len / 2 - 0.02), put = (o: number, along: number, s: number) => { p[k + o * 3] = ux * cl(along) + sx * s; p[k + o * 3 + 1] = 0.012; p[k + o * 3 + 2] = uz * cl(along) + sz * s }; put(0, c, -1); put(1, c + a, 0); put(2, c + 0.17, -1); put(3, c + a + 0.17, 0); put(4, c, 1); put(5, c + 0.17, 1) }
    geo.attributes.position.needsUpdate = true
  }
  const push = (dt: number) => { for (const x of g.entities) if (x.body?.kind === 'dynamic' && !(x as any).mover /* those have legs */ && g.physics.isTouching(x, e)) { x.vel.x += clamp(vx - x.vel.x, -12 * dt, 12 * dt); x.vel.z += clamp(vz - x.vel.z, -12 * dt, 12 * dt) } }
  show.of = push.of = e; const ends = [g.frame(show), g.update(push)]; e.on('remove', () => { for (const f of ends) f(); m.removeFromParent(); geo.dispose(); mat.dispose() })
}

// ---- islands ----
export interface IslandOptions {
  /** Middle of its top. */
  at: Place
  /** Radius in metres. Default 5. */
  r?: number
  /** 'grass', 'sand', 'snow', 'stone', 'toy' or 'lava' rock. Default 'grass'. */
  style?: 'grass' | 'sand' | 'snow' | 'stone' | 'toy' | 'lava'
  /** How far the rock hangs down. Default 0.9 times the radius. */
  h?: number
  /** Trees, bushes and flowers: 0 none, 1 normal. */
  dress?: number
  /** Travels to these places and back, as g.platform does. */
  move?: Place[]
  seconds?: number
  /** How firmly feet hold on it: 1 is firm ground, 0.15 ice, 2 glue. */
  grip?: number
  seed?: number | string
}
const ISLES: Record<string, { top: Surf; rock: Surf; plants: string[]; small: string[]; sound: string }> = {
  grass: { top: { map: 'grass_lush', tile: 3, tone: 0.3 }, rock: { map: 'rock_cliff', tile: 4, tone: 0.3 }, plants: ['tree_oak_1', 'tree_beech_1', 'tree_oak_2'], small: ['bush_1', 'bush_flowers', 'flower_yellow_group', 'flower_red_group'], sound: 'grass' }, sand: { top: { map: 'sand_beach', tile: 4 }, rock: { map: 'rock_canyon', tile: 5 }, plants: [], small: [], sound: 'sand' }, snow: { top: { map: 'snow', tile: 4 }, rock: { map: 'rock_grey', tile: 4 }, plants: ['tree_pine_snow_1', 'tree_pine_snow_3'], small: [], sound: 'snow' },
  stone: { top: { map: 'flagstone', tile: 2.6, moss: 0.3 }, rock: { map: 'rock_grey', tile: 4 }, plants: [], small: [], sound: 'stone' }, toy: { top: { tint: '#4cc46a', rough: 0.7 }, rock: { tint: '#b9835a', rough: 0.85 }, plants: ['toy_tree_cube_1', 'toy_bush_round_1'], small: ['toy_bush_round_3', 'toy_flower_flax_1'], sound: 'grass' }, lava: { top: { map: 'rock_dark', tile: 4 }, rock: { map: 'lava_crust', tile: 4, glow: '#5a1604', power: 0.6 }, plants: [], small: [], sound: 'stone' },
}
export function makeIsland(g: Game, o: IslandOptions): Platform {
  const r = o.r ?? 5, H = o.h ?? r * 0.9, look = pickNamed(ISLES, o.style ?? 'grass', 'style', 'g.island'), seed = o.seed ?? `${g.seed}/${JSON.stringify(o.at)}`, rng = new Rng(`${seed}/island`), S = surfacesOf(g), n = 36, k0 = rng.range(0, 90), rim = (a: number) => r * (1 + 0.09 * noise2(Math.cos(a) * 1.6 + k0, Math.sin(a) * 1.6) + 0.03 * noise2(Math.cos(a) * 5 + k0, Math.sin(a) * 5)), root = new Object3D()
  const top = new Sheet(S.tile(look.top)), rock = new Sheet(S.tile(look.rock)), ring = (y: number, f: (a: number) => number, sheet: Sheet, uvY: number) => { const out: number[] = []; for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, q = f(a), x = Math.sin(a) * q, z = Math.cos(a) * q; out.push(sheet === top ? sheet.vert(x, y, z, 0, 1, 0, x, -z) : sheet.vert(x, y, z, Math.sin(a), -0.35, Math.cos(a), a * r, uvY)) } return out }, join = (sheet: Sheet, a: number[], b: number[]) => { for (let i = 0; i < n; i++) sheet.idx.push(a[i], b[i], b[i + 1], a[i], b[i + 1], a[i + 1]) }
  const mid = top.vert(0, 0, 0, 0, 1, 0, 0, 0), flat = ring(0, (a) => rim(a) - 0.16, top, 0); for (let i = 0; i < n; i++) top.idx.push(mid, flat[i], flat[i + 1]); const lip = ring(-0.07, (a) => rim(a) - 0.02, top, 0); join(top, flat, lip); const hang = ring(-0.42, (a) => rim(a) - 0.1 + 0.08 * Math.sin(a * 13 + k0), top, 0); join(top, lip, hang)
  let last = ring(-0.3, (a) => rim(a) - 0.16, rock, 0); const steps = 6; for (let j = 1; j <= steps; j++) { const t = j / steps, now = ring(-0.3 - H * t ** 1.15, (a) => Math.max(0.05, rim(a) * (1 - t) ** 0.62 * (1 + 0.22 * noise2(a * 1.9 + j * 3.1, k0 + j))), rock, H * t); join(rock, last, now); last = now }
  for (const [sheet, surf] of [[top, look.top], [rock, look.rock]] as const) { const geo = sheet.geometry(); geo.computeVertexNormals(); const m = new Mesh(geo, S.get(surf)); m.castShadow = m.receiveShadow = true; root.add(m) }
  const dress = o.dress ?? 1, spots: [number, number, number][] = [], place = (name: string, x: number, z: number, s: number) => { if (!g.assets.has('model', name)) return; const m = g.assets.model(name, 'g.island').root.clone(true); m.position.set(x, 0, z); m.rotation.y = rng.range(0, 6); m.scale.setScalar(s); root.add(m) }
  if (dress > 0) { if (r > 3 && look.plants.length) for (let i = 0; i < Math.round(r * r / 26 * dress); i++) { const a = rng.range(0, 6.28), q = r * rng.range(0.45, 0.74); if (spots.some(([x, z]) => Math.hypot(x - Math.sin(a) * q, z - Math.cos(a) * q) < 2.6)) continue; spots.push([Math.sin(a) * q, Math.cos(a) * q, 0.24]); place(rng.pick(look.plants), Math.sin(a) * q, Math.cos(a) * q, rng.range(0.5, 0.7)) } if (look.small.length) for (let i = 0; i < Math.round(r * 1.4 * dress); i++) { const a = rng.range(0, 6.28), q = r * rng.range(0.55, 0.88); place(rng.pick(look.small), Math.sin(a) * q, Math.cos(a) * q, rng.range(0.4, 0.75)) } }
  const e = makeFloat(g, o, `island:${seed},${r},${H},${o.style}`, root), R = g.physics.R, hull: number[] = [], low: number[] = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, q = rim(a) - 0.06; hull.push(Math.sin(a) * q, 0, Math.cos(a) * q, Math.sin(a) * (q - 0.15), -0.5, Math.cos(a) * (q - 0.15)); low.push(Math.sin(a) * q * 0.9, -0.5, Math.cos(a) * q * 0.9) } low.push(0, -0.3 - H, 0)
  e.body = new Body(g.physics, e, { body: o.move ? 'kinematic' : 'static', friction: 0.9 * Math.min(1, o.grip ?? 1), grip: o.grip }, [R.ColliderDesc.convexHull(new Float32Array(hull))!, R.ColliderDesc.convexHull(new Float32Array(low))!, ...spots.map(([x, z, q]) => R.ColliderDesc.cylinder(1.2, q).setTranslation(x, 1.2, z))]); e.data.surface = look.sound; e.data.r = r; return e
}
function makeFloat(g: Game, o: { at: Place; move?: Place[]; seconds?: number }, key: string, root: Object3D): Platform { const up = (p: Place) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), 'g.island at'), pts = [up(o.at), ...(o.move ?? []).map(up)], L = pts.reduce((a, p, i) => a + (i ? p.distanceTo(pts[i - 1]) : 0), 0), e = new Platform(g, { move: o.move, seconds: o.seconds }, pts, key, () => root, [0.1, 0.1, 0.1], L ? L / Math.max(0.2, o.seconds ?? L / 2) : 0); e.body!.remove(); e.name = 'island'; e.addTag('island'); return e }

// ---- springs ----
export interface SpringOptions {
  /** Where it stands. */
  at: Place
  /** Metres it throws people up. Default 5. */
  height?: number
  /** Also throws them this way, metres per second: [x, z]. */
  push?: [number, number]
  /** Width in metres. Default 1.5. */
  size?: number
  color?: Tint
  /** Runs when it throws somebody. */
  bounce?: (who: any) => void
  tag?: string | string[]
}
export function makeSpring(g: Game, o: SpringOptions): Entity {
  const w = o.size ?? 1.5, hue = toColor(o.color ?? '#ff5a4a', new Color()), base = new Maker(1), pad = new Maker(2), coil = new Maker(3); base.paint('#3a4048', 'metal'); base.cylinder(w * 0.5, 0.12, { bevel: 0.04 }).at(0, 0.06, 0); base.paint(hue); base.ring(w * 0.44, 0.05).at(0, 0.12, 0)
  coil.paint('#c4ccd4', 'metal'); const pts: [number, number, number][] = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832 * 3.5; pts.push([Math.sin(a) * w * 0.27, 0.1 + i / 40 * 0.36, Math.cos(a) * w * 0.27]) } coil.tube(pts, 0.035, 7); pad.paint(hue); pad.cylinder(w * 0.47, 0.13, { bevel: 0.05 }).at(0, 0, 0); pad.paint('#fff4d8'); pad.ring(w * 0.27, 0.035).at(0, 0.065, 0)
  const root = new Object3D(), top = finishSculpt(pad, {}, 8), wire = finishSculpt(coil, {}, 8); top.position.y = 0.5; root.add(wire, top); const low = finishSculpt(base, {}, 8); root.add(low); const e = new Rigged(g, { pos: o.at, tag: ['spring', ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: 'spring' }, `spring:${w},${hue.getHexString()}`, root, [low, wire, top]), R = g.physics.R; e.body = new Body(g.physics, e, { body: 'static' }, [R.ColliderDesc.cylinder(0.28, w * 0.47).setTranslation(0, 0.28, 0)]); let t = 9, cool = 0
  e.update = (dt) => {
    t += dt; cool -= dt; const k = t < 0.06 ? -0.34 * t / 0.06 : Math.exp(-t * 5) * Math.cos((t - 0.06) * 26) * (t < 3 ? 0.42 : 0); top.position.y = 0.5 + k; wire.scale.y = (0.5 + k - 0.05) / 0.45
    for (const p of g.entities as any[]) { if (!p.alive || !p.vel || p === e || (!p.mover && p.body?.kind !== 'dynamic')) continue; const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, r = w * 0.5 + (p.radius ?? 0.3) * 0.5, foot = p.pos.y - e.pos.y - (p.mover ? 0 : p.radius ?? 0.4); if (dx * dx + dz * dz > r * r || foot < 0.3 || foot > 0.85 || p.vel.y > 1 || cool > 0) continue
      const v = Math.sqrt(2 * g.physics.gravity * (p.mover ? p.mover.heavy : 1) * (o.height ?? 5)); p.skills?.stop(); p.vel.y = v; if (o.push) { p.vel.x = o.push[0]; p.vel.z = o.push[1] } if (p.mover) { p.mover.free = 0.2; p.mover.grounded = false; p._fresh?.() } t = 0; cool = 0.15; (g as any).sfx?.('bounce', { at: e }); p.emit?.('spring', e); o.bounce?.(p); e.emit('bounce', p) }
  }; return e
}

// ---- traps ----
export interface HazardOptions {
  /** Where it stands, on the ground. */
  at: Place
  rot?: number
  /** Metres: width of spikes and crushers, diameter of saws, length of rollers, beams and flames, height of a swinging blade. */
  size?: number
  /** Health it takes. Default a quarter of what the victim has at most. */
  damage?: number
  /** Metres per second it throws people away. Default 6. */
  push?: number
  /** Travels to these places and back: saws and rollers. */
  move?: Place[]
  /** Seconds for the way, for a swing, or for one turn. */
  seconds?: number
  /** Seconds it is dangerous, and seconds it rests: spikes, crushers, flames, beams. Spikes with off: 0 never go away. */
  on?: number
  off?: number
  /** Where in its rhythm it starts, 0 to 1. Give neighbours different ones. */
  phase?: number
  /** Whom it hurts, by tag. Default 'player'. */
  by?: string
  color?: Tint
  /** Runs when it catches somebody, instead of taking health if it returns false. */
  hit?: (who: any) => any
  tag?: string | string[]
}
export type HazardKind = 'spikes' | 'saw' | 'crusher' | 'blade' | 'roller' | 'fire' | 'laser'
interface Trap { size: number; seconds?: number; on?: number; off?: number; build(m: () => Maker, s: number, hue: Color): Object3D[]; /** Moves its parts. k is how far it is out, 0..1. */ pose(p: Object3D[], k: number, t: number, s: number, o: HazardOptions): void; /** Metres from its deadly part to a body: feet, height, radius; below 0 is caught. */ reach(v: Vector3, h: number, r: number, k: number, t: number, s: number, o: HazardOptions): number; solid?(s: number): [number, number, number, number]; warn?: number }
const IRON = '#aeb6be', DARKIRON = '#4a5058', seg = (v: Vector3, h: number, x: number, y: number, z: number) => Math.hypot(v.x - x, v.z - z, Math.max(0, v.y - y, y - v.y - h)), TRAPS: Record<HazardKind, Trap> = {
  spikes: { size: 2, on: 1.1, off: 1.5, warn: 0.35, build(M, s) { const a = M(), b = M(), n = Math.max(2, Math.round(s / 0.42)); a.paint(DARKIRON, 'metal'); a.box(s, 0.08, s, 0.02).at(0, 0.03, 0); a.paint('#1b1e22'); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) a.cylinder(0.085, 0.01, { bevel: 0, sides: 10 }).at((i - (n - 1) / 2) * s / n, 0.072, (j - (n - 1) / 2) * s / n); b.paint(IRON, 'metal'); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) b.cone(0.075, 0.72, 8).at((i - (n - 1) / 2) * s / n, 0.36, (j - (n - 1) / 2) * s / n); return [finishSculpt(a, {}, 6), finishSculpt(b, {}, 6)] }, pose(p, k) { p[1].position.y = -0.76 + k * 0.8 }, reach(v, _h, r, k, _t, s) { return k < 0.55 ? 9 : Math.max(Math.abs(v.x) - s / 2, Math.abs(v.z) - s / 2, v.y - 0.72) - r * 0.4 } },
  saw: { size: 1.6, build(M, s) { const a = M(), b = M(), R = s / 2, teeth = Math.max(10, Math.round(s * 11)), pts: [number, number][] = []; for (let i = 0; i < teeth; i++) { const q = i / teeth * 6.2832, d = 6.2832 / teeth; pts.push([Math.cos(q) * R * 0.86, Math.sin(q) * R * 0.86], [Math.cos(q + d * 0.72) * R, Math.sin(q + d * 0.72) * R]) } a.paint(IRON, 'metal'); a.plate(pts, 0.05, 0.012); a.paint('#c23b32'); a.cylinder(R * 0.34, 0.1, { bevel: 0.03 }).turn(Math.PI / 2, 0, 0); a.paint(DARKIRON, 'metal'); a.cylinder(R * 0.12, 0.18, { bevel: 0.03 }).turn(Math.PI / 2, 0, 0); b.paint(DARKIRON, 'metal'); b.box(s * 0.7, 0.16, 0.34, 0.03).at(0, 0.05, 0); return [finishSculpt(b, {}, 6), finishSculpt(a, {}, 6)] }, pose(p, _k, t, s, o) { p[1].position.y = s * 0.3; p[1].rotation.z = -t * 9 / Math.max(0.4, s) * (o.seconds && !o.move ? 1.6 / o.seconds : 1) }, reach(v, h, r, _k, _t, s) { return Math.max(Math.hypot(v.x, Math.max(0, v.y - s * 0.3, s * 0.3 - v.y - h)) - s / 2, Math.abs(v.z) - 0.08) - r * 0.75 } },
  crusher: { size: 2, on: 0.7, off: 1.6, warn: 0.4, build(M, s) { const a = M(), b = M(); a.paint('#8b8f96', 'stone'); a.box(s, s * 0.9, s, 0.08).at(0, s * 0.45, 0); a.paint('#e0b02c'); a.box(s + 0.03, 0.16, s + 0.03, 0.02).at(0, s * 0.62, 0); a.paint(IRON, 'metal'); const n = Math.max(2, Math.round(s / 0.4)); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) a.cone(0.09, 0.22, 6).turn(Math.PI, 0, 0).at((i - (n - 1) / 2) * s * 0.8 / Math.max(1, n - 1), -0.1, (j - (n - 1) / 2) * s * 0.8 / Math.max(1, n - 1)); a.paint(DARKIRON, 'metal'); a.cylinder(s * 0.12, 4).at(0, s * 0.9 + 2, 0); b.paint(DARKIRON, 'metal'); b.box(s * 1.1, 0.04, s * 1.1, 0.01).at(0, 0.015, 0); b.paint('#e0b02c'); for (const e of [-1, 1]) { b.box(s * 1.1, 0.012, 0.08, 0).at(0, 0.04, e * s * 0.5); b.box(0.08, 0.012, s * 1.1, 0).at(e * s * 0.5, 0.04, 0) } return [finishSculpt(b, {}, 6), finishSculpt(a, {}, 6)] }, pose(p, k) { p[1].position.y = 0.22 + (1 - k) * 3 }, reach(v, h, r, k, _t, s) { return Math.max(Math.abs(v.x) - s / 2, Math.abs(v.z) - s / 2, 0.05 + (1 - k) * 3 - v.y - h) - r * 0.5 } },
  blade: { size: 4, seconds: 2.6, build(M, s) { const a = M(), b = M(); a.paint(DARKIRON, 'metal'); a.cylinder(0.05, s - 0.9).at(0, -(s - 0.9) / 2, 0); a.paint(IRON, 'metal'); a.group(() => { const p: [number, number][] = [[-0.12, 0.1], [0.12, 0.1]]; for (let i = 0; i <= 12; i++) { const q = -0.95 + i / 12 * 1.9; p.push([Math.sin(-q) * -0.95 * 1, -Math.cos(q) * 0.95 + 0.25]) } a.plate(p.length > 2 ? [p[0], ...p.slice(2), p[1]].reverse() as [number, number][] : p, 0.07, 0.02) }).at(0, -s + 0.75, 0); b.paint('#5a3a26', 'wood'); b.box(0.3, 0.3, 1, 0.04).at(0, 0, 0); return [finishSculpt(b, {}, 6), finishSculpt(a, {}, 6)] }, pose(p, _k, t, s, o) { p[0].position.y = p[1].position.y = s + 0.15; p[1].rotation.z = Math.sin(t * 6.2832 / (o.seconds ?? 2.6)) * 1.05 }, reach(v, h, r, _k, t, s, o) { const a = Math.sin(t * 6.2832 / (o.seconds ?? 2.6)) * 1.05, x = Math.sin(a) * (s - 0.4), y = s + 0.15 - Math.cos(a) * (s - 0.4); return Math.max(seg(v, h, x, y, v.z) - 0.75, Math.abs(v.z) - 0.05) - r * 0.7 } },
  roller: { size: 3, seconds: 1.4, build(M, s) { const a = M(); a.paint('#8a5a38', 'wood'); a.cylinder(0.32, s, { bevel: 0.05, sides: 14 }).turn(0, 0, Math.PI / 2); a.paint(DARKIRON, 'metal'); for (const e of [-0.42, 0, 0.42]) a.cylinder(0.34, 0.1, { bevel: 0.01, sides: 14 }).turn(0, 0, Math.PI / 2).at(e * s, 0, 0); a.paint(IRON, 'metal'); const n = Math.max(3, Math.round(s / 0.45)); for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) a.group(() => a.cone(0.06, 0.24, 6).at(0, 0.42, 0)).turn(j * 1.0472 + (i % 2) * 0.52, 0, 0).at((i - (n - 1) / 2) * s / n, 0, 0); return [finishSculpt(a, {}, 6)] }, pose(p, _k, t, _s, o) { p[0].position.y = 0.52; p[0].rotation.x = t * 6.2832 / (o.move ? 1.1 : o.seconds ?? 1.4) }, reach(v, h, r, _k, _t, s) { return Math.max(Math.hypot(v.z, Math.max(0, v.y - 0.52, 0.52 - v.y - h)) - 0.48, Math.abs(v.x) - s / 2) - r * 0.7 } },
  fire: { size: 3, on: 1.6, off: 1.6, warn: 0.4, build(M) { const a = M(); a.paint(DARKIRON, 'metal'); a.cylinder(0.26, 0.3, { bevel: 0.04, top: 0.2 }).at(0, 0.15, 0); a.paint('#e0702c'); a.ring(0.2, 0.03).at(0, 0.3, 0); return [finishSculpt(a, {}, 6)] }, pose() {}, reach(v, _h, r, k, _t, s) { return k < 0.4 ? 9 : Math.max(Math.hypot(v.x, v.z) - 0.4, v.y - s * k) - r * 0.6 } },
  laser: { size: 4, on: 1.8, off: 1.2, warn: 0.25, build(M, s, hue) { const a = M(), b = M(); a.paint(DARKIRON, 'metal'); for (const e of [-1, 1]) { a.box(0.24, 1.5, 0.24, 0.04).at(e * s / 2, 0.75, 0); a.paint(hue, 'neon'); for (const y of [0.45, 0.95]) a.ball(0.06).at(e * (s / 2 - 0.12), y, 0); a.paint(DARKIRON, 'metal') } b.paint(hue, 'neon'); for (const y of [0.45, 0.95]) b.cylinder(0.022, s - 0.24, { sides: 8, bevel: 0 }).turn(0, 0, Math.PI / 2).at(0, y, 0); return [finishSculpt(a, {}, 6), finishSculpt(b, {}, 6)] }, pose(p, k) { p[1].visible = k > 0.5; p[1].scale.set(1, 1, 1) }, reach(v, h, r, k, _t, s) { return k < 0.5 || v.y > 1.02 || v.y + h < 0.4 ? 9 : Math.max(Math.abs(v.z), Math.abs(v.x) - s / 2) - r * 0.85 } },
}
/** A trap: g.hazard('spikes', { at: [0, 12], phase: 0.5 }). */
export class Hazard extends Rigged {
  /** Turns it on and off. */ armed = true; /** How far it is out, 0 to 1. */ out = 0; private t: number; private parts: Object3D[]; private walk = 0; private way = 1; private readonly pts: Vector3[]; private readonly len: number; private glow?: Glow
  constructor(g: Game, readonly kind: HazardKind, readonly o: HazardOptions) {
    const T = pickNamed(TRAPS, kind, 'hazard', 'g.hazard'), s = o.size ?? T.size, root = new Object3D(); super(g, { pos: o.at, rot: o.rot ?? 0, tag: ['hazard', kind, ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: kind }, `hazard:${kind},${s},${String(o.color ?? '')}`, root, (() => { let n = 0; const l = T.build(() => new Maker(++n), s, toColor(o.color ?? '#ff3b30', new Color())); root.add(...l); return l })()); this.parts = this.moving; const cycle = this.cycle(T)
    this.t = (o.phase ?? 0) * (cycle || o.seconds || T.seconds || 1); this.pts = [this.pos.clone(), ...(o.move ?? []).map((p) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), 'g.hazard move'))]; this.len = this.pts.reduce((a, p, i) => a + (i ? p.distanceTo(this.pts[i - 1]) : 0), 0); this.walk = this.len * (o.phase ?? 0)
    if (kind === 'fire') { this.glow = new Glow(g); for (let i = 0; i < 5; i++) this.glow.flame(this.pos.x, this.pos.y + 0.25 + i * s * 0.17, this.pos.z, 0.42 + i * 0.1, new Color('#ff7a28')); this.glow.halo(this.pos.x, this.pos.y + s * 0.45, this.pos.z, s * 0.9, new Color('#ff8a3c'), 1); const box = new Object3D(); g.scene.add(box); this.glow.finish(box); this.data.box = box }
    if (kind === 'crusher') { const R = g.physics.R; this.body = new Body(g.physics, this, { body: 'kinematic' }, [R.ColliderDesc.cuboid(s / 2, s * 0.45, s / 2).setTranslation(0, 20, 0)]) }
    this.update = (dt) => this.run(dt); this.run(0); footingOf(g).perils.push(this)
  }
  private cycle(T: Trap) { const on = this.o.on ?? T.on ?? 0, off = this.o.off ?? T.off ?? 0; return off > 0 ? on + off : 0 }
  /** How far it is out at a time of its own, 0 to 1. */
  private stage(t: number) { const T = TRAPS[this.kind], cycle = this.cycle(T); if (!cycle) return 1; const on = this.o.on ?? T.on!, q = t % cycle, w = T.warn ?? 0, off = cycle - on; return this.kind === 'crusher' ? (q < off ? 1 - clamp(q / Math.min(off * 0.7, 1.1)) : clamp((q - off) / 0.13) ** 2) : q < off ? (q < 0.25 ? 1 - q / 0.25 : off - q < w ? 0.18 * Math.min(1, (w - off + q) / 0.1) : 0) : clamp((q - off) / 0.09) }
  private get pace() { return this.len / Math.max(0.2, this.o.seconds ?? this.len / 3) }
  /** The place so many metres along its way. */
  private spot(a: number, out: Vector3) { for (let i = 1; i < this.pts.length; i++) { const l = this.pts[i].distanceTo(this.pts[i - 1]); if (a <= l || i === this.pts.length - 1) return out.lerpVectors(this.pts[i - 1], this.pts[i], l ? clamp(a / l) : 0); a -= l } return out.copy(this.pos) }
  /** Will it catch somebody here, now or within so many seconds? Computer players ask, and keep away. */
  hot(x: number, y: number, z: number, r: number, soon: number) {
    if (!this.armed) return false; const T = TRAPS[this.kind], { o, len } = this, s = o.size ?? T.size; _q.copy(this.quat).invert()
    for (const q of [0, soon / 2, soon]) { let a = this.walk + this.way * this.pace * q; a = a > len ? 2 * len - a : Math.abs(a); const at = this.spot(a, _v), t = this.t + q; _v.set(x - at.x, y - at.y, z - at.z).applyQuaternion(_q); if (T.reach(_v, 1.5, r + 0.25, this.stage(t), t, s, o) < 0.1) return true } return false
  }
  private run(dt: number) {
    const T = TRAPS[this.kind], { o, g } = this, s = o.size ?? T.size; if (!this.armed) { this.out = Math.max(0, this.out - dt * 4); T.pose(this.parts, this.out, this.t, s, o); this.burn(); return } this.t += dt; const cycle = this.cycle(T), was = this.out
    if (cycle) { this.out = this.stage(this.t); if (was < 0.5 && this.out >= 0.5 && dt) { (g as any).sfx?.(({ crusher: 'impact_stone', fire: 'flame', laser: 'laser' } as any)[this.kind] ?? 'impact_metal', { at: this, volume: 0.6 }); if (this.kind === 'crusher') (g as any).camera?.shake?.(0.12) } } else this.out = 1
    if (this.len) { this.walk += this.way * this.pace * dt; if (this.walk > this.len) { this.walk = this.len; this.way = -1 } else if (this.walk < 0) { this.walk = 0; this.way = 1 } this.spot(this.walk, this.pos) }
    T.pose(this.parts, this.out, this.t, s, o); if (this.kind === 'crusher') { const c = this.body!.colliders[0]; c.setTranslationWrtParent({ x: 0, y: 0.05 + (1 - this.out) * 3 + s * 0.45, z: 0 }); g.physics.dirty = true } this.burn()
    for (const e of people(g, o.by ?? 'player')) {
      if (Math.abs(e.pos.x - this.pos.x) > 14 || Math.abs(e.pos.z - this.pos.z) > 14 || e.safe > 0) continue; _v.copy(e.pos).sub(this.pos).applyQuaternion(_q.copy(this.quat).invert()); if (T.reach(_v, e.height ?? 1.7, e.radius ?? 0.35, this.out, this.t, s, o) > 0) continue
      if (o.hit?.(e) === false) continue; e.hurt(o.damage ?? Math.max(1, Math.round((e.maxHp || 4) / 4)), { from: this, push: o.push ?? 6, lift: 4.5, kind: this.kind }); e.safe = Math.max(e.safe, 0.8); this.emit('hit', e)
    }
  }
  private burn() { if (!this.glow) return; const b = this.data.box as Object3D; b.visible = this.out > 0.05; b.scale.setScalar(1); this.glow.shine.value = this.out }
  /** @internal */ _dispose() { super._dispose(); this.glow?.dispose(); (this.data.box as Object3D | undefined)?.removeFromParent() }
}

// ---- ways ----
export interface StairsOptions {
  /** Foot of the stairs, in the middle. */
  from: Place
  /** Top of the stairs, in the middle. */
  to: Place
  /** Metres wide. Default 2.4. */
  width?: number
  style?: CourseStyle
  /** Handrails. Default false. */
  rails?: boolean
}
export function makeStairs(g: Game, o: StairsOptions): Entity {
  const a = toVec(o.from, new Vector3(), (x, z) => g.groundAt(x, z), 'g.stairs from'), b = toVec(o.to, new Vector3(), (x, z) => g.groundAt(x, z), 'g.stairs to'), w = o.width ?? 2.4, H = b.y - a.y, L = Math.hypot(b.x - a.x, b.z - a.z), look = lookOf(o.style ?? 'stone', 'g.stairs'); if (H < 0.1) fail(`g.stairs: the top (${b.y.toFixed(1)}) is not above the foot (${a.y.toFixed(1)}).`, 'Give heights: { from: [0, 0, 0], to: [0, 3, 5] }.'); if (L < H * 0.75) fail(`g.stairs: ${H.toFixed(1)} metres up on ${L.toFixed(1)} metres is too steep to climb.`, `Move the top at least ${(H * 0.9).toFixed(1)} metres away from the foot.`)
  const n = Math.max(2, Math.round(H / 0.2)), h = H / n, t = L / n, B = new Bits(surfacesOf(g)); for (let i = 0; i < n; i++) { const top = (i + 1) * h - h / 2, low = Math.max(0, top - h * 2.4); B.box(look.top, w, top - low + (i ? 0 : 0.05), t + 0.02, 0, (top + low) / 2, (i + 0.5) * t, { round: 0.02 }) }
  const slope = Math.atan2(H, L), S = Math.hypot(H, L); for (const e of [-1, 1]) { B.box(look.trim.glow ? look.side : look.trim, 0.16, 0.46, S, e * (w / 2 + 0.04), H / 2 - 0.08, L / 2, { pitch: -slope }); if (o.rails) { const m = Math.max(2, Math.round(S / 1.4)); for (let i = 0; i <= m; i++) B.box(look.side, 0.08, 1, 0.08, e * (w / 2 + 0.04), H * i / m + 0.5, L * i / m); B.box(look.side, 0.1, 0.08, S, e * (w / 2 + 0.04), H / 2 + 1, L / 2, { pitch: -slope }) } }
  const e = new Drawn(g, { pos: a, rot: Math.atan2(b.x - a.x, b.z - a.z), tag: ['stairs'], name: 'stairs' }, `stairs:${++serial}`, () => B.root()), R = g.physics.R, p: number[] = []; for (const x of [-w / 2, w / 2]) p.push(x, -0.3, 0, x, 0, 0, x, H, L, x, H, L + 0.02, x, -0.3, L + 0.02); const shapes = [R.ColliderDesc.convexHull(new Float32Array(p))!]; if (o.rails) for (const s of [-1, 1]) shapes.push(R.ColliderDesc.cuboid(0.06, 0.5, S / 2).setTranslation(s * (w / 2 + 0.04), H / 2 + 0.55, L / 2).setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -slope)))
  e.body = new Body(g.physics, e, { body: 'static', friction: 0.9 }, shapes); e.data.surface = look.sound; return e
}
export interface BridgeOptions {
  /** Metres wide. Default 2.2. */
  width?: number
  /** 'wood' planks between posts, 'rope' hanging between them, 'stone' in an arch, 'metal' or 'scifi'. Default 'wood'. */
  style?: 'wood' | 'rope' | 'stone' | 'metal' | 'scifi'
  /** Metres the middle lies higher (or, below 0, lower) than the ends. Default by style. */
  rise?: number
  /** Default true. */
  rails?: boolean
}
export function makeBridge(g: Game, from: Place, to: Place, o: BridgeOptions = {}): Entity {
  const a = toVec(from, new Vector3(), (x, z) => g.groundAt(x, z), 'g.bridge from'), b = toVec(to, new Vector3(), (x, z) => g.groundAt(x, z), 'g.bridge to'), w = o.width ?? 2.2, style = o.style ?? 'wood', L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 1) fail(`g.bridge: its ends are only ${L.toFixed(1)} metres apart.`, 'Give two places: g.bridge([0, 2, 0], [0, 2, 14]).')
  pickNamed({ wood: 1, rope: 1, stone: 1, metal: 1, scifi: 1 }, style, 'style', 'g.bridge'); const look = LOOKS[style === 'rope' ? 'wood' : style], rise = o.rise ?? (style === 'rope' ? -L * 0.055 : style === 'stone' ? L * 0.09 : style === 'wood' ? L * 0.03 : 0), B = new Bits(surfacesOf(g)), Y = (t: number) => (b.y - a.y) * t + rise * 4 * t * (1 - t), n = Math.max(3, Math.round(L / (style === 'stone' ? 0.7 : 0.34))), R = g.physics.R, shapes: any[] = [], rng = new Rng(`${L.toFixed(2)}`)
  const tilt = (t: number) => -Math.atan2(Y(Math.min(1, t + 0.01)) - Y(Math.max(0, t - 0.01)), L * (Math.min(1, t + 0.01) - Math.max(0, t - 0.01)))
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = Y(t), d = L / n; if (style === 'stone') B.box(look.top, w, 0.4 + 0.5 * Math.abs(t - 0.5) * 2, d / Math.cos(tilt(t)) + 0.02, 0, y - (0.4 + 0.5 * Math.abs(t - 0.5) * 2) / 2, t * L, { pitch: tilt(t), round: 0.01 }); else if (style === 'metal' || style === 'scifi') B.box(look.top, w, 0.12, d + 0.01, 0, y - 0.06, t * L, { pitch: tilt(t), round: 0.01 }); else B.box(look.top, w * rng.range(0.96, 1.02), 0.09, d * 0.9, rng.range(-0.03, 0.03), y - 0.045, t * L, { pitch: tilt(t) + rng.range(-0.02, 0.02), yaw: rng.range(-0.02, 0.02), round: 0.02 }) }
  const m = Math.max(2, Math.ceil(L / 1.6)); for (let i = 0; i < m; i++) { const t0 = i / m, t1 = (i + 1) / m, y0 = Y(t0), y1 = Y(t1), len = Math.hypot(L / m, y1 - y0), q = -Math.atan2(y1 - y0, L / m), mid = (t0 + t1) / 2; shapes.push(R.ColliderDesc.cuboid(w / 2, 0.15, len / 2 + 0.03).setTranslation(0, (y0 + y1) / 2 - 0.15 / Math.cos(q), mid * L).setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), q))); if (style !== 'stone' && style !== 'rope') for (const e of [-1, 1]) B.box(look.side, 0.14, 0.22, len + 0.04, e * (w / 2 - 0.12), (y0 + y1) / 2 - 0.2, mid * L, { pitch: q }) }
  if (o.rails !== false) for (const e of [-1, 1]) { const x = e * (w / 2 - 0.05), k = Math.max(2, Math.round(L / (style === 'rope' ? 1.7 : 2))), H = style === 'stone' ? 0.8 : 1.05; for (let i = 0; i <= k; i++) { const t = i / k, end = i === 0 || i === k; B.box(style === 'stone' ? look.trim : look.side, end ? 0.2 : 0.1, H + (end ? 0.25 : 0), end ? 0.2 : 0.1, x, Y(t) + H / 2 - 0.1, clamp(t * L, 0.06, L - 0.06)) } for (const h of style === 'rope' ? [H * 0.95, H * 0.5] : style === 'stone' ? [] : [H - 0.06, H * 0.5]) for (let i = 0; i < k * 3; i++) { const t0 = i / (k * 3), t1 = (i + 1) / (k * 3), sag = (t: number) => style === 'rope' ? Math.sin((t * k % 1) * Math.PI) * -0.1 : 0, y0 = Y(t0) + h + sag(t0), y1 = Y(t1) + h + sag(t1 - 1e-6), len = Math.hypot(L / (k * 3), y1 - y0); B.box(style === 'rope' ? { map: 'rope', tile: 0.5, tint: '#d8b888' } : look.side, style === 'rope' ? 0.05 : 0.07, style === 'rope' ? 0.05 : 0.08, len + 0.02, x, (y0 + y1) / 2, (t0 + t1) / 2 * L, { pitch: -Math.atan2(y1 - y0, L / (k * 3)), round: style === 'rope' ? 0.02 : 0.015 }) }
    for (let i = 0; i < m; i++) { const t0 = i / m, t1 = (i + 1) / m, y0 = Y(t0), y1 = Y(t1), q = -Math.atan2(y1 - y0, L / m); if (style === 'stone') B.box(look.side, 0.22, 0.7, Math.hypot(L / m, y1 - y0) + 0.03, x, (y0 + y1) / 2 + 0.32, (t0 + t1) / 2 * L, { pitch: q }); shapes.push(R.ColliderDesc.cuboid(0.06, 0.55, L / m / 2 + 0.03).setTranslation(x, (y0 + y1) / 2 + 0.5, (t0 + t1) / 2 * L).setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), q))) } }
  const e = new Drawn(g, { pos: a, rot: Math.atan2(b.x - a.x, b.z - a.z), tag: ['bridge'], name: 'bridge' }, `bridge:${++serial}`, () => B.root()); e.body = new Body(g.physics, e, { body: 'static', friction: 0.9 }, shapes); e.data.surface = look.sound; return e
}
export interface FenceOptions {
  /** Joins the last point to the first. */
  closed?: boolean
  /** Leaves gaps, in metres along the fence: [[4, 6]] leaves a gate from 4 to 6. */
  gaps?: [number, number][]
  /** Scale of the pieces. Default 1. */
  scale?: number
  /** Metres it keeps people from climbing over. Default its own height or 1.2. */
  tall?: number
}
export interface Fence { posts: Vector3[]; length: number; remove(): void }
const FENCES: Record<string, { post: Surf; rail: Surf; h: number; every: number; rails: number[]; w: number; pickets?: number }> = { rails: { post: LOOKS.wood.side, rail: LOOKS.wood.side, h: 1.15, every: 2.2, rails: [0.45, 0.85], w: 0.13 }, picket: { post: { tint: '#f4f2ec', rough: 0.7 }, rail: { tint: '#f4f2ec', rough: 0.7 }, h: 1, every: 2, rails: [0.3, 0.75], w: 0.1, pickets: 0.17 }, palisade: { post: { map: 'log_wall', tile: 2.4 }, rail: LOOKS.wood.side, h: 2.6, every: 2.4, rails: [0.8, 1.9], w: 0.22, pickets: 0.24 }, wire: { post: { tint: '#8a9098', metal: 0.7, rough: 0.45 }, rail: { tint: '#8a9098', metal: 0.7, rough: 0.45 }, h: 2, every: 2.5, rails: [0.06, 1.95], w: 0.07 }, stone: { post: LOOKS.stone.trim, rail: LOOKS.stone.side, h: 1.1, every: 3, rails: [], w: 0.42 }, hedge: { post: { map: 'hedge', tile: 1.6 }, rail: { map: 'hedge', tile: 1.6 }, h: 1.3, every: 3, rails: [], w: 0.7 } }
/** A fence along a line, over hill and dale. name: 'rails', 'picket', 'palisade', 'wire', 'stone', 'hedge', or a library model such as 'fence_wood'. */
export function makeFence(g: Game, points: Place[], name = 'rails', o: FenceOptions = {}): Fence {
  if (!Array.isArray(points) || points.length < 2) fail('g.fence needs at least two points.', "Example: g.fence([[0, 0], [12, 0], [12, 8]], 'rails')."); const own = FENCES[name], model = !own && g.assets.has('model', name); if (!own && !model) pickNamed(FENCES, name, 'fence', 'g.fence')
  const k = o.scale ?? 1, P = points.map((p) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), 'g.fence')), Y = (x: number, z: number, y: number) => { const v = g.groundAt(x, z); return Number.isFinite(v) ? Math.max(v, y - 50) : y }; if (o.closed) P.push(P[0].clone()); const size = model ? g.assets.meta('model', name)!.size! : [own!.every, own!.h, own!.w], every = size[0] * k, tall = o.tall ?? Math.max(size[1] * k, 1.2), B = new Bits(surfacesOf(g)), R = g.physics.R, shapes: any[] = [], posts: Vector3[] = [], models = new Object3D(); let run = 0
  const inGap = (a: number, b: number) => (o.gaps ?? []).some(([x, y]) => b > x + 0.05 && a < y - 0.05)
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 0.05) continue; const n = Math.max(1, Math.round(L / every)), s = L / n, yaw = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2
    for (let j = 0; j < n; j++) {
      const t0 = j / n, t1 = (j + 1) / n, x0 = a.x + (b.x - a.x) * t0, z0 = a.z + (b.z - a.z) * t0, x1 = a.x + (b.x - a.x) * t1, z1 = a.z + (b.z - a.z) * t1, y0 = Y(x0, z0, a.y), y1 = Y(x1, z1, b.y), gap = inGap(run + t0 * L, run + t1 * L), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2, len = Math.hypot(s, y1 - y0), roll = Math.atan2(y1 - y0, s)
      const post = (x: number, y: number, z: number) => { posts.push(new Vector3(x, y, z)); if (own && name !== 'hedge') B.box(own.post, own.w * k * 1.15, (own.h + 0.35) * k, own.w * k * 1.15, x, y + (own.h - 0.2) * k / 2, z, { yaw }) }; if (!gap || (j && !inGap(run + (t0 - 1 / n) * L, run + t0 * L)) || !j) post(x0, y0, z0); if (i === P.length - 2 && j === n - 1 && !o.closed) post(x1, y1, z1); if (gap) continue
      if (model) { const m = g.assets.model(name, 'g.fence').root.clone(true); m.position.set(cx, cy, cz); m.rotation.set(0, yaw, roll, 'YXZ'); m.scale.set(len / size[0], k, k); models.add(m) }
      else if (own!.rails.length) { for (const r of own!.rails) B.box(own!.rail, len, 0.09 * k, 0.06 * k, cx, cy + r * k, cz, { yaw, roll }); if (own!.pickets) for (let q = 0; q < Math.floor(s / own!.pickets / k); q++) { const f = (q + 0.5) / Math.floor(s / own!.pickets / k), w = own!.pickets * k * (name === 'palisade' ? 0.96 : 0.55); B.box(own!.post, w, own!.h * k * (1 + (q % 2) * 0.03), name === 'palisade' ? w : 0.03 * k, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + own!.h * k / 2, z0 + (z1 - z0) * f, { yaw }) } if (name === 'wire') B.sheet({ map: 'fence_chainlink', tile: 0.6, both: true, cut: true } as Surf).quad([x0, y0 + 0.05, z0], [x1, y1 + 0.05, z1], [x1, y1 + own!.h * k, z1], [x0, y0 + own!.h * k, z0], [-(z1 - z0) / s, 0, (x1 - x0) / s], [0, 0, s, 0, s, own!.h * k, 0, own!.h * k]) }
      else { B.box(own!.rail, len + (name === 'hedge' ? 0.1 : 0), (own!.h + 0.3) * k, own!.w * k * 0.85, cx, cy + (own!.h - 0.3) * k / 2, cz, { yaw, roll, round: name === 'hedge' ? 0.16 : 0.05 }); if (name === 'stone') B.box(own!.post, len, 0.14 * k, own!.w * k * 1.15, cx, cy + own!.h * k, cz, { yaw, roll }) }
      shapes.push(R.ColliderDesc.cuboid(len / 2, tall / 2, Math.max(0.06, size[2] * k / 2)).setTranslation(cx, cy + tall / 2, cz).setRotation(new Quaternion().setFromAxisAngle(UP, yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll))))
    } run += L
  }
  const root = B.root(); if (models.children.length) root.add(models); const e = new Drawn(g, { pos: [0, 0, 0], tag: ['fence'], name: 'fence' }, `fence:${++serial}`, () => root, 900); e.body = new Body(g.physics, e, { body: 'static' }, shapes); return { posts, length: run, remove: () => e.remove() }
}

// ---- arenas ----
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

