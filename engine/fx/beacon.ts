// Light that carries across a valley: pillars that show from afar where to go, and the flames of fires whose own sparks are too small to be seen from there. All of them are one draw call.
import { Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector3, ZeroFactor } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { clamp, damp, fxRng, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { Shader } from '../gpu/shader'
import type { Uniforms } from '../gpu/wgsl'
import type { Lamp } from '../render/renderer'
import { LAYER } from './atlas'
import type { Decal, Decals } from './decals'
import type { Effects } from './effects'
import './particles' // its shader part afloat

export interface BeaconOptions {
  /** Default a warm gold. */
  color?: Tint
  /** Metres. Default 120. */
  tall?: number
  /** Metres across at its foot. Default 1.6. */
  wide?: number
  /** Brightness. Default 1. */
  power?: number
  /** Seconds until it goes out. Default: it stands until stop(), or until its entity is gone. */
  seconds?: number
  /** False leaves out the ring and the light on the ground. */
  foot?: boolean
}
/** A pillar of light that is seen from far away. */
export class Beacon {
  /** Where it stands. Write to it to move it. */ readonly pos = new Vector3(); readonly color = new Color()
  alive = true; tall = 120; wide = 1.6; power = 1
  /** @internal */ _on?: Entity; _off = new Vector3(); _k = 0; _left = Infinity; _seed = 0; _ring?: Decal; _lamp?: Lamp; _out = 0.8; _foot = true
  /** Lets it fade away over some seconds. */
  stop(seconds = 0.8) { this._out = Math.max(0.01, seconds); this._left = Math.min(this._left, 0) }
}

const MOST = 64, CODE = /* wgsl */`#include afloat, behind
struct In { foot: vec4f, hue: vec4f, how: vec4f }   // where it stands and how wide it is; its colour and how much of it is there; its height, a number of its own, 1 for a flame
struct Vary { q: vec2f, at: vec3f, @flat hue: vec4f, @flat how: vec4f, air: vec4f }
@vertex fn corner(in: In, @builtin(vertex_index) i: u32) -> Vary {
  let q = vec2f(select(-1.0, 1.0, i == 1u || i == 2u), select(0.0, 1.0, i > 1u)); let to = in.foot.xyz - g.eye; let far = max(dot(to, g.look), 0.1); let flame = in.how.z > 0.5; var v: Vary; v.q = q; v.hue = in.hue; v.how = in.how;
  // It turns round its upright to whoever looks, and is never thinner than some pixels: so it does not come and go with the distance.
  let side = select(normalize(vec3f(-to.z, 1e-4, to.x)), g.toWorld[0].xyz, flame); let wide = max(in.foot.w * select(1.3, 0.5, flame), pixelAt(far) * max(4.0, g.size.y * select(0.011, 0.005, flame))); let up = select(vec3f(0, 1, 0), normalize(g.toWorld[1].xyz + vec3f(0, 0.6, 0)), flame);
  v.at = in.foot.xyz + side * q.x * wide + up * q.y * in.how.x; v.clip = g.viewProj * vec4f(v.at, 1); v.clip.z = max(v.clip.z, 1e-7 * v.clip.w); /* however far it stands, it is drawn */ if (airThere()) { v.air = airAt(v.at, g.eye); } return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let gap = behindDepth(screenUv(v.clip)) - dot(v.at - g.eye, g.look); var c: vec3f; var a: f32; var k: f32;
  if (v.how.z > 0.5) {
    let n = textureSample(noisy, noisyS, vec2f(v.q.x * 0.16 + v.how.y, v.q.y * 0.3 - g.time * 0.75)); let uv = vec2f(v.q.x * 0.5 + 0.5 + (n.r - 0.5) * 0.35 * v.q.y, v.q.y); let s = textureSample(atlas, atlasS, uv, ${LAYER.flame} + i32(v.how.y * 3.99));
    a = smoothstep(0.06, 0.4, s.a * (0.75 + 0.6 * n.b)); let hot = smoothstep(0.3, 0.95, s.a * 0.7 + (1.0 - v.q.y) * 0.4); c = mix(v.hue.rgb, vec3f(1.0, 0.78, 0.4), hot) * (1.0 + 1.1 * hot); k = 0.7;
  } else {
    let u = v.q.x * 1.3; let m = v.q.y * v.how.x; let n = textureSample(noisy, noisyS, vec2f(u * 0.3 + v.how.y, m * 0.03 - g.time * 0.2)).r; let fine = textureSample(noisy, noisyS, vec2f(u * 0.8 - v.how.y, m * 0.09 - g.time * 0.55)).b;
    let body = exp(-u * u * 5.0) * (0.3 + 0.6 * n); let core = smoothstep(0.3, 0.0, abs(u)) * (0.45 + 0.6 * fine); let rim = smoothstep(1.3, 1.0, abs(u)); let up = pow(1.0 - v.q.y, 1.5) * (1.0 + 0.8 * exp(-m * 0.8));
    // Whoever walks up to it can see through it, and whoever stands in it sees the world.
    a = clamp((body * 0.75 + core * 0.55) * up * rim, 0.0, 0.85) * smoothstep(1.5, 9.0, distance(v.at, g.eye)); c = mix(v.hue.rgb, vec3f(1), core * 0.6) * 1.5 * g.white; k = 0.45;
  }
  a *= v.hue.a * clamp(gap / 0.4, 0.0, 1.0); if (a < 0.003) { discard; }
  // Haze takes less of it than of other things: it is there to be seen.
  let veil = select(0.0, 0.5, airThere()) * v.air.a; return vec4f(mix(c * a, v.air.rgb * a * k, veil), a * k);
}`

export class Beacons {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>; readonly list: Beacon[] = []; private readonly at: InstancedBufferAttribute[]
  constructor(readonly g: Game, shared: Uniforms, private readonly fx: Effects, private readonly decals: Decals) {
    const geo = new InstancedBufferGeometry(); geo.setIndex([0, 1, 2, 0, 2, 3]); this.at = ['foot', 'hue', 'how'].map((k) => { const a = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(DynamicDrawUsage); geo.setAttribute(k, a); return a }); geo.instanceCount = 0
    this.mesh = new Mesh(geo, new Shader({ name: 'beacons', code: CODE, uniforms: { ...shared }, side: 2, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor }))
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 45; this.mesh.name = 'beacons'
  }
  add(at: Place | Entity, o: BeaconOptions = {}): Beacon {
    check(o, 'BeaconOptions', 'g.fx.beacon'); if (at === undefined || at === null) fail('g.fx.beacon() was not told where.', "Example: const light = g.fx.beacon(shrine, { color: 'gold' }); later light.stop().")
    const b = new Beacon(); if (at instanceof Entity) b._on = at; else toVec(at, b.pos, (x, z) => this.g.groundAt(x, z), 'g.fx.beacon'); if (b._on) b.pos.copy(b._on.pos)
    toColor(o.color ?? '#ffc24d', b.color); b.tall = o.tall ?? 120; b.wide = o.wide ?? 1.6; b.power = o.power ?? 1; b._left = o.seconds ?? Infinity; b._foot = o.foot !== false; b._seed = fxRng.next(); if (this.list.length >= MOST / 2) this.list.shift()!.alive = false; this.list.push(b); return b
  }
  frame(dt: number) {
    const { g, fx, at: [foot, hue, how] } = this; let n = 0
    const put = (p: Vector3, y: number, wide: number, tall: number, c: Color, k: number, seed: number, flame: number) => { if (n >= MOST) return; foot.setXYZW(n, p.x, y, p.z, wide); hue.setXYZW(n, c.r, c.g, c.b, k); how.setXYZW(n++, tall, seed, flame, 0) }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; if (b._on) { if (b._on.alive) b.pos.copy(b._on.drawnAt); else { b._on = undefined; b.stop() } } b._left -= dt; b._k = b._left > 0 ? damp(b._k, 1, 2.5, dt) : b._k - dt / b._out
      if (b._k <= 0) { b.alive = false; b._ring?.remove(); b._lamp?.remove(); this.list.splice(i, 1); continue }
      if (b._foot) { // what lies at its foot is only for those who are near
        const near = fx.eye(b.pos).distanceTo(b.pos) < 45; if (near && !b._ring?.alive) { b._ring = this.decals.add('halo', b.pos, { size: b.wide * 3.4, seconds: 0, color: b.color, spin: 0.4, glow: 1.1 }); b._lamp = g.light({ pos: [b.pos.x, b.pos.y + 1.2, b.pos.z], color: b.color, power: 0, range: 9 }); b._lamp._level = 1 } else if (!near && b._ring) { b._ring.remove(); b._lamp?.remove(); b._ring = b._lamp = undefined }
        if (b._ring) { b._ring.opacity = Math.min(1, b._k); b._ring.pos.copy(b.pos) } if (b._lamp) { b._lamp.power = 0.7 * b.power * b._k; b._lamp.pos.set(b.pos.x, b.pos.y + 1.2, b.pos.z) }
      }
      put(b.pos, b.pos.y, b.wide, b.tall, b.color, Math.min(1, b._k) * b.power, b._seed, 0)
    }
    // A fire that is too far off for its own flames to be seen well shows one that is larger than it is.
    for (const e of fx.live) {
      const high = (e._r?.far ?? 0) * e.scale; if (!high || !e._born || e._fade < 0) continue; const far = fx.eye(e.pos).distanceTo(e.pos), k = smooth(high * 20, high * 34, far) * (e._stopped ? clamp(1 - (e._t - e._until) * 2) : Math.min(1, e._t * 2)); if (k <= 0) continue
      const tall = high * Math.max(1, far / (high * 34)) ** 0.6; put(e.pos, e.pos.y - high * 0.06, tall * 0.62, tall, e._lightColor, k, e._dice ??= fxRng.next(), 1)
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
  }
  clear() { for (const b of this.list) b.alive = false; this.list.length = 0; this.mesh.geometry.instanceCount = 0 }
}
