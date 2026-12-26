// Motors that follow their speed: the loops of motors.ts, blended while they play.
import type { Entity } from '../core/entity'
import { clamp, damp, type Place } from '../core/math'
import { fail, suggest, warn } from '../core/errors'
import { Emitter, samples, soft, type Mixer } from './mixer'
import { MOTORS, STEPS, type EngineKind } from './motors'
export type { EngineKind } from './motors'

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
    const sr = m.bank.rate(true); if (!this.loops) m.bank.queue(['motor', kind, sr], (list) => { const l = list.map((x) => ({ b: samples(m.ctx, [x.s[0]], sr), u: x.u, load: x.load })); per!.set(kind, l); this.loops = l }, true)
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
