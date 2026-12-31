// How firmly feet hold: ice, oil, mud, glue. Everybody who walks asks here what is under them; whoever slides or sticks is seen and heard doing it.
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshPhysicalMaterial, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed } from '../core/errors'
import { clamp, fxRng, noise2, toColor, toVec, type Place, type Tint } from '../core/math'
import { hook, type Hook } from '../gpu/shader'
import type { RecipeOptions } from '../audio/dsp'

export type PuddleKind = 'ice' | 'oil' | 'water' | 'mud' | 'glue'
export interface PuddleOptions {
  /** Its middle. It lies on whatever is there, and goes along if that moves. */
  at: Place
  /** Metres from the middle to its ragged edge. Default 1.6. */
  r?: number
  /** A rectangle with soft corners instead: width and depth in metres. */
  size?: [number, number]
  /** Turns a rectangle, in radians. */
  rot?: number
  /** Another grip than its kind has: 1 is firm ground, 0.15 ice; above 1 it holds feet back. */
  grip?: number
  /** Seconds until it has dried up. Default: it stays. */
  seconds?: number
  color?: Tint
}
/** Grip, and how it looks: colour, how rough, how thick it lies, and what the shader draws on it. */
const KINDS: Record<PuddleKind, { grip: number; color: string; rough: number; high: number; look: number }> = {
  ice: { grip: 0.15, color: '#b9e4f7', rough: 0.07, high: 0.03, look: 0 }, oil: { grip: 0.06, color: '#15131b', rough: 0.05, high: 0.012, look: 1 }, water: { grip: 0.5, color: '#6fa9bd', rough: 0.04, high: 0.01, look: 2 },
  mud: { grip: 1.5, color: '#5d4029', rough: 0.42, high: 0.035, look: 3 }, glue: { grip: 2.2, color: '#ffc93f', rough: 0.12, high: 0.06, look: 4 },
}
/** Share of its speed that somebody keeps where feet stick: 0.6 in mud, 0.4 in glue. */
export const slowed = (grip: number) => 1 / (1 + 1.3 * (grip - 1))
const lying = new WeakMap<Game, Puddle[]>(), _v = new Vector3(), _q = new Quaternion()
/** How firmly feet hold at a place, on what is there: 1 on firm ground. */
export function gripAt(g: Game, on: Entity | undefined, at: Vector3): number {
  const l = lying.get(g); if (l?.length) for (let i = l.length - 1; i >= 0; i--) if (l[i].has(at)) return l[i].grip
  const own = on?.data.grip; return own === undefined ? g._slips?.(at.x, at.z, at.y) ?? 1 : typeof own === 'function' ? own(at.x, at.z) : own
}

/** What lies at a place, if anything does: the one on top. */
export function puddleAt(g: Game, at: Vector3): Puddle | undefined { const l = lying.get(g); if (l) for (let i = l.length - 1; i >= 0; i--) if (l[i].has(at)) return l[i]; return undefined }

/** What is drawn on each kind: frost and cracks, colours of a thin film, ripples, clods, bubbles. */
const PUDDLE: Hook = {
  name: 'puddle', attrs: 'aRim: f32', vary: 'rim: f32, own: vec2f', vertex: 'v.rim = in.aRim; v.own = in.position.xz; ',
  defs: `#include noise
fn cellar(p: vec2f) -> vec2f { let i = floor(p); let f = p - i; var a = 9.0; var b = 9.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = vec2f(f32(x), f32(y)); let q = c + vec2f(hash21(i + c), hash21(i + c + 37.0)) - f; let d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) { b = d; } } } return sqrt(vec2f(a, b)); }`,
  surface: `
  let p = v.own; let deep = smoothstep(0.0, 0.3, v.rim); var n = vec2f(noise2(p * 5.0), noise2(p * 5.0 + 19.0)) - 0.5;
  if (m.look < 0.5) { let c = cellar(p * 1.3); let line = smoothstep(0.045, 0.0, c.y - c.x) * 0.55 + smoothstep(0.02, 0.0, abs(noise2(p * 2.6 + 4.0) - 0.5)) * 0.3; s.albedo = mix(s.albedo * (0.82 + 0.3 * noise2(p * 0.9)), vec3f(0.94, 0.98, 1.0), max(line, 1.0 - deep)); s.rough = mix(s.rough, 0.5, max(line, 1.0 - deep)); n *= 0.1; }
  else if (m.look < 1.5) { let k = 6.0 * noise2(p * 1.1 + g.time * 0.05) + v.rim * 2.0; s.albedo += vec3f(0.09, 0.07, 0.12) * (0.5 + 0.5 * cos(k + vec3f(0.0, 2.1, 4.2))) * deep; n *= 0.05; }
  else if (m.look < 2.5) { n = vec2f(sin(p.x * 9.0 + g.time * 2.0), cos(p.y * 8.0 - g.time * 1.7)) * 0.03; s.albedo *= 0.55; }
  else if (m.look < 3.5) { let b = noise2(p * 3.2); s.albedo *= 0.7 + 0.6 * b; s.rough = mix(0.85, s.rough, smoothstep(0.45, 0.6, noise2(p * 1.7 + 8.0))); n *= 0.7; }
  else { let c = cellar(p * 2.4 + vec2f(0.0, g.time * 0.04)); let bubble = smoothstep(0.26, 0.18, c.x); s.albedo = mix(s.albedo * vec3f(0.95, 0.72, 0.4), s.albedo * 1.12, deep); n = n * 0.12 + (fract(p * 2.4) - 0.5) * 0.25 * bubble; s.albedo += vec3f(0.12) * bubble; }
  s.normal = normalize(s.normal + vec3f(n.x, 0, n.y)); s.alpha *= smoothstep(0.0, 0.05, v.rim) * m.dry;`,
}
/** Places round a rectangle of half that size with corners as round as r, half a metre apart, and which way its edge faces there: x, z, x, z. */
function around(H: readonly [number, number], r: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = []; for (let s = 0; s < 4; s++) {
    const nx = [0, 1, 0, -1][s], nz = [1, 0, -1, 0][s], tx = nz, tz = -nx, long = H[s % 2] - r, far = H[1 - s % 2], n = Math.max(1, Math.ceil(long * 4))
    for (let i = 0; i < n; i++) { const a = long * (2 * i / n - 1); out.push([nx * far + tx * a, nz * far + tz * a, nx, nz]) } for (let i = 0; i < 6; i++) { const a = i * Math.PI / 12, c = Math.cos(a), k = Math.sin(a), x = nx * c + tx * k, z = nz * c + tz * k; out.push([nx * (far - r) + tx * long + x * r, nz * (far - r) + tz * long + z * r, x, z]) }
  } return out
}
/** A patch of ice, oil, water, mud or glue on any ground. */
export class Puddle {
  /** Its middle now. */ readonly pos = new Vector3(); /** How firmly feet hold on it. */ grip: number; /** Metres from the middle to its edge. */ readonly r: number; alive = true; /** What colour it has. */ readonly hue: Color
  private mesh?: Mesh; private on?: Entity; private own = new Vector3(); private yaw: number; private half?: [number, number]; private until: number; private dry = { value: 1 }; private side = { c: 1, s: 0 }; /** How round the corners of a rectangle are, and what makes the edge of a round one ragged. */ private readonly soft: number; private readonly seed: number
  constructor(readonly g: Game, readonly kind: PuddleKind, readonly o: PuddleOptions) {
    const K = pickNamed(KINDS, kind, 'puddle', 'g.puddle'); if (o.at === undefined) fail('g.puddle() was not told where.', "Example: g.puddle('ice', { at: [0, 8], r: 3 }).")
    this.hue = toColor(o.color ?? K.color, new Color()); this.grip = o.grip ?? K.grip; if (o.size) this.half = [o.size[0] / 2, o.size[1] / 2]; this.r = this.half ? Math.hypot(...this.half) : o.r ?? 1.6; if (!(this.r > 0)) fail(`g.puddle: r is ${o.r}.`, 'Give metres: 1.6 is a puddle, 6 a pond.'); this.yaw = o.rot ?? 0; this.until = o.seconds ? g.time + o.seconds : Infinity
    toVec(o.at, this.pos, (x, z) => g.groundAt(x, z), 'g.puddle'); const h = g.physics.ground(this.pos.x, this.pos.z, this.pos.y + 1); if (h && Math.abs(h.y - this.pos.y) < 1) { this.pos.y = h.y; if (h.entity?.body?.kind === 'kinematic') this.on = h.entity } this.own.copy(this.pos); if (this.on) this.own.sub(this.on.pos).applyQuaternion(_q.copy(this.on.quat).invert()); this.soft = this.half ? Math.min(1.2, 0.5 * Math.min(...this.half)) : 0; this.seed = this.pos.x * 3.1 + this.pos.z * 1.7; this.turn(); this.show(K)
  }
  private turn() { this.side.c = Math.cos(this.yaw); this.side.s = Math.sin(this.yaw) }
  /** Metres from the edge inwards, below 0 outside: it holds feet exactly where it is seen. */
  private depth(x: number, z: number) {
    const { c, s } = this.side, u = x * c - z * s, v = x * s + z * c, H = this.half; if (!H) return this.edge(u, v) - Math.sqrt(u * u + v * v)
    const r = this.soft, a = Math.abs(u) - H[0] + r, b = Math.abs(v) - H[1] + r; return r - (a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b))
  }
  /** How far a round one reaches that way: its edge is ragged. */
  private edge(u: number, v: number) { const l = Math.sqrt(u * u + v * v) || 1, x = u / l, z = v / l, { seed } = this; return this.r * (1 + 0.1 * noise2(x * 1.7 + seed, z * 1.7) + 0.04 * noise2(x * 6, z * 6 + seed)) }
  /** Is a place on it? */
  has(at: Place) { const p = toVec(at, _v); if (Math.abs(p.y - this.pos.y) > 0.9) return false; return this.depth(p.x - this.pos.x, p.z - this.pos.z) > 0 }
  /** @internal */ tick() { const on = this.on; if (on?.alive) { this.pos.copy(this.own).applyQuaternion(on.quat).add(on.pos) } if (on && !on.alive || this.g.time > this.until) this.remove() }
  /** @internal */ frame() { this.dry.value = clamp((this.until - this.g.time) / 1.5) }
  /** Takes it away. */
  remove() { if (!this.alive) return; this.alive = false; const l = lying.get(this.g)!; l.splice(l.indexOf(this), 1); this.mesh?.removeFromParent(); this.mesh?.geometry.dispose(); (this.mesh?.material as MeshPhysicalMaterial | undefined)?.dispose() }
  private show(K: typeof KINDS.ice) {
    const { g, half: H, on } = this; if (!g.materials) return; const rings = 7, line = H && around(H, this.soft), n = line?.length ?? 44, pos: number[] = [], rim: number[] = [], idx: number[] = [], _p = new Vector3(), look = { value: K.look }, { c, s } = this.side
    for (let i = 0; i <= rings; i++) for (let k = 0; k < n; k++) {
      // Lines one inside the other, each as deep in from the edge all the way round.
      let u: number, v: number, d: number; const f = Math.pow(i / rings, 0.72)
      if (line) { const [x, z, nx, nz] = line[k], [w, h] = H!; d = Math.min(w, h) * (1 - f); const by = Math.min(d, this.soft); u = clamp(x - nx * by, d - w, w - d); v = clamp(z - nz * by, d - h, h - d) } else { const a = k / n * Math.PI * 2, X = Math.sin(a), Z = Math.cos(a), far = this.edge(X, Z); u = X * far * f; v = Z * far * f; d = far * (1 - f) }
      _p.set(u * c + v * s, 0, -u * s + v * c); if (on) _p.applyQuaternion(on.quat); _p.add(this.pos); const y = on ? _p.y : g.physics.ground(_p.x, _p.z, this.pos.y + 1)?.y ?? this.pos.y, lift = Math.abs(y - this.pos.y) < 1 ? y : this.pos.y, high = K.high * (1 - (i / rings) ** 5) + 0.006
      pos.push(_p.x - this.pos.x, lift - this.pos.y + high, _p.z - this.pos.z); rim.push(d); if (i) { const j = (k + 1) % n, o = i * n; idx.push(o - n + k, o + k, o + j, o - n + k, o + j, o - n + j) }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('aRim', new Float32BufferAttribute(rim, 1)); geo.setIndex(idx); geo.computeVertexNormals()
    const mat = hook(new MeshPhysicalMaterial({ color: this.hue, roughness: K.rough, metalness: 0, clearcoat: 1, clearcoatRoughness: K.look === 3 ? 0.35 : 0.04, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { ...PUDDLE, uniforms: { look, dry: this.dry } }); mat.name = `puddle of ${this.kind}`
    const m = this.mesh = new Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = -20; m.name = mat.name; m.userData.noCollide = true
    if (on) { m.position.copy(this.own); m.quaternion.copy(_q.copy(on.quat).invert()); on.object.add(m) } else { m.position.copy(this.pos); g.scene.add(m) }
  }
}

/** Who slides or sticks now, for what is seen and heard of it. Looks only. */
const said = new WeakMap<Entity, { t: number; way: number }>()
function slip(g: Game, e: any, dt: number) {
  const m = e.mover, k = m.grip as number, v = e.vel, now = Math.hypot(v.x - m.carry.x * (e.walker?.o.ball ? 1 : 0), v.z - m.carry.z * (e.walker?.o.ball ? 1 : 0)); let s = said.get(e); if (!s) said.set(e, s = { t: 0, way: 0 }); s.t -= dt; if (s.t > 0) return
  const tall = e.height ?? 1.5, puddle = lying.get(g)?.find((p) => p.has(e.pos)), hue = puddle ? { ice: '#e9f7ff', oil: '#2b2632', water: '#d8f0ff', mud: '#5d4029', glue: '#ffd25e' }[puddle.kind] : k < 1 ? '#e9f7ff' : '#8a6a45'
  if (k < 0.7) {
    // It goes another way than it wants to.
    const w = e.wish, top = e.speed ?? 5, dx = w ? v.x - w.x * top : 0, dz = w ? v.z - w.z * top : 0, off = Math.hypot(dx, dz) * (1 - k); if (now < 1.4 || off < 1.6) return; s.t = 0.07
    g.fx?.('skate', e.pos, { dir: { x: v.x / now, y: 0.25, z: v.z / now } as any, scale: clamp(off / 5, 0.5, 1.4) * tall * 0.75, color: hue, sfx: false }); if ((s.way += 0.07) > 0.26) { s.way = 0; g.sfx?.(SCRAPE, { at: e, volume: clamp(off / 9, 0.12, 0.5), pitch: 0.85 + fxRng.next() * 0.3 }) }
  } else if (k > 1.25 && now > 0.7) { s.t = 0.34 / Math.max(0.6, now / 2.5); g.fx?.('squelch', e.pos, { scale: tall * 0.7, color: hue, sfx: false }); g.sfx?.(SMACK, { at: e, volume: 0.3, pitch: 0.8 + fxRng.next() * 0.5 }) }
}
const SCRAPE: RecipeOptions = { wave: 'noise', seconds: 0.24, attack: 0.03, filter: 'band', cutoff: 3400, cutoffTo: 1900, q: 1.4, fade: 2, volume: 0.5 }, SMACK: RecipeOptions = { volume: 0.6, layers: [{ wave: 'noise', seconds: 0.09, filter: 'low', cutoff: 900, cutoffTo: 260, fade: 3, volume: 1.2 }, { wave: 'sine', freq: 190, to: 420, seconds: 0.08, fade: 2, volume: 0.5 }] }

declare module '../game' {
  interface Game {
    /** A patch on the ground that changes how feet hold: 'ice', 'oil' and 'water' let them slide, 'mud' and 'glue' hold them back. g.puddle('ice', { at: [0, 8], r: 3 }). A whole floor: grip: 0.15 on any shape, platform or g.floor. */
    puddle(kind: PuddleKind, o: PuddleOptions): Puddle
  }
}
export const gripPlugin: Plugin = {
  name: 'grip', order: 25,
  install(g) {
    g.puddle = (kind, o) => { check(o, 'PuddleOptions', 'g.puddle'); const p = new Puddle(g, kind, o); let l = lying.get(g); if (!l) lying.set(g, l = []); l.push(p); return p }
  },
  sceneStart(g) {
    if (!g.fx || g.fx.names().includes('skate')) return
    g.fx.define('skate', { about: 'Somebody slides: chips and powder thrown up where the feet scrape. dir is the way they go', color: '#e9f7ff', dir: [0, 0.2, 1], where: 'feet', layers: [{ sprite: 'puff', count: 3, shape: 'disc', r: 0.14, go: 'dir', spread: 0.9, speed: [0.8, 2.4], drag: 3.4, life: [0.22, 0.5], size: [0.1, 0.42], alpha: [0.7, 0], wear: [0.05, 0.7] }, { sprite: 'dot', count: 5, shape: 'disc', r: 0.16, go: 'dir', spread: 0.8, speed: [1.4, 3.8], lift: [0.4, 1.4], gravity: 9, life: [0.25, 0.55], size: 0.035, alpha: [1, 0.2] }] })
    g.fx.define('squelch', { about: 'A foot comes out of mud or glue', color: '#5d4029', where: 'feet', layers: [{ sprite: 'drop', count: 6, shape: 'disc', r: 0.14, go: 'up', spread: 1.3, speed: [0.9, 2.2], gravity: 10, life: [0.3, 0.5], size: 0.06, vary: 0.5, alpha: 1 }] })
  },
  tick(g) { const l = lying.get(g); if (l) for (const p of [...l]) p.tick() },
  frame(g, dt) { const l = lying.get(g); if (l) for (const p of l) p.frame(); if (!g.paused) for (const e of g.entities as any[]) if (e.alive && e.mover?.grounded && e.mover.grip !== 1 && !e.parent) slip(g, e, dt * g.speed) },
  sceneEnd(g) { const l = lying.get(g); if (l) for (const p of [...l]) p.remove() },
}
