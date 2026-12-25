// What foes show about themselves from above: a thin ring in their colour, a bar when they are hurt and signs over their heads,
// and all of it still seen through trees and towers.
import { CanvasTexture, DoubleSide, DynamicDrawUsage, FrontSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, SRGBColorSpace, type Color } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { toColor } from '../core/math'
import { Shader, type ShaderOptions } from '../gpu/shader'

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
/** Draws the marks of all foes together: three draw calls, however many there are. */
export class Marks {
  /** Whose health is shown large at the top: there is no second bar over the head. */ chief?: Entity
  private list: Marked[] = []; private a: InstancedBufferAttribute; private b: InstancedBufferAttribute; private c: InstancedBufferAttribute; private meshes: Mesh<InstancedBufferGeometry, Shader>[] = []
  constructor(readonly g: Game) {
    const make = () => { const x = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); x.setUsage(DynamicDrawUsage); return x }; this.a = make(); this.b = make(); this.c = make(); const plane = new PlaneGeometry(2, 2), geo = new InstancedBufferGeometry(); geo.index = plane.index; geo.setAttribute('position', plane.attributes.position); geo.setAttribute('at', this.a); geo.setAttribute('hue', this.b); geo.setAttribute('say', this.c); geo.instanceCount = 0
    const uniforms = this.uniforms, add = (name: string, code: string, order: number, o: Partial<ShaderOptions> = {}) => { const m = new Mesh(geo, new Shader({ name, code: FOE + code, uniforms, transparent: true, depthWrite: false, side: DoubleSide, ...o })); m.frustumCulled = false; m.renderOrder = order; m.name = name; m.userData.noCollide = m.userData.noRoof = true; g.scene.add(m); this.meshes.push(m) }
    add('foe backs', BACK, 1, { depthTest: false }); add('foe rings', RING, 2, { depthTest: false, side: FrontSide }); add('foe bars', BAR, 7, { depthTest: false }); g.onEnd(() => { geo.dispose(); for (const m of this.meshes) m.material.dispose() })
  }
  private uniforms = { uPixel: { value: 0.001 }, uNight: { value: 0 }, tSigns: { value: signs() } }
  add(e: Entity, o: { color: string; r: number; signs: string[]; fly?: number; tall: number; boss?: boolean }) { const at = o.signs.map((s) => NAMES.indexOf(s)).filter((i) => i >= 0); this.list.push({ e, color: toColor(o.color).clone(), r: o.r, signs: [at[0] ?? -1, at[1] ?? -1], fly: o.fly ?? 0, tall: o.tall, late: 1, thick: o.boss ? 1.5 : 1 }) }
  frame(dt: number) {
    const L = this.list; let n = 0; for (let i = L.length - 1; i >= 0; i--) if (!L[i].e.alive) { L[i] = L[L.length - 1]; L.pop() }
    const A = this.a.array as Float32Array, B = this.b.array as Float32Array, C = this.c.array as Float32Array
    for (const m of L) { if (n >= MOST) break; const p = m.e._ob.position, k = n++ * 4, hp = m.e.maxHp > 0 && m.e !== this.chief && !this.g.hud.chiefly(m.e) ? m.e.hp / m.e.maxHp : 1; m.late += (hp - m.late) * Math.min(1, dt * 7); A[k] = p.x; A[k + 1] = p.y - m.fly; A[k + 2] = p.z; A[k + 3] = m.r; B[k] = m.color.r; B[k + 1] = m.color.g; B[k + 2] = m.color.b; B[k + 3] = m.late; C[k] = m.signs[0]; C[k + 1] = m.signs[1]; C[k + 2] = m.fly + m.tall + 0.16; C[k + 3] = m.thick }
    for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true } this.meshes[0].geometry.instanceCount = n; for (const m of this.meshes) m.visible = n > 0; const r = this.g.render; this.uniforms.uPixel.value = 2 * Math.tan(r.rigs[0].three.fov * Math.PI / 360) / Math.max(200, r.height); this.uniforms.uNight.value = Math.min(1, this.g.sky.now.dark * 1.3)
  }
}
/** at: its place on the ground and the size of its ring; hue: its colour and its health; say: two signs or -1, how high they hang, how thick the ring is. */
const FOE = /* wgsl */`#include globals, maths, behind
struct In { position: vec3f, at: vec4f, hue: vec4f, say: vec4f }
`
/** A soft shade on what lies behind the body and on the ground round it, light by night: the foe stands out there. Never on the foe itself, nor on what stands before it. Like all these marks it lets three quarters of the picture through. */
const BACK = /* wgsl */`
struct Vary { q: vec2f, at: vec3f, @flat color: vec3f, @flat foot: vec4f }
@vertex fn corner(in: In) -> Vary { let e = g.view * vec4f(in.at.x, in.at.y + in.say.z - 0.16 - in.at.w * 0.9, in.at.z, 1) + vec4f(in.position.xy * vec2f(2.1, 2.2) * in.at.w, 0, 0); return Vary(g.proj * e, in.position.xy, (g.toWorld * e).xyz, in.hue.rgb, in.at); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let p = (behindPlace(v.clip, v.at) - v.foot.xyz) / v.foot.w; let ground = smoothstep(0.2, 0.06, p.y) * mix(smoothstep(0.85, 1.05, length(p.xz)), 1.0, m.uNight); // by day the ring brings a shade of its own
  let a = (1.0 - smoothstep(0.42, 1.0, length(v.q))) * mix(0.25, 0.22, m.uNight) * max(ground, smoothstep(0.7, 1.1, dot(p.xz, normalize(g.look.xz + 1e-4)))); if (a < 0.01) { discard; }
  return vec4f(mix(vec3f(0.008, 0.012, 0.02), v.color * 0.45 + 0.1, m.uNight), a);
}`
/** Its ring, as full as its health. What stands before it hides it, almost. */
const RING = /* wgsl */`
struct Vary { q: vec2f, @flat hue: vec4f, @flat thick: f32, at: vec3f }
@vertex fn corner(in: In) -> Vary { let q = in.position.xy * vec2f(1.15, -1.15); let w = in.at.xyz + vec3f(q.x, 0, q.y) * in.at.w; return Vary(g.viewProj * vec4f(w, 1), q, in.hue, in.say.w, w); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.q); let w = fwidth(r) * 1.2; let a = atan2(v.q.x, v.q.y) / (2.0 * PI) + 0.5; let inner = 1.0 - 0.13 * v.thick; let ring = smoothstep(inner - w, inner, r) * (1.0 - smoothstep(1.0, 1.0 + w, r)); let rim = smoothstep(inner - 0.045 - w, inner - 0.045, r) * (1.0 - smoothstep(1.045, 1.045 + w, r));
  let c = mix(vec3f(0.006, 0.007, 0.012), v.hue.rgb * select(0.14, 1.5, a <= v.hue.a), ring); let seen = mix(1.0, 0.08, smoothstep(0.06, 0.12, standsOut(v.clip, v.at, vec3f(0, 1, 0))));
  let al = max(rim * 0.55, max(ring * select(0.62, 1.0, v.thick >= 1.2), (1.0 - smoothstep(0.7, 1.0, r)) * 0.22 * (1.0 - m.uNight))); if (al < 0.01) { discard; } return vec4f(c, al * seen);
}`
/** The bar of who is hurt, and the signs of what it can do. */
const BAR = /* wgsl */`
struct Vary { q: vec2f, @flat health: f32, @flat signs: vec2f, @flat hurt: f32 }
@vertex fn corner(in: In) -> Vary {
  var p = g.view * vec4f(in.at.x, in.at.y + in.say.z, in.at.z, 1); let hurt = step(in.hue.a, 0.995); let s = max(0.5, 21.0 * m.uPixel * -p.z) * select(1.0, 1.45, in.say.w >= 1.2); let q = in.position.xy * vec2f(1.0, 0.6); p += vec4f(q * s + vec2f(0, s * 0.35), 0, 0);
  return Vary(select(vec4f(2, 2, 2, 1), g.proj * p, hurt > 0.5 || max(in.say.x, in.say.y) >= 0.0), q, in.hue.a, in.say.xy, hurt);
}
fn sign1(i: f32, at: vec2f, q: vec2f) -> vec4f { let p = (q - at) / 0.52 + 0.5; let c = textureSample(tSigns, tSignsS, vec2f((i + saturate(p.x)) / 8.0, p.y)); return select(vec4f(0), vec4f(c.rgb, c.a), i > -0.5 && all(p == saturate(p))); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let w = fwidth(v.q.y); let y = abs(v.q.y + 0.46); let box = (1.0 - smoothstep(0.13 - w, 0.13, y)) * step(abs(v.q.x), 0.96) * v.hurt; let bar = (1.0 - smoothstep(0.085 - w, 0.085, y)) * step(abs(v.q.x), 0.91) * step((v.q.x + 0.91) / 1.82, v.health);
  var o = mix(vec4f(0.006, 0.007, 0.012, 0.9), vec4f(mix(vec3f(0.95, 0.06, 0.03), vec3f(0.12, 0.85, 0.1), smoothstep(0.25, 0.7, v.health)), 1), bar) * box;
  let two = step(-0.5, v.signs.y); let a = sign1(v.signs.x, vec2f(-0.27 * two, 0.08), v.q); let b = sign1(v.signs.y, vec2f(0.27, 0.08), v.q); o = mix(o, vec4f(a.rgb, 1), a.a); o = mix(o, vec4f(b.rgb, 1), b.a); if (o.a < 0.02) { discard; } return o;
}`
