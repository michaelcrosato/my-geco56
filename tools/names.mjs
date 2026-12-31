// Finds the library names in a game's code. A name counts where it can mean an asset: the word 'snow' in mat: 'snow' is a surface,
// in weather: 'snow' it is not, and in a line of dialogue it is only a word.
import fs from 'node:fs'
import path from 'node:path'

/** Every string in a piece of code with the code just before it, and where it stands. Comments are skipped; texts with ${} inside are cut at them. */
export function stringsIn(code) {
  const out = []; let i = 0, line = ''; const n = code.length
  const text = (q) => { let s = ''; for (; i < n && code[i] !== q; i++) { if (code[i] === '\\') { i++; s += code[i] === 'n' ? '\n' : code[i] ?? ''; continue } if (q !== '`' && code[i] === '\n') break; if (q === '`' && code[i] === '$' && code[i + 1] === '{') { if (s) out.push({ s, before: line, cut: true, at: i }); s = ''; i += 2; walk('}'); i--; line = '`'; continue } s += code[i] } i++; return s }
  function walk(end) {
    let depth = 0
    for (; i < n; ) {
      const c = code[i], d = code[i + 1]
      if (c === '/' && d === '/') { while (i < n && code[i] !== '\n') i++; continue }
      if (c === '/' && d === '*') { i = code.indexOf('*/', i + 2); if (i < 0) { i = n; return } i += 2; continue }
      if (c === '"' || c === "'" || c === '`') { const at = i++, before = line, s = text(c); out.push({ s, before: before.slice(-70), cut: false, at }); line = (before + '§').slice(-90); continue }
      if (c === '/' && /[=(,:[!&|?{};\n]\s*$/.test(line)) { // a pattern: its quotes are not strings
        let k = i + 1, set = false; for (; k < n && code[k] !== '\n'; k++) { if (code[k] === '\\') k++; else if (code[k] === '[') set = true; else if (code[k] === ']') set = false; else if (code[k] === '/' && !set) break }
        if (code[k] === '/') { i = k + 1; line += 'r'; continue }
      }
      if (c === '{') depth++; else if (c === '}') { if (end === '}' && depth === 0) { i++; return } depth-- }
      line = (line + c).slice(-90); i++
    }
  }
  walk(''); return out
}

const none = [], S = (...k) => new Set(k), NEEDS = S('needs'), SOUND = S('sfx', 'needs'), MODEL = S('model'), SURFACE = S('material', 'texture'), EITHER = S('material', 'texture', 'model')
/** Whoever sits in a vehicle, and whoever stands on a podium: somebody of the library, unless a kind of creature has that name. */
const DRIVER = S('model'), GUEST = S('model')
let creatures; const isCreature = (w) => (creatures ??= new Set([...JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../engine/generated/api.json'), 'utf8')).types.CreatureKind.is.matchAll(/'(\w+)'/g)].map((m) => m[1]))).has(w)
/** What a word may stand for, by the option it is given to … */
const KEYS = {
  weather: S('needs', 'weather'), biome: S('ambience', 'needs'), kind: S('needs', 'model'), style: NEEDS, look: NEEDS, theme: NEEDS, looks: NEEDS, fly: none, motes: none, surface: none, time: none, shape: none, body: none, driver: DRIVER, edge: none, mode: NEEDS, camera: NEEDS, pick: none, by: none, from: none, foe: none, on: none, use: none,
  tag: none, tags: none, name: MODEL, title: S('font'), tagline: none, id: MODEL, type: MODEL, label: none, text: none, team: none, ease: none, event: none, action: none, howto: none, state: none, key: none, pad: none, touch: none, at: none, align: none, facing: none, lock: none, credits: none, words: none, description: none, desc: none, hint: none, zero: none, one: none, two: none, few: none, many: none, other: none, line: none, say: none, story: none, lore: none, note: none, message: none, msg: none, goal: none, intro: none, ending: none,
  voice: none, as: none, cast: none, lines: none, spoken: none, who: GUEST, speaker: none, controls: none, items: S('icon', 'model', 'sfx', 'texture'), modes: none, levels: none, options: none, choices: none, combo: none, phases: none, pattern: none, legend: none, patrol: none, races: NEEDS, only: none,
  icon: S('icon'), icons: S('icon'), sfx: SOUND, sound: SOUND, music: S('music', 'needs'), track: S('music'), ambience: S('ambience', 'sfx', 'needs'), mat: SURFACE, base: S('material', 'texture', 'model', 'fonts'), ground: EITHER, path: EITHER, cliff: EITHER, shore: EITHER, road: EITHER, wall: EITHER, floor: EITHER, roof: EITHER, model: MODEL, hold: MODEL, right: MODEL, left: MODEL, back: MODEL, font: S('font'), hdri: S('hdri'), image: S('texture'), portrait: S('texture'),
}
/** … or by the function it is passed to. Functions that are not listed may take anything. */
const CALLS = { play: none, strike: none, popup: none, sfx: SOUND, ambience: S('ambience', 'sfx', 'needs'), world: S('ambience', 'needs'), music: S('music', 'needs'), stinger: none, prop: MODEL, character: MODEL, vehicle: MODEL, scatter: MODEL, mat: SURFACE, decal: S('texture'), texture: S('texture'), icon: S('icon'), creature: none, portrait: none, fx: NEEDS, recipe: none, define: none, brain: NEEDS, arm: NEEDS, look: NEEDS, track: NEEDS, theme: NEEDS,
  on: none, once: none, off: none, emit: none, pressed: none, down: none, released: none, held: none, value: none, all: none, find: none, count: none, near: none, nearest: none, is: none, addTag: none, removeTag: none, has: none, go: none, option: none, bar: none, goal: none, timer: none, slots: none, html: none, hide: none, show: none, remove: none, lock: none, unlock: none, toast: none, banner: none, prompt: none, say: none, speak: none, voice: none, ask: none, glyph: none, mark: none, expression: none, emote: none, feel: none, wear: none, crosshair: none, button: none, set: NEEDS, log: none, warn: none, getObjectByName: none, querySelector: none, createElement: none, getContext: none, addEventListener: none, setAttribute: none, part: none, socket: none, beam: none, trail: none, Error: none, fail: none, enemy: none, open: none, unlock: none }
const WORDY = new Set(['on', 'once', 'off', 'emit', 'all', 'find', 'count', 'near', 'nearest', 'is', 'say', 'speak', 'ask', 'toast', 'banner', 'popup', 'prompt', 'text', 'log', 'pressed', 'glyph', 'feel', 'expression', 'emote', 'goal', 'play', 'strike', 'noise', 'mark', 'counter', 'title'])
const ANY = null
function roleOf(before) {
  const b = before.replace(/\s+$/, ''); let m; if (/(^|[^\w$.])t$/.test(b)) return none // a text for players, t`…`
  if (/[=!]==?$/.test(b) || /\bcase$/.test(b) || /\bin$/.test(b)) return none                                   // compared with, not used
  if ((m = /([\w$]+)\??\s*:\s*\[(?:\s*§\s*,)*$/.exec(b))) return Object.hasOwn(KEYS, m[1]) ? KEYS[m[1]] : ANY                 // in a list given to an option
  if ((m = /([\w$]+)\??\.?\((?:[^()]*,)$/.exec(b)) && WORDY.has(m[1])) return none                                // later things passed to a function that only takes words
  if ((m = /([\w$]+|§)\??\s*:$/.exec(b)) && !/\?[^:]*:$/.test(b.slice(-40))) return Object.hasOwn(KEYS, m[1]) ? KEYS[m[1]] : ANY // an option
  if ((m = /([\w$]+)\??\.?\($/.exec(b))) return Object.hasOwn(CALLS, m[1]) ? CALLS[m[1]] : ANY                   // the first thing passed to a function
  return ANY
}
/** 'horror' is a look and 'dungeon' the style of a place, and both are styles of music as well: here they are only looked at, and need none of its instruments. */
const SIGHT = /\blook\s*:[^,{}]*$|\.(?:level|dungeon|arena)\s*\((?:[^()]|\([^()]*\))*$/
/** 'file:line' of a place in a file, as an editor opens it. */
export const place = ([file, at]) => `${path.relative(process.cwd(), file)}:${fs.readFileSync(file, 'utf8').slice(0, at).split('\n').length}`
/** The words of a game: a set of strings with the kinds each may stand for in .roles (null: any), the place of each in .at, and what it does not want to be packed in .off. */
export function namesIn(files, known = () => false, ours = () => false) {
  const words = new Set(); words.roles = new Map(); /** The first place where a word stands, better one where it can mean an asset. */ words.at = new Map(); const sure = new Set(); /** Words that stand where a background sound is asked for. */ words.heard = new Set(); /** Words that may name a style of music. */ words.tunes = new Set(); /** Kinds of weather. */ words.weather = new Set()
  // bandit_m and rock_1 can only be library names, wherever they stand
  const add = (w, role, at) => { if (at && (!words.at.has(w) || role !== none && !sure.has(w))) { words.at.set(w, at); if (role !== none) sure.add(w) } for (const k of role ?? []) if (k === 'ambience' || k === 'sfx') words.heard.add(w); else if (k === 'weather') words.weather.add(w)
    if (role !== ANY && /^[a-z]+(_[a-z\d]+)+$/.test(w)) role = ANY; words.add(w); if (role === ANY) words.roles.set(w, ANY); else if (words.roles.get(w) !== ANY) { const r = words.roles.get(w) ?? new Set(); for (const k of role) r.add(k); words.roles.set(w, r) } }
  const stage = files.some((f) => /\.ceremony\(/.test(fs.readFileSync(f, 'utf8'))) // elsewhere who is somebody's name
  // { who: 'monk' } is a man of the library where the game says g.character(f.who): then the code itself tells what stands in that column.
  const handed = new Set(files.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/\bg\.(?:character|prop|vehicle)\(\s*[\w$.[\]!]+\.([\w$]+)!?\s*(?:as \w+\s*)?[,)]/g)].map((m) => m[1])))
  // does: 'sleep' | 'walk' | 'swat' is what somebody does, not a man of the library. A list of things, 'barrel' | 'crate', or of looks and styles has only names that the library (known) or the engine (ours) knows.
  const states = new Set(files.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/(['"])\w+\1(?:\s*\|\s*(['"])\w+\2)+/g)].map((m) => m[0].match(/\w+/g)).filter((l) => l.some((w) => !known(w) && !ours(w))).flat()))
  for (const f of files) for (const { s, before, at } of stringsIn(fs.readFileSync(f, 'utf8'))) {
    if (!s || s.length > 400) continue
    const column = /([\w$]+)\??\s*:\s*$/.exec(before)?.[1], plain = column && handed.has(column) ? ANY : roleOf(before), sight = SIGHT.test(before), role = plain === ANY && states.has(s) ? none : plain; if (!sight) words.tunes.add(s)
    add(s, role === GUEST && !stage || (role === GUEST || role === DRIVER) && isCreature(s) ? none : role, [f, at])
    // Lists in one string: '4 bandit_m, 2 orc' and 'oak birch rock'. A sentence is not a list.
    if (/[\s,]/.test(s) && /^[\w*/:,\s-]+$/.test(s)) { const parts = s.split(/[\s,]+/).filter(Boolean), real = parts.filter((w) => !/^\d+$/.test(w)); if (/^\s*\d+\s+\w+(\s*,\s*\d+\s+\w+)*\s*$/.test(s) || real.every((w) => w.includes('*') || known(w))) for (const w of real) { if (!sight) words.tunes.add(w); add(w, ANY, [f, at]) } }
  }
  // A word in a table is a background sound only in a game that takes its places from tables: 'lava' may also be a planet.
  words.places = files.some((f) => /\b(?:biome|ambience|weather)\??\s*:\s*(?!['"`\s]|false|true|null|string|any|undefined)|\{[^{}:]*\b(?:biome|weather)\s*[,}]|\.ambience\(\s*(?!['"`)]|null)|\.world\(\s*(?![{)'"`])/.test(fs.readFileSync(f, 'utf8')))
  // Getting into a vehicle needs the seated moves, which the engine names, not the game.
  if (files.some((f) => /\.enter\(/.test(fs.readFileSync(f, 'utf8')))) for (const w of ['drive', 'ride']) add(w, ANY)
  // controls: { roll: true } names moves as controls: ['roll'] does, and hero is the word for all that a character does by itself.
  for (const f of files) for (const [, list] of fs.readFileSync(f, 'utf8').matchAll(/\bcontrols\s*:\s*(\{(?:[^{}]|\{[^{}]*\})*\}|\[[^\]]*\])/g)) {
    if (list[0] === '{') for (const k of list.slice(1, -1).replace(/\{[^{}]*\}/g, '1').matchAll(/([a-z]\w*)\s*:(?!\s*false)/g)) add(k[1], none)
    if (/['"`]hero['"`]|\bhero\s*:\s*true/.test(list)) for (const w of ['jump', 'roll', 'crouch', 'sprint', 'interact', 'walk']) add(w, none)
  }
  // Where there may be deep water, people swim.
  if (files.some((f) => /\bg\.(world|water|track|level)\(/.test(fs.readFileSync(f, 'utf8')))) for (const w of ['swim', 'swim_idle']) add(w, none)
  // The buttons of a pilot and the weapons that pilots bring with them are named by the engine.
  if (files.some((f) => /\b(flightControls|vehicleControls)\(/.test(fs.readFileSync(f, 'utf8')))) for (const w of ['missile', 'wings', 'wind', 'scan']) add(w, S('icon'))
  // A counter wears the icon that is called like it: count('kills', …) the one for a kill. Those called like it to the letter are words of the code already.
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\.count\(\s*['"`]([a-z_]+)s['"`]/g)) add(m[1], S('icon'))
  // People move their hands when they speak.
  if (files.some((f) => /\.(say|speak)\(/.test(fs.readFileSync(f, 'utf8')))) add('talk', none)
  // assets: ['!lab']: here the word only happens to be a name of the library. '!cave*' and '!music:*' take whole families away.
  words.off = [...words].filter((w) => /^!(\w+:)?[\w*/-]+$/.test(w)).map((w) => w.slice(1))
  for (const w of words.off) for (const x of ['!' + w, w]) { words.delete(x); words.roles.delete(x); words.heard.delete(x); words.weather.delete(x) }
  return words
}
/** May this word stand for an asset of this kind? 'needs' asks for what the engine lists under the word. */
export const may = (words, w, kind) => { const r = words.roles?.get(w); return r === undefined || r === ANY || r.has(kind) }
/** May it stand for the background sound of a place? */
export const heard = (words, w) => !words.heard || words.heard.has(w) || (words.places && may(words, w, 'ambience'))
/** May it name a style of music, whose recorded instruments are needed? */
export const played = (words, w) => !words.tunes || words.tunes.has(w)
