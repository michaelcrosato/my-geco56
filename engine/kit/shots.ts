// Everything that flies without a model of its own, drawn together: streaks of light that turn towards the eye, one draw call for hundreds.
import { DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Color } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { LIGHT } from './garage/bodyshop'

/** A shot as the layer sees it. */
export interface Streak extends Entity { _glow: Color; _thick: number; _long: number }
export class Streaks {
  readonly list: Streak[] = []; private mesh?: Mesh<InstancedBufferGeometry, ShaderMaterial>; private a!: InstancedBufferAttribute; private b!: InstancedBufferAttribute; private c!: InstancedBufferAttribute; private room = 0
  constructor(readonly g: Game) {}
  private grow(n: number) {
    this.room = Math.max(64, n * 2); this.mesh?.geometry.dispose(); const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const make = (k: string) => { const a = new InstancedBufferAttribute(new Float32Array(this.room * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(k, a); return a }; this.a = make('head'); this.b = make('tail'); this.c = make('hue')
    if (this.mesh) { this.mesh.geometry = g; return }
    this.mesh = new Mesh(g, new ShaderMaterial({
      ...LIGHT, name: 'shots', side: DoubleSide, uniforms: { uPixel: { value: 0.001 } },
      // Seen from the side a line, from behind a ball: the ends always stand off by the thickness, and far ones never get thinner than a pixel.
      vertexShader: /* glsl */`attribute vec4 head, tail, hue; uniform float uPixel; varying vec2 vQ; varying vec4 vC; varying float vL;
void main() { vec4 h = viewMatrix * vec4( head.xyz, 1.0 ), t = viewMatrix * vec4( tail.xyz, 1.0 ); float near = -0.3; if ( t.z > near && h.z < near ) t = mix( h, t, ( near - h.z ) / ( t.z - h.z ) ); else if ( h.z > near && t.z < near ) h = mix( t, h, ( near - t.z ) / ( h.z - t.z ) );
  vec2 d = h.xy / -h.z - t.xy / -t.z; float l = length( d ); d = l > 1e-5 ? d / l : vec2( 0.0, 1.0 ); vec4 p = position.y > 0.5 ? h : t; float w = head.w * 3.0, thin = -p.z * uPixel * 2.6, k = max( w, thin ); p.xy += ( vec2( -d.y, d.x ) * position.x + d * ( position.y * 2.0 - 1.0 ) ) * k;
  vL = l * max( 0.1, -p.z ) / k; vQ = vec2( position.x, position.y * ( vL + 2.0 ) - 1.0 ); vC = vec4( hue.rgb, hue.a * min( 1.0, 0.35 + 0.65 * w / thin ) * smoothstep( 0.2, 2.5, -p.z ) ); gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */`varying vec2 vQ; varying vec4 vC; varying float vL;
void main() { float y = vQ.y < 0.0 ? vQ.y : max( 0.0, vQ.y - vL ), r = length( vec2( vQ.x, y ) ); if ( r > 1.0 ) discard; float along = vL > 0.05 ? clamp( vQ.y / vL, 0.0, 1.0 ) : 1.0, fade = 0.12 + 0.88 * along * along, body = exp( -r * r * 7.0 ) - 0.0009, core = smoothstep( 0.34, 0.12, r );
  gl_FragColor = vec4( ( vC.rgb * body * 2.4 + mix( vC.rgb, vec3( 1.0 ), 0.72 ) * core * 3.6 ) * fade * vC.a, 0.0 ); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.name = 'shots'; this.mesh.renderOrder = 6; this.mesh.userData.noCollide = true
  }
  /** There, but empty: its shader is made with the scene, not with the first shot. */ ready() { if (!this.mesh) this.grow(1); this.mesh!.visible = false; this.g.scene.add(this.mesh!) }
  frame(alpha: number) {
    const L = this.list; let n = 0; for (let i = L.length - 1; i >= 0; i--) if (!L[i].alive) { L[i] = L[L.length - 1]; L.pop() }
    if (!L.length) { if (this.mesh) this.mesh.visible = false; return } if (L.length > this.room) this.grow(L.length)
    const A = this.a.array as Float32Array, B = this.b.array as Float32Array, C = this.c.array as Float32Array
    for (const s of L) {
      const v = s.vel, speed = v.length() || 1, k = s._jump ? 1 : alpha, x = s._p0.x + (s.pos.x - s._p0.x) * k, y = s._p0.y + (s.pos.y - s._p0.y) * k, z = s._p0.z + (s.pos.z - s._p0.z) * k, len = Math.min(s._long, speed * Math.max(0, s.age - (1 - k) / 60)) / speed, o = n++ * 4
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = s._thick * s.scale.x; B[o] = x - v.x * len; B[o + 1] = y - v.y * len; B[o + 2] = z - v.z * len; C[o] = s._glow.r; C[o + 1] = s._glow.g; C[o + 2] = s._glow.b; C[o + 3] = s.visible ? 1 : 0
    }
    const m = this.mesh!, r = this.g.render; if (m.parent !== this.g.scene) this.g.scene.add(m); m.visible = true; m.geometry.instanceCount = n; m.material.uniforms.uPixel.value = 2 * Math.tan(r.rigs[0].three.fov * Math.PI / 360) / Math.max(200, r.height)
    for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
  }
  clear() { this.list.length = 0; this.mesh?.removeFromParent() }
}
