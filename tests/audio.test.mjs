import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { buildGame, ROOT } from '../tools/build.mjs'
import { browser, patience } from '../tools/browser.mjs'

// The synthesiser and the composer hold no Web Audio, so they are tested here directly.
const tmp = path.join(ROOT, '.cache', 'tests', `audio-${process.pid}.mjs`); fs.mkdirSync(path.dirname(tmp), { recursive: true })
await build({ stdin: { contents: ['dsp', 'recipes', 'instruments', 'compose', 'styles', 'names', 'voice'].map((f) => `export * from './${f}'`).join('\n'), resolveDir: path.join(ROOT, 'engine/audio'), loader: 'ts' }, bundle: true, format: 'esm', outfile: tmp, logLevel: 'error' })
const A = await import(tmp); fs.rmSync(tmp)
const SR = 44100, cook = (r, seed) => A.run(A.polish(A.run(A.cook(r, SR, seed)), SR, -10 + 20 * Math.log10(r.volume ?? 0.35), r.loop))
const catalog = path.join(ROOT, 'assets/catalog/audio.json'), library = fs.existsSync(catalog) ? JSON.parse(fs.readFileSync(catalog, 'utf8')).assets : {}

test('every built-in recipe can be heard, does not clip and does not go on too long', () => {
  const names = Object.keys(A.RECIPES); assert.ok(names.length >= 100)
  for (const n of names) {
    const r = A.RECIPES[n], s = cook(r); let peak = 0, bad = 0; for (const c of s) for (const v of c) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)) }
    assert.equal(bad, 0, `${n} has bad samples`); assert.ok(peak > 0.004 && peak <= 1, `${n} peaks at ${peak}`); assert.ok(s[0].length < 16 * SR, `${n} lasts ${s[0].length / SR} s`)
    const want = -10 + 20 * Math.log10(r.volume ?? 0.35), got = A.run(A.loudness(s, SR)); assert.ok(got > want - 9 && got < want + 1.5, `${n} is at ${got.toFixed(1)} dB instead of ${want.toFixed(1)}`)
  }
})
test('an echo that comes in pieces is the same sound as one from a single convolver, as loud, and no piece holds up a picture', async () => {
  const out = await build({ stdin: { contents: "export * from './echo'", resolveDir: path.join(ROOT, 'engine/audio'), loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'E', logLevel: 'error' }), page = await (await browser()).newPage(); await page.evaluate(out.outputFiles[0].text + ';window.E = E')
  const r = await page.evaluate(async () => {
    const sr = 48000, n = Math.round(sr * 1.7), out = {}, noise = (n, seed, fall) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) { seed = seed * 16807 % 2147483647; x[i] = (seed / 1073741823 - 1) * Math.exp(-i / n * fall) } return x }, ways = [noise(n, 3, 6), noise(n, 5, 6)]
    /** One second of noise in a room, as it comes out of what is put behind it. */
    const heard = async (put) => { const c = new OfflineAudioContext(2, sr * 4, sr), src = c.createBufferSource(), b = c.createBuffer(1, sr, sr), room = c.createBuffer(2, n, sr); b.copyToChannel(noise(sr, 9, 1), 0); ways.forEach((x, k) => room.copyToChannel(x, k)); src.buffer = b; await put(c, room, src); src.start(); return (await c.startRendering()).getChannelData(1) }
    for (const even of [false, true]) {
      const pieces = [], a = await heard((c, b, src) => { const v = c.createConvolver(); v.normalize = even; v.buffer = b; src.connect(v).connect(c.destination) })
      const z = await heard(async (c, b, src) => { const make = c.createConvolver; c.createConvolver = () => { const v = make.call(c); pieces.push(v); return v }; const e = E.echo(c, b, even, false); src.connect(e.in); e.out.connect(c.destination); while (pieces.reduce((t, v) => t + v.buffer.duration, 0) < b.duration - 0.001) await new Promise((r) => setTimeout(r, 20)) })
      let far = 0, top = 0; for (let i = 0; i < a.length; i++) { far = Math.max(far, Math.abs(a[i] - z[i])); top = Math.max(top, Math.abs(a[i])) } out[even ? 'even' : 'plain'] = { below: Math.round(20 * Math.log10(far / top)), pieces: pieces.length, longest: Math.max(...pieces.map((v) => v.buffer.duration)) }
    } return out
  }); await page.close()
  assert.ok(r.plain.below < -75 && r.even.below < -40 /* a browser weighs them in its own way, to less than a hundredth */, JSON.stringify(r)); for (const x of Object.values(r)) assert.ok(x.pieces === 4 && x.longest < 0.6, JSON.stringify(r))
})
test('long sounds are made in small steps, so that none holds up a picture', () => {
  for (const n of ['ocean', 'river', 'wind', 'gong']) {
    const r = A.RECIPES[n], count = (it) => { let k = 1; for (;;) { const x = it.next(); if (x.done) return [k, x.value]; k++ } }, [a, s] = count(A.cook(r, SR)), [b] = count(A.polish(s, SR, -14, r.loop)), n0 = s[0].length * s.length
    assert.ok(a > n0 / 2500, `${n}: cooked in ${a} steps, ${n0} samples`); assert.ok(b > n0 / 4500, `${n}: polished in ${b} steps`)
  }
})
test('loops have no seam', () => {
  for (const [n, r] of Object.entries(A.RECIPES)) if (r.loop) for (const c of cook(r)) { let sum = 0; for (let i = 1; i < 4000; i++) sum += Math.abs(c[i] - c[i - 1]); const step = Math.abs(c[0] - c[c.length - 1]); assert.ok(step < sum / 3999 * 9 + 0.002, `${n} jumps by ${step.toFixed(4)} where it starts again`) }
})
test('the same recipe gives the same samples, another seed another take', () => {
  const a = cook(A.RECIPES.hit), b = cook(A.RECIPES.hit), c = cook(A.RECIPES.hit, 5); assert.deepEqual(a[0].slice(0, 500), b[0].slice(0, 500)); assert.notDeepEqual(a[0].slice(0, 500), c[0].slice(0, 500))
})
test('every name leads to a sound that exists', () => {
  for (const [w, n] of Object.entries(A.ALSO)) assert.ok(A.RECIPES[n], `ALSO.${w} → ${n}`)
  for (const n of ['ui_move', 'ui_ok', 'ui_back', 'ui_error', 'ui_open', 'jump', 'land', 'hit', 'hurt', 'die', 'pickup', 'coin', 'powerup', 'door_open', 'explosion', 'shot', 'reload', 'whoosh', 'splash', 'checkpoint', 'win', 'lose', 'countdown', 'go', 'lap', 'boost', ...['grass', 'stone', 'wood', 'metal', 'sand', 'snow', 'water', 'gravel', 'dirt', 'carpet'].map((s) => 'footstep_' + s)]) assert.ok(A.RECIPES[n], n)
  for (const set of ['retro', 'tech', 'wood', 'soft', 'dark']) for (const n of ['move', 'ok', 'back', 'error', 'open', 'close', 'type']) assert.ok(A.RECIPES[`ui_${n}_${set}`], `ui_${n}_${set}`)
})
test('every style composes complete, singable, repeatable pieces', () => {
  const names = Object.keys(A.STYLES); assert.ok(names.length >= 14); for (const w of Object.values(A.STYLE_ALSO)) assert.ok(A.STYLES[w], w)
  for (const n of names) for (const [seed, shade] of [[1], [2, 'dark'], [3, 'bright']]) {
    const s = A.compose(n, { seed, shade }), again = A.compose(n, { seed, shade }); assert.deepEqual(s, again); assert.ok(s.bars >= 24, `${n} has ${s.bars} bars`)
    for (const p of s.parts) for (const x of p.notes) { assert.ok(A.INSTRUMENTS[p.inst], `${n}: no instrument ${p.inst}`); assert.ok(x.d > 0 && x.t >= 0 && x.t < s.bars * s.meter + 0.01 && x.v > 0 && x.v <= 1 && (A.INSTRUMENTS[p.inst].drum || (x.p > 20 && x.p < 112)), `${n} ${p.inst} ${JSON.stringify(x)}`) }
    const tune = s.parts.filter((p) => p.def.role === 'melody').flatMap((p) => p.notes).filter((x) => x.d >= 1); if (tune.length < 8) continue
    const fits = tune.filter((x) => { const c = s.chords.findLast((c) => c.t <= x.t + 0.02); return c.tones.some((t) => (c.root + t) % 12 === x.p % 12) }).length / tune.length; assert.ok(fits > 0.7, `${n} ${seed}: only ${Math.round(fits * 100)}% of the long notes of the tune belong to their chord`)
    assert.notDeepEqual(A.compose(n, { seed, shade, pass: 1 }).parts.map((p) => p.notes.length), s.parts.map((p) => p.notes.length))
  }
})
test('speech follows the text', () => {
  const a = A.speech('Hello.', 'man', 1), b = A.speech('Hello there, how are you today my old friend?', 'man', 1), fast = A.speech('Hello there, how are you today my old friend?', 'man', 2); assert.ok(a.notes.length >= 2 && b.notes.length > a.notes.length * 3); assert.ok(b.seconds > a.seconds * 2 && fast.seconds < b.seconds * 0.7); for (const [t, k] of b.notes) assert.ok(t >= 0 && k >= 0 && k < 20)
})
test('the library files are all there, and loops say where they go round', { skip: !Object.keys(library).length }, () => {
  for (const [k, m] of Object.entries(library)) { assert.ok(fs.existsSync(path.join(ROOT, 'assets', m.f)), m.f); assert.match(k, /^(sfx|ambience|music):[a-z0-9_]+$/); assert.ok(m.dur > 0 && m.tags && m.src, k); if (m.loop) assert.ok(m.loopEnd > m.loopStart + 0.2, k) }
})

// ---- in the browser ----
test('sounds are played, placed, limited and logged; mistakes explain themselves', async () => {
  const s = await play(`
    g.camera.look([0, 2, -10], [0, 0, 0])
    const b = g.box({ pos: [3, 1, 0], tag: 'b' })
    g.sfx('coin'); g.sfx('synth:laser', { at: b }); g.sfx('explosion', { at: [900, 0, 0] }); g.sfx('victory')
    g.sfx({ wave: 'saw', freq: 500, to: 90, seconds: 0.2 }); g.sfx({ like: 'laser', freq: 300 }); g.sfx('zap'); g.sfx('quiet'); g.sfx('explozion')
    const loop = g.sfx('campfire_test', { at: b, loop: true }); g.after(1, () => b.remove()); g.after(2.5, () => { g.state.stopped = !loop.playing })
    g.after(0.2, () => { const e = g.audio.engine('kart', { at: [0, 0, 2] }); e.set(0.5, 1); g.audio.voice('Good evening!', { kind: 'elder' }); g.ambience(['night', 'rain']) })`,
  { config: `sounds: { zap: { like: 'laser', seconds: 0.5 }, quiet: null, campfire_test: 'synth:fire' }` })
  await s.run(3)
  const log = await s.eval((g) => g.audio.log), by = (n) => log.find((l) => l.name === n)
  assert.ok(by('coin').volume > 0.5 && !by('coin').lost); assert.equal(by('explosion').lost, 'far'); assert.equal(by('quiet').lost, 'off'); assert.ok(by('zap').volume > 0.3); assert.ok(by('laser') || by('synth:laser')); assert.equal(await s.eval((g) => g.state.stopped), true, 'a loop ends with its entity')
  const e = await s.errors(); assert.equal(e.length, 1); assert.match(e[0], /no sound called "explozion"[\s\S]*"explosion"/); await s.close()
})
test('events of the engine make sounds unless the game makes its own', async () => {
  const s = await play(`
    g.camera.look([0, 2, -10], [0, 0, 0]); const a = g.box({ pos: [0, 1, 0], hp: 10, tag: 'a' }), b = g.box({ pos: [4, 1, 0], hp: 10, tag: 'b' })
    g.on('hurt', 'b', () => g.sfx('parry', { at: b })); g.after(0.5, () => { a.hurt(1); b.hurt(1) }); g.after(1, () => a.emit('step', { surface: 'wood' })); g.after(1.5, () => a.emit('jump'))`)
  await s.run(2); const n = (await s.eval((g) => g.audio.log)).map((l) => l.name); assert.equal(n.filter((x) => x === 'hit').length, 1); assert.equal(n.filter((x) => x === 'parry').length, 1); assert.ok(n.includes('footstep_wood') && n.includes('jump')); assert.deepEqual(await s.errors(), []); await s.close()
})
test('rain and wind come with the weather, and are dulled under a roof', async () => {
  const s = await play(`g.sky = Object.assign(() => {}, { now: { rain: 0.8, wind: 3 } }); g.plane({ size: 60 }); const h = g.box({ pos: [0, 1, 0], body: 'none' }); g.box({ pos: [20, 5, 0], size: [12, 0.4, 12] }); g.camera.follow(h, { mode: 'third', distance: 4 }); g.after(3, () => h.pos.set(20, 1, 0)); g.after(7, () => { g.sky.now.rain = 0; g.sky.now.wind = 1 })`)
  const falls = () => s.page.evaluate(() => { const a = window.__geco.g.audio; return [...a.ambience.falls].map(([k, w]) => [k, w.v, w.s.playing, a.mixer.cover]) })
  await s.run(2); const open = await falls(); await s.run(4); const roof = await falls(); await s.run(3); assert.deepEqual(open.map((x) => [x[0], x[2], x[3]]), [['rain', true, 0], ['wind', true, 0]]); assert.ok(roof[0][3] === 1 && roof[0][1] < open[0][1] * 0.7, `${open} ${roof}`); assert.deepEqual(await falls(), []); assert.deepEqual(await s.errors(), []); await s.close()
})
test('every sound the engine asks for exists', async () => {
  const names = new Set(); for (const f of fs.readdirSync(path.join(ROOT, 'engine'), { recursive: true })) if (f.endsWith('.ts') && !/^(audio|generated)/.test(f)) for (const m of fs.readFileSync(path.join(ROOT, 'engine', f), 'utf8').matchAll(/(?:\bsfx(?:\?\.)?\((?:[\w.]+ \?\? )?|\bsfx: |\bui\.sound\()'([a-z_\d]+)'[,)} ]/g)) names.add(m[1])
  for (const f of fs.readdirSync(path.join(ROOT, 'engine/needs'))) for (const m of fs.readFileSync(path.join(ROOT, 'engine/needs', f), 'utf8').matchAll(/sfx:([a-z_\d]+)/g)) names.delete(m[1]) // recordings that come along with what plays them
  const s = await play(''), none = await s.page.evaluate((l) => l.filter((n) => !window.__geco.g.audio.mixer.bank.def(n)?.takes.length), [...names]); assert.deepEqual(none, []); await s.close()
})
test('sound never touches the rules of the game', async () => {
  const code = (noise) => `for (let i = 0; i < 5; i++) g.box({ pos: [g.range(-1, 1), 3 + i, 0], body: 'dynamic', tag: 'c' }); g.plane({ size: 20 }); g.every(0.1, () => { ${noise ? `g.sfx('hit', { at: [1, 0, 1] }); g.sfx('coin');` : ''} g.state.r = g.rng.next() }); ${noise ? `g.music({ style: 'puzzle' }); g.ambience('forest')` : ''}`, out = []
  for (const noise of [false, true]) { const s = await play(code(noise)); await s.run(3); out.push(await s.eval((g) => [g.state.r, ...g.all('c').map((e) => e.pos.y)])); await s.close() } assert.deepEqual(out[0], out[1])
})
test('composed music comes out at a good level, moves with the mood, and changes with the scene', async () => {
  const s = await play(`import { game } from 'geco'\ngame({ title: 'Music', music: { play: { style: 'chiptune' }, shop: { style: 'puzzle', seed: 4 } }, play(g) { g.after(1, () => g.go('shop')) }, scenes: { shop(g) { g.after(1, () => { g.music.mood(1); g.state.now = g.music.now }) } } })`)
  await s.run(3.5); assert.equal(await s.eval((g) => g.state.now), 'puzzle#4')
  const [soft, loud] = await s.page.evaluate(async () => { const out = []; for (const intensity of [0.1, 1]) { const b = await window.__geco.g.audio.preview({ style: 'orchestral', intensity }, 24), x = b.getChannelData(0); let e = 0, p = 0, z = 0; for (let i = 0; i < x.length; i++) { e += x[i] * x[i]; p = Math.max(p, Math.abs(x[i])); if (Number.isNaN(x[i])) z++ } out.push([10 * Math.log10(e / x.length), p, z]) } return out })
  assert.equal(soft[2] + loud[2], 0); assert.ok(soft[0] > -36 && loud[0] > soft[0] + 1.5 && loud[0] < -10, `${soft} ${loud}`); assert.ok(loud[1] < 1.6); assert.ok((await s.eval((g) => g.music.notes(0, 64, 'melody'))).length > 0)
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('a recorded track runs across its loop without a hole, and drums join it in time when the action rises', { skip: !library['music:chip_stage_2'] }, async () => {
  const s = await play(`g.box({ pos: [0, 1, 0] }); g.state.track = 'chip_stage_2'`, { live: true, tool: { mute: false } })
  const r = await s.page.evaluate(async (longest) => {
    const g = window.__geco.g, a = g.audio, c = a.ctx, m = g.assets.meta('music', 'chip_stage_2'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(300); if (c.state !== 'running') return
    // Listens on the thread of the sound, where nothing is lost while the page is busy.
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('tap', class extends AudioWorkletProcessor { process([i]) { this.port.postMessage(i[0]?.slice() ?? new Float32Array(128)); return true } })`], { type: 'text/javascript' })))
    const tap = new AudioWorkletNode(c, 'tap', { channelCount: 1, channelCountMode: 'explicit' }), heard = []; tap.port.onmessage = (e) => { for (const v of e.data) heard.push(v) }; a.mixer.graph.bus.music.connect(tap); tap.connect(c.destination)
    g.music('chip_stage_2', { from: m.loopEnd - 2.5, fade: 0.01 }); for (let i = 0; i < 80 && !g.music.beat; i++) await wait(50); await wait(5200); const beat = g.music.beat; g.music.mood(1); for (let t = 0; t < longest && !a.music.drums?.start; t += 50) await wait(50); await wait(300)
    const file = (await c.decodeAudioData((await g.assets.bytes('music', 'chip_stage_2')).slice().buffer)).getChannelData(0), at = (t) => Math.round(t * c.sampleRate), want = [...file.subarray(at(m.loopEnd - 2.5), at(m.loopEnd)), ...file.subarray(at(m.loopStart), at(m.loopStart + 2.2))]
    const w = at(0.02), env = (x) => Array.from({ length: Math.floor(x.length / w) }, (_, i) => { let e = 0; for (let j = 0; j < w; j++) e += x[i * w + j] ** 2; return Math.log10(e / w + 1e-5) }), A = env(want), B = env(heard); let best = 0
    for (let d = 0; d + A.length < B.length; d++) { let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0; for (let i = 0; i < A.length; i++) { ma += A[i] / A.length; mb += B[d + i] / A.length } for (let i = 0; i < A.length; i++) { const p = A[i] - ma, q = B[d + i] - mb; ab += p * q; aa += p * p; bb += q * q } best = Math.max(best, ab / Math.sqrt(aa * bb)) }
    const start = a.music.drums?.start, off = start ? (start - a.music.nextBar(a.music.cur, start - 0.02)) * m.bpm / 60 : undefined; return { best, beat, bpm: g.music.bpm, off }
  }, await patience(6000) /* their recording is unpacked first */)
  if (r) { assert.ok(r.best > 0.85, `what was heard is like the file only to ${r.best.toFixed(2)}`); assert.equal(r.bpm, 154); assert.ok(r.beat > 11 && r.beat < 17, `beat ${r.beat}`); assert.ok(Math.abs(r.off) < 0.05, r.off === undefined ? 'no drums came' : `the drums are ${r.off} beats off`) }
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('library sounds are found by family and place, and loops join up in this browser', { skip: !library['ambience:dungeon'] }, async () => {
  const s = await play(`g.sfx('sword_hit'); g.after(0.2, () => g.sfx('swing')); g.after(0.4, () => g.sfx('door')); g.ambience('dungeon')`, { config: `assets: ['swing', 'door']` })
  await s.run(1); const log = await s.eval((g) => g.audio.log.map((l) => [l.name, l.from])); for (const n of ['sword_hit', 'swing', 'door', 'dungeon']) assert.equal(log.find((l) => l[0] === n)?.[1], 'library', n)
  const seam = await s.page.evaluate(async () => { const g = window.__geco.g, b = await g.assets.bytes('ambience', 'dungeon'), a = await g.audio.ctx.decodeAudioData(b.slice().buffer), m = g.assets.meta('ambience', 'dungeon'), x = a.getChannelData(0), i = Math.round(m.loopStart * a.sampleRate), j = Math.round(m.loopEnd * a.sampleRate); let ab = 0, aa = 0, bb = 0; for (let k = 0; k < 1500; k++) { ab += x[i + k] * x[j + k]; aa += x[i + k] ** 2; bb += x[j + k] ** 2 } return [ab / Math.sqrt(aa * bb), a.duration - m.loopEnd] })
  assert.ok(seam[0] > 0.6, `the seam matches only ${seam[0].toFixed(2)}`); assert.ok(seam[1] > 0.01); assert.deepEqual(await s.errors(), []); await s.close()
})
test('range carries a sound: far guns are heard, near ones are not louder; false plays nothing', async () => {
  const s = await play(`g.box({ pos: [0, 0, 0] }); g.camera.look([0, 2, -6], [0, 1, 0])`), v = await s.eval(async (g) => {
    await __geco.run(0.3); const at = async (d, range) => { g.sfx('shot', { at: [0, 1, d], range, vary: 0 }); const h = g.audio.log.at(-1); await __geco.run(0.4); return h.volume }
    const out = { near: await at(0, 120), wide: await at(0, 3000), far: await at(900, 3000), short: await at(900, 900), mid: await at(100, 3000) }; const n = g.audio.log.length, x = g.sfx(false); x.stop(); out.none = g.audio.log.length - n; return out })
  assert.ok(Math.abs(v.near - v.wide) < 0.05); assert.ok(v.far > 0.15 * v.near, `a gun 900 m away: ${v.far}`); assert.equal(v.short, 0); assert.ok(v.mid > 0.9 * v.near); assert.equal(v.none, 0); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a sound asked for on every step is reported, many hits in a fight are not', async () => {
  const s = await play(`g.box({ pos: [0, 0, 0] }); g.update(() => { for (let i = 0; i < 3; i++) if (g.rng.next() < 0.1) g.sfx('hit') })`); await s.run(12); assert.deepEqual(await s.errors(true), []); await s.close()
  const t = await play(`g.box({ pos: [0, 0, 0] }); g.update(() => { g.sfx('hit') })`); await t.run(4); assert.match((await t.errors(true)).join('\n'), /called on every step/); await t.close()
})
test('recordings begin with their sound, not with the room before it', async () => {
  const names = ['bell', 'roar', 'applause', 'squeak', 'thunder_1'], s = await play(`g.box({ pos: [0, 0, 0] })`, { config: `assets: ['church_bell_1', 'monster_roar_1', 'applause_1', 'rat_squeak', 'thunder_1']` })
  const late = await s.page.evaluate(async (names) => { const { bank } = window.__geco.g.audio.mixer, out = {}
    for (const n of names) for (const t of bank.def(n, 'test').takes.filter((x) => x.lib)) { await bank.load(t); const x = t.buffer.getChannelData(0), sr = t.buffer.sampleRate; let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); let i = Math.round(t.from * sr); while (i < x.length && Math.abs(x[i]) < top * 0.1) i++; out[t.key] = +(i / sr - t.from).toFixed(3) } return out }, names)
  assert.ok(Object.keys(late).length >= 4, JSON.stringify(late)); for (const [k, v] of Object.entries(late)) assert.ok(v < 0.08, `${k} begins ${v} s late`); await s.close()
})
test('while the game is held a screen of its own can be heard, and the world cannot', async () => {
  const s = await play(`g.box({ pos: [0, 0, 0] })`); const r = await s.eval((g) => { const before = g.sfx('coin').bus; g.ui.hold(); return [before, g.sfx('gem').bus, g.sfx('hit', { at: [0, 1, 2] }).bus, g.audio.mixer.held] }); assert.deepEqual(r, ['sfx', 'ui', 'sfx', true]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('loops step back while nobody hears them: forty torches leave room for steps, and each is heard by whoever comes near', async () => {
  const s = await play(`g.plane({ size: 200 }); const hero: any = g.player.entity = g.add(new THREE.Object3D(), { pos: [0, 0, 0] }); g.camera.follow(hero, 'third'); g.state.torches = Array.from({ length: 40 }, (_, i) => g.sfx('campfire', { at: [Math.sin(i) * (24 + i), 0, Math.cos(i) * (24 + i)], loop: true, range: 50 }))`, { tool: { quality: 'low' } }); await s.run(0.5)
  const r = await s.eval(async (g) => {
    const { torches } = g.state, { sounds } = g.audio.mixer, heard = (t) => (t.emitter?.heard ?? 0) > 0.5, last = torches[39], loops = () => [...sounds].filter((x) => x._loop).length, out = { loops: loops() }
    for (let i = 0; i < 20; i++) { g.sfx(i % 5 ? 'footstep_stone' : 'explosion', { at: g.player.entity }); await __geco.run(0.2) } out.lost = g.audio.log.filter((h) => h.name === 'footstep_stone' && h.lost).length; out.on = torches.every((t) => t.playing); out.far = heard(last)
    g.player.entity.pos.set(Math.sin(39) * 63, 0, Math.cos(39) * 63); await __geco.run(1.5); out.near = heard(last); last.stop(2); g.player.entity.pos.set(500, 0, 0); await __geco.run(4); out.out = [last.playing, sounds.has(last), g.audio.mixer.resting.has(last)] /* it was still fading out when nobody could hear it any more */; return out
  })
  assert.ok(r.loops > 3 && r.loops <= 9 && r.lost < 3, JSON.stringify(r)); assert.deepEqual({ ...r, loops: 0, lost: 0 }, { loops: 0, lost: 0, on: true, far: false, near: true, out: [false, false, false] }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the echo of a place goes with it, and so do the loops of its screens', async () => {
  const s = await play(`g.plane({ size: 60 }); for (const p of g.players) { const h: any = p.entity = g.add(new THREE.Object3D(), { pos: [p.index * 4, 0, 0] }); p.camera.follow(h, 'third') }
    if (g.players.length < 2) { g.box({ pos: [0, 4, 0], size: [30, 1, 30], name: 'roof' }); for (const [x, z] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) g.box({ pos: [x, 2, z], size: [x ? 1 : 17, 4, z ? 1 : 17], name: 'wall' }) }`, { config: `controls: ['jump'], players: { min: 1, max: 2, split: true }`, tool: { quality: 'medium' } }), now = () => s.eval((g) => [g.audio.roomNow, [...g.audio.mixer.sounds].filter((x) => x._loop && x.playing).map((x) => x.name)])
  await s.run(3); await s.eval((g) => { g.paused = true; g.sfx('hum', { loop: true }); g.paused = false }); await s.run(0.1); const [room, on] = await now(); assert.notEqual(room, 'none'); assert.deepEqual(on, ['hum'])
  await s.eval((g) => { g.inputs.setPlayers(2); return g.restart(0) }); await s.run(3); assert.deepEqual(await now(), ['none', []], 'two people under the sky')
  // However often it changes, only the last one is still wired up.
  assert.equal(await s.eval(async (g) => { const { graph, bank } = g.audio.mixer, { roomIn } = graph, on = new Set(), { connect, disconnect } = roomIn; roomIn.connect = (n) => { on.add(n); return connect.call(roomIn, n) }; roomIn.disconnect = (n) => { on.delete(n); disconnect.call(roomIn, n) }
    for (const kind of ['room', 'tunnel', 'room']) { g.audio.reverb(kind); while (bank.busy) bank.work(50); await new Promise((r) => setTimeout(r, 700)) } return on.size }), 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('every round begins with its own music, calm; what plays gets softer when it is asked to', async () => {
  const s = await play(`g.state.on = true`, { config: `music: { style: 'folk' }` }), now = () => s.eval((g) => { const c = g.audio.music.cur; return [c.id, c.volume, c.band.level] }), again = async () => { await s.eval((g) => g.restart(0)); await s.run(0.5) }; await s.run(0.5); assert.deepEqual(await now(), ['folk', 1, 0.5])
  await s.eval((g) => { g.music.mood(1); g.music({ style: 'folk' }, { volume: 0.3 }) }); assert.deepEqual(await now(), ['folk', 0.3, 1]); await again(); assert.deepEqual(await now(), ['folk', 1, 0.5])
  await s.eval((g) => { g.music({ style: 'chiptune' }) }); await s.run(0.2); assert.equal((await now())[0], 'chiptune'); await again(); assert.equal((await now())[0], 'folk', 'the music of the last fight does not go on'); assert.deepEqual(await s.errors(true), []); await s.close()
  const own = await play(`g.music({ style: 'folk' })`), level = () => own.eval((g) => g.audio.music.cur.band.level); await own.run(0.5); await own.eval((g) => { g.music.mood(1) }); assert.equal(await level(), 1); await own.eval((g) => g.restart(0)); await own.run(0.5); assert.equal(await level(), 0.5, 'also where the game asks for it itself'); await own.close()
})
test('behind the title only its menu is heard', async () => {
  const s = await play(`g.plane({ size: 60 }); g.camera.follow([0, 0, 0], 'third'); const b = g.box({ pos: [0, 3, 0], tag: 'b' }); g.ambience('forest'); g.audio.engine('kart', { at: b }); g.sfx('skid', { at: b, loop: true }).set({ volume: 1 }); g.every(0.2, () => g.emit('jump', b))`, { live: true, tool: { scene: undefined } }), world = () => s.page.waitForFunction(() => { const { audio: a, sceneName } = window.__geco.g; return a.ctx.state === 'running' && a.mixer.time > 1.5 && [sceneName, Math.round(a.mixer.graph.worldGain.gain.value * 10) / 10] }, null, { timeout: 60000 }).then((x) => x.jsonValue())
  await s.page.waitForFunction(() => window.__geco?.g?.sceneName === 'title'); await s.page.mouse.click(5, 5); assert.deepEqual(await world(), ['title', 0]); await s.eval((g) => { g.ui.shell.start() }); await s.page.waitForFunction(() => window.__geco.g.sceneName === 'play' && window.__geco.g.time > 1); assert.deepEqual(await world(), ['play', 1]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('an arrangement of a game\'s own: from one of ours, with other players, in three, as loud as the rest, and its players are packed', async () => {
  const s = await play(`g.music({ style: 'lane' })`, { config: `styles: { lane: { like: 'folk', bpm: 96, keys: ['D'], without: ['banjo', 'clap'], parts: [{ inst: 'celesta', role: 'melody', on: 'A', gain: 0.7 }, { inst: 'musicbox', role: 'arp', play: '0.2.4.', mood: [0, 0.6] }] }, quay: { like: 'lane', meter: 3, form: 'iAB', chords: { A: ['I|bVII|IV|I'], B: 'vi|IV|V7sus4|V' }, tune: { cells: ['x---xx', 'x-x-x-'], cellsB: ['x---x-'] } } }` })
  await s.run(0.2); const r = await s.eval(async (g) => {
    const rms = (b) => { let n = 0, m = 0; for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); for (let i = 44100; i < x.length; i++) { n += x[i] * x[i]; m++ } } return 10 * Math.log10(n / m) }, of = async (style) => rms(await g.audio.preview({ style }, 14))
    return { folk: await of('folk'), lane: await of('lane'), quay: await of('quay'), now: g.audio.playing, packed: ['celesta', 'musicbox', 'fiddle'].map((i) => g.assets.has('data', 'band_' + i)), bpm: g.music.bpm }
  })
  assert.equal(r.now, 'lane'); assert.equal(r.bpm, 96); assert.deepEqual(r.packed, [true, true, true]); for (const k of ['lane', 'quay']) assert.ok(r[k] > -45 && Math.abs(r[k] - r.folk) < 5, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a single note of any instrument sounds at its pitch, brings its recording along, and says what it does not know', async () => {
  const s = await play(`g.state.play = (who: string, note: any, o: any) => g.music.note(who, note, o); for (const who of ['flute', 'harp', 'timpani']) g.music.note(who, 60, { volume: 0 })`)
  const r = await s.eval(async (g) => {
    const c = g.audio.ctx, ear = c.createAnalyser(), wait = (ms) => new Promise((r) => setTimeout(r, ms)); ear.fftSize = 16384; g.audio.mixer.graph.bus.music.connect(ear); await wait(400); g.state.play('flute', 'A4', { seconds: 1.5 }); g.state.play('timpani', undefined, { volume: 0.5, delay: 9 }); g.state.play('harp', 62.5, { pan: -1, delay: 9 }); await wait(700)
    const f = new Float32Array(ear.frequencyBinCount); ear.getFloatFrequencyData(f); let k = 0; for (let i = 0; i < f.length; i++) if (f[i] > f[k]) k = i
    const says = (fn) => { try { fn(); return '' } catch (e) { return e.message } }; return { state: c.state, hz: k * c.sampleRate / ear.fftSize, db: f[k], log: g.audio.mixer.log.map((x) => `${x.name} ${x.from}`), who: says(() => g.state.play('harb', 'A4')), what: says(() => g.state.play('harp', 'H4')) }
  })
  assert.deepEqual(r.log, ['note flute 69 library', 'note timpani 60 library', 'note harp 62.5 library']); assert.match(r.who, /nobody plays that[^]*harp/); assert.match(r.what, /"H4"\) is not a note[^]*A4/); if (r.state === 'running') assert.ok(Math.abs(r.hz - 440) < 6 && r.db > -70, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('mistakes in an arrangement say what to do', async () => {
  const wrong = async (style) => { const s = await play('g.box({ pos: [0, 0] })', { config: `styles: { lane: ${style} }` }), [e] = await s.errors(); await s.close(); return e ?? 'nothing' }
  for (const [style, re] of [["{ like: 'folkk' }", /'folkk' is no style[^]*folk/], ["{ like: 'folk', chords: { A: 'I|Vx|IV' } }", /'Vx', which is no chord[^]*V7sus4/], ["{ like: 'folk', parts: [{ inst: 'celeste', role: 'melody' }] }", /nobody plays 'celeste'[^]*celesta/], ["{ like: 'folk', parts: [{ inst: 'frame', role: 'drum', play: 'x..q' }] }", /frame cannot read 'x\.\.q'[^]*X loud/], ["{ like: 'folk', without: ['sax'] }", /'sax' does not play in 'folk' anyway/], ["{ bpm: 90 }", /does not say what it starts from/], ["{ like: 'folk', keys: ['H'] }", /'H' is not a note/]]) { const e = await wrong(style); assert.match(e, re); assert.match(e, /Fix: /) }
})

test('sounds are worked out in a thread beside the game, and come out the same; a page that gets none, or one that never answers, makes them in between', async () => {
  const { outputFiles: [f] } = await build({ stdin: { contents: "export { make } from './audio/makers'; export { run } from './audio/dsp'", resolveDir: path.join(ROOT, 'engine'), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' }), { make, run } = await import('data:text/javascript;base64,' + Buffer.from(f.contents).toString('base64'))
  const order = ['recipe', { wave: 'saw', freq: 700, to: 200, seconds: 0.2, echo: [0.1, 0.4] }, 22050, 3, -12], want = run(make(order)), dir = path.join(ROOT, '.cache', 'thread-test'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'main.ts'), `import { game } from 'geco'\ngame({ title: 'Thread', play(g) { g.box({ pos: [0, 0.5, 0] }); g.audio.engine('kart') } })`)
  const file = pathToFileURL((await buildGame({ name: 'thread-test', dir, entry: path.join(dir, 'main.ts') })).file).href, b = await browser()
  for (const [how, init] of [['a thread', ''], ['no thread', 'Worker = class { constructor() { throw new Error("not here") } }'], ['a silent one', 'Worker = class { postMessage() {} terminate() {} }']]) {
    const ctx = await b.newContext(); await ctx.addInitScript({ path: path.join(ROOT, 'tools/blind.js') }); await ctx.addInitScript(`window.__GECO_TOOL = { mute: true, scene: 'play' }; ${init}`); const p = await ctx.newPage(); await p.goto(file); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: 120000 })
    const r = await p.evaluate(async (order) => {
      const B = __geco.g.audio.mixer.bank, { work } = B; let here = 0; B.work = function (...a) { const { jobs } = this, n = jobs.length; work.apply(this, a); if (jobs.length < n || jobs.some((j) => j.it)) here++ }
      const got = await new Promise((done) => B.queue(order, done)); for (let i = 0; i < 600 && B.busy; i++) await new Promise((r) => setTimeout(r, 100)); const slices = here, left = B.busy, take = (key, o) => ({ key, from: 0, lib: false, rate: o[2], order: o }), long = take('long', ['recipe', { ...order[1], seconds: 9 }, 48000, 3, -12]), short = take('short', order); void B.load(long); void B.load(short); B.hand(); await (B.load(short, true) ?? 0); const first = !long.buffer; await long.busy; return { first, here: slices, busy: left, sound: got.map((x) => [...x]), reports: __geco.reports.map((r) => r.text) }
    }, order); await ctx.close()
    assert.equal(r.busy, 0, how); assert.deepEqual(r.reports, [], how); if (how === 'a thread') assert.ok(r.first, 'what somebody plays waits behind a long one'); assert.equal(r.here > 0, how !== 'a thread', `${how}: ${r.here} slices in the page's own time`); assert.equal(r.sound.length, want.length); assert.equal(r.sound[0].length, want[0].length, how); r.sound.forEach((x, c) => x.forEach((v, i) => { if (Math.abs(v - want[c][i]) > 1e-5) assert.fail(`${how}: sample ${i} is ${v}, not ${want[c][i]}`) }))
  }
})
