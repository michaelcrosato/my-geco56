// The hill over rooms that lie under the ground: caves, mines, sewers, metros and wine cellars have no house, and round a bunker earth is thrown up against the walls. Doors and windows get a cutting that is held open by walls.
import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three'
import { clamp, noise2 } from '../../../core/math'
import { rockMaterial } from '../../flora'
import { looseStone, type Ground } from '../../ground'
import { landOf } from '../land'
import { place, slab, type Front } from './fronts'
import type { Outside } from './house'
import { unit, type V3 } from './solid'
import type { How } from './stuff'
import { boxesOf, HOUSE, type Box } from './wings'

/** Metres that the earth reaches out from the walls, how thick it lies on the ceilings, and how deep its foot goes into the ground. */
const OUT = 5.2, ON = 0.55, FOOT = 0.4, T: How = { top: true }
/** The way through the earth to a door or a window. */
interface Cutting { r: Front; s: number; /** Half as wide as it is. */ half: number; /** Its floor. */ y: number; door: boolean }
const ease = (t: number) => t * t * (3 - 2 * t), flatten = (p: V3): [number, number] => [p[0], p[2]]

export class Hill {
  /** What lies on the rooms, and what leans on their walls. */ readonly over?: Mesh; readonly round: Mesh; readonly out: number
  private readonly parts: (Box & { top: number })[]; private readonly walls: Front[]; private readonly berm: boolean; private readonly seed: number; private readonly mat: Material; private readonly flat: number
  constructor(private readonly H: Outside) {
    const { g, l, look: K, plans } = H, land = landOf(g) as unknown as { ground?: Ground } | undefined, berm = this.berm = K.kind === 'bunker', y = l.origin.y; this.seed = H.rng.int(0, 200); this.out = OUT * (berm ? 0.55 : 1)
    this.walls = H.fronts.filter((r) => !r.f && !r.step); const w = this.walls[0]; this.flat = g.terrainHeight ? 0 : H.ground(...flatten(place(w, w.len / 2, 0, OUT * 1.4)))
    this.parts = plans.flatMap((P) => [...new Set([...P.top].filter((_, k) => P.is[k] === HOUSE))].flatMap((t) => boxesOf(P, (k) => P.is[k] === HOUSE && P.top[k] === t).map((b) => ({ ...b, top: berm ? y + (t - y) * 0.56 : t }))))
    this.mat = rockMaterial(land?.ground ?? looseStone(g), { top: 1, ...(land ? {} : { color: '#c8c4ba' }) })
    // Lines of the ground plan: even ones, and those that the cuttings need.
    const { parts } = this, cuts: Cutting[] = H.fronts.filter((r) => !r.step).flatMap((r) => r.holes.filter((h) => h.cell).map((h) => { const door = h.cell.kind !== 'window'; return { r, s: (h.s0 + h.s1) / 2, half: (h.s1 - h.s0) / 2 + (door ? 0.8 : 0.5), y: door ? r.y - 0.03 : h.y0 - 0.2, door } })), far = OUT * 1.4
    const x0 = Math.min(...parts.map((b) => b.x0)) - far, x1 = Math.max(...parts.map((b) => b.x1)) + far, z0 = Math.min(...parts.map((b) => b.z0)) - far, z1 = Math.max(...parts.map((b) => b.z1)) + far, step = Math.max(0.62, Math.sqrt((x1 - x0) * (z1 - z0) / 5200))
    const lines = (a: number, b: number, k: 0 | 2) => { const edge = parts.flatMap((p) => k ? [p.z0, p.z1] : [p.x0, p.x1]), must = [...new Set([...edge, ...cuts.flatMap(({ r, s, half }) => [place(r, s - half, 0, 0)[k], place(r, s + half, 0, 0)[k]])].map((v) => Math.round(v * 1e4) / 1e4))], n = Math.ceil((b - a) / step); return [...must, ...Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n).filter((v) => must.every((m) => Math.abs(m - v) > step * 0.36))].sort((p, q) => p - q) }
    const xs = lines(x0, x1, 0), zs = lines(z0, z1, 2), N = xs.length, M = zs.length, top = new Float64Array(N * M); for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) top[j * N + i] = this.at(xs[i], zs[j])
    const pos: number[] = [], nor: number[] = [], col: number[] = [], over: number[] = [], round: number[] = [], own = new Int32Array(N * M).fill(-1), vert = (x: number, h: number, z: number, n: V3, worn: number) => { pos.push(x, h, z); nor.push(...n); col.push(worn, clamp(0.6 + (h - y) * 0.3, 0.45, 1), clamp((h - y) / 5)); return pos.length / 3 - 1 }
    const at = (i: number, j: number) => { const k = j * N + i; if (own[k] < 0) { const x = xs[i], z = zs[j], e = 0.35, a = this.at(x + e, z), b = this.at(x - e, z), c = this.at(x, z + e), d = this.at(x, z - e); own[k] = vert(x, top[k], z, unit([(b - a) * 0.6, 2 * e, (d - c) * 0.6]) /* grass grows on all but the steepest of it */, clamp(0.55 - (a + b + c + d - 4 * top[k]) * 0.7)) } return own[k] }
    for (let j = 0; j + 1 < M; j++) for (let i = 0; i + 1 < N; i++) {
      const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2, k = j * N + i, home = this.inside(x, z), most = Math.max(top[k], top[k + 1], top[k + N], top[k + N + 1]); if (berm && home || most < this.ground(x, z) - FOOT * 0.6) continue
      const c = home ? undefined : cuts.filter((c) => { const s = (x - c.r.x) * c.r.dx + (z - c.r.z) * c.r.dz - c.s, d = (x - c.r.x) * c.r.nx + (z - c.r.z) * c.r.nz; return Math.abs(s) < c.half && d > 0 && d < far }).sort((a, b) => a.y - b.y)[0], idx = home ? over : round, quad = (a: number, b: number, c: number, d: number) => idx.push(a, c, b, b, c, d)
      if (!c || most < c.y) quad(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)); else if (c.y > this.ground(x, z) + 0.1) { const v = (a: number, b: number) => vert(xs[a], Math.min(top[b * N + a], c.y), zs[b], [0, 1, 0], 0.4); quad(v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)) }
    }
    const P = new BufferAttribute(new Float32Array(pos), 3), Q = new BufferAttribute(new Float32Array(nor), 3), C = new BufferAttribute(new Float32Array(col), 3), made = (idx: number[]) => { const geo = new BufferGeometry(); geo.setAttribute('position', P); geo.setAttribute('normal', Q); geo.setAttribute('color', C); geo.setIndex(idx); const m = new Mesh(geo, this.mat); m.name = 'hill'; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noCollide = true; return m }
    this.round = made(round); if (over.length) this.over = made(over); for (const c of cuts) this.hold(c)
  }
  private ground(x: number, z: number) { return this.H.g.terrainHeight?.(x, z) ?? this.flat }
  private inside(x: number, z: number) { return this.parts.some((b) => x > b.x0 - 1e-6 && x < b.x1 + 1e-6 && z > b.z0 - 1e-6 && z < b.z1 + 1e-6) }
  private at(x: number, z: number): number {
    const { berm, seed } = this, G = this.ground(x, z), out = this.out * (berm ? 1 : 1 + 0.3 * noise2(x * 0.17, z * 0.17, seed)); let h = G - FOOT, full = 0
    for (const b of this.parts) { const t = 1 - Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) / out; if (t <= 0) continue; const s = ease(t); full = Math.max(full, s); h = Math.max(h, G - FOOT + (b.top + (berm ? 0 : ON) - G + FOOT) * s) } if (berm || !full) return h
    // It swells over the middle of the rooms, and is rough everywhere but at the walls, where the beams over the doors have to cover it.
    let e = 1e9; for (const r of this.walls) { const s = clamp((x - r.x) * r.dx + (z - r.z) * r.dz, 0, r.len); e = Math.min(e, Math.hypot(x - r.x - r.dx * s, z - r.z - r.dz * s)) } const rough = 0.5 + 0.7 * noise2(x * 0.38, z * 0.38, seed + 2) + 0.34 * noise2(x * 0.95, z * 0.95, seed + 3)
    return h + (full === 1 ? 2.6 * (1 - Math.exp(-e / 4.5)) : 0) + Math.min(1, full * 1.6) * clamp(e / 1.6) * rough
  }
  /** Height of the earth over a place, or -Infinity beyond its foot. */
  high(x: number, z: number) { const h = this.berm && this.inside(x, z) ? -Infinity : this.at(x, z); return h > this.ground(x, z) - FOOT * 0.6 ? h : -Infinity }
  /** Walls that hold the earth back, as high as it is, with a lid along them, and a beam that carries what lies over the door. */
  private hold({ r, s, half, y, door }: Cutting) {
    const { H } = this, { stuff, look: K } = H, beam = K.beam ?? K.stone, thick = 0.32, low = (x: number, z: number) => Math.max(this.ground(x, z), door ? -Infinity : y)
    for (const e of [-1, 1]) {
      const line: [number, number][] = [], q = s + e * (half - thick / 2); let foot = Infinity; for (let d = 0; d < OUT * 1.4; d += 0.4) { const [x, z] = flatten(place(r, s + e * half, 0, d)); if (d && this.inside(x, z)) break; const h = Math.max(this.at(x, z), ...[-0.3, 0.3].map((o) => this.at(...flatten(place(r, s + e * half + o, 0, d))))) + 0.1; foot = Math.min(foot, low(x, z) - 0.4); line.push([d, h]); if (h < low(x, z) + 0.3) break } if (line.length < 2) continue
      for (const p of line) p[1] = Math.max(p[1], foot + 0.1); const P = ([d, h]: [number, number], o = 0) => place(r, q + o, h, d), end = line[line.length - 1]; stuff.face([P([end[0], foot], -thick / 2), P([end[0], foot], thick / 2), P(end, thick / 2), P(end, -thick / 2)], [r.nx, 0, r.nz], K.main, T)
      for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]]; for (const o of [-1, 1]) stuff.face([P([a[0], foot], o * thick / 2), P([b[0], foot], o * thick / 2), P(b, o * thick / 2), P(a, o * thick / 2)], [r.dx * o, 0, r.dz * o], K.main, T); stuff.beam(beam, P([a[0], a[1] + 0.05]), P([b[0], b[1] + 0.05]), thick + 0.14, 0.13, [0, 1, 0], T); H.block(r, q - thick / 2, q + thick / 2, foot, (a[1] + b[1]) / 2 + 0.1, a[0], b[0]) }
    }
    if (this.berm || r.f && r.y1 < y + 1) return; const over = Math.max(...[-1, -0.5, 0, 0.5, 1].map((e) => this.at(...flatten(place(r, s + e * half, 0, -0.05))))) + 0.12, b = r.y1 - 0.18; slab(H, beam, r, s - half - 0.12, s + half + 0.12, b, over, -0.35, 0.3, T); H.block(r, s - half, s + half, b, over, -0.35, 0.3); if (door && r === H.main?.r && Math.abs(s - H.main.s) < 0.01) H.board = { d: 0.35, y: (b + over) / 2, wide: half * 2, high: Math.min(0.5, over - b - 0.08), top: true }
  }
  private low = false
  /** Whoever looks into the rooms from above sees them without what lies on them, and the earth round them no higher than walls that are cut. */
  show(above: boolean) { if (this.over) this.over.visible = !above; if (this.low === above) return; this.low = above; const { round: m } = this, k = above ? this.berm ? 0.4 : 0.2 : 1; m.scale.y = k; m.position.y = this.H.l.origin.y * (1 - k); m.updateMatrix(); m.matrixWorldNeedsUpdate = true }
  meshes() { return this.over ? [this.over, this.round] : [this.round] }
  dispose() { for (const m of this.meshes()) { m.removeFromParent(); m.geometry.dispose() } this.mat.dispose() }
}
