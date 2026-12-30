// What hangs in the sky: the dome with sun and clouds, the stars, the moon and other worlds.
import { AdditiveBlending, BufferGeometry, Color, CustomBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import { Rng, toColor, type Tint } from '../../core/math'
import type { Sheet } from '../../gpu/pictures'
import { Shader } from '../../gpu/shader'
import { part } from '../../gpu/wgsl'
import { u, type SkyUniforms } from './bake'

export interface PlanetOptions {
  /** Default 'gas', a giant with bands of cloud. */
  kind?: 'gas' | 'rock' | 'ice' | 'lava' | 'earth' | 'moon'
  /** Where it hangs: the direction in radians, 0 along +Z. */
  yaw?: number
  /** How high above the horizon, in radians. */
  pitch?: number
  /** How wide it looks, in radians. The real moon is 0.01; default 0.3. */
  size?: number
  color?: Tint
  /** Rings around it, or their colour. */
  rings?: boolean | Tint
}
const KINDS = { gas: 0, rock: 1, ice: 2, lava: 3, earth: 4, moon: 5 }, COLORS: Record<string, [string, string, string]> = { gas: ['#d9b48a', '#a8674a', '#f1e2c6'], rock: ['#9a7458', '#5c4334', '#c7a586'], ice: ['#bfe0ee', '#6fa5c9', '#ffffff'], lava: ['#3a2a28', '#1a1212', '#ff5a1a'], earth: ['#164a86', '#3f6238', '#ffffff'], moon: ['#d8d4cb', '#8f8b86', '#ffffff'] }
part('far', /* wgsl */`
#include globals
/// Puts a direction on the screen, behind everything else. What lies behind the eye has w below 0: the card cuts it off there, also in the middle of something as large as a planet with its rings.
fn farAway(d: vec3f) -> vec4f { let p = g.proj * vec4f((g.view * vec4f(d, 0)).xyz, 1); return vec4f(p.xy, 0, p.w); }
/// Two directions beside d: to the right and up.
fn rightOf(d: vec3f) -> vec3f { return normalize(cross(d, vec3f(0, 1, 0.001))); }
`)

/** A small square at every place, each with four numbers of its own: 'at' and 'look'. */
export function dotted(quad: BufferGeometry, at: number[], look: number[]) { const g = new InstancedBufferGeometry(); g.setAttribute('position', quad.attributes.position); g.setIndex(quad.index); g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('look', new InstancedBufferAttribute(new Float32Array(look), 4)); g.instanceCount = at.length / 3; return g }
/** A ball far away, with weather, craters or fire, and rings if it has them. */
class World {
  readonly mesh: Mesh<BufferGeometry, Shader>; readonly dir = new Vector3(0, 0, 1)
  constructor(readonly o: PlanetOptions, own: Heavens['own'], sky: SkyUniforms, noise: Sheet, geo: BufferGeometry) {
    const kind = o.kind ?? 'gas', c = COLORS[kind].map((x) => new Color(x)); if (o.color !== undefined) { const t = toColor(o.color); c[0].copy(t); c[1].copy(t).multiplyScalar(0.45); c[2].copy(t).lerp(new Color(1, 1, 1), 0.5) }
    const ring = new Color('#cdb79a'); if (o.rings && o.rings !== true) toColor(o.rings, ring)
    this.mesh = new Mesh(geo, new Shader({
      name: 'planet', depthWrite: false, transparent: true, premultipliedAlpha: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, flags: { KIND: KINDS[kind], RINGS: !!o.rings, MARGIN: o.rings ? '2.6' : '1.25' },
      uniforms: { ...sky, ...own, tNoise: u(noise), uDir: u(this.dir), uSize: u((o.size ?? 0.3) / 2), uSun2: u(new Vector3(1, 0, 0)), uC1: u(c[0]), uC2: u(c[1]), uC3: u(c[2]), uRing: u(ring), /** Light, how much it hides, glow of its air. */ uShow: u(new Vector4(1, 1, 1, 0)), uSeed: u((o.yaw ?? 0) * 3.7 + (o.pitch ?? 0) * 9.1 + KINDS[kind] * 0.37) },
      code: /* wgsl */`
#include clouds, far, air
struct In { position: vec3f }
struct Vary { q: vec2f, d: vec3f }
@vertex fn corner(in: In) -> Vary { let x = rightOf(m.uDir); let y = cross(x, m.uDir); var v: Vary; v.q = in.position.xy * $MARGIN; v.d = m.uDir + (x * v.q.x + y * v.q.y) * tan(m.uSize); v.clip = farAway(v.d); return v; }
fn N(p: vec3f) -> vec4f { return textureSampleLevel(tNoise, tNoiseS, p + m.uSeed, 0); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let bx = rightOf(m.uDir); let by = cross(bx, m.uDir); let L = vec3f(dot(m.uSun2, bx), dot(m.uSun2, by), -dot(m.uSun2, m.uDir));
  let r2 = dot(v.q, v.q); let r = sqrt(r2); let px = max(fwidth(r), 1e-4); let ball = 1.0 - smoothstep(1.0 - px * 1.5, 1.0, r); var o = vec4f(0); let tilt = normalize(vec3f(0.34, 0.92, 0.18));
  if (r < 1.0) {
    let n = vec3f(v.q, sqrt(max(0.0, 1.0 - r2))); let e1 = normalize(cross(tilt, vec3f(0, 0, 1))); let e2 = cross(tilt, e1); var p = vec3f(dot(n, e1), dot(n, tilt), dot(n, e2)); let round = turn(g.time * 0.002) * p.xz; p = vec3f(round.x, p.y, round.y);
    var col: vec3f; var glow = vec3f(0); var bump = 0.0; var wet = 0.0; var city = 0.0;
#if KIND == 0
    let w = (N(p * vec3f(0.25, 0.7, 0.25)).r - 0.5) * 0.22 + (N(p * 0.9).r - 0.5) * 0.07; let b = p.y + w; let t = N(vec3f(0.1, b * 0.9, 0.3)); let t2 = N(vec3f(p.x * 0.35, b * 3.0, p.z * 0.35)); col = mix(m.uC2, m.uC1, smoothstep(0.32, 0.56, t.r * 0.7 + t2.r * 0.3)); col = mix(col, m.uC3, smoothstep(0.52, 0.72, t2.r * 0.55 + t.g * 0.5) * 0.85);
    let sp = vec2f(atan2(p.z, p.x) - 1.9, p.y + 0.32) * vec2f(2.2, 5.5); col = mix(col, m.uC2 * 1.1, smoothstep(1.0, 0.7, length(sp)) * 0.7);
#elif KIND == 3
    let t = N(p * 0.45); let t2 = N(p * 1.7); col = mix(m.uC2, m.uC1, t.r); let crack = smoothstep(0.60, 0.42, t.g * 0.6 + t2.g * 0.4) * smoothstep(0.35, 0.6, t.r); glow = m.uC3 * crack * 5.0; bump = t2.g;
#elif KIND == 4
    let t = N(p * 0.4); let t2 = N(p * 1.7); let t3 = N(p * 6.0); let h = t.r * 0.56 + t2.r * 0.29 + t3.r * 0.15; let land = smoothstep(0.5, 0.52, h); col = mix(m.uC1 * mix(0.55, 1.15, smoothstep(0.38, 0.5, h)), mix(m.uC2, vec3f(0.36, 0.27, 0.15), smoothstep(0.42, 0.66, t2.g + (t3.r - 0.5) * 0.5)), land) * (0.75 + 0.5 * t3.r); wet = 1.0 - land; bump = h * land; col = mix(col, vec3f(0.95), smoothstep(0.8, 0.88, abs(p.y) + (t2.r - 0.5) * 0.2));
    let cp = p * vec3f(0.7, 1.3, 0.7) + (t.rgb - 0.5) * 0.5 + (t2.rgb - 0.5) * 0.12; let cl = smoothstep(0.46, 0.72, N(cp + 0.3).r * 0.55 + N(cp * 3.1 + 0.3).r * 0.3 + N(cp * 9.0).r * 0.15); col = mix(col, m.uC3, cl * 0.9); wet *= 1.0 - cl; city = land * (1.0 - cl) * smoothstep(0.6, 0.8, N(p * 17.0).b) * smoothstep(0.45, 0.6, t2.r);
#else
    let t = N(p * 0.4); let t2 = N(p * 1.4); let t3 = N(p * 4.6); let seas = smoothstep(0.44, 0.6, t.r); col = mix(m.uC2, m.uC1, seas); let pits = smoothstep(0.62, 0.78, t2.b) * 0.6 + smoothstep(0.6, 0.8, t3.b) * 0.35; col *= 0.86 + 0.3 * t3.r; col = mix(col, m.uC3, smoothstep(0.72, 0.8, t2.b) * 0.25); bump = -pits * 0.7 + t2.r * 0.5;
#if KIND == 2
    col = mix(col, m.uC2 * 0.8, smoothstep(0.06, 0.0, abs(t2.r - 0.5)) * 0.6); wet = 0.4;
#endif
#endif
    let nl = dot(n, L); let day = smoothstep(-0.06, 0.32, nl + (bump - 0.35) * 0.12 * (1.0 - max(nl, 0.0))); var lit = col * (day * (0.35 + 0.65 * max(nl, 0.0)) * 1.15 + 0.012) + glow * (1.0 - 0.6 * day) + vec3f(1, 0.62, 0.25) * city * smoothstep(0.05, -0.12, nl) * 0.9;
    lit += wet * vec3f(1, 0.95, 0.85) * pow(max(dot(reflect(-L, n), vec3f(0, 0, 1)), 0.0), 28.0) * 0.9 * day; let rim = pow(1.0 - n.z, 3.0); lit = mix(lit, m.uC3 * vec3f(0.75, 0.9, 1.1) * smoothstep(-0.25, 0.5, nl), rim * m.uShow.z);
#if RINGS
    let q = n - L * (dot(n, tilt) / dot(L, tilt)); let rr = length(q); if (dot(n, tilt) * dot(L, tilt) < 0.0) { lit *= 1.0 - 0.6 * smoothstep(1.35, 1.45, rr) * smoothstep(2.35, 2.2, rr) * smoothstep(0.3, 0.6, N(vec3f(rr * 0.7, 0.2, 0.7)).r); }
#endif
    o = vec4f(lit, 1) * ball;
  }
  let halo = exp(-max(r - 1.0, 0.0) * 16.0) * (1.0 - ball) * smoothstep(-0.35, 0.6, dot(normalize(vec3f(v.q, 0)), L)) * m.uShow.z * smoothstep(1.25, 1.05, r); o += vec4f(m.uC3 * vec3f(0.7, 0.88, 1.1) * halo * 0.55, 0);
#if RINGS
  let P = vec3f(v.q, -(tilt.x * v.q.x + tilt.y * v.q.y) / tilt.z); let R = length(P); if (R > 1.3 && R < 2.45 && (r >= 1.0 || P.z > 0.0)) {
    var d = N(vec3f(R * 0.7, 0.2, 0.7)).r * 0.7 + N(vec3f(R * 3.3, 0.6, 0.1)).r * 0.3; d = smoothstep(0.3, 0.66, d) * smoothstep(1.3, 1.4, R) * smoothstep(2.45, 2.3, R) * (1.0 - 0.85 * smoothstep(0.05, 0.02, abs(R - 1.98))); let c = P - L * dot(P, L); let sh = select(1.0, smoothstep(0.97, 1.03, length(c)), dot(P, L) < 0.0);
    let ring = vec4f(m.uRing * (0.06 + 0.94 * sh) * (0.6 + 0.6 * d), 1) * d * 0.92; o = o * (1.0 - ring.a) + ring;
  }
#endif
  let dir = normalize(v.d); var seen = smoothstep(-0.01, 0.05, dir.y); if (m.uMode.x > 0.0) { seen = mix(seen, 1.0, m.uMode.x); } if (m.uAir.y > 0.0 && dir.y > 0.0) { seen *= 1.0 - cloudsAt(dir, 0.0).a * m.uAir.y; }
  return vec4f(o.rgb * m.uShow.x, o.a * m.uShow.y) * seen * airBeyond(v.clip).a;
}` }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 902; this.mesh.name = kind
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose() }
}

export class Heavens {
  readonly root = new Object3D(); readonly dome: Mesh<BufferGeometry, Shader>; readonly stars: Mesh<InstancedBufferGeometry, Shader>; private worlds: World[] = []; private moon?: World
  /** uDisc: strength, size, rays, how much thick air hides. */ readonly own = { uDisc: u(new Vector4(1, 0.02, 0, 0)), uTurn: u(new Vector3(1, 0, 0)), uSoft: u(0) }
  /** @internal */ readonly quad = new BufferGeometry()
  constructor(readonly sky: SkyUniforms, readonly noise: () => Sheet, stars = 2600) {
    const tri = new BufferGeometry(); tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.quad.setIndex([0, 1, 2, 0, 2, 3])
    this.dome = new Mesh(tri, new Shader({ name: 'sky', depthWrite: false, uniforms: { ...sky, ...this.own }, code: /* wgsl */`
#include clouds, air, before
struct In { position: vec3f }
struct Vary { d: vec3f }
@vertex fn corner(in: In) -> Vary { let p = in.position.xy; var v: Vary; v.clip = vec4f(p, 0, 1); v.d = (g.toWorld * vec4f((p.x + g.proj[2][0]) / g.proj[0][0], (p.y + g.proj[2][1]) / g.proj[1][1], -1, 0)).xyz; return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let d = normalize(v.d); let air = skyAir(d); var col = air; if (m.uMode.y > 0.0) { col = mix(air, unfold(textureSampleLevel(tBackdrop, tBackdropS, pictureUv(d), m.uSoft).rgb, m.uPicture.zw), m.uMode.y); }
  if (m.uMode.x + m.uAir.w > 0.0) { let s = vec3f(d.x, d.y * m.uTurn.x + d.z * m.uTurn.y, d.z * m.uTurn.x - d.y * m.uTurn.y); let sp = textureSampleLevel(tSpace, tSpaceS, s, 0).rgb; let grey = dot(sp, vec3f(0.3, 0.5, 0.2)); col = mix(col + mix(vec3f(grey), sp, 0.35) * m.uAir.w * smoothstep(0.03, 0.45, d.y) * vec3f(0.34, 0.37, 0.46), sp, m.uMode.x); }
  col += skyGlow(d, 1.0);
  if (m.uDisc.x > 0.0) { // the sun: a soft disc that burns out to white, with long rays where there is no air
    let c = cross(d, m.uSun); let a = length(c); let front = step(0.0, dot(d, m.uSun)); let low = mix(smoothstep(-0.012, 0.004, d.y), 1.0, m.uMode.x); col += m.uLight * m.uDisc.x * front * smoothstep(m.uDisc.y, m.uDisc.y * 0.72, a) * low;
    if (m.uDisc.z > 0.0 && a < 0.7 && front > 0.0) { let x = normalize(cross(vec3f(0, 1, 0.001), m.uSun)); let q = vec2f(dot(d, x), dot(d, cross(m.uSun, x))); let an = atan2(q.y, q.x); let ray = pow(abs(cos(an * 2.0 + 0.4)), 90.0) + 0.55 * pow(abs(cos(an * 3.0 - 0.5)), 70.0) + 0.12 * pow(abs(cos(an * 11.0)), 8.0); col += m.uGlow * m.uDisc.z * (ray * exp(-a * 13.0) * 1.6 + 0.05 / (a * 7.0 + 0.06) * exp(-a * 5.0)); }
  }
  if (m.uAir.y > 0.0) { let c = cloudsAt(d, 0.0) * smoothstep(-0.03, 0.0, d.y) * m.uAir.y; col = col * (1.0 - c.a) + paintClouds(c, d, air); }
  if (d.y < 0.0) { col = mix(col, mix(air * vec3f(0.86, 0.89, 0.93), col, m.uMode.x), smoothstep(0.0, -0.5, d.y) * (1.0 - m.uMode.y)); }
  if (m.uDisc.w > 0.0) { col = mix(col, textureSampleLevel(airMap, soft, airUv(vec3f(d.x, max(d.y, 0.0), d.z)), 0).rgb, 1.0 - exp(-m.uDisc.w / (max(d.y, 0.0) + 0.05))); }
#if NEAR
  col *= throughGaps(v.d);
#endif
  let near = airBeyond(v.clip); return vec4f(max(col * near.a + near.rgb, vec3f(0)), 1);
}` }))
    this.dome.name = 'sky'; this.dome.frustumCulled = false; this.dome.renderOrder = 900
    // Stars: many faint, few bright, crowding along the galaxy.
    const r = new Rng('stars'), pos: number[] = [], look: number[] = [], tones = ['#ffd2a6', '#fff1de', '#e4ecff', '#b4ccff'].map((x) => new Color(x)), v = new Vector3(), pole = new Vector3(0.45, 0.6, 0.66).normalize()
    while (pos.length < stars * 3) {
      v.set(r.bell(), r.bell(), r.bell()); if (v.lengthSq() < 0.02) continue; v.normalize(); const band = Math.exp(-((v.dot(pole) * 3.2) ** 2)); if (r.next() > 0.3 + band) continue
      const b = 0.1 + 0.9 * r.next() ** 8, k = r.next(), c = tones[k < 0.2 ? 0 : k < 0.45 ? 1 : k < 0.8 ? 2 : 3]; pos.push(v.x, v.y, v.z); look.push(c.r, c.g, c.b, b)
    }
    this.stars = new Mesh(dotted(this.quad, pos, look), new Shader({ name: 'stars', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...sky, ...this.own, uSize: u(1), uMany: u(1) }, code: /* wgsl */`
#include clouds, far, air
struct In { position: vec3f, at: vec3f, look: vec4f }
struct Vary { q: vec2f, color: vec3f }
@vertex fn corner(in: In) -> Vary {
  let a0 = in.at; let p = vec3f(a0.x, a0.y * m.uTurn.x - a0.z * m.uTurn.y, a0.y * m.uTurn.y + a0.z * m.uTurn.x); var v: Vary; v.q = in.position.xy;
  let low = mix(smoothstep(0.02, 0.35, p.y), 1.0, m.uMode.x); let tw = 1.0 - (0.55 - 0.35 * low) * (1.0 - 0.8 * m.uMode.x) * (0.5 + 0.5 * sin(g.time * (2.0 + 5.0 * fract(a0.x * 91.7)) + a0.z * 400.0)); var a = m.uAir.w * low * tw * m.uMany; if (m.uAir.y > 0.0 && p.y > 0.0) { a *= 1.0 - cloudsAt(p, 0.0).a * m.uAir.y; }
  v.color = in.look.rgb * a * (0.22 + 2.6 * in.look.a); if (a < 0.004) { v.clip = vec4f(2, 2, 2, 1); return v; } let c = farAway(p); v.clip = c + vec4f(in.position.xy * m.uSize * (1.35 + 2.6 * in.look.a) * g.texel * c.w, 0, 0); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { let r = dot(v.q, v.q); return vec4f(v.color * exp(-r * 3.2) * smoothstep(1.0, 0.7, r) * airBeyond(v.clip).a, 1); }` }))
    this.stars.frustumCulled = false; this.stars.renderOrder = 901; this.stars.name = 'stars'; Object.assign(this.stars, { rests: true }); this.root.add(this.dome, this.stars); this.root.name = 'heavens'
    for (const m of [this.dome, this.stars]) m.userData.noCollide = true
  }
  planets(list: PlanetOptions[]) {
    for (const w of this.worlds) w.dispose()
    this.worlds = list.map((o, i) => { const w = new World(o, this.own, this.sky, this.noise(), this.quad), y = o.yaw ?? -0.55 + i * 0.95, p = o.pitch ?? 0.32 + i * 0.12; w.dir.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); w.mesh.renderOrder = 903 + i; this.root.add(w.mesh); return w })
  }
  private rise() { const m = new World({ kind: 'moon', size: 0.066 }, this.own, this.sky, this.noise(), this.quad); Object.assign(m.mesh, { visible: false, rests: true }); this.root.add(m.mesh); return m }
  /** Sets how bright other worlds are, and where their light comes from. */
  frame(sun: Vector3, moonDir: Vector3, night: number, space: number, room: number, moon: { size: number; full: number; show: number }) {
    for (const w of this.worlds) { const x = w.mesh.material.uniforms; x.uSun2.value.copy(space > 0.5 || sun.y > -0.1 ? sun : moonDir); x.uShow.value.set((0.55 + 0.45 * Math.max(night, space)) * (1 - room), Math.max(night, space) * (1 - room), 1, 0); w.mesh.visible = room < 1 }
    if (room + space < 1) this.moon ??= this.rise()
    if (this.moon) {
      const m = this.moon, x = m.mesh.material.uniforms; m.mesh.visible = moon.show > 0.01 && moonDir.y > -0.05; if (!m.mesh.visible) return
      // The lit side turns away from the viewer as the moon wanes.
      m.dir.copy(moonDir); x.uSize.value = moon.size / 2; const a = (1 - moon.full) * Math.PI; _s.set(0, 1, 0.001).cross(moonDir).normalize(); x.uSun2.value.copy(moonDir).multiplyScalar(-Math.cos(a)).addScaledVector(_s, Math.sin(a) * 0.9).add(_t.set(0, 0.25 * Math.sin(a) + 0.12, 0)).normalize(); x.uShow.value.set(1.5 * moon.show, night, 0, 0)
    }
  }
  dispose() { for (const w of this.worlds) w.dispose(); this.moon?.dispose(); this.quad.dispose(); for (const m of [this.dome, this.stars]) { m.geometry.dispose(); m.material.dispose() } }
}
const _s = new Vector3(), _t = new Vector3()
