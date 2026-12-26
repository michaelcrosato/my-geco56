// Banks of fog that a game puts somewhere: over a swamp, round the ankles in a crypt, out of a broken pipe, from a smoke bomb. How thick one is at a place is a sum that every machine
// works out alike, so guards and computer players see less through it. How it looks is up to the device: the light in the air knows it (render/air.ts), with the shadows of whoever
// stands in it; where there is no such light, soft clouds drift in the same place.
import { BufferAttribute, Color, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector3, ZeroFactor } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail } from '../core/errors'
import { clamp, Rng, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import { Shader } from '../gpu/shader'
import type { Bank } from '../render/air'

export interface MistOptions {
  /** Where it lies: the middle of its foot. [x, z] rests on the ground, [x, y, z] is exact. */
  at: Place
  /** Metres wide, high and long. It lies on the ground and thins out upwards. Default [8, 1.2, 8]. */
  size?: [number, number, number]
  /** Instead of size: a round cloud of that radius, as from a smoke bomb. */
  r?: number
  /** 0.3 is a haze, 1 (default) hides whoever is four metres deep in it, 3 is a wall of smoke. */
  density?: number
  /** Default a pale grey. It takes the light of the place by itself. */
  color?: Tint
  /** How fast its swirls move, in metres per second. Default 0.4. */
  drift?: number
  /** Metres per second at which it rises from its foot and spreads: steam from a pipe, smoke from a wreck. */
  rise?: number
  /** Seconds after which it is gone. Without them it stays until remove(). */
  seconds?: number
}
declare module '../game' {
  interface Game {
    /**
     * Puts a bank of fog somewhere, with light and shadows in it: g.mist({ at: [0, 8], size: [12, 1.5, 8] }), or a cloud: g.mist({ at: bomb.pos, r: 3, density: 2.5, seconds: 9 }). Whoever stands in it is seen from less far.
     * g.mist.at(place) tells how thick it is there, g.mist.clear(from, to) how much of a view gets through: 1 all, 0 nothing. The same on every machine.
     */
    mist: ((o: MistOptions) => Mist) & { at(place: Place): number; clear(from: Place, to: Place): number }
  }
}
/** How much a metre of fog of density 1 covers. */
export const COVERS = 0.4
/** Who sees less than this through fog sees nothing. */
export const LEAST = 0.2
/** Metres that a bank on uneven land reaches below its foot, so that it fills hollows. */
const DEEP = 2.5
const _p = new Vector3(), _a = new Vector3(), _b = new Vector3(), KINDS = { lies: 0, round: 1, floor: 2, rises: 3 } as const
type Kind = keyof typeof KINDS

/** A bank of fog in the world. */
export class Mist {
  /** The middle of its foot. Move it as you like. */ readonly pos = new Vector3()
  /** Metres wide, high and long. */ readonly size = new Vector3()
  /** 0.3 a haze, 1 hides who is four metres deep in it, 3 a wall of smoke. */ density: number
  readonly color = new Color()
  /** How fast its swirls move, and how fast it rises, in metres per second. */ drift: number; rise: number
  /** False once it is gone. */ alive = true
  /** @internal how it looks now, which follows the rule a little later */ readonly _bank: Bank; /** @internal */ readonly _seed: number
  private readonly born: number; private readonly comes: number; private ends: number; private goes: number
  constructor(readonly g: Game, /** @internal */ readonly _kind: Kind, o: Omit<MistOptions, 'at'> & { at: Vector3 }, /** @internal how far below its foot it goes on */ readonly _deep = 0, /** @internal for clouds on the floors of a level: places on them */ readonly _spots?: Vector3[]) {
    const [w, h, d] = o.r ? [o.r * 2, o.r * 1.7, o.r * 2] : o.size ?? [8, 1.2, 8], s = o.seconds ?? Infinity; this.pos.copy(o.at); this.size.set(w, h, d); this.density = o.density ?? 1; this.drift = o.drift ?? 0.4; this.rise = o.rise ?? 0; toColor(o.color ?? '#dfe5ea', this.color); this._seed = Math.abs(o.at.x * 7.3 + o.at.z * 13.1) % 97
    this.born = g.time; this.ends = g.time + s; this.comes = g.time < 0.1 ? 0 : Math.min(2, s * 0.15); this.goes = s < Infinity ? s * 0.45 : 1
    this._bank = { mid: new Vector3(), half: new Vector3(), high: h, kind: KINDS[_kind], color: { r: 1, g: 1, b: 1 }, thick: g.time < 0.1 ? this.density * COVERS : 0, flow: new Vector3(this._seed * 0.31, 0, this._seed * 0.17), swirl: clamp(Math.min(w, d) * 0.45, 0.4, 7) }
  }
  /** How much of it is there now, 0 to 1: it comes and goes. */
  get much(): number { const { time } = this.g, in0 = this.comes ? smooth(0, this.comes, time - this.born) : 1; return this.ends === Infinity ? in0 : in0 * (1 - smooth(this.ends - this.goes, this.ends, time)) }
  /** Ends it, over so many seconds. */
  remove(seconds = 1) { const at = this.g.time + Math.max(0, seconds); if (at < this.ends) { this.ends = at; this.goes = Math.max(1e-3, seconds) } if (!(seconds > 0)) this.alive = false }
  /** How thick it is at a place, 0 to its density: for rules of your own. */
  at(place: Place): number { return this._at(toVec(place, _p, (x, z) => this.g.groundAt(x, z), 'mist.at()')) }
  /** @internal The box it fills now: its middle and half its size. A cloud with an end bursts open. */
  _box(mid: Vector3, half: Vector3) {
    const { pos, size, _deep: deep } = this, k = this._kind === 'round' && this.comes ? 0.35 + 0.65 * smooth(0, this.comes * 2, this.g.time - this.born) : 1
    half.set(size.x / 2 * k, (size.y * k + deep) / 2, size.z / 2 * k); mid.set(pos.x, pos.y + (size.y * k - deep) / 2, pos.z)
  }
  /** @internal */ _at(p: Vector3): number {
    if (!this.alive || !(this.density > 0)) return 0; this._box(_a, _b); const x = Math.abs(p.x - _a.x) / _b.x, y = Math.abs(p.y - _a.y) / _b.y, z = Math.abs(p.z - _a.z) / _b.z; if (!(x < 1 && y < 1 && z < 1)) return 0
    // The same shape as bankAt() in render/air.ts, where the swirls are neither thick nor thin.
    let body: number; if (this._kind === 'round') body = clamp((1 - Math.sqrt(x * x + y * y + z * z)) * 2.2); else {
      const high = 1 - (_a.y + _b.y - p.y) / this.size.y, wide = this._kind === 'rises' ? 0.35 + 0.65 * clamp(high) : 1, u = x / wide, w = z / wide
      body = (this._kind === 'floor' ? 1 : smooth(1, 0.45, Math.sqrt(Math.sqrt(u * u * u * u + w * w * w * w)))) * smooth(1, 0.25, high)
    }
    return smooth(0.1, 0.62, body) * this.density * this.much
  }
  /** @internal How much fog lies on a line, in metres of density 1. */ _along(a: Vector3, b: Vector3): number {
    if (!this.alive || !(this.density > 0)) return 0; this._box(_a, _b); let from = 0, to = 1
    for (const k of ['x', 'y', 'z'] as const) { const d = b[k] - a[k], lo = _a[k] - _b[k] - a[k], hi = _a[k] + _b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) return 0; continue } from = Math.max(from, Math.min(lo / d, hi / d)); to = Math.min(to, Math.max(lo / d, hi / d)) }
    if (from >= to) return 0; let sum = 0; for (let i = 0; i < 8; i++) sum += this._at(_p.copy(b).sub(a).multiplyScalar(from + (to - from) * (i + 0.5) / 8).add(a)); return sum / 8 * (to - from) * a.distanceTo(b)
  }
  /** @internal */ _tick() { if (this.g.time >= this.ends) this.alive = false; return this.alive }
  /** @internal */ _frame(dt: number) {
    const b = this._bank, c = this.color, w = this.drift * dt / b.swirl; this._box(b.mid, b.half); b.high = this.size.y; b.color.r = c.r; b.color.g = c.g; b.color.b = c.b; b.thick += (this.density * this.much * COVERS - b.thick) * Math.min(1, dt * 6)
    b.flow.x -= w * 0.5; b.flow.y -= w * 0.12 + this.rise * dt / b.swirl; b.flow.z -= w * 0.36
  }
}

const MOST = 260
/** Soft clouds in the places of the banks, for devices whose air shows no light. */
const PUFFS = /* wgsl */`#include globals, maths, open, sun, lamps, air, behind
#if LEVEL
#include shade
#endif
struct In { position: vec3f, spot: vec4f, look: vec4f, more: vec2f }
struct Vary { q: vec2f, color: vec4f, far: f32, @flat seed: f32, @flat edge: f32 }
@vertex fn corner(in: In) -> Vary {
  var v: Vary; let at = in.spot.xyz; let size = in.spot.w; let far = dot(at - g.eye, g.look); if (in.look.a <= 0.002 || far < 0.2) { v.clip = vec4f(2, 2, 2, 1); return v; }
  let a = in.more.x * 6.28 + g.time * 0.08 * (in.more.x - 0.5); let p = turn(a) * in.position.xy; let w = at + (g.toWorld[0].xyz * p.x + g.toWorld[1].xyz * p.y * in.more.y) * size;
  var light = (textureSampleLevel(envMap, soft, vec3f(0, 1, 0), g.env.y).rgb + textureSampleLevel(envMap, soft, vec3f(0, -1, 0), g.env.y).rgb) * (0.5 * g.env.x) + (g.hemiSky + g.hemiGround) * (0.5 / PI); light = light * (0.35 + 0.65 * skyAt(at, vec3f(0, 1, 0))) + g.sunColor * (sunPlain(at, far) * cloudAt(at.xz) * 0.18);
  let c = g.viewProj * vec4f(at, 1); let near = lampCount(vec4f(clamp((c.xy / max(c.w, 1e-3) * vec2f(0.5, -0.5) + 0.5) * g.size, vec2f(0), g.size - 1.0), 0, 1), far);
  for (var i = 0u; i < near.y; i++) { let l = lampAt(near.x + i); let to = l.at - at; let d = length(to); if ((l.range > 0.0 && d >= l.range) || any(at < l.lo) || any(at > l.hi)) { continue; } light += l.color * (0.09 * fall(sqrt(d * d + size * size * 0.3 + 0.3), l.range, l.decay) * select(1.0, smoothstep(l.outer - 0.1, mix(l.outer, 1.0, 0.5), dot(to / max(d, 1e-3), l.dir)), l.kind > 0.5)); }
#if LEVEL
  if (lv.here > 0.5) { var all: vec3f; var sun = 0.0; let beams = lvInAir(at, normalize(at - g.eye), 0.5, size * size * 0.3, &all, &sun); light = all + beams * 0.09 + lv.sunColor * (sun * 0.18); }
#endif
  let haze = hazeAt(at, g.eye); v.color = vec4f(mix(in.look.rgb * light, haze.rgb, haze.a), in.look.a * smoothstep(0.3, 0.8 + size, far)); v.q = in.position.xy; v.far = far; v.seed = in.more.x; v.edge = 0.25 + size * 0.45; v.clip = g.viewProj * vec4f(w, 1); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let n = textureSampleLevel(cloudMap, softAll, v.q * 0.19 + v.seed * vec2f(5.1, 3.7) + g.time * vec2f(0.007, -0.004), 0).gb; let r = length(v.q);
  let a = v.color.a * smoothstep(1.0, 0.1, r + (0.5 - n.y) * 0.5) * smoothstep(0.22, 0.7, n.x * 0.65 + n.y * 0.35) * saturate((behindDepth(screenUv(v.clip)) - v.far + v.edge * 0.4) / v.edge); if (a < 0.003) { discard; } return vec4f(v.color.rgb * a, a);
}`
class Puffs {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>; private readonly dice = new Float32Array(MOST * 3); private readonly list: { d: number; n: number[] }[] = []
  constructor() {
    const g = new InstancedBufferGeometry(), r = new Rng('puffs'); for (let i = 0; i < this.dice.length; i++) this.dice[i] = r.next(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [k, n] of [['spot', 4], ['look', 4], ['more', 2]] as const) g.setAttribute(k, new InstancedBufferAttribute(new Float32Array(MOST * n), n)); g.instanceCount = 0
    this.mesh = new Mesh(g, new Shader({ name: 'mist', code: PUFFS, common: true, transparent: true, depthWrite: false, depthTest: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 45; this.mesh.name = 'mist'; this.mesh.userData.noCollide = true
  }
  frame(banks: Mist[], eyes: Vector3[], time: number, most: number) {
    const { list, dice } = this; list.length = 0; const wrap = (x: number) => x - Math.floor(x), far = (x: number, z: number, y?: number) => { let d = Infinity; for (const e of eyes) d = Math.min(d, (x - e.x) ** 2 + (z - e.z) ** 2 + (y === undefined ? 0 : (y - e.y) ** 2)); return d }
    for (const m of banks) {
      const b = m._bank, S = m.size, wide = b.half.x * 2, long = b.half.z * 2, thick = b.thick / COVERS; if (thick < 0.02) continue; const up = m._kind === 'rises', round = m._kind === 'round', floor = m._spots, size = floor ? 1.8 : clamp(Math.min(wide, long) * (round ? 0.42 : 0.36), 0.35, 2.8), n = floor ? 0 : Math.ceil(clamp(wide * long / (size * size) * (round ? 1.6 : 0.9), 5, 26))
      const put = (x: number, y: number, z: number, size: number, tall: number, a: number, seed: number) => { list.push({ d: far(x, z, y), n: [x, y, z, size, m.color.r, m.color.g, m.color.b, clamp(a * (1 - Math.exp(-thick * (floor ? 1.1 : 0.62) /* one looks along a floor, through more of it */)), 0, 0.92), seed, tall] }) }
      if (floor) for (let i = 0; i < floor.length * 2; i++) { const p = floor[i >> 1], d = far(p.x, p.z); if (d > 400) continue; const k = i % MOST * 3, t = time * m.drift * 0.25; put(p.x + Math.sin(t + dice[k] * 6.28) * 0.9, p.y + S.y * 0.45, p.z + Math.cos(t * 0.8 + dice[k + 1] * 6.28) * 0.9, size, clamp(S.y / size * 0.75, 0.2, 1), 1 - d / 400, dice[k + 2]) }
      for (let i = 0; i < n; i++) {
        const k = (i * 37 + Math.floor(m._seed)) % MOST * 3, a = dice[k], c = dice[k + 1], e = dice[k + 2], t = time * m.drift
        if (up) { const f = wrap(e + time * m.rise / S.y), w = 0.35 + 0.65 * f; put(m.pos.x + (a - 0.5) * wide * w * 0.7, m.pos.y + f * S.y, m.pos.z + (c - 0.5) * long * w * 0.7, size * (0.5 + 0.9 * f), 1, smooth(0, 0.12, f) * (1 - f) * 1.2, e); continue }
        const x = wrap(a + t * 0.5 / wide) * 2 - 1, z = wrap(c + t * 0.36 / long) * 2 - 1, edge = round ? 1 : smooth(1, 0.55, Math.abs(x)) * smooth(1, 0.55, Math.abs(z)), y = round ? (e * 2 - 1) * 0.75 : 0, r = round ? 0.62 : 1
        put(b.mid.x + x * b.half.x * r, round ? b.mid.y + y * b.half.y * 0.8 : m.pos.y + S.y * (0.2 + 0.35 * e), b.mid.z + z * b.half.z * r, size, round ? 1 : clamp(S.y / size * 0.75, 0.2, 1), edge, e)
      }
    }
    list.sort((a, b) => a.d - b.d); list.length = Math.min(list.length, most); list.reverse(); const g = this.mesh.geometry, spot = g.attributes.spot.array as Float32Array, look = g.attributes.look.array as Float32Array, more = g.attributes.more.array as Float32Array
    list.forEach(({ n }, i) => { spot.set(n.slice(0, 4), i * 4); look.set(n.slice(4, 8), i * 4); more.set(n.slice(8), i * 2) }); g.instanceCount = list.length; this.mesh.visible = list.length > 0; for (const k of ['spot', 'look', 'more']) g.attributes[k].needsUpdate = true
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** All banks of a scene. */
export class Mists {
  readonly list: Mist[] = []; private puffs?: Puffs
  constructor(readonly g: Game) {}
  add(m: Mist): Mist { this.list.push(m); return m }
  make(o: MistOptions): Mist {
    check(o, 'MistOptions', 'g.mist'); if (o.size && o.r !== undefined) fail('g.mist() was given size and r.', 'size is a bank that lies on the ground, r a round cloud: give one of them.')
    if (o.size && !(Array.isArray(o.size) && o.size.length === 3 && o.size.every((n) => n > 0))) fail(`g.mist(): size is ${JSON.stringify(o.size)}.`, 'Give three lengths in metres, wide, high and long: size: [12, 1.5, 8].')
    const { g } = this, at = toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.mist at'), flat = Array.isArray(o.at) && o.at.length === 2, land = flat && !o.r && !o.rise && !!g.terrainHeight?.(at.x, at.z)
    if (this.list.length > 200) fail('There are more than 200 banks of mist.', 'Give those that come again and again an end, seconds: 6, or keep one and move its pos.')
    return this.add(new Mist(g, o.r ? 'round' : o.rise ? 'rises' : 'lies', { ...o, at }, land ? DEEP : 0))
  }
  at(place: Place) { const p = toVec(place, new Vector3(), (x, z) => this.g.groundAt(x, z), 'g.mist.at()'); let sum = 0; for (const m of this.list) sum += m._at(p); return sum }
  /** How much of a view from one place to another gets through, 0..1. */
  clear(a: Vector3, b: Vector3): number { let sum = 0; for (const m of this.list) sum += m._along(a, b); return sum ? Math.exp(-sum * COVERS) : 1 }
  tick() { for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i]._tick()) this.list.splice(i, 1) }
  frame(dt: number) {
    const { g, list } = this, { pipeline: P, rigs, quality } = g.render, { banks } = P.air; banks.length = 0; for (const m of list) { m._frame(dt); banks.push(m._bank) }
    // The light in the air shows them wherever there is any; elsewhere clouds take their place.
    if (list.length && !P.air.wanted) { if (!this.puffs) { this.puffs = new Puffs(); P.late.add(this.puffs.mesh) } this.puffs.frame(list, rigs.map((r) => r.three.position), GLOBALS.gTime.value, quality.name === 'low' ? 90 : MOST) } else if (this.puffs) this.puffs.mesh.visible = false
  }
  end() { this.list.length = 0; this.g.render.pipeline.air.banks.length = 0; this.puffs?.dispose(); this.puffs = undefined }
}
/** @internal */ export const mistsOf = (g: Game): Mists => (g as any)._mists

export const mistPlugin: Plugin = {
  name: 'mist',
  install(g) {
    const M = (g as any)._mists = new Mists(g), high = (p: Place) => { const v = toVec(p, new Vector3(), (x, z) => g.groundAt(x, z), 'g.mist.clear()'), e = p as any; if (e?.pos) v.y += e.height ? e.height * 0.8 : 1; return v }
    g.mist = Object.assign((o: MistOptions) => M.make(o), { at: (p: Place) => M.at(p), clear: (a: Place, b: Place) => M.clear(high(a), high(b)) })
  },
  tick(g) { mistsOf(g).tick() },
  frame(g, dt) { mistsOf(g).frame(dt) },
  sceneEnd(g) { mistsOf(g).end() },
}
