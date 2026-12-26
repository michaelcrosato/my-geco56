// ./geco docs must answer whatever an agent asks. The questions are the ones agents asked in real runs, right or wrong names alike.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../tools/build.mjs'
import { all, answer } from '../tools/instead.mjs'
import { docs, LIMIT, topics } from '../tools/docs.mjs'

/** What was asked, and what the answer must hold. */
const ASKED = {
  'compose my own music': ['MusicStyleOptions'], 'own music arrangement': ['MusicStyleOptions'], 'change the instruments of the music': ['MusicStyleOptions'], 'picture of my model for a card': ['g.picture('], 'thumbnail of a model': ['g.picture('], 'inventory icons from my models': ['g.picture('], 'character with several choices in the lobby': ['figure'],
  'how do scenes change': ['scenes'], 'what is kept between scenes': ['g.session'], 'g.demo': ['title'], 'pause the game': ['g.pause'], 'scene transition': ['fade'],
  'g.settings': ['volume', 'quality'], brightness: ['g.settings'], 'master volume': ['volume'],
  'compute shader': ['compute'],
  'fog bank': ['g.mist'], 'smoke bomb': ['g.mist'], smokescreen: ['g.mist'], 'low fog': ['g.mist'], 'fog on the floor': ['mist'], 'steam from a pipe': ['g.mist'], 'god rays': ['rays'], 'light shafts': ['rays'], 'volumetric light': ['rays'], 'volumetric fog': ['g.mist'], 'how do I hide in smoke': ['g.mist'], 'g.mist': ['MistOptions:', 'density'],
  'save game': ['checkpoint('], 'try again after death': ['checkpoint('], 'damage indicator': ['arc'],
  'guitar hero': ['rhythm'], beatmap: ['chart'], calibration: ['RhythmCall.timing'], 'shoot on the beat': ['onBeat('], 'g.song': ['SongOptions:', 'track'], ChartNote: ['avoid'], RhythmOptions: ['part?', 'rate?'],
  // names that exist
  'g.hud': ['banner(', 'marker(', 'HudMarkerOptions'], 'g.hud.marker': ['HudMarkerOptions:', 'edge'], 'g.hud.html': ['HudAnchor:', "'bottom-right'"], 'g.camera.follow': ['CameraOptions:', "'chase'"], 'g.fx.define': ['FxRecipeOptions:', 'layers'], 'g.render.toScreen': ['front: boolean'],
  'g.render.pipeline.post': ['bloom', 'vignette'], 'color bleeding': ['bounce'], 'global illumination': ['bounce'], 'bounced light': ['bounce'], 'ambient occlusion': ['ao'], 'ssao': ['ao'], reflections: ['mirrors'], 'how do I make a floor reflect': ['mirrors'], ssr: ['mirrors'], 'wet road': ['mirror', 'docs shapes'], 'mirror floor': ['mirrors'], 'g.sky.set': ['SkyOptions:', 'seconds'], 'g.ui': ['panel('], 'g.assets': ['texture(', 'json('], 'g.camera': ['three: PerspectiveCamera'], 'g.save': ['between visits'], 'World.clear': ['circle'], 'hero.arm': ['GunOptions:', "'shotgun'"], 'Character.hurt': ['HurtOptions'], 'g.scene': ['three.js'],
  'g.character': ['CharacterOptions:', '+ EntityOptions (./geco docs EntityOptions): ', 'Gives back Character'], 'g.dungeon': ['LevelMapOptions', 'Gives back Dungeon'], 'g.light': ['Gives back Lamp', 'power'], 'g.capsule': ['ShapeOptions'], game: ['title', 'plugins'], GameOptions: ['title'],
  // a class is a class, a page is a page
  Ui: ['panel(', 'theme('], Audio: ['duck('], Fx: ['FxOptions:'], Assets: ['texture('], Physics: ['gravity'], Sky: ['strike('], Match: ['left'], Hud: ['boss('], World: ['flatten('], Lamp: ['color', 'power', 'range'], Door: ['open(', 'close('], LevelRoom: ['center', 'kind', 'cells'], Pilot: ['goTo('], Entity: ['heal(', 'addTag('], Inputs: ['bindings('], ui: ['# Interface'],
  // types and their words
  Wave: ["'tri'"], CellKind: ["'pillar'"], BiomeName: ["'meadow'"], LookName: ["'storybook'"], ThemeName: ["'candy'"], RecipeOptions: ['wave?', "'tri'", "'vibes'"], BodyOptions: ["'kinematic'"], HudGoalOptions: ['HudGoalOptions:', 'done?'], hook: ["from 'geco'"], Shader: ['WGSL'], 'own shader': ['# Shaders'], 'how do I write a shader': ['docs shaders'], onBeforeCompile: ['# Shaders'], 'THREE.ShaderMaterial': ['# Shaders'], WebGLRenderTarget: ['# Shaders'], prepare: ['g.prepare'], vec: ["from 'geco'"],
  // names that do not exist
  FxRecipe: ['FxRecipeOptions:'], MenuItem: ['MenuItemOptions:'], MenuConfig: ['MenuOptions:'], MinimapOptions: ['HudMinimapOptions:'], TextOptions: ['HudTextOptions:'], HtmlOptions: ['HudHtmlOptions:'], WinOptions: ['EndOptions:'], PanelOptions: ['Ui.panel('], BannerOptions: ['HudBannerOptions:', 'hold?'], CameraShotOptions: ['CameraRig.shot('], ModelOptions: ['SculptOptions:'],
  MatOptions: ['g.mat('], LookOptions: ['g.look('], TintLike: ['Tint:'], AudioEngine: ['Audio.engine('], QualitySettings: ['Quality:'], LevelItem: ['LevelOptions:'], Pointer: ['ground: Vector3'], 'Autopilot.tap': ['goTo'], 'g.charcter': ['CharacterOptions:'], HudAt: ['HudAnchor'],
  // as the search and the shell name things
  'CharacterOptions.speed': ['speed?: number'], 'game().music': ['MusicOptions'], 'docs/combat.md': ['# Combat'], hero: ['jumpUp('], Hero: ['jumpUp('], t: ['goTo(', 'langs: '], THREE: ["from 'geco'"], Vector3: ['three.js', 'vec('], 'THREE.Mesh': ['three.js'], tick: ['Plugin.tick'], charcter: ['CharacterOptions:'],
  // questions
  'tower defence': ['g.siege:'], 'radial menu': ['g.wheel:'], 'g.board': ['BoardOptions:', "'volcano'"], 'g.builder': ['BuildKindOptions', 'purse'], 'g.siege': ['FoeOptions', 'waves'], 'city builder': ['g.town'],
  'view distance': ['three.far'], 'draw distance': ['three.far'], 'far plane': ['three.far'], 'how far does the camera see': ['three.far'], skybox: ['hdri'], cubemap: ['hdri'], 'environment map': ['setEnvironment'], 'pointer lock': ['turned by mouse'], 'vertex colors': ['gMat'], 'load json': ['g.assets.json'], missile: ['homing'], 'wall jump': ['skills'],
  'own settings': ['ShellOptions.settings'], 'how do I add a button to the pause menu': ['ShellOptions.pause'], 'sliders in my own menu': ['docs menus'], checkbox: ['RowOptions.toggle'], 'keyboard navigation for my own html': ['g.ui.nav.over'], 'g.ui.sheet': ['SheetOptions:', 'Gives back OpenSheet'], 'g.ui.nav.over': ['OverOptions:'], RowOptions: ['slide?', 'locked?'], 'disable the pause menu': ['`menu: false`'],
  html: ['# HTML of your own'], 'own title screen': ['Ui.screen'], 'title screen with my own html': ['Ui.screen'], 'g.ui.screen': ['ScreenOptions:', 'Gives back OpenScreen'], 'second player joins without the lobby': ['Ui.seats'], 'g.ui.seats': ['SeatsOptions:'], 'own end screen instead of the win panel': ['done your own end screen'], 'list of languages for my menu': ['t.langs'],
  'own camera steering': ['docs engine'], 'demo backdrop title camera': ['g.demo'], 'what ends a round': ['g.lose()'], 'css units': ['theme'], panel: ['Ui.panel'], 'what is Entity?': ['heal('], 'how do I use g.hud.goal?': ['HudGoalOptions:'], 'g.device': ['DeviceOptions:', 'self: Device', 'Gives back Device'],
  'overlapping text': ['data-solid'], 'my own html overlaps the hud': ['data-solid'], 'safe area': ['free('], 'which part of the screen is free': ['Hud.free'], 'g.hud.free': ['FreeRect'], 'banner covers the hero': ['g.hud.busy'], 'text over the action': ['g.hud.busy'], 'too many messages during a fight': ['g.hud.busy'],
  // whole sentences, also with capitals and full stops
  'how do I lock a door with a key': ['Door.lock'], 'How do I make a boss': ["g.brain(king, 'boss'"], 'how to make a boss.': ["g.brain(king, 'boss'"], 'how to make an NPC talk': ['Character.talk'], 'Tower defence': ['g.siege:'], 'How do I hide in a locker?': ['g.hide:'], 'how do I add a checkpoint': ['g.checkpoint:'], 'how do I spawn enemies': ['g.waves:'],
  'how do I replay a goal': ['g.replay:'], 'How do I add a flashlight': ['hero.torch('], 'make a grenade': ['g.explode('], 'how do I play my own sound file': ['`assets` folder'], 'How do I drive a car': ['g.vehicle:'], 'how to get out of a car': ['car.enter(who)'], 'a shop where the player buys weapons': ['g.shop:'], 'how do I give the player a second life': ['g.respawn:'],
  'how do I make a jump pad': ['g.spring'], 'How do I make the floor slippery': ['grip'], 'how do I build a maze': ['g.dungeon:'], elevator: ['g.platform:'], 'grappling hook': ['g.rope'], 'teleport the player': ['Entity.pos'], 'How do I translate the game': ['words'], 'How do I detect that two things touch': ["g.on('touch'"], 'an enemy that shoots at me': ['`ranged`'],
  'What happens when the player falls off the map?': ["'fell'"], 'how do I save the high score': ['g.win'], 'make the game harder over time': ['skill'], 'how do I test my game': ['docs testing'], 'day night cycle': ['SkyOptions.cycle'], 'how do I end the level when all enemies are dead': ["g.count('enemy')"], 'make it rain': ['weather'],
  'slippery ice': ['grip'], mud: ['g.puddle'], glue: ['g.puddle'], 'conveyor belt': ['PlatformOptions.belt'], turntable: ['spin'], 'falling tiles': ['g.floor'], 'a floor that breaks under the player': ['g.floor'], hexagons: ['arenas'], sweeper: ['g.hazard'], 'rotating bar': ['sweeper'], cannon: ['g.hazard'], 'wind that pushes people': ['arenas'], 'shockwave to jump over': ['ShockwaveOptions.power'], 'leaning floor': ['FloorOptions.lean'], 'party bot': ['brawler'], 'g.floor': ['crumble?', 'Gives back Floor'], 'g.hazard': ['PerilOptions', 'arms?'], 'where is a safe place on the floor': ['refuge'],
  attract: ['# The game shows itself'], 'demo mode for the title': ['attract'], 'how do I make a trailer': ['attract'], screensaver: ['attract'], 'hide the hud': ['noui'], Bot: ['explore('], ClipOptions: ['ClipShot', 'caption'],
  challenges: ['# Challenges'], minigame: ['docs challenges'], 'how do I make a minigame': ['docs challenges'], 'g.challenge': ['left', 'cleared'], ChallengeOptions: ['verb: ', 'goal: string'], 'g.challenges': ['open(', 'start('],
  tune: ['T.run'], 'dev mode': ['docs dev'], 'god mode': ['Dev.god'], 'debug view of the hitboxes': ['Shapes of physics'], 'free camera': ['Dev.camera'], 'how do I see the frame rate': ['docs dev'], 'g.dev': ['set(', 'touched'], Dev: ['god', 'step('], 'sliders for speed and gravity': ['docs dev'], cheats: ['docs dev'],
  dualsense: ['docs pads'], 'light bar': ['docs pads'], 'adaptive triggers': ['docs pads'], gyro: ['tilt'], 'how do I make the controller vibrate': ['rumble('], 'touchpad swipe': ['swipe_left'], 'player.pad': ['trigger(', 'speaker('], TriggerOptions: ['TriggerOptions:', "'weapon'"], 'playstation or xbox button icons': ['Button signs'], 'talk into the microphone': ['mic'],
  blackout: ['power: 0'], 'turn off the lights': ['power: 0'], spectators: ["'cloud'"], elimination: ["'cloud'"], 'obstacles on the road': ['dodge'], chicane: ['dodge'], 'a guard in a horror game': ['hunts'],
  // races
  podium: ['g.ceremony'], 'award ceremony': ['g.ceremony'], 'rubber banding': ['catchup'], 'a shortcut that opens and closes': ['ShortcutOptions.open'], 'falling rocks on the track': ['race.hazard'], 'ice on the road': ['TrackOptions.zones'], 'a gap in the road': ['gaps'], 'my own character as driver': ['RacerOptions.driver'], 'how do I test a race': ['t.drive'], 'g.race': ['now', 'drive('], RacerOptions: ['feel?', 'rival?'], 'g.ceremony': ['CeremonyOptions:', 'who?'], 'Race.hazard': ['RoadHazardOptions:', 'ahead?'], 'Race.sweep': ['SweepOptions:', 'by?'], TrackOptions: ['gaps?', 'zones?', 'free?'], tracks: ['# Tracks'],
  // abilities, powers, factors
  abilities: ['# Abilities'], ability: ['g.abilities'], 'how do I add a cooldown': ['PlayerAbilityOptions.every'], cooldown: ['g.abilities', 'every'], 'power-up': ['Entity.power'], 'how do I make a power-up': ['Entity.power'], buff: ['Entity.power'], debuff: ['Entity.mod'], 'charge attack': ['charge'], 'charge up a jump': ['charge'], 'aim a spell': ['g.abilities'], invincibility: ['Entity.safe'], 'double damage': ['taken'], 'slow an enemy': ['e.mod(', 'afflict'], 'freeze enemies': ['Entity.afflict'],
  'let the player choose a place on the ground': ['g.aim'], 'g.aim': ['AimAskOptions:', 'text'], 'g.abilities': ['PlayerAbilityOptions:', 'stock'], AimOptions: ['snap?', 'valid?'], 'slow motion while aiming': ['AimOptions.slow'], 'skill button': ['g.abilities'], ultimate: ['g.abilities'], mana: ['PlayerAbilityOptions.when'], 'ground target': ['g.aim'], 'speed boost': ['Entity.power'], 'e.mod': ['ModOptions:', 'taken'], 'e.power': ['PowerOptions:', 'uses'],
  // races without a road, things of one's own, recordings
  'race without a road': ['gates'], 'boat race': ['gates'], slalom: ['gates'], buoys: ['gates'], checkpoints: ['checkpoint'], 'how do I race through rings in the air': ['gates'], 'missed gate': ['penalty'], 'swimming race': ['craft'], 'a race on foot': ['craft'], 'next checkpoint marker': ['gates'], RaceOptions: ['gates?', 'craft?'], Course: ['gates'], Racer: ['gate', 'missed'],
  'my own vehicle physics': ['g.actor'], 'custom vehicle': ['g.actor'], 'how do I move something with my own code': ['g.actor'], hovercraft: ['Actor.settle'], 'marble game': ['g.actor'], 'g.actor': ['ActorOptions:', 'step?', 'Gives back Actor'], Actor: ['settle(', 'under('], 'float on water': ['settle'], 'stay on the ground': ['settle'], 'ride a creature': ['rider'],
  'g.record': ['run.text()', 'g.replay'], RecordOptions: ['numbers?'], 'record a run': ['g.record'], 'ghost of the best run': ['ghost'], 'g.ghost': ['like'], 'replay the whole race': ['g.replay'], 'show the run again behind the result': ['g.replay'], ReplayOptions: ['camera?', "'film'"], 'send positions to other players': ['Recording.more'], Recording: ['text()', 'more('],
  // missions, the way there, lessons
  mission: ['MissionOptions:', 'Gives back MissionRun'], missions: ['# Missions'], quest: ['g.mission', 'docs missions'], 'how do I make a quest': ['g.mission'], 'side quest': ['g.mission'], objective: ['g.hud.goal', 'g.mission'], waypoint: ['g.guide'], 'show the player where to go': ['g.guide'], 'the player does not know where to go': ['g.guide'], 'quest arrow': ['g.guide'], 'where should the player go': ['g.guide', 'docs missions'], 'arrow to target': ['g.guide'], 'objective marker': ['g.guide'], 'arrow that points to the target': ['g.guide'], 'how do I show the way to the next gate': ['g.guide'], compass: ['g.guide'], gps: ['g.roads'], 'GPS route along the roads': ['g.roads', 'GuideOptions.route'],
  tutorial: ['g.lessons'], 'teach the controls': ['g.lessons'], 'time limit': ['Mission.limit'], 'how do I let the player try a mission again': ['MissionOptions.retry'], 'g.guide': ['GuideOptions:', 'Gives back Guide', 'Also g.guide has'], 'g.lessons': ['LessonOptions:', 'LessonsOptions:', 'skip()'], 'g.roads': ['route(', 'add('], Mission: ['near(', 'use(', 'own('], 'g.missions': ['follow(', 'won('], LessonOptions: ['times?'], 'g.hud.waypoint': ['GuideOptions:'], 'g.water': ['WaterOptions:', 'Also g.water has'],
  // the sea
  ocean: ['g.water', "kind: 'ocean'"], sea: ['docs water', 'waves'], 'rough sea': ['waves'], 'storm at sea': ['sea.waves', 'g.tween(sea'], caustics: ['docs water'], underwater: ['docs water'], foam: ['docs water'], whitecaps: ['docs water'], tide: ['world.sea.level'], 'how do I make waves higher': ['Water.waves'], 'a boat that rocks on the waves': ['settle(dt)'], 'water waves height': ['g.water'],
  // sneaking
  stealth: ['g.guard(', 'g.lit('], sneak: ['AutopilotOptions.sneak', 'g.guard'], shadow: ['BrainOptions.shadows'], alarm: ['raise(', 'level'], patrol: ['BrainOptions.patrol', 'g.guard'], guard: ['g.guard(', 'GuardOptions:'], takedown: ['Brain.takedown', 'docs stealth'], visibility: ['docs stealth', 'exposure'],
  'g.lit': ['0 dark to 1 bright'], 'light level': ['g.lit'], 'how do guards call for help': ['alarm'], 'a monster that is afraid of light': ['light'], 'g.hud.eye': ['docs stealth'], 'g.guard': ['GuardOptions:', 'takedown', 'Gives back Brain'], 'how do I sneak past a guard': ['g.guard'],
  'playwright': ['Real hands'], 'press a real key in a test': ['key('], 'test my game with a controller': ['pad('], 'memory leak': ['leaves in memory'], 'Pilot.pad': ['PilotPad'], 'check a finished html file': ['game.html'],
  // texts in other languages
  translation: ['docs words'], i18n: ['docs words'], 'how do I translate my game': ['docs words'], localization: ['docs words'], 'right to left': ['mirrored'], plurals: ['t.n('], 'language menu': ['docs words'], 'g.ui.language': ['language(code'], Translate: ['list('], 't.n': ['t.n(count'], 't.wait': ['t.wait('], 'game().lines': ['t(\'guard.greet\''], BriefOptions: ['wordPlay?'],
  // rules of one's own on an arena, and other things a first game asked for in vain
  'bot that chases one player and flees from another': ['wants'], 'hot potato': ['docs match'], 'king of the hill': ['docs match'], BotWishOptions: ['from?', 'dash?'], 'points of each player on the screen': ['beside the names'], 'somebody falls out of the arena and comes back': ["'fell'"], 'a model that nobody bumps into': ['BodyOptions.body'], 'walk through a wall': ["'none'"],
  'turn a place into a vector': ['toVec('], PutOptions: ['PropOptions:', "'none'"], ModelPutOptions: ['PropOptions:'], Input: ['{ move, dir,'], 'let the computer play my seat': ['g.bot:'],
  // the page around the game
  'loading screen': ['load.html'], favicon: ['PageOptions.icon'], 'head tags': ['head.html'], 'meta tags': ['PageOptions.meta'], 'splash screen': ['load.html'], 'why is my file so big': ['--assets'], 'my level takes too long to build': ['yield'], 'how do I show a card between levels': ['card: {'], 'a script before the engine': ['docs page'], PageOptions: ['PageOptions:', 'icon?'], LoadingOptions: ['tips?'], CardOptions: ['seconds?'], 'game().physics': ['starts sooner'],
}
test('every question of the trials has its answer', () => {
  const bad = []
  for (const [q, needs] of Object.entries(ASKED)) { let a = ''; try { a = docs(q) } catch (e) { a = `NOTHING ${e.message}` } for (const n of needs) if (!a.includes(n)) bad.push(`docs ${q}: no "${n}" in\n      ${a.slice(0, 200).replace(/\n/g, '\n      ')}`) }
  assert.deepEqual(bad, [], bad.join('\n'))
})
test('answers are short', () => {
  const big = Object.keys(ASKED).map((q) => [q, docs(q).length]).filter(([q, n]) => n > (/^(ui|html|game|GameOptions|Entity|Pilot|t|what is Entity\?|onBeforeCompile|THREE\.ShaderMaterial|WebGLRenderTarget)$/.test(q) ? 7000 /* a whole page, or the largest lists */ : 5700)); assert.deepEqual(big, [])
  assert.ok(docs('g').length < 4200, `docs g: ${docs('g').length}`); assert.ok(docs('').length < 5400)
  assert.ok(docs('g.prop PropOptions EntityOptions').split('Keeps').length <= 2)
})
test('a question gets lines, not whole pages', () => {
  const long = Object.keys(ASKED).filter((q) => /^(how|what|make|a) /i.test(q) && !/ g\./.test(q)).map((q) => [q, docs(q)]).filter(([q, a]) => !/^Lines about/.test(a) && q !== 'what is Entity?' || a.length > 2600 && q !== 'what is Entity?'); assert.deepEqual(long.map(([q, a]) => `${q}: ${a.slice(0, 80)}`), [])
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
test('words of other engines are answered with ours, and every answer exists', () => {
  const l = all(); assert.ok(l.length > 400); assert.deepEqual(l.filter((x) => !x[2]).map((x) => `${x[0]}.${x[1]}`), [], 'lead nowhere'); assert.deepEqual(l.filter((x) => x[3]).map((x) => `${x[0]}.${x[1]}`), [], 'exist here under that very name')
  for (const [q, ours] of [['sphere', 'g.ball'], ['hero.playAnimation', 'hero.play('], ['e.destroy', '.remove()'], ['g.random', 'g.range('], ['Maker.sphere', 'm.ball('], ['g.playSound', 'g.sfx('], ['velocity', 'e.vel']]) assert.ok(docs(q).includes(ours), `${q}: ${docs(q).slice(0, 200)}`)
  const lacks = (n) => answer(`No matching export in "engine/index.ts" for import "${n}"`); assert.match(lacks('Vector3'), /import \{ THREE \} from 'geco'/); assert.match(lacks('Charakter'), /Character/); assert.match(lacks('globalUniforms'), /WGSL/); assert.match(answer(`Module '"geco"' has no exported member 'GLOBAL_PARS'.`), /docs shaders/)
  assert.match(answer("Property 'lookAt' does not exist on type 'Character & Steered'."), /hero\.face\(/); assert.match(answer('TypeError: g.camera.lookAt is not a function'), /g\.camera\.look\(/); assert.equal(answer("Property 'speeed' does not exist on type 'Character'."), undefined)
})
