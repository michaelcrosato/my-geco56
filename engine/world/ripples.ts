// Rings and wakes: a small pond of real waves, worked out by the graphics card, that follows the action.
import { Vector2, Vector4, type Texture } from 'three'
import type { Game } from '../game'
import type { Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import { effect } from '../render/passes'
import { face } from '../render/pipeline'
import type { Water } from './water'

const N = 256, SIZE = 52, MAX = 8
/** Keeps a square of water around the camera's subject moving. */
export class Ripples {
  private at?: [Sheet, Sheet]; private fx?: Shader; private n = 0; private cx = 0; private cz = 0; private idle = 9; private acc = 0; private was = new WeakMap<object, { x: number; z: number }>()
  private drops: Vector4[] = Array.from({ length: MAX }, () => new Vector4()); private extra: [number, number, number, number][] = []
  constructor(readonly g: Game) {}
  /** A drop at x, z: radius in metres, strength about 0..1. */
  add(x: number, z: number, r = 0.4, power = 0.5) { if (this.extra.length < 16) this.extra.push([x, z, r, power]) }
  get texture(): Texture | null { return this.at && this.idle < 3 ? this.at[this.n] : null }
  /** The square it covers: middle x, z, 1 / size, on. */
  readonly box = new Vector4()
  frame(waters: Water[], dt: number) {
    const g = this.g, { pipeline, gpu } = g.render; if (g.render.quality.name === 'low' || !waters.some((w) => w.alive && w.look.ripple > 0)) return this.clear()
    const at = this.at ??= [0, 1].map(() => gpu.pictures.sheet('rings', N, N, 'rgba16float')) as [Sheet, Sheet]; let rings = this.fx; if (!rings) { rings = this.fx = effect('rings', WAVE, { tWas: { value: at[0] }, uDrop: { value: this.drops }, uShift: { value: new Vector2() }, uMid: { value: new Vector4() } }); void pipeline.ahead([rings], face(at[0])) /* ready before anybody falls in */ }
    const eye = g.render.rigs[0].three.position, who = g.players?.find((p) => p.local && p.entity?.alive)?.entity, fx = who?._ob.position.x ?? eye.x, fz = who?._ob.position.z ?? eye.z; let n = 0
    for (const d of this.drops) d.w = 0
    for (const e of g.entities) {
      if (n >= MAX) break; if (!e.alive || !(e.body?.kind === 'dynamic' || e.body?.kind === 'kinematic' || (e as any).mover || g.players?.some((p) => p.entity === e))) continue
      const p = e._ob.position; if (Math.abs(p.x - fx) > SIZE * 0.46 || Math.abs(p.z - fz) > SIZE * 0.46) continue
      const h = g.water.height(p.x, p.z), r = Math.min(2.2, Math.max(0.28, (e as any).radius ?? (e as any).r ?? 0.4)), tall = (e as any).height ?? r * 2; if (h === -Infinity || p.y > h + 0.35 || p.y + tall < h - 0.2) { this.was.delete(e); continue }
      const w = this.was.get(e), v = w ? Math.hypot(p.x - w.x, p.z - w.z) / Math.max(dt, 1e-3) : 0; this.was.set(e, { x: p.x, z: p.z }); if (v > 0.15) this.drops[n++].set(p.x, p.z, r * 0.9 + 0.12, Math.min(1, v * 0.13))
    }
    while (this.extra.length && n < MAX) { const d = this.extra.shift()!; this.drops[n++].set(d[0], d[1], d[2], d[3]) }
    this.idle = n ? 0 : this.idle + dt; if (this.idle > 3) { this.box.w = 0; return }
    const cell = SIZE / N, x = Math.round(fx / cell) * cell, z = Math.round(fz / cell) * cell, u = rings.uniforms; this.acc = Math.min(this.acc + dt, 0.06)
    for (let k = 0; this.acc >= 1 / 60; k++) { this.acc -= 1 / 60; u.uShift.value.set(k ? 0 : (x - this.cx) / SIZE, k ? 0 : (z - this.cz) / SIZE); if (!k) { this.cx = x; this.cz = z } u.uMid.value.set(x, z, SIZE, this.fresh ? 0 : 1); this.fresh = false; u.tWas.value = at[this.n]; pipeline.paint(rings, at[this.n ^= 1]) }
    this.box.set(this.cx, this.cz, 1 / SIZE, 1)
  }
  /** What it knew of the water is of no use any more. */ private fresh = true
  clear() { this.idle = 9; this.box.w = 0; this.extra.length = 0; this.fresh = true }
}
/** Height in red, height a moment ago in green, foam in blue. uMid: middle, size, and 0 to begin with calm water. */
const WAVE = /* wgsl */`
fn at(q: vec2f) -> vec4f { return select(vec4f(0), textureSampleLevel(tWas, tWasS, q, 0), all(q == saturate(q))) * m.uMid.w; }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let q = uv + m.uShift; let e = vec2f(1.0 / ${N}.0, 0); let c = at(q); let s = at(q + e).r + at(q - e).r + at(q + e.yx).r + at(q - e.yx).r; let p = (uv - 0.5) * m.uMid.z + m.uMid.xy;
  var h = mix((s * 0.5 - c.g) * 0.984, s * 0.25, 0.03); var foam = c.b * 0.968;
  for (var i = 0; i < ${MAX}; i++) { let d = m.uDrop[i]; if (d.w > 0.0) { let r = length(p - d.xy) / d.z; h -= exp(-r * r * 1.6) * d.w * 0.1; foam = max(foam, smoothstep(1.35, 0.3, r) * smoothstep(0.15, 0.9, d.w) * 0.85); } }
  let rim = smoothstep(vec2f(0), vec2f(0.06), min(uv, 1.0 - uv)); return vec4f(vec3f(h, c.r, foam) * rim.x * rim.y, 1);
}`
