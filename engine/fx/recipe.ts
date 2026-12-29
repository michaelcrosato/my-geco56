// What an effect is made of, and how a description becomes rows in the particle table.
import { Color } from 'three'
import { check, fail, suggest } from '../core/errors'
import { clamp, toColor, type Tint } from '../core/math'
import { LAYER, SPRITES, type SpriteName } from './atlas'
import type { BitName } from './bits'
import type { DecalName } from './decals'
import { PH, Turn, type Visual } from './particles'
import { LANDS, LOOKS } from './swarm'

/** A value over a particle's life: one number, evenly spaced numbers [start, …, end], or [[when 0..1, value], …]. */
export type FxCurve = number | number[] | [number, number][]
/** One number, or [lowest, highest] for a random one in between. */
export type FxRange = number | [number, number]

/** One layer of an effect: a kind of particle, how many, how they start and how they change. */
export interface FxLayerOptions {
  /** Its picture. Clouds: puff ball wisp flame. Light: glow dot spark glint flare rays pillar bolt. Force: burst ring wave slash arc cut swirl. Things: drop splash bubble flake shard star heart plus note skull zed arrow bang what rune hex square. 'orb' and 'cage' are balls of energy. Or a library flipbook. */
  sprite?: SpriteName | 'orb' | 'cage' | (string & {})
  /** Small solid pieces instead of a picture: rock splinter metal glass ice gem coin leaf petal feather paper shell bone. */
  mesh?: BitName
  /** Small bits by the hundred or the thousand, moved by the graphics card: they bounce off, lie on or burst on whatever is seen. Kinds, each with a way of its own: spark drop rain dust shard snow leaf petal paper, or any sprite. Weak devices show a tenth of them, a little larger. */
  swarm?: SwarmName | SpriteName | (string & {})
  /** A mark on the ground instead: scorch crack splat ring wave blob … (docs: fx). */
  decal?: DecalName
  /** A beam instead, h metres long, coming down the effect's direction. size is its width. */
  beam?: 'lightning' | 'laser' | 'flow'
  /** A ribbon behind the effect while it moves, size wide and life seconds long: for projectiles. */
  tail?: 'glow' | 'smoke' | 'wind' | 'solid'
  /** How many at once. */
  count?: number
  /** How many per second, for as long as the effect runs. */
  rate?: number
  /** Seconds to wait first. */
  delay?: FxRange
  /** Seconds each one lives. Default 1. */
  life?: FxRange
  /** Metres across, over its life. [start, end] changes fast at first, then slowly. */
  size?: FxCurve
  /** How different their sizes are, 0..1. Default 0.3. */
  vary?: number
  /** Colour, or a list of colours over its life. */
  color?: Tint | Tint[]
  /** Each particle takes one of these colours instead. */
  colors?: Tint[]
  /** Keeps its own colours when the effect is given another colour. */
  keep?: boolean
  /** How solid it is, 0..1, over its life. By default it fades at the end. */
  alpha?: FxCurve
  /** Light of its own, over its life. Without it, clouds and drops are lit by the world. Above 1 it blooms. */
  power?: FxCurve
  /** Takes its brightness from the scene, 0..1. Default 1 without power, 0 with it. Give 1 to white things that are not light, such as rings on water. */
  lit?: number
  /** Colour of the hot middle. */
  core?: Tint
  /** Fire glowing inside a cloud, over its life: 1 is all fire, 0.4 glows in the cracks, 0 is smoke. */
  heat?: FxCurve
  /** Colour of the coolest fire, with heat. */
  deep?: Tint
  /** 0 covers what is behind it, 1 only adds light. */
  add?: number
  /** Eats its shape away, over its life, 0..1. */
  wear?: FxCurve
  /** Where they start: in a ball, on its shell, on a disc or ring around the direction, along a line, in a box, or on the body it follows. */
  shape?: 'ball' | 'shell' | 'disc' | 'ring' | 'line' | 'box' | 'body'
  /** Radius of that shape in metres. Default 0, a point. */
  r?: number
  /** Metres above the effect's place that they start; for 'line' and 'box' how tall it is. */
  h?: number
  /** Metres per second at the start. */
  speed?: FxRange
  /** Which way: 'out' from the middle, 'dir' along the effect's direction, 'up', 'in' towards the middle (arriving at the end of its life), 'flat' outwards along the ground, 'any'. */
  go?: 'out' | 'dir' | 'up' | 'in' | 'flat' | 'any'
  /** Width of the cone around that way, in radians. */
  spread?: number
  /** Extra speed upwards. */
  lift?: FxRange
  /** Metres per second squared downwards. Below 0 it rises. */
  gravity?: number
  /** How quickly the air slows it: 1 a little, 5 a lot. */
  drag?: number
  /** How much the wind carries it, 0..1. Needs drag. */
  wind?: number
  /** Swirling air: metres per second squared. */
  swirl?: number
  /** Meets the ground and keeps this much of its speed, 0..1. A swarm jumps off walls and people as well. */
  bounce?: number
  /** Circles around the effect's middle, in radians per second. */
  orbit?: number
  /** Spaces a ring evenly instead of at random. */
  even?: boolean
  /** 'face' the camera, 'along' its motion, 'flat' across the effect's direction, 'level' with its top towards the direction, 'up'right. */
  turn?: 'face' | 'along' | 'flat' | 'level' | 'up'
  /** With 'along': seconds of motion it is stretched over. */
  stretch?: number
  /** Height compared with width. */
  tall?: number
  /** Angle it starts at, in radians. Default any. */
  rot?: FxRange
  /** Radians per second. */
  spin?: FxRange
  /** How much it moves along with the thing it follows, 0..1. */
  stick?: number
  /** With the effect's 'to': how strongly it is drawn there. Default 8. */
  home?: number
  /** Fades where it meets solid things, as a part of its size. 0 for a hard cut. */
  soft?: number
  /** How ragged its edge is, 0..1. */
  rough?: number
  /** How much its picture ripples, 0..1. */
  warp?: number
  /** Shapes run upwards through it, as in flames. */
  drift?: number
  /** Hard cartoon edges: 1 always, -1 never. Default: when the look is a cartoon one. */
  crisp?: number
  /** Metres it is drawn closer to the camera than it is. Below 0: so far behind the body it happens to. */
  near?: number
  /** Everything fades for an eye that comes close, the larger the sooner. This says from how many metres on, instead of near. */
  away?: number
  /** For drops and splashes: 1 is clear as water, 0 thick as paint. */
  clear?: number
  /** What it leaves behind while it flies: another layer, with a rate. */
  trail?: FxLayerOptions | FxLayerOptions[]
  /** What it bursts into when its life ends: another layer or several, with a count. */
  end?: FxLayerOptions | FxLayerOptions[]
  /** What appears where it meets the ground, in its place: another layer, often a decal. For a swarm a word: 'lie' stays there, 'ring' splashes like rain, 'stain' sticks, also to walls, 'gone'. */
  land?: FxLayerOptions | FxLayerOptions[] | 'lie' | 'ring' | 'stain' | 'gone'
}
/** A short light. */
export interface FxLightOptions {
  color?: Tint
  /** 1 is a room lamp, 6 an explosion. */
  power?: number
  range?: number
  /** Seconds it takes to die away. Lasting effects keep it on. */
  seconds?: number
  /** Metres above the effect. */
  h?: number
}
/** A whole effect: its layers and what goes with them. */
export interface FxRecipeOptions {
  /** The layers, drawn together. */
  layers: FxLayerOptions[]
  /** Layers to use instead under the cartoon looks (toon, candy, clay, retro, blueprint). */
  toon?: FxLayerOptions[]
  /** Its main colour. Giving g.fx another colour turns every colour by the same amount. */
  color?: Tint
  /** Runs until it is stopped. */
  loop?: boolean
  /** Metres that its middle sits above the place it is given, as with a portal on the ground. */
  h?: number
  /** The way it goes when it is not told. Default up: [0, 1, 0]. */
  dir?: [number, number, number]
  /** Seconds that rates run for when it does not loop. Default 0.5. */
  seconds?: number
  /** A flash of light, or a steady one for lasting effects. */
  light?: FxLightOptions | false
  /** Shakes the camera, 0..1, less from far away. */
  shake?: number | false
  /** Bends the picture behind it in a growing ring: radius in metres. */
  bend?: number
  /** Sound to play. */
  sfx?: string | false
  /** Where it sits when it is given an entity instead of a place. Default 'middle'. */
  where?: 'feet' | 'middle' | 'head'
  /** What rises from the surface in its stead where it is thrown into shallow water, and how many times as big: ['splash', 0.5] for dust. */
  wet?: [string, number]
  /** Moves along with the entity it was given. */
  follow?: boolean
  /** The air is already full of it when it starts, as with falling leaves. */
  warm?: boolean
  /** For fires: metres high. From so far away that its sparks are lost, one bright flame stands for it, which shrinks more slowly than other things do and so is seen across a valley. */
  far?: number
  /** One line about it, for the docs. */
  about?: string
}

/** A layer made ready. */
export interface Layer {
  o: FxLayerOptions; rows: number[]; turn: Turn; level: boolean; count: number; rate: number; delay: [number, number]; life: [number, number]; vary: number; speed: [number, number]; lift: [number, number]; rot: [number, number]; spin: [number, number]; r: number; h: number
  /** Largest size over its life, for bounces and fading. */ big: number; /** The graphics card moves it: see swarm.ts. */ swarm: boolean; colors: Color[]; sizes: Float32Array; alphas: Float32Array; powers: Float32Array; trail?: Layer[]; end?: Layer[]; land?: Layer[]
}

const N = 16
/** Spreads a curve over 16 steps. */
export function samples(c: FxCurve | undefined, fallback: FxCurve, where: string, ease = false): Float32Array {
  const v = c ?? fallback, out = new Float32Array(N), bad = (x: any) => typeof x !== 'number' || Number.isNaN(x)
  if (typeof v === 'number') return bad(v) ? fail(`${where} is NaN.`, 'A calculation before this went wrong.') : out.fill(v)
  const keys: [number, number][] = Array.isArray(v[0]) ? v as [number, number][] : (v as number[]).map((x, i) => [v.length > 1 ? i / (v.length - 1) : 0, x])
  if (!keys.length || keys.some((k) => bad(k[0]) || bad(k[1]))) fail(`${where}: ${JSON.stringify(v)} is not a curve.`, 'Use one number, [start, …, end], or [[0, start], [0.2, value], [1, end]].')
  for (let i = 0; i < N; i++) {
    let t = i / (N - 1); if (ease && keys.length === 2) t = 1 - (1 - t) ** 2.4
    let j = 0; while (j < keys.length - 1 && keys[j + 1][0] < t) j++
    const a = keys[j], b = keys[Math.min(j + 1, keys.length - 1)]; out[i] = b[0] <= a[0] ? b[1] : a[1] + (b[1] - a[1]) * clamp((t - a[0]) / (b[0] - a[0]))
  }
  return out
}
export const range = (v: FxRange | undefined, d: FxRange): [number, number] => { const x = v ?? d; return typeof x === 'number' ? [x, x] : [x[0], x[1]] }

const hsl = { h: 0, s: 0, l: 0 }, SRGB = 'srgb' as const
/** Brighter hues lie towards yellow, cyan and pink: +1 or -1 says which way that is. */
const brighter = (h: number) => (h * 6 % 2) < 1 ? 1 : -1
/** Turns a colour the way that takes one main colour to another. Hot colours stay hotter, dark ones darker. */
export function recolor(c: Color, from: Color, to: Color, glows: boolean): Color {
  const a = { ...from.getHSL(hsl, SRGB) }, b = { ...to.getHSL(hsl, SRGB) }, k = { ...c.getHSL(hsl, SRGB) }
  if (k.s < 0.08 && !glows) { return c.clone().setHSL(b.h, Math.min(k.s, b.s) + b.s * 0.25, clamp(k.l * clamp((b.l + 0.15) / (a.l + 0.15), 0.35, 1.6)), SRGB) }
  let dh = k.h - a.h; dh -= Math.round(dh); if (a.s < 0.08) dh = 0
  const h = b.s < 0.05 ? b.h : (b.h + clamp(dh * brighter(a.h) * brighter(b.h), -0.12, 0.12) + 1) % 1, s = clamp(k.s * clamp(b.s / Math.max(a.s, 0.05), 0, 1.6)), l = glows ? clamp(k.l * clamp((b.l + 0.4) / (a.l + 0.4), 0.75, 1.25)) : clamp(k.l * clamp((b.l + 0.05) / (a.l + 0.05), 0.15, 2.4))
  return new Color().setHSL(h, s, l, SRGB)
}
/** From how many metres on something that wide fades for an eye that comes close, before it fills the picture: the larger the sooner, 3 at the most. */
export const nearly = (wide: number) => Math.min(3, 0.2 + wide * 1.15)
const light = (c: Color, k: number) => c.clone().lerp(new Color(1, 1, 1), k)

const FALLEN = ['#c8641e', '#d98a28', '#a8481c', '#8a7a2a', '#e0a83a'], BLOSSOM = ['#ff9cc0', '#ff7fae', '#ffc4d8', '#fff0f5'], PAPERS = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4cc9f0', '#b27bff', '#ff8c42']
interface Kind { look: keyof typeof LOOKS; /** How it is if nobody says otherwise. */ like: FxLayerOptions; /** What the processor shows in its place, where the card cannot: ten times fewer, each so many times as large. */ few: FxLayerOptions; larger: number; /** How thick it is where it touches, in sizes; how it flutters as it falls; how fast the air has to blow to take it up again (0: never). */ thick: number; flutter?: number; stirs?: number }
/** What is thrown about by the thousand. A recipe that names one and says nothing else has to look right. */
const SWARMS = {
  spark: { look: 'streak', thick: 0.5, few: { sprite: 'spark' }, larger: 4.5, like: { life: [0.3, 1.1], speed: [3, 9], gravity: 11, drag: 0.7, bounce: 0.45, size: [0.016, 0.009], stretch: 0.024, power: [[0, 7], [0.5, 4.5], [1, 0.7]], alpha: [[0, 1], [0.8, 1], [1, 0]] } },
  drop: { look: 'drop', thick: 0.5, few: { sprite: 'drop', turn: 'along' }, larger: 3, like: { life: [0.8, 1.6], speed: [2, 5], go: 'up', spread: 0.8, gravity: 14, drag: 0.4, land: 'ring', size: 0.03, vary: 0.6, stretch: 0.018, tall: 1.2, clear: 0.6, alpha: 0.9 } },
  rain: { look: 'rain', thick: 0, few: { sprite: 'spark' }, larger: 4, like: { life: 3, lift: -11, gravity: 22, drag: 2, wind: 1.4, land: 'ring', size: 0.0068, vary: 0.4, stretch: 0.042, tall: 1, power: 1, lit: 1, add: 0, clear: 1, alpha: 0.6 } },
  dust: { look: 'dot', thick: 0.4, few: { sprite: 'dot', power: 1, lit: 1, add: 0 }, larger: 2.6, like: { life: [1.5, 3.5], speed: [1, 4], gravity: 9, drag: 1.4, bounce: 0.25, size: 0.014, vary: 0.6, power: 1, lit: 1, add: 0, alpha: [[0, 1], [0.7, 1], [1, 0]] }, stirs: 5 },
  shard: { look: 'shard', thick: 0.3, few: { mesh: 'rock' }, larger: 2.2, like: { life: [3, 6], speed: [2, 6], gravity: 16, drag: 0.2, bounce: 0.35, size: 0.035, vary: 0.6, spin: [4, 16], alpha: [[0, 1], [0.85, 1], [1, 0]] } },
  snow: { look: 'dot', thick: 0.4, few: { sprite: 'dot', power: 0.95, lit: 1, add: 0.1 }, larger: 1.5, like: { life: [5, 9], speed: [0, 0.3], gravity: 2.4, drag: 2, wind: 1, swirl: 2.4, land: 'lie', size: 0.035, vary: 0.5, power: 1.7, lit: 1, add: 0, alpha: [[0, 1], [0.8, 1], [1, 0]] }, stirs: 4 },
  leaf: { look: 'leaf', thick: 0.12, few: { mesh: 'leaf' }, larger: 1.5, like: { life: [8, 14], speed: [0, 0.6], gravity: 3.4, drag: 2.6, wind: 0.8, swirl: 1.5, land: 'lie', size: 0.13, vary: 0.35, spin: [1.2, 3.4], alpha: [[0, 1], [0.92, 1], [1, 0]] }, flutter: 1, stirs: 2.6 },
  petal: { look: 'petal', thick: 0.12, few: { mesh: 'petal' }, larger: 1.8, like: { life: [7, 12], speed: [0, 0.5], gravity: 2.6, drag: 2.8, wind: 0.9, swirl: 1.8, land: 'lie', size: 0.07, vary: 0.35, spin: [1, 3], alpha: [[0, 1], [0.92, 1], [1, 0]] }, flutter: 1.1, stirs: 2.2 },
  paper: { look: 'paper', thick: 0.1, few: { mesh: 'paper' }, larger: 2.4, like: { life: [5, 9], speed: [4, 10], go: 'dir', spread: 1.1, gravity: 4.4, drag: 2, wind: 0.8, swirl: 1.2, land: 'lie', size: 0.05, vary: 0.35, tall: 1.6, spin: [3, 9], alpha: [[0, 1], [0.9, 1], [1, 0]] }, flutter: 0.8, stirs: 2.4 },
} satisfies Record<string, Kind>
export type SwarmName = keyof typeof SWARMS
/** Colours of those whose recipe names none. A white main colour is one that nobody has chosen. */
const OWN: Partial<Record<SwarmName, FxLayerOptions>> = { spark: { color: ['#ffe9b8', '#ffb23c', '#ff6a14', '#a82a06'] }, drop: { color: '#d8f0ff' }, rain: { color: '#cfe0f0' }, dust: { color: '#b8a58a' }, shard: { color: '#8a8076' }, leaf: { colors: FALLEN }, petal: { colors: BLOSSOM }, paper: { colors: PAPERS } }
const bigger = (c: FxCurve, k: number): FxCurve => typeof c === 'number' ? c * k : c.map((x) => typeof x === 'number' ? x * k : [x[0], x[1] * k]) as FxCurve
/** Writes out what a layer with a swarm leaves unsaid; or turns it into what the processor can show. */
function swarmed(o: FxLayerOptions, main: Color, { card, cartoon }: Bench, where: string): [FxLayerOptions, Kind | undefined] {
  const name = o.swarm as string, kind = (SWARMS as Record<string, Kind>)[name] ?? (Object.hasOwn(SPRITES, name) ? { look: 'picture', thick: 0.5, few: { sprite: name }, larger: 2.5, like: { sprite: name, size: 0.06, drag: 1 } } as Kind : fail(`${where}: there is no swarm of "${name}".`, `${suggest(name, [...Object.keys(SWARMS), ...Object.keys(SPRITES)])} Kinds: ${Object.keys(SWARMS).join(' ')}, or any sprite.`))
  const other = (['sprite', 'mesh', 'decal', 'beam', 'tail'] as const).find((k) => o[k] !== undefined); if (other) fail(`${where} has a swarm and a ${other}.`, `Make two layers of it, or only { swarm: '${name}' }: that is its picture already.`)
  for (const k of ['trail', 'end', 'land'] as const) if (o[k] !== undefined && typeof o[k] !== 'string') fail(`${where}: a swarm leaves nothing behind that others could be made of (${k}).`, k === 'land' ? "Say land: 'lie', 'ring', 'stain' or 'gone', and for marks on the ground add a few: { sprite: 'drop', count: 8, land: { decal: 'splat' } }." : `Put it on a layer of a few beside it: { sprite: 'dot', count: 10, ${k}: { … } }.`)
  const white = main.r + main.g + main.b > 2.99, own = o.color !== undefined || o.colors ? {} : white ? OWN[name as SwarmName] ?? {} : name === 'spark' ? { color: [light(main, 0.6), main, main.clone().multiplyScalar(0.35)] } : {}, all: FxLayerOptions = { ...kind.like, ...own, ...o }
  if (o.bounce !== undefined && o.land === undefined) delete all.land
  // A drawing has few strokes, and bold ones.
  if (card) return [cartoon && (kind.look === 'streak' || kind.look === 'picture') ? { ...all, size: bigger(all.size ?? 0.06, 2), ...(all.count ? { count: Math.ceil(all.count / 3) } : {}), ...(all.rate ? { rate: all.rate / 3 } : {}) } : all, kind]
  const { swarm, land, ...rest } = all, k = kind.larger, solid = !!kind.few.mesh; void swarm
  return [{ ...rest, ...(solid ? { drag: o.drag, gravity: o.gravity, spin: o.spin, bounce: o.bounce, alpha: undefined, turn: undefined, stretch: undefined } : {}), ...kind.few, size: bigger(rest.size ?? 0.06, k), ...(rest.count ? { count: Math.max(1, Math.round(rest.count / 10)) } : {}), ...(rest.rate ? { rate: rest.rate / 10 } : {}), ...(land && !solid ? { bounce: 0 } : {}) }, undefined]
}

/** What the compiler needs to know about the running game. card: the graphics card moves swarms. */
export interface Bench { addRow(v: Visual, motion: ArrayLike<number>): number; flipbook(name: string): BookInfo | undefined; flipbooks(): string[]; cartoon: boolean; card: boolean }
/** Where a library flipbook sits in the atlas, and what kind it is. */
export interface BookInfo { layer: number; layers: number; kind: 0 | 1 | 2; /** Runs through per second, 0 to play once over the particle's life. */ loops: number; tall: number; foot: boolean }

/** Makes a layer ready to use. to is the colour the effect was given, main the recipe's own. */
export function compile(o: FxLayerOptions, main: Color, to: Color | null, bench: Bench, where: string): Layer {
  check(o, 'FxLayerOptions', where); let kind: Kind | undefined; if (o.swarm !== undefined) [o, kind] = swarmed(o, main, bench, where); else if (typeof o.land === 'string') fail(`${where}: only a swarm lands by a word ('${o.land}').`, "Make it one: { swarm: 'drop', count: 200, land: 'ring' }. Or give another layer: land: { decal: 'splat', size: 0.4 }.")
  const round = bench.cartoon && o.sprite === 'puff'; if (round) o = { ...o, sprite: 'ball' }
  const name = o.sprite ?? (kind ? kind.few.sprite ?? 'shard' : o.mesh || o.decal || o.beam || o.tail ? 'dot' : fail(`${where} has neither a sprite, a mesh, a swarm, a decal, a beam nor a tail.`, "Example: { sprite: 'puff', count: 12, size: [0.3, 1.2], speed: 3 }.")), orb = name === 'orb' ? 1 : name === 'cage' ? 2 : 0
  const book = !orb && !(name in SPRITES) ? bench.flipbook(name) : undefined
  if (!orb && !(name in SPRITES) && !book) fail(`${where}: there is no sprite called "${name}".`, `${suggest(name, [...Object.keys(SPRITES), 'orb', 'cage', ...bench.flipbooks()])} Library flipbooks: ./geco find --kind flipbook`)
  const S = SPRITES[(orb ? 'glow' : book ? (book.kind === 1 ? 'flame' : 'puff') : name) as SpriteName], cloudy = !!S.lit && !orb, airy = cloudy && (!!S.solid || name === 'wisp'), glows = o.power !== undefined || !cloudy
  const tint = (c: Tint, hot = glows) => { const x = toColor(c, new Color()); return to && !o.keep ? recolor(x, main, to, hot) : x }
  const lists = o.colors ? o.colors.map((c) => [c]) : [o.color === undefined ? [main] : Array.isArray(o.color) ? o.color : [o.color]]
  const sizes = samples(o.size, 0.5, `${where} size`, true), alphas = samples(o.alpha, o.rate ? [[0, 0], [0.12, 1], [0.6, 1], [1, 0]] : [[0, 1], [0.4, 1], [1, 0]], `${where} alpha`), powers = samples(o.power, cloudy ? 0 : 1.6, `${where} power`), wear = samples(o.wear, 0, `${where} wear`), heat = samples(o.heat, book?.kind === 2 ? 1 : 0, `${where} heat`)
  // Cartoon clouds stay solid and shrink, where real ones thin out.
  if (round) { const top = Math.max(...alphas, 0.01); for (let i = 0; i < N; i++) { const k = Math.min(1, alphas[i] / top * 1.15); sizes[i] *= Math.sqrt(k) * (wear[i] > 0.6 ? 1 - (wear[i] - 0.6) * 1.6 : 1); wear[i] = 0; alphas[i] = k > 0.03 ? Math.max(0.92, top) : 0 } }
  const turn = { face: Turn.face, along: Turn.along, flat: Turn.flat, level: Turn.flat, up: Turn.up }[o.turn ?? (name === 'spark' ? 'along' : book?.foot ? 'up' : 'face')]
  const colors: Color[] = [], rows: number[] = [], widest = Math.max(...sizes), fades = o.away || (orb || o.near || turn === Turn.flat || widest < 0.5 ? 0 : nearly(widest)) // what is drawn nearer than it is, or behind a body, is seen to where it is sent out: see effects.ts
  if (!o.mesh && !o.decal && !o.beam && !o.tail) for (const list of lists) {
    const keys = list.map((c) => tint(c)), color = new Float32Array(N * 4), shape = new Float32Array(N * 4), c = new Color()
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1) * (keys.length - 1), j = Math.min(Math.floor(x), keys.length - 1); c.copy(keys[j]).lerp(keys[Math.min(j + 1, keys.length - 1)], x - j)
      color.set([c.r, c.g, c.b, clamp(alphas[i])], i * 4); shape.set([sizes[i], clamp(wear[i]), powers[i], heat[i]], i * 4)
    }
    const warp = (o.warp ?? (airy && !book ? 0.25 : 0)) * 0.3, box = (!orb && !book && S.box || [-1, -1, 1, 1]).map((x, i) => clamp(x + (i < 2 ? -1 : 1) * (0.02 + warp * 0.6), -1, 1)) // what ripples reaches a little further
    const fire = o.heat !== undefined || book?.kind === 2, wipe = name === 'arc' || name === 'slash', core = o.core !== undefined ? tint(o.core, true) : light(keys[0], 0.55), deep = o.deep !== undefined ? tint(o.deep, true) : keys[0].clone().multiplyScalar(0.5)
    const motion = new Float32Array(PH); motion.set([o.drag ?? 0, o.gravity ?? 0, o.wind ?? (airy ? 0.5 : 0), o.swirl ?? 0, 2.2 / Math.max(0.4, sizes[N - 1] + (o.r ?? 0) * 0.5 + 1), o.land ? 0 : o.bounce ?? (cloudy && turn === Turn.face && S.solid ? -2 : -1), o.stick ?? 0, o.orbit ?? 0, o.home ?? 8, 0, 0, turn === Turn.flat ? 1 : turn === Turn.along ? 0 : 2, 0])
    rows.push(bench.addRow({
      color, shape, layer: book?.layer ?? LAYER[(orb ? 'glow' : name) as SpriteName], layers: book?.layers ?? S.n, frames: book ? book.loops ? Math.max(0.01, book.loops * (range(o.life, 1)[0] + range(o.life, 1)[1]) / 2) : 1 : 0, turn,
      lit: cloudy ? o.lit ?? (glows && !fire ? 0 : 1) : 0, add: o.add ?? (orb ? 0.5 : cloudy && !glows ? 0 : S.add ?? 0.15), depth: o.soft === 0 || (o.soft === undefined && turn === Turn.flat) ? 999 : o.soft ?? (airy ? 0.3 : S.cut > 0.25 ? 0.05 : 0.2), orb,
      cut: S.cut, soft: S.soft, noise: o.rough ?? (airy && !book ? 0.35 : 0), noiseScale: 0.55, driftX: 0, driftY: -(o.drift ?? 0), warp, crisp: o.crisp ?? (S.hazy && !orb ? -1 : 0),
      stretch: o.stretch ?? (turn === Turn.along ? 0.035 : 0), aspect: o.tall ?? book?.tall ?? 1, bias: fades ? -fades : Math.max(0, o.near ?? (turn === Turn.flat ? 0.04 : 0)), wipe: wipe ? 1 : 0,
      core: [core.r, core.g, core.b, kind && !cloudy ? o.lit ? 0 : o.core !== undefined ? 1 : kind.look === 'dot' ? 0.2 : 0.7 : fire ? 3.4 : cloudy && !glows ? 0 : S.icon ? (o.core !== undefined ? 0.5 : 0) : o.core !== undefined ? 1.1 : cloudy ? 0.2 : S.cut > 0.25 ? 0.4 : 0.7], deep: [deep.r, deep.g, deep.b], flip: turn === Turn.face && cloudy ? 1 : 0, anchor: turn === Turn.up ? 0.5 : name === 'flame' && turn === Turn.along ? 0.44 : 0, wet: book ? (book.kind === 2 ? 3 : 0) : S.icon || (bench.cartoon && name === 'burst') ? 2 : cloudy && !airy && name !== 'shard' ? 1 : 0, clear: o.clear ?? 0, shine: cloudy ? 0 : o.lit ?? 0, box,
      swarm: kind && [o.drag ?? 0, o.gravity ?? 0, o.wind ?? 0, o.swirl ?? 0, o.bounce ?? 0, typeof o.land === 'string' ? LANDS[o.land] : o.bounce !== undefined ? LANDS.bounce : LANDS.through, o.stick ?? 0, o.orbit ?? 0, o.home ?? 8, ...range(o.spin, 0), LOOKS[kind.look], kind.thick * Math.max(...sizes), kind.flutter ?? 0, kind.stirs ?? 0, 2.2 / (1 + (o.r ?? 0) * 0.5)],
    }, motion))
  }
  for (const list of lists) for (const c of o.colors ? list : list.slice(0, 1)) colors.push(tint(c))
  const layer: Layer = {
    o, rows, turn, level: o.turn === 'level', count: o.count ?? (o.rate ? 0 : 1), rate: o.rate ?? 0, delay: range(o.delay, 0), life: range(o.life, 1), vary: o.vary ?? 0.3, speed: range(o.speed, 0), lift: range(o.lift, 0), spin: range(o.spin, 0), r: o.r ?? 0, h: o.h ?? 0,
    rot: range(o.rot, turn === Turn.up || turn === Turn.along || o.turn === 'level' ? 0 : [0, 6.2832]), big: Math.max(...sizes), colors, sizes, alphas, powers, swarm: !!kind,
  }
  for (const k of ['trail', 'end', 'land'] as const) if (o[k] && typeof o[k] !== 'string') layer[k] = ([] as FxLayerOptions[]).concat(o[k] as FxLayerOptions).map((x) => compile(x, main, to, bench, `${where} → ${k}`))
  return layer
}
