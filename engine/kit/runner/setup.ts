// What a game says of its run, and what the kit makes of it: every option takes the place of one thing that happens by itself.
import { closest, fail, suggest } from '../../core/errors'
import type { Tint } from '../../core/math'
import type { CameraOptions } from '../../render/camera'
import type { Figure } from '../figure'
import type { Entity } from '../../core/entity'
import type { RunnerView } from './eye'
import type { Plan } from './lay'
import type { Need } from './patterns'
import { newManner } from './rules'
import type { RunnerGame, RunnerState } from './run'
import { fitOf } from './fit'
import { CALLS, THINGS, type Ground, type RunnerModel, type RunnerPiece, type ThingKind } from './stretch'
import { STYLES, type RunnerBeside, type RunnerStyleOptions, type RunnerStyleName, type RunnerThingsOptions } from './styles'
import type { Bends } from './way'

export interface RunnerPieceOptions {
  /** Lays it out: (p) => { p.low(20, 'left'); p.wall(48, ['left', 'right']); p.coins(12, 'right') }. Places are metres from its beginning. */
  build: (p: RunnerPiece) => void
  /** Metres. Default: as long as what lies on it. */
  long?: number
  /** Comes only after so many metres. Default 0. */
  from?: number
  /** And only up to there. A piece begins where the one before it ends, so leave a hundred metres or more between the two, or say at. */
  to?: number
  /** How often it comes, compared with the others. Default 1. */
  weight?: number
  /** Comes only once. */
  once?: boolean
  /** Comes once, and begins exactly at this metre of the run. What the way would have there makes room for it. */
  at?: number
}
export interface RunnerGiftOptions {
  /** Seconds it lasts. Left out: what take does is all of it. */
  seconds?: number
  /** Runs for whoever takes it: (who, run) => { … }. */
  take?: (who: any, run: RunnerGame) => void
  /** Runs when its time is over. */
  end?: (who: any, run: RunnerGame) => void
  /** Its picture on the display, and over it on the way. */
  icon?: string
  /** What it is called. Default its name. */
  label?: string
  /** What lies on the way. Default a bubble with its icon. */
  model?: RunnerModel
  color?: Tint
}
export interface RunnerChaserOptions {
  /** Who it is: a kind of creature, a person or model of the library, one of your own. */
  model: Figure
  /** Metres high, for creatures and people. */
  tall?: number
  /** Metres it keeps behind when it is near. Default 2.6. */
  gap?: number
  /** Metres over the ground, for what flies. */
  y?: number
  /** What it does while it comes: a move or clip. Default it runs. */
  move?: string
}
export interface RunnerGoalOptions {
  /** What is to be done: 'Jump over 20 hurdles'. {n} stands for the number. */
  text: string
  /** Which event of whoever runs counts: 'jump' 'duck' 'coin' 'praise' 'wallrun' 'grind' 'gift' 'lane', or 'metres'. */
  on: string
  /** How many of them. */
  n: number
  /** Within one run. Default false: they add up over several. */
  once?: boolean
  /** Counts only if this is true: (x) => x === 'close'. */
  if?: (x: any) => boolean
}
export interface RunnerOptions {
  /** What the way is and what stands beside it: 'city' (default) 'rooftops' 'temple' 'river' 'space' 'snow' or a landscape of g.world: 'meadow' 'forest' 'canyon' 'desert' 'jungle' …; or one of these with changes: { like: 'forest', road: 'planks' }. */
  style?: RunnerStyleName | RunnerStyleOptions
  /** Lanes side by side. Default 3. */
  lanes?: number
  /** Steers to any place instead of from lane to lane. A number: metres from edge to edge. Default as the style is: on snow and water, true. */
  free?: boolean | number
  /** Flies, over so many rows of three lanes. true: 3. */
  flies?: boolean | number
  /** Metres to a finish. Default none: it goes on for ever. */
  long?: number
  /** Quarter turns that have to be pressed in time: true, or how often instead of a piece, 0 to 1. Only where walls stand beside the way: city, temple, rooftops. */
  corners?: boolean | number
  /** Metres a second: [at first, at last]. Default [9, 20]. One number keeps it. */
  speed?: number | [number, number]
  /** Stretches of way of your own by name: { market(p) { p.low(20, 'left') }, bridge: { long: 60, from: 400, build(p) { … } } }. */
  pieces?: Record<string, RunnerPieceOptions | ((p: RunnerPiece) => void)>
  /** How much of the way the kit lays out by itself between your pieces, 0 to 1. Default 0 with pieces of your own. */
  patterns?: number
  /** Leaves out some of what the kit lays by itself: ['gap', 'mover']. */
  without?: RunnerThingName[]
  /** The same number gives the same way. Default another one each time. */
  seed?: number | string
  /** Who comes after whoever stumbles: a kind of creature, a model, or { model, tall, gap }. false: nobody, and there are three hearts instead. Default as the style is. */
  chaser?: Figure | RunnerChaserOptions | false
  /** So many stumbles instead of a chaser. */
  hearts?: number
  /** What carries them: 'skis' 'tray' 'board' 'raft' 'skates', a model of your own, or false for their feet. Default as the style is. */
  ride?: RunnerRide | RunnerModel | false
  /** What is picked up: a model of your own in the place of a coin, half a metre large. false: nothing. */
  coins?: RunnerModel | false
  /** Which gifts lie on the way: ['magnet', 'shield', 'boots', 'double', 'wings'], and 'heart' in a run with hearts, or those and your own: { feather: { seconds: 6, take(who) { … } } }. false: none. */
  gifts?: readonly string[] | Record<string, RunnerGiftOptions | boolean> | false
  /** Three small goals at a time that raise the multiplier. false: none; or your own. */
  goals?: false | RunnerGoalOptions[]
  /** How it is seen: 'behind' (default), 'side', 'top', or { mode, distance, fov }. false leaves the camera alone. */
  camera?: RunnerView | (Omit<CameraOptions, 'mode'> & { mode?: RunnerView }) | false
  /** Several people at this screen: each has a part of it. Default false: all run in one picture, and whoever falls behind catches up. */
  split?: boolean
  /** Metres, coins and multiplier on the display. Default true. */
  hud?: boolean
  /** Goes on where it ended, once, for so many coins. Default 100; false: never. */
  again?: number | false
  /** The best run as a see-through runner where the way is the same, else a ribbon at the best distance. Default true. */
  ghost?: boolean
  /** A look round the hero while he sets out. Default true. */
  opening?: boolean
  /** Runs in place of the panel at the end: (run) => { … }. */
  end?: (run: RunnerGame) => void
}
export type RunnerThingName = 'low' | 'high' | 'wall' | 'deck' | 'ramp' | 'rail' | 'gap' | 'side' | 'mover' | 'roller'
export type RunnerRide = 'skis' | 'tray' | 'board' | 'raft' | 'skates'
export const RIDES: readonly RunnerRide[] = ['skis', 'tray', 'board', 'raft', 'skates']
const OWN: Record<RunnerThingName, Need> = { low: 'low', high: 'high', wall: 'wall', deck: 'deck', ramp: 'ramp', rail: 'rail', gap: 'gap', side: 'side', mover: 'comes', roller: 'rolls' }

/** All that a run goes by, with nothing left open. */
export interface RunnerSetup {
  ground: Ground; bends: Bends; speed: [number, number]; long: number; clear: number; has: ReadonlySet<Need>; plans: Plan[]; phrases: number; corners: number; seed: number | string
  style: RunnerStyleOptions; chaser?: RunnerChaserOptions; hearts: number; ride?: RunnerRide | RunnerModel; wings: boolean; /** One verb is enough: a tap does it. */ tap: boolean; /** All in one picture. */ together: boolean
  view: RunnerView | null; camera: CameraOptions; options: RunnerOptions
  /** Nobody runs any more, since so many seconds. True once the run is over for good. */ ends(run: RunnerGame, last: RunnerState, since: number): boolean
  /** Somebody has stopped it: what is seen and heard of it goes. */ stops(): void
}
const STYLE = (o: RunnerOptions): RunnerStyleOptions => {
  const s = o.style ?? 'city', own = typeof s === 'object' ? s : undefined, like = own ? own.like ?? 'city' : s as string, base = STYLES[like as RunnerStyleName]; if (!base) fail(`g.runner: there is no style "${like}".`, `${suggest(String(like), Object.keys(STYLES))} Or your own: style: { like: 'forest', road: 'planks' }.`)
  if (!own) return base; const l = own.beside === undefined ? [] : [own.beside].flat() as (RunnerBeside | false | RunnerModel)[], kit = (x: unknown): x is RunnerBeside | false => x === false || (AROUND as readonly unknown[]).includes(x), around = l.find(kit)
  return { ...base, ...own, beside: around ?? base.beside, stands: l.filter((x): x is RunnerModel => !kit(x)), things: { ...base.things, ...own.things } }
}
/** Metres without anything at the beginning. */ const CLEAR = 26
/** What may stand beside a way by itself. */ const AROUND: readonly RunnerBeside[] = ['land', 'street', 'roofs', 'ruins', 'river', 'stars']
/** Makes of the options what the rules go by. */
export function setup(o: RunnerOptions, seed: number | string, view: RunnerView | null, { knows, box }: Pick<Ground, 'knows' | 'box'>): Omit<RunnerSetup, 'ends' | 'stops' | 'together'> {
  const style = STYLE(o), flies = o.flies ?? style.flies ?? false, wings = !!flies, free = o.free ?? (o.lanes === undefined ? style.free ?? false : false), side = view === 'side', ride = o.ride === false ? undefined : o.ride ?? (wings ? undefined : style.ride), num = (n: unknown, what: string, a: number, b: number) => { if (typeof n !== 'number' || !(n >= a && n <= b)) fail(`g.runner: ${what} is ${JSON.stringify(n)}.`, `Give a number from ${a} to ${b}.`); return n as number }
  const lanes = free ? 0 : num(o.lanes ?? (side ? 1 : 3), 'lanes', 1, 7), edge = typeof free === 'number' ? num(free, 'free', 2, 40) / 2 : 4.6, rows = wings ? num(flies === true ? 3 : flies, 'flies', 2, 6) : 0, water = style.water && !wings
  for (const [k, l] of Object.entries(style.things ?? {})) for (const m of [l].flat()) knows(m, `g.runner style.things.${k}`); for (const m of style.stands ?? []) try { knows(m, 'g.runner style.beside') } catch (e) { if (closest(String(m), AROUND).length) fail(`g.runner style.beside: there is nothing called "${m}".`, suggest(String(m), AROUND)); throw e } knows(o.coins, 'g.runner coins'); if (typeof ride !== 'string' || !(RIDES as readonly string[]).includes(ride)) knows(ride, 'g.runner ride')
  if (o.corners && (free || side)) fail('g.runner: corners need lanes, seen from behind.', 'Leave out free and camera, or leave out corners.')
  if (o.corners && style.road !== undefined && typeof style.road !== 'string') fail('g.runner: a way that is laid out of a model of yours has no corners.', "Leave out corners, or take a painted one: road: 'planks'.")
  if (o.corners && !style.walled) fail(`g.runner: in this style nothing stands beside the way, so there are no corners.`, `Take style: ${Object.keys(STYLES).filter((k) => STYLES[k as RunnerStyleName].walled).map((k) => `'${k}'`).join(', ')}.`)
  const speed: [number, number] = o.speed === undefined ? style.speed ?? [9, 20] : typeof o.speed === 'number' ? [o.speed, o.speed] : [o.speed[0], o.speed[1]]; for (const v of speed) num(v, 'speed', 2, 60)
  const has = new Set<Need>(style.has ?? (wings ? ['low', 'high', 'wall', 'comes'] : water ? ['wall', 'comes'] : ['low', 'high', 'wall', 'gap', 'deck', 'rail', 'side', 'comes', 'rolls', 'ramp'])); for (const w of o.without ?? []) { if (!OWN[w]) fail(`g.runner: without knows nothing called "${w}".`, suggest(w, Object.keys(OWN))); has.delete(OWN[w]) } if (side || free) for (const w of ['side', 'deck', 'rail'] as const) if (!(side && w !== 'side')) has.delete(w)
  const m = newManner({ lanes, rows, edge, jumps: !wings && !water, ducks: !wings && !water, floor: wings ? 1.1 : 1 }), plans: Plan[] = []
  for (const [name, p] of Object.entries(o.pieces ?? {})) { const q = typeof p === 'function' ? { build: p } : p; if (typeof q?.build !== 'function') fail(`g.runner: the piece "${name}" has no build.`, `${name}: { long: 60, build(p) { p.low(20, 'left') } }, or just ${name}(p) { … }.`); plans.push({ name, build: q.build, long: q.long ?? 0, from: q.from ?? 0, to: q.to ?? Infinity, weight: q.at === undefined ? q.weight ?? 1 : 0, once: q.once, at: q.at }); if (q.at !== undefined && !(q.at >= CLEAR)) fail(`g.runner: the piece "${name}" is to begin at ${q.at} m.`, `The first ${CLEAR} m are empty, so that everybody can set out: give at: ${CLEAR} or more.`) }
  const chaser = o.chaser === false || o.hearts !== undefined && o.chaser === undefined ? undefined : o.chaser === undefined ? style.chaser : typeof o.chaser === 'object' && 'model' in o.chaser && !(o.chaser as { isObject3D?: boolean }).isObject3D ? o.chaser as RunnerChaserOptions : { model: o.chaser as Figure }
  const hearts = chaser ? 0 : Math.round(num(o.hearts ?? 3, 'hearts', 1, 20)), gifts = giftsOf(o, wings, hearts > 1)
  const phrases = plans.some((p) => p.weight > 0) || plans.length && o.patterns !== undefined ? num(o.patterns ?? 0, 'patterns', 0, 1) : 1, verbs = +m.jumps + +m.ducks + (lanes > 1 || free ? 2 : 0), corners = o.corners === true ? 0.3 : o.corners ? num(o.corners, 'corners', 0, 1) : 0, cam = typeof o.camera === 'object' ? o.camera : {}
  // What makes sense for whoever runs here; and what the style has for each kind of thing, one of several by the dice.
  const looks = (kind: ThingKind, dice: number) => { const l = style.things?.[CALLS[kind] as keyof RunnerThingsOptions]; return Array.isArray(l) ? l[Math.floor(dice * l.length) % l.length] : l }, own = [style.things?.deck ?? []].flat().map(box).find((b) => b), deck = own ? fitOf('deck', own, { span: 1.96, lanes: 1, lane: 1.96, usual: 10, under: 0, hop: 1, side: 0 }).h : THINGS.deck.h
  const can = new Set<ThingKind>(wings ? ['low', 'high', 'wall', 'comes'] : water ? ['wall', 'comes'] : ['low', 'high', 'wall', 'gap', 'deck', 'ramp', 'rail', 'side', 'comes', 'rolls']), why = wings ? 'who flies has nothing to run on or to fall into' : 'on the water nobody jumps or ducks'
  return { ground: { m, free: !lanes, open: side, v0: speed[0], gifts, knows, box, looks, can, why, style: typeof o.style === 'string' ? o.style : (o.style as RunnerStyleOptions | undefined)?.like ?? 'city', turns: !!o.corners, deck, under: 1.07, hop: 1, rolls: 0.9, told: new Set() }, bends: { radius: corners || side ? 0 : style.bends?.radius ?? 130, down: style.bends?.down ?? 0, waves: style.bends?.waves ?? 0.6, home: 620, round: side ? undefined : style.bends?.round, seed: typeof seed === 'number' ? seed % 9973 : [...String(seed)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) }, speed, long: o.long === undefined ? 0 : num(o.long, 'long', 60, 100000), clear: CLEAR, has, plans, phrases, corners, seed, style, chaser, hearts, ride, wings, tap: verbs === 1, view, camera: { ...cam, mode: undefined }, options: o }
}
export const GIFTS = ['magnet', 'shield', 'boots', 'double', 'wings', 'heart'] as const
/** The gifts there may be: names of ours, and those of the game. */
function giftsOf(o: RunnerOptions, wings: boolean, hearts: boolean): string[] {
  const { gifts } = o; if (gifts === false) return []; if (gifts === undefined) return GIFTS.filter((k) => !(o.coins === false && (k === 'magnet' || k === 'double')) && !(wings && (k === 'boots' || k === 'wings')) && (k !== 'heart' || hearts))
  const known = GIFTS as readonly string[], l = Array.isArray(gifts) ? gifts as string[] : Object.entries(gifts).filter(([, v]) => v !== false).map(([k]) => k); for (const n of l) if (!known.includes(n) && (Array.isArray(gifts) || typeof (gifts as Record<string, unknown>)[n] !== 'object')) fail(`g.runner: there is no gift "${n}".`, `${suggest(n, known)} Your own: gifts: { ${n}: { seconds: 6, take(who) { … } } }.`); return [...l]
}
