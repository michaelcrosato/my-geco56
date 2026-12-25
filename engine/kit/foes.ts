// What foes show about themselves from above: a thin ring in their colour, a bar when they are hurt and signs over their heads,
// and all of it still seen through trees and towers.
import { CanvasTexture, DoubleSide, DynamicDrawUsage, GreaterDepth, InstancedBufferAttribute, InstancedBufferGeometry, LessEqualDepth, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Color } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { toColor } from '../core/math'

/** Small pictures for traits, as paths in a 24 × 24 box. */
export const SIGNS: Record<string, string> = {
  armour: 'M12 1.5 21 5v6.6c0 5.4-3.7 9.2-9 10.9-5.3-1.700-9-5.500-9-10.900V5z', fast: 'M3 4l8 8-8 8h4.600l8-8-8-8zM11.400 4l8 8-8 8H16l8-8-8-8z', flying: 'M12 9C9.500 4.500 5 3 0.800 3.500c.3 3 1.300 5 2.900 6.300-.3 1.900.5 3.700 2.300 4.900.2 2 1.900 3.700 4.500 4.300L12 21l1.500-2c2.600-.6 4.300-2.300 4.500-4.300 1.800-1.200 2.600-3 2.300-4.900 1.600-1.300 2.600-3.300 2.900-6.300C19 3 14.500 4.500 12 9z',
  boss: 'M2 7l5 4 5-8 5 8 5-4-2.200 12H4.200zM4.200 20.500h15.600V23H4.200z', healer: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z', stubborn: 'M12 1a9 9 0 0 0-9 9v12.500l3-2.500 3 2.500 3-2.500 3 2.500 3-2.500 3 2.500V10a9 9 0 0 0-9-9zM8.500 8a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600zm7 0a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600z', splits: 'M7 3a5 5 0 1 1 0 10A5 5 0 0 1 7 3zm10 8a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
}
export const SIGN_COLORS: Record<string, string> = { armour: '#dfe6ee', fast: '#ffe14a', flying: '#9fe4ff', boss: '#ffcf3f', healer: '#7ff08a', stubborn: '#d8c8ff', splits: '#b8f06a' }
export const signSvg = (n: string) => `<svg viewBox="0 0 24 24" fill="${SIGN_COLORS[n]}" aria-hidden="true"><path d="${SIGNS[n]}"/></svg>`
const NAMES = Object.keys(SIGNS); let atlas: CanvasTexture | undefined
function signs() {
  if (atlas) return atlas; const c = document.createElement('canvas'), S = 64; c.width = S * 8; c.height = S; const x = c.getContext('2d')!
  NAMES.forEach((n, i) => { x.save(); x.translate(i * S, 0); x.fillStyle = 'rgba(16,20,28,.92)'; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, 7); x.fill(); x.translate(S * 0.2, S * 0.2); x.scale(S * 0.6 / 24, S * 0.6 / 24); x.fillStyle = SIGN_COLORS[n]; x.fill(new Path2D(SIGNS[n])); x.restore() }); atlas = new CanvasTexture(c); atlas.colorSpace = SRGBColorSpace; return atlas
}
interface Marked { e: Entity; color: Color; r: number; signs: [number, number]; /** Metres it flies above the ground. */ fly: number; tall: number; /** Health as shown: it follows. */ late: number; thick: number }
const MOST = 160
/** Draws the marks of all foes together: five draw calls, however many there are. */
export class Marks {
  /** Whose health is shown large at the top: there is no second bar over the head. */ chief?: Entity
  private list: Marked[] = []; private a: InstancedBufferAttribute; private b: InstancedBufferAttribute; private c: InstancedBufferAttribute; private meshes: Mesh<InstancedBufferGeometry, ShaderMaterial>[] = []
  constructor(readonly g: Game) {
    const make = () => { const x = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); x.setUsage(DynamicDrawUsage); return x }; this.a = make(); this.b = make(); this.c = make(); const plane = new PlaneGeometry(2, 2), geo = new InstancedBufferGeometry(); geo.index = plane.index; geo.setAttribute('position', plane.attributes.position); geo.setAttribute('uv', plane.attributes.uv); geo.setAttribute('iAt', this.a); geo.setAttribute('iHue', this.b); geo.setAttribute('iSay', this.c); geo.instanceCount = 0
    const uniforms = { uPixel: { value: 0.001 }, uNight: { value: 0 }, tSigns: { value: signs() } }, add = (name: string, vertexShader: string, fragmentShader: string, far: boolean, order: number) => { const m = new Mesh(geo, new ShaderMaterial({ name, uniforms: { ...uniforms, uSeen: { value: far ? 0.08 : 1 } }, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthFunc: far ? GreaterDepth : LessEqualDepth, side: DoubleSide, toneMapped: false })); m.frustumCulled = false; m.renderOrder = order; m.name = name; m.userData.noCollide = m.userData.noRoof = true; g.scene.add(m); this.meshes.push(m) }
    add('foe backs', BACK_V, BACK_F, false, 1); for (const far of [true, false]) add('foe rings', RING_V, RING_F, far, far ? 5 : 2); add('foe bars', BAR_V, BAR_F, false, 7); this.meshes[3].material.depthTest = false; this.uniforms = uniforms; g.onEnd(() => { geo.dispose(); for (const m of this.meshes) m.material.dispose() })
  }
  private uniforms: { uPixel: { value: number }; uNight: { value: number } }
  add(e: Entity, o: { color: string; r: number; signs: string[]; fly?: number; tall: number; boss?: boolean }) { const at = o.signs.map((s) => NAMES.indexOf(s)).filter((i) => i >= 0); this.list.push({ e, color: toColor(o.color).clone(), r: o.r, signs: [at[0] ?? -1, at[1] ?? -1], fly: o.fly ?? 0, tall: o.tall, late: 1, thick: o.boss ? 1.5 : 1 }) }
  frame(dt: number) {
    const L = this.list; let n = 0; for (let i = L.length - 1; i >= 0; i--) if (!L[i].e.alive) { L[i] = L[L.length - 1]; L.pop() }
    const A = this.a.array as Float32Array, B = this.b.array as Float32Array, C = this.c.array as Float32Array
    for (const m of L) { if (n >= MOST) break; const p = m.e._ob.position, k = n++ * 4, hp = m.e.maxHp > 0 && m.e !== this.chief && !this.g.hud.chiefly(m.e) ? m.e.hp / m.e.maxHp : 1; m.late += (hp - m.late) * Math.min(1, dt * 7); A[k] = p.x; A[k + 1] = p.y - m.fly; A[k + 2] = p.z; A[k + 3] = m.r; B[k] = m.color.r; B[k + 1] = m.color.g; B[k + 2] = m.color.b; B[k + 3] = m.late; C[k] = m.signs[0]; C[k + 1] = m.signs[1]; C[k + 2] = m.fly + m.tall + 0.16; C[k + 3] = m.thick }
    for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true } this.meshes[0].geometry.instanceCount = n; for (const m of this.meshes) m.visible = n > 0; const r = this.g.render; this.uniforms.uPixel.value = 2 * Math.tan(r.rigs[0].three.fov * Math.PI / 360) / Math.max(200, r.height); this.uniforms.uNight.value = Math.min(1, this.g.sky.now.dark * 1.3)
  }
}
/** A soft shade right behind the body, light by night: the foe is cut out from whatever lies there. */
const BACK_V = /* glsl */`attribute vec4 iAt, iHue, iSay; varying vec2 vQ; varying vec4 vHue; void main() { float h = iSay.z - 0.16; vec4 c = viewMatrix * vec4( iAt.x, iAt.y + h - iAt.w * 0.9, iAt.z, 1.0 ), b = projectionMatrix * vec4( c.xyz * ( 1.0 + iAt.w * 0.9 / length( c.xyz ) ), 1.0 ); vQ = position.xy; vHue = iHue; gl_Position = projectionMatrix * ( c + vec4( position.xy * vec2( 2.1, 2.2 ) * iAt.w, 0.0, 0.0 ) ); gl_Position.z = b.z / b.w * gl_Position.w; }`
const BACK_F = /* glsl */`varying vec2 vQ; varying vec4 vHue; uniform float uNight; void main() { float r = length( vQ ), a = ( 1.0 - smoothstep( 0.42, 1.0, r ) ) * mix( 0.5, 0.42, uNight ); if ( a < 0.01 ) discard; gl_FragColor = vec4( mix( vec3( 0.008, 0.012, 0.02 ), vHue.rgb * 0.45 + 0.1, uNight ), a ); }`
const RING_V = /* glsl */`attribute vec4 iAt, iHue, iSay; varying vec2 vQ; varying vec4 vHue; varying vec2 vSay; void main() { vQ = position.xy * 1.15; vHue = iHue; vSay = vec2( iSay.w, iSay.z ); vec4 p = viewMatrix * vec4( iAt.xyz + vec3( position.x, 0.0, position.y ) * iAt.w * 1.15, 1.0 ); p.xyz *= 0.997; gl_Position = projectionMatrix * p; }`
const RING_F = /* glsl */`varying vec2 vQ; varying vec4 vHue; varying vec2 vSay; uniform float uSeen;
void main() { float r = length( vQ ), w = fwidth( r ) * 1.2, a = atan( vQ.x, vQ.y ) / 6.28318 + 0.5, in0 = 1.0 - 0.13 * vSay.x; float ring = smoothstep( in0 - w, in0, r ) * ( 1.0 - smoothstep( 1.0, 1.0 + w, r ) ), rim = smoothstep( in0 - 0.045 - w, in0 - 0.045, r ) * ( 1.0 - smoothstep( 1.045, 1.045 + w, r ) );
  float full = step( a, vHue.a ); vec3 c = mix( vec3( 0.006, 0.007, 0.012 ), vHue.rgb * mix( 0.14, 1.5, full ), ring ); float al = max( rim * 0.55, max( ring * mix( 0.62, 1.0, step( 1.2, vSay.x ) ), ( 1.0 - smoothstep( 0.2, 1.0, r ) ) * 0.45 ) ); if ( al < 0.01 ) discard; gl_FragColor = vec4( c, al * uSeen ); }`
const BAR_V = /* glsl */`attribute vec4 iAt, iHue, iSay; uniform float uPixel; varying vec2 vQ; varying vec4 vHue; varying vec2 vSay; varying float vCut; void main() { vec4 p = viewMatrix * vec4( iAt.x, iAt.y + iSay.z, iAt.z, 1.0 ); float n = step( 0.0, iSay.x ) + step( 0.0, iSay.y ), hurt = step( iHue.a, 0.995 ), s = max( 0.5, 21.0 * uPixel * -p.z ) * mix( 1.0, 1.45, step( 1.2, iSay.w ) ); vQ = position.xy * vec2( 1.0, 0.6 ); vHue = iHue; vSay = iSay.xy; vCut = hurt; p.xy += vQ * s + vec2( 0.0, s * 0.35 ); gl_Position = projectionMatrix * p; if ( n + hurt < 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`
const BAR_F = /* glsl */`varying vec2 vQ; varying vec4 vHue; varying vec2 vSay; varying float vCut; uniform sampler2D tSigns;
vec4 sign1( float i, vec2 at ) { vec2 q = ( vQ - at ) / 0.52 + 0.5; if ( i < -0.5 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 ) return vec4( 0.0 ); return texture2D( tSigns, vec2( ( i + q.x ) / 8.0, q.y ) ); }
void main() { vec4 o = vec4( 0.0 ); float w = fwidth( vQ.y ), y = abs( vQ.y + 0.46 ), box = ( 1.0 - smoothstep( 0.13 - w, 0.13, y ) ) * step( abs( vQ.x ), 0.96 ) * vCut, bar = ( 1.0 - smoothstep( 0.085 - w, 0.085, y ) ) * step( abs( vQ.x ), 0.91 ), k = step( ( vQ.x + 0.91 ) / 1.82, vHue.a );
  o = mix( vec4( 0.006, 0.007, 0.012, 0.9 ), vec4( mix( vec3( 0.95, 0.06, 0.03 ), vec3( 0.12, 0.85, 0.1 ), smoothstep( 0.25, 0.7, vHue.a ) ), 1.0 ), bar * k ) * box; float two = step( -0.5, vSay.y ); vec4 a = sign1( vSay.x, vec2( -0.27 * two, 0.08 ) ), b = sign1( vSay.y, vec2( 0.27, 0.08 ) ); o = mix( o, vec4( a.rgb, 1.0 ), a.a ); o = mix( o, vec4( b.rgb, 1.0 ), b.a ); if ( o.a < 0.02 ) discard; gl_FragColor = o; }`
