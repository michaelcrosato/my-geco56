// Stylised vehicles built from code: every kind in several shapes, with a driver, lamps, number and moving parts.
import { BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, Group, Mesh, Object3D, SkinnedMesh, Vector3 } from 'three'
import type { Game } from '../../game'
import { fail, pickNamed, suggest } from '../../core/errors'
import { flat, full } from '../../core/flat'
import { Kept } from '../../core/kept'
import { Rng, type Tint } from '../../core/math'
import { Shader } from '../../gpu/shader'
import { atDetail, LIGHT, paintMaterial, renumber, Shop, weld, type Mark, type P3, type PaintUniforms } from './bodyshop'
import { SHAPES } from './shapes'
import type { Built, Maker } from './parts'
import { DRIVERS } from './driver'
import type { VehicleKind } from '../vehicle'
import type { MotorModel } from './motor'

export interface WheelRig { node: Object3D; r: number; x: number; y: number; z: number; steer: boolean; spin: number; drop: number; lean: boolean }
/** The moving parts of a vehicle's model. */
export interface VehicleRig {
  chassis: Object3D; wheels: WheelRig[]; /** Width, height, length. */ size: Vector3; ride: number; /** Its middle, if that is not half its height above its feet. */ mid?: Vector3; /** Metres of a boat below its waterline: a number, for what is drawn turns its screw and is coarser on weak devices. */ keel?: number
  /** Put a character here; pose is the move it should play. */ seat: Object3D; pose: string
  /** Where smoke comes out, from the vehicle's middle. */ exhausts: Vector3[]; flames: Object3D[]
  rotors: { node: Object3D; axis: Vector3; speed: number }[]
  steering?: Object3D; driver?: Object3D; head?: Object3D; bars?: Object3D; turret?: Object3D; barrel?: Object3D; barrelZ: number
  muzzle?: { pivot: P3; length: number }; paint?: PaintUniforms; mesh?: SkinnedMesh; squash?: boolean
  /** Simpler geometry for farther away, nearest first. */ lods?: BufferGeometry[]; /** One of the library's realistic vehicles. */ motor?: MotorModel
}
export interface VehicleModelOptions {
  /** What to build. Default 'kart'. */
  kind?: VehicleKind
  /** Paint. Left out, the seed picks a pair of colours that go together. */
  color?: Tint
  /** Second colour, for stripes, rims and the driver's suit. */
  accent?: Tint
  /** Shape: see ./geco docs vehicles for the names of each kind. */
  style?: string
  /** Picks colours, shape and driver when they are not given. */
  seed?: number | string
  /** Racing number, 0 to 99. */
  number?: number | string
  /** The driver: false for an empty seat, true for one picked by the seed, or a name: racer, ace, cat, bear, panda, bunny, fox, frog, robot, alien, skull, astro, duck. */
  driver?: boolean | string
}

const PAIRS: [string, string][] = [['#e5262b', '#ffd23f'], ['#1f6fe5', '#f4f6fa'], ['#1fa850', '#ffe14d'], ['#ff7a1a', '#23303f'], ['#7a35f0', '#39e6c8'], ['#ffc814', '#d8232a'], ['#ff5fa2', '#fff2f8'], ['#0fa9c4', '#ff7a45'], ['#23262f', '#ff3b30'], ['#eef1f5', '#1f6fe5']]
interface Shape { lods: BufferGeometry[]; /** What throws the shadow. */ shade: BufferGeometry; bones: Shop['bones']; built: Built; /** Where each of its lods has the number, and which that is. */ marks: Mark[][]; number: string }
const shapes = new Map<string, Shape>(), /** The same by all but the number: only as many digits. */ kin = new Kept<Shape>(99, 'vehicle', (s) => { const lods = s.lods.map(flat), like = s.lods.indexOf(s.shade), shade = like < 0 ? flat(s.shade) : like; return lods.every(Boolean) && shade !== undefined ? { ...s, lods, shade } : undefined }, (x) => { const lods = x.lods.map(full); return { ...x, lods, shade: typeof x.shade === 'number' ? lods[x.shade] : full(x.shade) } })
/** Builds what stands behind a key. One that differs from another in its number alone is taken from that one. */
function shapeOf(make: Maker, number: string, driver: string | false, weak: boolean, like: string): Shape {
  const twin = kin.get(like, () => {
    let built!: Built, bones!: Shop['bones']; const marks: Mark[][] = [], cut = (k: number) => atDetail(k, () => { const s = new Shop(); built = make(s, { number, driver }); bones = s.bones; marks.push(s.marks); return s.geometry() }), lods = (weak ? [0.46, 0.26] : [1, 0.5, 0.28]).map(cut); return { lods, shade: weak ? cut(0.12) : lods[1], bones, built, marks, number }
  }); return twin.number === number ? twin : { ...twin, number, lods: twin.lods.map((l, i) => renumber(l, twin.marks[i], number)) }
}
/** Names of the shapes a kind comes in. */
export const vehicleStyles = (kind: VehicleKind) => Object.keys(SHAPES[kind] ?? {})
/** Builds a vehicle. Its moving parts are in userData.rig. */
export function buildVehicle(g: Game, o: VehicleModelOptions): Object3D {
  const kind = o.kind ?? 'kart', styles = SHAPES[kind] ?? SHAPES.kart!, rng = new Rng(`vehicle/${o.seed ?? g.vehicles.length}`), names = Object.keys(styles), auto = rng.pick(names), pair = rng.pick(PAIRS), someone = rng.pick(DRIVERS)
  const make = pickNamed(styles, o.style ?? auto, `${kind} style`, 'g.vehicleModel'), number = o.number === undefined ? '' : String(o.number), driver = o.driver === false ? false : typeof o.driver === 'string' ? o.driver : o.driver === true || kind === 'kart' || kind === 'buggy' ? someone : false
  if (driver && !DRIVERS.includes(driver)) fail(`g.vehicleModel: there is no driver called "${driver}".`, suggest(driver, DRIVERS))
  const weak = g.render.quality.name === 'low', key = [kind, o.style ?? auto, number, driver, weak].join('|')
  let shape = shapes.get(key); if (!shape) shapes.set(key, shape = shapeOf(make, number, driver, weak, [kind, o.style ?? auto, number.replace(/\d/g, '0'), driver, weak].join('|')))
  const mat = paintMaterial(g, o.color ?? pair[0], o.accent ?? (o.color ? '#f4f6fa' : pair[1])), { mesh, bones } = weld(shape.lods[0], shape.bones, mat), b = shape.built, root = new Group(); root.name = kind; root.add(mesh); g.render.shades.set(mesh, shape.shade); g.render.gpu?.shapes.expect(...shape.lods, shape.shade)
  const seat = new Object3D(); seat.name = 'seat'; seat.position.set(...b.seat); bones.chassis.add(seat)
  const flames = (b.exhausts ?? []).map((p) => { const f = flame(b.flame ?? 1); f.position.set(...p); bones.chassis.add(f); return f }); mesh.updateMatrixWorld(true)
  root.userData.look = { style: o.style ?? auto, color: `#${mat.userData.uPaint.value.getHexString()}`, accent: `#${mat.userData.uPaint2.value.getHexString()}`, driver, number }
  root.userData.rig = {
    chassis: bones.chassis, size: new Vector3(...b.size), ride: b.ride ?? 0, keel: b.keel, seat, pose: b.pose, mesh, paint: mat.userData, squash: b.squash, lods: shape.lods, flames,
    wheels: b.wheels.map((w) => ({ node: bones[w.bone], r: w.r, x: w.x, y: w.y, z: w.z, steer: !!w.steer, spin: 0, drop: 0, lean: !!w.lean })),
    exhausts: (b.exhausts ?? []).map((p) => new Vector3(...p)), rotors: (b.rotors ?? []).map((r) => ({ node: bones[r.bone], axis: new Vector3(...r.axis), speed: r.speed })),
    steering: bones.steering, driver: bones.driver, head: bones.head, bars: bones.bars, turret: bones.turret, barrel: bones.barrel, barrelZ: bones.barrel?.position.z ?? 0, muzzle: b.muzzle,
  } satisfies VehicleRig
  return root
}
/** A jet of flame pointing backwards, with a glow that shows from behind; its z scale is its strength. */
let flameParts: [BufferGeometry, Shader] | undefined
const flameShape = () => { const c = new ConeGeometry(0.075, 0.95, 14, 10, true).translate(0, 0.475, 0).rotateX(-Math.PI / 2).toNonIndexed(), n = c.attributes.position.count, g = new BufferGeometry(), corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]; for (const k of ['position', 'normal']) { const a = new Float32Array((n + 6) * 3); a.set(c.attributes[k].array); g.setAttribute(k, new BufferAttribute(a, 3)) } const a = new Float32Array((n + 6) * 2); a.set(corners, n * 2); g.setAttribute('aGlow', new BufferAttribute(a, 2)); return g }
const FLAME = /* wgsl */`
#include object, maths, behind
struct In { position: vec3f, normal: vec3f, aGlow: vec2f, slot: u32 }
struct Vary { glow: vec2f, along: f32, there: f32, far: f32, face: vec3f, eye: vec3f }
@vertex fn corner(in: In) -> Vary {
  let o = thing(in.slot); var v: Vary; v.glow = in.aGlow; v.there = min(o.more.w, 1.0);
  if (in.aGlow.x != 0.0) { let e = g.view * vec4f(place(o, vec3f(0, 0, -0.06)), 1); v.along = 2.0; v.far = -e.z; v.clip = g.proj * (e + vec4f(in.aGlow * 0.36 * length(vec3f(o.a.z, o.b.z, o.c.z)) * (1.0 + 0.12 * sin(g.time * 71.0)), 0.04, 0)); return v; }
  let x = -in.position.z / 0.95; let flicker = sin(x * 9.0 - g.time * 60.0) * 0.12 + sin(x * 17.0 - g.time * 83.0 + in.position.x * 30.0) * 0.1; let w = place(o, vec3f(in.position.xy * (1.0 + 0.9 * sin(min(x * 2.6, 3.14))) * (1.0 + flicker * x), in.position.z));
  v.along = x; v.face = face(o, in.normal); v.eye = g.eye - w; v.clip = g.viewProj * vec4f(w, 1); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  if (v.along > 1.5) { let r = dot(v.glow, v.glow); let gap = saturate((behindDepth(screenUv(v.clip)) - v.far) / 0.15); return vec4f((vec3f(1.0, 0.36, 0.07) * max(0.0, exp(-r * 5.0) - 0.007) * 0.42 + vec3f(0.85, 0.9, 1.0) * exp(-r * 34.0) * 1.9) * v.there * gap, 1); }
  let f = abs(dot(normalize(v.face), normalize(v.eye))); let a = pow(f, 1.6) * smoothstep(1.0, 0.25, v.along) * smoothstep(0.0, 0.04, v.along) * v.there;
  let c = mix(mix(vec3f(0.35, 0.62, 1.0) * 3.0, vec3f(1.0, 0.42, 0.08) * 3.6, smoothstep(0.05, 0.42, v.along)), vec3f(1.0, 0.92, 0.7) * 5.0, pow5(f) * smoothstep(0.75, 0.1, v.along)); return vec4f(c * a * a, 1);
}`
export function flame(size: number): Object3D {
  flameParts ??= [flameShape(), new Shader({ ...LIGHT, name: 'flame', side: DoubleSide, code: FLAME })]
  const m = new Mesh(...flameParts), h = new Group(); m.scale.setScalar(size); m.userData.noCollide = true; m.name = 'flame'; h.add(m); h.scale.set(1, 1, 0.01); h.visible = false; return h
}
