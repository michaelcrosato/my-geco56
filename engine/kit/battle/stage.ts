// The battlefield as a diorama: ground, cliffs, water, what stands on it and round it, fire and smoke, and the marks that say who can do what.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { clamp, damp, Rng, toColor } from '../../core/math'
import { GLOBALS } from '../../render/chunks'
import { plinth, table, TABLE_Y } from '../../world/showpiece'
import type { BattlePlace } from './field'
import { LOOKS, models, ROUND, type BattleModels, type Palette } from './look'
import type { BattleRules } from './rules'
import { THINGS } from './things'

/** Metres across a square, and from one height to the next. */
export const CELL = 1.8, LEVEL = 0.72
const MX = 2, MF = 2, MN = 1, GAP = '#~='
const h1 = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }, sm = (t: number) => t * t * (3 - 2 * t)
const noise = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y), u = sm(x - a), v = sm(y - b); return (h1(a, b) * (1 - u) + h1(a + 1, b) * u) * (1 - v) + (h1(a, b + 1) * (1 - u) + h1(a + 1, b + 1) * u) * v }
export interface RegionOptions { color: string; /** How full, 0..1. */ fill?: number; line?: number; /** Breathes. */ pulse?: boolean; lift?: number; /** Slanting stripes. */ stripes?: boolean; inset?: number }
export interface StageOptions { place: BattlePlace; time?: any; weather?: any; edge?: Palette['edge']; sky?: boolean; at?: [number, number, number] }

export class Stage {
  readonly P: Palette; readonly models: BattleModels; readonly root = new Group(); /** Width and depth of the slab. */ readonly size: [number, number]
  private n: number; private things = new Map<number, { key: string; e: any; squash: number; fx?: any[] }>(); private fires = new Map<number, any>(); private smokes = new Map<number, any>(); private tufts = new Map<number, any[]>(); private ground?: Mesh; private water?: Mesh; private lit?: Mesh; private regions = new Map<string, { m: Mesh; o: RegionOptions }>(); private round: { e: any; nx: number; nz: number; k: number; s: number; /** Left out on weak machines. */ low?: boolean }[] = []; private planks = new Map<number, any>(); private tiles = ''; private mx: number; private my: number; private base: number
  constructor(readonly g: Game, public r: BattleRules, readonly o: StageOptions) {
    const S = r.S; this.n = r.dirs; this.P = { ...LOOKS[o.place], ...(o.edge ? { edge: o.edge } : {}) }; this.models = models(g, o.place, this.P, CELL); const { x, y } = r.geo; this.mx = Math.max(...x) / 2; this.my = Math.max(...y) / 2
    this.size = [(this.mx * 2 + 1 + MX * 2) * CELL + (S.hex ? 0.3 : 0), (this.my * 2 + 1 + MF + MN) * CELL]; this.base = { table: -1.75, clouds: -8, city: -11, space: -1.5, dark: -2.2 }[this.P.edge]; g.scene.add(this.root); g.onEnd(() => { this.root.removeFromParent() })
    if (o.sky !== false) this.sky(); this.build(); this.around(); this.sync(r, true)
  }
  private sky() {
    const g = this.g, P = this.P, o = this.o, w = o.weather ?? P.weather, t = o.time ?? P.hour
    if (P.edge === 'space') g.sky({ space: 'lagoon', time: 10, sunYaw: 2.4 }); else if (P.edge === 'dark') g.sky({ indoor: '#2c2740', motes: 'embers', moteAmount: 0.5 }); else g.sky({ time: t, weather: w, ...(o.weather === undefined && P.amount ? { amount: P.amount } : {}), haze: P.haze, ground: P.ground, ...(P.motes ? { motes: P.motes as any, moteAmount: 0.7 } : {}), sunYaw: P.sunYaw ?? 2.35 })
    if (P.edge === 'dark') { g.light({ pos: [this.size[0] * 0.2, 9, -2], color: '#ffc48a', power: 5, range: 30 }); g.light({ pos: [-this.size[0] * 0.3, 8, 4], color: '#8a7aff', power: 3, range: 26 }) }
  }

  // ---- places
  x(i: number) { return -(this.r.geo.x[i] - this.mx) * CELL }
  z(i: number) { return -(this.r.geo.y[i] - this.my) * CELL }
  /** Height of the ground in the middle of a square, where somebody stands. */
  y(i: number) { const S = this.r.S, t = S.tile[i]; return S.h[i] * LEVEL + (t === '/' ? this.slope(i) ? LEVEL / 2 : 0 : t === '-' ? -0.16 : t === '#' ? 0 : t === '~' ? -0.55 : t === 'i' ? -0.06 : 0) }
  at(i: number, up = 0, out = new Vector3()) { return out.set(this.x(i), this.y(i) + up, this.z(i)) }
  /** Yaw of somebody who faces a direction. */
  yaw(d: number) { const w = Math.PI * 2 * d / this.n; return Math.atan2(-Math.sin(w), Math.cos(w)) }
  cellAt(px: number, pz: number): number { const S = this.r.S, gx = -px / CELL + this.mx, gy = -pz / CELL + this.my, { x, y } = this.r.geo; let best = -1, bd = S.hex ? 0.36 : 0.51; if (!S.hex) { const c = Math.round(gx), q = Math.round(gy); return c < 0 || q < 0 || c >= S.cols || q >= S.rows ? -1 : q * S.cols + c } for (let i = 0; i < x.length; i++) { const d = (x[i] - gx) ** 2 + (y[i] - gy) ** 2; if (d < bd) { bd = d; best = i } } return best }
  /** The square under a line of sight: what is nearest to the eye wins, so that a high square hides what lies behind it. */
  pick(from: Vector3, dir: Vector3): number { if (dir.y > -0.05) return -1; const S = this.r.S; for (let y = 5; y >= -1; y--) { const Y = y * LEVEL, t = (Y - from.y) / dir.y; if (t < 0) continue; const i = this.cellAt(from.x + dir.x * t, from.z + dir.z * t); if (i >= 0 && (y <= 0 ? S.h[i] <= y || y < 0 : S.h[i] === y)) return i } return -1 }
  /** Which way a slope goes up. */
  private slope(i: number): [number, number] | null { const S = this.r.S; for (let d = 0; d < this.n; d++) { const j = this.r.go(i, d); if (j >= 0 && S.h[j] === S.h[i] + 1) { const w = Math.PI * 2 * d / this.n; return [-Math.sin(w), Math.cos(w)] } } return null }

  // ---- ground
  private corner(k: number): [number, number] { const w = Math.PI * 2 * (k - 0.5) / this.n, R = this.n === 6 ? CELL / Math.sqrt(3) : CELL * Math.SQRT1_2; return [-Math.sin(w) * R, Math.cos(w) * R] }
  private build() {
    const r = this.r, S = r.S, P = this.P, n = this.n, C = S.cols + MX * 2, R = S.rows + MF + MN, hex = S.hex, built = !!P.built, col = (s: string) => toColor(s, new Color()), K = { '.': col(P.ground), ',': col(P.path), g: col(P.grass).lerp(col(P.ground), 0.45), '/': col(P.ground).lerp(col(P.path), 0.35), s: col('#f4f8ff'), i: col('#a9dcf2'), o: col('#2c2630'), a: col('#4a4440'), '-': col(P.path).lerp(col(P.water[1]), 0.35), '~': col(P.water[1]).multiplyScalar(0.6), '#': col(P.gapFloor), '=': col(P.gapFloor) } as Record<string, Color>, g2 = col(P.ground2), rock = col(P.rock), rock2 = col(P.rock2), deep = col(P.gapFloor), trim = col(P.trim)
    const pos: number[] = [], rgb: number[] = [], edge: number[] = [], wet: number[] = [], shore: number[] = [], panes: number[] = [], paneC: number[] = []
    const inn = (c: number, q: number) => c >= 0 && q >= 0 && c < S.cols && q < S.rows, near = (c: number, q: number) => clamp(q, 0, S.rows - 1) * S.cols + clamp(c, 0, S.cols - 1)
    const tileOf = (c: number, q: number) => { const t = S.tile[near(c, q)]; return inn(c, q) ? t : t === '=' ? (S.tile.includes('~') ? '~' : '#') : t === '#' && (P.edge === 'table' || P.edge === 'dark') || t === '~' || t === '-' ? t : t === '#' ? '#' : P.edge === 'city' ? '#' : '.' }
    const highOf = (c: number, q: number) => { const i = near(c, q); let v = S.h[i]; if (inn(c, q)) return v; if (P.edge === 'clouds' && !GAP.includes(tileOf(c, q))) v += (q < 0 ? 1.2 - q * 0.9 : 0) + (c < 0 || c >= S.cols ? 0.5 + h1(c, q) * 1.2 : 0) + (q >= S.rows ? -0.6 : 0); else if (!built && !GAP.includes(tileOf(c, q)) && tileOf(c, q) !== '-') v += (h1(c * 3, q) - 0.4) * 0.5 * (q >= S.rows ? 0 : 1); return v }
    const floor = P.edge === 'table' ? -1.6 : this.base, top = (c: number, q: number) => { const t = tileOf(c, q); return t === '#' || (t === '=' && !S.tile.includes('~')) ? floor : t === '~' || t === '=' ? highOf(c, q) * LEVEL - 0.95 : highOf(c, q) * LEVEL + (t === '-' ? -0.2 : t === 'i' ? -0.06 : 0) }
    const px = (c: number) => -((hex ? c * 0.8660254 : c) - this.mx) * CELL, pz = (c: number, q: number) => -((hex ? q + (c & 1 ? 0.5 : 0) : q) - this.my) * CELL
    const side = (c: number, q: number, d: number): [number, number] => { const odd = c & 1; const v = hex ? ([[0, -1], [1, odd ? 0 : -1], [1, odd ? 1 : 0], [0, 1], [-1, odd ? 1 : 0], [-1, odd ? 0 : -1]] as const)[d] : ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[d]; return [c + v[0], q + v[1]] }
    const tint = new Color(), o = new Color(), put = (l: number[], a: number[], c: Color, e: number) => { l.push(...a); rgb.push(c.r, c.g, c.b); edge.push(e) }
    const nat = !built, sub = this.g.render.quality.name === 'low' ? 2 : 3
    for (let q = -MF; q < S.rows + MN; q++) for (let c = -MX; c < S.cols + MX; c++) {
      const t = tileOf(c, q), inside = inn(c, q), X = px(c), Z = pz(c, q), Y = top(c, q), i = inside ? q * S.cols + c : -1, open = (P.edge === 'city' || P.edge === 'space' || P.edge === 'clouds') && (t === '#' || (t === '=' && !S.tile.includes('~'))), sl = t === '/' && i >= 0 ? this.slope(i) : null, dark: number[] = [], low: number[] = []
      for (let d = 0; d < n; d++) { const [a, b] = side(c, q, d), out = a < -MX || a >= S.cols + MX || b < -MF || b >= S.rows + MN, y = out ? this.base : top(a, b); dark.push(!out && y > Y + 0.1 ? 1 : 0); low.push(out || y < Y - 0.1 ? 1 : 0) }
      const high = (a: number, b: number) => Y + (sl ? clamp((a * sl[0] + b * sl[1]) / CELL + 0.5, 0, 1) * LEVEL : 0) + (nat && t !== '=' && !GAP.includes(t) ? (noise(X * 0.9 + a * 0.9 + 40, Z * 0.9 + b * 0.9) - 0.5) * (inside ? 0.07 : 0.3) : 0)
      const paint = (wx: number, wz: number, a: number, b: number, w: number, k: number, k2: number) => {
        // colours run into each other where nature drew the border
        let u = t; if (nat && inside) { const e = 0.42 * CELL, nx = wx + (noise(wx * 1.7, wz * 1.7) - 0.5) * 1.1, nz = wz + (noise(wx * 1.7 + 9, wz * 1.7 + 4) - 0.5) * 1.1, j = this.cellAt(nx, nz); void e; if (j >= 0 && '.,ga/'.includes(S.tile[j]) && '.,ga/'.includes(t)) u = S.tile[j] }
        o.copy(K[u] ?? K['.']); if (u === '.' || u === '/') o.lerp(g2, inside ? ((c + q) & 1 ? 0.75 : 0.05) : 0.5 + (noise(wx * 0.5, wz * 0.5) - 0.5)); if (built && inside && (u === '.' || u === ',')) o.multiplyScalar(0.94 + h1(c * 7, q * 3) * 0.12); if (!inside && nat) o.multiplyScalar(0.93); if (!inside && nat && Y > 1.2 && P.edge === 'clouds') o.lerp(rock, clamp((Y - 1.4) * 0.3, 0, 0.4) * noise(wx, wz))
        let s = 0; for (const [d, f] of [[k, 1], [k2, 1]] as const) if (d >= 0 && dark[d]) s = Math.max(s, (1 - w) * f); for (let d = 0; d < n; d++) if (dark[d]) { const an = Math.PI * 2 * d / n, e = (-Math.sin(an) * a + Math.cos(an) * b) / (CELL / 2); s = Math.max(s, clamp((e - 0.35) / 0.65, 0, 1)) } o.multiplyScalar(1 - s * 0.3); return o
      }
      if (!open) for (let d = 0; d < n; d++) {
        const A = this.corner(d), B = this.corner(d + 1), v = (u: number, w: number): void => { const f = 1 - u, a = (A[0] * (1 - w) + B[0] * w) * f, b = (A[1] * (1 - w) + B[1] * w) * f, drop = u === 0 && low[d] ? 0.05 : 0, inset = u === 0 && low[d] ? 0.975 : 1; put(pos, [X + a * inset, high(a, b) - drop, Z + b * inset], paint(X + a, Z + b, a, b, u, d, -1), inside ? u : -1) }
        for (let a = 0; a < sub; a++) for (let b = 0; b < (a === sub - 1 ? 1 : sub); b++) { const u0 = a / sub, u1 = (a + 1) / sub, w0 = b / sub, w1 = (b + 1) / sub; if (a === sub - 1) { for (let e = 0; e < sub; e++) { v(u0, e / sub); v(1, 0); v(u0, (e + 1) / sub) } } else { v(u0, w0); v(u1, w0); v(u0, w1); v(u0, w1); v(u1, w0); v(u1, w1) } }
      }
      // sides, down to whatever lies beside
      if (!open) for (let d = 0; d < n; d++) if (low[d]) {
        const [a, b] = side(c, q, d), out = a < -MX || a >= S.cols + MX || b < -MF || b >= S.rows + MN, lo = out ? (P.edge === 'table' ? -1.72 : this.base) : top(a, b), A = this.corner(d), B = this.corner(d + 1), an = Math.PI * 2 * d / n, nx = -Math.sin(an), nz = Math.cos(an), hi = Y, rows = Math.max(1, Math.min(9, Math.round((hi - lo) / 0.42))), cols = built ? 2 : 3
        const p = (u: number, w: number): [number[], Color] => { const a1 = A[0] * (1 - u) + B[0] * u, b1 = A[1] * (1 - u) + B[1] * u, y0 = high(a1, b1) - 0.05, y = y0 + (lo - y0) * w, wx = X + a1, wz = Z + b1, bulge = nat && w > 0 && w < 1 ? (noise(wx * 1.4 + wz * 0.7, y * 1.6 + wz) - 0.35) * 0.22 : 0; const k = 0.5 + 0.5 * Math.sin(y * 4.6 + noise(wx * 0.6, wz * 0.6) * 3); tint.copy(rock).lerp(rock2, k * 0.8 + 0.1); if (built && inside && w < 0.2) tint.lerp(trim, 0.25); if (nat && w === 0) tint.copy(K[t === ',' ? ',' : '.']).lerp(g2, 0.4).multiplyScalar(0.94); if (P.edge === 'table' && nat && w > 0 && w < 0.24 && hi > lo + 0.8) tint.lerp(K['.'], 0.45); tint.multiplyScalar(1 - 0.32 * w * Math.min(1, (hi - lo) / 1.4)); if (y < -1 && !out) tint.lerp(deep, clamp((-1 - y) / 3, 0, 0.9)); if (P.edge === 'clouds' && y < -3) tint.lerp(o.set('#dfe9f6'), clamp((-3 - y) / 5, 0, 0.85)); return [[wx * 1 + nx * bulge, y, wz + nz * bulge], tint.clone()] }
        for (let u = 0; u < cols; u++) for (let w = 0; w < rows; w++) { const a0 = p(u / cols, w / rows), b0 = p((u + 1) / cols, w / rows), c0 = p(u / cols, (w + 1) / rows), d0 = p((u + 1) / cols, (w + 1) / rows); for (const [v, k] of [a0, c0, b0, b0, c0, d0]) put(pos, v, k, -1) }
        if (P.edge === 'city' && hi - lo > 2) for (let w = 0; w < Math.floor((hi - lo - 0.8) / 1.5); w++) for (const u of [0.28, 0.72]) { const on = h1(c * 3 + d + u * 7, q * 5 + w) < 0.42, y = hi - 1.15 - w * 1.5, mx = X + A[0] * (1 - u) + B[0] * u + nx * 0.02, mz = Z + A[1] * (1 - u) + B[1] * u + nz * 0.02, tx = -nz * 0.22, tz = nx * 0.22; if (!on) continue; const Q = [[mx - tx, y + 0.36, mz - tz], [mx + tx, y + 0.36, mz + tz], [mx - tx, y - 0.36, mz - tz], [mx + tx, y - 0.36, mz + tz]]; for (const e of [0, 1, 2, 1, 3, 2]) { panes.push(...Q[e]); paneC.push(1, 0.72 + h1(c, w) * 0.15, 0.36) } }
        if (P.edge === 'space' && out) { const y = hi - 0.35, e = [A, B].map(([u, w]) => [X + u + nx * 0.03, Z + w + nz * 0.03]); for (const [k, yy] of [[0, y], [0, y - 0.07], [1, y], [1, y], [0, y - 0.07], [1, y - 0.07]] as const) { panes.push(e[k][0], yy, e[k][1]); paneC.push(0.3, 0.85, 1) } }
      }
      if (t === '~' || t === '-' || (t === '=' && S.tile.includes('~'))) { const lv = highOf(c, q) * LEVEL + (t === '-' ? -0.1 : -0.2); for (let d = 0; d < n; d++) { const [a, b] = side(c, q, d), A = this.corner(d), B = this.corner(d + 1), wetd = !(a < -MX || a >= S.cols + MX || b < -MF || b >= S.rows + MN) && '~-='.includes(tileOf(a, b)); wet.push(X, lv, Z, X + A[0], lv, Z + A[1], X + B[0], lv, Z + B[1]); shore.push(1, wetd ? 0.8 : 0, wetd ? 0.8 : 0) } }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('color', new BufferAttribute(new Float32Array(rgb), 3)); geo.setAttribute('aE', new BufferAttribute(new Float32Array(edge), 1)); geo.computeVertexNormals()
    if (this.ground) { this.ground.geometry.dispose(); this.ground.geometry = geo } else { this.ground = new Mesh(geo, groundMaterial(built, this.o.place === 'station')); this.ground.name = 'battle ground'; this.ground.receiveShadow = this.ground.castShadow = true; this.ground.userData.noCollide = true; this.root.add(this.ground) }
    this.water?.removeFromParent(); this.water?.geometry.dispose(); this.water = undefined; if (wet.length) { const w = new BufferGeometry(); w.setAttribute('position', new BufferAttribute(new Float32Array(wet), 3)); w.setAttribute('normal', new BufferAttribute(new Float32Array(wet.map((_, k) => (k % 3 === 1 ? 1 : 0))), 3)); w.setAttribute('aShore', new BufferAttribute(new Float32Array(shore), 1)); this.water = new Mesh(w, waterMaterial(P.water)); this.water.name = 'battle water'; this.water.receiveShadow = true; this.water.userData.noCollide = true; this.root.add(this.water) }
    if (!this.lit && panes.length) { const w = new BufferGeometry(); w.setAttribute('position', new BufferAttribute(new Float32Array(panes), 3)); w.setAttribute('color', new BufferAttribute(new Float32Array(paneC), 3)); this.lit = new Mesh(w, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, color: new Color(1.7, 1.7, 1.7) })); this.lit.name = 'battle lights'; this.lit.userData.noCollide = true; this.root.add(this.lit) }
    this.tiles = S.tile.join('')
  }
  /** What stands round the field, and what it stands on. */
  private around() {
    const g = this.g, S = this.r.S, P = this.P, rng = new Rng(`round/${this.o.place}/${S.seed}`), [W, D] = this.size, low = g.render.quality.name === 'low', zMid = (MF - MN) * CELL / 2, prop = (name: string, n: number, x: number, y: number, z: number, rot: number, s = 1) => this.models(name, n).put({ pos: [x, y, z], rot, body: 'none', scale: s })
    // The same things stand there on every machine, for online play; a weak one leaves some out of the picture.
    const plain = (e: any) => { if (low) e.visible = false; return e }
    if (P.edge === 'table') { const b = { g, size: [W, D] } as any; const hold = new Object3D(); hold.position.z = zMid; const was = g.scene.children.length; plinth(b); table(b, low ? P.table.slice(0, 2) : P.table, () => false); for (const m of g.scene.children.slice(was)) if ((m as Mesh).isMesh && m.name !== 'board table') m.position.z += zMid }
    const R = ROUND[this.o.place], pickOf = (l: [string, number][]) => { let t = rng.next() * l.reduce((a, b) => a + b[1], 0); for (const [n, w] of l) if ((t -= w) <= 0) return n; return l[0]?.[0] }
    if (R.small.length) for (const s of [{ n: Math.ceil(S.cols / 1.55), far: true }, { n: Math.ceil(S.rows / 1.5), left: true }, { n: Math.ceil(S.rows / 1.5), right: true }, { n: Math.ceil(S.cols / 2), near: true }] as any[]) for (let k = 0; k < s.n; k++) {
      const big = !s.near, u = (k + 0.5 + rng.range(-0.18, 0.18)) / s.n, hw = this.mx * CELL + CELL / 2, hd = this.my * CELL + CELL / 2, depth = big ? rng.range(1.5, 2.5) : 0.95, x = s.far || s.near ? (u * 2 - 1) * (hw + (s.far ? 2 : 0.6)) : (s.left ? 1 : -1) * (hw + depth), z = s.far ? hd + depth : s.near ? -hd - depth : (u * 2 - 1) * hd, c = clamp(Math.round(-x / CELL + this.mx), 0, S.cols - 1), q = clamp(Math.round(-z / CELL + this.my), 0, S.rows - 1), t = S.tile[q * S.cols + c]; if (GAP.includes(t) || t === '-') continue
      const name = pickOf(big ? R.big : R.small), y = this.surface(x, z) - 0.06, size = s.near ? 0.62 : name === 'tree' ? rng.range(0.9, 1.35) : 1, rot = s.far ? rng.range(-0.25, 0.25) : s.left ? -Math.PI / 2 + rng.range(-0.3, 0.3) : s.right ? Math.PI / 2 + rng.range(-0.3, 0.3) : rng.range(-3, 3); const e = prop(name, rng.int(0, 11), x, y, z, ['tree', 'crag', 'rock'].includes(name) ? rng.range(0, 6) : rot + (name === 'house' && s.left ? Math.PI : name === 'house' && s.right ? Math.PI : 0) * 0, size); this.round.push({ e, nx: s.left ? 1 : s.right ? -1 : 0, nz: s.far ? 1 : s.near ? -1 : 0, k: 1, s: size })
      if (name === 'lamp' || name === 'torch') { g.fx(name === 'torch' ? 'torch' : 'motes', [x, y + (name === 'torch' ? 1.7 : 1.9), z], { scale: 0.8, sfx: false, light: !low }) }
      if (big && rng.next() < 0.75) { const n2 = pickOf(R.small), dx = s.far ? rng.range(-0.9, 0.9) : (s.left ? -1 : 1) * 1.05, dz = s.far ? -1.05 : rng.range(-0.8, 0.8); if (n2 !== 'module') this.round.push({ e: plain(prop(n2, rng.int(0, 9), x + dx, this.surface(x + dx, z + dz) - 0.04, z + dz, rng.range(0, 6), 0.72)), low, nx: s.left ? 1 : s.right ? -1 : 0, nz: s.far ? 1 : 0, k: 1, s: 0.72 }) }
    }
    if (P.edge === 'clouds') { const cloud = g.model((m) => { m.paint('#ffffff'); m.blob([[0, 0, 0, 1.5], [1.6, -0.2, 0.3, 1.1], [-1.7, -0.2, -0.2, 1.2], [0.6, 0.3, -0.9, 1], [-0.6, 0.2, 1, 1]], 0.3).scale(1.3, 0.55, 1) }, { shape: 'none', shade: 0.4, fade: 0.1 }); for (let k = 0; k < 64; k++) { const a = rng.range(0, 6.283), d = Math.max(W, D) * 0.5 + rng.range(1, 34); const c = cloud.put({ pos: [Math.sin(a) * d, -6.4 - rng.range(0, 2.4) - d * 0.05, Math.cos(a) * d + zMid], rot: rng.range(0, 6), body: 'none', scale: rng.range(1.4, 3.6) }); if (k > 23) plain(c) } const floor = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: '#e8f0fa' })); floor.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-200, -8.4, -200, -200, -8.4, 200, 200, -8.4, -200, 200, -8.4, -200, -200, -8.4, 200, 200, -8.4, 200]), 3)); floor.userData.noCollide = true; this.root.add(floor) }
    if (P.edge === 'city') for (let k = 0; k < 60; k++) { const a = k * 2.399, d = 10 + Math.sqrt(k) * 5.2, x = Math.sin(a) * d * 1.25, z = Math.cos(a) * d + zMid; if (Math.abs(x) < W / 2 - 0.6 && Math.abs(z - zMid) < D / 2 - 0.4) continue; const e = prop('tower', k, x, -2.6 - rng.range(0, 4.5) - (z < 0 ? 2.5 : 0), z, (k % 4) * Math.PI / 2, 1.15); if (k > 21) plain(e) }
    if (P.edge === 'dark') { const m = new MeshStandardMaterial({ color: '#16122a', roughness: 0.95 }), geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array([-90, this.base, -90, -90, this.base, 90, 90, this.base, -90, 90, this.base, -90, -90, this.base, 90, 90, this.base, 90]), 3)); geo.computeVertexNormals(); const f = new Mesh(geo, m); f.receiveShadow = true; f.userData.noCollide = true; this.root.add(f) }
    // flowers and pebbles in the corners of empty squares: for the eye only
    for (let i = 0; i < S.h.length; i++) if (S.tile[i] === '.' && !S.obj[i] && h1(i, 3) < (P.built ? 0.1 : 0.34)) { const a = h1(i, 5) * 6.3, x = this.x(i) + Math.sin(a) * CELL * 0.36, z = this.z(i) + Math.cos(a) * CELL * 0.36; plain(prop(P.snow || P.built || h1(i, 9) < 0.4 ? 'pebble' : 'flower', i, x, S.h[i] * LEVEL - 0.01, z, a, 0.9)) }
  }
  private surface(x: number, z: number) { const S = this.r.S, gx = -x / CELL + this.mx, gy = -z / CELL + this.my; if (this.P.edge !== 'clouds') { const i = clamp(Math.round(gy), 0, S.rows - 1) * S.cols + clamp(Math.round(gx), 0, S.cols - 1); return S.h[i] * LEVEL } const c = Math.round(gx), q = Math.round(gy), i = clamp(q, 0, S.rows - 1) * S.cols + clamp(c, 0, S.cols - 1); return (S.h[i] + (q < 0 ? 1.2 - q * 0.9 : 0) + (c < 0 || c >= S.cols ? 0.5 + h1(c, q) * 1.2 : 0) + (q >= S.rows ? -0.6 : 0)) * LEVEL }

  // ---- what stands on it
  private thing(i: number, k: string, open: boolean): { e: any; fx?: any[] } {
    const g = this.g, S = this.r.S, wallish = (d: number) => { const j = this.r.go(i, d); return j >= 0 && ['wall', 'door'].includes(S.obj[j]?.k ?? '') }, n = Math.floor(h1(i, 11) * 6); let rot = ['wall', 'door', 'crate', 'heart', 'pillar'].includes(k) ? 0 : k === 'fence' || k === 'stones' || k === 'log' || k === 'snow' ? (h1(i, 4) - 0.5) * 0.3 : h1(i, 7) * 6.28
    if (k === 'wall' || k === 'door') { const v = S.hex ? 0 : (wallish(0) ? 1 : 0) + (wallish(2) ? 1 : 0), h = S.hex ? 0 : (wallish(1) ? 1 : 0) + (wallish(3) ? 1 : 0); if (v > h) rot = Math.PI / 2 } if (k === 'crate') rot = (h1(i, 4) - 0.5) * 0.35
    const e: any = this.models(k, n).put({ pos: [this.x(i), this.y(i), this.z(i)], rot, body: 'none' }), fx: any[] = []; if (k === 'door' && open) e.part('leaf').rotation.y = -1.7
    if (k === 'brazier') fx.push(g.fx('fire', [this.x(i), this.y(i) + 0.98, this.z(i)], { scale: 0.75, sfx: false, light: this.lights() < 3 })); if (k === 'heart') fx.push(g.light({ pos: [this.x(i), this.y(i) + 1.8, this.z(i)], color: '#6ff0d0', power: 1.4, range: 6 })); return { e, fx }
  }
  private lights() { return this.fires.size + [...this.things.values()].filter((t) => t.key.startsWith('brazier')).length }
  /** Makes the picture agree with the rules. */
  sync(r = this.r, first = false) {
    this.r = r; const S = r.S, tiles = S.tile.join(''); if (!first && tiles !== this.tiles) this.build()
    for (let i = 0; i < S.h.length; i++) {
      const o = S.obj[i], key = o ? `${o.k}${o.open ? '+' : ''}` : '', had = this.things.get(i); if ((had?.key ?? '') !== key) { if (had) this.drop(i); if (o) this.things.set(i, { key, squash: 1, ...this.thing(i, o.k, !!o.open) }) }
      const grass = S.tile[i] === 'g', t = this.tufts.get(i); if (grass && !t) { const l: any[] = []; for (let k = 0; k < 6; k++) l.push(this.models('tuft').put({ pos: [this.x(i) + (h1(i, k) - 0.5) * 1.5, this.y(i) - 0.03, this.z(i) + (h1(k, i) - 0.5) * 1.5], rot: h1(i + k, 2) * 6, body: 'none', scale: 0.75 + h1(k + 3, i) * 0.45 })); this.tufts.set(i, l) } else if (!grass && t) { for (const e of t) e.remove(); this.tufts.delete(i) }
      const b = S.tile[i] === '=', p = this.planks.get(i); if (b && !p) { const across = (d: number) => { const j = r.go(i, d); return j < 0 || GAP.slice(0, 2).includes(S.tile[j]) }, side = !S.hex && across(0) && across(2) && !(across(1) && across(3)); this.planks.set(i, this.models('bridge').put({ pos: [this.x(i), this.y(i), this.z(i)], rot: side ? Math.PI / 2 : 0, body: 'none' })) } else if (!b && p) { p.remove(); this.planks.delete(i) }
      if (S.fire[i] > 0 !== this.fires.has(i)) this.burn(i, S.fire[i] > 0, !first); if (S.smoke[i] > 0 !== this.smokes.has(i)) this.smoke(i, S.smoke[i] > 0)
    }
  }
  /** Takes a thing out of the picture; keep: gives it back to be played with. */
  drop(i: number, keep = false) { const t = this.things.get(i); if (!t) return; this.things.delete(i); for (const f of t.fx ?? []) (f.stop ?? f.remove).call(f); if (!keep) t.e.remove(); return t.e as Entity }
  has(i: number) { return this.things.get(i)?.e as Entity | undefined }
  burn(i: number, on: boolean, loud = true) { const g = this.g; if (on && !this.fires.has(i)) { const wood = !!this.r.S.obj[i]; this.fires.set(i, g.fx('fire', this.at(i, wood ? 0.5 : 0.02), { scale: wood ? 1.5 : 1.25, light: this.lights() < 4, ...(this.fires.size > 1 ? { sfx: false } : {}) })); if (loud) g.fx('embers', this.at(i, 0.4), { seconds: 0.5, sfx: false }) } else if (!on) { this.fires.get(i)?.stop(); this.fires.delete(i); if (loud) g.fx('puff', this.at(i, 0.4), { color: '#6b6764', sfx: false }) } }
  smoke(i: number, on: boolean) { if (on && !this.smokes.has(i)) this.smokes.set(i, this.g.fx('smoke', this.at(i, 0.3), { scale: 1.6, color: '#dfe4ea', sfx: false })); else if (!on) { this.smokes.get(i)?.stop(); this.smokes.delete(i) } }

  // ---- marks on the ground
  /** Colours squares: a soft field with a clear border round it. No squares: gone. */
  region(name: string, cells: Iterable<number>, o: RegionOptions) {
    const l = [...cells].filter((i) => i >= 0); let e = this.regions.get(name); if (!l.length) { if (e) e.m.visible = false; return } const set = new Set(l), r = this.r, S = r.S, pos: number[] = [], a: number[] = [], uv: number[] = [], fill = o.fill ?? 0.3, line = o.line ?? 0.95, lift = 0.035 + (o.lift ?? 0) * 0.008, wide = 0.075, ins = o.inset ?? 0.03
    const put = (i: number, x: number, z: number, k: number) => { const s = S.tile[i] === '/' ? this.slope(i) : null, y = (s ? S.h[i] * LEVEL + clamp((x * s[0] + z * s[1]) / CELL + 0.5, 0, 1) * LEVEL : this.y(i)) + lift; pos.push(this.x(i) + x, y, this.z(i) + z); a.push(1, 1, 1, k); uv.push(this.x(i) + x + this.z(i) + z, 0) }
    for (const i of l) for (let d = 0; d < this.n; d++) {
      const A = this.corner(d), B = this.corner(d + 1), j = r.go(i, d), border = j < 0 || !set.has(j) || Math.abs(S.h[j] - S.h[i]) > 0, prev = r.go(i, (d + this.n - 1) % this.n), next = r.go(i, (d + 1) % this.n), k = 1 - ins / (CELL / 2), p = (v: [number, number], f: number): [number, number] => [v[0] * f, v[1] * f], kA = border || prev < 0 || !set.has(prev) ? k : 1, kB = border || next < 0 || !set.has(next) ? k : 1, a0 = p(A, kA), b0 = p(B, kB)
      put(i, 0, 0, fill * 0.55); put(i, ...a0, fill); put(i, ...b0, fill)
      if (border) { const a1 = p(A, k - wide / (CELL / 2)), b1 = p(B, k - wide / (CELL / 2)), a2 = p(A, k), b2 = p(B, k); for (const v of [a1, a2, b1, b1, a2, b2]) put(i, ...v, line) }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('color', new BufferAttribute(new Float32Array(a), 4)); geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
    if (!e) { const m = new Mesh(geo, markMaterial(!!o.stripes)); m.name = 'battle mark'; m.frustumCulled = false; m.userData.noCollide = true; m.castShadow = m.receiveShadow = false; this.root.add(m); this.regions.set(name, e = { m, o }) } else { e.m.geometry.dispose(); e.m.geometry = geo } e.o = o; e.m.renderOrder = 3 + (o.lift ?? 0); e.m.visible = true; toColor(o.color, (e.m.material as MeshBasicMaterial).color); (e.m.material as MeshBasicMaterial).opacity = 1
  }
  clear(...names: string[]) { for (const n of names.length ? names : this.regions.keys()) { const e = this.regions.get(n); if (e) e.m.visible = false } }
  /** Looks: marks breathe, crystals turn. */
  frame() {
    const p = 0.5 + 0.5 * Math.sin(this.g.time * 4.2); for (const { m, o } of this.regions.values()) if (m.visible && o.pulse) (m.material as MeshBasicMaterial).opacity = 0.55 + p * 0.45
    for (const t of this.things.values()) if (t.key === 'heart') { const gem = (t.e as any).part('gem'); gem.rotation.y = this.g.time * 0.9; gem.position.y = 1.15 + Math.sin(this.g.time * 1.7) * 0.06 }
  }
  /** What stands before somebody ducks, what stands between the camera and the field makes way. On a step, because things may only be changed there; no rule reads it. */
  tick(dt: number, eye: Vector3, look: Vector3, watch: Set<number>) {
    if ((this.g.net as any)?.session?.on) return // every player looks from a side of their own, and things have to be the same for all
    const vx = eye.x - look.x, vz = eye.z - look.z, l = Math.hypot(vx, vz) || 1, steep = Math.abs(eye.y - look.y) / l; for (const q of this.round) { const want = (q.nx * vx + q.nz * vz) / l > 0.4 && (steep < 2.4) && !(q.nz < 0 && q.s < 0.7 && steep > 0.7) ? 0 : 1; if (Math.abs(q.k - want) > 0.004) { q.k = damp(q.k, want, 9, dt); if (Math.abs(q.k - want) < 0.01) q.k = want; q.e.visible = q.k > 0.03 && !q.low; q.e.scale.setScalar(q.s * Math.max(0.01, q.k)) } }
    const S = this.r.S; let behind = 0, top = -9; for (let d = 0; d < this.n; d++) { const w = Math.PI * 2 * d / this.n, s = (Math.sin(w) * vx - Math.cos(w) * vz) / l; if (s > top) { top = s; behind = d } }
    for (const [i, t] of this.things) { if (!S.obj[i] || !THINGS[S.obj[i]!.k].tall) continue; const j = this.r.go(i, behind), hid = j >= 0 && S.h[j] <= S.h[i] && watch.has(j), want = hid ? 0.5 : 1; if (Math.abs(t.squash - want) > 0.004) { t.squash = damp(t.squash, want, 10, dt); t.e.scale.y = t.squash } }
  }
}

let shared: Record<string, MeshStandardMaterial> = {}
/** Ground with fine joints between the squares and a little life in its colours. */
function groundMaterial(built: boolean, metal: boolean) {
  const id = `${built}${metal}`; if (shared[id]) return shared[id]; const m = new MeshStandardMaterial({ vertexColors: true, roughness: metal ? 0.5 : 0.95, metalness: metal ? 0.25 : 0 }), base = m.onBeforeCompile; m.name = 'battle ground'
  m.onBeforeCompile = function (this: any, s: any, r: any) {
    base.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aE; varying float vE; varying vec3 vBG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = aE; vBG = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vE; varying vec3 vBG;
float bH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float bN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( bH( i ), bH( i + vec2( 1, 0 ) ), f.x ), mix( bH( i + vec2( 0, 1 ) ), bH( i + 1.0 ), f.x ), f.y ); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 q = vBG.xz + vBG.y * 0.7 + 50.0; float n = bN( q * 2.1 ) * 0.5 + bN( q * 6.7 ) * 0.32 + bN( q * 19.0 ) * 0.18; diffuseColor.rgb *= ${built ? '0.93 + 0.14' : '0.86 + 0.28'} * n;
  if ( vE >= 0.0 ) { float d = vE * 0.9, w = fwidth( d ) + 0.004; diffuseColor.rgb *= 1.0 - ${built ? '0.42' : '0.2'} * ( 1.0 - smoothstep( ${built ? '0.02, 0.02' : '0.012, 0.012'} + w * 1.4, d ) ); } }`)
  }; m.customProgramCacheKey = () => 'geco-battle-ground' + id; return shared[id] = m
}
function waterMaterial(c: [string, string]) {
  const id = 'w' + c.join(); if (shared[id]) return shared[id]; const m = new MeshStandardMaterial({ roughness: 0.16, metalness: 0, transparent: true, opacity: 0.88 }), base = m.onBeforeCompile, u = { uA: { value: toColor(c[0], new Color()) }, uB: { value: toColor(c[1], new Color()) }, uT: GLOBALS.gTime }; m.name = 'battle water'
  m.onBeforeCompile = function (this: any, s: any, r: any) {
    base.call(this, s, r); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShore; varying float vS; varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aShore; vW = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vS; varying vec2 vW; uniform vec3 uA, uB; uniform float uT;
float uH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float uN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( uH( i ), uH( i + vec2( 1, 0 ) ), f.x ), mix( uH( i + vec2( 0, 1 ) ), uH( i + 1.0 ), f.x ), f.y ); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vW + 60.0; float t = uT * 0.55, a = uN( p * 1.6 + vec2( t, t * 0.6 ) ), b = uN( p * 1.9 - vec2( t * 0.7, t * 0.5 ) ), w = abs( a + b - 1.0 ), line = 1.0 - smoothstep( 0.03, 0.03 + fwidth( w ) * 1.5 + 0.02, w ); float k = smoothstep( 0.0, 0.9, vS ); diffuseColor.rgb = mix( uA, uB, k * 0.85 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0 ), line * 0.35 );
  float f = vS + ( a - 0.5 ) * 0.16 + sin( uT * 1.6 + ( a + b ) * 5.0 ) * 0.03; diffuseColor.rgb = mix( vec3( 1.0 ), diffuseColor.rgb, smoothstep( 0.1, 0.17, f ) ); }`)
  }; m.customProgramCacheKey = () => 'geco-battle-water'; return shared[id] = m
}
function markMaterial(stripes: boolean) {
  const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); if (!stripes) return m; const base = m.onBeforeCompile
  m.onBeforeCompile = function (this: any, s: any, r: any) { base.call(this, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = uv.x;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float f = abs( fract( vL * 1.6 ) - 0.5 ) * 2.0, w = fwidth( vL * 3.2 ); diffuseColor.a *= vColor.a > 0.8 ? 1.0 : 0.45 + 0.75 * smoothstep( 0.5 - w, 0.5 + w, f ); }') }; m.customProgramCacheKey = () => 'geco-battle-stripes'; return m
}
export const forgetStage = () => { shared = {} }
