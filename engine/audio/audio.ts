import type { Game, Plugin } from '../game'
import { Entity, shows } from '../core/entity'
import { check, fail, suggest, warn } from '../core/errors'
import { hubSettings } from '../core/hub'
import { clamp } from '../core/math'
import { LOOKS } from '../render/looks'
import { Ambience } from './ambience'
import type { RecipeOptions } from './dsp'
import { renderBand } from './band'
import { open } from './aside'
import { Engine, type EngineKind, type EngineOptions } from './engines'
import { Mixer, type Bus, type Heard, type RoomKind, type SfxOptions, type Sound } from './mixer'
import { Music, type MusicOptions, type MusicPlayer, type MusicPlayOptions } from './music'
import { surfaceFrom } from './names'
import { Song } from './songs'
import { STYLES } from './styles'
import { ownStyle, type MusicStyleOptions } from './own'
import type { VoiceName } from './lines'
import { utter, voiced, type CastOptions, type Speech, type VoiceKind, type VoiceOptions } from './voice'

export type { RecipeOptions, RepeatOptions, Wave, BodyKind } from './dsp'
export type { SfxOptions, Heard, Bus, RoomKind } from './mixer'
export type { EngineKind, EngineOptions } from './engines'
export type { VoiceKind, VoiceOptions, CastOptions, Speech } from './voice'
export type { VoiceName, VoiceEffect } from './lines'
export type { MusicOptions, MusicStyle, MusicPlayOptions } from './music'
export type { MusicStyleOptions, MusicPartOptions, MusicTuneOptions } from './own'
export { Sound } from './mixer'
export { surfaceFrom } from './names'

declare module '../game' {
  interface GameConfig {
    /** Music for every scene: a track from the library ('./geco find music'), { style: 'dungeon' } to have it composed, or one for each scene: { title: 'x', play: { style: 'western' } }. */
    music?: string | Pick<MusicOptions, keyof MusicOptions> | Record<string, string | MusicOptions | null>
    /** Arrangements of your own by name: { lane: { like: 'folk', bpm: 96, parts: […] } }, then g.music({ style: 'lane' }). */
    styles?: Record<string, MusicStyleOptions>
    /** Your own sounds by name, also in place of the engine's: { jump: 'bounce', zap: { like: 'laser', freq: 500 }, land: null }. */
    sounds?: Record<string, string | string[] | RecipeOptions | null>
    /** Who speaks with which recorded voice, by the name, model or tag of the speaker: { Mira: 'nova', 'Old Tom': { voice: 'george', as: 'radio', pace: 0.9 } }. The build records their lines (docs: story). */
    cast?: Record<string, VoiceName | VoiceKind | (string & {}) | CastOptions>
  }
  interface Game {
    /** Plays a sound: g.sfx('explosion', { at: enemy }). Names come from the library or the built-in synthesiser; a recipe object makes a new one, false plays nothing. Returns { stop(fade?), set({ volume, pitch }) }. */
    sfx(name: string | RecipeOptions | false, o?: SfxOptions): Sound
    /** Changes the music with a cross-fade: g.music('track'), g.music({ style: 'orchestral' }), g.music(null). g.music.mood(0..1) follows the action. */
    music: MusicPlayer
    /** The background sound of a place: g.ambience('forest'), g.ambience(['rain', 'city']), g.ambience(null). */
    ambience(name: string | string[] | null, o?: AmbienceOptions): void
    /** Rooms, engines, voices, ducking, and the log of what was played. */
    audio: Audio
  }
}
export interface AmbienceOptions {
  /** 1 is natural. */
  volume?: number
  /** Seconds to cross-fade. Default 1.5. */
  fade?: number
}

/** Everything about sound that is not simply playing one. */
export class Audio {
  readonly ctx: BaseAudioContext
  /** The volume groups and all playing sounds, for wiring in nodes of your own. */ readonly mixer: Mixer
  /** Says what the ground is made of, for footsteps: 'grass', 'stone' … Set by the world and level builders; set your own to override. */ surface?: (x: number, z: number, e?: Entity) => string | undefined
  /** @internal */ readonly ambience: Ambience; /** @internal */ music!: Music
  private roomWant: RoomKind = 'auto'; private roomNow = 'none'; private roomSeen = ''; private probeAt = 0; private muffled = 0; private vol = [-1, -1, -1, -1]; private wasPaused = false; private wasSlow = false; private set = ''
  /** @internal sounds the engine plays when the game itself played none */ pending: { name: string; e: Entity; volume: number; pitch: number }[] = []
  constructor(readonly g: Game, readonly live: AudioContext | undefined, ctx: BaseAudioContext) {
    this.ctx = ctx; this.mixer = new Mixer(g, ctx); this.ambience = new Ambience(this.mixer); this.mixer.graph.end.connect(ctx.destination)
  }
  /** Every sound that was asked for: { name, time, volume, lost }. Tests read it to see that things are heard. */
  get log(): Heard[] { return this.mixer.log }
  /** @internal is there a sound of this name? */ knows(name: string) { return this.mixer.bank.knows(name) }
  /** The echo of the surroundings: 'auto' (default) listens to the walls, or 'none', 'room', 'hall', 'cave', 'tunnel', 'cathedral', 'outdoor'. */
  reverb(kind: RoomKind) {
    const all: RoomKind[] = ['auto', 'none', 'room', 'hall', 'cave', 'tunnel', 'cathedral', 'outdoor']
    if (!all.includes(kind)) fail(`g.audio.reverb('${kind}'): there is no such room.`, suggest(kind, all))
    this.roomWant = kind; if (kind !== 'auto') this.room(kind)
  }
  private room(kind: Exclude<RoomKind, 'auto'>) { if (kind !== this.roomNow && this.mixer.rich) { this.roomNow = kind; this.mixer.graph.setRoom(kind, this.g.render.quality.name === 'medium' ? 1.6 : 9, this.mixer.bank) } }
  /** Turns the music down for some seconds. */
  duck(seconds = 1, amount = 0.6) { this.mixer.duck(seconds, amount) }
  /** Dulls everything, as under water or after a blast. 0 is clear, 1 is deep. */
  muffle(amount: number) { this.muffled = clamp(amount); this.filters(0.15) }
  /** A motor that follows its speed: const e = g.audio.engine('kart', { at: kart }); e.set(speed / top, throttle). */
  engine(kind: EngineKind, o: EngineOptions = {}): Engine { return new Engine(this.mixer, kind, check(o, 'EngineOptions', 'g.audio.engine')) }
  /** Says a line without showing it, in a recorded voice by name (docs: story) or babbling in one of ten kinds. seconds tells how long it takes. For somebody in the game g.speak(who, text) is easier. */
  voice(text: string, o: VoiceOptions = {}): Speech {
    const { kind = 'man', as, pace, pitch, ...rest } = check(o, 'VoiceOptions', 'g.audio.voice') ?? {}; if (typeof text !== 'string') fail('g.audio.voice() needs what is said.', "Example: g.audio.voice('Final lap!', { kind: 'fenrir', as: 'hall' }).")
    return utter(this.mixer, text, voiced(this.g, '', { voice: kind, as, pace, pitch }, 'g.audio.voice')!, rest, 'g.audio.voice')
  }
  /** Renders a composed piece to samples, much faster than it plays. For tests, and for looking at it as a spectrogram. */
  async preview(music: MusicOptions | Song, seconds = 20, solo?: string[]): Promise<AudioBuffer> { if (music instanceof Song) { if (!music.score) fail('g.audio.preview() can only render songs that the engine wrote.', 'A recording is a sound file already.'); return renderBand(this.g, music.style, { score: music.score, plan: music.sections.map((s) => [s.at, s.level]), solo }, seconds, 44100, { ...music.sheet!, out: (music.sheet!.out ?? 1) * music.gain }) } return renderBand(this.g, music.style, { seed: music.seed ?? STYLES[music.style]?.first ?? 1, mood: music.intensity, solo }, seconds) }
  /** The track or style that is playing, '' when there is none. */
  get playing(): string { return this.music?.player.now ?? '' }
  /** Loudness of everything right now, in dB below the loudest possible. */
  get level() { const m = this.mixer.graph.meter, x = new Float32Array(m.fftSize); m.getFloatTimeDomainData(x); let s = 0; for (const v of x) s += v * v; return 10 * Math.log10(s / x.length + 1e-12) }
  private filters(t: number) { const G = this.mixer.graph, now = this.ctx.currentTime, p = this.g.paused && !this.g.ui?.asking, k = 0.028 ** this.muffled; G.world.frequency.setTargetAtTime(20000 * k, now, t); G.tune.frequency.setTargetAtTime(20000 * Math.min(0.03 ** (this.muffled * 0.6), p ? 0.045 : this.wasSlow ? 0.14 : 1), now, t); G.tuneGain.gain.setTargetAtTime(p ? 0.6 : 1, now, t) }

  private worked = 0
  /** @internal */ frame(dt: number) {
    const { g, mixer } = this, G = mixer.graph, now = this.ctx.currentTime, s = g.save, lvl = (v: any) => v === undefined || v === true ? 1 : v === false ? 0 : clamp(+v) ** 1.6
    // In 52in1 the player has set the volume of music and of all else for every game there: the game's own is times that.
    const hub = hubSettings(), rest = hub?.effects ?? 1, all = g.tool.mute ? 0 : lvl(s.$sound), mus = lvl(s.$music) * (hub?.music ?? 1), sfx = lvl(s.$sfx) * rest, say = lvl(s.$voice ?? s.$sfx) * rest
    if (all !== this.vol[0]) { G.out.gain.setTargetAtTime(1, now, 0.03); this.master.gain.setTargetAtTime(all, now, 0.03); this.vol[0] = all }
    if (mus !== this.vol[1]) G.bus.music.gain.setTargetAtTime(mus, now, 0.05), this.vol[1] = mus
    if (sfx !== this.vol[2]) { for (const b of ['sfx', 'ui', 'ambience', 'pad'] as Bus[]) G.bus[b].gain.setTargetAtTime(sfx, now, 0.03); this.vol[2] = sfx }
    if (say !== this.vol[3]) { for (const b of ['voice', 'aside'] as Bus[]) G.bus[b].gain.setTargetAtTime(say, now, 0.03); this.vol[3] = say }
    const still = mixer.held || g.demo && !g.ui?.shell.acting /* nobody plays behind the title: steps, motors and wind of the scene there are not heard either */; if (still !== this.wasPaused) { this.wasPaused = still; G.worldGain.gain.setTargetAtTime(still ? 0 : 1, now, 0.06); this.filters(0.08) }
    const slow = g.speed < 0.75; if (slow !== this.wasSlow) { this.wasSlow = slow; this.filters(0.12) }
    mixer.rich = g.render.quality.name !== 'low'; const rig = g.render.rigs[0]; mixer.hrtf = /high|ultra/.test(g.render.quality.name) && rig?.mode === 'first'
    if (mixer.time > this.probeAt) { this.probeAt = mixer.time + 0.5; this.probe() }
    mixer.update(dt); this.ambience.update(); // Recordings are unpacked and sounds worked out in what time can be spared: a share of it, not so much for every picture, or a machine with ten pictures a second, whose card is slow and whose processor waits, would hear them last.
    const at = performance.now(), gone = Math.min(100, at - this.worked); this.worked = at; if ((mixer.bank.busy || mixer.bank.idle) && !mixer.bank.hand()) mixer.bank.work(g.time < 1.5 || g.paused ? Math.max(7, gone * 0.4) : gone * (g.render.fps > 56 ? 0.24 : 0.12))
  }
  /** @internal the volume of the player's setting, after everything */ master!: GainNode
  /** @internal Nothing is heard any more, whoever touches what. */ hushed = false
  /** @internal */ hush() { this.hushed = true; const now = this.ctx.currentTime, { gain } = this.master; gain.cancelScheduledValues(now); gain.setTargetAtTime(0, now, 0.03); setTimeout(() => { void this.live?.suspend().catch(() => {}) }, 200) }
  /** Feels its way around with a few rays to find out what kind of place this is. */
  private probe() {
    const g = this.g, { rigs } = g.render, r = rigs.length > 1 ? undefined /* each of them would be somewhere else */ : rigs[0], phys = g.physics; if (phys.dirty) return
    let kind: Exclude<RoomKind, 'auto'> = 'none'; this.mixer.cover = 0
    if (r && (r.mode === 'third' || r.mode === 'first' || r.mode === 'chase')) {
      const p = this.mixer.earAt.clone(), a = this.mixer.time * 0.7, look = (x: number, y: number, z: number, max: number) => phys.ray(p, { x, y, z }, { max, tag: '\u0000none' }), up = look(0.05, 1, 0.03, 26); this.mixer.cover = up ? 1 : 0; if (!this.mixer.rich) return
      const sides = [0, 1, 2, 3].map((i) => look(Math.sin(a + i * Math.PI / 2), 0.08, Math.cos(a + i * Math.PI / 2), 30)), near = sides.filter((h) => h && h.dist < 16)
      const d = near.reduce((s, h) => s + h!.dist, up ? up.dist : 0) / Math.max(1, near.length + (up ? 1 : 0)), rough = /cave|rock|cliff|tunnel/i.test([up, ...sides].map((h) => h?.entity?.name ?? '').join(' '))
      if ((up && near.length > 1) || near.length === 4) kind = rough ? 'cave' : d < 5 ? 'room' : d < 13 ? 'hall' : 'cathedral'
      else if (sides.filter((h) => h).length > 1 || up) kind = 'outdoor'
    }
    if (kind === this.roomSeen && this.roomWant === 'auto') this.room(kind); this.roomSeen = kind
  }
  /** @internal plays a default sound for something that just happened, unless the game did */
  auto(name: string, e: Entity, volume = 1, pitch = 1) { this.pending.push({ name, e, volume, pitch }) }
  /** @internal */ settle() {
    if (!this.pending.length) return
    const now = +this.g.time.toFixed(3), log = this.log
    for (const p of this.pending) {
      const at = p.e.place; let own = false; for (let i = log.length - 1; i >= 0 && log[i].time >= now - 0.034; i--) { const h = log[i]; if (h.bus === 'ambience' || h.bus === 'music' || h.bus === 'outside') continue; if (!h.at || Math.hypot(h.at[0] - at.x, h.at[1] - at.y, h.at[2] - at.z) < 2.2) { own = true; break } }
      if (!own) this.mixer.play(p.name, { at: p.e, volume: p.volume, pitch: p.pitch }, 'sound of an event')
    }
    this.pending.length = 0
  }
  /** What e stands on, or what it is made of when that is asked. */
  surfaceAt(e: Entity): string {
    const own = this.surface?.(e.pos.x, e.pos.z, e); if (own) return own
    const hit = this.g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.4, e), on = hit?.entity
    return (on && this.madeOf(on)) ?? (this.g.terrainHeight ? 'grass' : 'stone')
  }
  /** 'wood', 'metal', 'stone' … judging by the name, tags and material of a thing. */
  madeOf(e: Entity): string | undefined {
    const d = e.data.surface; if (typeof d === 'string') return d
    let words = `${e.name} ${[...e.tags].join(' ')} ${this.g.assets.meta('model', e.name)?.tags ?? ''}`; const got = surfaceFrom(words); if (got) return got
    e._ob.traverse((o: any) => { if (o.material?.name) words += ' ' + o.material.name }); return surfaceFrom(words)
  }
  /** @internal interface sounds follow the look of the game */ dress() {
    const ui = LOOKS[this.g.render.lookName]?.ui ?? 'clean', set = ({ pixel: 'retro', scifi: 'tech', tech: 'tech', neon: 'tech', storybook: 'wood', craft: 'wood', western: 'wood', candy: 'soft', soft: 'soft', comic: 'soft', horror: 'dark', noir: 'dark', cinematic: 'dark' } as Record<string, string>)[ui] ?? ''
    if (set !== this.set) { this.set = set; this.mixer.bank.dress(set) }
    for (const n of ['ui_move', 'ui_ok', 'ui_back', 'ui_open', 'jump', 'land', 'hit', 'coin', 'pickup', 'hurt', 'die']) for (const t of this.mixer.bank.def(n)?.takes ?? []) this.mixer.bank.load(t, false, true)
  }
}

/** Browsers stay silent until the player touches something; phones also after a call or a lock screen. */
function unlock(ctx: AudioContext, a: Audio) {
  const wake = () => { if (ctx.state !== 'running' && !document.hidden && !a.hushed) ctx.resume().catch(() => {}) }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown', 'click', 'gamepadconnected']) addEventListener(e, wake, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else wake() })
  addEventListener('pageshow', wake); wake(); return wake
}

export const audioPlugin: Plugin = {
  name: 'audio', order: 70,
  install(g) {
    let live: AudioContext | undefined; try { live = new ((globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext)({ latencyHint: 'interactive' }) } catch { /* no sound card, or too many pages */ }
    const ctx = live ?? new OfflineAudioContext(2, 256, 44100), a = g.audio = new Audio(g, live, ctx), G = a.mixer.graph
    void open(g); G.end.disconnect(); a.master = ctx.createGain(); a.master.gain.value = 0; G.end.connect(a.master).connect(ctx.destination)
    if (live) unlock(live, a); else warn('This browser gave the game no sound output.', 'Nothing to change in the game; it runs silently here.')
    a.mixer.bank.custom = g.config.sounds ?? {}; for (const [k, v] of Object.entries(g.config.styles ?? {})) STYLES[k] = ownStyle(k, v)
    for (const [k, v] of Object.entries(a.mixer.bank.custom)) if (v && typeof v === 'object' && !Array.isArray(v)) check(v, 'RecipeOptions', `game({ sounds: { ${k} } })`)
    for (const [k, v] of Object.entries(g.config.cast ?? {})) { const where = `game({ cast: { ${JSON.stringify(k)} } })`; if (v && typeof v === 'object') check(v, 'CastOptions', where); voiced(g, k, {}, where) }
    const m = g.config.music as any; if (m && typeof m === 'object') { if (typeof m.style === 'string') check(m, 'MusicOptions', 'game({ music })'); else for (const [scene, v] of Object.entries(m)) { if (v && typeof v === 'object') check(v, 'MusicOptions', `game({ music: { ${scene} } })`); if (!g.sceneTable()[scene] && scene !== 'title') warn(`game({ music }) names a scene "${scene}" that does not exist.`, `${suggest(scene, ['title', ...Object.keys(g.sceneTable())])} For one kind of music everywhere: music: { style: 'folk' }.`) } }
    g.sfx = (name, o = {}) => { if (name === false) return a.mixer.silent(''); if (name === undefined || name === null) fail('g.sfx() was given no sound.', "Example: g.sfx('explosion', { at: enemy }). Search names with ./geco find explosion"); if (typeof name === 'object') check(name, 'RecipeOptions', 'g.sfx')
      const jingle = typeof name === 'string' && o.at === undefined && !a.mixer.bank.custom[name] ? ({ win: 'win', victory: 'win', complete: 'win', lose: 'lose', defeat: 'lose', game_over: 'lose' } as Record<string, string>)[name] : undefined
      if (jingle && !a.mixer.bank.has(jingle) && music.can(jingle)) { music.stinger(jingle); return a.mixer.silent(name as string) }
      return a.mixer.play(name, check(o, 'SfxOptions', 'g.sfx') ?? {}) }
    g.ambience = (n, o = {}) => { check(o, 'AmbienceOptions', 'g.ambience'); a.ambience.play(n, o.volume, o.fade) }
    const music = a.music = new Music(g, a.mixer); g.music = music.player
    // What the game is likely to need is decoded, and made, while the title is shown.
    let seconds = 0; const long = (n: string) => g.assets.meta('sfx', n)?.dur ?? 1
    for (const n of g.assets.names('sfx').sort((x, y) => long(x) - long(y))) { if ((seconds += long(n)) > 150) break; for (const t of a.mixer.bank.def(n)?.takes ?? []) a.mixer.bank.load(t) }
  },
  sceneStart(g) {
    const a = g.audio; a.pending.length = 0; a.dress()
    const speed = (e: Entity) => Math.hypot(e.vel.x, e.vel.z)
    g.on('step', shows((e: Entity, i: any) => e._route ? undefined /* a column of foes would be nothing but steps */ : a.auto(`footstep_${(typeof i === 'string' ? i : i?.surface) ?? a.surfaceAt(e)}`, e, clamp(0.45 + speed(e) * 0.1, 0.4, 1.2) * (i?.volume ?? 1))))
    g.on('jump', shows((e: Entity) => a.auto('jump', e, 0.9))); g.on('land', shows((e: Entity, i: any) => { const v = typeof i === 'number' ? i : i?.speed ?? 6; a.auto(v > 13 ? 'impact_soft' : `footstep_${a.surfaceAt(e)}`, e, clamp(v / 8, 0.5, 1.8), 0.85) }))
    g.on('hurt', (e: Entity, i: any) => i?.soft || a.auto(i?.blocked ? 'block' : e === g.player?.entity ? 'hurt' : i?.crit ? 'hit_heavy' : 'hit', e))
    g.on('death', (e: Entity) => { if ((e as any).nerves && e !== g.player?.entity) return /* it has a voice of its own */; const m = a.madeOf(e); a.auto(e.team || !m || (e as any).play ? 'die' : m === 'glass' ? 'break_glass' : m === 'wood' ? 'break_wood' : 'break_stone', e) })
    g.on('impact', (e: Entity, i: any) => { const v = i?.speed ?? 0; if (v < 1.8 || g.time < 0.4) return; const m = a.madeOf(e) ?? 'soft', big = clamp((e.body?.mass ?? 5) / 40, 0, 1); a.auto(m === 'glass' ? 'impact_stone' : ['wood', 'metal', 'stone'].includes(m) ? `impact_${m}` : 'impact_soft', e, clamp((v - 1) / 9, 0.12, 1), 1.25 - big * 0.5) })
    g.on('look', () => a.dress())
  },
  sceneReady(g) { g.audio.music._scene() },
  postTick(g) { g.audio.settle() },
  frame(g, dt) { g.audio.frame(dt); g.audio.music._frame() },
  sceneEnd(g) { const a = g.audio; a.music._left(); a.mixer.stopWorld(0.25); a.ambience.clear(); a.mixer.cover = 0; a.muffle(0); a.reverb('auto') },
}
