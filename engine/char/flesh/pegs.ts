// Cloth over what stands under it, as a rope goes over pegs that it is pulled tight around: thighs, knees, heels and toes under a skirt; seat, elbows
// and a coat under a cape. From wherever a piece of cloth hangs it stands off just so far that all the rest of it, down to its hem, gets past every
// peg in its reach. So nothing has to be tried and mended, a kicked heel lifts the hem behind it, and cloth never gets any longer.
import type { Vector3 } from 'three'

const HALF = Math.PI / 2, ease = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)

export class Pegs {
  /** Of each its two ends, x, y, z, and how thick it is there. */ private p = new Float64Array(128); private n = 0
  /** What is asked for just now: see lift(). */ private angle = 0; private left = 0; private near = 0; private far = 0; private more = 0; private bow = 0; private most = 0; private best = 0
  clear() { this.n = 0 }
  /** A rod from a to b, so many metres from its middle to its skin at the one end and at the other. from: the share of the way at which it begins. */
  rod(a: Vector3, b: Vector3, r: number, s: number, from = 0) { this.add(a.x + (b.x - a.x) * from, a.y + (b.y - a.y) * from, a.z + (b.z - a.z) * from, r + (s - r) * from, b.x, b.y, b.z, s) }
  add(x: number, y: number, z: number, r: number, u = x, v = y, w = z, s = r) {
    let { p, n } = this; if (n + 8 > p.length) { p = new Float64Array(p.length * 2); p.set(this.p); this.p = p }
    p[n] = x; p[n + 1] = y; p[n + 2] = z; p[n + 3] = r; p[n + 4] = u; p[n + 5] = v; p[n + 6] = w; p[n + 7] = s; this.n = n + 8
  }
  /**
   * Radians by which cloth has to stand off further from the way down. from: where it hangs; down, out, side: which way that is, away from him and along its hem;
   * angle: how far it stands off now; left: metres from there to its hem; near, far: metres to the column beside it, there and at the hem, for what stands between two of
   * them lifts both, and those beside them a little; more: metres that its folds reach in; round: does it go round him, so that it is nearer to him between two columns; most: radians
   * beyond which nothing lifts it any more, such as an arm that he holds up.
   */
  lift(from: Vector3, down: Vector3, out: Vector3, side: Vector3, angle: number, left: number, near: number, far: number, more: number, round: boolean, most: number): number {
    const { p, n } = this; this.angle = angle; this.left = left; this.near = near; this.far = far; this.more = more; this.bow = round ? 0.07 : 0; this.most = most; this.best = 0
    for (let i = 0; i < n; i += 8) {
      const x = p[i] - from.x, y = p[i + 1] - from.y, z = p[i + 2] - from.z, r = p[i + 3], u = p[i + 4] - from.x, v = p[i + 5] - from.y, w = p[i + 6] - from.z, s = p[i + 7]
      const t0 = x * side.x + y * side.y + z * side.z, t1 = u * side.x + v * side.y + w * side.z, reach = Math.max(r, s) + more + 1.3 * far; if (t0 > reach && t1 > reach || t0 < -reach && t1 < -reach) continue
      const a0 = x * down.x + y * down.y + z * down.z, a1 = u * down.x + v * down.y + w * down.z, o0 = x * out.x + y * out.y + z * out.z, o1 = u * out.x + v * out.y + w * out.z; this.past(a0, o0, t0, r); if (x === u && y === v && z === w) continue; this.past(a1, o1, t1, s)
      // Where it crosses the way of the cloth, and the last of it that this reaches: a shin that goes on beyond the hem.
      if (t0 > 0 !== t1 > 0) { const q = t0 / (t0 - t1); this.past(a0 + (a1 - a0) * q, o0 + (o1 - o0) * q, 0, r + (s - r) * q) }
      const e0 = a0 * a0 + o0 * o0 - left * left, e1 = a1 * a1 + o1 * o1 - left * left; if (e0 > 0 !== e1 > 0) { const da = a1 - a0, dq = o1 - o0, A = da * da + dq * dq, B = a0 * da + o0 * dq, D = Math.sqrt(Math.max(0, B * B - A * e0)), q = (e0 > 0 ? -B - D : -B + D) / (A || 1); if (q > 0 && q < 1) this.past(a0 + da * q, o0 + dq * q, t0 + (t1 - t0) * q, r + (s - r) * q) }
    } return this.best
  }
  /** The same for one place: how far down, out and aside it is, and how thick. */
  private past(a: number, o: number, t: number, r: number) {
    const { angle, left, most } = this, e2 = a * a + o * o, e = Math.sqrt(e2); if (e >= left + r + this.more || e < 1e-6) return
    const wide = this.near + (this.far - this.near) * Math.min(1, e / left), beside = Math.abs(t) - 0.5 * wide; r += this.more; if (beside >= 0.7 * wide + r) return
    r += this.bow * wide; const q2 = beside <= 0 ? r * r : Math.max(0, r * r - beside * beside), q = Math.sqrt(q2); if (e >= left + q) return
    // A line from there that just touches it; or, where the hem ends before it gets that far, one whose end does.
    let to = Math.atan2(o, a) + (e <= q * 1.02 ? HALF : left * left >= e2 - q2 ? Math.asin(q / e) : Math.acos(Math.min(1, (e2 + left * left - q2) / (2 * e * left)))); if (to > most) { const over = (to - most) / 0.6; if (over >= 1) return; to = angle + (most - angle) * (1 - over) }
    to -= angle; if (to <= this.best) return; const off = (beside - 0.2 * wide - 0.3 * r) / (0.5 * wide + 0.7 * r); if (off > 0) to *= ease(1 - off); if (to > this.best) this.best = to
  }
}
