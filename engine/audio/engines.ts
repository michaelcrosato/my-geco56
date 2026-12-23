// Motors that follow their speed. Each is a handful of short loops made from the firing of its cylinders (or the rush of a turbine),
// one set coasting and one under load, blended while they play.
import type { Entity } from '../core/entity'
import { clamp, damp, type Place } from '../core/math'
import { fail, suggest, warn } from '../core/errors'
import { Dice, loudness, polish, cook, SLICE, type RecipeOptions } from './dsp'
import { Emitter, samples, soft, type Mixer } from './mixer'

export interface EngineOptions {
  /** The vehicle it belongs to, or a place. */
  at?: Place | Entity
  /** 1 is natural. */
  volume?: number
  /** Metres at which it can no longer be heard. Default 90. */
  range?: number
  /** Makes each car of a field sound a little different: 1.1 is a smaller engine, 0.9 a bigger one. */
  pitch?: number
}
export type EngineKind = 'kart' | 'car' | 'sport' | 'truck' | 'bike' | 'boat' | 'tank' | 'prop' | 'heli' | 'jet' | 'hover' | 'electric' | 'spaceship'
interface Motor {
  /** Turns per second at rest and flat out. */ rev: [number, number]
  /** When cylinders fire, in turns; a full cycle takes `cycle` turns. */ fire?: number[]; cycle?: number
  /** Length of one push in seconds, exhaust pipe [Hz, how strongly it rings], brightness coasting and under load, unevenness, rasp, valve clatter, distortion. */
  push?: number; pipe?: [number, number]; tone?: [number, number]; uneven?: number; rasp?: number; clatter?: number; drive?: number
  /** Extra tones that rise with the turns: [multiple of the turns, loudness]. */ whine?: [number, number][]
  /** Nothing below this, in Hz: a small engine does not boom. */ low?: number
  /** Rush of air: [centre in Hz at full speed, loudness, width]. */ air?: [number, number, number]
  /** Loudness, standing and flat out. */ level: [number, number]
  /** Instead of cylinders: a layered tone at each speed, 0..1. */ tone0?: (u: number, load: number) => RecipeOptions
}
const saw = (freq: number, volume: number, cutoff: number, o: RecipeOptions = {}): RecipeOptions => ({ wave: 'saw', freq, seconds: 1.6, hold: 1.6, unison: [4, 0.12], filter: 'low', cutoff, volume, ...o }), air = (cutoff: number, volume: number, q = 0.6, o: RecipeOptions = {}): RecipeOptions => ({ wave: 'pink', seconds: 1.6, hold: 1.6, filter: 'band', cutoff, q, volume, ...o })
export const MOTORS: Record<EngineKind, Motor> = {
  kart: { rev: [30, 174], fire: [0], cycle: 1, push: 0.0018, pipe: [340, 0.6], tone: [2000, 6800], low: 70, uneven: 0.16, rasp: 0.6, clatter: 0.14, drive: 0.5, level: [0.55, 1] },
  car: { rev: [13, 108], fire: [0, 0.5, 1, 1.5], cycle: 2, push: 0.0034, pipe: [125, 0.55], tone: [700, 3000], uneven: 0.14, rasp: 0.4, clatter: 0.1, drive: 0.4, level: [0.45, 1] },
  sport: { rev: [14, 118], fire: [0, 0.25, 0.75, 1, 1.25, 1.5, 1.75, 0.5].sort((a, b) => a - b), cycle: 2, push: 0.0026, pipe: [165, 0.66], tone: [900, 4600], uneven: 0.22, rasp: 0.5, clatter: 0.05, drive: 0.55, level: [0.5, 1] },
  truck: { rev: [9.5, 36], fire: [0, 1 / 3, 2 / 3, 1, 4 / 3, 5 / 3], cycle: 2, push: 0.0042, pipe: [78, 0.5], tone: [600, 2000], uneven: 0.18, rasp: 0.55, clatter: 0.42, drive: 0.45, whine: [[62, 0.05]], level: [0.6, 1] },
  tank: { rev: [10, 40], fire: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75], cycle: 2, push: 0.0048, pipe: [62, 0.6], tone: [500, 1700], uneven: 0.25, rasp: 0.7, clatter: 0.6, drive: 0.6, level: [0.7, 1] },
  bike: { rev: [19, 158], fire: [0, 0.75], cycle: 2, push: 0.0026, pipe: [210, 0.6], tone: [1100, 4600], uneven: 0.16, rasp: 0.5, clatter: 0.08, drive: 0.55, level: [0.5, 1] },
  boat: { rev: [12, 82], fire: [0, 2 / 3, 4 / 3], cycle: 2, push: 0.0044, pipe: [95, 0.45], tone: [480, 1500], uneven: 0.3, rasp: 0.8, clatter: 0.05, drive: 0.35, air: [900, 0.35, 0.5], level: [0.5, 1] },
  prop: { rev: [11, 42], fire: Array.from({ length: 9 }, (_, i) => i * 2 / 9), cycle: 2, push: 0.004, pipe: [90, 0.5], tone: [650, 2300], uneven: 0.2, rasp: 0.5, clatter: 0.12, drive: 0.4, whine: [[3, 0.35], [6, 0.2], [9, 0.1]], air: [700, 0.3, 0.6], level: [0.6, 1] },
  heli: { rev: [3.2, 5.6], fire: [0, 0.5], cycle: 1, push: 0.021, pipe: [48, 0.3], tone: [420, 1300], uneven: 0.08, rasp: 1.1, drive: 0.3, whine: [[330, 0.035], [495, 0.02]], air: [900, 0.25, 0.5], level: [0.75, 1] },
  jet: { rev: [60, 120], level: [0.45, 1], tone0: (u, load) => ({ layers: [air(500 + 500 * u, 1 + load, 0.35, { wide: 0 }), air(2200 + 1500 * u, 0.4 + 0.4 * load, 0.5), { wave: 'sine', freq: 1400 + 1900 * u, seconds: 1.6, hold: 1.6, unison: [3, 0.06], volume: 0.1 + 0.05 * u }, { wave: 'sine', freq: 2130 + 2900 * u, seconds: 1.6, hold: 1.6, unison: [2, 0.05], volume: 0.05 }, { wave: 'brown', seconds: 1.6, hold: 1.6, filter: 'low', cutoff: 240, volume: 0.9 * load, gust: [9, 0.4] }] }) },
  hover: { rev: [40, 100], level: [0.5, 1], tone0: (u, load) => ({ layers: [saw(82 + 78 * u, 0.5, 420 + 1500 * load + 700 * u, { q: 1.6 }), { wave: 'sine', freq: 164 + 156 * u, seconds: 1.6, hold: 1.6, vibrato: [5, 0.12], volume: 0.35 }, air(700 + 900 * u, 0.5 + 0.5 * load, 0.6, { gust: [7, 0.3] }), { wave: 'sine', freq: 656 + 624 * u, seconds: 1.6, hold: 1.6, unison: [3, 0.09], volume: 0.06 }], tremolo: [11.25, 0.12] }) },
  electric: { rev: [20, 110], level: [0.18, 1], tone0: (u, load) => ({ layers: [{ wave: 'sine', freq: 180 + 1250 * u, seconds: 1.6, hold: 1.6, unison: [2, 0.03], volume: 0.3 }, { wave: 'sine', freq: 540 + 3750 * u, seconds: 1.6, hold: 1.6, volume: 0.1 + 0.08 * load }, { wave: 'saw', freq: 90 + 625 * u, seconds: 1.6, hold: 1.6, filter: 'low', cutoff: 900 + 1200 * load, volume: 0.13 + 0.12 * load }, air(500 + 700 * u, 0.25 + 0.45 * u, 0.5)] }) },
  spaceship: { rev: [30, 75], level: [0.6, 1], tone0: (u, load) => ({ layers: [{ wave: 'brown', seconds: 1.6, hold: 1.6, filter: 'low', cutoff: 260 + 500 * load, volume: 1.4, gust: [6, 0.25] }, saw(46 + 34 * u, 0.5, 300 + 900 * load + 400 * u, { unison: [5, 0.2], q: 1.3 }), { wave: 'sine', freq: 368 + 272 * u, seconds: 1.6, hold: 1.6, fm: [0.5, 1.6 + load], volume: 0.1 }, air(1300 + 900 * u, 0.25 + 0.5 * load, 0.7)] }) },
}

/** One loop of a piston engine at a speed (0..1), coasting (load 0) or pulling (1). It comes out without a seam because it is worked out going round in a circle. */
function* pistons(m: Motor, u: number, load: number, sr: number, seed: number): Generator<void, Float32Array[]> {
  const rev = m.rev[0] * (m.rev[1] / m.rev[0]) ** u, turns = m.cycle!, cycles = Math.max(3, Math.round(0.75 * rev / turns)), n = Math.round(cycles * turns / rev * sr), x = new Float32Array(n), R = new Dice(seed), fires = m.fire!
  const own = fires.map(() => 1 + R.bi() * m.uneven! * 0.8), push = m.push! * (1.15 - 0.45 * u) * sr, len = Math.min(n, Math.round(push * 9)), rasp = m.rasp! * (0.35 + 0.65 * load)
  for (let c = 0; c < cycles; c++) for (let f = 0; f < fires.length; f++) {
    const at = Math.floor((c * turns + fires[f] + R.bi() * 0.006 * (1 - u)) / rev * sr + n) % n, g = own[f] * (1 + R.bi() * m.uneven! * (1.2 - 0.7 * u)); let lp = 0
    for (let i = 0; i < len; i++) { const t = i / push, e = t * Math.exp(1 - t), k = e - 0.42 * (t > 1.6 ? (t - 1.6) * Math.exp(1 - (t - 1.6) * 0.9) * 0.6 : 0); lp += (R.bi() - lp) * 0.55; x[(at + i) % n] += g * (k + lp * e * rasp) }
    yield
  }
  yield
  if (m.clatter) for (let c = 0; c < cycles * fires.length * 2; c++) { const at = Math.floor(c / (cycles * fires.length * 2) * n + R.bi() * 20 + n) % n, g = m.clatter * (0.5 + R.next()) * (1 - 0.4 * load); let p = 0; const w = 2 * Math.PI * (2600 + 900 * R.next()) / sr; for (let i = 0; i < 160; i++, p += w) x[(at + i) % n] += Math.sin(p) * Math.exp(-i / 34) * g }
  // the pipe: the push comes back upside down from its open end
  const d = Math.max(2, Math.round(sr / (2 * m.pipe![0]) / (0.9 + 0.2 * u))), fb = -m.pipe![1], line = new Float32Array(d), y = new Float32Array(n), tone = m.tone![0] * (m.tone![1] / m.tone![0]) ** (0.25 * u + 0.75 * load), a = 1 - Math.exp(-2 * Math.PI * tone / sr), hp = Math.exp(-2 * Math.PI * (m.low ?? 38) / sr); let w = 0, l1 = 0, l2 = 0, l3 = 0, h = 0, hx = 0
  for (let pass = 0; pass < 2; pass++) for (let from = 0; from < n; from += SLICE) { for (let i = from, to = Math.min(n, from + SLICE); i < to; i++) { l1 += (line[w] - l1) * 0.6; const v = x[i] + l1 * fb; line[w] = v; if (++w >= d) w = 0; l2 += (v - l2) * a; l3 += (l2 - l3) * a; h = hp * (h + l3 - hx); hx = l3; y[i] = h + v * 0.05 * load } yield }
  let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(y[i])); const g = (1 + m.drive! * (1 + 3 * load)) / p; for (let from = 0; from < n; from += SLICE) { for (let i = from, to = Math.min(n, from + SLICE); i < to; i++) y[i] = Math.tanh(y[i] * g); yield }
  for (const [mult, amp] of m.whine ?? []) { const k = Math.max(1, Math.round(rev * mult * n / sr)) / n * 2 * Math.PI; for (let from = 0; from < n; from += SLICE) { for (let i = from, to = Math.min(n, from + SLICE); i < to; i++) y[i] += Math.sin(k * i) * amp * (0.6 + 0.4 * load); yield } }
  return [y]
}
const STEPS = [0, 0.3, 0.62, 1]
/** All loops of a motor: for each speed, coasting and pulling. */
export function* motorLoops(kind: EngineKind, sr: number): Generator<void, { s: Float32Array[]; u: number; load: number }[]> {
  const m = MOTORS[kind], out: { s: Float32Array[]; u: number; load: number }[] = []
  for (const [i, u] of STEPS.entries()) for (const load of [0, 1]) {
    let s = m.fire ? yield* pistons(m, u, load, sr, i * 7 + load + 3) : yield* cook({ ...m.tone0!(u, load), loop: true }, sr, 5 + i)
    if (m.fire && m.air) { const a = yield* cook({ ...air(m.air[0] * (0.5 + 0.5 * u), 1, m.air[2], { seconds: s[0].length / sr * 1.4, hold: 9 }), loop: true }, sr, i + 40), g = m.air[1] * (0.3 + 0.7 * u) * 10 ** (((yield* loudness(s, sr)) - (yield* loudness(a, sr))) / 20); for (let k = 0; k < s[0].length; k++) s[0][k] += a[0][k % a[0].length] * g }
    out.push({ s: yield* polish(s, sr, -19 + 20 * Math.log10(m.level[0] + (m.level[1] - m.level[0]) * u) - (load ? 0 : 3.5), true), u, load }); yield
  }
  return out
}
const cache = new WeakMap<BaseAudioContext, Map<string, { b: AudioBuffer; u: number; load: number }[]>>()

/** A running motor. Call set() as often as you like. */
export class Engine {
  /** 0 idling, 1 flat out. */ rpm = 0
  /** 0 coasting, 1 full throttle. */ load = 0
  playing = true
  private e: Emitter; private loops?: { b: AudioBuffer; u: number; load: number }[]; private on = new Map<number, { src: AudioBufferSourceNode; g: GainNode; idle: number }>(); private r = 0; private l = 0; private gain: number; private off = false
  /** @internal */ constructor(private m: Mixer, readonly kind: EngineKind, private o: EngineOptions) {
    if (!MOTORS[kind]) fail(`g.audio.engine('${kind}'): there is no engine called "${kind}".`, suggest(kind, Object.keys(MOTORS)))
    this.gain = soft(o.volume ?? 1); this.e = new Emitter(m, o.at as any, 'sfx', o.range ?? 90); this.e.in.gain.value = 0
    let per = cache.get(m.ctx); if (!per) cache.set(m.ctx, per = new Map()); this.loops = per.get(kind)
    const sr = m.bank.rate(true); if (!this.loops) m.bank.queue(motorLoops(kind, sr) as any, (list: any) => { const l = list.map((x: any) => ({ b: samples(m.ctx, [x.s[0]], sr), u: x.u, load: x.load })); per!.set(kind, l); this.loops = l }, true)
    m.engines.add(this)
  }
  /** rpm 0..1 from idling to flat out, load 0..1 from coasting to full throttle. */
  set(rpm: number, load = this.load) {
    if (Number.isNaN(rpm + load)) { warn(`g.audio.engine('${this.kind}').set(${rpm}, ${load}) was given NaN.`, 'Pass rpm and load as 0..1.'); return this }
    if (rpm > 3) warn(`g.audio.engine('${this.kind}').set(${Math.round(rpm)}) looks like real turns per minute.`, 'rpm goes from 0 (idling) to 1 (flat out): pass speed / topSpeed.')
    this.rpm = clamp(rpm, 0, 1.15); this.load = clamp(load); return this
  }
  /** Loudness, 1 is natural: for stepping back while something else is to be heard. */ get volume() { return this.o.volume ?? 1 } set volume(v: number) { this.o.volume = v; this.gain = soft(v) }
  stop(fade = 0.3) { if (this.off) return; this.off = true; this.playing = false; this.e.in.gain.setTargetAtTime(0, this.m.ctx.currentTime, fade / 4); const at = this.m.time + fade * 1.5; this.end = at }
  private end = Infinity
  /** @internal */ _update(dt: number) {
    const c = this.m.ctx, now = c.currentTime
    if (this.e.gone) this.stop(0.3)
    if (this.m.time > this.end) { for (const v of this.on.values()) { v.src.stop(); v.src.disconnect(); v.g.disconnect() } this.on.clear(); this.e.free(); this.m.engines.delete(this); return }
    this.e.update(dt); this.r = damp(this.r, this.rpm, 14, dt); this.l = damp(this.l, this.load, 12, dt)
    const L = this.loops; if (!L || this.off) return
    this.e.in.gain.setTargetAtTime(this.e.heard > 0.004 ? this.gain * (0.85 + 0.35 * this.l) : 0, now, 0.05)
    const M = MOTORS[this.kind], f = M.rev[0] * (M.rev[1] / M.rev[0]) ** this.r * (this.o.pitch ?? 1), audible = this.e.heard > 0.004
    for (let i = 0; i < L.length; i++) {
      const k = i >> 1, u = clamp(this.r), a = STEPS[k - 1] ?? -1, b = STEPS[k], d = STEPS[k + 1] ?? 2, w = u <= b ? clamp((u - a) / (b - a)) : clamp((d - u) / (d - b)), z = L[i].load ? this.l : 1 - this.l, g = audible ? Math.sin(w * Math.PI / 2) * Math.sin(z * Math.PI / 2) : 0
      let v = this.on.get(i)
      if (!v) { if (g < 0.01) continue; const src = c.createBufferSource(), gn = c.createGain(); gn.gain.value = 0; src.buffer = L[i].b; src.loop = true; src.connect(gn).connect(this.e.in); src.start(now, (i * 0.137) % L[i].b.duration); this.on.set(i, v = { src, g: gn, idle: 0 }) }
      v.g.gain.setTargetAtTime(g, now, 0.05); v.idle = g < 0.01 ? v.idle + dt : 0
      if (v.idle > 0.6) { v.src.stop(); v.src.disconnect(); v.g.disconnect(); this.on.delete(i); continue }
      v.src.playbackRate.setTargetAtTime(f / (M.rev[0] * (M.rev[1] / M.rev[0]) ** b) * this.m.slow * this.e.doppler, now, 0.03)
    }
  }
}
