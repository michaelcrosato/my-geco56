// The table game({ hub: { … } }): what 52in1 shows of a game, in which ways it is played there, and what a round is in each. Short forms are written out and mistakes
// told. Nothing in here knows a page, a picture or a running game, so that the tools can read the table while a game is built.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { ChallengeInfo, ChallengeKind } from '../../kit/challenge/table'
import { check, fail, suggest } from '../../core/errors'
import { byWeight, resolveActions, type Action, type PadButton } from '../../input/actions'

export type HubGenre = 'Action' | 'Adventure' | 'Fighting' | 'Flight' | 'Horror' | 'Kids & Learning' | 'Life Sim' | 'Platformer' | 'Puzzle' | 'Racing' | 'RPG' | 'Shooter' | 'Simulation' | 'Sports' | 'Stealth' | 'Strategy' | 'Graphics' | 'Tech Demo'
const GENRES: HubGenre[] = ['Action', 'Adventure', 'Fighting', 'Flight', 'Horror', 'Kids & Learning', 'Life Sim', 'Platformer', 'Puzzle', 'Racing', 'RPG', 'Shooter', 'Simulation', 'Sports', 'Stealth', 'Strategy', 'Graphics', 'Tech Demo']
/** Genres of what is not a game. */
const SHOWN: HubGenre[] = ['Graphics', 'Tech Demo']
const TAGS = ['2.5d', '2d', '3d', 'action-rpg', 'arcade', 'boss fights', 'co-op', 'combat', 'comedy', 'cozy', 'crime', 'demolition', 'dungeon crawler', 'educational', 'exploration', 'fantasy', 'first-person', 'gamepad', 'isometric', 'loot', 'low-poly', 'military', 'music', 'open world', 'party', 'physics', 'pixel art', 'procedural', 'race', 'rail-shooter', 'retro', 'sandbox', 'sci-fi', 'side-scrolling', 'space', 'stealth', 'story', 'third-person', 'top-down', 'touch', 'turn-based', 'tycoon', 'vehicles', 'versus', 'vr']
export type HubMode = 'parallel' | 'ghost' | 'shared-world' | 'moments'
export type HubHow = 'co-op' | 'versus' | 'other'
type Local = 'same-screen' | 'split-screen' | 'hot-seat'
const ONLINE = ['parallel', 'ghost', 'shared-world', 'moments'], LOCAL = ['same-screen', 'split-screen', 'hot-seat'], HOWS = ['co-op', 'versus', 'other']
/** One way to play together: where, how, and for how many. */
export type HubPlay = HubMode | Local | `${HubMode | Local} ${string}`

export interface HubRoundOptions {
  /** How to win it, in 60 letters at most: 'Cross the line first'. The card before the round shows it. */
  goal?: string
  /** The controls on that card, 80 letters at most, keys first: 'WASD to steer; Space to hop'. Default: the first of hub.controls. */
  howto?: string
  /** How many minutes a round usually takes. The hub calls time after one and a half times as long; without it, after 15. */
  minutes?: number
  /** Scene to play. Default 'play'. */
  scene?: string
  /** What the scene gets. A level or mode of the menu, and values for menu.options and menu.picks, count as if chosen there. In place of a value a list: one of them, another each round, and the same for everybody in it. */
  params?: Record<string, unknown>
  /** 'reach' (default): whoever gets to g.win() first is ahead, and those who do not are ranked by score. 'most': the highest score is ahead, whenever the game ends. 'hold': whoever lasts longest. */
  kind?: ChallengeKind
  /** Gives the round a clock of so many seconds, with a display of its own. Default: none, the hub calls time. */
  seconds?: number
  /** What counts of somebody, higher is better: (g, p) => g.state.coins. Default: how far they are in a race, wins of a match, player.score or g.state.score. */
  score?: (g: Game, p: Player) => number
  /** What the score counts, in a word or two: 'coins'. */
  label?: string
  /** Sets the round up once the scene stands, before anybody sees it. */
  start?: (g: Game) => unknown
}
export interface HubOptions extends HubRoundOptions {
  /** 'Game' (default), 'Tech demo' or 'Tool'. Only games are played together. */
  type?: 'Game' | 'Tech demo' | 'Tool'
  /** The shelf it stands on: 'Racing', 'Puzzle', 'Sports'. */
  genre: HubGenre
  /** Tags of 52in1 that fit: 'arcade, vehicles'. 3d, touch, gamepad, race, co-op and versus come by themselves; with ! in front one stays out: '!touch'. */
  tags?: string
  /** One or two plain sentences, 200 letters at most. Default: page.about. */
  about?: string
  /** Colour of the game as #rrggbb. Default: page.color, or that of its loading screen. */
  color?: string
  /** Its sign: a library icon, an <svg> or a picture. Default: page.icon. */
  icon?: string
  /** All controls, keys first, 160 letters at most: 'WASD or left stick to steer; Space or Cross to hop'. Default: written from controls in game(). */
  controls?: string
  /** How to win a round, in 60 letters at most. */
  goal: string
  /** Every way it is played by several: 'parallel' (each alone, the scores count), 'ghost 2-4' (the same, and one sees the others), 'shared-world versus 2-4' or 'shared-world co-op 2' (one world for all), and at one machine 'split-screen versus 2', 'same-screen co-op 2-4', 'hot-seat versus 2'. Default: ['parallel']. Challenges come by themselves. [] for none. */
  play?: HubPlay[]
  /** What is different in one of the ways: { versus: { scene: 'arena', goal: 'Last one standing' } }. The names are parallel, ghost, co-op, versus and other. */
  rounds?: { parallel?: HubRoundOptions; ghost?: HubRoundOptions; 'co-op'?: HubRoundOptions; versus?: HubRoundOptions; other?: HubRoundOptions }
  /** The work it is based on: 'Mario Kart 64'. Leave it out for a game of your own. */
  source?: string
  /** The series of that work, if it has another name. */
  series?: string
  /** The model that wrote the game, by the name its maker gives it: 'Claude Opus 5.5'. */
  model?: string
  /** How hard it thought: 'low', 'medium', 'high', 'xhigh', 'max' or 'ultra'. */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'ultra'
  /** The tool that ran the model: 'Claude Code'. */
  harness?: string
}
/** One way to play together, read. word is what its own texts are kept under. */
export interface HubWay { where: HubMode | Local; how?: HubHow; seats: [least: number, most: number]; online: boolean; word: string }

/** What the table needs to know of the rest of game({ … }). */
export interface About { title: string; tagline?: string; players?: number | { min?: number; max?: number; bots?: boolean }; controls?: Record<string, unknown> | string[] | false; page?: { about?: string; color?: string; icon?: string }; scenes: string[]; challenges: ChallengeInfo[]; /** What of a DualSense it uses, for the tools. */ uses?: string[] }
export interface HubTable { o: HubOptions; ways: HubWay[]; online: HubWay[]; /** Played in sessions. */ session: boolean; tags: string[]; /** What is allowed and surely not meant, for whoever builds the game. */ notes: string[] }

const span = ([a, b]: [number, number]) => a === b ? `${a}` : `${a}-${b}`, named = (w: HubWay) => `${w.where}${w.how ? ` ${w.how}` : ''} ${span(w.seats)}`
/** In a round everybody is alone at their device: what two have to do together is played at home. */
const alone = (c: ChallengeInfo) => c.players < 2
const list = (s = '') => s.split(',').map((x) => x.trim()).filter(Boolean)
const short = (text: string | undefined, most: number, what: string, fix: string) => { if ((text?.length ?? 0) > most) fail(`hub: ${what} has ${text!.length} letters: '${text}'.`, `At most ${most}. ${fix}`) }

/** Reads one way: 'shared-world versus 2-4'. */
function wayOf(entry: string, a: About): HubWay {
  const at = `hub.play: '${entry}'`, m = /^(\S+)(?:\s+(co-op|versus|other))?(?:\s+(\d+)(?:\s*[-–]\s*(\d+))?)?$/.exec(String(entry).trim()), where = m?.[1] as HubWay['where'], how = m?.[2] as HubHow | undefined, race = where === 'parallel' || where === 'ghost' || where === 'moments'
  if (!m || !ONLINE.includes(where) && !LOCAL.includes(where)) { const w = String(entry).trim().split(/\s+/); if (HOWS.includes(w[0])) fail(`${at} does not say where they play.`, `One world for all online: 'shared-world ${entry}'. At one machine: 'split-screen ${entry}' or 'same-screen ${entry}'.`); fail(`${at} is no way to play.`, `${suggest(w[0], [...ONLINE, ...LOCAL])} Say where, how and for how many: 'shared-world versus 2-4'.`) }
  if (race && how) fail(`${at}: in ${where} everybody plays for themselves.`, `Leave '${how}' out: '${where}${m![3] ? ` ${m![3]}${m![4] ? `-${m![4]}` : ''}` : ''}'.`)
  if (!race && !how) fail(`${at} does not say how they play.`, `Add co-op, versus or other: '${where} versus 2-4'.`)
  const online = ONLINE.includes(where), P = a.players, most = typeof P === 'number' ? P : P?.max ?? 1, top = online ? 4 : 8, low = m![3] ? +m![3] : where === 'parallel' || where === 'moments' ? 1 : 2, high = m![4] ? +m![4] : m![3] ? low : race ? 4 : Math.min(top, Math.max(2, most))
  if (low < 1 || high < low || high > top || !online && high < 2 || where === 'ghost' && high < 2) fail(`${at} is for ${span([low, high])} players.`, online ? 'A session has one to four players: 2-4.' : 'At one machine two to eight can play: 2-4.')
  if (!race && high > most) fail(`${at} is for ${high} players, but the game has places for ${most}.`, `Say so in game(): players: { max: ${high} }, and give every one of g.players a character.`)
  return { where, how, seats: [low, high], online, word: how && online ? how : where }
}
/** Reads the table, and stops at what cannot work. */
export function hubOf(o: HubOptions, a: About): HubTable {
  check(o, 'HubOptions', 'game({ hub })'); const kind = o.type ?? 'Game', game = kind === 'Game'
  if (game === SHOWN.includes(o.genre)) fail(`hub.genre is '${o.genre}'.`, game ? `For a game one of: ${GENRES.filter((g) => !SHOWN.includes(g)).join(', ')}.` : `For a tech demo or a tool one of: ${SHOWN.join(', ')}.`)
  const notes: string[] = [], ways: HubWay[] = []; for (const e of o.play ?? (game ? ['parallel'] : [])) { const w = wayOf(e, a); if (ways.some((x) => x.where === w.where && x.how === w.how)) fail(`hub.play names '${w.where}${w.how ? ` ${w.how}` : ''}' twice.`, `Once, for all it can be: '${named(w)}'.`); ways.push(w) }
  // Little games of their own come by themselves; the hub deals moments three at a time, and wants five to choose from. One longer challenge will do as well: then a few moments simply stay at home.
  const dares = a.challenges.filter(alone), moments = dares.filter((c) => c.size === 'moment').length, longer = dares.length - moments
  if (ways.some((w) => w.where === 'moments') && !dares.length) fail("hub.play names 'moments', but the game has no challenges.", 'Add them, and leave the entry out: it comes by itself. ./geco docs challenges')
  if (game && (moments >= 5 || longer) && !ways.some((w) => w.where === 'moments')) ways.push({ where: 'moments', seats: [1, 4], online: true, word: 'moments' })
  if (game && moments && moments < 5 && !longer) notes.push(`52in1 deals moments only from games with at least five, and this one has ${moments}.\n  Fix: Add ${5 - moments} more challenges of 3 to 15 seconds, each with something else to do.`)
  const online = ways.filter((w) => w.online); if (!game && online.length) fail(`hub.play is ${JSON.stringify(o.play)}, but hub.type is '${kind}'.`, 'Only games are played in sessions: leave play out, or type.')
  for (const [k, r] of [['', o], ...Object.entries(o.rounds ?? {})] as [string, HubRoundOptions][]) {
    const at = k ? `rounds.${k}` : ''; if (k && !online.some((w) => w.word === k)) fail(`hub.rounds has '${k}', but hub.play has no such way.`, `Ways: ${online.map((w) => `'${named(w)}'`).join(', ') || 'none'}.`); if (k) check(r, 'HubRoundOptions', `game({ hub }).${at}`)
    short(r.goal, 60, `${at && at + '.'}goal`, 'It is read at a glance: how one wins.'); short(r.howto, 80, `${at && at + '.'}howto`, 'The keys that matter first.')
    if (r.scene && !a.scenes.includes(r.scene)) fail(`hub: ${at && at + '.'}scene is '${r.scene}', which does not exist.`, suggest(r.scene, a.scenes)); if (r.seconds !== undefined && !(r.seconds >= 5 && r.seconds <= 900)) fail(`hub: ${at && at + '.'}seconds is ${r.seconds}.`, 'A round lasts 5 seconds to 15 minutes.'); if (r.minutes !== undefined && !(r.minutes > 0 && r.minutes <= 15)) fail(`hub: ${at && at + '.'}minutes is ${r.minutes}.`, 'How long a round usually takes, up to 15.')
    if ((r.label?.length ?? 0) > 24) fail(`hub: ${at && at + '.'}label has ${r.label!.length} letters: '${r.label}'.`, "At most 24, best one word: 'coins'.")
  }
  short(o.controls, 160, 'controls', 'Leave out what one finds by trying, or leave controls out: they are written from controls in game().')
  if (o.color !== undefined && !/^#[0-9a-f]{6}$/i.test(o.color)) fail(`hub.color is '${o.color}'.`, 'Write it as #rrggbb, for example #1f6f8b.')
  if (o.model && /^[a-z0-9.]+(-[a-z0-9.]+)+$/.test(o.model)) fail(`hub.model is '${o.model}', which is a name for programs.`, "The name its maker gives it: 'Claude Opus 5.5'.")
  const said = list(o.tags), off = said.filter((t) => t[0] === '!').map((t) => t.slice(1)), own = said.filter((t) => t[0] !== '!'), has = (how: string) => ways.some((w) => w.how === how)
  for (const t of [...own, ...off]) if (!TAGS.includes(t)) fail(`hub.tags: 52in1 has no tag '${t}'.`, `${suggest(t, TAGS)} All of them: ${TAGS.join(', ')}.`);
  const follow = [!own.some((t) => /^2/.test(t)) && '3d', a.controls !== false && 'touch', a.controls !== false && 'gamepad', ways.some((w) => w.where === 'ghost') && 'race', has('co-op') && 'co-op', has('versus') && 'versus'].filter((t): t is string => !!t)
  for (const t of ['race', 'co-op', 'versus']) if (own.includes(t) && !follow.includes(t)) fail(`hub.tags says '${t}', but hub.play has no such way.`, t === 'race' ? "Add 'ghost', or leave the tag out." : `Add for example 'split-screen ${t} 2', or leave the tag out: it comes by itself.`)
  return { o, ways, online, session: online.length > 0, notes, tags: [...new Set([...own, ...follow])].filter((t) => !off.includes(t)) }
}

// ---- the round ----
/** What a round is in one way: what the table says of all, and of this one. */
export function roundOf(t: HubTable, word: string): HubRoundOptions & { word: string } { const { goal, howto, minutes, scene, params, kind, seconds, score, label, start } = t.o, own = t.o.rounds?.[word as 'versus'] ?? {}; return { goal, howto, minutes, scene, params, kind, seconds, score, label, start, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)), word } }
/** One value from every list among the params, drawn with a number from 0 to 1 each. */
export const drawn = (params: Record<string, unknown> = {}, dice: () => number) => Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) && v.length ? v[Math.min(v.length - 1, Math.floor(dice() * v.length))] : v]))

// ---- the controls in words ----
/** Buttons as 52in1 draws them: those of a PlayStation. */
const PADS: Partial<Record<PadButton, string>> = { a: 'Cross', b: 'Circle', x: 'Square', y: 'Triangle', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', l3: 'L3', r3: 'R3', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', select: 'Create' }
const KEYS: Record<string, string> = { mouse0: 'Click', mouse1: 'Mouse wheel', mouse2: 'Right click', wheelup: 'Mouse wheel', wheeldown: 'Mouse wheel', ShiftLeft: 'Shift', ShiftRight: 'Right shift', ControlLeft: 'Ctrl', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }
/** What one does with a button whose label is a thing. */
const DOES: Record<string, string> = { heavy: 'hit hard', light: 'switch the light', item: 'use the item', special: 'use the special', journal: 'open the journal', map: 'open the map', inventory: 'open the bag', view: 'change the view', camera: 'change the view', lookback: 'look back', honk: 'honk', grenade: 'throw a grenade', bomb: 'throw a bomb', up: 'go up', down: 'go down', next: 'choose the next', prev: 'choose the last', hint: 'get a hint', confirm: 'choose', cancel: 'go back', taunt: 'taunt', nitro: 'boost', boost: 'boost', inspect: 'look at it' }
/** What a game gives to controls, as a table, and the buttons that come of it. */
function actionsOf(wanted: About['controls'] = {}): { controls: Record<string, unknown>; acts: Action[] } {
  const controls: Record<string, unknown> = Array.isArray(wanted) ? Object.fromEntries(wanted.map((n) => [n, true])) : wanted || {}
  try { return { controls, acts: resolveActions(controls, { move: controls.move !== false, pointer: !!controls.pointer }) } } catch { return { controls, acts: [] } /* the game itself will say what is wrong with them */ }
}
/** Pedals and guns make the triggers of a DualSense push back by themselves (input/pads.ts). */
const pushes = (a: About) => actionsOf(a.controls).acts.some((x) => /^(gas|brake|aim|fire|shoot)$/.test(x.name) && x.pads.some((b) => b === 'lt' || b === 'rt'))
/** The controls of a game in one line, keys first: 'WASD or left stick to move; Space or Cross to jump'. several: it is also played by more than one at one machine. */
export function controlsOf(wanted: About['controls'] = {}, most = 160, several = false): string {
  if (!wanted) return ''; const { controls, acts } = actionsOf(wanted)
  const key = (a: Action) => a.keys.map((k) => KEYS[k] ?? k.replace(/^(Key|Digit)/, ''))[0], pad = (a: Action) => a.pads.map((b) => PADS[b]).find(Boolean), drives = acts.some((a) => a.name === 'gas')
  const said = [controls.move === false ? controls.pointer ? 'Mouse or touch to point' : '' : drives ? 'WASD, or left stick and R2, to drive' : 'WASD or left stick to move', several && controls.move !== false ? `arrows to ${drives ? 'drive' : 'move'} for a second player at the keyboard` : '', ...byWeight(acts).filter((a) => !drives || a.name !== 'gas' && a.name !== 'brake').map((a) => `${[key(a), pad(a)].filter(Boolean).join(' or ')} to ${DOES[a.name] ?? a.label.toLowerCase()}`)].filter(Boolean)
  let out = ''; for (const s of said) { const next = out ? `${out}; ${s}` : s; if (next.length <= most) out = next } return out
}

// ---- the head ----
/** Where 52in1 ends the name in a title. */
const ENDS = /\s*[—–]\s*|\s+[·•|]\s+|\s*:\s+|\s+[-‒]\s+|\s+\/\s+/
/** Every tag of a game, in the order they are read. missing: what a finished game must still say. */
export function headOf(t: HubTable, a: About): { title: string; tags: [name: string, value: string | string[]][]; missing: string[] } {
  const { o, ways, online } = t, { title: name, tagline = '' } = a, about = o.about ?? a.page?.about ?? '', most = typeof a.players === 'number' ? a.players : a.players?.max ?? 1, least = typeof a.players === 'object' ? a.players.min ?? 1 : 1, controls = o.controls ?? controlsOf(a.controls, 160, ways.some((w) => !w.online))
  short(name, 40, 'the title of the game', 'Say the rest in tagline.'); short(tagline, 60, 'the tagline', 'One line under the name.'); short(about, 200, 'about', 'One or two plain sentences.')
  const missing = [!about && "about: one or two plain sentences on what one does in it", !o.model && "model: the model that wrote the game, by the name its maker gives it, such as 'Claude Opus 5.5'"].filter((x): x is string => !!x), out: [string, string | string[]][] = []
  if (about) out.push(['description', about]); if (o.color) out.push(['theme-color', o.color]); if (ENDS.test(name) || ENDS.test(tagline)) out.push(['hub:name', name], ...(tagline ? [['hub:tagline', tagline] as [string, string]] : []))
  out.push(['hub:catalogue', '1'], ['hub:type', o.type ?? 'Game'], ['hub:genre', o.genre], ['hub:tags', t.tags.join(', ')], ['hub:controls', controls]); for (const k of ['model', 'effort', 'harness', 'source', 'series'] as const) if (o[k]) out.push([`hub:${k}`, o[k]!]); if (a.uses?.length && t.tags.includes('gamepad')) out.push(['hub:dualsense', [...new Set([...a.uses, ...(pushes(a) ? ['adaptive triggers'] : [])])].join(', ')])
  out.push(['hub:play-start', '1'])
  out.push(['hub:session', t.session ? '1' : '0']); const together = ways.filter((w) => w.where !== 'parallel' && w.where !== 'moments')
  if (together.length) out.push(['hub:players', span([Math.min(least, ...together.map((w) => w.seats[0])), Math.max(...together.map((w) => w.seats[1]))])]); if (ways.length) out.push(['hub:multiplayer', ways.map(named).join(', ')])
  if (most > 1 && !ways.some((w) => !w.online)) t.notes.push(`The title offers the game to ${most} players at one machine, but hub.play does not say how they play there.\n  Fix: Name it, so that people find it: play: [${[...(o.play ?? ['parallel']), 'split-screen versus 2'].map((x) => `'${x}'`).join(', ')}]. Same-screen and hot-seat are the others.`)
  if (!t.session) return { title: tagline ? `${name} — ${tagline}` : name, tags: out, missing }
  const card = (r: HubRoundOptions) => ({ goal: r.goal!, howto: r.howto ?? cut(o.controls ?? controlsOf(a.controls, 80), 80), minutes: r.minutes ?? (r.seconds ? Math.max(0.5, Math.round(r.seconds / 30) / 2) : undefined) }), main = card(o)
  out.push(['hub:session-players', span([Math.min(...online.map((w) => w.seats[0])), Math.max(...online.map((w) => w.seats[1]))])], ['hub:session-mode', online[0].where], ['hub:session-goal', main.goal], ['hub:session-howto', main.howto]); if (main.minutes) out.push(['hub:session-minutes', `${main.minutes}`])
  for (const { word } of online) if (o.rounds?.[word as 'versus']) { const c = card(roundOf(t, word)); for (const k of ['goal', 'howto', 'minutes'] as const) if (c[k] !== undefined && c[k] !== main[k]) out.push([`hub:session-${k}-${word}`, `${c[k]}`]) }
  if (online.some((w) => w.where === 'moments')) for (const size of ['moment', 'short', 'medium', 'long'] as const) { const all = a.challenges.filter((c) => c.size === size && alone(c)); if (all.length) out.push([`hub:${size}`, all.map((c) => `${c.id} ${c.verb} ${size === 'moment' ? `${c.seconds} ` : ''}${c.goal.replace(/[*]|\[(\w+)\]/g, '$1')}`)]) }
  return { title: tagline ? `${name} — ${tagline}` : name, tags: out, missing }
}
/** As many whole entries of a list of controls as fit. */
function cut(text: string, most: number) { let out = ''; for (const s of text.split(';').map((x) => x.trim()).filter(Boolean)) { const next = out ? `${out}; ${s}` : s; if (next.length > most) break; out = next } return out }
/** What the page asks for as it opens: every way online, and for how many. */
export const askOf = (t: HubTable) => ({ mode: [...new Set(t.online.map((w) => w.where))], seats: [Math.min(...t.online.map((w) => w.seats[0])), Math.max(...t.online.map((w) => w.seats[1]))] })
