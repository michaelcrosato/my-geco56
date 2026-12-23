// Finds the beats and the notes of a recording, so that it can be the song of a rhythm game: tempo, first beat, every onset with its strength and height, how full each bar is.
// The browser decodes the file, as it will in the game. What was found is kept in .cache/beats.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { browser } from './browser.mjs'

const VERSION = 5, DIR = path.join(import.meta.dirname, '..', '.cache', 'beats')
/** Runs in the page. b64: the file; meta: what the library knows of it. */
async function listen({ b64, cut, bpm: known, beat: told, meter }) {
  let d = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  if (cut) { // as the game plays it: from the first frame with sound in it
    const RATE = [44100, 48000, 32000], KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]; let i = d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33 ? 10 + (d[6] << 21 | d[7] << 14 | d[8] << 7 | d[9]) : 0
    while (i + 4 < d.length && !(d[i] === 0xff && (d[i + 1] & 0xfe) === 0xfa && KBPS[d[i + 2] >> 4] && RATE[d[i + 2] >> 2 & 3])) i++
    if (/Info|Xing/.test(String.fromCharCode(...d.subarray(i + 36, i + 40)))) i += Math.floor(144000 * KBPS[d[i + 2] >> 4] / RATE[d[i + 2] >> 2 & 3]) + (d[i + 2] >> 1 & 1); d = d.slice(i)
  }
  const SR = 22050, ctx = new OfflineAudioContext(1, 1, SR), buf = await ctx.decodeAudioData(d.buffer), x = new Float32Array(buf.length); for (let c = 0; c < buf.numberOfChannels; c++) { const y = buf.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += y[i] / buf.numberOfChannels }
  const N = 1024, HOP = 220, win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)), n = Math.max(0, Math.floor((x.length - N) / HOP)), re = new Float32Array(N), im = new Float32Array(N), cos = [], sin = []; for (let i = 0; i < N / 2; i++) { cos.push(Math.cos(2 * Math.PI * i / N)); sin.push(Math.sin(2 * Math.PI * i / N)) }
  const fft = () => { for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } } for (let l = 2; l <= N; l <<= 1) { const h = l >> 1, s = N / l; for (let i = 0; i < N; i += l) for (let k = 0; k < h; k++) { const c = cos[k * s], q = -sin[k * s], a = i + k, b = a + h, r = re[b] * c - im[b] * q, m = re[b] * q + im[b] * c; re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m } } }
  const bands = 40, edge = Array.from({ length: bands + 1 }, (_, i) => Math.max(1 + i, Math.round(2 * (N / 4) ** (i / bands)))), was = new Float32Array(bands), flux = new Float32Array(n), low = new Float32Array(n), high = new Float32Array(n), pitch = new Float32Array(n), full = new Float32Array(n)
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0 } fft(); let c = 0, w = 0
    for (let b = 0; b < bands; b++) { let e = 0; for (let k = edge[b]; k < Math.max(edge[b] + 1, edge[b + 1]); k++) e += re[k] * re[k] + im[k] * im[k]; full[f] += e; const l = Math.log1p(e * 40), up = Math.max(0, l - was[b]); was[b] = l; const hz = edge[b] * SR / N; if (hz < 170) low[f] += up; else high[f] += up; if (hz > 200 && hz < 3500) { c += up * b; w += up } } flux[f] = low[f] * 1.4 + high[f]; pitch[f] = w ? c / w : 0
  }
  const at = (f) => (f * HOP + N * 0.5) / SR + 0.0092 /* the rise is seen a little before the middle of the window */, fps = SR / HOP, mean = (a, i, r) => { let s = 0, k = 0; for (let j = Math.max(0, i - r); j < Math.min(a.length, i + r); j++) { s += a[j]; k++ } return s / Math.max(1, k) }, odd = flux.map((v, i) => Math.max(0, v - 1.1 * mean(flux, i, 40)))
  // tempo: how much the onsets agree with themselves one beat, two beats and a bar later
  const same = (lag) => { const a = Math.floor(lag), f = lag - a; let s = 0; for (let i = 0; i + a + 1 < n; i += 1) s += odd[i] * (odd[i + a] * (1 - f) + odd[i + a + 1] * f); return s }
  let bpm = known, top = -1; if (!bpm) for (let b = 62; b < 190; b += 0.5) { const l = 60 / b * fps, s = (same(l) + same(l * 2) * 0.6 + same(l * 4) * 0.5) * Math.exp(-0.5 * (Math.log2(b / 118) / 0.75) ** 2); if (s > top) { top = s; bpm = b } }
  // the exact tempo and the first beat: the grid on which most of the sound falls
  const val = (t) => { const f = (t - 0.0092) * fps - N * 0.5 / HOP, a = Math.floor(f), k = f - a; return a < 0 || a + 1 >= n ? 0 : odd[a] * (1 - k) + odd[a + 1] * k }, grid = (b, p) => { let s = 0; for (let t = p; t < x.length / SR; t += 60 / b) s += val(t) + 0.35 * val(t + 30 / b); return s * Math.sqrt(b) }
  let best = [bpm, 0, -1]; for (const [span, step] of known ? [[0.012, 0.0004], [0.0004, 0.00004]] : [[0.03, 0.0006], [0.0007, 0.00005]]) { const mid = best[0]; best[2] = -1; for (let k = -span; k <= span; k += step) { const b = mid * (1 + k); for (let p = told === undefined ? 0 : told - 0.02; p < (told === undefined ? 60 / b : told + 0.09); p += 0.008) { const s = grid(b, p); if (s > best[2]) best = [b, p, s] } } } bpm = best[0]; if (Math.abs(bpm - Math.round(bpm)) < 0.03) bpm = Math.round(bpm); let first = best[1]; { let s0 = -1; for (let p = first - 0.01; p < first + 0.01; p += 0.001) { const s = grid(bpm, p); if (s > s0) { s0 = s; first = p } } }
  if (told === undefined) { // on the beat or between two: the drum that is low falls on it
    const at2 = (l, t) => { const f = Math.round((t - 0.0092) * fps - N * 0.5 / HOP); return Math.max(l[f - 1] ?? 0, l[f] ?? 0, l[f + 1] ?? 0) }, weigh = (p) => { let s = 0; for (let t = p; t < x.length / SR; t += 60 / bpm) s += at2(low, t) * 2 + at2(high, t) * 0.4 + at2(odd, t) * 0.3; return s }; const h = 30 / bpm; if (weigh(first + h) > weigh(first) * 1.06) first += h; first %= 60 / bpm }
  // onsets, each moved to where the sound really rises
  const spb = 60 / bpm, M = meter || 4, on = [], peak = [...odd].sort((a, b) => a - b)[Math.floor(n * 0.985)] || 1; let last = -9
  for (let f = 3; f < n - 3; f++) { const v = odd[f]; if (v < peak * 0.16 || v < odd[f - 1] || v < odd[f + 1] || v < odd[f - 2] || v < odd[f + 2] || f - last < 6) continue; last = f; let t = at(f); const near = first + Math.round((t - first) / spb * 4) * spb / 4; if (Math.abs(near - t) < 0.028) t = near; const l = low[f] > 0.32 * (low[f] + high[f]) ? 1 : 0, h = high[f] > 0.35 * (low[f] + high[f]) ? 2 : 0; on.push(+t.toFixed(4), Math.min(9, Math.round(v / peak * 9)), Math.max(0, Math.min(9, Math.round((pitch[f] - 10) / 2.4))), l | h || 2) }
  // the first beat of a bar: where the low notes fall most
  const sum = Array(M).fill(0); for (let i = 0; i < on.length; i += 4) { const b = (on[i] - first) / spb; if (Math.abs(b - Math.round(b)) < 0.06) sum[((Math.round(b) % M) + M) % M] += on[i + 1] * (on[i + 3] & 1 ? 1.6 : 0.6) } const one = told !== undefined ? 0 : sum.indexOf(Math.max(...sum)); first += one * spb; while (first >= M * spb) first -= M * spb
  const bars = [], bar = M * spb; for (let t = first; t + bar <= x.length / SR + 0.05; t += bar) { let s = 0, k = 0; for (let f = Math.floor(t * fps); f < Math.min(n, (t + bar) * fps); f++) { s += full[f]; k++ } bars.push(Math.log1p(s / Math.max(1, k))) } const hi = Math.max(...bars), lo = Math.min(...bars)
  return { bpm: +bpm.toFixed(3), beat: +first.toFixed(4), meter: M, dur: +(x.length / SR).toFixed(3), on, bars: bars.map((v) => Math.round((v - lo) / Math.max(0.3, hi - lo) * 9)) }
}
/** list: [{ key, abs, meta }]. Gives a map from key to what was found. */
export async function beatsOf(list) {
  const out = new Map(), todo = []; fs.mkdirSync(DIR, { recursive: true })
  for (const it of list) { const data = fs.readFileSync(it.abs), file = path.join(DIR, `${crypto.createHash('sha1').update(data).update(JSON.stringify([VERSION, it.meta.bpm, it.meta.beat, it.meta.meter, it.meta.cut])).digest('hex')}.json`); if (fs.existsSync(file)) out.set(it.key, JSON.parse(fs.readFileSync(file, 'utf8'))); else todo.push({ ...it, data, file }) }
  if (!todo.length) return out
  const page = await (await browser()).newPage()
  try { for (const it of todo) { const r = await page.evaluate(`(${listen})(${JSON.stringify({ b64: it.data.toString('base64'), cut: it.meta.cut, bpm: it.meta.bpm, beat: it.meta.bpm ? it.meta.beat : undefined, meter: it.meta.meter })})`); fs.writeFileSync(it.file, JSON.stringify(r)); out.set(it.key, r) } } finally { await page.close() }
  return out
}
