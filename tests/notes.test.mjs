// The notes of ./geco check, beyond errors: what is said of the facts, and above all what is not. No browser is needed for most of it.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { bare } from '../tools/bare.mjs'
import { closeBrowser } from '../tools/browser.mjs'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { bareCode, doubles, drawing, fills, goals, grows, idleThings, lateThings, ownHands, playRounds, sounds, unkept } from '../tools/critic.mjs'
import { compile, openPlay } from '../tools/session.mjs'

const dirs = []; test.after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
const file = (text) => { const dir = path.join(ROOT, '.cache', 'tests', `notes-${process.pid}-${dirs.length}`); dirs.push(dir); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, text); return f }, code = (text) => bareCode([file(text)])
const page = (o = {}) => ({ sounds: [], late: [], goals: [], actions: [], options: [], picks: [], numbers: [], ears: [], words: [], ...o }), said = (l) => l.map(([what]) => what)

test('a game that listens itself is noticed, with the keys that its code names; one that only speaks of them is not', () => {
  const own = (text, config = {}) => ownHands({ files: [file(text)], config })
  const a = own(`addEventListener('keydown', (e) => { if (e.code === 'KeyJ' || e.code === "ArrowUp") hit() }) // or 'KeyZ'`); assert.match(a.why, /its own listeners in .*main\.ts:1/); assert.deepEqual(a.codes, ['KeyJ', 'ArrowUp'])
  assert.equal(own('game({ menu: false })', { menu: false }).why, 'menu: false'); assert.equal(own('game({})', { controls: ['jump'] }), undefined); assert.equal(own('// keydown: "keydown" is a word\ngame({})'), undefined)
})
test('only a display that a game uses is filled to the brim', () => {
  const usual = ['goal', 'timer', 'hint', 'toast', 'say', 'prompt', 'popup']; assert.equal(fills('<div class="my-hud"> .hud{color:red} .hud.on:not(.x){} this.hud'), null, 'the word alone is nothing'); assert.deepEqual(fills("g.hud.goal('Go')"), usual); assert.deepEqual(fills("const { hud } = g; hud.bar('health', hero)"), usual); assert.deepEqual(fills("p.hud?.toast('x')"), usual); assert.deepEqual(fills("g.say(owl, 'Hoo')"), ['say']); assert.equal(fills("g.hud.goal('Go'); g.hud.boss(dragon)"), undefined, 'a boss has a bar, and only then is one tried')
})
test('sounds: silent, late, out of reach and swallowed by a menu; not those that grow, loop, fade or are heard after all', () => {
  const take = (top, after = 0, swells = false) => ({ key: 'sfx:x', top, after, long: 5, swells }), s = (name, o) => ({ name, n: 3, heard: 3, held: 0, near: 0, loops: false, takes: [take(0.3)], ...o })
  const text = ['good', 'mute', 'bell', 'riser_1', 'fades', 'far', 'menu', 'both', 'soft', 'hum'].map((x) => `g.sfx('${x}')`).join('\n')
  const out = sounds([page({ sounds: [s('good'), s('mute', { takes: [take(0.0004)] }), s('bell', { takes: [take(0.4, 2)] }), s('riser_1', { takes: [take(0.4, 0.4, true)] }), s('fades', { fades: true, takes: [take(0.4, 2)] }), s('hum', { loops: true, takes: [take(0.4, 2)] }), s('far', { heard: 0, near: 2, far: 3, range: 4 }), s('menu', { heard: 0, held: 3 }), s('both', { heard: 0, near: 1, far: 2, range: 3 }), s('soft', { heard: 0, soft: 0.01 }), s('footstep_grass', { heard: 0, near: 9, far: 1, range: 12 })] }), page({ sounds: [s('both')] })], code(text))
  assert.deepEqual(said(out).map((x) => /"(\w+)"/.exec(x)[1]), ['mute', 'bell', 'far', 'menu', 'soft']); assert.match(out[0][0], /main\.ts:2\) is silent: it never gets louder than -68 dB/); assert.match(out[1][0], /heard 2\.0 s after/); assert.match(out[2][0], /3 m from it: its range of 4 m/); assert.match(out[3][1], /bus: 'ui'/)
})
test('what is drawn first in the middle of play is told once, with the thing that wore it; the title does not count', () => {
  assert.deepEqual(lateThings([page()], []), []); const [[what, fix], ...rest] = lateThings([page({ late: [{ name: 'lava', at: 8.2, of: 'boss', scene: 'play' }, { name: 'sky', at: 2, of: 'sky', scene: 'title' }, { name: 'ribbons', at: 2, scene: 'play' /* a trail that the engine draws */ }, { name: 'plain', at: 4, of: 'pickup', scene: 'play' /* a kit has put it there */ }] }), page({ late: [{ name: 'lava', at: 9, of: 'boss', scene: 'play' }, { name: 'glass', at: 3.1, of: 'jar', scene: 'play' }] })], code("g.box({ name: 'jar' }); g.creature('wolf', { tag: 'boss' })"))
  assert.equal(rest.length, 0); assert.match(what, /^2 things are drawn for the first time.*"jar" \(glass\) at 3 s, "boss" \(lava\) at 8 s/); assert.match(fix, /g\.prepare/)
})
test('actions, choices, numbers and listeners that nothing reads or sends; and where a doubt is left, nothing', () => {
  const src = `import { game, tune } from 'geco'\nconst T = tune({ run: 5, gravity: 27, guard: { sight: 9 } })\ngame({ controls: ['zap', 'jump', 'whistle', 'attack'], menu: { options: { pace: ['Slow', 'Fast'], fog: false }, picks: { car: ['red'], hat: ['cap'] } }, play(g) { if (g.input.pressed('jump')) go(T.run, T.guard.sight, g.player.data.hat); if (g.option('fog')) mist()\n g.on('boss_ded', end); g.on('hurt', cry); g.on('won', done); g.emit('won') } })`
  const f = page({ actions: ['zap', 'whistle', 'attack', 'strum' /* a kit has brought it */], options: ['pace', 'two'], picks: ['car', 'hat'], numbers: ['gravity', 'guard.sight'], ears: ['boss_ded', 'hurt', 'won'] }), config = { controls: ['zap', 'jump', 'whistle', 'attack'] }
  const out = idleThings([f, f], code(src), config); assert.equal(out.length, 5, said(out).join('\n')); assert.match(out[0][0], /^Nothing listens to the actions "zap", "whistle", "attack", but they have a key/); assert.match(out[1][0], /The choice "pace"/); assert.match(out[2][0], /choose as "car"/); assert.match(out[3][0], /Nobody reads "gravity" of tune\(\): its slider does nothing/); assert.match(out[4][0], /main\.ts:4 listens to "boss_ded", which nobody sends/)
  assert.deepEqual(idleThings([{ ...f, picks: ['hat'] }, page({ picks: ['hat'] })], code(src.replace("g.on('boss_ded', end); ", '')), config), [], 'somebody asked in another run')
  assert.match(idleThings([page({ options: ['pace'] })], code("game({ menu: { options: { pace: ['Slow'] } }, *play(g, { level, pace = 'Slow' }) { run(pace) } })"))[0][1], /does not get options.*const pace = g\.option\('pace'\)/)
  // A sword that comes later, a name put together, a listener for what is sent under a name made up while the game runs.
  assert.deepEqual(idleThings([page({ actions: ['attack', 'reload', 'drift'] })], code("game({ controls: ['attack', 'reload', 'drift'] }); if (level > 3) { hero.fight = {}; hero.arm('pistol') }"), { controls: ['attack', 'reload', 'drift'] }), [])
  assert.deepEqual(idleThings([page({ ears: ['wave_3'] })], code("g.on('wave_3', x); g.emit('wave_' + n)")), []); assert.deepEqual(idleThings([page({ ears: ['won'] })], code("hub.on('time-up', x)")), [], 'an object of the game\'s own'); assert.deepEqual(idleThings([page({ ears: ['found'] })], code("const E = ['found']; g.on('found', x); for (const e of E) g.hero.emit(e)")), [])
})
test('rounds: only what grows with every one of them is told, and where it comes from', () => {
  const round = (i, o = {}) => ({ shapes: 40, pictures: 12, 'megabytes of pictures': 9, page: { '<div class="ui-root">': 1 }, ears: [], sounds: 0, heap: 60 + (i % 2) * 3, ...o }), rounds = (f = () => ({})) => Array.from({ length: 6 }, (_, i) => round(i, f(i)))
  assert.deepEqual(grows(rounds(), {}), []); assert.deepEqual(grows(rounds((i) => ({ shapes: 40 + Math.min(i, 3) * 9, heap: 60 + Math.min(i, 2) * 30 })), {}), [], 'what is made once and kept'); assert.deepEqual(grows(rounds((i) => ({ heap: [43, 48, 52, 55, 57, 58.6][i] })), {}), [], 'what fills up'); assert.deepEqual(grows([], {}), [])
  assert.match(grows(rounds((i) => ({ shapes: 40 + i * 2 })), {})[0][0], /The graphics card keeps more with every round: shapes 40, 42, 44/); assert.match(grows(rounds((i) => ({ page: { '<p class="score">': i + 1 } })), {})[0][0], /leaves <p class="score"> behind on the page \(1, 2, 3, 4, 5, 6 in 6 rounds\)/); assert.match(grows(rounds((i) => ({ heap: 60 + i * 5 })), {})[0][0], /more memory with every round: 60, 65/)
})
test('a goal that names somebody far away is told how to point there', () => { const [[what, fix]] = goals([page({ goals: [{ text: 'Talk to the *harbourmaster*', of: 'harbourmaster', who: 'Harbourmaster', far: 40 }] })]); assert.match(what, /40 m away and not on the screen/); assert.match(fix, /\{ of: 'harbourmaster' \}/) })
test('what g.frame changes of a world that several machines share is told with its line; the picture of a thing may move, and a game for one machine may do as it likes', async () => {
  const look = async (players) => {
    const b = await buildGame(findGame(path.dirname(file(`import { game } from 'geco'
game({ title: 'Frames', controls: ['jump'], players: ${players}, play(g) {
  const crate = g.box({ name: 'Crate', pos: [2, 1, 2], body: 'none' }), lamp = g.box({ name: 'Lamp', pos: [-2, 1, 2], body: 'none' }); g.update(() => { lamp.pos.y = 1 + Math.sin(g.time) })
  g.frame(() => { lamp.object.rotation.y = g.time })
  g.frame(() => { crate.yaw = g.time })
  g.frame(() => { if (g.range(0, 1) > 2) g.win() })
} })`)))), s = await openPlay(b, { sees: false, tool: { scene: 'play', quality: 'low', lenient: true } }); assert.equal(s.state, 'ready', JSON.stringify(await s.problems())); await s.page.evaluate(() => { window.__gecoWatch(); window.__gecoCritic() })
    const r = await s.pilot(await compile('await t.wait(1)', 'x.js')); assert.equal(r.error, undefined, JSON.stringify(r.error)); const found = await s.page.evaluate(() => window.__gecoFound()); await s.close(); return drawing([found], b)
  }
  const [[what, fix], ...rest] = await look('{ max: 2, online: true }'); assert.equal(rest.length, 0); assert.match(what, /main\.ts:5 turns "Crate"/); assert.match(what, /main\.ts:6 rolls the dice of the game/); assert.doesNotMatch(what, /Lamp/); assert.match(fix, /g\.update.*e\.object.*Math\.random/)
  assert.deepEqual(await look('{ max: 2 }'), [])
})
test('two actions on one key are named when somebody listens to both at the same moment, not where only one of them is meant: on foot or at the wheel, by what is near, by what the game asks for', async () => {
  const critic = fs.readFileSync(path.join(ROOT, 'tools', 'critic.js'), 'utf8'), look = async (controls, code, then, o) => { const s = await bare(`g.plane({ size: 300, mat: 'olive' }); const h = g.state.h = g.character('ranger_f', { control: true, hp: 50, fight: true, skills: true }); ${code}`, { config: `controls: ${controls}`, ...o }); vm.runInThisContext(critic); window.__gecoCritic(); await s.run(0.5); await then?.(s.g, s.run); const { twice } = window.__gecoFound(); assert.deepEqual(s.errors(), []); await s.close(); return [{ twice }] }
  const [[what, fix], ...rest] = doubles(await look("{ hero: true, roll: 'Q', attack: { key: ['mouse0', 'G'], pad: 'x' }, eat: { key: ['Q', 'G'], pad: 'x' } }", "g.update(() => { if (g.input.pressed('eat')) h.heal(5) })")); assert.equal(rest.length, 0)
  assert.match(what, /"roll" and "eat" are both on Q, "attack" and "eat" are both on G and X on a controller/); assert.match(fix, /eat: \{ key: 'V' \} is free.*if \(driving\) … g\.input\.pressed\('roll'\) … else … g\.input\.pressed\('eat'\)/)
  assert.deepEqual(doubles(await look("{ hero: true, attack: 'mouse0', interact: 'mouse0', honk: 'F', talk: 'F' }", "g.use(g.box({ pos: [0, 0.4, 1.2], size: 0.8 }), { label: 'Open', run() {} }); g.update(() => { if (h.pos.x > 5) g.input.pressed('honk'); else g.input.pressed('talk') }); void g.hud.hint('[honk] to be heard')", async (g, run) => { g.state.h.pos.set(9, 0, 9); await run(0.5) })), [])
  for (const kind of ['car', 'tank', 'heli', 'plane']) assert.deepEqual(doubles(await look(`vehicleControls('${kind}', { hero: true, bag: true, attack: true, look: true })`, `g.bag({ start: { apple: 3 } }); const v = g.state.v = g.vehicle('${kind}', { pos: [4, 3] }); g.use(v, { label: 'In', when: () => !v.rider, run: (who) => v.enter(who) })`, async (g, run) => { const { h, v } = g.state; v.enter(h); await run(1); v.leave(); await run(0.6) }, { imports: 'vehicleControls' })), [], kind)
})
test('all of it in a running game: what is wrong is found where it happens, and the same game without its faults is left in peace', async () => {
  const look = async (src) => {
    const b = await buildGame(findGame(path.dirname(file(src)))), s = await openPlay(b, { sees: false, tool: { scene: 'play', quality: 'low', lenient: true } }); assert.equal(s.state, 'ready', JSON.stringify(await s.problems())); await s.page.evaluate(() => { window.__gecoWatch(); window.__gecoCritic() })
    const r = await s.pilot(await compile('await t.wait(0.5); await t.mash(13)', 'x.js')); assert.equal(r.error, undefined, JSON.stringify(r.error)); const found = await s.page.evaluate(() => window.__gecoFound()), cut = await s.page.evaluate(() => window.__gecoAudit().out.filter((x) => /outside of the screen/.test(x)).map((x) => x.split('|')[0])), rounds = await playRounds(s, 'play', {}); assert.equal(rounds.error, undefined, JSON.stringify(rounds.error)); await s.close()
    const code = bareCode(b.files), out = [...lateThings([found], code), ...sounds([found], code), ...goals([found]), ...idleThings([found], code, b.config), ...unkept([found]), ...grows(rounds.out, b)]; return { words: found.words, cut, notes: out.map(([a, fix]) => `${a} | ${fix}`) }
  }
  const bad = `import { game, THREE, tune } from 'geco'
const T = tune({ pace: 1, weight: 3 })
game({ title: 'Flawed', controls: ['jump', 'zap'], sounds: { hush: { wave: 'sine', freq: 440, seconds: 0.3, volume: 0.002 }, gong: { layers: [{ wave: 'sine', freq: 200, seconds: 0.4, delay: 0.8 }] }, tick: { wave: 'square', freq: 700, seconds: 0.1 }, drone: { wave: 'sine', freq: 90, seconds: 1, loop: true } }, menu: { options: { fog: ['Thin', 'Thick'] } },
play(g) {
  g.plane({ size: [120, 0, 120], mat: 'olive' }); const hero = g.character('ranger_f', { control: true, pos: [0, 0], camera: 'iso' }); g.box({ name: 'Harbourmaster', tag: 'harbourmaster', pos: [50, 1, 0] })
  g.every(1.5, () => { g.sfx('hush'); g.sfx('gong'); g.sfx('tick', { at: hero.pos, range: 2 }) }); g.hud.goal('Talk to the *harbourmaster*'); hero.speed = 4 * T.pace
  const horn = document.createElement('div'); horn.dataset.solid = ''; horn.style.cssText = 'position:absolute;right:20px;top:200px;width:90px;height:90px;color:#fff;font-size:15px'; horn.innerHTML = '<b style="position:absolute;inset:0;display:grid;place-items:center">36</b><span style="position:absolute;left:4px;bottom:0">Horn</span>'; g.root.append(horn); g.onEnd(() => horn.remove())
  for (const [at, name] of [['right:-70px;top:320px', 'Rest'], ['right:0;top:400px;transform:translateX(60%)', 'Drawer']]) { const e = document.createElement('div'); e.style.cssText = 'position:absolute;width:140px;height:44px;pointer-events:auto;background:#345;' + at; e.innerHTML = '<button aria-label="' + name + '" style="position:absolute;right:4px;top:4px;width:40px;height:36px"><svg width="12" height="12"><rect width="4" height="12"/></svg></button>'; g.root.append(e) }
  const hum = g.sfx('drone', { loop: true, volume: 0 }); g.after(1, () => { hum.set({ volume: 0.5 }) })                 // begun without a sound, raised later
  addEventListener('keydown', () => { g.state.keys = 1 }); const p = document.body.appendChild(document.createElement('p')); p.className = 'score'; p.textContent = 'Points'
  g.after(6, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshPhysicalMaterial({ name: 'jelly', color: '#f0f', transmission: 0.4, transparent: true, opacity: 0.5 })); g.add(m, { name: 'Jelly', pos: [2, 1, 2] })
    for (const t of ['Low on water', 'Night falls']) { const e = document.createElement('div'); e.textContent = t; e.style.cssText = 'position:absolute;left:300px;top:200px;font-size:22px;color:#fff'; g.root.append(e); g.onEnd(() => e.remove()) } })
  g.on('boss_ded', () => g.win()); hero.on('jump', () => {}); g.save.met = { days: [1, 2], who: new Set(['Ann']) }
} })
`, r = await look(bad), has = (re) => assert.ok(r.notes.some((x) => re.test(x)), `${re} in\n${r.notes.join('\n')}`)
  assert.deepEqual(r.cut, ['The button "Rest" lies outside of the screen.']); has(/drawn for the first time in the middle of play.*"Jelly" \(jelly\) at [67] s/); has(/"hush" \(.*main\.ts:6\) is silent/); has(/"gong".*heard 0\.[789] s after it is called/); has(/"tick".*cannot be heard, though the player stands 0(\.\d)? m from it: its range of 2 m/); has(/"Talk to the \*harbourmaster\*" names "Harbourmaster", which is \d+ m away.*of: 'harbourmaster'/)
  has(/Nothing listens to the action "zap"/); has(/choice "fog"/); has(/Nobody reads "weight"/); has(/main\.ts:13 listens to "boss_ded"/); has(/Every round adds a listener for 'keydown' \(.*main\.ts:10\)/); has(/leaves <p class="score"> behind/); has(/^g\.save\.met\.who holds a Set, which cannot be kept.*g\.save\.met\.who = \[\.\.\.seen\]/); assert.equal(r.notes.length, 12, r.notes.join('\n')); assert.ok(r.words.some((w) => /Low on water.*Night falls/.test(w.text) && /s into play/.test(w.state)), JSON.stringify(r.words))
  const good = bad.replace('volume: 0.002', 'volume: 0.3').replace('right:-70px', 'right:20px').replace(', delay: 0.8', '').replace(', range: 2', '').replace("'zap'", "'interact'").replace(', weight: 3', '').replace('hero.speed =', "if (g.option('fog') === 'Thick') g.sky({ weather: 'fog' }); g.use(hero, { run: () => {} }); hero.speed =").replace("'Talk to the *harbourmaster*'", "'Talk to the *harbourmaster*', { of: 'harbourmaster' }").replace(/  addEventListener[^\n]*\n/, '').replace(/  g\.after\(6[\s\S]*?remove\(\)\) \} \}\)\n/, '').replace("g.on('boss_ded', () => g.win()); ", '').replace("new Set(['Ann'])", "['Ann']")
  assert.doesNotMatch(good, /Jelly|keydown|boss_ded|hush.*0\.002/); assert.deepEqual(await look(good), { words: [], cut: [], notes: [] })
})
