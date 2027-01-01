import { BoxGeometry, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Mesh, Object3D, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity, standing, type EntityOptions } from '../core/entity'
import { check, fail, legless } from '../core/errors'
import { farIn, partsOf, type Part, type Slot } from '../render/batch'
import type { MaterialLike } from '../render/materials'
import type { BodyOptions } from '../physics/physics'
import type { ModelData } from '../core/assets'
import type { Lamp } from '../render/renderer'
import type { Tint } from '../core/math'
import type { HeroOptions } from '../char/skills'
import type { Hero } from '../char/hero'
import type { Player } from '../input/input'
import type { Motor, MotorLights } from '../kit/garage/motor'

export interface PropOptions extends EntityOptions, BodyOptions, HeroOptions {
  /** Recolours or replaces the surface. */
  mat?: MaterialLike
  /** Casts a shadow. Default true. 'drop' adds a soft round one straight below, for what flies, falls or hovers. */
  shadow?: boolean | 'drop'
  /** Makes it this many metres tall, whatever the model's own size. */
  tall?: number
  /** Metres from which on it is not drawn: for small things that nobody misses from afar. Default 400; in a land of over 1200 m until it is a pixel small. */
  far?: number
  /** Lights the lamp, candle or torch: true, or a colour. Its place comes from the model. */
  lit?: boolean | Tint
  /** Paint of a realistic vehicle (real_sedan, real_pickup …), and its second colour. */
  color?: Tint
  accent?: Tint
  /** Rust, dirt and dents of a realistic vehicle: 0 is new, 0.5 in daily use, 1 a hulk. */
  wear?: number
  /** Lamps of a realistic vehicle: true for head and tail lights, or { head, tail, hazard, alarm … }. */
  lights?: boolean | MotorLights
  /** A burnt-out vehicle without its glass. */
  wreck?: boolean
}
export interface ShapeOptions extends EntityOptions, BodyOptions, HeroOptions {
  /** Metres from which on it is not drawn. Default 400; in a land of over 1200 m until it is a pixel small. */
  far?: number
  /** Metres: one number, or [width, height, depth]. */
  size?: number | [number, number, number]
  /** Radius, for round shapes. */
  r?: number
  /** Height, for cylinders, cones and capsules. */
  h?: number
  /** A colour, a library material name, or options: './geco docs materials'. */
  mat?: MaterialLike
  /** Rounds the edges by this many metres. Default a little, which catches the light. */
  round?: number
  /** Casts a shadow. Default true. 'drop' adds a soft round one straight below. */
  shadow?: boolean | 'drop'
}
/** Something with legs: control says who steers it. */
export type Steered = { control: boolean | Player }
const _m = new Matrix4()

/** A thing drawn in a batch with its copies until you touch its object. */
export class Prop extends Entity {
  slot: Slot | null = null
  /** @internal how the model says it moves */ how?: { hinge?: { part?: string; axis: 'x' | 'y' | 'z'; open: number }; slide?: { part?: string; axis: 'x' | 'y' | 'z'; by: number }; press?: { part: string; down: number }; spin?: { part: string; axis: 'x' | 'y' | 'z' } }
  /** The lamp of a lantern made with lit: true. */ lamp?: Lamp
  /** Is its lid, door or gate open? */ isOpen = false
  /** @internal A tree: its crown fades while it hides the player. */ tree = false
  private rest?: number
  /** Opens a chest, a door, a gate, or pushes a button down, as the model is made to. close() undoes it. Can be awaited. */
  open(seconds: number | unknown = 0.55): Promise<unknown> { return this.swing(true, typeof seconds === 'number' ? seconds : 0.55) }
  /** Shuts it again. */
  close(seconds = 0.45): Promise<unknown> { return this.swing(false, seconds) }
  private swing(on: boolean, seconds: number): Promise<unknown> {
    const h = this.how ?? {}, m = h.hinge ?? h.slide ?? h.press; if (!m) fail(`${this.label} cannot be opened: the model has no lid, door or button that moves.`, "Models that open: ./geco find chest door gate button. For your own model tween a part: g.tween(e.part('lid').rotation, { x: -1.6 }, 0.5).")
    if (on === this.isOpen) return Promise.resolve(); this.isOpen = on; const name = (m as any).part as string | undefined, ob: any = name ? this.part(name) : null, axis = h.press ? 'y' : (m as any).axis as 'x' | 'y' | 'z', by = h.hinge ? h.hinge.open : h.slide ? h.slide.by : -h.press!.down, o = { ease: on ? 'back' : 'inOut' } as any
    this.g.sfx?.(h.press ? 'switch' : name === 'lid' ? 'chest' : on ? 'door_open' : 'door_close', { at: this, volume: 0.6 }); this.emit(on ? 'open' : 'close')
    if (ob) { const to = h.hinge ? ob.rotation : ob.position; this.rest ??= to[axis] as number; return this.g.tween(to, { [axis]: this.rest + (on ? by : 0) }, seconds, o) as any }
    if (h.hinge) { this.rest ??= this.yaw; return this.g.tween(this, { yaw: this.rest + (on ? by : 0) }, seconds, o) as any }
    this.rest ??= 0; const from = this.pos.clone(), way = new Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0).applyQuaternion(this.quat).multiplyScalar(on ? by : -by); return this.g.tween(this.pos, { x: from.x + way.x, y: from.y + way.y, z: from.z + way.z }, seconds, o) as any
  }
  /** Keeps the blades of a windmill, a fan or a saw turning, in radians per second. 0 stops them. */
  spin(speed = 1) { const s = this.how?.spin; if (!s) fail(`${this.label} has nothing that spins.`, "Turn a part yourself: g.frame((dt) => { e.part('wheel').rotation.x += dt })."); const ob = this.part(s!.part) as any, was = this._ob.userData.spin; this._ob.userData.spin = speed; if (was === undefined) this.g.frame((dt) => { ob.rotation[s!.axis] += (this._ob.userData.spin ?? 0) * dt }) ; return this }
  constructor(g: Game, o: EntityOptions, private key: string, private parts: () => Part[], private real: () => Object3D, far = farIn(g)) { super(g, o, new Object3D()); this.far = (o as PropOptions).far ?? far; this.dropShadow = (o as PropOptions).shadow === 'drop'; this.casts = (o as PropOptions).shadow !== false }
  /** @internal What all that are made alike have in common, and one of them as it was made. */ get _like() { return this.key } /** @internal */ _made() { return this.real() }
  private readonly casts: boolean
  readonly far: number; private shown = true; private turn = 0
  /** @internal */ _batch() { this._place(1); this._ob.updateMatrix(); this._ob.matrixWorld.copy(this._ob.matrix); this.slot = this.g.batches.add(`${this.key}|${this.far}`, this.parts, this._ob.matrix, this.far, this.tree, !!this.body && this.body.kind !== 'static'); this._aside() }
  /** Its own three.js object. Reading this takes it out of the batch, so change it freely. */
  get object(): Object3D {
    if (this.slot) {
      this.g.batches.remove(this.slot); this.slot = null; this._back()
      // Animating a part makes a private copy. Keep the instance's shadow
      // setting when the model would otherwise start casting one again.
      const copy = this.real()
      if (!this.casts) copy.traverse((o) => { o.castShadow = false })
      for (const c of copy.children.slice()) this._ob.add(c)
      this._whole()
    }
    return this._ob
  }
  _place(alpha: number) { super._place(alpha); if (!this.slot || !this._moved && this.shown === this._ob.visible && this.turn === this.slot.turn /* nobody else has moved it, as a replay does */) return; this._ob.updateMatrix(); this._ob.matrixWorld.copy(this._ob.matrix); if (!(this.shown = this._ob.visible)) _m.makeScale(0, 0, 0); this.g.batches.move(this.slot, this.shown ? this._ob.matrix : _m); this.turn = this.slot.turn }
  /** @internal */ _alone() { return this.slot ? this.real() : undefined } /** @internal */ _lend(to: Matrix4) { if (this.slot) this.g.batches.move(this.slot, to) }
  /** @internal */ _dispose() { if (this.slot) { this.g.batches.remove(this.slot); this.slot = null } }
}

/** A box whose edges are rounded and whose texture keeps its real size. */
export function boxGeometry(w: number, h: number, d: number, r = 0, tile = 2): BufferGeometry {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01)
  const seg = r > 0 ? 3 : 1, g = new BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, half = new Vector3(w / 2, h / 2, d / 2), v = new Vector3(), c = new Vector3(), nn = new Vector3()
  for (let i = 0; i < p.count; i++) {
    nn.fromBufferAttribute(n as any, i); v.fromBufferAttribute(p as any, i)
    if (r > 0) { // corners sit on the inner box plus a sphere
      const snap = (x: number, H: number) => Math.abs(x) > 0.49 ? Math.sign(x) * H : Math.sign(x) * (H - r)
      v.set(snap(v.x, half.x), snap(v.y, half.y), snap(v.z, half.z)); c.set(Math.max(-half.x + r, Math.min(half.x - r, v.x)), Math.max(-half.y + r, Math.min(half.y - r, v.y)), Math.max(-half.z + r, Math.min(half.z - r, v.z)))
      const off = v.clone().sub(c); if (off.lengthSq() > 1e-12) { off.normalize(); v.copy(c).addScaledVector(off, r); n.setXYZ(i, off.x, off.y, off.z) }
    } else v.multiply(half).multiplyScalar(2)
    p.setXYZ(i, v.x, v.y, v.z)
    const X = Math.abs(nn.x) > 0.5, Y = !X && Math.abs(nn.y) > 0.5, a = X ? -v.z * Math.sign(nn.x) : Y ? v.x : v.x * Math.sign(nn.z), b = Y ? -v.z : v.y; if (tile) uv.setXY(i, a / tile, b / tile); else uv.setXY(i, a / (X ? d : w) + 0.5, b / (Y ? d : h) + 0.5) // 0: every side shows the whole picture
  }
  g.computeBoundingBox(); g.computeBoundingSphere(); return g
}
function rampGeometry(w: number, h: number, d: number, tile: number) {
  const x = w / 2, y = h / 2, z = d / 2, g = new BufferGeometry(), pos: number[] = [], uv: number[] = []
  const quad = (a: number[], b: number[], c: number[], e: number[], uw: number, uh: number) => { for (const [q, s, t] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [e, 0, 1]] as any) { pos.push(...q); uv.push(s * uw / tile, t * uh / tile) } }
  const tri = (a: number[], b: number[], c: number[]) => { for (const q of [a, b, c]) { pos.push(...q); uv.push(q[2] / tile, q[1] / tile) } }
  quad([-x, -y, -z], [-x, y, z], [x, y, z], [x, -y, -z], Math.hypot(h, d), w); quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], w, d); quad([x, -y, z], [x, y, z], [-x, y, z], [-x, -y, z], h, w)
  tri([-x, -y, -z], [-x, -y, z], [-x, y, z]); tri([x, -y, -z], [x, y, z], [x, -y, z])
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
/** Round shapes: the side wraps the texture round; the flat ends show it straight, at the same size. */
function roundUv(g: BufferGeometry, u: number, v: number, tile: number) { const a = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < a.count; i++) if (Math.abs(n.getY(i)) > 0.999) a.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g }
function scaleUv(g: BufferGeometry, u: number, v: number) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g }

const shapes: Record<string, (o: ShapeOptions, tile: number) => { geo: BufferGeometry; key: string; body: BodyOptions['shape']; half: number }> = {
  box(o, tile) { const s = o.size ?? 1, [w, h, d] = typeof s === 'number' ? [s, s, s] : s, r = o.round ?? Math.min(0.04, Math.min(w, h, d) * 0.12); return { geo: boxGeometry(w, h, d, r, tile), key: `box${w},${h},${d},${r}`, body: 'box', half: h / 2 } },
  ramp(o, tile) { const s = o.size ?? [2, 1, 3], [w, h, d] = typeof s === 'number' ? [s, s, s] : s; return { geo: rampGeometry(w, h, d, tile), key: `ramp${w},${h},${d}`, body: 'hull', half: h / 2 } },
  ball(o, tile) { const r = o.r ?? (typeof o.size === 'number' ? o.size / 2 : 0.5); return { geo: scaleUv(new SphereGeometry(r, 32, 20), 6.28 * r / tile, 3.14 * r / tile), key: `ball${r}`, body: 'ball', half: r } },
  cylinder(o, tile) { const r = o.r ?? 0.5, h = o.h ?? 1; return { geo: roundUv(new CylinderGeometry(r, r, h, Math.min(64, 20 + Math.round(r * 8))), Math.max(1, Math.round(6.28 * r / tile)), h / tile, tile), key: `cyl${r},${h}`, body: 'cylinder', half: h / 2 } },
  cone(o, tile) { const r = o.r ?? 0.5, h = o.h ?? 1; return { geo: roundUv(new ConeGeometry(r, h, 28), Math.max(1, Math.round(6.28 * r / tile)), h / tile, tile), key: `cone${r},${h}`, body: 'cone', half: h / 2 } },
  capsule(o, tile) { const r = o.r ?? 0.4, h = o.h ?? 1.6; return { geo: scaleUv(new CapsuleGeometry(r, Math.max(0.001, h - 2 * r), 8, 24), 6.28 * r / tile, h / tile), key: `cap${r},${h}`, body: 'capsule', half: h / 2 } },
  ring(o) { const r = o.r ?? 1, t = o.h ?? 0.15; return { geo: new TorusGeometry(r, t, 14, 48), key: `ring${r},${t}`, body: 'mesh', half: r + t } },
  plane(o, tile) { const s = o.size ?? 1, [w, , d] = typeof s === 'number' ? [s, s, s] : s; const g = scaleUv(new PlaneGeometry(w, d), w / tile, d / tile); g.rotateX(-Math.PI / 2); return { geo: g, key: `plane${w},${d}`, body: 'box', half: 0 } },
}
/** The realistic vehicles. */
export type MotorName = 'real_sedan' | 'real_police_car' | 'real_pickup' | 'real_van' | 'real_ambulance' | 'real_truck' | 'real_jeep' | 'real_bus' | 'real_tractor' | 'real_forklift' | 'real_snowcat' | 'real_motorbike' | 'real_helicopter' | 'real_boat'
declare module '../game' {
  interface Game {
    /** @internal gives a model legs */ _hero(o: PropOptions, real: () => Object3D, where: string): Hero
    prop(name: string, o: PropOptions & Steered): Hero
    /** Places a library model. It stands on pos and is solid unless you say body: 'none'. Search names with ./geco find */
    prop(name: MotorName, o?: PropOptions): Motor
    prop(name: string, o?: PropOptions): Prop
    /** @internal */ _park?(name: string, o: PropOptions): Motor
    /** A box, centred on pos. */ box(o: ShapeOptions & Steered): Hero; box(o: ShapeOptions): Prop
    /** A ball, centred on pos. */ ball(o: ShapeOptions & Steered): Hero; ball(o: ShapeOptions): Prop
    cylinder(o: ShapeOptions & Steered): Hero; cylinder(o: ShapeOptions): Prop
    cone(o: ShapeOptions & Steered): Hero; cone(o: ShapeOptions): Prop
    capsule(o: ShapeOptions & Steered): Hero; capsule(o: ShapeOptions): Prop
    /** A ring standing upright: r is its radius, h its thickness. */ ring(o: ShapeOptions): Prop
    /** A slope rising towards +Z. */ ramp(o: ShapeOptions): Prop
    /** A flat sheet facing up. */ plane(o: ShapeOptions): Prop
    /** Your own geometry, drawn in batches like everything else. */ mesh(geometry: BufferGeometry, o?: ShapeOptions): Prop
  }
}
/** A model as one sees it from close by, without its simpler versions. */
export const nearOf = (md: ModelData) => { const c = md.root.clone(true); for (const k of [...c.children]) if (/_lod\d$/.test(k.name)) c.remove(k); return c }
/** Steepest slope, in radians, on which whoever plays finds hold on the roofs of the library: they are steeper than the hills one walks on. */
export const TILES = 1
/** Makes a model of the library solid as one sees it: by its pieces if the catalogue has them, else by its shape. */
export function solidAs(g: Game, e: Entity, md: ModelData, o: BodyOptions = {}) {
  const { solid, col } = md.meta; if (solid) e.data.steep = TILES; return g.physics.add(e, { shape: (col === 'none' ? 'box' : col ?? 'auto') as BodyOptions['shape'], ...o }, solid ?? nearOf(md))
}
/** What a tree bumps into: its trunk, not its crown. */
const trunkOf = ([r, h]: [number, number] = [0.3, 2.5]) => new Mesh(new CylinderGeometry(r, r, h, 8).translate(0, h / 2, 0))
export const propsPlugin: Plugin = {
  name: 'props',
  install(g) {
    const make = (kind: string, o: ShapeOptions) => {
      const opt = check(o ?? {}, 'ShapeOptions', `g.${kind}`), mat = g.materials.get(opt.mat, `g.${kind} mat`), tile = mat.userData.tile ?? 2, s = shapes[kind](opt, tile)
      return finish(opt, s.geo, `${s.key}|${mat.uuid}|${opt.shadow !== false}`, mat, s.body, s.half, `g.${kind}`)
    }
    const finish = (opt: ShapeOptions, geo: BufferGeometry, key: string, mat: any, body: BodyOptions['shape'], half: number, where: string) => {
      const o = { ...opt }, rests = Array.isArray(o.pos) && o.pos.length === 2; if (rests) { const [x, z] = o.pos as number[]; o.pos = [x, g.groundAt(x, z) + half, z] }
      const mesh = () => { const m = new Mesh(geo, mat); m.castShadow = opt.shadow !== false && !mat.transparent; m.receiveShadow = true; const h = new Object3D(); h.add(m); return h }
      if (opt.control !== undefined) return g._hero(opt, mesh, where); legless(opt, where)
      const e = new Prop(g, o, key, () => partsOf(mesh(), opt.shadow !== false), mesh); e._rests = rests
      if (opt.body !== 'none') { const h = mesh(); g.physics.add(e, { shape: body, ...opt }, h) }
      void where; e._batch(); return e
    }
    for (const k of Object.keys(shapes)) (g as any)[k] = (o: ShapeOptions) => make(k, o)
    g.mesh = (geometry, o = {}) => {
      if (!(geometry as any)?.isBufferGeometry) fail('g.mesh() needs a three.js geometry first.', 'Example: g.mesh(new THREE.TorusKnotGeometry(1, 0.3), { mat: "gold", pos: [0, 2, 0] }).')
      check(o, 'ShapeOptions', 'g.mesh'); const mat = g.materials.get(o.mat, 'g.mesh mat'); geometry.computeBoundingBox()
      return finish(o, geometry, `${geometry.uuid}|${mat.uuid}`, mat, o.shape ?? 'auto', -geometry.boundingBox!.min.y, 'g.mesh')
    }
    g.prop = ((name: string, o: PropOptions = {}) => {
      if (typeof name !== 'string') fail('g.prop() needs a model name first.', name && typeof name === 'object' ? 'What g.model made is placed by its own call: tower.put({ pos: [2, 3] }).' : "Example: g.prop('barrel', { pos: [2, 3] }). Search names with: ./geco find barrel")
      check(o, 'PropOptions', `g.prop('${name}')`); const md = g.assets.model(name, 'g.prop'), opt = { ...standing(o) }
      if (md.meta.motor && o.control === undefined && o.mat === undefined) { legless(o, `g.prop('${name}')`); return g._park!(name, o.tall ? { ...o, tall: undefined, scale: o.tall / md.meta.size![1] } : o) }
      for (const k of ['color', 'accent', 'wear', 'lights', 'wreck'] as const) if (o[k] !== undefined && !md.meta.motor) fail(`g.prop('${name}'): only the realistic vehicles (real_sedan, real_pickup …) take ${k}.`, k === 'color' || k === 'accent' ? "For other models: { mat: '#a03020' }, or e.tint('#a03020')." : k === 'wear' ? 'For other models: e.wear(0.5).' : k === 'lights' ? 'A lamp is lit with { lit: true }.' : 'Leave it out.')
      if (opt.tall && md.meta.size) opt.scale = opt.tall / md.meta.size[1]
      if (!opt.name) opt.name = name; delete opt.lit
      const mat = o.mat !== undefined ? g.materials.get(o.mat, `g.prop('${name}') mat`) : null
      const real = () => { const c = nearOf(md); if (mat) c.traverse((x) => { if ((x as Mesh).isMesh) (x as Mesh).material = mat }); return c }
      if (o.control !== undefined) return g._hero(opt, real, `g.prop('${name}')`); legless(o, `g.prop('${name}')`)
      const e = new Prop(g, opt, `${name}|${mat?.uuid ?? ''}|${o.shadow !== false}`, () => { const p = partsOf(md.root, o.shadow !== false); if (mat) for (const x of p) x.material = mat; return p }, real)
      const col = md.meta.col ?? 'auto'; e.tree = col === 'trunk'
      if (md.meta.solid && !o.shape && (o.body ?? 'static') === 'static') solidAs(g, e, md, o); else if (o.body !== 'none' && !(o.body === undefined && col === 'none')) g.physics.add(e, { shape: (col === 'trunk' ? 'cylinder' : o.body === 'dynamic' && col === 'mesh' ? 'hull' : col === 'none' ? 'box' : col) as any, ...o }, col === 'trunk' && !o.shape ? trunkOf(md.meta.trunk) : real())
      e._batch(); e.how = md.meta as any
      if (o.lit) {
        const at = md.meta.light ?? [0, (md.meta.size?.[1] ?? 1) * 0.8, 0], fire = /candle|torch|fire|brazier|candelabra|chandelier|lantern/.test(name), k = typeof o.scale === 'number' ? o.scale : opt.scale as number ?? 1, p = new Vector3(at[0], at[1], at[2]).multiplyScalar(k).applyQuaternion(e.quat).add(e.pos)
        e.lamp = g.light({ pos: [p.x, p.y, p.z], color: o.lit === true ? fire ? '#ffb066' : '#ffe9c4' : o.lit, power: 1, range: /candle\b|candle_/.test(name) ? 5 : 9, flicker: fire ? 0.35 : 0, glow: true })
      }
      return e
    }) as Game['prop']
  },
}
