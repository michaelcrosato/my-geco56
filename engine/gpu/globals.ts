// What every shader may read as g.something: time, sun, haze, wind, weather, and the eye that looks. Bind group 0 of everything that is drawn.
import { Color, Matrix4, Vector2, Vector3, Vector4, type Texture } from 'three'
import { solidTexture } from '../core/assets'
import { Block, kindOf, part, type Field, type Uniforms, type Values } from './wgsl'

const v3 = (x = 0, y = 0, z = 0) => ({ value: new Vector3(x, y, z) }), v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new Vector4(x, y, z, w) })
/** Values that every shader can read. Change .value here; shaders see gSunDir as g.sunDir, gTime as g.time and so on, from the next picture on. */
export const GLOBALS = {
  gTime: { value: 0 },
  /** Faint light that goes with the eye: its colour and how far it reaches; and where it is. */ gEyeLight: v4(), gEyeLightAt: v3(),
  /** Direction towards the sun or moon. */ gSunDir: v3(0.4, 0.8, 0.4),
  /** Colour times strength of the sun. */ gSunColor: v3(1, 0.95, 0.85),
  /** Haze: density, how fast it thins out with height, height of the ground, distance where it starts */ gFog: v4(0, 0.008, 0, 0),
  /** Colour of the haze, all around and towards the sun. The air map holds it for every direction. */ gFogColor: v3(0.6, 0.7, 0.8), gFogSun: v3(1, 0.85, 0.65),
  /** Thin air is bluer and darker than thick air: what the first metres of haze are multiplied by. */ gFogNear: v3(0.5, 0.74, 1),
  /** Most the air may cover, distance where it closes, density of the low mist, how fast that thins out with height */ gFogMix: v4(1, 1150, 0, 0.25),
  /** direction x, z, strength, gust speed */ gWind: v4(0.8, 0.6, 1, 1),
  /** Up to four moving things that bend grass: x, y, z, radius. */ gPush: { value: [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)] },
  /** snow cover, wetness, cloud shadow strength, cloud scale */ gCover: v4(0, 0, 0, 0.004), gCloudShift: { value: new Vector2() },
  /** Height of the sea, or of the lakes and rivers that all lie as high, and how far above it things get wet (0: there is none). */ gTide: v4(),
  /** The square of the world that the roof map shows: middle x and z, one over its width, height of its zero. */ gRoofBox: v4(),
  /** Two colours that a season gives to leaves, and how much; and the one that it gives to grass and ground from afar (world/season.ts). */ gSeasonA: v4(), gSeasonB: v4(), gSeasonLow: v4(),
  /** Is there a roof map (0 or 1), and how much a roof darkens. */ gShade: { value: new Vector2(0, 0) },
  /** How hard it rains right now, for ripples. */ gRain: { value: 0 },
  /** toon bands (0 = smooth), rim strength, rim power, how much stronger the rim of people is */ gStyle: v4(0, 0, 3, 1),
  gRim: v3(1, 1, 1),
  /** Sun shadows: samples per pixel, how fast they soften with distance from what casts them, widest edge in metres, size of the scene (1 for people, 0.2 for a table) */ gSoft: v4(12, 0.045, 0.7, 1),
  /** People and creatures between the eye and the hero of this view open there: the middle of the hero, and how wide a gap (0: none). Below 0 nobody opens: whoever is of the hero's size and stands on that line goes as a whole, by so much. */ gGap: v4(),
  /** Leaves on the line from the eye of this view to its hero make way there: the middle of the hero, and how wide a tunnel (0: whole crowns go, as the views from above and from the side want it). */ gHole: v4(),
  /** Fighters who must stay in sight: middle and size (0: nobody). Effects between them and the eye thin out. */ gClear: { value: Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0)) },
  /** Openings in which somebody stands (kit/portal.ts): the way each looks, and less its distance from the middle of the world. Of whoever says so (Obj.more.w) nothing is drawn behind them. */ gCut: { value: Array.from({ length: 8 }, () => new Vector4()) },
  /** What is seen where one looks from behind an opening into the cut end of whoever stands in it. */ gCutEnd: { value: Array.from({ length: 8 }, () => new Vector4()) },
  /** How bright a thing must be to look white: 1 by day, less at night. */ gWhite: { value: 1 },
  /** Light from the sky and from the ground, where no picture of the surroundings gives it. */ gHemiSky: v3(), gHemiGround: v3(),
  /** How strongly the surroundings light things, and the last step of their blur. If they are turned round the upright: the sine of it, and the cosine less one. */ gEnv: v4(1, 5),
}
/** Pictures that every shader can read: the colour of the sky by direction (airMap); light that clouds let through in red, patchy noise at two scales in green and blue (cloudMap, repeats); how high things reach around the camera (roofMap); the surroundings on six sides, blurred step by step, the last step for matt surfaces (envMap). */
export const PICTURES = { airMap: { value: solidTexture(140, 165, 190) as Texture }, cloudMap: { value: solidTexture(255, 128, 128) as Texture }, roofMap: { value: solidTexture(0, 0, 0) as Texture }, envMap: { value: null as Texture | null } }
const copied = (v: any): any => Array.isArray(v) ? v.map(copied) : !v?.isTexture && v?.clone ? v.clone() : v, set = (to: any, v: any): any => { if (Array.isArray(v)) { v.forEach((x, i) => { to[i] = set(to[i], x) }); return to } return !v?.isTexture && v?.copy ? to.copy(v) : v }
/** What the shaders are told at one moment, written down to be told again: the views of a picture need not agree in everything. */
export class Told {
  private readonly all: [told: { value: any }, was: any][]
  constructor(list: { value: any }[]) { this.all = list.map((u) => [u, copied(u.value)]) }
  take() { for (const a of this.all) a[1] = set(a[1], a[0].value) }
  give() { for (const [u, was] of this.all) u.value = set(u.value, was) }
}
/** Other values for a while, as for a picture without the haze of the world: const back = lend({ gFog: [0, 0, 0, 0] }) … back(). */
export function lend(v: { [K in keyof typeof GLOBALS]?: number | number[] }): () => void {
  const was = Object.entries(v).map(([k, x]) => { const u = (GLOBALS as any)[k], old = typeof x === 'number' ? u.value : u.value.toArray(); if (typeof x === 'number') u.value = x; else u.value.fromArray(x); return [u, old] })
  return () => { for (const [u, x] of was) if (typeof x === 'number') u.value = x; else u.value.fromArray(x) }
}
export const setColor = (u: { value: Vector3 }, c: Color, k = 1) => u.value.set(c.r * k, c.g * k, c.b * k)

/** What belongs to one eye. */
export const eyeValues = () => ({
  /** From the world to the screen, with the depth turned round: 1 near, 0 far. */ viewProj: { value: new Matrix4() }, /** From the world to the eye. */ view: { value: new Matrix4() }, proj: { value: new Matrix4() }, /** From the eye to the world. */ toWorld: { value: new Matrix4() }, /** From the screen to the eye. */ unproj: { value: new Matrix4() },
  /** The world as the maps of the sun's shadow see it, and where each ends: -, end, where it begins to give way to the next. */ sunMat: { value: Array.from({ length: 4 }, () => new Matrix4()) }, sunCas: { value: Array.from({ length: 4 }, () => new Vector4(0, -1)) }, /** How many maps there are, where shadows end altogether and where they begin to fade. */ sunParts: { value: new Vector4(0, -1) }, lampMat: { value: Array.from({ length: 4 }, () => new Matrix4()) },
  /** Where numbers are small for this eye: its own place. viewProj from there on, for g.viewProj * vec4f(at, 1): see placed() in wgsl.ts. The maps of shadows and the last picture count from there as well. */ origin: { value: new Vector3() }, viewFrom: { value: new Matrix4() },
  eye: { value: new Vector3() }, /** 1 for a lens, 0 for a view without perspective. */ persp: { value: 1 }, look: { value: new Vector3(0, 0, -1) }, sunShade: { value: 1 },
  /** Turns depth into metres: see metres(). */ lens: { value: new Vector4(0, 0, 0, 0) }, nearFar: { value: new Vector2(0.1, 1000) }, /** Pixels of the picture, and one over them. */ size: { value: new Vector2(1, 1) }, texel: { value: new Vector2(1, 1) },
  /** How many lamps there are, are they sorted into cells, where this eye's cells begin. */ lamps: { value: new Vector4(0, 0, 0, 0) }, /** Cells per pixel, and how depth becomes a layer. */ lampCells: { value: new Vector4(0, 0, 0, 0) }, /** Counts the pictures of this view. */ frame: { value: 0 }, /** viewProj as it was in the last picture of this view, and 1 where that is of no use: the first one, after a cut, in another size. */ before: { value: new Matrix4() }, fresh: { value: 1 }, /** Where what the last picture found out about things near by may be used (see nearAt()): the power by which it darkens. 0 where not. */ seen: { value: 0 }, /** How strongly things mirror what the last picture shows (see mirrored()): 0 where there is none. */ mirrors: { value: 0 }, /** The nearest things that have moved since the last picture: see moved.ts. */ moved: { value: Array.from({ length: 16 }, () => new Vector4()) }, /** The ground that this eye stands over, as the last picture shows it: one over its distance, from a place in small pixels (see groundThere()). */ ground: { value: new Vector3() }, /** How much of sceneColor the picture in it fills, across and down, and how far one may look there: see behindColor(). */ part: { value: new Vector4(1, 1, 1, 1) }, /** 1 while shadows are drawn. */ casting: { value: 0 },
  /** The grid of light in the air (render/air.ts): metres ahead at which it begins, how close its layers lie there, how much farther apart each is than the one before, and 1 where there is one. */ air: { value: new Vector4(0, 1, 1, 0) },
})
export type EyeValues = ReturnType<typeof eyeValues>

const short = (k: string) => k[1].toLowerCase() + k.slice(2)
const FIELDS: Field[] = [...Object.entries(GLOBALS).map(([k, u]) => ({ name: short(k), ...kindOf(u.value, k, 'globals')! })), ...Object.entries(eyeValues()).map(([k, u]) => ({ name: k, ...kindOf(u.value, k, 'globals')! }))]
const all: Uniforms = Object.fromEntries(Object.entries(GLOBALS).map(([k, u]) => [short(k), u]))
/** One eye's values, written side by side as the card wants them. */
export function globalsBlock() { return new Block('Globals', FIELDS) }
const known = new WeakMap<EyeValues, Values>()
export const fillGlobals = (b: Block, e: EyeValues) => { let v = known.get(e); if (!v) known.set(e, v = b.of({ ...all, ...e } as Uniforms)); return b.write(v) }

part('globals', /* wgsl */`
${globalsBlock().wgsl}
@group(0) @binding(0) var<uniform> g: Globals;
@group(0) @binding(5) var sunMap: texture_depth_2d_array; @group(0) @binding(6) var sunS: sampler_comparison; @group(0) @binding(7) var lampMap: texture_depth_2d_array;
@group(0) @binding(8) var envMap: texture_cube<f32>;
/// soft: smooth, ends at the edge. softAll: smooth, repeats.
@group(0) @binding(10) var soft: sampler; @group(0) @binding(11) var softAll: sampler;
/// hard: pixel by pixel, for depth.
@group(0) @binding(17) var hard: sampler;
@group(0) @binding(12) var airMap: texture_2d<f32>; @group(0) @binding(13) var cloudMap: texture_2d<f32>; @group(0) @binding(14) var roofMap: texture_2d<f32>;
@group(0) @binding(15) var sceneColor: texture_2d<f32>;
#if GL
@group(0) @binding(16) var sceneDepth: texture_2d<f32>;
#else
@group(0) @binding(16) var sceneDepth: texture_depth_2d;
#endif
#if AIR
@group(0) @binding(18) var airGrid: texture_3d<f32>;
#endif
`)
