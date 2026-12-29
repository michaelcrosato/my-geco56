// Prints the guide's topics and the exact options of everything, from the engine's own types.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, UsageError } from './build.mjs'
import { anywhere, instead, said } from './instead.mjs'
const dir = path.join(ROOT, 'docs')
/** An agent's shell shows 30,000 characters of a command and of a longer answer only the first 2,000. */
export const LIMIT = 29000
let made
const api = () => made ??= Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/generated/api.json'), 'utf8'))).map(([k, v]) => [k, Object.assign(Object.create(null), v)])) // without the names every object has: constructor, toString
const text = (name) => fs.readFileSync(path.join(dir, name + '.md'), 'utf8').trim()
export const topics = () => fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => ({ name: f.slice(0, -3), line: text(f.slice(0, -3)).split('\n').find((l) => l.startsWith('> '))?.slice(2) ?? '' }))

// ---- Types: short lists of words stand in place, longer ones once at the end, the ones everybody knows are left out.
const KNOWN = new Set(['Place', 'Tint', 'MaterialLike', 'V3', 'XZ', 'Report'])
const wordList = (t) => /^'[^']*'( \| '[^']*')*$/.test(t)
const inPlace = (t) => t.replace(/\b[A-Z]\w+\b/g, (n) => { const x = api().types[n]; return x && wordList(x.is) && x.is.length <= 64 ? x.is : n }).replace(/ \| \(string & \{\}\)/g, ' | string').replace(/\(string & \{\}\)/g, 'string').replace(/\): this$/, ')')
const typeLine = (n) => { const t = api().types[n]; return `${n}: ${t.is.replace(/ \| \(string & \{\}\)/g, ' | string')}${t.doc ? `   ${t.doc}` : ''}` }
/** The named types in a printed text that the reader cannot guess. */
function feet(body, done) {
  const names = [...new Set([...body.matchAll(/\b[A-Z]\w+\b/g)].map((m) => m[0]))].filter((n) => api().types[n] && !KNOWN.has(n) && !done.has(n) && new RegExp(`^  .*[:|(<] ?${n}\\b`, 'm').test(body))
  return names.map((n) => { done.add(n); const { is } = api().types[n]; return is.length > 260 ? `${n}: ${is.split(' | ').length} names, ./geco docs ${n}` : typeLine(n) }).map((l) => '\n' + l).join('')
}

// ---- Option lists and classes
/** What a call or an option takes, by name, where the list is short: whoever reads it need not ask again. */
const takes = (sig, most = 10) => [...new Set([...sig.matchAll(/\b[A-Z]\w+(?:Options|Opts)\b/g)].map((m) => m[0]))].flatMap((n) => { const own = Object.entries(api().options[n]?.props ?? {}).filter(([, p]) => !p.from).map(([k]) => k); return own.length && own.length <= most ? [` { ${own.join(', ')} }`] : [] }).join('')
const optionLine = ([k, p]) => `  ${k}${p.optional ? '?' : ''}: ${inPlace(p.type)}${takes(p.type, 6)}${p.doc ? `   ${p.doc}` : ''}`
function optionList(name, done) {
  const o = api().options[name], title = name === 'GameConfig' ? 'game({ … })' : name; if (done.has(name)) return `${title}: above`
  done.add(name); const all = Object.entries(o.props), own = all.filter(([, p]) => !p.from), more = {}
  for (const [k, p] of all) if (p.from) (more[p.from] ??= []).push(k)
  return [`${title}:${o.doc && name !== 'GameConfig' ? ' ' + o.doc : ''}`, ...own.map(optionLine), ...Object.entries(more).map(([n, l]) => `  + ${n}${done.has(n) ? ' (above)' : ` (./geco docs ${n})`}: ${l.join(', ')}`)].join('\n')
}
const memberLine = (m, wide) => `  ${inPlace(m.sig)}${wide === true ? takes(m.sig) : ''}${m.doc ? `   ${m.doc}` : ''}`
const alsoLine = (l) => l.length ? `\n  Also: ${l.map((m) => inPlace(m.sig)).join('; ')}` : ''
function classBody(name) {
  const c = api().classes[name], up = c.up && api().classes[c.up], told = c.members.filter((m) => m.doc), wide = told.map((m) => memberLine(m, true)).join('\n')
  return `${wide.length < 4600 ? wide : told.map((m) => memberLine(m)).join('\n')}${alsoLine(c.members.filter((m) => !m.doc))}${up ? `\n  + everything of ${c.up} (./geco docs ${c.up})${c.up === 'Entity' ? '' : ': ' + up.members.map((m) => m.name).join(', ')}` : ''}`.replace(/^\n/, '')
}
function classList(name, done) { if (done.has(name)) return `${name}: above`; done.add(name); return `${name}${api().classes[name].doc ? ': ' + api().classes[name].doc : ''}\n${classBody(name)}` }
/** The classes named in the type of a member: what a call gives back, what a part is. */
const kinds = (sig) => { const t = /^\w+\(/.test(sig) ? /.*\)\s*:\s*(.*)$/.exec(sig)?.[1] ?? '' : sig.slice(sig.indexOf(':') + 1); return [...t.matchAll(/\b[A-Z]\w+\b/g)].map((m) => m[0]).filter((n) => api().classes[n]) }
const member = (cls, name) => { for (let c = cls; c; c = api().classes[c]?.up) { const m = api().classes[c]?.members.find((x) => x.name === name); if (m) return { on: c, ...m } } }
const shown = (on) => on === 'Game' ? 'g' : on === 'Pilot' || on === 'Translate' ? 't' : on === 'MenuNav' ? 'g.ui.nav' : on
function memberText(m, done) {
  const refs = [...new Set([...m.sig.matchAll(/\b[A-Z]\w+\b/g)].map((x) => x[0]))].filter((n) => api().options[n]), call = /^\w+\(|=>/.test(m.sig)
  let out = `${shown(m.on)}.${inPlace(m.sig)}${m.doc ? '\n  ' + m.doc : ''}`
  // A long list that only stands in for a name, as the recipe of a sound does, is told by its words: whoever wants it asks for it.
  const long = (r) => refs.length > 1 && Object.values(api().options[r].props).filter((p) => !p.from).length > 24
  for (const r of refs) out += '\n' + (long(r) && !done.has(r) ? `${r} (./geco docs ${r}): ${Object.keys(api().options[r].props).join(', ')}` : optionList(r, done))
  for (const n of new Set(kinds(m.sig))) {
    if (['Game', m.on].includes(n) || call && n === 'Entity') continue
    if (['Entity', 'Player'].includes(n)) { out += `\n  (./geco docs ${n})`; continue }
    const head = call ? `Gives back ${n}` : n
    if (done.has(n)) { out += `\n${head}: above`; continue }
    const body = classBody(n), whole = !call || body.length < 1500; if (whole) done.add(n)
    out += whole ? `\n${head}:\n${body}` : `\n${head} (./geco docs ${n}): ${api().classes[n].members.map((x) => x.name).join(', ')}${api().classes[n].up ? `, and everything of ${api().classes[n].up}` : ''}`
  }
  if (m.more && api().classes[m.more]) out += `\nAlso ${shown(m.on)}.${m.name} has:\n${classBody(m.more)}`
  return out
}

// ---- g by topic
const GROUPS = [['Rules and time', /^game\.ts/], ['Things (shapes)', /props|physics|materials/], ['Models (models)', /sculpt/], ['People, creatures (characters, creatures)', /char\//], ['Minds, ways (ai, nav)', /ai\//], ['Fighting, taking, using (combat, guns)', /combat|shooter/], ['Strategy, boards, towns (strategy, boards, towns)', /defense|grid|town/], ['Vehicles, races (vehicles, racing)', /vehicle|racing|track/], ['Land (world)', /world\/world/], ['Built places (levels)', /world\/level/], ['Light, camera (sky, camera, looks)', /sky|renderer/], ['Effects (fx)', /fx\//], ['Sound (audio)', /audio\//], ['Display, talk, scenes (ui, story)', /ui\/|story|match/], ['Players (controls, online)', /input|net/]]
function index() {
  const args = (sig) => /^\w+\(/.test(sig) ? '(' + [...sig.split('  or  ')[0].replace(/^\w+\(/, '').replace(/\)(:.*)?$/, '').replace(/\([^()]*\)|\{[^{}]*\}|\[[^[\]]*\]|<[^<>]*>/g, '').matchAll(/(?:^|, )(\.{0,3}\w+)\??:/g)].map((m) => m[1]).join(', ') + ')' : /=>/.test(sig) ? '(…)' : ''
  const left = [...api().classes.Game.members], lines = GROUPS.map(([title, re]) => { const own = left.filter((m) => re.test(m.file.replace('engine/', ''))); for (const m of own) left.splice(left.indexOf(m), 1); return `${title}: ${own.map((m) => m.name + args(m.sig)).join(', ')}` }); if (left.length) lines.push(`More: ${left.map((m) => m.name + args(m.sig)).join(', ')}`)
  return `Everything on g, with the pages about it. In full, with all options: ./geco docs g.pickup g.hud\n${lines.join('\n')}`
}

// ---- Names
const VARS = { g: 'Game', game: 'Game', t: 'Pilot', m: 'Maker', hero: 'Character', enemy: 'Character', npc: 'Character', boss: 'boss phases pattern', self: 'Character', e: 'Character', player: 'Player', p: 'Player', car: 'Vehicle', kart: 'Vehicle', v: 'Vehicle', b: 'Brain', world: 'World', level: 'Level', pilot: 'Pilot' }
const same = (o, name) => name in o ? name : Object.keys(o).find((k) => k.toLowerCase() === name.toLowerCase())
/** g.hud.marker, hero.arm, Level.free, g.render.pipeline.post: from class to class. */
function follow(name, done) {
  const steps = name.split('.'), first = steps.shift(), a = api(); let cls = VARS[first] ?? same(a.classes, first), m; if (first === 't' && steps[0] && member('Translate', steps[0])) cls = 'Translate' // in a script t plays, in a game it marks texts
  if (!cls && a.classes.Game.members.some((x) => x.name === first)) { cls = 'Game'; steps.unshift(first) }
  if (!cls) return
  while (steps.length) {
    const s = steps.shift(), next = member(cls, s)
    if (!next) {
      const inside = m && new RegExp(`\\b${s}\\??\\s*\\([^;}]*`).exec(m.sig)
      if (inside) return memberText({ on: `${shown(m.on)}.${m.name}`, name: s, sig: inside[0].trim(), doc: m.doc }, done)
      const list = [...new Set(function* () { for (let c = cls; c; c = a.classes[c]?.up) yield* a.classes[c].members.map((x) => x.name) }())], near = closest(s, list)
      const ours = instead(cls, s); if (ours) return `${cls} has no "${s}". ${said(ours)}\n${follow(ours.path, done) ?? ''}`
      return near ? `${cls} has no "${s}"; this is ${near}:\n${memberText(member(cls, near), done)}` : `${cls} has no "${s}". It has: ${list.join(', ')}`
    }
    m = next; if (steps.length) { const k = [...kinds(m.sig), ...a.classes[m.more] ? [m.more] : [] /* g.hook.post */]; cls = k.find((c) => member(c, steps[0])) ?? k[0]; if (!cls) { const o = [...m.sig.matchAll(/\b[A-Z]\w+\b/g)].map((x) => x[0]).find((n) => a.options[n]); return o ? `${name}: one of ${optionList(o, done)}` : memberText(m, done) } }
  }
  return m ? memberText(m, done) : classList(cls, done)
}
/** What a call takes: the least and the most things in it. */
const count = (sig) => { const l = [...sig.split('  or  ').at(-1).replace(/^\w+\(/, '').replace(/\)(: .*)?$/, '').replace(/\([^()]*\)|\{[^{}]*\}|\[[^[\]]*\]|<[^<>]*>/g, '').matchAll(/(?:^|, )(\.{3})?\w+(\?)?:/g)]; return [l.filter((x) => !x[1] && !x[2]).length, l.some((x) => x[1]) ? Infinity : l.length] }
/**
 * How a call is written, in one line, for the message about one that went wrong: goes('p.hud.count') → "p.hud.count(id: string, o: HudCountOptions | (() => number | string)) { keep, value, … }".
 * Nothing for what is not the engine's. fits(least, most, sig) says whether it can be the one that is meant: a variable of the game may be called like one of ours.
 */
export function goes(path, fits) {
  const steps = path.split('.'), a = api(); let cls = VARS[steps[0]], m
  // fx: ((name, at, o) => Effect) & { … } is called like any other. What comes back is not what went wrong.
  const out = (m, text) => { const sig = m.sig.replace(/^(\w+): \((\(.*?\)) => [^&]*\) & .*$/, '$1$2'); return /^\w+\(/.test(sig) && fits(...count(sig), sig) ? `${text}${inPlace(sig).replace(/\): [^()]*$/, ')')}${takes(sig, 14)}` : undefined }
  if (steps.length === 1) return a.exports[path] && out(a.exports[path], '')
  if (cls) steps.shift(); else cls = 'Game'
  for (const [i, s] of steps.entries()) { m = member(cls, s); if (!m) return; const k = kinds(m.sig); cls = k.find((c) => member(c, steps[i + 1])) ?? k[0]; if (!cls && i < steps.length - 1) return }
  return out(m, path.slice(0, -m.name.length))
}
function distance(a, b) { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let was = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, was + (a[i - 1] === b[j - 1] ? 0 : 1)); was = up } } return row[b.length] }
function closest(name, list) { const n = name.toLowerCase(); let best, d = Math.max(1, Math.floor(n.length / 4)) + 0.5; for (const x of list) { const y = distance(n, x.toLowerCase()); if (y < d) { d = y; best = x } } return best ?? list.find((x) => n.length > 3 && x.toLowerCase().startsWith(n)) }
/** Words that say nothing about which thing is meant: WinOptions is about winning. */
const FILLER = /^(options?|opts?|config|settings?|props|params?|item|like|kind|name|type|rig|plugin|interface|data|spec|def|object|class|the)$/
const parts = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
const core = (name) => { const p = parts(name), l = p.filter((x) => !FILLER.test(x)); return l.length ? l : p }
/** What somebody most likely means by a name that does not exist. */
function guess(name) {
  const a = api(), want = core(name), options = /(options?|opts|config|settings|item|params|props)$/i.test(name), all = []
  const add = (id, words, bonus = 0) => { const hit = want.filter((w) => words.includes(w)).length; if (hit) all.push({ id, all: hit === want.length, score: hit / (want.length + words.length - hit) + bonus }) }
  for (const n of Object.keys(a.options)) add(n, core(n), options ? 0.2 : 0.1)
  for (const n of Object.keys(a.types)) add(n, core(n), 0.12)
  for (const n of Object.keys(a.classes)) add(n, core(n), 0.12)
  for (const n of Object.keys(a.exports)) add(n, core(n))
  for (const [c, x] of Object.entries(a.classes)) for (const m of x.members) add(`${shown(c)}.${m.name}`, c === 'Game' ? core(m.name) : [...new Set([...core(c), ...core(m.name)])], c === 'Game' ? 0.15 : ['Hud', 'Ui', 'CameraRig'].includes(c) ? 0.1 : -0.1)
  const low = name.toLowerCase(); for (const x of all) if (x.id.toLowerCase().includes(low)) x.score += 0.3
  all.sort((x, y) => y.score - x.score || x.id.length - y.id.length); return all
}

// ---- Search
/** Other words for the same thing. */
const ALIKE = { 'reset the camera': 'recenter', 'reset camera': 'recenter', 'center the camera': 'recenter', 'centre the camera': 'recenter', 'steal a car': 'take any car by its door', 'steal cars': 'take any car by its door', carjacking: 'take any car by its door', carjack: 'take any car by its door', 'police chase': 'the police stars wanted', 'wanted level': 'the police stars wanted', cops: 'the police stars wanted', gta: 'the police stars wanted', 'open city': 'the police stars wanted', 'car damage': 'blows dent it breaks', 'dents on a car': 'blows dent it breaks', 'damaged car': 'blows dent it breaks', 'near miss': 'nearmiss past another car', 'near misses': 'nearmiss past another car', 'into a car through the door': 'gets in by the door board', 'car door': 'gets in by the door board', pedestrian: 'people pavement cars traffic', pedestrians: 'people pavement cars traffic', passers: 'people pavement cars traffic', 'party game': 'match rounds race in turn places', 'scope on a gun': 'scope silencer fit', 'gun attachments': 'scope silencer fit', 'weapon attachments': 'scope silencer fit', attachment: 'scope silencer fit', attachments: 'scope silencer fit', exterior: 'seen from outside house walls roof', facade: 'seen from outside house walls roof', cottage: 'house seen from outside', cabin: 'house seen from outside logs', 'when a scene ends': 'things timers tweens the display the scene ends', 'when the scene ends': 'things timers tweens the display the scene ends', 'when a scene changes': 'things timers tweens the display the scene ends', 'when the scene changes': 'things timers tweens the display the scene ends', 'survive a restart': 'things timers tweens the display the scene ends', 'after a restart': 'things timers tweens the display the scene ends', 'what clears': 'things timers tweens the display the scene ends', 'minigames in turn': 'match rounds race in turn places', 'in the hand': 'hold hand grip own model', 'in a hand': 'hold hand grip own model', 'own music': 'arrangements instruments', compose: 'arrangements instruments', arrangement: 'arrangements instruments', arrangements: 'arrangements instruments', 'instruments of the music': 'arrangements instruments', thumbnail: 'picture cut out taken once', thumbnails: 'picture cut out taken once', 'inventory icons': 'picture cut out taken once', 'several choices': 'figure several picks together', 'dress up': 'figure several picks together', sea: 'ocean waves', whitecaps: 'caustics', 'white caps': 'whitecaps', surf: 'ocean foam', swell: 'waves', invincibility: 'seconds during which it cannot be hurt', invincible: 'seconds during which it cannot be hurt', invulnerable: 'seconds during which it cannot be hurt', 'more damage': 'factors by name damage taken', 'double damage': 'factors by name damage taken', vulnerable: 'factors by name damage taken', 'slow an enemy': 'factors by name afflict', 'slow enemies': 'factors by name afflict', 'slow down': 'factors by name', 'freeze enemies': 'afflict freeze', cooldown: 'abilities cooldown seconds until used again', cooldowns: 'abilities cooldown seconds until used again', 'skill button': 'abilities buttons cooldown', skills: 'abilities buttons cooldown', ultimate: 'abilities buttons cooldown', spell: 'abilities aimed', spells: 'abilities aimed', 'ground target': 'lets a player choose a place in the world', 'choose a place': 'lets a player choose a place in the world', 'pick a place': 'lets a player choose a place in the world', mana: 'not enough mana', buff: 'power dial factors by name', buffs: 'power dial factors by name', debuff: 'factors by name multiply', 'speed boost': 'has it for a while with a dial burst of speed', 'power up': 'power with a dial', 'power ups': 'power with a dial', powerup: 'power with a dial', 'slow motion while aiming': 'how fast the game runs meanwhile', 'charge attack': 'wound up charge', 'charged attack': 'wound up charge', reflect: 'mirrors polished', reflection: 'mirrors', reflections: 'mirrors', reflective: 'mirrors polished', glossy: 'mirrors polished', shiny: 'mirrors polished', 'screen space reflections': 'mirrors', ssr: 'mirrors', 'wet street': 'mirrors rain', 'wet road': 'mirrors rain', 'mirror floor': 'mirrors polished floors', 'vehicle physics': 'actor step rules', 'own vehicle': 'actor step rules', 'custom vehicle': 'actor step rules', hovercraft: 'actor settle', marble: 'actor step rules', 'float on water': 'settle', 'on the ground': 'settle grounded', 'behind the result': 'replay film recording', buoys: 'gates buoys', slalom: 'gates poles', 'volumetric fog': 'g.mist', 'volumetric light': 'shafts of the sun, beams of lamps', volumetric: 'g.mist', 'god rays': 'shafts of the sun, beams of lamps', 'light shafts': 'shafts of the sun, beams of lamps', 'light beams': 'shafts of the sun, beams of lamps', smokescreen: 'g.mist', 'smoke screen': 'g.mist', 'low fog': 'g.mist', 'ground fog': 'g.mist', 'rubber band': 'catchup', 'rubber banding': 'catchup', 'award ceremony': 'podium', 'closing shortcut': 'shortcut open', 'falling tiles': 'floor pieces fall', 'falling floor': 'floor pieces fall', tiles: 'pieces tiles', 'rotating bar': 'sweeper arms', 'spinning bar': 'sweeper arms', 'rotating arm': 'sweeper arms', turntable: 'platform spin floor turns', 'conveyor belt': 'belt', conveyor: 'belt', 'party bot': 'brawler', 'safe place': 'refuge holds floor', slippery: 'grip slide', sticky: 'grip glue', 'obstacle course': 'courses sweeper platform', visibility: 'lit exposure seen', 'light level': 'lit', 'light meter': 'eye lit', stealthy: 'stealth', sneaking: 'sneak stealth', 'knock out': 'takedown sleep', overlap: 'div data-solid', overlaps: 'div data-solid', overlapping: 'div data-solid', 'safe area': 'nothing covers pixels', margins: 'nothing covers pixels', 'covers the hero': 'busy banners line', 'over the action': 'busy messages small', 'text over': 'busy messages small', 'too many messages': 'busy messages small', 'dev mode': 'f2', 'developer mode': 'f2', 'debug mode': 'f2', debug: 'f2', cheat: 'f2', cheats: 'f2', 'god mode': 'god nobody hurts', invincible: 'god nobody hurts', tweak: 'tune f2', 'magic numbers': 'tune f2', slider: 'tune', sliders: 'tune', 'free camera': 'fly camera', fps: 'picture costs', 'frame rate': 'picture costs', 'see the frame rate': 'picture costs', 'performance overlay': 'picture costs', hitboxes: 'shapes of physics', 'collision shapes': 'shapes of physics', 'light bar': 'dualsense light', lightbar: 'dualsense light', 'adaptive triggers': 'dualsense triggers', haptics: 'rumble', vibrate: 'rumble', gyro: 'dualsense tilting', 'motion controls': 'dualsense tilting', touchpad: 'swipe_left', 'ps5 controller': 'dualsense', 'button icons': 'button signs', 'playstation buttons': 'button signs', 'attract mode': 'clips', 'demo mode': 'clips', screensaver: 'clips', trailer: 'clips films', 'idle title': 'clips', 'plays itself': 'clips', 'hide the hud': 'noui', 'hide hud': 'noui', 'hide the ui': 'noui', 'compute shader': 'compute', gpgpu: 'compute', 'scene transition': 'fade scenes', 'change scene': 'scenes', 'next level': 'level scenes', 'reset state': 'state scenes', checkbox: 'toggle switch', 'escape key': 'pause menu', 'own html': 'over buttons links fields', 'keyboard navigation': 'over buttons links fields', 'settings menu': 'settings rows', 'settings screen': 'settings rows', 'options menu': 'settings rows', 'swipe away': 'finger sends away', 'loading bar': 'loading screen', 'splash screen': 'loading screen', 'loading time': 'yield generator loading', 'takes long': 'yield generator long', 'too long': 'yield generator long', 'level card': 'card between scenes', 'between levels': 'card between scenes', favicon: 'icon tab', 'head tag': 'head tags', 'meta tag': 'meta tags head', 'meta tags': 'meta tags head', 'link preview': 'about link previews', seo: 'about search engines', 'file size': 'large part packed', 'so big': 'large part packed', 'too big': 'large part packed', 'too large': 'large part packed', 'out of memory': 'memory smaller pictures', glsl: 'shaders', wgsl: 'shaders', shader: 'shaders', shaders: 'shaders', 'own shader': 'shaders', onbeforecompile: 'hook shaders', 'custom shader': 'shaders', postprocessing: 'shaders over', 'post processing': 'shaders over', effectcomposer: 'shaders over', 'render target': 'paint shaders', 'compute shader': 'shaders', 'guitar hero': 'rhythm', 'beat saber': 'rhythm', 'dance game': 'rhythm dance', 'music game': 'rhythm', 'note chart': 'chart rhythm', beatmap: 'chart rhythm', highway: 'rhythm road', 'audio latency': 'timing delay', calibration: 'timing delay', 'on the beat': 'beat onbeat', metronome: 'beat', 'save game': 'checkpoint continue', 'where to go': 'guide leads', 'player go': 'guide leads', 'go next': 'guide leads', 'arrow to': 'guide leads', 'objective marker': 'guide leads', 'the way': 'guide leads', 'quest arrow': 'guide leads', 'quest marker': 'guide leads', 'arrow that points': 'guide leads', 'next gate': 'guide leads', 'next checkpoint': 'race gates guide leads', gps: 'roads route guide', compass: 'guide sign', breadcrumbs: 'guide route arrows', escort: 'missions near fail', 'time limit': 'limit clock missions', quest: 'missions', quests: 'missions', objective: 'goal missions', 'job board': 'missions run', 'teach the controls': 'lessons', 'on the map': 'minimap guide', 'try again': 'checkpoint', 'save point': 'checkpoint', 'hit direction': 'blow arc side', 'damage indicator': 'blow arc side', 'damage direction': 'blow arc side', 'tower defence': 'siege waves', 'tower defense': 'siege waves', 'city builder': 'town builder grid', 'radial menu': 'wheel ring', 'build menu': 'builder wheel', 'range circle': 'reach', diorama: 'board living', horror: 'horror', scoreboard: 'standings places scores', ranking: 'standings places scores', 'character select': 'picks chooses', 'player select': 'picks lobby', 'one phone': 'touch halves lobby', tutorial: 'teaches lesson hint', onboarding: 'teaches lesson hint', wardrobe: 'shop keeps use', skins: 'shop picks', 'day end': 'report rows count', results: 'report rows stats', summary: 'report rows count', 'confirm restart': 'lose words', materials: 'surfaces colours', surfaces: 'surfaces colours', 'own camera': 'moving it yourself', skybox: 'hdri panorama', cubemap: 'hdri panorama', panorama: 'hdri panorama', envmap: 'environment map surroundings', 'environment map': 'environment map surroundings', reflection: 'surroundings reflects', 'far plane': 'view distance', 'near plane': 'view distance', 'draw distance': 'view distance', 'render distance': 'view distance', 'how far': 'view distance', 'pointer lock': 'turned by mouse', pointerlock: 'turned by mouse', mouselook: 'turned by mouse', 'mouse look': 'turned by mouse', 'vertex colors': 'attributes gMat', 'vertex colours': 'attributes gMat', 'load json': 'json assets folder', 'load file': 'own files assets folder', fetch: 'own files assets folder', upload: 'own files assets folder', import: 'import npm libraries', gltf: 'glb', missile: 'homing', rocket: 'homing blast', projectile: 'shoot flies', bullet: 'shoot pellets', lasso: 'beam', 'wall jump': 'wall glide ledge skills', walljump: 'wall glide ledge skills', 'double jump': 'jumps', 'coyote time': 'pressed early jump', hitbox: 'body shape', collider: 'body shape', collision: 'touch body', raycast: 'ray', gamepad: 'controller', joystick: 'stick', localstorage: 'save visits', highscore: 'record best', leaderboard: 'record best standings places scores', fog: 'haze g.mist', postprocessing: 'final picture', 'post processing': 'final picture', shader: 'ShaderMaterial onBeforeCompile', tooltip: 'popup label', 'point and click': 'tapToWalk', 'click to move': 'tapToWalk', 'blob shadow': 'round shadow drop', subtitle: 'say speak', dialog: 'say talk', dialogue: 'say talk', inventory: 'slots', navmesh: 'path nav', pathfinding: 'path nav', npc: 'villager', 'third person': 'third', 'first person': 'first', platformer: 'platform side', ragdoll: 'knockdown', multiplayer: 'online players', coop: 'players', animation: 'move play clip', settimeout: 'after every wait', timer: 'timer every', random: 'range pick seed', 'game over': 'lose round ends', backdrop: 'behind title demo', cinematic: 'cutscene shot', boost: 'boost', knockback: 'push', respawn: 'respawn checkpoint', 'line renderer': 'beam trail', instancing: 'InstancedMesh', decal: 'decal mark', css: 'css theme', stylesheet: 'css theme', html: 'html panel', resolution: 'quality pixel', 'frame rate': 'fps', 'city building': 'town builder', 'management game': 'town', 'colony sim': 'town', 'settlement': 'town', blackout: 'cuts power lamps', 'lights off': 'cuts power lamps', 'lights out': 'cuts power lamps', 'turn off the lights': 'cuts power lamps', spectators: 'out cloud ghost', spectator: 'out cloud ghost', spectate: 'out cloud ghost', elimination: 'out cloud ghost', eliminated: 'out cloud ghost', obstacle: 'dodge steer round', obstacles: 'dodge steer round', chicane: 'dodge steer round', chicanes: 'dodge steer round', 'falls off': 'fell dropped stood', 'fall off': 'fell dropped stood', 'out of the world': 'fell dropped stood', elevator: 'platform carries', lift: 'platform carries lift', flashlight: 'torch beam battery', grenade: 'explode effect damage push', 'high score': 'record best', 'sound file': 'own files assets folder', 'own sound': 'own files assets folder', 'own music': 'own files assets folder', 'own model': 'own files assets folder', 'drive a car': 'vehicle drive enter', 'out of a car': 'enter interact gets out', 'second life': 'respawn checkpoint', 'extra life': 'respawn checkpoint', lives: 'lives respawn', slippery: 'friction ice', maze: 'dungeon generated', 'jump pad': 'spring height', trampoline: 'spring height', 'bounce pad': 'spring height', 'two things touch': 'touch untouch', 'things touch': 'touch untouch', 'shoots at me': 'ranged keeps distance', 'shoots at the player': 'ranged keeps distance', sit: 'sit_idle', teleport: 'pos write move', translate: 'words language', language: 'words language', 'jump scare': 'frightens sign', stealth: 'stealth guard notice', 'day and night': 'cycle', 'day night': 'cycle', 'win condition': 'win round ends', 'all enemies are dead': 'count enemy win', achievements: 'record unlocks', fly: 'fly', shop: 'shop money keep', weapons: 'arm guns', harder: 'difficulty skill', 'game over screen': 'lose', 'end screen': 'win stats', 'loading screen': 'loading', phone: 'phone touch', rain: 'rain storm weather', 'test my game': 'check scripts testing play', 'card game': 'cards turns deck', fishing: 'fish_cast', 'color bleeding': 'bounce other', 'colour bleeding': 'bounce other', 'global illumination': 'bounce other', 'indirect light': 'bounce other', 'bounced light': 'bounce other', 'bounce light': 'bounce other', ssgi: 'bounce other', gi: 'bounce other', 'ambient occlusion': 'contact darkening ao', ssao: 'contact darkening ao', 'contact shadows': 'contact darkening ao', playwright: 'real hands', puppeteer: 'real hands', selenium: 'real hands', 'real key': 'real hands', 'real keys': 'real hands', 'fake controller': 'real hands pad', 'memory leak': 'leaves memory critic', leak: 'leaves memory critic', minigame: 'little games of ten seconds', minigames: 'little games of ten seconds', 'mini game': 'little games of ten seconds', microgame: 'little games of ten seconds', warioware: 'little games of ten seconds', 'time attack': 'little games clock', 'timed goal': 'little games clock', translate: 'words translated languages', translation: 'words translated languages', translations: 'words translated languages', translator: 'words translated translators', i18n: 'words translated languages', l10n: 'words translated languages', localization: 'words translated languages', localisation: 'words translated languages', localize: 'words translated languages', localise: 'words translated languages', multilingual: 'words translated languages', locale: 'words translated languages', internationalization: 'words translated languages', language: 'words languages language', 'language menu': 'opens language address chose browser', gettext: 'words translated languages', 'string table': 'words texts by id lines', rtl: 'right left mirrored words', 'right to left': 'right left mirrored words', arabic: 'right left mirrored words', hebrew: 'right left mirrored words', chinese: 'chinese characters words', japanese: 'chinese characters words', plural: 'plural forms counted', plurals: 'plural forms counted', pluralize: 'plural forms counted', 'number format': 'numbers blanks written language', 'pseudo language': 'words tried test languages accents', dubbing: 'recorded voices words languages',
  'into a vector': 'reads any kind of place into a vector3', 'to a vector': 'reads any kind of place into a vector3', 'to vector': 'reads any kind of place into a vector3', 'as a vector': 'reads any kind of place into a vector3',
  'bumps into': "body none is not there at all", 'bump into': 'body none is not there at all', 'walk through': 'body none is not there at all', 'walks through': 'body none is not there at all', 'pass through': 'body none is not there at all', 'not solid': 'body none is not there at all', 'no collision': 'body none is not there at all', 'without collision': 'body none is not there at all', 'only decoration': 'body none is not there at all',
  'second player': 'lobby halves keyboard machine split touch seat', 'two players': 'lobby halves keyboard machine split touch seat', 'second controller': 'lobby halves keyboard machine split touch seat', 'several players': 'lobby halves keyboard machine split touch seat', 'local multiplayer': 'lobby halves keyboard machine split touch seat', 'couch coop': 'lobby halves keyboard machine split touch seat', 'couch co op': 'lobby halves keyboard machine split touch seat', 'one keyboard': 'lobby halves keyboard machine split touch seat',
  'grappling hook': 'hook on a rope that flies to posts swings and pulls', 'grapple': 'hook on a rope that flies to posts swings and pulls', 'hookshot': 'hook on a rope that flies to posts swings and pulls', 'hook shot': 'hook on a rope that flies to posts swings and pulls', 'grappling gun': 'hook on a rope that flies to posts swings and pulls', 'web swinging': 'hook on a rope that flies to posts swings and pulls', 'swing on a rope': 'hook on a rope that flies to posts swings and pulls', 'swing from a rope': 'hook on a rope that flies to posts swings and pulls', 'pull an enemy': 'hook on a rope that flies to posts swings and pulls', 'pull enemies': 'hook on a rope that flies to posts swings and pulls', 'swing like': 'hook on a rope that flies to posts swings and pulls', 'bonfire': 'place to rest heals fills hero.flask', 'campfire': 'place to rest heals fills hero.flask', 'camp fire': 'place to rest heals fills hero.flask', 'resting place': 'place to rest heals fills hero.flask', 'rest at a fire': 'place to rest heals fills hero.flask', 'fast travel': 'place to rest heals fills hero.flask', 'place to rest': 'place to rest heals fills hero.flask', 'fire to rest': 'place to rest heals fills hero.flask', 'estus': 'flask to drink from', 'healing potion': 'flask to drink from', 'health potion': 'flask to drink from', 'healing flask': 'flask to drink from', 'potions': 'flask to drink from',
  'magic shield': 'shell that keeps blows off until the right kind breaks it', 'shield that only': 'shell that keeps blows off until the right kind breaks it', 'only fire breaks': 'shell that keeps blows off until the right kind breaks it', 'force field': 'shell that keeps blows off until the right kind breaks it', 'elemental weakness': 'shell that keeps blows off until the right kind breaks it', 'weak to fire': 'shell that keeps blows off until the right kind breaks it', 'barrier': 'shell that keeps blows off until the right kind breaks it', 'shield of an enemy': 'shell that keeps blows off until the right kind breaks it', 'enemy shield': 'shell that keeps blows off until the right kind breaks it', 'lock on': 'locked on eyes on the foe', 'target lock': 'eyes on a foe lock', 'switch target': 'eyes on a foe lock', 'next target': 'eyes on a foe lock', 'lock onto': 'eyes on a foe lock', 'change the target': 'eyes on a foe lock', 'enemies respawn': 'fallen foes stand at their places again rest', 'respawn enemies': 'fallen foes stand at their places again rest', 'enemies come back': 'fallen foes stand at their places again rest',
  'hot potato': 'rules of your own nobody is out', 'king of the hill': 'rules of your own nobody is out', 'game of tag': 'rules of your own nobody is out', 'capture the flag': 'rules of your own nobody is out', 'falls out of the arena': 'put back where they began', 'fall out of the arena': 'put back where they began', 'fell off': 'put back where they began', 'own bot': 'what a brawler is after just now rules of your own', 'bot that': 'what a brawler is after just now rules of your own', 'custom bot': 'what a brawler is after just now rules of your own', 'own computer player': 'what a brawler is after just now rules of your own', 'points of each player': 'points beside names board', 'score of each player': 'points beside names board', 'show the points': 'points beside names board', 'computer play my': 'lets the computer play a player' }
/** Words that every question has. */
const SMALL = /^(the|how|to|do|an?|of|in|on|for|and|with|my|own|as|is|are|it|does|can|make|use|using|what|which|when|where|get|set|from|by|or|i|you|your|not|no|geco|game)$/i
/** Words that tell something only when nothing else is said: "add a boss" is about bosses. */
const VAGUE = /^(add|give|show|change|let|put|have|has|way|happens?|me|that|this|there|if|all|some|something|itself|them|they|want|need|should|different|new|over|out|up|into|so|two|one|more|be|will|would|could|we|us|any|every|does|when|player|players)$/
/** And those that make a question of it. */
const ASKS = /^(how|to|do|does|an?|the|i|my|your|of|in|on|for|and|with|what|which|when|where|why|is|are|can)$/i
const root = (w) => { const r = w.replace(/(ings?|ies|ed|es|s|y)$/, ''); return r.length > 3 ? r : w }
/** The page that shows a little of many others: a question is answered by those. */
const TOUR = 'finish'
/** Classes of the renderer that a game works with. The others stand behind everything else in a search. */
const DRAWS = new Set(['CameraRig', 'Lamp', 'Maker', 'Piece', 'Sculpture', 'Materials', 'Quality', 'Render', 'Shader', 'Work'])
const rows = () => { const a = api(), out = []; for (const t of topics()) for (const l of text(t.name).split('\n')) if (l.length > 8 && !/^[-|\s]+$|^```|^> |^import /.test(l)) out.push({ at: `docs ${t.name}`, l: l.replace(/^[-|]\s*/, '').trim(), k: t.name === TOUR ? 0.7 : 1.15 })
  for (const [c, x] of Object.entries(a.classes)) for (const m of x.members) if (m.doc || c === 'Game') out.push({ at: `${shown(c)}.${m.name}`, l: m.doc || m.sig, name: [c, m.name], k: c === 'Game' ? 1.2 : /^engine\/(gpu|render)\//.test(x.file) && !DRAWS.has(c) ? 0.45 : 1 })
  for (const [n, x] of Object.entries(a.exports)) if (x.doc) out.push({ at: `import { ${n} } from 'geco'`, l: `${x.sig.replace(/^(\w+): (\(.*?\)) => .*$/, '$1$2').replace(/\): .*$/, ')')}   ${x.doc}`, name: ['', n], k: 0.75 })
  for (const [n, o] of Object.entries(a.options)) for (const [k, p] of Object.entries(o.props)) if (!p.from) out.push({ at: `${n === 'GameConfig' ? 'game()' : n}.${k}`, l: p.doc || p.type, name: [n, k], k: 1 })
  return out }
function search(what) {
  let q = ` ${what.toLowerCase().replace(/[^a-z0-9.]+/g, ' ')} `; const phrases = [q.trim()], also = []
  for (const [k, v] of Object.entries(ALIKE).sort((a, b) => b[0].length - a[0].length)) if (q.includes(` ${k} `)) { if (k.includes(' ')) q = q.replace(` ${k} `, ' '); phrases.push(k, v); also.push(...v.split(' ')) }
  const said = [...q.split(' '), ...also].filter((w) => w.length > 1 && !SMALL.test(w)), telling = said.filter((w) => !VAGUE.test(w)), words = [...new Set((telling.length ? telling : said).map((w) => root(w.toLowerCase())))]; if (!words.length) return []
  const list = rows().map((r) => ({ ...r, low: ` ${(r.name ? r.name.flatMap(parts).join(' ') + ' ' : '')}${r.l.toLowerCase()}` })), like = words.map((w) => new RegExp(`[^a-z0-9]${w.replace(/[^a-z0-9]/g, '.')}`)), rare = like.map((re) => Math.log(list.length / (1 + list.filter((r) => re.test(r.low)).length)))
  for (const r of list) {
    const hits = words.map((_, i) => like[i].test(r.low)), named = r.name && words.includes(root(r.name[1].toLowerCase()))
    r.score = hits.reduce((n, h, i) => n + (h ? rare[i] : 0), 0) * (0.5 + 0.5 * hits.filter(Boolean).length / words.length) * r.k * (named ? 1.4 : 1) * (phrases.some((p) => p.includes(' ') && r.low.includes(p)) ? 1.5 : 1)
  }
  list.sort((a, b) => b.score - a.score); const best = list[0].score, told = new Set(); if (!(best > 0)) return []
  // The page that has most of these words, and the rare ones above all; what stands in its title counts double. One line may answer, a page explains.
  const page = topics().filter((t) => t.name !== TOUR).map((t) => { const low = ` ${text(t.name).toLowerCase()}`, top = low.slice(0, low.indexOf('\n', low.indexOf('\n> ') + 1) + 1); return { t, score: like.reduce((n, re, i) => n + rare[i] * (re.test(top) ? 2 : Math.min(1, (low.match(new RegExp(re, 'g'))?.length ?? 0) / 4)), 0) } }).sort((a, b) => b.score - a.score)[0]
  const lines = list.filter((r) => r.score > best * 0.55 && !told.has(r.l) && told.add(r.l)).slice(0, 8).map((r) => {
    const low = r.l.toLowerCase(), i = Math.min(...words.map((w) => low.indexOf(w)).filter((x) => x >= 0), 9999), from = r.l.length < 280 || i > 9000 ? 0 : Math.max(0, r.l.lastIndexOf('. ', i) + 1)
    return `  ${r.at}: ${(from ? '…' : '') + r.l.slice(from, from + 280).trim()}${r.l.length > from + 280 ? '…' : ''}`
  })
  if (page.score > rare.reduce((n, x) => n + x, 0) * 0.5) lines.push(`  The page on it: ./geco docs ${page.t.name}   ${/^# (.*)/.exec(text(page.t.name))?.[1] ?? ''}`)
  return lines
}

// ---- The command
/** One option, as the search names it: CharacterOptions.speed, game().music. */
function field(q) {
  const [first, k, more] = q.split('.'), o = first === 'game' ? 'GameConfig' : same(api().options, first), p = o && !more && api().options[o].props[k]
  return p && `${o === 'GameConfig' ? 'game({ … })' : o}:\n${optionLine([k, p])}`
}
/** Names that belong to three.js. */
const isThree = (x) => /^(THREE\.)?[A-Z]\w+$/.test(x) && new RegExp(`^class ${x.replace('THREE.', '')}\\b`, 'm').test(fs.readFileSync(path.join(ROOT, 'node_modules/three/build/three.core.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'node_modules/three/build/three.module.js'), 'utf8'))
/** Lists that somebody expects under these names, after the call that takes them. */
const MEANT = { PutOptions: 'Sculpture.put', ModelPutOptions: 'Sculpture.put', SculpturePutOptions: 'Sculpture.put' }
function answer(name, done) {
  const a = api(), q = name.replace(/\(.*$/, '').replace(/\[[^\]]*\]|[!?]/g, '') /* g.players[0]!.input */.replace(/[;,.]+$/, '').replace(/^(?:docs\/)?(\w+)\.md$/, '$1')
  if (q === 'g' || q === 'Game') return index()
  if (/^(game|GameOptions|options|config|GameConfig)$/i.test(q)) return optionList('GameConfig', done)
  const lower = q === q.toLowerCase(), page = topics().find((t) => t.name === q.toLowerCase())
  if (lower && page) return text(page.name)
  if (q === 'THREE') return `import { THREE } from 'geco'\n  All of three.js. What the engine does with your own objects, materials and shaders: ./geco docs engine`
  if (Object.hasOwn(MEANT, q)) return follow(MEANT[q], done)
  if (q.includes('.')) return field(q) ?? follow(q, done)
  const o = !lower && same(a.options, q); if (o) return optionList(o, done)
  const c = !lower && same(a.classes, q); if (c) return classList(c, done)
  if (a.types[q]) return typeLine(q)
  // One word for two things: hook(material, …) changes a shader, g.hook(hero) throws one on a rope.
  if (lower) { const m = member('Game', q), x = a.exports[q]; if (m?.doc) return memberText(m, done) + (x?.doc ? `\n\nSomething else is import { ${q} } from 'geco'\n  ${x.sig}   ${x.doc}` : '') }
  if (q.toLowerCase() === 't') return `In a game: import { t } from 'geco' marks texts for players, t\`Mushroom \${n} of \${all}\` (page: words).\n  ${a.classes.Translate.members.map((m) => `t.${m.sig}`).join('   ')}\n\nIn scripts and tests: the pilot, who plays (page: testing).\n${classList('Pilot', done)}`
  if (['hero', 'm', 'b'].includes(q.toLowerCase())) return classList(VARS[q.toLowerCase()], done)
  const x = q in a.exports ? q : !lower && same(a.exports, q); if (x) return `import { ${x} } from 'geco'\n  ${a.exports[x].sig}${a.exports[x].doc ? '   ' + a.exports[x].doc : ''}`
  if (lower) return
  const m = member('Game', q.toLowerCase()); if (m) return memberText(m, done)
  if (page) return text(page.name)
}
export function docs(what) {
  const all = topics(), q = (what ?? '').trim()
  // More pages, shorter lines: the list must stay quick to read.
  const wide = Math.min(100, Math.floor(3900 / all.length) - 17)
  if (!q) return `Pages (./geco docs combat ui: several at once):\n${all.map((t) => `  ${t.name.padEnd(11)} ${t.line.length > wide + 4 ? t.line.slice(0, t.line.lastIndexOf(' ', wide)).replace(/[,;:.]$/, '') + ' …' : t.line}`).join('\n')}\n\nAlso ./geco docs g (every call by topic) · g.character (one call, its options and what it gives back) · Character (a class) · any words (search)`
  const list = [...new Set(q.replace(/\([^)]*\)/g, '').split(/[\s,]+/).map((x) => x.replace(/[?!;:.]+$/, '')).filter(Boolean))], done = new Set(), out = [], rest = [], unknown = []
  const isPage = (x) => all.some((t) => t.name === x) || ['g', 'game'].includes(x), exact = (x) => /^[A-Z]/.test(x) && (x === 'THREE' || ['options', 'classes', 'types', 'exports'].some((k) => x in api()[k])), sure = (x) => /\w\.\w|[a-z][A-Z]/.test(x)
  // A sentence is a question, whatever is written large in it: only g.hud.goal and LevelRoom stand for themselves there. So are plain words beside
  // pages ("own camera steering"), unless most of the list is pages.
  let ask = false; const plain = list.filter((x) => !SMALL.test(x) || isPage(x)); if (list.length > 1 && list.some((x) => ASKS.test(x))) { const names = plain.some(sure) ? plain.filter(sure) : plain.every((x) => exact(x) || isPage(x)) ? plain : []; if (names.length) list.splice(0, list.length, ...names); else ask = true }
  const names = list.length === 1 || list.some(sure), isName = (x) => sure(x) || exact(x) || names && /^[A-Z][a-z]/.test(x), known = list.filter((x) => isPage(x) || exact(x)).length; ask ||= !names && list.length > known && list.length >= known * 2
  let size = 0; const put = (x, body) => { if (!body) return; const t = body + feet(body, done); if (rest.length || size && size + t.length > LIMIT - 600) rest.push(x); else { size += t.length + 6; out.push(t) } }
  if (!ask) for (const x of list) {
    if (rest.length) { rest.push(x); continue }
    const got = answer(x, done); if (got) { put(x, got); continue }
    if ((/^(THREE\.)?((Raw)?ShaderMaterial|WebGL\w+|EffectComposer|onBeforeCompile|GLSL)$/i.test(x) || /^(THREE\.)?[A-Z]\w+Pass$/.test(x)) && !api().classes[x]) { put(x, `${x.replace('THREE.', '')} belongs to WebGL, which this engine does not use: it draws with WebGPU. Shaders of your own, changed materials, painted pictures and effects over the screen:\n\n${fs.readFileSync(path.join(ROOT, 'docs', 'shaders.md'), 'utf8').trim()}`); continue }
    if (isThree(x)) { put(x, `${x.replace('THREE.', '')} is a class of three.js: import { THREE } from 'geco', then new THREE.${x.replace('THREE.', '')}(…).${/Vector3$/.test(x) ? ' vec(x, y, z), also from geco, makes one too.' : ''} More: ./geco docs engine`); continue }
    const ours = list.length === 1 && !isName(x) ? anywhere(x) : []; if (ours.length) { put(x, `"${x}" is called something else here.\n${ours.slice(0, 3).map(said).join('\n')}`); if (search(x).length) unknown.push([x, []]); continue }
    if (!isName(x) && search(x).length) { unknown.push([x, []]); continue }
    const near = isName(x) ? guess(x) : [], a = near[0]
    if (a?.all) { const t = answer(a.id.replace(/^g\./, 'g.'), done); if (t) { put(x, `There is no ${x}; this is ${a.id}:\n${t}`); continue } }
    const typo = closest(x, [...isName(x) ? [...Object.keys(api().options), ...Object.keys(api().classes), ...Object.keys(api().types)] : [], ...all.map((t) => t.name), ...api().classes.Game.members.map((m) => m.name)]); if (typo) { const t = answer(typo, done); if (t) { put(x, `There is no ${x}; this is ${typo}:\n${t}`); continue } }
    unknown.push([x, near.slice(0, 5).map((n) => n.id)])
  }
  const open = ask ? [[q, []]] : unknown.filter(([x]) => isName(x)).concat(unknown.some(([x]) => !isName(x)) ? [[unknown.filter(([x]) => !isName(x)).map(([x]) => x).join(' '), []]] : [])
  let found = out.length
  for (const [x, near] of open) { const hits = search(isName(x) ? core(x).join(' ') : x); if (hits.length || near.length) found++; put(x, `${isName(x) ? `Nothing is called ${x}.${near.length ? ` Close: ${near.join(', ')}.` : ''}${hits.length ? ' Lines about it:' : ''}` : hits.length ? `Lines about "${x}":` : `Nothing about "${x}".`}${hits.length ? '\n' + hits.join('\n') : ''}`) }
  if (!found) throw new UsageError(`Nothing about "${q}".`, `Pages: ${all.map((x) => x.name).join(', ')}. Every call: ./geco docs g`)
  let body = out.join('\n\n---\n\n'); if (body.length > LIMIT) { body = body.slice(0, body.lastIndexOf('\n', LIMIT - 200)); body += '\n(cut here: ask for its parts one by one)' }
  return rest.length ? `${body}\n\n---\n\nThe answer is full. The rest: ./geco docs ${rest.join(' ')}` : body
}

// ---- how much was read ----
const TALLY = path.join(ROOT, '.cache', 'docs-read.json')
/** Somebody new begins to read. */
export function unread() { fs.rmSync(TALLY, { force: true }) }
/** Counts what was printed. Whoever has read a lot is told what it costs: agents pay for it again with every later call. */
export function tally(chars) {
  let all = 0; try { all = JSON.parse(fs.readFileSync(TALLY, 'utf8')).chars } catch { /* the first page */ }
  const now = all + chars; try { fs.mkdirSync(path.dirname(TALLY), { recursive: true }); fs.writeFileSync(TALLY, JSON.stringify({ chars: now })) } catch { /* a full disk, a folder that cannot be written: the page is what counts */ }
  return now > 40000 && Math.floor(now / 15000) > Math.floor(all / 15000) ? `\n(${Math.round(now / 1000)},000 characters of docs read so far, about ${Math.round(now * 0.45 / 1000)},000 tokens, and each of your next calls sends them again. The pages for your kind of game, models and ui are enough to write a whole first version; guess the rest, ./geco check names every wrong option with the right one.)` : ''
}
