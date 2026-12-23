// The small life of a board: scenes that stand where there is room, people at work, beasts, carts, birds, boats, smoke. Only for looks.
import { Vector3 } from 'three'
import { angleTo, clamp, damp, dampAngle, fxRng } from '../core/math'
import type { Board, BoardSight } from './board'
import * as H from './hamlet'
import { Puppets, type Puppet } from './puppets'
import { landmark, LANDMARKS, type Landmark } from './moods'

type XZ = [number, number]
interface Post { x: number; z: number; yaw: number; /** What is done there: 1 works, 0 stands about. */ work: number }
type Trade = 'wood' | 'farm' | 'smith' | 'idle'
interface Walker { p: Puppet; kind: 'folk' | 'beast' | 'cart'; posts: Post[]; home: XZ; roam: number; way: XZ[]; wait: number; at?: Post; pace: number; stride: number; job: number }
const CELL = 0.45, DYES = ['#c8503c', '#3f78b5', '#4f9a54', '#d9a13a', '#8a5aa8', '#e8e0cc', '#3f8f93', '#a8683c']
/** Radius each scene needs. */
const ROOM: Record<BoardSight, number> = { village: 1.9, farm: 2.1, mill: 1.1, woodcutters: 1.15, mine: 1.35, camp: 1.1, market: 1.2, shrine: 1, graves: 1.05, harbour: 1, castle: 1.35, ...LANDMARKS }

export class Life {
  private walkers: Walker[] = []; private crews = new Map<string, Puppets>(); private birds: { p: Puppet; a: number; r: number; h: number }[] = []; private boats: { p: Puppet; a: number; r: number; v: number }[] = []; private chimneys: Vector3[] = []; private cheer = 0; private fear = 0; private nx: number; private nz: number; private open?: Uint8Array
  /** Where the scenes stand. */ readonly sights: { name: BoardSight; x: number; z: number; r: number }[] = []
  constructor(readonly board: Board, sights: BoardSight[], readonly amount: number) {
    const [w, d] = board.size; this.nx = Math.ceil(w / CELL); this.nz = Math.ceil(d / CELL); for (const s of sights) { if (!(s in ROOM)) continue; this.place(s) }
    const [r0] = [board.rng]; for (let i = 0; i < Math.round(w * d / 60); i++) { const q = this.spot(0.55, 0.2); if (!q) break; const pick = r0.int(0, 3), [x, z] = q, c = board.craft; board.taken.push({ x, z, r: 0.4 }); board.still((m) => pick === 0 && !c.snow ? H.hay(m, c) : pick === 1 ? H.logs(m, c) : pick === 2 ? H.stump(m, c) : H.camp(m), x, board.height(x, z), z, r0.range(0, 3), 0.8) }
    if (amount > 0) { this.sky(); this.sail(); this.wild(); const g = board.g; g.frame((dt) => this.frame(dt)); g.on('wave', () => { this.fear = 7; for (const w of this.walkers) if (w.kind === 'folk') { w.way = []; w.wait = 0 } }); g.on('wave_clear', () => { this.fear = 0; this.cheer = 3 }); this.smoke() }
  }
  /** The best free place for something this wide: with room to spare, high ones towards the back. */
  private spot(r: number, back: number): XZ | null {
    const { board: b } = this, [w, d] = b.size; let best: XZ | null = null, top = -1e9
    for (let i = 0; i < 260; i++) { const x = b.rng.range(-w / 2, w / 2), z = b.rng.range(-d / 2, d / 2), room = b.room(x, z); if (room < r) continue; const s = Math.min(room, r * 1.5) * 0.6 + back * z / d * 3 + b.rng.next() * 1.4; if (s > top) { top = s; best = [x, z] } } return best
  }
  private place(name: BoardSight, scale = 1): void {
    const { board: b } = this, { rng, craft: c } = b, tall = ['mill', 'castle', 'village', 'pagoda', 'pyramid', 'temple', 'volcano', 'fir', 'crypt', 'hut'].includes(name), shore = name === 'harbour', r = ROOM[name] * scale, q = shore ? this.shore() : this.spot(r, tall ? 1 : 0.35); if (!q) { if (scale > 0.75 && !shore) this.place(name, scale * 0.86); return }
    const [x, z] = q, yaw = shore ? q[2]! : clamp(-x / b.size[0] * 0.7, -0.35, 0.35) + rng.range(-0.15, 0.15), sn = Math.sin(yaw), cs = Math.cos(yaw), k = scale, at = (dx: number, dz: number): XZ => [x + (dx * cs + dz * sn) * k, z + (dz * cs - dx * sn) * k], y = (p: XZ) => b.height(p[0], p[1]); b.taken.push({ x, z, r: r * 0.92 }); this.sights.push({ name, x, z, r })
    const set = (make: (m: any) => void, dx: number, dz: number, turn = 0, s = 1) => { const p = at(dx, dz); b.still(make, p[0], y(p) - 0.02, p[1], yaw + turn, s * k); return p }, roof = () => rng.pick(c.roofs), post = (dx: number, dz: number, turn: number, work = 1): Post => { const p = at(dx, dz); return { x: p[0], z: p[1], yaw: yaw + turn, work } }
    const smokes = (dx: number, dz: number, h: number, s = 1) => { const p = at(dx * s, dz * s); this.chimneys.push(new Vector3(p[0], y(p) + h * s * k, p[1])) }, crew = (trade: Trade, n: number, posts: Post[], roam = 2.6) => { for (let i = 0; i < Math.round(n * Math.min(1.5, this.amount)); i++) this.hire(trade, posts, [x, z], roam, i) }
    if (name in LANDMARKS) {
      set((m) => landmark[name as Landmark](m, c, roof()), 0, name === 'pagoda' ? 0.25 : 0.05, name === 'fir' ? 0 : rng.range(-0.15, 0.15)); if (name === 'volcano') smokes(0, 0.05, 1.8); if (name === 'hut') { smokes(0.2, 0.3, 2.3); b.lamp(x + 0.35, z - 0.5, 1.5) } if (name === 'caravan') { this.herd('camel', 3, at(0.1, -0.8), 0.8); crew('idle', 2, [post(0.7, -0.35, -1.2, 0), post(-0.6, -0.4, 1.2, 0)]) }
      if (name === 'fir') { b.lamp(x, z - 0.4, 3); crew('idle', 3, [post(-0.85, -0.75, 0.6, 0), post(0.75, -0.8, -0.6, 0), post(0, -1.05, 0, 0)], 1.2) } if (name === 'igloo' || name === 'crypt') b.lamp(x, z - 1, 1.3); if (name === 'pumpkins') crew('farm', 2, [post(-0.9, -0.6, 0.7), post(0.9, -0.55, -0.7)]); if (name === 'pagoda' || name === 'temple' || name === 'pyramid' || name === 'stones') crew('idle', 1, [post(0.3, -1.35, 0, 0), post(-0.5, -1.3, 0.4, 1)]); return
    }
    switch (name) {
      case 'village': { b.lamp(x - 0.4, z - 0.4, 2); b.lamp(x + 1.05, z - 0.2, 1.4); const a = rng.range(-0.2, 0.2); set((m) => H.house(m, c, { roof: roof(), floors: 2, wing: true }), -0.55, 0.5, a, 0.92); smokes(-0.55 + 0.27, 0.5 + 0.32, 2.15, 0.92); set((m) => H.house(m, c, { roof: roof(), w: 1, d: 1.1 }), 1.05, 0.55, -0.25, 0.86); smokes(1.05 + 0.25, 0.55 + 0.28, 1.6, 0.86); set((m) => H.well(m, c, roof()), 0.35, -0.75, 0, 0.85); set((m) => H.fence(m, c, [[-0.7, 0], [0, 0], [0, 0.55]]), -0.9, -0.75); crew('idle', 2, [post(0.02, -0.75, 1.57, 0), post(-0.4, -0.42, 3.1, 1), post(1, -0.35, 3.1, 1)]); this.herd('hen', 3, at(-0.9, -0.55), 0.5); break }
      case 'farm': { set((m) => H.barn(m, c), -1, 0.75, 0.25, 0.8); set((m) => H.field(m, 1.7, 1.3, b.biome === 'snow' ? '#8fa36a' : rng.pick(['#e2b63f', '#6da23c', '#7fb045']), b.style === 'toy' ? '#a06a3e' : '#74492c'), 0.75, 0.55); set((m) => H.scarecrow(m), 0.8, 0.6, 0.2); set((m) => H.fence(m, c, [[-1, -0.6], [1, -0.6], [1, 0.45], [-1, 0.45], [-1, -0.6]]), -0.35, -0.95); set((m) => H.hay(m, c), 1.35, -0.75); crew('farm', 2, [post(0.4, -0.28, 0), post(1.2, -0.28, 0), post(1.72, 0.6, -1.57)]); this.herd(rng.pick(['sheep', 'cow', 'pig'] as const), 3, at(-0.35, -1.02), 0.42); break }
      case 'mill': { const p = set((m) => H.mill(m, c, roof()), 0, 0.15, 0, 0.95); this.turn('sail', (m) => H.mill(m, c, c.roofs[0]), p, yaw, 0.95 * k); set((m) => { m.paint(c.straw); for (let i = 0; i < 5; i++) m.capsule(0.09, 0.26).turn(1.4, i * 1.3).at((i % 3) * 0.19 - 0.2, 0.09 + (i > 2 ? 0.14 : 0), (i % 2) * 0.1) }, 0.72, -0.45); crew('idle', 1, [post(0.55, -0.6, 0.6, 1), post(0, -0.85, 3.1, 0)]); break }
      case 'woodcutters': set((m) => H.logs(m, c), 0.35, 0.5, 0.2); set((m) => H.stump(m, c), -0.5, -0.1); set((m) => H.stump(m, c), -0.1, -0.7, 0, 0.8); set((m) => H.tent(m, roof()), -0.6, 0.7, 0.3, 0.75); crew('wood', 2, [post(-0.5, -0.42, 0), post(-0.12, -0.38, 3.14)]); break
      case 'mine': set((m) => H.mine(m, c), 0, 0.35, 0, 0.85); set((m) => { m.paint(c.stone, 'stone'); for (let i = 0; i < 4; i++) m.rock(0.26, 0.2).at(i * 0.2 - 0.3, 0.06, i % 2 * 0.14) }, 0.85, -0.7); crew('smith', 2, [post(0.8, -1.05, 0), post(-0.65, -0.5, 0.4)]); break
      case 'camp': { set((m) => H.tent(m, roof()), -0.45, 0.4, 0.35, 0.95); set((m) => H.tent(m, roof()), 0.6, 0.45, -0.4, 0.85); const p = set((m) => H.camp(m), 0.05, -0.45); b.lamp(p[0], p[1], 1.7); this.chimneys.push(new Vector3(p[0], y(p) + 0.25, p[1])); crew('idle', 2, [post(-0.35, -0.6, 1.2, 0), post(0.45, -0.7, -1.1, 0)]); break }
      case 'market': set((m) => H.stall(m, c, roof()), -0.6, 0.3, 0.2, 0.95); set((m) => H.stall(m, c, roof()), 0.62, 0.3, -0.2, 0.95); set((m) => { m.paint(c.wood, 'wood'); m.box(0.3, 0.28, 0.3, 0.03).at(0, 0.14); m.box(0.26, 0.24, 0.26, 0.03).turn(0, 0.5).at(0.34, 0.12, 0.05); m.cylinder(0.14, 0.34, { sides: 12 }).at(-0.3, 0.17) }, 0, -0.55); crew('idle', 3, [post(-0.55, -0.25, 0, 0), post(0.6, -0.25, 0, 0), post(-0.6, 0.75, 3.14, 1)]); break
      case 'shrine': set((m) => H.shrine(m, c, b.biome === 'volcano' ? '#ff6a2a' : '#7fe0ff'), 0, 0); crew('idle', 1, [post(0, -0.95, 0, 0)]); break
      case 'graves': set((m) => H.graves(m, c), 0, 0); set((m) => H.fence(m, c, [[-1, -0.6], [-1, 0.7], [0.95, 0.7]]), 0, 0); break
      case 'castle': set((m) => H.castle(m, c, roof()), 0, 0.1, 0, 0.92); this.flags([at(0.7, 0.67), at(-0.7, 0.67)], 2.1 * k, c.roofs[0]); crew('smith', 2, [post(-0.5, -0.9, 3.14, 0), post(0.5, -0.9, 3.14, 0)]); break
      case 'harbour': set((m) => H.jetty(m, c, 1.5), 0, 0); crew('idle', 1, [post(0.1, 1.3, 0, 0)], 0.6)
    }
  }
  /** A place on the bank, looking out over the water. */
  private shore(): [number, number, number] | null { const { board: b } = this, [w, d] = b.size; for (let i = 0; i < 400; i++) { const x = b.rng.range(-w / 2 + 1, w / 2 - 1), z = b.rng.range(-d / 2 + 1, d / 2 - 1), t = b.toWater(x, z); if (t < 0.25 || t > 0.45 || b.toRoad(x, z) < 0.6) continue; for (let a = 0; a < 6.28; a += 0.4) if (b.toWater(x + Math.sin(a) * 1.4, z + Math.cos(a) * 1.4) < -0.6) return [x, z, a] } return null }

  // ---- who lives here ----
  private crew(name: string, make: (m: any) => void, most: number): Puppets { let c = this.crews.get(name); if (!c) this.crews.set(name, c = new Puppets(this.board.g, this.board.g.model((m) => make(H.lean(m, this.board.g.render.quality.name === 'low')), { shade: 0.5 }).copy(), most, this.board.g.render.quality.name !== 'low')); return c }
  private hire(t: Trade, posts: Post[], home: XZ, roam: number, i: number) {
    const s = this.board.style, crew = this.crew('folk ' + t, (m) => H.folk(m, s, ({ wood: 'axe', farm: 'hoe', smith: 'hammer', idle: 'broom' } as const)[t], ({ wood: 'hood', farm: 'straw', smith: 'helmet', idle: 'none' } as const)[t]), 12); if (crew.list.length >= 12) return
    const at = posts[i % posts.length], p = crew.add(at.x, this.board.height(at.x, at.z), at.z, { yaw: at.yaw, dye: DYES[Math.floor(fxRng.next() * DYES.length)], scale: 0.94 + fxRng.next() * 0.14, work: at.work, seed: fxRng.next() }); this.walkers.push({ p, kind: 'folk', posts, home, roam, way: [], wait: 3 + fxRng.next() * 9, at, pace: 0.55, stride: 15, job: at.work })
  }
  private herd(kind: H.Beast, n: number, at: XZ, roam: number) { const crew = this.crew(kind, (m) => H.beast(m, kind), 14); for (let i = 0; i < n * Math.min(1.5, this.amount) && crew.list.length < 14; i++) { const a = i * 2.4, x = at[0] + Math.cos(a) * roam * 0.6, z = at[1] + Math.sin(a) * roam * 0.45, p = crew.add(x, this.board.height(x, z), z, { yaw: a * 2, scale: kind === 'hen' ? 0.85 : 0.72, seed: fxRng.next() }); this.walkers.push({ p, kind: 'beast', posts: [], home: at, roam, way: [], wait: fxRng.next() * 6, pace: kind === 'hen' ? 0.4 : 0.22, stride: kind === 'hen' ? 26 : 15, job: 1 }) } }
  /** Only the part of a model that turns. */
  private turn(part: string, make: (m: any) => void, at: XZ, yaw: number, s: number) { const g = this.board.g, whole = g.model(make).copy(); for (const c of [...whole.children]) if (c.name !== part) whole.remove(c); const P = new Puppets(g, whole, 1); P.add(at[0], this.board.height(at[0], at[1]) - 0.02, at[1], { yaw, scale: s }); P.draw() }
  /** Flags on poles. */
  flags(at: XZ[], y: number, color: string) { const g = this.board.g, P = new Puppets(g, g.model((m) => H.flag(H.lean(m, this.board.g.render.quality.name === 'low'), color)).copy(), at.length); at.forEach(([x, z], i) => P.add(x, this.board.height(x, z) + y, z, { seed: i * 0.4, scale: 0.8, yaw: -0.5 })); P.draw() }
  private wild() { const b = this.board, q = this.spot(1, 0.4); if (q && !['volcano', 'desert', 'graveyard'].includes(b.biome)) this.herd(b.biome === 'meadow' || b.biome === 'cherry' ? 'sheep' : 'deer', 3, q, 0.9); const far = this.sights.filter((s) => s.name === 'village' || s.name === 'farm' || s.name === 'market' || s.name === 'mill' || s.name === 'woodcutters'); for (const a of far) for (const c of far) if (a !== c && !this.crews.has('cart')) { const way = this.way([a.x, a.z - a.r - 0.2], [c.x, c.z - c.r - 0.2]); if (!way || way.length < 9) continue; const crew = this.crew('cart', (m) => H.cart(m, b.craft), 1), p = crew.add(way[0][0], b.height(...way[0]), way[0][1], { dye: DYES[1], scale: 0.8 }); this.walkers.push({ p, kind: 'cart', posts: [{ x: way[0][0], z: way[0][1], yaw: 0, work: 0 }, { x: way[way.length - 1][0], z: way[way.length - 1][1], yaw: 0, work: 0 }], home: way[0], roam: 0, way: [...way], wait: 0, pace: 0.6, stride: 9, job: 0 }) } }
  private sky() { const b = this.board, [w, d] = b.size, crew = this.crew('bird', (m) => H.bird(m, b.biome === 'graveyard' || b.biome === 'volcano' ? '#2c2a30' : '#ffffff'), 9), n = Math.round(6 * Math.min(1.5, this.amount)); for (let i = 0; i < n; i++) this.birds.push({ p: crew.add(0, 4, 0, { scale: 0.85, seed: i * 0.13, walk: 1 }), a: -i * 0.09 - (i > 3 ? 2.5 : 0), r: Math.min(w, d) * 0.42 + (i % 2) * 0.7, h: 3.3 + (i % 3) * 0.25 }) }
  private sail() { const b = this.board; if (b.edge !== 'sea') return; const crew = this.crew('boat', (m) => H.boat(m, b.craft, '#fff6e2'), 4), n = Math.round(3 * Math.min(1.3, this.amount)); for (let i = 0; i < n; i++) this.boats.push({ p: crew.add(0, 0, 0, { scale: 1.15, seed: i * 0.3 }), a: i * 2.2 + 0.7, r: 2.4 + i * 1.1, v: (i % 2 ? -1 : 1) * (0.022 + i * 0.004) }) }
  private smoke() { const { g } = this.board, n = g.render.quality.name === 'low' ? 1 : 3; for (const p of this.chimneys.slice(0, n)) (g as any).fx?.('smoke', p, { scale: 0.2, color: '#f2eee8' }) }

  // ---- getting about ----
  private cell(x: number, z: number) { const [w, d] = this.board.size; return clamp(Math.floor((z + d / 2) / CELL), 0, this.nz - 1) * this.nx + clamp(Math.floor((x + w / 2) / CELL), 0, this.nx - 1) }
  private mid(k: number): XZ { const [w, d] = this.board.size; return [(k % this.nx + 0.5) * CELL - w / 2, (Math.floor(k / this.nx) + 0.5) * CELL - d / 2] }
  /** The way from one place to another past roads, water, plots and houses; without a goal to anywhere near. */
  private way(from: XZ, to?: XZ, roam = 99): XZ[] | null {
    const b = this.board, N = this.nx * this.nz; if (!this.open) { this.open = new Uint8Array(N); for (let k = 0; k < N; k++) { const [x, z] = this.mid(k); this.open[k] = b.toRoad(x, z) > 0.12 && b.toWater(x, z) > 0.35 && b.toEdge(x, z) > 0.4 && b.room(x, z) > -0.35 ? 1 : 0 } }
    const s = this.cell(...from), goal = to ? this.cell(...to) : -1, back = new Int32Array(N).fill(-1), q = [s], ok: number[] = []; back[s] = s
    for (let i = 0; i < q.length; i++) { const k = q[i], x = k % this.nx; if (k === goal) break; const m = this.mid(k); if (Math.hypot(m[0] - from[0], m[1] - from[1]) > roam) continue; ok.push(k); for (const n of [k - 1, k + 1, k - this.nx, k + this.nx]) if (n >= 0 && n < N && Math.abs(n % this.nx - x) < 2 && back[n] < 0 && (this.open[n] || n === goal)) { back[n] = k; q.push(n) } }
    let k = to ? goal : ok[Math.floor(fxRng.next() * ok.length)] ?? s; if (back[k] < 0) return null; const out: XZ[] = []; for (; k !== s; k = back[k]) out.push(this.mid(k)); out.reverse()
    // Corners are cut where that is free, so nobody walks in steps.
    const cut: XZ[] = []; let a: XZ = from; for (let i = 0; i < out.length;) { let j = Math.min(out.length - 1, i + 7); for (; j > i; j--) { let free = true; const l = Math.hypot(out[j][0] - a[0], out[j][1] - a[1]); for (let t = 0.2; t < l; t += 0.2) if (!this.open[this.cell(a[0] + (out[j][0] - a[0]) * t / l, a[1] + (out[j][1] - a[1]) * t / l)]) { free = false; break } if (free) break } cut.push(a = out[j]); i = j + 1 } if (to && cut.length) cut[cut.length - 1] = to; return cut
  }
  private next(w: Walker) {
    const p = w.p; if (w.kind === 'cart') { const far = w.posts.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 1.5) ?? w.posts[0]; w.way = this.way([p.x, p.z], [far.x, far.z]) ?? []; w.wait = 4; return }
    if (w.kind === 'beast') { const a = fxRng.next() * 6.283, r = Math.sqrt(fxRng.next()) * w.roam; w.way = [[w.home[0] + Math.cos(a) * r, w.home[1] + Math.sin(a) * r * 0.8]]; w.wait = 3 + fxRng.next() * 7; w.job = fxRng.next() < 0.75 ? 1 : 0; return }
    const go = fxRng.next() < 0.66 ? w.posts[Math.floor(fxRng.next() * w.posts.length)] : undefined; if (go && go === w.at) { w.wait = 3 + fxRng.next() * 6; return }
    if (go && this.walkers.some((o) => o !== w && o.at === go)) { w.wait = 1.5; return } w.at = go; w.way = this.way([p.x, p.z], go ? [go.x, go.z] : undefined, w.roam) ?? []; w.wait = go ? 7 + fxRng.next() * 9 : 1.5 + fxRng.next() * 3; w.job = go?.work ?? 0
  }
  private frame(dt: number) {
    const { board: b } = this, t = b.g.time, g = b.g; dt = Math.min(dt, 0.1) * (g.paused ? 0 : g.speed); this.cheer -= dt; this.fear -= dt; const glad = this.cheer > 0 || (g.over && g.won), scared = this.fear > 0
    for (const w of this.walkers) {
      const p = w.p, folk = w.kind === 'folk'; if (folk && glad) { p.work = damp(p.work, -1, 9, dt); p.walk = damp(p.walk, 0, 9, dt); p.y = b.height(p.x, p.z) + Math.abs(Math.sin(t * 7 + p.seed * 9)) * 0.1; continue }
      const to = w.way[0]; if (to) {
        const dx = to[0] - p.x, dz = to[1] - p.z, l = Math.hypot(dx, dz), v = w.pace * (folk && scared ? 1.9 : 1), s = Math.min(l, v * dt), yaw = Math.atan2(dx, dz); if (l < 0.04) { w.way.shift(); continue }
        const off = Math.abs(angleTo(p.yaw, yaw)); p.yaw = dampAngle(p.yaw, yaw, w.kind === 'cart' ? 4 : 9, dt); const k = off > 1.2 ? 0.25 : 1; p.x += dx / l * s * k; p.z += dz / l * s * k; p.phase += s * k * w.stride; p.walk = damp(p.walk, 1, 9, dt); p.work = damp(p.work, 0, 9, dt)
      } else { p.walk = damp(p.walk, 0, 9, dt); if (w.at) p.yaw = dampAngle(p.yaw, w.at.yaw, 7, dt); const job = folk && scared ? 0 : w.job; p.work = damp(p.work, job, 6, dt); w.wait -= dt; if (w.wait <= 0) this.next(w) }
      const hop = w.kind === 'cart' ? 0 : Math.abs(Math.sin(p.phase)) * p.walk * (folk ? 0.03 : 0.015); p.y = damp(p.y, b.height(p.x, p.z), 14, dt) + hop * 0.3
    }
    for (const q of this.birds) { q.a += dt * 0.32; const c = Math.cos(q.a), s = Math.sin(q.a), [w, d] = b.size; q.p.x = c * (w * 0.4 + q.r * 0.2) + Math.sin(t * 0.13) * 2; q.p.z = s * (d * 0.36 + q.r * 0.2) + 1; q.p.y = q.h + Math.sin(t * 0.6 + q.r * 5) * 0.25; q.p.yaw = Math.atan2(-s * w, c * d); q.p.roll = 0.35; q.p.walk = 0.45 + 0.55 * clamp(Math.sin(t * 0.7 + q.r * 9) * 3) }
    for (const q of this.boats) { q.a += dt * q.v; const [w, d] = b.size, n = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6, x = (a: number) => n(Math.cos(a)) * (w / 2 + q.r), z = (a: number) => n(Math.sin(a)) * (d / 2 + q.r), e = 0.02 * Math.sign(q.v); q.p.x = x(q.a); q.p.z = z(q.a); q.p.y = b.level - 0.03 + Math.sin(t * 1.3 + q.r) * 0.03; q.p.yaw = dampAngle(q.p.yaw, Math.atan2(x(q.a + e) - q.p.x, z(q.a + e) - q.p.z), 3, dt); q.p.roll = Math.sin(t * 1.1 + q.r * 3) * 0.07 }
    for (const c of this.crews.values()) c.draw()
  }
}
