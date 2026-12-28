// How open every corner of a model is: 1 where nothing is near it, towards 0 in a crease. That is most of the work on a model, and it needs neither the page nor three, so a thread can do it beside the game (core/thread.ts).
type V3 = [number, number, number]

/** What has to be known of a model for it. */
export interface Spots { /** Its triangles, nine numbers each. */ tri: Float32Array; /** How far it reaches from its middle. */ rad: number; /** The height of the ground it stands on. */ floor: number; /** Into how many directions to look. */ rays: number; /** The corners in question, and which way each of them looks. */ at: Float32Array; n: Float32Array }
/** One number for each of them. */
export function openness({ tri, rad, floor, rays, at, n }: Spots): Float32Array {
  const out = new Float32Array(at.length / 3); if (tri.length / 9 > 1800) { const pour = new Pour(tri, floor); for (let i = 0, o = 0; i < out.length; i++, o += 3) out[i] = pour.open(at[o], at[o + 1], at[o + 2], n[o], n[o + 1], n[o + 2]); return out }
  const reach = rad * 0.55, e = reach * 0.012, caster = new Rays(tri, rad, floor, rays, reach), seen = new Places(out.length), known = new Float64Array(out.length)
  for (let i = 0, o = 0; i < out.length; i++, o += 3) {
    const x = at[o], y = at[o + 1], z = at[o + 2], a = n[o], b = n[o + 1], c = n[o + 2], was = seen.count, k = seen.find((x * 200) | 0, (y * 200) | 0, (z * 200) | 0, ((a * 4) | 0) * 81 + ((b * 4) | 0) * 9 + ((c * 4) | 0))
    out[i] = k < was ? known[k] : known[k] = Math.pow(caster.open(x + a * e, y + b * e, z + c * e, a, b, c), 0.85)
  }
  return out
}
/** The turn that takes +Z to where a corner looks; it never turns about Z itself. */ let qx = 0, qy = 0, qw = 1
function lean(x: number, y: number, z: number) { let r = z + 1; if (r < 1e-8) { qx = 0; qy = -1; r = 0 } else { qx = -y; qy = x } const l = Math.sqrt(qx * qx + qy * qy + r * r); if (!l) { qx = qy = 0; qw = 1; return } const k = 1 / l; qx *= k; qy *= k; qw = r * k }
/** A direction, turned that way. */
function turned(d: ArrayLike<number>, to: Float64Array, o: number) { const x = d[0], y = d[1], z = d[2], tx = 2 * (qy * z), ty = 2 * -(qx * z), tz = 2 * (qx * y - qy * x); to[o] = x + qw * tx + qy * tz; to[o + 1] = y + qw * ty - qx * tz; to[o + 2] = z + qw * tz + qx * ty - qy * tx }
const _to = new Float64Array(3)

/** Finds out how open a spot is: how far one can go from it in every direction before a triangle is in the way. The triangles lie in a grid of cells. */
class Rays {
  private readonly size: number; private readonly last: Int32Array; private ray = 0; /** Where each line of a spot goes, and how far it is through a cell each way. */ private readonly to: Float64Array; private wx = 0; private wy = 0; private wz = 0
  /** Of every triangle its plane, and two more that say how far a place in it lies along each of two sides. */ private readonly t: Float64Array
  /** The first cell each way, and how many there are, with two empty ones round all. */ private readonly from: number[]; private readonly many: number[]; /** Where in the list the triangles of each cell begin and end; -1 for the outermost: there nothing comes any more. */ private readonly cells: Int32Array; private readonly list: Int32Array
  constructor(t: Float32Array, radius: number, private readonly floor: number, private readonly rays: number, private readonly reach: number) {
    const n = t.length / 9, fine = n > 400 ? 3 : n > 60 ? 2 : 1, s = this.size = Math.max(radius / 10, 1e-3) / fine, S = this.t = new Float64Array(n * 12), box = new Int32Array(n * 6), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; this.last = new Int32Array(n); this.to = new Float64Array(rays * 6)
    for (let i = 0; i < n; i++) {
      const o = i * 9, q = i * 6; let cells = 1; for (let k = 0; k < 3; k++) { const a = t[o + k], b = t[o + 3 + k], c = t[o + 6 + k], l = Math.min(a, b, c), h = Math.max(a, b, c); box[q + k] = Math.floor(l / s); box[q + 3 + k] = Math.floor(h / s); cells *= Math.floor(h / s / fine) - Math.floor(l / s / fine) + 1 }
      if (cells > 4000) { box[q + 3] = box[q] - 1; continue } for (let k = 0; k < 3; k++) { if (box[q + k] < lo[k]) lo[k] = box[q + k]; if (box[q + 3 + k] > hi[k]) hi[k] = box[q + 3 + k] }
    }
    const [x0, y0, z0] = this.from = lo.map((x) => x - 2), many = this.many = hi.map((x, k) => Math.max(0, x - lo[k] + 5)), [nx, ny, nz] = many, all = nx * ny * nz, cells = this.cells = new Int32Array(all * 2), where: number[] = [], who: number[] = []
    for (let i = 0; i < n; i++) {
      const q = i * 6, o = i * 9, k = i * 12, ax = t[o], ay = t[o + 1], az = t[o + 2], ux = t[o + 3] - ax, uy = t[o + 4] - ay, uz = t[o + 5] - az, wx = t[o + 6] - ax, wy = t[o + 7] - ay, wz = t[o + 8] - az, px = uy * wz - uz * wy, py = uz * wx - ux * wz, pz = ux * wy - uy * wx, far = (Math.abs(px) + Math.abs(py) + Math.abs(pz)) * s * 0.5001, l = px * px + py * py + pz * pz; if (!l) continue
      const ex = (wy * pz - wz * py) / l, ey = (wz * px - wx * pz) / l, ez = (wx * py - wy * px) / l, fx = (py * uz - pz * uy) / l, fy = (pz * ux - px * uz) / l, fz = (px * uy - py * ux) / l; S[k] = px; S[k + 1] = py; S[k + 2] = pz; S[k + 3] = px * ax + py * ay + pz * az; S[k + 4] = ex; S[k + 5] = ey; S[k + 6] = ez; S[k + 7] = ex * ax + ey * ay + ez * az; S[k + 8] = fx; S[k + 9] = fy; S[k + 10] = fz; S[k + 11] = fx * ax + fy * ay + fz * az
      for (let x = box[q]; x <= box[q + 3]; x++) for (let y = box[q + 1]; y <= box[q + 4]; y++) for (let z = box[q + 2], d = px * ((x + 0.5) * s - ax) + py * ((y + 0.5) * s - ay) + pz * ((z + 0.5) * s - az), c = ((x - x0) * ny + y - y0) * nz + z - z0; z <= box[q + 5]; z++, c++, d += pz * s) if (d <= far && d >= -far) { where.push(c); who.push(i); cells[c * 2 + 1]++ } // only cells that its plane goes through
    }
    for (let c = 0, sum = 0; c < all; c++) { const n = cells[c * 2 + 1]; cells[c * 2] = cells[c * 2 + 1] = sum; sum += n } const list = this.list = new Int32Array(who.length); for (let i = 0; i < who.length; i++) list[cells[where[i] * 2 + 1]++] = who[i]
    for (let x = 0, c = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++, c += 2) if (!x || !y || !z || x === nx - 1 || y === ny - 1 || z === nz - 1) cells[c] = -1
  }
  /** 1 in the open, towards 0 in a corner: seen from a place beside a triangle, along its normal and round it. */
  open(ox: number, oy: number, oz: number, nx: number, nY: number, nZ: number) {
    const { size: s, last, t, cells, list, from, many, to, rays, reach, floor } = this, ny = many[1], nz = many[2], X = Math.floor(ox / s), Y = Math.floor(oy / s), Z = Math.floor(oz / s), C = ((X - from[0]) * ny + Y - from[1]) * nz + Z - from[2]; let sum = 0, ray = this.ray
    if (nx !== this.wx || nY !== this.wy || nZ !== this.wz) { // neighbours often look the same way
      this.wx = nx; this.wy = nY; this.wz = nZ; lean(nx, nY, nZ); for (let i = 0; i < rays; i++) { const o = i * 6; turned(DIRS[(i * 28 / rays) | 0], to, o); to[o + 3] = 1 / (to[o] || 1e-9); to[o + 4] = 1 / (to[o + 1] || 1e-9); to[o + 5] = 1 / (to[o + 2] || 1e-9) }
    }
    for (let i = 0; i < rays; i++) {
      const at = i * 6, dx = to[at], dy = to[at + 1], dz = to[at + 2], vx = to[at + 3], vy = to[at + 4], vz = to[at + 5]; let best = reach, c = C, cx = ny * nz, cy = nz, cz = 1, tx = (X * s - ox) * vx, ty = (Y * s - oy) * vy, tz = (Z * s - oz) * vz, ix = s * vx, iy = s * vy, iz = s * vz; ray++
      if (dy < -1e-6) { const g = (floor - oy) / dy; if (g > 0 && g < best) best = g } if (vx > 0) tx += ix; else { ix = -ix; cx = -cx } if (vy > 0) ty += iy; else { iy = -iy; cy = -cy } if (vz > 0) tz += iz; else { iz = -iz; cz = -1 }
      for (;;) {
        let j = cells[c * 2]; if (j < 0) break // it has left them all behind
        for (const end = cells[c * 2 + 1]; j < end; j++) {
          const k = list[j]; if (last[k] === ray) continue; last[k] = ray
          const o = k * 12, a = t[o], b = t[o + 1], e = t[o + 2], d = a * dx + b * dy + e * dz; if (d < 1e-12 && d > -1e-12) continue; const h = (t[o + 3] - a * ox - b * oy - e * oz) / d; if (h <= 1e-4 || h >= best) continue
          const px = ox + dx * h, py = oy + dy * h, pz = oz + dz * h, u = t[o + 4] * px + t[o + 5] * py + t[o + 6] * pz - t[o + 7]; if (u < 0 || u > 1) continue; const v = t[o + 8] * px + t[o + 9] * py + t[o + 10] * pz - t[o + 11]; if (v >= 0 && u + v <= 1) best = h
        }
        if (tx < ty && tx < tz) { if (tx >= best) break; c += cx; tx += ix } else if (ty < tz) { if (ty >= best) break; c += cy; ty += iy } else { if (tz >= best) break; c += cz; tz += iz }
      }
      sum += best / reach
    }
    this.ray = ray; return sum / rays
  }
}
/**
 * The same question, how open is this spot, for models of many thousand triangles: they are poured into a grid that is halved again and
 * again, and five cones look through the coarser and coarser grids. The cost hardly grows with the model.
 */
class Pour {
  private levels: { n: [number, number, number]; v: Float32Array }[] = []; private lo: V3; private s: number
  constructor(t: Float32Array, private floor: number) {
    const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const x = t[i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x }
    const s = this.s = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3) / 60; this.lo = lo.map((v) => v - s * 4) as V3; const n = lo.map((_, k) => (Math.ceil((hi[k] - lo[k]) / s / 8) + 2) * 8) as V3, v = new Float32Array(n[0] * n[1] * n[2])
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i], ay = t[i + 1], az = t[i + 2], ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az, wx = t[i + 6] - ax, wy = t[i + 7] - ay, wz = t[i + 8] - az, long = Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz), Math.abs(wx), Math.abs(wy), Math.abs(wz)), k = Math.min(64, Math.ceil(long / s * 1.2) + 1)
      const [lx, ly, lz] = this.lo, [nx, ny] = n; for (let a = 0; a < k; a++) { const p = (a + 0.33) / k, px = ax + ux * p, py = ay + uy * p, pz = az + uz * p; for (let b = 0; b < k - a; b++) { const q = (b + 0.33) / k; v[((((pz + wz * q - lz) / s) | 0) * ny + (((py + wy * q - ly) / s) | 0)) * nx + (((px + wx * q - lx) / s) | 0)] = 1 } }
    }
    this.levels.push({ n, v }); for (let l = 0; l < 3; l++) {
      const { n: [ax, ay], v: V } = this.levels[l], m = this.levels[l].n.map((x) => x >> 1) as V3, w = new Float32Array(m[0] * m[1] * m[2]), up = ax * ay; let o = 0
      for (let z = 0; z < m[2]; z++) for (let y = 0; y < m[1]; y++) for (let x = 0, i = (z * 2 * ay + y * 2) * ax; x < m[0]; x++, i += 2, o++) { const c = V[i] + V[i + 1] + V[i + ax] + V[i + ax + 1] + V[i + up] + V[i + up + 1] + V[i + up + ax] + V[i + up + ax + 1]; if (c) w[o] = Math.min(1, c / 8 * 1.5) } this.levels.push({ n: m, v: w })
    }
  }
  /** 1 in the open, towards 0 in a corner. */
  open(x: number, y: number, z: number, nx: number, nY: number, nZ: number) {
    const { s, floor, levels, lo } = this, lx = lo[0], ly = lo[1], lz = lo[2], ox = x + nx * s * 0.8, oy = y + nY * s * 0.8, oz = z + nZ * s * 0.8; lean(nx, nY, nZ); let sum = 0
    for (let q = 0; q < CONES.length; q++) {
      const cone = CONES[q]; turned(cone, _to, 0); const dx = _to[0], dy = _to[1], dz = _to[2]; let see = 1
      for (let l = 0; l < 4 && see > 0.02; l++) {
        const d = s * (1.7 * (1 << l) + 0.6), S = s * (1 << l), Y = oy + dy * d, L = levels[l], N = L.n, v = L.v, p = N[0], x = (ox + dx * d - lx) / S - 0.5, y = (Y - ly) / S - 0.5, z = (oz + dz * d - lz) / S - 0.5, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let full = Y < floor ? Math.min(1, (floor - Y) / S) : 0
        if (i >= 0 && j >= 0 && k >= 0 && i < p - 1 && j < N[1] - 1 && k < N[2] - 1) {
          const a = x - i, b = y - j, c = z - k, o = (k * N[1] + j) * p + i, r = o + p * N[1], A = 1 - a, B = 1 - b, there = ((v[o] * A + v[o + 1] * a) * B + (v[o + p] * A + v[o + p + 1] * a) * b) * (1 - c) + ((v[r] * A + v[r + 1] * a) * B + (v[r + p] * A + v[r + p + 1] * a) * b) * c; if (there > full) full = there
        }
        see *= 1 - Math.min(1, full * 1.1) * NEAR[l]
      } sum += see * cone[3]
    }
    return sum
  }
}
const CONES: [number, number, number, number][] = [[0, 0, 1, 0.28], [0.82, 0, 0.57, 0.18], [-0.82, 0, 0.57, 0.18], [0, 0.82, 0.57, 0.18], [0, -0.82, 0.57, 0.18]]
const NEAR = [1, 0.85, 0.65, 0.4]
const DIRS: V3[] = Array.from({ length: 28 }, (_, i) => { const z = 1 - (i + 0.5) / 28, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [Math.cos(a) * r, Math.sin(a) * r, z] })
/** Numbers places from 0 in the order they turn up; places with the same four whole numbers are one. */
export class Places {
  count = 0; private table: Int32Array; private keys: Int32Array
  constructor(readonly most: number) { let size = 16; while (size < most * 2) size *= 2; this.table = new Int32Array(size).fill(-1); this.keys = new Int32Array(most * 4) }
  find(x: number, y: number, z: number, w = 0) {
    const { table, keys } = this, mask = table.length - 1; let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(w, 50331653)) & mask
    for (let i = table[h]; i >= 0; i = table[h = (h + 1) & mask]) { const k = i * 4; if (keys[k] === x && keys[k + 1] === y && keys[k + 2] === z && keys[k + 3] === w) return i }
    const k = this.count * 4; keys[k] = x; keys[k + 1] = y; keys[k + 2] = z; keys[k + 3] = w; return table[h] = this.count++
  }
}
