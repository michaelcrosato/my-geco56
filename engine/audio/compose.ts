// The composer: turns a style and a seed into a score. Harmony with voice leading, bass, drums with fills, arpeggios,
// and tunes built from a motif that returns changed. Nothing here makes sound; music.ts plays the score.
import { Dice } from './dsp'
import { STYLES, type PartDef, type Style } from './styles'

export interface Note { /** Beats from the start of the piece. */ t: number; /** Length in beats. */ d: number; /** MIDI pitch, 0 for drums. */ p: number; /** How hard, 0..1. */ v: number }
export interface Part { def: PartDef; inst: string; notes: Note[] }
export interface Section { letter: string; bar: number; bars: number; /** Which time this letter comes round, from 0. */ nth: number }
export interface Chord { /** Beat it starts on. */ t: number; d: number; name: string; /** Pitch class of the root. */ root: number; /** Semitones above the root. */ tones: number[]; /** Pitch class in the bass. */ bass: number }
/** One time through a composed piece. */
export interface Song { style: string; bpm: number; /** Beats in a bar. */ meter: number; swing: [number, number]; key: number; scale: number[]; bars: number; sections: Section[]; chords: Chord[]; parts: Part[]; pass: number; seed: number }

export const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
  pentatonic: [0, 2, 4, 7, 9], minpent: [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10], hirajoshi: [0, 2, 3, 7, 8], insen: [0, 1, 5, 7, 10], gypsy: [0, 1, 4, 5, 7, 8, 11],
}
const STEP: Record<string, number> = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 }
const KINDS: Record<string, number[]> = { '': [0, 4, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], 9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], 6: [0, 4, 7, 9], 69: [0, 4, 7, 9, 14], add9: [0, 4, 7, 14], 13: [0, 4, 10, 14, 21], sus4: [0, 5, 7], sus2: [0, 2, 7], 5: [0, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], hdim: [0, 3, 6, 10], aug: [0, 4, 8], '7b9': [0, 4, 7, 10, 13], '7sus4': [0, 5, 7, 10], '7#9': [0, 4, 7, 10, 15] }
/** Reads chord symbols relative to the key: 'I', 'iv', 'bVII', 'V7b9', 'ii9', 'V/3' (third in the bass), 'II/t' (keynote in the bass). */
export function readChord(sym: string, key: number): Omit<Chord, 't' | 'd'> {
  const m = /^([b#]?)(vii|vi|iv|v|iii|ii|i)(.*?)(?:\/(\w))?$/i.exec(sym); if (!m) throw new Error(`chord "${sym}"`)
  const low = m[2] === m[2].toLowerCase(), root = STEP[m[2].toLowerCase()] + (m[1] === 'b' ? -1 : m[1] ? 1 : 0), base = KINDS[m[3]]; if (!base) throw new Error(`chord "${sym}"`)
  const tones = base.map((t) => low && t === 4 ? 3 : t), r = (root + key + 24) % 12, b = m[4]
  return { name: sym, root: r, tones, bass: b === 't' ? key % 12 : b ? (r + (b === '3' ? tones[1] : b === '5' ? 7 : b === '7' ? tones[3] ?? 10 : 0)) % 12 : r }
}

const pick = <T>(R: Dice, l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(R.next() * l.length))]
const near = (p: number, pc: number) => { const d = ((pc - p) % 12 + 18) % 12 - 6; return p + d }
const mod = (a: number, n: number) => ((a % n) + n) % n

/** Lays a chord out in a register so that every voice moves as little as it can from the chord before. */
export function voicing(c: { root: number; tones: number[] }, n: number, lo: number, hi: number, prev?: number[]): number[] {
  // With few voices the fifth goes first, then the root (the bass has it).
  const rank = c.tones.length > n ? c.tones.filter((t) => t !== 7).concat(7).slice(c.tones.length - 1 > n ? 1 : 0, (c.tones.length - 1 > n ? 1 : 0) + n) : c.tones, pcs = rank.map((t) => (c.root + t) % 12)
  let best: number[] = [], score = Infinity; const mid = (lo + hi) / 2
  for (let start = lo; start <= Math.min(hi - 5, lo + 14); start++) {
    if (!pcs.includes(start % 12)) continue
    for (const spread of [0, 1]) {
      const out = [start], left = pcs.filter((p) => p !== start % 12); let at = start
      while (out.length < n) { const pool = left.length ? left : pcs, next = Math.min(...pool.map((p) => { let q = at + 1 + mod(p - at - 1, 12); if (spread && out.length === 1 && q - at < 5) q += 12; return q })); out.push(next); const i = left.indexOf(next % 12); if (i >= 0) left.splice(i, 1); at = next }
      if (at > hi + 2) continue
      let s = Math.abs(out.reduce((a, b) => a + b, 0) / n - mid) * 0.35; if (prev) out.forEach((p, i) => { const q = prev[Math.min(i, prev.length - 1)]; s += Math.abs(p - q) * (i === n - 1 ? 1.3 : 1) })
      for (let i = 1; i < n; i++) if (out[i] - out[i - 1] < 3 && out[i - 1] < 55) s += 6 // no mud in the depths
      if (s < score) { score = s; best = out }
    }
  }
  return best.length ? best : pcs.map((p) => near(Math.round(mid), p)).sort((a, b) => a - b)
}

interface Ground { chordAt(t: number): Chord; key: number; scale: number[]; meter: number }
/** The pitch of a step of the scale, counted from the keynote nearest below lo. */
const degree = (g: Ground, base: number, k: number) => { const n = g.scale.length; return base + 12 * Math.floor(k / n) + g.scale[mod(k, n)] }
const inChord = (c: Chord, p: number) => c.tones.some((t) => (c.root + t) % 12 === mod(p, 12))
/** Bends a pitch so that it does not rub against the chord. */
const agree = (c: Chord, p: number, firm: boolean) => { if (inChord(c, p)) return p; for (const d of [1, -1]) if (inChord(c, p + d) && (firm || c.tones.some((t) => (c.root + t) % 12 === mod(p + d, 12) && t === 4))) return p + d; return p }

/** Reads 'x--x..x-' into [start, length] in beats. */
const beats = (cell: string, meter: number): [number, number, boolean][] => { const out: [number, number, boolean][] = [], w = meter / cell.length; for (let i = 0; i < cell.length; i++) if (cell[i] === 'x' || cell[i] === 'X') { let n = 1; while (cell[i + n] === '-') n++; out.push([i * w, n * w, cell[i] === 'X']) } return out }

/** Writes a tune over the chords: many are tried and the most singable wins. */
export function tune(g: Ground, o: { cells: string[]; from: number; bars: number; lo: number; hi: number; leap?: number; rest?: number; /** The third phrase says the first again, so that it sticks. */ hook?: boolean }, R: Dice): Note[] {
  const n = g.scale.length, base = o.lo + mod(g.key - o.lo, 12) - 12, top = o.hi, M = g.meter
  let best: Note[] = [], score = -Infinity
  for (let k = 0; k < 90; k++) {
    const a = pick(R, o.cells), b = pick(R, o.cells), c = pick(R, o.cells), motif = [...beats(a, M), ...beats(b, M).map(([t, d, x]) => [t + M, d, x] as [number, number, boolean])]
    if (motif.length < 3) continue
    const last = beats(c, M).filter(([t]) => t < M / 2), end: [number, number, boolean][] = [...last, [M, M * 0.9, true]]
    const steps = motif.map((_, i) => i === 0 ? 0 : pick(R, R.next() < 0.18 * (o.leap ?? 1) ? [3, 4, -3, 2, 5] : [1, 1, -1, -1, 2, -2, 0, 1])), out: Note[] = [], start = Math.round(n * (0.7 + R.next() * 0.9)), rise = pick(R, [1, 2, 2, 3])
    const phrases = Math.max(1, Math.round(o.bars / 2)); let deg = start
    for (let ph = 0; ph < phrases; ph++) {
      const lastOne = ph === phrases - 1, half = ph === (phrases >> 1) - 1 && phrases > 2, r = lastOne ? [...motif.filter(([t]) => t < M), ...end.map(([t, d, x]) => [t + 0, d, x] as [number, number, boolean]).filter(([t]) => t >= M)] : half ? [...motif.filter(([t]) => t < M * 1.5), [M * 1.5, M * 0.45, true] as [number, number, boolean]] : motif
      const aim = start + (ph === 1 ? rise : ph === 2 ? (o.hook ? 0 : rise + 1) : ph === 3 ? 1 : 0) * (phrases > 2 ? 1 : 0.5); deg = Math.round(ph === 0 ? start : aim)
      r.forEach(([t, d, x], i) => {
        const at = o.from + ph * 2 * M + t, c = g.chordAt(at + 0.01), strong = t % (M === 3 ? M : 2) < 0.01 || d >= 1.5 || x; if (i) deg += steps[Math.min(i, steps.length - 1)]
        while (degree(g, base, deg) > top) deg -= 2; while (degree(g, base, deg) < o.lo) deg += 2
        if (strong && !inChord(c, degree(g, base, deg))) { let bestD = deg, bd = 9; for (let q = -3; q <= 3; q++) if (inChord(c, degree(g, base, deg + q)) && Math.abs(q + 0.1) < bd) { bd = Math.abs(q + 0.1); bestD = deg + q } deg = bestD }
        let p = agree(c, degree(g, base, deg), strong)
        if (lastOne && i === r.length - 1) { const home = [c.root, (c.root + c.tones[1]) % 12].map((pc) => near(p, pc)); p = home.sort((u, v) => Math.abs(u - p) - Math.abs(v - p))[0]; while (p > top) p -= 12; while (p < o.lo) p += 12 }
        out.push({ t: at, d, p, v: 0.62 + (x ? 0.2 : 0) + (t % 1 < 0.01 ? 0.08 : 0) + (ph === 2 ? 0.08 : 0) })
      })
    }
    out.forEach((x, i) => { const next = out[i + 1]; if (next) x.d = Math.min(x.d, next.t - x.t) })
    // What makes a tune worth keeping.
    let s = 0, peak = -1, peaks = 0, low = 999, same = 0
    out.forEach((x, i) => { if (x.p > peak) { peak = x.p; peaks = 1 } else if (x.p === peak) peaks++; low = Math.min(low, x.p); if (!i) return; const j = x.p - out[i - 1].p, a = Math.abs(j); s += a === 0 ? (++same > 1 ? -3 : -0.4) : (same = 0, a <= 2 ? 1 : a <= 4 ? 0.7 : a <= 7 ? 0 : -2.5 * a / 7); if (i > 1) { const j0 = out[i - 1].p - out[i - 2].p; if (Math.abs(j0) > 5) s += Math.sign(j0) !== Math.sign(j) && a <= 4 ? 1.2 : -2 } const c = g.chordAt(x.t + 0.01); if (x.d >= 1 && !inChord(c, x.p)) s -= 2.5; if (!inChord(c, x.p) && a > 3) s -= 1.5 })
    s /= Math.sqrt(out.length); const range = peak - low, when = out.findIndex((x) => x.p === peak) / out.length; s += range < 5 ? -4 : range > 17 ? -3 : 1; s += peaks === 1 ? 1.2 : peaks === 2 ? 0.4 : -0.6; s += when > 0.4 && when < 0.85 ? 1 : 0; s -= Math.abs(out.length / o.bars - 4.2) * 0.25 * (o.rest ?? 1); s += R.next() * 0.8
    if (s > score) { score = s; best = out }
  }
  return best
}
/** The same tune with small decorations, for when it comes round again. */
function decorate(g: Ground, notes: Note[], R: Dice, amount: number): Note[] {
  return notes.flatMap((x, i) => { const next = notes[i + 1]; if (x.d >= 1 && next && R.next() < amount && Math.abs(next.p - x.p) <= 7 && next.t - x.t - x.d < 0.1) { const up = next.p >= x.p, c = g.chordAt(x.t + x.d / 2), pass = agree(c, nextInScale(g, up ? next.p : next.p, up ? -1 : 1), false); return [{ ...x, d: x.d - 0.5 }, { t: x.t + x.d - 0.5, d: 0.5, p: pass, v: x.v * 0.85 }] } return [x] })
}
const nextInScale = (g: Ground, p: number, dir: number) => { for (let q = p + dir; Math.abs(q - p) < 4; q += dir) if (g.scale.includes(mod(q - g.key, 12))) return q; return p + dir * 2 }

const DARK: Record<string, string> = { I: 'i', IV: 'iv', ii: 'iv', iii: 'bIII', vi: 'bVI', II: 'bII' }, BRIGHT: Record<string, string> = { i: 'I', iv: 'IV', v: 'V', bIII: 'iii', bVI: 'vi', bVII: 'V', bII: 'ii', bV: 'IV' }
/** The same harmony in the other mood: major to minor, or minor to major. */
function shaded(sym: string, to?: 'bright' | 'dark') {
  if (!to) return sym
  const m = /^([b#]?(?:vii|vi|iv|v|iii|ii|i))(.*?)(\/\w)?$/i.exec(sym)!, r = (to === 'dark' ? DARK : BRIGHT)[m[1]]; if (!r) return sym
  const small = r.replace('b', '') === r.replace('b', '').toLowerCase(), k = m[2]; return r + (to === 'dark' ? (small ? ({ maj7: '7', maj9: '9' } as any)[k] ?? k : k === '7' ? 'maj7' : k === '9' ? 'maj9' : k) : k === 'hdim' || k === '7b9' ? '7' : k === '7' && !small && r !== 'V' ? 'maj7' : k) + (m[3] ?? '')
}
const MODE: Record<string, Record<string, string>> = { dark: { major: 'minor', lydian: 'minor', mixolydian: 'dorian', pentatonic: 'minpent' }, bright: { minor: 'major', dorian: 'mixolydian', phrygian: 'major', harmonic: 'major', hirajoshi: 'pentatonic', minpent: 'pentatonic' } }

/** Composes one time through a piece. pass counts up as it goes on, so that it never quite repeats. */
export function compose(name: string, o: { seed?: number; key?: number; bpm?: number; pass?: number; bars?: number; shade?: 'bright' | 'dark' } = {}, S: Style = STYLES[name]): Song {
  const seed = o.seed ?? 1, pass = o.pass ?? 0, R = new Dice(seed * 131 + 7), V = new Dice(seed * 131 + 7 + pass * 977)
  const key = o.key ?? pick(R, S.keys), bpm = Math.round(o.bpm ?? S.bpm[0] + R.next() * (S.bpm[1] - S.bpm[0])), mode = S.scale ?? 'major', scale = SCALES[(o.shade && MODE[o.shade][mode]) ?? mode], M = S.meter ?? 4, B = o.bars ?? S.bars ?? 8
  const plan: Record<string, string> = {}; for (const [l, list] of Object.entries(S.chords)) plan[l] = pick(R, list)
  // form
  const form = pass ? S.form.replace(/^i/, '') : S.form, sections: Section[] = [], seen: Record<string, number> = {}; let bar = 0
  for (const letter of form) { const bars = letter === 'i' ? S.intro ?? 4 : letter === 'C' ? S.bridge ?? B : B, nth = seen[letter] = (seen[letter] ?? -1) + 1; sections.push({ letter, bar, bars, nth: nth + pass * 2 }); bar += bars }
  // harmony
  const chords: Chord[] = []
  for (const s of sections) { const list = (plan[s.letter] ?? plan.A).split('|'); for (let b = 0; b < s.bars; b++) { const syms = list[b % list.length].trim().split(/\s+/), d = M / syms.length; syms.forEach((c, i) => chords.push({ t: (s.bar + b) * M + i * d, d, ...readChord(shaded(c, o.shade), key) })) } }
  const g: Ground = { key, scale, meter: M, chordAt: (t) => { let a = 0, b = chords.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (chords[m].t <= t + 1e-6) a = m; else b = m - 1 } return chords[a] } }
  // tunes: one for each letter, written once per piece
  const lead = S.tune, tunes: Record<string, Note[]> = {}
  if (lead) for (const s of sections) if (s.letter !== 'i' && !tunes[s.letter] && (lead.on ?? 'AB').includes(s.letter)) { const T = new Dice(seed * 977 + s.letter.charCodeAt(0)), up = s.letter === 'B' ? lead.lift ?? 3 : 0; tunes[s.letter] = tune(g, { cells: (s.letter === 'B' && lead.cellsB) || lead.cells, from: s.bar * M, bars: s.bars, lo: lead.lo + up, hi: lead.hi + up, leap: lead.leap, rest: lead.busy, hook: lead.hook }, T).map((x) => ({ ...x, t: x.t - s.bar * M })) }

  const parts: Part[] = S.parts.map((def) => ({ def, inst: typeof def.inst === 'string' ? def.inst : pick(new Dice(seed * 31 + def.inst.length + (def.id?.length ?? 0)), def.inst), notes: [] }))
  for (const p of parts) write(p, S, g, sections, tunes, chords, V, M, seed)
  return { style: name, bpm, meter: M, swing: S.swing ?? [0.5, 0.5], key, scale, bars: bar, sections, chords, parts, pass, seed }
}

const ENERGY: Record<string, number> = { i: 0.8, A: 0.88, B: 1, C: 0.85 }
const INDEX = '0123456789abcdefg'
function write(p: Part, S: Style, g: Ground, sections: Section[], tunes: Record<string, Note[]>, chords: Chord[], V: Dice, M: number, seed: number) {
  const def = p.def, out = p.notes, lo = def.lo ?? 48, hi = def.hi ?? 76, loud = (x: number) => Math.min(1, Math.max(0.08, x)); let prev: number[] | undefined
  const put = (t: number, d: number, pitch: number, v: number) => { if (d > 0.01) out.push({ t: Math.max(0, t), d, p: pitch, v: loud(v) }) }
  for (const s of sections) {
    if (def.on && !def.on.includes(s.letter)) continue
    if (def.late && s.nth < def.late) continue
    if (def.first && s.nth >= def.first) continue
    const t0 = s.bar * M, e = (ENERGY[s.letter] ?? 0.9) * (def.gainB && s.letter === 'B' ? def.gainB : 1)
    if (def.role === 'start') { put(t0, def.d ?? 4, def.lo ? near(def.lo, g.chordAt(t0).root) : 0, 0.9 * e); continue }
    if (def.role === 'leadin') { if (s.bars >= 4) put(t0 + s.bars * M - (def.d ?? 4), def.d ?? 4, 0, 0.8); continue }
    if (def.role === 'drone') { for (let b = 0; b < s.bars; b += def.every ?? 4) { const c = g.chordAt(t0 + b * M), L = Math.min(def.every ?? 4, s.bars - b) * M; for (const k of def.tones ?? [0]) put(t0 + b * M, L + 0.5, near(lo, (def.pedal ? g.key : c.root) + k), 0.7 * e) } continue }
    if (def.role === 'event') { for (let b = 0; b < s.bars; b++) if (V.next() < (def.chance ?? 0.3)) { const at = t0 + (b + V.next() * 0.8) * M, c = g.chordAt(at), k = def.tones ? pick(V, def.tones) : pick(V, c.tones); put(at, def.d ?? 3, def.lo ? near(lo + Math.floor(V.next() * (hi - lo)), g.key + k) : 0, 0.45 + V.next() * 0.5) } continue }
    if (def.role === 'melody' || def.role === 'harmony') {
      let notes = tunes[s.letter]; if (!notes) continue
      if (s.nth % 2 === 1) notes = decorate(g, notes.map((x) => ({ ...x, t: x.t + t0 })), new Dice(seed + s.nth * 7), S.tune?.ornament ?? 0.35).map((x) => ({ ...x, t: x.t - t0 }))
      const shift = 12 * (def.oct ?? 0)
      for (const x of notes) {
        const at = t0 + x.t, c = g.chordAt(at + 0.01); let q = x.p + shift
        if (def.role === 'harmony') { let h = q - 1, k = 0; while (k < 9 && !(g.scale.includes(mod(h - g.key, 12)) && q - h >= 3 && (inChord(c, h) || q - h === 5 || x.d < 0.6))) { h--; k++ } q = h }
        while (q > 108) q -= 12; put(at + (def.lag ?? 0), x.d * (def.legato ?? 0.95), q, x.v * e)
        if (S.tune?.grace && x.d >= 0.9 && x.t % 1 < 0.01 && V.next() < S.tune.grace && def.role === 'melody') { out[out.length - 1].t += 0.09; out[out.length - 1].d -= 0.09; put(at, 0.09, nextInScale(g, q, V.next() < 0.7 ? 1 : -1), x.v * 0.7 * e) }
      }
      continue
    }
    if (def.role === 'counter') { // a slow second voice on the notes that colour each chord
      let last = prev?.[0] ?? Math.round((lo + hi) / 2)
      for (const c of chords) if (c.t >= t0 && c.t < t0 + s.bars * M) { const cand = c.tones.filter((t) => t !== 0 && t !== 7).concat(c.tones.length > 3 ? [] : [7]).map((t) => near(last, c.root + t)).filter((x) => x >= lo && x <= hi), q = cand.sort((a, b) => Math.abs(a - last) - Math.abs(b - last))[0] ?? near(last, c.root); put(c.t, c.d * 0.98, q, 0.6 * e); last = q }
      prev = [last]; continue
    }
    if (def.role === 'walk') { // a jazz bass that strolls from root to root
      for (let b = 0; b < s.bars; b++) for (let q = 0; q < M; q++) {
        const at = t0 + b * M + q, c = g.chordAt(at + 0.01), next = g.chordAt(at + 1.01), first = Math.abs(c.t - at) < 0.01, lastBeat = next !== c, from: number = prev?.[0] ?? lo + 7; let n: number
        if (first) n = near(from, c.bass); else if (lastBeat) { const goal = near(from, next.bass); n = goal + (V.next() < 0.5 ? 1 : -1) * (V.next() < 0.6 ? 1 : 2) } else n = near(from + pick(V, [3, 4, -3, 5]), c.root + pick(V, [c.tones[1], 7, c.tones[1], 0]))
        while (n > hi) n -= 12; while (n < lo) n += 12; put(at, 0.92, n, (0.72 + (q % 2 ? 0.1 : 0) + V.next() * 0.08) * e); if (V.next() < 0.1) put(at + 0.66, 0.25, n, 0.4 * e); prev = [n]
      }
      continue
    }
    const byLetter = typeof def.play === 'string' ? def.play : def.play?.[s.letter] ?? def.play?.A ?? 'x---', bars = byLetter.split('|'), fill = typeof def.play === 'object' ? def.play.fill : undefined
    if (def.role === 'pad') { for (const c of chords) if (c.t >= t0 && c.t < t0 + s.bars * M) { prev = voicing(c, def.voices ?? 4, lo, hi, prev); for (const q of prev) put(c.t, c.d + (def.over ?? 0.1), q, (0.62 + 0.1 * V.next()) * e) } continue }
    for (let b = 0; b < s.bars; b++) {
      const bt = t0 + b * M, pat = fill && b === s.bars - 1 && s.bars >= 4 ? fill : bars[b % bars.length], w = M / pat.length
      for (let i = 0; i < pat.length; i++) {
        const ch = pat[i]; if (ch === '.' || ch === '-' || ch === ' ') continue
        const at = bt + i * w, c = g.chordAt(at + 0.01); let n = 1; while (pat[i + n] === '-') n++; const d = n * w, onBeat = Math.abs(at % 1) < 0.01, human = (V.next() - 0.5) * 0.09
        const v = (/[XD]/.test(ch) ? 0.95 : ch === 'o' ? 0.36 : 0.68 + (onBeat ? 0.09 : 0)) + human
        if (def.role === 'drum') { const f = def.lo ? near(def.lo, g.key + (INDEX.indexOf(ch) > 0 ? [0, 0, 3, 5, 7, 10][INDEX.indexOf(ch)] ?? 0 : 0)) : 0; if (ch === 'r') { put(at, w / 2, f, 0.5 * e); put(at + w / 2, w / 2, f, 0.62 * e) } else if (ch === 't') for (let k = 0; k < 3; k++) put(at + k * w / 3, w / 3, f, (0.45 + k * 0.1) * e); else put(at, d, f, v * e); if (def.maybe && V.next() < def.maybe) put(at + w, w, f, 0.3 * e); continue }
        if (def.role === 'bass') { const k = +ch, up = k === 8 ? 12 : 0, tone = k === 1 || k === 8 ? c.bass : k === 5 ? c.root + 7 : k === 3 ? c.root + c.tones[1] : k === 7 ? c.root + (c.tones[3] ?? 10) : k === 6 ? c.root + 9 : k === 4 ? c.root + 5 : k === 2 ? c.root + 2 : c.bass; let q = near(lo + 5, tone); while (q < lo) q += 12; if (k !== 1 && k !== 8 && q < near(lo + 5, c.bass) && q + 12 <= hi) q += 12; put(at, d * (def.legato ?? 0.92), q + up, v * e); continue }
        if (def.role === 'riff') { const k = INDEX.indexOf(ch); if (k >= 0) { let q = near(lo + 3, c.root); while (q < lo) q += 12; put(at, d * (def.legato ?? 0.95), q + k, v * e) } continue }
        if (def.role === 'arp') { const k = INDEX.indexOf(ch); if (k < 0) continue; const set = [...new Set(c.tones.map((t) => t % 12))].sort((a, b) => a - b), r = near(lo + 4, c.root), base = r < lo ? r + 12 : r; let q = base + set[k % set.length] + 12 * Math.floor(k / set.length); while (q > hi) q -= 12; put(at, d * (def.legato ?? 1), q, v * 0.95 * e); continue }
        // comp: chords in rhythm, strummed if asked
        prev = voicing(c, def.voices ?? 4, lo, hi, prev)
        const up = ch === 'u', order = up ? [...prev].reverse().slice(0, 3) : prev, gap = (def.strum ?? 0) * (0.8 + V.next() * 0.4); order.forEach((q, k) => put(at + k * gap, d * (def.legato ?? 0.9), q, (up ? 0.52 : v) * e * (1 - k * 0.03)))
      }
    }
  }
  out.sort((a, b) => a.t - b.t || a.p - b.p)
}
