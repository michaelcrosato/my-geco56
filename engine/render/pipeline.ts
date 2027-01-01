// From the scene to the picture, in one recording: shadows → everything solid, lit with what the last picture found out about things near each other → that found out anew → water, glass and effects → glow, light shafts, focus → grade.
import { Color, DataTexture, type Material, type Matrix3, Matrix4, RedFormat, RepeatWrapping, Scene, UnsignedByteType, Vector2, Vector3, Vector4, type BufferGeometry, type Camera, type Light, type Mesh, Object3D, type OrthographicCamera, type PerspectiveCamera, type Plane, type RenderTarget, type Texture } from 'three'
import { guard, report, warn } from '../core/errors'
import { mark } from '../core/loading'
import { glowing } from '../gpu/card'
import { Drawer, Sight } from '../gpu/draw'
import { eyeValues, GLOBALS, type EyeValues } from '../gpu/globals'
import type { Canvas, Gpu, Pipe, Shared } from '../gpu/gpu'
import type { Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import type { Work } from '../gpu/work'
import type { Layout } from '../gpu/shapes'
import { Air } from './air'
import { Bounce } from './bounce'
import { Glow } from './glow'
import type { Outlet } from './images'
import { shaded } from './late'
import { Lights, type Shine } from './lights'
import { PASSES } from './passes'
import { Moved } from './moved'
import { Keeper, Seen } from './seen'
import { CONES, shinesOn, Sun, type ConeShadow } from './sun'

/** Every knob of the final picture. Looks set these; games may change any of them at any time: game({ post: { bloom: 0.9 } }), or g.render.pipeline.post.bloom = 0.9 while playing. */
export interface PostSettings {
  /** Overall brightness. */ exposure: number
  /** Faint light round the player where it is too dark to see, through the eyes or from behind. 1 is normal, 0 none. */ eyes: number
  /** How strongly brightness adapts to the scene, 0..1. */ auto: number
  /** Indoors and at night: lifts the dark parts of the picture and holds the bright ones, each by itself, as the eye does. 0 none, 1 strong. */ local: number
  /** Film curve. */ tone: 'film' | 'agx' | 'neutral' | 'punch' | 'none'
  contrast: number; saturation: number
  /** Takes the colour out of what is dark, as the eye does at night. 0 not at all, 1 to grey. */ gloom: number
  /** Below 0 is cooler, above 0 warmer. */ warmth: number
  /** Below 0 is greener, above 0 pinker. */ tintShift: number
  /** Colour pushed into shadows and highlights, and how much. */ shadows: [number, number, number]; highlights: [number, number, number]; split: number
  /** Lifts black, as faded film does, towards the colour of the shadows. */ fade: number
  bloom: number; bloomFrom: number
  /** How many times brighter than white the sun, fire and lamps get on displays that can show it (HDR). 1 not at all. */ peak: number
  /** Contact darkening. */ ao: number; aoRadius: number
  /** Light that things throw on each other: a red carpet on a white wall, lava on the rocks beside it. 1 is true to life, 0 none, 1.5 the most. Weak devices do without. */ bounce: number
  /** How strongly what is wet, polished or lacquered mirrors the things around it: signs in puddles, people on ice. 0 leaves only the sky or the room in it, 1 is true to life. Weak devices do without. */ mirrors: number
  /** Light one can see on its way: shafts of the sun, beams of lamps. 0 none. */ rays: number
  vignette: number; grain: number; fringe: number; sharpen: number
  /** Dark lines around things, in pixels at 1080p. */ ink: number; inkColor: [number, number, number]
  /** Blur away from the focus distance: 0 off, 1 strong. */ dof: number; /** Metres from the eye at which the picture is sharp. By itself that is wherever the camera looks. */ focus: number; /** So many metres before and behind that are nearly as sharp. */ focusRange: number
  /** Fades what lies well behind the focus: paler, greyer, softer, so that play stands out. 0 off, 1 strong. By itself (-1) it is 0.5 for the 'side' camera and takes the place of dof where a device cannot blur. */ backdrop: number
  /** Blur towards the edges, for speed. */ rush: number
  /** Screen pixels per picture pixel, 0 for full detail. */ pixel: number
  /** Colours per channel, 0 for all. */ palette: number
  /** Colour laid over the picture, and how much. */ flash: [number, number, number, number]
  /** So much of heroes and foes is seen at least through smoke, fire, splashes and flashes, however thick. 0 lets effects hide them. */ clear: number
}
const _tint = new Vector3()
export const POST_DEFAULTS: PostSettings = {
  exposure: 1, eyes: 1, auto: 0.4, local: 0.4, tone: 'film', contrast: 1.05, saturation: 1.06, gloom: 0, warmth: 0, tintShift: 0, shadows: [0.45, 0.5, 0.62], highlights: [0.56, 0.51, 0.44], split: 0.12, fade: 0,
  bloom: 0.35, bloomFrom: 0.9, peak: 2.2, ao: 1, aoRadius: 0.9, bounce: 1, mirrors: 1, rays: 0.5, vignette: 0.2, grain: 0.016, fringe: 0, sharpen: 0.25, ink: 0, inkColor: [0.05, 0.04, 0.08], dof: 0, focus: 10, focusRange: 6, backdrop: -1, rush: 0, pixel: 0, palette: 0, flash: [0, 0, 0, 0], clear: 0.6,
}
/** What a device can afford. */
export interface Quality { name: string; scale: number; maxPixels: number; /** Samples per pixel: 0 or 4. */ msaa: number; /** Smooths edges in the finished picture as well. */ smooth: boolean; ao: boolean; /** Light from thing to thing: needs ao. */ bounce: boolean; /** Things in the mirror of what is wet or polished. */ mirrors: boolean; rays: boolean; /** Light in the air: columns of cells before the eye, and layers. 0: none, but beams and halos that know nothing of what stands in them. */ air: [number, number]; /** Waves that the card works out by itself (world/swell.ts): points along a side of a square of them, and how many squares. 0: painted ripples. */ swell: [number, number]; bloom: boolean; dof: boolean; shadow: number; shadowFar: number; /** How many maps the sun's shadow has. */ parts: number; /** Samples for the edge of a sun shadow; above 6 it softens with the distance from what casts it, else four looks at it are enough. */ taps: number; /** Small bits of effects and weather that the card moves by itself (fx/swarm.ts), at most so many. 0: a tenth of them, by the processor. */ swarm: number; /** Lamps in sight at once. */ lights: number; grass: number; view: number; /** How many pixels off a simpler version of a shape may be where it is taken for the shape itself: of the picture, and of a map of shadows. */ rough: [number, number]; anisotropy: number }
export const QUALITIES: Record<string, Quality> = {
  low: { name: 'low', scale: 0.8, maxPixels: 1.25e6, msaa: 0, smooth: true, ao: false, bounce: false, mirrors: false, rays: false, air: [0, 0], swell: [0, 0], bloom: true, dof: false, shadow: 1024, shadowFar: 50, parts: 2, taps: 4, swarm: 0, lights: 12, grass: 0.25, view: 0.6, rough: [1.5, 1.2], anisotropy: 1 },
  medium: { name: 'medium', scale: 1, maxPixels: 1.6e6, msaa: 4, smooth: true, ao: false, bounce: false, mirrors: false, rays: false, air: [5184, 48], swell: [128, 2], bloom: true, dof: true, shadow: 1536, shadowFar: 90, parts: 3, taps: 4, swarm: 8192, lights: 32, grass: 0.5, view: 0.8, rough: [1.2, 1], anisotropy: 4 },
  high: { name: 'high', scale: 1, maxPixels: 3.7e6, msaa: 4, smooth: true, ao: true, bounce: true, mirrors: true, rays: true, air: [14400, 64], swell: [256, 3], bloom: true, dof: true, shadow: 2048, shadowFar: 160, parts: 3, taps: 16, swarm: 60032, lights: 96, grass: 1, view: 1, rough: [1, 1], anisotropy: 8 },
  ultra: { name: 'ultra', scale: 1, maxPixels: 8.3e6, msaa: 4, smooth: true, ao: true, bounce: true, mirrors: true, rays: true, air: [32400, 96], swell: [256, 3], bloom: true, dof: true, shadow: 3072, shadowFar: 260, parts: 4, taps: 24, swarm: 200000, lights: 200, grass: 1.4, view: 1.3, rough: [0.7, 0.8], anisotropy: 16 },
}
export interface View { camera: PerspectiveCamera | OrthographicCamera; x: number; y: number; w: number; h: number }

const HDR: GPUTextureFormat = 'rgba16float', BARE: Layout = { key: '', buffers: [], from: [] }, NOBODY = { key: '', flags: {} }, _p = new Matrix4(), _v = new Vector3(), _v2 = new Vector3(), _v3 = new Vector3(), _c = new Color()
const _o = new Matrix4()
/** Counts a matrix of the world from where an eye stands: see placed() in gpu/wgsl.ts. */
const from = (E: EyeValues, m: Matrix4, to: Matrix4) => { const o = E.origin.value; to.multiplyMatrices(m, _o.makeTranslation(o.x, o.y, o.z)) }
/** The place from which an eye counts, rounded as the card rounds it, and the way from there to its screen. */
const root = (E: EyeValues, at: Vector3) => { E.origin.value.set(Math.fround(at.x), Math.fround(at.y), Math.fround(at.z)); from(E, E.viewProj.value, E.viewFrom.value) }
/**
 * Lets a view begin at a plane: what lies before that does not hide what lies behind it, as the wall would in which a mirror hangs. Depth is 1 on the plane and gets less from there, along every line of sight in its own way:
 * so lens says how a depth becomes metres at a place of the screen.
 */
function beginAt(cut: Plane, cam: Camera, p: number[], lens: Vector4) {
  const n = _v.copy(cut.normal).transformDirection(cam.matrixWorldInverse), far = Math.min(-0.02, cut.distanceToPoint(_v2.setFromMatrixPosition(cam.matrixWorld))), a = n.x / p[0], b = n.y / p[5], mid = a * p[8] + b * p[9] - n.z, s = 1 / Math.max(1e-4, mid + Math.abs(a) + Math.abs(b))
  p[2] = -s * n.x; p[6] = -s * n.y; p[10] = -1 - s * n.z; p[14] = -s * far; lens.set(-s * far, s * (mid - a + b) - 1, 2 * s * a, -2 * s * b)
}
/** Fills in what an eye sees with a camera. cut: its view begins there, and only what lies on the side to which that faces is seen. */
export function lookThrough(E: EyeValues, cam: Camera, w: number, h: number, cut?: Plane): Matrix4 {
  const c = cam as PerspectiveCamera, persp = !!c.isPerspectiveCamera, { near: n, far: f } = c; _p.copy(cam.projectionMatrix); const e = _p.elements; for (let i = 0; i < 4; i++) e[i * 4 + 2] = 0.5 * (e[i * 4 + 3] - e[i * 4 + 2]) // depth runs from 1 near to 0 far: so it is fine where it has to be
  if (persp) E.lens.value.set(n * f / (f - n), n / (f - n), 0, 0); else E.lens.value.set(0, 0, f, n - f); if (cut) beginAt(cut, cam, e, E.lens.value)
  E.proj.value.copy(_p); E.unproj.value.copy(_p).invert(); E.view.value.copy(cam.matrixWorldInverse); E.toWorld.value.copy(cam.matrixWorld); E.viewProj.value.multiplyMatrices(_p, cam.matrixWorldInverse); E.eye.value.setFromMatrixPosition(cam.matrixWorld); root(E, E.eye.value); E.look.value.set(0, 0, -1).transformDirection(cam.matrixWorld); E.persp.value = persp ? 1 : 0
  E.nearFar.value.set(n, f); E.size.value.set(w, h); E.texel.value.set(1 / w, 1 / h); return E.viewProj.value
}

/** How near bodies are at every pixel, for shaders that '#include glass' with uniforms: { glassDepth: GLASS }. GLASS: of those one looks through, who show only the side that faces the eye; such a material says in userData.glass which shader draws its depth. SHAPES: of those in drawer.shapes, for their outline. */
export const GLASS = { value: null as Sheet | null, as: 'depth' as const }, SHAPES = { value: null as Sheet | null, as: 'depth' as const }

/** One over the distance of a level ground at every place of a view, as a sum of what the place says: x and y in pixels half as wide and high as its own (see groundThere() in gpu/parts.ts). Nothing where the eye is not above it. */
function groundSeen(cam: PerspectiveCamera, w: number, h: number, height: number, to: Vector3): Vector3 {
  const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, up = e[13] - height, x = e[1] / p[0], y = e[5] / p[5]; if (up <= 0.02) return to.set(0, 0, 0)
  return to.set(4 * x / w, -4 * y / h, x * (1 / w - 1 + p[8]) + y * (1 - 1 / h + p[9]) - e[9]).multiplyScalar(-1 / up)
}

/** Does an eye see the same as before, to about a hundredth of a pixel? Cameras come to rest slowly, and never quite. */
const same = (a: Matrix4, b: Matrix4) => a.elements.every((x, i) => Math.abs(x - b.elements[i]) < 1e-4 * (1 + Math.abs(x)))

const { updateMatrixWorld: whole, updateMatrix: put } = Object3D.prototype
type Rested = Object3D & { /** What it hung from when it was last brought to where it belongs, and in numbers how it lay there and where that was in the world. */ _hung?: Object3D | null; _lay?: Float64Array; pivot?: unknown }
/** Does an object lie as it did for the last picture, on something that has not moved either? Of a scene hardly anything moves, and to look costs less than to put the same matrix together again. Its place in the world is looked at as well: whoever moved it for a moment and put it back may have left another one there. */
function rests(o: Rested): boolean {
  const l = o._lay; if (!l || o._hung !== o.parent || o.pivot || o.updateMatrix !== put) return false; const p = o.position, q = o.quaternion, s = o.scale, e = o.matrixWorld.elements
  return l[0] === p.x && l[1] === p.y && l[2] === p.z && l[3] === q.x && l[4] === q.y && l[5] === q.z && l[6] === q.w && l[7] === s.x && l[8] === s.y && l[9] === s.z && l[10] === e[12] && l[11] === e[13] && l[12] === e[14] && l[13] === e[0] && l[14] === e[1] && l[15] === e[2] && l[16] === e[4] && l[17] === e[5] && l[18] === e[6] && l[19] === e[8] && l[20] === e[9] && l[21] === e[10]
}
function note(o: Rested) {
  const l = o._lay ??= new Float64Array(22), p = o.position, q = o.quaternion, s = o.scale, e = o.matrixWorld.elements; o._hung = o.parent
  l[0] = p.x; l[1] = p.y; l[2] = p.z; l[3] = q.x; l[4] = q.y; l[5] = q.z; l[6] = q.w; l[7] = s.x; l[8] = s.y; l[9] = s.z; l[10] = e[12]; l[11] = e[13]; l[12] = e[14]; l[13] = e[0]; l[14] = e[1]; l[15] = e[2]; l[16] = e[4]; l[17] = e[5]; l[18] = e[6]; l[19] = e[8]; l[20] = e[9]; l[21] = e[10]
}
/** Brings to where they belong all that may be seen, as scene.updateMatrixWorld() does with everything. Whatever hangs from something hidden waits until that shows: of a crowd most is out of sight, and everybody in it has eighty bones and things on them. A shape of its own that is hidden may be there to be hit by a ray, and a hidden bone still carries its skin. */
function settle(o: Object3D, moved = false) {
  if (o.matrixAutoUpdate && (moved || !rests(o))) o.updateMatrix()
  if (o.matrixWorldNeedsUpdate || moved) { if (o.matrixWorldAutoUpdate) if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); o.matrixWorldNeedsUpdate = false; if (o.matrixAutoUpdate) note(o); moved = true }
  const all = o.children, any = !!(o as any).isLOD /* which of its levels shows is chosen later */; for (let i = 0; i < all.length; i++) { const c = all[i]; if (!c.visible && !any && !(c as any).isBone && c.children.length) { if (moved) c.matrixWorldNeedsUpdate = true } else if (c.updateMatrixWorld === whole) settle(c, moved); else c.updateMatrixWorld(moved) /* cameras and bodies with bones have more to do */ }
}
/** Draws one view of the scene with every effect. */
export class Pipeline {
  readonly post: PostSettings = structuredClone(POST_DEFAULTS)
  /** @internal How far the game has turned the place down, 0 to 1: the eye must not make up for that. */ dim = 1
  /** What a look grades differently by lamplight, and what it has instead under the sky; a setting that the game changed is left alone. */ lamplight?: { to: Partial<PostSettings>; from: PostSettings }
  /** 1 in a room, 0 under the sky. */ room = 0
  /** What the player has set the brightness to, -1 to 1: lifts or lowers what is dark, white stays white. */ bright = 0; /** Brighter than white (HDR), if they want it and the display can. */ glow = true
  quality: Quality = QUALITIES.high
  /** Things drawn after everything solid, in a tree of their own. Their shaders may read the solid picture: behindColor(), behindDepth(). See-through materials are drawn then wherever they are. */
  readonly late = new Scene()
  /** Effects of a game's own over the finished picture, one after the other: effect('scan', 'fn paint(uv: vec2f, px: vec2f) -> vec4f { … }', { tMap: { value: null } }). tMap is the picture so far. */
  readonly after: Shader[] = []
  /**
   * Steps of a view's picture that others add, called for every view while it is recorded. lit: its shadows and lamps are on the card, nothing is drawn yet. solid: everything solid is drawn, its depth can be read.
   * late: what is seen through comes next, if there is any; where needsCopy says so, the picture of all that is solid can be read too. There they run compute shaders with work(), or paint with pass().
   * They end with the scene; stays: this one does not. Nor do those that a plugin adds when it is installed.
   */
  readonly stages: Record<'lit' | 'solid' | 'late', (((p: Pipeline, view: View) => void) & { stays?: boolean })[]> = { lit: [], solid: [], late: [] }
  /** Whom an eye sees. */
  private seen(way: 'solid' | 'late' | 'shadow' | 'skin', sight: Sight, on: Canvas) { return this.drawer.pick(way, sight, this.drawer.on(on)) }
  private stage(k: keyof Pipeline['stages'], view: View) { for (const f of [...this.stages[k]]) { const { group, at0 } = this; guard(`pipeline.stages.${k}`, () => f(this, view)); this.group = group; this.at0 = at0 /* one that has painted looked through another eye */ } }
  /** Set by water and glass that need the picture behind them. */
  needsCopy = 0
  /** The light whose shadows cut beams into the air, and how much dust there is to show them (per metre). */
  sun?: Sun; /** How strongly this view's backdrop fades, worked out from post.backdrop and the camera. */ backdrop = 0; dust = 0.0008; /** Scale of the scene for contact darkening. */ size = 1; /** Height of the ground that is looked at: what mirrors there finds its image soonest. Nothing else depends on it. */ ground = 0; /** Who has moved since the last picture. */ readonly moved = new Moved()
  /** Lamps of this picture, and the cones that throw shadows. */ shines: Shine[] = []; cones: ConeShadow[] = []
  /** @internal Who stays in sight behind smoke, fire and splashes: the middle of each and half the height, then half the width and how much of it counts, 0 to 1. A height of 0 ends the list. See fx/clear.ts. */
  readonly clear = { who: Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0)), how: Array.from({ length: 8 }, () => new Vector4()) }
  readonly drawer: Drawer; readonly lights = new Lights(); /** @internal Light in the air, and fog: games use post.rays and g.mist. */ readonly air = new Air(this); /** @internal the eye of the last picture */ readonly eyes = eyeValues(); private readonly casting = eyeValues(); private readonly sight = new Sight()
  private sets = new Map<string, Targets>(); private made = new Map<string, Shader>(); private at0 = 0; private group!: GPUBindGroup; private scene?: Scene
  /** The light that throws its shadows into a glimpse, and its maps: those of the players keep what they have. */ private readonly aside: { sun?: Sun; sunMap?: Sheet } = {}; private readonly shops = new Map<string, Targets>(); private glimpsed = 0
  /** @internal */ sunMap?: Sheet; private coneMap?: Sheet; private keeper?: Keeper; private bounce?: Bounce
  constructor(readonly gpu: Gpu) { this.drawer = new Drawer(gpu); gpu.chooser.later = (f) => this.later(f) }
  /** @internal before the card is given up: lets go of the pictures it draws on, which are made when they are next needed */ rest() { this.drop(); this.blink(); this.air.rest(); this.sunMap?.dispose(); this.coneMap?.dispose(); this.aside.sunMap?.dispose(); this.sunMap = this.coneMap = this.aside.sunMap = undefined; this.keeper = this.bounce = undefined }
  /** One of the shaders in passes.ts. Those that run several times in one picture get one each. */
  private fx(name: keyof typeof PASSES, i = 0): Shader { const key = name + i; let x = this.made.get(key); if (!x) this.made.set(key, x = PASSES[name]()); return x }
  /** @internal What the solid scene is drawn on. Whoever draws it on something else of the same make needs no other shaders. */
  get canvas(): Pick<Canvas, 'formats' | 'depthFormat' | 'samples'> { const many = this.samples > 0; return { formats: [HDR], depthFormat: many ? 'depth32float' : stencilled(this.gpu), samples: many ? 4 : 1 } }
  /** Shapes that some meshes have instead while shadows are drawn. */ set shades(m: Map<Mesh, BufferGeometry>) { this.drawer.shades = m }
  /** @internal Frees all pictures it draws on: from now on they have another size. */ drop() { for (const l of [this.sets, this.shops]) { for (const s of l.values()) s.dispose(); l.clear() } for (const s of this.seens.values()) s.drop() }
  /** Everybody's eyes begin anew. */ private blink() { for (const s of this.seens.values()) s.end(); this.seens.clear() }
  /** What a picture of this size is drawn on. Those of other sizes are kept for a while: of a portrait, or of the whole screen where it is split. */
  private targets(w: number, h: number): Targets {
    const { sets, gpu, samples: msaa } = this, Q = { ...this.quality, msaa }, key = `${w}x${h}x${msaa}${Q.rays}`; let t = sets.get(key); sets.delete(key); for (const [k, s] of sets) if (gpu.frame - s.used > 600 || !t && sets.size > 3 /* the one that was not used for longest comes first */) { s.dispose(); sets.delete(k) }
    sets.set(key, t ??= new Targets(gpu, w, h, Q)); t.used = gpu.frame; return t
  }
  /** What a glimpse is painted with: all but the picture itself, shared by those of one size. */
  private shop(to: Sheet): Targets {
    const { shops, gpu, samples: msaa } = this, key = `${to.w}x${to.h}x${msaa}`; let t = shops.get(key); shops.delete(key); for (const [k, s] of shops) if (gpu.frame - s.used > 900 || !t && shops.size > 5) { s.dispose(); shops.delete(k) }
    shops.set(key, t ??= new Targets(gpu, to.w, to.h, { ...this.quality, msaa, bloom: false, rays: false }, to)); t.used = gpu.frame; return t.onto(to)
  }
  /** For whoever asks for shaders, and only has to know what kinds of pictures they draw on: right after a change of size there are none of the right one. */
  private kinds(msaa: number, ask: (T: Targets) => void) { const T = new Targets(this.gpu, 2, 2, { ...this.quality, msaa }); try { ask(T) } finally { T.dispose() } }
  /** What draws the depth of the scene once more. */ private second(T: Targets) { const x = this.fx('depth', 1); x.uniforms.fine.value = T.depth; return x }
  /** What runs a shader over a whole target. */
  private pipeOf(x: Shader, on: Canvas, depth = false) { const { gpu } = this, d = gpu.dress(x); return gpu.pipe(d.program(NOBODY, 'solid', on.samples), d.layout, BARE, d.state('solid'), 'triangle-list', false, depth ? on : { ...on, depthFormat: undefined }, 'over') }
  /** False once a game's effect is known to have a mistake: the picture is passed on without it. */
  private fits(x: Shader, on: Canvas) { const { gpu } = this, was = gpu.patient; gpu.patient = !this.rehearsing; try { return !this.pipeOf(x, on).dead } catch (e) { report(e); return false } finally { gpu.patient = was } }
  /** @internal Are the shaders of something there that a picture can do without for a moment? If not they are asked for: while a game runs nobody waits for them. */
  there(...list: [Shader, Canvas][]) { let all = true; for (const [x, on] of list) { const p = this.pipeOf(x, on); if (!p.made && !p.dead) all = false } return all }
  /** Runs a shader over a whole target. */
  private run(x: Shader, on: Canvas, o: { clear?: boolean; depth?: boolean; rect?: [number, number, number, number]; only?: [number, number, number, number]; last?: boolean } = {}) {
    const { gpu } = this, was = gpu.patient; gpu.dress(x).again() /* whoever asked for its shader earlier in this picture did so before it had its values */; gpu.patient = !this.rehearsing; const p = this.pipeOf(x, on, o.depth); gpu.patient = was; if (!p.made || !on.colors.length && !o.depth /* a rehearsal shows nothing */) return; const fresh = gpu.fresh(p); if (fresh) gpu.split()
    const pass = gpu.pass(on, { label: x.name, clear: o.clear ? [0, 0, 0, 1] : null, depth: o.depth ? 'clear' : 'none', last: o.last }), rect = o.rect ?? on.rect; if (rect) pass.setViewport(...rect, 0, 1); if (o.only) pass.setScissorRect(...o.only); pass.setPipeline(p.made!); pass.setBindGroup(0, this.group, [this.at0]); pass.setBindGroup(1, gpu.dress(x).group); pass.draw(3); pass.end(); if (fresh) gpu.split()
  }
  /** Translates shaders in the background that will paint pictures like this one, and ends when they are there: then paint() holds nobody up. */
  async ahead(list: Shader[], on: Canvas) { const { gpu } = this, was = [gpu.patient, gpu.foreseen]; let all: Pipe[] = []; gpu.patient = false; gpu.foreseen = true; try { all = list.map((x) => this.pipeOf(x, on)) } finally { [gpu.patient, gpu.foreseen] = was } await Promise.all(all.map((p) => p.asked)) }
  /** Runs a shader over a whole target, as part of the recording that is open. For pictures made outside a frame. */
  pass(x: Shader, on: Canvas, o: { clear?: boolean; rect?: [number, number, number, number]; /** Only these pixels of it. */ only?: [number, number, number, number] } = {}) { this.gpu.spare(); this.group = this.gpu.group0({}, true); this.at0 = this.same < 0 ? this.gpu.eye(this.casting) : this.same; this.run(x, on, o) }
  /** The eye of the round that ran last: all shaders of a round share it, for there is only room for so many eyes in a recording. */ private readonly bout = { round: 0, of: 0, frame: 0, at: 0 }
  /** Runs a compute shader in the middle of a view's picture, in x times y times z groups. round: the so many-th time within this picture, for those that gather: g.frame is another number each time. */
  work(x: Work, groups: [x: number, y?: number, z?: number], round = 0) {
    if (!x.ready) return; const { gpu, eyes: { frame }, bout: B } = this; let at = this.at0; if (round) { if (B.round !== round || B.of !== at || B.frame !== gpu.frame) { const was = frame.value; frame.value = was + round * 1024; Object.assign(B, { round, of: at, frame: gpu.frame, at: this.sendEye() }); frame.value = was } at = B.at }
    const fresh = gpu.fresh(x); if (fresh) gpu.split(); const pass = gpu.worker; if (x.o.common) pass.setBindGroup(2, gpu.common!.use(this.scene!)); x.now(pass, this.group, at, ...groups); if (fresh) gpu.split()
  }
  /** Is there no last picture of this view that anything could be taken from? Then whatever gathers over several pictures does it all in this one. */ get anew() { return this.eyes.fresh.value > 0 }
  /** @internal Seconds the game has played: tools let it play on without drawing. */ now = 0
  private glowing?: Glow
  /** What each camera's view keeps of its last picture: see seen.ts. past is that of the view which is drawn just now. */ past!: Seen; private readonly seens = new Map<Camera, Seen>(); private drawn = 0; /** @internal How often there was a hard cut: see cut(). */ cuts = 0
  /** How many ask that every view keeps its last picture (its light and its depth, half as wide and high), and the nearest and farthest depths of ever larger squares of it. */ readonly keeps = { picture: 0, deep: 0 }
  /** The world as the last picture of the view that is drawn just now saw it. */ private readonly was = new Matrix4()
  /** Tells an eye what it saw last. Tools draw one picture after minutes without any, cameras jump, windows change, and whoever has their picture taken stands alone: then it starts anew. */
  private recall(cam: Camera, E: EyeValues, w: number, h: number, alone: boolean) {
    const { gpu } = this, time = this.now; let p = this.seens.get(cam); if (!p) this.seens.set(cam, p = new Seen(gpu)); if (p.w !== w || p.h !== h) p.drop(); const far = 25 * Math.max(1, this.size), ok = !alone && p.cuts === this.cuts && p.w === w && p.h === h && time >= p.time && time - p.time < (gpu.patient ? 0.15 : 0.5 /* who plays may do so at three times the speed, on a slow card */) && p.at.distanceTo(E.eye.value) < far && p.dir.dot(E.look.value) > 0.5
    E.fresh.value = ok ? 0 : 1; p.still = ok && same(p.from, E.viewProj.value) ? p.still + 1 : 0; this.was.copy(ok ? p.from : E.viewProj.value); from(E, this.was, E.before.value); p.from.copy(E.viewProj.value); p.gone = p.at.distanceTo(E.eye.value); p.at.copy(E.eye.value); p.dir.copy(E.look.value); Object.assign(p, { w, h, time, cuts: this.cuts, frame: gpu.frame, row: ok ? p.row + 1 : 0 }); if (!ok) p.kept = false; E.frame.value = p.row % 1024
    if (++this.drawn % 120 === 0) for (const [c, q] of this.seens) if (gpu.frame - q.frame > 240) { q.end(); this.seens.delete(c) } this.past = p; return p
  }
  /** @internal A camera has gone through an opening in the world: what it saw last is still before it, only elsewhere. by: takes places from there to here. */
  carried(cam: Camera, by: Matrix4) { const p = this.seens.get(cam); if (!p) return; p.from.multiply(_p.copy(by).invert()); p.at.applyMatrix4(by); p.dir.transformDirection(by) }
  private joined = false
  /** Hands several pictures that are painted once to the card in one go. Each shader has one set of values in it: whoever paints with others needs a shader of its own for each. */
  together(paint: () => void) { this.gpu.record(() => { this.joined = true; try { paint() } finally { this.joined = false } }) }
  /** Paints what has to be there before the next picture is drawn, and not sooner: it becomes the beginning of that picture's recording, for to open one of its own and to hand it over takes longer than a small painting. Until then nobody may change the values of its shaders. */
  before(paint: () => void) { this.gpu.first.push(() => { this.joined = true; this.same = this.gpu.eye(this.casting); try { paint() } finally { this.joined = false; this.same = -1 } }) }
  /** The number of the eye for all that is painted there: nothing of the world changes meanwhile. */ private same = -1
  /** The same as a recording of its own: a picture that is painted once. side: of a cube; slice: of a block. */
  paint(x: Shader, to: Sheet, o: { side?: number; mip?: number; slice?: number; only?: [number, number, number, number]; clear?: boolean } = {}) { const mip = o.mip ?? 0, layers = to.tex.dimension === '3d' ? 1 : to.tex.depthOrArrayLayers, run = () => this.pass(x, { ...face(to, mip * layers + (o.side ?? 0)), w: Math.max(1, to.w >> mip), h: Math.max(1, to.h >> mip), slice: o.slice }, o); if (this.joined) run(); else this.gpu.record(run) }
  /** Whose shadows the maps of cone lights hold, as they stood then, and in the so many-th picture of the game. */ private readonly casts: { c?: ConeShadow; at: Vector3; dir: Vector3; map: Matrix4; nth: number; /** Drawn for one of the views beside, in which nobody is left out. */ aside?: boolean }[] = []; private nth = 0
  /** The maps of the sun and of cone lights. */
  private shadows(scene: Object3D, cam: Camera, /** A picture beside the game's own: of somebody else each time. */ alone: boolean, /** What one of the others sees, whose maps are their own. */ aside = false) {
    const { gpu, quality: Q, drawer, casting: C, eyes: E } = this, format = SUN, own: { sun?: Sun; sunMap?: Sheet } = aside ? this.aside : this, { sun } = own; E.sunParts.value.set(0, -1, 0, 0)
    const draw = (map: Sheet, layer: number, screen: Matrix4, sight: Sight, out?: Outlet) => {
      const on: Canvas = { w: map.w, h: map.h, colors: [], fine: [], depth: map.faces[layer], formats: [], depthFormat: map.made, samples: 1 }; C.viewProj.value.copy(screen); C.eye.value.copy(sight.at); root(C, sight.at); C.look.value.copy(sight.dir); C.casting.value = 1; sight.loose = Q.rough[1] * sight.wide / map.w; const S = GLOBALS.gSoft.value; sight.soft = gpu.turns.SOFT && sight.falls ? S.y * SOFTER : 0; sight.softest = S.z * Math.min(1, S.w) * SOFTER; const list = this.seen('shadow', sight, on); if (out) this.outlet(on, layer, screen, out)
      const pass = gpu.encoder.beginRenderPass({ label: 'shadow', colorAttachments: [], depthStencilAttachment: { view: map.faces[layer], depthClearValue: 1, depthLoadOp: out ? 'load' : 'clear', depthStoreOp: 'store' }, timestampWrites: gpu.count.passes++ || alone /* how long it takes says nothing about the game */ ? undefined : gpu.clock(false) }); drawer.draw(pass, list, sight, gpu.group0({}, false, 'shadow'), gpu.eye(C)); pass.end()
    }
    if (sun && sun.castShadow && sun.intensity > 0 && Q.shadow > 0) {
      const size = sun.size, layers = Math.max(2, sun.count); let lazy = this.lazy && !this.dark && !alone && !aside, map = own.sunMap; if (!aside) this.dark = this.rehearsing; if (!map || map.w !== size || map.made !== format || map.tex.depthOrArrayLayers !== layers) { map?.dispose(); map = own.sunMap = gpu.pictures.sheet('sun shadow', size, size, format, { layers, compare: true }); lazy = false }
      for (const p of sun.place(cam, lazy)) draw(map, sun.parts.indexOf(p), p.screen, p.sight); const n = sun.taken; for (let i = 0; i < n; i++) { const p = sun.parts[i]; from(E, p.map, E.sunMat.value[i]); E.sunCas.value[i].set(0, p.end, p.fade, 0) } const last = sun.parts[n - 1]; E.sunParts.value.set(n, last.end, last.fade, 0)
    }
    const lent = this.lights.cones, free = CONES - lent.length; if (this.cones.length + lent.length) {
      const size = Q.shadow > 1536 ? 2048 : 1024; if (!this.coneMap || this.coneMap.w !== size) { this.coneMap?.dispose(); this.coneMap = gpu.pictures.sheet('cone shadows', size, size, 'depth32float', { layers: CONES, compare: true }); this.casts.length = 0 }
      // Beside the game's own picture that of the last one does, unless the lamp has moved far since: a torch would be drawn once more for every monitor and every mirror. Only light out of a mirror falls on whoever holds the torch as well, who is not in his own picture.
      const cast = (c: ConeShadow, i: number) => {
        const q = this.casts[i] ??= { at: new Vector3(), dir: new Vector3(), map: new Matrix4(), nth: -9 }, { at, dir } = c.sight; if (aside && q.c === c && (c.out ? q.aside && q.nth === this.nth : this.nth - q.nth < 2) && q.at.distanceToSquared(at) < 0.02 && q.dir.dot(dir) > 0.998) { from(E, q.map, E.lampMat.value[i]); return }
        if (!aside && !c.out || shinesOn(c, this.sight)) { draw(this.coneMap!, i, c.screen, c.sight, c.out); q.c = c; q.nth = this.nth; q.aside = aside; q.at.copy(at); q.dir.copy(dir); q.map.copy(c.map) } from(E, c.map, E.lampMat.value[i])
      }
      this.cones.slice(0, free).forEach(cast); lent.forEach((c, i) => cast(c, CONES - 1 - i)); for (const s of this.shines) if (s.shade! >= free) s.shade = -1
    }
  }
  /** Begins the map of a light that comes out of an opening. */
  private outlet(on: Canvas, i: number, screen: Matrix4, { at, right, up, half: [w, h], round }: Outlet) {
    const x = this.fx('outlet', i), e = screen.elements, U = x.uniforms, way = (r: number, v: Vector3, k: number) => (e[r] * v.x + e[r + 4] * v.y + e[r + 8] * v.z) * k, rows = [0, 1, 3].flatMap((r) => [way(r, right, w), way(r, up, h), way(r, at, 1) + e[r + 12]]) as Parameters<Matrix3['set']>, { group } = this
    ;(U.to.value as Matrix3).set(...rows).invert(); U.round.value = round ? 1 : 0; this.group = this.gpu.group0({}, true); this.run(x, on, { depth: true }); this.group = group
  }
  /** @internal Is the shader there that this needs? If not it is asked for. */ get outlets() { return !!this.pipeOf(this.fx('outlet'), CONE, true).made }
  /** @internal Far shadows may be a few pictures old: only one view is drawn, and time runs. */ lazy = false; /** The maps were only rehearsed: not everything that throws a shadow is in them. */ private dark = false
  /** @internal Which pictures of the scene the shaders that run next may read. */ with(s: Shared) { this.group = this.gpu.group0(s) }
  /** @internal How strongly things that touch darken each other, as a power of the light that is left; never 0. */ get contact() { return Math.max(1e-3, this.post.ao * 1.5) }
  /** Does light go from thing to thing here (bounce.ts)? Then whoever helps out with a lamp of their own for light that is thrown back may take most of it away. */ get bounces() { return this.gpu.turns.NEAR && this.quality.bounce && this.post.bounce > 0 }
  /** Does what is wet or polished show the things around it (mirrored() in gpu/parts.ts), and not only the sky? */ get mirrors() { return this.quality.mirrors && this.post.mirrors > 0 && this.gpu.card.kind === 'webgpu' }
  /** Puts this view's eye on the card. Lights from all around that the scene brings along count for as long as that takes. */
  private sendEye() { const { sky, ground } = this.lights, H = GLOBALS.gHemiSky.value, G = GLOBALS.gHemiGround.value; H.add(sky); G.add(ground); const at = this.gpu.eye(this.eyes); H.sub(sky); G.sub(ground); return at }
  /** Draws a view onto the screen, or on something else: a portrait, with all that the look does to a picture, but without what the game itself adds to it. */
  render(scene: Scene, view: View, dt: number, sunVisible: number, out: Canvas | null = null, first = true) { const { gpu } = this, { shapes } = gpu, within = gpu.open, all = shapes.whole, run = () => this.show(scene, view, dt, sunVisible, out, first); if (out) shapes.whole = true; try { if (out) this.sits(run); else run() } finally { shapes.whole = all; gpu.open = within /* whatever went wrong in this one, the next begins anew */ } }
  /**
   * Whoever has their picture taken stands in the sun, wherever the game is. As long as nothing of a scene was shown, whatever else a place may switch does not count either: so all portraits need the same shaders
   * while a game begins, and these can be made before anybody asks for one.
   */
  private sits<T>(paint: () => T): T {
    const t = this.gpu.turns as Record<string, boolean>, was = { ...t }; if (this.unseen) { this.look?.(); const { SOFT, NEAR } = this.goal; for (const k in t) t[k] = false; t.SOFT = !!SOFT; t.NEAR = !!NEAR } t.SUN = true
    try { return paint() } finally { Object.assign(t, was) }
  }
  /** @internal Are the shaders there that render() needs for a picture of these, all by themselves? If not they are asked for, and this ends when they have come. */
  sitting(who: Object3D[]): Promise<unknown> | undefined {
    const { gpu, drawer } = this, was = [gpu.patient, gpu.foreseen], all: (Promise<void> | undefined)[] = []; gpu.patient = false; gpu.foreseen = true
    try { this.sits(() => this.kinds(this.samples, (T) => gpu.record(() => {
      for (const p of [...drawer.sitting(who, drawer.on(T.solid), SUN), ...this.ends(T)]) if (!p.made && !p.dead) all.push(p.asked)
      if (gpu.turns.NEAR) for (const w of this.looks(T)) if (!w.ready) all.push(w.asked)
    }))) } finally { [gpu.patient, gpu.foreseen] = was } const left = all.filter((p) => p); return left.length ? Promise.all(left) : undefined
  }
  /**
   * What one of the others sees who look at the scene: a mirror, a monitor, a portal (panes.ts). The same things in the same light as for those who play, solid and seen through, but without what only a whole picture has: glow, light
   * that goes from thing to thing, focus and the colours of the look, for all that is added to the picture in which it is shown. So to holds light, not colours. cut: nothing on the far side of that is seen. airy: light in the air as well, for one
   * whose room somebody will compare with their own, or step into.
   */
  glimpse(scene: Scene, cam: PerspectiveCamera, to: Sheet, cut?: Plane, airy = false) {
    this.scene = scene; const { gpu, drawer, eyes: E, sight, quality: Q } = this, { w, h } = to, T = this.shop(to), sky = scene.background as Color | null, back = sky?.isColor ? _c.copy(sky) : _c.set(0, 0, 0)
    if (this.sun) { const s = this.aside.sun ??= new Sun(), { position, color, intensity, castShadow, far, focus, size } = this.sun; s.position.copy(position); s.color.copy(color); Object.assign(s, { intensity, castShadow, far: Math.min(far, 80), focus, count: 2, size: Math.min(1024, size) }) }
    gpu.begin(); settle(scene); this.late.updateMatrixWorld(); cam.updateMatrixWorld(); drawer.gather(scene, false, cam); drawer.gather(this.late, true, cam, false); lookThrough(E, cam, w, h, cut)
    E.fresh.value = 1; E.before.value.copy(E.viewProj.value); E.frame.value = ++this.glimpsed % 1024; E.seen.value = E.mirrors.value = E.air.value.w = E.moved.value[0].w = 0; E.part.value.set(1, 1, 1, 1); E.ground.value.set(0, 0, 0)
    sight.from(E.viewProj.value); sight.mask = cam.layers.mask; sight.eye = cam; sight.at.copy(E.eye.value); sight.dir.copy(E.look.value); sight.measure(cam.projectionMatrix, h, Q.rough[0])
    this.lights.take(drawer.lights as Light[]); this.shadows(scene, cam, false, true); this.lights.sort(this.lights.own.length ? [...this.shines, ...this.lights.own] : this.shines, cam, w, h, Math.min(Q.lights, gpu.mostLamps), E, gpu.turns.CONES)
    gpu.lamps(this.lights.list.subarray(0, Math.max(1, this.lights.n) * 24) as Float32Array<ArrayBuffer>, (E.lamps.value.y ? this.lights.grid : NONE) as Uint32Array<ArrayBuffer>)
    const maps: Shared = { sunMap: this.aside.sunMap?.card.view, lampMap: this.coneMap?.card.view }, lit = airy && this.air.lay(E, cam, w, h, w * h / (gpu.card.canvas.width * gpu.card.canvas.height)); if (lit) { const was = this.air.last(cam, E.viewProj.value, this.now); if (was) { from(E, was, E.before.value); E.fresh.value = 0 } }
    const at = this.at0 = this.sendEye(); if (lit) { this.with(maps); maps.airGrid = this.air.fill(cam, cut) } const solid = this.seen('solid', sight, T.solid), pass = gpu.pass(T.solid, { label: 'glimpse', clear: [back.r, back.g, back.b, 1] }); drawer.draw(pass, solid, sight, gpu.group0(maps, false, 'solid'), at); pass.end()
    if (T.fineDepth) { const x = this.fx('depth', 2); x.uniforms.fine.value = T.fineDepth; this.with(maps); this.run(x, T.onDepth, { depth: true }) }
    const on: Canvas = { ...face(T.color), depth: T.depthFace, depthFormat: T.depth.made }, late = this.seen('late', sight, on); if (late.length) {
      this.with({ ...maps, sceneDepth: T.depth.card.view }); if (this.needsCopy > 0) { const x = this.fx('copy', 3); x.uniforms.tMap.value = T.color; this.run(x, face(T.copy)) } this.close(late, T)
      const behind: Shared = { ...maps, sceneDepth: T.depth.card.view, sceneColor: this.needsCopy > 0 ? T.copy.card.view : undefined }, deep = late.some((r) => r.pipe.deep) ? T.needDeep() : undefined; if (deep) { const x = this.fx('depth', 3); x.uniforms.fine.value = T.depth; this.run(x, deep.on, { depth: true }) }
      const pass = gpu.pass(deep ? { ...on, depth: deep.on.depth } : on, { label: 'glimpse, late', clear: null, depth: deep ? 'load' : 'read' }); drawer.draw(pass, late, sight, gpu.group0(behind, false, 'late'), at); pass.end()
    }
    gpu.submit()
  }
  /** Draws how near those bodies are that one looks through, for their shaders. */
  private close(late: ReturnType<Pipeline['seen']>, T: Targets) {
    this.drawer.near(late, this.sight).forEach((list, i) => { if (!list.length) return; const to = T.needNear(i), u = i ? SHAPES : GLASS; this.nearest(list, to); if (u.value !== to) { u.value = to; for (const r of late) if ((r.m as Shader).uniforms?.glassDepth === u) r.dress.again() } })
  }
  private show(scene: Scene, view: View, dt: number, sunVisible: number, out: Canvas | null, first: boolean) {
    this.scene = scene; if (first && !out) { this.nth++; this.air.drift(dt) } if (!out) this.turnAll(scene, view.camera); const { gpu, post: P, quality: Q, drawer, eyes: E } = this, cam = view.camera, px = P.pixel > 0 ? P.pixel : 1, pr = gpu.card.canvas.width / Math.max(1, this.across), W = Math.max(2, Math.round(view.w * pr)), H = Math.max(2, Math.round(view.h * pr)), w = Math.max(2, Math.round(W / px)), h = Math.max(2, Math.round(H / px)), T = this.targets(w, h), persp = !!(cam as PerspectiveCamera).isPerspectiveCamera
    if (first && !out) this.risen = !gpu.turns.SHINE ? 0 : gpu.patient ? 1 : Math.min(1, this.risen + dt * 2)
    gpu.begin(); settle(scene); this.late.updateMatrixWorld(); cam.updateMatrixWorld(); if (this.unseen && gpu.patient && !out) this.foretell(T, scene, cam); if (!out) this.unseen = false; drawer.gather(scene, false, cam); drawer.gather(this.late, true, cam, false); lookThrough(E, cam, w, h); const past = this.recall(cam, E, w, h, !!out); this.sight.from(E.viewProj.value); this.sight.mask = cam.layers.mask; this.sight.eye = cam; this.sight.at.copy(E.eye.value); this.sight.dir.copy(E.look.value); this.sight.measure(cam.projectionMatrix, h, Q.rough[0]); const { scale } = past; if (persp && past.deepened >= 0 && past.deepened === past.row - 1) gpu.chooser.hide({ deep: past.deep, from: this.was.elements, proj: scale, w, h, gone: past.gone, sight: this.sight }); scale[0] = cam.projectionMatrix.elements[0]; scale[1] = cam.projectionMatrix.elements[5]
    this.lights.take(drawer.lights as Light[]); if (!out) this.aimed = this.lights.own.some((s) => !!s.dir || s.shade! >= 0); this.shadows(scene, cam, !!out)
    this.lights.sort(this.lights.own.length ? [...this.shines, ...this.lights.own] : this.shines, cam, w, h, Math.min(Q.lights, gpu.mostLamps), E, gpu.turns.CONES); gpu.lamps(this.lights.list.subarray(0, Math.max(1, this.lights.n) * 24) as Float32Array<ArrayBuffer>, (E.lamps.value.y ? this.lights.grid : NONE) as Uint32Array<ArrayBuffer>)
    const near = gpu.turns.NEAR && persp, shows = Q.mirrors && persp ? Math.min(1, P.mirrors) * this.risen : 0, maps: Shared = { sunMap: this.sunMap?.card.view, lampMap: this.coneMap?.card.view }, last = () => past.kept ? { ...maps, sceneColor: past.picture().card.view } : maps
    E.seen.value = near && past.kept ? this.contact : 0; E.mirrors.value = past.kept ? shows : 0; E.part.value.set(1, 1, 1, 1); E.ground.value.copy(past.ground); if (past.kept) this.moved.tell(E.eye.value, E.moved.value); else E.moved.value[0].w = 0; E.air.value.w = 0
    const lit = !out && this.air.lay(E, cam, w, h, W * H / (gpu.card.canvas.width * gpu.card.canvas.height)); let at = this.at0 = this.sendEye(), taken = false; if (lit) { this.with(maps); maps.airGrid = this.air.fill(cam) }
    if (this.stages.lit.length && !out) { this.with(last()); this.stage('lit', view) }
    // 1. everything solid
    const bg = scene.background as any; if (bg && !bg.isColor) warn('scene.background takes only a colour here.', "A panorama all around: g.sky({ picture: 'my_sky' }) or g.sky({ hdri: 'env_forest' })."); const back = bg?.isColor ? _c.copy(bg) : _c.set(0, 0, 0), solid = this.seen('solid', this.sight, T.solid), here = { ...maps, sceneDepth: T.depth.card.view }
    const paint = () => { const pass = gpu.pass(T.solid, { label: 'solid', clear: [back.r, back.g, back.b, 1], first: !out && gpu.count.passes === 0 }); drawer.draw(pass, solid, this.sight, gpu.group0(last(), false, 'solid'), at); pass.end() }
    paint(); if (T.fineDepth) { const x = this.fx('depth'); x.uniforms.fine.value = T.fineDepth; this.with(maps); this.run(x, T.onDepth, { depth: true }) } // from here on the depth can be read
    // 2. what the next picture wants to know of this one. A picture without a last one looks around at once and is painted again with what that found; while a tool waits for it, until light has bounced some times.
    if (gpu.card.kind === 'webgpu' && (near || shows > 0 || this.keeps.picture > 0) && !this.rehearsing) {
      const K = this.keeper ??= new Keeper(this), B = this.bounce ??= new Bounce(this); let again = (near || shows > 0) && !past.kept ? gpu.patient && !gpu.card.software ? 3 : 1 : 0
      E.ground.value.copy(groundSeen(cam as PerspectiveCamera, w, h, this.ground, past.ground)); this.at0 = this.sendEye()
      for (let anew = again > 0; ; again--) {
        if (anew) { E.seen.value = 0; this.at0 = this.sendEye() } this.with(here); if (!K.take(past, T.color, anew) || near && !B.run(past, T, here, anew)) break; past.next(); taken = true
        if (!again) break; E.seen.value = near ? this.contact : 0; E.mirrors.value = shows; at = this.at0 = this.sendEye(); paint(); anew = gpu.patient
      }
    }
    this.with(here); if ((this.keeps.deep || persp && !out && gpu.chooser.worth) && gpu.card.kind === 'webgpu') (this.keeper ??= new Keeper(this)).deepen(past); if (!out) this.stage('solid', view)
    // From here on the alpha says how much of the solid scene still shows. Effects cover it, and ink lines and the faded backdrop with it.
    const blank = P.ink > 0 || this.backdrop > 0; if (blank) this.run(this.fx('blank'), face(T.color))
    // 3. water, glass, particles
    const on: Canvas = { ...face(T.color), depth: T.depth.faces[0] && T.depthFace, depthFormat: T.depth.made }, late = this.seen('late', this.sight, on), covered = late.length > 0 || !out && this.stages.late.length > 0; let firm = T.depth /* what ink lines take for solid */
    if (covered) {
      // what lies behind: the picture that was just kept for the next one, or a copy
      if (!taken && this.needsCopy > 0) { const x = this.fx('copy'); x.uniforms.tMap.value = T.color; this.run(x, face(T.copy)) }
      const shown = taken ? past.picture() : this.needsCopy > 0 ? T.copy : undefined; if (taken) { const [a, b] = past.small, { w: W, h: H } = shown!; E.part.value.set(a / W, b / H, (a - 0.51) / W, (b - 0.51) / H) } E.seen.value = 0; E.mirrors.value = taken ? shows : 0; E.before.value.copy(E.viewFrom.value); E.moved.value[0].w = 0; at = this.at0 = this.sendEye()
      this.close(late, T)
      const g0 = this.group, behind: Shared = { ...maps, sceneDepth: T.depth.card.view, sceneColor: shown?.card.view }; this.group = gpu.group0(behind); if (!out) this.stage('late', view); this.group = g0
      // Shaders read the depth of the solid scene, and nobody can write to what is being read: what is seen through and hides what lies behind it gets a depth of its own. From then on that one counts: focus, beams, ink lines and the backdrop go by such surfaces too.
      const wet = P.ink > 0 && late.some((r) => r.m.userData.skin), deep = wet || late.some((r) => r.pipe.deep) ? T.needDeep() : undefined; if (deep) { this.run(this.second(T), deep.on, { depth: true }); if (!wet) firm = deep.sheet }
      const to = deep ? { ...on, depth: deep.on.depth } : on, g1 = gpu.group0(behind, false, 'late'), lay = (list: typeof late) => { if (!list.length) return; const pass = gpu.pass(to, { label: 'late', clear: null, depth: deep ? 'load' : 'read' }); drawer.draw(pass, list, this.sight, g1, at); pass.end() }
      const over = (r: typeof late[0]) => !!r.of.o.userData.effect, from = out ? -1 : late.findIndex(over), only = from < 0 ? undefined : this.inSight(w, h); if (only && T.glow.length && this.there([this.fx('clear'), face(T.color)])) {
        // Heroes and foes are seen through effects: so these are drawn apart from the rest, with a look at the picture before and after. The glow is worked out later, and lends the room for both.
        let till = late.length; while (!over(late[till - 1])) till--; const x = this.fx('clear'), U = x.uniforms, look = (i: number, to: Sheet) => { const c = this.fx('copy', i), [l, t, a, b] = only.map((v) => v >> 1); c.uniforms.tMap.value = T.color; this.run(c, face(to), { only: [l, t, Math.min(a + 2, to.w - l), Math.min(b + 2, to.h - t)] }); return to }
        if (!blank) this.run(this.fx('blank'), face(T.color), { only }); lay(late.slice(0, from)); U.tWas.value = look(1, T.glow[0]); lay(late.slice(from, till)); U.tNow.value = look(2, T.bloom[0]); this.run(x, face(T.color), { only }); lay(late.slice(till))
      } else lay(late)
      if (deep) this.group = gpu.group0({ ...maps, sceneDepth: deep.sheet.card.view })
      // Water is seen through and yet a surface: focus, beams, ink lines and the backdrop go by it, not by what lies under it. Its material says so: userData.skin.
      if (blank || Q.dof && P.dof > 0 || Q.rays && P.rays > 0 && sunVisible > 0) { const skins = this.seen('skin', this.sight, T.onDepth); if (skins.length) { const pass = gpu.pass(deep?.on ?? T.onDepth, { label: 'skins', depth: 'load' }); drawer.draw(pass, skins, this.sight, gpu.group0(maps, false, 'skin'), at); pass.end() } }
    }
    const src = T.color, final = this.fx('grade'), F = final.uniforms; let part: Sheet | undefined
    // 4. glow
    if (Q.bloom && (P.bloom > 0 || P.auto > 0) && T.bloom.length) {
      const last = T.bloom.length - 1, [was, now] = past.meter(), speed = out || past.metered !== this.cuts ? 1 : 1 - Math.exp(-dt * 2.2), bit = T.bloom[Math.min(3, last)]; let there = true; past.metered = this.cuts
      if (gpu.card.kind === 'webgpu') { const G = this.glowing ??= new Glow(this); there = G.ready; if (there) G.run(src, T.bloom, T.glow, { from0: P.bloomFrom, glow: P.bloom > 0, part: bit, was, now, speed }) }
      else {
        let from: Sheet = src; T.bloom.forEach((b, i) => { const x = this.fx('down', i); x.uniforms.first.value = i ? 0 : 1; x.uniforms.tMap.value = from; x.uniforms.step.value.set(1 / from.w, 1 / from.h); x.uniforms.from0.value = P.bloomFrom; this.run(x, face(b)); from = b })
        if (P.bloom > 0) for (let i = last - 1; i >= 0; i--) { const a = i === last - 1 ? T.bloom[i + 1] : T.glow[i + 1], x = this.fx('up', i); x.uniforms.tMap.value = a; x.uniforms.tBase.value = T.bloom[i]; x.uniforms.step.value.set(1 / a.w, 1 / a.h); this.run(x, face(T.glow[i])) }
        const x = this.fx('meter'); x.uniforms.tMap.value = bit; x.uniforms.tPrev.value = was; x.uniforms.speed.value = speed; this.run(x, face(now))
      }
      F.tBloom.value = there ? T.glow[0] ?? null : null; F.tLum.value = there ? now : null; if (there) { F.tPart.value = part = bit; F.part0.value.set(P.local, this.room, 1 / bit.w, 1 / bit.h) } else F.part0.value.x = 0
    } else F.part0.value.x = 0
    // 5. shafts of light
    let rays = 0
    if (Q.rays && P.rays > 0 && sunVisible > 0) {
      const s = _v.copy(GLOBALS.gSunDir.value).multiplyScalar(1e4).add(cam.position as Vector3).project(cam), facing = _v2.copy(GLOBALS.gSunDir.value).dot(_v3.set(0, 0, -1).transformDirection(cam.matrixWorld)), edge = Math.max(Math.abs(s.x), Math.abs(s.y)); rays = facing > 0 ? sunVisible * Math.min(1, Math.max(0, 1.6 - edge) * 1.6) * Math.min(1, facing * 3) : 0
      if (rays > 0.01 && !this.there([this.fx('rayMask'), face(T.rays[0])], [this.fx('rayBlur'), face(T.rays[0])])) rays = 0; if (rays > 0.01) {
        const sx = s.x * 0.5 + 0.5, sy = 0.5 - s.y * 0.5, x = this.fx('rayMask'); x.uniforms.tMap.value = src; x.uniforms.sunAt.value.set(sx, sy); x.uniforms.aspect.value = w / h; this.run(x, face(T.rays[0]))
        for (let i = 0; i < 2; i++) { const b = this.fx('rayBlur', i); b.uniforms.sunAt.value.set(sx, sy); b.uniforms.tMap.value = T.rays[i]; b.uniforms.stride.value = i ? 0.055 : 0.008; this.run(b, face(T.rays[1 - i])) } F.tRays.value = T.rays[0]
      }
    }
    // Beams through the air, wherever something casts a shadow
    let beams = 0
    if (!lit && Q.rays && P.rays > 0 && sunVisible > 0 && persp && this.sunMap && E.sunParts.value.y > 0 && this.dust >= 0 && this.there([this.fx('beams'), face(T.beams[0])], [this.fx('soften'), face(T.beams[0])])) {
      const x = this.fx('beams'), a = T.beams[0]; x.uniforms.dust.value = this.dust; this.run(x, face(a)); for (let i = 0; i < 2; i++) { const s = this.fx('soften', 2 + i); s.uniforms.tMap.value = T.beams[i]; s.uniforms.dir.value.set(i ? 0 : 1 / a.w, i ? 1 / a.h : 0); this.run(s, face(T.beams[1 - i])) }
      F.tBeams.value = a; F.beamStep.value.set(1 / a.w, 1 / a.h); beams = P.rays
    }
    F.sunlight.value.copy(GLOBALS.gSunColor.value).multiplyScalar(beams * 0.36)
    // 6. focus
    const dof = Q.dof && P.dof > 0 && persp; if (dof) { const x = this.fx('dof'); x.uniforms.tMap.value = src; x.uniforms.focus.value.set(P.focus, P.focusRange, P.dof); x.uniforms.aspect.value = w / h; this.run(x, face(T.needDof())); F.tDof.value = T.needDof() }
    // 7. ink
    const ink = persp ? P.ink * Math.max(1, h / 1080) : 0; if (ink > 0) { const t = T.needInk(), x = this.fx('ink'); x.uniforms.step.value.set(ink / w, ink / h); x.uniforms.tSolid.value = firm; this.run(x, { ...face(t), colors: [t.faces[0]] }); gpu.pictures.halve(t.tex, gpu.encoder); F.tInk.value = t }
    // 8. the grade
    F.tMap.value = src; F.res.value.set(w, h); F.time.value = GLOBALS.gTime.value % 100
    const L = this.room > 0 ? this.lamplight : undefined, k = this.room, num = (n: 'saturation' | 'warmth' | 'split') => L?.to[n] !== undefined && P[n] === L.from[n] ? P[n] + (L.to[n]! - P[n]) * k : P[n], col = (n: 'shadows' | 'highlights', v: Vector3) => { v.fromArray(P[n]); if (L?.to[n] && P[n].every((x, i) => x === L.from[n][i])) v.lerp(_tint.fromArray(L.to[n]!), k) }
    F.uA.value.set(P.exposure * (this.dim < 1 && F.tLum.value ? Math.max(0.12, this.dim) ** P.auto : 1), P.auto * (F.tLum.value ? 1 : 0), P.contrast, num('saturation')); F.uB.value.set(num('warmth'), P.tintShift, num('split'), P.fade); F.uC.value.set(Q.bloom ? P.bloom : 0, P.rays * rays, P.vignette, P.grain); F.uD.value.set(P.fringe, px > 1 ? 0 : P.sharpen, P.rush, P.palette)
    F.eyes.value.set(P.gloom, 2 ** (this.bright > 0 ? -0.62 * this.bright : -0.32 * this.bright)); F.back.value.set(persp ? this.backdrop : 0, P.focus, P.focusRange); col('shadows', F.shadows.value); col('highlights', F.highlights.value); F.ink.value.set(...P.inkColor, ink); F.flash.value.fromArray(P.flash); F.tone.value = { film: 0, agx: 1, neutral: 2, punch: 3, none: 4 }[P.tone]; F.on.value.set(dof ? 1 : 0, covered ? 1 : 0, px > 1 ? 1 : 0, Math.max(1.5, 3.3 + Math.log2(h / 1080)))
    const peak = F.peak.value = this.glow && !out && glowing() && !(P.palette > 1) ? Math.max(1, P.peak) : 1
    // 9. smooth edges, unless the look wants pixels. Grain comes after that.
    const to: Canvas = out ?? { w: gpu.card.canvas.width, h: gpu.card.canvas.height, colors: this.rehearsing ? [] : [gpu.card.context.getCurrentTexture().createView()], fine: [], formats: [gpu.card.format], samples: 1 }, o = { clear: first, last: true, rect: out ? out.rect : [Math.round(view.x * pr), to.h - Math.round(view.y * pr) - H, Math.min(W, to.w), Math.min(H, to.h)] as [number, number, number, number] }; if (o.rect && !out) { o.rect[0] = Math.max(0, Math.min(o.rect[0], to.w - o.rect[2])); o.rect[1] = Math.max(0, Math.min(o.rect[1], to.h - o.rect[3])) }
    const own = out ? [] : this.after.filter((x) => x.visible && this.fits(x, face(T.needLast(0)))), soft = this.smooths; if (!soft && !own.length) this.run(final, to, o)
    else {
      let t = T.needLast(0); if (soft) F.uC.value.w = 0; this.run(final, face(t)); own.forEach((x, i) => { if (x.uniforms.tMap) x.uniforms.tMap.value = t; if (!soft && i === own.length - 1) return this.run(x, to, o); this.run(x, face(t = T.needLast((i + 1) % 2))) })
      if (soft) { const x = this.fx('smooth'); x.uniforms.tMap.value = t; x.uniforms.step.value.set(1 / w, 1 / h); x.uniforms.time.value = F.time.value; x.uniforms.grainy.value = P.grain; x.uniforms.peak.value = peak; this.run(x, to, o) }
    }
    const other = !out && !this.turning ? gpu.changed() : undefined; if (other) this.renew(T, scene, cam, other); gpu.submit()
  }
  /** The part of the picture, in pixels, in which those stand who have to stay in sight; and tells the shader who they are. Nobody hides themselves from their own eye. */
  private inSight(w: number, h: number): [number, number, number, number] | undefined {
    const { who, how } = this.clear, U = this.fx('clear').uniforms, W = U.who.value as Vector4[], H = U.how.value as Vector4[], E = this.eyes, P = E.proj.value.elements, box = [w, h, 0, 0]; let n = 0
    if (this.post.clear > 0) for (let i = 0; i < who.length && who[i].w > 0; i++) {
      const p = _v.set(who[i].x, who[i].y, who[i].z).applyMatrix4(E.view.value), r = Math.max(how[i].x, who[i].w) * 1.2, far = -p.z; if (far < -r || p.length() < r * 0.8) continue
      const near = E.persp.value ? Math.max(0.05, far - r) : 1, mid = E.persp.value ? Math.max(near, far) : 1, x = p.x / mid * P[0] - P[8], y = p.y / mid * P[5] - P[9], a = r / near * P[0], b = r / near * P[5]; if (x - a > 1 || x + a < -1 || y - b > 1 || y + b < -1) continue
      box[0] = Math.min(box[0], (x - a + 1) * w / 2); box[1] = Math.min(box[1], (1 - y - b) * h / 2); box[2] = Math.max(box[2], (x + a + 1) * w / 2); box[3] = Math.max(box[3], (1 - y + b) * h / 2); W[n].copy(who[i]); H[n++].copy(how[i])
    }
    if (n < W.length) W[n].w = 0; U.least.value = Math.min(1, this.post.clear); const l = Math.max(0, Math.floor(box[0])), t = Math.max(0, Math.floor(box[1])), a = Math.min(w, Math.ceil(box[2])) - l, b = Math.min(h, Math.ceil(box[3])) - t; return n && a > 1 && b > 1 ? [l, t, a, b] : undefined
  }
  /** Draws how near these things are to the eye of this picture, each pixel the nearest of them. */
  private nearest(list: ReturnType<Drawer['near']>[0], to: Sheet) {
    const { gpu, casting: C, eyes: E } = this, e = C.viewProj.value.copy(E.viewProj.value).elements; for (let i = 0; i < 4; i++) e[i * 4 + 2] = e[i * 4 + 3] - e[i * 4 + 2]; C.eye.value.copy(E.eye.value); root(C, E.eye.value); C.look.value.copy(E.look.value); C.casting.value = 1; gpu.count.passes++
    const pass = gpu.encoder.beginRenderPass({ label: 'glass', colorAttachments: [], depthStencilAttachment: { view: to.faces[0], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); this.drawer.draw(pass, list, this.sight, gpu.group0({}, false, 'shadow'), gpu.eye(C)); pass.end()
  }
  /** Width of the page's picture in page pixels. */ across = 1
  private get smooths() { const P = this.post; return this.quality.smooth && !(P.pixel > 1) && !(P.palette > 1) }
  /** What plugins have brought when they were installed. */ private lasting?: { after: Shader[]; stages: unknown[]; picture: number; deep: number }
  /** @internal A new scene begins, without the effects and stages that the one before has added. */
  leave() {
    const { after, stages, keeps } = this, all = Object.values(stages), L = this.lasting ??= { after: [...after], stages: all.flat(), ...keeps }
    after.splice(0, after.length, ...L.after); for (const l of all) l.splice(0, l.length, ...l.filter((f) => f.stays || L.stages.includes(f))); keeps.picture = L.picture; keeps.deep = L.deep
    this.drawer.leave(); this.air.drop(); this.blink(); this.scene = this.turning = this.besides = undefined; this.coneMap?.dispose(); this.coneMap = undefined // large, and not every scene has lamps that need it
  }
  /** Forget the last picture and what the eye was used to, for a hard cut. */
  cut() { this.cuts++ }

  /** Mirrors that come behind the first picture rise in half a second. */ private risen = 0
  /** Tools do not make shaders ready, they wait for each. So that they do not call late what a player's loading screen would have made ready, it is only written down here. */
  private foretell(T: Targets, scene: Object3D, cam: Camera, of?: Set<Material>) { const { gpu } = this; gpu.dry = true; try { this.askAll(T, scene, cam, of) } finally { gpu.dry = false } }
  /** These materials were changed while the game runs. Whoever wears them in sight has the new shader by now; this asks for those of all who rest, and for nobody else's: to ask for everything takes a slow phone ten milliseconds. */
  private renew(T: Targets, scene: Object3D, cam: Camera, of: Set<Material>) { const { gpu } = this; if (gpu.patient) return this.foretell(T, scene, cam, of); gpu.foreseen = true; try { this.askAll(T, scene, cam, of) } finally { gpu.foreseen = false } }
  /** @internal What this scene was told to foresee. What all its shaders need is only known when it is there, and may change while it is played (see turn()): so these things are asked for with all others. */ readonly coming = new Set<Object3D>()
  /** Asks for the shaders of all there is (or only of what wears these materials), as things are drawn now; for the one that bent air and glass need first; and for those that paint light in the air: the eye may turn to the sun, or the sun rise, at any moment. And something that is seen through may come. */
  private askAll(T: Targets, scene: Object3D, cam: Camera, of?: Set<Material>) {
    if (!of) { this.air.ready(); this.pipeOf(this.second(T), T.onDepth, true); this.pipeOf(this.fx('copy'), face(T.color)); if (this.post.clear > 0) for (const x of ['blank', 'clear'] as const) this.pipeOf(this.fx(x), face(T.color)); if (T.rays.length && this.post.rays > 0) { for (const x of ['rayMask', 'rayBlur'] as const) this.pipeOf(this.fx(x), face(T.rays[0])); for (const x of ['beams', 'soften'] as const) this.pipeOf(this.fx(x), face(T.beams[0])) } }
    this.drawer.gather(scene, false, cam, true, true); this.drawer.gather(this.late, true, cam, false, true); for (const o of this.coming) this.drawer.gather(o, false, cam, false, true); this.drawer.ready(this.drawer.on(T.solid), this.drawer.on({ ...face(T.color), depthFormat: T.depth.made }), this.drawer.on(T.onDepth), [SUN, ...(this.cones.length || this.aimed ? ['depth32float' as const] : [])], of)
  }
  /** @internal Is there a three.js light of the game's own that shines one way or throws a shadow? */ aimed = false
  private goal: Partial<Gpu['turns']> = {}; /** A turn that waits for its shaders. there: they have come. calm: nobody would miss them for a while. */ private turning?: { next: Partial<Gpu['turns']>; msaa: number; calm: boolean; there: boolean; rounds: number }
  /** Samples per pixel that the scene is drawn with. All shaders hang on that too: whoever picks another quality goes on with those there are until the others have come. */ private get samples() { return this.unseen ? this.quality.msaa : this.many }
  private many = 0
  /** Turns a switch of all shaders (see gpu.turns), from the next picture on, or as soon as they are translated: until then everything is drawn as before. */
  turn(k: keyof Gpu['turns'], on: boolean) { this.goal[k] = on }
  /** @internal Nothing of this scene has been shown yet: switches turn at once. */ unseen = true; /** @internal Says what there is now, before anything is drawn. */ look?: () => void
  private turnAll(scene: Object3D, cam: Camera) {
    if (this.unseen) { this.aimed = false; scene.traverseVisible((o: any) => { this.aimed ||= !!(o.isSpotLight || o.isRectAreaLight || o.isDirectionalLight && o.castShadow) }); this.look?.() } const { gpu, goal } = this, { msaa } = this.quality, now = this.unseen, t = gpu.turns, it = now ? undefined : this.turning; if (now) this.turning = undefined
    if (it) { if (!it.there || it.rounds++ < 4 && this.missing(it, scene, cam) /* a material has changed meanwhile, and its shader is still missing for this turn */) return; this.turned(it) }
    let other = msaa !== this.many; for (const k in goal) if ((goal as any)[k] !== (t as any)[k]) other = true
    if (!other) return; if (now || gpu.patient) { const shine = t.SHINE; Object.assign(t, goal); this.many = msaa; if (now && !gpu.patient) t.SHINE &&= shine; if (!now) this.kinds(msaa, (T) => this.foretell(T, scene, cam)); return } // nobody waits for the first picture because of mirrors: their shaders are long. They come behind it, once and for all
    const turn = this.turning = { next: { ...goal }, msaa, calm: msaa === this.many && Object.keys(goal).every((k) => k === 'SHINE' || (goal as any)[k] === (t as any)[k]), there: false, rounds: 0 }; if (!this.missing(turn, scene, cam)) this.turned(turn)
  }
  private turned(it: NonNullable<Pipeline['turning']>) { Object.assign(this.gpu.turns, it.next); if (it.msaa !== this.many) { this.many = it.msaa; this.drop() } this.turning = undefined }
  /** Asks for the shaders of all there is as if a turn had been made already. True if some are still on their way: it turns when they have come. */
  private missing(it: NonNullable<Pipeline['turning']>, scene: Object3D, cam: Camera): boolean {
    const { gpu } = this, t = gpu.turns, was = { ...t }; Object.assign(t, it.next); gpu.foreseen = true; gpu.idle = it.calm; try { gpu.record(() => this.kinds(it.msaa, (T) => this.askAll(T, scene, cam))) } finally { gpu.foreseen = gpu.idle = false; Object.assign(t, was) }
    const asked = gpu.pending(it.calm); it.there = false; if (asked.length) void Promise.all(asked).then(() => { it.there = true }); return asked.length > 0
  }
  /** While a picture is rehearsed no shader is forced through: what is missing is asked for, and what it would have drawn is left out. */ private rehearsing = false
  /** Draws a picture that nobody will see, to find out what it needs. All of that is asked for at once and in its order, beside the main thread of the card, where one shader after the other would hold up everything else. */
  private rehearse(draw: () => void) {
    const { gpu } = this, was = gpu.patient; gpu.patient = false; gpu.hurry = this.rehearsing = this.unseen = true // the first of its scene: all switches of the shaders turn at once
    gpu.anew(true); try { draw() } finally { gpu.anew(); gpu.patient = was; this.rehearsing = false; this.unseen = true; this.blink(); this.air.drop() }
  }
  /**
   * Makes a scene ready while the loading screen still moves. A card that has never seen a game needs up to a quarter of a second for each shader, however short: so only those of the first picture are waited for,
   * most seconds at the longest. Whatever else may show at some moment is asked for behind them, and all but the hastiest players find it there.
   */
  async warm(draw: () => void, scene: Scene, view: View, told?: (done: number) => void, most = 15000) {
    await shaded(); mark('shaded'); this.rehearse(draw); const first = this.gpu.pending(); mark('rehearsed'); let done = 0; for (const p of first) void p.then(() => told?.(++done / first.length))
    let there = false; const wait = Promise.race([Promise.all(first), new Promise((r) => setTimeout(r, most))]).then(() => { there = true }), { shapes } = this.gpu; while (!there && shapes.thinking) { shapes.think(8); await new Promise((r) => setTimeout(r, 4)) /* there is time for simpler shapes now, and the loading screen still moves */ } await wait; mark('first shaders'); this.besides = () => this.others(scene, view)
  }
  private besides?: () => void
  /** @internal The first picture is on its way to the card: now the browser may read what is asked for besides. It reads one shader after the other, and all of them would only be in the way before. */ shown() { const f = this.besides; this.besides = undefined; this.gpu.serve(); f?.() }
  private behind: (() => void)[] | null = []
  /** @internal Asks for shaders that no first picture needs, behind those that it does need. */ later(ask: () => void) { if (this.behind && !this.gpu.patient) this.behind.push(ask); else ask() }
  /** @internal From now on nothing waits behind the first picture. */ release() { const b = this.behind; this.behind = null; if (b) for (const f of b) f() }
  /** @internal Asks for what every picture needs, whatever it shows: there is time for that while the first scene is being built. */
  early() {
    const { gpu, quality: Q, post: P } = this, { canvas } = gpu.card, px = Math.max(1, P.pixel); if (gpu.patient || gpu.card.software) return
    const T = this.targets(Math.max(2, Math.round(canvas.width / px)), Math.max(2, Math.round(canvas.height / px))), ask = (x: Shader, on: Canvas) => { this.pipeOf(x, on) }, was = gpu.turns.AIR, airy = gpu.turns.AIR = Q.air[0] > 0 && gpu.card.kind === 'webgpu' // hardly a sky is without any haze
    if (Q.bloom && (P.bloom > 0 || P.auto > 0) && T.bloom.length) { if (gpu.card.kind === 'webgpu') void (this.glowing ??= new Glow(this)).ready; else { ask(this.fx('down', 0), face(T.bloom[0])); if (P.bloom > 0) ask(this.fx('up', 0), face(T.glow[0])); ask(this.fx('meter'), { w: 1, h: 1, colors: [], fine: [], formats: [HDR], samples: 1 }) } }
    this.ends(T); if (airy) this.air.ready(true); gpu.turns.AIR = was
  }
  /** What every picture ends with: its depth once more, its colours, smooth edges. */
  private ends(T: Targets): Pipe[] {
    const screen: Canvas = { w: 1, h: 1, colors: [], fine: [], formats: [this.gpu.card.format], samples: 1 }, all: Pipe[] = []; if (T.fineDepth) { const x = this.fx('depth'); x.uniforms.fine.value = T.fineDepth; all.push(this.pipeOf(x, T.onDepth, true)) }
    if (this.smooths) all.push(this.pipeOf(this.fx('grade'), face(T.needLast(0))), this.pipeOf(this.fx('smooth'), screen)); else all.push(this.pipeOf(this.fx('grade'), screen)); return all
  }
  /** What the next picture wants to know of this one. */
  private looks(T: Targets): Work[] {
    const { gpu } = this, s = new Seen(gpu); s.w = T.w; s.h = T.h; const all: Work[] = [...(this.keeper ??= new Keeper(this)).ask(s, T.color)]; if (gpu.turns.NEAR) all.push(...(this.bounce ??= new Bounce(this)).ask(s, T)); s.drop(); return all
  }
  /** Asks for all that the first picture has not asked for. */
  private others(scene: Scene, view: View) {
    const { gpu } = this, { turns } = gpu, was = gpu.patient, shine = turns.SHINE; gpu.patient = false; gpu.idle = true; turns.SHINE = !!this.goal.SHINE // see turnAll()
    try {
      const pr = gpu.card.canvas.width / Math.max(1, this.across), px = Math.max(1, this.post.pixel), T = this.targets(Math.max(2, Math.round(view.w * pr / px)), Math.max(2, Math.round(view.h * pr / px)))
      if (gpu.turns.NEAR || gpu.turns.SHINE) this.kinds(this.samples, (T) => this.looks(T))
      scene.updateMatrixWorld(); gpu.record(() => this.askAll(T, scene, view.camera))
      this.release()
    } finally { gpu.patient = was; gpu.idle = false; turns.SHINE = shine }
  }
  /** @internal Asks for the shaders and pictures of things that are not in the scene yet. once: they come now, as in a menu, and no switch that turns later needs to know of them. */
  async foresee(things: Object3D[], cam: Camera, once = false) {
    for (const o of things) { o.updateMatrixWorld(); if (!once) this.coming.add(o) } if (this.unseen && !once) return; const { gpu, drawer } = this, was = gpu.patient; gpu.patient = false; gpu.foreseen = true
    try {
      const T = this.targets(...[...this.sets.values()].map((t) => [t.w, t.h] as [number, number]).pop() ?? [2, 2]); gpu.record(() => { things.forEach((o, i) => drawer.gather(o, false, cam, !i, true)); if (things.length) drawer.ready(drawer.on(T.solid), drawer.on({ ...face(T.color), depthFormat: T.depth.made }), drawer.on(T.onDepth), [SUN]) })
    } finally { gpu.patient = was; gpu.foreseen = false }
    await Promise.all(gpu.pending())
  }
  /** Draws how far everything lies from a camera without perspective: 0 near, 1 far. Into a sheet made of depth. False if some of it has no shaders yet: while a game runs nobody waits for them, and whoever asked comes again. */
  heights(scene: Object3D, cam: OrthographicCamera, to: Sheet): boolean {
    const { gpu, casting: C, sight, drawer: D } = this
    return gpu.record(() => {
      scene.updateMatrixWorld(); cam.updateMatrixWorld(); D.gather(scene, false, cam); lookThrough(C, cam, to.w, to.h); const e = _p.copy(cam.projectionMatrix).elements; for (let i = 0; i < 4; i++) e[i * 4 + 2] = 0.5 * (e[i * 4 + 3] + e[i * 4 + 2]); C.viewProj.value.multiplyMatrices(_p, cam.matrixWorldInverse); root(C, C.eye.value); C.casting.value = 1
      sight.from(C.viewProj.value); sight.mask = cam.layers.mask; sight.at.copy(C.eye.value); sight.dir.copy(C.look.value); sight.measure(cam.projectionMatrix, to.h, this.quality.rough[1]); const on: Canvas = { w: to.w, h: to.h, colors: [], fine: [], depth: to.faces[0], formats: [], depthFormat: to.made, samples: 1 }, list = D.pick('shadow', sight, D.on(on), undefined, true)
      if (!gpu.patient && list.some((r) => !r.pipe.made && !r.pipe.dead)) return false
      const pass = gpu.encoder.beginRenderPass({ label: 'heights', colorAttachments: [], depthStencilAttachment: { view: to.faces[0], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); D.draw(pass, list, sight, gpu.group0({}, false, 'shadow'), gpu.eye(C)); pass.end(); return true
    })
  }
  /** Draws a scene of its own into a target: a portrait, a map from above, a picture for a far-off tree. No effects; the light is what the scene brings along and what is given here. */
  picture(scene: Object3D, cam: Camera, to: RenderTarget | Canvas, o: { clear?: [number, number, number, number] | null; keep?: boolean; layer?: number; level?: number; rect?: [number, number, number, number]; shines?: Shine[]; want?: (o: Object3D) => boolean; /** Whatever has no shader yet is left out and asked for, and nobody waits. */ loose?: boolean; /** Where a player would have to wait for a shader nothing is drawn, and the answer is false: whoever asked comes again. */ later?: boolean } = {}): boolean {
    if (o.loose && this.rehearsing) return false // the first picture of a scene does not wait for what only this one shows
    const { gpu, casting: C, sight } = this, on = (to as RenderTarget).isRenderTarget ? gpu.pictures.target(to as RenderTarget, o.layer, o.level) : to as Canvas, rect = o.rect ?? on.rect, [, , w, h] = rect ?? [0, 0, on.w, on.h], was = gpu.patient; if (this.unseen) this.turnAll(scene, cam) /* while it still shows whether a player waits: nobody does for mirrors */; const idle = gpu.idle; const { shapes } = gpu, all = shapes.whole; gpu.patient = shapes.whole = !this.rehearsing && !o.loose; const later = !!o.later && !was; if (later) gpu.patient = false; if (o.loose) gpu.idle = true; if ((to as RenderTarget).isRenderTarget) gpu.painted = [...(to as RenderTarget).textures, (to as RenderTarget).depthTexture!]; let lent = false
    try { return gpu.record(() => {
      scene.updateMatrixWorld(); cam.updateMatrixWorld(); const D = this.drawer; D.gather(scene, false, cam); lookThrough(C, cam, w, h); C.casting.value = 0; C.air.value.w = 0; C.sunParts.value.set(0, -1, 0, 0); sight.from(C.viewProj.value); sight.mask = cam.layers.mask; sight.eye = cam; sight.at.copy(C.eye.value); sight.dir.copy(C.look.value); sight.measure(cam.projectionMatrix, h, this.quality.rough[0])
      this.lights.take(D.lights as Light[]); const shines = [...o.shines ?? [], ...this.lights.own], cones = shines.some((s) => !!s.dir); if (cones && !gpu.turns.CONES) { gpu.turns.CONES = true; lent = true } this.lights.sort(shines, cam, w, h, Math.min(64, gpu.mostLamps), C); gpu.lamps(this.lights.list.subarray(0, Math.max(1, this.lights.n) * 24) as Float32Array<ArrayBuffer>, (C.lamps.value.y ? this.lights.grid : NONE) as Uint32Array<ArrayBuffer>)
      GLOBALS.gHemiSky.value.add(this.lights.sky); GLOBALS.gHemiGround.value.add(this.lights.ground); const at = gpu.eye(C); GLOBALS.gHemiSky.value.sub(this.lights.sky); GLOBALS.gHemiGround.value.sub(this.lights.ground)
      const solid = [...D.pick('solid', sight, D.on(on), o.want)], late = [...D.pick('late', sight, D.on(on), o.want)]; if (later && [...solid, ...late].some((r) => !r.pipe.made && !r.pipe.dead)) return false; const pass = gpu.pass(on, { label: 'picture', clear: o.clear === undefined ? [0, 0, 0, 0] : o.clear, depth: on.depth ? o.clear === null ? 'load' : 'clear' : 'none', keepDepth: !!o.keep }); if (rect) pass.setViewport(...rect, 0, 1)
      D.draw(pass, solid, sight, gpu.group0({}, false, 'solid'), at); D.draw(pass, late, sight, gpu.group0({}, false, 'late'), at); pass.end(); return ![...solid, ...late].some((r) => !r.pipe.made && !r.pipe.dead)
    }) } finally { gpu.patient = was; shapes.whole = all; gpu.idle = idle; gpu.painted = undefined; if (lent) gpu.turns.CONES = false }
  }
}
/** So much of the width of a shadow's soft edge a shape may be off that throws it. */
const SOFTER = 0.2
/** How deep lies what the sun meets first: 65,536 steps over some hundred metres are some millimetres each. */
const SUN: GPUTextureFormat = 'depth16unorm'
const stencilled = (gpu: Gpu): GPUTextureFormat => gpu.device.features.has('depth32float-stencil8') ? 'depth32float-stencil8' : 'depth24plus-stencil8'
/** What the shadow of a lamp is drawn on. */ const CONE: Canvas = { w: 1, h: 1, colors: [], fine: [], formats: [], depthFormat: 'depth32float', samples: 1 }
const NONE = new Uint32Array(4), flag = (x: Shader, k: string, v: number) => { if (x.flags[k] !== v) { x.flags[k] = v; x.needsUpdate = true } }
/** A sheet as something to draw on. */
export const face = (s: Sheet, i = 0): Canvas => ({ w: s.w, h: s.h, colors: [s.faces[i]], fine: [], formats: [s.made], samples: s.samples })

class Targets {
  /** The recording it was last used in. */ used = 0
  /** The solid scene as the card draws it. */ solid: Canvas; fine?: Sheet; fineDepth?: Sheet; color: Sheet; depth: Sheet; depthFace: GPUTextureView; onDepth: Canvas
  /** Half as wide and high. */ private readonly a: number; private readonly b: number; private behind?: Sheet; private near?: Sheet; private told?: Sheet; beams: Sheet[] = []; bloom: Sheet[] = []; glow: Sheet[] = []; rays: Sheet[] = []; private all: Sheet[] = []
  constructor(private gpu: Gpu, readonly w: number, readonly h: number, q: Quality, /** What it draws on, if that is somebody else's. */ to?: Sheet) {
    const half = (x: number, k: number) => Math.max(1, Math.round(x / k)), hdr = (name: string, a: number, b: number) => this.sheet(name, a, b, HDR), stencil = stencilled(gpu)
    this.color = to ?? hdr('scene', w, h); this.depth = this.sheet('depth', w, h, stencil); this.depthFace = this.depth.tex.createView(); this.onDepth = { w, h, colors: [], fine: [], depth: this.depthFace, formats: [], depthFormat: stencil, samples: 1 }
    if (q.msaa) { this.fine = this.sheet('scene, four samples', w, h, HDR, { samples: 4 }); this.fineDepth = this.sheet('depth, four samples', w, h, 'depth32float', { samples: 4 }); this.solid = { w, h, colors: [this.color.faces[0]], fine: [this.fine.faces[0]], depth: this.fineDepth.faces[0], formats: [HDR], depthFormat: 'depth32float', samples: 4 } }
    else this.solid = { ...face(this.color), depth: this.depthFace, depthFormat: stencil }
    this.a = half(w, 2); this.b = half(h, 2); if (q.rays) { this.beams = [0, 1].map(() => this.sheet('beams', half(w, 2), half(h, 2), 'rg16float')); this.rays = [0, 1].map(() => hdr('rays', half(w, 4), half(h, 4))) }
    if (q.bloom) for (let i = 0, a = half(w, 2), b = half(h, 2); i < 6 && Math.min(a, b) > 3; i++, a = half(a, 2), b = half(b, 2)) { const o = { storage: gpu.card.kind === 'webgpu' }; this.bloom.push(this.sheet('half', a, b, HDR, o)); this.glow.push(this.sheet('glow', a, b, HDR, o)) }
  }
  /** From now on it draws on another sheet of the same size. */
  onto(s: Sheet): this { if (s !== this.color) { this.color = s; this.solid = this.fine ? { ...this.solid, colors: [s.faces[0]] } : { ...face(s), depth: this.depthFace, depthFormat: this.depth.made } } return this }
  /** What lies behind water and glass, where the view does not keep it anyway. */ get copy() { return this.behind ??= this.sheet('behind', this.a, this.b, HDR) }
  /** What every second pixel finds around it, before neighbours share it, and what each square of 8 by 8 of these has to tell: see bounce.ts. */ get around() { return this.near ??= this.sheet('around', Math.max(1, this.w >> 1), Math.max(1, this.h >> 1), HDR, { storage: true }) }
  get news() { return this.told ??= this.sheet('news of light', Math.ceil(this.around.w / 8), Math.ceil(this.around.h / 8), HDR, { storage: true }) }
  private sheet(name: string, w: number, h: number, f: GPUTextureFormat, o: { samples?: 1 | 4; mips?: number; storage?: boolean } = {}) { const s = this.gpu.pictures.sheet(name, w, h, f, o); this.all.push(s); return s }
  private ink?: Sheet; private lasts: Sheet[] = []; private dof?: Sheet; private nears: Sheet[] = []
  /** The finished picture, before its edges are smoothed. */
  needLast(i: number) { return this.lasts[i] ??= this.sheet('last', this.w, this.h, this.gpu.card.glow ? HDR : 'rgba8unorm') }
  /** A second depth: see the late pass. */ private deep?: { sheet: Sheet; on: Canvas }
  needDeep() { if (!this.deep) { const sheet = this.sheet('depth, seen through', this.w, this.h, this.depth.made); this.deep = { sheet, on: { ...this.onDepth, depth: sheet.tex.createView() } } } return this.deep }
  needNear(i: number) { return this.nears[i] ??= this.sheet('near bodies', this.w, this.h, 'depth32float') }
  needDof() { return this.dof ??= this.sheet('focus', this.a, this.b, HDR) }
  needInk() { return this.ink ??= this.sheet('ink', this.a, this.b, 'rg8unorm', { mips: Math.floor(Math.log2(Math.max(this.a, this.b))) + 1 }) }
  dispose() { for (const s of this.all) s.dispose() }
}
/** A small tiling random texture, for shaders. */
export function noiseTexture(size = 64): Texture { const d = new Uint8Array(size * size); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 255; const t = new DataTexture(d, size, size, RedFormat, UnsignedByteType); t.wrapS = t.wrapT = RepeatWrapping; t.needsUpdate = true; return t }
export { Vector2 }
