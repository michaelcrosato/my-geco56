// What ./geco check says beyond errors, made of what critic.js has seen and heard while the game was played, and of the game's own code. Everything here is something a
// player would notice, or something that is there and does nothing. Where the facts leave a doubt nothing is said: a wrong note costs more than a missing one.
import fs from 'node:fs'
import path from 'node:path'
import { findPlace, line, readMap } from './browser.mjs'
import { ROOT } from './build.mjs'
import { place as at, stringsIn } from './names.mjs'

const list = (l, n = 3, name = (x) => x) => `${l.slice(0, n).map(name).join(', ')}${l.length > n ? ` and ${l.length - n} more` : ''}`, safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The game's code without its comments: [[file, text], …]. */
export const bareCode = (files) => files.filter((f) => /\.[tj]sx?$/.test(f)).map((f) => [f, fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/.*$/gm, (c) => ' '.repeat(c.length))])
const place = (code, re) => { for (const [f, t] of code) { const m = re.exec(t); if (m) return `${path.relative(process.cwd(), f)}:${t.slice(0, m.index).split('\n').length}` } }

/** Where in the game's own code a stack of the page passes through; '' if nowhere. b: the build. */
const whence = (b, stack) => { if (!b?.map) return ''; for (const l of stack.split('\n')) { const m = /\.html[^:\s]*:(\d+):(\d+)\)?$/.exec(l), at = m && findPlace(readMap(b.map, true), +m[1] - 1 - b.lineOffset, +m[2]), f = at && path.resolve(b.cwd, at[0]); if (f && b.mine(f)) return `${path.relative(process.cwd(), f)}:${at[1]}` } return '' }

const HEARS = /['"`](?:keydown|keyup|keypress|pointerdown|mousedown|touchstart)['"`]|\bgetGamepads\b|\.onkey(?:down|up)\s*=/
/**
 * Does a game read its devices itself, or has it menus of its own? Then the tools press real keys, touch the real screen and click where a player clicks.
 * Gives { why, codes }, the keys that its code names; or nothing.
 */
export function ownHands(b) {
  const code = bareCode(b.files), c = b.config ?? {}, at = place(code, HEARS), why = c.controls === false ? 'controls: false' : at ? `its own listeners in ${at}` : c.menu === false ? 'menu: false' : ''
  return why ? { why, codes: [...new Set(code.flatMap(([, t]) => [...t.matchAll(/['"`](Key[A-Z]|Digit\d|Numpad\w+|Arrow(?:Up|Down|Left|Right)|Space|Enter|(?:Shift|Control)(?:Left|Right))['"`]/g)].map((m) => m[1])))] } : undefined
}

/** What of the engine's display a game can fill: everything (undefined), only lines that somebody says, or, where it draws a display of its own, nothing (null). code: all of the game's files. */
export const fills = (code) => /\bhud\s*\??\.\s*\w+\s*\(|\.(race|cup|match|siege|battle|encounter|rhythm|story|checkpoint|pickup|use)\s*\(/.test(code) ? /boss/i.test(code) ? undefined : ['goal', 'timer', 'hint', 'toast', 'say', 'prompt', 'popup'] /* nobody has a bar of a boss who has no boss */ : /\.say\s*\(/.test(code) ? ['say'] : null

// ---- sounds ----
/** Sounds of the game's own calls that nobody hears, or hears late. found: what the pages have noted. */
export function sounds(found, code) {
  const all = new Map(), out = [], text = code.map(([, t]) => t).join('\n'), named = (n) => new RegExp(`['"\`]${safe(n)}['"\`]`).test(text)
  for (const s of found.flatMap((f) => f.sounds)) { const x = all.get(s.name); if (!x) all.set(s.name, { ...s }); else { for (const k of ['n', 'heard', 'held', 'near']) x[k] += s[k]; x.takes = x.takes.length ? x.takes : s.takes; x.far ??= s.far; x.range ??= s.range; x.soft ??= s.soft; x.fades ||= s.fades } }
  const own = [...all.values()].filter((s) => named(s.name)), at = (s) => place(code, new RegExp(`['"\`]${safe(s.name)}['"\`]`)) ?? 'the code'
  const mute = own.filter((s) => s.takes.length && s.takes.every((t) => t.top < 0.01)), late = own.filter((s) => !mute.includes(s) && !s.loops && !s.fades && s.takes.length && s.takes.every((t) => t.after > 0.25 && !t.swells))
  for (const s of mute) out.push([`The sound "${s.name}" (${at(s)}) is silent: it never gets louder than ${(20 * Math.log10(Math.max(1e-5, ...s.takes.map((t) => t.top)))).toFixed(0)} dB.`, 'Raise volume in its recipe, or take another: ./geco find sound …'])
  for (const s of late) out.push([`The sound "${s.name}" (${at(s)}) is heard ${Math.min(...s.takes.map((t) => t.after)).toFixed(1)} s after it is called: its recording begins that late.`, 'Take another (./geco find sound …), or cut the beginning off if it is a file of yours.'])
  for (const s of own) if (!s.heard && !mute.includes(s)) {
    if (s.held) out.push([`The sound "${s.name}" (${at(s)}) is only played while a menu holds the game, and then the world is silent.`, "It belongs to the screen: g.sfx(name, { bus: 'ui' })."])
    else if (s.near) out.push([`The sound "${s.name}" (${at(s)}) cannot be heard, though the player stands ${s.far} m from it: its range of ${s.range} m does not reach the camera.`, 'Leave range out, or give a larger one: the ear is near what the camera looks at.'])
    else if (s.soft !== undefined && s.soft < 0.05) out.push([`The sound "${s.name}" (${at(s)}) is played at volume ${s.soft}, which nobody hears.`, '1 is as loud as it should be, 0.3 is soft.'])
  }
  return out
}

// ---- things that come late ----
/** What the game puts there in the middle of play, and what had to be made ready only then. A thing that its code does not name comes from a part of the engine, which has to foresee it. */
export function lateThings(found, code) {
  const all = new Map(), text = code.map(([, t]) => t).join('\n'), named = (n) => new RegExp(`['"\`]${safe(n)}['"\`]`).test(text); for (const l of found.flatMap((f) => f.late)) if (l.scene !== 'title' && l.of && named(l.of) && !(all.get(l.name)?.at <= l.at)) all.set(l.name, l)
  const l = [...all.values()].sort((a, b) => a.at - b.at); if (!l.length) return []
  return [[`${l.length === 1 ? 'Something is' : `${l.length} things are`} drawn for the first time in the middle of play, and a player sees ${l.length === 1 ? 'it' : 'them'} a moment late: ${list(l, 4, (x) => `"${x.of}" (${x.name}) at ${Math.round(x.at)} s`)}.`, 'Make it ready while the scene is built: g.prepare(() => { … what makes it … }), or let one of each stand there from the start.']]
}

// ---- in another language ----
/** What stayed as it was while the game was played in another language, with the place in the code where it stands. files: the game's code. */
export function strange(found, files) {
  const plain = (s) => s.replace(/<[^>]*>/g, ' ').replace(/\*|\[\w+\]|:\w+:/g, '').replace(/\s+/g, ' ').trim(), pieces = files.flatMap((f) => stringsIn(fs.readFileSync(f, 'utf8')).map((x) => ({ s: plain(x.s), f, at: x.at })).filter((x) => /\p{L}{2}/u.test(x.s)))
  const all = [...new Map(found.flatMap((f) => f.strange ?? []).map((x) => [x.text, x])).values()].map((x) => ({ ...x, hit: pieces.filter((p) => p.s.includes(x.text) || p.s.length > 2 && x.text.includes(p.s)).sort((a, b) => Math.min(b.s.length, x.text.length) - Math.min(a.s.length, x.text.length))[0] })), out = [], cut = (s) => s.length > 50 ? s.slice(0, 48) + ' …' : s
  const mine = all.filter((x) => x.hit), loose = all.filter((x) => !x.hit); if (mine.length) out.push([`${mine.length === 1 ? 'One text has' : `${mine.length} texts have`} no t, and would stay as ${mine.length === 1 ? 'it is' : 'they are'} in every language: ${list(mine, 12, (x) => `${at([x.hit.f, x.hit.at])} "${cut(x.text)}"`)}.`, 'Put them behind a t, also within your own HTML: `<b>${t`Score`}</b>`. What belongs to no language, such as a code or the name of a machine, stands in an element with translate="no".'])
  if (loose.length) out.push([`${list(loose, 6, (x) => `"${cut(x.text)}"`)} ${loose.length === 1 ? 'is' : 'are'} on the screen and in no text of the code${loose.length === 1 ? ': it is' : ': they are'} put together, or made of an id.`, 'Give what they stand for a label: { id: \'timeLimit\', label: t`Time limit` }, and write whole sentences behind one t. Names of people and places that stay as they are go into brief: { names: [\'Vex\'] }.'])
  return out
}

// ---- drawing that plays ----
/** What g.frame changes of a world that several machines play together. What parts of the engine do there is not told here: the tests of the engine watch over it. */
export function drawing(found, b) {
  const DOES = { pos: 'moves', vel: 'pushes', quat: 'turns' }, all = new Map(); for (const x of found.flatMap((f) => f.drawn ?? [])) { const at = whence(b, x.stack); if (at) all.set(`${at} ${x.what}`, { ...x, at }) } if (!all.size) return []
  const l = [...all.values()], dice = l.some((x) => x.what === 'dice'), things = l.some((x) => x.what !== 'dice')
  return [[`${list(l, 3, (x) => `${x.at} ${x.what === 'dice' ? 'rolls the dice of the game' : `${DOES[x.what]} "${x.who}"`}`)} in g.frame(). Every machine draws at moments of its own, so this pulls apart the worlds of those who play together.`, [things && 'Do it in g.update(() => …), which runs on the same steps everywhere; or, if it is only for the eye, move or turn the picture of the thing: e.object.', dice && 'Take Math.random() for what is only drawn.'].filter(Boolean).join(' ')]]
}

// ---- goals ----
export const goals = (found) => [...new Map(found.flatMap((f) => f.goals).map((g) => [g.text, g])).values()].slice(0, 2).map((g) => [`The goal "${g.text}" names "${g.who}", which is ${g.far} m away and not on the screen, and nothing shows the way.`, `${g.of ? `g.hud.goal(text, { of: '${g.of}' })` : 'Give it a tag, and g.hud.goal(text, { of: tag })'} puts a sign over it and an arrow at the edge of the screen.`])

// ---- one press, two deeds ----
const KEYS = { mouse0: 'the left mouse button', mouse1: 'the middle mouse button', mouse2: 'the right mouse button', ShiftLeft: 'Shift', wheelup: 'the wheel up', wheeldown: 'the wheel down' }, PADS = { l3: 'a click of the left stick', r3: 'a click of the right stick', select: 'Select', up: 'up of the direction pad', down: 'down of the direction pad', left: 'left of the direction pad', right: 'right of the direction pad' }
/** Two actions on one key or button to which somebody listens at the same moment. Those on foot and at the wheel may share one, and so may what is used and whatever else that button does. */
export function doubles(found) {
  const l = [...new Map(found.flatMap((f) => f.twice ?? []).map((x) => [`${x.a} ${x.b}`, x])).values()]; if (!l.length) return []
  const on = (x) => [...x.keys.map((k) => KEYS[k] ?? k.replace(/^(Key|Digit|Arrow)/, '')), ...x.pads.map((p) => `${PADS[p] ?? p.toUpperCase()} on a controller`)].join(' and '), { a, b, free, keys, pads } = l[0], own = [keys.length && free.keys && `key: '${free.keys.replace('Key', '')}'`, pads.length && free.pads && `pad: '${free.pads}'`].filter(Boolean).join(', ')
  return [[`One press does two things: ${list(l, 4, (x) => `"${x.a}" and "${x.b}" are both on ${on(x)}`)}.`, `${own ? `Give one of the two a place of its own in controls, ${b}: { ${own} } is free` : `Say ${b}: true in controls, and it gets whatever is free`}. If only one of them is meant at a time, ask for each only then: if (driving) … g.input.pressed('${a}') … else … g.input.pressed('${b}').`]]
}

// ---- what is there and does nothing ----
/** Actions that parts of the engine read, but only where something of this kind is in the game. */
const NEEDS = { attack: /\bfight\b|\barm\(|\bgun\b|strike|weapon/, heavy: /\bfight\b/, block: /\bfight\b/, lock: /\bfight\b/, fire: /\barm\(|\bgun\b|\barms\b|shoot/, aim: /\barm\(|\bgun\b|\barms\b/, reload: /\barm\(|\bgun\b/, light: /\btorch\b/, interact: /\buse\(|\bgun\b|device|\bdoor|paper|pickup|\benter\b|hide\(/ }
let whole; const engine = () => whole ??= fs.readdirSync(path.join(ROOT, 'engine'), { recursive: true }).filter((f) => f.endsWith('.ts') && !f.startsWith('generated')).map((f) => fs.readFileSync(path.join(ROOT, 'engine', f), 'utf8')).join('\n')
let events; /** Every word that the engine could send as an event. */ const sent = () => events ??= new Set([...engine().matchAll(/['"`](\w+)['"`]/g)].map((m) => m[1]))
/** Actions, choices, numbers and listeners that nothing reads or sends. Said only where neither a run nor the code knows a use, and only of what the game itself has written down: kits bring actions and choices of their own. */
export function idleThings(found, code, config = {}) {
  const text = code.map(([, t]) => t).join('\n'), out = [], says = (n) => new RegExp(`\\b${safe(n)}\\b`).test(text), every = (k) => found.length ? found[0][k].filter((x) => says(x.split('.').at(-1)) && found.every((f) => f[k].includes(x))) : [], quoted = (n) => (text.match(new RegExp(`['"\`[]${safe(n)}['"\`\\]]`, 'g')) ?? []).length, read = (n) => new RegExp(`(?:\\.|['"\`])${safe(n)}\\b`).test(text), own = Array.isArray(config.controls) ? 1 : 0
  const known = Object.keys(NEEDS), acts = every('actions').filter((a) => quoted(a) <= own && (NEEDS[a] ? !NEEDS[a].test(text) : !sent().has(a) || !new RegExp(`(?:pressed|down|held|value|has|first)\\([^)]*'${safe(a)}'`).test(engine())))
  if (acts.length) out.push([`Nothing listens to the action${acts.length > 1 ? 's' : ''} ${list(acts, 5, (a) => `"${a}"`)}, but ${acts.length > 1 ? 'they have' : 'it has'} a key, a touch button and a card in How to play.`, `Use ${acts.length > 1 ? 'them' : 'it'}: if (g.input.pressed('${acts[0]}')) …${known.includes(acts[0]) && acts[0] !== 'interact' ? ', or give the hero what it is for (fight: true, hero.arm(…))' : ''}. Or take ${acts.length > 1 ? 'them' : 'it'} out of controls.`])
  // Levels and modes come as params, options do not: whoever takes one from there gets the default for ever.
  for (const k of every('options')) if (!read(k)) out.push([`The choice "${k}" in menu.options changes nothing: nobody asks for g.option('${k}').`, new RegExp(`\\(\\s*\\w+\\s*,\\s*\\{[^}]*\\b${safe(k)}\\b`).test(text) ? `A scene does not get options, only level, mode and params: write const ${k} = g.option('${k}') instead of play(g, { ${k} }).` : `Read it where it matters: if (g.option('${k}') === …). Or leave it out.`])
  for (const k of (found[0]?.picks ?? []).filter(says)) if (!read(k) && !/\bdata\s*\[/.test(text)) out.push([`What players choose as "${k}" in menu.picks changes nothing: nobody reads player.data.${k}.`, `Use it in play: g.character(g.player.data.${k}, …).`])
  const dead = every('numbers').filter((n) => (text.match(new RegExp(`\\b${safe(n.split('.').at(-1))}\\b`, 'g')) ?? []).length < 2); if (dead.length) out.push([`Nobody reads ${list(dead, 5, (n) => `"${n}"`)} of tune(): ${dead.length > 1 ? 'their sliders do' : 'its slider does'} nothing.`, `Read T.${dead[0]} where the number is needed, or take it out.`])
  // An event that neither the engine nor the game sends, though something of the engine is asked to tell of it. Names that are put together while the game runs are left alone.
  if (!/\bemit\(\s*(?!['"`][\w:-]+['"`]\s*[,)])/.test(text)) for (const m of new Map([...text.matchAll(/\.on\(\s*(['"`])([\w:-]+)\1/g)].map((m) => [m[2], m])).values()) { const n = m[2]; if (!found.some((f) => f.ears.includes(n)) || sent().has(n) || new RegExp(`emit\\(\\s*['"\`]${safe(n)}['"\`]`).test(text) || quoted(n) > (text.match(new RegExp(`\\.on\\(\\s*['"\`]${safe(n)}['"\`]`, 'g')) ?? []).length) continue; out.push([`${place(code, new RegExp(`\\.on\\(\\s*['"\`]${safe(n)}['"\`]`))} listens to "${n}", which nobody sends.`, `Send it with g.emit('${n}', …) where it happens, or listen to an event of the engine: ./geco docs EntityEvent.`]) }
  return out
}

// ---- the next visit ----
/** What a game writes into its save and will not find there again. A page that is opened for the first time, as those of the tools are, never notices. */
export const unkept = (found) => { const l = [...new Map(found.flatMap((f) => f.lost ?? []).map((x) => [x.at, x])).values()].slice(0, 3); return l.length ? [[`${list(l, 3, (x) => `${x.at} holds ${x.what}`)}, which cannot be kept: when somebody comes back it is empty, and what the game asks it for fails.`, `Keep texts, numbers, lists and plain objects: ${l[0].at} = [...seen], and in play: const seen = new Set(${l[0].at} ?? []).`]] : [] }

// ---- memory ----
/** Rounds of a game one after the other, and what was there when each began. Gives what __gecoRound counts, with the megabytes of the page's own memory. */
export async function playRounds(s, scene, params, many = 6) {
  const cdp = await line(s.page), out = []
  for (let i = 0; i < many; i++) {
    const r = await s.pilot(`async (t) => { window.__round = await window.__gecoRound(${JSON.stringify(scene)}, ${JSON.stringify(params)}, ${i}) }`, { limit: 60 }); if (r.error) return { ...r, out }
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {}); const { usedSize } = await cdp.send('Runtime.getHeapUsage').catch(() => ({ usedSize: 0 })); out.push({ ...await s.page.evaluate(() => window.__round), heap: usedSize / 1e6 })
  } return { out }
}
/** Does it grow with every one of the last four rounds? Then it will not stop. */
const climbs = (l, least = 1) => l.length > 4 && l.slice(-5).every((v, i, a) => !i || v - a[i - 1] >= least)
/** What every round leaves behind. b: the build, to tell where in the game's code a listener comes from. */
export function grows(rounds, b) {
  const out = [], row = (f) => rounds.map((r) => f(r) ?? 0), say = (l) => l.map((v) => Math.round(v * 10) / 10).join(', ')
  // Listeners: where they were given, in the game's own code.
  const where = (stack) => whence(b, stack)
  const ears = new Map(); for (const e of rounds.at(-1)?.ears ?? []) { const at = where(e.stack); if (at) ears.set(`${e.what} (${at})`, e) } const count = (k) => row((r) => r.ears.filter((e) => `${e.what} (${where(e.stack)})` === k).length), more = [...ears.keys()].filter((k) => climbs(count(k)))
  if (more.length) out.push([`Every round adds ${list(more, 3)}, and none is taken away: in the tenth round each key counts ten times.`, 'Add it once, outside play, or take it away when the scene ends: g.onEnd(() => removeEventListener(…)).'])
  const kinds = Object.keys(rounds.at(-1)?.page ?? {}).filter((k) => climbs(row((r) => r.page[k]))); if (kinds.length) out.push([`Every round leaves ${list(kinds, 3)} behind on the page (${say(row((r) => r.page[kinds[0]]))} in ${rounds.length} rounds).`, 'Put it on the display with g.hud.html(…), which ends with the scene, or take it away in g.onEnd(() => el.remove()).'])
  const cards = ['shapes', 'pictures'].filter((k) => climbs(row((r) => r[k]))); if (cards.length) out.push([`The graphics card keeps more with every round: ${cards.map((k) => `${k} ${say(row((r) => r[k]))}`).join('; ')}.`, 'Make models, geometries and pictures that every round needs once, outside play, or call dispose() in g.onEnd(() => …).'])
  // The first rounds fill what is kept for good, each with less than the one before; what piles up does not slow down.
  const heap = row((r) => r.heap); if (!more.length && !kinds.length && climbs(heap, 1.5) && heap.at(-1) - heap.at(-3) > 0.6 * (heap.at(-3) - heap.at(-5))) out.push([`The game keeps more memory with every round: ${heap.map((v) => v.toFixed(0)).join(', ')} MB.`, 'Something outside play holds on to the old round: a list that is never emptied, a listener that knows the old hero. Empty it in g.onEnd(() => …).'])
  return out
}
