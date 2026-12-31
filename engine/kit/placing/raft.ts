// Rafts: decks that were set down on water side by side. All that touch each other are one raft, which rides the long waves as one stiff piece,
// gently and with a little lean, and takes along whatever stands on it. Where everything lies in still water (thing.pos) is what is kept and
// what the rules of setting down go by; this works out, on every step and on every machine alike, how the water has it just now.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp } from '../../core/math'
import type { PlacedThing } from '../placing'
import { AFLOAT, covers, touches, type Kind } from './where'

/** How far apart two decks may lie and still be one raft; how much of the slope of the water it goes along with, and how far it leans at most. */
const JOINS = 0.35, LEANS = 0.5, MOST = 0.075
/** Places at which a raft feels the water, at most. */ const FEELS = 16
interface Raft { decks: PlacedThing[]; load: PlacedThing[]; /** Its middle, in still water. */ x: number; y: number; z: number; /** How far it is lifted, how it leans to x and z, and how fast both change. */ up: number; v: number; nx: number; nz: number; vx: number; vz: number; /** How quickly it follows: a large one slowly. */ quick: number; q: Quaternion }
const _v = new Vector3(), _n = new Vector3(), UP = new Vector3(0, 1, 0), _yaw = new Quaternion()

export class Rafts {
  private all: Raft[] = []; /** How many things there were when it last looked, and the newest of them. */ private many = 0; private last?: PlacedThing
  constructor(private readonly g: Game, private readonly things: readonly PlacedThing[], private readonly kind: (x: PlacedThing) => Kind) {}
  /** Height of the water at a place if it lay still. */
  still(x: number, z: number): number { return this.g.water.at(x, z)?.still(x, z) ?? this.g.water.height(x, z) }
  /** How much higher than in still water a raft has what stands there, or so near to it. */
  lift(x: number, z: number, more = 0.02): number | undefined { const r = this.all.find((r) => r.decks.some((d) => covers(this.kind(d), d, x, z, more))); return r && r.up - r.nx * (x - r.x) - r.nz * (z - r.z) }
  /** Finds out anew what belongs together, when something was set down or taken away. */
  private sorts() {
    const { g, things } = this, last = things.at(-1); if (things.length === this.many && last === this.last) return; this.many = things.length; this.last = last; const was = this.all, left = things.filter((x) => { const { x: X, z: Z } = x.pos, y = this.kind(x).floats ? this.still(X, Z) : -Infinity; return y > -1e3 && (g.terrainHeight?.(X, Z) ?? -Infinity) < y - 0.1 }); this.all = []
    while (left.length) {
      const decks = [left.shift()!]; for (let i = 0; i < decks.length; i++) for (const d of [...left]) if (touches(this.kind(d), d, this.kind(decks[i]), decks[i], JOINS)) { decks.push(d); left.splice(left.indexOf(d), 1) }
      const n = decks.length, x = decks.reduce((s, d) => s + d.pos.x, 0) / n, y = decks.reduce((s, d) => s + d.pos.y, 0) / n, z = decks.reduce((s, d) => s + d.pos.z, 0) / n, old = was.find((r) => r.decks.some((d) => decks.includes(d))), far = Math.max(1, ...decks.map((d) => Math.sqrt((d.pos.x - x) ** 2 + (d.pos.z - z) ** 2)))
      // One more plank does not make it start: it goes on from how it lay.
      this.all.push({ decks, load: things.filter((t) => !decks.includes(t) && !this.kind(t).floats && decks.some((d) => covers(this.kind(d), d, t.pos.x, t.pos.z, 0.02))), x, y, z, up: old ? old.up - old.nx * (x - old.x) - old.nz * (z - old.z) : this.g.water.height(x, z) - y, v: old?.v ?? 0, nx: old?.nx ?? 0, nz: old?.nz ?? 0, vx: 0, vz: 0, quick: clamp(5 / Math.sqrt(far), 1.4, 4), q: new Quaternion() })
      for (const t of [...decks, ...this.all.at(-1)!.load]) t.e.body?._loosen(); for (const t of decks) t.e.addTag(AFLOAT)
    }
  }
  tick(dt: number) {
    this.sorts(); const { water } = this.g; for (const r of this.all) {
      const step = Math.max(1, Math.ceil(r.decks.length / FEELS)); let n = 0, h = 0, hx = 0, hz = 0, xx = 0, zz = 0, xz = 0
      for (let i = 0; i < r.decks.length; i += step) for (const s of r.decks.length < 4 ? CORNERS : MIDDLE) { const d = r.decks[i], x = d.pos.x + s[0], z = d.pos.z + s[1], y = water.height(x, z) - d.pos.y, a = x - r.x, b = z - r.z; if (y > 1e3 || y < -1e3) continue; n++; h += y; hx += y * a; hz += y * b; xx += a * a; zz += b * b; xz += a * b }
      if (!n) continue; h /= n; const det = xx * zz - xz * xz, sx = det > 1e-6 ? (hx * zz - hz * xz) / det : 0, sz = det > 1e-6 ? (hz * xx - hx * xz) / det : 0, k = r.quick
      r.v += ((h - r.up) * k * k - r.v * 1.5 * k) * dt; r.up += r.v * dt; if (Math.abs(h - r.up) > 3) { r.up = h; r.v = 0 }
      r.vx += ((clamp(-sx * LEANS, -MOST, MOST) - r.nx) * k * k - r.vx * 1.5 * k) * dt; r.vz += ((clamp(-sz * LEANS, -MOST, MOST) - r.nz) * k * k - r.vz * 1.5 * k) * dt; r.nx += r.vx * dt; r.nz += r.vz * dt
      r.q.setFromUnitVectors(UP, _n.set(r.nx, 1, r.nz).normalize()); for (const l of [r.decks, r.load]) for (const t of l) this.sets(r, t)
    }
  }
  private sets(r: Raft, t: PlacedThing) {
    const { e } = t; _v.set(t.pos.x - r.x, t.pos.y - r.y, t.pos.z - r.z).applyQuaternion(r.q); e.pos.set(r.x + _v.x, r.y + r.up + _v.y, r.z + _v.z); e.quat.copy(r.q).multiply(_yaw.setFromAxisAngle(UP, t.yaw)); e._yaw = null
    if (t.lamp && t.shines) t.lamp.pos.copy(_v.copy(t.shines).applyQuaternion(e.quat).add(e.pos))
  }
}
const MIDDLE = [[0, 0]] as const, CORNERS = [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const
