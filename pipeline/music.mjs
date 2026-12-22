// Turns raw tracks into library music: finds where they loop, on which beat, levels them and cuts them so that a game can play them in stretches.
// Called by pipeline/audio.mjs music. Reads .cache/src/music/INDEX.json (a list, or an object by name, of { file, title, author, licence, url, tags, mood, loop }).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { encode, repeatHead, SEAM } from './audio.mjs'

const SR = 44100, KEEP = 0.5
const snake = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40)
const decode = (f) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }), x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2), n = x.length >> 1, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = x[i * 2]; R[i] = x[i * 2 + 1] } return [L, R] }

/** How strongly something begins, 100 times a second, and how the energy lies in bands. */
export function outline(ch) {
  const hop = SR / 100, n = Math.floor(ch[0].length / hop), cuts = [90, 180, 360, 720, 1440, 2880, 5760], f = Array.from({ length: cuts.length + 1 }, () => new Float32Array(n)), lp = new Float64Array(cuts.length), a = cuts.map((c) => 1 - Math.exp(-2 * Math.PI * c / SR)), e = new Float64Array(cuts.length + 1)
  for (let i = 0, k = 0, at = hop; k < n; i++) { let v = (ch[0][i] + ch[1][i]) * 0.5, prev = 0; for (let b = 0; b < cuts.length; b++) { lp[b] += (v - lp[b]) * a[b]; const x = lp[b] - prev; prev = lp[b]; e[b] += x * x } e[cuts.length] += (v - prev) ** 2; if (i + 1 >= at) { for (let b = 0; b < f.length; b++) { f[b][k] = Math.log10(e[b] / hop + 1e-9); e[b] = 0 } k++; at += hop } }
  const on = new Float32Array(n), low = new Float32Array(n); for (let i = 1; i < n; i++) { for (const b of f) on[i] += Math.max(0, b[i] - b[i - 1]); low[i] = Math.max(0, f[0][i] - f[0][i - 1]) + Math.max(0, f[1][i] - f[1][i - 1]) * 0.5 } { let m = 0; for (const v of low) m += v / n; for (let i = 0; i < n; i++) low[i] = Math.max(0, low[i] - m) } let mean = 0; for (const v of on) mean += v / n; for (let i = 0; i < n; i++) on[i] = Math.max(0, on[i] - mean); return { on, low, bands: f, n }
}
/** Beats per minute and the time of the first beat, or nothing when there is no clear pulse. */
export function pulse({ on, low, n }) {
  const comb = (on, lag) => { let s = 0, c = 0; for (let i = 0; i + lag < n; i += 1) { const a = Math.floor(lag), f = lag - a; s += on[i] * (on[i + a] * (1 - f) + (on[i + a + 1] ?? 0) * f); c++ } return s / c }, power = (x) => { let e = 1e-9; for (const v of x) e += v * v / n; return e }, e = power(on), el = power(low), score = (lag) => comb(on, lag), both = (lag) => comb(on, lag) / e + comb(low, lag) / el
  let best = 0, bpm = 0; for (let b = 66; b <= 184; b += 0.5) { const lag = 6000 / b, s = (both(lag) + 0.6 * both(lag * 2) + 0.4 * both(lag * 4)) * Math.exp(-0.5 * (Math.log2(b / 116) / 0.75) ** 2); if (s > best) { best = s; bpm = b } }
  let fine = bpm, top = -1; for (let b = bpm - 0.6; b <= bpm + 0.6; b += 0.02) { let s = 0; for (const k of [8, 16, 32]) s += score(6000 / b * k); if (s > top) { top = s; fine = b } }
  const lag = 6000 / fine; let phase = 0, most = -1; for (let p = 0; p < lag; p += 0.5) { let s = 0; for (let t = p; t < n; t += lag) { const i = Math.floor(t); s += on[i] + 0.5 * (on[i + 1] ?? 0) } if (s > most) { most = s; phase = p } }
  return { bpm: +fine.toFixed(2), beat: +(phase / 100).toFixed(3), sure: best / 4 }
}
/** The bar line: which of four beats carries the low notes and the changes. */
function downbeat({ on, bands, n }, bpm, beat) { const lag = 6000 / bpm; let best = 0, k = 0; for (let j = 0; j < 4; j++) { let s = 0; for (let t = beat * 100 + j * lag; t < n - 2; t += lag * 4) { const i = Math.round(t); s += on[i] + (bands[0][i + 1] - (bands[0][Math.max(0, i - 3)] ?? 0)) * 0.6 } if (s > best) { best = s; k = j } } return beat + k * 60 / bpm }
/** Where the piece can jump back without anyone noticing: the pair of bar lines whose surroundings are most alike. */
export function loopOf(o, bpm, first, long) {
  const bar = bpm ? 24000 / bpm : 200, marks = []; for (let t = first * 100; t < o.n - 50; t += bar) marks.push(t)
  const like = (a, b, w) => { let s = 0, c = 0; for (let i = -w; i < w; i += 3) { const p = Math.round(a + i), q = Math.round(b + i); if (p < 0 || q >= o.n) continue; for (const f of o.bands) s += Math.abs(f[p] - f[q]); s += Math.abs(o.on[p] - o.on[q]) * 0.5; c++ } return c > w / 4 ? s / c / o.bands.length : 9 }
  let best = { score: 9 }; for (const a of marks) for (const b of marks) { const len = (b - a) / 100; if (len < Math.max(24, long * 0.45) || b > o.n - 60) continue; const bars = Math.round((b - a) / bar), s = like(a, b, Math.round(bar)) + (bars % 8 ? bars % 4 ? 0.05 : 0.02 : 0) - len / long * 0.12; if (s < best.score) best = { score: s, a: a / 100, b: b / 100 } } return best
}
/** Shifts b by a few milliseconds so that the waves at a and b lie on top of each other. */
function align(x, a, b) { const w = 4096, r = 900; let best = 0, top = -Infinity; for (let d = -r; d <= r; d += 1) { let s = 0; for (let i = 0; i < w; i += 6) s += x[a + i] * (x[b + d + i] ?? 0); if (s > top) { top = s; best = d } } return b + best }

export async function music(cat, { only, engine, OUT, TUNES }) {
  const file = path.join(TUNES, 'INDEX.json'); if (!fs.existsSync(file)) { console.log('music: no .cache/src/music/INDEX.json yet; the composer (g.music({ style })) needs none'); return }
  const dsp = await engine('dsp', 'recipes'), raw = JSON.parse(fs.readFileSync(file, 'utf8')), list = (Array.isArray(raw) ? raw : raw.tracks ?? raw.files ?? raw.items ?? Object.entries(raw).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => ({ name: k, ...v })))
  let size = 0, count = 0
  for (const t of list) {
    const f = t.file ?? t.path ?? t.f, title = t.title ?? t.name ?? path.basename(f ?? '', path.extname(f ?? '')), name = t.id && /^[a-z0-9_]+$/.test(t.id) ? t.id : snake(t.name ?? title); if (!f || (only.length && !only.includes(name))) continue
    const abs = path.isAbsolute(f) ? f : [path.join(TUNES, f), path.join(TUNES, '../../..', f)].find((p) => fs.existsSync(p)); if (!abs) { console.log(`music ${name}: ${f} is missing`); continue }
    try {
      let x = decode(abs); let s = 0, e = x[0].length; while (s < e && Math.abs(x[0][s]) + Math.abs(x[1][s]) < 0.002) s++; while (e > s && Math.abs(x[0][e - 1]) + Math.abs(x[1][e - 1]) < 0.002) e--; const whole = t.loop === true || /loop/i.test(`${t.tags ?? ''} ${title}`); if (!whole) x = x.map((c) => c.slice(s, e))
      const long = x[0].length / SR, o = outline(x), p = pulse(o), steady = p.sure > 0.12, meta = { f: `musics/${name}.mp3`, t: 'mp3', dur: +long.toFixed(2), tags: `${name.replace(/_/g, ' ')} ${[t.tags, t.mood, t.genre, t.style].flat().filter(Boolean).join(' ')}`.toLowerCase().trim(), title, cut: 1 }
      let a = 0, b = x[0].length
      // Tracks made to loop go round as a whole when their end runs into their beginning; others are searched.
      const joins = (() => { const w = 2000; let m = 0, n = 0; for (let i = 0; i < w; i++) { m += Math.abs(x[0][b - 1 - i]); n += Math.abs(x[0][i]) } return m / w > 0.004 && n / w > 0.004 })()
      if (steady) { meta.bpm = p.bpm; meta.beat = +downbeat(o, p.bpm, p.beat).toFixed(3) }
      if (!(whole && joins)) { const l = loopOf(o, steady ? p.bpm : 0, steady ? meta.beat : 0, long); if (l.a !== undefined && l.score < 0.34) { a = Math.round(l.a * SR); b = align(x[0], a, Math.round(l.b * SR)); meta.fit = +l.score.toFixed(2) } else meta.loop = false }
      const gain = 10 ** ((-18 - lufs(x)) / 20)
      if (meta.loop === false) { meta.loopStart = 0; meta.loopEnd = +(long).toFixed(4) } else {
        const n = Math.round(0.35 * SR), tail = Math.min(n, b - a); // the last moment before the jump melts into what came before the start
        x = x.map((c) => { const y = c.slice(0, b); if (a > n) for (let i = 0; i < tail; i++) { const u = i / tail, k = b - tail + i, j = a - tail + i; y[k] = y[k] * Math.cos(u * Math.PI / 2) ** 2 + c[j] * Math.sin(u * Math.PI / 2) ** 2 } return y }); x = x.map((c) => { const y = new Float32Array(c.length + Math.round(KEEP * SR)); y.set(c); y.set(c.subarray(a, a + Math.round(KEEP * SR)), c.length); return y })
        meta.loop = true; meta.loopStart = +(a / SR + SEAM).toFixed(5); meta.loopEnd = +(b / SR + SEAM).toFixed(5)
      }
      let peak = 0; for (const c of x) for (let i = 0; i < c.length; i++) { c[i] *= gain; peak = Math.max(peak, Math.abs(c[i])) } if (peak > 0.97) for (const c of x) for (let i = 0; i < c.length; i++) { const v = c[i], m = Math.abs(v); if (m > 0.8) c[i] = Math.sign(v) * (0.8 + 0.17 * Math.tanh((m - 0.8) / 0.17)) }
      meta.b = encode(x, path.join(OUT, meta.f), 112, ['-reservoir', '0']); const src = snake(`music ${t.author ?? 'unknown'}`); meta.src = src; cat.sources[src] = { name: cat.sources[src]?.name ?? t.album ?? title, author: t.author ?? '', licence: t.licence ?? t.license ?? '', url: t.url ?? t.source ?? '' }; cat.assets[`music:${name}`] = meta; size += meta.b; count++
      console.log(`${name.padEnd(34)} ${long.toFixed(0).padStart(4)} s  ${meta.bpm ?? '  -'} bpm  ${meta.loop === false ? 'plays once' : `loop ${meta.loopStart.toFixed(1)}–${meta.loopEnd.toFixed(1)}${meta.fit !== undefined ? ` fit ${meta.fit}` : ''}`}  ${(meta.b / 1048576).toFixed(1)} MB`)
    } catch (e) { console.log(`music ${name}: ${String(e.message ?? e).split('\n')[0]}`) }
  }
  function lufs(x) { const y = x.map((c) => dsp.weigh(c, SR)), w = Math.round(0.4 * SR), v = []; for (let i = 0; i + w < y[0].length; i += w >> 1) { let s = 0; for (const c of y) for (let j = i; j < i + w; j += 2) s += c[j] * c[j] * 2; v.push(s / w) } const l = (s) => -0.691 + 10 * Math.log10(s + 1e-12), over = v.filter((s) => l(s) > -70), m = l(over.reduce((a, b) => a + b, 0) / over.length), top = over.filter((s) => l(s) > m - 10); return l(top.reduce((a, b) => a + b, 0) / top.length) }
  console.log(`music: ${count}, ${(size / 1048576).toFixed(1)} MB`)
}
