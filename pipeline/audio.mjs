// The sound library: turns raw recordings into trimmed, levelled MP3 files with a catalogue.
//   node pipeline/audio.mjs sfx [name…] | ambience [name…] | music [name…] | needs | all
// Reads .cache/src/sfx and .cache/src/music, writes assets/sfxs, assets/ambiences, assets/musics, assets/catalog/audio.json and engine/needs/audio.json.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'
import { AMBIENCES, SFX } from './sounds.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), RAW = path.join(ROOT, '.cache/src/sfx'), TUNES = path.join(ROOT, '.cache/src/music'), OUT = path.join(ROOT, 'assets'), CAT = path.join(OUT, 'catalog/audio.json'), TMP = path.join(ROOT, '.cache/audio'), SR = 44100
const SOURCES = {
  wyzowl: { name: 'Wyzowl SFX Kit', author: 'Wyzowl', licence: 'CC0', url: 'https://www.wyzowl.com' }, superpowers: { name: 'Superpowers asset packs', author: 'Pixel-boy and Sparklin Labs', licence: 'CC0', url: 'https://github.com/sparklinlabs/superpowers-asset-packs' }, loocnguyn: { name: 'Game Sounds', author: 'loocnguyn', licence: 'CC0', url: 'https://github.com/loocnguyn' }, subsoap: { name: 'Chip Sounds', author: 'Subsoap', licence: 'CC0', url: 'https://github.com/subsoap/chip-sounds' }, junkala: { name: '512 Sound Effects (8-bit style)', author: 'Juhani Junkala', licence: 'CC0', url: 'https://opengameart.org/content/512-sound-effects-8-bit-style' },
  pimoroni: { name: 'fx-sounds', author: 'Pimoroni', licence: 'CC0', url: 'https://github.com/pimoroni' }, stillnorth: { name: 'Free Firearm Sound Library', author: 'Still North Media', licence: 'CC0', url: 'https://opengameart.org/content/the-free-firearm-sound-library' }, nps: { name: 'Natural sounds of the parks', author: 'US National Park Service', licence: 'Public domain', url: 'https://www.nps.gov/subjects/sound/gallery.htm' }, aporee: { name: 'Radio Aporee sound maps', author: 'Felix Blume, Frank Schulte, John Grzinich, Rory Smith, Maciej Janasik, Andreas Usenbenz, Bojan Marusic, Mike Blow, Carlo Patrao, Steven Rowell, TonyW and others', licence: 'Public Domain Mark 1.0', url: 'https://aporee.org/maps/' },
}
const PACK = { wyz: ['wyzowl-sfx-kit', 'wyzowl'], sup: ['superpowers-sfx', 'superpowers'], loo: ['loocnguyn-game-sounds', 'loocnguyn'], sub: ['subsoap-chip-sounds', 'subsoap'], jun: ['junkala-512-retro', 'junkala'], pim: ['pimoroni-fx-sounds', 'pimoroni'], gun: ['still-north-firearms/Prepared SFX Library', 'stillnorth'], hand: ['still-north-firearms/Handling (from Raw Master Tracks)', 'stillnorth'], nps: ['nps-', 'nps'], apo: ['radio-aporee-ambience', 'aporee'] }
let files
function find(id) {
  files ??= fs.readdirSync(RAW, { recursive: true }).filter((f) => /\.(wav|ogg|mp3|flac)$/i.test(f) && !f.includes('.git/')).sort()
  const [k, ...r] = id.split(':'), want = r.join(':'), [dir, src] = PACK[k], base = (f) => path.basename(f).replace(/\.\w+$/, ''), own = files.filter((f) => f.startsWith(dir))
  const f = k === 'sup' ? own.find((f) => f.includes('/' + want.split('/')[0] + '/') && base(f) === want.split('/')[1]) : k === 'nps' || k === 'apo' ? own.find((f) => f.toLowerCase().includes(want.toLowerCase())) : own.find((f) => base(f) === want)
  if (!f) throw new Error(`${id}: no such file under ${dir}`); return [path.join(RAW, f), src]
}
const decode = (f, ch = 1, filter) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, ...(filter ? ['-af', filter] : []), '-ac', String(ch), '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }), x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2), out = Array.from({ length: ch }, () => new Float32Array(x.length / ch)); for (let i = 0; i < out[0].length; i++) for (let c = 0; c < ch; c++) out[c][i] = x[i * ch + c]; return out }
export function encode(ch, file, kbps, extra = []) {
  const n = ch[0].length, x = new Float32Array(n * ch.length); for (let i = 0; i < n; i++) for (let c = 0; c < ch.length; c++) x[i * ch.length + c] = ch[c][i]
  fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(path.dirname(file), { recursive: true }); const raw = path.join(TMP, `${process.pid}.f32`); fs.writeFileSync(raw, Buffer.from(x.buffer))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', String(ch.length), '-i', raw, '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', ...extra, file]); fs.unlinkSync(raw); return fs.statSync(file).size
}
let dsp
export async function engine(...parts) { fs.mkdirSync(TMP, { recursive: true }); const f = path.join(TMP, parts.join('-') + '.mjs'); await build({ stdin: { contents: parts.map((p) => `export * from './${p}'`).join('\n'), resolveDir: path.join(ROOT, 'engine/audio'), loader: 'ts' }, bundle: true, format: 'esm', outfile: f, logLevel: 'error' }); return import(f + '?' + Date.now()) }

// ---- looking into recordings ----
/** Loudness of short frames, in dB. */
function frames(x, sec = 0.02) { const n = Math.round(sec * SR), out = new Float32Array(Math.floor(x.length / n)); for (let i = 0; i < out.length; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j++) s += x[j] * x[j]; out[i] = 10 * Math.log10(s / n + 1e-10) } return out }
const sorted = (a) => Float32Array.from(a).sort(), at = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))]
/** The clearest separate events of a long recording, best first: [from, to] in samples. */
function events(x, long) {
  const f = frames(x), s = sorted(f), floor = at(s, 0.3), peak = at(s, 0.998), n = Math.round(0.02 * SR), cut = floor + Math.max(4, (peak - floor) * 0.4), found = []
  for (let i = 0; i < f.length; i++) if (f[i] > cut) { let e = i, quiet = 0; while (e < f.length && quiet < 14 && (e - i) * 0.02 < long) { quiet = f[e] > cut - 3 ? 0 : quiet + 1; e++ } let top = -99, sum = 0; for (let k = i; k < e; k++) { top = Math.max(top, f[k]); sum += f[k] } const len = (e - i - quiet) * 0.02; if (len > Math.min(0.12, long * 0.3)) found.push({ a: Math.max(0, i * n - 900), b: Math.min(x.length, (e - quiet) * n + 5000), score: (top - floor) + Math.min(1, len / long) * 12 }); i = e }
  return found.sort((a, b) => b.score - a.score)
}
/** The calmest stretch of a long recording, so that nothing in it gives the loop away. */
function calm(x, seconds) {
  const f = frames(x, 0.1), w = Math.round(seconds * 10); if (f.length <= w + 20) return 0
  let best = 0, score = Infinity; for (let i = 15; i + w < f.length - 10; i += 5) { const s = sorted(f.subarray(i, i + w)), v = (at(s, 0.995) - at(s, 0.5)) * 1.2 + (at(s, 0.5) - at(s, 0.05)) + Math.abs(avg(f, i, i + w / 4) - avg(f, i + w * 0.75, i + w)) * 1.5; if (v < score) { score = v; best = i } } return best * Math.round(0.1 * SR)
}
const avg = (f, a, b) => { let s = 0; a = Math.round(a); b = Math.round(b); for (let i = a; i < b; i++) s += f[i]; return s / (b - a) }
const trim = (ch, db = -44) => { let p = 0; for (const x of ch) for (const v of x) p = Math.max(p, Math.abs(v)); const t = p * 10 ** (db / 20), n = ch[0].length; let a = 0, b = n - 1; while (a < n && ch.every((x) => Math.abs(x[a]) < t)) a++; while (b > a && ch.every((x) => Math.abs(x[b]) < t * 0.7)) b--; a = Math.max(0, a - 40); return ch.map((x) => x.slice(a, Math.min(n, b + 400))) }
const speed = (x, k) => { const n = Math.floor(x.length / k), y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, q = Math.floor(p), f = p - q, a = x[q - 1] ?? 0, b = x[q] ?? 0, c = x[q + 1] ?? 0, d = x[q + 2] ?? 0; y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))) } return y }
const fade = (ch, sec) => { const n = ch[0].length, f = Math.min(n, Math.round(sec * SR)); for (const x of ch) for (let i = 0; i < f; i++) x[n - 1 - i] *= Math.sin(i / f * Math.PI / 2) ** 2; return ch }

const level = (vol) => -10 + 20 * Math.log10(vol)
async function effect([name, id, o]) {
  const [file, src] = find(id), ch = o.stereo ? 2 : 1; let x = decode(file, ch, o.clean ? `highpass=f=${o.vol > 0.4 ? 40 : 140},afftdn=nr=${o.clean}:nf=-38:tn=1` : o.fat !== undefined ? 'highpass=f=55' : undefined)
  if (o.from) x = x.map((c) => c.slice(Math.round(o.from * SR)))
  if (o.call) { const l = events(x[0], o.len ?? 3), e = l[Math.min(l.length - 1, o.call - 1)]; if (!e) throw new Error('nothing stands out in ' + id); x = x.map((c) => c.slice(e.a, Math.min(e.b, e.a + Math.round((o.len ?? 3) * SR)))); fade(x, 0.12) } else if (o.len) { x = x.map((c) => c.slice(0, Math.round(o.len * SR))); fade(x, o.len * 0.3) }
  if (o.one) { const f = frames(x[0], 0.005), top = Math.max(...f), a = f.findIndex((v) => v > top - 9); let b = Math.min(f.length, a + Math.round(o.one / 0.005)); if (!o.keep) for (let i = a + 40; i < b; i++) if (f[i] > top - 7 && f[i] - f[i - 6] > 9) { b = i - 2; break } x = x.map((c) => c.slice(Math.max(0, a * 220 - 80), b * 220)); fade(x, Math.min(0.5, (b - a) * 0.005 * 0.45)) }
  x = trim(x, o.fat !== undefined ? -62 : -44)
  if (o.fat !== undefined) { // a recorded crack is all peak: bring up what follows, and put a body under it
    let p = 0, e = 0; for (const v of x[0]) p = Math.max(p, Math.abs(v)); const k = Math.exp(-1 / (0.04 * SR)); for (let i = 0; i < x[0].length; i++) { e = Math.max(Math.abs(x[0][i]), e * k, p * 0.004); x[0][i] *= (e / p) ** -0.38 }
    if (o.fat) { const s = dsp.polish(dsp.run(dsp.cook(dsp.RECIPES[o.fat], SR, name.length + +(/\d+$/.exec(name)?.[0] ?? 1) * 11)), SR, dsp.loudness(x, SR) - 2), n = Math.max(x[0].length, s[0].length), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[0][i] ?? 0) + ((s[0][i] ?? 0) + ((s[1] ?? s[0])[i] ?? 0)) * 0.5; x = [y] }
  }
  if (o.max && x[0].length > o.max * SR) { x = x.map((c) => c.slice(0, Math.round(o.max * SR))); fade(x, Math.min(0.6, o.max * 0.25)) }
  if (o.pitch) x = x.map((c) => speed(c, o.pitch))
  if (o.take) { // several takes of one recording: another pitch, and a synthesised layer that differs each time
    x = [speed(x[0], [1, 0.93, 1.06, 0.98][o.take - 1])]; const s = dsp.polish(dsp.run(dsp.cook(dsp.RECIPES[o.synth], SR, o.take * 7)), SR, dsp.loudness(x, SR) - 5)[0], n = Math.max(x[0].length, s.length), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[0][i] ?? 0) + (s[i] ?? 0); x = [y]
  }
  x = dsp.polish(x, SR, level(o.vol)); const f = `sfxs/${name}.mp3`, b = encode(x, path.join(OUT, f), o.kbps ?? 64); return [`sfx:${name}`, { f, t: 'mp3', b, dur: +(x[0].length / SR).toFixed(2), tags: `${name.replace(/_\d+$/, '').replace(/_/g, ' ')} ${o.tags ?? ''}`.trim(), src }]
}
/** Loops are written with their beginning repeated after their end, so that they hold together however much silence a browser puts in front. */
export const SEAM = 0.06
export const repeatHead = (ch, n) => ch.map((x) => { const y = new Float32Array(x.length + n); y.set(x); y.set(x.subarray(0, n), x.length); return y })
async function ambience([name, id, o]) {
  const [file, src] = find(id), ch = o.mono ? 1 : 2, all = decode(file, ch, `highpass=f=${o.hp ?? 45}${o.clean ? `,afftdn=nr=${o.clean}:nf=-40:tn=1` : ''}`), fold = Math.min(2.2, o.len * 0.18), need = Math.min(all[0].length / SR - 0.2, o.len + fold), a = o.from ? Math.round(o.from * SR) : calm(all[0], need)
  if (o.mix) { const more = decode(find(o.mix[0])[0], ch, 'highpass=f=110'), k = 10 ** ((dsp.loudness(all, SR) - dsp.loudness(more, SR)) / 20) * o.mix[1], m = Math.round(o.mix[2] * SR); all.forEach((c, i) => { for (let j = 0; j < Math.round(need * SR); j++) c[a + j] += (more[i][m + j] ?? 0) * k }) }
  let x = all.map((c) => dsp.seamless(c.slice(a, a + Math.round(need * SR)), SR, Math.min(fold, need * 0.25))); x = dsp.polish(x, SR, level(o.vol ?? 0.16), true); const long = x[0].length / SR; x = repeatHead(x, Math.round(0.14 * SR))
  const f = `ambiences/${name}.mp3`, b = encode(x, path.join(OUT, f), o.mono ? 56 : 80); return [`ambience:${name}`, { f, t: 'mp3', b, dur: +long.toFixed(3), loop: true, loopStart: SEAM, loopEnd: +(SEAM + long).toFixed(5), tags: `${name.replace(/_/g, ' ')} ${o.tags ?? ''}`, src }]
}

// ---- what the build packs for a word in the game's code ----
const GROUPS = { // words that games use for more than one sound: action names, places
  attack: ['sword_swing', 'sword_hit', 'hit_punch'], heavy: ['sword_swing_heavy', 'hit_big'], block: ['shield_block', 'sword_clash'], jump: ['jump', 'land_soft'], roll: ['whoosh_fast'], dash: ['dash'], fire: ['shot_pistol', 'gun_empty'], shoot: ['shot_pistol', 'gun_empty'], reload: ['gun_reload', 'gun_empty'], interact: ['pickup'], throw: ['whoosh_medium', 'thud'], bow: ['bow_shoot', 'arrow_hit'], pistol: ['shot_pistol', 'gun_empty', 'gun_reload'], rifle: ['shot_rifle', 'gun_empty', 'gun_reload'], shotgun: ['shot_shotgun', 'gun_empty', 'shotgun_pump'], sniper: ['shot_sniper', 'gun_empty', 'gun_reload'], smg: ['shot_smg', 'gun_empty', 'gun_reload'], revolver: ['shot_revolver', 'gun_empty'], laps: ['countdown', 'go'],
}
const GROUND = { meadow: 'grass', forest: 'grass', pinewood: 'grass', autumn: 'grass', jungle: 'grass', cherry: 'grass', farmland: 'grass', savanna: 'grass', mushroom: 'grass', swamp: 'water', desert: 'sand', beach: 'sand', island: 'sand', canyon: 'stone', volcano: 'stone', alien: 'stone', moon: 'sand', graveyard: 'grass', wasteland: 'sand', crystal: 'stone', snow: 'snow', tundra: 'snow', dungeon: 'stone', castle: 'stone', crypt: 'stone', cave: 'stone', temple: 'stone', sewer: 'water', mine: 'stone', house: 'wood', tavern: 'wood', village: 'grass', scifi: 'metal', station: 'metal', lab: 'metal', spaceship: 'metal', city: 'stone' }
export async function needs() {
  const { ALSO, LIBRARY, PLACE_LIKE, STYLES } = await engine('names', 'styles'), read = (f) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).assets : {}, cat = read(CAT), band = read(path.join(OUT, 'catalog/band.json')), words = {}
  const names = Object.keys(cat).filter((k) => k.startsWith('sfx:')).map((k) => k.slice(4)), family = (n) => names.includes(n) ? [n] : names.filter((x) => x.startsWith(n + '_') && /^\d+$/.test(x.slice(n.length + 1))), put = (w, keys) => { if (keys.length) words[w] = [...new Set([...words[w] ?? [], ...keys])] }, sfx = (l) => l.map((n) => 'sfx:' + n)
  for (const n of new Set(names.map((x) => x.replace(/_\d+$/, '')))) if (!names.includes(n)) put(n, sfx(family(n)))
  const lib = (n) => { const own = family(n); if (own.length) return own; for (const l of LIBRARY[n] ?? []) { const f = family(l); if (f.length) return f } return [] }
  for (const n of Object.keys(LIBRARY)) if (!names.includes(n)) put(n, sfx(lib(n)))
  for (const [w, n] of Object.entries(ALSO)) if (!/^ui_|^tick|^beep/.test(n) && !names.includes(w)) put(w, sfx(lib(n)))
  for (const [w, l] of Object.entries(GROUPS)) put(w, sfx(l.flatMap(family)))
  for (const [w, s] of Object.entries(GROUND)) put(w, sfx(family('footstep_' + s)))
  for (const [w, p] of Object.entries(PLACE_LIKE)) if (cat['ambience:' + p]) put(w, ['ambience:' + p])
  const players = (s) => [...new Set(STYLES[s].parts.flatMap((p) => p.inst))].map((i) => `data:band_${i}`).filter((k) => band[k])
  for (const s of Object.keys(STYLES)) put(s, players(s))
  const old = path.join(ROOT, 'engine/needs/audio.json'); fs.mkdirSync(path.dirname(old), { recursive: true }); fs.writeFileSync(old, JSON.stringify({ always: ALWAYS.filter((k) => cat[k]), words: Object.fromEntries(Object.entries(words).sort(([a], [b]) => a < b ? -1 : 1)) }) + '\n')
  console.log(Object.keys(words).length, 'words')
}
const ALWAYS = ['sfx:win_1', 'sfx:lose_1']

async function main([what = 'all', ...only]) {
  dsp = await engine('dsp', 'recipes'); const cat = fs.existsSync(CAT) ? JSON.parse(fs.readFileSync(CAT, 'utf8')) : { sources: {}, assets: {} }; cat.sources = { ...cat.sources, ...SOURCES }
  const save = () => { fs.mkdirSync(path.dirname(CAT), { recursive: true }); cat.assets = Object.fromEntries(Object.entries(cat.assets).sort(([a], [b]) => a < b ? -1 : 1)); fs.writeFileSync(CAT, JSON.stringify(cat, null, 1) + '\n') }
  const each = async (kind, table, fn) => { const list = table.filter(([n]) => !only.length || only.some((x) => n === x || n.replace(/_\d+$/, '') === x)); let size = 0; if (!only.length) { const keep = new Set(table.map(([n]) => `${kind}:${n}`)); for (const k of Object.keys(cat.assets)) if (k.startsWith(kind + ':') && !keep.has(k)) { fs.rmSync(path.join(OUT, cat.assets[k].f), { force: true }); delete cat.assets[k] } } for (const row of list) try { const [k, m] = await fn(row); cat.assets[k] = m; size += m.b; if (only.length) console.log(k, m.dur, 's', Math.round(m.b / 1024), 'KB') } catch (e) { console.log(`${kind} ${row[0]}: ${String(e.message ?? e).split('\n')[0]}`) } console.log(`${kind}: ${list.length}, ${(size / 1048576).toFixed(1)} MB`); save() }
  if (what === 'sfx' || what === 'all') await each('sfx', SFX, effect)
  if (what === 'ambience' || what === 'all') await each('ambience', AMBIENCES, ambience)
  if (what === 'music' || what === 'all') { const { music } = await import('./music.mjs'); await music(cat, { only, engine, OUT, TUNES }); save() }
  await needs()
}
if (import.meta.main) await main(process.argv.slice(2))
