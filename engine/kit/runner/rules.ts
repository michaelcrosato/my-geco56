// How somebody runs whom the way carries on: which lane he is in, how high he is, what he meets. All of it in the measures of the way
// itself, metres along it, to the right of its middle and over it, so it knows no world, no body and no picture. The same lines answer the
// player, the proof that a stretch can be passed (fair.ts) and the computer that plays (pilot.ts): what one of them finds holds for all.

/** The feel, for somebody 1.78 m tall. Two numbers: at the first speed and at the last. It is read on every step, so it may be turned while playing. */
export const FEEL = {
  /** Seconds from one lane to the next. */ change: [0.21, 0.155],
  /** Seconds a jump takes, and metres it goes up. */ air: [0.74, 0.62], rise: 1.6,
  /** Seconds down on the ground, and after a crash down out of the air. */ duck: [0.74, 0.6], roll: 0.42,
  /** Shares of his height that he takes up on his feet and down there. */ tall: 0.96, low: 0.42,
  /** m/s with which he comes down when he wants to. */ slam: 23,
  /** Seconds that a press waits for the moment in which it can be done, and that a jump still counts behind an edge. */ early: 0.24, coyote: 0.11,
  /** Half of him: aside, and along the way. */ half: 0.27, deep: 0.22,
  /** Metres he gets up onto something without a jump. */ step: 0.55,
  /** Speed aside where he steers freely, and how quickly he gets to it: m/s, and shares a second. */ aside: [6.2, 8.6], nimble: 11,
}
export const RUN = 0, AIR = 1, DUCK = 2, RAIL = 3, WALL = 4, OUT = 5
/** What can be pressed. */ export const NONE = 0, LEFT = 1, RIGHT = 2, JUMP = 3, DOWN = 4

export type SolidKind = 'low' | 'high' | 'wall' | 'deck' | 'ramp' | 'rail' | 'gap' | 'side' | 'corner'
/** Something on the way, as a box: from s0 to s1 along it, from x0 to x1 aside (to the right above 0), from y0 to y1 over it. A gap is a hole in the ground, a side a wall beside the way that one can run along, a corner has to be turned. */
export interface Solid { kind: SolidKind; s0: number; s1: number; x0: number; x1: number; y0: number; y1: number; /** Of a ramp: throws him up at its end, in shares of a jump. Of a corner: its way, -1 or 1. */ to?: number; /** Taken out of the way: broken, thinned out. */ off?: boolean; /** What it belongs to. */ of?: unknown }

/** What he can do, with the numbers for the speed he has. */
export interface Manner {
  /** Lanes, or 0: he steers freely. Rows, one over the other, for whoever flies; 0: he runs. */ lanes: number; rows: number
  /** Metres from lane to lane, and from row to row; and half the way where he steers freely. */ wide: number; high: number; edge: number
  /** Height of the lowest row. */ floor: number
  jumps: boolean; ducks: boolean
  change: number; /** m/s up, and m/s² on the way up and down again. */ leap: number; up: number; fall: number; duck: number
  tall: number; low: number; aside: number; /** Where he steers freely he goes aside at once at that speed, as a proof has it, for which he is slower. */ quick: boolean
  /** What he is let off with, in metres: before and behind a thing, beside it, over it and under it. Above 0 for a player, below 0 for a proof, which has to do better than that. */ ahead: number; beside: number; over: number; under: number
}
/** Fills in what follows from how far he has got, 0 at the first speed and 1 at the last. */
export function manner(m: Manner, k: number, height: number) {
  const at = ([a, b]: number[]) => a + (b - a) * k, size = height / 1.78, air = at(FEEL.air), rise = FEEL.rise * Math.sqrt(size), up = air * 0.545, down = air - up
  m.change = at(FEEL.change); m.duck = at(FEEL.duck); m.aside = at(FEEL.aside); m.up = 2 * rise / (up * up); m.fall = 2 * rise / (down * down); m.leap = m.up * up; m.tall = height * FEEL.tall; m.low = height * FEEL.low; return m
}
export const newManner = (o: Partial<Manner> = {}): Manner => ({ lanes: 3, rows: 0, wide: 2.1, high: 1.7, edge: 4.5, floor: 1, jumps: true, ducks: true, change: 0.2, leap: 8, up: 20, fall: 28, duck: 0.7, tall: 1.7, low: 0.75, aside: 7, quick: false, ahead: 0.1, beside: 0.06, over: 0.38, under: 0.2, ...o })
/** Metres to the right of the middle of a lane, counted from the left; and height of a row. */
export const laneX = (m: Manner, lane: number) => (lane - (m.lanes - 1) / 2) * m.wide
export const rowY = (m: Manner, row: number) => m.floor + row * m.high

/** Whoever runs, on one step. */
export class Legs {
  x = 0; y = 0; /** Upwards, m/s. */ vy = 0
  /** The lane he is in or goes to, where he comes from, and how far that is done, 0 to 1. */ lane = 0; from = 0; k = 1; /** The same for rows. */ row = 0; below = 0; j = 1
  mode = RUN; /** Seconds in it. */ t = 0; /** Seconds that he stays down. */ low = 0; /** He comes down on purpose. */ slam = false
  /** Seconds since he stood on something. */ off = 0; /** Metres over the way of what is under him. */ floor = 0
  /** A press that waits for its moment, and for how many seconds yet. */ wait = NONE; left = 0
  /** Where he steers to when he does it freely, -1 to 1, and how fast he goes there; and the same up and down. */ steer = 0; u = 0; lift = 0; w = 0
  /** The corner he has turned already. */ turned = -1; /** What he goes along: a rail, a wall. */ on: Solid | null = null
  /** What he has met on this step, and how: 'front', 'side', 'low', 'high', 'fell'. */ met: Solid | null = null; how = ''
  copy(o: Legs) {
    this.x = o.x; this.y = o.y; this.vy = o.vy; this.lane = o.lane; this.from = o.from; this.k = o.k; this.row = o.row; this.below = o.below; this.j = o.j; this.mode = o.mode; this.t = o.t; this.low = o.low; this.slam = o.slam; this.off = o.off; this.floor = o.floor; this.wait = o.wait; this.left = o.left
    this.steer = o.steer; this.u = o.u; this.lift = o.lift; this.w = o.w; this.turned = o.turned; this.on = o.on; this.met = o.met; this.how = o.how; return this
  }
  /** Puts him into a lane, on his feet or into a row. */
  stand(m: Manner, lane: number, y = 0, row = 0) { this.lane = lane; this.x = this.from = m.lanes ? laneX(m, lane) : this.x; this.k = this.j = 1; this.row = row; this.y = m.rows ? this.below = rowY(m, row) : y; this.floor = y; this.vy = this.t = this.low = this.off = this.left = this.u = this.w = 0; this.mode = RUN; this.slam = false; this.wait = NONE; this.on = this.met = null; this.how = ''; return this }
}

/** How high a thing is where he is. */
const topAt = (q: Solid, s: number) => q.kind !== 'ramp' ? q.y1 : q.y0 + (q.y1 - q.y0) * Math.min(1, Math.max(0, (s - q.s0) / (q.s1 - q.s0)))
/** Metres that he gets up onto something without a jump: onto a ramp from beside it as far as to half its height. A proof does not count on that. */
const stepOf = (q: Solid, m: Manner) => q.kind === 'ramp' && m.over >= 0 ? Math.max(FEEL.step, (q.y1 - q.y0) * 0.52) : FEEL.step
const TOPS: Record<SolidKind, boolean> = { deck: true, ramp: true, wall: true, low: false, high: false, rail: false, gap: false, side: false, corner: false }
/** Which of what is near lies under his feet: its height over the way; far below where there is a hole. */
export function floorAt(r: Legs, s: number, near: readonly Solid[], n: number, m: Manner): number {
  let y = 0; for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'gap' && s > q.s0 + m.ahead && s < q.s1 - m.ahead && r.x > q.x0 && r.x < q.x1) y = -50 }
  for (let i = 0; i < n; i++) { const q = near[i]; if (!TOPS[q.kind] || s < q.s0 || s > q.s1 || r.x < q.x0 - 0.12 || r.x > q.x1 + 0.12) continue; const top = topAt(q, s); if (top > y && r.y >= top - stepOf(q, m)) y = top }
  return y
}
/** Is there something over him that keeps him down? */
function roofed(r: Legs, s: number, near: readonly Solid[], n: number, m: Manner) {
  for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'high' && s > q.s0 - FEEL.deep && s < q.s1 + FEEL.deep && r.x + FEEL.half > q.x0 && r.x - FEEL.half < q.x1 && q.y0 < r.y + m.tall) return true } return false
}
/** The wall beside the way that he can take hold of on that side. */
const wallAt = (side: number, s: number, near: readonly Solid[], n: number) => { for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'side' && q.to === side && s > q.s0 && s < q.s1 - 1) return q } return null }

/** One step of somebody who was at `was` and is at s now. act is what was pressed on it, near what lies there. What he meets stands in r.met and r.how. */
export function step(r: Legs, act: number, was: number, s: number, near: readonly Solid[], n: number, m: Manner, dt: number) {
  r.met = null; r.how = ''; r.t += dt; if (r.mode === OUT) return
  if (act === LEFT || act === RIGHT) aside(r, act === LEFT ? -1 : 1, s, near, n, m); else if (act) { r.wait = act; r.left = FEEL.early } else if (r.left > 0) r.left -= dt
  if (m.rows) { flies(r, m, dt); hits(r, was, s, near, n, m); return }
  // ---- aside ----
  if (!m.lanes) { r.u += (r.steer * m.aside - r.u) * (m.quick ? 1 : Math.min(1, FEEL.nimble * dt)); r.x += r.u * dt; if (Math.abs(r.x) > m.edge) { r.x = Math.sign(r.x) * m.edge; r.u = 0 } }
  else if (r.k < 1) { r.k = Math.min(1, r.k + dt / m.change); const to = r.mode === WALL ? r.on!.x0 : laneX(m, r.lane), q = 1 - r.k; r.x = to - (to - r.from) * q * q * (1 + 0.6 * r.k) }
  // ---- what waits ----
  if (r.left > 0) {
    if (r.wait === JUMP && m.jumps && (r.mode === RUN || r.mode === DUCK || r.mode === RAIL || r.mode === WALL || r.off < FEEL.coyote && r.vy <= 0) && !roofed(r, s, near, n, m)) leaves(r, m.leap * (r.mode === WALL ? 0.8 : 1), m)
    else if (r.wait === DOWN && m.ducks && r.mode !== WALL) { if (r.mode === AIR) { if (!r.slam) { r.slam = true; r.vy = Math.min(r.vy, -FEEL.slam) } r.left = 0 } else { r.mode = r.mode === RAIL ? AIR : DUCK; r.on = null; r.t = 0; r.low = m.duck; r.left = 0 } }
    if (r.left <= 0) r.wait = NONE
  }
  // ---- up and down ----
  if (r.mode === RAIL || r.mode === WALL) {
    const q = r.on!; if (s > q.s1 || q.off) { const wall = r.mode === WALL; leaves(r, m.leap * (wall ? 0.75 : 0.5), m) }
    else if (r.mode === RAIL) { r.y = r.floor = q.y1; r.off = 0 } else { r.y += (q.y0 - r.y) * Math.min(1, 14 * dt); r.off = 0 }
  }
  if (r.mode === RUN || r.mode === DUCK) {
    const y = r.floor = floorAt(r, s, near, n, m); if (y < r.y - 0.3) { const up = flung(r, was, s, near, n); r.mode = AIR; r.t = r.off = 0; r.vy = up * m.leap; r.slam = false; r.low = 0; if (up) r.off = 1 } else { r.y = y; r.vy = 0; r.off = 0 }
    if (r.mode === DUCK && (r.low -= dt) <= 0 && !roofed(r, s, near, n, m)) { r.mode = RUN; r.t = 0 }
  } else if (r.mode === AIR) {
    const before = r.y; r.off += dt; r.vy -= (r.vy > 0 ? m.up : m.fall) * dt; if (r.slam) r.vy = Math.min(r.vy, -FEEL.slam); r.y += r.vy * dt; const y = r.floor = floorAt(r, s, near, n, m)
    if (r.vy <= 0) for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'rail' && s > q.s0 && s < q.s1 - 2 && Math.abs(r.x - (q.x0 + q.x1) / 2) < 0.6 && before >= q.y1 - 0.25 && r.y <= q.y1 + 0.02) { r.mode = RAIL; r.on = q; r.t = r.vy = 0; r.y = r.floor = q.y1; r.slam = false; return } }
    if (r.vy <= 0 && r.y <= y) { r.y = y; r.vy = 0; r.mode = r.slam ? DUCK : RUN; r.low = r.slam ? FEEL.roll : 0; r.t = r.off = 0; r.slam = false }
  }
  hits(r, was, s, near, n, m)
}
/** Off the ground, a rail or a wall. */
function leaves(r: Legs, up: number, m: Manner) { if (r.mode === WALL) { r.from = r.x; r.k = m.lanes ? 0 : 1 } r.mode = AIR; r.on = null; r.t = 0; r.vy = up; r.off = 1; r.slam = false; r.low = 0; r.wait = NONE; r.left = 0 }
/** What a ramp throws him up with that ended under him just now. */
function flung(r: Legs, was: number, s: number, near: readonly Solid[], n: number) { for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'ramp' && q.to && was <= q.s1 && s >= q.s1 && r.x > q.x0 - 0.2 && r.x < q.x1 + 0.2) return q.to } return 0 }
/** To the next lane, round a corner, onto a wall beside the way or off it. */
function aside(r: Legs, d: number, s: number, near: readonly Solid[], n: number, m: Manner) {
  for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'corner' && q.to === d && r.turned !== q.s0 && s < q.s1) { r.turned = q.s0; return } }
  if (r.mode === WALL) { if (r.on!.to !== d) leaves(r, m.leap * 0.8, m); return }
  const to = r.lane + d, wall = !m.rows && m.jumps ? !m.lanes ? Math.abs(r.x) > m.edge - 1 && Math.sign(r.x) === d : to < 0 || to >= m.lanes : false
  if (wall) { const q = wallAt(d, s, near, n); if (q) { r.mode = WALL; r.on = q; r.t = r.vy = 0; r.from = r.x; r.k = 0; r.slam = false; r.low = 0; if (!m.lanes) { r.x = q.x0; r.u = 0; r.k = 1 } } return }
  if (!m.lanes || to < 0 || to >= m.lanes) return; r.lane = to; r.from = r.x; r.k = 0
  if (r.mode === RAIL) { r.mode = AIR; r.on = null; r.t = 0; r.vy = m.leap * 0.62; r.off = 1; r.slam = false }
}
/** Who flies goes from row to row as from lane to lane, or as he steers. */
function flies(r: Legs, m: Manner, dt: number) {
  if (r.left > 0) { const d = r.wait === JUMP ? 1 : r.wait === DOWN ? -1 : 0, to = r.row + d; if (d && m.lanes && to >= 0 && to < m.rows) { r.row = to; r.below = r.y; r.j = 0 } r.left = 0; r.wait = NONE }
  if (m.lanes) {
    const ease = (k: number) => 1 - (1 - k) * (1 - k) * (1 + 0.6 * k); if (r.k < 1) { r.k = Math.min(1, r.k + dt / m.change); r.x = r.from + (laneX(m, r.lane) - r.from) * ease(r.k) } if (r.j < 1) { r.j = Math.min(1, r.j + dt / m.change); const y = r.y; r.y = r.below + (rowY(m, r.row) - r.below) * ease(r.j); r.vy = (r.y - y) / dt } else r.vy = 0
  } else {
    const k = m.quick ? 1 : Math.min(1, FEEL.nimble * 0.7 * dt), top = m.floor + (m.rows - 1) * m.high; r.u += (r.steer * m.aside - r.u) * k; r.w += (r.lift * m.aside * 0.8 - r.w) * k; r.x += r.u * dt; r.y += r.w * dt; r.vy = r.w
    if (Math.abs(r.x) > m.edge) { r.x = Math.sign(r.x) * m.edge; r.u = 0 } if (r.y < m.floor || r.y > top) { r.y = Math.min(top, Math.max(m.floor, r.y)); r.w = 0 }
  } r.floor = r.y; r.off = 0
}
/** What he runs into. A thing that he has not been beside before is met with his front. */
function hits(r: Legs, was: number, s: number, near: readonly Solid[], n: number, m: Manner) {
  const down = r.mode === DUCK || r.slam, head = r.y + (m.rows ? m.low * 1.1 : down ? m.low : r.mode === AIR ? m.tall * 0.9 : m.tall), { deep, half } = FEEL
  if (r.mode === AIR && r.y < -0.5) { r.met = holeAt(r, s, near, n); r.how = 'fell'; return }
  for (let i = 0; i < n; i++) {
    const q = near[i]; if (q.off || q.kind === 'gap' || q.kind === 'side' || q.kind === 'rail') continue
    if (q.kind === 'corner') { if (s > q.s0 && r.turned !== q.s0 && was <= q.s1 && s >= q.s1) { r.met = q; r.how = 'front'; return } continue }
    if (s < q.s0 - deep + m.ahead - (q.kind === 'ramp' && m.over < 0 ? 1.4 : 0) || s > q.s1 + deep - m.ahead || r.x + half - m.beside <= q.x0 || r.x - half + m.beside >= q.x1) continue
    // Into the lane of a ramp a proof goes well before its foot, or not at all: there one step too late is against its flank.
    if (q.kind === 'ramp' && m.over < 0 && m.lanes && r.k < 1 && (r.from < q.x0 || r.from > q.x1)) { r.met = q; r.how = 'side'; return }
    // Whoever is quick gets over something that hangs, too; a proof does not count on it.
    const top = topAt(q, s); if (r.y >= top - (q.kind === 'low' ? m.over : TOPS[q.kind] ? stepOf(q, m) : m.over < 0 ? -0.5 : 0.05) || head <= q.y0 + m.under) continue
    r.met = q; r.how = q.kind === 'low' ? 'low' : q.kind === 'high' ? 'high' : was < q.s0 - deep + m.ahead ? 'front' : 'side'; if (r.how === 'front' || r.how === 'side') return
  }
}
const holeAt = (r: Legs, s: number, near: readonly Solid[], n: number) => { for (let i = 0; i < n; i++) { const q = near[i]; if (q.kind === 'gap' && s > q.s0 - 1 && s < q.s1 + 2 && r.x > q.x0 - 0.5 && r.x < q.x1 + 0.5) return q } return null }

/** What lies along the way, in the order in which one comes to it, and what of it is near a place. */
export class Field {
  readonly all: Solid[] = []; /** The longest of them: so far back one has to look. */ private long = 1; private first = 0
  /** Those near the place asked for last, and how many: the list is used again and again. */ readonly near: Solid[] = []; n = 0
  add(q: Solid) { let i = this.all.length; while (i && this.all[i - 1].s0 > q.s0) i--; this.all.splice(i, 0, q); this.long = Math.max(this.long, q.s1 - q.s0); return q }
  remove(q: Solid) { const i = this.all.indexOf(q); if (i >= 0) this.all.splice(i, 1) }
  /** Lets go of what lies behind. */ forget(s: number) { const { all } = this; let k = 0; for (let i = 0; i < all.length; i++) if (all[i].s1 >= s) all[k++] = all[i]; all.length = k; this.first = 0 }
  /** What lies between two places. */
  look(from: number, to: number): number {
    const { all, near, long } = this; let i = Math.min(this.first, all.length); while (i > 0 && all[i - 1].s0 >= from - long) i--; while (i < all.length && all[i].s0 < from - long) i++; this.first = i; let n = 0
    for (; i < all.length && all[i].s0 <= to; i++) if (all[i].s1 >= from && !all[i].off) near[n++] = all[i]; return this.n = n
  }
}
