// Builds the instruments the composer plays from free recordings: a few notes of each, tuned, levelled, looped and packed into one MP3.
//   node pipeline/instruments.mjs [names…]     writes assets/musics/band/*.mp3 and assets/catalog/band.json
// Sources: VSCO 2 Community Edition and VCSL (Versilian Studios, CC0, github.com/sgossner), FluidR3 GM (Frank Wen, MIT; the file
// FluidR3_GM.sf2 from the Debian package fluid-soundfont-gm in .cache/src/instruments/fluid).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'
import { SoundFont } from './sf2.mjs'
import { pool, sample, SRC } from './fetch-samples.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), SR = 44100, OUT = path.join(ROOT, 'assets/musics/band'), TMP = path.join(ROOT, '.cache/band')
const V = 'Strings/', S = 'Idiophones/Struck Idiophones/', M = 'Membranophones/Struck Membranophones/'
const vsco = (dir, ...files) => files.map((f) => ['vsco', dir + f + '.wav']), vcsl = (dir, ...files) => files.map((f) => ['vcsl', dir + f + '.wav']), fluid = (program, keys, o = {}) => keys.map((k) => ['fluid', o.bank ?? 0, program, k, o.vel ?? 100])
const kit = (program, ...keys) => keys.map((k) => ['fluid', 128, program, k, 112])

/**
 * hold: seconds of steady sound that go round; ring: seconds it may ring out; kbps; drum: no pitch.
 * amp: three strings of the source through a distorting amplifier. from: every place the notes come from.
 */
export const PACKS = {
  strings: { hold: 1.9, kbps: 56, from: [...vsco(V + 'Viola Section/susvib/ViolaEns_susvib_', 'C2_v2_1', 'G2_v2_1'), ...vsco(V + 'Violin Section/susVib/VlnEns_susVib_', 'B2_v2', 'F#3_v2', 'C4_v2', 'G4_v2', 'D5_v2')] },
  cello: { hold: 1.8, kbps: 56, from: vsco(V + 'Cello Section/susvib/susvib_', 'C1_v3_1', 'G1_v3_1', 'D2_v3_1', 'A2_v3_1', 'E3_v3_1', 'B3_v3_1') },
  spiccato: { ring: 0.42, kbps: 56, from: [...vsco(V + 'Cello Section/spic/spic_', 'E1_v2_RR1', 'B1_v2_RR1', 'F2_v2_RR1'), ...vsco(V + 'Violin Section/Spic/VlnEns_Spic_', 'B2_v2_rr1', 'F#3_v2_rr1', 'C4_v2_rr1', 'B4_v2_rr1')] },
  pizzicato: { ring: 0.7, kbps: 48, from: [...vsco(V + 'Cello Section/pizzT/pizzT_', 'E1_v2_RR1', 'B1_v2_RR1', 'F2_v2_RR1'), ...vsco(V + 'Violin Section/Pizz/VlnEns_Pizz_', 'B2_v2_rr1', 'F#3_v2_rr1', 'C4_v2_rr1', 'B4_v2_rr1')] },
  tremolo: { hold: 1.7, kbps: 56, from: vsco(V + 'Violin Section/Trem/VlnEns_Trem_', 'G2_v2', 'D3_v2', 'A3_v2', 'E4_v2', 'B4_v2') },
  fiddle: { hold: 1.5, kbps: 56, from: vsco(V + 'Solo Violin/Arco Vib/LLVln_ArcoVib_', 'A3_f', 'E4_f', 'A4_f', 'E5_f', 'A5_f', 'E6_f') },
  horn: { hold: 1.5, kbps: 48, from: vsco('Brass/F Horn/sus/MOHorn_sus_', 'G1_v3_1', 'D2_v4_1', 'A2_v3_1', 'C3_v4_1', 'D4_v1_1') },
  brass: { hold: 1.2, kbps: 56, from: [...vsco('Brass/Tenor Trombone/sus/tenortbn_sus_', 'F1_v3_1', 'D2_v3_1', 'C3_v3_1', 'F3_v3_1'), ...vsco('Brass/Trumpet/susvib/Sum_SHTrumpet_susvib_', 'G3_v2_rr1', 'D4_v2_rr1')] },
  trumpet: { hold: 1.1, kbps: 56, from: vsco('Brass/Trumpet/susvib/Sum_SHTrumpet_susvib_', 'C3_v2_rr1', 'F3_v2_rr1', 'G3_v2_rr1', 'D4_v2_rr1', 'A4_v2_rr1') },
  muted: { hold: 1.1, kbps: 56, from: vsco('Brass/Trumpet/harmonM-sus/Sum_SHTrumpet_harmonM-sus_', 'A#2_v3_rr1', 'D#3_v3_rr1', 'G#3_v3_rr1', 'D4_v3_rr1', 'A4_v3_rr1') },
  sax: { hold: 1.3, kbps: 56, from: vcsl('Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato/BrettTenor_Vib_Main_', 'A#2_var4', 'E3_var3', 'A#3_var3', 'D4_var1', 'G4_var3', 'C5_var2') },
  flute: { hold: 1.5, kbps: 48, from: vsco('Woodwinds/Flute/susvib/LDFlute_susvib_', 'C3_v1_1', 'A3_v1_1', 'E4_v1_1', 'C5_v1_1', 'A5_v1_1') },
  clarinet: { hold: 1.4, kbps: 48, from: vsco('Woodwinds/Clarinet/susLong/DCClar_susLong_', 'D2_v2_rr1_sum', 'A#2_v2_rr1_sum', 'F3_v2_rr1_sum', 'D4_v2_rr1_sum', 'A#4_v2_rr1_sum') },
  whistle: { hold: 1.2, kbps: 48, from: vcsl('Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/SopRecorder_Sus_', 'C4_rr1_Main', 'E4_rr1_Main', 'G#4_rr1_Main', 'D5_rr1_Main', 'G5_rr1_Main') },
  ocarina: { hold: 1.2, kbps: 48, from: vcsl('Aerophones/Edge-blown Aerophones/Ocarina, Typical/Sustains/SusVib/StdOcarina_SusVib_', 'A3', 'C#4', 'E4', 'G#4', 'C5') },
  harmonica: { hold: 1.2, kbps: 56, from: vcsl('Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/Vib/Hohner-Super64_Vib_', 'G2', 'C3', 'E3', 'G3', 'C4', 'E4', 'G4') },
  bamboo: { hold: 1.6, kbps: 48, from: fluid(77, [62, 67, 72, 77, 82]) },
  didgeridoo: { hold: 3, kbps: 48, from: vcsl('Aerophones/Lip Aerophones/Didgeridoo/Didgeridoo1_', 'Sus2_Main') },
  choir: { hold: 1.9, kbps: 56, from: fluid(52, [48, 53, 58, 63, 68, 73, 78]) },
  oohs: { hold: 1.9, kbps: 48, from: fluid(53, [48, 54, 60, 66, 72, 78]) },
  harp: { ring: 1.9, kbps: 48, from: vsco(V + 'Harp/KSHarp_', 'D2_mf', 'A2_mf', 'E3_mf', 'B3_mf', 'F4_mf', 'C5_mf', 'G5_mf', 'D6_mf') },
  guitar: { ring: 1.7, kbps: 56, from: fluid(24, [43, 48, 53, 58, 63, 68, 74]) },
  steel: { ring: 1.8, kbps: 56, from: fluid(25, [43, 48, 53, 58, 63, 68, 74]) },
  banjo: { ring: 0.9, kbps: 56, from: fluid(105, [55, 60, 65, 70, 76]) },
  koto: { ring: 1.8, kbps: 56, from: vcsl('Chordophones/Zithers/Dan Tranh/Normal/', 'C#2_f_1', 'G#2_f_1', 'D#3_f_1', 'G#3_f_1', 'D#4_f_1', 'G#4_f_1') },
  upright: { ring: 1.1, kbps: 48, from: vsco(V + 'Solo Contrabass/Pizz/BKCtbss_Pizz_', 'E0_v3_rr1', 'A#0_v3_rr1', 'E1_v3_rr1', 'A1_v1_rr1', 'E2_v1_rr1') },
  bass: { ring: 1.4, kbps: 48, from: fluid(33, [28, 33, 38, 43, 48]) },
  twang: { ring: 1.9, kbps: 56, tremolo: [5.4, 0.36], from: fluid(27, [45, 50, 55, 60, 65, 70, 76]) },
  clean: { ring: 0.75, kbps: 56, from: fluid(27, [52, 57, 62, 67, 72, 77]) },
  scratch: { ring: 0.13, kbps: 56, from: fluid(28, [55, 60, 65, 70]) },
  chug: { ring: 0.22, kbps: 56, amp: 0.8, from: fluid(28, [40, 43, 46, 49]) },
  power: { ring: 2.2, kbps: 64, amp: 0.9, from: fluid(27, [40, 43, 46, 49]) },
  shred: { hold: 1.3, kbps: 56, from: fluid(29, [60, 65, 70, 75, 80, 85]) },
  piano: { ring: 2.2, kbps: 56, from: vcsl('Chordophones/Zithers/Grand Piano, Steinway B/NoSus/JHPiano_NoSus_Close_', 'C1_vl4_rr1', 'A#1_vl4_rr1', 'E2_vl4_rr1', 'A#2_vl4_rr1', 'E3_vl4_rr1', 'A#3_vl4_rr1', 'E4_vl4_rr1', 'A#4_vl4_rr1', 'E5_vl4_rr1') },
  felt: { ring: 2.3, kbps: 48, low: 2600, from: vcsl('Chordophones/Zithers/Upright Piano, Knight/Sustains/Player_vl1_rr1_', 'C#1', 'G1', 'C#2', 'G2', 'C#3', 'G3', 'C#4', 'G4') },
  rhodes: { ring: 1.9, kbps: 48, from: fluid(4, [43, 48, 53, 58, 63, 68, 74], { vel: 84 }) },
  celesta: { ring: 1.3, kbps: 48, from: fluid(8, [65, 71, 77, 83, 89]) },
  musicbox: { ring: 1.5, kbps: 48, from: fluid(10, [70, 76, 82, 88]) },
  glock: { ring: 1.2, bell: true, kbps: 48, from: vcsl(S + 'Glockenspiel/glock_', 'medium_G4_01', 'medium_C5_01', 'medium_G5_01', 'medium_C6_01', 'medium_G6_01') },
  marimba: { ring: 0.8, kbps: 48, from: vcsl(S + 'Marimba/Marimba_hit_Outrigger_', 'C2_med_01', 'G2_med_01', 'F3_med_01', 'C4_med_01', 'G4_med_01', 'F5_med_01') },
  vibes: { ring: 2, kbps: 48, from: vcsl(S + 'Vibraphone/Soft Mallets/Vibes_soft_', 'G3_v2_rr1_Main', 'D4_v2_rr1_Main', 'A4_v2_rr1_Main', 'E5_v2_rr1_Main', 'B3_v2_rr1_Main') },
  kalimba: { ring: 0.9, kbps: 48, from: fluid(108, [60, 65, 70, 76, 82]) },
  tubular: { ring: 3, kbps: 48, from: fluid(14, [60, 65, 70]) },
  timpani: { ring: 1.7, kbps: 56, from: fluid(47, [38, 43, 48]) },
  taiko: { drum: true, ring: 1.3, kbps: 56, from: [...vsco('VSCO 1 Percussion/drums/other/ethnic/giant/', 'sticks/EthnicLargeSticks_hit_fff_1', 'mallet/EthnicLargeMallet_hit_ff_1', 'mallet/EthnicLargeMallet_hit_ff_2')] },
  taiko_small: { drum: true, ring: 0.6, kbps: 56, from: vsco('VSCO 1 Percussion/drums/other/ethnic/giant/', 'EthnicLargeStick_rimshot_1', 'EthnicLargeStick_rimshot_2', 'EthnicLargeStick_rimshot_3') },
  march: { drum: true, ring: 0.35, kbps: 64, from: vcsl(M + 'Snare Drum, Rope Tension/Low/RopeSnare_low_sn_Main_', 'vl3_rr1', 'vl3_rr3', 'vl2_rr1') },
  frame: { drum: true, ring: 0.8, kbps: 48, from: vcsl(M + 'Frame Drum/HDrumL_', 'Hit_v3_rr1_Sum', 'Hit_v3_rr2_Sum') },
  djembe: { drum: true, ring: 0.6, kbps: 48, from: vcsl(M + 'Darbuka/Darbuka_', '1_hit_vl2_rr1', '1_hit_vl2_rr2') },
  slap: { drum: true, ring: 0.3, kbps: 56, from: vcsl(M + 'Darbuka/Darbuka_', '3_hit_vl2_rr1', '3_hit_vl2_rr2') },
  conga: { drum: true, ring: 0.45, kbps: 48, from: vcsl(M + 'Conga/', 'Quinto_HitFM1_v2_rr1_Sum', 'Quinto_HitFM1_v2_rr2_Sum') },
  conga_low: { drum: true, ring: 0.5, kbps: 48, from: vcsl(M + 'Conga/', 'Conga_HitN_v3_rr1_Sum', 'Conga_HitN_v3_rr2_Sum') },
  log: { ring: 0.5, kbps: 48, from: vcsl(S + 'Slit Drum/LogDrum', 'Lo_MedM_v3_rr1_Sum', 'Hi_MedM_v3_rr1_Sum') },
  tamb: { drum: true, ring: 0.3, kbps: 64, from: vcsl(S + 'Tambourine 1/Tamb1_', 'Hit_v2_rr1_Mid', 'Shake_rr1_Mid') },
  shaker: { drum: true, ring: 0.16, kbps: 64, from: vcsl(S + 'Shaker, Small/Mid_', 'ShakerHighFaster_Down_rr1', 'ShakerHighFaster_Up_rr1', 'ShakerHighFaster_Down_rr2') },
  bells: { drum: true, ring: 0.45, kbps: 64, from: vcsl(S + 'Sleigh Bells/Sleighbells_', 'Hit_rr1_Mid', 'Hit_rr2_Mid') },
  clap: { drum: true, ring: 0.3, kbps: 56, from: vcsl(S + 'Claps/', 'Clap_rr1', 'Clap_rr2', 'Clap_rr3') },
  block: { drum: true, ring: 0.2, kbps: 48, from: vcsl(S + 'Woodblock/', 'wood_click_f_rr1', 'wood_click_f_rr2') },
  anvil: { drum: true, ring: 0.9, kbps: 56, from: vcsl(S + 'Anvil/Anvil_', 'Hit1_v3_rr1_Mid') },
  gong: { drum: true, ring: 4, kbps: 48, from: vcsl(S + 'Gong 1/', 'gong_f') },
  crash: { drum: true, ring: 2.2, kbps: 64, from: kit(0, 49) },
  swell: { drum: true, ring: 2.6, kbps: 64, rise: true, from: vcsl(S + 'Suspended Cymbal 1/', 'susCymb1_cresc_2s') },
  ride: { drum: true, ring: 1.2, kbps: 64, from: kit(0, 51) },
  kick: { drum: true, ring: 0.35, kbps: 48, from: kit(0, 36) },
  snare: { drum: true, ring: 0.4, kbps: 64, from: kit(0, 38) },
  kick_metal: { drum: true, ring: 0.35, kbps: 56, from: kit(16, 36) },
  snare_metal: { drum: true, ring: 0.45, kbps: 64, from: kit(16, 38) },
  tom: { ring: 0.6, kbps: 56, from: kit(0, 41, 45, 50) },
  brush: { drum: true, ring: 0.4, kbps: 56, from: kit(40, 40) },
  brush_tap: { drum: true, ring: 0.35, kbps: 56, from: kit(40, 38) },
}
const LEVEL = { drum: -14 } // the exact level per instrument comes from engine/audio/instruments.ts

// ---- samples in, samples out ----
let sf
const decode = (f, mono = true) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', mono ? '1' : '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 29 }); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2).slice() }
async function load([lib, ...a], long) {
  if (lib === 'fluid') { sf ??= new SoundFont(path.join(SRC, 'fluid/x/usr/share/sounds/sf2/FluidR3_GM.sf2')); const [bank, program, key, vel] = a, [l, r] = sf.note(bank, program, key, vel, long); return { x: l.map((v, i) => (v + r[i]) / 2), key: bank === 128 ? undefined : key } }
  return { x: decode(await sample(lib, a[0])) }
}
/** The pitch of a steady note, in MIDI numbers with fractions (difference function, as in YIN). */
export function pitch(x, from = 0.12, note, lo = 24, hi = 108) {
  const w = 4096, o = Math.min(x.length - w * 3, Math.round(from * SR)); if (o < 0) return NaN
  const min = Math.floor(SR / (440 * 2 ** ((hi - 69) / 12))), max = Math.min(w * 2 - 2, Math.ceil(SR / (440 * 2 ** ((lo - 69) / 12)))), d = new Float64Array(max + 2); let sum = 0, best = -1
  for (let t = 1; t <= max + 1; t++) { let s = 0; for (let i = 0; i < w; i += 2) { const v = x[o + i] - x[o + i + t]; s += v * v } sum += s; d[t] = s * t / (sum + 1e-12) }
  if (note !== undefined) { // the file says which note it is, only the octave is open
    const c = []; for (let m = note; m <= hi; m += 12) if (m >= lo) { let b = 0; for (let t = Math.max(2, Math.floor(SR / (440 * 2 ** ((m + 0.75 - 69) / 12)))); t <= Math.min(max, Math.ceil(SR / (440 * 2 ** ((m - 0.75 - 69) / 12)))); t++) if (!b || d[t] < d[b]) b = t; if (b) c.push(b) }
    const low = Math.min(...c.map((t) => d[t])); best = c.reverse().find((t) => d[t] < low * 1.5 + 0.05)
  } else for (let t = Math.max(2, min); t < max; t++) if (d[t] < 0.16 && d[t] <= d[t + 1]) { best = t; break }
  if (best < 0) for (let t = Math.max(2, min); t < max; t++) if (best < 0 || d[t] < d[best]) best = t
  const a = d[best - 1], b = d[best], c = d[best + 1], f = best + (a - c) / (2 * (a - 2 * b + c) || 1); return 69 + 12 * Math.log2(SR / f / 440)
}
/** The pitch of a bar or bell: its loudest partial of the named note. */
function ringing(x, note) {
  const power = (m) => { const w = 2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / SR, n = Math.min(x.length, 20000); let a = 0, b = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); a += x[i] * h * Math.cos(w * i); b += x[i] * h * Math.sin(w * i) } return a * a + b * b }
  let best = 0, top = -1; for (let o = note + 60; o < 118; o += 12) for (let m = o - 0.9; m < o + 0.9; m += 0.05) { const p = power(m); if (p > top) { top = p; best = m } } return best
}
/** The note in a file name such as susvib_F#2_v1.wav, within one octave. */
const named = (f) => { const m = [...f.split('/').at(-1).matchAll(/(?:^|_)([A-G]#?)(-?\d)(?=[_.])/g)].at(-1); return m && ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(m[1]) }
/** Cuts what comes before the note begins. */
function onset(x, floor = 0.02) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); let i = 0; while (i < x.length && Math.abs(x[i]) < p * floor) i++; return x.subarray(Math.max(0, i - 60)) }
/** Finds the stretch that repeats best and bakes the cross-fade in. Returns [start, end] in samples; x is changed. */
function loop(x, long) {
  const n = Math.round(long * SR), first = Math.round(0.42 * SR), last = Math.min(x.length, Math.round((0.42 + long + 1.3) * SR)), f = Math.round(0.14 * SR), step = 32; let best = Infinity, at = [first, first + n]
  const e = (o) => { let s = 0; for (let i = 0; i < f; i += 8) s += x[o + i] ** 2; return s + 1e-9 }
  for (let a = first; a < first + 0.45 * SR; a += 900) for (let b = a + Math.round(n * 0.72); b < last - f - 10; b += step) { let s = 0; for (let i = 0; i < f; i += 16) { const v = x[a + i] - x[b + i]; s += v * v } const score = s / (e(a) + e(b)) + Math.abs(Math.log(e(a) / e(b))) * 0.35 - (b - a) / n * 0.06; if (score < best) { best = score; at = [a, b] } }
  const [a, b] = at; for (let i = 0; i < f; i++) { const t = i / f, k = b - f + i, j = a - f + i; if (j >= 0) x[k] = x[k] * Math.cos(t * Math.PI / 2) ** 2 + x[j] * Math.sin(t * Math.PI / 2) ** 2 }
  return { at, score: best }
}

export async function buildPacks(names = Object.keys(PACKS)) {
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true })
  await build({ stdin: { contents: `export * from './dsp'; export * from './instruments'`, resolveDir: path.join(ROOT, 'engine/audio'), loader: 'ts' }, bundle: true, format: 'esm', outfile: path.join(TMP, 'dsp.mjs'), logLevel: 'error' })
  const dsp = await import(path.join(TMP, 'dsp.mjs') + '?' + Date.now()), file = path.join(ROOT, 'assets/catalog/band.json'), cat = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { sources: {}, assets: {} }
  cat.sources = { versilian: { name: 'VSCO 2 Community Edition and VCSL', author: 'Versilian Studios', licence: 'CC0', url: 'https://github.com/sgossner' }, fluid: { name: 'Fluid R3 GM', author: 'Frank Wen', licence: 'MIT', url: 'https://packages.debian.org/fluid-soundfont-gm' } }
  await pool(names.flatMap((n) => PACKS[n].from.filter((s) => s[0] !== 'fluid')), 8, ([lib, f]) => sample(lib, f))
  for (const name of names) {
    const P = PACKS[name], I = dsp.INSTRUMENTS[name], notes = [], parts = [], gap = Math.round(0.08 * SR); let t = Math.round(0.2 * SR)
    const lead = new Float32Array(t); lead[Math.round(0.05 * SR)] = 0.9; parts.push(lead) // the click that shows where time begins
    for (const src of P.from) {
      const long = P.hold ? P.hold + 2.6 : P.ring + 0.1, got = await load(src, long); let x = onset(got.x, P.rise ? 0.004 : 0.02), midi = 0; const name0 = typeof src[1] === 'string' ? named(src[1]) : undefined
      if (!P.drum) { midi = src[0] === 'fluid' && src[1] !== 128 ? src[3] : P.bell ? ringing(x, name0) : pitch(x, P.hold ? 0.5 : 0.1, name0 || undefined); if (src[0] === 'fluid' && src[1] !== 128) { const p = pitch(x, P.hold ? 0.5 : 0.1); if (Math.abs(p - midi) < 0.6) midi = p } if (Number.isNaN(midi)) { console.log(name, src.at(-1), 'no pitch'); continue } }
      if (P.amp) { const strings = [0, 7, 12].map((k) => onset(sf.note(src[1], src[2], src[3] + k, 110, P.ring + 0.1)[0])); const n = Math.min(...strings.map((s) => s.length)); x = new Float32Array(n); strings.forEach((s, i) => { for (let k = 0; k < n; k++) x[k] += s[k] * (1 - i * 0.12) }); x = dsp.run(dsp.amplify(x, SR, P.amp)) }
      if (P.low) x = dsp.lowpass(x, SR, P.low); if (P.tremolo) x = x.map((v, i) => v * (1 - P.tremolo[1] * (0.5 - 0.5 * Math.cos(2 * Math.PI * P.tremolo[0] * i / SR)))); x = Float32Array.from(x)
      let n, hold = [0, 0], q = 0
      if (P.hold) { const l = loop(x, P.hold); q = l.score; hold = l.at; n = hold[1] } else n = Math.min(x.length, Math.round(P.ring * SR))
      let y = x.slice(0, n), gain = 10 ** (((I?.level ?? LEVEL.drum) - dsp.run(dsp.loudness([y], SR))) / 20), pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); if (pk * gain > 0.92) gain = 0.92 / pk
      const tail = P.hold ? Math.round(0.16 * SR) : 0, z = new Float32Array(n + tail + gap); for (let i = 0; i < n; i++) z[i] = y[i] * gain
      for (let i = 0; i < tail; i++) z[n + i] = y[hold[0] + i] * gain // what follows the loop's end is its beginning, so that a few samples of delay do no harm
      if (!P.hold) { const f = Math.round(Math.min(0.5, P.ring * 0.35) * SR); for (let i = 0; i < f; i++) z[n - 1 - i] *= (i / f) ** 1.5 } else for (let i = 0; i < 200; i++) z[n + tail - 1 - i] *= i / 200
      for (let i = 0; i < 24; i++) z[i] *= i / 24
      notes.push([+midi.toFixed(2), +(t / SR).toFixed(4), +(n / SR).toFixed(3), P.hold ? +((t + hold[0] + 0.05 * SR) / SR).toFixed(4) : 0, P.hold ? +((t + hold[1] + 0.05 * SR) / SR).toFixed(4) : 0]); if (P.hold && q > 0.5) console.log(`  ${name} ${midi.toFixed(1)}: loop fits badly (${q.toFixed(2)})`)
      parts.push(z); t += z.length
    }
    const all = new Float32Array(t); let o = 0; for (const p of parts) { all.set(p, o); o += p.length }
    const raw = path.join(TMP, `${name}.f32`), mp3 = path.join(OUT, `${name}.mp3`); fs.writeFileSync(raw, Buffer.from(all.buffer)); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-b:a', `${P.kbps}k`, '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', mp3]); fs.unlinkSync(raw)
    const b = fs.statSync(mp3).size; cat.assets[`data:band_${name}`] = { f: `musics/band/${name}.mp3`, t: 'mp3', b, tags: `instrument ${name.replace(/_/g, ' ')}`, src: P.from[0][0] === 'fluid' ? 'fluid' : 'versilian', notes: notes.sort((a, b) => a[0] - b[0]) }
    console.log(`${name.padEnd(12)} ${String(Math.round(b / 1024)).padStart(4)} KB  ${notes.map((x) => x[0]).join(' ')}`)
  }
  fs.writeFileSync(file, JSON.stringify(cat, null, 1) + '\n')
}
if (import.meta.main) await buildPacks(process.argv.length > 2 ? process.argv.slice(2) : undefined)
