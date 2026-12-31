// Music: tracks from the library that loop without a seam, pieces composed on the spot, changes on the beat, and layers that follow the action.
import type { Game } from '../game'
import { check, closest, fail, report, suggest, warn } from '../core/errors'
import { clamp } from '../core/math'
import { Band, Kit, type BandOptions } from './band'
import type { Note } from './compose'
import { hz } from './dsp'
import { echo } from './echo'
import { INSTRUMENTS } from './instruments'
import type { Mixer } from './mixer'
import { OVERLAY, STYLES, STYLE_ALSO } from './styles'

export type MusicStyle = 'orchestral' | 'battle' | 'dungeon' | 'folk' | 'pirate' | 'chiptune' | 'synthwave' | 'lofi' | 'techno' | 'horror' | 'jazz' | 'western' | 'ambient' | 'tribal' | 'puzzle' | 'heavymetal' | 'calm' | 'funk' | 'eastern' | 'winter' | (string & {})
export interface MusicOptions {
  /** Kind of music to compose. The list is in the docs. */
  style: MusicStyle
  /** How fierce it starts, 0 calm to 1 all out. Default 0.5. g.music.mood(x) changes it while it plays. */
  intensity?: number
  /** 'bright' or 'dark' turns the harmony to major or minor. Default as the style is. A number is taken as intensity. */
  mood?: 'bright' | 'dark' | number
  /** Keynote, such as 'D' or 'F#'. Each piece has its own. */
  key?: string
  /** Beats per minute. */
  tempo?: number
  /** Another piece in the same style: any number. Give each level its own. */
  seed?: number
}
export interface MusicPlayOptions {
  /** Seconds to cross-fade. Default 1.5. */
  fade?: number
  /** 1 is natural. */
  volume?: number
  /** Starts this many seconds into a library track. */
  from?: number
}
export interface MusicNoteOptions {
  /** How long it is held, in seconds, by whoever bows, blows or sings. Default 0.5. What is plucked or struck rings on by itself. */
  seconds?: number
  /** How hard it is played, 0 to 1. Default 0.7; 0 only gets it ready. */
  volume?: number
  /** Seconds from now. */
  delay?: number
  /** Where it stands: -1 left to 1 right. */
  pan?: number
}
/** g.music: call it to change the music, or use what is on it. */
export interface MusicPlayer {
  (name: string | MusicOptions | null, o?: MusicPlayOptions): void
  /** Follows the action, 0 calm to 1 fierce: layers come and go in a composed piece, a library track opens up and gains drums. Call it as often as you like. It rises within a second and settles over a few, unless you give seconds. */
  mood(level: number, seconds?: number): void
  /** A short flourish over the music, in its key: 'win', 'lose', 'discovery', 'danger'. */
  stinger(kind: 'win' | 'lose' | 'discovery' | 'danger'): void
  /** One note of one instrument, now: g.music.note('harp', 'E4'). A note is a name or a number, 60 is the C in the middle of a piano; drums need none. Who there is stands at MusicPartOptions.inst. Each is made or unpacked when it is asked for first: ask once with volume 0 while the scene is built. */
  note(inst: string, pitch?: string | number, o?: MusicNoteOptions): void
  /** @internal What it was given last: [name, options]. */ _asked(): unknown[]
  /** Beats since the piece began, with fractions: for things that move to the music. */ readonly beat: number
  /** Beats per minute, 0 when unknown. */ readonly bpm: number
  /** Name of the track or style that is playing. */ readonly now: string | null
  /** The notes of a composed piece between two beats, for rhythm games: { t (beat), d (length), p (pitch), v (loudness), part }. part picks an instrument or a role such as 'melody', 'bass', 'drum'. */ notes(from: number, to: number, part?: string): (Note & { part: string })[]
}

/** A library track, cut into stretches that are decoded as they are needed. */
export class Track {
  readonly out: GainNode; private low: BiquadFilterNode; private body: GainNode; private srcs = new Set<AudioBufferSourceNode>(); private pos: number; private at = 0; private frames?: { off: number[]; data: Uint8Array; sr: number; per: number }; private whole?: AudioBuffer; private busy = false; private off = false; private ready2: { b: AudioBuffer; from: number; len: number; pos: number }[] = []
  loop: [number, number]; /** Playback speed. */ rate = 1; ready = false; started = 0; /** Context time at which its first sample would have been heard. */ zero = 0
  constructor(private m: Mixer, readonly name: string, dest: AudioNode, o: MusicPlayOptions, mood: number) {
    const c = m.ctx, meta = m.g.assets.meta('music', name)!; this.out = c.createGain(); this.out.gain.value = 0; this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.Q.value = -3; this.body = c.createGain(); this.body.connect(this.low).connect(this.out).connect(dest); this.mood(mood, 0)
    this.loop = [meta.loopStart ?? 0, meta.loopEnd ?? meta.dur ?? 1e9]; this.pos = Math.min(o.from ?? 0, this.loop[1] - 1)
    m.g.assets.bytes('music', name).then(async (data) => { if (meta.cut) this.frames = split(data) ; if (!this.frames) { this.whole = await c.decodeAudioData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer); if (!meta.loopEnd) this.loop = [0, this.whole.duration] } await this.more(); this.ready = true }).catch((e) => { this.off = true; report(new Error(`The music "${name}" could not be decoded (${e?.message ?? e}).\n  Fix: save it again as an ordinary MP3 file.`)) })
  }
  /** Decodes the next stretch. */
  private async more() {
    if (this.busy || this.off || this.ready2.length > 1) return
    this.busy = true; const from = this.pos, end = this.loop[1], len = Math.min(this.frames ? 10 : 1e9, end - from), over = 0.06
    if (this.whole) this.ready2.push({ b: this.whole, from, len, pos: from })
    else { const f = this.frames!, sec = f.per / f.sr, a = Math.max(0, Math.floor(from / sec) - 2), z = Math.min(f.off.length - 1, Math.ceil((from + len + over) / sec) + 2), part = f.data.slice(f.off[a], f.off[z]), b = await this.m.ctx.decodeAudioData(part.buffer as ArrayBuffer); this.ready2.push({ b, from: from - a * sec, len, pos: from }) }
    this.pos = from + len >= end - 0.01 ? this.loop[0] : from + len; this.busy = false
  }
  begin(at: number) { this.at = this.started = at }
  play(until: number) {
    const c = this.m.ctx
    while (this.ready2.length && this.at < until) { // each stretch overlaps the next a little, where both are the same
      const { b, from, len, pos } = this.ready2.shift()!, s = c.createBufferSource(), g = c.createGain(), f = 0.03, at = Math.max(this.at, c.currentTime + 0.005); s.buffer = b; s.connect(g).connect(this.body)
      g.gain.setValueAtTime(this.at === this.started ? 1 : 0, at); if (this.at !== this.started) g.gain.linearRampToValueAtTime(1, at + f); g.gain.setValueAtTime(1, at + len / this.rate); g.gain.linearRampToValueAtTime(0, at + len / this.rate + f); s.playbackRate.value = this.rate
      s.start(at, from, len + f + 0.01); this.srcs.add(s); this.zero = at - pos / this.rate; s.onended = () => { s.disconnect(); g.disconnect(); this.srcs.delete(s) }; this.at = at + len / this.rate
    }
    this.more()
  }
  mood(m: number, seconds = 1.2) { const now = this.m.ctx.currentTime, t = Math.max(0.01, seconds / 3), k = clamp(m * 2); this.low.frequency.setTargetAtTime(2400 * (20000 / 2400) ** k, now, t); this.body.gain.setTargetAtTime(0.66 + 0.34 * k + Math.max(0, m - 0.5) * 0.24, now, t) }
  stop(at: number, fade: number) { this.off = true; const c = this.m.ctx; this.out.gain.cancelScheduledValues(at); this.out.gain.setTargetAtTime(0, at, Math.max(0.01, fade / 3.5)); setTimeout(() => { for (const s of this.srcs) try { s.stop() } catch { /* not started */ } this.out.disconnect(); this.body.disconnect() }, (at - c.currentTime + fade * 1.3 + 0.3) * 1000) }
}
/** Finds the frames of an MP3 file, each of which holds a fixed number of samples. */
function split(d: Uint8Array) {
  const RATE = [44100, 48000, 32000], KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]; let i = 0; if (d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33) i = 10 + (d[6] << 21 | d[7] << 14 | d[8] << 7 | d[9])
  const off: number[] = []; let sr = 44100
  while (i + 4 < d.length) { if (d[i] !== 0xff || (d[i + 1] & 0xfe) !== 0xfa) { if (off.length) break; i++; continue } const br = KBPS[d[i + 2] >> 4], r = RATE[d[i + 2] >> 2 & 3]; if (!br || !r) { i++; continue } sr = r; off.push(i); i += Math.floor(144000 * br / r) + (d[i + 2] >> 1 & 1) }
  if (off.length < 20) return
  const tag = String.fromCharCode(...d.subarray(off[0] + 36, off[0] + 40)); if (tag === 'Info' || tag === 'Xing') off.shift()
  return { off, data: d, sr, per: 1152 }
}

// Flourishes: [instrument, beat, length in beats, semitones above the keynote (or drum), loudness]
type Fl = [string, number, number, number, number][]
const chord = (inst: string, t: number, d: number, notes: number[], v: number): Fl => notes.map((n) => [inst, t, d, n, v])
const STINGERS: Record<string, { bpm: number; notes: Fl; seconds: number }> = {
  win: { bpm: 126, seconds: 4.2, notes: [...chord('brass', 0, 0.45, [-5, 0, 4], 0.85), ...chord('brass', 0.5, 0.2, [-5, 0, 4], 0.7), ...chord('brass', 0.75, 0.2, [-5, 0, 4], 0.75), ...chord('brass', 1, 0.9, [-4, 0, 3], 0.9), ...chord('brass', 2, 0.9, [-2, 2, 5], 0.9), ...chord('brass', 3, 3.6, [-5, 0, 4, 7], 1), ...chord('strings', 3, 3.8, [0, 7, 12, 16], 0.8), ['trumpet', 0, 0.45, 7, 0.9], ['trumpet', 0.5, 0.2, 7, 0.8], ['trumpet', 0.75, 0.2, 7, 0.8], ['trumpet', 1, 0.9, 8, 0.95], ['trumpet', 2, 0.9, 10, 0.95], ['trumpet', 3, 3.4, 12, 1], ['timpani', 0, 1, -24, 0.9], ['timpani', 1, 1, -28, 0.8], ['timpani', 2, 1, -26, 0.8], ['timpani', 2.75, 0.2, -24, 0.7], ['timpani', 3, 2, -24, 1], ['crash', 3, 4, 0, 0.8], ...[0, 4, 7, 12, 16, 19].map((n, i) => ['glock', 3 + i * 0.125, 1, n + 12, 0.7] as Fl[0])] },
  lose: { bpm: 72, seconds: 4.6, notes: [...chord('strings', 0, 1, [-9, -4, 0, 3], 0.7), ...chord('strings', 1, 1, [-10, -5, -1, 2], 0.65), ...chord('strings', 2, 3, [-12, -5, -2, 0], 0.7), ['horn', 0, 0.95, 3, 0.7], ['horn', 1, 0.95, 2, 0.65], ['horn', 2, 2.8, 0, 0.7], ['cello', 0, 1, -24, 0.7], ['cello', 1, 1, -17, 0.7], ['cello', 2, 3, -24, 0.8], ['timpani', 2, 2, -24, 0.7]] },
  discovery: { bpm: 104, seconds: 3.4, notes: [...[0, 4, 7, 11, 14, 19].map((n, i) => ['harp', i * 0.16, 1, n, 0.75] as Fl[0]), ...chord('strings', 0.9, 3, [0, 7, 11, 16], 0.6), ...[12, 16, 19, 24].map((n, i) => ['celesta', 1 + i * 0.25, 1.5, n, 0.7] as Fl[0]), ['flute', 1, 2.4, 19, 0.6]] },
  danger: { bpm: 120, seconds: 2.6, notes: [...chord('brass', 0, 2.6, [-24, -18, -12], 0.95), ...chord('tremolo', 0, 3.5, [12, 13, 18], 0.8), ['taiko', 0, 2, 0, 1], ['taiko', 0.25, 2, 0, 0.8], ['timpani', 0, 2, -24, 1]] },
}

/** The same flourish on the instruments of the style that is playing. */
const CHIP: Record<string, string> = { brass: 'chip2', strings: 'chip2', trumpet: 'chip', horn: 'chip', timpani: 'chipbass', cello: 'chipbass', crash: 'chip_snare', glock: 'chip', harp: 'chip2', celesta: 'chip', flute: 'chip', tremolo: 'chip2', taiko: 'chip_kick' }
const NEON: Record<string, string> = { brass: 'supersaw', strings: 'pad', trumpet: 'lead', horn: 'lead', timpani: 'synthbass', cello: 'synthbass', harp: 'pluck', celesta: 'pluck', glock: 'pluck', flute: 'lead', tremolo: 'supersaw', taiko: 'kick_808' }
const PLAYERS: Record<string, Record<string, string>> = { chiptune: CHIP, synthwave: NEON, techno: NEON }
const HELD: Record<string, number> = { strings: 0.5, brass: 0.2, trumpet: 0.15, horn: 0.25, cello: 0.4, flute: 0.2, tremolo: 0.5, chip: 0.03, chip2: 0.03, chipbass: 0.03, supersaw: 0.3, pad: 0.8, lead: 0.15, synthbass: 0.05 }
type Playing = { kind: 'band'; band: Band } | { kind: 'track'; track: Track }
/** What g.music talks to. */
export class Music {
  readonly player: MusicPlayer; readonly kit: Kit
  private cur?: Playing & { id: string; volume: number; t0: number; m0: number; fade: number; on: boolean }; private want = 0.5; private asked = false; /** What the game wanted to hear last. */ private last: unknown[] = []; /** @internal the game has music of some kind */ used = false; private drums?: Band
  constructor(readonly g: Game, readonly m: Mixer) {
    this.kit = new Kit(m.bank, m.ctx); const self = this
    const f = ((name, o = {}) => { this.asked = true; this.last = [name, o]; this.set(name, check(o, 'MusicPlayOptions', 'g.music') ?? {}) }) as MusicPlayer
    f.mood = (x, seconds) => { if (Number.isNaN(x)) return warn('g.music.mood(NaN) was ignored.', 'Pass 0 (calm) to 1 (fierce).'); const to = clamp(x), by = to - this.want; if (Math.abs(by) < 0.004) return; this.want = to; this.apply(seconds ?? (by > 0 ? 1.2 : 4.5)) }
    f._asked = () => this.last; f.stinger = (k) => this.stinger(k); f.note = (inst, pitch, o) => this.note(inst, pitch, o); f.notes = (a, b, part) => this.notes(a, b, part)
    Object.defineProperties(f, { beat: { get: () => self.beat }, bpm: { get: () => self.bpm }, now: { get: () => self.cur?.id ?? null } }); this.player = f
  }
  private apply(seconds?: number) { const c = this.cur; if (c?.kind === 'band') c.band.mood(this.want, seconds); else { c?.track.mood(this.want, seconds); this.drums?.mood(this.want, seconds) } }
  private set(name: string | MusicOptions | null, o: MusicPlayOptions) {
    if (name) this.used = true
    const { g, m } = this, fade = o.fade ?? 1.5, c = m.ctx
    if (name === null || name === undefined) { this.end(c.currentTime, fade); this.cur = undefined; return }
    const style = typeof name === 'object' ? { ...name } : undefined; let id: string
    if (style && typeof style.mood === 'number') { style.intensity ??= style.mood; delete style.mood } // as in g.music.mood(0.3)
    if (style) {
      check(style, 'MusicOptions', 'g.music'); const s = STYLES[style.style] ? style.style : STYLE_ALSO[style.style]; if (!s) return report(new Error(`g.music({ style: '${style.style}' }): there is no such style.\n  Fix: ${suggest(style.style, Object.keys(STYLES)) || `Choose one of: ${Object.keys(STYLES).join(', ')}.`}`))
      id = `${s}${style.seed !== undefined ? '#' + style.seed : ''}`; if (this.cur?.id === id) { if (style.intensity !== undefined) this.player.mood(style.intensity); return this.louder(o.volume ?? 1, fade) }
      const packs: string[] = g.tool.catalog?.data ?? [], gone = STYLES[s].parts.flatMap((p) => p.inst).filter((i) => packs.includes(`band_${i}`) && !g.assets.has('data', `band_${i}`)); if (gone.length) warn(`g.music({ style: '${style.style}' }) plays without its recorded instruments (${[...new Set(gone)].slice(0, 4).join(', ')} …), which sound far better.`, s !== style.style ? `Call the style by its own name: '${s}'.` : `Add the name of the style to your game: game({ assets: ['${s}'], … }).`)
      let key: number | undefined; if (style.key !== undefined) { const f = hz(style.key + '4'); if (Number.isNaN(f)) return report(new Error(`g.music({ key: '${style.key}' }) is not a note.\n  Fix: use a letter from A to G, with # or b if you like: 'D', 'F#', 'Bb'.`)); key = Math.round(69 + 12 * Math.log2(f / 440)) % 12 }
      if (style.intensity !== undefined) this.want = clamp(style.intensity)
      const bo: BandOptions = { seed: style.seed ?? STYLES[s].first ?? 1, key, bpm: style.tempo && Math.min(220, Math.max(40, style.tempo)), shade: style.mood as 'bright' | 'dark' | undefined, mood: this.want }
      this.swap(id, { kind: 'band', band: new Band(this.kit, s, bo, m.graph.bus.music) }, fade, o.volume ?? 1)
    } else {
      id = name as string; if (this.cur?.id === id) return this.louder(o.volume ?? 1, fade)
      if (!g.assets.has('music', id)) {
        const s = STYLES[id] ? id : STYLE_ALSO[id]; if (s) return this.set({ style: s }, o)
        const lib: string[] = g.tool.catalog?.music ?? []; if (lib.includes(id)) return report(new Error(`g.music('${id}'): that track is in the library but not in this build, because your code puts its name together while running.\n  Fix: add it to your game: game({ assets: ['${id}'], … }).`))
        const near = closest(id, [...lib, ...g.assets.names('music'), ...Object.keys(STYLES)], 4); return report(new Error(`g.music('${id}'): there is no music called "${id}".\n  Fix: ${near.length ? `Did you mean ${near.map((n) => `"${n}"`).join(', ')}? ` : ''}Search with ./geco find music, or have it composed: g.music({ style: 'orchestral' }).`))
      }
      this.swap(id, { kind: 'track', track: new Track(m, id, m.graph.bus.music, o, this.want) }, fade, o.volume ?? 1)
    }
    m.note({ name: id, time: +g.time.toFixed(3), volume: o.volume ?? 1, bus: 'music', from: style ? 'synth' : 'library' })
  }
  /** What plays already goes on, louder or softer. */
  private louder(volume: number, fade: number) { const c = this.cur!; if (c.volume === volume) return; c.volume = volume; if (c.on) for (const x of [c.kind === 'band' ? c.band : c.track, this.drums]) x?.out.gain.setTargetAtTime(volume, Math.max(this.m.ctx.currentTime, c.t0 + 0.01), fade / 4) }
  private old: (Playing & { fade: number })[] = []
  private swap(id: string, p: Playing, fade: number, volume: number) { if (this.cur?.on) this.old.push(this.cur); else if (this.cur) this.kill(this.cur, 0, 0.05); this.cur = { ...p, id, volume, fade, t0: 0, m0: 0, on: false } }
  private kill(p: Playing, at: number, fade: number) { p.kind === 'band' ? p.band.stop(at, fade) : p.track.stop(at, fade) }
  private end(at: number, fade: number) { for (const p of this.old) this.kill(p, at, fade); this.old = []; if (this.cur) this.kill(this.cur, at, fade); this.drums?.stop(at, fade); this.drums = undefined }
  private get live() { return this.m.ctx.state === 'running' && !this.g.tool.hold }
  get beat() { const c = this.cur; if (!c?.on) return 0; const t = this.live ? this.m.ctx.currentTime - c.t0 : this.m.time - c.m0; return Math.max(0, t) * this.bpm / 60 }
  get bpm() { const c = this.cur; return c?.kind === 'band' ? c.band.song.bpm : c ? this.g.assets.meta('music', c.id)?.bpm ?? 0 : 0 }
  /** @internal Beat that is heard at a moment of the sound card's clock, or undefined while nothing with a known beat plays. For a recording it is the beat of the recording. */
  _beatAt(at: number): number | undefined {
    const c = this.cur; if (!c?.on || !this.bpm) return; const beats = this.bpm / 60; if (c.kind === 'band') return Math.max(0, at - c.t0) * beats
    const m = this.g.assets.meta('music', c.id)!, len = c.track.loop[1] - c.track.loop[0]; let s = at - c.track.zero; if (s < c.track.loop[0] && at - c.t0 > 1) s += len; return Math.max(0, s - (m.beat ?? 0)) * beats
  }
  private notes(from: number, to: number, part?: string) { return this.cur?.kind === 'band' ? this.cur.band.notes(from, to, part) : [] }
  /** True when a flourish can take the place of a plain sound: its instruments are there. */
  can(kind: string) { const s = STINGERS[kind]; return !!s && s.notes.map(([inst, , , n, v]) => { const i = this.who(inst); return this.kit.get(i, INSTRUMENTS[i].drum ? 0 : this.base + n, v)?.buffer }).every((b) => b) }
  private who(inst: string) { return (this.cur?.kind === 'band' && PLAYERS[this.cur.band.song.style]?.[inst]) || inst }
  /** Gets the instruments of the flourishes ready while nothing else is going on. */
  practise() { for (const k of ['win', 'lose']) this.can(k) }
  private get base() { const c = this.cur, key = c?.kind === 'band' ? c.band.song.key : 0; return 60 + (key > 6 ? key - 12 : key) }
  stinger(kind: string) {
    const s = STINGERS[kind]; if (!s) return report(new Error(`g.music.stinger('${kind}'): there is no such flourish.\n  Fix: ${suggest(kind, Object.keys(STINGERS))}`))
    const base = this.base, at = this.m.ctx.currentTime + 0.05, out = this.m.ctx.createGain(); out.gain.value = 0.7; out.connect(this.m.graph.bus.ui); this.m.duck(s.seconds, 0.85)
    for (const [name, t, d, n, v] of s.notes) { const inst = this.who(name), p = INSTRUMENTS[inst].drum ? 0 : base + n, x = this.kit.get(inst, p, v, true); if (x?.buffer) this.kit.note(x, HELD[inst], at + t * 60 / s.bpm, d * 60 / s.bpm, p, v, out) }
    this.m.note({ name: `stinger ${kind}`, time: +this.g.time.toFixed(3), volume: 1, bus: 'music', from: 'synth' }); setTimeout(() => out.disconnect(), (s.seconds + 4) * 1000)
  }
  /** Where single notes are played: a hall of its own, so that they sound together. */ private stage?: GainNode
  private note(inst: string, pitch: string | number = 60, o: MusicNoteOptions = {}) {
    check(o, 'MusicNoteOptions', 'g.music.note'); const I = INSTRUMENTS[inst], { m } = this, c = m.ctx, midi = typeof pitch === 'number' ? pitch : Math.round(69 + 12 * Math.log2(hz(pitch) / 440))
    if (!I) fail(`g.music.note('${inst}'): nobody plays that.`, `${suggest(String(inst), Object.keys(INSTRUMENTS))} There are: ${Object.keys(INSTRUMENTS).join(', ')}.`); if (!(midi >= 0 && midi < 128)) fail(`g.music.note('${inst}', ${JSON.stringify(pitch)}) is not a note.`, "Use a letter from A to G with # or b and an octave: 'A4', 'F#3'; or a number: 60 is the C in the middle of a piano.")
    const v = clamp(o.volume ?? 0.7), x = this.kit.get(inst, I.drum ? 0 : midi, v || 0.7, true); if (!v) return; m.note({ name: `note ${inst}${I.drum ? '' : ` ${midi}`}`, time: +this.g.time.toFixed(3), volume: v, bus: 'music', from: this.g.assets.has('data', `band_${inst}`) ? 'library' : 'synth' }); if (!x?.buffer || c.state !== 'running') return
    if (!this.stage) { const out = this.stage = c.createGain(), wet = c.createGain(); out.gain.value = 0.75; wet.gain.value = 0.3; out.connect(m.graph.bus.music); wet.connect(m.graph.bus.music); this.kit.room('hall', (b) => { const e = echo(c, b, true); out.connect(e.in); e.out.connect(wet) }) }
    let to: AudioNode = this.stage; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); p.connect(this.stage); to = p } const s = this.kit.note(x, I.off, c.currentTime + Math.max(0.005, o.delay ?? 0), o.seconds ?? 0.5, I.drum ? 0 : midi, v, to); if (to !== this.stage) s.addEventListener('ended', () => to.disconnect())
  }
  private practised = false
  /** When the next bar of what is playing begins. */
  private nextBar(p: Playing, after: number) {
    if (p.kind === 'band') { const b = p.band, bar = b.beat * b.song.meter; return b.start + Math.ceil((after - b.start) / bar) * bar }
    const m = this.g.assets.meta('music', p.track.name); if (!m?.bpm) return after
    const bar = 60 / m.bpm * (m.meter ?? 4), t0 = p.track.zero + (m.beat ?? 0); return t0 + Math.ceil((after - t0) / bar) * bar
  }
  /** Drums join a library track above the middle of the scale, in its own time. */
  private heat(until: number) {
    const p = this.cur, m = p?.kind === 'track' && p.on ? this.g.assets.meta('music', p.track.name) : undefined
    if (!m?.bpm || !m.drums || (this.want < 0.56 && !this.drums)) return
    if (!this.drums) this.drums = new Band(this.kit, 'drums', { bpm: m.bpm, mood: this.want }, this.m.graph.bus.music, OVERLAY[m.drums])
    const d = this.drums; if (!d.ready) return
    if (!d.start) { d.start = this.nextBar(p!, this.m.ctx.currentTime + 0.15); d.out.gain.value = p!.volume } else { const bar = 240 / m.bpm, off = ((this.nextBar(p!, d.start - 0.02) - d.start) % bar + bar) % bar; if (off > 0.004 && off < bar - 0.004) d.start += off > bar / 2 ? off - bar : off }
    d.play(until)
  }

  /** @internal What the game asked for in the scene that ends says nothing about the next: what goes on playing calms down. */ _left() { this.asked = false; this.player.mood(0.5) }
  /** @internal the music the game's description asks for in this scene */
  _scene() {
    const want = this.g.config.music, { asked } = this; if (asked || want === undefined) return
    const one = typeof want === 'string' || (want && typeof (want as any).style === 'string'), n = one ? want as any : (want as any)[this.g.sceneName]; if (n !== undefined) this.set(n, {})
  }
  /** @internal */ _frame() {
    const c = this.m.ctx, now = c.currentTime, p = this.cur; if (!p) { return }
    if (!p.on) { // wait for its notes, then come in on the beat of the one before
      if (!(p.kind === 'band' ? p.band.ready : p.track.ready)) return
      let at = now + 0.08; const prev = this.old.at(-1); if (prev) { const t = this.nextBar(prev, now + 0.1); if (t - now < 3) at = t }
      const first = !this.old.length, fade = p.fade; for (const o of this.old) this.kill(o, at, fade); this.old = []; this.drums?.stop(at, fade); this.drums = undefined; const node = p.kind === 'band' ? p.band : p.track, out = node.out.gain
      if (p.kind === 'band') p.band.start = at; else p.track.begin(at)
      out.setValueAtTime(first ? p.volume : p.volume * 0.35, at); if (!first) out.setTargetAtTime(p.volume, at, fade / 4); p.on = true; p.t0 = at; p.m0 = this.m.time
    }
    if (!this.practised && !this.m.bank.busy && now - p.t0 > 2) { this.practised = true; this.practise() }
    const until = now + 0.7; if (p.kind === 'band') p.band.play(until); else { p.track.play(until); this.heat(until) }
  }
}
