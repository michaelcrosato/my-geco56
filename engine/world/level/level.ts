// A place built from a map: walls, floors, doors, lamps, furniture and light in one object.
import { placeReady } from '../../audio/ambience'
import { Box3, BoxGeometry, Color, Mesh, Object3D, Vector3, type BufferAttribute } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { check, fail, guard, pickNamed, suggest, warn } from '../../core/errors'
import { clamp, Rng, toColor, toVec, type Place, type Tint } from '../../core/math'
import { Body, GROUPS } from '../../physics/physics'
import { Common } from '../../gpu/common'
import { GLOBALS, PICTURES, setColor } from '../../gpu/globals'
import type { Sheet } from '../../gpu/pictures'
import { DUST } from '../../render/air'
import { partsOf } from '../../render/batch'
import { LOOKS } from '../../render/looks'
import type { Eye } from '../../render/eyes'
import { boxGeometry, TILES } from '../props'
import type { MaterialLike } from '../../render/materials'
import { finishSculpt, Maker } from '../../render/sculpt'
import { SOLID, VOID } from './lattice'
import { DIRS, isOpen, mouthsOf, readMap, rowsOf, type LevelCell, type LevelRoom, type MapText, type Read } from './map'
import { Shell, type Paint, type Skin } from './shell'
import { Stills, type Still } from './mesh'
import { darkness, surfacesOf, nightView, spaceView, Surfaces, type Surf } from './surface'
import { Glow } from './glow'
import { addFrames } from './frames'
import { addSigns, addSoot, addWorks } from './works'
import { addRibs, pillar } from './ribs'
import { addRock, type Rock } from './rock'
import { Boards } from './boards'
import { Flows } from './flow'
import { Tracks } from './track'
import { Twins, type LevelCrossOptions, type Years } from './twin'
import { Vaults } from './vault'
import { addPanels } from './panels'
import { addPieces, boundsOf } from './pieces'
import type { TrafficOptions } from '../../kit/traffic'
import type { Street } from '../../kit/traffic/net'
import type { WorldMap } from '../map'
import { buildTown } from './town'
import { Lighting, LevelLamp, type Low, type SkyPane, type SunWindow } from './light'
import { LV } from './wgsl'
import { Door, type DoorLook } from './doors'
import { Cutaway } from './cut'
import { Air, Gaze } from './gaze'
import { Glass } from './glass'
import { LevelHold } from './hold'
import { clearWays, Dresser, Space } from './dress'
import { moreLight, wayOut } from './hang'
import { hayOf, STRAW } from './farm'
import { CEILING, FURNITURE, WALL } from './furniture'
import { fitMaterial } from './fit'
import { LevelThing, namedLike } from './things'
import TOPS from './tops.json'
import { addFixture, FIXTURES, type LampOptions } from './fixtures'
import { foundOf, grounded, type Ground, landOf, whiteLand } from './land'
import { Outside, type Home } from './outside/house'
import { lookOf, SITES, type Look, type OutsideOptions } from './outside/looks'
import { Mist, mistsOf } from '../mist'
import { decay } from './grim'
import { THEMES } from './themes'
import { ANYWHERE, FINISH } from './finish'
import { STYLES, type LevelStyle, type Style } from './styles'
import { below, climb, join, ROCK, type Climb } from './hatch'

/** What a letter in the map stands for: a function, a model's name, 'mark' to only remember the place, 'hatch' for a way down and 'ladder' for a way up (see under), or a model with options. */
export type LegendEntry = string | null | ((at: Vector3, cell: LevelCell) => any) | { /** Library model, character or piece of furniture. */ model?: string; /** A door that needs this key. */ door?: string | boolean; [option: string]: any }
export interface LevelRoomOptions {
  /** What the room is for: 'morgue'. Without it one is chosen that suits the style; a twin is what the first is. */
  theme?: string
  /** This is the room with that letter at another time: { twin: 'A', wear: 1 }. Draw it alike, somewhere else on the map: it gets the same things in the same places, as so many years have left them. What lies behind its doors and is drawn alike as well comes along. level.cross(hero) takes somebody from one to the other. */
  twin?: string
  /** How worn this room is, 0 to 1. Default as the level. */
  wear?: number
  /** Blood on this floor, 0 to 1. */
  blood?: number
  /** Mould in this room, 0 to 1. */
  mould?: number
  /** Strength of its lamps, 1 as the others, 0 for none. */
  light?: number
  /** On a platform: does a train stand at it? Without a word one does where there is room for it, unless the map has a carriage of its own somewhere. */
  train?: boolean
  /** What the plate over its doors says: 'WARD 3'. In places where people worked it says what the room is for; false for none. */
  sign?: string | false
}
export interface LevelMapOptions {
  /** What kind of place it is. Default 'dungeon'. */
  style?: LevelStyle
  /** What your own letters in the map mean: { P: (at) => …, B: 'barrel', E: { model: 'skeleton', hp: 20, tag: 'enemy' }, S: 'mark' }. */
  legend?: Record<string, LegendEntry>
  /** What rooms are for, by a letter you put anywhere inside: { L: 'library', T: 'treasure' }. The rest is chosen to suit the style. */
  rooms?: Record<string, string | LevelRoomOptions>
  /** What certainly stands in a room, by its letter in rooms or in the map: { A: ['real_generator', 'real_radio_field'] }. Each thing gets a place that suits it, where one can stand before it; level.thing('generator') finds it. */
  has?: Record<string, string | string[]>
  /** How worn it is: 0 new, 0.5 used for years, 1 abandoned. Stains, drips, flaking paint, rust, rubble, lamps that fail. Works in every style; asylum, bunker, outpost, plant and manor are worn unless you say so. */
  wear?: number
  /** Blood on the floors, 0 to 1. Default 0. */
  blood?: number
  /** Mould in corners and damp places, 0 to 1. Default 0. */
  mould?: number
  /** Fog on the floors: 0.2 round the ankles, 0.5 up to the knees, 1 up to the hips. Default 0. Change it later with level.mist. */
  mist?: number
  /** Metres per cell. The style decides unless you do. */
  cell?: number
  /** Metres from floor to ceiling. */
  tall?: number
  /** Middle of the map. Default [0, 0, 0]. */
  at?: Place
  /** It lies under that level: g.level(CRYPT, { under: church }). A land has no holes, so it is built deep below, and whoever climbs through a hatch is there: legend: { H: 'hatch' } in the map above, legend: { L: 'ladder' } in this one, the first to the first. Everybody knows the way, goals lead to it, and hero.on('climb') tells of it. */
  under?: Level
  /** Turn in radians, by quarters: with Math.PI / 2 a door drawn at the bottom looks along +X, with Math.PI along -Z. Default 0. */
  rot?: number
  /** Amount of furniture and clutter: 0 none, 1 normal, 2 crammed. */
  dress?: number
  /** What fills the places marked ~: 'water', 'slime', 'acid', 'lava' or 'pit'. The style decides unless you do. Acid and lava burn. */
  liquid?: 'water' | 'slime' | 'acid' | 'lava' | 'pit'
  /** Set false for no roof: courtyards and ruins under the sky. From above, ceilings are never drawn. */
  ceiling?: boolean
  /** Round ceilings between ribs. metro, winecellar, crypt and sewer have them unless you say false; true gives them to any style of plain walls. */
  vault?: boolean
  /** Its face to the land: { walls: 'brick', roof: 'thatch', color: '#c9b08a' }. By itself every style has one that suits it wherever it stands on a g.world or a g.plane; false for bare walls. */
  outside?: boolean | OutsideOptions
  /** Seen from above, walls that hide the floor are cut low and the rooms nobody is in step back. Default true. */
  cut?: boolean
  /** Brightness of the lamps, 1 is normal. */
  light?: number
  /** Colour of the lamps. Flames keep theirs. */
  lamps?: Tint
  /** Night outside the windows, with moonlight in place of the sun. Default: as the sky over its land is when it is built. */
  night?: boolean
  /** Other surfaces: a library material or a colour for walls, floor and ceiling. */
  wall?: MaterialLike
  floor?: MaterialLike
  roof?: MaterialLike
  /** What the doors look like. */
  door?: DoorLook
  /** Doors open by themselves. Default true. */
  auto?: boolean
  /** Cars at the kerbs of a city: 0 for none. Default 1. */
  cars?: number
  /** Cars that drive and people who walk through the streets of a city: anything g.traffic() takes, or false for none. Default: as many as fit. */
  traffic?: TrafficOptions | false
  /** Land, trees or towers beyond the edge of a village or city. Default true. */
  around?: boolean
  /** Changes how it is furnished. Default the scene's seed. */
  seed?: number | string
}
export interface LevelHoldOptions {
  /** Who has to be beaten: a tag. Default 'enemy'. */
  tag?: string
  /** The doors have just shut: the moment to let enemies appear, also with g.waves or after some words (async): the room stays shut until all of that has come and is beaten. */
  enter?: (room: LevelRoom) => unknown
  /** Everybody is beaten and the doors open again. */
  clear?: (room: LevelRoom) => void
  /** What closes archways without a door. Default 'bars'. */
  look?: DoorLook
}
export interface PlaceOptions { /** Turned, scaled and lifted so that it lies well: x, y, z say where it rests. */ pose?: Pose; /** What it stands on. */ on?: LevelThing; room?: number; /** Counted among the things of this room, though it is drawn with the open air. */ of?: LevelRoom; floor?: number; scale?: number; solid?: boolean; low?: boolean; top?: boolean; far?: number; tint?: Color; /** Lies on its side. */ roll?: number; /** Longer or shorter along the wall. */ stretch?: number }
/** How a thing lies: its size then, how it is turned, and where its origin comes to be. */
export interface Pose { size: [number, number, number]; k: number; pitch: number; roll: number; lift: number; along: number; aside: number; /** Turned about its own upright axis first. */ spin?: number }
let lit: Level | undefined
/** Below that a room is new, and shows no years at all. */
const NEW = 0.2
/** Things that have been stained or eaten by rust for good, and what stands in a new room in their place. */
const SPOILT: Record<string, string> = { real_bed_iron: 'bed_iron', gurney: 'gurney_clean' }
/** The lamps of a time when somebody still looked after the place. */
const HOME = new Color('#ffd7a0')
/** Rooms that are meant to be darker than the others. */
const DARK = new Set(['isolation', 'holding', 'switchroom', 'genshed', 'coldstore', 'attic'])
/** The faint light that is always there: with all power, and with none. */
const NIGHT = [0.1, 0.9]
const made = new Map<string, { root: Object3D; size: [number, number, number]; /** Height of its lowest point over its origin. */ low: number; round: boolean }>()

/** The windows of a style in rooms as high as a game wants them. Those high up under the ceiling come down with it, as large as they were. */
function windowIn({ window: w, tall }: Skin, now: number): Skin['window'] { const sill = w.sill ?? 0, size = w.h - sill, h = Math.min(w.h, now - 0.25); if (sill <= 1.2 || h - sill >= size) return { ...w, h }; const top = now - clamp((tall - w.h) * now / tall, 0.25, 1); return { ...w, h: top, sill: Math.max(Math.min(sill, 0.9), top - size) } }
/** The finish of a room that is not among those of the style, as far as the build has packed it. */
function borrowed(g: Game, theme: string): Paint | undefined { const f = ANYWHERE.includes(theme) ? FINISH[theme] : undefined; if (!f) return; const S = surfacesOf(g), { wall, floor, ceil, moldings, tall, ribs, frame, works, air, fall } = f, lack = [...(wall ?? []).map((b) => b.s), floor, ceil].find((s) => s && !S.has(s)); if (lack) { warn(`g.level: the surfaces of the room '${theme}' are not in this build.`, `Write its name in quotes in your code: rooms: { A: '${theme}' }.`); return } return { wall, floor, ceil, moldings, tall, ribs, frame, works, air, fall } }

export class Level {
  /** The streets of a city, one by one: their middle, width, pavement and kerb. */ roads: Street[] = []; /** @internal the picture of a town for the little map */ chart?: () => WorldMap; private charted?: WorldMap
  /** @internal */ get _chart() { return this.charted ??= this.chart?.() }
  readonly style: Style; readonly rooms: LevelRoom[]; readonly cells: LevelCell[]; readonly doors: Door[] = []
  /** Every lamp that belongs to the place, those outside over its doors as well (room -1). Change power, color or on. */ readonly lamps: LevelLamp[] = []
  /** Columns, rows and storeys; width, depth and height in metres. */ readonly size: { cols: number; rows: number; floors: number; w: number; d: number; h: number }
  /** Everything that stands, lies or hangs here: name, room, pos, yaw, top (height of its upper side), size, object; take() removes it. */ readonly things: LevelThing[] = []; private parked: Entity[] = []
  /** Metres per cell. */ readonly cell: number; readonly seed: number | string; readonly origin = new Vector3()
  /** Brightness of everything that belongs to the place: 1 is normal, 0 pitch dark. Fade it with g.tween(level, { power: 0.1 }, 2). */ power = 1
  /** How worn it is, 0 to 1. */ readonly wear: number; /** @internal */ signs?: { dispose(): void }
  /** @internal */ readonly read: Read; readonly shell: Shell; readonly stills: Stills; readonly glow: Glow; readonly skin: Skin
  light!: Lighting; private solid: Entity[] = []; /** @internal Whole buildings of the library, where thick walls were drawn. */ readonly masses: { model: string; at: Vector3; yaw: number; scale: Vector3 }[] = []; /** @internal */ lows: Low[] = []; private panes: SkyPane[] = []; /** @internal */ bulk: { shape: 'box' | 'drum'; x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }[] = []; /** @internal All of its furniture that is solid. */ block?: Entity; private freed: Low[] = []; private env?: Sheet; private steps = 0; private reflections = 0.3; private roof?: Entity; private used: Set<string> = new Set(); /** @internal Milliseconds it took to build. */ ms: Record<string, number> = {}

  /** Under the open sky. */ readonly outdoors: boolean; /** It stands in a landscape. */ private readonly afield: boolean; /** @internal Its face to the land, and what that looks like. */ front?: Outside; private face?: Look; private faceSeed: number | string = 1; /** @internal Houses of a village that one can enter. */ homes: Home[] = []; /** @internal It has a face to a land. */ dressed = false; /** @internal The piece of land it stands on. */ on?: Ground; /** @internal Turned by so many to the left. */ readonly quarters: number; /** @internal Round windows in its outer walls, seen from their rooms: they are none of the map's. */ readonly rounds: { at: Vector3; nx: number; nz: number; room: number }[] = []; /** @internal Is it night outside its windows? */ readonly night: boolean
  /** @internal Its hatches and ladders. */ readonly climbs: Climb[] = []
  constructor(readonly g: Game, map: MapText, readonly o: LevelMapOptions) {
    const S0 = surfacesOf(g), style = this.style = pickNamed(STYLES, o.style ?? 'dungeon', 'style', 'g.level'), t0 = performance.now(), T = (name: string) => { const t = performance.now(); this.ms[name] = Math.round(t - last); last = t }; let last = t0
    const lack = [style.skin.floor, style.skin.wall[0].s].find((x) => !S0.has(x)); if (lack) fail(`g.level: the style '${o.style ?? 'dungeon'}' is not in this build.`, `The build packs the styles it finds in quotes in your code. Write g.level(map, { style: '${o.style ?? 'dungeon'}' }), or list the styles you choose from: const STYLES = ['${o.style ?? 'dungeon'}', …].`)
    this.night = o.night ?? (!!landOf(g) && darkness(g) > 0.5); this.seed = o.seed ?? g.seed; this.wear = clamp(o.wear ?? (style as Style).wear ?? 0); for (const [n, v] of Object.entries({ wear: o.wear, blood: o.blood, mould: o.mould, mist: o.mist })) if (v !== undefined && !(v >= 0 && v <= 1)) fail(`g.level: ${n} is ${v}.`, `${n} goes from 0 (none) to 1 (as bad as it gets).`); const S = S0, raw = this.reskin(style.skin), k = this.skin = this.age(this.young() ? this.since(raw, this.wear) : raw), C = this.cell = k.cell, legend = o.legend ?? {}, asked = o.rooms ?? {}, themes: Record<string, string> = Object.fromEntries(Object.entries(asked).flatMap(([l, t]) => { if (typeof t !== 'object' || !t) return [[l, t as string]]; check(t, 'LevelRoomOptions', `g.level rooms.${l}`); for (const n of ['wear', 'blood', 'mould'] as const) if (t[n] !== undefined && !(t[n] >= 0 && t[n] <= 1)) fail(`g.level: rooms.${l}.${n} is ${t[n]}.`, `${n} goes from 0 (none) to 1 (as bad as it gets).`); return t.theme === undefined ? [] : [[l, t.theme]] })); if (Array.isArray(asked)) fail('g.level rooms: needs a letter for each room, not a list.', "Write a letter anywhere inside the room on the map and say what it is for: rooms: { L: 'library' }.")
    for (const l of [...Object.keys(legend), ...Object.keys(asked), ...Object.keys(o.has ?? {})]) if ([...l].length !== 1) fail(`g.level: "${l}" in the legend is not a single letter.`, `Use one character per meaning, such as { ${l[0]?.toUpperCase() ?? 'A'}: … }.`)
    for (const [l, t] of Object.entries(themes)) if (!THEMES[t]) fail(`g.level: rooms.${l}: there is no kind of room called "${t}".`, suggest(t, [...Object.keys(style.rooms ?? {}), ...ANYWHERE]) || `This style has: ${Object.keys(style.rooms ?? {}).join(', ')}. Every realistic style can have: ${ANYWHERE.join(', ')}.`)
    const rot = o.rot ?? (o.under ? o.under.quarters * Math.PI / 2 : 0), quarters = this.quarters = Math.round(rot / (Math.PI / 2)); if (Math.abs(rot - quarters * Math.PI / 2) > 0.02) warn(`g.level: rot ${+rot.toFixed(2)} is no quarter turn; the nearest one was taken.`, 'Its walls stand along the axes: 0, Math.PI / 2, Math.PI or -Math.PI / 2.')
    const rows = rowsOf(map), how: Parameters<typeof readMap>[1] = { quarters, cell: C, rise: k.tall + 0.35, at: this.origin, known: (ch) => ch in legend ? legend[ch] && typeof legend[ch] === 'object' && legend[ch].door ? 'door' : 'floor' : ch in asked || ch in (o.has ?? {}) ? 'floor' : undefined, closed: !style.outdoors, town: !!style.town, bed: k.pool.kind === 'track' ? k.pool.depth : undefined }; if (o.under) { if (o.at !== undefined) fail('g.level: both under and at are given.', 'Leave out at: it is built deep below the other one, its ladder under the hatch.'); const q = readMap(rows, { ...how, at: new Vector3() }), land = landOf(g); this.origin.copy(below(o.under, q.marks, Object.keys(legend).filter((ch) => legend[ch] === 'ladder'), q.storeys.length * how.rise, Math.hypot(q.cols, q.rows) * C, land && ((x, z) => g.terrainHeight!(x, z)))) } else if (o.at !== undefined || landOf(g)) { const q = landOf(g) ? readMap(rows, how) : undefined, site = q && !style.town && o.ceiling !== false && o.outside !== false ? SITES[o.style ?? ''] : undefined; const out = site?.out ?? 0, w = (q?.cols ?? 0) * C + out * 2, d = (q?.rows ?? 0) * C + out * 2, { at, on } = foundOf(g, o.at, q ? Math.hypot(q.cols, q.rows) * C / 2 + 0.5 + out : 1, w, d, 'g.level at'); this.origin.copy(at); if (on) { this.on = on; this.ends.push(() => landOf(g)?.leave(on)) } else if (q && landOf(g)) { const low = g.terrainHeight!(at.x, at.z) - at.y, high = q.storeys.length * (k.tall + 0.35); if (low > 0.5 && low < high) warn(`g.level: it stands ${low.toFixed(1)} m deep in the land, and that grows through its rooms.`, `A land has no holes. Let the lowest storey stand on it, at: [${Math.round(at.x)}, ${Math.round(at.z)}], or let it lie under a place that stands there: g.level(map, { under: house, legend: { L: 'ladder' } }), with legend: { H: 'hatch' } in the map of the house.`) } if (site && (o.at === undefined || Array.isArray(o.at) && o.at.length === 2)) this.origin.y += site.up ?? 0 }
    this.read = readMap(rows, how); for (const l of Object.keys(asked)) if (!this.read.marks.some((c) => c.ch === l)) warn(`g.level: rooms.${l}: there is no ${l} on the map.`, 'Put the letter anywhere inside the room it means.'); this.rooms = this.read.rooms; this.cells = this.read.storeys.flatMap((s) => s.cells.filter((c) => c.kind !== 'void'))
    for (const c of this.read.marks) { const t = asked[c.ch]; if (c.room && typeof t === 'object' && [t.wear, t.blood, t.mould, t.light].some((v) => v !== undefined)) this.years[c.room.id] = { wear: t.wear ?? this.wear, blood: t.blood ?? o.blood ?? 0, mould: t.mould ?? o.mould ?? 0, light: t.light } } if (Object.values(asked).some((t) => typeof t === 'object' && t.twin !== undefined)) this.twins = new Twins(this, asked)
    this.stills = new Stills(g, S); this.glow = new Glow(g); const roofed = o.ceiling ?? !style.outdoors; this.outdoors = !roofed; const ground = roofed && !style.town ? grounded(g, this.origin, this.read.cols * C, this.read.rows * C) : 0, near = ground > 1; if (ground === 1 && o.outside === undefined) warn(`g.level: the ground ends beside the ${o.style ?? 'dungeon'} at [${Math.round(this.origin.x)}, ${Math.round(this.origin.z)}], so it has no face outside: bare walls and no roof.`, 'Make the g.plane reach 10 m further than its walls, or say it: outside: true for a face, outside: false for none.'); const front = this.dressed = roofed && !style.town && o.outside !== false && (near || !!o.outside); this.afield = !!landOf(g) || near || front; if (front) { const own = typeof o.outside === 'object' ? o.outside : {}; this.faceSeed = own.seed ?? this.seed; this.face = lookOf(o.style ?? 'dungeon', own, this.wear, new Rng(`${this.faceSeed}/face`), (s) => S.has(s), whiteLand(g)) } if (style.town && o.outside !== false) { const own = typeof o.outside === 'object' ? o.outside : {}, from = own.seed ?? this.seed; this.homes = this.houses().map((rooms, i) => ({ rooms, seed: `${from}/${i}`, look: lookOf(style.town!.kind, own, this.wear, new Rng(`${from}/face/${i}`), (s) => S.has(s), whiteLand(g)) })) } this.stills.sun = !roofed || this.afield && !front /* on a land it throws a shadow, unless its outside does */; if (!roofed && !style.outdoors) for (const r of this.rooms) r.outside = true; this.theme(themes)
    this.shell = new Shell(this.read, k, this.stills, { ceil: roofed, outside: !front, homes: this.homes.length > 0, y0: this.origin.y, paint: this.painted(raw), bare: style.rock ? 'all' : k.pieces ? 'every' : k.panels ? 'walls' : undefined, wear: this.rooms.map((r) => this.wearOf(r)), fresh: style.wear && !this.young() ? (c) => c.length > 0 && c.every((r) => this.young(r)) ? (s) => S.fresh(s) : undefined : undefined, twins: this.twins?.pairs, walk: this.face?.roof.form === 'flat', towers: !!this.face?.roof.parapet.merlon }); this.size = { cols: this.read.cols, rows: this.read.rows, floors: this.read.storeys.length, w: this.read.cols * C, d: this.read.rows * C, h: this.shell.rise * this.read.storeys.length }
    this.posts.push(...addRibs(this.shell, k.ribs)); if (k.vault) { this.vaults = new Vaults(this.shell); this.posts.push(...this.vaults.posts) } if (k.pool.kind === 'track' && this.read.rooms.some((r) => r.way)) this.tracks = new Tracks(this); if (k.channel && this.cells.some((c) => this.shell.channel(c))) { const F = this.flows = new Flows(this); this.ends.push(() => F.stop()) } else if (k.channel && !this.cells.some((c) => c.kind === 'pool')) warn(`g.level: this ${o.style} is dry.`, 'Water runs down the middle of passages one cell wide. In wider ones and in rooms draw it: ~.'); addFrames(this.shell); this.pillars(); if (k.panels) addPanels(this, k.panels); if (k.pieces) addPieces(this, k.pieces); if (style.town) buildTown(this, style.town); if (style.rock) this.rock = addRock(this.shell, style.rock, g.render.quality.name === 'low' && !g.net?.enabled ? 0.65 : 0.42); style.build?.(this); T('walls')
    for (const c of this.read.marks) { const t = asked[c.ch]; if (c.room && t && typeof t === 'object' && t.sign !== undefined) this.said.set(c.room.main, t.sign) } for (const p of this.twins?.pairs ?? []) { const s = this.said.get(p.of.main); if (s !== undefined && !this.said.has(p.room.main)) this.said.set(p.room.main, s) } if ((style as Style).tracks) this.boards = new Boards(this)
    this.solids(); this.hangDoors(legend); this.openings(); this.furnish(asked); addWorks(this); addSoot(this); addSigns(this, this.said); T('furniture')
    this.glaze(); this.lightUp(roofed); T('light')
    if (front || this.homes.length) { this.front = new Outside(this, front ? [{ look: this.face!, seed: this.faceSeed }] : this.homes); T('outside') }
    this.stills.finish(); this.glow.finish(this.stills.root); g.scene.add(this.stills.root); T('batches'); this.mood(); this.reflect(); T('reflections'); this.ms.all = Math.round(performance.now() - t0)
    for (const c of this.read.marks) if (c.ch in legend) this.spawn(c, legend[c.ch])
    if (o.under) join(this, o.under)
    if (o.mist) this.mist = o.mist
    if (this.land) for (const r of this.rooms) if (this.yard(r)) r.outside = true // its walls and lamps were made as those of a room; from now on it is a place under the sky
  }
  /** @internal Rooms with a wear, blood, mould or light of their own, by their id. */ readonly years: (Years | undefined)[] = []; /** @internal Rooms that are there at two times. */ twins?: Twins
  /** @internal How worn a room is. */ wearOf(r: LevelRoom) { return this.years[r.id]?.wear ?? this.wear }
  /**
   * Takes somebody, or several, to the same place in the same room at its other time: if (g.input.pressed('cross')) level.cross(hero). Rooms are there twice through rooms: { A: 'library', a: { twin: 'A', wear: 1 } }.
   * Gives back the room they come to, or nothing where there is no other time.
   */
  cross(who: Entity | Entity[], o: LevelCrossOptions = {}): LevelRoom | undefined { return this.times('cross').cross(who, o) }
  /** The same place at the other time of its room, so that what somebody leaves in one is found in the other: chest.pos.copy(level.twin(crate.pos)). Nothing where a room is there only once. */
  twin(p: Place, to?: string): Vector3 | undefined { return this.times('twin').place(p, to)?.at }
  /** @internal Is a hatch or a ladder there? */ climbs_(c: LevelCell) { return /^(hatch|ladder)$/.test(String(this.o.legend?.[c.ch])) }
  /** @internal Does a place lie in it, or in the rock round it? */ private holds_(p: Vector3) { const { origin: o, size: s } = this; return p.y > o.y - 20 && p.y < o.y + s.h + ROCK / 2 && Math.abs(p.x - o.x) < s.w / 2 + 2 && Math.abs(p.z - o.z) < s.d / 2 + 2 }
  /** @internal Of a place on the other side of its ladders where whoever is on this side climbs to get there, and whether that is down. Nothing if both are on one side. */
  leads(to: Vector3, from: Vector3): { at: Vector3; down: boolean } | undefined {
    const up = this.o.under; if (!up) return; const down = this.holds_(to); if (down === this.holds_(from)) return; let best: Vector3 | undefined; for (const c of (down ? up : this).climbs) if (c.down === down && (!best || c.at.distanceToSquared(from) < best.distanceToSquared(from))) best = c.at; return best && { at: best, down }
  }
  /** @internal Where a place at another time lies for somebody at his, and where he can go over: see Twins. */ apart(p: Vector3, from: Vector3) { return this.twins?.apart(p, from) }
  private times(what: string) { return this.twins ?? fail(`level.${what}(): no room of this level is there twice.`, "Draw a room a second time somewhere on the map and say so: rooms: { A: 'library', a: { twin: 'A', wear: 1 } }.") }
  /** @internal Somebody was put somewhere else on purpose. */ moved(e: Entity) { this.last.set(e, e.pos.clone()) }
  /** @internal The eyes are somewhere else at once: its air does not change little by little. */ fresh() { for (const e of this.g.render.eyes.list) { const q = this.gaze(e); q.haze = -1; q.tone.r = -1 } }
  private fog: Mist[] = []; private foggy = 0
  /** Fog on its floors, 0 to 1: g.tween(level, { mist: 0.6 }, 4) lets it come. */
  get mist() { return this.foggy }
  set mist(v: number) {
    this.foggy = clamp(+v || 0); const { size: S, origin: O } = this
    if (this.foggy && !this.fog.length) this.fog = this.read.storeys.map((s, i) => mistsOf(this.g).add(new Mist(this.g, 'floor', { at: new Vector3(O.x, O.y + i * this.shell.rise, O.z), size: [S.w + 1, 1, S.d + 1], drift: 0.3 }, this.tracks ? this.skin.pool.depth : 0, s.cells.filter((c) => /^(floor|track|door|arch)$/.test(c.kind)).map((c) => c.pos))))
    for (const m of this.fog) { m.size.y = 0.25 + 0.95 * this.foggy; m.density = this.foggy ? 0.6 + 0.8 * this.foggy : 0 }
  }
  // ---- asking ----
  /** Middle of a cell, on the floor. Halves lie between two cells: level.at(12.5, 3). */
  at(col: number, row: number, floor = 0): Vector3 { const { read: R, cell: C } = this, [x, z] = R.turn(col, row), c = R.storeys[floor]?.at(Math.round(x), Math.round(z)), [w, h] = this.quarters % 2 ? [R.rows, R.cols] : [R.cols, R.rows]; if (!c) fail(`level.at(${[col, row, floor].join(', ')}) is outside the map.`, `It has columns 0 to ${w - 1}, rows 0 to ${h - 1}${this.read.storeys.length > 1 ? `, storeys 0 to ${this.read.storeys.length - 1}` : ''}.`); const p = c.pos.clone(); p.x += (x - c.col) * C; p.z += (z - c.row) * C; return p }
  /** Every place with this letter in the map. */
  find(letter: string): Vector3[] { return this.cells.filter((c) => c.ch === letter && c.col >= 0 && c.row >= 0 && c.col < this.read.cols && c.row < this.read.rows).map((c) => c.pos.clone()) }
  /** The cell a place lies in. */
  under(p: Place, floor?: number): LevelCell | undefined { const v = toVec(p, _v), f = floor ?? Math.max(0, Math.min(this.read.storeys.length - 1, Math.floor((v.y - this.origin.y + 0.3) / this.shell.rise))), s = this.read.storeys[f], c = Math.round((v.x - this.origin.x) / this.cell + (this.read.cols - 1) / 2), r = Math.round((v.z - this.origin.z) / this.cell + (this.read.rows - 1) / 2); return s.at(c, r) }
  /** The room a place lies in, up to its walls; none on the roof over it, nor in a doorway. */
  roomAt(p: Place): LevelRoom | undefined { const v = toVec(p, _p), c = this.under(v), r = c && this.roomOn(v, c); return r && !this.aloft(p, v, c) ? r : undefined }
  /** Which of the 3 × 3 parts of its cell a place lies in: before a wall the room goes on, up to where the wall really stands. */
  private part(v: Vector3, c: LevelCell) { const t = this.skin.thick / 2, s = (d: number) => d < -t ? -1 : d > t ? 1 : 0; return this.shell.lattices[c.floor].id(c.col, c.row, s(v.x - c.pos.x), s(v.z - c.pos.z)) }
  /** The room on the plan, however high the place lies. */
  private roomOn(v: Vector3, c: LevelCell): LevelRoom | undefined { return this.rooms[this.shell.lattices[c.floor].room[this.part(v, c)]] }
  /** Does a place lie over the ceiling of what is below it, or deep under the floor, where there may be another level? One that says nothing of its height does not. */
  private aloft(p: Place, v: Vector3, c: LevelCell) { if (this.outdoors || Array.isArray(p) && p.length < 3) return false; if (v.y < this.origin.y - this.skin.pool.depth - 1.5) return true; const r = this.roomOn(v, c); return v.y > (r ? this.over(r, v) : c.pos.y + this.shell.tall(-1)) + 0.1 }
  /** Height of the ceiling of a room over a place in it. */
  private over(r: LevelRoom, v: Vector3) { return this.outdoors || r.outside || this.yard(r) ? Infinity : this.rock[r.floor] ? this.rock[r.floor].top(v.x, v.z) : Math.min(this.origin.y + r.floor * this.shell.rise + this.tallOf(r), this.vaults?.top(r.id, v.x, v.z) ?? Infinity) }
  /** The rooms of a village, house by house: those with no more than a wall between them, or one over the other. */
  private houses(): Set<number>[] {
    const { rooms, storeys } = this.read, of = rooms.map((_, i) => i), root = (i: number): number => of[i] === i ? i : of[i] = root(of[i]), out = new Map<number, Set<number>>()
    storeys.forEach((s, f) => { for (const c of s.cells) if (c.room && !c.room.outside) for (const q of [...DIRS.flatMap(([x, y]) => [s.at(c.col + x, c.row + y), s.at(c.col + x * 2, c.row + y * 2)]), storeys[f + 1]?.at(c.col, c.row)]) if (q?.room && !q.room.outside) of[root(q.room.id)] = root(c.room.id) })
    for (const r of rooms) if (!r.outside) { const k = root(r.id); (out.get(k) ?? out.set(k, new Set()).get(k)!).add(r.id) } return [...out.values()]
  }
  /** A place outside, three metres before the main door; whoever is turned by its yaw looks at the door: { pos: house.entrance, rot: house.entrance.yaw }. The main door is the one towards +Z, or towards where that side was turned, that opens into the most rooms. Without a face to the land: the middle of the largest room, or before the ladder of a place that lies under another one. */
  get entrance(): Vector3 & { /** Turned so, one looks at the door. */ yaw: number } { const c = this.o.under && this.climbs.find((x) => !x.down); if (c) return Object.assign(c.at.clone(), { yaw: c.yaw }); const m = this.front?.main, at = m ? new Vector3(m.r.x + m.r.dx * m.s + m.r.nx * 3, 0, m.r.z + m.r.dz * m.s + m.r.nz * 3) : this.rooms.reduce((a, b) => b.cells.length > a.cells.length ? b : a).center.clone(); if (m) at.y = this.g.groundAt(at.x, at.z); return Object.assign(at, { yaw: m ? Math.atan2(-m.r.nx, -m.r.nz) : 0 }) }
  /** Is a room open to the sky of the land, as the yards of a house are? */
  private yard(r: LevelRoom) { return !!this.shell.paint(r.id)?.open }
  /** A free place to stand, somewhere in the level or in one room. away keeps it some metres from a place. */
  random(o: { room?: LevelRoom; from?: Place; away?: number } = {}): Vector3 {
    const from = o.from ? toVec(o.from) : null, list = (o.room?.cells ?? this.cells).filter((c) => c.kind === 'floor' || c.kind === 'track' && c.room!.narrow); let best: Vector3 | undefined; if (!list.length) fail(`level.random(): there is no floor in ${o.room ? 'that room' : 'this level'}.`, 'Draw some with . on the map; doors, stairs, pillars and pools do not count.')
    for (let i = 0; i < 60; i++) { const c = this.g.pick(list), p = new Vector3(c.pos.x + this.g.range(-0.35, 0.35) * this.cell, c.pos.y, c.pos.z + this.g.range(-0.35, 0.35) * this.cell); best ??= c.pos.clone(); if (from && p.distanceTo(from) < (o.away ?? 8)) continue; if (!this.free(p, 0.5)) continue; return p } return best!
  }
  private spaces: Space[] = []; /** @internal */ space(floor: number) { return this.spaces[floor] }
  /** The thing whose name has this word in it: level.thing('generator'). Say in which room, or near which place, if there are several. An error names what there is. */
  thing(name: string, o: { room?: LevelRoom | string; near?: Place } = {}): LevelThing {
    const letter = typeof o.room === 'string' ? o.room : undefined, cell = letter && this.cells.find((c) => c.ch === letter), room = letter ? (cell ? cell.room : undefined) ?? this.rooms.find((r) => r.theme === letter) : o.room as LevelRoom | undefined
    if (letter && !room) fail(`level.thing('${name}'): there is no room '${letter}'.`, `Give a letter of the map, a room of level.rooms, or what the room is for: ${[...new Set(this.rooms.map((r) => r.theme).filter(Boolean))].join(', ')}.`)
    const is = namedLike(name), all = this.things.filter((t) => t.here && (!room || t.room.main === room.main)), l = all.filter((t) => is(t.name)); if (l.length) { if (o.near === undefined) return l.find((t) => t.name === name) ?? l.sort((a, b) => b.size[0] * b.size[1] * b.size[2] - a.size[0] * a.size[1] * a.size[2])[0]; const v = toVec(o.near).clone(); return l.sort((a, b) => a.pos.distanceToSquared(v) - b.pos.distanceToSquared(v))[0] }
    const names = [...new Set(all.map((t) => t.name))].sort(), at = room && this.cells.find((c) => c.room === room && /[A-Za-z0-9]/.test(c.ch))?.ch; return fail(`level.thing('${name}'): nothing with that name stands in ${room ? `the room${room.theme ? ` '${room.theme}'` : ''}` : 'the level'}.`, `${names.length ? `There is: ${names.join(', ')}. ` : ''}To be sure of a thing, ask for it: g.level(map, { has: { ${at ?? 'A'}: ['${this.g.assets.has('model', 'real_' + name) ? 'real_' + name : 'real_generator'}'] } }).`)
  }
  private rootOf(name: string) { return name in FURNITURE ? this.furniture(name).root : this.g.assets.model(name, 'level.thing').root }
  /** @internal A thing as it was made, at the origin and as large as it is here: hands and whoever sits down measure it. */
  as(t: LevelThing): Object3D { const o = new Object3D(), root = this.rootOf(t.name).clone(true), high = t.name in FURNITURE ? this.furniture(t.name).size[1] : this.g.assets.meta('model', t.name)?.size?.[1]; o.add(root); o.scale.setScalar(high ? t.size[1] / high : 1); return o }
  /** @internal A copy of a thing as a model of its own. */
  lift(t: LevelThing): Object3D { const o = new Object3D(), m = t.stills[0]?.m; o.add(this.rootOf(t.name).clone(true)); o.name = t.name; if (m) { m.decompose(o.position, o.quaternion, o.scale) } else o.position.copy(t.pos); return o }
  /** Does it stand in anybody's way? */
  private bodily(t: LevelThing, on: boolean) { for (const i of [t.solid, ...t.solids]) { const c = i >= 0 ? this.block?.body?.colliders[i] : undefined; if (c) { c.setEnabled(on); this.g.physics.dirty = true; (this.g as any).nav?.dirty?.(t.pos, Math.hypot(t.size[0], t.size[2]) / 2 + 1) } } }
  /** @internal */
  drop(t: LevelThing) {
    this.stills.hide(t.stills); if (t.lamp) { t.lamp.on = false; t.lamp.power = 0 } this.bodily(t, false)
    if (t.low) this.freed.push(t.low); if (!t.base && t.solid >= 0) this.spaces[t.room.floor]?.box(t.pos.x, t.pos.z, t.size[0] / 2, t.size[2] / 2, t.yaw, -4); this.things.splice(this.things.indexOf(t), 1)
  }
  /** @internal Things make way, with their light and all that stands on them, until what this gives is called: then they are back. */
  away(on: (t: LevelThing) => boolean): (() => void) | undefined {
    const all = this.things.filter((t) => !t.base && on(t)).flatMap((t) => [t, ...t.holds]), lit = all.filter((t) => t.lamp?.on); if (!all.length) return
    for (const t of all) { this.stills.hide(t.stills); this.bodily(t, false) } for (const t of lit) t.lamp!.on = false
    return () => { for (const t of all) if (t.here) { this.stills.show(t.stills); this.bodily(t, true) } for (const t of lit) if (t.here) t.lamp!.on = true }
  }
  /** Is there room to stand at a place? */
  free(p: Place, r = 0.4) { const v = toVec(p), c = this.under(p); return !!c && !(this.spaces[c.floor]?.box(v.x, v.z, r, r, 0)! & 5) }
  /** Does a place lie in the rooms, stairs, pools and doorways of the level? False in and behind its walls, and on its roof. */
  inside(p: Place): boolean {
    const v = toVec(p, _p), c = this.under(v); if (!c || c.kind === 'void' || c.kind === 'mass' || this.aloft(p, v, c)) return false; const kind = this.shell.lattices[c.floor].kind[this.part(v, c)]
    if (c.kind === 'door' || c.kind === 'arch') { const w = this.shell.opening(c)!.w / 2 + 0.1; if (Math.abs(c.dir % 2 ? v.z - c.pos.z : v.x - c.pos.x) < w && kind === SOLID) return true }
    if (kind <= SOLID) return false; return !(this.vaults && !this.vaults.open(v.x, v.z, c.floor)) && (!this.rock[c.floor] || c.kind === 'door' || c.kind === 'arch' || this.rock[c.floor].open(v.x, v.z))
  }
  /** @internal Is there dust in the air of a room, so that light can be seen in it? */ dusty(r?: LevelRoom) { return !this.young(r) && ((r ? this.wearOf(r) : this.wear) > 0.25 || this.style.mood.haze > 0.004) }
  /** Metres from floor to ceiling in a room. */
  tallOf(room: LevelRoom) { return this.shell.tall(room.id) }
  /** @internal Does a wall stand there, or rock? Doorways are open, and out of doors there is none. */
  walled(p: Place): boolean { const v = toVec(p, _p), c = this.under(v); return !!c && c.kind !== 'void' && this.shell.lattices[c.floor].kind[this.part(v, c)] !== VOID && !this.inside(p) }
  /** @internal Height of the ceiling over a place, or Infinity under the sky. */
  ceiling(p: Vector3) { const c = this.under(p), r = c && this.roomOn(p, c); return r ? this.over(r, p) : Infinity }
  /** The closest place to stand, on the inside of the walls: for landing after a leap or a throw. */
  nearest(p: Place, r = 0.4): Vector3 {
    const v = toVec(p).clone(); if (this.free(v, r)) return v; const f = Math.max(0, Math.min(this.read.storeys.length - 1, Math.floor((v.y - this.origin.y + 0.3) / this.shell.rise))), S = this.spaces[f], y = this.origin.y + f * this.shell.rise; let best: Vector3 | undefined, d = Infinity
    const i0 = clamp(Math.floor((v.x - S.x0) * 4), 0, S.nx - 1), j0 = clamp(Math.floor((v.z - S.z0) * 4), 0, S.nz - 1)
    for (let n = 0; n < Math.max(S.nx, S.nz) && n / 4 < d + 0.5; n++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i += Math.abs(j) === n || !n ? 1 : 2 * n) { const x = S.x0 + (i0 + i + 0.5) / 4, z = S.z0 + (j0 + j + 0.5) / 4, q = Math.hypot(x - v.x, z - v.z); if (q < d && !(S.at(x, z) & 5) && !(S.box(x, z, r, r, 0) & 5)) { d = q; best = new Vector3(x, this.under([x, y, z], f)?.pos.y ?? y, z) } }
    return best ?? this.random({ from: v })
  }
  /** Shuts the doors of a room as soon as every player is in it, and opens them when nobody with the tag is left there. Give enter to begin the fight, and clear for the reward. */
  hold(room: LevelRoom, o: LevelHoldOptions = {}): LevelHold { check(o, 'LevelHoldOptions', 'level.hold'); if (!this.rooms.includes(room)) fail('level.hold() needs one of the rooms of this level.', "Example: l.hold(l.roomAt(boss), { enter: () => g.music.mood(1), clear: () => g.loot(chest, { coin: 20 }, take) })."); const h = new LevelHold(this, room, o); this.holds.push(h); return h }
  private holds: LevelHold[] = []; private last = new Map<Entity, Vector3>()
  /** Whoever a leap, a throw or a mistake has put behind the walls comes back to where they last stood. Those who leave by a door, or could walk back in, may go. */
  private fetch() {
    if (this.outdoors || this.style.town) return; const T = this.g.clock.tick
    for (const e of this.g.entities as any[]) {
      if ((T + e.id) % 6 || !e.alive || !(e.mover || e._legs) || e.parent) continue; const at = this.last.get(e), by = this.under(e.pos); if (by && this.aloft(e.pos, e.pos, by)) { if (at) this.last.delete(e); continue } // up on the roof nobody is lost
      if (this.inside(e.pos)) { if (e.grounded !== false && !e._legs?.floating) at ? at.copy(e.pos) : this.last.set(e, e.pos.clone()); continue }
      if (!at) continue; if (this.front && e.pos.y > this.front.high(e.pos.x, e.pos.z) - 0.6) { this.last.delete(e); continue } /* nor over its walls */ const c = this.under(e.pos), was = this.under(at); if (!c || was?.kind === 'door' || was?.kind === 'arch' || e.pos.y > this.origin.y + this.size.h + 2) { this.last.delete(e); continue }
      if ((e.data.$out = (e.data.$out ?? 0) + 1) < 3 || e.grounded === false && e.pos.y > at.y - 3) continue; e.data.$out = 0; if ((this.g as any).nav?.reachable(e.pos, at, { r: (e.radius ?? 0.4) * 0.7 })) { this.last.delete(e); continue } e.pos.copy(at); e.vel.set(0, 0, 0); e._snap()
    }
    if (T % 600 === 0) for (const e of this.last.keys()) if (!e.alive) this.last.delete(e)
  }
  /** Opens a door: one of level.doors, the door nearest to a place, or all with a tag or key. */
  open(which: Door | Place | string) { const l = which instanceof Door ? [which] : typeof which === 'string' ? this.doors.filter((d) => d.key === which || d.is(which)) : [...this.doors].sort((a, b) => a.dist(which) - b.dist(which)).slice(0, 1); for (const d of l) { d.unlock(); d.open(); } return l.length }
  /** Takes the lock off every door with this key. */
  unlock(key: string) { const l = this.doors.filter((d) => d.key === key && d.locked); if (!l.length && !this.doors.some((d) => d.key === key)) warn(`level.unlock('${key}'): no door has that key.`, `Keys in use: ${[...new Set(this.doors.map((d) => d.key).filter(Boolean))].join(', ') || 'none; mark a door in the legend: { G: { door: \'gold\' } }'}.`); for (const d of l) d.unlock(); return l.length }

  // ---- building ----
  /** @internal Which kit piece stands in which cell ('col,row,storey'), for styles made of whole pieces. */ readonly pieces = new Map<string, { name: string; turns: number }>()
  /** @internal */ rock: Rock[] = []; /** @internal Its round ceilings. */ vaults?: Vaults; private arch?: Entity; /** @internal */ tracks?: Tracks; private flows?: Flows; /** @internal Its posters and signs. */ boards?: Boards; /** @internal What the game calls its rooms. */ readonly said = new Map<LevelRoom, string | false>()
  /** @internal Lamps that hang on walls. */ readonly hung: { x: number; z: number; floor: number }[] = []
  /** @internal Round or square pillars from floor to ceiling. */ posts: { x: number; z: number; r: number; round: boolean; floor: number }[] = []
  /** Pillars drawn in the map. */
  private pillars() { const k = this.skin, P = k.ribs?.pillar ?? k.pillar; for (const c of this.cells) if (c.kind === 'pillar') { const q = P ?? { s: k.wall[0].s, r: 0.4, every: 3 }; const T = c.room ? this.tallOf(c.room) : k.tall; pillar(this.shell, q, c.pos.x, c.pos.y, c.pos.z, T, c.room?.id ?? -1, k.ribs?.kind === 'arch' ? T * 0.56 : T); this.posts.push({ x: c.pos.x, z: c.pos.z, r: q.r, round: !!q.round, floor: c.floor }) } }
  /** The surfaces of every room. Where two rooms that touch would look alike, one of them is painted in another colour under another ceiling. */
  private painted(base: Skin): (Paint | undefined)[] {
    const { style, o, rooms } = this, done = (l: (Paint | undefined)[]) => rooms.map((r) => { const q = this.twins?.copy(r) ? this.twins.of(r) : r, p = l[q.id]; return this.years[r.id] || this.young(r) ? this.age(this.since({ ...p, wall: p?.wall ?? base.wall, floor: p?.floor ?? base.floor, ceil: p?.ceil ?? base.ceil, ribs: p?.ribs ?? base.ribs, moldings: p?.moldings ?? base.moldings }, this.wearOf(r)), this.wearOf(r)) : this.age(p) }), plain = o.wall !== undefined || o.floor !== undefined, out = rooms.map((r) => { const theme = r.outside && style.town ? 'outside' : (style.tracks ? r : r.main).theme, p = plain ? undefined : style.paint?.[theme] ?? borrowed(this.g, theme); return p && (o.tall !== undefined || o.roof !== undefined) ? { ...p, ...(o.tall !== undefined ? { tall: p.fall ? p.tall : undefined } : {}), ...(o.roof !== undefined && !p.fall ? { ceil: undefined } : {}) } : p }); if (this.face) rooms.forEach((r) => { const p = out[r.id]; if (p?.wall && (p.fall || p.ceil?.view)) out[r.id] = { ...p, wall: p.wall.slice(0, 1), ceil: undefined, fall: undefined, air: undefined, tall: 3.2, open: true } }) /* a yard of a house on a land needs no painted sky */
    // Under a round ceiling a room is as high as its width asks for. Only where a tunnel does not end at a wall it has to be as low as that.
    if (base.vault) {
      const clean = new Set(mouthsOf(this.read.storeys).map((m) => `${m.cell.room!.id} ${m.into.id}`)), n = (r: LevelRoom, k: 'col' | 'row') => { const l = r.cells.map((c) => c[k]); return Math.max(...l) - Math.min(...l) + 2 }, rough = new Set(rooms.filter((r) => !r.narrow && this.read.storeys[r.floor].cells.some((c) => c.room === r && DIRS.some(([x, z]) => { const q = this.read.storeys[r.floor].at(c.col + x, c.row + z)?.room; return q && q !== r && !clean.has(`${q.id} ${r.id}`) }))))
      for (const r of rooms) { const p = out[r.id], v = p?.vault === false ? undefined : { ...base.vault, ...p?.vault }; if (v && !r.narrow && !rough.has(r) && o.tall === undefined && p?.tall === undefined) out[r.id] = { ...p, tall: Math.max(base.tall + 0.35, v.from + clamp(((Math.min(n(r, 'col'), n(r, 'row')) * this.cell - base.thick) / 2) * 0.62, 1.7, 4.4)) } }
    }
    if (plain || !style.era || style.era === 'toy' || style.town) return done(out)
    const near = rooms.map(() => new Set<number>()), open: [number, number][] = [], id = (c?: LevelCell) => c?.room?.id ?? -1; for (const s of this.read.storeys) for (const c of s.cells) { if (c.room) for (const [x, z] of [DIRS[1], DIRS[2]]) { const b = id(s.at(c.col + x, c.row + z)); if (b >= 0 && b !== c.room.id) open.push([c.room.id, b]) } else for (const [x, z] of [DIRS[1], DIRS[2]]) { const a = id(s.at(c.col + x, c.row + z)), b = id(s.at(c.col - x, c.row - z)); if (a >= 0 && b >= 0 && a !== b) { near[a].add(b); near[b].add(a) } } }
    // Rooms without a wall between them are one place, with one ceiling.
    for (const [a, b] of open) { if (base.vault) continue; const t = out[a]?.fall || out[b]?.fall || out[a]?.open || out[b]?.open ? undefined : Math.min(out[a]?.tall ?? base.tall, out[b]?.tall ?? base.tall); if (t) { out[a] = { ...out[a], tall: t }; out[b] = { ...out[b], tall: t } } }
    const face = (p?: Paint) => JSON.stringify([p?.wall ?? base.wall, p?.ceil ?? base.ceil]), used = new Map<string, number>()
    for (const r of rooms) { const p = out[r.id], k = face(p), n = used.get(k) ?? 0; used.set(k, n + 1); if (!n || p?.fall || p?.open || ![...near[r.id]].some((q) => q < r.id && face(out[q]) === k)) continue; const turn = [0.09, -0.12, 0.45, 0.3][(n - 1) % 4], lean = (s: Surf): Surf => { const c = toColor(s.tint ?? '#ffffff', new Color()), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); return { ...s, tint: `#${(style.wear ? c.setHSL(h.h, h.s, h.l * (n % 2 ? 0.74 : 1.14)) /* worn places keep to greys */ : c.setHSL((h.h + turn + 1) % 1, Math.min(0.6, h.s * 1.15 + 0.04), h.l * (n % 2 ? 0.82 : 1.12))).getHexString()}` } }; out[r.id] = { ...p, wall: (p?.wall ?? base.wall).map((b) => ({ ...b, s: lean(b.s) })), ceil: (p?.ceil ?? base.ceil) && lean((p?.ceil ?? base.ceil)!), tall: base.vault ? p?.tall : Math.max(base.door.h + 0.4, (p?.tall ?? base.tall) * (n % 2 ? 0.88 : 1.15)) } }
    return done(out)
  }
  /** Smooth paint flakes as the years go by; how much, the wear says. */
  private age<T extends { wall?: Skin['wall']; ceil?: Surf } | undefined>(p: T, wear = this.wear): T { const base = this.style.wear; if (!p || !wear && !base) return p; const old = (s: Surf): Surf => s.peel !== undefined ? { ...s, peel: clamp(s.peel * wear / (base || 0.6)) } : base || (s.map && !s.plain) || s.glow !== undefined || s.metal ? s : { ...s, peel: wear * 0.7, tone: Math.max(s.tone ?? 0, 0.25 * wear) }; return { ...p, wall: p.wall?.map((b) => ({ ...b, s: old(b.s) })), ceil: p.ceil && old(p.ceil) } }
  /** In a worn style a room with years of its own is cleaner than the others, or dirtier; where it is new, nothing of it has ever aged. */
  private since<T extends object>(p: T, wear: number): T {
    const S = surfacesOf(this.g), k = wear / (this.style.wear || 1); if (!this.style.wear) return p; const surf = (s: Surf): Surf => { const by = (v?: number, least = 0) => v && clamp(v * (least + (1 - least) * k)), q = { ...s, grime: by(s.grime, 0.25), moss: by(s.moss), wet: by(s.wet, 0.3), runs: by(s.runs), hands: by(s.hands) }; return wear < NEW ? S.fresh(q) : q }
    const all = (v: any): any => Array.isArray(v) ? v.map(all) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([n, q]) => [n, q && typeof q === 'object' && /^(s|floor|ceil|other|reveal|step|side)$/.test(n) && !('s' in q) ? surf(q as Surf) : all(q)])) : v; return all(p)
  }
  /** @internal Is a room of a worn style as good as new? */ young(r?: LevelRoom) { return !!this.style.wear && (r ? this.wearOf(r) : this.wear) < NEW }
  private reskin(s: Skin): Skin {
    const o = this.o, k: Skin = { ...s, cell: o.cell ?? s.cell, tall: o.tall ?? s.tall }; if (!(k.cell >= 1 && k.cell <= 12)) fail(`g.level: cell is ${k.cell}.`, 'Use 1.5 to 8 metres.'); if (k.thick > k.cell) k.thick = k.cell
    if (o.vault === false) k.vault = undefined; else if (o.vault && !k.vault && !s.pieces && !s.panels && !this.style.rock) k.vault = { from: k.tall * 0.42, ring: k.ribs && { s: k.ribs.s, w: k.ribs.w, d: Math.min(0.22, k.ribs.h), every: Math.max(2.4, k.cell * k.ribs.every) } }
    if (o.liquid) { pickNamed({ water: 1, slime: 1, acid: 1, lava: 1, pit: 1 }, o.liquid, 'liquid', 'g.level'); k.pool = o.liquid === 'pit' ? { ...s.pool, kind: 'pit', depth: 9, level: 8.9 } : { ...s.pool, kind: o.liquid, ...(s.pool.kind === 'pit' ? { depth: 0.4, level: 0.12 } : {}) } } if (o.cell && s.thick < s.cell) k.thick = Math.min(s.thick, k.cell * 0.6); k.door = { ...s.door, h: Math.min(s.door.h, k.tall - 0.25), w: Math.min(s.door.w, k.cell * 2 - k.thick - 0.5) }; k.window = windowIn(s, k.tall)
    const own = (m: MaterialLike | undefined, was: Surf): Surf => m === undefined ? was : typeof m === 'string' && surfacesOf(this.g).g.assets.has('material', m) ? { ...was, map: m, tile: undefined, tint: undefined } : typeof m === 'object' && !(m as any).isColor ? { ...was, map: (m as any).base, tile: (m as any).tile, tint: (m as any).color, rough: (m as any).rough, metal: (m as any).metal } : (this.g.mat(m), { ...was, map: undefined, tint: m as Tint })
    if (o.wall !== undefined) { k.wall = s.wall.map((b) => ({ ...b, s: own(o.wall, b.s) })); k.panels = undefined } if (o.floor !== undefined) k.floor = own(o.floor, s.floor); if (o.roof !== undefined && s.ceil) k.ceil = own(o.roof, s.ceil); return k
  }
  private solids() {
    const { g } = this, R = g.physics.R, make = (what: string, surface: string) => { const list = this.shell.boxes.filter((b) => b.what === what); if (!list.length) return; const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name: what === 'ceil' ? 'ceiling' : what, data: { surface } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.8 }, list.map((b) => R.ColliderDesc.cuboid((b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2, (b.z1 - b.z0) / 2).setTranslation((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2))); this.solid.push(e); return e }
    if (this.masses.length) { const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name: 'house', data: { surface: 'stone', steep: TILES } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.8 }, this.masses.flatMap((m) => { const { min: a, max: b } = boundsOf(g, m.model); return g.physics.pieces(g.assets.model(m.model, 'level').meta.solid ?? [[a.x, -0.5, a.z, b.x, b.y * 0.8, b.z]], m.scale, m.at, m.yaw) })); this.solid.push(e) }
    make('wall', this.style.ground); make('floor', this.style.ground); if (!this.style.rock) this.roof = make('ceil', this.style.ground)
    // Nobody walks out through a closed window, and no camera backs out through it.
    const panes = this.cells.filter((c) => c.kind === 'window').map((c) => { const w = this.shell.opening(c)!, a = w.w / 2, h = (w.h - (w.sill ?? 0)) / 2, along = c.dir % 2 === 0; return R.ColliderDesc.cuboid(along ? a : 0.05, h, along ? 0.05 : a).setTranslation(c.pos.x, c.pos.y + w.h - h, c.pos.z) })
    if (panes.length) { const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name: 'panes', data: { surface: 'glass' } }); e.body = new Body(g.physics, e, { body: 'static' }, panes); for (const c of e.body.colliders) c.setCollisionGroups(GROUPS.glass); this.solid.push(e) }
    const skin = (name: string, points: Float32Array, index: Uint32Array) => { const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name, data: { surface: 'stone' } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.8 }, [R.ColliderDesc.trimesh(points, index)]); this.solid.push(e); return e }
    for (const r of this.rock) skin('rock', r.points, r.index); const { lid, flank } = this.vaults ?? {}; if (lid?.index.length) this.arch = skin('ceiling', new Float32Array(lid.points), new Uint32Array(lid.index)); if (flank?.index.length) skin('wall', new Float32Array(flank.points), new Uint32Array(flank.index))
    if (this.shell.wedges.length) { const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name: 'floor', data: { surface: this.style.ground } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.8 }, this.shell.wedges.flatMap((p) => R.ColliderDesc.convexHull(p) ?? [])); this.solid.push(e) }
    for (const f of this.shell.flights) { const w = f.w / 2, p: number[] = []; for (const x of [-w, w]) p.push(x, -0.3, 0, x, 0, 0, x, f.rise, f.len, x, -0.3, f.len); const d = R.ColliderDesc.convexHull(new Float32Array(p)); if (!d) continue; const e = new Entity(g, { pos: [f.x, f.y, f.z], rot: Math.atan2([0, 1, 0, -1][f.dir], [-1, 0, 1, 0][f.dir]), tag: ['level', 'stairs'], name: 'stairs', data: { surface: this.style.ground } }); e.body = new Body(g.physics, e, { body: 'static', friction: 0.9 }, [d]); this.solid.push(e) }
  }
  /** The moulding at the foot of the walls, which hidden doors carry along. */
  private foot() { const m = this.skin.moldings.find((q) => q.pts[q.pts.length - 1][1] === 0 && !Object.is(q.pts[q.pts.length - 1][1], -0)); return m && { s: m.s, h: Math.max(...m.pts.map((p) => p[1])), out: Math.max(...m.pts.map((p) => p[0])) } }
  private hangDoors(legend: Record<string, any>) {
    const k = this.skin; for (const s of this.read.storeys) for (const c of s.cells) if (c.kind === 'door') { const l = legend[c.ch], lock = l && typeof l === 'object' && typeof l.door === 'string' ? l.door : undefined, hidden = c.ch === '%', by = [c.dir, c.dir + 2].map((d) => s.at(c.col + DIRS[d % 4][0], c.row + DIRS[d % 4][1])), out = hidden || !by.some((q) => !q?.room || q.room.outside) ? undefined : (this.face ?? this.homes.find((h) => by.some((q) => q?.room && h.rooms!.has(q.room.id)))?.look)?.door, d = hidden ? new Door(this.g, { at: c.pos, rot: c.dir % 2 ? Math.PI / 2 : 0, size: [this.shell.opening(c)!.w, this.shell.opening(c)!.h], look: 'wall', tag: 'secret', wall: { s: this.style.rock ? { ...k.wall[0].s, solid: undefined } : k.wall[k.wall.length - 1].s, thick: k.thick, foot: this.foot() } }, surfacesOf(this.g)) : c.bed ? new Door(this.g, { at: [c.pos.x, this.shell.ground(c, c.pos.y), c.pos.z], rot: c.dir % 2 ? Math.PI / 2 : 0, size: [this.shell.opening(c)!.w, this.shell.opening(c)!.h], top: this.shell.opening(c)!.top, look: 'bars', auto: this.o.auto ?? true, lock, says: l?.says }, surfacesOf(this.g)) /* a grille across the track, which light shines through */ : new Door(this.g, { at: c.pos, rot: c.dir % 2 ? Math.PI / 2 : 0, size: [k.door.w, k.door.h], top: k.door.top, look: this.o.door ?? out?.look ?? (lock ? this.style.locked ?? this.style.door : this.style.door) ?? 'wood', auto: this.o.auto ?? true, lock, says: l?.says, color: out?.color ?? this.style.doorColor, fresh: by.some((q) => q?.room) && by.every((q) => !q?.room || this.young(q.room)) }, surfacesOf(this.g)); this.doors.push(d); if (!c.bed) d.shade = (open) => this.light?.door(c, open) }
  }
  /** Decides what every room is for: as the author says, else by chance, large rooms first and seldom the same twice. Where the ways of a storey meet round stairs is its hall, and over the ground floor people sleep. A yard under the open sky comes by chance only where there is no house: nobody wants a hole in the roof over the landing without having asked. */
  private theme(themes: Record<string, string>) {
    const { style, read, rooms } = this, rng = new Rng(`${this.seed}/rooms`), many = read.storeys.length > 1, table = (t: Record<string, number>) => Object.fromEntries(Object.entries(t).filter(([k]) => !/yard$/.test(k) || !this.face && !many)), low = table(style.rooms), high = style.above ? table(style.above) : low
    const wells = new Set(this.cells.map((c) => c.over)), hall = (r: LevelRoom) => { if (r.kind === 'corridor') return true; if (!many) return false; const n = r.next.filter((q) => q.floor === r.floor).length; return wells.has(r) ? n > 1 : n > 2 && !!style.era && style.era !== 'toy' && r.cells.some((c) => c.kind === 'stairs') }
    for (const c of read.marks) if (c.ch in themes && c.room) c.room.theme = themes[c.ch]
    if (style.tracks) for (const r of rooms) r.theme ||= r.way ? style.tracks[r.narrow ? 0 : 1] : r.narrow ? style.corridor ?? '' : ''
    for (const r of [...rooms].sort((a, b) => b.cells.length - a.cells.length)) { if (r.outside && style.town) { r.theme ||= 'outside'; continue } const left = r.floor ? high : low; if (this.twins?.copy(r)) continue; r.theme ||= hall(r) ? style.corridor ?? '' : Object.keys(left).length ? rng.weighted(left) : ''; if (left[r.theme]) left[r.theme] *= style.wear ? 0.01 : 0.3 }
    for (const p of this.twins?.pairs ?? []) if (p.same) p.room.theme = p.of.theme
  }
  /** What the game wants to stand in each room. */
  private wanted(): Map<LevelRoom, string[]> {
    const out = new Map<LevelRoom, string[]>(), wrong: string[][] = [], real = (n: string) => [n, `real_${n}`, n.replace(/^real_/, '')].find((q) => q in FURNITURE || this.g.assets.has('model', q)); for (const [l, names] of Object.entries(this.o.has ?? {})) {
      const c = this.read.marks.find((c) => c.ch === l && c.room); if (!c) fail(`g.level has.${l}: there is no "${l}" in a room of the map.`, `Write the letter anywhere inside the room, and say what it is for: rooms: { ${l}: '${Object.keys(this.style.rooms ?? {})[0] ?? 'store'}' }.`)
      const list = [names].flat().flatMap((n) => { if (typeof n !== 'string') fail(`g.level has.${l} is ${JSON.stringify(names)}.`, "Give names of things: has: { A: ['real_generator', 'real_radio_field'] }."); const is = real(n); if (!is) wrong.push(this.g.assets.missing('model', n, `has.${l}`).message.split('\n  Fix: ')); return is ?? [] }); out.set(c.room!.main, [...out.get(c.room!.main) ?? [], ...list])
    }
    if (wrong.length) fail(`g.level ${wrong.map((w) => w[0]).join(' ')}`, wrong.map((w) => w[1]).join(' ')); return out
  }
  private furnish(asked: Record<string, unknown>) {
    const k = this.skin, want = this.o.dress ?? 1, has = this.wanted()
    this.read.storeys.forEach((s, f) => { const sp = new Space(this.shell.lattices[f], (r) => !!this.rooms[r]?.way && this.rooms[r].narrow); this.spaces.push(sp); if (this.tracks) for (const c of s.cells) if (c.kind === 'track' && c.room!.narrow) sp.box(c.pos.x, c.pos.z, 1.05, 1.05, 0, 2) /* the way between the rails */; for (const r of this.shell.rounds) if (r.cell.floor === f) sp.box((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2, 0, 2); if (this.vaults?.corners.length) sp.rock((x, z) => this.vaults!.open(x, z, f)); for (const q of this.posts) if (q.floor === f) { sp.box(q.x, q.z, q.r + 0.15, q.r + 0.15, 0, 4); this.bulk.push({ shape: q.round ? 'drum' : 'box', x: q.x, y: this.origin.y + f * this.shell.rise, z: q.z, w: q.r * 2 + 0.1, h: this.shell.most, d: q.r * 2 + 0.1, yaw: 0 }) } clearWays(this, f, sp, this.read.marks.filter((c) => !(c.ch in asked) && !(c.ch in (this.o.has ?? {}) && !(c.ch in (this.o.legend ?? {}))) && isOpen(c.kind)))
      // * is a lamp of the style; stairs that lead out of the top storey let the day in.
      for (const c of this.read.marks) if (c.floor === f && this.climbs_(c)) sp.box(c.pos.x, c.pos.z, 1.5, 1.5, 0, 4) /* one arrives there */; const star = this.style.star ?? 'brazier', F = FIXTURES[star], y = this.origin.y + f * this.shell.rise; for (const c of s.cells) if (c.ch === '*' && c.kind === 'floor') { if (!F.top) sp.box(c.pos.x, c.pos.z, 0.4, 0.4, 0, 4); addFixture(this, star, c.pos.x, F.top ? y + (c.room ? this.tallOf(c.room) : k.tall) : y, c.pos.z, 0, c.room, { power: 1.2 }) } })
    for (const q of this.shell.exits) {
      const day = new Color(this.night ? '#7f9fff' : '#d4e4ff'), x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, n = this.read.storeys.length - 1, low = this.origin.y + n * this.shell.rise; if (q.out) { this.lamps.push(new LevelLamp(new Vector3(x, low + k.tall + 0.1, z), new Color('#ffdcae'), 3, 14, 0.5, 0, true, n)); continue } // a lamp hangs over them, the door keeps the day out
      this.lamps.push(new LevelLamp(new Vector3(x, low + k.tall + 0.1, z), day, this.night ? 4 : 8, 16, 0.9, 0, true, n)); this.glow.fall(x, z, (q.x1 - q.x0) / 2, (q.z1 - q.z0) / 2, q.top - 0.1, low, day, this.night ? 0.05 : 0.1)
    }
    if (this.face && this.face.roof.form !== 'flat' && this.face.kind !== 'mound' && this.shell.exits.length) { const c = this.cells.find((c) => c.kind === 'stairs' && c.floor === this.read.storeys.length - 1)!; warn(`g.level: the stairs at column ${c.col}, row ${c.row} of the top storey lead out on to the roof, and one cannot walk on this one: they end under it.`, "Give the house a roof one can stand on: outside: { roof: 'flat' } or 'battlements'. Or draw a storey over them.") }
    if (this.tracks) this.park(want)
    const style = this.style, again: Dresser[] = []; for (const r of this.rooms) {
      const fall = this.shell.paint(r.id)?.fall, y0 = this.origin.y + r.floor * this.shell.rise; if (fall) this.glow.fallIn(fall, r.min.x, y0, r.min.z, r.max.x, y0 + 7, r.max.z)
      const d = new Dresser(this, r, this.spaces[r.floor]); if (r.theme === 'outside') continue; if (this.twins?.copy(r)) { again.push(d); continue } this.twins?.watch(r); guard(`level light, room ${r.id}`, () => this.style.light(d)); this.spare(d)
      if (this.style.exits && !r.outside) guard('way out', () => wayOut(d))
      if (want > 0 && (d.wear > 0 || this.bloodIn(r))) this.late.push(() => decay(d, d.wear, this.bloodIn(r)))
      const asked = has.get(r); if (asked) guard(`g.level has, room ${r.id}`, () => asked.forEach((n) => d.ask(n)))
      if (want > 0 && r.theme) guard(`level theme "${r.theme}"`, () => { THEMES[r.theme](d); this.style.extra?.(d); if (want > 1.5) THEMES[r.theme](d); d.finish() }); else if (asked) d.finish()
      if (this.style.spare && !r.outside && !DARK.has(r.theme)) guard('more light', () => { const l = (THEMES[r.theme] as any)?.kind?.lamp, own = l && /^(pendant|bulb|tube|bulkhead|bay|grow)$/.test(l[0]) ? [l[0], this.style.spare![1], l[2] ?? 0.8, l[3]] as [string, number, number, string?] : [this.style.spare![0], this.style.spare![1], this.style.spare![2], l?.[3] ?? this.style.spare![3]] as [string, number, number, string?]; if (!style.paint?.[r.theme]?.fall) moreLight(d, own) })
    }
    // Rooms at another time are furnished as the first one is; what the game wants in them comes on top.
    if (again.length) this.twins!.furnish(); for (const d of again) { const r = d.room, more = has.get(r), first = this.twins!.of(r); if (this.style.exits && !r.outside) guard('way out', () => wayOut(d)); if (this.wearOf(first) <= 0.25) this.spare(d); if (want > 0 && d.wear > 0) this.late.push(() => { const lies = (THEMES[r.theme] as { kind?: { strew?: [string[], number] } } | undefined)?.kind?.strew; if (lies && this.young(first)) d.strew(lies[0], Math.round(lies[1] * Math.max(0.6, d.w * d.d / 26))) /* what the first was too new for */; decay(d, d.wear, this.bloodIn(r)) }); if (more) guard(`g.level has, room ${r.id}`, () => { more.forEach((n) => d.ask(n)); d.finish() }) }
    for (const f of this.late) guard('level wear', f); this.late = []
    this.rock.forEach((r, f) => this.spaces[f].rock(r.open))
  }
  private bloodIn(r: LevelRoom) { return this.years[r.id]?.blood ?? this.o.blood ?? 0 }
  /** What gives light in worn rooms while the power is out. */
  private spare(d: Dresser) {
    const r = d.room; if (d.wear <= 0.25 || r.outside) return
    if (this.style.era === 'new') guard('emergency lamp', () => { if (r.cells.length < 3) return; const at: { x: number; z: number }[] = []; for (const b of d.free((b) => b.left > 0.3 && b.right > 0.3)) if (at.every((q) => Math.hypot(q.x - b.x, q.z - b.z) > 9)) { at.push(b); d.marked.add(b); d.lamp('emergency', b.x + b.nx * 0.02, Math.min(2.45, d.tall - 0.35), b.z + b.nz * 0.02, b.yaw, { backup: true, power: 0.95 }); if (at.length > 3) break } })
      // An old house has no red lamps: when the power fails, oil lamps burn that somebody left on small tables.
      if (this.style.era === 'old' && this.canPlace('real_lamp_oil') && this.canPlace('real_table_side_2')) guard('oil lamp', () => { const at: { x: number; z: number }[] = []; for (const b of d.free((b) => b.left > 0.35 && b.right > 0.35 && (r.kind !== 'corridor' || d.side(b)))) if (at.every((q) => Math.hypot(q.x - b.x, q.z - b.z) > 8) && d.back('real_table_side_2', b)) { at.push(b); d.used.add(b); d.lampOn(d.last!, 'oil', { backup: true, power: 1.3, sure: true }); if (at.length > 3) break } })
  }
  /** Carriages where the map or the game wants them, and one at every platform that is long enough. */
  private park(want: number) {
    const T = this.tracks!, legend = this.o.legend ?? {}, own = new Set<LevelRoom>(), is = (l: LegendEntry) => (typeof l === 'object' && l ? l.model : l) === 'carriage'
    for (const c of this.read.marks) if (is(legend[c.ch]) && c.room) { own.add(c.room); T.carriage(c.room, c) }
    for (const [l, names] of Object.entries(this.o.has ?? {})) if ([names].flat().includes('carriage')) { const c = this.read.marks.find((c) => c.ch === l && c.room); if (c) { own.add(c.room!); T.carriage(c.room!, c) } }
    const mine = own.size > 0, say = new Map(this.read.marks.flatMap((c): [LevelRoom, boolean][] => { const t = this.o.rooms?.[c.ch]; return c.room && typeof t === 'object' && t.train !== undefined ? [[c.room, t.train]] : [] }))
    for (const r of this.rooms) if (r.way && !r.narrow && !own.has(r) && !this.twins?.copy(r) && (say.get(r) ?? (want >= 1 && !mine))) T.carriage(r)
    for (const p of this.twins?.pairs ?? []) for (const { cell: c, x, mid } of p.same ? T.stand.get(p.of) ?? [] : []) T.carriage(p.room, this.read.storeys[p.room.floor].at(c.col + p.by[0], c.row + p.by[1]), mid + (x ? p.d.x : p.d.z))
  }
  private late: (() => void)[] = []
  /** @internal A column that was put up while furnishing: solid, and in the way of light. */
  column(x: number, z: number, r: number, round: boolean, floor: number) { this.posts.push({ x, z, r, round, floor }); this.bulk.push({ shape: round ? 'drum' : 'box', x, y: this.origin.y + floor * this.shell.rise, z, w: r * 2 + 0.1, h: this.shell.most, d: r * 2 + 0.1, yaw: 0 }) }
  /** Can this name be put into the level: a library model in this build, or furniture? */
  canPlace(name: string) { return name in FURNITURE || this.g.assets.has('model', name) }
  /** @internal A piece of furniture made in code, once. */
  furniture(name: string) {
    const key = name; let f = made.get(key); if (f) return f; const m = new Maker(name.length * 7 + name.charCodeAt(0)); m.lean = true; m.worn = fitMaterial(this.g); FURNITURE[name](m); const root = finishSculpt(m, { shade: 0.85, fade: 0.18, seed: 3 }, 6), s = new Box3().setFromObject(root), z = s.getSize(new Vector3())
    if (!WALL.has(name) && !CEILING.has(name)) { z.x = 2 * Math.max(-s.min.x, s.max.x); z.z = 2 * Math.max(-s.min.z, s.max.z); z.y = s.max.y } 
    // Round things leave the corners of their box empty.
    let far = 0; const v = new Vector3(); root.traverse((o) => { const p = (o as Mesh).geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as BufferAttribute, i).applyMatrix4(o.matrixWorld); far = Math.max(far, (2 * v.x / z.x) ** 2 + (2 * v.z / z.z) ** 2) } }); made.set(key, f = { root, size: [z.x, z.y, z.z], low: s.min.y, round: far < 1.3 && Math.abs(z.x - z.z) < 0.15 * z.x }); return f
  }
  /** Puts a library model or a piece of furniture into the place for good: drawn with everything else, solid if you say so. Only while it is being built. */
  place(name: string, x: number, y: number, z: number, yaw = 0, o: PlaceOptions = {}): LevelThing | undefined { if (name in SPOILT && o.room !== undefined && o.room >= 0 && this.young(this.rooms[o.room])) name = SPOILT[name]; const t = this.put(name, x, y, z, yaw, o); if (t) this.twins?.note({ name, x, y, z, yaw, t, o }); return t }
  private put(name: string, x: number, y: number, z: number, yaw: number, o: PlaceOptions): LevelThing | undefined {
    const P = o.pose, meta = name in FURNITURE ? undefined : this.g.assets.meta('model', name); if (meta && (meta as any).mount === 'ceiling' && !P) y -= ((meta as any).low ?? 0) + (meta.size?.[1] ?? 0)
    const k = P?.k ?? o.scale ?? 1, c = Math.cos(yaw), s = Math.sin(yaw), m = P ? this.stills.matrix(x + P.aside * c + P.along * s, y + P.lift, z - P.aside * s + P.along * c, yaw + (P.spin ?? 0), P.pitch, P.roll, k) : o.stretch ? this.stills.matrix3(x, y, z, yaw, o.stretch, 1, 1) : this.stills.matrix(x, y, z, yaw, 0, o.roll ?? 0, k), put = { room: o.room ?? -1, top: o.top, far: o.far, tint: o.tint }; let size: [number, number, number], round = false, stills: Still[]
    if ((meta as any)?.motor) { // a vehicle stays a thing of its own: its doors open and its lamps can be lit
      const R = o.room !== undefined && o.room >= 0 ? this.rooms[o.room] : undefined, e = this.g.prop(name as any, { pos: [x, y, z], rot: yaw, wear: Math.min(1, (R ? this.wearOf(R) : this.wear) + 0.15) } as any) as unknown as Entity, [w, h, d] = meta!.size!; this.used.add(name); this.parked.push(e); const low: Low = { x, z, hx: w / 2 * 0.9, hz: d / 2 * 0.94, yaw, h: h * 0.6, round: false, floor: o.floor ?? 0 }; this.lows.push(low); this.bulk.push({ shape: 'box', x, y: y + 0.3, z, w: w * 0.86, h: h * 0.62, d: d * 0.9, yaw }); if (!R) return undefined
      const t = new LevelThing(this, name, R, new Vector3(x, y, z), yaw, [w, h, d], y + h); t.ent = e; t.low = low; t.solid = this.bulk.length - 1; this.things.push(t); return t
    }
    if ((meta as any)?.col === 'trunk' && !(o.room! >= 0)) { // a tree in the open makes way for whoever looks from behind somebody, as those of a land do
      const slot = this.g.batches.add(`level tree ${name}`, () => partsOf(this.g.assets.model(name, 'level').root), m, 300, true); this.used.add(name); this.ends.push(() => this.g.batches.remove(slot)); return undefined
    }
    if (name in FURNITURE) { const f = this.furniture(name); size = f.size; round = f.round; stills = this.stills.object('furniture:' + name, () => f.root, m, { ...put, fine: 0.3 }); const hay = hayOf(name); if (hay) stills.push(...this.stills.geometry(this.stills.surfaces.has(STRAW) ? STRAW : { tint: '#b8964c' }, hay, m, put, 'hay:' + name)) } else { if (!this.g.assets.has('model', name)) { this.g.assets.need('model', name, 'level'); return undefined } size = this.g.assets.meta('model', name)!.size ?? [1, 1, 1]; round = this.g.assets.meta('model', name)!.col === 'cylinder'; stills = this.stills.model(name, m, put) }
    this.used.add(name); const [w, h, d] = size, R = o.of ?? (o.room !== undefined && o.room >= 0 ? this.rooms[o.room] : undefined), flat = (TOPS as unknown as Record<string, number[][]>)[name]?.[0], t = R && new LevelThing(this, name, R, new Vector3(x, y, z), yaw, P ? P.size : o.roll ? [h * k, w * k, d * k] : [w * k * (o.stretch ?? 1), h * k, d * k], y + (P ? P.size[1] : o.roll ? w * k / 2 : flat && flat[0] > h * 0.5 ? flat[0] * k : WALL.has(name) || (meta as any)?.mount ? h * k / 2 : h * k)); if (t) { t.stills = stills; this.things.push(t); if (o.on) { t.base = o.on; o.on.holds.push(t) } }
    if (o.low) { const low: Low = { x, z, hx: w * k / 2 * (round ? 1 : 0.94), hz: d * k / 2 * 0.94, yaw, h: h * k, round, floor: o.floor ?? 0 }; this.lows.push(low); if (t) t.low = low }
    if (o.solid) { if (t) t.solid = this.bulk.length; this.bulk.push({ shape: round ? 'drum' : 'box', x, y, z, w: w * k, h: h * k, d: d * k, yaw }) }
    return t
  }
  /** @internal */ fixture(kind: string, x: number, y: number, z: number, yaw: number, room: LevelRoom | undefined, o: LampOptions = {}) { const put = () => addFixture(this, kind, x, y, z, yaw, room, o); return this.twins ? this.twins.lamp(put, { name: kind, x, y, z, yaw, lamp: o }) : put() }
  // ---- what can be seen ----
  private portals: { a: [number, number]; b: [number, number]; to: number; door?: Door }[][] = []; private seen!: Uint8Array
  /** Where one can look from room to room: doorways, windows between rooms, and open borders. */
  private openings() {
    this.portals = this.rooms.map(() => []); this.seen = new Uint8Array(this.rooms.length).fill(1); this.seenBy = this.seen.slice(); const C = this.cell / 2, add = (a: LevelRoom | undefined, b: LevelRoom | undefined, p: [number, number], q: [number, number], door?: Door) => { if (a && b && a !== b) { this.portals[a.id].push({ a: p, b: q, to: b.id, door }); this.portals[b.id].push({ a: p, b: q, to: a.id, door }) } }
    for (const s of this.read.storeys) for (const c of s.cells) {
      const { x, z } = c.pos; if (c.kind === 'door' || c.kind === 'arch' || c.kind === 'window') { const [dx, dz] = DIRS[c.dir], w = this.shell.opening(c)!.w / 2; add(s.at(c.col + dx, c.row + dz)?.room, s.at(c.col - dx, c.row - dz)?.room, [x - Math.abs(dz) * w, z - Math.abs(dx) * w], [x + Math.abs(dz) * w, z + Math.abs(dx) * w], c.kind === 'door' ? this.doors.find((d) => d.pos.distanceToSquared(c.pos) < 0.01) : undefined) }
      if (c.kind === 'hole') { const l = [...DIRS.map(([dx, dz]) => s.at(c.col + dx, c.row + dz)?.room), this.read.storeys[s.n - 1]?.at(c.col, c.row)?.room].filter((r): r is LevelRoom => !!r); for (const a of l) for (const b of l) if (a.id < b.id) add(a, b, [x - C * 2, z - C * 2], [x + C * 2, z + C * 2]) }
      if (c.room) { for (const [dx, dz] of [DIRS[1], DIRS[2]]) { const n = s.at(c.col + dx, c.row + dz)?.room; if (n && n !== c.room) add(c.room, n, [x + dx * C - Math.abs(dz) * this.cell, z + dz * C - Math.abs(dx) * this.cell], [x + dx * C + Math.abs(dz) * this.cell, z + dz * C + Math.abs(dx) * this.cell]) } if (c.kind === 'stairs') { const up = this.read.storeys[s.n + 1]; if (up) for (const [dx, dz] of DIRS) { const n = up.at(c.col + dx, c.row + dz)?.room; if (n) add(c.room, n, [x - C * 3, z - C * 3], [x + C * 3, z + C * 3]) } } }
    }
  }
  private readonly gazes = new WeakMap<Eye, Gaze>()
  private gaze(e: Eye): Gaze { let q = this.gazes.get(e); if (!q) this.gazes.set(e, q = new Gaze(this.rooms.length)); return q }
  /** Which way an eye looks along the ground, how level, and half of how far round it sees. */
  private wide({ three: { matrixWorld: { elements: e }, projectionMatrix: { elements: P } } }: Eye) { const flat = Math.hypot(e[8], e[10]); return { yaw: Math.atan2(-e[8], -e[10]), flat, half: flat < 0.55 ? Math.PI : Math.min(Math.PI, Math.atan((1 + Math.abs(P[8])) / P[0] / flat) + 0.22) } }
  /** Rooms that an eye outside sees through windows and open doors. */
  private peek(e: Eye, q: Gaze): Uint8Array {
    const { front } = this, { at: eye, zoom } = e, { yaw, half } = this.wide(e), seen = q.rooms.fill(0); q.wait = 0
    if (front!.mine > 0) for (const o of front!.ways()) { const x = o.x - eye.x, z = o.z - eye.z, d = Math.hypot(x, z); if (o.room < 0 || seen[o.room] || x * o.nx + z * o.nz > 0.1 || d > front!.reach * zoom * (o.door ? 2.2 : 1)) continue; if (o.door) { const q = this.doors.find((q) => Math.hypot(q.pos.x - o.x, q.pos.z - o.z) < 1); if (q && q.t < 0.02 && q.look !== 'bars' && q.look !== 'glass') continue } let a = Math.atan2(x, z) - yaw; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a - Math.atan2(o.w + 0.3, Math.max(0.1, d - 0.5)) < half) { seen[o.room] = 1; for (const p of this.portals[o.room]) if (!p.door || p.door.t > 0.02) seen[p.to] = 1 } }
    for (const { door, room } of front!.gates) if (door.t > 0.02 && door.pos.distanceTo(eye) < 16) seen[room] = 1
    for (const r of this.rooms) if (this.yard(r) && this.distanceTo(eye) < 60 * zoom) seen[r.id] = 1; return seen
  }
  /** Finds the rooms that an eye sees by looking through openings, each time only at what is left of the picture: from the room where its view begins. Null: everything. */
  private watch(e: Eye, q: Gaze): Uint8Array | null {
    const { at: eye, from } = e, at = this.under(from), high = from.y > this.origin.y + this.size.h && !this.shell.exits.some((q) => q.out && from.y < q.top && from.x > q.x0 && from.x < q.x1 && from.z > q.z0 && from.z < q.z1) /* on the stairs to the roof one is still in there */; if (this.front && !this.outdoors && (!at || at.kind === 'void' || high)) return this.peek(e, q); if (!at || this.rooms.length < 4) return null; const s = this.read.storeys[at.floor], starts = at.room ? [at.room] : at.kind === 'void' || at.kind === 'wall' || at.kind === 'mass' ? [] : DIRS.map(([x, y]) => s.at(at.col + x, at.row + y)?.room).filter((r) => !!r); if (!starts.length || high) return null
    const { yaw, flat, half } = this.wide(e); if (q.wait-- > 0 && Math.abs(Math.sin((yaw - q.yaw) / 2)) < 0.03 && Math.abs(flat - q.flat) < 0.06 && Math.hypot(eye.x - q.x, eye.z - q.z) < 0.4) return q.rooms; q.wait = 5; q.yaw = yaw; q.flat = flat; q.x = eye.x; q.z = eye.z; const seen = q.rooms.fill(0); let steps = 0
    const angle = (p: [number, number]) => { let a = Math.atan2(p[0] - eye.x, p[1] - eye.z) - yaw; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
    const go = (r: number, lo: number, hi: number, from: number, deep: number) => { seen[r] = 1; if (deep > 9 || steps++ > 400) return; for (const p of this.portals[r]) { if (p.to === from || (p.door && p.door.t < 0.02 && p.door.look !== 'bars' && p.door.look !== 'glass' && !(p.door.look === 'rusty' && Math.hypot(p.door.pos.x - eye.x, p.door.pos.z - eye.z) < 7))) continue; const mx = (p.a[0] + p.b[0]) / 2 - eye.x, mz = (p.a[1] + p.b[1]) / 2 - eye.z, reach = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) / 2 + 1; if (mx * mx + mz * mz < reach * reach) { go(p.to, lo, hi, r, deep + 1); continue } let a = angle(p.a), b = angle(p.b); if (a > b) [a, b] = [b, a]; if (b - a > Math.PI) { if (hi > b - 0.02) go(p.to, Math.max(lo, b), hi, r, deep + 1); if (lo < a + 0.02) go(p.to, lo, Math.min(hi, a), r, deep + 1); continue } const l = Math.max(lo, a - 0.03), h = Math.min(hi, b + 0.03); if (l < h) go(p.to, l, h, r, deep + 1) } }
    for (const r of starts) go(r!.id, -half, half, -1, 0); if (this.outdoors && starts.some((r) => r!.outside)) for (const r of this.rooms) if (r.outside) seen[r.id] = 1; return seen
  }
  private seenBy!: Uint8Array; private changed = true
  /** Rooms that anybody sees, or null for all: on a shared screen, and in a mirror, everybody has their own. */
  private views(eyes: readonly Eye[]): Uint8Array | null {
    const { seen, seenBy: was } = this; let all = false; seen.fill(0); for (const e of eyes) { const s = this.watch(e, this.gaze(e)); if (!s) { all = true; seen.fill(1); break } for (let i = 0; i < s.length; i++) seen[i] |= s[i] }
    for (let i = 0; i < seen.length; i++) if (seen[i] !== was[i]) { this.changed = true; was.set(seen); break } return all ? null : seen
  }
  private veiled = new Set<any>()
  /** People in rooms out of sight are not drawn. */
  private veil() { const all = this.above || this.seen.every((v) => v === 1); for (const e of this.g.entities as any[]) { if (!e.mover || !e.model || e.player) continue; const r = all ? undefined : this.roomAt(e.pos), hide = !!r && !this.seen[r.id]; if (hide) { if (e.model.visible) { e.model.visible = false; this.veiled.add(e) } } else if (this.veiled.delete(e)) e.model.visible = true } }
  private sun: { dir: Vector3; color: Color } | null = null; private suns: SunWindow[] = []
  /** Panes for the windows, and the daylight that comes through them. The sun stands where most windows can see it. */
  private glaze() {
    const k = this.skin, w = k.window, day = this.style.windows, night = this.night, bar = day?.bar ?? { tint: '#3a3c40', rough: 0.6 }, outer: { c: LevelCell; nx: number; nz: number; along: boolean; y: number; h: number }[] = []
    const glow = night ? '#28406e' : day?.glow, power = night ? 0.5 : day?.power ?? 1.2, light = night ? '#5f84d0' : day?.light, strength = night ? 0.35 : day?.strength ?? 3
    for (const s of this.read.storeys) for (const c of s.cells) {
      if (c.kind !== 'window') continue; const along = c.dir % 2 === 0, y = c.pos.y + (w.sill ?? 0), h = w.h - (w.sill ?? 0), sides = [c.dir, c.dir + 2].map((d) => { const [x, z] = DIRS[d % 4]; return { x, z, room: s.at(c.col + x, c.row + z)?.room } }), lit = sides.filter((q) => q.room), out = lit.length < 2
      if (out && day?.space && !this.dressed) this.stills.geometry(spaceView(), boxGeometry(along ? w.w + 0.6 : 0.03, h + 0.6, along ? 0.03 : w.w + 0.6, 0, 1), this.stills.matrix(c.pos.x - (sides[0].room ? sides[0].x : sides[1].x) * 0.32, y + h / 2, c.pos.z - (sides[0].room ? sides[0].z : sides[1].z) * 0.32)); if (k.panels?.window) continue
      if (out && day?.view && !this.dressed) { const q = sides[0].room ? sides[0] : sides[1]; this.stills.geometry(nightView(day.view), boxGeometry(along ? w.w + 0.5 : 0.02, h + 0.5, along ? 0.02 : w.w + 0.5, 0, 1), this.stills.matrix(c.pos.x - q.x * (k.thick / 2 - 0.02), y + h / 2, c.pos.z - q.z * (k.thick / 2 - 0.02))); if (new Rng(`${this.seed}/boards ${c.col},${c.row}`).next() < this.wear * 0.4) this.place('boards', c.pos.x + q.x * (k.thick / 2 + 0.03), y + h / 2, c.pos.z + q.z * (k.thick / 2 + 0.03), Math.atan2(q.x, q.z), { room: q.room?.id, floor: c.floor }) }
      if (out ? !this.dressed && !this.homes.length : !this.homes.length || sides.every((q) => !q.room!.outside)) { // else its outside has the glass, and what one sees through it is there
      this.stills.box({ tint: day?.glass ?? '#cfe6f2', rough: 0.06, opacity: out ? 0.35 : 0.18, ...(out && glow ? { glow, power, opacity: 1 /* solid things alone are seen in floors that mirror */ } : {}) }, along ? w.w : 0.03, h, along ? 0.03 : w.w, c.pos.x, y + h / 2, c.pos.z, { round: 0, cast: false })
      const n = this.bars; for (let i = 1; i < n; i++) { const q = -w.w / 2 + i * w.w / n; this.stills.box(bar, along ? 0.05 : 0.07, h, along ? 0.07 : 0.05, c.pos.x + (along ? q : 0), y + h / 2, c.pos.z + (along ? 0 : q)) } for (const v of h > 1.3 ? [0.42, 0.78] : [0.5]) this.stills.box(bar, along ? w.w : 0.06, 0.045, along ? 0.06 : w.w, c.pos.x, y + h * v, c.pos.z) }
      if (out && light) for (const q of lit) { outer.push({ c, nx: -q.x, nz: -q.z, along, y, h }); this.panes.push({ pos: new Vector3(c.pos.x + q.x * (k.thick / 2 + 0.05), y + h / 2, c.pos.z + q.z * (k.thick / 2 + 0.05)), n: [q.x, 0, q.z], area: w.w * h, color: toColor(light, new Color()).multiplyScalar(strength), floor: c.floor }) }
    }
    const sun = night ? { color: '#8fb0ff', power: 1.6, high: 0.75 } : day?.sun; if (!sun || !outer.length) return
    let best = 0, yaw = 0; for (let q = 0; q < 8; q++) { const a = Math.floor(q / 2) * Math.PI / 2 + (q % 2 ? 0.5 : -0.5), v = outer.reduce((m, o) => m + Math.max(0, o.nx * Math.sin(a) + o.nz * Math.cos(a)), 0); if (v > best + 0.01) { best = v; yaw = a } }
    const e = sun.high ?? 0.62, dir = new Vector3(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e)); this.sun = { dir, color: toColor(sun.color, new Color()).multiplyScalar(sun.power) }
    for (const { c, nx, nz, along, y, h } of outer) if (nx * dir.x + nz * dir.z > 0.12) { const q: SunWindow = { x: c.pos.x, z: c.pos.z, y0: y, y1: y + h, half: w.w / 2, alongX: along, top: w.top, bars: this.bars, thick: k.thick, floor: c.floor }; this.suns.push(q); if (day?.shafts !== 0) this.glow.shaft(q, dir, c.pos.y, toColor(sun.color, new Color()), (day?.shafts ?? 0.5) * (night ? 0.35 : 1)) }
  }
  /** Panes side by side in a window. */
  private get bars() { return Math.max(1, Math.round(this.skin.window.w / 0.55)) }
  private lightUp(roofed: boolean) {
    const { g, style, skin: k } = this, S = surfacesOf(g), R = g.physics.R, bounce = style.mood.bounce ?? 1.6, soft = (s: Surf) => { const c = S.color(s).multiplyScalar(bounce); c.r = Math.min(0.92, c.r); c.g = Math.min(0.92, c.g); c.b = Math.min(0.92, c.b); return c }; this.glowing(); this.enough(); if (this.o.light !== undefined) for (const l of this.lamps) l.power *= this.o.light; for (const l of this.lamps) { const y = this.years[l.room]; l.power *= y?.light ?? 1; if (y?.warm && !l.backup && !l.always) l.color.lerp(HOME, y.warm) }
    if (this.bulk.length) { const e = this.block = new Entity(g, { pos: [0, 0, 0], tag: 'level', name: 'furniture' }); e.body = new Body(g.physics, e, { body: 'static' }, this.bulk.map((t) => (t.shape === 'drum' ? R.ColliderDesc.cylinder(t.h / 2, t.w / 2) : R.ColliderDesc.cuboid(t.w / 2, t.h / 2, t.d / 2)).setTranslation(t.x, t.y + t.h / 2, t.z).setRotation({ x: 0, y: Math.sin(t.yaw / 2), z: 0, w: Math.cos(t.yaw / 2) }))); this.solid.push(e) }
    { const list = this.shell.boxes.filter((b) => b.what === 'eye'); if (list.length) { const e = new Entity(g, { pos: [0, 0, 0], tag: 'level', name: 'ribs and lamps' }); e.body = new Body(g.physics, e, { body: 'static' }, list.map((b) => R.ColliderDesc.cuboid((b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2, (b.z1 - b.z0) / 2).setTranslation((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2))); for (const c of e.body.colliders) c.setCollisionGroups(GROUPS.eye); this.solid.push(e) } }
    this.light = new Lighting({ lattices: this.shell.lattices, cell: k.cell, tall: k.tall, talls: this.rooms.map((r) => this.tallOf(r)), rise: this.shell.rise, y0: this.origin.y, lamps: [...this.lamps] /* those over its doors come later, and light no room */, panes: this.panes, lows: this.lows, posts: this.posts, corners: this.vaults?.corners ?? [], colors: this.rooms.length ? this.rooms.map((r) => { const p = this.shell.paint(r.id), w = p?.wall ?? k.wall; return [soft(p?.floor ?? k.floor), soft(w[w.length - 1].s), soft(p?.ceil ?? k.ceil ?? w[0].s)] }) : [[_c, _c, _c]], outside: this.rooms.map((r) => r.outside || this.yard(r)), years: this.years.some((y) => y) ? this.rooms.map((r) => [this.wearOf(r), this.years[r.id]?.mould ?? this.o.mould ?? 0]) : undefined, blackout: this.lamps.some((l) => l.backup) || (!!this.night && this.wear > 0 && this.panes.length > 0), closed: roofed, land: this.afield, much: this.outdoors ? 1 : clamp(LOOKS[g.render.lookName]?.shade?.[2] ?? 1, 0.1, 1), lift: style.mood.lift ?? 0.22, fill: toColor(style.mood.fill, new Color()).multiplyScalar(style.mood.fillPower * (this.night ? 0.25 : 1)), sun: this.sun, suns: this.suns }, g.render.quality)
    for (const d of this.doors) { const c = this.under(d.pos, undefined); if (c && !c.bed && !d.isOpen) this.light.door(c, 0) }
  }
  /** Lamps too weak for the size of their room burn stronger. */
  private enough() { for (const r of this.rooms) { if (r.outside) continue; const [w, d] = r.size, L = this.lamps.filter((l) => l.room === r.id && l.on && !l.backup && !l.always); if (!L.length) continue; const has = L.reduce((n, l) => n + l.power * 14 * (l.down ? 6.3 : 12.6) * (l.color.r * 0.3 + l.color.g * 0.55 + l.color.b * 0.15), 0) / (2 * w * d + 2 * (w + d) * Math.min(5, this.tallOf(r))), want = (this.style.mood.least ?? 2) * (DARK.has(r.theme) ? 0.6 : 1); if (has < want) for (const l of L) l.power *= Math.min(1.9, want / has) } }
  /** Lava and acid light the room they are in. */
  private glowing() { const P = this.skin.pool, hot = P.kind === 'lava'; if (!hot && P.kind !== 'acid') return; for (const r of this.shell.pools) { const nx = Math.max(1, Math.round((r.x1 - r.x0) / 3.6)), nz = Math.max(1, Math.round((r.z1 - r.z0) / 3.6)), room = this.rooms[r.room], y = room.cells[0].pos.y; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.lamps.push(new LevelLamp(new Vector3(r.x0 + (i + 0.5) * (r.x1 - r.x0) / nx, y + 0.45, r.z0 + (j + 0.5) * (r.z1 - r.z0) / nz), new Color(hot ? '#ff6a24' : '#9cff3a'), hot ? 2.6 : 1.2, 11, 0.9, hot ? 0.12 : 0, false, room.floor)) } }
  /** Runs what the legend says about a letter. */
  private spawn(c: LevelCell, l: any) {
    const { g } = this, at = c.pos.clone(), where = `legend ${c.ch}`; if (l === null || l === true || l === 'mark') return
    if (l === 'hatch' || l === 'ladder') { if (l === 'ladder' && !this.o.under) fail(`g.level: ${where} is a ladder, and nothing is above it.`, "It leads up to a hatch in another level: const house = g.level(HOUSE, { legend: { H: 'hatch' } }); g.level(CELLAR, { under: house, legend: { L: 'ladder' } })."); this.climbs.push(climb(this, c, l === 'hatch')); return }
    guard(where, () => {
      if (typeof l === 'function') { l(at, c); return }
      const o = typeof l === 'string' ? { model: l } : l; if (o.model === 'carriage' && this.tracks) return; if (typeof o !== 'object') fail(`g.level: ${where} is ${JSON.stringify(l)}.`, "Give a function (at) => …, a model's name, 'mark', or { model: 'barrel', hp: 5 }.")
      if (o.door !== undefined) return; const { model, ...rest } = o; if (typeof model !== 'string') fail(`g.level: ${where} names no model.`, `Example: { ${c.ch}: { model: 'barrel', tag: 'loot' } } or { ${c.ch}: (at) => g.prop('barrel', { pos: at }) }.`)
      if (model in FURNITURE) { const f = this.furniture(model); check(rest, 'PropOptions', where); const e = g.add(f.root.clone(true), { pos: at, body: 'static', shape: 'box', ...rest }); e.name ||= model; return }
      const type = g.assets.need('model', model, `g.level ${where}`).type; if (type === 'character' || type === 'creature') g.character(model, { pos: at, ...rest }); else g.prop(model, { pos: at, ...rest })
    })
  }

  // ---- light and air ----
  /** Makes this the place whose light falls on everything. */
  private rule() { const { g } = this, { gpu } = g.render; lit = this; gpu.common ??= new Common(gpu, g.scene, LV, { LEVEL: 1 }); this.light.use(this.reflections) }
  private mood() {
    const { g, style } = this, sky = (g as any).sky; this.rule()
    // Where there is nothing but the level, the sky is a room for as long as it stands: that keeps rain and clouds out. A land keeps its sky.
    if (!this.outdoors && !this.land) guard('level sky', () => { const end = sky?.room?.(style.mood.air); if (end) this.ends.push(end) })
    if (style.ambience && (this.outdoors || !this.land) /* birds go on singing round a castle */ && placeReady(g, style.ambience)) guard('level ambience', () => g.ambience(style.ambience!))
  }
  /** Takes a picture of the largest room for shiny things to reflect, as soon as its shaders are there. */
  private reflect() {
    const { g } = this, r = g.render, room = [...this.rooms].sort((a, b) => b.cells.length - a.cells.length)[0]; if (!room || this.outdoors) return
    const at = new Vector3(room.center.x, room.center.y + 1.7, room.center.z), me = r.eyes.own[0], q = this.gaze(me); this.air(me, q); this.home = true; this.aged(q); this.reflections = Math.max(0.05, this.light.glow(at.x, at.y, at.z) * 1.5); LV.more.value.z = this.reflections
    const photo = () => {
      if (this.gone) return; const cut = LV.cut.value.x, away = (g.entities as any[]).filter((e) => e.mover && e._ob.visible).map((e) => e._ob); LV.cut.value.x = 0; for (const o of away) o.visible = false; const sun = GLOBALS.gSunColor.value, was = sun.clone(); sun.set(0, 0, 0); const back = this.stills.all()
      const old = this.env, map = PICTURES.envMap.value, G = GLOBALS.gEnv.value, steps = G.y; this.env = r.mirrorFrom(at, undefined, photo) /* and it hangs there now */; this.env.again = photo /* on another graphics card */; this.steps = G.y; old?.dispose()
      if (!this.home) { PICTURES.envMap.value = map; G.y = steps } else if (map !== old) this.outer = [map, steps]; LV.cut.value.x = cut; sun.copy(was) /* the land outside is shown next */; for (const o of away) o.visible = true; back()
    }
    r.soon(null, photo)
  }
  /** The air of the room an eye is in; from room to room it changes within a second. */
  private air(e: Eye, q: Gaze, dt = 0) { const M = this.style.mood, G = GLOBALS, { above } = q, r = this.roomAt(e.from), own = r && this.shell.paint(r.id)?.air, k = q.haze < 0 ? 1 : 1 - Math.exp(-dt * 3), c = _c; if (r || q.haze < 0) { q.color.lerp(toColor(own?.[0] ?? M.air, _c), k); q.haze += ((own?.[1] ?? M.haze) * (this.young(r) ? 0.4 : 1) - q.haze) * k } c.copy(q.color); const far = LV.lean.value.w; if (far && !above) { const b = Math.max(0.004, c.r * 0.3 + c.g * 0.55 + c.b * 0.15) * 0.8, s = q.tone; c.lerp(_shade.setRGB(s.r * b, s.g * b, s.b * b), far) } /* depth, not a veil */ setColor(G.gFogColor, c); setColor(G.gFogSun, c); G.gFog.value.set(above ? 0 : q.haze * (1 - far * 0.35), 0.0001, this.origin.y, 2); G.gFogMix.value.x = 0.9 }
  /** How dark it is outside, 0 to 1: lamps under the open sky burn at night. */
  private get dark() { return this.outdoors ? darkness(this.g) : 1 }
  /** Does an eye look in from above at somebody it follows who is under this roof? Then ceilings and roof make way, for that eye alone. Whoever is followed closely stays below them, whatever others do, and so does what one sees in a mirror. */
  private opens({ from: eye, rig: own, led }: Eye, roof: number): boolean {
    const { g } = this, rig = own ?? led; if (eye.y <= roof) return false; if (!this.outdoors && !this.land) return true; if (!rig || !own && !rig.target) return false; const free = rig.inShot || !/^(top|iso|side|group)$/.test(rig.mode); if (!rig.inShot && /^(third|first|chase)$/.test(rig.mode)) return false
    const all = g.render.eyes.own.length < 2, who = [...(own ? g.players.filter((p) => p.local && (all || p.camera === rig)).map((p) => p.entity) : []), ...[rig.target].flat()]
    return who.some((e) => { const at = (e as Entity | undefined)?.pos, r = at && this.roomAt(at); return !!r && !r.outside && !(free && eye.y - at.y < 0.55 * Math.hypot(eye.x - at.x, eye.z - at.z)) /* from the side one sees the house */ })
  }
  /** What lies in ~ does to people: lava and acid burn, pits swallow. */
  private wade(dt: number) {
    const P = this.skin.pool, burn = P.kind === 'lava' || P.kind === 'acid' ? 1 : 0; this.wadeT -= dt; if (!this.shell.pools.length) return
    for (const e of this.g.entities as any[]) if (e.parent) continue /* who is carried has no place of their own */; else if (e.alive && e.mover && this.under(e.pos)?.kind === 'pool') { const y = e.pos.y - this.under(e.pos)!.pos.y; if (P.kind === 'pit') { if (y < -3.5) { this.g.emit('fall', e); if (e.is('player')) { e.hurt(e.maxHp > 0 ? Math.ceil(e.maxHp / 4) : 1, { kind: 'fall', force: true }); if (e.alive) { const s = this.solidAt.get(e); if (s) { e.pos.copy(s); e.vel.set(0, 0, 0); e._snap() } } } else e.die?.({ amount: e.hp, kind: 'fall' }) } } else if (burn && y < -0.05 && this.wadeT <= 0) { e.hurt(Math.max(1, Math.round((e.maxHp || 10) / 10)), { kind: P.kind, force: true }); (this.g as any).fx?.('smoke', e.pos, { amount: 0.5 }) } } else if (P.kind === 'pit' && e.alive && e.mover?.grounded && e.is('player')) { const c = this.under(e.pos); if (c?.kind === 'floor') { const s = this.solidAt.get(e); s ? s.copy(c.pos) : this.solidAt.set(e, c.pos.clone()) } }
    if (this.wadeT <= 0) this.wadeT = 0.5
  }
  private wadeT = 0; private solidAt = new WeakMap<object, Vector3>()
  /** Are there sun and rain outside its door? */ private get land() { return this.afield || !!landOf(this.g) }
  /** Does any eye look in from above the ceiling? And do they differ in that? What is worked out for a picture holds for all of them, what is shown only for one. */
  private above = false; private mixed = false
  /** @internal The eyes that have their light from here: no other place is nearer to them. */ readonly mine: Eye[] = []
  /** @internal Just before the picture of an eye, where several look: its own roofs, its own light and air. */
  viewed(e: Eye) {
    const q = this.gaze(e), lit = this.mine.includes(e); if (this.mixed) { this.stills.open(q.above); this.front?.bare(q.above) } this.front?.viewed(lit); if (lit) q.air?.give(this.g.render)
  }
  /** @internal After the pictures all is as the sky wants it again. */ rested() { this.rest?.give(this.g.render); lit = this }
  /** A doorstep behind every door that leads outside where there is nothing: nobody steps through a door into the void. Once the scene is built, because land may come after the level. */
  private doorsteps() {
    const { g } = this, P = g.physics, R = P.R, t = this.skin.thick / 2, deep = 1.7; if (this.style.town) return
    if (!this.dressed && !this.outdoors && !this.afield && this.o.outside === undefined && grounded(g, this.origin, this.size.w, this.size.d) > 1) warn('g.level: the ground round it came after it, so from outside it has only bare walls.', 'Call g.world() or g.plane() first, then g.level(). If nobody ever sees it from outside, say so: { outside: false }.')
    for (const s of this.read.storeys) for (const c of s.cells) if (c.kind === 'door' || c.kind === 'arch') for (const [dx, dz] of [DIRS[c.dir], DIRS[(c.dir + 2) % 4]]) {
      const n = s.at(c.col + dx, c.row + dz); if (n && n.kind !== 'void') continue; const w = this.shell.opening(c)!.w / 2 + 0.3, y = c.pos.y, x = c.pos.x + dx * (t + deep / 2), z = c.pos.z + dz * (t + deep / 2); if (P.ray([x, y + 0.6, z], { x: 0, y: -1, z: 0 }, { max: 4 })) continue
      const hx = dx ? deep / 2 + t : w, hz = dz ? deep / 2 + t : w, add = (cx: number, cy: number, cz: number, ax: number, ay: number, az: number) => { const k = P.addWorld(R.ColliderDesc.cuboid(ax, ay, az).setTranslation(cx, cy, cz)); this.ends.push(() => { P.world.removeCollider(k, false); P.dirty = true }); return k }, wall = (cx: number, cz: number, ax: number, az: number) => { const k = add(cx, y + 2, cz, ax, 2.2, az); k.setCollisionGroups(GROUPS.fence); k.setFriction(0) }
      add(x, y - 0.2, z, hx, 0.2, hz); wall(x + dx * (deep / 2 + 0.1), z + dz * (deep / 2 + 0.1), dx ? 0.1 : w, dz ? 0.1 : w); for (const k of [-1, 1]) wall(x + dz * k * (w + 0.1), z + dx * k * (w + 0.1), dx ? hx : 0.1, dz ? hz : 0.1)
      const m = new Mesh(new BoxGeometry(dx ? deep : w * 2, 0.36, dz ? deep : w * 2), g.mat({ color: '#4a443c', rough: 0.95 })); m.position.set(x, y - 0.185, z); m.receiveShadow = true; g.scene.add(m); this.ends.push(() => m.removeFromParent())
    }
  }
  /** Where a player starts, the lamp works. */
  private welcome() { for (const p of this.g.players) { const at = (p.entity as any)?.pos, r = at && this.roomAt(at), l = r && this.lamps.find((l) => l.room === r.id && l.on && !l.backup); if (l && l.flicker >= 0.9) l.flicker = 0 } }
  /** Light where no lamp reaches: the look says which way it leans, a room with cold air of its own leans that way. */
  private shaded(e: Eye, q: Gaze, dt: number) {
    const [color, far, much] = LOOKS[this.g.render.lookName]?.shade ?? ['#ffffff', 0, 1], r = this.roomAt(e.from), p = r && this.shell.paint(r.id), S = LV.lean.value, { tone } = q, want = toColor(p?.shade ?? this.style.mood.shade ?? color, _shade)
    if (!p?.shade && p?.air && far) { const a = toColor(p.air[0], _c), m = Math.max(a.r, a.g, a.b, 1e-5); if (a.b >= a.r) want.lerp(a.multiplyScalar(0.7 / m), 0.55) }
    want.multiplyScalar(1 / Math.max(1e-4, want.r * 0.3 + want.g * 0.55 + want.b * 0.15)); if (tone.r < 0) tone.copy(want); else tone.lerp(want, 1 - Math.exp(-dt * 3)); S.set(tone.r, tone.g, tone.b, this.outdoors ? 0 : far); return this.outdoors ? 1 : much
  }
  /** Tells the shaders how old the place is, and how much of its power is on: what shines in it goes out with the lamps. */
  private aged(q: Gaze) { const on = this.power * Math.min(1, this.o.light ?? 1); toColor(this.style.mood.night ?? '#9aacc4', LV.night.value).multiplyScalar(NIGHT[0] + (NIGHT[1] - NIGHT[0]) * Math.max(0, 1 - on)); const N = LV.night.value, k = LV.lean.value.w * on, b = N.r * 0.3 + N.g * 0.55 + N.b * 0.15; if (k > 0) N.lerp(_shade.setRGB(q.tone.r * b, q.tone.g * b, q.tone.b * b), k); LV.years.value = this.light?.yearRow ?? 0; LV.nth.value = q.cut?.nth ?? 0; LV.wear.value.set(this.wear, this.o.mould ?? 0, this.power * Math.min(1, this.o.light ?? 1), this.tracks ? this.skin.pool.depth : 0) }
  private born = 0
  /** @internal */ tick(dt: number) { if (this.freed.length) { this.light?.clear(this.freed); this.freed = [] } if (this.born < 3 && ++this.born === 3) { this.doorsteps(); this.welcome() } this.wade(dt); this.flows?.tick(); this.fetch(); for (const h of this.holds) h.tick(); const m = this.g.camera?.mode, open = this.g.net?.session?.on ? !this.g.players.some((p) => p.input.view) /* the same roof for everybody */ : m === 'top' || m === 'iso' || m === 'group' || m === 'side'; for (const e of [this.roof, this.arch, this.front?.lid]) if (e?.body) for (const c of e.body.colliders) if (c.isEnabled() === open) { c.setEnabled(!open); this.g.physics.dirty = true } }
  /** Metres from a place to the nearest part of it, 0 inside. */
  distanceTo(p: Vector3) { const o = this.origin, s = this.size; return Math.hypot(Math.max(0, Math.abs(p.x - o.x) - s.w / 2 - this.cell), Math.max(0, Math.abs(p.z - o.z) - s.d / 2 - this.cell), Math.max(0, p.y - o.y - s.h, o.y - 1 - p.y) * 0.5) }
  /** @internal What is seen of it by all who look, and the light and the air of the place for the eyes that have them from here. */
  frame(dt = 0) {
    this.flows?.frame(); const { g, land, mine } = this, r = g.render, { list } = r.eyes, roof = this.origin.y + this.size.h - 0.1; let all = true; this.above = false; for (const e of list) { const q = this.gaze(e); q.above = this.opens(e, roof); if (q.above) this.above = true; else all = false }
    const every = this.above && all, seen = this.above ? null : this.views(list), dark = this.dark; this.mixed = this.above && !all; if (this.front) { this.front.frame(list, every, mine.length > 0, dt); const on = this.outdoors || !seen || seen.includes(1); this.stills.root.visible = on; this.glow.show(on) }
    this.stills.frame(list, every, seen, this.changed || r.jumped); this.changed = false; this.veil(); (this.glass ??= new Glass(this)).frame(); if (this.outdoors) for (const m of this.stills.lit) m.emissiveIntensity = m.userData.glow * (0.2 + 0.9 * dark); this.glow.shine.value = dark * this.power; if (!mine.length) return this.leave(); if (lit !== this) this.rule()
    this.light.lampData(this.power, GLOBALS.gTime.value); this.glow.follow(); this.light.night = dark; if (this.outdoors) LV.more.value.w = dark; else if (land) LV.more.value.w = -2
    const B = LV.body.value, most = { low: 2, medium: 4, high: 8, ultra: 8 }[r.quality.name] ?? 4, near: { e: any; d: number }[] = []; for (const e of g.entities as any[]) if (e.alive && e.mover && e.visible) { const d = r.eyes.near(e.drawnAt); if (d < 30) near.push({ e, d }) } near.sort((a, b) => a.d - b.d); const n = Math.min(most, near.length)
    for (let i = 0; i < n; i++) { const e = near[i].e, p = e.drawnAt; B[i].set(p.x, p.y, p.z, e.radius) } LV.more.value.y = n; LV.much.value.x = 1
    if (list.length < 2) { const [e] = mine; if (this.within(e, roof)) this.reign(e, dt); else this.leave(); return this.tell(e, roof, dt) }
    this.leave(); (this.rest ??= new Air()).take(r); for (const e of mine) { const inside = this.within(e, roof); if (inside) this.reign(e, dt); this.tell(e, roof, dt); (this.gaze(e).air ??= new Air()).take(r); if (inside) this.rest.give(r) } this.home = false
  }
  /** Is an eye in one of its rooms, or is there nothing else? */
  private within({ from }: Eye, roof: number): boolean { if (this.outdoors || !this.land) return !this.outdoors; const r = from.y <= roof ? this.roomAt(from) : undefined; return !!r && !this.yard(r) }
  /** What an eye sees of its light: cut walls, colours of the dark, age. */
  private tell(e: Eye, roof: number, dt: number) {
    const q = this.gaze(e), { gpu } = this.g.render, asks = gpu.common!.asks; this.slice(e, q, roof, dt); LV.much.value.y = this.light.strength(this.power) * this.shaded(e, q, dt); this.aged(q)
    if (LV.cut.value.x > 0.5 || LV.holes.value[2].w > 0) asks.LV_CUT = true; if (LV.sun.value.w > 0.5) asks.LV_SUN = true; if (LV.wear.value.x + LV.wear.value.y + LV.years.value > 0) asks.LV_AGE = true; if (LV.years.value > 0) asks.LV_YEARS = true
  }
  private home = false; private outer?: [map: typeof PICTURES.envMap.value, steps: number]; /** How all is between the pictures, as the sky wants it: that only writes down what changes. */ private rest?: Air
  /** An eye is in one of its rooms, or there is nothing else: air, dust and what shiny things mirror are those of the place. */
  private reign(e: Eye, dt: number) {
    const r = this.g.render, P = r.pipeline, at = this.tracks || this.years.length ? this.roomAt(e.from) : undefined; this.home = true; this.air(e, this.gaze(e), dt); P.dust = P.air.dust = (this.dusty(at) ? 0.007 + 0.007 * (at ? this.wearOf(at) : this.wear) : 0.002) * (at?.way && !at.narrow ? 0.5 : 1) /* along a whole station one would see nothing */; P.dim = Math.min(1, this.power); r.ambient = 1
    if (this.land) P.room = 1 /* the sun goes on shining outside the door: under a roof no surface asks for it */; else { r.sunPower = 0; r.hemi.intensity = 0 }
    if (this.env && PICTURES.envMap.value !== this.env) { this.outer = [PICTURES.envMap.value, GLOBALS.gEnv.value.y]; PICTURES.envMap.value = this.env; GLOBALS.gEnv.value.y = this.steps }
  }
  /** Outside its walls, and when it has gone, the picture belongs to the sky again. */
  private leave() {
    if (!this.home) return; this.home = false; const P = this.g.render.pipeline, G = GLOBALS; P.air.dust = DUST; P.dim = 1; G.gFog.value.set(0, 0.008, 0, 0); G.gFogMix.value.x = 1
    if (this.outer && PICTURES.envMap.value === this.env) { PICTURES.envMap.value = this.outer[0]; G.gEnv.value.y = this.outer[1] } (this.g as any).sky?.again?.()
  }
  private readonly cuts: Cutaway[] = []; private readonly cutFor: Eye[] = []
  /** Cuts walls low where an eye looks in from above. */
  private slice(e: Eye, q: Gaze, roof: number, dt: number) {
    const { g } = this, { three, from } = e, rig = e.rig ?? e.led, m = three.matrixWorld.elements, on = (this.land ? q.above : from.y > roof) && (!this.style.town || q.above) && !/^(third|first|chase)$/.test(rig?.mode ?? '') && this.o.cut !== false; if (on) q.cut ??= this.section(e); if (!q.cut) { LV.cut.value.x = 0; return }
    const x = -m[8], z = -m[10], own = g.render.eyes.own.length < 2, T = rig?.target, who = e.rig ? g.players.filter((p) => p.local && p.entity?.pos && (own || p.camera === rig)).map((p) => p.entity!.drawnAt) : []
    q.cut.frame(dt, on, Math.hypot(x, z) > 0.02 ? Math.atan2(x, z) : rig?.yaw ?? 0, Math.asin(clamp(m[9], -1, 1)), who.length ? who : T instanceof Entity ? [T.drawnAt] : [], g.render.jumped)
  }
  /** What is cut through shows a dark, even face. Whoever does not look any more leaves theirs to the next. */
  private section(e: Eye) {
    const { cuts, cutFor } = this, { list } = this.g.render.eyes; let i = cutFor.findIndex((x) => !list.includes(x)); if (i < 0) i = cuts.length; else this.gaze(cutFor[i]).cut = undefined; cutFor[i] = e
    if (!cuts[i]) { const C = cuts[i] = new Cutaway(this, i); C.fill.copy(toColor(this.style.mood.air, _c)); this.stills.bare(); this.front?.stills.bare() } return cuts[i]
  }
  /** @internal Takes away what else belongs to it: doorsteps, keys, traffic. */ readonly ends: (() => void)[] = []
  /** Takes the whole place out of the world. */
  remove() { if (this.gone) return; this.gone = true; for (const f of this.ends) f(); for (const h of this.holds) h.end(); for (const t of this.things) t.end(); for (const m of this.fog) m.remove(0); for (const e of this.solid) e.remove(); for (const d of this.doors) d.remove(); for (const e of this.parked) e.remove(); for (const e of this.veiled) if (e.alive) e.model.visible = true; this.dispose() }
  /** @internal */ gone = false
  private glass?: Glass
  /** @internal Metres that panels, rails and skirting stand out from a wall at a place on it, between two heights in the world; rock bulges. front: the way that wall looks. */
  stands(p: Vector3, front: Vector3, low: number, high: number): number {
    const c = [0.3, 0.5, 0.8].map((k) => this.under(p.clone().addScaledVector(front, k * this.cell))).find((c) => c?.room), id = c?.room?.id; if (!c || id === undefined) return 0; const k = this.skin, paint = this.shell.paint(id), H = paint?.tall ?? k.tall, y = this.origin.y + c.floor * this.shell.rise, a = low - y, b = high - y; let out = 0, from = 0
    for (const q of paint?.wall ?? k.wall) { const to = q.to ?? H; if (from < b && to > a) out = Math.max(out, q.out ?? 0); from = to }
    for (const m of paint?.moldings ?? k.moldings) { const l = m.pts.map(([d, h]) => [d, h < 0 || Object.is(h, -0) ? H + h : h]); l.forEach(([d, h], i) => { const [, g] = l[i + 1] ?? [d, h]; if (Math.min(h, g) < b && Math.max(h, g) > a) out = Math.max(out, d, l[i + 1]?.[0] ?? 0) }) }
    const R = this.rock[c.floor]; if (R) for (const h of [a, (a + b) / 2, b]) out = Math.max(out, R.out(p.x, y + h, p.z, front.x, front.z)); return out
  }
  /** @internal */ dispose() { this.leave(); this.glass?.dispose(); this.front?.dispose(); if (lit === this) { const { gpu } = this.g.render; lit = undefined; LV.cut.value.x = 0; gpu.common?.dispose(); gpu.common = undefined } this.stills.dispose(); this.signs?.dispose(); this.glow.dispose(); this.light?.dispose(); if (this.env) { if (PICTURES.envMap.value === this.env) PICTURES.envMap.value = null; this.env.dispose() } }
}
const _v = new Vector3(), _p = new Vector3(), _c = new Color(), _shade = new Color()
