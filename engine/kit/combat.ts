// Fighting, throwing, picking up and using things: the verbs most games share.
import { lay } from './devices'
import { found, glint, supply } from './supplies'
import { LevelThing } from '../world/level/things'
import { Box3, BoxGeometry, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Mesh, Object3D, OctahedronGeometry, Shape, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { Entity, type Hurt } from '../core/entity'
import { about } from './zone'
import { check, fail, warn } from '../core/errors'
import { woundOf } from '../char/throats'
import { angleTo, clamp, toColor, toVec, yawOf, type Place, type Tint } from '../core/math'
import { Streaks, type Streak } from './shots'
import { Character } from '../char/character'
import { heldObject, type Held } from '../char/held'
import { ajar, guess, seenOf, type How, WHOLE } from '../char/motion/knobs'
import type { Use } from '../char/motion/work'
import type { Maker, Nimble } from '../char/skills'
import { installStatus, leave, type Leaves } from './status'
import { locks } from './lock'
import { openAt } from '../ai/body'
import { sourceOf, t } from '../ui/lines'
export { Power, type AfflictOptions, type ModOptions, type PowerOptions, type StatusName } from './status'

// ---- melee ----
export interface StrikeOptions {
  /** The move to play: 'attack', 'heavy', 'kick', 'punch' …. */
  move?: string
  /** Default 10. */
  damage?: number
  /** How far it reaches from the body's middle, in metres. Default 2.1. */
  range?: number
  /** How wide it sweeps, in radians. Default 2. Use TAU for a spin. */
  arc?: number
  /** How hard it knocks back, in metres per second. Default 5. */
  push?: number
  /** Lifts what it hits. */
  lift?: number
  /** Seconds until it lands. Default comes from the move. */
  at?: number
  /** Seconds before the next strike may begin. Default shortly after it lands. */
  recover?: number
  /** Metres it steps forward. Default 0.8. */
  lunge?: number
  /** Playing speed of the move. Default 1.25. */
  speed?: number
  /** Only things with this tag. Default: everything with health that is not on the same team. */
  tag?: string
  /** Stamina it costs. */
  cost?: number
  /** Colour of the swing's trail, or false for none. */
  trail?: Tint | false
  /** A name for your own rules, passed on to hurt handlers. */
  kind?: string
  /** Sound of the swing. */
  sfx?: string | false
  /** Effect where it lands: any name from g.fx, or false for none. */
  fx?: string | false
  /** Runs for each thing it reaches: after the harm, with the health it took, and also when that is 0 (damage: 0, a relic, a raised shield). Whoever is safe, rolling or of the same team is not reached. */
  hit?: (target: any, damage: number) => void
  /** What it leaves behind: 'burn', 'poison', 'slow', 'freeze', 'stun', or ['burn', { seconds: 5 }]. */
  afflict?: Leaves
}
export interface FightOptions {
  /** What pressing attack again and again does, one strike after another. */
  combo?: StrikeOptions[]
  /** What the heavy action does. */
  heavy?: StrikeOptions
  /** Multiplies all damage. */
  damage?: number
  /** Most stamina. Leave out for none. Attacks, rolls and blocking use it. */
  stamina?: number
  /** Stamina regained per second. Default 28. */
  regain?: number
  /** Share of damage stopped while blocking. Default 0.9. */
  block?: number
  /** Seconds after raising the shield in which a hit is parried: no damage, and the attacker is stunned. Default 0.18. */
  parry?: number
  /** Turns to the nearest enemy when attacking, within this many metres. Default 4. */
  assist?: number
}
declare module '../char/character' {
  interface CharacterOptions {
    /** How it fights when a player presses attack, heavy, block or lock. true uses good defaults. */
    fight?: boolean | FightOptions
  }
  interface Character {
    fight?: Required<Pick<FightOptions, 'combo' | 'heavy' | 'damage' | 'regain' | 'block' | 'parry' | 'assist'>> & { stamina?: number }
    /** Left to spend on attacks and rolls. */ stamina: number
    maxStamina: number
    /** The enemy it is locked on to. */ target?: Entity
    /** Swings a weapon or a fist. False: it is not ready. */
    strike(o?: StrikeOptions): boolean
    /** Cannot act for some seconds, seeing stars. */ stun(seconds?: number): void
    /** @internal */ _fightT: { next: number; combo: number; comboAt: number; blockAt: number; rest: number; /** counts what stopped a swing */ broke: number }
  }
}
const COMBO: StrikeOptions[] = [{ move: 'attack' }, { move: 'attack2' }, { move: 'attack3', damage: 16, push: 8, lunge: 1.2, arc: 2.2 }]
const HEAVY: StrikeOptions = { move: 'heavy', damage: 26, push: 11, lift: 4, range: 2.5, arc: 2.6, lunge: 1.1, speed: 1.1, cost: 26 }
const _v = new Vector3(), _w = new Vector3(), _at = new Vector3()

// ---- things that fly ----
export interface ShootOptions {
  /** Who fires it. Its aim is used if you give no direction, and it cannot be hit by it. */
  from?: any
  /** Where it starts. Default: the shooter's hand or chest. */
  pos?: Place
  /** Which way it flies. */
  dir?: Place
  /** Fly towards this place or entity instead of dir; with gravity it is thrown in an arc that comes down there. Leads moving targets when lead is set. */
  at?: Place
  /** Aim ahead of a moving target. */
  lead?: boolean
  /** Metres per second. Default 28. 0 or Infinity hits at once, like a bullet. */
  speed?: number
  /** Metres that a shot which hits at once reaches. Default 150. */
  range?: number
  /** Default 10. */
  damage?: number
  /** Pull of gravity, as a factor: 0 flies straight, 1 falls like a stone. For flasks, bombs and arrows. */
  gravity?: number
  /** Half its thickness in metres. Default 0.12. */
  r?: number
  /** Knock-back, in metres per second. Default 3. */
  push?: number
  /** What flies: a library model, or one of your own from g.model, with its tip along +Z. Leave out for a glowing bolt. */
  model?: Held
  scale?: number
  /** Colour of the bolt and its trail. */
  color?: Tint
  /** Turns towards its target by this many radians per second. */
  homing?: number
  /** Goes through this many targets. */
  pierce?: number
  /** Bounces off walls this many times. */
  bounces?: number
  /** Random spread in radians. */
  spread?: number
  /** Seconds before it vanishes. Default 3. */
  life?: number
  /** Explodes with this radius when it lands. */
  blast?: number
  /** Only hurts things with this tag. */
  tag?: string
  /** Effect where it lands (docs: fx). */
  fx?: string | false
  /** Sound when fired. */
  sfx?: string | false
  /** A name for your own rules, passed on to hurt handlers as info.kind. Default 'shot'. */
  kind?: string
  /** Runs when it hits something. target is undefined for the ground and walls. */
  hit?: (target: any, point: Vector3, shot: any) => void
  /** Trail behind it. Default true. */
  trail?: boolean
  /** What it leaves behind: 'burn', 'poison', 'slow', 'freeze', 'stun', or ['burn', { seconds: 5 }]. */
  afflict?: Leaves
  /** Metres its streak of light is long. Default from its speed. */
  length?: number
}
/** Something flying: an arrow, a bolt, a grenade. */
export class Shot extends Entity {
  dir = new Vector3(); left: number; hits = new Set<Entity>(); spin = 0; /** @internal */ readonly _glow = new Color(); _thick = 0.12; _long = 1
  /** The object that flies. A streak of light has none until you ask for it. */
  get object() { if (!this._ob.parent && this.alive) this.g.scene.add(this._ob); return this._ob }
  constructor(g: Game, readonly o: ShootOptions, pos: Vector3, vel: Vector3, object: Object3D) { super(g, { pos: [pos.x, pos.y, pos.z], life: o.life ?? 3, tag: 'shot', team: o.from?.team }, object); this.vel.copy(vel); this.left = o.pierce ?? 0; this.aimAlong() }
  private aimAlong() { if (this.vel.lengthSq() > 1e-6) { this._yaw = null; this.quat.setFromUnitVectors(_w.set(0, 0, 1), _v.copy(this.vel).normalize()) } }
  /** @internal */ _move(dt: number) {
    const o = this.o, g = this.g, v = this.vel; if (o.gravity) v.y -= g.physics.gravity * o.gravity * dt
    const aim: any = o.at; if (o.homing && aim?.pos && aim.alive !== false) { const want = _v.copy(standing(aim)); if (!aim._struck) want.y += (aim.height ?? 1) * 0.55; want.sub(this.pos).normalize(); const s = v.length(), now = _w.copy(v).divideScalar(s || 1), a = now.angleTo(want), k = Math.min(1, o.homing * dt / Math.max(1e-4, a)); now.lerp(want, k).normalize(); v.copy(now).multiplyScalar(s) }
    let step = v.length() * dt; const dir = _v.copy(v).normalize().clone()
    for (let i = 0; i < 4 && step > 1e-5 && this.alive; i++) {
      const r = o.r ?? 0.12, k = g.physics.gates?.cross(this.pos, dir, step + r + 0.05), far = k?.d ?? Infinity, gate = far <= step ? k!.gate : undefined, way = gate ? far : step, hit = strikeAlong(g, this.pos, dir, way, r, o, this.hits, this._ign ??= [o.from], far)
      if (!hit) { this.pos.addScaledVector(dir, way); if (!gate) break; step -= way; gate.place(this.pos).addScaledVector(gate.other.front, 1e-3); gate.way(v); gate.way(dir); this._p0.copy(this.pos); this._jump = true; continue }
      this.pos.addScaledVector(dir, Math.max(0, hit.dist)); step -= Math.max(1e-3, hit.dist)
      if (hit.entity && hit.entity.maxHp > 0 && !hit.solid) { this.land(hit.entity, hit.point, dir); this.hits.add(hit.entity); this._ign!.push(hit.entity); if (this.left-- > 0) continue; this.end(hit.point, hit.normal, bleeds(hit.entity)); return }
      if ((o.bounces ?? 0) > (this.data.bounced ?? 0)) { this.data.bounced = (this.data.bounced ?? 0) + 1; const n = hit.normal; v.addScaledVector(n, -2 * v.dot(n)).multiplyScalar(0.72); dir.copy(v).normalize(); this.pos.addScaledVector(n, 0.03); step *= 0.72; this.emit('bounce'); continue }
      o.hit?.(hit.entity, hit.point, this); this.end(hit.point, hit.normal); return
    }
    this.aimAlong()
  }
  private _ign?: Entity[]
  private land(e: Entity, p: Vector3, dir: Vector3) { const o = this.o; if (!o.blast) { const push = o.push ?? 3, safe = e.safe > 0, did = e.hurt(o.damage ?? 10, { from: o.from, push: 0, point: p, kind: o.kind ?? 'shot', leaves: nameOf(o.afflict) }); if (o.afflict && !safe && (did > 0 || o.damage === 0)) leave(e, o.afflict, o.from); if (push && !e._struck) e.push(new Vector3(dir.x, 0.15, dir.z).multiplyScalar(push)) } o.hit?.(e, p, this) }
  private end(p: Vector3, n: Vector3, fx = 'hit_spark') { const o = this.o; if (o.blast) (this.g as any).explode?.(p, { r: o.blast, damage: o.damage ?? 30, push: o.push ?? 10, from: o.from }); else if (o.fx !== false) this.g.fx?.(o.fx ?? fx, p, { dir: n, color: fx === 'blood' ? undefined : o.color }); this.remove() }
}
/** Where something is in the world: of what is carried, pos is only its place on board. */
const standing = (e: Entity) => e.parent ? e.place : e.pos
/** Which way somebody looks in the world: of one who is carried, yaw is only how they are turned on board. */
const heading = (e: Entity) => { if (!e.parent) return e.yaw; const f = e.forward; return yawOf(f.x, f.z) }
/** Does it sit in something? Then that is what gets hit: its own pos is a place in there. */
const seated = (e: Entity) => (e.parent as { rider?: Entity } | undefined)?.rider === e
/** Everybody with a tag who takes things and enters places. Whoever drives does so for the car, wherever that goes, and stays who he is when he gets in or out. */
/** What can be hurt now, listed once per step for all shots. */
const preys = new WeakMap<Game, { tick: number; n: number; last?: Entity; list: Entity[] }>()
function preyOf(g: Game) {
  const E = g.entities, last = E[E.length - 1]; let p = preys.get(g); if (!p) preys.set(g, p = { tick: -1, n: 0, list: [] })
  if (p.tick !== g.clock.tick || p.n !== E.length || p.last !== last) { p.tick = g.clock.tick; p.n = E.length; p.last = last; p.list.length = 0; for (const e of E) if (e.maxHp > 0 && e.alive && !e.bodiless && !seated(e)) p.list.push(e) } return p.list
}
const RAY: { max: number; ignore: Entity[] } = { max: 0, ignore: [] }
/** What a shot meets on so many metres. gate: after so many there is an opening, and the wall round that is nothing to it. */
function strikeAlong(g: Game, pos: Vector3, dir: Vector3, dist: number, r: number, o: ShootOptions, skip: Set<Entity>, ignore: Entity[], gate = Infinity) {
  RAY.max = Math.max(1e-3, Math.min(dist + r, gate - 0.02)); RAY.ignore = ignore; const wall = g.physics.ray(pos, dir, RAY); let best: { dist: number; point: Vector3; normal: Vector3; entity?: Entity; solid: boolean } | undefined
  const W = wall?.entity, able = (e: Entity) => !(o.tag && !e.is(o.tag)) && !(o.from?.team && e.team === o.from.team)
  if (wall && !(W && (W.actor || W.maxHp > 0))) best = { dist: Math.max(0, wall.dist - r), point: wall.point, normal: wall.normal, entity: wall.entity, solid: true }
  // Big things are met where their surface is.
  else if (wall && W && !W.actor && W.alive && W !== o.from && !skip.has(W) && wall.dist <= dist && able(W) && (W._struck?.(pos, dir, dist, r) ?? 0) === 0) best = { dist: wall.dist, point: wall.point, normal: wall.normal, entity: W, solid: false }
  // Living things are tested as upright capsules, a little generous, because near misses feel unfair.
  for (const e of preyOf(g)) {
    if (!e.alive || e.maxHp <= 0 || skip.has(e) || e === o.from || !able(e)) continue
    if (e._struck) { const d = e._struck(pos, dir, dist, r); if (d > 0 && (!best || d < best.dist)) best = { dist: d, point: pos.clone().addScaledVector(dir, d), normal: dir.clone().negate(), entity: e, solid: false }; continue }
    const c: any = e, at = standing(e), rad = (c.radius ?? c.data.radius ?? 0.5) + r + 0.08, h = c.height ?? 1.2, up = c.nerves?.clung ?? 0, foot = up > h ? at.y + up - h : at.y + up, t = clamp((at.x - pos.x) * dir.x + (at.z - pos.z) * dir.z + clamp(pos.y, foot, foot + h) * dir.y - pos.y * dir.y, 0, dist)
    const x = pos.x + dir.x * t - at.x, z = pos.z + dir.z * t - at.z, y = pos.y + dir.y * t; if (x * x + z * z > rad * rad || y < foot - r - 0.1 || y > foot + h + r) continue
    const d = Math.max(0, t - Math.sqrt(Math.max(0, rad * rad - x * x - z * z)) * 0.8); if (!best || d < best.dist) best = { dist: d, point: new Vector3(pos.x + dir.x * d, y, pos.z + dir.z * d), normal: dir.clone().negate(), entity: e, solid: false }
  }
  return best && best.dist <= dist ? best : undefined
}

// ---- things to pick up and use ----
export interface PickupOptions {
  pos?: Place
  /** Library model, one of your own from g.model, or a three.js object. */
  model?: Held
  /** A shape instead of a model: 'coin', 'gem', 'heart', 'star', 'orb', 'key', 'crystal'. 'battery' (for the torch), 'medkit' (40 health) and 'ammo' (6 rounds for the gun in hand) do their work by themselves and stay there while nobody needs them. */
  shape?: PickupShape
  /** How much of a battery (0 to 1), health or rounds is in it. */
  amount?: number
  color?: Tint
  scale?: number
  /** Who may take it: a tag. Default 'player'. */
  by?: string
  /** How close they must come, in metres. Default 1. */
  r?: number
  /** Flies to them from this distance. */
  magnet?: number
  /** Runs when it is taken. */
  get?: (who: any, self: any) => void
  /** Can they take it now? Otherwise it stays where it lies. */
  when?: (who: any) => boolean
  tag?: string | string[]
  /** Comes back after this many seconds. */
  respawn?: number
  sfx?: string | false
  fx?: string | false
  /** Seconds before it vanishes on its own. */
  life?: number
  /** Floats and turns. Default true; in the looks horror and noir things lie where they are and are also taken by hand. */
  float?: boolean
  /** Is thrown from this place in an arc and lands at pos, as out of a chest. It can be taken once it has landed. */
  toss?: Place
}
export interface LootOptions {
  /** How far it scatters, in metres. Default 1.7. */
  r?: number
  /** Flies to the player from this distance. Default 5. */
  magnet?: number
  /** Seconds before what nobody took is gone. Default 25. */
  life?: number
  /** Who may take it: a tag. Default 'player'. */
  by?: string
}
export type PickupShape = 'coin' | 'gem' | 'heart' | 'star' | 'orb' | 'key' | 'crystal' | 'battery' | 'medkit' | 'ammo' | 'flare' | 'stone' | 'bottle' | 'can'
export interface UseOptions {
  /** Said on the prompt: 'Open', 'Talk', 'Pull the lever'. Give a function where that changes: () => gate.isOpen ? 'Close' : 'Open'. What hands open (see how) says Close by itself while it is open. */
  label?: string | ((who: any) => string)
  /** Metres. Default 2.2. */
  r?: number
  /** Which action uses it. Default 'interact'. Two things in reach on two buttons are both offered; only on the same one the nearer wins, see prefer. */
  action?: string
  /** Hold it down for this many seconds: the prompt says so and a ring fills. Whoever lets go or is driven off goes on where they stopped. */
  hold?: number
  /** Works once only. */
  once?: boolean
  /** Metres by which it wins over other things in reach on the same button. By itself people win by 1: a talk comes before the jar beside them. */
  prefer?: number
  /** Can also be used by somebody who drives or rides. Default false. */
  riding?: boolean
  /** Return false to say it cannot be used now. */
  when?: (who: any) => boolean
  /** How people work it with their hands: 'lever', 'valve', 'chest' …. Left out, it follows from the label, the name and the parts of the thing, and your run moves what has to move. Said, the part under the hand moves by itself: that called arm or lever, wheel, crank, button, lid, drawer. false: no hand goes there. */
  how?: How | false
  /** Where a hand goes, seen from the thing in metres: [0, 1.1, 0.2]. Default: that part, else the near side of it at the height of a hand. */
  grip?: [number, number, number]
  /** What is still missing, said to whoever tries: needs: () => !s.key && 'It is *locked*.' Nothing then: it works. */
  needs?: (who: any) => string | false | undefined
  /** What happens. People reach for the thing first, and it happens when a hand is on it: hardly later than a quarter of a second where it is within reach, and at a run as they slap it in passing. */
  run: (who: any, self: any) => void
}
interface Usable { e: Entity; o: UseOptions; done: boolean; /** How hands work it, once it was asked. */ how?: How }

declare module '../game' {
  interface Game {
    /** @internal What one who fights does by itself on a step, before it moves. */ _fight(e: Character, dt: number): void
    /** Fires something: g.shoot({ from: hero, damage: 12, speed: 30 }). It flies, hits, hurts and shows it. */
    shoot(o: ShootOptions): Shot | undefined
    /** Something to walk into and take, with sparkle and sound: g.pickup({ shape: 'coin', pos: [3, 4], get: () => coins++ }). */
    pickup(o: PickupOptions): Entity
    /** Scatters things around a place that then fly to the player: g.loot(enemy, { coin: 5, heart: 1 }, (what) => { if (what === 'coin') g.state.gold++ }). Names are shapes of g.pickup or library models. */
    loot(at: Place, what: Partial<Record<PickupShape | (string & {}), number>>, get: (what: string, who: any) => void, o?: LootOptions): void
    /** Lets people use a thing with a button; the prompt appears by itself: g.use(chest, { label: 'Open', run: (who) => … }). What it gives back has remove(), which takes the offer away again, and thing: at a place without one that is an entity of its own, for tests: t.use(offer.thing). Nobody is offered himself: what is said of somebody who is played is for the others. */
    use(e: Entity | LevelThing | Place, o: UseOptions): { /** What is used: at a place without a thing an entity that stands for it. */ thing: Entity; remove(): void }
    /** Puts a character back at the last g.checkpoint with full health. */
    respawn(e: any): void
  }
}
/** How far a thing is from being what somebody looks at with their own eyes: the angle beside it counts most, then how near it is. Of a paper on a lever the lever comes first: it can be read at any time. */
function aside(w: any, u: Usable, d: number) {
  let b = (u.e.data.$bulk ?? bulks.get(u.e)) as [number, number] | undefined; if (!b) { const x = new Box3(), s = new Vector3(); if (!u.e.actor && !u.e._true((ob) => x.setFromObject(ob)).isEmpty()) x.getSize(s); bulks.set(u.e, b = u.e.actor ? [(u.e as any).height * 0.6, 0.4] : x.isEmpty() ? [0, 0.2] : [(x.min.y + x.max.y) / 2 - u.e.pos.y, Math.max(0.05, Math.min(1.2, Math.max(s.y, Math.min(s.x, s.z)) / 2))]) }
  const eye = w.eyes as Vector3, at = standing(u.e), to = _to.copy(at).setY(at.y + b[0]).sub(eye), far = Math.max(0.2, to.length()), a = Math.acos(clamp(to.dot(w.aim) / far, -1, 1))
  return Math.max(0, a - Math.atan(b[1] / far) - 0.12) * 2.4 + a * 0.3 + d * 0.5 + (/^(read|note|look at)\b/i.test(sourceOf(saysOf(u, w))) ? 0.2 : 0)
}
const bulks = new WeakMap<Entity, [number, number]>(), _to = new Vector3()
/** How far somebody stands from a thing they could use: from its middle, or from the side of something big. */
export function gapTo(w: Entity, e: Entity) {
  let d = w.dist(e) - (e.data.radius ?? 0); if (d < 1 || d > 12 || !e.body || e.actor) return d
  const at = { x: w.pos.x, y: w.pos.y + 0.9, z: w.pos.z }; for (const c of e.body.colliders) { const q = c.projectPoint(at, true); if (q) d = Math.min(d, 0.35 + (q.isInside ? 0 : Math.hypot(q.point.x - at.x, q.point.z - at.z))) } return d
}
/** Realistic people and creatures bleed; stars and rings are for the others. */
/** What comes out of realistic bodies: blood, ice, ash or the plaster of a doll. */
/** Turns the way to a place into the way to throw something there, by the lower of the two arcs that end in it, and gives back how fast: harder than asked where that would not get so far. */
function lob(to: Vector3, speed: number, pull: number): number {
  const x = Math.hypot(to.x, to.z), { y } = to; if (x < 0.05) return speed
  const v = Math.max(speed, Math.sqrt(pull * (y + Math.hypot(x, y))) * 1.0001), v2 = v * v, rise = (v2 - Math.sqrt(Math.max(0, v2 * v2 - pull * (pull * x * x + 2 * y * v2)))) / (pull * x); to.set(to.x / x, rise, to.z / x); return v
}
/** What a blow leaves behind, by its name. */
export const nameOf = (l: Leaves | undefined) => typeof l === 'object' ? l[0] : l
const bleeds = (e: any) => { const n = String(e?.modelName ?? ''); return /^real_/.test(n) ? woundOf(n, !!e.nerves?.beast) : undefined }
/** Is a hittable b? */
const foe = (a: Entity, b: Entity, tag?: string) => b.alive && b !== a && b.maxHp > 0 && !b.bodiless && !seated(b) && (tag ? b.is(tag) : !(a.team && a.team === b.team) && !(a.is('player') && b.is('player') && !a.team))

const streaks = new WeakMap<Game, Streaks>()
export const combatPlugin: Plugin = {
  name: 'combat', order: 3,
  frame(g, _dt, alpha) { streaks.get(g)?.frame(alpha) },
  sceneReady(g) { streaks.get(g)!.ready() }, sceneEnd(g) { streaks.get(g)?.clear() },
  install(g) {
    (this as any).status = installStatus(g); streaks.set(g, new Streaks(g))
    const C = Character.prototype as Character
    C.strike = function (this: Character, o: StrikeOptions = {}) {
      check(o, 'StrikeOptions', `${this.label}.strike`); const g = this.g, T = this._fightT ??= { next: 0, combo: 0, comboAt: -9, blockAt: -9, rest: 0, broke: 0 }
      if (!this.alive || this.swimming || g.time < T.next || (o.cost && this.maxStamina && this.stamina < Math.min(o.cost, this.maxStamina * 0.2))) return false
      const move = o.move ?? 'attack', t = this.timing(move), speed = o.speed ?? 1.25, lands = o.at ?? t.hit / speed, recover = o.recover ?? Math.min(t.seconds / speed, lands + 0.26), F = this.fight
      if (o.cost) { this.stamina = Math.max(0, this.stamina - o.cost); T.rest = 0.7 }
      T.next = g.time + recover; this.rooted = Math.max(this.rooted, recover); this.blocking = false
      const near = this.target?.alive ? this.target : F?.assist ? closestFoe(this, F.assist, o.tag) : undefined
      const here = standing(this), wide = near ? openAt(near, here, _at) : 0; if (near) this.face(_at); else if (this.player && !this.strafe && this.player.input.dir.lengthSq() > 0.1) this.yaw = yawOf(this.player.input.dir.x, this.player.input.dir.z)
      const lunge = o.lunge ?? 0.8, gap = near ? Math.hypot(_at.x - here.x, _at.z - here.z) - wide - this.radius - 0.35 : Infinity, go = Math.min(lunge, Math.max(0, gap)); if (go > 0.05) { const f = this.forward, v = go / Math.max(0.12, lands) * 1.2; this.vel.x = f.x * v; this.vel.z = f.z * v; (this as any).burst = { v: new Vector3(f.x * v, 0, f.z * v), t: 0, total: lands + 0.06, drag: 3 } }
      if (this._plays(move)) this.play(move, { speed, fade: 0.07 })
      g.sfx?.(o.sfx ?? 'whoosh', { at: this, volume: 0.45 }); if (o.trail !== false && (o.trail || !this.nerves?.beast)) (g as any).trail?.(this, { color: o.trail ?? '#ffffff', kind: 'swing', seconds: 0.22, reach: o.range ?? 2.1, delay: Math.max(0, lands - 0.12) })
      if (!this.player) (g as any)._strikes?.(this, near, lands)
      const broke = T.broke
      g.after(lands, () => {
        if (!this.alive || T.broke !== broke) return
        const range = o.range ?? 2.1, half = (o.arc ?? 2) / 2, me = standing(this), yaw = heading(this); let any = false, fell = false
        for (const e of g.entities) {
          if (!foe(this, e, o.tag)) continue; const r = openAt(e, me, _at), d = Math.hypot(_at.x - me.x, _at.z - me.z); if (d - r > range || Math.abs(_at.y - me.y) > Math.max(this.height, 2)) continue
          if (d > r + 0.4 && Math.abs(angleTo(yaw, yawOf(_at.x - me.x, _at.z - me.z))) > half + Math.asin(clamp(r / Math.max(d, r)))) continue
          const p = new Vector3(_at.x, me.y + this.height * 0.6, _at.z).lerp(_v.set(me.x, me.y + this.height * 0.6, me.z), clamp(r / Math.max(d, 0.1)))
          const safe = e.safe > 0, dmg = e.hurt((o.damage ?? 10) * (F?.damage ?? 1), { from: this, push: o.push ?? 5, lift: o.lift, point: p, kind: o.kind ?? 'strike', move, leaves: nameOf(o.afflict) }); if (dmg > 0) { any = true; if (!e.alive) fell = true; if (o.fx !== false && !((e as any).player?.local && (e as any).player.camera?.mode === 'first')) g.fx?.(o.fx ?? bleeds(e) ?? (dmg >= 16 ? 'hit_crit' : this.holding('right') ? 'hit_slash' : 'hit_blunt'), p, { dir: this.forward }) }
          if (safe) continue; o.hit?.(e, dmg); if (o.afflict && (dmg > 0 || o.damage === 0) && !(e as any).blocking) leave(e, o.afflict, this)
        }
        if (any && this.player) { const big = (o.damage ?? 10) >= 16; (g as any).hitstop?.(fell ? 0.11 : big ? 0.09 : 0.055); this.player.camera.shake(fell || big ? 0.35 : 0.2); if (fell) this.player.camera.punch(4); this.player.input.rumble(big ? 0.8 : 0.4, 0.12) }
        this.emit('strike', any)
      })
      return true
    }
    C.stun = function (this: Character, seconds = 1) { if (!this.alive) return; this.rooted = Math.max(this.rooted, seconds); if (this._fightT) { this._fightT.next = Math.max(this._fightT.next, this.g.time + seconds); this._fightT.broke++ } this.blocking = false; this.emit('stun', seconds); if (!this.nerves) this.g.fx?.('dizzy', this, { on: this, seconds }); if (this.can('stun')) this.play('stun', { seconds }) }
    // Blocking and parrying
    C._beforeHurt = function (this: Character, info: Hurt) {
      const F = this.fight; if (!F || !this.blocking || !info.from) return; const at = standing(info.from), me = standing(this)
      if (Math.abs(angleTo(heading(this), yawOf(at.x - me.x, at.z - me.z))) > 1.4) return
      info.blocked = true; const T = this._fightT
      if (this.g.time - T.blockAt <= F.parry) { info.amount = 0; (info.from as Character).stun?.(1.4); this.emit('parry', info.from); this.g.fx?.('parry', this.center.addScaledVector(this.forward, 0.6)); this.g.sfx?.('parry', { at: this }); (this.g as any).slowmo?.(0.3, 0.25); this.player?.camera.punch(8) }
      else { if (this.maxStamina) { this.stamina -= info.amount * 1.1; T.rest = 0.6; if (this.stamina <= 0) { this.stamina = 0; this.blocking = false; this.stun(0.9); return } } info.amount *= 1 - F.block; this.g.fx?.('block', this.center.addScaledVector(this.forward, 0.6)); this.g.sfx?.('block', { at: this }); if (this.can('block_hit')) this.play('block_hit', { speed: 1.4 }) }
    }
    const closestFoe = (c: Character, r: number, tag?: string) => { let best: Entity | undefined, bd = r; for (const e of g.entities) { if (!foe(c, e, tag)) continue; const at = standing(c), wide = openAt(e, at, _at), d = Math.hypot(_at.x - at.x, _at.z - at.z) - wide, off = Math.abs(angleTo(heading(c), yawOf(_at.x - at.x, _at.z - at.z))); const s = d + off * 0.6; if (s < bd) { bd = s; best = e } } return best }
    // What every hit looks like
    g.flashEntity = (e, info) => { if (info.amount > 0) (e as any).player ? e.flash('#ff3a26', 0.55) : bleeds(e) ? undefined : e.flash() }
    const make = g.character
    g.character = (model, o = {}) => {
      const c = make(model, o), f = o.fight; c.stamina = c.maxStamina = 0; c._fightT = { next: 0, combo: 0, comboAt: -9, blockAt: -9, rest: 0, broke: 0 }
      if (f) { const x = f === true ? {} : check(f, 'FightOptions', 'g.character fight'); c.fight = { combo: x.combo ?? COMBO, heavy: { ...HEAVY, ...x.heavy }, damage: x.damage ?? 1, regain: x.regain ?? 28, block: x.block ?? 0.9, parry: x.parry ?? 0.18, assist: x.assist ?? 4 }; c.stamina = c.maxStamina = x.stamina ?? 0 }
      return c
    }

    g.shoot = (o) => {
      check(o, 'ShootOptions', 'g.shoot'); const f = o.from as Character | undefined, start = o.pos !== undefined ? toVec(o.pos, new Vector3(), (x, z) => g.groundAt(x, z)) : f?.actor ? f.eyes.setY(standing(f).y + f.height * 0.68).addScaledVector(f.forward, f.radius + 0.25) : o.from ? toVec(o.from).setY(standing(o.from).y + 1) : fail('g.shoot() does not know where to start.', 'Give it from: an entity, or pos: a place.')
      const dir = new Vector3(); let speed = o.speed ?? 28; if (o.gravity! > 4) warn(`g.shoot: gravity: ${o.gravity} pulls ${o.gravity} times as hard as usual.`, 'It is a factor: 1 falls like a stone.')
      if (o.at !== undefined) { const t: any = o.at; toVec(o.at, dir); if (t.pos) dir.y += (t.height ?? 1) * 0.55; if (o.lead && t.vel && isFinite(speed) && speed > 0) dir.addScaledVector(t.vel, dir.distanceTo(start!) / speed); dir.sub(start!); if (o.gravity! > 0 && isFinite(speed) && speed > 0) speed = lob(dir, speed, g.physics.gravity * o.gravity!) }
      else if (o.dir) toVec(o.dir, dir, undefined, 'g.shoot dir')
      else if (f?.actor && f.player && !f.player.bot && f.strafe) { // Aim at what the middle of the screen shows, not past it.
        const far = g.physics.ray(f.eyes, f.aim, { max: 120, ignore: [f] }); dir.copy(far ? far.point : _w.copy(f.eyes).addScaledVector(f.aim, 120)).sub(start!)
      } else if (f) dir.copy((f as any).aim ?? f.forward); else fail('g.shoot() does not know which way to fire.', 'Give it at: a target, or dir: a direction.')
      if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1); dir.normalize()
      if (o.spread) { dir.x += g.rng.bell() * o.spread; dir.y += g.rng.bell() * o.spread; dir.z += g.rng.bell() * o.spread; dir.normalize() }
      if (o.sfx !== false) g.sfx?.(o.sfx ?? 'shot', { at: f ?? start!, volume: (f as any)?._tower ? 1 : 0.6 /* towers are heard from high above, through the music */ })
      if (!speed || !isFinite(speed)) { // at once, like a bullet
        const skip = new Set<Entity>(), ign = o.from ? [o.from] : []; let left = o.pierce ?? 0, far = o.range ?? 150, end = start!.clone().addScaledVector(dir, far); const streak = () => { g.water?.struck?.(start!, end, o.blast ? 0 : 0.2); if (o.trail !== false) (g as any).beam?.(start!, end, { color: o.color ?? '#ffe9b0', width: 0.03, seconds: 0.07 }) }
        for (let gates = 0;;) {
          const k = gates < 8 ? g.physics.gates?.cross(start!, dir, far) : undefined, gate = k?.gate, h = strikeAlong(g, start!, dir, k?.d ?? far, o.r ?? 0.05, o, skip, ign, k?.d); if (!h && gate) { gates++; const { d } = k!; end = start!.clone().addScaledVector(dir, d); streak(); far -= d; start!.copy(gate.place(end.clone())).addScaledVector(gate.other.front, 1e-3); gate.way(dir); end = start!.clone().addScaledVector(dir, far); continue } if (!h) break; end = h.point; if (h.entity && !h.solid) { const safe = h.entity.safe > 0, did = h.entity.hurt(o.damage ?? 10, { from: f, point: h.point, kind: o.kind ?? 'shot', leaves: nameOf(o.afflict) }); if (o.afflict && !safe && (did > 0 || o.damage === 0)) leave(h.entity, o.afflict, f); if (!h.entity._struck) h.entity.push(new Vector3(dir.x, 0.1, dir.z).multiplyScalar(o.push ?? 3)); o.hit?.(h.entity, h.point, undefined); if (o.fx !== false) g.fx?.(o.fx ?? bleeds(h.entity) ?? 'hit_spark', h.point, { dir: h.normal }); skip.add(h.entity); ign.push(h.entity); if (left-- > 0) continue } else { o.hit?.(h.entity, h.point, undefined); if (o.fx !== false) { g.fx?.(o.fx ?? 'hit_wall', h.point, { dir: h.normal }); if (!o.fx && !h.entity) g.emit('bullet', h.point, h.normal) } } break }
        streak(); if (o.blast) (g as any).explode?.(end, { r: o.blast, damage: o.damage ?? 30, from: f }); return
      }
      const ob = new Object3D(); const curved = !!(o.homing || o.gravity || o.bounces); if (o.model) { const m = typeof o.model === 'string' ? g.assets.model(o.model, 'g.shoot model').root.clone(true) : heldObject(o.model, 'g.shoot model').clone(true); if (o.scale) m.scale.setScalar(o.scale); ob.add(m) }
      const s = new Shot(g, o, start!, dir.multiplyScalar(speed), ob)
      if (!o.model) { ob.removeFromParent(); const r = (o.r ?? 0.12) * (o.scale ?? 1); s._thick = r; s._long = o.length ?? (curved || o.trail === false ? r * 4 : clamp(speed * 0.045, r * 5, 14)); toColor(o.color ?? '#ffb347', s._glow); streaks.get(g)!.list.push(s as Streak) }
      if (o.trail !== false && (o.model || curved)) (g as any).trail?.(s, { color: o.color ?? (o.model ? '#ffffff' : '#ffb347'), width: (o.r ?? 0.12) * 1.4, seconds: 0.18 }); return s
    }

    g.pickup = (o) => {
      check(o, 'PickupOptions', 'g.pickup'); const ob = new Object3D(), color = o.color, kit = o.shape && !o.model ? found(g, o.shape) : undefined, float = o.float ?? !/^(horror|noir)$/.test(g.render?.lookName ?? '')
      if (o.model) { const m = typeof o.model === 'string' ? g.assets.model(o.model, 'g.pickup model').root.clone(true) : heldObject(o.model, 'g.pickup model'); ob.add(m) } else ob.add(kit ? supply(o.shape!) : gem(g, o.shape ?? 'coin', color))
      const pos = toVec(o.pos ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), 'g.pickup pos'), shape = !o.model && !kit, base = (float ? pos : lay(g, pos)).y + (float ? shape ? 0.75 : kit ? 0.5 : 0.15 : o.shape === 'key' ? 0.03 : shape ? 0.2 : 0), holder = new Object3D(); holder.add(ob); ob.scale.setScalar((o.scale ?? 1) * (!float && o.shape === 'key' ? 0.42 : 1)); if (!float && o.shape === 'key') ob.rotation.x = -Math.PI / 2; if (!float) ob.rotation.y = (pos.x * 7 + pos.z * 3) % 6
      const e = new Entity(g, { pos: [pos.x, base, pos.z], tag: o.tag ?? 'pickup', life: o.life }, holder), r = o.r ?? (float ? 1 : 0.5), by = o.by ?? 'player', phase = (pos.x * 7 + pos.z * 3) % 6; let away = 0
      e.data.pickup = true; if (!float) glint(g, e, 0.12); const open = (w: any) => (!kit || kit.wants(g, w)) && (!o.when || o.when(w))
      const take = (w: any) => { if (kit) { kit.give(g, w, o.amount ?? kit.amount); w.player?.hud?.toast(kit.say, { icon: kit.icon, kind: 'good' }) } if (o.sfx !== false) g.sfx?.(o.sfx ?? (o.shape === 'coin' || !o.shape && !o.model ? 'coin' : float ? 'pickup' : 'pickup_key'), { at: w }); if (o.fx !== false && (float || o.fx)) g.fx?.(o.fx ?? 'pickup', e.pos, { color: color ?? SHAPE_COLOR[o.shape ?? 'coin'], sfx: false }); o.get?.(w, e); e.emit('taken', w); if (o.respawn) { away = o.respawn; e.visible = false } else e.remove(); }
      // What lies in the dark is also taken by hand, from as far as one reaches.
      if (!float && g.inputs.index.has('interact') && by === 'player') g.use(e, { label: t`Take` /* button: a thing that lies there, max 14 */, r: 2, when: (w) => e.visible && open(w), run: take })
      e.data.$take = take // a hook brings it to them
      const from = o.toss === undefined ? null : toVec(o.toss, new Vector3(), (x, z) => g.groundAt(x, z), 'g.pickup toss'), T = from ? 0.38 + Math.min(0.3, from.distanceTo(e.pos) * 0.07) : 0, land = e.pos.clone(); let up = 0; if (from) { from.y += 0.6; e.pos.copy(from); e._snap() }
      const live = (dt: number) => {
        if (!e.alive || e.data.$hauled) return // somebody has just taken it away, within this step, or a hook has it
        if (from && up < T) { up = Math.min(T, up + dt); const k = up / T; e.pos.lerpVectors(from, land, k); e.pos.y += 4 * (0.9 + T) * k * (1 - k); e.yaw = up * 14; return }
        if (away > 0) { away -= dt; if (away <= 0) { e.visible = true; g.fx?.('appear', e.pos) } return }
        if (float) { e.pos.y = base + Math.sin(g.time * 2.4 + phase) * 0.09; e.yaw = g.time * 1.9 + phase }
        for (const w of about(g, by)) {
          const p = standing(w), d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z), dy = e.pos.y - (p.y + (w.height ?? 1.6) * 0.5); if (Math.abs(dy) > 1.8 + r) continue
          const near = d < r + ((seated(w) ? w.parent : w).half?.x ?? w.radius ?? 0.4), pull = o.magnet ?? 0; if (!near && d >= pull || !open(w)) continue // what he cannot use does not follow him about
          if (near) { take(w); return } const k = 1 - Math.exp(-(9 - d / pull * 6) * dt); e.pos.x += (p.x - e.pos.x) * k; e.pos.z += (p.z - e.pos.z) * k
        }
      }; live.of = e; e.on('remove', g.update(live))
      return e
    }

    g.loot = (at, what, get, o = {}) => {
      check(o, 'LootOptions', 'g.loot'); if (!what || typeof what !== 'object' || typeof get !== 'function') fail('g.loot() needs a place, what falls out, and what happens when somebody takes it.', "Example: g.loot(enemy, { coin: 5, heart: 1 }, (what, who) => { if (what === 'heart') who.heal(15); else g.state.gold++ }).")
      const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.loot'), all: string[] = []; for (const [k, n] of Object.entries(what)) for (let i = 0; i < Math.round(n ?? 0); i++) all.push(k)
      const turn = g.range(0, 6.28); all.forEach((k, i) => {
        // Around the place, and never behind a wall or over an edge.
        const a = turn + i * 2.4, r = (o.r ?? 1.7) * Math.sqrt((i + 0.6) / all.length), to = new Vector3(p.x + Math.sin(a) * r, p.y, p.z + Math.cos(a) * r), ok = g.nav?.straight(p, to), spot = ok ? g.nav.floor(to, 1.5) ?? to : p
        g.pickup({ ...(k in SHAPE_COLOR ? { shape: k as PickupShape, scale: 0.8 } : { model: k }), pos: [spot.x, spot.y, spot.z], toss: p, magnet: o.magnet ?? 5, life: o.life ?? 25, by: o.by, get: (who) => get(k, who) })
      })
    }
    const usable: Usable[] = (this as any).usable = []; (g as any)._usable = usable; g._fight = (e, dt) => fights(g, e, dt)
    g.use = (what, o) => {
      check(o, 'UseOptions', 'g.use'); const spot = what instanceof Entity || what instanceof LevelThing ? undefined : spotOf(g, what, o.label), e = spot ?? (what instanceof LevelThing ? what.entity : what as Entity), a = o.action ?? 'interact'; if (!g.inputs.index.has(a)) fail(`g.use() needs the "${a}" action, which this game does not have.`, `Add it: game({ controls: { ${a}: true, … } }).`)
      const one: Usable = { e, o, done: false }, remove = () => { const i = usable.indexOf(one); if (i >= 0) usable.splice(i, 1); spot?.remove() }; usable.push(one); e.on('remove', remove); return { thing: e, remove }
    }
    g.respawn = (e) => {
      const c = g.state.$checkpoint ?? e.data.$home ?? [0, g.groundAt(0, 0), 0, null]; if (!g.entities.includes(e)) fail(`g.respawn(): ${e.label} is no longer in the world. A body goes a few seconds after it died, a creature's after 2.`, "Bring it back sooner: g.after(1.5, () => g.respawn(hero)), or let it lie longer: corpse: 10 in its options."); e.hiding?.data.$hideout?._lift(); if (seated(e)) (e.parent as any).leave(); if (!e.alive) e.revive?.(); e.hp = e.maxHp; if (e.maxStamina) e.stamina = e.maxStamina; e.flask?.fill(); e.vel.set(0, 0, 0); e.pos.set(c[0], c[1] + 0.02, c[2]); if (c[3] !== null) e.yaw = c[3]; e._snap(); e.safe = 1.5; if (e.player) { const rig = e.player.camera; if (rig.mode === 'third' || rig.mode === 'first') rig.yaw = e.yaw; rig.cut() } g.fx?.('teleport', e.pos); g.sfx?.('respawn', { at: e })
    }
  },
  sceneStart(g) {
    (this as any).usable.length = 0; (this as any).status.reset()
    // Being hit is felt: a held breath, a jolt, a red flash (not in split screen, where it would cover the others too).
    g.on('hurt', (e: any, i: Hurt) => { const p = e.player; if (!p || p.bot || i.soft || !(i.amount > 0) || i.kind === 'fall') return; p.data.$jolt = g.time + (i.amount < e.maxHp * 0.35 ? 0.45 : 1); const k = clamp(i.amount / Math.max(1, e.maxHp)); if (i.blocked) { p.camera.shake(0.18); return } p.camera.shake(0.25 + Math.min(0.45, k * 1.6)); p.input.rumble(0.5 + k, 0.18); if (p.local && g.render.rigs.length === 1) (g as any).flash?.('#c8140a', (0.12 + Math.min(0.25, k)) * (p.camera.mode === 'first' || p.camera.mode === 'third' ? 0.4 : 1) /* there an arc says where it came from */, 0.35); if (g.players.filter((q) => !q.bot).length === 1) (g as any).hitstop?.(0.05) })
  },
  tick(g, dt) {
    (this as any).status.tick(dt)
    const usable: Usable[] = (this as any).usable
    for (const e of g.entities) {
      if (!e.actor) continue
      if (e.age === 0) e.data.$home ??= [e.pos.x, e.pos.y, e.pos.z, e.yaw]
      if (e instanceof Character) g._fight(e, dt)
    }
    // Which thing would a button use? The nearest one in front. Each button for itself: what is there for one of them is in no other one's way.
    for (const p of g.players) {
      const w: any = p.entity, D = p.data, also: Offer[] = D.$also ??= []; if (!w?.alive) { if (D.$use || also.length) { D.$use = undefined; also.length = 0; g.emit('usable', p, null, []) } continue } const seated = !!w.rider /* the wheel is theirs, so the car is what they steer */ || w.parent?.rider === w
      if (w.hiding) { if (D.$use !== OUT_OF) { D.$use = OUT_OF; also.length = 0; g.emit('usable', p, { entity: w.hiding, label: t`Get out` /* button: of a locker, from under a bed, max 14 */, action: 'interact', hiding: true }, []) } continue }
      // What he has in his hands comes first: then the button is for that, but for something right before him, if he has a hand left for it.
      const load = w.skills?.by?.carries as { readonly limbs: readonly unknown[] } | undefined
      const bearer = w.carriedBy as Entity | undefined; ACTS.length = 1; NEAR.length = 0; BY[0] = Infinity; for (const u of usable) {
        if (u.e === w || u.e === w.rider || u.e === bearer) continue // nobody is offered himself, nor whoever carries him: what can be done with him is for the others
        if (u.e.actor && ((u.e as unknown as Nimble).skills?.by as Maker | undefined)?.taken && WHOLE.has(howOf(u, w))) continue // somebody has hold of him already: he, or the other player
        if (u.done || !u.e.alive || seated && !u.o.riding) continue; const off = w.dist(u.e) - (u.e.data.radius ?? 0); if (off > 12 && off > (u.o.r ?? 2.2)) continue /* most are far away, and nobody asks them whether they would */; if (load && !(p.data.$want === u.e || w.forward.dot(w.dirTo(u.e)) > 0.7 && (load.limbs.length < 2 || u.o.how === false || EITHER.has(howOf(u, w))) && gapTo(w, u.e) < 1.7) || u.o.when && !u.o.when(w)) continue; const d = gapTo(w, u.e), low = standing(w).y - standing(u.e).y; if (d > (u.o.r ?? 2.2) || !(u.e.actor && Math.abs(low) > 1 && Math.abs(low) < 6 && howOf(u, w) === (low > 0 ? 'hand_up' : 'take_hand') /* these go over the edge */) && (Math.abs(low) > 2.4 || walled(g, w, u))) continue
        const s = (p.input.view === 'first' ? aside(w, u, d) - (D.$use === u || also.some((o) => o.u === u) ? 0.08 : 0) : d - (w.forward.dot(w.dirTo(u.e)) > 0.2 ? 1 : 0) - (u.o.prefer ?? (u.e.actor ? 1 : 0))) - (D.$want === u.e ? 9 : 0)
        const a = u.o.action ?? 'interact'; let k = ACTS.indexOf(a); if (k < 0) { k = ACTS.push(a) - 1; BY[k] = Infinity } if (s < BY[k]) { BY[k] = s; NEAR[k] = u }
      }
      // A crate that his hands are at is nearer to him than whatever stands beside it.
      const crate = NEAR[0] && BY[0] > -8 && !load && !seated ? handsOf(w)?.crate : undefined; if (crate && crate !== NEAR[0]!.e && gapTo(w, crate) - 1 < BY[0]) NEAR[0] = undefined
      // What he is on, sits in or plays with says itself what this button does. Unless a hand is left for something else, it is for nothing else.
      const maker = load || seated || !g.inputs.index.has('interact') /* no word without its button */ ? undefined : w.skills?.by as Maker | undefined, own = maker?.says; if (own && maker!.alone) NEAR[0] = undefined
      const best = NEAR[0], says = best ? saysOf(best, w) : own; let news = best !== D.$use || says !== D.$says, n = 0
      for (let k = 1; k < NEAR.length; k++) { const u = NEAR[k]; if (!u) continue; const s = saysOf(u, w), o = also[n]; if (o?.u !== u || o.says !== s) { also[n] = { u, says: s }; news = true } n++ } if (also.length > n) { also.length = n; news = true }
      if (news) { D.$use = best; D.$says = says; g.emit('usable', p, best ? told(best, says!, p) : own ? { entity: w, label: own, action: 'interact' } : null, also.map((o) => told(o.u, o.says, p))) }
      for (let k = 0; k < NEAR.length && p.entity === w /* else what the last one did has given him somebody else to steer */; k++) if (NEAR[k]) press(g, p, w, NEAR[k]!, seated, dt)
    }
  },
}
/** What somebody who fights does by themselves or by their buttons on a step: gets their breath back, keeps their eyes on a rival, blocks and strikes. */
function fights(g: Game, e: Character, dt: number) {
  const T = e._fightT; if (!T) return
  if (e.maxStamina) { T.rest -= dt; if (T.rest <= 0) e.stamina = Math.min(e.maxStamina, e.stamina + (e.fight?.regain ?? 28) * dt * (e.blocking ? 0.3 : 1)) }
  const p = e.player; if (!p || !e.fight || !e.alive || !e.steers) return; if (seated(e)) { p.camera.duel = 0; p.camera.rival = undefined; return } // at the wheel, or in a saddle, these buttons are not for his fists: a game that wants that calls strike() itself
  if ((g.clock.tick + e.id) % 12 === 0) { let near = Infinity, who: any; for (const x of g.entities as any[]) { if (!foe(e, x) || Math.abs(x.pos.y - e.pos.y) > 3) continue; const d = e.dist(x) - Math.max(0, (x.height ?? 1.8) - 1.8) * 1.5 /* a giant matters from further away */; if (d < 6.5 && d < near) { near = d; who = x } } p.camera.duel = who ? 1 : 0; p.camera.rival = who }
  const i = p.input, has = (a: string) => g.inputs.index.has(a); i._own = true
  locks(g, p, e, dt)
  if (e.target) { e.watching = e.target; if (e.rooted <= 0 && !e.sprinting && e.grounded) { e.strafe = false; const d = e.target.pos; if (e.pacing < e.walkSpeed + 0.6 || e.blocking) e.face(d, 12, dt) } } else if (e.watching instanceof Entity && !e.watching.alive) e.watching = undefined
  if (has('block')) { const on = i.down('block') && e.rooted <= 0 && e.grounded; if (on && !e.blocking) T.blockAt = g.time; e.blocking = on }
  if (has('attack') && i.pressed('attack', 0.22) && e.rooted < 0.12) { const c = e.fight.combo; T.combo = g.time - T.comboAt < 0.75 ? (T.combo + 1) % c.length : 0; if (e.strike({ cost: e.maxStamina ? 9 : 0, ...c[T.combo] })) T.comboAt = T.next }
  else if (has('heavy') && i.pressed('heavy', 0.2) && e.rooted < 0.12) e.strike(e.fight.heavy)
  i._own = false
}
/** For each button that something near is for: which one, what it would use, and how near that is. [interact] is the first. Filled in anew for each player. */ const ACTS = ['interact'], NEAR: (Usable | undefined)[] = [], BY = [0]
/** What a button beside [interact] is for just now, and what it says. */ interface Offer { u: Usable; says: string }
/** The same for whoever shows it. */
const told = (u: Usable, label: string, p: Player) => ({ entity: u.e, label, action: u.o.action ?? 'interact', hold: u.o.hold, got: u.o.hold ? () => ringOf(u, p) : undefined })
/** Uses it, if its button is pressed. */
function press(g: Game, p: Player, w: any, u: Usable, seated: boolean, dt: number) {
  const a = u.o.action ?? 'interact', D = p.data; p.input._own = true; if (D.$let) { if (p.input.down(a)) D.$let = g.time; if (g.time - D.$let < 0.3) { p.input._own = false; return } D.$let = 0 }
  const lacks = u.o.needs?.(w); if (lacks) { if (p.input.pressed(a, 0.15)) refuse(g, p, u, lacks); p.input._own = false; return }
  const go = u.o.hold ? ring(g, p, u, a, u.o.hold, dt) : p.input.pressed(a, 0.15); p.input._own = false; const all = WHOLE.has(howOf(u, w)), by = u.o.how !== false && !seated && (p.input.view !== 'first' || all) ? handsOf(w, all) : undefined
  if (u.o.hold && by && !go) tends(p, by, w, u, a)
  if (go && by && (u.o.hold ? by.work?.e === u.e : by.offers(howOf(u, w), u.e, uses(g, w, u)))) { if (u.o.hold) { if (u.o.once) u.done = true; g.sfx?.('use', { at: u.e }); by.work!.over = true; u.o.run(w, u.e); u.e.emit('interact', w) } return }
  if (go) { if (u.o.once) u.done = true; w.face?.(u.e); if (!w.busy && w.can?.('interact')) w.play('interact', { upper: 0.9, speed: 1.5 }); g.sfx?.('use', { at: u.e }); if (w instanceof Character) { const how = seenOf(howOf(u, w)); if (how) (w as any).reach(u.e, how) } u.o.run(w, u.e); u.e.emit('interact', w) }
}
/** Whoever makes the moves of somebody who has hands: people whose limbs hold on to things. */
const handsOf = (w: any, whole = false): Maker | undefined => w instanceof Character && !(w.nerves && !(whole && w.nerves.human)) && w.alive && !w.swimming ? w.skills.by : undefined
/** A place where nothing stands: a switch that is painted on a wall, a hole in the floor. Without a height it is as high as a hand. */
function spotOf(g: Game, p: Place, label: UseOptions['label']): Entity { if (!p || typeof p !== 'object' || !(Array.isArray(p) || 'x' in p || 'pos' in p)) fail('g.use() needs a thing or a place first.', "Example: g.use(g.prop('chest', { pos: [4, 2] }), { label: 'Open', run: (who) => … }), or a place on a wall: g.use([4, 1.2, 2], { … })."); const e = new Entity(g, { pos: toVec(p, new Vector3(), (x, z) => g.groundAt(x, z) + 1, 'g.use'), tag: 'spot' }); e.name = typeof label === 'string' ? label : 'a place'; return e }
/** What one can do with both hands full: and whoever puts or gives something away has it in his hands. */ const EITHER = new Set<How>(['put', 'give', 'talk', 'look', 'sit', 'lie', 'lean', 'kneel'])
/** What his button says of it. A lid or a drawer that hands have opened goes shut under them the next time, so then it says that. */
const saysOf = (u: Usable, w: any): string => { const { label: l, how } = u.o, s = typeof l === 'function' ? l(w) : l ?? t`Use` /* button: something in the world, max 14 */; return how && ajar(u.e) && sourceOf(s) === 'Open' ? t`Close` /* button: a chest, a drawer, max 14 */ : s }
/** One says different things of a friend: Hug, and Help up when he lies there. */
const howOf = (u: Usable, w: any): How => { if (u.how && !(u.e.actor && typeof u.o.label === 'function')) return u.how; return u.how = u.o.how || guess(u.e, sourceOf(saysOf(u, w))) }
/** What his hands need to know of it. What it does follows when they are on it: once, even if somebody else was quicker. */
const uses = (g: Game, w: any, u: Usable, long = false): Use => ({ own: !!u.o.how, grip: u.o.grip, long, run: long ? undefined : () => { if (u.done || !u.e.alive && !u.o.once) return; if (u.o.once) u.done = true; g.sfx?.('use', { at: u.e }); u.o.run(w, u.e); u.e.emit('interact', w) } })
/** What takes a while keeps his hands on it as long as the button is held. */
function tends(p: Player, by: Maker, w: any, u: Usable, action: string) {
  const got = ringOf(u, p); if (!p.input.down(action) || !(got > 0) || p.entity!.g.time < ((p.data as any).$jolt ?? 0)) return; if (by.work?.e !== u.e && !by.offers(howOf(u, w), u.e, uses(p.entity!.g, w, u, true))) return
  const W = by.work; if (W) { W.got = got; W.held = u.e.g.clock.tick }
}

export const SHAPE_COLOR: Record<string, string> = { coin: '#ffc62e', gem: '#38d6ff', heart: '#ff4d6d', star: '#ffd93b', orb: '#8affc1', key: '#ffcf4a', crystal: '#b57bff' }
const geos = new Map<string, BufferGeometry>()
function gem(g: Game, kind: PickupShape, color?: Tint): Object3D {
  let geo = geos.get(kind)
  if (!geo) {
    const ex = (s: Shape, d: number, b: number) => { const x = new ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 18 }); x.center(); return x }
    const poly = (n: number, f: (i: number) => [number, number]) => { const s = new Shape(); for (let i = 0; i < n; i++) { const [x, y] = f(i); i ? s.lineTo(x, y) : s.moveTo(x, y) } s.closePath(); return s }
    if (kind === 'coin') { const rim = new TorusGeometry(0.3, 0.045, 12, 36), face = new CylinderGeometry(0.3, 0.3, 0.06, 36).rotateX(Math.PI / 2), mark = new BoxGeometry(0.09, 0.28, 0.1); geo = mergeGeometries([rim, face, mark].map((x) => x.toNonIndexed()))! }
    else if (kind === 'heart') { const s = new Shape(); s.moveTo(0, -0.3); s.bezierCurveTo(-0.5, 0.05, -0.32, 0.42, 0, 0.16); s.bezierCurveTo(0.32, 0.42, 0.5, 0.05, 0, -0.3); geo = ex(s, 0.08, 0.07) }
    else if (kind === 'star') geo = ex(poly(10, (i) => { const r = i % 2 ? 0.16 : 0.34, a = i / 10 * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r] }), 0.06, 0.06)
    else if (kind === 'gem') { const top = new CylinderGeometry(0.17, 0.3, 0.13, 8, 1), bottom = new CylinderGeometry(0.3, 0.001, 0.36, 8, 1); top.translate(0, 0.245, 0); geo = mergeGeometries([top, bottom].map((x) => x.toNonIndexed()))!; geo.computeVertexNormals() }
    else if (kind === 'crystal') { geo = new OctahedronGeometry(0.24, 0); geo.scale(0.8, 1.7, 0.8) }
    else if (kind === 'key') { const ring = new TorusGeometry(0.13, 0.04, 10, 24).translate(0, 0.2, 0), stem = new CylinderGeometry(0.035, 0.035, 0.4, 10).translate(0, -0.12, 0), a = new BoxGeometry(0.13, 0.05, 0.05).translate(0.07, -0.28, 0), b = new BoxGeometry(0.1, 0.05, 0.05).translate(0.06, -0.18, 0); geo = mergeGeometries([ring, stem, a, b].map((x) => x.toNonIndexed()))! }
    else geo = new IcosahedronGeometry(0.24, 3)
    geos.set(kind, geo)
  }
  const c = color ?? SHAPE_COLOR[kind], hard = kind === 'gem' || kind === 'crystal', m = new Mesh(geo, g.mat(kind === 'orb' ? { color: c, glow: c, power: 2.4, rough: 0.3 } : { color: c, rough: hard ? 0.08 : 0.25, metal: kind === 'coin' || kind === 'key' || kind === 'star' ? 0.9 : 0, glow: c, power: hard ? 0.7 : 0.35, facets: hard, coat: kind === 'heart' ? 1 : 0 }))
  m.castShadow = true; return m
}
/** What the button does inside a hiding place. */ const OUT_OF = {}

/** How far the ring of a long action has come. What was reached stays, however often one is driven off, and a blow only stops it for a moment. */
interface RingNote { got: number; at: number; /** Let go since it was last done. */ fresh: boolean }
/** Is there no way for a hand to what is offered, because of a wall or a closed window? Three are tried: from his eyes down to its foot; overhead, where furniture does not reach and an open door lets one see; and to whoever stands there from chest to chest, as over the counter of a stall, through a hatch and, for all that two do without their whole bodies, between the bars of a door. What lies behind such a door stays out of reach: that is what it is for. */
export function walled(g: Game, w: any, u: Usable) {
  const { e } = u; if (e.is('door') || !(g as any)._levels?.().length) return false; const at = standing(e), x = at.x - w.pos.x, up = at.y - w.pos.y, z = at.z - w.pos.z, eye = w.eye ?? 1.6, { height } = e as { height?: number }; if (Math.hypot(x, z) < 0.3) return false
  const free = (from: number, to: number, bars = false) => {
    const but = [w, e]; for (;;) { _wall.set(x, to - from, z); const far = _wall.length(), hit = g.physics.ray(_to.copy(w.pos).setY(w.pos.y + from), _wall, { max: far, ignore: but, glass: true }); if (!hit || hit.dist > far - 0.14) return true; if (!bars || (hit.entity as { look?: unknown } | undefined)?.look !== 'bars') return false; but.push(hit.entity!) }
  }
  return !(free(eye, eye > 2 ? eye : up + 0.1) || free(2.2, 2.2) || !!height && free(eye * 0.8, up + height * 0.75, !WHOLE.has(howOf(u, w))))
}
const _wall = new Vector3()
/** Something is missing: the hand tries it, and whoever it belongs to is told what. */
function refuse(g: Game, p: Player, u: Usable, what: string) { const { e } = u; if (p.input.view !== 'first') handsOf(p.entity)?.offers(howOf(u, p.entity), e); if (p.entity instanceof Character) (p.entity as any).reach(e, 'push') /* a creature's reach is a blow */; g.sfx?.(g.assets.has('sfx', 'door_lock') ? 'door_lock' : 'ui_error', { at: e, volume: 0.7 }); p.hud?.toast(what, { icon: 'lock', kind: 'warn' }); e.emit('refused', p.entity) }
const rings = new WeakMap<object, Map<Player, RingNote>>()
/** @internal */ export const ringOf = (u: object, p: Player) => { const r = rings.get(u)?.get(p); return r ? r.got : 0 }
function ring(g: Game, p: Player, u: object, action: string, hold: number, dt: number): boolean {
  let all = rings.get(u); if (!all) rings.set(u, all = new Map()); let r = all.get(p); if (!r) all.set(p, r = { got: 0, at: g.time, fresh: true }); const down = p.input.down(action)
  if (!down) { r.fresh = true; return false } if (!r.fresh || g.time < ((p.data as any).$jolt ?? 0)) return false
  r.at = g.time; r.got += dt / hold; if (r.got < 1 - 1e-6) return false; r.got = 0; r.fresh = false; return true
}
