import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'esbuild'
import { play } from './harness.mjs'
import { ROOT } from '../tools/build.mjs'

// The synthesiser and the composer hold no Web Audio, so they are tested here directly.
const tmp = path.join(ROOT, '.cache', 'tests', `audio-${process.pid}.mjs`); fs.mkdirSync(path.dirname(tmp), { recursive: true })
await build({ stdin: { contents: ['dsp', 'recipes', 'instruments', 'compose', 'styles', 'names', 'voice'].map((f) => `export * from './${f}'`).join('\n'), resolveDir: path.join(ROOT, 'engine/audio'), loader: 'ts' }, bundle: true, format: 'esm', outfile: tmp, logLevel: 'error' })
const A = await import(tmp); fs.rmSync(tmp)
const SR = 44100, cook = (r, seed) => A.polish(A.run(A.cook(r, SR, seed)), SR, -10 + 20 * Math.log10(r.volume ?? 0.35), r.loop)
const catalog = path.join(ROOT, 'assets/catalog/audio.json'), library = fs.existsSync(catalog) ? JSON.parse(fs.readFileSync(catalog, 'utf8')).assets : {}

test('every built-in recipe can be heard, does not clip and does not go on too long', () => {
  const names = Object.keys(A.RECIPES); assert.ok(names.length >= 100)
  for (const n of names) {
    const r = A.RECIPES[n], s = cook(r); let peak = 0, bad = 0; for (const c of s) for (const v of c) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)) }
    assert.equal(bad, 0, `${n} has bad samples`); assert.ok(peak > 0.004 && peak <= 1, `${n} peaks at ${peak}`); assert.ok(s[0].length < 16 * SR, `${n} lasts ${s[0].length / SR} s`)
    const want = -10 + 20 * Math.log10(r.volume ?? 0.35), got = A.loudness(s, SR); assert.ok(got > want - 9 && got < want + 1.5, `${n} is at ${got.toFixed(1)} dB instead of ${want.toFixed(1)}`)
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
test('library sounds are found by family and place, and loops join up in this browser', { skip: !library['ambience:dungeon'] }, async () => {
  const s = await play(`g.sfx('sword_hit'); g.after(0.2, () => g.sfx('swing')); g.after(0.4, () => g.sfx('door')); g.ambience('dungeon')`)
  await s.run(1); const log = await s.eval((g) => g.audio.log.map((l) => [l.name, l.from])); for (const n of ['sword_hit', 'swing', 'door', 'dungeon']) assert.equal(log.find((l) => l[0] === n)?.[1], 'library', n)
  const seam = await s.page.evaluate(async () => { const g = window.__geco.g, b = await g.assets.bytes('ambience', 'dungeon'), a = await g.audio.ctx.decodeAudioData(b.slice().buffer), m = g.assets.meta('ambience', 'dungeon'), x = a.getChannelData(0), i = Math.round(m.loopStart * a.sampleRate), j = Math.round(m.loopEnd * a.sampleRate); let ab = 0, aa = 0, bb = 0; for (let k = 0; k < 1500; k++) { ab += x[i + k] * x[j + k]; aa += x[i + k] ** 2; bb += x[j + k] ** 2 } return [ab / Math.sqrt(aa * bb), a.duration - m.loopEnd] })
  assert.ok(seam[0] > 0.6, `the seam matches only ${seam[0].toFixed(2)}`); assert.ok(seam[1] > 0.01); assert.deepEqual(await s.errors(), []); await s.close()
})
