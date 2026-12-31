// Whole places from one call: dungeons with a way through them, cities, houses and villages on any ground.
import { BufferGeometry, Float32BufferAttribute, Mesh, Object3D, Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { fail, guard, pickNamed } from '../../core/errors'
import { clamp, Rng, toVec, type Place } from '../../core/math'
import type { Piece } from '../../physics/physics'
import { finishSculpt, Maker } from '../../render/sculpt'
import { boxGeometry, solidAs } from '../props'
import { keyColor } from './doors'
import { foundOf, landOf } from './land'
import { darkness, surfacesOf } from './surface'
import { Level, type LevelMapOptions, type LevelHoldOptions } from './level'
import { turned, type LevelRoom } from './map'
import { boundsOf } from './pieces'
import { Drawn } from './pool'
import { cityPlan, dungeonPlan, housePlan, STREET } from './plans'
import { STYLES, type LevelStyle } from './styles'
import type { Town } from './town'
import { trafficOf, type Crossing, type Traffic } from '../../kit/traffic'
import { figuresOf } from '../../kit/traffic/crowd'

export interface DungeonOptions {
  /** What kind of place: 'dungeon', 'crypt', 'cave', 'castle', 'temple', 'sewer', 'mine', 'scifi', 'lab', 'toy' … Default 'dungeon'. */
  style?: LevelStyle
  /** How many rooms. Default 9. */
  rooms?: number
  /** Same seed, same place. Default the scene's seed. */
  seed?: number | string
  /** Most columns and rows it may cover. Default [48, 48]. */
  size?: [number, number]
  /** 0: only one way everywhere, 1: a second door wherever rooms touch. Default 0.35. */
  loops?: number
  /** Hidden rooms behind walls that give way. Default 1. */
  secrets?: number
  /** Locked doors on the way to the end, each with its key hidden before it. Default 1. */
  keys?: number
  /** Runs at places where enemies could stand, with how deep they are (0 to 1) and the room. */
  enemy?: (at: Vector3, depth: number, room: LevelRoom) => void
  /** Rooms with enemies shut behind the player until all of them are beaten. true, or what happens then: { clear: (room) => … }. Default false. */
  hold?: boolean | LevelHoldOptions
  /** Runs at every reward: dead ends and hidden rooms. value grows from 1 with the depth. */
  treasure?: (at: Vector3, value: number, room: LevelRoom) => void
  /** Puts your own key into the world. Call level.unlock(name) when it is found. Without this, shining keys lie there and work by themselves. */
  key?: (at: Vector3, name: string, room: LevelRoom) => void
  /** Runs at the last room: stairs, a boss, a portal. */
  exit?: (at: Vector3, room: LevelRoom) => void
  /** Anything g.level() takes: light, dress, night, cell, tall, at, floor … */
  level?: LevelMapOptions
}
/** A generated place: a level that knows its way. */
export interface Dungeon extends Level {
  start: Vector3; end: Vector3; /** Rooms in the order one gets to them. */ order: LevelRoom[]; keys: { name: string; at: Vector3 }[]; treasures: Vector3[]; secrets: Vector3[]; /** Places for enemies. */ spots: { at: Vector3; depth: number; room: LevelRoom }[]; /** The map as text, to read or to keep. */ map: string[]
}
/** A key that hovers and turns; whoever steers a character picks it up by touching it. */
export function placeKey(g: Game, level: Level, name: string, at: Vector3): Entity {
  const c = keyColor(name), m = new Maker(1); m.paint(c, 'metal'); m.ring(0.15, 0.035).turn(Math.PI / 2, 0, 0).at(0, 0.32, 0); m.box(0.05, 0.46, 0.05, 0.012).at(0, -0.02, 0); m.box(0.14, 0.05, 0.045, 0.01).at(0.08, -0.2, 0); m.box(0.1, 0.05, 0.045, 0.01).at(0.06, -0.1, 0); m.paint('#fff6d8', 'gloss'); m.ball(0.045).at(0, 0.32, 0)
  const e = g.add(finishSculpt(m, {}, 8), { pos: [at.x, at.y + 1, at.z], tag: ['key'], name: `${name} key` }), y = e.pos.y; e.data.key = name; const shine: any = g.light?.({ pos: [at.x, y + 0.3, at.z], color: c, power: 0.9, range: 4 }); if (shine) e.on('remove', () => shine.remove())
  e.update = () => { e.yaw = g.time * 2; e.pos.y = y + Math.sin(g.time * 2.4) * 0.09; for (const p of g.players) { const h = p.entity as any; if (h?.alive && Math.hypot(h.pos.x - e.pos.x, h.pos.z - e.pos.z) < (h.radius ?? 0.4) + 0.7 && Math.abs(h.pos.y - at.y) < 2) { (g as any).sfx?.('powerup', { at: e }); (g as any).fx?.('sparkle', e.pos, { color: c }); level.unlock(name); g.emit?.('key', name, h); e.remove(); return } } }
  level.ends.push(() => e.remove()); return e
}
export function makeDungeon(g: Game, make: (map: string[], o: LevelMapOptions) => Level, o: DungeonOptions): Dungeon {
  const name = o.style ?? 'dungeon', style = pickNamed(STYLES, name, 'style', 'g.dungeon'), seed = o.seed ?? g.seed, cell = o.level?.cell ?? style.skin.cell, thick = style.skin.thick, rng = new Rng(`${seed}/plan`), n = clamp(Math.round(o.rooms ?? 9), 1, 60); if (style.town) fail(`g.dungeon: '${name}' lies under the open sky.`, "Use g.city() or g.village(), or a style with a roof such as 'dungeon', 'castle' or 'scifi'.")
  const most = o.size ?? [48, 48]; if (Math.min(...most) < 8) fail(`g.dungeon: size is [${most}] cells.`, 'Give at least [12, 12].'); const p = dungeonPlan(rng, { rooms: n, min: Math.max(2, Math.round((6.5 + thick) / cell)), max: Math.max(3, Math.round((14 + thick) / cell)), cols: most[0], rows: most[1], loops: o.loops ?? 0.35, secrets: o.secrets ?? 1, keys: o.keys ?? 1 })
  // Rooms get what suits them: rewards in dead ends, something grand at the end.
  const has = (l: string[]) => l.find((t) => t in style.rooms), grand = has(['throne', 'ritual', 'shrine', 'core', 'bridge', 'hall', 'toytreasure', 'chapel', 'cavern', 'dig']), rich = has(['treasure', 'toytreasure', 'armory', 'store', 'minestore', 'toystore', 'cargo', 'urns']), rows = p.rows.map((r) => [...r]), themes: Record<string, string> = {}, mark = (x: number, y: number, c: string) => { rows[y - p.y0][x - p.x0] = c }, mid = (r: { x: number; y: number; w: number; h: number }) => [r.x + (r.w >> 1), r.y + (r.h >> 1)]
  const legend: Record<string, any> = { S: 'mark', E: 'mark', T: 'mark', K: 'mark', ...Object.fromEntries(Object.entries(p.locks).map(([l, key]) => [l, { door: key }])) }
  p.rooms.forEach((r, i) => { const [x, y] = mid(r), t = r.kind === 'end' ? grand : r.kind === 'treasure' || r.kind === 'secret' ? rich : undefined; if (t) { const c = String.fromCharCode(0xe000 + i); themes[c] = t; mark(r.x, r.y, c) } if (r.kind === 'start') mark(x, y, 'S'); else if (r.kind === 'end') mark(x, y, 'E'); else if (r.kind === 'treasure' || r.kind === 'secret') mark(x, y, 'T'); if (r.key) mark(r.kind === 'start' ? r.x : x, y, 'K') })
  const map = rows.map((r) => r.join('')), l = make(map, { seed, ...o.level, style: name, legend, rooms: themes }) as Dungeon, at = (r: { x: number; y: number; w: number; h: number }) => { const [x, y] = mid(r); return l.at(x - p.x0, y - p.y0) }, room = (r: { x: number; y: number }) => l.under(l.at(r.x - p.x0, r.y - p.y0))!.room!
  const deep = Math.max(1, ...p.rooms.map((r) => r.depth)), by = [...p.rooms].sort((a, b) => a.zone - b.zone || a.depth - b.depth); l.map = p.rows; l.start = at(p.rooms[0]); l.end = at(p.rooms.find((r) => r.kind === 'end') ?? p.rooms[0]); l.order = by.map(room); l.treasures = p.rooms.filter((r) => r.kind === 'treasure' || r.kind === 'secret').map(at); l.secrets = p.rooms.filter((r) => r.kind === 'secret').map(at)
  l.keys = p.rooms.filter((r) => r.key).map((r) => ({ name: r.key!, at: r.kind === 'start' ? l.at(r.x - p.x0, mid(r)[1] - p.y0) : at(r) })); l.spots = []
  for (const r of p.rooms) if (r.kind !== 'start' && r.kind !== 'secret') { const q = room(r), d = r.depth / deep, k = Math.max(1, Math.round(q.cells.length * cell * cell / 55 * (0.6 + d * 0.8))); for (let i = 0; i < k; i++) l.spots.push({ at: l.random({ room: q }), depth: d, room: q }) }
  p.rooms.forEach((r) => { if (r.kind === 'treasure' || r.kind === 'secret') { if (o.treasure) guard('g.dungeon treasure', () => o.treasure!(at(r), Math.max(1, Math.round(1 + r.depth / deep * 3 + (r.kind === 'secret' ? 1 : 0))), room(r))) } }); for (const k of l.keys) o.key ? guard('g.dungeon key', () => o.key!(k.at, k.name, l.roomAt(k.at)!)) : placeKey(g, l, k.name, k.at)
  if (o.enemy) for (const s of l.spots) guard('g.dungeon enemy', () => o.enemy!(s.at, s.depth, s.room)); if (o.exit) guard('g.dungeon exit', () => o.exit!(l.end, room(p.rooms.find((r) => r.kind === 'end') ?? p.rooms[0])))
  if (o.hold) for (const r of p.rooms) if (r.kind !== 'start' && r.kind !== 'secret') l.hold(room(r), o.hold === true ? {} : o.hold); return l
}

export interface CityOptions {
  /** Blocks across and down. Default [3, 3]. */
  blocks?: [number, number]
  /** Same seed, same city. Default the scene's seed. */
  seed?: number | string
  /** How many cars drive through the streets. Default: as many as they take, up to 90. Parked cars come by themselves. */
  cars?: number
  /** How many people walk there. Default: as many as fit, up to 220; none where cars is 0. */
  people?: number
  /** Who they are: names of painted people, or of bodies of your own: ['baker', 'granny']. Default: people of the library in many colours. */
  folk?: string[]
  /** Whoever is on foot may take any car by its door. Default false. */
  take?: boolean
  /** Share of blocks that are parks, 0 to 1. Default 0.18. */
  parks?: number
  /** Shops one can walk into. Default 1. */
  shops?: number
  /** Metres a block is long, from and to. Default [21, 33]. */
  block?: [number, number]
  /** Anything g.level() takes: at, around, cars (parked), traffic, seed … */
  level?: LevelMapOptions
}
/** A place and the way one looks from there. */
export class Start extends Vector3 { constructor(x: number, y: number, z: number, /** For rot. */ readonly yaw: number) { super(x, y, z) } }
export interface City extends Level {
  /** A good place for a hero to begin: on the pavement at a crossing, nothing in the way, and something to see: g.character('casual_f_3', { control: true, pos: city.start, rot: city.start.yaw }). */ readonly start: Start
  /** Where streets meet, with their lights: { at, r, light(from) }. */ readonly crossings: readonly Crossing[]
  /** Middle of every stretch of street, on the road. */ streets: Vector3[]; /** Every street as a line in its middle, from end to end. g.roads knows the way along them. */ lines: [Vector3, Vector3][]; 
  /** Middle of every park; there is one at least, unless parks is 0. */ parks: Vector3[]; /** Its cars, people and lights: what g.traffic() gives. */ readonly traffic: Traffic }
export function makeCity(g: Game, make: (map: string[], o: LevelMapOptions) => Level, o: CityOptions): City {
  const seed = o.seed ?? g.seed, cell = o.level?.cell ?? STYLES.city.skin.cell, [cols, rows] = o.blocks ?? [3, 3], b = o.block ?? [21, 33]; if (!(cols >= 1 && rows >= 1 && cols * rows <= 100)) fail(`g.city: blocks is [${o.blocks}].`, 'Give 1 to 10 each way, such as [3, 3].')
  if (o.folk) figuresOf(g, o.folk) /* a name that is wrong is told here */; const p = cityPlan(new Rng(`${seed}/city`), { cols, rows, block: [Math.max(5, Math.round(b[0] / cell)), Math.max(5, Math.round(b[1] / cell))], parks: o.parks ?? 0.18, shops: o.shops ?? 1 }), life = { ...(o.cars !== undefined && { cars: o.cars }), ...(o.people !== undefined ? { people: o.people } : o.cars === 0 && { people: 0 }), ...(o.folk && { folk: o.folk }), ...(o.take && { take: true }) }, l = make(p.rows, { seed, ...o.level, rot: 0 /* its streets run along the axes */, ...(o.level?.traffic !== false && { traffic: { ...life, ...o.level?.traffic } }), style: 'city' }) as City
  const { xs, ys, X, Z, y } = crossings(l, p.blocks), last = <T>(a: T[]) => a.length - 1; l.lines = [...xs.map((_, i): [Vector3, Vector3] => [new Vector3(X(i), y, Z(0)), new Vector3(X(i), y, Z(last(ys)))]), ...ys.map((_, j): [Vector3, Vector3] => [new Vector3(X(0), y, Z(j)), new Vector3(X(last(xs)), y, Z(j))])]
  l.streets = p.streets.map(([x, y]) => l.at(x, y)); Object.assign(l, { start: startOf(g, l, p.blocks) }); l.parks = p.blocks.filter((q) => q.park).map((q) => l.at(q.x + (q.w >> 1), q.y + (q.h >> 1))); const traffic = () => trafficOf(g) ?? fail('This city has no traffic.', 'It was built with level: { traffic: false }.'); Object.defineProperties(l, { traffic: { get: traffic }, crossings: { get: () => traffic().crossings } }); return l
}
/** Where a hero may begin: best at a corner of a park, with a crossing before him; else on the pavement, with a street and a crossing ahead. Nothing is where he stands, nor where a view from behind him comes from. */
function startOf(g: Game, l: Level, blocks: { x: number; y: number; w: number; h: number; park: boolean }[]): Start {
  const { xs, ys, X, Z } = crossings(l, blocks), side = (STREET / 2 - 0.5) * l.cell, y = l.origin.y, all: { at: Start; worth: number }[] = [], n = [xs.length, ys.length], mid = [l.origin.x, l.origin.z]
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const x = X(i), z = Z(j), c = xs[i] + a * (STREET / 2 + 0.5), r = ys[j] + b * (STREET / 2 + 0.5), block = blocks.find((q) => c > q.x - 1 && c < q.x + q.w && r > q.y - 1 && r < q.y + q.h); if (!block) continue; const worth = Math.hypot(x - mid[0], z - mid[1]) / 100 + (i && j && i < n[0] - 1 && j < n[1] - 1 ? 0 : 5) /* lights stand where four streets meet */
    if (block.park) all.push({ at: new Start(x + a * (side + 1.6), y, z + b * (side - 0.2), Math.atan2(-a, -b)), worth }) /* beside the mast, not behind it */; all.push({ at: new Start(x + a * side, y, z + b * (side + 3), Math.atan2(0, -b)), worth: worth + 9 }, { at: new Start(x + a * (side + 3), y, z + b * side, Math.atan2(-a, 0)), worth: worth + 9 })
  }
  const P = g.physics, free = ({ at }: { at: Start }) => { const s = Math.sin(at.yaw), k = Math.cos(at.yaw), back = (d: number, h: number): [number, number, number] => [at.x - s * d, y + h, at.z - k * d]; return !P.overlap([at.x, y + 1, at.z], 0.7).some((e) => e !== undefined && !e.is('level')) && [0, 0.5, -0.5].every((o) => P.clear([at.x + k * o, y + 1.4, at.z - s * o], [at.x - s * 5.5 + k * o, y + 3, at.z - k * 5.5 - s * o])) && P.clear([at.x, y + 0.5, at.z], back(-3, 0.5)) }
  all.sort((a, b) => a.worth - b.worth); return (all.find(free) ?? all[0])?.at ?? new Start(l.origin.x, y, l.origin.z, 0)
}
/** Where the streets between the blocks run: the middle of each on the map, and in metres. */
function crossings(l: Level, blocks: { x: number; y: number; w: number; h: number }[]) {
  const xs = [...new Set(blocks.flatMap((b) => [b.x - STREET / 2, b.x + b.w + STREET / 2]))].sort((a, b) => a - b), ys = [...new Set(blocks.flatMap((b) => [b.y - STREET / 2, b.y + b.h + STREET / 2]))].sort((a, b) => a - b)
  return { xs, ys, X: (i: number) => l.origin.x + (xs[i] - l.read.cols / 2) * l.cell, Z: (j: number) => l.origin.z + (ys[j] - l.read.rows / 2) * l.cell, y: l.origin.y - (l.style.town?.kerb ?? 0) }
}
export interface BuildingOptions {
  /** 'village' for timber houses, 'city' for brick blocks. Default 'village'. */
  style?: 'village' | 'city'
  /** Width and depth in metres. Default [10, 9]. */
  size?: [number, number]
  /** Storeys, for houses one can enter. Default 1. */
  floors?: number
  /** Where it stands, on the ground. Default [0, 0]. */
  at?: Place
  /** Turn in radians; the front looks along +Z. Houses one can enter turn in quarters. */
  rot?: number
  /** Has rooms, stairs and furniture inside. Default false: a whole model, much cheaper. */
  enterable?: boolean
  /** A certain model instead of the one that fits best: 'tavern', 'chapel', 'building_bank' … See: ./geco find house */
  model?: string
  /** Same seed, same house. */
  seed?: number | string
  /** For houses one can enter: anything g.level() takes. */
  level?: LevelMapOptions
}
/** A building without rooms. */
export interface Building extends Entity { /** In front of its door. */ door: Vector3; size: [number, number, number]; /** @internal What it covers where people walk, in its own space: from x, z to x, z. */ feet: number[][] }
export function makeBuilding(g: Game, make: (map: string[][], o: LevelMapOptions) => Level, o: BuildingOptions): Building | Level {
  const kind = o.style ?? 'village', style = pickNamed({ village: STYLES.village, city: STYLES.city }, kind, 'style', 'g.building'), [w, d] = o.size ?? [10, 9], rot = o.rot ?? 0, seed = o.seed ?? `${g.seed}/${JSON.stringify(o.at ?? 0)}`, rng = new Rng(`${seed}/house`); if (!(w >= 3 && d >= 3 && w <= 80 && d <= 80)) fail(`g.building: size is [${o.size}].`, 'Give width and depth in metres, such as [10, 8].')
  if (o.enterable) {
    const C = o.level?.cell ?? style.skin.cell, k = ((Math.round(rot / (Math.PI / 2)) % 4) + 4) % 4, rise = style.skin.tall + 0.35, floors = clamp(Math.round(o.floors ?? 1), 1, 5), plan = housePlan(rng, { w: Math.max(2, Math.round(w / C) - 1), h: Math.max(floors > 1 ? Math.ceil(rise * 1.12 / C) + 2 : 2, Math.round(d / C) - 1), floors, room: Math.max(3, Math.round(26 / C / C)), min: Math.max(1, Math.round(2.4 / C)), rise: Math.ceil(rise * 1.12 / C) })
    // The front door of the drawing looks down, along +Z.
    const maps = plan.map((m, f) => { const q = turned(m, k), W = q[0].length, c = f ? ' ' : '.'; return [c.repeat(W + 2), ...q.map((r) => c + r + c), c.repeat(W + 2)] }), { at, on } = foundOf(g, o.at, Math.hypot(w, d) / 2 + C * 1.5, maps[0][0].length * C, maps[0].length * C, 'g.building at'); if (on) landOf(g)!.leave(on) /* the level says so itself */; at.y += 0.06
    return make(maps, { seed, around: false, ...o.level, at, rot: 0 /* turned already */, style: kind })
  }
  const town = style.town as Town, names = o.model ? [o.model] : town.houses.filter((n) => g.assets.has('model', n)), size = (n: string) => { const b = boundsOf(g, n); return [2 * Math.min(-b.min.x, b.max.x), -2 * b.min.z, b.max.y] }; if (!names.length) fail("g.building: no house of this style is in this build.", "Write the style in quotes in your code, or name one: g.building({ model: 'house_1' }).")
  const best = names.map((n) => { const [a, b] = size(n); return { n, v: Math.abs(Math.log(w / a)) + Math.abs(Math.log(d / b)) + (o.size ? rng.range(0, 0.25) : rng.range(0, 3)) } }).sort((p, q) => p.v - q.v)[0].n, [mw, md, mh] = size(best), sx = o.size ? clamp(w / mw, 0.6, 1.8) : 1, sz = o.size ? clamp(d / md, 0.6, 1.8) : 1, sy = Math.sqrt(sx * sz)
  const at = toVec(o.at ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), 'g.building at'), hw = mw * sx / 2, hd = md * sz / 2, land = landOf(g), c = Math.cos(rot), s = Math.sin(rot), corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => g.groundAt(at.x + i * hw * c + j * hd * s, at.z - i * hw * s + j * hd * c)).filter((v) => Number.isFinite(v)), low = Math.min(at.y, ...corner), e = new Drawn(g, { pos: [at.x, at.y, at.z], rot, scale: [sx, sy, sz], tag: ['building'], name: best }, `model:${best}`, () => g.assets.model(best, 'g.building').root, 1200) as unknown as Building
  if (land) for (const k of [-0.5, 0.5]) { const u = hw > hd; land.clear([at.x + (u ? c : s) * k * Math.max(hw, hd), at.z + (u ? -s : c) * k * Math.max(hw, hd)], Math.min(hw, hd) + 0.8) }
  if (at.y - low > 0.08) { const [fw, fh, fd] = [hw * 2 + 0.3, at.y - low + 0.6, hd * 2 + 0.3], f = new Object3D(); f.add(new Mesh(boxGeometry(fw, fh, fd, 0.05, 2), surfacesOf(g).get(town.walk))); const foot = new Drawn(g, { pos: [at.x, (at.y + low) / 2 - 0.3, at.z], rot }, `foot:${at.x},${at.z}`, () => f, 600); g.physics.add(foot, { shape: 'box' }, [[-fw / 2, -fh / 2, -fd / 2, fw / 2, fh / 2, fd / 2]]); e.on('remove', () => foot.remove()) }
  const model = g.assets.model(best, 'g.building'); e.feet = feet(model.meta.solid, e.scale)
  if (land) for (const [x0, z0, x1, z1] of e.feet) if (Math.max(-x0, x1) > hw + 0.3 || Math.max(-z0, z1) > hd + 0.3) { const p = e.local((x0 + x1) / 2, 0, (z0 + z1) / 2); land.clear([p.x, p.z], Math.max(x1 - x0, z1 - z0) / 2 + 0.6) /* a wing */ }
  solidAs(g, e, model); let out = hd + 1.6; while (stands(e, at.x + s * out, at.z + c * out, 0.7)) out += 0.3 /* past a tower or steps before it */; e.door = new Vector3(at.x + s * out, at.y, at.z + c * out); e.size = [hw * 2, mh * sy, hd * 2]; return e
}
/** What a building covers where people walk, in its own space: the lowest and the highest x and z of each piece that it is solid by. */
function feet(solid: readonly Piece[] | undefined, k: Vector3): number[][] {
  const out: number[][] = []; for (const q of solid ?? []) { const f = [Infinity, Infinity, -Infinity, -Infinity]; let low = Infinity; for (let i = 0; i < q.length; i += 3) { const x = q[i] * k.x, z = q[i + 2] * k.z; low = Math.min(low, q[i + 1] * k.y); f[0] = Math.min(f[0], x); f[1] = Math.min(f[1], z); f[2] = Math.max(f[2], x); f[3] = Math.max(f[3], z) } if (low < 1.7) out.push(f) } return out
}
/** Does it stand at x, z, or nearer to it than r? */
function stands(h: Building, x: number, z: number, r: number) { const dx = x - h.pos.x, dz = z - h.pos.z; if (dx * dx + dz * dz > 400) return false; const c = Math.cos(h.yaw), s = Math.sin(h.yaw), X = dx * c - dz * s, Z = dx * s + dz * c; return h.feet.some(([x0, z0, x1, z1]) => X > x0 - r && X < x1 + r && Z > z0 - r && Z < z1 + r) }

export interface VillageOptions {
  /** How many houses. Default 9. */
  houses?: number
  /** Middle of the village. Default [0, 0]. */
  at?: Place
  /** Metres from the middle to the outermost houses. Default grows with the number of houses. */
  r?: number
  /** 'village' or 'city'. Default 'village'. */
  style?: 'village' | 'city'
  /** Cobbled ways from every door to the square. Default true. */
  paths?: boolean
  /** A tavern, a chapel and a smithy come first, then ordinary houses. Give your own list to change that. */
  models?: string[]
  /** Same seed, same village. */
  seed?: number | string
}
export interface Village { center: Vector3; r: number; houses: Building[]; /** In front of every door. */ doors: Vector3[]; /** Good places for people: the square, the well, the stalls. */ spots: Vector3[] }
/** A village on whatever ground there is: houses round a square with a well and a market, ways, lamps and gardens. */
export function makeVillage(g: Game, building: (o: BuildingOptions) => Building, o: VillageOptions): Village {
  const kind = o.style ?? 'village', style = pickNamed({ village: STYLES.village, city: STYLES.city }, kind, 'style', 'g.village'), n = clamp(Math.round(o.houses ?? 9), 1, 60), rng = new Rng(`${o.seed ?? g.seed}/village`), C = toVec(o.at ?? [0, 0], new Vector3(), (x, z) => g.groundAt(x, z), 'g.village at'), S = surfacesOf(g), first = o.models ?? (kind === 'village' ? ['tavern', 'chapel', 'smithy', 'house_4', 'house_1', 'house_small_1', 'house_2', 'house_3', 'stable', 'house_small_2', 'house_small_3', 'windmill', 'warehouse'] : style.town!.houses), names = first.filter((q) => g.assets.has('model', q)); if (!names.length) fail('g.village: none of its houses are in this build.', "Write 'village' in quotes in your code, or list names: models: ['house_1'].")
  const houses: Building[] = [], taken: { x: number; z: number; r: number }[] = [], square = kind === 'village' ? 8.5 : 11, clear = (x: number, z: number, r: number) => taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r + 1.2), Y = (x: number, z: number) => { const y = g.groundAt(x, z); return Number.isFinite(y) ? y : C.y }
  // Rings of houses that look at the square, each ring a little further out and turned.
  let left = n, ring = 0; while (left > 0 && ring < 12) { const R = o.r ? Math.min(o.r, square + 7 + ring * 13) : square + 7 + ring * 13, most = Math.max(3, Math.floor(2 * Math.PI * R / 13.5)), here = Math.min(left, most), turn = rng.range(0, 6.28); for (let i = 0; i < here; i++) for (let k = 0; k < 14; k++) { const name = names[houses.length % names.length], b = boundsOf(g, name), hr = Math.hypot(b.max.x, -b.min.z) * 0.86, a = turn + (i + (ring % 2) * 0.5 + rng.range(-0.12, 0.12) * (1 + k * 0.4)) / here * 6.283, r = R + rng.range(-1, 2) + k * 0.8, x = C.x + Math.sin(a) * r, z = C.z + Math.cos(a) * r; if (!clear(x, z, hr)) continue; taken.push({ x, z, r: hr }); houses.push(building({ style: kind, model: name, at: [x, z], rot: Math.atan2(C.x - x, C.z - z) + rng.range(-0.22, 0.22), seed: `${i}/${ring}` })); break } left -= here; ring++ }
  // Where a neighbour's wing stands before a door, one waits beside that.
  for (const { door: d, yaw } of houses) { const c = Math.cos(yaw), s = Math.sin(yaw), k = [0, 1.5, -1.5, 3, -3, 4.5, -4.5].find((k) => !houses.some((o) => stands(o, d.x + c * k, d.z - s * k, 0.6))) ?? 0; d.x += c * k; d.z -= s * k }
  const spots: Vector3[] = [], small: { x: number; z: number }[] = [], ways: [number, number][] = [], far = (l: readonly { x: number; z: number }[], x: number, z: number, r: number) => l.every((q) => Math.hypot(q.x - x, q.z - z) > r)
  /** What leans on a wall stands within the ring that keeps houses apart: it keeps off walls, doors, ways and other things instead. */
  const beside = (x: number, z: number) => !houses.some((o) => stands(o, x, z, 0.5)) && far(small, x, z, 1.1) && far(houses.map((h) => h.door), x, z, 1.6) && ways.every(([a, b]) => Math.hypot(a - x, b - z) > 1.5)
  const put = (name: string, x: number, z: number, rot: number, leans = false) => { if (!g.assets.has('model', name) || !(leans ? beside(x, z) : clear(x, z, 0.6))) return; { const e = new Drawn(g, { pos: [x, Y(x, z), z], rot, tag: ['prop'], name }, `model:${name}`, () => g.assets.model(name, 'g.village').root, 160); solidAs(g, e, g.assets.model(name, 'g.village')) } small.push({ x, z }); taken.push({ x, z, r: 0.7 }) }
  const land = landOf(g); if (land && o.paths !== false) land.clear([C.x, C.z], square - 0.6); if (o.paths !== false) { const sheet = new Strip() /* all of them are one thing to draw */; ribbonDisc(sheet, C, square - 1.5, Y); for (const h of houses) { const d = h.door, dx = C.x - d.x, dz = C.z - d.z, L = Math.hypot(dx, dz), bend = rng.range(-1.4, 1.4), pts: [number, number][] = []; for (let i = 0; i <= 12; i++) { const t = i / 12, w = Math.sin(t * Math.PI) * bend; pts.push([d.x + dx * t * (1 - (square - 2.5) / L) - dz / L * w, d.z + dz * t * (1 - (square - 2.5) / L) + dx / L * w]) } ways.push(...pts); ribbon(sheet, pts, 1.9, Y); if (land) for (const q of pts) land.clear([q[0], q[1]], 1.25) } sheet.add(g, S.get(style.town!.walk)) }
  if (kind === 'village') { put('low_well', C.x, C.z, rng.range(0, 6)); for (let i = 0; i < Math.min(4, 1 + n / 3); i++) { const a = i * 1.7 + rng.range(0, 1), x = C.x + Math.sin(a) * (square - 3.4), z = C.z + Math.cos(a) * (square - 3.4); put(rng.pick(['market_stall', 'market_cart', 'cart']), x, z, a + Math.PI); spots.push(new Vector3(C.x + Math.sin(a) * (square - 5.2), Y(x, z), C.z + Math.cos(a) * (square - 5.2))) } }
  for (const h of houses) { const side = rng.chance(0.5) ? 1 : -1, p = [side, -side].map((q) => h.local(q * (h.size[0] / 2 + 0.9), 0, h.size[2] / 2 + 0.6)).find((q) => !houses.some((o) => stands(o, q.x, q.z, 0.4))) /* not in a wing of its neighbour */; if (p) { lampPost(g, p.x, Y(p.x, p.z), p.z, h.yaw); small.push(p); taken.push({ x: p.x, z: p.z, r: 0.4 }) } for (let i = 0; i < 2; i++) { const q = h.local(-side * (h.size[0] / 2 + 0.6), 0, rng.range(-0.4, 0.4) * h.size[2]); put(rng.pick(['barrel', 'crate_wood', 'barrel_rack', 'sack', 'crate_apples']), q.x, q.z, rng.range(0, 6), true) } spots.push(h.door.clone()) }
  return { center: C, r: Math.max(square, ...houses.map((h) => h.dist(C))), houses, doors: houses.map((h) => h.door), spots }
}
function lampPost(g: Game, x: number, y: number, z: number, rot: number) { const key = 'level:lamp_post'; let m = posts.get(key); if (!m) { const k = new Maker(4); k.paint('#5a3a26', 'wood'); k.box(0.13, 2.75, 0.13, 0.02).at(0, 1.375, 0); k.box(0.62, 0.1, 0.1, 0.015).at(0.24, 2.6, 0); k.box(0.42, 0.07, 0.07, 0.01).turn(0, 0, 0.8).at(0.17, 2.42, 0); k.paint('#2b2723', 'metal'); k.cylinder(0.1, 0.03, { sides: 6 }).at(0.42, 2.42, 0); k.cylinder(0.11, 0.03, { sides: 6 }).at(0.42, 2.1, 0); k.paint('#ffcf8a', 'neon'); k.cylinder(0.062, 0.26, { sides: 10 }).at(0.42, 2.26, 0); posts.set(key, m = finishSculpt(k, {}, 8)) } const e = new Drawn(g, { pos: [x, y, z], rot, tag: ['lamp'] }, key, () => m, 160); const p = e.local(0.42, 2.2, 0), l = g.light?.({ pos: [p.x, p.y, p.z], color: '#ffbf78', power: 0, range: 11 }); if (l) { e.lamp = l; e.update = () => { l.power = 16 * darkness(g) }; e.on('remove', () => l.remove()) } }
const posts = new Map<string, any>()
/** A way that follows the ground. */
function ribbon(sheet: Strip, pts: [number, number][], w: number, Y: (x: number, z: number) => number) { const from = sheet.i.length; let v = 0; for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l; if (i) v += Math.hypot(x - ax, z - az); for (let k = 0; k <= 4; k++) { const u = (k / 4 - 0.5) * w * (1 + 0.12 * Math.sin(v * 2.1 + k)), px = x + nx * u, pz = z + nz * u; sheet.vert(px, Y(px, pz) + 0.035 - Math.abs(k - 2) * 0.012, pz) } if (i) sheet.row(5) } sheet.faceUp(from) }
function ribbonDisc(s: Strip, c: Vector3, r: number, Y: (x: number, z: number) => number) { const from = s.i.length, n = 40; for (let i = 0; i <= 5; i++) { for (let k = 0; k <= n; k++) { const a = k / n * 6.2832, q = r * i / 5 * (i === 5 ? 1 + 0.05 * Math.sin(a * 7) : 1), x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q; s.vert(x, Y(x, z) + (i === 5 ? 0.012 : 0.04), z) } if (i) s.row(n + 1) } s.faceUp(from) }
class Strip {
  p: number[] = []; i: number[] = []
  vert(x: number, y: number, z: number) { this.p.push(x, y, z) }
  row(n: number) { const e = this.p.length / 3, a = e - 2 * n, b = e - n; for (let k = 0; k + 1 < n; k++) this.i.push(a + k, b + k, b + k + 1, a + k, b + k + 1, a + k + 1) }
  /** Turns what was laid since then so that one sees it from above, whichever way round it was laid. */
  faceUp(from: number) { const { p, i } = this, at = (k: number) => [p[i[from + k] * 3], p[i[from + k] * 3 + 2]], n = i.length; if (n - from < 6) return; let up = 0; for (let k = from; k < n && !up; k += 3) { const [ax, az] = at(k - from), [bx, bz] = at(k - from + 1), [cx, cz] = at(k - from + 2), s = (bz - az) * (cx - ax) - (bx - ax) * (cz - az); if (Math.abs(s) > 1e-6) up = s } if (up < 0) for (let k = from; k < n; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]] }
  add(g: Game, mat: any) { const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(this.p, 3)); const uv: number[] = [], t = mat.userData?.tile ?? 2.4; for (let k = 0; k < this.p.length; k += 3) uv.push(this.p[k] / t, -this.p[k + 2] / t); geo.setAttribute('uv', new Float32BufferAttribute(uv, 2)); geo.setIndex(this.i); geo.computeVertexNormals(); const m = new Mesh(geo, mat); m.receiveShadow = true; m.name = 'way'; g.scene.add(m) }
}
