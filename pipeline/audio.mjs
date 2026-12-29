// The sound library: turns raw recordings into trimmed, levelled MP3 files with a catalogue.
//   node pipeline/audio.mjs sfx [name…] | ambience [name…] | music [name…] | needs | all
// Reads .cache/src/sfx and .cache/src/music, writes assets/sfxs, assets/ambiences, assets/musics, assets/catalog/audio.json and engine/needs/audio.json.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'
import { CARE, CATEGORY, DROP, EXTRA, LEVELS, NAMES, PLACES, STEPS } from './sounds.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), RAW = path.join(ROOT, '.cache/src/sfx'), TUNES = path.join(ROOT, '.cache/src/music'), OUT = path.join(ROOT, 'assets'), CAT = path.join(OUT, 'catalog/audio.json'), TMP = path.join(ROOT, '.cache/audio'), SR = 44100
const decode = (f, ch = 1, filter, from, long) => { const b = execFileSync('ffmpeg', ['-v', 'quiet', ...(from ? ['-ss', String(from)] : []), ...(long ? ['-t', String(long)] : []), '-i', f, ...(filter ? ['-af', filter] : []), '-ac', String(ch), '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }), x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2), out = Array.from({ length: ch }, () => new Float32Array(x.length / ch)); for (let i = 0; i < out[0].length; i++) for (let c = 0; c < ch; c++) out[c][i] = x[i * ch + c]; return out }
export function encode(ch, file, kbps, extra = []) {
  const n = ch[0].length, x = new Float32Array(n * ch.length); for (let i = 0; i < n; i++) for (let c = 0; c < ch.length; c++) x[i * ch.length + c] = ch[c][i]
  fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(path.dirname(file), { recursive: true }); const raw = path.join(TMP, `${process.pid}.f32`); fs.writeFileSync(raw, Buffer.from(x.buffer))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', String(ch.length), '-i', raw, '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', ...extra, file]); fs.unlinkSync(raw); return fs.statSync(file).size
}
let dsp
/** What the engine works out in slices beside a game, in one go. */
const polish = (...a) => dsp.run(dsp.polish(...a)), loudness = (...a) => dsp.run(dsp.loudness(...a)), weigh = (...a) => dsp.run(dsp.weigh(...a))
export async function engine(...parts) { fs.mkdirSync(TMP, { recursive: true }); const f = path.join(TMP, parts.join('-') + '.mjs'); await build({ stdin: { contents: parts.map((p) => `export * from './${p}'`).join('\n'), resolveDir: path.join(ROOT, 'engine/audio'), loader: 'ts' }, bundle: true, format: 'esm', outfile: f, logLevel: 'error' }); return import(f + '?' + Date.now()) }

// ---- shaping ----
/** Loudness of short frames, in dB. */
function frames(x, sec = 0.02) { const n = Math.round(sec * SR), out = new Float32Array(Math.floor(x.length / n)); for (let i = 0; i < out.length; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j++) s += x[j] * x[j]; out[i] = 10 * Math.log10(s / n + 1e-10) } return out }
const sorted = (a) => Float32Array.from(a).sort(), at = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))]
/** The calmest stretch, so that nothing in it gives the loop away. */
function calm(x, seconds) {
  const f = frames(x, 0.1), w = Math.round(seconds * 10), avg = (a, b) => { let s = 0; for (let i = Math.round(a); i < Math.round(b); i++) s += f[i]; return s / (Math.round(b) - Math.round(a)) }; if (f.length <= w + 4) return 0
  let best = 0, score = Infinity; for (let i = 1; i + w < f.length - 1; i += 4) { const s = sorted(f.subarray(i, i + w)), v = (at(s, 0.995) - at(s, 0.5)) * 1.2 + (at(s, 0.5) - at(s, 0.05)) + Math.abs(avg(i, i + w / 4) - avg(i + w * 0.75, i + w)) * 1.5; if (v < score) { score = v; best = i } } return best * Math.round(0.1 * SR)
}
const trim = (ch, db = -46) => { let p = 0; for (const x of ch) for (const v of x) p = Math.max(p, Math.abs(v)); const t = p * 10 ** (db / 20), n = ch[0].length; let a = 0, b = n - 1; while (a < n && ch.every((x) => Math.abs(x[a]) < t)) a++; while (b > a && ch.every((x) => Math.abs(x[b]) < t * 0.7)) b--; a = Math.max(0, a - 40); return ch.map((x) => x.slice(a, Math.min(n, b + 400))) }
const fade = (ch, sec) => { const n = ch[0].length, f = Math.min(n, Math.round(sec * SR)); for (const x of ch) for (let i = 0; i < f; i++) x[n - 1 - i] *= Math.sin(i / f * Math.PI / 2) ** 2; return ch }
const level = (vol) => -10 + 20 * Math.log10(vol)
/** A recorded gunshot is all peak: brings up what follows it and puts a body under it. */
function fatten(x, name, recipe) {
  let p = 0, e = 0; for (const v of x[0]) p = Math.max(p, Math.abs(v)); const k = Math.exp(-1 / (0.04 * SR)); for (let i = 0; i < x[0].length; i++) { e = Math.max(Math.abs(x[0][i]), e * k, p * 0.004); x[0][i] *= (e / p) ** -0.34 }
  const s = polish(dsp.run(dsp.cook(dsp.RECIPES[recipe], SR, name.length + +(/\d+$/.exec(name)?.[0] ?? 1) * 11)), SR, loudness(x, SR) - 3), n = Math.max(x[0].length, s[0].length), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[0][i] ?? 0) + ((s[0][i] ?? 0) + ((s[1] ?? s[0])[i] ?? 0)) * 0.5; return [y]
}
/** Loudness of a whole piece as broadcasters measure it. */
const lufs = (x, a = 0, b = x[0].length) => { const y = x.map((c) => weigh(c.subarray(a, b), SR)), w = Math.round(0.4 * SR), v = []; for (let i = 0; i + w <= y[0].length; i += w >> 2) { let s = 0; for (const c of y) for (let j = i; j < i + w; j += 2) s += c[j] * c[j] * 2; v.push(s / w) } const l = (s) => -0.691 + 10 * Math.log10(s + 1e-12), mean = (a) => l(a.reduce((p, q) => p + q, 0) / Math.max(1, a.length)), loud = v.filter((s) => l(s) > -70), m = mean(loud); return mean(loud.filter((s) => l(s) > m - 10)) }
const wordsOf = (name, tags = []) => [...new Set([...name.replace(/_\d+$/, '').split('_'), ...tags])].filter((t) => !['loop', 'ambience', 'synthetic', 'stylised'].includes(t) || name.includes(t)).join(' ')
function effect(name, it, from, to, o) {
  const long = Math.min(to - from, o.max + 0.4), hum = /thunder|explosion|boom|bass|cinematic|shot|engine|giant/.test(name) ? 32 : 70
  let x = trim(decode(path.resolve(RAW, it.file), 1, `highpass=f=${o.hp ?? hum}`, from, long), o.fat ? -60 : -46); if (o.fat) x = fatten(x, name, o.fat)
  if (x[0].length > o.max * SR || to - from > long) { x = x.map((c) => c.slice(0, Math.round(o.max * SR))); fade(x, Math.min(0.8, o.max * 0.3)) }
  x = polish(x, SR, level(o.vol)); const long2 = x[0].length / SR; if (long2 < 0.09) x = x.map((c) => { const y = new Float32Array(Math.round(0.09 * SR)); y.set(c); return y }) // an MP3 of a few samples comes out empty
  const f = `sfxs/${name}.mp3`, b = encode(x, path.join(OUT, f), 64); return { f, t: 'mp3', b, dur: +long2.toFixed(3), tags: wordsOf(name, it.tags), src: it.pack }
}
/** Loops are written with their beginning repeated after their end, so that they hold together however much silence a browser puts in front. */
export const SEAM = 0.06
export const repeatHead = (ch, n) => ch.map((x) => { const y = new Float32Array(x.length + n); y.set(x); y.set(x.subarray(0, n), x.length); return y })
function round(kind, name, it, o) {
  const place = kind === 'ambience', ch = place && it.channels > 1 ? 2 : 1, a = it.seamless ? 0 : it.loopStart ?? 0, b = it.seamless ? it.seconds : it.loopEnd ?? it.seconds, file = path.join(RAW, it.file); let x
  const whole = it.seamless && it.seconds <= o.max * 1.4
  if (whole) x = decode(file, ch, `highpass=f=${o.hp ?? 32}`).map((c) => dsp.seamless(c, SR, 0.012)) // they say they join, and nearly do
  else { const all = decode(file, ch, `highpass=f=${o.hp ?? 45}${o.hp > 400 ? `,highpass=f=${o.hp}` : ''}`, Math.max(0, a - 0.05), o.exact ? b - a : Math.min(b - a + 3, it.seconds - a)), fold = Math.min(2, o.max * 0.2, all[0].length / SR * 0.2), need = Math.min(all[0].length / SR, o.max + fold), s = calm(all[0], need); if (o.mix) { const it2 = JSON.parse(fs.readFileSync(path.join(RAW, 'INDEX.json'), 'utf8')).find((q) => q.family === o.mix[0] && q.pick), more = decode(path.join(RAW, it2.file), ch, 'highpass=f=60', it2.loopStart ?? 0).map((c) => dsp.seamless(c, SR, 1.2)), k = 10 ** ((loudness(all, SR) - loudness(more, SR)) / 20) * o.mix[1]; all.forEach((c, i) => { for (let j = 0; j < c.length; j++) c[j] += more[i][j % more[i].length] * k }) }
    x = all.map((c) => dsp.seamless(c.slice(s, s + Math.round(need * SR)), SR, fold)) }
  x = polish(x, SR, level(o.vol), true); const long = x[0].length / SR
  if (place) { let p = 0; for (const c of x) for (const v of c) p = Math.max(p, Math.abs(v)); const g = Math.min(10 ** (Math.max(-16, Math.min(5, -31 - lufs(x))) / 20), 0.9 / p); for (const c of x) for (let i = 0; i < c.length; i++) c[i] *= g } // a bed is as loud as it is on the whole
  x = repeatHead(x, Math.min(x[0].length, Math.round(0.14 * SR)))
  const f = `${kind}s/${name}.mp3`, bytes = encode(x, path.join(OUT, f), ch > 1 ? 80 : 56); return { f, t: 'mp3', b: bytes, dur: +long.toFixed(3), loop: true, loopStart: SEAM, loopEnd: +(SEAM + long).toFixed(5), tags: wordsOf(name, it.tags), src: it.pack }
}
const rename = (f) => { for (const [re, to] of NAMES) if (re.test(f)) return f.replace(re, to); return f }
const care = (it, name) => { const [, vol, max] = LEVELS.find(([re]) => re.test(name)) ?? [0, ...CATEGORY[it.category] ?? [0.3, 3]]; return { vol, max, ...CARE[it.family] } }
/** What to make: [kind, name, index entry, from, to]. */
function plan() {
  const index = JSON.parse(fs.readFileSync(path.join(RAW, 'INDEX.json'), 'utf8')).filter((x) => x.pick && !DROP.has(x.family)), out = [], count = {}, taken = new Set(), next = (n) => `${n}_${count[n] = (count[n] ?? 0) + 1}`
  const takes = (it, n) => { const o = care(it, rename(it.family)), t = (it.takes ?? []).filter(([a, b]) => b - a > 0.05), loud = Math.max(...t.map((x) => x[2])); return t.filter(([, , l]) => l > loud - 9).sort((a, b) => (b[2] + Math.min(1.5, b[1] - b[0])) - (a[2] + Math.min(1.5, a[1] - a[0]))).slice(0, n).map(([a, b]) => [Math.max(0, a - 0.01), Math.min(it.seconds, b + 0.08, a + o.max + 0.4)]) }
  // steps: several of one recording, so that they belong together
  for (const [ground, families] of Object.entries(STEPS)) for (const f of families) { const of = index.filter((x) => x.family === f && !x.loop), single = of.filter((x) => !(x.takes?.length > 2)); of.sort((a, b) => (b.takes?.length ?? 0) - (a.takes?.length ?? 0)); const list = single.length >= 3 ? single.slice(0, 5).map((it) => [it, ...(it.trim ?? it.takes?.[0] ?? [0, it.seconds])]) : of[0]?.takes?.length >= 3 ? takes(of[0], 5).map((t) => [of[0], ...t]) : families.at(-1) === f ? single.map((it) => [it, ...(it.trim ?? it.takes?.[0] ?? [0, it.seconds])]) : []; if (!list.length) continue; for (const [it, a, b] of list) out.push(['sfx', next(`footstep_${ground}`), it, a, b]); break }
  for (const it of index.filter((x) => x.category === 'footsteps')) taken.add(it.file)
  for (const it of index) {
    if (it.loop) { if (it.category === 'ambience') { let n = it.family.replace(/^ambience_|^stylised_/, '').replace(/_(loop|ambience)$/g, '').replace(/_loop$/, ''); n = PLACES[n] ?? n; count['@' + n] = (count['@' + n] ?? 0) + 1; out.push(['ambience', count['@' + n] > 1 ? `${n}_${count['@' + n]}` : n, it]) } else out.push(['loop', rename(it.family), it]); continue }
    if (taken.has(it.file)) continue
    const family = rename(it.family), many = takes(it, CARE[it.family]?.most ?? (it.category === 'retro' ? 2 : 3)); if (many.length > 1 && it.seconds > 2.5) for (const [a, b] of many) out.push(['sfx', next(family), it, a, b]); else { const [a, b] = it.trim ?? [0, it.seconds]; out.push(['sfx', next(family), it, a, b]) }
  }
  // at most six of a kind, and no number when there is only one
  const loops = {}; return out.filter(([k, n]) => k !== 'sfx' || +/\d+$/.exec(n)[0] <= 6).map(([k, n, ...r]) => { if (k === 'loop') { loops[n] = (loops[n] ?? 0) + 1; return ['sfx', loops[n] > 1 ? `${n}_${loops[n]}` : n, ...r] } const base = n.replace(/_\d+$/, ''); return [k, k === 'sfx' && count[base] === 1 ? base : n, ...r] })
}

// ---- what the build packs for a word in the game's code ----
const GROUPS = { // words that games use for more than one sound: action names, weapons
  attack: ['sword_swing', 'hit_punch', 'sword_clash'], heavy: ['whoosh_heavy', 'impact_heavy_hard'], block: ['sword_hit_shield'], roll: ['whoosh_light'], fire: ['fire_loop'], shoot: ['shot_pistol', 'gun_empty', 'shell_casing_drop'], throw: ['swoosh', 'thud_desk'], drift: ['tyre_skid', 'tyre_skid_loop'], skid: ['tyre_skid', 'tyre_skid_loop'], kart: ['tyre_skid', 'tyre_skid_loop', 'metal_drop'], car: ['tyre_skid', 'tyre_skid_loop', 'car_horn', 'metal_drop'], racer: ['tyre_skid', 'tyre_skid_loop', 'metal_drop'], truck: ['tyre_skid', 'tyre_skid_loop', 'car_horn', 'metal_drop'], honk: ['car_horn'], bow: ['bow_draw', 'bow_shoot', 'arrow_hit'],
  crossbow: ['bow_shoot', 'arrow_hit'], launcher: ['rocket_small_launch'], flame: ['flamethrower'], melee: ['swoosh', 'hit_punch'], pistol: ['shot_pistol', 'gun_empty', 'gun_reload', 'shell_casing_drop'], rifle: ['shot_rifle', 'gun_empty', 'rifle_mag_insert', 'rifle_bolt_release'], shotgun: ['shot_shotgun', 'gun_empty', 'shotgun_pump', 'shotgun_shell_insert'], sniper: ['shot_sniper', 'gun_empty', 'bolt_rifle_cycle'], smg: ['shot_smg', 'gun_empty', 'smg_mag_eject'], revolver: ['shot_revolver', 'gun_empty', 'revolver_cylinder_spin'],
}
/** What one walks on in each place. */
const GROUND = { meadow: 'grass', forest: 'grass', pinewood: 'grass', autumn: 'leaves', jungle: 'leaves', cherry: 'grass', farmland: 'dirt', savanna: 'dirt', mushroom: 'grass', swamp: 'mud', desert: 'sand', beach: 'sand', island: 'sand', canyon: 'gravel', volcano: 'gravel', alien: 'gravel', moon: 'sand', graveyard: 'dirt', wasteland: 'gravel', crystal: 'stone', snow: 'snow', tundra: 'snow', dungeon: 'stone', castle: 'stone', crypt: 'stone', cave: 'stone', temple: 'stone', sewer: 'water', mine: 'gravel', house: 'wood', tavern: 'wood', village: 'dirt', scifi: 'metal', station: 'metal', lab: 'metal', spaceship: 'metal', city: 'stone', office: 'carpet' }
export async function needs() {
  const { ALSO, LIBRARY, PLACE_LIKE, STYLES } = await engine('names', 'styles'), read = (f) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).assets : {}, cat = read(CAT), band = read(path.join(OUT, 'catalog/band.json')), words = {}
  const names = Object.keys(cat).filter((k) => k.startsWith('sfx:')).map((k) => k.slice(4)), family = (n) => names.includes(n) ? [n] : names.filter((x) => x.startsWith(n + '_') && /^\d+$/.test(x.slice(n.length + 1))), put = (w, keys) => { if (keys.length) words[w] = [...new Set([...words[w] ?? [], ...keys])] }, sfx = (l) => l.map((n) => 'sfx:' + n)
  const all = []; for (const n of new Set(names.map((x) => x.replace(/_\d+$/, '')))) if (!names.includes(n)) all.push(n)
  // of a big family a few takes will do; the game can still ask for all with assets: ['shot_pistol_*']
  const few = (l) => { let s = 0; return l.filter((n, i) => (s += cat['sfx:' + n].b) < 45000 || !i) }
  const lib = (n) => { const own = family(n); if (own.length) return few(own); for (const l of LIBRARY[n] ?? []) { const f = family(l); if (f.length) return few(f) } return [] }
  for (const n of all) put(n, sfx(few(family(n))))
  for (const n of Object.keys(LIBRARY)) if (!names.includes(n)) put(n, sfx(lib(n)))
  for (const [w, n] of Object.entries(ALSO)) if (!/^ui_|^tick|^beep/.test(n) && !names.includes(w)) put(w, sfx(lib(n)))
  for (const [w, l] of Object.entries(GROUPS)) put(w, sfx(l.flatMap((n) => few(family(n)))))
  // a place brings the footsteps of its ground; a borrowed one by its name
  for (const [w, s] of Object.entries(GROUND)) if (!cat['ambience:' + w]) put(w, sfx(family('footstep_' + s)))
  // what one can stand beside is also played as a sound: g.sfx('campfire', { at: torch, loop: true })
  for (const w of ['campfire', 'fireplace', 'waterfall', 'fountain', 'river', 'ocean', 'lava', 'crowd', 'market', 'tavern', 'fan']) if (cat['ambience:' + w]) put(w, ['ambience:' + w])
  for (const [w, l] of Object.entries({ rain: ['ambience:rain_light'], storm: ['ambience:rain_heavy', 'sfx:thunder', 'sfx:thunder_1'], blizzard: ['ambience:blizzard'] })) put(w, l.filter((k) => cat[k]))
  for (const [w, p] of Object.entries(PLACE_LIKE)) if (cat['ambience:' + p]) put(w, ['ambience:' + p])
  // an effect brings its sound: g.fx('slash') is heard as 'hit'
  const fx = path.join(ROOT, 'engine/fx/presets.ts'); if (fs.existsSync(fx)) for (const [, body] of fs.readFileSync(fx, 'utf8').matchAll(/^  (\w+: \{[\s\S]*?)(?=^  \w+: \{|^\})/gm)) { const w = /^\w+/.exec(body)[0], n = /\bsfx: '(\w+)'/.exec(body)?.[1]; if (n && !/^(beep|blip|pop)$/.test(n)) put(w, sfx(lib(n).length ? lib(n) : lib(ALSO[n] ?? n))) }
  const players = (s) => [...new Set(STYLES[s].parts.flatMap((p) => p.inst))].map((i) => `data:band_${i}`).filter((k) => band[k])
  for (const s of Object.keys(STYLES)) put(s, players(s))
  for (const k of Object.keys(band)) for (const by of [':styles', '.note']) words[`${by}+${k.slice('data:band_'.length)}`] = [k] // a game that writes arrangements of its own, or plays single notes, brings whoever plays in them
  const old = path.join(ROOT, 'engine/needs/audio.json'); fs.mkdirSync(path.dirname(old), { recursive: true }); fs.writeFileSync(old, JSON.stringify({ always: ALWAYS.filter((k) => cat[k]), words: Object.fromEntries(Object.entries(words).sort(([a], [b]) => a < b ? -1 : 1)) }) + '\n')
  console.log(Object.keys(words).length, 'words')
}
const ALWAYS = ['sfx:win_fanfare', 'sfx:jingle_game_over_1']

async function main([what = 'all', ...only]) {
  dsp = await engine('dsp', 'recipes'); const cat = fs.existsSync(CAT) ? JSON.parse(fs.readFileSync(CAT, 'utf8')) : { sources: {}, assets: {} }, wanted = (n) => !only.length || only.some((x) => n === x || n.replace(/_\d+$/, '') === x)
  const save = () => { for (const [w, s] of Object.entries(GROUND)) { const m = cat.assets['ambience:' + w], l = Object.keys(cat.assets).filter((k) => k.startsWith(`sfx:footstep_${s}_`)); if (m && l.length) m.needs = l } fs.mkdirSync(path.dirname(CAT), { recursive: true }); const used = new Set(Object.values(cat.assets).map((m) => m.src)); cat.sources = Object.fromEntries(Object.entries(cat.sources).filter(([k]) => used.has(k))); cat.assets = Object.fromEntries(Object.entries(cat.assets).sort(([a], [b]) => a < b ? -1 : 1)); fs.writeFileSync(CAT, JSON.stringify(cat, null, 1) + '\n') }
  if (what === 'sfx' || what === 'all') {
    const list = plan(), size = { sfx: 0, ambience: 0 }, n = { sfx: 0, ambience: 0 }
    for (const p of JSON.parse(fs.readFileSync(path.join(RAW, 'MANIFEST.json'), 'utf8'))) cat.sources[p.id] = { name: p.name, author: p.author ?? AUTHORS[p.id] ?? '', licence: p.licence, url: p.page }
    if (!only.length) for (const k of Object.keys(cat.assets)) if (/^(sfx|ambience):/.test(k)) { fs.rmSync(path.join(OUT, cat.assets[k].f), { force: true }); delete cat.assets[k] }
    for (const [kind, name, it, a, b] of list) if (wanted(name)) try { const o = care(it, name), m = it.loop ? round(kind, name, it, { ...o, max: Math.min(24, Math.max(o.max, kind === 'ambience' ? 24 : 8)) }) : effect(name, it, a, b, o); cat.assets[`${kind}:${name}`] = m; size[kind] += m.b; n[kind]++; if (only.length) console.log(kind, name, m.dur, 's', Math.round(m.b / 1024), 'KB', it.file) } catch (e) { console.log(`${kind} ${name}: ${String(e.message ?? e).split('\n')[0]}`) }
    for (const e of EXTRA) if (wanted(e.name)) {
      const kind = e.kind ?? 'ambience', dir = path.join(RAW, path.dirname(e.file)), f = fs.readdirSync(dir).find((x) => x.startsWith(path.basename(e.file))), it = { file: path.join(path.dirname(e.file), f ?? ''), pack: path.dirname(e.file), tags: e.tags.split(' ') }, o = { vol: e.vol ?? 0.16, max: e.seconds, hp: e.hp, mix: e.mix }
      if (!f) { console.log(`${kind} ${e.name}: ${e.file} is missing`); continue }
      const m = kind === 'sfx' && !e.loop ? effect(e.name, it, e.from, e.from + e.seconds, o) : round(kind, e.name, { ...it, channels: kind === 'sfx' ? 1 : 2, seconds: e.from + e.seconds + 6, loopStart: e.from, loopEnd: e.from + e.seconds + (kind === 'sfx' ? 0 : 3) }, { ...o, max: kind === 'sfx' ? e.seconds * 0.8 : e.seconds - 2, exact: kind === 'sfx' }); cat.assets[`${kind}:${e.name}`] = m; size[kind] += m.b; n[kind]++; if (only.length) console.log(kind, e.name, m.dur, 's', Math.round(m.b / 1024), 'KB')
    }
    console.log(`${n.sfx} effects ${(size.sfx / 1048576).toFixed(1)} MB, ${n.ambience} ambiences ${(size.ambience / 1048576).toFixed(1)} MB`); save()
  }
  if (what === 'music' || what === 'all') { const { music } = await import('./music.mjs'); await music(cat, { only, engine, encode, effect, lufs, OUT, TUNES, SEAM }); save() }
  await needs()
}
const AUTHORS = { 'radio-aporee-ambience': 'Felix Blume, Frank Schulte, John Grzinich, Rory Smith, Maciej Janasik and others', 'freesound-fsd50k-cc0': 'many recordists on Freesound', 'freesound-cc0-previews': 'Qvantor, GiocoSound, Ali_6868, tonsil5, Breviceps, qubodup, Yoyodaman234, Volonda and others', 'designers-choice': 'Nicholas A. Judy' }
if (process.argv[2] === 'plan') { for (const [k, n, it, a, b] of plan()) console.log(k, n, it.family, a !== undefined ? (b - a).toFixed(2) : '', it.file); process.exit() }
if (import.meta.main) await main(process.argv.slice(2))
