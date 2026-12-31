// What a region does to whatever stands in it: ground, grass, leaves, stone, houses. Each look is a row of numbers, and the shader (wgsl.ts) draws all of them by the same few rules; how its patches are shaped is the kind.
import { Color } from 'three'
import type { Surface } from '../ground'
import type { Soil } from '../prints/kinds'

export type VeilLook = 'ash' | 'snow' | 'frost' | 'burnt' | 'dry' | 'corrupt' | 'grown' | 'night'
/** How a look is drawn: evenly, as powder, crystals, charred crust, cracked earth, veins, moss, or as darkness. */
export const KIND = { plain: 0, powder: 1, crystal: 2, char: 3, cracked: 4, veins: 5, moss: 6, dark: 7 } as const
type Hue = [color: string, much: number]
export interface Look {
  kind: keyof typeof KIND
  /** What lies on top of things, and how much of them it hides; how far it keeps to what faces up: 1 only there, 0 on walls as well. */ cover: Hue; top: number
  /** The colour that everything there leans to. */ dye: Hue
  /** How much of its own colours is left, how bright it is, and how rough it gets. */ sat: number; light: number; rough: number
  /** Light of its edge where it comes and where it goes, and the seconds until half of that is out; what is left of it for ever. */ edge: Hue; gone: Hue; cools: number; rest: number
  /** Grass: its colour, how high it still stands, how much of it, and how white its tips are. */ grass: Hue; tall: number; thick: number; rime: number
  /** Leaves: their colour, and how many are left. */ leaf: Hue; leaves: number
  /** How much of it people take on; how dark it is there; how much of fallen snow goes from what grows there. */ who: number; dark: number; melts: number
  /** What one walks on there, as footsteps and prints know it; how firmly feet hold on hard floors. */ surface?: Surface; /** What prints are left in there. */ soil?: Soil; grip?: number; /** Water under it turns to ice. */ freezes?: boolean
}
const PLAIN: Look = { kind: 'plain', cover: ['#ffffff', 0], top: 1, dye: ['#ffffff', 0], sat: 1, light: 1, rough: 0.9, edge: ['#ffffff', 0], gone: ['#ffffff', 0], cools: 1.2, rest: 0, grass: ['#6a7a4a', 0], tall: 1, thick: 1, rime: 0, leaf: ['#6a7a4a', 0], leaves: 1, who: 0, dark: 0, melts: 1 }
export const LOOKS: Record<VeilLook, Look> = {
  ash: { ...PLAIN, kind: 'powder', cover: ['#8b8783', 0.96], top: 0.8, dye: ['#77726e', 0.35], sat: 0.3, light: 0.72, rough: 0.97, gone: ['#ff8a2a', 3], grass: ['#7d7874', 0.92], tall: 0.5, thick: 0.6, leaf: ['#6b6460', 0.8], leaves: 0.35, who: 0.12, surface: 'sand', soil: 'ash' },
  snow: { ...PLAIN, kind: 'powder', cover: ['#e3ebf5', 1], top: 1, dye: ['#c9d8ea', 0.18], sat: 0.8, light: 1, rough: 0.72, gone: ['#ffb45a', 1.6], grass: ['#dfe8f2', 0.8], tall: 0.42, thick: 0.6, rime: 0.7, leaf: ['#cfdbe8', 0.25], melts: 0, who: 0.1, surface: 'snow', soil: 'snow' },
  frost: { ...PLAIN, kind: 'crystal', cover: ['#dcecf8', 0.85], top: 0.35, dye: ['#a9cbe6', 0.3], sat: 0.55, light: 0.95, rough: 0.42, edge: ['#9fdcff', 1.5], gone: ['#ffb45a', 1.2], cools: 1.6, grass: ['#a9bcc0', 0.6], tall: 0.92, rime: 1, leaf: ['#c4d6e2', 0.6], melts: 0, who: 0.1, grip: 0.45, freezes: true },
  burnt: { ...PLAIN, kind: 'char', cover: ['#171412', 0.95], top: 0.15, dye: ['#2a2320', 0.7], sat: 0.12, light: 0.32, rough: 0.94, edge: ['#ff5a14', 6], cools: 2.6, grass: ['#1d1815', 0.95], tall: 0.22, thick: 0.45, leaf: ['#1c1714', 0.95], leaves: 0, surface: 'dirt' },
  dry: { ...PLAIN, kind: 'cracked', cover: ['#b09468', 0.6], top: 1, dye: ['#c0a26a', 0.4], sat: 0.6, light: 1, rough: 0.95, grass: ['#b79a58', 0.85], tall: 0.8, thick: 0.65, leaf: ['#9a7038', 0.85], leaves: 0.4, surface: 'dirt', soil: 'dust' },
  corrupt: { ...PLAIN, kind: 'veins', cover: ['#231427', 0.92], top: 0.1, dye: ['#4a2458', 0.6], sat: 0.35, light: 0.5, rough: 0.4, edge: ['#d43cff', 3], gone: ['#7dffb0', 2.4], cools: 2.2, rest: 0.4, grass: ['#3a1a48', 0.92], tall: 0.75, thick: 0.6, leaf: ['#3d1a4e', 0.92], leaves: 0.55, surface: 'mud', soil: 'rot' },
  grown: { ...PLAIN, kind: 'moss', cover: ['#4f7a2c', 0.85], top: 0.45, dye: ['#5f8f35', 0.3], sat: 1.2, light: 1.02, rough: 0.95, edge: ['#c8ff7a', 1.2], cools: 1.4, grass: ['#5c9a34', 0.7], tall: 1.25, thick: 2, leaf: ['#6aa83a', 0.45], surface: 'grass' },
  night: { ...PLAIN, kind: 'dark', dark: 1, who: 1, melts: 0 },
}

/** Words of a row in the book of the land. */ export const ROW = 64, /** Where the first one stands. */ FIRST = 16
const _c = new Color()
/** Writes a look where the shaders find it. */
export function writeLook(to: Float32Array, at: number, l: Look, /** Seconds for which flames stand at a place. */ flames: number) {
  const four = (k: number, a: number, b: number, c: number, d: number) => { to[at + k * 4] = a; to[at + k * 4 + 1] = b; to[at + k * 4 + 2] = c; to[at + k * 4 + 3] = d }, hue = (k: number, [c, much]: Hue, lit = false) => { _c.set(c); const p = lit ? much : 1; four(k, _c.r * p, _c.g * p, _c.b * p, much) }
  to[at + 6] = KIND[l.kind]; to[at + 9] = l.cools; to[at + 10] = Math.min(l.cools, 1.4); to[at + 11] = l.rest
  hue(3, l.cover); hue(4, l.dye); four(5, l.sat, l.light, l.rough, l.top); hue(6, l.edge, true); hue(7, l.gone, true); hue(8, l.grass); four(9, l.tall, l.thick, l.rime, l.leaves); hue(10, l.leaf); four(11, l.who, l.dark, 0, l.melts); to[at + 48] = +!!l.freezes; to[at + 49] = l.kind === 'char' ? flames : 0
}
