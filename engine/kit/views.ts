// Mirrors and the screens of cameras: one call puts a new one somewhere, or makes one of the flat front of a thing that is there. How they get their pictures stands in render/panes.ts.
// What a game may ask of them (is somebody seen in that mirror from here?) is a sum of places and never looks at a picture: so it is the same on every machine.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Group, Matrix4, Mesh, Object3D, PlaneGeometry, Quaternion, TorusGeometry, Vector3, type Texture } from 'three'
import { Entity } from '../core/entity'
import { check, fail, warn } from '../core/errors'
import { toColor, toVec, type Place, type Tint } from '../core/math'
import type { Game, Plugin } from '../game'
import { CameraRig } from '../render/camera'
import { Pane, type PaneKind, type PaneLook } from '../render/panes'
import { LevelThing } from '../world/level/things'

export interface MirrorOptions {
  /** Where the middle of a new mirror hangs; [x, z] stands it on the ground. Without it g.mirror() needs a thing whose flat front becomes one. */
  at?: Place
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
  /** Who is seen in it and nowhere else, as a ghost is. More later: mirror.shows(ghost). */
  shows?: Entity | Entity[]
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
  /** How much it sees from top to bottom, in degrees: 90 is a wide room, 8 the scope of a rifle. Default 60. */
  fov?: number
  /** The thing whose flat front is the screen. Without it wear the picture yourself: g.mat({ map: view.map }). */
  on?: Entity | Object3D | LevelThing
  /** Pixels from top to bottom of the picture. Default 256. */
  size?: number
  /** Width of the picture by its height. Default that of the screen, else 16 / 9. */
  aspect?: number
  /** Seconds between two pictures. Default 0.1; 0 is every picture of the game. */
  every?: number
  /** 'clean', 'camera' with the lines and the noise of a cheap one, or 'night': green, and it sees in the dark. Default 'camera' on a screen. */
  look?: 'clean' | 'camera' | 'night'
  /** How bright the picture shines, 1 as bright as what it shows. Default 1, at night 2.5. */
  bright?: number
  /** Turns left and right round, as in the mirror of a car. */
  flip?: boolean
  /** Who is seen in it and nowhere else. */
  shows?: Entity | Entity[]
  /** Who is not seen in it. */
  hides?: Entity | Entity[]
}
declare module '../game' {
  interface Game {
    /**
     * A mirror: g.mirror({ at: [0, 1.4, 5], yaw: Math.PI, size: [0.8, 1.8] }), or the flat front of a thing that is there: g.mirror(wardrobe). It shows what stands before it, also what nobody sees otherwise:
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
/**
 * The largest flat piece of a thing that looks to its front, as a shape of its own a hair before it: the glass of a mirror, the screen of a television. Names like glass or screen count for more than size.
 * Gives the mesh it lies on, the shape, where its middle is in that mesh (x to the right, y up, z to the front), and how wide and high it is there.
 */
export function flatFront(root: Object3D): { mesh: Mesh; shape: BufferGeometry; place: Matrix4; w: number; h: number } | undefined {
  root.updateWorldMatrix(true, true); const home = root.matrixWorld.clone().invert(); let best: { mesh: Mesh; n: Vector3; d: number; worth: number } | undefined
  const each = (m: Mesh, f: (a: number, b: number, c: number) => void) => { const { index: I, attributes: { position: P } } = m.geometry, n = I ? I.count : P.count; for (let i = 0; i + 2 < n; i += 3) I ? f(I.getX(i), I.getX(i + 1), I.getX(i + 2)) : f(i, i + 1, i + 2) }
  const flat = (m: Mesh, a: number, b: number, c: number) => { const P = m.geometry.attributes.position; _a.fromBufferAttribute(P, a); _b.fromBufferAttribute(P, b).sub(_a); _c.fromBufferAttribute(P, c).sub(_a); return _b.cross(_c) }
  root.traverse((o) => {
    const m = o as Mesh; if (!m.isMesh || !m.geometry?.attributes.position || (m as { isInstancedMesh?: boolean }).isInstancedMesh || (m as { isBatchedMesh?: boolean }).isBatchedMesh || m.name === 'pane') return
    const M = _m.multiplyMatrices(home, m.matrixWorld).clone(), k = /mirror|glass|screen|display|monitor/i.test(`${m.name} ${[m.material].flat().map((x) => x.name).join(' ')}`) ? 5 : 1, found = new Map<string, { n: Vector3; d: number; worth: number }>()
    each(m, (a, b, c) => {
      const n = flat(m, a, b, c), area = n.length() / 2; if (area < 1e-7) return; n.divideScalar(area * 2); const d = n.dot(_a), front = _c.copy(n).transformDirection(M).z; if (front < 0.35) return
      const key = `${Math.round(n.x * 40)}/${Math.round(n.y * 40)}/${Math.round(n.z * 40)}/${Math.round(d * 100)}`; let q = found.get(key); if (!q) found.set(key, q = { n: n.clone(), d, worth: 0 }); q.worth += area * k * (0.4 + front)
    }); for (const q of found.values()) if (!best || q.worth > best.worth) best = { mesh: m, ...q }
  }); if (!best) return; const { mesh, n, d } = best, P = mesh.geometry.attributes.position, at: number[] = [], back = _m.multiplyMatrices(mesh.matrixWorld.clone().invert(), root.matrixWorld)
  each(mesh, (a, b, c) => { const q = flat(mesh, a, b, c), l = q.length(); if (l > 1e-9 && q.divideScalar(l).dot(n) > 0.9995 && Math.abs(q.dot(_a) - d) < 0.004) for (const i of [a, b, c]) at.push(P.getX(i), P.getY(i), P.getZ(i)) })
  const up = new Vector3(0, 1, 0).transformDirection(back); if (Math.abs(up.dot(n)) > 0.95) up.set(0, 0, -1).transformDirection(back); const x = new Vector3().crossVectors(up, n).normalize(), y = new Vector3().crossVectors(n, x), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]
  for (let i = 0; i < at.length; i += 3) [x, y].forEach((q, k) => { const v = at[i] * q.x + at[i + 1] * q.y + at[i + 2] * q.z; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v) })
  const w = hi[0] - lo[0], h = hi[1] - lo[1], hair = 0.002 / Math.max(1e-6, mesh.matrixWorld.getMaxScaleOnAxis()), uv: number[] = []; for (let i = 0; i < at.length; i += 3) { _a.set(at[i], at[i + 1], at[i + 2]); uv.push((_a.dot(x) - lo[0]) / w, (_a.dot(y) - lo[1]) / h); _a.addScaledVector(n, hair); at[i] = _a.x; at[i + 1] = _a.y; at[i + 2] = _a.z }
  const shape = new BufferGeometry(), mid = new Vector3().addScaledVector(x, (lo[0] + hi[0]) / 2).addScaledVector(y, (lo[1] + hi[1]) / 2).addScaledVector(n, d + hair); shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); shape.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  return { mesh, shape, place: new Matrix4().makeBasis(x, y, n).setPosition(mid), w, h }
}
/** Makes the front of a thing a pane, or hangs a new one in a frame. */
export function paneOn(g: Game, kind: PaneKind, what: Entity | Object3D | LevelThing, look: PaneLook, where: string): Pane {
  const f = flatFront(bodyOf(what)); if (!f) fail(`${where} found nothing flat on that thing.`, 'It needs a front, the side towards +Z, that is flat somewhere: a box, a plane, a picture frame. Or let it make one: g.mirror({ at: [0, 1.4, 5], size: [0.8, 1.8] }).')
  const p = new Pane(g, kind, f.shape, f.place, f.w, f.h, look); f.mesh.add(p.mesh); return g.render.panes.add(p)
}
export function paneAt(g: Game, kind: PaneKind, w: number, h: number, round: boolean, look: PaneLook): Pane {
  const shape = round ? new CircleGeometry(0.5, 64).scale(w, h, 1) : new PlaneGeometry(w, h); return g.render.panes.add(new Pane(g, kind, shape, new Matrix4(), w, h, look))
}
/** A frame of four strips round something, or an oval one, and a back. */
function framed(g: Game, w: number, h: number, round: boolean, name: keyof typeof FRAMES): Group {
  const [tint, rough, metal] = FRAMES[name], mat = g.mat({ color: tint, rough, metal }), back = g.mat({ color: '#1b1714', rough: 0.9 }), t = Math.min(0.09, Math.min(w, h) * 0.12), G = new Group(), add = (x: BufferGeometry, m = mat) => { const q = new Mesh(x, m); q.castShadow = q.receiveShadow = true; G.add(q) }
  if (round) { add(new TorusGeometry(0.5, t / 2 / Math.max(w, h), 10, 64).scale(w + t * 0.6, h + t * 0.6, Math.max(w, h))); add(new CircleGeometry(0.5, 48).scale(w, h, 1).rotateY(Math.PI).translate(0, 0, -0.012), back) } else {
    for (const s of [-1, 1]) { add(new BoxGeometry(t, h + t * 2, 0.05).translate(s * (w + t) / 2, 0, 0)); add(new BoxGeometry(w, t, 0.05).translate(0, s * (h + t) / 2, 0)); add(new BoxGeometry(t * 0.3, h, 0.066).translate(s * (w / 2 - t * 0.1), 0, 0)); add(new BoxGeometry(w, t * 0.3, 0.066).translate(0, s * (h / 2 - t * 0.1), 0)) } add(new BoxGeometry(w, h, 0.02).translate(0, 0, -0.014), back)
  } return G
}

/** Where a pane is for the rules: worked out from the place of the entity that carries it, never from what is drawn. */
export class Stand {
  readonly at = new Vector3(); readonly right = new Vector3(1, 0, 0); readonly up = new Vector3(0, 1, 0); /** The way it looks. */ readonly front = new Vector3(0, 0, 1); /** Half its width and height. */ readonly half: [number, number]
  private readonly own: { at: Vector3; turn: Quaternion }
  constructor(p: Pane, readonly by?: Entity) {
    p.settle(); this.half = [p.wide / 2, p.tall / 2]; const at = p.at.clone(), turn = new Quaternion().setFromRotationMatrix(p.frame); if (by) { const q = by.quat.clone().invert(); at.sub(by.pos).applyQuaternion(q); turn.premultiply(q) } this.own = { at, turn }; this.now()
  }
  /** Where it is in this step. */
  now(): this { const { own, by, at, right, up, front } = this; at.copy(own.at); _q.copy(own.turn); if (by) { at.applyQuaternion(by.quat).add(by.pos); _q.premultiply(by.quat) } right.set(1, 0, 0).applyQuaternion(_q); up.set(0, 1, 0).applyQuaternion(_q); front.set(0, 0, 1).applyQuaternion(_q); return this }
  /** Metres before it (behind it less than 0), to the right and up from its middle. */
  before(p: Vector3) { return _d.subVectors(p, this.at).dot(this.front) } across(p: Vector3) { return _d.subVectors(p, this.at).dot(this.right) } above(p: Vector3) { return _d.subVectors(p, this.at).dot(this.up) }
}
/** Where somebody's eyes are, and the middle of what is looked for. */
const eyesOf = (e: Entity, to: Vector3) => { to.copy(e.pos).y += (e as { eye?: number }).eye ?? ((e as { height?: number }).height ?? 1.7) * 0.93; return to }, chest = (x: Entity | Place, to: Vector3) => { if (!(x instanceof Entity)) return to.copy(toVec(x)); to.copy(x.pos).y += ((x as { height?: number }).height ?? 1) * 0.7; return to }

/** What mirrors, screens and portals have in common. */
export abstract class Shows {
  /** False once it is gone. */ alive = true
  constructor(readonly g: Game, /** @internal */ readonly pane: Pane, /** The entity that carries it: move it, tag it, let it swing. Nothing for a thing that is none. */ readonly entity?: Entity, private readonly made = false) {}
  /** Is it on? Off it shows nothing and costs nothing. */ get on() { return this.pane.on } set on(v: boolean) { this.pane.on = v }
  /** Whoever is given here is seen in it and nowhere else. */
  shows(...who: Entity[]) { for (const e of who) { this.pane.only.add(e); this.pane.not.delete(e) } return this }
  /** Whoever is given here is not seen in it. */
  hides(...who: Entity[]) { for (const e of who) { this.pane.not.add(e); this.pane.only.delete(e) } return this }
  /** They are seen again as everybody is. Nobody given: all of them. */
  forgets(...who: Entity[]) { const { only, not } = this.pane; if (!who.length) { only.clear(); not.clear() } for (const e of who) { only.delete(e); not.delete(e) } return this }
  /** Takes it away. A thing that was made a mirror stays, as it was. */
  remove() { if (!this.alive) return; this.alive = false; this.g.render.panes.remove(this.pane); if (this.made) this.entity?.remove() }
}
/** A mirror. Made by g.mirror(). */
export class Mirror extends Shows {
  private readonly stand: Stand
  constructor(g: Game, pane: Pane, entity?: Entity, made = false) { super(g, pane, entity, made); this.stand = new Stand(pane, entity) }
  /** Can somebody see something in it: is there a way from their eyes to the glass and on to it? A question about places, the same on every machine. */
  sees(who: Entity, what: Entity | Place): boolean {
    const { g } = this, s = this.stand.now(), eye = eyesOf(who, new Vector3()), to = chest(what, new Vector3()), a = s.before(eye), b = s.before(to); if (a < 0.02 || b < 0.02) return false
    const hit = to.clone().addScaledVector(s.front, -2 * b).sub(eye).multiplyScalar(a / (a + b)).add(eye); if (Math.abs(s.across(hit)) > s.half[0] || Math.abs(s.above(hit)) > s.half[1]) return false
    const but = [who, this.entity, what].filter((e) => e instanceof Entity); hit.addScaledVector(s.front, 0.04); return g.physics.clear(eye, hit, but) && g.physics.clear(hit, to, but)
  }
  /** 0 new, 1 blind with age. */ get age(): number { return this.pane.mesh.material.uniforms.age.value } set age(v: number) { this.pane.mesh.material.uniforms.age.value = v }
}
/** A camera whose picture is shown somewhere. Made by g.view(). */
export class SceneView extends Shows {
  /** Yours to move: view.camera.look(from, at, fov), view.camera.follow(hero, { mode: 'top' }). */ readonly camera: CameraRig
  /** Where it is mounted, and whom it follows. */ from?: Entity; at?: Entity
  constructor(g: Game, pane: Pane, private readonly o: ViewOptions, high: number) {
    super(g, pane, o.on instanceof Entity ? o.on : undefined); const c = this.camera = new CameraRig(g); c.three.aspect = o.aspect ?? (pane.mesh.parent ? pane.wide / pane.tall : 16 / 9); c.three.fov = o.fov ?? 60; c.three.near = 0.05; pane.camera = { three: c.three, high, rig: c }
    if (o.from instanceof Entity) this.from = o.from; if (o.at instanceof Entity) this.at = o.at; if (!this.from && !this.at && o.from) c.look(o.from as Place, o.at as Place ?? _a.copy(toVec(o.from as Place)).add(_b.set(0, 0, 1)), o.fov ?? 60)
  }
  /** Seconds between two pictures. */ get every() { return this.pane.every } set every(v: number) { this.pane.every = v }
  /** What it sees, for a material of yours: g.mat({ map: view.map }). It is painted while somebody can see that. */
  get map(): Texture { return this.pane.wear() }
  /** @internal */ frame(dt: number) {
    const { o, camera: c, from, at } = this, { three } = c; if (!this.pane.on) return
    if (from || at) {
      const p = from ? from.drawnAt.clone() : toVec(o.from as Place ?? three.position), off = o.off; if (from && off) p.add(_a.set(-off[0], off[1], off[2]).applyQuaternion(from._ob.quaternion)); three.position.copy(p); if (at) three.lookAt(_a.copy(at.drawnAt).setY(at.drawnAt.y + ((at as { height?: number }).height ?? 1) * 0.6)); else if (o.at) three.lookAt(toVec(o.at as Place)); else { three.quaternion.copy(from!._ob.quaternion); three.rotateY(Math.PI) }
      three.fov = o.fov ?? 60
    } else if (c.mode !== 'free') c.update(dt)
  }
}
const all = new WeakMap<Game, SceneView[]>()

export const viewsPlugin: Plugin = {
  name: 'views', order: 51, // after the cameras of those who play
  install(g) {
    g.mirror = (what, o = {}) => {
      const made = !(what instanceof Entity || what instanceof LevelThing || (what as Object3D).isObject3D); if (made) o = what as MirrorOptions; check(o, 'MirrorOptions', 'g.mirror'); const look: PaneLook = { tint: toColor(o.tint ?? '#e9f0ea').clone(), age: o.age ?? 0, slant: true }; let p: Pane, e: Entity | undefined
      if (!made) { if (o.at || o.size || o.frame || o.round) warn('g.mirror(thing, …) takes the front of the thing as it is: at, size, frame and round are for new mirrors.', 'Leave them out, or let it make one: g.mirror({ at: [0, 1.4, 5], size: [0.8, 1.8] }).'); p = paneOn(g, 'glass', what as Entity, look, 'g.mirror()') } else {
        if (!o.at) fail('g.mirror() was told neither where nor of what.', 'g.mirror({ at: [0, 1.4, 5], yaw: Math.PI }) hangs a new one, g.mirror(wardrobe) makes one of the front of a thing.')
        const [w, h] = o.size ?? [0.8, 1.7], G = o.frame === 'none' ? new Group() : framed(g, w, h, !!o.round, o.frame ?? 'wood'), at = toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z) + h / 2 + 0.1, 'g.mirror → at'); p = paneAt(g, 'glass', w, h, !!o.round, look); p.mesh.position.z = 0.012; G.add(p.mesh); G.rotation.set(o.pitch ?? 0, o.yaw ?? 0, 0, 'YXZ'); const H = new Group(); H.add(G); e = g.add(H, { pos: [at.x, at.y, at.z], tag: 'mirror', body: 'none' })
      }
      p.fine = o.fine ?? 1; p.every = o.every ?? 0; return new Mirror(g, p, e ?? (what instanceof Entity ? what : undefined), made).shows(...many(o.shows)).hides(...many(o.hides))
    }
    g.view = (o) => {
      check(o, 'ViewOptions', 'g.view'); const kind = o.look ?? (o.on ? 'camera' : 'clean'), high = Math.round(o.size ?? 256), look: PaneLook = { tint: toColor(kind === 'night' ? '#7dff9a' : '#dfe8ff').clone(), lines: Math.min(high, 240) }, p = o.on ? paneOn(g, 'screen', o.on, look, 'g.view({ on })') : paneAt(g, 'screen', o.aspect ?? 16 / 9, 1, false, look); p.settle()
      const U = p.mesh.material.uniforms; U.gain.value = o.bright ?? (kind === 'night' ? 2.5 : 1); U.plain.value.set(...{ clean: [0, 0, 0], camera: [0.35, 0.6, 0.35], night: [1, 0.6, 0.8] }[kind]); p.every = o.every ?? 0.1; p.flip = !!o.flip
      const v = new SceneView(g, p, o, high).shows(...many(o.shows)).hides(...many(o.hides)); let l = all.get(g); if (!l) all.set(g, l = []); l.push(v); v.frame(0); return v
    }
  },
  frame(g, dt) { const l = all.get(g); if (!l?.length) return; for (const v of l) if (v.alive) v.frame(dt); if (l.some((v) => !v.alive)) all.set(g, l.filter((v) => v.alive)) },
  sceneEnd(g) { all.delete(g) },
}
