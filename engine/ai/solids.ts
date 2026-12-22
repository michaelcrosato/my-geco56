// The collision shapes of the world as plain geometry. The walkable map is drawn from these, column by column and
// all storeys at once, so it never has to ask the physics engine about every square of ground.
import type RAPIER from '@dimforge/rapier3d-compat'

/** Squares along one side of a patch of the walkable map. */
export const N = 32
const PAD = 8, W = N + 2 * PAD

/** Scratch space for one patch: for every square, the surfaces something could stand on and the heights that are taken. */
export class Columns {
  s = 0.25; ox = 0; oz = 0
  /** Radius of the body, cosine of the steepest slope. */ r = 0.35; cos = 0.67
  readonly fHead = new Int32Array(N * N); fNext = new Int32Array(4096); fY = new Float64Array(4096); fOk = new Uint8Array(4096); nf = 0
  readonly bHead = new Int32Array(N * N); bNext = new Int32Array(8192); bLo = new Float64Array(8192); bHi = new Float64Array(8192); nb = 0
  // One mesh at a time: where vertical lines cross it, and small steep triangles gathered by square.
  private readonly cHead = new Int32Array(N * N); private cNext = new Int32Array(4096); private cY = new Float64Array(4096); private cUp = new Uint8Array(4096); private nc = 0; private hit: number[] = []
  private readonly wOn = new Uint8Array(W * W); private readonly wLo = new Float64Array(W * W); private readonly wHi = new Float64Array(W * W); private walls: number[] = []
  private disc: number[] = []; private discFor = ''
  private ys = new Float64Array(256); private ups = new Uint8Array(256)

  begin(ox: number, oz: number, s: number, r: number, cos: number) {
    this.ox = ox; this.oz = oz; this.s = s; this.r = r; this.cos = cos; this.nf = this.nb = this.nc = 0
    this.fHead.fill(-1); this.bHead.fill(-1); this.cHead.fill(-1)
    const key = `${s},${r}`; if (key === this.discFor) return
    this.discFor = key; this.disc = []; const k = Math.min(PAD, Math.ceil(r / s) + 1)
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const d = Math.max(0, Math.hypot(i, j) * s - s * 0.35); if (d < r) this.disc.push(i, j, this.cap(d)) }
  }
  /** How much a round body gives way at this distance from its middle. */
  cap(d: number) { return this.r - Math.sqrt(Math.max(0, this.r * this.r - d * d)) }
  /** First and last square whose middle lies between two places. */
  first(v: number, o: number) { return Math.max(0, Math.ceil((v - o) / this.s - 0.5 - 1e-4)) }
  last(v: number, o: number) { return Math.min(N - 1, Math.floor((v - o) / this.s - 0.5 + 1e-4)) }

  floor(c: number, y: number, ok: boolean) {
    if (this.nf === this.fY.length) { const n = this.nf * 2; this.fNext = grow(this.fNext, n); this.fY = grow(this.fY, n); this.fOk = grow(this.fOk, n) }
    const k = this.nf++; this.fY[k] = y; this.fOk[k] = ok ? 1 : 0; this.fNext[k] = this.fHead[c]; this.fHead[c] = k
  }
  block(c: number, lo: number, hi: number) {
    const h = this.bHead[c]
    if (h >= 0 && lo <= hi && this.bLo[h] <= this.bHi[h] && lo <= this.bHi[h] && hi >= this.bLo[h]) { if (lo < this.bLo[h]) this.bLo[h] = lo; if (hi > this.bHi[h]) this.bHi[h] = hi; return }
    if (this.nb === this.bLo.length) { const n = this.nb * 2; this.bNext = grow(this.bNext, n); this.bLo = grow(this.bLo, n); this.bHi = grow(this.bHi, n) }
    const k = this.nb++; this.bLo[k] = lo; this.bHi[k] = hi; this.bNext[k] = h; this.bHead[c] = k
  }

  /** One triangle of a mesh; facing is -1 when the mesh is inside out. Call meshDone() after the last one. */
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, facing: number) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, len = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (len < 1e-10) return
    const up = Math.abs(ny) / len, x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz)
    if (up > 0.02) {
      const i0 = this.first(x0, this.ox), i1 = this.last(x1, this.ox), j0 = this.first(z0, this.oz), j1 = this.last(z1, this.oz)
      if (i0 <= i1 && j0 <= j1) {
        // Signed areas of the flat triangle: a square's middle is inside when all three agree.
        const sign = ny < 0 ? 1 : -1, eps = -1e-7 - 1e-5 * (Math.abs(ux) + Math.abs(uz) + Math.abs(vx) + Math.abs(vz)), code = (ny * facing > 0 ? 1 : 0) | (up >= this.cos ? 2 : 0)
        for (let j = j0; j <= j1; j++) {
          const z = this.oz + (j + 0.5) * this.s
          for (let i = i0; i <= i1; i++) {
            const x = this.ox + (i + 0.5) * this.s
            if (sign * ((bx - ax) * (z - az) - (bz - az) * (x - ax)) < eps || sign * ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) < eps || sign * ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) < eps) continue
            this.cross(j * N + i, ay - (nx * (x - ax) + nz * (z - az)) / ny, code)
          }
        }
      }
    }
    if (up >= this.cos) return
    const { s, r } = this, y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy)
    if (x1 - x0 < s * 1.2 && z1 - z0 < s * 1.2) {
      // Small: note the heights it takes in its square, and spread them once for the whole mesh.
      const i = Math.floor(((x0 + x1) / 2 - this.ox) / s) + PAD, j = Math.floor(((z0 + z1) / 2 - this.oz) / s) + PAD
      if (i < 0 || j < 0 || i >= W || j >= W) return
      const k = j * W + i
      if (!this.wOn[k]) { this.wOn[k] = 1; this.wLo[k] = y0; this.wHi[k] = y1; this.walls.push(k) }
      else if (y0 > this.wHi[k] + 0.3 || y1 < this.wLo[k] - 0.3) { this.spread(k); this.wLo[k] = y0; this.wHi[k] = y1 }
      else { if (y0 < this.wLo[k]) this.wLo[k] = y0; if (y1 > this.wHi[k]) this.wHi[k] = y1 }
      return
    }
    const i0 = this.first(x0 - r, this.ox), i1 = this.last(x1 + r, this.ox), j0 = this.first(z0 - r, this.oz), j1 = this.last(z1 + r, this.oz)
    if (i0 > i1 || j0 > j1) return
    if (up < 0.25) {
      // Nearly upright: a strip of wall seen from above as a line along (dx, dz).
      let dx = ux, dz = uz, best = ux * ux + uz * uz, l = vx * vx + vz * vz; if (l > best) { best = l; dx = vx; dz = vz } l = (cx - bx) ** 2 + (cz - bz) ** 2; if (l > best) { best = l; dx = cx - bx; dz = cz - bz }
      best = Math.sqrt(best) || 1; dx /= best; dz /= best
      const tb = ux * dx + uz * dz, tc = vx * dx + vz * dz, t0 = Math.min(0, tb, tc), t1 = Math.max(0, tb, tc)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = this.ox + (i + 0.5) * s - ax, z = this.oz + (j + 0.5) * s - az, t = x * dx + z * dz, off = Math.abs(x * dz - z * dx), past = t < t0 ? t0 - t : t > t1 ? t - t1 : 0, d2 = off * off + past * past
        if (d2 >= r * r) continue
        const w = Math.sqrt(r * r - off * off), p = Math.max(t0, t - w), q = Math.min(t1, t + w)
        let lo = Infinity, hi = -Infinity
        if (0 >= p && 0 <= q) { lo = Math.min(lo, ay); hi = Math.max(hi, ay) } if (tb >= p && tb <= q) { lo = Math.min(lo, by); hi = Math.max(hi, by) } if (tc >= p && tc <= q) { lo = Math.min(lo, cy); hi = Math.max(hi, cy) }
        for (let e = 0; e < 3; e++) {
          const ta = e === 0 ? 0 : e === 1 ? tb : tc, ya = e === 0 ? ay : e === 1 ? by : cy, tz = e === 0 ? tb : e === 1 ? tc : 0, yz = e === 0 ? by : e === 1 ? cy : ay
          if ((ta < p) !== (tz < p)) { const y = ya + (yz - ya) * (p - ta) / (tz - ta); if (y < lo) lo = y; if (y > hi) hi = y }
          if ((ta < q) !== (tz < q)) { const y = ya + (yz - ya) * (q - ta) / (tz - ta); if (y < lo) lo = y; if (y > hi) hi = y }
        }
        if (lo <= hi) { const c = this.cap(Math.sqrt(d2)); this.block(j * N + i, lo + c, hi - c) }
      }
      return
    }
    // Steep but slanted: a round body leans into it, so it reaches a little higher than the point beside it.
    const lean = r * (1 / up - 1)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.ox + (i + 0.5) * s, z = this.oz + (j + 0.5) * s
      nearest(x, z, ax, az, bx, bz, cx, cz); if (_d2 >= r * r) continue
      const y = ay - (nx * (_x - ax) + nz * (_z - az)) / ny, c = this.cap(Math.sqrt(_d2))
      this.block(j * N + i, Math.max(y0, y - lean) + c, Math.min(y1, y + lean) - c)
    }
  }
  private cross(c: number, y: number, up: number) {
    if (this.nc === this.cY.length) { const n = this.nc * 2; this.cNext = grow(this.cNext, n); this.cY = grow(this.cY, n); this.cUp = grow(this.cUp, n) }
    if (this.cHead[c] < 0) this.hit.push(c)
    const k = this.nc++; this.cY[k] = y; this.cUp[k] = up; this.cNext[k] = this.cHead[c]; this.cHead[c] = k
  }
  private spread(k: number) {
    const lo = this.wLo[k], hi = this.wHi[k], i = k % W - PAD, j = (k / W | 0) - PAD, d = this.disc
    for (let n = 0; n < d.length; n += 3) { const x = i + d[n], z = j + d[n + 1]; if (x >= 0 && z >= 0 && x < N && z < N) this.block(z * N + x, lo + d[n + 2], hi - d[n + 2]) }
  }
  meshDone() {
    const { ys, ups } = this
    for (const c of this.hit) {
      let n = 0
      for (let k = this.cHead[c]; k >= 0 && n < 256; k = this.cNext[k]) { let i = n++; const y = this.cY[k], u = this.cUp[k]; while (i > 0 && (ys[i - 1] > y || (ys[i - 1] === y && ups[i - 1] > u))) { ys[i] = ys[i - 1]; ups[i] = ups[i - 1]; i-- } ys[i] = y; ups[i] = u }
      let above = false
      for (let k = n - 1; k >= 0; k--) {
        const face = ups[k] & 1, ok = (ups[k] & 2) > 0
        if (face) { above = true; this.floor(c, ys[k], ok); this.block(c, ys[k], ys[k]) }
        else if (!above) { this.floor(c, ys[k], ok); this.block(c, ys[k], ys[k]) } // a sheet wound the wrong way round still holds you up
        else { let t = ys[k]; for (let m = k + 1; m < n; m++) if (ups[m] & 1) { t = ys[m]; break } this.block(c, ys[k], t) } // solid from its underside to its top
      }
      this.cHead[c] = -1
    }
    this.hit.length = 0; this.nc = 0
    for (const k of this.walls) { this.spread(k); this.wOn[k] = 0 }
    this.walls.length = 0
  }
}
function grow<T extends Int32Array | Float64Array | Uint8Array>(a: T, n: number): T { const b = new (a.constructor as any)(n); b.set(a); return b }
let _x = 0, _z = 0, _d2 = 0
/** Nearest point of a flat triangle to a place, into _x, _z, _d2. */
function nearest(x: number, z: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number) {
  const a = (bx - ax) * (z - az) - (bz - az) * (x - ax), b = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), c = (ax - cx) * (z - cz) - (az - cz) * (x - cx)
  if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) { _x = x; _z = z; _d2 = 0; return }
  _d2 = Infinity
  for (let e = 0; e < 3; e++) {
    const px = e === 0 ? ax : e === 1 ? bx : cx, pz = e === 0 ? az : e === 1 ? bz : cz, qx = e === 0 ? bx : e === 1 ? cx : ax, qz = e === 0 ? bz : e === 1 ? cz : az, dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz
    let t = l > 0 ? ((x - px) * dx + (z - pz) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t
    const hx = px + dx * t, hz = pz + dz * t, d = (x - hx) ** 2 + (z - hz) ** 2; if (d < _d2) { _d2 = d; _x = hx; _z = hz }
  }
}

type V3 = { x: number; y: number; z: number }
type Quat = V3 & { w: number }
const turn = (q: Quat, x: number, y: number, z: number): [number, number, number] => {
  const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x)
  return [x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx]
}

/** One solid thing, in world space. */
export abstract class Solid {
  x0 = Infinity; y0 = Infinity; z0 = Infinity; x1 = -Infinity; y1 = -Infinity; z1 = -Infinity
  /** @internal used by the index */ _seen = 0; _cells: number[] | null = null
  abstract fill(c: Columns): void
  protected reach(x: number, y: number, z: number) { if (x < this.x0) this.x0 = x; if (y < this.y0) this.y0 = y; if (z < this.z0) this.z0 = z; if (x > this.x1) this.x1 = x; if (y > this.y1) this.y1 = y; if (z > this.z1) this.z1 = z }
}

/** An upright box, turned around the up axis. By far the most common shape. */
class BoxSolid extends Solid {
  private c: number; private k: number
  constructor(private x: number, private y: number, private z: number, private hx: number, private hy: number, private hz: number, yaw: number) {
    super(); const c = this.c = Math.cos(yaw), k = this.k = Math.sin(yaw), ex = Math.abs(c) * hx + Math.abs(k) * hz, ez = Math.abs(k) * hx + Math.abs(c) * hz
    this.reach(x - ex, y - hy, z - ez); this.reach(x + ex, y + hy, z + ez)
  }
  fill(C: Columns) {
    const { r, s } = C, { c, k, hx, hz } = this, lo = this.y - this.hy, hi = this.y + this.hy, e = s * 0.3, i0 = C.first(this.x0 - r, C.ox), i1 = C.last(this.x1 + r, C.ox), j0 = C.first(this.z0 - r, C.oz), j1 = C.last(this.z1 + r, C.oz)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = C.ox + (i + 0.5) * s - this.x, z = C.oz + (j + 0.5) * s - this.z, dx = Math.abs(x * c - z * k) - hx, dz = Math.abs(x * k + z * c) - hz
      if (dx <= e && dz <= e) { C.floor(j * N + i, hi, true); C.block(j * N + i, lo, hi); continue }
      const d2 = (dx > 0 ? dx * dx : 0) + (dz > 0 ? dz * dz : 0); if (d2 >= r * r) continue
      const cap = C.cap(Math.sqrt(d2)); C.block(j * N + i, lo + cap, hi - cap)
    }
  }
}

/** Any solid with flat faces and no dents: tilted boxes, ramps, hulls. Faces are nx, ny, nz, d with n·p <= d inside. */
class HullSolid extends Solid {
  constructor(private f: Float64Array, points: ArrayLike<number>) { super(); for (let i = 0; i < points.length; i += 3) this.reach(points[i], points[i + 1], points[i + 2]) }
  fill(C: Columns) {
    const { r, s, cos } = C, f = this.f, n = f.length, i0 = C.first(this.x0 - r, C.ox), i1 = C.last(this.x1 + r, C.ox), j0 = C.first(this.z0 - r, C.oz), j1 = C.last(this.z1 + r, C.oz)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = C.ox + (i + 0.5) * s, z = C.oz + (j + 0.5) * s
      let lo = -Infinity, hi = Infinity, LO = -Infinity, HI = Infinity, inside = true, ok = true, near = 0
      for (let k = 0; k < n; k += 4) {
        const nx = f[k], ny = f[k + 1], nz = f[k + 2], rest = f[k + 3] - nx * x - nz * z
        if (ny > 1e-4) { const y = rest / ny; if (y < hi) { hi = y; ok = ny >= cos } const Y = ny >= cos ? y : (rest + r * Math.hypot(nx, nz)) / ny; if (Y < HI) HI = Y }
        else if (ny < -1e-4) { const y = rest / ny; if (y > lo) lo = y; const Y = ny <= -cos ? y : (rest + r * Math.hypot(nx, nz)) / ny; if (Y > LO) LO = Y }
        else if (rest < 0) { if (rest < -s * 0.3) inside = false; if (rest <= -r) { near = r; break } if (-rest > near) near = -rest }
      }
      if (near >= r) continue
      const c = j * N + i
      if (inside && lo <= hi + 1e-3) { C.floor(c, hi, ok); C.block(c, lo, hi); if (ok) continue }
      if (LO > HI) continue
      const cap = C.cap(near); C.block(c, Math.max(LO, this.y0) + cap, Math.min(HI, this.y1) - cap)
    }
  }
}

/** Balls, and upright cylinders, capsules and cones. */
class RoundSolid extends Solid {
  constructor(private kind: 'ball' | 'cylinder' | 'cone', private x: number, private y: number, private z: number, private R: number, /** Half the height of the straight part. */ private h: number) {
    super(); const e = kind === 'ball' ? R : 0; this.reach(x - R, y - h - e, z - R); this.reach(x + R, y + h + e, z + R)
  }
  fill(C: Columns) {
    const { r, s, cos } = C, { R, h, kind } = this, i0 = C.first(this.x0 - r, C.ox), i1 = C.last(this.x1 + r, C.ox), j0 = C.first(this.z0 - r, C.oz), j1 = C.last(this.z1 + r, C.oz), flat = kind === 'cone' ? R / Math.hypot(R, 2 * h) >= cos : true
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = C.ox + (i + 0.5) * s - this.x, z = C.oz + (j + 0.5) * s - this.z, d = Math.sqrt(x * x + z * z); if (d >= R + r) continue
      const c = j * N + i, e = kind === 'ball' ? Math.sqrt(Math.max(0, R * R - d * d)) : 0, top = kind === 'cone' ? this.y + h - 2 * h * d / R : this.y + h + e
      const ok = kind === 'cylinder' || (kind === 'ball' ? e / R >= cos : flat)
      if (d <= R || (kind === 'cylinder' && d <= R + s * 0.3)) { C.floor(c, top, ok); C.block(c, this.y - h - e, top); if (ok) continue }
      const near = Math.max(0, d - R), D = Math.max(0, d - r), E = kind === 'ball' ? Math.sqrt(Math.max(0, R * R - D * D)) : 0, cap = C.cap(near)
      C.block(c, this.y - h - E + cap, (kind === 'cone' ? this.y + h - 2 * h * Math.min(1, D / R) : this.y + h + E) - cap)
    }
  }
}

const BIN = 8
/** A triangle mesh: any level piece with openings, stairs or rough ground. */
export class MeshSolid extends Solid {
  private bins?: Map<number, number[]>; private stamp?: Uint32Array; private turnNo = 0; private facing = 1
  /** v holds world positions. */
  constructor(private v: Float64Array, private t: ArrayLike<number>) {
    super(); let vol = 0, sx = 0, sy = 0, sz = 0, all = 0
    for (let i = 0; i < v.length; i += 3) this.reach(v[i], v[i + 1], v[i + 2])
    const cx = (this.x0 + this.x1) / 2, cy = (this.y0 + this.y1) / 2, cz = (this.z0 + this.z1) / 2
    for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ax = v[a] - cx, ay = v[a + 1] - cy, az = v[a + 2] - cz, bx = v[b] - cx, by = v[b + 1] - cy, bz = v[b + 2] - cz, x = v[c] - cx, y = v[c + 1] - cy, z = v[c + 2] - cz; vol += ax * (by * z - bz * y) + ay * (bz * x - bx * z) + az * (bx * y - by * x); const nx = (by - ay) * (z - az) - (bz - az) * (y - ay), ny = (bz - az) * (x - ax) - (bx - ax) * (z - az), nz = (bx - ax) * (y - ay) - (by - ay) * (x - ax); sx += nx; sy += ny; sz += nz; all += Math.hypot(nx, ny, nz) }
    // The faces of a closed shape cancel out; when it is closed and its volume is negative, it is inside out.
    if (Math.hypot(sx, sy, sz) < all * 0.03 && vol / 6 < -0.03 * (this.x1 - this.x0) * (this.y1 - this.y0) * (this.z1 - this.z0)) this.facing = -1
    if (t.length > 360) {
      this.bins = new Map(); this.stamp = new Uint32Array(t.length / 3)
      for (let i = 0; i < t.length; i += 3) {
        const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, i0 = Math.floor(Math.min(v[a], v[b], v[c]) / BIN), i1 = Math.floor(Math.max(v[a], v[b], v[c]) / BIN), j0 = Math.floor(Math.min(v[a + 2], v[b + 2], v[c + 2]) / BIN), j1 = Math.floor(Math.max(v[a + 2], v[b + 2], v[c + 2]) / BIN)
        for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const key = j * 65536 + k; let l = this.bins.get(key); if (!l) this.bins.set(key, l = []); l.push(i) }
      }
    }
  }
  private one(C: Columns, i: number) { const { v, t } = this, a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3; C.tri(v[a], v[a + 1], v[a + 2], v[b], v[b + 1], v[b + 2], v[c], v[c + 1], v[c + 2], this.facing) }
  fill(C: Columns) {
    const { v, t } = this, m = C.r + C.s, x0 = C.ox - m, x1 = C.ox + N * C.s + m, z0 = C.oz - m, z1 = C.oz + N * C.s + m
    const near = (i: number) => { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3; if (Math.min(v[a], v[b], v[c]) < x1 && Math.max(v[a], v[b], v[c]) > x0 && Math.min(v[a + 2], v[b + 2], v[c + 2]) < z1 && Math.max(v[a + 2], v[b + 2], v[c + 2]) > z0) this.one(C, i) }
    if (!this.bins) for (let i = 0; i < t.length; i += 3) near(i)
    else {
      const turnNo = ++this.turnNo, seen = this.stamp!
      for (let j = Math.floor(z0 / BIN); j <= Math.floor(z1 / BIN); j++) for (let k = Math.floor(x0 / BIN); k <= Math.floor(x1 / BIN); k++) { const l = this.bins.get(j * 65536 + k); if (l) for (const i of l) if (seen[i / 3] !== turnNo) { seen[i / 3] = turnNo; near(i) } }
    }
    C.meshDone()
  }
}

/** A height field standing upright, as terrain is. */
class FieldSolid extends Solid {
  private dx: number; private dz: number
  constructor(private rows: number, private cols: number, private h: ArrayLike<number>, private sy: number, private sx: number, private sz: number, private px: number, private py: number, private pz: number) {
    super(); this.dx = sx / cols; this.dz = sz / rows; let lo = Infinity, hi = -Infinity
    for (let i = 0; i < h.length; i++) { if (h[i] < lo) lo = h[i]; if (h[i] > hi) hi = h[i] }
    this.reach(px - sx / 2, py + lo * sy, pz - sz / 2); this.reach(px + sx / 2, py + hi * sy, pz + sz / 2)
  }
  private at(i: number, j: number) { return this.py + this.h[i + j * (this.rows + 1)] * this.sy }
  fill(C: Columns) {
    const { dx, dz, rows, cols } = this, { r, s, cos } = C, X = this.px - this.sx / 2, Z = this.pz - this.sz / 2
    for (let b = C.first(this.z0, C.oz); b <= C.last(this.z1, C.oz); b++) for (let a = C.first(this.x0, C.ox); a <= C.last(this.x1, C.ox); a++) {
      const fx = (C.ox + (a + 0.5) * s - X) / dx, fz = (C.oz + (b + 0.5) * s - Z) / dz, j = Math.min(cols - 1, Math.max(0, Math.floor(fx))), i = Math.min(rows - 1, Math.max(0, Math.floor(fz))), u = fx - j, v = fz - i
      const h10 = this.at(i + 1, j), h01 = this.at(i, j + 1); let gx: number, gz: number, y: number
      if (u + v <= 1) { const h = this.at(i, j); gx = h01 - h; gz = h10 - h; y = h + u * gx + v * gz } else { const h = this.at(i + 1, j + 1); gx = h - h10; gz = h - h01; y = h - (1 - u) * gx - (1 - v) * gz }
      C.floor(b * N + a, y, 1 / Math.sqrt(1 + (gx / dx) ** 2 + (gz / dz) ** 2) >= cos); C.block(b * N + a, y, y)
    }
    // Steep faces keep a body its own width away.
    const m = r + s, steep = (1 / (cos * cos) - 1)
    for (let i = Math.max(0, Math.floor((C.oz - m - Z) / dz)); i <= Math.min(rows - 1, Math.floor((C.oz + N * s + m - Z) / dz)); i++) for (let j = Math.max(0, Math.floor((C.ox - m - X) / dx)); j <= Math.min(cols - 1, Math.floor((C.ox + N * s + m - X) / dx)); j++) {
      const a = this.at(i, j), b = this.at(i + 1, j), c = this.at(i, j + 1), d = this.at(i + 1, j + 1), x = X + j * dx, z = Z + i * dz
      if (((c - a) / dx) ** 2 + ((b - a) / dz) ** 2 > steep) C.tri(x, a, z, x, b, z + dz, x + dx, c, z, 1)
      if (((d - b) / dx) ** 2 + ((d - c) / dz) ** 2 > steep) C.tri(x + dx, d, z + dz, x + dx, c, z, x, b, z + dz, 1)
    }
    C.meshDone()
  }
}
/** Ground that is only known as a function of x and z. */
export class GroundSolid extends Solid {
  constructor(private height: (x: number, z: number) => number, private step: number) { super(); this.x0 = this.z0 = this.y0 = -Infinity; this.x1 = this.z1 = this.y1 = Infinity }
  fill(C: Columns) {
    const { s, r, cos } = C, k = Math.max(1, Math.round(r / s)), n = N + 2 * k, h = new Float64Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = this.height(C.ox + (i - k + 0.5) * s, C.oz + (j - k + 0.5) * s)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (j + k) * n + i + k, y = h[o]; if (!Number.isFinite(y)) continue
      const gx = (h[o + 1] - h[o - 1]) / (2 * s), gz = (h[o + n] - h[o - n]) / (2 * s), c = j * N + i
      C.floor(c, y, 1 / Math.sqrt(1 + gx * gx + gz * gz) >= cos); C.block(c, y, y)
      const top = Math.max(h[o + k], h[o - k], h[o + k * n], h[o - k * n]); if (top > y + this.step + r) C.block(c, y, top - r)
    }
  }
}

/** Faces of a hull from its corners and triangles, turned and moved into the world, without doubles. */
function facesOf(p: Float64Array, t: ArrayLike<number>): Float64Array {
  const out: number[] = []; let mx = 0, my = 0, mz = 0; const n = p.length / 3
  for (let i = 0; i < p.length; i += 3) { mx += p[i] / n; my += p[i + 1] / n; mz += p[i + 2] / n }
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-9) continue
    x /= l; y /= l; z /= l; let d = x * p[a] + y * p[a + 1] + z * p[a + 2]; if (x * mx + y * my + z * mz > d) { x = -x; y = -y; z = -z; d = -d }
    let dup = false; for (let k = 0; k < out.length; k += 4) if (out[k] * x + out[k + 1] * y + out[k + 2] * z > 0.9999 && Math.abs(out[k + 3] - d) < 2e-3) { dup = true; break }
    if (!dup) out.push(x, y, z, d)
  }
  return new Float64Array(out)
}
const BOX = [0, 1, 2, 1, 3, 2, 4, 6, 5, 5, 6, 7, 0, 2, 4, 2, 6, 4, 1, 5, 3, 3, 5, 7, 0, 4, 1, 1, 4, 5, 2, 3, 6, 3, 7, 6]
function boxPoints(x: number, y: number, z: number) { const p: number[] = []; for (const i of [-x, x]) for (const j of [-y, y]) for (const k of [-z, z]) p.push(i, j, k); return p }
/** Corners and triangles of a barrel, cone or pill lying at an angle. */
function lathe(rings: [r: number, y: number][]) {
  const p: number[] = [], t: number[] = [], S = 12
  rings.forEach(([r, y], k) => { for (let i = 0; i < S; i++) { p.push(Math.cos(i / S * 2 * Math.PI) * r, y, Math.sin(i / S * 2 * Math.PI) * r); if (k) { const a = (k - 1) * S + i, b = (k - 1) * S + (i + 1) % S; t.push(a, b, a + S, b, b + S, a + S) } } })
  for (let i = 1; i < S - 1; i++) { t.push(0, i, i + 1); const o = (rings.length - 1) * S; t.push(o, o + i, o + i + 1) }
  return { p, t }
}

/** Turns one physics shape into solids. Shapes nothing can stand on or bump into give none. */
export function solidsOf(R: typeof RAPIER, shape: RAPIER.Shape, at: V3, q: Quat, out: Solid[], raw?: () => RAPIER.Shape): Solid[] {
  const T = R.ShapeType, sh = shape as any, up = Math.abs(q.x) < 1e-4 && Math.abs(q.z) < 1e-4, b = sh.borderRadius ?? 0
  // Lying exactly upside down or on its side counts as tilted; the general case handles it.
  const world = (p: ArrayLike<number>) => { const o = new Float64Array(p.length); for (let i = 0; i < p.length; i += 3) { const v = turn(q, p[i], p[i + 1], p[i + 2]); o[i] = v[0] + at.x; o[i + 1] = v[1] + at.y; o[i + 2] = v[2] + at.z } return o }
  const hull = (p: ArrayLike<number>, t: ArrayLike<number>) => { const w = world(p); out.push(new HullSolid(facesOf(w, t), w)) }
  const mesh = (p: ArrayLike<number>, t: ArrayLike<number>) => { if (t.length) out.push(new MeshSolid(world(p), t)) }
  switch (shape.type) {
    case T.Cuboid: case T.RoundCuboid: { const h = sh.halfExtents; if (up) out.push(new BoxSolid(at.x, at.y, at.z, h.x + b, h.y + b, h.z + b, 2 * Math.atan2(q.y, q.w))); else hull(boxPoints(h.x + b, h.y + b, h.z + b), BOX); break }
    case T.Ball: out.push(new RoundSolid('ball', at.x, at.y, at.z, sh.radius, 0)); break
    case T.Capsule: if (up) out.push(new RoundSolid('ball', at.x, at.y, at.z, sh.radius, sh.halfHeight)); else { const R2 = sh.radius, h = sh.halfHeight, l = lathe([[R2 * 0.35, -h - R2 * 0.94], [R2 * 0.8, -h - R2 * 0.6], [R2, -h], [R2, h], [R2 * 0.8, h + R2 * 0.6], [R2 * 0.35, h + R2 * 0.94]]); hull(l.p, l.t) } break
    case T.Cylinder: case T.RoundCylinder: if (up) out.push(new RoundSolid('cylinder', at.x, at.y, at.z, sh.radius + b, sh.halfHeight + b)); else { const l = lathe([[sh.radius + b, -sh.halfHeight - b], [sh.radius + b, sh.halfHeight + b]]); hull(l.p, l.t) } break
    case T.Cone: case T.RoundCone: if (up) out.push(new RoundSolid('cone', at.x, at.y, at.z, sh.radius + b, sh.halfHeight + b)); else { const l = lathe([[sh.radius + b, -sh.halfHeight - b], [0.001, sh.halfHeight + b]]); hull(l.p, l.t) } break
    case T.ConvexPolyhedron: case T.RoundConvexPolyhedron: { const s = (sh.indices ? sh : raw?.()) as any; if (s?.indices) hull(s.vertices, s.indices); break }
    case T.TriMesh: mesh(sh.vertices, sh.indices); break
    case T.Triangle: case T.RoundTriangle: mesh([sh.a.x, sh.a.y, sh.a.z, sh.b.x, sh.b.y, sh.b.z, sh.c.x, sh.c.y, sh.c.z], [0, 1, 2]); break
    case T.HeightField: {
      const { nrows, ncols, heights, scale } = sh
      if (up && Math.abs(q.y) < 1e-4) { out.push(new FieldSolid(nrows, ncols, heights, scale.y, scale.x, scale.z, at.x, at.y, at.z)); break }
      const p: number[] = [], t: number[] = [], w = nrows + 1
      for (let j = 0; j <= ncols; j++) for (let i = 0; i <= nrows; i++) { p.push((j / ncols - 0.5) * scale.x, heights[i + j * w] * scale.y, (i / nrows - 0.5) * scale.z); if (i < nrows && j < ncols) { const o = i + j * w; t.push(o, o + 1, o + w, o + 1, o + w + 1, o + w) } }
      mesh(p, t); break
    }
    case T.HalfSpace: { const n = turn(q, sh.normal.x, sh.normal.y, sh.normal.z), d = n[0] * at.x + n[1] * at.y + n[2] * at.z, s = new HullSolid(new Float64Array([...n, d]), []); s.x0 = s.y0 = s.z0 = -Infinity; s.x1 = s.y1 = s.z1 = Infinity; out.push(s); break }
    case T.Compound: sh.shapes.forEach((c: RAPIER.Shape, i: number) => {
      const p = sh.positions[i], k = sh.rotations[i], v = turn(q, p.x, p.y, p.z)
      solidsOf(R, c, { x: at.x + v[0], y: at.y + v[1], z: at.z + v[2] }, { w: q.w * k.w - q.x * k.x - q.y * k.y - q.z * k.z, x: q.w * k.x + q.x * k.w + q.y * k.z - q.z * k.y, y: q.w * k.y - q.x * k.z + q.y * k.w + q.z * k.x, z: q.w * k.z + q.x * k.y - q.y * k.x + q.z * k.w }, out)
    }); break
    case T.Voxels: { const d = sh.data, z = sh.voxelSize, whole = d instanceof Int32Array; for (let i = 0; i < d.length; i += 3) { const g = [d[i], d[i + 1], d[i + 2]].map((v, k) => ((whole ? v : Math.floor(v / [z.x, z.y, z.z][k])) + 0.5) * [z.x, z.y, z.z][k]), v = turn(q, g[0], g[1], g[2]); if (up) out.push(new BoxSolid(at.x + v[0], at.y + v[1], at.z + v[2], z.x / 2, z.y / 2, z.z / 2, 2 * Math.atan2(q.y, q.w))) } break }
  }
  return out
}

/** Finds the solids near a patch of ground. */
export class SolidIndex {
  private cells = new Map<number, Solid[]>(); private big: Solid[] = []; private turnNo = 0
  add(s: Solid) {
    const i0 = Math.floor((s.x0 - 1) / BIN), i1 = Math.floor((s.x1 + 1) / BIN), j0 = Math.floor((s.z0 - 1) / BIN), j1 = Math.floor((s.z1 + 1) / BIN)
    if (!((i1 - i0 + 1) * (j1 - j0 + 1) <= 64)) { s._cells = null; this.big.push(s); return }
    s._cells = []
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * 65536 + i; let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(s); s._cells.push(k) }
  }
  remove(s: Solid) {
    const cut = (l?: Solid[]) => { const i = l ? l.indexOf(s) : -1; if (i >= 0) l!.splice(i, 1) }
    if (s._cells) for (const k of s._cells) cut(this.cells.get(k)); else cut(this.big)
  }
  /** Runs fn for every solid that touches a rectangle seen from above. */
  near(x0: number, z0: number, x1: number, z1: number, fn: (s: Solid) => void) {
    const n = ++this.turnNo, hit = (s: Solid) => { if (s._seen !== n) { s._seen = n; if (s.x0 <= x1 && s.x1 >= x0 && s.z0 <= z1 && s.z1 >= z0) fn(s) } }
    for (const s of this.big) hit(s)
    for (let j = Math.floor(z0 / BIN); j <= Math.floor(z1 / BIN); j++) for (let i = Math.floor(x0 / BIN); i <= Math.floor(x1 / BIN); i++) { const l = this.cells.get(j * 65536 + i); if (l) for (const s of l) hit(s) }
  }
}
