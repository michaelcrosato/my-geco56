// Speech for dialogue: lines that were recorded while the game was built, and made-up speech for all others:
// a short syllable for every bit of text, with the melody of a sentence.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { Rng, toVec, type Place } from '../core/math'
import { fail, report, suggest, warn } from '../core/errors'
import { cook, polish, type RecipeOptions } from './dsp'
import { SPEAKERS, VOICE_EFFECTS, VOICE_NAMES, lineName, type LineMeta, type Voiced, type VoiceEffect, type VoiceName } from './lines'
import { Emitter, soft, type Mixer } from './mixer'
import { pieces, sourceOf } from '../ui/lines'

export type VoiceKind = 'man' | 'woman' | 'child' | 'elder' | 'giant' | 'robot' | 'ghost' | 'critter' | 'alien' | 'blip'
export interface VoiceOptions {
  /** Who is talking: a recorded voice ('nova', 'george' …, docs: story), somebody from the cast, or a babbling kind. Default 'man'. */
  kind?: VoiceKind | VoiceName | (string & {})
  /** What a recorded voice sounds through, or what kind of being it is: 'radio', 'hall', 'robot', 'giant', 'small', 'ghost'. */
  as?: VoiceEffect | (string & {})
  /** 1.2 is a higher voice, 0.8 a deeper one: give each character its own. */
  pitch?: number
  /** 1 is a normal pace, 1.5 hurried. */
  pace?: number
  /** Makes babble last this long instead, to match text that appears letter by letter. */
  seconds?: number
  /** 1 is natural. */
  volume?: number
  /** Where the speaker is. Without it, the voice is close to the player. */
  at?: Place | Entity
  /** Metres at which it can no longer be heard. Default 45. */
  range?: number
}
/** Somebody in the cast, or the voice of an entity. */
export interface CastOptions {
  /** A recorded voice by first name (docs: story), or a babbling kind such as 'critter'. false for silence. */
  voice?: VoiceName | VoiceKind | (string & {}) | false
  /** What it sounds through, or what kind of being it is: 'radio', 'hall', 'robot', 'giant', 'small', 'ghost'. */
  as?: VoiceEffect | (string & {})
  /** 0.85 is slow and weighty, 1.15 hurried. */
  pace?: number
  /** 0.9 is a deeper person, 1.1 a lighter one. */
  pitch?: number
  /** What a hero who is played lets out as he leaps and lands: false for nothing. */
  efforts?: boolean
  /** Texts your code puts together while running, so that they are recorded too: ['Wave {1-9}', '{Red|Blue} wins!']. */
  lines?: string[]
}
/** Something being said. Keep it to cut it off or to know how long it takes. */
export interface Speech { readonly text: string; /** How long it takes, the same on every machine. */ readonly seconds: number; playing: boolean; /** How open the mouth is now, 0..1. */ readonly level: number; stop(): void }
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
/** What of a word is said at once: a syllable in Latin letters, two or three letters of other alphabets, a character of China, Japan or Korea, a whole letter where letters are built of parts, half a word where they join. */
function bits(w: string): string[] {
  const c = /[\p{L}\p{N}]/u.exec(w)?.[0]; if (!c) return []
  if (/[\p{Script=Latin}\p{N}]/u.test(c)) return (w.toLowerCase().normalize('NFD').match(/[^aeiouy\W]*[aeiouy]+|[^aeiouy\W]+$|\d/g) ?? []).slice(0, 6)
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(c)) return w.match(/[\p{L}\p{N}]/gu) ?? []
  if (/[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u.test(c)) { const l = w.match(/\p{L}/gu) ?? []; return l.length > 4 ? [l[0]!, l[l.length >> 1]!] : [l[0]!] }
  return /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}\p{Script=Georgian}]/u.test(c) ? w.match(/\p{L}{1,3}/gu) ?? [] : pieces(w).filter((x) => /\p{L}/u.test(x))
}
/** What is said when: [time in seconds, syllable 0..19, semitones, loudness]. */
export function speech(text: string, kind: VoiceKind, speed: number): { notes: [number, number, number, number][]; seconds: number } {
  const dice = new Rng(text), m = MOUTHS[kind], notes: [number, number, number, number][] = [], beat = 1 / (m.rate * speed); let t = 0
  for (const s of text.match(/[^.!?…\n。！？।؟۔።]+[.!?…\n。！？।؟۔።]*/g) ?? []) {
    const ask = /[?？؟]/.test(s), shout = /[!！]/.test(s), words = s.trim().split(/\s+/), size = s.length; let done = 0
    for (const w of words) {
      bits(w).forEach((p, i) => {
        const c = p[0], v = (/[aeiouy]/.exec(p)?.[0] ?? VOWELS[c.charCodeAt(0) % 5]).replace('y', 'i'), on = c > '\u024f' ? (c.charCodeAt(0) >> 2) % 4 : /[bpdtgkcqj]/.test(c) ? 1 : /[sfzxhv]/.test(c) ? 2 : /[mnlrw]/.test(c) ? 3 : 0, u = done / size
        const fall = (0.5 - u) * m.lively * 0.7, end = u > 0.72 ? (ask ? (u - 0.72) * 22 : -(u - 0.72) * 7) * (m.lively ? 1 : 0) : 0
        notes.push([t, on * 5 + VOWELS.indexOf(v), fall + end + (i === 0 ? m.lively * 0.28 : 0) + (dice.next() - 0.5) * m.lively * 0.8 + (shout ? 1.5 : 0), (i === 0 ? 1 : 0.8) * (shout ? 1.25 : 1)]); t += beat * (0.85 + dice.next() * 0.3); done += p.length
      })
      done++; t += beat * (/[,;:，、；：،؛]$/.test(w) ? 1.8 : 0.35)
    }
    t += beat * 2.4
  }
  return { notes, seconds: Math.max(0.1, t - beat * 2.4 + 0.1) }
}
const banks = new WeakMap<BaseAudioContext, Map<string, { b?: AudioBuffer }[]>>()
/** Made-up speech. */
export class Babble implements Speech {
  playing = true
  /** Opens and shuts with the syllables. */ get level() { const t = this.m.time - this.t0; return this.playing && t < this.seconds ? Math.max(0, 0.35 + 0.65 * Math.sin(t * 23) * Math.sin(t * 9.1 + 1)) * 0.75 : 0 }
  /** Metres away, -1 for a voice from everywhere. */ get far() { return this.o.at === undefined ? -1 : this.e.dist }
  private t0: number
  private srcs: AudioBufferSourceNode[] = []; private e: Emitter
  constructor(private m: Mixer, readonly text: string, /** How long it takes. */ readonly seconds: number, notes: [number, number, number, number][], stretch: number, kind: VoiceKind, private o: VoiceOptions) {
    const c = m.ctx; let per = banks.get(c); if (!per) banks.set(c, per = new Map()); let bank = per.get(kind); const sr = m.bank.rate()
    if (!bank) { per.set(kind, bank = Array.from({ length: 20 }, () => ({}))); bank.forEach((slot, i) => m.bank.queue(['recipe', syllable(kind, VOWELS[i % 5], ONSETS[Math.floor(i / 5)]), sr, i + 1, -19], (s) => { slot.b = c.createBuffer(s.length, s[0].length, sr); s.forEach((x, k) => slot.b!.copyToChannel(x as any, k)) }, true)) }
    this.t0 = m.time; this.e = new Emitter(m, o.at as any, o.at === undefined && m.held ? 'aside' : 'voice', o.range ?? 45); const t0 = c.currentTime + 0.05, vol = soft(o.volume ?? 1), p = o.pitch ?? 1; let i = 0; this.end = m.time + seconds + 0.6
    m.talk.add(this); this.next = () => { // a little ahead of time, so that stopping is instant
      while (i < notes.length && t0 + notes[i][0] * stretch < c.currentTime + 0.25) { const [t, k, semi, g] = notes[i++], b = bank![k].b; if (!b) continue; const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = p * 2 ** (semi / 12) * m.slow; v.gain.value = g * vol; s.connect(v).connect(this.e.in); s.start(Math.max(c.currentTime, t0 + t * stretch)); s.onended = () => { s.disconnect(); v.disconnect(); this.srcs.splice(this.srcs.indexOf(s), 1) }; this.srcs.push(s) }
    }; m.duck(seconds, 0.3)
  }
  private next: () => void; private end: number
  /** @internal */ _update(dt: number) { if (this.playing) this.next(); this.e.update(dt); if (this.m.time > this.end || this.e.gone) this.stop() }
  stop() { if (!this.playing) return; this.playing = false; this.m.talk.delete(this); this.e.in.gain.setTargetAtTime(0, this.m.ctx.currentTime, 0.02); const { srcs, e } = this; setTimeout(() => { for (const s of [...srcs]) try { s.stop() } catch { /* ended */ } e.free() }, 150) }
}

// ---- recorded lines ----
const unpacked = new WeakMap<Mixer, Map<string, Promise<AudioBuffer | undefined>>>()
/** The samples of a recording. A few are kept, since people repeat themselves; all of them would fill a phone. */
function unpack(m: Mixer, name: string) {
  let kept = unpacked.get(m); if (!kept) unpacked.set(m, kept = new Map()); let p = kept.get(name)
  if (!p) { p = m.g.assets.bytes('voice', name).then((b) => m.bank.decode(b, 24000)).catch((e) => { report(new Error(`The recording "${name}" could not be decoded (${e?.message ?? e}).\n  Fix: delete .cache/voice and build again.`)); return undefined }); if (kept.size > 7) kept.delete(kept.keys().next().value!) } else kept.delete(name)
  kept.set(name, p); return p
}
/** The silence an mp3 begins with depends on the browser; the recording itself begins at once. */
const onset = (b: AudioBuffer) => { const x = b.getChannelData(0), n = Math.min(x.length, b.sampleRate * 0.1); let i = 0; while (i < n && Math.abs(x[i]) < 0.0015) i++; return i >= n ? 0 : Math.max(0, i / b.sampleRate - 0.004) }
/** A recording being played. It waits while the game is paused, and is not slowed down with it. */
export class Recording implements Speech {
  playing = true; readonly seconds: number; private t = 0; private src?: AudioBufferSourceNode; private vol: GainNode; private e: Emitter; private sound?: AudioBuffer; private skip = 0; private began = 0; private loud: number; /** Said on a screen while the game is held: it does not wait for the game. */ private aside: boolean
  constructor(private m: Mixer, readonly text: string, name: string, private meta: LineMeta, private o: VoiceOptions & { /** Can be followed from anywhere. */ near?: boolean }) {
    this.seconds = meta.dur; this.aside = o.at === undefined && m.held; this.e = new Emitter(m, o.at as any, this.aside ? 'aside' : 'voice', o.near ? 400 : o.range ?? 45); this.vol = m.ctx.createGain(); this.vol.connect(this.e.in); this.vol.gain.value = this.loud = soft(o.volume ?? 1) * (o.at === undefined ? 0.75 : 1); m.talk.add(this) // from everywhere it would be louder than from one place
    void unpack(m, name).then((b) => { if (!b) this.stop(); if (!b || !this.playing) return; this.sound = b; this.skip = onset(b); if (this.t < 0.25) this.t = 0; if (this.aside || !m.held) this.start() })
  }
  private start() {
    const c = this.m.ctx, s = this.src = c.createBufferSource(); s.buffer = this.sound!; s.connect(this.vol); this.began = c.currentTime - this.t; try { s.start(0, this.skip + this.t) } catch { /* past its end */ }
  }
  private hush() { const s = this.src; this.src = undefined; if (s) { try { s.stop() } catch { /* ended */ } s.disconnect() } }
  get far() { return this.o.at === undefined || this.o.near ? -1 : this.e.dist }
  get level() { return this.playing ? (+this.meta.m[Math.floor(this.t * 20)] || 0) / 9 : 0 }
  /** @internal */ _update(dt: number) {
    const { m, o } = this, c = m.ctx; this.e.update(dt); if (m.held && !this.aside) { this.hush(); return }
    this.t += dt; if (this.t > this.meta.all + 0.1 || this.e.gone) return this.stop()
    if (this.t < this.seconds) m.duck(0.2, 0.5 * Math.min(1, this.e.heard * 1.6))
    if (o.near && this.e.heard < 0.6) this.vol.gain.setTargetAtTime(this.loud * Math.min(5, 0.6 / Math.max(0.02, this.e.heard)), c.currentTime, 0.05)
    if (!this.sound) return; if (!this.src) this.start(); else if (!m.g.tool.hold && Math.abs(c.currentTime - this.began - this.t) > 0.3) { this.hush(); this.start() }
  }
  stop() { if (!this.playing) return; this.playing = false; this.m.talk.delete(this); this.vol.gain.cancelScheduledValues(0); this.vol.gain.setTargetAtTime(0, this.m.ctx.currentTime, 0.025); setTimeout(() => { this.hush(); this.vol.disconnect(); this.e.free() }, 160) }
}

// ---- who speaks how ----
/** The voice settings somebody has written: 'nova', the name of somebody in the cast, or { voice, as, pace, pitch }. */
function flat(g: Game, v: any, where: string, deep = 0): Voiced | undefined {
  if (v === undefined || v === null) return
  if (v === false) return { voice: false }
  if (typeof v === 'object') { const { voice, as, pace, pitch } = v, own = { as, pace, pitch } as any; for (const k in own) if (own[k] === undefined) delete own[k]; return { ...flat(g, voice, where, deep + 1), ...own } }
  if (v in SPEAKERS || v in MOUTHS) return { voice: v }
  const cast = g.config.cast ?? {}; if (Object.hasOwn(cast, v) && deep < 3) return flat(g, cast[v], where, deep + 1)
  fail(`${where}: there is no voice "${v}".`, `${suggest(v, [...VOICE_NAMES, ...VOICES, ...Object.keys(cast)])} Recorded voices: ${VOICE_NAMES.join(', ')}.`)
}
/** How somebody speaks: with the voice named in the call, else their own, else the one the cast gives to their name, model or tag. Nothing when nobody has said. */
export function voiced(g: Game, who: Entity | string, o: { voice?: any; as?: string; pace?: number; pitch?: number }, where: string): Voiced | undefined {
  const cast = g.config.cast ?? {}, find = (names: any[]) => { const n = names.find((x) => x && Object.hasOwn(cast, x)); return n && cast[n] }
  const base = o.voice !== undefined ? flat(g, o.voice, where) : flat(g, who instanceof Entity ? (who as any).voice ?? find([sourceOf(who.name), (who as any).modelName, (who as any).made?.kind, ...who.tags]) ?? (g.assets.meta('model', (who as any).modelName ?? '') as any)?.voice /* a body of the game's own says it */ : find([sourceOf(who) || 'narrator']), where)
  const out: Voiced = { ...base, ...(o.as !== undefined ? { as: o.as } : {}), ...(o.pace !== undefined ? { pace: o.pace } : {}), ...(o.pitch !== undefined ? { pitch: o.pitch } : {}) }
  if (out.as !== undefined && !VOICE_EFFECTS.includes(out.as as any)) fail(`${where}: "as" cannot be "${out.as}".`, suggest(out.as, VOICE_EFFECTS))
  for (const k of ['pace', 'pitch'] as const) if (out[k] !== undefined && !(out[k]! >= 0.4 && out[k]! <= 2.5)) fail(`${where}: ${k} is ${out[k]}.`, '1 is natural. Use 0.5 to 2; 0.8 is much and 1.2 is much.')
  return out.voice === undefined ? undefined : out
}
/** The recording of a line, if there is one. Whoever reads it in another language hears it as it was recorded. */
export const recorded = (g: Game, v: Voiced | undefined, text: string): [string, LineMeta] | undefined => { if (!v?.voice || !(v.voice in SPEAKERS)) return; const name = lineName(v, sourceOf(text)), meta = g.assets.meta('voice', name) as any; return meta && [name, meta] }
/** The babbling voice that comes closest to a recorded one. */
export function standIn(v: Voiced): { kind: VoiceKind; pitch: number } {
  const s = SPEAKERS[v.voice as string]; if (!s) return { kind: v.voice as VoiceKind, pitch: v.pitch ?? 1 }
  const kind = v.as === 'robot' || v.as === 'giant' || v.as === 'ghost' ? v.as : v.as === 'small' ? 'child' : s.like; return { kind, pitch: (kind === s.like ? s.pitch : 1) * (v.pitch ?? 1) }
}
/** Speaks a line: the recording, or babble in its place. */
export function utter(m: Mixer, text: string, v: Voiced, o: Omit<VoiceOptions, 'kind' | 'as'> & { near?: boolean }, where: string): Speech {
  const { g } = m, rec = recorded(g, v, text), bare = (s: string) => s.replace(/\[\w+\]|:\w+:|\*/g, '').slice(0, 600), plain = bare(text), own = bare(sourceOf(text)), as = standIn(v), made = rec ? undefined : speech(own, as.kind, v.pace ?? 1), stretch = o.seconds && made ? Math.min(2.2, Math.max(0.45, o.seconds / made.seconds)) : 1, seconds = rec ? rec[1].dur : made!.seconds * stretch
  const said = made && plain !== own ? speech(plain, as.kind, v.pace ?? 1) : made // in another language it takes as long as in that of the source: all machines of a round wait the same time
  const at = o.at === undefined ? undefined : o.at instanceof Entity ? o.at.place : toVec(o.at as Place, new Vector3(), (x, z) => g.groundAt(x, z), where), far = at && !o.near ? (m.listen(), m.ear(at)[0]) : -1; let lost = ((g as any).net?.progress ?? 1) < 1 || g.attract?.rushing ? 'off' : far >= (o.range ?? 45) ? 'far' : '' // who joins late runs through what they missed in silence
  // Three people at once can still be told apart. Of more, the farthest fall silent.
  if (!lost && far >= 0) { const crowd = [...m.talk].filter((t) => t.far >= 0).sort((a, b) => b.far - a.far); if (crowd.length > 2) { if (crowd[0].far > far) crowd[0].stop(); else lost = 'busy' } }
  if (at && lost !== 'off' && lost !== 'far') m.sounded('voice', at, soft(o.volume ?? 1), o.at instanceof Entity ? o.at : undefined)
  m.note({ name: `voice ${v.voice}`, text: plain, time: +g.time.toFixed(3), volume: lost ? 0 : soft(o.volume ?? 1), at: at?.toArray().map((x) => +x.toFixed(1)) as any, bus: 'voice', from: rec ? 'library' : 'synth', ...(lost ? { lost } : {}) })
  // The build tells what it could not record. What it did not notice shows here, with the exact text.
  const about: any = g.assets.manifest['data:voices']?.inline; if (!rec && v.voice && v.voice in SPEAKERS && about?.on && !about.open) warn(`${where}: "${own.length > 70 ? own.slice(0, 68) + ' …' : own}" has no recording in the voice of ${v.voice}, so it babbles. The build did not see that your code says this.`, `Give the text to the speaker in the cast: cast: { Name: { voice: '${v.voice}', lines: ['…'] } }. Whole texts in quotes, in tables or in g.say itself are found by themselves.`)
  if (lost) return { text, seconds, playing: false, level: 0, stop() { /* nothing was heard */ } }
  return rec ? new Recording(m, text, rec[0], rec[1], o) : new Babble(m, text, seconds, said!.notes, seconds / said!.seconds, as.kind, { ...o, pitch: as.pitch })
}
