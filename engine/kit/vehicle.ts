// Arcade vehicles. The handling is ours: rays find the ground, the numbers in VEHICLES say how it drives, and a slippery
// rounded box lets the physics engine sort out walls, traffic and crates, so glancing blows glance and weight counts.
import RAPIER from '@dimforge/rapier3d-compat'
import { Box3, Group, Object3D, Quaternion, Vector3, type Material } from 'three'
import type { Game, Plugin } from '../game'
import type { Paint } from '../gpu/draw'
import { GLOBALS } from '../gpu/globals'
import { Entity, standing, type EntityOptions, type Hurt } from '../core/entity'
import { check, closest, fail, guard, pickNamed, warn } from '../core/errors'
import { clamp, damp, lerp, smooth, toVec, wrapAngle, yawOf, type Place } from '../core/math'
import { Body, GROUPS } from '../physics/physics'
import { Player } from '../input/input'
import { t } from '../ui/lines'
import type { CameraMode, CameraOptions, CameraRig } from '../render/camera'
import { Sculpture } from '../render/sculpt'
import { buildVehicle, flame, type VehicleModelOptions, type VehicleRig, type WheelRig } from './garage/model'
import type { Nimble } from '../char/skills'
import { Boarding } from './garage/board'
import { Damage } from './garage/dents'
import { WheelFx } from './garage/fx'
import { Juice } from './garage/juice'
import { SideMirrors } from './garage/mirrors'
import { trackOf, type Track, type TrackNear } from '../world/track'

export * from './garage/model'
import { Beams, hullOf, kinds, lightsOf, MotorModel, motorsEnd, motorsFrame, motorsLater, parkMotor, type MotorLights } from './garage/motor'
export { Motor, MotorModel, type MotorLights } from './garage/motor'

export type VehicleKind = 'kart' | 'car' | 'racer' | 'truck' | 'buggy' | 'bike' | 'hover' | 'board' | 'tank' | 'boat' | 'plane' | 'heli' | 'ship'

/** How a kind of vehicle drives. Any of these can be given to g.vehicle, and changed while playing through v.tune. */
export interface TuningOptions {
  /** Top speed in metres per second. 28 is a quick kart, 45 a sports car. */
  speed?: number
  /** Seconds from standing still to top speed. */
  accel?: number
  /** Slowing down when braking, in metres per second squared. */
  brake?: number
  /** How fast it turns at speed, in radians per second. */
  turn?: number
  /** Radius of its tightest circle at walking pace, in metres. 0 turns on the spot. */
  circle?: number
  /** How firmly the tyres hold: 12 is on rails, 6 slides a little, 2 floats. */
  grip?: number
  /** Kilograms. The heavier one wins a shove. */
  weight?: number
  /** How strongly it turns in a drift compared with normal steering. 0 cannot drift. */
  drift?: number
  /** Drifting charges a boost in three stages, released when the drift ends. */
  charge?: boolean
  /** Extra speed while boosting: 0.3 is 30 % more. */
  boost?: number
  /** Seconds of boost in a full tank for the boost button. 0 has no tank. */
  nitro?: number
  /** Upward speed of the hop that starts a drift, or of a jump on a board. */
  hop?: number
  /** 0 bogs down off the road, 1 does not mind. */
  offroad?: number
  /** How much hills slow it and speed it up: 0 not at all, 1 like a ball. */
  slope?: number
  /** Metres its wheels reach down to follow bumps and crests before it leaves the ground. */
  travel?: number
  /** Leans out of (or, below 0, into) corners: radians at full cornering. */
  lean?: number
}
export type Tuning = Required<TuningOptions>
type Row = [speed: number, accel: number, brake: number, turn: number, circle: number, grip: number, weight: number, drift: number, charge: boolean, boost: number, nitro: number, hop: number, offroad: number, slope: number, travel: number, lean: number]
const COLUMNS: (keyof Tuning)[] = ['speed', 'accel', 'brake', 'turn', 'circle', 'grip', 'weight', 'drift', 'charge', 'boost', 'nitro', 'hop', 'offroad', 'slope', 'travel', 'lean']
const ROWS: Record<VehicleKind, Row> = {
  //      speed accel brake turn circle grip weight drift charge boost nitro hop offroad slope travel lean
  kart:   [28, 2.3, 38, 1.5, 3.2, 11, 260, 1, true, 0.32, 0, 2.7, 0.12, 0.3, 0.16, 0.07],
  car:    [44, 4.6, 32, 1.05, 5.5, 8.5, 1300, 0.95, false, 0.28, 3, 0, 0.3, 0.4, 0.24, 0.07],
  racer:  [64, 4.4, 52, 1.0, 7, 14, 720, 0.8, false, 0.22, 3, 0, 0, 0.3, 0.1, 0.02],
  truck:  [32, 6.5, 24, 0.85, 8, 7, 5200, 0.8, false, 0.25, 3, 0, 0.6, 0.5, 0.45, 0.12],
  buggy:  [34, 3, 30, 1.35, 4.4, 6.2, 720, 1, true, 0.3, 0, 0, 0.95, 0.45, 0.42, 0.13],
  bike:   [48, 3, 34, 1.2, 4, 12, 230, 0.9, true, 0.3, 0, 0, 0.35, 0.35, 0.22, -0.85],
  hover:  [42, 3.2, 26, 1.25, 5, 3.4, 520, 1, true, 0.35, 0, 0, 1, 0.25, 0.5, -0.32],
  board:  [21, 3.4, 16, 1.8, 2, 8, 85, 1, true, 0.35, 0, 6.2, 0.2, 1, 0.14, -0.45],
  tank:   [12, 2.4, 26, 1.15, 0, 15, 16000, 0, false, 0.3, 0, 0, 0.9, 0.5, 0.35, 0.03],
  boat:   [27, 3.6, 11, 1.05, 6, 1.9, 950, 0.95, true, 0.3, 0, 0, 1, 0.2, 0.3, -0.26],
  plane:  [58, 5, 20, 1.15, 9, 3.2, 900, 0, false, 0.45, 4, 0, 0.5, 0.5, 0.2, 0],
  heli:   [32, 2, 20, 1.7, 0, 2, 1600, 0, false, 0.4, 0, 0, 1, 0, 0.2, 0],
  ship:   [70, 2, 30, 1.7, 0, 1.6, 4000, 0, false, 0.6, 5, 0, 1, 0, 0.2, 0],
}
/** The numbers behind every kind of vehicle. */
export const VEHICLES = Object.fromEntries(Object.entries(ROWS).map(([k, r]) => [k, Object.fromEntries(COLUMNS.map((c, i) => [c, r[i]]))])) as any as Record<VehicleKind, Tuning>

/** What the ground does to a vehicle, and what flies up from it. */
export interface SurfaceDef { grip: number; speed: number; rough: number; mark: string; dust: string | null }
export const SURFACES: Record<string, SurfaceDef> = {
  road: { grip: 1, speed: 1, rough: 0, mark: '#08080a', dust: null },
  boards: { grip: 0.95, speed: 1, rough: 0.12, mark: '#1a120b', dust: null },
  dirt: { grip: 0.8, speed: 0.97, rough: 0.35, mark: '#3b2615', dust: '#b08a62' },
  path: { grip: 0.85, speed: 0.95, rough: 0.3, mark: '#3b2c1c', dust: '#b59a76' },
  grass: { grip: 0.72, speed: 0.52, rough: 0.6, mark: '#33301a', dust: '#8c9a5c' },
  sand: { grip: 0.66, speed: 0.5, rough: 0.45, mark: '#7d6440', dust: '#e2c892' },
  packed: { grip: 0.84, speed: 0.98, rough: 0.2, mark: '#97794f', dust: '#e2c892' },
  snow: { grip: 0.6, speed: 0.55, rough: 0.4, mark: '#8fa9cc', dust: '#dbe9ff' },
  piste: { grip: 0.62, speed: 1, rough: 0.12, mark: '#6f93c6', dust: '#dbe9ff' },
  ice: { grip: 0.26, speed: 1, rough: 0, mark: '#cfe4f4', dust: null },
  oil: { grip: 0.16, speed: 1, rough: 0, mark: '#050507', dust: null },
  mud: { grip: 0.5, speed: 0.45, rough: 0.6, mark: '#22170e', dust: '#4d3826' },
  leaves: { grip: 0.68, speed: 0.6, rough: 0.4, mark: '#3a2413', dust: '#b5622c' },
  gravel: { grip: 0.7, speed: 0.72, rough: 0.55, mark: '#4b463f', dust: '#a8a098' },
  ash: { grip: 0.7, speed: 0.6, rough: 0.35, mark: '#1a1617', dust: '#5c5254' },
  crystal: { grip: 0.6, speed: 0.85, rough: 0.3, mark: '#8a7fb8', dust: '#d9d0ff' },
  rock: { grip: 0.85, speed: 0.75, rough: 0.7, mark: '#2b2a29', dust: '#9a948c' },
  water: { grip: 0.45, speed: 0.45, rough: 0.2, mark: '#000000', dust: '#e9f6ff' },
}
/** What flies up from there: a path through snow is trodden snow. */
export const soilAt = (g: Game, surface: string): SurfaceDef => { const d = SURFACES[surface] ?? SURFACES.road; return surface === 'path' && (g as any).land?.biome === 'snow' ? { ...d, mark: SURFACES.snow.mark, dust: SURFACES.snow.dust } : d }

export interface VehicleOptions extends EntityOptions, TuningOptions {
  /** What it is. Decides how it moves and, without a model, how it looks. Default 'kart'. */
  kind?: VehicleKind
  /** Who drives: true for the person at this device, or a Player. Leave it out and drive it with v.drive({ gas: 1, steer: 0.3 }). */
  control?: boolean | Player
  /** How the player's camera follows. Default suits the kind. false leaves the camera alone. */
  camera?: CameraMode | CameraOptions | false
  /** Holds the accelerator by itself. Default 'touch': only for players on a touch screen, and not with somebody at the wheel who can get out (interact): then a thumb on the stick drives. */
  auto?: boolean | 'touch'
  /** Multiplies how hard it accelerates. */
  power?: number
  /** Who sits in it: a built-in driver by name ('cat', 'robot', 'ace' …), true for any of them, false for nobody, or your own character. */
  driver?: boolean | string | Entity
  /** Paint. */
  color?: any
  /** Second colour. */
  accent?: any
  /** Shape of the built model: a name from ./geco docs vehicles, or leave it to the seed. */
  style?: string
  /** A realistic vehicle of the library as its body, with springs, sound and speed to match: 'real_pickup', 'real_bus' … */
  body?: string
  /** Rust, dirt and dents of a realistic body: 0 is new, 1 a hulk. */
  wear?: number
  /** Blows dent a realistic body, its doors and lids come loose and fly off, its lamps go out. v.damage says how much it has suffered, v.mend() makes it new. Default false. */
  breaks?: boolean
  /** Lamps of a realistic body: true for head and tail lights, or { head, tail, hazard, alarm … }. Brake and reversing lights come by themselves. */
  lights?: boolean | MotorLights
  /** Racing number. */
  number?: number | string
  /** Picks the shape and details when no style is given. */
  seed?: number | string
  /** Ship and plane: 'look' flies where the player looks (mouse, right stick, thumb), 'stick' steers with the stick. Default 'look' for a ship and for a plane once it is armed. */
  steerBy?: 'look' | 'stick'
  /** Ship: share of its top speed it keeps with hands off the stick, 0 to 1. Default 0, and 0.6 once it is armed. */
  cruise?: number
  /** Takes hits before its health does, and fills up again by itself after four quiet seconds. */
  shield?: number
  /** Plane and ship: pulling the stick back climbs, as in a real cockpit. */
  invert?: boolean
  /** Where the engines of your own model burn, as [x, y, z] in its own space. */
  jets?: [number, number, number][]
  /** Skid marks, smoke, sparks and flames. Default true. */
  effects?: boolean
}
/** What drives a vehicle on a step. */
export interface DriveOptions {
  /** Accelerator, 0..1. */
  gas?: number
  /** Brake, then reverse, 0..1. */
  brake?: number
  /** -1 left, 1 right. */
  steer?: number
  /** Holding it hops into a drift; letting go releases the charge. A ship or plane keeps its course while its nose turns freely. */
  drift?: boolean
  /** Uses the boost tank. */
  boost?: boolean
  /** Nose up (1) or down (-1): plane, ship, heli forward. */
  pitch?: number
  /** Climb (1) or sink (-1): heli and ship. */
  lift?: number
  /** Ship, plane: 1 rolls aside to the right, -1 to the left. Shots miss it while it rolls, and missiles lose it. */
  roll?: number
}

/** Seconds of drifting for each stage of charge. */
export const DRIFT_STAGES = [0.75, 1.7, 3]
const MINI = [[0.65, 0.8], [1.15, 1], [1.8, 1.2]]
const F = new Vector3(), R = new Vector3(), U = new Vector3(), N = new Vector3(), P = new Vector3(), A = new Vector3(), B = new Vector3(), Y = new Vector3(0, 1, 0), _q = new Quaternion(), _p = new Quaternion()
const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
const axes = (q: Quaternion) => { F.set(0, 0, 1).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); R.crossVectors(F, U) }
/** Turns q about a world axis. */
const spin = (q: Quaternion, axis: Vector3, angle: number) => { if (angle) q.premultiply(_q.setFromAxisAngle(axis, angle)).normalize() }
/** Turns q so that its up moves part of the way to n. */
const tilt = (q: Quaternion, n: Vector3, k: number) => { A.set(0, 1, 0).applyQuaternion(q); _q.setFromUnitVectors(A, n); _p.identity().slerp(_q, k); q.premultiply(_p).normalize() }

/** Turns the view of whoever sits at this device; the way it looks then travels with the input, to every machine. A script that holds the stick turns it just the same. */
const turnView = (p: Player, x: number, y: number) => { if (!p.local || p.bot || !x && !y) return; p.camera.turn(x, y); if (p.input.isForced) p.input.set({ yaw: p.camera.yaw, pitch: p.camera.pitch }) }
/** What a vehicle bumps into: everything but walkers. After a hit it slips through other vehicles for a moment, so that nobody is pushed about while helpless. */
const MEETS = ((256 << 16) | (0xffff & ~4)) >>> 0, SLIPS = ((256 << 16) | (0xffff & ~4 & ~256)) >>> 0
/** Seconds a roll takes. */
const ROLL = 0.62
/** What can be sat in: a vehicle, or what moves by rules of the game's own (kit/actor). */
type Seat = Entity & { rider?: Entity; player?: Player; leave(): Entity | undefined; control(p: false): unknown }
/** What somebody sits in, if they do. */
export const seatOf = (e: Entity): Seat | undefined => { const s = e.parent as Seat | undefined; return s?.rider === e ? s : undefined }
/** Whoever dies in it falls out beside it, and whoever is no longer in the world leaves it empty. Either way nobody steers it any more. */
export function letGo(s: Seat) { if (s.g.entities.includes(s.rider!)) s.leave(); else { s.rider = undefined; if (s.player) s.control(false) } }
/** Something to drive, ride, sail or fly. */
export class Vehicle extends Entity {
  readonly kind: VehicleKind; override readonly _says = ['enter', 'exit']
  /** The numbers it drives by. Change them at any time. */
  readonly tune: Tuning
  /** What it was last told to do. Set it with drive(). */
  readonly controls = { gas: 0, brake: 0, steer: 0, drift: false, boost: false, pitch: 0, lift: 0, roll: 0 }
  /** Wheels, seat, exhausts and other parts of the model. */
  rig!: VehicleRig
  player?: Player
  auto: boolean | 'touch' = 'touch'
  steerBy: 'look' | 'stick' = 'look'; invert = false; /** @internal */ _asked: VehicleOptions
  /** Share of top speed a ship keeps with hands off. */ cruise = 0
  /** What the shield still takes, and when it is full. */ shield = 0; maxShield = 0
  /** Seconds a roll still lasts, and the way it goes: 1 right, -1 left. */ rolling = 0; rollDir = 1
  /** Metres from pos to the middle of the hull. */ readonly mid = new Vector3(0, 0.4, 0)
  /** On the ground (or water) now. */
  grounded = true
  /** Seconds since it left the ground. */
  airTime = 0
  /** Its own up. Points away from the road, even in a loop. */
  readonly up = new Vector3(0, 1, 0)
  /** What it drives on: a key of SURFACES. */
  surface = 'road'
  /** -1 drifting left, 1 right, 0 not. */
  drifting = 0
  /** Seconds of drift charged so far, and the stage (0..3) it has reached. */
  charge = 0; level = 0
  /** Fuel for the boost button, 0..1. */
  nitro = 1
  /** 0..1 while it sits in another's slipstream; at 1 it is flung forward. */
  draft = 0
  /** The camera looks backwards while this is true. */
  lookBack = false
  /** Multiplies top speed, and how hard it accelerates, for handicaps, items and terrain of your own. For a while: car.mod() and car.power(). */
  pace = 1; pull = 1
  /** Steering as the wheels show it, -1..1. */
  steer = 0
  /** Where a turret points, in world radians. Set by the player's view, or by aimAt(). */
  aimYaw = 0; aimPitch = 0
  /** The track it is on, if there is one, and where on it. */
  track?: Track; readonly near: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }
  /** The character in the seat. */
  rider?: Entity
  /** Stops all driving, as before a race starts. */
  held = false
  /** Height of the water under a hull, a step ago. */ private sea = NaN; /** @internal Metres of a boat below its waterline. */ keel = 0; /** How many of its corners the water carried a step ago. */ private wets = 4
  /** @internal */ readonly half = new Vector3(0.7, 0.4, 1); _chassis!: Object3D; _fx = true
  /** @internal per corner: height of the ground above its wheel line; front left, front right, back left, back right */ readonly _h = [0, 0, 0, 0]
  /** How a built model looks: style, colours, driver, number. */ look: { style?: string; color?: string; accent?: string; driver?: string | false; number?: string } = {}
  /** @internal revs its engine while it is held at the start, 0..1 */ _rev = 0; _juice?: Juice; /** @internal */ _mirrors?: SideMirrors
  /** @internal */ _accF = 0; _accR = 0; _landed = 0; _spun = 0; _trick = 0; _trickDir = 1; _flash = 0; _hint = -1; _contact = 0
  private corners: [number, number][] = []; private corr = 0; private normal = new Vector3(0, 1, 0); private sent = new Vector3(); private yawRate = 0
  private rest = 0; private calm = 9; private slide = 0; private grab = 0; /** @internal seconds since it was shot down */ _fall = 0; private boostT = 0; private boostP = 0; private burning = false; private spinT = 0; private spinLen = 1; private shrinkT = 0; private driftT = 0; private want = false; private wasDrift = false; private settle = 0; private bumped = 0; private loose = 0
  private dazed = 0; private padT = 0; private inside = 0; private hips?: Object3D; private fit = 1; private sunk = 0; private wall = new Vector3(); /** How far a wall has just turned it, in radians. */ private led = 0
  private hop = 0; private stuck = 0; private hit: Entity | undefined; private skip = 0; private tricked = false; private lift = false; private throttle = 0.6
  /** @internal seconds it still slips through other vehicles */ through = 0; private slips = false
  private safeSpots: [Vector3, number][] = []; private safeAt = 0
  /** @internal */ _level(x: number, z: number) { const y = this.g.groundAt(x, z); return this.kind === 'boat' || this.kind === 'hover' ? Math.max(y, waterOf(this.g)?.(x, z) ?? -Infinity) : y }
  /** @internal A boat rests on the water, not on its bed. */ _raise(by: number) { this.pos.y += by; if (this.kind === 'boat' || this.kind === 'hover') this.pos.y = Math.max(this.pos.y, waterOf(this.g)?.(this.pos.x, this.pos.z) ?? -Infinity); this._snap() }
  /** The realistic body it wears, if it has one. */ get motor(): MotorModel | undefined { return this.rig.motor }
  /** @internal */ _damage?: Damage; /** 0: as new, 1: it can take no more. Only what breaks is ever above 0. */ get damage() { return this._damage?.total ?? 0 }
  /** Takes out all dents, and puts back what came off. */ mend() { this._damage?.mend(); return this }
  private beams?: Beams; private lit: MotorLights = {}; private turned = 0; private lastYaw = 0

  constructor(g: Game, o: VehicleOptions, model: Object3D, kind: VehicleKind) {
    super(g, standing(o), new Object3D())
    this._asked = o; this.kind = kind; if (this._rests) this._raise(0); this.tune = { ...VEHICLES[kind], ...model.userData.tune }
    for (const c of COLUMNS) if (o[c] !== undefined) (this.tune as any)[c] = o[c]
    if (!(this.tune.accel > 0) || !(this.tune.speed > 0)) fail(`g.vehicle: speed and accel must be above 0 (got ${this.tune.speed} and ${this.tune.accel}).`, 'speed is metres per second, accel is the seconds it takes to get there: { speed: 30, accel: 2.5 }.')
    if (o.cruise !== undefined && !(o.cruise >= 0 && o.cruise <= 1)) fail(`g.vehicle: cruise is ${o.cruise}.`, 'It is the share of its speed that it keeps by itself, 0 to 1.'); if (o.shield! < 0) fail(`g.vehicle: shield is ${o.shield}.`, 'It counts like hp: shield: 60.')
    this.pull = o.power ?? 1; this.auto = o.auto ?? 'touch'; this.steerBy = o.steerBy ?? (kind === 'plane' ? 'stick' : 'look'); this.cruise = o.cruise ?? 0; this.shield = this.maxShield = o.shield ?? 0; this.invert = !!o.invert; this._fx = o.effects !== false
    this.setModel(model)
    this.aimYaw = this.yaw; this.tags.add('vehicle'); g._retag(this)
    const list = vehiclesOf(g); list.push(this); this.on('remove', () => { if ((this.rider as any)?.player) this.leave() /* a wreck takes no player with it */; const i = list.indexOf(this); if (i >= 0) list.splice(i, 1); this._free() })
    if (this._fx) this._juice = new Juice(this, () => (g as any)._wheelFx)
    if (kind !== 'plane' && kind !== 'heli' && kind !== 'ship') this.track = trackOf(g)
    if (kind === 'plane' && this.pos.y > g.groundAt(this.pos.x, this.pos.z) + 8) { this.grounded = false; axes(this.quat); this.vel.copy(F).multiplyScalar(this.tune.speed * 0.6) }
    if (kind === 'ship' || kind === 'heli') this.grounded = false
  }
  /** Lamps of a realistic body: true for head and tail lights, or { head, tail, left, right, hazard, alarm, work }. v.lights(false) puts them out. */
  lights(on: boolean | MotorLights = true) { const m = this.rig.motor; if (!m) fail(`${this.label} has no lamps to switch.`, "Give it a realistic body: g.vehicle('car', { body: 'real_sedan', lights: true })."); this.lit = lightsOf(on); (this.beams ??= new Beams(this.g, this, m!.meta)).set(this.lit); return this }
  /** Opens a door, the bonnet or the boot of a realistic body: v.open('door_l'). open(name, false) shuts it. */
  open(name = 'door_l', on = true, seconds = 0.6): Promise<unknown> { const m = this.rig.motor; if (!m) fail(`${this.label} has no doors.`, "Give it a realistic body: g.vehicle('car', { body: 'real_sedan' })."); const h = m!.hinge(name), to: any = h.slide ? h.ob.position : h.ob.rotation, rest = h.slide ? (h.ob.userData.rest ??= to[h.axis]) : 0; this.g.sfx?.(on ? 'car_door_1' : 'car_door_2', { at: this, volume: 0.6 }); return this.g.tween(to, { [h.axis]: rest + (on ? h.by : 0) }, seconds, { ease: on ? 'out' : 'in' } as any) as any }
  /** Rust, dirt and dents of a realistic body, 0 to 1. */ override wear(amount: number) { const m = this.rig.motor; if (m) m.skin.wear(amount); else super.wear(amount); return this }
  /** @internal gives back what only this vehicle used on the graphics card */ _free() { this._damage?.end(); if (this.rig.motor) { this.rig.motor.dispose(); kinds(this.g).models.delete(this.rig.motor) } const m = this.rig.mesh; if (m && this.rig.paint) { m.skeleton.dispose(); (m.material as Material).dispose() } }
  /** Swaps the model, keeping everything else. */
  setModel(model: Object3D) {
    if (this.rig) this._free()
    this._ob.clear(); this._ob.add(model)
    const rig = this.rig = model.userData.rig ?? rigOf(model, this.kind), s = rig.size; this.look = model.userData.look ?? {}; this.keel = rig.keel ?? s.y * 0.12
    this._chassis = rig.chassis; this.paint = this.g.materials.paint(this._ob); this.paint.there = 1
    // Where the wheels meet the ground, and the slippery box that meets everything else.
    const hx = Math.max(0.24, s.x * 0.36), hz = s.z * 0.34, w = rig.wheels, zs = w.map((x) => x.z), front = zs.length ? Math.max(...zs) : hz, back = zs.length ? Math.min(...zs) : -hz, side = Math.max(0.24, ...w.map((x) => Math.abs(x.x)))
    this.corners = front - back > 0.3 ? [[side, front], [-side, front], [side, back], [-side, back]] : [[hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz]]
    this.half.set(s.x / 2, s.y / 2, s.z / 2).multiply(this.scale); this.mid.copy(rig.mid ?? N.set(0, s.y / 2, 0)).multiply(this.scale); this.big = this.flies && Math.max(this.half.x, this.half.z) > 14
    const h = this.half, r = Math.min(0.3, h.x * 0.5, h.z * 0.3), clear = Math.min(0.3, h.y * 0.35), top = Math.max(clear + r * 2.2, Math.min(h.y * 2 * 0.9, h.x * 2.4)), hy = (top - clear) / 2
    const d = RAPIER.ColliderDesc.roundCuboid(Math.max(0.05, h.x * 0.94 - r), Math.max(0.05, hy - r), Math.max(0.05, h.z * 0.95 - r), r).setTranslation(this.mid.x, this.mid.y - h.y + clear + hy, this.mid.z)
    d.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setSolverGroups(MEETS)
    this.body?.remove()
    if (this.big) { this.body = new Body(this.g.physics, this, { body: 'kinematic' }, this.g.physics.shapesOf(model, 'mesh', this.scale, false)); return this } // a hull to fly along and between
    this.body = new Body(this.g.physics, this, { body: 'dynamic', upright: true, gravity: 0, friction: 0, bounce: 0.22, drag: 0, spinDrag: 0, mass: this.tune.weight, fast: true }, [d])
    if (this.flies || this.kind === 'boat' && this.g.land?.soil.wide) for (const c of this.body.colliders) c.setCollisionGroups(GROUPS.wings)
    return this
  }

  // ---- what a game reads and calls ----
  /** Plane, helicopter or ship. */
  get flies() { return this.kind === 'plane' || this.kind === 'heli' || this.kind === 'ship' }
  /** Too large to be pushed about: its model is solid where its surface is. */ big = false
  /** The middle of its hull. */
  get center() { return new Vector3().copy(this.mid).applyQuaternion(this.quat).add(this.pos) }
  /** Rolls out of the line of fire: 1 to the right, -1 to the left. For half a second shots miss it, and missiles lose it. Returns whether it could. */
  dodge(side = this.steer < -0.1 ? -1 : 1) {
    if (!this.flies || this.rolling > 0 || this.rest > 0 || !this.alive || this.held || this.grounded) return false
    this.rolling = ROLL; this.rest = ROLL + 0.9; this.rollDir = side < 0 ? -1 : 1; this.emit('roll', { side: this.rollDir }); return true
  }
  /** Seconds it has been sliding sideways through a drift in the air; 0 when it flies straight. */
  get sliding() { return this.slide }
  /** @internal */ _beforeHurt(i: Hurt) { this.calm = 0; if (this.shield <= 0 || i.amount <= 0) return; const took = Math.min(this.shield, i.amount); this.shield -= took; i.amount -= took; this.emit('shield', { amount: took, point: i.point, left: this.shield, from: i.from }) }
  /** @internal One's own craft fills the picture: it does not flash white, the glass and the shaking say enough. */ _afterHurt(i: Hurt) { if (!this.flies || !this.player) super._afterHurt(i) }
  /** @internal a box as large as the hull, a little generous */ _struck(from: Vector3, dir: Vector3, dist: number, r: number) {
    if (this.rolling > 0.08) return -1; if (this.big) return 0; const h = this.half, w = r + 0.25; A.copy(this.mid).applyQuaternion(this.quat).add(this.pos).sub(from); const reach = h.x + h.y + h.z + w, t = clamp(A.dot(dir), 0, dist); if (A.lengthSq() - t * t > reach * reach && A.distanceToSquared(B.copy(dir).multiplyScalar(t)) > reach * reach) return -1
    _q.copy(this.quat).invert(); A.negate().applyQuaternion(_q); B.copy(dir).applyQuaternion(_q); let lo = 0, hi = dist
    for (const k of ['x', 'y', 'z'] as const) { const e = h[k] * (k === 'y' ? 0.9 : 0.86) + w; if (Math.abs(B[k]) < 1e-7) { if (Math.abs(A[k]) > e) return -1; continue } let a = (-e - A[k]) / B[k], b = (e - A[k]) / B[k]; if (a > b) { const c = a; a = b; b = c } lo = Math.max(lo, a); hi = Math.min(hi, b); if (lo > hi) return -1 }
    return Math.max(1e-3, lo)
  }
  /** @internal shot down: it does not just vanish */ _afterDeath() { if (!this.flies || this._fx === false) { this.remove(); return } this.addTag('corpse'); this._fall = 1e-3; this.spinT = 0; if (this.body?.kind === 'dynamic') for (const c of this.body.colliders) c.setSensor(true) }
  /** Out of control, trailing fire, until it hits something or comes apart. */
  private fall(dt: number) {
    const g = this.g, plane = this.kind !== 'ship', long = this.big ? 3.2 : plane ? 4 : this.player ? 0.05 : 0.25 + (this.id * 37 % 10) * 0.09, was = this._fall; this._fall += dt; axes(this.quat)
    if (this.big) { this.vel.multiplyScalar(1 - 0.5 * dt); spin(this.quat, F, 0.05 * dt); if (Math.floor(was * 5) !== Math.floor(this._fall * 5)) g.fx?.('explosion', this.local(this.mid.x + g.range(-0.7, 0.7) * this.half.x, this.mid.y + g.range(-0.6, 0.6) * this.half.y, this.mid.z + g.range(-0.85, 0.85) * this.half.z), { scale: Math.max(2, this.half.y * 0.5) }) }
    else { spin(this.quat, F, (3 + this.id % 3 * 1.5) * (this.id % 2 ? 1 : -1) * dt); if (plane) { this.vel.y -= g.physics.gravity * 0.55 * dt; axes(this.quat); A.copy(this.vel).normalize(); _q.setFromUnitVectors(F, A); _p.identity().slerp(_q, 1 - Math.exp(-2 * dt)); this.quat.premultiply(_p).normalize() } }
    const water = waterOf(g), floor = plane ? Math.max(g.terrainHeight?.(this.pos.x, this.pos.z) ?? -1e9, water?.(this.pos.x, this.pos.z) ?? -1e9) : -1e9
    if (this._fall >= long || this.pos.y + this.mid.y < floor + 0.5) { const size = Math.max(this.half.x, this.half.z); this.emit('wreck'); if (this._asked.effects !== false) { g.fx?.(this.big ? 'explosion_huge' : 'explosion', this.center, { scale: this.big ? size * 0.3 : Math.max(1.2, size * 0.75) }); if (floor > -1e8 && water && water(this.pos.x, this.pos.z) >= floor - 0.01) g.fx?.('splash', this.pos.clone().setY(floor), { scale: 4 }); else g.fx?.('debris', this.center, { scale: Math.min(4, 0.8 + size * 0.3) }) } this.remove() }
  }
  /** Does it hold the accelerator by itself just now? */
  get automatic() { return this.auto === true || this.auto === 'touch' && this.player?.device === 'touch' && !(this.rider && this.g.inputs.index.has('interact')) /* whoever can get out again wants it to stand when he lets go */ }
  /** Forward speed in metres per second; below 0 in reverse. */
  get speed() { A.set(0, 0, 1).applyQuaternion(this.quat); return this.vel.dot(A) }
  get kmh() { return Math.round(Math.abs(this.speed) * 3.6) }
  /** Seconds of boost left. */
  get boosting() { return this.boostT }
  /** Seconds it is still spinning out. */
  get spinning() { return this.spinT }
  /** How far the nose points away from where it is going, in radians. */
  get slip() { axes(this.quat); const f = this.vel.dot(F), r = this.vel.dot(R); return Math.hypot(f, r) < 1.5 ? 0 : Math.atan2(r, Math.abs(f)) }
  /** Tells it what to do until told otherwise. Computer drivers and tests use this; players do it through their input. */
  drive(o: DriveOptions) { check(o, 'DriveOptions', 'vehicle.drive'); this.parked = false; const c = this.controls; for (const k in o) if ((o as any)[k] !== undefined) (c as any)[k] = typeof (c as any)[k] === 'boolean' ? !!(o as any)[k] : clamp((o as any)[k], -1, 1); this.skip = 0; return this }
  /** Holds it with the brake until it is told to drive again: v.drive({ brake: 1 }) would go backwards in the end. */
  halt() { Object.assign(this.controls, { gas: 0, brake: 1, steer: 0, drift: false, boost: false }); this.parked = true; this.skip = 0; return this }
  /** A burst of speed: seconds long, power is the extra speed (0.3 is 30 % more). */
  boost(seconds = 1, power = this.tune.boost) {
    if (this.boostT <= 0) { axes(this.quat); const f = this.vel.dot(F), kick = Math.min(this.tune.speed * 0.16, Math.max(0, this.tune.speed * (1 + power) - f)); if (f > -1) this.vel.addScaledVector(F, kick) }
    this.boostP = this.boostT > 0 ? Math.max(this.boostP, power) : power; this.boostT = Math.max(this.boostT, seconds); this._flash = 1; this.emit('boost', { seconds, power }); return this
  }
  /** Loses control for a moment, as when hit by an item. Does nothing while it is protected. Returns whether it worked. */
  spinOut(seconds = 1.1, o: { from?: Entity; keep?: number; toss?: number } = {}) {
    if (this.safe > 0 || this.spinT > 0 || !this.alive) return false
    this.endDrift(false); this.spinT = this.spinLen = seconds; this.boostT = 0; this.vel.multiplyScalar(o.keep ?? 0.35); if (o.toss) { this.vel.y += o.toss; this.grounded = false; this.loose = 0.15 }
    this.safe = this.through = seconds + 1.2; this.shies(this.safe); this.emit('spinout', { from: o.from }); return true
  }
  /** Makes it small and slow for some seconds. */
  shrink(seconds = 4) { if (this.safe > 0 && this.shrinkT <= 0) return false; this.shrinkT = Math.max(this.shrinkT, seconds); this.endDrift(false); return true }
  /** Seconds it stays small. */
  get small() { return this.shrinkT }
  /** Jumps with this much upward speed. */
  jump(speed = 6) { if (!this.grounded) return false; axes(this.quat); this.vel.addScaledVector(U, speed - this.corr); this.corr = 0; this.grounded = false; this.loose = 0.12; this.emit('jump'); return true }
  /** Points a turret at a place. Players do this by looking. */
  aimAt(p: Place) { const to = toVec(p, A), m = this.muzzle.pos; to.sub(m); this.aimYaw = yawOf(to.x, to.z); this.aimPitch = Math.atan2(-to.y, Math.hypot(to.x, to.z)); return this }
  /** Where shots leave it, and the way they go: the gun of a tank, the nose of anything else. */
  get muzzle(): { pos: Vector3; dir: Vector3 } {
    const m = this.rig.muzzle, s = this.scale.x
    if (!m || !this.rig.turret) { axes(this.quat); return { pos: this.local(0, this.half.y, this.half.z + 0.3), dir: F.clone() } }
    const local = wrapAngle(this.turretYaw - this.yaw), dir = new Vector3(Math.sin(local) * Math.cos(this.turretPitch), -Math.sin(this.turretPitch), Math.cos(local) * Math.cos(this.turretPitch))
    const pos = new Vector3(m.pivot[0], m.pivot[1], m.pivot[2]).addScaledVector(dir, m.length).multiplyScalar(s).applyQuaternion(this.quat).add(this.pos)
    return { pos, dir: dir.applyQuaternion(this.quat) }
  }
  /** @internal */ turretYaw = 0; turretPitch = 0; _recoil = 0
  /** Kicks back as a gun does. Call it when your tank or gunship fires; returns muzzle for the shot. */
  recoil(speed = 1.6) { const m = this.muzzle; this.vel.addScaledVector(m.dir, -speed); this._recoil = 1; return m }
  /** Puts it back on the track, or on the last safe ground, facing the right way. */
  reset(at?: Place, yaw?: number) {
    let y = yaw ?? this.yaw
    if (at) toVec(at, this.pos, (x, z) => this._level(x, z), 'reset')
    else if (this.track && (this.near.dist < this.track.limit * 2 || !this.safeSpots.length)) { const n = this.near, a = this.track.at(this.track.footing(n.t)); this.pos.copy(a.pos).addScaledVector(a.right, clamp(n.side, -this.track.width * 0.3, this.track.width * 0.3)); y = yawOf(a.dir.x, a.dir.z); this.pos.y += 0.05 }
    else if (this.safeSpots.length) { const s = this.safeSpots[0]; this.pos.copy(s[0]); y = s[1] }
    else this.pos.y = this._level(this.pos.x, this.pos.z)
    this.yaw = y; this.vel.set(0, 0, 0); this.corr = 0; this.boostT = this.spinT = 0; this.endDrift(false); this.grounded = false; this.normal.set(0, 1, 0); this.stuck = 0; this.pos.y += this.kind === 'boat' ? 0.25 : 1.2; this.safe = Math.max(this.safe, 1.6); if (this.g.time > 0.5) this.shies(1.6) /* at the start of a scene nobody has been put back: some kits put everybody in their places in the first step */; if (!at) this.through = Math.max(this.through, 1.6); this._snap(); this.emit('reset'); return this
  }
  /** Somebody has got out of it: the brake holds, and does not put it into reverse. */ private parked = false
  /** Puts someone in the seat. If a player steers them, that player now drives, and the interact button lets them out again. Pass a player to say who drives, or false for nobody. */
  enter(who: Entity, player?: Player | boolean) {
    seatOf(who)?.leave(); this.leave(); this.rider = who; this.inside = 0; this.parked = false; this.g.materials.paint(who._ob).there = 1; const s = this.rig.seat, x = who as any, p = player ?? this.g.players.find((q) => q.entity === who)
    if (this.rig.driver) this.rig.driver.visible = false
    // Big heads and long backs are fitted under the roof: how much of it stands above the hips.
    const hips = this.rig.pose === 'board' ? undefined : named(who._ob, /hips|pelvis/i), tall = hips ? (x.height ?? 1.8) - (hips.getWorldPosition(A).y - who._ob.getWorldPosition(B).y) : 0
    this.hips = hips; this.fit = tall > 0.2 ? clamp((this.rig.size.y - s.position.y - 0.14) / tall, this.kind === 'kart' || this.kind === 'bike' || this.kind === 'boat' || this.kind === 'racer' ? 0.85 : 0.42, 1) : 1; who._ob.scale.multiplyScalar(this.fit)
    // Carried along: its own walking rests, its animation goes on.
    who.body?.rb.setEnabled(false); x._move = (dt: number) => x.anim?.advance?.(dt, 0); who.pos.set(0, 0, 0); who.yaw = 0; who.vel.set(0, 0, 0); who.parent = this; if (!this.children.includes(who)) this.children.push(who)
    s.add(who._ob); who._ob.position.set(0, 0, 0); who._ob.quaternion.identity(); if (typeof x.play === 'function' && (this.rig.pose !== 'board' || x.can?.('board'))) guard('vehicle rider', () => x.play(this.rig.pose, { loop: true }))
    if (p) this.control(p); if (this.player && this.kind === 'plane' && this.grounded) this.teach(this.player); this.emit('enter', who); return this
  }
  /** How one gets a plane off the ground is nothing that anybody finds out by pushing the stick. */
  private teach(p: Player) { const has = this.g.inputs.index; if (!p.local || p.bot || !has.has('gas')) return; void p.hud?.hint(t`Hold [gas] to take off` /* to whoever has got into a plane */, { once: 'takeoff', done: () => !this.grounded || this.player !== p }).then(() => { if (this.player === p && !this.grounded && this.steerBy === 'stick') void p.hud?.hint(this.invert ? t`[move] down climbs, up sinks` /* how the stick of a plane works */ : t`[move] up climbs, down sinks` /* how the stick of a plane works */, { once: 'climb', seconds: 6 }) }) }
  /** @internal somebody gets in or out just now */ _boards?: Boarding; /** He got in by the door, and gets out by it. */ private byDoor = false
  /** Has somebody get in by the door: he goes there, opens it, sits down and shuts it, in a second and a half. Whoever sits there is dragged out; pull is called then. car.enter(who) puts him in at once. Can be awaited: true when he sits. */
  board(who: Entity, pull?: () => void): Promise<boolean> {
    if (this._boards || seatOf(who) === (this as Seat)) return Promise.resolve(false); seatOf(who)?.leave(); if (this.rider && !pull && !(this.rider as Nimble).skills?.by?.makes) this.leave(); this.halt(); this.byDoor = true; this._boards = new Boarding(this, who, false, pull ?? undefined); return this._boards.done
  }
  /** Has them get out by the door. car.leave() puts them beside it at once. */
  alight(): Promise<boolean> { const who = this.rider; if (!who || this._boards) return Promise.resolve(false); this.leave(); who.pos.copy(this.local(this.rig.seat.position.x, 0, this.rig.seat.position.z)); who._snap(); this._boards = new Boarding(this, who, true); (who as any)._move = (dt: number) => (who as any).anim?.advance?.(dt, 0); who.body?.rb.setEnabled(false); return this._boards.done }
  /** Lets them out beside it, back under their player's control. Returns who it was. */
  leave() {
    const who = this.rider, x = who as any, p = this.player; if (!who) return
    this.rider = undefined; const i = this.children.indexOf(who); if (i >= 0) this.children.splice(i, 1); if (this.rig.driver) this.rig.driver.visible = true
    who.parent = undefined; delete x._move; who._ob.scale.divideScalar(this.fit); this.hips = undefined; who.body?.rb.setEnabled(true); who.pos.copy(this.local(this.half.x + 0.7, 0.1, 0)); who.yaw = this.yaw; this.g.scene.add(who._ob); who._snap(); guard('vehicle rider', () => x.stop?.(this.rig.pose))
    if (p) { this.control(false); if (typeof x.possess === 'function') x.possess(p); else { p.entity = who; if (p.local && !p.bot) p.camera.follow(who) } }
    this.controls.brake = 1; this.parked = true; this.emit('exit', who); return who
  }
  /** He has asked to get out, and brakes for it. */ private wantsOut = false
  /** The game itself has given it the tag 'player': it keeps that, whoever drives. */ private named?: boolean
  /** Hands the controls to a player (true for the one at this device), or takes them away (false). */
  control(p: Player | boolean, camera?: CameraMode | CameraOptions | false) {
    const old = this.player; this.player = p === true ? this.g.player : p || undefined; if (old && old !== this.player && old.entity === this) old.entity = undefined
    if (this.player) { this.parked = false; this.player.entity = this; this.named ??= this.is('player'); this.addTag('player'); if (camera !== false && this.player.local && !this.player.bot) this.view(camera) } else { if (!this.named) this.removeTag('player'); Object.assign(this.controls, { gas: 0, brake: 0, steer: 0, drift: false, boost: false, pitch: 0, lift: 0, roll: 0 }) }
    return this
  }
  /** Points its player's camera at it. */
  view(camera?: CameraMode | CameraOptions) {
    const look = this.kind === 'tank' || (this.kind === 'ship' && this.steerBy === 'look'), s = this.half, o = typeof camera === 'string' ? { mode: camera } : camera ?? {}
    const inside = o.mode === 'first' && this.rig.motor, size = Math.max(s.z, s.x * 1.2), base: CameraOptions = inside ? { mode: 'first', fov: 68 } : look ? { mode: 'third', distance: 5 + size * 1.7, height: s.y * 2 + 0.8, pitch: 0.2 } : { mode: 'chase', distance: 2.3 + size * 2.05, height: 0.62 + s.y * 1.05 }
    if (this.steerBy === 'look' && (this.kind === 'ship' || this.kind === 'plane')) Object.assign(base, { mode: 'third', distance: 3 + size * 2.1, height: 0.6 + s.y * 1.6, pitch: 0.02, pitchLimits: [-1.3, 1.3] })
    const p = this.player, rival = p && this.flies && this.g.players.find((q) => q !== p && q.local && !q.bot && q.camera === p.camera && q.entity instanceof Vehicle && q.entity.alive && q.entity !== this); if (rival) warn('Two pilots share one picture, and it can follow only one of them.', 'Give everybody a view of their own: game({ players: { min: 2, max: 4, split: true }, … }).')
    this.player?.camera.follow(this, { ...base, ...o }); return this
  }

  // ---- one step ----
  private readPlayer(dt: number) {
    const p = this.player; if (!p) return
    const i = p.input, c = this.controls, has = this.g.inputs.index, down = (a: string) => has.has(a) && i.down(a), val = (a: string) => has.has(a) ? i.value(a) : 0
    const { x, y } = i.move, m = Math.max(Math.abs(x), Math.abs(y)), sq = m > 0 ? Math.min(1, Math.hypot(x, y) / m) : 0, sx = clamp(x * sq, -1, 1), sy = clamp(y * sq, -1, 1)
    c.steer = Math.sign(sx) * Math.abs(sx) ** 1.25; this.lookBack = down('lookback'); if (has.has('honk') && i.pressed('honk')) this.emit('honk'); if (this.rider && this.inside > 0.4 && has.has('interact') && (i.pressed('interact', 0.05) || this.wantsOut)) { if (this.byDoor && Math.abs(this.speed) > 1.6) { this.wantsOut = true; c.gas = 0; c.brake = 1; return } this.wantsOut = false; if (this.byDoor) void this.alight(); else this.leave(); return } c.boost = down('boost'); c.drift = this.kind !== 'heli' && down('drift') || (!has.has('drift') && !this.flies && this.tune.drift > 0 && down('jump'))
    const flying = this.kind === 'plane' || this.kind === 'heli' || this.kind === 'ship'
    if (flying && has.has('roll') && i.pressed('roll', 0.12)) this.dodge(Math.abs(sx) > 0.15 ? Math.sign(sx) : -this.rollDir)
    // One thumb is enough: on a touch screen, and in a plane on every stick, the move stick also turns the view it flies by.
    if (this.steerBy === 'look' && (this.kind === 'plane' || this.kind === 'ship')) {
      const turns = p.device !== 'keyboard' && p.device !== 'bot' && (p.device === 'touch' || this.kind === 'plane'), k = this.tune.turn * dt * (c.drift ? 1.5 : 1)
      if (turns) { turnView(p, Math.sign(sx) * sx * sx * k, Math.sign(sy) * sy * sy * k * (this.invert ? 1 : -1) * 0.8); c.steer = c.pitch = c.lift = 0; c.gas = val('gas'); c.brake = val('brake'); this.aimYaw = i.yaw; this.aimPitch = i.pitch; return }
      if (this.kind === 'plane') { turnView(p, c.steer * k, 0); c.steer = 0; c.pitch = 0; c.gas = Math.max(val('gas'), sy); c.brake = Math.max(val('brake'), -sy); this.aimYaw = i.yaw; this.aimPitch = i.pitch; return }
    }
    if (flying) { c.pitch = sy * (this.invert && this.kind !== 'heli' ? -1 : 1); c.lift = this.kind === 'plane' ? 0 : val(has.has('up') ? 'up' : 'jump') - val(has.has('down') ? 'down' : 'crouch') /* what feet do only stands in for what the wheel has no button for: idleOf in touch.ts */; c.gas = val('gas'); c.brake = val('brake') }
    else {
      const stick = !!this.rig.turret, touch = p.device === 'touch'; c.gas = Math.max(val('gas'), stick || !has.has('gas') ? sy : p.device === 'gamepad' && sy > 0.75 && val('brake') < 0.1 || touch && !this.automatic && sy > -0.4 && Math.hypot(sx, sy) > 0.12 ? 1 : 0); /* whoever pushes the stick ahead wants to go */ c.brake = Math.max(val('brake'), stick || !has.has('brake') ? -sy : touch && sy < -0.6 ? 1 : 0)
      if (this.automatic && c.brake < 0.1) c.gas = 1
    }
    if (this.rig.turret || (this.kind === 'ship' && this.steerBy === 'look')) { this.aimYaw = i.yaw; this.aimPitch = i.pitch - (this.rig.turret ? 0.12 : 0) }
  }
  /** @internal the engine calls this on every step */
  _move(dt: number) {
    this.inside += dt; if (!this.g._alone) this._boards?.step(dt); if (!this.alive) { this.fall(dt); return } if (this.rider && !this.rider.alive) letGo(this); if (this.player) this.readPlayer(dt)
    const c = this.controls
    // Parked cars cost nothing, nor do boats on calm water.
    if (!this.player && !c.gas && !c.brake && !c.steer && this.grounded && this.vel.lengthSq() < 0.0004 && this.spinT <= 0 && !(this.kind === 'boat' && Math.abs((waterOf(this.g)?.(this.pos.x, this.pos.z) ?? this.pos.y) - this.pos.y) > 0.02)) { if (++this.skip > 30) return } else this.skip = 0
    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt)
    if (this.rolling > 0) this.rolling = Math.max(0, this.rolling - dt); if (this.rest > 0) this.rest -= dt; if (c.roll && this.flies) { this.dodge(c.roll); c.roll = 0 }
    if (this.through > 0 || this.slips) this.pass(dt); if (this.shy > 0) this.shy -= dt
    if (this.maxShield) { this.calm += dt; if (this.calm > 4 && this.shield < this.maxShield) this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.3 * dt) }
    if (this.shrinkT > 0) { this.shrinkT = Math.max(0, this.shrinkT - dt); const k = this.shrinkT > 0 ? 0.55 : 1; this.scale.setScalar(damp(this.scale.x, k, 9, dt)) } else if (this.scale.x !== 1 && this.scale.x > 0.5 && this.scale.x < 0.9999) this.scale.setScalar(this.scale.x > 0.995 ? 1 : damp(this.scale.x, 1, 9, dt))
    if (this.settle > 0) this.settle -= dt; if (this.dazed > 0) this.dazed -= dt; if (this.padT > 0) this.padT -= dt; if (this.bumped > 0) this.bumped -= dt; if (this.loose > 0) this.loose -= dt; if (this._trick > 0) this._trick = Math.max(0, this._trick - dt / 0.62)
    if (this.spinT > 0) { this.spinT = Math.max(0, this.spinT - dt); this._spun = this.spinT > 0 ? (1 - this.spinT / this.spinLen) * Math.PI * 2 * Math.max(1, Math.round(this.spinLen * 1.7)) : 0 }
    if (c.boost && this.tune.nitro > 0 && this.nitro > 0 && !this.held && this.spinT <= 0) {
      this.nitro = Math.max(0, this.nitro - dt / this.tune.nitro); if (this.boostT <= 0) { this.boostP = this.tune.boost; this._flash = 1; if (!this.burning) this.emit('boost', { seconds: this.nitro * this.tune.nitro, power: this.tune.boost }) } this.boostT = Math.max(this.boostT, 0.1); this.burning = true
    } else { this.burning = false; if (this.tune.nitro > 0) this.nitro = Math.min(1, this.nitro + dt * (0.035 + (this.drifting ? 0.12 : 0) + (this.airTime > 0.3 ? 0.1 : 0))) }
    const look = (this.g.clock.tick + this.id) % 4 === 0
    if (this.track) { const n = this.track.nearest(this.pos, this._hint, this.near); this._hint = n.i; if (look) this.surface = n.dist < 6 || !this.g.terrainHeight ? this.track.surfaceAt(n) : surfaceUnder(this); if (this.grounded && this.padT <= 0 && n.cut < 0) this.pads() }
    else if (look) this.surface = surfaceUnder(this)
    if (look && this.kind !== 'hover' && this.kind !== 'boat') this.wade(dt * 4)
    if (this.flies || this.kind === 'boat') this.homeward(dt)
    if (this.grounded && ROLLING.has(this.kind)) this.g.prints._rolls(this, this.kind, this.surface, this.half.x * 1.5)
    if (this.kind === 'ship') this.space(dt); else if (this.kind === 'heli') this.hoverfly(dt); else if (this.kind === 'plane' && !this.grounded) this.fly(dt); else this.roll(dt)
    this.up.copy(U); this.sent.copy(this.vel); this.hit = undefined; if (this.big) this.pos.addScaledVector(this.vel, dt)
    if (this.rig.turret) { const q = 2.4 * dt; this.turretYaw += clamp(wrapAngle(this.aimYaw - this.turretYaw), -q, q); const flat = clamp(this.aimPitch, -0.45, 0.16); this.turretPitch += clamp(flat - this.turretPitch, -q, q) }
    if (this.kind !== 'ship' && this.pos.y < (this.track?.floor ?? -60)) this.reset()
  }
  /** Far beyond the end of a land the wind takes the stick, the more the farther out it is, and turns the nose home. Where the hills out there are only a picture nobody flies into them. */
  private homeward(dt: number) {
    const rim = this.g.land?.rim; if (!rim) return; const c = this.controls, { x, z } = this.pos, k = rim.pull(x, z), low = this.flies ? rim.hills(x, z) + 1.5 : -Infinity
    if (this.pos.y < low) { this.pos.y = low; if (this.vel.y < 0) this.vel.y *= -0.3; axes(this.quat); if (F.y < 0.3) spin(this.quat, R, 1.4 * dt) } if (!k) return
    const off = wrapAngle(Math.atan2(-x, -z) - this.yaw), look = this.steerBy === 'look' && (this.kind === 'plane' || this.kind === 'ship'), ahead = Math.max(0, Math.cos(off))
    if (look) { const p = this.player, to = wrapAngle(Math.atan2(-x, -z) - this.aimYaw) * k; this.aimYaw = wrapAngle(this.aimYaw + to); if (p) turnView(p, clamp(-to, -1, 1) * 1.6 * dt, 0) } else c.steer = lerp(c.steer, clamp(-off * 1.7, -1, 1), k)
    if (this.kind === 'heli') c.pitch = lerp(c.pitch, ahead, k); else c.brake *= 1 - k
  }
  /** Slips through other vehicles until the moment is over and it is clear of them. */
  private pass(dt: number) {
    this.through -= dt; let on = this.through > 0; if (!on) for (const o of vehiclesOf(this.g)) if (o !== this && o.pos.distanceToSquared(this.pos) < (this.half.z + o.half.z) ** 2 * 0.9) { on = true; break }
    if (on !== this.slips && this.body?.kind === 'dynamic') { this.slips = on; for (const c of this.body.colliders) c.setSolverGroups(on ? SLIPS : MEETS) }
  }
  /** Strips on the road that fling it forward. */
  private pads() {
    const T = this.track!, n = this.near, s = n.t * T.length
    for (const p of T.pads) { if (p.open === false) continue; let d = Math.abs(s - p.s); if (T.closed && d > T.length / 2) d = T.length - d; if (d < p.l / 2 + 0.5 && Math.abs(n.side - p.side) < p.w / 2 + this.half.x * 0.5) { this.padT = 0.6; this.boost(1.1, this.tune.boost); this.emit('pad'); return } }
  }
  /** Shallow water slows it and sprays; deep water sends it back to dry land. */
  private wade(dt: number) {
    const water = waterOf(this.g); if (!water) return
    const level = water(this.pos.x, this.pos.z), deep = level - this.pos.y, wet = deep > 0.12, was = this.sunk > 0; if (!wet && !(was && deep > -0.7)) { this.sunk = 0; return }
    if (!was) { this.sunk = 1e-3; if (Math.abs(this.vel.y) + this.vel.length() * 0.4 > 3) this.emit('splash', { speed: this.vel.length() }) }
    if (this.kind === 'plane' || this.kind === 'heli' || this.kind === 'ship') { if (!wet) return; this.pos.y += Math.min(deep, 0.6); if (this.vel.y < 0) this.vel.y *= -0.35; if (this.kind === 'plane' && !this.grounded) spin(this.quat, R, 0.12); return }
    // Out of its depth: under water, or bobbing on it with nothing below the wheels.
    this.surface = 'water'; if (deep > this.half.y * 1.5 || (!this.grounded && level - this.g.groundAt(this.pos.x, this.pos.z) > this.half.y * 2)) { this.sunk += dt; if (this.sunk > 1.1) { this.sunk = 0; this.reset() } }
  }
  /** Finds the ground under each corner, where the next step will bring them. Returns how far it lies above the wheels, or NaN. */
  private probe(dt: number, f: number, r: number) {
    const w = this.g.physics.world, s = this.scale.x, up = 0.9 * s + 0.1, reach = up + this.tune.travel + 0.5, c = this.corners, h = this._h, water = this.kind === 'hover' || this.kind === 'boat' || this.kind === 'heli' || this.kind === 'plane' ? waterOf(this.g) : undefined
    this.g.physics.flush(); P.copy(this.pos).addScaledVector(F, f * dt).addScaledVector(R, r * dt); let n = 0, sum = 0, top = -Infinity; N.set(0, 0, 0); this.wets = 0
    for (let i = 0; i < 4; i++) {
      B.set(c[i][0] * s, up, c[i][1] * s).applyQuaternion(this.quat).add(P); ray.origin.x = B.x; ray.origin.y = B.y; ray.origin.z = B.z; ray.dir.x = -U.x; ray.dir.y = -U.y; ray.dir.z = -U.z; h[i] = NaN
      const hit = w.castRayAndGetNormal(ray, reach, true, undefined, GROUPS.solidQuery, undefined, this.body!.rb, this.standable)
      if (hit && hit.timeOfImpact > 0.02) { const d = hit.normal.x * U.x + hit.normal.y * U.y + hit.normal.z * U.z; if (d > 0.45) { h[i] = up - hit.timeOfImpact; N.x += hit.normal.x; N.y += hit.normal.y; N.z += hit.normal.z } }
      if (water) { const y = water(B.x, B.z); if (Number.isFinite(y)) { const k = (y - B.y) / Math.max(0.4, U.y) + up; if (!(h[i] > k) && k > -reach + up) { h[i] = k; N.y += 1; this.wets++ } } }
      if (!Number.isNaN(h[i])) { n++; sum += h[i]; top = Math.max(top, h[i]) }
    }
    if (!n) return NaN
    if (n === 3) { const m = h.findIndex(Number.isNaN), g = h[m ^ 1] + h[m ^ 2] - h[m ^ 3]; h[m] = g; sum += g; n = 4 }
    if (n === 4) { const x = (h[0] + h[2] - h[1] - h[3]) / (2 * (c[0][0] - c[1][0]) * s), z = (h[0] + h[1] - h[2] - h[3]) / (2 * (c[0][1] - c[2][1]) * s); N.set(-x, 1, -z).normalize().applyQuaternion(this.quat); this.normal.copy(N); return sum / 4 }
    for (let i = 0; i < 4; i++) if (Number.isNaN(h[i])) h[i] = -this.tune.travel
    this.normal.lerp(N.normalize(), 0.5).normalize(); return top
  }
  private standable = (c: RAPIER.Collider) => { const e = this.g.physics.owners.get(c.handle); return !e || (e !== this && e.body?.kind !== 'dynamic') }

  /** Everything that stays on the ground or the water. */
  private roll(dt: number) {
    const T = this.tune, c = this.controls, vel = this.vel, S = SURFACES[this.surface] ?? SURFACES.road, on = this.grounded, grav = this.g.physics.gravity, lost = this.spinT > 0 || this.held
    axes(this.quat); vel.addScaledVector(U, -this.corr)
    let f = vel.dot(F), r = vel.dot(R), n = vel.dot(U)
    // Follow the slope, carrying the speed along; in the air, level out slowly.
    if (on) { tilt(this.quat, this.normal, 1 - Math.exp(-(this.kind === 'boat' ? 5 : 17) * dt)); axes(this.quat); if (U.y < 0.25 && Math.abs(f) < 9) { this.grounded = false; this.loose = 0.4 } }
    else { vel.y -= (this.kind === 'boat' ? 0.7 : 1) * grav * dt; N.copy(Y).addScaledVector(F, clamp(-vel.y * 0.012, -0.25, 0.3)).normalize(); tilt(this.quat, N, 1 - Math.exp(-2.4 * dt)); axes(this.quat); f = vel.dot(F); r = vel.dot(R); n = vel.dot(U) }
    const boosting = this.boostT > 0, ashore = this.kind === 'boat' && on && this.wets < 2 /* a screw drives nobody over land: it slides up a beach, and crawls back */, rough = ashore ? 0.08 : boosting || this.kind === 'boat' ? 1 : lerp(S.speed, 1, T.offroad), hold = lerp(S.grip, 1, T.offroad * 0.4), small = this.shrinkT > 0 ? 0.62 : 1
    // A graze costs little. Whoever lets a wall lead them round a bend is held back like on gravel.
    const top = T.speed * this.pace * this._slow * rough * small * lerp(1, 0.55, smooth(0.25, 0.7, this.led)) * (boosting && !ashore ? 1 + this.boostP : 1), pull = 1.83 * T.speed * this.pull / T.accel * (boosting ? 2.4 : 1) * lerp(0.55, 1, hold)
    const raw = lost ? 0 : c.steer, quick = Math.abs(raw) > Math.abs(this.steer) && raw * this.steer >= 0 ? 7.5 : 12; this.steer += clamp(raw - this.steer, -quick * dt, quick * dt)
    const gas = lost || this.dazed > 0 ? 0 : c.gas, brake = this.held ? 1 : lost ? 0 : c.brake, f0 = f

    // Drift: hop, lock the direction, steer to tighten or widen, let go for the boost.
    const press = c.drift && !lost, tap = press && !this.wasDrift; if (tap && T.drift > 0) this.startHop(f, on)
    this.wasDrift = press
    if (this.hop) { n = this.hop; this.hop = 0; this.grounded = false; this.loose = 0.08 }
    if (this.want && !this.drifting && press && Math.abs(this.steer) > 0.22 && f > T.speed * 0.3 && this.airTime < 0.6) { this.drifting = Math.sign(this.steer); this.driftT = this.charge = 0; this.level = 0; this.emit('drift', { dir: this.drifting }) }
    if (this.drifting && (!press || Math.hypot(f, r) < T.speed * 0.24 || brake > 0.6)) this.endDrift(!press && brake < 0.6)
    if (!press) this.want = false

    if (on || this.airTime < 0.3 && this.drifting) {
      let v = Math.hypot(f, r)
      if (this.drifting) {
        const d = this.drifting, tight = (this.steer * d + 1) / 2, kick = smooth(0, 0.38, this.driftT); this.driftT += dt
        const w = -d * T.turn * T.drift * lerp(0.28, 1.22, tight) * (0.25 + 0.75 * kick) * lerp(0.6, 1, hold) * clamp(v / (T.speed * 0.5), 0.4, 1)
        const slip = Math.atan2(r, f), aim = -d * lerp(0.36, 0.7, tight), k = 1 - Math.exp(-7.5 * dt); spin(this.quat, U, w * dt + (aim - slip) * k); axes(this.quat)
        const s2 = slip + (aim - slip) * k; if (gas > 0) v += v < top * 0.97 ? pull * gas * (1 - (v / (top * 0.97)) ** 2) * dt : 0; else v -= (1.5 + 0.35 * v) * dt; if (v > top) v = damp(v, top, 1.6, dt)
        f = v * Math.cos(s2); r = v * Math.sin(s2); this.yawRate = w
        if (on && this.airTime === 0) { const was = this.level; this.charge += dt * lerp(0.75, 1.3, tight); this.level = T.charge ? DRIFT_STAGES.filter((x) => this.charge >= x).length : 0; if (this.level > was) { this._flash = 1; this.emit('charge', { level: this.level }) } }
      } else {
        const k = Math.abs(f) / T.speed, most = Math.min(Math.abs(f) / Math.max(1e-3, T.circle), T.turn * lerp(1.35, 0.74, smooth(0.25, 1.05, k)) * lerp(0.7, 1, hold)), still = T.circle < 0.01
        let w = -this.steer * (still ? T.turn : most) * (f < -0.3 && !still ? -1 : 1); if (this.settle > 0) w -= Math.atan2(r, Math.abs(f)) * 2.2
        // Nose against a wall: slide round along it instead of pushing.
        const push = this._contact > 0 && Math.abs(f) < 7 && gas > 0 ? -this.wall.dot(F) : 0
        if (push > 0.1) { const lean = this.wall.dot(R), way = Math.abs(this.steer) > 0.25 ? this.steer : Math.abs(lean) > 0.05 || !this.track ? lean || 1 : this.track.at(this.near.t).dir.dot(R); w = -Math.sign(way) * 2.3 * gas * smooth(0.1, 0.4, push) }
        this.yawRate = damp(this.yawRate, w, 14, dt); const a = this.yawRate * dt; spin(this.quat, U, a); axes(this.quat)
        const f1 = f * Math.cos(a) - r * Math.sin(a), r1 = r * Math.cos(a) + f * Math.sin(a), hold2 = T.grip * hold * (this.bumped > 0 ? 0.22 : 1) * (this.settle > 0 ? 0.6 : 1) * (lost && !this.held ? 0.12 : 1)
        r = r1 * Math.exp(-hold2 * dt); const t1 = Math.hypot(f1, r1), t2 = Math.hypot(f1, r); f = f1 * (t2 > 0.5 ? lerp(1, t1 / t2, 0.62) : 1); v = Math.abs(f)
        if (brake > 0 && f > 0.4) f = Math.max(0, f - T.brake * brake * lerp(0.4, 1, hold) * dt)
        else if (brake > 0.05 && gas < 0.1 && !this.held && !this.parked) f = Math.max(-T.speed * (ashore ? 0.14 : 0.32), f - pull * 0.55 * brake * dt)
        else if (gas > 0) { if (f < top) f += pull * gas * (f < 0 ? 1.6 : 1 - (f / top) ** 2) * dt } else f -= Math.sign(f) * Math.min(Math.abs(f), (1.1 + 0.3 * Math.abs(f)) * (lost ? 1.6 : 1) * dt)
        if (this.held || this.parked && Math.abs(f) < 1.5) f = damp(f, 0, 12, dt)
      }
      if (f > top) f = damp(f, top, rough < 0.9 ? 2.4 : boosting ? 1 : 1.5, dt)
      f -= grav * F.y * T.slope * dt; if (T.slope > 0.5) r -= grav * R.y * T.slope * 0.4 * dt
    } else {
      // A little say in the air.
      const a = -this.steer * T.turn * (this.kind === 'board' ? 1.6 : 0.55) * dt; spin(this.quat, Y, a); axes(this.quat); vel.applyAxisAngle(Y, a * 0.45); f = vel.dot(F); r = vel.dot(R); n = vel.dot(U)
      if ((tap || press && this.kind !== 'board') && !this.drifting && !this.tricked && this.airTime > 0.06 && this.airTime < 0.5 && this.lift && this.spinT <= 0) { this.tricked = true; this._trick = 1; this._trickDir = this.steer < -0.2 ? 1 : this.steer > 0.2 ? -1 : 2; this.emit('trick') }
    }
    if (this.bumped > 0) f = lerp(f, f0, 0.3)
    this._accF = damp(this._accF, (f - f0) / dt, 12, dt); this._accR = damp(this._accR, on ? -this.yawRate * f : 0, 12, dt)

    // Up and down: held to the ground by its own weight, free when the ground drops away.
    const ride = this.kind === 'hover' ? 0.45 : 0, d = this.probe(dt, f, r) + ride, has = !Number.isNaN(d) && this.loose <= 0
    if (on) n -= grav * (has ? 1.9 : 1) * dt
    this.corr = 0
    if (this.kind === 'boat') {
      // A hull is carried by the water and goes up and down with it. Slow it sticks to it, fast it skims: a wave throws it up, and nothing but its weight, as much of it as in the air, brings it down again.
      const sea = P.y + d, rise = has && !Number.isNaN(this.sea) ? clamp((sea - this.sea) / dt, -14, 14) : 0, skims = smooth(6, 15, Math.abs(f)), flies = on && d < -0.1 && n - rise > lerp(12, 1.6, skims), near = has && !flies && d > lerp(-0.9, -0.3, skims); this.sea = has ? sea : NaN
      if (near) { if (!on && n < -4) this.land(-n); n += (on ? grav * 1.9 : grav) * dt; n += clamp(d * lerp(46, 80, skims) + (rise * skims - n) * lerp(6, 12, skims), -grav * lerp(3.9, 0.7, skims), 130) * dt; this.grounded = true } else { this.grounded = has && !flies && d > lerp(-0.4, 0, skims) - T.travel && on; if (on && !this.grounded && n > 0.5) { n = n * 1.35 + 1 - smooth(3, 6, n); n -= Math.max(0, n * U.y + f * F.y - 8) * 0.65 } /* the crest slaps it off: a small one gives a leap that is worth it, a huge one none without end */ }
    } else if (ride) {
      // Hovering and floating ride on a soft spring instead of touching.
      if (has && d > -0.9) { if (!on && n < -4) this.land(-n); n += clamp(d * 70 - n * 9 + (on ? grav * 1.9 : grav), -40, 130) * dt; this.grounded = true } else this.grounded = has && d > -T.travel - 0.4 && on
    } else if (has && -d + n * dt <= 0 && n < 2.2) { if (!on) this.land(-n); this.corr = Math.min(16, d / dt); n = 0; this.grounded = true }
    else this.grounded = on && has && -d < T.travel && n < 1.2
    if (this.grounded) { if (this.airTime > 0) this.airTime = 0; this.lift = false } else { if (this.airTime === 0) this.lift = n > 1.4 || vel.y > 2.4; this.airTime += dt }
    vel.copy(F).multiplyScalar(f).addScaledVector(R, r).addScaledVector(U, n + this.corr)
    if (this.kind === 'plane' && f > T.speed * 0.42 && (c.pitch > 0.2 || f > T.speed * 0.62)) { this.grounded = false; this.lift = true; vel.y += 2.5; this.pos.y += 0.05; this.throttle = 1; this.emit('takeoff') }
    // Remember good places to come back to.
    this.safeAt += dt; if (this.safeAt > 0.6 && this.grounded && U.y > 0.85 && this.spinT <= 0) { this.safeAt = 0; const s = this.safeSpots.length > 3 ? this.safeSpots.shift()! : [new Vector3(), 0] as [Vector3, number]; s[0].copy(this.pos); s[1] = this.yaw; this.safeSpots.push(s) }
  }
  private startHop(f: number, on: boolean) {
    const T = this.tune
    if (!on) { if (this.airTime > 0.12) return } else if (T.hop && (f > T.speed * 0.2 || this.kind === 'board')) { this.hop = T.hop; this.emit('hop') }
    this.want = f > T.speed * 0.25
  }
  private endDrift(reward: boolean) {
    if (!this.drifting) { this.want = false; return }
    const level = this.level; this.drifting = 0; this.want = false; this.level = 0; this.charge = 0; this.settle = 0.32
    if (reward && level) { const [s, p] = MINI[level - 1]; this.boost(s, this.tune.boost * p); this.emit('miniturbo', { level }) }
  }
  private land(speed: number) {
    this._landed = Math.max(this._landed, speed); this.emit('land', { speed, air: this.airTime }); if (this.kind === 'boat' && speed > 3 && !this.g._alone) this.g.water?.slapped?.(this.pos, clamp(speed * 0.17, 0.5, 1.6), this.vel, this.half.x)
    if (this.tricked) { this.tricked = false; this._trick = 0; if (this.spinT <= 0) this.boost(0.85, this.tune.boost * 0.9) }
  }

  /** A plane in the air: banks to turn, levels itself, slows on the way up. */
  private fly(dt: number) {
    const T = this.tune, c = this.controls, vel = this.vel, lost = this.spinT > 0 || this.held; axes(this.quat); if (this.held && !this.grounded) { vel.set(0, 0, 0); return } // before a start in the air it hangs at its place
    const look = this.steerBy === 'look' && !lost, off = wrapAngle(this.aimYaw - this.yaw), drift = this.glide(dt, c.drift && !lost), hard = drift ? 1.55 : 1
    const steer = lost ? 0.4 : look ? clamp(-off * 1.7, -1, 1) : c.steer; this.steer += clamp(steer - this.steer, -5 * dt, 5 * dt)
    this.throttle = clamp(this.throttle + (c.gas - c.brake * 1.4) * dt * 0.9 + (c.gas || c.brake ? 0 : (0.62 - this.throttle) * 0.5 * dt), 0.3, 1)
    const boosting = this.boostT > 0, top = T.speed * this.pace * this._slow * (boosting ? 1 + this.boostP : this.throttle); let f = vel.dot(F)
    f += clamp(top - f, -T.brake * 0.5, 1.83 * T.speed / T.accel * this.pull * (boosting ? 2 : 1)) * dt * 0.8 - 20 * F.y * T.slope * dt; f = Math.max(f, T.speed * 0.2)
    const bank = Math.atan2(R.y, U.y), want = -this.steer * 1.12, rollRate = clamp(wrapAngle(want - bank) * 4.2, -3.6, 3.6), idle = Math.abs(c.pitch) < 0.05 && !lost
    const nose = Math.asin(clamp(F.y, -1, 1)); let pitch = lost ? -0.8 : look ? clamp((clamp(-this.aimPitch, -1.25, 1.25) - nose) * 3.4, -1.5, 1.5) * hard : c.pitch * 1.35 * hard; if (!idle || this.airTime > 6) this.lift = false; if (idle && !look) pitch = clamp(((this.lift ? 0.17 : 0) /* off the ground it climbs out by itself, until somebody takes the stick */ - nose) * 1.1, -0.7, 0.7); if (f < T.speed * 0.3) pitch = Math.min(pitch, -0.7)
    pitch += Math.abs(Math.sin(bank)) * 0.12 * (idle ? 1 : 0); this._accR = this.steer * 6
    spin(this.quat, R, pitch * dt); axes(this.quat); spin(this.quat, F, -rollRate * dt); spin(this.quat, Y, (T.turn * Math.sin(bank) * hard + (look ? clamp(off * 2.2, -0.45, 0.45) : 0)) * dt); axes(this.quat)
    if (drift) vel.multiplyScalar(1 - 0.16 * dt); else { vel.lerp(A.copy(F).multiplyScalar(f), 1 - Math.exp(-(this.grab > 0 ? 7 : 4.5) * dt)); vel.addScaledVector(F, (f - vel.dot(F)) * (this.grab > 0 ? 0.2 : 1)) } this.aside(dt, T.speed * 0.62); this.airTime += dt
    // Wheels down gently on something flat is a landing.
    const d = this.probe(dt, f, 0); if (!Number.isNaN(d) && d > -0.12 && this.airTime > 1 && U.y > 0.8 && F.y > -0.3 && this.normal.y > 0.8) { this.grounded = true; this.corr = 0; this.airTime = 0; this.lift = false; this.land(Math.abs(vel.y)); this.emit('touchdown', { speed: f }); vel.y = Math.max(0, vel.y) }
  }
  /** Lets go of the course and takes hold of it again. True while it slides. */
  private glide(dt: number, want: boolean) {
    if (want && this.vel.length() > this.tune.speed * 0.25) { if (!this.slide) { this.drifting = this.steer < 0 ? -1 : 1; this.emit('drift', { dir: this.drifting }) } this.slide += dt; return true }
    if (this.slide) { const long = this.slide; this.slide = 0; this.drifting = 0; this.grab = 0.8; this.emit('driftend', { seconds: long }); if (long > 0.4) this.boost(0.55, this.tune.boost * 0.7) } if (this.grab > 0) this.grab -= dt; return false
  }
  /** The push to the side of a roll. */
  private aside(dt: number, speed: number) { if (this.rolling <= 0) return; const k = Math.sin(Math.PI * (1 - this.rolling / ROLL)); this.vel.addScaledVector(R, this.rollDir * speed * 7 * k * dt) }
  /** A helicopter: the stick leans it forward and turns it, lift climbs. */
  private hoverfly(dt: number) {
    const T = this.tune, c = this.controls, vel = this.vel, lost = this.spinT > 0 || this.held; tilt(this.quat, Y, 1 - Math.exp(-6 * dt)); axes(this.quat)
    this.steer += clamp((lost ? 0 : c.steer) - this.steer, -5 * dt, 5 * dt); this.yawRate = damp(this.yawRate, -this.steer * T.turn, 5, dt); spin(this.quat, Y, this.yawRate * dt); axes(this.quat)
    const top = T.speed * this.pace * this._slow * (this.boostT > 0 ? 1 + this.boostP : 1), go = clamp(c.pitch + c.gas - c.brake, -0.5, 1) * (lost ? 0 : 1), k = 1 - Math.exp(-3 / T.accel * dt), up = lost ? 0 : c.lift, before = vel.dot(F)
    const y = lerp(vel.y, up * (up > 0 ? 11 : 9), 1 - Math.exp(-2.6 * dt)); vel.lerp(A.copy(F).multiplyScalar(go * top), k); vel.y = y
    const d = this.probe(dt, 0, 0), low = !Number.isNaN(d) && d + vel.y * -dt >= -0.02; if (low && vel.y <= 0) { vel.multiplyScalar(0.9); vel.y = Math.max(0, d / dt * 0.2); this.airTime = 0; this.grounded = true } else { this.airTime += dt; this.grounded = false }
    this._accF = damp(this._accF, (vel.dot(F) - before) / dt * 0.8 + vel.dot(F) * 0.32, 6, dt); this._accR = damp(this._accR, -this.yawRate * vel.dot(F) * 0.6, 6, dt)
  }
  /** A spaceship: flies any way, and the computer on board kills the drift. */
  private space(dt: number) {
    const T = this.tune, c = this.controls, vel = this.vel, lost = this.spinT > 0 || this.held; axes(this.quat)
    const top = T.speed * this.pace * this._slow * (this.boostT > 0 ? 1 + this.boostP : 1), drift = this.glide(dt, c.drift && !lost), agile = drift ? 1.5 : 1; let side = 0, go = 0
    if (this.steerBy === 'look') {
      const err = wrapAngle(this.aimYaw - this.yaw), rate = clamp(err * 5, -T.turn * 1.5 * agile, T.turn * 1.5 * agile), nose = -Math.asin(clamp(F.y, -1, 1)), dive = clamp((clamp(this.aimPitch, -1.35, 1.35) - nose) * 5, -T.turn * 1.3 * agile, T.turn * 1.3 * agile)
      if (!lost) { this.yawRate = damp(this.yawRate, rate, 10, dt); spin(this.quat, Y, this.yawRate * dt); axes(this.quat); spin(this.quat, R, -dive * dt); tiltLevel(this.quat, dt); axes(this.quat) }
      side = c.steer; const ask = clamp(c.gas - c.brake + c.pitch * (this.invert ? -1 : 1), -1, 1), cr = this.cruise; go = cr > 0 ? ask >= 0 ? lerp(cr, 1, ask) : lerp(cr, -0.2, -ask) : Math.max(-0.6, ask); this.steer = damp(this.steer, clamp(-this.yawRate / T.turn * 0.8 + side * 0.6, -1, 1), 6, dt)
    } else {
      this.steer += clamp((lost ? 0 : c.steer) - this.steer, -5 * dt, 5 * dt); spin(this.quat, U, -this.steer * T.turn * agile * dt); axes(this.quat); spin(this.quat, R, (lost ? 0 : c.pitch) * T.turn * 0.9 * agile * dt); if (Math.abs(F.y) < 0.8) tiltLevel(this.quat, dt * 0.5); axes(this.quat)
      this.throttle = damp(this.throttle, c.gas > 0.05 ? c.gas : c.brake > 0.05 ? 0 : 0.55, 2, dt); go = this.throttle
    }
    if (this.boostT > 0) go = 1; if (lost) go = side = 0
    A.copy(F).multiplyScalar(go * top).addScaledVector(R, side * top * 0.5).addScaledVector(U, c.lift * top * 0.4); if (drift) vel.multiplyScalar(1 - 0.05 * dt); else vel.lerp(A, 1 - Math.exp(-(this.grab > 0 ? 5.5 : c.brake > 0.5 ? 3.5 : 3 / T.accel) * dt)); this.aside(dt, top * 0.55); this.airTime += dt; this._accR = this.steer * 8
  }

  // ---- after the physics has had its say ----
  /** @internal */ _met(i: { other?: Entity }) { this.hit = i.other }
  /** @internal reacts to walls and to other vehicles */
  _after(dt: number) {
    const v = this.vel, dv = A.copy(v).sub(this.sent), jolt = dv.length()
    this._contact = Math.max(0, this._contact - dt); this.led = Math.max(0, this.led - 0.25 * dt); if (jolt < 0.12 || this.kind === 'heli' && this.grounded) return
    const other = this.hit; dv.divideScalar(jolt); axes(this.quat); const upward = dv.dot(U)
    if (jolt < 0.6) { if (Math.abs(upward) < 0.5 && this._contact > 0 && !(other instanceof Vehicle)) { this._contact = 0.18; this.wall.copy(dv) } return }
    if (upward > 0.75 && !(other instanceof Vehicle)) return
    if (other instanceof Vehicle || other?.body?.kind === 'dynamic') { if (jolt > 1) { this.bumped = Math.min(0.35, 0.1 + jolt * 0.03); if (other instanceof Vehicle && this._contact <= 0) { this.emit('bump', { other, speed: jolt, normal: dv.clone() }); this._contact = 0.25 } } return }
    // A wall: keep what runs along it, turn the nose to match, and lose speed by how square the hit was.
    const before = this.sent.length(), square = clamp(jolt / 1.22 / Math.max(1, before)), first = this._contact <= 0; this._contact = 0.18; this.wall.copy(dv); if (first && square > 0.6 && jolt > 5) this.dazed = 0.22
    if (first) v.multiplyScalar(1 - 0.3 * square * square); if (this.drifting && square > 0.4) this.endDrift(false)
    const along = B.copy(v).addScaledVector(U, -v.dot(U)), f = along.dot(F), r = along.dot(R)
    if (this.kind !== 'ship' && this.kind !== 'heli' && along.length() > 3 && square < 0.86 && f > 0) { const turn = -Math.atan2(r, f) * (first ? 0.45 : 0.16); spin(this.quat, U, turn); this.led = Math.min(1, this.led + Math.abs(turn)); if (this.kind === 'plane' && !this.grounded) spin(this.quat, R, 0.05) }
    if (first && jolt > 1.5) this.emit('crash', { speed: jolt, square, normal: dv.clone(), other })
  }
  /** @internal how long it has been going nowhere, for drivers that need rescuing */
  _idle(dt: number) { this.stuck = !this.held && this.spinT <= 0 && this.vel.lengthSq() < 4 && Math.max(this.controls.gas, this.controls.brake) > 0.3 ? this.stuck + dt : 0; return this.stuck }

  /**
   * @internal The view of a pilot who flies where he looks: the middle of the screen is where the shots go, the craft hangs below it, swings with every turn and is left behind by a boost.
   * Says false when the usual camera should do it.
   */
  _eye(rig: CameraRig, dt: number, cut: boolean): number | false {
    const seat = rig.mode === 'first' && this.rig.motor?.meta.eye
    if (seat) { // from the driver's seat: the body carries the eye, the player may look about
      const d = cut ? 0 : wrapAngle(rig.yaw - this.lastYaw); this.lastYaw = rig.yaw; this.turned = clamp(this.turned + d, -2.2, 2.2); if (Math.abs(d) < 1e-4 && Math.abs(this.speed) > 2) this.turned = damp(this.turned, 0, 1.6, dt)
      const c = this._chassis, cam = rig.three; c.updateWorldMatrix(true, false); cam.position.copy(c.localToWorld(A.fromArray(seat))); c.getWorldQuaternion(cam.quaternion); cam.rotateY(Math.PI + this.turned + (this.lookBack ? Math.PI : 0) - this.steer * 0.13); cam.rotateX(-clamp(rig.pitch, -0.9, 0.9) - 0.04); cam.near = 0.05; rig.focus = 12; return clamp(this.vel.length() / this.tune.speed) * 6
    }
    if (rig.mode !== 'third' || this.steerBy !== 'look' || (this.kind !== 'ship' && this.kind !== 'plane')) return false
    const e = this.pilotView, k = (r: number) => cut ? 1 : 1 - Math.exp(-r * dt), T = this.tune, q = this._ob.quaternion, cp = Math.cos(rig.pitch), back = this.lookBack && this.alive ? -1 : 1; N.set(Math.sin(rig.yaw) * cp * back, -Math.sin(rig.pitch), Math.cos(rig.yaw) * cp * back); axes(q)
    const fast = clamp(this.vel.length() / T.speed), boost = this.boostT > 0 ? 1 : 0, dist = rig.distance, up = P.set(0, 1, 0).addScaledVector(N, -N.y).normalize()
    e.back += (boost * 0.3 + (this.slide ? 0.22 : 0) + fast * 0.12 - e.back) * k(boost ? 5 : 2.5); e.wide += (fast * 6 + boost * 15 + (this.slide ? 7 : 0) - e.wide) * k(4)
    // The craft drifts across the picture as it turns, so that one sees it work.
    B.copy(F).multiplyScalar(back).sub(N); e.sway.lerp(B, k(9)); e.lag.lerp(A.copy(this.vel).multiplyScalar(0.012), k(3)); const at = e.at.copy(this._ob.position).addScaledVector(A.copy(this.mid).applyQuaternion(q), 1).sub(e.lag).addScaledVector(up, rig.o.height ?? 1.5).addScaledVector(e.sway, -dist * 0.32)
    let d = dist * (1 + e.back); const wall = this.g.physics.sweep(at, A.copy(N).negate(), 0.6, { max: d, ignore: [this], tag: '\u0000none' }); if (wall) d = Math.max(this.half.z * 0.6, wall.dist - 0.4); e.d = d < e.d || cut ? d : e.d + (d - e.d) * k(3)
    const cam = rig.three; cam.position.copy(at).addScaledVector(N, -e.d); const floor = this.g.terrainHeight?.(cam.position.x, cam.position.z), water = floor === undefined ? undefined : waterOf(this.g)?.(cam.position.x, cam.position.z), low = Math.max(floor ?? -1e9, water ?? -1e9); if (cam.position.y < low + 1) cam.position.y = low + 1
    cam.up.copy(up); cam.lookAt(A.copy(cam.position).add(N)); cam.up.copy(Y); e.lean += (-this.steer * (this.kind === 'plane' ? 0.16 : 0.09) - (this.rolling > 0 ? this.rollDir * 0.12 * Math.sin(Math.PI * this.rolling / ROLL) : 0) - e.lean) * k(5); cam.rotateZ(e.lean * back); rig.focus = 60; return e.wide
  }
  private pilotView = { back: 0, wide: 0, d: 0, lean: 0, sway: new Vector3(), lag: new Vector3(), at: new Vector3() }

  // ---- looks ----
  private s = { y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0, sq: 0, vsq: 0 }
  private get driven() { return !!this.player || this.controls.gas > 0 || Math.abs(this.speed) > 0.5 }
  private lod = 0; /** @internal pictures for which it shows all its detail, because its portrait is being taken */ _pose = 0
  private detail() {
    const { mesh, lods } = this.rig; if (!mesh || !lods) return
    let d = Infinity; const { list, own } = this.g.render.eyes; for (const e of list) d = Math.min(d, e.far(this._ob.position) * e.three.fov / 60)
    if (own.length > 1) d *= 1.5; const far = lods.length === 3 ? [17, 42] : [11], k = this._pose > 0 ? (this._pose--, 0) : far.filter((x, i) => d > x * (this.lod > i ? 0.9 : 1.05)).length; if (k !== this.lod) { this.lod = k; mesh.geometry = lods[k]; if (lods.length === 3) this.g.render.shades.set(mesh, lods[k ? 2 : 1]) }
  }
  /** @internal springs, wheels and other moving parts, once per drawn frame */
  _frame(dt: number) {
    if (!this._ob.visible || dt <= 0) return
    this.detail(); dt = Math.min(dt, 0.05); const s = this.s, rig = this.rig, T = this.tune, flying = this.kind === 'plane' || this.kind === 'ship' || this.kind === 'heli', S = SURFACES[this.surface] ?? SURFACES.road, speed = this.speed, amount = Math.min(1, Math.abs(speed) / 14)
    if (this._landed) { s.vy -= Math.min(3.4, this._landed * 0.34) * Math.min(1.4, 0.55 + T.travel * 2.2); s.vsq -= Math.min(5, this._landed * 0.6); this._landed = 0 }
    const bump = this.grounded && !flying ? S.rough * (1 - T.offroad * 0.45) * amount : 0, t = this.g.clock.time, wob = (k: number) => Math.sin(t * 31 * k + this.id) * Math.sin(t * 19.3 * k + this.id * 2.1)
    const soft = clamp(1.25 - T.travel * 1.1, 0.72, 1.15), lean = T.lean, maxR = T.turn * T.speed * 0.8
    const wantP = clamp(-this._accF * 0.0032 / soft, -0.1, 0.085) + (this.kind === 'boat' ? -0.13 * smooth(0.25, 0.8, speed / T.speed) : 0) + (this.kind === 'heli' ? this._accF * 0.028 : 0) + (this.boostT > 0 && !flying ? -0.045 : 0)
    const dry = this.kind === 'boat' && this.grounded && !this.wets ? 0.36 * (1 - smooth(0.4, 3, Math.abs(speed))) : 0 /* what the tide has left lies on its bilge */, wantR = flying ? this._accR * (this.kind === 'ship' ? 0.085 : this.kind === 'heli' ? 0.03 : 0) : dry - clamp(this._accR / maxR, -1.3, 1.3) * lean * (this.drifting ? (lean < 0 ? 1.15 : 1.5) : 1)
    for (let i = 0, h = dt / 2; i < 2; i++) {
      const w = 15 * soft, z = 0.42; s.vy += (-w * w * s.y - 2 * z * w * s.vy + wob(1) * bump * 46) * h; s.y = clamp(s.y + s.vy * h, -T.travel * 0.75 - 0.05, 0.22)
      s.vp += (w * w * 0.55 * (wantP - s.p) - 1.05 * w * s.vp + wob(0.83) * bump * 11) * h; s.p += s.vp * h; const wr = lean < 0 ? 9 : w * 0.72; s.vr += (wr * wr * (wantR - s.r) - 1.25 * wr * s.vr + wob(1.17) * bump * 11) * h; s.r += s.vr * h
      s.vsq += (-300 * s.sq - 17 * s.vsq) * h; s.sq = clamp(s.sq + s.vsq * h, -0.22, 0.2)
    }
    const ch = this._chassis, rev = this.held ? this._rev : 0, idle = this.grounded && speed < 1 && !flying && this.kind !== 'board' ? Math.sin(t * 47 + this.id) * 0.0035 * (this.player || this.controls.gas ? 1 + rev * 2.5 : 0) : 0
    const hover = this.kind === 'hover' || (this.kind === 'ship') ? Math.sin(t * 2.1 + this.id) * 0.035 : 0
    ch.position.y = rig.ride + s.y + idle + hover + (dry ? this.half.x * 0.42 * Math.abs(s.r) : 0); ch.rotation.order = 'YXZ'
    const flip = this._trick > 0 ? smooth(0, 1, 1 - this._trick) * Math.PI * 2 : 0, side = Math.abs(this._trickDir) === 1
    ch.rotation.set(s.p + (this._trick > 0 && !side ? -flip : 0), this._spun + (side ? flip * this._trickDir : 0) * (this._trick > 0 ? 1 : 0), s.r); ch.position.z = 0
    if (this.rolling > 0) { const k = 1 - this.rolling / ROLL; ch.rotation.z += this.rollDir * Math.PI * 2 * k * k * (3 - 2 * k) }
    if (this._trick > 0) { const p = rig.size.y * 0.5, a = side ? 0 : flip; ch.position.y += Math.sin((1 - this._trick) * Math.PI) * 0.35 + p * (1 - Math.cos(a)); ch.position.z = p * Math.sin(a) }
    const squash = rig.squash === false ? 0 : s.sq; ch.scale.set(1 - squash * 0.42, 1 + squash, 1 - squash * 0.42)
    // Whoever sits in it has their hips on the seat, however their moves were made.
    if (this.hips && this.rider) { const o = this.rider._ob; this.hips.getWorldPosition(A); rig.seat.worldToLocal(A); o.position.x -= A.x; o.position.y += 0.1 * this.fit - A.y; o.position.z -= A.z }
    // Wheels: steer, spin and reach for the ground.
    const c = this.corners, h = this._h, zf = c[0][1], zb = c[2][1], turnBy = -this.steer * (rig.bars ? 0.24 : this.drifting && !flying ? 0.32 : 0.46), drag = this.controls.brake > 0.3 && speed > 2 && this.grounded ? 0.25 : 1
    for (const w of rig.wheels) {
      const u = clamp((w.z - zb) / Math.max(0.1, zf - zb)), left = w.x >= 0, a = left ? 0 : 1, want = this.grounded ? lerp(h[2 + a] || 0, h[a] || 0, u) : -T.travel * 0.8, k = 1 - Math.exp(-26 * dt)
      w.drop += (clamp(Math.abs(w.x) < 0.1 ? 0 : want, -T.travel, 0.14) - w.drop) * k; w.spin += (this.grounded ? speed / w.r * drag : (this.controls.gas > 0.2 ? T.speed * 0.7 : speed) / w.r) * dt; const node = w.node
      node.position.y = w.y + w.drop - (w.lean ? s.y + idle : 0); node.rotation.order = 'YXZ'; node.rotation.set(w.spin % (Math.PI * 2), w.steer ? turnBy * (w.z < 0 ? -1 : 1) * (this.drifting ? -0.9 : 1) : 0, 0)
    }
    if (rig.steering) rig.steering.rotation.z = this.steer * 1.25; if (rig.bars) rig.bars.rotation.y = -this.steer * 0.24
    if (rig.driver) { const d = rig.driver; d.rotation.set(clamp(this._accF * 0.004, -0.12, 0.16), 0, damp(d.rotation.z, this.steer * (lean < 0 ? 0.1 : 0.2) + this.drifting * 0.1, 8, dt)) }
    if (rig.head) rig.head.rotation.set(0, damp(rig.head.rotation.y, this.lookBack ? 0 : -this.steer * 0.45 - this.drifting * 0.35, 9, dt), 0)
    for (const x of rig.rotors) x.node.rotateOnAxis(x.axis, x.speed * dt * (this.kind === 'plane' ? 0.35 + this.throttle : 1))
    if (rig.turret) { rig.turret.rotation.y = wrapAngle(this.turretYaw - this.yaw); if (rig.barrel) { rig.barrel.rotation.x = this.turretPitch; this._recoil = damp(this._recoil, 0, 6, dt); rig.barrel.position.z = rig.barrelZ - this._recoil * 0.35 } }
    if (rig.motor) { const m = rig.motor, L = this.lit, slow = this.controls.brake > 0.1 && this.driven; m.skin.lights = { ...L, brake: L.brake || slow && speed > -0.5, back: L.back || slow && speed < -0.3 }; if (this.kind === 'tank') m.skin.u.uBelt.value = (m.skin.u.uBelt.value + speed * dt / 0.2) % 1 + 1e-4; m.frame(GLOBALS.gTime.value); this.beams?.frame(m.skin.u.uLamp.value); this._damage?.frame(dt) }
    if (rig.paint) { rig.paint.uBelt.value = (rig.paint.uBelt.value + speed * dt) % 100; rig.paint.uBrake.value = this.controls.brake > 0.1 ? 1 : 0 }
    const flame = this.boostT > 0 ? 1.25 + this._flash * 0.6 : flying ? 0.35 + this.throttle * 0.3 : 0; for (const x of rig.flames) { x.scale.z = damp(x.scale.z, flame * (0.9 + 0.2 * Math.sin(t * 61 + this.id)), 16, dt); x.visible = x.scale.z > 0.04; x.scale.x = x.scale.y = Math.min(1, 0.45 + x.scale.z * 0.6) }
    this._flash = Math.max(0, this._flash - dt * 4)
    this.ghost = this.shy > 0.06 && this.spinT <= 0 && !rig.paint?.uShine.value ? 0.72 + 0.28 * Math.sin(t * 26) : 1
  }
  private paint!: Paint; /** How much of it is there while nothing can hit it: it blinks. */ private ghost = 1; /** For so many seconds: it was hit, or put back on the road. Whoever is safe for another reason, behind a title or after a win, does not blink. */ private shy = 0; /** @internal */ shies(seconds: number) { this.shy = Math.max(this.shy, seconds) } private thin = false
  /** @internal Before each eye looks: whoever drives between a chase camera and its own vehicle is seen through, with all who sit in it, and one that was just put back on the road blinks. In the dark a vehicle has a little light of its own, more if it is the one that this eye follows: red and black ones would be holes in a road of neon. */
  _seen(rig: CameraRig) {
    const s = this.rig.size, r = Math.max(s.x, s.z) / 2, k = Math.min(this.ghost, rig.mode === 'chase' && rig.target !== this ? smooth(r + 0.8, r + 3.2, rig.three.position.distanceTo(this._ob.position)) : 1), who = this.rider
    this.paint.there = k; this.paint.fill = (1 - GLOBALS.gWhite.value) * (rig.target === this ? 0.2 : 0.08); if (who && (k < 1 || this.thin)) this.g.materials.paint(who._ob).there = k; this.thin = k < 1
  }
}
/** The first part of a model whose name fits. */
function named(o: Object3D, like: RegExp): Object3D | undefined { if (like.test(o.name)) return o; for (const c of o.children) { const f = named(c, like); if (f) return f } }
/** Rolls a flying thing upright again. */
function tiltLevel(q: Quaternion, dt: number) { axes(q); const b = Math.atan2(R.y, U.y); spin(q, F, b * (1 - Math.exp(-2.5 * dt))) }
const lists = new WeakMap<Game, Vehicle[]>()
/** Those that leave tracks in snow and sand. */ const ROLLING = new Set<VehicleKind>(['kart', 'car', 'racer', 'buggy', 'truck', 'bike', 'tank', 'board', 'plane'])
const vehiclesOf = (g: Game) => { let l = lists.get(g); if (!l) lists.set(g, l = []); return l }
/** Height of the water at a place, from whichever module has some. */
export function waterOf(g: Game): ((x: number, z: number) => number) | undefined { const w = (g as any).water; return typeof w?.height === 'function' ? (x, z) => { const y = w.height(x, z); return typeof y === 'number' ? y : -Infinity } : undefined }
function surfaceUnder(v: Vehicle): string {
  const g = v.g, land = g.terrainHeight?.(v.pos.x, v.pos.z), s = land !== undefined && v.pos.y > land + 0.7 ? 'road' : (g as any).surfaceAt?.(v.pos.x, v.pos.z)
  return s && s !== 'water' && SURFACES[s] ? s : 'road'
}

/** Works out the moving parts of a model that was not built here: anything called wheel turns. */
export function rigOf(model: Object3D, kind: VehicleKind): VehicleRig {
  const outer = new Group(), chassis = new Group(), wheels: WheelRig[] = [], found: Object3D[] = []
  model.updateMatrixWorld(true); model.traverse((o) => { if (/wheel/i.test(o.name) && !/steer/i.test(o.name) && !found.some((f) => { let p = o.parent; while (p) { if (p === f) return true; p = p.parent } return false })) found.push(o) })
  const box = new Box3().setFromObject(model), size = box.getSize(new Vector3()), mid = box.getCenter(new Vector3())
  for (const o of [...model.children]) chassis.add(o)
  model.add(outer); outer.add(chassis)
  for (const w of found) {
    const b = new Box3().setFromObject(w), c = b.getCenter(new Vector3()), node = new Group(); node.position.copy(c); outer.add(node); w.updateMatrixWorld(true); const m = w.matrixWorld.clone(); node.updateMatrixWorld(true); node.add(w); m.premultiply(node.matrixWorld.clone().invert()); m.decompose(w.position, w.quaternion, w.scale)
    wheels.push({ node, r: Math.max(0.08, (b.max.y - b.min.y) / 2), x: c.x, y: c.y, z: c.z, steer: c.z > mid.z, spin: 0, drop: 0, lean: false })
  }
  const seat = model.getObjectByName('seat') ?? new Object3D(); if (!seat.parent) { seat.position.set(0, size.y * 0.4, -size.z * 0.05); chassis.add(seat) }
  return { chassis, wheels, size, ride: 0, keel: -box.min.y, seat, pose: kind === 'bike' ? 'ride' : 'drive', mid: kind === 'ship' || kind === 'plane' || kind === 'heli' ? mid.clone() : undefined, exhausts: [new Vector3(size.x * 0.2, size.y * 0.25, box.min.z)], flames: [], rotors: [], squash: true, barrelZ: 0 }
}

export { cityControls, flightControls, vehicleControls } from '../input/sets'

declare module '../game' {
  interface Game {
    /** Something to drive: g.vehicle('kart', { control: true }), or a library model with { kind: 'truck' }. It drives well at once; v.tune holds its numbers. */
    vehicle(model?: VehicleKind | string | VehicleModelOptions | Object3D | Sculpture, o?: VehicleOptions): Vehicle
    /** Builds a stylised vehicle to look at, or to pass to g.vehicle: kart, buggy, racer, car, truck, bike, hover, board, tank, boat, plane, heli, ship. */
    vehicleModel(o?: VehicleModelOptions): Object3D
    /** Every vehicle in the scene. */
    readonly vehicles: Vehicle[]
  }
}
const GUESS: [RegExp, VehicleKind][] = [[/kart/, 'kart'], [/buggy|dune/, 'buggy'], [/bike|motor|scooter|cycle/, 'bike'], [/tank/, 'tank'], [/truck|bus|van|lorry|tractor|ambulance|fire/, 'truck'], [/heli|chopper/, 'heli'], [/plane|jet|glider/, 'plane'], [/boat|ship_sail|yacht|raft|canoe/, 'boat'], [/space|ship|rocket|ufo/, 'ship'], [/hover/, 'hover'], [/board|skate|sled/, 'board'], [/formula|racer|f1/, 'racer']]
export const vehiclePlugin: Plugin = {
  name: 'vehicle', order: 5,
  install(g) {
    Object.defineProperty(g, 'vehicles', { get: () => vehiclesOf(g), configurable: true })
    // players: { leave: 'remove' }: what a leaver drove is gone by now and has let them out, so they go as well.
    g.on('leave', (p: any) => { if (p && (g.config.players as { leave?: string } | undefined)?.leave === 'remove') for (const e of [...g.entities]) if ((e as any).player === p) e.remove() })
    g.vehicleModel = (o = {}) => buildVehicle(g, check(o, 'VehicleModelOptions', 'g.vehicleModel') ?? {})
    g._park = (name, o) => g._make(() => parkMotor(g, name, o))
    g.vehicle = (model = 'kart', opt) => {
      const o: VehicleOptions = opt ?? {}
      check(o, 'VehicleOptions', typeof model === 'string' ? `g.vehicle('${model}')` : 'g.vehicle')
      const looks: VehicleModelOptions = {}; for (const k of ['color', 'accent', 'style', 'number', 'seed'] as const) if (o[k] !== undefined) (looks as any)[k] = o[k]
      if (typeof o.driver === 'boolean' || typeof o.driver === 'string') looks.driver = o.driver
      let kind = o.kind, ob: Object3D, real = o.body ?? (typeof model === 'string' && g.assets.meta('model', model)?.motor ? model : undefined)
      if (o.body !== undefined && !g.assets.meta('model', o.body)?.motor) { g.assets.need('model', o.body, 'g.vehicle body'); fail(`g.vehicle: '${o.body}' is not one of the realistic vehicles.`, `They are: real_sedan, real_police_car, real_pickup, real_van, real_ambulance, real_truck, real_jeep, real_bus, real_tractor, real_forklift, real_snowcat, real_motorbike, real_helicopter, real_boat. Any other model is driven as g.vehicle('${o.body}', { kind: 'car' }).`) }
      for (const k of ['wear', 'lights', 'breaks'] as const) if (o[k] !== undefined && !real) fail(`g.vehicle: only a realistic body takes ${k}.`, "g.vehicle('car', { body: 'real_pickup', wear: 0.4, lights: true }).")
      if (real) {
        const m = new MotorModel(g, real, { color: o.color, accent: o.accent, wear: o.wear, dents: o.breaks, seed: typeof o.seed === 'number' ? o.seed : g.vehicles.length }), meta = m.meta; kinds(g).models.add(m); kind ??= typeof model === 'string' && model in VEHICLES && model !== 'kart' && (meta.kind === 'heli' || meta.kind === 'boat' || meta.kind === 'bike' || meta.kind === 'tank') === (model === meta.kind) ? model as VehicleKind : meta.kind as VehicleKind
        ob = m.root; ob.userData.rig = m.rig(); ob.userData.tune = meta.tune; ob.userData.sound = meta.sound
      } else if (typeof model === 'string' && model in VEHICLES) { kind ??= model as VehicleKind; ob = buildVehicle(g, { kind: model as VehicleKind, ...looks }) }
      else if (typeof model === 'string') {
        if (!g.assets.has('model', model)) { const near = closest(model, Object.keys(VEHICLES)); if (near.length && !g.tool.catalog?.model?.includes(model)) fail(`g.vehicle('${model}'): that is neither a kind of vehicle nor a library model.`, `Did you mean ${near.map((x) => `"${x}"`).join(' or ')}? Kinds are: ${Object.keys(VEHICLES).join(', ')}.`) }
        const md = g.assets.model(model, 'g.vehicle'), text = `${model} ${md.meta.tags ?? ''}`; kind ??= GUESS.find(([re]) => re.test(model as string))?.[1] ?? GUESS.find(([re]) => re.test(text))?.[1] ?? 'car'; ob = md.root.clone(true)
        for (const c of [...ob.children]) if (/_lod\d$/.test(c.name)) ob.remove(c)
      } else if (model instanceof Sculpture) { ob = model.copy(); kind ??= fail("g.vehicle(): what does your model drive like?", `Say so: g.vehicle(model, { kind: 'ship' }). Kinds are: ${Object.keys(VEHICLES).join(', ')}.`) }
      else if ((model as any).isObject3D) ob = model as Object3D
      else { const m = check(model as VehicleModelOptions, 'VehicleModelOptions', 'g.vehicle'); kind ??= m.kind ?? 'kart'; ob = buildVehicle(g, { kind, ...looks, ...m }) }
      kind ??= 'kart'; pickNamed(VEHICLES, kind, 'kind of vehicle', 'g.vehicle')
      if (o.jets) { const rig: VehicleRig = ob.userData.rig ??= rigOf(ob, kind), k = Math.max(1, rig.size.x * 0.22); rig.exhausts = o.jets.map((p) => new Vector3(...p)); for (const f of rig.flames) f.removeFromParent(); rig.flames = rig.exhausts.map((p) => { const f = flame(k); f.position.copy(p); rig.chassis.add(f); return f }) }
      const v = g._make(() => new Vehicle(g, o, ob, kind))
      if (o.driver instanceof Entity) v.enter(o.driver)
      if (real && (typeof o.driver === 'string' || o.driver === true)) v.enter(g.character(typeof o.driver === 'string' ? o.driver : fail("g.vehicle: driver: true does not say who sits in a realistic vehicle.", "Name a person: { driver: 'real_casual_m' }."), { pos: [v.pos.x, v.pos.y, v.pos.z] } as any), false)
      if (real) { v.lights(o.lights ?? false); if (o.breaks) v._damage = new Damage(v, v.rig.motor!) }
      if (o.control) v.control(o.control, o.camera)
      return v
    }
  },
  sceneStart(g) { (g as any)._wheelFx = new WheelFx(g); g.on('view', (rig: CameraRig) => { for (const v of vehiclesOf(g)) v._seen(rig) }) }, sceneReady(g) {
    const all = vehiclesOf(g), later = motorsLater(g); if (all.some((v) => v.rig.flames.length)) { const f = flame(1); f.visible = true; later.push(f) } if (later.length) void g.prepare(() => later)
    // Whoever plays may get in: their shaders know from the start how to be seen through.
    if (all.length) { (g as any)._wheelFx.ready(); for (const p of g.players) if (p.entity && !(p.entity instanceof Vehicle)) g.materials.paint(p.entity._ob).there ??= 1 }
  },
  sceneEnd(g) { motorsEnd(g); for (const v of vehiclesOf(g)) v._free(); vehiclesOf(g).length = 0; (g as any)._wheelFx.dispose() },
  tick(g, dt) {
    // Slipstream: sit close behind someone for a second and it flings you past.
    const list = vehiclesOf(g)
    for (const v of list) {
      const T = v.tune; let in_ = false; const s = v.speed
      if (s > T.speed * 0.6 && v.grounded && !v.spinning && v.kind !== 'tank') { axes(v.quat); for (const o of list) { if (o === v || !o.alive) continue; A.subVectors(o.pos, v.pos); const along = A.dot(F); if (along > v.half.z + 1 && along < 15 && Math.abs(A.dot(R)) < 1.7 + along * 0.05 && Math.abs(A.dot(U)) < 2 && o.vel.dot(F) > 9) { in_ = true; break } } }
      v.draft = in_ ? v.draft + dt / 1.15 : Math.max(0, v.draft - dt * 1.4); if (v.draft >= 1) { v.draft = 0; if (v.boosting < 0.3) { v.boost(1, T.boost * 0.6); v.emit('slipstream') } }
    }
  },
  postTick(g, dt) { for (const v of vehiclesOf(g)) if (v.alive && !v.asleep) v._after(dt) },
  frame(g, dt) { motorsFrame(g, dt); const fx = (g as any)._wheelFx as WheelFx; for (const v of vehiclesOf(g)) { v._frame(dt); if (v.rig.motor && v.player) (v._mirrors ??= new SideMirrors(v)).frame(); if (v._fx) { fx.emit(v, dt, soilAt(g, v.surface)); v._juice!.frame(dt) } } fx.frame(dt) },
}
