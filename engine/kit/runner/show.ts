// The picture of a run: ground, sky, what stands on the way and beside it, coins, and what is seen and heard when somebody takes, breaks or meets something.
// Everything is ready long before anybody comes there, a little of it with every picture, and what lies behind is used again.
import { Euler, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry, type Material, type Mesh, type MeshStandardMaterial } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { guard } from '../../core/errors'
import { clamp, smooth } from '../../core/math'
import { GLOBALS } from '../../gpu/globals'
import { hook } from '../../gpu/shader'
import { partsOf, type Part, type Slot } from '../../render/batch'
import type { CameraRig } from '../../render/camera'
import type { Maker, Sculpture } from '../../render/sculpt'
import { figure } from '../figure'
import { along, Beside, PAVED } from './beside'
import type { Prize } from './fair'
import type { Laid } from './lay'
import { SHAPES, type Palette, type RunnerShapeName, type Shape } from './models'
import { Ride } from './rides'
import { horseshoe, Worn, WORN } from './worn'
import type { RunnerGame, RunnerState } from './run'
import { THINGS, type GiftSpot, type RunnerModel, type RunnerThing, type Scene } from './stretch'
import { FarLand, landStrip, roadStrip, slopes, Tiles, waterStrip, type Hole, type Strip } from './strip'
import { boxOf, fitOf } from './fit'
import type { StyleDef } from '../../world/track/style'
import { BIOMES } from '../../world/biomes'
import type { Horizon } from '../../world/land'
import { SPECIES } from '../../world/species'

const UP = new Vector3(0, 1, 0), _q = new Quaternion(), _m = new Matrix4(), _r = new Matrix4(), _e = new Euler(), _p = new Vector3(), _v = new Vector3(), _s = new Vector3()
/** Shapes that turn as they go. */ const ROUND = new Set<string>(['roundStone', 'barrel', 'rollingLog'])
/** How high the land goes up far out, by what stands on the horizon of a landscape, and whether it does so in steps. */
const HILLS: Record<Horizon, [high: number, steps?: boolean]> = { peaks: [170], hills: [62], mesas: [95, true], dunes: [34], plain: [16], islands: [58], sea: [10], spires: [140, true], craters: [48] }
/** Metres ahead at which there is something to see, and behind at which it goes. */ const FAR = 165, BACK = 26
/** Coins that can lie there at once. */ const COINS = 640
/** How a thing is shown: as copies among many, or somebody of flesh and blood. */
interface Shown { t: RunnerThing; slots: Slot[]; /** Where these are, seen from its place on the way: worked out when it first moves. */ at?: Matrix4[]; e?: Entity; /** Metres from the ground to the middle about which it rolls, 0: it does not. */ rolls: number; /** Seconds since it was hit, how it falls, which way. */ hit: number; tips: boolean; way: number; speed: number; there: boolean }

export class Show {
  readonly root = new Object3D(); private readonly shown = new Map<RunnerThing, Shown>(); private readonly live: Shown[] = []; private readonly holes: Hole[] = []; private readonly walls: (Hole & { d: number })[] = []; private readonly strips: (Strip | Tiles)[] = []; private readonly beside: Beside; readonly pal: Palette; private readonly models = new Map<string, Sculpture>()
  private readonly coins: Coins[]; private readonly gifts: { c: Prize; ob: Object3D; s: number; drop?: () => void }[] = []; private readonly scenes: { s: number; drop: () => void }[] = []; private readonly half: number; private front = 0; private readonly rides: Ride[] = []; private readonly worn: Worn[] = []; private far?: FarLand
  constructor(readonly g: Game, readonly run: RunnerGame) {
    const { style, options } = run.o, { m, free } = run.ground, fine = run.o.corners > 0, half = this.half = free ? m.edge + 0.5 : m.lanes * m.wide / 2, seed = run.o.bends.seed, wings = run.o.wings; this.pal = style.palette as Palette; this.root.name = 'run'; g.scene.add(this.root)
    if (typeof options.style === 'object' && options.style.sky || !(g as { _sky?: unknown })._sky) g.sky({ ...(style.sky?.space ? {} : { sunYaw: run.way.yaw(0) + Math.PI - 0.42 }), ...style.sky } /* the sun stands behind whoever runs, a little to the side: it lights what comes and shines into streets */)
    const land = style.beside === 'land' || style.beside === 'river', biome = BIOMES[style.land ?? 'meadow'], hilly = style.hills === undefined ? style.lay ?? {} : { ...style.lay, hills: style.hills }, lay = style.falls ? slopes(hilly) : hilly
    const { road } = style, own = road !== undefined && typeof road !== 'string'; if (own) { const q = typeof road === 'function' ? road() : road; this.strips.push(new Tiles(g, run.way, bodyOf(q))) } else if (!style.water && !wings) this.strips.push(roadStrip(run.way, { ...style.line, pattern: road as StyleDef['pattern'] ?? 'asphalt', a: style.colors?.[0] ?? '#4a4d54', b: style.colors?.[1] ?? '#5d6068', ...(land ? { soil: [biome.ground.layers.a.colors[0], biome.ground.layers.a.colors[1]] } : {}) }, half, { verge: style.beside === 'street' ? run.o.view === 'side' ? 13 : 3.6 : style.beside === 'roofs' ? 1.3 : land ? 0.9 : 0.8, fine, melts: land, open: true, lanes: free ? 0 : m.lanes, paved: style.beside === 'street' ? PAVED : 0 }))
    if (land) { const L = biome.ground.layers; const strip = landStrip(g, run.way, { a: L.a, b: L.b, cliff: L.cliff, path: L.path }, { ...lay, half, seed, tints: biome.ground.tints, bands: biome.ground.bands, cliff: biome.ground.cliff, high: style.falls }), material = strip.o.material, H = HILLS[biome.horizon]; this.strips.push(strip); this.far = new FarLand(run.way, material, { half, seed, high: H[0], steps: H[1], down: run.way.o.down, falls: style.falls, round: run.way.o.round, sea: run.way.o.round ? { color: '#3fb8b0', deep: '#0e5a78' } : undefined }, g); this.root.add(this.far.mesh); if (this.far.sea) this.root.add(this.far.sea) }
    if (style.water) this.strips.push(waterStrip(g, run.way, half, biome.tone ?? { color: '#6fae9a', deep: '#153f45' })); for (const w of run.all) if (w.ride) this.rides.push(new Ride(g, run, w, w.ride, this.pal))
    for (const s of this.strips) this.root.add(s.root); this.beside = new Beside(g, run.way, style, { half, seed, lay, pal: this.pal, corners: fine, holes: this.holes, walls: this.walls, open: run.o.view === 'side', box: run.ground.box, drawn: (q) => this.drawnWith(q) }); this.coins = run.views.map((all) => new Coins(g, this, run.o.options.coins, all.reduce((n, w) => n | w.bit, 0)))
    this.crowd(); this.foresees(); for (const w of run.all) this.worn.push(new Worn(g, w, this.root, this.models)); for (const l of run.laid.splice(0)) this.adds(l); this.works(1e9); this.builds(true); this.beside.all(Math.min(run.layer.ready, FAR)); if (run.o.long) this.mark('finish', run.o.long); if (g.surfaceAt === undefined || style.surface) g.surfaceAt = () => style.surface ?? 'stone'
  }

  /** Draws while the scene is built what the kit itself will lay on the way again and again, so that nobody waits for it later. */
  private foresees() {
    const { run, models, g } = this, { m, free } = run.ground, L = m.lanes; const make = (key: string, fn: (m: Maker) => void) => { const q = g.model(fn, { seed: 1 }); models.set(key, q); return q.copy() }, gifts = [...run.ground.gifts, 'box'].filter((k) => k in GIFTS).map((k) => make(`gift/${k}`, GIFTS[k])); const mine = run.o.options.coins as Sculpture | undefined; for (const k of run.ground.gifts) if (k === 'double' && mine?.shape) models.set('worn/double', mine); else if (WORN[k]) gifts.push(make(`worn/${k}`, WORN[k](coin)[0])); void g.render.pipeline?.foresee(gifts, g.camera.three)
    if (!run.o.phrases || free || m.rows) return; for (const kind of ['low', 'high', 'wall'] as const) { const list = [run.o.style.things?.[kind] ?? []].flat(), T = THINGS[kind]; for (const name of new Set(list)) if (typeof name === 'string' && name in SHAPES) for (let n = 1; n <= Math.min(3, L); n++) for (const v of [0, 1]) {
      const w = Math.round((n * m.wide - 0.14) * 2) / 2, h = Math.round(T.h * 10) / 10, l = Math.max(0.3, Math.round(T.long * 10) / 10), y = kind === 'high' ? Math.round(run.ground.under * 20) / 20 : 0, key = `${name}/${w}/${h}/${l}/${y}/${v}`; if (!models.has(key)) { const q = g.model((k) => SHAPES[name as RunnerShapeName](k, { w, h, l, y, n, pal: this.pal, rng: k.rng }), { seed: v + 1 }); models.set(key, q); q.copy() }
    } }
  }
  // ---- what lies ahead ----
  /** One more stretch of way is known. */
  adds(l: Laid) {
    for (const t of l.piece.things) { if (t.kind === 'gap') { this.holes.push({ s0: t.s, s1: t.s + t.long }); this.jobs.push(() => this.gap(t)) } else { const what = t.look!; if (this.still(what)) this.jobs.push(() => { if (!t.hit) this.puts(t, what) }); else this.puts(t, what) /* whoever is alive comes into the world with a step of the rules, on every machine */ } }
    for (const t of l.piece.things) if (t.kind === 'side') this.walls.push({ s0: t.s, s1: t.s + t.long, d: t.side }); while (this.walls.length && this.walls[0].s1 < this.front - 60) this.walls.shift()
    this.strews(l.coins); for (const x of l.gifts) this.gift(x); for (const x of l.piece.scenes) this.scene(x)
  }
  /** What is to be set down yet: it is far ahead, so there is time. A few with each picture, and of those that have to be drawn first only one. */ private readonly jobs: (() => void)[] = []; private drawn = 0
  private works(most: number) { this.drawn = 0; for (let i = 0; i < most && this.jobs.length && this.drawn < (most > 9 ? 1e9 : 1); i++) this.jobs.shift()!() }
  private gap(t: RunnerThing) {
    const { g } = this, { m, free } = this.run.ground, { style } = this.run.o
    if (style.beside === 'street') { const l = Math.max(2, Math.round(t.long)), w = this.half * 2 + 7.2, slot = this.place(`pit/${l}`, (q) => pit(q, w, l, this.pal), t.s, 0, 0, 1, 1, t.long / l); this.scenes.push({ s: t.s + t.long, drop: () => g.batches.remove(slot) }) }
    // Where some lanes go on, planks lie over the gap.
    if (free || !t.lanes.length) return; let from = -1; for (let i = 0; i <= m.lanes; i++) { const there = i < m.lanes && !t.lanes.includes(i); if (there && from < 0) from = i; if (!there && from >= 0) { const w = (i - from) * m.wide - 0.1, x = ((from + i - 1) / 2 - (m.lanes - 1) / 2) * m.wide, l = Math.round(t.long + 1.2), stone = style.beside === 'ruins'; const slot = this.place(`bridge/${w.toFixed(1)}/${l}`, (q) => bridge(q, w, l, this.pal, stone), t.s - 0.6, x, 0, 1, 1, (t.long + 1.2) / l); this.scenes.push({ s: t.s + t.long, drop: () => g.batches.remove(slot) }); from = -1 } }
  }
  /** Does it only stand there: one of our drawings, a stone, a model of the library? */
  private still(m: RunnerModel) { return typeof m === 'string' && (m in SHAPES || m in SPECIES || this.g.assets.has('model', m) && !this.g.assets.meta('model', m)?.rig) }
  private puts(t: RunnerThing, all: RunnerModel) {
    const { run } = this, x: Shown = { t, slots: [], rolls: 0, hit: -1, tips: false, way: 0, speed: 0, there: false }, kit = typeof all === 'string' && all in SHAPES; this.shown.set(t, x); if (t.kind === 'comes' || t.kind === 'rolls') this.live.push(x)
    if (kit && run.o.wings && t.solids.length > 1) {
      // Closed above and below, open in between: each part by itself.
      const w = Math.round(t.wide * 2) / 2, l = Math.max(1, Math.round(t.long)); for (const q of t.solids) { const h = Math.round((q.y1 - q.y0) * 10) / 10; x.slots.push(this.place(`${all}/${w}/${h}/${l}/open`, (m) => SHAPES[all as RunnerShapeName](m, { w, h, l, y: 0, n: 1, pal: this.pal, rng: m.rng }), t.s, t.x, q.y0, t.wide / w, 1, 1)) }
    } else if (kit) {
      // Drawn anew for each width and length there is, in steps; the rest is a little stretching.
      const w = t.wide > 6.5 ? Math.round(t.wide) : Math.round(t.wide * 2) / 2, l = t.long > 7 ? Math.round(t.long / 4) * 4 : t.long > 2 ? Math.max(2, Math.round(t.long / 2) * 2) : Math.max(0.3, Math.round(t.long * 10) / 10), h = Math.round(t.h * 10) / 10, y = t.kind === 'high' || t.y > 0.3 && run.o.wings ? Math.round(t.y * 20) / 20 : 0, v = t.long > 7 ? 0 : Math.floor(t.dice * 997) % 2, shape: Shape = SHAPES[all as RunnerShapeName], n = Math.max(1, t.lanes.length)
      const right = t.kind === 'side' && t.side > 0, key = `${all}/${w}/${h}/${l}/${y}/${v}${right ? '/right' : ''}`; x.slots.push(this.place(key, (m) => { const o = { w, h, l, y, n, pal: this.pal, rng: m.rng }; if (right) m.group(() => shape(m, o)).scale(-1, 1, 1) /* it is drawn for the left side, looking at the way */; else shape(m, o) }, t.s, t.x, 0, t.kind === 'side' ? 1 : t.wide / w, h && t.h && !y ? t.h / h : 1, t.long / l, v + 1)); if (ROUND.has(all)) { let r = this.radii.get(key); if (!r) { const b = boxOf(this.models.get(key)!.copy()); this.radii.set(key, r = b.y + b.h / 2) } x.rolls = r }
    } else this.fits(x, all)
  }
  /** Something of the library or of the game's own, where it stands as fit.ts has found. Living beings stand there themselves. */
  private fits(x: Shown, model: RunnerModel) {
    if (typeof model === 'string' && model in SPECIES) { this.grown(x, model); return } const { g, run } = this, { t } = x, { way } = run, made = typeof model === 'function' ? (model as () => RunnerModel)() : model, b = t.box ?? run.ground.box(made)
    if (!b) { const e = x.e = figure(g, made as never, 'g.runner', { tall: clamp(t.h, 0.6, 3) }); way.place(t.s + t.long / 2, t.x, t.y, e.pos); e.yaw = way.yaw(t.s) + Math.PI; e._snap(); return }
    const { id, parts } = this.drawnWith(made), put = (s: number, x_: number, y: number, turn: number, sx: number, sy: number, sz: number) => { along(way, s, x_, y, turn, 1, _m).multiply(_r.makeScale(sx, sy, sz)).multiply(_r.makeTranslation(-b.x, 0, -b.z)); x.slots.push(g.batches.add(id, parts, _m, 240)) }, lane = run.ground.m.wide - 0.14
    // In the air whole rows are closed: as many of them, side by side and one over the other, as fill the place.
    if (run.ground.m.rows) { for (const q of t.solids) { const nx = Math.max(1, t.lanes.length || Math.round(t.wide / lane)), w = t.wide / nx, h = q.y1 - q.y0, k = w / b.w, ny = Math.max(1, Math.round(h / ((b.h - b.y) * k))); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) put(t.s + t.long / 2, t.x + (i - (nx - 1) / 2) * w, q.y0 + (j - b.y / (b.h - b.y)) * h / ny, Math.PI, k * 0.98, h / ny / (b.h - b.y), k) } return }
    const f = t.fit ?? fitOf(t.kind, b, { span: t.wide, lanes: t.lanes.length, lane, h: t.h, long: t.long, usual: t.long, under: t.y, hop: t.h, side: t.side }), round = t.kind === 'comes' ? b.rolls : t.kind === 'rolls' && b.turns, wet = (run.o.style.water ? -0.2 : 0) - (round ? b.y * f.sy : 0) /* what rolls does so on the ground, wherever its middle was drawn */, thick = t.kind === 'side' ? t.side * (Math.abs(Math.cos(f.turn)) > 0.5 ? b.w * f.sx : b.d * f.sz) / 2 : 0
    for (let i = 0; i < f.nx; i++) for (let j = 0; j < f.nz; j++) put(t.s + t.long * (j + 0.5) / f.nz, t.x + thick + (i - (f.nx - 1) / 2) * t.wide / f.nx, f.up + wet, f.turn, f.sx, f.sy, f.sz)
    if (round) x.rolls = (b.h - b.y) * f.sy / 2
  }
  /** What a model that does not live is drawn with, and the name under which all of its copies are drawn at once. */
  private drawnWith(m: RunnerModel): { id: string; parts: () => Part[] } { const made = typeof m === 'function' ? (m as () => RunnerModel)() : m, root = typeof made === 'string' ? this.g.assets.model(made, 'g.runner').root : bodyOf(made); return { id: `run:own/${typeof made === 'string' ? made : keyOf((made as { shape?: object }).shape ?? made as object)}`, parts: () => partsOf(root) } }
  /** A stone or a log, as they lie about in a landscape, as large as it has to be. */
  private grown(x: Shown, name: string) {
    const { t } = x, v = Math.floor(t.dice * 97) % (SPECIES[name].variants ?? 1), id = `grown/${name}/${v}`, parts = this.beside.species(name, v), geo = parts[0].lods[0]; let b = this.boxes.get(id); if (!b) { if (!geo.boundingBox) geo.computeBoundingBox(); const q = geo.boundingBox!; this.boxes.set(id, b = { w: q.max.x - q.min.x, h: q.max.y, d: q.max.z - q.min.z }) }
    // Long ones lie across the way; no thing is deeper than it stops anybody, by much.
    const lies = b.d > b.w * 1.25 && t.wide > t.long * 1.5, w = lies ? b.d : b.w, d = lies ? b.w : b.d, k = t.h / b.h, n = Math.max(1, Math.round(t.wide / (w * k * 1.25))), sx = t.wide / n * 1.04 / w, sz = clamp((Math.max(t.long, 0.5) * 1.35) / d, k * 0.4, k * 1.4)
    for (let i = 0; i < n; i++) { along(this.run.way, t.s + t.long / 2, t.x + (i - (n - 1) / 2) * t.wide / n, t.y - 0.04 - (this.run.o.style.water ? 0.35 : 0), (lies ? Math.PI / 2 : 0) + (i + v) % 2 * Math.PI, 1, _m).scale(_s.set(lies ? sz : sx, k, lies ? sx : sz)); x.slots.push(this.g.batches.add(`run:${id}`, () => parts, _m, 240)) }
  }
  private readonly boxes = new Map<string, { w: number; h: number; d: number }>(); private readonly radii = new Map<string, number>()
  /** Puts one of our own drawings somewhere. */
  private place(key: string, make: (m: Maker) => void, s: number, x: number, y: number, sx = 1, sy = 1, sz = 1, seed = 1, far = 240): Slot { let q = this.models.get(key); if (!q) { this.models.set(key, q = this.g.model(make, { seed })); this.drawn++ } return this.g.batches.add(`run:${key}`, () => partsOf(q!.copy()), this.where(s, x, y, sx, sy, sz), far) }
  private where(s: number, x: number, y: number, sx: number, sy: number, sz: number) { along(this.run.way, s, x, y, 0, 1, _m); return _m.scale(_s.set(sx, sy, sz)) }
  /** Each view has its own: it is gone from the one whose player has taken it. */
  private gift(c: Prize) {
    const x = c.gift as GiftSpot, own = this.run.o.options.gifts, o = own && !Array.isArray(own) && typeof own === 'object' ? (own as Record<string, { model?: RunnerModel }>)[x.kind] : undefined; if (typeof o === 'object' && o.model) { const e = figure(this.g, o.model, `g.runner gifts.${x.kind}`, { tall: 0.8 }); this.run.way.place(x.s, x.x, x.y - 0.4, e.pos); e._snap(); this.gifts.push({ c, ob: e._ob, s: x.s, drop: () => e.remove() }); return }
    const ob = this.models.get(`gift/${x.kind in GIFTS ? x.kind : 'box'}`)!.copy(); ob.matrixAutoUpdate = false; along(this.run.way, x.s, x.x, x.y, 0, 1, ob.matrix) /* where it belongs from the first picture on, however far that is */; this.root.add(ob); this.gifts.push({ c, ob, s: x.s })
  }
  private scene(x: Scene) {
    const { g, run } = this, { way } = run, pos = way.place(x.s, x.x, x.y, new Vector3()), rot = way.yaw(x.s) + Math.PI + x.turn; let out: Entity[] = []
    // What only stands there is one copy among many: a row of stalls costs no more to draw than one.
    if (typeof x.what !== 'function' && run.ground.box(x.what)) { const { id, parts } = this.drawnWith(x.what), slot = g.batches.add(id, parts, _m.compose(pos, _q.setFromAxisAngle(UP, rot), _s.setScalar(x.scale)), 240); this.scenes.push({ s: x.s, drop: () => g.batches.remove(slot) }); return }
    if (typeof x.what === 'function') { const r = guard('g.runner put', () => (x.what as (at: unknown, metres: number) => unknown)({ pos: [pos.x, pos.y, pos.z], rot }, x.s)); out = [r].flat().filter((e): e is Entity => !!e && typeof e === 'object' && 'pos' in e) } else { const e = figure(g, x.what as never, 'g.runner put'); e.pos.copy(pos); e.yaw = rot; if (x.scale !== 1) e.scale.multiplyScalar(x.scale); e._snap(); out = [e] }
    this.scenes.push({ s: x.s, drop: () => { for (const e of out) if (e.alive) e.remove() } })
  }
  /** Gates across the way that are not there yet: the finish, the best run so far. */ private readonly marks: { s: number; key: string; make: (m: Maker) => void; own?: RunnerModel }[] = []
  /** Something across the way as soon as that is known so far. */
  mark(kind: 'finish' | 'best', s: number) { const { half, pal } = this, w = half + 0.75; this.marks.push({ s, key: kind, own: kind === 'finish' ? this.run.o.style.things?.finish : undefined, make: kind === 'finish' ? (m) => arch(m, w, pal) : (m) => record(m, half, pal) }) }
  /** Ground for the next stretches. all: everything there is to do at once. */
  private builds(all = false) { const { run } = this, ready = Math.min(run.layer.ready, this.front + 215); for (const s of this.strips) { while (s.lay(ready, this.front - 34, this.holes)) if (!all) return } while (this.holes.length && this.holes[0].s1 < this.front - 60) this.holes.shift() }

  // ---- once a step, once a picture ----
  tick() {
    const { run, g } = this, back = this.back() - BACK; this.front = run.metres
    for (const [t, x] of this.shown) { if (t.s + t.long > back) break; this.drop(x); this.shown.delete(t); const i = this.live.indexOf(x); if (i >= 0) this.live.splice(i, 1) }
    for (let i = this.marks.length - 1; i >= 0; i--) { const k = this.marks[i]; if (k.s < Math.min(run.layer.ready, this.front + FAR)) { if (k.own !== undefined) this.scene({ what: k.own, s: k.s, x: 0, y: 0, turn: 0, scale: 1 }); else { const slot = this.place(`mark/${k.key}`, k.make, k.s, 0, 0); this.scenes.push({ s: k.s + 8, drop: () => g.batches.remove(slot) }) } this.scenes.sort((a, b) => a.s - b.s); this.marks.splice(i, 1) } }
    while (this.gifts.length && this.gifts[0].s < back) this.lets(this.gifts.shift()!); while (this.scenes.length && this.scenes[0].s < back - 6) this.scenes.shift()!.drop(); for (const c of this.coins) c.tick(back)
  }
  /** The last of those who still run. */ private back() { let s = Infinity; for (const w of this.run.all) if (w.alive || this.run.over) s = Math.min(s, w.s); return s === Infinity ? this.run.metres : s }
  private drop(x: Shown) { for (const s of x.slots) this.g.batches.remove(s); x.slots.length = 0; x.e?.remove() }
  frame(dt: number) {
    const { run, g } = this, w = run.all.find((x) => x.player?.local && x.alive) ?? run.all[0], s = w.was + (w.s - w.was) * g.alpha; this.works(4); this.builds(); this.beside.frame(Math.min(run.layer.ready, this.front + FAR + 60), this.front - 40, dt); GLOBALS.gFog.value.z = run.way.level(s) - 6; this.far?.frame(s, run.way.level(0) - 1.5)
    for (const x of this.live) this.moves(x, s, w); for (const c of this.coins) c.frame(dt); for (const r of this.rides) r.frame(dt); for (const x of this.worn) x.frame(dt); const t = g.time + g.alpha / 60; for (const q of this.gifts) { if (q.s > s + 130) break; if (q.drop) continue; const x = q.c.gift as GiftSpot; along(run.way, q.s, x.x, x.y + Math.sin(t * 2.6 + q.s) * 0.12, t * 1.9, 1, q.ob.matrix); q.ob.matrixWorldNeedsUpdate = true }
    for (let i = this.falls.length - 1; i >= 0; i--) if (this.falling(this.falls[i], dt)) this.falls.splice(i, 1)
  }
  /** What comes towards somebody, or crosses his way: it is there just when he is. */
  private moves(x: Shown, s: number, w: RunnerState) {
    if (x.hit >= 0 || !x.slots.length) return; const { t } = x, d = t.s - s, far = 95; if (d > far && x.there) return; x.there = true; const k = Math.max(-34, Math.min(d, far)), wet = this.run.o.style.water; let at = t.s, side = t.x
    if (t.kind === 'comes') at += k * t.speed; else { const e = this.half + 3.2, v = Math.max(6, w.speed); side = clamp(w.legs.x + t.side * k / v * 5.2, -e, e); if (Math.abs(side) >= e && k < 0) side = Math.sign(side) * (e + (-k) * 0.3) }
    // What is round rolls about its middle, just as far as it goes.
    const r = x.rolls; along(this.run.way, at, side, t.kind === 'comes' && wet ? Math.sin(this.g.time * 1.8 + t.dice * 9) * 0.1 - 0.12 : 0, 0, 1, _m); if (r) _m.multiply(_r.makeTranslation(0, r, t.long / 2)).multiply(t.kind === 'comes' ? _r.makeRotationX(at / r) : _r.makeRotationZ((side - t.x) / r)).multiply(_r.makeTranslation(0, -r, -t.long / 2)); this.carries(x)
  }
  /** Moves all that is seen of it so that its place on the way comes to _m. */
  private carries(x: Shown) {
    if (!x.at) { along(this.run.way, x.t.s, x.t.x, 0, 0, 1, _r).invert(); x.at = x.slots.map((q) => new Matrix4().multiplyMatrices(_r, q.matrix)) } for (let i = 0; i < x.slots.length; i++) this.g.batches.move(x.slots[i], _r.multiplyMatrices(_m, x.at[i]))
  }

  // ---- what happens to things ----
  private readonly falls: Shown[] = []
  /** Something was run into. tips: it falls over; else it flies in pieces. */
  breaks(t: RunnerThing | undefined, by: RunnerState, tips: boolean) {
    const x = t && this.shown.get(t), { g } = this; if (!t || !x || x.hit >= 0) return; x.hit = 0; x.tips = tips; x.way = Math.sign(t.x - by.legs.x) || 1; x.speed = by.speed; const { e } = x; if (e) { x.e = undefined; g.fx('puff', e, { scale: Math.max(0.6, t.h), sfx: false }); g.sfx('impact_soft', { at: e, volume: 0.7 }); e.remove(); return } const at = this.run.way.place(t.s, by.legs.x, 0.8, _p)
    if (tips) { g.sfx('hit_heavy', { at, volume: 0.5, vary: 0.1 }); g.fx('dust', at, { scale: 0.9, sfx: false }) } else { g.fx('debris', at, { scale: clamp(t.h, 0.8, 2) }); g.sfx('impact_wood', { at, volume: 0.8 }) } this.falls.push(x)
  }
  clears(t: RunnerThing) { const x = this.shown.get(t); if (x && x.hit < 0) { x.e?.remove(); x.e = undefined; x.hit = 0; x.tips = false; x.way = 0; x.speed = 0; this.falls.push(x) } }
  private falling(x: Shown, dt: number): boolean {
    x.hit += dt; const { t } = x, k = x.hit; if (!x.slots.length || !this.shown.has(t)) return true
    along(this.run.way, t.s + (x.way ? Math.min(k, 0.8) * x.speed * (x.tips ? 0.45 : 1.25) : 0), t.x + (x.tips ? 0 : x.way * k * 3.4), x.tips ? 0 : x.way ? k * 5.2 - k * k * 11 : -k * k * 7, 0, 1, _m)
    if (x.tips) { const a = Math.min(1.5, k * k * 26); _m.multiply(_r.makeRotationX(a)); if (t.y > 0.3) _m.setPosition(_v.setFromMatrixPosition(_m).setY(_v.y - Math.min(t.y, k * k * 13))) } else if (x.way) _m.multiply(_r.makeTranslation(0, t.h / 2, 0)).multiply(_r.makeRotationFromEuler(_e.set(k * 9, k * 5 * x.way, k * 4))).multiply(_r.makeTranslation(0, -t.h / 2, 0))
    this.carries(x); if (k < (x.tips ? 1.2 : 0.9)) return false; if (!x.tips) this.drop(x); return true
  }
  hurt(w: RunnerState) { const { g } = this; g.shake(0.55, w.who); w.player?.input.rumble(0.7, 0.2); g.sfx('hurt', { at: w.who, volume: 0.35 }); if (w.going.over === 'high') g.fx('stars', w.who.pos.clone().setY(w.who.pos.y + w.height), { scale: 0.7, sfx: false }) }
  leaves(w: RunnerState) { const { g } = this; if (w.end === 'finish') return; g.shake(w.end === 'fell' ? 0.2 : 0.7, w.who); w.player?.input.rumble(0.9, 0.3); if (w.end !== 'fell') { g.sfx('impact_soft', { at: w.who, volume: 0.9 }); g.fx('stars', w.who, { sfx: false }) } else g.sfx('whoosh', { at: w.who, pitch: 0.6 }) }
  takes(c: Prize, by: RunnerState, pulls: boolean) { for (const x of this.coins) if (x.who & by.bit) x.takes(c, by, pulls); if (by.player?.local || !by.player) this.g.sfx('coin', { volume: 0.32, pitch: 1 + Math.min(14, by.row) * 0.035 }) }
  /** What one part of the screen shows and another does not: coins and gifts that somebody has taken already, and all of whoever stands between an eye and the one it follows. */
  seen(rig: CameraRig) {
    const { coins, gifts, run, g } = this, n = g.render.rigs.indexOf(rig), i = coins[n] ? n : 0, { who } = coins[i], w = run.views[i][0], eye = rig.three.position; coins.forEach((c, k) => { c.mesh.visible = k === i }); for (const q of gifts) q.ob.visible = !(q.c.got! & who)
    const to = _v.copy(w.who.drawnAt).sub(eye); to.y += w.height * 0.55; const far = Math.max(0.1, to.lengthSq()); for (const e of this.others) {
      const mine = run.views[i].some((x) => x.who === e), h = (e as { height?: number }).height ?? 1.5, o = _p.copy(e.drawnAt).sub(eye); o.y += h * 0.5; const t = mine ? 1 : o.dot(to) / far, off = o.addScaledVector(to, -t).length(), wide = 0.34 * h + 0.3 * t; g.materials.paint(e._ob).there = t > 0.05 && t < 0.94 ? 0.16 + 0.84 * smooth(wide, wide + 0.7, off) : 1
    }
  }
  /** Those who may come between an eye and somebody else. */ private others: Entity[] = []
  /** Everybody is there: who may have to be seen through is told so before the first picture. */ private crowd() { const { run } = this; this.others = [...run.views.length > 1 ? run.all.map((w) => w.who) : [], ...run.chaser ? [run.chaser.e] : []]; for (const e of this.others) this.g.materials.paint(e._ob).there = 1 }
  private lets(q: (typeof this.gifts)[number]) { if (q.drop) q.drop(); else q.ob.removeFromParent() }
  /** Coins that were not there before. */ strews(l: readonly Prize[]) { for (const c of this.coins) c.add(l) }
  /** Takes everything off the way while the scene goes on: another run comes. */ empties() { this.jobs.length = 0; for (const x of this.shown.values()) this.drop(x); this.shown.clear(); this.live.length = this.falls.length = 0; for (const q of this.gifts.splice(0)) this.lets(q); for (const x of this.scenes.splice(0)) x.drop(); this.dispose() }
  /** Everything of it goes. */ dispose() { this.beside.dispose(); this.far?.dispose(); for (const r of this.rides) r.dispose(); for (const x of this.worn) x.dispose(); for (const s of this.strips) s.dispose(); for (const c of this.coins) c.dispose(); this.root.removeFromParent() }
}

// ---- coins ----
class Coins {
  readonly mesh: InstancedMesh; private readonly free: number[] = []; private readonly there: { c: Prize; i: number; /** Seconds since somebody has it, and who. */ t: number; by?: RunnerState }[] = []; private first = 0; private readonly flies: (typeof this.there)[number][] = []
  constructor(readonly g: Game, readonly show: Show, own: RunnerModel | false | undefined, /** Those whom its view shows, a bit for each. */ readonly who: number) {
    const made = own ? typeof own === 'string' ? g.assets.model(own, 'g.runner coins').root : typeof own === 'function' ? (own as () => Sculpture)() : own as Sculpture : g.model(coin), part = partsOf(bodyOf(made))[0], geo = part.lods[0].clone().applyMatrix4(part.local) as BufferGeometry, material = (Array.isArray(part.material) ? part.material[0] : part.material).clone() as MeshStandardMaterial; if (own) { geo.computeBoundingBox(); const b = geo.boundingBox!, k = typeof own !== 'string' ? 1 /* as large as it was drawn */ : 0.62 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); geo.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2).scale(k, k, k) }
    // They turn in the shader, each a little after the one before it: nothing has to be sent for it.
    hook(material as Material, { name: 'coins', surface: 's.glow += s.albedo * 0.35;', vertex: 'let ca = g.time * 3.4 + in.im3.x * 0.35 + in.im3.z * 0.35; let cc = cos(ca); let cs = sin(ca); p = vec3f(p.x * cc + p.z * cs, p.y + sin(g.time * 2.2 + in.im3.x + in.im3.z) * 0.05, p.z * cc - p.x * cs); n = vec3f(n.x * cc + n.z * cs, n.y, n.z * cc - n.x * cs);' })
    const m = this.mesh = new InstancedMesh(geo, material, COINS); m.name = 'coins'; m.frustumCulled = false; m.castShadow = true; m.matrixAutoUpdate = false; m.userData.noCollide = true; for (let i = COINS - 1; i >= 0; i--) { this.free.push(i); m.setMatrixAt(i, GONE) } m.count = 0; show.root.add(m)
  }
  add(l: readonly Prize[]) { for (const c of l) { const i = this.free.pop(); if (i === undefined) return; this.show.run.way.place(c.s, c.x, c.y, _p); this.mesh.setMatrixAt(i, _m.makeTranslation(_p.x, _p.y, _p.z)); this.there.push({ c, i, t: -1 }); this.mesh.count = Math.max(this.mesh.count, i + 1) } this.mesh.instanceMatrix.needsUpdate = true; const { there, first } = this; for (let k = Math.max(first + 1, there.length - l.length); k < there.length; k++) if (there[k].c.s < there[k - 1].c.s) { there.push(...there.splice(first).sort((a, b) => a.c.s - b.c.s)); break } }
  takes(c: Prize, by: RunnerState, pulls: boolean) { const { there } = this; for (let k = this.first; k < there.length; k++) if (there[k].c === c) { const x = there[k]; x.t = 0; x.by = by; if (pulls) this.flies.push(x); else this.ends(x, true); return } }
  private ends(x: (typeof this.there)[number], shines: boolean) { x.t = 9; this.mesh.setMatrixAt(x.i, GONE); this.mesh.instanceMatrix.needsUpdate = true; if (shines) { const { g } = this; this.show.run.way.place(x.c.s, x.c.x, x.c.y, _p); g.fx('sparkle', _p, { scale: 0.45, color: '#ffd76a', sfx: false }) } }
  tick(back: number) { const { there } = this; while (this.first < there.length && there[this.first].c.s < back) { const x = there[this.first++]; if (x.t < 9) this.ends(x, false); this.free.push(x.i) } if (this.first > 256) { there.splice(0, this.first); this.first = 0 } }
  /** Those that a magnet draws fly to whoever has it. */
  frame(dt: number) { for (let k = this.flies.length - 1; k >= 0; k--) { const x = this.flies[k]; x.t += dt; if (x.t >= 0.22 || !x.by) { this.flies.splice(k, 1); this.ends(x, false); continue } const u = (x.t / 0.22) ** 2, to = x.by.who.drawnAt; this.show.run.way.place(x.c.s, x.c.x, x.c.y, _p); _p.lerp(_v.set(to.x, to.y + x.by.height * 0.5, to.z), u); this.mesh.setMatrixAt(x.i, _m.makeTranslation(_p.x, _p.y, _p.z)); this.mesh.instanceMatrix.needsUpdate = true } }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as Material).dispose(); this.mesh.dispose() }
}
const GONE = new Matrix4().makeTranslation(0, -900, 0)
/** Hundreds of them are drawn at once, so few corners do: a disc with a rim and a star on both sides. */
const coin = (m: Maker) => { m.paint('#ffc42e', 'gold'); m.cylinder(0.29, 0.07, { sides: 18, bevel: 0 }).turn(Math.PI / 2, 0, 0); const star = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.085 : 0.19; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number] }); m.paint('#fff0a8', 'gold'); m.plate(star, 0.1, 0) }
const bridge = (m: Maker, w: number, l: number, p: Palette, stone: boolean) => { if (stone) { m.paint(p.stone, 'stone'); m.box(w, 0.5, l, 0.06).noise(0.02, 2).at(0, -0.24, l / 2); m.paint(p.top); m.box(w * 0.4, 0.03, l * 0.5, 0.01).at(w * 0.2, 0.012, l * 0.4); return } const n = Math.round(l / 0.42); m.row(n, l / n, () => { m.paint(p.wood, 'wood'); m.box(w, 0.09, l / n - 0.04, 0.015).turn(0, m.rng.range(-0.012, 0.012), 0) }, 'z').at(0, -0.035, l / 2); m.paint(p.bark, 'wood'); m.both(() => m.box(0.14, 0.2, l, 0.02).at(w / 2 - 0.2, -0.17, l / 2)) }
/** Where a street is dug up: earth, pipes and what holds it back. */
const pit = (m: Maker, w: number, l: number, p: Palette) => { m.paint('#6b4f37', 'clay'); m.box(w, 0.3, l + 1, 0).noise(0.06, 2).at(0, -3.4, l / 2); for (const z of [-0.12, l + 0.12]) { m.paint('#7a5b40', 'clay'); m.box(w, 3.3, 0.24, 0).noise(0.03, 1).at(0, -1.72, z); m.paint('#8a8d92', 'stone'); m.box(w, 0.34, 0.26, 0.02).at(0, -0.2, z) } for (const [x, y, r, c] of [[-0.6, -2.3, 0.34, p.metal], [w * 0.2, -1.7, 0.2, '#b5694c'], [-w * 0.28, -2.8, 0.26, '#4f7f8f']] as const) { m.paint(c, 'metal'); m.cylinder(r, l + 0.3, { sides: 12, bevel: 0 }).turn(Math.PI / 2, 0, 0).at(x, y, l / 2); m.cylinder(r + 0.06, 0.18, { sides: 12 }).turn(Math.PI / 2, 0, 0).at(x, y, l * 0.5) } m.paint('#75573d', 'clay'); m.both(() => m.box(0.3, 3.3, l, 0).noise(0.04, 1).at(w / 2, -1.6, l / 2)); m.paint(p.accent, 'paint'); for (const z of [-0.5, l + 0.5]) m.box(w * 0.86, 0.02, 0.16, 0).at(0, 0.012, z) }
/** The finish: two posts and a chequered banner between them, high enough for whoever leaps. */
const arch = (m: Maker, w: number, p: Palette) => {
  m.both(() => { m.paint(p.second, 'paint'); m.cylinder(0.2, 5.4, { sides: 16 }).at(w, 2.7, 0); m.paint(p.main, 'paint'); for (const y of [0.5, 1.7, 2.9, 4.1]) m.cylinder(0.215, 0.6, { sides: 16 }).at(w, y, 0); m.paint(p.stone, 'stone'); m.box(0.8, 0.36, 0.8, 0.05).at(w, 0.18, 0); m.paint('#ffd23f', 'gold'); m.ball(0.3, 16).at(w, 5.6, 0) })
  const n = Math.round(w * 2 / 0.42), k = w * 2 / n; for (let r = 0; r < 3; r++) m.row(n, k, (i) => { m.paint((i + r) % 2 ? '#f7f4ec' : '#1f2329', 'cloth'); m.box(k + 0.004, 0.4, 0.07, 0) }).at(0, 4.2 + r * 0.4, 0); m.paint(p.main, 'paint'); m.box(w * 2 + 0.3, 0.12, 0.14, 0.03).at(0, 5.26, 0); m.box(w * 2 + 0.3, 0.12, 0.14, 0.03).at(0, 3.94, 0)
  for (let r = 0; r < 2; r++) m.row(n, k, (i) => { m.paint((i + r) % 2 ? '#f7f4ec' : '#1f2329', 'paint'); m.box(k, 0.02, 0.42, 0) }).at(0, 0.012, r * 0.42 - 0.2)
}
/** So far somebody came before: a golden line on the ground and a flag on either side. */
const record = (m: Maker, half: number, p: Palette) => { m.paint('#ffd23f', 'gold'); m.box(half * 2, 0.024, 0.34, 0).at(0, 0.012, 0); m.both(() => { m.paint(p.second, 'paint'); m.cylinder(0.045, 3.2, { sides: 8 }).at(half + 0.45, 1.6, 0); m.paint('#ffc22e', 'cloth'); m.plate([[0, 0], [1, -0.12], [0.78, -0.42], [1, -0.72], [0, -0.8]], 0.03, 0).at(half + 0.45, 3.15, 0); m.paint('#fff3c4', 'cloth'); m.plate(Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.09 : 0.21; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number] }), 0.05, 0).at(half + 0.86, 2.74, 0) }) }
/** What gifts look like: something in a ring of light, seen from afar. */
const halo = (m: Maker, c: string) => { m.paint(c, 'neon'); m.ring(0.56, 0.03).turn(Math.PI / 2, 0, 0) }
const GIFTS: Record<string, (m: Maker) => void> = {
  magnet: (m) => { halo(m, '#ff5a6a'); horseshoe(m) },
  shield: (m) => { halo(m, '#5ad0ff'); m.paint('#2f7fd0', 'gloss'); m.plate([[-0.27, 0.26], [0, 0.34], [0.27, 0.26], [0.25, -0.06], [0, -0.34], [-0.25, -0.06]], 0.1); m.paint('#f2f4f6', 'metal'); m.plate([[-0.17, 0.17], [0, 0.22], [0.17, 0.17], [0.15, -0.04], [0, -0.21], [-0.15, -0.04]], 0.14) },
  boots: (m) => { halo(m, '#7dff9a'); m.both(() => { m.paint('#3fae5a', 'leather'); m.box(0.16, 0.3, 0.18, 0.05).at(0.13, 0.08, -0.04); m.box(0.17, 0.14, 0.34, 0.06).at(0.13, -0.1, 0.04); m.paint('#f2f4f6', 'metal'); m.ring(0.07, 0.02).at(0.13, -0.21, 0.04); m.ring(0.07, 0.02).at(0.13, -0.27, 0.04) }) },
  double: (m) => { halo(m, '#ffd23f'); for (const [x, y, z] of [[-0.12, 0.09, 0.03], [0.12, -0.09, -0.03]]) { m.group(() => coin(m)).scale(0.72).at(x, y, z) } },
  wings: (m) => { halo(m, '#ffffff'); m.paint('#fdfdff', 'cloth'); m.both(() => { for (let i = 0; i < 4; i++) m.plate([[0, 0], [0.34 - i * 0.05, 0.16 - i * 0.05], [0.44 - i * 0.07, 0.04 - i * 0.07], [0.1, -0.06]], 0.05).turn(0, 0, -i * 0.3).at(0.03, 0.12 - i * 0.07, i * 0.02) }); m.paint('#ffd23f', 'gold'); m.ball(0.09, 12) },
  heart: (m) => { halo(m, '#ff7aa0'); m.paint('#e8324f', 'gloss'); m.blob([[-0.12, 0.1, 0, 0.17], [0.12, 0.1, 0, 0.17], [0, -0.05, 0, 0.17], [0, -0.17, 0, 0.09]], 0.12, 24) },
  box: (m) => { halo(m, '#ffb0f0'); m.paint('#8a5cf0', 'paint'); m.box(0.44, 0.38, 0.44, 0.04); m.paint('#ffd23f', 'cloth'); m.box(0.46, 0.4, 0.1, 0.01); m.box(0.1, 0.4, 0.46, 0.01); m.both(() => m.ring(0.09, 0.03).turn(Math.PI / 2, 0, 0.5).at(0.08, 0.25, 0)) },
}
/** What is drawn of a model of the game's own: one from g.model, or an object of three.js. */
const bodyOf = (m: unknown): Object3D => (m as Object3D).isObject3D ? m as Object3D : (m as Sculpture).copy()
const keys = new WeakMap<object, string>(); let count = 0
const keyOf = (o: object) => { let k = keys.get(o); if (!k) keys.set(o, k = `own${count++}`); return k }
