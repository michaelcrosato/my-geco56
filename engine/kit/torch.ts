// A torch in the hand: a beam with a hot middle and a ring, dust in it, light thrown back by whatever it meets, a battery that runs down.
import { AdditiveBlending, CylinderGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three'
import type { Game } from '../game'
import type { Character } from '../char/character'
import type { Lamp } from '../render/renderer'
import { clamp, damp, fxRng, noise2, toColor, type Tint } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import { GLOBALS } from '../render/chunks'
import { fallen } from './dread'
import { Color } from 'three'

export interface TorchOptions {
  /** 1 is a good hand torch. */ power?: number
  /** Metres. Default 26. */ range?: number
  /** Width of the beam in radians. Default 0.85. */ cone?: number
  color?: Tint
  /** Seconds a full battery lasts. Leave out for endless. */ battery?: number
  /** Starts switched on. Default true. */ on?: boolean
  /** Shows the battery on the screen, when it has one. Default true. */ gauge?: boolean
  /** Dust in the beam, 0..1. Default 0.5. */ dust?: number
}
const _v = new Vector3(), _w = new Vector3()
const _s = new Vector3()
export class Torch {
  on: boolean; /** What is left of the battery, 0..1. */ charge = 1; /** Seconds a full battery lasts. */ battery: number
  /** The light itself. */ readonly lamp: Lamp; /** A soft second light round the beam. */ readonly halo: Lamp; /** Light thrown back by whatever it shines on. */ readonly bounce: Lamp; /** What one sees in the hand. */ readonly body: Object3D
  private power: number; private reach: number; private near = 7; private haze?: Mesh; private level = 0; private stutter = 0; private gauge?: { remove(): void }; private dir = new Vector3(0, 0, 1)
  constructor(readonly g: Game, readonly who: Character, o: TorchOptions) {
    const color = o.color ?? '#fff0d8', cone = o.cone ?? 0.95, range = o.range ?? 26; this.on = o.on ?? true; this.battery = o.battery ?? Infinity; this.power = (o.power ?? 1) * 10; this.reach = range
    this.lamp = g.light({ pos: [0, 1.5, 0], toward: [0, 1.4, 1], power: this.power, range, cone: cone * 0.56, color, shadow: true }); this.halo = g.light({ pos: [0, 1.5, 0], toward: [0, 1.4, 1], power: this.power * 0.16, range: range * 0.6, cone: cone * 1.6, color }); this.bounce = g.light({ pos: [0, 1, 0], power: 0.1, range: 7, color })
    const m = new Maker(6), lie = Math.PI / 2; m.paint('#1b1d20', 'metal'); m.cylinder(0.0148, 0.125, { sides: 18 }).turn(lie).at(0, 0, -0.005); m.row(9, 0.0098, () => m.ring(0.0148, 0.0011).turn(lie), 'z').at(0, 0, -0.012); m.cylinder(0.0165, 0.014, { sides: 18 }).turn(lie).at(0, 0, -0.07); m.cylinder(0.0235, 0.03, { top: 0.0235, sides: 20 }).turn(lie).at(0, 0, 0.09); m.cylinder(0.0148, 0.022, { top: 0.0235, sides: 20 }).turn(lie).at(0, 0, 0.065); m.paint('#8c1f18', 'rubber'); m.box(0.007, 0.004, 0.013, 0.002).at(0, 0.0165, 0.042); m.paint('#fff1d6', 'glow'); m.cylinder(0.0195, 0.002, { sides: 20 }).turn(lie).at(0, 0, 0.1055)
    this.body = finishSculpt(m, { fade: 0.05, vary: 0.04, shade: 0.5 }, 10); this.body.name = 'torch'
    const dust = o.dust ?? 0.5; if (dust > 0 && g.render.quality.name !== 'low') {
      const L = Math.min(9, range * 0.4), geo = new CylinderGeometry(0.03, Math.tan(cone * 0.42) * L, L, 28, 1, true).translate(0, -L / 2, 0).rotateX(-lie), c = toColor(color, new Color())
      this.haze = new Mesh(geo, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTime: GLOBALS.gTime ?? { value: 0 }, uC: { value: c }, uK: { value: 0 }, uL: { value: L }, uD: { value: dust } },
        vertexShader: 'varying vec3 vW, vN, vV; varying float vZ; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vZ = position.z; vN = normalize( mat3( modelMatrix ) * normal ); vV = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uTime, uK, uL, uD; uniform vec3 uC; varying vec3 vW, vN, vV; varying float vZ;
float h( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h( i ), h( i + vec3( 1, 0, 0 ) ), f.x ), mix( h( i + vec3( 0, 1, 0 ) ), h( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h( i + vec3( 0, 0, 1 ) ), h( i + vec3( 1, 0, 1 ) ), f.x ), mix( h( i + vec3( 0, 1, 1 ) ), h( i + vec3( 1 ) ), f.x ), f.y ), f.z ); }
void main() { float z = vZ / uL, rim = pow( abs( dot( vN, vV ) ), 2.2 ), s = n( vW * 2.3 + vec3( uTime * 0.05, -uTime * 0.03, uTime * 0.04 ) ) * 0.65 + n( vW * 6.1 - vec3( 0.0, uTime * 0.06, 0.0 ) ) * 0.35; gl_FragColor = vec4( uC * uK * uD * rim * ( 0.25 + s * 0.95 ) * smoothstep( 0.0, 0.14, z ) * pow( 1.0 - z, 1.6 ) * 0.075, 0.0 ); }` })); this.haze.renderOrder = 4; this.haze.frustumCulled = false; this.haze.userData.noCollide = true; this.haze.name = 'torch beam'
    }
    const bot = !who.player || who.player.bot || !who.player.local; if (!bot && o.gauge !== false && isFinite(this.battery)) this.gauge = ((who.player as any).hud ?? g.hud)?.bar?.('battery', { value: () => this.charge, max: 1, icon: 'flashlight', color: '#ffe0a0' })
  }
  /** Switches it, unless the battery is empty. */
  toggle(on = !this.on) { if (on && this.charge <= 0) { this.g.sfx?.('gun_empty', { at: this.who, volume: 0.35 }); return } if (on === this.on) return; this.on = on; this.g.sfx?.('click', { at: this.who }) }
  /** @internal */ tick(dt: number) { if (this.on && isFinite(this.battery)) { this.charge = Math.max(0, this.charge - dt / this.battery); if (!this.charge) { this.on = false; this.who.emit('torch_empty', this) } } }
  /** @internal */ frame(dt: number) {
    const c = this.who, g = this.g, l = this.lamp, fp = c._fp?.on ? c._fp : undefined, aim = c.player && !c.player.bot ? c.aim : c.forward, eye = fp ? _w.copy(c.player!.camera.three.position) : _w.copy(c.eyes), lit = this.on && !c.hiding, by = c.alive ? undefined : fallen(g)?.by
    this.dir.lerp(aim, 1 - Math.exp(-13 * dt)).normalize(); const T = g.time; _v.copy(this.dir); if (fp) { _v.x += (noise2(T * 0.5, 1)) * 0.012; _v.y += noise2(T * 0.5, 7) * 0.012 }
    const h = g.physics.ray(eye, aim, { max: 14, ignore: [c] }), ahead = Math.min(7, h?.dist ?? 7); let wall = ahead
    for (const side of [-0.16, 0.16]) { _s.set(aim.x * Math.cos(side) - aim.z * Math.sin(side), aim.y, aim.x * Math.sin(side) + aim.z * Math.cos(side)); const d = g.physics.ray(eye, _s, { max: 7, ignore: [c] })?.dist ?? 7; wall = Math.min(wall, (ahead + d) / 2) } // somebody at the edge of the beam counts too
    this.near += (wall - this.near) * (1 - Math.exp(-7 * dt))
    // A weak battery browns out and stutters; a full one never does.
    const low = isFinite(this.battery) ? clamp((0.2 - this.charge) / 0.2) : 0; if (low > 0 && this.stutter <= 0 && fxRng.next() < dt * (0.5 + low * 3)) this.stutter = 0.05 + fxRng.next() * 0.16; this.stutter -= dt; const want = lit ? (1 - low * 0.45) * (this.stutter > 0 ? 0.2 : 1) : 0; this.level = damp(this.level, want, lit ? 40 : 60, dt)
    // The eye gets used to a wall close by: without this it would be a white hole.
    // Under the sky the night itself is brighter than a dark room, and what one wants to see is farther away.
    const open = clamp(1 + g.render.sunPower * 9, 1, 4.5), reach = 1 + (open - 1) * 0.2; l.range = this.reach * reach; this.halo.range = this.reach * 0.6 * reach
    const k = this.level * clamp(this.near / 6.6, 0.1, 1) ** 2 * 0.62 * open, cos = Math.cos(c.yaw), sin = Math.sin(c.yaw), off = fp ? 0.15 : 0.2, head = clamp((h?.dist ?? 9) - 0.12, 0.08, fp ? 0.5 : 0.35); l.pos.copy(eye).add(new Vector3(cos * off, fp ? -0.12 : -0.35, -sin * off)).addScaledVector(_v, head); l.dir.copy(_v); this.halo.pos.copy(l.pos); this.halo.dir.copy(_v); l.enabled = this.halo.enabled = this.level > 0.01; l._f = k; this.halo._f = k
    if (!c.alive) { // it lies on the floor and shines on whoever did it
      l.pos.set(c.pos.x + cos * 0.35, c.pos.y + 0.14, c.pos.z - sin * 0.35); if (by) l.dir.set(by.pos.x, by.pos.y + 1.1, by.pos.z).sub(l.pos).normalize(); this.halo.pos.copy(l.pos); this.halo.dir.copy(l.dir); this.halo._f = l._f = this.level * 0.5 }
    const b = this.bounce; b.enabled = !!h && this.level > 0.01; if (h) { const o = clamp(h.dist * 0.6, 0.5, 1.6); b.pos.copy(h.point).addScaledVector(h.normal, o); b.power = (this.power / 4) * 0.36 * o * o * 2 * clamp(h.dist / 5, 0.14, 1) / (1 + h.dist * h.dist * 0.06); b._f = this.level }
    const H = this.haze; if (H) { if (H.parent !== g.scene) g.scene.add(H); H.visible = this.level > 0.02; H.position.copy(l.pos); H.lookAt(_v.add(l.pos)); (H.material as ShaderMaterial).uniforms.uK.value = this.level * clamp(this.near / 4, 0.12, 1) * Math.sqrt(open) }
  }
  remove() { this.lamp.remove(); this.halo.remove(); this.bounce.remove(); this.body.removeFromParent(); this.haze?.removeFromParent(); this.haze?.geometry.dispose(); this.gauge?.remove() }
}
