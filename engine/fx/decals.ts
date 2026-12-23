// Marks on the ground and on walls: each is a box that paints whatever solid surface lies inside it, so it follows slopes and steps and never flickers.
// Paint (scorch, blood, prints) colours what is there and keeps its light and shadow; glow (rings, magic circles, warnings) shines on top. One draw call each.
import { BackSide, BoxGeometry, Color, CustomBlending, DstColorFactor, DynamicDrawUsage, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, Quaternion, RawShaderMaterial, Texture, Vector3, Vector4, type Camera, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { clamp, fxRng, toColor, toVec, yawOf, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../render/chunks'
import { LAYER, SPRITES, type SpriteName } from './atlas'
import { AIR, DEPTH_FRAG } from './particles'

/** Shapes the shader draws itself, sharp at any size. */
const SHAPES = { warn_circle: 1, warn_ring: 2, warn_cone: 3, warn_line: 4, circle: 5, target: 6, halo: 7, drop: 8 } as const
/** Marks by name: which picture, and whether it paints or glows. */
const MARKS = { scorch: 0, crack: 0, splat: 0, pool: 0, foot: 0, paw: 0, claw: 0, hole: 0, blob: 0, ring: 1, wave: 1, burst: 1, rays: 1, swirl: 1, rune: 1, star: 1, heart: 1, plus: 1, arrow: 1, skull: 1, flake: 1, hex: 1, square: 0, glow: 1, circle: 1, target: 1, halo: 1 }
export type DecalName = keyof typeof MARKS
const COLORS: Partial<Record<string, string>> = { scorch: '#0d0b0a', crack: '#0a0806', splat: '#8a0f0f', pool: '#2c0406', foot: '#3b2f22', paw: '#3b2f22', claw: '#120c08', hole: '#0c0a09', blob: '#000000' }

export interface DecalOptions {
  /** Metres across, or [width, length]. Default 1.5. */
  size?: number | [number, number]
  /** The way the surface faces, for walls. Default: the ground's own. */
  normal?: Place
  /** Seconds until it has faded away. Default 15. 0 keeps it for the whole scene. */
  seconds?: number
  color?: Tint
  /** Turned by this angle in radians: 0 points along +Z. Default any. */
  rot?: number
  /** Shines with this strength instead of being painted on. */
  glow?: number
  /** Stays with this entity, like a ring under a chosen soldier. */
  on?: Entity
  /** 0..1. Default 1. */
  opacity?: number
  /** Radians per second. */
  spin?: number
}
export interface TelegraphOptions {
  /** Default 'circle'. */
  shape?: 'circle' | 'ring' | 'cone' | 'line'
  /** The middle of a circle or ring, the tip of a cone, the start of a line. */
  at?: Place
  /** Where a cone or line points: a direction, or an entity to aim at. */
  dir?: Place | Entity
  /** Metres: radius of a circle or ring, length of a cone, or [width, length] of a line. Default 3. */
  size?: number | [number, number]
  /** Width of a cone in radians. Default 1.2. */
  angle?: number
  /** Radius of the safe hole in a ring. Default half of size. */
  hole?: number
  /** Seconds until it is full, which is when to strike. Default 1. */
  seconds?: number
  /** Default a warning red. */
  color?: Tint
  /** Stays with this entity. */
  on?: Entity
  /** Whose attack it is: computer players of other teams step out of it, its own do not mind. */
  from?: Entity
}

/** A mark you can move, change or take away. */
export class Decal {
  readonly pos = new Vector3(); readonly normal = new Vector3(0, 1, 0); readonly color = new Color()
  /** Half its width and length, in metres. */ w = 0.75; l = 0.75
  rot = 0; opacity = 1; alive = true
  /** @internal */ _kind = 0; _layer = 0; _glow = 0; _age = 0; _life = 15; _on?: Entity; _off = new Vector3(); _ready = false; _own = false; _spin = 0; _a = 0; _b = 0; _fill = 0; _tex?: Texture; _deep = 0; _curve?: { sizes: Float32Array; alphas: Float32Array; powers: Float32Array; w: number; l: number }
  /** Takes it away, fading over some seconds. */
  remove(seconds = 0.3) { if (seconds <= 0) this.alive = false; else { this._curve = undefined; this._life = Math.min(this._life, this._age + seconds); this._fadeFrom = this._life - seconds } }
  /** @internal */ _fadeFrom = Infinity
}
/** A warning on the ground. Wait for it, then strike whoever is still inside. */
export class Telegraph implements PromiseLike<void> {
  readonly pos = new Vector3(); readonly dir = new Vector3(0, 0, 1); done = false; cancelled = false
  /** When it lands, in g.time. */ readonly until: number; from?: Entity
  /** @internal seconds after landing during which something still comes through here */ _stay = 0
  /** @internal keeps the mark on the ground, fading, while a charge or a shot goes through */ stay(seconds: number) { this._stay = seconds; this._decal._life = Math.max(this._decal._life, this.seconds + seconds) }
  /** @internal */ _wait: Promise<void>; _r = 3; _w = 1; _half = 0.6; _hole = 0; _on?: Entity; _decal!: Decal
  constructor(readonly g: Game, readonly shape: string, readonly seconds: number) { this.until = g.time + seconds; this._wait = g.wait(seconds).then(() => { this.done = true }) }
  then<A = void, B = never>(ok?: ((v: void) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) { return this._wait.then(() => this.cancelled ? new Promise<A>(() => {}) : ok ? ok() : undefined as any, bad) as Promise<A | B> }
  /** Calls it off. Code waiting for it never goes on. */
  cancel() { this.cancelled = true; this._decal.remove(0.15) }
  /** Is a place inside the marked area? */
  has(p: Place, extra = 0): boolean {
    const c = this._on ? this._on.pos : this.pos, v = toVec(p), x = v.x - c.x, z = v.z - c.z, d = Math.hypot(x, z)
    if (this.shape === 'circle') return d <= this._r + extra
    if (this.shape === 'ring') return d <= this._r + extra && d >= this._hole - extra
    const along = x * this.dir.x + z * this.dir.z, side = Math.abs(x * this.dir.z - z * this.dir.x)
    if (this.shape === 'line') return along >= -extra && along <= this._r + extra && side <= this._w / 2 + extra
    return d <= this._r + extra && (d <= extra || Math.atan2(side, along) <= this._half + Math.asin(Math.min(1, extra / Math.max(d, 1e-3))))
  }
  /** Everything with this tag that stands inside now. */
  inside(tag: string): any[] { return this.g.all(tag).filter((e: any) => this.has(e, typeof e.radius === 'number' ? e.radius : 0.3)) }
}

const VERT = /* glsl */`precision highp float; precision highp int; in vec3 position; in vec4 d0, d1, d2, d3, d4; uniform mat4 viewMatrix, projectionMatrix;
flat out vec4 v0, v1, v2, v3, v4;
vec3 turn( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
void main() { v0 = d0; v1 = d1; v2 = d2; v3 = d3; v4 = d4; gl_Position = projectionMatrix * viewMatrix * vec4( d0.xyz + turn( d1, position * 2.0 * vec3( d2.x, d0.w, d2.y ) ), 1.0 ); }`
const FRAG = /* glsl */`precision highp float; precision highp int; precision highp sampler2DArray; uniform sampler2DArray uAtlas; uniform sampler2D uNoise, uMap; uniform mat4 uCamWorld; uniform vec4 uProj; uniform vec2 uRes; uniform float gTime; uniform vec4 uToon; uniform vec3 cameraPosition;
uniform vec3 gSunDir; flat in vec4 v0, v1, v2, v3, v4; out vec4 o;
${DEPTH_FRAG}${AIR}
vec3 back( vec4 q, vec3 v ) { return v - 2.0 * cross( q.xyz, q.w * v - cross( q.xyz, v ) ); }
vec3 at( ivec2 p ) { float z = behind( p ); vec2 n = ( vec2( p ) + 0.5 ) / uRes * 2.0 - 1.0; return vec3( ( n + uProj.zw ) / uProj.xy * z, -z ); }
float line( float d, float w ) { float a = fwidth( d ) + 1e-5; return 1.0 - smoothstep( w - a, w + a, abs( d ) ); }
float inside( float d ) { float a = fwidth( d ) + 1e-5; return smoothstep( a, -a, d ); }
/* a warning: outline, a wash over all of it, and a filling that grows until it strikes */
vec4 warnAs( vec2 p, int kind, float R, float fill ) {
  float w = max( 0.045, R * 0.012 ), r = length( p ), d, go; vec2 q = p;
  if ( kind == 1 ) { d = r - R; go = r / R; }
  else if ( kind == 2 ) { d = max( r - R, v4.x - r ); go = ( r - v4.x ) / max( R - v4.x, 1e-3 ); }
  else if ( kind == 3 ) { float a = abs( atan( p.x, p.y ) ); d = max( r - R, r * sin( min( a - v4.x, 1.5708 ) ) ); go = r / R; }
  else { d = max( abs( p.x ) - v2.x, max( -p.y, p.y - R ) ); go = p.y / R; }
  float in0 = inside( d ), edge = line( d + w, w ), f = in0 * smoothstep( fill + fwidth( go ), fill, go ), front = in0 * smoothstep( 0.09 + fwidth( go ), 0.0, abs( go - fill ) ) * step( go, fill + 0.01 ) * step( 0.01, fill );
  float run = kind == 4 ? abs( p.x ) * 0.9 - p.y : kind == 3 ? -r * 1.1 : r, st = smoothstep( 0.35, 0.65, abs( fract( run * ( kind == 4 ? 0.9 : 0.8 ) + gTime * 1.5 ) - 0.5 ) * 2.0 );
  float last = smoothstep( 0.86, 1.0, fill ), blink = last * ( 0.5 + 0.5 * sin( gTime * 40.0 ) );
  float al = clamp( edge * 0.9 + f * 0.5 + in0 * ( 0.2 + 0.08 * st ) + front * 0.3, 0.0, 0.94 ); return vec4( v3.rgb * ( al * 0.95 + edge * 0.9 + front * 0.8 + f * blink * 0.8 ) + vec3( 1.0 ) * ( edge * 0.12 + front * 0.22 + blink * f * 0.25 ), al );
}
float rune( float a, float r, float n, float r0, float r1, float roll ) { float s = a * n; vec2 u = vec2( fract( s ), ( r - r0 ) / ( r1 - r0 ) ); if ( u.y < 0.0 || u.y > 1.0 ) return 0.0; u.x = ( u.x - 0.5 ) * 1.25 + 0.5; return smoothstep( 0.36, 0.5, textureLod( uAtlas, vec3( u, ${LAYER.rune}.0 + mod( floor( s ) * 5.0 + roll, 6.0 ) ), 0.0 ).a ); }
vec4 circleAs( vec2 p, float t ) { // a circle of magic
  float r = length( p ), a = atan( p.x, p.y ) / 6.2831853, w = 0.009, g = 0.0; float spin = gTime * 0.035 + t * 0.2;
  g = max( line( r - 0.965, w * 1.5 ), max( line( r - 0.9, w * 0.8 ), max( line( r - 0.7, w ), line( r - 0.34, w * 0.9 ) ) ) ); g = max( g, rune( fract( a + spin ), r, 18.0, 0.72, 0.885, 1.0 ) * 0.95 );
  for ( float k = 0.0; k < 2.0; k ++ ) { float b = ( a - spin * 1.6 + k / 6.0 ) * 6.2831853; float s = 2.0943951; float c = mod( b + s * 0.5, s ) - s * 0.5; g = max( g, line( r * cos( c ) - 0.35, w ) * step( r, 0.7 ) ); }
  g = max( g, rune( fract( a - spin * 2.0 ), r, 6.0, 0.36, 0.52, 3.0 ) * 0.5 * step( 0.36, r ) ); g = max( g, line( r - 0.14, w * 0.8 ) ); float soft = exp( -abs( r - 0.93 ) * 9.0 ) * 0.3 + exp( -r * 3.0 ) * 0.25; soft *= step( r, 1.0 );
  float open = smoothstep( 0.0, 0.18, v4.y * 1.3 - r * 0.3 - fract( a + 0.5 ) * 0.4 ); g *= open; soft *= open; float base = smoothstep( 1.0, 0.94, r ) * open * 0.42; return vec4( mix( v3.rgb, vec3( 1.0 ), 0.42 ) * g * 1.35 + v3.rgb * ( soft * 0.8 + base * 0.32 ), clamp( g * 0.9 + soft * 0.5 + base, 0.0, 1.0 ) ); }
vec4 targetAs( vec2 p ) { float r = length( p ), a = atan( p.x, p.y ) + gTime * 0.9, s = abs( fract( a / 1.5707963 + 0.5 ) - 0.5 ) * 1.5707963; float g = line( r - 0.8, 0.045 ) * step( 0.24, s ), t = inside( max( abs( r - 0.84 ) - 0.13, s * r - 0.13 * smoothstep( 1.02, 0.66, r ) ) ); g = max( g, t ); float soft = exp( -abs( r - 0.8 ) * 11.0 ) * 0.35 * step( r, 1.0 ); return vec4( v3.rgb * ( g * 1.15 + soft ) + g * 0.06, clamp( g * 0.95 + soft * 0.6, 0.0, 1.0 ) ); }
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy ); if ( texelFetch( tDepth, px, 0 ).r >= 0.99999 ) discard; vec3 vp = at( px ), wp = ( uCamWorld * vec4( vp, 1.0 ) ).xyz, q = back( v1, wp - v0.xyz ); float up = abs( q.y ) / v0.w;
  vec2 u = q.xz / v2.xy; if ( up > 1.0 || abs( u.x ) > 1.0 || abs( u.y ) > 1.0 ) discard;
  vec3 a = at( px + ivec2( 1, 0 ) ) - vp, b = vp - at( px - ivec2( 1, 0 ) ), c = at( px + ivec2( 0, 1 ) ) - vp, d = vp - at( px - ivec2( 0, 1 ) ); vec3 n = normalize( cross( abs( a.z ) < abs( b.z ) ? a : b, abs( c.z ) < abs( d.z ) ? c : d ) ); n = back( v1, mat3( uCamWorld ) * n );
  float face = smoothstep( 0.15, 0.6, n.y ), k = v3.a * smoothstep( 1.0, 0.55, up ) * mix( v4.w > 0.0 ? 0.25 : 0.0, 1.0, face ); vec2 p = vec2( -u.x, u.y ); vec4 col; int kind = int( v2.z + 0.5 );
  if ( kind >= 1 && kind <= 4 ) { vec2 m = vec2( p.x * v2.x, kind >= 3 ? ( u.y * 0.5 + 0.5 ) * v2.y * 2.0 : p.y * v2.y ); col = warnAs( m, kind, kind >= 3 ? v2.y * 2.0 : v2.x, v4.y ); }
  else if ( kind == 5 ) col = circleAs( p, v4.z ); else if ( kind == 6 ) col = targetAs( p );
  else if ( kind == 7 ) { float r = length( p ), g = smoothstep( 1.0, 0.72, r ) * smoothstep( 0.2, 0.78, r ), l = line( r - 0.8, 0.02 ); col = vec4( v3.rgb * ( g * 0.75 + l * 1.1 ) + l * 0.12, clamp( g * 0.65 + l * 0.6, 0.0, 1.0 ) ); }
  else if ( kind == 8 ) { float r = length( p ), a = smoothstep( 1.0, 0.42, r ), l = smoothstep( 1.0, 0.93, r ) * smoothstep( 0.74, 0.9, r ); col = vec4( vec3( 0.03 * l ), a ); } // where somebody will land: dark, with a breath of light around it that shows on black ground
  else {
    vec4 s = v2.w < 0.0 ? vec4( 0.5, 0.5, 0.0, 0.0 ) : texture( uAtlas, vec3( p * 0.5 + 0.5, v2.w ) ); vec3 base = v3.rgb; float f = s.a;
    #ifdef PICTURE
      vec4 m = texture( uMap, p * 0.5 + 0.5 ); f = m.a; base *= m.rgb;
    #endif
    float nz = texture( uNoise, wp.xz * 0.35 + v4.z * 7.0 ).b, wear = mix( v4.x, 1.0, v4.y ); f *= 0.8 + 0.4 * nz; float al = smoothstep( wear, wear + mix( 0.5, 0.12, uToon.x ), f );
    #ifdef PICTURE
      al = m.a;
    #endif
    if ( v4.w > 0.0 ) { col = vec4( ( base * ( 0.75 + 0.6 * s.b ) + s.b * 0.1 ) * al, al * 0.72 ); } else col = vec4( base * 3.4 * ( 1.0 - 0.25 * s.b ), al );
  }
  float air = gFog.x > 0.0 ? gecoAir( wp, cameraPosition ).a : 0.0; k *= 1.0 - air;
  if ( v4.w > 0.0 ) o = vec4( col.rgb * v4.w, col.a ) * k; else { float m = col.a * k; o = vec4( col.rgb * m, m ); }
  if ( o.a + o.r + o.g + o.b < 0.002 ) discard;
}`

const RIM = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]], INST = 20, _q = new Quaternion(), _y = new Quaternion(), UP = new Vector3(0, 1, 0)
class Group {
  readonly mesh: Mesh; readonly geo = new InstancedBufferGeometry(); readonly buf: InstancedInterleavedBuffer; n = 0
  constructor(cap: number, glow: boolean, uniforms: Record<string, any>, map?: Texture) {
    const box = new BoxGeometry(1, 1, 1); this.geo.setAttribute('position', box.attributes.position); this.geo.setIndex(box.index); this.buf = new InstancedInterleavedBuffer(new Float32Array(cap * INST), INST); this.buf.setUsage(DynamicDrawUsage)
    for (let i = 0; i < 5; i++) this.geo.setAttribute('d' + i, new InterleavedBufferAttribute(this.buf, 4, i * 4)); this.geo.instanceCount = 0
    const m = new RawShaderMaterial({ name: glow ? 'glowing marks' : 'painted marks', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...GLOBALS, ...uniforms, uMap: { value: map ?? null } }, defines: map ? { PICTURE: 1 } : {}, side: BackSide, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: glow ? OneFactor : DstColorFactor, blendDst: OneMinusSrcAlphaFactor })
    this.mesh = new Mesh(this.geo, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = glow ? -8 : -10; this.mesh.name = m.name
  }
}
export class Decals {
  readonly list: Decal[] = []; readonly groups = new Map<string, Group>(); readonly cap: number
  private own = { uCamWorld: { value: new Matrix4() }, uProj: { value: new Vector4() } }
  constructor(readonly g: Game, readonly shared: Record<string, any>, readonly floorAt: (p: Vector3, up?: number) => number) { this.cap = g.render.quality.name === 'low' ? 96 : 256; this.group('paint'); this.group('glow') }
  group(key: string, map?: Texture) { let x = this.groups.get(key); if (!x) this.groups.set(key, x = new Group(map ? 32 : this.cap, key.startsWith('glow'), { ...this.shared, ...this.own }, map)); return x }
  private push(d: Decal) { if (this.list.length >= this.cap) { const i = this.list.findIndex((x) => x._life < Infinity); this.list.splice(Math.max(0, i), 1)[0].alive = false } this.list.push(d); return d }

  add(what: DecalName | string | Texture, at: Place | Entity, o: DecalOptions = {}): Decal {
    check(o, 'DecalOptions', 'g.decal'); const d = new Decal(), g = this.g, name = typeof what === 'string' ? what : ''
    if (typeof what !== 'string') { if (!(what as any)?.isTexture) fail('g.decal() needs the name of a mark first.', `One of: ${Object.keys(MARKS).join(', ')}; a library texture, or your own three.js texture.`); d._tex = what }
    else if (name in SHAPES) d._kind = (SHAPES as any)[name]
    else if (name in MARKS) { d._layer = LAYER[name as SpriteName]; const n = SPRITES[name as SpriteName].n; if (n > 1) d._layer += Math.floor(fxRng.next() * n) }
    else if (g.assets.has('texture', name)) d._tex = g.assets.texture(name, 'g.decal')
    else fail(`g.decal(): there is no mark called "${name}".`, `${suggest(name, Object.keys(MARKS))} Library textures work too: ./geco find --kind texture ${name}`)
    if (at === undefined || at === null) fail(`g.decal('${name}') was not told where.`, `Example: g.decal('${name || 'scorch'}', [2, 5], { size: 2 }).`)
    toVec(at as Place, d.pos, (x, z) => g.groundAt(x, z), 'g.decal'); const s = o.size ?? 1.5; if (typeof s === 'number') d.w = d.l = s / 2; else { d.w = s[0] / 2; d.l = s[1] / 2 }
    if (o.normal) { toVec(o.normal, d.normal, undefined, 'g.decal normal').normalize(); d._own = true }
    toColor(o.color ?? COLORS[name] ?? '#ffffff', d.color); d.rot = o.rot ?? fxRng.next() * 6.283; d.opacity = o.opacity ?? 1; d._glow = o.glow ?? ((MARKS as any)[name] ? 1.6 : 0); d._life = o.seconds === 0 ? Infinity : o.seconds ?? 15; d._spin = o.spin ?? 0; d._a = d._tex || d._kind ? 0 : SPRITES[name as SpriteName].cut
    if (o.on) { d._on = o.on; d._off.copy(d.pos).sub(o.on.pos) } else if (at instanceof Entity) d._on = o.seconds === 0 ? at : undefined
    return this.push(d)
  }
  /** @internal a mark that is a layer of an effect */
  grow(name: string, at: Vector3, o: { sizes: Float32Array; alphas: Float32Array; powers: Float32Array; scale: number; seconds: number; delay: number; color: Color; rot: number; glow: boolean; on?: any; spin: number }) {
    const d = this.add(name, at, { rot: o.rot, spin: o.spin }); d.color.copy(o.color); d._glow = o.glow ? 1 : 0; d._life = o.seconds; d._age = -o.delay; d._curve = { sizes: o.sizes, alphas: o.alphas, powers: o.powers, w: o.scale / 2, l: o.scale / 2 }; if (o.on instanceof Entity) { d._on = o.on; d._off.copy(at).sub(o.on._ob.position) } return d
  }
  telegraph(o: TelegraphOptions): Telegraph {
    const g = this.g; check(o, 'TelegraphOptions', 'g.telegraph'); const shape = o.shape ?? 'circle', at = o.at ?? o.on; if (!at) fail('g.telegraph() was not told where.', "Example: await g.telegraph({ shape: 'circle', at: hero, size: 3, seconds: 1.2 }).")
    const t = new Telegraph(g, shape, o.seconds ?? 1), s = o.size ?? (shape === 'line' ? [1.6, 8] : 3); toVec(at as Place, t.pos, (x, z) => g.groundAt(x, z), 'g.telegraph at'); t._on = o.on; t.from = o.from; (g as any).ai?.dangers.push(t)
    t._r = typeof s === 'number' ? s : s[1]; t._w = typeof s === 'number' ? 1.6 : s[0]; t._half = (o.angle ?? 1.2) / 2; t._hole = o.hole ?? t._r / 2
    if (o.dir) { if (o.dir instanceof Entity) t.dir.copy(o.dir.pos).sub(t.pos); else toVec(o.dir, t.dir); t.dir.y = 0; if (t.dir.lengthSq() < 1e-8) t.dir.set(0, 0, 1); t.dir.normalize() } else if (o.on) { t.dir.copy(o.on.forward).setY(0).normalize() }
    const d = t._decal = new Decal(), long = shape === 'cone' || shape === 'line', wide = shape === 'line' ? t._w / 2 : shape === 'cone' ? (t._half > 1.5 ? t._r : t._r * Math.sin(t._half)) + 0.1 : t._r
    d._kind = SHAPES[`warn_${shape}` as keyof typeof SHAPES]; d.w = long ? wide : t._r * 1; d.l = long ? t._r / 2 : t._r; d.pos.copy(t.pos); if (long) d.pos.addScaledVector(t.dir, t._r / 2); d.rot = yawOf(t.dir.x, t.dir.z); d._glow = 1; d._life = t.seconds + 0.16; d._fadeFrom = t.seconds; d._a = shape === 'cone' ? t._half : t._hole; d._fill = t.seconds; d._deep = Math.max(1.2, t._r * 0.35); toColor(o.color ?? '#ff3b1f', d.color)
    if (o.on) { d._on = o.on; d._off.copy(d.pos).sub(o.on.pos) } this.push(d); return t
  }
  frame(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i]; d._age += dt; d.rot += d._spin * dt
      if (d._on) { if (!d._on.alive) { d._on = undefined; d.remove(0.3) } else { d.pos.copy(d._on._ob.position).add(d._off); if (!d._own) { const y = this.floorAt(d.pos, 1); if (y > -1e4) d.pos.y = y } } }
      if (d._age >= d._life) d.alive = false
      if (!d.alive) { this.list.splice(i, 1); continue }
      if (!d._ready && !this.g.physics.dirty) { d._ready = true; if (!d._own) this.settle(d) }
    }
  }
  /** Lays a mark onto the ground under it. */
  private settle(d: Decal) {
    const t = this.g.terrainHeight, h = this.g.physics.ground(d.pos.x, d.pos.z, d.pos.y + 1), y = t?.(d.pos.x, d.pos.z)
    if (h && !(y !== undefined && y > h.y) && h.y > d.pos.y - 3) { d.pos.y = h.y; d.normal.copy(h.normal) } else if (t && y !== undefined && y > d.pos.y - 3) { const e = Math.max(0.3, Math.min(1.5, d.w)); d.pos.y = y; d.normal.set(t(d.pos.x - e, d.pos.z) - t(d.pos.x + e, d.pos.z), 2 * e, t(d.pos.x, d.pos.z - e) - t(d.pos.x, d.pos.z + e)).normalize() }
    if (d.normal.y < 0.3 || d.w > 2.5) d.normal.copy(UP)
    // Warnings lie on the ground and not on whoever stands in them: no deeper than the ground is uneven.
    if (d._deep && d._kind && !d._on) {
      let most = 0; const s = Math.sin(d.rot), c = Math.cos(d.rot), n = d.normal; for (const [u, v] of RIM) { const x = u * d.w * c + v * d.l * s, z = v * d.l * c - u * d.w * s, X = d.pos.x + x, Z = d.pos.z + z, a = t?.(X, Z), b = this.g.physics.ground(X, Z, d.pos.y + 1.2)?.y, g = b === undefined ? a : a === undefined ? b : Math.max(a, b); if (g === undefined) continue; const off = Math.abs((g - d.pos.y) * n.y + x * n.x + z * n.z); if (off < d._deep) most = Math.max(most, off) }
      d._deep = Math.min(d._deep, most * 1.25 + 0.3)
    }
  }
  view(cam: Camera) {
    const pm = (cam as PerspectiveCamera).projectionMatrix.elements, c = cam.matrixWorld.elements; this.own.uCamWorld.value.copy(cam.matrixWorld); this.own.uProj.value.set(pm[0], pm[5], pm[8], pm[9]); for (const g of this.groups.values()) g.n = 0
    for (const d of this.list) {
      if (d._age < 0) continue
      let w = d.w, l = d.l, a = d.opacity, glow = d._glow, t = d._life === Infinity ? 0 : clamp(d._age / d._life)
      if (d._curve) { const x = t * 15, i = Math.min(14, Math.floor(x)), f = x - i, at = (v: Float32Array) => v[i] + (v[i + 1] - v[i]) * f; w = d._curve.w * at(d._curve.sizes); l = d._curve.l * at(d._curve.sizes); a *= at(d._curve.alphas); if (glow) glow = at(d._curve.powers) }
      else { a *= Math.min(1, d._age * 14 + 0.25); if (d._fadeFrom < Infinity) a *= clamp((d._life - d._age) / Math.max(0.01, d._life - d._fadeFrom)); else if (d._life < Infinity) a *= Math.min(1, (d._life - d._age) / Math.min(2.5, d._life * 0.35)) }
      if (a <= 0.003 || w <= 0.001) continue
      const depth = (d.pos.x - c[12]) * -c[8] + (d.pos.y - c[13]) * -c[9] + (d.pos.z - c[14]) * -c[10]; if (depth < -(w + l) - 2) continue
      const g = this.group(d._tex ? `${glow ? 'glow' : 'paint'}${d._tex.uuid}` : glow ? 'glow' : 'paint', d._tex); if (g.n >= g.buf.count) continue
      const o = g.n++ * INST, b = g.buf.array as Float32Array; _q.setFromUnitVectors(UP, d.normal).multiply(_y.setFromAxisAngle(UP, d.rot)); const deep = d._deep || clamp(Math.max(w, l) * 0.5, 0.25, 1.6)
      b[o] = d.pos.x; b[o + 1] = d.pos.y; b[o + 2] = d.pos.z; b[o + 3] = deep; b[o + 4] = _q.x; b[o + 5] = _q.y; b[o + 6] = _q.z; b[o + 7] = _q.w; b[o + 8] = w; b[o + 9] = l; b[o + 10] = d._kind; b[o + 11] = d._tex ? -1 : d._layer
      b[o + 12] = d.color.r; b[o + 13] = d.color.g; b[o + 14] = d.color.b; b[o + 15] = a; b[o + 16] = d._a; b[o + 17] = d._fill ? clamp(d._age / d._fill) : d._kind === 5 ? clamp(d._age * 1.6) : 0; b[o + 18] = d._layer * 0.37 + d.rot; b[o + 19] = glow
    }
    for (const g of this.groups.values()) { g.geo.instanceCount = g.n; if (g.n) { g.buf.clearUpdateRanges(); g.buf.addUpdateRange(0, g.n * INST); g.buf.needsUpdate = true } }
  }
  /** Takes everything away, and with it what was made for textures of the game's own. */
  clear() {
    for (const d of this.list) d.alive = false; this.list.length = 0
    for (const [k, x] of this.groups) if (k !== 'paint' && k !== 'glow') { x.mesh.removeFromParent(); x.geo.dispose(); (x.mesh.material as RawShaderMaterial).dispose(); this.groups.delete(k) }
  }
}
