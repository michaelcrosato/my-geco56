// The sky and everything it does to a scene: sun, moon, clouds, air, light and weather.
import { ClampToEdgeWrapping, Color, Vector3, type Texture } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail, pickNamed, warn } from '../core/errors'
import type { AssetMeta } from '../core/assets'
import { angleTo, clamp, lerp, Rng, smooth, TAU, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS, PICTURES } from '../gpu/globals'
import type { Eye } from '../render/eyes'
import { Bakery, BAKES, skyUniforms, type CloudLook } from './sky/bake'
import { Heavens, type PlanetOptions } from './sky/heavens'
import { indoorMood, LAMP, pictureMood, readPicture, SPACE, STAR } from './sky/modes'
import { blend, luminance, moodAt, moonAt, moonlit, sunAt, weathered, WEATHER, type Mood, type RGB, type Weather, type WeatherName } from './sky/palette'
import { Deep, spaceLook, type HoleOptions, type SpaceLook, type SpaceName, type SpaceOptions, type StarOptions } from './sky/space'
import { WeatherView, type Mote } from './sky/weather'
export type { HoleOptions, Mote, PlanetOptions, SpaceName, SpaceOptions, StarOptions, WeatherName }

const TIMES = { dawn: 5.9, morning: 8.5, noon: 12.3, afternoon: 15, golden: 17.6, sunset: 18.5, dusk: 19.4, night: 22, midnight: 0 }
export type SkyTime = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'golden' | 'sunset' | 'dusk' | 'night' | 'midnight'
export interface SkyOptions {
  /** An hour from 0 to 24, or a name. Default 'afternoon'. */
  time?: SkyTime | number
  /** Default 'fair': sun and some big clouds. */
  weather?: 'clear' | 'fair' | 'cloudy' | 'overcast' | 'fog' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'dust' | 'ash'
  /** Snow that lies on everything whatever falls, as in winter: 0 to 1. Default: what the weather brings. */
  snowed?: number
  /** How strong the weather is: 0 is a fair day, 1 (default) the full thing. */
  amount?: number
  /** How much of the sky clouds cover, 0 to 1. The weather decides unless you do. */
  clouds?: number
  /** Thickness of the air: 0 is crystal clear, 1 normal, 2 hazy, 5 thick fog. */
  haze?: number
  /** Wind strength: 0 still, 1 a breeze, 2 strong, 3 a gale. The weather decides unless you do. */
  wind?: number
  /** Direction the wind blows towards, in radians. */
  windYaw?: number
  /** Minutes one day takes. The sun then moves by itself; read g.sky.now.hour. */
  cycle?: number
  /** Direction the sun (or moon) stands in, in radians; 0 is along +Z. Default: a side that suits a view along +Z. */
  sunYaw?: number
  /** Colours the whole sky, for other worlds. */
  tint?: Tint
  /** Average colour of the ground, which light picks up on its way back up. g.world sets it. */
  ground?: Tint
  /** Small things drifting in the air around the camera. */
  motes?: Mote | Mote[] | false
  /** How many motes, 1 is normal. */
  moteAmount?: number
  /** Another colour for the motes. */
  moteColor?: Tint
  /** How many stars at night, 1 is normal. */
  stars?: number
  /** How full the moon is, 0 to 1, or false for no moon. */
  moon?: number | false
  /** Other worlds in the sky. */
  planets?: PlanetOptions[]
  /** Metres up to which the sun throws shadows. By itself 50 to 260, as the device affords; a game seen from the air wants more: 600. */
  shadows?: number
  /** Outer space instead of air: true, a ready-made sky by name, or { gas, density, dust, star, hole, belt … }. */
  space?: boolean | SpaceName | SpaceOptions
  /** A panorama of your own, twice as wide as high, from the game's assets folder: sky, light and haze come from it. Its middle is along +Z. With space: true it is a sky without air. */
  picture?: string
  /** A room or a table under a soft lamp instead of a sky. Give the colour of the walls: light for a studio, dark to leave the light to your lamps. */
  indoor?: boolean | Tint
  /** A photographed sky from the library, for its light and view: ./geco find --kind hdri */
  hdri?: string
}
/** What the sky is like at this moment. The same on every machine, so rules may use it. */
export interface SkyNow {
  /** 0 to 24. */ hour: number
  /** 0 in daylight, 1 at night. */ dark: number
  weather: WeatherName
  /** How hard it rains or snows, 0 to 1. */ rain: number; snow: number
  /** 1 is a breeze, 3 a gale; and the direction it blows towards, in radians. */ wind: number; windYaw: number
  /** How wet and how snow-covered the ground is, 0 to 1. */ wet: number; white: number
}
interface Picture { name: string; light: Texture; back: Texture; meta: AssetMeta; mood: Mood }
/** Everything that moves smoothly from one sky to the next. */
interface State { w: Weather; haze: number; turn: number; yaw: number; tint: RGB; tinted: number; ground: RGB; stars: number; moon: number; full: number; space: number; room: number; wall: RGB; picture: number }

type Clouds = CloudLook & { /** Where the wind had carried them when they were painted. */ at: Vector3; fade: number; ready: boolean; /** Painted coarsely, for the first moments of a game. */ draft?: boolean }
const _v = new Vector3(), _w = new Vector3(), _c = new Color(), UP = new Vector3(0, 1, 0), GRASS: RGB = [0.115, 0.15, 0.06]
/** What is there instead of the open sky. */
const PLACES = ['space', 'indoor', 'hdri', 'picture'] as const
/** @internal What stays of a sky when something else is asked of it: another weather brings its own clouds and wind, unless they are given again. */
export const kept = (was: SkyOptions, o: SkyOptions): SkyOptions => { const old = { ...was }; if (o.weather && o.weather !== old.weather) { delete old.clouds; delete old.wind; delete old.amount } return old }
/** What may change at once without a new sky: the sky that is there only looks and blows a little different. */
const SOFT = new Set(['time', 'cycle', 'haze', 'tint', 'ground', 'wind', 'windYaw', 'sunYaw', 'stars', 'moon', 'shadows']), alike = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
/** A sky nobody has asked for yet. */
const FAIR: SkyNow = { hour: 15, dark: 0, weather: 'fair', rain: 0, snow: 0, wind: 1, windYaw: 0.93, wet: 0, white: 0 }
const set = (x: { value: Vector3 }, c: RGB) => x.value.set(c[0], c[1], c[2]), each = (f: (i: number) => number): RGB => [f(0), f(1), f(2)], rgb = (t: Tint): RGB => { toColor(t, _c); return [_c.r, _c.g, _c.b] }

export class Sky {
  /** Hour, darkness, wind and what is falling. Rules may read it. */
  readonly now: SkyNow = { ...FAIR }
  /** Direction towards the sun, also when it is below the horizon, and towards the moon. */
  readonly sun = new Vector3(); readonly moon = new Vector3()
  /** @internal */ live = false
  // What was asked for, the two states it moves between, and the one in force.
  private o: SkyOptions = {}; private a!: State; private b!: State; private s!: State; private t = 1; private dur = 0; private cycle = 0; /** On its way to another hour. It goes on by itself, so that the weather may change while night falls. */ private way?: { from: number; to: number; t: number; dur: number }
  private rng = new Rng('bolts'); private nextBolt = 0; private picture?: Picture
  // What draws it.
  private u = skyUniforms(); private bakery!: Bakery; private heavens!: Heavens; private deep = new Deep(); private look?: SpaceLook; private readonly star = STAR.clone(); private view: WeatherView; private quality = ''; private mood!: Mood; private key = new Vector3()
  private shown?: Clouds; private coming?: Clouds; private slot = 0; private offset = new Vector3(); private shade = -1; private spaced = false
  private paintedHour = -99; private paintedLook = ''; private lightAge = 0; private stale = false; private lum = 1; private lumNext = 1; private lumLit = 1; private widest = 0
  /** Nothing is painted before the first frame, so a sky that is replaced while the scene is being built costs nothing. */
  private fresh = false
  constructor(readonly g: Game) { this.view = new WeatherView(g) }

  // ---- what games call ----
  /** @internal What g.world gave because it belongs to the land rather than the sky: the skies that follow in the scene keep it. */ land: SkyOptions = {}
  /** @internal Starts over with a new sky, at once. */
  start(o: SkyOptions) {
    this.throws(o)
    const { g, now } = this; this.ready(); this.o = o; this.live = true
    this.rng.seed(`${g.seed}/sky`); this.offset.set(this.rng.range(-40, 40), 0, this.rng.range(-40, 40)); this.nextBolt = 2.5
    this.way = undefined; now.hour = this.hour(o.time ?? 15, 'g.sky'); this.cycle = o.cycle ?? 0; this.a = this.b = this.s = this.read(o, now.hour); this.t = 1; this.dur = 0
    now.wet = this.s.w.wet; now.white = this.s.w.cover; this.settle()
    g.scene.add(this.heavens.root); this.extras(o, true)
    this.shown = this.coming = undefined; this.shade = -1; this.spaced = false; this.widest = 0; this.fresh = true; g.emit('weather', now.weather, 0)
  }
  /** @internal The same sky a moment later, or one a little hazier: it goes on as it is. Some games have a clock of their own and set the hour with every step, and must not pay for a new sky each time. all: those are all of its options, not only what changes. */
  goesOn(o: SkyOptions, all: boolean): boolean {
    const { now, o: old } = this, h = o.time === undefined ? now.hour : this.hour(o.time, 'g.sky'), d = Math.abs(h - now.hour); if (!this.live || this.fresh || Math.min(d, 24 - d) > 0.3 || all && (this.t < 1 || this.way)) return false
    const other = [...new Set([...Object.keys(o), ...(all ? Object.keys(old) : [])])].filter((k) => k !== 'time' && !alike((o as any)[k], (old as any)[k])); if (other.some((k) => !SOFT.has(k))) return false
    this.throws(o); this.o = all ? o : { ...old, ...o }; this.cycle = this.o.cycle ?? 0; if (o.time !== undefined) { now.hour = h; this.way = undefined }
    if (other.length || o.time !== undefined && this.o.sunYaw !== undefined) { // also in the middle of a change of the weather, which goes on
      const b = this.read(this.o, h); for (const x of [this.a, this.s] as any[]) { for (const k of ['haze', 'turn', 'yaw', 'tint', 'tinted', 'ground', 'stars', 'moon', 'full'] as const) x[k] = b[k]; if (other.includes('wind')) x.w.wind = b.w.wind }
      this.b = b; if (this.t === 1) this.s = this.a = b; this.paintedHour = -99
    }
    this.settle(); return true
  }
  /** Says so when skies are started one after the other, as they are by a game that asks for other weather with every step. */
  /** @internal */ often() { const { tick } = this.g.clock, gap = tick - this.since; if (!gap) return; this.since = tick; if (gap < 0 || gap > 3) this.begun = 0; if (++this.begun === 20) warn('A new sky is started again and again, with every step: that is slow, and clouds, motes and lightning never get anywhere.', "Say once where it should go, and how many seconds that takes: g.sky.set({ weather: 'storm' }, 20). A whole day by itself: g.sky({ cycle: 12 }).") } private since = -9; private begun = 0
  private throws(o: SkyOptions) { if (o.shadows !== undefined) this.g.render.reach = Math.max(0, o.shadows) }
  /** Changes the sky smoothly over some seconds. Give only what changes: g.sky.set({ weather: 'storm' }, 20). */
  set(o: SkyOptions, seconds = 0) {
    check(o, 'SkyOptions', 'g.sky.set'); if (typeof seconds !== 'number' || !(seconds >= 0)) fail(`g.sky.set() was given ${seconds} as its time.`, "Pass seconds second: g.sky.set({ weather: 'rain' }, 8).")
    if (!this.live) this.start(this.land); this.throws(o); if (!seconds && this.goesOn(o, false)) return
    const old = kept(this.o, o), { now } = this, way = o.time === undefined ? this.way : undefined; delete old.time
    const more = this.t === 1 || Object.keys(o).some((k) => k !== 'time' && k !== 'cycle') || PLACES.some((k) => old[k] !== undefined) // the hour alone leaves everything else its pace
    if (['time', 'weather', ...PLACES].some((k) => (o as any)[k] !== undefined)) for (const k of PLACES) if (o[k] === undefined) delete old[k]
    if (!seconds) { this.often(); this.start({ ...old, ...o, time: o.time ?? now.hour }); this.way = way; return }
    if (o.space !== undefined) this.spaced = false
    this.o = { ...old, ...o }; if (o.cycle !== undefined) this.cycle = o.cycle
    if (o.time !== undefined) { let to = now.hour + ((this.hour(o.time, 'g.sky.set') - now.hour) % 24 + 24) % 24; if (to - now.hour > 21) to -= 24; this.way = { from: now.hour, to, t: 0, dur: seconds } } // forwards in time, except for small steps back
    const b = this.b = this.read(this.o, this.way?.to ?? now.hour + (this.cycle ? seconds / 60 / this.cycle * 24 : 0)); if (more) { this.a = structuredClone(this.s); this.t = 0; this.dur = seconds }
    for (const k of ['turn', 'yaw'] as const) this.a[k] = b[k] - angleTo(this.a[k], b[k]) // sun and wind turn the short way
    if (['motes', 'moteAmount', 'moteColor', 'planets', 'space'].some((k) => (o as any)[k] !== undefined)) this.extras(this.o)
    if (o.weather) this.g.emit('weather', this.now.weather, seconds)
  }
  /** @internal Somebody else had the picture for a while: sets all that follows from this moment once more. */ again() { if (this.live) this.paint() }
  /** @internal All that has been asked of it. */ get saying(): SkyOptions { return this.live ? this.o : this.land }
  /** @internal */ rooms: SkyOptions[] = []; private before: SkyOptions = {}
  /** @internal A place with a roof makes a room of the sky for as long as it stands. Gives back what ends it: then what was there before comes back, unless the game has asked for something else since. */
  room(air: Tint) {
    if (!this.rooms.length) this.before = this.live ? this.o : this.land; const mine = { ...this.land, indoor: air }; this.rooms.push(mine); this.stop(); this.start(mine)
    return () => { this.rooms = this.rooms.filter((r) => r !== mine); if (this.o === mine && this.live) { this.stop(); this.start(this.rooms.at(-1) ?? this.before) } }
  }
  /** Lightning strikes: at a place, or somewhere in the distance. */
  strike(at?: Place) {
    const { g } = this, near = g.players?.[0]?.entity?.pos ?? new Vector3() /* the same for everybody who plays online: games let it hurt */, a = this.rng.range(0, 6.283), d = this.rng.range(140, 420), p = new Vector3(near.x + Math.sin(a) * d, 0, near.z + Math.cos(a) * d)
    if (at) toVec(at, p, (x, z) => g.groundAt(x, z), 'g.sky.strike'); else p.y = g.terrainHeight?.(p.x, p.z) ?? near.y
    g.emit('lightning', p); this.view.strike(p, at ? 170 : 240)
    const far = p.distanceTo(g.player?.entity?.pos ?? near); g.after(Math.min(4, far / 200), () => { try { (g as any).sfx?.('thunder', { volume: clamp(1.2 - far / 600, 0.3, 1) }) } catch { /* a build without that sound */ } })
  }

  // ---- reading options ----
  private hour(t: SkyTime | number, where: string) { return typeof t === 'number' ? ((t % 24) + 24) % 24 : pickNamed(TIMES as Record<string, number>, t, 'time', where) }
  private read(o: SkyOptions, hour: number): State {
    const name = this.now.weather = o.weather ?? 'fair', full: Weather = pickNamed(WEATHER, name, 'weather', 'g.sky'), w = o.amount !== undefined && name !== 'fair' ? blend<Weather>(WEATHER.fair, full, clamp(o.amount)) : { ...full }
    if (o.clouds !== undefined) { w.clouds = clamp(o.clouds); if (w.clouds < 0.05) w.high = 0; if (w.grey < 0.3) w.shade = w.clouds > 0.05 && w.clouds < 0.95 ? 0.6 : 0 }
    if (o.wind !== undefined) w.wind = Math.max(0, o.wind); if (o.snowed) w.cover = Math.max(w.cover, clamp(o.snowed))
    let turn = 0; if (o.sunYaw !== undefined) { hour = (hour + 24) % 24; (moonlit(hour) ? moonAt : sunAt)(hour, 0, _v); turn = o.sunYaw - Math.atan2(_v.x, _v.z) }
    if (o.hdri) {
      this.g.assets.need('hdri', o.hdri, 'g.sky hdri'); this.picture = this.pictures.get(o.hdri) ?? fail(`g.sky(): "${o.hdri}" is not a sky by itself.`, `Use "${o.hdri.split('/')[0]}".`)
      const d = this.picture.meta.sunDir as RGB; turn = (o.sunYaw ?? (d[1] < 0.35 ? 0.9 : 2.2)) - Math.atan2(d[0], d[2]) // a low sun ahead to the left, a high one behind to the left
    }
    const room = o.indoor !== undefined && o.indoor !== false, airless = !!o.space && !!o.picture
    if (o.picture) {
      if (!this.g.assets.has('texture', o.picture) && !this.g.assets.has('hdri', o.picture)) fail(`g.sky picture: there is no picture "${o.picture}" in this game.`, `Put ${o.picture}.jpg, a panorama twice as wide as high, into the game's assets folder. Library skies: g.sky({ hdri: 'env_forest' }).`)
      const t = this.g.assets.texture(o.picture, 'g.sky picture'); this.picture = this.pictures.get('own:' + o.picture); if (!this.picture) { const meta = readPicture(t) as any; this.pictures.set('own:' + o.picture, this.picture = { name: o.picture, light: t, back: t, meta, mood: pictureMood(meta) }) }
      const d = this.picture.meta.sunDir as RGB; turn = o.sunYaw !== undefined ? o.sunYaw - Math.atan2(d[0], d[2]) : -Math.PI / 2; if (airless) { w.clouds = w.high = 0; w.wind = 0 }
    }
    this.look = o.space ? spaceLook(o.space, o.tint, this.g.seed) : undefined
    if (this.look) { const s = this.look.star, y = s?.yaw ?? o.sunYaw ?? Math.atan2(STAR.x, STAR.z), p = s?.pitch ?? Math.asin(STAR.y); this.star.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); if (!airless) turn = 0; else this.look = { ...this.look, star: undefined, hole: undefined, belt: false } }
    return {
      w, turn, yaw: o.windYaw ?? FAIR.windYaw, haze: airless ? 0 : Math.max(0, o.haze ?? 1), tint: o.tint !== undefined ? rgb(o.tint) : [1, 1, 1], tinted: o.tint !== undefined ? 1 : 0, ground: o.ground !== undefined ? rgb(o.ground) : GRASS, stars: o.stars ?? 1,
      moon: o.moon === false ? 0 : 1, full: typeof o.moon === 'number' ? clamp(o.moon) : 0.86, space: o.space && !airless ? 1 : 0, room: room ? 1 : 0, wall: room && o.indoor !== true ? rgb(o.indoor as Tint) : [0.36, 0.33, 0.3], picture: o.hdri || o.picture ? 1 : 0,
    }
  }
  private extras(o: SkyOptions, now = false) {
    const kinds = o.motes ? Array.isArray(o.motes) ? o.motes : [o.motes] : [], color = o.moteColor !== undefined ? toColor(o.moteColor, new Color()) : null
    this.view.motes(kinds.map((kind) => ({ kind, amount: (o.moteAmount ?? 1) * 0.6, color })), now)
    for (const p of o.planets ?? []) check(p, 'PlanetOptions', 'g.sky planets'); this.heavens.planets(o.planets ?? [])
    const L = o.space ? this.look : undefined, q = this.g.render.quality.name; this.deep.set(L, this.heavens.quad, { sun: this.star, noise: () => this.bakery.volume, space: this.u.tSpace, size: this.heavens.stars.material.uniforms.uSize, steps: q === 'low' ? 48 : q === 'medium' ? 72 : 110, weak: q === 'low' }); if (L) this.heavens.root.add(this.deep.root)
  }
  /** @internal Photographed skies in this file, decoded before the first scene. */
  readonly pictures = new Map<string, Picture>()
  /** @internal */ async decode() {
    const A = this.g.assets
    for (const name of A.names('hdri')) {
      const meta = A.meta('hdri', name)!; if (name.endsWith('/backdrop') || !meta.hdr) continue
      const light = await A.decodeTexture('hdri', name), back = meta.backdrop ? await A.decodeTexture('hdri', meta.backdrop) : light; for (const t of [light, back]) t.wrapT = ClampToEdgeWrapping
      this.pictures.set(name, { name, light, back, meta, mood: pictureMood(meta as any) })
    }
  }

  // ---- rules: the same steps on every machine ----
  /** @internal */ tick(dt: number) {
    if (!this.live) return; const n = this.now
    const { way } = this; if (way) { way.t = Math.min(1, way.t + dt / way.dur); n.hour = (lerp(way.from, way.to, smooth(0, 1, way.t)) + 24) % 24; if (way.t === 1) this.way = undefined } else if (this.cycle > 0) n.hour = (n.hour + dt / 60 / this.cycle * 24) % 24
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.dur); this.s = this.t < 1 ? this.mix(this.a, this.b, smooth(0, 1, this.t)) : this.b }
    const w = this.s.w, go = (a: number, b: number, up: number, down: number) => a < b ? Math.min(b, a + dt / up) : Math.max(b, a - dt / down)
    n.wet = go(n.wet, w.wet, 14, 50); n.white = go(n.white, w.cover, 45, 60); this.settle()
    if (w.bolts > 0.5 && (this.nextBolt -= dt * w.bolts / 9) <= 0) { this.nextBolt = this.rng.range(2, 11); this.strike() }
  }
  private settle() {
    const n = this.now, h = n.hour, w = this.s.w, out = this.open
    n.dark = clamp(Math.max(h < 12 ? 1 - smooth(4.7, 6.4, h) : smooth(18.4, 20.2, h), w.dark * 0.7) * out); n.rain = w.rain * out; n.snow = w.snow * out; n.wind = w.wind * out; n.windYaw = this.s.yaw
  }
  /** How much of a real sky there is: 0 in space and in rooms. */
  private get open() { return (1 - this.s.space) * (1 - this.s.room) }
  private mix(a: State, b: State, t: number): State {
    const o: any = {}; for (const k in a) { const x: any = (a as any)[k], y: any = (b as any)[k]; o[k] = typeof x === 'number' ? lerp(x, y, t) : Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], t)) : blend(x, y, t) }
    for (const f of ['rain', 'snow', 'ash', 'bolts'] as const) o.w[f] = lerp(a.w[f], b.w[f], b.w[f] > a.w[f] ? smooth(0.4, 1, t) : smooth(0, 0.65, t)) // rain waits for its clouds
    if (!a.tinted) o.tint = b.tint; else if (!b.tinted) o.tint = a.tint; if (!a.room) o.wall = b.wall; else if (!b.room) o.wall = a.wall; return o
  }

  /** @internal What falls on open ground now, worked out in steps, where 1 is a sunny noon: how much comes straight from sun or moon and how much from all of the sky, the way to that light, and how far the air lets one see (1 clear, 0.4 in a blizzard). */
  falls(to: Vector3): { direct: number; round: number; clear: number } {
    if (!this.live) { sunAt(15, 0, to); return { direct: 0.45, round: 0.55, clear: 1 } }
    const s = this.s, w = s.w, h = this.now.hour, night = h < 12 ? 1 - smooth(4.7, 6.4, h) : smooth(18.4, 20.2, h), moon = moonlit(h)
    let direct = moon ? 0.09 * night * s.moon * (0.25 + 0.75 * Math.min(1, s.full / 0.86)) * w.sun : 0.45 * smooth(5.6, 6.6, h) * (1 - smooth(18.3, 19.1, h)) * w.sun, round = 0.55 * (1 - night) * (1 - 0.5 * w.dark) + 0.06 * night
    if (s.picture) { const p = this.picture ? Math.min(1, this.picture.mood.power / 3) : 1; direct = lerp(direct, 0.45 * p, s.picture); round = lerp(round, 0.55, s.picture) }
    if (s.space) { direct = lerp(direct, 0.7, s.space); round = lerp(round, 0.03, s.space) }
    if (s.room) { const k = clamp(luminance(s.wall) / 0.3, 0, 1.2); direct = lerp(direct, 0.5 * k, s.room); round = lerp(round, 0.4 * k, s.room) }
    if (s.room > 0.5) to.copy(LAMP); else if (s.space > 0.5) to.copy(this.star); else if (s.picture > 0.5 && this.picture) to.fromArray(this.picture.meta.sunDir as RGB).applyAxisAngle(UP, s.turn); else (moon ? moonAt : sunAt)(h, s.turn, to)
    if (to.y < 0.34 && s.space < 0.5) { to.y = Math.max(0.14, lerp(to.y, 0.34, 0.45)); to.normalize() } // as it is drawn: a low sun stands a little higher than it is
    return { direct, round, clear: 1 / (1 + Math.max(0, w.haze * s.haze - 1.5) * 0.1 * this.open) }
  }

  // ---- looks ----
  /** @internal Makes the parts that paint fit the current quality. */
  ready(early = false) {
    const { g } = this, q = g.render.quality.name; if (q === this.quality) return
    this.bakery?.dispose(); this.heavens?.dispose(); this.quality = q; this.shown = this.coming = undefined; this.spaced = false; this.shade = -1; this.u.tCloudA.value = this.u.tCloudB.value = null
    this.bakery = new Bakery(g.render.pipeline, g.render.software ? BAKES.sketch : BAKES[q] ?? BAKES.high, this.u, (shaders, run) => g.render.soon(shaders, run)); this.heavens = new Heavens(this.u, () => this.bakery.volume, q === 'low' ? 1400 : 2800); if (early) this.bakery.early()
  }
  /** @internal How far one sees in the land below it: 0 as in a small one, 1 over eight kilometres. */ vast = 0
  /** @internal Paints everything once more: the graphics card is another one. */ renew() { this.quality = '' }
  /** @internal The picture of an eye comes next. */ next(eye: Eye) { this.view.look(eye); this.deep.viewed(eye) }
  /** @internal */ frame(dt: number) {
    if (!this.live) return; const { g, s, now, u } = this, r = g.render, G = GLOBALS, out = this.open
    // Under a lamp the scene may be a table top: follow how far the camera has ever been from what it looks at.
    this.widest = Math.max(this.widest, ...r.rigs.map((x) => x.focus)); r.size = s.room > 0.5 ? clamp(this.widest / 9, 0.06, 1) : 1; G.gFogMix.value.y = r.rigs[0].three.far * 0.96
    if (r.quality.name !== this.quality) { this.heavens.root.removeFromParent(); this.ready(); g.scene.add(this.heavens.root); this.extras(this.o, true); this.fresh = true }
    const all = this.fresh, moving = all || this.t < 1 || this.paintedLook !== r.lookName || Math.abs(now.hour - this.paintedHour) > 0.002; this.fresh = false
    if (all) r.pipeline.cut(); if (moving) this.paint()
    if (all && out > 0 && !this.spaced) this.bakery.dusk()
    set(u.uHi, this.mood.hi); set(u.uLo, this.mood.lo); this.clouds(dt, all)
    u.uAir.value.set(this.mood.glowP, this.shown ? out * (1 - s.picture) : 0, 1.1 * Math.sqrt(this.mood.fog * Math.max(0.2, s.haze)), this.mood.night * (1 - s.picture))
    if (moving || this.coming) { this.bakery.paintAir(); PICTURES.airMap.value = this.bakery.air }
    this.light(dt, all, moving)

    const x = Math.sin(now.windYaw), z = Math.cos(now.windYaw), k = s.w.wind * out; G.gWind.value.set(x, z, k, 0.7 + 0.35 * k)
    this.offset.x += x * k * dt * 0.012; this.offset.z += z * k * dt * 0.012; G.gCloudShift.value.x -= x * Math.min(2, k) * dt * 0.016; G.gCloudShift.value.y -= z * Math.min(2, k) * dt * 0.016
    const roofs = out > 0.5 && (r.quality.ao || now.wet + now.white + now.rain + now.snow > 0.02); G.gShade.value.y = roofs && r.quality.ao ? 0.72 : 0
    this.view.frame(dt, { rain: now.rain, snow: now.snow, ash: s.w.ash * out, dust: s.w.dust * out, mist: smooth(4, 12, s.w.haze) * 0.7 * out }, roofs)
    r.pipeline.air.murk.set(0.03 * smooth(4, 10, s.w.haze) * out, 0.16) // fog drifts in banks
    if (this.look) for (const x of r.rigs) if (x.three.far === 1200) { x.three.far = 6000; x.three.near = 0.25; x.three.updateProjectionMatrix() } // nothing hides what is far away
    this.deep.frame(dt, r.eyes.own, Math.max(s.space, s.picture))
    G.gCover.value.set(now.white * out, now.wet * out, s.w.shade * (1 - smooth(0.6, 1, this.mood.night)) * out, 0.0042)
    const f = this.view.flash; if (f > 0) { r.ambient *= 1 + f * 4; u.uAir.value.x += f * 0.6; u.uHi.value.multiplyScalar(1 + f * 2.5); u.uLo.value.multiplyScalar(1 + f * 2.5) } // lightning lights the clouds from inside
  }
  /** Colours of this moment, and everything that follows from them. */
  private paint() {
    const { u, g, s, sun, moon, key } = this, r = g.render, h = this.now.hour, look = r.look, G = GLOBALS, out = 1 - s.room, seen = 1 - s.picture; this.paintedHour = h; this.paintedLook = r.lookName
    const clear = moodAt(h), tint = s.tinted ? s.tint : look.sky ? rgb(look.sky[0]) : null, k = s.tinted || (look.sky?.[1] ?? 0); let m = weathered(clear, s.w, k ? tint : null); if (k > 0 && k < 1) m = blend<Mood>(weathered(clear, s.w, null), m, k)
    if (s.picture && this.picture) m = blend(m, this.picture.mood, s.picture); if (s.space) m = blend(m, this.look ? { ...SPACE, light: this.look.light.toArray() as RGB, glow: (this.look.star?.color ?? this.look.light).toArray() as RGB, glowP: this.look.star ? 0.12 : SPACE.glowP } : SPACE, s.space); if (s.room) m = blend(m, indoorMood(s.wall), s.room); this.mood = m; r.pipeline.room = s.room

    // Where the light comes from.
    sunAt(h, s.turn, sun); moonAt(h, s.turn, moon); if (s.space) sun.lerp(this.star, s.space).normalize()
    key.copy(moonlit(h) && !s.room && !s.space ? moon : sun); if (s.picture && this.picture) key.lerp(_v.fromArray(this.picture.meta.sunDir).applyAxisAngle(UP, s.turn), s.picture).normalize(); if (s.room) key.lerp(LAMP, s.room).normalize()
    // Sun and moon hand over while neither shines. A low sun lights the land from a little higher than it stands, so shadows do not run away.
    const swap = Math.min(1, Math.min(Math.abs(h - 4.7), Math.abs(h - 19.8)) / 0.3), dir = _v.copy(key); if (dir.y < 0.34 && !s.space) { dir.y = Math.max(0.14, lerp(dir.y, 0.34, 0.45)); dir.normalize() }
    r.sun.position.copy(dir); r.sun.color.setRGB(...m.light); r.sunPower = m.power * lerp(swap, 1, Math.max(s.space, s.room, s.picture)); G.gSoft.value.y = lerp(0.045, 0.16, Math.max(s.w.grey * this.open, s.room * 0.45, s.picture * (this.picture?.meta.sunSoft ?? 0)))

    set(u.uZen, m.zen); set(u.uMidA, m.midA); set(u.uMidS, m.midS); set(u.uHorA, m.horA); set(u.uHorS, m.horS); set(u.uGlow, m.glow); set(u.uLight, m.light); set(u.uLit, m.lit); set(u.uLitA, m.litA)
    u.uSun.value.copy(sun); u.uKey.value.copy(key); u.uMode.value.set(s.space, s.picture, s.room, s.turn)
    const up = each((i) => m.zen[i] * 0.4 + (m.midA[i] + m.midS[i]) * 0.2 + (m.horA[i] + m.horS[i]) * 0.1), down = r.sunPower * Math.max(0, dir.y) / Math.PI; this.lum = Math.max(1e-3, luminance(up))
    set(u.uGround, each((i) => lerp(lerp(s.ground[i], s.wall[i] * 0.45, s.room) * (m.light[i] * down + up[i]), [0.02, 0.026, 0.042][i], s.space))) // the land gives back what falls on it

    // Haze: thin air is blue, thick air has the colour of the sky behind it. The land may set the height it lies at in gFog.z.
    const thick = m.fog * s.haze * (look.air ?? 1), near = smooth(1.5, 6, thick); const thin = 1 / (1 + 3.4 * this.vast) /* over kilometres the usual air would hide all that makes one want to go there */; G.gFog.value.x = 0.0012 * thick * thin; G.gFog.value.y = lerp(0.008, 0.0021, Math.min(1, this.vast * 2)); G.gFogMix.value.z = 0.0036 * m.mist * s.haze * (look.air ?? 1) * thin * thin; G.gFogNear.value.set(lerp(0.52, 1, near), lerp(0.76, 1, near), 1)
    set(G.gFogColor, each((i) => m.horA[i] * 0.62 + m.horS[i] * 0.38)); set(G.gFogSun, m.horS); r.pipeline.dust = lerp(0.0009, 0.007, s.room) * (1 - s.space)
    const rim = rgb(look.rim ?? '#ffffff'), glint = clamp(this.lum * 3.2, 0.04, 1.15); set(G.gRim, each((i) => rim[i] * glint))

    const H = this.heavens, own = H.own, blue = 1 - s.w.grey, turn = h / 24 * TAU, stars = H.stars.material.uniforms
    own.uDisc.value.set(30 * smooth(-0.09, 0, sun.y) * blue * blue * out * seen * (1 + s.space) * (this.look?.star ? 0 : 1), lerp(0.021, 0.012, s.space), s.space * (this.look?.star ? 0 : 1), 0.13 * Math.max(0, thick - 1.7)); own.uTurn.value.set(Math.cos(turn), Math.sin(turn), 0)
    stars.uSize.value = r.density * Math.max(0.85, r.height / 900); stars.uMany.value = s.stars * out * (this.look && s.picture ? 0 : seen); H.stars.visible = m.night > 0.01 && stars.uMany.value > 0
    H.frame(sun, moon, m.night, s.space, s.room, { size: 0.066, full: s.full, show: s.moon * Math.max(m.night, 0.22 * blue) * this.open * seen })
    if (!this.spaced && (m.night > 0.02 || this.cycle || s.space)) this.paintSpace()
    if (this.picture) { const p = this.picture, a = p.meta.hdr, b = p.back === p.light ? a : g.assets.meta('hdri', p.meta.backdrop)!.hdr; u.tPicture.value = p.light; u.tBackdrop.value = p.back; u.uPicture.value.set(a[0], a[1], b[0], b[1]); own.uSoft.value = p.back === p.light && a[0] > 0 ? 4.5 : 0 }
  }
  /** The light that the surroundings give follows a little later, a part on every frame; its strength hides the steps. */
  private light(dt: number, all: boolean, moving: boolean) {
    const { bakery, g } = this; this.lightAge += dt; if (moving || this.coming) this.stale = true
    if (all || bakery.lighting || (this.stale && this.lightAge > 0.4)) {
      if (all || !bakery.lighting) { this.stale = false; this.lumNext = this.lum }
      const t = bakery.light(all || !!g.tool.hold, all); if (t) { PICTURES.envMap.value = t; GLOBALS.gEnv.value.y = bakery.levels - 1; this.lightAge = 0; this.lumLit = this.lumNext }
    }
    g.render.ambient = this.mood.amb * clamp(this.lum / this.lumLit, 0.4, 2.5)
  }
  /** Keeps the picture of the clouds up to date: paints the next one bit by bit, then fades over. */
  private clouds(dt: number, all: boolean) {
    const { g, u, bakery, s, offset } = this, next = this.t < 1 && this.shown ? this.b : s, w = next.w, p = this.shown, left = this.t < 1 ? (1 - this.t) * this.dur : 0
    if (next.space + next.room + next.picture < 1 && !this.coming) {
      const old = !p || p.draft && !g.render.warming && g.time > 0.6 || Math.abs(w.clouds - p.cover) + Math.abs(w.thick - p.thick) + Math.abs(w.tall - p.tall) + Math.abs(w.high - p.high) > 0.03 || p.sun.angleTo(this.key) > 0.05 || Math.hypot(offset.x - p.at.x, offset.z - p.at.z) > 2.6
      if (old) {
        const c: Clouds = { cover: w.clouds, thick: w.thick, tall: w.tall, high: w.high, sun: this.key.clone(), shift: offset.clone(), at: offset.clone(), fade: 0, ready: false }
        // Whoever waits for a game gets a first draft; the real picture comes in the first seconds, bit by bit.
        if (all || !p) { c.draft = !g.tool.hold && bakery.drafts; bakery.begin(this.slot, c, c.draft); bakery.step(1e9); this.shown = c; this.hang(this.slot); u.uFade.value = this.slot } else { bakery.begin(this.slot ^ 1, c); this.coming = c }
        if (Math.abs(this.shade - w.clouds) > 0.03) { this.shade = w.clouds; PICTURES.cloudMap.value = bakery.shade(w.clouds) }
      }
    }
    const c = this.coming
    if (c && !c.ready) { c.ready = bakery.step(g.tool.hold ? 1e9 : Math.max(1, Math.ceil(bakery.tiles / Math.max(16, left * 15)))); if (c.ready) this.hang(this.slot ^ 1) }
    else if (c) { c.fade = Math.min(1, c.fade + dt / clamp(left, 1.5, 30)); const k = smooth(0, 1, c.fade); u.uFade.value = this.slot ? 1 - k : k; if (c.fade >= 1) { this.slot ^= 1; this.shown = c; this.coming = undefined } }
    for (const [i, x] of [[this.slot, this.shown], [this.slot ^ 1, this.coming]] as const) if (x) (i ? u.uDriftB : u.uDriftA).value.set((x.at.x - offset.x) / 2, (x.at.z - offset.z) / 2, 1, 0)
  }
  private hang(slot: number) { const { u, bakery } = this, t = bakery.clouds[slot]; (slot ? u.tCloudB : u.tCloudA).value = t; u.tCloudA.value ??= t; u.tCloudB.value ??= t }
  /** Nebulae and the thick of the galaxy, from the seed and the tint. */
  private paintSpace() {
    this.spaced = true; const r = new Rng(`${this.g.seed}/space`), s = this.b.space || this.b.tinted ? this.b : this.s, hue = r.next(), col = (h: number, sat: number, l: number) => { _c.setHSL((h % 1 + 1) % 1, sat, l); return new Vector3(_c.r, _c.g, _c.b) }
    const base = s.tinted ? _c.setRGB(...s.tint).getHSL({ h: 0, s: 0, l: 0 }).h : hue < 0.4 ? 0.58 : hue < 0.7 ? 0.78 : 0.95
    const L = this.b.space ? this.look : undefined; if (L) { const q = new Rng(L.seed + '/gas'), c = (x: Color) => new Vector3(x.r, x.g, x.b); this.u.tSpace.value = this.bakery.space(new Vector3(q.next(), q.next(), q.next()), [c(L.gas[0]), c(L.gas[1]), c(L.gas[2])], L, this.star); return }
    this.u.tSpace.value = this.bakery.space(new Vector3(r.next(), r.next(), r.next()), [col(base, 0.85, 0.3), col(base + r.range(0.05, 0.1), 0.75, 0.42), col(base + r.pick([0.45, 0.32, -0.12]), 0.6, 0.68)])
  }
  /** @internal */ stop() {
    if (!this.live) return; this.live = false; this.vast = 0; Object.assign(this.now, FAIR); for (const x of this.g.render.rigs) if (x.three.far === 6000 && x.three.near === 0.25) { x.three.far = 1200; x.three.near = 0.1; x.three.updateProjectionMatrix() } this.view.dispose(); this.view = new WeatherView(this.g); this.heavens.root.removeFromParent(); this.deep.dispose(); this.coming = undefined
    this.g.render.pipeline.room = 0; this.g.render.pipeline.air.murk.x = 0; const G = GLOBALS; G.gFog.value.set(0, 0.008, 0, 0); G.gFogMix.value.z = 0; G.gCover.value.set(0, 0, 0, 0.0042); G.gRain.value = 0
  }
}

declare module '../game' {
  interface Game {
    /**
     * Sun, clouds, air, weather and the light they give. g.sky() alone is a lovely afternoon.
     * g.sky.set({ … }, seconds) changes it smoothly, g.sky.now tells the hour, darkness and weather, g.sky.strike(at) throws lightning.
     */
    sky: ((o?: SkyOptions) => Sky) & Pick<Sky, 'set' | 'now' | 'strike'> & { /** @internal All that has been asked of it. */ _said(): SkyOptions }
  }
}
let sky: Sky | undefined, asked = false
export const skyPlugin: Plugin = {
  name: 'sky',
  async install(g) {
    const s = sky = new Sky(g); s.ready(true); await s.decode()
    const f: any = (o: SkyOptions = {}) => { check(o, 'SkyOptions', 'g.sky'); asked = true; f.said = o; const all = { ...s.land, ...o }; if (!s.goesOn(all, true)) { s.often(); s.stop(); s.start(all) } return s }
    f.ofLand = (o: SkyOptions, vast = 0) => { s.vast = vast; const { ground, motes, moteAmount, moteColor } = o; s.land = { ground, motes, moteAmount, moteColor }; return f(o) }
    f.set = (o: SkyOptions, seconds?: number) => { s.set(o, seconds); asked = true; f.said = { ...f.said, ...o } }; f.strike = (at?: Place) => s.strike(at); f.falls = (to: Vector3) => s.falls(to); f.again = () => s.again(); f._said = () => s.saying; f.room = (air: Tint) => { asked = true; return s.room(air) }; Object.defineProperty(f, 'now', { get: () => s.now }); g.sky = f
  },
  sceneStart(g) { asked = false; (g.sky as any).said = undefined; GLOBALS.gFog.value.set(0, 0.008, 0, 0); GLOBALS.gFogMix.value.z = 0; g.on('view', (_rig: unknown, eye: Eye) => sky?.next(eye)) },
  sceneReady(g) { if (!asked) g.sky() },
  tick(_g, dt) { sky?.tick(dt) },
  frame(_g, dt) { sky?.frame(dt) },
  sceneEnd() { if (sky) { sky.stop(); sky.land = {}; sky.rooms = [] } },
  card() { sky?.renew() },
}
