// A hammer, a pick, a hoe. The recording of a stroke knows neither how high the thing is on which he works nor how long the tool. So it stops
// where the head of the tool comes to the top of it and goes on from where that leaves it again; and both hands are led a little, so that it
// comes down just on the place that the rules name (Cue.hit).
import { Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import { smooth } from '../../core/math'
import type { Character } from '../character'
import type { Table } from './clips'
import type { Showing } from './cue'
import type { V3 } from './move'
import { B, type Build, type BodyPose, norm, PARTS, Pose, sample, sampleHip } from './pose'

const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), _s = new Vector3(), _tip = new Vector3(), ALL = [...PARTS.legs, ...PARTS.trunk, ...PARTS.head, ...PARTS.armL, ...PARTS.armR]
/** Metres that the hands go elsewhere at most, for somebody 1.78 m tall; and the shares of the way up to the blow and after it in which they do. Seconds from one look at the recording to the next, and how many. */
const MOST = 0.32, COMES = [0.35, 0.97], GOES = [0.12, 0.65], EVERY = 0.016, LOOKS = 32, LATER = 10
/** What shows a clip: how far through it he is, and another moment of it that shows as well, by a share. */
interface Shows { x: number; y: number; share: number; rate: number }

export class Blow {
  private pose?: Pose; private tool?: Object3D; private table?: Table; private high = NaN
  /** The far end of the tool, seen from the bone that holds it, in metres of the model; and the lowest of it as the blow lands. */ private readonly ends: Vector3[] = []; private readonly tip = new Vector3()
  /** How far through the recording the blow lands; and where the head of the tool comes to the top of the thing and leaves it. */ private hits = 0; private down = 0; private up = 0
  constructor(private readonly who: Character, private readonly body: Build) {}
  /** Reads the recording for this tool and this height, once. False: he has no tool in his hand. */
  reads(T: Table, hits: number, hit: V3, at: BodyPose['at']): boolean {
    const tool = this.who.holding('right'); if (!tool) return false; if (tool !== this.tool) { this.tool = tool; this.table = undefined; this.weighs(tool) } if (!this.ends.length) return false
    const y = (hit.y - at[13]) / (Math.hypot(at[4], at[5], at[6]) || 1); if (T === this.table && Math.abs(y - this.high) < 0.03) return true
    this.table = T; this.high = y; this.hits = this.down = this.up = hits; this.at(T, hits, this.tip); const step = EVERY / T.dur
    // It never comes down so far: then it is there where it is lowest.
    if (this.tip.y > y - 0.01) { for (let k = 1; k < LATER; k++) { this.at(T, hits + k * step, _tip); if (_tip.y > this.tip.y - 0.004) break; this.down = this.up = hits + k * step; this.tip.copy(_tip) } if (this.tip.y > y - 0.01) return true }
    this.down = this.up = hits; this.at(T, hits, this.tip)
    for (let k = 1; k < LOOKS && this.down === hits; k++) { this.at(T, hits - k * step, _tip); if (_tip.y >= y) { this.down = hits - k * step; this.tip.copy(_tip) } }
    for (let k = 1; k < LOOKS && this.up === hits; k++) { this.at(T, hits + k * step, _tip); if (_tip.y >= y) this.up = hits + k * step } if (this.down === hits || this.up === hits) this.down = this.up = hits; return true
  }
  /** It does not go in: he comes to a stand there, and straightens up from that. */
  stops(S: Shows, m: Showing) {
    const { hits, down, up } = this
    if (m.beat === 'swing') S.x += (down - hits) * smooth(0.3, 1, m.u); else if (up === down) S.x += (down - hits) * (1 - smooth(0, 0.5, m.u)); else if (S.x < up) { S.share = smooth(hits, up, S.x); S.x = down; S.y = up; S.rate = 0 }
  }
  /** Writes to out by how much both hands go elsewhere in this picture, in the model. Not to a side: he has turned to it himself. */
  leads(out: Vector3, m: Showing, hit: V3, { at: e }: BodyPose) {
    const s = Math.hypot(e[4], e[5], e[6]) || 1, X = hit.x - e[12], Y = hit.y - e[13], Z = hit.z - e[14]
    out.set(0, (X * e[4] + Y * e[5] + Z * e[6]) / s / s - this.tip.y, (X * e[8] + Y * e[9] + Z * e[10]) / s / s - this.tip.z).clampLength(0, MOST * this.body.size.hip / 0.932)
    out.multiplyScalar(m.beat === 'swing' ? smooth(COMES[0], COMES[1], m.u) : 1 - smooth(GOES[0], GOES[1], m.u))
  }
  /** All corners of the tool that are far from the hand. */
  private weighs(tool: Object3D) {
    const { who, ends } = this, bone = who.anim.bones[who.rig.bones.handR]; ends.length = 0; if (!bone) return; bone.updateWorldMatrix(true, true); const k = who.pivot.getWorldScale(_s).x; bone.getWorldQuaternion(_q).invert(); bone.getWorldPosition(_w); let far = 0
    tool.traverse((o) => { const P = (o as Mesh).geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i++) { const v = new Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).sub(_w).applyQuaternion(_q).divideScalar(k); far = Math.max(far, v.length()); ends.push(v) } })
    let n = 0; for (const v of ends) if (v.length() > 0.8 * far) ends[n++] = v; ends.length = n
  }
  /** Where the lowest of its far end is so far through the recording, in the model. */
  private at(T: Table, x: number, tip: Vector3) {
    const { body } = this, p = this.pose ??= new Pose(body), o = B.handR * 3; sample(T, x, 1, p.q, ALL, true); norm(p.q, ALL); sampleHip(T, x, body.unit, p.hip, true); p.stand(); body.turned(p, B.handR, _r); tip.set(0, Infinity, 0)
    for (const v of this.ends) { _v.copy(v).applyQuaternion(_r); if (_v.y < tip.y) tip.copy(_v) } tip.x += p.P[o]; tip.y += p.P[o + 1]; tip.z += p.P[o + 2]
  }
}
