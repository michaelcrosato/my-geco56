import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { patience } from '../tools/browser.mjs'
import { ROOT } from '../tools/build.mjs'

// Songs, charts and judging hold no Web Audio and no pictures, so they are tested here directly.
const tmp = path.join(ROOT, '.cache', 'tests', `rhythm-${process.pid}.mjs`); fs.mkdirSync(path.dirname(tmp), { recursive: true })
await build({ stdin: { contents: `export * from './audio/songs'; export * from './kit/rhythm/chart'; export * from './kit/rhythm/rules'; export { pack, unpack } from './kit/rhythm/hands'; export { middle } from './kit/rhythm/delay'; export { Rng } from './core/math'`, resolveDir: path.join(ROOT, 'engine'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'neutral', mainFields: ['module', 'main'], outfile: tmp, logLevel: 'error' })
const A = await import(tmp); fs.rmSync(tmp)
const album = A.ALBUM.map((a) => Object.assign(A.write(a, a.style), { name: a.name })), quiet = { hit() {}, miss() {}, stray() {}, streak() {}, broke() {}, power() {}, charged() {}, down() {} }
const track = (chart, song, level = 'normal', o = {}) => new A.Track(chart, (b) => song.time(b), level, 4, o.kind ?? 'double', !!o.mortal, { ...quiet, ...o.tell }, 2)

test('the twelve songs have a beginning, a chorus that comes back larger, a break and an end', () => {
  assert.equal(album.length, 12); assert.equal(new Set(album.map((s) => s.style)).size, 12)
  for (const s of album) {
    const names = s.sections.map((x) => x.name), chorus = s.sections.filter((x) => x.name === 'chorus'), many = (x) => s.notes(x.at, x.at + x.beats).length / x.beats
    assert.equal(names[0], 'intro', s.name); assert.equal(names.at(-1), 'ending'); for (const n of ['verse', 'chorus', 'break']) assert.ok(names.includes(n), `${s.name} has no ${n}`)
    assert.ok(chorus.length > 1 && chorus.at(-1).level > chorus[0].level); assert.ok(many(chorus.at(-1)) > many(s.sections[0]), `${s.name}: the last chorus is no fuller than the intro`)
    assert.ok(s.seconds > 60 && s.seconds < 130, `${s.name} lasts ${s.seconds} s`); assert.ok(A.sticks(s) > 3.2, `${s.name} wanders: ${A.sticks(s)}`); assert.ok(s.notes(s.beats - s.meter).length > 3, `${s.name} has no last chord`)
  }
  assert.deepEqual(A.write({ seed: 9 }, 'jazz').notes(), A.write({ seed: 9 }, 'jazz').notes())
})
test('charts can be played by two thumbs on every level, and get harder', () => {
  const JACK = { easy: 0.45, normal: 0.2, hard: 0.16, expert: 0.09 }
  for (const s of album) for (const lanes of [3, 4, 5]) {
    let before = 0
    for (const level of A.LEVELS) {
      const l = A.makeChart(s, level, lanes), n = l.filter((x) => !x.avoid), where = `${s.name}, ${level}, ${lanes} lanes`; A.checkChart(l, s, lanes); assert.deepEqual(l, A.makeChart(s, level, lanes))
      const nps = n.length / s.seconds; assert.ok(nps > before, `${where}: not harder than the level before (${nps.toFixed(2)})`); before = nps
      const last = Array(lanes).fill(-9), at = new Map(); for (const x of n) { const t = s.time(x.t); assert.ok(t - last[x.lane] >= JACK[level] - 0.001, `${where}: beat ${x.t} comes ${(t - last[x.lane]).toFixed(2)} s after the last one on its lane`); last[x.lane] = s.time(x.t + (x.to === undefined ? x.d ?? 0 : 0)); at.set(x.t, (at.get(x.t) ?? 0) + 1) }
      assert.ok(Math.max(...at.values()) <= 2, `${where}: three at once`); for (let i = 0; i < lanes; i++) assert.ok(n.some((x) => x.lane === i), `${where}: lane ${i} is never used`)
      if (level === 'easy') assert.ok(n.every((x) => x.to === undefined && Math.abs(x.t - Math.round(x.t)) < 0.02), `${where}: off the beat`); assert.ok(n.some((x) => x.gold))
    }
  }
  const all = album.flatMap((s) => A.makeChart(s, 'hard', 4)); assert.ok(all.some((x) => x.avoid) && all.some((x) => x.to !== undefined) && all.some((x) => x.d && x.to === undefined))
})
test('a wrong chart is told what is wrong with it', () => {
  const s = album[0], wrong = (l, re) => assert.throws(() => A.checkChart(l, s, 4), re)
  wrong([{ t: 4, lane: 4 }], /lane 4[^]*0 to 3/); wrong([{ t: 4, lane: 0, d: 2 }, { t: 5, lane: 0 }], /still held/); wrong([{ t: 4, lane: 0, to: 1 }], /for how long/); wrong([{ t: 9999, lane: 0 }], /has \d+ beats/); wrong([{ t: 4, lane: 0, len: 2 }], /"len"/); wrong([{ t: -1, lane: 0 }], /beat/)
})
test('judging: windows, holds, slides, thorns, streak, power, health', () => {
  const s = { time: (b) => b / 2 }, seen = [], T = track([{ t: 2, lane: 0 }, { t: 4, lane: 1, d: 2 }, { t: 8, lane: 2, to: 3, d: 1 }, { t: 10, lane: 0, avoid: true }, { t: 12, lane: 1 }], s, 'normal', { tell: { hit: (n, how) => seen.push(how), miss: (n, why) => seen.push(why) } })
  T.press(0, 1.03); assert.deepEqual(seen, ['perfect']); T.release(0, 1.1); T.press(1, 2.08); assert.equal(seen[1], 'great'); T.tick(3.1, 0); assert.equal(T.notes[1].state, 2); T.press(2, 3.88); assert.equal(seen.at(-1), 'good'); T.release(2, 4.2); T.press(3, 4.5); assert.equal(seen.at(-1), 'perfect'); assert.equal(T.streak, 4)
  T.press(0, 5.01); assert.equal(seen.at(-1), 'avoid'); assert.equal(T.streak, 0); T.tick(6.2, 0); assert.equal(seen.at(-1), 'late'); assert.deepEqual(T.counts, { perfect: 2, great: 1, good: 1, miss: 1 }); assert.ok(Math.abs(T.late) < 0.02 && !T.full)
  let down = 0; const M = track(Array.from({ length: 60 }, (_, i) => ({ t: i + 1, lane: i % 4 })), s, 'hard', { mortal: true, tell: { down: () => down++ } }); for (let t = 0; t < 20; t += 1 / 60) M.tick(t, 1 / 60); assert.equal(down, 1); assert.ok(M.out)
})
test('a computer player at full skill hits every note of every song to the millisecond, a weak one does not', () => {
  for (const s of album) { const T = track(A.makeChart(s, 'expert', 4), s, 'expert'), G = new A.Ghost(T, 1, new A.Rng(3)); for (let t = -1; t < s.seconds + 1; t += 1 / 60) { G.tick(t); T.tick(t, 1 / 60) } assert.equal(T.counts.miss, 0, s.name); assert.ok(T.full && T.final === 1 && T.late === 0) }
  const s = album[2], T = track(A.makeChart(s, 'normal', 4), s), G = new A.Ghost(T, 0.6, new A.Rng(3)); for (let t = -1; t < s.seconds + 1; t += 1 / 60) { G.tick(t); T.tick(t, 1 / 60) } assert.ok(T.final > 0.5 && T.final < 0.93, String(T.final))
})
test('the time of a press survives in one byte of a step', () => { for (let i = 0; i < 400; i++) { const now = i * 0.217, t = now - (i % 40) / 100; assert.ok(Math.abs(A.unpack(A.pack(t), now) - t) <= 0.00101, `${t} at ${now}`) } })
test('a delay is the middle of the taps, whatever a few of them do', () => { const m = A.middle([31, 28, 35, 30, 190, 33, -120]); assert.equal(m.at, 31); assert.ok(m.off < 6) })

const G = `rhythm: { songs: ['Tin Parade', { style: 'techno', seed: 4, name: 'My Own' }], lanes: 4 }, players: { max: 2 }`
test('a whole song is played and won by script, without sound and faster than real time; the record is kept', async () => {
  const s = await play(`const r = g.rhythm(); g.state.seen = {}; for (const k of ['beat', 'bar', 'section', 'hit', 'streak', 'power']) g.on(k, () => { g.state.seen[k] = (g.state.seen[k] ?? 0) + 1 })\nr.play(1)`, { config: G })
  await s.run(30); assert.deepEqual(await s.eval((g) => [g.rhythm.now.tracks[0].counts.miss, Math.abs(g.beat - g.rhythm.now.beat) < 0.01, g.rhythm.now.song.name]), [0, true, 'Tin Parade']); await s.run(60)
  const r = await s.eval((g) => ({ won: g.won, seen: g.state.seen, end: g.rhythm.now.song.beats, menu: g.config.menu.levels.map((l) => l.id), keys: g.inputs.actions.map((a) => a.name) })); assert.ok(r.won); for (const k of ['beat', 'bar', 'section', 'hit', 'streak', 'power']) assert.ok(r.seen[k] > 0, k); assert.deepEqual(r.menu, ['tin_parade', 'my_own']); assert.deepEqual(r.keys, ['lane1', 'lane2', 'lane3', 'lane4', 'power'])
  await s.eval((g) => { g.go('play', { level: 'my_own', difficulty: 'hard' }) }); await s.run(1); assert.deepEqual(await s.eval((g) => [g.rhythm.now.song.name, g.rhythm.now.level]), ['My Own', 'hard']); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('presses through the input: the player hits, misses, lights the power, and the song comes back after a pause', async () => {
  const s = await play(`const r = g.rhythm(); g.update(() => { const l = r.tracks[0].notes.filter((n) => n.state === 0 && !n.avoid && Math.abs(n.at - r.time - 1 / 60) <= 0.0084); if (l.length && !g.state.lazy) g.input.set({ press: l.map((n) => 'lane' + (n.lane + 1)) }) })`, { config: G })
  await s.run(16); const a = await s.eval((g) => { const T = g.rhythm.now.tracks[0]; T.charge = 0.6; g.input.set({ press: ['power'] }); return [T.counts, T.late, g.rhythm.now.time] }); assert.ok(a[0].perfect > 12 && a[0].miss === 0, JSON.stringify(a[0])); assert.ok(Math.abs(a[1]) < 0.009)
  await s.run(0.1); const w = await s.eval((g) => [g.rhythm.now.tracks[0].power, g.rhythm.now.tracks[0].multiplier, g.rhythm.now.tracks[0].charge]); assert.ok(w[0] > 0 && w[1] >= 2, String(w))
  await s.eval((g) => { g.paused = true; __geco.draw(); g.paused = false; g.state.lazy = true }); await s.run(0.1); const t = await s.eval((g) => g.rhythm.now.time); assert.ok(t < a[2] - 1, `${t} after ${a[2]}`); await s.run(9); const b = await s.eval((g) => [g.rhythm.now.tracks[0].counts, g.rhythm.now.tracks[0].streak]); assert.ok(b[0].perfect >= a[0].perfect && b[0].miss > 3 && b[1] === 0); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a song without power has no button for it, and plays', async () => {
  const s = await play('g.rhythm()', { config: `rhythm: { songs: ['Neon Harbour'], power: false }` }), at = () => s.eval((g) => g.rhythm.now.time), was = await at(); await s.run(1)
  assert.ok(await at() > was + 0.9); assert.equal(await s.eval((g) => g.inputs.index.has('power')), false); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('two at one machine: against each other, and together with the tune and the drums', async () => {
  const s = await play('g.rhythm()', { config: G, tool: { params: { players: 2 } } }); await s.eval((g) => { g.rhythm.now.play(1, 0); g.rhythm.now.play(0.5, 1) }); await s.run(95)
  assert.deepEqual(await s.eval((g) => [g.over, g.rhythm.now.tracks.length, g.rhythm.now.tracks[0].score > g.rhythm.now.tracks[1].score]), [true, 2, true]); await s.eval((g) => g.go('play', { players: 2, mode: 'together' })); await s.run(1)
  const n = await s.eval((g) => g.rhythm.now.tracks.map((t) => t.notes.map((n) => n.t + ':' + n.lane).join())); assert.notEqual(n[0], n[1]); assert.ok(await s.eval((g) => g.rhythm.now.together)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('mistakes are answered with a fix', async () => {
  const s = await play(`for (const f of [() => g.song('Neon Harbor'), () => g.song({ style: 'jaz' }), () => g.song({ track: 'nothing_here' }), () => g.rhythm({ level: 'hrad' }), () => g.rhythm({ part: 'solo' }), () => g.rhythm({ chart: [{ t: 1, lane: 7 }] })]) try { f() } catch (e) { (g.state.e ??= []).push(e.message) }`, { config: G })
  const e = await s.eval((g) => g.state.e); [/no song called[^]*Neon Harbour/, /no such style[^]*jazz/, /no such recording/, /hrad[^]*hard/, /solo[^]*chorus/, /lane 7[^]*0 to 3/].forEach((re, i) => assert.match(e[i], re)); await s.close()
  const p = await play('try { g.rhythm() } catch (e) { g.state.e = e.message }'); assert.match(await p.eval((g) => g.state.e), /rhythm: true/); await p.close()
})
test('any game has the beat of its music, and anybody dances to it', async () => {
  const s = await play(`g.music({ style: 'funk', tempo: 120 }); g.plane({ size: 20 }); const c = g.creature('fox', { pos: [0, 2] }), b = g.box({ pos: [2, 2] }); g.dance([c, b]); g.state.n = 0; g.state.on = 0; g.on('beat', () => g.state.n++); g.update(() => { if (g.onBeat(0.05)) g.state.on++ })`)
  await s.run(10); const r = await s.eval((g) => [g.state.n, g.beat, g.state.on]); assert.ok(r[0] >= 20 && r[0] <= 21, String(r[0])); assert.ok(Math.abs(r[1] - 20) < 0.1); assert.ok(r[2] > 90 && r[2] < 150, String(r[2])); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the build finds tempo, beats and notes of a recording of the game\'s own', async () => {
  const sr = 22050, bpm = 124, first = 0.4, n = sr * 24, wav = Buffer.alloc(44 + n * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40)
  const x = new Float64Array(n), hit = (t, f, dec, noise, v) => { const i = Math.round(t * sr); for (let k = 0; k < sr * 0.15 && i + k < n; k++) x[i + k] += v * Math.exp(-k / sr * dec) * Math.min(1, k / 20) * (Math.sin(2 * Math.PI * f * k / sr) * (1 - noise) + ((k * 7919 + i) % 2003 / 1001 - 1) * noise) }
  for (let b = 0; first + b * 60 / bpm < 23.5; b++) { const t = first + b * 60 / bpm; if (b % 4 === 0) hit(t, 60, 20, 0, 0.8); else if (b % 2 === 0) hit(t, 60, 20, 0, 0.4); else hit(t, 200, 30, 0.7, 0.4); hit(t + 30 / bpm, 800, 60, 0.9, 0.2) } x.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 30000), 44 + i * 2))
  const s = await play('g.rhythm().play(1)', { config: `rhythm: { songs: [{ track: 'my_tune' }] }`, files: { 'assets/music/my_tune.wav': wav } }), r = await s.eval((g) => { const S = g.rhythm.now.song; return [S.bpm, S.found.beat, S.notes().length, g.rhythm.chart(S, 'normal').length] })
  assert.ok(Math.abs(r[0] - bpm) < 0.05, `${r[0]} bpm`); const beats = (r[1] - first) * bpm / 60; assert.ok(Math.abs(beats - Math.round(beats)) * 60 / bpm < 0.006, `the beat is ${beats} beats off`); assert.ok(r[2] > 60 && r[3] > 20); await s.run(30); assert.ok(await s.eval((g) => g.won)); await s.close()
})
test('in real time, with the sound running, a key pressed when a note is heard is judged to the millisecond', async () => {
  const s = await play('g.rhythm()', { config: G, live: true }), P = s.page; await P.mouse.click(3, 3); await P.waitForFunction(() => window.__geco?.g?.rhythm?.now?.time > 1, null, { timeout: await patience(60000) })
  await P.evaluate(() => {
    const g = __geco.g, R = g.rhythm.now, c = g.audio.ctx, K = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], T = R.tracks[0], key = (k, l) => window.dispatchEvent(new KeyboardEvent(k, { code: K[l], bubbles: true })); window.off = []; g.on('hit', (h) => window.off.push(h.off)); let i = T.notes.findIndex((n) => n.at > R.time + 0.4)
    const spin = () => { const n = T.notes[i], h = R.heard(performance.now()); if (n && h >= n.at - 0.014) { const until = performance.now() + (n.at - h) * 1000; while (performance.now() < until); key('keydown', n.lane); setTimeout(() => key('keyup', n.lane), Math.max(60, (n.end - n.at) * 1000)); i++ } setTimeout(spin, 1) }; spin(); void c
  })
  await P.waitForFunction(() => window.off.length >= 8, null, { timeout: await patience(60000) }); const off = (await P.evaluate(() => window.off)).map((x) => x * 1000).sort((a, b) => Math.abs(a) - Math.abs(b)); assert.ok(Math.abs(off[off.length >> 1]) < 8, `half of the presses are off by more than ${off[off.length >> 1].toFixed(1)} ms`)
  // Two thumbs anywhere in the lanes' share of the screen, and one that slides over to the next lane.
  const down = (want) => P.waitForFunction((w) => { return __geco.g.rhythm.now.tracks[0].down.map(Number).join('') === w }, want, { timeout: patienceMs }), patienceMs = await patience(20000), send = (l) => P.evaluate((l) => { const r = __geco.g.root.getBoundingClientRect(); for (const [k, id, x] of l) __geco.g.root.querySelector('canvas').dispatchEvent(new PointerEvent(k, { pointerId: id, pointerType: 'touch', clientX: r.left + r.width * x, clientY: r.top + r.height * 0.8, bubbles: true, isPrimary: id === 5 })) }, l)
  await P.waitForFunction(() => { const T = __geco.g.rhythm.now.tracks[0]; return !T.down.some(Boolean) && !__geco.g.rhythm.now.over }, null, { timeout: patienceMs }); await P.evaluate(() => { __geco.g.rhythm.now.tracks[0].notes.length = 0 }); await P.waitForTimeout(300); await send([['pointerdown', 5, 0.1], ['pointerdown', 6, 0.9]]); await down('1001'); await send([['pointermove', 5, 0.35]]); await down('0101'); await send([['pointerup', 5, 0.35], ['pointerup', 6, 0.9]]); await down('0000')
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('road, ring and wall are drawn on a phone, for one and for two', async () => {
  for (const [look, lanes, players] of [['road', 4, 1], ['ring', `'arrows'`, 1], ['fall', 5, 2]]) {
    const s = await play(`const r = g.rhythm({ look: '${look}' }); r.play(1); r.skip(40)`, { sees: true, page: { width: 480, height: 270 }, config: `rhythm: { songs: ['Neon Harbour'], lanes: ${lanes} }, players: { max: 2 }`, tool: { params: { players } } }); await s.run(4)
    const seen = await s.eval(async (g) => { const c = document.createElement('canvas'); c.width = 48; c.height = 27; __geco.draw(); await window.__flat?.(); const x = c.getContext('2d'); x.drawImage(g.render.canvas, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data; let lit = 0, all = new Set(); for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] > 300) lit++; all.add((d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5)) } return [lit, all.size] })
    assert.ok(seen[0] > 25 && seen[1] > 20, `${look}: ${seen}`); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
