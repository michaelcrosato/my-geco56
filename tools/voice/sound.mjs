// What happens to a spoken line before it is packed: made deeper or higher, put through a radio, a robot, a cathedral …, levelled, and saved as mp3.
const TAU = Math.PI * 2

// ---- building blocks ----
/** Second-order filters (after R. Bristow-Johnson). */
function filter(x, sr, kind, freq, q = 0.707, gain = 0) {
  const w = TAU * Math.min(freq, sr * 0.49) / sr, c = Math.cos(w), al = Math.sin(w) / 2 / q, A = 10 ** (gain / 40), r = 2 * Math.sqrt(A) * al
  const [b0, b1, b2, a0, a1, a2] = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al] : kind === 'peak' ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]
    : kind === 'bass' ? [A * (A + 1 - (A - 1) * c + r), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - r), A + 1 + (A - 1) * c + r, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - r] : [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r]
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], o = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o } return y
}
const chain = (x, sr, ...steps) => { for (const s of steps) x = filter(x, sr, ...s); return x }
const mix = (...parts) => { const y = new Float32Array(Math.max(...parts.map(([x, , at = 0]) => x.length + at))); for (const [x, g, at = 0] of parts) for (let i = 0; i < x.length; i++) y[i + at] += x[i] * g; return y }
const longer = (x, n) => { const y = new Float32Array(x.length + n); y.set(x); return y }
const peak = (x) => { let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); return p }
/** Random numbers that are the same every time. */
const dice = (seed) => { let s = seed >>> 0 || 1; return () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/** Plays samples k times as fast: higher and shorter above 1, deeper and longer below. */
export function resample(x, k) {
  if (k === 1) return x
  const n = Math.floor(x.length / k), y = new Float32Array(n), cut = Math.min(1, 1 / k) * 0.96, half = Math.ceil(20 / cut)
  for (let i = 0; i < n; i++) { const c = i * k, a = Math.max(0, Math.ceil(c - half)), b = Math.min(x.length - 1, Math.floor(c + half)); let s = 0; for (let j = a; j <= b; j++) { const d = j - c, p = Math.PI * d * cut; s += x[j] * (Math.abs(d) < 1e-9 ? 1 : Math.sin(p) / p) * (0.5 + 0.5 * Math.cos(Math.PI * d / half)) } y[i] = s * cut }
  return y
}
/** Evens out loud and soft words. over and to are decibels around the usual loudness, attack and release seconds. */
function press(x, sr, { over = -6, ratio = 3, attack = 0.004, release = 0.09 } = {}) {
  let e = 0; for (const v of x) e += v * v; const rms = Math.sqrt(e / x.length) + 1e-9, up = Math.exp(-1 / attack / sr), down = Math.exp(-1 / release / sr), y = new Float32Array(x.length), look = Math.round(sr * 0.003); let env = 0
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[Math.min(x.length - 1, i + look)]) / rms; env = a > env ? a + (env - a) * up : a + (env - a) * down; const d = 20 * Math.log10(env + 1e-6) - over - 6, k = d <= -6 ? 0 : d >= 6 ? d : (d + 6) ** 2 / 24; y[i] = x[i] * 10 ** (-k * (1 - 1 / ratio) / 20) } return y
}
const drive = (x, k) => { const y = new Float32Array(x.length), t = Math.tanh(k); for (let i = 0; i < x.length; i++) y[i] = Math.tanh(x[i] * k) / t; return y }

function fft(re, im, back = false) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
  for (let l = 2; l <= n; l <<= 1) { const a = (back ? TAU : -TAU) / l, wr = Math.cos(a), wi = Math.sin(a), h = l >> 1; for (let i = 0; i < n; i += l) { let cr = 1, ci = 0; for (let k = i; k < i + h; k++) { const q = k + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[k] - xr; im[q] = im[k] - xi; re[k] += xr; im[k] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t } } }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n }
}
/** Changes a sound in the frequency domain: each(re, im, frame) works on overlapping pieces of N samples. */
function spectral(x, N, hop, each) {
  const w = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(TAU * i / N)), y = new Float32Array(x.length + N), norm = new Float32Array(x.length + N), pad = N >> 1
  for (let f = 0, s = -pad; s < x.length; s += hop, f++) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) { const k = s + i; if (k >= 0 && k < x.length) re[i] = x[k] * w[i] } fft(re, im); each(re, im, f); fft(re, im, true); for (let i = 0; i < N; i++) { const k = s + i; if (k >= 0) { y[k] += re[i] * w[i]; norm[k] += w[i] * w[i] } } }
  for (let i = 0; i < x.length; i++) y[i] /= Math.max(0.1, norm[i]); return y.slice(0, x.length)
}
/** The echo of a large place: eight delays that feed each other, dull with time. Only the echo, without the sound itself. */
function room(x, sr, { seconds = 2, size = 1, damp = 0.4, wait = 0.02, slaps = [] } = {}) {
  const n = x.length + Math.round(seconds * sr * 1.1), y = new Float32Array(n), long = [1031, 1327, 1523, 1801, 2099, 2311, 2609, 2939].map((d) => Math.round(d * size * sr / 48000 * 1.6)), lines = long.map((d) => new Float32Array(d)), g = long.map((d) => 10 ** (-3 * d / sr / seconds)), low = new Float64Array(8), at = new Int32Array(8), out = new Float64Array(8), dull = [142, 107, 379, 277].map((d) => ({ b: new Float32Array(Math.round(d * sr / 29761 * 1.3)), i: 0 })), pre = Math.round(wait * sr)
  for (let i = 0; i < n; i++) {
    let v = i >= pre && i - pre < x.length ? x[i - pre] : 0; for (const [k, a] of dull.entries()) { const d = a.b[a.i], q = k < 2 ? 0.7 : 0.6, u = v - q * d; a.b[a.i] = u; a.i = (a.i + 1) % a.b.length; v = d + q * u }
    let sum = 0; for (let k = 0; k < 8; k++) { low[k] += (lines[k][at[k]] - low[k]) * (1 - damp); out[k] = low[k] * g[k]; sum += out[k] } let o = 0; for (let k = 0; k < 8; k++) { lines[k][at[k]] = v * 0.35 + out[k] - sum / 4; at[k] = (at[k] + 1) % long[k]; o += k & 1 ? -out[k] : out[k] } y[i] = o * 0.6
  }
  for (const [t, k] of slaps) { const d = Math.round(t * sr), soft = filter(x, sr, 'low', 2600); for (let i = 0; i < x.length && i + d < n; i++) y[i + d] += soft[i] * k } return y
}
/** Pitch every 5 ms in Hz, 0 where there is none (YIN). */
export function melody(x, sr, lo = 60, hi = 420) {
  const W = Math.round(sr * 0.026), hop = Math.round(sr * 0.005), most = Math.floor(sr / lo), least = Math.floor(sr / hi), top = peak(x), out = []
  for (let s = 0; s + W + most < x.length; s += hop) { let e = 0; for (let i = 0; i < W; i += 2) e += x[s + i] ** 2; if (Math.sqrt(2 * e / W) < top * 0.025) { out.push(0); continue } let run = 0, last = 1, best = 0; for (let t = 1; t < most; t++) { let d = 0; for (let i = 0; i < W; i += 3) { const q = x[s + i] - x[s + i + t]; d += q * q } run += d; const c = d * t / (run + 1e-12); if (best && c > last) break; if (t > least && c < 0.17) best = t; last = c } out.push(best ? sr / best : 0) }
  return out
}

// ---- characters ----
/** Every way a line can sound beside plain: how it changes the voice (rate: 0.8 is a fifth deeper; hz is the usual pitch of the speaker) and the pace, how much it is packed, and what is done to it. make gives the samples, or [samples, seconds the speech begins later]. */
export const EFFECTS = {
  // A headset: no lows, no highs, driven hard, with a click and a breath of noise at both ends.
  radio: { rate: () => 1, pace: 1, kbps: 40, make(x, sr, rnd) {
    let v = chain(x, sr, ['high', 340, 0.8], ['high', 340, 0.8], ['low', 3300, 0.8], ['peak', 1700, 0.9, 5]); v = press(v, sr, { over: -10, ratio: 5, release: 0.06 }); const p = peak(v); for (let i = 0; i < v.length; i++) v[i] /= p; v = chain(drive(v, 2.3), sr, ['low', 3500, 0.8], ['low', 3500, 0.8], ['high', 300])
    const lead = Math.round(0.09 * sr), tail = Math.round(0.13 * sr), n = lead + v.length + tail, hiss = Float32Array.from({ length: n }, () => rnd() * 2 - 1), h = chain(hiss, sr, ['high', 700], ['low', 3000]), y = new Float32Array(n)
    for (let i = 0; i < n; i++) { const a = i / lead, b = (i - lead - v.length) / tail, burst = a < 1 ? 0.34 * Math.exp(-a * 3.2) * Math.min(1, a * 30) : b > 0 ? 0.4 * Math.exp(-((b - 0.25) ** 2) * 14) * Math.min(1, (1 - b) * 12) : 0; y[i] = h[i] * (burst + 0.018) } for (let i = 0; i < v.length; i++) y[i + lead] += v[i] * 0.7; return [y, 0.09]
  } },
  // A machine that sings its sentences: the mouth of the speaker over a buzz that moves in whole notes, with the ring of a metal body.
  robot: { rate: () => 1, pace: 0.96, make(x, sr, rnd) {
    const f = melody(x, sr), voiced = f.filter((v) => v).sort((a, b) => a - b), mid = voiced[voiced.length >> 1] || 120, base = mid * 0.92, hop = sr * 0.005, note = []; let hold = 0
    for (let i = 0; i < f.length; i++) { const near = f.slice(Math.max(0, i - 8), i + 9).filter((v) => v).sort((a, b) => a - b); if (near.length > 5) { const s = 12 * Math.log2(near[near.length >> 1] / mid) * 0.8, want = Math.max(-5, Math.min(7, Math.round(s / 2) * 2)); if (Math.abs(s - hold) > 1.35) hold = want } note.push(hold) }
    const buzz = new Float32Array(x.length); let a = 0, b = 0, c = 0; for (let i = 0; i < x.length; i++) { const hz = base * 2 ** ((note[Math.min(note.length - 1, Math.floor(i / hop))] ?? 0) / 12), saw = (p) => 2 * p - 1; a = (a + hz / sr) % 1; b = (b + hz * 1.006 / sr) % 1; c = (c + hz * 1.4983 / sr) % 1; buzz[i] = saw(a) * 0.5 + saw(b) * 0.4 + saw(c) * 0.22 }
    const N = 512, H = 96, frames = [], smooth = (re, im) => { const m = new Float64Array(N / 2 + 1); for (let i = 0; i <= N / 2; i++) m[i] = re[i] * re[i] + im[i] * im[i]; const o = new Float64Array(N / 2 + 1); for (let i = 0; i <= N / 2; i++) { const w = Math.max(3, Math.round(i * 0.07)); let s = 0, n = 0; for (let k = Math.max(0, i - w); k <= Math.min(N / 2, i + w); k++) { s += m[k]; n++ } o[i] = Math.sqrt(s / n) } return o }
    spectral(x, N, H, (re, im) => { frames.push(smooth(re, im)) })
    const y = spectral(buzz, N, H, (re, im, k) => { const e = frames[k], own = smooth(re, im); if (!e) return; const hiss = f[Math.min(f.length - 1, Math.max(0, Math.round((k * H - N / 2 + N / 2) / hop)))] ? 0 : 1; for (let i = 0; i <= N / 2; i++) { const hz = i * sr / N, air = hz > 4200 ? 1 : hiss * 0.9 + 0.04, g = e[i] / (own[i] + 1e-6), ph = rnd() * TAU, amp = e[i] * air * 0.8; re[i] = re[i] * g * (1 - air) + Math.cos(ph) * amp; im[i] = im[i] * g * (1 - air) + Math.sin(ph) * amp; if (i && i < N / 2) { re[N - i] = re[i]; im[N - i] = -im[i] } } })
    // the body rings
    const d = Math.round(sr * 0.0062), r = longer(y, Math.round(sr * 0.06)); for (let i = d; i < r.length; i++) r[i] += r[i - d] * 0.32; return mix([chain(r, sr, ['high', 110], ['peak', 2300, 1.2, 3], ['low', 9000]), 1], [x, 0.12])
  } },
  // Twice as large: a deeper throat, slow, with the air of a big chest moving. A voice that is deep already goes down less, or nobody could follow.
  giant: { rate: (hz) => Math.max(0.77, 72 / hz), pace: 0.9, make(x, sr) { const v = chain(x, sr, ['bass', 170, 0.7, 5], ['peak', 420, 0.9, -2], ['air', 3200, 0.7, 3]), p = peak(v); for (let i = 0; i < v.length; i++) v[i] /= p; const d = drive(v, 1.9), e = room(filter(d, sr, 'low', 2400), sr, { seconds: 0.75, size: 0.8, damp: 0.55, wait: 0.012 }); return mix([longer(d, 0), 0.8], [e, 0.42]) } },
  // Half as large: goblins, fairies, children of any kind of creature.
  small: { rate: (hz) => Math.min(1.6, Math.max(1.36, 240 / hz)), pace: 1.04, make: (x, sr) => chain(x, sr, ['high', 190], ['peak', 3000, 0.8, 1.5], ['air', 7000, 0.7, -2]) },
  // Not quite here: breath instead of voice, two selves a little apart, and echoes that come before the words as well as after.
  ghost: { rate: () => 0.97, pace: 0.9, make(x, sr, rnd) {
    const lead = Math.round(0.45 * sr), v = filter(x, sr, 'high', 170), breath = spectral(v, 512, 128, (re, im) => { for (let i = 1; i < 256; i++) { const m = Math.hypot(re[i], im[i]) * (i * sr / 512 > 900 ? 1.5 : 0.8), p = rnd() * TAU; re[i] = re[512 - i] = m * Math.cos(p); im[i] = m * Math.sin(p); im[512 - i] = -im[i] } })
    const other = (rate, depth, delay) => { const y = new Float32Array(v.length); for (let i = 0; i < v.length; i++) { const c = i - sr * (delay + depth * (1 + Math.sin(TAU * rate * i / sr))), k = Math.floor(c), u = c - k; if (k >= 0 && k + 1 < v.length) y[i] = v[k] * (1 - u) + v[k + 1] * u } return y }
    const body = mix([v, 0.42], [other(0.31, 0.0034, 0.011), 0.4], [other(0.23, 0.0041, 0.019), 0.34], [breath, 0.75]), back = Float32Array.from(body).reverse(), swell = room(filter(back, sr, 'high', 300), sr, { seconds: 1.1, size: 1.2, damp: 0.3 }).reverse(), before = swell.length - body.length
    const pre = swell.slice(Math.max(0, before - lead)), after = room(body, sr, { seconds: 1.9, size: 1.5, damp: 0.3, wait: 0.03 }), y = mix([body, 0.8, lead], [after, 0.42, lead], [pre, 0.5]); for (let i = 0; i < lead; i++) y[i] *= (i / lead) ** 1.5; return [y, lead / sr]
  } },
  // Loudspeakers in a stadium, a king in his cathedral.
  hall: { rate: () => 1, pace: 0.95, make(x, sr) { const v = chain(x, sr, ['high', 130], ['peak', 2400, 0.9, 2.5]); return mix([v, 0.85], [room(chain(v, sr, ['high', 220], ['low', 5200]), sr, { seconds: 1.5, size: 1.6, damp: 0.42, wait: 0.028, slaps: [[0.105, 0.3], [0.21, 0.17], [0.33, 0.09]] }), 0.4]) } },
}

// ---- loudness ----
/** How loud a line is, as people hear it, in dB (ITU-R BS.1770, pauses left out). */
export function loudness(x, sr) {
  const y = chain(x, sr, ['shelf', 1500, 0.707, 4], ['high', 38, 0.5]), w = Math.round(0.3 * sr), hop = Math.round(0.075 * sr), e = []; for (let s = 0; s === 0 || s + w <= y.length; s += hop) { let q = 0; const n = Math.min(y.length, s + w); for (let i = s; i < n; i++) q += y[i] * y[i]; e.push(q / (n - s)) }
  const dB = (v) => 10 * Math.log10(v + 1e-12) - 0.7, mean = (l) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), some = e.filter((v) => dB(v) > -60), gate = dB(mean(some)) - 10; return dB(mean(some.filter((v) => dB(v) > gate)))
}
/** Brings a line to the loudness all lines share, without a peak above -1.5 dB. */
export function level(x, sr, want = -17) {
  let y = press(filter(x, sr, 'high', 60), sr); let g = 10 ** ((want - loudness(y, sr)) / 20); y = y.map((v) => v * g); const top = 0.84, look = Math.round(sr * 0.004), n = y.length, hold = new Float32Array(n)
  // a limiter that sees the peaks coming
  let env = 1; for (let i = n - 1; i >= 0; i--) hold[i] = Math.min(1, top / (Math.abs(y[i]) + 1e-9)); const out = new Float32Array(n), up = 1 / (sr * 0.06)
  for (let i = 0; i < n; i++) { let need = 1; for (let k = i; k < Math.min(n, i + look); k += 1) if (hold[k] < need) need = hold[k]; env = need < env ? env + (need - env) * 0.09 : Math.min(1, env + up * (1 - env) * 3); out[i] = Math.max(-top, Math.min(top, y[i] * Math.min(env, Math.max(need, env)))) }
  // The end of an echo that nobody hears is not worth its bytes.
  const w = Math.round(sr * 0.02), most = peak(out) * 0.0075; let end = n; while (end > w * 6) { let e = 0; for (let i = end - w; i < end; i++) e += out[i] * out[i]; if (Math.sqrt(e / w) > most) break; end -= w }
  const y2 = out.slice(0, Math.min(n, end + w)), f = Math.min(y2.length >> 1, Math.round(sr * (end < n - w ? 0.25 : 0.03))); for (let i = 0; i < f; i++) y2[y2.length - 1 - i] *= i / f; for (let i = 0; i < 48; i++) y2[i] *= i / 48; return y2
}
/** How open the mouth is, one digit for every 1/20 s. */
export function mouth(x, sr, seconds, from = 0) {
  const v = chain(x, sr, ['high', 180], ['low', 3000]), w = Math.round(sr / 20), e = []; for (let s = Math.round(from * sr); s < Math.min(v.length, (from + seconds) * sr); s += w) { let q = 0, n = 0; for (let i = s; i < Math.min(v.length, s + w); i++, n++) q += v[i] * v[i]; e.push(Math.sqrt(q / Math.max(1, n))) }
  const top = [...e].sort((a, b) => a - b)[Math.floor(e.length * 0.92)] || 1; return e.map((v) => Math.min(9, Math.round(9 * (Math.max(0, v / top - 0.06) ** 0.8)))).join('')
}

/** An mp3 file, mono, at a fixed number of kilobits per second: 40 or more. Below that the encoder changes the sample rate, and does it wrong: what comes out is silence. */
export function mp3(x, sr, kbps, lame) {
  const e = new lame.Mp3Encoder(1, sr, kbps), s = Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)))), out = [], add = (b) => { if (b.length) out.push(Buffer.from(b.buffer, b.byteOffset, b.byteLength)) }
  for (let i = 0; i < s.length; i += 1152) add(e.encodeBuffer(s.subarray(i, i + 1152))); add(e.flush()); const file = Buffer.concat(out); if (sr === 24000 && (file[2] >> 2 & 3) !== 1) throw new Error(`the mp3 encoder changed the sample rate at ${kbps} kbps`); return file
}
