// Mirrors and the screens of cameras: one call puts a new one somewhere, or makes one of the flat front of a thing that is there. How they get their pictures stands in render/panes.ts.
// What a game may ask of them (is somebody seen in that mirror from here?) is a sum of places and never looks at a picture: so it is the same on every machine.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Group, Matrix4, Mesh, Object3D, PlaneGeometry, Quaternion, TorusGeometry, Vector3, type Texture } from 'three'
import { Entity } from '../core/entity'
import { check, fail, warn, warnHere } from '../core/errors'
import { toColor, toVec, type Place, type Tint } from '../core/math'
import type { Game, Plugin } from '../game'
import { CameraRig } from '../render/camera'
import { Pane, type PaneKind, type PaneLook } from '../render/panes'
import { LevelThing } from '../world/level/things'
import { lookouts } from '../world/wide/doze'
import { Vehicle } from './vehicle'
import { Gate } from '../physics/gates'
import type { RayHit } from '../physics/physics'
import { clear, lacks, onFloor, proud, roomOn, wallBy, type Lack, type Spot } from './hang'

export interface MirrorOptions {
  /** Where the middle of a new mirror hangs; [x, z] and places on the floor, such as l.at(3, 1), stand it there. Without it g.mirror() needs a wall, or a thing whose flat front becomes one. */
  at?: Place
  /** Instead of at: hangs it at the height of one's eyes on the nearest free piece of wall in the room of this place, before panels and rails; furniture there makes way. Example: { wall: l.at(3, 1) }. */
  wall?: Place
  /** Metres wide and high of a new one. Default [0.8, 1.7]. */
  size?: [number, number]
  /** Which way a new one looks, in radians: 0 along +Z, as entities do. Default 0. */
  yaw?: number
  /** Leans a new one back, in radians: -1.57 lies on the ground and shows the sky. Default 0. */
  pitch?: number
  /** Round instead of square corners: an oval as wide and high as its size. */
  round?: boolean
  /** What a new one is framed with. Default 'wood'. */
  frame?: 'wood' | 'gold' | 'steel' | 'black' | 'none'
  /** Colour of the glass. Default a little green, as silvered glass is. */
  tint?: Tint
  /** 0 new, 1 blind with age: spots where the silver has gone, and a veil. Default 0. */
  age?: number
  /** Who is seen in it and nowhere else, as a ghost is: nobody runs into them either, and nothing hits them. More later: mirror.shows(ghost). */
  shows?: Entity | Entity[]
  /** Whoever it shows alone has a body all the same: one runs into them, and they can be hit. */
  solid?: boolean
  /** Who is not seen in it, as a vampire is not. More later: mirror.hides(count). */
  hides?: Entity | Entity[]
  /** How fine its picture is: pixels for each pixel of the display. Default 1; 0.5 costs a quarter. */
  fine?: number
  /** Seconds between two pictures. Default: as often as its size on the display asks for. */
  every?: number
}
export interface ViewOptions {
  /** Where the camera stands, or an entity it is mounted on: then it looks where that looks. Default: it stands free, move it with view.camera. */
  from?: Place | Entity
  /** What it looks at. An entity is followed, as by a guard's camera. */
  at?: Place | Entity
  /** Metres off the middle of the entity it is mounted on: right, up, ahead. Default [0, 0, 0]. */
  off?: [number, number, number]
  /** Turned off the way that entity looks, in radians to its left: Math.PI looks back, as the mirror of a car does. Default 0. */
  yaw?: number
  /** Tilted up from the way that entity looks, in radians. Default 0. */
  pitch?: number
  /** How much it sees from top to bottom, in degrees: 90 is a wide room, 8 the scope of a rifle. Default 60. */
  fov?: number
  /** The thing whose flat front is the screen. Without it wear the picture yourself: g.mat({ map: view.map }). */
  on?: Entity | Object3D | LevelThing
  /** Pixels from top to bottom of the picture. Default 256. */
  size?: number
  /** Width of the picture by its height. Default that of the screen, else 16 / 9. */
  aspect?: number
  /** Seconds between two pictures. Default 0.1; 0 is as often as its size on the display asks for, up to every picture; Infinity is one that stays: a photograph, see take(). */
  every?: number
  /** 'clean', 'camera' with the lines and the noise of a cheap one, or 'night': green, and it sees in the dark. Default 'camera' on a screen. */
  look?: 'clean' | 'camera' | 'night'
  /** How bright the picture shines, 1 as bright as what it shows. Default 1, at night 2.5. */
  bright?: number
  /** Turns left and right round, as in the mirror of a car. */
  flip?: boolean
  /** Who is seen in it and nowhere else: nobody runs into them either, and nothing hits them. */
  shows?: Entity | Entity[]
  /** Whoever it shows alone has a body all the same. */
  solid?: boolean
  /** Who is not seen in it. */
  hides?: Entity | Entity[]
}
declare module '../game' {
  interface Game {
    /**
     * A mirror: g.mirror({ wall: l.at(3, 1), size: [0.8, 1.8] }) on the wall of a room, g.mirror({ at: [0, 1.4, 5], yaw: Math.PI }) anywhere, or the flat front of a thing that is there: g.mirror(wardrobe). It shows what stands before it, also what nobody sees otherwise:
     * mirror.shows(ghost), mirror.hides(vampire). mirror.sees(hero, ghost) says whether he can see her in it. See: ./geco docs views
     */
    mirror(what: Entity | Object3D | LevelThing | MirrorOptions, o?: MirrorOptions): Mirror
    /** A camera that films all the time: g.view({ from: [4, 3, 0], at: hero, on: tv }) shows it on the front of a thing, view.map in any material, view.camera follows whom you like. It costs nothing while nobody sees where it is shown. */
    view(o: ViewOptions): SceneView
  }
}
const GOLD = '#b48a45', FRAMES = { wood: ['#4a2f1c', 0.55, 0], gold: [GOLD, 0.35, 1], steel: ['#9aa3ab', 0.3, 1], black: ['#141518', 0.45, 0] } as const
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), many = (x?: Entity | Entity[]) => x ? [x].flat() : []

/** The object that shows a thing. */
export const bodyOf = (x: Entity | Object3D | LevelThing): Object3D => x instanceof Entity || x instanceof LevelThing ? x.object : x
/** A piece of a mesh without an edge in it, flat or gently domed. */
export interface Piece { mesh: Mesh; tris: number[]; /** The way it looks, and its sides, in its mesh. */ n: Vector3; x: Vector3; y: Vector3; /** Its rectangle along those sides. */ box: [left: number, foot: number, right: number, top: number]; /** Square metres, and the share of its rectangle that it fills: a frame round a hole does not much of it. */ area: number; fills: number; /** 1 if it looks straight that way, 0 to the side. */ ahead: number }
const FRONT = new Vector3(0, 0, 1)
/** All pieces of a thing that look a certain way, as the thing itself has it. */
export function pieces(root: Object3D, way = FRONT): Piece[] {
  root.updateWorldMatrix(true, true); const home = root.matrixWorld.clone().invert(), out: Piece[] = []; root.traverse((o) => {
    const m = o as Mesh; if (!m.isMesh || !m.geometry?.attributes.position || (m as { isInstancedMesh?: boolean }).isInstancedMesh || (m as { isBatchedMesh?: boolean }).isBatchedMesh || m.name === 'pane') return
    const { index: I, attributes: { position: P } } = m.geometry, M = _m.multiplyMatrices(home, m.matrixWorld).clone(), N = Math.floor((I ? I.count : P.count) / 3), of = (i: number) => I ? I.getX(i) : i, grain = 4000 / Math.max(1e-9, m.geometry.boundingSphere?.radius ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!.radius))
    const spots = new Map<string, number>(), spot = (v: Vector3) => { const k = `${Math.round(v.x * grain)}/${Math.round(v.y * grain)}/${Math.round(v.z * grain)}`; let i = spots.get(k); if (i === undefined) spots.set(k, i = spots.size); return i }
    const facing = new Float32Array(N * 3), part = new Int32Array(N).fill(-1), sides = new Map<number, number>(), top = (i: number) => { while (part[i] !== i) i = part[i] = part[part[i]]; return i }
    for (let t = 0; t < N; t++) { // which triangles belong together: neighbours without an edge between them
      const c = [0, 1, 2].map((k) => spot(_a.fromBufferAttribute(P, of(t * 3 + k)))); _a.fromBufferAttribute(P, of(t * 3)); const n = _b.fromBufferAttribute(P, of(t * 3 + 1)).sub(_a).cross(_c.fromBufferAttribute(P, of(t * 3 + 2)).sub(_a)).multiplyScalar(0.5); if (n.lengthSq() < 1e-16 || _d.copy(n).transformDirection(M).dot(way) < 0.35) continue
      n.toArray(facing, t * 3); part[t] = t; for (let k = 0; k < 3; k++) { const p = c[k], q = c[(k + 1) % 3], key = Math.min(p, q) * 4194304 + Math.max(p, q), by = sides.get(key); if (by === undefined) sides.set(key, t); else if (_c.fromArray(facing, by * 3).dot(n) > 0.94 * _c.length() * n.length()) part[top(t)] = top(by) }
    }
    const all = new Map<number, number[]>(), back = M.clone().invert(), size = M.getMaxScaleOnAxis() ** 2; for (let t = 0; t < N; t++) if (part[t] >= 0) { const r = top(t), l = all.get(r); if (l) l.push(t); else all.set(r, [t]) }
    for (const l of all.values()) {
      const n = new Vector3(); for (const t of l) n.add(_a.fromArray(facing, t * 3)); n.normalize(); const tris = l.filter((t) => { _a.fromArray(facing, t * 3); return _a.dot(n) > 0.9 * _a.length() }); if (!tris.length) continue
      const up = _d.set(0, 1, 0).transformDirection(back); if (Math.abs(up.dot(n)) > 0.95) up.set(0, 0, -1).transformDirection(back); const x = new Vector3().crossVectors(up, n).normalize(), y = new Vector3().crossVectors(n, x), box: Piece['box'] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const t of tris) for (let c = 0; c < 3; c++) { _a.fromBufferAttribute(P, of(t * 3 + c)); const p = _a.dot(x), q = _a.dot(y); box[0] = Math.min(box[0], p); box[1] = Math.min(box[1], q); box[2] = Math.max(box[2], p); box[3] = Math.max(box[3], q) }
      const area = tris.reduce((sum, t) => sum + _a.fromArray(facing, t * 3).dot(n), 0); out.push({ mesh: m, tris, n, x, y, box, area: area * size, fills: area / Math.max(1e-12, (box[2] - box[0]) * (box[3] - box[1])), ahead: _b.copy(n).transformDirection(M).dot(way) })
    }
  }); return out
}
/** A piece as a shape of its own, a hair before the thing: with where its middle is in the mesh (x to the right, y up, z to where it looks), and how wide and high it is there. */
export function cut({ mesh, tris, n, x, y, box }: Piece): { mesh: Mesh; shape: BufferGeometry; place: Matrix4; w: number; h: number } {
  const { index: I, attributes: { position: P } } = mesh.geometry, w = box[2] - box[0], h = box[3] - box[1], hair = 0.002 / Math.max(1e-6, mesh.matrixWorld.getMaxScaleOnAxis()), at: number[] = [], uv: number[] = []; let deep = 0
  for (const t of tris) for (let c = 0; c < 3; c++) { const i = t * 3 + c; _a.fromBufferAttribute(P, I ? I.getX(i) : i); uv.push((_a.dot(x) - box[0]) / w, (_a.dot(y) - box[1]) / h); deep += _a.dot(n) / tris.length / 3; _a.addScaledVector(n, hair).toArray(at, at.length) }
  const shape = new BufferGeometry(), mid = new Vector3().addScaledVector(x, box[0] + w / 2).addScaledVector(y, box[1] + h / 2).addScaledVector(n, deep + hair); shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); shape.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  return { mesh, shape, place: new Matrix4().makeBasis(x, y, n).setPosition(mid), w, h }
}
const GLASS = /mirror|glass|screen|display|monitor/i, glassy = ({ mesh: m }: Piece) => GLASS.test(`${m.name} ${[m.material].flat().map((x) => x.name).join(' ')}`)
/** Shards that lie in one plane, as one piece: a broken mirror is a mirror. */
function whole(l: Piece[]): Piece { const [{ mesh, n, x, y, ahead }] = l, box = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...l.map((p) => p.box[i]))) as Piece['box'], area = l.reduce((k, p) => k + p.area, 0), rect = (b: Piece['box']) => (b[2] - b[0]) * (b[3] - b[1]); return { mesh, tris: l.flatMap((p) => p.tris), n, x, y, box, area, fills: l.reduce((k, p) => k + p.fills * rect(p.box), 0) / rect(box), ahead } }
/** The glass of a mirror, the screen of a television: the largest piece that looks to the front of a thing and has no other right before it, as the back of a case has its screen. Names like glass or screen count for more than size. */
export function flatFront(root: Object3D): ReturnType<typeof cut> | undefined {
  const all = pieces(root), at = (p: Piece) => _a.fromBufferAttribute(p.mesh.geometry.attributes.position, p.mesh.geometry.index?.getX(p.tris[0] * 3) ?? p.tris[0] * 3).dot(p.n), left = new Set(all.filter(glassy)); for (const p of left) { const same = [...left].filter((q) => q.mesh === p.mesh && q.n.dot(p.n) > 0.9995 && Math.abs(at(q) - at(p)) < 0.02 * (p.box[3] - p.box[1])); for (const q of same) left.delete(q); if (same.length > 1) all.push(whole(same)) }
  const list = all.map((p) => { const c = cut(p); return { p, c, M: new Matrix4().multiplyMatrices(p.mesh.matrixWorld, c.place) } }), before = (a: typeof list[0], b: typeof list[0]) => {
    if (a === b || a.p.fills < 0.6) return false; const P = _m.copy(b.M).invert().multiply(a.M).elements; return P[10] > 0.9 && P[14] > 1e-4 && P[14] < 0.35 * Math.min(b.c.w, b.c.h) && [[P[12], Math.abs(P[0]) * a.c.w + Math.abs(P[4]) * a.c.h, b.c.w], [P[13], Math.abs(P[1]) * a.c.w + Math.abs(P[5]) * a.c.h, b.c.h]].reduce((k, [mid, wide, of]) => k * Math.max(0, Math.min(of, mid * 2 + wide) - Math.max(-of, mid * 2 - wide)) / 2 / of, 1) > 0.5
  }
  let best: ReturnType<typeof cut> | undefined, most = 0; for (const x of list) { const { p, c } = x, worth = p.area * (glassy(p) ? 5 : 1) * p.fills * p.fills * (0.4 + p.ahead); if (worth > most && !list.some((a) => before(a, x))) { most = worth; best = c } } return best
}
/** Makes the front of a thing a pane, or hangs a new one in a frame. */
export function paneOn(g: Game, kind: PaneKind, what: Entity | Object3D | LevelThing, look: PaneLook, where: string): Pane {
  const f = flatFront(bodyOf(what)); if (!f) fail(`${where} found nothing flat on that thing.`, 'It needs a front, the side towards +Z, that is flat somewhere: a box, a plane, a picture frame. Or let it make one: g.mirror({ at: [0, 1.4, 5], size: [0.8, 1.8] }).')
  const p = new Pane(g, kind, f.shape, f.place, f.w, f.h, look); f.mesh.add(p.mesh); return g.render.panes.add(p)
}
export function paneAt(g: Game, kind: PaneKind, w: number, h: number, round: boolean, look: PaneLook): Pane {
  const shape = round ? new CircleGeometry(0.5, 64).scale(w, h, 1) : new PlaneGeometry(w, h); return g.render.panes.add(new Pane(g, kind, shape, new Matrix4(), w, h, { ...look, round }))
}
/** How wide the frame of a mirror is. */
const rimOf = (w: number, h: number) => Math.min(0.09, Math.min(w, h) * 0.12)
/** A frame of four strips round something, or an oval one, and a back. */
function framed(g: Game, w: number, h: number, round: boolean, name: keyof typeof FRAMES): Group {
  const [tint, rough, metal] = FRAMES[name], mat = g.mat({ color: tint, rough, metal }), back = g.mat({ color: '#1b1714', rough: 0.9 }), t = rimOf(w, h), G = new Group(), add = (x: BufferGeometry, m = mat) => { const q = new Mesh(x, m); q.castShadow = q.receiveShadow = true; G.add(q) }
  if (round) { add(new TorusGeometry(0.5, t / 2 / Math.max(w, h), 10, 64).scale(w + t * 0.6, h + t * 0.6, Math.max(w, h))); add(new CircleGeometry(0.5, 48).scale(w, h, 1).rotateY(Math.PI).translate(0, 0, -0.012), back) } else {
    for (const s of [-1, 1]) { add(new BoxGeometry(t, h + t * 2, 0.05).translate(s * (w + t) / 2, 0, 0)); add(new BoxGeometry(w, t, 0.05).translate(0, s * (h + t) / 2, 0)); add(new BoxGeometry(t * 0.3, h, 0.066).translate(s * (w / 2 - t * 0.1), 0, 0)); add(new BoxGeometry(w, t * 0.3, 0.066).translate(0, s * (h / 2 - t * 0.1), 0)) } add(new BoxGeometry(w, h, 0.02).translate(0, 0, -0.014), back)
  } return G
}

/** Where a pane is for the rules: worked out from the place of the entity that carries it, never from what is drawn. */
export class Stand {
  readonly at = new Vector3(); readonly right = new Vector3(1, 0, 0); readonly up = new Vector3(0, 1, 0); /** The way it looks. */ readonly front = new Vector3(0, 0, 1); /** Half its width and height. */ readonly half: [number, number]
  /** The same as its carrier has it, in metres. */ private readonly own: [at: Vector3, right: Vector3, up: Vector3, front: Vector3]
  constructor(p: Pane, readonly by?: Entity) {
    const M = p.within(by?._ob); if (by) M.premultiply(_m.makeScale(by.scale.x, by.scale.y, by.scale.z)); const at = new Vector3().setFromMatrixPosition(M), [x, y] = [0, 1].map((i) => new Vector3().setFromMatrixColumn(M, i)), z = new Vector3().crossVectors(x, y).normalize()
    this.half = [p.size.x * x.length() / 2, p.size.y * y.length() / 2]; x.normalize(); y.crossVectors(z, x); this.own = [at, x, y, z]; this.now()
  }
  /** Where it is in this step. */
  now(): this { const { own: [p, x, y, z], by, at, right, up, front } = this; if (by) at.copy(by.local(p.x, p.y, p.z)); else at.copy(p); right.copy(x); up.copy(y); front.copy(z); if (by) for (const v of [right, up, front]) by._abroad(v); return this }
  /** Metres before it (behind it less than 0), to the right and up from its middle. */
  before(p: Vector3) { return _d.subVectors(p, this.at).dot(this.front) } across(p: Vector3) { return _d.subVectors(p, this.at).dot(this.right) } above(p: Vector3) { return _d.subVectors(p, this.at).dot(this.up) }
}
/** Where somebody's eyes are. */
const eyesOf = (e: Entity, to: Vector3) => { to.copy(e.pos).y += (e as { eye?: number }).eye ?? ((e as { height?: number }).height ?? 1.7) * 0.93; return to }
/** Where one looks for somebody: at the chest, then at the head. A place is one place. */
const parts = (x: Entity | Place): Vector3[] => { if (!(x instanceof Entity)) return [toVec(x, new Vector3())]; const h = (x as { height?: number }).height ?? 1, p = x.parent ? x.place : x.pos; return [0.7, 0.95].map((k) => p.clone().setY(p.y + h * k)) }

/** What mirrors, screens and portals have in common. */
export abstract class Shows {
  /** False once it is gone. */ alive = true
  constructor(readonly g: Game, /** @internal */ readonly pane: Pane, /** The entity that carries it: move it, tag it, let it swing. Nothing for a thing that is none. */ readonly entity?: Entity, private readonly made = false) {}
  /** Is it on? Off it shows nothing and costs nothing. */ get on() { return this.pane.on } set on(v: boolean) { this.pane.on = v }
  /** Whoever is given here is seen in it and nowhere else, and has no body for anybody: see solid. */
  shows(...who: Entity[]) { for (const e of who) { void e.object /* drawn by itself from now on, not with others of its kind */; this.pane.only.add(e); this.pane.not.delete(e) } this.part(who); return this }
  /** Whoever is given here is not seen in it. */
  hides(...who: Entity[]) { for (const e of who) { void e.object; this.pane.not.add(e); this.pane.only.delete(e) } this.part(who); return this }
  /** They are seen again as everybody is. Nobody given: all of them. */
  forgets(...who: Entity[]) { const { only, not } = this.pane, all = who.length ? who : [...only, ...not]; for (const e of all) { only.delete(e); not.delete(e) } this.part(all); return this }
  /** Takes those out of everybody's way who are only seen in a glass, and brings them back. */
  private part(who: Entity[]) { const { all } = this.g.render.panes; for (const e of who) e._part(all.some((p) => p.only.has(e) && !p.solid)) }
  /** Takes it away. A thing that was made a mirror stays, as it was. */
  remove() { if (!this.alive) return; this.alive = false; const { only } = this.pane, who = [...only]; only.clear(); this.g.render.panes.remove(this.pane); this.part(who); if (this.made) this.entity?.remove() }
}
/** A mirror. Made by g.mirror(). */
export class Mirror extends Shows {
  private readonly stand: Stand; private back?: () => void
  /** Why the last put() found no room: 'nothing' the ray met nothing, 'small' the wall is not large or flat enough there, 'blocked' something stands before it. Empty when it did. */ why: Lack | '' = ''
  constructor(g: Game, pane: Pane, entity?: Entity, /** Metres round the glass that its frame takes; undefined for a thing that was made a mirror. */ private readonly rim?: number) { super(g, pane, entity, rim !== undefined); this.stand = new Stand(pane, entity) }
  /** Hangs one that g.mirror() has made on what a ray has met, flat, before panels and rails: mirror.put(g.ray(hero.eyes, hero.aim, { ignore: hero })). It slides to where it has room, a metre at most; if there is none it stays where it was, the answer is false, and mirror.why says why. */
  put(hit: RayHit | null | undefined): boolean {
    const { g, rim, pane: { size: { x: w, y: h } } } = this; if (rim === undefined) fail('mirror.put() hangs up mirrors that g.mirror({ at }) or g.mirror({ wall }) has made; this one is the front of a thing.', 'Move that thing: mirror.entity.pos.set(…).')
    return this.hang(roomOn(g, hit ?? undefined, w + rim * 2, h + rim * 2, { ignore: this.entity }), hit)
  }
  /** @internal */ hang(s: Spot | Lack, hit?: RayHit | null): boolean {
    const { g, rim = 0, entity: e, pane: { size: { x: w, y: h }, round } } = this; if (typeof s === 'string') { this.why = s; if (e!.pos.y < -400) warnHere(`A mirror has no place: ${lacks(s, hit ?? undefined)}.`, 'g.mirror({ wall: place }) wants a place before a wall, as in a room of g.level. Anywhere else: g.mirror({ at: [0, 1.4, 5], yaw: Math.PI }).'); return false }
    this.back?.(); const x = new Gate(w + rim * 2, h + rim * 2, round); e!.pos.copy(s.at).addScaledVector(s.front, proud(g, s, h + rim * 2) + 0.028); e!.quat.setFromRotationMatrix(_m.makeBasis(s.right, s.up, s.front)); e!._snap(); x.put(s.at, e!.quat); this.back = clear(g, x, 0); this.why = ''; return true
  }
  /** Does somebody see something in it: he looks towards the glass, and there is a way from his eyes to it and on to that. anywhere: is there a way, wherever he looks? How dark it is there says g.lit(ghost). The same on every machine. */
  sees(who: Entity, what: Entity | Place, o: { anywhere?: boolean } = {}): boolean {
    const { g } = this, s = this.stand.now(), eye = eyesOf(who, new Vector3()), a = s.before(eye), but = [who, this.entity, what].filter((e) => e instanceof Entity), aim = o.anywhere ? undefined : (who as { aim?: Vector3 }).aim ?? who.forward; if (a < 0.02) return false
    return parts(what).some((to) => {
      const b = s.before(to); if (b < 0.02) return false; const hit = to.clone().addScaledVector(s.front, -2 * b).sub(eye).multiplyScalar(a / (a + b)).add(eye); if (Math.abs(s.across(hit)) > s.half[0] || Math.abs(s.above(hit)) > s.half[1]) return false
      if (aim && _a.copy(hit).sub(eye).normalize().dot(aim) < 0.77 /* 40 degrees to each side */) return false
      hit.addScaledVector(s.front, 0.04); return g.physics.clear(eye, hit, but) && g.physics.clear(hit, to, but)
    })
  }
  /** 0 new, 1 blind with age. */ get age(): number { return this.pane.age } set age(v: number) { this.pane.age = v }
}
/** A camera whose picture is shown somewhere. Made by g.view(). */
export class SceneView extends Shows {
  /** Yours to move: view.camera.look(from, at, fov), view.camera.follow(hero, { mode: 'top' }). */ readonly camera: CameraRig
  /** Where it is mounted, and whom it follows. */ from?: Entity; at?: Entity
  constructor(g: Game, pane: Pane, private readonly o: ViewOptions, high: number) {
    super(g, pane, o.on instanceof Entity ? o.on : undefined); const c = this.camera = new CameraRig(g); c.three.aspect = o.aspect ?? (pane.mesh.parent ? pane.wide / pane.tall : 16 / 9); c.three.fov = o.fov ?? 60; c.three.near = 0.05; pane.camera = { three: c.three, high, rig: c, lamp: o.look === 'night' ? 16 : 0 }; pane.blank = o.every === Infinity && !o.from && !o.at /* nobody has said yet what it is to show */
    if (o.from instanceof Entity) { this.from = o.from; if (!(o.from instanceof Vehicle)) { void o.from.object; pane.own = o.from } } if (o.at instanceof Entity) this.at = o.at; if (!this.from && !this.at && o.from) c.look(o.from as Place, o.at as Place ?? _a.copy(toVec(o.from as Place)).add(_b.set(0, 0, 1)), o.fov ?? 60)
  }
  /** Takes a picture in this moment, whether anybody sees where it is shown or not. With every: Infinity it stays, as a photograph does: photo.camera.look(eye, face, 40); photo.take(). */
  take() { this.pane.on = this.pane.now = true; return this }
  /** Seconds between two pictures; Infinity keeps the one it has. */ get every() { return this.pane.every } set every(v: number) { this.pane.every = v }
  /** What it sees, for a material of yours: g.mat({ map: view.map }). It is painted while somebody can see that. */
  get map(): Texture { return this.pane.wear() }
  /**
   * Is somebody in its picture, with nothing before them? So a camera raises the alarm: if (cam.on && cam.sees(hero)) … A question about places, the same on every machine: for one with a place or an entity as its from,
   * not for one that view.camera moves.
   */
  sees(what: Entity | Place): boolean {
    const { o, g, from, at } = this; if (!o.from) fail('view.sees() is for a camera that stands somewhere or is mounted on somebody.', 'Give it a place: g.view({ from: [4, 3, 0], at: door }).')
    const [r, u, a] = o.off ?? [0, 0, 0], yaw = o.yaw ?? 0, pitch = o.pitch ?? 0, eye = from ? from.local(-r, u, a) : toVec(o.from as Place, new Vector3()), way = at ? parts(at)[0] : o.at ? toVec(o.at as Place, new Vector3()) : from ? from.local(-r + Math.sin(yaw) * Math.cos(pitch), u + Math.sin(pitch), a + Math.cos(yaw) * Math.cos(pitch)) : eye.clone().setZ(eye.z + 1)
    way.sub(eye).normalize(); const x = _a.crossVectors(way, _c.set(0, 1, 0)); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = _b.crossVectors(x, way), but = [what, from].filter((e) => e instanceof Entity), wide = Math.tan((o.fov ?? 60) * Math.PI / 360)
    return parts(what).some((to) => { const v = _c.subVectors(to, eye), far = v.dot(way), k = far * wide; return far > 0.05 && Math.abs(v.dot(x)) < k * this.camera.three.aspect && Math.abs(v.dot(y)) < k && g.physics.clear(eye, to, but) })
  }
  /** @internal Where it stands or rides by the rules, while it is on. */ get stands(): { x: number; z: number } | undefined { const { o, from } = this; return !this.on || !this.alive ? undefined : from ? from.place : o.from ? toVec(o.from as Place, _c) : undefined }
  /** @internal */ frame(dt: number) {
    const { o, camera: c, from, at, pane, g } = this, { three } = c; if (!pane.on) return; if (!from && !at) { if (c.mode !== 'free') c.update(dt); const who = g.entities.find((e) => { const { eyes } = e as { eyes?: Vector3 }; return !!eyes && eyes.distanceToSquared(three.position) < 0.09 }); if (who && who !== pane.own) void who.object /* drawn by itself from now on */; pane.own = who; return }
    if (from) {
      const q = from.parent ? from._ob.getWorldQuaternion(_q) : _q.copy(from._ob.quaternion); three.position.copy(from.drawnAt); if (o.off) three.position.add(_a.set(-o.off[0], o.off[1], o.off[2]).applyQuaternion(q)); three.quaternion.copy(q)
    } else if (o.from) toVec(o.from as Place, three.position)
    if (at) three.lookAt(_a.copy(at.drawnAt).setY(at.drawnAt.y + ((at as { height?: number }).height ?? 1) * 0.6)); else if (o.at) three.lookAt(toVec(o.at as Place)); else three.rotateY(Math.PI + (o.yaw ?? 0)).rotateX(o.pitch ?? 0); three.fov = o.fov ?? 60
  }
}
const all = new WeakMap<Game, SceneView[]>()
/** A camera whose picture is on this pane. */
export function watch(g: Game, p: Pane, o: ViewOptions, high: number): SceneView { p.every = o.every ?? 0.1; p.flip = !!o.flip; const v = new SceneView(g, p, o, high); let l = all.get(g); if (!l) all.set(g, l = []); l.push(v); v.frame(0); return v }

export const viewsPlugin: Plugin = {
  name: 'views', order: 51, // after the cameras of those who play
  install(g) {
    lookouts.set(g, (to) => { for (const v of all.get(g) ?? []) { const p = v.stands; if (p) to.push(p.x, p.z, 0) } }); g.mirror = (what, o = {}) => {
      const made = !(what instanceof Entity || what instanceof LevelThing || (what as Object3D).isObject3D); if (made) o = what as MirrorOptions; check(o, 'MirrorOptions', 'g.mirror'); const look: PaneLook = { tint: toColor(o.tint ?? '#e9f0ea').clone(), age: o.age ?? 0, slant: true }; let p: Pane, e: Entity | undefined
      if (!made) { if (o.at || o.wall || o.size || o.frame || o.round) warn('g.mirror(thing, …) takes the front of the thing as it is: at, wall, size, frame and round are for new mirrors.', 'Leave them out, or let it make one: g.mirror({ at: [0, 1.4, 5], size: [0.8, 1.8] }).'); p = paneOn(g, 'glass', what as Entity, look, 'g.mirror()') } else {
        if (!o.at && !o.wall) fail('g.mirror() was told neither where nor of what.', 'g.mirror({ wall: l.at(3, 1) }) hangs a new one on the wall of a room, g.mirror({ at: [0, 1.4, 5], yaw: Math.PI }) anywhere, g.mirror(wardrobe) makes one of the front of a thing.')
        const [w, h] = o.size ?? [0.8, 1.7], G = o.frame === 'none' ? new Group() : framed(g, w, h, !!o.round, o.frame ?? 'wood'), at = o.at ? toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z) + h / 2 + 0.1, 'g.mirror → at') : new Vector3(0, -500, 0); if (o.at && Math.abs(o.pitch ?? 0) < 0.8 && onFloor(g, at)) at.y += h / 2 + 0.1; p = paneAt(g, 'glass', w, h, !!o.round, look); p.mesh.position.z = 0.012; G.add(p.mesh); e = g.add(G, { pos: [at.x, at.y, at.z], rot: [o.pitch ?? 0, o.yaw ?? 0, 0], tag: 'mirror', body: 'static', shape: 'box' }) /* solid: nobody puts his head through the glass */
      }
      const m = new Mirror(g, p, e ?? (what instanceof Entity ? what : undefined), made ? o.frame === 'none' ? 0 : rimOf(...(o.size ?? [0.8, 1.7])) : undefined)
      p.fine = o.fine ?? 1; p.every = o.every ?? 0; if (o.wall) { const [w, h] = o.size ?? [0.8, 1.7]; m.hang(wallBy(g, toVec(o.wall, new Vector3(), (x, z) => g.groundAt(x, z), 'g.mirror → wall'), w, h, Math.max(0.2, 1.5 - h / 2))) } p.solid = !!o.solid; return m.shows(...many(o.shows)).hides(...many(o.hides))
    }
    g.view = (o) => {
      check(o, 'ViewOptions', 'g.view'); const kind = o.look ?? (o.on ? 'camera' : 'clean'), high = Math.round(o.size ?? 256), look: PaneLook = { tint: toColor(kind === 'night' ? '#7dff9a' : '#dfe8ff').clone(), lines: Math.min(high, 240) }, p = o.on ? paneOn(g, 'screen', o.on, look, 'g.view({ on })') : paneAt(g, 'screen', o.aspect ?? 16 / 9, 1, false, look); p.settle()
      const U = p.mesh.material.uniforms; U.gain.value = o.bright ?? (kind === 'night' ? 2.5 : 1); U.plain.value.set(...{ clean: [0, 0, 0], camera: [0.35, 0.6, 0.35], night: [1, 0.6, 0.8] }[kind]); p.solid = !!o.solid; return watch(g, p, o, high).shows(...many(o.shows)).hides(...many(o.hides))
    }
  },
  frame(g, dt) { const l = all.get(g); if (!l?.length) return; for (const v of l) if (v.alive) v.frame(dt); if (l.some((v) => !v.alive)) all.set(g, l.filter((v) => v.alive)) },
  sceneEnd(g) { all.delete(g) },
}
