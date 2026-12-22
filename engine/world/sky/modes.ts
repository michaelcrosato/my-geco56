// Skies that do not follow the hour: a room or a table under soft lamps, and deep space.
import { Vector3, type Texture } from 'three'
import { clamp } from '../../core/math'
import { luminance, type Mood, type RGB } from './palette'

const times = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k]
/** Where the lamp of a room stands: high, to one side and a little behind a view along +Z. */
export const LAMP = new Vector3(0.55, 0.8, -0.42).normalize(), STAR = new Vector3(0.9, 0.4, 0.12).normalize()
/** A room whose walls have a colour. Light walls give a bright studio, dark walls leave the light to your lamps. */
export function indoorMood(c: RGB): Mood {
  const l = Math.max(0.0015, luminance(c)), k = clamp(Math.sqrt(l / 0.3), 0.06, 1.25), white: RGB = [1, 0.955, 0.9]
  return { zen: times(c, 0.62), midA: times(c, 0.92), midS: times(c, 1.05), horA: times(c, 1.2), horS: times(c, 1.3), glow: [0, 0, 0], glowP: 0, light: white, power: 2.7 * k, lit: times(c, 1), litA: times(c, 1), hi: times(c, 1), lo: times(c, 0.6), amb: 1, fog: 0, mist: 0, night: 0 }
}
export const SPACE: Mood = { zen: [0.0016, 0.002, 0.0042], midA: [0.0016, 0.002, 0.0042], midS: [0.0022, 0.0024, 0.0044], horA: [0.0016, 0.002, 0.0042], horS: [0.0022, 0.0024, 0.0044], glow: [1, 0.86, 0.68], glowP: 0.16, light: [1, 0.95, 0.88], power: 5, lit: [1, 1, 1], litA: [1, 1, 1], hi: [0, 0, 0], lo: [0, 0, 0], amb: 1.35, fog: 0, mist: 0, night: 1 }
/** A photographed sky: the picture gives its own colours, this gives what goes with them. */
export function pictureMood(m: { sky: RGB; horizon: RGB; sunColor: RGB; sunPower: number }): Mood {
  return { zen: m.sky, midA: m.sky, midS: m.sky, horA: m.horizon, horS: m.horizon, glow: [0, 0, 0], glowP: 0, light: m.sunColor, power: m.sunPower, lit: m.sky, litA: m.sky, hi: m.sky, lo: m.sky, amb: 1, fog: 0.8, mist: 0.2, night: 0 }
}
/** Reads from a plain panorama what a photographed sky brings along: its colours, and where its light comes from. */
export function readPicture(t: Texture): { sky: RGB; horizon: RGB; sunColor: RGB; sunPower: number; sunDir: RGB; sunSoft: number; hdr: [number, number] } {
  const W = 64, H = 32, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(t.image as CanvasImageSource, 0, 0, W, H); const p = x.getImageData(0, 0, W, H).data, lin = (v: number) => (v / 255) ** 2.2, hdr = 2
  const sky: RGB = [0, 0, 0], horizon: RGB = [0, 0, 0]; let ns = 0, nh = 0, all = 0; const at = (i: number): RGB => { const k = i * 4; return [lin(p[k]), lin(p[k + 1]), lin(p[k + 2])] }, l = new Float32Array(W * H); for (let i = 0; i < W * H; i++) { const a = at(i); l[i] = luminance(a); all += l[i] / (W * H) }
  let top = 0; for (let i = 0; i < W * H * 0.6; i++) if (l[i] > l[top]) top = i
  const dir = new Vector3(), glow: RGB = [0, 0, 0]; let w = 0
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) { const a = at(i), e = (0.5 - (j + 0.5) / H) * Math.PI, f = Math.cos(e); if (e > 0.2) { ns += f; for (let q = 0; q < 3; q++) sky[q] += a[q] * f } if (e > -0.02 && e < 0.22) { nh++; for (let q = 0; q < 3; q++) horizon[q] += a[q] } const near = l[i] > l[top] * 0.75 && Math.abs(((k - top % W + W * 1.5) % W) - W / 2) < 5 && Math.abs(j - Math.floor(top / W)) < 5; if (near) { const y = ((k + 0.5) / W - 0.5) * Math.PI * 2; dir.x += Math.cos(y) * f * l[i]; dir.y += Math.sin(e) * l[i]; dir.z += Math.sin(y) * f * l[i]; w += l[i]; for (let q = 0; q < 3; q++) glow[q] += a[q] * l[i] } }
  dir.normalize(); const m = Math.max(...glow, 1e-4), sharp = clamp((l[top] / Math.max(all, 0.01) - 1.5) / 6)
  return { sky: times(sky, 1 / Math.max(1, ns)), horizon: times(horizon, 1 / Math.max(1, nh)), sunColor: glow.map((v) => 0.35 + 0.65 * v / m) as RGB, sunPower: 1.4 + 4 * sharp, sunDir: [dir.x, dir.y, dir.z], sunSoft: 1 - sharp, hdr: [-hdr, 1] }
}
