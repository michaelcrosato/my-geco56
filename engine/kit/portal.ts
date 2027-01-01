// Portals: two openings, and whoever goes into one comes out of the other. The rules stand in physics/gates.ts, the pictures in render/panes.ts. Here is what a game calls, and all that makes one believe it: whoever stands in
// an opening is seen on both sides, lamps shine through, sounds come through, walkers and the computer's own players know the way, and the camera of whoever goes through does not jump.
import { BoxGeometry, BufferGeometry, Group, Material, Matrix4, Mesh, type Object3D, Quaternion, SkinnedMesh, TorusGeometry, Vector3 } from 'three'
import { bearerOf } from '../char/carry'
import type { Character } from '../char/character'
import { Twins } from '../char/creature-draw'
import { Entity } from '../core/entity'
import { check, fail, guard, warnHere } from '../core/errors'
import { clamp, toColor, toVec, type Place, type Tint } from '../core/math'
import type { Game, Plugin } from '../game'
import type { Paint } from '../gpu/draw'
import { GLOBALS } from '../gpu/globals'
import { Shader } from '../gpu/shader'
import type { Player } from '../input/input'
import { Gate, Gates } from '../physics/gates'
import type { RayHit } from '../physics/physics'
import type { CameraRig } from '../render/camera'
import type { Eye } from '../render/eyes'
import type { Pane } from '../render/panes'
import { CASTS } from '../render/sun'
import { HOLES, LV } from '../world/level/wgsl'
import { clear, lacks, levels, onFloor, over, roomOn, wallBy, type Lack, type Spot } from './hang'
import { REACH } from './view'
import { paneAt, Shows } from './views'

export interface PortalPlace {
  /** The middle of the opening; [x, z] and places on the floor, such as l.at(3, 1), stand it there. */
  at?: Place
  /** Instead of at: hangs it like a door on the nearest free piece of wall in the room of this place, whatever stands there makes way. Example: { wall: l.at(3, 1) }. */
  wall?: Place
  /** Which way it looks, in radians: 0 along +Z, as entities do. One steps in from there. Default 0. */
  yaw?: number
  /** Leans it back, in radians: -1.57 lies in the floor and looks up, 1.57 hangs under the ceiling and looks down. Default 0. */
  pitch?: number
}
export interface PortalOptions {
  /** Metres wide and high, both ends alike. Default [1.4, 2.3]; a car wants [4, 3]. */
  size?: [number, number]
  /** An oval as wide and high as its size. Default false. */
  round?: boolean
  /** Do people, creatures, cars, shots and thrown things go through? false: one only looks through it, as through a window to elsewhere. Default true. */
  walk?: boolean
  /** What is seen of the opening itself: 'ring' a shining rim, 'frame' a door frame, 'none' nothing. Default 'ring'. */
  look?: 'ring' | 'frame' | 'none'
  /** Colour of the rim, or one for each end. Default ['#3aa0ff', '#ff8a2a']. */
  color?: Tint | [Tint, Tint]
  /** Sound when somebody goes through, such as 'portal_wobble_arcade'; false is none. Default 'whoosh'. */
  sfx?: string | false
  /** How fine what lies behind it is drawn: pixels for each pixel of the display. Default 1. */
  fine?: number
}
declare module '../game' {
  interface Game {
    /**
     * Two openings that lead into each other: const [a, b] = g.portal({ at: [0, 5], yaw: Math.PI }, { at: [40, -3] }). One sees, walks, drives, shoots and throws through, light and sound come through, and one in the floor keeps the speed of a fall.
     * An end may be left out and put somewhere later, onto what a ray has hit as well: a.put(g.ray(eye, dir)). See: ./geco docs views
     */
    portal(a?: PortalPlace | Place | null, b?: PortalPlace | Place | null, o?: PortalOptions): [Portal, Portal]
    /** A corridor without an end, an infinite hallway: g.endless(l.at(5, 1)) hangs an unseen opening over each end of the straight one that this place is in, from wall to wall, where the light on both sides is the same. hero.on('portal') counts the laps; a.remove() gives it back its ends. For endless runners: g.runner(). */
    endless(at: Place): [Portal, Portal]
  }
}
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _n = new Matrix4()

/** How far its frame reaches out round an opening. */
const RIMS = { ring: 0.05, frame: 0.14, none: 0 }
/** One end of a portal. Made by g.portal(). */
export class Portal extends Shows {
  /** Where one comes out. */ other!: Portal; /** @internal */ readonly gate: Gate; private set = false; private way?: { remove(): void }; /** @internal What made way for it comes back by this. */ readonly back: (() => void)[] = []; /** @internal At which of its rims a wall, the floor or the ceiling ends: see LV.holes. */ sides = 0
  constructor(g: Game, pane: Pane, /** @internal */ readonly body: Entity, /** Metres wide and high. */ readonly size: [number, number], round: boolean, /** @internal */ readonly o: PortalOptions) { super(g, pane, body, true); this.gate = new Gate(size[0], size[1], round) }
  /** Is it somewhere, and does it lead somewhere? Set false to shut it: then it is a wall of its colour. */
  get open() { return this.gate.open } set open(v: boolean) { this.want = v; this.other.want = v; this.settle(); this.other.settle() } private want = true
  /** @internal */ get placed() { return this.set && this.alive }
  /** The middle of the opening. */ get pos() { return this.body.pos }
  /** @internal While the scene was made nothing was found for it, and so far it is nowhere. */ lost?: { why: string; at?: string }
  /** Why the last put() found no room, for a game that wants to say so: 'nothing' the ray met nothing, 'small' the wall is not large or flat enough there, 'blocked' something stands before it, 'taken' another opening is there. Empty when it did. */ why: Lack | '' = ''
  /**
   * Puts it somewhere: a place, a place with yaw and pitch, the wall of a room, or what a ray has hit. Onto that it hangs where there is room nearest to the hit, up to a metre away, and stands on the floor if that is less than a metre below.
   * up: which way is up on a floor or under a ceiling, if not as whoever sent the ray sees it. Where there is no room it stays where it was, the answer is false, and why says what is in the way.
   */
  put(to: PortalPlace | Place | RayHit | undefined, up?: Vector3): boolean {
    const { g, body, size: [w, h] } = this, hit = (to as RayHit | undefined)?.normal ? to as RayHit : undefined, p = !to || hit || !(typeof to === 'object' && ('at' in to || 'wall' in to)) ? undefined : check(to as PortalPlace, 'PortalPlace', 'portal.put'); if (p && !p.at && !p.wall) fail('A portal was told neither at nor wall.', '{ at: [0, 5], yaw: Math.PI } puts it there, { wall: l.at(3, 1) } hangs it on the nearest wall, a.put(g.ray(eye, dir)) on what that hits.')
    if (!to || hit || p?.wall) {
      const rim = RIMS[this.o.look ?? 'ring'], taken = (s: Spot) => portals.get(g)!.some((x) => x !== this && x.placed && over(s, this.size, { at: x.gate.at, right: x.gate.right, up: x.gate.up, front: x.gate.front }, x.size, rim + RIMS[x.o.look ?? 'ring'] + 0.04))
      const stands = this.gate.walk /* a window hangs at the height of one's eyes */, s = p?.wall ? wallBy(g, toVec(p.wall, new Vector3(), (x, z) => g.groundAt(x, z), 'g.portal → wall'), w, h, stands ? 0 : Math.max(0.2, 1.5 - h / 2), { stands, taken }) : roomOn(g, hit, w, h, { up, stands, taken }); if (typeof s === 'string') { this.why = s; if (!g.time && !this.set) this.lost = { why: lacks(s, hit), at: new Error().stack }; return false }
      body.pos.copy(s.at).addScaledVector(s.front, 0.015); body.quat.setFromRotationMatrix(_m.makeBasis(s.right, s.up, s.front))
    } else {
      const at = toVec(p ? p.at! : to as Place, new Vector3(), (x, z) => g.groundAt(x, z) + (Math.abs(p?.pitch ?? 0) > 0.8 ? 0.02 : h / 2), 'g.portal → at'), half = (p?.yaw ?? 0) / 2, lean = (p?.pitch ?? 0) / 2; if (Math.abs(p?.pitch ?? 0) < 0.8 && onFloor(g, at)) at.y += h / 2; body.pos.copy(at); body.quat.set(0, Math.sin(half), 0, Math.cos(half)).multiply(_q.set(Math.sin(lean), 0, 0, Math.cos(lean)))
      const lies = (p?.pitch ?? 0) < -0.8, deep = lies || Math.abs(p?.pitch ?? 0) < 0.8 ? g.groundAt(at.x, at.z) - at.y + (lies ? 0 : h / 2 - 0.5) : 0; if (deep > 0.02 && deep < 3 && !levels(g).some((l) => l.inside(at))) warnHere(`A portal at ${at.toArray().map((v) => +v.toFixed(2)).join(', ')} is ${lies ? '' : 'half '}under the ground, which is ${g.groundAt(at.x, at.z).toFixed(2)} m high there.`, 'Leave the height out: at: [x, z] puts it on the ground.')
    } this.why = ''; body._snap(); this.set = true; this.gate.put(body.pos, body.quat); this.clears() /* first: a way begins on the floor, not on the table that stood here */; this.settle(); this.other?.settle(); return true
  }
  /** What is in the way of it makes way until it is elsewhere: furniture, lamps, what grows there. What only lies on the wall the shaders leave out: pierce(). */
  private clears() {
    for (const f of this.back.splice(0)) f(); this.sides = 0; const { g, gate: x, alive } = this; if (!this.set || !alive) return; const [a, b] = x.half, land = (g as any).land as { bare(places: Vector3[], half: number): () => void } | undefined
    this.back.push(clear(g, x))
    if (x.flat && x.front.y > 0 && land && !levels(g).some((l) => l.inside(x.at))) { const all: Vector3[] = []; for (let i = -a + 0.2; i < a; i += 0.4) for (let j = -b + 0.2; j < b; j += 0.4) all.push(x.at.clone().addScaledVector(x.right, i).addScaledVector(x.up, j)); this.back.push(land.bare(all, 0.2)) }
    const from = _a.copy(x.at).addScaledVector(x.front, 0.25); [[x.right, -a], [x.right, a], [x.up, -b], [x.up, b]].forEach(([v, r], i) => { const dir = _c.copy(v as Vector3).multiplyScalar(Math.sign(r as number)), hit = g.physics.ray(from, dir, { max: Math.abs(r as number) + 0.12, tag: 'level' }); if (hit && hit.dist > Math.abs(r as number) - 0.12 && hit.normal.dot(dir) < -0.9) this.sides |= 4 << i }); pierce(g)
  }
  /** @internal Tells everybody where it is, and whether it leads anywhere. */
  settle() {
    const { gate, other, pane, body, g } = this; gate.put(body.pos, body.quat); const on = this.set && !!other?.set && this.want && this.alive && other.alive; gate.open = on; pane.exit = on ? other.pane : undefined; body._ob.visible = this.set; pierce(g); gatesOf(g)?.moved(gate); this.way?.remove(); this.way = undefined
    if (on && gate.walk) this.way = this.path()
  }
  /** Walkers know the way: up to the one end, and on from before the other. One in the floor is a way down that nobody takes by chance: they go round it, unless they want to where it leads. */
  private path() {
    const { g, gate: x, other: { gate: o, way } } = this, { nav, physics: P } = g, foot = (x: Gate) => { const p = x.at.clone().addScaledVector(x.front, 0.75); p.y -= x.half[1] - 0.05; const y = g.groundAt(p.x, p.z); return p.y - y < 0.6 && p.y > y - 0.4 ? p.setY(y) : undefined }
    const both = !x.flat && !o.flat; if (!nav || both && way) return; const a = x.flat ? x.front.y > 0 ? x.at : undefined : foot(x), below = o.flat && o.front.y < 0 ? P.ground(o.at.x, o.at.z, o.at.y - 0.3) : undefined, b = o.flat ? below && o.at.clone().setY(below.y) : foot(o); if (!a || !b) return
    const link = nav.link(a, b, { both, cost: 0.6, use: (e, to) => pulled.get(g)!.set(e, { gate: to.distanceToSquared(b) < 0.1 ? x : o, t: 0 }) }), dear = x.flat ? nav.zone(x.at, Math.max(...x.half), { cost: 12 }) : undefined; return { remove() { link.remove(); dear?.remove() } }
  }
  /** @internal */ follow() { const { gate, body } = this; if (!gate.at.equals(body.pos) || !gate.quat.equals(body.quat)) { gate.put(body.pos, body.quat); gatesOf(this.g)?.moved(gate); pierce(this.g) } }
  /** Takes both ends away. */
  override remove() { if (!this.alive) return; const { other, g } = this; super.remove(); this.clears(); this.way?.remove(); const l = gatesOf(g)?.all, i = l?.indexOf(this.gate) ?? -1; if (i >= 0) l!.splice(i, 1); const all = portals.get(g), k = all?.indexOf(this) ?? -1; if (k >= 0) all!.splice(k, 1); pierce(g); if (other.alive) other.remove() }
}
/** The walls of levels have panels and mouldings that nobody walks into: where there is an opening they make way. If there are more than the shaders have room for, the nearest to an eye. */
function pierce(g: Game, eye?: Vector3) {
  const H = LV.holes.value, l = (portals.get(g) ?? []).filter((p) => p.placed); if (eye) { if (l.length <= HOLES) return; l.sort((a, b) => a.gate.at.distanceToSquared(eye) - b.gate.at.distanceToSquared(eye)) } l.length = Math.min(l.length, HOLES); l.forEach(({ gate: x, o, sides }, i) => {
    const rim = RIMS[o.look ?? 'ring'] * 0.9, low = sides & 16 ? 0 : rim /* the floor stays */, mid = _b.copy(x.at).addScaledVector(x.up, (rim - low) / 2)
    H[i * 3].set(mid.x, mid.y, mid.z, x.half[0] + rim); H[i * 3 + 1].set(x.right.x, x.right.y, x.right.z, x.half[1] + (rim + low) / 2); H[i * 3 + 2].set(x.front.x, x.front.y, x.front.z, (x.round ? 2 : 1) + sides)
  }); for (let i = l.length; i < HOLES; i++) H[i * 3 + 2].w = 0
}
const portals = new WeakMap<Game, Portal[]>(), pulled = new WeakMap<Game, Map<Entity, { gate: Gate; t: number }>>(), shows = new WeakMap<Game, Straddle>(), gatesOf = (g: Game) => g.physics.gates

/** What nobody sees: the light that goes into an opening does not go on behind it, through the hole that the shaders make in a wall. What comes from behind passes, as people do. */
const STOP = /* wgsl */`#include object
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec3f }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.at = place(thing(in.slot), in.position); let sun = abs(g.viewProj[0][3]) + abs(g.viewProj[1][3]) + abs(g.viewProj[2][3]) < 1e-6; v.clip = select(vec4f(2, 2, 2, 1), g.viewProj * vec4f(v.at, 1), dot(select(g.eye - v.at, -g.look, sun), m.front) > 0.0); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { return vec4f(0); }`
/** A hair behind the plane, where the light that comes out of it begins. */
function stop({ mesh, front }: Pane): Mesh { const m = new Mesh(mesh.geometry, new Shader({ name: 'shadow of an opening', code: STOP, uniforms: { front: { value: front } } }) as unknown as Material); m.name = 'shadow of an opening'; m.position.z = -0.01; m.layers.set(CASTS); m.castShadow = true; m.userData.noCollide = true; return m }
/** A rim round the opening, in the colour of its end. */
function rim(g: Game, w: number, h: number, round: boolean, look: 'ring' | 'frame', tint: Tint): Object3D {
  const G = new Group(), add = (x: BufferGeometry, m: Material) => { const q = new Mesh(x, m); q.userData.noCollide = true; q.castShadow = look === 'frame'; q.receiveShadow = true; G.add(q) }, t = RIMS[look], d = look === 'ring' ? 0.05 : 0.2, m = look === 'ring' ? g.mat({ color: tint, glow: tint, power: 3.2, rough: 0.5 }) : g.mat({ color: '#5a5348', rough: 0.85 })
  if (round) add(new TorusGeometry(0.5, t / 2 / Math.max(w, h), 10, 72).scale(w + t, h + t, Math.max(w, h)), m); else for (const s of [-1, 1]) { add(new BoxGeometry(t, h + t * 2, d).translate(s * (w + t) / 2, 0, 0), m); add(new BoxGeometry(w, t, d).translate(0, s * (h + t) / 2, 0), m) } return G
}

/** Somebody seen a second time, where he comes out: the same shapes in the same clothes, moved by the same bones, drawn elsewhere. What of either half has gone through the shaders leave out: see GLOBALS.gCut. */
class Twin {
  readonly root = new Group(); private readonly pairs: [from: Dressed, to: Dressed][] = []; seen = 0
  constructor(readonly e: Entity) {
    this.root.name = 'twin'; for (const m of dressed(e.object /* drawn by itself from now on, not with others of its kind */)) {
      const s = m as unknown as SkinnedMesh; let q: Mesh
      if (s.isSkinnedMesh) { const k = new SkinnedMesh(m.geometry, m.material); k.bindMode = 'detached'; k.bind(s.skeleton, s.bindMatrix); k.bindMatrixInverse.identity(); q = k } else q = new Mesh(m.geometry, m.material)
      q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.castShadow = m.castShadow; q.receiveShadow = m.receiveShadow; q.layers.mask = m.layers.mask; q.renderOrder = m.renderOrder; q.userData.noCollide = true; this.root.add(q); this.pairs.push([m, q])
    }
  }
  /** Does he still wear and hold what he did when this was made? Weapons are changed in doors too. */
  get whole(): boolean { const l = dressed(this.e._ob); return l.length === this.pairs.length && l.every((m, i) => m === this.pairs[i][0]) }
  /** Where he comes out now; and by which planes he is cut off here and there. */
  follow(way: Matrix4, here: number, there: number) {
    for (const [m, q] of this.pairs) {
      let on = true; for (let o: Object3D | null = m; o; o = o === this.e._ob ? null : o.parent) on &&= o.visible; q.visible = on; m.updateWorldMatrix(true, false); if ((m as unknown as SkinnedMesh).isSkinnedMesh) q.matrixWorld.copy(way); else q.matrixWorld.multiplyMatrices(way, m.matrixWorld)
      const p = m.paint ??= {}; p.gate = here; if (!q.paint || Object.getPrototypeOf(q.paint) !== p) q.paint = Object.create(p) as Paint /* all else he wears is what he wears here */; q.paint.gate = there
    }
  }
  /** An eye looks. From behind a door that stands free one sees into either half of him where he is cut off: that is closed there. */
  look(at?: Vector3) { for (const l of this.pairs) for (const { paint } of l) if (paint) { const c = GLOBALS.gCut.value[(paint.gate ?? 0) - 1]; paint.lined = !!at && !!c && c.x * at.x + c.y * at.y + c.z * at.z + c.w < 0 } }
  end() { this.root.removeFromParent(); for (const [m] of this.pairs) if (m.paint) { m.paint.gate = 0; m.paint.lined = false } }
}
type Dressed = Mesh & { paint?: Paint }
/** All meshes of a thing that are cut off where it stands in an opening. */
function dressed(root: Object3D): Dressed[] { const l: Dressed[] = []; root.traverse((o) => { const m = o as Dressed & { isBatchedMesh?: boolean; isInstancedMesh?: boolean }; if (m.isMesh && m.name !== 'pane' && !m.isBatchedMesh && !m.isInstancedMesh) l.push(m) }); return l }
/** A batch of creatures of which one stands in an opening. */
type Halved = object & { halved?: boolean; paint?: Paint }
/** What is known of a camera: where it was in the last picture; whom it follows, and the openings out of which he has come and it has not, the last one first; how far it keeps from its place to see him through that; and for how many seconds it still looks after him before it goes elsewhere. */
interface Looker { p: Vector3; q: Quaternion; fov: number; who?: unknown; held: Gate[]; off: Vector3; seen: boolean; stays: number }
/** So many metres an eye keeps from an opening. */
const LEAST = 0.012
/** Everything that is seen of portals beside their pictures: who stands in one, whose light falls through, where the camera is. */
class Straddle {
  readonly twins = new Map<Entity, Twin>(); private readonly herd: Twins; private turn = 0; private readonly eyes = new WeakMap<CameraRig, Looker>()
  constructor(readonly g: Game, readonly all: Portal[]) { const { mesh } = g.herd; this.herd = new Twins(mesh as never, 6, mesh.material as Material, 'through'); this.herd.castShadow = this.herd.receiveShadow = true; g.scene.add(this.herd) }
  /** Openings in which somebody stands in this picture, in the order of GLOBALS.gCut. */ private readonly used: Gate[] = []
  /** The number of the plane that cuts off whatever stands in an opening; 0 if there are too many. */
  private plane(x: Gate): number { const { used } = this, P = GLOBALS.gCut.value; let i = used.indexOf(x); if (i < 0) { if (used.length >= P.length) return 0; i = used.push(x) - 1; P[i].set(x.front.x, x.front.y, x.front.z, -x.front.dot(x.at)); const { o, pane } = this.all.find((p) => p.gate === x)!, t = pane.tint; if ((o.look ?? 'ring') === 'ring') GLOBALS.gCutEnd.value[i].set(t.r, t.g, t.b, 1); else GLOBALS.gCutEnd.value[i].setScalar(0.004) } return i + 1 }
  frame() {
    const { g, all, twins, herd, rows } = this; this.turn++; this.used.length = 0; herd.share(); herd.begin(); for (const p of rows) p.gate = 0; rows.length = 0
    for (const p of all) if (p.gate.open && p.gate.walk) for (const e of g.entities as (Entity & { mover?: unknown; height?: number; radius?: number; _row?: number })[]) {
      if (e.parent || !e._ob.visible || e.body?.kind === 'static' || e === p.body || e.tags.has('shot') || twins.get(e)?.seen === this.turn) continue; const { gate: x } = p, up = e.mover ? (e.height ?? 1.8) / 2 : 0, c = _a.copy(e._ob.position); c.y += up; const d = x.before(c), big = e.mover ? x.flat ? up + 0.2 : (e.radius ?? 0.4) + up /* as far as an arm reaches */ : gatesOf(g)!.size(e)
      if (Math.abs(d) > big || !x.holds(c, 0.1)) continue; const way = p.pane.way(_m), here = this.plane(x), there = this.plane(x.other), row = e._row
      if (row !== undefined && row >= 0 && g.herd.mesh.getVisibleAt(row)) { const { mesh } = g.herd, own = mesh.each[row].paint!; own.gate = here; rows.push(own); mesh.getMatrixAt(row, _n); herd.copy1(row, mesh.getGeometryIdAt(row), _n.premultiply(way), Object.assign(Object.create(own) as Paint, { gate: there })) }
      let t = twins.get(e); if (t && !t.whole) { t.end(); t = undefined } if (!t) { twins.set(e, t = new Twin(e)); if (t.root.children.length) g.scene.add(t.root) } t.seen = this.turn; t.follow(way, here, there)
    }
    herd.end(); (g.herd.mesh as Halved).halved = (herd as Halved).halved = rows.length > 0; for (const [e, t] of twins) if (t.seen !== this.turn) { t.end(); twins.delete(e) }
  }
  /** What creatures wear that stand in one. */ private readonly rows: Paint[] = []
  /** Nobody meets his own twin right before his eyes. */
  viewed(rig: CameraRig | undefined, eye: Eye) { for (const [e, t] of this.twins) { t.root.visible = !(rig?.mode === 'first' && rig.target === e); t.look(eye.rig && eye.at) } if (this.lined || this.rows.length) { const { mesh } = this.g.herd as { mesh: Halved }; this.lined = !!eye.rig && this.rows.length > 0 && this.used.some((x) => x.before(eye.at) < 0); (mesh.paint ??= {}).lined = ((this.herd as Halved).paint ??= {}).lined = this.lined } } private lined = false
  private looker(rig: CameraRig): Looker { let s = this.eyes.get(rig); if (!s) this.eyes.set(rig, s = { p: rig.three.position.clone(), q: rig.three.quaternion.clone(), fov: 0, held: [], off: new Vector3(), seen: false, stays: 0 }); if (s.who !== rig.target) { s.who = rig.target; s.held.length = 0 } return s }
  /** Whom a camera follows has gone through an opening, and it comes after him; or he has turned back before it was through. A view from behind that would have to turn over for that sees him go, and then looks on from elsewhere. */
  passed(rig: CameraRig, x: Gate) { const s = this.looker(rig), { held, off } = s; if (!rig.goesAlong || rig.mode === 'third' && (x.flat || x.other.flat)) { held.length = 0; off.set(0, 0, 0); s.stays = rig.goesAlong ? 0.1 : 0 } else { x.way(off); if (held[0] === x) held.shift(); else held.unshift(x.other) } }
  /**
   * As long as a camera has not come through the opening through which its hero has, it stands before the one end and looks at him behind the other, low enough to see him through the hole; then it goes back to its place: so there is no cut.
   * Any other opening is nothing to it: whoever walks past a door in the air, or stands with his back to one, is not seen from elsewhere.
   */
  bend(rig: CameraRig, dt: number) {
    const { g, all } = this, T = rig.target, { three: c } = rig, G = gatesOf(g); rig.free = Infinity; rig.apart = false; if (!G || rig.inShot) return; const p = c.position.clone(), q = c.quaternion.clone(), image = rig.image.identity(), s = this.looker(rig), { held, off } = s; let bent = false
    if (s.stays > 0) { if ((s.stays -= dt) <= 0) rig.fresh = true; c.fov = s.fov; c.updateProjectionMatrix(); rig.bend(s.p, s.q, c.near); return }
    const over = (x: Gate) => { x.place(p); x.turn(q); bent = true; image.premultiply(all.find((o) => o.gate === x)!.pane.way(_m)) }, shut = held.findIndex((x) => !x.open); if (shut >= 0) held.length = shut
    if (T instanceof Entity && rig.goesAlong) {
      const mid = ((T as { height?: number }).height ?? 1) * 0.55, h = _a.copy(T.drawnAt); h.y += mid; let i = 0, x = held[0]; const meets = (x: Gate) => { const d = _b.subVectors(p, h), l = d.length(); return l > 1e-4 && G.cross(h, d.divideScalar(l), l)?.gate === x }
      if (x && x.before(h) < 0) { _c.copy((T.carriedBy ?? T).pos).y += mid; if (x.before(_c) < 0) held.length = 0; else { x.place(h); over(x); i = 1 } } // he is drawn up to a step late, or hangs on the back of somebody who has just come out: then he still is before the one into which he went
      if (rig.mode === 'first') { // eyes are where he is, or a little ahead of him
        if (!i) held.length = 0; for (let n = 0; n < 4; n++) { const d = _b.subVectors(p, h), l = d.length(), k = l > 1e-4 ? G.cross(h, d.divideScalar(l), l) : undefined; if (!k?.gate.walk) break; const { gate } = k; h.addScaledVector(d, k.d + 1e-4); gate.place(h); over(gate); rig.apart = !rig.apart }
      } else {
        if (!(x = held[i]) || !meets(x)) {
          // From beside it, as far out as it takes to see him through the hole. Whoever goes round the frame is soon so far beside it that this would be at the end of the world: then it comes through as well.
          const at = x && G.inside(x, h, p, _c)?.sub(h), a = at ? x.before(h) : 0; if (at && at.multiplyScalar((a - x.before(p)) / a).length() < 1.5 * h.distanceTo(p)) off.copy(at).add(h).sub(p); else { held.length = Math.min(held.length, i); off.multiplyScalar(Math.exp(-5 * dt)) }
        } else off.multiplyScalar(Math.exp(-8 * dt))
        if (off.lengthSq() > 1e-5) { const was = _b.subVectors(p, h).normalize().clone(); p.add(off); q.premultiply(_q.setFromUnitVectors(was, _b.subVectors(p, h).normalize())); bent = true }
        for (; (x = held[i]); i++) { if (!meets(x)) { held.length = i; break } const a = x.before(h); h.lerp(p, a / (a - x.before(p))); x.place(h); over(x) }
      } G.held.set(T, held)
    }
    // Never quite in an opening, for there is no picture for that; and right before one nothing of it may be cut off, nor of the hands before it.
    let near = rig.mode === 'first' ? 0.05 : 0.1; for (const { gate: x, pane } of all) if (pane.exit) { const d = x.before(p); if (d >= 0 && d < 0.6 && x.holds(p, 0.4)) { if (d < LEAST) { p.addScaledVector(x.front, LEAST - d); bent = true } const far = Math.max(d, LEAST); rig.free = Math.min(rig.free, far); near = Math.min(near, far * 0.35, rig.mode === 'first' ? 0.05 * far / REACH : 1) } }
    if (s.seen && s.p.distanceToSquared(p) > 0.6) for (const o of all) if (o.gate.place(_b.copy(s.p)).distanceToSquared(p) < 0.6) { g.render.pipeline.carried(c, o.pane.way(_m)); break } s.p.copy(p); s.q.copy(q); s.fov = c.fov; s.seen = true
    if (bent || near < c.near - 1e-6) rig.bend(p, q, Math.min(near, c.near))
  }
}

export const portalPlugin: Plugin = {
  name: 'portals', order: 92, // when everybody has moved
  install(g) {
    g.portal = (a, b, o = {}) => {
      check(o, 'PortalOptions', 'g.portal'); const [w, h] = o.size ?? [1.4, 2.3], look = o.look ?? 'ring', tints = (Array.isArray(o.color) ? o.color : [o.color ?? '#3aa0ff', o.color ?? '#ff8a2a']) as [Tint, Tint]; if (!(w > 0.3 && h > 0.3)) fail(`g.portal(): an opening of ${w} by ${h} metres is too small.`, 'size is [width, height] in metres: people want [1.4, 2.3], cars [4, 3].')
      const G = g.physics.gates ??= new Gates(g), make = (tint: Tint) => { const pane = paneAt(g, 'door', w, h, !!o.round, { tint: toColor(tint).clone() }), body = new Group(); body.add(pane.mesh, stop(pane)); if (look !== 'none') body.add(pane.rim = rim(g, w, h, !!o.round, look, tint)); pane.fine = o.fine ?? 1; const e = g.add(body, { pos: [0, -500, 0], tag: 'portal', body: 'none' }), p = new Portal(g, pane, e, [w, h], !!o.round, o); p.gate.walk = o.walk !== false; p.gate.open = false; G.all.push(p.gate); return p }
      const A = make(tints[0]), B = make(tints[1]); A.other = B; B.other = A; A.gate.other = B.gate; B.gate.other = A.gate; let l = portals.get(g); if (!l) { portals.set(g, l = []); pulled.set(g, new Map()); shows.set(g, new Straddle(g, l)); g.render.bend = (rig, dt) => shows.get(g)?.bend(rig, dt) } l.push(A, B); A.settle(); B.settle(); if (a) A.put(a); if (b) B.put(b); return [A, B]
    }
    g.endless = (at) => {
      const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.endless'), l = levels(g).find((x) => x.roomAt(p)), room = l?.roomAt(p); if (!l || !room) fail('g.endless(): that place is in no room of a g.level.', 'Give it one in a straight corridor: g.endless(l.at(5, 1)).')
      // Over the heads of the furniture: where are the walls? The longer way is the corridor. Its ends lie before the rails of the walls there, or those along the sides would end in the air.
      const tall = l.tallOf(room), foot = l.under(p)!.pos.y, eye = p.clone().setY(foot + Math.min(2.2, tall - 0.3)), dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([x, z]) => new Vector3(x, 0, z)), far = (q: number) => g.physics.ray(eye, dirs[q % 4], { max: 200, tag: 'level' })?.dist ?? 200
      const k = far(0) + far(2) > far(1) + far(3) ? 0 : 1, along = dirs[k], wide = far(k + 1) + far(k + 3); eye.addScaledVector(dirs[k + 1], (far(k + 1) - far(k + 3)) / 2); const rim = (q: number) => far(q) - Math.max(0.015, l.stands(eye.clone().addScaledVector(dirs[q % 4], far(q)), dirs[(q + 2) % 4], foot, foot + tall) + 0.005), s0 = -rim(k + 2), s1 = rim(k), long = s1 - s0
      if (long < Math.max(6, wide * 2)) fail(`g.endless(): that room is ${long.toFixed(1)} by ${wide.toFixed(1)} metres, and one would see oneself at once.`, 'It wants a straight corridor of 6 m at least, twice as long as it is wide.')
      // Nobody sees the seam where as much light comes to the one end as to the other. Lamps behind them would shine on this side only: they go out.
      const lamps = l.lamps.filter((x) => x.room === room.id && x.on && !x.backup).map((x) => ({ x, s: x.pos.clone().sub(eye).dot(along) })), lit = (at: number, way: number) => lamps.reduce((n, { x, s }) => (s - at) * way > 0 ? n + x.power / (1 + (s - at) ** 2) : n, 0); let ends = [s0, s1], least = Infinity
      for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) { const a = s0 + i / 100 * long, b = s1 - j / 100 * long; if (b - a < Math.max(5, wide * 1.6)) continue; const cost = Math.abs(lit(a, 1) - lit(b, -1)) + (long - b + a) * 0.02 + lamps.reduce((n, { x, s }) => s < a || s > b ? n + x.power * 0.2 : n, 0); if (cost < least) { least = cost; ends = [a, b] } }
      const mid = (s: number): Place => eye.clone().addScaledVector(along, s).setY(foot + tall / 2), yaw = Math.atan2(along.x, along.z), both = g.portal({ at: mid(ends[0]), yaw }, { at: mid(ends[1]), yaw: yaw + Math.PI }, { look: 'none', size: [wide, tall] })
      const dark = lamps.filter(({ s }) => s < ends[0] || s > ends[1]); for (const { x } of dark) x.on = false; both[0].back.push(() => { for (const { x } of dark) x.on = true }); return both
    }
  },
  sceneStart(g) { g.on('view', (_rig: unknown, eye: Eye) => { if (!portals.get(g)?.length) return; shows.get(g)!.viewed(eye.root?.rig, eye); pierce(g, eye.from) }) },
  tick(g) {
    const l = portals.get(g); if (!l?.length) return; for (const p of l) {
      if (p.lost && !p.placed) warnHere(`A portal has no place yet, so both ends are shut: ${p.lost.why}.`, 'Begin the ray where nothing stands, or let it find the wall of a room: g.portal({ wall: l.at(3, 1) }, …), a.put({ wall: l.at(3, 1) }).', p.lost.at); p.lost = undefined; p.follow()
    }
    // Whoever has come to one on his way is led in: his path goes on behind it.
    for (const [e, k] of pulled.get(g)!) { if (!e.alive || ++k.t > 90 || !k.gate.open) { pulled.get(g)!.delete(e); continue } const v = Math.max(2.4, Math.min(5, (e as { speed?: number }).speed ?? 3)), x = k.gate; if (x.flat) { e.vel.x = clamp((x.at.x - e.pos.x) * 8, -v, v); e.vel.z = clamp((x.at.z - e.pos.z) * 8, -v, v); continue } const side = Math.max(-1, Math.min(1, x.across(e.pos) * 3)); e.vel.x = -x.front.x * v - x.right.x * side; e.vel.z = -x.front.z * v - x.right.z * side }
  },
  postTick(g) {
    const l = portals.get(g), G = g.physics.gates; if (!l?.length || !G) return
    for (const [e, x, turned, by] of G.pass((e) => bearerOf(g, e) ?? e.data.$rider /* a board goes with whoever stands on it */)) {
      const p = l.find((q) => q.gate === x)!, me = (e as { player?: Player }).player?.input, tilts = (x.flat || x.other.flat) && !!(e as { mover?: unknown }).mover; let turn = turned; if (me) { me._turned(turn, tilts ? x : undefined); if (tilts && me.view === 'first') { turn += me.yaw - e.yaw; e.yaw = me.yaw; e._q0.copy(e.quat) } } (e as { _through?(x: Gate, turn: number): void })._through?.(x, turn); g.torches?.get(e as Character)?.through(x); pulled.get(g)!.delete(e); for (const rig of g.render?.rigs ?? []) if (rig.target === e && !rig.inShot) { rig.through(x, turn); shows.get(g)!.passed(rig, x) } e.emit('portal', p, e, by); for (const c of e.children) if (c.actor) c.emit('portal', p, c, e); const s = p.o.sfx ?? 'whoosh'; if (s && !by && e.vel.lengthSq() > 0.2) guard('g.portal sfx', () => g.sfx?.(s, { at: p.other, volume: 0.35, pitch: 0.8 }))
    }
  },
  frame(g) { if (portals.get(g)?.length) shows.get(g)!.frame() },
  sceneEnd(g) { portals.delete(g); pierce(g); pulled.delete(g); shows.delete(g); if (g.render) g.render.bend = undefined },
}
