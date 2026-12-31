// A level seen from the land it stands on: walls, roofs, windows and doors as a house of its kind has them. It is made once, from the plan of the level and from what stands in it.
import { Box3, BufferGeometry, CircleGeometry, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type CanvasTexture } from 'three'
import type { Game } from '../../../game'
import { Entity } from '../../../core/entity'
import { warn } from '../../../core/errors'
import { clamp, Rng } from '../../../core/math'
import type { Eye } from '../../../render/eyes'
import type { Lamp } from '../../../render/renderer'
import { CASTS } from '../../../render/sun'
import { Body } from '../../../physics/physics'
import type { Taken } from '../../plants'
import { TILES } from '../../props'
import { Glow } from '../glow'
import { LevelLamp } from '../light'
import { cutHoles, SOLID, type Hole, type Run } from '../lattice'
import type { Door } from '../doors'
import type { Level } from '../level'
import { landOf } from '../land'
import { DIRS, type LevelRoom } from '../map'
import { Stills } from '../mesh'
import { wallFace } from '../shell'
import type { LevelThing } from '../things'
import { CHIMNEY, chimneys, type Corner, lantern, machines, named, stairhead, towers } from './extras'
import { doorway, place, trimmed, windowed, type Front, type Pane } from './fronts'
import type { Look } from './looks'
import { dressed } from './orders'
import { farMaterial, Panes } from './panes'
import { aged, edgeOf, flatRoof, heightOver, pitched, raise, rowsOf, seamed, steepness, type Built, type RoofLook } from './roof'
import { dot, facesOf, lines, side, type Face, type Solid, type V3 } from './solid'
import { Stuff } from './stuff'
import { Hill } from './hill'
import { grounds } from './yard'
import { boxesOf, HOUSE, less, NONE, outline, pieces, planOf, WALL, wingsOf, YARD, type Box, type Plan, type Wing } from './wings'

const DAY = new Color('#c4d8ff').multiplyScalar(1.3), SHADE = new MeshBasicMaterial(); SHADE.name = 'shadow'
/** So deep walls go into the ground, so thick is the floor of an upper storey, and so high is the wall round a yard. */
const FOOT = 0.5, SLAB = 0.35, FENCE = 3.2
/** From so many metres on one shape of plain colours stands there; so near one looks into the rooms; and so many windows throw their light on the ground. */
const FAR: Record<string, [far: number, room: number, windows: number]> = { low: [46, 11, 4], medium: [66, 17, 7], high: [85, 24, 12], ultra: [110, 30, 16] }
/** An opening through which an eye outside looks into a room. */
interface Way { x: number; z: number; nx: number; nz: number; w: number; room: number; door: boolean }

/** Where words can be read: metres before the wall of the main door, the height of their middle, and how wide and high a board fits there. top: it goes with the roof. */
export interface Board { d: number; y: number; wide: number; high: number; top?: boolean }
/** What one house looks like, and which rooms belong to it: all, unless there are several. */
export interface Home { look: Look; seed: number | string; rooms?: Set<number> }
export class Outside {
  readonly g: Game; readonly stills: Stills; readonly stuff: Stuff; rng: Rng; readonly wear: number; look: Look
  /** What stands there, storey by storey, its walls and its roofs. While several houses are built, those of the one that is just begun. */ plans: Plan[] = []; fronts: Front[] = []; roofs: Built[] = []; decks: { b: Box; y: number }[] = []
  /** Its towers: middle and radius. */ readonly round: [x: number, z: number, r: number][] = []
  /** Bushes and boulders at the foot of its walls, which go when it goes. */ readonly planted: Taken[] = []
  /** Glass, lamps at doors, chimneys with a fire below them. */ readonly panes: Pane[] = []; readonly lamps: { at: V3; n: V3; /** Metres before the wall. */ off: number; hang: boolean; main: boolean; /** It stands on the roof, and goes with it. */ top?: boolean }[] = []; readonly smokes: { at: V3; thing?: LevelThing; fx?: any }[] = []
  /** The glass of lamps: each has its own, so that it goes dark with its lamp. */ readonly glow = new MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffb765', emissiveIntensity: 0, roughness: 0.3 })
  /** Torches. */ readonly fire: { at: V3; size: number }[] = []; private readonly flames: Glow; private words: CanvasTexture[] = []; /** The rooms of the house that is built, where there are several. */ private rooms?: Set<number>
  /** The way in: its wall, how far along that it is, and how high it reaches. */ main?: { r: Front; s: number; y: number; w: number }; /** The best place for a sign, if something stands before the wall there. */ board?: Board
  /** Doors on to its roof, and the room whose stairs lead there. */ readonly gates: { door: Door; room: number }[] = []; private bodies: Entity[] = []; private boxes: { x: number; y: number; z: number; w: number; h: number; d: number; round?: boolean }[] = []; private porches: { w: Wing; at: Front; L: RoofLook }[] = []
  private glass?: Panes; private distant?: Mesh; private shade?: Mesh; /** Its roof is away. */ private bared = false; private readonly shine = { value: 0 }; private lights: { l: Lamp; own: LevelLamp; glass: MeshStandardMaterial }[] = []; private beams: { l: Lamp; pane: number }[] = []; private turn = 0; private lit: Color[] = []; /** @internal How far its rooms are drawn by the level's own light. */ mine = 0
  get roof() { return this.look.roof } get gable() { return this.look.gable }
  /** Over the doors of such houses is a plate, not a little roof of tiles. */ get plated() { const { kind, roof } = this.look; return roof.form === 'flat' || roof.form === 'vault' || kind === 'base' || kind === 'ship' }
  constructor(readonly l: Level, houses: Home[]) {
    const { g, stills: { surfaces: S } } = l; this.g = g; this.wear = l.wear; this.stills = new Stills(g, S, 'outside'); this.stuff = new Stuff(this.stills); this.glow.name = 'lamp glass'; this.flames = new Glow(g); this.look = houses[0].look; this.rng = new Rng(0)
    if (g.fx && !g.fx.system.recipes.has('_chimney')) g.fx.system.define('_chimney', CHIMNEY as any, true)
    const all = { fronts: [] as Front[], roofs: [] as Built[], decks: [] as { b: Box; y: number }[] }, mains: Outside['main'][] = []
    for (const { look, seed, rooms } of houses) {
      this.look = look; this.rng = new Rng(`${seed}/outside`); this.rooms = rooms; this.plans = []; this.fronts = []; this.roofs = []; this.decks = []; this.porches = []; this.lamps.length = 0; this.main = this.board = undefined
      this.heights(); this.walls(); this.portholes(); if (look.kind === 'mound' || look.kind === 'bunker') this.hill = new Hill(this); if (look.kind !== 'mound') this.cover(); dressed(this); this.shed(); if (look.sign) this.words.push(named(this, look.sign)!); if (!rooms) grounds(this)
      all.fronts.push(...this.fronts); all.roofs.push(...this.roofs); all.decks.push(...this.decks); mains.push(this.main)
    }
    Object.assign(this, all); this.main = mains[0]; this.solid(); const { look } = this; this.panes.sort((a, b) => +(a.room < 0) - +(b.room < 0))
    this.distant = this.stuff.far(farMaterial(this.shine), this.panes, (p) => this.lightOf(p)); this.stills.finish(); if (this.hill) g.scene.add(...this.hill.meshes()); for (const { at: [x, y, z], size } of this.fire) this.flames.flame(x, y, z, size, new Color('#ffb060')); this.flames.finish(this.stills.root); g.scene.add(this.stills.root)
    if (this.panes.length) { this.glass = new Panes(g, this.panes, l.skin.tall, look.curtains); g.scene.add(this.glass.mesh); this.brighten(true) } if (this.distant) {
      // From close by one shape throws the shadow of the whole house: surface by surface it would be drawn into every map of the sun ten times over.
      const { geometry: G } = this.distant, one = new BufferGeometry(); one.setAttribute('position', G.attributes.position); one.setIndex(G.index); const m = this.shade = new Mesh(one, SHADE); m.name = 'shadow of a house'; m.layers.set(CASTS); m.castShadow = true; m.matrixAutoUpdate = false; m.userData.noRoof = m.userData.noCollide = true
      this.stills.cast(false); this.distant.visible = false; g.scene.add(this.distant, m)
    }
  }

  // ---- what the plan says ----
  /** Is a room open to the sky, as yards are? */
  private open(r: LevelRoom) { return !!this.l.shell.paint(r.id)?.open }
  /** Works out where walls and roofs stand and how high the walls go. Rooms much higher than the others rise out of the house. */
  private heights() {
    const { l } = this, { shell } = l, { N, M } = shell.lattices[0], last = shell.lattices.length - 1, mine = (r?: LevelRoom) => this.rooms ? !!r && this.rooms.has(r.id) : !r?.outside, base = shell.lid(l.rooms.filter((r) => r.floor === last && mine(r) && !this.open(r)))
    const seen: { is: Uint8Array; top: Float64Array }[] = shell.lattices.map((L, f) => {
      const whose = (k: number): LevelRoom | undefined => L.kind[k] <= SOLID ? undefined : l.rooms[L.room[k]]
      // Walls between a yard and the land belong to no house, nor does what hangs on the walls of another one.
      const alone = (q: number) => { let yard = !!this.rooms; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const r = whose(q + b * N + a); if (r && this.open(r)) yard = true; else if (r && mine(r)) return false } return yard }
      const y = l.origin.y + f * shell.rise, S = l.read.storeys[f], is = new Uint8Array(N * M), top = new Float64Array(N * M).fill(NaN), queue: number[] = [], walls = (from: number, as: number) => {
        // All the wall that hangs together with it, but not the buildings of a town that nobody can enter.
        for (let i = from; i < queue.length; i++) { const k = queue[i], x = k % N; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = k + b * N + a; if (!a && !b || x + a < 0 || x + a >= N || q < 0 || q >= N * M || L.kind[q] !== SOLID || S.at(((q % N) / 3 | 0) - 1, (q / N / 3 | 0) - 1)?.kind === 'mass') continue; if (is[q] === NONE) { if (as === HOUSE && alone(q)) continue; is[q] = as; top[q] = top[k]; queue.push(q) } else if (is[q] === as && L.kind[k] !== SOLID) top[q] = Math.max(top[q], top[k]) } }
      }
      for (const yard of [false, true]) { const from = queue.length; for (let k = 0; k < N * M; k++) if (L.kind[k] > SOLID) { const r = whose(k); if (!mine(r) || (!!r && this.open(r)) !== yard) continue; is[k] = yard ? YARD : HOUSE; top[k] = yard ? FENCE : f < last ? shell.rise : r && l.tallOf(r) > base ? l.tallOf(r) : base; queue.push(k) } walls(from, yard ? WALL : HOUSE) }
      for (let k = 0; k < N * M; k++) if (is[k]) top[k] = Math.round((y + top[k]) * 1000) / 1000; return { is, top }
    })
    seen.forEach(({ is, top }, f) => { const L = shell.lattices[f], up = seen[f + 1], low = seen[f - 1], over = is.map((v, k) => +(!!v && !!up?.is[k])), hang = is.map((v, k) => +(!!v && !!low && !low.is[k])); this.plans.push(planOf(L.xs, L.zs, is, top, over, hang)) })
  }
  /** Which square of a plan a place lies in, or -1. */
  private square(P: Plan, x: number, z: number) { const i = P.xs.findIndex((v) => v > x) - 1, j = P.zs.findIndex((v) => v > z) - 1; return i < 0 || j < 0 ? -1 : j * P.nx + i }
  /** The room behind a wall. */
  behind(r: Front, s: number) { const { l } = this; return l.under(new Vector3(...place(r, s, r.y + 0.1, -(l.skin.thick / 2 + l.cell * 0.75))), r.f)?.room?.id ?? -1 }
  /** Height of the ground beside the house. */
  ground(x: number, z: number) { const { g, l } = this, h = g.physics.ray([x, l.origin.y + 1.2, z], { x: 0, y: -1, z: 0 }, { max: 9 }); return h ? h.point.y : g.terrainHeight?.(x, z) ?? l.origin.y - 0.04 }
  /** Is there house, or anything of it, over a place? */
  taken(x: number, z: number) { return this.plans.some((P) => { const k = this.square(P, x, z); return k >= 0 && P.is[k] > 0 }) }

  // ---- walls ----
  private walls() {
    const { l, look: K, stuff } = this, { shell } = l, blind = new Set<Hole>(), ways: { r: Front; h: Hole }[] = []
    this.plans.forEach((P, f) => {
      const y = l.origin.y + f * shell.rise, S = l.read.storeys[f], solid = (k: number) => k >= 0 && (P.is[k] === HOUSE || P.is[k] === WALL)
      // Outer walls, and those that rise over lower parts of the house. What stands out over the storey below needs its underside.
      for (const r of outline(P, (own, off) => !solid(own) ? false : off < 0 || !P.is[off] ? `w|${P.top[own]}|${P.hang[own] || ''}` : (solid(off) || P.is[off] === YARD) && P.top[off] < P.top[own] - 0.01 && !P.over[off] ? `s|${P.top[own]}|${P.top[off]}` : false)) {
        const [kind, high, low] = r.by.split('|'), step = kind === 's', deep = !step && !f ? Math.min(0, ...[0.05, 0.35, 0.65, 0.95].map((t) => this.ground(r.x + r.dx * r.len * t + r.nx * 0.2, r.z + r.dz * r.len * t + r.nz * 0.2) - y)) : 0; this.fronts.push({ ...r, f, y, step, y0: step ? +low : f ? low ? y - SLAB : y : y + Math.max(-4, deep) - FOOT, y1: +high })
      }
      for (const b of boxesOf(P, (k) => P.hang[k] === 1)) stuff.sheet(K.roof.form === 'flat' ? K.roof.deck : K.deck).slab(b.x0, b.z0, b.x1, b.z1, y - SLAB, false)
      cutHoles(this.fronts.filter((r) => r.f === f && !r.step), S.cells, shell.skin.thick, (c) => { const q = shell.opening(c); return q && c.ch !== '%' ? { w: q.w, y0: y + (q.sill ?? 0), y1: y + q.h, top: q.top } : null })
      for (const b of boxesOf(P, (k) => P.is[k] === WALL)) stuff.box(K.stone, b.x1 - b.x0 + 0.1, 0.1, b.z1 - b.z0 + 0.1, (b.x0 + b.x1) / 2, y + FENCE + 0.05, (b.z0 + b.z1) / 2)
    })
    for (const r of this.fronts) if (!r.step) for (const h of this.blanks(r)) blind.add(h)
    for (const r of this.fronts) {
      const main = r.f && K.upper ? K.upper : K.main; wallFace(stuff.sheet(main), r, 0, r.len, r.y0, r.y1, 0, r.holes); if (!r.f && !r.step && K.base) this.foot(r, K.base); trimmed(this, r)
      for (const h of r.holes) if (h.cell?.kind === 'door' || h.cell?.kind === 'arch') ways.push({ r, h }); else windowed(this, r, h, blind.has(h))
    }
    // The way in: a door of the lowest storey that one sees from the front, into the room that leads on to most others; among equals into the largest.
    const a = l.quarters * Math.PI / 2, fx = Math.sin(a), fz = Math.cos(a), rank = ({ r, h }: { r: Front; h: Hole }) => { const room = l.rooms[this.behind(r, (h.s0 + h.s1) / 2)]; return (r.nx * fx + r.nz * fz > 0.5 ? 3 : 0) + Math.min(4, room?.next.length ?? 0) + Math.min(0.9, (room?.cells.length ?? 0) / 60) - (h.cell.kind === 'arch' ? 1 : 0) }, main = ways.filter(({ r }) => !r.f).sort((a, b) => rank(b) - rank(a))[0]; this.main = main && { r: main.r, s: (main.h.s0 + main.h.s1) / 2, y: main.h.y1, w: main.h.s1 - main.h.s0 }
    if (!main && ways.length) warn(`g.level: its doors to the outside are ${(Math.min(...ways.map(({ r }) => r.y)) - l.origin.y).toFixed(1)} m above the land.`, "Storeys go up from the land, the first map is the lowest. What lies under the ground is a level of its own: const house = g.level(HOUSE, { legend: { H: 'hatch' } }); g.level(CELLAR, { under: house, legend: { L: 'ladder' } }), with H and L where one climbs.")
    for (const w of ways) { const roof = doorway(this, w.r, w.h, w === main), R = this.roof; if (roof && !this.plated) this.porches.push({ w: roof, at: w.r, L: { ...R, form: 'gables', pitch: clamp(R.pitch, 0.45, 0.85), low: 0.3, high: 1.5, thick: Math.min(0.13, R.thick), eave: 0.2, verge: 0.2, rafters: undefined, gutter: undefined, ridge: R.ridge === 'roll' ? 'none' : R.ridge } }); else if (roof) this.canopy(roof, w.r.y1) }
  }
  /** The base of a wall stands out a little and sheds the rain. */
  private foot(r: Front, s: Look['base'] & {}) {
    const { stuff, look: { foot } } = this, y = r.y + foot, off = (e: string) => e === 'in' ? 0.05 : e === 'out' ? -0.05 : 0; wallFace(stuff.sheet(s), r, off(r.left), r.len - off(r.right), r.y0, y, 0.05, r.holes)
    let from: number | undefined; for (const h of [...r.holes.filter((h) => h.y0 < y), undefined]) { if ((h ? h.s0 : r.len) - (from ?? 0) > 0.02) stuff.sweep(s, r, [[-0.01, y + 0.04], [0.05, y - 0.01]], { left: from, right: h ? r.len - h.s0 : undefined }); from = h?.s1 }
  }
  /** Where a long wall has no window: one that is shut, walled up, or only a slit, as every old house has some. */
  private blanks(r: Front): Hole[] {
    const { look: K, l: { skin: { window: W } }, rng } = this, out: Hole[] = [], slit = K.blank === 'slit', panel = K.blank === 'panel'; if (K.blank === 'none') return out; const w = slit ? 0.17 : Math.min(W.w, panel ? 2.4 : 1.5), y0 = slit ? r.y + 1.3 : r.y + (W.sill ?? 0.9), y1 = slit ? r.y + 2.45 : r.y + W.h; let a = 0; if (y1 > r.y1 - 0.15) return out
    const eyes = this.l.rounds.map(({ at }) => (Math.abs((at.x - r.x) * r.nx + (at.z - r.z) * r.nz) < this.l.skin.thick + 0.2 ? (at.x - r.x) * r.dx + (at.z - r.z) * r.dz : -9)); for (const h of [...r.holes, undefined]) { const b = h ? h.s0 : r.len, free = b - a, n = Math.floor((free - 1.3) / (w + (slit ? 3.2 : panel ? 1.2 : 2.3))); for (let i = 0; i < n; i++) { const s = a + free * (i + 0.5) / n; if (!slit && !panel && n > 1 && rng.chance(0.4) || eyes.some((e) => Math.abs(e - s) < w / 2 + 0.9)) continue; out.push({ s0: s - w / 2, s1: s + w / 2, y0, y1, top: 'flat', cell: undefined as any }) } a = h ? h.s1 : a } r.holes.push(...out); r.holes.sort((p, q) => p.s0 - q.s0); return out
  }
  /** A flat roof over a door, held by two rods, or by struts where the wall ends right over it. high: top of the wall. */
  private canopy(w: Wing, high: number) {
    const { stuff, look: K } = this, y = w.y, [ox, oz] = DIRS[(w.by.indexOf('wall') + 2) % 4], T = { top: true }, x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2, wide = w.x1 - w.x0, deep = w.z1 - w.z0, d = (ox ? wide : deep) / 2, up = Math.min(0.8, high - y - 0.12); stuff.box(K.trim, wide, 0.14, deep, x, y + 0.07, z, T)
    for (const e of [-0.42, 0.42]) { const a = x + (oz ? e * wide : 0), c = z + (ox ? e * deep : 0); stuff.tube(this.roof.valley, [a - ox * d, y + (up > 0.35 ? up : -0.55), c - oz * d], [a + ox * d * 0.7, y + (up > 0.35 ? 0.12 : 0.02), c + oz * d * 0.7], up > 0.35 ? 0.014 : 0.024, { ...T, sides: 6 }) } this.boxes.push({ x, y: y + 0.07, z, w: wide, h: 0.14, d: deep })
  }
  /** Can somebody who comes up to a wall see a place before it, or is a roof in the way? */
  clear(r: Front, s: number, y: number, d: number) {
    const eye = place(r, s, r.y + 1.65, 9), p = place(r, s, y, d), all = this.roofs.map(({ w, skin, L, pitch }): Solid => [...skin, side('in', [0, -1, 0], [0, w.y - L.eave * pitch - 0.02, 0])]), l = lines(eye, p, all), far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); return l.length === 1 && far(l[0][0], eye) + far(l[0][1], p) < 0.05
  }

  // ---- roofs ----
  private cover() {
    const { l, look: K, rng } = this, R = K.roof, flat = R.form === 'flat', last = this.plans.length - 1, wings: Wing[] = [], top = Math.max(...this.plans[last].top.filter((t) => t === t))
    this.plans.forEach((P, f) => {
      const free = (k: number) => P.is[k] === HOUSE && !P.over[k], levels = [...new Set([...P.top].filter((_, k) => free(k)))].sort((a, b) => a - b), low = levels[0]
      // A door upstairs that leads out on to a roof: that one is a terrace.
      const deck = (m: Uint8Array) => f < last && this.fronts.some((r) => r.f === f + 1 && r.holes.some((h) => { if (h.cell?.kind !== 'door' && h.cell?.kind !== 'arch') return false; const p = place(r, (h.s0 + h.s1) / 2, 0, 0.3); return m[this.square(P, p[0], p[2])] === 1 }))
      // The lowest roof runs on under what rises out of it, unless it is as simple without that: then it ends at the higher wall.
      const own = (t: number) => pieces(P, (k) => free(k) && P.top[k] === t), wide = flat || f < last || levels.length < 2 ? undefined : pieces(P, free), split = (l: Uint8Array[]) => l.flatMap((m) => wingsOf(P, m, low, { lean: 0, rng: new Rng(1) })).length, whole = wide && split(own(low)) > split(wide)
      for (const t of levels) for (const m of t === low && whole ? wide! : own(t)) {
        const is = (k: number) => m[k] === 1; if (flat || deck(m)) { const b = boxesOf(P, is), y = f < last && !flat ? l.origin.y + (f + 1) * l.shell.rise - 0.02 : t, ways = f === last && flat ? l.shell.exits.filter((q) => q.out && b.some((b) => q.x0 < b.x1 && q.x1 > b.x0 && q.z0 < b.z1 && q.z1 > b.z0)) : [], floor = ways.reduce(less, b); flatRoof(this, P, is, y, floor, flat ? undefined : 0.9); this.decks.push(...floor.map((b) => ({ b, y }))); if (flat) machines(this, y, b); for (const q of ways) stairhead(this, q) } else wings.push(...wingsOf(P, m, t, { lean: f === last && (t > low || whole || !wide) ? 0 : 5, rng }).flatMap((w) => rowsOf(w, R)))
      }
    })
    const high = (w: Wing) => Math.min(R.high, w.y < top - 1.5 && w.by.includes('wall') ? 1.25 : Math.max(2.4, (w.y - l.origin.y) * R.hat)), steep = steepness(wings, R, high); this.roofs = wings.map((w) => raise(w, R, high(w), high(w) < 1.3 ? undefined : steep))
    if (!flat) this.lively(top); for (const { w, at, L } of this.porches) { this.behindIt(w, at, L); this.roofs.push(raise(w, L)) }
    const { seams, lying } = pitched(this, this.roofs); seamed(this, seams); if (!K.snow) aged(this, lying)
    // Where snow lies on the land it lies on the roofs, a hand deep and not quite to their edges.
    if (K.snow) { const white = K.snow; pitched(this, this.roofs.map(({ w, L, most, pitch, foot, front }) => ({ ...raise(w, { ...L, thick: L.thick + (w.rank === 9 ? 0.09 : 0.14), eave: L.eave - 0.05, verge: L.verge - 0.05, cover: white, edge: white, deck: white }, most, pitch), foot, front })), true) }
    chimneys(this); if (K.towers) towers(this, this.corners())
  }
  /** The roof of a porch that rises over the eaves runs on into the roof behind it, unless a gable stands there. */
  private behindIt(w: Wing, r: Front, L: RoofLook) {
    const e = w.by.indexOf('wall'), k = e % 2 ? 'z' : 'x', high = w.y + L.pitch * (w[`${k}1`] - w[`${k}0`]) / 2 + 0.3, P = this.plans[r.f], [x, , z] = place(r, r.len / 2, 0, -0.1), i = this.square(P, x, z); if (high < r.y1 || i >= 0 && P.over[i] || heightOver(this.roofs, x, z) < r.y1 /* a terrace */ || this.roofs.some((b) => b.w.rank === 2 && b.foot === undefined && Math.abs(edgeOf(b.w, (e + 2) % 4) + edgeOf(w, e)) < 0.01 && b.w[`${k}0`] < w[`${k}1`] && b.w[`${k}1`] > w[`${k}0`])) return
    const far = Math.min(3, (high - r.y1) / this.roof.low); if (e === 0) w.z0 -= far; else if (e === 1) w.x1 += far; else if (e === 2) w.z1 += far; else w.x0 -= far
  }
  /** Where walls meet at the outer corners of the lowest storey, away from doors, and how high they go there. */
  private corners(): Corner[] {
    const doors = this.fronts.filter((r) => !r.f).flatMap((r) => r.holes.filter((h) => h.cell && h.cell.kind !== 'window').map((h) => place(r, (h.s0 + h.s1) / 2, 0, 0)))
    return this.fronts.filter((r) => !r.f && !r.step && r.right === 'out' && r.len > 3).map((r) => { const [x, , z] = place(r, r.len, 0, 0), [a, , b] = place(r, r.len - 0.1, 0, -0.1); return { x, z, into: Math.atan2(-r.nx - r.dx, -r.nz - r.dz), y0: r.y0, y1: Math.max(r.y1, ...this.plans.map((P) => P.top[this.square(P, a, b)]).filter((t) => t === t)) } }).filter((c) => !doors.some(([x, , z]) => Math.hypot(x - c.x, z - c.z) < 3))
  }
  /** A long plain roof gets a gable over the way in, or dormers. */
  private lively(top: number) {
    const { rng, look: K, main: door } = this, R = K.roof, arms = this.roofs.filter((b) => b.w.rank === 1).length, main = this.roofs.filter((b) => b.w.rank === 0 && b.w.lean === undefined && b.w.y > top - 0.1 && (b.w.axis ? b.w.z1 - b.w.z0 : b.w.x1 - b.w.x0) > 8 && b.rise > 1.7 && R.form !== 'vault' && R.form !== 'saw')
    for (const b of main) {
      const { w } = b, along = w.axis ? 2 : 0, across = w.axis ? 0 : 2, len = w.axis ? w.z1 - w.z0 : w.x1 - w.x0, span = w.axis ? w.x1 - w.x0 : w.z1 - w.z0, from = w.axis ? w.z0 : w.x0, line = (e: number) => e === 0 ? w.z0 : e === 1 ? w.x1 : e === 2 ? w.z1 : w.x0
      // A place on the slope of side e: s along the ridge, d in from the eaves.
      const at = (e: number, s: number, d: number): V3 => w.axis ? [line(e) - DIRS[e][0] * d, 0, s] : [s, 0, line(e) - DIRS[e][1] * d], clear = R.form === 'hips' || R.form === 'mansard' ? Math.min(span * 0.36, 2.4) : R.form === 'half' ? 1 : 0.5, sides = (w.axis ? [1, 3] : [2, 0]).filter((e) => w.by[e] === 'open')
      const free = (e: number, s: number, half: number) => { const p = at(e, s, 0.3), m = half + 0.3; return s - half > from + clear && s + half < from + len - clear && !this.roofs.some((q) => q !== b && p[0] > q.w.x0 - m && p[0] < q.w.x1 + m && p[2] > q.w.z0 - m && p[2] < q.w.z1 + m) }
      const add = (e: number, s: number, wide: number, d: number, y: number, foot?: number) => {
        const p = at(e, s, d), q = at(e, s, Math.min(span / 2, d + (y - w.y) / b.pitch + wide / 2 + 1.2)), h = wide / 2, small = foot !== undefined, box = { x0: Math.min(p[0], q[0]) - (w.axis ? 0 : h), x1: Math.max(p[0], q[0]) + (w.axis ? 0 : h), z0: Math.min(p[2], q[2]) - (w.axis ? h : 0), z1: Math.max(p[2], q[2]) + (w.axis ? h : 0), y, axis: w.axis ? 0 : 1, rank: 2, by: [0, 1, 2, 3].map((k) => k === (e + 2) % 4 ? 'house' : 'open') } as Wing
        const L: RoofLook = small ? { ...R, form: 'gables', high: 1.4, pitch: clamp(R.pitch, 0.6, 1.1), low: 0.4, thick: Math.min(R.thick, 0.24), eave: 0.14, verge: 0.16, rafters: undefined, gutter: undefined } : { ...R, form: R.form === 'half' ? 'half' : 'gables', eave: 0.05 }; this.roofs.push({ ...raise(box, L, small ? 1.4 : Math.min(b.rise * 0.94, R.high)), foot, front: e })
      }
      const p = door && place(door.r, door.s, 0, 0), front = p ? sides.find((e) => Math.abs(p[across] - line(e)) < 1) ?? sides[0] : sides[0]; if (front === undefined) continue; const mid = p && Math.abs(p[across] - line(front)) < 1 ? p[along] : from + len * rng.pick([0.3, 0.7]); let left = K.dormers
      if (R.form !== 'mansard' && (R.form !== 'hips' ? rng.chance(arms ? 0.3 : 0.75) : rng.chance(0.5))) { const wide = clamp(span * rng.range(0.42, 0.55), 2.8, 4.8), s = clamp(mid, from + wide / 2 + clear + 0.2, from + len - wide / 2 - clear - 0.2); if (free(front, s, wide / 2)) { add(front, s, wide, 0, w.y); left-- } }
      if (b.rise > 2.2) for (const e of [front, ...sides.filter((e) => e !== front)]) { const m = Math.max(1, Math.floor(len / 4.2)); for (let i = 0; i < m && left > 0; i++) { const s = from + len * (i + 0.5) / m, d = R.form === 'mansard' ? 0.3 : 0.75; if (!free(e, s, 0.75)) continue; add(e, s, 1.35, d, w.y + Math.min(d * b.pitch, 0.9) + b.thick + 1.12, w.y); left-- } if (left <= 0) break }
    }
  }
  /** Height of what covers a place, or -Infinity beside the house. */
  high(x: number, z: number) { let h = Math.max(this.hill?.high(x, z) ?? -Infinity, heightOver(this.roofs, x, z)); for (const { b, y } of this.decks) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) h = Math.max(h, y); return h }
  /** Round windows that a room has beside those of the map. Outside they are like the ones in gables; inside their glass is as bright as the sky. */
  private portholes() {
    const { l } = this; if (!l.rounds.length) return; const glass = new CircleGeometry(0.71, 28); this.sky = new MeshStandardMaterial({ color: '#0a0c10', roughness: 0.3, emissive: '#000000' }); this.sky.name = 'sky in a round window'
    for (const { at, nx, nz, room } of l.rounds) { l.stills.geometry(this.sky, glass, l.stills.matrix(at.x + nx * 0.02, at.y, at.z + nz * 0.02, Math.atan2(nx, nz)), { room, far: 60 }, 'sky in a round window'); this.eye([at.x - nx * l.skin.thick, at.y, at.z - nz * l.skin.thick], [-nx, 0, -nz], 0.62, 0.62, true, room) }
  }
  private sky?: MeshStandardMaterial
  /** A window in a gable or a dormer, or in the wall of a room. by: a place and a storey, if it is not the room below it whose people have lit it. */
  eye(at: V3, n: V3, w: number, h: number, round: boolean, room = -1, by: [x: number, z: number, floor: number] = [at[0] - n[0] * 1.4, at[2] - n[2] * 1.4, this.plans.length - 1]) {
    const { look: K, stuff } = this, t: V3 = [n[2], 0, -n[0]], T = { top: true }, P = (a: number, v: number, d: number): V3 => [at[0] + t[0] * a + n[0] * d, at[1] + v, at[2] + t[2] * a + n[2] * d], s = K.casing === 'stone' ? K.stone : K.casing === 'timber' ? K.beam! : K.trim, yaw = Math.atan2(n[0], n[2]), bar = (s: Look['trim'], w: number, h: number, d: number, p: V3) => stuff.box(s, w, h, d, ...p, { ...T, yaw })
    this.panes.push({ at: P(0, 0, 0.012), n, w, h, up: 1.3, room, round, dark: this.rng.chance(this.wear > 0.5 ? 0.85 : 0.45), below: this.l.under([by[0], this.l.origin.y, by[1]], by[2])?.room?.id }); bar(K.frame, w * 2, 0.035, 0.03, P(0, round ? 0 : h * 0.15, 0.028)); bar(K.frame, 0.035, h * 2, 0.03, P(0, 0, 0.03))
    if (round) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832, r = w + 0.05; stuff.beam(s, P(Math.sin(a) * r, Math.cos(a) * r, 0.025), P(Math.sin(b) * r, Math.cos(b) * r, 0.025), 0.12, 0.09, n, T) } return }
    for (const e of [-1, 1]) bar(s, 0.085, h * 2 + 0.08, 0.06, P(e * (w + 0.03), 0, 0.03)); bar(s, w * 2 + 0.24, 0.1, 0.07, P(0, h + 0.04, 0.035)); bar(s, w * 2 + 0.26, 0.06, 0.12, P(0, -h - 0.03, 0.055))
  }

  /** The upright side of a saw roof is all glass. */
  skylight(f: Face, w: Wing, rise: number) {
    const { look: K, stuff } = this, n = f.n, t: V3 = [n[2], 0, -n[0]], T = { top: true }, u = f.p.map((p) => dot(p, t)), a = Math.min(...u), len = Math.max(...u) - a, d = dot(n, f.p[0]), low = w.y + 0.45, high = w.y + rise - 0.3, N = Math.max(1, Math.round(len / 2.6)), each = len / N, yaw = Math.atan2(n[0], n[2]), P = (s: number, y: number, o: number): V3 => [t[0] * (a + s) + n[0] * (d + o), y, t[2] * (a + s) + n[2] * (d + o)]; if (high - low < 0.6) return
    for (let i = 0; i < N; i++) { const m = (i + 0.5) * each, w = each / 2 - 0.14, h = (high - low) / 2; this.panes.push({ at: P(m, (low + high) / 2, 0.02), n, w, h, up: 1.3, room: -1, dark: this.rng.chance(0.4) }); for (const k of [-1, -0.34, 0.34, 1]) stuff.box(K.frame, 0.05, h * 2 + 0.06, 0.05, ...P(m + k * w, (low + high) / 2, 0.035), { ...T, yaw }); for (const v of [low, (low + high) / 2, high]) stuff.box(K.frame, w * 2 + 0.05, 0.05, 0.06, ...P(m, v, 0.035), { ...T, yaw }) }
  }

  // ---- what is solid ----
  /** Something solid on a wall. */
  block(r: Run, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number) { const a = place(r, s0, y0, d0), b = place(r, s1, y1, d1); this.solidBox(Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[2], b[2]), Math.max(a[2], b[2])) }
  solidBox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) { this.boxes.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, d: z1 - z0 }) }
  drum(x: number, z: number, r: number, y0: number, y1: number) { this.boxes.push({ x, y: (y0 + y1) / 2, z, w: r * 2, h: y1 - y0, d: r * 2, round: true }) }
  /** A quarter of a drum: a is the way its middle looks. */
  wedge(x: number, z: number, r: number, a: number, y0: number, y1: number) { const p: number[] = []; for (const y of [y0, y1]) { p.push(x, y, z); for (let i = 0; i <= 4; i++) { const b = a + (i / 4 - 0.5) * Math.PI / 2; p.push(x + Math.sin(b) * r, y, z + Math.cos(b) * r) } } this.hulls.push(new Float32Array(p)) }
  private hulls: Float32Array[] = []
  /** One can stand on the roof, and nothing flies through it. */
  private solid() {
    const { g } = this, R = g.physics.R, make = (name: string, list: any[], surface: string) => { list = list.filter((d) => !!d); if (!list.length) return; const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name, data: { surface, ...(name === 'roof' ? { steep: TILES } : {}) } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.9 }, list); this.bodies.push(e); return e }
    this.lid = make('roof', [...this.roofs.map((b) => { const p: number[] = []; for (const f of facesOf([...b.skin, { n: [0, -1, 0] as V3, d: -((b.foot ?? b.w.y) - 0.3), tag: 'in' }])) for (const q of f.p) p.push(...q); return p.length > 11 ? R.ColliderDesc.convexHull(new Float32Array(p)) : null }), ...this.decks.map(({ b, y }) => R.ColliderDesc.cuboid((b.x1 - b.x0) / 2, 0.1, (b.z1 - b.z0) / 2).setTranslation((b.x0 + b.x1) / 2, y - 0.08, (b.z0 + b.z1) / 2))], this.roof.thick > 0.28 ? 'grass' : 'stone')
    if (this.hill) { const [over, round] = [this.hill.over, this.hill.round].map((m) => m && make('hill', [R.ColliderDesc.trimesh(m.geometry.attributes.position.array as Float32Array, new Uint32Array(m.geometry.index!.array))], 'grass')); this.lid ??= over ?? round }
    make('outside', [...this.boxes.map((b) => (b.round ? R.ColliderDesc.cylinder(b.h / 2, b.w / 2) : R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)).setTranslation(b.x, b.y, b.z)), ...this.hulls.map((p) => R.ColliderDesc.convexHull(p))], 'stone')
  }
  /** What stands on it goes with it when a camera looks in from above. */ lid?: Entity
  /** The earth over it, or round it. */ hill?: Hill

  // ---- light ----
  private shed() {
    const { g, look: K } = this; for (const q of this.lamps) {
      const glass = this.lamps.length < 5 ? this.glow.clone() : this.glow /* a whole village shares it */, at = lantern(this, q.at, q.n, q.hang, !!q.top, glass), l = g.light({ pos: [at[0], at[1], at[2]], color: K.lamp === 'bulkhead' ? '#ffdcae' : '#ffb765', power: 0, range: q.main ? 10 : 7, flicker: K.lamp === 'torch' ? 0.3 : 0, glow: true }); l._looks = true; const own = new LevelLamp(l.pos, l.color, q.main ? 1.15 : 0.7, l.range, 0.1, 0, false, 0, true); this.l.lamps.push(own); this.lights.push({ l, own, glass })
      // It lights the wall and the leaf of the door, and nothing in the rooms behind them, nor in those below a terrace.
      const far = 60, below = this.decks.find(({ b, y }) => y < q.at[1] && y > q.at[1] - 4 && q.at[0] + q.n[0] > b.x0 && q.at[0] + q.n[0] < b.x1 && q.at[2] + q.n[2] > b.z0 && q.at[2] + q.n[2] < b.z1), room = l.room = new Box3(new Vector3(...q.at).addScalar(-far), new Vector3(...q.at).addScalar(far)), back = q.off + this.l.skin.thick / 2 - 0.02; if (below) room.min.y = below.y - 0.25; if (q.n[0] > 0) room.min.x += far - back; else if (q.n[0] < 0) room.max.x -= far - back; if (q.n[2] > 0) room.min.z += far - back; else if (q.n[2] < 0) room.max.z -= far - back
    }
  }
  /** What the lamps of a room make of its windows. */
  private lightOf(p: Pane): Color {
    const c = new Color(0, 0, 0), { l } = this, burns = (room: number) => l.lamps.some((q) => q.room === room && q.on && !q.backup && !q.always && q.power > 0); if (p.room < 0) return p.dark || p.below !== undefined && !burns(p.below) ? c : c.setRGB(0.4, 0.24, 0.11); const r = l.rooms[p.room]; let sum = 0; for (const q of l.lamps) if (q.room === p.room && q.on && !q.backup && !q.always && q.power > 0) { const k = q.power * (q.down ? 0.7 : 1); sum += k; c.r += q.color.r * k; c.g += q.color.g * k; c.b += q.color.b * k } if (!sum) return c.setRGB(0, 0, 0)
    const k = clamp(sum * 3 / Math.max(8, r.cells.length * l.cell * l.cell) ** 0.75, 0.35, 1.25) / sum, warm = this.look.lamp === 'bulkhead' ? 0 : 1; return c.setRGB(c.r * k * (1 + 0.15 * warm), c.g * k * (1 - 0.12 * warm), c.b * k * (1 - 0.38 * warm)) // homes glow warmer against a blue evening than their lamps do inside
  }
  /** Lamps that somebody has put out leave their windows dark. */
  private brighten(all = false) { this.panes.forEach((p, i) => { if (!all && (i + this.turn) % 8) return; const c = this.lightOf(p), was = this.lit[i]; if (was && Math.abs(was.r - c.r) + Math.abs(was.g - c.g) + Math.abs(was.b - c.b) < 0.02) return; this.lit[i] = c; this.glass!.light(i, c) }) }
  /** What is seen of it, for the eyes of this picture. above: somebody looks into it from there. mine: its own light falls on its rooms. */
  frame(eyes: readonly Eye[], above: boolean, mine: boolean, dt: number) {
    const { g, l } = this, q = g.render.quality, [far, room, most] = FAR[q.name] ?? FAR.high, d = Math.min(...eyes.map((e) => l.distanceTo(e.at))), off = Math.min(...eyes.map((e) => l.distanceTo(e.at) / e.zoom)) > far * q.view, dark = g.sky?.now?.dark ?? 0, on = Math.min(1, Math.max(0, l.power)); this.turn++
    if (this.glass) this.glass.mesh.visible = !off; if (this.distant) this.distant.visible = off; this.off = off; this.bare(above); const lit = clamp(dark * 1.7); this.shine.value = on * (0.06 + 1.5 * lit) /* at dusk they are the first to be seen */; if (!off) this.stills.frame(eyes, above, null)
    this.mine = clamp(this.mine + (mine ? dt : -dt) * 3); if (this.glass) { this.glass.house.x = this.mine; this.glass.house.y = room * Math.max(...eyes.map((e) => e.zoom)) * q.view; this.glass.sun.x = on * (0.1 + 1.2 * lit); this.glass.sun.y = 0.62 - 0.44 * dark; if (!off) this.brighten() }
    const night = on * clamp(dark * 1.5 - 0.1); this.glow.emissiveIntensity = 0; for (const m of this.stills.lit) m.emissiveIntensity = 0.5 * night /* a sign is lit as well */; if (this.sky) this.sky.emissive.set('#16213f').lerp(DAY, (1 - dark) ** 1.6); for (const { l, own, glass } of this.lights) { const p = own.on ? Math.max(0, own.power) : 0; l.power = d < 70 ? p * night : 0; glass.emissiveIntensity = Math.max(glass === this.glow ? glass.emissiveIntensity : 0, 3.2 * on * Math.min(1, p * 1.5) * clamp(dark * 1.6 - 0.12)) }
    // The light of its rooms falls out of the windows nearest to somebody.
    if (night > 0.02 && d < 34) { if (!this.beams.length) this.cast(most); for (const b of this.beams) { const c = this.lit[b.pane], k = c ? Math.max(c.r, c.g, c.b) : 0; b.l.power = k * night * 0.32; if (k > 0) b.l.color.copy(c).multiplyScalar(1 / k) } } else for (const b of this.beams) b.l.power = 0
    for (const s of this.smokes) { const { thing } = s, lamp = thing?.lamp, burns = (thing ? thing.here && (!lamp || lamp.on && lamp.power > 0) : on > 0.2) && eyes.some(({ at }) => Math.hypot(at.x - s.at[0], at.z - s.at[2]) < 130); if (burns && !s.fx) s.fx = g.fx?.('_chimney', s.at, { sfx: false, light: false, shake: false }); else if (!burns && s.fx) { s.fx.stop(); s.fx = undefined } }
  }
  private off = false
  /** Whether the picture that comes next has the light of its rooms: then they are seen through the panes as they are. */
  viewed(lit: boolean) { if (this.glass) this.glass.house.x = lit ? this.mine : 0 }
  /** Its roof is there, or out of the way of whoever looks in from above: in split screen each view has its own answer. */
  bare(above: boolean) { const { off } = this; this.stills.root.visible = !off && !(above && this.look.kind === 'mound'); this.stills.open(above); this.glass?.open(above); if (this.distant) { this.shade!.visible = !off && !above; if (above !== this.bared) this.stills.cast(this.bared = above) } this.hill?.show(above); for (const { door } of this.gates) door.visible = !above }
  private cast(most: number) {
    const { g, l } = this, list = this.panes.map((p, i) => ({ p, i })).filter(({ p }) => p.room >= 0 && p.at[1] - l.origin.y < 6).sort((a, b) => b.p.w * b.p.h - a.p.w * a.p.h).slice(0, g.render.gpu.card.kind === 'webgl2' ? Math.min(4, most) : most)
    for (const { p, i } of list) {
      // Where a wing or a tower stands before it, its light goes no further: lamps like these throw no shadows.
      let free = 0.6; if (p.at[1] - l.origin.y < l.skin.tall) while (free < 13.3 && !this.taken(p.at[0] + p.n[0] * free, p.at[2] + p.n[2] * free)) free += 0.4; else free = 13.3; if (free < 2 || this.round.some(([x, z, r]) => { const dx = x - p.at[0], dz = z - p.at[2], f = dx * p.n[0] + dz * p.n[2]; return f > 0 && f < 8 && Math.abs(dx * p.n[2] - dz * p.n[0]) < r + p.w + f * 0.4 })) continue; const deep = 1.7, x = g.light({ pos: [p.at[0] - p.n[0] * deep, p.at[1] - p.up + Math.max(p.up + 0.35, 2.15), p.at[2] - p.n[2] * deep], toward: new Vector3(p.n[0], 0, p.n[2]), cone: 2.9, power: 0, range: free + deep }), t: V3 = [Math.abs(p.n[2]) * p.w, p.h, Math.abs(p.n[0]) * p.w]; x.dir.set(p.n[0], 0, p.n[2]); x._looks = true; x.pane = { min: new Vector3(p.at[0] - t[0], p.at[1] - t[1], p.at[2] - t[2]), max: new Vector3(p.at[0] + t[0], p.at[1] + t[1], p.at[2] + t[2]), deep }; this.beams.push({ l: x, pane: i })
    }
  }
  /** Openings through which an eye outside may look into the rooms. */
  ways(): Way[] { return this.seen ??= this.fronts.filter((r) => !r.step).flatMap((r) => r.holes.filter((h) => h.cell).map((h) => { const s = (h.s0 + h.s1) / 2, p = place(r, s, 0, 0); return { x: p[0], z: p[2], nx: r.nx, nz: r.nz, w: (h.s1 - h.s0) / 2, room: this.behind(r, s), door: h.cell.kind !== 'window' } })) }
  private seen?: Way[]
  /** How near a window has to be for its room to be drawn. */ get reach() { const { quality } = this.g.render; return (FAR[quality.name] ?? FAR.high)[1] * quality.view }
  dispose() { const plants = landOf(this.g)?.plants; if (plants) for (const t of this.planted) plants.remove(t); this.stills.dispose(); this.hill?.dispose(); this.flames.dispose(); for (const w of this.words) w?.dispose(); this.glass?.dispose(); this.sky?.dispose(); this.glow.dispose(); for (const { glass } of this.lights) glass.dispose(); if (this.distant) { this.shade!.removeFromParent(); this.shade!.geometry.dispose(); this.distant.removeFromParent(); this.distant.geometry.dispose(); (this.distant.material as MeshStandardMaterial).dispose() } for (const { l } of [...this.lights, ...this.beams]) l.remove(); for (const s of this.smokes) s.fx?.stop(); for (const e of this.bodies) e.remove() }
}
