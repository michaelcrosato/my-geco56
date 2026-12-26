// The game shows itself: clips on the title and for films, what is different in them, their cameras, and the bot that plays them.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../tools/build.mjs'
import { play } from './harness.mjs'

/** A yard with somebody who strikes hard. Every round writes down what it got. */
const game = (attract, { more = '', body = '' } = {}) => `import { game } from 'geco'
game({ title: 'Kettle: A Test', controls: ['attack', 'block', 'interact', 'jump', 'sprint'], save: { chapter: 1 }, menu: { levels: ['one', 'two'], options: { difficulty: ['Easy', 'Hard'] } }, ${attract ? `attract: ${attract},` : ''} ${more}
  play(g, p) {
    ;((window as any).seen ??= []).push([g.sceneName, g.attract.now, p.level ?? '', g.option('difficulty'), g.save.chapter, g.demo]); g.save.chapter = 9; g.session.mark = g.attract.now
    g.plane({ size: [90, 0, 90], mat: 'olive' }); const hero = g.character('knight_m', { control: true, hp: 100, fight: true, hold: { right: 'sword_1' } }); hero.on('death', () => g.lose()); g.hud.bar('health', hero); g.hud.goal('Win'); void g.hud.hint('[jump] to jump')
    ${body || "g.character('goblin', { pos: [3, 5], hp: 250, tag: 'boss', name: 'Bob', brain: { kind: 'melee', damage: 70 } })"}
  } })
`
const title = { tool: { scene: undefined, attract: true } }
const now = (s) => s.eval((g) => ({ scene: g.sceneName, clip: g.attract.now, time: g.attract.time, hp: g.player.entity?.hp, strip: document.querySelector('.ui-attract')?.innerText ?? '', goal: !!document.querySelector('.ui-goal'), hint: !!document.querySelector('.ui-hint'), top: g.ui.nav.top?.el.className ?? '', last: window.seen.at(-1), rounds: window.seen.length }))
/** Lets it run until something holds, in small steps. */
const until = async (s, test, seconds = 20) => { for (let t = 0; t < seconds; t += 0.25) { const n = await now(s); if (test(n)) return n; await s.run(0.25) } assert.fail(`never came: ${test}\n${JSON.stringify(await now(s))}`) }

test('ten quiet seconds on the title: clips go round, a key, the mouse or a finger ends them and does nothing else, nothing is kept', async () => {
  const s = await play(game(`[{ name: 'boss', params: { level: 'two', difficulty: 'Hard' }, seconds: 6, play: async (g, bot) => { await bot.wait(1); bot.hero.hurt(500, { from: g.find('boss')! }); await bot.fight('boss') }, caption: 'Every blow can be *parried*' }, { name: 'later', seconds: 3, save: { chapter: 7 } }]`), title)
  await s.run(9.6); assert.equal((await now(s)).scene, 'title'); let n = await until(s, (n) => n.clip === 'boss' && n.time > 0, 2)
  assert.deepEqual(n.last, ['play', 'boss', 'two', 'Hard', 1, false], 'as if chosen in the menu, by somebody new'); assert.match(n.strip, /Every blow can be parried\s+Kettle\s*Press any key/); assert.ok(!n.goal && !n.hint, 'nothing for a player')
  let least = 100; n = await until(s, (n) => { least = Math.min(least, n.clip === 'boss' ? n.hp : 100); return n.clip === 'later' }, 9); assert.ok(least < 60 && least > 0, `struck, but not killed: ${least}`); assert.equal(n.last[4], 7, 'its own save'); assert.equal(n.last[3], 'Easy')
  await until(s, (n) => n.scene === 'title' && !n.clip, 6); await s.run(9); assert.equal((await now(s)).scene, 'title', 'the title stands between two rounds'); await until(s, (n) => n.clip === 'boss' && n.time > 1, 4)
  await s.eval(() => { window.heard = []; for (const t of ['keydown', 'keyup', 'click']) addEventListener(t, (e) => window.heard.push(e.code || t)) })
  await s.page.keyboard.down('Enter'); await s.run(0.2); await s.page.keyboard.up('Enter'); n = await until(s, (n) => n.scene === 'title', 2); await s.run(1); n = await now(s)
  assert.deepEqual([n.scene, n.clip, n.strip, n.top.includes('ui-home')], ['title', '', '', true], 'Play was not pressed'); assert.deepEqual(await s.eval(() => window.heard), [])
  await s.eval((g) => { g.ui.shell.go('play') }); await s.run(1); n = await now(s); assert.deepEqual(n.last, ['play', '', '', 'Easy', 1, false], 'the save and the options are as before'); assert.ok(n.goal); assert.equal(await s.eval((g) => g.save.$last), undefined)
  await s.page.keyboard.press('KeyM'); assert.deepEqual(await s.eval(() => window.heard), ['KeyM', 'KeyM'], 'afterwards keys are heard again')
  // The mouse on its way begins the ten seconds anew and ends a round; a click that ends one presses nothing; an open menu keeps the round away.
  await s.eval((g) => { g.ui.shell.go('title') }); await s.run(1); await s.page.mouse.move(100, 100); await s.run(6); await s.page.mouse.move(160, 130, { steps: 4 }); await s.run(6); assert.equal((await now(s)).scene, 'title')
  await until(s, (n) => n.clip && n.time > 0, 8); await s.page.mouse.move(300, 200, { steps: 5 }); await until(s, (n) => n.scene === 'title', 2); await until(s, (n) => n.clip && n.time > 0, 14); await s.page.mouse.click(300, 200); await until(s, (n) => n.scene === 'title', 2); await s.run(1); assert.match((await now(s)).top, /ui-home/, 'the click did not press Play')
  await s.eval(() => { [...document.querySelectorAll('.ui-home [data-f]')].find((b) => /settings/i.test(b.textContent)).click() }); await s.run(14); assert.equal((await now(s)).scene, 'title'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a title of the game itself shows the clips as well, and a controller ends them also where the game reads its devices itself', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Own', menu: false, controls: false, attract: [{ name: 'one', seconds: 30, play: (g, bot) => bot.wait(60) }], play(g, p) { ((window as any).seen ??= []).push([g.attract.now, p.level]); g.plane({ size: 20, mat: 'olive' }) },
  scenes: { title(g) { ((window as any).seen ??= []).push(['title']); g.ui.screen('<button data-do="go">Go</button><button data-do="more">More</button>', { class: 'mine', title: true, do: { go: () => g.go('play', { level: 1 }), more: () => g.ui.screen('<p>Much to read.</p>') } }) } } })`, title)
  await s.page.evaluate(() => { const p = window.pad = { index: 0, id: 'Test pad (STANDARD GAMEPAD)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], held: [], get buttons() { return Array.from({ length: 17 }, (_, i) => ({ pressed: this.held.includes(i), touched: false, value: this.held.includes(i) ? 1 : 0 })) } }; navigator.getGamepads = () => [p]; dispatchEvent(new Event('gamepadconnected')) })
  const press = async (b) => { await s.page.evaluate((b) => { window.pad.held = [b] }, b); await s.run(0.1); await s.page.evaluate(() => { window.pad.held = [] }); await s.run(0.1) }
  await s.run(9); assert.equal((await now(s)).scene, 'title'); await until(s, (n) => n.clip === 'one' && n.time > 1, 4); await press(0); let n = await until(s, (n) => n.scene === 'title' && !n.clip, 2); await s.run(1); n = await now(s); assert.deepEqual([n.scene, n.clip, n.last[0]], ['title', '', 'title'], 'Go was not pressed')
  // What is opened from the title may be read in peace.
  await press(13); await press(0); await s.run(12); assert.deepEqual([(await now(s)).scene, await s.eval((g) => g.ui.nav.layers.length)], ['title', 2]); await press(1); await press(12); await press(0); await s.run(1); n = await now(s); assert.deepEqual([n.scene, n.last], ['play', ['', 1]]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('films: a clip by name from its beginning, whatever is on the screen; a promise that ends with it; ?noui; the same seed plays the same clip', async () => {
  const s = await play(game(`[{ name: 'boss', seconds: 5, play: (g, bot) => bot.fight('boss') }, { name: 'the run', seconds: 3, skip: 2, play: async (g, bot) => { bot.hold('sprint'); await bot.goTo([0, 40]) } }, { name: 'won', play: async (g) => { await g.wait(1); g.win({ stars: 3 }) } },
    { name: 'talk', seconds: 10, play: async (g, bot) => { await g.say('Tom', 'The gate has not been opened in years.'); g.state.told = g.time; g.state.got = await g.ask('Shall I?', ['Yes', 'No']); g.state.open = g.time } }, { name: 'asked', seconds: 3, skip: 2, play: async (g) => { g.state.got = await g.ask('Shall I?', ['Yes', 'No']) } }]`), { query: '?noui' }); assert.deepEqual(await s.eval(() => window.attract.clips), ['boss', 'the run', 'won', 'talk', 'asked'])
  const film = (name) => s.eval((_, name) => { window.ended = 0; window.attract.play(name).then(() => { window.ended++ }) }, name).then(() => until(s, (n) => n.clip === name && n.time > 0 && n.time < 1, 4)), at = () => s.eval((g) => g.player.entity.pos.toArray().map((v) => +v.toFixed(4)))
  // From a paused round, with the display hidden.
  await s.run(1); await s.eval((g) => { g.ui.shell.pause() }); await s.run(0.2); assert.equal((await film('the run')).strip, '', 'a film without a caption has no lines'); const from = (await at())[2]; assert.ok(from > 5, `the first two seconds went by unseen: ${from}`)
  assert.deepEqual(await s.eval(() => ['.ui-hud', 'canvas'].map((q) => getComputedStyle(document.querySelector(q)).visibility)), ['hidden', 'visible'])
  await s.page.mouse.move(50, 50); await s.page.mouse.move(300, 300, { steps: 5 }); await s.run(1); assert.equal((await now(s)).clip, 'the run', 'the mouse does not disturb a film'); assert.ok((await at())[2] > from + 3); assert.equal(await s.eval(() => window.ended), 0)
  await s.run(2.2); assert.equal(await s.eval(() => window.ended), 1); assert.equal((await now(s)).clip, 'the run', 'its picture stays a while'); await until(s, (n) => n.scene === 'title', 6)
  // Twice the same, and another one in the middle ends the first.
  const path = async () => { await film('boss'); const out = []; for (let i = 0; i < 7; i++) { await s.run(0.5); out.push((await at()).join(' ')) } return out }, one = await path(), two = await path(); assert.deepEqual(one, two); assert.ok(new Set(one).size > 4, 'something happens')
  assert.equal(await s.eval(async () => { let over = ''; window.attract.play('boss').then(() => { over = 'ended' }); await window.__geco.run(1.5); void window.attract.play('won'); await window.__geco.run(0.6); return over }), 'ended')
  await until(s, (n) => n.clip === 'won' && n.time > 2, 5); const n = await now(s); assert.ok(!/ui-end/.test(n.top), 'a win shows no panel'); assert.equal(await s.eval((g) => g.save.$won), undefined); await until(s, (n) => n.scene === 'title', 8)
  // Talk passes by itself, a question is answered once it could be read.
  await film('talk'); await until(s, (n) => n.time > 9, 12); const t = await s.eval((g) => ({ ...g.state })); assert.ok(t.told > 1 && t.open > t.told + 1.5 && t.got !== undefined, JSON.stringify(t)); await film('asked'); assert.notEqual(await s.eval((g) => g.state.got), undefined, 'in the seconds that nobody sees it is answered at once')
  await s.eval((g) => { g.attract.stop() }); await s.run(1); assert.equal((await now(s)).scene, 'title'); assert.match(await s.eval(() => window.attract.play('nobody').catch((e) => e.message)), /no clip 'nobody'[\s\S]*Clips: boss, the run, won, talk, asked\./); assert.deepEqual(await s.errors(), []); await s.close()
})
test('without a list the levels and modes of the menu are played by the computer; nothing where there is nothing to play, or attract is false', async () => {
  const s = await play(game('', { body: "for (let i = 0; i < 3; i++) g.pickup({ shape: 'coin', pos: [8 - i * 8, 14], get: () => { g.state.coins = (g.state.coins ?? 0) + 1 } })" }), title); assert.deepEqual(await s.eval(() => window.attract.clips), ['one', 'two'])
  const n = await until(s, (n) => n.clip === 'one' && n.time > 0, 13); assert.match(n.strip, /^one\s+Kettle/); await s.run(7); assert.ok(await s.eval((g) => g.state.coins >= 1), 'it collects'); assert.equal((await now(s)).clip, 'one'); assert.deepEqual(await s.errors(), []); await s.close()
  const still = await play(`import { game } from 'geco'\ngame({ title: 'A picture', play(g) { (window as any).seen = [[]]; g.box({ pos: [0, 1] }) } })`, title); assert.deepEqual(await still.eval(() => window.attract.clips), ['play']); await still.run(13); assert.deepEqual([(await now(still)).scene, await still.eval(() => window.attract.clips)], ['title', []]); await still.run(12); assert.equal((await now(still)).scene, 'title'); assert.deepEqual(await still.errors(), []); await still.close()
  const none = await play(game('false'), title); await none.run(13); assert.equal((await now(none)).scene, 'title'); assert.equal(await none.eval(() => window.attract), undefined); assert.match(await none.eval((g) => g.attract.play('x').catch((e) => e.message)), /Add one: game\(\{ attract/); await none.close()
})
test('games without a hero: a race begins with its countdown and drives, a battle is fought order by order', async () => {
  const own = (config, body) => `import { game, ${config.includes('battle') ? 'battleControls' : 'vehicleControls'} } from 'geco'\ngame({ title: 'Kits', controls: ${config}, play(g) { (window as any).seen = [[]]; ${body} } })`
  const race = await play(own("vehicleControls('kart')", "g.state.r = g.race({ track: g.track({ seed: 5, style: 'toy', scenery: 0, generate: { length: 340, turns: 5 } }), laps: 1, racers: 3 })"), title); await race.eval(() => { void window.attract.play('play') }); await until(race, (n) => n.clip === 'play' && n.time > 4, 14)
  const r = await race.eval((g) => ({ state: g.state.r.state, moved: g.player.entity?.vel.length(), saved: Object.keys(g.save).filter((k) => /best|race/i.test(k)) })); assert.equal(r.state, 'run'); assert.ok(r.moved > 6, `it drives: ${JSON.stringify(r)}`); assert.deepEqual(await race.errors(), []); await race.close()
  const war = await play(own('battleControls()', "g.state.b = g.battle({ place: 'forest', seed: 5, heroes: ['knight', 'archer'], foes: '2 raider', music: false })"), title); await war.eval(() => { void window.attract.play('play') }); await until(war, (n) => n.clip === 'play' && n.time > 11, 20)
  const b = await war.eval((g) => { const S = g.state.b.rules.S; return { turn: S.turn, kept: '$battle' in g.save } }); assert.ok(b.turn > 1, `turns go by: ${JSON.stringify(b)}`); await war.eval((g) => { g.attract.stop() }); await war.run(1); assert.equal(await war.eval((g) => '$battle' in g.save), false, 'the battle is not kept'); assert.deepEqual(await war.errors(), []); await war.close()
})
test('several players: two at one machine each have a bot, computer players keep their own minds', async () => {
  const more = 'players: { max: 3, bots: true, split: true },', body = "for (const p of g.players.slice(1)) { g.character('orc', { pos: [p.index * 4, 3], hp: 50, control: p }); if (p.bot) p.think = () => { p.input.set({ move: [0, 1] }); g.state.minds = (g.state.minds ?? 0) + 1 } } g.state.who = g.players.map((p) => (p.bot ? 'computer' : 'person'))"
  const s = await play(game(`[{ name: 'pair', params: { players: 2 }, seconds: 5, play: (g, one, two) => Promise.all([one.goTo([-9, 0]), two.goTo([14, 3])]) }, { name: 'crowd', seconds: 5 }, { name: 'alone', seconds: 4, play: (g, bot) => bot.jump() }]`, { more, body }))
  const film = async (name) => { await s.eval((_, name) => { void window.attract.play(name) }, name); await until(s, (n) => n.clip === name && n.time > 3, 8); return s.eval((g) => ({ who: g.state.who.join(' '), minds: g.state.minds ?? 0, at: g.players.map((p) => +p.entity.pos.x.toFixed(1)), views: g.render.rigs.length })) }
  const pair = await film('pair'); assert.equal(pair.who, 'person person computer'); assert.equal(pair.views, 2); assert.ok(pair.at[0] < -4 && pair.at[1] > 8, `both walk: ${pair.at}`); assert.ok(pair.minds > 60)
  const crowd = await film('crowd'); assert.equal(crowd.who, 'computer computer computer'); assert.ok(crowd.minds > 120); assert.equal((await film('alone')).who, 'person computer computer'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the bot: it walks, uses, looks, jumps and holds with the buttons of a person, and says why when it cannot', async () => {
  const s = await play(`g.plane({ size: [90, 0, 90], mat: 'olive' }); const hero = g.character('knight_m', { control: true, hp: 100, fight: true, hold: { right: 'sword_1' } }), S = g.state, bot = new Bot(g, g.player), top = () => { S.top = Math.max(S.top ?? 0, hero.pos.y) }; g.update(top)
    const box = g.box({ pos: [0, 0.5, 9], tag: 'chest' }); g.use(box, { label: 'Open', hold: 0.6, run: () => { S.open = g.time } }); g.character('goblin', { pos: [30, 24], hp: 25, tag: 'enemy', brain: 'melee' })
    ;(async () => { const t = g.time; bot.hold('sprint'); await bot.goTo([0, 6]); S.fast = 6 / (g.time - t); bot.release(); await bot.use('chest'); S.used = S.open > 0; await bot.look([20, 1, 9]); S.yaw = g.camera.yaw; await bot.jump(); S.beaten = await bot.fight('enemy'); S.why = await bot.goTo('nobody').catch((e) => e.message); S.odd = await bot.explore({ secnds: 3 }).catch((e) => e.message); S.done = true })()`, { imports: 'Bot', config: `controls: ['attack', 'block', 'interact', 'jump', 'sprint']` })
  for (let i = 0; i < 40 && !await s.eval((g) => g.state.done); i++) await s.run(1); const S = await s.eval((g) => ({ ...g.state })); assert.ok(S.done, JSON.stringify(S)); assert.ok(S.used && S.beaten, JSON.stringify(S)); assert.ok(Math.abs(S.yaw - Math.PI / 2) < 0.12, `the view turned: ${S.yaw}`); assert.ok(S.top > 0.5, 'it jumped'); assert.ok(S.fast > 3.5, `it ran: ${S.fast}`)
  assert.match(S.why, /goTo\('nobody'\): nothing has that tag[\s\S]*Tags in use: .*chest/); assert.match(S.odd, /no option "secnds"[\s\S]*seconds/); assert.deepEqual(await s.errors(), []); await s.close()
})
test('cameras: where each stands, whom it films, the free side, and back to the player', async () => {
  const body = "g.box({ pos: [3, 2, 0], size: [0.4, 4, 30] }); g.character('orc', { pos: [-4, 9], hp: 50, tag: 'boss' })", s = await play(game(`[{ name: 'all', seconds: 16, play: (g, bot) => bot.wait(60), shots: ['play', 'front', 'side', 'behind', 'low', 'high', 'face', ['stand', 2, 'boss']] }]`, { body }))
  await s.eval(() => { void window.attract.play('all') }); await until(s, (n) => n.clip === 'all' && n.time > 1, 5); const at = []
  for (let i = 0; i < 8; i++) { at.push(await s.eval((g) => { const h = g.player.entity, o = g.find('boss'), c = g.render.rigs[0].three, d = c.position.clone().sub(h.pos), f = { x: Math.sin(h.yaw), z: Math.cos(h.yaw) }, dir = c.getWorldDirection(d.clone()), to = (e) => { const v = e.pos.clone(); v.y += 1; v.sub(c.position).normalize(); return v.dot(dir) }; return { ahead: (d.x * f.x + d.z * f.z) / Math.hypot(d.x, d.z), up: d.y, far: d.length(), hero: to(h), boss: to(o), wall: c.position.x < 2.8, shot: g.camera.inShot, hud: getComputedStyle(document.querySelector('.ui-hud')).opacity } })); await s.run(2) }
  const [own, front, side, behind, low, high, face, boss] = at, say = JSON.stringify(at.map((x) => Object.values(x).map((v) => typeof v === 'number' ? +v.toFixed(2) : v))); assert.ok(!own.shot && at.slice(1).every((x) => x.shot), say); assert.ok(front.ahead > 0.5 && behind.ahead < -0.5 && Math.abs(side.ahead) < 0.7, say); assert.ok(side.wall, `on the free side: ${say}`)
  assert.ok(low.up < 1 && high.up > 4 && face.far < front.far * 0.7, say); assert.ok([front, side, behind, low, high, face].every((x) => x.hero > 0.85), `it looks at the hero: ${say}`); assert.ok(boss.boss > 0.95 && boss.boss > boss.hero, say); await until(s, (n) => n.scene === 'title', 8); assert.ok(!await s.eval((g) => g.camera.inShot)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('mistakes in the list are told at the start, with what is right; tools do not begin a round', async () => {
  const s = await play(game(`[{ name: 'a', shots: ['front', 'sid'] }] as any`), { tool: { scene: undefined } }); assert.match((await s.errors()).join('\n'), /'a' has no camera 'sid'[\s\S]*side/)
  for (const [list, says] of [[[{ name: 'a', scene: 'plya' }], /scene 'plya'[\s\S]*play/], [[{ name: 'a' }, { name: 'a' }], /two clips are called 'a'/], [[{ name: 'a', skip: -1 }], /skip: -1/], [[{ name: 'a', seconds: 0 }], /0 seconds long/], [[{ name: 'a', shots: [['low', -2]] }], /'low' films for -2/]])
    assert.match(await s.eval((g, list) => { g.config.attract = list; try { return g.attract.clips.join() } catch (e) { return e.message } }, list), says)
  await s.eval((g) => { g.config.attract = [{ name: 'fine' }] }); assert.deepEqual(await s.eval(() => window.attract.clips), ['fine']); await s.run(14); assert.equal((await now(s)).scene, 'title'); await s.close()
  const odd = await play(game(`[{ name: 'a', second: 3 }] as any`), { tool: { scene: undefined } }); assert.match((await odd.errors()).join('\n'), /second[\s\S]*seconds/); await odd.close()
})
test('tour --clips: three moments of every clip on one sheet, or more of one, and what is wrong with them', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `attract-${process.pid}`), geco = (...args) => new Promise((res) => { const p = spawn(process.execPath, ['tools/cli.mjs', 'tour', dir, '--quality', 'low', ...args], { cwd: ROOT }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => res({ out, code })) }), sheet = path.join(dir, 'dist/shots/clips.jpg')
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'main.ts'), game(`[{ name: 'boss', seconds: 4, play: (g, bot) => bot.fight('boss'), shots: ['side'] }, { name: 'asleep', seconds: 3, play: (g, bot) => bot.wait(9) }]`))
  try {
    const all = await geco('--clips'); assert.equal(all.code, 0, all.out); assert.match(all.out, /clips\.jpg/); assert.ok(fs.statSync(sheet).size > 2e4); assert.match((await geco('--clips', 'bos')).out, /no clip "bos"[\s\S]*Clips: boss, asleep/)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
