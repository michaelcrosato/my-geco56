// Made-up speech for dialogue: a short syllable for every bit of text, with the melody of a sentence.
import type { Entity } from '../core/entity'
import { fxRng, type Place } from '../core/math'
import { fail, suggest } from '../core/errors'
import { cook, polish, type RecipeOptions } from './dsp'
import { Emitter, soft, type Mixer } from './mixer'

export type VoiceKind = 'man' | 'woman' | 'child' | 'elder' | 'giant' | 'robot' | 'ghost' | 'critter' | 'alien' | 'blip'
export interface VoiceOptions {
  /** Who is talking. Default 'man'. */
  kind?: VoiceKind
  /** 1.2 is a higher voice, 0.8 a deeper one: give each character its own. */
  pitch?: number
  /** 1 is a normal pace, 1.5 hurried. */
  speed?: number
  /** Makes it last this long instead, to match text that appears letter by letter. */
  seconds?: number
  /** 1 is natural. */
  volume?: number
  /** Where the speaker is. Without it, the voice is close to the player. */
  at?: Place | Entity
}
// pitch in Hz, throat, sung wave, breath, syllables a second, how lively the melody is (semitones), extras
interface Mouth { hz: number; throat: number; wave: RecipeOptions['wave']; breath: number; rate: number; lively: number; o?: RecipeOptions; plain?: boolean }
const MOUTHS: Record<VoiceKind, Mouth> = {
  man: { hz: 118, throat: 1, wave: 'saw', breath: 0.05, rate: 8.5, lively: 3 }, woman: { hz: 208, throat: 1.16, wave: 'saw', breath: 0.07, rate: 9, lively: 4 }, child: { hz: 300, throat: 1.38, wave: 'saw', breath: 0.06, rate: 9.5, lively: 5 },
  elder: { hz: 104, throat: 0.95, wave: 'saw', breath: 0.16, rate: 6.3, lively: 3.5, o: { vibrato: [6.5, 0.7], tremolo: [23, 0.3] } }, giant: { hz: 62, throat: 0.72, wave: 'saw', breath: 0.12, rate: 5, lively: 2.5, o: { drive: 0.3 } },
  robot: { hz: 132, throat: 1.02, wave: 'square', breath: 0, rate: 8, lively: 0, o: { tremolo: [66, 0.65], crush: 0.18 } }, ghost: { hz: 190, throat: 1.05, wave: 'saw', breath: 0.6, rate: 5.5, lively: 3, o: { vibrato: [4, 0.9], room: 0.5 } },
  critter: { hz: 470, throat: 1.85, wave: 'saw', breath: 0.04, rate: 12.5, lively: 7 }, alien: { hz: 150, throat: 1.3, wave: 'saw', breath: 0.05, rate: 9, lively: 6, o: { fm: [1.37, 2.2, 0.5], vibrato: [14, 0.8] } },
  blip: { hz: 392, throat: 1, wave: 'square', breath: 0, rate: 15, lively: 2, plain: true },
}
export const VOICES = Object.keys(MOUTHS) as VoiceKind[]
const ONSETS = ['', 'b', 's', 'm'], VOWELS = 'aeiou'
/** The 20 syllables of a mouth: five vowels, each begun softly, with a pop, with a hiss or with a hum. */
export function syllable(kind: VoiceKind, vowel: string, onset: string): RecipeOptions {
  const m = MOUTHS[kind], long = 0.95 / m.rate + 0.03
  if (m.plain) return { wave: 'square', width: 0.25, freq: m.hz * (1 + 'uoaei'.indexOf(vowel) * 0.06), seconds: 0.05, hold: 0.025, fade: 2, filter: 'low', cutoff: 3600 }
  const next = vowel === 'a' ? 'ae' : vowel === 'e' ? 'ei' : vowel === 'o' ? 'ou' : vowel
  const sung: RecipeOptions = { wave: m.wave, freq: m.hz, to: m.hz * 0.94, seconds: long, attack: onset === 'b' ? 0.004 : onset === 'm' ? 0.03 : 0.014, hold: long * 0.35, fade: 2.5, noise: m.breath, vowel: onset === 'm' ? 'u' + next : next, throat: m.throat, delay: onset === 's' ? 0.045 : onset === 'b' ? 0.012 : 0, ...(m.o?.vibrato ? { vibrato: m.o.vibrato } : {}), ...(m.o?.fm ? { fm: m.o.fm } : {}) }
  const mouth: RecipeOptions[] = [sung]
  if (onset === 's') mouth.push({ wave: 'noise', seconds: 0.07, attack: 0.02, fade: 3, filter: 'band', cutoff: 5200 * Math.sqrt(m.throat), q: 1.2, volume: 0.16 })
  if (onset === 'b') mouth.push({ wave: 'noise', seconds: 0.018, fade: 3, filter: 'band', cutoff: 1500 * m.throat, q: 0.8, volume: 0.3 })
  return { layers: mouth, filter: 'high', cutoff: 110 * m.throat, ...(m.o?.drive ? { drive: m.o.drive } : {}), ...(m.o?.tremolo ? { tremolo: m.o.tremolo } : {}), ...(m.o?.crush ? { crush: m.o.crush } : {}), ...(m.o?.room ? { room: m.o.room } : {}) }
}
/** What is said when: [time in seconds, syllable 0..19, semitones, loudness]. */
export function speech(text: string, kind: VoiceKind, speed: number): { notes: [number, number, number, number][]; seconds: number } {
  const m = MOUTHS[kind], notes: [number, number, number, number][] = [], beat = 1 / (m.rate * speed); let t = 0
  for (const s of text.match(/[^.!?…\n]+[.!?…\n]*/g) ?? []) {
    const ask = /\?/.test(s), shout = /!/.test(s), words = s.trim().split(/\s+/), size = s.length; let done = 0
    for (const w of words) {
      const parts = w.toLowerCase().normalize('NFD').match(/[^aeiouy\W]*[aeiouy]+|[^aeiouy\W]+$|\d/g) ?? []
      parts.slice(0, 6).forEach((p, i) => {
        const v = (/[aeiouy]/.exec(p)?.[0] ?? VOWELS[p.charCodeAt(0) % 5]).replace('y', 'i'), c = p[0], on = /[bpdtgkcqj]/.test(c) ? 1 : /[sfzxhv]/.test(c) ? 2 : /[mnlrw]/.test(c) ? 3 : 0, u = done / size
        const fall = (0.5 - u) * m.lively * 0.7, end = u > 0.72 ? (ask ? (u - 0.72) * 22 : -(u - 0.72) * 7) * (m.lively ? 1 : 0) : 0
        notes.push([t, on * 5 + VOWELS.indexOf(v), fall + end + (i === 0 ? m.lively * 0.28 : 0) + (fxRng.next() - 0.5) * m.lively * 0.8 + (shout ? 1.5 : 0), (i === 0 ? 1 : 0.8) * (shout ? 1.25 : 1)]); t += beat * (0.85 + fxRng.next() * 0.3); done += p.length
      })
      done++; t += beat * (/[,;:]$/.test(w) ? 1.8 : 0.35)
    }
    t += beat * 2.4
  }
  return { notes, seconds: Math.max(0.1, t - beat * 2.4 + 0.1) }
}
const banks = new WeakMap<BaseAudioContext, Map<string, { b?: AudioBuffer }[]>>()
/** Something being said. */
export class Speaking {
  playing = true
  private srcs: AudioBufferSourceNode[] = []; private e: Emitter
  constructor(private m: Mixer, readonly text: string, /** How long it takes. */ readonly seconds: number, notes: [number, number, number, number][], stretch: number, kind: VoiceKind, o: VoiceOptions) {
    const c = m.ctx; let per = banks.get(c); if (!per) banks.set(c, per = new Map()); let bank = per.get(kind); const sr = c.sampleRate
    if (!bank) { per.set(kind, bank = Array.from({ length: 20 }, () => ({}))); bank.forEach((slot, i) => m.bank.queue((function* () { const s = yield* cook(syllable(kind, VOWELS[i % 5], ONSETS[Math.floor(i / 5)]), sr, i + 1); return polish(s, sr, -19) })(), (s) => { slot.b = c.createBuffer(s.length, s[0].length, sr); s.forEach((x, k) => slot.b!.copyToChannel(x as any, k)) }, true)) }
    this.e = new Emitter(m, o.at as any, 'voice', 40); const t0 = c.currentTime + 0.05, vol = soft(o.volume ?? 1), p = o.pitch ?? 1; let i = 0; this.end = m.time + seconds + 0.6
    m.talk.add(this); this.next = () => { // a little ahead of time, so that stopping is instant
      while (i < notes.length && t0 + notes[i][0] * stretch < c.currentTime + 0.25) { const [t, k, semi, g] = notes[i++], b = bank![k].b; if (!b) continue; const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = p * 2 ** (semi / 12) * m.slow; v.gain.value = g * vol; s.connect(v).connect(this.e.in); s.start(Math.max(c.currentTime, t0 + t * stretch)); s.onended = () => { s.disconnect(); v.disconnect(); this.srcs.splice(this.srcs.indexOf(s), 1) }; this.srcs.push(s) }
    }; m.duck(seconds, 0.3)
  }
  private next: () => void; private end: number
  /** @internal */ _update(dt: number) { if (this.playing) this.next(); this.e.update(dt); if (this.m.time > this.end || this.e.gone) this.stop() }
  stop() { if (!this.playing) return; this.playing = false; this.m.talk.delete(this); this.e.in.gain.setTargetAtTime(0, this.m.ctx.currentTime, 0.02); const { srcs, e } = this; setTimeout(() => { for (const s of [...srcs]) try { s.stop() } catch { /* ended */ } e.free() }, 150) }
}
export function say(m: Mixer, text: string, o: VoiceOptions): Speaking {
  const kind = o.kind ?? 'man'; if (!MOUTHS[kind]) fail(`g.audio.voice(): there is no voice "${kind}".`, suggest(kind, VOICES))
  const s = speech(String(text).slice(0, 600), kind, o.speed ?? 1), stretch = o.seconds ? Math.min(2.2, Math.max(0.45, o.seconds / s.seconds)) : 1
  return new Speaking(m, text, s.seconds * stretch, s.notes, stretch, kind, o)
}
