// Named checkpoints: what is kept, when it waits, going on after death and from the title.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const GAME = (more = '') => `import { game } from 'geco'
game({ title: 'Point', look: 'horror', controls: ['fire', 'light', 'interact', 'journal', 'flare'], ${more} play(g) {
  g.plane({ size: [60, 0, 60] }); const s = g.state as any; s.fuses = 0; s.bag = []; const bag = s.bag; s.bagIsMine = () => s.bag === bag; s.continued = g.continued
  const hero = s.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 90 }); hero.torch({ battery: 100 }); hero.arm('pistol'); s.flares = g.supply('flare', { count: 3 })
  s.keys = [g.box({ pos: [3, 0.5, 3], tag: 'key' }), g.box({ pos: [6, 0.5, 3], tag: 'key' })]
  s.door = g.door({ at: [0, 12], lock: 'red', look: 'steel' })
  s.foe = g.character('zombie_m', { pos: [20, 20], hp: 50, tag: 'enemy', team: 'foe', brain: { kind: 'melee', relentless: true, sight: 8 } })
  g.hud.goal('Find the fuse'); g.on('resume', (n: any) => { s.resumed = n }); hero.on('death', () => g.lose({ delay: 0.1 }))
} })`
const facts = (g) => { const s = g.state, h = s.hero, t = g.torches.get(h); return { hp: h.hp, alive: h.alive, at: [h.pos.x, h.pos.z].map((x) => Math.round(x)), guns: h.guns.map((x) => [x.o.kind, x.loaded, x.spare]), hand: h.gun?.o.kind, charge: +t.charge.toFixed(2), fuses: s.fuses, flares: s.flares.count, bag: [...s.bag], mine: s.bagIsMine(), keys: g.all('key').length, locked: s.door.locked, foe: g.all('enemy').length, papers: (g.session.$papers ?? []).length, over: g.over, resumed: s.resumed, continued: s.continued, goal: document.querySelector('.ui-goal')?.textContent, scene: g.sceneName } }
const further = (g) => { const s = g.state, h = s.hero; h.pos.set(5, 0, 5); h._snap(); s.keys[0].remove(); s.door.unlock(); s.fuses = 2; s.flares.count = 2; s.bag.push('wire'); h.arm('shotgun'); h.gun.loaded = 3; h.gun.spare = 7; g.torches.get(h).charge = 0.6; h.hp = 20; void g.read({ title: 'One', text: 'Words' }); document.querySelector('.ui-x')?.click(); g.hud.goal('Light the lamp'); g.checkpoint('Ward 6') }

test('a checkpoint waits while something hunts, and Try again goes on from there with everything', async () => {
  const s = await play(GAME()); await s.run(0.3)
  await s.eval((g) => { g.state.foe.pos.set(5, 0, 9); g.state.foe._snap(); g.state.foe.brain.senses.tell(g.state.hero); g.state.hero.safe = 1e9 }); await s.run(0.3); assert.equal(await s.eval((g) => g.state.foe.brain.level), 'alert'); await s.eval(further); await s.run(0.5)
  assert.equal(await s.eval((g) => g.save.$point), undefined, 'kept while it was hunted'); await s.eval((g) => { g.state.foe.remove() }); await s.run(0.4); assert.equal(await s.eval((g) => g.save.$point?.name), 'Ward 6')
  await s.eval((g) => { const h = g.state.hero; h.pos.set(-9, 0, 0); h.gun.loaded = 0; h.gun.spare = 0; g.torches.get(h).charge = 0; g.state.fuses = 3; g.state.flares.count = 0; h.safe = 0; h.hurt(500) }); await s.run(7) // somebody reads the end screen for a while
  assert.match(await s.eval(() => document.querySelector('.ui-end')?.textContent ?? ''), /Try again.*Ward 6/); await s.eval(() => { [...document.querySelectorAll('.ui-end .ui-btn')].find((b) => /Try again/.test(b.textContent)).click() }); await s.run(1.2)
  const f = await s.eval(facts); assert.deepEqual([f.alive, f.over, f.at, f.hand, f.fuses, f.keys, f.locked, f.resumed, f.scene], [true, false, [5, 5], 'shotgun', 3, 1, false, 'Ward 6', 'play'], JSON.stringify(f)); assert.equal(f.hp, 60, 'two thirds of the health'); assert.equal(f.flares, 2, 'what was thrown after it is there again'); assert.deepEqual(f.guns[1], ['shotgun', 3, 7]); assert.ok(f.charge > 0.55, `battery ${f.charge}`)
  assert.equal(await s.eval(() => document.querySelectorAll('.ui-end').length), 0); await s.eval((g) => { g.state.hero.safe = 0; g.state.hero.hurt(500) }); await s.run(0.6); assert.ok(await s.eval(() => !!document.querySelector('.ui-end')), 'one can die twice'); assert.deepEqual(await s.errors(), [])
})
test('whoever leaves while a checkpoint still waits for a hunter to give up finds it on the title', async () => {
  const s = await play(GAME()); await s.run(0.3); await s.eval((g) => { g.state.foe.pos.set(5, 0, 9); g.state.foe._snap(); g.state.foe.brain.senses.tell(g.state.hero); g.state.hero.safe = 1e9 }); await s.run(0.3); await s.eval(further); await s.run(0.5); assert.equal(await s.eval((g) => g.save.$point), undefined, 'it waits')
  await s.eval((g) => { g.go('title') }); await s.run(1.2); assert.match(await s.eval(() => document.querySelector('.ui-home .ui-btn')?.textContent), /Continue.*Ward 6/); await s.eval(() => { document.querySelector('.ui-home .ui-btn[data-id=continue]').click() }); await s.run(1.5)
  const f = await s.eval(facts); assert.deepEqual([f.at, f.hand, f.fuses, f.keys, f.locked, f.resumed], [[5, 5], 'shotgun', 2, 1, false, 'Ward 6']); assert.equal(await s.eval((g) => g.state.foe.brain.level), 'calm'); assert.deepEqual(await s.errors(), [])
})
test('the title goes on from a checkpoint in a newly built scene', async () => {
  const s = await play(GAME()); await s.run(0.3); await s.eval(further); await s.run(0.4); await s.eval((g) => { g.go('title') }); await s.run(1.2); assert.ok(await s.eval((g) => g.demo), 'on the title')
  const text = await s.eval(() => document.querySelector('.ui-home .ui-btn')?.textContent); assert.match(text, /Continue.*Ward 6/); await s.eval((g) => { g.session.$papers = [] }); await s.eval(() => { document.querySelector('.ui-home .ui-btn[data-id=continue]').click() }); await s.run(1.5)
  const f = await s.eval(facts); assert.deepEqual(f, { hp: 60, alive: true, at: [5, 5], guns: [['pistol', 12, 48], ['shotgun', 3, 7]], hand: 'shotgun', charge: f.charge, fuses: 2, flares: 2, bag: ['wire'], mine: true, keys: 1, locked: false, foe: 1, papers: 1, over: false, resumed: 'Ward 6', continued: 'Ward 6', goal: f.goal, scene: 'play' }); assert.ok(f.charge > 0.55 && f.charge <= 0.6)
  await s.eval((g) => { g.win() }); assert.equal(await s.eval((g) => g.save.$point), undefined, 'won: nothing to continue'); assert.deepEqual(await s.errors(), [])
})
test('a place alone is only remembered, and mistakes are answered', async () => {
  const s = await play(GAME()); await s.run(0.2); await s.eval((g) => { g.checkpoint([4, 4]) }); await s.run(0.3); assert.equal(await s.eval((g) => g.save.$point), undefined)
  assert.match(await s.eval((g) => { try { g.checkpoint('x', { place: [0, 0] }) } catch (e) { return String(e.message ?? e) } }), /at/)
})
