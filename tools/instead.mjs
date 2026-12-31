// What things are called here that other engines call something else. Whoever has written three.js, Unity, Godot, Phaser or Babylon brings their
// words along; the type check, a game that runs and ./geco docs answer them with ours. Everything on the right side exists: a test looks.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
import { closest } from './words.mjs'

/** 'theirs also': 'ours', by class; an answer that begins with g. or with the name of a class is somewhere else. A class knows the words of those it is made of as well. */
const OURS = {
  Game: {
    'endlesscorridor infinitecorridor infinitehallway endlesshallway loopingcorridor loopinghallway': 'endless',
    'endlessrunner infiniterunner autorunner autorun lanerunner runnergame temple lanes downhill ski skiing descent rafting treadmill': 'runner',
    'sphere addsphere createsphere': 'ball', 'cube addbox addcube createbox cuboid': 'box', 'ground createfloor createground': 'plane', 'createentity addentity addobject': 'add', 'createcharacter human person npc': 'character', 'car kart plane3 addvehicle': 'vehicle', 'tree trees rocks foliage': 'scatter', 'terrain landscape heightmap': 'world',
    'reflector planarreflection reflectionplane lookingglass': 'mirror', 'rendertexture rendertotexture cctv securitycamera surveillance camerafeed pictureinpicture pip secondcamera subviewport viewporttexture': 'view', 'teleporter wormhole stargate gateway warp': 'portal',
    'thumbnail snapshot screenshotof rendertoimage rendericon iconof previewof modelicon': 'picture', 'playsound playsfx sound playaudio audioclip': 'sfx', 'playmusic setmusic bgm': 'music', 'settimeout delay timeout schedule later invoke': 'after', 'setinterval interval repeat loop': 'every', 'sleep': 'wait', 'onupdate tick everyframe': 'update', 'onframe onrender lateupdate': 'frame',
    'random rand randomrange randfloat uniform': 'range', 'randint randomint randrange': 'int', 'choice choose sample randomchoice randompick randomitem': 'pick', 'raycast castray': 'ray', 'lineofsight cansee2 visiblefrom': 'canSee', 'closest findnearest getnearest': 'nearest', 'overlap overlapsphere inradius nearby getnearby': 'near', 'findall findbytag getbytag getentitiesbytag query withtag tagged findobjectswithtag': 'all', 'get getentity getobject': 'find',
    'loadscene changescene switchscene startscene goto setscene': 'go', 'retry reload startover': 'restart', 'gameover fail defeat': 'lose', 'victory wingame complete levelcomplete': 'win', 'addeventlistener listen subscribe once addlistener': 'on', 'dispatch dispatchevent fire publish': 'emit', 'screenshake camerashake shakecamera': 'shake', 'slowmotion timescale settimescale': 'slowmo', 'particles particle emitparticles effect addeffect vfx': 'fx', 'explosion boom': 'explode',
    'corruption creep blight infection wildfire firespread groundcover scorch snowcover ash frost thaw overgrow': 'veil', 'footprints footprint footmarks tyretracks': 'prints', 'pavement paving paved plaza patio deck carpark parkinglot dancefloor court courtyard': 'pave', 'whereami currentzone currentarea areaname zonename locationname': 'place',
    'message notify notification alert toast': 'g.hud.toast', 'freeze freezeframe hitpause': 'hitstop', 'wall walls': 'box', 'text label drawtext print': 'g.hud.text', 'dialog dialogue talk speech': 'say', 'choicebox prompt question': 'ask', 'pointlight addlight lamp spotlight': 'light', 'item collectible coin powerup collect': 'pickup', 'trigger triggerzone area region': 'zone', 'projectile bullet firebullet throwball': 'shoot', 'savegame autosave': 'checkpoint', 'pathfinding navmesh findpath': 'nav', 'timer countdown': 'g.hud.timer', 'quest quests startquest addquest startmission addmission job task objective': 'mission', 'waypoint waypoints objectivemarker questmarker showpath showway navigationarrow arrowto compass': 'guide', 'tutorial tutorials teach onboarding': 'lessons', 'road roadnetwork streets gps': 'roads', 'heightat getheight terrainheight': 'groundAt',
    'inventory backpack hotbar satchel addinventory createinventory storage chest crafting craft recipe recipes': 'bag', 'farm garden crop crops plant plants plot farmland soil addfield tilemap2 grow harvest': 'field', 'calendar season seasons dayscycle daynight daycycle daynightcycle sleep nextday newday': 'days', 'furniture decorate decoration placement placeobject buildmode building2 housing construct': 'placing',
    'spot freespot randomspot randomplace randompoint randomposition randompos freeplace getrandomposition spawnpoint': 'World.random', 'spots randomspots randompoints randompositions spawnpoints': 'World.spots',
  },
  Entity: {
    'position setposition getposition translate teleport setpos x y z transform': 'pos', 'rotation rotate angle heading roty setangle': 'yaw', 'setrotation euler quaternion': 'setRot', 'lookat turnto faceto looktowards faceto': 'face', 'velocity setvelocity linearvelocity getvelocity': 'vel', 'applyforce addforce applyimpulse addimpulse impulse knockback addvelocity': 'push',
    'destroy dispose delete despawn free queuefree removefromscene removefromparent': 'remove', 'kill': 'die', 'damage takedamage harm dealdamage applydamage': 'hurt', 'health hitpoints gethealth sethealth': 'hp', 'maxhealth': 'maxHp', 'distanceto distance getdistance': 'dist', 'directionto': 'dirTo', 'addeventlistener listen subscribe once addlistener': 'on', 'dispatch dispatchevent trigger fire': 'emit',
    'hastag tagged isingroup comparetag': 'is', 'userdata getcomponent addcomponent props': 'data', 'mesh object3d node group scene': 'object', 'setcolor color settint material setmaterial': 'tint', 'setvisible show hide': 'visible', 'setscale size setsize': 'scale', 'addchild parentto attachto': 'attach', 'isdead dead isalive destroyed': 'alive', 'blink': 'flash', 'walkto moveto navigateto setdestination pathto movetowards': 'goTo', 'invincible invulnerable godmode': 'safe', 'stopall': 'stop', 'getforward': 'forward', 'heal2 restore': 'heal', 'onupdate tick think': 'update',
  },
  Character: { 'animate playanimation setanimation playanim anim animation fadetoaction playclip': 'play', 'isgrounded onground isonfloor isonground infloor': 'grounded', 'equip holditem give wield': 'hold', 'attack swing hit punch': 'strike', 'jump': 'jumpUp', 'setspeed movespeed': 'speed', 'stopmoving halt': 'stop', 'setmood emotion': 'mood', 'crouch duck': 'crouching', 'sprint run running': 'sprinting', 'freeze paralyze root': 'stun', 'speak': 'g.speak', 'say': 'g.say' },
  Creature: { 'animate playanimation setanimation playanim anim animation playclip': 'play', 'isgrounded onground isonfloor': 'grounded', 'equip holditem give wield': 'hold', 'attack swing hit punch': 'strike', 'setspeed movespeed': 'speed', 'stopmoving halt': 'stop', 'emotion face2 setexpression mood': 'expression' },
  World: { 'getheight heightat groundat terrainheight': 'height', 'randompoint getrandompoint randomposition spawnpoint': 'random', 'spawnpoints randompoints getspawnpoints': 'spots', 'bounds width extent extents': 'size' },
  Water: { 'lower sink drain fill flood setlevel': 'rise', 'waveheight': 'waves', 'velocity flow flowspeed': 'current' }, WaterCall: { 'wake wakes ripple ripples wave disturb': 'press', 'surface levelat heightat getheight': 'height', 'current currentat velocity': 'flow' },
  Piece: { 'position setposition move translate pos': 'at', 'rotate rotation rot': 'turn', 'paint material mat colour': 'color', 'size resize': 'scale' },
  Maker: { 'sphere uvsphere icosphere ellipsoid': 'ball', 'cube cuboid roundedbox': 'box', 'disc disk prism': 'cylinder', 'torus donut circle': 'ring', 'pyramid': 'cone', 'extrude skin': 'loft', 'sweep path cable': 'pipe', 'revolve spin': 'lathe', 'color colour setcolor material': 'paint', 'merge union add': 'group', 'mirror symmetric': 'both', 'repeat array': 'row', 'circular radial': 'around', 'plane slab': 'plate' },
  CameraRig: { 'lookat setposition position moveto': 'look', 'settarget track setfollow': 'follow', 'addshake screenshake': 'shake', 'setzoom zoomto': 'zoom', 'cinematic dolly flyto animateto': 'shot', 'setmode view': 'mode', 'camera object threecamera': 'three' },
  Hud: { 'message notify notification alert log': 'toast', 'label addtext print write': 'text', 'progress progressbar meter gauge': 'bar', 'healthbar lifebar hearts lives': 'health', 'score counter points number setscore': 'count', 'countdown clock stopwatch': 'timer', 'title announce bigtext heading': 'banner', 'map radar': 'minimap', 'pointer indicator': 'marker', 'arrow waypoint direction compass guide': 'g.guide', 'damagenumber floatingtext floater': 'popup', 'tooltip tip help instruction': 'hint', 'objective task': 'goal', 'quest mission': 'g.mission', 'inventory hotbar backpack': 'g.bag', 'items toolbar': 'slots', 'calendar daycounter': 'g.days', 'clear destroy': 'remove', 'reticle aim': 'crosshair', 'leaderboard ranking scoreboard': 'standings' },
  Veil: { 'add lay cover apply paint infect freeze burn grow': 'spread', 'erase melt thaw clean heal push': 'clear', 'amount value get sample query contains inside isin has': 'at', 'coverage percent progress': 'share', 'growth speed rate': 'grows', 'destroy dispose delete': 'remove' },
  Prints: { 'get find query all list around': 'near', 'by from owner': 'of', 'add create leave put make': 'lay', 'erase remove delete reset': 'clear', 'enabled active visible': 'on', 'follow newer': 'next' },
  Bag: { 'put insert push additem store': 'add', 'remove delete removeitem consume spend subtract': 'take', 'contains hasitem includes': 'has', 'getcount amount quantity number': 'count', 'drop dropitem scatter': 'spill', 'shop sell buy vendor merchant': 'trade', 'craft bench recipes workbench combine': 'make', 'equip select setactive hotbar': 'light', 'equipped selected current active activeitem hand': 'held', 'items contents inventory list': 'slots', 'coins gold cash balance': 'money', 'show toggle display': 'open', 'isfull full space free': 'room' },
  Field: { 'getsquare tile get gettile square plot': 'at', 'tiles cells plots beds grid': 'squares', 'plant sow seed2 plow till hoe dig harvest reap weed fertilize clear': 'do', 'select setcrop selectcrop setseed': 'choose', 'worker assign hire farmer': 'help', 'irrigate sprinkle rain': 'water', 'ripe harvested yield stock': 'store' },
  Days: { 'next nextday advance skip end endday rest': 'sleep', 'time clocktime': 'hour', 'mail sendletter sendmail addletter': 'letter', 'add track log': 'count', 'onhour onpass tick2 update': 'each', 'pause freeze paused': 'stands', 'forecast': 'tomorrow', 'date2 daynumber': 'day', 'save': 'saves' },
  Placing: { 'place add spawn build create': 'put', 'select pick start give': 'hold', 'delete destroy clear takeaway': 'remove', 'open menu catalogue catalog shop': 'choose', 'items objects list all placed': 'things', 'move edit editmode': 'arrange', 'revert ctrlz': 'undo' },
  Input: { 'isdown ispressed getkey key isheld isactionpressed getbutton holding': 'down', 'justpressed getkeydown waspressed isjustpressed isactionjustpressed getbuttondown onpress': 'pressed', 'justreleased getkeyup wasreleased isactionjustreleased getbuttonup': 'released', 'axis getaxis stick joystick getvector direction leftstick wasd': 'move', 'mouse mouseposition touch cursor click': 'pointer', 'vibrate vibration haptics': 'rumble', 'rightstick mousedelta': 'look' },
  Player: { 'character hero avatar body object': 'entity', 'points': 'score', 'controls keys': 'input', 'id number': 'index', 'isbot ai': 'bot' },
  Vehicle: { 'throttle accelerate gas brake setthrottle': 'drive', 'driver': 'rider', 'steering setsteering turn': 'steer', 'speedkmh getspeed velocity2': 'kmh', 'exit getout': 'leave', 'getin board2': 'enter' },
  Audio: { 'play playsound sound playsfx': 'g.sfx', 'playmusic music': 'g.music', 'listener context audiocontext': 'ctx' }, Physics: { 'raycast castray linecast': 'g.ray' },
}
const PAGES = "Let them choose with g.menu({ title: 'Shop', items: ['sword', 'potion'] }) or g.ask('Go in?', ['Yes', 'No']), or show a page of your own with g.ui.panel('<button data-f>Go</button>')."
/** What needs a sentence of its own: there are several of it, or it is done another way here. */
const SAID = {
  Game: {
    'spawn spawnat instantiate create': "People are g.character('orc', { pos: [3, 3] }), animals g.creature('dog', { pos: [3, 3] }), things g.prop('barrel', { pos: [3, 3] }).",
    'enemies monsters foes mobs coins npcs': "Everybody with a tag: g.all('enemy'), the nearest one g.nearest(hero, 'enemy'), how many g.count('enemy').", 'off removelistener removeeventlistener unsubscribe': "g.on(…) gives back what ends it: const off = g.on('touch', 'player', 'coin', take), later off().",
    'enemy monster mob foe addenemy createenemy spawnenemy': "Whoever has a mind is one: g.character('orc', { pos: [3, 3], hp: 30, tag: 'enemy', brain: 'melee' }), or g.creature('slime', { … }).",
    'keys keyboard mouse pointer gamepad cursor': "g.input knows them all: g.input.pressed('jump'), g.input.move, g.input.pointer. The names are those in game({ controls }).",
    'collide collider collision oncollide oncollision addcollider overlapped': "g.on('touch', 'player', 'coin', (player, coin) => …) hears who meets whom, by tag or entity.",
    'gravity setgravity': 'g.physics.gravity is that of everything; gravity: 0.5 among the options of one thing is its share of it.',
    'load loadgame storage localstorage': "g.save keeps values between visits by itself: g.save.best = 12, and the next time it is there. A place to go on from: g.checkpoint('the mill').",
    'nextlevel loadlevel setlevel': "The same scene with other values: g.go('play', { level: 2 }), which reads them as g.sceneParams.level.",
    'day night timeofday settime daytime background skybox weather setweather rain fog': "g.sky({ time: 'dusk', weather: 'rain', haze: 2 }) makes it, g.sky.set({ time: 'night' }, 20) goes there softly.",
    'gold money coins cash lives xp': "Values of your own go into g.state, for good into g.save. On the display: g.hud.count('gold', () => g.state.gold). With things to buy: g.bag({ money: 50 }).", 'button addbutton panel window dialogbox': PAGES,
  },
  Entity: { 'inventory bag backpack items': 'What somebody carries is in a bag: const bag = g.bag({ start: { axe: 1 } }), bag.add(…), bag.held(hero). Each his own: g.bag({ for: player }).', 'xp experience gold money coins state status stats score': 'Values of your own go into data: hero.data.gold = 5. What belongs to the round goes into g.state, what stays for good into g.save.', 'shield armor armour': "hero.mod('armour', { taken: 0.5 }) halves what hits it." },
  Hud: { 'button panel window modal dialog menu shop': PAGES }, Net: { 'on onmessage listen subscribe': "g.on('buy', (player, what) => …) hears what g.net.send('buy', 'sword') sends, on every machine in the same step." }, Ui: { 'show open menu dialog alert confirm button window': PAGES },
  CameraRig: { 'set setoptions offset': "g.camera.follow(hero, { mode: 'top', distance: 12 }) says how it follows, g.camera.look([0, 8, 8], [0, 0, 0]) stands somewhere." },
  Input: { 'on addeventlistener onkeydown onkeyup': "Ask on every step: g.update(() => { if (g.input.pressed('jump')) … })." },
}
let known
const api = () => known ??= JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).classes
const words = new Map(Object.entries(OURS).map(([c, o]) => [c, new Map(Object.entries(o).flatMap(([l, ours]) => l.split(' ').map((w) => [w, ours])))]))
/** A member of a class or of what it is made of. */
const member = (cls, name) => { for (let c = cls; c && api()[c]; c = api()[c].up) { const m = api()[c].members.find((x) => x.name === name); if (m) return m } }
const VARS = { Game: 'g', CameraRig: 'g.camera', Hud: 'g.hud', Input: 'player.input', Audio: 'g.audio', Maker: 'm', Entity: 'e', Character: 'hero', Creature: 'e', Player: 'player', Vehicle: 'car', World: 'world', Bag: 'bag', Field: 'field', Days: 'days', Placing: 'home' }
/** Our member for a word that a class does not have: { path: 'g.hud.toast', sig, doc }, or nothing. */
export function instead(cls, name) {
  const low = name.toLowerCase().replace(/_/g, ''); for (let c = cls; c; c = api()[c]?.up) {
    const ours = words.get(c)?.get(low); if (!ours) continue; const far = ours.startsWith('g.'), other = /^([A-Z]\w+)\.(\w+)$/.exec(ours), [on, what] = other ? other.slice(1) : far ? ours.split('.').length > 2 ? ['Hud', ours.split('.')[2]] : ['Game', ours.slice(2)] : [cls, ours], m = member(on, what)
    if (m) return { path: far ? ours : `${VARS[other ? on : cls] ?? VARS[c]}.${what}`, sig: m.sig, doc: m.doc ?? '' }
  }
}
/** The same for a word of which nobody knows whose it is. */
export const anywhere = (name) => { const seen = new Set(), out = []; for (const c of ['Game', 'Maker', 'Entity', 'Character', 'Hud', 'CameraRig', 'Input', 'Vehicle', 'Player']) { const x = words.get(c).has(name.toLowerCase().replace(/_/g, '')) && instead(c, name); if (x && !seen.has(x.path)) { seen.add(x.path); out.push(x) } } return out }
/** The first sentence of an explanation, without its example or with it. */
const first = (doc) => { const s = /^.*?[.:](?=\s|$)/.exec(doc.replace(/\n/g, ' '))?.[0] ?? doc; return s.length > 170 ? s.slice(0, 168) + ' …' : s.replace(/:$/, '.') }
/** … or with what shows how it is written, if that comes second. */
export const whole = (doc) => { const [a = doc, b = ''] = doc.replace(/\n/g, ' ').match(/.*?\.(?=\s|$)\s*/g) ?? [], code = /[=({]/, s = (code.test(a) || !code.test(b) ? a : a + b).trim(); return s.length > 280 ? first(doc) : s }
/** The sentence for a word that a class does not have. */
export const sentence = (cls, name) => { const low = name.toLowerCase().replace(/_/g, ''); for (let c = cls; c; c = api()[c]?.up) for (const [l, s] of Object.entries(SAID[c] ?? {})) if (l.split(' ').includes(low)) return s }
/** Lists of options by the names of what stands in them, the usual ones first, and long lists of words by the first few: that is what somebody has to write. */
const USUAL = ['pos', 'at', 'size', 'r', 'kind', 'model', 'color', 'mat', 'hp', 'control', 'speed', 'tag'], rank = (n) => { const i = USUAL.indexOf(n); return i < 0 ? USUAL.length : i }
export const spelt = (sig) => sig.replace(/\b[A-Z]\w*Options\b/g, (n) => { const names = schemas()[n] && Object.keys(schemas()[n].props).sort((a, b) => rank(a) - rank(b)); return names ? `{ ${names.slice(0, 12).join(', ')}${names.length > 12 ? ', …' : ''} }` : n }).replace(/((?:"\w+" \| ){4})(?:(?:"\w+"|\.\.\.[^|]*?\.\.\.|\(string & [^)]*\)+)(?: \| )?){3,}/g, '$1…')
/** One line about it: "Here it is g.ball(o). A ball." */
export const said = (x) => { const args = x.sig.startsWith(x.path.split('.').at(-1) + '(') || /^\w+\(/.test(x.sig) ? x.sig.split('  or  ').at(-1).replace(/^\w+/, '').replace(/\)(: .*)?$/, ')') : ''; return `Here it is ${x.path}${args.length > 90 ? '(…)' : spelt(args)}. ${whole(x.doc)}`.trim() }
/** The classes that a type of TypeScript names, such as 'Character & Steered'. */
export const classesIn = (type) => [...type.matchAll(/\b[A-Z]\w+\b/g)].map((m) => m[0]).filter((n) => n in api())
/** Words for what is no part of anything, but a function to import. */
const IMPORTS = new Map(Object.entries({ 'v v3 vec vec3 vector vector3 tovector tovector3 tovec tovec3 asvector placeof': 'toVec', 'degrees degtorad rad radians toradians': 'deg', 'clamp01 clampf constrain': 'clamp', 'mix lerpf interpolate': 'lerp', 'maprange map mapvalue': 'remap', 'smoothstep': 'smooth', 'tocolor': 'toColor', 'simplex perlin noise snoise': 'noise2' }).flatMap(([l, ours]) => l.split(' ').map((w) => [w, ours])))
/** Names that 'geco' gave to games once, and what took their place. */
const GONE = { GLOBAL_PARS: 'shaders', globalUniforms: 'shaders' }
let given; const exported = () => given ??= [...fs.readFileSync(path.join(ROOT, 'engine/index.ts'), 'utf8').matchAll(/export\s+(?:type\s+)?\{([^}]*)\}|export\s+(?:const|function|class|type|interface)\s+(\w+)/g)].flatMap((m) => m[2] ? [m[2]] : m[1].split(',').map((x) => x.trim().split(/\s+/).at(-1)).filter(Boolean))
let three; const threes = () => three ??= new Set(['core', 'module'].flatMap((f) => /export\s*\{([^}]*)\}\s*;?\s*$/.exec(fs.readFileSync(path.join(ROOT, `node_modules/three/build/three.${f}.js`), 'utf8'))?.[1].split(',').map((x) => x.trim().split(' ').at(-1)) ?? []))
let tables, also
/** Every list of options, by its name, as the check that runs with the game reads it, and the words that others use for them. */
const schemas = () => tables ??= (() => { const [all, why] = [...fs.readFileSync(path.join(ROOT, 'engine/generated/schemas.ts'), 'utf8').matchAll(/JSON\.parse\(('.*')\)/g)].map((m) => JSON.parse(Function(`return ${m[1]}`)())); for (const [n, w] of Object.entries(why)) for (const [k, d] of Object.entries(w)) all[n].props[k].d = d; return all })()
const theirs = () => also ??= Function(`return ${/const ALSO[^=]*= (\{[\s\S]*?\n\})/.exec(fs.readFileSync(path.join(ROOT, 'engine/core/errors.ts'), 'utf8'))[1]}`)()
const namesOf = (cls) => { const out = []; for (let c = cls; c && api()[c]; c = api()[c].up) out.push(...api()[c].members.map((m) => m.name)); return out }, has = (cls) => `${cls} has: ${namesOf(cls).join(', ')}.`
/** For a word that a class does not have and nobody else uses either: what is close to it, all there is if that is little, or where to look. */
export function lacking(text) {
  const [, name, type] = /Property '(\w+)' does not exist on type '([^']+)'/.exec(text) ?? [], [cls] = name ? classesIn(type) : []; if (!cls) return
  // Whoever guesses writes no wrong letters but another word: a short one that looks alike is none of it.
  const names = namesOf(cls), near = closest(name, names, 2, () => name.length < 6 ? 0 : name.length < 9 ? 1 : 2); return near.length ? `Did you mean ${near.join(' or ')}?` : names.length < 25 ? has(cls) : `See what there is: ./geco docs ${name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}`
}
/** Options that belong somewhere else, or that nobody needs here. */
const APART = {
  RunOptions: { 'lanes pieces style chaser gifts coins speed hearts long goals corners ride': "g.run is a clock with a ghost for a way that is there already. Somebody who runs by himself along a way that builds itself: g.runner(hero, { style: 'forest', lanes: 3 })." },
  GameConfig: {
    'camera': "The camera comes with whom it follows: g.character('ranger_f', { control: true, camera: 'top' }), or g.camera.follow(hero, { mode: 'third' }).",
    'background sky environment world': "That is made in play: g.sky({ time: 'dusk' }) or g.world({ biome: 'forest' }).", 'gravity': 'In play: g.physics.gravity = 30.', 'author credits': "menu: { credits: 'Music by …' }.",
    'width height resolution canvas fullscreen': 'The game fills the window of every device by itself.', 'create init setup start preload load main': 'play(g) { … } builds the scene and sets everything going. There is nothing to load first.', 'render draw loop tick': 'In play: g.update((dt) => …) for the rules, g.frame((dt) => …) for the looks.',
  },
  LightOptions: { 'type kind': "toward: [0, 0] makes it a spotlight; without it it shines all round. The sun is g.sky's." }, MusicPlayOptions: { 'loop repeat': 'Music goes round by itself, until the next g.music.' },
  WaterOptions: { 'size at pos': 'area: { at: [0, 0], size: [40, 20] }, or { at: [0, 0], r: 12 }.', 'wake wakes ripples': 'There is nothing to switch on: whatever moves in the water leaves waves by itself, and they carry what floats (page wakes).' }, PlatformOptions: { 'from to': 'at is where it begins, move the places it goes to: { at: [0, 1, 0], move: [[6, 1, 0]], seconds: 3 }.' }, CameraOptions: { 'offset': 'distance says how far behind, pitch how steeply from above: { distance: 8, pitch: 0.5 }.' },
  TrackOptions: { 'length turns': 'generate: { length: 900, turns: 10 }.' }, EntityOptions: { 'onuse oninteract interact use': "g.use(thing, { label: 'Open', run: (who) => … }) puts it on the button for using things." },
}
/** An option that a call does not have: what it is called here, where it belongs, or what there is. */
function option(name, type) {
  const lists = [...type.matchAll(/\b\w+\b/g)].map((m) => m[0]).filter((n) => n in schemas()), props = Object.assign({}, ...lists.map((n) => schemas()[n].props)), names = Object.keys(props); if (!names.length) return
  const beside = { CreatureLookOptions: ['CreatureOptions', `the second list, beside pos: g.creature({ kind: 'cat' }, { pos: [0, 3], ${name}: … })`], CreatureOptions: ['CreatureLookOptions', `the first list, with the kind: g.creature({ kind: 'cat', ${name}: … }, { pos: [0, 3] })`] }
  const shown = lists.map((n) => /^Hud(\w+)Options$/.exec(n)?.[1]).find(Boolean); if (name === 'player' && shown) return `Every player has a display: write p.hud.${shown.toLowerCase()}(…), with p out of g.players.`
  const low = name.toLowerCase(); for (const n of [...lists, ...(names.includes('touch') && names.includes('tag') ? ['EntityOptions'] : [])]) for (const [l, s] of Object.entries(APART[n] ?? {})) if (l.split(' ').includes(low)) return s
  for (const n of lists) if (beside[n] && schemas()[beside[n][0]]?.props[name]) return `${name} belongs to ${beside[n][1]}.`
  const ours = (theirs()[name] ?? theirs()[low] ?? []).find((n) => names.includes(n) && (n !== 'body' || /'static'/.test(props[n].d)) /* that of a creature is its figure */); if (ours) return `Here it is ${ours}${props[ours].d ? `: ${whole(props[ours].d)}` : '.'}`
  const near = closest(name, names, 2, () => name.length < 5 ? 0 : name.length < 8 ? 1 : 2); return near.length ? `Did you mean ${near.join(' or ')}?` : `There are: ${names.join(', ')}.`
}
/** What a call was given in place of what it takes: the line of code, what TypeScript says of it, and what to do. */
const GIVEN = [
  [/\bg\.model\(\s*['"`](\w+)/, /'string' is not assignable to parameter of type '\(m: Maker\) =>/, (m) => `g.model((m) => …) draws a model of your own. One of the library is placed by its name: g.prop('${m[1]}', { pos: [4, 2] }).`],
  [/\.(goal|toast|hint|banner)\(/, /'\(\w*\) => \w+' is not assignable to parameter of type 'string/, (m) => m[1] === 'goal' ? 'The words are given as they are. For other words call it again, on every step if you like; what is counted goes behind them: g.hud.goal(\'Find the *keys*\', () => `${n} / 3`).' : 'It takes the words themselves. For other words call it again.'],
  [/./, /'number\[\]' is (?:missing the following properties from|not assignable to) (?:type|parameter of type) '(?:Readonly<)?Vector3(?:Like)?>?'/, () => "A Vector3 is wanted here: vec(1, 0, 2), from 'geco'."],
  [/./, /(?:Type|Argument of type) '[^']*' is not assignable to (?:type|parameter of type) '\(\) => [^']*'\.$/m, () => 'Give a function, not what it returns: () => …'], // value: g.state.coins, and g.after(1, g.win())
  [/\.(\w+)\.push\(/, /on type 'Set</, (m) => m[1] === 'tags' ? "addTag('red') gives it one more, is('red') asks for it." : 'It is a Set: add(x), has(x), delete(x).'],
  [/\btime\.(\w*[sS]cale)/, /does not exist on type 'number'/, () => 'g.time only counts the seconds. Slower for a moment: g.slowmo(0.3, 1). For good: g.speed = 0.5.'],
  [/\bown\(/, /'void' is not assignable to parameter of type/, () => 'That call gives nothing back, so there is nothing to own. What listens, repeats or is shown goes by itself.'],
]
/** One line about a function that stands by itself: import { toVec } from 'geco'. */
export function imported(word) {
  const name = IMPORTS.get(word.toLowerCase().replace(/_/g, '')), x = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).exports[name]
  return x && `It stands by itself: import { ${name} } from 'geco', then ${x.sig.replace(/^(\w+): (\(.*\)) => .*$/, '$1$2').replace(/\): .*$/, ')')}.${x.doc ? ` ${whole(x.doc)}` : ''}`
}
/** For messages: "Property 'sphere' does not exist on type 'Maker'", "n.sphere is not a function", options and names that there are not. src: the line of code. */
export function answer(text, src = '') {
  const o = /'(\w+)' does not exist in type '([^']+)'/.exec(text), named = o && option(o[1], o[2]); if (named) return named
  for (const [call, error, fix] of GIVEN) { const m = call.exec(src); if (m && error.test(text)) return fix(m) }
  if (/Property 'THREE' does not exist/.test(text)) return "three.js is one name of 'geco': import { THREE } from 'geco'"; if (/Property 'dt' does not exist on type 'Brain'/.test(text)) return 'A state is given it: tick: (b, dt) => …'
  const n = /no exported member (?:named )?'(\w+)'|No matching export in ".*engine\/index\.ts" for import "(\w+)"/.exec(text), name = n?.[1] ?? n?.[2]
  if (name && GONE[name]) return `The engine draws with WebGPU now: write the shader in WGSL, where #include globals brings these values. See ./geco docs ${GONE[name]}`
  if (name) { if (threes().has(name)) return `three.js is one name of 'geco': import { THREE } from 'geco', then THREE.${name}`; const l = closest(name, [...exported(), ...Object.keys(api())]); return l.length ? `Did you mean ${l.join(' or ')}?` : `See what there is: ./geco docs ${name}` }
  const t = /Property '(\w+)' does not exist on type '([^']+)'/.exec(text), on = t && classesIn(t[2]); if (t) for (const c of on) { const x = instead(c, t[1]), own = sentence(c, t[1]); if (x || own) return own ?? said(x) }
  const alone = t && on.includes('Game') && imported(t[1]); if (alone) return alone
  const list = /^Type '(\w+)' must have a '\[Symbol\.iterator\]/.exec(text)?.[1]; if (list in api()) return `It is no list. ${has(list)}`
  const gone = /^Cannot find name '(\w+)'/.exec(text)?.[1]; if (gone && exported().includes(gone)) return `import { ${gone} } from 'geco'`
  const f = /\b([\w$.[\]]+)\.(\w+) is not a function/.exec(text); if (f) { const v = f[1].split('.').at(-1), cls = { g: 'Game', game: 'Game', hud: 'Hud', camera: 'CameraRig', input: 'Input', audio: 'Audio' }[v], l = cls ? [instead(cls, f[2])].filter(Boolean) : anywhere(f[2]); if (l.length) return l.slice(0, 2).map(said).join('\n       ') }
}
/** For the test: every word with its answer. */
/** For the test: every word with a sentence of its own, by class or by list of options. */
export const sentences = () => Object.entries({ ...SAID, ...APART }).flatMap(([c, o]) => Object.entries(o).flatMap(([l, s]) => l.split(' ').map((w) => [c, w, s, api()[c] ? member(c, w) : schemas()[c]?.props[w]])))
export const all = () => Object.entries(OURS).flatMap(([c, o]) => Object.keys(o).flatMap((l) => l.split(' ').map((w) => [c, w, instead(c, w), member(c, w)])))
