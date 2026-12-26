// Light that glowing things throw around them: painted once into a picture over the land, which costs one look-up a pixel for
// any number of crystals and any length of lava, and one lamp that keeps to whatever glows nearest to the player.
import { DataTexture, LinearFilter, RGBAFormat, Vector3, type Color, type Material } from 'three'
import type { Game } from '../game'
import { hook, type Hook } from '../gpu/shader'
import { part } from '../gpu/wgsl'
import type { Lamp } from '../render/renderer'
import type { Terrain } from './terrain'

/** A glowing plant or stone: how far its light reaches over the ground, and how strong it is; 1 is a camp fire. */
export interface Ember { x: number; y: number; z: number; r: number; power: number; color: Color }
/** A glowing liquid. */
export interface Pool { has(x: number, z: number, level: number): boolean; power: number; color: Color }

/** Strongest light the picture can hold, and how far a pool lights its banks, in metres. */
const MOST = 6, BANK = 7.5
/** Reads the picture, for shaders that stand on the ground. uv: see gridUv(). Ask for it only #if GLEAM: elsewhere there is none. */
part('shine', /* wgsl */`
/// As the picture has it, a root; and the light that this stands for.
fn shineRoot(uv: vec2f) -> vec3f { return textureSampleLevel(tShine, tShineS, uv, 0).rgb; }
fn shineFrom(root: vec3f) -> vec3f { return root * root * ${MOST.toFixed(1)}; }
fn shineAt(uv: vec2f) -> vec3f { return shineFrom(shineRoot(uv)); }
`)
const GLEAM: Hook = { name: 'shine', flags: { GLEAM: 1 } }
/** Tells a material that there is light on the ground. */
export function lit(m: (Material & { hooks?: Hook[] }) | undefined) { if (m && !m.hooks?.includes(GLEAM)) hook(m, GLEAM) }

/** Paints the light of plants, stones and liquids on the grid of the land. */
export function shineMap(t: Terrain, embers: Ember[], pools: Pool[], old: DataTexture | null): DataTexture {
  const { N, T, xs, h, sea } = t, n = N * N, light = new Float32Array(n * 3), add = (k: number, c: Color, f: number) => { light[k * 3] += c.r * f; light[k * 3 + 1] += c.g * f; light[k * 3 + 2] += c.b * f }
  if (pools.length) {
    // How far every point is from the nearest glowing one: a sweep there and a sweep back.
    const far = new Float32Array(n).fill(1e6), from = new Uint8Array(n), pull = (k: number, q: number, w: number) => { const d = far[q] + w; if (d < far[k]) { far[k] = d; from[k] = from[q] } }
    for (let k = 0; k < n; k++) if (sea[k] > -999 && h[k] < sea[k]) { const i = pools.findIndex((p) => p.has(xs[k % N], xs[(k / N) | 0], sea[k])); if (i >= 0) { far[k] = 0; from[k] = i } }
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const a = i ? xs[i] - xs[i - 1] : 0, b = j ? xs[j] - xs[j - 1] : 0; if (a) pull(k, k - 1, a); if (b) { pull(k, k - N, b); if (a) pull(k, k - N - 1, Math.hypot(a, b)); if (i < T) pull(k, k - N + 1, Math.hypot(xs[i + 1] - xs[i], b)) } }
    for (let j = T, k = n - 1; j >= 0; j--) for (let i = T; i >= 0; i--, k--) { const a = i < T ? xs[i + 1] - xs[i] : 0, b = j < T ? xs[j + 1] - xs[j] : 0; if (a) pull(k, k + 1, a); if (b) { pull(k, k + N, b); if (a) pull(k, k + N + 1, Math.hypot(a, b)); if (i) pull(k, k + N - 1, Math.hypot(xs[i] - xs[i - 1], b)) } if (far[k] < BANK) { const f = 1 - far[k] / BANK, p = pools[from[k]]; add(k, p.color, p.power * f * f * f) } }
  }
  for (const e of embers) t.each(e.x - e.r, e.z - e.r, e.x + e.r, e.z + e.r, (k, x, z) => { const f = 1 - ((x - e.x) ** 2 + (z - e.z) ** 2) / (e.r * e.r); if (f > 0) add(k, e.color, e.power * f * f) })
  const d = old ? old.image.data as Uint8Array : new Uint8Array(n * 4); for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.sqrt(Math.min(1, light[k * 3 + c] / MOST)) * 255
  const tex = old ?? new DataTexture(d, N, N, RGBAFormat); tex.magFilter = tex.minFilter = LinearFilter; tex.needsUpdate = true; return tex
}

/** A lamp that keeps to the nearest of many glowing places, so that people and things beside them are lit as well. */
export class NearLamp {
  private lamp?: Lamp; private turn = 0; private at = new Vector3(0, -99, 0); private off = 99
  /** find puts the nearest glowing place into out and gives back how far it is. */
  constructor(readonly g: Game, readonly range: number, readonly find: (who: Vector3, out: Vector3) => number) {}
  frame(color: Color, power: number) {
    const g = this.g, who = g.players?.find((p) => p.local && p.entity?.alive)?.entity?._ob.position ?? g.render.rigs[0].three.position, R = this.range; if (this.turn++ % 9 === 0) this.off = this.find(who, this.at)
    const want = this.off < R ? 1 - this.off / R : 0; if (!want && !this.lamp) return
    const l = this.lamp ??= g.light({ pos: [this.at.x, this.at.y, this.at.z], power: 0, range: R }); l._looks = true; if (want) { if (l.power < 0.02) l.pos.copy(this.at); else l.pos.lerp(this.at, 0.12) } l.color.lerp(color, l.power < 0.02 ? 1 : 0.1); l.power += (want * power - l.power) * 0.08; l.enabled = l.power > 0.02
  }
  remove() { this.lamp?.remove(); this.lamp = undefined }
}
