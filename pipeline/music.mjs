// Turns the collected tracks into library music: cuts long beginnings, closes the loop, evens out the level, and writes files that a game can decode in stretches.
// Called by pipeline/audio.mjs music [name…]. Reads .cache/src/music/INDEX.json: a list of { id, file, kind: 'track' | 'jingle', title, artist, licence, page, bpm, tempoSteady, loopStart, loopEnd, loopKind, moods, genre, energy, notes }.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const SR = 44100, KEEP = 0.5, LEVEL = -18
const decode = (f, filter) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-af', filter, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }), x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2), n = x.length >> 1, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = x[i * 2]; R[i] = x[i * 2 + 1] } return [L, R] }

/** What people call these moods, so that a search finds them. */
const WORDS = { heroic_adventure: 'hero quest fantasy rpg journey', epic_title: 'trailer menu theme grand', battle: 'fight combat war action', boss_battle: 'boss fight combat final', dungeon_tension: 'dungeon cave crypt tension dark suspense', stealth: 'sneak spy heist suspense', calm_exploration: 'explore overworld walk peaceful relaxing', village_cosy: 'town farm home cozy life sim', puzzle_casual: 'puzzle match casual cute light', magical_mysterious: 'magic mystery fairy fantasy wonder', defeat_sad: 'sad loss tragic funeral game over', medieval_tavern: 'tavern inn medieval feast folk', pirate: 'sea ship shanty sailor', desert_oriental: 'desert arabian egypt asia japan oriental', jungle_tribal: 'jungle island tropical africa tribal', winter: 'snow ice cold', horror: 'scary creepy haunted ghost', detective_noir: 'noir detective crime city night', lounge_bossa: 'lounge elevator shop cocktail', funk: 'groove party disco', hiphop_lofi: 'lofi chill beats study', synthwave_cyberpunk: 'synthwave retro 80s neon cyberpunk', techno_racing: 'racing race techno drive speed', scifi_action: 'scifi space mech military', rock_racing: 'rock guitar racing drive', chiptune_platformer: '8bit retro arcade platformer pixel', chiptune_battle: '8bit retro arcade battle pixel', happy_cartoon: 'happy funny cartoon kids cheerful', circus_silly: 'circus silly clown slapstick comedy', space_ambient: 'space ambient stars drone', meditation: 'calm meditation zen peaceful', western: 'western cowboy saloon frontier', sports_arcade: 'sport sports arcade party energetic', christmas: 'christmas holiday festive', emotional_piano: 'piano emotional story ending', victory_fanfare: 'victory win triumph fanfare' }
/** Which drums may join when the action rises. */
const DRUMS = [[/orchestral|world|folk|march|medieval/, 'war'], [/chiptune/, 'chip'], [/electronic|synthwave|drum|rock|funk|hip-hop|lo-fi|cartoon|lounge/, 'beat']]

/** How strongly something begins, 200 times a second. */
function onsets([l, r]) {
  const hop = SR / 200, n = Math.floor(l.length / hop), out = new Float32Array(n), cuts = [150, 400, 1200, 4000], lp = new Float64Array(4), k = cuts.map((c) => 1 - Math.exp(-2 * Math.PI * c / SR)), last = new Float64Array(5); let i = 0
  for (let f = 0; f < n; f++) { const e = new Float64Array(5), end = Math.floor((f + 1) * hop); for (; i < end; i++) { const v = (l[i] + r[i]) * 0.5; let prev = 0; for (let b = 0; b < 4; b++) { lp[b] += (v - lp[b]) * k[b]; const x = lp[b] - prev; prev = lp[b]; e[b] += x * x } e[4] += (v - prev) ** 2 } for (let b = 0; b < 5; b++) { const v = Math.log10(e[b] / hop + 1e-7); if (f) out[f] += Math.max(0, v - last[b]); last[b] = v } }
  return out
}
/** How far the beats that can be heard lie from the ones we count from `at`, in seconds. */
function drift(on, bpm, at) { const lag = 12000 / bpm, res = 1; let best = 0, top = -1; for (let p = -lag / 2; p < lag / 2; p += res) { let s = 0; for (let t = at * 200 + p; t < on.length - 1; t += lag) if (t >= 0) { const i = Math.floor(t), f = t - i; s += on[i] * (1 - f) + on[i + 1] * f } if (s > top) { top = s; best = p } } return best / 200 }
/** Nudges the end of a loop so that the waves on both sides of the jump lie on each other. */
function align([x], a, b, r) { const w = 8192; let best = 0, top = -Infinity; const like = (d) => { let s = 0, e = 1e-9; for (let i = -w; i < w; i += 5) { const q = x[b + d + i] ?? 0; s += (x[a + i] ?? 0) * q; e += q * q } return s / Math.sqrt(e) }; for (let d = -r; d <= r; d++) { const s = like(d); if (s > top) { top = s; best = d } } return like(0) > top * 0.98 ? b : b + best }
/** Keeps the peaks under the ceiling by turning down for a moment. */
function limit(ch, top) {
  const n = ch[0].length, w = Math.round(0.004 * SR), need = new Float32Array(n + w + 1).fill(1); for (let i = 0; i < n; i++) { const p = Math.max(Math.abs(ch[0][i]), Math.abs(ch[1][i])); if (p > top) need[i] = top / p }
  const back = 1 - Math.exp(-1 / (0.09 * SR)), q = []; let head = 0, g = 1, sum = w; const past = new Float32Array(w).fill(1)
  for (let i = 0; i < w; i++) { while (q.length > head && need[q.at(-1)] >= need[i]) q.pop(); q.push(i) }
  for (let i = 0; i < n; i++) { const j = i + w; while (q.length > head && need[q.at(-1)] >= need[j]) q.pop(); q.push(j); while (q[head] < i) head++; if (head > 4096) { q.splice(0, head); head = 0 } const low = need[q[head]]; g = low < g ? low : g + (1 - g) * back; if (g > low) g = low; sum += g - past[i % w]; past[i % w] = g; const k = sum / w; ch[0][i] *= k; ch[1][i] *= k }
}

export async function music(cat, { only, engine, encode, effect, lufs, OUT, TUNES, SEAM }) {
  const file = path.join(TUNES, 'INDEX.json'); if (!fs.existsSync(file)) { console.log('music: no .cache/src/music/INDEX.json yet; the composer (g.music({ style })) needs none'); return }
  const dsp = await engine('dsp', 'recipes'), list = JSON.parse(fs.readFileSync(file, 'utf8')); let size = 0, count = 0
  if (!only.length) for (const k of Object.keys(cat.assets)) if (k.startsWith('music:')) { fs.rmSync(path.join(OUT, cat.assets[k].f), { force: true }); delete cat.assets[k] }
  for (const t of list) {
    const jingle = t.kind === 'jingle', name = jingle ? `${t.id}_16bit` : t.id, src = `music_${t.artist.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').slice(0, 40)}`; if (only.length && !only.includes(name)) continue
    cat.sources[src] = { name: t.artist === 'Beatscribe' ? 'Jingles' : cat.sources[src] && cat.sources[src].name !== t.title ? 'Music' : t.title, author: t.artist, licence: t.licence, url: t.page }
    try {
      if (jingle) { const m = effect(name, { file: path.join(TUNES, t.file), pack: src, tags: ['16bit', 'retro', 'console', ...t.moods.flatMap((x) => (WORDS[x] ?? '').split(' '))] }, 0, t.seconds, { vol: 0.36, max: 7 }); cat.assets[`sfx:${name}`] = m; size += m.b; count++; continue }
      const notes = t.notes ?? '', whole = t.loopKind === 'seamless_file', restart = t.loopKind === 'restart', loose = /0\.3-1 s|1-2 s/.test(notes), said = /exactly (\d+) beats at ([\d.]+) BPM/.exec(notes), x = decode(path.join(TUNES, t.file), `highpass=f=24${/whine/.test(notes) ? ',lowpass=f=15000' : ''}`), n = x[0].length
      // both sides as loud as each other
      const side = x.map((c) => { let s = 1e-9; for (let i = 0; i < n; i += 3) s += c[i] * c[i]; return Math.sqrt(s) }), tilt = Math.sqrt(side[1] / side[0]); if (Math.abs(20 * Math.log10(tilt)) > 0.6) for (let i = 0; i < n; i++) { x[0][i] *= tilt; x[1][i] /= tilt }
      const a = whole ? 0 : Math.round(t.loopStart * SR); let b = whole ? n : Math.min(n - 64, Math.round(t.loopEnd * SR)); if (!whole && !restart && !loose) b = align(x, a, b, 220)
      // a loop is a whole number of beats, which says exactly how fast it is
      const long = (b - a) / SR, meta = { f: `musics/${name}.mp3`, t: 'mp3' }; let bpm = said ? +said[2] : t.tempoSteady ? t.bpm : 0, off = 0
      if (bpm) { const beats = Math.round(long * bpm / 60), exact = beats * 60 / long; if (Math.abs(exact / bpm - 1) < 0.006) bpm = exact; off = drift(onsets(x.map((c) => c.subarray(a, b))), bpm, 0) }
      // a long beginning is left out, and the file starts on the bar the loop starts on
      const from = a / SR > 16 && b / SR > 100 ? a - Math.round(0.03 * SR) : 0, ring = loose ? Math.round(1.8 * SR) : 0, tail = Math.max(ring, Math.round(SEAM * SR)), pre = Math.min(a, Math.round((/1-2 s/.test(notes) ? 0.9 : loose ? 0.25 : 0.035) * SR)), y = x.map(() => new Float32Array(b - from + tail + Math.round(KEEP * SR)))
      const echo = ring ? dsp.run(dsp.reverberate(x.map((c) => { const z = c.slice(b - Math.round(0.9 * SR), b); for (let i = 0; i < z.length; i++) z[i] *= Math.min(1, i / (0.4 * SR)) * Math.min(1, (z.length - i) / 200); return z }), SR, 1.9, 1.3, 1, 0.45, 0)) : null, skip = Math.round(0.9 * SR)
      let loud = 1; if (echo) { const rms = (c, i, k) => { let s = 1e-9; for (let j = i; j < i + k; j++) s += (c[j] ?? 0) ** 2; return Math.sqrt(s / k) }, k = Math.round(0.25 * SR); loud = 0.36 * (rms(x[0], b - k * 2, k * 2) + rms(x[1], b - k * 2, k * 2)) / (rms(echo[0], skip, k) + rms(echo[1], skip, k)) }
      y.forEach((o, c) => {
        o.set(x[c].subarray(from, b)); const end = b - from, again = x[c].subarray(a, a + o.length - end); o.set(again, end)
        for (let i = 0; i < pre; i++) { const u = i / pre; o[end - pre + i] = o[end - pre + i] * Math.cos(u * Math.PI / 2) + x[c][a - pre + i] * Math.sin(u * Math.PI / 2) } // what leads into the start leads into the jump
        if (echo) for (let i = 0; i < ring; i++) o[end + i] += (echo[c][skip + i] ?? 0) * loud * Math.min(1, (ring - i) / (0.3 * SR)) // and the end rings on over it
        if (from) for (let i = 0; i < 1300; i++) o[i] *= i / 1300
      })
      const gain = 10 ** ((LEVEL - lufs(x, a, b)) / 20); for (const c of y) for (let i = 0; i < c.length; i++) c[i] *= gain; limit(y, 0.88)
      Object.assign(meta, { dur: +((b - from) / SR).toFixed(2), loop: true, loopStart: +((a - from + tail) / SR).toFixed(5), loopEnd: +((b - from + tail) / SR).toFixed(5), cut: 1 })
      if (bpm) { const bar = 240 / bpm, first = (a - from) / SR + (restart ? off : 0); meta.bpm = +bpm.toFixed(3); meta.beat = +((first % bar + bar) % bar).toFixed(3); if (/6\/8|waltz/i.test(notes + t.title)) meta.meter = 3; else { const d = DRUMS.find(([re]) => re.test(t.genre)); if (d) meta.drums = d[1] } }
      meta.b = encode(y, path.join(OUT, meta.f), y[0].length / SR > 92 ? 96 : 112, ['-reservoir', '0'])
      const about = notes.replace(/\s*(The music repeats|Jump lands|No exact repeat|Through-composed|Written by its author|Decoded peaks|One stereo side|Quiet master|Has a DC|Faint 15|Courtesy|Mastered loud|The loop covers)[\s\S]*$/, '').replace(/\.$/, '')
      Object.assign(meta, { title: t.title, mood: `${t.moods.map((m) => m.replace(/_/g, ' ')).join(', ')}, energy ${t.energy} of 5`, genre: `${t.genre}${about ? `: ${about}` : ''}`, tags: [...new Set([...t.moods.flatMap((m) => (WORDS[m] ?? '').split(' ')), ['', 'calm quiet soft', 'calm relaxed', 'steady', 'driving strong', 'intense fast'][t.energy]])].join(' '), src })
      cat.assets[`music:${name}`] = meta; size += meta.b; count++
      console.log(`${name.padEnd(24)} ${String(Math.round(t.seconds)).padStart(4)} → ${String(Math.round(y[0].length / SR)).padStart(3)} s  loop ${meta.loopStart.toFixed(1).padStart(5)}–${meta.loopEnd.toFixed(1).padStart(5)} ${t.loopKind.padEnd(13)} ${bpm ? `${bpm.toFixed(2)} bpm (${t.bpm}) beat ${meta.beat.toFixed(2)} heard ${(off * 1000).toFixed(0)} ms` : 'no beat'}  gain ${(20 * Math.log10(gain)).toFixed(1)}  ${(meta.b / 1048576).toFixed(2)} MB`)
    } catch (e) { console.log(`music ${name}: ${String(e.message ?? e).split('\n')[0]}`) }
  }
  console.log(`music: ${count}, ${(size / 1048576).toFixed(1)} MB`)
}
