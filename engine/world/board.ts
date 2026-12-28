// A board seen from above that lives: ground with roads, water and building plots, a dressed edge, and people, beasts, sails and smoke on it.
import { BufferAttribute, BufferGeometry, type Color, Mesh, MeshStandardMaterial, Object3D, Vector3, Vector4 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { check, fail, pickNamed, warn } from '../core/errors'
import { clamp, fxRng, noise2, Rng, smooth, toColor, toVec, type Place } from '../core/math'
import { hook } from '../gpu/shader'
import { Route } from '../kit/defense'
import { Plants } from './plants'
import { GrassField } from './grass'
import { boardSource } from './patch'
import { lean, shade, type BoardStyle, type Craft } from './hamlet'
import { dice } from './dice'
import { lampPost, MOODS, type Clutter, type Landmark, type Mood } from './moods'
import { falls, halos, mouths, plate, plinth, table, TABLE_Y } from './showpiece'
import { Life } from './life'
import { clearOf, fit, hidden, type Picture, type Sight, type Stand } from './overlook'
import type { Box } from '../ui/room'
import { join, Puppets } from './puppets'
import { sculptMaterial } from '../render/sculpt'

export type BoardBiome = 'meadow' | 'autumn' | 'cherry' | 'snow' | 'desert' | 'jungle' | 'swamp' | 'volcano' | 'graveyard'
export type BoardEdge = 'table' | 'sea' | 'land' | 'clouds'
export type BoardSight = 'village' | 'farm' | 'mill' | 'woodcutters' | 'mine' | 'camp' | 'market' | 'shrine' | 'graves' | 'harbour' | 'castle' | Landmark
export interface BoardPool { /** Its middle. */ at: Place; /** Radius in metres. */ r: number }
export interface BoardOptions {
  /** Width and depth in metres. Default [24, 16]. */ size?: [number, number]
  /** The land. Default 'meadow'. */ biome?: BoardBiome
  /** Handwriting of everything on it: chunky and bright, painted, or true to life. Default what suits the look of the game. */ style?: BoardStyle
  /** Engraved on the brass plate at the foot of a board on a table. Default: the name of the level, or of the game. false: no plate. */ name?: string | false
  /** What lies around it: a lamplit table, the sea, more land, or clouds. Default the sea; for 'toy' a table. */ edge?: BoardEdge
  /** Roads, each a list of places. board.routes are the finished routes, for foes to follow. */ paths?: Place[][]
  /** Metres across a road. Default 1.5. */ width?: number
  /** Where things may be built: places, or how many, and the board finds good ones along its roads. Each becomes a stone ring with the tag 'plot'; board.plots are the entities. */ plots?: Place[] | number
  /** Radius of a plot. Default 0.8. */ plot?: number
  /** Streams (lists of places) and ponds ({ at, r }). Roads cross them on bridges. */ water?: (Place[] | BoardPool)[]
  /** Metres across a stream. Default 1.7. */ stream?: number
  /** More places to keep free: [x, z, radius]. Give the area of a grid of yours here. */ free?: [number, number, number][]
  /** Little scenes that stand where there is room, in this order. Default what suits the biome; [] for none. */ sights?: BoardSight[]
  /** People, beasts, birds and boats, 0 to 2. Default 1. */ life?: number
  /** Trees, bushes, stones and flowers, 0 to 2. Default 1. */ plants?: number
  /** Minutes in which the light goes through the hours of the biome (a meadow has a whole day, snow an evening with lamps). false keeps the first. Default 14. */ day?: number | false
  /** false leaves camera, sky or both to you: { camera: false }. */ camera?: boolean
  sky?: boolean
  /** Another arrangement. */ seed?: number | string
}

interface Pal { grass: [string, string]; path: [string, string]; soil: [string, string]; rock: string; water: [string, string]; foam?: string; trees: string[]; low: string[]; flowers: string[]; roofs: string[]; wall: string; sights: BoardSight[]; blades: number; motes?: any }
const LANDS: Record<BoardBiome, Pal> = {
  meadow: { grass: ['#79b83e', '#92cc4e'], path: ['#dcb77c', '#b98d55'], soil: ['#8a5c38', '#6b452a'], rock: '#a9a294', water: ['#4fc4dc', '#1f86b8'], trees: ['oak', 'oak', 'birch', 'apple', 'poplar', 'pine', 'pine', 'oak_gold'], low: ['bush', 'bush_flower', 'rock', 'bush'], flowers: ['#ffffff', '#ffd84a', '#ff7f9c', '#a98bff'], roofs: ['#d2553a', '#e08a3a', '#4f7fb5', '#b8433f'], wall: '#f6ead0', sights: ['village', 'mill', 'farm', 'stones', 'woodcutters', 'market', 'camp'], blades: 1, motes: 'pollen' },
  autumn: { grass: ['#a9a53c', '#c4b34a'], path: ['#cfa672', '#a77a4a'], soil: ['#7c5032', '#5d3b25'], rock: '#a39a8b', water: ['#5ab0bd', '#25708d'], trees: ['oak_gold', 'maple_red', 'birch_gold', 'oak_rust', 'pine'], low: ['bush_gold', 'bush_red', 'rock', 'stump'], flowers: ['#e8552d', '#ffb13d', '#f7e3a8'], roofs: ['#8f3f2e', '#a8642f', '#5d6b7a'], wall: '#efdfc0', sights: ['village', 'pumpkins', 'farm', 'mill', 'woodcutters', 'camp', 'market'], blades: 0.8, motes: 'leaves' },
  cherry: { grass: ['#86b955', '#a2cd68'], path: ['#e2cfa8', '#bfa57c'], soil: ['#866048', '#684736'], rock: '#a8a5a6', water: ['#68c8d6', '#2c84ad'], trees: ['cherry_tree', 'cherry_tree', 'cherry_white', 'bamboo'], low: ['bush', 'rock', 'bush_flower'], flowers: ['#ffb7d0', '#ffffff', '#f58fb4'], roofs: ['#3f5563', '#56453f', '#7b3a3a'], wall: '#f8f1e4', sights: ['pagoda', 'village', 'market', 'shrine', 'camp'], blades: 0.9, motes: 'petals' },
  snow: { grass: ['#dbe8f6', '#ffffff'], path: ['#6f7a8f', '#545d72'], soil: ['#7d6b62', '#5d4e49'], rock: '#8f98a5', water: ['#8fd6ee', '#24648f'], foam: '#ffffff', trees: ['pine_snow', 'pine_snow', 'pine', 'pine_snow', 'pine_snow_small', 'tree_dead'], low: ['rock', 'pine_snow_small', 'pine_snow_small', 'stump', 'rock'], flowers: [], roofs: ['#8a4636', '#4e6b86', '#6d5747'], wall: '#e8dcc8', sights: ['fir', 'village', 'igloo', 'woodcutters', 'mine', 'camp'], blades: 0, motes: 'snowflakes' },
  desert: { grass: ['#e8c684', '#f0d398'], path: ['#b06f42', '#8f5531'], soil: ['#c08a55', '#96643b'], rock: '#c98f62', water: ['#45c4bd', '#167f92'], trees: ['palm', 'palm_small', 'saguaro', 'palm'], low: ['agave', 'barrel_cactus', 'rock', 'saguaro'], flowers: ['#ff8a5c', '#ff5a86'], roofs: ['#c2603c', '#3f8a94', '#d99b45'], wall: '#f2dcb4', sights: ['pyramid', 'caravan', 'village', 'bones', 'market'], blades: 0, motes: 'dust' },
  jungle: { grass: ['#3f8a34', '#62ac40'], path: ['#b58a5a', '#8a6440'], soil: ['#6b4a32', '#4e3423'], rock: '#7f8a78', water: ['#43b8a4', '#167070'], trees: ['palm', 'jungle_small', 'banana', 'jungle_small'], low: ['fern', 'monstera', 'fern_big', 'rock', 'banana', 'fern_big'], flowers: ['#ff5d7a', '#ffcf3f', '#b05cff'], roofs: ['#b58a45', '#9a7038'], wall: '#d9b988', sights: ['temple', 'camp', 'village', 'shrine'], blades: 1.2, motes: 'pollen' },
  swamp: { grass: ['#66753a', '#7f8a46'], path: ['#8f7a5a', '#6a5a43'], soil: ['#54432f', '#3a2f22'], rock: '#7b7d6c', water: ['#7f9a4a', '#25402f'], trees: ['willow', 'tree_dead', 'tree_dark'], low: ['reeds', 'shroom_red', 'rock', 'fern', 'reeds', 'fern_big'], flowers: ['#d9c95a'], roofs: ['#6b5a3f', '#4f5a4a'], wall: '#b9a888', sights: ['hut', 'graves', 'camp', 'shrine'], blades: 0.8, motes: 'fireflies' },
  volcano: { grass: ['#51444b', '#6d5a60'], path: ['#a88c7a', '#7a645a'], soil: ['#3a2f31', '#261f21'], rock: '#7a6b70', water: ['#ff9a2e', '#e0400f'], foam: '#ffe08a', trees: ['tree_black', 'tree_black', 'tree_dead'], low: ['rock', 'rock_tall', 'rock'], flowers: [], roofs: ['#a83a28', '#4b4348'], wall: '#8f7f78', sights: ['volcano', 'skull', 'mine', 'shrine', 'camp'], blades: 0, motes: 'embers' },
  graveyard: { grass: ['#55694a', '#677c55'], path: ['#9aa0a6', '#6f747c'], soil: ['#4b3f38', '#352c28'], rock: '#83868a', water: ['#5f8f94', '#264a55'], trees: ['tree_dead', 'tree_black', 'cypress'], low: ['rock', 'fern', 'stump', 'rock'], flowers: ['#c8b8e8'], roofs: ['#4a4f63', '#5a3f4a'], wall: '#b8afa2', sights: ['crypt', 'graves', 'castle', 'graves', 'village'], blades: 0.7, motes: 'fireflies' },
}
const TOYS = /candy|diorama|clay|toon|retro|neon|blueprint/, REALS = /natural|cinematic|noir|horror|dusty|scifi/
const _v = new Vector3(), _at = { pos: new Vector3(), dir: new Vector3() }

/** A finished board. */
export class Board {
  /** The roads as routes: foe.follow(board.routes[0]). */ readonly routes: Route[] = []
  /** The building plots, in the order they were given. */ readonly plots: Entity[] = []
  readonly size: [number, number]; readonly style: BoardStyle; readonly biome: BoardBiome; readonly edge: BoardEdge
  /** Metres across its roads. */ readonly width: number
  /** The first road. */ get route() { return this.routes[0] }
  /** @internal */ readonly craft: Craft; /** @internal */ readonly pal: Pal; /** @internal */ readonly mood: Mood; readonly rng: Rng
  /** Trees and stones on it. */ readonly plants: Plants
  /** People, beasts, sails and smoke. */ life?: Life
  /** Level of its water, and of the sea around it. */ readonly level = -0.14
  /** @internal places taken by houses */ readonly taken: { x: number; z: number; r: number }[] = []
  private streams: Vector3[][] = []; private pools: { x: number; z: number; r: number }[] = []; private phase: number; private mid = new Vector3()
  constructor(readonly g: Game, readonly o: BoardOptions, private adopt: Adopt) {
    const [w, d] = this.size = o.size ?? [24, 16]; if (!(w >= 6 && d >= 6 && w <= 120 && d <= 120)) fail(`g.board(): size [${w}, ${d}] is out of range.`, 'Give width and depth in metres, 6 to 120: size: [24, 16].')
    this.biome = o.biome ?? 'meadow'; const pal = this.pal = pickNamed(LANDS, this.biome, 'biome', 'g.board'), mood = this.mood = MOODS[this.biome], look = String((g as any).config.look ?? 'natural')
    this.style = o.style ?? (TOYS.test(look) ? 'toy' : REALS.test(look) ? 'real' : 'painted'); this.edge = o.edge ?? (this.style === 'toy' ? 'table' : 'sea'); this.width = o.width ?? 1.5; this.rng = new Rng(`board/${o.seed ?? 1}/${this.biome}`); this.phase = this.rng.range(0, 99)
    const real = this.style === 'real', dim = (c: string) => real ? mute(c, 0.3, 0.9) : c; this.craft = { style: this.style, wall: dim(pal.wall), beam: real ? '#54402f' : '#7a5236', roofs: pal.roofs.map(dim), stone: dim(shade(pal.rock, 1.08)), wood: real ? '#7d6248' : '#a87a4c', straw: dim('#e6c35c'), snow: this.biome === 'snow' }
    for (const p of o.paths ?? []) { if (!Array.isArray(p) || p.length < 2) fail('g.board(): every path needs at least two places.', 'Example: paths: [[[-13, -3], [-4, -3], [0, 3], [13, 2]]].'); const r = new Route(g, p), n = Math.ceil(r.length * 4), l = new Float32Array(n * 2 + 2); for (let i = 0; i <= n; i++) { r.at(i / n * r.length, _at); l[i * 2] = _at.pos.x; l[i * 2 + 1] = _at.pos.z } this.routes.push(r); this.lines.push(l) }
    for (const s of o.water ?? []) if (Array.isArray(s)) { if (s.length < 2 || typeof s[0] === 'number') fail('g.board(): a stream needs at least two places.', 'Streams are lists of places, ponds are { at, r }: water: [[[-12, 6], [0, 2], [12, 5]], { at: [5, -4], r: 2 }].'); const r = new Route(g, s as Place[]), n = Math.ceil(r.length * 2); this.streams.push(this.onward(Array.from({ length: n + 1 }, (_, i) => r.at(i / n * r.length).pos.clone()))) } else { const p = toVec(s.at, _v); this.pools.push({ x: p.x, z: p.z, r: s.r }) }
    if (this.edge === 'land') for (const r of this.routes) { const a = r.at(0), way = this.onward([a.pos.clone(), r.at(0.5).pos.clone()]), way2 = this.onward([r.at(r.length - 0.5).pos.clone(), r.at(r.length).pos.clone()]); this.tails.push([way[0], way[1]], [way2[way2.length - 2], way2[way2.length - 1]]) }
    const pr = o.plot ?? 0.8, plots = (typeof o.plots === 'number' ? this.find(o.plots, pr) : o.plots ?? []).map((p) => { const v = toVec(p, new Vector3()); return { x: v.x, z: v.z } }); this.lots = plots.map((p) => ({ ...p, r: pr }))
    plots.forEach((p, i) => { const near = Math.min(99, ...this.routes.map((r) => r.near([p.x, p.z]).dist)); if (near < this.width / 2 + pr * 0.6) warn(`g.board(): plot ${i + 1} at [${p.x}, ${p.z}] lies on a road.`, `Move it at least ${(this.width / 2 + pr).toFixed(1)} m from the middle of the road.`); if (this.toWater(p.x, p.z) < pr * 0.5) warn(`g.board(): plot ${i + 1} at [${p.x}, ${p.z}] lies in the water.`, 'Move the plot or the stream.'); if (Math.abs(p.x) > w / 2 - pr || Math.abs(p.z) > d / 2 - pr) warn(`g.board(): plot ${i + 1} at [${p.x}, ${p.z}] hangs over the edge.`, `The board reaches from [${-w / 2}, ${-d / 2}] to [${w / 2}, ${d / 2}].`) })
    for (const r of this.routes) for (const [d0, s] of [[0, 1], [r.length, -1]]) { let d = d0; while (Math.abs(d - d0) < r.length / 3 && this.toEdge(r.at(d).pos.x, r.at(d).pos.z) < 0.95) d += s * 0.1; this.ends.push(r.at(d).pos.clone()) }
    const top = this.ground = this.land(); g.add(top, { body: 'static', shape: 'mesh' } as any); g.terrainHeight = (x, z) => this.height(x, z)
    if (this.pools.length || this.streams.length || this.edge === 'sea') this.lake(); if (this.edge === 'table') { plinth(this); this.lay = table(this, g.render.quality.name === 'low' ? mood.table.slice(0, 3) : mood.table, () => this.turned); const name = o.name ?? this.title(); if (name) this.brass = plate(this, String(name)); this.brass?.(false) } else if (o.name) warn(`g.board({ name }) is engraved on the plate of a table, but the edge is '${this.edge}'.`, "Add edge: 'table', or leave the name out."); if (this.edge === 'clouds') this.puffs()
    if (this.edge === 'table' || this.edge === 'clouds') { this.rim(); falls(this, this.streams, o.stream ?? 1.7, this.edge === 'table' ? TABLE_Y : -5.5) }
    this.bridges(); for (const p of this.lots) this.plots.push(this.site(p.x, p.z, pr))
    this.plants = new Plants(g, { height: (x: number, z: number) => this.height(x, z), gradient: (x: number, z: number, out = { x: 0, z: 0 }) => { const e = 0.2; out.x = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e); out.z = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e); return out } } as any, null, { toy: this.style === 'toy', mossy: this.biome === 'snow' || this.biome === 'desert' || this.biome === 'volcano' ? 0 : 0.5 })
    if (this.biome === 'volcano') (this.plants.stone as any).color?.set('#6d6266'); this.adopt(this.plants); this.life = new Life(this, o.sights ?? pal.sights, o.life ?? 1); this.posts(); this.grow(o.plants ?? 1); this.lawn(o.plants ?? 1)
    if (o.sky !== false) { g.sky({ time: mood.hours[0], weather: 'fair', ground: pal.grass[0], ...(pal.motes ? { motes: pal.motes, moteAmount: 0.45 } : {}), ...mood.sky }); const P = g.render.pipeline.post, was = { ...P }; P.warmth += mood.warmth ?? 0; P.tintShift += mood.tint ?? 0; P.saturation *= mood.saturation ?? 1; P.bloom += mood.bloom ?? 0; P.vignette = Math.max(P.vignette, 0.32); g.onEnd(() => { Object.assign(P, was) })
      // A land of night needs a longer look, but not in broad daylight.
      if (mood.exposure) { let now = 1; const open = () => { const h = g.sky.now.hour, k = 1 + (mood.exposure! - 1) * (1 - smooth(6.5, 9, h) * (1 - smooth(15.5, 17.8, h))); P.exposure *= k / now; now = k }; open(); g.frame(open) } } this.frame()
    if (o.day !== false && o.sky !== false) { const len = (o.day ?? 14) * 60; let was = 0; g.every(4, () => { if (this.clock) return; const k = Math.min(1, g.time / len); if (k - was > 0.002) { was = k; this.hour(k, 4) } }) }
  }
  /** On open land roads and streams that end at the border go on beyond it. */
  private onward(l: Vector3[]) { if (this.edge !== 'land') return l; const ext = (a: Vector3, b: Vector3) => this.toEdge(a.x, a.z) < 1.5 ? [a.clone().addScaledVector(a.clone().sub(b).setY(0).normalize(), 40)] : []; return [...ext(l[0], l[1]), ...l, ...ext(l[l.length - 1], l[l.length - 2])] }
  /** Puts the light somewhere between the first hour of this biome (0) and its last (1). */ hour(k: number, seconds = 6) { const [a, b] = this.mood.hours; this.g.sky.set({ time: a + (b - a) * clamp(k) }, seconds) }
  /** What the plate says by itself. */
  private title() { const g = this.g as any, id = g.sceneParams?.level, o = g.ui?.shell?.o, all = [o?.levels, ...(o?.modes ?? []).map((m: any) => m.levels)].filter(Array.isArray).flat(); return String(all.find((l: any) => l.id === id && id !== undefined)?.label || g.config.title || '').split(':')[0].trim() }
  private turned = false; private brass?: (turned: boolean) => void; private lay?: () => void
  /** @internal Light on the ground at x, z, r metres wide. */ lamp(x: number, z: number, r: number) { if (this.lamps.length < 14 && !this.lamps.some((l) => Math.hypot(l.x - x, l.y - z) < 0.9)) this.lamps.push(new Vector4(x, z, r, 1)) }
  private lamps: Vector4[] = []
  /** Lamp posts along the roads, where it is evening. */
  private posts() {
    const gap = this.mood.lamps, at: [number, number, number][] = []; if (!gap || this.o.plants === 0) return; const _p = { pos: new Vector3(), dir: new Vector3() }; let side = 1
    for (const r of this.routes) for (let s = gap * 0.7; s < r.length - 1.5; s += gap) for (const q of [side, -side]) { r.at(s, _p); const f = this.width / 2 + 0.28, x = _p.pos.x + _p.dir.z * f * q, z = _p.pos.z - _p.dir.x * f * q; if (this.toEdge(x, z) < 0.8 || this.toRoad(x, z) < 0.12 || this.toWater(x, z) < 0.35 || this.toLot(x, z) < 0.12 || this.lamps.some((l) => Math.hypot(l.x - x, l.y - z) < 2) || this.taken.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + 0.1)) continue; const dx = -_p.dir.z * q, dz = _p.dir.x * q, y = this.height(x, z); this.still((m) => lampPost(m, this.craft, this.mood.glow), x, y, z, Math.atan2(-dz, dx)); this.taken.push({ x, z, r: 0.2 }); this.lamp(x + dx * 0.3, z + dz * 0.3, 2.3); at.push([x + dx * 0.22, y + 0.9, z + dz * 0.22]); side = -q; break }
    halos(this, at, this.mood.glow); if (this.g.render.quality.lights > 12) for (const [x, y, z] of at) this.g.light({ pos: [x, y + 0.2, z], color: this.mood.glow, power: 0.3, range: 4 })._looks = true // weak devices have what the ground shows by itself
  }
  /** Stones and roots that show where the slab was cut, and what hangs from its rim. */
  private rim() {
    const { rng, pal } = this, [w, d] = this.size, R = 1.6, L = 2 * (w + d) - 8 * R, at = (s: number): [number, number, number] => { s = (s % L + L) % L; for (const [len, f] of [[w - 2 * R, (q: number) => [q - w / 2 + R, -d / 2, 0]], [d - 2 * R, (q: number) => [w / 2, q - d / 2 + R, -Math.PI / 2]], [w - 2 * R, (q: number) => [w / 2 - R - q, d / 2, Math.PI]], [d - 2 * R, (q: number) => [-w / 2, d / 2 - R - q, Math.PI / 2]]] as [number, (q: number) => [number, number, number]][]) { if (s < len) return f(s); s -= len } return [0, -d / 2, 0] }, icy = this.biome === 'snow', hot = this.biome === 'volcano', dry = this.biome === 'desert'
    const holes = mouths(this, this.streams), free = (x: number, z: number) => holes.every((h) => Math.hypot(h.x - x, h.z - z) > (this.o.stream ?? 1.7) * 0.75), n = Math.round(L / 1.15), few = this.g.render.quality.name === 'low'
    for (let i = 0; i < n; i++) { const [x, z, yaw] = at(i / n * L + rng.range(-0.4, 0.4)) /* as many dice on every device: the houses that come next stand on them */, kind = i % 5; if (few && i % 3 || !free(x, z)) continue; const y = this.height(x, z)
      this.still((m) => {
        if (kind < 2 || (kind > 2 && dry)) { const s = m.rng.range(0.24, 0.62); m.paint(shade(pal.rock, m.rng.range(0.78, 1.12)), 'stone'); m.rock(s * 1.25, s * 0.8, s * 0.7).at(0, -m.rng.range(0.5, 1.25), -0.02); if (kind) { m.rock(s * 0.5, s * 0.4, s * 0.4).at(s * 0.9, -m.rng.range(0.45, 1.2), -0.02) } }
        else if (icy) for (let k = 0; k < 4; k++) { m.paint(k % 2 ? '#c9ecfb' : '#eefaff', 'gloss'); m.cone(0.045 + 0.02 * (k % 3), m.rng.range(0.25, 0.7), 6).turn(Math.PI).at(k * 0.17 - 0.25, -0.38, -0.08) }
        else if (hot) { m.paint('#ff7a1f', 'neon'); m.tube([[0, -0.22, -0.045], [0.08, -0.55, -0.04], [-0.05, -0.85, -0.04], [0.06, -1.3, -0.03]], (t) => 0.035 * (1.1 - t * 0.8), 5) }
        else { m.paint(shade(pal.soil[1], 1.35), 'wood'); for (let k = 0; k < 3; k++) { const a = m.rng.range(-0.3, 0.3), l = m.rng.range(0.4, 1); m.tube([[k * 0.12 - 0.1, -0.12, 0.02], [k * 0.12 - 0.1 + a * 0.4, -0.3, -0.13], [k * 0.12 + a, -0.2 - l * 0.6, -0.1], [k * 0.1 + a * 1.4, -0.2 - l, 0.02]], (t) => 0.036 * (1.1 - t * 0.85), 5) } m.paint(pal.grass[0]); for (let k = 0; k < 4; k++) m.ball(0.13, 7).scale(1, 0.7, 0.6).at(k * 0.17 - 0.24, -0.1 - (k % 2) * 0.05, -0.05) }
      }, x, y, z, yaw) }
  }
  /** Small things without number: each kind is one drawing. */
  private strew(k: number) {
    const g = this.g, low = g.render.quality.name === 'low', [w, d] = this.size, out = this.edge === 'land' ? 5 : 0, area = (w + out * 2) * (d + out * 2) / 100; if (k <= 0) return
    this.mood.strew.forEach(([make, per, need, size], j) => { const n = Math.round(per * area * k * (low ? 0.16 : 1.25)); if (n < 1) return; const P = new Puppets(g, g.model((m) => make(lean(m, true), this.craft), { shade: 0.55, shape: 'none' }).copy(), n, !low && need > 0.22)
      for (let i = 0, t = 0; i < n && t < n * 12; t++) { const x = this.rng.range(-w / 2 - out, w / 2 + out), z = this.rng.range(-d / 2 - out, d / 2 + out), v = noise2(x * 0.55 + j * 9, z * 0.55, 40 + j); if (v < (need < 0.3 ? -0.05 : -0.3) && this.rng.next() < 0.8) continue; if (this.room(x, z) < need || this.toRoad(x, z) < 2.4 * this.rng.next() || !this.plants.free(x, z, need * 0.7) || this.small.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + need * 0.8)) continue; P.add(x, this.height(x, z) - 0.015, z, { yaw: this.rng.range(-0.7, 0.7) + (need < 0.3 ? t : 0), scale: size * this.rng.range(0.8, 1.25) }); this.small.push([x, z, need * 0.8]); this.litter.push([P, i]); i++ } P.draw() })
  }
  private small: [number, number, number][] = []; private litter: [Puppets, number][] = []; private ground?: Mesh; private field?: GrassField
  private tails: Vector3[][] = []; /** The roads as x, z, x, z …, a quarter of a metre apart. */ private lines: Float32Array[] = []
  /** @internal somebody else tells the time */ clock = false
  private lots: { x: number; z: number; r: number }[] = []

  /** Good places for plots: beside a road, where it bends round them, and apart from each other. */
  private find(n: number, r: number): [number, number][] {
    const [w, d] = this.size, all: { x: number; z: number; v: number }[] = [], out: [number, number][] = []; for (let x = -w / 2 + r + 0.5; x <= w / 2 - r - 0.5; x += 0.5) for (let z = -d / 2 + r + 0.5; z <= d / 2 - r - 0.5; z += 0.5) { const road = this.toRoad(x, z); if (road < r * 0.95 || road > 3 || this.toWater(x, z) < r + 0.1) continue; let v = 0; for (const l of this.lines) for (let i = 4; i < l.length - 4; i += 8) if ((l[i] - x) ** 2 + (l[i + 1] - z) ** 2 < 20) v++; all.push({ x, z, v: v - road * 1.5 + noise2(x * 3.1, z * 3.7, 2) * 0.5 }) }
    all.sort((a, b) => b.v - a.v || a.x - b.x || a.z - b.z); for (let gap = Math.max(r * 3.4, 3.4); out.length < n && gap > r * 2.3; gap *= 0.9) for (const c of all) { if (out.length >= n) break; if (out.every(([x, z]) => Math.hypot(x - c.x, z - c.z) >= gap)) out.push([c.x, c.z]) }
    if (out.length < n) warn(`g.board(): only ${out.length} of ${n} plots found room beside the roads.`, 'Ask for fewer, make the board larger, or the roads longer.'); return out
  }

  // ---- questions ----
  /** Metres to the edge of the nearest road; below 0 on it. */ toRoad(x: number, z: number) {
    let b = 99; for (const l of this.lines) { // every fifth point first, then those around the best
      let k = 0, d = Infinity; const n = l.length / 2; for (let i = 0; i < n; i += 5) { const e = (l[i * 2] - x) ** 2 + (l[i * 2 + 1] - z) ** 2; if (e < d) { d = e; k = i } } for (let i = Math.max(0, k - 5); i < Math.min(n, k + 6); i++) { const e = (l[i * 2] - x) ** 2 + (l[i * 2 + 1] - z) ** 2; if (e < d) d = e } b = Math.min(b, Math.sqrt(d) - this.width / 2) }
    for (const t of this.tails) b = Math.min(b, seg(x, z, t[0], t[1]) - this.width / 2); return b }
  /** Metres to the nearest water; below 0 in it. */ toWater(x: number, z: number) {
    if (x === this.wet.x && z === this.wet.z) return this.wet.d; const n = noise2(x * 0.9, z * 0.9, 4) * 0.22; let b = Math.min(99, nearest(x, z, this.streams) - (this.o.stream ?? 1.7) / 2 - n); for (const p of this.pools) b = Math.min(b, Math.hypot(x - p.x, z - p.z) - p.r - n * 1.6)
    this.wet.x = x; this.wet.z = z; return this.wet.d = b }
  /** What toWater() said last: the ground asks twice for each of its corners. */ private wet = { x: NaN, z: NaN, d: 0 }
  private coast(x: number, z: number, e = this.toEdge(x, z)) { return e - 0.55 - noise2(x * 0.45, z * 0.45, 5) * 0.55 }
  /** The same with the sea around it. */ private toShore(x: number, z: number) { return this.edge === 'sea' ? Math.min(this.toWater(x, z), this.coast(x, z) - 0.05) : this.toWater(x, z) }
  /** Metres to its edge; below 0 outside. */ toEdge(x: number, z: number) { const [w, d] = this.size, r = 1.6, ax = Math.abs(x) - (w / 2 - r), az = Math.abs(z) - (d / 2 - r); return r - (ax > 0 && az > 0 ? Math.hypot(ax, az) : Math.max(ax, az)) }
  private toLot(x: number, z: number) { let b = gap(99, x, z, this.lots); for (const f of this.o.free ?? []) b = Math.min(b, Math.hypot(x - f[0], z - f[1]) - f[2]); return gap(b, x, z, this.ends, 1.25) }
  /** Where roads begin and end inside the board: room for gates and a castle. */ private ends: Vector3[] = []
  /** Metres to whatever must stay free: roads, plots, water, houses, the edge. */ room(x: number, z: number) { const b = Math.min(this.toRoad(x, z), this.toLot(x, z), this.toWater(x, z) - 0.2, this.edge === 'land' ? 99 : this.toEdge(x, z)); return gap(b, x, z, this.taken) }
  /** Height of the ground. */
  height(x: number, z: number) {
    const road = this.toRoad(x, z), wet = this.toWater(x, z), lot = this.toLot(x, z), e = this.toEdge(x, z), calm = smooth(0.1, 2.2, Math.min(road, lot, wet)); let y = calm * (0.12 + 0.3 * noise2(x * 0.22 + this.phase, z * 0.22, 7) + 0.1 * noise2(x * 0.7, z * 0.7, 8)) * (this.style === 'toy' ? 0.8 : 1)
    if (this.edge === 'land') y += calm * smooth(0, -9, e) * (1.2 + 1.6 * noise2(x * 0.13, z * 0.13, 9)); else y *= smooth(0, 1.2, e); if (road < 0.2) y -= 0.035 * smooth(0.12, -0.1, road)
    if (wet < 0.5) y = Math.min(y, -0.5 * smooth(0.34, -0.55, wet) + y * smooth(-0.1, 0.5, wet))
    if (this.edge === 'sea') { const c = this.coast(x, z, e); if (c < 0.9) y = y * smooth(0, 0.9, c) - 0.95 * smooth(0.35, -1.5, c) }
    return y
  }

  // ---- a road that moves ----
  /**
   * @internal A bend this road could take instead, with a point for each of its own: clear of plots, houses, water, the edge and all roads. Undefined where there is no room.
   * far: metres it moves at most. The widest swing between from and to (shares of its length) wins. Plots that are free, by their number, may change places with the road.
   */
  detour(route: Route, far = 3.4, free: (plot: number) => boolean = () => false, from = 0.16, to = 0.84): { line: Vector3[]; plots: [number, Vector3][] } | undefined {
    const P = route.pts, n = P.length, half = this.width / 2, i0 = Math.floor(n * from), i1 = Math.floor(n * to), out = new Vector3(), side = new Vector3(); let best: { line: Vector3[]; plots: [number, Vector3][] } | undefined, most = 0
    const others = this.routes.filter((r) => r !== route).flatMap((r) => r.pts.filter((_, i) => i % 4 === 0)), own = P.filter((_, i) => i % 3 === 0)
    for (const wide of [0.07, 0.1, 0.14, 0.19]) for (let c = i0 + n * wide; c <= i1 - n * wide; c += n * 0.02) for (const s of [1, -1]) for (const k of [1, 0.8, 0.62, 0.48, 0.36]) {
      const a = Math.round(c - n * wide), b = Math.round(c + n * wide), amp = far * k; if (amp * (b - a) <= most) continue; let ok = true; const line: Vector3[] = [], swap = new Map<number, number>()
      for (let i = a; i <= b && ok; i++) {
        const u = (i - a) / (b - a), w = Math.sin(u * Math.PI) ** 1.6 * amp * s, p = P[i], q = P[Math.min(n - 1, i + 1)], o = P[Math.max(0, i - 1)]; side.set(q.z - o.z, 0, o.x - q.x).normalize(); out.copy(p).addScaledVector(side, w); line.push(out.clone()); if (i % 2 || Math.abs(w) < 0.05) continue; const { x, z } = out
        if (this.toEdge(x, z) < half + 0.7 || this.lots.some((l, j) => { const near = Math.hypot(l.x - x, l.z - z); if (near >= l.r + half + 0.08) return false; if (!free(j) || Math.abs(w) < 0.4) return true; if (near < (swap.get(j) ?? 99)) swap.set(j, near); return false }) || this.ends.some((l) => Math.hypot(l.x - x, l.z - z) < 2.2) || this.taken.some((t) => t.r > 0.3 && Math.hypot(t.x - x, t.z - z) < t.r + half * 0.75) || (this.o.free ?? []).some((f) => Math.hypot(f[0] - x, f[1] - z) < f[2] + half) || (this.toWater(x, z) < half * 0.6 && Math.abs(w) > 0.25)) ok = false
        else if (others.some((q) => Math.hypot(q.x - x, q.z - z) < this.width + 0.4) || own.some((q, j) => (j * 3 < a - 8 || j * 3 > b + 8) && Math.hypot(q.x - x, q.z - z) < this.width + 0.5)) ok = false
      }
      // No kinks: a bend that is tighter than the road is wide would fold over itself.
      if (ok) for (let i = 3; i < line.length - 3 && ok; i++) { const u = line[i - 3], v = line[i], w = line[i + 3], d = Math.abs(Math.atan2(v.x - u.x, v.z - u.z) - Math.atan2(w.x - v.x, w.z - v.z)); if (Math.min(d, Math.PI * 2 - d) > 0.95) ok = false }
      if (!ok) continue; const whole = P.map((p, i) => i >= a && i <= b ? line[i - a] : p.clone()), plots: [number, Vector3][] = []
      // A plot in the way goes to where the road was, if it has room there.
      for (const j of swap.keys()) { const l = this.lots[j]; let to: Vector3 | undefined, d = 1e9; for (let i = a; i <= b; i++) { const p = P[i], q = Math.hypot(p.x - l.x, p.z - l.z); if (q >= d || whole.some((r, n) => n % 2 === 0 && Math.hypot(r.x - p.x, r.z - p.z) < l.r + half + 0.05) || this.lots.some((o, n) => n !== j && Math.hypot(o.x - p.x, o.z - p.z) < o.r + l.r + 0.1) || plots.some(([, v]) => Math.hypot(v.x - p.x, v.z - p.z) < l.r * 2 + 0.1) || this.toWater(p.x, p.z) < l.r * 0.8) continue; d = q; to = p.clone() } if (!to) { ok = false; break } plots.push([j, to]) }
      if (ok) { most = amp * (b - a); best = { line: whole, plots } }
    } return best
  }
  /** @internal The road lies along other points from now on: rules at once, the ground as it is drawn with paint(). Trees in the way fall. */
  reroute(route: Route, to: Vector3[]) {
    const k = this.routes.indexOf(route), l = this.lines[k], n = l.length / 2 - 1, map = route.bend(to); for (let i = 0; i <= n; i++) { route.at(i / n * route.length, _at); l[i * 2] = _at.pos.x; l[i * 2 + 1] = _at.pos.z } for (const p of route.pts) p.y = this.height(p.x, p.z)
    this.plants.cut((t) => { const hit = !!t.item && this.toRoad(t.x, t.z) < Math.min(0.3, t.r * 0.5); if (hit && fxRng.next() < 0.6) this.g.fx('puff', [t.x, this.height(t.x, t.z) + 0.3, t.z], { scale: 0.5, sfx: false, color: this.pal.grass[0] }); return hit }); return map
  }
  /** @internal Draws the ground, the grass and the small things as the roads lie now, inside a box. last: with all that takes longer. */
  paint(x0: number, z0: number, x1: number, z1: number, last = false) {
    const geo = this.ground?.geometry; if (!geo) return; const P = geo.attributes.position as BufferAttribute, I = geo.attributes.aInfo as BufferAttribute, slab = this.edge !== 'sea' && this.edge !== 'land'
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (x < x0 || x > x1 || z < z0 || z > z1 || (slab && I.getW(i) > 0)) continue; I.setX(i, Math.min(9, this.toRoad(x, z))); P.setY(i, this.height(x, z)) } P.needsUpdate = I.needsUpdate = true
    const drawn = new Set<Puppets>(); for (const [p, i] of this.litter) { const q = p.list[i]; if (q.x < x0 || q.x > x1 || q.z < z0 || q.z > z1) continue; const seen = this.toRoad(q.x, q.z) > 0.05; if (seen !== q.seen) { q.seen = seen; drawn.add(p) } } for (const p of drawn) p.draw()
    if (!last) return; geo.computeVertexNormals(); this.plants.settle((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2)
    const f = this.field?.source; if (f) { const tex = f.uniforms.tMask.value, N = tex.image.width, step = f.half * 2 / (N - 1), a = tex.image.data as Uint8Array; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = -f.half + i * step, z = -f.half + j * step; if (x < x0 || x > x1 || z < z0 || z > z1) continue; const k = (j * N + i) * 4; a[k + 2] = a[k + 3] = Math.round(255 * smooth(0.04, 0.3, this.room(x, z))) } tex.needsUpdate = true }
  }

  /** @internal A plot goes somewhere else. */ movePlot(j: number, x: number, z: number) { const l = this.lots[j], e = this.plots[j]; l.x = x; l.z = z; if (e) e.pos.set(x, this.height(x, z), z) }
  /** @internal Is there a plot, a house or an end of a road within r of this place? */
  blocked(x: number, z: number, r: number) { return this.lots.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + r) || this.ends.some((l) => Math.hypot(l.x - x, l.z - z) < 1.3 + r) || this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r * 0.7) }
  /** @internal Clears a strip: no trees and small things on it, now and later. */
  clearWay(line: [number, number][], r: number) { const off = (x: number, z: number) => { let d = 99; for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)); d = Math.min(d, Math.hypot(ax + ex * t - x, az + ez * t - z)) } return d }; this.plants.cut((t) => !!t.item && off(t.x, t.z) < r + t.r * 0.6); const drawn = new Set<Puppets>(); for (const [p, i] of this.litter) { const q = p.list[i]; if (off(q.x, q.z) < r) { q.seen = false; drawn.add(p) } } for (const p of drawn) p.draw() }

  // ---- making it ----
  private land(): Mesh {
    const [w, d] = this.size, out = this.edge === 'sea' ? 1.6 : this.edge === 'land' ? 30 : 0, step = Math.max(0.26, Math.sqrt(w * d) / 90), axis = (half: number) => { const a: number[] = [], n = Math.ceil(half * 2 / step); for (let i = 0; i <= n; i++) a.push(-half + i / n * half * 2); if (out > 3) for (let q = step, x = half; x < half + out;) { q *= 1.28; x += q; a.push(x); a.unshift(-x) } else if (out) for (let x = step; x <= out + 0.01; x += step) { a.push(half + x); a.unshift(-half - x) } return a }
    const X = axis(w / 2), Z = axis(d / 2), slab = !out, pos: number[] = [], info: number[] = [], idx: number[] = [], nx = X.length, nz = Z.length, R = 1.6
    let shade: BufferGeometry | undefined; const put = (x: number, y: number, z: number, side = 0) => { pos.push(x, y, z); info.push(Math.min(9, this.toRoad(x, z)), Math.min(9, this.toShore(x, z)), this.toEdge(x, z), side) }
    // The corners of a slab are round: squares there are pressed into quarter circles.
    const round = (x: number, z: number): [number, number] => { const a = Math.abs(x) - (w / 2 - R), b = Math.abs(z) - (d / 2 - R); if (!slab || a <= 0 || b <= 0) return [x, z]; const k = Math.max(a, b) / Math.hypot(a, b); return [Math.sign(x) * (w / 2 - R + a * k), Math.sign(z) * (d / 2 - R + b * k)] }
    for (const z of Z) for (const x of X) { const [a, b] = round(x, z); put(a, this.height(a, b), b) }
    for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b = a + 1, c = a + nx, e = c + 1; if ((X[i] * Z[j] > 0) !== (i + j & 1) > 0) idx.push(a, c, b, b, c, e); else idx.push(a, c, e, a, e, b) }
    if (slab) { // the cut edge: a lip of turf, then layers of earth and stone
      const rim: number[] = []; for (let i = 0; i < nx - 1; i++) rim.push(i); for (let j = 0; j < nz - 1; j++) rim.push(j * nx + nx - 1); for (let i = nx - 1; i > 0; i--) rim.push((nz - 1) * nx + i); for (let j = nz - 1; j > 0; j--) rim.push(j * nx)
      const rows = [[0, 0.02], [0.07, -0.05], [0.09, -0.16], [0.03, -0.24], [0.03, -0.75], [0.0, -1.35], [-0.02, -1.5], ...(this.edge === 'clouds' ? [[-0.05, -1.9, 0.1], [-0.05, -3, 0.34], [-0.05, -4.6, 0.72], [0, -5.6, 0.97]] : [])], base = pos.length / 3
      rows.forEach(([o, y, far = 0], k) => rim.forEach((v) => { const x = pos[v * 3], z = pos[v * 3 + 2], cx = clamp(x, -w / 2 + R, w / 2 - R), cz = clamp(z, -d / 2 + R, d / 2 - R), l = Math.hypot(x - cx, z - cz) || 1, wob = k > 2 ? noise2(x * 1.7 + k, z * 1.7, 3) * (far ? 0.6 : 0.05) : 0; pos.push((x + (x - cx) / l * (o + wob)) * (1 - far), pos[v * 3 + 1] * (k < 3 ? 1 : 0) + y - (k ? 0 : 0.02), (z + (z - cz) / l * (o + wob)) * (1 - far)); info.push(9, 9, 0, k ? 1 : 0.001) }))
      const n = rim.length; if (this.g.render.quality.name === 'low') { // for its shadow the outline and the bottom are enough
        const p: number[] = [0, -1.5, 0], q: number[] = []; for (const y of [-0.2, -1.5]) for (const v of rim) p.push(pos[v * 3], y, pos[v * 3 + 2]); for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; q.push(a, b, a + n, b, b + n, a + n, 0, a + n, b + n) } shade = new BufferGeometry(); shade.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); shade.setIndex(q); shade.computeVertexNormals()
      }
      for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < n; i++) { const a = base + k * n + i, b = base + k * n + (i + 1) % n, c = a + n, e = b + n; idx.push(a, b, c, b, e, c) }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 4)); geo.setIndex(idx); geo.computeVertexNormals()
    const m = new Mesh(geo, this.turf()); m.name = 'board'; m.receiveShadow = true; m.castShadow = slab; m.userData.noRoof = true; if (shade) this.g.render.shades.set(m, shade); this.g.onEnd(() => { geo.dispose(); shade?.dispose() }); return m
  }
  /** The paint of the ground: everything is decided per pixel from the distances to road, water and edge, so borders stay crisp however near one looks. */
  private turf() {
    const p = this.pal, M = this.mood, real = this.style === 'real', c = (s: string) => ({ value: toColor(real ? mute(s, 0.25, 0.86) : s) }), m = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); m.name = 'board ground'
    const u = { tDice: { value: dice() }, uG1: c(p.grass[0]), uG2: c(p.grass[1]), uP1: c(p.path[0]), uP2: c(p.path[1]), uS1: c(p.soil[0]), uS2: c(p.soil[1]), uRock: c(p.rock), uSand: c(this.biome === 'volcano' ? '#5a4640' : this.biome === 'snow' ? '#cfd6de' : this.biome === 'swamp' ? '#5a4a30' : this.biome === 'graveyard' ? '#7a7466' : '#ecd9a4'), uM1: c(M.mix[0]), uM2: c(M.mix[2]), uL1: c(M.litter?.[0] ?? '#ffffff'), uL2: c(M.litter?.[1] ?? '#ffffff'), uL3: c(M.litter?.[2] ?? '#ffffff'), uGlow: { value: toColor(M.glow) }, uHot: { value: toColor(M.cracks ?? '#000000') }, /** How much of the two mixtures, of litter and of paving. */ uMix: { value: new Vector4(M.mix[1], M.mix[3], M.litter?.[3] ?? 0, M.paved ?? 0) }, /** Ripples of wind, wet hollows, glowing cracks, and how dark it is. */ uMore: { value: new Vector4(M.ripples ?? 0, M.wet ?? 0, M.cracks ? 1 : 0, 0) }, uHalf: { value: this.width / 2 }, uPart: { value: new Vector4() }, uLamp: { value: Array.from({ length: 14 }, (_, i) => this.lamps[i] ?? new Vector4()) } }
    u.uPart.value.set(...parted(u.uG1.value, u.uG2.value, u.uP1.value, u.uP2.value, M.paved ?? 0)); this.g.frame(() => { for (let i = 0; i < this.lamps.length; i++) u.uLamp.value[i] = this.lamps[i]; u.uMore.value.w = clamp(this.g.sky.now.dark * 1.3) })
    this.g.onEnd(() => m.dispose()); return hook(m, { name: 'turf', uniforms: u, flags: { TOY: this.style === 'toy', REAL: real }, attrs: '#if !SHADOW\naInfo: vec4f,\n#endif', vary: 'info: vec4f', defs: TURF, vertex: '#if !SHADOW // a simpler shape casts the shadows\nv.info = in.aInfo;\n#endif', surface: /* wgsl */`
      let t = turf(v.at, v.info, spot.slope); s.albedo = t.color; s.rough = mix(s.rough, 0.16, t.wet); var l = 0.0; for (var i = 0; i < 14; i++) { let q = m.uLamp[i]; if (q.z <= 0.0) { break; } l += pow(max(0.0, 1.0 - distance(v.at.xz, q.xy) / q.z), 1.7); }
      s.glow += m.uHot * t.hot * 0.8 + t.color * (t.lit * (0.04 + 0.3 * m.uMore.w) + m.uGlow * min(l, 1.4) * m.uMore.w * 0.8); // by night one still sees where the road runs` })
  }

  /** Pond, stream and sea in one sheet; its colours and foam follow the distance to the shore. */
  private lake() {
    const [w, d] = this.size, sea = this.edge === 'sea', land = this.edge === 'land', half = (this.o.stream ?? 1.7) / 2, pos: number[] = [], shore: number[] = [], idx: number[] = [], step = 0.4, more = sea ? 5 : land ? 22 : 0, x0 = -w / 2 - more, z0 = -d / 2 - more, nx = Math.ceil(-x0 * 2 / step), nz = Math.ceil(-z0 * 2 / step), sx = -x0 * 2 / nx, sz = -z0 * 2 / nz, id = new Map<number, number>()
    const flow = (x: number, z: number) => { let b = 99, along = 0, run = 0; for (const s of this.streams) { run = 0; for (let i = 0; i + 1 < s.length; i++) { const l = Math.hypot(s[i + 1].x - s[i].x, s[i + 1].z - s[i].z), q = seg(x, z, s[i], s[i + 1]); if (q < b) { b = q; along = run + clamp(((x - s[i].x) * (s[i + 1].x - s[i].x) + (z - s[i].z) * (s[i + 1].z - s[i].z)) / (l * l || 1)) * l } run += l } } return { b, along } }
    const at = (i: number, j: number) => { const k = j * (nx + 1) + i; let v = id.get(k); if (v === undefined) { v = pos.length / 3; id.set(k, v); const x = x0 + i * sx, z = z0 + j * sz, f = flow(x, z); pos.push(x, this.level, z); shore.push(this.toShore(x, z), f.along, (1 - smooth(half, half + 0.7, f.b)) * (land ? 1 : smooth(0.1, 1.2, this.toEdge(x, z)))) } return v }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (Math.min(this.toShore(x0 + (i + 0.5) * sx, z0 + (j + 0.5) * sz)) > 0.75) continue; const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), e = at(i + 1, j + 1); idx.push(a, c, b, b, c, e) }
    if (sea) { const F = 130, b = pos.length / 3; for (const [x, z] of [[-F, -F], [F, -F], [F, F], [-F, F], [x0, z0], [-x0, z0], [-x0, -z0], [x0, -z0]]) { pos.push(x, this.level, z); shore.push(-9, 0, 0) } for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; idx.push(b + i, b + 4 + i, b + n, b + n, b + 4 + i, b + 4 + n) } }
    if (!idx.length) return; const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => i % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute('aShore', new BufferAttribute(new Float32Array(shore), 3)); geo.setIndex(idx)
    const p = this.pal, hot = this.biome === 'volcano', toy = this.style === 'toy', real = this.style === 'real', m = new MeshStandardMaterial({ roughness: hot ? 0.9 : toy ? 0.22 : 0.12, metalness: 0 }); m.name = 'board water'
    hook(m, { name: 'pond', uniforms: { tDice: { value: dice() }, uW1: { value: toColor(real ? mute(p.water[0], 0.35, 0.72) : p.water[0]) }, uW2: { value: toColor(real ? mute(p.water[1], 0.3, 0.6) : p.water[1]) }, uFoam: { value: toColor(p.foam ?? '#ffffff') } }, flags: { HOT: hot, WIDE: sea ? '3.2' : '1.0', RIPPLE: toy ? '0.17' : '0.31', FLOES: !!this.mood.ice }, attrs: 'aShore: vec3f', vary: 'shore: vec3f', defs: POND, vertex: 'v.shore = in.aShore;', surface: 's.albedo = pond(v.at.xz, v.shore); s.normal = normalize(s.normal + rippled(v.at.xz));\n#if HOT\ns.glow += s.albedo * s.albedo * 1.5;\n#endif' })
    const mesh = new Mesh(geo, m); mesh.name = 'board water'; mesh.receiveShadow = true; mesh.userData.noCollide = mesh.userData.noRoof = true; this.g.scene.add(mesh); this.g.onEnd(() => { geo.dispose(); m.dispose() })
  }
  /** Clouds the board floats on. */
  private puffs() {
    const g = this.g, [w, d] = this.size, puff = g.model((m) => { m.paint('#ffffff'); m.blob([[0, 0, 0, 1.5], [1.5, -0.2, 0.3, 1.1], [-1.5, -0.2, -0.2, 1.2], [0.5, 0.1, -1, 1], [-0.5, 0, 1, 1.05]], 0.5, 22) }, { shade: 0.4, shape: 'none' }), list: { e: Entity; x: number; z: number; s: number; y: number }[] = []
    for (let i = 0; i < 46; i++) { const a = this.rng.range(0, 6.283), r = this.rng.range(0.9, 2.4), x = Math.cos(a) * (w / 2 + 1) * r, z = Math.sin(a) * (d / 2 + 1) * r, s = this.rng.range(1, 2.3), y = -2.2 - this.rng.range(0, 1.6) - (this.toEdge(x, z) > -2 ? 1 : 0); list.push({ e: puff.put({ pos: [x, y, z], rot: a, scale: s, body: 'none', shadow: false } as any), x, z, s, y }) }
    g.frame(() => list.forEach((c, i) => { c.e._ob.position.set(c.x + Math.sin(g.time * 0.05 + i) * 1.5, c.y + Math.sin(g.time * 0.3 + i * 2) * 0.08, c.z) }))
  }
  /** Planks wherever a road meets water. */
  private bridges() {
    const c = this.craft; for (const r of this.routes) { let from = -1; const at = { pos: new Vector3(), dir: new Vector3() }; for (let s = 0; s <= r.length; s += 0.2) { r.at(s, at); const wet = Math.min(this.toWater(at.pos.x, at.pos.z)) < 0.25; if (wet && from < 0) from = s; if ((!wet || s + 0.2 > r.length) && from >= 0) { const a = Math.max(0, from - 0.35), b = Math.min(r.length, s + 0.2), w = this.width + 0.3, n = Math.ceil((b - a) / 0.24); from = -1; this.still((m) => { for (let i = 0; i <= n; i++) { r.at(a + (b - a) * i / n, at); const yaw = Math.atan2(at.dir.x, at.dir.z), lift = Math.sin(i / n * Math.PI) * 0.03; m.paint(shade(c.wood, 0.9 + 0.2 * m.rng.next()), 'wood'); m.box(w, 0.07, (b - a) / n * 0.86, 0.015).turn(0, yaw).at(at.pos.x, lift - 0.03, at.pos.z); m.paint(c.beam, 'wood'); if (i % 3 === 0 || i === n) for (const q of [-1, 1]) m.box(0.09, 0.62, 0.09, 0.015).turn(0, yaw).at(at.pos.x + Math.cos(yaw) * q * w / 2, 0.02, at.pos.z - Math.sin(yaw) * q * w / 2); if (i < n) for (const q of [-1, 1]) m.box(0.05, 0.05, (b - a) / n + 0.03, 0.01).turn(0, yaw).at(at.pos.x + Math.cos(yaw) * q * w / 2, 0.27, at.pos.z - Math.sin(yaw) * q * w / 2) } }, 0, 0, 0) } } }
  }
  private site(x: number, z: number, r: number): Entity {
    const c = this.craft, ring = this.plotModel ??= this.g.model((m) => { lean(m, this.g.render.quality.name === 'low'); m.paint(shade(c.stone, 1.12), 'stone'); m.cylinder(r * 0.86, 0.07, { sides: 24, bevel: 0.02 }).at(0, 0.035); for (let i = -2; i <= 2; i++) { const x = i * r * 0.25; m.paint(shade(c.wood, 0.94 + ((i * 7 + 14) % 5) * 0.06), 'wood'); m.box(r * 0.235, 0.05, 2 * Math.sqrt(Math.max(0.01, (r * 0.7) ** 2 - x * x)), 0.012).at(x, 0.072) } m.around(13, r * 0.9, (i) => { m.paint(shade(c.stone, i % 2 ? 1.18 : 1.02), 'stone'); m.box(r * 0.36, 0.15, 0.2, 0.045).at(0, 0.06) }) }, { shape: 'none' })
    const e = ring.put({ pos: [x, this.height(x, z), z], tag: 'plot', body: 'none' }) as Entity; e.data.radius = r; e.data.top = 0.09; return e
  }
  private plotModel?: ReturnType<Game['model']>
  private stills: { make: (m: any) => void; x: number; y: number; z: number; yaw: number; s: number }[] = []
  /** @internal Scenery that never moves; all of it becomes one drawing. */
  still(make: (m: any) => void, x: number, y: number, z: number, yaw = 0, s = 1) { this.stills.push({ make, x, y, z, yaw, s }) }
  /** @internal */ fuse() {
    const g = this.g, all = new Object3D(); for (const { make, x, y, z, yaw, s } of this.stills) { const o = g.model((m) => make(lean(m, g.render.quality.name === 'low')), { shape: 'none', seed: 1 + Math.round(Math.abs(x * 7 + z * 13)) }).copy(); o.position.set(x, y, z); o.rotation.y = yaw; o.scale.setScalar(s); all.add(o) } this.stills = []; if (!all.children.length) return
    const geo = join(all), m = new Mesh(geo, sculptMaterial()); m.name = 'board scenery'; m.receiveShadow = true; m.castShadow = g.render.quality.name !== 'low'; m.userData.noCollide = true; g.scene.add(m); g.onEnd(() => geo.dispose())
  }
  /** Trees and undergrowth: groves at the back and the sides, nothing that hides a road. */
  private grow(k: number) {
    this.fuse(); if (k <= 0) return; const [w, d] = this.size, { rng, pal } = this, land = this.edge === 'land', area = w * d, put = (names: string[], n: number, tall: boolean) => {
      const reach = land ? 13 : 0
      for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) {
        const x = rng.range(-w / 2 - reach, w / 2 + reach), z = rng.range(-d / 2 - reach * 0.6, d / 2 + reach), out = this.toEdge(x, z), grove = noise2(x * 0.33 + 40, z * 0.33, 11), name = rng.pick(names), s = (SCALE[name] ?? (tall ? 0.23 : 0.42)) * rng.range(0.82, 1.22) * (land && out < -1 ? 1.25 : 1), room = this.room(x, z), front = land && z < -d / 2 + 0.5
        if (tall ? grove < 0.05 && rng.next() < 0.75 : rng.next() < 0.3) continue; if (front && tall && z > -d / 2 - 3) continue
        const need = tall ? 0.95 : 0.34; if (room < need || (tall && this.hides(x, z))) continue; if (this.toRoad(x, z) < (tall ? 2.6 : 1.9) * rng.next() + (tall ? 0.7 : 0.2)) continue; /* thin beside the road, thick towards the edge */ if (!this.plants.free(x, z, tall ? 0.5 : 0.22)) continue
        const t = this.plants.put(name, x, z, rng, { scale: s, solid: false }); t.r = tall ? 0.45 : 0.2; i++
      } }
    put(pal.trees, Math.round((land ? area * 0.4 : area * 0.21) * k), true); put(pal.low, Math.round((land ? area * 0.36 : area * 0.17) * k), false); this.strew(k); this.bloom(Math.round(area * 0.75 * k))
  }
  /** Would a tree here stand between the eye and a road or plot? The eye looks along +Z, on upright phones along +X. */
  private hides(x: number, z: number) { for (const q of [0.7, 1.3, 1.9]) if (this.toRoad(x, z + q) < (q > 1.5 ? -0.3 : 0.05) || this.toLot(x, z + q) < 0.75 || this.toRoad(x + q, z) < -0.15) return true; return false }
  /** Flowers: one drawing. */
  private bloom(n: number) {
    const cols = this.pal.flowers; if (!cols.length || n < 1) return; const g = this.g; if (g.render.quality.name === 'low') n = Math.ceil(n / 2); const P = new Puppets(g, g.model((m) => { m.part('body_dye', [0, 0, 0], () => { m.paint('#ffffff'); m.plate(Array.from({ length: 10 }, (_, i): [number, number] => { const a = i * 0.6283, r = i % 2 ? 0.034 : 0.08; return [Math.cos(a) * r, Math.sin(a) * r] }), 0.012, 0).turn(-Math.PI / 2).at(0, 0.12) }); m.paint('#ffcf40'); m.cylinder(0.03, 0.03, { sides: 5, bevel: 0 }).at(0, 0.135) }, { shade: 0.1 }).copy(), n, false)
    for (let i = 0, t = 0; i < n && t < n * 8; t++) { const x = this.rng.range(-this.size[0] / 2, this.size[0] / 2), z = this.rng.range(-this.size[1] / 2, this.size[1] / 2), v = noise2(x * 0.5, z * 0.5, 21); if (v < 0.1 || this.room(x, z) < 0.12 || this.toRoad(x, z) < 2.6 * this.rng.next()) continue; P.add(x, this.height(x, z) - 0.01, z, { yaw: t, scale: this.rng.range(0.7, 1.15), dye: cols[Math.floor((noise2(x * 0.3, z * 0.3, 22) + 1) * 0.5 * cols.length) % cols.length] }); this.litter.push([P, i]); i++ } P.draw()
  }
  /** Blades of grass, where the style and the device have them. */
  private lawn(k: number) { const b = this.pal.blades * k; if (b <= 0) return; const g = this.g, toy = this.style === 'toy', f = this.field = new GrassField(g, boardSource(g, this), { kind: 'grass', tall: toy ? 0.1 : 0.15, density: (toy ? 95 : 120) * Math.min(1.3, b), width: toy ? 0.015 : 0.011, tip: this.pal.grass[1], tipMix: 0.35, patchy: 0.25 }); this.adopt(undefined, f); g.scene.add(f.root) }
  /** @internal colour of the turf at a place, for the blades on it */
  tone(x: number, z: number, out: { r: number; g: number; b: number }) { const v = smooth(-0.35, 0.35, noise2(x * 0.5, z * 0.5, 31)), [a, b] = this.greens ??= this.pal.grass.map((c) => toColor(this.style === 'real' ? mute(c, 0.25, 0.86) : c).clone()); out.r = a.r + (b.r - a.r) * v; out.g = a.g + (b.g - a.g) * v; out.b = a.b + (b.b - a.b) * v }
  private greens?: Color[]

  /** @internal the view has just been set anew, and not by a player */ settling = false
  /** Shows all roads and plots as near as they fit, whatever the shape of the screen, and none of them under the display; upright phones see it turned, so that its long side runs up. */
  frame() {
    if (this.o.camera === false) return; const g = this.g, [w, d] = this.size, { rigs } = g.render, rig = g.camera, _q = new Vector3(); let was = 0, views = 1, stood = -1, due = 0, early = true, turned = false, far = 0, lens: Picture, home: Stand, now: Stand; let parts: Box[] = []; const right = (x: number, z: number) => turned ? z : -x, into = (x: number, z: number) => turned ? x : z
    /** What has to be seen: plots, both ends of every road, and the roads themselves. */
    const core = (): Sight[] => { const all: Sight[] = [], note = (x: number, z: number, r: number, tall: number, counts?: number) => { all.push({ x: right(x, z), z: into(x, z), r, tall, counts }) }; for (const l of this.lines) for (let i = 0; i < l.length; i += 8) if (this.toEdge(l[i], l[i + 1]) > 0.6) note(l[i], l[i + 1], 1, 0.9, 0.1); for (const p of this.lots) note(p.x, p.z, 1, 1.7); for (const e of this.ends) note(e.x, e.z, 1.2, 2.1, 1.2); return all }
    const stand = (s: Stand, first: boolean) => {
      now = s; const { x, z, dist } = s, at: [number, number, number] = turned ? [z, 0, x] : [-x, 0, z]; for (const r of rigs /* each part of a divided picture shows the whole board */) r.follow(at, { mode: 'top', height: 0, distance: dist, pitch: lens.pitch, yaw: turned ? Math.PI / 2 : 0, fov: 36, pan: true, zoom: [dist * 0.4, Math.max(far * 1.05, dist * 1.02)], bounds: [Math.min(-w * 0.36, at[0]), Math.min(-d * 0.36, at[2]), Math.max(w * 0.36, at[0]), Math.max(d * 0.36, at[2])], ...(first ? { blend: 0 } : {}) } as any); this.settling = true
    }
    const fitting = () => {
      const [, , W, H] = g.render.rects()[0], aspect = W / H, first = !was, { room } = g.ui ?? {}
      if (Math.abs(aspect - was) >= 0.01 || rigs.length !== views) {
        was = aspect; views = rigs.length; stood = -1; early = true; turned = this.turned = aspect < 0.85 && w > d * 1.1; const foot = this.edge === 'table' ? TABLE_Y + 0.25 : 0, across = turned ? d : w, deep = turned ? w : d; lens = { pitch: turned ? 1.1 : aspect > 1.9 ? 0.95 : 0.87, half: Math.tan(36 * (aspect < 1 ? Math.min(1.45, 1 + (1 - aspect) * 0.75) : 1) /* upright screens see taller */ * Math.PI / 360), aspect, top: 0.8, low: 0.93 }; this.brass?.(turned); this.lay?.()
        // The nearest view in which everything that counts is inside, with air at the top for the display. Without roads: the whole board.
        const whole = fit({ ...lens, low: turned ? 0.82 : foot ? 0.97 : 0.93 }, [...[-1, 1].flatMap((q) => [{ x: q * across / 2, z: deep / 2, r: 0, tall: 0.8 }, { x: q * across / 2, z: -deep / 2, r: 0, tall: foot / 2 }]), { x: 0, z: -deep / 2 - (foot ? 0.75 : 0), r: 0, tall: foot }]), all = core(); far = whole.dist; home = all.length ? fit(lens, all) : whole; if (home.dist > whole.dist) home = whole; stand(home, first || g.time < 1)
      }
      // What covers something that counts makes the view go back a little, and aside: once for each new part of the display, never under the hand of a player who has gone somewhere himself.
      // A part counts when it has stood still for a moment: while faces and letters load, a card is as large as the screen for a picture or two. What stood there at the very start is forgotten again.
      if (g.demo || !room || views > 1 || g.time < 0.1) return; if (room.stood !== stood) { stood = room.stood; due = g.time < 0.35 ? g.time : g.time + 0.3 } if (g.time < due) return; due = Infinity; if (early) parts = []; early = g.time < 0.35; let more = false; const holds = (a: Box, b: Box) => a.l < b.l + 0.01 && a.r > b.r - 0.01 && a.t < b.t + 0.01 && a.b > b.b - 0.01 /* a part that was larger once will be again */
      for (const p of room.stays()) { const b: Box = { l: (p.l - 8) / W * 2 - 1, r: (p.r + 8) / W * 2 - 1, t: 1 - (p.b + 8) / H * 2, b: 1 - (p.t - 8) / H * 2 }; if (parts.some((q) => holds(q, b))) continue; parts = parts.filter((q) => !holds(b, q)); parts.push(b); more = true }
      const t = rig.target; if (!more || !(t instanceof Vector3) || Math.abs(t.x - (turned ? now.z : -now.x)) + Math.abs(t.z - (turned ? now.x : now.z)) + Math.abs(rig.distance - now.dist) > 0.3) return; const all = core(); const s = hidden(lens, home, all, parts) < 0.12 ? home : clearOf(lens, home, all, parts); if (hidden(lens, now, all, parts) < 0.12 && now.dist < s.dist * 1.04) return; if (Math.abs(s.x - now.x) + Math.abs(s.z - now.z) + Math.abs(s.dist - now.dist) > 0.15) stand(s, g.time < 0.35)
    }
    fitting(); g.frame(() => { this.settling = false; fitting(); rig.o.edge = rig.distance < now.dist * 0.9 /* as long as all of it is in sight, a mouse at the rim pushes nothing */ }); if (this.edge !== 'table' && this.edge !== 'clouds') return
    // The table blurs, the roads do not: whatever of them, of plots and gates is in the picture lies in the sharp part of it, however near one looks.
    const P = g.render.pipeline.post, spots = [...this.lots, ...this.ends, ...this.lines.flatMap((l) => Array.from({ length: Math.ceil(l.length / 10) }, (_, i) => ({ x: l[i * 10], z: l[i * 10 + 1] })))]; P.dof = Math.max(P.dof, 1.35); g.frame(() => {
      let near = 1e9, deep = 0; for (const { three: cam } of rigs) { const e = cam.matrixWorld.elements, half = Math.tan(cam.fov * Math.PI / 360) * 1.05, { x: X, y: Y, z: Z } = cam.position; for (const p of spots) { _q.set(p.x - X, 0.5 - Y, p.z - Z); const z = -(_q.x * e[8] + _q.y * e[9] + _q.z * e[10]); if (z < 1 || Math.abs(_q.x * e[0] + _q.y * e[1] + _q.z * e[2]) > z * half * cam.aspect || Math.abs(_q.x * e[4] + _q.y * e[5] + _q.z * e[6]) > z * half) continue; near = Math.min(near, z); deep = Math.max(deep, z) } }
      if (deep) { P.focus = (near + deep) / 2; P.focusRange = Math.max(3, (deep - near) * 1.5 + 1) }
    })
  }
}
/**
 * Roads part from their land in lightness, whatever both are made of: a road is nearly twice as light as the calm ground beside it, or, on sand and snow, less than half as light.
 * Gives factors for that ground and for the road, and 1 for a light road, -1 for a dark one. Light falls on both alike, so it holds at every hour; by night the lighter of the two shines a little.
 */
function parted(g1: Color, g2: Color, p1: Color, p2: Color, paved: number): [number, number, number, number] {
  const lum = (c: Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, land = (lum(g1) * 0.58 + lum(g2) * 0.42) * 0.85, way = lum(p1) * (1 - paved * 0.3) + lum(p2) * paved * 0.24, light = way >= land, k = (light ? 1.95 : 0.41) * land / way, more = light ? Math.max(1, k) : Math.min(1, k), road = Math.min(more ** 0.35, 0.95 / Math.max(p1.r, p1.g, p1.b))
  return [road / more, road, light ? 1 : -1, 0]
}
/** info: metres to the road, to the water and to the edge, and above 0 on the side where the slab is cut. */
const TURF = /* wgsl */`#include dice
struct Turf { color: vec3f, wet: f32, hot: f32, lit: f32 }
fn turf(at: vec3f, info: vec4f, slope: vec3f) -> Turf {
  // Soft blots of all sizes, each twice as fine as the one before. Three neighbours make a pattern, and every one of them has four channels to give.
  let p = at.xz; let a = hills(p * 0.35); let b = hills(p * 0.68 + 7.3); let c = hills(p * 1.45 + 3.1); let d = hills(p * 3.1 + 5.7); let e = hills(p * 6.9 + 1.9); let f = hills(p * 14.3 + 9.2); let h = hills(p * 27.0 + 2.6);
  let big = a.r * 0.5 + b.r * 0.3 + c.r * 0.2; let mid = c.g * 0.5 + d.r * 0.3 + e.r * 0.2; let fine = e.g * 0.5 + f.r * 0.3 + h.r * 0.2; let grain = fine - 0.5; let blot = vec4f(b.gba, a.g) * 0.5 + vec4f(c.bar, b.b) * 0.3 + vec4f(d.gba, c.a) * 0.2; var col: vec3f; var wet = 0.0; var hot = 0.0; let top = step(info.w, 0.0004);
#if TOY
  let flock = h.g * 0.55 + hills(p * vec2f(47, 61)).b * 0.45; col = mix(m.uG1 * vec3f(0.62, 0.74, 0.6), m.uG1, smoothstep(0.2, 0.5, big * 0.6 + mid * 0.4)); col = mix(col, m.uG2 * vec3f(1.04, 1, 0.86), smoothstep(0.46, 0.74, big * 0.55 + mid * 0.45)); col = mix(col, m.uS1 * 1.05, 0.55 * smoothstep(0.7, 0.8, blot.z + (flock - 0.5) * 0.2)) * (0.66 + 0.6 * flock);
#else
  col = mix(m.uG1 * 0.86, m.uG2, smoothstep(0.25, 0.75, big * 0.65 + mid * 0.35)) * (0.8 + 0.4 * fine);
#endif
#if REAL
  col = mix(col, m.uS1 * 0.95, 0.5 * smoothstep(0.62, 0.75, blot.z));
#endif
  col = mix(col, m.uM1 * (0.72 + 0.56 * fine), m.uMix.x * smoothstep(0.5, 0.58, blot.x + grain * 0.16) * 0.85); col = mix(col, m.uM2 * (0.75 + 0.5 * fine), m.uMix.y * smoothstep(0.56, 0.64, blot.y + grain * 0.16) * 0.8);
  if (m.uMore.x > 0.0) { let w = sin(p.y * 6.5 + blot.w * 14.0 + p.x * 1.2); col *= 1.0 + m.uMore.x * (0.1 * w + 0.07 * smoothstep(0.6, 1.0, w)); }
  if (m.uMore.y > 0.0) { wet = m.uMore.y * smoothstep(0.62, 0.68, blot.z + grain * 0.08); col = mix(col, m.uS2 * vec3f(0.55, 0.62, 0.55), wet * 0.85); }
  if (m.uMix.z > 0.0) { let q = p * 6.5 + (mid - 0.5) * 1.4; let many = m.uMix.z * (0.35 + 1.3 * smoothstep(0.35, 0.7, blot.w)); for (var i = 0; i < 2; i++) { // two layers of what has fallen
    let l = strewn(select(q, q * 1.37 + 40.0, i > 0)); let r = 0.27 - 0.03 * f32(i); let k = fract(l.w + 0.33 * f32(i)); col = mix(col, select(select(m.uL3, m.uL2, k < 0.7), m.uL1, k < 0.36), (1.0 - crisp(r, r, l.x)) * step(1.0 - many * (1.0 - 0.2 * f32(i)), l.z) * 0.92);
  } }
  if (m.uMore.z > 0.0) { let gap = strewn(p * 0.36 + (vec2f(mid, fine) - 0.5) * 0.42).y; let part = smoothstep(0.46, 0.62, blot.w); hot = (1.0 - smoothstep(0.008, 0.028 + 0.03 * part, gap) + 0.16 * (1.0 - smoothstep(0.0, 0.2, gap))) * part * (0.75 + 0.25 * sin(g.time * 1.3 + big * 9.0)); col *= 1.0 - 0.45 * part * (1.0 - smoothstep(0.03, 0.12, gap)); }
  // calm beside the road, rich towards the edge
  let quiet = (1.0 - smoothstep(0.5, 2.7, min(info.x, 9.0) + (mid - 0.5) * 0.7)) * top; var even = mix(m.uG1, m.uG2, 0.42 + 0.2 * (big - 0.5)); even = mix(vec3f(dot(even, vec3f(0.3, 0.55, 0.15))), even, 0.8) * (0.8 + 0.1 * fine) * m.uPart.x; col = mix(col, even, quiet * 0.84); hot *= 1.0 - quiet; wet *= 1.0 - quiet * 0.8;
  // a trodden border, the road itself, ruts and pebbles in it
#if TOY
  let wob = (d.g - 0.5) * 0.1; let road = info.x + wob; var way = mix(m.uP2, m.uP1, crisp(0.1, 0.1, -road)) * (0.78 + 0.26 * mid + 0.16 * fine); let rut = 0.2; let stone = vec4f(3.1, 0.17, 0.17, 0.6); let rim = vec4f(select(m.uG2 * 1.04, m.uG1 * vec3f(0.42, 0.45, 0.36), m.uPart.z > 0.0), 0.9); let wide = 0.26;
#else
  let wob = (d.g - 0.5) * 0.2 + grain * 0.16; let road = info.x + wob; var way = mix(m.uP2, m.uP1, smoothstep(0.0, 0.3, -road)) * (0.8 + 0.38 * fine); let rut = 0.12; let stone = vec4f(4.0, 0.2, 0.24, 0.55); let rim = vec4f(select(m.uG2, m.uG1 * 0.55, m.uPart.z > 0.0), 0.7); let wide = 0.32;
#endif
  let on = 1.0 - crisp(0.0, 0.0, road); let r = abs(abs(info.x + m.uHalf) - 0.3); way *= 1.0 - rut * exp(-r * r * 260.0) * smoothstep(0.2, 0.6, b.a + 0.2);
  if (m.uMix.w > 0.0) { let l = strewn(p * 2.5); way = mix(way, mix(m.uP2 * 0.62, mix(m.uP1, m.uP2, l.z * 0.75) * (0.88 + 0.3 * fine + 0.12 * (1.0 - l.x)), crisp(0.07, 0.11, l.y)), m.uMix.w * smoothstep(0.02, 0.2, (l.z - 0.5) * 0.2 - road)); }
  if (m.uMix.w < 1.0) { let l = strewn(p * stone.x); way = mix(way, mix(m.uP2, m.uRock, 0.35) * (0.9 + l.z * 0.3), (1.0 - crisp(stone.y, stone.z, l.x)) * step(stone.w, l.z) * 0.75 * (1.0 - m.uMix.w)); }
  way = mix(way, m.uP1 * (0.94 + 0.12 * fine), 0.45); way = mix(way, m.uP1 * (0.95 + 0.17 * m.uPart.z), (1.0 - smoothstep(0.05, 0.09, abs(road + 0.1))) * 0.5) * m.uPart.y;
  col = mix(mix(col, rim.rgb, (1.0 - smoothstep(0.0, wide, road)) * rim.a), way, on);
  col = mix(col, m.uSand * (0.92 + 0.14 * fine), (1.0 - crisp(0.24, 0.26, min(info.y + wob * 0.6, 9.0))) * (1.0 - on));
  col = mix(col, mix(m.uRock, m.uS1, 0.35) * (0.75 + 0.5 * mid), crisp(0.28, 0.34, 1.0 - abs(normalize(slope).y) + grain * 0.1) * (1.0 - on) * step(info.w, 0.5));
  // the cut side: turf, earth, a pale seam, stones
  let x = p.x + p.y; let y = at.y + (hills(vec2f(x * 0.7, 3)).r - 0.5) * 0.3 + (hills(vec2f(x * 3.1, 9)).r - 0.5) * 0.07; if (info.w > 0.0005) {
    var side = mix(mix(m.uS2 * 0.62, m.uS1, crisp(-0.62, -0.62, y)), m.uRock * 0.62, 1.0 - crisp(-1.12, -1.12, y)); side = mix(side, m.uS1 * 1.38, crisp(0.0, 0.0, 0.045 - abs(y + 0.42)) * 0.85); side = mix(side, m.uRock * 0.95, crisp(0.0, 0.0, 0.05 - abs(y + 0.8)) * 0.7); side = mix(side, m.uS2 * 0.5, crisp(0.0, 0.0, 0.025 - abs(y + 1.12))) * (0.8 + 0.4 * hills(vec2f(x * 7.0, at.y * 15.0)).r);
    let l = strewn(vec2f(p.x + p.y * 1.3, at.y * 1.6) * 2.6); side = mix(side, m.uRock * (0.75 + 0.45 * l.z) * (1.2 - l.x), (1.0 - crisp(0.3, 0.3, l.x)) * step(0.66, l.z)); wet = 0.0; col = mix(side, m.uG1 * 0.92, crisp(-0.17, -0.17, at.y + (hills(vec2f(x * 5.0, 1)).r - 0.5) * 0.14));
  }
  hot *= (1.0 - on) * top; return Turf(mix(col, m.uHot, clamp(hot, 0.0, 1.0)), wet * (1.0 - on), hot, select(quiet * (1.0 - on) * 0.4, on, m.uPart.z > 0.0));
}`
/** shore: metres to the land (below 0 on the water), metres along a stream, and how much of one it is. */
const POND = /* wgsl */`#include dice
fn rippled(p: vec2f) -> vec3f { let t = g.time * 0.5; let r = hills(p * 3.4 + vec2f(t, t * 0.7)).rg + hills(p * 3.8 - vec2f(t * 0.8, t * 0.5) + 5.0).ba - 1.0; return vec3f(r.x, 0, r.y) * $RIPPLE; }
fn pond(p: vec2f, shore: vec3f) -> vec3f {
  let e = -shore.x; let t = g.time; let n = hills(p * 1.6 + t * 0.2).r - 0.5; var col = mix(m.uW1, m.uW2, smoothstep(0.0, $WIDE, e + n * 0.4));
  let run = shore.z * smoothstep(0.05, 0.4, e); col = mix(col, m.uFoam, run * 0.42 * smoothstep(0.64, 0.72, hills(vec2f(shore.x * 8.0 + 3.0, shore.y * 0.8 - t * 1.1)).g * 0.7 + hills(p * 2.1).g * 0.3)); // streaks of the current
#if !HOT
  col = mix(col, m.uFoam, smoothstep(0.0, 0.035, hills(p * vec2f(0.9, 2.6) + vec2f(t * 0.12, 0)).b * hills(p * vec2f(0.55, 1.5) - vec2f(t * 0.09, 3)).a - mix(0.72, 0.64, smoothstep(2.0, 6.0, e))) * (1.0 - run) * 0.4); // crests far out
#endif
  let lap = fract(e * 1.5 - t * 0.16 + n * 0.35); let w = fwidth(e) * 1.5; let ring = smoothstep(0.0, 0.04 + w, lap) * (1.0 - smoothstep(0.1, 0.14 + w, lap)) * (1.0 - smoothstep(0.35, 1.5, e)) * (1.0 - run * 0.7); col = mix(col, m.uFoam, max(ring * 0.75, 1.0 - smoothstep(0.05, 0.09 + w, e + n * 0.09))); // rings that come in, and a lip of foam
#if FLOES
  { let l = strewn(p * 1.15); col = mix(col, mix(vec3f(0.62, 0.84, 0.93), vec3f(0.93, 0.98, 1), smoothstep(0.1, 0.2, l.y) * 0.35 + 0.65 * step(l.y, 0.19) + l.z * 0.2), smoothstep(0.1, 0.14, l.y) * step(l.z, 0.66) * 0.95); }
#endif
  return col;
}`
const SCALE: Record<string, number> = { oak: 0.24, birch: 0.23, poplar: 0.2, apple: 0.34, pine: 0.23, pine_snow: 0.23, pine_snow_small: 0.42, cherry_tree: 0.3, cherry_white: 0.32, bamboo: 0.24, palm: 0.27, palm_small: 0.5, saguaro: 0.38, jungle_small: 0.24, banana: 0.42, willow: 0.24, tree_dead: 0.26, tree_dark: 0.24, tree_black: 0.27, cypress: 0.24, rock: 0.34, rock_tall: 0.24, bush: 0.36, bush_flower: 0.36, fern: 0.4, fern_big: 0.28, stump: 0.4, reeds: 0.36 }
const seg = (x: number, z: number, a: Vector3, b: Vector3) => { const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1)); return Math.hypot(a.x + ex * t - x, a.z + ez * t - z) }
/** Metres to the nearest of some lines. Only what comes as close as the best so far is worth a root. */
const nearest = (x: number, z: number, lines: Vector3[][]) => { let d = Infinity, b = Infinity; for (const s of lines) for (let i = 0; i + 1 < s.length; i++) { const p = s[i], q = s[i + 1], ex = q.x - p.x, ez = q.z - p.z, t = clamp(((x - p.x) * ex + (z - p.z) * ez) / (ex * ex + ez * ez || 1)), u = p.x + ex * t - x, v = p.z + ez * t - z, e = u * u + v * v; if (e < d * 1.000001) { if (e < d) d = e; b = Math.min(b, Math.hypot(u, v)) } } return b }
/** Metres to the edge of the nearest of some round places, or b if that is less. */
const gap = (b: number, x: number, z: number, places: readonly { x: number; z: number; r?: number }[], wide = 0) => { for (const p of places) { const r = p.r ?? wide, u = x - p.x, v = z - p.z, far = b + r; if (far > 0 && u * u + v * v < far * far * 1.000001) b = Math.min(b, Math.hypot(u, v) - r) } return b }
/** A colour with less of itself, and darker: closer to a photograph. */
function mute(c: string, by: number, k: number) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), l = r * 0.3 + g * 0.55 + b * 0.15; return '#' + [r, g, b].map((v) => Math.round(clamp((v + (l - v) * by) * k, 0, 255)).toString(16).padStart(2, '0')).join('') }

declare module '../game' {
  interface Game {
    /** A living board for games seen from above, in one call: ground, roads, water, plots, trees, houses, people at work, and a camera that shows all of it on any screen. */ board(o?: BoardOptions): Board
  }
}
/** How the landscape module takes over the drawing of plants and grass. */
type Adopt = (plants?: Plants, field?: GrassField) => void
export function installBoard(g: Game, adopt: Adopt) { g.boards = []; g.board = (o = {}) => { const b = new Board(g, check(o, 'BoardOptions', 'g.board') as BoardOptions, adopt); g.boards.unshift(b); g.onEnd(() => { g.boards.length = 0 }); return b } }
