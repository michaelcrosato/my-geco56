// Where a land ends. Feet and wheels are stopped by unseen walls, mostly where the land itself has stopped them already. In the open sky a plane would break on such a wall, on nothing: so whoever flies goes on over what
// lies beyond, and over a land of kilometres, whose far islands are real, so do boats, swimmers and gliders. Far out there a wind gets up that turns them round, the stronger the farther out they are, and a line says so.
import type { Entity } from '../core/entity'
import { clamp, smooth } from '../core/math'
import type { Game } from '../game'
import { GROUPS } from '../physics/physics'
import type { Player } from '../input/input'
import { t } from '../ui/lines'
import type { Land, XZ } from './land'

/** So many metres beyond the border the walls stand, by how a land ends. */
const WALLS = { mountains: 13, cliffs: 3, forest: 7, water: 12, none: 2 }
/** Metres from the middle at which the wind rises over a small land, whose far hills end at 1080 (horizon.ts), and how much farther out it lets nobody pass. */ const HILLS = 800, SPREAD = 200
/** The same for a land of kilometres: the share of what lies beyond its border that is free to fly over, the most of it in metres, and the way in which the wind grows. */ const SHARE = 0.4, MOST = 1200, WIDE = 300
/** Metres per second with which the wind takes those along who have no wings of their own. */ const GALE = 15
/** So many steps from one look at whom the walls let pass to the next. */ const EVERY = 4
type Who = Entity & { mover?: { grounded: boolean; over: boolean; blown: { x: number; z: number } }; swimming?: boolean }

export class Rim {
  /** Metres beyond the border at which the wind gets up, and over how many more it grows. */ readonly from: number; readonly wide: number
  private out: Who[] = []; private walls: XZ[] = []
  constructor(readonly g: Game, private land: Land, /** Height of the ground, roughly. */ private height: (x: number, z: number) => number) {
    const { t } = land, vast = t.wide, { half } = t; this.from = vast ? clamp((t.reach - half) * SHARE, 0, MOST) : Math.max(150, HILLS - half); this.wide = vast ? WIDE : SPREAD; this.fence(half, vast)
  }
  /** Nobody gets farther from the middle than this, towards any side. */
  get far() { return this.land.t.half + this.from + this.wide }
  private fence(half: number, vast: boolean) {
    const { g, land, walls: p } = this, R = g.physics.R, want = WALLS[land.o.edge], n = vast ? Math.ceil(half * 0.11) : 72, tall = vast ? 300 : 45
    for (let i = 0; i < n; i++) { const a = i / n * 6.283185, c = Math.cos(a), s = Math.sin(a); let lo = half * 0.5, hi = half * 1.42; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (land.out(c * m, s * m) > want) hi = m; else lo = m } const d = Math.min(lo, (half - 0.6) / Math.max(Math.abs(c), Math.abs(s))); p.push({ x: c * d, z: s * d }) }
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), y = this.height((a.x + b.x) / 2, (a.z + b.z) / 2), c = g.physics.addWorld(R.ColliderDesc.cuboid(l / 2 + 0.3, tall, 0.5).setTranslation((a.x + b.x) / 2 + dz / l * 0.5, y + 20, (a.z + b.z) / 2 - dx / l * 0.5).setRotation({ x: 0, y: Math.sin(-Math.atan2(dz, dx) / 2), z: 0, w: Math.cos(-Math.atan2(dz, dx) / 2) })); c.setCollisionGroups(GROUPS.fence); c.setFriction(0) }
  }
  /** How far outside the walls a place lies, below 0 inside. */
  private past(x: number, z: number): number { const { walls: p } = this, n = p.length, i = Math.floor((Math.atan2(z, x) / 6.283185 + 1) * n) % n, a = p[i], b = p[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z; return ((x - a.x) * dz - (z - a.z) * dx) / Math.sqrt(dx * dx + dz * dz) }
  /** 0 where everybody goes where they like, up to 1 where the wind lets nobody go on. */
  pull(x: number, z: number): number { return Math.max(Math.abs(x), Math.abs(z)) < this.land.t.half * 0.8 + this.from ? 0 : smooth(this.from, this.from + this.wide, this.land.out(x, z)) }
  /** Height of the ground where nothing solid lies: the hills beyond a small land. Elsewhere nothing. */
  hills(x: number, z: number): number { const { t } = this.land, d = Math.max(Math.abs(x), Math.abs(z)); return t.wide || d < t.half ? -Infinity : d < t.reach ? t.height(x, z) : this.land.full(x, z) }
  /** Who may pass the walls: whoever flies or floats over a land of kilometres, and everybody who has got beyond them somehow and wants to come back. And the wind that carries them home. */
  tick() {
    const { g, land, out } = this, { half, wide: vast } = land.t, all = g.entities as Who[]
    if (g.clock.tick % EVERY === 0) { out.length = 0; for (const e of all) { const m = e.mover; if (!m) continue; const { x, y, z } = e.pos; if (Math.max(Math.abs(x), Math.abs(z)) < half * 0.6 || e.parent) { m.over = false; continue } const past = this.past(x, z); m.over = past > (m.over ? -1.5 : 0.5) || vast && past > -40 && (!!e.swimming || !m.grounded && y > land.t.height(x, z) + 10); if (m.over) out.push(e) } }
    for (const e of out) { const { x, z } = e.pos, k = this.pull(x, z); if (!k || !e.alive || e.parent) continue; const l = Math.sqrt(x * x + z * z); e.mover!.blown.x -= x / l * k * GALE; e.mover!.blown.z -= z / l * k * GALE }
  }
  /** Tells whoever plays here why they are turned round. */
  tell(players: Player[]) { for (const p of players) { const e = p.local && !p.bot ? p.entity : null; if (!e?.alive) continue; const { x, z } = e.place; if (this.pull(x, z) > 0.02) p.hud?.warning(t`The wind is turning you back` /* to whoever flies or sails too far out, beyond the end of the land */) } }
}
