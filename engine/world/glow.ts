// Light that glowing things throw around them: painted once into a picture over the land, which costs one look-up a pixel for
// any number of crystals and any length of lava, and one lamp that keeps to whatever glows nearest to the player.
import { Color, Vector3, type Material } from 'three'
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
part('shine', /* wgsl */`fn shineAt(uv: vec2f) -> vec3f { let s = textureSampleLevel(tMask, tMaskS, uv, 1, 0).rgb; return s * s * ${MOST.toFixed(1)}; }`)
const GLEAM: Hook = { name: 'shine', flags: { GLEAM: 1 } }
/** Tells a material that there is light on the ground. */
export function lit(m: (Material & { hooks?: Hook[] }) | undefined) { if (m && !m.hooks?.includes(GLEAM)) hook(m, GLEAM) }

/** Paints the light of plants, stones and liquids on the grid of the land. */
export function shineMap(t: Terrain, embers: Ember[], pools: Pool[]) {
  const { N, T, xs, h, sea } = t, n = N * N, light = new Float32Array(n * 3), add = (k: number, c: Color, f: number) => { light[k * 3] += c.r * f; light[k * 3 + 1] += c.g * f; light[k * 3 + 2] += c.b * f }
  if (pools.length) {
    // How far every point is from the nearest glowing one: a sweep there and a sweep back.
    const far = new Float32Array(n).fill(1e6), from = new Uint8Array(n), pull = (k: number, q: number, w: number) => { const d = far[q] + w; if (d < far[k]) { far[k] = d; from[k] = from[q] } }
    for (let k = 0; k < n; k++) if (sea[k] > -999 && h[k] < sea[k]) { const i = pools.findIndex((p) => p.has(xs[k % N], xs[(k / N) | 0], sea[k])); if (i >= 0) { far[k] = 0; from[k] = i } }
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const a = i ? xs[i] - xs[i - 1] : 0, b = j ? xs[j] - xs[j - 1] : 0; if (a) pull(k, k - 1, a); if (b) { pull(k, k - N, b); if (a) pull(k, k - N - 1, Math.hypot(a, b)); if (i < T) pull(k, k - N + 1, Math.hypot(xs[i + 1] - xs[i], b)) } }
    for (let j = T, k = n - 1; j >= 0; j--) for (let i = T; i >= 0; i--, k--) { const a = i < T ? xs[i + 1] - xs[i] : 0, b = j < T ? xs[j + 1] - xs[j] : 0; if (a) pull(k, k + 1, a); if (b) { pull(k, k + N, b); if (a) pull(k, k + N + 1, Math.hypot(a, b)); if (i) pull(k, k + N - 1, Math.hypot(xs[i] - xs[i - 1], b)) } if (far[k] < BANK) { const f = 1 - far[k] / BANK, p = pools[from[k]]; add(k, p.color, p.power * f * f * f) } }
  }
  for (const e of embers) t.each(e.x - e.r, e.z - e.r, e.x + e.r, e.z + e.r, (k, x, z) => { const f = 1 - ((x - e.x) ** 2 + (z - e.z) ** 2) / (e.r * e.r); if (f > 0) add(k, e.color, e.power * f * f) })
  const d = t.shine; for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.sqrt(Math.min(1, light[k * 3 + c] / MOST)) * 255
  t.tMask.needsUpdate = true; t.uniforms.uShine.value = 1
}

/** A glowing place: where it is, and its light. */
export interface Glowing { at: Vector3; color: Color; power: number }
/** A lamp for everybody who plays here, that keeps to the nearest of many glowing places, so that people and things beside them are lit as well. */
export class NearLamp {
  private readonly lamps: (Glowing & { lamp?: Lamp; off: number })[] = []; private turn = 0
  /** find puts the glowing place nearest to somebody into out and gives back how far it is. */
  constructor(readonly g: Game, readonly range: number, readonly find: (who: Vector3, out: Glowing) => number) {}
  frame() {
    const { g, lamps, range: R } = this, { own } = g.render.eyes, look = this.turn++ % 9 === 0
    for (let i = 0; i < Math.max(own.length, lamps.length); i++) {
      const l = lamps[i] ??= { at: new Vector3(0, -99, 0), color: new Color(), power: 0, off: 99 }, eye = own[i]; if (!eye) l.off = 99; else if (look) l.off = this.find(g.players?.find((p) => p.local && p.entity?.alive && (own.length < 2 || p.camera === eye.rig))?.entity?.drawnAt ?? eye.at, l)
      const want = l.off < R ? 1 - l.off / R : 0; if (!want && !l.lamp) continue
      const x = l.lamp ??= g.light({ pos: [l.at.x, l.at.y, l.at.z], power: 0, range: R }); x._looks = true; if (want) { if (x.power < 0.02) x.pos.copy(l.at); else x.pos.lerp(l.at, 0.12) } x.color.lerp(l.color, x.power < 0.02 ? 1 : 0.1); x.power += (want * l.power - x.power) * 0.08; x.enabled = x.power > 0.02
    }
  }
  remove() { for (const l of this.lamps.splice(0)) l.lamp?.remove() }
}
/** A lake of fire, or a stretch of a stream: its middle, how high its surface lies, and how wide it is. */
export interface Hot { x: number; y: number; z: number; r: number }
/** The pieces of a large land have no room for that picture. There a wide lamp hangs over each of the few hot places that matter most to whoever looks: it lights the walls of a crater, the trees round it and a plane on its way across. */
export class HotLamps {
  private readonly lamps: { lamp: Lamp; spot?: Hot; much: number }[] = []; private turn = 0; private best: { spot: Hot; much: number }[] = []
  constructor(readonly g: Game, readonly color: Color, public spots: Hot[]) {}
  frame(eyes: readonly { x: number; y: number; z: number }[]) {
    const { g, lamps, spots, best } = this, most = g.render.quality.name === 'low' ? 3 : 5
    if (this.turn++ % 9 === 0) {
      best.length = 0; for (const spot of spots) { const far = 130 + spot.r * 6; let near = Infinity; for (const e of eyes) near = Math.min(near, (e.x - spot.x) ** 2 + (e.y - spot.y) ** 2 + (e.z - spot.z) ** 2); const much = 1 - Math.sqrt(near) / far; if (much > 0) best.push({ spot, much: Math.min(1, much * 2) }) }
      best.sort((a, b) => b.much * (20 + b.spot.r) - a.much * (20 + a.spot.r)); if (best.length > most) best.length = most
      for (const l of lamps) { const b = best.find((q) => q.spot === l.spot); l.much = b?.much ?? 0; if (!b && l.lamp.power < 0.02) l.spot = undefined } for (const b of best) if (!lamps.some((l) => l.spot === b.spot)) { let l = lamps.find((q) => !q.spot); if (!l) { if (lamps.length > most) continue; lamps.push(l = { lamp: g.light({ pos: [0, 0, 0], power: 0, color: this.color }), much: 0 }); l.lamp._looks = l.lamp._wide = true } const { x, y, z, r } = l.spot = b.spot; l.much = b.much; l.lamp.pos.set(x, y + 2 + r * 0.4, z); l.lamp.range = 16 + r * 2.6 }
    }
    for (const l of lamps) { const want = l.spot ? l.much * (1 + l.spot.r * 0.085) : 0; l.lamp.power += (want - l.lamp.power) * 0.08; l.lamp.enabled = l.lamp.power > 0.02 }
  }
  remove() { for (const l of this.lamps.splice(0)) l.lamp.remove() }
}
