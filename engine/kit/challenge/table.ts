// The table of challenges, game({ challenges: [ … ] }): every short form is written out, and every mistake told. Nothing in here knows a page, a picture or a
// running game, so that the tools can read the table while a game is built.
import type { Game } from '../../game'
import { check, fail, warn } from '../../core/errors'
import type { Place } from '../../core/math'
import { sourceOf } from '../../ui/lines'

/** What somebody does in a challenge, in one word, and the sign for it. The verbs are those of 52in1, which says them in the player's language. */
export const VERBS = {
  aim: 'crosshair', balance: 'person_simple_tai_chi', block: 'shield', build: 'build', catch: 'net', climb: 'mountain_climbing', collect: 'basket', defeat: 'crossed_swords', defend: 'castle', destroy: 'bomb', dodge: 'dodge', drift: 'drift', escape: 'escape', find: 'magnifying_glass', fly: 'wings',
  hide: 'eye_slash', hit: 'fist', jump: 'jump_across', land: 'parachute', park: 'car', race: 'flag_checkered', reach: 'flag', score: 'star', shoot: 'target', sneak: 'footprints', solve: 'puzzle_piece', steer: 'steering_wheel', stop: 'hand_palm', survive: 'heartbeat', throw: 'throw',
}
export type ChallengeVerb = keyof typeof VERBS
export type ChallengeSize = 'moment' | 'short' | 'medium' | 'long'
export type ChallengeKind = 'reach' | 'hold' | 'most'
/** How long each size may last, and does when nobody says: least, most, usual. */
export const SPANS: Record<ChallengeSize, [least: number, most: number, usual: number]> = { moment: [3, 15, 10], short: [5, 150, 150], medium: [5, 300, 300], long: [5, 600, 600] }
export const SIZES = Object.keys(SPANS) as ChallengeSize[]

export interface ChallengeOptions {
  /** Its name: small letters, digits and hyphens, at most 24. Scripts begin it by this name, its record is kept under it, and all luck in it comes from it: the same for everybody. */
  id: string
  /** What the player does, in one word. It stands large on the picture before the clock starts. */
  verb: ChallengeVerb
  /** What clears it, in 60 letters at most: 'Drift through three corners'. */
  goal: string
  /** 'reach' (default): get it done in time, and it ends that moment. 'hold': keep going until the time is over. 'most': as much as one can, without a finish line. */
  kind?: ChallengeKind
  /** How long it lasts. Default: 10 for a moment, else the most its size allows. */
  seconds?: number
  /** 'moment': 3 to 15 seconds. 'short', 'medium' and 'long': up to 2½, 5 and 10 minutes. Default: the one that seconds fits into, else 'moment'. */
  size?: ChallengeSize
  /** The score that clears it. Default 1; with of, all there are at the start; with to, 100. For 'most': what a good first try makes. 'hold' has none, its seconds are the target. */
  target?: number
  /** What the score counts, in a word or two: 'corners'. */
  label?: string
  /** Sets it up once the scene stands, before anybody sees it: puts things in place, takes away what does not belong to it. */
  start?: (g: Game) => unknown
  /** The score so far, from 0: (g) => g.state.corners. What counts is the most it ever was, also for whoever does not make it. */
  score?: (g: Game) => number
  /** In place of score: counts the things with this tag that are taken, broken or beaten, and marks those that are left. */
  of?: string
  /** In place of score: a tag or a place to get to, which is marked. The score is how much of the way is done, in percent. */
  to?: string | Place
  /** True once it is lost: (g) => gate.hp <= 0. g.lose(), and the death of everybody who plays, lose it by themselves. */
  lost?: (g: Game) => boolean
  /** Where the player begins. Default: where the scene puts them. */
  at?: Place
  /** Which way they look then, in radians. */
  yaw?: number
  /** Scene to play. Default 'play'. */
  scene?: string
  /** What the scene gets. A level or mode of the menu, and values for menu.options and menu.picks, count as if chosen there. */
  params?: Record<string, unknown>
  /** What g.save holds in it, besides the game's own starting values. What the player has collected so far does not count here. */
  save?: Record<string, unknown>
  /** Advice, with the buttons it takes: 'Hold [drift] into the bend'. Below the goal at the start, and again after a miss. */
  tip?: string
  /** Its sign in the list. Default: one for the verb. */
  icon?: string
  /** Library texture, or a picture of the game's own, in place of the sign. */
  image?: string
  /** How many people may play it together at one machine. What all of them do is one score. Default 1. */
  players?: number
  /** Computer players beside them. Default 0. */
  bots?: number
}
/** A challenge with every default written out. */
export interface ChallengeInfo extends ChallengeOptions { kind: ChallengeKind; size: ChallengeSize; seconds: number; /** 0 with of: as many as there are at the start. */ target: number; label: string; icon: string; scene: string; params: Record<string, unknown>; players: number; bots: number; /** A round of the whole game, sent by 52in1: its own g.win and g.lose decide, the score only says how far one got, and there is no number to reach. */ round?: boolean }

/** Shape of a name, as 52in1 takes it. */
const ID = /^[a-z0-9-]{1,24}$/
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24).replace(/^-|-$/g, '') || 'three-corners'
const COUNTS = ['score', 'of', 'to'] as const

/** Reads the table, and stops at an entry that cannot work. */
export function tableOf(list: ChallengeOptions[] = []): ChallengeInfo[] {
  if (!Array.isArray(list)) fail(`game({ challenges }) should be a list, but is ${JSON.stringify(list)}.`, "Example: challenges: [{ id: 'three-coins', verb: 'collect', goal: 'Collect three coins', of: 'coin', target: 3, label: 'coins' }].")
  const seen = new Set<string>(); return list.map((x, i) => { const c = entry(x, `game({ challenges })[${i}]`); if (seen.has(c.id)) fail(`game({ challenges }): two are called '${c.id}'.`, 'Give every one an id of its own: its record is kept under it.'); seen.add(c.id); return c })
}
function entry(o: ChallengeOptions, where: string): ChallengeInfo {
  check(o, 'ChallengeOptions', where); if (!ID.test(o.id)) fail(`${where}: the id is '${o.id}'.`, `Small letters, digits and hyphens, at most 24 of them: id: '${slug(o.id)}'.`)
  const at = `The challenge '${o.id}'`, { kind = 'reach' } = o, size = o.size ?? (o.seconds === undefined ? 'moment' : SIZES.find((s) => o.seconds! <= SPANS[s][1]) ?? 'long'), [least, most, usual] = SPANS[size], seconds = o.seconds ?? usual, how = COUNTS.filter((k) => o[k] !== undefined)
  if (!(Number.isInteger(seconds) && seconds >= least && seconds <= most)) fail(`${at} lasts ${seconds} seconds.`, `${size === 'moment' ? 'A moment' : `A ${size} one`} lasts ${least} to ${most} whole seconds.${o.size && seconds > most && seconds <= 600 ? ' Leave size out: it goes by the seconds.' : ''}`)
  if (sourceOf(o.goal).replace(/[*]|\[\w+\]/g, '').length > 60) warn(`${at}: its goal has ${o.goal.length} letters: '${o.goal}'.`, 'At most 60: it is read at a glance while the clock is about to start. The buttons go into tip.')
  if (how.length > 1) fail(`${at} has ${how.join(' and ')}.`, 'One of them counts: score with a function of yours, of for things with a tag, to for a place.')
  if (kind === 'hold') {
    if (how.length) fail(`${at} is to 'hold', and has ${how[0]}.`, `Its score is the seconds one lasts, by itself. What ends it is lost: (g) => …; for something to count write kind: 'reach'.`)
    if (o.target !== undefined && o.target !== seconds) fail(`${at} is to 'hold', and has target: ${o.target}.`, 'Its target is its seconds: leave target out.')
  }
  const target = kind === 'hold' ? seconds : o.target ?? (how[0] === 'to' ? 100 : how[0] === 'of' && kind === 'reach' ? 0 : kind === 'reach' ? 1 : NaN)
  if (Number.isNaN(target)) fail(`${at} is about the 'most', but has no target.`, 'Say what a good first try makes: target: 40. It is no finish line, only the mark to beat.')
  if (o.target !== undefined && !(o.target > 0 && Number.isFinite(o.target))) fail(`${at} has target: ${o.target}.`, 'The score that clears it, above 0: target: 3.')
  if (!how.length && kind !== 'hold' && (kind === 'most' || target !== 1)) fail(`${at} has target: ${target}, but nothing counts.`, "Say what: score: (g) => g.state.corners, or of: 'coin' for things with that tag.")
  if (!o.label && how.length && how[0] !== 'to' && target !== 1) fail(`${at} does not say what its score counts.`, "In a word or two: label: 'corners'. It stands behind the number, 2 / 3 corners.")
  if (sourceOf(o.label ?? '').length > 24) warn(`${at}: its label has ${o.label!.length} letters: '${o.label}'.`, "At most 24, best one word: 'corners'.")
  const { players = 1, bots = 0 } = o; if (!(Number.isInteger(players) && players >= 1 && players <= 4 && Number.isInteger(bots) && bots >= 0 && players + bots <= 8)) fail(`${at} has players: ${players} and bots: ${bots}.`, 'One to four people, and with computer players eight in all.')
  return { ...o, kind, size, seconds, target, label: o.label ?? '', icon: o.icon ?? VERBS[o.verb], scene: o.scene ?? 'play', params: o.params ?? {}, players, bots }
}
