// A torch in the hand: a white beam with a hot middle and a clear edge (render/beam.ts), dust that drifts through it, light thrown back by
// whatever it meets, eyes that get used to it, a battery that runs down.
import { BufferAttribute, BufferGeometry, CustomBlending, CylinderGeometry, DoubleSide, Mesh, OneFactor, Points, ShaderMaterial, Vector3, ZeroFactor, Color, type Object3D } from 'three'
import type { Game } from '../game'
import type { Character } from '../char/character'
import type { Lamp } from '../render/renderer'
import { clamp, damp, fxRng, noise2, toColor, type Tint } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import { GLOBALS } from '../render/chunks'
import { BACK, CORE, FALL } from '../render/beam'
import { fallen } from './dread'

export interface TorchOptions {
  /** 1 is a good hand torch. */ power?: number
  /** Metres. Default 34. */ range?: number
  /** How wide the beam is, 0.4 narrow to 1.6 a lantern. Default 0.95. */ cone?: number
  /** Default a warm white. */ color?: Tint
  /** Seconds a full battery lasts. Leave out for endless. */ battery?: number
  /** Starts switched on. Default true. */ on?: boolean
  /** Shows the battery on the screen, when it has one. Default true. */ gauge?: boolean
  /** Dust in the beam, 0..1. Default 0.5. */ dust?: number
}
/** Where else the eye looks for what is near: to both sides, wide and close, and lower, at tables and beds. The third number says how much more
 *  light may fall there than on what it looks at: the beam is weaker beside its middle. */
const ROUND = [[-0.17, 0.02, 2.2], [0.17, 0.02, 2.2], [0, 0.2, 2.6], [-0.31, 0.05, 4.2], [0.31, 0.05, 4.2]] as const
const _v = new Vector3(), _w = new Vector3(), _s = new Vector3(), _a = new Vector3()
/** Adds light to the picture and leaves its alpha alone. */
const ADD = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const
/** Grains of dust round the lamp, and the side of the cube they drift in. */
const GRAINS = 320, CUBE = 2.6
export class Torch {
  on: boolean; /** What is left of the battery, 0..1. */ charge = 1; /** Seconds a full battery lasts. */ battery: number
  /** The light itself, beam and spill. */ readonly lamp: Lamp; /** Light thrown back by whatever it shines on. */ readonly bounce: Lamp; /** What one sees in the hand. */ readonly body: Object3D
  private power: number; private reach: number; private near = 7; private haze?: Mesh; private motes?: Points; private level = 0; private stutter = 0; private gauge?: { remove(): void }; private dir = new Vector3(0, 0, 1)
  constructor(readonly g: Game, readonly who: Character, o: TorchOptions) {
    const color = o.color ?? '#fff3e2', cone = o.cone ?? 0.95, range = o.range ?? 34; this.on = o.on ?? true; this.battery = o.battery ?? Infinity; this.power = o.power ?? 1; this.reach = range
    this.lamp = g.light({ pos: [0, 1.5, 0], toward: [0, 1.4, 1], power: this.power, range, cone: Math.min(3, cone * 0.82 / CORE), color, shadow: true }); this.lamp.beam = true; this.bounce = g.light({ pos: [0, 1, 0], power: 0.1, range: 7, color })
    const m = new Maker(6), lie = Math.PI / 2; m.paint('#1b1d20', 'metal'); m.cylinder(0.0148, 0.125, { sides: 18 }).turn(lie).at(0, 0, -0.005); m.row(9, 0.0098, () => m.ring(0.0148, 0.0011).turn(lie), 'z').at(0, 0, -0.012); m.cylinder(0.0165, 0.014, { sides: 18 }).turn(lie).at(0, 0, -0.07); m.cylinder(0.0235, 0.03, { top: 0.0235, sides: 20 }).turn(lie).at(0, 0, 0.09); m.cylinder(0.0148, 0.022, { top: 0.0235, sides: 20 }).turn(lie).at(0, 0, 0.065); m.paint('#8c1f18', 'rubber'); m.box(0.007, 0.004, 0.013, 0.002).at(0, 0.0165, 0.042); m.paint('#fff1d6', 'glow'); m.cylinder(0.0195, 0.002, { sides: 20 }).turn(lie).at(0, 0, 0.1055)
    this.body = finishSculpt(m, { fade: 0.05, vary: 0.04, shade: 0.5 }, 10); this.body.name = 'torch'
    const dust = o.dust ?? 0.5, c = toColor(color, new Color()); if (dust > 0) {
      const L = g.render.pipeline.lateUniforms, n = Math.round(GRAINS * Math.min(1, dust * 2) * (g.render.quality.name === 'low' ? 0.5 : 1)), at = new Float32Array(n * 3), geo = new BufferGeometry(); for (let i = 0; i < at.length; i++) at[i] = fxRng.next(); geo.setAttribute('position', new BufferAttribute(at, 3))
      this.motes = new Points(geo, new ShaderMaterial({ name: 'torch dust', transparent: true, depthWrite: false, depthTest: false, ...ADD, uniforms: { uTime: GLOBALS.gTime, uC: { value: c }, uK: { value: 0 }, uAt: { value: new Vector3() }, uDir: { value: new Vector3() }, uCos: { value: Math.cos(cone * 0.42) }, tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar },
        vertexShader: `uniform float uTime, uK, uCos; uniform vec3 uAt, uDir; uniform vec2 uRes; varying float vA, vZ; void main() { vec3 h = fract( position * 7.31 + position.yzx * 3.7 ), w = position * ${CUBE.toFixed(1)} + ( h - vec3( 0.5, 0.62, 0.5 ) ) * uTime * 0.09 + 0.12 * sin( uTime * ( 0.25 + h.zxy * 0.5 ) + h * 40.0 ); vec3 mid = uAt + uDir * ${(CUBE / 2).toFixed(1)}; w = mod( w - mid, ${CUBE.toFixed(1)} ) - ${(CUBE / 2).toFixed(1)}; vec3 d = w + uDir * ${(CUBE / 2).toFixed(1)}; w += mid; float D = length( d ), c = dot( d, uDir ) / D;
  vec4 v = viewMatrix * vec4( w, 1.0 ); vZ = - v.z; vA = uK * smoothstep( uCos - 0.03, uCos + 0.05, c ) * smoothstep( 0.25, 0.7, vZ ) * ( 1.0 - smoothstep( ${(CUBE / 2).toFixed(1)}, ${CUBE.toFixed(1)}, D ) ) / ( 0.35 + D * D * 0.5 ) * ( 0.25 + 0.75 * h.x * h.x ); gl_Position = projectionMatrix * v; float px = ( 0.003 + 0.006 * h.y * h.y ) * projectionMatrix[ 1 ][ 1 ] * uRes.y * 0.5 / max( vZ, 0.1 ); gl_PointSize = clamp( px, 1.6, uRes.y * 0.012 ); vA *= min( 1.0, px / 1.6 ); if ( vA < 0.002 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
        fragmentShader: `uniform vec3 uC; uniform highp sampler2D tDepth; uniform vec2 uRes, uNearFar; varying float vA, vZ; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0, z = uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * texture2D( tDepth, gl_FragCoord.xy / uRes ).r ); if ( z < vZ ) discard; gl_FragColor = vec4( uC * vA * ( 1.0 - smoothstep( 0.1, 1.0, r ) ), 0.0 ); }` })); this.motes.frustumCulled = false; this.motes.name = 'torch dust'; this.motes.userData.noCollide = true
    }
    if (dust > 0 && g.render.quality.name !== 'low') {
      const L = Math.min(9, range * 0.3), geo = new CylinderGeometry(0.03, Math.tan(cone * 0.39) * L, L, 28, 1, true).translate(0, -L / 2, 0).rotateX(-lie)
      this.haze = new Mesh(geo, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, ...ADD, uniforms: { uTime: GLOBALS.gTime ?? { value: 0 }, uC: { value: c }, uK: { value: 0 }, uL: { value: L }, uD: { value: dust } },
        vertexShader: 'varying vec3 vW, vN, vV; varying float vZ, vD; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vD = distance( w.xyz, cameraPosition ); vW = w.xyz; vZ = position.z; vN = normalize( mat3( modelMatrix ) * normal ); vV = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uTime, uK, uL, uD; uniform vec3 uC; varying vec3 vW, vN, vV; varying float vZ, vD;
float h( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h( i ), h( i + vec3( 1, 0, 0 ) ), f.x ), mix( h( i + vec3( 0, 1, 0 ) ), h( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h( i + vec3( 0, 0, 1 ) ), h( i + vec3( 1, 0, 1 ) ), f.x ), mix( h( i + vec3( 0, 1, 1 ) ), h( i + vec3( 1 ) ), f.x ), f.y ), f.z ); }
void main() { float z = clamp( vZ / uL, 0.0, 1.0 ), rim = pow( abs( dot( normalize( vN ), normalize( vV ) ) ) + 1e-4, 2.0 ), s = n( vW * 2.3 + vec3( uTime * 0.05, -uTime * 0.03, uTime * 0.04 ) ) * 0.65 + n( vW * 6.1 - vec3( 0.0, uTime * 0.06, 0.0 ) ) * 0.35; gl_FragColor = vec4( uC * uK * uD * rim * ( 0.25 + s * 0.95 ) * smoothstep( 0.0, 0.14, z ) * pow( 1.0 - z + 1e-4, 1.6 ) * smoothstep( 0.2, 1.2, vD ) * 0.05, 0.0 ); }` })); this.haze.renderOrder = 4; this.haze.frustumCulled = false; this.haze.userData.noCollide = true; this.haze.name = 'torch beam'
    }
    const bot = !who.player || who.player.bot || !who.player.local; if (!bot && o.gauge !== false && isFinite(this.battery)) this.gauge = ((who.player as any).hud ?? g.hud)?.bar?.('battery', { value: () => this.charge, max: 1, icon: 'flashlight', color: '#ffe0a0' })
  }
  /** Switches it, unless the battery is empty. */
  toggle(on = !this.on) { if (on && this.charge <= 0) { this.g.sfx?.('gun_empty', { at: this.who, volume: 0.35 }); return } if (on === this.on) return; this.on = on; this.g.sfx?.('click', { at: this.who }) }
  /** @internal */ tick(dt: number) { if (this.on && isFinite(this.battery)) { this.charge = Math.max(0, this.charge - dt / this.battery); if (!this.charge) { this.on = false; this.who.emit('torch_empty', this) } } }
  /** @internal */ frame(dt: number) {
    const c = this.who, g = this.g, l = this.lamp, fp = c._fp?.on ? c._fp : undefined, aim = c.player && !c.player.bot ? c.aim : c.forward, eye = fp ? _w.copy(c.player!.camera.three.position) : _w.copy(c.eyes), lit = this.on && !c.hiding, by = c.alive ? undefined : fallen(g)?.by
    this.dir.lerp(aim, 1 - Math.exp(-13 * dt)).normalize(); const T = g.time; _v.copy(this.dir); if (fp) { _v.x += (noise2(T * 0.5, 1)) * 0.012; _v.y += noise2(T * 0.5, 7) * 0.012 }
    const h = g.physics.ray(eye, aim, { max: 22, ignore: [c] }), ahead = Math.min(14, h?.dist ?? 14); let wall = ahead
    for (const [side, low, more] of ROUND) { _s.set(aim.x * Math.cos(side) - aim.z * Math.sin(side), aim.y - low, aim.x * Math.sin(side) + aim.z * Math.cos(side)).normalize(); const d = Math.min(14, g.physics.ray(eye, _s, { max: 14, ignore: [c] })?.dist ?? 14); wall = Math.min(wall, (Math.max(0.2, d - 0.4) + BACK) * more ** (1 / FALL) - BACK + 0.4) } // somebody at the edge of the beam counts too
    this.near += (wall - this.near) * (1 - Math.exp(-7 * dt))
    // A weak battery browns out and stutters; a full one never does.
    const low = isFinite(this.battery) ? clamp((0.2 - this.charge) / 0.2) : 0; if (low > 0 && this.stutter <= 0 && fxRng.next() < dt * (0.5 + low * 3)) this.stutter = 0.05 + fxRng.next() * 0.16; this.stutter -= dt; const want = lit ? (1 - low * 0.45) * (this.stutter > 0 ? 0.2 : 1) : 0; this.level = damp(this.level, want, lit ? 40 : 60, dt)
    // Under the sky the night itself is brighter than a dark room, and what one wants to see is farther away.
    const open = clamp(1 + g.render.sunPower * 9, 1, 2.4), reach = 1 + (open - 1) * 0.2; l.range = this.reach * reach
    // The lamp is held well to the side of the eye, which shows relief and shadows, and points at what one looks at. Against a wall the hand draws back.
    const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw), D = h?.dist ?? 14, off = fp ? 0.26 : 0.2, head = Math.min(fp ? 0.42 : 0.35, D * 0.35), squeeze = Math.min(1, D / 1.4); l.pos.copy(eye).add(_a.set(cos * off * squeeze, (fp ? -0.2 : -0.35) * squeeze, -sin * off * squeeze)).addScaledVector(aim, head)
    if (fp) _v.multiplyScalar(clamp(this.near, 2.5, 9)).add(eye).sub(l.pos).normalize()
    // The eye gets used to a wall close by: without this it would be a white hole.
    const k = this.level * 0.017 * (clamp(this.near - head, 0.2, 13) + BACK) ** FALL * open; l.dir.copy(_v); l.enabled = this.level > 0.01; l._f = k; l.power = this.power * 13
    if (!c.alive) { // it lies on the floor and shines on whoever did it
      l.pos.set(c.pos.x + cos * 0.35, c.pos.y + 0.14, c.pos.z - sin * 0.35); if (by) l.dir.set(by.pos.x, by.pos.y + 1.1, by.pos.z).sub(l.pos).normalize(); l._f = this.level * 0.3 }
    const b = this.bounce; b.enabled = !!h && this.level > 0.01 && D < 12; if (h) { const o = clamp(D * 0.6, 0.4, 1.6), E = l.power * 60 * l._f / Math.max(0.3, D) ** 1.6; b.pos.copy(h.point).addScaledVector(h.normal, o); b.power = l.waits ? E * o * o * 0.05 : E * 0.0008 * Math.min(D, 6) ** 1.4; b._f = 1 }
    // Close to a wall it hangs right beside the hands, and would show every fold of a sleeve in black and white. It never shines on them more strongly than from a metre away; what else comes back to them is even.
    if (fp) { const k = 1 - clamp((D - 0.6) / 1.8); if (!l.waits) b.power *= Math.min(1, _a.copy(eye).addScaledVector(aim, 0.25).distanceToSquared(b.pos)); fp.lighten(b.enabled ? 0.12 * this.level * k * k * (3 - 2 * k) : 0) }
    const H = this.haze; if (H) { if (H.parent !== g.scene) g.scene.add(H); H.visible = this.level > 0.02 && c.alive; H.position.copy(l.pos); H.lookAt(_a.copy(l.pos).add(l.dir)); (H.material as ShaderMaterial).uniforms.uK.value = this.level * clamp(this.near / 4, 0.12, 1) * Math.sqrt(open) }
    const M = this.motes; if (M) { const late = g.render.pipeline.late; if (M.parent !== late) late.add(M); const u = (M.material as ShaderMaterial).uniforms; M.visible = this.level > 0.02; u.uK.value = this.level * clamp(this.near / 3, 0.2, 1) * 8 * this.power; u.uAt.value.copy(l.pos); u.uDir.value.copy(l.dir) }
  }
  remove() { this.who._fp?.lighten(0); this.lamp.remove(); this.bounce.remove(); this.body.removeFromParent(); for (const m of [this.haze, this.motes]) if (m) { m.removeFromParent(); m.geometry.dispose(); (m.material as ShaderMaterial).dispose() } this.gauge?.remove() }
}
