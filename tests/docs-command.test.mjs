// ./geco docs must answer whatever an agent asks. The questions are the ones agents asked in real runs, right or wrong names alike.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../tools/build.mjs'
import { docs, LIMIT, topics } from '../tools/docs.mjs'

/** What was asked, and what the answer must hold. */
const ASKED = {
  'save game': ['checkpoint('], 'try again after death': ['checkpoint('], 'damage indicator': ['arc'],
  'guitar hero': ['rhythm'], beatmap: ['chart'], calibration: ['RhythmCall.timing'], 'shoot on the beat': ['onBeat('], 'g.song': ['SongOptions:', 'track'], ChartNote: ['avoid'], RhythmOptions: ['part?', 'rate?'],
  // names that exist
  'g.hud': ['banner(', 'marker(', 'HudMarkerOptions'], 'g.hud.marker': ['HudMarkerOptions:', 'edge'], 'g.hud.html': ['HudAnchor:', "'bottom-right'"], 'g.camera.follow': ['CameraOptions:', "'chase'"], 'g.fx.define': ['FxRecipeOptions:', 'layers'], 'g.render.toScreen': ['front: boolean'],
  'g.render.pipeline.post': ['bloom', 'vignette'], 'g.sky.set': ['SkyOptions:', 'seconds'], 'g.ui': ['panel('], 'g.assets': ['texture(', 'json('], 'g.camera': ['three: PerspectiveCamera'], 'g.save': ['between visits'], 'World.clear': ['circle'], 'hero.arm': ['GunOptions:', "'shotgun'"], 'Character.hurt': ['HurtOptions'], 'g.scene': ['three.js'],
  'g.character': ['CharacterOptions:', '+ EntityOptions (./geco docs EntityOptions): ', 'Gives back Character'], 'g.dungeon': ['LevelMapOptions', 'Gives back Dungeon'], 'g.light': ['Gives back Lamp', 'power'], 'g.capsule': ['ShapeOptions'], game: ['title', 'plugins'], GameOptions: ['title'],
  // a class is a class, a page is a page
  Ui: ['panel(', 'theme('], Audio: ['duck('], Fx: ['FxOptions:'], Assets: ['texture('], Physics: ['gravity'], Sky: ['strike('], Match: ['left'], Hud: ['boss('], World: ['flatten('], Lamp: ['color', 'power', 'range'], Door: ['open(', 'close('], LevelRoom: ['center', 'kind', 'cells'], Pilot: ['goTo('], Entity: ['heal(', 'addTag('], Inputs: ['bindings('], ui: ['# Interface'],
  // types and their words
  Wave: ["'tri'"], CellKind: ["'pillar'"], BiomeName: ["'meadow'"], LookName: ["'storybook'"], ThemeName: ["'candy'"], RecipeOptions: ['wave?', "'tri'", "'vibes'"], BodyOptions: ["'kinematic'"], HudGoalOptions: ['HudGoalOptions:', 'done?'], globalUniforms: ["from 'geco'"], vec: ["from 'geco'"],
  // names that do not exist
  FxRecipe: ['FxRecipeOptions:'], MenuItem: ['MenuItemOptions:'], MenuConfig: ['MenuOptions:'], MinimapOptions: ['HudMinimapOptions:'], TextOptions: ['HudTextOptions:'], HtmlOptions: ['HudHtmlOptions:'], WinOptions: ['EndOptions:'], PanelOptions: ['Ui.panel('], BannerOptions: ['HudBannerOptions:', 'hold?'], CameraShotOptions: ['CameraRig.shot('], ModelOptions: ['SculptOptions:'],
  MatOptions: ['g.mat('], LookOptions: ['g.look('], TintLike: ['Tint:'], AudioEngine: ['Audio.engine('], QualitySettings: ['Quality:'], LevelItem: ['LevelOptions:'], Pointer: ['ground: Vector3'], 'Autopilot.tap': ['goTo'], 'g.charcter': ['CharacterOptions:'], HudAt: ['HudAnchor'],
  // as the search and the shell name things
  'CharacterOptions.speed': ['speed?: number'], 'game().music': ['MusicOptions'], 'docs/combat.md': ['# Combat'], hero: ['jumpUp('], Hero: ['jumpUp('], t: ['goTo('], THREE: ["from 'geco'"], Vector3: ['three.js', 'vec('], 'THREE.Mesh': ['three.js'], tick: ['Plugin.tick'], charcter: ['CharacterOptions:'],
  // questions
  'tower defence': ['g.siege:'], 'radial menu': ['g.wheel:'], 'g.board': ['BoardOptions:', "'volcano'"], 'g.builder': ['BuildKindOptions', 'purse'], 'g.siege': ['FoeOptions', 'waves'], 'city builder': ['g.builder('],
  'view distance': ['three.far'], 'draw distance': ['three.far'], 'far plane': ['three.far'], 'how far does the camera see': ['three.far'], skybox: ['hdri'], cubemap: ['hdri'], 'environment map': ['setEnvironment'], 'pointer lock': ['turned by mouse'], 'vertex colors': ['gMat'], 'load json': ['g.assets.json'], missile: ['homing'], 'wall jump': ['skills'],
  'own camera steering': ['docs engine'], 'demo backdrop title camera': ['g.demo'], 'what ends a round': ['g.lose()'], 'css units': ['theme'], panel: ['Ui.panel'],
}
test('every question of the trials has its answer', () => {
  const bad = []
  for (const [q, needs] of Object.entries(ASKED)) { let a = ''; try { a = docs(q) } catch (e) { a = `NOTHING ${e.message}` } for (const n of needs) if (!a.includes(n)) bad.push(`docs ${q}: no "${n}" in\n      ${a.slice(0, 200).replace(/\n/g, '\n      ')}`) }
  assert.deepEqual(bad, [], bad.join('\n'))
})
test('answers are short', () => {
  const big = Object.keys(ASKED).map((q) => [q, docs(q).length]).filter(([q, n]) => n > (q === 'ui' ? 6500 : 5700)); assert.deepEqual(big, [])
  assert.ok(docs('g').length < 4200, `docs g: ${docs('g').length}`); assert.ok(docs('').length < 4200)
  assert.ok(docs('g.prop PropOptions EntityOptions').split('Keeps').length <= 2)
})
test('a list is answered as far as it is known', () => {
  const a = docs('g.dungeon LevelRoom combat Flumph game g.hud.marker'); for (const x of ['DungeonOptions:', 'center', '# Combat', 'Nothing is called Flumph', 'plugins', 'HudMarkerOptions:']) assert.ok(a.includes(x), x)
  assert.equal(docs('LevelMapOptions g.level').split('ceiling?').length, 2, 'the same list is printed once')
  assert.throws(() => docs('Xyzzyplugh'), /Nothing about/); for (const x of ['constructor', '__proto__', 'g.toString']) try { docs(x) } catch (e) { assert.equal(e.name, 'UsageError', `${x}: ${e.message}`) }
})
test('a long answer stops at a border and says how to go on', () => {
  const all = topics().map((t) => t.name), seen = []; let ask = all.join(' '), turns = 0
  while (ask) { const a = docs(ask); assert.ok(a.length <= LIMIT, `${a.length} characters`); seen.push(...all.filter((t) => a.includes(fs.readFileSync(path.join(ROOT, 'docs', t + '.md'), 'utf8').trim()))); ask = /The rest: \.\/geco docs (.*)$/.exec(a)?.[1]; assert.ok(++turns < 12) }
  assert.deepEqual(seen, all)
})
test('the guide sends nobody to more than one answer holds', () => {
  const guide = fs.readFileSync(path.join(ROOT, 'GUIDE.md'), 'utf8'), rows = [...guide.slice(guide.indexOf('| Kind |')).matchAll(/^\| ([^|]+) \| ([a-z ]+) \|$/gm)].slice(0); assert.ok(rows.length >= 9)
  for (const [, kind, pages] of rows) { for (const p of pages.split(' ')) assert.ok(topics().some((t) => t.name === p), `no page ${p}`); const a = docs(`models ui ${pages}`); assert.ok(!a.includes('The answer is full'), `${kind}: ${pages} is more than one answer`) }
  const named = topics().filter((t) => !new RegExp(`\\b${t.name}\\b`).test(guide.slice(guide.indexOf('## What to read')))); assert.deepEqual(named.map((t) => t.name), [], 'every page is named in the guide')
  assert.ok(guide.length < 11000, `GUIDE.md has ${guide.length} characters`)
})
