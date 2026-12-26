// Sound made from numbers. There is no Web Audio in this file: a recipe gives the same samples in every browser, in Node and in tests.
// cook() turns a recipe into samples in small slices, so a long sound never holds up the game.

export type Wave = 'sine' | 'tri' | 'square' | 'saw' | 'noise' | 'pink' | 'brown' | 'crackle' | 'metal' | 'string'
export type BodyKind = 'wood' | 'box' | 'metal' | 'plate' | 'tin' | 'glass' | 'stone' | 'plastic' | 'skin' | 'bell' | 'bar' | 'vibes' | 'glock' | 'coin' | 'piano'
export interface RepeatOptions {
  /** How many times it sounds. */
  count: number
  /** Seconds from one to the next. */
  every: number
  /** 0 is a machine, 1 is a handful of thrown gravel. Default 0. */
  random?: number
  /** Semitones each one is higher than the last, or with random the range they are spread over. */
  pitch?: number
  /** Loudness of each one compared with the one before. Default 1. */
  fade?: number
}
/** A sound described in words and numbers. Every field is optional; start from a named one with like. */
export interface RecipeOptions {
  /** Starts from a built-in recipe and changes only what you name here. */
  like?: string
  /** The raw tone. 'string' is a plucked string, 'metal' a cymbal, 'crackle' random clicks (freq of them per second). Default 'sine'. */
  wave?: Wave
  /** Pitch at the start: Hz, or a note such as 'C5'. Default 440. */
  freq?: number | string
  /** Pitch at the end. It slides there over the whole length. */
  to?: number | string
  /** Shape of the slide: 0 is even, 4 does most of it at the start, -4 at the end. */
  curve?: number
  /** Length in seconds, without echo and room. Default 0.3. */
  seconds?: number
  /** Seconds to swell to full volume. Default 0.001. */
  attack?: number
  /** Seconds it stays at full volume before it dies away. Default 0. */
  hold?: number
  /** How it dies away: 0 is a straight line, 4 is natural (default), 8 is a very short pluck. */
  fade?: number
  /** Semitones it steps through, such as [0, 4, 7, 12] for a rising chord. */
  notes?: number[]
  /** Seconds for each of the notes. Default 0.06. */
  step?: number
  /** Wobble of the pitch: [times per second, semitones]. */
  vibrato?: [number, number]
  /** Wobble of the volume: [times per second, 0..1]. */
  tremolo?: [number, number]
  /** Slow random swelling, as of wind: [changes per second, 0..1]. */
  gust?: [number, number]
  /** Rings like a bell or growls: [pitch ratio, amount, amount at the end]. Try [3.5, 4, 0]. */
  fm?: [number, number] | [number, number, number]
  /** Loudness of the overtones, for organ-like tones: [1, 0.5, 0.25]. */
  overtones?: number[]
  /** Pulse width of 'square': 0.5 is hollow, 0.1 is thin and nasal. */
  width?: number
  /** Detuned copies for a fat sound: [how many, semitones apart]. Try [5, 0.2]. */
  unison?: [number, number]
  /** Adds hiss, 0..1. */
  noise?: number
  /** Keeps only the lows, the highs or a band around cutoff. */
  filter?: 'low' | 'high' | 'band'
  /** Where the filter works, in Hz. */
  cutoff?: number
  /** Where the filter ends up, in Hz. */
  cutoffTo?: number
  /** Shape of the filter's movement, as curve. */
  sweep?: number
  /** Resonance of the filter: 0.7 is plain, 4 whistles, 12 screams. */
  q?: number
  /** Something solid that rings when struck; freq is its lowest tone. Around layers, it rings with whatever they do. */
  body?: BodyKind
  /** How long the body or string rings: 1 is natural. */
  ring?: number
  /** Seconds the hammer touches: 0.0005 is a hard click, 0.006 a soft mallet. */
  hit?: number
  /** Speaks: vowels from a e i o u it glides through, such as 'oa'. Use with 'saw'. */
  vowel?: string
  /** Size of the throat for vowel: 1.3 is a child, 0.7 a giant. */
  throat?: number
  /** Distortion, 0..1. */
  drive?: number
  /** Old-console grit, 0..1. */
  crush?: number
  /** Says it several times: machine guns, falling glass, applause. */
  repeat?: RepeatOptions
  /** Echo: [seconds between, 0..1]. */
  echo?: [number, number]
  /** A room around it: 0.1 is a closet, 0.4 a hall, 1 a cathedral. */
  room?: number
  /** Stereo width, 0..1. For sounds that are everywhere rather than at one place. */
  wide?: number
  /** Left -1 to right 1. */
  pan?: number
  /** Seconds before it starts, for layers. */
  delay?: number
  /** Loudness: 1 is an explosion next to you, 0.3 a footstep. For layers, compared with the others. */
  volume?: number
  /** Another take of the same sound. */
  seed?: number
  /** Loops without a seam. */
  loop?: boolean
  /** More sounds mixed into this one. Filter, drive, crush, echo and room of the outer one then work on the whole mix. */
  layers?: RecipeOptions[]
}

const TAU = Math.PI * 2, K = 32, LN2 = Math.LN2 / 12
/** So many samples at the most are worked out in one go. Everything here is made while the game runs, a slice for every picture: a step that ran through a whole sound would hold it up. */
export const SLICE = 4096
type Work<T> = Generator<void, T>
/** Fast random numbers for noise. */
export class Dice {
  private s: number
  constructor(seed: number) { this.s = (Math.imul(seed + 1, 2654435761) ^ 0x9e3779b9) | 1; for (let i = 0; i < 4; i++) this.next() }
  /** 0..1 */ next() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return (s >>> 0) / 4294967296 }
  /** -1..1 */ bi() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return s / 2147483648 }
}
const NOTE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
/** Hz of a number or a note name such as 'F#3'. NaN when it is neither. */
export function hz(f: number | string): number {
  if (typeof f === 'number') return f
  const m = /^([a-g])([#b]?)(-?\d)$/i.exec(f); if (!m) return NaN
  return midiHz(NOTE[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] ? -1 : 0) + (+m[3] + 1) * 12)
}
export const midiHz = (n: number) => 440 * 2 ** ((n - 69) / 12)
/** 0..1 to 0..1 with a bend: k above 0 moves early, below 0 late. */
const bend = (u: number, k: number) => Math.abs(k) < 0.01 ? u : (1 - Math.exp(-k * u)) / (1 - Math.exp(-k))

/** Loudness over time. */
function envelope(o: RecipeOptions, n: number, sr: number) {
  const a = Math.max(0.0004, o.attack ?? 0.001) * sr, h = a + (o.hold ?? 0) * sr, k = o.fade ?? 4, rest = Math.max(1, n - h)
  return (i: number) => i < a ? Math.sin(i / a * Math.PI / 2) : i < h ? 1 : i >= n ? 0 : 1 - bend((i - h) / rest, k)
}

// ---- tones ----
const blep = (p: number, d: number) => p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0
const METAL = [1, 1.3422, 1.2312, 1.6532, 1.9523, 2.1523]

function* tone(o: RecipeOptions, n: number, sr: number, seed: number): Generator<void, Float32Array> {
  const out = new Float32Array(n), R = new Dice(seed), wave = o.wave ?? 'sine', env = envelope(o, n, sr)
  const f0 = hz(o.freq ?? 440), slide = Math.log(hz(o.to ?? f0) / f0), k = o.curve ?? 0, [nv, spread] = o.unison ?? [1, 0], notes = o.notes, step = o.step ?? 0.06
  const ph = new Float64Array(nv), det = new Float64Array(nv), wob = new Float64Array(nv), rate = new Float64Array(nv), gain = 1 / Math.sqrt(nv)
  for (let v = 0; v < nv; v++) { const x = nv > 1 ? v / (nv - 1) * 2 - 1 : 0; ph[v] = nv > 1 ? R.next() : 0; det[v] = (x + (nv > 1 ? R.bi() * 0.25 : 0)) * spread; wob[v] = nv > 1 ? R.next() * TAU : 0; rate[v] = nv > 1 ? 1 + R.bi() * 0.12 : 1 }
  const [vr, vd] = o.vibrato ?? [0, 0], [fr, fa, fb] = [o.fm?.[0] ?? 0, o.fm?.[1] ?? 0, o.fm?.[2] ?? o.fm?.[1] ?? 0], width = o.width ?? 0.5, hiss = o.noise ?? 0
  let table: Float32Array | undefined
  if (o.overtones) { table = new Float32Array(1025); let sum = 0; o.overtones.forEach((a, h) => { if (f0 * (h + 1) < sr * 0.45 && a) { sum += Math.abs(a); for (let i = 0; i <= 1024; i++) table![i] += a * Math.sin(TAU * (h + 1) * i / 1024) } }); if (sum) for (let i = 0; i <= 1024; i++) table[i] /= Math.sqrt(sum) }
  const g1 = o.gust?.[0] ?? 0, g2 = o.gust?.[1] ?? 0, gp = [R.next() * TAU, R.next() * TAU, R.next() * TAU]
  let mp = 0, b0 = 0, b1 = 0, b2 = 0, br = 0, a0 = env(0)
  const mph = new Float64Array(6); for (let i = 0; i < 6; i++) mph[i] = R.next()
  for (let i = 0; i < n; i += K) {
    const m = Math.min(K, n - i), t = i / sr, u = i / n
    let st = notes ? notes[Math.min(notes.length - 1, Math.floor(t / step))] : 0
    const base = f0 * Math.exp(slide * bend(u, k) + st * LN2)
    let a1 = env(i + m); if (g2) a1 *= 1 - g2 * (0.5 + 0.25 * (Math.sin(TAU * g1 * 0.37 * t + gp[0]) + Math.sin(TAU * g1 * 0.83 * t + gp[1]) * 0.7 + Math.sin(TAU * g1 * 1.7 * t + gp[2]) * 0.3))
    const da = (a1 - a0) / m; let a = a0; a0 = a1
    if (wave === 'noise') for (let j = i; j < i + m; j++, a += da) out[j] = R.bi() * a
    else if (wave === 'pink') for (let j = i; j < i + m; j++, a += da) { const w = R.bi(); b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; out[j] = (b0 + b1 + b2 + w * 0.1848) * 0.42 * a }
    else if (wave === 'brown') for (let j = i; j < i + m; j++, a += da) { br = br * 0.996 + R.bi() * 0.06; out[j] = br * 2.2 * a }
    else if (wave === 'crackle') { const p = base / sr; for (let j = i; j < i + m; j++, a += da) if (R.next() < p) { const x = R.bi(); out[j] = x * x * x * a * 1.6 } }
    else if (wave === 'metal') for (let j = i; j < i + m; j++, a += da) { let s = 0; for (let h = 0; h < 6; h++) { let p = mph[h] + base * METAL[h] / sr; if (p >= 1) p -= 1; mph[h] = p; s += p < 0.5 ? 1 : -1 } out[j] = s * 0.24 * a }
    else for (let v = 0; v < nv; v++) {
      const f = base * Math.exp((det[v] + (vd ? Math.sin(TAU * vr * rate[v] * t + wob[v]) * vd * Math.min(1, t * 5) : 0)) * LN2), d = Math.min(0.49, f / sr); let p = ph[v], x = a
      if (fa || fb) { const idx = fa + (fb - fa) * u, md = d * fr; if (wave === 'sine') for (let j = i; j < i + m; j++, x += da) { out[j] += Math.sin(TAU * p + idx * Math.sin(TAU * mp)) * x * gain; p += d; if (p >= 1) p -= 1; mp += md; if (mp >= 1) mp -= Math.floor(mp) } else for (let j = i; j < i + m; j++, x += da) { let q = p + idx * 0.16 * Math.sin(TAU * mp); q -= Math.floor(q); out[j] += (wave === 'saw' ? q * 2 - 1 : wave === 'tri' ? Math.abs(q * 4 - 2) - 1 : q < width ? 1 : -1) * x * gain; p += d; if (p >= 1) p -= 1; mp += md; if (mp >= 1) mp -= Math.floor(mp) } }
      else if (table) for (let j = i; j < i + m; j++, x += da) { const q = p * 1024, w = q | 0; out[j] += (table[w] + (table[w + 1] - table[w]) * (q - w)) * x * gain; p += d; if (p >= 1) p -= 1 }
      else if (wave === 'sine') for (let j = i; j < i + m; j++, x += da) { out[j] += Math.sin(TAU * p) * x * gain; p += d; if (p >= 1) p -= 1 }
      else if (wave === 'saw') for (let j = i; j < i + m; j++, x += da) { out[j] += (p * 2 - 1 - blep(p, d)) * x * gain; p += d; if (p >= 1) p -= 1 }
      else if (wave === 'tri') for (let j = i; j < i + m; j++, x += da) { out[j] += (Math.abs(p * 4 - 2) - 1) * x * gain; p += d; if (p >= 1) p -= 1 }
      else for (let j = i; j < i + m; j++, x += da) { let q = p - width; if (q < 0) q += 1; out[j] += ((p < width ? 1 : -1) + blep(p, d) - blep(q, d)) * 0.8 * x * gain; p += d; if (p >= 1) p -= 1 }
      ph[v] = p
    }
    if (hiss) { let x = a1 - da * m; for (let j = i; j < i + m; j++, x += da) out[j] += R.bi() * hiss * x }
    if ((i & 2047) === 0 && i) yield
  }
  return out
}

/** A plucked string: a burst of noise going round a loop that dulls it a little each time. */
function* string(o: RecipeOptions, n: number, sr: number, seed: number): Work<Float32Array> {
  const out = new Float32Array(n), R = new Dice(seed), f = hz(o.freq ?? 220), bright = Math.min(1, Math.max(0, 1 - (o.hit ?? 0.0015) / 0.006)), t60 = 2.4 * (o.ring ?? 1) * Math.min(1.8, Math.sqrt(220 / f))
  const damp = 0.5 - 0.42 * bright, period = sr / f, whole = Math.max(2, Math.floor(period - damp - 0.3)), frac = period - damp - whole, ap = (1 - frac) / (1 + frac), g = Math.min(0.99995, 10 ** (-3 / (t60 * f)))
  const line = new Float32Array(whole), pluck = Math.max(1, Math.round(whole * 0.17))
  let lp = 0, mean = 0; const c = 0.25 + 0.7 * bright
  for (let i = 0; i < whole; i++) { lp += (R.bi() - lp) * c; line[i] = lp; mean += lp / whole }
  for (let i = 0; i < whole; i++) line[i] -= mean
  const src = line.slice(); for (let i = 0; i < whole; i++) line[i] = (src[i] - src[(i + pluck) % whole] * 0.9) * 0.8 // where the finger is
  let w = 0, x1 = 0, a1 = 0, y1 = 0
  for (let from = 0; from < n; from += SLICE) { for (let i = from, to = Math.min(n, from + SLICE); i < to; i++) {
    const x = line[w]; out[i] = x
    const s = g * ((1 - damp) * x + damp * x1); x1 = x
    const y = ap * (s - y1) + a1; a1 = s; y1 = y
    line[w] = y; if (++w >= whole) w = 0
  } yield }
  const env = envelope({ attack: 0.0005, hold: Math.max(0, n / sr - 0.05), fade: 0 }, n, sr); for (let i = 0; i < n; i += 1) if (i < 40 || i > n - 0.06 * sr) out[i] *= env(i)
  return out
}

// ---- things that ring ----
// [lowest partials' ratios], seconds the lowest one takes to fall to a third, how much sooner high ones die, how loud high ones are
const BODIES: Record<BodyKind, [number[], number, number, number]> = {
  wood: [[1, 1.83, 2.71, 3.62, 4.9, 6.4, 8.1], 0.035, 0.35, 0.75], box: [[1, 1.42, 1.94, 2.51, 3.3, 4.6, 6.2], 0.055, 0.6, 0.5],
  metal: [[1, 1.51, 2.32, 2.76, 3.47, 4.22, 5.4, 6.83, 8.93, 11.34], 0.5, 0.16, 0.85], plate: [[1, 1.19, 1.58, 1.97, 2.33, 2.87, 3.41, 4.02, 4.9, 5.77, 6.9, 8.2], 0.32, 0.22, 0.9],
  tin: [[1, 1.31, 1.73, 2.21, 2.58, 3.17, 3.9, 4.7, 5.9], 0.07, 0.2, 0.95], glass: [[1, 1.62, 2.32, 3.13, 4.25, 5.44, 6.63, 8.2], 0.2, 0.3, 0.9],
  stone: [[1, 1.47, 1.96, 2.63, 3.38, 4.4, 5.8], 0.016, 0.12, 0.9], plastic: [[1, 1.71, 2.66, 3.9, 5.3], 0.024, 0.45, 0.6],
  skin: [[1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501], 0.16, 1.1, 0.55], bell: [[0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166, 5.433, 6.796], 1.6, 0.5, 0.75],
  bar: [[1, 3.93, 9.24], 0.32, 0.9, 0.35], vibes: [[1, 4.0, 10.1], 1.5, 0.8, 0.3], glock: [[1, 2.756, 5.404, 8.933], 0.9, 0.5, 0.5], coin: [[1, 1.38, 1.87, 2.29, 2.81], 0.22, 0.3, 0.85],
  piano: [Array.from({ length: 22 }, (_, i) => (i + 1) * Math.sqrt(1 + 0.00035 * (i + 1) ** 2)), 1.7, 0.34, 0.72],
}
function* strike(x: Float32Array, o: RecipeOptions, sr: number, seed: number): Work<Float32Array> {
  const n = x.length, out = new Float32Array(n), R = new Dice(seed + 77), [ratios, tau, dull, high] = BODIES[o.body!], f = hz(o.freq ?? 440), tuned = o.body === 'piano' || o.body === 'bar' || o.body === 'vibes' || o.body === 'glock'
  for (const [h, r] of ratios.entries()) {
    const w = TAU * f * r * (tuned ? 1 : 1 + R.bi() * 0.018) / sr; if (w > 2.8) continue
    const amp = high ** h * (tuned ? 1 - R.next() * 0.25 : 0.55 + R.next() * 0.75) * (o.body === 'piano' ? Math.abs(Math.sin(Math.PI * (h + 1) * 0.12)) + 0.1 : 1), d = Math.exp(-1 / (Math.max(0.002, tau * (o.ring ?? 1) / (1 + dull * (r - ratios[0]))) * sr)), a = 2 * d * Math.cos(w), b = -d * d, g = amp * Math.sin(w)
    let y1 = 0, y2 = 0
    for (let from = 0; from < n; from += SLICE) { for (let i = from, to = Math.min(n, from + SLICE); i < to; i++) { const y = g * x[i] + a * y1 + b * y2; y2 = y1; y1 = y; out[i] += y } yield }
  }
  return out
}
/** The hammer: a rounded push of noise. */
function hammer(o: RecipeOptions, n: number, sr: number, seed: number): Float32Array {
  const out = new Float32Array(n), R = new Dice(seed + 5), len = Math.max(2, Math.round((o.hit ?? 0.0012) * sr)), grit = Math.min(1, 0.25 + (o.noise ?? 0.3))
  for (let i = 0; i < Math.min(n, len); i++) out[i] = Math.sin(Math.PI * (i + 0.5) / len) ** 2 * (1 - grit + grit * R.bi() * 1.4) * 14 / len
  return out
}

// ---- shaping ----
function* filter(x: Float32Array, o: RecipeOptions, sr: number, kind = o.filter!, c0 = o.cutoff ?? 1000, c1 = o.cutoffTo ?? c0, q = o.q ?? 0.7): Work<Float32Array> {
  const n = x.length, len = Math.min(n, Math.round((o.seconds ?? 0.3) * sr)), k = 1 / q, lr = Math.log(c1 / c0), R = new Dice((o.seed ?? 1) + 31), sw = o.sweep ?? 0, g1 = o.gust?.[0] ?? 0, g2 = (o.gust?.[1] ?? 0) * 1.1, p = [R.next() * TAU, R.next() * TAU], fixed = !lr && !g2
  let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0
  for (let i = 0; i < n; i += K) {
    if (!i || !fixed) { const t = i / sr, c = c0 * Math.exp(lr * bend(Math.min(1, i / len), sw) + (g2 ? g2 * (Math.sin(TAU * g1 * 0.43 * t + p[0]) + Math.sin(TAU * g1 * 1.1 * t + p[1]) * 0.5) * 0.6 : 0)), g = Math.tan(Math.PI * Math.min(0.47, Math.max(12, c) / sr)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2 }
    const e = Math.min(n, i + K)
    for (let j = i; j < e; j++) { const v0 = x[j], v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; x[j] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : v0 - k * v1 - v2 }
    if ((i & (SLICE - 1)) === 0 && i) yield
  }
  return x
}
const VOWELS: Record<string, [number[], number[]]> = { a: [[760, 1180, 2550, 3500], [1, 0.55, 0.22, 0.12]], e: [[480, 1900, 2550, 3500], [1, 0.36, 0.28, 0.14]], i: [[290, 2250, 3000, 3700], [1, 0.22, 0.24, 0.14]], o: [[480, 860, 2500, 3400], [1, 0.45, 0.08, 0.06]], u: [[320, 720, 2350, 3300], [1, 0.28, 0.05, 0.04]] }
function* speak(x: Float32Array, o: RecipeOptions, sr: number): Work<Float32Array> {
  const n = x.length, out = new Float32Array(n), seq = [...o.vowel!].map((c) => VOWELS[c] ?? VOWELS.a), size = o.throat ?? 1
  for (let h = 0; h < 4; h++) {
    let s1 = 0, s2 = 0
    for (let i = 0; i < n; i += K) {
      const u = i / n * (seq.length - 1), a = Math.min(seq.length - 1, Math.floor(u)), b = Math.min(seq.length - 1, a + 1), z = u - a, zz = z * z * (3 - 2 * z), f = (seq[a][0][h] + (seq[b][0][h] - seq[a][0][h]) * zz) * size, amp = seq[a][1][h] + (seq[b][1][h] - seq[a][1][h]) * zz, k = 1 / (h ? 9 + h * 2 : 6), g = Math.tan(Math.PI * Math.min(0.45, f / sr)), a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2, e = Math.min(n, i + K)
      for (let j = i; j < e; j++) { const v3 = x[j] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; out[j] += v1 * k * amp * 2.4 }
      if ((i & (SLICE - 1)) === 0 && i) yield
    }
  }
  return out
}
const peakOf = (ch: Float32Array[]) => { let p = 0; for (const x of ch) for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > p) p = a } return p }
/** Soft clipping that does not fold high notes back down (first-order antiderivative form). */
function* distort(ch: Float32Array[], amount: number): Work<void> {
  const p = peakOf(ch) || 1, g = (1 + amount * amount * 38 + amount * 3) / p, back = p / Math.tanh(g * p) * (1 - 0.25 * amount), F = (x: number) => { const a = Math.abs(x); return a > 12 ? a - Math.LN2 : Math.log(Math.cosh(x)) }
  for (const x of ch) { let u = 0, fu = 0; for (let from = 0; from < x.length; from += SLICE) { for (let i = from, to = Math.min(x.length, from + SLICE); i < to; i++) { const v = x[i] * g, fv = F(v), d = v - u; x[i] = (Math.abs(d) < 1e-4 ? Math.tanh((u + v) / 2) : (fv - fu) / d) * back; u = v; fu = fv } yield } }
}
function* crunch(ch: Float32Array[], amount: number): Work<void> {
  const p = peakOf(ch) || 1, every = 1 + amount * amount * 22, steps = 2 ** (9 - amount * 6.5)
  for (const x of ch) { let c = 0, v = 0; for (let from = 0; from < x.length; from += SLICE) { for (let i = from, to = Math.min(x.length, from + SLICE); i < to; i++) { if (++c >= every) { c -= every; v = Math.round(x[i] / p * steps) / steps * p } x[i] = v } yield } }
}
function* echoes(ch: Float32Array[], [time, amount]: [number, number], sr: number): Work<Float32Array[]> {
  const d = Math.max(32, Math.round(time * sr)), fb = Math.min(0.85, amount), times = Math.min(12, Math.ceil(Math.log(0.004) / Math.log(fb))), n = ch[0].length, L = new Float32Array(n + d * times), S = new Float32Array(L.length), l = ch[0], r = ch[1] ?? l
  L.set(l); S.set(r); let a = 0, b = 0 // bounces from side to side, darker each time
  for (let from = d; from < L.length; from += SLICE) { for (let i = from, to = Math.min(L.length, from + SLICE); i < to; i++) { a += (S[i - d] - a) * 0.55; b += (L[i - d] - b) * 0.55; L[i] += a * fb * (i < 2 * d ? 1.25 : 1); S[i] += b * fb * (i < 2 * d ? 0.5 : 1) } yield }
  return [L, S]
}
/** A reverb of eight delay lines that feed each other. */
export function* reverberate(ch: Float32Array[], sr: number, seconds: number, size: number, wet: number, damp = 0.35, dry = 1): Work<Float32Array[]> {
  const n = ch[0].length, total = n + Math.round(seconds * sr * 0.95), L = new Float32Array(total), S = new Float32Array(total), l = ch[0], r = ch[1] ?? l
  const ms = [13.3, 17.9, 22.7, 27.1, 31.3, 37.7, 41.9, 48.1], lines = ms.map((m) => new Float32Array(Math.max(8, Math.round(m * size * sr / 1000)))), g = lines.map((x) => 10 ** (-3 * x.length / (seconds * sr))), at = new Int32Array(8), lp = new Float64Array(8), o = new Float64Array(8)
  const pre = Math.round(0.006 * size * sr), a1 = new Float32Array(Math.round(0.0051 * sr)), a2 = new Float32Array(Math.round(0.0083 * sr)); let p1 = 0, p2 = 0
  for (let from = 0; from < total; from += SLICE) { for (let i = from, to = Math.min(total, from + SLICE); i < to; i++) {
    const j = i - pre, xl = j >= 0 && j < n ? l[j] : 0, xr = j >= 0 && j < n ? r[j] : 0
    let m = (xl + xr) * 0.5, z = a1[p1]; const m1 = z - 0.6 * m; a1[p1] = m + 0.6 * m1; if (++p1 >= a1.length) p1 = 0
    z = a2[p2]; const m2 = z - 0.6 * m1; a2[p2] = m1 + 0.6 * m2; if (++p2 >= a2.length) p2 = 0; m = m2
    let sum = 0; for (let k = 0; k < 8; k++) { const v = lines[k][at[k]]; lp[k] += (v - lp[k]) * (1 - damp); o[k] = lp[k] * g[k]; sum += o[k] }
    sum *= 0.25; const side = (xl - xr) * 0.35
    for (let k = 0; k < 8; k++) { const b = lines[k]; b[at[k]] = o[k] - sum + (k & 1 ? m - side : m + side) * (k & 2 ? -0.5 : 0.5); if (++at[k] >= b.length) at[k] = 0 }
    L[i] = (o[0] - o[2] + o[4] - o[6]) * wet + (i < n ? l[i] * dry : 0); S[i] = (o[1] - o[3] + o[5] - o[7]) * wet + (i < n ? r[i] * dry : 0)
  } yield }
  return [L, S]
}

/** Seconds a recipe lasts, with its layers but without echo and room. */
export function lengthOf(o: RecipeOptions): number {
  const own = hasTone(o) ? o.seconds ?? 0.3 : 0, inner = Math.max(own, ...(o.layers ?? []).map((l) => (l.delay ?? 0) + lengthOf(l)))
  return inner + (o.repeat ? (o.repeat.count - 1) * o.repeat.every * (1 + (o.repeat.random ?? 0)) : 0)
}
/** With layers and a body but no hammer, the layers are what makes the body ring. */
const rings = (o: RecipeOptions) => !!o.layers && !!o.body && o.wave === undefined && o.hit === undefined
const hasTone = (o: RecipeOptions) => !rings(o) && (!o.layers || o.wave !== undefined || o.freq !== undefined || o.body !== undefined)
const add = (to: Float32Array[], from: Float32Array[], at: number, gain: number, pan = 0) => {
  const l = from[0], r = from[1] ?? l, one = to.length === 1, gl = gain * (one ? 1 : Math.min(1, 1 - pan)), gr = gain * Math.min(1, 1 + pan), n = Math.min(l.length, to[0].length - at), a = to[0], b = to[1]
  if (one) for (let i = 0; i < n; i++) a[at + i] += l[i] * gl; else for (let i = 0; i < n; i++) { a[at + i] += l[i] * gl; b[at + i] += r[i] * gr }
}
const isWide = (o: RecipeOptions): boolean => !!(o.wide || o.pan || o.echo || o.room || o.layers?.some(isWide))

/** Turns a recipe into samples: one channel, or two when anything in it is stereo. Run it to the end, or a slice at a time. */
export function* cook(o: RecipeOptions, sr = 44100, seed = o.seed ?? 1): Generator<void, Float32Array[]> {
  const rep = o.repeat
  if (rep) { // the same sound again and again, each a little different
    const one: RecipeOptions = { ...o, repeat: undefined, echo: undefined, room: undefined, loop: undefined, delay: undefined, volume: undefined, pan: undefined }, R = new Dice(seed + 991), rnd = rep.random ?? 0, takes: { at: number; g: number; s: Float32Array[]; p: number }[] = []
    let end = 0
    for (let i = 0; i < rep.count; i++) {
      const semis = rep.pitch ? (rnd ? R.bi() * rep.pitch : i * rep.pitch) : 0, s = yield* cook(shift(one, semis), sr, seed + i * 13), at = Math.max(0, Math.round((i + (rnd ? (R.next() * 1.6 - 0.3) * rnd : 0)) * rep.every * sr))
      takes.push({ at, g: (rep.fade ?? 1) ** i * (1 - rnd * 0.6 * R.next()), s, p: isWide(o) ? R.bi() * 0.7 * rnd : 0 }); end = Math.max(end, at + s[0].length); yield
    }
    const mix = isWide(o) ? [new Float32Array(end), new Float32Array(end)] : [new Float32Array(end)]
    for (const t of takes) add(mix, t.s, t.at, t.g, t.p)
    return yield* finish(mix, o, sr)
  }
  const wide = isWide(o), n = Math.max(64, Math.round((o.seconds ?? 0.3) * sr)), total = Math.max(64, Math.round(lengthOf(o) * sr)), mix = wide ? [new Float32Array(total), new Float32Array(total)] : [new Float32Array(total)]
  if (hasTone(o)) for (let side = 0; side < (o.wide ? 2 : 1); side++) {
    const s = seed * 7 + side * 501; let x = o.body && (o.hit !== undefined || !o.wave) ? hammer(o, n, sr, s) : o.wave === 'string' ? yield* string(o, n, sr, s) : yield* tone(o, n, sr, s)
    if (o.body) { x = yield* strike(x, o, sr, seed); const e = envelope({ attack: 0.0001, hold: n / sr * 0.7, fade: 0 }, n, sr); for (let i = Math.floor(n * 0.7); i < n; i++) x[i] *= e(i) }
    yield; const w = o.wide ?? 0
    add(mix, [x], 0, o.wide ? 0.75 : 1, o.wide ? (side ? w : -w) : 0)
  }
  for (const [i, l] of (o.layers ?? []).entries()) add(mix, yield* cook(l, sr, (l.seed ?? 0) + seed + i * 17), Math.round((l.delay ?? 0) * sr), l.volume ?? 1, l.pan ?? 0)
  if (rings(o)) for (let c = 0; c < mix.length; c++) mix[c] = (yield* strike(mix[c], o, sr, seed)) as any
  return yield* finish(mix, o, sr)
}
function* finish(mix: Float32Array[], o: RecipeOptions, sr: number): Generator<void, Float32Array[]> {
  if (o.filter) for (const x of mix) yield* filter(x, o, sr)
  if (o.vowel) for (let c = 0; c < mix.length; c++) mix[c] = (yield* speak(mix[c], o, sr)) as any
  if (o.drive) yield* distort(mix, o.drive)
  if (o.crush) yield* crunch(mix, o.crush)
  if (o.tremolo) { const [r, d] = o.tremolo; for (const x of mix) for (let from = 0; from < x.length; from += SLICE) { for (let i = from, to = Math.min(x.length, from + SLICE); i < to; i++) x[i] *= 1 - d * (0.5 - 0.5 * Math.cos(TAU * r * i / sr)); yield } }
  yield
  if (o.echo) mix = (yield* echoes(mix, o.echo, sr)) as typeof mix
  if (o.room) { mix = (yield* reverberate(mix, sr, 0.18 + o.room ** 1.4 * 2.6, 0.45 + o.room * 0.9, 0.18 + o.room * 0.42, 0.45 - o.room * 0.2)) as typeof mix }
  if (o.loop) for (let c = 0; c < mix.length; c++) { mix[c] = seamless(mix[c], sr) as any; yield }
  return mix
}
/** A recipe some semitones higher, with all its layers. */
export function shift(o: RecipeOptions, semis: number): RecipeOptions {
  if (!semis) return o
  const k = 2 ** (semis / 12), up = (f?: number | string) => f === undefined ? undefined : hz(f) * k, c = Math.sqrt(k)
  return { ...o, freq: o.wave === 'crackle' ? o.freq : up(o.freq ?? (hasTone(o) ? 440 : undefined)), to: up(o.to), cutoff: o.cutoff && o.cutoff * c, cutoffTo: o.cutoffTo && o.cutoffTo * c, layers: o.layers?.map((l) => shift(l, semis)) }
}
/** Folds the end over the beginning, so that the sound can repeat for ever. */
export function seamless(x: Float32Array, sr: number, fold = Math.min(0.5, x.length / sr * 0.25)): Float32Array {
  const f = Math.floor(fold * sr), n = x.length - f, out = x.slice(0, n)
  for (let i = 0; i < f; i++) { const t = i / f, a = Math.sin(t * Math.PI / 2), b = Math.cos(t * Math.PI / 2); out[i] = x[i] * a + x[n + i] * b }
  return out
}

// ---- levels ----
function* biquad(x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): Work<Float32Array> { const out = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let from = 0; from < x.length; from += SLICE) { for (let i = from, to = Math.min(x.length, from + SLICE); i < to; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; out[i] = y } yield }; return out }
/** The ear's weighting of low and high tones (BS.1770). */
export function* weigh(x: Float32Array, sr: number): Work<Float32Array> {
  let f = 1681.97, G = 3.99984, Q = 0.70718, K1 = Math.tan(Math.PI * f / sr), Vh = 10 ** (G / 20), Vb = Vh ** 0.49966, a0 = 1 + K1 / Q + K1 * K1
  const y = yield* biquad(x, (Vh + Vb * K1 / Q + K1 * K1) / a0, 2 * (K1 * K1 - Vh) / a0, (Vh - Vb * K1 / Q + K1 * K1) / a0, 2 * (K1 * K1 - 1) / a0, (1 - K1 / Q + K1 * K1) / a0)
  f = 38.1355; Q = 0.50033; K1 = Math.tan(Math.PI * f / sr); a0 = 1 + K1 / Q + K1 * K1
  return yield* biquad(y, 1, -2, 1, 2 * (K1 * K1 - 1) / a0, (1 - K1 / Q + K1 * K1) / a0)
}
/** How loud it seems at its loudest eighth of a second, in dB below full scale. */
export function* loudness(ch: Float32Array[], sr: number, window = 0.125): Work<number> {
  const w = Math.round(window * sr), e = new Float64Array(ch[0].length)
  for (const x of ch) { const y = yield* weigh(x, sr); for (let i = 0; i < y.length; i++) e[i] += y[i] * y[i] / ch.length; yield }
  let sum = 0, best = 0; for (let i = 0; i < e.length; i++) { sum += e[i]; if (i >= w) sum -= e[i - w]; if (sum > best) best = sum } yield
  return 10 * Math.log10(best / w + 1e-12)
}
/** Brings a sound to a loudness without letting it clip, cuts silence off its end and rounds the edges. */
export function* polish(ch: Float32Array[], sr: number, level: number, loop = false): Work<Float32Array[]> {
  // take out rumble nobody hears, which would only eat headroom
  const clean: Float32Array[] = []; for (const x of ch) { const y = new Float32Array(x.length), r = Math.exp(-TAU * 24 / sr); let a = 0, b = 0; if (loop) for (let i = Math.max(0, x.length - 4000); i < x.length; i++) { b = r * (b + x[i] - a); a = x[i] } for (let i = 0; i < x.length; i++) { b = r * (b + x[i] - a); a = x[i]; y[i] = b } clean.push(y); yield } ch = clean
  let g = 10 ** ((level - (yield* loudness(ch, sr))) / 20); const p = peakOf(ch) * g
  if (p > 0.95) { // louder than it can be: round the peaks off a little, then turn it down
    const over = Math.min(p, 1.6); g *= over / p; for (const x of ch) for (let from = 0; from < x.length; from += SLICE) { for (let i = from, to = Math.min(x.length, from + SLICE); i < to; i++) { const v = x[i] * g, a = Math.abs(v); x[i] = a > 0.7 ? Math.sign(v) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)) : v } yield }
  } else for (const x of ch) for (let i = 0; i < x.length; i++) x[i] *= g
  yield
  if (loop) return ch
  let end = 0; const floor = peakOf(ch) * 0.0012; for (const x of ch) { let i = x.length - 1; while (i > end && Math.abs(x[i]) < floor) i--; end = Math.max(end, i) }
  end = Math.min(ch[0].length, end + Math.round(0.01 * sr)); const f = Math.min(end >> 1, Math.round(Math.min(0.02, end / sr * 0.15) * sr))
  return ch.map((x) => { const y = x.slice(0, end); for (let i = 0; i < f; i++) y[end - 1 - i] *= i / f; for (let i = 0; i < 12 && i < end; i++) y[i] *= (i + 0.5) / 12; return y })
}
/** Three strings through a hot amplifier and its loudspeaker, for the recorded guitars of the composer. */
export function* amplify(x: Float32Array, sr: number, drive: number): Work<Float32Array> { yield* filter(x, { filter: 'high', cutoff: 120 }, sr); yield* distort([x], drive); yield* filter(x, { filter: 'low', cutoff: 4300, q: 1.1 }, sr); return yield* filter(x, { filter: 'high', cutoff: 85 }, sr) }
export const lowpass = (x: Float32Array, sr: number, cutoff: number) => run(filter(x, { filter: 'low', cutoff }, sr))
/** Runs a generator to its end at once. */
export function run<T>(it: Generator<unknown, T>): T { for (;;) { const r = it.next(); if (r.done) return r.value } }
