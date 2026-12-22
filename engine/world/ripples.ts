// Rings and wakes: a small pond of real waves, worked out by the graphics card, that follows the action.
import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, RGBAFormat, Vector2, Vector4, WebGLRenderTarget, type Texture } from 'three'
import type { Game } from '../game'
import { Pass } from './bake'
import type { Water } from './water'

const N = 256, SIZE = 52, MAX = 8, _s = new Vector4()
/** Keeps a square of water around the camera's subject moving. Rain and splashes may add drops with add(). */
export class Ripples {
  private at?: [WebGLRenderTarget, WebGLRenderTarget]; private pass?: Pass; private n = 0; private cx = 0; private cz = 0; private idle = 9; private acc = 0; private was = new WeakMap<object, { x: number; z: number }>()
  private drops: Vector4[] = Array.from({ length: MAX }, () => new Vector4()); private extra: [number, number, number, number][] = []
  constructor(readonly g: Game) {}
  /** A drop at x, z: radius in metres, strength about 0..1. */
  add(x: number, z: number, r = 0.4, power = 0.5) { this.extra.push([x, z, r, power]) }
  get texture(): Texture | null { return this.at && this.idle < 3 ? this.at[this.n].texture : null }
  /** The square it covers: middle x, z, 1 / size, on. */
  readonly box = new Vector4()
  frame(waters: Water[], dt: number) {
    const g = this.g; if (g.render.quality.name === 'low' || !waters.some((w) => w.alive && w.look.ripple > 0)) return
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
    if (!this.at) { const t = () => new WebGLRenderTarget(N, N, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping }); this.at = [t(), t()]; this.pass = new Pass(g, WAVE, { tWas: { value: null }, uDrop: { value: this.drops }, uShift: { value: new Vector2() }, uMid: { value: new Vector4() } }) }
    const cell = SIZE / N, x = Math.round(fx / cell) * cell, z = Math.round(fz / cell) * cell, u = this.pass!.uniforms; this.acc = Math.min(this.acc + dt, 0.06)
    for (let k = 0; this.acc >= 1 / 60; k++) { this.acc -= 1 / 60; u.uShift.value.set(k ? 0 : (x - this.cx) / SIZE, k ? 0 : (z - this.cz) / SIZE); if (!k) { this.cx = x; this.cz = z } u.uMid.value.set(x, z, SIZE, 0); u.tWas.value = this.at[this.n].texture; this.n ^= 1; this.pass!.run(this.at[this.n]) }
    this.box.set(this.cx, this.cz, 1 / SIZE, 1); void _s
  }
  clear() { this.idle = 9; this.box.w = 0; this.extra.length = 0; if (this.at) { const gl = this.g.render.gl, was = gl.getRenderTarget(); for (const t of this.at) { gl.setRenderTarget(t); gl.setClearColor(0, 0); gl.clear() } gl.setRenderTarget(was) } }
}
const WAVE = /* glsl */`uniform sampler2D tWas; uniform vec4 uDrop[ ${MAX} ]; uniform vec2 uShift; uniform vec4 uMid;
vec4 at( vec2 q ) { return q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ? vec4( 0.0 ) : texture( tWas, q ); }
void main() { vec2 q = vUv + uShift; float e = 1.0 / ${N}.0; vec4 c = at( q ); float s = at( q + vec2( e, 0 ) ).r + at( q - vec2( e, 0 ) ).r + at( q + vec2( 0, e ) ).r + at( q - vec2( 0, e ) ).r;
  float h = ( s * 0.5 - c.g ) * 0.984, foam = c.b * 0.982; h = mix( h, s * 0.25, 0.03 ); vec2 p = ( vUv - 0.5 ) * uMid.z + uMid.xy;
  for ( int i = 0; i < ${MAX}; i ++ ) { vec4 d = uDrop[ i ]; if ( d.w <= 0.0 ) continue; float r = length( p - d.xy ) / d.z, k = exp( - r * r * 1.6 ); h -= k * d.w * 0.1; foam = max( foam, smoothstep( 1.5, 0.6, r ) * smoothstep( 0.12, 0.7, d.w ) ); }
  vec2 b = smoothstep( vec2( 0.0 ), vec2( 0.06 ), vUv ) * smoothstep( vec2( 0.0 ), vec2( 0.06 ), 1.0 - vUv ); float edge = b.x * b.y; o = vec4( h * edge, c.r * edge, foam * edge, 1.0 ); }`
