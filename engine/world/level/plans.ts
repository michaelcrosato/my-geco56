// Draws maps: dungeons with keys, locks, loops and secrets, streets and blocks for cities, floor plans for houses. Only text comes out.
import type { Rng } from '../../core/math'

export interface PlanRoom { id: number; x: number; y: number; w: number; h: number; /** Doors away from the start. */ depth: number; /** Locks between it and the start. */ zone: number; from: number; kind: 'start' | 'end' | 'key' | 'treasure' | 'secret' | 'room'; key?: string }
export interface DungeonPlan { rows: string[]; rooms: PlanRoom[]; /** Name of the key for each letter of a locked door. */ locks: Record<string, string>; /** Left column and top row of the drawing. */ x0: number; y0: number }
const D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const, KEYS = ['gold', 'silver', 'crimson', 'emerald', 'violet', 'bone']
/** Rooms grow out of each other like a tree; the way to the end is locked, and each key lies in a side branch before its lock. */
export function dungeonPlan(rng: Rng, o: { rooms: number; min: number; max: number; cols: number; rows: number; loops: number; secrets: number; keys: number }): DungeonPlan {
  const F = new Map<string, number>(), doors = new Map<string, string>(), rooms: PlanRoom[] = [], links: { a: number; b: number; x: number; y: number }[] = [], K = (x: number, y: number) => x + ',' + y, box = { x0: 0, y0: 0, x1: 0, y1: 0 }
  const fits = (cells: [number, number][], but: string[]) => { let { x0, y0, x1, y1 } = box; for (const [x, y] of cells) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = K(x + a, y + b); if (F.has(k) && !but.includes(k)) return false } } return x1 - x0 + 3 <= o.cols && y1 - y0 + 3 <= o.rows }
  const claim = (cells: [number, number][], id: number) => { for (const [x, y] of cells) { F.set(K(x, y), id); box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y) } }, area = (x: number, y: number, w: number, h: number) => { const l: [number, number][] = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) l.push([x + i, y + j]); return l }
  const size = () => [rng.int(o.min, o.max), rng.int(o.min, o.max)]
  /** Finds a place for a room beside another: how much the whole plan grows by it, and what to do to build it. */
  const seek = (p: PlanRoom, w: number, h: number, secret = false): { cost: number; build: () => PlanRoom } | undefined => {
    const dir = rng.int(0, 3), [dx, dy] = D4[dir], side = dx ? p.h : p.w, t = rng.int(0, side - 1), door: [number, number] = [dx > 0 ? p.x + p.w : dx < 0 ? p.x - 1 : p.x + t, dy > 0 ? p.y + p.h : dy < 0 ? p.y - 1 : p.y + t], way: [number, number][] = []; let [cx, cy] = door, ex = dx as number, ey = dy as number
    if (F.has(K(...door))) return; const run = secret || rng.chance(0.42) ? 0 : rng.int(2, Math.max(3, o.min + 1)); for (let i = 0; i < run; i++) { cx += dx; cy += dy; way.push([cx, cy]) }
    if (run && rng.chance(0.35)) { const s = rng.chance(0.5) ? 1 : -1; ex = dy ? s : 0; ey = dx ? s : 0; const n = rng.int(1, 3); for (let i = 0; i < n; i++) { cx += ex; cy += ey; way.push([cx, cy]) } }
    // The room lies behind one more wall cell, which is an open arch at the end of a passage.
    let ax = cx, ay = cy; if (run) { ax += ex; ay += ey } const u = rng.int(0, (ex ? h : w) - 1), x = ex > 0 ? ax + 1 : ex < 0 ? ax - w : ax - u, y = ey > 0 ? ay + 1 : ey < 0 ? ay - h : ay - u, room = area(x, y, w, h), near = [K(...door), ...way.map((q) => K(...q)), K(ax, ay)]
    const touch = [K(door[0] - dx, door[1] - dy)]; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) touch.push(K(door[0] - dx + a, door[1] - dy + b)); if (!fits(way, touch) || !fits(room, near) || !fits([[ax, ay]], run ? [...near, ...room.map((q) => K(...q))] : touch) || (!run && !fits(room, []))) return
    const W = Math.max(box.x1, x + w - 1) - Math.min(box.x0, x) + 1, H = Math.max(box.y1, y + h - 1) - Math.min(box.y0, y) + 1
    return { cost: Math.max(W, H) * 1.5 + W + H + way.length * 0.6 + rng.range(0, 5), build: () => { const r: PlanRoom = { id: rooms.length, x, y, w, h, depth: p.depth + 1, zone: 0, from: p.id, kind: 'room' }; claim(room, r.id); claim(way, -1 - r.id); claim([door], -1000); if (run) claim([[ax, ay]], -1000); doors.set(K(...door), secret ? '%' : '+'); if (run) doors.set(K(ax, ay), ':'); links.push({ a: p.id, b: r.id, x: door[0], y: door[1] }); rooms.push(r); return r } }
  }
  const [w0, h0] = [Math.max(o.min, 3), Math.max(o.min, 3)]; rooms.push({ id: 0, x: 0, y: 0, w: w0, h: h0, depth: 0, zone: 0, from: -1, kind: 'start' }); claim(area(0, 0, w0, h0), 0)
  // Of a handful of places for each new room the one that keeps the whole plan small wins, so that rooms lie side by side.
  for (let i = 0; i < 500 && rooms.length < o.rooms; i++) { const kids = (r: PlanRoom) => links.filter((l) => l.a === r.id || l.b === r.id).length, open = rooms.filter((r) => kids(r) < (r.id ? 4 : 2)); if (!open.length) break; let best: ReturnType<typeof seek>; for (let k = 0; k < 14; k++) { const [w, h] = size(), q = seek(rng.chance(0.45) ? open[open.length - 1] : rng.pick(open), w, h); if (q && (!best || q.cost < best.cost)) best = q } best?.build() }
  // The end is the dead end farthest from the start.
  const leaf = (r: PlanRoom) => !links.some((l) => l.a === r.id), end = rooms.filter((r) => r.id && leaf(r)).sort((a, b) => b.depth - a.depth || b.w * b.h - a.w * a.h)[0] ?? rooms[rooms.length - 1]; end.kind = rooms.length > 1 ? 'end' : 'start'
  const path: PlanRoom[] = []; for (let r: PlanRoom | undefined = end; r; r = rooms[r.from]) path.unshift(r); const locks: Record<string, string> = {}, n = Math.min(o.keys, Math.max(0, path.length - 2), KEYS.length)
  for (let i = 0; i < n; i++) { const at = Math.max(1, Math.round((i + 1) * path.length / (n + 0.55)) - (n > 1 && i === n - 1 ? 0 : 0)), r = path[Math.min(path.length - 1, at)], l = links.find((q) => q.b === r.id)!, k = K(l.x, l.y); if (doors.get(k) !== '+') continue; const letter = String.fromCharCode(97 + i); doors.set(k, letter); locks[letter] = KEYS[i]; const mark = (q: PlanRoom) => { q.zone++; for (const c of rooms) if (c.from === q.id) mark(c) }; mark(r) }
  const names = Object.values(locks); names.forEach((key, i) => { const list = rooms.filter((r) => r.zone === i && r.kind === 'room'), best = list.filter(leaf).sort((a, b) => b.depth - a.depth)[0] ?? list.sort((a, b) => b.depth - a.depth)[0]; if (best) { best.kind = 'key'; best.key = key } else { const any = rooms.find((r) => r.zone === i)!; any.key = key } })
  for (const r of rooms) if (r.kind === 'room' && leaf(r)) r.kind = 'treasure'
  // Rooms that lie back to back get a second door, so that one need not always walk back; never past a lock.
  const seen = new Set<string>(), far = (a: PlanRoom, b: PlanRoom) => !links.some((l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id)); const walls: [number, number, number, number][] = []
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) if (!F.has(K(x, y))) for (const [dx, dy] of [[1, 0], [0, 1]]) { const a = F.get(K(x - dx, y - dy)), b = F.get(K(x + dx, y + dy)); if (a !== undefined && b !== undefined && a >= 0 && b >= 0 && a !== b && !F.has(K(x + dy, y + dx)) && !F.has(K(x - dy, y - dx))) walls.push([x, y, a, b]) }
  for (const [x, y, a, b] of rng.shuffle(walls)) { const k = Math.min(a, b) + '-' + Math.max(a, b), A = rooms[a], B = rooms[b]; if (seen.has(k)) continue; seen.add(k); if (A.zone !== B.zone || !far(A, B) || A.kind === 'end' || B.kind === 'end' || !rng.chance(o.loops)) continue; if ([...doors.keys()].some((q) => { const [i, j] = q.split(',').map(Number); return Math.abs(i - x) + Math.abs(j - y) < 2 })) continue; doors.set(K(x, y), '+'); F.set(K(x, y), -1000); links.push({ a, b, x, y }) }
  for (let i = 0, got = 0; i < 400 && got < o.secrets; i++) { const from = rooms.filter((r) => r.kind !== 'secret' && r.id); if (!from.length) break; const p = rng.pick(from), r = seek(p, 2, 2, true)?.build(); if (r) { r.kind = 'secret'; r.zone = p.zone; got++ } }
  const x0 = box.x0 - 1, y0 = box.y0 - 1, rows: string[] = []; for (let y = y0; y <= box.y1 + 1; y++) { let s = ''; for (let x = x0; x <= box.x1 + 1; x++) { const k = K(x, y), d = doors.get(k); let c = d ?? (F.has(k) ? '.' : ' '); if (c === ' ') for (let q = 0; q < 9; q++) if (F.has(K(x - 1 + q % 3, y - 1 + (q / 3 | 0)))) { c = '#'; break } s += c } rows.push(s) }
  return { rows, rooms, locks, x0, y0 }
}
/** Cells from one block to the next: a pavement on either side, two lanes, and room to park beside them. */
export const STREET = 6
/** Cells of the houses round a city. */
const RIM = 4
/** Blocks between streets, with a pavement round each and one round the whole. */
export function cityPlan(rng: Rng, o: { cols: number; rows: number; block: [number, number]; parks: number; shops: number }): { rows: string[]; streets: [number, number][]; blocks: { x: number; y: number; w: number; h: number; park: boolean }[] } {
  const S = STREET, E = RIM, sizes = (n: number) => Array.from({ length: n }, () => rng.int(o.block[0], o.block[1])), ws = sizes(o.cols), hs = sizes(o.rows), W = ws.reduce((a, b) => a + b + S, S) + E * 2, H = hs.reduce((a, b) => a + b + S, S) + E * 2, blocks: { x: number; y: number; w: number; h: number; park: boolean }[] = [], streets: [number, number][] = []
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x): string => { const d = Math.min(x, y, W - 1 - x, H - 1 - y); return d < E ? '#' : d === E ? ',' : '.' })) // houses all round, so that no street looks into nowhere
  let y = E + S; for (let j = 0; j < o.rows; j++) {
    let x = E + S; for (let i = 0; i < o.cols; i++) {
      const w = ws[i], h = hs[j], park = rng.chance(o.parks); blocks.push({ x, y, w, h, park })
      streets.push([x + (w >> 1), y - S / 2], [x - S / 2, y + (h >> 1)]); x += w + S
    } y += hs[j] + S
  }
  if (o.parks > 0 && blocks.length > 3 && !blocks.some((b) => b.park)) blocks[blocks.length >> 1].park = true // somewhere it has to be green
  const path = (a: number, n: number) => n > 6 && a === n >> 1; for (const { x, y, w, h, park } of blocks) for (let b = -1; b <= h; b++) for (let a = -1; a <= w; a++) g[y + b][x + a] = a < 0 || b < 0 || a === w || b === h ? ',' /* a pavement goes round every block */ : park ? path(a, w) || path(b, h) ? ',' : '_' : '#'
  // Shops one can walk into take a corner of a block.
  const solid = rng.shuffle(blocks.filter((b) => !b.park)); for (let k = 0; k < Math.min(o.shops, solid.length); k++) { const b = solid[k], w = Math.min(5, b.w - 3), h = Math.min(4, b.h - 3), x = b.x, y = b.y + b.h - h - 2; if (w < 3 || h < 2) continue; for (let j = 0; j < h + 2; j++) for (let i = 0; i < w + 2; i++) { const e = i === 0 || j === 0 || i === w + 1 || j === h + 1; g[y + j][x + i] = e ? (j === h + 1 && i === 2 ? '+' : (j === h + 1 && i > 2 && i < w + 1 && i % 2 === 0) || (i === 0 && j === 2) ? '=' : '#') : '.' } for (let i = 0; i < w + 3; i++) if (g[y - 1]?.[x + i] === '#') g[y - 1][x + i] = '.'; for (let j = -1; j < h + 2; j++) if (g[y + j][x + w + 2] === '#') g[y + j][x + w + 2] = '.' }
  return { rows: g.map((r) => r.join('')), streets, blocks }
}
/** The floor plan of a house, one map per storey: rooms split until they are of ordinary size, windows outside, the front door at the bottom. */
export function housePlan(rng: Rng, o: { w: number; h: number; floors: number; /** Most cells a room has before it is split, and the fewest it is wide. */ room: number; min: number; rise: number }): string[][] {
  const { w, h } = o, W = w + 2, H = h + 2, out: string[][] = [], front = Math.floor(W / 2), steps = Math.max(1, Math.min(h - 2, o.rise)), side = (f: number) => f % 2 ? 1 : W - 2
  for (let f = 0; f < o.floors; f++) {
    const g: string[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '#' : '.')), up = f + 1 < o.floors ? side(f) : -1, down = f ? side(f - 1) : -1, strip = (x: number) => x === up || x === down
    const split = (x0: number, y0: number, x1: number, y1: number, d: number) => {
      const a = x1 - x0 + 1, b = y1 - y0 + 1, need = o.min * 2 + 1; if (a * b <= o.room || (a < need && b < need) || d > 5) return; const across = a >= b && a >= need ? true : b >= need ? false : a >= need
      const lo = (across ? x0 : y0) + o.min, hi = (across ? x1 : y1) - o.min, spots: number[] = []; for (let s = lo; s <= hi; s++) if (across ? g[y0 - 1][s] !== '+' && g[y1 + 1]?.[s] !== '+' && !(y1 === H - 2 && s === front) : g[s][x0 - 1] !== '+' && g[s][x1 + 1] !== '+') spots.push(s); if (!spots.length) return
      const lowest = across ? y0 : x0 + (strip(x0 - 1) ? 1 : 0), highest = across ? y1 : x1 - (strip(x1 + 1) ? 1 : 0); if (highest < lowest) return; const s = rng.pick(spots), q = rng.int(lowest, highest); if (across) for (let y = y0; y <= y1; y++) g[y][s] = y === q ? '+' : '#'; else for (let x = x0; x <= x1; x++) g[s][x] = x === q ? '+' : '#'
      if (across) { split(x0, y0, s - 1, y1, d + 1); split(s + 1, y0, x1, y1, d + 1) } else { split(x0, y0, x1, s - 1, d + 1); split(x0, s + 1, x1, y1, d + 1) }
    }
    // Stairs run along a side wall, left and right in turn; that strip stays open, so every storey hangs together.
    split(strip(1) ? 2 : 1, 1, strip(W - 2) ? W - 3 : W - 2, h, 0); if (!f) g[H - 1][front] = '+'; if (up > 0) for (let i = 0; i < steps; i++) g[h - 1 - i][up] = '^'
    const win = (x: number, y: number, dx: number, dy: number) => { if (g[y][x] === '#' && g[y - dy][x - dx] === '.' && g[y + dx][x + dy] === '#' && g[y - dx][x - dy] === '#') g[y][x] = '=' }
    for (let x = 1; x < W - 1; x++) if (x % 2 === (front + 1) % 2 || W < 6) { win(x, 0, 0, -1); win(x, H - 1, 0, 1) } for (let y = 2; y < H - 1; y += 2) { if (!strip(1)) win(0, y, -1, 0); if (!strip(W - 2)) win(W - 1, y, 1, 0) }
    out.push(g.map((r) => r.join('')))
  }
  return out
}
