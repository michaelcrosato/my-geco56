// The floor a round is fought on: who has left it, who pushed them, and the ring of light that closes in when nobody wants to end it.
import { Box3, CylinderGeometry, DoubleSide, Mesh, RingGeometry, ShaderMaterial, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { clamp, damp, toVec, type Place } from '../../core/math'
import type { Player } from '../../input/input'
import { radiusOf } from '../../ai/body'
import { GLOBALS } from '../../render/chunks'
import { Floor } from '../floor'

export interface MatchArenaOptions {
  /** Its middle, at the height of the floor. */
  at: Place
  /** Metres from the middle to the edge. */
  r?: number
  /** Or a rectangle: width and depth in metres. */
  size?: [number, number]
  /** Metres somebody may fall below the floor before they are out. Default 3. */
  drop?: number
}
const _b = new Box3(), _v = new Vector3()
/** Flames that lick upwards, and the lost ground behind them, glowing. */
const fire = (floor: boolean) => new ShaderMaterial({ name: 'closing ring', transparent: true, depthWrite: false, side: DoubleSide, uniforms: { gTime: GLOBALS.gTime, r: { value: 1 }, far: { value: 10 } },
  vertexShader: 'varying vec2 q; varying vec3 p; void main() { q = uv; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: floor ? 'varying vec3 p; uniform float gTime, r, far; void main() { float d = ( length( p.xz ) - 1.0 ) * r, s = 0.5 + 0.5 * sin( d * 5.0 + gTime * 5.0 ); float e = exp( - d * 5.0 ); gl_FragColor = vec4( mix( vec3( 0.75, 0.05, 0.03 ), vec3( 2.4, 1.1, 0.25 ), e ), clamp( ( 0.42 + 0.14 * s ) * smoothstep( far + 0.4, far - 0.6, d + r ) + e * step( d + r, far + 0.6 ), 0.0, 1.0 ) ); }'
    : `varying vec2 q; uniform float gTime, r; float h( vec2 x ) { return fract( sin( dot( x, vec2( 127.1, 311.7 ) ) ) * 43758.5 ); } float n( vec2 x ) { vec2 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { float a = q.x * r * 6.28, k = n( vec2( a * 1.4, q.y * 2.2 - gTime * 2.6 ) ) * 0.6 + n( vec2( a * 3.4, q.y * 5.0 - gTime * 4.4 ) ) * 0.4, f = smoothstep( q.y * 1.15, q.y * 1.15 + 0.35, k + ( 1.0 - q.y ) * 0.28 ) * ( 1.0 - q.y ); gl_FragColor = vec4( mix( vec3( 1.5, 0.16, 0.03 ), vec3( 2.6, 1.5, 0.35 ), f * f ), clamp( f * 1.5, 0.0, 0.95 ) ); }` })

export class Arena {
  /** The middle of the floor. */ readonly at = new Vector3()
  /** Metres from the middle to the farthest edge. */ r = 10
  /** Metres to the edge of the ring that closes, once there is one. */ ring = Infinity
  /** Known for sure, because the game said so or everybody began on it. */ sure = false
  private floors: Entity[] = []; /** With a shape of the game's own: what they began on. It may lean and sink. */ private began: Entity[] = []; private shape?: { r?: number; w?: number; d?: number }; private drop: number; private low = 0; private rest = new Map<Player, number>(); private touch = new Map<Player, { by: Player; t: number }>(); private wall?: Mesh; private floor?: Mesh; private speed = 0; private grace = 0
  constructor(readonly g: Game, readonly o: Entity | MatchArenaOptions | undefined) { this.drop = o && !(o instanceof Entity) ? o.drop ?? 3 : 3 }
  /** Looks at what everybody stands on. Called when a round has been set up. */
  survey() {
    const { g, o } = this, who = g.players.map((p) => p.entity).filter((e): e is Entity => !!e?.alive); this.rest.clear(); this.touch.clear(); this.open(); this.began = []
    if (o instanceof Entity) { this.floors = [o]; this.sure = true }
    else if (o) { toVec(o.at, this.at, (x, z) => g.groundAt(x, z), 'g.match → arena'); this.shape = o.size ? { w: o.size[0] / 2, d: o.size[1] / 2 } : { r: o.r ?? 10 }; this.r = o.size ? Math.hypot(o.size[0], o.size[1]) / 2 : o.r ?? 10; this.low = this.at.y; this.sure = true; for (const e of who) { const h = g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.6, e)?.entity; if (h && !this.began.includes(h)) this.began.push(h) } return }
    else { this.floors = []; let all = who.length > 0; for (const e of who) { const h = g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.6, e); if (h?.entity && h.entity.body?.kind !== 'dynamic') { if (!this.floors.includes(h.entity)) this.floors.push(h.entity) } else all = false } this.sure = all && this.floors.length > 0 }
    const F = this.own; if (F) { this.at.copy(F.pos); this.r = F.r; this.low = F.lowest - Math.sin(F.lean) * F.r * 0.6; return } // a floor of pieces knows where it ends, however few are left
    if (this.floors.length) { this.bounds(); const s = _b.getSize(_v); this.r = Math.max(s.x, s.z) / 2; _b.getCenter(this.at); this.low = Infinity; for (const e of who) { const h = g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.6, e); if (h) this.low = Math.min(this.low, h.y) } if (!Number.isFinite(this.low)) this.low = _b.max.y; this.at.y = this.low; if (this.r > 150) this.sure = false }
    if (!this.sure && who.length) { this.at.set(0, 0, 0); this.low = Infinity; for (const e of who) { this.at.addScaledVector(e.pos, 1 / who.length); this.low = Math.min(this.low, e.pos.y) } this.r = 8; for (const e of who) this.r = Math.max(this.r, e.dist(this.at) + 6); this.at.y = this.low }
  }
  /** The floor of pieces everybody stands on. */ get own(): Floor | undefined { const f = this.floors.length === 1 ? this.floors[0] : undefined; return f instanceof Floor ? f : undefined }
  /** Has it seen what they stand on? */ get known() { return this.floors.length + this.began.length > 0 }
  private bounds() { _b.makeEmpty(); for (const e of this.floors) if (e.alive) { const o = e.object; o.updateMatrixWorld(true); _b.expandByObject(o) } return _b }
  /** Is a place over the floor, or within a step of it? */
  private over(x: number, z: number, spare: number) { const s = this.shape, dx = Math.abs(x - this.at.x), dz = Math.abs(z - this.at.z), F = this.own; if (F) return Math.hypot(dx, dz) < F.widest + spare; if (s) return s.r !== undefined ? Math.hypot(dx, dz) < s.r + spare : dx < s.w! + spare && dz < s.d! + spare; const b = this.bounds(); return x > b.min.x - spare && x < b.max.x + spare && z > b.min.z - spare && z < b.max.z + spare }
  /** Who touches whom, for the question who pushed them. */
  watch() {
    const l = this.g.players, now = this.g.time; for (let i = 0; i < l.length; i++) { const a = l[i].entity; if (!a?.alive) continue; for (let k = i + 1; k < l.length; k++) { const b = l[k].entity; if (!b?.alive) continue; const d = radiusOf(a) + radiusOf(b) + 0.3, dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z; if (dx * dx + dz * dz < d * d && Math.abs(a.pos.y - b.pos.y) < 2) { this.blame(l[i], l[k], now); this.blame(l[k], l[i], now) } } }
  }
  /** Remembers who laid hands on somebody. */
  blame(p: Player, by: Player, t = this.g.time) { if (p === by) return; const x = this.touch.get(p); if (x) { x.by = by; x.t = t } else this.touch.set(p, { by, t }) }
  /** Whoever touched them in the last five seconds. */
  culprit(p: Player) { const x = this.touch.get(p); return x && this.g.time - x.t < 5 ? x.by : undefined }
  /** When that was. */ since(p: Player) { return this.touch.get(p)?.t }
  /** Has this player left the floor for good? Falling below it counts, and so does standing on anything that is not part of it. */
  left(p: Player, dt: number): boolean {
    const e = p.entity; if (!e?.alive) return false; const y = e.pos.y; if (y < this.low - (this.sure ? this.drop : 9)) return true
    if (this.ring < 1e6 && Math.hypot(e.pos.x - this.at.x, e.pos.z - this.at.z) > this.ring + 0.3) { const t = (this.rest.get(p) ?? 0) + dt; this.rest.set(p, t); return t > 0.9 }
    if (!this.sure || y > this.low - 0.4 && this.shape && this.over(e.pos.x, e.pos.z, 0.8)) { this.rest.set(p, 0); return false }
    // Something is under their feet: is it the floor, or a thing that stands on it?
    const h = this.g.physics.ground(e.pos.x, e.pos.z, y + 0.5, e), stands = !!h && y - h.y < 0.45 && Math.abs(e.vel.y) < 2, fine = !stands || (this.shape ? this.began.includes(h!.entity!) && this.over(e.pos.x, e.pos.z, 0.8) : this.floors.includes(h!.entity!) || (h!.y > this.low - 0.5 && this.over(e.pos.x, e.pos.z, 1)))
    const t = fine ? 0 : (this.rest.get(p) ?? 0) + dt; this.rest.set(p, t); return t > 0.45
  }
  /** Begins to close the ring: it takes about this many seconds to the middle, faster and faster. */
  close(seconds = 20) {
    if (this.ring < 1e6) return; const g = this.g; this.ring = Math.max(4, this.floors.length ? this.r * 1.02 : this.r); this.speed = this.ring / seconds; this.grace = 1.5
    const m = this.wall = new Mesh(new CylinderGeometry(1, 1, 1, 90, 1, true).translate(0, 0.5, 0), fire(false)), low = this.floor = new Mesh(new RingGeometry(1, 9, 90, 1).rotateX(-Math.PI / 2), fire(true)); for (const x of [m, low]) { x.userData.noCollide = true; x.renderOrder = 5; x.frustumCulled = false; x.name = 'closing ring'; g.scene.add(x) } g.onEnd(() => this.open()); this.draw()
  }
  /** The round is over: the ring stands still. */ stop() { this.speed = 0 }
  tick(dt: number) {
    const F = this.own; if (F && F.layers > 1) { let low = 0; for (const p of this.g.players) { const e = p.entity; if (e?.alive) low = Math.max(low, Math.min(F.layers - 1, Math.round((F.pos.y - e.pos.y) / F.gap))) } this.at.y = damp(this.at.y, F.pos.y - low * F.gap, 3, dt); if (this.ring < 1e6) this.draw() } // the fight goes down from storey to storey
    if (this.ring > 1e6 || !this.speed || (this.grace -= dt) > 0) return; this.speed *= 1 + 0.05 * dt; this.ring = Math.max(1.1, this.ring - this.speed * dt); this.draw()
  }
  /** True once the ring cannot get any smaller. */
  get closed() { return this.ring <= 1.11 }
  private draw() { const m = this.wall, f = this.floor; if (!m || !f) return; m.position.copy(this.at); m.scale.set(this.ring, clamp(this.ring * 0.3, 1.5, 3), this.ring); f.position.copy(this.at).y += 0.13; f.scale.setScalar(this.ring); for (const x of [m, f]) (x.material as ShaderMaterial).uniforms.r.value = this.ring; (f.material as ShaderMaterial).uniforms.far.value = this.reach }
  /** The lost ground glows as far as there is ground: what lies around the arena keeps its colours. */ private get reach() { const s = this.shape; return s?.w ? Math.max(s.w, s.d!) : this.r }
  private open() { this.ring = Infinity; this.speed = 0; for (const x of [this.wall, this.floor]) if (x) { x.removeFromParent(); x.geometry.dispose(); (x.material as ShaderMaterial).dispose() } this.wall = this.floor = undefined }
}
