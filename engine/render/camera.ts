import { Box3, CatmullRomCurve3, PerspectiveCamera, Quaternion, Vector3, Vector4, Euler, Matrix4 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, suggest, warn } from '../core/errors'
import { angleTo, clamp, damp, fxRng, noise2, toVec, wrapAngle, yawOf, type Place } from '../core/math'
import type { Gate } from '../physics/gates'
import { STEP } from '../core/time'
import { Behind, overLand } from './behind'

export type CameraMode = 'third' | 'first' | 'top' | 'iso' | 'side' | 'chase' | 'orbit' | 'group' | 'rail' | 'fixed' | 'free'
export interface CameraOptions {
  /** 'third' behind a character, 'first' through its eyes, 'top' and 'iso' from above, 'side' for side-scrollers, 'chase' behind a vehicle, 'orbit' circles slowly, 'group' keeps several things in view, 'rail' runs along a path with the target, 'fixed' stays put and watches, 'free' is moved by your code. */
  mode?: CameraMode
  /** For 'side', 'iso' and 'top': metres of the world seen from the top of the picture to its bottom, instead of a distance. 10 shows a person at a sixth of its height. Small screens show a fifth less, so that people stay big enough. Default suits the size of the hero. */
  tall?: number
  /** Metres from what it follows. */
  distance?: number
  /** How far above the target's feet it aims. */
  height?: number
  /** Looks down by this much, in radians. */
  pitch?: number
  /** Direction it looks along, in radians. 0 looks along +Z. */
  yaw?: number
  /** Degrees, top to bottom. */
  fov?: number
  /** Moves the view sideways, as over-the-shoulder games do (metres, + is right). */
  shoulder?: number
  /** How quickly it catches up; 4 is lazy, 20 is tight. */
  lag?: number
  /** Limits for zooming with the wheel or a pinch: [nearest, farthest]. */
  zoom?: [number, number]
  /** Lets the player drag or push the edge to move the view (strategy games). */
  pan?: boolean
  /** Keeps the view inside [minX, minZ, maxX, maxZ]. With 'side' it is [left, bottom, right, top] of what may be seen, along its line and in height. */
  bounds?: [number, number, number, number]
  /** With pan: a mouse resting at the rim of the screen pushes the view along. Default true. */ edge?: boolean
  /** Radians per second for 'orbit'. */
  spin?: number
  /** Looks this far ahead of a moving target, in metres. */
  lead?: number
  /** Metres a target may jump before a 'side' view follows it up. Default 1.9. Landing somewhere higher or lower always moves the view. */
  slack?: number
  /** For 'rail': the line the target walks along, at least two places. The view stays distance behind it on that line and height above, and turns with it. */
  path?: Place[]
  /** For 'rail': 'left' or 'right' looks at the line from that side, for side-scrollers that bend. Default from behind. */
  from?: 'behind' | 'left' | 'right'
  /** Seconds to glide over from the view before. Default 0.7. 0 cuts. */
  blend?: number
  /** Set false to let it pass through walls. */
  collide?: boolean
  /** Lets the player turn it. Default true for 'third' and 'first'. */
  turn?: boolean
  /** Lowest and highest the player can look, in radians: [down, up]. */
  pitchLimits?: [number, number]
}
export interface CameraPortraitOptions {
  /** How long it stays. Default 3. */
  seconds?: number
  /** From its left (-1), from its right (1) or straight ahead (0). Default whichever side is free. */
  side?: number
  /** What fills the picture. Default the face of people, the whole body of anything taller than 2.4 m. */
  of?: 'face' | 'body'
}
export interface CameraArriveOptions {
  /** Seconds until it is there. Default 3. */
  seconds?: number
  /** What it looks at on its way: a tower, a boss, a place. Default whom it follows. */
  look?: Entity | Place
}
/** A change of view for a part of the level. */
export interface CameraHintOptions {
  /** Middle of the place where it holds. */
  at: Place
  /** Radius of that place. */
  r?: number
  /** Or [width, height, depth] of it. */
  size?: [number, number, number]
  /** Turns that box, in radians. */
  rot?: number
  /** Moves the view towards this: a door, a boss, a view. An entity or a place. */
  look?: Place
  /** How far towards it, 0 to 1. Default 0.4. */
  share?: number
  /** Metres from the target, instead of the usual ones. */
  distance?: number
  /** Moves what it aims at up or down, in metres. */
  height?: number
  /** Looks down by this much, in radians. */
  pitch?: number
  /** Direction it looks along, in radians. Of several it takes the one that is nearest to how it looks already: [0, Math.PI] for a lane with two ends. */
  yaw?: number | number[]
  fov?: number
}
const DEFAULTS: Record<CameraMode, Required<Pick<CameraOptions, 'distance' | 'height' | 'pitch' | 'fov' | 'lag' | 'turn' | 'lead' | 'collide'>>> = {
  third: { distance: 5.2, height: 1.5, pitch: 0.28, fov: 58, lag: 14, turn: true, lead: 0.55, collide: true },
  first: { distance: 0, height: 1.62, pitch: 0, fov: 74, lag: 60, turn: true, lead: 0, collide: false },
  top: { distance: 15.5, height: 0.5, pitch: 1.08, fov: 42, lag: 7, turn: false, lead: 2, collide: false },
  iso: { distance: 34, height: 0.5, pitch: 0.7, fov: 24, lag: 7, turn: false, lead: 1.5, collide: false },
  side: { distance: 15, height: 1.6, pitch: 0.12, fov: 40, lag: 11, turn: false, lead: 2.4, collide: false },
  chase: { distance: 5, height: 1.3, pitch: 0.21, fov: 62, lag: 10, turn: false, lead: 0, collide: true },
  orbit: { distance: 12, height: 1, pitch: 0.35, fov: 45, lag: 6, turn: false, lead: 0, collide: false },
  group: { distance: 12, height: 0.5, pitch: 0.75, fov: 42, lag: 4, turn: false, lead: 0, collide: false },
  rail: { distance: 7, height: 2.6, pitch: 0, fov: 52, lag: 7, turn: false, lead: 0, collide: false },
  fixed: { distance: 0, height: 1, pitch: 0, fov: 50, lag: 8, turn: false, lead: 0, collide: false },
  free: { distance: 0, height: 0, pitch: 0, fov: 55, lag: 100, turn: false, lead: 0, collide: false },
}
/** Metres of view for a hero of some height: a grown person fills 12 to 18 % of the picture, small ones are seen closer, but with room to jump. */
const VIEW: Partial<Record<CameraMode, (h: number) => number>> = { side: (h) => 4.9 + 3.3 * h, iso: (h) => 5 + 3.6 * h, top: (h) => 4.7 + 3.5 * h }
const _box = new Box3(), _at = new Vector3(), _first = new Vector3(), _d = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _q = new Quaternion(), _e = new Euler(), _m = new Matrix4(), _g = new Vector3(), _h = new Vector3(), _k = new Vector3(), UP = new Vector3(0, 1, 0)

/** So far from where it was held a stick means what one sees, and nothing else. */
const RIM = Math.PI / 2
/** Radians up or down at which eyes that right themselves are content. */
const LEVEL = 0.2
/** Bones of heads. */
/** Lies in his arms or over his shoulder: there he is seen. Whoever sits on his back is behind his eyes. */
const held = (o: any, e: Entity) => { const r = o.skills?.by?.b?.rider; return r?.b.e === e && r.hold !== 'back' }
const heads = new WeakMap<object, any>()
/** What the chase view reads from the thing it follows, if it is there. */
interface Hint { o: CameraHintOptions; at: Vector3; /** Taken away: every camera only glides back from it. */ gone: boolean }
/** Is a place over or under the box of a hint? */
function within({ at, o: { size, rot } }: Hint, p: Vector3) { const x = p.x - at.x, z = p.z - at.z, c = rot ? Math.cos(rot) : 1, s = rot ? Math.sin(rot) : 0; return Math.abs(x * c - z * s) < size![0] / 2 && Math.abs(x * s + z * c) < size![2] / 2 }
interface ChaseTarget { kind?: string; steer?: number; boosting?: number; airTime?: number; spinning?: number; lookBack?: boolean; tune?: { speed: number } }
/** A camera that knows how to follow, frame, shake and cut. */
export class CameraRig {
  /** The three.js camera. In mode 'free' it is all yours. */
  readonly three = new PerspectiveCamera(58, 16 / 9, 0.1, 1200)
  mode: CameraMode = 'free'
  target?: Entity | Entity[] | Vector3
  o: CameraOptions = {}
  yaw = 0; pitch = 0.3
  distance = 5
  /** Distance of what it looks at, for focus effects. */
  focus = 10
  /** Entity the view keeps in frame together with the target, as in lock-on. */
  locked?: Entity
  /** @internal A part of the level turns it just now. */ led = false
  /** Radians the view leans to one side. */
  roll = 0
  /** @internal places that a view of a group keeps in the picture as well */ also: Vector3[] = []
  /** @internal 1 while its hero fights at close quarters, and with whom: it steps back and to the side, so that neither hides the other. */ duel = 0; rival?: Entity
  /** Leads the view from behind. */ private readonly behind = new Behind(this)
  /** The view is given in metres, so small screens may see less of it. */ private fits = false
  /** @internal What it looks at. */ readonly aim = new Vector3(); /** @internal Seconds since the player looked about himself. */ idle = 0; /** @internal Nothing has been seen yet of this view. */ fresh = true; private seat = new Vector3(); private near = 1; private dolly = 1
  /** Seconds since the last picture, also in a pause. */ private real = 0; private trauma = 0; private kickV = new Vector3(); private kickP = 0; private punchFov = 0; private t = 0; private bob = 0; private lead = new Vector3()
  private readonly hints: Hint[] = []; private readonly heed = new Map<Hint, { k: number; /** Was its target there on the last picture? */ there: boolean }>(); private level = 0; private look1 = 0; private from?: { p: Vector3; q: Quaternion; t: number; s: number; at: Vector3; fov: number; /** Along here it comes, and looks at this. */ way?: CatmullRomCurve3; look?: Entity | Place }; private track?: { points: Vector3[]; step: number; length: number; s: number }
  private film?: { start: number; dur: number; a: Vector3; b: Vector3; la: Place; lb: Place; /** Metres above the feet it looks at, and degrees. */ up?: number; fov?: number; /** Goes along with somebody, from where they stood. */ on?: Entity; x?: number; z?: number }
  /**
   * @internal Whom it follows has gone through an opening, and the view goes along. A view from afar stays as the game has set it: it glides on, or cuts to where he is now. If one of the two ends lies on the floor all would turn over:
   * eyes do so and right themselves in half a second, a view from behind looks on from where there is room. turned: radians by which that has turned him.
   */
  through(gate: Gate, turned = 0) {
    this.unbend(); const { three: cam, target: T } = this, a = gate.front, b = gate.other.front, flat = gate.flat || gate.other.flat; if (!this.goesAlong) { if (gate.at.distanceTo(gate.other.at) > 2 * this.distance) this.fresh = true; return }
    for (const v of [this.aim, this.seat]) gate.place(v); gate.way(this.lead); const high = gate.at.dot(this.cu); gate.way(this.cu); gate.way(this.cf); this.rise += gate.other.at.dot(this.cu) - high; if (this.mode === 'chase') { gate.place(cam.position); gate.turn(cam.quaternion); return }
    if (!flat) { const turn = wrapAngle(yawOf(-b.x, -b.z) - yawOf(a.x, a.z)); this.yaw = wrapAngle(this.yaw + turn); if (this.kept) { this.kept.yaw = wrapAngle(this.kept.yaw + turn); this.kept.to += turn /* the way he meant leads on on the other side */ } this.behind.through(gate, turn); gate.place(cam.position); gate.turn(cam.quaternion); if (this.from) { gate.place(this.from.p); gate.place(this.from.at); gate.turn(this.from.q) } this.level += gate.other.at.y - gate.at.y; return }
    this.kept = undefined; this.fresh = true; if (this.mode === 'third' && T instanceof Entity) { const ahead = wrapAngle(this.yaw + turned); this.from = undefined; this.behind.emerges(T, b); this.keeps(); this.kept!.yaw = ahead /* where the stick was held ahead it still means that */; return }
    const p = gate.place(cam.position).clone(), q = gate.turn(cam.quaternion).clone(); [this.yaw, this.pitch] = gate.look(this.yaw, this.pitch); this.rights = 1.2; this.from = { p, q, t: 0, s: 0.55, at: this.aim.clone(), fov: cam.fov }
  }
  /** Seconds for which eyes that have come out steeply go on turning ahead by themselves. Whoever looks about himself has them back at once. */ private rights = 0
  /** @internal Does it go wherever its hero goes, and turn with him? */ get goesAlong() { return this.mode === 'third' || this.mode === 'first' || this.mode === 'chase' }
  /** @internal Where the eye is while its picture is drawn, if there is an opening between it and its hero: it looks at him through that. */ private bent?: { p: Vector3; q: Quaternion; near: number }; /** @internal Takes places round its hero to where it sees them. */ readonly image = new Matrix4(); /** @internal Metres from there to the next opening right before it: hands must not reach into that. */ free = Infinity; /** @internal His eyes are still before the opening through which the rest of him has gone. */ apart = false
  bend(p: Vector3, q: Quaternion, near: number) { const { three: c } = this; this.bent ??= { p: c.position.clone(), q: c.quaternion.clone(), near: c.near }; c.position.copy(p); c.quaternion.copy(q); if (c.near !== near) { c.near = near; c.updateProjectionMatrix() } c.updateMatrixWorld() }
  /** @internal */ unbend() { const { bent: b, three: c } = this; if (!b) return; this.bent = undefined; this.image.identity(); this.free = Infinity; c.position.copy(b.p); c.quaternion.copy(b.q); c.near = b.near; c.updateProjectionMatrix(); c.updateMatrixWorld() }
  /** @internal Films from outside instead of the game's own view, as the clips of attract mode do: places the camera and what it looks at on every frame, and gives its degrees. */ director?: (cam: PerspectiveCamera, aim: Vector3, dt: number) => number
  /** Is a cutscene shot running? */
  get inShot() { return !!this.film || !!this.director || !!this.from?.way }
  constructor(readonly g: Game) { this.three.position.set(0, 6, -12); this.three.lookAt(0, 0, 0) }

  /** Follows an entity (or several, or a place) in one of the camera modes. */
  follow(target: Entity | Entity[] | Place, o: CameraOptions | CameraMode = {}) {
    this.unbend()
    const opt = check(typeof o === 'string' ? { mode: o } : o, 'CameraOptions', 'g.camera.follow')
    if (!target) fail('g.camera.follow() was given nothing to follow.', 'Pass an entity, a list of entities or a place: g.camera.follow(hero, "third").')
    const mode = opt.mode ?? (Array.isArray(target) && target[0] instanceof Entity ? 'group' : 'third')
    if (!DEFAULTS[mode]) fail(`g.camera.follow(): there is no mode "${mode}".`, suggest(mode, Object.keys(DEFAULTS)))
    const same = this.mode === mode && this.target === target, was = this.mode, cam = this.three
    this.mode = mode; this.o = opt; this.target = target instanceof Entity || (Array.isArray(target) && target[0] instanceof Entity) ? target as any : toVec(target as Place, new Vector3(), (x, z) => this.g.groundAt(x, z))
    if (mode === 'rail') this.lay(opt.path); else this.track = undefined
    const high = target instanceof Entity ? (target as any).height as number | undefined : undefined, see = opt.tall ?? (opt.distance === undefined && high ? VIEW[mode]?.(clamp(high, 0.4, 6)) : undefined); this.fits = see !== undefined && !!VIEW[mode]
    if (opt.tall !== undefined && (!VIEW[mode] || opt.distance !== undefined || !(opt.tall > 0))) { warn(`g.camera.follow(): tall ${!(opt.tall > 0) ? `cannot be ${opt.tall}` : VIEW[mode] ? 'and distance say the same thing' : `does nothing in mode '${mode}'`}.`, VIEW[mode] ? 'Give tall alone: metres of the world from the top of the picture to its bottom, such as 10.' : "It is for 'side', 'iso' and 'top'. Use distance."); if (!(opt.tall > 0)) this.fits = false }
    this.distance = this.fits ? see! / 2 / Math.tan((opt.fov ?? DEFAULTS[mode].fov) * Math.PI / 360) : opt.distance ?? DEFAULTS[mode].distance; if (!same) this.dolly = 1
    // From one way of looking to another it glides, unless there was nothing to look at before.
    if (!same && was !== 'free' && !this.fresh && (opt.blend ?? 0.7) > 0 && !this.film) this.from = { p: cam.position.clone(), q: cam.quaternion.clone(), t: 0, s: opt.blend ?? 0.7, at: this.aim.clone(), fov: cam.fov }
    if (!same) { this.pitch = opt.pitch ?? DEFAULTS[mode].pitch + (mode === 'group' && cam.aspect < 1 ? 0.28 : 0); this.yaw = opt.yaw ?? (mode === 'iso' ? Math.PI * 0.75 : mode === 'side' ? (target as any).skills?.plane === 'z' ? Math.PI / 2 : Math.PI : target instanceof Entity && (mode === 'third' || mode === 'first' || mode === 'chase') ? target.yaw : 0); this.fresh = true }
    return this
  }
  /** @internal How often the game has placed the view itself, and whether a test holds it. */ looks = 0; held = false; /** @internal How the game is played while a test looks from somewhere else: a hero seen in third person moves as one then too. */ plays?: CameraMode
  /** Stands somewhere and looks at something. It stays there until you follow or look again. */
  look(from: Place, at: Place, fov = 50) {
    this.unbend()
    if (this.held) return this; this.looks++; this.mode = 'free'; this.target = undefined; this.film = undefined; if (this.from?.way) this.from = undefined; const gr = (x: number, z: number) => this.g.groundAt(x, z)
    this.three.position.copy(toVec(from, _a, gr, 'camera from')); this.aim.copy(toVec(at, _b, gr, 'camera at')); this.three.lookAt(this.aim); this.three.fov = fov; this.focus = _a.distanceTo(_b); this.syncAngles(); return this
  }
  /** A moving shot for cutscenes: glides from one view to another. Await it; the old camera comes back after. */
  shot(from: Place, to: Place, lookFrom: Place, lookTo: Place = lookFrom, seconds = 3): Promise<void> {
    const f: NonNullable<CameraRig['film']> = this.film = { start: this.g.time, dur: Math.max(0.01, seconds), a: toVec(from, new Vector3(), (x, z) => this.g.groundAt(x, z)), b: toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z)), la: lookFrom, lb: lookTo }; this.blind(f.a, lookFrom, 'starts'); if (f.b.distanceToSquared(f.a) > 0.04) this.blind(f.b, lookTo, 'ends')
    return this.filmed(f, seconds)
  }
  private filmed(f: NonNullable<CameraRig['film']>, seconds: number): Promise<void> {
    return this.g.wait(seconds).then(() => { // The next shot may follow at once; if none does, the old camera comes back.
      this.g.after(0.05, () => { if (this.film === f) { this.film = undefined; this.fresh = true } }) })
  }
  /** Says so when a shot stands inside something solid or looks at a wall. */
  private blind(from: Vector3, look: Place, when: string) {
    const P = this.g.physics; if (!P?.world) return; const e = look instanceof Entity ? look : undefined, to = toVec(look, _c, (x, z) => this.g.groundAt(x, z)); if (e) to.y += ((e as any).height ?? 1) * 0.7
    const still = (x?: Entity) => !!x && x !== e && !x.actor && x.body?.kind === 'static', inside = P.overlap([from.x, from.y, from.z], 0.05).find(still), d = _b.copy(to).sub(from), far = d.length(), at = `(${from.toArray().map((n) => +n.toFixed(1)).join(', ')})`, fix = 'Move it, or let the camera find a free place by itself: await g.camera.portrait(boss).'
    if (inside) { warn(`g.camera.shot() ${when} at ${at}, inside ${inside.name || inside.label}.`, fix); return }
    const hit = far > 1 ? P.ray(from, d.divideScalar(far), { max: far - 0.6 }) : undefined; if (hit && still(hit.entity) && !(from.distanceTo(hit.point) > 1 && new Box3().setFromObject(hit.entity!.object).expandByScalar(0.5).containsPoint(to)) /* it is what the shot looks at */) warn(`g.camera.shot() ${when} at ${at}, where ${hit.entity!.name || hit.entity!.label} hides what it looks at.`, fix)
  }
  /** Films somebody's face, or a whole boss, from a free place in front of it: await g.camera.portrait(boss, { seconds: 3 }). Finds an angle without walls or a ceiling between and moves in slowly; the old camera comes back after. */
  portrait(e: Entity, o: CameraPortraitOptions = {}): Promise<void> {
    if (!(e instanceof Entity)) fail('g.camera.portrait() needs an entity.', 'Example: await g.camera.portrait(boss, { seconds: 3 }).'); check(o, 'CameraPortraitOptions', 'g.camera.portrait')
    const x = e as any, H = Math.max(0.3, x.height ?? 1.6), wide = (x.radius ?? 0.4) * 2.6, face = (o.of ?? (H > 2.4 ? 'body' : 'face')) === 'face', up = face ? Math.min(H * 0.92, x.eye ?? H * 0.88) - H * 0.03 : H * 0.54, see = face ? Math.max(H * 0.6, wide * 0.95) : Math.max(H * 1.3, wide / Math.min(1.4, this.three.aspect)), foot = e.pos.y - (e._legs?.foot ?? 0), at = new Vector3(e.pos.x, foot + up, e.pos.z)
    const roof = (this.g as any).roofAt?.(e.pos) ?? Infinity, sides = o.side === 0 ? [0, 0.35, -0.35] : o.side ? [0.5 * Math.sign(o.side), 0.8 * Math.sign(o.side), 0.25 * Math.sign(o.side)] : [0.4, -0.4, 0.2, -0.2, 0.75, -0.75, 0, 1.2, -1.2]
    let best: { a: number; p: number; d: number } | undefined, room = 0; const D = see / 2 / Math.tan(17 * Math.PI / 180) + (x.radius ?? 0.4) * 0.6, dir = (a: number, p: number, v: Vector3) => v.set(Math.sin(e.yaw - a) * Math.cos(p), Math.sin(p), Math.cos(e.yaw - a) * Math.cos(p))
    look: for (const p of [face ? 0.04 : -0.12, 0.16, 0.32]) for (const a of sides) {
      const v = dir(a, p, _b), most = D * 1.15, hit = this.g.physics.sweep(at, v, 0.22, { max: most, ignore: e, tag: '\u0000none' }); let free = hit ? hit.dist : most; if (v.y > 0.01) free = Math.min(free, (roof - 0.35 - at.y) / v.y); if (v.y < -0.01) free = Math.min(free, (at.y - foot - 0.3) / -v.y)
      if (free > room + 0.2) { room = free; best = { a, p, d: Math.min(D, free / 1.15) } } if (free >= most - 0.05) break look
    }
    const q = best ?? { a: 0, p: 0.1, d: D }, d = Math.max(0.5, q.d), from = dir(q.a + 0.12 * Math.sign(q.a || 1), q.p, new Vector3()).multiplyScalar(d * 1.12).add(at), to = dir(q.a, q.p, new Vector3()).multiplyScalar(d * 0.94).add(at), seconds = o.seconds ?? 3
    this.film = { start: this.g.time, dur: Math.max(0.01, seconds), a: from, b: to, la: e, lb: e, up, fov: Math.min(75, 2 * Math.atan(see / 2 / d) * 180 / Math.PI), on: e, x: e.drawnAt.x, z: e.drawnAt.z }; this.three.fov = this.film.fov!; this.g.render.pipeline.cut(); return this.filmed(this.film, seconds)
  }
  /** The opening flight of a level: flies in along these places, from the first on, and passes into its own view of whom it follows without a cut. One plays meanwhile: whoever presses anything is there at once. */
  arrive(path: readonly Place[], o: CameraArriveOptions = {}): Promise<void> {
    check(o, 'CameraArriveOptions', 'g.camera.arrive'); if (!Array.isArray(path) || path.length < 2) fail('g.camera.arrive() needs two places or more: where the flight begins, and what it passes.', 'Example: g.camera.arrive([[40, 20, -30], [10, 9, -20]], { look: tower }).')
    const { g } = this, cam = this.three, gr = (x: number, z: number) => g.groundAt(x, z), f: NonNullable<CameraRig['from']> = this.from = { p: new Vector3(), q: new Quaternion(), t: 0, s: Math.max(0.5, o.seconds ?? 3), at: new Vector3(), fov: cam.fov, look: o.look, way: new CatmullRomCurve3(path.map((p) => toVec(p, new Vector3(), gr, 'g.camera.arrive path')), false, 'centripetal') }
    const off = g.update(() => { if (this.from === f && f.t > 0.2 && g.players.some((p) => !p.bot && (p.input._any() || Math.hypot(p.input.move.x, p.input.move.y) > 0.3))) this.from = { p: cam.position.clone(), q: cam.quaternion.clone(), t: 0, s: 0.6, at: this.aim.clone(), fov: cam.fov } })
    return g.until(() => this.from !== f).then(off)
  }
  /** Shakes the view: 0.2 a step, 0.5 a hit, 1 an explosion. */
  shake(amount = 0.5) { this.trauma = Math.min(1.2, this.trauma + amount * (this.g.save.$shake ?? 1)) }
  /** Knocks the view up by some radians, as recoil does. It settles by itself. */
  kick(up = 0.02, side = 0) { this.kickP += up; this.yaw += side }
  /** Widens the view for a moment. */
  punch(degrees = 6) { this.punchFov = Math.max(this.punchFov, degrees) }
  /** Jumps to the right place at once, without gliding. */
  cut() { this.fresh = true; this.from = this.kept = undefined; this.g.render.pipeline.cut() }
  /**
   * Changes the view while its target is in a part of the level: g.camera.hint({ at: [40, 3, 0], r: 8, look: boss, distance: 20 }). It glides there and back.
   * Gives back a function that takes the hint away.
   */
  hint(o: CameraHintOptions): () => void {
    check(o, 'CameraHintOptions', 'g.camera.hint'); if (!o.r && !o.size) fail('g.camera.hint() needs the size of the place.', 'Give r, a radius, or size: [width, height, depth].')
    const h: Hint = { o, at: toVec(o.at, new Vector3(), (x, z) => this.g.groundAt(x, z), 'g.camera.hint at'), gone: false }; this.hints.push(h); return () => { h.gone = true; const i = this.hints.indexOf(h); if (i >= 0) this.hints.splice(i, 1) }
  }
  private lay(path?: Place[]) {
    if (!Array.isArray(path) || path.length < 2) fail("g.camera.follow(): mode 'rail' needs a path of at least two places.", "Give the line the hero walks along: { mode: 'rail', path: [[0, 0], [0, 40], [30, 60]] }.")
    const c = new CatmullRomCurve3(path!.map((p) => toVec(p, new Vector3(), (x, z) => this.g.groundAt(x, z), 'camera path')), false, 'centripetal'), length = c.getLength(); if (!(length > 0.5)) fail("g.camera.follow(): the path of mode 'rail' has no length.", 'Give places that lie apart, along the way the hero walks.'); const n = Math.max(2, Math.ceil(length / 0.5)); c.arcLengthDivisions = n * 2; c.updateArcLengths(); this.track = { points: Array.from({ length: n + 1 }, (_, i) => c.getPointAt(i / n)), step: length / n, length, s: -1 }
  }
  /** A place on the path; beyond its ends it goes on straight. */
  private onPath(s: number, out: Vector3) { const { points: p, step } = this.track!, n = p.length - 1, u = s / step, i = clamp(Math.floor(u), 0, n - 1); return out.copy(p[i]).lerp(_g.copy(p[i + 1]), u - i) }
  /** Keeps another entity in view with the target. Pass nothing to let go. */
  lock(e?: Entity) { this.locked = e }
  /** Turns the view by the player's look input (radians). Called by the input system. */
  turn(dx: number, dy: number) {
    if (this.t < this.wake) return // the mouse is still on its way from the button that began the game
    if (this.o.turn ?? DEFAULTS[this.mode].turn) {
      this.yaw = wrapAngle(this.yaw - dx); if (this.kept && dx) { this.kept.yaw -= dx; this.kept.back = false } const lim = this.o.pitchLimits ?? (this.mode === 'first' ? [-1.45, 1.45] : [-0.55, 1.3])
      this.pitch = clamp(this.pitch + dy, lim[0], lim[1]); if (dx || dy) this.idle = this.rights = 0
    }
  }
  /** Puts the view behind whom it follows, looking the way they go or look. In third person players do it with a click of the right stick, X, the middle mouse button or two quick taps where they look, as far as the game has nothing else for those. */
  recenter() { const T = this.target; if (this.mode === 'third' && T instanceof Entity && !this.locked) { this.behind.recenter(T); this.keeps() } }
  /** @internal From here on the view comes round faster than a thumb could follow: a stick that is held goes on meaning the same way in the world, or he would run in a curve, or turn about, that nobody asked for. */
  keeps() { this.kept ??= { yaw: this.yaw, way: NaN, was: NaN, to: NaN, flies: 0 } }
  /** How the view stood then, and where the stick was held; where it was a step ago, the way in the world that it meant, and for how many seconds it has been on its way to somewhere else. back: a place has turned it, and once that is left it looks there again. */ private kept?: { yaw: number; way: number; was: number; to: number; flies: number; back?: boolean }
  /**
   * @internal The stick of whoever plays, to the right and ahead. As long as it is held where it was when the view began to come round, it means what it meant then. The further he moves it from there, the more it means what
   * he sees, and at a right angle all of it: so nothing leaps, left is left all the time, and down has come to be ahead. A thumb that is thrown round the rim is on its way: until it is there he goes on as he did.
   */
  meant(m: { x: number; y: number }) {
    const k = this.kept; if (!k) return; const l = Math.hypot(m.x, m.y), a = Math.atan2(m.x, m.y); if (l < 0.3) { this.kept = undefined; return } if (k.way !== k.way) k.way = k.was = a
    const flies = Math.abs(angleTo(k.was, a)) > 5 * STEP && k.flies < 0.3 && k.to === k.to; k.was = a; k.flies = flies ? k.flies + STEP : 0; if (!flies && Math.abs(angleTo(k.way, a)) >= RIM) { this.kept = undefined; return }
    if (!flies) k.to = this.yaw - this.reads(a); const b = this.yaw - k.to; m.x = Math.sin(b) * l; m.y = Math.cos(b) * l
  }
  /** @internal What a stick at such an angle, in radians to the right of straight ahead, means in the view as it is now. */
  reads(a: number) {
    const k = this.kept, off = k ? angleTo(k.way, a) : RIM; if (!k || !(Math.abs(off) < RIM)) return a
    // Of the two ways round the shorter one.
    const side = off < 0 ? -1 : 1, by = angleTo(k.yaw, this.yaw), about = by - Math.sign(by) * 2 * Math.PI; return a + (Math.abs(RIM - side * about) < Math.abs(RIM - side * by) ? about : by) * (1 - Math.abs(off) / RIM)
  }
  /** Turns the view for whoever plays by and by, at such a rate. */
  private leads(to: number, rate: number, dt: number) { const off = angleTo(this.yaw, to); if (Math.abs(off) > 0.01) this.keeps(); this.yaw = wrapAngle(this.yaw + off * (1 - Math.exp(-rate * dt))) }
  /** Slides a view that looks at a place (not at an entity) across the ground, in metres. The input system does this when pan is on. */
  pan(dx: number, dz: number) {
    const t = this.target, b = this.o.bounds; if (!(t instanceof Vector3)) return
    const x = b ? clamp(t.x + dx, b[0], b[2]) : t.x + dx, z = b ? clamp(t.z + dz, b[1], b[3]) : t.z + dz
    this.aim.x += x - t.x; this.aim.z += z - t.z; t.x = x; t.z = z
  }
  /** Zooms by a factor, within the zoom limits. */
  zoom(by: number) { const z = this.o.zoom; if (z) this.distance = clamp(this.distance * by, z[0], z[1]) }
  /** Flat direction the camera looks along. */
  get forward() { return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }
  /** Metres that eyes in first person are lower than when he stands. */ private sunk = 0
  /** How far whoever stands before these eyes is drawn from where he is. */ private readonly pushed = new WeakMap<object, number>()
  /** Eyes stay inside the head they belong to: a step to the side or a quick turn never carries them into a wall, a shelf or a door frame, and whoever comes too close is drawn a little further off. */
  private clear(e: Entity, dt: number) {
    const cam = this.three.position, p = _h.copy(e.drawnAt); p.y = cam.y; _k.copy(cam).sub(p); const off = _k.length()
    if (off > 0.01 && off < 2) { _k.divideScalar(off); const free = this.g.physics.room(p, _k, 0.16, off, e); if (free < off) cam.copy(p).addScaledVector(_k, free) }
    for (const o of this.g.entities as any[]) {
      if (!o.actor || o === e || !o.visible || o.parent || held(o, e)) continue; const at = o._ob.position, dx = at.x - cam.x, dz = at.z - cam.z, flat = Math.hypot(dx, dz), was = this.pushed.get(o) ?? 0; if (flat > 2.4 || flat < 0.05) { if (was) this.pushed.delete(o); continue }
      let head = heads.get(o); if (head === undefined) { head = null; o._ob.traverse((x: any) => { if (!head && x.isBone && /^(mixamorig:?)?head$/i.test(x.name)) head = x }); heads.set(o, head!) }
      if (head && o.pivot?.visible === false) head.updateWorldMatrix(true, false); const M = o._ob.matrixWorld.elements, H = head?.matrixWorld.elements, hx = H ? at.x + H[12] - M[12] : at.x, hz = H ? at.z + H[14] - M[14] : at.z, hy = H ? at.y + H[13] - M[13] : cam.y, ux = dx / flat, uz = dz / flat
      const along = (hx - cam.x) * ux + (hz - cam.z) * uz, aside = Math.hypot((hx - cam.x) - ux * along, (hz - cam.z) - uz * along, hy - cam.y), want = aside < 0.7 ? clamp(Math.sqrt(0.49 - aside * aside) - along, 0, 0.9) : 0, k = damp(was, want, want > was ? 22 : 6, dt)
      if (k < 0.004) { if (was) this.pushed.delete(o); continue } this.pushed.set(o, k); at.x += ux * k; at.z += uz * k; o._ob.updateMatrixWorld()
    }
  }
  /** @internal When a scene begins, eyes that were given no direction look where there is something to see: down the longest free view, at a lamp, at a door. Never at a wall close by. */
  opening() {
    if (this.mode === 'first' && !this.g.tool.hold) this.wake = this.t + 0.5
    const e = this.target; if (this.mode !== 'first' || !(e instanceof Entity) || !this.fresh || this.o.yaw !== undefined || e._turned || e.yaw !== 0) return
    const g = this.g, l = ((g as any)._levels?.() ?? []).find((x: any) => x.inside(e.pos)), y = e.pos.y + ((e as any).eye ?? 1.6), from: [number, number, number] = [e.pos.x, y, e.pos.z], within = g.physics.overlap([from[0], y, from[2]], 0.05), free = (a: number, max = 16) => g.physics.ray(from, [Math.sin(a), 0, Math.cos(a)], { max, ignore: [e, ...within] })?.dist ?? max
    if (!l && free(this.yaw) > 5) return
    const things: { a: number; d: number; k: number }[] = [], add = (x: number, z: number, k: number) => { const dx = x - e.pos.x, dz = z - e.pos.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz); if (d > 1.5 && d < 14 && free(a) > d - 0.8) things.push({ a, d, k }) }
    if (l) { for (const q of l.lamps) if (q.on && !q.backup && q.power > 0) add(q.pos.x, q.pos.z, q.always ? 0.1 : 0.3); for (const d of l.doors) add(d.pos.x, d.pos.z, 0.35) }
    let best = -9, yaw = this.yaw; for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16, d = free(a); let s = Math.min(d, 13) / 13 * 1.5 + (Math.min(free(a + 0.4), 8) + Math.min(free(a - 0.4), 8)) / 16 * 0.7 - (d < 3 ? 1 : 0), seen = 0
      for (const t of things) { const off = Math.abs(angleTo(a, t.a)); if (off < 0.6) seen += t.k * (1 - off / 0.8) } s += Math.min(1, seen); if (s > best + 1e-6) { best = s; yaw = a }
    }
    this.yaw = wrapAngle(yaw); this.pitch = this.o.pitch ?? 0.03
  }
  private wake = -1
  private syncAngles() { this.three.getWorldDirection(_c); this.yaw = Math.atan2(_c.x, _c.z); this.pitch = -Math.asin(clamp(_c.y, -1, 1)) }

  private readonly asked = { far: 1, tilt: 0, /** How much of the pitch is theirs, 0 to 1. */ firm: 0, swing: 0, fov: 0 }
  /** @internal Parts of the level may ask for another view while its target is there, at p: that moves what it aims at, and says how much further off, higher, further round and how wide it shall be. */
  asks(at: Vector3, p: Vector3, fov: number, dt: number) {
    const A = this.asked; A.far = 1; A.tilt = A.firm = A.swing = 0; A.fov = fov; this.led = false
    const first = this.g.render.rigs[0].hints, { heed } = this; for (const l of this.hints === first ? [first] : [first, this.hints]) for (const x of l) if (!heed.has(x)) heed.set(x, { k: 0, there: false }) // a place asks everybody who comes to it
    for (const [x, m] of heed) {
      // From behind somebody it holds until the eye has left the place as well: else that sinks into the wall over which it has just looked. It has left it once and for all, for without that view it may be inside again.
      const q = x.o, s = q.size, e = this.three.position, stays = m.there && !x.gone && this.mode === 'third' && !this.fresh && q.look === undefined && q.yaw === undefined && m.k > 0.5 && (s ? within(x, e) : Math.hypot(e.x - x.at.x, e.z - x.at.z) < q.r!)
      const inside = stays || (!x.gone && (s ? Math.abs(p.y - x.at.y) < s[1] / 2 && within(x, p) : p.distanceTo(x.at) < q.r!)), comes = inside && !m.there; m.k = this.fresh ? +inside : damp(m.k, +inside, 2.3, dt); const k = m.k * m.k * (3 - 2 * m.k); if (k < 0.001) { m.there = false; if (x.gone) heed.delete(x); continue } m.there = inside
      if (q.look !== undefined) { toVec(q.look, _k, (a, b) => this.g.groundAt(a, b)); if ((q.look as any).pos) _k.y += ((q.look as any).height ?? 1) * 0.5; at.lerp(_k, (q.share ?? 0.4) * k) } if (q.height) at.y += q.height * k; if (q.distance) A.far += (q.distance / Math.max(0.1, this.distance) - A.far) * k /* where two places overlap the later one counts */; if (q.pitch !== undefined) { A.tilt += (q.pitch - this.pitch - A.tilt) * k; A.firm = Math.max(A.firm, k) } if (q.fov) A.fov += (q.fov - A.fov) * k
      if (q.yaw === undefined) continue; const to = typeof q.yaw === 'number' ? q.yaw : q.yaw.reduce((a, b) => Math.abs(angleTo(this.yaw, b)) < Math.abs(angleTo(this.yaw, a)) ? b : a)
      // From behind somebody his own way of looking comes round, for the stick goes by that. Whoever runs through with the stick held has the old one back afterwards.
      if (this.mode !== 'third' || q.look !== undefined) A.swing += (angleTo(this.yaw, to) - A.swing) * k; else if (inside) { this.led = true; if (this.fresh) this.yaw = to; else if (this.idle > 0.8) { this.leads(to, 3.4 * k, dt); if (comes && this.kept) this.kept.back = true } }
    }
    if (!this.led && this.kept?.back) { this.leads(this.kept.yaw, 3.4, dt); if (Math.abs(angleTo(this.yaw, this.kept.yaw)) < 0.01) this.kept.back = false } return A
  }
  /** @internal */
  update(dt: number) {
    const cam = this.three, D = DEFAULTS[this.mode], o = this.o, lag = o.lag ?? D.lag
    const real = this.real = dt; if (this.g.paused) dt = 0 // or it would go on after somebody who stands still in the middle of a step: come round behind him, and nod with his head. Its own way it goes on: a menu of the game's may have sent it to another view
    this.t += dt; this.idle += dt
    let fov = o.fov ?? D.fov
    if (this.film) {
      const f = this.film, k0 = clamp((this.g.time + this.g.alpha / 60 - f.start) / f.dur), k = k0 * k0 * (3 - 2 * k0), look = (p: Place, v: Vector3) => { toVec((p as any)._ob ? (p as Entity).drawnAt : p, v, (x, z) => this.g.groundAt(x, z)); if ((p as any).height) v.y += f.up ?? (p as any).height * 0.7; return v }
      cam.position.lerpVectors(f.a, f.b, k); if (f.on) { cam.position.x += _at.copy(f.on.drawnAt).x - f.x!; cam.position.z += _at.z - f.z! } this.aim.lerpVectors(look(f.la, _a), look(f.lb, _b), k); cam.lookAt(this.aim); this.focus = cam.position.distanceTo(this.aim)
      this.finish(dt, f.fov ?? 42); return
    }
    if (this.director) { const wide = this.director(cam, this.aim, real); cam.lookAt(this.aim); this.focus = cam.position.distanceTo(this.aim); this.finish(real, wide); this.fresh = false; return }
    if (cam.near === 0.05 && this.mode !== 'first') cam.near = 0.1; if (this.mode === 'free') { this.finish(dt, cam.fov); return }
    if (this.mode === 'chase' && this.target instanceof Entity) { this.chase(dt, this.target as Entity & ChaseTarget, fov); return }
    // A craft with a view of its own places the eye itself, and says how much wider it wants to see.
    const own = this.target && !this.locked ? (this.target as any)._eye?.(this, dt, this.fresh) as number | false | undefined : undefined; if (typeof own === 'number') { if (this.kickP) cam.rotateX(this.kickP); this.finish(dt, fov + own); this.fresh = false; return }
    const T = this.target; let speed = 0
    if (this.mode === 'third' && T instanceof Entity) { fov = this.behind.frame(dt, T, o.height ?? ((T as any).eye ? (T as any).eye * 0.92 : D.height), D, fov); if (this.kickP) cam.rotateX(this.kickP); this.finish(dt, fov); this.fresh = false; return }
    const at = _a
    if (T instanceof Entity) { at.copy(T.drawnAt); speed = Math.hypot(T.vel.x, T.vel.z); if ((T as any).pivot && !T.parent) at.y += (T as any).mover?.lift ?? 0 }
    else if (Array.isArray(T)) {
      const alive = T.filter((e) => e.alive), want = this.frame(alive.length ? alive : T, fov, at); this.near = this.fresh ? want : damp(this.near, want, want > this.near ? 4.5 : 1.8, dt)
    } else if (T) at.copy(T)
    // The point it aims at: eased, with height eased more, so steps and hops do not jolt the picture.
    const h = o.height ?? ((T as any)?.eye && this.mode !== 'top' && this.mode !== 'iso' && this.mode !== 'group' ? (T as any).eye * (this.mode === 'first' ? 1 : 0.92) : D.height)
    const leadLen = o.lead ?? D.lead, foot = at.y
    if (leadLen && T instanceof Entity) { const top = (T as any).speed ?? 5, k = Math.min(this.mode === 'side' ? 1.5 : 1, speed / Math.max(2, top)); this.lead.lerp(_b.copy(T.vel).setY(0).normalize().multiplyScalar(speed > 0.3 ? Math.min(leadLen * k, this.mode === 'side' ? 0.36 * this.distance * Math.tan(cam.fov * Math.PI / 360) * cam.aspect : Infinity) : 0), 1 - Math.exp(-(this.mode === 'side' ? speed > 0.3 ? 1.9 : 0.8 : 2.5) * dt)); if (this.fresh) this.lead.set(0, 0, 0); at.add(this.lead) }
    if (this.mode === 'rail' && this.track) { this.ride(dt, at, h, T instanceof Entity ? speed : 0, lag, fov); return }
    // Seen from the side, small jumps leave the picture alone: it rises when the hero has landed higher up, and at once only when he leaves its middle.
    if (this.mode === 'side' && T instanceof Entity) {
      const on = (T as any).grounded !== false || ['climb', 'rope', 'hang', 'rail', 'zip', 'hook', 'swing'].includes((T as any).doing), up = o.slack ?? 1.9, d = foot - this.level; if (this.fresh || Math.abs(d) > 14) this.level = foot
      else if (on) this.level += d * (1 - Math.exp(-4.2 * dt)); else if (d > up) this.level += (d - up) * (1 - Math.exp(-9 * dt)); else if (d < -0.4) this.level += (d + 0.4) * (1 - Math.exp(-10 * dt))
      this.look1 = damp(this.look1, !on && T.vel.y < -9 ? clamp((T.vel.y + 9) * 0.16, -2.4, 0) : 0, 3, dt); at.y = this.level + this.look1
    }
    if (this.mode !== 'group') at.y += h; else at.y += o.height ?? 0
    if (this.mode === 'first') { const down = o.height === undefined ? (T as any)?._sunk ?? 0 : 0; this.sunk = this.fresh ? down : damp(this.sunk, down, 9, dt); at.y -= this.sunk } // with him to the ground, onto a chair, into a crouch
    const A = this.asks(at, T instanceof Entity ? _at.copy(T.drawnAt) : at, fov, dt), far = A.far * (cam.aspect < 1 ? this.mode === 'side' ? 1.2 : 1 : this.fits && this.g.render.height < 500 ? 0.82 : 1); fov = A.fov
    if (this.fresh) this.aim.copy(at)
    else { const k = 1 - Math.exp(-lag * dt); this.aim.x += (at.x - this.aim.x) * k; this.aim.z += (at.z - this.aim.z) * k; this.aim.y = damp(this.aim.y, at.y, this.mode === 'first' ? 30 : this.mode === 'side' ? 14 : 7 + 8 * clamp(Math.abs(at.y - this.aim.y) - 0.8), dt) }
    if (o.bounds && this.mode === 'side') { const b = o.bounds, z = Math.abs(Math.cos(this.yaw)) > 0.7 ? 'x' : 'z', hh = Math.tan(fov * Math.PI / 360) * this.distance * far, hw = hh * cam.aspect, fit = (v: number, a: number, c: number, r: number) => c - a < 2 * r ? (a + c) / 2 : clamp(v, a + r, c - r); this.aim[z] = fit(this.aim[z], b[0], b[2], hw); this.aim.y = fit(this.aim.y, b[1], b[3], hh) }
    else if (o.bounds) { this.aim.x = clamp(this.aim.x, o.bounds[0], o.bounds[2]); this.aim.z = clamp(this.aim.z, o.bounds[1], o.bounds[3]) }

    if (this.mode === 'first') {
      const e = T as Entity; cam.position.copy(this.aim); this.focus = 12
      if (this.rights > 0) { this.rights -= dt; if (!(T as { player?: { input: { isForced: boolean } } }).player?.input.isForced) this.pitch = damp(this.pitch, clamp(this.pitch, -LEVEL, LEVEL), 5, dt) }
      if (e instanceof Entity) { if (cam.near === 0.1) cam.near = 0.05; const ground = (e as any).grounded ? 1 : 0; this.bob += dt * (4 + speed * 1.55) * ground; const a = Math.min(1, speed / 5) * ground; cam.position.y += Math.sin(this.bob * 2) * 0.028 * a; cam.position.x += Math.cos(this.bob) * 0.02 * a * Math.cos(this.yaw); cam.position.z -= Math.cos(this.bob) * 0.02 * a * Math.sin(this.yaw); this.clear(e, dt) }
      cam.quaternion.setFromEuler(_e.set(-(this.pitch - this.kickP), this.yaw + Math.PI, 0, 'YXZ')); this.finish(dt, fov); this.fresh = false; return
    }
    if (this.mode === 'fixed') { cam.lookAt(this.aim); this.focus = cam.position.distanceTo(this.aim); this.finish(dt, fov); this.fresh = false; return }
    if (this.mode === 'orbit') this.yaw += (o.spin ?? 0.12) * real
    const rise = Math.min(1.45, this.pitch + A.tilt), way = this.yaw + A.swing, dir = _d.set(-Math.sin(way) * Math.cos(rise), Math.sin(rise), -Math.cos(way) * Math.cos(rise)), side = o.shoulder ?? 0; let dist = (this.mode === 'group' ? this.near : this.distance) * far
    if (side) this.seat.set(-Math.cos(this.yaw) * side, 0, Math.sin(this.yaw) * side).add(this.aim); else this.seat.copy(this.aim)
    if (o.collide ?? D.collide) {
      const P = this.g.physics, hero = T instanceof Entity ? T : undefined, room = P.room(this.seat, dir, Math.min(0.18, ((T as any)?.radius ?? 0.4) * 0.8), dist, hero), want = Math.max(0.12, room - (room < dist ? 0.05 : 0)) / dist
      this.dolly = this.fresh ? want : damp(this.dolly, want, want < this.dolly ? 14 : 2.2, dt)
      // Smoothly, but never by way of the inside of a wall.
      if (want < this.dolly && P.overlap(_c.copy(this.seat).addScaledVector(dir, dist * this.dolly), 0.12).some((e) => e !== hero && e.body?.kind !== 'dynamic' && !(e as any).mover)) this.dolly = want
      dist *= this.dolly
    }
    cam.position.copy(this.seat).addScaledVector(dir, dist)
    // Too close to a wall behind it: look past the character instead of into its head.
    const body = (T as any)?.model; if (body && this.mode !== 'group') body.visible = dist > ((T as any).radius ?? 0.4) + 0.42
    overLand(this.g, cam.position, this.seat); cam.lookAt(this.seat); if (this.kickP) cam.rotateX(this.kickP)
    this.focus = dist; this.finish(dt, fov); this.fresh = false
  }
  // What several fight on: a platform, a ring, a deck.
  private stage?: Entity; private stageT = 0; private ring = new Vector4(); private deck = 0; private round_ = false; /** Metres to the farthest thing that matters in a view of several. */ private deep = 0
  private look4 = new Vector4()
  /** The closest view that holds all of them, with air around them and room for what the display shows at the top and the bottom; and all of what they stand on when they are spread over it. Puts what it aims at into at and returns the distance. */
  private frame(list: Entity[], fov: number, at: Vector3): number {
    const cam = this.three, tall = cam.aspect < 1 ? Math.min(1.45, 1 + (1 - cam.aspect) * 0.75) : 1, ty = Math.tan(Math.min(105, fov * tall) * Math.PI / 360), tx = ty * cam.aspect * 0.93, up = ty * 0.78, down = ty * (cam.aspect < 1 ? 0.6 : 0.8), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), W = this.look4
    // Camera axes: right, up, forward. Each point pushes the four sides of the picture outwards.
    const o = _first.copy(list[0].drawnAt); W.set(-1e9, 1e9, -1e9, 1e9); let far = 0, H = 0; const push = (x: number, y: number, z: number) => { x -= o.x; y -= o.y; z -= o.z; const r = -cy * x + sy * z, f0 = sy * x + cy * z, u = y * cp + f0 * sp, f = f0 * cp - y * sp; W.x = Math.max(W.x, r - f * tx); W.y = Math.min(W.y, r + f * tx); W.z = Math.max(W.z, u - f * up); W.w = Math.min(W.w, u + f * down); far = Math.max(far, f) }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const e of list) { const p = _at.copy(e.drawnAt), h = (e as any).height ?? 1.4, r = ((e as any).radius ?? 0.4) + h * 0.6; H = Math.max(H, h); for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { push(p.x + a, p.y, p.z + b); push(p.x + a, p.y + h * 1.3, p.z + b) } x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z) }
    for (const p of this.also) for (const d of [-0.7, 0.7]) push(p.x, p.y + d, p.z)
    if (this.fresh || (this.stageT -= 1) <= 0) { this.stageT = 30; this.find(list) }
    const z = this.o.zoom, least = z?.[0] ?? this.o.distance ?? Math.max(5, 4.4 * H / 2 / ty), most = z?.[1] ?? 80, fit = () => Math.max((W.x - W.y) / 2 / tx, (W.z - W.w) / (up + down)), high = (D: number) => (W.z - D * up + W.w + D * down) / 2
    let D = clamp(fit(), least, most), r = (W.x + W.y) / 2, u = high(D); const R = this.ring
    if (this.stage?.alive && (x1 - x0 > R.z * 0.6 || z1 - z0 > R.w * 0.6)) { // all of the stage, as long as that does not make them small
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = this.round_ ? 1 : 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))); push(R.x + Math.sin(a) * R.z * k * 1.03, this.deck, R.y + Math.cos(a) * R.w * k * 1.03) }
      const all = clamp(fit(), least, most), to = Math.min(all, D * 1.16), k = all > D + 0.01 ? (to - D) / (all - D) : 1; r += ((W.x + W.y) / 2 - r) * k; u += (high(all) - u) * k; D = to
    } this.deep = far
    // The aim lies at depth 0 on the middle of the picture.
    at.set(o.x - cy * r + sy * sp * u, o.y + cp * u, o.z + sy * r + cy * sp * u); return D
  }
  private find(list: Entity[]) {
    const P = this.g.physics; this.stage = undefined; for (const e of list) { const p = _at.copy(e.drawnAt), on = P.ground(p.x, p.z, p.y + 0.4, e)?.entity; if (!on || on.actor || on.tags.has('level') || on === this.stage) continue
      _box.makeEmpty(); for (const c of on.body?.colliders ?? []) { const q: any = c.shape, t = c.translation(), r = c.rotation(), hx = q.halfExtents?.x ?? q.radius, hy = q.halfExtents?.y ?? q.halfHeight, hz = q.halfExtents?.z ?? q.radius, k = 1 - 2 * r.y * r.y, l = 2 * r.w * r.y; if (!(hx > 0 && hy > 0)) { _box.makeEmpty(); break } const ex = q.radius ? hx : Math.abs(hx * k) + Math.abs(hz * l), ez = q.radius ? hz : Math.abs(hx * l) + Math.abs(hz * k); _box.expandByPoint(_a.set(t.x - ex, t.y - hy, t.z - ez)).expandByPoint(_a.set(t.x + ex, t.y + hy, t.z + ez)) }
      if (_box.isEmpty()) _box.setFromObject(on._ob); if (_box.isEmpty()) continue; const w = _box.max.x - _box.min.x, d = _box.max.z - _box.min.z; if (!(w > 3 && d > 3 && Math.max(w, d) < 34)) continue; const shape = on.body?.colliders[0]?.shape as any; this.stage = on; this.ring.set((_box.min.x + _box.max.x) / 2, (_box.min.z + _box.max.z) / 2, w / 2, d / 2); this.deck = _box.max.y; this.round_ = shape?.radius > 0; return }
  }
  /** @internal Air that must stay clear: how far from the eye the play goes on. */
  get play() { const m = this.mode; return m === 'group' ? this.focus + this.deep + 3 : m === 'top' || m === 'iso' || m === 'side' || m === 'rail' ? this.focus * 1.25 + 4 : 0 }
  /** @internal Somebody stands between the eye and the hero, and where he is: how wide the large ones open to show him, in metres; below 0 all of them are small, and go as a whole. */ readonly gap = new Vector4()
  /** @internal From behind him leaves open only along the line to him: where he is, and how wide. */ readonly hole = new Vector4()
  private part(dt: number) {
    const T = this.target as any, on = (this.mode === 'third' || this.mode === 'chase') && T instanceof Entity && !this.film; let want = 0
    if (on) {
      const H: number = (T as any).height ?? 1.4, eye = this.three.position; T._ob.getWorldPosition(_a); _a.y += H * 0.62; this.gap.set(_a.x, _a.y, _a.z, this.gap.w); this.hole.set(_a.x, _a.y, _a.z, 0.25 + H * 0.55); const dx = _a.x - eye.x, dz = _a.z - eye.z, l = dx * dx + dz * dz
      if (l > 0.2) for (const e of this.g.entities as any[]) { if (!e.actor && !e._soft || e === T || e.parent === T || !e.alive || !e.visible) continue; const p = _at.copy(e.drawnAt), x = p.x - eye.x, z = p.z - eye.z, k = (x * dx + z * dz) / l, whole = e.actor && !(e.radius > 0.6 || e.height > 1.5 * H), r = whole ? 0.66 : (e.radius ?? 0.4) * 1.25 + 0.2; if (k < -r / 2 || k > 1 - 0.3 / Math.sqrt(l)) continue; const c = clamp(k), y = eye.y + (_a.y - eye.y) * c; if (y > p.y - 0.4 && y < p.y + (e.height ?? 1.6) + 0.2 && (x - dx * c) ** 2 + (z - dz * c) ** 2 < r * r) { if (e.skills?.by?.with(T)) continue /* he sits on his back, or in his arms */; if (whole) { want = -1; continue } want = H * 0.6; break } }
    }
    this.gap.w = this.fresh ? want : damp(this.gap.w, want, want ? 14 : 7, dt); if (Math.abs(this.gap.w) < 0.02) this.gap.w = 0; if (!on) this.hole.w = 0
  }
  /** Runs along a line with its target: behind it, or beside it. */
  private ride(dt: number, at: Vector3, h: number, speed: number, lag: number, fov: number) {
    const t = this.track!, cam = this.three, o = this.o, fresh = this.fresh, k = fresh ? 1 : 1 - Math.exp(-lag * dt), p = t.points; let best = Infinity, s = 0
    // The nearest place on the line, near where it was, so that lines that cross themselves do not confuse it.
    const a = fresh || t.s < 0 ? 0 : Math.max(0, Math.floor(t.s / t.step) - 24), z = fresh || t.s < 0 ? p.length - 1 : Math.min(p.length - 1, a + 48); for (let i = a; i < z; i++) { const u = _b.copy(p[i + 1]).sub(p[i]), l = u.lengthSq() || 1, f = clamp(_c.copy(at).sub(p[i]).dot(u) / l), d = _c.addScaledVector(u, -f).lengthSq(); if (d < best) { best = d; s = (i + f) * t.step } }
    // Beyond the ends it goes on straight.
    if (s < 0.01) s = Math.min(0, _c.copy(at).sub(p[0]).dot(_b.copy(p[1]).sub(p[0]).normalize())); else if (s > t.length - 0.01) s = t.length + Math.max(0, _c.copy(at).sub(p[p.length - 1]).dot(_b.copy(p[p.length - 1]).sub(p[p.length - 2]).normalize()))
    t.s = fresh || t.s < 0 ? s : t.s + (s - t.s) * k; const mid = this.onPath(t.s, new Vector3()), high = this.level = fresh ? at.y : damp(this.level, at.y, (this.target as any)?.grounded === false && Math.abs(at.y - this.level) < 1.9 ? 0.6 : 5, dt), side = o.from === 'left' ? 1 : o.from === 'right' ? -1 : 0, dist = this.distance
    if (side) { this.onPath(t.s + 1.5, _b); this.onPath(t.s - 1.5, _c); const along = _b.sub(_c).setY(0).normalize(), ahead = o.lead ?? 1.5; this.aim.copy(mid).setY(high + h * 0.55).addScaledVector(along, ahead); cam.position.copy(this.aim).add(_c.set(along.z * side, 0.14, -along.x * side).multiplyScalar(dist)) }
    else { this.onPath(t.s - dist, cam.position); cam.position.y += high - mid.y + h; this.onPath(t.s + (o.lead || dist * 0.75), this.aim); this.aim.y += high - mid.y + 0.7; _c.copy(at).sub(mid).setY(0); cam.position.addScaledVector(_c, 0.55); this.aim.addScaledVector(_c, 0.4) }
    cam.lookAt(this.aim); this.syncAngles(); this.focus = cam.position.distanceTo(at); void speed; this.finish(dt, fov); this.fresh = false
  }
  // The chase view keeps its own up and forward, so it can follow a road through hills and loops.
  private cu = new Vector3(0, 1, 0); private cf = new Vector3(0, 0, 1); private rise = 0; private stretch = 0; private wide = 0; private lean = 0
  /** Behind something fast: looks where it is going rather than where it points, tilts with the ground, drops back on a boost. */
  private chase(dt: number, T: Entity & ChaseTarget, fov: number) {
    const cam = this.three, o = this.o, D = DEFAULTS.chase, q = T._ob.quaternion, fresh = this.fresh, k = (rate: number) => fresh ? 1 : 1 - Math.exp(-rate * dt), quick = (o.lag ?? D.lag) / D.lag
    const nose = _a.set(0, 0, 1).applyQuaternion(q), up = _b.set(0, 1, 0).applyQuaternion(q), speed = T.vel.length(), flies = T.kind === 'plane' || T.kind === 'ship', back = !!T.lookBack, slow = T.spinning ? 0.15 : 1, air = !!T.airTime && T.airTime > 0.12
    if (flies) up.lerp(UP, 0.45 * (1 - nose.y ** 4)).normalize(); else if (up.y > 0.35) up.lerp(UP, 0.12).normalize()
    this.cu.lerp(up, k(air ? 1.6 : 5.5)).normalize()
    if (speed > 3 && T.vel.dot(nose) > 0) nose.lerp(_c.copy(T.vel).divideScalar(speed), (flies ? 0.25 : 0.62) * clamp((speed - 3) / 6))
    if (!flies) nose.addScaledVector(this.cu, -nose.dot(this.cu)); if (nose.lengthSq() < 1e-6) nose.copy(this.cf); nose.normalize()
    if (this.cf.dot(nose) < -0.98) this.cf.applyAxisAngle(this.cu, 0.1); this.cf.lerp(nose, k((flies ? 5 : 6.5) * quick * slow)); if (!flies) this.cf.addScaledVector(this.cu, -this.cf.dot(this.cu)); this.cf.normalize()
    const boost = T.boosting && T.boosting > 0 ? 1 : 0, rate = clamp((speed / Math.max(16, (T.tune?.speed ?? 43) * 1.02) - 0.25) / 0.75); this.stretch += (boost - this.stretch) * k(boost ? 7 : 2.4); this.wide += (rate - this.wide) * k(3)
    // Its height is followed softly, so hops, bumps and jumps are seen instead of felt.
    const at = _c.copy(T._ob.position), h = at.dot(this.cu); this.rise = fresh || Math.abs(h - this.rise) > 6 ? h : clamp(this.rise + (h - this.rise) * k(air ? 9 : 13), h - 0.7, h + 0.55); at.addScaledVector(this.cu, this.rise - h + (o.height ?? D.height))
    const pitch = (o.pitch ?? D.pitch) * (1 - this.wide * 0.16) + (air ? 0.05 : 0), dir = this.aim.copy(this.cf).multiplyScalar(back ? 1 : -1).multiplyScalar(Math.cos(pitch)).addScaledVector(this.cu, Math.sin(pitch)); let dist = this.distance * (1 + this.wide * 0.16 + this.stretch * 0.2)
    if (o.collide ?? D.collide) { const want = Math.max(0.35, this.g.physics.room(at, dir, 0.25, dist, T) / dist); this.dolly = want < this.dolly ? damp(this.dolly, want, 24, dt) : damp(this.dolly, want, 4, dt); dist *= this.dolly }
    cam.position.copy(at).addScaledVector(dir, dist); if (this.cu.y > 0.5) overLand(this.g, cam.position, at, 0.5)
    this.lean += (clamp((T.steer ?? 0) * (T.kind === 'bike' || T.kind === 'hover' ? 0.075 : 0.03) * clamp(speed / 14), -0.1, 0.1) - this.lean) * k(4)
    cam.up.copy(this.cu); cam.lookAt(this.seat.copy(at).addScaledVector(this.cf, back ? -1.5 : 1.5)); cam.up.copy(UP); cam.rotateZ(-this.lean)
    if (this.kickP) cam.rotateX(this.kickP); this.yaw = Math.atan2(this.cf.x, this.cf.z) + (back ? Math.PI : 0); this.pitch = pitch; this.focus = dist; this.aim.copy(at); this.finish(dt, fov + this.wide * 13 + this.stretch * 11); this.fresh = false
  }
  /** Shake, lean and field of view, shared by every mode. */
  private finish(dt: number, fov: number) {
    const cam = this.three, f = this.from; this.part(dt)
    if (f) { // gliding over from the view before, which goes along with what is looked at
      const { real } = this; f.t += real; const all = clamp(f.t / f.s), u = f.way ? clamp((all - 0.35) / 0.65) : all, k = u * u * u * (u * (u * 6 - 15) + 10)
      if (f.way) { f.way.getPointAt(all, f.p); cam.position.lerp(f.p, 1 - k); const l = f.look; l ? toVec(l instanceof Entity ? l.drawnAt : l, _g, (x, z) => this.g.groundAt(x, z)) : _g.copy(this.aim); f.q.setFromRotationMatrix(_m.lookAt(cam.position, _g, cam.up)); f.fov = fov }
      else { f.p.add(_g.copy(this.aim).sub(f.at).multiplyScalar(f.t > real * 1.5 ? 1 : 0)); f.at.copy(this.aim); cam.position.lerp(f.p, 1 - k) }
      cam.quaternion.slerp(f.q, 1 - k); fov = f.fov + (fov - f.fov) * k; cam.fov = fov; if (all >= 1) this.from = undefined
    }
    if (this.trauma > 0) { const k = this.trauma * this.trauma, t = this.t * 22; _e.set(noise2(t, 1.3) * 0.07 * k, noise2(t, 7.7) * 0.07 * k, noise2(t, 13.1) * 0.09 * k); cam.quaternion.multiply(_q.setFromEuler(_e)); cam.position.add(_c.set(noise2(t, 21) * 0.25 * k, noise2(t, 29) * 0.25 * k, 0).applyQuaternion(cam.quaternion)); this.trauma = Math.max(0, this.trauma - dt * 1.5) }
    if (this.roll) cam.rotateZ(this.roll)
    this.kickP = damp(this.kickP, 0, 9, dt); this.punchFov = damp(this.punchFov, 0, 5, dt)
    // Portrait screens see too little to the sides, so they get a taller view.
    const tall = this.mode === 'free' ? 1 : cam.aspect < 1 && this.mode !== 'first' ? Math.min(1.45, 1 + (1 - cam.aspect) * 0.75) : cam.aspect < 1 ? 1.12 : 1
    const want = Math.min(105, (fov + this.punchFov) * tall); if (Math.abs(cam.fov - want) > 0.01) cam.fov = this.fresh ? want : damp(cam.fov, want, 10, this.real)
  }
}
void fxRng
