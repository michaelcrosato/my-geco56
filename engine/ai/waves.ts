// Bringing others into the game: waves, steady spawners with a budget, and squads that keep formation.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard, warn } from '../core/errors'
import { toVec, type Place } from '../core/math'
import type { Ai } from './ai'
import { Trip, type GoOptions } from './legs'

/** Where newcomers appear. */
export interface SpawnPlaceOptions {
  /** A place, a list of places to choose from, or 'around': near the player but out of sight. Default 'around'. */
  at?: Place | Place[] | 'around'
  /** For 'around': metres from the player, [least, most]. Default [13, 24]. */
  distance?: [number, number]
  /** Most of them alive at once; the others wait their turn. Default 14. */
  most?: number
}
export interface WaveOptions {
  /** Who comes, by the names that are handed to spawn: '5 bandit_m, 2 hunter_m', or { grunt: 5, archer: 2 }. */
  enemies: string | Record<string, number>
  /** Seconds between one and the next. Default 0.6. */
  every?: number
  /** Seconds of calm before it comes. Default 4, the first 1.5. */
  delay?: number
  /** This many arrive together at one place. Default 1. */
  group?: number
  /** Your own values, handed to onWave. */
  data?: any
}
export interface WavesOptions extends SpawnPlaceOptions {
  /** Makes one of them: (name, at) => { const e = g.character(name, { pos: at, hp: 30, tag: 'enemy' }); g.brain(e, 'melee'); return e }. */
  spawn?: (name: string, at: [number, number, number], wave: number) => Entity | void
  /** The next wave comes when this many are left. Default 0: all must be beaten first. */
  left?: number
  /** After the last wave they start again, each time with this many times as many. true is 1.3. */
  endless?: boolean | number
  /** A wave begins. n counts from 1. */
  onWave?: (n: number, wave: WaveOptions) => void
  /** Everybody of a wave is beaten. */
  onClear?: (n: number) => void
  /** The last wave is beaten. */
  onDone?: () => void
}
export interface SpawnerOptions extends SpawnPlaceOptions {
  /** Makes one: (at) => entity. */
  spawn: (at: [number, number, number], n: number) => Entity | void
  /** Seconds between them. Default 3. */
  every?: number
  /** Stops after this many. Default never. */
  total?: number
  /** Only works while a player is within this many metres of its place. */
  near?: number
  /** Only works while this is true. */
  when?: () => boolean
  /** The last one of total is beaten. */
  onDone?: () => void
}
export interface SquadOptions {
  /** How they stand: side by side, one behind the other, in a wedge, in a block, or in a ring. Default 'block'. */
  formation?: 'line' | 'column' | 'wedge' | 'block' | 'ring'
  /** Metres between them. Default 1.6. */
  gap?: number
}

/** Finds places for newcomers: given ones, or walkable ground near the player that they cannot see. */
class Doors {
  constructor(readonly ai: Ai, readonly o: SpawnPlaceOptions) { if (o.at === undefined && !ai.g.players.some((p) => p.entity)) warn('Newcomers appear around the player, but no player has a character yet.', "Set player.entity (g.character with control: true does it), or give at: a place or a list of places.") }
  next(): [number, number, number] {
    const g = this.ai.g, at = this.o.at, list = Array.isArray(at) && typeof at[0] !== 'number' ? at as Place[] : at !== undefined && at !== 'around' ? [at as Place] : null
    if (list) { const p = toVec(g.pick(list), _v, (x, z) => g.groundAt(x, z), 'at'), q = this.ai.nav.random(p, 1.2); return q ? [q.x, q.y, q.z] : [p.x, p.y, p.z] }
    const who = g.players.map((p) => p.entity).filter((e): e is Entity => !!e && e.alive), hero = who.length ? g.pick(who) : undefined, [lo, hi] = this.o.distance ?? [13, 24], c = hero ? hero.pos : _v.set(0, 0, 0); let best: Vector3 | null = null, top = -Infinity
    for (let i = 0; i < 14; i++) {
      const q = this.ai.nav.random(hero ? [c.x, c.y - (hero._legs?.foot ?? 0), c.z] : c, hi); if (!q) break
      const near = Math.min(...(who.length ? who.map((e) => e.dist(q)) : [Math.hypot(q.x - c.x, q.z - c.z)])), hidden = !who.some((e) => this.seen(e, q)); const s = (near < lo ? (near - lo) * 2 : 0) + (hidden ? 12 : 0) + g.rng.next() * 3; if (s > top) { top = s; best = q }
    }
    return best ? [best.x, best.y, best.z] : [c.x + lo, g.groundAt(c.x + lo, c.z), c.z]
  }
  private seen(e: Entity, q: Vector3) { _e.pos.copy(q); return this.ai.inView(e, _e as any) && this.ai.g.physics.clear([e.pos.x, e.pos.y + 1.4, e.pos.z], [q.x, q.y + 1.2, q.z]) }
}
const _v = new Vector3(), _e = { pos: new Vector3() }

/** Reads '4 bandit_m, 2 orc' or { bandit_m: 4, orc: 2 }. */
function countsOf(e: string | Record<string, number>, n: number): Record<string, number> {
  if (typeof e !== 'string') { for (const [k, v] of Object.entries(e)) if (typeof v !== 'number' || !(v >= 0)) fail(`g.waves wave ${n}: enemies.${k} should be a number.`, `Example: enemies: { ${k}: 4 }, or enemies: '4 ${k}'.`); return e }
  const out: Record<string, number> = {}; for (const part of e.split(',')) { const m = /^\s*(\d+)?\s*[x×]?\s*([\w-]+)\s*$/.exec(part); if (!m) fail(`g.waves wave ${n}: cannot read "${part.trim()}" in enemies.`, "Write a number and a name, with commas between: '4 bandit_m, 2 hunter_m'."); out[m[2]] = (out[m[2]] ?? 0) + (m[1] ? +m[1] : 1) } return out
}
const gone = (ai: Ai, w: object) => { const i = ai.coming.indexOf(w); if (i >= 0) ai.coming.splice(i, 1) }
/** A list of waves being played out. */
export class Waves {
  /** The wave that is on, counting from 1. */ n = 0
  /** True after the last one is beaten. */ done = false
  /** Those alive now. */ alive: Entity[] = []
  private todo: { name: string; group: number }[] = []; private wait = 0; private phase: 'calm' | 'coming' | 'stop' = 'calm'; private round = 0; private doors: Doors; private at: [number, number, number] | null = null; private inGroup = 0; private cleared = true; private off: () => void
  constructor(readonly ai: Ai, readonly list: WaveOptions[], readonly o: WavesOptions) {
    if (!Array.isArray(list) || !list.length) fail('g.waves() needs a list of waves.', "Example: g.waves([{ enemies: '4 bandit_m' }, { enemies: '6 bandit_m, 1 orc' }], { spawn: (name, at) => … }).")
    list.forEach((w, i) => { check(w, 'WaveOptions', `g.waves wave ${i + 1}`); countsOf(w.enemies, i + 1) })
    this.doors = new Doors(ai, o); this.wait = list[0].delay ?? 1.5; this.off = ai.g.update((dt) => this.tick(dt)); ai.coming.push(this)
  }
  /** Waves in all. Infinity for endless ones. */ get total() { return this.o.endless ? Infinity : this.list.length }
  /** Enemies of this wave that are alive or still to come. */ get left() { return this.alive.length + this.todo.length }
  /** Seconds until the next wave, while it is calm. */ get calm() { return this.phase === 'calm' ? Math.max(0, this.wait) : 0 }
  /** Sends the next wave at once. */ next() { if (this.phase === 'calm') this.wait = 0; else if (this.phase === 'coming' && this.n < this.total) this.begin() }
  /** Ends it. Those who are there stay. */ stop() { this.phase = 'stop'; this.off(); gone(this.ai, this) }
  private begin() {
    const w = this.list[this.n % this.list.length]; this.round = Math.floor(this.n / this.list.length); this.n++; this.phase = 'coming'; this.cleared = false
    const more = this.o.endless ? (this.o.endless === true ? 1.3 : this.o.endless) ** this.round : 1, bag: string[] = []; for (const [name, count] of Object.entries(countsOf(w.enemies, this.n))) for (let i = 0; i < Math.round(count * more); i++) bag.push(name)
    for (const name of this.ai.g.shuffle(bag)) this.todo.push({ name, group: w.group ?? 1 }); this.wait = 0; this.inGroup = 0; this.ai.g.emit('wave', this.n, w); if (this.o.onWave) guard('g.waves onWave', () => this.o.onWave!(this.n, w))
  }
  private tick(dt: number) {
    if (this.alive.some((e) => !e.alive)) this.alive = this.alive.filter((e) => e.alive); this.wait -= dt
    if (!this.cleared && !this.todo.length && !this.alive.length) { this.cleared = true; this.ai.g.emit('wave_clear', this.n); if (this.o.onClear) guard('g.waves onClear', () => this.o.onClear!(this.n)) } // with left: 2 the last two may fall while it is calm
    if (this.phase === 'calm') { if (this.wait <= 0) this.begin(); return }
    const w = this.list[(this.n - 1) % this.list.length]
    if (this.todo.length) { if (this.wait <= 0 && this.alive.length < (this.o.most ?? 14)) { const t = this.todo.shift()!; if (this.inGroup <= 0) { this.at = this.doors.next(); this.inGroup = t.group } this.inGroup--; this.make(t.name, this.at!); this.wait = this.inGroup > 0 ? 0.08 : w.every ?? 0.6 } return }
    const last = !this.o.endless && this.n >= this.list.length; if (last ? this.alive.length : this.alive.length > (this.o.left ?? 0)) return
    if (last) { this.done = true; this.stop(); this.ai.g.emit('waves_done'); if (this.o.onDone) guard('g.waves onDone', () => this.o.onDone!()) } else { this.phase = 'calm'; this.wait = this.list[this.n % this.list.length].delay ?? 4 }
  }
  private make(name: string, at: [number, number, number]) {
    const g = this.ai.g as any; let e: any
    if (this.o.spawn) e = sent(this.ai, () => guard(`g.waves spawn('${name}')`, () => this.o.spawn!(name, at, this.n)))
    else if (typeof g.character === 'function') { e = guard(`g.waves '${name}'`, () => g.character(name, { pos: at, hp: 30, tag: 'enemy', team: 'enemy' })); if (e) this.ai.brain(e, 'melee') } else fail('g.waves() does not know how to make an enemy.', 'Give it spawn: (name, at) => entity.')
    if (e instanceof Entity) { this.alive.push(e); if (e.maxHp <= 0) warn(`g.waves: "${name}" has no health, so it can never be beaten and the wave never ends.`, 'Give it hp: g.character(name, { pos: at, hp: 30 }).'); const t = [...this.ai.g.players].map((p) => p.entity).find((x) => x?.alive); if (t && e.brain && !e.brain.def.peaceful && e.brain.level === 'calm') { e.brain.senses.tell(t); e.brain.senses.last.copy(t.pos) } }
    else if (this.o.spawn) warn(`g.waves: spawn('${name}') gave nothing back, so the wave cannot tell when it is beaten.`, 'Return the entity: spawn: (name, at) => { const e = …; return e }.')
  }
}
/** Makes one after another, never more at once than allowed. */
export class Spawner {
  made = 0; alive: Entity[] = []; on = true; private wait = 0; private doors: Doors; private off: () => void
  constructor(readonly ai: Ai, readonly o: SpawnerOptions) { this.doors = new Doors(ai, o); this.off = ai.g.update((dt) => this.tick(dt)); ai.coming.push(this) }
  get total() { return this.o.total ?? Infinity }
  /** Pauses and goes on. */ pause(v = true) { this.on = !v }
  stop() { this.off(); gone(this.ai, this) }
  private tick(dt: number) {
    const o = this.o, g = this.ai.g; if (this.alive.some((e) => !e.alive)) this.alive = this.alive.filter((e) => e.alive)
    if (o.total !== undefined && this.made >= o.total) { if (!this.alive.length) { this.stop(); o.onDone?.() } return }
    this.wait -= dt; if (!this.on || this.wait > 0 || this.alive.length >= (o.most ?? 14) || (o.when && !o.when())) return
    if (o.near && o.at !== undefined && o.at !== 'around') { const list = (Array.isArray(o.at) && typeof o.at[0] !== 'number' ? o.at : [o.at]) as Place[]; if (!g.players.some((p) => p.entity?.alive && list.some((q) => p.entity!.dist(q) < o.near!))) return }
    this.wait = o.every ?? 3; this.made++; const e = sent(this.ai, () => guard('g.spawner spawn', () => o.spawn(this.doors.next(), this.made))); if (e instanceof Entity) this.alive.push(e)
  }
}

/** Several who move as one and stand in order. */
export class Squad {
  readonly members: Entity[]
  constructor(readonly ai: Ai, members: Entity[], public o: SquadOptions) { this.members = [...members] }
  /** Places for n around a point, facing yaw. */
  places(at: Place, yaw: number, n = this.members.length): [number, number][] {
    const p = toVec(at, new Vector3()), gap = this.o.gap ?? 1.6, f = this.o.formation ?? 'block', out: [number, number][] = [], w = Math.ceil(Math.sqrt(n * 1.6)); let list: [number, number][] = []
    for (let i = 0; i < n; i++) list.push(f === 'line' ? [i - (n - 1) / 2, 0] : f === 'column' ? [0, -i] : f === 'wedge' ? [(i % 2 ? 1 : -1) * Math.ceil(i / 2), -Math.ceil(i / 2)] : f === 'ring' ? [Math.sin(i / n * 6.2832) * n / 6.2832, Math.cos(i / n * 6.2832) * n / 6.2832] : [i % w - (Math.min(w, n - Math.floor(i / w) * w) - 1) / 2, -Math.floor(i / w)])
    const s = Math.sin(yaw), c = Math.cos(yaw); for (const [x, z] of list) out.push([p.x + (-x * c + z * s) * gap, p.z + (x * s + z * c) * gap]); list = []; return out
  }
  /** Sends all of them, each to its own place; nobody crosses the others if it can be helped. */
  goTo(at: Place, o: GoOptions = {}): Trip[] {
    const alive = this.members.filter((e) => e.alive); if (!alive.length) return []; const c = new Vector3(); for (const e of alive) c.addScaledVector(e.pos, 1 / alive.length)
    const p = toVec(at, new Vector3(), (x, z) => this.ai.g.groundAt(x, z)), yaw = Math.atan2(p.x - c.x, p.z - c.z), spots = this.places(p, yaw, alive.length), free = new Set(alive), out: Trip[] = [], slow = Math.min(...alive.map((e) => e.legs.speed))
    for (const [x, z] of spots) { let best: Entity | undefined, d = Infinity; for (const e of free) { const q = Math.hypot(e.pos.x - c.x - (x - p.x), e.pos.z - c.z - (z - p.z)); if (q < d) { d = q; best = e } } free.delete(best!); const y = this.ai.nav.floor([x, p.y, z], 2) ?? p; out.push(best!.goTo([x, y.y, z], { speed: slow, ...o })) } return out
  }
}
declare module '../game' {
  interface Game {
    /** Sends enemies in waves: g.waves([{ enemies: '4 bandit_m' }, …], { spawn: (name, at) => entity, onClear }). They appear out of the player's sight and come for them. */
    waves(list: WaveOptions[], o?: WavesOptions): Waves
    /** Makes something again and again, never more at once than most: g.spawner({ spawn: (at) => …, every: 2, most: 6 }). */
    spawner(o: SpawnerOptions): Spawner
    /** Lets several move together and stand in order: g.squad(soldiers, { formation: 'wedge' }).goTo([10, 4]). */
    squad(members: Entity[], o?: SquadOptions): Squad
  }
}
export function installWaves(g: Game, ai: Ai) {
  g.waves = (list, o = {}) => new Waves(ai, list, check(o, 'WavesOptions', 'g.waves')); g.spawner = (o) => new Spawner(ai, check(o, 'SpawnerOptions', 'g.spawner'))
  g.squad = (members, o = {}) => { if (!Array.isArray(members) || members.some((e) => !(e instanceof Entity))) fail('g.squad() needs a list of entities.', "Example: g.squad(g.all('soldier'), { formation: 'line' })."); return new Squad(ai, members, check(o, 'SquadOptions', 'g.squad')) }
}
/** Whoever is made meanwhile comes for a fight and not to frighten. */
function sent<T>(ai: Ai, make: () => T): T { const was = ai.sending; ai.sending = true; try { return make() } finally { ai.sending = was } }
