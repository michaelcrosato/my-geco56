// A place seen from above: walls that would hide the floor behind them are cut low, storeys overhead vanish, and rooms nobody plays in step back.
// One more plan (light.ts) tells the shaders how high everything may stand and how bright it is. Nothing of this touches the rules.
import { Color, type Vector3 } from 'three'
import { clamp } from '../../core/math'
import { LV } from './wgsl'
import { SOLID, VOID, type Lattice } from './lattice'
import type { Level } from './level'
import type { Corner } from './vault'
import { STUMP } from './ribs'

/** Metres that are left of a cut wall. */
const LOW = 0.5
/** Brightness of rooms nobody is in, of 255. */
const QUIET = 92
export class Cutaway {
  readonly fill = new Color(); private now: Uint8Array; private from: Uint8Array; private to: Uint8Array; private t = 1; private key = ''; private storey = 0; private yaw = 99; private pitch = 0
  private readonly nx: number; private readonly ny: number; private readonly k: number; private readonly x0: number; private readonly z0: number; readonly high: number
  /** By storey: room of every square, -1 in walls, -2 outside. */ private plans: Int16Array[] = []; private tall: Uint8Array[] = []
  constructor(readonly l: Level, /** Which of the plans on the card is its own. */ readonly nth: number) {
    const { light, shell, posts, bulk, origin } = l, L = light, n = L.nx * L.ny; this.nx = L.nx; this.ny = L.ny; this.k = L.k; this.x0 = shell.lattices[0].xs[0]; this.z0 = shell.lattices[0].zs[0]; this.high = shell.skin.tall + 1
    shell.lattices.forEach((P: Lattice, f) => {
      const plan = new Int16Array(n).fill(-2), tall = new Uint8Array(n); this.plans.push(plan); this.tall.push(tall)
      for (let j = 0; j < P.M; j++) for (let i = 0; i < P.N; i++) { const q = j * P.N + i, kind = P.kind[q]; if (kind === VOID) continue; const v = kind === SOLID ? -1 : Math.max(0, P.room[q]); for (let z = Math.round((P.zs[j] - this.z0) * this.k); z < Math.round((P.zs[j + 1] - this.z0) * this.k); z++) for (let x = Math.round((P.xs[i] - this.x0) * this.k); x < Math.round((P.xs[i + 1] - this.x0) * this.k); x++) plan[z * this.nx + x] = v }
      for (const t of l.vaults?.corners ?? []) if (t.floor === f) this.corner(t, 0, (i, far) => { if (far > 0) plan[i] = -1 })
      for (const p of posts) if (p.floor === f) this.each(p.x, p.z, p.r + 0.28, p.r + 0.28, 0, (i) => { if (tall[i] !== 3) tall[i] = 2 })
      // Half pillars at a wall go with the wall, and so does everything at its foot.
      for (const p of posts) if (p.floor === f) { const at = (dx: number, dz: number) => plan[Math.floor((p.z + dz - this.z0) * this.k) * this.nx + Math.floor((p.x + dx - this.x0) * this.k)], m = p.r + 0.3; if ([at(m, 0), at(-m, 0), at(0, m), at(0, -m)].includes(-1)) this.each(p.x, p.z, p.r + 0.28, p.r + 0.28, 0, (i) => { tall[i] = 3 }) }
      for (const p of shell.studs) if (p.floor === f) this.each(p.x, p.z, p.hx + 0.06, p.hz + 0.06, 0, (i) => { tall[i] = 3 })
      for (const p of l.hung) if (p.floor === f) this.each(p.x, p.z, 0.42, 0.42, 0, (i) => { if (!tall[i]) tall[i] = 4 })
      const y = origin.y + f * shell.rise; for (const t of bulk) if (t.h > (l.vaults ? 0.45 : 1.25) && Math.abs(t.y - y) < 0.5) this.each(t.x, t.z, t.w / 2 + 0.08, t.d / 2 + 0.08, t.yaw, (i) => { if (!tall[i] || tall[i] === 4) tall[i] = 1 })
    })
    this.now = new Uint8Array(n * 4); this.from = new Uint8Array(n * 2).fill(255); this.to = new Uint8Array(n * 2).fill(255)
  }
  private each(x: number, z: number, hx: number, hz: number, yaw: number, fn: (i: number) => void) {
    const { k, nx, ny, x0, z0 } = this, c = Math.cos(yaw), s = Math.sin(yaw), ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c)
    for (let j = Math.max(0, Math.floor((z - ez - z0) * k)); j <= Math.min(ny - 1, Math.floor((z + ez - z0) * k)); j++) for (let i = Math.max(0, Math.floor((x - ex - x0) * k)); i <= Math.min(nx - 1, Math.floor((x + ex - x0) * k)); i++) { const px = x0 + (i + 0.5) / k - x, pz = z0 + (j + 0.5) / k - z; if (Math.abs(px * c - pz * s) <= hx + 0.5 / k && Math.abs(px * s + pz * c) <= hz + 0.5 / k) fn(j * nx + i) }
  }
  /** Squares of the corner round a bend, and of the walls behind it so many metres deep: how far each lies behind the round wall, and how much on the side of (dx, dz). */
  private corner(t: Corner, deep: number, fn: (i: number, far: number, side: number) => void, dx = 0, dz = 0) {
    const { k, nx, x0, z0 } = this, r = t.r + deep, sx = t.a[0] + t.b[0], sz = t.a[1] + t.b[1]
    this.each(t.x + sx * r / 2, t.z + sz * r / 2, r / 2, r / 2, 0, (i) => { const x = x0 + (i % nx + 0.5) / k - t.x, z = z0 + (Math.floor(i / nx) + 0.5) / k - t.z; if (x * sx > 0 && z * sz > 0) fn(i, Math.hypot(x, z) - t.r, x * dx + z * dz) })
  }
  /** Works out anew what stands in the way when the view turns or somebody goes into another room. */
  frame(dt: number, on: boolean, yaw: number, pitch: number, who: Vector3[], fresh: boolean) {
    const U = LV; if (!on) { U.cut.value.x = 0; this.key = ''; return }
    const l = this.l, rooms = new Set<number>(); let storey = who.length ? 0 : l.shell.lattices.length - 1; for (const p of who) { const c = l.under(p); if (!c) continue; storey = Math.max(storey, c.floor); if (c.room) rooms.add(c.room.main.id) }
    // A doorway belongs to neither room: keep what was shown.
    if (who.length && !rooms.size && this.key) for (const r of this.key.split('|')[1].split(',')) if (r) rooms.add(+r)
    const key = `${storey}|${[...rooms].sort().join()}`; if (key !== this.key || Math.abs(Math.sin((yaw - this.yaw) / 2)) > 0.05 || Math.abs(pitch - this.pitch) > 0.12) { const first = fresh || !this.key || storey !== this.storey; this.key = key; this.yaw = yaw; this.pitch = pitch; this.storey = storey; this.plan(rooms, first) }
    if (this.t < 1) this.t = Math.min(1, this.t + dt * 3.2); const k = this.t * this.t * (3 - 2 * this.t)
    U.cut.value.set(l.front ? 2 : 1, k, l.origin.y + storey * l.shell.rise, this.high); U.cutTop.value.set(this.fill.r, this.fill.g, this.fill.b, storey < l.shell.lattices.length - 1 ? l.shell.rise - 0.02 : 1e6)
  }
  private plan(rooms: Set<number>, first: boolean) {
    const { nx, ny, k, from, to, l } = this, plan = this.plans[this.storey], tall = this.tall[this.storey], n = nx * ny, all = !rooms.size, R = l.rooms, live = (r: number) => all || rooms.has(R[r]?.main.id ?? -1)
    // Keep what is on the screen as the start of the change.
    const m = this.t * this.t * (3 - 2 * this.t); for (let i = 0; i < n; i++) { from[i * 2] = first ? 255 : from[i * 2] + (to[i * 2] - from[i * 2]) * m; from[i * 2 + 1] = first ? 255 : from[i * 2 + 1] + (to[i * 2 + 1] - from[i * 2 + 1]) * m }
    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw), slope = Math.tan(clamp(this.pitch, 0.35, 1.45)), reach = Math.min(9, (l.shell.skin.tall - LOW) / slope + 0.4), wall = Math.min(3, l.shell.skin.thick * 1.6 + 0.4), H = 255 / this.high, low = Math.round(LOW * H), stump = Math.round(STUMP * H), hung = Math.round(1.3 * H), cut = new Uint8Array(n).fill(255), stay = new Uint8Array(n)
    const ahead = (i: number, j: number, s: number, far: number) => { for (let d = 0.5; d <= far * k; d += 0.9) { const x = Math.round(i + dx * d * s), z = Math.round(j + dz * d * s); if (x < 0 || z < 0 || x >= nx || z >= ny) return -2; const v = plan[z * nx + x]; if (v >= 0) return v } return -2 }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i; if (plan[q] !== -1) continue; const f = ahead(i, j, 1, reach); if (f < 0) continue
      // The back wall of the room one plays in stays, whatever lies behind it.
      if (!live(f)) { const b = ahead(i, j, -1, wall); if (b >= 0 && live(b)) { stay[q] = 1; continue } }
      cut[q] = low
    }
    // Of a bend its wall alone stands, as far as one sees the face of that, and not the whole corner behind it like a block. Half pillars at it go with whatever is cut a metre from them.
    for (const t of l.vaults?.corners ?? []) if (t.floor === this.storey) this.corner(t, l.shell.skin.thick, (q, far, side) => {
      if (plan[q] !== -1 || (side > 0 && far < Math.max(1.6, l.shell.skin.thick))) return; const b = ahead(q % nx, Math.floor(q / nx), -1, wall); if (b < 0 || b === t.room || !live(b)) cut[q] = low
    }, dx, dz)
    // The corners nearest to the camera go with the wall between them: beside them is no floor, only that wall.
    const posts: number[] = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i; if (plan[q] !== -1 || cut[q] === low) continue; let floor = false, by = false, d = 1
      for (; d <= wall * k; d += 0.9) { const x = Math.round(i - dx * d), z = Math.round(j - dz * d); if (x < 0 || z < 0 || x >= nx || z >= ny || plan[z * nx + x] === -2) break } if (d > wall * k) continue
      for (const s of [1, -1]) for (let d = 1; d <= wall * k && !floor; d += 0.9) { const x = Math.round(i + dz * d * s), z = Math.round(j - dx * d * s); if (x < 0 || z < 0 || x >= nx || z >= ny) break; const v = plan[z * nx + x]; if (v >= 0) floor = true; else if (v === -1 && cut[z * nx + x] === low) by = true }
      if (by && !floor) posts.push(q)
    } for (const q of posts) cut[q] = low
    // A house with a face of its own has boards or stones at every corner: they go with either wall.
    if (l.front) { const far = Math.ceil((l.shell.skin.thick + 0.1) * k), corners: number[] = []; for (let j = far; j < ny - far; j++) for (let i = far; i < nx - far; i++) { const q = j * nx + i; if (plan[q] !== -1 || cut[q] === low) continue; let floor = false, by = false; for (const s of [1, -1, nx, -nx]) for (let d = 1; d <= far && !floor; d++) { const v = q + s * d; if (plan[v] >= 0) floor = true; else if (plan[v] === -1 && cut[v] === low) by = true } if (by && !floor) corners.push(q) } for (const q of corners) cut[q] = low }
    // Where two rooms lie close to each other the wall of the further one is cut right behind the back wall of the nearer one: that takes nothing of this one along.
    const src = cut.slice(); for (let q = 0; q < n; q++) if (cut[q] === low) for (let d = 1; d <= 1.1 * k; d += 0.9) if (stay[(Math.round(Math.floor(q / nx) - dz * d)) * nx + Math.round(q % nx - dx * d)]) { src[q] = 255; break }
    // A little beyond the wall itself: mouldings, frames, lamps and pictures go with it. Furniture stays whole.
    const K = l.skin, w = Math.max(1, Math.ceil((K.panels || K.pieces || l.style.rock ? 0.62 : l.vaults ? 0.46 /* the wall leans in, with all that hangs on it */ : Math.max(K.door.frame?.out ?? 0, ...K.moldings.flatMap((m) => m.pts.map((p) => p[0]))) + 0.14) * k)), wide = grow(grow(src, nx, ny, w, 1), nx, ny, w, nx); for (let q = 0; q < n; q++) { wide[q] = Math.min(wide[q], cut[q]); if (tall[q] === 2) wide[q] = Math.min(wide[q], stump) }
    const thin = Math.max(1, Math.round((K.panels || K.pieces ? 0.35 : 0.15) * k)), face = grow(grow(src, nx, ny, thin, 1), nx, ny, thin, nx), near = grow(grow(src, nx, ny, Math.round(0.95 * k), 1), nx, ny, Math.round(0.95 * k), nx); for (let q = 0; q < n; q++) if (tall[q] === 3 && near[q] < 255) wide[q] = low; else if (tall[q] === 4 && near[q] < 255) wide[q] = Math.min(wide[q], hung); else if (tall[q] === 1 && face[q] === 255) wide[q] = 255
    // The picture's exposure rises when much of it is dark; the room one is in must not glare for that.
    let open = 0, still = 0; for (let q = 0; q < n; q++) if (plan[q] >= 0) { open++; if (!live(plan[q])) still++ } const full = 255 * (1 - 0.22 * still / Math.max(1, open))
    const dim = new Uint8Array(n); for (let q = 0; q < n; q++) dim[q] = plan[q] >= 0 ? live(plan[q]) ? full : QUIET : 0; const v = Math.round(0.7 * k), lit = grow(grow(dim, nx, ny, v, 1, true), nx, ny, v, nx, true)
    for (let q = 0; q < n; q++) { to[q * 2] = wide[q]; to[q * 2 + 1] = plan[q] >= 0 ? dim[q] : lit[q] || QUIET }
    const D = this.now; for (let q = 0; q < n; q++) { D[q * 4] = first ? to[q * 2] : from[q * 2]; D[q * 4 + 1] = first ? to[q * 2 + 1] : from[q * 2 + 1]; D[q * 4 + 2] = to[q * 2]; D[q * 4 + 3] = to[q * 2 + 1] } this.t = first ? 1 : 0; l.light.cut(D, this.nth)
  }
}
/** Spreads the lowest (or highest) value by some squares along rows (step 1) or columns. */
function grow(a: Uint8Array, nx: number, ny: number, r: number, step: number, most = false): Uint8Array {
  const out = new Uint8Array(a.length), rows = step === 1 ? ny : nx, len = step === 1 ? nx : ny, along = step === 1 ? nx : 1
  for (let j = 0; j < rows; j++) for (let i = 0; i < len; i++) { let v = most ? 0 : 255; for (let d = Math.max(0, i - r); d <= Math.min(len - 1, i + r); d++) { const x = a[j * along + d * step]; if (most ? x > v : x < v) v = x } out[j * along + i * step] = v }
  return out
}
