// Runs effects: starts them, follows what they follow, sends out their particles, and cleans up after them.
import { Box3, Color, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { STEP } from '../core/time'
import { check, fail, guard, pickNamed, warn, warnHere } from '../core/errors'
import { clamp, fxRng, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import type { Lamp } from '../render/renderer'
import { SPRITES } from './atlas'
import { Bits } from './bits'
import { EM, F, M, MAX_EMITTERS, MAX_ROWS, P, PH, Particles, type FxUniforms } from './particles'
import { compile, nearly, type BookInfo, type FxLayerOptions, type FxRecipeOptions, type Layer } from './recipe'
import type { Decals } from './decals'
import type { Bends } from './bend'
import type { Clear } from './clear'
import type { Ribbons, Trail } from './ribbons'
import { FALLS, Swarm, type Fall, type Throw } from './swarm'
import type { Sound } from '../audio/mixer'

export interface FxOptions {
  /** 1 is the usual size. 2 is twice as big, with more sparks and drops rather than larger ones. */
  scale?: number
  /** Another main colour. The other colours follow it. */
  color?: Tint
  /** The way it goes: the shot's direction for a muzzle flash, away from the surface for a hit. Default up. */
  dir?: Place
  /** Follow this entity (or three.js object); the place is then relative to it. */
  on?: Entity | Object3D
  /** More or fewer particles. */
  amount?: number
  /** How long a lasting effect runs. Default until stop(), or until its entity is gone. */
  seconds?: number
  /** Leans sword arcs and cuts to one side, in radians: 0.5 and then -0.5 make a combo, 1.57 cuts straight down. */
  roll?: number
  /** Keep it running. Default: only effects made to last do. */
  loop?: boolean
  /** Where the particles fly to in the end: coins to a player, energy to a sword. */
  to?: Place | Entity
  /** Another sound, or false for none. */
  sfx?: string | false
  /** Camera shake instead of its own, 0..1, or false. */
  shake?: number | false
  /** False leaves out its light. */
  light?: boolean
}

/** An effect that is running. */
export class Effect {
  /** Where it is. Write to it to move it. */
  readonly pos = new Vector3()
  /** The way it goes. */
  readonly dir = new Vector3(0, 1, 0)
  /** True until its last particle is gone. */
  alive = true
  scale = 1; amount = 1
  /** @internal */ _from?: Entity; _local?: Vector3; _tails?: Trail[]; _sound?: Sound; _on?: Entity | Object3D; _to?: any; _offset = new Vector3(); _last = new Vector3()
  _t = 0; _until = 0; _tail = 0; _stopped = false; _born = false; _loop = false; _slot = 0; _owed: number[] = []; _lamp?: Lamp; _floor = NaN; _layers: Layer[] = []; _o: FxOptions = {}; _r!: FxRecipeOptions; _turn = false; _fade = 1; _lit = 0; _lightColor = new Color(); _body?: Shape; _again = false; _beat = 0; _next = 0; _edition = 0; _start = new Vector3(); _calls = 0; _heard = -1; /** When the game asked for it, in its own time. */ _since = 0; /** Its first particles are out. */ _sent = false; /** The line of code that asked for it, if it is endless and nobody's. */ _line?: string; /** Which flame stands for it from afar. */ _dice?: number
  constructor(readonly name: string) {}
  /** Lets it end: no new particles, and what is in the air dies out. Give seconds to fade it all away in that time. */
  stop(seconds?: number) { if (this._stopped) return; this._stopped = true; this._sound?.stop(0.4); this._sound = undefined; this._until = Math.min(this._until, this._t); if (seconds !== undefined) this._fade = -Math.max(0.01, seconds) }
}
/** The size of a thing, and its bones. */
interface Shape { box: Box3; bones?: Object3D[] }

const _n = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _u = new Vector3(), _w = new Vector3(), _q = new Quaternion(), UP = new Vector3(0, 1, 0)
/** Two directions across a third. */
const across = (n: Vector3) => { _u.set(0, 0, 1); if (Math.abs(n.y) <= 0.5) _u.set(0, 1, 0); _u.addScaledVector(n, -n.dot(_u)).normalize(); _w.crossVectors(n, _u) }
/** So many times a second a particle leaves some of a swarm behind, all that are due at once. */ const OFTEN = 30
/** Is one of these layers a swarm, or what comes out of them? */
const swarms = (l: FxLayerOptions[]): boolean => l.some((o) => o.swarm !== undefined || [o.trail, o.end, o.land].some((x) => x && typeof x === 'object' && swarms([x].flat())))
const SMALL = /finger|thumb|index|middle|ring|pinky|toe|eye|jaw|_end|tongue|ik|pole/i

/** Other words people use for the same effect. */
const ALSO: Record<string, string> = { ice: 'frost', freeze_burst: 'frost', electric: 'lightning', zap: 'lightning', thunder: 'lightning', shock: 'lightning', die: 'puff', death: 'puff', poof: 'puff', smoke_puff: 'puff', dirt: 'dig', rock: 'debris', rubble: 'debris', bones: 'debris', break: 'debris', water: 'splash', blast: 'explosion', boom: 'explosion', explode: 'explosion', nova: 'explosion_magic', spell: 'magic', cast: 'magic', spark: 'sparks', star: 'stars', heart: 'hearts', coin: 'coins', gem: 'gems', spawn: 'summon', warp: 'teleport', blink: 'teleport', slash: 'hit_slash', punch: 'hit_blunt', crit: 'hit_crit', level_up: 'levelup', firework: 'fireworks', stun: 'dizzy', flame: 'fire', ember: 'embers', bubble: 'bubbles', leaf: 'leaves', ghost: 'vanish' }
export class Effects {
  readonly recipes = new Map<string, FxRecipeOptions>(); readonly live: Effect[] = []
  readonly particles: Particles; readonly bits: Bits; readonly swarm: Swarm; decals!: Decals; bends!: Bends; ribbons!: Ribbons; /** Who is seen through all of it. */ sight!: Clear
  /** Effects the game defined, until their length was checked. */ private mine = new Set<string>(); private ready = new Map<string, { layers: Layer[]; color: Color }>(); private slots: boolean[] = []; private shapes = new WeakMap<object, Shape>(); private last = 0; private owe = 0; private edition = 0; readonly books = new Map<string, BookInfo>()
  constructor(readonly g: Game, shared: FxUniforms, cap: number) {
    this.particles = new Particles(cap, shared)
    this.bits = new Bits(g, (...a) => this.scatter(...a)); this.swarm = new Swarm(g.render.gpu, shared, this.particles.tab, () => g.render.quality.swarm, (e) => this.shapeOf(e).box)
  }
  /** Multiplies how many particles there are. */
  get plenty() { return { low: 0.45, medium: 0.7, high: 1, ultra: 1.2 }[this.g.render.quality.name] ?? 1 }
  /** The same for swarms: a gaming PC shows more of them than a laptop, a phone a third. */
  get many() { return clamp(Math.sqrt(this.g.render.quality.swarm / 60000), 0.3, 1.7) }
  /** Does the card move swarms just now? Asked since one was first wanted: what goes on takes its layers anew when that changes. */ private card = false; private wanted = false
  get cartoon() { return /^(toon|candy|clay|retro|blueprint)$/.test(this.g.render.lookName) }
  /** Looks where blood would be out of place. */
  get gentle() { return /^(storybook|candy|clay|diorama|dream|toon)$/.test(this.g.render.lookName) }

  define(name: string, r: FxRecipeOptions, own = false) {
    if (typeof name !== 'string' || !name) fail('g.fx.define() needs a name first.', "Example: g.fx.define('goo', { layers: [{ sprite: 'puff', count: 10, speed: 3, color: 'lime' }] }).")
    if (!own) { check(r, 'FxRecipeOptions', `g.fx.define('${name}')`); if (!Array.isArray(r?.layers) || !r.layers.length) fail(`g.fx.define('${name}') has no layers.`, "Give at least one: { layers: [{ sprite: 'puff', count: 10, size: [0.3, 1], speed: 3 }] }."); if (r.wet) pickNamed(Object.fromEntries(this.recipes), r.wet[0], 'effect', `g.fx.define('${name}') wet`, 'All of them: ./geco docs fx.') }
    if (own) this.mine.delete(name); else this.mine.add(name)
    this.recipes.set(name, r); for (const k of [...this.ready.keys()]) if (k.startsWith(name + '|')) this.ready.delete(k)
    if (!own) this.make(name, null) // find mistakes now, not when it is first used
  }
  /** The layers of an effect in a colour, made once. */
  private make(name: string, color: Color | null) {
    const r = this.recipes.get(name)!, cartoon = this.cartoon, toon = !!r.toon && cartoon, card = swarms(toon ? r.toon! : r.layers) && (this.wanted = true) && this.swarm.ready, hex = color ? color.getHexString().replace(/(.)./g, '$1') : ''
    const key = `${name}|${cartoon ? 't' : ''}${card ? 'c' : ''}|${hex}`; let x = this.ready.get(key)
    if (!x) {
      // Endless new colours would fill the table: then everything in the air goes, and the table is filled afresh by what still runs.
      if (this.particles.rows > MAX_ROWS - 80) { this.particles.clear(); this.particles.rows = 0; this.particles.sheds.length = 0; this.swarm.clear(); this.ready.clear(); this.edition++ }
      const main = toColor(r.color ?? '#ffffff', new Color()), parts = this.particles
      const layers = (toon ? r.toon! : r.layers).map((o, i) => compile(o, main, color, { addRow: (v, m) => parts.addRow(v, m), flipbook: (n) => this.books.get(n), flipbooks: () => [...new Set([...this.books.keys(), ...(this.g.tool.catalog?.flipbook ?? [])])], cartoon, card }, `effect "${name}" layer ${i + 1}`))
      const link = (l: Layer) => { for (const [k, subs] of [[M.trail, l.trail], [M.end, l.end], [M.land, l.land]] as const) if (subs) { subs.forEach(link); const n = parts.sheds.push({ rate: subs[0].swarm ? Math.min(OFTEN, subs[0].rate) : (subs[0].o.rate ?? 12) * this.plenty, fn: (px, py, pz, vx, vy, vz, em, scale) => { for (const s of subs) this.scatter(s, px, py, pz, vx, vy, vz, em, scale, k !== M.trail) } }); for (const row of l.rows) parts.motion[row * PH + k] = n } }
      layers.forEach(link); this.ready.set(key, x = { layers, color: color ?? main })
    }
    return x
  }

  private styled(e: Effect) { const x = this.make(e.name, e._o.color !== undefined ? toColor(e._o.color, new Color()) : null); e._layers = x.layers; e._edition = this.edition; return x }

  private readonly falls: { f: Fall; name: string; color: Color | null; edition: number }[] = []
  /** Has the card let a swarm fall around everybody who looks: rain, snow, leaves. Nothing if it cannot, or not yet. */
  fall(name: string, o: Omit<Fall, 'L'>, color: Color | null = null): Fall | undefined { const { layers } = this.make(name, color); if (!layers[0].swarm) return; const f = { ...o, L: layers[0], n: o.n * Math.max(0.5, this.many) }; this.swarm.fall(f); this.falls.push({ f, name, color, edition: this.edition }); return f }
  /** It stops falling. */
  dry(f: Fall) { this.swarm.stop(f); const i = this.falls.findIndex((x) => x.f === f); if (i >= 0) this.falls.splice(i, 1) }
  /** Starts an effect. Nothing here may touch the rules of the game, so it only takes notes; the rest happens before the next drawing. */
  play(name: string, at: Place | Entity, o: FxOptions = {}): Effect {
    if (!this.recipes.has(name) && Object.hasOwn(ALSO, name)) name = ALSO[name]
    if (!this.recipes.has(name) && Object.hasOwn(SPRITES, name)) { const by = [...this.recipes].filter(([k, r]) => k[0] !== '_' && r.layers.some((l) => l.sprite === name)).map(([k]) => k); fail(`g.fx: "${name}" is a picture for effects of your own, not an effect.`, `${by.length ? `Effects made with it: ${by.slice(0, 6).join(', ')}. ` : ''}Or your own: g.fx.define('my_${name}', { layers: [{ sprite: '${name}', count: 12 }] }).`) }
    const r = this.recipes.get(name) ?? pickNamed(Object.fromEntries(this.recipes), name, 'effect', 'g.fx', 'All of them: ./geco docs fx. Your own: g.fx.define(name, { layers }).'); check(o, 'FxOptions', `g.fx('${name}')`)
    if (at === undefined || at === null) fail(`g.fx('${name}') was not told where.`, `Example: g.fx('${name}', enemy.pos) or g.fx('${name}', [0, 1, 5]).`)
    if (name === 'blood' && this.gentle && o.color === undefined) name = 'hit'
    // Under water nothing raises dust. Deeper down than somebody stands it may: there the surface is too far to be stirred.
    if (r.wet && !o.on) { const p = at instanceof Entity ? at.place : toVec(at as Place, _a, (x, z) => this.g.groundAt(x, z), `g.fx('${name}')`), top = this.waterAt(p); if (top > p.y + 0.04 && top < p.y + 1.3) return this.play(r.wet[0], [p.x, top, p.z], { ...o, color: undefined, scale: (o.scale ?? 1) * r.wet[1] }) }
    const e = new Effect(name), g = this.g; e._since = g.time; const usual = this.recipes.get(name)!.dir; if (usual) e.dir.fromArray(usual).normalize(); e._r = r; e._o = o; e.scale = o.scale ?? 1; e.amount = o.amount ?? 1; e._loop = o.loop ?? (!!r.loop && o.seconds === undefined)
    if (at instanceof Entity && (!o.on || o.on === at)) {
      e._from = at; e.pos.copy(at.place); if (usual && !o.dir) e.dir.applyQuaternion(at.quat); if (r.follow || r.loop || o.on) e._on = at
    } else if (o.on) {
      if (!(o.on instanceof Entity) && !(o.on as any).isObject3D) fail(`g.fx('${name}'): "on" must be an entity.`, `Example: const torch = g.prop('torch', { pos: [2, 0] }); g.fx('${name}', [0, 1.2, 0], { on: torch }).`)
      e._on = o.on; toVec(at as Place, e._offset, undefined, `g.fx('${name}')`); e._turn = true; if (o.on instanceof Entity) e.pos.copy(o.on.place).add(e._offset); else o.on.getWorldPosition(e.pos)
    } else toVec(at as Place, e.pos, (x, z) => g.groundAt(x, z), `g.fx('${name}')`)
    if (r.h && !(at instanceof Entity)) { e.pos.y += r.h * e.scale; e._offset.y += r.h * e.scale }
    if (o.dir) { toVec(o.dir, e.dir, undefined, `g.fx('${name}') dir`); if (e.dir.lengthSq() < 1e-8) e.dir.set(0, 1, 0); else e.dir.normalize() }
    // With an entity to follow, a direction is given as seen from it, and turns with it.
    if (e._on && (o.on && o.on !== at ? o.dir || usual : usual && !o.dir)) e._local = o.on && o.on !== at && o.dir ? e.dir.clone() : new Vector3().fromArray(usual!).normalize()
    if (o.to) e._to = o.to instanceof Entity ? o.to : toVec(o.to as Place).clone()
    e._last.copy(e.pos); e._until = e._loop ? Infinity : o.seconds ?? r.seconds ?? 0.5
    if (!e._loop && o.seconds === undefined && r.seconds === undefined && this.mine.has(name) && r.layers.every((l) => l.rate !== undefined)) { this.mine.delete(name); warn(`g.fx('${name}') ends after half a second: all its layers have a rate, and nothing says how long.`, `g.fx.define('${name}', { loop: true, … }) runs until stop(), seconds: 3 that long.`) }
    if (this.live.length > 400) { const old = this.live.find((x) => !x._loop || x._stopped); if (old) this.end(old); else warn('More than 400 lasting effects are running.', 'Keep what g.fx() returns and call stop() on it, or give seconds.') }
    const twin = e._loop || o.on || o.to || o.dir ? undefined : this.twin(e); if (twin) return twin
    this.live.push(e); if (e._loop && o.loop === undefined && !e._on) this.forgotten(e); return e
  }
  /** One line of the game that starts something endless again and again and never stops it: all of them burn on, where nobody may see it, until the game is slow. */
  private forgotten(e: Effect) {
    const { stack = '' } = new Error(), line = e._line = stack.split('\n').filter((l) => /:\d+:\d+/.test(l))[3] ?? ''; if (!line) return; const all = this.live.filter((x) => x._line === line && x.name === e.name && !x._stopped), times = new Set(all.map((x) => Math.round(x._since * 4))).size
    if (times === 11) warnHere(`g.fx('${e.name}') runs until it is stopped, and the same line has started it ${times} times: all of them are still running.`, `Keep what it returns and stop it: const f = g.fx('${e.name}', at), later f.stop(). Or give it an end: { seconds: 3 }, or somebody to go with: { on: enemy }. If all of them are to stay: { loop: true }.`)
  }
  /** The same effect at the same place while the last one still runs would only pile up: that one goes on instead. A few short ones, such as blows, may overlap. */
  private twin(e: Effect): Effect | undefined {
    let last: Effect | undefined, n = 0; const r = 0.35 * Math.max(0.6, e.scale)
    for (const x of this.live) if (x.name === e.name && !x._loop && !x._stopped && x.scale === e.scale && x.amount === e.amount && x._o.seconds === e._o.seconds && x._o.color === e._o.color && x._from === e._from && !x._o.dir && !x._o.to && !x._o.on && (e._from || x._start.distanceToSquared(e.pos) < r * r)) { n++; last = x }
    e._start.copy(e.pos); if (!last) return; const life = last._until + (last._tail || 0.5); if (life > 1.2 ? last._t > life * 0.5 : n < 3) return
    if (last._heard !== last._t && ++last._calls === 15) /* counted once a picture, however many steps lie between two */ warn(`g.fx('${e.name}') was started ${last._calls} times at the same place while it was still running.`, 'Call it on the change, not on every step. One that should last: const fire = g.fx(name, at, { loop: true }), later fire.stop().'); last._heard = last._t; return last
  }

  /** The eye that is nearest: in a divided picture everybody has one. */
  eye(p: Vector3): Vector3 { const { rigs } = this.g.render; let best = rigs[0].three.position; for (const r of rigs) if (r.three.position.distanceToSquared(p) < best.distanceToSquared(p)) best = r.three.position; return best }

  /** How big a thing is, measured once. */
  shapeOf(e: Entity): Shape {
    let s = this.shapes.get(e); if (s) return s
    const x = e as any, own = e._alone(), ob = own ?? e._ob, box = new Box3(), bones: Object3D[] = []
    if (typeof x.height === 'number' && x.height > 0) { const r = typeof x.radius === 'number' ? x.radius : 0.4; box.set(_a.set(-r, 0, -r), _b.set(r, x.height, r)) }
    else { box.setFromObject(ob); if (!own && !box.isEmpty()) box.translate(_a.copy(ob.position).negate()); if (box.isEmpty()) box.set(_a.set(-0.3, 0, -0.3), _b.set(0.3, 1, 0.3)); if (own) { box.min.multiply(e.scale); box.max.multiply(e.scale) } }
    ob.traverse((o) => { const k = o as SkinnedMesh; if (k.isSkinnedMesh && !bones.length) bones.push(...k.skeleton.bones.filter((b) => !SMALL.test(b.name))) })
    this.shapes.set(e, s = { box, bones: bones.length ? bones : undefined }); return s
  }
  /** Height of the ground just under a place, without disturbing the simulation. */
  floorAt(p: Vector3, up = 0.6): number {
    const t = this.g.terrainHeight?.(p.x, p.z), ph = this.g.physics; let y = t !== undefined && t <= p.y + 1.5 ? t : NaN
    if (!ph.dirty) { const h = ph.ground(p.x, p.z, p.y + up); if (h && !(h.y < y)) y = h.y; else if (!h && Number.isNaN(y)) y = -1e5 }
    return y
  }

  private begin(e: Effect) {
    // Measuring a thing makes three.js objects, and their ids use up random numbers, so it must not happen in a step.
    if (e._from) { const s = e._body = this.shapeOf(e._from), w = e._r.where, y = s.box.min.y + (s.box.max.y - s.box.min.y) * (w === 'feet' ? 0 : w === 'head' ? 1.08 : 0.5); e._offset.set(0, y, 0); e.pos.y += y; e._last.copy(e.pos) } else if (e._on instanceof Entity) e._body = this.shapeOf(e._on)
    const g = this.g, r = e._r, x = this.styled(e)
    e._born = true; e._lightColor.copy(x.color); e._owed = x.layers.map((l) => l.rate < 4 || l.o.even ? 1 : fxRng.next())
    const tail = (l: Layer): number => l.delay[1] + (l.o.decal ? 0.5 : l.life[1] * 1.6) + Math.max(0, ...[l.end, l.trail, l.land].flatMap((x) => x ? x.map(tail) : [])); e._tail = Math.max(0.1, ...x.layers.map(tail)) * Math.max(1, e.scale ** 0.3)
    if (e._on || e._to || x.layers.some((l) => l.o.orbit || l.o.stick)) { let i = 1; const most = MAX_EMITTERS - FALLS; while (i < most && this.slots[i]) i++; if (i < most) { this.slots[i] = true; e._slot = i; const m = this.particles.em, k = i * EM; m.fill(0, k, k + EM); m[k + 3] = 1; m[k + 4] = e.pos.x; m[k + 5] = e.pos.y; m[k + 6] = e.pos.z; m[k + 11] = e.dir.x; m[k + 12] = e.dir.y; m[k + 13] = e.dir.z } }
    if (e._loop && !x.layers.some((l) => l.rate)) e._next = e._beat = Math.max(0.3, ...x.layers.map((l) => l.o.decal ? 0 : l.delay[1] + l.life[1])) // a burst that is kept going comes again and again
    // A blow lands on the side of a body that the camera sees, not inside it.
    if (e._from && !e._on && r.where !== 'feet' && r.where !== 'head') { const b = e._body!.box, wide = Math.min(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5; _a.copy(this.eye(e.pos)).sub(e.pos); _a.y *= 0.4; const l = _a.length(); if (l > wide * 2) e.pos.addScaledVector(_a, wide * 0.95 / l); e._last.copy(e.pos) }
    for (const l of x.layers) if (l.o.tail) (e._tails ??= []).push(this.ribbons.trail(() => e.pos, { kind: l.o.tail, width: l.big * e.scale, seconds: l.life[1], power: l.powers[0] || undefined, color: l.colors[0] }))
    e._floor = this.floorAt(e.pos); const away = this.eye(e.pos).distanceTo(e.pos)
    const li = r.light; if (li && e._o.light !== false) { const l = e._lamp = g.light({ pos: [e.pos.x, e.pos.y + (li.h ?? 0.4) * e.scale, e.pos.z], color: e._o.color ?? li.color ?? r.color ?? '#ffffff', power: 0, range: (li.range ?? 8) * e.scale ** 0.6, flicker: e._loop ? 0.5 : 0 }); l._level = 1; l._looks = true; e._lit = (li.power ?? 2) * Math.min(3, e.scale ** 0.8) }
    const shake = e._o.shake === false ? 0 : e._o.shake ?? (r.shake || 0) * Math.min(1.6, e.scale ** 0.5); if (shake) this.shake(shake, e.pos)
    const sound = e._o.sfx === false ? undefined : e._o.sfx ?? r.sfx; if (sound && (away < 90 || this.goes(sound, e) /* somebody may come near */)) this.sound(sound, e)
    if (r.bend) { this.bends.add(e.pos, r.bend * e.scale, 0.42 * e.scale ** 0.3); this.swarm.blast(e.pos, 1.8 * r.bend * e.scale) }
  }
  /** Lines of rushing air around the edge of the view. */
  streaks(dt: number, amount: number) {
    const cam = this.g.camera.three, L = this.make('_rush', null).layers[0], R = fxRng; this.owe += dt * 170 * amount * this.plenty; const e = cam.matrixWorld.elements
    for (; this.owe > 1; this.owe--) {
      const a = R.next() * 6.283, r = R.range(2.6, 6.5), z = R.range(9, 20), x = Math.cos(a) * r * 1.3, y = Math.sin(a) * r; _a.set(e[12] + e[0] * x + e[4] * y - e[8] * z, e[13] + e[1] * x + e[5] * y - e[9] * z, e[14] + e[2] * x + e[6] * y - e[10] * z)
      this.put(L, _a, _b.set(e[8], e[9], e[10]).multiplyScalar(46), 1, 0.3, -1e5, 0, 0, UP)
    }
  }
  /** Shakes the cameras that are close enough to feel it. */
  shake(amount: number, at?: Vector3) { for (const rig of this.g.render.rigs) { const d = at ? rig.three.position.distanceTo(at) - Math.min(20, rig.focus) : 0, k = clamp(1 - Math.max(0, d) / (18 + amount * 40)); if (k > 0) rig.shake(amount * k * k) } }
  /** The sound of flames, water or wind goes on for as long as the effect does. */
  private goes(name: string, e: Effect) { return (e._loop || e._until > 2) && /^(fire|river|wind|rain|hum|bubbles)/.test(name) }
  private sound(name: string, e: Effect) { const goes = this.goes(name, e), s = guard(`g.fx('${e.name}') sound`, () => this.g.sfx?.(name, { at: e._on instanceof Entity ? e._on : e.pos.clone(), ...(goes ? { loop: true, fade: 0.4 } : name === 'fire' ? { loop: false } : {}) })); if (e._loop || goes) e._sound = s }

  private end(e: Effect) { const i = this.live.indexOf(e); if (i >= 0) this.live.splice(i, 1); e.alive = false; if (e._slot) { this.slots[e._slot] = false; this.swarm.gone(e._slot) } e._lamp?.remove(); e._tails?.forEach((t) => t.stop()); e._sound?.stop(0.2) }

  /** Lets lasting effects burn for a while unseen, so a scene opens on a fire and not on a spark. */
  warmUp() { const rest = this.live.filter((e) => !e._loop); if (rest.length === this.live.length) return; const loops = this.live.filter((e) => e._loop); this.live.length = 0; this.live.push(...loops); for (let i = 0; i < 60; i++) this.advance(0.05); this.live.push(...rest) }

  /** Seconds of game time since the last frame: slow motion, pauses and tools all just work. */
  private clockwork() { const now = this.g.clock.time + this.g.alpha * STEP, dt = now - this.last; this.last = now; return dt < 0 ? 0 : Math.min(dt, 0.1) }

  frame(real: number, freeze: boolean) { return this.advance(Math.max(this.clockwork(), freeze ? real * 0.35 : 0)) }
  private advance(dt: number) {
    const g = this.g, em = this.particles.em, { swarm } = this, day = 1 - 0.45 * smooth(0.6, 1, GLOBALS.gWhite.value) // in the sun a flash lights up less of what is round it, or people and ground turn white together
    const card = this.wanted && swarm.ready; if (card !== this.card) { this.card = card; this.edition++ } swarm.frame(dt)
    for (const x of this.falls) if (x.edition !== this.edition) { const { layers: [L] } = this.make(x.name, x.color); x.edition = this.edition; if (L.swarm && L !== x.f.L) { x.f.L = L; swarm.stop(x.f, true) } }
    for (let n = 0; n < this.live.length; n++) {
      const e = this.live[n]; if (!e._born) this.begin(e); else if (e._edition !== this.edition) this.styled(e)
      const on = e._on, k = e._slot * EM
      if (on) {
        const ob = on instanceof Entity ? on._ob : on, gone = on instanceof Entity ? !on.alive && !on.tags.has('corpse') : !on.parent && !(on as any).isScene
        if (gone) { e._on = undefined; e.stop() }
        else if (on instanceof Entity && !on.parent) { _a.copy(e._offset); if (e._turn) { _a.applyQuaternion(ob.quaternion) } e.pos.copy(ob.position).add(_a) }
        else { ob.updateWorldMatrix(true, false); if (e._turn) e.pos.copy(e._offset).applyMatrix4(ob.matrixWorld); else e.pos.setFromMatrixPosition(ob.matrixWorld).add(e._offset) }
        if (e._local && !gone) e.dir.copy(e._local).applyQuaternion(ob.getWorldQuaternion(_q))
      }
      if (e._slot) {
        em[k] = e.pos.x - e._last.x; em[k + 1] = e.pos.y - e._last.y; em[k + 2] = e.pos.z - e._last.z; em[k + 4] = e.pos.x; em[k + 5] = e.pos.y; em[k + 6] = e.pos.z; em[k + 11] = e.dir.x; em[k + 12] = e.dir.y; em[k + 13] = e.dir.z
        if (e._to) { const t = e._to instanceof Entity ? e._to : null; if (!t) _a.copy(e._to); else _a.copy(t.drawnAt); if (t) { const b = this.shapeOf(t).box; _a.y += (b.min.y + b.max.y) * 0.5 } em[k + 7] = 1; em[k + 8] = _a.x; em[k + 9] = _a.y; em[k + 10] = _a.z }
      }
      if (e._fade < 0) { em[k + 3] = e._slot ? Math.max(0, em[k + 3] + dt / e._fade) : 1; if (em[k + 3] <= 0) { this.particles.drop(e._slot) /* whoever gets the place next would show them again */; this.end(e); n--; continue } }
      const from = e._t, first = !e._sent /* time may stand still when it begins, and then this comes by in every picture */; e._sent = true; e._t += dt
      if (e._sound?.playing && !(on instanceof Entity) && e.pos.distanceToSquared(e._last) > 1e-4) e._sound.set({ at: e.pos })
      if (on || e._loop) { if (Number.isNaN(e._floor) || e.pos.distanceToSquared(e._last) > 1e-4) e._floor = this.floorAt(e.pos) } else if (Number.isNaN(e._floor)) e._floor = this.floorAt(e.pos)
      const far = this.eye(e.pos).distanceTo(e.pos), thin = far > 200 ? 0.15 : far > 100 ? 0.35 : far > 50 ? 0.65 : 1, plenty = this.plenty * e.amount * thin, many = this.many * e.amount * thin
      for (let i = 0; i < e._layers.length; i++) {
        const L = e._layers[i]; if (L.o.tail) { if (e._stopped) e._tails?.forEach((t) => t.stop()); continue } const one = !!(L.o.decal || L.o.beam), times = one || L.count <= 2 ? 1 : plenty
        if (L.swarm) { // the card gets one order for all of them
          if ((first || e._again) && L.count) this.hurl(L, e, Math.max(1, L.count * many)); if (first && L.rate && e._r.warm) this.hurl(L, e, L.rate * many * (L.life[0] + L.life[1]) / 2, 0, true)
          if (L.rate && !e._stopped && from < e._until) { const w = Math.max(0, dt - Math.max(0, from + dt - e._until)), c = e._owed[i] + L.rate * w * many; e._owed[i] = c % 1; if (c >= 1) this.hurl(L, e, Math.floor(c), w) } continue
        }
        if ((first || e._again) && L.count) { if (one) this.single(e, L); else { const c = L.count * times, whole = Math.max(1, Math.floor(c) + (fxRng.next() < c % 1 ? 1 : 0)); for (let j = 0; j < whole; j++) this.spawn(L, e, j / whole, 1, 0) } }
        if (first && L.rate && e._r.warm && !one) for (let j = Math.ceil(L.rate * (L.o.even ? 1 : plenty) * (L.life[0] + L.life[1]) / 2) - 1; j > 0; j--) this.spawn(L, e, fxRng.next(), 1, L.o.even ? j / L.rate : fxRng.next() * L.life[0])
        if (L.rate && !e._stopped && from < e._until) {
          const w = Math.max(0, dt - Math.max(0, from + dt - e._until)); e._owed[i] += L.rate * w * (one || L.o.even ? 1 : plenty)
          const c = Math.floor(e._owed[i]); if (c > 0) { e._owed[i] -= c; if (one) this.single(e, L); else for (let j = 0; j < c; j++) { const f = (j + fxRng.next()) / c; this.spawn(L, e, fxRng.next(), f, (1 - f) * w) } }
        }
      }
      e._again = false; if (e._loop && !e._stopped && e._beat > 0 && (e._next -= dt) <= 0) { e._next = e._beat; e._again = true }
      if (e._lamp) {
        const l = e._lamp, r = e._r.light || {}, lasts = e._until > 0.5; l.pos.set(e.pos.x, e.pos.y + (r.h ?? 0.4) * e.scale, e.pos.z)
        if (!e._stopped && (e._loop || lasts && e._t < e._until)) l.power = e._lit * day * Math.min(1, e._t * 5)
        else {
          if (e._stopped) e._lit = Math.max(0, e._lit - dt * e._lit * 5 - dt * 0.2)
          const t = lasts ? Math.max(0, e._t - e._until) : e._t; l.power = e._lit * day * Math.max(0, 1 - t / ((r.seconds ?? 0.3) * e.scale ** 0.3)) ** 2 * clamp(0.15 + far / 3.5) /* a blast at arm's length must not turn the picture white */; if (l.power <= 0.001) { l.remove(); e._lamp = undefined }
        }
      }
      e._last.copy(e.pos); if (e._sound && e._t > e._until) { e._sound.stop(0.6); e._sound = undefined }
      if ((e._stopped || !e._loop) && e._t > e._until + e._tail) { this.end(e); n-- }
    }
    this.particles.step(dt); const w = GLOBALS.gWind.value; this.bits.step(dt, w.x * w.z * 2.4, w.y * w.z * 2.4, em, EM)
    for (let i = 1; i < MAX_EMITTERS; i++) if (this.slots[i]) { const k = i * EM; if (this.wanted) swarm.tell(i, em, k); em[k] = em[k + 1] = em[k + 2] = 0 }
    return dt
  }

  /** Marks and beams: at most a few, never thinned out. */
  private single(e: Effect, L: Layer) { if (L.o.decal) this.mark(e, L); else { const s = e.scale, b = this.ribbons.beam(e.pos.clone().addScaledVector(e.dir, (L.h || 10) * s), e.pos.clone(), { kind: L.o.beam, color: L.colors[0], width: L.big * s, power: L.powers[0], seconds: fxRng.range(L.life[0], L.life[1]) }); b._age = -L.delay[0] } }
  private mark(e: Effect, L: Layer) {
    const o = L.o, y = Number.isNaN(e._floor) ? e.pos.y : e._floor, s = e.scale * (1 + (fxRng.next() - 0.5) * L.vary); if (e.pos.y - y > 2.5 * e.scale + 0.5) return
    this.decals.grow(o.decal!, _a.set(e.pos.x, y, e.pos.z), { sizes: L.sizes, alphas: L.alphas, powers: L.powers, scale: s, seconds: fxRng.range(L.life[0], L.life[1]), delay: L.delay[0], color: L.colors[Math.floor(fxRng.next() * L.colors.length)], rot: L.level ? Math.atan2(e.dir.x, e.dir.z) : fxRng.range(L.rot[0], L.rot[1]), glow: o.power !== undefined, on: (o.stick ?? 0) > 0.5 ? e._on : undefined, spin: L.spin[1], hot: e._lightColor })
  }

  /** Has the card send out so many bits of a layer. wide: seconds over which they are spread. */
  private hurl(L: Layer, e: Effect, n: number, wide = 0, warm = false) {
    const s = e.scale, box = L.o.shape === 'body' ? e._body?.box : undefined, ground = Number.isNaN(e._floor) ? -1e5 : e._floor, water = this.waterAt(e.pos), wet = water > ground, t: Throw = { L, n, from: wide ? e._last : e.pos, to: e.pos, dir: e.dir, scale: s, floor: wet ? water : ground, wet, em: e._slot, wide, warm }
    if (box) { const low = box.min.y - e._offset.y; t.from = _c.copy(t.from); t.to = _d.copy(t.to); t.from.y += low; t.to.y += low; t.r = Math.min(box.max.x - box.min.x, box.max.z - box.min.z) * 0.5 / s; t.h = (box.max.y - box.min.y) / s } this.swarm.throw(t)
  }
  /** Throws some of a swarm at once, for whoever does so in picture after picture, as wheels do: without an effect of its own each time. Says whether the card could; if not, show something simpler. */
  toss(name: string, n: number, at: Vector3, o: { dir?: Vector3; vel?: Vector3; color?: Color; scale?: number; /** Height of the ground. */ floor?: number } = {}): boolean {
    const { layers: [L] } = this.make(name, o.color ?? null); if (!L.swarm) return false; this.swarm.throw({ L, n: Math.max(1, n * this.many), from: at, to: at, dir: o.dir ?? UP, vel: o.vel, scale: o.scale ?? 1, floor: o.floor ?? -1e5 }); return true
  }
  /** The height of water just above or below a place, or nothing. */
  private waterAt(p: Vector3) { const y = this.g.water?.height(p.x, p.z) ?? NaN; return Math.abs(p.y - y) < 3 ? y : -Infinity }
  /** Sends out one particle of a layer. turn is 0..1 around the shape, along 0..1 from the last place to this one, early the seconds it has already lived. */
  private spawn(L: Layer, e: Effect, turn: number, along: number, early: number) {
    const R = fxRng, o = L.o, s = e.scale, r = L.r * s; _a.lerpVectors(e._last, e.pos, along); _d.set(0, 0, 0)
    const dir = e.dir, a = o.even ? (o.rate ? early * (o.orbit ?? 0) : turn * 6.28318) : turn * 6.28318 + R.next() * (o.count && o.shape === 'ring' ? 0.4 : 6.28318)
    switch (o.shape) {
      case 'shell': case undefined: case 'ball': if (r > 0) { const z = R.next() * 2 - 1, q = Math.sqrt(1 - z * z), b = R.next() * 6.28318, k = r * (o.shape === 'shell' ? 1 : Math.cbrt(R.next())); _d.set(Math.cos(b) * q * k, z * k, Math.sin(b) * q * k) } break
      case 'disc': case 'ring': across(dir); { const k = r * (o.shape === 'ring' ? 1 : Math.sqrt(R.next())); _d.addScaledVector(_u, Math.cos(a) * k).addScaledVector(_w, Math.sin(a) * k) } break
      case 'line': _d.addScaledVector(dir, R.next() * L.h * s); break
      case 'box': _d.set(R.range(-r, r), R.next() * L.h * s, R.range(-r, r)); break
      case 'body': {
        const b = e._body; if (!b) { _d.set(R.range(-0.35, 0.35) * s, R.range(0, 0.8) * s, R.range(-0.35, 0.35) * s); break }
        if (b.bones) { const bone = R.pick(b.bones), up = bone.parent && (bone.parent as any).isBone ? bone.parent : bone; bone.getWorldPosition(_b).lerp(_c.setFromMatrixPosition(up.matrixWorld), R.next()); _d.copy(_b).sub(_a); _d.x += R.range(-0.1, 0.1); _d.y += R.range(-0.08, 0.08); _d.z += R.range(-0.1, 0.1) }
        else { const m = b.box.min, x = b.box.max, dx = x.x - m.x, dy = x.y - m.y, dz = x.z - m.z, pick = R.next() * (dy * dz + dx * dz + dx * dy), side = pick < dy * dz ? 0 : pick < dy * dz + dx * dz ? 1 : 2; _d.set(R.range(m.x, x.x), R.range(m.y, x.y), R.range(m.z, x.z)); _d.setComponent(side, R.next() < 0.5 ? m.getComponent(side) : x.getComponent(side)); const whose = e._on instanceof Entity ? e._on : e._from; if (whose) _d.applyQuaternion(whose._ob.quaternion).add(whose._ob.position).sub(_a) }
      }
    }
    if (o.h && o.shape !== 'line' && o.shape !== 'box') _d.y += L.h * s
    // Rings and discs on open ground follow its height.
    let floor = Number.isNaN(e._floor) ? e.pos.y : e._floor; const land = this.g.terrainHeight
    if (land && dir.y > 0.7 && (o.shape === 'ring' || o.shape === 'disc') && Math.abs(floor - land(e.pos.x, e.pos.z)) < 0.3) { const y = land(_a.x + _d.x, _a.z + _d.z); _d.y += y - floor; floor = y }
    const speed = R.range(L.speed[0], L.speed[1]) * (((o.drag ?? 0) >= 1.5 || o.mesh === undefined && !o.gravity) ? s : s ** 0.6), spread = o.spread ?? (o.go === 'dir' || o.go === 'up' ? 0.5 : 0)
    let life = R.range(L.life[0], L.life[1]) * s ** 0.3
    switch (o.go ?? 'out') {
      case 'out': case 'any': { if (r > 0 && _d.lengthSq() > 1e-8 && o.go !== 'any') _b.copy(_d).normalize(); else { const z = R.next() * 2 - 1, q = Math.sqrt(1 - z * z), b = R.next() * 6.28318; _b.set(Math.cos(b) * q, z, Math.sin(b) * q) } if (_b.y < 0 && _a.y + _d.y - floor < 0.5 * s) _b.y *= -0.7; break }
      case 'in': _b.copy(_d).negate(); if (_b.lengthSq() > 1e-8) _b.normalize(); break
      case 'flat': if (r > 0 && (o.shape === 'ring' || o.shape === 'disc') && _d.lengthSq() > 1e-8) _b.copy(_d).addScaledVector(dir, -dir.dot(_d)).normalize(); else { across(dir); _b.set(0, 0, 0).addScaledVector(_u, Math.cos(a)).addScaledVector(_w, Math.sin(a)) } if (spread) _b.addScaledVector(dir, R.next() * Math.tan(Math.min(1.4, spread))).normalize(); break
      default: { const m = o.go === 'up' ? UP : dir; across(m); const c = Math.cos(spread / 2), z = c + (1 - c) * R.next(), q = Math.sqrt(1 - z * z), b = R.next() * 6.28318; _b.copy(m).multiplyScalar(z).addScaledVector(_u, Math.cos(b) * q).addScaledVector(_w, Math.sin(b) * q) }
    }
    const v = o.go === 'in' ? _d.length() / life : speed; _b.multiplyScalar(v); _b.y += R.range(L.lift[0], L.lift[1]) * s ** 0.6
    // What was in the air before the effect began has already travelled.
    if (early > 0.1) { const k = o.drag ? (1 - Math.exp(-o.drag * early)) / o.drag : early; _d.addScaledVector(_b, k); _d.y -= 0.5 * (o.gravity ?? 0) * k * k }
    _a.add(_d); this.put(L, _a, _b, s, life, floor, R.range(L.delay[0], L.delay[1]) - early, e._slot, dir, undefined, e._o.roll)
  }
  private put(L: Layer, p: Vector3, v: Vector3, scale: number, life: number, floor: number, delay: number, em: number, dir: Vector3, row?: number, roll?: number) {
    const R = fxRng, size = scale * (1 - L.vary + 2 * L.vary * R.next())
    if (L.o.mesh) { this.bits.add(L, p.x, p.y, p.z, v.x, v.y, v.z, size * L.sizes[0], life, floor, delay, em); return }
    const k = this.particles.add(); if (k < 0) return; let gain = 1; const near = L.o.near ?? 0
    // A burst behind a body is sent out behind it, as whoever is nearest sees it; and a flash right before an eye must not blind it.
    if (near) { const eye = this.eye(p), far = eye.distanceTo(p), full = nearly(L.big * size); if (near < 0) p = _n.copy(p).sub(eye).setLength(far - near).add(eye); else if (far < full) gain = smooth(full * 0.3, full, far) }
    const d = this.particles.d, spin = R.range(L.spin[0], L.spin[1]) * (typeof L.o.spin === 'number' && R.next() < 0.5 ? -1 : 1), n = L.level ? roll ? _w.copy(UP).applyAxisAngle(dir, roll) : UP : dir
    d[k] = p.x; d[k + 1] = p.y; d[k + 2] = p.z; d[k + F.vx] = v.x; d[k + F.vy] = v.y; d[k + F.vz] = v.z; d[k + F.nx] = n.x; d[k + F.ny] = n.y; d[k + F.nz] = n.z; d[k + F.age] = -delay; d[k + F.life] = life; d[k + F.size] = size
    d[k + F.rot] = L.level ? R.range(L.rot[0], L.rot[1]) + this.heading(n, dir) : roll !== undefined && L.o.sprite === 'cut' ? roll + R.range(-0.12, 0.12) : R.range(L.rot[0], L.rot[1]); d[k + F.spin] = spin; d[k + F.seed] = R.next(); d[k + F.floor] = floor; d[k + F.gain] = gain; d[k + F.row] = row ?? L.rows[Math.floor(R.next() * L.rows.length)]; d[k + F.em] = em; d[k + F.r] = L.big * size * 0.3
  }
  /** The turn that makes a flat picture on a surface point along a direction. Matches the shader. */
  private heading(n: Vector3, dir: Vector3) { _u.set(0, Math.abs(n.y) > 0.5 ? 0 : 1, Math.abs(n.y) > 0.5 ? 1 : 0); _u.addScaledVector(n, -n.dot(_u)).normalize(); _c.crossVectors(n, _u); return Math.atan2(dir.dot(_c), dir.dot(_u)) }
  /** Particles left behind by other particles. They are as much bigger than usual as those were, and a burst has one colour in all its layers. */
  private scatter(L: Layer, x: number, y: number, z: number, vx: number, vy: number, vz: number, em: number, scale: number, many: boolean) {
    const R = fxRng, o = L.o, floor = this.floorAt(_c.set(x, y, z), 1)
    if (o.decal) {
      if (floor > -1e4) this.decals.grow(o.decal, _a.set(x, floor, z), {
        sizes: L.sizes, alphas: L.alphas, powers: L.powers, scale: scale * (1 + (R.next() - 0.5) * 2 * L.vary), seconds: R.range(L.life[0], L.life[1]), delay: 0,
        color: L.colors[Math.floor(R.next() * L.colors.length)], rot: R.next() * 6.283, glow: o.power !== undefined, spin: 0,
      })
      return
    }
    const n = L.swarm ? many ? Math.max(1, L.count * this.many) : Math.max(1, Math.round(L.rate * this.many / OFTEN)) : many ? Math.max(1, Math.round(L.count * (L.count > 2 ? this.plenty : 1))) : 1, one = many && L.rows.length > 1 ? L.rows[Math.floor(Math.abs(x * 12.99 + y * 78.23 + z * 37.72) * 43.76 % 1 * L.rows.length)] : undefined, fast = many ? scale : 1, keep = many ? 0.15 : 0.2
    if (L.swarm) { const at = _a.set(x, y, z); return this.swarm.throw({ L, n, from: at, to: at, dir: UP, vel: _b.set(vx, vy, vz).multiplyScalar(keep), scale, floor: Number.isNaN(floor) ? -1e5 : floor, row: one }) }
    for (let i = 0; i < n; i++) {
      const q = R.next() * 2 - 1, w = Math.sqrt(1 - q * q), b = R.next() * 6.28318, r = L.r * scale * (o.shape === 'shell' ? 1 : Math.cbrt(R.next()))
      _b.set(Math.cos(b) * w, q, Math.sin(b) * w); _a.set(x, y, z).addScaledVector(_b, r); if (o.go === 'up') { _b.y = Math.abs(q) + 1; _b.normalize() }
      _b.multiplyScalar(R.range(L.speed[0], L.speed[1]) * fast); _b.x += vx * keep; _b.y += vy * keep + R.range(L.lift[0], L.lift[1]) * fast; _b.z += vz * keep
      this.put(L, _a, _b, scale, R.range(L.life[0], L.life[1]) * scale ** 0.3, Number.isNaN(floor) ? -1e5 : floor, R.range(L.delay[0], L.delay[1]), em, UP, one)
    }
  }
  clear() { for (const e of this.live) { e.alive = false; e._lamp?.remove(); e._sound?.stop(0.1) } this.live.length = 0; this.slots.length = 0; this.particles.clear(); this.bits.clear(); this.swarm.clear(); this.last = 0 }
}

