// From tiptoe to a sprint: which legs and which arms go with a speed, and how they are laid over a body. Phase 0 is the left foot coming
// down in every row. How many steps a second he takes is the business of the rules (stepsAt in drive.ts); here every clip is bent in time so
// that its feet come down and leave when the row says, each leg by itself, and its steps are made as long as they have to be, the way he
// really goes. So a foot that is down stands still on level ground by the pose alone, for a crowd in the distance too; limbs.ts holds it on
// everything else.
import { Vector3 } from 'three'
import type { Table } from './clips'
import { LAME } from './drive'
import { about, B, bear, norm, roll, swing, PARTS, Pose, reach, sample, sampleHip, swivel, type Build } from './pose'

export interface Gait {
  /** m/s at which it stands for itself, for somebody 1.78 m tall; between two rows both mix, except where a row begins. */ at: number
  legs: string | readonly [string, string]; /** Trunk, arms and head, if they are not those of the legs. */ arms?: string
  /** Share of the round each foot is down. 0: as it was recorded. */ stand: number
  /** Metres the heels are lifted. */ heel?: number
  /** Share of the recorded rise and fall of the hips: quick steps are flat ones. */ bob?: number
  /** Radians that he leans ahead on the whole, from hips to neck. Left out: as recorded. */ lean?: number; /** Share of the recorded swaying of his trunk from side to side. */ sway?: number; /** Radians that his upper arms are nearer to him than recorded. */ close?: number
  /** Radians that his shoulders go round against his hips on each step, beyond what was recorded. */ twist?: number; /** Heights of his hips by which they are lower than recorded: he goes on bent knees. */ low?: number
  /** Share of what his thigh is lifted beyond 40 degrees. */ knee?: number
  /** Not mixed with the row before: he changes over at the first speed and back at the second. */ change?: readonly [number, number]
}
export const GAITS: readonly Gait[] = [
  { at: 0.45, legs: 'walk_cautious', arms: 'walk_balance', stand: 0.55, heel: 0.08, lean: 0.14, sway: 0.2, close: 0.95 }, { at: 0.95, legs: 'walk_relaxed', stand: 0.57, lean: 0.07, twist: 0.05 }, { at: 1.4, legs: 'walk', stand: 0.55, lean: 0.1, twist: 0.08 }, { at: 2, legs: 'walk', arms: 'walk_happy', stand: 0.52, lean: 0.1, twist: 0.12 },
  { at: 3, legs: 'rifle_run', arms: 'run_woman', stand: 0.38, lean: 0.12, knee: 0.3, change: [2.22, 2.06] /* half a push is a walk, also down a hill */ }, { at: 5.5, legs: ['run', 'run_woman'], arms: 'run', stand: 0.26, bob: 0.65, lean: 0.28, sway: 0.45, close: 0.2, knee: 0.6 }, { at: 8.25, legs: 'sprint', stand: 0.2, bob: 0.75, lean: 0.45, close: 0.1, knee: 0.85 },
]

/** Whoever is hurt walks more and more like this, and holds his side when he runs. */
const LIMP = 'walk_hurt'
/** Rows for other ways of going, by the move that he is in. */
export const WAYS: Record<string, readonly Gait[]> = {
  go: GAITS, crouch: [{ at: 1.1, legs: 'stalk', stand: 0.55, low: 0.17, lean: 0.62 }], push: [{ at: 0.6, legs: 'push', stand: 0.68 }], pull: [{ at: 0.6, legs: 'walk', stand: 0.64, bob: 0.5, lean: 0 }], drag: [{ at: 0.9, legs: 'crouch_walk', stand: 0.6 }],
}

/** What the feet of a clip do, in shares of the round and heights of the hips: when the left and the right come down and leave, where they come down and leave (metres ahead of him), how high the balls of the feet hang over the floor meanwhile, how high the hips are on the whole; and how fast left and right foot go ahead of him just before they come down and just after they have left. */
interface Feet { marks: readonly [number, number, number, number]; /** Left and right. */ on: Two; off: Two; stand: number; high: number; hip: number; come: Two; leave: Two }
type Two = readonly [number, number]
const known = new WeakMap<Table, Map<string, Feet>>(), wrap = (x: number) => x - Math.floor(x), clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
/** Read once from each clip for each kind of body: a foot is down while the marks of the clip say so, or as long as its ball is near its lowest and goes backwards. */
function feetOf(T: Table, body: Build): Feet {
  let all = known.get(T); if (!all) known.set(T, all = new Map()); let f = all.get(body.kind); if (f) return f; const p = new Pose(body), n = Math.max(2, T.frames - 1), hip = body.size.hip, y = [new Float32Array(n), new Float32Array(n)], z = [new Float32Array(n), new Float32Array(n)], marks = [0, 0, 0, 0], on = [0, 0], off = [0, 0], come = [0, 0], leave = [0, 0]; let stand = 0, high = 0, level = 0
  for (let i = 0; i < n; i++) { sample(T, i / n, 1, p.q, PARTS.legs, true); norm(p.q, PARTS.legs); sampleHip(T, i / n, body.unit, p.hip, true); level += p.hip.y / n; p.stand(PARTS.legs); for (const s of [0, 1]) { const o = (s ? B.toeR : B.toeL) * 3; y[s][i] = p.P[o + 1]; z[s][i] = p.P[o + 2] } }
  for (const s of [0, 1]) {
    const Y = y[s], Z = z[s], low = Math.min(...Y), stands = (i: number) => Y[i % n] < low + 0.035 * hip && Z[(i + 1) % n] < Z[(i + n - 1) % n]; let from = 0, long = 0
    for (let a = 0; a < n; a++) if (stands(a) && !stands(a + n - 1)) { let k = 0; while (k < n && stands(a + k)) k++; if (k > long) { from = a; long = k } }
    if (T.feet) { from = Math.round(T.feet[s * 2] * n); long = Math.round(wrap(T.feet[s * 2 + 1] - T.feet[s * 2]) * n) } long = Math.max(2, long)
    marks[s * 2] = from / n; marks[s * 2 + 1] = wrap((from + long) / n); on[s] = Z[from % n] / hip; off[s] = Z[(from + long) % n] / hip; stand += long / n / 2; come[s] = (Z[(from + 1) % n] - Z[(from + n - 1) % n]) * n / 2 / hip; leave[s] = (Z[(from + long + 1) % n] - Z[(from + long + n - 1) % n]) * n / 2 / hip; for (let k = 0; k < long; k++) high += Y[(from + k) % n] / long / 2
  }
  all.set(body.kind, f = { marks: marks as unknown as Feet['marks'], on: on as unknown as Two, off: off as unknown as Two, come: come as unknown as Two, leave: leave as unknown as Two, stand, high: (high - body.toe) / hip, hip: level / hip }); return f
}

/** Radians that somebody leans ahead in a clip on the whole. */
const leans = new WeakMap<Table, Map<string, number>>()
function leanOf(T: Table, body: Build): number {
  let all = leans.get(T); if (!all) leans.set(T, all = new Map()); let a = all.get(body.kind); if (a !== undefined) return a; const p = new Pose(body), n = Math.max(2, T.frames - 1), up = [0, 1, 2, 3, B.neck], o = B.neck * 3; a = 0
  for (let i = 0; i < n; i++) { sample(T, i / n, 1, p.q, up, true); norm(p.q, up); p.stand(up); a += Math.atan2(p.P[o + 2] - p.P[2], p.P[o + 1] - p.P[1]) / n } all.set(body.kind, a); return a
}

const at = new Float64Array(5), to = new Float64Array(5), rise = new Float64Array(5)
/** Where a clip is, for hips, trunk and arms, when the feet of the row are at this phase: its own moments of coming down and leaving meet theirs, and between them its time bends without a kink. back: it runs backwards, and a foot comes down where it left. */
function moment(f: Feet, stand: number, phase: number, back: boolean, lame: number): number {
  const m = f.marks, lOn = back ? 1 - m[1] : m[0], lOff = back ? 1 - m[0] : m[1], rOn = back ? 1 - m[3] : m[2], rOff = back ? 1 - m[2] : m[3], walks = stand > 0.5
  at[0] = 0; at[1] = walks ? stand - 0.5 : stand + lame; at[2] = 0.5 + lame; at[3] = walks ? stand + lame : stand + 0.5; at[4] = 1; to[0] = 0; to[1] = wrap((walks ? rOff : lOff) - lOn); to[2] = wrap(rOn - lOn); to[3] = wrap((walks ? lOff : rOff) - lOn); to[4] = 1
  // A recording of another kind (one that hops, say, or leaps where he only sneaks) is bent by its two footfalls alone: nobody goes through a leap in the blink that both his feet are up.
  for (let i = 0; i < 4; i++) if (to[i + 1] - to[i] < 0.02 || stand > 0.4 && f.stand < 0.3) { at[1] = 0.25; at[3] = 0.75; to[1] = to[2] / 2; to[3] = (1 + to[2]) / 2; break }
  for (let i = 0; i < 4; i++) { const a = (i + 3) % 4, h = at[i + 1] - at[i], g = at[a + 1] - at[a], d = (to[i + 1] - to[i]) / h, e = (to[a + 1] - to[a]) / g; rise[i] = 3 * (h + g) / ((2 * h + g) / e + (h + 2 * g) / d) } rise[4] = rise[0]
  let i = 0; while (i < 3 && phase >= at[i + 1]) i++; const h = at[i + 1] - at[i], u = (phase - at[i]) / h, v = 1 - u, x = lOn + v * v * (1 + 2 * u) * to[i] + u * u * (3 - 2 * u) * to[i + 1] + h * u * v * (v * rise[i] - u * rise[i + 1]); return wrap(back ? 1 - x : x)
}
/** How fast the clip goes for a leg when its foot comes down and when it leaves, in rounds of the clip a round. */
const slope = new Float64Array(2)
/** Where it is for one leg: that comes down and leaves with the foot of the row, whatever the other one did in the recording. So no foot leaps, even if a walk that hurries has to have both feet down for a moment. t: how far this foot is in its round. */
function own(f: Feet, side: number, stand: number, t: number, back: boolean): number {
  const a = f.marks[side * 2], b = f.marks[side * 2 + 1], long = wrap(b - a), air = 1 - stand, d = long / stand, e = (1 - long) / air, down = t < stand, h = down ? stand : air, u = (down ? t : t - stand) / h, v = 1 - u, i = down ? 0 : 1
  slope[0] = 3 / ((1 + stand) / e + (1 + air) / d); slope[1] = 3 / ((1 + air) / d + (1 + stand) / e)
  const x = (back ? 1 - b : a) + v * v * (1 + 2 * u) * (down ? 0 : long) + u * u * (3 - 2 * u) * (down ? long : 1) + h * u * v * (v * slope[i] - u * slope[1 - i]); return wrap(back ? 1 - x : x)
}
const ramp = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x) }

/** Who has short legs waddles: radians that he leans over the foot he stands on, when he goes slowly and at a run. */
const WADDLE = [0.1, 0.03]
/** Share of the round each foot is down in a row. Nobody hovers, though his own recording may. */
const stood = (r: { row: Gait; legs: readonly Step[] }) => r.row.stand || Math.max(0.16, r.legs[0].f.stand)
/** How far the hips turn under the chest towards the way he goes, in radians. Beyond that the steps go aside. */
const TWIST = 0.87
/** In this share of the round a foot takes up the speed of the ground. */
const SOON = 0.12
/** What the rows make of a speed: metres ahead of him. */
interface Going { stand: number; /** Share of a round that the good leg of somebody hurt stands longer, and the bad one shorter. */ lame: number; heel: number; /** Share of a high knee that is left. */ knee: number; /** A round. */ long: number; stretch: number; /** Where each foot comes down and leaves by the recording. */ on: [number, number]; off: [number, number]; /** How far the hips leave the recorded height. */ lift: number; /** Radians that he leans to his left. */ over: number; /** Metres that his hips are lower. */ low: number; turn: number; way: number; /** How fast each foot goes ahead of him just before it comes down, and just after it has left, metres a round. */ come: [number, number]; leave: [number, number] }
/** A clip of steps, and what its feet do on this body. */
interface Step { T: Table; f: Feet }
/** The rows of somebody who has a walk, a run or a sprint of his own, by his game or his model: each stands for all of its kind, with its own arms, and as long on each foot as it was recorded. */
export function rowsFor(has: (clip: string) => boolean): readonly Gait[] {
  if (!has('walk') && !has('run') && !has('sprint')) return GAITS; const runs = GAITS.findIndex((r) => r.change), last = GAITS.length - 1, one = (clip: string, rows: readonly Gait[], at: number): readonly Gait[] => has(clip) ? [{ at, legs: clip, stand: 0, change: rows[0].change }] : rows
  return [...one('walk', GAITS.slice(0, runs), 1.4), ...one('run', GAITS.slice(runs, last), 5.5), ...one('sprint', GAITS.slice(last), 8.25)]
}
/** Who stops leans back against his own speed: radians ahead that are left of his lean, what is left of a high knee, how far his hips are lower and behind, in heights of them, and what a foot in the air loses of its height. */
const BRAKE = { lean: -0.17, knee: 0.1, low: 0.01, back: 0.045, heel: 0.35 }
/** The legs of one body. */
export class Legs {
  /** The first of the rows that mix with one another, twice, and one more when he goes backwards. A change of this is a leap. */ gait = 0
  /** How hurt he is, 0..1. */ hurt = 0; /** How hard he brakes to stand, 0..1. */ brake = 0; /** So many times the steps that his speed asks for on level ground: stairs make him take more. */ quick = 1; /** Metres that he lifts his feet higher than that: out of water and mud, off hot coals. */ raise = 0
  private readonly rows: { row: Gait; legs: Step[]; arms: Step[] }[] = []; private readonly limp?: Step; private readonly under = new Float32Array(4); private readonly go: Going = { stand: 0, lame: 0, heel: 0, knee: 1, long: 0, stretch: 1, on: [0, 0], off: [0, 0], lift: 0, over: 0, low: 0, turn: 0, way: 0, come: [0, 0], leave: [0, 0] }; /** The hips at the moment of each leg. */ private readonly hung = [0, 1].map(() => ({ q: new Float32Array(4), hip: new Vector3() })); private readonly falls: { stand: number; lame: number; ahead: [number, number] } = { stand: 0, lame: 0, ahead: [0, 0] }
  /** 1 for a toy, 0 for whoever has the legs of somebody grown. */ private readonly short: number
  constructor(readonly body: Build, get: (clip: string) => Table | null, rows = GAITS) {
    this.short = ramp((0.5 - body.size.footL / body.size.shoulder) / 0.14)
    const steps = (names: string | readonly string[]) => [names].flat().map(get).filter((T) => !!T).map((T): Step => ({ T: T!, f: feetOf(T!, body) }))
    if (rows === GAITS) this.limp = steps(LIMP)[0]
    for (const row of rows) { const legs = steps(row.legs), arms = row.arms ? steps(row.arms) : []; if (legs.length) this.rows.push({ row, legs, arms: arms.length ? arms : legs }) }
  }
  get any() { return this.rows.length > 0 }
  /**
   * Lays going over a pose: the turns of all bones, and where the hips are. v: m/s. like: the speed whose rows he shows, which is that of a run while he gathers
   * speed for one; airs: the speed of which trunk and arms still have the look. pace: steps a second. way: radians from ahead to where he goes, to his left. upper: trunk, arms and head as well. True when this does not follow from the last time: he changed from walking to running, or turned about under his chest.
   */
  lay(p: Pose, v: number, like: number, pace: number, phase: number, way: number, upper = true, airs = like): boolean {
    const { rows, body, go } = this, size = body.size.hip / 0.932, s = like / Math.sqrt(size), was = this.gait; let first = was >> 1
    for (let i = first + 1; i < rows.length; i++) { const c = rows[i].row.change; if (c && s > c[0]) first = i } for (let c; (c = rows[first].row.change) && s < c[1];) { first--; while (first > 0 && !rows[first].row.change) first-- }
    // Aside he goes with his face in front, also when that is a little behind him; who turned back to back at just a quarter would do so to and fro.
    const back = Math.abs(way) > (was & 1 ? 1.83 : 2); if (back) way -= Math.sign(way) * Math.PI; this.gait = first * 2 + +back
    let i = first; while (i + 1 < rows.length && !rows[i + 1].row.change && rows[i + 1].row.at < s) i++; const a = rows[i], b = rows[i + 1] && !rows[i + 1].row.change ? rows[i + 1] : a, m = a === b ? 0 : clamp((s - a.row.at) / (b.row.at - a.row.at), 0, 1), mix = (x: number, y: number) => x + (y - x) * m
    const S = airs / Math.sqrt(size); i = first; while (i + 1 < rows.length && !rows[i + 1].row.change && rows[i + 1].row.at < S) i++; const from = rows[i], to = rows[i + 1] && !rows[i + 1].row.change ? rows[i + 1] : from, much = from === to ? 0 : clamp((S - from.row.at) / (to.row.at - from.row.at), 0, 1)
    const { hip } = body.size, { quick } = this, bob = mix(a.row.bob ?? 1, b.row.bob ?? 1) / Math.max(1, quick / 1.3) ** 2, ahead = Math.max(0.2, Math.cos(back ? way + Math.PI : way)); go.knee = mix(a.row.knee ?? 1, b.row.knee ?? 1); go.low = mix(a.row.low ?? 0, b.row.low ?? 0) * hip; const { brake } = this; go.knee += (BRAKE.knee - go.knee) * brake; let far = 0, high = 0, n = 0, u = 0, level = 0; const { on, off, come, leave } = go; for (let k = 0; k < 2; k++) on[k] = off[k] = come[k] = leave[k] = 0; go.heel = ((from.row.heel ?? 0) * (1 - much) + (to.row.heel ?? 0) * much) * size; go.turn = clamp(way, -TWIST, TWIST); go.way = way; go.long = v * 2 / Math.max(0.2, pace)
    // A foot stays down for as long as the leg can follow: aside that is not so far. Who takes far more steps than his speed asks for, as up a flight of stairs, leaves it there for more of the round.
    const usual = mix(stood(a), stood(b))
    go.stand = Math.min(Math.max(usual, Math.min(0.42, usual * quick / 1.5)), (1.2 - 0.5 * Math.abs(Math.sin(way - go.turn))) * body.size.footL / Math.max(0.01, go.long))
    // Braking holds his last foot on the ground longer. The arm swing still has
    // the full stride, even if there is almost no time between the two contacts.
    const swingStand = go.stand
    go.stand += (Math.max(go.stand, Math.min(0.48, 1.1 * body.size.footL / Math.max(0.01, go.long))) - go.stand) * brake
    const walks = !a.row.change && !rows[first].row.change, limps = this.limp && !back ? this.hurt : 0, lame = go.lame = limps * LAME[walks ? 0 : 1]
    for (let k = 0; k < 2; k++) { const r = k ? b : a, w = k ? m : 1 - m, sound = walks ? 1 - limps : 1, of = r.legs.length; if (w < 1e-3) continue; for (let i = sound < 1 ? -1 : 0; i < of; i++) { const { T, f } = i < 0 ? this.limp! : r.legs[i], x = moment(f, go.stand, phase, back, lame), g = w * (i < 0 ? limps : sound / of), calm = this.calm(r.row); for (let c = 0; c < calm; c++) { sample(T, wrap(x + c / 4), g / calm, p.q, HIPS, !n && !c); sampleHip(T, wrap(x + c / 4), g / calm * body.unit, p.hip, !n && !c) } far += (f.on[0] + f.on[1] - f.off[0] - f.off[1]) / 2 / f.stand * g; high += f.high * g; level += f.hip * g
      // Backwards a foot comes down where it left, and the other way round.
      const c = back ? f.leave : f.come, l = back ? f.come : f.leave, h = back ? -g : g; for (let k = 0; k < 2; k++) { const y = own(f, k, go.stand + (k ? -lame : lame), wrap(phase + k * (0.5 - lame)), back), o = this.hung[k]; sample(T, y, g, p.q, LEG[k], !n); sample(T, y, g, o.q, HIPS, !n); sampleHip(T, y, g * body.unit, o.hip, !n); on[k] += (back ? f.off[k] : f.on[k]) * g; off[k] += (back ? f.on[k] : f.off[k]) * g; come[k] += c[k] * slope[0] * h; leave[k] += l[k] * slope[1] * h } n++
    } }
    norm(p.q, PARTS.legs); for (const o of this.hung) { norm(o.q, HIPS); o.hip.y -= high * hip } p.hip.y -= high * hip; go.lift = ((level - high) * hip - p.hip.y) * (1 - bob); go.stretch = clamp(go.long / Math.max(0.05, far * hip), 0.1, 1.6); if (back) go.long *= -1; for (let k = 0; k < 2; k++) { const m = hip * go.stretch; on[k] *= m; off[k] *= m; come[k] *= m; leave[k] *= m }
    // Over the left foot in the middle of its stance, over the right one half a round later.
    const over = this.short * (WADDLE[0] + (WADDLE[1] - WADDLE[0]) * ramp((s - 2) / 6)) * Math.cos(2 * Math.PI * (phase - go.stand / 2)) * (1 - brake) * (back ? 0.5 : 1); go.over = over
    let lean = 0, sway = 0, close = 0, twist = 0; if (upper) { for (let k = 0; k < 2; k++) { const r = k ? to : from, w = k ? much : 1 - much, sound = 1 - (walks ? limps : 0.7 * limps), of = r.arms.length; if (w < 1e-3) continue; sway += w * (r.row.sway ?? 1); close += w * (r.row.close ?? 0); twist += w * (r.row.twist ?? 0); for (let i = sound < 1 ? -1 : 0; i < of; i++) { const { T, f } = i < 0 ? this.limp! : r.arms[i], x = moment(f, swingStand, phase, back, lame), g = w * (i < 0 ? 1 - sound : sound / of); if (i >= 0 && r.row.lean !== undefined) lean += g * (r.row.lean * ahead * (1 - brake) + BRAKE.lean * brake - leanOf(T, body)); const calm = this.calm(r.row); for (let c = 0; c < calm; c++) { sample(T, wrap(x + c / 4), g / calm, p.q, UPPER, !u && !c); sample(T, wrap(x + c / 4), g / calm, this.under, HIPS, !u && !c) } u++ } } norm(p.q, UPPER); norm(this.under, HIPS) }
    for (let k = 0; k < 2; k++) this.falls.ahead[k] = (on[k] + off[k] + go.long * (go.stand + (k ? -lame : lame))) / (back ? -2 : 2); this.falls.stand = go.stand; this.falls.lame = lame; p.gait = this.falls
    this.step(p, phase); if (upper) { bear(p, this.under, lean, sway * (1 - 0.7 * this.short) /* half of him is head, and waddles by itself */, twist * Math.cos(2 * Math.PI * phase) * (1 - brake) * (1 - limps) * Math.cos(way), -over); if (close) { roll(p.q, B.armL, 0, -close); roll(p.q, B.armR, 0, close) } } return was !== this.gait
  }
  /** Who sneaks on short legs takes many steps, and would nod with each of them as if it were a big one: a quarter of a round on he is where the nod turns, and between the two he keeps still. */
  private calm(row: Gait) { return row.low && this.short > 0.5 ? 2 : 1 }
  /** Turns the hips and takes the feet along the way he goes: as far as he goes, and still while they are down. */
  private step(p: Pose, phase: number) {
    const { q, G, P } = p, { turn, way, heel, knee, stand: both, lame, long, stretch, on, off, lift, over, low, come, leave } = this.go, { toe, size } = this.body, leg = size.footL
    const bad = Math.sin(Math.PI * clamp(wrap(phase + 0.5 - lame) / (both - lame), 0, 1)), up = lift + heel * 0.9 - 0.45 * lame * bad * bad * size.hip /* he gives way on the bad leg */, fx = Math.sin(turn), fz = Math.cos(turn), gx = Math.sin(way), gz = Math.cos(way); let sink = 0
    // Each leg hangs on the hips of its own moment in the recording: only there its foot stands still aside too. From there it is hung on those of this moment.
    swivel(q, p.hip, turn); if (over) { about(q, 2, -over); p.hip.x += over * p.hip.y } const X = q[0], Y = q[1], Z = q[2], W = q[3], back = this.brake * BRAKE.back * size.hip, x = p.hip.x - back * fx, y = p.hip.y + up - low - this.brake * BRAKE.low * size.hip, z = p.hip.z - back * fz; for (let k = 0; k < 2; k++) { const o = this.hung[k]; swivel(o.q, o.hip, turn); q[0] = o.q[0]; q[1] = o.q[1]; q[2] = o.q[2]; q[3] = o.q[3]; p.hip.copy(o.hip); p.stand(WHOLE[k]) }
    G[0] = q[0] = X; G[1] = q[1] = Y; G[2] = q[2] = Z; G[3] = q[3] = W; P[0] = p.hip.x = x; P[1] = p.hip.y = y; P[2] = p.hip.z = z; for (let k = 0; k < 6; k++) { const A = (k < 3 ? B.thighL : B.thighR) * 3 + k % 3; moved[k] = -P[A] } p.hang(B.thighL); p.hang(B.thighR); for (let k = 0; k < 6; k++) moved[k] += P[(k < 3 ? B.thighL : B.thighR) * 3 + k % 3]
    for (let k = 0; k < 2; k++) {
      // A foot that is down goes back as fast as he goes ahead. What that lacks to the recorded step, half where it comes down and half where it leaves, is made up in the air.
      const thigh = k ? B.thighR : B.thighL, foot = thigh + 2, F = foot * 3, T = (thigh + 3) * 3, A = thigh * 3, stand = both + (k ? -lame : lame), soft = 0.2 * stand, t = wrap(phase + k * (0.5 - lame)), short = (long * stand - on[k] + off[k]) / 2, along = P[T] * fx + P[T + 2] * fz; let g = on[k] + short - long * t
      // It leaves as fast as the ground went, and is that fast again before it comes down: so nothing jerks when it takes hold or lets go.
      if (t >= stand) { const u = Math.min(1, (t - stand) / SOON), v = Math.min(1, (1 - t) / SOON); g = along * stretch + short * (2 * ramp((t - stand) / (1 - stand)) - 1) - (long + leave[k]) * SOON * u * (1 - u) * (1 - u) + (long + come[k]) * SOON * v * (1 - v) * (1 - v) }
      const down = t < stand ? ramp((stand - t) / 0.05 + 0.4) * ramp(t / 0.04 + 0.4) : Math.max(ramp((stand - t) / 0.05 + 0.4), ramp((t - 1) / 0.04 + 0.4)); let bx = P[T] - along * fx + g * gx, bz = P[T + 2] - along * fz + g * gz, ax = P[F] - P[T], ay = P[F + 1] - P[T + 1], az = P[F + 2] - P[T + 2], by = P[T + 1]; by = by < toe ? toe : by + (toe - by) * down; if (t > stand) by -= Math.max(this.brake * BRAKE.heel, low > 0 ? 0.3 : 0) * (by - toe) /* who brakes puts the next foot down, he does not kick his heels; nor does he who sneaks, so near over the ground */; if (this.raise && t > stand) by += this.raise * Math.sin(Math.PI * (t - stand) / (1 - stand))
      if (heel) { // up on the balls of his feet: the foot turns about them
        // A foot already pointing down needs no more lift. Its horizontal direction can
        // reverse there, which otherwise snaps the ankle back the other way in mid-stride.
        const flat = Math.sqrt(ax * ax + az * az) || 1e-6, length = Math.sqrt(flat * flat + ay * ay)
        const a = Math.asin(clamp(heel / length, -0.9, 0.9)) * ramp((flat / length - 0.14) / 0.59), C = Math.cos(a), S = Math.sin(a), h = ay * C + flat * S, l = (flat * C - ay * S) / flat; tip(G, foot, -az / flat, ax / flat, a); ax *= l; az *= l; ay = h
      }
      // A leg that runs out behind him lifts its heel, and then, before a knee is locked, the hips give way.
      let ux = P[A] - bx, uy = P[A + 1] - by, uz = P[A + 2] - bz; const far = Math.sqrt(ux * ux + uy * uy + uz * uz), sole = Math.sqrt(ax * ax + ay * ay + az * az); ux /= far; uy /= far; uz /= far
      const now = (ax * ux + ay * uy + az * uz) / sole, need = (sole * sole + far * far - 0.96 * leg * leg) / (2 * sole * far)
      if (g < 0) { const e = need - now, c = Math.min(now + (e + Math.sqrt(e * e + 0.004)) / 2, 0.98, Math.cos(Math.max(0, Math.acos(clamp(now, -1, 1)) - 0.9))), vx = ax - ux * now * sole, vy = ay - uy * now * sole, vz = az - uz * now * sole, v = Math.sqrt(1 - c * c) / (Math.sqrt(vx * vx + vy * vy + vz * vz) || 1), nx = (ux * c + vx * v) * sole, ny = (uy * c + vy * v) * sole, nz = (uz * c + vz * v) * sole; swing(G, foot, ax, ay, az, nx, ny, nz); ax = nx; ay = ny; az = nz }
      // A knee that comes too high goes down with the foot under it, which stays clear of the ground.
      if (knee < 1 && t > stand) {
        const y = P[A + 1] - by - ay, z = (bx + ax - P[A]) * fx + (bz + az - P[A + 2]) * fz, d = Math.sqrt(y * y + z * z), l = leg / 2, a = Math.atan2(z, y) + Math.acos(Math.min(1, d / leg)), x = a - 0.7, b = a - (1 - knee) * (x + Math.sqrt(x * x + 0.02)) / 2, w = ramp((t - stand) / 0.12) * ramp((1 - t) / 0.12), back = w * l * (Math.sin(a) - Math.sin(b)); by = Math.max(by - w * l * (Math.cos(b) - Math.cos(a)), Math.min(by, toe + 0.05 * size.hip)); bx -= back * fx; bz -= back * fz
      }
      const o = k * 6; want[o] = bx + ax; want[o + 1] = by + ay; want[o + 2] = bz + az; want[o + 3] = ax; want[o + 4] = ay; want[o + 5] = az
      /* Backwards it is the foot that has left which reaches far ahead. */ const r = long < 0 ? wrap(stand - t) : t, dx = want[o] - P[A], dy = P[A + 1] - want[o + 1], dz = want[o + 2] - P[A + 2], over = dy - Math.sqrt(Math.max(0.05 * leg * leg, 0.965 * leg * leg - dx * dx - dz * dz)); sink = Math.max(sink, (over + Math.sqrt(over * over + 2e-4)) / 2 * (r < stand ? ramp(r / soft + 0.5) : Math.max(ramp((r - 1) / soft + 0.5), ramp(1 - (r - stand) / 0.08))))
    }
    // The toe hinge waits for the final ground contact after the join and the leg solve.
    p.hip.y -= sink; for (let i = 1; i < P.length; i += 3) P[i] -= sink
    for (let k = 0; k < 2; k++) { const thigh = k ? B.thighR : B.thighL, M = (thigh + 1) * 3, F = M + 3, T = F + 3, o = k * 6; for (let i = 0; i < 3; i++) { P[M + i] += moved[k * 3 + i]; P[F + i] += moved[k * 3 + i] } reach(p, thigh, want[o], want[o + 1], want[o + 2], fx, 0, fz); P[T] = P[F] - want[o + 3]; P[T + 1] = P[F + 1] - want[o + 4]; P[T + 2] = P[F + 2] - want[o + 5] } p.settle(PARTS.legs)
  }
}
const want = new Float64Array(12), /** How far each leg is moved from the hips of its moment to those of this one. */ moved = new Float64Array(6)
const HIPS = [0], LEG = [[14, 15, 16, 17], [18, 19, 20, 21]], WHOLE = LEG.map((l) => [0, ...l]), UPPER = [...PARTS.trunk, ...PARTS.head, ...PARTS.armL, ...PARTS.armR]
/** Turns a bone by an angle about a level axis. */
function tip(G: Float32Array, i: number, x: number, z: number, a: number) { const o = i * 4, s = Math.sin(a / 2), w = Math.cos(a / 2), ax = x * s, az = z * s, bx = G[o], by = G[o + 1], bz = G[o + 2], bw = G[o + 3]; G[o] = w * bx + ax * bw - az * by; G[o + 1] = w * by - ax * bz + az * bx; G[o + 2] = w * bz + ax * by + az * bw; G[o + 3] = w * bw - ax * bx - az * bz }
