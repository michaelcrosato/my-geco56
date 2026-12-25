// The notes of ./geco check, beyond errors: what is said of the facts, and above all what is not. No browser is needed for most of it.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../tools/build.mjs'
import { bareCode, goals, grows, idleThings, lateThings, ownHands, sounds } from '../tools/critic.mjs'

const dirs = []; test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
const file = (text) => { const dir = path.join(ROOT, '.cache', 'tests', `notes-${process.pid}-${dirs.length}`); dirs.push(dir); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, text); return f }, code = (text) => bareCode([file(text)])
const page = (o = {}) => ({ sounds: [], late: [], goals: [], actions: [], options: [], picks: [], numbers: [], words: [], ...o }), said = (l) => l.map(([what]) => what)

test('a game that listens itself is noticed, with the keys that its code names; one that only speaks of them is not', () => {
  const own = (text, config = {}) => ownHands({ files: [file(text)], config })
  const a = own(`addEventListener('keydown', (e) => { if (e.code === 'KeyJ' || e.code === "ArrowUp") hit() }) // or 'KeyZ'`); assert.match(a.why, /its own listeners in .*main\.ts:1/); assert.deepEqual(a.codes, ['KeyJ', 'ArrowUp'])
  assert.equal(own('game({ menu: false })', { menu: false }).why, 'menu: false'); assert.equal(own('game({})', { controls: ['jump'] }), undefined); assert.equal(own('// keydown: "keydown" is a word\ngame({})'), undefined)
})
test('sounds: silent, late, out of reach and swallowed by a menu; not those that grow, loop, fade or are heard after all', () => {
  const take = (top, after = 0, long = 1, key = 'sfx:x') => ({ key, top, after, long }), s = (name, o) => ({ name, n: 3, heard: 3, held: 0, near: 0, loops: false, takes: [take(0.3)], ...o })
  const text = ['good', 'mute', 'bell', 'riser_1', 'fades', 'far', 'menu', 'both', 'soft', 'hum'].map((x) => `g.sfx('${x}')`).join('\n')
  const out = sounds([page({ sounds: [s('good'), s('mute', { takes: [take(0.0004)] }), s('bell', { takes: [take(0.4, 2, 5)] }), s('riser_1', { takes: [take(0.4, 2, 5)] }), s('fades', { fades: true, takes: [take(0.4, 2, 5)] }), s('hum', { loops: true, takes: [take(0.4, 2, 5)] }), s('far', { heard: 0, near: 2, far: 3, range: 4 }), s('menu', { heard: 0, held: 3 }), s('both', { heard: 0, near: 1, far: 2, range: 3 }), s('soft', { heard: 0, soft: 0.01 }), s('footstep_grass', { heard: 0, near: 9, far: 1, range: 12 })] }), page({ sounds: [s('both')] })], code(text))
  assert.deepEqual(said(out).map((x) => /"(\w+)"/.exec(x)[1]), ['mute', 'bell', 'far', 'menu', 'soft']); assert.match(out[0][0], /main\.ts:2\) is silent: it never gets louder than -68 dB/); assert.match(out[1][0], /heard 2\.0 s after/); assert.match(out[2][0], /3 m from it: its range of 4 m/); assert.match(out[3][1], /bus: 'ui'/)
})
test('what is drawn first in the middle of play is told once, with the thing that wore it; the title does not count', () => {
  assert.deepEqual(lateThings([page()]), []); const [[what, fix], ...rest] = lateThings([page({ late: [{ name: 'lava', at: 8.2, of: 'boss', scene: 'play' }, { name: 'sky', at: 2, scene: 'title' }] }), page({ late: [{ name: 'lava', at: 9, of: 'boss', scene: 'play' }, { name: 'glass', at: 3.1, scene: 'play' }] })])
  assert.equal(rest.length, 0); assert.match(what, /^2 things are drawn for the first time.*what wears "glass" at 3 s, "boss" \(lava\) at 8 s/); assert.match(fix, /g\.prepare/)
})
test('actions, choices, numbers and listeners that nothing reads or sends; and where a doubt is left, nothing', () => {
  const src = `import { game, tune } from 'geco'\nconst T = tune({ run: 5, gravity: 27, guard: { sight: 9 } })\ngame({ controls: ['zap', 'jump', 'whistle', 'attack'], menu: { options: { pace: ['Slow', 'Fast'], fog: false }, picks: { car: ['red'], hat: ['cap'] } }, play(g) { if (g.input.pressed('jump')) go(T.run, T.guard.sight, g.player.data.hat); if (g.option('fog')) mist()\n g.on('boss_ded', end); g.on('hurt', cry); g.on('won', done); g.emit('won') } })`
  const f = page({ actions: ['zap', 'whistle', 'attack'], options: ['pace'], picks: ['car', 'hat'], numbers: ['gravity', 'guard.sight'] }), config = { controls: ['zap', 'jump', 'whistle', 'attack'] }
  const out = idleThings([f, f], code(src), config); assert.equal(out.length, 5, said(out).join('\n')); assert.match(out[0][0], /^Nothing listens to the actions "zap", "whistle", "attack", but they have a key/); assert.match(out[1][0], /The choice "pace"/); assert.match(out[2][0], /choose as "car"/); assert.match(out[3][0], /Nobody reads "gravity" of tune\(\): its slider does nothing/); assert.match(out[4][0], /main\.ts:4 listens to "boss_ded", which nobody sends/)
  assert.deepEqual(idleThings([{ ...f, picks: ['hat'] }, page({ picks: ['hat'] })], code(src.replace("g.on('boss_ded', end); ", '')), config), [], 'somebody asked in another run')
  // A sword that comes later, a name put together, a listener for what is sent under a name made up while the game runs.
  assert.deepEqual(idleThings([page({ actions: ['attack', 'reload', 'drift'] })], code("game({ controls: ['attack', 'reload', 'drift'] }); if (level > 3) { hero.fight = {}; hero.arm('pistol') }"), { controls: ['attack', 'reload', 'drift'] }), [])
  assert.deepEqual(idleThings([page()], code("g.on('wave_3', x); g.emit('wave_' + n)")), []); assert.deepEqual(idleThings([page()], code("const E = ['found']; g.on('found', x); for (const e of E) g.hero.emit(e)")), [])
})
test('rounds: only what grows with every one of them is told, and where it comes from', () => {
  const round = (i, o = {}) => ({ shapes: 40, pictures: 12, 'megabytes of pictures': 9, page: { '<div class="ui-root">': 1 }, ears: [], sounds: 0, heap: 60 + (i % 2) * 3, ...o }), rounds = (f = () => ({})) => Array.from({ length: 6 }, (_, i) => round(i, f(i)))
  assert.deepEqual(grows(rounds(), {}), []); assert.deepEqual(grows(rounds((i) => ({ shapes: 40 + Math.min(i, 3) * 9, heap: 60 + Math.min(i, 2) * 30 })), {}), [], 'what is made once and kept'); assert.deepEqual(grows([], {}), [])
  assert.match(grows(rounds((i) => ({ shapes: 40 + i * 2 })), {})[0][0], /The graphics card keeps more with every round: shapes 40, 42, 44/); assert.match(grows(rounds((i) => ({ page: { '<p class="score">': i + 1 } })), {})[0][0], /leaves <p class="score"> behind on the page \(1, 2, 3, 4, 5, 6 in 6 rounds\)/); assert.match(grows(rounds((i) => ({ heap: 60 + i * 5 })), {})[0][0], /more memory with every round: 60, 65/)
})
test('a goal that names somebody far away is told how to point there', () => { const [[what, fix]] = goals([page({ goals: [{ text: 'Talk to the *harbourmaster*', of: 'harbourmaster', who: 'Harbourmaster', far: 40 }] })]); assert.match(what, /40 m away and not on the screen/); assert.match(fix, /\{ of: 'harbourmaster' \}/) })
