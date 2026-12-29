// What the kit lays out by itself where a game brings no pieces: short phrases of two to six seconds, each one idea, easy ones first. They are written like
// the pieces of a game (stretch.ts); b is a second in metres at the first speed. Whether somebody gets through is not decided here: every phrase goes
// through the proof (fair.ts), so they may be bold.
import type { RunnerLane, RunnerPiece } from './stretch'

/** What there can be in a style: words of what the phrases need. */
export type Need = 'low' | 'high' | 'wall' | 'gap' | 'deck' | 'rail' | 'side' | 'comes' | 'rolls' | 'ramp' | 'lanes'
export interface Phrase { /** How hard the run has to be, 0 to 1, for it to come, and from where on it does not any more. */ hard?: [from: number, to: number]; weight?: number; needs?: readonly Need[]; build(p: RunnerPiece, b: number): void }

/** Seconds from one thing to the next, at the first speed: closer together the harder the run is. */
const apart = (p: RunnerPiece) => p.harder(1.3, 0.86)
/** A lane beside this one. */
const beside = (p: RunnerPiece, l: number) => { const h = p.lanes >> 1, a = [l - 1, l + 1].filter((x) => x >= -h && x < p.lanes - h); return a.length ? p.pick(a) : l }

/** The lane that stays open: mostly another one than he is in, so that he has something to do. */ const open = (p: RunnerPiece) => (p.chance(0.8) ? p.lane(p.came.lane) : p.came.lane) as number
/** On one's feet, in lanes. */
const FEET: Record<string, Phrase> = {
  breath: { weight: 0.9, build(p, b) { const l = p.lane() as number, m = beside(p, l); p.coins(0.3 * b, l, { over: 1.3 * b }); p.coins(2.2 * b, m, { over: 1.3 * b }) } },
  hurdle: { hard: [0, 0.6], needs: ['low'], build(p, b) { p.low(1.2 * b); p.coins(0.45 * b, p.lane(), { over: 1.5 * b }) } },
  beam: { hard: [0, 0.7], needs: ['high'], build(p, b) { p.high(1.2 * b); p.coins(0.5 * b, p.lane(), { over: 1.6 * b }) } },
  door: { hard: [0, 0.6], needs: ['wall', 'lanes'], build(p, b) { const l = open(p); p.wall(1.3 * b, p.but(l)); p.coins(0.5 * b, l, { over: 1.8 * b }) } },
  one: { hard: [0, 0.5], weight: 1.4, needs: ['wall', 'lanes'], build(p, b) { const l = p.came.lane, d = apart(p); p.wall(0.9 * b, l); p.wall((0.9 + d) * b, p.lane(l)); p.coins(0.4 * b, undefined, { over: (0.9 + d) * b }) } },
  row: { weight: 1.6, needs: ['low', 'high', 'wall', 'lanes'], build(p, b) { const all = p.but(), what = all.map(() => p.pick(['low', 'high', 'wall'] as const)); if (!what.some((w) => w !== 'wall')) what[0] = 'low'; all.forEach((l, i) => p[what[i]](1.3 * b, l)); p.coins(0.5 * b, undefined, { over: 1.7 * b }) } },
  rows: { hard: [0.25, 1], weight: 1.8, needs: ['low', 'high', 'wall', 'lanes'], build(p, b) { const d = apart(p) + 0.25; for (let k = 0; k < 3; k++) { const l = p.lane(); p.wall((0.9 + d * k) * b, p.but(l, p.lane(l))); if (p.chance(0.6)) p[p.chance(0.5) ? 'low' : 'high']((0.9 + d * k) * b, l) } p.coins(0.4 * b, undefined, { over: (0.9 + d * 2) * b }) } },
  hurdles: { hard: [0.08, 1], needs: ['low'], build(p, b) { const d = apart(p); for (let k = 0; k < 3; k++) p.low((0.9 + d * k) * b); p.coins(0.3 * b, p.lane(), { over: (1.1 + d * 2) * b }) } },
  overunder: { hard: [0.12, 1], weight: 1.3, needs: ['low', 'high'], build(p, b) { const d = apart(p), up = p.chance(0.5); for (let k = 0; k < 3; k++) p[(k % 2 === 0) === up ? 'low' : 'high']((0.9 + d * k) * b); p.coins(0.3 * b, undefined, { over: (1.1 + d * 2) * b }) } },
  slalom: { hard: [0.05, 1], weight: 1.5, needs: ['wall', 'lanes'], build(p, b) { const d = apart(p) * 0.85; let l = open(p); for (let k = 0; k < 4; k++) { p.wall((0.9 + d * k) * b, p.but(l)); l = beside(p, l) } p.coins(0.3 * b, undefined, { over: (1.2 + d * 3) * b }) } },
  blocks: { hard: [0, 1], weight: 1.5, needs: ['deck', 'lanes'], build(p, b) { const l = open(p), m = beside(p, l); p.deck(0.8 * b, p.but(l), { long: 1.3 * b }); p.deck(3 * b, p.but(m), { long: 1.2 * b }); p.coins(0.5 * b, l, { over: 1.5 * b }); p.coins(2.9 * b, m, { over: 1.4 * b }) } },
  upstairs: { hard: [0.05, 1], weight: 1.7, needs: ['deck', 'ramp', 'lanes'], build(p, b) { const l = p.lane() as number, m = beside(p, l); p.deck(1.1 * b, l, { long: 1.9 * b, ramp: true }); p.deck(1.9 * b, m, { long: 2.4 * b }); p.wall(1.6 * b, p.but(l, m)); p.coins(0.7 * b, l, { over: 1.5 * b }); p.coins(2.4 * b, m, { over: 1.7 * b }) } },
  train: { hard: [0.3, 1], weight: 1.4, needs: ['deck', 'ramp', 'lanes'], build(p, b) { const l = p.lane() as number; p.deck(1 * b, l, { long: 1.8 * b, ramp: true }); p.deck(3.35 * b, l, { long: 1.8 * b }); p.deck(1.2 * b, p.but(l), { long: 1.5 * b }); p.low(3.9 * b, p.but(l)); p.coins(0.6 * b, l, { over: 4.4 * b }) } },
  gap: { hard: [0, 0.7], needs: ['gap'], build(p, b) { p.gap(1.2 * b, p.harder(0.32, 0.42) * b); p.coins(0.6 * b, p.lane(), { over: 1.6 * b }) } },
  gaps: { hard: [0.2, 1], weight: 1.2, needs: ['gap'], build(p, b) { const d = apart(p) + 0.2; for (let k = 0; k < 3; k++) p.gap((0.9 + d * k) * b, p.range(0.3, 0.42) * b); p.coins(0.4 * b, undefined, { over: (1.2 + d * 2) * b }) } },
  plank: { hard: [0.05, 1], needs: ['gap', 'lanes'], build(p, b) { const l = open(p); p.gap(1 * b, 1.5 * b, p.but(l)); p.coins(0.5 * b, l, { over: 2.2 * b }) } },
  rails: { hard: [0.1, 1], weight: 1.4, needs: ['gap', 'rail'], build(p, b) { const l = p.lane() as number, m = p.lanes > 1 ? beside(p, l) : l; p.gap(1.1 * b, 2.6 * b); p.rail(0.9 * b, l, { long: 1.9 * b }); if (m !== l) { p.rail(2 * b, m, { long: 2 * b }); p.coins(0.8 * b, l, { over: 1.2 * b }); p.coins(2.3 * b, m, { over: 1.5 * b }) } else { p.rail(2.4 * b, l, { long: 1.4 * b }); p.coins(0.8 * b, l, { over: 2.9 * b }) } } },
  wallrun: { hard: [0.1, 1], weight: 1.4, needs: ['gap', 'side'], build(p, b) { const side = p.pick(['left', 'right'] as const), l = (side === 'left' ? -1 : 1) * (p.lanes >> 1); p.gap(1.2 * b, 1.7 * b); p.side(0.75 * b, side, { long: 2.3 * b }); p.coins(0.2 * b, l, { over: 0.8 * b }); p.coins(1.2 * b, undefined, { over: 1.5 * b }) } },
  roller: { hard: [0.05, 1], needs: ['rolls'], build(p, b) { p.roller(1.4 * b); if (p.hard > 0.3) p.roller((1.4 + apart(p)) * b); p.coins(0.6 * b, undefined, { over: 1.8 * b }) } },
  oncoming: { hard: [0.1, 1], weight: 1.3, needs: ['comes', 'lanes'], build(p, b) { const l = p.came.lane; p.mover(1.7 * b, l); if (p.hard > 0.35) p.mover((1.8 + apart(p)) * b, p.lane(l)); p.coins(0.8 * b, undefined, { over: 2.2 * b }) } },
  squeeze: { hard: [0.15, 1], weight: 1.2, needs: ['low', 'high', 'wall', 'lanes'], build(p, b) { const l = open(p), d = apart(p); p.wall(1 * b, p.but(l), { long: d * 0.8 * b }); p[p.chance(0.5) ? 'low' : 'high']((1.2 + d * 0.3) * b, l); p.coins(0.5 * b, l, { over: (1.1 + d) * b }) } },
}

/** Where one steers to any place. */
const FREE: Record<string, Phrase> = {
  breath: { weight: 0.9, build(p, b) { const x = p.lane() as number; p.coins(0.3 * b, x * 0.6, { over: 1.2 * b }); p.coins(2 * b, -x * 0.5, { over: 1.2 * b }) } },
  gates: { weight: 1.5, needs: ['wall'], build(p, b) { const d = p.harder(1.5, 1.15), e = p.edge; let x = p.range(-0.5, 0.5) * e; for (let k = 0; k < 4; k++) { const at = (0.9 + d * k) * b, half = p.harder(2.1, 1.6); wallTo(p, at, -e - 0.5, x - half); wallTo(p, at, x + half, e + 0.5); x = clampTo(x + p.pick([-1, 1]) * p.range(0.3, 0.62) * e, e - 2) } p.coins(0.4 * b, undefined, { over: (0.9 + d * 3) * b }) } },
  field: { weight: 1.8, needs: ['wall'], build(p, b) { const n = Math.round(p.harder(5, 11)), e = p.edge, d = p.harder(0.62, 0.42); let was = 0; for (let k = 0; k < n; k++) { let x = p.range(-1, 1) * e; if (Math.abs(x - was) < 2.2) x = x > 0 ? x - 3 : x + 3; p.wall((0.8 + d * k) * b, x, { wide: p.range(1.3, 2.5) }); was = x } p.coins(0.4 * b, undefined, { over: (0.6 + d * n) * b }) } },
  log: { hard: [0, 0.8], needs: ['low'], build(p, b) { p.low(1.2 * b); p.coins(0.5 * b, undefined, { over: 1.5 * b }) } },
  branch: { hard: [0.05, 1], needs: ['high'], build(p, b) { p.high(1.2 * b); p.coins(0.5 * b, undefined, { over: 1.5 * b }) } },
  kicker: { weight: 1.6, needs: ['ramp'], build(p, b) { const x = p.range(-0.45, 0.45) * p.edge; p.ramp(1 * b, x, { wide: 3.4, long: 0.45 * b, throws: 1.15 }); p.coins(0.5 * b, x, { over: 2 * b }); if (p.hard > 0.3) p.low(2 * b, x + (x > 0 ? -1 : 1) * p.edge * 0.75, { wide: p.edge * 0.9 }) } },
  gap: { hard: [0.05, 1], needs: ['gap'], build(p, b) { p.gap(1.2 * b, p.harder(0.32, 0.42) * b); p.coins(0.6 * b, undefined, { over: 1.5 * b }) } },
  island: { hard: [0.05, 1], weight: 1.2, needs: ['wall'], build(p, b) { p.wall(1.1 * b, 0, { wide: p.edge * 0.75, long: 1.4 * b, h: 3.2 }); const s = p.pick([-1, 1]); p.coins(0.9 * b, s * p.edge * 0.72, { over: 1.8 * b }); if (p.hard > 0.3) p.wall(3.2 * b, -s * p.edge * 0.6, { wide: 2.4 }) } },
  mix: { hard: [0.2, 1], weight: 1.5, needs: ['wall', 'low'], build(p, b) { const d = apart(p), e = p.edge; p.low(0.9 * b, -e * 0.5, { wide: e }); p.wall(0.9 * b, e * 0.55, { wide: e * 0.7 }); p.wall((0.9 + d) * b, -e * 0.5, { wide: e * 0.8 }); p.low((0.9 + d) * b, e * 0.55, { wide: e * 0.8 }); p.coins(0.4 * b, undefined, { over: (1.1 + d) * b }) } },
  oncoming: { hard: [0.15, 1], needs: ['comes'], build(p, b) { const x = p.lane() as number; p.mover(1.6 * b, x); p.mover(2.8 * b, -x * 0.7); p.coins(0.8 * b, undefined, { over: 2 * b }) } },
}
const clampTo = (x: number, e: number) => Math.max(-e, Math.min(e, x))
/** Closes the way from one place to another. */
const wallTo = (p: RunnerPiece, at: number, x0: number, x1: number) => { if (x1 - x0 > 0.8) p.wall(at, (x0 + x1) / 2, { wide: x1 - x0 }) }

/** Those of the rows for which this holds. */ const rowsOf = (p: RunnerPiece, is: (row: number, of: number) => boolean) => Array.from({ length: p.rowsHigh }, (_, i) => i).filter((r) => is(r, p.rowsHigh))
/** In the air, over several rows. Whatever comes lies where one flies: who does nothing meets it. */
const WINGS: Record<string, Phrase> = {
  breath: { weight: 0.7, build(p, b) { p.coins(0.3 * b, undefined, { over: 1.8 * b }) } },
  one: { hard: [0, 0.25], weight: 1.6, needs: ['wall', 'lanes'], build(p, b) { const l = p.came.lane; p.wall(1.3 * b, l); p.coins(0.4 * b, undefined, { over: 1.6 * b }) } },
  bar: { hard: [0, 0.4], weight: 1.8, needs: ['low', 'high'], build(p, b) { const { row } = p.came; p[row ? 'high' : 'low'](1.3 * b, 'all', { rows: row }); p.coins(0.4 * b, undefined, { over: 1.6 * b }) } },
  pillars: { hard: [0.06, 1], weight: 1.4, needs: ['wall'], build(p, b) { const d = apart(p) + 0.1; if (!p.lanes) { let x = p.came.lane; for (let k = 0; k < 3; k++) { p.wall((0.9 + d * k) * b, x, { wide: p.harder(2, 3.4) }); x = clampTo(x + p.pick([-1, 1]) * p.range(2, 3.4), p.edge - 1) } } else { let l = p.came.lane; for (let k = 0; k < 3; k++) { const to = beside(p, l); p.wall((0.9 + d * k) * b, p.hard > 0.3 ? p.but(to) : l); l = to } } p.coins(0.4 * b, undefined, { over: (0.9 + d * 2) * b }) } },
  bars: { hard: [0.1, 1], weight: 1.4, needs: ['low', 'high'], build(p, b) { const two = p.hard > 0.35 && p.chance(0.6), d = apart(p) + (two ? 0.45 : 0.1); let up = p.came.row === 0; for (let k = 0; k < 3; k++) { p[up ? 'low' : 'high']((1 + d * k) * b, 'all', two ? { rows: rowsOf(p, (r, n) => up ? r < n - 1 : r > 0) } : {}); up = !up } p.coins(0.4 * b, undefined, { over: (1 + d * 2) * b }) } },
  windows: { hard: [0.16, 1], weight: 1.8, needs: ['wall', 'lanes'], build(p, b) { const d = apart(p) + 0.3, all = p.but(); let l = p.came.lane, r = p.came.row; for (let k = 0; k < 3; k++) { if (p.chance(0.5)) l = beside(p, l); else r = r === 0 ? 1 : r === p.rowsHigh - 1 ? r - 1 : r + p.pick([-1, 1]); const at = (1 + d * k) * b; for (const q of all) p.wall(at, q, q === l ? { rows: rowsOf(p, (x) => x !== r) } : {}) } p.coins(0.4 * b, undefined, { over: (1.2 + d * 2) * b }) } },
  drift: { hard: [0.12, 1], weight: 1.4, needs: ['comes'], build(p, b) { const { lane, row } = p.came; p.mover(1.6 * b, lane, { rows: row }); p.mover(2.6 * b, p.lane(lane), { rows: p.pick(rowsOf(p, () => true)) }); p.coins(0.7 * b, undefined, { over: 2.2 * b }) } },
}

/** All phrases that fit: in lanes or free, on the ground or in the air, with what the style has. */
export function phrases(has: ReadonlySet<Need>, o: { free: boolean; flies: boolean; lanes: number }): [string, Phrase][] {
  const all = Object.entries(o.flies ? WINGS : o.free ? FREE : FEET), can = new Set(has); if (o.lanes > 1 && !o.free) can.add('lanes'); return all.filter(([, f]) => (f.needs ?? []).every((n) => can.has(n)))
}
export const PHRASES = { FEET, FREE, WINGS }
export type { RunnerLane }
