// What things are called here that other engines call something else. Whoever has written three.js, Unity, Godot, Phaser or Babylon brings their
// words along; the type check, a game that runs and ./geco docs answer them with ours. Everything on the right side exists: a test looks.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'
import { closest } from './words.mjs'

/** 'theirs also': 'ours', by class; an answer that begins with g. or with the name of a class is somewhere else. A class knows the words of those it is made of as well. */
const OURS = {
  Game: {
    'sphere addsphere createsphere': 'ball', 'cube addbox addcube createbox cuboid': 'box', 'ground createfloor createground': 'plane', 'spawn instantiate create createentity addentity addobject': 'add', 'createcharacter human person npc': 'character', 'car kart plane3 addvehicle': 'vehicle', 'tree trees rocks foliage': 'scatter', 'terrain landscape heightmap': 'world',
    'thumbnail snapshot screenshotof rendertoimage rendericon iconof previewof modelicon': 'picture', 'playsound playsfx sound playaudio audioclip': 'sfx', 'playmusic setmusic bgm': 'music', 'settimeout delay timeout schedule later invoke': 'after', 'setinterval interval repeat loop': 'every', 'sleep': 'wait', 'onupdate tick everyframe': 'update', 'onframe onrender lateupdate': 'frame',
    'random rand randomrange randfloat uniform': 'range', 'randint randomint randrange': 'int', 'choice choose sample randomchoice randompick randomitem': 'pick', 'raycast castray': 'ray', 'lineofsight cansee2 visiblefrom': 'canSee', 'closest findnearest getnearest': 'nearest', 'overlap overlapsphere inradius nearby getnearby': 'near', 'findall findbytag getbytag getentitiesbytag query withtag tagged findobjectswithtag': 'all', 'get getentity getobject': 'find',
    'loadscene changescene switchscene startscene goto setscene': 'go', 'retry reload startover': 'restart', 'gameover fail defeat': 'lose', 'victory wingame complete levelcomplete': 'win', 'addeventlistener listen subscribe once addlistener': 'on', 'dispatch dispatchevent fire publish': 'emit', 'screenshake camerashake shakecamera': 'shake', 'slowmotion timescale settimescale': 'slowmo', 'particles particle emitparticles effect addeffect vfx': 'fx', 'explosion boom': 'explode',
    'message notify notification alert toast': 'g.hud.toast', 'text label drawtext print': 'g.hud.text', 'dialog dialogue talk speech': 'say', 'choicebox prompt question': 'ask', 'pointlight addlight lamp spotlight': 'light', 'fog weather setweather skybox daytime background': 'sky', 'item collectible coin powerup collect': 'pickup', 'trigger triggerzone area region': 'zone', 'projectile bullet firebullet throwball': 'shoot', 'savegame autosave': 'checkpoint', 'pathfinding navmesh findpath': 'nav', 'timer countdown': 'g.hud.timer', 'quest quests startquest addquest startmission addmission job task objective': 'mission', 'waypoint waypoints objectivemarker questmarker showpath showway navigationarrow arrowto compass': 'guide', 'tutorial tutorials teach onboarding': 'lessons', 'road roadnetwork streets gps': 'roads', 'heightat getheight terrainheight': 'groundAt',
    'spot freespot randomspot randomplace randompoint randomposition randompos freeplace getrandomposition spawnpoint': 'World.random', 'spots randomspots randompoints randompositions spawnpoints': 'World.spots',
  },
  Entity: {
    'position setposition getposition translate teleport setpos x y z transform': 'pos', 'rotation rotate angle heading roty setangle': 'yaw', 'setrotation euler quaternion': 'setRot', 'lookat turnto faceto looktowards faceto': 'face', 'velocity setvelocity linearvelocity getvelocity': 'vel', 'applyforce addforce applyimpulse addimpulse impulse knockback addvelocity': 'push',
    'destroy dispose delete despawn free queuefree removefromscene removefromparent': 'remove', 'kill': 'die', 'damage takedamage harm dealdamage applydamage': 'hurt', 'health hitpoints gethealth sethealth': 'hp', 'maxhealth': 'maxHp', 'distanceto distance getdistance': 'dist', 'directionto': 'dirTo', 'addeventlistener listen subscribe once addlistener': 'on', 'dispatch dispatchevent trigger fire': 'emit',
    'hastag tagged isingroup comparetag': 'is', 'userdata getcomponent addcomponent props': 'data', 'mesh object3d node group scene': 'object', 'setcolor color settint material setmaterial': 'tint', 'setvisible show hide': 'visible', 'setscale size setsize': 'scale', 'addchild parentto attachto': 'attach', 'isdead dead isalive destroyed': 'alive', 'blink': 'flash', 'walkto moveto navigateto setdestination pathto movetowards': 'goTo', 'getforward': 'forward', 'heal2 restore': 'heal', 'onupdate tick think': 'update',
  },
  Character: { 'animate playanimation setanimation playanim anim animation fadetoaction playclip': 'play', 'isgrounded onground isonfloor isonground infloor': 'grounded', 'equip holditem give wield': 'hold', 'attack swing hit punch': 'strike', 'jump': 'jumpUp', 'setspeed movespeed': 'speed', 'stopmoving halt': 'stop', 'setmood emotion': 'mood', 'crouch duck': 'crouching', 'sprint run running': 'sprinting', 'speak': 'g.speak', 'say': 'g.say' },
  Creature: { 'animate playanimation setanimation playanim anim animation playclip': 'play', 'isgrounded onground isonfloor': 'grounded', 'equip holditem give wield': 'hold', 'attack swing hit punch': 'strike', 'setspeed movespeed': 'speed', 'stopmoving halt': 'stop', 'emotion face2 setexpression mood': 'expression' },
  Maker: { 'sphere uvsphere icosphere ellipsoid': 'ball', 'cube cuboid roundedbox': 'box', 'disc disk prism': 'cylinder', 'torus donut circle': 'ring', 'pyramid': 'cone', 'extrude skin': 'loft', 'sweep path cable': 'pipe', 'revolve spin': 'lathe', 'color colour setcolor material': 'paint', 'merge union add': 'group', 'mirror symmetric': 'both', 'repeat array': 'row', 'circular radial': 'around', 'plane slab': 'plate' },
  CameraRig: { 'lookat setposition position moveto': 'look', 'settarget track setfollow': 'follow', 'addshake screenshake': 'shake', 'setzoom zoomto': 'zoom', 'cinematic dolly flyto animateto': 'shot', 'setmode view': 'mode', 'camera object threecamera': 'three' },
  Hud: { 'message notify notification alert log': 'toast', 'label addtext print write': 'text', 'progress progressbar meter gauge': 'bar', 'healthbar lifebar hearts lives': 'health', 'score counter points number setscore': 'count', 'countdown clock stopwatch': 'timer', 'title announce bigtext heading': 'banner', 'map radar': 'minimap', 'pointer indicator': 'marker', 'arrow waypoint direction compass guide': 'g.guide', 'damagenumber floatingtext floater': 'popup', 'tooltip tip help instruction': 'hint', 'objective task': 'goal', 'quest mission': 'g.mission', 'inventory hotbar items toolbar': 'slots', 'clear destroy': 'remove', 'reticle aim': 'crosshair', 'leaderboard ranking scoreboard': 'standings' },
  Input: { 'isdown ispressed getkey key isheld isactionpressed getbutton holding': 'down', 'justpressed getkeydown waspressed isjustpressed isactionjustpressed getbuttondown onpress': 'pressed', 'justreleased getkeyup wasreleased isactionjustreleased getbuttonup': 'released', 'axis getaxis stick joystick getvector direction leftstick wasd': 'move', 'mouse mouseposition touch cursor click': 'pointer', 'vibrate vibration haptics': 'rumble', 'rightstick mousedelta': 'look' },
  Player: { 'character hero avatar body object': 'entity', 'points': 'score', 'controls keys': 'input', 'id number': 'index', 'isbot ai': 'bot' },
  Vehicle: { 'throttle accelerate gas brake setthrottle': 'drive', 'driver': 'rider', 'steering setsteering turn': 'steer', 'speedkmh getspeed velocity2': 'kmh', 'exit getout': 'leave', 'getin board2': 'enter' },
  Audio: { 'play playsound sound playsfx': 'g.sfx', 'playmusic music': 'g.music', 'listener context audiocontext': 'ctx' },
}
let known
const api = () => known ??= JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'generated', 'api.json'), 'utf8')).classes
const words = new Map(Object.entries(OURS).map(([c, o]) => [c, new Map(Object.entries(o).flatMap(([l, ours]) => l.split(' ').map((w) => [w, ours])))]))
/** A member of a class or of what it is made of. */
const member = (cls, name) => { for (let c = cls; c && api()[c]; c = api()[c].up) { const m = api()[c].members.find((x) => x.name === name); if (m) return m } }
const VARS = { Game: 'g', CameraRig: 'g.camera', Hud: 'g.hud', Input: 'player.input', Audio: 'g.audio', Maker: 'm', Entity: 'e', Character: 'hero', Creature: 'e', Player: 'player', Vehicle: 'car', World: 'world' }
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
export const whole = (doc) => { const s = /^.*?\.(?=\s|$)/.exec(doc.replace(/\n/g, ' '))?.[0] ?? doc; return s.length > 260 ? first(doc) : s }
/** One line about it: "Here it is g.ball(o). A ball." */
export const said = (x) => { const args = x.sig.startsWith(x.path.split('.').at(-1) + '(') || /^\w+\(/.test(x.sig) ? x.sig.split('  or  ').at(-1).replace(/^\w+/, '').replace(/\)(: .*)?$/, ')') : ''; return `Here it is ${x.path}${args.length > 90 ? '(…)' : args}. ${whole(x.doc)}`.trim() }
/** The classes that a type of TypeScript names, such as 'Character & Steered'. */
export const classesIn = (type) => [...type.matchAll(/\b[A-Z]\w+\b/g)].map((m) => m[0]).filter((n) => n in api())
/** Names that 'geco' gave to games once, and what took their place. */
const GONE = { GLOBAL_PARS: 'shaders', globalUniforms: 'shaders' }
let given; const exported = () => given ??= [...fs.readFileSync(path.join(ROOT, 'engine/index.ts'), 'utf8').matchAll(/export\s+(?:type\s+)?\{([^}]*)\}|export\s+(?:const|function|class|type|interface)\s+(\w+)/g)].flatMap((m) => m[2] ? [m[2]] : m[1].split(',').map((x) => x.trim().split(/\s+/).at(-1)).filter(Boolean))
let three; const threes = () => three ??= new Set(['core', 'module'].flatMap((f) => /export\s*\{([^}]*)\}\s*;?\s*$/.exec(fs.readFileSync(path.join(ROOT, `node_modules/three/build/three.${f}.js`), 'utf8'))?.[1].split(',').map((x) => x.trim().split(' ').at(-1)) ?? []))
let tables, also
/** Every list of options, by its name, as the check that runs with the game reads it, and the words that others use for them. */
const schemas = () => tables ??= JSON.parse(/= (\{.*\})/.exec(fs.readFileSync(path.join(ROOT, 'engine/generated/schemas.ts'), 'utf8'))[1])
const theirs = () => also ??= Function(`return ${/const ALSO[^=]*= (\{[\s\S]*?\n\})/.exec(fs.readFileSync(path.join(ROOT, 'engine/core/errors.ts'), 'utf8'))[1]}`)()
/** The names in a list of options, if there is one that is called so. */
export const optionsOf = (n) => schemas()[n] && Object.keys(schemas()[n].props)
const namesOf = (cls) => { const out = []; for (let c = cls; c && api()[c]; c = api()[c].up) out.push(...api()[c].members.map((m) => m.name)); return out }, has = (cls) => `${cls} has: ${namesOf(cls).join(', ')}.`
/** For a word that a class does not have and nobody else uses either: what is close to it, all there is if that is little, or where to look. */
const lacking = (cls, name) => { const names = namesOf(cls), near = closest(name, names, 2, () => name.length < 6 ? 1 : 2); return near.length ? `Did you mean ${near.join(' or ')}?` : names.length < 25 ? has(cls) : `See what there is: ./geco docs ${name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}` }
/** An option that a call does not have: what it is called here, where it belongs, or what there is. */
function option(name, type) {
  const lists = [...type.matchAll(/\b\w+\b/g)].map((m) => m[0]).filter((n) => n in schemas()), props = Object.assign({}, ...lists.map((n) => schemas()[n].props)), names = Object.keys(props); if (!names.length) return
  const beside = { CreatureLookOptions: ['CreatureOptions', `the second list, beside pos: g.creature({ kind: 'cat' }, { pos: [0, 3], ${name}: … })`], CreatureOptions: ['CreatureLookOptions', `the first list, with the kind: g.creature({ kind: 'cat', ${name}: … }, { pos: [0, 3] })`] }
  for (const n of lists) if (beside[n] && schemas()[beside[n][0]]?.props[name]) return `${name} belongs to ${beside[n][1]}.`
  const ours = (theirs()[name] ?? theirs()[name.toLowerCase()] ?? []).find((n) => names.includes(n)); if (ours) return `Here it is ${ours}${props[ours].d ? `: ${first(props[ours].d)}` : '.'}`
  const near = closest(name, names); return near.length ? `Did you mean ${near.join(' or ')}?` : `There are: ${names.join(', ')}.`
}
/** What a call was given in place of what it takes: the line of code, what TypeScript says of it, and what to do. */
const GIVEN = [
  [/\bg\.model\(\s*['"`](\w+)/, /'string' is not assignable to parameter of type '\(m: Maker\) =>/, (m) => `g.model((m) => …) draws a model of your own. One of the library is placed by its name: g.prop('${m[1]}', { pos: [4, 2] }).`],
  [/\.(goal|toast|hint|banner)\(/, /'\(\w*\) => \w+' is not assignable to parameter of type 'string/, (m) => m[1] === 'goal' ? 'The words are given as they are. For other words call it again, on every step if you like; what is counted goes behind them: g.hud.goal(\'Find the *keys*\', () => `${n} / 3`).' : 'It takes the words themselves. For other words call it again.'],
  [/\bown\(/, /'void' is not assignable to parameter of type/, () => 'That call gives nothing back, so there is nothing to own. What listens, repeats or is shown goes by itself.'],
]
/** For messages: "Property 'sphere' does not exist on type 'Maker'", "n.sphere is not a function", options and names that there are not. src: the line of code. */
export function answer(text, src = '') {
  const o = /'(\w+)' does not exist in type '([^']+)'/.exec(text), named = o && option(o[1], o[2]); if (named) return named
  for (const [call, error, fix] of GIVEN) { const m = call.exec(src); if (m && error.test(text)) return fix(m) }
  if (/Property 'THREE' does not exist/.test(text)) return "three.js is one name of 'geco': import { THREE } from 'geco'"; if (/Property 'dt' does not exist on type 'Brain'/.test(text)) return 'A state is given it: tick: (b, dt) => …'
  const n = /no exported member (?:named )?'(\w+)'|No matching export in ".*engine\/index\.ts" for import "(\w+)"/.exec(text), name = n?.[1] ?? n?.[2]
  if (name && GONE[name]) return `The engine draws with WebGPU now: write the shader in WGSL, where #include globals brings these values. See ./geco docs ${GONE[name]}`
  if (name) { if (threes().has(name)) return `three.js is one name of 'geco': import { THREE } from 'geco', then THREE.${name}`; const l = closest(name, [...exported(), ...Object.keys(api())]); return l.length ? `Did you mean ${l.join(' or ')}?` : `See what there is: ./geco docs ${name}` }
  const t = /Property '(\w+)' does not exist on type '([^']+)'/.exec(text), on = t && classesIn(t[2]); if (t) for (const c of on) { const x = instead(c, t[1]); if (x) return said(x) }
  if (on?.length) return lacking(on[0], t[1]); const list = /^Type '(\w+)' must have a '\[Symbol\.iterator\]/.exec(text)?.[1]; if (list in api()) return `It is no list. ${has(list)}`
  const gone = /^Cannot find name '(\w+)'/.exec(text)?.[1]; if (gone && exported().includes(gone)) return `import { ${gone} } from 'geco'`
  const f = /\b([\w$.[\]]+)\.(\w+) is not a function/.exec(text); if (f) { const v = f[1].split('.').at(-1), cls = { g: 'Game', game: 'Game', hud: 'Hud', camera: 'CameraRig', input: 'Input', audio: 'Audio' }[v], l = cls ? [instead(cls, f[2])].filter(Boolean) : anywhere(f[2]); if (l.length) return l.slice(0, 2).map(said).join('\n       ') }
}
/** For the test: every word with its answer. */
export const all = () => Object.entries(OURS).flatMap(([c, o]) => Object.keys(o).flatMap((l) => l.split(' ').map((w) => [c, w, instead(c, w), member(c, w)])))
