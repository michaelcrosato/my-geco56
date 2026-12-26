// The rules, and nothing but the rules: a tray of cells, a sun that rolls on it, snow, ice, water, cats and wind.
// It knows no picture and no sound; it says what happens (`on`), and the picture listens.
import { T } from './numbers'
import type { Valley } from './valleys'

export type Kind = '.' | '#' | 'T' | 'H' | 'o' | '=' | 'I' | 'G'
export interface Cell { c: number; r: number; x: number; z: number; kind: Kind; ice: number; cold: number }
export interface House { cell: Cell; awake: boolean; n: number }
export interface Cat { x: number; z: number; yaw: number; does: 'sleep' | 'walk' | 'swat' | 'purr'; t: number; speed: number }
export type News = 'wake' | 'thud' | 'crack' | 'break' | 'freeze' | 'melt' | 'dip' | 'back' | 'open' | 'home' | 'meow' | 'warn' | 'gust'

/** Every cell of the snow is this many patches wide. */
export const FINE = 3
export const SUN_R = 0.34
const CAT_R = 0.3, STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export class Tray {
  readonly cols: number
  readonly rows: number
  readonly cells: Cell[] = []
  readonly houses: House[] = []
  readonly cats: Cat[] = []
  readonly bowl?: Cell
  /** 1 is deep snow, 0 a green field, -1 no field at all. FINE × FINE patches for every cell. */
  readonly snow: Float32Array
  readonly sun = { x: 0, z: 0, vx: 0, vz: 0, under: 0, home: 0 }
  /** How the tray stands, -1 to 1 on both axes, a little behind the hands. */
  readonly tilt = { x: 0, z: 0 }
  readonly wind = { x: 0, z: 0, power: 0, t: 0, n: 0 }
  time = 0
  dips = 0
  moved = false
  private fields = 0
  private melted = 0
  private door = { x: 0, z: 0 }

  constructor(readonly valley: Valley, private readonly on: (what: News, at: { x: number; z: number }, n: number) => void) {
    const map = valley.map
    this.cols = map[0].length; this.rows = map.length
    this.snow = new Float32Array(this.cols * this.rows * FINE * FINE).fill(-1)
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const letter = map[r][c], kind = (letter === 'S' || letter === 'c' ? '.' : letter) as Kind
      const cell: Cell = { c, r, x: c - (this.cols - 1) / 2, z: r - (this.rows - 1) / 2, kind, ice: 1, cold: 0 }
      this.cells.push(cell)
      if (letter === 'S') this.door = { x: cell.x, z: cell.z }
      if (letter === 'H') this.houses.push({ cell, awake: false, n: this.houses.length })
      if (letter === 'G') this.bowl = cell
      if (letter === 'c') this.cats.push({ x: cell.x, z: cell.z, yaw: 0, does: 'sleep', t: 0, speed: 0 })
      if (kind === '.') this.patches(cell, (i) => { this.snow[i] = 1; this.fields++ })
    }
    this.sun.x = this.door.x; this.sun.z = this.door.z
  }

  get awake(): number { return this.houses.filter((h) => h.awake).length }
  /** How much of the snow has gone, 0 to 1. */
  get green(): number { return this.fields ? this.melted / this.fields : 1 }
  get open(): boolean { return this.awake === this.houses.length }

  at(x: number, z: number): Cell | undefined {
    const c = Math.round(x + (this.cols - 1) / 2), r = Math.round(z + (this.rows - 1) / 2)
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? undefined : this.cells[r * this.cols + c]
  }
  beside(cell: Cell): Cell[] {
    return STEPS.map(([c, r]) => this.at(cell.x + c, cell.z + r)).filter((x): x is Cell => !!x)
  }
  solid(cell: Cell): boolean { return cell.kind === '#' || cell.kind === 'H' || (cell.kind === 'I' && cell.ice > 0) }
  wet(cell: Cell): boolean { return cell.kind === 'o' || (cell.kind === '=' && cell.ice <= 0) }
  patches(cell: Cell, fn: (i: number, x: number, z: number) => void): void {
    for (let b = 0; b < FINE; b++) for (let a = 0; a < FINE; a++)
      fn((cell.r * FINE + b) * this.cols * FINE + cell.c * FINE + a, cell.x + (a + 0.5) / FINE - 0.5, cell.z + (b + 0.5) / FINE - 0.5)
  }

  /** One step: where the hands want the tray, -1 to 1. */
  step(dt: number, wishX: number, wishZ: number): void {
    const { sun, tilt } = this, k = 1 - Math.exp(-dt * T.quick)
    tilt.x += (wishX - tilt.x) * k; tilt.z += (wishZ - tilt.z) * k
    this.blow(dt)
    if (sun.home > 0) { sun.home += dt; return }
    if (sun.under > 0) { if ((sun.under -= dt) <= 0) this.back(); return }
    if (this.moved) this.time += dt
    else if (Math.hypot(sun.x - this.door.x, sun.z - this.door.z) > 0.25) this.moved = true
    const drag = Math.exp(-T.drag * dt)
    sun.vx = (sun.vx + (tilt.x * T.roll + this.wind.x * this.wind.power * T.wind) * dt) * drag
    sun.vz = (sun.vz + (tilt.z * T.roll + this.wind.z * this.wind.power * T.wind) * dt) * drag
    const n = Math.ceil(Math.hypot(sun.vx, sun.vz) * dt / 0.08) || 1
    for (let i = 0; i < n; i++) { sun.x += sun.vx * dt / n; sun.z += sun.vz * dt / n; this.collide() }
    this.warm(dt); this.freeze(dt)
    for (const cat of this.cats) this.prowl(cat, dt)
    const here = this.at(sun.x, sun.z)
    if (here && this.wet(here) && Math.max(Math.abs(sun.x - here.x), Math.abs(sun.z - here.z)) < 0.4) this.dip()
    if (this.bowl && this.open && Math.hypot(sun.x - this.bowl.x, sun.z - this.bowl.z) < 0.42) { sun.home = dt; sun.vx = sun.vz = 0; this.on('home', this.bowl, 0) }
  }

  // ---- what is hard -----------------------------------------------------------------------------------------------------

  private collide(): void {
    const { sun } = this, w = this.cols / 2 - SUN_R, h = this.rows / 2 - SUN_R
    if (Math.abs(sun.x) > w) this.push(-Math.sign(sun.x), 0, Math.abs(sun.x) - w)
    if (Math.abs(sun.z) > h) this.push(0, -Math.sign(sun.z), Math.abs(sun.z) - h)
    const mid = this.at(sun.x, sun.z); if (!mid) return
    for (let r = mid.r - 1; r <= mid.r + 1; r++) for (let c = mid.c - 1; c <= mid.c + 1; c++) {
      const cell = c < 0 || r < 0 || c >= this.cols || r >= this.rows ? undefined : this.cells[r * this.cols + c]
      if (!cell) continue
      if (cell.kind === 'T') this.round(cell.x, cell.z, 0.24)
      else if (cell.kind === 'G' && !this.open) this.round(cell.x, cell.z, 0.42)
      else if (this.solid(cell)) this.square(cell)
    }
  }
  private round(x: number, z: number, r: number): void {
    const dx = this.sun.x - x, dz = this.sun.z - z, d = Math.hypot(dx, dz) || 0.001
    if (d < r + SUN_R) this.push(dx / d, dz / d, r + SUN_R - d)
  }
  private square(cell: Cell): void {
    const { sun } = this, px = Math.max(cell.x - 0.5, Math.min(cell.x + 0.5, sun.x)), pz = Math.max(cell.z - 0.5, Math.min(cell.z + 0.5, sun.z))
    const dx = sun.x - px, dz = sun.z - pz, d = Math.hypot(dx, dz)
    if (d >= SUN_R || d === 0) return
    this.push(dx / d, dz / d, SUN_R - d)
  }
  private push(nx: number, nz: number, deep: number): void {
    const { sun } = this, into = -(sun.vx * nx + sun.vz * nz)
    sun.x += nx * deep; sun.z += nz * deep
    if (into <= 0) return
    const b = into > 0.7 ? 1 + T.bounce : 1
    sun.vx += nx * into * b; sun.vz += nz * into * b
    if (into > 0.7) this.on('thud', sun, into)
  }

  // ---- what is warm -----------------------------------------------------------------------------------------------------

  private warm(dt: number): void {
    const { sun } = this, mid = this.at(sun.x, sun.z)!
    for (let r = Math.max(0, mid.r - 1); r <= Math.min(this.rows - 1, mid.r + 1); r++) for (let c = Math.max(0, mid.c - 1); c <= Math.min(this.cols - 1, mid.c + 1); c++) {
      const cell = this.cells[r * this.cols + c], far = Math.hypot(sun.x - cell.x, sun.z - cell.z)
      if (cell.kind === '.') this.patches(cell, (i, x, z) => {
        if (this.snow[i] <= 0 || Math.hypot(sun.x - x, sun.z - z) > T.warmth) return
        this.snow[i] = Math.max(0, this.snow[i] - dt * 6); if (this.snow[i] === 0) this.melted++
      })
      if (cell.kind === 'I' && cell.ice > 0 && far < 0.98) {
        const was = cell.ice; cell.ice = Math.max(0, was - dt / T.melts)
        if (Math.floor(was * 3) !== Math.floor(cell.ice * 3)) this.on(cell.ice > 0 ? 'crack' : 'melt', cell, cell.ice)
      }
      if (cell.kind === 'H' && far < 1.2 && (cell.c === mid.c || cell.r === mid.r)) this.wake(this.houses.find((h) => h.cell === cell)!)
    }
    if (mid.kind === '=' && mid.ice > 0) {
      const was = mid.ice; mid.ice = Math.max(0, was - dt / T.holds); mid.cold = T.freezes
      if (Math.floor(was * 3) !== Math.floor(mid.ice * 3)) this.on(mid.ice > 0 ? 'crack' : 'break', mid, mid.ice)
    }
  }
  /** The night is cold: what broke freezes again, so nobody is ever shut in. */
  private freeze(dt: number): void {
    for (const cell of this.cells) if (cell.kind === '=' && cell.ice < 1 && this.at(this.sun.x, this.sun.z) !== cell && (cell.cold -= dt) <= 0) { cell.ice = 1; this.on('freeze', cell, 0) }
  }
  private wake(house: House): void {
    if (house.awake) return
    house.awake = true; this.door = { x: Math.round(this.sun.x + (this.cols - 1) / 2) - (this.cols - 1) / 2, z: Math.round(this.sun.z + (this.rows - 1) / 2) - (this.rows - 1) / 2 }
    this.on('wake', house.cell, this.awake)
    if (this.open && this.bowl) this.on('open', this.bowl, 0)
  }
  private dip(): void {
    const { sun } = this
    sun.vx = sun.vz = 0; sun.under = T.dark; this.dips++; this.on('dip', sun, this.dips)
  }
  private back(): void {
    const { sun } = this, here = this.at(this.door.x, this.door.z)!
    sun.under = 0; sun.x = this.door.x; sun.z = this.door.z; if (here.kind === '=') here.ice = 1
    this.on('back', sun, 0)
  }

  // ---- what moves by itself ---------------------------------------------------------------------------------------------

  private blow(dt: number): void {
    const { wind } = this, every = this.valley.wind; if (!every) return
    const was = wind.t; wind.t += dt
    if (was < every - 1.6 && wind.t >= every - 1.6) {
      const [x, z] = STEPS[[0, 3, 1, 2][wind.n++ % 4]]; wind.x = x; wind.z = z; this.on('warn', this.sun, 0)
    }
    if (was < every && wind.t >= every) this.on('gust', this.sun, 0)
    wind.power = wind.t > every ? Math.sin(Math.PI * Math.min(1, (wind.t - every) / T.gust)) : 0
    if (wind.t > every + T.gust) wind.t = 0
  }

  private prowl(cat: Cat, dt: number): void {
    const { sun } = this, dx = sun.x - cat.x, dz = sun.z - cat.z, far = Math.hypot(dx, dz) || 0.001
    cat.t += dt; cat.speed = 0
    // a cat that has had its fun sits down, lets the sun roll by and is content for a while
    if (cat.does === 'swat') { if (cat.t > 0.3) { cat.does = 'purr'; cat.t = 0 } return }
    if (cat.does === 'purr') { if (cat.t > T.purrs) { cat.does = 'sleep'; cat.t = -T.naps } return }
    if (cat.t < 0) return
    if (far < 0.86) {
      cat.does = 'swat'; cat.t = 0; cat.yaw = Math.atan2(dx, dz)
      sun.vx += dx / far * T.swat; sun.vz += dz / far * T.swat; this.on('meow', cat, 0); return
    }
    const way = far < T.smells ? this.scent(cat) : undefined
    if (!way) { cat.does = 'sleep'; return }
    if (cat.does === 'sleep') { cat.does = 'walk'; cat.t = 0 }
    const wx = way.x - cat.x, wz = way.z - cat.z, d = Math.hypot(wx, wz) || 0.001, go = Math.min(d, T.cat * dt)
    cat.x += wx / d * go; cat.z += wz / d * go; cat.speed = T.cat; cat.yaw = Math.atan2(wx, wz)
  }
  /** The next cell on a dry way to the sun, for a cat. */
  private scent(cat: Cat): { x: number; z: number } | undefined {
    const from = this.at(cat.x, cat.z)!, to = this.at(this.sun.x, this.sun.z)!
    if (from === to) return this.sun
    const way = this.way(from, (c) => c === to, (c) => (c.kind === '.' ? 1 : 0))
    if (!way) return undefined
    return Math.hypot(way[0].x - cat.x, way[0].z - cat.z) > 0.06 && way.length > 1 && this.straight(cat, way[1]) ? way[1] : way[1] ?? way[0]
  }
  private straight(a: { x: number; z: number }, b: Cell): boolean { return Math.abs(a.x - b.x) < 0.1 || Math.abs(a.z - b.z) < 0.1 }

  /** The cheapest way over cells, from one to the first that is wanted. `cost` 0 is no way at all. */
  way(from: Cell, wanted: (c: Cell) => boolean, cost: (c: Cell) => number): Cell[] | undefined {
    const best = new Map<Cell, number>([[from, 0]]), before = new Map<Cell, Cell>(), open = [from]
    while (open.length) {
      open.sort((a, b) => best.get(a)! - best.get(b)!)
      const c = open.shift()!
      if (wanted(c)) { const way = [c]; for (let p = before.get(c); p; p = before.get(p)) way.unshift(p); return way }
      for (const n of this.beside(c)) {
        const k = cost(n); if (!k) continue
        const sum = best.get(c)! + k
        if (sum < (best.get(n) ?? Infinity)) { best.set(n, sum); before.set(n, c); if (!open.includes(n)) open.push(n) }
      }
    }
    return undefined
  }
}
