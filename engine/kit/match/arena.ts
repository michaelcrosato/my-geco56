// The floor a round is fought on: who has left it, who pushed them, and the ring of light that closes in when nobody wants to end it.
import { Box3, CylinderGeometry, Mesh, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { clamp, toVec, type Place } from '../../core/math'
import type { Player } from '../../input/input'
import { radiusOf } from '../../ai/body'
import { beamMaterial } from '../../world/track/furniture'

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

export class Arena {
  /** The middle of the floor. */ readonly at = new Vector3()
  /** Metres from the middle to the farthest edge. */ r = 10
  /** Metres to the edge of the ring that closes, once there is one. */ ring = Infinity
  /** Known for sure, because the game said so or everybody began on it. */ sure = false
  private floors: Entity[] = []; private shape?: { r?: number; w?: number; d?: number }; private drop: number; private low = 0; private rest = new Map<Player, number>(); private touch = new Map<Player, { by: Player; t: number }>(); private wall?: Mesh; private speed = 0
  constructor(readonly g: Game, readonly o: Entity | MatchArenaOptions | undefined) { this.drop = o && !(o instanceof Entity) ? o.drop ?? 3 : 3 }
  /** Looks at what everybody stands on. Called when a round has been set up. */
  survey() {
    const { g, o } = this, who = g.players.map((p) => p.entity).filter((e): e is Entity => !!e?.alive); this.rest.clear(); this.touch.clear(); this.open()
    if (o instanceof Entity) { this.floors = [o]; this.sure = true }
    else if (o) { toVec(o.at, this.at, (x, z) => g.groundAt(x, z), 'g.match → arena'); this.shape = o.size ? { w: o.size[0] / 2, d: o.size[1] / 2 } : { r: o.r ?? 10 }; this.r = o.size ? Math.hypot(o.size[0], o.size[1]) / 2 : o.r ?? 10; this.low = this.at.y; this.sure = true; return }
    else { this.floors = []; let all = who.length > 0; for (const e of who) { const h = g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.6, e); if (h?.entity && h.entity.body?.kind !== 'dynamic') { if (!this.floors.includes(h.entity)) this.floors.push(h.entity) } else all = false } this.sure = all && this.floors.length > 0 }
    if (this.floors.length) { this.bounds(); const s = _b.getSize(_v); this.r = Math.max(s.x, s.z) / 2; _b.getCenter(this.at); this.low = Infinity; for (const e of who) { const h = g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.6, e); if (h) this.low = Math.min(this.low, h.y) } if (!Number.isFinite(this.low)) this.low = _b.max.y; this.at.y = this.low; if (this.r > 150) this.sure = false }
    if (!this.sure && who.length) { this.at.set(0, 0, 0); this.low = Infinity; for (const e of who) { this.at.addScaledVector(e.pos, 1 / who.length); this.low = Math.min(this.low, e.pos.y) } this.r = 8; for (const e of who) this.r = Math.max(this.r, e.dist(this.at) + 6); this.at.y = this.low }
  }
  private bounds() { _b.makeEmpty(); for (const e of this.floors) if (e.alive) { e._ob.updateMatrixWorld(true); _b.expandByObject(e._ob) } return _b }
  /** Is a place over the floor, or within a step of it? */
  private over(x: number, z: number, spare: number) { const s = this.shape, dx = Math.abs(x - this.at.x), dz = Math.abs(z - this.at.z); if (s) return s.r !== undefined ? Math.hypot(dx, dz) < s.r + spare : dx < s.w! + spare && dz < s.d! + spare; const b = this.bounds(); return x > b.min.x - spare && x < b.max.x + spare && z > b.min.z - spare && z < b.max.z + spare }
  /** Who touches whom, for the question who pushed them. */
  watch() {
    const l = this.g.players, now = this.g.time; for (let i = 0; i < l.length; i++) { const a = l[i].entity; if (!a?.alive) continue; for (let k = i + 1; k < l.length; k++) { const b = l[k].entity; if (!b?.alive) continue; const d = radiusOf(a) + radiusOf(b) + 0.3, dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z; if (dx * dx + dz * dz < d * d && Math.abs(a.pos.y - b.pos.y) < 2) { this.blame(l[i], l[k], now); this.blame(l[k], l[i], now) } } }
  }
  /** Remembers who laid hands on somebody. */
  blame(p: Player, by: Player, t = this.g.time) { if (p === by) return; const x = this.touch.get(p); if (x) { x.by = by; x.t = t } else this.touch.set(p, { by, t }) }
  /** Whoever touched them in the last five seconds. */
  culprit(p: Player) { const x = this.touch.get(p); return x && this.g.time - x.t < 5 ? x.by : undefined }
  /** Has this player left the floor for good? Falling below it counts, and so does standing on anything that is not part of it. */
  left(p: Player, dt: number): boolean {
    const e = p.entity; if (!e?.alive) return false; const y = e.pos.y; if (y < this.low - (this.sure ? this.drop : 9)) return true
    if (this.ring < 1e6 && Math.hypot(e.pos.x - this.at.x, e.pos.z - this.at.z) > this.ring + 0.3) { const t = (this.rest.get(p) ?? 0) + dt; this.rest.set(p, t); return t > 0.9 }
    if (!this.sure || y > this.low - 0.4 && this.shape && this.over(e.pos.x, e.pos.z, 0.8)) { this.rest.set(p, 0); return false }
    // Something is under their feet: is it the floor, or a thing that stands on it?
    const h = this.g.physics.ground(e.pos.x, e.pos.z, y + 0.5, e), stands = !!h && y - h.y < 0.45 && Math.abs(e.vel.y) < 2, fine = !stands || (this.shape ? false : this.floors.includes(h!.entity!) || (h!.y > this.low - 0.5 && this.over(e.pos.x, e.pos.z, 1)))
    const t = fine ? 0 : (this.rest.get(p) ?? 0) + dt; this.rest.set(p, t); return t > 0.45
  }
  /** Begins to close the ring: it takes about this many seconds to the middle, faster and faster. */
  close(seconds = 20) {
    if (this.ring < 1e6) return; const g = this.g; this.ring = Math.max(4, this.floors.length ? this.r * 1.02 : this.r); this.speed = this.ring / seconds
    const m = this.wall = new Mesh(new CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), beamMaterial('#ff5a3d')); m.userData.noCollide = true; m.renderOrder = 5; m.frustumCulled = false; m.name = 'closing ring'; g.scene.add(m); g.onEnd(() => this.open()); this.draw()
  }
  /** The round is over: the ring stands still. */ stop() { this.speed = 0 }
  tick(dt: number) { if (this.ring > 1e6 || !this.speed) return; this.speed *= 1 + 0.05 * dt; this.ring = Math.max(1.1, this.ring - this.speed * dt); this.draw() }
  /** True once the ring cannot get any smaller. */
  get closed() { return this.ring <= 1.11 }
  private draw() { const m = this.wall; if (m) { m.position.copy(this.at).y -= 0.4; m.scale.set(this.ring, clamp(this.ring * 0.35, 1.6, 4), this.ring) } }
  private open() { this.ring = Infinity; if (this.wall) { this.wall.removeFromParent(); this.wall.geometry.dispose(); (this.wall.material as any).dispose(); this.wall = undefined } }
}
