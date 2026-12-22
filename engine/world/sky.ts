// The sky and everything it does to a scene: sun, moon, clouds, air, light and weather.
import { ClampToEdgeWrapping, Color, Vector3, type Texture } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail, guard, pickNamed } from '../core/errors'
import type { AssetMeta } from '../core/assets'
import { clamp, lerp, Rng, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../render/chunks'
import { Bakery, BAKES, skyUniforms, type CloudLook } from './sky/bake'
import { Heavens, type PlanetOptions } from './sky/heavens'
import { indoorMood, LAMP, pictureMood, SPACE, STAR } from './sky/modes'
import { blend, luminance, moodAt, moonAt, moonlit, sunAt, weathered, WEATHER, type Mood, type RGB, type Weather, type WeatherName } from './sky/palette'
import { WeatherView, type Mote } from './sky/weather'
export type { Mote, PlanetOptions, WeatherName }

const TIMES = { dawn: 5.9, morning: 8.5, noon: 12.3, afternoon: 15, golden: 17.6, sunset: 18.5, dusk: 19.4, night: 22, midnight: 0 }
export type SkyTime = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'golden' | 'sunset' | 'dusk' | 'night' | 'midnight'
export interface SkyOptions {
  /** An hour from 0 to 24, or a name. Default 'afternoon'. */
  time?: SkyTime | number
  /** Default 'fair': sun and some big clouds. */
  weather?: 'clear' | 'fair' | 'cloudy' | 'overcast' | 'fog' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'dust' | 'ash'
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
  motes?: Mote | Mote[]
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
  /** Outer space: stars, nebulae and a hard sun. tint colours the nebulae. */
  space?: boolean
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
interface State { w: Weather; haze: number; turn: number; tint: RGB; tinted: number; ground: RGB; stars: number; moon: number; full: number; space: number; room: number; wall: RGB; picture: number }

const _v = new Vector3(), _w = new Vector3(), _c = new Color(), GRASS: RGB = [0.115, 0.15, 0.06], BREEZE = 0.93
export class Sky {
  /** Hour, darkness, wind and what is falling. Rules may read it. */
  readonly now: SkyNow = { hour: 15, dark: 0, weather: 'fair', rain: 0, snow: 0, wind: 1, windYaw: BREEZE, wet: 0, white: 0 }
  /** Direction towards the sun, also when it is below the horizon, and towards the moon. */
  readonly sun = new Vector3(); readonly moon = new Vector3()
  private o: SkyOptions = {}; private a!: State; private b!: State; private s!: State; private t = 1; private dur = 0; private hourA = 15; private hourB = 15; private cycle = 0
  private bakery!: Bakery; private quality = ''; private u = skyUniforms(); private heavens!: Heavens; private view: WeatherView; private key = new Vector3(); private rng = new Rng('bolts'); private nextBolt = 0
  private shown?: CloudLook & { offset: Vector3 }; private coming?: CloudLook & { offset: Vector3; fade: number; ready: boolean }; private slot = 0; private offset = new Vector3(); private seen = { hour: -99, light: -99, lum: 1, look: '', shade: -1, night: false }; private lit = 1; private spaced = false; private picture?: Picture
  /** @internal */ live = false
  constructor(readonly g: Game) { this.view = new WeatherView(g) }

  // ---- what games call ----
  /** @internal What belongs to the land rather than the sky: a second g.sky() in a scene keeps it. */
  world(): SkyOptions { const { ground, motes, moteAmount, moteColor } = this.o; return { ground, motes, moteAmount, moteColor } }
  /** @internal Starts over with a new sky, at once. */
  start(o: SkyOptions) {
    const { g } = this; this.ready(); this.o = o; this.live = true; this.rng.seed(`${g.seed}/sky`); this.offset.set(this.rng.range(-40, 40), 0, this.rng.range(-40, 40)); this.nextBolt = 2.5; this.widest = 0
    this.hourA = this.hourB = this.now.hour = this.hour(o.time ?? 15, 'g.sky'); this.cycle = o.cycle ?? 0; this.a = this.b = this.s = this.read(o); this.t = 1; this.dur = 0
    this.now.wet = this.s.w.wet; this.now.white = this.s.w.cover; this.settle(); g.scene.add(this.heavens.root); this.heavens.warm(g); this.extras(o, true)
    this.shown = this.coming = undefined; this.seen.hour = this.seen.light = -99; this.seen.shade = -1; this.spaced = false; this.paint(0, true); g.emit('weather', this.now.weather, 0)
  }
  /** Changes the sky smoothly over some seconds. Give only what changes: g.sky.set({ weather: 'storm' }, 20). */
  set(o: SkyOptions, seconds = 0) {
    check(o, 'SkyOptions', 'g.sky.set'); if (typeof seconds !== 'number' || !(seconds >= 0)) fail(`g.sky.set() was given ${seconds} as its time.`, "Pass seconds second: g.sky.set({ weather: 'rain' }, 8).")
    if (!this.live) { this.start(o); return }
    if (!seconds) { this.start({ ...this.o, time: this.now.hour, ...o }); return }
    // A new weather brings its own clouds and wind, unless they are given again.
    const old = { ...this.o }; if (o.weather && o.weather !== old.weather) { delete old.clouds; delete old.wind; delete old.amount } if (o.space !== undefined || o.indoor !== undefined || o.hdri !== undefined || o.time !== undefined || o.weather !== undefined) for (const k of ['space', 'indoor', 'hdri'] as const) if (o[k] === undefined) delete old[k]
    this.a = structuredClone(this.s); this.hourA = this.now.hour; let to = o.time !== undefined ? this.hour(o.time, 'g.sky.set') : this.hourA + (this.cycle ? seconds / 60 / this.cycle * 24 : 0)
    if (o.time !== undefined) { to = this.hourA + ((to - this.hourA) % 24 + 24) % 24; if (to - this.hourA > 21) to -= 24 } // forwards in time, except for small steps back
    this.o = { ...old, ...o }; if (o.time === undefined) delete this.o.time; if (o.cycle !== undefined) this.cycle = o.cycle
    this.hourB = to; this.b = this.read(this.o); this.t = 0; this.dur = seconds; if (o.motes !== undefined || o.moteAmount !== undefined || o.moteColor !== undefined || o.planets) this.extras(this.o); this.now.weather = this.o.weather ?? 'fair'; if (o.weather) this.g.emit('weather', this.now.weather, seconds)
  }
  /** Lightning strikes: at a place, or somewhere in the distance. */
  strike(at?: Place) {
    const { g } = this, near = g.player?.entity?.pos ?? _w.set(0, 0, 0), a = this.rng.range(0, 6.283), d = this.rng.range(140, 420), p = at ? toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'strike') : new Vector3(near.x + Math.sin(a) * d, 0, near.z + Math.cos(a) * d)
    if (!at) p.y = g.terrainHeight?.(p.x, p.z) ?? near.y; g.emit('lightning', p); this.view.strike(p, at ? 170 : 240)
    const far = p.distanceTo(near); g.after(Math.min(4, far / 200), () => { const s = (g as any).sfx, name = ['thunder', 'thunder_1', 'thunder_far'].find((n) => g.assets.has('sfx', n)); if (s && name) guard('thunder', () => s(name, { volume: clamp(1.2 - far / 600, 0.3, 1) })) })
  }

  // ---- reading options ----
  private hour(t: SkyTime | number, where: string) { return typeof t === 'number' ? ((t % 24) + 24) % 24 : pickNamed(TIMES as Record<string, number>, t, 'time', where) }
  private read(o: SkyOptions): State {
    const c = (t: Tint): RGB => { const x = toColor(t); return [x.r, x.g, x.b] }, k = clamp(o.amount ?? 1), name = this.now.weather = o.weather ?? 'fair'
    const w: Weather = k < 1 && name !== 'fair' ? blend<Weather>(WEATHER.fair, pickNamed(WEATHER, name, 'weather', 'g.sky'), k) : { ...pickNamed(WEATHER, name, 'weather', 'g.sky') }
    if (o.clouds !== undefined) { w.clouds = clamp(o.clouds); if (w.clouds < 0.05) w.high = 0; if (w.grey < 0.3) w.shade = w.clouds > 0.05 && w.clouds < 0.95 ? 0.6 : 0 } if (o.wind !== undefined) w.wind = Math.max(0, o.wind)
    let turn = 0; if (o.sunYaw !== undefined) { const h = this.hourB, v = (moonlit(h) ? moonAt : sunAt)(h, 0, new Vector3()); turn = o.sunYaw - Math.atan2(v.x, v.z) }
    const room = o.indoor !== undefined && o.indoor !== false, wall: RGB = room && o.indoor !== true ? c(o.indoor as Tint) : [0.36, 0.33, 0.3]
    if (o.hdri) { this.g.assets.need('hdri', o.hdri, 'g.sky hdri'); this.picture = this.pictures.get(o.hdri) ?? fail(`g.sky(): "${o.hdri}" is not a sky by itself.`, `Use "${o.hdri.split('/')[0]}".`); const d = this.picture.meta.sunDir as RGB; turn = (o.sunYaw ?? (d[1] < 0.35 ? 0.9 : 2.2)) - Math.atan2(d[0], d[2]) }
    return { w, haze: Math.max(0, o.haze ?? 1), turn, tint: o.tint !== undefined ? c(o.tint) : [1, 1, 1], tinted: o.tint !== undefined ? 1 : 0, ground: o.ground !== undefined ? c(o.ground) : GRASS, stars: o.stars ?? 1, moon: o.moon === false ? 0 : 1, full: typeof o.moon === 'number' ? clamp(o.moon) : 0.86, space: o.space ? 1 : 0, room: room ? 1 : 0, wall, picture: o.hdri ? 1 : 0 }
  }
  private extras(o: SkyOptions, now = false) {
    const kinds = o.motes ? Array.isArray(o.motes) ? o.motes : [o.motes] : [], color = o.moteColor !== undefined ? toColor(o.moteColor, new Color()) : null
    this.view.motes(kinds.map((kind) => ({ kind, amount: (o.moteAmount ?? 1) * 0.6, color })), now); for (const p of o.planets ?? []) check(p, 'PlanetOptions', 'g.sky planets'); this.heavens.planets(o.planets ?? [])
  }
  /** @internal Pictures in this file, decoded before the first scene. */
  readonly pictures = new Map<string, Picture>()
  /** @internal */ async decode() {
    const A = this.g.assets; for (const name of A.names('hdri')) { const meta = A.meta('hdri', name)!; if (name.endsWith('/backdrop') || !meta.hdr) continue; const light = await A.decodeTexture('hdri', name), back = meta.backdrop ? await A.decodeTexture('hdri', meta.backdrop) : light; for (const t of [light, back]) t.wrapT = ClampToEdgeWrapping; this.pictures.set(name, { name, light, back, meta, mood: pictureMood(meta as any) }) }
  }

  // ---- rules: the same steps on every machine ----
  /** @internal */ tick(dt: number) {
    if (!this.live) return; const n = this.now
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.dur); const k = this.t * this.t * (3 - 2 * this.t); n.hour = ((lerp(this.hourA, this.hourB, this.cycle && this.o.time === undefined ? this.t : k) % 24) + 24) % 24; this.s = this.t < 1 ? this.mix(this.a, this.b, k) : this.b }
    else if (this.cycle > 0) n.hour = (n.hour + dt / 60 / this.cycle * 24) % 24
    const w = this.s.w, go = (a: number, b: number, up: number, down: number) => a < b ? Math.min(b, a + dt / up) : Math.max(b, a - dt / down)
    n.wet = go(n.wet, w.wet, 14, 50); n.white = go(n.white, w.cover, 45, 60); this.settle()
    if (w.bolts > 0.5 && (this.nextBolt -= dt * w.bolts / 9) <= 0) { this.nextBolt = this.rng.range(2, 11); this.strike() }
  }
  private settle() { const n = this.now, h = n.hour, w = this.s.w, out = (1 - this.s.space) * (1 - this.s.room); n.dark = clamp(Math.max(h < 12 ? 1 - smooth(4.7, 6.4, h) : smooth(18.4, 20.2, h), w.dark * 0.7) * out); n.rain = w.rain * out; n.snow = w.snow * out; n.wind = w.wind * out; n.windYaw = this.o.windYaw ?? BREEZE }
  private mix(a: State, b: State, t: number): State { const o: any = {}; for (const k in a) { const x: any = (a as any)[k], y: any = (b as any)[k]; o[k] = typeof x === 'number' ? lerp(x, y, t) : Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], t)) : blend(x, y, t) } for (const f of ['rain', 'snow', 'ash', 'bolts'] as const) { const x = a.w[f], y = b.w[f]; o.w[f] = lerp(x, y, y > x ? smooth(0.4, 1, t) : smooth(0, 0.65, t)) } /* rain waits for its clouds */ if (!a.tinted) o.tint = b.tint; if (!a.room) o.wall = b.wall; else if (!b.room) o.wall = a.wall; return o }

  // ---- looks ----
  /** Makes the picture-painting parts fit the current quality. */
  /** @internal */ ready() {
    const { g } = this, q = g.render.quality.name; if (q === this.quality) return
    this.bakery?.dispose(); this.heavens?.dispose(); this.quality = q; this.bakery = new Bakery(g.render.gl, BAKES[q] ?? BAKES.high, this.u); this.heavens = new Heavens(this.u, () => this.bakery.volume, q === 'low' ? 1400 : 2800); this.shown = this.coming = undefined; this.spaced = false; this.bakery.warm()
  }
  private widest = 0
  /** @internal */ frame(dt: number) {
    if (!this.live) return; const { g, s, now } = this
    // Under a lamp the scene may be a table top: follow how far the camera has ever been from what it looks at.
    this.widest = Math.max(this.widest, g.render.rigs[0].focus); g.render.size = s.room > 0.5 ? clamp(this.widest / 9, 0.06, 1) : 1
    if (g.render.quality.name !== this.quality) { this.heavens.root.removeFromParent(); this.ready(); g.scene.add(this.heavens.root); this.extras(this.o); this.seen.hour = -99; this.paint(dt, true) } else this.paint(dt, false)
    const wind = GLOBALS.gWind.value, yaw = now.windYaw, k = s.w.wind * (1 - s.room) * (1 - s.space); wind.set(Math.sin(yaw), Math.cos(yaw), k, 0.7 + 0.35 * k)
    this.offset.x += wind.x * k * dt * 0.012; this.offset.z += wind.y * k * dt * 0.012; GLOBALS.gCloudShift.value.set(-wind.x, -wind.y).multiplyScalar(g.time * 0.016 * Math.min(2, s.w.wind))
    const out = (1 - s.space) * (1 - s.room); this.view.frame(dt, { rain: now.rain, snow: now.snow, ash: s.w.ash * out, dust: s.w.dust * out, mist: smooth(4, 12, s.w.haze) * 0.7 * out }, out > 0.5 && (g.render.quality.ao || now.wet + now.white + now.rain + now.snow > 0.02), this.bakery.paint); GLOBALS.gShade.value.y = g.render.quality.ao ? 0.72 : 0
    GLOBALS.gCover.value.set(now.white * out, now.wet * out, s.w.shade * (1 - smooth(0.6, 1, this.mood.night)) * out, 0.0042)
    if (this.view.flash > 0) { const f = this.view.flash; g.render.ambient *= 1 + f * 4; this.u.uAir.value.x += f * 0.6; const e = this.u.uHi.value; e.multiplyScalar(1 + f * 2.5); this.u.uLo.value.multiplyScalar(1 + f * 2.5); this.seen.hour = -99 }
  }
  private mood!: Mood
  private paint(dt: number, all: boolean) {
    const { u, g, s, seen } = this, r = g.render, h = this.now.hour, moving = this.t < 1 || all || seen.look !== r.lookName || Math.abs(h - seen.hour) > 0.002
    if (moving) {
      seen.hour = h; seen.look = r.lookName; let m = weathered(moodAt(h), s.w, s.tinted ? s.tint : null); if (s.tinted && s.tinted < 1) m = blend<Mood>(weathered(moodAt(h), s.w, null), m, s.tinted); const lean = r.look.sky; if (lean && !s.tinted) { toColor(lean[0], _c); m = blend<Mood>(m, weathered(moodAt(h), s.w, [_c.r, _c.g, _c.b]), lean[1]) } if (s.picture && this.picture) m = blend(m, this.picture.mood, s.picture); if (s.space) m = blend(m, SPACE, s.space); if (s.room) m = blend(m, indoorMood(s.wall), s.room); this.mood = m
      const night = moonlit(h) && !s.room && !s.space, out = 1 - s.room; sunAt(h, s.turn, this.sun); moonAt(h, s.turn, this.moon)
      if (s.space) this.sun.lerp(_v.copy(STAR).applyAxisAngle(_w.set(0, 1, 0), s.turn), s.space).normalize(); this.key.copy(night ? this.moon : this.sun); if (s.picture && this.picture) this.key.lerp(_w.fromArray(this.picture.meta.sunDir).applyAxisAngle(_v.set(0, 1, 0), s.turn), s.picture).normalize(); if (s.room) this.key.lerp(LAMP, s.room).normalize()
      const set = (x: { value: Vector3 }, c: RGB) => x.value.set(c[0], c[1], c[2]); set(u.uZen, m.zen); set(u.uMidA, m.midA); set(u.uMidS, m.midS); set(u.uHorA, m.horA); set(u.uHorS, m.horS); set(u.uGlow, m.glow); set(u.uLight, m.light); set(u.uLit, m.lit); set(u.uLitA, m.litA)
      u.uSun.value.copy(this.sun); u.uKey.value.copy(this.key); u.uMode.value.set(s.space, s.picture, s.room, s.turn)
      // Sun and moon hand over while neither shines.
      const swap = Math.min(1, Math.min(Math.abs(h - 4.7), Math.abs(h - 19.8)) / 0.3), shine = lerp(swap, 1, Math.max(s.space, s.room, s.picture)), dir = _v.copy(this.key); if (dir.y < 0.13 && !s.space) { dir.y = 0.13; dir.normalize() } r.sun.position.copy(dir); r.sun.color.setRGB(...m.light); r.sunPower = m.power * shine
      GLOBALS.gSoft.value.y = lerp(0.045, 0.16, Math.max(s.w.grey * out, s.room * 0.45, s.picture * (this.picture?.meta.sunSoft ?? 0)))
      const up = [0, 1, 2].map((i) => m.zen[i] * 0.4 + (m.midA[i] + m.midS[i]) * 0.2 + (m.horA[i] + m.horS[i]) * 0.1), down = r.sunPower * Math.max(0, dir.y) / Math.PI, ground = s.room ? s.wall.map((x, i) => lerp(s.ground[i], x * 0.45, s.room)) : s.ground
      u.uGround.value.set(...[0, 1, 2].map((i) => lerp(ground[i] * (m.light[i] * down + up[i]), [0.02, 0.026, 0.042][i], s.space)) as RGB); this.lum = Math.max(1e-3, luminance(up as RGB))
      const air = r.look.air ?? 1; set(GLOBALS.gFogColor, [0, 1, 2].map((i) => m.horA[i] * 0.62 + m.horS[i] * 0.38) as RGB); set(GLOBALS.gFogSun, m.horS)
      const thick = m.fog * s.haze * air, near = smooth(1.5, 6, thick); GLOBALS.gFog.value.set(0.0012 * thick, 0.008, 0, 0); GLOBALS.gFogMix.value.set(1, 1150, 0.0036 * m.mist * s.haze * air, 0.22); GLOBALS.gFogNear.value.set(lerp(0.52, 1, near), lerp(0.76, 1, near), 1); r.pipeline.dust = lerp(0.0009, 0.007, s.room) * (1 - s.space)
      toColor(r.look.rim ?? '#ffffff', _c); set(GLOBALS.gRim, [_c.r, _c.g, _c.b].map((x) => x * clamp(this.lum * 3.2, 0.04, 1.15)) as RGB)
      const own = this.heavens.own, clear = 1 - s.w.grey; own.uDisc.value.set(30 * smooth(-0.09, 0.0, this.sun.y) * clear * clear * out * (1 - s.picture) * (s.space ? 2 : 1), s.space ? 0.012 : 0.021, s.space, 0.13 * Math.max(0, thick - 1.7)); const turn = h / 24 * 6.283; own.uTurn.value.set(Math.cos(turn), Math.sin(turn), 0)
      this.heavens.stars.material.uniforms.uSize.value = r.gl.getPixelRatio() * Math.max(0.85, r.height / 900); this.heavens.stars.material.uniforms.uMany.value = s.stars * out * (1 - s.picture); this.heavens.stars.visible = m.night > 0.01 && s.stars > 0 && out > 0
      this.heavens.frame(this.sun, this.moon, m.night, s.space, s.room, { size: 0.066, full: s.full, show: s.moon * Math.max(m.night, 0.22 * clear) * (1 - s.space) * out * (1 - s.picture) })
      if ((m.night > 0.02 || this.cycle || s.space) && !this.spaced) this.paintSpace(); if (this.picture) { const p = this.picture, a = p.meta.hdr, b = p.back === p.light ? a : g.assets.meta('hdri', p.meta.backdrop)!.hdr; u.tPicture.value = p.light; u.tBackdrop.value = p.back; u.uPicture.value.set(a[0], a[1], b[0], b[1]); this.heavens.own.uSoft.value = p.back === p.light ? 4.5 : 0 }
    }
    const m = this.mood, set = (x: { value: Vector3 }, c: RGB) => x.value.set(c[0], c[1], c[2]); set(u.uHi, m.hi); set(u.uLo, m.lo); this.clouds(dt, all); const cloudy = (1 - s.space) * (1 - s.room) * (1 - s.picture); u.uAir.value.set(m.glowP, this.shown ? cloudy : 0, 1.1 * Math.sqrt(m.fog * Math.max(0.2, s.haze)), m.night * (1 - s.picture))
    if (moving) this.bakery.paintAir(); GLOBALS.gAirMap.value = this.bakery.air.texture
    // The light that surroundings give follows a little later, a part on every frame; its strength hides the steps.
    seen.light += dt; if (all || (this.stale && seen.light > 0.4) || this.bakery.lighting) { if (!this.bakery.lighting) { this.stale = false; this.lumTo = this.lum } const t = this.bakery.light(all || !!g.tool.hold); if (t) { g.scene.environment = t; seen.light = 0; this.lit = this.lumTo } }
    if (moving || this.coming) this.stale = true
    r.ambient = m.amb * clamp(this.lum / this.lit, 0.4, 2.5)
  }
  private stale = false; private lum = 1; private lumTo = 1
  /** Keeps the picture of the clouds up to date: paints the next one bit by bit, then fades over. */
  private clouds(dt: number, all: boolean) {
    const { u, bakery, s } = this, w = this.t < 1 ? this.b.w : s.w; if (s.space + s.room >= 1 && !this.shown) return
    if (this.t < 1 ? this.b.space + this.b.room >= 1 : s.space + s.room + s.picture >= 1) { if (!this.shown) return } else {
      const p = this.shown, wants = !p || Math.abs(w.clouds - p.cover) + Math.abs(w.thick - p.thick) + Math.abs(w.tall - p.tall) + Math.abs(w.high - p.high) > 0.03 || p.sun.angleTo(this.key) > 0.05 || Math.hypot(this.offset.x - p.offset.x, this.offset.z - p.offset.z) > 2.6
      if (wants && !this.coming) {
        const look = { cover: w.clouds, thick: w.thick, tall: w.tall, high: w.high, sun: this.key.clone(), shift: this.offset.clone(), offset: this.offset.clone() }; bakery.begin(p ? this.slot ^ 1 : this.slot, look)
        if (all || !p) { bakery.step(1e9); this.shown = look; const t = bakery.clouds[this.slot].texture; if (this.slot) u.tCloudB.value = t; else u.tCloudA.value = t; u.tCloudA.value ??= t; u.tCloudB.value ??= t; u.uFade.value = this.slot }
        else this.coming = { ...look, fade: 0, ready: false }
        if (Math.abs(this.seen.shade - w.clouds) > 0.03) { this.seen.shade = w.clouds; GLOBALS.gCloudMap.value = bakery.shade(clamp(w.clouds)) }
      }
    }
    const c = this.coming
    if (c) {
      const left = this.t < 1 ? (1 - this.t) * this.dur : 0
      if (!c.ready) { c.ready = bakery.step(this.g.tool.hold ? 1e9 : Math.max(1, Math.ceil(bakery.tiles / Math.max(16, left * 15)))); if (c.ready) { const t = bakery.clouds[this.slot ^ 1].texture; if (this.slot) u.tCloudA.value = t; else u.tCloudB.value = t; c.shift.copy(this.offset) } }
      else { c.fade = Math.min(1, c.fade + dt / clamp(left, 1.5, 30)); const k = c.fade * c.fade * (3 - 2 * c.fade); u.uFade.value = this.slot ? 1 - k : k; if (c.fade >= 1) { this.slot ^= 1; this.shown = c; this.coming = undefined } }
    }
    const drift = (v: { value: any }, p?: { offset: Vector3 }) => p && v.value.set((p.offset.x - this.offset.x) / 2, (p.offset.z - this.offset.z) / 2, 1, 0); drift(this.slot ? u.uDriftB : u.uDriftA, this.shown); drift(this.slot ? u.uDriftA : u.uDriftB, this.coming)
  }
  private paintSpace() {
    this.spaced = true; const r = new Rng(`${this.g.seed}/space`), s = this.s.tinted || this.b.tinted ? this.b : this.s, hue = r.next(), col = (h: number, sat: number, l: number) => { const c = new Color().setHSL((h % 1 + 1) % 1, sat, l); return new Vector3(c.r, c.g, c.b) }
    const base = s.tinted ? new Color().setRGB(...s.tint).getHSL({ h: 0, s: 0, l: 0 }).h : hue < 0.4 ? 0.58 : hue < 0.7 ? 0.78 : 0.95
    this.u.tSpace.value = this.bakery.space(new Vector3(r.next(), r.next(), r.next()), [col(base, 0.85, 0.3), col(base + r.range(0.05, 0.1), 0.75, 0.42), col(base + r.pick([0.45, 0.32, -0.12]), 0.6, 0.68)], this.s.space ? 1 : 0)
  }
  /** @internal */ stop() { if (!this.live) return; this.live = false; this.view.dispose(); this.view = new WeatherView(this.g); this.heavens.root.removeFromParent(); this.coming = undefined; const G = GLOBALS; G.gFog.value.set(0, 0.008, 0, 0); G.gFogMix.value.z = 0; G.gCover.value.set(0, 0, 0, 0.0042); G.gRain.value = 0 }
}

declare module '../game' {
  interface Game {
    /**
     * Sun, clouds, air, weather and the light they give. g.sky() alone is a lovely afternoon.
     * g.sky.set({ … }, seconds) changes it smoothly, g.sky.now tells the hour, darkness and weather, g.sky.strike(at) throws lightning.
     */
    sky: ((o?: SkyOptions) => Sky) & Pick<Sky, 'set' | 'now' | 'strike'>
  }
}
let sky: Sky | undefined, asked = false
export const skyPlugin: Plugin = {
  name: 'sky',
  async install(g) {
    const s = sky = new Sky(g); s.ready(); await s.decode(); const f: any = (o: SkyOptions = {}) => { check(o, 'SkyOptions', 'g.sky'); asked = true; const w = s.live ? s.world() : {}; if (s.live) s.stop(); s.start({ ...w, ...o }); return s }
    f.set = (o: SkyOptions, seconds?: number) => s.set(o, seconds); f.strike = (at?: Place) => s.strike(at); Object.defineProperty(f, 'now', { get: () => s.now }); g.sky = f
  },
  sceneStart() { asked = false; GLOBALS.gFog.value.set(0, 0.008, 0, 0); GLOBALS.gFogMix.value.z = 0 },
  sceneReady(g) { if (!asked) g.sky() },
  tick(_g, dt) { sky?.tick(dt) },
  frame(_g, dt) { sky?.frame(dt) },
  sceneEnd() { sky?.stop() },
}
