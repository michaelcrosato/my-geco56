// Songs with a beginning and an end: verses, a chorus that comes back larger, a break and a last chord. Written by the composer, or found in a recording when the game is built.
import { compose, readChord, voicing, type Note, type Song as Score } from './compose'
import { loudness, swung } from './band'
import { hz } from './dsp'
import { STYLES, STYLE_ALSO, type PartDef, type Style } from './styles'
import { sourceOf, t } from '../ui/lines'

export interface SongOptions {
  /** What it is called. One of the engine's own twelve needs nothing else: { name: 'Neon Harbour' }. */
  name?: string
  /** Kind of music, as for g.music: 'jazz', 'techno', 'folk' … */
  style?: string
  /** Another piece in the same style: any number. */
  seed?: number
  /** Keynote, such as 'D' or 'F#'. */
  key?: string
  /** Beats per minute. */
  tempo?: number
  /** About how long it is. It is rounded to whole verses. Default 90. For a recording: where it ends. */
  seconds?: number
  /** 'bright' or 'dark' turns the harmony to major or minor. */
  mood?: 'bright' | 'dark'
  /** A recording instead: a track of the library or an MP3 in assets/music of your game. The build finds its beats. */
  track?: string
  /** Where it is set, for the list of songs. */
  place?: string
  /** Who plays it, for the list. */
  by?: string
  /** Its three colours, for notes, lights and the list: [main, second, dark]. */
  colors?: [string, string, string]
}
export interface SongPart { name: 'intro' | 'verse' | 'chorus' | 'break' | 'ending'; /** Beat it begins on. */ at: number; /** Length in beats. */ beats: number; /** How full it is, 0 to 1. */ level: number; /** Which time it comes round, from 1. */ nth: number }
/** A note of a song: beat, length in beats, pitch (0 for drums), loudness, and who plays it. */
export interface SongNote { t: number; d: number; p: number; v: number; part: string; role: string }
/** What the build has found in a recording. */
export interface Heartbeat { bpm: number; /** Seconds to the first beat of a bar. */ beat: number; meter: number; dur: number; /** Seconds, strength 0..9, height 0..9 and kind (1 low, 2 high, 3 both) of every onset, one after the other. */ on: number[]; /** How full each bar is, 0..9. */ bars: number[] }

/** A finished song. Times are in beats; time(beat) gives seconds from its first beat. */
export class Song {
  id = ''; name = ''; by = ''; place = ''; about = ''; style = ''; colors: [string, string, string] = ['#5fd3ff', '#ff6ab3', '#141a3a']
  /** Beats per minute. */ bpm = 120; /** Beats in a bar. */ meter = 4; /** Length in beats. */ beats = 0
  sections: SongPart[] = []
  /** Name of the recording, if it is one. */ track?: string
  /** @internal */ gain = 1; /** @internal */ score?: Score; /** @internal */ sheet?: Style; /** @internal */ found?: Heartbeat; private list?: SongNote[]
  /** Length in seconds, with the last chord. */ get seconds() { return this.time(this.beats) + (this.track ? 0 : 1.6) }
  /** Seconds from the first beat to a beat, as it is played (some styles swing). */ time(beat: number) { return (this.score ? swung(beat, this.score.swing) : beat) * 60 / this.bpm }
  /** The beat at a moment, in seconds from the first beat. */ beat(seconds: number) { return seconds * this.bpm / 60 }
  /** Which part of the song a beat belongs to. */ section(beat: number): SongPart { let s = this.sections[0]; for (const x of this.sections) if (x.at <= beat + 1e-6) s = x; return s }
  /** Everything that is played between two beats, or only one role ('melody', 'bass', 'drum' …) or instrument. */
  notes(from = 0, to = Infinity, part?: string): SongNote[] {
    this.list ??= this.score ? this.score.parts.flatMap((p) => p.notes.filter((n) => loudness(p.def, this.section(n.t).level) >= 0.02).map((n) => ({ ...n, part: p.inst, role: p.def.role }))).sort((a, b) => a.t - b.t || a.p - b.p) : this.heard()
    return this.list.filter((n) => n.t >= from && n.t < to && (!part || n.part === part || n.role === part))
  }
  private heard(): SongNote[] {
    const f = this.found!, out: SongNote[] = []; for (let i = 0; i < f.on.length; i += 4) { const t = Math.round((f.on[i] - f.beat) * this.bpm / 60 * 48) / 48; if (t < 0 || t >= this.beats) continue; const v = 0.3 + f.on[i + 1] / 9 * 0.7, kind = f.on[i + 3]; if (kind & 1) out.push({ t, d: 0.25, p: 0, v, part: 'kick', role: 'drum' }); if (kind & 2) out.push({ t, d: 0.5, p: 60 + f.on[i + 2] * 2.4, v, part: 'tune', role: 'melody' }) } return out.sort((a, b) => a.t - b.t)
  }
}

const FORMS = ['ABB', 'ABCB', 'ABABCB', 'ABABCBB', 'AABABCBB', 'AABABCABB', 'AABBAABBCABB', 'AABBAABBCAABBCABB']
const NAMES: Record<string, SongPart['name']> = { i: 'intro', A: 'verse', B: 'chorus', C: 'break', E: 'ending' }
/** How well a chorus sticks: phrases that say the same again, no long leaps, higher than the verse. */
export function sticks(s: Song): number {
  const line = (name: string) => { const x = s.sections.find((p) => p.name === name)!, at = new Set<number>(); return s.score!.parts.filter((p) => p.def.role === 'melody').flatMap((p) => p.notes).filter((n) => n.t >= x.at && n.t < x.at + x.beats).sort((a, b) => a.t - b.t).filter((n) => { const k = Math.round((n.t - x.at) * 24); if (at.has(k)) return false; at.add(k); return true }).map((n) => ({ t: n.t - x.at, p: n.p % 12 + 12 * Math.floor(n.p / 12) })) }
  const like = (l: { t: number; p: number }[]) => {
    const P = 2 * s.meter, ph = [0, 1, 2, 3].map((i) => l.filter((n) => n.t >= i * P && n.t < (i + 1) * P)); let q = 0, c = 0
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const a = ph[i], b = ph[j]; if (!a.length || !b.length) continue; let same = 0, n = 0; q += 2 * a.filter((x) => b.some((y) => Math.abs(y.t - x.t - (j - i) * P) < 0.02)).length / (a.length + b.length); for (let k = 1; k < Math.min(a.length, b.length); k++) { n++; if (Math.abs(a[k].p - a[k - 1].p - b[k].p + b[k - 1].p) < 2) same++ } q += same / Math.max(1, n); c++ } return c ? q / c : 0
  }
  const c = line('chorus'), v = line('verse'), mean = (l: { p: number }[]) => l.reduce((a, b) => a + b.p, 0) / Math.max(1, l.length); let far = 0; for (let i = 1; i < c.length; i++) if (Math.abs(c[i].p - c[i - 1].p) > 7) far++
  return like(c) * 2 + like(v) - far / Math.max(1, c.length) * 4 + (v.length && mean(c) > mean(v) + 1 ? 0.6 : 0) - Math.abs(c.length / 32 - 1) * 0.4
}
/** How much louder a style is with everybody playing than the others, in dB. */
const LOUD: Record<string, number> = { chiptune: 0, jazz: 0.6, lofi: -1.2, puzzle: -0.7, heavymetal: 1.2, folk: 0.8, pirate: 0.7, funk: 2.3, techno: 1.8, eastern: 4.6, synthwave: 1.4, winter: 2 }
/** Writes a song in a style: a few are tried, and the one that sticks is kept. The same options always give the same song. */
export function write(o: SongOptions, style: string): Song {
  const seed = o.seed ?? STYLES[style].first ?? 1; let best!: Song, top = -99; for (const k of [0, 1009, 2003, 3001]) { const s = draft(o, style, seed + k), q = sticks(s); if (q > top) { top = q; best = s } } return best
}
function draft(o: SongOptions, style: string, seed: number): Song {
  const S0 = STYLES[style], M = S0.meter ?? 4, B = S0.bars ?? 8, bpm = Math.round(Math.min(220, Math.max(40, o.tempo ?? S0.bpm[0] + (seed * 0.618 % 1) * (S0.bpm[1] - S0.bpm[0])))), bar = 60 * M / bpm, intro = bar > 2.7 ? 2 : 4
  const long = (f: string) => (intro + 1 + [...f].reduce((n, c) => n + (c === 'C' ? 4 : B), 0)) * bar, want = Math.min(400, Math.max(20, o.seconds ?? 90)), off = (f: string) => Math.abs(Math.log(long(f) / want)), form = FORMS.reduce((a, b) => off(b) < off(a) ? b : a)
  const S: Style = { ...S0, form: 'i' + form, intro, bridge: 4, tune: S0.tune && { ...S0.tune, hook: true } }
  let key: number | undefined; if (o.key !== undefined) key = Math.round(69 + 12 * Math.log2(hz(o.key + '4') / 440)) % 12
  const score = compose(style, { seed, bpm, key, shade: o.mood }, S), song = new Song()
  Object.assign(song, { style, bpm, meter: M, beats: score.bars * M + M, gain: 10 ** (-(LOUD[style] ?? 1.2) / 20), score, sheet: S, about: S0.about })
  const count = { A: 0, B: 0 } as Record<string, number>, choruses = [...form].filter((c) => c === 'B').length
  song.sections = score.sections.map((s) => {
    const n = count[s.letter] = (count[s.letter] ?? 0) + 1, level = s.letter === 'i' ? 0.34 : s.letter === 'C' ? 0.28 : s.letter === 'A' ? Math.min(0.6, 0.42 + n * 0.06) : n === choruses ? 1 : 0.7 + 0.2 * (n - 1) / Math.max(1, choruses - 1)
    return { name: NAMES[s.letter], at: s.bar * M, beats: s.bars * M, level, nth: n }
  })
  const end = score.bars * M; song.sections.push({ name: 'ending', at: end, beats: M, level: 1, nth: 1 }); finale(score, end, M); return song
}
/** The last chord: everybody on the keynote, once, and let it ring. */
function finale(s: Score, t: number, M: number) {
  const c = readChord(s.scale.includes(3) && !s.scale.includes(4) ? 'i' : 'I', s.key), near = (p: number, pc: number) => p + (((pc - p) % 12 + 18) % 12 - 6)
  for (const p of s.parts) {
    const d = p.def, last = p.notes.at(-1), put = (q: number, v: number, at = t, long = M * 1.1) => p.notes.push({ t: at, d: long, p: q, v }), lo = d.lo ?? 48, hi = d.hi ?? 76; if (!last || (d.on && !d.on.includes('B') && !d.on.includes('A'))) continue
    if (d.role === 'drum') { if (/kick|crash|taiko$|timpani|boom|frame|djembe|snare/.test(p.inst)) put(d.lo ? near(d.lo, s.key) : 0, 1) }
    else if (d.role === 'pad' || d.role === 'comp') for (const q of voicing(c, d.voices ?? 4, lo, hi, p.notes.slice(-(d.voices ?? 4)).map((n) => n.p).sort((a, b) => a - b))) put(q, 0.85)
    else if (d.role === 'bass' || d.role === 'walk' || d.role === 'riff' || d.role === 'drone') { let q = near(lo + 5, s.key); if (q < lo) q += 12; put(q, 0.95) }
    else if (d.role === 'arp') c.tones.forEach((k, i) => put(near(Math.round((lo + hi) / 2), s.key) + k, 0.8, t + i * 0.25))
    else if (d.role === 'melody') put(near(last.p, s.key), 0.95)
    else if (d.role === 'start') put(d.lo ? near(d.lo, s.key) : 0, 0.95)
  }
}
/** Parts that carry the tune: they step back when notes are missed. */
export const tuneful = (d: PartDef) => d.role === 'melody' || d.role === 'harmony'
export const drumming = (d: PartDef) => d.role === 'drum'

/** The song a recording holds, from what the build found in it. */
export function recorded(o: SongOptions, track: string, f: Heartbeat, title?: string): Song {
  const s = new Song(), M = f.meter || 4, bar = 60 * M / f.bpm, end = Math.min(o.seconds ?? 150, f.dur - f.beat - 0.3), bars = Math.max(4, Math.floor(end / bar + 0.05)), full = (a: number, n: number) => { const l = f.bars.slice(a, a + n); return l.reduce((x, y) => x + y, 0) / Math.max(1, l.length) / 9 }
  Object.assign(s, { bpm: f.bpm, meter: M, beats: bars * M, track, found: f, style: 'recording', name: title ?? track })
  const cuts: number[] = []; for (let b = 0; b < bars; b += 8) cuts.push(b); if (cuts.length > 1 && bars - cuts.at(-1)! < 4) cuts.pop()
  const all = cuts.map((b, i) => full(b, (cuts[i + 1] ?? bars) - b)), top = Math.max(...all), low = Math.min(...all), n: Record<string, number> = {}
  s.sections = cuts.map((b, i) => { const k = top - low < 0.08 ? 0.6 : (all[i] - low) / (top - low), name: SongPart['name'] = i === 0 && k < 0.6 ? 'intro' : k > 0.72 ? 'chorus' : i > 1 && k < 0.25 ? 'break' : 'verse'; return { name, at: b * M, beats: ((cuts[i + 1] ?? bars) - b) * M, level: 0.35 + 0.6 * k, nth: n[name] = (n[name] ?? 0) + 1 } }); return s
}

/** The engine's own album: every song with its name, place and colours. */
export const ALBUM: (SongOptions & { name: string; style: string; place: string; by: string; colors: [string, string, string] })[] = [
  { name: t`Tin Parade` /* a song */, style: 'puzzle', seed: 54, place: t`The toymaker's window` /* where a song plays */, by: 'The Wind-Ups', colors: ['#ffcf4a', '#ff7a6b', '#2b2148'] },
  { name: t`Barley Moon` /* a song */, style: 'folk', seed: 23, place: t`A barn after the harvest` /* where a song plays */, by: 'Hob & Daughters', colors: ['#ffb14a', '#8fd16a', '#2a1c14'] },
  { name: t`Neon Harbour` /* a song */, style: 'synthwave', seed: 33, place: t`The docks at midnight` /* where a song plays */, by: 'Velvet Circuit', colors: ['#ff4fa3', '#37e0ff', '#150f38'] },
  { name: t`Rooftop Rain` /* a song */, style: 'lofi', seed: 20, place: t`Above the sleeping town` /* where a song plays */, by: 'Miss Pigeon', colors: ['#8fb8ff', '#ffc58a', '#1c2238'] },
  { name: t`Cartridge Kid` /* a song */, style: 'chiptune', seed: 11, place: t`Inside an arcade machine` /* where a song plays */, by: 'Eight Bit Betty', colors: ['#5dff8a', '#ffe14a', '#0d1b2e'] },
  { name: t`Alley Cat Strut` /* a song */, style: 'jazz', seed: 57, place: t`Behind the Blue Lamp Club` /* where a song plays */, by: 'The Whisker Trio', colors: ['#5aa9ff', '#ffbf5a', '#11152b'] },
  { name: t`Salt and Thunder` /* a song */, style: 'pirate', seed: 50, place: t`A deck in high seas` /* where a song plays */, by: 'The Bilge Choir', colors: ['#3fd6c8', '#ffd07a', '#0c2233'] },
  { name: t`Paper Lanterns` /* a song */, style: 'eastern', seed: 28, place: t`The lake of wishes` /* where a song plays */, by: 'Crane & Reed', colors: ['#ff8a4a', '#ffd9a0', '#24122b'] },
  { name: t`Hot Gravy` /* a song */, style: 'funk', seed: 35, place: t`Saturday at the Gold Room` /* where a song plays */, by: 'Big Onion', colors: ['#ff9a2e', '#c45bff', '#2a0f2e'] },
  { name: t`First Snow` /* a song */, style: 'winter', seed: 21, place: t`The skating pond` /* where a song plays */, by: 'North Window', colors: ['#a8e4ff', '#ff8fb0', '#14243f'] },
  { name: t`Night Express` /* a song */, style: 'techno', seed: 42, place: t`Carriage nine, 180 miles an hour` /* where a song plays */, by: 'Signal Red', colors: ['#38f0ff', '#ff3d5e', '#080d1f'] },
  { name: t`The Iron Wyrm` /* a song */, style: 'heavymetal', seed: 27, place: t`The mouth of the volcano` /* where a song plays */, by: 'Anvilheart', colors: ['#ff4a2e', '#ffc23a', '#1c0a0a'] },
]
export const idOf = (name: string) => sourceOf(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
export const styleOf = (s: string) => STYLES[s] ? s : STYLE_ALSO[s]
