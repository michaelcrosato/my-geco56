// Trails and beams: smooth strips rebuilt every frame and drawn together in one call.
import { Box3, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, GLSL3, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Uint16BufferAttribute, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { clamp, fxRng, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../render/chunks'
import { AIR, DEPTH_FRAG, LIGHT_VERT } from './particles'

const TRAILS = { glow: 0, slash: 1, smoke: 2, tyre: 3, wind: 6, solid: 7 } as const, BEAMS = { laser: 4, lightning: 5, flow: 8, tracer: 0 } as const
export interface TrailOptions {
  color?: Tint
  /** Metres. Default 0.25. */
  width?: number
  /** Seconds until each part of the tail is gone. Default 0.35. */
  seconds?: number
  /** For blades: where the edge starts and ends, relative to the thing: from: [0, 0.2, 0], to: [0, 1.1, 0]. */
  from?: [number, number, number]
  to?: [number, number, number]
  /** 'glow' a line of light, 'slash' the arc of a blade (default with from and to), 'swing' one stroke of what a character holds, or of its fastest hand or foot, 'smoke', 'tyre' marks on the ground, 'wind' thin white streaks, 'solid' a band of colour. */
  kind?: keyof typeof TRAILS | 'swing'
  /** Brightness. Default 2 for light. */
  power?: number
  /** Where it is attached, relative to the thing. */
  at?: [number, number, number]
  /** Seconds to wait before it starts. */
  delay?: number
  /** With 'swing', for bodies that neither hold a thing nor have limbs: how far the arc reaches, in metres. Default 2. */
  reach?: number
}
export interface BeamOptions {
  color?: Tint
  /** Metres. Default 0.16. */
  width?: number
  /** How long it shows. Default 0.18. 0 keeps it until stop(). */
  seconds?: number
  /** 'laser' (default), 'lightning', 'flow' a soft stream that pulses along, 'tracer' the streak of a bullet. */
  kind?: keyof typeof BEAMS
  /** Brightness. Default 2.5. */
  power?: number
  /** Metres it arches upwards in the middle. */
  arch?: number
}
/** Entities are followed; places are taken as they are now. */
const still = (p: Place | Entity): Place | Entity => p instanceof Entity ? p : toVec(p, new Vector3(), undefined, 'g.beam')
interface Knot { a: Vector3; b: Vector3; t: number; gap: boolean; /** The shoulder a stroke turns around. */ c?: Vector3 }
const LIMB = /hand|fist|foot|paw|claw|hoof/i
/** The tail of something that moves. */
export class Trail {
  /** Turn it off and on, for swings and drifts. */ on = true
  alive = true; readonly color = new Color(); width = 0.25; seconds = 0.35; power = 2
  /** @internal */ _kind = 0; _knots: Knot[] = []; _from?: Vector3; _to?: Vector3; _at = new Vector3(); _was = false; _seed = 0; _life = Infinity; _wait = 0; _item?: Object3D; _swing?: { reach: number; own: boolean; /** Hands and feet, and where they were a frame ago, seen from the body. */ limbs?: { ob: Object3D; at: Vector3 }[] }
  constructor(/** @internal */ readonly _what: Entity | Object3D | (() => Place)) {}
  /** Ends it. The tail that is left fades away. */
  stop() { this._life = 0 }
}
/** A line of light between two places. */
export class Beam {
  alive = true; readonly color = new Color(); width = 0.16; power = 2.5; from: Place | Entity; to: Place | Entity
  /** @internal */ _kind = 0; _age = 0; _life = 0.18; _fade = 0; _arch = 0; _seed = 0; _a = new Vector3(); _b = new Vector3(); _points: Vector3[] = []; _forks: Vector3[][] = []; _next = 0
  constructor(from: Place | Entity, to: Place | Entity) { this.from = from; this.to = to }
  /** Moves its ends. */
  set(from: Place | Entity, to: Place | Entity) { this.from = still(from); this.to = still(to) }
  stop(seconds = 0.12) { if (!this._fade) { this._fade = Math.max(0.01, seconds); this._life = this._age + this._fade } }
}

const VERT = /* glsl */`precision highp float; precision highp int; in vec4 r0, r1, r2, r3; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 cameraPosition;
out vec4 vC, vS, vL, vAir; ${LIGHT_VERT}${AIR}
void main() {
  vec3 p = r0.xyz, to = cameraPosition - p; if ( r0.w != 0.0 ) { vec3 s = cross( r1.xyz, to ); float l = length( s ); p += ( l > 1e-4 ? s / l : vec3( 0.0, 1.0, 0.0 ) ) * r0.w; }
  vec4 mv = viewMatrix * vec4( p, 1.0 ); int k = int( r3.y + 0.5 ); if ( k == 3 ) mv.xyz *= 1.0 - 0.035 / max( -mv.z, 0.2 ) * 2.0; gl_Position = projectionMatrix * mv;
  vC = r2; vS = vec4( r3.x, r1.w, r3.z, r3.w ); vL = vec4( 1.0, 1.0, 1.0, -mv.z );
  if ( k == 2 || k == 7 || k == 3 ) { vec3 l, ld; lampsAt( p, 0.5, l, ld ); vL.rgb = ( skyFrom( vec3( 0.0, 1.0, 0.0 ) ) + skyFrom( vec3( 0.0, -1.0, 0.0 ) ) ) * 0.5 + sunAt( p, -mv.z ) * 0.6 + l * 0.7; }
  vAir = gFog.x > 0.0 ? gecoAir( p, cameraPosition ) : vec4( 0.0 );
}`
const FRAG = /* glsl */`precision highp float; precision highp int; uniform sampler2D uNoise; uniform float gTime; uniform vec4 uToon; in vec4 vC, vS, vL, vAir; flat in int vK; out vec4 o;
${DEPTH_FRAG}
void main() {
  /* u across: -1..1; v along: 0 at the head, 1 at the tail; m metres along */ float u = vS.x, v = vS.y, power = vS.z, m = vS.w, a = abs( u ), c = uToon.x; vec3 col; float al, add = 0.85; int k = vK;
  if ( k == 0 ) { float n = texture( uNoise, vec2( m * 0.35 - gTime * 1.4, u * 0.25 ) ).r, body = pow( 1.0 - a, 1.6 ), core = smoothstep( 0.42, 0.05, a ); al = ( 1.0 - v ) * ( 1.0 - v ); col = ( vC.rgb * body * ( 0.75 + 0.5 * n ) + mix( vC.rgb, vec3( 1.0 ), 0.5 ) * core * ( 1.0 - v ) * 0.9 ) * power; al *= max( body, core ); col /= max( max( body, core ), 0.05 ); add = 0.55; }
  else if ( k == 1 ) { float x = u * 0.5 + 0.5, n = texture( uNoise, vec2( v * 0.35 + m * 0.05, x * 1.6 ) ).b * 0.6 + texture( uNoise, vec2( v * 0.12, x * 4.0 + 0.3 ) ).r * 0.5; float edge = smoothstep( 1.0, 0.93, x ) , rim = smoothstep( 0.62, 0.97, x ) * edge;
    float f = pow( x, 1.3 ) * edge * ( 0.55 + 0.75 * n ) + rim * 0.6; f *= 1.0 - v * v; float lo = v * 0.55; al = mix( smoothstep( lo, lo + 0.45, f ), smoothstep( lo + 0.12, lo + 0.17, f ), c ); col = mix( vC.rgb, vec3( 1.0 ), rim * ( 1.0 - v ) * 0.8 ) * power * ( 0.6 + rim * 0.9 ); add = 0.45; }
  else if ( k == 2 ) { float n = texture( uNoise, vec2( m * 0.22, u * 0.3 + v * 0.4 ) ).b, f = ( 1.0 - a * a ) * ( 1.0 - v ) * 1.3 - n * 0.65; al = mix( smoothstep( 0.0, 0.5, f ), smoothstep( 0.1, 0.16, f ), c ) * 0.8; col = vC.rgb * vL.rgb * ( 1.0 + 0.25 * ( n - 0.5 ) ); add = 0.0; }
  else if ( k == 3 ) { float n = texture( uNoise, vec2( m * 0.7, u * 0.35 ) ).b, g = smoothstep( 0.98, 0.72, a ) * ( 0.55 + 0.45 * smoothstep( 0.1, 0.2, abs( fract( u * 2.0 ) - 0.5 ) ) ); al = g * smoothstep( 1.0, 0.7, v ) * ( 0.45 + 0.7 * n ); col = vC.rgb * vL.rgb; add = 0.0; }
  else if ( k == 4 ) { float n = texture( uNoise, vec2( m * 0.22 - gTime * 5.0, u * 0.22 + gTime ) ).r, core = smoothstep( 0.3 + 0.1 * n, 0.1, a ), body = exp( -a * a * 5.0 ) * ( 0.55 + 0.7 * n ) * smoothstep( 1.0, 0.8, a ); al = max( core, body ); col = ( vC.rgb * body * 1.1 + mix( vC.rgb, vec3( 1.0 ), 0.85 ) * core * 1.6 ) / max( al, 0.05 ) * power; }
  else if ( k == 5 ) { float core = smoothstep( 0.16, 0.05, a ), body = exp( -a * 5.5 ) * smoothstep( 1.0, 0.6, a ); al = max( core, body * 0.7 ); col = ( vC.rgb * body * 1.3 + mix( vC.rgb, vec3( 1.0 ), 0.8 ) * core * 2.2 ) / max( al, 0.05 ) * power; }
  else if ( k == 6 ) { al = pow( 1.0 - a, 1.5 ) * ( 1.0 - v ) * smoothstep( 0.0, 0.12, v ); col = vC.rgb * power; add = 0.35; }
  else if ( k == 7 ) { al = smoothstep( 1.0, 0.94, a ) * smoothstep( 1.0, 0.92, v ); col = vC.rgb * ( vL.rgb * ( 0.85 + 0.3 * u ) + max( power - 1.0, 0.0 ) ); add = 0.0; }
  else { float n = texture( uNoise, vec2( m * 0.3 - gTime * 1.6, u * 0.3 ) ).r, s = 0.5 + 0.5 * sin( ( m * 1.1 - gTime * 2.4 ) * 6.2831853 ), body = pow( 1.0 - a, 1.4 ) * ( 0.45 + 0.6 * n + 0.35 * s ), core = smoothstep( 0.35, 0.05, a ) * ( 0.4 + 0.8 * s ); al = max( body, core ); col = ( vC.rgb * body + mix( vC.rgb, vec3( 1.0 ), 0.65 ) * core ) / max( al, 0.05 ) * power; }
  al = clamp( al, 0.0, 1.0 ) * vC.a; if ( k != 3 ) al *= clamp( ( behind( ivec2( gl_FragCoord.xy ) ) - vL.w ) / 0.12, 0.0, 1.0 ) * smoothstep( 0.1, 0.5, vL.w ); if ( al < 0.003 ) discard;
  float x = al * ( 1.0 - add ); o = vec4( mix( col * al, vAir.rgb * x, vAir.a ), x );
}`

const MAXV = 8192, F = 16, _p = new Vector3(), _q = new Vector3(), _t = new Vector3(), _s = new Vector3(), _a0 = new Vector3(), _a1 = new Vector3(), _box = new Box3(), _m = new Matrix4(), UP = new Vector3(0, 1, 0)
/** A smooth curve through four points. */
const smoothPoint = (p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number, out: Vector3) => { const t2 = t * t, t3 = t2 * t, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); return out.set(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z)) }
/** Between two moments a blade goes around the shoulder and not straight: this puts a point back at its distance from there. */
const round = (k: Knot, l: Knot, end: 'a' | 'b', f: number, p: Vector3) => { const r = k[end].distanceTo(k.c!), q = r + (l[end].distanceTo(l.c!) - r) * f; _s.lerpVectors(k.c!, l.c!, f); p.sub(_s); const d = p.length(); if (d > q * 0.3) p.multiplyScalar(q / d); p.add(_s) }
export class Ribbons {
  readonly trails: Trail[] = []; readonly beams: Beam[] = []; readonly mesh: Mesh
  private geo = new BufferGeometry(); private buf: InterleavedBuffer; private index: Uint16BufferAttribute; private v = 0; private i = 0; private open = false; private time = 0
  constructor(readonly g: Game, shared: Record<string, any>, readonly floorAt: (p: Vector3, up?: number) => number) {
    this.buf = new InterleavedBuffer(new Float32Array(MAXV * F), F); this.buf.setUsage(DynamicDrawUsage); for (let i = 0; i < 4; i++) this.geo.setAttribute('r' + i, new InterleavedBufferAttribute(this.buf, 4, i * 4))
    this.index = new Uint16BufferAttribute(new Uint16Array(MAXV * 3), 1); this.index.setUsage(DynamicDrawUsage); this.geo.setIndex(this.index)
    const flat = (s: string) => s.replace('out vec4 vC, vS, vL, vAir;', 'out vec4 vC, vS, vL, vAir; flat out int vK;').replace('vC = r2;', 'vK = k; vC = r2;')
    const m = new RawShaderMaterial({ name: 'ribbons', glslVersion: GLSL3, vertexShader: flat(VERT), fragmentShader: FRAG, uniforms: { ...GLOBALS, ...shared }, side: 2, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
    this.mesh = new Mesh(this.geo, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 50; this.mesh.name = 'ribbons'
  }
  trail(what: Entity | Object3D | (() => Place), o: TrailOptions = {}): Trail {
    check(o, 'TrailOptions', 'g.trail'); if (!(what instanceof Entity) && !(what as any)?.isObject3D && typeof what !== 'function') fail('g.trail() needs something that moves first.', "An entity, a three.js object, or a function that gives a place: g.trail(arrow, { color: 'gold', width: 0.2 }).")
    const t = new Trail(what), swing = o.kind === 'swing', blade = swing || !!(o.from && o.to), kind = swing ? 'slash' : (o.kind as keyof typeof TRAILS | undefined) ?? (blade ? 'slash' : 'glow'); t._kind = TRAILS[kind]; t._wait = o.delay ?? 0; toColor(o.color ?? (kind === 'tyre' ? '#15120f' : kind === 'smoke' ? '#c9c4bd' : kind === 'wind' ? '#ffffff' : '#9fd8ff'), t.color)
    t.width = o.width ?? (kind === 'smoke' ? 0.5 : kind === 'wind' ? 0.06 : 0.25); t.seconds = o.seconds ?? (blade ? 0.2 : kind === 'tyre' ? 6 : kind === 'smoke' ? 0.9 : 0.35); t.power = o.power ?? (kind === 'wind' ? 0.8 : kind === 'solid' ? 1 : 2); t._seed = fxRng.next() * 40
    if (o.from && o.to) { t._from = new Vector3().fromArray(o.from); t._to = new Vector3().fromArray(o.to) }
    if (swing) { t._swing = { reach: o.reach ?? 2, own: o.color !== undefined }; t._life = o.seconds ?? 0.24; t.seconds = 0.2 } if (o.at) t._at.fromArray(o.at)
    if (this.trails.length > 160) this.trails.shift()!.alive = false; this.trails.push(t); return t
  }
  beam(from: Place | Entity, to: Place | Entity, o: BeamOptions = {}): Beam {
    check(o, 'BeamOptions', 'g.beam'); if (from == null || to == null) fail('g.beam() needs two places.', "Example: g.beam(gun, hit.point, { color: 'red' }).")
    const b = new Beam(still(from), still(to)); b._kind = BEAMS[o.kind ?? 'laser']; toColor(o.color ?? (o.kind === 'lightning' ? '#8fc4ff' : o.kind === 'tracer' ? '#ffd890' : '#ff3b30'), b.color)
    b.width = o.width ?? (o.kind === 'lightning' ? 0.5 : o.kind === 'tracer' ? 0.06 : 0.16); b.power = o.power ?? 2.5; b._life = o.seconds === 0 ? Infinity : o.seconds ?? (o.kind === 'lightning' ? 0.28 : 0.18); b._arch = o.arch ?? 0; b._seed = fxRng.next() * 60
    this.beams.push(b); return b
  }
  private place(p: Place | Entity, out: Vector3) { if (p instanceof Entity) { const b = this.g.fx.system.shapeOf(p).box; out.copy(p._ob.position); if (p.parent) p._ob.getWorldPosition(out); out.y += (b.min.y + b.max.y) * 0.5 } else toVec(p as Place, out, undefined, 'g.beam'); return out }
  private ends(b: Beam) { this.place(b.from, b._a); this.place(b.to, b._b) }

  frame(dt: number) {
    this.time += dt
    for (let n = this.trails.length - 1; n >= 0; n--) {
      const t = this.trails[n], w = t._what, gone = w instanceof Entity && !w.alive && !w.tags.has('corpse'); if (gone) t._life = 0
      for (const k of t._knots) k.t += dt; while (t._knots.length && t._knots[t._knots.length - 1].t > t.seconds) t._knots.pop()
      if (t._life <= 0) { if (!t._knots.length) { t.alive = false; this.trails.splice(n, 1) } continue }
      if (t._wait > 0) { t._wait -= dt; continue }
      if (t._swing) { if (!t._item && !this.grip(t, dt)) { this.trails.splice(n, 1); t.alive = false; continue } t._life -= dt; if (!t._item) continue }
      if (!t.on) { t._was = false; continue }
      const ob = t._item ?? (w instanceof Entity ? w._ob : typeof w === 'function' ? null : w)
      if (ob) { ob.updateWorldMatrix(true, false); if (t._from) { _p.copy(t._from).applyMatrix4(ob.matrixWorld); _q.copy(t._to!).applyMatrix4(ob.matrixWorld) } else { _p.copy(t._at).applyMatrix4(ob.matrixWorld); _q.copy(_p) } } else { toVec((w as () => Place)(), _p); _q.copy(_p) }
      if (t._kind === 3) { const y = this.floorAt(_p, 0.5); if (y > -1e4) _p.y = _q.y = y + 0.015 }
      const last = t._knots[0], fast = t._kind === 3 ? 0.35 : t._swing ? dt * 2.5 : 0.015
      if (!t._was || !last || last.a.distanceToSquared(_p) + last.b.distanceToSquared(_q) > fast * fast) { t._knots.unshift({ a: _p.clone(), b: _q.clone(), t: 0, gap: !t._was, c: t._swing && new Vector3(0, ((w as any).height ?? 1.8) * 0.72, 0).add((w as Entity)._ob.position) }); if (t._knots.length > (t._kind === 3 ? 140 : 72)) t._knots.pop() } else if (t._kind !== 3 && !t._swing) { last.t = 0; last.a.copy(_p); last.b.copy(_q) }
      t._was = true
    }
    for (let n = this.beams.length - 1; n >= 0; n--) {
      const b = this.beams[n]; b._age += dt; if (b._age < 0) continue; const lost = (p: any) => p instanceof Entity && !p.alive; if (lost(b.from) || lost(b.to)) b.stop(); if (b._age >= b._life) { b.alive = false; this.beams.splice(n, 1); continue }
      if (!lost(b.from) && !lost(b.to)) this.ends(b); if (b._kind === 5 && b._age >= b._next) { b._next = b._age + 0.045 + fxRng.next() * 0.03; this.strike(b) }
    }
    if (this.trails.length || this.beams.length) this.build()
  }
  /** Finds what strikes: the blade of what a character holds, else the hand or foot that is fastest. A body with neither gets an arc instead, and no trail. */
  private grip(t: Trail, dt: number): boolean {
    const c = t._what as any, item: Object3D | undefined = c.holding?.('right') ?? c.holding?.('left'), s = t._swing!
    if (item) {
      // The tip is the far end of the weapon from the hand. The trail goes a little beyond it, as in a cartoon.
      const box = new Box3(), inv = new Matrix4(); item.updateWorldMatrix(true, true); inv.copy(item.matrixWorld).invert(); item.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.computeBoundingBox(); box.union(_box.copy(m.geometry.boundingBox!).applyMatrix4(_m.multiplyMatrices(inv, m.matrixWorld))) } })
      box.getSize(_p); const axis = _p.x > _p.y && _p.x > _p.z ? 0 : _p.y > _p.z ? 1 : 2, lo = box.min.getComponent(axis), hi = box.max.getComponent(axis), tip = Math.abs(hi) > Math.abs(lo) ? hi : lo; box.getCenter(_q)
      t._item = item; t._from = _q.clone().setComponent(axis, tip * 0.42); t._to = _q.clone().setComponent(axis, tip * 1.2); return true
    }
    const body = c._ob as Object3D, seen = (ob: Object3D, out: Vector3) => { ob.updateWorldMatrix(true, false); return out.setFromMatrixPosition(ob.matrixWorld).sub(body.position) }
    if (!s.limbs) { s.limbs = (this.g.fx.system.shapeOf(c).bones ?? []).filter((b) => LIMB.test(b.name)).map((ob) => ({ ob, at: seen(ob, new Vector3()) })); if (s.limbs.length) return true; this.g.fx('swing', [0, (c.height ?? 1.6) * 0.62, 0], { on: c, scale: s.reach / 1.85, color: s.own ? t.color : undefined, sfx: false }); return false }
    let most = 3 * dt; for (const l of s.limbs) { const d = seen(l.ob, _p).distanceTo(l.at); l.at.copy(_p); if (d > most) { most = d; t._item = l.ob } }
    if (t._item) { t._kind = TRAILS.glow; t.width = (c.height ?? 1.8) * 0.13; t.power = 1.1 } return true
  }
  /** A new crooked path for lightning, with side branches. */
  private strike(b: Beam) {
    const path = (a: Vector3, c: Vector3, rough: number, depth: number) => {
      let list = [a.clone(), c.clone()], k = a.distanceTo(c) * rough; const off = () => (fxRng.next() - 0.5) * k
      for (let d = 0; d < depth; d++) { const next = [list[0]]; for (let i = 0; i < list.length - 1; i++) { const m = list[i].clone().add(list[i + 1]).multiplyScalar(0.5); m.x += off(); m.y += off(); m.z += off(); next.push(m, list[i + 1]) } list = next; k *= 0.52 }
      return list
    }
    const len = b._a.distanceTo(b._b); b._points = path(b._a, b._b, Math.min(0.32, 1.6 / Math.max(1, len) + 0.16), len > 6 ? 6 : 5); b._forks = []
    for (let i = 0; i < Math.min(5, 1 + len / 3); i++) { const j = Math.floor(b._points.length * fxRng.range(0.12, 0.8)), p = b._points[j], d = _t.copy(b._b).sub(b._a).normalize().multiplyScalar(len * fxRng.range(0.1, 0.26)); d.x += fxRng.range(-1, 1) * len * 0.16; d.y += fxRng.range(-1, 1) * len * 0.08; d.z += fxRng.range(-1, 1) * len * 0.16; b._forks.push(path(p, p.clone().add(d), 0.35, 4)) }
  }

  // ---- building the strips ----
  private slice(ax: Vector3, bx: Vector3 | null, hw: number, tan: Vector3, v: number, c: Color, alpha: number, kind: number, power: number, m: number) {
    if (this.v + 2 > MAXV) return; const d = this.buf.array as Float32Array
    for (let s = 0; s < 2; s++) { const o = (this.v + s) * F, p = s && bx ? bx : ax; d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = bx ? 0 : s ? hw : -hw; d[o + 4] = tan.x; d[o + 5] = tan.y; d[o + 6] = tan.z; d[o + 7] = v; d[o + 8] = c.r; d[o + 9] = c.g; d[o + 10] = c.b; d[o + 11] = alpha; d[o + 12] = s * 2 - 1; d[o + 13] = kind; d[o + 14] = power; d[o + 15] = m }
    if (this.open) { const a = this.index.array as Uint16Array, q = this.v; a[this.i++] = q - 2; a[this.i++] = q - 1; a[this.i++] = q; a[this.i++] = q; a[this.i++] = q - 1; a[this.i++] = q + 1 } this.open = true; this.v += 2
  }
  private build() {
    this.v = this.i = 0
    for (const t of this.trails) {
      const K = t._knots, n = K.length; this.open = false; if (n < 2) continue; let m = t._seed
      for (let i = 0; i < n - 1; i++) {
        const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(n - 1, i + 2)]; if (k1.gap) { this.open = false; continue }
        const blade = !!t._from, len = Math.max(k1.a.distanceTo(k2.a), k1.b.distanceTo(k2.b)), steps = t._kind === 3 ? 1 : clamp(Math.ceil(len / (blade ? 0.09 : 0.14)), 1, blade ? 18 : 7), last = i === n - 2 || k2.gap ? 1 : 0
        for (let s = 0; s < steps + last; s++) {
          const f = s / steps, age = clamp((k1.t + (k2.t - k1.t) * f) / t.seconds); smoothPoint(k0.a, k1.a, k2.a, k3.a, f, _a0); if (k1.c) round(k1, k2, 'a', f, _a0)
          _t.copy(k1.a).sub(k2.a); if (_t.lengthSq() < 1e-10) _t.set(0, 1, 0); const at = m + len * f
          if (blade) { smoothPoint(k0.b, k1.b, k2.b, k3.b, f, _a1); if (k1.c) round(k1, k2, 'b', f, _a1); this.slice(_a0, _a1, 0, _t, age, t.color, 1, t._kind, t.power, at) }
          else if (t._kind === 3) { _s.crossVectors(UP, _t).normalize().multiplyScalar(t.width / 2); _a1.copy(_a0).add(_s); _p.copy(_a0).sub(_s); this.slice(_p, _a1, 0, _t, age, t.color, 0.8, 3, 1, at) }
          else this.slice(_a0, null, t.width / 2 * (t._kind === 2 ? 0.5 + age * 0.9 : t._kind === 7 ? 1 : (1 - age * 0.75)), _t, age, t.color, 1, t._kind, t.power, at)
        }
        m += len
      }
    }
    for (const b of this.beams) {
      if (b._age < 0) continue; const f = b._life === Infinity ? 1 : b._fade ? clamp((b._life - b._age) / b._fade) : clamp((1 - b._age / b._life) * 1.6), grow = Math.min(1, b._age * 30 + 0.4), w = b.width * (b._kind === 5 ? 1 : 0.35 + 0.65 * f) * grow, len = b._a.distanceTo(b._b); if (len < 1e-3) continue
      const strip = (list: Vector3[], hw: number, al: number) => { this.open = false; let m = b._seed; for (let i = 0; i < list.length; i++) { _t.copy(list[Math.min(list.length - 1, i + 1)]).sub(list[Math.max(0, i - 1)]); const v = i / (list.length - 1); if (i) m += list[i].distanceTo(list[i - 1]); this.slice(list[i], null, hw * (al < 1 ? 1 - v * 0.8 : 1), _t, v, b.color, al * f, b._kind, b.power * (0.8 + 0.4 * fxRng.next()), m) } }
      if (b._kind === 5) { if (!b._points.length) this.strike(b); strip(b._points, w / 2, 1); for (const k of b._forks) strip(k, w * 0.28, 0.75); continue }
      if (b._kind === 0) { const run = Math.min(1, b._age / b._life * 1.15), tail = Math.max(0, run - 0.45); _p.lerpVectors(b._a, b._b, run); _q.lerpVectors(b._a, b._b, tail); this.open = false; _t.copy(_p).sub(_q); for (let i = 0; i <= 4; i++) this.slice(_s.lerpVectors(_p, _q, i / 4), null, b.width / 2, _t, i / 4, b.color, 1, 0, b.power, len * i / 4); continue }
      this.open = false; const steps = b._arch ? 24 : 12, x = (y: number, out: Vector3) => { out.lerpVectors(b._a, b._b, y); out.y += b._arch * 4 * y * (1 - y); return out }
      for (let i = 0; i <= steps; i++) { const v = i / steps; x(v, _p); _t.copy(x(Math.min(1, v + 0.04), _q)).sub(x(Math.max(0, v - 0.04), _s)); this.slice(_p, null, w * (b._kind === 4 ? 1.6 : 1) / 2 * Math.min(1, (0.3 + Math.min(v, 1 - v) * 12)), _t, v, b.color, f, b._kind, b.power, len * v) }
    }
    this.geo.setDrawRange(0, this.i); if (this.i) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.v * F); this.buf.needsUpdate = true; this.index.clearUpdateRanges(); this.index.addUpdateRange(0, this.i); this.index.needsUpdate = true }
  }
  get busy() { return this.i > 0 && (this.trails.length > 0 || this.beams.length > 0) }
  clear() { this.trails.length = this.beams.length = 0; this.i = 0 }
}
