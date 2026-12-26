// What an effect is made of, and how a description becomes rows in the particle table.
import { Color } from 'three'
import { check, fail, suggest } from '../core/errors'
import { clamp, toColor, type Tint } from '../core/math'
import { LAYER, SPRITES, type SpriteName } from './atlas'
import type { BitName } from './bits'
import type { DecalName } from './decals'
import { PH, Turn, type Visual } from './particles'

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
  /** Meets the ground and keeps this much of its speed, 0..1. */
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
  /** What appears where it meets the ground, in its place: another layer, often a decal. */
  land?: FxLayerOptions | FxLayerOptions[]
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
  /** Largest size over its life, for bounces and fading. */ big: number; colors: Color[]; sizes: Float32Array; alphas: Float32Array; powers: Float32Array; trail?: Layer[]; end?: Layer[]; land?: Layer[]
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

/** What the compiler needs to know about the running game. */
export interface Bench { addRow(v: Visual, motion: ArrayLike<number>): number; flipbook(name: string): BookInfo | undefined; flipbooks(): string[]; cartoon: boolean }
/** Where a library flipbook sits in the atlas, and what kind it is. */
export interface BookInfo { layer: number; layers: number; kind: 0 | 1 | 2; /** Runs through per second, 0 to play once over the particle's life. */ loops: number; tall: number; foot: boolean }

/** Makes a layer ready to use. to is the colour the effect was given, main the recipe's own. */
export function compile(o: FxLayerOptions, main: Color, to: Color | null, bench: Bench, where: string): Layer {
  check(o, 'FxLayerOptions', where); const round = bench.cartoon && o.sprite === 'puff'; if (round) o = { ...o, sprite: 'ball' }
  const name = o.sprite ?? (o.mesh || o.decal || o.beam || o.tail ? 'dot' : fail(`${where} has neither a sprite, a mesh, a decal, a beam nor a tail.`, "Example: { sprite: 'puff', count: 12, size: [0.3, 1.2], speed: 3 }.")), orb = name === 'orb' ? 1 : name === 'cage' ? 2 : 0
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
      core: [core.r, core.g, core.b, fire ? 3.4 : cloudy && !glows ? 0 : S.icon ? (o.core !== undefined ? 0.5 : 0) : o.core !== undefined ? 1.1 : cloudy ? 0.2 : S.cut > 0.25 ? 0.4 : 0.7], deep: [deep.r, deep.g, deep.b], flip: turn === Turn.face && cloudy ? 1 : 0, anchor: turn === Turn.up ? 0.5 : name === 'flame' && turn === Turn.along ? 0.44 : 0, wet: book ? (book.kind === 2 ? 3 : 0) : S.icon || (bench.cartoon && name === 'burst') ? 2 : cloudy && !airy && name !== 'shard' ? 1 : 0, clear: o.clear ?? 0, shine: cloudy ? 0 : o.lit ?? 0, box,
    }, motion))
  }
  for (const list of lists) for (const c of o.colors ? list : list.slice(0, 1)) colors.push(tint(c))
  const layer: Layer = {
    o, rows, turn, level: o.turn === 'level', count: o.count ?? (o.rate ? 0 : 1), rate: o.rate ?? 0, delay: range(o.delay, 0), life: range(o.life, 1), vary: o.vary ?? 0.3, speed: range(o.speed, 0), lift: range(o.lift, 0), spin: range(o.spin, 0), r: o.r ?? 0, h: o.h ?? 0,
    rot: range(o.rot, turn === Turn.up || turn === Turn.along || o.turn === 'level' ? 0 : [0, 6.2832]), big: Math.max(...sizes), colors, sizes, alphas, powers,
  }
  for (const k of ['trail', 'end', 'land'] as const) if (o[k]) layer[k] = ([] as FxLayerOptions[]).concat(o[k]!).map((x) => compile(x, main, to, bench, `${where} → ${k}`))
  return layer
}
