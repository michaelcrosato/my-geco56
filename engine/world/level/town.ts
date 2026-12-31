// Streets and houses: turns the thick walls of a map into whole buildings, lays roads with kerbs, crossings and pavements,
// plants parks, puts roofs on houses that can be entered, and adds land or a skyline beyond the edge of the map.
import { Vector3 } from 'three'
import type { Street } from '../../kit/traffic/net'
import { clamp, Rng } from '../../core/math'
import { landOf } from './land'
import type { Level } from './level'
import type { WorldMap } from '../map'
import { shadowOf, type Hull } from './hulls'
import { DIRS, isOpen, isWall, type LevelCell, type LevelRoom } from './map'
import { VOID } from './lattice'
import { boundsOf } from './pieces'
import type { P3 } from './mesh'
import type { Surf } from './surface'

export interface Town {
  kind: 'village' | 'city'
  /** Whole buildings that thick walls turn into. */ houses: string[]; /** Metres of street each one takes. */ lot: number
  /** Pavement, road, grass, and the land all round. */ walk: Surf; road: Surf; park: Surf; land: Surf; /** How far roads lie below the pavement. */ kerb: number
  roof: 'gable' | 'flat'; tiles: Surf; gable: Surf; beam: Surf
}
type Ground = 'walk' | 'road' | 'park' | 'none'
interface Rc { c0: number; r0: number; c1: number; r1: number }
/** Joins cells into as few rectangles as possible. */
function rects(cells: LevelCell[]): Rc[] {
  const left = new Set(cells.map((c) => c.row * 1000 + c.col)), out: Rc[] = [], has = (c: number, r: number) => left.has(r * 1000 + c)
  for (const q of cells) { if (!has(q.col, q.row)) continue; let c1 = q.col, r1 = q.row; while (has(c1 + 1, q.row)) c1++; for (;;) { let ok = true; for (let c = q.col; c <= c1; c++) if (!has(c, r1 + 1)) { ok = false; break } if (!ok) break; r1++ } for (let r = q.row; r <= r1; r++) for (let c = q.col; c <= c1; c++) left.delete(r * 1000 + c); out.push({ c0: q.col, r0: q.row, c1, r1 }) }
  return out
}
export function buildTown(level: Level, t: Town) {
  const { shell, stills } = level, C = level.cell, h = C / 2, y = level.origin.y, rng = new Rng(`${level.seed}/town`), s = level.read.storeys[0], city = t.kind === 'city', K = t.kerb, at = (c: number, r: number) => s.at(c, r)
  const kind = new Map<LevelCell, Ground>(), wallish = (c?: LevelCell) => !!c && (isWall(c.kind) || (!!c.room && !c.room.outside))
  for (const c of s.cells) {
    if (c.kind === 'mass') { kind.set(c, 'walk'); continue } if (!c.room?.outside || !isOpen(c.kind)) { kind.set(c, 'none'); continue }
    let near = false; for (let k = 0; k < 9 && !near; k++) near = wallish(at(c.col - 1 + k % 3, c.row - 1 + (k / 3 | 0))); kind.set(c, c.kind === 'pool' ? 'none' : c.other ? 'park' : c.paved || near ? 'walk' : 'road')
  }
  const is = (c: number, r: number, k: Ground) => { const q = at(c, r); return !!q && kind.get(q) === k }, box = (q: Rc): [number, number, number, number] => { const a = at(q.c0, q.r0)!.pos, b = at(q.c1, q.r1)!.pos; return [a.x - h, a.z - h, b.x + h, b.z + h] }
  level.chart = () => chart(level, (c) => c.kind === 'mass' || c.house || isWall(c.kind) ? 'house' : c.kind === 'pool' ? 'pool' : kind.get(c) ?? 'none')
  // ---- ground ----
  for (const k of ['walk', 'road', 'park'] as const) {
    const cells = s.cells.filter((c) => kind.get(c) === k), low = k === 'road' ? K : 0, surf = t[k]
    for (const q of rects(cells)) { const [x0, z0, x1, z1] = box(q); stills.sheet(surf, -1, false, false).slab(x0, z0, x1, z1, y - low, true); shell.boxes.push({ x0, z0, x1, z1, y0: y - 0.6, y1: y - low, what: 'floor' }) } if (low) for (const c of cells) (c.pos as Vector3).y -= low
  }
  // The strip in front of a house's walls lies in the cells of its walls.
  for (const q of rects(s.cells.filter((c) => c.house))) { const [x0, z0, x1, z1] = box(q); stills.sheet(t.walk, -1, false, false).slab(x0, z0, x1, z1, y - 0.012, true); shell.boxes.push({ x0, z0, x1, z1, y0: y - 0.6, y1: y, what: 'floor' }) }
  if (K) kerbs(level, t, (c, r) => is(c, r, 'road'), (c, r) => is(c, r, 'walk') || is(c, r, 'park'))
  if (city) { const road = (c: number, r: number) => is(c, r, 'road'); marks(level, t, road); level.roads = streets(level, t, road, (c, r) => is(c, r, 'walk')); if (level.roads.length && level.o.traffic !== false) (level.g as any)._lives?.({ ...level.o.traffic, ...(level.o.cars !== undefined && { parked: Math.min(1, level.o.cars * 0.5) }) }, level) }
  // ---- buildings ----
  const used: string[] = [], hulls: Hull[] = []; for (const q of rects(s.cells.filter((c) => c.kind === 'mass'))) lots(level, t, q, rng, used, hulls)
  if (hulls.length) { const m = shadowOf(hulls); level.g.scene.add(m); level.ends.push(() => { m.removeFromParent(); m.geometry.dispose() }) }
  if (!level.homes.length) { roofs(level, t); if (!city) timber(level, t) } // else they have faces of their own
  // ---- what stands in the street ----
  const trees = ['tree_oak_1', 'tree_oak_2', 'tree_beech_1'].filter((n) => level.canPlace(n)), some = (l: string[]) => { const q = l.filter((n) => level.canPlace(n)); return q.length ? rng.pick(q) : '' }
  const door = (x: number, z: number) => level.cells.some((c) => (c.kind === 'door' || c.kind === 'arch') && Math.hypot(c.pos.x - x, c.pos.z - z) < 2.2) || level.read.marks.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 1.6)
  const solid = (name: string, x: number, z: number, yaw: number, o: { scale?: number; y?: number; far?: number } = {}, of?: LevelRoom) => { if (level.canPlace(name)) level.place(name, x, y + (o.y ?? 0), z, yaw, { room: -1, of, scale: o.scale, solid: true, low: true, far: o.far ?? 160 }) }
  if (city) {
    let n = 0; const type = kindOfRoad((c, r) => is(c, r, 'road'))
    for (const c of s.cells) {
      if (kind.get(c) === 'walk' && isOpen(c.kind)) for (const [dx, dz] of DIRS) {
        if (!is(c.col + dx, c.row + dz, 'road')) continue; const x = c.pos.x + dx * (h - 0.55), z = c.pos.z + dz * (h - 0.55), yaw = Math.atan2(dx, dz); if (door(x, z) || [-2, -1, 0, 1, 2].some((i) => type(c.col + dx + dz * i, c.row + dz + dx * i) === 3)) continue /* corners stay clear: people wait there, and one wants to see the crossing */; const k = n++ % 6
        if (k === 0) level.fixture('street', x, y, z, yaw, c.room); else if (k === 2 || k === 4) { solid('planter_concrete', x, z, yaw, { scale: 0.62 }); if (trees.length) level.place(rng.pick(trees), x, y + 0.3, z, rng.range(0, 6), { scale: rng.range(0.55, 0.72), far: 260 }) } else if (k === 3 && rng.chance(0.6)) solid('bench', x, z, yaw + Math.PI, { scale: 0.75 }, c.room); else if (k === 5 && rng.chance(0.6)) solid('real_trash_can', x, z, yaw, {}, c.room)
        break
      }
    }
  } else {
    let n = 0; for (const c of s.cells) if (kind.get(c) === 'walk' && c.kind === 'floor') for (const [dx, dz] of DIRS) {
      if (!wallish(at(c.col - dx, c.row - dz)) || !isOpen(at(c.col + dx, c.row + dz)?.kind ?? 'void')) continue; const x = c.pos.x - dx * (h - 0.75), z = c.pos.z - dz * (h - 0.75), k = n++ % 7; if (door(x, z)) continue
      if (k === 0) level.fixture('post', x, y, z, Math.atan2(dx, dz), c.room); else if (k === 2) solid(rng.pick(['barrel', 'crate_wood', 'barrel_apples', 'sack']), x, z, rng.range(0, 6)); else if (k === 4 && rng.chance(0.7)) solid(rng.pick(['bench', 'barrel_rack', 'crate_carrots']), x, z, Math.atan2(dx, dz)); break
    }
    const mid = s.cells.filter((c) => kind.get(c) === 'road' && !c.room!.cells.some((q) => q.ch !== '.' && q.kind === 'floor' && Math.abs(q.col - c.col) + Math.abs(q.row - c.row) < 2)); if (mid.length > 14) { const c = mid[Math.floor(mid.length / 2)]; solid('low_well', c.pos.x, c.pos.z, 0); for (let i = 0; i < Math.min(3, mid.length / 16); i++) { const m = rng.pick(mid); if (Math.hypot(m.pos.x - c.pos.x, m.pos.z - c.pos.z) > 4) solid(rng.pick(['market_stall', 'market_cart', 'cart']), m.pos.x, m.pos.z, rng.int(0, 3) * Math.PI / 2) } }
  }
  const lawn = s.cells.filter((c) => kind.get(c) === 'park'); for (const c of lawn) {
    const spot = (): [number, number] => [c.pos.x + rng.range(-h, h) * 0.8, c.pos.z + rng.range(-h, h) * 0.8], [x, z] = spot(); if (door(x, z)) continue
    if (rng.chance(0.13 * C / 3)) { const name = some(trees); if (name) { const k = rng.range(0.85, 1.15); level.place(name, x, y, z, rng.range(0, 6), { scale: k, far: 300 }); shell.boxes.push({ x0: x - 0.22, x1: x + 0.22, z0: z - 0.22, z1: z + 0.22, y0: y, y1: y + 3, what: 'wall' }) } } else if (rng.chance(0.2)) { const n = some(['bush_1', 'bush_3', 'bush_flowers']); if (n) level.place(n, x, y, z, rng.range(0, 6), { scale: rng.range(0.6, 0.9), far: 120 }) } else if (city && rng.chance(0.06)) solid('bench', x, z, rng.int(0, 3) * Math.PI / 2, { scale: 0.75 }, c.room)
    for (let i = 0; i < 2; i++) { const [a, b] = spot(), n = some(['flower_cream_group', 'flower_yellow_group', 'flower_violet_group', 'flower_red_group']); if (rng.chance(0.35) && n) level.place(n, a, y, b, rng.range(0, 6), { far: 45, scale: 0.8 }) }
  }
  if (level.o.around !== false && !landOf(level.g)) beyond(level, t, rng)
}
/** Stone edges between road and pavement. */
function kerbs(level: Level, t: Town, road: (c: number, r: number) => boolean, high: (c: number, r: number) => boolean) {
  const { stills } = level, s = level.read.storeys[0], C = level.cell, h = C / 2, y = level.origin.y, K = t.kerb, surf: Surf = { map: 'concrete', tint: '#c4c2bc', tone: 0.2 }, W = 0.2
  for (const [dx, dz] of DIRS) { const seen = new Set<LevelCell>(), sx = Math.abs(dz), sz = Math.abs(dx); for (const c of s.cells) { if (seen.has(c) || !road(c.col, c.row) || !high(c.col + dx, c.row + dz)) continue; let e = c; seen.add(c); for (;;) { const n = s.at(e.col + sx, e.row + sz); if (!n || !road(n.col, n.row) || !high(n.col + dx, n.row + dz)) break; seen.add(n); e = n } const L = Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) + C + W, x = (c.pos.x + e.pos.x) / 2 + dx * (h + W / 2 - 0.02), z = (c.pos.z + e.pos.z) / 2 + dz * (h + W / 2 - 0.02); stills.box(surf, dx ? W : L, K + 0.1, dx ? L : W, x, y - K / 2 - 0.04, z, { round: 0.03, far: 240, cast: false }) } }
}
const INK: Record<string, string> = { house: '#39404c', walk: '#8f9196', road: '#565a63', park: '#54804a', pool: '#4c86a8' }
/** The town from above, for the little map: blocks of houses, streets, green. */
function chart(level: Level, what: (c: LevelCell) => string): WorldMap {
  const s = level.read.storeys[0], C = level.cell, k = Math.max(2, Math.min(8, Math.floor(1024 / Math.max(s.cols, s.rows)))), canvas = document.createElement('canvas'); canvas.width = s.cols * k; canvas.height = s.rows * k; const x = canvas.getContext('2d')!, a = s.at(0, 0)!.pos
  for (const c of s.cells) { const ink = INK[what(c)]; if (ink) { x.fillStyle = ink; x.fillRect(c.col * k, c.row * k, k, k) } } x.strokeStyle = '#ffffff55'; x.lineWidth = Math.max(1, k * 0.12); x.setLineDash([k, k]); for (const r of level.roads) { x.beginPath(); r.pts.forEach((p, i) => { const u = (p.x - a.x) / C * k + k / 2, v = (p.z - a.z) / C * k + k / 2; if (i) x.lineTo(u, v); else x.moveTo(u, v) }); x.stroke() }
  const x0 = a.x - C / 2, z0 = a.z - C / 2, w = s.cols * C, h = s.rows * C; return { image: canvas, canvas, x: x0, z: z0, w, h, bounds: [x0, z0, x0 + w, z0 + h], turn: 0 }
}
/** Finds the streets on the map: bands of road, two to six cells wide, from the middle of one crossing to the middle of the last. */
function streets(level: Level, t: Town, road: (c: number, r: number) => boolean, walk: (c: number, r: number) => boolean): Street[] {
  const s = level.read.storeys[0], C = level.cell, out: Street[] = [], y = level.origin.y - t.kerb; for (const along of [true, false]) {
    const at = (u: number, v: number) => along ? road(u, v) : road(v, u), U = along ? s.cols : s.rows, V = along ? s.rows : s.cols, run = (u: number, v: number, du: number, dv: number) => { let n = 1; for (const e of [1, -1]) for (let i = e; at(u + du * i, v + dv * i); i += e) n++; return n }, seen = new Set<string>()
    for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) {
      if (!at(u, v) || at(u, v - 1)) continue; const w = run(u, v, 0, 1); if (w < 2 || w > 6 || run(u, v, 1, 0) <= Math.max(6, w)) continue; const key = `${v}/${w}`, full = (x: number) => { for (let k = 0; k < w; k++) if (!at(x, v + k)) return false; return true }, plain = (x: number) => full(x) && !at(x, v - 1) && !at(x, v + w)
      let a = u, b = u; while (full(a - 1)) a--; while (full(b + 1)) b++; if (seen.has(`${key}/${a}`)) continue; seen.add(`${key}/${a}`); let e0 = 0, e1 = 0; while (a + e0 < b && !plain(a + e0)) e0++; while (b - e1 > a && !plain(b - e1)) e1++ // it ends in the middle of the street it comes to
      const p = (x: number) => { const i = s.at(0, 0)!.pos, q = (n: number, o: number) => o + n * C; return along ? { x: q(x, i.x), y, z: q(v + (w - 1) / 2, i.z) } : { x: q(v + (w - 1) / 2, i.x), y, z: q(x, i.z) } }, x0 = a - 0.5 + e0 / 2, x1 = b + 0.5 - e1 / 2; if ((x1 - x0) * C < 12) continue
      const paved = [a + e0, Math.round((a + b) / 2), b - e1].some((x) => along ? walk(x, v - 1) && walk(x, v + w) : walk(v - 1, x) && walk(v + w, x)); out.push({ pts: [p(x0), p(x1)], width: w * C, walk: paved ? C : 0, park: w * C >= 11 ? 2.4 : 0, kerb: t.kerb })
    }
  } return out
}
/** What a cell of road is: 0 none, 1 a street along x, 2 one along z, 3 where they cross. */
function kindOfRoad(road: (c: number, r: number) => boolean) { const len = (c: number, r: number, dx: number, dz: number) => { let n = 1; for (const e of [1, -1]) for (let i = e; road(c + dx * i, r + dz * i); i += e) n++; return n }; return (c: number, r: number) => { if (!road(c, r)) return 0; const a = len(c, r, 1, 0), b = len(c, r, 0, 1); return a > 6 && b > 6 ? 3 : a > b ? 1 : 2 } }
/** White paint: broken lines along the middle of roads, stripes where streets meet. */
function marks(level: Level, t: Town, road: (c: number, r: number) => boolean) {
  const s = level.read.storeys[0], C = level.cell, S = level.stills.sheet({ tint: '#d9d8d0', rough: 0.75, grime: 0.3 }, -1, false, false), y = level.origin.y - t.kerb + 0.012, len = (c: number, r: number, dx: number, dz: number) => { let n = 1; for (let i = 1; road(c + dx * i, r + dz * i); i++) n++; for (let i = 1; road(c - dx * i, r - dz * i); i++) n++; return n }
  const type = kindOfRoad(road)
  for (const c of s.cells) for (const x of [true, false]) {
    if (type(c.col, c.row) !== (x ? 1 : 2) || road(c.col - (x ? 0 : 1), c.row - (x ? 1 : 0))) continue; const [dx, dz] = x ? [1, 0] : [0, 1], n = len(c.col, c.row, dz, dx), w = n * C, m = [c.pos.x + dz * (w - C) / 2, c.pos.z + dx * (w - C) / 2], near = [-1, 1].find((e) => type(c.col + dx * e, c.row + dz * e) === 3)
    if (near) for (let i = 0; i < Math.floor(w / 0.95); i++) { const q = -w / 2 + (i + 0.5) * w / Math.floor(w / 0.95); if (Math.abs(q) > w / 2 - 0.3) continue; const cx = m[0] + dz * q, cz = m[1] + dx * q; S.slab(cx - (x ? 1.15 : 0.24), cz - (x ? 0.24 : 1.15), cx + (x ? 1.15 : 0.24), cz + (x ? 0.24 : 1.15), y, true) }
    else if (n > 1) { const L = Math.min(1.6, C * 0.55) / 2; S.slab(m[0] - (x ? L : 0.07), m[1] - (x ? 0.07 : L), m[0] + (x ? L : 0.07), m[1] + (x ? 0.07 : L), y, true) }
  }
}
/** Fills a block with buildings that look at the street. */
function lots(level: Level, t: Town, q: Rc, rng: Rng, used: string[], hulls: Hull[]) {
  const { g, stills, shell } = level, C = level.cell, s = level.read.storeys[0], a = s.at(q.c0, q.r0)!.pos, b = s.at(q.c1, q.r1)!.pos, x0 = a.x - C / 2, z0 = a.z - C / 2, W = b.x + C / 2 - x0, D = b.z + C / 2 - z0, y = level.origin.y, nx = Math.max(1, Math.round(W / t.lot)), nz = Math.max(1, Math.round(D / t.lot)), w = W / nx, d = D / nz, names = t.houses.filter((n) => level.canPlace(n))
  // Houses have narrow ways between them. Those at the end of the map lead nowhere.
  const wall = (x0: number, z0: number, x1: number, z1: number) => { shell.boxes.push({ x0, z0, x1, z1, y0: y - 0.5, y1: y + 7, what: 'wall' }) }, X = x0 + W, Z = z0 + D, T = 0.3; if (t.kind === 'city') { if (q.c0 === 0) wall(x0 + T, z0, x0 + 2 * T, Z); if (q.r0 === 0) wall(x0, z0 + T, X, z0 + 2 * T); if (q.c1 === s.cols - 1) wall(X - 2 * T, z0, X - T, Z); if (q.r1 === s.rows - 1) wall(x0, Z - 2 * T, X, Z - T) }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * w, z = z0 + (j + 0.5) * d, open = (e: number) => { const [dx, dz] = DIRS[e], c = level.under([x + dx * (w / 2 + C / 2), y, z + dz * (d / 2 + C / 2)], 0); return !!c && isOpen(c.kind) }, sides = [2, 0, 1, 3].filter((e) => (e === 2 ? j === nz - 1 : e === 0 ? j === 0 : e === 1 ? i === nx - 1 : i === 0)), face = sides.filter(open), dir = face.length ? face[(i + j) % face.length] : sides[0]
    if (dir === undefined || !names.length) { const hh = 4.2; stills.box(t.gable, w, hh, d, x, y + hh / 2, z, { round: 0.05 }); shell.boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + hh, what: 'wall' }); continue }
    const turned = dir % 2 === 1, lw = turned ? d : w, ld = turned ? w : d, size = (n: string) => { const k = boundsOf(g, n); return [2 * Math.min(-k.min.x, k.max.x), -2 * k.min.z] }
    const best = names.map((n) => { const [mw, md] = size(n); return { n, v: Math.abs(Math.log(lw / mw)) * 1.3 + Math.abs(Math.log(ld / md)) + rng.range(0, 0.8) + (used.slice(-3).includes(n) ? 0.8 : 0) } }).sort((p, q) => p.v - q.v)[0].n, [mw, md] = size(best); used.push(best)
    const tight = t.kind === 'city', sx = tight ? lw / mw * 0.99 : clamp(lw / mw * 0.9, 0.8, 1.25), sz = tight ? ld / md * 0.99 : clamp(ld / md * 0.9, 0.8, 1.25), sy = clamp(Math.sqrt(sx * sz), 0.85, 1.3) * rng.range(0.95, 1.06), yaw = Math.atan2(DIRS[dir][0], DIRS[dir][1])
    // A house is thousands of triangles, and a small screen shows no window frame fifty metres away. Nor does it show the shadow of a cornice: there one plain shape throws those of all houses.
    const { name } = g.render.quality, m = stills.matrix3(x, y, z, yaw, sx, sy, sz), all = stills.model(best, m, { far: 900, fine: name === 'medium' ? 0.55 : 1, cast: name === 'high' }); if (name !== 'high' && stills.sun) hulls.push({ shapes: all.map((s) => s.shape.lods[s.shape.lods.length - 1]), at: m })
    level.masses.push({ model: best, at: new Vector3(x, y, z), yaw, scale: new Vector3(sx, sy, sz) })
  }
}
/** Posts and braces on the outside of timber houses, wherever no door or window is. */
function timber(level: Level, t: Town) {
  const { shell, stills } = level, C = level.cell, rng = new Rng(`${level.seed}/timber`), H = level.skin.tall; shell.runs.forEach((runs, f) => { const y = level.origin.y + f * shell.rise, y0 = f ? y : y + 1, h = y + H - y0; for (const r of runs) {
    if (!(r.room < 0 ? f > 0 && r.kind === VOID : level.rooms[r.room].outside) || !shell.behind(r)?.house) continue; const yaw = Math.atan2(r.nx, r.nz), at = (s: number, d: number) => [r.x + r.dx * s + r.nx * d, r.z + r.dz * s + r.nz * d], free = (a: number, b: number) => r.holes.every((q) => q.s1 + 0.2 < a || q.s0 - 0.2 > b), n = Math.max(1, Math.round(r.len / C)), w = r.len / n
    for (let i = 0; i <= n; i++) { const s = Math.min(r.len - 0.08, Math.max(0.08, i * w)); if (!free(s - 0.1, s + 0.1)) continue; const [x, z] = at(s, 0.03); stills.box(t.beam, 0.18, h, 0.09, x, y0 + h / 2, z, { yaw }) }
    for (let i = 0; i < n; i++) if (free(i * w + 0.2, (i + 1) * w - 0.2)) { const e = rng.chance(0.5) ? 1 : -1, len = Math.hypot(w - 0.2, h - 0.2), [x, z] = at((i + 0.5) * w, 0.015); if (rng.chance(0.75)) stills.box(t.beam, len, 0.15, 0.06, x, y0 + h / 2, z, { yaw, roll: e * Math.atan2(h - 0.2, w - 0.2) }); else stills.box(t.beam, w - 0.16, 0.14, 0.06, x, y0 + h * 0.5, z, { yaw }) }
  } })
}
/** Roofs for houses that can be entered: a gable over every wing, or a flat roof with a parapet. */
function roofs(level: Level, t: Town) {
  const { stills, skin: k } = level, T = k.thick / 2, top = level.read.storeys.length - 1, s = level.read.storeys[top], y = level.origin.y + top * level.shell.rise + k.tall, cells = s.cells.filter((c) => c.house || c.kind === 'hole' || (c.room && !c.room.outside)), rng = new Rng(`${level.seed}/roofs`)
  for (const q of rects(cells).sort((a, b) => (b.c1 - b.c0) * (b.r1 - b.r0) - (a.c1 - a.c0) * (a.r1 - a.r0))) {
    if (q.c1 === q.c0 || q.r1 === q.r0) continue; const a = s.at(q.c0, q.r0)!.pos, b = s.at(q.c1, q.r1)!.pos, x0 = a.x - T, z0 = a.z - T, x1 = b.x + T, z1 = b.z + T, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    if (t.roof === 'flat') {
      const P = 0.7; stills.sheet(t.tiles, -1, true).slab(x0, z0, x1, z1, y + 0.3, true); for (const [w, d, x, z] of [[W + 0.1, 0.3, cx, z0 + 0.1], [W + 0.1, 0.3, cx, z1 - 0.1], [0.3, D + 0.1, x0 + 0.1, cz], [0.3, D + 0.1, x1 - 0.1, cz]]) { stills.box(t.gable, w, P + 0.35, d, x, y + (P + 0.35) / 2 - 0.02, z, { top: true }); stills.box(t.beam, w + 0.12, 0.14, d + 0.12, x, y + P + 0.36, z, { top: true }) }
      for (let i = 0; i < Math.min(3, W * D / 60); i++) if (level.canPlace('air_conditioner')) level.place('air_conditioner', rng.range(x0 + 1.5, x1 - 1.5), y + 0.3, rng.range(z0 + 1.5, z1 - 1.5), rng.int(0, 3) * Math.PI / 2, { top: true, far: 120, scale: 1.6 })
      continue
    }
    const alongX = W >= D, L = (alongX ? W : D) / 2, half = (alongX ? D : W) / 2, over = 0.45, end = 0.4, pitch = 0.95, rise = half * pitch, P = (u: number, v: number, w: number): P3 => alongX ? [cx + u, y + v, cz + w] : [cx + w, y + v, cz - u], S = stills.sheet(t.tiles, -1, true), G = stills.sheet(t.gable, -1, true), n = Math.hypot(1, pitch), slant = (half + over) * n
    for (const e of [-1, 1]) {
      const N = (v: number, w: number): P3 => alongX ? [0, v, w] : [w, v, 0], lo = -over * pitch, ed = half + over, q4 = (p: P3[], nn: P3, uv: number[], sheet = S) => { if (e > 0) sheet.quad(p[0], p[1], p[2], p[3], nn, uv as any); else sheet.quad(p[1], p[0], p[3], p[2], nn, [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]] as any) }, U = L + end
      q4([P(-U, lo + 0.16, e * ed), P(U, lo + 0.16, e * ed), P(U, rise + 0.16, 0), P(-U, rise + 0.16, 0)], N(1 / n, e * pitch / n), [-U, 0, U, 0, U, slant, -U, slant])
      q4([P(-U, rise, 0), P(U, rise, 0), P(U, lo, e * ed), P(-U, lo, e * ed)], N(-1 / n, -e * pitch / n), [-U, slant, U, slant, U, 0, -U, 0], stills.sheet(t.beam, -1, true)); q4([P(-U, lo, e * ed), P(U, lo, e * ed), P(U, lo + 0.16, e * ed), P(-U, lo + 0.16, e * ed)], N(0, e), [-U, 0, U, 0, U, 0.16, -U, 0.16])
      // Gable wall, and boards along its edge.
      const f = e * L, nn: P3 = alongX ? [e, 0, 0] : [0, 0, -e], tri: P3[] = [P(f, 0, e * half), P(f, 0, -e * half), P(f, rise, 0)]; const i = G.vert(...tri[0], ...nn, -e * half, 0); G.vert(...tri[1], ...nn, e * half, 0); G.vert(...tri[2], ...nn, 0, rise); G.idx.push(i, i + 1, i + 2)
      for (const w of [-1, 1]) { const m = P(e * (L + end - 0.05), (rise + lo) / 2 + 0.04, w * ed / 2), len = slant + 0.1, pit = Math.atan(pitch); stills.box(t.beam, alongX ? 0.09 : len, 0.24, alongX ? len : 0.09, m[0], m[1], m[2], { top: true, pitch: alongX ? w * pit : 0, roll: alongX ? 0 : -w * pit }) }
      const hb = P(e * (L + 0.03), rise * 0.02, 0); stills.box(t.beam, alongX ? 0.12 : half * 2, 0.2, alongX ? half * 2 : 0.12, hb[0], hb[1], hb[2], { top: true }); const vb = P(e * (L + 0.03), rise * 0.46, 0); stills.box(t.beam, alongX ? 0.12 : 0.18, rise * 0.86, alongX ? 0.18 : 0.12, vb[0], vb[1], vb[2], { top: true }); const kb = P(e * (L + 0.03), rise * 0.5, 0); stills.box(t.beam, alongX ? 0.12 : half * 1.02, 0.16, alongX ? half * 1.02 : 0.12, kb[0], kb[1], kb[2], { top: true })
    }
    const r = P(0, rise + 0.17, 0); stills.box(t.tiles, alongX ? (L + end) * 2 : 0.3, 0.16, alongX ? 0.3 : (L + end) * 2, r[0], r[1], r[2], { top: true, round: 0.06 })
    if (W * D > 30 && level.canPlace('chimney_stone')) { const c = P(L * 0.5, rise * 0.45, half * 0.42); level.place('chimney_stone', c[0], c[1] - 0.6, c[2], 0, { top: true, far: 260 }) }
  }
}
/** Land beyond the map: fields with trees round a village, towers round a city. */
function beyond(level: Level, t: Town, rng: Rng) {
  const { stills, origin: o, size } = level, y = o.y - Math.max(0.03, t.kerb + 0.02), R = 260, C = level.cell, x0 = o.x - size.w / 2 - C, x1 = o.x + size.w / 2 + C, z0 = o.z - size.d / 2 - C, z1 = o.z + size.d / 2 + C, S = stills.sheet(t.land, -1, false, false), F = level.shell.boxes, inside = (x: number, z: number, m: number) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m
  S.slab(x0 - R, z0 - R, x1 + R, z1 + R, y - 0.01, true); F.push({ x0: x0 - R, z0: z0 - R, x1: x1 + R, z1: z1 + R, y0: y - 1, y1: y, what: 'floor' })
  if (t.kind === 'city') {
    const G: Surf['windows'] = [14, 8, 0.036, 0.0625, 0.46, 0.39], B: Surf['windows'] = [6, 6, 0, 0, 0.36, 0.35], day: Surf[] = [{ map: 'facade_glass', tile: 26, rough: 0.25, windows: G }, { map: 'facade_brick', tile: 18, windows: B }, { map: 'facade_brick', tile: 18, tint: '#c8d0dc', windows: B }]
    for (let i = 0; i < 90; i++) { const a = rng.range(0, 6.283), r = rng.range(20, 210), x = o.x + Math.sin(a) * (size.w / 2 + r), z = o.z + Math.cos(a) * (size.d / 2 + r), w = rng.range(14, 26), d = rng.range(14, 26), hh = rng.range(16, 34) + (r > 60 ? rng.range(0, 1) ** 2 * 80 : 0); if (inside(x, z, Math.max(w, d) / 2 + 9)) continue; const surf = rng.pick(day); stills.box(surf, Math.round(w / 3) * 3, hh, Math.round(d / 3) * 3, x, y + hh / 2, z, { far: 1500, round: 0 }); stills.box({ map: 'concrete', tint: '#77797c' }, Math.round(w / 3) * 3 + 0.6, 0.8, Math.round(d / 3) * 3 + 0.6, x, y + hh + 0.3, z, { far: 1500, round: 0 }) }
  } else for (let i = 0; i < 150; i++) { const a = rng.range(0, 6.283), r = 5 + rng.range(0, 1) ** 0.7 * 110, x = o.x + Math.sin(a) * (size.w / 2 + r), z = o.z + Math.cos(a) * (size.d / 2 + r); if (inside(x, z, 3)) continue; const n = rng.pick((i % 4 === 3 ? ['bush_1', 'bush_3', 'bush_4'] : ['tree_oak_1', 'tree_beech_2', 'tree_oak_2', 'tree_beech_1']).filter((q) => level.canPlace(q)).concat('')); if (n) level.place(n, x, y - 0.05, z, rng.range(0, 6), { scale: rng.range(0.85, 1.35), far: 700 }) }
}
