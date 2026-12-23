// Plays a score: gets each instrument's notes from the library or the synthesiser, and mixes them with room, echo and layers that follow the mood.
import type { AssetMeta } from '../core/assets'
import { clamp, smooth } from '../core/math'
import { compose, type Note, type Part, type Song } from './compose'
import { cook, Dice, midiHz, polish } from './dsp'
import { INSTRUMENTS } from './instruments'
import { Bank, impulse, samples } from './mixer'
import { STYLES, type PartDef, type Style } from './styles'

/** One note that can be played: where it lies in a buffer and how to hold it. */
interface Voice { buffer?: AudioBuffer; root: number; from: number; length: number; hold?: [number, number]; gain: number; /** A neighbouring recording of one player or section, for width. */ other?: Voice }
type Pack = { buffer?: AudioBuffer; shift: number; notes: [number, number, number, number, number][] }
/** Notes of all instruments, made or decoded once. */
export class Kit {
  private voices = new Map<string, Voice>(); private packs = new Map<string, Pack>(); private rooms = new Map<string, AudioBuffer>()
  constructor(readonly bank: Bank, readonly ctx: BaseAudioContext) {}
  private pack(inst: string): Pack | undefined {
    let p = this.packs.get(inst); if (p) return p
    const m = this.bank.g.assets.meta('data', `band_${inst}`) as AssetMeta | undefined; if (!m) return
    this.packs.set(inst, p = { shift: 0, notes: m.notes }); const pack = p
    this.waiting++; this.bank.g.assets.bytes('data', `band_${inst}`).then((b) => this.bank.decode(b, 32000)).then((b) => {
      const x = b.getChannelData(0), n = Math.min(x.length, Math.round(b.sampleRate * 0.16)); let at = 0; for (let i = 0; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i // a click at 50 ms shows how much silence this browser put in front
      pack.shift = Math.abs(x[at]) > 0.1 ? at / b.sampleRate - 0.05 : 0; pack.buffer = b
    }).catch(() => { this.packs.set(inst, { shift: 0, notes: [] }) }).finally(() => { this.waiting-- })
    return p
  }
  /** Notes still being made. */ waiting = 0
  /** The nearest note there is; made if need be. */
  get(inst: string, midi: number, v: number, first = false): Voice | undefined {
    const I = INSTRUMENTS[inst]; if (!I) return
    const p = this.pack(inst)
    if (p) {
      if (!p.buffer || !p.notes.length) return
      const drums = I.drum || midi === 0, near = drums ? [p.notes[this.turn++ % p.notes.length]] : [...p.notes].sort((a, b) => Math.abs(a[0] - midi) - Math.abs(b[0] - midi)), voice = (n: Pack['notes'][0]): Voice => ({ buffer: p.buffer, root: drums ? midi : n[0], from: n[1] + p.shift, length: n[2], hold: n[4] ? [n[3] + p.shift, n[4] + p.shift] : undefined, gain: 1 }), v = voice(near[0]); if (near[1] && Math.abs(near[1][0] - midi) < 8) v.other = voice(near[1]); return v
    }
    const every = I.every ?? 3, root = I.drum ? 60 : 60 + Math.round((midi - 60) / every) * every, soft = I.soft && v < 0.55 ? 1 : 0, key = `${inst}/${root}/${soft}`; let x = this.voices.get(key)
    if (!x) {
      this.voices.set(key, x = { root: I.drum ? midi : root, from: 0, length: 0, gain: 1 }); const voice = x, sr = this.bank.rate(); this.waiting++
      this.bank.queue((function* () { const s = yield* polish(yield* cook(I.make(midiHz(root), soft ? 0.4 : 0.85), sr, root + 1), sr, I.level - (soft ? 5 : 0)); yield; if (I.hold) round(s, sr, I.hold); return s })(), (s) => {
        const b = samples(this.ctx, s, sr); voice.buffer = b; voice.length = b.duration; if (I.hold) voice.hold = [I.hold[0], Math.min(I.hold[1], b.duration - 0.01)]; this.waiting--
      }, first)
    }
    return I.drum ? { ...x, root: midi } : x
  }
  private turn = 0; private dice = new Dice(5)
  /** Plays one note. */
  note(x: Voice, off: number | undefined, at: number, long: number, midi: number, v: number, dest: AudioNode) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), rate = x.root && midi ? 2 ** ((midi - x.root) / 12) : 1 + this.dice.bi() * 0.012, loud = x.gain * (Math.min(1, v) / 0.85) ** 1.5
    s.buffer = x.buffer!; s.playbackRate.value = rate; g.gain.value = loud; s.connect(g).connect(dest); let end = at + x.length / rate
    if (x.hold && off !== undefined) { s.loop = true; s.loopStart = x.hold[0]; s.loopEnd = x.hold[1]; end = at + long + off * 1.6 } else if (off !== undefined) end = Math.min(end, at + long + off * 1.6)
    if (off !== undefined && at + long < at + x.length / rate || s.loop) { g.gain.setValueAtTime(loud, at + long); g.gain.setTargetAtTime(0, at + long, off! / 3.2) }
    s.start(at, x.from); s.stop(Math.max(at + 0.02, end)); s.onended = () => { s.disconnect(); g.disconnect() }; return s
  }
  /** The echo of a room, given to `use` at once or as soon as it is made. */
  room(kind: Style['space'][0], use: (b: AudioBuffer) => void) { const had = this.rooms.get(kind); if (had) { use(had); return } this.waiting++; this.bank.queue(impulse(kind, this.ctx.sampleRate, 3.4), (s) => { const b = samples(this.ctx, s); this.rooms.set(kind, b); this.waiting--; use(b) }, true) }
}
/** Makes the end of a held stretch flow into its beginning. */
function round(ch: Float32Array[], sr: number, [a, b]: [number, number]) {
  const e = Math.min(ch[0].length - 1, Math.round(b * sr)), n = e - Math.round(a * sr), f = Math.min(Math.round(0.35 * sr), n >> 1, e - n)
  for (const x of ch) for (let i = 0; i < f; i++) { const t = (i + 1) / f, k = e - f + i; x[k] = x[k] * Math.cos(t * Math.PI / 2) + x[k - n] * Math.sin(t * Math.PI / 2) }
}

/** Beats on paper to beats as they are played, with the swing of the style. */
export const swung = (t: number, [u, s]: [number, number]) => { const w = u * 2, k = Math.floor(t / w + 1e-6), x = t / w - k; return (k + (x < 0.5 ? x * 2 * s : s + (x - 0.5) * 2 * (1 - s))) * w }
/** How loud a part is at a mood; below 0.004 it is not played. */
export const loudness = (d: PartDef, m: number) => { const [a, b] = d.mood ?? [0, 1]; return (d.gain ?? 0.6) * (a <= 0 ? 1 : smooth(a - 0.08, a + 0.08, m)) * (b >= 1 ? 1 : 1 - smooth(b - 0.08, b + 0.08, m)) }
interface Strip { /** Turned down while its player misses. */ ease: number; part: Part; gain: GainNode; cut?: BiquadFilterNode; at: number; /** When each plucked note was last played, and on which of two takes the next one is. */ last: Map<number, number>; flip: boolean }
export interface BandOptions { seed?: number; key?: number; bpm?: number; shade?: 'bright' | 'dark'; mood?: number; /** Only these instruments, to check one by itself. */ solo?: string[]; /** A finished song with its own course, [beat, mood], instead of a piece that goes on for ever. */ score?: Song; plan?: [number, number][]; /** 0.75 is slower. */ rate?: number }
/** A composed piece that is playing. */
export class Band {
  song: Song; readonly out: GainNode; readonly style: Style
  /** Context time of the first beat of this time through. */ start = 0
  private strips: Strip[] = []; private next?: Song; private bus: { dry: GainNode; pump: GainNode; room: GainNode; echo: GainNode }; private nodes: AudioNode[] = []; private level: number; private dice = new Dice(9); private playing = new Set<AudioBufferSourceNode>(); private spread = new Map<Strip, AudioNode[]>(); /** Uses two takes for chords of strings, brass and voices. */ wide = true
  constructor(readonly kit: Kit, name: string, readonly o: BandOptions, dest: AudioNode, own?: Style) {
    const c = kit.ctx, S = this.style = own ?? STYLES[name]; this.song = o.score ?? compose(name, o, S); this.level = o.plan?.[0][1] ?? o.mood ?? 0.5
    const g = (v = 1) => { const n = c.createGain(); n.gain.value = v; this.nodes.push(n); return n }
    this.out = g(0); this.out.connect(dest); const main = this.main = g(this.swell(this.level))
    // mastering: lows and highs, the width, then a compressor that holds the players together (what it adds by itself is taken out)
    const lo = c.createBiquadFilter(), hi = c.createBiquadFilter(), press = c.createDynamicsCompressor(), [th, ratio] = S.press ?? [-18, 2], back = this.back = g(); this.pressed = (S.out ?? 1) * 10 ** (0.6 * th * (1 - 1 / ratio) / 20); back.gain.value = this.pressed * (0.8 + 0.4 * this.level); lo.type = 'lowshelf'; lo.frequency.value = 140; lo.gain.value = S.tone?.[0] ?? 0; hi.type = 'highshelf'; hi.frequency.value = 3800; hi.gain.value = S.tone?.[1] ?? 0; press.threshold.value = th; press.ratio.value = ratio; press.knee.value = 0; press.attack.value = 0.012; press.release.value = 0.16; back.connect(this.out); press.connect(back); this.nodes.push(lo, hi, press); let last: AudioNode = main.connect(lo).connect(hi)
    if (S.wide) { const split = c.createChannelSplitter(2), join = c.createChannelMerger(2); for (const i of [0, 1]) for (const j of [0, 1]) { const x = g((1 + (i === j ? S.wide : -S.wide)) / 2); split.connect(x, i); x.connect(join, 0, j) } last.connect(split); last = join; this.nodes.push(split, join) }
    last.connect(press)
    const dry = g(), pump = g(), room = g(), echo = g(); dry.connect(main); pump.connect(main); this.bus = { dry, pump, room, echo }
    const conv = c.createConvolver(); conv.normalize = false; kit.room(S.space[0], (b) => { conv.buffer = b }); const wet = g(S.space[1]), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; room.connect(hp).connect(conv).connect(wet).connect(main); this.nodes.push(conv, hp)
    if (S.echo) { const d = c.createDelay(2), f = c.createBiquadFilter(), fb = g(S.echo[1]); f.type = 'lowpass'; f.frequency.value = 3200; d.delayTime.value = Math.min(1.9, S.echo[0] * this.beat); echo.connect(d).connect(f).connect(fb).connect(d); const side = c.createStereoPanner(); side.pan.value = 0.25; f.connect(side).connect(main); const eg = g(0.35); f.connect(eg).connect(room); this.nodes.push(d, f, side) }
    this.wire(); this.prepare()
  }
  private main: GainNode; private back: GainNode; private pressed = 1; private swell(m: number) { return (this.style.gain ?? 1) * (0.8 + 0.35 * m) }
  /** Beats played before this time through. */ private before = 0
  private following() { return this.next ??= compose(this.song.style, { ...this.o, seed: this.song.seed, key: this.song.key, bpm: this.song.bpm, pass: this.song.pass + 1 }, this.style) }
  /** Notes between two beats counted from the very beginning, in this time through and the next. */
  notes(from: number, to: number, part?: string) {
    const len = this.song.bars * this.song.meter, out: (Note & { part: string })[] = [], take = (s: Song, off: number) => { for (const p of s.parts) if (!part || p.inst === part || p.def.role === part) for (const n of p.notes) if (n.t + off >= from && n.t + off < to) out.push({ ...n, t: n.t + off, part: p.inst }) }
    take(this.song, this.before); if (to > this.before + len) take(this.following(), this.before + len); return out.sort((a, b) => a.t - b.t)
  }
  /** Builds a strip on the mixing desk for every part. */
  private wire() {
    const c = this.kit.ctx
    for (const part of this.song.parts) {
      const d = part.def, gain = c.createGain(), pan = c.createStereoPanner(); gain.gain.value = this.loud(part, this.level); pan.pan.value = d.pan ?? 0; let last: AudioNode = gain, cut: BiquadFilterNode | undefined
      if (d.cut) { cut = c.createBiquadFilter(); cut.type = 'lowpass'; cut.Q.value = 1; cut.frequency.value = d.cut[0] * (d.cut[1] / d.cut[0]) ** this.level; last = last.connect(cut); this.nodes.push(cut) }
      if (d.role === 'pad' || d.role === 'arp' || d.role === 'comp') { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = d.role === 'pad' ? 150 : 120; last = last.connect(f); this.nodes.push(f) }
      last.connect(pan); pan.connect(d.pump ? this.bus.pump : this.bus.dry); this.nodes.push(gain, pan)
      for (const [send, amount] of [['room', d.room], ['echo', d.echo]] as const) if (amount) { const s = c.createGain(); s.gain.value = amount; pan.connect(s).connect(this.bus[send]); this.nodes.push(s) }
      this.strips.push({ part, gain, cut, at: 0, last: new Map(), flip: false, ease: 1 })
    }
  }
  private loud(p: Part, m: number) { return this.o.solo && !this.o.solo.includes(p.inst) ? 0 : loudness(p.def, m) }
  /** Asks for every note of the piece, those needed first in front. */
  private prepare() {
    const list = this.song.parts.flatMap((p) => p.notes.map((n) => ({ t: n.t, i: p.inst, p: n.p, v: n.v }))).sort((a, b) => a.t - b.t); for (const n of list) this.kit.get(n.i, n.p, n.v)
  }
  /** True when the first bars can be played. */
  get ready() { return this.has(0) }
  /** Are the notes there for two bars from a beat on? */
  has(from: number) { const end = from + this.song.meter * 2; return this.song.parts.every((p) => p.notes.every((n) => n.t < from || n.t >= end || !!this.kit.get(p.inst, n.p, n.v)?.buffer)) }
  get beat() { return 60 / this.song.bpm / (this.o.rate ?? 1) }
  /** Beats, with the swing of the style, to seconds. */
  time(t: number) { return this.start + swung(t, this.song.swing) * this.beat }
  /** Changes how fierce it is, over some seconds. */
  mood(m: number, seconds = 1.2, at = this.kit.ctx.currentTime) { this.level = clamp(m); this.main.gain.setTargetAtTime(this.swell(this.level), at, seconds / 3); this.back.gain.setTargetAtTime(this.pressed * (0.8 + 0.4 * this.level), at, seconds / 3); for (const s of this.strips) { s.gain.gain.setTargetAtTime(this.loud(s.part, this.level) * s.ease, at, seconds / 3); if (s.cut) s.cut.frequency.setTargetAtTime(s.part.def.cut![0] * (s.part.def.cut![1] / s.part.def.cut![0]) ** this.level, at, seconds / 3) } }
  private levelAt(t: number) { const p = this.o.plan; if (!p) return this.level; let l = p[0][1]; for (const [b, v] of p) if (b <= t + 1e-6) l = v; return l }
  /** The parts one of these is true for step back, or return: what a player misses is not heard. */
  ease(which: (d: PartDef) => boolean, to: number, seconds = 0.05) { for (const s of this.strips) if (which(s.part.def) && s.ease !== to) { s.ease = to; s.gain.gain.setTargetAtTime(this.loud(s.part, this.level) * to, this.kit.ctx.currentTime, seconds / 3) } }
  private turned = 0
  /** Goes on from a beat, which is heard at a moment of the sound card. */
  seek(beat: number, at: number) {
    this.hush(0.02); this.start = 0; this.start = at - this.time(beat); for (const s of this.strips) { s.at = s.part.notes.findIndex((n) => n.t >= beat - 1e-6); if (s.at < 0) s.at = s.part.notes.length; s.last.clear() }
    if (this.o.plan) { const l = this.levelAt(Math.max(0, beat)); for (const n of [this.main.gain, this.back.gain, ...this.strips.map((s) => s.gain.gain)]) n.cancelScheduledValues(0); this.mood(l, 0.02); this.turned = this.o.plan.findIndex(([b]) => b > beat); if (this.turned < 0) this.turned = 99 }
    this.bus.pump.gain.cancelScheduledValues(0); this.bus.pump.gain.value = 1
  }
  /** Stops all that sounds or is about to. */
  hush(seconds = 0.05) { const at = this.kit.ctx.currentTime + seconds; for (const s of this.playing) try { s.stop(at) } catch { /* not started */ } }
  /** Sends all notes up to a moment to the sound card. */
  play(until: number) {
    const c = this.kit.ctx, end = this.song.bars * this.song.meter, plan = this.o.plan
    while (plan && plan[this.turned] && this.time(plan[this.turned][0]) < until) { const [b, l] = plan[this.turned++]; this.mood(l, 0.15, Math.max(c.currentTime, this.time(b) - 0.04)) }
    for (const s of this.strips) {
      const notes = s.part.notes, d = s.part.def; if (!plan && this.loud(s.part, this.level) < 0.004 && s.gain.gain.value < 0.004) { while (s.at < notes.length && this.time(notes[s.at].t) < until) s.at++; continue }
      for (; s.at < notes.length; s.at++) {
        const n = notes[s.at], I = INSTRUMENTS[s.part.inst], at = (I.peak && d.role === 'leadin' ? this.time(n.t + n.d) - I.peak : this.time(n.t)) + (d.hum ? this.dice.bi() * d.hum : 0); if (at >= until) break
        if (plan && this.loud(s.part, this.levelAt(n.t)) < 0.004) continue
        const x = this.kit.get(s.part.inst, n.p, n.v); if (!x?.buffer || at < c.currentTime - 0.06) continue
        const when = Math.max(at, c.currentTime), long = n.d * this.beat
        // A section recorded as one point is spread out by a second take on the other side.
        if (x.other && this.wide && (d.role === 'pad' || d.role === 'comp') && x.hold) { let e = this.spread.get(s); if (!e) { e = [-0.8, 0.8].map((p) => { const q = c.createStereoPanner(); q.pan.value = p; q.connect(s.gain); this.nodes.push(q); return q }); this.spread.set(s, e) } this.note(x, I.off, when, long, n.p, n.v * 0.82, e[0]); this.note(x.other, I.off, when + 0.012, long, n.p + 0.04, n.v * 0.78, e[1]) }
        else { // a note that comes again soon is played on another take, as no hand plucks twice the same
          const again = !I.drum && !x.hold && !!x.other && at - (s.last.get(n.p) ?? -9) < 0.9; if (!I.drum && !x.hold) s.last.set(n.p, at); if (again) s.flip = !s.flip
          this.note((d.id === 'r' || (again && s.flip)) && x.other ? x.other : x, I.off, when, long, n.p, n.v * (x.hold ? 1 : 1 + this.dice.bi() * 0.08), s.gain)
        }
        if (this.style.pump && s.part.inst.startsWith('kick')) { const p = this.bus.pump.gain; p.setValueAtTime(1 - this.style.pump * Math.min(1, this.loud(s.part, this.levelAt(n.t)) * 1.2), Math.max(at, c.currentTime)); p.linearRampToValueAtTime(1, Math.max(at, c.currentTime) + Math.min(0.3, this.beat * 0.8)) }
      }
    }
    if (this.o.score) return
    if (this.time(end) < until + 6) this.following()
    if (this.time(end) < until && this.next) { this.start = this.time(end); this.before += end; this.song = this.next; this.next = undefined; this.strips.forEach((s, i) => { s.part = this.song.parts[i]; s.at = 0 }); this.play(until) }
  }
  private note(x: Voice, off: number | undefined, at: number, long: number, midi: number, v: number, dest: AudioNode) { const s = this.kit.note(x, off, at, long, midi, v, dest); this.playing.add(s); s.addEventListener('ended', () => this.playing.delete(s)) }
  /** Fades it out and frees it. */
  stop(at: number, fade: number) { const c = this.kit.ctx, g = this.out.gain; g.cancelScheduledValues(at); g.setTargetAtTime(0, at, Math.max(0.01, fade / 3.5)); const wait = (at - c.currentTime + fade * 1.3 + 0.3) * 1000; setTimeout(() => { for (const s of this.playing) try { s.stop() } catch { /* not started */ } for (const n of this.nodes) n.disconnect() }, wait) }
}
/** Plays a composed piece into a buffer, faster than it sounds: for tests and for looking at it. */
export async function renderBand(g: Bank['g'], name: string, o: BandOptions, seconds: number, rate = 44100, own?: Style): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.round(seconds * rate), rate), bank = new Bank(g, c), kit = new Kit(bank, c), band = new Band(kit, name, o, c.destination, own)
  while (bank.busy || kit.waiting) { bank.work(50); await new Promise((r) => setTimeout(r, 0)) }
  band.start = 0.05; band.out.gain.value = 1
  // Notes are handed over as they come up, as in the game: thousands of waiting notes would slow the browser down. Firefox cannot, and gets them all at once.
  if (typeof c.suspend !== 'function') band.play(seconds + 1)
  else { band.play(1.5); for (let t = 1; t < seconds; t++) c.suspend(t).then(() => { band.play(t + 1.5); c.resume() }).catch(() => {}) }
  return c.startRendering()
}
