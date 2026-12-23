// A small piece of ground for grass that grows outside a world: heights read from whatever is there.
import { DataTexture, DataUtils, FloatType, HalfFloatType, LinearFilter, NearestFilter, RedFormat, RGBAFormat, Vector2, Vector4 } from 'three'
import type { Game } from '../game'
import { Rng, clamp, smooth, toColor, type Tint } from '../core/math'
import { worldNoise } from './bake'
import type { GroundSource } from './grass'

/** @internal heights, colour and a round mask for a circle of ground */
export function patchSource(g: Game, x: number, z: number, r: number, color?: Tint): GroundSource {
  const rng = new Rng('patch')
  const half = r + 1, T = clamp(Math.round(half * 2 / 0.5), 8, 160), N = T + 1, step = half * 2 / T, h = new Float32Array(N * N), nor = new Uint16Array(N * N * 4), mask = new Uint8Array(N * N * 4), col = new Uint8Array(N * N * 4), c = toColor(color ?? '#5f9a2c'), H = DataUtils.toHalfFloat
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) h[k] = g.groundAt(x - half + i * step, z - half + j * step)
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const gx = (h[j * N + Math.min(T, i + 1)] - h[j * N + Math.max(0, i - 1)]) / (2 * step), gz = (h[Math.min(T, j + 1) * N + i] - h[Math.max(0, j - 1) * N + i]) / (2 * step), q = 1 / Math.sqrt(1 + gx * gx + gz * gz), d = Math.hypot(i * step - half, j * step - half), a = Math.round(255 * (1 - smooth(r - 1, r, d)) * (Math.abs(gx) + Math.abs(gz) > 2.4 ? 0 : 1)); nor[k * 4] = H(-gx * q); nor[k * 4 + 1] = H(-gz * q); nor[k * 4 + 3] = 0x3c00; mask[k * 4 + 3] = a; mask[k * 4 + 2] = a; const v = 0.86 + 0.28 * rng.next(); col[k * 4] = clamp(c.r * v) * 255; col[k * 4 + 1] = clamp(c.g * v) * 255; col[k * 4 + 2] = clamp(c.b * v) * 255; col[k * 4 + 3] = a
  }
  const tex = (d: any, f: any, t: any, filter: any) => { const m = new DataTexture(d, N, N, f, t); m.magFilter = m.minFilter = filter; m.needsUpdate = true; return { value: m } }
  return { x, z, half, height: (a, b) => { const i = clamp(Math.round((a - x + half) / step), 0, T), j = clamp(Math.round((b - z + half) / step), 0, T); return h[j * N + i] }, uniforms: { tHeight: tex(h, RedFormat, FloatType, NearestFilter), tNormal: tex(nor, RGBAFormat, HalfFloatType, LinearFilter), tMask: tex(mask, RGBAFormat, undefined, LinearFilter), tColor: tex(col, RGBAFormat, undefined, LinearFilter), tNoise: { value: worldNoise(g) }, uGrid: { value: new Vector4(half, 1 / step, 0, N) }, uGrow: { value: new Vector4(step, 1.1, Math.log(1.1), T) }, uGridAt: { value: new Vector2(x, z) } } }
}

/** @internal the same for a whole board: blades keep off its roads, plots, houses and water */
export function boardSource(g: Game, b: { size: [number, number]; height(x: number, z: number): number; room(x: number, z: number): number; tone(x: number, z: number, out: { r: number; g: number; b: number }): void }): GroundSource {
  const half = Math.max(...b.size) / 2 + 0.5, T = 127, N = T + 1, step = half * 2 / T, h = new Float32Array(N * N), nor = new Uint16Array(N * N * 4), mask = new Uint8Array(N * N * 4), col = new Uint8Array(N * N * 4), H = DataUtils.toHalfFloat, c = { r: 0, g: 0, b: 0 }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) h[k] = b.height(-half + i * step, -half + j * step)
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const x = -half + i * step, z = -half + j * step, gx = (h[j * N + Math.min(T, i + 1)] - h[j * N + Math.max(0, i - 1)]) / (2 * step), gz = (h[Math.min(T, j + 1) * N + i] - h[Math.max(0, j - 1) * N + i]) / (2 * step), q = 1 / Math.sqrt(1 + gx * gx + gz * gz), a = Math.round(255 * smooth(0.04, 0.3, b.room(x, z))); b.tone(x, z, c)
    nor[k * 4] = H(-gx * q); nor[k * 4 + 1] = H(-gz * q); nor[k * 4 + 3] = 0x3c00; mask[k * 4 + 2] = mask[k * 4 + 3] = a; col[k * 4] = c.r * 255; col[k * 4 + 1] = c.g * 255; col[k * 4 + 2] = c.b * 255; col[k * 4 + 3] = a
  }
  const tex = (d: any, f: any, t: any, filter: any) => { const m = new DataTexture(d, N, N, f, t); m.magFilter = m.minFilter = filter; m.needsUpdate = true; return { value: m } }
  return { x: 0, z: 0, half, height: (x, z) => b.height(x, z), uniforms: { tHeight: tex(h, RedFormat, FloatType, NearestFilter), tNormal: tex(nor, RGBAFormat, HalfFloatType, LinearFilter), tMask: tex(mask, RGBAFormat, undefined, LinearFilter), tColor: tex(col, RGBAFormat, undefined, LinearFilter), tNoise: { value: worldNoise(g) }, uGrid: { value: new Vector4(half, 1 / step, 0, N) }, uGrow: { value: new Vector4(step, 1.1, Math.log(1.1), T) }, uGridAt: { value: new Vector2(0, 0) } } }
}
