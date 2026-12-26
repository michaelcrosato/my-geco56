import test from './part.mjs'
import assert from 'node:assert/strict'
import { pilotCode } from '../tools/session.mjs'
import { play } from './harness.mjs'

const FLOOR = `g.plane({ size: [90, 0, 90], mat: 'olive' })\n`, near = (a, b, by = 0.05) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`)
/** Runs a script with the pilot, as ./geco play does. */
const pilot = (s, fn, arg) => pilotCode().then((code) => s.page.evaluate(code)).then(() => s.page.evaluate(async ([code, arg]) => { let out; const r = await window.__gecoPilot(async (t, g) => { out = await (0, eval)(`(${code})`)(t, g, arg) }); if (r.error) throw new Error(r.error.message); return out }, [String(fn), arg]))

test('strike: hit runs after the harm, also when it is 0, and not for whoever is safe or was missed', async () => {
  const s = await play(FLOOR + `
    const log: any[] = g.state.log = []; const a = g.character('knight_m', { pos: [0, 0], team: 'a' }), b = g.box({ pos: [0, 0.5, 1.4], hp: 50, name: 'b' }), c = g.box({ pos: [0.9, 0.5, 1.1], hp: 50, name: 'c' }); g.box({ pos: [0, 0.5, -1.6], hp: 50, name: 'behind' }); c.safe = 9
    b.on('incoming', (i) => log.push('incoming ' + i.amount)); b.on('hurt', (i) => log.push('hurt ' + i.amount)); const hit = (e: any, n: number) => log.push('hit ' + e.name + ' ' + n)
    a.strike({ damage: 10, hit }); g.after(2, () => a.strike({ damage: 0, hit, afflict: 'slow' })); g.after(4, () => { a.strike({ damage: 9, hit }); a.stun(0.5) })`)
  await s.run(5); assert.deepEqual(await s.eval((g) => g.state.log), ['incoming 10', 'hurt 10', 'hit b 10', 'incoming 0', 'hit b 0']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('fire and poison take health without a flinch, ice stops, stun breaks a blow, bosses shake it off, everything ends', async () => {
  const s = await play(FLOOR + `
    const make = (x: number, o: any = {}) => g.creature('slime', { pos: [x, 6], hp: 100, tag: 'foe', ...o }), [burn, poison, slow, ice, boss] = [0, 3, 6, 9, 12].map((x) => make(x)); g.brain(boss, 'boss'); Object.assign(g.state, { burn, poison, slow, ice, boss }); g.state.log = []
    const plain = g.box({ pos: [-6, 0.5, 0], hp: 40, body: 'kinematic' }); g.state.plain = plain; plain.immune = ['burn']
    g.after(0.1, () => { burn.afflict('burn', { seconds: 2, damage: 10 }); poison.afflict('poison'); poison.afflict('poison'); slow.afflict('slow'); ice.afflict('freeze', { seconds: 1 }); boss.afflict('stun', { seconds: 3 }); g.state.immune = [plain.afflict('burn'), plain.afflict('poison')] })
    burn.on('hurt', (i) => g.state.log.push(i.kind + i.soft)); ice.on('cure', (k) => g.state.log.push('cure ' + k)); g.update(() => { ice.move({ x: 1, z: 0 }); slow.move({ x: 1, z: 0 }) })`)
  await s.run(0.6); assert.deepEqual(await s.eval((g) => [g.state.immune, g.state.ice.vel.x, g.state.boss.afflicted('stun'), g.state.boss.afflict('freeze')]), [[false, true], 0, true, false])
  const x = await s.eval((g) => g.state.ice.pos.x); await s.run(0.4); near(await s.eval((g) => g.state.ice.pos.x), x, 0.01); assert.equal(await s.eval((g) => g.state.boss.afflicted()), true); await s.run(0.3); assert.equal(await s.eval((g) => g.state.boss.afflicted()), false)
  await s.run(6); const r = await s.eval((g) => ({ burn: g.state.burn.hp, poison: g.state.poison.hp, all: g.state.poison.afflicted(), log: g.state.log, ice: g.state.ice.pos.x })); near(r.burn, 80, 0.1); near(r.poison, 76, 4.1); assert.equal(r.all, false); assert.ok(r.log.includes('firetrue') && r.log.includes('cure freeze')); assert.ok(r.ice > x + 1); assert.deepEqual(await s.errors(), []); await s.close()
})
test('whoever drives takes and enters what the car comes to, not what lies in the middle of the world; what is gone costs nothing any more', async () => {
  const s = await play(FLOOR.replaceAll('90', '400') + `const S = g.state, hero: any = S.hero = g.character('knight_m', { pos: [40, 40], control: true, hp: 100 }), log: any[] = S.log = []; S.car = g.vehicle('car', { pos: [42, 40], hp: 100 }); S.kart = g.vehicle('kart', { pos: [80, 40] }); const who = (w: any) => w === hero ? 'hero' : w === S.kart ? 'kart' : '?'
    for (const [x, z, n] of [[0.4, 0, 'middle'], [42, 50, 'coin'], [80, 50, 'kart']] as const) g.pickup({ shape: 'coin', pos: [x, z], get: (w) => log.push(n + ' ' + who(w)) }); g.zone({ pos: [0, 0], r: 3, enter: () => log.push('in the middle') }); g.zone({ pos: [42, 60], r: 4, enter: (w) => log.push('in ' + who(w)), leave: (w) => log.push('out ' + who(w)) })
    let b: any; g.pickup({ shape: 'coin', pos: [40.2, 40], get: () => { log.push('one'); b.remove() } }); b = g.pickup({ shape: 'coin', pos: [39.8, 40], get: () => log.push('two') }); g.use(g.box({ size: 1, pos: [40, 41.4], body: 'static' }), { label: 'Open', run: () => {} })`, { config: `controls: { ...vehicleControls('car'), interact: true }, assets: ['drive']`, imports: 'vehicleControls' })
  await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.state.log.splice(0), !!g.player.data.$use]), [['one'], true]); await s.eval((g) => { g.state.car.enter(g.state.hero) }); await s.run(0.3)
  await s.eval((g) => { for (const damage of [20, 20]) g.shoot({ pos: [0, 1, -4], dir: { x: 0, y: 0, z: 1 }, speed: 0, damage }); g.input.set({ hold: ['gas'] }) }); await s.run(3); assert.deepEqual(await s.eval((g) => [g.state.log.splice(0), g.state.hero.hp]), [['coin hero', 'in hero', 'out hero'], 100])
  await s.eval((g) => { g.input.set({}); g.state.car.leave(); g.state.kart.control(g.player) }); await s.run(0.1); await s.eval((g) => { g.input.set({ hold: ['gas'] }) }); await s.run(2); assert.deepEqual(await s.eval((g) => { const a = [g.state.log.splice(0), g.state.kart.is('player')]; g.state.kart.control(false); return [...a, g.state.kart.is('player')] }), [['kart kart'], true, false])
  assert.equal(await s.eval((g) => { const n = g.updates.length; for (let i = 0; i < 20; i++) g.pickup({ shape: 'coin', pos: [-60, i] }).remove(); g.zone({ pos: [50, 50], r: 2 }).remove(); const chest = g.box({ size: 1, pos: [-60, 60] }), m = g._usable.length; g.use(chest, { run: () => {} }); chest.remove(); return g.updates.length - n + g._usable.length - m }), 0)
  // A lever on the deck of something high: its own pos is only its place on board.
  await s.eval((g) => { const { hero } = g.state, deck = g.box({ size: [6, 0.5, 6], pos: [60, 4, 60], body: 'kinematic' }), lever = g.box({ size: 0.4, body: 'none' }); deck.attach(lever, [0, 0.6, 1]); g.use(lever, { label: 'Pull', run: () => {} }); g.player.entity = hero; hero.pos.set(60, 4.3, 60) }); await s.run(0.3); assert.equal(await s.eval((g) => g.player.data.$use?.o.label), 'Pull')
  await s.eval((g) => { const { hero } = g.state; g.player.entity = hero; hero.pos.set(40, 0.1, 40) }); await s.run(0.2); assert.equal(await s.eval((g) => !!g.player.data.$use), true); await s.eval((g) => { g.state.hero.die() }); await s.run(0.1); assert.equal(await s.eval((g) => !!g.player.data.$use), false, 'the dead are asked nothing')
  await s.run(6); assert.match(await s.eval((g) => { try { g.respawn(g.state.hero); return 'no word' } catch (e) { return e.message } }), /no longer in the world.*sooner/s); assert.deepEqual(await s.errors(), []); await s.close()
})
test('what is thrown with gravity comes down where it was aimed at, near or far, up or down; a model of your own flies as well', async () => {
  const s = await play(`g.plane({ size: 200 }); g.box({ pos: [30, 3, 0], size: [6, 6, 6] }); const flask = g.model((m) => { m.paint('#5bd06a', 'glow'); m.ball(0.2) }), l: any[] = g.state.hits = []
    for (const [x, y, z, speed, gravity] of [[6, 0, 0, 20, 1], [17, 0, 4, 20, 1], [0, 0, 60, 20, 1], [30, 6, 0, 25, 1], [0, 0, 1.5, 8, 0.5], [40, 0, 40, 60, 0.3]]) { const i = l.length; l.push(null); const shot = g.shoot({ pos: [0, 1.6, 0], at: [x, y, z], speed, gravity, damage: 0, model: flask, life: 12, hit: (_who, p) => { l[i] = +Math.hypot(p.x - x, p.y - y, p.z - z).toFixed(2) } }); g.state.own ??= shot.object.children.length }
    g.shoot({ pos: [0, 2, 0], at: [0, 0, 9], gravity: 9.8 })`)
  await s.run(9); const r = await s.eval((g) => [g.state.hits, g.state.own]); assert.ok(r[0].every((d) => d !== null && d < 0.9), JSON.stringify(r)); assert.equal(r[1], 1); assert.match((await s.errors(true)).join('\n'), /gravity: 9\.8 pulls 9\.8 times as hard[\s\S]*Fix: It is a factor/); await s.close()
})
test('loot scatters, lands inside the room and flies to the player', async () => {
  const s = await play(`const l = g.level(['#####', '#...#', '#...#', '#####'], { style: 'dungeon', dress: 0 }); g.state.l = l; const hero = g.character('knight_m', { pos: l.at(1, 1), control: true, hp: 10 }); g.state.got = []; g.loot(l.at(3, 2), { coin: 9, heart: 1 }, (what) => g.state.got.push(what), { magnet: 0.1 }); void hero`)
  await s.run(1.2); assert.equal(await s.eval((g) => g.all('pickup').length), 10); assert.ok(await s.eval((g) => g.all('pickup').every((p) => g.state.l.inside([p.pos.x, 0, p.pos.z])))); await s.eval((g) => { const p = g.state.l.at(3, 2); g.player.entity.pos.set(p.x, 0, p.z) }); await s.run(0.2)
  await pilot(s, async (t) => { await t.explore({ seconds: 20, until: () => !t.g.count('pickup') }) }); assert.equal(await s.eval((g) => g.state.got.length), 10); assert.deepEqual(await s.errors(), []); await s.close()
})

const ARENA = `const hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 1000 }); g.state.hero = hero; const log: any[] = g.state.log = []
  const foe = (attacks: any, o: any = {}, b: any = {}) => { const e = g.creature('slime', { pos: [0, 7], hp: 100, tag: 'enemy', ...o }); g.brain(e, { kind: 'melee', attacks, damage: 10, cooldown: 0.5, ...b }); for (const n of ['windup', 'attack', 'broken', 'crash']) e.on(n, (x: any) => log.push([n, g.time, x?.name ?? null])); return e }\n`
for (const kind of ['cone', 'slam', 'ring', 'charge', 'leap', 'volley', 'shot', 'fan', 'burst']) test(`${kind}: marks the ground first, hurts who stays and spares who steps out`, async () => {
  const s = await play(FLOOR + ARENA + `foe(['${kind}']); let was = 1000; g.state.early = 0; g.update(() => { if (hero.hp < was) { if (!g.state.marked) g.state.early++; was = hero.hp } if (g.ai.dangers.length) g.state.marked = true })`, { config: `controls: ['attack', 'roll']` })
  await s.run(9); const r = await s.eval((g) => ({ hp: g.state.hero.hp, early: g.state.early, log: g.state.log.map((x) => x[0]) })); assert.ok(r.hp < 1000, `it never hit: ${r.log}`); assert.equal(r.early, 0); assert.ok(r.log.includes('windup') && r.log.includes('attack')); assert.deepEqual(await s.errors(), [])
  await s.close()
})
test('a stun, a heavy blow and death call off a marked attack; the mark goes and nothing lands', async () => {
  const s = await play(FLOOR + ARENA + `const e = foe([{ kind: 'slam', windup: 1.5 }]); g.state.e = e; g.state.how = 'stun'; let done = 0
    g.update(() => { const m = g.ai.dangers[0]; if (!m || m.until - g.time > 0.6 || done > 2) return; done++; if (done === 1) e.afflict('stun'); else if (done === 2) e.hurt(30, { from: hero }); else e.die(); g.state.left = g.ai.dangers.filter((t: any) => !t.cancelled).length })`)
  await s.run(16); const r = await s.eval((g) => ({ hp: g.state.hero.hp, left: g.state.left, broken: g.state.log.filter((x) => x[0] === 'broken').length, dead: !g.state.e.alive })); assert.deepEqual(r, { hp: 1000, left: 0, broken: 2, dead: true }); assert.deepEqual(await s.errors(), []); await s.close()
})
test('not more than g.ai.most attack at once, and an own attack uses the same marks', async () => {
  const s = await play(FLOOR + ARENA + `g.ai.most = 1; let most = 0; for (let i = 0; i < 5; i++) foe([async (b: any) => { const t = b.mark({ shape: 'circle', at: b.target, size: 1.5, seconds: 0.6 }); await t; g.state.hits = (g.state.hits ?? 0) + b.hit(t, { damage: 5 }) }], { pos: [i * 2 - 4, 5] }); g.update(() => { most = Math.max(most, g.ai.dangers.filter((t: any) => !t.done).length); g.state.most = most })`)
  await s.run(8); const r = await s.eval((g) => [g.state.most, g.state.hits, g.state.hero.hp]); assert.equal(r[0], 1); assert.ok(r[1] >= 2); assert.equal(r[2], 1000 - r[1] * 5); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a wrong attack, option or status is answered with the right names', async () => {
  const s = await play(FLOOR + `const e = g.box({ pos: [0, 1], hp: 5 }), say = g.state.say = [] as string[], wrong = (fn: () => void) => { try { fn(); say.push('') } catch (x: any) { say.push(x.message) } }
    wrong(() => g.brain(e, { kind: 'melee', attacks: ['slamm' as any] })); wrong(() => g.brain(e, { kind: 'melee', attacks: [{ kind: 'ring', radius: 4 } as any] })); wrong(() => g.brain(e, 'boss', { phases: [{ below: 1, pattern: ['combo', 'spni' as any] }] }))
    wrong(() => e.afflict('burning' as any)); wrong(() => e.cure('poisn' as any)); wrong(() => { e.immune = ['ice'] as any; e.afflict('burn') })`)
  const say = await s.eval((g) => g.state.say); [/"slamm"[\s\S]*slam/, /ring[\s\S]*"radius"[\s\S]*"r"/, /"spni"[\s\S]*spin/, /burning[\s\S]*burn/, /cure[\s\S]*poison/, /immune[\s\S]*"ice"/].forEach((r, i) => assert.match(say[i], r)); await s.close()
  const t = await play(FLOOR + `g.box({ pos: [0, 1] })`); assert.match(await pilot(t, async (t) => { try { await t.explore({ secnds: 5 }) } catch (e) { return e.message } }), /secnds.*seconds/); await t.close()
})
test('a mark does not hurt through a wall', async () => {
  const s = await play(`const l = g.level(['#######', '#..#..#', '#..#..#', '#######'], { style: 'dungeon', dress: 0 }), w = l.at(3, 1), z = w.z + 1.5, hero = g.character('knight_m', { pos: [w.x + 1.3, 0, z], control: true, hp: 100 }), orc = g.character('orc', { pos: [w.x - 1.6, 0, z], hp: 300, tag: 'enemy' }), b = g.brain(orc, { kind: 'melee', attacks: [async () => {}] }); g.state.hero = hero
    const blow = async () => { const t = g.telegraph({ from: orc, at: orc, size: 5, seconds: 0.4 }); await t; return [t.has(hero), b.hit(t, { damage: 30 })] }; void (async () => { await g.wait(0.3); g.state.wall = await blow(); hero.pos.set(w.x - 3, 0, z); await g.wait(0.2); g.state.open = await blow() })()`, { config: `controls: ['jump']` })
  await s.run(2); assert.deepEqual(await s.eval((g) => [g.state.wall, g.state.open]), [[true, 0], [true, 1]]); assert.deepEqual(await s.errors(), []); await s.close()
})

const LOCKED = `const l = g.level(['#########', '#...#...#', '#...G...#', '#...#...#', '#########'], { style: 'dungeon', dress: 0, legend: { G: { door: 'gold' } } }); g.state.l = l; const hero = g.character('knight_m', { pos: l.at(1, 2), control: true, hp: 300, fight: true, hold: { right: 'sword_long', left: 'shield_round' } }); g.state.hero = hero\n`
test('the autopilot fights whom it can reach, and says at once which door is in the way', async () => {
  const s = await play(LOCKED + `g.box({ pos: [l.at(5, 2).x, 0.5, 0], hp: 10, tag: 'enemy', name: 'far' }); g.box({ pos: [l.at(1, 1).x, 0.5, l.at(1, 1).z], hp: 10, tag: 'enemy', name: 'near' })`, { config: `controls: ['attack', 'block']` })
  const r = await pilot(s, async (t, g) => { const far = g.all('enemy').find((e) => e.name === 'far'), a = g.autopilot(); const out = [a.reach('enemy').name]; await t.fight('enemy'); out.push(g.count('enemy')); const t0 = g.time; try { await t.fight(far) } catch (e) { out.push(e.message) } out.push(g.time - t0 < 4); try { await t.goTo(far) } catch (e) { out.push(e.message) } g.state.l.unlock('gold'); await t.fight('enemy'); out.push(g.count('enemy')); return out })
  assert.equal(r[0], 'near'); assert.equal(r[1], 1); assert.match(r[2], /locked door "gold"/); assert.equal(r[3], true); assert.match(r[4], /locked door "gold"/); assert.equal(r[5], 0); await s.close()
})
test('the autopilot steps out of marks, and fights on its way when asked', async () => {
  const s = await play(FLOOR + `const hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100, fight: true, hold: { right: 'sword_long' } }); g.state.hero = hero; hero.team = 'a'; g.every(1.5, () => { const t = g.telegraph({ shape: 'circle', at: hero.pos, size: 2, seconds: 1 }); t.then(() => { g.state.n = (g.state.n ?? 0) + 1; if (t.has(hero)) g.state.hit = (g.state.hit ?? 0) + 1 }) }); g.character('orc', { pos: [2, 9], hp: 20, tag: 'enemy', brain: { kind: 'melee', damage: 1 } })`, { config: `controls: ['attack', 'roll']` })
  const r = await pilot(s, async (t, g) => { await t.goTo([0, 18], { fight: true }); return [g.count('enemy'), g.state.n, g.state.hit ?? 0] }); assert.equal(r[0], 0); assert.ok(r[1] >= 2, 'marks landed'); assert.equal(r[2], 0); await s.close()
})
test('explore wins a small dungeon by itself: key, locked door, chest, fights, menu and the exit; and says why it is stuck', async () => {
  const s = await play(`const d = g.dungeon({ rooms: 7, keys: 1, secrets: 0, seed: 3, hold: true, enemy: (at) => { g.character('goblin', { pos: at, hp: 12, tag: 'enemy', brain: { kind: 'melee', damage: 2, attacks: ['cone'] } }) }, exit: (at) => { g.use(g.box({ pos: [at.x, at.y + 0.4, at.z], size: 0.8, tag: 'way' }), { label: 'Leave', when: () => g.state.read === 0, run: () => g.win() }) }, treasure: (at) => { const c = g.box({ pos: [at.x, at.y + 0.4, at.z], size: 0.7 }); g.use(c, { label: 'Read', once: true, run: async () => { g.state.read = await g.ask('Take the seal?', ['Yes', 'No']) } }) } })
    g.character('knight_m', { pos: d.start, control: true, hp: 400, fight: true, hold: { right: 'sword_long', left: 'shield_round' } })`, { config: `controls: ['attack', 'block', 'roll', 'interact']` })
  const r = await pilot(s, async (t) => t.explore({ seconds: 400 })), foe = Object.values(r.foes)[0]; assert.equal(r.end, 'won', JSON.stringify(r)); assert.ok(r.seconds > 5 && r.seconds < 400); assert.ok(foe.met > 0 && foe.beaten > 0 && foe.dealt > 0 && foe.seconds > 0); assert.deepEqual(await s.errors(), []); await s.close()
  const q = await play(LOCKED + `g.use(g.box({ pos: [l.at(5, 2).x, 0.5, 0] }), { label: 'Out', run: () => g.win() })`, { config: `controls: ['attack', 'interact']` }); const w = await pilot(q, async (t) => t.explore({ seconds: 60 })); assert.equal(w.end, 'stuck'); assert.match(w.stuckAt, /locked door "gold"/); await q.close()
})
test('something big is used from beside it, wherever its middle is', async () => {
  const s = await play(`g.plane({ size: [60, 0, 60] }); const h = g.character('knight_m', { pos: [0, 0], control: true, tag: 'h' }), b = g.model((m) => { m.paint('stone'); m.cylinder(3, 2).at(0, 1) }).put({ pos: [0, 5], tag: 'big' }); g.state.used = 0; g.use(b, { run: () => { g.state.used++ } })`, { config: `controls: ['interact']` })
  const go = async (z) => { await s.eval(async (g, z) => { const h = g.find('h'); h.pos.set(0, 0, z); h._snap(); await __geco.run(0.2); g.player.input.set({ press: ['interact'] }); await __geco.run(0.3) }, z); return s.eval((g) => g.state.used) }
  assert.equal(await go(-2), 0, 'four metres away is too far'); assert.equal(await go(1.4), 1, 'beside it, 3.6 m from its middle'); await s.close()
})
test('a boss that lasts is beaten, not killed, whatever hits it, and can be ended by the game', async () => {
  const s = await play(`g.plane({ size: 20 }); const b = g.character('orc', { pos: [0, 2], hp: 50, lasts: true, tag: 'boss' }); g.state.beaten = 0; b.on('beaten', () => { g.state.beaten++ }); g.on('incoming', 'boss', (e, i) => { i.amount *= 100 })`)
  const r = await s.eval(async (g) => { const b = g.find('boss'); b.hurt(10); b.hurt(10); await __geco.run(0.1); const x = [b.hp, b.alive, g.state.beaten]; b.die(); return [...x, b.alive] }); assert.deepEqual(r, [1, true, 1, false]); await s.close()
})
test('people are talked to before the jar beside them is lifted, and who drives is not asked to drive', async () => {
  const s = await play(`g.plane({ size: 60 }); const hero = g.character('ranger_f', { pos: [0, 0], control: true, fight: true }), ann = g.character('knight_m', { pos: [0.9, 1.5] }), jar = g.box({ pos: [-0.4, 0.3, 1.2], size: 0.4, body: 'dynamic', mass: 3 }); g.carry(jar); g.use(ann, { label: 'Talk', run: () => { g.state.talked = true } })
    const a = g.vehicle('car', { pos: [12, 0] }), b = g.vehicle('car', { pos: [15, 0] }); for (const c of [a, b]) g.use(c, { label: 'Drive', r: 4, run: (who: any) => c.enter(who) }); g.state.seen = [] as string[]; g.on('usable', ((_p: any, u: any) => { g.state.seen.push(u?.label ?? '-') }) as any); g.state.ride = () => a.enter(hero); g.state.hero = hero`, { config: 'controls: { move: true, interact: true, attack: true }' })
  await s.run(0.5); assert.deepEqual(await s.eval((g) => g.state.seen), ['Talk']); await s.eval((g) => { g.state.seen.length = 0; g.state.hero.pos.set(13.5, 0, 0); g.state.ride() }); await s.run(0.8); assert.deepEqual(await s.eval((g) => g.state.seen.filter((x) => x === 'Drive')), []); assert.deepEqual(await s.errors(true), []); await s.close()
})
/** How much of the foe the hero covers on the screen, on average over ten seconds of a fight, seen as two boxes. push: how far he pushes the stick as he goes to and fro. */
const COVERED = async (g, [lock, push]) => {
  const { h, f } = g.state, cam = g.camera, V = cam.three.position.clone(); if (lock) cam.lock(f)
  const box = (e, tall, wide) => { const at = e._ob.position, a = [9, 9, -9, -9], r = V.copy(at).sub(cam.three.position).setY(0).normalize().clone(); for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { V.set(at.x - r.z * x * wide, at.y + y * tall, at.z + r.x * x * wide).project(cam.three); a[0] = Math.min(a[0], V.x); a[1] = Math.min(a[1], V.y); a[2] = Math.max(a[2], V.x); a[3] = Math.max(a[3], V.y) } return a }
  let sum = 0, n = 0, lost = 0
  for (let i = 0; i < 720; i++) {
    const t = i / 60; g.player.input.set({ move: [Math.sin(t * 0.9) * push, push * Math.cos(t * 0.7)], press: i % 50 === 0 ? ['attack'] : [] }); await __geco.tick(1); g._frame(1 / 60, 1, false); if (i < 120) continue
    const A = box(h, 1.8, 0.3), B = box(f, f.height, Math.max(f.radius, f.height * 0.2)), over = (k) => Math.max(0, Math.min(A[k + 2], B[k + 2]) - Math.max(A[k], B[k])); sum += over(0) * over(1) / ((B[2] - B[0]) * (B[3] - B[1])); n++; if (B[2] < -1 || B[0] > 1 || A[2] < -1 || A[0] > 1) lost++
  }
  return { covered: sum / n, lost }
}
test('in a fight the camera shows both: the hero hides little of a foe, whether it is locked or not', async () => {
  // At half a metre to a metre a second, on three ways for a view that is free: a little to the side, and he stands before his foe at other moments.
  for (const [tall, lock, most, pushes] of [[1.7, false, 0.06, [0.2, 0.27, 0.35]], [1.7, true, 0.13, [0.27]], [4, true, 0.03, [0.27]]]) {
    let covered = 0; for (const push of pushes) {
      const s = await play(`g.plane({ size: 80 }); const h = g.state.h = g.character('knight_m', { pos: [0, 0], control: true, hp: 1e5, hold: { right: 'sword_long' }, fight: true }), f = g.state.f = g.creature('imp', { pos: [0, 4], tall: ${tall}, tag: 'enemy', hp: 1e5 }); g.brain(f, { kind: 'melee', speed: 2.5 })`, { config: `controls: ['attack', 'block', 'lock']` })
      const r = await s.eval(COVERED, [lock, push]); covered += r.covered / pushes.length; assert.equal(r.lost, 0, 'both stay in the picture'); assert.deepEqual(await s.errors(true), []); await s.close()
    } assert.ok(covered < most, `${tall} m, ${lock ? 'locked' : 'free'}: ${covered.toFixed(3)}`)
  }
})
