// The shadows of the houses in a town, for cards that have better things to do: each house is a few boxes, as high as it is there, and all of them together are one draw call for every map of the sun.
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { CASTS } from '../../render/sun'

/** Metres of a square for which one height is found; what differs by less in height is one box; what is lower, on a house much higher than that, only hangs over the pavement. */
const GRID = 0.75, STEP = 0.7, AWNING = 4.5
/** So far inside its walls, that none of them lies in its own shadow. */
const IN = 0.15
type Box = [number, number, number, number, number]
const known = new WeakMap<BufferGeometry, Box[]>(), SHADE = new MeshBasicMaterial(), _v = new Vector3()

/** Where the walls of a house are, on the side of x or z (0, 2) and towards more or less (1, -1): the outermost plane with much wall in it. What stands out farther is a cornice, a sill or a step. */
function wall(shapes: BufferGeometry[], axis: 0 | 2, way: 1 | -1): number {
  const areas = new Map<number, number>(), a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(); let most = 0
  for (const g of shapes) { const p = g.attributes.position, ix = g.index!; for (let i = 0; i < ix.count; i += 3) {
    a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); const at = (a.getComponent(axis) + b.getComponent(axis) + c.getComponent(axis)) / 3; n.subVectors(b, a).cross(c.sub(a)); const size = n.length() / 2
    if (size > 0.01 && n.getComponent(axis) * way > size * 1.9) { const k = Math.round(at * 5), sum = (areas.get(k) ?? 0) + size; areas.set(k, sum); most = Math.max(most, sum) }
  } } let out = way * -Infinity; for (const [k, sum] of areas) if (sum > most * 0.3) out = way > 0 ? Math.max(out, k / 5) : Math.min(out, k / 5); return out
}
/** Boxes (x0, z0, x1, z1, height) that stand where a house does. shapes: its simplest version, piece by piece. */
export function hullOf(shapes: BufferGeometry[]): Box[] {
  const first = shapes[0], had = known.get(first); if (had) return had; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = 0
  for (const g of shapes) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); top = Math.max(top, p.getY(i)) } }
  const nx = Math.max(1, Math.round((x1 - x0) / GRID)), nz = Math.max(1, Math.round((z1 - z0) / GRID)), w = (x1 - x0) / nx, d = (z1 - z0) / nz, high = new Float32Array(nx * nz)
  // The highest point over the middle of every square.
  for (const g of shapes) {
    const p = g.attributes.position, ix = g.index!; for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c), area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(area) < 1e-6) continue
      const lo = (v: number, from: number, size: number) => Math.max(0, Math.floor((v - from) / size - 0.5)), hi = (v: number, from: number, size: number, n: number) => Math.min(n - 1, Math.ceil((v - from) / size))
      for (let j = lo(Math.min(az, bz, cz), z0, d); j <= hi(Math.max(az, bz, cz), z0, d, nz); j++) for (let k = lo(Math.min(ax, bx, cx), x0, w); k <= hi(Math.max(ax, bx, cx), x0, w, nx); k++) {
        const x = x0 + (k + 0.5) * w, z = z0 + (j + 0.5) * d, u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area; if (u >= 0 && v >= 0 && u + v <= 1) high[j * nx + k] = Math.max(high[j * nx + k], p.getY(a) + u * (p.getY(b) - p.getY(a)) + v * (p.getY(c) - p.getY(a)))
      }
    }
  }
  const wx0 = Math.max(x0, wall(shapes, 0, -1)) + IN, wx1 = Math.min(x1, wall(shapes, 0, 1)) - IN, wz0 = Math.max(z0, wall(shapes, 2, -1)) + IN, wz1 = Math.min(z1, wall(shapes, 2, 1)) - IN
  if (top > AWNING * 1.8) for (let i = 0; i < high.length; i++) if (high[i] < AWNING) high[i] = 0
  const out: Box[] = [], left = high.slice(), same = (i: number, h: number) => left[i] > 0 && Math.abs(left[i] - h) < STEP; for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) {
    const h = left[j * nx + k]; if (!(h > 0.4)) continue; let e = k, f = j; while (e + 1 < nx && same(j * nx + e + 1, h)) e++; for (;;) { let ok = f + 1 < nz; for (let q = k; q <= e && ok; q++) ok = same((f + 1) * nx + q, h); if (!ok) break; f++ }
    for (let r = j; r <= f; r++) for (let q = k; q <= e; q++) left[r * nx + q] = 0; const box: Box = [Math.max(wx0, x0 + k * w), Math.max(wz0, z0 + j * d), Math.min(wx1, x0 + (e + 1) * w), Math.min(wz1, z0 + (f + 1) * d), h - IN]; if (box[2] > box[0] && box[3] > box[1]) out.push(box)
  } known.set(first, out); return out
}
/** The pieces of a house, and where it stands. */
export interface Hull { shapes: BufferGeometry[]; at: Matrix4 }
/** One shape that throws the shadow of all houses. */
export function shadowOf(houses: Hull[]): Mesh {
  const pos: number[] = [], idx: number[] = []; for (const { shapes, at } of houses) for (const [x0, z0, x1, z1, h] of hullOf(shapes)) {
    const n = pos.length / 3; for (const y of [0, h]) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { _v.set(x, y, z).applyMatrix4(at); pos.push(_v.x, _v.y, _v.z) }
    for (let i = 0; i < 4; i++) { const a = n + i, b = n + (i + 1) % 4; idx.push(a, a + 4, b, b, a + 4, b + 4) } idx.push(n + 4, n + 7, n + 6, n + 4, n + 6, n + 5)
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); const m = new Mesh(g, SHADE); m.name = 'shadow of a town'; m.layers.set(CASTS); m.castShadow = true; m.matrixAutoUpdate = false; m.userData.noRoof = m.userData.noCollide = true; return m
}
