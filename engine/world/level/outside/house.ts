// A level seen from the land it stands on: walls, roofs, windows and doors as a house of its kind has them. It is made once, from the plan of the level and from what stands in it.
import { Color, MeshStandardMaterial, Vector3, type Mesh } from 'three'
import type { Game } from '../../../game'
import { Entity } from '../../../core/entity'
import { clamp, Rng } from '../../../core/math'
import type { Lamp } from '../../../render/renderer'
import { Body } from '../../../physics/physics'
import { cutHoles, SOLID, type Hole } from '../lattice'
import type { Level } from '../level'
import { DIRS } from '../map'
import { Stills } from '../mesh'
import { wallFace } from '../shell'
import type { LevelThing } from '../things'
import { CHIMNEY, chimneys, lantern, machines, towers } from './extras'
import { doorway, place, trimmed, windowed, type Front, type Pane } from './fronts'
import { lookOf, type Look, type OutsideOptions } from './looks'
import { farMaterial, Panes } from './panes'
import { flatRoof, pitched, raise, rowsOf, seamed, steepness, type Built, type RoofLook } from './roof'
import { facesOf, type V3 } from './solid'
import { Stuff } from './stuff'
import { boxesOf, outline, pieces, planOf, wingsOf, type Box, type Plan, type Wing } from './wings'

/** So deep walls go into the ground. */
const FOOT = 0.5
/** From so many metres on one shape of plain colours stands there, and from so near one looks into the rooms. */
const FAR: Record<string, [far: number, room: number, windows: number]> = { low: [46, 11, 4], medium: [66, 17, 7], high: [85, 24, 12], ultra: [110, 30, 16] }
export class Outside {
  readonly g: Game; readonly stills: Stills; readonly stuff: Stuff; readonly look: Look; readonly rng: Rng; readonly wear: number
  /** What stands under a roof, storey by storey: how high its walls go there, by square of the lattice. */ readonly tops: Float64Array[] = []; readonly plans: Plan[] = []; readonly fronts: Front[] = []; roofs: Built[] = []
  /** Glass, lamps at doors, chimneys with a fire below them. */ readonly panes: Pane[] = []; readonly lamps: { at: V3; n: V3; hang: boolean; main: boolean }[] = []; readonly smokes: { at: V3; thing: LevelThing; fx?: any }[] = []
  /** The glass of lamps. */ readonly glow = new MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffb765', emissiveIntensity: 0, roughness: 0.3 })
  private bodies: Entity[] = []; private boxes: { x: number; y: number; z: number; w: number; h: number; d: number; round?: boolean }[] = []; private decks: { b: Box; y: number }[] = []; private porches: { w: Wing; L: RoofLook }[] = []
  private glass?: Panes; private distant?: Mesh; private readonly shine = { value: 0 }; private lights: { l: Lamp; power: number; main: boolean }[] = []; private beams: { l: Lamp; pane: number }[] = []; private turn = 0; private lit: Color[] = []; /** @internal Its rooms are drawn by the level's own light. */ mine = 0
  get roof() { return this.look.roof } get gable() { return this.look.gable }
  constructor(readonly l: Level, readonly o: OutsideOptions) {
    const { g, stills: { surfaces: S } } = l; this.g = g; this.wear = l.wear; this.rng = new Rng(`${o.seed ?? l.seed}/outside`); this.stills = new Stills(g, S, 'outside'); this.stuff = new Stuff(this.stills); this.look = lookOf(l.o.style ?? 'dungeon', o, l.wear, this.rng, (s) => S.has(s), l.skin.wall[l.skin.wall.length - 1].s); this.glow.name = 'lamp glass'
    if (g.fx && !g.fx.system.recipes.has('_chimney')) g.fx.system.define('_chimney', CHIMNEY as any, true); this.heights(); this.walls(); this.cover(); this.shed(); this.solid(); this.distant = this.stuff.far(farMaterial(this.shine), this.panes, (p) => this.lightOf(p.room)); this.stills.finish(); g.scene.add(this.stills.root)
    if (this.panes.length) { this.glass = new Panes(g, this.panes, l.skin.tall); g.scene.add(this.glass.mesh); this.brighten(true) } if (this.distant) { this.distant.visible = false; g.scene.add(this.distant) }
  }
  // ---- what the plan says ----
  /** Works out what lies under a roof and how high the walls go there. Rooms much higher than the others rise out of the house. */
  private heights() {
    const { l } = this, { shell } = l, N = shell.lattices[0].N, M = shell.lattices[0].M, last = shell.lattices.length - 1, talls = l.rooms.filter((r) => r.floor === last && !r.outside), area = talls.reduce((n, r) => n + r.cells.length, 0); let base = shell.skin.tall, sum = 0
    for (const r of [...talls].sort((a, b) => l.tallOf(a) - l.tallOf(b))) { sum += r.cells.length; if (sum > area * 0.6) { base = l.tallOf(r); break } } base = Math.max(...talls.map((r) => l.tallOf(r)).filter((t) => t <= base + 0.9), shell.skin.door.h + 0.3)
    shell.lattices.forEach((L, f) => {
      const y = l.origin.y + f * shell.rise, top = new Float64Array(N * M).fill(NaN), from = new Int8Array(N * M), queue: number[] = []
      for (let k = 0; k < N * M; k++) if (L.kind[k] > SOLID) { const r = L.room[k] >= 0 ? l.rooms[L.room[k]] : undefined; from[k] = r?.outside ? 2 : 1; queue.push(k); if (from[k] === 1) top[k] = f === last ? r && l.tallOf(r) > base + 0.9 ? l.tallOf(r) : base : shell.rise }
      for (let i = 0; i < queue.length; i++) { const k = queue[i], x = k % N; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = k + b * N + a; if ((!a && !b) || x + a < 0 || x + a >= N || q < 0 || q >= N * M || L.kind[q] !== SOLID) continue; if (!from[q]) { from[q] = from[k]; queue.push(q); if (from[k] === 1) top[q] = top[k] } else if (from[q] === 1 && from[k] === 1 && L.kind[k] !== SOLID) top[q] = Math.max(top[q], top[k]) } }
      for (let k = 0; k < N * M; k++) if (top[k] === top[k]) top[k] = Math.round((y + top[k]) * 1000) / 1000; this.tops.push(top)
    })
    this.tops.forEach((t, f) => { const L = shell.lattices[f], up = this.tops[f + 1], over = new Uint8Array(t.length); if (up) for (let k = 0; k < t.length; k++) if (up[k] === up[k] && t[k] === t[k]) over[k] = 1; this.plans.push(planOf(L.xs, L.zs, t, over)) })
  }
  private there = (P: Plan) => (k: number) => P.top[k] === P.top[k]
  private topAt(P: Plan, x: number, z: number) { const i = P.xs.findIndex((v) => v > x) - 1, j = P.zs.findIndex((v) => v > z) - 1; return i < 0 || j < 0 ? NaN : P.top[j * P.nx + i] }
  /** The room behind a wall. */
  behind(r: Front, s: number) { const { l } = this, d = l.skin.thick + l.cell * 0.3, p = place(r, s, r.y + 0.1, -d); return l.under(p, r.f)?.room?.id ?? -1 }
  /** Height of the ground beside the house. */
  ground(x: number, z: number) { const { g, l } = this, h = g.physics.ray([x, l.origin.y + 1.2, z], { x: 0, y: -1, z: 0 }, { max: 9 }); return h ? h.point.y : g.terrainHeight?.(x, z) ?? l.origin.y - 0.04 }

  // ---- walls ----
  private walls() {
    const { l, look: K, stuff } = this, { shell } = l
    this.plans.forEach((P, f) => {
      const y = l.origin.y + f * shell.rise, on = this.there(P), S = l.read.storeys[f], runs = outline(P, on, (off, own) => off >= 0 && on(off) ? P.top[off] < P.top[own] - 0.01 && !P.over[off] ? `s${P.top[off]}` : false : `w${P.top[own]}`)
      for (const r of runs) { const step = r.by[0] === 's', v = +r.by.slice(1), y1 = step ? this.topAt(P, r.x + r.dx * r.len / 2 - r.nx * 0.01, r.z + r.dz * r.len / 2 - r.nz * 0.01) : v, deep = !step && !f ? Math.min(0, ...[0.05, 0.35, 0.65, 0.95].map((t) => this.ground(r.x + r.dx * r.len * t + r.nx * 0.2, r.z + r.dz * r.len * t + r.nz * 0.2) - y)) : 0; this.fronts.push({ ...r, f, y, step, y0: step ? v : f ? y : y + Math.max(-4, deep) - FOOT, y1 }) }
      const mine = this.fronts.filter((r) => r.f === f && !r.step); cutHoles(mine, S.cells, shell.skin.thick, (c) => { const q = shell.opening(c); return q && c.ch !== '%' ? { w: q.w, y0: y + (q.sill ?? 0), y1: y + q.h, top: q.top } : null })
    })
    const blind = new Set<Hole>(), ways: { r: Front; h: Hole }[] = []; if (!l.skin.pieces) for (const r of this.fronts) if (!r.step) for (const h of this.blanks(r)) blind.add(h)
    if (l.skin.pieces) { for (const r of this.fronts) for (const h of r.holes) if (h.cell?.kind === 'window') this.panes.push({ at: place(r, (h.s0 + h.s1) / 2, (h.y0 + h.y1) / 2, -l.skin.thick / 2), n: [r.nx, 0, r.nz], w: (h.s1 - h.s0) / 2, h: (h.y1 - h.y0) / 2, up: (h.y0 + h.y1) / 2 - r.y, room: this.behind(r, (h.s0 + h.s1) / 2) }); return }
    for (const r of this.fronts) {
      const main = r.f && K.upper ? K.upper : K.main; wallFace(stuff.sheet(main), r, 0, r.len, r.y0, r.y1, 0, r.holes)
      if (!r.f && !r.step && K.base) { wallFace(stuff.sheet(K.base), r, r.left === 'in' ? 0.05 : r.left === 'out' ? -0.05 : 0, r.len + (r.right === 'in' ? -0.05 : r.right === 'out' ? 0.05 : 0), r.y0, r.y + K.foot, 0.05, r.holes); let from: number | undefined; for (const h of [...r.holes.filter((h) => h.y0 < r.y + K.foot), undefined]) { if ((h ? h.s0 : r.len) - (from ?? 0) > 0.02) stuff.sweep(K.base, r, [[-0.01, r.y + K.foot + 0.04], [0.05, r.y + K.foot - 0.01]], { left: from, right: h ? r.len - h.s0 : undefined }); from = h?.s1 } }
      trimmed(this, r); for (const h of r.holes) if (h.cell?.kind === 'door' || h.cell?.kind === 'arch') ways.push({ r, h }); else windowed(this, r, h, blind.has(h))
    }
    // The way in: a door of the lowest storey that one sees from the front, into the room that leads on to most others.
    const rank = ({ r, h }: { r: Front; h: Hole }) => (r.f ? -50 : 0) + (r.nz > 0 ? 3 : 0) + Math.min(4, l.rooms[this.behind(r, (h.s0 + h.s1) / 2)]?.next.length ?? 0) + (h.cell.kind === 'arch' ? -1 : 0), main = ways.filter(({ r }) => !r.f).sort((a, b) => rank(b) - rank(a))[0]
    for (const w of ways) { const roof = doorway(this, w.r, w.h, w === main); if (roof && this.roof.form !== 'flat') { const R = this.roof; this.porches.push({ w: roof, L: { ...R, form: 'gables', pitch: clamp(R.pitch, 0.45, 0.85), low: 0.3, high: 1.5, thick: Math.min(0.13, R.thick), eave: 0.2, verge: 0.2, rafters: undefined, gutter: undefined, ridge: R.ridge === 'roll' ? 'none' : R.ridge } }) } else if (roof) this.canopy(roof) }
    this.main = main && { r: main.r, s: (main.h.s0 + main.h.s1) / 2, y: main.h.y1 }
  }
  private main?: { r: Front; s: number; y: number }
  /** Where a long wall has no window: one that is shut, walled up, or only a slit, as every old house has some. */
  private blanks(r: Front): Hole[] {
    const { look: K, l: { skin: { window: W } } } = this, out: Hole[] = []; if (K.blank === 'none') return out; const slit = K.blank === 'slit', w = slit ? 0.17 : Math.min(W.w, 1.5), y0 = slit ? r.y + 1.3 : r.y + (W.sill ?? 0.9), y1 = slit ? r.y + 2.45 : r.y + W.h; let a = 0; if (y1 > r.y1 - 0.15) return out
    for (const h of [...r.holes, undefined]) { const b = h ? h.s0 : r.len, free = b - a, n = Math.floor((free - 1.3) / (w + (slit ? 3.2 : 1.9))); for (let i = 0; i < n; i++) { const s = a + free * (i + 0.5) / n; out.push({ s0: s - w / 2, s1: s + w / 2, y0, y1, top: 'flat', cell: undefined as any }) } a = h ? h.s1 : a } r.holes.push(...out); r.holes.sort((p, q) => p.s0 - q.s0); return out
  }
  /** A flat roof over a door, held by two rods. */
  private canopy(w: Wing) { const { stuff, look: K } = this, y = w.y, wall = w.by.indexOf('wall'), [ox, oz] = DIRS[(wall + 2) % 4], T = { top: true }; stuff.box(K.trim, w.x1 - w.x0, 0.12, w.z1 - w.z0, (w.x0 + w.x1) / 2, y + 0.06, (w.z0 + w.z1) / 2, T); for (const e of [-0.42, 0.42]) { const x = (w.x0 + w.x1) / 2 + (oz ? e * (w.x1 - w.x0) : 0), z = (w.z0 + w.z1) / 2 + (ox ? e * (w.z1 - w.z0) : 0), d = (ox ? w.x1 - w.x0 : w.z1 - w.z0) / 2; stuff.tube(this.roof.valley, [x - ox * d, y + 0.75, z - oz * d], [x + ox * d * 0.7, y + 0.1, z + oz * d * 0.7], 0.014, { ...T, sides: 5 }) } this.boxes.push({ x: (w.x0 + w.x1) / 2, y: y + 0.06, z: (w.z0 + w.z1) / 2, w: w.x1 - w.x0, h: 0.12, d: w.z1 - w.z0 }) }

  // ---- roofs ----
  private cover() {
    const { l, look: K, rng } = this, R = K.roof, flat = R.form === 'flat', last = this.plans.length - 1, wings: Wing[] = [], top = Math.max(...this.tops[last].filter((t) => t === t))
    this.plans.forEach((P, f) => {
      const on = this.there(P), free = (k: number) => on(k) && !P.over[k], levels = [...new Set([...P.top].filter((_, k) => free(k)))].sort((a, b) => a - b), low = levels[0]
      // A door upstairs that leads out on to a roof: that one is a terrace.
      const deck = (m: Uint8Array) => f < last && this.fronts.some((r) => r.f === f + 1 && r.holes.some((h) => { if (h.cell?.kind !== 'door' && h.cell?.kind !== 'arch') return false; const p = place(r, (h.s0 + h.s1) / 2, 0, 0.3), i = P.xs.findIndex((v) => v > p[0]) - 1, j = P.zs.findIndex((v) => v > p[2]) - 1; return m[j * P.nx + i] === 1 }))
      for (const t of levels) for (const m of pieces(P, (k) => free(k) && (P.top[k] === t || !flat && t === low && f === last))) {
        const is = (k: number) => m[k] === 1; if (flat || deck(m)) { const b = boxesOf(P, is), y = f < last && !flat ? l.origin.y + (f + 1) * l.shell.rise - 0.02 : t; flatRoof(this, P, is, y, b, flat ? undefined : 0.9); this.decks.push(...b.map((b) => ({ b, y }))); if (flat) machines(this, P, is, y, b) } else wings.push(...wingsOf(P, m, t, { lean: f === last ? 0 : 5, rng }).flatMap((w) => rowsOf(w, R)))
      }
    })
    const high = (w: Wing) => Math.min(R.high, w.y < top - 1.5 && w.by.includes('wall') ? 1.25 : Math.max(2.4, (w.y - l.origin.y) * R.hat)); const steep = steepness(wings, R, high); this.roofs = wings.map((w) => raise(w, R, high(w), high(w) < 1.3 ? undefined : steep))
    if (!flat) this.lively(top); this.roofs.push(...this.porches.map(({ w, L }) => raise(w, L)))
    seamed(this, pitched(this, this.roofs)); chimneys(this); if (K.towers) { const c = this.fronts.filter((r) => !r.f && !r.step && r.right === 'out' && r.len > 3).map((r) => ({ x: r.x + r.dx * r.len, z: r.z + r.dz * r.len, y0: r.y0, y1: Math.max(r.y1, this.wallTop(r.x + r.dx * (r.len - 0.1) - r.nx * 0.1, r.z + r.dz * (r.len - 0.1) - r.nz * 0.1)) })); towers(this, c.filter((c) => !this.fronts.some((r) => !r.f && r.holes.some((h) => h.cell?.kind !== 'window' && h.cell && Math.hypot(place(r, (h.s0 + h.s1) / 2, 0, 0)[0] - c.x, place(r, (h.s0 + h.s1) / 2, 0, 0)[2] - c.z) < 3)))) }
  }
  private wallTop(x: number, z: number) { let y = -Infinity; for (const P of this.plans) { const t = this.topAt(P, x, z); if (t === t) y = Math.max(y, t) } return y }
  /** A long plain roof gets a gable over the way in, or dormers. */
  private lively(top: number) {
    const { rng, look: K } = this, R = K.roof, main = this.roofs.filter((b) => b.w.rank === 0 && b.w.lean === undefined && b.w.y > top - 0.1 && (b.w.axis ? b.w.z1 - b.w.z0 : b.w.x1 - b.w.x0) > 8 && b.rise > 1.7 && R.form !== 'vault'), arms = this.roofs.filter((b) => b.w.rank === 1).length; let n = 0
    for (const b of main) {
      const { w } = b, len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, span = w.axis ? w.x1 - w.x0 : w.z1 - w.z0, from = w.axis ? w.z0 : w.x0, line = (e: number) => e === 0 ? w.z0 : e === 1 ? w.x1 : e === 2 ? w.z1 : w.x0, sides = (w.axis ? [1, 3] : [2, 0]).filter((e) => w.by[e] === 'open'), free = (e: number, s: number, half: number) => { const p = at(e, s, 0.3); const m = R.form === 'hips' ? span * 0.36 : R.form === 'half' ? 1 : 0.5; return s - half > from + m && s + half < from + len - m && !this.roofs.some((q) => q !== b && p[0] > q.w.x0 - half - 0.3 && p[0] < q.w.x1 + half + 0.3 && p[2] > q.w.z0 - half - 0.3 && p[2] < q.w.z1 + half + 0.3) }
      const at = (e: number, s: number, d: number): V3 => w.axis ? [line(e) - DIRS[e][0] * d, 0, s] : [s, 0, line(e) - DIRS[e][1] * d], add = (e: number, s: number, wide: number, d: number, y: number, foot?: number) => { const p = at(e, s, d), q = at(e, s, Math.min(span / 2, d + (y - w.y) / b.pitch + wide * 0.5 * b.pitch / Math.max(0.3, b.pitch) + 1.2)), half = wide / 2, box: Wing = { x0: Math.min(p[0], q[0]) - (w.axis ? 0 : half), x1: Math.max(p[0], q[0]) + (w.axis ? 0 : half), z0: Math.min(p[2], q[2]) - (w.axis ? half : 0), z1: Math.max(p[2], q[2]) + (w.axis ? half : 0), y, axis: w.axis ? 0 : 1, rank: 2, by: [0, 1, 2, 3].map((k) => k === (e + 2) % 4 ? 'house' : 'open') }; const small = foot !== undefined, L: RoofLook = small ? { ...R, form: 'gables', high: 1.4, pitch: clamp(R.pitch, 0.6, 1.1), low: 0.4, thick: Math.min(R.thick, 0.24), eave: 0.14, verge: 0.16, rafters: undefined, gutter: undefined } : { ...R, form: R.form === 'hips' ? 'gables' : R.form }; const built = raise(box, L, small ? 1.4 : Math.min(b.rise * 0.94, R.high)); built.foot = foot; built.front = e; this.roofs.push(built); n++; return built }
      const door = this.main && !this.main.r.f ? place(this.main.r, this.main.s, 0, 0) : undefined, front = door ? sides.find((e) => Math.abs((w.axis ? door[0] : door[2]) - line(e)) < 1) ?? sides[0] : sides[0]; if (front === undefined) continue
      const s0 = door && Math.abs((w.axis ? door[0] : door[2]) - line(front)) < 1 ? w.axis ? door[2] : door[0] : from + len * rng.pick([0.3, 0.7]); let left = K.dormers
      if (R.form !== 'hips' ? rng.chance(arms ? 0.3 : 0.75) : rng.chance(0.5)) { const wide = clamp(span * rng.range(0.42, 0.55), 2.8, 4.8), s = clamp(s0, from + wide / 2 + 0.7, from + len - wide / 2 - 0.7); if (free(front, s, wide / 2)) { add(front, s, wide, 0, w.y); left-- } }
      if (b.rise > 2.2) for (const e of [front, ...sides.filter((e) => e !== front)]) { const m = Math.max(1, Math.floor(len / 4.2)); for (let i = 0; i < m && left > 0; i++) { const s = from + len * (i + 0.5) / m, d = 0.75, foot = w.y; if (!free(e, s, 0.75)) continue; add(e, s, 1.35, d, w.y + d * b.pitch + b.thick + 1.12, foot); left-- } if (left <= 0) break }
    } void n
  }
  /** Height of a flat roof over a place, -Infinity beside it. */
  deck(x: number, z: number) { let h = -Infinity; for (const { b, y } of this.decks) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) h = Math.max(h, y); return h }
  /** A window in a gable or a dormer. */
  eye(at: V3, n: V3, w: number, h: number, round: boolean) { const { look: K, stuff } = this, t: V3 = [n[2], 0, -n[0]], y = at[1], T = { top: true }, P = (a: number, v: number, d: number): V3 => [at[0] + t[0] * a + n[0] * d, y + v, at[2] + t[2] * a + n[2] * d], s = K.casing === 'stone' ? K.stone : K.casing === 'timber' ? K.beam! : K.trim, yaw = Math.atan2(n[0], n[2]); this.panes.push({ at: P(0, 0, 0.012), n, w, h, up: 1.3, room: -1, attic: true, round })
    if (round) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832; stuff.beam(s, P(Math.sin(a) * (w + 0.05), Math.cos(a) * (w + 0.05), 0.025), P(Math.sin(b) * (w + 0.05), Math.cos(b) * (w + 0.05), 0.025), 0.12, 0.09, n, T) } stuff.box(K.frame, w * 2, 0.035, 0.03, ...P(0, 0, 0.03), { ...T, yaw }); stuff.box(K.frame, 0.035, w * 2, 0.03, ...P(0, 0, 0.03), { ...T, yaw }); return }
    for (const e of [-1, 1]) stuff.box(s, 0.085, h * 2 + 0.08, 0.06, ...P(e * (w + 0.03), 0, 0.03), { ...T, yaw }); stuff.box(s, w * 2 + 0.24, 0.1, 0.07, ...P(0, h + 0.04, 0.035), { ...T, yaw }); stuff.box(s, w * 2 + 0.26, 0.06, 0.12, ...P(0, -h - 0.03, 0.055), { ...T, yaw }); stuff.box(K.frame, 0.035, h * 2, 0.03, ...P(0, 0, 0.025), { ...T, yaw }); stuff.box(K.frame, w * 2, 0.035, 0.03, ...P(0, h * 0.15, 0.025), { ...T, yaw })
  }

  // ---- what is solid ----
  /** Something solid on a wall. */
  block(r: Front, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number) { const a = place(r, s0, y0, d0), b = place(r, s1, y1, d1); this.boxes.push({ x: (a[0] + b[0]) / 2, y: (y0 + y1) / 2, z: (a[2] + b[2]) / 2, w: Math.abs(b[0] - a[0]), h: y1 - y0, d: Math.abs(b[2] - a[2]) }) }
  block4(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) { this.boxes.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, d: z1 - z0 }) }
  drum(x: number, z: number, r: number, y0: number, y1: number) { this.boxes.push({ x, y: (y0 + y1) / 2, z, w: r * 2, h: y1 - y0, d: r * 2, round: true }) }
  /** One can stand on the roof, and nothing flies through it. */
  private solid() {
    const { g } = this, R = g.physics.R, make = (name: string, list: any[], surface: string) => { list = list.filter((d) => !!d); if (!list.length) return; const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name, data: { surface } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.9 }, list); this.bodies.push(e); return e }
    this.lid = make('roof', [...this.roofs.map((b) => { const p: number[] = []; for (const f of facesOf([...b.skin, { n: [0, -1, 0] as V3, d: -((b.foot ?? b.w.y) - 0.3), tag: 'in' }])) for (const q of f.p) p.push(...q); return p.length > 11 ? R.ColliderDesc.convexHull(new Float32Array(p)) : null }), ...this.decks.map(({ b, y }) => R.ColliderDesc.cuboid((b.x1 - b.x0) / 2, 0.1, (b.z1 - b.z0) / 2).setTranslation((b.x0 + b.x1) / 2, y - 0.08, (b.z0 + b.z1) / 2))], this.roof.thick > 0.28 ? 'grass' : 'stone')
    make('outside', this.boxes.map((b) => (b.round ? R.ColliderDesc.cylinder(b.h / 2, b.w / 2) : R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)).setTranslation(b.x, b.y, b.z)), 'stone')
  }
  /** What stands on it goes with it when a camera looks in from above. */ lid?: Entity

  // ---- light ----
  private shed() {
    const { g, look: K } = this; for (const q of this.lamps) { const at = lantern(this, q.at, q.n, q.hang), l = g.light({ pos: [at[0], at[1], at[2]], color: K.lamp === 'bulkhead' ? '#ffdcae' : '#ffb765', power: 0, range: q.main ? 10 : 7, flicker: K.lamp === 'torch' ? 0.3 : 0, glow: true }); l._looks = true; this.lights.push({ l, power: q.main ? 1.15 : 0.7, main: q.main }) }
  }
  /** What the lamps of a room make of its windows. */
  private lightOf(room: number): Color {
    const c = new Color(0, 0, 0), { l } = this; if (room < 0) return c.setRGB(0.5, 0.3, 0.14).multiplyScalar(this.rng.chance(0) ? 0 : 0.8); const r = l.rooms[room]; let sum = 0; for (const q of l.lamps) if (q.room === room && q.on && !q.backup && !q.always && q.power > 0) { const p = q.power * (q.down ? 0.7 : 1); sum += p; c.r += q.color.r * p; c.g += q.color.g * p; c.b += q.color.b * p } if (!sum) return c.setRGB(0, 0, 0)
    const k = clamp(sum * 3 / Math.max(8, r.cells.length * l.cell * l.cell) ** 0.75, 0.3, 1.25); return c.multiplyScalar(k / sum)
  }
  /** Lamps that somebody has put out leave their windows dark. */
  private brighten(all = false) { this.panes.forEach((p, i) => { if (!all && (i + this.turn) % 8) return; const c = this.lightOf(p.room), was = this.lit[i]; if (was && Math.abs(was.r - c.r) + Math.abs(was.g - c.g) + Math.abs(was.b - c.b) < 0.02) return; this.lit[i] = c; this.glass!.light(i, c) }) }
  /** What is seen of it, for the eyes of this picture. above: somebody looks into it from there. mine: its own light falls on its rooms. */
  frame(eyes: Vector3[], above: boolean, mine: boolean, dt: number) {
    const { g, l } = this, q = g.render.quality, [far, room, most] = FAR[q.name] ?? FAR.high, zoom = 60 / Math.max(10, g.render.rigs[0].three.fov) * q.view, d = Math.min(...eyes.map((e) => l.distanceTo(e))), off = d > far * zoom, dark = g.sky?.now?.dark ?? 0, on = Math.min(1, Math.max(0, l.power)); this.turn++
    this.stills.root.visible = !off; if (this.glass) this.glass.mesh.visible = !off; if (this.distant) this.distant.visible = off; this.shine.value = on * (0.06 + 0.94 * dark); this.glow.emissiveIntensity = 3.2 * on * clamp(dark * 1.6 - 0.12); if (!off) this.stills.frame(eyes, above, null, zoom)
    this.mine = clamp(this.mine + (mine ? dt : -dt) * 3); if (this.glass) { this.glass.house.x = this.mine; this.glass.house.y = room * zoom; this.glass.sun.x = on * (0.1 + 0.9 * dark); this.glass.sun.y = 0.62 - 0.44 * dark; if (!off) this.brighten() }
    const night = on * clamp(dark * 1.5 - 0.1); for (const { l, power } of this.lights) l.power = d < 70 ? power * night : 0
    // The light of its rooms falls out of the windows nearest to somebody.
    if (night > 0.02 && d < 34) { if (!this.beams.length) this.cast(most); for (const b of this.beams) { const c = this.lit[b.pane], k = c ? Math.max(c.r, c.g, c.b) : 0; b.l.power = k * night * 0.32; if (k > 0) b.l.color.copy(c).multiplyScalar(1 / k) } } else for (const b of this.beams) b.l.power = 0
    for (const s of this.smokes) { const lamp = s.thing.lamp, burns = s.thing.here && (!lamp || lamp.on && lamp.power > 0) && Math.min(...eyes.map((e) => Math.hypot(e.x - s.at[0], e.z - s.at[2]))) < 130; if (burns && !s.fx) s.fx = g.fx?.('_chimney', s.at, { sfx: false, light: false, shake: false }); else if (!burns && s.fx) { s.fx.stop(); s.fx = undefined } }
  }
  private cast(most: number) {
    const { g, l } = this, list = this.panes.map((p, i) => ({ p, i })).filter(({ p }) => !p.attic && p.at[1] - l.origin.y < 6).sort((a, b) => b.p.w * b.p.h - a.p.w * a.p.h).slice(0, g.render.gpu.card.kind === 'webgl2' ? Math.min(4, most) : most)
    for (const { p, i } of list) { const deep = 1.7, x = g.light({ pos: [p.at[0] - p.n[0] * deep, p.at[1] - p.up + Math.max(p.up + 0.35, 2.15), p.at[2] - p.n[2] * deep], toward: new Vector3(p.n[0], 0, p.n[2]), cone: 2.9, power: 0, range: 15 }); x.dir.set(p.n[0], 0, p.n[2]); x._looks = true; const t: V3 = [Math.abs(p.n[2]) * p.w, p.h, Math.abs(p.n[0]) * p.w]; x.pane = { min: new Vector3(p.at[0] - t[0], p.at[1] - t[1], p.at[2] - t[2]), max: new Vector3(p.at[0] + t[0], p.at[1] + t[1], p.at[2] + t[2]), deep }; this.beams.push({ l: x, pane: i }) }
  }
  /** Openings through which an eye outside may look into the rooms. */
  ways(): { x: number; z: number; nx: number; nz: number; w: number; room: number; door: boolean }[] { return this.seen ??= this.fronts.filter((r) => !r.step).flatMap((r) => r.holes.filter((h) => h.cell).map((h) => { const p = place(r, (h.s0 + h.s1) / 2, 0, 0); return { x: p[0], z: p[2], nx: r.nx, nz: r.nz, w: (h.s1 - h.s0) / 2, room: this.behind(r, (h.s0 + h.s1) / 2), door: h.cell.kind !== 'window' } })) }
  private seen?: ReturnType<Outside['ways']>
  /** How near a window has to be for its room to be drawn. */ get reach() { const { quality } = this.g.render; return (FAR[quality.name] ?? FAR.high)[1] * quality.view }
  dispose() { this.stills.dispose(); this.glass?.dispose(); this.glow.dispose(); if (this.distant) { this.distant.removeFromParent(); this.distant.geometry.dispose(); (this.distant.material as MeshStandardMaterial).dispose() } for (const { l } of [...this.lights, ...this.beams]) l.remove(); for (const s of this.smokes) s.fx?.stop(); for (const e of this.bodies) e.remove() }
}
