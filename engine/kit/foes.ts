// What foes show about themselves from above: a thin ring in their colour, a bar when they are hurt and signs over their heads, and all of it still seen through trees and
// towers. Where many of a kind stand together their rings run into one, as drops do, and instead of bars upon bars there is one for all of them, with their number.
import { CanvasTexture, DoubleSide, DynamicDrawUsage, FrontSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, SRGBColorSpace, Vector3, type Color } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { damp, toColor } from '../core/math'
import { Shader, type ShaderOptions } from '../gpu/shader'

/** Small pictures for traits, as paths in a 24 × 24 box. */
export const SIGNS: Record<string, string> = {
  armour: 'M12 1.5 21 5v6.6c0 5.4-3.7 9.2-9 10.9-5.3-1.700-9-5.500-9-10.900V5z', fast: 'M3 4l8 8-8 8h4.600l8-8-8-8zM11.400 4l8 8-8 8H16l8-8-8-8z', flying: 'M12 9C9.500 4.500 5 3 0.800 3.500c.3 3 1.300 5 2.900 6.300-.3 1.900.5 3.700 2.300 4.900.2 2 1.900 3.700 4.500 4.300L12 21l1.500-2c2.600-.6 4.300-2.300 4.500-4.300 1.800-1.200 2.600-3 2.300-4.900 1.600-1.300 2.600-3.300 2.900-6.300C19 3 14.500 4.500 12 9z',
  marked: 'M11 1h2v3.100a8 8 0 0 1 6.900 6.900H23v2h-3.100a8 8 0 0 1-6.900 6.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100zm1 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 3.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z',
  boss: 'M2 7l5 4 5-8 5 8 5-4-2.200 12H4.200zM4.200 20.500h15.600V23H4.200z', healer: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z', stubborn: 'M12 1a9 9 0 0 0-9 9v12.500l3-2.500 3 2.500 3-2.500 3 2.500 3-2.500 3 2.500V10a9 9 0 0 0-9-9zM8.500 8a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600zm7 0a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600z', splits: 'M7 3a5 5 0 1 1 0 10A5 5 0 0 1 7 3zm10 8a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
}
export const SIGN_COLORS: Record<string, string> = { armour: '#dfe6ee', fast: '#ffe14a', flying: '#9fe4ff', boss: '#ffcf3f', healer: '#7ff08a', stubborn: '#d8c8ff', splits: '#b8f06a', marked: '#ff6a5a' }
export const signSvg = (n: string) => `<svg viewBox="0 0 24 24" fill="${SIGN_COLORS[n]}" aria-hidden="true"><path d="${SIGNS[n]}"/></svg>`
const NAMES = Object.keys(SIGNS), CELLS = 10; let atlas: CanvasTexture | undefined
/** The signs in one row, the digits below. */
function signs() {
  if (atlas) return atlas; const c = document.createElement('canvas'), S = 64; c.width = S * CELLS; c.height = S * 2; const x = c.getContext('2d')!
  NAMES.forEach((n, i) => { x.save(); x.translate(i * S, 0); x.fillStyle = 'rgba(16,20,28,.92)'; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, 7); x.fill(); x.translate(S * 0.2, S * 0.2); x.scale(S * 0.6 / 24, S * 0.6 / 24); x.fillStyle = SIGN_COLORS[n]; x.fill(new Path2D(SIGNS[n])); x.restore() })
  x.fillStyle = '#ffffff'; x.font = `800 ${S * 0.9}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 10; i++) x.fillText(String(i), (i + 0.5) * S, S * 1.54); atlas = new CanvasTexture(c); atlas.colorSpace = SRGBColorSpace; return atlas
}
interface Marked { e: Entity; color: Color; r: number; signs: [number, number]; /** Metres it flies above the ground. */ fly: number; tall: number; /** Health as shown: it follows. */ late: number; thick: number; hp: number; crowd?: Crowd }
/** Some of one kind so close together that their bars would lie on each other: or a single one. */
interface Crowd { n: number; /** How many they were in the last picture. */ was: number; /** Its middle, across and up the picture. */ u: number; v: number; /** Where its bar hangs. */ at: Vector3; sum: Vector3; high: number; hp: number; full: number; lead?: Marked; late: number; size: number; fresh: boolean }
const MOST = 160
/** Draws the marks of all foes together: three draw calls, however many there are. */
export class Marks {
  /** Whose health is shown large at the top: there is no second bar over the head. */ chief?: Entity
  private list: Marked[] = []; private rings: InstancedBufferAttribute[]; private bars: InstancedBufferAttribute[]; private meshes: Mesh<InstancedBufferGeometry, Shader>[] = []; private crowds: Crowd[] = []
  constructor(readonly g: Game) {
    const plane = new PlaneGeometry(2, 2), make = (names: string[]) => { const geo = new InstancedBufferGeometry(); geo.index = plane.index; geo.setAttribute('position', plane.attributes.position); geo.instanceCount = 0; const l = names.map((n) => { const x = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); x.setUsage(DynamicDrawUsage); geo.setAttribute(n, x); return x }); return { geo, l } }, feet = make(['at', 'hue', 'say', 'near', 'far']), heads = make(['at', 'say']); this.rings = feet.l; this.bars = heads.l
    const uniforms = this.uniforms, add = (name: string, geo: InstancedBufferGeometry, code: string, order: number, o: Partial<ShaderOptions> = {}) => { const m = new Mesh(geo, new Shader({ name, code, uniforms, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, ...o })); m.frustumCulled = false; m.renderOrder = order; m.name = name; m.userData.noCollide = m.userData.noRoof = true; Object.assign(m, { rests: true }) /* unseen until the first foe comes: its shader is asked for before */; g.scene.add(m); this.meshes.push(m) }
    add('foe backs', feet.geo, FOE + BACK, 1); add('foe rings', feet.geo, FOE + RING, 2, { side: FrontSide }); add('foe bars', heads.geo, BAR, 7); g.onEnd(() => { feet.geo.dispose(); heads.geo.dispose(); for (const m of this.meshes) m.material.dispose() })
  }
  private uniforms = { uPixel: { value: 0.001 }, uNight: { value: 0 }, tSigns: { value: signs() } }
  add(e: Entity, o: { color: string; r: number; signs: string[]; fly?: number; tall: number; boss?: boolean }) { const at = o.signs.map((s) => NAMES.indexOf(s)).filter((i) => i >= 0); this.list.push({ e, color: toColor(o.color).clone(), r: o.r, signs: [at[0] ?? -1, at[1] ?? -1], fly: o.fly ?? 0, tall: o.tall, late: 1, thick: o.boss ? 1.5 : 1, hp: 1 }) }
  frame(dt: number) {
    const L = this.list, { g } = this, r = g.render, rig = r.rigs[0].three; for (let i = L.length - 1; i >= 0; i--) if (!L[i].e.alive) { L[i] = L[L.length - 1]; L.pop() } if (L.length > MOST) L.length = MOST
    this.uniforms.uPixel.value = 2 * Math.tan(rig.fov * Math.PI / 360) / Math.max(200, r.height); this.uniforms.uNight.value = Math.min(1, g.sky.now.dark * 1.3); for (const m of L) { m.hp = m.e.maxHp > 0 && m.e !== this.chief && !g.hud.chiefly(m.e) ? m.e.hp / m.e.maxHp : 1; m.late += (m.hp - m.late) * Math.min(1, dt * 7); const f = m.e._route; if (f && m.fly) m.fly = Math.max(1e-3, f.now ?? f.o.height ?? 0) }
    // ---- rings: each of them knows the four nearest of its kind
    const [A, B, C, D, E] = this.rings.map((a) => a.array as Float32Array); for (const [i, m] of L.entries()) {
      const p = m.e._ob.position, k = i * 4; A[k] = p.x; A[k + 1] = p.y - m.fly; A[k + 2] = p.z; A[k + 3] = m.r; B[k] = m.color.r; B[k + 1] = m.color.g; B[k + 2] = m.color.b; B[k + 3] = m.late; C[k + 2] = m.fly + m.tall + 0.16; C[k + 3] = m.thick; let n = 0
      for (let q = 0; q < 4; q++) D[k + q] = E[k + q] = 99; for (const o of L) { if (o === m || o.color.r !== m.color.r || o.color.g !== m.color.g) continue; const q = o.e._ob.position, dx = (q.x - p.x) / m.r, dz = (q.z - p.z) / m.r, d = dx * dx + dz * dz; if (d > 7 || Math.abs(q.y - p.y) > 0.5) continue; n++; const T = [D, E]; let far = -1, least = d; for (let s = 0; s < 4; s++) { const t = T[s >> 1], x = t[k + (s & 1) * 2], z = t[k + (s & 1) * 2 + 1], w = x * x + z * z; if (w > least) { least = w; far = s } } if (far >= 0) { const t = T[far >> 1]; t[k + (far & 1) * 2] = dx; t[k + (far & 1) * 2 + 1] = dz } } C[k] = n
    } this.send(this.rings, 0, L.length); this.crowd(dt); this.send(this.bars, 2, this.crowds.length)
  }
  private send(l: InstancedBufferAttribute[], first: number, n: number) { for (const a of l) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true } this.meshes[first].geometry.instanceCount = n; for (let i = first; i < (first ? 3 : 2); i++) this.meshes[i].visible = n > 0 }
  /** Who has a bar, and who shares one. Whoever has joined others stays with them until he is well away. */
  private crowd(dt: number) {
    const rig = this.g.render.rigs[0].three, e = rig.matrixWorld.elements, px = this.uniforms.uPixel.value, all = this.crowds, eye = rig.position, now = this.g.time
    for (const c of all) { c.was = c.n; c.n = c.hp = c.full = 0; c.high = -1e9; c.lead = undefined; c.sum.set(0, 0, 0) }
    for (const m of this.list) {
      const p = m.e._ob.position, top = p.y + m.tall + 0.16, x = p.x - eye.x, y = top - eye.y, z = p.z - eye.z, u = x * e[0] + y * e[1] + z * e[2], v = x * e[4] + y * e[5] + z * e[6], s = Math.max(0.5, -21 * px * (x * e[8] + y * e[9] + z * e[10])), alone = m.thick > 1
      const fits = (c: Crowd, k: number) => !!c.lead && c.lead.thick <= 1 && c.lead.color.equals(m.color) && Math.abs(c.u - u) < s * k * (1.05 + 0.12 * c.n) && Math.abs(c.v - v) < s * k * (0.5 + 0.12 * c.n); let c = m.crowd && all.includes(m.crowd) ? m.crowd : undefined
      if (!alone) { if (c?.lead && !fits(c, 1.45)) c = undefined; if (!c || c.was < 2) c = all.find((o) => o !== c && fits(o, 1)) ?? c } if (!c) all.push(c = { n: 0, was: 0, u, v, at: new Vector3(), sum: new Vector3(), high: -1e9, hp: 0, full: 0, late: m.late, size: 1, fresh: true })
      m.crowd = c; c.lead ??= m; c.n++; c.u += (u - c.u) / c.n; c.v += (v - c.v) / c.n; c.sum.x += p.x; c.sum.z += p.z; c.high = Math.max(c.high, top); c.hp += m.hp * m.e.maxHp; c.full += m.e.maxHp || 1
    }
    for (let i = all.length - 1; i >= 0; i--) if (!all[i].n) all.splice(i, 1); const [A, S] = this.bars.map((a) => a.array as Float32Array)
    for (const [i, c] of all.entries()) {
      const k = i * 4, m = c.lead!, many = c.n > 2, to = c.sum; to.set(to.x / c.n, c.high, to.z / c.n); if (c.n === 1 || c.fresh) c.at.copy(to); else c.at.lerp(to, Math.min(1, dt * 9)); c.fresh = false; c.late += (c.hp / c.full - c.late) * Math.min(1, dt * 7); c.size = damp(c.size, many ? 1.3 : m.thick > 1 ? 1.45 : 1, 10, dt)
      const two = (m.e.data.$marked ?? -1) > now ? MARKED : m.signs[1], own = m.e === this.chief ? -1 : m.signs[0]; A[k] = c.at.x; A[k + 1] = c.at.y; A[k + 2] = c.at.z; A[k + 3] = c.size; S[k] = own < 0 ? two : own; S[k + 1] = own < 0 ? -1 : two; S[k + 2] = many ? c.n : 0; S[k + 3] = c.late
    }
  }
}
const MARKED = NAMES.indexOf('marked')
/** at: its place on the ground and the size of its ring; hue: its colour and its health; say: how many of its kind are close by, nothing, how high its head is, how thick the ring is; near and far: where the four next of its kind stand, in rings. */
const FOE = /* wgsl */`#include globals, maths, behind
struct In { position: vec3f, at: vec4f, hue: vec4f, say: vec4f, near: vec4f, far: vec4f }
`
/** A soft shade on what lies behind the body and on the ground round it, light by night: the foe stands out there. Never on the foe itself, nor on what stands before it. Like all these marks it lets three quarters of the picture through. */
const BACK = /* wgsl */`
struct Vary { q: vec2f, at: vec3f, @flat color: vec3f, @flat foot: vec4f, @flat much: f32 }
@vertex fn corner(in: In) -> Vary { let e = g.view * vec4f(in.at.x, in.at.y + in.say.z - 0.16 - in.at.w * 0.9, in.at.z, 1) + vec4f(in.position.xy * vec2f(2.1, 2.2) * in.at.w, 0, 0); return Vary(g.proj * e, in.position.xy, (g.toWorld * e).xyz, in.hue.rgb, in.at, 1.0 / (1.0 + 0.3 * in.say.x)); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let p = (behindPlace(v.clip, v.at) - v.foot.xyz) / v.foot.w; let ground = smoothstep(0.2, 0.06, p.y) * mix(smoothstep(0.85, 1.05, length(p.xz)), 1.0, m.uNight); // by day the ring brings a shade of its own
  let a = v.much * (1.0 - smoothstep(0.42, 1.0, length(v.q))) * mix(0.25, 0.22, m.uNight) * max(ground, smoothstep(0.7, 1.1, dot(p.xz, normalize(g.look.xz + 1e-4)))); if (a < 0.01) { discard; }
  return vec4f(mix(vec3f(0.008, 0.012, 0.02), v.color * 0.45 + 0.1, m.uNight), a);
}`
/** Its ring, as full as its health while it stands alone; beside others of its kind they are one line around all of them, of which everybody draws the part that is nearest to him. What stands before it hides it, almost. */
const RING = /* wgsl */`
struct Vary { q: vec2f, @flat hue: vec4f, @flat thick: f32, at: vec3f, @flat near: vec4f, @flat far: vec4f }
@vertex fn corner(in: In) -> Vary { let q = in.position.xy * vec2f(1.42, -1.42); let w = in.at.xyz + vec3f(q.x, 0, q.y) * in.at.w; return Vary(g.viewProj * vec4f(w, 1), q, in.hue, in.say.w, w, in.near, in.far); }
fn melt(a: f32, b: f32) -> f32 { let h = max(0.8 - abs(a - b), 0.0); return min(a, b) - h * h * 0.3125; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.q); let w = fwidth(r) * 1.2; let own = r - 1.0; let o = vec4f(length(v.q - v.near.xy), length(v.q - v.near.zw), length(v.q - v.far.xy), length(v.q - v.far.zw)) - 1.0; if (min(min(o.x, o.y), min(o.z, o.w)) < own) { discard; }
  let d = melt(melt(melt(melt(own, o.x), o.y), o.z), o.w); let alone = v.near.x > 90.0 && v.near.z > 90.0 && v.far.x > 90.0 && v.far.z > 90.0; let a = atan2(v.q.x, v.q.y) / (2.0 * PI) + 0.5; let inner = -0.13 * v.thick; let ring = smoothstep(inner - w, inner, d) * (1.0 - smoothstep(0.0, w, d)); let rim = smoothstep(inner - 0.045 - w, inner - 0.045, d) * (1.0 - smoothstep(0.045, 0.045 + w, d));
  let c = mix(vec3f(0.006, 0.007, 0.012), v.hue.rgb * select(0.14, 1.5, !alone || a <= v.hue.a), ring); let seen = mix(1.0, 0.08, smoothstep(0.06, 0.12, standsOut(v.clip, v.at, vec3f(0, 1, 0))));
  let al = max(rim * 0.55, max(ring * select(0.62, 1.0, v.thick >= 1.2), (1.0 - smoothstep(-0.3, 0.0, d)) * 0.22 * (1.0 - m.uNight))); if (al < 0.01) { discard; } return vec4f(c, al * seen);
}`
/** The bar of who is hurt, or of all who stand together, with their number; and the signs of what they can do. at: its place and its size; say: two signs or -1, how many they are or 0, their health. */
const BAR = /* wgsl */`#include globals, maths
struct In { position: vec3f, at: vec4f, say: vec4f }
struct Vary { q: vec2f, @flat health: f32, @flat signs: vec2f, @flat hurt: f32, @flat many: f32 }
@vertex fn corner(in: In) -> Vary {
  var p = g.view * vec4f(in.at.xyz, 1); let many = in.say.z; let hurt = max(step(in.say.w, 0.995), step(0.5, many)); let s = max(0.5, 21.0 * m.uPixel * -p.z) * in.at.w; let q = in.position.xy * vec2f(1.6, 0.85); p += vec4f(q * s + vec2f(0, s * 0.35), 0, 0);
  return Vary(select(vec4f(2, 2, 2, 1), g.proj * p, hurt > 0.5 || max(in.say.x, in.say.y) >= 0.0), q, in.say.w, in.say.xy, hurt, many);
}
fn cell(i: f32, row: f32, at: vec2f, size: vec2f, q: vec2f) -> vec4f { let p = (q - at) / size + 0.5; let c = textureSample(tSigns, tSignsS, vec2f((i + saturate(p.x)) / 10.0, (1.0 - row + saturate(p.y)) / 2.0)); return select(vec4f(0), c, i > -0.5 && all(p == saturate(p))); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let w = fwidth(v.q.y); let y = abs(v.q.y + 0.46); let box = (1.0 - smoothstep(0.13 - w, 0.13, y)) * step(abs(v.q.x), 0.96) * v.hurt; let bar = (1.0 - smoothstep(0.085 - w, 0.085, y)) * step(abs(v.q.x), 0.91) * step((v.q.x + 0.91) / 1.82, v.health);
  var o = mix(vec4f(0.006, 0.007, 0.012, 0.9), vec4f(mix(vec3f(0.95, 0.06, 0.03), vec3f(0.12, 0.85, 0.1), smoothstep(0.25, 0.7, v.health)), 1), bar) * box;
  let two = step(-0.5, v.signs.y); let a = cell(v.signs.x, 0.0, vec2f(-0.27 * two, 0.08), vec2f(0.52), v.q); let b = cell(v.signs.y, 0.0, vec2f(0.27, 0.08), vec2f(0.52), v.q); o = mix(o, vec4f(a.rgb, 1), a.a); o = mix(o, vec4f(b.rgb, 1), b.a);
  // their number, at the left end of the bar
  let tens = floor(v.many / 10.0); let more = tens > 0.5; let p = v.q - vec2f(-1.02, -0.4); let pill = length(vec2f(max(abs(p.x) - select(0.02, 0.2, more), 0.0), p.y)); let any = step(0.5, v.many); o = mix(o, vec4f(0.012, 0.015, 0.024, 1), (1.0 - smoothstep(0.38 - w, 0.38, pill)) * any);
  let ones = cell(v.many - tens * 10.0, 1.0, vec2f(-1.02 + select(0.0, 0.19, more), -0.4), vec2f(0.62), v.q); let ten = cell(select(-1.0, tens, more), 1.0, vec2f(-1.21, -0.4), vec2f(0.62), v.q); o = mix(o, vec4f(1), max(ones.a, ten.a) * any);
  if (o.a < 0.02) { discard; } return o;
}`
