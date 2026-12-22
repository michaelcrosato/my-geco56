// Skies that do not follow the hour: a room or a table under soft lamps, and deep space.
import { Vector3 } from 'three'
import { clamp } from '../../core/math'
import { luminance, type Mood, type RGB } from './palette'

const times = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k]
/** Where the lamp of a room stands: high, to one side and a little behind a view along +Z. */
export const LAMP = new Vector3(0.55, 0.8, -0.42).normalize(), STAR = new Vector3(0.72, 0.42, 0.3).normalize()
/** A room whose walls have a colour. Light walls give a bright studio, dark walls leave the light to your lamps. */
export function indoorMood(c: RGB): Mood {
  const l = Math.max(0.0015, luminance(c)), k = clamp(Math.sqrt(l / 0.3), 0.06, 1.25), white: RGB = [1, 0.955, 0.9]
  return { zen: times(c, 0.62), midA: times(c, 0.92), midS: times(c, 1.05), horA: times(c, 1.2), horS: times(c, 1.3), glow: [0, 0, 0], glowP: 0, light: white, power: 2.7 * k, lit: times(c, 1), litA: times(c, 1), hi: times(c, 1), lo: times(c, 0.6), amb: 1, fog: 0, mist: 0, night: 0 }
}
export const SPACE: Mood = { zen: [0.0016, 0.002, 0.0042], midA: [0.0016, 0.002, 0.0042], midS: [0.0022, 0.0024, 0.0044], horA: [0.0016, 0.002, 0.0042], horS: [0.0022, 0.0024, 0.0044], glow: [1, 0.86, 0.68], glowP: 0.16, light: [1, 0.95, 0.88], power: 5, lit: [1, 1, 1], litA: [1, 1, 1], hi: [0, 0, 0], lo: [0, 0, 0], amb: 0.8, fog: 0, mist: 0, night: 1 }
/** A photographed sky: the picture gives its own colours, this gives what goes with them. */
export function pictureMood(m: { sky: RGB; horizon: RGB; sunColor: RGB; sunPower: number }): Mood {
  return { zen: m.sky, midA: m.sky, midS: m.sky, horA: m.horizon, horS: m.horizon, glow: [0, 0, 0], glowP: 0, light: m.sunColor, power: m.sunPower, lit: m.sky, litA: m.sky, hi: m.sky, lo: m.sky, amb: 1, fog: 0.8, mist: 0.2, night: 0 }
}
