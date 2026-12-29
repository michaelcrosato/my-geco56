// The sound desk: volume groups, room, limiter, and every sound that is playing.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { closest, report, warn } from '../core/errors'
import { clamp, damp, fxRng, toVec, type Place } from '../core/math'
import { aside } from '../core/aside'
import type { Gate } from '../physics/gates'
import { seamless, type RecipeOptions } from './dsp'
import { make, ROOMS, type Made, type Order } from './makers'
import { ALSO, LIBRARY, traitsOf, type Traits } from './names'
import { RECIPES } from './recipes'

export type Bus = 'sfx' | 'ui' | 'voice' | 'ambience' | 'music' | 'outside' | 'aside' | /** out of a controller, once one with a speaker is connected to it */ 'pad'
export type RoomKind = 'auto' | 'none' | 'room' | 'hall' | 'cave' | 'outdoor' | 'cathedral' | 'tunnel'
export interface SfxOptions {
  /** Where it sounds: a place, or an entity it then follows. Without it, it is heard the same everywhere. */
  at?: Place | Entity
  /** 1 is as loud as that sound should be, which is right almost always; 0.5 is softer, 2 louder. */
  volume?: number
  /** 2 is an octave higher and twice as quick, 0.5 an octave lower. */
  pitch?: number
  /** How much pitch and loudness differ each time, 0..1. Every kind of sound has a fitting default. */
  vary?: number
  /** Goes on until you call stop() on what this returns, or the entity or scene is gone. Only sounds of places (river, rain) and names ending in _loop do so by themselves. */
  loop?: boolean
  /** Metres at which it can no longer be heard. Default 45; explosions carry further, footsteps less. It is loud up to about a twelfth of it, so far away things need a large one: a gun heard over 900 m has 3000. */
  range?: number
  /** Seconds to wait before it starts. */
  delay?: number
  /** Seconds to fade in. */
  fade?: number
  /** Which volume setting it belongs to. Default 'sfx'. */
  bus?: 'sfx' | 'ui' | 'voice' | 'ambience' | 'music'
  /** 0..10. When too much is playing, the lowest go first. */
  priority?: number
}
/** Something that people in the game may turn to. */
export interface Noise { name: string; time: number; x: number; y: number; z: number; volume: number; /** Its number, for whoever is gone must not be held here. */ who?: number }
/** One line of g.audio.log. */
export interface Heard { name: string; /** Seconds since the scene began. */ time: number; /** What the player hears, after distance: 0 is nothing. */ volume: number; at?: [number, number, number]; bus: Bus; from: 'library' | 'synth'; /** What was said, for voices. */ text?: string; /** Why it was not heard: 'far', 'busy', 'off'. */ lost?: string }

const dB = (v: number) => 10 ** (v / 20), NEVER = 1e9
/** Volume as people mean it: small numbers are still heard. */
export const soft = (v: number) => Math.max(0, v) ** 0.7
/** Gain a compressor adds on its own (Web Audio specification), which is taken out again. */
const makeup = (threshold: number, ratio: number) => dB(-0.6 * threshold * (1 - 1 / ratio))

/** Samples as the browser plays them. */
export function samples(c: BaseAudioContext, s: Float32Array[], rate = c.sampleRate) { const b = c.createBuffer(s.length, s[0].length, rate); s.forEach((x, i) => b.copyToChannel(x as any, i)); return b }
/** The wiring between the sounds and the speaker. Works live and for rendering to a file. */
export class Graph {
  readonly bus = {} as Record<Bus, GainNode>
  /** Sounds of the world pass here: pause and being under water work on it. */ readonly world: BiquadFilterNode; readonly worldGain: GainNode
  /** What is dulled under a roof: rain and wind. */ readonly roof: BiquadFilterNode
  readonly tune: BiquadFilterNode; readonly tuneGain: GainNode; readonly duck: GainNode
  readonly roomIn: GainNode; readonly roomOut: GainNode; readonly out: GainNode; readonly meter: AnalyserNode
  room?: ConvolverNode; private kind = ''; private rooms = new Map<string, AudioBuffer>()
  constructor(readonly ctx: BaseAudioContext) {
    const c = ctx, gain = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g }, low = () => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = -3; return f }
    for (const b of ['sfx', 'ui', 'voice', 'ambience', 'music', 'outside', 'aside', 'pad'] as Bus[]) this.bus[b] = gain()
    const mix = gain(), glue = c.createDynamicsCompressor(), fix = gain(1 / makeup(-10, 4)), clip = c.createWaveShaper(), half = gain(0.5)
    glue.threshold.value = -10; glue.ratio.value = 4; glue.knee.value = 0; glue.attack.value = 0.003; glue.release.value = 0.18
    const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i - 1024) / 512, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.23 * Math.tanh((a - 0.75) / 0.23)) } clip.curve = curve
    this.world = low(); this.worldGain = gain(); this.tune = low(); this.tuneGain = gain(); this.duck = gain(); this.roomIn = gain(); this.roomOut = gain(0); this.out = gain(); this.meter = c.createAnalyser(); this.meter.fftSize = 2048
    for (const b of ['sfx', 'voice', 'ambience'] as Bus[]) this.bus[b].connect(this.world)
    this.roof = low(); this.bus.outside.connect(this.roof).connect(this.bus.ambience); this.roomOut.connect(this.world); this.world.connect(this.worldGain).connect(mix); this.bus.ui.connect(mix); this.bus.aside.connect(mix) // what is said on a screen while the world is held
    this.bus.music.connect(this.tune).connect(this.tuneGain).connect(this.duck).connect(mix)
    mix.connect(this.out).connect(glue).connect(fix).connect(half).connect(clip); clip.connect(this.meter)
  }
  /** The last thing before the speaker. */
  get end(): AudioNode { return this.meter }
  setRoom(kind: Exclude<RoomKind, 'auto'>, longest: number, bank: Bank) {
    const c = this.ctx, r = ROOMS[kind], old = this.room, now = c.currentTime; this.kind = kind
    this.roomOut.gain.setTargetAtTime(0, now, 0.08); if (old) { this.room = undefined; setTimeout(() => { this.roomIn.disconnect(old); old.disconnect() }, 600) }
    if (!r || kind === 'none') return
    const use = (b: AudioBuffer, wait: number) => { const n = this.room = c.createConvolver(); n.normalize = false; n.buffer = b; this.roomIn.connect(n).connect(this.roomOut); this.roomOut.gain.setTargetAtTime(r[2], c.currentTime + wait, 0.1) }, had = this.rooms.get(kind)
    if (had) use(had, old ? 0.25 : 0); else bank.queue(['room', kind, c.sampleRate, longest], (s) => { const b = samples(c, s); this.rooms.set(kind, b); if (this.kind === kind && !this.room) use(b, 0.1) }, true)
  }
}

// ---- samples ----
export interface Take { key: string; /** Samples a second of what is made here. */ rate?: number; buffer?: AudioBuffer; /** Seconds of silence to skip. */ from: number; loop?: [number, number]; lib: boolean; /** How it is made, if it is no recording. */ order?: Order<'recipe'>; busy?: Promise<void>; bad?: boolean; folded?: AudioBuffer }
export interface Def extends Traits { name: string; takes: Take[]; gain: number; loops: boolean; last: number; at: number; /** The step it was last asked for, and on how many in a row. */ tick?: number; run?: number }

/** Something to be made. away: the thread beside the game has it. it: begun here. */
interface Job { order: Order; done: (got: any) => void; take?: Take; it?: Generator<void, any>; away?: boolean; /** Lent once more, to whoever has less to do. */ twice?: boolean }

/** Finds, decodes and synthesises samples, and keeps them. */
export class Bank {
  private defs = new Map<string, Def>(); private own = new WeakMap<object, Def>()
  private jobs: Job[] = []; /** Made when there is nothing better to do. */ private later: Job[] = []
  /** The game's own names for sounds. */ custom: Record<string, string | string[] | RecipeOptions | null> = {}
  constructor(readonly g: Game, readonly ctx: BaseAudioContext) {}

  /** What a name stands for: the game's own table, then the library, then the synthesiser. */
  def(name: string | RecipeOptions, where = 'g.sfx', loop = false): Def | undefined {
    if (typeof name !== 'string') { let d = this.own.get(name); if (!d) this.own.set(name, d = this.recipe('your recipe', name, 1)); return d }
    if (loop && !name.endsWith('_loop')) { const n = name + '_loop'; let r = this.defs.get(n); if (!r && !Object.hasOwn(this.custom, name) && (r = this.find(n, 0, true))) this.defs.set(n, r); if (r) return r }
    let d = this.defs.get(name); if (d) return d
    d = this.find(name, 0); if (d) { d.name = name; this.defs.set(name, d); return d }
    this.unknown(name, where); this.defs.set(name, d = { name, takes: [], gain: 1, loops: false, last: -1, at: -9 }); return d
  }
  private set = ''
  /** Interface sounds come in sets that suit the look of a game: '', 'retro', 'tech', 'wood', 'soft', 'dark'. */
  dress(set: string) { this.set = set; for (const n of [...this.defs.keys()]) if (n.startsWith('ui_')) this.defs.delete(n) }
  private find(name: string, deep: number, exact = false): Def | undefined {
    if (deep > 6) return
    if (Object.hasOwn(this.custom, name)) {
      const c = this.custom[name]
      if (c === null) return { name, takes: [], gain: 0, loops: false, last: -1, at: -9 }
      if (typeof c === 'string') { if (c !== name) { const d = this.find(c, deep + 1); if (d) return { ...d, ...traitsOf(name), name }; this.unknown(c, `sounds.${name}`) } }
      else if (Array.isArray(c)) { const all = c.map((x) => this.find(x, deep + 1) ?? (this.unknown(x, `sounds.${name}`), undefined)).filter((x): x is Def => !!x); if (all.length) return { ...all[0], ...traitsOf(name), name, takes: all.flatMap((d) => d.takes) } }
      else return { ...this.recipe(name, c, 3), ...traitsOf(name) }
    }
    if (name.startsWith('synth:')) { const n = name.slice(6), r = RECIPES[n] ?? RECIPES[ALSO[n]]; return r && this.recipe(n in RECIPES ? n : ALSO[n], r) }
    const a = this.g.assets, lib = a.has('sfx', name) ? [name, ...this.family(name)] : this.family(name)
    if (lib.length) return this.library(name, 'sfx', lib)
    for (const n of LIBRARY[name] ?? []) { const l = a.has('sfx', n) ? [n] : this.family(n); if (l.length) return this.library(name, 'sfx', l); if (a.has('ambience', n)) return this.library(name, 'ambience', [n]) }
    if (a.has('ambience', name)) return this.library(name, 'ambience', [name])
    if (this.set && RECIPES[`${name}_${this.set}`]) return this.recipe(name, RECIPES[`${name}_${this.set}`])
    if (RECIPES[name]) return this.recipe(name, RECIPES[name])
    if (exact) return
    const base = name.replace(/_?\d+$/, ''); if (base !== name) { const d = this.find(base, deep + 1); if (d && !this.g.tool.catalog?.sfx?.includes(name)) return d }
    if (ALSO[name]) { const d = this.find(ALSO[name], deep + 1); return d && ALSO[name] === 'fire' ? { ...d, once: undefined } : d }
    if (name.startsWith('footstep_')) return this.find('footstep_dirt', deep + 1)
  }
  /** Is there a sound of this name, recorded or made? */
  knows(name: string) { return this.defs.get(name)?.takes.length !== 0 && !!this.find(name, 0) }
  /** Is there a recording of it in the build? */
  has(name: string) { return this.g.assets.has('sfx', name) || this.family(name).length > 0 }
  /** sword_hit stands for sword_hit_1, sword_hit_2 … */
  family(name: string) { const p = name + '_'; return this.g.assets.names('sfx').filter((n) => n.startsWith(p) && /^\d+$/.test(n.slice(p.length))) }
  private library(name: string, kind: 'sfx' | 'ambience' | 'music', list: string[]): Def {
    const metas = list.map((n) => this.g.assets.meta(kind, n)!)
    return { name, gain: 1, loops: !!metas[0].loop, last: -1, at: -9, ...traitsOf(name), takes: list.map((n, i) => ({ key: `${kind}:${n}`, from: 0, lib: true, loop: metas[i].loopEnd ? [metas[i].loopStart ?? 0, metas[i].loopEnd] : undefined })) }
  }
  private recipe(name: string, r: RecipeOptions, takes = /^footstep/.test(name) ? 4 : /^(hit|impact|swing|block|land|splat|break|shot|explosion|growl|chirp)/.test(name) ? 3 : 1): Def {
    const full = resolve(r), level = -10 + 20 * Math.log10(clamp(full.volume ?? 0.35, 0.001, 1.6)), sr = this.rate(!!full.loop)
    return { name, gain: 1, loops: !!full.loop, last: -1, at: -9, ...traitsOf(name), takes: Array.from({ length: takes }, (_, i) => ({ key: `synth:${name}${i ? '#' + i : ''}`, from: 0, lib: false, rate: sr, loop: full.loop ? [0, 0] : undefined, order: ['recipe', full, sr, (full.seed ?? 1) + i * 101, level, full.loop] } as Take)) }
  }
  private unknown(name: string, where: string) {
    const lib: string[] = this.g.tool.catalog?.sfx ?? [], inside = lib.includes(name) || lib.some((n) => n.startsWith(name + '_') && /_\d+$/.test(n))
    if (inside) return report(new Error(`${where}: the sound "${name}" is in the library but not in this build, because your code puts its name together while running.\n  Fix: add it to your game: game({ assets: ['${name}${lib.includes(name) ? '' : '_*'}'], … }).`))
    const all = new Set([...Object.keys(RECIPES), ...Object.keys(ALSO), ...lib.map((n) => n.replace(/_\d+$/, '')), ...this.g.assets.names('sfx')]), near = closest(name, all, 5)
    report(new Error(`${where}: there is no sound called "${name}".\n  Fix: ${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}Search with ./geco find ${name.replace(/[_\d]+/g, ' ').trim()}, or describe your own: g.sfx({ wave: 'saw', freq: 800, to: 200, seconds: 0.2 }).`))
  }
  /** Makes a take ready to play. */
  load(t: Take, now = false, idle = false): Promise<void> | undefined {
    if (t.buffer || t.bad) return
    if (t.busy) { if (now) { const i = this.later.findIndex((j) => j.take === t); if (i >= 0) this.jobs.unshift(...this.later.splice(i, 1)); this.hurry(t) } return t.buffer ? undefined : t.busy }
    t.busy = new Promise<void>((done) => {
      if (t.order) {
        const job: Job = { take: t, order: t.order, done: (s: Float32Array[]) => { const b = t.buffer = samples(this.ctx, s, t.rate); if (t.loop) t.loop = [0, b.duration]; done() } }
        if (now) { this.jobs.unshift(job); this.hurry(t) } else (idle ? this.later : this.jobs).push(job)
      } else {
        const [kind, name] = [t.key.slice(0, t.key.indexOf(':')) as any, t.key.slice(t.key.indexOf(':') + 1)]
        this.g.assets.bytes(kind, name).then((b) => this.decode(b, kind === 'ambience' ? 24000 : 0)).then((b) => { t.buffer = b; if (!t.loop) t.from = Math.max(quietStart(b), this.g.assets.meta(kind as any, name)?.on ?? 0); done() })
          .catch((e) => { t.bad = true; report(new Error(`The sound "${name}" could not be decoded (${e?.message ?? e}).\n  Fix: save it again as an ordinary MP3 or WAV file.`)); done() })
      }
    })
    return t.buffer ? undefined : t.busy
  }
  /** Somebody plays it before it was made. A thread has done that in a moment, and the game goes on; where there is none it gets some milliseconds here. */
  private hurry(t: Take) { const j = this.jobs.find((x) => x.take === t); if (!j) return; if (j.away && !this.g.tool.hold) { if (j.twice || this.jobs.find((x) => x.away) === j) return /* a thread is at it */; j.twice = true /* it waits behind another one, which may take a second */ } if (this.g.tool.hold || !this.lend(j, true)) this.work(8, t) }
  private lend(j: Job, now = false) { return j.away = aside('sound', j.order, (got) => { if (got) this.made(j, got); else j.away = false }, [], now) }
  get busy() { return this.jobs.length }
  get idle() { return this.later.length }
  /** Synthesises for some milliseconds; `until`: this one, whoever else has it in hand. */
  work(ms: number, until?: Take) {
    const end = performance.now() + ms; this.next()
    for (;;) { const j = this.jobs.find((x) => until ? x.take === until : !x.away); if (!j) return; const r = (j.it ??= make(j.order)).next(); if (r.done) { this.made(j, r.value); if (until) return } if (performance.now() > end) return }
  }
  private next() { if (!this.jobs.some((x) => !x.away) && this.later.length) this.jobs.push(this.later.shift()!) }
  private made(j: Job, got: any) { const i = this.jobs.indexOf(j); if (i < 0) return; this.jobs.splice(i, 1); j.done(got) }
  /** Lets the thread beside the game do it, two at a time: so what is wanted soon still comes before the rest. False if it has to be done here: in tools, step by step and always alike, and where a page gets no thread. */
  hand(): boolean {
    if (this.g.tool.hold) return false
    for (let out = this.jobs.filter((x) => x.away).length; out < 2; out++) { this.next(); const j = this.jobs.find((x) => !x.away); if (!j) return true; if (!this.lend(j)) return false }
    return true
  }
  /** Samples a second for what is synthesised. A weak device works out no more than its speaker lets through, least for what sounds all the time. */
  rate(loops = false) { const own = this.ctx.sampleRate; return this.g.render?.quality?.name === 'low' ? Math.min(own, loops ? 24000 : 32000) : own }
  /** Decodes a file. Smaller devices keep long sounds at a lower rate, which saves most of the memory. */
  decode(data: Uint8Array, rate = 0): Promise<AudioBuffer> {
    const copy = () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, plain = () => this.ctx.decodeAudioData(copy())
    if (!rate || !/low|medium/.test(this.g.render.quality?.name)) return plain()
    try { return new OfflineAudioContext(1, 1, rate).decodeAudioData(copy()).catch(plain) } catch { return plain() /* a browser that only knows its own rate */ }
  }
  /** Adds other synthesis to the queue, such as the instruments of the music. */
  queue<K extends Order[0]>(order: Order<K>, done: (got: Made<K>) => void, first = false) { this.jobs[first ? 'unshift' : 'push']({ order: order as unknown as Order, done }) }
  /** A sound that was not made to loop, folded so that it can. */
  looped(t: Take): AudioBuffer {
    if (t.folded) return t.folded
    const b = t.buffer!, out: Float32Array[] = []; for (let c = 0; c < b.numberOfChannels; c++) out.push(seamless(b.getChannelData(c).subarray(Math.floor(t.from * b.sampleRate)) as Float32Array, b.sampleRate))
    const n = this.ctx.createBuffer(out.length, out[0].length, b.sampleRate); out.forEach((x, i) => n.copyToChannel(x as any, i)); return t.folded = n
  }
}
/** Fills in like, at every depth. */
export function resolve(r: RecipeOptions, deep = 0): RecipeOptions {
  if (deep > 8) return r
  const { like, ...own } = r; let base: RecipeOptions = {}
  if (like) { const b = RECIPES[like] ?? RECIPES[ALSO[like]]; if (!b) { report(new Error(`g.sfx({ like: '${like}' }): there is no built-in recipe called "${like}".\n  Fix: ${`Did you mean ${closest(like, Object.keys(RECIPES)).map((n) => `"${n}"`).join(' or ') || '"laser"'}?`}`)) } else base = resolve(b, deep + 1) }
  // Changing the pitch or length of a layered sound changes all its layers.
  const out: RecipeOptions = { ...base, ...own }
  if (like && base.layers && !own.layers) {
    const k = own.freq !== undefined ? own.freq as number / (firstFreq(base) || 440) : 1, len = own.seconds !== undefined ? own.seconds / longest(base) : 1
    if (k !== 1 || len !== 1) { delete out.freq; delete out.seconds; out.layers = base.layers.map((l) => stretch(l, k, len)) }
  }
  if (out.layers) out.layers = out.layers.map((l) => resolve(l, deep + 1))
  return out
}
const num = (f: any) => typeof f === 'number' ? f : undefined
const firstFreq = (r: RecipeOptions): number | undefined => num(r.freq) ?? r.layers?.map(firstFreq).find((x) => x)
const longest = (r: RecipeOptions): number => Math.max(r.seconds ?? 0, ...(r.layers ?? []).map((l) => (l.delay ?? 0) + longest(l)), 0.05)
const stretch = (r: RecipeOptions, k: number, len: number): RecipeOptions => ({ ...r, ...(num(r.freq) && r.wave !== 'crackle' ? { freq: num(r.freq)! * k } : {}), ...(num(r.to) ? { to: num(r.to)! * k } : {}), ...(r.cutoff ? { cutoff: Math.min(18000, r.cutoff * Math.sqrt(k)) } : {}), ...(r.cutoffTo ? { cutoffTo: Math.min(18000, r.cutoffTo * Math.sqrt(k)) } : {}), ...(r.seconds ? { seconds: r.seconds * len } : {}), ...(r.delay ? { delay: r.delay * len } : {}), ...(r.hold ? { hold: r.hold * len } : {}), ...(r.attack ? { attack: r.attack * len } : {}), ...(r.repeat ? { repeat: { ...r.repeat, every: r.repeat.every * len } } : {}), layers: r.layers?.map((l) => stretch(l, k, len)) })
/** MP3 files begin with some silence; how much depends on the browser. */
function quietStart(b: AudioBuffer) { const x = b.getChannelData(0), y = b.numberOfChannels > 1 ? b.getChannelData(1) : x, n = Math.min(x.length, b.sampleRate * 0.12); let i = 0; while (i < n && Math.abs(x[i]) < 0.0012 && Math.abs(y[i]) < 0.0012) i++; return i >= n ? 0 : Math.max(0, i / b.sampleRate - 0.0015) }

// ---- where a sound is ----
const _p = new Vector3(), _d = new Vector3(), _c = new Vector3()
/** A place in the world that sound comes from: distance, side, walls and room. */
export class Emitter {
  readonly in: GainNode; private lp?: BiquadFilterNode; private att?: GainNode; private pan?: StereoPannerNode; private hrtf?: PannerNode; private send?: GainNode
  readonly pos = new Vector3(); on?: Entity; dist = 0; heard = 1
  /** Walls between it and the ear, 0..1. */ walls = 0; private wall = 0; rayAt = 0
  /** Pitch change from flying towards or away from the ear. */ doppler = 1; private lastDist = -1; private set0 = true; private sent = new Float64Array(7)
  constructor(readonly m: Mixer, at: Place | Entity | undefined, bus: Bus, public range = 45) {
    const c = m.ctx; this.in = c.createGain()
    if (at === undefined) { this.in.connect(m.graph.bus[bus]); return }
    this.att = c.createGain(); let last: AudioNode = this.in
    if (m.rich) { this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = -3; last = last.connect(this.lp) }
    last.connect(this.att)
    if (m.hrtf) { const p = this.hrtf = c.createPanner(); p.panningModel = 'HRTF'; p.rolloffFactor = 0; this.att.connect(p).connect(m.graph.bus[bus]) }
    else { this.pan = c.createStereoPanner(); this.att.connect(this.pan).connect(m.graph.bus[bus]) }
    if (m.rich) { this.send = c.createGain(); last.connect(this.send).connect(m.graph.roomIn) }
    this.move(at); this.update(0)
  }
  move(at: Place | Entity) { if (at instanceof Entity) { this.on = at; this.pos.copy(at.pos) } else { this.on = undefined; toVec(at, this.pos, (x, z) => this.m.g.groundAt(x, z), 'g.sfx at') } }
  get gone() { return !!this.on && !this.on.alive && !this.on.tags.has('corpse') }
  /** How loud a place is, before it is set up: 0 when out of earshot. */
  static loudness(m: Mixer, p: Vector3, range: number) { const [d, near] = m.ear(p); return fall(d, Math.max(near, range / 12), range) }
  update(dt: number) {
    if (!this.att) return
    const m = this.m, c = m.ctx, now = c.currentTime
    if (this.on?.alive) { const o = this.on._ob; if (this.on.parent) o.getWorldPosition(this.pos); else this.pos.copy(o.position); if (this.set0 && !this.on.parent) this.pos.copy(this.on.pos) }
    const [d, near, side, back] = m.ear(this.pos, _d), g = fall(d, Math.max(near, this.range / 12), this.range); this.dist = d
    if (dt > 0) { this.wall = damp(this.wall, this.walls, 7, dt); const v = this.lastDist < 0 ? 0 : (d - this.lastDist) / dt; if (Math.abs(v) < 160) this.doppler = damp(this.doppler, clamp(343 / (343 + v * 1.3), 0.75, 1.3), 9, dt); this.lastDist = d }
    this.heard = g * (1 - 0.5 * this.wall); const t = this.set0 ? 0 : 0.03, to = (p: AudioParam, v: number, i: number) => { if (!t) p.value = v; else if (Math.abs(v - this.sent[i]) > Math.max(0.002, Math.abs(v) * 0.012)) p.setTargetAtTime(v, now, t); else return; this.sent[i] = v }
    to(this.att.gain, this.heard, 0); if (this.pan) to(this.pan.pan, side, 1)
    if (this.hrtf) { const p = this.hrtf; if (p.positionX) { to(p.positionX, _d.x, 2); to(p.positionY, _d.y, 3); to(p.positionZ, _d.z, 4) } else (p as any).setPosition(_d.x, _d.y, _d.z) }
    if (this.lp) to(this.lp.frequency, 20000 * (1 - 0.4 * back) * 0.035 ** this.wall * (1 - 0.55 * clamp(d / this.range)), 5)
    if (this.send) to(this.send.gain, Math.sqrt(g) * 0.9, 6)
    this.set0 = false
  }
  free() { const nodes = [this.in, this.lp, this.att, this.pan, this.hrtf, this.send]; for (const n of nodes) n?.disconnect() }
}
/** Full near the ear, then falling with distance, and nothing at all at the range. */
const fall = (d: number, near: number, range: number) => { if (d >= range) return 0; const x = d <= near ? 1 : near / (near + (d - near) * 0.85), e = clamp((range - d) / (range * 0.35)); return x * e * (2 - e) }

/** A sound that is playing. Keep it to stop or change it. */
export class Sound {
  private src?: AudioBufferSourceNode; private vol?: GainNode; emitter?: Emitter; def?: Def; bus: Bus = 'sfx'
  /** @internal */ _ends = NEVER; _gain = 1; _rate = 1; _priority = 4; _loop = false; _over = false; _birth = 0; _now = 0
  /** @internal Where it is. */ _at?: Entity | Vector3; /** @internal What goes round, and how: a loop lets go of all it is made of while nobody hears it, and is made again. */ _what?: Take; _how: SfxOptions = {}; private made = false
  /** True until it has ended or was stopped. */ playing = true
  constructor(private m: Mixer, readonly name: string) {}
  /** @internal */ _start(t: Take, o: SfxOptions, wait: number) {
    if (!this.playing) return
    const m = this.m, c = m.ctx, buffer = this._loop && !t.loop ? m.bank.looped(t) : t.buffer!, s = this.src = c.createBufferSource(), v = this.vol = c.createGain(), at = c.currentTime + wait, fade = o.fade ?? 0
    s.buffer = buffer; s.playbackRate.value = this._now = this._rate * m.slow; if (this._loop) { s.loop = true; if (t.loop) { s.loopStart = t.loop[0]; s.loopEnd = t.loop[1] } }
    v.gain.value = fade ? 0 : this._gain; if (fade) { v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(this._gain, at + fade) }
    this.emitter ??= new Emitter(m, this._at, this.bus, o.range ?? this.def?.range); s.connect(v).connect(this.emitter.in)
    const once = !this._loop && t.loop ? this.def?.once ?? 3 : 0; if (once) { s.loop = true; if (t.loop![1]) { s.loopStart = t.loop![0]; s.loopEnd = t.loop![1] } v.gain.setTargetAtTime(0, at + once * 0.65, once * 0.09) }
    s.start(at, this._loop ? (t.loop ? t.loop[0] + (o.at !== undefined ? fxRng.next() * 0.8 * (t.loop[1] - t.loop[0]) : 0) : 0) : once ? t.loop![0] : t.from); if (once) s.stop(at + once)
    this._ends = this._loop ? NEVER : m.time + wait + (once || (buffer.duration - t.from) / this._rate); s.onended = () => this._end()
  }
  /** Ends it, fading over some seconds so that it does not click. */
  stop(fade = 0.06) {
    if (this._over) return
    this._over = true; this.playing = false; const c = this.m.ctx, now = c.currentTime
    if (!this.src || !this.vol) return this._end()
    const g = this.vol.gain; if ((g as any).cancelAndHoldAtTime) (g as any).cancelAndHoldAtTime(now); else { g.cancelScheduledValues(now); g.setValueAtTime(this._gain, now) }
    g.setTargetAtTime(0, now, Math.max(0.004, fade / 4)); try { this.src.stop(now + Math.max(0.02, fade * 1.6)) } catch { /* had not started */ } this._ends = this.m.time + fade * 1.6 + 0.05
  }
  /** Changes it while it plays: { volume, pitch, at }. */
  set(o: { volume?: number; pitch?: number; at?: Place | Entity }) {
    if (o.volume !== undefined && !Number.isNaN(o.volume)) { this._gain = soft(o.volume) * (this.def?.gain ?? 1); if (!this._over) this.vol?.gain.setTargetAtTime(this._gain, this.m.ctx.currentTime, 0.03) }
    if (o.pitch !== undefined && o.pitch > 0) this._rate = clamp(o.pitch, 0.05, 16)
    if (o.at !== undefined) { if (this._at) this._at = o.at instanceof Entity ? o.at : toVec(o.at, this._at instanceof Vector3 ? this._at : new Vector3(), (x, z) => this.m.g.groundAt(x, z), 'g.sfx at'); this.emitter?.move(o.at) }
    return this
  }
  /** @internal How loud its place is where the players listen, 0 to 1. */
  get _loud() { const a = this._at; return a ? Emitter.loudness(this.m, a instanceof Entity ? a.parent ? a.place : a.pos : a, this._how.range ?? this.def?.range ?? 45) : 1 }
  /** @internal */ get _gone() { const a = this._at; return a instanceof Entity && !a.alive && !a.tags.has('corpse') }
  /** @internal A loop steps back: nobody hears it just now, or something else needs its place. */
  _rest() {
    const { src, vol, emitter, m } = this, now = m.ctx.currentTime; if (!src || this._over /* it fades out, and then it is gone */) return
    this.src = this.vol = this.emitter = undefined; m.sounds.delete(this); m.resting.add(this)
    src.onended = () => { src.disconnect(); vol!.disconnect(); emitter!.free() }; vol!.gain.cancelScheduledValues(now); vol!.gain.setTargetAtTime(0, now, 0.01); src.stop(now + 0.06)
  }
  /** @internal A loop begins, or goes on. */
  _wake() {
    const { m, _how: o } = this, t = this._what!, born = m.time, first = !this.made; this.made = true; m.resting.delete(this); m.sounds.add(this)
    const go = () => { if (this.playing && t.buffer) this._start(t, first ? o : { ...o, fade: 0.3 }, first ? Math.max(0, (o.delay ?? 0) + born - m.time) : 0); else { this.playing = false; m.sounds.delete(this) } }, p = m.bank.load(t, true); if (p) void p.then(go); else go()
  }
  /** @internal */ _update(dt: number) {
    this.emitter?.update(dt)
    const rate = this._rate * this.m.slow * (this._loop && this.emitter ? this.emitter.doppler : 1); if (this.src && Math.abs(rate - this._now) > 0.002 * rate) { this._now = rate; this.src.playbackRate.setTargetAtTime(rate, this.m.ctx.currentTime, 0.04) }
    if (this._loop && !this._over && this.emitter?.gone) this.stop(0.25)
    if (this.m.time > this._ends + 0.4) this._end()
  }
  /** @internal */ _end() { this._over = true; this.playing = false; this._ends = -1; if (this.src) { this.src.onended = null; try { this.src.stop() } catch { /* already */ } this.src.disconnect(); this.vol!.disconnect(); this.src = undefined } this.emitter?.free(); this.m.sounds.delete(this); this.m.resting.delete(this) }
}

const LIMITS: Record<string, number> = { low: 18, medium: 28, high: 44, ultra: 56 }
interface Ear { p: Vector3; f: Vector3; r: Vector3; u: Vector3; near: number; /** The end of a portal behind which it is. */ gate?: Gate }
const HEARER: { ear?: Ear; toward: Vector3; far: number; through: boolean } = { toward: new Vector3(), far: 0, through: false }
/** Everything that is playing, and the ear that hears it. */
export class Mixer {
  readonly graph: Graph; readonly bank: Bank; readonly sounds = new Set<Sound>(); /** Loops that nobody hears just now. */ readonly resting = new Set<Sound>(); readonly engines = new Set<{ _update(dt: number): void; stop(fade?: number): void }>(); readonly talk = new Set<{ readonly far: number; _update(dt: number): void; stop(): void }>(); readonly log: Heard[] = []
  /** Real seconds, or game seconds when the tools run the game. */ time = 0
  /** Playback speed in slow motion. */ slow = 1
  rich = true; hrtf = false; /** 1 when the ear is under a roof. */ cover = 0
  private ears: Ear[] = []; /** Those that hear through portals. */ private readonly beyond: Ear[] = []; private noted = new Set<string>()
  constructor(readonly g: Game, readonly ctx: BaseAudioContext) { this.graph = new Graph(ctx); this.bank = new Bank(g, ctx) }

  /** Distance, near radius, side -1..1 and how far behind 0..1 of a place, for the nearest screen. local gets its direction as seen by the camera. */
  ear(p: Vector3, local?: Vector3): [number, number, number, number] {
    const { ear: best, toward, far: d } = this.hearer(p)
    if (!best) return [0, 5, 0, 0]
    _p.copy(toward).sub(best.p); const l = _p.length(), k = l > 1e-3 ? 1 / l : 0, x = _p.dot(best.r) * k, y = _p.dot(best.u) * k, z = _p.dot(best.f) * k; if (local) local.set(x, y, -z).multiplyScalar(k ? 1 : 0); if (local && !k) local.set(0, 0, -1)
    return [d, best.near, clamp(x * 0.9 * clamp(d / 2.5) * (this.ears.length > 1 ? 0.4 : 1), -1, 1), clamp(-z) * clamp(d / 6)]
  }
  /** Who hears what sounds at a place: the nearest ear, or one that hears it through the opening of a portal. Then it comes from there, and from as far as the way through it is long. */
  private hearer(p: Vector3): { ear?: Ear; toward: Vector3; far: number; through: boolean } {
    const R = HEARER; R.ear = undefined; R.far = Infinity; R.through = false; R.toward.copy(p); for (const e of this.ears) { const d = e.p.distanceTo(p); if (d < R.far) { R.far = d; R.ear = e } }
    for (const e of this.beyond) { const c = e.gate!.before(p) > 0 && this.g.physics.gates?.inside(e.gate!, p, e.p, _c, Infinity); if (!c) continue; const d = e.p.distanceTo(c) + c.distanceTo(p); if (d < R.far) { R.far = d; R.ear = e; R.through = true; R.toward.copy(c) } } return R
  }
  /** Where the players listen from: a little in front of the camera, near what it looks at. Before a portal they have ears behind its other end as well. */
  listen() {
    const rigs = this.g.render.rigs; this.ears.length = 0
    for (const r of rigs) {
      const cam = r.three, f = new Vector3(), q = cam.quaternion, first = r.mode === 'first'; f.set(0, 0, -1).applyQuaternion(q)
      const focus = first ? 0 : clamp(Number.isFinite(r.focus) ? r.focus : 8, 0, 60), p = cam.position.clone().addScaledVector(f, focus * 0.75)
      this.ears.push({ p, f, r: new Vector3(1, 0, 0).applyQuaternion(q), u: new Vector3(0, 1, 0).applyQuaternion(q), near: 3.5 + focus * 0.45 })
    }
    this.beyond.length = 0; for (const x of this.g.physics.gates?.all ?? []) if (x.open) for (const e of this.ears) { const d = x.before(e.p); if (d > 0 && d < 30 && e.p.distanceTo(x.at) < 40) this.beyond.push({ p: x.place(e.p.clone()), f: x.way(e.f.clone()), r: x.way(e.r.clone()), u: x.way(e.u.clone()), near: e.near, gate: x.other }) }
  }
  /** @internal What sounded in the world just now and who made it, for people near by. It goes by the clock of the game, also where no loudspeaker had room for it: the log tells what was played, and that goes by the sound card. */ readonly noises: Noise[] = []
  /** @internal */ sounded(name: string, p: Vector3, volume: number, who?: Entity) { this.noises.push({ name, time: this.g.time, x: p.x, y: p.y, z: p.z, volume, who: who?.id }); if (this.noises.length > 24) this.noises.shift() }
  /** @internal */ note(h: Heard) { this.log.push(h); if (this.log.length > 4000) this.log.splice(0, 1000); return h }

  /** While the game is held the world is silent. What starts then and has no place in the world belongs to a screen, and is heard. */
  get held() { const { g } = this; return g.paused && !g.ui?.asking }
  /** A handle for a sound that something else plays. */
  silent(name: string) { const s = new Sound(this, name); s.playing = false; s._over = true; return s }
  play(name: string | RecipeOptions, o: SfxOptions = {}, where = 'g.sfx'): Sound {
    if (!this.ears.length) this.listen()
    const d = this.bank.def(name, where, o.loop)!, s = new Sound(this, d.name), bus = o.bus ?? d.bus ?? 'sfx'; s.def = d; s.bus = bus === 'sfx' && o.at === undefined && this.held ? 'ui' : bus; s._loop = o.loop ?? (d.loops && !d.once)
    if (!s._loop && ((this.g.net?.progress ?? 1) < 1 || this.g.attract?.rushing)) { s.playing = false; s._over = true; return s } // someone who joins late runs through what they missed in silence, and so does a clip up to its first picture
    if (d.name === 'fire' && o.loop === undefined && !this.noted.has('fire')) { this.noted.add('fire'); warn(`${where}('fire') is the sound of flames, and lasts three seconds.`, "For a gun use 'shot'. For a fire that goes on add { loop: true }.") }
    const ent = o.at instanceof Entity ? o.at : undefined, p = o.at === undefined ? undefined : ent ? ent.place : toVec(o.at as Place, new Vector3(), (x, z) => this.g.groundAt(x, z), `${where}('${d.name}') at`)
    const vary = o.vary ?? d.vary ?? (bus === 'sfx' ? 0.35 : 0), range = o.range ?? d.range ?? 45, near = p ? Emitter.loudness(this, p, range) : 1
    s._gain = soft(o.volume ?? 1) * d.gain * 10 ** (vary * (fxRng.next() * 2 - 1) * 2 / 20); s._rate = clamp((o.pitch ?? 1) * 2 ** (vary * (fxRng.next() * 2 - 1) * 1.6 / 12), 0.05, 16); s._priority = o.priority ?? d.priority ?? 4; s._birth = this.time
    s._at = ent ?? p; const t = this.pickTake(d), log = this.note({ name: d.name, time: +this.g.time.toFixed(3), volume: +(s._gain * near).toFixed(3), at: p ? [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] : undefined, bus, from: t?.lib ? 'library' : 'synth' }); if (p) this.sounded(d.name, p, s._gain * near, ent)
    const lost = (why: string) => { log.lost = why; log.volume = 0; s._over = true; s.playing = false; return s }
    if (!t || t.bad) return lost('off')
    if (Number.isNaN(s._gain + s._rate)) { warn(`${where}('${d.name}') was given NaN as volume or pitch.`, 'Check the numbers that feed it.'); return lost('off') }
    if (!s._loop && !near) return lost('far')
    // The same sound again within a moment only gets louder, it does not pile up.
    const tick = this.g.clock.tick, since = tick - (d.tick ?? -9); if (since) { d.run = since > 0 && since < 3 ? (d.run ?? 0) + since : 0; d.tick = tick }
    const gap = d.gap ?? 0.045; if (this.time - d.at < gap && !s._loop) { if (d.run! > 90 && !this.noted.has(d.name)) { this.noted.add(d.name); warn(`${where}('${d.name}') is called on every step, so most of the calls are not heard.`, 'Call it at the moment something happens, or start it once with { loop: true } and stop() it later.') } return lost('busy') }
    d.at = this.time
    const same = [...this.sounds].filter((x) => x.def === d && !x._over), limit = d.limit ?? 5
    if (t.lib) this.g.assets.used.add(t.key)
    if (s._loop) {
      s._what = t; s._how = o; this.resting.add(s); this.relieve(); if (this.resting.has(s)) void this.bank.load(t, false, true)
      // Many that began together are the torches of a level. Many that began one after the other were forgotten.
      const n = new Set([...this.sounds, ...this.resting].filter((x) => x.def === d && x._loop && x.playing).map((x) => x._birth)).size; if (n >= 24 && !this.noted.has(d.name)) { this.noted.add(d.name); warn(`${where}('${d.name}', { loop: true }) was started ${n} times and goes on each time.`, 'Start a loop once, keep what g.sfx returns, and call stop() on it.') }
      return s
    }
    if (same.length >= limit) same.sort((a, b) => a._birth - b._birth)[0].stop(0.04)
    if (!this.room(s._priority + near * Math.min(1, s._gain) * 3)) return lost('busy')
    this.sounds.add(s); if (d.duck) this.duck((t.buffer?.duration ?? 1) * 0.6, d.duck)
    const wait = Math.max(0, o.delay ?? 0), p0 = this.bank.load(t, true)
    if (!p0) { if (t.buffer) s._start(t, o, wait); else { this.sounds.delete(s); return lost('off') } }
    else { const born = this.time; p0.then(() => { if (!s.playing || !t.buffer) return this.sounds.delete(s); const late = this.time - born; if (late < wait + 0.25) s._start(t, o, Math.max(0, wait - late)); else { this.sounds.delete(s); s.playing = false } }) }
    return s
  }
  private weigh(x: Sound) { return x._priority + (x._loop ? x._loud : x.emitter?.heard ?? 1) * Math.min(1, x._gain) * 3 + (x._loop ? 2 : 0) }
  /** Is there room for something that weighs so much? What weighs less makes some. Loops have half of the places: a hall of torches may not swallow the steps in it. */
  private room(weight: number, loop = false) {
    const most = LIMITS[this.g.render.quality?.name] ?? 32, many = loop && [...this.sounds].filter((x) => x._loop).length >= most / 2; if (!many && this.sounds.size < most) return true
    let low: Sound | undefined; for (const x of this.sounds) if (!x._over && (x._loop || !many) && this.weigh(x) < weight) { weight = this.weigh(x); low = x } if (!low) return false; if (low._loop) low._rest(); else low.stop(0.04); return true
  }
  private turn = 0
  /** Loops out of earshot step back, and those that are heard go on, the loudest first. */
  private relieve() {
    this.turn = this.time + 0.25; for (const s of [...this.sounds, ...this.resting]) if (s._loop) if (s._gone) s.stop(0.25); else if (!s._loud) s._rest()
    for (const s of [...this.resting].sort((a, b) => this.weigh(b) - this.weigh(a))) if (s._loud && this.room(this.weigh(s) - 0.3, true)) s._wake()
  }
  private pickTake(d: Def): Take | undefined {
    const n = d.takes.length; if (n < 2) return d.takes[0]
    let i = Math.floor(fxRng.next() * n); if (i === d.last) i = (i + 1) % n
    if (!d.takes[i].buffer && d.takes.some((t) => t.buffer)) { this.bank.load(d.takes[i]); i = d.takes.findIndex((t, k) => t.buffer && k !== d.last); if (i < 0) i = d.takes.findIndex((t) => t.buffer) }
    d.last = i; return d.takes[i]
  }
  private ducked = 0; private depth = 0
  /** Turns the music down for a moment, to make room for something. */
  duck(seconds = 1, amount = 0.6) { this.ducked = Math.max(this.ducked, this.time + seconds); this.depth = Math.max(this.time < this.ducked ? this.depth : 0, clamp(amount)) }

  /** @internal once per frame */
  update(dt: number) {
    this.time += dt; this.listen(); if (this.time > this.turn) this.relieve()
    const slow = this.g.paused ? 1 : this.g.speed < 0.98 ? 0.62 + 0.38 * clamp(this.g.speed) : 1; this.slow = damp(this.slow, slow, 10, dt)
    const now = this.ctx.currentTime, d = this.time < this.ducked ? 1 - this.depth : 1; if (d === 1) this.depth = 0
    this.graph.duck.gain.setTargetAtTime(d, now, d < 1 ? 0.05 : 0.35)
    // Two walls checked per frame at most, each place a few times a second.
    const phys = this.g.physics, r = this.g.render.rigs[0], walls = this.rich && r && (r.mode === 'third' || r.mode === 'first' || r.mode === 'chase') && this.ears.length === 1 && !phys.dirty
    let left = walls ? 2 : 0
    for (const s of this.sounds) {
      const e = s.emitter
      if (left && e && s.playing && this.time > e.rayAt && e.heard > 0.02 && (s._loop || s._ends - this.time > 0.25) && e.dist > 2) { left--; e.rayAt = this.time + 0.22 + fxRng.next() * 0.1; const { ear, through } = this.hearer(e.pos), to = _p.copy(e.pos); to.y += 0.6; e.walls = through || phys.clear(ear!.p, to, e.on ? [e.on] : []) ? 0 : 1 }
      s._update(dt)
    }
    for (const e of this.engines) e._update(dt)
    for (const t of this.talk) t._update(dt)
  }
  /** Where the first player listens from. */
  get earAt(): Vector3 { return this.ears[0]?.p ?? _d.set(0, 0, 0) }
  stopWorld(fade = 0.2) { for (const s of [...this.sounds, ...this.resting]) if (s.bus !== 'ui' || s._loop) s.stop(fade); for (const e of this.engines) e.stop(fade); for (const t of [...this.talk]) t.stop() }
}
