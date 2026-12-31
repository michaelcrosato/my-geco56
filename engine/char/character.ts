import { Nerves, makeStatue, type StatueOptions } from './nerves'
import { AnimationMixer, type Bone, Box3, Matrix4, Mesh, Object3D, Quaternion, Vector3, Sphere, type SkinnedMesh } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Game, Plugin } from '../game'
import { Entity, standing, type EntityOptions, type Hurt } from '../core/entity'
import { check, closest, fail, suggest, warn } from '../core/errors'
import { clamp, fxRng, toSpeed, wrapAngle, type Place, type Tint } from '../core/math'
import type { CameraMode, CameraOptions } from '../render/camera'
import type { MaterialLike } from '../render/materials'
import type { CameraRig } from '../render/camera'
import type { Player } from '../input/input'
import type { Vehicle } from '../kit/vehicle'
import type { LevelThing } from '../world/level/things'
import { GROUPS } from '../physics/physics'
import { Animator, rigFor, skinnedIn, type Action, type Baked, type Rig } from './anim'
import { Mover } from './controller'
import { hiddenBody, mergeSkinned, shadowBody, showHidden, recolor } from './merge'
import { Face } from './face'
import { Cape } from './cape'
import { Mantle } from './mantle'
import { madePose } from './poses'
import { letsGo, Skills, type Girth, type HeroOptions } from './skills'
import { Veil } from './veil'
import { heldObject, HOLDS, isHeld, WORN, type Held, type HeldOptions, type HoldPlace } from './held'
import type { Gate } from '../physics/gates'
import { Cues, type Note } from './motion/cue'
import { renewed, type Look, type Rules } from './motion/halves'
import { none } from './motion/clips'
import { RECORDED } from './motion/law'
import type { V3 } from './motion/move'
import { chosen, type Habit, type HabitsOptions } from './motion/habits'
import { careFor, Poser } from './motion/poser'
import { stepRiders } from './borne'
import { cargoOf } from './carry'
import { stepToys } from './toys'
import { paired, stepPairs } from './motion/pairs'
import { Runner } from './motion/runner'
import { ShowToday } from './motion/show-today'
import { WalkToday } from './motion/walk-today'
export { POSES } from './motion/walk-today'

export interface HoldOptions { /** In the right hand: a library model, one of your own from g.model, or a three.js object. */ right?: Held; /** In the left hand, such as a shield or a torch. */ left?: Held; /** On the back. */ back?: Held; /** On the head. */ head?: Held; /** Before the face: a mask, a pipe. */ face?: Held; /** On the chest. */ chest?: Held; /** On the left shoulder. */ shoulderL?: Held; /** On the right shoulder. */ shoulderR?: Held; /** Behind the hips, at the belt. */ hips?: Held; /** On the left foot. */ footL?: Held; /** On the right foot. */ footR?: Held }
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
  /** What it does by itself: a hand along the wall, arms out on a beam, a look round, a stretch. Default true. false, or words: ['trail', 'look'], or { idle: false }. */
  habits?: Habit[] | HabitsOptions | boolean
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
/** Other words for parts of somebody: a hand by its side, and the places of a body (flesh/own.ts). */
const PARTS: Record<string, string> = { right: 'handR', left: 'handL', top: 'head', face: 'head', belly: 'spine', back: 'chest', seat: 'hips', shoulderL: 'armL', shoulderR: 'armR', shinL: 'calfL', shinR: 'calfR' }, LIMBS = ['forearmL', 'forearmR', 'toeL', 'toeR']
const _v = new Vector3(), _w = new Vector3(), _s = new Sphere()

const reaches = new Map<string, number>(), girths = new Map<string, Girth>(), slim = (r: Rig) => r.id === 'universal' // from the wrist to the middle of the hand

/** Somebody with a skeleton: walks, runs, jumps, fights, talks. */
export class Character extends Entity {
  override actor = true
  /** Metres tall, and the height of the eyes. */
  readonly height: number; eye: number; readonly radius: number; /** @internal How tall it is where its scale is 1. */ get _tall() { return this.height }
  speed: number; walkSpeed: number; sprintSpeed: number; jumpHeight: number; jumps: number; airControl: number; turnRate: number; strafe: boolean
  readonly mover: Mover
  readonly anim: Animator; readonly rig: Rig
  /** Who steers it. */ player?: Player
  /** false: the player's sticks do not steer it. */ steers = true
  /** Seconds it cannot walk, during attacks and rolls. */ rooted = 0
  crouching = false; blocking = false
  /** Multiplies its speed. */ pace = 1
  /** What its head turns to. */ watching?: Place
  private resting = 'idle'
  /** How it stands about: 'guard', 'sit_idle'. */ get rest(): string { return this.resting }
  set rest(move: string) { if (move === this.resting) return; this.resting = move; if (!this.can(move)) warn(...this.lacks(move, `rest = '${move}'`)) }
  modelName: string
  /** @internal Hidden while nothing of it can be seen: then nobody goes through its bones. */ pivot = Object.assign(new Object3D(), { rests: true }); model: Object3D
  /** @internal */ readonly wish = new Vector3(); /** Its moves of platform games: hero.skills.glide = true. */ readonly skills: Skills; /** @internal */ readonly _reach: number; readonly _strap?: number; /** @internal How long its legs are, in its heights. */ readonly _legLength: number; /** @internal Metres that he sticks out ahead of him further than people usually do, and how long his arms are in his heights, if not as long as theirs. */ readonly _stout: number = 0; readonly _arm?: number; /** @internal Where he ends. */ readonly _girth: Girth;
  private _habits?: Record<Habit, boolean>
  /** @internal Which habits it has. hero.habits = false, hero.habits.idle = false: docs heroes. */ get habits(): Record<Habit, boolean> { return this._habits ??= chosen(this.opts.habits, `${this.label}: habits`) }
  set habits(o: Habit[] | HabitsOptions | boolean) { this._habits = chosen(o, `${this.label}.habits`) }
  private clipOf = new Map<string, Baked | null>(); private held = new Map<string, Object3D>(); /** What he carries that has moves of its own. */ private pets?: Map<Object3D, AnimationMixer>
  /** @internal */ readonly opts: CharacterOptions; /** @internal What carries it for a moment: a dash, a roll, the step of a blow. Others write it too. */ burst?: { v: Vector3; t: number; total: number; drag: number }
  /** @internal Its two halves, rules in steps and a look in frames: motion/halves.ts. */ readonly _rules: Rules; _look: Look; /** @internal What lies between them. */ readonly cues = new Cues()

  constructor(g: Game, model: string, o: CharacterOptions) {
    super(g, standing(o), new Object3D())
    this.opts = o; const md = g.assets.model(model, 'g.character'); this.modelName = md.name; if (md.whole) this.dense = 1.4
    this.model = cloneSkinned(md.root); this.pivot.add(this.model); this._ob.add(this.pivot)
    const own = md.meta.tall ?? md.meta.size?.[1] ?? new Box3().setFromObject(this.model).getSize(new Vector3()).y, fam = md.meta.rig, k = o.tall ? o.tall / own : (fam && (g.assets.manifest[`data:rig/${fam}`] as any)?.fit) || 1 // toys are made for a world of their own, a third larger than life
    this.model.scale.multiplyScalar(this.fit = k); this.height = own * k; this.eye = (md.meta.eye ?? own * 0.92) * k; this.radius = o.radius ?? clamp(this.height * 0.19, 0.2, 0.9); if (this._rests) { this.pos = [this.pos.x, this.pos.z]; this._snap() } // now that he is so tall one knows whether he can stand there
    this.stride = (md.meta.stride ?? 1) * k; this._stout = (md.meta.stout ?? 0) * k; this._arm = md.meta.arm; this.dress(this.model); this.mood = new Face(g, this.model, md.meta.rig ?? '', this.id); if (md.meta.face) this.mood.usual = md.meta.face
    if (o.mat !== undefined) { const mat = g.materials.get(o.mat, 'g.character mat'); this.model.traverse((x) => { if ((x as Mesh).isMesh) (x as Mesh).material = mat }) }
    g.materials.own(this._ob); if (o.color !== undefined) this.model.traverse((x) => { const m = (x as Mesh).material as any; if (m?.color) m.color.set(o.color) })
    this.rig = rigFor(g, model, md.root, md.meta.rig); this.anim = new Animator(this.rig, this.model)
    if (md.meta.style === 'real') this.nerves = new Nerves(this, String(md.meta.tags ?? ''), !!(md.meta as any).twin)
    this.speed = o.speed ?? 5.5; this.walkSpeed = o.walk ?? Math.min(this.nerves?.beast ? this.nerves.amble : md.meta.walk ?? 2, this.speed * 0.45); this.sprintSpeed = o.sprint ?? this.speed * 1.5; this.jumpHeight = o.jump ?? 1.5; this.jumps = o.jumps ?? 1; this.airControl = o.air ?? 0.55; this.turnRate = o.turn ?? 14; this.strafe = !!o.strafe
    // Plumes, ears and pointed hats do not keep anybody out of a door.
    this.mover = new Mover(g, this, { radius: this.radius, height: Math.max(this.radius * 2.02, Math.min(this.height, o.control ? 9 : 2.02 /* those who are not played stoop under a door */, this.eye * (fam?.startsWith('toy') ? 1.36 : 1.13))), step: o.step ?? Math.min(0.42, this.height * 0.24), slope: 0.87 })
    this.addBody(); this.skills = new Skills(this, o, `g.character('${model}')`)
    // Each half by itself: tests and tools still try what was before with { motion: 'before' }, 'rules' or 'look'.
    this._rules = renewed(g, 'rules') ? new Runner(this) : new WalkToday(this)
    this._look = renewed(g, 'look') ? new Poser(this) : new ShowToday(this)
    this._legLength = this.legLength(); this._reach = this.hands(); this._girth = this.girth(); if (this.clip('rope_hang')?.name.startsWith('made:')) this._strap = Math.min(1, this.eye * 1.36 / this.height) + 0.1
    if (o.hold) { const h = isHeld(o.hold) ? { right: o.hold } : check(o.hold, 'HoldOptions', 'g.character hold'); for (const [slot, what] of Object.entries(h)) if (what) this.hold(slot as any, what) }
    if (o.control) this.steered(o.control === true ? g.player : o.control, o.camera)
    this._tell(); this._tell() /* both copies */; this._look.begin()
  }
  private addBody() {
    const R = this.g.physics.R, h = this.height, r = this.radius, P = this.g.physics
    const b = P.add(this, { body: 'kinematic', shape: 'capsule' }, new Object3D())!
    for (const c of b.colliders) { P.owners.delete(c.handle); P.world.removeCollider(c, false) } b.colliders.length = 0
    const d = R.ColliderDesc.capsule(Math.max(0.01, h / 2 - r), r).setTranslation(0, h / 2 + 0.02, 0).setCollisionGroups(GROUPS.character).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setActiveCollisionTypes(R.ActiveCollisionTypes.DEFAULT | R.ActiveCollisionTypes.KINEMATIC_KINEMATIC)
    const c = P.world.createCollider(d, b.rb); b.colliders.push(c); P.owners.set(c.handle, this)
  }
  /** Hands a player's controls and camera over to it. */
  possess(p: Player, camera?: CameraMode | CameraOptions | false) { letsGo(p, this); return this.steered(p, camera) }
  private steered(p: Player, camera?: CameraMode | CameraOptions | false) {
    this.player = p; p.entity = this; this.addTag('player')
    if (camera !== false) { const rig = p.camera; rig.follow(this, (camera ?? 'third') as any); if (rig.mode === 'first') this.strafe = true }
    return this
  }

  /** Its size, beside the model's own. */ private fit = 1; /** Bodies of the game's own are made of three times as many triangles: they take the simpler form sooner. */ private dense = 1
  /** @internal Metres of walking per metre of the recorded walk: long legs take long steps. */ readonly stride: number = 1
  /** Its expression, for the painted people. */ mood: Face
  private hidden: SkinnedMesh[] = []; private ghosted?: Object3D; private veil = new Veil(this)
  private levels: Object3D[] = []; private lv = 0; /** What casts the shadow at each level of detail. */ private shades: (Object3D | null)[] = []
  /** Sorts the meshes by level of detail, leaves out what is not worn, joins what can be drawn together and paints it. */
  private dress(from: Object3D) {
    if (this.opts.colors) this.g.assets.model(this.modelName).whole?.(); const meta = this.g.assets.meta('model', this.modelName)!, all = skinnedIn(from), rigid: Mesh[] = []; from.traverse((x) => { const m = x as Mesh; if (m.isMesh && !(m as any).isSkinnedMesh) rigid.push(m) }); for (const l of [...this.levels, ...this.shades]) l?.removeFromParent(); this.levels = []; this.shades = []
    if (meta.rig === 'toy') Cape.fit(this.model, all)
    else if (renewed(this.g, 'look')) Mantle.fit(this.model, all, !this.off.has('cape'))
    const nameOf = (m: Object3D) => /_lod\d$/.test(m.parent?.name ?? '') || (m.parent as any)?.isGroup && m.parent !== from ? m.parent!.name : m.name, of = all.map((m) => { const n = nameOf(m), i = /_lod(\d)$/.exec(n); return { m, n: n.replace(/_lod\d$/, ''), i: i ? +i[1] : 0 } }), groups = [...from.children].filter((c) => (c as any).isGroup && !c.children.some((x) => (x as Bone).isBone))
    for (let i = 0; i <= Math.max(0, ...of.map((x) => x.i)); i++) { const box = Object.assign(new Object3D(), { rests: true }); box.name = 'level' + i; for (const x of of) if (x.i === i) { x.m.removeFromParent(); if (!this.off.has(x.n)) { box.add(x.m); x.m.castShadow = x.m.receiveShadow = true; x.m.frustumCulled = false } } if (!box.children.length) continue; this.model.add(box); const key = `${this.modelName}|${i}|${[...this.off].sort().join()}`; mergeSkinned(box, key); if (this.opts.colors) { const has = meta.colors ?? {}, wrong = Object.keys(this.opts.colors).find((c) => !has[c]); if (wrong) fail(`g.character('${this.modelName}'): it has no colour called "${wrong}".`, Object.keys(has).length ? `Its colours: ${Object.keys(has).join(', ')}.` : 'This model cannot be recoloured by parts. Use color for a tint of the whole body.'); recolor(box, key, this.opts.colors as any, has) } box.visible = !this.levels.length; this.levels.push(box); const shade = shadowBody(box, key); if (shade) { shade.visible = box.visible; this.model.add(shade) } this.shades.push(shade) }
    // Each casts the shadow of the next simpler level: nobody can tell, and shadows are drawn several times.
    const cast = this.shades as (SkinnedMesh | null)[]; for (let i = 0; i + 1 < cast.length; i++) { const a = cast[i], b = cast[i + 1]; if (a && b && a.skeleton.bones.length === b.skeleton.bones.length && a.skeleton.bones.every((x, k) => x === b.skeleton.bones[k])) a.geometry = b.geometry }
    for (const g2 of groups) if (!g2.children.length) g2.removeFromParent(); for (const m of rigid) { if (/_lod\d$/.test(m.name)) m.removeFromParent(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false }
  }
  /** How high it holds on to an edge when it hangs there, in body heights. Measured once for each model. */
  private legLength() {
    const { bones: a, rig: { bones: B } } = this.anim, l = [B.thighL, B.calfL, B.footL].map((i) => a[i]); if (l.some((x) => !x)) return 0.5
    this._ob.updateMatrixWorld(true); const [x, y, z] = l.map((b) => b.getWorldPosition(new Vector3())); return Math.round((x.distanceTo(y) + y.distanceTo(z)) / this.height * 1000) / 1000
  }
  private hands() {
    let y = reaches.get(this.modelName); if (y !== undefined) return y; const c = this.clip('ledge_hang'), real = c && (c.name.startsWith('made:') || /ledge_hang/.test(c.name)); y = slim(this.rig) ? 1.17 : 0.98
    if (real && this.rig.bones.handL >= 0) { this.anim.base = [{ clip: c, w: 1 }]; this.anim.pose(); this._ob.updateMatrixWorld(true); const up = (this.anim.bones[this.rig.bones.handL].getWorldPosition(_v).y - this._ob.getWorldPosition(_w).y) / this.height; if (up > 0.3 && up < 2) y = up + (slim(this.rig) ? 0.078 : 0.01); this.anim.base = [] }
    y = Math.round(y * 1000) / 1000; reaches.set(this.modelName, y); return y
  }
  /** Where he ends as he stands at rest, by the places at which such a model wears things. Measured once for each. */
  private girth(): Girth {
    let w = girths.get(this.modelName); if (w) return w; const { root, meta } = this.g.assets.model(this.modelName), { names, bones: B } = this.rig, own = this.height / this.fit; root.updateMatrixWorld(true); const undo = new Matrix4().copy(root.matrixWorld).invert()
    const seen = (bone: string | undefined, pos: readonly number[] = [0, 0, 0]) => { const b = bone && root.getObjectByName(bone); return b ? new Vector3(pos[0], pos[1], pos[2]).applyMatrix4(b.matrixWorld).applyMatrix4(undo).divideScalar(own) : undefined }, worn = (slot: HoldPlace) => { const s = meta.sockets?.[slot] ?? this.spot(slot); return s?.pos && seen(s.bone, s.pos) }, fine = (x: number) => Math.round(x * 1000) / 1000
    const chest = worn('chest'), back = worn('back'), face = worn('face'), hips = seen(names[B.hips]), neck = seen(names[B.head]) /* from which the head goes up */, [wide = 0, , deep = 0] = meta.size ?? []
    // Of toys and cartoons the head is the widest, or all of them is a ball.
    const head = Math.max(0.05, neck ? (face?.z ?? 0) - neck.z : 0.066, neck ? 0.8 * (this.eye / this.height - neck.y) : 0, /^to/.test(meta.style ?? '') ? Math.min(wide, deep, (wide + deep) / 2) / 2 / own : 0)
    w = { chest: fine(chest?.z ?? 0.073), back: fine(-(back?.z ?? -0.073)), breast: fine(chest?.y ?? 0.75), hips: fine(hips?.y ?? 0.52), head: fine(head), crown: fine(Math.min((neck?.y ?? 0.87) + head, 1 - 0.9 * head)), pokes: fine(neck?.z ?? 0) }; girths.set(this.modelName, w); return w
  }
  // ---- moves ----
  /** @internal */ _clip(move: string) { return this.clip(move) }
  /** must: it fails where there is none, also when can() has found that out before. Asked for many times a step, so looking for it stands by itself. */
  private clip(move: string, must = false): Baked | null { const b = this.clipOf.get(move); return b || b === null && !must ? b : this.seek(move, must) }
  private seek(move: string, must: boolean): Baked | null {
    const a = this.g.assets, md = a.model(this.modelName), fam = md.meta.rig, info: any = fam ? a.manifest[`data:rig/${fam}`] : undefined, named = this.opts.moves?.[move] ?? md.meta.instead?.[move] ?? move
    const load = (n: string): Baked | null => {
      if (fam) { const k = `${fam}/${info?.moves?.[n] ?? n}`, c = a.clip(k); if (c) return this.rig.bake(c, a.meta('clip', k)); const own = madePose(this.rig, n); if (own) return own }
      const own = md.clips.find((c) => c.name === n) ?? md.clips.find((c) => c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') === n) ?? md.clips.find((c) => { const o = OWN.find(([k]) => k === n); return o ? o[1].test(c.name) : false })
      return own ? this.rig.bake(own, md.meta.moves?.[own.name] ?? {}) : null
    }
    let b = load(named); if (!b && !must) for (const alt of INSTEAD[named] ?? []) if ((b = load(alt))) break
    if (!b && must) {
      if (!info?.moves?.[named] && !this.g.tool.catalog?.clip?.includes(`${fam}/${named}`)) for (const alt of INSTEAD[named] ?? []) if ((b = load(alt))) { this.clipOf.set(move, b); return b } fail(...this.lacks(named, `play('${named}')`))
    }
    this.clipOf.set(move, b); return b
  }
  /** Why it cannot do a move, and what to do about it. */
  private lacks(move: string, how: string): [string, string] {
    const a = this.g.assets, md = a.model(this.modelName), fam = md.meta.rig, moves: Record<string, string> = (fam && (a.manifest[`data:rig/${fam}`] as any)?.moves) || {}, all = Object.keys(moves), have = [...new Set([...all.filter((m) => a.clip(`${fam}/${moves[m]}`)), ...md.clips.map((c) => c.name)])], lib: string[] = (this.g.tool.catalog?.clip ?? []).filter((c: string) => c.startsWith(fam + '/')).map((c: string) => c.slice(fam!.length + 1))
    if (all.includes(move) || lib.includes(move)) return [`${this.label}.${how}: that move is in the library but not in this build, because your code puts its name together while running.`, `Add it to your game: game({ assets: ['${move}'], … }).`]
    if (how.startsWith('play') && this.can(move)) return [`${this.label}.${how}: that is no recording, but a move that is done.`, `Write ${this.label}.do('${move}'), with whom or what if it needs somebody or something. docs: moves.`]
    const near = closest(move, [...all, ...lib, ...have], 5); return [`${this.label}.${how}: "${this.modelName}" has no such move.`, `${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}It can: ${have.slice(0, 40).join(', ')}.`]
  }
  /** @internal A move by its name shows this recording: says so if there is none, nor anything like it. others: there are more of them, and what this skeleton has never had is not missed. */
  _misses(clip: string, move: string, others: boolean) { if (none(clip, (n) => !!this.clip(n)) && !(others && !this.known(clip))) warn(...this.lacks(clip, `do('${move}')`)) }
  /** Has the library a recording of that name for his skeleton? */
  private known(move: string) { const fam = this.rig.id; return !!(this.g.assets.manifest[`data:rig/${fam}`] as any)?.moves?.[move] || !!this.g.tool.catalog?.clip?.includes(`${fam}/${move}`) }
  /** @internal Is there something that play() shows by this name? */ _plays(move: string) { return !!this.clip(move) }
  /** Has it this move, for play() or do()? */
  can(move: string) { return !!this.clip(move) || !RECORDED.has(move) && !!this._rules.knows?.(move) }
  /** Seconds a move takes, and the moment it strikes. */
  timing(move: string) { const c = this.clip(move); return c ? { seconds: c.dur, hit: c.hit ?? c.dur * 0.4 } : { seconds: 0.5, hit: 0.2 } }
  /** Plays a move, once or in a loop: await hero.play('wave'). */
  play(move: string, o: PlayOptions = {}): Promise<void> & { action: Action } {
    check(o, 'PlayOptions', `${this.label}.play`); const c = this.clip(move, true)!, speed = o.seconds ? c.dur / o.seconds : o.speed ?? 1
    let done!: () => void; const p = new Promise<void>((r) => { done = () => { this.g.clock.woke = true; r() } }) as Promise<void> & { action: Action }
    if (c.face) this.mood.show(c.face, o.loop || o.hold ? 0 : c.dur / speed)
    p.action = this.anim.play({ clip: c, name: move, speed, loop: !!o.loop, hold: !!o.hold, upper: o.upper === true ? 1 : o.upper || 0, fadeIn: o.fade ?? 0.1, fadeOut: o.fade ?? 0.18, done, marks: (o.at ?? []).map(([t, fn]) => ({ t: t * speed, fn, hit: false })) }); return p
  }
  /** Shows calm talk smile joy stern rage effort shout pain shock sad cry laugh asleep dazed dead. seconds 0 keeps it. */
  feel(expression: string, seconds = 1.5) { this.mood.show(expression, seconds); return this }
  /** Moves its mouth, and free hands, as if talking. level: how far that is open, 0 to 1. */
  talk(seconds = 1.5, level?: () => number) {
    this.mood.show('talk', seconds); this.mood.level = level; const c = this.clip('talk'), going = this.anim.actions.find((a) => a.clip === c && !a.ending)
    if (c && !going && !this.busy && this.pacing < 0.5) { const loop = seconds > c.dur, { action } = this.play('talk', { upper: 0.8, loop }); if (loop) this.g.after(seconds, () => this.anim.stop(action, 0.3)) } return this
  }
  /** What play() shows now, or that move if it still plays. */
  playing(move?: string): string | undefined { const l = this.anim.actions; for (let i = l.length - 1; i >= 0; i--) { const a = l[i]; if (!a.ending && a.name && (!move || a.name === move)) return a.name } return undefined }
  /** Ends a play() or a dance, or only that move. */
  stop(move?: string | number, fade = 0.15) {
    if (typeof move === 'number') { fade = move; move = undefined } if (!(fade >= 0) || move !== undefined && typeof move !== 'string') fail(`${this.modelName}.stop() was given ${String(move ?? fade)}.`, "hero.stop() ends every move, hero.stop('dance') that one, hero.stop('dance', 0.4) in 0.4 seconds.")
    this.skills.by?.quits(move); if (move === undefined) this.anim.stop(undefined, fade); else for (const a of [...this.anim.actions]) if (a.name === move) this.anim.stop(a, fade)
  }
  /** Is a whole-body move playing? */
  get busy() { return !!this._rules.busy || this.anim.actions.some((a) => !a.ending && a.upper < 0.5 && !a.loop) }

  // ---- walking ----
  /** Walks or runs that way for this step: call it on every one. Length 0..1 sets how fast. */
  move(dir: { x: number; z: number }, run = true) { this._rules.move(dir, run) }
  get grounded() { return this.mover.grounded }
  /** Flat speed, in m/s. */
  get pacing() { return Math.hypot(this.vel.x, this.vel.z) }
  /** What it drives or rides. */
  get vehicle(): Vehicle | undefined { const v = this.parent as Vehicle | undefined; return v?.rider === this ? v : undefined }
  /** Whom or what it carries just now: a friend on its back, a crate. hero.carries === friend; friend.carriedBy === hero. */ get carries(): Entity | undefined { return cargoOf(this) }
  /** What it is doing. */
  get doing() { return this.skills.doing }
  // By the names of the moves (motion/law.ts).
  /** Does a move as a player would: hero.do('sit', bench). False: it cannot be, or was given up. */
  do(move: string, at?: Entity | LevelThing): Promise<boolean> { return this._rules.do?.(move, at && 'entity' in at ? at.entity : at) ?? Promise.resolve(false) }
  /** Why the last do() of a move was false: hero.why('hug'). */
  why(move: string): string { return this._rules.why?.(move) ?? 'these rules know no moves by name' }
  /** Metres: how high the edge of a wall may be that it gets over by one leap, hero.climbs(), and with a leg up by a friend: hero.climbs(bear). A wall between the two takes both of them. */
  climbs(friend?: Entity): number { return this._rules.climbs?.(friend) ?? this.jumpHeight }
  /** @internal The move he makes now: its name, its beat and how long it has lasted. */ get motion(): { name: string; beat: string; t: number } { return this._rules.motion ?? this.cues.now.body }
  /** @internal Is he in that move, or was he within so many seconds? */ did(move: string, seconds = 0) { return this._rules.did?.(move, seconds) ?? this.motion.name === move }
  /** @internal What a hand holds on to: a thing, or true for what is no thing. */ holds(hand: 'left' | 'right') { const h = this.cues.now.holds[hand === 'left' ? 'handL' : 'handR'], on = h?.grip.host; return h ? on && 'matrix' in on ? on.e : on ?? true : undefined }
  /** @internal */ _fresh() { this._rules.fresh() }
  /** Jumps, if it can. how goes to on('jump'): 'ground', 'air', 'wall' …. */
  jumpUp(height = this.jumpHeight, how = 'ground') { return this._rules.leap(height, how) }
  /** @internal */ _level(x: number, z: number) { return this._swims(x, z, this.height, 0.35) }
  /** A dash, or a roll that cannot be hurt. */
  dash(o: { dir?: { x: number; z: number }; speed?: number; seconds?: number; move?: string; safe?: number; drag?: number } = {}) { return this._rules.dash(o) }
  sprinting = false
  /** @internal This step is not the one that is shown: the world comes to what was seen already, or what was foreseen is played over (net/hub/ahead.ts). */ _dark = false
  private leftY = NaN; /** @internal Steps in a row in which it was lifted; above nine it counts. */ lifted = 0
  /** @internal */ _move(dt: number) {
    // Somebody else sets its height, step after step: it is moved by hand.
    this.lifted = Math.abs(this.pos.y - this.leftY) > 1e-4 && !this.mover.grounded ? Math.min(30, this.lifted + 1) : Math.max(0, this.lifted - 3); if (this.lifted > 9) this.vel.y = Math.max(this.vel.y, -1); this._rules.step(dt); this.nerves?.step(dt); this.leftY = this.pos.y; if (!this._dark) this._look.count?.(dt)
  }
  /** @internal Has gone through an opening and was turned by so many radians: what is written down of the last steps goes with him, so he runs on in the same stride. */
  _through(gate: Gate, turn: number) {
    const { before, now } = this.cues, half = this.height / 2, on = (p: V3) => { _v.set(p.x, p.y + half, p.z); gate.place(_v); p.x = _v.x; p.y = _v.y - half; p.z = _v.z }, way = (p: V3) => { gate.way(_v.set(p.x, p.y, p.z)); p.x = _v.x; p.y = _v.y; p.z = _v.z }
    for (const q of [before, now] as Note[]) { on(q.pos); on(q.eyes); way(q.vel); way(q.push); way(q.wind); q.yaw = wrapAngle(q.yaw + turn); if (!gate.flat && !gate.other.flat) { way(q.floor.out); way(q.floor.push) } } now.still = true; now.leaps++ /* what holds on to the world lets go */; this._rules.through?.(gate)
    if (Math.hypot(this.vel.x, this.vel.z) > this.speed && !this.mover.grounded && !this.carriedBy) this.skills.keep = 9 // flung out of a wall he flies on, wherever the stick points
  }
  /** @internal When everybody has moved: writes down what a look may know, also of those who are carried. */ _tell() { this._rules.tell(this.cues.next(this, this.lifted > 9)) }
  /** Does deep water carry it? */ swimming = false
  /** @internal keeps bodies from standing inside each other */ _apart(o: Character) {
    if (!this.weight || !o.weight || paired(this, o)) return
    const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, foes = !this.player && !o.player && this.alive && o.alive && !!(this as any).brain && !!(o as any).brain && /^real_/.test(this.modelName), r = (this.radius + o.radius) * (foes ? 1.5 : 0.94) /* long arms need room */, d2 = dx * dx + dz * dz
    if (d2 >= r * r || !this.weight || !o.weight || Math.abs(this.pos.y - o.pos.y) > Math.max(this.height, o.height) * 0.8) return
    const d = Math.sqrt(d2) || 1e-3, push = (r - d) * (foes ? 0.08 : 0.35), a = this.weight, b = o.weight, k = b / (a + b), x = d2 < 1e-8 ? 1 : dx / d, z = d2 < 1e-8 ? 0 : dz / d
    this.pos.x += x * push * k; this.pos.z += z * push * k; o.pos.x -= x * push * (1 - k); o.pos.z -= z * push * (1 - k)
  }
  /** How hard it is to push aside; 0: a ghost. */ weight = 1
  /** Turns its head to a place or an entity, or ahead again. */
  look(at?: Place) { this.watching = at }
  /** @internal What it does while a game moves it by hand. */ get perch() { return this._look.perch }
  /** @internal How often it was put somewhere at once, without a way there: the cue asks. */ _put = 0; _snap() { super._snap(); this._put++ }
  /** @internal */ _place(alpha: number) { super._place(alpha); this.pivot.position.y = this.mover.lift }
  /** @internal Metres that his eyes are lower than when he stands, for a view through them. */ get _sunk() { return this.parent ? 0 : this._rules.sunk ?? 0 }
  /** @internal Metres to the nearest eye. */ far = 0
  /** @internal draws it: often when d metres from the nearest eye are few, rarely when they are many, never when out of sight */
  _animate(dt: number, d: number, seen: boolean, frame: number, again = false) {
    if (!again) this._look.place?.(dt); const Q = this.g.render.quality, near = d < (Q.view < 1 ? 26 : 55); this.far = d
    // Nobody pays for those who cannot be seen. Their shadow may still fall into the picture when they stand close by.
    // Seen from above, a player who steps behind a wall stays visible as a soft shape.
    const veil = this.player ? this.veil.update(dt) : 0, from = this.shades[0] as SkinnedMesh | null
    if (veil && from && this.ghosted !== from) { this.hidden[0]?.removeFromParent(); this.ghosted = from; this.model.add(this.hidden[0] = hiddenBody(from)); this._ob.traverse((x) => { if ((x as Mesh).isMesh && x !== this.hidden[0]) x.renderOrder = 2 }) }
    if (this.hidden.length) showHidden(this.hidden, veil, this.veil.color)
    this.levels[this.lv].visible = seen; const shade = this.shades[this.lv]; if (shade) shade.visible = near && (seen || d < 14); if (!seen && (!this.unseen || (frame + this.id) % 16 === 0 /* somebody may have given it one meanwhile */)) { this.unseen = true; this.shines = false; this.pivot.traverse((x) => { if ((x as any).isLight) this.shines = true }) } this.pivot.visible = seen || this.shines || !!shade?.visible; if (!seen) return
    const far = d / Math.max(0.6, this.height) * (Q.name === 'low' ? 1.7 : Q.view < 1 ? 1.3 : 1) * this.dense, lv = Math.min(this.levels.length - 1, far > 26 ? 2 : far > 11 ? 1 : 0); if (lv !== this.lv && lv >= 0) { this.levels[this.lv].visible = false; if (shade) shade.visible = false; this.levels[this.lv = lv].visible = true; if (this.shades[lv]) this.shades[lv]!.visible = near } const every = d > 60 ? 4 : d > 32 ? 2 : 1; if (!this.unseen && (frame + this.id) % every) return
    if (this.unseen) { this.unseen = false; this.pivot.updateWorldMatrix(true, true); this._look.snap?.() } const { before, now } = this.cues; this._look.frame(before, now, this.g.alpha, dt * every, careFor(this, d / Math.max(0.6, this.height), Q.name === 'low' || Q.view < 1)); if (far < 9 * this.dense) { this.mood.update(dt * every); if (this.pets) for (const p of this.pets.values()) p.update(dt * every) }
  }
  /** @internal Nobody has seen him in the last picture. */ unseen = false; /** Carries a lamp, whose light may fall into the picture when the hand does not. */ private shines = false
  /** @internal Breath, twitches, jolts and falls of realistic bodies. */ nerves?: Nerves
  /** Comes only while nobody looks, else frozen in a pose: it.statue({ damage: 35 }). No brain. */
  statue(o: StatueOptions = {}) { if (!this.nerves) fail(`${this.label}.statue(): only the realistic ones can do this.`, "Use g.character('real_frozen', …) or 'real_mannequin'."); makeStatue(this, this.nerves!, o); return this }
  /** Hunts under the ceiling until cling(false): crawler, pall, stilt. */
  cling(on = true) { if (!this.nerves) fail(`${this.label}.cling(): only the realistic creatures can do this.`, "Use g.character('real_crawler', …), 'real_pall' or 'real_stilt'."); this.nerves!.hold(on); return this }
  /** @internal */ get clinging() { return !!this.nerves?.clinging }

  // ---- hands ----
  /** Puts something in a hand or on the body: hero.hold('right', sword). Nothing empties it. */
  hold(slot: HoldPlace, what?: Held | Entity | null, o: HeldOptions = {}): Object3D | undefined {
    if (!Object.hasOwn(HOLDS, slot)) fail(`${this.label}.hold('${slot}'): there is no such place.`, suggest(String(slot), Object.keys(HOLDS))); slot = HOLDS[slot]
    /* What was there goes only when it is clear that the new thing can be held. */ const drops = () => { const had = this.held.get(slot); if (had) { had.removeFromParent(); this.held.delete(slot); this.pets?.delete(had); this.lets(had.userData.entity) } }; if (!what) { drops(); return }
    if (what instanceof Entity) { if (what !== this) drops(); return this.takes(slot, what, o) } let mesh: Object3D, how: string | undefined, pet: AnimationMixer | undefined; if (typeof what === 'string') { const md = this.g.assets.model(what, 'hold'); mesh = md.root.clone(true); how = md.meta.hold; for (const c of [...mesh.children]) if (/_lod\d$/.test(c.name)) mesh.remove(c); const idle = md.meta.rig && this.g.assets.clip(`${md.meta.rig}/idle`); if (idle) { const m = pet = new AnimationMixer(mesh); m.clipAction(idle).play(); m.update(fxRng.range(0.1, 1)) } } else mesh = heldObject(what, `${this.label}.hold('${slot}')`)
    drops(); if (o.pos) mesh.position.fromArray(o.pos); if (o.rot) mesh.rotation.set(...o.rot); if (o.scale) mesh.scale.multiplyScalar(o.scale)
    const item = this._grip(slot, mesh, how, typeof what === 'string' ? what : mesh.name || 'something of its own'); if (item && pet) (this.pets ??= new Map()).set(item, pet) /* a parrot of the library breathes */; return item
  }
  /** An entity goes along as his child: it has no body of its own any more until he lets go of it. */
  private takes(slot: HoldPlace, e: Entity, o: HeldOptions) {
    if (e === this) fail(`${this.label}.hold(): nobody holds himself.`, 'Give another entity.'); const item = this._grip(slot, e.object, undefined, e.label); if (!item) return; if (e.parent !== this) { e.parent = this; this.children.push(e) } e.body?.remove(); e.body = undefined
    e.pos.fromArray(o.pos ?? [0, 0, 0]); e.setRot(o.rot ?? 0); if (o.scale) e.scale.multiplyScalar(o.scale); e._snap(); e._place(1); item.userData.entity = e; return item
  }
  /** Lets go of an entity: it stands beside him. Not where the hand is drawn, for that differs from machine to machine. */
  private lets(e?: Entity) { if (!e?.alive || e.parent !== this) return; e.parent = undefined; const i = this.children.indexOf(e); if (i >= 0) this.children.splice(i, 1); this.g.scene.add(e._ob); e.pos.copy(this.local(this.radius + 0.3, 0, 0.2)); e._snap() }
  /** @internal Puts any object in a hand. how says how it is held: gun, long, bow, shield, one, two. */
  _grip(slot: HoldPlace, mesh: Object3D, how: string | undefined, name: string): Object3D | undefined {
    const old = this.held.get(slot); if (old) { old.removeFromParent(); this.held.delete(slot) }
    const item = new Object3D(); item.add(mesh); item.userData.carried = true
    const meta = this.g.assets.meta('model', this.modelName)!, at = slot === 'right' && (how === 'gun' || how === 'long') || slot === 'left' && (how === 'bow' || how === 'shield') ? how : slot, so = meta.sockets?.[at] ?? meta.sockets?.[slot] ?? this.spot(slot), B = this.rig.bones, i = so?.bone !== undefined ? this.rig.index.get(so.bone) ?? -1 : slot === 'right' ? B.handR : slot === 'left' ? B.handL : slot === 'head' ? B.head : B.chest
    if (i < 0) { warn(`${this.label} has no ${slot === 'back' ? 'back' : slot + ' hand'} to hold "${name}".`, 'Pick another character or leave it out.'); return }
    if (so?.pos) item.position.fromArray(so.pos); if (so?.rot) item.quaternion.fromArray(so.rot)
    const bone = this.anim.bones[i]; bone.updateWorldMatrix(true, false); const k = bone.getWorldScale(_v).x / this._ob.getWorldScale(_w).x || 1; item.scale.setScalar(so?.scale ?? (/^toy/.test(name) && /^toy/.test(meta.rig ?? '') ? this.fit / k : 1 / k)) // toy things were made for toy hands
    item.traverse((x) => { const m = x as Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false } }); item.name = name; bone.add(item); this.held.set(slot, item); return item
  }
  /** @internal Something else in a hand for a while, a spade for a square: gives what it is there, and puts back what was there before unless somebody has changed it meanwhile. */
  _borrow(slot: 'right' | 'left', what: Held, o?: HeldOptions): { item?: Object3D; back(): void } {
    const was = this.held.get(slot), bone = was?.parent; was?.removeFromParent(); this.held.delete(slot); const item = this.hold(slot, what, o)
    return { item, back: () => { if (this.held.get(slot) !== item) return; this.hold(slot); if (was && bone) { bone.add(was); this.held.set(slot, was) } } }
  }
  /** Where something is worn of which the model says nothing: beside a joint, upright as he stands at rest. */
  private spot(slot: HoldPlace): { bone: string; pos: number[]; rot: number[] } | undefined {
    const w = WORN[slot]; if (!w) return; const { root, meta } = this.g.assets.model(this.modelName), B = this.rig.bones, i = w[0].startsWith('clavicle') ? this.rig.parent[B[w[0] === 'clavicleL' ? 'armL' : 'armR']] ?? -1 : B[w[0]] ?? -1, bone = root.getObjectByName(this.rig.names[i] ?? ''); if (!bone) return
    root.updateMatrixWorld(true); const m = new Matrix4().copy(root.matrixWorld).invert().multiply(bone.matrixWorld), at = new Vector3().setFromMatrixPosition(m), q = new Quaternion(), h = (meta.tall ?? this.height) as number, from = w[0].startsWith('clavicle') ? this.rig.names[B[w[0] === 'clavicleL' ? 'armL' : 'armR']] : undefined, other = from && root.getObjectByName(from); if (other) at.setFromMatrixPosition(new Matrix4().copy(root.matrixWorld).invert().multiply(other.matrixWorld))
    m.decompose(_w, q, _v); at.x += w[1] * h; at.y += w[2] * h; at.z += w[3] * h; return { bone: bone.name, pos: at.applyMatrix4(m.invert()).toArray(), rot: q.invert().toArray() }
  }
  /** What it holds there. */
  holding(slot: HoldPlace): Object3D | undefined { return this.held.get(HOLDS[slot]) }
  /** Where its head, handL, shinR … or any bone is. */
  part(name: string, out = new Vector3()) {
    const { bones, index, info, names } = this.rig, role = PARTS[name] ?? name, i = bones[role] ?? index.get(info?.bones?.[role] ?? role) ?? -1; if (i >= 0) return this._look.plain && this.g._inTick ? this._look.plain(this.cues.now, names[i], out) : this.anim.bones[i].getWorldPosition(out)
    if (!(role in bones) && !LIMBS.includes(role)) fail(`${this.label}.part('${name}'): nobody has a part of that name.`, `${closest(name, [...LIMBS, ...Object.keys(PARTS), ...names]).length ? suggest(name, [...LIMBS, ...Object.keys(PARTS), ...names]) + ' ' : ''}There are: head neck chest belly hips, and with L or R: shoulder arm forearm hand thigh shin foot toe; bones go by their own names.`)
    return out.copy(this.pos).setY(this.pos.y + this.height * 0.6)
  }
  /** Shows or hides a named part, such as a cape or helmet. */
  wear(part: string | number, on = true) {
    if (typeof part === 'number') return super.wear(part)
    const names: string[] = [], src = this.g.assets.model(this.modelName).root; src.traverse((x) => { if ((x as Mesh).isMesh) names.push(x.parent !== src && (x.parent as any)?.isGroup ? x.parent!.name : x.name) })
    const hits = [...new Set(names.map((n) => n.replace(/_lod\d$/, '')))].filter((n) => n.toLowerCase().includes(part.toLowerCase())); if (!hits.length) { warn(`${this.label} has no part called "${part}".`, `Its parts: ${names.join(', ')}.`); return this }
    for (const n of hits) on ? this.off.delete(n) : this.off.add(n)
    // The shared animation rig can omit bones unique to this model, such as the pigtails.
    // Use the whole live skeleton, leaving out any bones of things it holds.
    const copy = cloneSkinned(src), bones = new Map<string, Bone>(), mats = new Map<string, any>(), held = new Set(this.held.values())
    const collect = (o: Object3D) => {
      if (held.has(o)) return
      if ((o as Bone).isBone) bones.set(o.name, o as Bone)
      const m = o as SkinnedMesh; if (m.isSkinnedMesh) mats.set((m.material as any).name, m.material)
      for (const child of o.children) collect(child)
    }
    collect(this.model)
    for (const m of skinnedIn(copy)) { m.skeleton.bones = m.skeleton.bones.map((b) => bones.get(b.name) ?? b); m.material = mats.get((m.material as any).name) ?? (m.material as any).clone() /* what he had off has none of his own yet */ }
    this.lv = 0; this.dress(copy); this.mood.redress(this.model); return this
  }
  private off = new Set<string>()
  /** Middle of the body. */
  get center() { const p = this.parent ? this.place : this.pos; return new Vector3(p.x, p.y + this.height * 0.55, p.z) }
  /** Where the eyes are. */
  get eyes() { const L = (this.peek ?? 0) * 0.42, p = this.parent ? this.place : this.pos; return new Vector3(p.x - Math.cos(this.yaw) * L, p.y + this.eye * (this.swimming ? 0.2 : this.crouching ? 0.65 : 1), p.z + Math.sin(this.yaw) * L) }
  /** Where it aims: along the view in first and third person, else ahead. */
  get aim() { return this.player && !this.player.bot && this.player.input.sight || this.forward }

  // ---- harm ----
  private _last?: Hurt
  /** Adds speed, whatever moves it. */
  push(v: Vector3 | [number, number, number]) { this._rules.thrown(toSpeed(v, `${this.label}.push`, _v)) }
  /** @internal */ _afterHurt(info: Hurt) {
    this._last = info
    if (info.soft) return; this.g.flashEntity?.(this, info); this.nerves?.hit(info); if (this.alive) this.nerves?.cry('hurt'); if (this.alive) this._rules.struck(info)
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
  _dispose() { this._look.snap?.() /* what lies on the ground for his sake goes with him */; const { torches } = this.g; torches?.get(this)?.remove(); torches?.delete(this); this._fp?.dispose(); this._fp = undefined; this.model.traverse((x) => (x as SkinnedMesh).skeleton?.dispose()) }
  /** Brings it back to life. */
  revive(hp = this.maxHp) { this.removeTag('corpse'); this.nerves?.rise(); this.model.position.y = 0; this.alive = true; this.hp = hp; this.rooted = 0; this.anim.stop(undefined, 0.2); if (this.body) for (const c of this.body.colliders) c.setEnabled(true); return this }
}

declare module '../game' {
  interface Game {
    /** A person or animal with a skeleton: walks, runs, jumps, fights, talks. With control: true the player steers it and the camera follows. */
    character(model: string, o?: CharacterOptions): Character
    /** @internal */ flashEntity?(e: Entity, info: Hurt): void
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
    ;(this as Plugin).postTick = (gg) => { stepRiders(gg); stepToys(gg); stepPairs(gg); apart(gg); const list = gg.entities; for (let i = 0; i < list.length; i++) { const e = list[i]; if (!e.asleep && e instanceof Character) e._tell() } }
    const apart = (gg: Game) => {
      const list = gg.entities.filter((e) => !e.asleep && e instanceof Character && e.alive && !e.parent) as Character[]
      if (list.length < 2) return
      const cells = new Map<number, Character[]>()
      for (const c of list) { const k = Math.floor(c.pos.x / 2.5) * 73856093 ^ Math.floor(c.pos.z / 2.5) * 19349663; const l = cells.get(k); l ? l.push(c) : cells.set(k, [c]) }
      for (const c of list) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = cells.get((Math.floor(c.pos.x / 2.5) + i) * 73856093 ^ (Math.floor(c.pos.z / 2.5) + j) * 19349663); if (l) for (const o of l) if (o.id > c.id) c._apart(o) }
    }
    /** Whom the cameras see. again: one of them has jumped since. */
    const look = (gg: Game, dt: number, again: boolean) => {
      const { eyes } = gg.render, { gates } = gg.physics
      for (const e of gg.entities) if (e instanceof Character && !(e.asleep && e.unseen) /* he rests far away, and is out of the picture already */ && !(again && (!e.unseen || !e.visible))) { const at = e.drawnAt /* also of one who sits in something */; let d = eyes.far(at); _s.center.copy(at); _s.center.y += e.height / 2 + (e.nerves?.clung ?? 0); _s.radius = e.height * 1.1 + 1.5; let seen = e.visible && (eyes.sees(_s.center.x, _s.center.y, _s.center.z, _s.radius) || eyes.near(_s.center) < 8); if (!seen && e.visible && gates?.all.length && gates.second(_s.center, e.height * 1.2, _v)) { seen = eyes.sees(_v.x, _v.y, _v.z, _s.radius); d = eyes.far(_v) } if (seen || !again) e._animate(dt, d, seen, frame, again) }
    }
    ;(this as Plugin).frame = (gg, dt) => { frame++; look(gg, dt, false) }; (this as Plugin).draw = (gg) => { if (gg.render.jumped) look(gg, 0, true) }
  },
}
