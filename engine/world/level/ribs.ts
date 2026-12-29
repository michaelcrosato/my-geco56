// What gives a room its rhythm: pillars in halls, posts along the walls, and ribs or beams that cross the ceiling between them.
import { Color, CylinderGeometry, type BufferGeometry } from 'three'
import type { LevelRoom } from './map'
import { FLOOR, POOL, SOLID, type Lattice } from './lattice'
import { Sheet } from './mesh'
import type { Shell } from './shell'
import type { Surf } from './surface'

/** Metres that are left of a pillar when it is seen from above. */
export const STUMP = 0.95
/** Freshly cut stone is lighter. */
const CUT = new Color(2.1, 2.05, 1.95)
export interface Post { s: Surf; w: number; d: number; base?: number; cap?: number }
export interface Ribs {
  s: Surf; kind: 'beam' | 'arch'; /** Width and height of the beam. */ w: number; h: number; /** Cells from one to the next. */ every: number
  /** Cross each other instead of all lying the short way. */ both?: boolean; /** Longest span in metres. */ max?: number
  /** Posts against the walls below their ends: width, depth. */ post?: Post; /** How far posts stand off the wall and beams hang below the ceiling, where rock bulges. */ inset?: number; drop?: number
  /** Pillars in halls: half width, round or square, cells between them. */ pillar?: { s: Surf; r: number; round?: boolean; every: number; base?: number; cap?: number }
}
interface Line { x0: number; z0: number; x1: number; z1: number; room: number; /** What each end meets. */ a: 'wall' | 'pillar' | 'none'; b: 'wall' | 'pillar' | 'none' }

/** The shape of a stone rib that curves up from its feet, w wide, for a span. Feet at height 0, ceiling at top. */
function archRib(span: number, w: number, h: number, top: number, tile: number, foot: number): BufferGeometry {
  const S = new Sheet(tile), n = 10, half = span / 2 - foot, reach = Math.min(half, Math.max(1, top * 0.8)), rise = top - h, under: [number, number][] = [[-span / 2, 0]]
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; under.push([-half + reach * (1 - Math.cos(a)), rise * Math.sin(a)]) } const all = [...under, ...under.slice().reverse().map(([x, y]) => [-x, y] as [number, number])]; let u = 0
  for (let i = 0; i + 1 < all.length; i++) {
    const [x0, y0] = all[i], [x1, y1] = all[i + 1], l = Math.hypot(x1 - x0, y1 - y0); if (l < 1e-5) continue; const nx = (y1 - y0) / l, ny = -(x1 - x0) / l, z = w / 2
    S.quad([x0, y0, -z], [x1, y1, -z], [x1, y1, z], [x0, y0, z], [nx, ny, 0], [-z, u, -z, u + l, z, u + l, z, u]); u += l
    if (x1 - x0 > 1e-4) for (const s of [-1, 1]) { const f: [number, number, number][] = [[x0, y0, z * s], [x1, y1, z * s], [x1, top, z * s], [x0, top, z * s]], uv: [number, number][] = f.map(([x, y]) => [x * s, y]); if (s < 0) f.reverse(), uv.reverse(); S.quad(f[0], f[1], f[2], f[3], [0, 0, s], uv.flat() as any) }
  }
  return S.geometry()
}
const open = (L: Lattice, k: number) => L.kind[k] === FLOOR || L.kind[k] === POOL
/** Where ribs lie in one room, and where pillars hold them. Everything is on cell borders. */
function layOut(L: Lattice, r: LevelRoom, o: Ribs, cell: number): { lines: Line[]; pillars: { x: number; z: number }[] } {
  const cs = r.cells.map((c) => c.col), rs = r.cells.map((c) => c.row), c0 = Math.min(...cs), r0 = Math.min(...rs), nx = Math.max(...cs) - c0 + 1, nz = Math.max(...rs) - r0 + 1, lines: Line[] = [], pillars: { x: number; z: number }[] = [], hall = !!o.pillar && Math.min(nx, nz) >= 5 && Math.min(nx, nz) * cell > 8.9 && r.kind === 'room'
  // Borders to use along one side: in halls a few wide bays, else every so many cells, but never right beside a wall.
  const cuts = (n: number) => { const out: number[] = []; if (hall) { const bays = Math.max(2, Math.round(n / o.pillar!.every)); for (let i = 1; i < bays; i++) out.push(Math.round(i * n / bays)) } else for (let i = 1; i < n; i++) if (i % o.every === 0) out.push(i); return out }, X = (i: number) => L.xs[(c0 + 1 + i) * 3], Z = (i: number) => L.zs[(r0 + 1 + i) * 3], cx = cuts(nx), cz = cuts(nz)
  const clear = (i: number, j: number) => { const p = (c0 + 1 + i) * 3, q = (r0 + 1 + j) * 3; return [[-1, -1], [0, -1], [-1, 0], [0, 0]].every(([a, b]) => { const k = (q + b) * L.N + p + a; return open(L, k) && L.room[k] === r.id }) }
  if (hall) for (const i of cx) for (const j of cz) if (clear(i, j)) pillars.push({ x: X(i), z: Z(j) })
  const walk = (alongX: boolean, at: number, stops: number[]) => {
    const p = alongX ? (r0 + 1 + at) * 3 : (c0 + 1 + at) * 3, Q = alongX ? L.N : L.M, qs = alongX ? L.xs : L.zs, id = (d: number, q: number) => alongX ? (p + d) * L.N + q : q * L.N + p + d, ok = (q: number) => open(L, id(0, q)) && open(L, id(-1, q)) && L.room[id(0, q)] === r.id && L.room[id(-1, q)] === r.id, w = alongX ? L.zs[p] : L.xs[p]
    for (let q = 0; q < Q; q++) {
      if (!ok(q)) continue; const q0 = q; while (q < Q && ok(q)) q++; const lo = qs[q0], hi = qs[q], solid = (k: number) => k >= 0 && k < Q && L.kind[id(0, k)] === SOLID && L.kind[id(-1, k)] === SOLID
      const cut = hall ? stops.map((s) => alongX ? X(s) : Z(s)).filter((v) => v > lo + 1 && v < hi - 1 && pillars.some((t) => Math.abs((alongX ? t.x : t.z) - v) < 0.01 && Math.abs((alongX ? t.z : t.x) - w) < 0.01)) : []
      const pts = [lo, ...cut, hi]; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; if (b - a > (o.max ?? 13) || b - a < 1.5) continue; const A = i ? 'pillar' : solid(q0 - 1) ? 'wall' : 'none', B = i + 2 < pts.length ? 'pillar' : solid(q) ? 'wall' : 'none'; if (A === 'none' && B === 'none') continue; lines.push(alongX ? { x0: a, x1: b, z0: w, z1: w, room: r.id, a: A, b: B } : { x0: w, x1: w, z0: a, z1: b, room: r.id, a: A, b: B }) }
    }
  }
  // Without halls or crossing ribs, beams lie the short way of the room.
  const both = hall || o.both; if (both || nx > nz) for (const i of cx) walk(false, i, cz); if (both || nx <= nz) for (const j of cz) walk(true, j, cx); return { lines, pillars }
}
/** Puts pillars, posts and ribs into every room. Tells where the pillars stand. */
export function addRibs(shell: Shell, base: Ribs | undefined): { x: number; z: number; r: number; round: boolean; floor: number }[] {
  const { stills } = shell, shapes = new Map<string, BufferGeometry>(), out: { x: number; z: number; r: number; round: boolean; floor: number }[] = []
  for (const room of shell.read.rooms) {
    if (shell.vault(room.id)) continue; const own = shell.paint(room.id)?.ribs, q = own === false ? undefined : own ?? base; if (!q) continue; const o = q.pillar ? q : { ...q, pillar: base?.pillar ?? shell.skin.pillar }; /* wide rooms need something to hold their beams, whatever these are */ const tile = stills.surfaces.tile(o.s), P = o.pillar, tall = shell.tall(room.id), spring = tall * 0.56
    const L = shell.lattices[room.floor], y = shell.o.y0 + room.floor * shell.rise, { lines, pillars } = layOut(L, room, o, shell.skin.cell), H = o.kind === 'arch' ? spring : tall - o.h - (o.drop ?? 0)
    for (const l of lines) {
      const len = Math.hypot(l.x1 - l.x0, l.z1 - l.z0), alongX = l.x1 > l.x0, x = (l.x0 + l.x1) / 2, z = (l.z0 + l.z1) / 2, yaw = alongX ? 0 : Math.PI / 2
      if (!shell.o.ceil) { /* no roof, no beams */ } else if (o.kind === 'arch') { const foot = Math.min(0.3, len * 0.06), key = `${len.toFixed(2)} ${tall} ${o.w} ${o.h} ${tile}`; let g = shapes.get(key); if (!g) shapes.set(key, g = archRib(len, o.w, o.h, tall - spring, tile, foot)); stills.geometry(o.s, g, stills.matrix(x, y + spring, z, yaw), { room: room.id, top: true }) } else stills.box(o.s, len + 0.1, o.h, o.w, x, y + tall - (o.drop ?? 0) - o.h / 2, z, { yaw, room: room.id, top: true })
      if (shell.o.ceil) { // cameras keep out of them
        const lies = (u0: number, u1: number, v0: number) => shell.boxes.push({ what: 'eye', x0: x + (alongX ? u0 : -o.w / 2), x1: x + (alongX ? u1 : o.w / 2), z0: z + (alongX ? -o.w / 2 : u0), z1: z + (alongX ? o.w / 2 : u1), y0: y + v0, y1: y + tall })
        if (o.kind !== 'arch') lies(-len / 2, len / 2, tall - (o.drop ?? 0) - o.h); else { const foot = Math.min(0.3, len * 0.06), half = len / 2 - foot, reach = Math.min(half, Math.max(1, (tall - spring) * 0.8)), rise = tall - spring - o.h; lies(reach - half, half - reach, spring + rise); let from = len / 2; for (const a of [0.35, 0.8, 1.571]) { const to = half - reach * (1 - Math.cos(a)), low = spring + rise * Math.sin(a - 0.3); lies(to, from, low); lies(-from, -to, low); from = to } }
      }
      if (o.post) for (const [end, e] of [[l.a, -1], [l.b, 1]] as const) { if (end !== 'wall') continue; const p = o.post, put = (d: number, w: number, h: number, py: number) => { const m = e * (len / 2 - d / 2 - (o.inset ?? 0)); stills.box(p.s, alongX ? d : w, h, alongX ? w : d, x + (alongX ? m : 0), y + py, z + (alongX ? 0 : m), { room: room.id }) }; put(p.d, p.w, H, H / 2); { const m = e * (len / 2 - p.d / 2 - (o.inset ?? 0)), hx = (alongX ? p.d : p.w) / 2, hz = (alongX ? p.w : p.d) / 2, mx = x + (alongX ? m : 0), mz = z + (alongX ? 0 : m); shell.boxes.push({ what: 'eye', x0: mx - hx, x1: mx + hx, z0: mz - hz, z1: mz + hz, y0: y, y1: y + H }); shell.studs.push({ x: x + (alongX ? m : 0), z: z + (alongX ? 0 : m), hx: (alongX ? p.d + 0.24 : p.w + 0.24) / 2, hz: (alongX ? p.w + 0.24 : p.d + 0.24) / 2, floor: room.floor }) } if (p.base) put(p.d + 0.1, p.w + 0.18, p.base, p.base / 2); if (p.cap) { put(p.d + 0.06, p.w + 0.1, p.cap * 0.45, H - p.cap * 0.78); put(p.d + 0.14, p.w + 0.22, p.cap * 0.5, H - p.cap * 0.25) } }
    }
    if (P) for (const q of pillars) { pillar(shell, P, q.x, y, q.z, o.kind === 'arch' ? tall : tall - 0.02, room.id, o.kind === 'arch' ? spring : H); out.push({ ...q, r: P.r, round: !!P.round, floor: room.floor }) }
  }
  return out
}
/** One pillar from floor to ceiling, with a base and a capital at the height where the ribs begin. */
export function pillar(shell: Shell, P: NonNullable<Ribs['pillar']>, x: number, y: number, z: number, tall: number, room: number, capAt: number) {
  const { stills } = shell, w = P.r * 2, base = P.base ?? 0.5, cap = P.cap ?? 0.4, o = { room }
  // Hidden inside: its top when it is cut low, seen from above.
  if (P.round) stills.geometry(P.s, ((shell as any).stumps ??= {})[P.r] ??= new CylinderGeometry(P.r * 0.95, P.r * 0.95, 0.06, 20), stills.matrix(x, y + STUMP - 0.04, z), { ...o, tint: CUT }); else stills.box(P.s, w - 0.03, 0.06, w - 0.03, x, y + STUMP - 0.04, z, { ...o, round: 0, tint: CUT })
  if (P.round) { const g = ((shell as any).drums ??= {})[`${P.r} ${tall} ${base} ${cap} ${stills.surfaces.tile(P.s)}`] ??= roundPillar(P.r, tall, base, cap, capAt, stills.surfaces.tile(P.s)); stills.geometry(P.s, g, stills.matrix(x, y, z), o) }
  else { stills.box(P.s, w, tall, w, x, y + tall / 2, z, o); stills.box(P.s, w + 0.3, base * 0.55, w + 0.3, x, y + base * 0.275, z, o); stills.box(P.s, w + 0.14, base, w + 0.14, x, y + base / 2, z, o); stills.box(P.s, w + 0.14, cap * 0.5, w + 0.14, x, y + capAt - cap * 0.75, z, o); stills.box(P.s, w + 0.3, cap * 0.5, w + 0.3, x, y + capAt - cap * 0.25, z, o) }
}
/** A turned column: swelling base, slender shaft, spreading capital. */
function roundPillar(r: number, tall: number, base: number, cap: number, capAt: number, tile: number): BufferGeometry {
  const S = new Sheet(tile), n = 20, k = r * 0.16, out: [number, number][] = [[r + 0.18, 0], [r + 0.18, base * 0.35], [r + 0.1, base * 0.42], [r + 0.13, base * 0.6], [r + 0.03, base * 0.75], [r, base], [r - k, capAt - cap], [r - k + 0.05, capAt - cap * 0.95], [r - k + 0.05, capAt - cap * 0.85], [r + 0.02, capAt - cap * 0.6], [r + 0.2, capAt - cap * 0.25], [r + 0.2, capAt]]; if (tall > capAt + 0.05) out.push([r - k, capAt + 0.02], [r - k, tall]); let v = 0
  for (let i = 0; i + 1 < out.length; i++) { const [r0, y0] = out[i], [r1, y1] = out[i + 1], l = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = -(r1 - r0) / l; for (let j = 0; j < n; j++) { const a = j / n * 6.2832, b = (j + 1) / n * 6.2832, A = [Math.sin(a), Math.cos(a)], B = [Math.sin(b), Math.cos(b)]; S.quad([A[0] * r0, y0, A[1] * r0], [B[0] * r0, y0, B[1] * r0], [B[0] * r1, y1, B[1] * r1], [A[0] * r1, y1, A[1] * r1], [A[0] * nr, ny, A[1] * nr], [a * r, v, b * r, v, b * r, v + l, a * r, v + l], [B[0] * nr, ny, B[1] * nr]) } v += l }
  return S.geometry()
}
