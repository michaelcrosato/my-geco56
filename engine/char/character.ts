import { Nerves, makeStatue, type StatueOptions } from './nerves'
import { type Bone, Box3, Mesh, Object3D, Quaternion, Vector3, Frustum, Matrix4, Sphere, type SkinnedMesh } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Game, Plugin } from '../game'
import { Entity, standing, type EntityOptions, type Hurt } from '../core/entity'
import { check, closest, fail, warn } from '../core/errors'
import { angleTo, clamp, damp, dampAngle, smooth, toVec, yawOf, type Place, type Tint } from '../core/math'
import type { CameraMode, CameraOptions } from '../render/camera'
import type { MaterialLike } from '../render/materials'
import type { CameraRig } from '../render/camera'
import type { Player } from '../input/input'
import { GROUPS } from '../physics/physics'
import { Animator, rigFor, skinnedIn, type Action, type Baked, type Rig } from './anim'
import { Mover } from './controller'
import { hiddenBody, mergeSkinned, shadowBody, showHidden, recolor } from './merge'
import { Face } from './face'
import { madePose } from './poses'
import { plantFeet, type FootState } from './ik'
import { PRESSED, Skills, type HeroOptions } from './skills'
import { Veil } from './veil'
import { Perch } from './perch'
import { heldObject, isHeld, type Held, type HeldOptions } from './held'

export interface HoldOptions { /** In the right hand: a library model, one of your own from g.model, or a three.js object. */ right?: Held; /** In the left hand, such as a shield or a torch. */ left?: Held; /** On the back. */ back?: Held; /** On the head. */ head?: Held }
export interface CharacterOptions extends EntityOptions, HeroOptions {
  /** Control in the air, 0..1. Default 0.55. */
  air?: number
  /** Metres tall. Default is the model's own height: people 1.7 to 1.9 m, toys 1.6 to 1.9 with their hats. */
  tall?: number
  /** What to carry: a library model or one of your own for the right hand, or { right, left, back, head }. */
  hold?: Held | HoldOptions
  /** Recolours the whole body: a colour, a material name or options. */
  mat?: MaterialLike
  /** Tints clothes and skin towards a colour, keeping the texture. */
  color?: Tint
  /** Other colours for parts of the body: { top: '#336699', hair: 'black', skin: '#8a5a3a' }. ./geco find shows which parts a model has. */
  colors?: Record<string, Tint>
  /** Other moves in place of the usual ones: { idle: 'guard', run: 'sprint' }. */
  moves?: Record<string, string>
  /** Seconds the body stays after death. Default 4. */
  corpse?: number
  /** Metres per second a fall may reach without harm; faster falls hurt. Default never. */
  fallSafe?: number
}
export interface PlayOptions {
  /** 1 is as recorded. */
  speed?: number
  /** Repeat until stop() or another move. */
  loop?: boolean
  /** Only the upper body, so it can keep walking. true, or 0..1. */
  upper?: boolean | number
  /** Seconds to blend in and out. */
  fade?: number
  /** Stay in the last pose. */
  hold?: boolean
  /** Things to do at moments of the move, in seconds: [[0.3, () => hit()]]. */
  at?: [number, () => void][]
  /** Make the move last this many seconds. */
  seconds?: number
}
/** Fallbacks when a skeleton has no such move. */
const INSTEAD: Record<string, string[]> = {
  idle_alert: ['idle'], sprint: ['run'], run: ['walk'], walk: ['run'], back: ['walk', 'run'], strafe_left: ['walk', 'run'], strafe_right: ['walk', 'run'], crouch: ['idle'], crouch_walk: ['walk'], jump: ['fall', 'idle'], fall: ['jump', 'idle'], land: [], roll: ['dodge'], dodge: ['roll'], attack2: ['attack'], attack3: ['attack2', 'attack'], heavy: ['attack3', 'attack'], punch: ['attack'], punch2: ['punch', 'attack'], spin: ['heavy', 'attack'], stab: ['attack'], dash_attack: ['attack3', 'attack'], kick: ['punch', 'attack'],
  hit_big: ['hit'], knockdown: ['die'], die2: ['die'], stun: ['idle'], swim: ['walk'], swim_idle: ['idle'], climb: ['walk'], climb_idle: ['climb', 'idle'], ledge_hang: ['glide', 'climb_idle'], ledge_up: ['climb_up', 'jump'], rope_hang: ['glide', 'climb_idle'], zip_hang: ['rope_hang'], hook_fly: ['glide', 'fall'], swing_hang: ['rope_hang', 'glide'], wall_slide: ['climb_idle'], rail_stand: ['crouch'], pound: ['slide_loop'], pound_tuck: ['slide_loop'], pound_land: ['land'], glide: ['fall'], slide_loop: ['crouch', 'idle'], carry: ['walk'], push: ['walk'], cast_big: ['cast'], shoot: ['cast', 'attack'], rifle_shoot: ['shoot'], rifle_aim: ['aim'], bow_shoot: ['shoot'], throw: ['attack'], block: ['idle_alert', 'idle'], cheer: ['wave'], dance2: ['dance'], zombie_walk: ['walk'], zombie_idle: ['idle'], zombie_attack: ['attack'],
}
/** Finds the shared names among a model's own clip names. */
const OWN: [string, RegExp][] = [['idle', /idle|stand|breath/i], ['walk', /walk/i], ['run', /run|gallop|sprint|trot/i], ['jump', /jump/i], ['fall', /fall|air/i], ['attack', /attack|bite|punch|headbutt|slash|weapon/i], ['hit', /hit|hurt|damage|rec[ei]+ve/i], ['die', /death|die|dead/i], ['fly', /fly|flap/i], ['swim', /swim/i], ['dance', /dance/i], ['yes', /yes/i], ['no', /^no$/i], ['wave', /wave/i], ['cast', /cast|spell/i], ['roar', /roar|howl/i]]
const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion(), UP = new Vector3(0, 1, 0), _f = new Frustum(), _m = new Matrix4(), _s = new Sphere()

const reaches = new Map<string, number>(), slim = (r: Rig) => r.id === 'universal' // from the wrist to the middle of the hand
/** What it looks like while it does something special. */
export const POSES: Record<string, string> = { wall: 'wall_slide', hang: 'ledge_hang', pull: 'jump', climb: 'climb', rope: 'climb', rail: 'rail_stand', zip: 'rope_hang', hook: 'hook_fly', swing: 'swing_hang', glide: 'glide', pound: 'pound', slide: 'slide_loop' }

/** Somebody with a skeleton: walks, runs, jumps, fights, talks. */
export class Character extends Entity {
  override actor = true
  /** Metres tall, and the height of the eyes. */
  readonly height: number; eye: number; readonly radius: number
  speed: number; walkSpeed: number; sprintSpeed: number; jumpHeight: number; jumps: number; airControl: number; turnRate: number; strafe: boolean
  readonly mover: Mover
  readonly anim: Animator; readonly rig: Rig
  /** Who steers it. */ player?: Player
  /** Set false to stop the engine from steering it by the player's sticks. */ steers = true
  /** Seconds it cannot walk, during attacks and rolls. */ rooted = 0
  crouching = false; blocking = false
  /** Multiplies its speed, for mud, haste or heavy loads. */ pace = 1
  /** Entity or place its head turns to. */ watching?: Place
  private resting = 'idle'
  /** Move used when standing still, such as 'guard' or 'sit_idle'. */ get rest(): string { return this.resting }
  set rest(move: string) { if (move === this.resting) return; this.resting = move; if (!this.can(move)) warn(...this.lacks(move, `rest = '${move}'`)) }
  modelName: string
  /** @internal */ pivot = new Object3D(); model: Object3D
  /** Seconds it keeps sliding after a push. */ private slip = 0
  /** @internal */ readonly wish = new Vector3(); /** Its moves of platform games. Switch them on and off while playing: hero.skills.glide = true. */ readonly skills: Skills; /** @internal */ readonly _reach: number; readonly _strap?: number;
  private run = true; private jumpsLeft = 0; private lastGround = 0; private rising = false; private mix = new Map<string, number>(); private lean = 0; private pitch = 0; private squash = 0; private behind = 0; private ropeUp = new Vector3(0, 1, 0); private lookQ = { yaw: 0, pitch: 0 }; private far = 0; private clipOf = new Map<string, Baked | null>(); private held = new Map<string, Object3D>(); private vyMax = 0; private stepT = 0; private opts: CharacterOptions; private burst?: { v: Vector3; t: number; total: number; drag: number }

  constructor(g: Game, model: string, o: CharacterOptions) {
    super(g, standing(o), new Object3D())
    this.opts = o; this.modelName = model; const md = g.assets.model(model, 'g.character')
    this.model = cloneSkinned(md.root); this.pivot.add(this.model); this._ob.add(this.pivot)
    const own = md.meta.tall ?? md.meta.size?.[1] ?? new Box3().setFromObject(this.model).getSize(new Vector3()).y, fam = md.meta.rig, k = o.tall ? o.tall / own : (fam && (g.assets.manifest[`data:rig/${fam}`] as any)?.fit) || 1 // toys are made for a world of their own, a third larger than life
    this.model.scale.multiplyScalar(this.fit = k); this.height = own * k; this.eye = (md.meta.eye ?? own * 0.92) * k; this.radius = o.radius ?? clamp(this.height * 0.19, 0.2, 0.9)
    this.stride = (md.meta.stride ?? 1) * k; this.dress(this.model); this.mood = new Face(g, this.model, md.meta.rig ?? '', this.id); if (md.meta.face) this.mood.usual = md.meta.face
    if (o.mat !== undefined) { const mat = g.materials.get(o.mat, 'g.character mat'); this.model.traverse((x) => { if ((x as Mesh).isMesh) (x as Mesh).material = mat }) }
    g.materials.own(this._ob); if (o.color !== undefined) this.model.traverse((x) => { const m = (x as Mesh).material as any; if (m?.color) m.color.set(o.color) })
    this.rig = rigFor(g, model, md.root, md.meta.rig); this.anim = new Animator(this.rig, this.model)
    if (md.meta.style === 'real') this.nerves = new Nerves(this, String(md.meta.tags ?? ''), !!(md.meta as any).twin)
    this.speed = o.speed ?? 5.5; this.walkSpeed = o.walk ?? Math.min(this.nerves?.beast ? this.nerves.amble : 2, this.speed * 0.45); this.sprintSpeed = o.sprint ?? this.speed * 1.5; this.jumpHeight = o.jump ?? 1.5; this.jumps = o.jumps ?? 1; this.airControl = o.air ?? 0.55; this.turnRate = o.turn ?? 14; this.strafe = !!o.strafe
    // Plumes, ears and pointed hats do not keep anybody out of a door.
    this.mover = new Mover(g, this, { radius: this.radius, height: Math.max(this.radius * 2.02, Math.min(this.height, o.control ? 9 : 2.02 /* those who are not played stoop under a door */, this.eye * (fam?.startsWith('toy') ? 1.36 : 1.13))), step: o.step ?? Math.min(0.42, this.height * 0.24), slope: 0.87 })
    this.addBody(); this.skills = new Skills(this, o, `g.character('${model}')`); this._reach = this.hands(); if (this.clip('rope_hang')?.name.startsWith('made:')) this._strap = Math.min(1, this.eye * 1.36 / this.height) + 0.1
    if (o.hold) { const h = isHeld(o.hold) ? { right: o.hold } : check(o.hold, 'HoldOptions', 'g.character hold'); for (const [slot, what] of Object.entries(h)) if (what) this.hold(slot as any, what) }
    if (o.control) this.possess(o.control === true ? g.player : o.control, o.camera)
    this.layer(0); this.anim.pose()
  }
  private addBody() {
    const R = this.g.physics.R, h = this.height, r = this.radius, P = this.g.physics
    const b = P.add(this, { body: 'kinematic', shape: 'capsule' }, new Object3D())!
    for (const c of b.colliders) { P.owners.delete(c.handle); P.world.removeCollider(c, false) } b.colliders.length = 0
    const d = R.ColliderDesc.capsule(Math.max(0.01, h / 2 - r), r).setTranslation(0, h / 2 + 0.02, 0).setCollisionGroups(GROUPS.character).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setActiveCollisionTypes(R.ActiveCollisionTypes.DEFAULT | R.ActiveCollisionTypes.KINEMATIC_KINEMATIC)
    const c = P.world.createCollider(d, b.rb); b.colliders.push(c); P.owners.set(c.handle, this)
  }
  /** Lets a player steer it, and points their camera at it. */
  possess(p: Player, camera?: CameraMode | CameraOptions | false) {
    this.player = p; p.entity = this; this.addTag('player')
    if (camera !== false) { const rig = p.camera; rig.follow(this, (camera ?? 'third') as any); if (rig.mode === 'first') this.strafe = true }
    return this
  }

  /** Its size, beside the model's own. */ private fit = 1
  /** Metres of walking per metre of the recorded walk: long legs take long steps. */ private stride = 1
  /** Its expression, for the painted people. */ mood: Face
  private hidden: SkinnedMesh[] = []; private ghosted?: Object3D; private veil = new Veil(this)
  private levels: Object3D[] = []; private lv = 0; /** What casts the shadow at each level of detail. */ private shades: (Object3D | null)[] = []
  /** Sorts the meshes by level of detail, leaves out what is not worn, joins what can be drawn together and paints it. */
  private dress(from: Object3D) {
    const meta = this.g.assets.meta('model', this.modelName)!, all = skinnedIn(from), rigid: Mesh[] = []; from.traverse((x) => { const m = x as Mesh; if (m.isMesh && !(m as any).isSkinnedMesh) rigid.push(m) }); for (const l of [...this.levels, ...this.shades]) l?.removeFromParent(); this.levels = []; this.shades = []
    const nameOf = (m: Object3D) => /_lod\d$/.test(m.parent?.name ?? '') || (m.parent as any)?.isGroup && m.parent !== from ? m.parent!.name : m.name, of = all.map((m) => { const n = nameOf(m), i = /_lod(\d)$/.exec(n); return { m, n: n.replace(/_lod\d$/, ''), i: i ? +i[1] : 0 } }), groups = [...from.children].filter((c) => (c as any).isGroup && !c.children.some((x) => (x as Bone).isBone))
    for (let i = 0; i <= Math.max(0, ...of.map((x) => x.i)); i++) { const box = Object.assign(new Object3D(), { rests: true }); box.name = 'level' + i; for (const x of of) if (x.i === i) { x.m.removeFromParent(); if (!this.off.has(x.n)) { box.add(x.m); x.m.castShadow = x.m.receiveShadow = true; x.m.frustumCulled = false } } if (!box.children.length) continue; this.model.add(box); const key = `${this.modelName}|${i}|${[...this.off].sort().join()}`; mergeSkinned(box, key); if (this.opts.colors) { const has = meta.colors ?? {}, wrong = Object.keys(this.opts.colors).find((c) => !has[c]); if (wrong) fail(`g.character('${this.modelName}'): it has no colour called "${wrong}".`, Object.keys(has).length ? `Its colours: ${Object.keys(has).join(', ')}.` : 'This model cannot be recoloured by parts. Use color for a tint of the whole body.'); recolor(box, key, this.opts.colors as any, has) } box.visible = !this.levels.length; this.levels.push(box); const shade = shadowBody(box, key); if (shade) { shade.visible = box.visible; this.model.add(shade) } this.shades.push(shade) }
    // Each casts the shadow of the next simpler level: nobody can tell, and shadows are drawn several times.
    const cast = this.shades as (SkinnedMesh | null)[]; for (let i = 0; i + 1 < cast.length; i++) { const a = cast[i], b = cast[i + 1]; if (a && b && a.skeleton.bones.length === b.skeleton.bones.length && a.skeleton.bones.every((x, k) => x === b.skeleton.bones[k])) a.geometry = b.geometry }
    for (const g2 of groups) if (!g2.children.length) g2.removeFromParent(); for (const m of rigid) { if (/_lod\d$/.test(m.name)) m.removeFromParent(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false }
  }
  /** How high it holds on to an edge when it hangs there, in body heights. Measured once for each model. */
  private hands() {
    let y = reaches.get(this.modelName); if (y !== undefined) return y; const c = this.clip('ledge_hang'), real = c && (c.name.startsWith('made:') || /ledge_hang/.test(c.name)); y = slim(this.rig) ? 1.17 : 0.98
    if (real && this.rig.bones.handL >= 0) { this.anim.base = [{ clip: c, w: 1 }]; this.anim.pose(); this._ob.updateMatrixWorld(true); const up = (this.part('left', _v).y - this._ob.getWorldPosition(_w).y) / this.height; if (up > 0.3 && up < 2) y = up + (slim(this.rig) ? 0.078 : 0.01); this.anim.base = [] }
    y = Math.round(y * 1000) / 1000; reaches.set(this.modelName, y); return y
  }
  // ---- moves ----
  /** @internal */ _clip(move: string) { return this.clip(move) }
  private clip(move: string, must = false): Baked | null {
    let b = this.clipOf.get(move); if (b !== undefined) return b
    const a = this.g.assets, md = a.model(this.modelName), fam = md.meta.rig, info: any = fam ? a.manifest[`data:rig/${fam}`] : undefined, named = this.opts.moves?.[move] ?? md.meta.instead?.[move] ?? move
    const load = (n: string): Baked | null => {
      if (fam) { const k = `${fam}/${info?.moves?.[n] ?? n}`, c = a.clip(k); if (c) return this.rig.bake(c, a.meta('clip', k)); const own = madePose(this.rig, n); if (own) return own }
      const own = md.clips.find((c) => c.name === n) ?? md.clips.find((c) => c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') === n) ?? md.clips.find((c) => { const o = OWN.find(([k]) => k === n); return o ? o[1].test(c.name) : false })
      return own ? this.rig.bake(own, md.meta.moves?.[own.name] ?? {}) : null
    }
    b = load(named); if (!b && !must) for (const alt of INSTEAD[named] ?? []) if ((b = load(alt))) break
    if (!b && must) {
      if (!info?.moves?.[named] && !this.g.tool.catalog?.clip?.includes(`${fam}/${named}`)) for (const alt of INSTEAD[named] ?? []) if ((b = load(alt))) { this.clipOf.set(move, b); return b } fail(...this.lacks(named, `play('${named}')`))
    }
    this.clipOf.set(move, b); return b
  }
  /** Why it cannot do a move, and what to do about it. */
  private lacks(move: string, how: string): [string, string] {
    const a = this.g.assets, md = a.model(this.modelName), fam = md.meta.rig, moves: Record<string, string> = (fam && (a.manifest[`data:rig/${fam}`] as any)?.moves) || {}, all = Object.keys(moves), have = [...new Set([...all.filter((m) => a.clip(`${fam}/${moves[m]}`)), ...md.clips.map((c) => c.name)])], lib: string[] = (this.g.tool.catalog?.clip ?? []).filter((c: string) => c.startsWith(fam + '/')).map((c: string) => c.slice(fam!.length + 1))
    if (all.includes(move) || lib.includes(move)) return [`${this.label}.${how}: that move is in the library but not in this build, because your code puts its name together while running.`, `Add it to your game: game({ assets: ['${move}'], … }).`]
    const near = closest(move, [...all, ...lib, ...have], 5); return [`${this.label}.${how}: "${this.modelName}" has no such move.`, `${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}It can: ${have.slice(0, 40).join(', ')}.`]
  }
  /** Can it do this move? */
  can(move: string) { return !!this.clip(move) }
  /** Seconds a move takes, and the moment it strikes. */
  timing(move: string) { const c = this.clip(move); return c ? { seconds: c.dur, hit: c.hit ?? c.dur * 0.4 } : { seconds: 0.5, hit: 0.2 } }
  /** Plays a move once (or in a loop). Await it to do something after: await hero.play('wave'). */
  play(move: string, o: PlayOptions = {}): Promise<void> & { action: Action } {
    check(o, 'PlayOptions', `${this.label}.play`); const c = this.clip(move, true)!, speed = o.seconds ? c.dur / o.seconds : o.speed ?? 1
    let done!: () => void; const p = new Promise<void>((r) => { done = () => { this.g.clock.woke = true; r() } }) as Promise<void> & { action: Action }
    if (c.face) this.mood.show(c.face, o.loop || o.hold ? 0 : c.dur / speed)
    p.action = this.anim.play({ clip: c, speed, loop: !!o.loop, hold: !!o.hold, upper: o.upper === true ? 1 : o.upper || 0, fadeIn: o.fade ?? 0.1, fadeOut: o.fade ?? 0.18, done, marks: (o.at ?? []).map(([t, fn]) => ({ t: t * speed, fn, hit: false })) }); return p
  }
  /** Shows calm talk smile joy stern rage effort shout pain shock sad cry laugh asleep dazed dead. seconds 0 keeps it. */
  feel(expression: string, seconds = 1.5) { this.mood.show(expression, seconds); return this }
  /** Moves its mouth for some seconds, as if talking, and its hands if they are free. level tells how far the mouth is open, 0 to 1. */
  talk(seconds = 1.5, level?: () => number) {
    this.mood.show('talk', seconds); this.mood.level = level; const c = this.clip('talk'), going = this.anim.actions.find((a) => a.clip === c && !a.ending)
    if (c && !going && !this.busy && this.pacing < 0.5) { const loop = seconds > c.dur, { action } = this.play('talk', { upper: 0.8, loop }); if (loop) this.g.after(seconds, () => this.anim.stop(action, 0.3)) } return this
  }
  /** Ends the move being played. */
  stop(fade = 0.15) { this.anim.stop(undefined, fade) }
  /** Is a whole-body move playing? */
  get busy() { return this.anim.actions.some((a) => !a.ending && a.upper < 0.5 && !a.loop) }

  // ---- walking ----
  /** Walks or runs in a direction for this step. Call it on every step; length 0..1 sets how fast. */
  move(dir: { x: number; z: number }, run = true) { this.wish.set(dir.x, 0, dir.z); if (this.wish.lengthSq() > 1) this.wish.normalize(); this.run = run }
  get grounded() { return this.mover.grounded }
  /** Flat speed in metres per second. */
  get pacing() { return Math.hypot(this.vel.x, this.vel.z) }
  /** What it is doing: 'stand', 'run', 'jump', 'fall', 'wall', 'hang', 'climb', 'glide' …. */
  get doing() { return this.skills.doing }
  /** @internal */ _fresh() { this.jumpsLeft = this.jumps - 1; this.rising = false; this.vyMax = 0 }
  /** Jumps, if it can. how is passed on to on('jump'): 'ground', 'air', 'wall' …. */
  jumpUp(height = this.jumpHeight, how = 'ground') {
    if (height <= 0) return false; const m = this.mover
    this.vel.y = m.rise(height) + clamp(m.carry.y, 0, 8); m.free = 0.12; m.grounded = false; this.lastGround = 1; this.rising = PRESSED.has(how); this.squash = 0.16; this.emit('jump', how); if (how !== 'stomp') this.g.sfx?.('jump', { at: this, volume: 0.5 }); return true
  }
  /** A dash, or a roll that cannot be hurt. */
  dash(o: { dir?: { x: number; z: number }; speed?: number; seconds?: number; move?: string; safe?: number; drag?: number } = {}) {
    const d = o.dir ? _v.set(o.dir.x, 0, o.dir.z) : this.wish.lengthSq() > 0.01 ? _v.copy(this.wish) : _v.copy(this.forward); d.y = 0; if (d.lengthSq() < 1e-6) return false; d.normalize()
    const seconds = o.seconds ?? 0.42, speed = o.speed ?? Math.max(9, this.speed * 1.9); this.burst = { v: d.clone().multiplyScalar(speed), t: 0, total: seconds, drag: o.drag ?? 1.6 }; this.rooted = Math.max(this.rooted, seconds); if (o.safe) this.safe = Math.max(this.safe, o.safe)
    if (!this.strafe || o.move === 'roll') this.yaw = yawOf(d.x, d.z)
    if (o.move) this.play(o.move, { seconds: seconds * 1.15, fade: 0.06 }); this.emit('dash'); return true
  }
  private steer(dt: number) {
    const p = this.player!, i = p.input, has = (a: string) => this.g.inputs.index.has(a)
    if (this.strafe) this.yaw = i.yaw
    this.crouching = has('crouch') && i.down('crouch')
    const fast = has('sprint') && i.down('sprint') && !this.crouching
    this.wish.copy(i.dir); const own = this.skills.read(p), len = this.wish.length(); this.run = len > 0.55; this.sprinting = fast && len > 0.55
    if (this.rooted > 0 || own) return
    if (has('jump') && this.jumpHeight > 0) {
      const ready = this.mover.grounded || this.lastGround < 0.1
      if (ready ? i.pressed('jump', 0.13) : this.jumpsLeft > 0 && i.pressed('jump')) { if (!ready) this.jumpsLeft--; else this.jumpsLeft = this.jumps - 1; this.rising = this.jumpUp(this.jumpHeight * this.skills.spring, ready ? 'ground' : 'air'); if (!ready && this.can('roll') && this.jumps > 1) this.play('roll', { seconds: 0.5, fade: 0.08 }) }
      // Letting go early makes a smaller hop.
      if (this.rising && !i.down('jump')) { this.rising = false; this.vel.y = Math.min(this.vel.y, this.mover.rise(this.jumpHeight) * 0.62) }
    }
    if (has('roll') && i.pressed('roll', 0.15) && this.mover.grounded) this.dash({ move: 'roll', seconds: 0.55, speed: Math.max(7.5, this.speed * 1.45), safe: 0.4, drag: 1.1 })
  }
  sprinting = false
  private perch?: Perch; private leftY = NaN; private lifted = 0
  /** @internal */ _move(dt: number) {
    // Somebody else sets its height, step after step: it is moved by hand.
    this.lifted = Math.abs(this.pos.y - this.leftY) > 1e-4 && !this.mover.grounded ? Math.min(30, this.lifted + 1) : Math.max(0, this.lifted - 3); if (this.lifted > 9) this.vel.y = Math.max(this.vel.y, -1); this._walk(dt); this.nerves?.step(dt); this.leftY = this.pos.y
  }
  private _walk(dt: number) {
    if (this.parent) return
    if (this._route && this.alive) { this.mover.grounded = true; this.mover.air = 0; this.layer(dt); return }
    const v = this.vel, m = this.mover
    if (this._ice && m.grounded) { v.set(0, 0, 0); if (this.rooted > 0) this.rooted -= dt; return }
    if (this.player && this.steers && this.alive) this.steer(dt)
    if (!this.alive) this.wish.set(0, 0, 0)
    if (this.rooted > 0) this.rooted -= dt
    const was = this.skills.state; if (this.skills.step(dt)) { this.burst = undefined; this.vyMax = 0; this.lastGround = this.mover.grounded ? 0 : 1; if (this.skills.state === 'dash' && was !== 'dash' && this.can('dodge')) this.play('dodge', { seconds: 0.3, fade: 0.05 }); else if (this.skills.state === 'pull' && was !== 'pull') this.play('ledge_up', { seconds: this.skills.span + 0.12, fade: 0.05 }); else if (was === 'pound' && !this.skills.state && this.mover.grounded) { this.squash = -0.22; this.play('pound_land', { fade: 0.03 }) } else if (this.skills.state && was !== this.skills.state) this.stop(0.06); this.layer(dt); return } if (was && this.mover.grounded) { this.squash = -0.1 }
    const top = (this.swimming ? (this.sprinting ? this.speed * 0.75 : this.speed * 0.52) : this.crouching ? this.walkSpeed * 0.85 : this.sprinting ? this.sprintSpeed : this.run ? this.speed : this.walkSpeed) * this.pace * this._slow * (this.blocking ? 0.45 : 1), stopped = this.rooted > 0
    if (this.burst) { const b = this.burst; b.t += dt; const k = Math.pow(Math.max(0, 1 - b.t / b.total), 1 / Math.max(0.2, b.drag)) ; v.x = b.v.x * k; v.z = b.v.z * k; if (b.t >= b.total) this.burst = undefined }
    else {
      const wx = stopped ? 0 : this.wish.x * top, wz = stopped ? 0 : this.wish.z * top, want = Math.hypot(wx, wz), now = Math.hypot(v.x, v.z)
      let a = want > 0.05 ? (now > want * 1.15 ? 26 : 9 * Math.max(5, top)) : 8.5 * Math.max(4, this.speed); if (this.swimming) a = 9; else if (!m.grounded) a *= want > 0.05 ? this.airControl : 0.12; if (this.slip > 0) { this.slip -= dt; a = Math.min(a, 16) }
      const dx = wx - v.x, dz = wz - v.z, d = Math.hypot(dx, dz), s = Math.min(d, a * dt); if (d > 1e-6) { v.x += dx / d * s; v.z += dz / d * s }
    }
    const flew = m.air, before = m.grounded
    if (this.afloat(dt)) { m.move(dt); m.air = 0; if (!this.strafe && this.wish.lengthSq() > 0.01) this.yaw = dampAngle(this.yaw, yawOf(this.wish.x, this.wish.z), 5, dt); this.vyMax = 0; this.layer(dt); return }
    if (!m.grounded) { m.fall(dt, this.rising); if (v.y <= -1.7) this.rising = false; this.vyMax = Math.min(this.vyMax, v.y) }
    m.move(dt)
    this.lastGround = m.grounded ? 0 : this.lastGround + dt
    if (m.grounded && !before && flew > 0.12) {
      this.jumpsLeft = this.jumps - 1; const hard = -this.vyMax; this.squash = -clamp(hard / 45, 0.04, 0.3); this.emit('land', hard)
      this.g.sfx?.('land', { at: this, volume: clamp(hard / 18, 0.15, 0.9) }); if (hard > 9) { this.g.fx?.('land', this.pos, { scale: clamp(hard / 14, 0.6, 1.6) }); if (!this.busy && hard > 13 && this.can('land') && this.wish.lengthSq() < 0.1) this.play('land', { speed: 1.3, fade: 0.05 }) }
      if (this.opts.fallSafe && hard > this.opts.fallSafe) this.hurt((hard - this.opts.fallSafe) * 6, { kind: 'fall', force: true })
    }
    if (m.grounded) this.vyMax = 0
    // Facing
    if (!this.strafe && !this.burst && !stopped && this.wish.lengthSq() > 0.01) this.skills.turn(this.wish.x, this.wish.z, dt, this.turnRate)
    this.layer(dt); this.steps(dt)
  }
  /** Is it swimming? Deep water carries it with its head out; pressing jump leaps out of it. */ swimming = false
  private dive = 0
  /** One step in deep water: rises to the surface and stays there. */
  private afloat(dt: number): boolean {
    const W = (this.g as any).water, p = this.pos, m = this.mover, was = this.swimming; if (this.dive > 0) this.dive -= dt
    const depth = !W || this.dive > 0 || !this.alive ? 0 : W.depth(p.x, p.z), top = depth > 0 ? W.height(p.x, p.z) : 0, h = this.height
    this.swimming = depth > h * (was ? 0.55 : 0.7) && p.y < top + 0.4 && p.y > top - h * 2 && (was || p.y < top - h * 0.3)
    if (!this.swimming) {
      // Back on its feet where it gets shallow: the body stands at once, the picture follows.
      if (was && this.alive && depth > 0 && this.dive <= 0) { const rise = p.y - (top - depth); if (rise > 0 && rise < h) { p.y -= rise; m.lift += rise; this.vel.y = 0 } } return false
    }
    if (!was) { this.crouching = this.blocking = false; if (this.vel.y < -6) this.g.fx?.('splash', [p.x, top, p.z], { scale: clamp(-this.vel.y / 14, 0.5, 1.6) }) }
    // In the water the origin of the moves is the surface.
    this.vel.y += ((top - 0.06 - p.y) * 34 - this.vel.y * 9) * dt; m.free = Math.max(m.free, 0.04); this.rising = false
    if (this.player && this.steers && this.g.inputs.index.has('jump') && this.player.input.pressed('jump', 0.1)) { this.dive = 0.45; this.swimming = false; m.grounded = false; this.jumpUp(this.jumpHeight * 0.95); this.g.fx?.('splash', [p.x, top, p.z], { scale: 0.6 }); return false }
    return true
  }
  /** @internal keeps bodies from standing inside each other */ _apart(o: Character) {
    const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, foes = !this.player && !o.player && this.alive && o.alive && !!(this as any).brain && !!(o as any).brain && /^real_/.test(this.modelName), r = (this.radius + o.radius) * (foes ? 1.5 : 0.94) /* long arms need room */, d2 = dx * dx + dz * dz
    if (d2 >= r * r || Math.abs(this.pos.y - o.pos.y) > Math.max(this.height, o.height) * 0.8) return
    const d = Math.sqrt(d2) || 1e-3, push = (r - d) * (foes ? 0.08 : 0.35), a = this.weight, b = o.weight, k = b / (a + b), x = d2 < 1e-8 ? 1 : dx / d, z = d2 < 1e-8 ? 0 : dz / d
    this.pos.x += x * push * k; this.pos.z += z * push * k; o.pos.x -= x * push * (1 - k); o.pos.z -= z * push * (1 - k)
  }
  /** How hard it is to push aside. */ weight = 1
  private half = 0
  private steps(dt: number) {
    const s = this.pacing, beast = this.nerves?.beast; if (!this.mover.grounded || s < (beast ? 0.35 : 1.2) || this.burst) return
    // Creatures are heard when a foot comes down, however slowly they go.
    this.stepT += dt * s; const stride = this.crouching ? 1.4 : clamp(1.05 + s * 0.17, 1.2, 2.6) * (this.height / 1.8), half = Math.floor(this.anim.phase * 2)
    if (beast ? half !== this.half : this.stepT > stride) { this.half = half; this.stepT = 0; const surface = (this.mover.ground?.data.surface as string) ?? this.g.surfaceAt?.(this.pos.x, this.pos.z) ?? 'stone'; this.emit('step', surface); this.nerves?.tread(clamp(s / 3, 0.5, 1)); if (this.player || this.g.player?.entity && this.dist(this.g.player.entity) < 14) this.g.sfx?.('footstep_' + surface, { at: this, volume: this.crouching ? 0.12 : this.sprinting ? 0.5 : 0.32 }); if (s > 5 && this.player) this.g.fx?.('step', this.pos, { amount: 0.6 }) }
  }

  // ---- what the body does while it moves ----
  private want(w: Map<string, number>, k: string, v: number) { if (v > 0) w.set(k, (w.get(k) ?? 0) + v) }
  private layer(dt: number) {
    const target = new Map<string, number>(), m = this.mover, round = this.nerves?.beast && !this.strafe && !this.busy ? this.nerves.round(dt) : 0, s = Math.max(this.pacing, round > 0.3 ? round : 0); let cycle = 0
    const move = (name: string) => { const o = this.opts.moves?.[name]; return o ?? name }
    const act = this.skills.state, pose = POSES[act]; this.anim.rate = 1
    if (pose) { const S = this.skills, moving = Math.abs(S.rate) > 0.3; this.want(target, act === 'climb' || act === 'rope' ? moving ? 'climb' : act === 'rope' && s > 1.5 ? 'rope_hang' : 'climb_idle' : act === 'pound' && S.t < S.span ? 'pound_tuck' : act === 'zip' && this._strap ? 'zip_hang' : pose, 1); if (act === 'climb' || act === 'rope') this.anim.rate = moving ? S.rate * 0.42 : 1 }
    else if (this.swimming) { const k = clamp(s / Math.max(0.5, this.walkSpeed)), c = this.clip('swim'); this.want(target, 'swim_idle', 1 - k); this.want(target, 'swim', k); if (c) cycle = clamp(s / ((c.speed || 2) * this.stride), 0.7, 1.7) / c.dur }
    else if (this.lifted > 9 && this.perch && this.perch.kind !== 'air') this.want(target, this.perch.kind === 'hang' ? 'ledge_hang' : this.rest, 1)
    else if (!m.grounded && m.air > 0.09 && dt > 0) this.want(target, this.vel.y > 1 ? 'jump' : 'fall', 1)
    else if (s < 0.25) this.want(target, this.crouching ? 'crouch' : this.blocking ? 'block' : this.rest, 1)
    else {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), ahead = (this.vel.x * fx + this.vel.z * fz) / s, side = (-this.vel.x * fz + this.vel.z * fx) / s
      const gait = (n: string, w: number, natural?: number) => { const c = this.clip(n); if (!c || w <= 0) return; this.want(target, n, w); const sp = (natural ?? c.speed) || 2.5; cycle += w * (this.nerves?.beast && !this.strafe ? clamp(s / (sp * this.stride), 0.3, 4.4) : clamp(s / (sp * this.stride), 0.55, 1.9)) / c.dur }
      if (this.crouching) gait('crouch_walk', 1)
      else if (this.strafe && (ahead < 0.75)) {
        const f = clamp(ahead), b = clamp(-ahead), l = clamp(-side), r = clamp(side), t = f + b + l + r || 1; const slow = s <= this.walkSpeed * 1.6, w = (n: string) => slow && this.clip(n + '_walk') ? n + '_walk' : n; gait(slow ? 'walk' : 'run', f / t); gait(w('back'), b / t); gait(w('strafe_left'), l / t); gait(w('strafe_right'), r / t)
      } else if (this.nerves?.beast) {
        const [n, own] = this.nerves.gait(s, this.stride), w = clamp(s / 0.4); gait(n, w, own / this.stride); this.want(target, this.rest, 1 - w)
      } else {
        const a = this.walkSpeed, b = this.speed, c = Math.max(this.sprintSpeed, b + 0.1)
        if (s <= a) { gait('walk', clamp(s / Math.max(0.1, a) * 1.4)); this.want(target, this.rest, 1 - clamp(s / Math.max(0.1, a) * 1.4)) } else if (s <= b) { const k = clamp((s - a) / Math.max(0.1, (b - a) * 0.8)); gait('walk', 1 - k); gait('run', k) } else { const k = clamp((s - b) / (c - b)); gait('run', 1 - k); gait('sprint', k) }
      }
      if (this.blocking) { for (const [k, v] of target) target.set(k, v) }
    }
    const rate = dt ? 1 - Math.exp(-(m.grounded ? 13 : 17) * dt) : 1; let sum = 0
    for (const k of target.keys()) if (!this.mix.has(k)) this.mix.set(k, 0)
    for (const [k, w] of this.mix) { const n = w + ((target.get(k) ?? 0) - w) * rate; if (n < 0.004 && !target.has(k)) this.mix.delete(k); else { this.mix.set(k, n); sum += n } }
    const base = this.anim.base; base.length = 0; for (const [k, w] of this.mix) { const c = this.clip(move(k)); if (c) base.push({ clip: c, w: w / (sum || 1) }) }
    this.anim.advance(dt, cycle)
  }
  /** Turns its head to a place or an entity. Pass nothing to look ahead again. */
  look(at?: Place) { this.watching = at }
  /** @internal */ _place(alpha: number) { super._place(alpha); this.pivot.position.y = this.mover.lift }
  /** @internal draws the pose: often when close, rarely when far, never when out of sight */
  _animate(dt: number, eye: Vector3, seen: boolean, frame: number) {
    if (this.lifted > 9 || this.perch) { const p = this.perch ??= new Perch(this, () => this.height, () => this.radius, () => this._reach), a = this.anim.actions.find((x) => !x.ending && x.upper < 0.5); p.update(dt, this.lifted > 9 && !this.skills.state && this.alive, a?.clip.name.replace(/^.*[/:]/, '')); this._ob.position.add(p.off); if (p.turn) this._ob.quaternion.multiply(_q.setFromAxisAngle(UP, p.turn)); if (!this.lifted && !p.off.lengthSq()) this.perch = undefined }
    // Leaning into turns and squashing on landing
    const s = this.pacing, turn = angleTo(this.yaw, s > 0.5 ? yawOf(this.vel.x, this.vel.z) : this.yaw)
    this.lean = damp(this.lean, this.strafe ? 0 : clamp(-turn * s * 0.035, -0.2, 0.2), 8, dt); this.pitch = damp(this.pitch, this.sprinting && s > 4 ? 0.09 : 0, 6, dt); this.squash = damp(this.squash, 0, 11, dt)
    this.pivot.rotation.set(this.pitch, 0, this.lean); const q = 1 + this.squash; this.pivot.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q))
    // Rolled up it turns over once before it crashes down. On a rope it leans with it, and the rope runs past its chest, not through it.
    const S = this.skills, over = S.state === 'pound' && S.t < S.span ? smooth(0, 1, S.t / S.span) * Math.PI * 2 : 0, swing = S.state === 'swing', rope = S.state === 'rope' || swing, P = this.pivot
    if (over) { const c = this.height * 0.5; P.rotation.x += over; P.position.y += c - Math.cos(over) * c; P.position.z = -Math.sin(over) * c } else P.position.x = P.position.z = 0
    this.behind = damp(this.behind, rope ? 1 : 0, 12, dt); if (rope || this.behind > 0.01) { if (rope) this.ropeUp.lerp(S._up(_v), 1 - Math.exp(-20 * dt)).normalize(); _q.setFromUnitVectors(UP, _w.copy(this.ropeUp).applyQuaternion(_q2.copy(this._ob.quaternion).invert())).slerp(_q2.identity(), 1 - this.behind); P.quaternion.premultiply(_q); const c = this.height * (swing ? 1 : 0.62) /* where the hands are */; _v.set(0, -c, swing ? 0 : -this.radius * 0.8 * this.behind).applyQuaternion(_q); P.position.x += _v.x; P.position.y += _v.y + c; P.position.z += _v.z } else this.ropeUp.copy(UP)
    this.nerves?.place(dt)
    const Q = this.g.render.quality, d = this._ob.position.distanceTo(eye), near = d < (Q.view < 1 ? 26 : 55); this.far = d
    // Nobody pays for those who cannot be seen. Their shadow may still fall into the picture when they stand close by.
    // Seen from above, a player who steps behind a wall stays visible as a soft shape.
    const veil = this.player ? this.veil.update(dt) : 0, from = this.shades[0] as SkinnedMesh | null
    if (veil && from && this.ghosted !== from) { this.hidden[0]?.removeFromParent(); this.ghosted = from; this.model.add(this.hidden[0] = hiddenBody(from)); this._ob.traverse((x) => { if ((x as Mesh).isMesh && x !== this.hidden[0]) x.renderOrder = 2 }) }
    if (this.hidden.length) showHidden(this.hidden, veil, this.veil.color)
    this.levels[this.lv].visible = seen; const shade = this.shades[this.lv]; if (shade) shade.visible = near && (seen || d < 14); if (!seen) return
    const far = d / Math.max(0.6, this.height) * (Q.name === 'low' ? 1.7 : Q.view < 1 ? 1.3 : 1), lv = Math.min(this.levels.length - 1, far > 26 ? 2 : far > 11 ? 1 : 0); if (lv !== this.lv && lv >= 0) { this.levels[this.lv].visible = false; if (shade) shade.visible = false; this.levels[this.lv = lv].visible = true; if (this.shades[lv]) this.shades[lv]!.visible = near } const every = d > 60 ? 4 : d > 32 ? 2 : 1; if ((frame + this.id) % every) return
    if (this.nerves && !this.watching) { const e = this.nerves.notice(); if (e) this.watching = e; this.gaze(dt * every); this.watching = undefined } else this.gaze(dt * every); if (d < 24) this.nerves?.pose(dt * every, this.anim.extra); this.anim.pose(); this.nerves?.lie(); this.nerves?.late(dt * every); if (far < 9) this.mood.update(dt * every)
    if (d < 16 && !this._route && !this.parent && Q.name !== 'low' && !this.nerves?.clung) plantFeet(this, this.feet, dt)
  }
  /** @internal Breath, twitches, jolts and falls of realistic bodies. */ nerves?: Nerves
  /** Comes only while nobody looks, else stands frozen in one of ten poses: it.statue({ damage: 35 }). No brain. */
  statue(o: StatueOptions = {}) { if (!this.nerves) fail(`${this.label}.statue(): only the realistic ones can do this.`, "Use g.character('real_frozen', …) or 'real_mannequin'."); makeStatue(this, this.nerves!, o); return this }
  /** Hunts under the ceiling until cling(false): crawler, pall, stilt. */
  cling(on = true) { if (!this.nerves) fail(`${this.label}.cling(): only the realistic creatures can do this.`, "Use g.character('real_crawler', …), 'real_pall' or 'real_stilt'."); this.nerves!.hold(on); return this }
  /** @internal */ get clinging() { return !!this.nerves?.clinging }
  private feet: FootState = { l: 0, r: 0, drop: 0, on: 0 }
  private gaze(dt: number) {
    const B = this.rig.bones; if (B.head < 0) return; let yaw = 0, pitch = 0
    if (this.watching && this.alive) { toVec(this.watching, _v); const e: any = (this.watching as any).height ? this.watching : null; _v.y += e ? e.eye ?? e.height * 0.9 : 0; _w.copy(this.pos); _w.y += this.eye; _v.sub(_w); yaw = clamp(angleTo(this.yaw, yawOf(_v.x, _v.z)), -1.25, 1.25); pitch = clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.6, 0.6); if (Math.abs(angleTo(this.yaw, yawOf(_v.x, _v.z))) > 2.2) yaw = pitch = 0 }
    else if (this.strafe && this.player) pitch = clamp(this.player.input.pitch, -0.9, 0.9)
    const l = this.lookQ; l.yaw = damp(l.yaw, yaw, 7, dt); l.pitch = damp(l.pitch, pitch, 10, dt); const E = this.anim.extra; E.clear(); if (Math.abs(l.yaw) + Math.abs(l.pitch) < 0.01) return
    const share: [number, number][] = this.strafe ? [[B.spine, 0.35], [B.chest, 0.35], [B.head, 0.3]] : [[B.chest, 0.2], [B.neck, 0.25], [B.head, 0.55]]
    for (const [b, k] of share) { if (b < 0 || E.has(b)) continue; const parent = this.anim.bones[b].parent; if (!parent) continue; parent.getWorldQuaternion(_q).invert(); const up = _v.copy(UP).applyQuaternion(_q), right = _w.set(1, 0, 0).applyQuaternion(this._ob.quaternion).applyQuaternion(_q); E.set(b, new Quaternion().setFromAxisAngle(up, l.yaw * k).multiply(_q2.setFromAxisAngle(right, l.pitch * k))) }
  }

  // ---- hands ----
  /** Puts something in a hand, on the back or on the head: hero.hold('right', 'sword_long'). Nothing empties it. */
  hold(slot: 'right' | 'left' | 'back' | 'head', what?: Held | null, o: HeldOptions = {}): Object3D | undefined {
    if (!['right', 'left', 'back', 'head'].includes(slot)) fail(`${this.label}.hold('${slot}'): there is no such place.`, "Use 'right', 'left', 'back' or 'head'.")
    if (!what) { this.held.get(slot)?.removeFromParent(); this.held.delete(slot); return }
    let mesh: Object3D, how: string | undefined; if (typeof what === 'string') { const md = this.g.assets.model(what, 'hold'); mesh = md.root.clone(true); how = md.meta.hold; for (const c of [...mesh.children]) if (/_lod\d$/.test(c.name)) mesh.remove(c) } else mesh = heldObject(what, `${this.label}.hold('${slot}')`)
    if (o.pos) mesh.position.fromArray(o.pos); if (o.rot) mesh.rotation.set(...o.rot); if (o.scale) mesh.scale.multiplyScalar(o.scale)
    return this._grip(slot, mesh, how, typeof what === 'string' ? what : mesh.name || 'something of its own')
  }
  /** @internal Puts any object in a hand. how says how it is held: gun, long, bow, shield, one, two. */
  _grip(slot: 'right' | 'left' | 'back' | 'head', mesh: Object3D, how: string | undefined, name: string): Object3D | undefined {
    const old = this.held.get(slot); if (old) { old.removeFromParent(); this.held.delete(slot) }
    const item = new Object3D(); item.add(mesh)
    const meta = this.g.assets.meta('model', this.modelName)!, at = slot === 'right' && (how === 'gun' || how === 'long') || slot === 'left' && (how === 'bow' || how === 'shield') ? how : slot, so = meta.sockets?.[at] ?? meta.sockets?.[slot], B = this.rig.bones, i = so?.bone !== undefined ? this.rig.index.get(so.bone) ?? -1 : slot === 'right' ? B.handR : slot === 'left' ? B.handL : slot === 'head' ? B.head : B.chest
    if (i < 0) { warn(`${this.label} has no ${slot === 'back' ? 'back' : slot + ' hand'} to hold "${name}".`, 'Pick another character or leave it out.'); return }
    if (so?.pos) item.position.fromArray(so.pos); if (so?.rot) item.quaternion.fromArray(so.rot)
    const bone = this.anim.bones[i]; bone.updateWorldMatrix(true, false); const k = bone.getWorldScale(_v).x / this._ob.getWorldScale(_w).x || 1; item.scale.setScalar(so?.scale ?? (/^toy/.test(name) && /^toy/.test(meta.rig ?? '') ? this.fit / k : 1 / k)) // toy things were made for toy hands
    item.traverse((x) => { const m = x as Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false } }); item.name = name; bone.add(item); this.held.set(slot, item); return item
  }
  /** What it holds in a place, as a three.js object. */
  holding(slot: 'right' | 'left' | 'back' | 'head') { return this.held.get(slot) }
  /** World position of a hand, the head, or a bone by name. */
  part(name: string, out = new Vector3()) { const i = this.rig.bones[name === 'right' ? 'handR' : name === 'left' ? 'handL' : name] ?? this.rig.index.get(name) ?? -1; if (i < 0) return out.copy(this.pos).setY(this.pos.y + this.height * 0.6); return this.anim.bones[i].getWorldPosition(out) }
  /** Shows or hides a named part of the model, such as a cape or helmet. */
  wear(part: string | number, on = true) {
    if (typeof part === 'number') return super.wear(part)
    const names: string[] = [], src = this.g.assets.model(this.modelName).root; src.traverse((x) => { if ((x as Mesh).isMesh) names.push(x.parent !== src && (x.parent as any)?.isGroup ? x.parent!.name : x.name) })
    const hits = [...new Set(names.map((n) => n.replace(/_lod\d$/, '')))].filter((n) => n.toLowerCase().includes(part.toLowerCase())); if (!hits.length) { warn(`${this.label} has no part called "${part}".`, `Its parts: ${names.join(', ')}.`); return this }
    for (const n of hits) on ? this.off.delete(n) : this.off.add(n)
    // Put the wanted parts of a fresh copy onto the same skeleton.
    const copy = cloneSkinned(src), bones = new Map(this.anim.bones.map((b) => [b.name, b])), mats = new Map<string, any>(); for (const m of skinnedIn(this.model)) mats.set((m.material as any).name, m.material)
    for (const m of skinnedIn(copy)) { m.skeleton.bones = m.skeleton.bones.map((b) => (bones.get(b.name) as any) ?? b); m.material = mats.get((m.material as any).name) ?? m.material }
    this.lv = 0; this.dress(copy); return this
  }
  private off = new Set<string>()
  /** Middle of the body, for aiming and effects. */
  get center() { return new Vector3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z) }
  /** Where the eyes are. */
  get eyes() { const L = (this.peek ?? 0) * 0.42; return new Vector3(this.pos.x - Math.cos(this.yaw) * L, this.pos.y + this.eye * (this.swimming ? 0.2 : this.crouching ? 0.65 : 1), this.pos.z + Math.sin(this.yaw) * L) }
  /** The way it aims: along the camera for a player, ahead for others. */
  get aim() { if (this.player && !this.player.bot) { const { yaw, pitch } = this.player.input; return new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)) } return this.forward }

  // ---- harm ----
  private _last?: Hurt
  /** Adds speed, whatever moves it. */
  push(v: Vector3) { this.burst = undefined; this.vel.add(v); this.slip = Math.min(0.7, 0.18 + v.length() * 0.035); if (v.y > 1) { this.mover.free = 0.1; this.mover.grounded = false } }
  /** @internal */ _afterHurt(info: Hurt) {
    this._last = info
    if (info.soft) return; this.g.flashEntity?.(this, info); this.nerves?.hit(info); if (this.alive) this.nerves?.cry('hurt'); if (!this.alive || this.busy && info.amount < this.maxHp * 0.25) return
    if (this.can('hit')) this.play(info.amount > this.maxHp * 0.3 && this.can('hit_big') ? 'hit_big' : 'hit', { upper: this.pacing > 1 ? 0.8 : 0, speed: 1.25, fade: 0.05 })
  }
  /** @internal */ _afterDeath() {
    const way = this.nerves?.fall(this._last); this.nerves?.cry('die'); this.addTag('corpse'); this.wish.set(0, 0, 0); this.rooted = 1e9; this.anim.stop(undefined, 0.08); this.watching = undefined
    if (this.body) for (const c of this.body.colliders) c.setEnabled(false)
    const stay = this.opts.corpse ?? (this.nerves ? 45 : 4), move = way ?? 'die'; if (this.can(move)) this.play(move, { hold: true, fade: 0.08 }); if (this.nerves) { const t = this.can(move) ? this.timing(move).seconds : 1, at = move === 'fall_knees' || move === 'fall_sit' ? t * 0.9 : t * 0.72; this.g.after(at, () => { if (this.alive) return; this.nerves!.thud() }) }
    if (this.nerves && this.opts.corpse === undefined) { const old = this.g.entities.filter((e): e is Character => e instanceof Character && !e.alive && !!e.nerves && e.opts.corpse === undefined && e !== this && !e.data.$stays); if (old.length > 9) { const o = old[0]; o.data.$stays = true; this.g.tween(o.model.position, { y: -o.height * 0.5 }, 1.1, { ease: 'in', done: () => { if (!o.alive) o.remove() } }) } }
    if (stay <= 0) { this.remove(); return }
    const nth = this.deaths, still = () => !this.alive && this.deaths === nth && !this.data.$stays // brought back and dead again: that is another death
    this.g.after(stay, () => { if (still()) this.g.tween(this.model.position, { y: -this.height * 0.5 }, 1.1, { ease: 'in', done: () => { if (still()) this.remove() } }) })
  }
  /** @internal What it carried and what only it was drawn with goes with it. */
  _dispose() { const { torches } = this.g; torches?.get(this)?.remove(); torches?.delete(this); this._fp?.dispose(); this._fp = undefined; this.model.traverse((x) => (x as SkinnedMesh).skeleton?.dispose()) }
  /** Brings it back to life. */
  revive(hp = this.maxHp) { this.removeTag('corpse'); this.nerves?.rise(); this.model.position.y = 0; this.alive = true; this.hp = hp; this.rooted = 0; this.anim.stop(undefined, 0.2); if (this.body) for (const c of this.body.colliders) c.setEnabled(true); return this }
}

declare module '../game' {
  interface Game {
    /** A person or animal with a skeleton: walks, runs, jumps, fights, talks. With control: true the player steers it and the camera follows. */
    character(model: string, o?: CharacterOptions): Character
    /** @internal */ flashEntity?(e: Entity, info: Hurt): void
    /** What the ground is made of at a place, for footsteps. */ surfaceAt?(x: number, z: number): string
  }
}
export const characterPlugin: Plugin = {
  name: 'character', order: 5,
  // Nobody sees their own body when they look through its eyes, but everybody else does.
  sceneStart(g) { g.on('view', (rig: CameraRig) => { for (const e of g.entities) if (e instanceof Character) e.model.visible = !(rig.mode === 'first' && rig.target === e && !rig.inShot && !g.replay?.playing) }) },
  install(g) {
    let frame = 0
    g.character = (model, o = {}) => {
      if (typeof model !== 'string') fail('g.character() needs a model name first.', model && typeof model === 'object' ? 'What g.model made plays by its own call: robot.put({ pos: [0, 0], control: true }). A creature by its description: g.creature({ … }).' : "Example: g.character('ranger_f', { pos: [0, 0], control: true }). Search names with: ./geco find --kind character")
      check(o, 'CharacterOptions', `g.character('${model}')`); return g._make(() => new Character(g, model, o))
    }
    ;(this as Plugin).postTick = (gg) => {
      const list = gg.entities.filter((e) => e instanceof Character && e.alive && !e.parent) as Character[]
      if (list.length < 2) return
      const cells = new Map<number, Character[]>()
      for (const c of list) { const k = Math.floor(c.pos.x / 2.5) * 73856093 ^ Math.floor(c.pos.z / 2.5) * 19349663; const l = cells.get(k); l ? l.push(c) : cells.set(k, [c]) }
      for (const c of list) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = cells.get((Math.floor(c.pos.x / 2.5) + i) * 73856093 ^ (Math.floor(c.pos.z / 2.5) + j) * 19349663); if (l) for (const o of l) if (o.id > c.id) c._apart(o) }
    }
    ;(this as Plugin).frame = (gg, dt) => {
      frame++; const cams = gg.render.rigs.map((r) => { const c = r.three; return { f: _f.clone().setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)), p: c.position } })
      for (const e of gg.entities) if (e instanceof Character) { _s.center.copy(e._ob.position); _s.center.y += e.height / 2 + (e.nerves?.clung ?? 0); _s.radius = e.height * 1.1 + 1.5; const seen = e.visible && cams.some((c) => c.f.intersectsSphere(_s) || c.p.distanceTo(_s.center) < 8); e._animate(dt, cams[0].p, seen, frame) }
    }
  },
}
