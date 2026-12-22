// What the sky, the light and the air look like at every hour and in every weather. Everything here is paint: change a colour and look.
import { Color, Vector3 } from 'three'
import { lerp, smooth, TAU } from '../../core/math'

export type RGB = [number, number, number]
/** Everything the picture needs to know about the air at one moment. Colours are linear light; 1 is a white wall in the sun. */
export interface Mood {
  /** Straight up; a third of the way up and at the horizon, away from the sun and on its side. */
  zen: RGB; midA: RGB; midS: RGB; horA: RGB; horS: RGB
  /** Light spread around the sun by haze, and its strength. */ glow: RGB; glowP: number
  /** The sun's or moon's own light and strength. */ light: RGB; power: number
  /** Clouds: lit near the sun, lit far from it, and their shaded tops and bases. */ lit: RGB; litA: RGB; hi: RGB; lo: RGB
  /** Strength of the light from the sky. */ amb: number
  /** Haze, and mist lying low. */ fog: number; mist: number
  /** 0 by day, 1 when stars are out. */ night: number
}
const hex = (s: string, k = 1): RGB => { const c = new Color('#' + s); return [c.r * k, c.g * k, c.b * k] }
type Row = [h: number, sky: string, k: number, glow: string, glowP: number, light: string, power: number, clouds: string, ck: number, amb: number, fog: number, mist: number, night: number]
// hour | zenith, middle away, middle sun side, horizon away, horizon sun side | × | glow × | light × | clouds: lit, lit far, shaded top, shaded base | × | sky light | haze | mist | stars
const ROWS: Row[] = [
  [0.0, '0e1f4a 1b3568 1f3d74 2f4f80 385b8c', 0.42, '9db8ff', 0.22, 'a9c4ff', 1.5, 'b9ccf5 9fb4e6 4c639a 24345f', 0.34, 1.75, 1.0, 0.7, 1],
  [3.8, '0f2150 1d386e 23407a 32527f 3d5f90', 0.42, '9db8ff', 0.2, 'a9c4ff', 1.3, 'b4c8f5 9ab0e4 4a6198 233360', 0.34, 1.75, 1.1, 1.2, 1],
  [4.7, '1b3164 3a4a7e 6f6590 58658f b98a92', 0.55, 'ffa98c', 0.25, 'b7a9e0', 0.35, 'e2a3b4 a493c8 5b659c 343f70', 0.5, 1.8, 1.2, 1.8, 0.55],
  [5.4, '3a5a9c 8b86b6 e3a0a8 8f9cc4 ffb08a', 0.8, 'ffa070', 0.6, 'ff9f86', 0.9, 'ff9e8c e79ab6 7f86bb 5a6199', 0.85, 1.3, 1.2, 2.2, 0.1],
  [6.0, '4b78bc a9a6d0 f6bcae b3b5d6 ffc592', 0.92, 'ffb27a', 1.0, 'ffa679', 4.0, 'ffc4a0 f7b3c0 97a0cf 777fb2', 1.0, 1.0, 1.15, 2.0, 0],
  [7.2, '3f7ccb 86b4e2 f0d9bd c3d4e6 ffe0ac', 0.98, 'ffd49a', 0.8, 'ffcf98', 4.8, 'fff0d6 f6dcd8 a6bbdc 7f94bd', 1.05, 1.0, 1.05, 1.3, 0],
  [9.0, '2a6cc9 6aa8e4 9dc6e6 c4dff0 e6ecdf', 1.0, 'fff0cc', 0.5, 'ffeccb', 4.2, 'fffaf0 f3f6fb a8c4e4 7d9cc8', 1.08, 1.0, 0.95, 0.6, 0],
  [12.3, '1a57b4 4d97de 5da2e0 aed6ee bcdcee', 1.0, 'fffbe8', 0.4, 'fff6e4', 4.5, 'ffffff f6faff a4c4e8 7898c8', 1.1, 1.0, 0.85, 0.3, 0],
  [15.0, '2262bd 5d9fdc 86b4dc bcdaec e3e4d2', 1.0, 'fff0c8', 0.55, 'ffedc8', 4.4, 'fffaee f0f3f8 a6c0e0 7c95c0', 1.08, 1.0, 0.95, 0.35, 0],
  [16.6, '2f69ba 7ba6d6 d8cba8 cfd0cd fbdfa6', 0.98, 'ffdc96', 0.85, 'ffd493', 5.8, 'ffe9c0 f3dccb a2adcb 7d85ac', 1.06, 1.15, 1.05, 0.5, 0],
  [17.6, '3a68b0 95a5cb f6c680 d9c1ae ffcf74', 0.98, 'ffc062', 1.3, 'ffb45c', 6.6, 'ffd593 f6bd9e 948fb8 6b6794', 1.08, 1.18, 1.15, 0.8, 0],
  [18.5, '324f96 a87aa4 f6964e a0809f ffa640', 0.9, 'ff923c', 1.5, 'ff8238', 5.2, 'ff9a50 e8708a 74689c 4d4478', 1.02, 1.0, 1.2, 1.0, 0],
  [19.1, '273c7e 7a5590 d9645c 6a5b90 ff7c3a', 0.68, 'ff6a34', 1.0, 'ff6f56', 1.05, 'ff6f48 c4568c 594f8c 37306a', 0.86, 1.35, 1.2, 1.2, 0.12],
  [19.8, '1a2b66 40407f 85508c 444a80 d9705c', 0.55, 'ff7a58', 0.4, 'b58ad8', 0.4, 'c55c80 8a5596 474680 2a2a5c', 0.62, 2.0, 1.15, 1.2, 0.5],
  [20.8, '11224f 223a70 34437c 33507f 565f8e', 0.45, 'a8b4ff', 0.2, 'a9b8f8', 1.4, 'a8b8ec 8d9fd8 44588f 222f5a', 0.4, 1.8, 1.05, 0.9, 0.95],
]
const KEYS: (Mood & { h: number })[] = ROWS.map(([h, sky, k, glow, glowP, light, power, clouds, ck, amb, fog, mist, night]) => {
  const s = sky.split(' ').map((c) => hex(c, k)), c = clouds.split(' ').map((x) => hex(x, ck))
  return { h, zen: s[0], midA: s[1], midS: s[2], horA: s[3], horS: s[4], glow: hex(glow), glowP, light: hex(light), power, lit: c[0].map((x) => x * 1.2) as RGB, litA: c[1].map((x) => x * 1.2) as RGB, hi: c[2].map((x) => x * 0.7) as RGB, lo: c[3].map((x) => x * 0.62) as RGB, amb, fog, mist, night }
})
KEYS.push({ ...KEYS[0], h: 24 })

const mixRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
/** Blends two moods, or anything made of numbers and lists of numbers. */
export function blend<T extends object>(a: T, b: T, t: number): T {
  const o: any = {}; for (const k in a) { const x: any = a[k], y: any = b[k]; o[k] = typeof x === 'number' ? lerp(x, y, t) : mixRGB(x, y, t) } return o
}
/** The clear sky at an hour. */
export function moodAt(hour: number): Mood {
  hour = ((hour % 24) + 24) % 24; let i = 0; while (KEYS[i + 1].h <= hour) i++
  const a = KEYS[i], b = KEYS[i + 1]; return blend<Mood>(a, b, (hour - a.h) / (b.h - a.h))
}

const NOON = 12.25
/** Where the sun stands at an hour: rises ahead to one side, passes high behind, sets ahead on the other side of a view along +Z. */
export function sunAt(hour: number, turn: number, out: Vector3) {
  const x = (((hour - NOON + 12) % 24) + 24) % 24 - 12, e = Math.asin(0.098 + 0.7 * Math.cos(x / 24 * TAU)), yaw = Math.PI - x / 6.5 * 2.27 + turn
  return out.set(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e))
}
export function moonAt(hour: number, turn: number, out: Vector3) {
  const x = (((hour - 19) % 24) + 24) % 24, e = 0.62 * Math.sin(x / 11 * Math.PI), yaw = 1.05 - x * 0.2 + turn
  return out.set(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e))
}
/** True while the moon gives the light. */
export const moonlit = (hour: number) => hour < 4.7 || hour >= 19.8

/** What the weather does. Every field moves smoothly from one weather to the next. */
export interface Weather {
  /** How much of the sky clouds cover, how thick they are, how tall, and how much thin high cloud there is. */ clouds: number; thick: number; tall: number; high: number
  /** How far the sky's colour goes to grey, and how dark it gets. */ grey: number; dark: number
  /** Share of the sun that comes through, and strength of the sky's light. */ sun: number; sky: number
  /** Haze and low mist, times the hour's own. */ haze: number; mist: number
  /** How fast things fall, 0..1 each. */ rain: number; snow: number; ash: number; dust: number
  /** Wind strength; 1 is a breeze. */ wind: number
  /** Where wet and snow cover are heading. */ wet: number; cover: number
  /** Lightning strikes per minute. */ bolts: number
  /** Strength of cloud shadows moving over the land. */ shade: number
}
const FAIR: Weather = { clouds: 0.4, thick: 0.6, tall: 0.75, high: 0.4, grey: 0, dark: 0, sun: 1, sky: 1, haze: 1, mist: 1, rain: 0, snow: 0, ash: 0, dust: 0, wind: 1, wet: 0, cover: 0, bolts: 0, shade: 0.5 }
export const WEATHER = {
  clear: { ...FAIR, clouds: 0.12, high: 0.3, tall: 0.5, haze: 0.8, wind: 0.8, shade: 0 },
  fair: FAIR,
  cloudy: { ...FAIR, clouds: 0.66, thick: 0.75, high: 0.5, grey: 0.12, sun: 0.92, haze: 1.1, wind: 1.2, shade: 0.7 },
  overcast: { ...FAIR, clouds: 1, thick: 0.55, tall: 0.25, high: 0, grey: 0.75, dark: 0.18, sun: 0.22, sky: 1.05, haze: 1.7, wind: 1.1, shade: 0 },
  fog: { ...FAIR, clouds: 0.95, thick: 0.45, tall: 0.2, high: 0, grey: 0.7, dark: 0.02, sun: 0.4, sky: 1.05, haze: 9, mist: 4, wind: 0.4, shade: 0, wet: 0.15 },
  rain: { ...FAIR, clouds: 1, thick: 0.8, tall: 0.35, high: 0, grey: 0.82, dark: 0.36, sun: 0.14, sky: 0.95, haze: 3, mist: 1.5, wind: 1.5, shade: 0, rain: 0.65, wet: 0.9 },
  storm: { ...FAIR, clouds: 1, thick: 1, tall: 0.6, high: 0, grey: 0.8, dark: 0.58, sun: 0.08, sky: 0.8, haze: 3.4, mist: 1, wind: 2.6, shade: 0, rain: 1, wet: 1, bolts: 9 },
  snow: { ...FAIR, clouds: 1, thick: 0.5, tall: 0.2, high: 0, grey: 0.7, dark: 0.1, sun: 0.32, sky: 0.86, haze: 3.2, mist: 1, wind: 0.7, shade: 0, snow: 0.55, cover: 0.9 },
  blizzard: { ...FAIR, clouds: 1, thick: 0.7, tall: 0.2, high: 0, grey: 0.85, dark: 0.13, sun: 0.13, sky: 1.02, haze: 14, mist: 3, wind: 3, shade: 0, snow: 1, cover: 1 },
  dust: { ...FAIR, clouds: 0.12, thick: 0.4, tall: 0.3, high: 0, grey: 0.2, dark: 0.12, sun: 0.5, sky: 0.95, haze: 9, mist: 2, wind: 2.4, shade: 0, dust: 1 },
  ash: { ...FAIR, clouds: 0.95, thick: 0.8, tall: 0.4, high: 0, grey: 0.9, dark: 0.4, sun: 0.25, sky: 1.0, haze: 4.5, mist: 1.5, wind: 0.8, shade: 0, ash: 0.8 },
} satisfies Record<string, Weather>
export type WeatherName = keyof typeof WEATHER

const lum = (c: RGB) => c[0] * 0.25 + c[1] * 0.65 + c[2] * 0.1
const toward = (c: RGB, t: RGB, k: number, l = lum(c)): RGB => mixRGB(c, [t[0] * l, t[1] * l, t[2] * l], k)
const COOL: RGB = [0.9, 1.01, 1.14], MOONLIT: RGB = [0.64, 0.97, 2], DUST: RGB = hex('e0a05a', 1.9), ASH: RGB = hex('b08a7c', 3.2)
/** The mood of an hour under a weather, and an optional tint over the whole sky. */
export function weathered(m: Mood, w: Weather, tint: RGB | null): Mood {
  // By day clouds take light away. At night they hide the moon but spread its light, so the land stays bright enough to play in.
  const o: any = { ...m }, g = w.grey, deep = m.night * m.night, dark = lerp(1 - w.dark, (1 + 0.8 * g) * (1 - 0.25 * w.dark), deep), grey = mixRGB(COOL, MOONLIT, deep), all = lum(m.zen) * 0.25 + lum(m.midA) * 0.3 + lum(m.midS) * 0.2 + lum(m.horA) * 0.25
  // Under a closed sky colour and direction fade: everything moves towards one soft grey, lighter overhead by day.
  for (const [k, v] of [['zen', 1.02], ['midA', 1.0], ['midS', 1.08], ['horA', 0.98], ['horS', 1.06]] as const) o[k] = toward(m[k], grey, g * 0.9, lerp(lum(m[k]), all * 1.18 * v, g)).map((x) => x * dark)
  for (const k of ['lit', 'litA', 'hi', 'lo'] as const) o[k] = toward(m[k], grey, g * 0.75, lum(m[k])).map((x) => x * lerp(1, dark, k === 'lo' ? 1.25 : 0.9))
  o.light = toward(m.light, grey, g * 0.6); o.power = m.power * w.sun * (1 - 0.6 * deep * g); o.glowP = m.glowP * lerp(1, 0.25, g); o.amb = m.amb * lerp(w.sky, 1 + 0.25 * g, deep); o.fog = m.fog * w.haze; o.mist = m.mist * w.mist; o.night = m.night * (1 - smooth(0.3, 0.9, g))
  if (w.dust > 0) for (const k of ['zen', 'midA', 'midS', 'horA', 'horS', 'glow', 'light', 'lit', 'litA', 'hi', 'lo']) o[k] = toward(o[k], DUST, w.dust * (k === 'zen' ? 0.6 : 0.85))
  if (w.ash > 0) for (const k of ['zen', 'midA', 'midS', 'horA', 'horS', 'glow', 'light', 'lit', 'litA', 'hi', 'lo']) o[k] = toward(o[k], ASH, w.ash * 0.75, lum(o[k]) * lerp(1, 0.7, w.ash))
  if (tint) { const l = Math.max(0.05, lum(tint)), t: RGB = [tint[0] / l, tint[1] / l, tint[2] / l]; for (const k of ['zen', 'midA', 'midS', 'horA', 'horS', 'hi', 'lo', 'glow']) o[k] = toward(o[k], t, k === 'glow' ? 0.4 : 0.72); o.light = toward(o.light, t, 0.25) }
  return o
}
export const luminance = lum
