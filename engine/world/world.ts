// g.world({ biome: 'meadow' }) makes a landscape: land, ground, water, plants, landmarks, light and air. The parts are
// in the files beside this one; this one holds the options, the World object and what a game calls.
import { BufferGeometry, Color, Float32BufferAttribute, Object3D, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed, suggest, warn } from '../core/errors'
import { loading } from '../core/loading'
import { Rng, clamp, noise2, smooth, toVec, type Place, type Tint } from '../core/math'
import { underfoot } from './underfoot'
import { beyond, type Laid, type PaveKind } from './pave'
import { GLOBALS } from '../gpu/globals'
import type { Eye } from '../render/eyes'
import { BIOMES, type BiomeDef, type BiomeName, type WaterKind } from './biomes'
import { GrassField, type GrassKind, type GrassLayer, type GroundSource } from './grass'
import { Shape } from './flora'
import { Shore, digBed, digPool, dress, dressBed, spring } from './basin'
import { Chart } from './chart'
import { Ground, type GroundSpec, type Surface } from './ground'
import { HotLamps, lit, NearLamp, shineMap, type Ember, type Hot } from './glow'
import { horizon } from './horizon'
import { LANDMARKS, plainStone, type Landmark } from './landmarks'
import { Land, STRIP, type Edge, type Horizon, type XZ } from './land'
import { mapImage, ownMap, type MapImage, type WorldMap } from './map'
import { Above } from './above'
import { patchSource } from './patch'
import { runs, sightsOf, type Sight } from './sights'
import { Plants, type PlantRule, type Taken } from './plants'
import { SPECIES } from './species'
import { Terrain } from './terrain'
import { Wide, type Box } from './wide'
import { bridge } from './wide/bridges'
import { coneOf } from './wide/relief'
import type { Grid } from './wide/tile'
import { Woods } from './wide/woods'
import { trail } from './trail'
import { REAL, REAL_NAMES, realBiome } from './real'
import { Rim } from './rim'
import { clearings, marks } from './strip'
import { REAL_PLACES, roadside, type RoadsideOptions } from './places'
import { ripplesOf } from './ripples'
import type { SkyOptions } from './sky'
import { installBoard } from './board'
export { Board } from './board'
export type { BoardBiome, BoardEdge, BoardOptions, BoardPool, BoardSight } from './board'
import type { Prop } from './props'
import { wakesOf } from './wakes'
import { float, floats, plunge, poolAt, spray, struck } from './afloat'
import { Water, courseOf, inspect, meet, type WaterOptions } from './water'

export type { BiomeName, WaterKind, GrassKind, Edge, Surface, WorldMap, Landmark }
export type { WaterArea, WaterOptions } from './water'
export type { RoadsideOptions }
export { World, Water }
/** What a layer of the ground is called that has no name: two grounds, cliff, path, shore, heights; and the number of ice that lies on it. */ const BARE: Surface[] = ['grass', 'grass', 'rock', 'path', 'sand', 'snow'], ICE = -1
export interface FlatOptions {
  /** The middle. */ at: Place
  /** Radius in metres. */ r: number
  /** Height of the level ground. Default: the average of what was there. */ height?: number
  /** What lies there instead of grass: 'square' (paved), 'deck' (boards), 'carpark', 'dancefloor', 'court', or 'earth' for bare trodden ground. More of it, as rectangles and colours: g.pave. */ ground?: PaveKind
}
export interface PathOptions {
  /** Metres across. Default 3. */ width?: number
}
export interface RunwayOptions {
  /** Metres across. Default 18. */ width?: number
  /** Height of the level ground. Default: the average of what was there. */ height?: number
}
export interface WorldOptions {
  /** Which landscape. Default 'meadow'. */
  biome?: BiomeName
  /** Side of the square people play in, in metres, up to 8000. Default 200. The view goes on far beyond. Over 1200 m it gets mountains, rivers, lakes and deep woods of its own, and whoever is far from every player rests (docs open-world). */
  size?: number
  /** Same seed, same world. Default: the game's seed. */
  seed?: number | string
  /** Height of the hills: 0 is flat, 1 suits the biome, 2 is wild. */
  hills?: number
  /** Height of the water, or false for none. Default: what suits the biome, at height 0. */
  water?: number | false
  /** Height of the waves of that water in metres: 0.2 a calm bay, 0.5 a sea, 1.5 a storm. Default: what suits the biome. */
  waves?: number
  /** Time of day, passed to g.sky. Default: what suits the biome. */
  time?: string | number
  /** Passed to g.sky. Default: what suits the biome. */
  weather?: string
  /** Set false to leave the sky alone, when you call g.sky yourself. */
  sky?: boolean
  /** How many rivers run down from the heights of a land of over 1200 m, or your own, each a list of points from its spring to its mouth: [[[300, -200], [80, 60], [-400, 500]]]. Default: about one for each kilometre, where it is not dry. false: none. */
  rivers?: number | Place[][] | false
  /** How deep rain has cut gullies into steep slopes: 0 not at all, 1 what suits the biome, 2 wild. In a land of over 1200 m those of your own height() get them too, 0.6 deep unless you say otherwise. It only takes away, and digs nothing dry below the water; with 0 every height stays as you say. */
  rain?: number
  /** How many trees and other large plants, compared with normal. */
  trees?: number
  /** How dense the grass is: 0 none, 1 normal. */
  grass?: number
  /** Metres that mown grass is high, 0.12 say: then the edges of paths and what world.lawn() has gone over are a lawn, short and thick, instead of a few tufts. Default: nothing is mown. */
  lawn?: number
  /** How many small things: flowers, ferns, pebbles, logs. */
  details?: number
  /** Places to make level, for buildings and arenas: only grass grows on them. They level your own height as well, but keep a pit or mound it makes well inside them. */
  flat?: FlatOptions[]
  /** Airstrips, each [from, to]: level ground without a tree before its ends, drawn, marked with white boards and on the map. A plane needs about 250 m: [[[0, 40], [0, 340]]]. world.runway() lays one later. */
  runways?: [Place, Place][]
  /** Your own paths, each a list of points. Without them a few trails lead to the landmarks. false: no paths. */
  paths?: Place[][] | false
  /** Width of the paths. */
  width?: number
  /** Library materials instead of the painted ground: { path: 'cobblestone' }. Search: ./geco find --kind material ground */
  materials?: GroundOptions
  /** false: no feet, paws or wheels leave prints in snow, sand and mud (docs regions). */
  prints?: boolean
  /** How the world ends. Default: what suits the biome. */
  edge?: Edge
  /** What stands far away. Default: what suits the biome. High ones hide a low sun: for a sunrise over snow take { biome: 'snow', edge: 'none', horizon: 'plain' }, or 'sea'. */
  horizon?: Horizon
  /** Set false for no landmarks, or name the ones you want: 'arch', 'ruin', 'tower', 'windmill', 'shipwreck' … */
  landmarks?: boolean | string[]
  /** Your own heights: (x, z, natural) => metres. Add to natural, or ignore it. The same place must always get the same height: a large land is worked out while people walk through it. */
  height?: (x: number, z: number, natural: number) => number
  /** Set false for clear air: no pollen, leaves or fireflies. */
  motes?: boolean
  /** Set false to leave the background sound alone. */
  ambience?: boolean
  /** 'hero' is painterly; 'real' is photo-scanned, to go with real_ people and things (forest, pinewood, autumn, snow, tundra, swamp, farmland, beach, desert, canyon, graveyard); 'toy' is plain and rounded, to go with toy_ and low_ models. */
  style?: 'hero' | 'real' | 'toy'
}
export interface SiteOptions { /** Turn in radians; 0 looks along +Z. A pier finds the water by itself. */ rot?: number }
export interface GroundOptions {
  /** The open ground. */ ground?: string
  /** Paths, such as 'cobblestone' or 'gravel'. */ path?: string
  /** Steep slopes and rocks. */ cliff?: string
  /** The water's edge. */ shore?: string
}
export interface SpotOptions {
  /** Only near here. */ near?: Place
  /** Within this many metres of near, or of the middle. */ r?: number
  /** At least this far from this place (the middle if left out): keeps things away from where players start. */ from?: Place | number
  /** Metres between the spots. */ apart?: number
  /** Free ground around each, in metres. Default 1. */ room?: number
  /** Only on this kind of ground. */ on?: Surface
  /** Only at the water's edge. */ shore?: boolean
}
export interface ScatterOptions {
  /** How many. */ count: number
  /** Only within this many metres of from (or of the middle). */ r?: number
  /** The middle of the area. */ from?: Place
  /** [minX, minZ, maxX, maxZ] instead of a circle. */ area?: [number, number, number, number]
  /** Places to keep clear, each [x, z, radius]. */ avoid?: [number, number, number][]
  /** Smallest and largest size. Default [0.85, 1.2]. */ scale?: [number, number]
  /** Metres between them. Default: their own size. */ apart?: number
  /** Only on this kind of ground. */ on?: Surface
  /** Steepest ground, as rise per metre. Default 0.6. */ steep?: number
  /** Makes each one an entity you can find with g.all(tag). Leave it out for scenery, which is far cheaper. */ tag?: string
  /** Health for each one; needs tag. */ hp?: number
  /** 'none' lets people walk through. */ body?: 'static' | 'none' | 'dynamic'
  /** Leans with the ground, 0..1. */ tilt?: number
  /** Another number, another arrangement. */ seed?: number | string
}
export interface IvyOptions {
  /** The middle of its foot, on the wall it grows on: [4, 0, 6]. */ at: Place
  /** How wide and how high it grows, in metres: [4, 5]. */ size: [number, number]
  /** The way it faces, in radians. Default 0: towards +Z, with the wall behind it. */ rot?: number
  /** Radius of a round tower that it grows on, whose middle is behind at: it goes round it. */ round?: number
  /** Yellow blossoms among its leaves. */ bloom?: boolean
  /** Whoever has the skill 'climb' goes up it. Default true. */ climb?: boolean
  tag?: string | string[]
}
export interface GrassOptions {
  /** What grows. Default 'grass'. */ kind?: GrassKind
  /** Where: the middle. */ at?: Place
  /** Metres from the middle to the edge. Default 20. */ r?: number
  /** Metres tall. */ tall?: number
  /** Plants per square metre. */ density?: number
  /** Colours of tips or petals. */ colors?: string[]
  /** Colour of the blades. Default: that of the ground. */ color?: Tint
}
/** Scenery made by g.scatter. */
export class Scatter {
  constructor(readonly world: Scenery, private all: Taken[]) {}
  /** Those that still stand. */ get items() { return this.all = this.all.filter((t) => !t.gone) }
  /** Takes away those within a circle, or all of them. */
  remove(at?: Place, r = 1) { const p = at === undefined ? null : toVec(at); for (const t of this.items) if (!p || (t.x - p.x) ** 2 + (t.z - p.z) ** 2 < r * r) this.world.plants.remove(t) }
  get count() { return this.items.length }
}

/** Plants and rocks without a landscape: what g.scatter uses in a level of your own. */
class Scenery { constructor(readonly plants: Plants) {} }

/** Up to so many metres all of a land is worked out at once; a larger one in pieces: see wide.ts. */ const SMALL = 1200
/** Where a lake is full of these, so is the river that feeds it. */ const THICK = new Set<WaterKind>(['swamp', 'slime', 'toxic', 'lava'])
/** So many metres one sees over it. */ const FAR = 14000
const _g = { x: 0, z: 0 }, _at = new Vector3()
/** Metres from the floor of a house to a place, 0 on it. */ const from = (f: Floor, x: number, z: number) => { const a = Math.max(0, Math.abs(x - f.x) - f.w / 2), b = Math.max(0, Math.abs(z - f.z) - f.d / 2); return Math.sqrt(a * a + b * b) }
/** A floor that lies on the land: its middle, how wide and deep it is, and the height of the ground under it. */
interface Floor { x: number; z: number; w: number; d: number; y: number }
class World extends Scenery {
  readonly biome: BiomeName; readonly def: BiomeDef; readonly size: number; readonly seed: number
  /** Height grid, drawn ground and collider. A land of kilometres has no grid of all of it: change it with stamp(), which every piece gets. */ readonly terrain: Terrain; /** @internal The same, whichever of the two it is. */ readonly soil: Terrain | Wide
  /** The shape of the land: river, lakes, trails. */ readonly land: Land
  /** The ground's material and colours. */ readonly ground: Ground
  readonly fields: GrassField[] = []
  /** The biome's own water. */ readonly sea?: Water
  /** Where the landmarks stand. */ readonly landmarks: Landmark[] = []
  /** @internal Where it ends, for feet and for wings. */ readonly rim: Rim
  /** Objects that belong to the landscape. */ readonly root = new Object3D()
  /** Milliseconds each part took to make. */ readonly timing: Record<string, number> = {}
  /** Did all that can be seen of a land of kilometres stand once? */ private grown = false; private dirty = false; private grassAmount: number; private details: number; private readonly lawns: number; private quality = ''; private image?: WorldMap; private mapped = false; private levels: number | null; /** Made of scanned things? */ readonly real: boolean = false; /** @internal has said that somebody fell under it */ told = false

  constructor(readonly g: Game, o: WorldOptions) {
    const real = o.style === 'real', name = o.biome ?? (real ? 'forest' : 'meadow'), painted = pickNamed(BIOMES, name, 'biome', 'g.world'), b = real ? scanned(g, name, painted) : painted, clock = () => performance.now(); let t = clock(); const lap = (n: string, k: Record<string, number>) => { const u = clock(); k[n] = Math.round((u - t) * 10) / 10; t = u }, timing: Record<string, number> = {}
    const size = o.size ?? 200; if (!(size >= 40 && size <= 8000)) fail(`g.world(): size ${size} is out of range.`, 'Use 40 to 8000 metres: 200 is a good size to walk, 500 to drive, 4000 to fly and to explore.')
    if (Array.isArray(o.rivers) && size <= SMALL) fail(`g.world(): rivers with points are for lands of over ${SMALL} m, and this one has ${size}.`, 'Here a stream is g.water({ path: [[-30, 10], [0, 14], [30, 8]], width: 4 }), after g.world().')
    let seed = 2166136261; for (const c of `${o.seed ?? g.seed}/${name}`) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0
    const wide = size > SMALL, terrain = wide ? new Wide(g, size) : new Terrain(g, size), level = o.water === false ? null : typeof o.water === 'number' ? o.water : b.level, lines = (l: Place[][], what: string) => l.map((p, i) => { if (!Array.isArray(p) || p.length < 2) fail(`g.world(): ${what}[${i}] needs at least two points.`, `Example: ${what}: [[[0, 0], [20, 10], [40, 0]]].`); return p.map((q) => { const v = toVec(q, new Vector3(), undefined, `g.world ${what}`); return { x: v.x, z: v.z } }) }), given = o.paths ? lines(o.paths, 'paths') : undefined
    const land = new Land(terrain, { shape: b.shape, edge: pickNamed(EDGES, o.edge ?? b.edge, 'edge', 'g.world'), horizon: o.horizon ? pickNamed(HORIZONS, o.horizon, 'horizon', 'g.world') : o.edge === 'water' && b.edge !== 'water' ? 'islands' : b.horizon, far: b.far, erode: (b.erode ?? 0) * (o.rain ?? (wide && o.height ? 0.6 : 1)), level, ice: b.water === 'ice', hills: o.hills ?? 1, seed, river: level === null ? undefined : b.river, lakes: level === null ? undefined : b.lakes, trails: o.paths === false || given ? 0 : b.trails, trail: o.width ?? b.trail, paths: given, runways: o.runways && lines(o.runways, 'runways') as [XZ, XZ][], flat: (o.flat ?? []).map((f) => { const v = toVec(f.at); return { x: v.x, z: v.z, r: f.r, y: f.height } }), cone: wide && name === 'volcano' && !o.height ? coneOf(seed, size / 2) : undefined, rivers: o.rivers === false || level === null || b.water === 'ice' ? 0 : Array.isArray(o.rivers) ? lines(o.rivers, 'rivers') : o.rivers ?? (name === 'beach' && !o.height ? 0 : Math.round(size / 1100)), ocean: b.water === 'ocean', cover: b.cover, patchy: b.patchy, dry: b.water === 'ocean' ? (b.ground.shore ?? 0.9) * 0.95 : undefined, height: o.height })
    for (const [what, l] of [['flat', land.o.flat], ['paths', land.o.paths?.flat()], ['runways', land.o.runways?.flat()], ['rivers', Array.isArray(land.o.rivers) ? land.o.rivers.flat() : undefined]] as [string, XZ[] | undefined][]) { const q = l?.find((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > size / 2); if (q) warn(`g.world({ ${what} }): [${q.x}, ${q.z}] lies outside: a land of ${size} m ends ${size / 2} m from its middle.`, 'Places are counted from the middle, metres to the right and down the map. Put it nearer, or give a larger size.') }
    land.sculpt(); lap('land', timing); g.terrainHeight = (x, z) => terrain.height(x, z); g._aboutHeight = terrain.wide ? (x, z) => terrain.rough(x, z) : g.terrainHeight; g.grassHeight = (x, z) => this.sward(x, z)
    const toy = o.style === 'toy', spec = wide ? topped(b) : b.ground, ground = new Ground(g, terrain, o.materials ? dressed(g, spec, o.materials) : spec, level ?? -1e4, toy, b.leaf); lap('ground', timing)
    super(new Plants(g, terrain, ground, { crystals: b.crystals, mossy: b.mossy, glow: b.glow, toy }))
    this.timing = timing; this.real = real; this.biome = name; this.def = b; this.size = size; this.seed = seed; this.soil = terrain; this.terrain = terrain as Terrain; this.land = land; this.ground = ground; this.levels = level; this.quality = g.render.quality.name; this.grassAmount = o.grass ?? 1; this.details = o.details ?? 1; this.lawns = o.lawn ?? 0
    this.root.name = 'world'; g.scene.add(this.root); this.root.add(terrain.build(ground.material))
    if (land.bridges.length) { const rng = new Rng(`bridges/${seed}`); for (const c of land.bridges) bridge(g, this.root, this.plants.flora, c, rng) }
    if (o.landmarks !== false) this.raise(Array.isArray(o.landmarks) ? o.landmarks : b.sights, Array.isArray(o.landmarks)); for (const f of land.o.flat ?? []) this.plants.take({ x: f.x, z: f.z, r: f.r + 0.5, site: true }); for (const s of land.strips) { marks(this.root, this.plants.flora, s); for (const q of clearings(s)) this.plants.take({ ...q, site: true }) } lap('landmarks', timing)
    const small = (r: PlantRule) => r.per * ([r.what].flat().every((w) => (this.plants.look(w)?.room ?? 0.4) < (real ? 0.79 : 0.95)) ? o.details ?? 1 : o.trees ?? 1); const rules = b.plants.map((r) => ({ ...r, per: small(r) })); if (terrain.wide) land.woods = terrain.woods = this.plants.woods = new Woods(this.plants, land, terrain, rules, seed, name); if (terrain.wide) { terrain.forget(this.plants.woods!.from) /* they show woods as a colour */; this.wooded(terrain, ground); const { edge, horizon, far, erode, level, hills, seed: dice, ocean, cone } = land.o; terrain.order = { key: `${land.key}/${ocean}/${erode}`, biome: name, half: terrain.half, own: !!o.height, spec: { edge, horizon, far, erode, level, hills, seed: dice, ocean, cone } } } if (b.frame && (o.trees ?? 1) > 0) this.plants.frame(b.frame, 5, land, seed); if (!terrain.wide) this.plants.grow(rules, land, seed, 1); lap('plants', timing)
    terrain.finish(); ground.paintMap(); lap('finish', timing)
    if (!terrain.wide) this.root.add(horizon(g, land, ground, { wood: b.wood, leaf: b.leaf, erode: b.erode, snow: b.peaks })); lap('horizon', timing)
    this.sow()
    if (level !== null && b.water !== 'ice') { this.sea = new Water(g, { level, kind: b.water, ...b.tone, waves: o.waves ?? b.waves }, terrain); waters.push(this.sea); if (!terrain.wide) { if (land.river) this.sea.course(land.river, land.o.river!.width); const wide = land.o.river?.width ?? 0, wet = [...land.lakes.map((l) => ({ x: l.x, z: l.z, r: l.r * 1.4 })), ...(land.river ?? []).filter((_, i) => i % 4 === 0).map((p) => ({ x: p.x, z: p.z, r: wide * 2 + 12 }))]; if (wet.length) this.sea.places = wet } }
    if (b.water === 'ice' && terrain.wide && level !== null) waters.push(new Water(g, { kind: 'ice', level }, terrain)); else if (b.water === 'ice') for (const l of land.lakes) if (l.shore) waters.push(new Water(g, { kind: 'ice', level: level!, area: { at: [l.x, 0, l.z], r: l.r } }, terrain, { shore: l.shore }))
    for (const r of land.rivers) { waters.push(new Water(g, { kind: b.water && THICK.has(b.water) ? b.water : 'river', path: [], ...b.tone }, terrain, { line: r })); spring(this.plants, r, new Rng(`spring/${seed}/${r[0].x}`)) }
    { const c = land.o.cone; if (c) { const y = Math.round(land.mean(c.x, c.z, 20)); land.level(c.x, c.z, c.hole * 0.72, c.hole * 1.05, y); waters.push(this.pour({ kind: 'lava', area: { at: [c.x, 0, c.z], r: c.hole * 0.55 }, level: y - 0.4 })) } }
    lap('water', timing); if (!terrain.wide) b.extra?.(this); this.rim = new Rim(g, land, (x, z) => (land.plan ?? this).height(x, z)); lap('fence', timing)
    this.shine(); if (o.sky !== false) this.light(o)
    if (o.ambience !== false) { (g as any).ambience?.(b.ambience); this.murmur() }
    const audio = (g as any).audio; if (audio) audio.surface = this.underfoot; lap('sky', timing)
  }
  /** Running water is heard from its banks. */
  private murmur() {
    const say = (name: string, x: number, y: number, z: number, o: object) => { try { (this.g as any).sfx?.(name, { at: [x, y, z], loop: true, bus: 'ambience', ...o }) } catch { /* this build has no such sound */ } }
    if (this.land.river) this.sea?.sounds(this.land.river.filter((p) => this.inside(p.x, p.z)).map(({ x, z }) => ({ x, z })), this.land.o.river!.width)
    for (const m of this.landmarks) if (m.name === 'waterfall') say('river', m.x, this.height(m.x, m.z) + 3, m.z, { range: 48, volume: 1.3, pitch: 0.75 })
  }
  /** What footsteps sound like: the ground, unless someone stands on a thing above it. */
  private underfoot = (x: number, z: number, e?: Entity) => e && e.pos.y > this.height(x, z) + 0.6 ? undefined : this.g.surfaceAt!(x, z)
  private greening = false
  /** @internal A region of the land turns green: grass and flowers for places where nothing of the kind grows. */ greens() { if (this.greening) return; this.greening = true; for (const f of this.fields.splice(0)) f.dispose(); this.sow(); this.shine() }
  /** Grass and flowers. */
  private sow() {
    const own = this.def.grass, more = this.greening ? BIOMES.meadow.grass.filter((l) => !own.some((q) => q.kind === l.kind && (q.density ?? 62) > 40)).map((l) => ({ ...l, where: 'region' as const })) : []
    for (const l of [...own, ...more]) { const region = l.where === 'region', much = region ? Math.max(0.8, this.grassAmount) : this.grassAmount, k = l.kind === 'grass' || l.kind === 'wheat' ? much : much * this.details; if (k <= 0) continue; const toy = this.plants.toy, blade = l.kind === 'grass' || l.kind === 'wheat', f = new GrassField(this.g, this.source, { ...l, cover: region ? 1 : this.def.cover, ...(this.lawns && !region ? { mown: this.lawns } : {}), density: (l.density ?? (l.kind === 'grass' ? 62 : 2)) * k * (toy && blade ? 0.3 : 1), ...(toy ? { width: (l.width ?? 0.017) * (blade ? 2.6 : 1.7), tall: (l.tall ?? 0.42) * (blade ? 0.75 : 1) } : {}) }); this.fields.push(f); this.root.add(f.root) }
    const u = this.ground.uniforms.uFade.value, far = this.fields[0]?.far ?? 1; u.z = far * 0.62; u.w = far * 0.95
  }
  /** @internal Metres that grass and flowers reach over the ground at a place: the rule of the shader (plantAt in grass.ts), for tall ones among them. Cameras stay above that. */
  sward(x: number, z: number): number {
    const much = this.soil.read(3, x, z) / this.def.cover; if (much < 0.06 || !this.fields.length) return 0; let tall = 0; for (const { o } of this.fields) tall = Math.max(tall, o.tall ?? 0.42)
    return 1.3 * (this.lawns ? this.lawns + (tall - this.lawns) * smooth(0.42, 0.85, much) : tall * (0.42 + 0.58 * smooth(0.12, 0.8, much)))
  }
  private get source(): GroundSource { return { uniforms: this.ground.uniforms, height: this.height, half: this.terrain.half + 30, flags: this.soil.flags } }
  private light(o: WorldOptions) {
    const g = this.g, sky = (g as any).sky; if (typeof sky !== 'function') return
    const s: Record<string, any> = this.def.sky, said: SkyOptions = sky.said ?? {}, time = o.time ?? said.time, weather = o.weather ?? said.weather, soil = new Color(this.def.ground.grass ?? this.def.ground.layers.a.colors[1]).lerp(new Color('#8a8478'), 0.5), want: Record<string, any> = { ground: '#' + soil.getHexString(), ...s, ...(weather !== undefined ? { amount: undefined } : {}), ...said /* what the game has asked for before, of a sky of its own */, ...(time !== undefined ? { time } : {}), ...(weather !== undefined ? { weather } : {}), ...(o.motes === false ? { motes: [] } : {}) }
    if (want.hdri && !said.hdri) { // a photographed sky, as long as nobody asks for another hour or weather
      if (time !== undefined || weather !== undefined) { delete want.hdri; if (weather === undefined && want.weather === 'fair') want.weather = 'clear' } else { delete want.time; if (want.weather === 'fair' || want.weather === 'clear' || want.weather === 'cloudy') delete want.weather }
    }
    try { sky.ofLand ? sky.ofLand(want, this.soil.wide ? 0.35 + 0.65 * clamp((this.size - SMALL) / 5000) : 0) : sky(want) } catch (e) { if (time !== undefined || weather !== undefined) throw e; sky() }
  }
  /** Puts landmarks at the ends of the trails, and levels the ground under them. */
  private raise(names: string[], asked: boolean) {
    const { g, land, soil: terrain } = this, rng = new Rng(`landmarks/${this.seed}`), toy = this.plants.toy, y = this.height, spots: (XZ & { from?: XZ })[] = [...land.sights], l = asked ? names : terrain.wide ? names.length ? land.sights.map((_, i) => names[i % names.length]) : [] : names.slice(0, Math.max(land.sights.length, 0))
    for (let tries = 0; spots.length < l.length && tries < 200; tries++) { const a = rng.range(0, 6.283), d = terrain.half * rng.range(0.32, 0.76), x = Math.round(Math.sin(a) * d), z = Math.round(Math.cos(a) * d); if (land.out(x, z) < -10 && (this.levels === null || y(x, z) > this.levels + 0.7) && spots.every((s) => Math.hypot(s.x - x, s.z - z) > 24) && terrain.read(1, x, z) < 0.1) spots.push({ x, z }) }
    const list: Sight[] = terrain.wide && !this.real ? sightsOf(land, this.biome, rng, spots, asked ? names : undefined) : l.flatMap((name, i) => spots[i] ? [{ ...spots[i], name, k: 1 }] : [])
    const build = (n: string, x: number, z: number, yaw: number, k: number) => {
      if (this.real) { this.set(n, x, z, yaw); return } const L = pickNamed(LANDMARKS, n, 'landmark', 'g.world'), r = (L.level ?? 0) * k
      if (r) { land.level(x, z, r, r + 7, Math.max(land.mean(x, z, r), (this.levels ?? -1e9) + 0.8)); const box: Box = [x - r, z - r, x + r, z + r]; terrain.stamp(box, (t) => t.each(...box, (q, a, b) => { const d = Math.hypot(a - x, b - z); t.mask[q * 4 + 3] = Math.min(t.mask[q * 4 + 3], 255 * smooth(r * 0.35, r, d + noise2(a / 3, b / 3, 5))) })) }
      Shape.toy = toy; plainStone(g.render.quality.name === 'low' && !g.net?.enabled); try { L.make({ g, plants: this.plants, land, water: (w) => { const q = new Water(g, w, terrain); waters.push(q); return q }, stone: this.plants.stone, flora: this.plants.flora, root: this.root, rng, y, low: this.levels, toy, k }, x, z, yaw) } finally { Shape.toy = false } this.plants.take({ x, z, r: L.r * 0.8 * k }); this.landmarks.push({ name: n, x, z, r: L.r * k })
    }
    for (const s of list) {
      const to = s.from ?? { x: 0, z: 0 }, yaw = this.real ? Math.atan2(-s.x, -s.z) : s.yaw ?? Math.round(Math.atan2(to.x - s.x, to.z - s.z) * 100) / 100 + rng.range(-0.25, 0.25); build(s.name, s.x, s.z, yaw, s.k); if (s.name === 'waterfall' && terrain.wide && s.yaw !== undefined) this.feed(s.x, s.z, yaw); if (!s.beside) continue
      // Something small beside it, not on the way there and not on a slope.
      const d = LANDMARKS[s.name].r * s.k + LANDMARKS[s.beside].r + 7; for (let i = 0; i < 6; i++) { const a = yaw + (i % 2 ? -1 : 1) * (1.2 + i * 0.3), x = Math.round(s.x + Math.sin(a) * d), z = Math.round(s.z + Math.cos(a) * d); if (this.slope(x, z) < 0.3 && (this.levels === null || y(x, z) > this.levels + 0.8) && terrain.read(1, x, z) < 0.1) { build(s.beside, x, z, a + Math.PI, 1); this.landmarks.pop(); break } }
    }
  }
  /** The water of a fall on a hillside comes from somewhere, and goes somewhere. */
  private feed(x: number, z: number, yaw: number) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), { land } = this, brook = (p: XZ[], width: number) => { if (p.length > 3) waters.push(this.brook({ path: p.map((q) => [q.x, q.z] as [number, number]), width, flow: 1.6, ...this.def.tone })) }
    brook(runs(land, x - fx * 11, z - fz * 11, -fx, -fz, 14, true).reverse(), 2.2); brook(runs(land, x + fx * 8.4, z + fz * 8.4, fx, fz, 34, false), 2.6)
  }
  private set(name: string, x: number, z: number, yaw: number) {
    const L = pickNamed(REAL_PLACES, name, 'place', this.real ? "g.world({ style: 'real', landmarks })" : 'world.place'), low = this.levels; if (L.level) { const y = Math.max(this.land.mean(x, z, L.level), (low ?? -1e9) + 0.8); this.mould([x - L.level - 7, z - L.level - 7, x + L.level + 7, z + L.level + 7], () => this.land.level(x, z, L.level!, L.level! + 7, y)) } this.plants.clear(x, z, L.r * 0.9); this.plants.take({ x, z, r: L.r * 0.8 }); if (L.level) this.mow(x, z, L.level * 0.8, 0)
    L.make({ g: this.g, rng: new Rng(`place/${this.seed}/${name}/${Math.round(x)}/${Math.round(z)}`), y: this.height, low }, x, z, yaw); this.landmarks.push({ name, x, z, r: L.r }); return this.landmarks[this.landmarks.length - 1]
  }

  // ---- questions ----
  /** Height of the land itself, whatever stands on it. With floors, bridges and roofs: g.groundAt(x, z). */
  height = (x: number, z: number) => this.terrain.height(x, z)
  /** The way the ground faces. */
  normal(x: number, z: number, out = new Vector3()) { this.terrain.gradient(x, z, _g); return out.set(-_g.x, 1, -_g.z).normalize() }
  /** Rise per metre: 0 is level, 1 is 45 degrees. People walk up to about 1. */
  slope(x: number, z: number) { this.terrain.gradient(x, z, _g); return Math.sqrt(_g.x * _g.x + _g.z * _g.z) }
  /** Height of the water, or null when the world has none. */
  get level(): number | null { return highest((w) => w.open && w.terrain === this.terrain)?.level ?? (this.def.water === 'ice' ? this.levels : null) }
  /** Height of the water that a place belongs to, as it stands now; -1000 where there is none near. */
  /** @internal */ waterAt(x: number, z: number) { const y = this.terrain.seaAt(x, z); return this.levels !== null && y === Math.fround(this.levels) ? this.level ?? -1000 : y }
  /** @internal Water that rises or falls takes the wet rim of its banks along, and what floats on it. What has been taken away leaves a dry bed. */
  rise() {
    for (const w of waters) if (w.terrain === this.terrain && !(w.alive && (this.soil.wide ? Math.abs(w.level - w.wet) < 0.05 : w.level === w.wet))) {
      const { terrain: t, plants } = this, [x0, z0, x1, z1] = w.bounds, dry = this.levels === null || this.def.water === 'ice' ? -1000 : this.levels, on = plants.taken.filter((q) => q.afloat && w.covers(q.x, q.z) && Math.abs(plants.lies(q) - w.wet) < 0.2)
      for (const q of on) if (w.alive) plants.lift(q, w.level - w.wet); else plants.remove(q)
      // A piece of a large land may be made long after this, and has to come out the same: what counts is how things stand now.
      const { alive } = w, pools = waters.filter((o) => o.alive && o.shore).map((o) => Math.fround(o.wet)); if (w.shore) t.soak(x0 - 7, z0 - 7, x1 + 7, z1 + 7, w.wet, alive ? w.level : dry, (x, z) => !alive || w.covers(x, z)); else if (w.line && !alive) t.soak(x0 - 7, z0 - 7, x1 + 7, z1 + 7, (x, z, sea) => w.nearest(x, z).d < w.wide / 2 + 7 && !pools.includes(sea), dry, () => true)
      w.wet = w.level
    }
  }
  /** What the ground is made of: 'grass', 'rock', 'sand', 'snow', 'path', 'water', 'mud', 'dirt', 'leaves', 'gravel' … */
  surface(x: number, z: number): Surface { const i = this.layer(x, z); return i === 3 ? 'path' : i < 0 ? i === ICE ? 'ice' : 'water' : this.ground.layers[i]?.surface ?? BARE[i] }
  /** What its ground is painted with there, whatever feet call it: a path through snow is snow as well. */
  painted(x: number, z: number): string { const i = this.layer(x, z); return i < 0 ? i === ICE ? 'ice' : 'water' : this.ground.layers[i]?.paint ?? BARE[i] }
  private layer(x: number, z: number): number {
    const t = this.terrain, L = this.ground.layers, s = this.def.ground, y = t.height(x, z), sea = this.waterAt(x, z), low = sea < -999 ? this.level : sea
    if (waters.some((w) => w.alive && w.kind === 'ice' && (w.shore ? w.shore.edge(x, z) < 0 : w.covers(x, z) && (!w.open || y < w.level)))) return ICE; if (low !== null && y < low - 0.12 && this.def.water !== 'ice') return -2
    if (L[3] && t.read(1, x, z) > 0.5) return 3
    const cl = s.cliff ?? [0.62, 0.95]; if (this.slope(x, z) > (cl[0] + cl[1]) / 2) return 2
    // The shore is where one sees it: painted round pools and streams, and as high as the sea reaches. A lawn that lies as low, far from any water, is a lawn.
    if (L[4]) { const high = s.shore ?? 0.9; if (Math.max(t.read(2, x, z), 1 - smooth(high * 0.55, high, y - this.ground.uniforms.uLevel.value)) > 0.5) return 4 }
    if (L[5] && s.top && y > s.top[0] + s.top[1] * 0.5) return 5
    return L[1] && t.read(0, x, z) > 0.5 ? 1 : 0
  }
  /** Is this inside the part people can reach? */
  inside(x: number, z: number, margin = 0) { return this.land.out(x, z) < -margin }
  /** A free, walkable place, picked with the game's own chance: world = g.world(), then world.random({ near: hero, r: 12 }). */
  random(o: SpotOptions = {}): Vector3 { return this.find(1, check(o, 'SpotOptions', 'world.random'), 'world.random')[0] ?? new Vector3(0, this.height(0, 0), 0) }
  /** Several free, walkable places, well apart, for coins, camps, enemies: world.spots(9, { r: 80 }). */
  spots(n: number, o: SpotOptions = {}): Vector3[] { return this.find(n, check(o, 'SpotOptions', 'world.spots'), 'world.spots') }
  private find(n: number, o: SpotOptions, where: string) {
    const rng = this.g.rng, half = this.terrain.half, c = o.near !== undefined ? toVec(o.near) : new Vector3(), R = o.r ?? (o.near !== undefined ? 15 : half), far = typeof o.from === 'number' ? o.from : o.from !== undefined ? 12 : 0, away = o.from !== undefined && typeof o.from !== 'number' ? toVec(o.from) : new Vector3(), room = o.room ?? 1, out: Vector3[] = []
    let apart = o.apart ?? Math.min(12, R / Math.sqrt(n) * 0.9)
    for (let pass = 0; pass < 5 && out.length < n; pass++, apart *= 0.7) for (let k = 0; k < n * 60 && out.length < n; k++) {
      let x: number, z: number; if (R < half) { const a = rng.next() * 6.283185, d = Math.sqrt(rng.next()) * R; x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d } else { x = (rng.next() * 2 - 1) * half; z = (rng.next() * 2 - 1) * half }
      x = Math.round(x * 256) / 256; z = Math.round(z * 256) / 256
      if (this.land.out(x, z) > -3 || (far && (x - away.x) ** 2 + (z - away.z) ** 2 < far * far) || this.slope(x, z) > 0.6 || !this.plants.free(x, z, room, o.near === undefined)) continue
      const y = this.height(x, z), low = this.waterAt(x, z); if (o.shore ? Math.abs(y - low - 0.35) > 0.4 : y < low + 0.35) continue
      if (o.on && this.surface(x, z) !== o.on) continue
      if (out.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < apart * apart)) continue
      out.push(new Vector3(x, y, z))
    }
    if (out.length < n) warn(`${where}(): only ${out.length} of ${n} places fit${o.on ? ` on '${o.on}'` : ''}${o.shore ? ' at the shore' : ''}.`, 'Ask for fewer, give a smaller apart or room, or a larger r.')
    return out
  }

  // ---- changes ----
  /** Takes away the plants, rocks and grass in a circle. */
  clear(at: Place, r: number) { const p = toVec(at, new Vector3(), undefined, 'world.clear at'); this.plants.clear(p.x, p.z, r); this.mow(p.x, p.z, r, 0); this.touch(false); return this }
  /** Mows a circle: grass as short as g.world({ lawn: 0.12 }) says, and as thick as before. */
  lawn(at: Place, r: number) { if (!this.lawns) fail('world.lawn() does not know how high to leave the grass.', 'Say it when you make the land: g.world({ lawn: 0.12 }).'); const p = toVec(at, new Vector3(), undefined, 'world.lawn at'); this.mow(p.x, p.z, r, 0.3); this.touch(false); return this }
  /** @internal The grass goes from squares of ground, half a side each, until what this gives is called: then it comes back. The shape of the land stays as it is, so it may be done while somebody plays. */
  bare(places: Iterable<XZ>, half: number): () => void {
    const { soil, bald, lays } = this, list = Array.from(places, ({ x, z }) => ({ x, z })), box: Box = [Infinity, Infinity, -Infinity, -Infinity], far = half + 1; for (const { x, z } of list) { box[0] = Math.min(box[0], x - far); box[1] = Math.min(box[1], z - far); box[2] = Math.max(box[2], x + far); box[3] = Math.max(box[3], z + far) }
    const lay = (t: Grid, on: boolean) => {
      if (t.step > 2) return /* no grass is drawn where its points lie so far apart */; const r = half + t.step * 0.3, mine = new Set<number>(); for (const p of list) t.each(p.x - r, p.z - r, p.x + r, p.z + r, (k, x, z) => { if (Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r) mine.add(k) })
      if (!mine.size) return; let of = bald.get(t); if (!of) bald.set(t, of = new Map()); for (const k of mine) { const b = of.get(k), i = k * 4 + 3; if (!on) { if (b && !--b.n) { of.delete(k); t.mask[i] = b.was } } else if (b) b.n++; else { of.set(k, { n: 1, was: t.mask[i] }); t.mask[i] = 0 } }
    }, put = (on: boolean) => { if (soil.wide) { soil.paint(box, (t) => lay(t, on)); this.mapped = false } else { lay(soil, on); this.mown() } }
    if (soil.wide && !soil.lies.length) soil.lies.push((t) => { for (const f of lays) f(t, true) }); put(true); lays.add(lay); return () => { if (lays.delete(lay)) put(false) }
  }
  /** Where the grass has gone for a while on a piece of the land, how often, and how much there was; and what lays that on a piece which is only made later. */ private readonly bald = new WeakMap<Grid, Map<number, { n: number; was: number }>>(); private readonly lays = new Set<(t: Grid, on: boolean) => void>()
  private mown() { this.terrain.tMask.needsUpdate = true; this.mapped = false; if (!this.dirty) this.ground.paintMap() }
  /** Makes a round place level and bare, for a building or an arena. Gives back its height. */
  flatten(at: Place, r: number, height?: number) {
    const p = toVec(at, new Vector3(), undefined, 'world.flatten at'); if (!(r > 0)) fail(`world.flatten() needs a radius above 0, but got ${r}.`, 'Example: world.flatten([20, 10], 8).')
    return this.even(p, r, height ?? Math.max(this.land.mean(p.x, p.z, r), (this.level ?? -1e9) + 0.6))
  }
  private even(p: XZ, r: number, y: number, mine?: Floor, grass?: (x: number, z: number) => number) {
    const far = r * 1.4 + 5; this.mould([p.x - far, p.z - far, p.x + far, p.z + far], () => this.land.level(p.x, p.z, r + 0.5, far, y), mine && ((x, z) => from(mine, x, z))); this.plants.clear(p.x, p.z, r); this.plants.settle(p.x, p.z, r * 1.4 + 6); if (grass) this.soil.stamp([p.x - r, p.z - r, p.x + r, p.z + r], (t) => t.each(p.x - r, p.z - r, p.x + r, p.z + r, (k, x, z) => { t.mask[k * 4 + 3] = Math.round(t.mask[k * 4 + 3] * grass(x, z)) }), []); else this.mow(p.x, p.z, r, 0); this.touch(true); return y
  }
  /** @internal What g.pave has laid: for maps, and because the land does not change under it any more. */ readonly laid: Laid[] = []
  /** @internal Ground for something that lies on it, round or a turned rectangle: it is made level, and nothing grows there. bare: trodden earth shows. Gives back its height. */
  lay(p: XZ, r: number, half: readonly [number, number] | undefined, rot: number, bare: boolean, height?: number): number {
    const R = half ? Math.sqrt(half[0] ** 2 + half[1] ** 2) : r, spot = { x: p.x, z: p.z, r, half, rot }, far = R * 1.35 + 4, y = height ?? Math.max(this.land.mean(p.x, p.z, R), (this.level ?? -1e9) + 0.6)
    const box: Box = [p.x - far, p.z - far, p.x + far, p.z + far]
    this.mould(box, () => this.land.level(p.x, p.z, R + 0.5, far, y), (x, z) => Math.max(0, beyond(spot, x, z))); this.plants.cut((t) => beyond(spot, t.x, t.z) < t.r * 0.6 + 0.2); this.plants.settle(p.x, p.z, R * 1.4 + 6)
    this.soil.stamp(box, (t) => { const m = t.mask; t.each(...box, (k, a, b) => { const d = beyond(spot, a, b); if (d > 1.2) return; m[k * 4 + 3] = Math.round(m[k * 4 + 3] * smooth(0, 1.1, d)); if (bare) m[k * 4 + 1] = Math.max(m[k * 4 + 1], Math.round(255 * (1 - smooth(-0.9, 0.7, d + noise2(a * 0.7, b * 0.7) * 0.6)))) }) }, [])
    this.touch(true); this.plants.take({ x: p.x, z: p.z, r: half ? Math.min(...half) : r }); return y
  }
  /** Floors of houses that stand here. */ private readonly floors: Floor[] = []
  /** @internal Ground for a house w by d metres, level r metres around. Beside one that stands already it lies as high as that, where the land is not too steep for it: a farmyard is one piece of ground. y: it has its height, and the land is only not to change under it any more. grass: how much of the grass is left at a place, 0 to 1, where the ground is not to be bare. */
  found(at: XZ, r: number, w: number, d: number, y?: number, grass?: (x: number, z: number) => number): Floor {
    const f: Floor = { x: at.x, z: at.z, w, d, y: y ?? 0 }; if (y === undefined) {
      const own = Math.max(this.land.mean(f.x, f.z, r), (this.level ?? -1e9) + 0.6), gap = (q: Floor) => Math.hypot(Math.max(0, Math.abs(q.x - f.x) - (q.w + w) / 2), Math.max(0, Math.abs(q.z - f.z) - (q.d + d) / 2)), by = this.floors.filter((q) => gap(q) < 14 && Math.abs(q.y - own) < 2.2).sort((a, b) => gap(a) - gap(b))[0]
      this.even(f, r, f.y = by?.y ?? own, f, grass)
    } this.floors.push(f)
    // Trails end before its walls: whoever builds it leads them round (level/outside/yard.ts).
    const far = 3.4, box: Box = [f.x - w / 2 - far, f.z - d / 2 - far, f.x + w / 2 + far, f.z + d / 2 + far]; let any = false; this.soil.stamp(box, (t) => t.each(...box, (k, x, z) => { const a = Math.max(0, Math.abs(x - f.x) - w / 2), b = Math.max(0, Math.abs(z - f.z) - d / 2), i = k * 4 + 1, v = t.mask[i]; if (v) { t.mask[i] = Math.round(v * smooth(1.8, far, Math.sqrt(a * a + b * b))); any = true } }), []); if (any) this.touch(false); return f
  }
  /** @internal Does a house stand there, or no more than a step away? */ built(x: number, z: number) { return this.floors.some((f) => Math.abs(x - f.x) < f.w / 2 + 1 && Math.abs(z - f.z) < f.d / 2 + 1) }
  /** @internal The house has gone. */ leave(f: Floor) { const i = this.floors.indexOf(f); if (i >= 0) this.floors.splice(i, 1) }
  /**
   * Changes the heights of the land within a box, but not under floors that stand there, nor under squares and decks that lie there: earth would come up through them. mine: what it is done for, by metres from its edge. Between two that lie at
   * different heights the ground goes over from one to the other.
   */
  private mould(box: Box, change: () => void, mine?: (x: number, z: number) => number) { this.along(box, () => this.shape(box, change, mine)) }
  private shape(box: Box, change: () => void, mine?: (x: number, z: number) => number) {
    const { soil } = this, edge = Math.max(1.2, soil.step * 1.5), far = 4, near = [...this.floors.map((f) => ({ x: f.x, z: f.z, w: f.w / 2, d: f.d / 2, off: (x: number, z: number) => from(f, x, z) })), ...this.laid.map((l) => { const r = l.half ? Math.sqrt(l.half[0] ** 2 + l.half[1] ** 2) : l.r; return { x: l.x, z: l.z, w: r, d: r, off: (x: number, z: number) => Math.max(0, beyond(l, x, z)) } })]
      .map((q) => ({ off: (x: number, z: number) => Math.max(0, q.off(x, z) - edge), box: [q.x - q.w - edge - far, q.z - q.d - edge - far, q.x + q.w + edge + far, q.z + q.d + edge + far] as Box })).filter(({ box: b }) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]); if (!near.length) { change(); return }
    // The land may be in pieces, some of which are made later: each remembers how high it was before, and gives what lies on it that back.
    const all: Box = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...near.map(({ box: b }) => b[i]))) as Box, was = new WeakMap<Grid, Grid['h']>(); soil.stamp(all, (t) => { was.set(t, t.h.slice()) }, []); change()
    soil.stamp(all, (t) => { const old = was.get(t)!; was.delete(t); for (const { off, box: b } of near) t.each(...b, (k, x, z) => { const a = off(x, z), c = mine ? Math.max(0, mine(x, z) - edge) : far; if (!a && !c) t.h[k] = Math.min(t.h[k], old[k]); else if (a < far && c) t.h[k] += (old[k] - t.h[k]) * (1 - smooth(0, Math.min(far, a + c), a)) }) })
  }
  /** Whoever stands within a box while the land changes there goes up and down with the ground, as with a land that is made later: people, creatures, vehicles, what is loose, and what was given its place as [x, z]; and so do the places where they come back to life. Not who stands on something else, or is high in the air. */
  private along(box: Box, change: () => void) {
    if (live !== this) { change(); return } // it is only being made: g.world lifts them when it is done
    const { g } = this, off = (x: number, z: number) => x < box[0] || z < box[1] || x > box[2] || z > box[3], grown = new Set(this.plants.taken.map((t) => t.entity)) /* they are settled by themselves */, on = g.entities.filter((e) => {
      const { x, y, z } = e.pos, free = (e as { grounded?: boolean }).grounded !== undefined || e.body?.kind === 'dynamic'; if (e.parent || !free && !e._rests || off(x, z) || grown.has(e)) return false
      const under = g.physics.ground(x, z, y + 0.6, e); return under ? !under.entity && (!free || y - under.y < 1.5) : e._rests
    }).map((e): [Entity, number] => [e, this.height(e.pos.x, e.pos.z)]), homes = [g.state.$checkpoint, ...g.entities.map((e) => e.data.$home)].filter((c) => c && !off(c[0], c[2]) && Math.abs(c[1] - this.height(c[0], c[2])) < 0.5).map((c): [number[], number] => [c, this.height(c[0], c[2])])
    change(); for (const [e, was] of on) { const by = this.height(e.pos.x, e.pos.z) - was; if (by) e._raise(by) } for (const [c, was] of homes) c[1] += this.height(c[0], c[2]) - was
  }
  /** Takes away the wild trees that would hide paths, level sites and the start from a camera that looks down along yaw at the given pitch (radians). An 'iso' or 'top' camera does this by itself when the scene starts; call it for a camera you move yourself. */
  open(yaw: number, pitch = 0.7) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw), far = 1 / Math.max(0.25, Math.tan(pitch)), woods = this.soil.wide ? this.soil.woods : undefined, sites = [{ x: 0, z: 0, r: 6 }, ...this.land.o.flat ?? []], seen = (x: number, z: number) => (woods ? woods.beside(x, z) < 0 : this.terrain.read(1, x, z) > 0.45) || sites.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < s.r * s.r)
    this.plants.cut((t) => {
      const own = woods?.crown(t), c = own?.c ?? (t.wild && t.item?.group.crown), m = t.item?.group.mat; if (!c || !own && !m || c.y + c.h < 2.4) return false; const o = own ? 0 : t.item!.index * 16, s = own?.s ?? Math.hypot(m![o + 4], m![o + 5], m![o + 6])
      // where the crown falls on the ground, as the camera sees it: from its lower rim to its top
      for (const h of [c.base, c.y, c.y + c.h * 0.7]) for (const side of [-0.65, 0, 0.65]) { const k = h * s * far, w = side * c.r * s; if (seen(t.x + dx * k + dz * w, t.z + dz * k - dx * w)) return true } return false
    }); this.touch(false); return this
  }
  /** @internal A game seen from the side is a stage: nothing wild stands between the audience and the line the hero walks on, nor on it. */
  stage(at: { x: number; z: number }, yaw: number, reach: number) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw); this.plants.cut((t) => {
      const { item } = t; if (!t.wild || !item && !this.soil.wide) return false; const s = (t.x - at.x) * dx + (t.z - at.z) * dz, m = item?.group.mat, o = item ? item.index * 16 : 0, tall = m ? item!.group.kind.radius * Math.hypot(m[o + 4], m[o + 5], m[o + 6]) : t.r * 1.5
      return s < 1.2 + (t.body || t.tree && this.soil.wide ? t.r * 0.6 : 0) && s > -reach && ((this.soil.wide ? t.tree : item!.group.crown) ? s < 0.5 + t.r : tall > 0.75)
    }); this.touch(false)
  }
  /** Adds a path along some points, pressed into the land. */
  path(points: Place[], o: PathOptions = {}) {
    check(o, 'PathOptions', 'world.path'); if (!Array.isArray(points) || points.length < 2) fail('world.path() needs a list of at least two points.', "Example: world.path([[0, 0], [20, 10], [40, 0]], { width: 4 }). For a paved square, a deck, a car park or bare ground: g.pave('square', { at: [0, 0], r: 12 }).")
    const w = o.width ?? 3, p = points.map((q) => { const v = toVec(q, new Vector3(), undefined, 'world.path'); return { x: v.x, z: v.z } }), { bridges } = this.land, had = bridges.length, way = this.land.lead(p, w), far = w / 2 + 24; this.mould([Math.min(...way.map((q) => q.x)) - far, Math.min(...way.map((q) => q.z)) - far, Math.max(...way.map((q) => q.x)) + far, Math.max(...way.map((q) => q.z)) + far], () => this.land.trail(way, w)); const line = this.land.trails[this.land.trails.length - 1].pts; for (const c of bridges.slice(had)) bridge(this.g, this.root, this.plants.flora, c, new Rng(`bridge/${this.seed}/${Math.round(c.a.x)}/${Math.round(c.a.z)}`))
    if (this.soil.wide) this.soil.woods?.way(line, w / 2); for (const t of [...this.plants.taken]) if (t.item && line.some((q) => (q.x - t.x) ** 2 + (q.z - t.z) ** 2 < (w * 0.5 + t.r * 0.7) ** 2)) this.plants.remove(t)
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of line) { box[0] = Math.min(box[0], q.x - w); box[1] = Math.min(box[1], q.z - w); box[2] = Math.max(box[2], q.x + w); box[3] = Math.max(box[3], q.z + w) } this.soil.stamp(box, (t) => t.along(line, w, (k, d) => { t.mask[k * 4 + 3] = Math.min(t.mask[k * 4 + 3], 255 * smooth(w * 0.35, w * 0.8, d)) }), []); for (const q of line) this.plants.settle(q.x, q.z, w * 0.5 + 6); this.touch(true); return this
  }
  /** Lays an airstrip from one place to another and gives back its height: level ground, no trees before its ends, white boards along it, and it is on the map. A plane needs about 250 m to take off: world.runway([0, 40], [0, 340]). */
  runway(from: Place, to: Place, o: RunwayOptions = {}): number {
    check(o, 'RunwayOptions', 'world.runway'); const at = (p: Place) => { const v = toVec(p, new Vector3(), undefined, 'world.runway'); return { x: v.x, z: v.z } }, a = at(from), b = at(to), l = Math.hypot(b.x - a.x, b.z - a.z), w = o.width ?? STRIP; if (!(l >= 40)) fail(`world.runway(): it is ${l.toFixed(0)} m long.`, 'Give it at least 40 metres, 250 and more for a plane: world.runway([0, 40], [0, 340]).')
    const far = w / 2 + 110, box: Box = [Math.min(a.x, b.x) - far, Math.min(a.z, b.z) - far, Math.max(a.x, b.x) + far, Math.max(a.z, b.z) + far]; let y = 0; this.mould(box, () => { y = this.land.runway(a, b, w, o.height) }); const s = this.land.strips[this.land.strips.length - 1]
    for (const q of clearings(s)) { this.plants.clear(q.x, q.z, q.r); this.plants.take({ ...q, site: true }); this.plants.settle(q.x, q.z, q.r + 20) } marks(this.root, this.plants.flora, s); this.touch(true); return y
  }
  /** Builds a place of scanned wood and iron on level ground: a 'cabin' one can enter, a 'camp' with tents and a fire, a 'pier' that starts at the bank and runs out over the water. rot 0: its front looks along +Z. */
  place(name: 'cabin' | 'camp' | 'pier', at: Place, o: SiteOptions = {}): Landmark { check(o, 'SiteOptions', 'world.place'); const p = toVec(at, new Vector3(), undefined, 'world.place at'), l = this.set(name, p.x, p.z, o.rot ?? 0); this.plants.settle(p.x, p.z, 20); this.touch(true); return l }
  /** A road for cars along some points, with puddles, and with poles and wires beside it. world.path makes a plain one. */
  road(points: Place[], o: RoadsideOptions = {}) {
    check(o, 'RoadsideOptions', 'world.road'); const w = o.width ?? 4.5; this.path(points, { width: w }); const line = this.land.trails[this.land.trails.length - 1].pts, rng = new Rng(`road/${this.seed}/${Math.round(line[0].x)}/${Math.round(line[0].z)}`); let run = 8, n = 0
    if (o.puddles !== false) line.forEach((p, i) => { if (i) run -= Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z); if (run > 0 || i < 2 || i > line.length - 3 || n >= 7) return; run = rng.range(9, 20); const q = line[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, off = (rng.next() < 0.5 ? -1 : 1) * w * 0.19; if (this.slope(p.x, p.z) > 0.09) return; n++; waters.push(this.pour({ area: { at: [p.x + (q.z - p.z) / l * off, p.z - (q.x - p.x) / l * off], r: rng.range(0.6, 1.05) }, depth: 0.09, plants: false, color: '#6d6455', deep: '#3f382d', clear: 0.25 })) })
    roadside(this.g, line, w, { ...o, poles: o.poles ?? this.real }, this.height, (x, z, r) => { this.plants.clear(x, z, r); this.plants.take({ x, z, r }) }); return this
  }
  // ---- water ----
  /** @internal Water that belongs to the land: a pool or a stream digs its bed, a sea floods what lies below it. */
  pour(o: WaterOptions): Water {
    const kind = o.kind ?? (o.path ? 'river' : 'lake'), own = (kind === 'lake' || kind === 'river') && this.def.water !== 'ocean' && o.color === undefined && o.deep === undefined ? { ...this.def.tone, ...o } : o
    if (o.dig === false) return new Water(this.g, own, this.terrain)
    return o.path ? this.brook(own) : o.area ? this.pond(own) : this.flood(own)
  }
  private pond(o: WaterOptions): Water {
    const { g, terrain, plants } = this, a = o.area!, p = toVec(a.at, new Vector3(), undefined, 'g.water area'), half = a.size ? [a.size[0] / 2, a.size[1] / 2] as [number, number] : null, r = half ? Math.sqrt(half[0] * half[1]) : a.r ?? 8, at = `[${Math.round(p.x)}, ${Math.round(p.z)}]`
    if (!(r >= 0.5)) fail(`g.water(): a pool of ${r} m is too small.`, 'Give area a radius r (or size: [w, d]) of at least 1 metre.')
    const s = new Shore(p.x, p.z, r, half, this.seed ^ Math.round(p.x * 8) * 7919 ^ Math.round(p.z * 8) * 104729), rim = Array.from({ length: 32 }, (_, i) => { const b = i / 32 * 6.283185, d = s.reach(b) + 0.9; return this.height(p.x + Math.cos(b) * d, p.z + Math.sin(b) * d) }).sort((x, y) => x - y)
    const level = o.level ?? Math.round(Math.min(rim[8] - 0.25, rim[0] + 0.3) * 64) / 64; if (level > rim[31] + 0.5) return new Water(g, o, terrain) // stands above the land: somebody's fountain
    if (level > rim[0] + 1.3) warn(`g.water(): the pool at ${at} stands ${(level - rim[0]).toFixed(1)} m above the land on its low side, so a dam holds it.`, `Leave out level (it would be ${Math.round((Math.min(rim[8] - 0.25, rim[0] + 0.3)) * 10) / 10}), or level the place first: flat: [{ at: ${at}, r: ${Math.ceil(r + 4)} }].`)
    const mark = this.landmarks.find((l) => s.edge(l.x, l.z) < l.r * 0.6); if (mark) warn(`g.water(): the pool at ${at} floods the landmark '${mark.name}'.`, 'Pick another place with world.spots(1, { room: 12 }), or leave the landmark out: landmarks: [...].')
    const deep = o.kind === 'ice' ? 0.03 : o.depth ?? clamp(r * 0.28, 0.6, 2.2), out = s.far + 16, bed: Box = [p.x - out, p.z - out, p.x + out, p.z + out]; this.along(bed, () => this.soil.stamp(bed, (t) => digPool(t, s, level, deep)))
    plants.cut((t) => s.edge(t.x, t.z) < t.r * 0.5 + (t.tree ? 0.7 : 0)); plants.settle(p.x, p.z, s.far + 16); this.touch(true)
    if (o.plants !== false) dress(plants, this.height, s, level, this.grows(o), !!this.def.lilies && (o.kind ?? 'lake') === 'lake', new Rng(`pond/${this.seed}/${at}`))
    return new Water(g, { ...o, level }, terrain, { shore: s })
  }
  private brook(o: WaterOptions): Water {
    const { g, terrain, plants } = this, w = o.width ?? 5, free = o.path!.some((q) => !Array.isArray(q) || q.length === 3); if (o.path!.length < 2) fail('g.water(): a stream needs at least two points.', 'Example: g.water({ path: [[-30, 10], [0, 14], [30, 8]], width: 4 }).')
    let line = courseOf(o.path!.map((q) => toVec(q, new Vector3(), this.height, 'g.water path')))
    const still = (q: { x: number; z: number }) => { let y = -Infinity; for (const k of waters) if (k.alive && k.kind !== 'lava' && (k.shore ? k.shore.edge(q.x, q.z) < 1 : k.covers(q.x, q.z))) y = Math.max(y, k.level); return y > this.height(q.x, q.z) - 0.4 ? y : null }
    if (!free) { // downhill, a hand's breadth below the land
      const y = line.map((q) => this.height(q.x, q.z) - 0.22); if (y[y.length - 1] > y[0] + 0.4) { line = line.slice().reverse(); y.reverse() }
      for (let k = 0; k < 5; k++) { const c = y.slice(); for (let i = 1; i < y.length - 1; i++) y[i] = (c[i - 1] + c[i] * 2 + c[i + 1]) / 4 }
      const top = still(line[0]), end = still(line[line.length - 1]); if (top !== null) y[0] = Math.min(y[0], top); for (let i = 1; i < y.length; i++) y[i] = Math.min(y[i], y[i - 1]); if (end !== null) for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], end + 0.015)
      line = line.map((q, i) => ({ x: q.x, z: q.z, y: Math.round(y[i] * 256) / 256 }))
    }
    const deep = o.kind === 'ice' ? 0.03 : o.depth ?? clamp(w * 0.15, 0.3, 1.2), ends: [boolean, boolean] = [still(line[0]) !== null, still(line[line.length - 1]) !== null], out = w / 2 + 16, xs = line.map((q) => q.x), zs = line.map((q) => q.z), bed: Box = [Math.min(...xs) - out, Math.min(...zs) - out, Math.max(...xs) + out, Math.max(...zs) + out]; this.along(bed, () => this.soil.stamp(bed, (t) => digBed(t, line, w, deep, free, ends)))
    const near = (t: Taken) => { const r = w / 2 + t.r * 0.5 + (t.tree ? 0.7 : 0.1); return line.some((q) => (q.x - t.x) ** 2 + (q.z - t.z) ** 2 < r * r && this.height(q.x, q.z) < q.y) }
    plants.cut(near); for (let i = 0; i < line.length; i += 6) plants.settle(line[i].x, line[i].z, w / 2 + 16); this.touch(true)
    if (o.plants !== false) dressBed(plants, this.height, line, w, this.grows(o), new Rng(`brook/${this.seed}/${Math.round(line[0].x)}/${Math.round(line[0].z)}`))
    return new Water(g, o, terrain, { line })
  }
  /** A sea or lake over everything below its level. */
  private flood(o: WaterOptions): Water {
    const t = this.soil, y = o.level ?? 0, own = this.level !== null && Math.abs(this.level - y) < 0.05
    if (own) warn(`g.water({ level: ${y} }): this landscape has water at that height already, so two seas lie in each other.`, `Change the one that is there, world.sea, for example its waves; or make the landscape without: g.world({ biome: '${this.biome}', water: false }).`)
    if (this.levels === null || y > this.levels) {
      this.levels = y; if (o.kind !== 'lava') this.ground.uniforms.uLevel.value = y; let under = t.wide ? this.land.plan!.h.reduce((n, h) => n + +(h < y), 0) : 0
      t.stamp([-1e7, -1e7, 1e7, 1e7], (p) => { for (let k = 0; k < p.h.length; k++) { const d = p.h[k] - y; if (d < 0 && !t.wide) under++; if (d < 6 && p.sea[k] < y) p.sea[k] = y; if (d > 1.6) continue; const m = p.mask; m[k * 4 + 2] = Math.max(m[k * 4 + 2], Math.round((1 - smooth(0.25, 1.5, d)) * 230)); m[k * 4 + 3] = Math.round(m[k * 4 + 3] * smooth(0.15, 0.6, d)) } }, [])
      if (!under) warn(`g.water({ level: ${y} }): no ground lies below ${y} m, so no water shows.`, 'For a lake in this land use g.water({ area: { at, r } }): it digs its own bed.')
      this.plants.cut((q) => this.height(q.x, q.z) < y - (q.rock ? 2 : 0.25)); this.touch(false)
    }
    return new Water(this.g, o, t)
  }
  /** What grows at the water's edge here. */
  private grows(o: WaterOptions) { return !['lake', 'river', 'swamp', undefined].includes(o.kind) ? [] : this.def.bank ?? this.def.plants.filter((r) => r.up && r.up[0] < 0).flatMap((r) => r.what).filter((n) => /reed/.test(n)) }
  private mow(x: number, z: number, r: number, to: number) { const box: Box = [x - r - 1.5, z - r - 1.5, x + r + 1.5, z + r + 1.5]; this.soil.stamp(box, (t) => { const m = t.mask; t.each(...box, (k, a, b) => { const d = Math.hypot(a - x, b - z); m[k * 4 + 3] = Math.round(m[k * 4 + 3] * smooth(r - 0.5, r + 1.5, d) + to * 255 * (1 - smooth(r - 0.5, r + 1.5, d))) }) }, []) }
  private touch(shape: boolean) { this.dirty = true; this.mapped = false; if (shape) this.terrain.collide() }
  /** @internal */ settle() { if (!this.dirty) return; this.dirty = false; this.terrain.finish(); this.ground.paintMap(); this.shine() }
  private glowing = ''; private lamp?: NearLamp
  /** The glowing plant or crystal nearest to somebody who plays lights them, too. */
  private kindle() { return this.lamp ??= new NearLamp(this.g, 6, (who, out) => {
    let near = 99, e = null as Ember | null; for (const x of this.plants.embers) { const d = Math.max(0, Math.hypot(x.x - who.x, x.y - who.y, x.z - who.z) - x.r * 0.2); if (x.power > 0.28 && d < near) { near = d; e = x } } if (e) { out.at.set(e.x, e.y + 0.6 + e.r * 0.12, e.z); out.color.copy(e.color); out.power = e.power * 0.9 } return near
  }) }
  /** Lets crystals, glowing plants and hot liquids light the land. */
  private shine() {
    const pools = waters.filter((w) => w.alive && w.look.hot && w.terrain === this.terrain), E = this.plants.embers; this.glowing = `${pools.length}/${E.length}`; if (this.soil.wide) { this.fires?.remove(); const fire = pools.filter((w) => w.kind === 'lava'); this.fires = fire.length ? new HotLamps(this.g, fire[0].light, fire.flatMap((w) => this.hot(w))) : undefined; return } if (!pools.length && !E.length && !this.terrain.uniforms.uShine.value) return
    shineMap(this.terrain as Terrain, E, pools.map((w) => ({ has: (x, z, y) => (!!w.line || Math.abs(w.level - y) < 0.02) && w.covers(x, z), color: w.light, power: w.kind === 'lava' ? 4.2 : 0.8 })))
    lit(this.ground.material); lit(this.plants.stone); for (const f of this.fields) lit(f.material)
  }
  private fires?: HotLamps
  /** Where lava lies in a large land: a pool is one place, a stream one every forty metres, and the lakes are taken from the rough heights, square by square. */
  private hot(w: Water): Hot[] {
    if (w.line) return w.line.filter((_, i, l) => i % Math.max(1, Math.round(40 / Math.max(1, Math.hypot(l[1].x - l[0].x, l[1].z - l[0].z)))) === 0).map((p) => ({ x: p.x, y: p.y, z: p.z, r: 5 }))
    if (w !== this.sea) { const [a, b, c, d] = w.bounds; return [{ x: (a + c) / 2, y: w.level, z: (b + d) / 2, r: (c - a + d - b) / 4 }] }
    const { h, n, step, from } = this.land.plan!, side = Math.round(96 / step), out: Hot[] = []; for (let j = 0; j < n; j += side) for (let i = 0; i < n; i += side) { let m = 0, x = 0, z = 0; for (let q = j; q < Math.min(n, j + side); q++) for (let p = i; p < Math.min(n, i + side); p++) if (h[q * n + p] < w.level) { m++; x += p; z += q } if (m) out.push({ x: from + x / m * step, y: w.level, z: from + z / m * step, r: Math.sqrt(m / 3.14) * step }) } return out
  }
  private chart?: Chart; /** Milliseconds a picture may work on the land while it unfolds behind the curtain. */ private slice?: number
  /** @internal A land of kilometres is worked out before anybody sees it, in slices, so that the loading screen goes on. */
  async unfold(step: (p: number) => Promise<void>) {
    const { g, soil } = this; if (!soil.wide || g.tool.hold || g.render.off) return; this.slice = 14; let was = -1; g._frame(1 / 60, 1, false) /* the cameras go where they belong */; g.render.gather()
    try { for (let i = 0; i < 2000; i++) { this.frame(g.render.eyes.at, 1); const [all, there] = soil.sheets.done, left = soil.woods?.left ?? 0, p = (there / Math.max(1, all)) * 0.7 + 0.3 * (1 - left / Math.max(left, soil.woods?.most ?? 1)); if (all && there >= all && !left) break; if (p > was + 0.04) await step(was = p); else await new Promise((r) => setTimeout(r)) } } finally { this.slice = undefined; this.grown = true }
  }
  /** @internal the graphics card is another one */ renew() { for (const f of this.fields) f.renew(); this.mapped = false }
  /** @internal the map shows another shore */ redraw() { this.mapped = false }
  /** A picture of the world from above, for a minimap. */
  get map(): WorldMap { if (this.soil.wide) return (this.chart ??= new Chart(this)).map; this.settle(); this.g.render.settle(true); if (!this.mapped) { this.mapped = true; this.image = mapImage(this, this.image) } return this.image! }
  /** The levels of a large land that are being made anew: from one on and below another. */ private turning?: [number, number]
  /**
   * How far off trees end goes by the quality of the picture, and from there on the ground has the colour of woods: when the one changes in the middle of play, so does the other. Pieces that lie between the two limits get that colour, or lose it, one after the other;
   * until the last of them has, the shader of the ground takes none of them for woods, or it would see some wherever grass grows.
   */
  private wooded(soil: Wide, ground: Ground) {
    const W = soil.woods!, was = W.from; if (this.quality !== this.g.render.quality.name) { W.fit(); if (W.from !== was) { const [a, b] = this.turning ?? [was, was]; this.turning = [Math.min(a, W.from), Math.max(b, W.from)]; soil.forget(...this.turning) } }
    const { from, far: { value: f } } = W, T = this.turning; if (T && soil.sheets.fresh(...T)) this.turning = undefined; ground.uniforms.uWood.value.set(this.turning ? T![1] : from, f.x * 0.9, f.x + (f.y - f.x) * 0.6, from)
  }
  /** @internal */ frame(eyes: Vector3[], alpha: number) {
    if (this.g.clock.tick % 16 === 0 && this.glowing !== `${waters.filter((w) => w.alive && w.look.hot && w.terrain === this.terrain).length}/${this.plants.embers.length}`) this.shine(); if (this.plants.embers.length) this.kindle().frame(); this.fires?.frame(eyes)
    this.settle(); const { rigs, quality: { name: q } } = this.g.render, { soil } = this; if (soil.wide) { for (const { three: c } of rigs) if (c.far === 1200) { c.far = FAR; c.updateProjectionMatrix() } const ms = this.slice ?? (this.g.tool.hold || !this.grown ? Infinity : undefined); if (q !== this.quality || this.turning) this.wooded(soil, this.ground); let up = Infinity; for (const e of eyes) up = Math.min(up, e.y - Math.max(soil.rough(e.x, e.z), this.level ?? -Infinity)); this.g.render.loft = 1 + clamp((up - 45) / 55, 0, q === 'low' ? 2 : 5); soil.frame(eyes, q === 'low' ? 36 : q === 'medium' ? 56 : 80, ms); soil.woods?.frame(eyes, ms ?? 1.5); this.grown ||= ms === Infinity } else soil.frame(eyes, q === 'low' ? 28 : q === 'medium' ? 36 : 46); this.ground.uniforms.uSeaTime.value = this.g.time - (1 - alpha) / 60; if (this.levels !== null) this.ground.uniforms.uTide.value.set(this.levels, this.level ?? -1e4); { let high = -1, own = false; for (const w of waters) if (w.alive && w.terrain === this.terrain && w.kind !== 'lava' && w.kind !== 'ice') { high = Math.max(high, w.waves); own ||= w.lights } if (high >= 0) this.ground.wet(high, own, ebbed - (this.level ?? ebbed)) }
    if (q !== this.quality) { this.quality = q; for (const f of this.fields.splice(0)) f.dispose(); this.sow(); this.shine() }
  }
  dispose() { this.g.render.loft = 1; const audio = (this.g as any).audio; if (audio?.surface === this.underfoot) audio.surface = undefined; this.lamp?.remove(); this.fires?.remove(); for (const f of this.fields) f.dispose(); this.plants.dispose(); this.ground.dispose(); this.terrain.dispose(); this.root.traverse((o: any) => { if (o.isMesh) o.geometry?.dispose() }) }
}
/** The landscape in scanned things, if there is one and the file has them. */
function scanned(g: Game, name: BiomeName, b: BiomeDef): BiomeDef {
  const r = REAL[name] ?? fail(`g.world(): there is no 'real' ${name}.`, `Those with style: 'real' are ${REAL_NAMES.join(', ')}. Or leave the style out: ${name} is painted then.`), has = (n: string) => !/^real_/.test(n) || g.assets.has('model', n)
  if (!r.plants.some((p) => [p.what].flat().some((n) => /^real_/.test(n) && has(n)))) fail(`g.world(): the file has nothing for a real ${name}.`, `Write both words in quotes in one call, so that the build packs them: g.world({ biome: '${name}', style: 'real' }). For a name put together while running: assets: ['real_*'] is far too much; name the biomes in assets instead.`)
  return realBiome(b, { ...r, frame: r.frame?.filter(has), plants: r.plants.map((p) => ({ ...p, what: [p.what].flat().filter(has) })).filter((p) => p.what.length) })
}
/** Over kilometres mountains are high enough for snow. */
const topped = (b: BiomeDef): GroundSpec => b.ground.layers.top ? { ...b.ground, top: [b.ground.top![0] * 3.2, b.ground.top![1] * 2.2] } : b.peaks ? { ...b.ground, layers: { ...b.ground.layers, top: { paint: 'snow', colors: ['#aebfd6', '#dce6f2', '#ffffff'], tile: 6, surface: 'snow' } }, top: [b.peaks * 2.7, 60] } : b.ground
/** The biome's ground with some layers taken from the material library. */
function dressed(g: Game, spec: GroundSpec, m: GroundOptions): GroundSpec {
  const L = { ...spec.layers }; for (const [k, name] of [['a', m.ground], ['path', m.path], ['cliff', m.cliff], ['shore', m.shore]] as const) if (name) { const lib = g.assets.need('material', name, 'g.world materials'); L[k] = { ...(L[k] ?? L.a), mat: name, raw: true, tile: lib.tile ?? 3, bump: lib.bump ?? 1, rough: undefined } }
  return { ...spec, layers: L, ...(m.cliff ? { bands: 0 } : {}), ...(m.ground ? { grass: /grass|moss|lawn|meadow/.test(m.ground) ? g.assets.meta('material', m.ground)?.avg : undefined } : {}) }
}
const HORIZONS: Record<Horizon, Horizon> = { peaks: 'peaks', hills: 'hills', mesas: 'mesas', dunes: 'dunes', sea: 'sea', islands: 'islands', plain: 'plain', spires: 'spires', craters: 'craters' }
const EDGES: Record<Edge, Edge> = { mountains: 'mountains', cliffs: 'cliffs', forest: 'forest', water: 'water', none: 'none' }

export interface PressOptions {
  /** Radius in metres. Default 1. */
  r?: number
  /** How deep it is pressed down, in metres, 3 at the most; below 0 it is lifted, as by something that comes up. Default 0.5. */
  depth?: number
  /** For how long, in seconds. Default 0.15, a blow that leaves rings. To hold it down longer say so, or call it on every step: two in one place do not add up. */
  seconds?: number
  /** Foam it leaves, 0 to 1. Default 0. */
  foam?: number
}
/** What g.water is: a function that makes water, and questions about all the water there is. */
export interface WaterCall {
  (o?: WaterOptions): Water
  /** Height of the water's surface at x, z, waves included; also inside an island, where depth is 0. -Infinity where no water reaches. */
  height(x: number, z: number, t?: number): number
  /** Metres of water above the ground at x, z: 0 where it is dry, 200 where no ground lies under it. */
  depth(x: number, z: number): number
  /** The body of water at x, z. */
  at(x: number, z: number): Water | undefined
  /** How the water runs at x, z, in metres per second along x, y and z: a stream is fastest in its middle. Swimmers and whatever floats go with it. */
  flow(x: number, z: number): Vector3
  /** Rings, spray and sound where something falls in. power is 0.2 for a pebble, 1 for a person, 2 for a boulder. */
  splash(at: Place, power?: number): void
  /** Presses the water down, or lifts it, and leaves waves that carry whatever floats: g.water.press([4, 10], { r: 2, depth: 0.8 }). What moves in the water does so by itself. */
  press(at: Place, o?: PressOptions): void
  /** @internal Its height without any waves. */ _still(x: number, z: number): number
  /** @internal Something fast goes from here to there: where it meets the water that jumps up. */ struck(from: Vector3, to: Vector3, power: number): void
  /** @internal A hull comes down on it, so fast and half as wide as r: that throws it to both sides, not up in the middle, where it would hide the boat. */ slapped(at: Vector3, power: number, vel: Vector3, r: number): void
  /** All of them. */ all: Water[]
}
declare module '../game' {
  interface Game {
    /** Makes a landscape in one line: g.world({ biome: 'forest' }). Hills, ground, water, trees, grass, landmarks, sky. */
    world(o?: WorldOptions): World
    /** Scatters plants, rocks or library models over the ground, drawn cheaply: g.scatter(['oak', 'fern'], { count: 80 }). */
    scatter(names: string | string[], o: ScatterOptions): Scatter
    /** Grows ivy on a wall that stands there already, for heroes to climb: g.ivy({ at: [4, 0, 6], size: [4, 5], rot: Math.PI }). remove() takes it away. */
    ivy(o: IvyOptions): Prop
    /** Grows grass or flowers somewhere: g.grass({ at: [0, 0], r: 12, kind: 'daisy' }). A world already has its own. */
    grass(o?: GrassOptions): GrassField
    /** Adds water: g.water({ level: 0, kind: 'ocean' }). Ask it for g.water.height(x, z). */
    water: WaterCall
    /** What the ground is made of at a place, or what somebody stands on, for footsteps and rules: g.surfaceAt(hero) === 'ice', or g.surfaceAt(x, z). */
    surfaceAt?(at: number | Place, z?: number): string
    /** The landscape of this scene, once g.world() has made it. */
    readonly land?: World
    /**
     * What stands here seen from above, for maps: { image, x, z, w, h } in metres. The land or the streets, else a picture that the engine takes from above, but for games with a journal: there a map has to be found or drawn. Only for looks: every machine has its own.
     * Set a picture of your own instead: g.worldMap = { image: 'island', area: [-200, -200, 200, 200] }, that is [minX, minZ, maxX, maxZ]; null brings the engine's back.
     */
    get worldMap(): WorldMap | undefined
    set worldMap(map: MapImage | WorldMap | null | undefined)
  }
}
let live: World | undefined, opened: World | undefined, own: WorldMap | undefined, above: Above | undefined, loose: Scenery | undefined; const waters: Water[] = [], fields: GrassField[] = []
/** Up to where the sea and what stands in it are still wet: where the water goes down it dries from the top. */ let ebbed = -1e9
/** How deep water is that has nothing under it, in metres: whoever goes overboard on an open sea swims, and dives as far as he likes. */
const FATHOMS = 200
/** The middle of a pool, for messages. */
const mid = (w: Water) => { const [a, b, c, d] = w.bounds; return `${Math.round((a + c) / 2)}, ${Math.round((b + d) / 2)}` }
/** Of two seas the higher one counts: the other lies below it. */
const highest = (is: (w: Water) => boolean) => { let top: Water | undefined; for (const w of waters) if (w.alive && is(w) && !(top && top.level >= w.level)) top = w; return top }

export const worldPlugin: Plugin = {
  name: 'world', order: 0,
  install(g) {
    g.assets.grown = SPECIES
    floats(); g.world = (o = {}) => { check(o, 'WorldOptions', 'g.world'); if (live) fail('g.world() was called twice in one scene.', 'Make one world per scene; use g.go() to change to another.'); if (g.boards.length) fail('g.world() came after g.board().', 'A board is a landscape of its own: use one or the other.')
      const before = loose ? 'g.scatter()' : fields.length ? 'g.grass()' : waters.length ? 'g.water()' : ''; if (before) warn(`g.world() came after ${before}, so the land does not know of that: it stands on the ground that was there before.`, `Call g.world() first, then ${before}.`); const early = g.entities.filter((e) => e._rests && !e.parent); live = new World(g, o); for (const e of early) e._raise(live.height(e.pos.x, e.pos.z)); if (o.prints !== undefined) g.prints.on = o.prints; g.prints.stamps.ahead(); for (const f of o.flat ?? []) if (f.ground) g.pave(f.ground, { at: f.at, r: f.r, height: f.height }); lost(g, live); return live }
    const water = ((o: WaterOptions = {}) => { check(o, 'WaterOptions', 'g.water'); const w = live ? live.pour(o) : new Water(g, o); waters.push(w); const apart = meet(w, waters); if (apart && g.tool.catalog) warn(`g.water(): between the pools at [${mid(w)}] and [${mid(apart.other)}] a gap of ${apart.gap.toFixed(1)} m stays dry: one looks down through it.`, 'Two waters with a gate between them touch right under it: let the area of one end where that of the other begins.'); if (g.tool.catalog && o.area) g.after(0.4, () => inspect(w, o)); return w }) as WaterCall
    water.all = waters; water.height = (x, z, t) => { let y = -Infinity; if (g._iced?.(x, z) !== undefined) return y; for (const w of waters) if (w.alive && w.kind !== 'ice') { const h = w.height(x, z, t); if (h > y) y = h } return y }
    water._still = (x, z) => { let y = -Infinity; if (g._iced?.(x, z) !== undefined) return y; for (const w of waters) if (w.alive && w.kind !== 'ice') y = Math.max(y, w.still(x, z)); return y }
    /** What lies under a place, if anything does. */ const bed = (x: number, z: number) => g.physics.floor(x, z) ?? g.terrainHeight?.(x, z)
    // Most who ask walk on land, above the sea or a lake that ends somewhere: there the land itself says so, if there is no room under it.
    water.depth = (x, z) => { const y = water.height(x, z), land = y === -Infinity ? y : g.terrainHeight?.(x, z) ?? -Infinity; return y === -Infinity || land >= y && !g.physics.under(x, y, z) ? 0 : Math.max(0, y - (bed(x, z) ?? y - FATHOMS)) }; water.at = (x, z) => { let y = bed(x, z) ?? -Infinity, top: Water | undefined; for (const w of waters) if (w.alive) { const h = w.height(x, z); if (h > y) { y = h; top = w } } return top } 
    water.flow = (x, z) => { const out = new Vector3(); return poolAt(g, x, z)?.flowAt(x, z, out) ?? out }
    water.splash = (at, power = 1) => { if (!(power >= 0)) fail(`g.water.splash() was given the power ${JSON.stringify(power)}.`, 'Give a number: 0.2 for a pebble, 1 for a person, 2 for a boulder. g.water.splash([4, 10], 1)'); const p = toVec(at, new Vector3(), undefined, 'g.water.splash'), y = water.height(p.x, p.z); if (y > -Infinity) spray(g, p.set(p.x, y, p.z), power) }
    water.press = (at, o = {}) => { check(o, 'PressOptions', 'g.water.press'); if (!((o.r ?? 1) > 0 && (o.r ?? 1) <= 20)) fail(`g.water.press() was given r: ${o.r}.`, 'It is a radius in metres, up to 20. More water than that rises or falls: sea.rise(2, 40).'); if (Math.abs(o.depth ?? 0) > 3) warn(`g.water.press() was given depth: ${o.depth}, but waves are no higher than 3 m.`, 'Take a larger r for a mightier one: { r: 8, depth: 3 }.'); const p = toVec(at, new Vector3(), undefined, 'g.water.press'); wakesOf(g).hold(p.x, p.z, o.r ?? 1, o.depth ?? 0.5, o.seconds ?? 0.15, o.foam ?? 0) }
    water.struck = (from, to, power) => struck(g, from, to, power); water.slapped = (at, power, vel, r) => { const y = water.height(at.x, at.z); if (y > -Infinity) spray(g, new Vector3(at.x, y, at.z), power, vel, r) }; g.water = water
    g.surfaceAt = (at, z) => { if (typeof at !== 'number') { const who = at instanceof Entity ? at : undefined, { x, y, z } = toVec(at, _at, undefined, 'g.surfaceAt'), on = (who as { mover?: { ground?: Entity } } | undefined)?.mover?.ground; return on?.data.surface ? underfoot(g, { x, y, z }, on) : g.surfaceAt!(x, z) } if (water.depth(at, z!) > 0.12) return 'water'; return g._lies?.(at, z!) ?? g._under(at, z!) }; const over = (x: number, z: number) => live?.laid.find((l) => beyond(l, x, z) < 0)?.sound; g._under = (x, z) => over(x, z) ?? live?.surface(x, z) ?? 'stone'; g._earth = (x, z) => over(x, z) ?? live?.painted(x, z)
    // Whoever keeps a journal has the maps that he was given, or has drawn himself of the rooms he has seen: nobody looks from above into a place that he is afraid of.
    const chart = () => ((g as any)._levels?.() as { _chart?: WorldMap }[] | undefined)?.find((l) => l._chart)?._chart, kept = () => g.inputs.index.has('journal'); Object.defineProperty(g, '_mapped', { configurable: true, get: () => !!(own ?? live ?? chart()) || !kept() })
    Object.defineProperty(g, 'worldMap', { configurable: true, get: () => own ?? live?.map ?? chart() ?? (g.demo || kept() ? undefined : (above ??= new Above(g)).look()), set: (m: MapImage | WorldMap | null | undefined) => { own = m ? ownMap(g, m, 'g.worldMap') : undefined } })
    Object.defineProperty(g, 'land', { configurable: true, get: () => live })
    g.scatter = (names, o) => scatter(g, names, o); g.ivy = (o) => ivy(g, o); g.grass = (o = {}) => { check(o, 'GrassOptions', 'g.grass'); const f = lawn(g, o); fields.push(f); g.scene.add(f.root); f.gone = () => { const i = fields.indexOf(f); if (i >= 0) fields.splice(i, 1) }; return f }
    installBoard(g, (plants, field) => { if (field) return void fields.push(field); if (live || loose) fail(`g.board() came after ${live ? 'g.world()' : 'g.scatter()'}.`, live ? 'A board is a landscape of its own: use one or the other.' : 'Call g.board() first; what you scatter then keeps off its roads and houses.'); loose = new Scenery(plants!) })
  },
  sceneStart(g) { g.on('view', (_rig: unknown, eye: Eye) => { for (const w of waters) if (w.alive) w.viewed(eye) }) },
  sceneReady(g) { overhead(g); live?.settle(); for (const w of waters) w.head() },
  tick(g, dt) { live?.rim.tick(); if (g.clock.tick < 30) overhead(g); if (g.tool.catalog) { if (g.clock.tick === 30) { mixed(g); buried(g) } if (g.clock.tick % 30 === 20) sunk(g) } if (waters.length) { live?.rise(); for (const w of [...waters]) tell(g, w); wakesOf(g).tick(); float(g, dt); plunge(g) } },
  frame(g, dt, alpha) {
    const sea = highest((w) => w.wets), high = sea ? 0.1 + sea.look.waves * 0.3 : 0; ebbed = !sea ? -1e9 : Math.max(sea.level + high, ebbed < -1e6 ? -1e9 : ebbed - (0.012 + 0.025 * (ebbed - sea.level - high)) * Math.min(dt, 10)); GLOBALS.gTide.value.set(sea?.level ?? 0, sea ? ebbed - sea.level : 0, 0, 0)
    if (!live && !loose && !waters.length && !fields.length) return
    const open = highest((w) => w.open && w.kind === 'ocean'); if (open) skyline(g, open.level); press(g); live?.frame(g.render.eyes.at, alpha); (live ?? loose)?.plants.crowd.frame(dt); wet(g, alpha, dt); live?.rim.tell(g.players)
  },
  /** Grass is chosen plant by plant, so it waits until the cameras have moved for the last time. */
  draw(g) { const { jumped } = g.render; if (!jumped && !live?.fields.length && !fields.length) return; const { eyes } = g.render; if (jumped) { live?.frame(eyes.at, g.alpha); (live ?? loose)?.plants.crowd.frame(); wet(g, g.alpha) } trail(g.render.gpu)?.press(); GrassField.turn++; if (live) for (const f of live.fields) f.frame(eyes); for (const f of fields) f.frame(eyes) },
  async sceneBuilt() { await live?.unfold((p) => loading.step(p)) },
  card() { live?.renew(); for (const f of fields) f.renew() },
  sceneEnd(g) { g.terrainHeight = g._aboutHeight = g.grassHeight = undefined; live?.dispose(); loose?.plants.dispose(); for (const w of waters) w.remove(); for (const f of fields) f.dispose(); live = loose = opened = own = above = undefined; waters.length = fields.length = 0; ebbed = -1e9; g._wakes?.clear(); if (g._wakes) ripplesOf(g).clear(); GLOBALS.gTide.value.y = 0; for (const p of GLOBALS.gPush.value) p.w = 0 },
}

/** A house that was built before the land: nobody has made room for it. */
function lost(g: Game, w: World) {
  for (const { origin: o, size } of ((g as any)._levels?.() ?? []) as { origin: Vector3; size: { h: number } }[]) {
    const up = w.height(o.x, o.z) - o.y; if (up < 0.05 && up > -0.3 || up > size.h + 5 || up < -12) continue // it lies deep below, or floats high above, because somebody wants that
    warn(`g.world() came after g.level(), so the land does not know of the house at [${Math.round(o.x)}, ${Math.round(o.z)}]: ${up > 0 ? `it is buried ${up.toFixed(1)} m deep` : `it hangs ${(-up).toFixed(1)} m over the ground`}.`, 'Call g.world() first, then g.level(): then the land makes level and bare ground for it.')
  }
}
/** Ways lead round deep water, and maps show it: both hear of new water, of a step up or down, and of what has gone, which leaves the list. */
function tell(g: Game, w: Water) {
  if (!w.alive) waters.splice(waters.indexOf(w), 1); else if (Math.abs(w.level - w.told) < 0.3) return
  w.told = w.level; live?.redraw(); const [x0, z0, x1, z1] = w.bounds; (g as any).nav?.dirty([(x0 + x1) / 2, w.level, (z0 + z1) / 2], Math.max(x1 - x0, z1 - z0) / 2 + 3)
}
/** An open sea goes on to the horizon, whatever the height it is seen from. Haze closes the world where the camera sees no further, so it has to stand back for that, and what lies on the sea must not end before it. */
function skyline(g: Game, level: number) {
  const { rigs } = g.render, far = live?.soil.wide ? FAR : 3000; for (const { three: c } of rigs) if (c.far === 1200) { c.far = far; c.updateProjectionMatrix() }
  GLOBALS.gFogMix.value.y = rigs[0].three.far * 0.96 * (1 + Math.max(0, ...rigs.map((r) => r.three.position.y - level)) / 40)
}
/** The water that they see. */
function wet(g: Game, alpha: number, dt = 0) { if (!waters.length) return; const { eyes } = g.render; ripplesOf(g).frame(eyes.own, highest((w) => w.wets)?.level ?? waters[0].level, alpha, dt); const sees = (x: number, y: number, z: number, r: number) => eyes.sees(x, y, z, r); for (const w of waters) if (w.alive) w.frame(alpha, sees) }
/** Scanned people in a painted wood look like stickers: say that the wood exists scanned as well. */
function mixed(g: Game) {
  if (!live || live.real || live.plants.toy || !REAL[live.biome] || !['horror', 'cinematic', 'noir'].includes(g.render.lookName)) return; const e = g.entities.find((x) => /^real_/.test((x as any).modelName ?? '') || /^real_/.test(x.name ?? '')); if (!e) return
  warn(`"${(e as any).modelName ?? e.name}" is photo-scanned, but the ${live.biome} around it is painted.`, `Add style: 'real' for a scanned ${live.biome}: g.world({ biome: '${live.biome}', style: 'real' }).`)
}
/** Whoever is under the land falls for ever, where nobody sees it: say so, once. */
function sunk(g: Game) {
  const w = live, e = w && !w.told && g.entities.find((x) => { const p = x.pos; return !x.parent && (x as any).grounded !== undefined && x.vel.y < -5 && w.inside(p.x, p.z) && p.y < w.height(p.x, p.z) - 3 && !g.physics.ground(p.x, p.z, p.y) }); if (!w || !e) return
  const x = e as any, who = x.name || x.modelName || x.kind; w.told = true; warn(`${who ? `"${who}"` : e.label} is under the land at [${Math.round(e.pos.x)}, ${Math.round(e.pos.z)}] and falls for ever: the ground there is ${w.height(e.pos.x, e.pos.z).toFixed(1)} m high.`, 'Give its place as [x, z], which rests on the ground. In [x, y, z] the height is exact: use g.groundAt(x, z) or more.')
}
/** A floor or a platform that lies under the land altogether is seen by nobody: say so, once. */
function buried(g: Game) {
  const w = live; if (!w) return
  for (const e of g.entities) {
    const m = /^(box|plane)([\d.]+),(?:([\d.]+),([\d.]+),)?([\d.]+)/.exec((e as unknown as Partial<Prop>)._like ?? ''); if (!m || e.parent) continue
    const flat = m[1] === 'plane', a = +m[2] / 2 * e.scale.x, b = +(flat ? m[5] : m[4]) / 2 * e.scale.z, top = e.pos.y + (flat ? 0 : +m[3] / 2 * e.scale.y), si = Math.sin(e.yaw), co = Math.cos(e.yaw), { x, z } = e.pos; if (a < 2 || b < 2) continue
    const over = [[0, 0], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]].map(([i, k]) => { const px = x + i * a * co + k * b * si, pz = z - i * a * si + k * b * co; return w.inside(px, pz) ? w.height(px, pz) - top : -1 }); if (over.some((h) => h < 0.05) || over[0] > 6) continue
    warn(`${e.name ? `"${e.name}"` : `The ${flat ? 'plane' : 'box'}`} at [${Math.round(x)}, ${Math.round(z)}] lies under the land, where nobody sees it: the ground there is ${w.height(x, z).toFixed(1)} m high, and its top is at ${top.toFixed(1)}.`, `Lay it on top: pos: [${Math.round(x)}, g.groundAt(${Math.round(x)}, ${Math.round(z)}) + 0.1, ${Math.round(z)}]. Or level the land there at a height you know, which otherwise is the average of what was there: g.world({ flat: [{ at: [${Math.round(x)}, ${Math.round(z)}], r: ${Math.ceil(Math.hypot(a, b))}, height: 0 }] }).`); return
  }
}
/** A game seen from above or from the side opens its wood towards the camera once. Not online, where every machine must keep the same trees whatever its own view is. */
function overhead(g: Game) {
  const r = g.render.rigs[0]; if (!live || opened === live || g.net?.enabled || !r || (r.mode !== 'iso' && r.mode !== 'top' && r.mode !== 'side')) return
  opened = live; if (r.mode !== 'side') return void live.open(r.yaw, r.pitch); const T = Array.isArray(r.target) ? r.target[0] : r.target; if (T) live.stage(T instanceof Entity ? T.pos : T, r.yaw, (r.o.distance ?? 15) + 3)
}
/** Grass bends away from players and from characters near the camera. */
function press(g: Game) {
  const P = GLOBALS.gPush.value, { eyes } = g.render, T = trail(g.render.gpu), ground = live ?? fields[0]?.source, most = T?.who.length ?? 4; let n = 0; if (T) T.n = 0
  const add = (e: any) => { if (n >= most || !e?.alive) return; const p = e.drawnAt, r = clamp((e.radius ?? e.r ?? 0.4) + 0.5, 0.5, 2.4); if (n < 4) P[n].set(p.x, p.y, p.z, r); if (T && ground && Math.abs(ground.height(p.x, p.z) - p.y) < r + 1.2) T.add(p.x, p.y, p.z, r); n++ }
  for (const p of g.players ?? []) if (p.local || n < 2) add(p.entity)
  if (n < most) { const near: [number, any][] = []; for (const e of g.entities) if ((e as any).mover || (e as any).grounded !== undefined || (e.body?.kind === 'dynamic' && e.vel.lengthSq() > 0.3)) { const d = eyes.near(e._ob.position); if (d < 30 && !g.players?.some((p) => p.entity === e)) near.push([d, e]) } near.sort((a, b) => a[0] - b[0]); for (const [, e] of near) add(e) }
  for (; n < 4; n++) P[n].w = 0
}
/** Where plants go: into the landscape, or where there is none into a place of their own. */
const garden = (g: Game) => live ?? (loose ??= new Scenery(new Plants(g, { height: (x: number, z: number) => g.groundAt(x, z), gradient: (x: number, z: number, out = { x: 0, z: 0 }) => { out.x = (g.groundAt(x + 0.5, z) - g.groundAt(x - 0.5, z)); out.z = (g.groundAt(x, z + 0.5) - g.groundAt(x, z - 0.5)); return out } } as any, null)))
/** Patches of ivy side by side and over each other, and before them something flat to hold on to. */
function ivy(g: Game, o: IvyOptions): Prop {
  check(o, 'IvyOptions', 'g.ivy'); const [w, h] = o.size ?? [0, 0], { x, y, z } = toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.ivy at'), { plants } = garden(g), rng = new Rng(`ivy/${x}/${y}/${z}`), rot = o.rot ?? 0, R = o.round ?? 0, PATCH = 1.05
  if (!(w > 0.4 && h > 0.4)) fail(`g.ivy: size is ${JSON.stringify(o.size)}.`, 'Give how wide and how high it grows, in metres: g.ivy({ at: [4, 0, 6], size: [4, 5] }).'); if (R && w > 4 * R) fail(`g.ivy: ${w} m of it do not find room on a tower of ${R} m.`, 'Give at most four times its radius as the width.')
  /** A place so many metres to the left of its middle and before the wall, and the way it faces there. */ const on = (u: number, off: number): [number, number, number] => { const a = rot + (R ? u / R : 0), k = R ? 0 : u; return [x + (Math.sin(a) - Math.sin(rot)) * R + Math.sin(a) * off + Math.cos(rot) * k, z + (Math.cos(a) - Math.cos(rot)) * R + Math.cos(a) * off - Math.sin(rot) * k, a] }
  const nx = Math.max(1, Math.round(w / PATCH)), ny = Math.max(1, Math.round(h / PATCH)), all: Taken[] = [], patch = (u: number, up: number, scale: number) => { const [px, pz, a] = on(u, 0); all.push(plants.put(o.bloom ? 'ivy_gold' : 'ivy', px, pz, rng, { y: y + up - 0.65 * scale, yaw: a, scale })) }
  for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) patch((i + 0.5 - nx / 2) * w / nx + rng.range(-0.1, 0.1), (k + 0.5) * h / ny + rng.range(-0.12, 0.12), rng.range(0.95, 1.2))
  // Beyond where one can hold on it is ragged: here a shoot goes further up, there one to the side.
  for (let i = 0; i < nx; i++) if (rng.chance(0.55)) patch((i + rng.next() - nx / 2) * w / nx, h + rng.range(0, 0.35), rng.range(0.5, 0.85)); for (const s of [-1, 1]) for (let k = 0; k < ny; k++) if (rng.chance(0.5)) patch(s * (w / 2 + rng.range(0, 0.3)), (k + rng.next()) * h / ny, rng.range(0.5, 0.85))
  const n = R ? Math.max(2, Math.ceil(w / R / 0.2)) : 1, pos: number[] = []; for (let i = 0; i <= n; i++) for (const off of [0, 0.07]) for (const up of [0, h]) { const [px, pz] = on((i / n - 0.5) * w, off); pos.push(px - x, up, pz - z) } const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3))
  const e = g.mesh(geo, { pos: [x, y, z], body: 'static', shape: 'hull', climb: o.climb ?? true, shadow: false, name: 'ivy', tag: ['ivy', ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], data: { surface: 'leaves' } }); e.visible = false; e.on('remove', () => { for (const t of all) plants.remove(t) }); return e
}
/** Scenery by the handful. */
function scatter(g: Game, names: string | string[], o: ScatterOptions): Scatter {
  check(o, 'ScatterOptions', 'g.scatter'); const list = Array.isArray(names) ? names : [names]
  if (!list.length) fail('g.scatter() was given no names.', "Example: g.scatter(['oak', 'fern'], { count: 60 }).")
  for (const n of list) if (!SPECIES[n] && !g.assets.has('model', n)) { const near = suggest(n, Object.keys(SPECIES)); if (near && !(g.tool.catalog?.model ?? []).includes(n)) fail(`g.scatter(): there is no plant or model called "${n}".`, near); throw g.assets.missing('model', n, 'g.scatter') }
  const home = garden(g)
  const board = live ? undefined : g.boards[0], rng = new Rng(`scatter/${o.seed ?? g.seed}/${list.join()}/${home.plants.taken.length}`), c = o.from ? toVec(o.from) : new Vector3(), S = live ? live.terrain.half : board ? Math.max(...board.size) / 2 : 30, R = o.r ?? S, A = o.area, sc = o.scale ?? [0.85, 1.2], items: Taken[] = [], own = !!A || o.from !== undefined
  for (let k = 0; k < o.count * 40 + 260 && items.length < o.count; k++) {
    let x: number, z: number; if (A) { x = A[0] + (A[2] - A[0]) * rng.next(); z = A[1] + (A[3] - A[1]) * rng.next() } else if (R >= S && live) { x = (rng.next() * 2 - 1) * S; z = (rng.next() * 2 - 1) * S } else { const a = rng.next() * 6.283185, d = Math.sqrt(rng.next()) * R; x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d }
    x = Math.round(x * 256) / 256; z = Math.round(z * 256) / 256; const name = rng.pick(list), size = Math.round(rng.range(sc[0], sc[1]) * 256) / 256, sp = SPECIES[name], meta = g.assets.meta('model', name), room = o.apart !== undefined ? o.apart / 2 : (sp?.room ?? Math.max(meta?.size?.[0] ?? 1, meta?.size?.[2] ?? 1) * 0.42) * size
    if (o.avoid?.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < (r + room) ** 2) || !home.plants.free(x, z, room, !own, !own)) continue
    if (board && board.room(x, z) < room * 0.8) continue
    const wades = sp?.wades ?? -0.2; let y: number | undefined
    if (wades === Infinity) { const w = g.water.at(x, z); if (!w || w.kind === 'ice' || w.kind === 'lava') continue; y = (w.line ? w.nearest(x, z).y : w.level) + 0.02; if (y < g.groundAt(x, z) + 0.15) continue }
    else if (live) { if (live.land.out(x, z) > -1 || live.slope(x, z) > (o.steep ?? 0.6) || (o.on ? live.surface(x, z) !== o.on : live.height(x, z) < live.waterAt(x, z) - wades)) continue; if (!o.on && live.terrain.read(1, x, z) > 0.2) continue }
    if (own) home.plants.weed(x, z, room)
    if (o.tag && !sp) items.push(home.plants.take({ x, z, r: room, entity: g.prop(name, { pos: [x, z], rot: rng.next() * 6.283, scale: size, tag: o.tag, hp: o.hp, body: o.body }) }))
    else items.push(Object.assign(home.plants.set(name, x, z, rng, { scale: size, solid: o.body !== 'none', tilt: o.tilt, tag: o.tag, hp: o.hp, y }), { afloat: y !== undefined }))
  }
  if (items.length < o.count) warn(`g.scatter(): only ${items.length} of ${o.count} found room.`, `Lower the count, or give a larger r, a smaller apart, or another surface.${list.some((n) => SPECIES[n]?.wades === Infinity) ? ' A lily lies on water only.' : ''}`)
  return new Scatter(home, items)
}
/** A patch of grass on its own. */
function lawn(g: Game, o: GrassOptions): GrassField {
  const p = o.at !== undefined ? toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z)) : new Vector3(0, g.groundAt(0, 0), 0), r = o.r ?? 20, src = patchSource(g, p.x, p.z, r, o.color)
  const layer: GrassLayer = { kind: o.kind ?? 'grass', tall: o.tall, density: o.density, colors: o.colors, tip: o.colors?.[0] }; return new GrassField(g, src, layer)
}
