// A race from the grid to the results: countdown, start boost, places, laps, items, drivers, ghosts and cups.
import { type BufferGeometry, Color, Object3D, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { check, fail, guard, pickNamed, warn } from '../../core/errors'
import { clamp, Rng, type Place, type Tint } from '../../core/math'
import { Player } from '../../input/input'
import { iconSvg } from '../../ui/icons'
import { titleOf, type Track, type TrackOptions } from '../../world/track'
import { Vehicle, type Tuning, type TuningOptions, type VehicleKind } from '../vehicle'
import type { CreatureKind } from '../../char/creature-kinds'
import { figure, lives, type Figure } from '../figure'
import { Recording } from '../record'
import { DRIVERS } from '../garage/driver'
import { Course, type Gate, type GateOptions } from './course'
import { craftOf, Foot, whoOf } from './craft'
import { Driver, type Hazard } from './driver'
import { Gates } from './gates'
import type { GateLook } from './posts'
import { clock, inPlace, RaceHud } from './hud'
import { Danger, RoadHazard, Sweeper, type RoadHazardOptions, type SweepOptions } from './hazards'
import { Items, type ItemOptions, type ItemsOptions } from './items'
import { Pack } from './pack'
import { Pilot, watch, type PilotOptions } from './pilot'
import { Show } from './show'
import { Things } from './things'

/** Factors on how a kind of vehicle drives: 1 leaves it as it is. A few per cent are felt, ten decide a race. */
export interface FeelOptions {
  /** Top speed. */ speed?: number
  /** Seconds to get there: 0.9 is quicker off the line. */ accel?: number
  /** How hard it brakes. */ brake?: number
  /** How fast it turns. */ turn?: number
  /** How firmly the tyres hold. */ grip?: number
  /** Kilograms: the heavier one wins a shove. */ weight?: number
  /** How strongly it turns in a drift. */ drift?: number
  /** What a boost gives. */ boost?: number
}
import { num, shown, sourceOf, t, t as text, texts } from '../../ui/lines'
import { esc } from '../../ui/ui'

export interface RacerOptions extends TuningOptions {
  name?: string
  /** What they drive. Default: the race's kind. */
  kind?: VehicleKind
  /** Paint and second colour. */
  color?: Tint
  accent?: Tint
  /** Shape of the built vehicle (docs: vehicles). */
  style?: string
  /** Who sits in it: a built-in driver ('racer', 'robot' …), or anybody of your own: a kind of creature ('crab'), { kind: 'crab', color: 'teal', hat: 'crown' }, a character of the library, an entity, or a function that gives one. */
  driver?: boolean | Figure
  /** How it drives, as factors: feel: { speed: 1.02, turn: 0.96, weight: 1.4 }. */
  feel?: FeelOptions
  number?: number | string
  /** A library model instead of a built one. */
  model?: string
  /** Or a vehicle you made yourself, or anything else that can race: a g.actor, a character, a creature. */
  vehicle?: Entity
  /** Who plays them: true for the person at this device, or one of g.players; a computer player among them drives by itself. Without it, people take the last places in the list. */
  player?: Player | boolean
  /** Computer drivers: how good, 0..1, how pushy, 0..1. */
  skill?: number
  nerve?: number
  /** Stays close to the person all race long, now in front, now behind. Default: two of the better ones are chosen. */
  rival?: boolean
}
export type Difficulty = 'easy' | 'normal' | 'hard'
export interface RaceOptions {
  /** Made with g.track(). Default: a new one that suits the kind. */
  track?: Track
  /** Without a road: the places to pass, in order, the first is the start line. [x, z] rests on the ground or the water, [x, y, z] hangs in the air: gates: [[0, 40], [60, 80], { at: [120, 20], width: 9 }]. */
  gates?: (Place | GateOptions)[]
  /** Metres from post to post of a gate. Default 14. */
  width?: number
  /** true: from the last gate back to the first, for laps. false: the race ends at the last gate. Default true. */
  closed?: boolean
  /** What a missed gate costs: seconds, on top of those that leaving it out has saved, or 'back': it has to be passed. Default 2. */
  penalty?: number | 'back'
  /** What marks the gates: 'buoys', 'poles', 'rings', or your own g.model, which then stands on both sides. false: nothing, you show them yourself. Default: what suits water, land or air. */
  posts?: GateLook
  /** What each of them races with, in place of a vehicle: craft: (who) => g.actor(sled, { step, rider: who.kind }), or g.creature(who.kind, { pos: who.pos }) for a race on foot. */
  craft?: (who: Entrant) => Entity
  /** Default 3. */
  laps?: number
  /** How many take part, or who. Default 8, all with names and faces of their own. */
  racers?: number | RacerOptions[]
  /** Item boxes. Default true for karts. { only: ['boost', 'shot'] } picks some, { add: { … } } brings your own. */
  items?: boolean | ItemsOptions
  /** What everybody drives. Default 'kart', between gates a 'boat', a 'buggy' or a 'plane', as the place is. */
  kind?: VehicleKind
  /** How strong the computer drivers are. Default: the player's choice in a 'difficulty' menu option, else 'normal'. */
  difficulty?: Difficulty
  /** How the field stays together. Default 'mild': two rivals run within 20 m of each person, the better somebody drives the more of the others they leave behind, and on the last stretch everybody is on their own. 'none': everybody drives their own race. 'strong': close to the line, whatever happens. */
  catchup?: 'none' | 'mild' | 'strong'
  /** What it is called, in the fly-over and the tables. Default: a name that suits the track. */
  name?: string
  /** A flight over the track and along the grid, with everybody's face, before the countdown. Any button skips it. Default true, unless countdown is false. */
  intro?: boolean
  /** Lights, 3-2-1 and a boost for good timing. Default true. */
  countdown?: boolean
  /** Shows place, laps, time, item and map. Default true. */
  hud?: boolean
  /** Keeps the best run on this track and races it against you as a ghost. A name to save it under. */
  ghost?: string
  /** Tells where the pedal, the drift and the item are, each until it was used once. Default true. */
  lessons?: boolean
  /** Points over several races: from g.cup(). */
  cup?: Cup
  /** Runs when all people have finished, instead of the usual win or lose panel. */
  done?: (results: RaceResult[], race: any) => void
}
/** Somebody who wants to take part: what craft is told. */
export interface Entrant { /** From 0, the first in the row. */ index: number; name: string; /** Their colour, #rrggbb. */ color: string; /** Who they are, for a rider or a runner: a kind of creature, or whatever the racer's driver says. */ kind: CreatureKind; /** Where they start, and which way they look. */ pos: [number, number, number]; yaw: number; /** The person who steers it. Nobody for computer drivers. */ player?: Player }
export interface RaceResult { place: number; name: string; time: number; best: number; color: string; player: boolean; points: number; racer: Racer }
/** One of those taking part. */
export class Racer {
  name = ''; color = '#ffffff'; place = 1
  /** 1 in the first lap. */ lap = 1
  /** Laps done as a number: 1.25 is a quarter into the second lap. */ progress = 0
  /** Seconds when they finished, best lap, and all laps. */ time = 0; best = Infinity; laps: number[] = []
  /** Crossed the line for the last time. */ done = false
  /** The item held, how many uses are left, seconds held, and seconds of the draw left. */ item: string | null = null; left = 0; heldFor = 0; roll = 0
  /** Seconds of protection left. */ shield = 0; star = 0
  /** Seconds driven the wrong way. */ wrong = 0
  /** One of the two or three who stay close to a person all race long. */ rival = false
  /** The gate that is next, and how many were missed. A race on a track has none. */ gate?: Gate; missed = 0
  /** Themselves, as an entity: the vehicle, the craft, or whoever runs. */ readonly who: Entity
  /** Whose face stands for them: whoever sits on it, or it is themselves. */ get face(): Entity { return this.vehicle.rider ?? this.who }
  /** @internal what the game said about them */ given: RacerOptions = {}
  player?: Player; driver?: Driver; /** The computer player of g.players who drives, if it is one. */ bot?: Player
  /** @internal */ next = ''; _t = 0; _from = 0; _away = 0; _cut = 0; _pace = 1; _gas = -1; _wish = 0; _delay = 0; _calm = 0; _lost = 0; _near = 0
  /** @internal gates behind them, how many in a row, seconds owed for missed ones, the one missed that they have to go back for, home but for those seconds */ _gates = 0; _streak = 0; _owes = 0; _late = false; _home = false; /** @internal where they were a step ago */ readonly _was = new Vector3(); /** @internal who they are on a podium, if they have no vehicle of ours */ _kin?: Figure
  /** vehicle: what they drive. In a race with a craft of your own it is that one, for somebody on foot what speaks for them. */
  constructor(readonly vehicle: Vehicle, readonly index: number) { this.who = whoOf(vehicle) }
}
/** Faces of the cast that are heads for helmets only, as kinds of creature. */
const KIN: Record<string, string> = { racer: 'dog', skull: 'ghost', ace: 'penguin', bunny: 'rabbit', astro: 'monkey' }

const CAST: [name: string, driver: string, style: string, color: string, accent: string, skill: number, nerve: number, tune: [number, number, number]][] = texts([/* the name of a racer: spelled by its sound */
  // speed, quickness off the line and weight compared with the others
  ['Rosso', 'racer', 'classic', '#e5262b', '#ffd23f', 0.8, 0.6, [1, 1, 1]], ['Miso', 'cat', 'bolt', '#1f6fe5', '#39e6c8', 0.86, 0.45, [1.01, 0.95, 0.9]], ['Mochi', 'panda', 'bubble', '#ff7ab8', '#fff6ee', 0.6, 0.35, [0.99, 0.86, 0.85]], ['Duke', 'skull', 'hotrod', '#2a2d38', '#ff5a1f', 0.74, 0.95, [1.025, 1.15, 1.35]],
  ['Pip', 'frog', 'dune', '#ffc21a', '#e2452c', 0.64, 0.5, [0.99, 0.9, 0.95]], ['Wilbur', 'ace', 'retro', '#1f7a45', '#f3ecd2', 0.7, 0.3, [1.01, 1.05, 1.05]], ['Vix', 'fox', 'classic', '#ff7a1a', '#2b2f3a', 0.9, 0.7, [1, 0.97, 0.92]], ['Zorp', 'alien', 'bolt', '#7a35f0', '#9be34a', 0.68, 0.6, [1.015, 1.05, 0.95]],
  ['Bruno', 'bear', 'dune', '#8a5a34', '#ffd98a', 0.58, 0.85, [1.03, 1.2, 1.45]], ['Unit 9', 'robot', 'hotrod', '#9aa4b2', '#39c6ff', 0.95, 0.5, [1.01, 1.02, 1.2]], ['Hops', 'bunny', 'bubble', '#f4f6fa', '#ff5fa2', 0.62, 0.4, [0.985, 0.84, 0.8]], ['Nova', 'astro', 'retro', '#f2f3f5', '#ff8a1f', 0.82, 0.4, [1.01, 1.0, 1.0]], ['Quackers', 'duck', 'classic', '#ffe14d', '#1f8fe5', 0.52, 0.7, [0.99, 0.92, 0.9]],
])
/** How far behind the first: +1.25 s. */ const gap = (s: number) => t`+${num(Math.max(0.01, s), 2)} s` /* so many seconds behind the first */
/** For each difficulty: how fast and how well computer drivers go by themselves, how much the grass holds people back (1 not at all), and for how many seconds after a hit nobody aims at them again. */
const LEVELS: Record<Difficulty, { pace: number; skill: number; grass: number; mercy: number }> = { easy: { pace: 0.83, skill: -0.28, grass: 0.55, mercy: 14 }, normal: { pace: 0.905, skill: 0, grass: 0.36, mercy: 9 }, hard: { pace: 0.965, skill: 0.18, grass: 0, mercy: 5 } }
/** A circuit that suits each kind, when the game brings none. */
const CIRCUIT: Partial<Record<VehicleKind, TrackOptions>> = { car: { style: 'city', width: 16, generate: { length: 1400 } }, racer: { width: 18, generate: { length: 2000 } }, truck: { style: 'dirt', width: 18, generate: { length: 1100 } }, buggy: { style: 'desert', width: 15, generate: { length: 1000 } }, bike: { style: 'castle', width: 12, generate: { length: 1100 } }, hover: { style: 'neon', width: 18, generate: { length: 1500 } }, board: { style: 'snow', width: 11, generate: { length: 600, hills: 1.2 }, ramps: 2 }, tank: { style: 'dirt', width: 16, generate: { length: 500 } } }
/** And what goes over water, over land and through the air. */
const OVER: Record<Course['ground'], VehicleKind> = { water: 'boat', ground: 'buggy', air: 'plane' }
const SLOW = { top: 0.6, bend: 1.7 }
/** Builds what somebody races with, and seats whoever drives it. */
export function mount(g: Game, s: RacerOptions, o: { kind: VehicleKind; model?: VehicleKind; color?: Tint; accent?: Tint; style?: string; driver: string | boolean; number: number | string; seed: string; tune?: TuningOptions; at: Vector3; where: string }): Vehicle {
  // The drivers built into a kart are only heads: in a craft of the game's own their creature takes the seat.
  const head = typeof s.driver === 'string' && DRIVERS.includes(s.driver), own = s.driver === undefined || typeof s.driver === 'boolean' ? undefined : !head ? s.driver : s.vehicle ? KIN[s.driver as string] ?? s.driver : undefined, feel = check(s.feel, 'FeelOptions', `${o.where}.feel`)
  const v = s.vehicle ? craftOf(s.vehicle, o.where) : g.vehicle(s.model ?? s.kind ?? o.kind, { kind: s.model ? s.kind ?? o.model : undefined, color: o.color, accent: o.accent, style: o.style, driver: own ? false : (s.driver as string | boolean | undefined) ?? o.driver, number: o.number, seed: o.seed, camera: false, ...o.tune })
  for (const k in feel) { if (!(k in v.tune)) continue; const f = feel[k as keyof FeelOptions]!; if (!(f > 0)) fail(`${o.where}: feel.${k} is ${f}.`, 'It is a factor: 1 leaves it as it is, 1.05 is five per cent more.'); v.tune[k as keyof FeelOptions & keyof Tuning] *= f }
  if (own && v instanceof Vehicle && !v.rider) v.enter(figure(g, own, `${o.where}.driver`, { pos: [o.at.x, o.at.y, o.at.z], ...(typeof own === 'string' && g.assets.meta('model', own)?.rig ? {} : { tall: 1.2 }) }), false); return v
}
const GO = 3.3, _v = new Vector3()

/** Closer than this nobody can tell who was first, and neither does the table. */
export const TIE = 0.005
/** Places by time, the only place where they are made: whoever cannot be told apart shares one. */
export function placed(list: Racer[]) { list.forEach((r, i) => { const a = list[i - 1]; r.place = i && r.done && a.done && r.time - a.time < TIE ? a.place : i + 1 }); return list }

/** Seconds people have left once everybody else is home. */
const LAST = 40
export class Race {
  /** The track, or the course of gates in its place: it answers the same questions. */ readonly track: Track; /** The course, in a race between gates. */ readonly course?: Course; readonly laps: number; readonly racers: Racer[] = []
  /** Racers by place, the leader first. */ order: Racer[] = []
  readonly items: Items
  /** What it is called. */ readonly name: string; /** @internal how many people take part */ people = 0; /** @internal */ readonly show: Show
  /** Seconds since the start; below 0 during the countdown. */ time = -GO
  /** 'grid' while the opening shows the track and the field, 'count', 'run', and 'over' once the results stand. */ state: 'grid' | 'count' | 'run' | 'over' = 'grid'
  /** Results, once it is over. */ results: RaceResult[] = []
  /** The way of the person at this device from the start to the finish, as a recording: g.replay({ of: race.run }). */ run?: Recording
  /** @internal */ readonly root = new Object3D(); readonly huds: RaceHud[] = []
  readonly difficulty: Difficulty; /** @internal how fast computer drivers go when nobody sets the pace */ readonly pace: number; private pack: Pack; private things: Things; private gates?: Gates; /** @internal */ readonly scene: { vehicles: Vehicle[]; hazards: Hazard[]; boxes: Items['boxes']; wants: boolean }; private rng: Rng; private count = 4; /** Who has found the pedal, and when the others were last told where it is. */ private told = new Set<RaceHud>(); private asked = new Map<RaceHud, number>(); private overT = 0; private lateT = 0; private ghost?: Ghost; /** @internal told once everybody is where they belong */ readonly _news: (() => void)[] = []
  /** @internal It has to wait for the card of the match. */ private waits: boolean
  /** heat: it is one round of a match, which says when its lights count down, and who has won what. */
  constructor(readonly g: Game, readonly o: RaceOptions, /** @internal */ readonly heat = false) {
    this.waits = heat; const was = this.going(), youngest = g.entities.reduce((n, e) => Math.max(n, e.id), 0); this.views = g.render.rigs.length; this.looks = g.render.rigs[0]?.looks ?? 0
    if (o.gates && o.track) fail('g.race: this race has a track and gates.', 'Leave out one of them. With gates there is no road: the way leads from one to the next.'); if (!o.gates) for (const k of ['width', 'closed', 'penalty', 'posts'] as const) if (o[k] !== undefined) fail(`g.race: ${k} is about gates, and there are none.`, 'Say where they are: gates: [[0, 40], [60, 80], [20, 120]].')
    if (o.penalty !== undefined && o.penalty !== 'back' && !((o.penalty as number) >= 0)) fail(`g.race: penalty is ${JSON.stringify(o.penalty)}.`, "Seconds that a missed gate costs, such as 2, or 'back': it has to be passed."); if (o.gates && o.items) fail('g.race: item boxes lie on a road, and between gates there is none.', 'Leave out items. Pick-ups of your own: g.pickup(…), and race.of(player) tells who took one.')
    const C = this.course = o.gates ? new Course(g, o.gates, { width: o.width, closed: o.closed }) : undefined, kind = o.kind ?? (C ? OVER[C.ground] : 'kart'), T = this.track = (C as unknown as Track) ?? o.track ?? g.track(CIRCUIT[kind] ?? {}), G = g as any, demo = !!G.demo; this.laps = o.laps ?? (T.closed ? 3 : 1); this.rng = new Rng(`race/${g.seed}`); if (C && !C.closed && this.laps > 1) fail(`g.race: ${this.laps} laps, but closed is false: the race ends at its last gate.`, 'Leave out laps, or closed: false for a ring that is gone round.')
    if (!(this.laps >= 1 && Number.isInteger(this.laps))) fail(`g.race: laps is ${o.laps}.`, 'Use a whole number from 1 up.'); const wish = o.difficulty ?? (() => { try { return G.option?.('difficulty') } catch { return undefined } })(), level = String(wish ?? 'normal').toLowerCase(); this.difficulty = level in LEVELS ? level as Difficulty : 'normal'; if (o.difficulty) pickNamed(LEVELS, o.difficulty, 'difficulty', 'g.race')
    const L = LEVELS[this.difficulty]; this.pace = L.pace; this.name = o.name ?? o.cup?.now?.name ?? T.title; this.root.name = 'race'; g.scene.add(this.root); const people = g.players.filter((p) => !demo && !p.bot), given = Array.isArray(o.racers) ? o.racers : undefined, total = given ? given.length : Math.max(people.length, o.racers === undefined ? 8 : o.racers as number)
    if (!(total >= 1 && total <= 24)) fail(`g.race: ${total} racers is out of range.`, 'Use 1 to 24; 8 or 12 make a good field.'); const cast = this.rng.shuffle(CAST.map((_, i) => i)), used = new Set<string>()
    // People start at the back, so that there is something to overtake.
    const seats: (RacerOptions & { p?: Player })[] = []; for (let i = 0; i < total; i++) { const r: RacerOptions = given ? check(given[i], 'RacerOptions', `g.race → racers[${i}]`) : {}; seats.push({ ...r, p: demo ? undefined : r.player instanceof Player ? r.player.bot ? undefined : r.player : r.player === true ? g.player : undefined }) }
    const free = people.filter((p) => !seats.some((s) => s.p === p)), empty = seats.filter((s) => !s.p && !(s.player instanceof Player)); while (free.length && empty.length) empty.pop()!.p = free.pop()!
    if (free.length) warn(`g.race: ${free.length} of ${people.length} players have nothing to drive.`, 'Make racers at least as many as the players.')
    const here = seats.filter((s) => s.p && !s.name).length, taken = (n: string) => used.has(n) || seats.some((q) => q.name === n); seats.forEach((s, i) => {
      // People get the first faces of the cast, computer drivers any of the others.
      const first = s.p && !s.name ? CAST.findIndex((x) => !taken(x[0])) : CAST.findIndex((x) => x[0] === s.name && !used.has(x[0])), c = CAST[first >= 0 ? first : cast.find((k) => k >= here && !taken(CAST[k][0])) ?? cast[i % cast.length]]; used.add(c[0]); const spot = T.grid(i), built = kind === 'kart' || s.kind === 'kart', mine: TuningOptions = {}; if (!given) s.feel = { speed: c[7][0], accel: c[7][1], weight: c[7][2] }
      for (const k of ['speed', 'accel', 'brake', 'turn', 'circle', 'grip', 'weight', 'drift', 'charge', 'boost', 'nitro', 'hop', 'offroad', 'slope', 'travel', 'lean'] as const) if (s[k] !== undefined) (mine as any)[k] = s[k]
      const called = s.name ?? (s.p && !s.p.bot && people.length > 1 ? s.p.name : c[0]), { p: _who, ...said } = s; let name = called; for (let k = 2; this.racers.some((r) => r.name === name); k++) name = `${called} ${k}` /* a cup counts by name: two people may have the same, and the cast is smaller than the largest field */
      if (o.craft && !s.vehicle) { const sits = s.driver, who: Entrant = { index: i, name, color: `#${new Color(s.color ?? c[3]).getHexString()}`, kind: (sits !== undefined && typeof sits !== 'boolean' ? sits : KIN[c[1]] ?? c[1]) as CreatureKind, pos: [spot.pos.x, spot.pos.y, spot.pos.z], yaw: spot.yaw, player: s.p }; s.vehicle = guard('g.race → craft', () => o.craft!(who)) ?? fail('g.race → craft gave nothing to race with.', 'It has to return what it makes: craft: (who) => g.actor(sled, { step }).') }
      const v = mount(g, s, { kind, model: o.kind, color: s.color ?? c[3], accent: s.accent ?? (s.color ? undefined : c[4]), style: s.style ?? (built && !s.model ? c[2] : undefined), driver: c[1], number: s.number ?? i + 1, seed: `${c[0]}${i}`, tune: mine, at: spot.pos, where: `g.race → racers[${i}]` })
      const r = new Racer(v, i); r.given = said; if (!(v instanceof Vehicle)) r._kin = s.driver && typeof s.driver !== 'boolean' ? s.driver : KIN[c[1]] ?? c[1]; r.name = name; r.color = String(s.color ?? (said.vehicle ? v.look.color : undefined) ?? c[3]); v.name = r.name; if (!C && v instanceof Vehicle) v.track = T; v.held = true; this.stand(r, spot); r.place = i + 1; v.data.racer = r
      const skill = clamp((s.skill ?? c[5]) + L.skill, 0.05, 1); r._pace = L.pace; r._delay = this.rng.range(2, 5)
      if (s.p) { r.player = s.p; v.control(s.p, false); if (s.offroad === undefined && v.tune.offroad !== undefined) v.tune.offroad = Math.max(v.tune.offroad, L.grass) } else { if (v.player) v.control(false); r.driver = new Driver(v, T, { skill, nerve: s.nerve ?? c[6], lane: this.rng.range(-1, 1) }, `${g.seed}/${i}`) } r.rival = !!s.rival; if (s.player instanceof Player && s.player.bot && !demo) { r.bot = s.player; r.bot.entity = r.who }
      v.on('bump', ({ other }: any) => { const x: Racer | undefined = other?.data.racer; if (r.star > 0 && x) this.strike(x, { by: r, kind: 'star', toss: 3 }) }); this.racers.push(r)
    })
    // Only now it is known how large they are, and how fast: the course bends to that, and they line up again.
    if (C) { const { speed, turn } = this.racers[0].vehicle.tune; C.fit(Math.max(...this.racers.map((r) => r.vehicle.half.x)), Math.max(...this.racers.map((r) => r.vehicle.half.z)), speed, turn); C.tidy(this.racers.length); this.gates = new Gates(this, C, o.posts, o.penalty ?? 2); for (const r of this.racers) { this.stand(r, C.grid(r.index)); this.gates.enter(r) } }
    this.people = this.racers.filter((r) => r.player).length; this.show = new Show(this); this.order = [...this.racers]; const want = o.items === undefined ? kind === 'kart' && !C : !!o.items; this.items = new Items(this, typeof o.items === 'object' ? o.items : {}, want)
    this.things = new Things(this); this.items.hazards.push(...this.things.hazards); this.pack = new Pack(this); this.scene = { vehicles: this.racers.map((r) => r.vehicle), hazards: this.items.hazards, boxes: this.items.boxes, wants: false }
    // Cameras and screens for the people here.
    const local = this.racers.filter((r) => r.player?.local), n = Math.max(1, Math.min(4, local.length)); if (n > 1 || g.render.rigs.length > 1) g.render.split(n); local.forEach((r, i) => { r.player!.view = i; r.vehicle.view() }); if (o.hud !== false && !demo) for (const r of local) this.huds.push(new RaceHud(this, r.player!, r))
    if (!local.length) this.watch(); if (o.ghost) this.ghost = new Ghost(this, sourceOf(o.ghost)); T.signal(0); if (o.countdown === false || demo || g.challenge /* which has a start and an end of its own */) { this.time = 0; this.start() } else if (o.intro !== false && !g.attract?.now && !(this.people < 1)) this.show.begin(); else if (!heat) this.state = 'count'
    if (o.lessons !== false && !demo) for (const h of this.huds) if (h.r.vehicle.tune.charge && h.r.vehicle.tune.drift > 0 && !g.save.$drift) this.teach(h)
    if (o.lessons !== false && !demo && !g.save.$item && g.inputs.index.has('item')) for (const h of this.huds) this.hand(h)
    if (!demo) { this.answer(); if (this.people === 1) (g as any).replay?.keep?.(6) }
    g.onEnd(() => { this.items._free(); for (const x of this.shapes.values()) x.dispose() })
    this.claim(was); this.brought = g.entities.filter((e) => e.id > youngest)
  }
  /** All that goes on in the game just now. */ private going() { return new Set([...this.g._going()].map(([x]) => x)) }
  /** What has begun since then ends with the race; what was left for the end of the scene is done at once. */
  private claim(was: Set<object>) { const { ends } = this.g as unknown as { ends: object[] }; for (const [x, end] of this.g._going()) if (!was.has(x)) this.begun.push(ends.includes(x) ? () => { end(); (x as () => void)() } : end) }
  /** What it has set going and made, for the day it goes itself. */ private begun: (() => void)[] = []; private brought: Entity[] = []; private views = 1; private looks = 0; /** Is it over and gone? */ gone = false
  /**
   * Takes the race away: field, gates, dangers, display and rules, so that something else can begin in its place. The road of g.track stays, and cameras stand still until they are given
   * somebody to follow. In a round of g.match it goes by itself.
   */
  remove() {
    if (this.gone) return; const { g } = this; this.gone = true; for (const p of this.pilots.values()) p.rest(); this.run?.stop(); this.ghost?.remove(); for (const d of this.dangers.splice(0)) d.remove(); this.items.clear()
    for (const h of this.huds.splice(0)) h.hide(); if (this.state === 'grid' || this.state === 'over') this.curtain(); for (const end of this.begun.splice(0)) guard('race.remove()', end); if (g.ui) g.ui.lane = false
    for (const r of this.racers) { const p = r.player ?? r.bot; if (p && (p.entity === r.who || p.entity === r.vehicle)) p.entity = undefined } for (const e of this.brought.splice(0)) if (e.alive || g.entities.includes(e)) e.remove()
    this.root.removeFromParent(); this.course?.root.removeFromParent(); if (g.render.rigs.length !== this.views) { g.render.split(this.views); if (this.views < 2) for (const p of g.players) p.view = 0 }
    for (const c of g.render.rigs) c.looks = this.looks // it was the race that placed them
  }
  /** @internal The match has shown its card: the lights count down. */ go() { this.waits = false }

  /** Puts somebody at their place on the grid. */
  private stand(r: Racer, at: { pos: Vector3; yaw: number }) { const v = r.vehicle, T = this.track; v.pos.copy(at.pos); v.yaw = at.yaw; v.vel.set(0, 0, 0); v._snap(); T.nearest(v.pos, -1, v.near); v._hint = v.near.i; r._t = v.near.t; r.progress = v.near.t - (T.closed ? 1 : 0) }

  // ---- questions ----
  /** Metres from one racer to another along the track: above 0 when b is in front. */
  gap(a: Racer, b: Racer) { return (b.progress - a.progress) * this.track.length }
  /** @internal metres between two places on the lap, the short way */ gapS(a: number, b: number) { let d = b - a; if (this.track.closed) { if (d > 0.5) d -= 1; else if (d < -0.5) d += 1 } return d * this.track.length }
  /** The racer of a player, or of the person at this device. */
  of(p: Player = this.g.player) { return this.racers.find((r) => r.player === p || r.bot === p) }
  /** @internal The racer of the person at this device, if one takes part. */ get mine(): Racer | undefined { const r = this.of(); return r?.player ? r : undefined }
  /** @internal */ readonly pilots = new Map<Player, Pilot>()
  /** @internal g.race.drive() */
  drive(o: PilotOptions = {}, p: Player = this.g.player): Pilot {
    const r = this.of(p) ?? fail(`g.race.drive(): ${p?.name ?? 'nobody'} takes no part in this race.`, 'Give a player who does: g.race.drive({ skill: 0.8 }, g.players[1]).'), was = this.pilots.get(p); if (was && (o.skill === undefined || o.skill === was.skill)) { was.on = true; return was }
    if (was) was.rest(); const pilot = new Pilot(r.vehicle, p, o, this), then = this.going(); pilot.report = was?.report ?? watch(this, r); this.claim(then); this.pilots.set(p, pilot); return pilot
  }
  /** Hits a racer: they spin unless protected. Returns whether it worked. Your own items can call it. */
  strike(r: Racer, o: { by?: Racer; kind?: string; toss?: number; seconds?: number } = {}): boolean {
    const v = r.vehicle; if (r.done || r.star > 0) return false; if (r.shield > 0) { r.shield = 0; v.safe = Math.max(v.safe, 0.8); (v as { shies?(s: number): void }).shies?.(0.8); this.burst('charge', v, '#5ff5df', 24); this.sound('item_break', v); return false }
    if (!v.spinOut(o.seconds ?? 1.15, { from: o.by?.vehicle, toss: o.toss })) return false; if (r.item && this.rng.chance(0.5)) r.item = null; r._calm = LEVELS[this.difficulty].mercy; this.g.emit('strike', r, o.by, o.kind); return true
  }
  private dangers: Danger[] = []; private made = 0; private shapes = new Map<string, BufferGeometry>()
  /** @internal What a danger looks like is made once in each race, however often it comes. */
  shape(name: string, make: () => BufferGeometry) { let x = this.shapes.get(name); if (!x) this.shapes.set(name, x = make()); return x }
  /**
   * A danger on the road, announced by a mark, seen and avoided by computer drivers: race.hazard({ t: 0.3 }) drops a rock there, race.hazard({ ahead: race.of() }) just where somebody will be, race.hazard({ t: 0.6, from: 'ground', every: 5 }) bursts out of the road again and again,
   * race.hazard({ t: 0.4, model: 'crab', path: 'across', r: 1.6 }) walks from edge to edge. remove() takes it away.
   */
  hazard(o: RoadHazardOptions): Danger { const d = new RoadHazard(this, o ?? {}, ++this.made); this.dangers.push(d); return d }
  /** Something that rolls along the road and spins whoever does not jump over it or steer past: race.sweep({ by: racer }) from somebody, race.sweep({ t: 0.5, speed: -20 }) towards everybody. */
  sweep(o: SweepOptions): Danger { const d = new Sweeper(this, o ?? {}); this.dangers.push(d); return d }
  /** Whoever was just hit is left alone for a while: computer drivers hold back what would hit them again. */
  private spares(r: Racer, item: string) { if (item === 'homing') { for (const o of this.racers) if (o.place === r.place - 1) return !!o.player && o._calm > 0; return false } if (item === 'boost' || item === 'triple' || item === 'shield' || item === 'star') return false; for (const o of this.racers) if (o.player && o._calm > 0 && (item === 'lightning' || Math.abs(this.gap(r, o)) < 45)) return true; return false }
  /** @internal */ sound(name: string, of: Entity, volume = 1) { const at = whoOf(of as Vehicle); for (const h of this.huds) { const d = h.r.vehicle.pos.distanceToSquared(at.pos); if (d < 900) h.r.vehicle._juice?.hush(volume * (1 - d / 900)) } (this.g as any).sfx?.(SOUNDS[name] ?? name, { at, volume }) }
  private tone = new Color(); /** @internal */ tint(c: string) { return this.tone.set(c) }
  /** @internal */ burst(kind: 'sparks' | 'dust' | 'charge', at: { pos: Vector3; vel?: Vector3 }, color: string, n = 14) { (this.g as any)._wheelFx.burst(kind, _v.copy(at.pos).setY(at.pos.y + 0.4).clone(), { color, n, vel: at.vel }) }
  /** @internal */ picture(d: { art?: string; icon?: string; label: string }) { return d.art ?? (d.icon ? iconSvg(this.g, d.icon, '100%') : `<b style="position:static;background:none;color:inherit">${d.label[0]}</b>`) }

  /** Is somebody here pressing a button, or a finger on the screen? */
  anyPress() { for (const p of this.g.players) { if (p.bot) continue; if (p.input.pointer?.pressed || p.input._any()) return true } return false }
  /** Waits some seconds, or until somebody has had enough and presses a button. */
  async pause(seconds: number) { const t = this.g.time; let gone = false; this.g.onEnd(() => { gone = true }); await this.g.until(() => gone || this.g.time - t > seconds || this.g.time - t > 0.9 && this.anyPress()); return !gone }
  /** @internal the results are over: buttons and display come back */ curtain() { (this.g as any).filming = false; this.g.emit('filming', false) }
  /** @internal somebody's face in an element */ face(el: HTMLElement, r: Racer) { const ui = (this.g as any).ui; const who = r.vehicle.rider || r.vehicle.rig?.head || lives(r.who) ? r.face : undefined; if (!ui?.studio || !who) return; guard('race faces', () => { r.vehicle._pose = 40; ui.studio.face(el, who).spin = false }) }
  /** Whoever holds something and does nothing with it is told which button uses it, until they have found it once. */
  private hand(h: RaceHud) {
    const { g } = this, hud = (h.player as any).hud ?? g.hud; let told = 0, used = false; g.on('item', (r: Racer) => { if (r === h.r) { used = true; g.save.$item = 1 } })
    g.update(() => { const r = h.r; if (used || told > 2 || !r.item || r.done || r.heldFor < 1.4 + told * 4) return; told++; const d = this.items.defs[r.item]; hud?.hint?.(t`[item] uses the *${d.label}*`, { seconds: 4, done: () => used || !r.item }) })
  }
  /** Drifting is learned by doing it: a word before the first bend, another before the second, and never again once it has worked. */
  private teach(h: RaceHud) {
    const { g, track: T } = this, v = h.r.vehicle, hud = (h.player as any).hud ?? g.hud; if (!g.inputs.index.has('drift')) return; let step = 0, last = -99, stop = false
    v.on('miniturbo', () => { if (step > 0 && !stop && !h.r.driver /* after the finish the computer drives on */) { stop = true; g.save.$drift = 1; h.call(t`Drift boost!` /* slid through a bend for long enough */, 1.4, false, 2) } })
    let did = false; v.on('drift', () => { did = true })
    g.update(() => {
      if (stop || step > 3 || this.state !== 'run' || h.r.done || g.time - last < 5) return; const L = T.line, n = L.n; let turn = 0; for (let m = 10; m < 46; m += L.step) turn += L.bend[(v.near.i + Math.round(m / L.step)) % n] * L.step
      if (Math.abs(turn) < 0.75 || Math.abs(L.bend[v.near.i]) > 1 / 60) return; last = g.time; did = false; step++
      hud?.hint?.(step === 1 ? t`A bend: hold [drift] and steer into it` : v.level || step === 2 ? t`Hold [drift] through the bend until sparks fly, then let go` : t`Hold [drift], steer into the bend, let go when sparks fly`, { seconds: 5.5, icon: turn > 0 ? 'arrow_right' : 'arrow_left', done: () => stop || (step === 1 ? did && !v.drifting : false) })
    })
  }
  /** Every hit is told to both sides, and those who were hit let one know. */
  private answer() {
    const g = this.g as any, near = (r?: Racer) => r && this.huds.find((h) => h.r === r); g.on('strike', (r: Racer, by?: Racer) => {
      const a = near(by), b = near(r); if (a && by !== r) { a.news(r, t`Hit ${r.name}!` /* you hit another racer */, 'good'); g.sfx?.('hit_heavy', { volume: 0.55 }); if (this.huds.length === 1) g.camera.punch?.(-3) } if (b) { if (by && by !== r) b.news(by, t`${by.name} got you!` /* another racer hit you */, 'bad'); if (this.huds.length === 1) g.hitstop?.(0.09) }
      if (r.driver && by?.player) g.after(1.5, () => { if (r.vehicle.alive && !r.done) r.vehicle.emit('honk') })
    })
    g.on('finish', (r: Racer, at: number) => { for (const h of this.huds) if (h.r !== r && h.r.done) h.news(r, `${inPlace(at)}  ${shown(r.name)}  ${gap(r.time - this.order[0].time)}`) })
  }

  // ---- running ----
  /** Everybody off, now. */
  start() { this.state = 'run'; this.time = Math.max(0, this.time); for (const r of this.racers) { const v = r.vehicle; v.held = false; r._from = 0; if (v.kind === 'plane' && !v.grounded) v.vel.copy(v.forward).multiplyScalar(v.tune.speed * 0.6) } this.track.signal(3, '#3dff5a'); this.g.emit('go', this); this.g.after(2.2, () => this.track.signal(0)) }
  private counting(dt: number) {
    this.time += dt; const left = Math.ceil(-this.time)
    for (const r of this.racers) { const v = r.vehicle, gas = r.driver || (v as unknown) instanceof Foot ? 0 : v.automatic ? +v.controls.drift : v.controls.gas; if (gas > 0.4) { if (r._gas < -90) r._gas = this.time } else r._gas = -99; r.vehicle._rev = gas > 0.4 || (r.driver && -this.time < 0.9 + r.index * 0.06) ? 1 : 0 }
    if (left < this.count && left > 0 && left < 4) { this.count = left; this.track.signal(4 - left); for (const h of this.huds) h.big(num(left)); this.sound('countdown', this.racers[0].vehicle, 1) }
    if (this.time >= 0) {
      this.start(); for (const h of this.huds) h.big(t`Go!` /* the race begins */, true); this.sound('go', this.racers[0].vehicle, 1)
      // Pressed at the right moment: a flying start. Too early: spinning wheels.
      for (const r of this.racers) { let q = -r._gas; if (r.driver) q = this.rng.chance(r.driver.traits.skill * 0.6) ? 0.7 : 5; else if (r._gas < -90) q = 9; const h = this.huds.find((x) => x.r === r); if (q >= 0.35 && q <= 1.15) { r.vehicle.boost(1.5, r.vehicle.tune.boost * 1.25); h?.call(t`Perfect start!`, 1.4) } else if (q < 1.9 && q > 0.05) r.vehicle.boost(0.6, r.vehicle.tune.boost * 0.8); else if (q >= 1.9 && q < 5 && !r.vehicle.automatic) { r.vehicle.spinOut(0.5, { keep: 0 }); r.vehicle.safe = 0; h?.call(t`Too early!` /* pressed the throttle too long before the start */, 1.4, true) } }
    }
  }
  /** @internal */ tick(dt: number) {
    for (const x of this.pilots.values()) x.tick(dt)
    for (const r of this.racers) if ((r.vehicle as unknown) instanceof Foot) (r.vehicle as unknown as Foot)._step(dt); this.course?.survey()
    if (this.state === 'count') { this.counting(dt); for (const r of this.racers) r.vehicle._idle(dt); return } if (this.state === 'grid') { if (this.waits) { for (const r of this.racers) r.vehicle._idle(dt); return } if (this.show.open(dt)) this.state = 'count'; return }
    this.time += dt; const { track: T, racers, scene, gates: G } = this, len = T.length, home: Racer[] = []; this.pack.tick(dt); this.show.tick(dt); G?.look(this.items.hazards)
    for (const r of racers) {
      const v = r.vehicle, n = v.near; if (r.shield > 0) r.shield -= dt; if (r._calm > 0) r._calm -= dt; if (r.star > 0) { r.star -= dt; v.safe = Math.max(v.safe, 0.05) }
      if (G) { if (G.step(r, dt)) home.push(r) } else this.drives(r, dt, home)
      // Someone who left an online race is played on by the computer, and in a clip of attract mode everybody is.
      if (r.player && !r.driver && (r.player.bot || this.g.attract?.now)) { r.driver = new Driver(v, T, { skill: 0.6, nerve: 0.4, lane: 0 }, `left/${r.index}`); v.control(false); if (!r.player.bot) r.player.entity = r.who /* cameras go on looking at it */ }
      if (r.driver) {
        // Whoever takes it easy does so in the corners first, and hardly on a straight: that is how people are slow.
        const pace = r.player ? r.done ? 0.62 : 0.86 : r._pace; v.pace = (pace < 1 ? pace ** SLOW.top : pace) * (r.star > 0 ? 1.14 : 1); r.driver.ease = pace < 1 ? pace ** SLOW.bend : pace; scene.wants = !r.item && r.roll <= 0; const idle = r.driver.think(dt, scene); r._lost = T.behind(n) ? r._lost + dt : 0; if (idle > 3.6 || r._lost > 2.6) { r._lost = 0; this.bring(r) }
        if (r.item && !r.done && r.heldFor > r._delay * 0.4 && (r.driver.push > -0.5 || r.heldFor > 9) /* whoever is far enough ahead keeps it for later */) { const def = this.items.defs[r.item]; if (!this.spares(r, r.item) && (def.when ? def.when(this, r) || r.heldFor > 14 : r.heldFor > r._delay)) { this.items.use(r); r._delay = this.rng.range(1.2, 4.5) } }
      } else { v.pace = (r.star > 0 ? 1.14 : 1) * (1 + this.pack.wind(r)); if (!r.done) { if (!G) this.guard(r, dt); this.brush(r, dt) } const i = r.player!.input, has = this.g.inputs.index; i._own = true; if (!r.done && r.item && (has.has('item') && i.pressed('item') || !has.has('item') && has.has('boost') && !v.tune.nitro && i.pressed('boost'))) this.items.use(r); i._own = false }
    }
    // First everybody is where they belong, then it is told: whoever hears of a gate, a lap or a finish finds the next gate and all places as they are now.
    if (home.length) { home.sort((a, b) => a.time - b.time || a.index - b.index); for (const r of home) r.done = true } this.sort(); for (const f of this._news.splice(0)) f(); for (const r of home) this.finish(r)
    if (this.time > 1.2 && this.time < 30 && this.o.lessons !== false && this.g.inputs.index.has('gas')) for (const h of this.huds) { const v = h.r.vehicle; if (!this.told.has(h) && (v.controls.gas > 0.3 || v.speed > 6)) this.told.add(h); if (this.told.has(h) || this.time - (this.asked.get(h) ?? -9) < 6) continue; this.asked.set(h, this.time); ((h.player as any).hud ?? (this.g as any).hud)?.hint?.((v.kind as string) === 'actor' ? t`Hold [gas] to go` /* somebody on foot, in a race */ : t`Hold [gas] to drive`, { seconds: 5, done: () => this.told.has(h) }) }
    this.items.tick(dt); this.things.tick(dt); for (const d of [...this.dangers]) if (!d.tick(dt)) this.dangers.splice(this.dangers.indexOf(d), 1); if (!this.run && this.mine?.player!.local) this.run = this.g.record(this.mine!.who); this.ghost?.tick()
    // Nobody waits for ever: once only people are still out there, they have a while left.
    const round = this.g.challenge?.round; if (this.g.challenge && !round && !this.heat) return; if (this.state === 'run') { let late = 0, bots = false; for (const r of racers) if (!r.done) { late++; bots ||= !r.player } if (late && !bots && late < racers.length) { const was = Math.ceil(LAST - this.lateT); this.lateT += dt; const left = Math.ceil(LAST - this.lateT); if (left !== was && (left % 10 === 0 || left < 6)) for (const h of this.huds) if (!h.r.done) h.call(t`${left} s left` /* seconds until the race is over */, 0.95); if (left <= 0) this.end() } }
    if (this.state === 'run') { const all = racers.every((r) => r.done); if (racers.every((r) => r.done || !r.player) && (all || racers.some((r) => r.player))) { if (this.show.showing) return; this.overT += dt; if (round /* the others wait for the result */ || this.overT > 6 || all && this.overT > 2.6) this.end() } }
  }
  /** On a track: how far round it somebody has got, one honest step at a time. */
  private drives(r: Racer, dt: number, home: Racer[]) {
    const T = this.track, v = r.vehicle, n = v.near, len = T.length; if (!v.track) { T.nearest(v.pos, v._hint, n); v._hint = n.i } let d = n.t - r._t; if (T.closed) { if (d > 0.5) d -= 1; else if (d < -0.5) d += 1 } r._cut = n.cut >= 0 ? 1.5 : r._cut - dt; const jump = Math.abs(d) * len > (r._cut > 0 ? 70 : 32)
    if (jump && n.cut < 0 && !v._jump) { r._away += dt; if (r._away > 1.6) { r._away = 0; this.bring(r) } } else { r._away = 0; r._t = n.t; r.progress += d }
    if (!r.done) {
      // The moment the line was crossed, not the step after it.
      const lap = Math.floor(r.progress) + 1; if (lap > r.lap) { const at = this.time - dt * clamp((r.progress - (lap - 1)) / Math.max(1e-6, d)); this._lap(r, at); r.lap = lap; if (r.progress >= this.laps) { r.time = at; home.push(r) } }
      r.wrong = v.vel.length() > 4 && v.vel.dot(T.at(n.t).dir) < -2.5 && n.cut < 0 ? r.wrong + dt : 0; if (!T.closed && r.progress > 0.995) { r.time = this.time - dt * clamp((r.progress - 0.995) / Math.max(1e-6, d)); home.push(r) }
    }
    if (n.dist > T.limit || v.pos.y < T.level(n) - 2.6) { r._wish += dt; if (r._wish > 0.9) this.bring(r) } else r._wish = 0
  }
  /** @internal A lap is done: its time, and once all places are clear a word about it. */
  _lap(r: Racer, at: number) {
    const t = at - r._from; r._from = at; r.laps.push(t); r.best = Math.min(r.best, t)
    this._news.push(() => { if (r.done || r._home) return; const { lap } = r, last = lap === this.laps; this.g.emit('lap', r, lap); const h = this.huds.find((x) => x.r === r); if (h) { h.call(last ? text`Final lap!` : `${text`Lap ${lap}`}  ·  ${clock(t)}`, 2, false, last ? 4 : 3); this.sound(last ? 'lap_final' : 'lap', r.vehicle) } })
  }
  /** How far on somebody counts as: what they owe for missed gates puts them back, as far as they would have got in that time. */
  /** @internal */ standing(r: Racer, share = 1) { const lap = r.vehicle.tune.speed * 0.8 / this.track.length; return r._home ? this.laps - Math.max(0, r.time - this.time) * lap : r.progress - r._owes * share * lap }
  private sort() { placed(this.order.sort((a, b) => a.done !== b.done ? a.done ? -1 : 1 : a.done ? a.time - b.time || a.index - b.index : this.standing(b) - this.standing(a) || a.index - b.index)) }
  /** Whoever scrapes along a wall, turns in circles, drives the wrong way or behind a barrier gets nowhere, and after a moment is put back on the road, rolling. */
  private guard(r: Racer, dt: number) {
    const v = r.vehicle, i = v.near.i, L = this.track.line, on = v.vel.x * L.dx[i] + v.vel.z * L.dz[i], tries = v.controls.gas > 0.3 || v.controls.brake > 0.3
    r._lost = v.spinning > 0 || !tries ? Math.max(0, r._lost - dt) : on < v.tune.speed * 0.2 || this.track.behind(v.near) ? r._lost + dt : Math.max(0, r._lost - dt * (on > v.tune.speed * 0.5 ? 6 : 0.5)); if (r._lost > (this.difficulty === 'hard' ? 3.4 : 2.6)) { r._lost = r.wrong = 0; this.bring(r) }
  }
  /** Past somebody, or past something on the road, with a hand's breadth to spare and a good deal faster: that is told to the one who dared. */
  private brush(r: Racer, dt: number) {
    const v = r.vehicle; if ((r._near -= dt) > 0 || v.spinning > 0 || v.vel.lengthSq() < 200 || !v.grounded) return; const len = this.track.length
    for (const o of this.racers) { if (o === r) continue; const w = o.vehicle, d = Math.abs(this.gapS(v.near.t, w.near.t)), s = Math.abs(w.near.side - v.near.side) - v.half.x - w.half.x; if (d < 1.4 && s > 0.08 && s < 0.7 && v.vel.length() - w.vel.length() > 3.5 && Math.abs(w.pos.y - v.pos.y) < 1.2) { r._near = 1.6; v.emit('nearmiss', { side: Math.sign(w.near.side - v.near.side), other: w }); return } }
    for (const h of this.items.hazards) { const d = Math.abs(this.gapS(v.near.t, h.s / len)), s = Math.abs(h.side - v.near.side) - v.half.x - h.r; if (d < 0.9 && s > 0 && s < 0.7) { r._near = 1.6; v.emit('nearmiss', { side: Math.sign(h.side - v.near.side) }); return } }
  }
  /** Puts a racer back on the road, or at the gate they passed last. */
  bring(r: Racer) { if (this.gates) { this.gates.bring(r); return } r._wish = r._away = 0; const T = this.track, v = r.vehicle, home = r.done ? r.driver?.rest : undefined
    if (home) { const a = T.along(home.s, home.side); a.pos.y += 0.05; v.reset(a.pos, Math.atan2(a.dir.x, a.dir.z)); v.vel.set(0, 0, 0); v.held = true; T.nearest(v.pos, -1, v.near); v._hint = v.near.i; r._t = v.near.t; v._snap(); return } // home already: it does not drive off the end of the road again and again
    const was = ((r.progress % 1) + 1) % 1, t = T.footing(was); if (t !== was) r.progress += (t - was + 1.5) % 1 - 0.5; v.reset(T.at(T.closed ? t : clamp(r.progress), 0).pos.setY(T.at(t).pos.y + 0.05), undefined); const a = T.at(t); v.yaw = Math.atan2(a.dir.x, a.dir.z); T.nearest(v.pos, Math.floor(t * T.line.n), v.near); v._hint = v.near.i; r._t = v.near.t; v.vel.set(a.dir.x, 0, a.dir.z).multiplyScalar(v.tune.speed * 0.5); v.through = 1.6; v._snap(); this.g.emit('rescue', r) }
  private finish(r: Racer) {
    r.lap = this.laps; r.item = null; r.roll = 0; r.shield = 0; const at = r.place, dare = !this.heat && this.g.challenge; this.g.emit('finish', r, at)
    if (dare && !dare.round && r.player) { if (at <= this.podium) this.g.win(); else if (this.racers.every((x) => x.done || !x.player)) this.g.lose() }
    if (r.player) { const h = this.huds.find((x) => x.r === r); h?.big(at, false, 1.5); if (this.people === 1 && r.player.local && !this.show.filming) (this.g as any).slowmo?.(0.4, 0.8); this.sound(at <= 3 ? 'finish_win' : 'finish', r.vehicle); if (at === 1) this.party(); this.photo(r, h); if (r === this.mine) this.run?.stop(); this.ghost?.keep(r); r.driver = new Driver(r.vehicle, this.track, { skill: 0.7, nerve: 0, lane: 0 }, `after/${r.index}`); r.vehicle.player = undefined; if ((r.player.local || this.people === 1) && !this.show.filming && !dare) this.show.honour(r) }
    if (!this.track.closed && !r.vehicle.flies) this.park(r)
  }
  /** Where the finish is along the way, 0..1. */
  get goal() { return this.track.closed ? 0 : this.course?.gates.at(-1)!.t ?? 0.995 }
  private parked: { s: number; side: number }[] = []
  /** Behind the finish of a way with an end everybody comes to rest in a place of their own, as near to where they come from as is free: beside those who are home already, or behind them, in the gaps of their row. */
  private park(r: Racer) {
    const { track: T, parked } = this, { half: h, near } = r.vehicle, wide = h.x * 2 + 1.2, long = h.z * 2 + 1.5, room = Math.max(0.1, T.widthAt(1) / 2 - h.x - 0.3); let least = Infinity, to = { s: T.length - 3, side: 0 }
    for (let row = 0; row < 9; row++) for (let k = -9; k < 10; k++) {
      const s = T.length - 3 - row * long, side = (k + row % 2 / 2) * wide, cost = Math.abs(side - near.side) + row * 2; if (cost < least && Math.abs(side) <= room && !parked.some((q) => Math.abs(q.s - s) < long - 0.1 && Math.abs(q.side - side) < wide - 0.1)) { least = cost; to = { s, side } }
    }
    parked.push(to); r.driver!.rest = to
  }
  /** Told a moment later, when whoever comes next is home as well: from the times the table will show. */
  private photo(r: Racer, h?: RaceHud) {
    const g = this.g as any; if (this.show.filming) { g.flash?.('#ffffff', 0.8, 0.35); this.sound('photo', r.vehicle, 0.8) }
    this.g.after(0.42, () => { const near = this.racers.filter((x) => x !== r && x.done && Math.abs(x.time - r.time) < 0.3).sort((a, b) => Math.abs(a.time - r.time) - Math.abs(b.time - r.time))[0]; if (!near || !h) return; const gap = near.time - r.time; if (!this.show.filming) this.sound('photo', r.vehicle, 0.8); const by = num(Math.max(0.01, Math.abs(gap)), 2); h.call(near.place === r.place ? t`Dead heat with ${near.name}!` : gap > 0 ? t`Photo finish: ${by} s ahead of ${near.name}` : t`Photo finish: ${by} s behind ${near.name}`, 2.8, false, 4) })
  }
  private party() { const g = this.g as any, T = this.track, from = T.closed ? 6 : this.goal * T.length - 12; for (const m of [1, -1]) for (let k = 0; k < 3; k++) { const p = T.along(from + k * 9, m * (T.widthAt(this.goal) / 2 + 1)).pos; g.fx ? this.g.after(k * 0.25, () => g.fx('confetti', p.setY(p.y + 2), { scale: 1.6 })) : this.burst('charge', { pos: p }, k % 2 ? '#ffd23f' : '#ff5fa2', 24) } }
  /** The last place that counts as won. */
  private get podium() { return Math.max(1, Math.min(3, Math.floor(this.racers.length / 2))) }
  private end() {
    this.state = 'over'; const avg = this.track.length / Math.max(1, (this.racers[0]?.vehicle.tune.speed ?? 25) * 0.86); for (const r of this.order) if (!r.done) { if (!r._home) r.time = this.time + (this.laps - r.progress) * avg + r._owes; r.lap = this.laps } this.order.sort((a, b) => a.time - b.time || a.index - b.index); placed(this.order); const pts = this.o.cup?.points ?? [15, 12, 10, 8, 6, 4, 2, 1]
    this.results = this.order.map((r) => ({ place: r.place, name: r.name, time: r.time, best: r.best, color: r.color, player: !!r.player, points: pts[r.place - 1] ?? 0, racer: r })); this.g.emit('results', this.results, this); if (this.g.challenge?.round) { this.g.win(); return } (this.g as any).filming = true; this.g.emit('filming', true)
    if (this.o.cup) { this.o.cup._add(this); return } if (this.o.done) { this.curtain(); this.o.done(this.results, this); return } this.verdict()
  }
  /** The usual ending: the table, then won or lost. */
  private async verdict() {
    const G = this.g as any, me = this.mine ?? this.racers.find((r) => r.player); for (const h of this.huds) h.table(t`Results`, this.rows(h.r)); if (!me) return; const m = this.results.find((x) => x.racer === me)!, stats = { [t`Place` /* in a race */]: t`${inPlace(m.place)} of ${this.racers.length}` /* came 3rd of 8 */, [t`Time`]: clock(m.time), ...(this.track.closed ? { [t`Best lap`]: clock(m.best) } : {}), ...(me.missed ? { [t`Gates missed`]: me._owes ? t`${me.missed} (+${me._owes} s)` /* so many gates, and the seconds they cost */ : me.missed } : {}) }, good = m.place <= this.podium
    if (!await this.pause(5)) return; this.curtain(); for (const h of this.huds) h.hide(); const many = this.people > 1, first = this.results.find((r) => r.player)!, even = this.results.filter((r) => r.player && r.place === first.place); if (many) G.win?.({ title: even.length > 1 ? t`Dead heat!` : t`${first.name} wins!`, text: first.place > 1 ? t`Best of you in ${inPlace(first.place)} place` /* several people on one device: the best of them came 3rd */ : undefined, scores: this.results.map((r) => ({ name: r.name, color: r.color, place: r.place, portrait: r.racer.face, score: r.racer.done ? clock(r.time) : '', me: r.player })) }); else if (good) G.win?.({ title: m.place === 1 ? t`You won!` : t`${inPlace(m.place)} place` /* 3rd place */, stats, stars: 4 - m.place }); else G.lose?.({ title: t`${inPlace(m.place)} place`, text: this.podium > 2 ? t`Finish in the top three to win.` : this.podium > 1 ? t`Finish in the top two to win.` : t`Finish first to win.`, stats })
  }
  /** @internal rows for the table: who came where, how many places won since the grid, and how far behind the first. */ rows(me: Racer, points = false) { const t = this.results[0]?.time ?? 0; return this.results.map((r) => ({ place: r.place, name: r.name, color: r.color, racer: r.racer, up: r.racer.index + 1 - r.place, time: !r.racer.done ? '' : r.place === 1 ? clock(r.time) : gap(r.time - t), points: points ? `+${num(r.points)}` : '', me: r.racer === me })) }
  /** A camera that tours the field when nobody here is driving. */
  private watch() { const cut = () => { const r = this.order[Math.floor(this.g.clock.time / 9) % Math.min(4, this.order.length)]; if (r) this.g.camera.follow(r.who, this.g.clock.time % 18 < 9 ? { mode: 'chase', distance: 6.2, pitch: 0.16 } : { mode: 'orbit', distance: 7, height: 0.8, pitch: 0.16, spin: 0.22, lag: 18, yaw: r.vehicle.yaw + 2.2 }) }; cut(); this.g.every(9, cut) }
  /** @internal A card over everything while the next race is built. */
  card(small: string, big: string, lead: Racer[]) { const e = document.createElement('div'); e.className = 'ui-rc ui-rc-cover'; e.innerHTML = `<small>${esc(small)}</small><b>${esc(big)}</b><div>${lead.map((r, i) => `<span style="--c:${esc(r.color)}"><i></i>${num(i + 1)}. ${esc(r.name)}</span>`).join('')}</div><em></em>`; this.g.root.appendChild(e); const c = e.querySelectorAll('i'); lead.forEach((r, i) => this.face(c[i], r)); return e }
  /** Under a roof everything echoes. */
  private echo = false; private hall() { const me = this.g.render.rigs.length === 1 ? this.mine : undefined, a = (this.g as any).audio; if (!me || !this.track.tunnels.length || typeof a?.reverb !== 'function') return; const on = this.track.covered(me.vehicle.near.t * this.track.length, 3); if (on !== this.echo) { this.echo = on; a.reverb(on ? 'tunnel' : 'auto') } }
  private hailed = 2; private last = -1
  /** Those at the rail cheer whoever comes past, louder for the ones in front. */
  private hail(dt: number) {
    if ((this.hailed -= dt) > 0 || this.state !== 'run' && this.state !== 'grid') return; const crowds = this.track.crowds; for (const h of this.huds) { const v = h.r.vehicle; for (let k = 0; k < crowds.length; k++) { if (k === this.last || crowds[k].distanceToSquared(v.pos) > 484) continue; this.last = k; this.hailed = 3.2; (this.g as any).sfx?.(h.r.place < 3 || k % 2 ? 'cheer' : 'applause', { at: crowds[k], volume: h.r.place < 4 ? 0.75 : 0.5, range: 80 }); return } }
  }
  /** @internal */ frame(dt: number) { this.hall(); this.hail(dt); this.items.frame(dt); this.things.frame(dt); for (const d of this.dangers) d.frame(dt); this.gates?.posts.frame(dt); this.show.frame(); for (const h of this.huds) h.frame() }
}
/** Sounds of a race, by the names the sound module knows. */
const SOUNDS: Record<string, string> = { photo: 'switch', item_box: 'pickup', item_get: 'powerup', item_throw: 'whoosh', item_drop: 'splat', item_bounce: 'bounce', item_break: 'break_glass', smash: 'break_wood', lap: 'lap', lap_final: 'checkpoint', finish: 'applause', finish_win: 'cheer' }

/** The best run so far, gone once more by a see-through copy of what the person here has now. */
class Ghost {
  private key: string; private best?: number; private old?: Recording
  constructor(readonly race: Race, name: string) { const b = race.g.save[this.key = `ghost:${name}:${race.laps}`]; if (typeof b?.run === 'string') guard(`the ghost ${name}`, () => { this.old = new Recording(b.run); this.best = b.time }) }
  /** It comes a moment after the start: until then whoever sits on what it copies has not sat down yet. */
  tick() { const { race, old } = this, { g } = race, me = race.mine; if (!old || !me || race.time < 0.3) return; this.old = undefined; this.now = g.ghost(old, { like: me.who, time: () => race.time + (g.alpha - 1) / 60 }) }
  private now?: { remove(): void }; remove() { this.now?.remove(); this.old = undefined }
  keep(r: Racer) { const { race } = this, { run, g } = race; if (r !== race.mine || !run || this.best !== undefined && r.time >= this.best) return; g.save[this.key] = { time: r.time, run: run.text() }; if (this.best !== undefined) race.huds[0]?.call(t`New record!`, 3) }
}

/** What it takes to bring a racer back in another scene: everything but what belonged to this one. */
function again(r: Racer): RacerOptions { const { vehicle, player, driver, ...o } = r.given, L = r.vehicle.look; void vehicle; void player; if (!(r.vehicle instanceof Vehicle)) return { ...o, color: r.color, ...(driver !== undefined ? { driver } : {}) }; return { ...o, kind: r.vehicle.kind, color: r.color, ...(L.accent ? { accent: L.accent } : {}), ...(L.style ? { style: L.style } : {}), driver: driver !== undefined && !(driver as { isEntity?: boolean; pos?: unknown })?.pos ? driver : L.driver || 'racer' } }

export interface CupOptions {
  /** One entry for each race: a track style, or any value of your own that cup.now gives back. */
  races: any[]
  /** Points from first place down. Default 15, 12, 10, 8, 6, 4, 2, 1. */
  points?: number[]
  /** Shown over the tables. */
  name?: string
  /** Runs after the last race, instead of the podium. */
  done?: (standings: Standing[]) => void
}
export interface Standing { place: number; name: string; points: number; color: string; player: boolean; /** Which player, or -1. */ seat: number; kind: string; style: string; accent: string; driver: string; /** What they race with, for the next race and the podium. */ racer: RacerOptions; /** Who stands on the podium in their place, if they race with no vehicle of the engine. */ who?: Figure }
/** Several races for points. It is kept from scene to scene, until the last race is over. */
export class Cup {
  /** Which race this is, from 0. */ index = 0
  readonly points: number[]; private total = new Map<string, Standing>()
  constructor(public g: Game, public o: CupOptions) { this.points = o.points ?? [15, 12, 10, 8, 6, 4, 2, 1] }
  /** The entry of races for this race. */ get now(): any { return this.o.races[Math.min(this.index, this.o.races.length - 1)] }
  get last() { return this.index >= this.o.races.length - 1 }
  /** Everyone's points so far, best first. */ get standings(): Standing[] { return [...this.total.values()].sort((a, b) => b.points - a.points || +b.player - +a.player).map((s, i, l) => ({ ...s, place: l.findIndex((x) => x.points === s.points) + 1 })) }
  /** Who takes part: pass it as racers so that the same field comes back each time. */ get racers(): RacerOptions[] | undefined { return this.total.size ? this.standings.sort((a, b) => +a.player - +b.player).map((s) => ({ ...s.racer, player: s.seat < 0 ? undefined : this.g.players[s.seat], name: s.name })) : undefined }
  /** @internal called by the race when it is over */ _add(race: Race) {
    const ending = this.last, before = this.standings.map((s) => s.name); for (const r of race.results) { const v = r.racer.vehicle, s = this.total.get(r.name) ?? { place: 0, name: r.name, points: 0, color: r.color, player: r.player, seat: r.racer.player?.index ?? -1, kind: v.kind, style: v.look.style ?? '', accent: v.look.accent ?? '#ffffff', driver: v.look.driver || 'racer', racer: again(r.racer), ...(r.racer._kin ? { who: r.racer._kin, kind: '' } : {}) }; s.points += r.points; this.total.set(r.name, s) }
    void this.tell(race, ending, before)
  }
  /** The race, then the points, then the next race behind a card that says where it goes: never a black screen. */
  private async tell(race: Race, ending: boolean, before: string[]) {
    const g = this.g, name = shown(this.o.name ?? t`Cup` /* several races for points */), of = this.o.races.length, next = this.o.races[this.index + 1]; for (const h of race.huds) h.table(`${shown(race.name)} · ${num(this.index + 1)}/${num(of)}`, race.rows(h.r, true)); if (!await race.pause(6)) return
    const list = this.standings, who = (n: string) => race.racers.find((r) => r.name === n); for (const h of race.huds) h.table(name, list.map((s) => ({ place: s.place, name: s.name, color: s.color, racer: who(s.name), up: this.index ? before.indexOf(s.name) + 1 - s.place : undefined, points: num(s.points), me: s.name === h.r.name })), ending ? '' : t`Press a button to go on`); g.sfx?.('powerup', { volume: 0.5 }); if (!await race.pause(ending ? 5 : 7)) return
    race.curtain(); this.index++; if (!ending) { this.cover = race.card(`${name} · ${t`Race ${this.index + 1} of ${of}`}`, next?.name ?? titleOf(typeof next === 'string' ? next : next?.style), list.slice(0, 3).map((s) => who(s.name)!)); g.go(g.sceneName, g.sceneParams, 0.3); return }
    this.reset(); if (this.o.done) this.o.done(list); else g.ceremony({ standings: list, name })
  }
  /** @internal the card that hides the building of the next race */ cover?: HTMLElement
  reset() { this.index = 0; this.total.clear() }
}
export type { ItemOptions, ItemsOptions }
