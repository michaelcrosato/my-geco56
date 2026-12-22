// Whoever a game moves by hand still has weight: close above the ground it stands on it, beside an edge it hangs from it with both hands,
// and with nothing there it falls. Giants, whose legs may well be hidden behind a stage, hang only when they play 'hang'.
// Only for looks: where the entity really is stays as the game says.
import { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { angleTo, damp, dampAngle, yawOf } from '../core/math'

const _d = new Vector3(), WAYS = [0, 0.7, -0.7, 1.5, -1.5, 2.3, -2.3, Math.PI]
/** Moves that need no ground under them. */
const LOOSE = /hang|climb|cling|glide|swim|fly|hover|surf|tuck|skid|roll|flip|fall|jump|die|faint|vanish|appear|drive|ride|sleep|rope|zip|wall|pound|rail/
export class Perch {
  /** What it does about the ground now. */ kind: 'stand' | 'hang' | 'air' = 'stand'
  /** How far the picture is from the place of the entity, and turned from it. */ readonly off = new Vector3(); turn = 0
  private readonly want = new Vector3(); private wantTurn = 0; private wait = 0; private held = false; private last = new Vector3(NaN)
  constructor(readonly e: Entity, readonly height: () => number, readonly radius: () => number, /** Height of its hands when it hangs, in body heights. */ readonly reach: () => number) {}
  /** Once per drawn frame. on: it is moved by hand and has weight. move: what it is playing. */
  update(dt: number, on: boolean, move = '') {
    const asked = move === 'hang' || move === 'ledge_hang', giant = this.height() > 3; if (!on || !asked && (LOOSE.test(move))) { this.kind = 'stand'; this.want.set(0, 0, 0); this.wantTurn = 0; this.wait = 0 }
    else if ((this.wait -= dt) <= 0 && !this.e.g.physics.dirty) { this.wait = 0.12 + (this.e.id % 5) * 0.01; this.look(asked, giant) }
    const p = this.e._ob.position, leap = this.last.distanceToSquared(p) > 4 || Number.isNaN(this.last.x), k = this.kind === 'stand' ? 16 : 9; this.last.copy(p)
    if (leap) { this.off.copy(this.want); this.turn = this.wantTurn } else { this.off.x = damp(this.off.x, this.want.x, k, dt); this.off.y = damp(this.off.y, this.want.y, k, dt); this.off.z = damp(this.off.z, this.want.z, k, dt); this.turn = dampAngle(this.turn, this.wantTurn, k, dt) }
    if (this.off.lengthSq() < 1e-6) this.off.set(0, 0, 0)
  }
  private look(asked: boolean, giant: boolean) {
    const { e } = this, P = e.g.physics, p = e.pos, H = this.height(), R = this.radius(), land = e.g.terrainHeight?.(p.x, p.z), under = P.ground(p.x, p.z, p.y + H * 0.35, e)?.y ?? -Infinity, floor = Math.max(under, land !== undefined && land < p.y + H * 0.35 ? land : -Infinity), gap = p.y - floor; this.want.set(0, 0, 0); this.wantTurn = 0
    if (gap < H * 0.05 && !asked) { this.kind = 'stand'; this.held = false; return }
    if (gap < H * (giant ? 0.12 : 0.42) && !asked) { this.kind = 'stand'; this.held = false; this.want.y = -gap; return }
    // An edge before it, within reach of its hands? Once it holds on, it does not let go for a little.
    if (giant && !asked) { this.kind = 'stand'; this.held = false; return } const far = R + H * (asked ? 0.9 : this.held ? 0.7 : 0.45); let best = Infinity
    for (const a of WAYS) {
      _d.set(Math.sin(e.yaw + a), 0, Math.cos(e.yaw + a)); const face = this.wall(p, _d, far, H); if (!face) continue
      const cost = face.dist + Math.abs(a) * H * 0.12 + Math.abs(face.top - p.y - H * this.reach()) * 0.5; if (cost >= best) continue; best = cost
      const nx = -face.normal.x, nz = -face.normal.z, l = Math.hypot(nx, nz) || 1; this.want.set(_d.x * face.dist - nx / l * R * 0.95, face.top - H * this.reach() - p.y, _d.z * face.dist - nz / l * R * 0.95); this.wantTurn = angleTo(e.yaw, yawOf(nx, nz))
    }
    this.held = best < Infinity; this.kind = this.held ? 'hang' : asked || floor === -Infinity ? 'stand' : 'air'
  }
  /** Something it could hang from in that direction: how far its face is, and how high its top. */
  private wall(p: Vector3, d: Vector3, far: number, H: number) {
    const P = this.e.g.physics, tag = '\u0000none'
    for (const up of [0.9, 0.6, 0.3]) {
      const hit = P.ray([p.x, p.y + H * up, p.z], d, { max: far, ignore: this.e, tag }); if (!hit || Math.abs(hit.normal.y) > 0.4) continue
      const x = p.x + d.x * (hit.dist + 0.12), z = p.z + d.z * (hit.dist + 0.12), y0 = p.y + H * 1.45, h = P.ray([x, y0, z], [0, -1, 0], { max: H * 1.2, ignore: this.e, tag }); if (!h || h.dist < 0.02 || h.normal.y < 0.7) continue; return { dist: hit.dist, normal: hit.normal, top: y0 - h.dist }
    }
    return undefined
  }
}
