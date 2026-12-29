// Finds the lines that something follows through a map: a track, or the channel of a sewer. Straight pieces, and where one goes on into another.
import type { LevelCell, Storey } from './map'

/** A straight piece: all cells in a row or a column, how much of its first and last cell belongs to a corner, and whether it really ends there. */
export interface MapLine { x: boolean; cells: LevelCell[]; cut: [number, number]; ends: [boolean, boolean] }
/** A corner in a cell: the ways that lead from it to both sides, and how round it can be. tee: the line it joins goes straight on. */
export interface MapCorner { cell: LevelCell; u: [number, number]; v: [number, number]; r: number; tee: boolean }

/** half: metres from the middle of a line to where its corners begin. */
export function linesOf(s: Storey, on: (c: LevelCell) => boolean, half: number, cell: number): { lines: MapLine[]; corners: MapCorner[] } {
  const at = (c: number, r: number) => { const q = s.at(c, r); return q && on(q) ? q : undefined }, runs: MapLine[] = [], long = new Map<LevelCell, [number, number]>(), corners: MapCorner[] = []
  for (const x of [true, false]) for (const c of s.cells) {
    const next = (i: number) => x ? at(c.col + i, c.row) : at(c.col, c.row + i); if (!next(0) || next(-1)) continue; const cells: LevelCell[] = []; for (let i = 0, q; (q = next(i)); i++) cells.push(q)
    for (const q of cells) { const l = long.get(q) ?? [0, 0]; l[x ? 0 : 1] = cells.length; long.set(q, l) } if (cells.length > 1) runs.push({ x, cells, cut: [0, 0], ends: [true, true] })
  }
  // Two tracks beside each other are not many short ones across; but where one line only steps aside, a short one leads over.
  const beside = (q: MapLine, c: LevelCell, d: number) => q.x ? at(c.col, c.row + d) : at(c.col + d, c.row), lines = runs.filter((q) => q.cells.some((c, i) => long.get(c)![q.x ? 1 : 0] < q.cells.length || (i > 0 && [1, -1].every((d) => !beside(q, c, d) || !beside(q, q.cells[i - 1], d))))), across = (q: MapLine, c: LevelCell) => lines.find((o) => o.x !== q.x && o.cells.includes(c)), room = (q: MapLine) => (q.cells.length - 1) * cell / Math.max(1, [0, -1].filter((e) => across(q, q.cells.at(e)!)).length)
  for (const q of lines) for (const e of [0, 1]) {
    const K = q.cells.at(-e)!, o = across(q, K); if (!o) continue; const r = Math.min(half, room(q), room(o)), i = o.cells.indexOf(K), last = o.cells.length - 1, tee = i > 0 && i < last; q.cut[e] = r; q.ends[e] = false; if (!tee && !q.x) continue
    const to = i * 2 > last ? -1 : 1, back = e ? -1 : 1; corners.push({ cell: K, u: q.x ? [back, 0] : [0, back], v: o.x ? [to, 0] : [0, to], r, tee }) // it goes on the longer way
  }
  return { lines, corners }
}
