// Which library names the build finds in a game's code.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadCatalog } from '../tools/catalog.mjs'
import { chooseAssets } from '../tools/build.mjs'
import { addByOptions, callsIn } from '../tools/calls.mjs'
import { readConfig } from '../tools/config.mjs'
import { namesIn } from '../tools/names.mjs'
import { namedIn, surfaces, told, unknownOf } from '../tools/strangers.mjs'
import { bare } from '../tools/bare.mjs'

const cat = loadCatalog(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geco-names-'))
const packed = (code) => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, code); return [...chooseAssets(namesIn([f], (w) => cat.kinds.some((k) => cat.has(k, w))), cat).chosen.keys()] }
test.after(() => fs.rmSync(dir, { recursive: true }))

test('names are packed where they stand for an asset', () => {
  const got = packed(`g.prop('barrel', { pos: [1, 2] }); g.box({ mat: 'snow' }); g.box({ mat: { base: "brick_red" } }); const list = ['tree_oak_1', 'rock_1']; g.scatter('bush_1 fern_1', {}); g.waves([{ enemies: '4 bandit_m, 2 orc' }]); hero.hold('left', 'shield_round')`)
  for (const k of ['model:barrel', 'material:snow', 'material:brick_red', 'model:tree_oak_1', 'model:rock_1', 'model:bush_1', 'model:fern_1', 'model:bandit_m', 'model:orc', 'model:shield_round']) assert.ok(got.includes(k), `${k} is missing`)
})
test('the same words elsewhere are only words', () => {
  const got = packed(`// g.prop('barrel') was here, it's gone
    g.sky({ weather: 'snow' }); if (kind === 'chest') x(); g.say(npc, 'The barrel fell into the snow and the chest broke'); g.on('death', 'chest', fn); i.pressed('fire'); g.creature('fox', { tag: 'chest' }); game({ controls: ['fire', 'aim'] }); g.hud.toast('chest')`)
  const extra = got.filter((k) => /barrel|snow|chest|fox|fire/.test(k)); assert.deepEqual(extra, [])
})
test('whoever drives or stands on a podium may be somebody of the library', () => {
  const people = (code) => packed(code).filter((k) => /^model:(barbarian|king|fox|bear|monk)$/.test(k))
  assert.deepEqual(people(`g.race({ racers: [{ driver: 'barbarian' }, { driver: 'fox' }, { driver: 'racer' }] }); g.say({ who: 'king', text: 'Go!' })`), ['model:barbarian'], 'a fox is a creature, a speaker is a name')
  assert.deepEqual(people(`g.ceremony({ standings: [{ name: 'Ada', who: 'king' }, { name: 'Bo', who: 'bear' }, { name: 'Cy', racer: { driver: 'monk' } }] })`), ['model:king', 'model:monk'])
})
test('a table of who stands where is packed by the column that the game hands to g.character, and one of who says what is not', () => {
  const got = packed(`const F = [{ who: 'monk', line: 'Late.' }, { who: 'orc' }]; for (const f of F) g.character(f.who, { pos: [1, 2] })`), said = packed(`const F = [{ who: 'monk', line: 'Late.' }]; for (const f of F) g.say(f.who, f.line)`); assert.ok(got.includes('model:monk') && got.includes('model:orc')); assert.ok(!said.includes('model:monk'))
})
test('states of somebody are no things, a list of things is', () => {
  const people = (code) => packed(code).filter((k) => /^model:(swat|barrel)$/.test(k)), does = "interface Cat { does: 'sleep' | 'walk' | 'swat' | 'purr' }\ncat.does = 'swat'"
  assert.deepEqual(people(does), []); assert.deepEqual(people(does + "; g.prop('swat')"), ['model:swat'], 'here it is asked for'); assert.deepEqual(people("type Load = 'barrel' | 'crate_wood'\nconst load: Load = 'barrel'"), ['model:barrel']); assert.deepEqual(people("cat.does = 'swat'"), ['model:swat'], 'nobody says what it is')
})
test('a word that is only a word can be left out', () => {
  // What a call brings along for the words beside it: the furniture of a room called 'lab'.
  const all = (code) => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, code); return [...chooseAssets(Object.assign(namesIn([f]), { calls: callsIn([f]) }), cat).chosen.keys()].sort() }
  const code = (more, word = "'lab'") => `game({ title: 'X', ${more} play(g) { const l = g.level('#', { style: 'outpost' }); tell(${word}); l.doors[0].lock('lab') } })`, much = all(code('')), less = all(code("assets: ['!lab'],"))
  assert.ok(much.length > less.length + 10, `${much.length} and ${less.length}`); assert.deepEqual(less, all(code('', '')), 'the key of a lock is never a room')
})
test('whoever is played brings his voice, by whatever player he is steered, and nobody else does', () => {
  const said = (o) => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, `g.character('knight_m', { ${o} })`); return [...chooseAssets(Object.assign(namesIn([f]), { calls: callsIn([f]) }), cat).chosen.keys()].filter((k) => /^sfx:(male_|gasp)/.test(k)).length }
  const alone = said('control: true'); assert.ok(alone > 10); for (const o of ['control: player', 'control: g.players[1]', 'control: i ? p : true']) assert.equal(said(o), alone, o); assert.equal(said('control: false'), said('hp: 20'))
})
test('bodies of a game bring the moves of people however they are given to game(), and what they feel brings no music', async () => {
  const moves = async (main, cast = '') => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, main); fs.writeFileSync(path.join(dir, 'cast.ts'), cast); const { files, config } = await readConfig(f).catch(() => ({ files: [f] })), k = [...chooseAssets(Object.assign(namesIn(files), { calls: addByOptions(callsIn(files), config, f) }), cat).chosen.keys()]; return [k.includes('clip:universal/idle') || k.some((x) => x.startsWith('clip:universal/')), k.some((x) => x.startsWith('data:band_'))].join() }
  const head = "import { game } from 'geco'\n", cast = "export const CAST = { pia: [{ mood: 'calm' }, (b: any) => { b.hair('bun') }] }; export { CAST as bodies }"
  for (const [main, c] of [["game({ bodies: { pia: (b) => {} } })"], ["import { CAST } from './cast'\ngame({ bodies: CAST })", cast], ["import { bodies } from './cast'\ngame({ bodies })", cast], ["game({ play(g) { g.body('pia') } })"], ["game({ assets: ['data:body_f'] })"], ["import { CAST } from './cast'\nnoSuchThing.at.all(CAST); game({ title: 'X', bodies: CAST, play() {} }) as", cast]]) assert.equal(await moves(head + main, c), 'true,false', main)
  assert.equal(await moves(`${head}const bodies = [1, 2]; game({ title: 'X', play(g) { for (const b of bodies) g.box({ size: b }) } })`), 'false,false', 'a word is only a word')
})
// People bring roll with the whole set, toys only when it is named.
test('who is looked for among strangers: no name that is put together, and no body that the game makes itself, however late', () => {
  const f = path.join(dir, 'who.ts'); fs.writeFileSync(f, "for (const i of [1, 2]) { g.body('m' + i); g.character('m' + i); g.body(`guest${i}`); g.character('guest2') }\ng.on('x', () => { g.body('ann', { fat: 1 }); g.character('ann') }); g.character('nobody'); g.prop('tentt'); g.sfx('ann')")
  assert.deepEqual(namedIn([f]).map((x) => `${x.call} ${x.name}`).sort(), ['character nobody', 'prop tentt', 'sfx ann'])
})
test('surfaces and colours that nobody knows are found in the code, all at once, with what comes near; a table of the game\'s own says what it likes', async () => {
  const code = "g.box({ pos: [0, Math.abs(1), 0], mat: 'brik_red' }); g.ball({ mat: 'tomatoe' }); g.cone({ mat: { base: 'olive' } }); g.plane({ mat: 'olive' }); g.box({ mat: '#c33' }); g.box({ mat: 'planks_oak' }); const T = [{ mat: 'nothing' }], i = 1; if (!T) g.box({ mat: 'planks_' + i })", f = path.join(dir, 'mats.ts'); fs.writeFileSync(f, code)
  assert.deepEqual((await surfaces([f], loadCatalog())).map((x) => /'(\w+)'/.exec(x)[1]), ['brik_red', 'tomatoe', 'olive'], 'also before it runs')
  const s = await bare(code.replace("mat: 'brik_red'", "mat: 'gold'").replace('tomatoe', 'tomato').replace("base: 'olive'", "base: 'planks_oak'")), l = unknownOf(namedIn([f])); await s.close(); assert.deepEqual(l.map((x) => x.name), ['brik_red', 'tomatoe', 'olive']); const lines = told(l, loadCatalog())
  assert.match(lines[0], /g\.box\(\{ mat: 'brik_red' \}\) .*mats\.ts:1  close: .*brick_red/); assert.match(lines[1], /g\.ball\(\{ mat: 'tomatoe' \}\) .*close: tomato/); assert.match(lines[2], /g\.cone\(\{ mat: \{ base: 'olive' \} \}\)/)
})
test('moves named as controls are packed, in a list and in a table', () => { for (const c of [`['roll']`, `{ tapToWalk: true, bite: { label: 'Bite', key: 'Q' }, roll: true }`]) assert.ok(packed(`game({ controls: ${c} }); g.character('toy_knight')`).some((k) => /^clip:.*roll/i.test(k)), c); assert.ok(!packed(`game({ controls: { roll: false } }); g.character('toy_knight')`).some((k) => /^clip:.*roll/i.test(k))) })
test('a toy brings what one plays it with, all of them where the kind stands in no word; and hands come with first person', () => {
  const with_ = (code) => { const f = path.join(dir, 'main.ts'); fs.writeFileSync(f, code); return [...chooseAssets(Object.assign(namesIn([f]), { calls: callsIn([f]) }), cat).chosen.keys()] }, clips = (code) => with_(`g.character('farmer_f', { control: true }); ${code}`).filter((k) => /^clip:universal\/(guitar|drums|fish_catch|mine)$/.test(k)).map((k) => k.slice(15)).sort()
  assert.deepEqual(clips(`g.toy('drum')`), ['drums']); assert.deepEqual(clips(`g.toy('guitar')`), ['guitar']); assert.deepEqual(clips(`g.toy('rod')`), ['fish_catch']); assert.deepEqual(clips(`g.toy('board')`), []); assert.deepEqual(clips('g.toy(p.kind)'), ['drums', 'fish_catch', 'guitar']); assert.deepEqual(clips(`g.use(log, { how: 'chop' })`), ['mine'])
  const hands = (code) => with_(code).includes('model:first_person_hands'); assert.ok(hands(`g.character('farmer_f', { camera: 'first' }); g.use(door, { run })`)); assert.ok(!hands(`g.character('farmer_f', { camera: 'third' }); g.use(door, { run })`)); assert.ok(!hands(`g.character('farmer_f', { camera: 'first' })`))
})
test('a game that names nothing stays small', () => { const got = packed(`g.box({ size: 1, mat: '#c33' })`), always = packed(''); assert.deepEqual(got, always) })
test('patterns and quotes in comments do not confuse it', () => { const got = packed("const re = /it's \"/g, t = `a ${ on ? 'x' : \"barrel\" } b` // don't\ng.prop('crate_wood')"); assert.ok(got.includes('model:crate_wood')); assert.ok(got.includes('model:barrel')); assert.ok(packed("const s = `${a}`; g.prop('barrel'); g.hud.toast(`Ember ${n} of ${N}`, { icon: 'fire' }); g.prop('chest')").includes('model:chest')) })
test('fonts of a theme are packed under every option they can be given with', () => {
  const got = packed(`game({ title: 'X', theme: { title: 'bangers', font: 'nunito', accent: '#ff0000' }, play(g) { g.ui.theme({ base: 'scifi' }) } })`)
  for (const k of ['font:bangers', 'font:nunito', 'font:oxanium', 'font:michroma']) assert.ok(got.includes(k), `${k} is missing`)
  assert.deepEqual(got.filter((k) => /footstep|ambience/.test(k)), [], 'a theme brings no sounds')
})
test('instruments are packed for a style of music, not for a look or a place of the same name', () => {
  const band = (code) => packed(code).filter((k) => k.startsWith('data:band_')).length
  for (const code of ["game({ look: 'horror', music: 'catacombs', play(g) { g.level(MAP, { style: 'dungeon' }) } })", "g.dungeon({ rooms: 9, style: p.style ?? 'dungeon' })", "g.arena({ r: pick(1, 2), style: 'dungeon' })"]) assert.equal(band(code), 0, code)
  for (const code of ["game({ look: 'horror', music: 'horror' })", "game({ look: 'horror', music: { play: { style: 'horror' } } })", "g.level(MAP, { style: 'dungeon' }); g.music({ style: 'dungeon' })", "g.dungeon({ enemy() { g.music({ style: 'dungeon' }) } })", "const STYLE = 'dungeon'; g.level(MAP, { style: STYLE }); g.music({ style: STYLE })", "game({ assets: ['dungeon'] })"]) assert.ok(band(code) > 2, code)
})
test('background sounds are packed where they are heard, not wherever the word stands', () => {
  const quiet = packed(`const PLANETS = [{ kind: 'lava', seed: 3 }, 'station', 'fan', 'mine']; b.add('station', 1, C, { name: 'Toll' }); g.ambience('spaceship_interior'); sky(['harbour'])`)
  assert.deepEqual(quiet.filter((k) => k.startsWith('ambience:')), ['ambience:spaceship_interior'])
  for (const [code, k] of [[`g.world({ biome: 'volcano' })`, 'ambience:lava'], [`g.ambience(['rain', 'city'])`, 'ambience:rain_light'], [`g.sky({ weather: 'storm' })`, 'ambience:rain_heavy'], [`g.sfx('campfire', { loop: true })`, 'ambience:campfire'], [`const L = [{ biome: 'autumn' }]; g.world({ biome: L[0].biome })`, 'ambience:wind_reeds'], [`const PLACES = ['tavern']; g.ambience(PLACES[0])`, 'ambience:tavern'], [`for (const biome of ['lava', 'volcano']) g.world({ biome, size: 9 })`, 'ambience:lava']]) assert.ok(packed(code).includes(k), `${k} is missing for ${code}`)
})
