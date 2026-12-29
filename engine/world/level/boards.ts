// What hangs on the walls of a metro: the name of the station in enamel, posters of another time, the plan of the lines, and signs that point to
// the way out, and do so rightly. All of it is painted once on one sheet.
import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { canvas } from '../../core/canvas'
import { Rng } from '../../core/math'
import { capitals, say, shown, t, texts } from '../../ui/lines'
import type { Dresser } from './dress'
import type { Level } from './level'
import type { LevelCell, LevelRoom } from './map'
import { DIRS } from './map'
import { Sheet } from './mesh'
import type { Bay } from './shell'
import { M } from './skins'

/** Names for stations that have none. */
const NAMES = Object.values(texts({ /* name of an underground station, painted on its wall, max 16 */ a: 'Alder Street', b: 'Lantern Hill', c: 'Old Arsenal', d: 'Mill Gate', e: 'Harbour Cross', f: 'Vine Court', g: 'Foundry Road', h: 'North Basin', i: 'Weavers Row', j: 'Marsh Lane' })), WAY_OUT = t`Way out` /* a sign with an arrow, max 12 */
const FRAME = M.iron('#6d6f6a'), W = 1024, H = 1024
type Area = [x: number, y: number, w: number, h: number]
const SIGNS: Area[] = [[0, 176, 512, 96], [512, 176, 512, 96]], POSTERS: Area[] = [0, 1, 2, 3].map((i) => [i * 256, 272, 256, 384]), PLAN: Area = [0, 656, 620, 368]

export class Boards {
  private readonly names = new Map<string, number>(); private readonly x: CanvasRenderingContext2D; private readonly mat: MeshStandardMaterial; private readonly rng: Rng; private readonly high: number
  constructor(private readonly l: Level) {
    // One line for every station; the sheet grows with them.
    this.rng = new Rng(`${l.seed}/boards`); const list = this.rng.shuffle([...NAMES]), stations = l.rooms.filter((r) => r.theme === 'platform'); for (const r of stations) { const n = this.nameOf(r, list); if (!this.names.has(n)) this.names.set(n, this.names.size) } // a station that is there at two times has one name
    this.high = H + Math.max(0, this.names.size - 1) * 176; const [c, x] = canvas(W, this.high); this.x = x; x.fillStyle = '#2a2a28'; x.fillRect(0, 0, W, this.high)
    for (const [n, i] of this.names) this.name(n, i ? [0, H + (i - 1) * 176, W, 176] : [0, 0, W, 176]); SIGNS.forEach((a, i) => this.sign(a, i ? -1 : 1)); POSTERS.forEach((a, i) => this.poster(a, i)); this.plan(PLAN)
    const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; this.mat = new MeshStandardMaterial({ map, roughness: 0.42 }); this.mat.name = 'boards'; l.ends.push(() => { map.dispose(); this.mat.dispose() })
  }
  private readonly called = new Map<LevelRoom, string>()
  private nameOf(r: LevelRoom, list: string[]) { const own = this.l.said.get(r.main) ?? undefined, n = own === false ? '' : own ? shown(own) : say(list[this.called.size % list.length]); this.called.set(r, n); return n }

  // ---- painting ----
  private within([a, b, w, h]: Area, fn: (x: CanvasRenderingContext2D, w: number, h: number) => void) { const { x } = this; x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); x.translate(a, b); fn(x, w, h); x.restore() }
  /** Enamel that has chipped along its rim, with rust below; paper that has come off at its corners. */
  private aged(x: CanvasRenderingContext2D, w: number, h: number, paper = false) {
    const r = this.rng, k = Math.min(1, this.l.wear * 1.3); for (let i = 0; i < (paper ? 26 : 60) * k; i++) { const a = r.next() * w, b = (r.next() < 0.5 ? r.next() ** 3 : 1 - r.next() ** 3) * h, s = r.next() ** 3 * (paper ? 30 : 15) + 1.5; x.fillStyle = paper ? `rgba(${r.pick(['96,84,64', '60,54,44', '120,112,96'])},${r.range(0.25, 0.9)})` : r.next() < 0.6 ? 'rgba(66,38,22,.9)' : 'rgba(30,28,26,.8)'; x.beginPath(); for (let j = 0; j < 8; j++) x.lineTo(a + Math.cos(j * 0.79) * s * r.range(0.5, 1.4), b + Math.sin(j * 0.79) * s * r.range(0.4, 1)); x.fill() }
    for (let i = 0; i < 11 * k; i++) { const a = r.next() * w, from = r.next() * h * 0.6, q = x.createLinearGradient(0, from, 0, h); q.addColorStop(0, 'rgba(58,36,22,.5)'); q.addColorStop(1, 'rgba(58,36,22,0)'); x.fillStyle = q; x.fillRect(a, from, r.range(2, paper ? 16 : 7), h) }
    if (paper && k > 0.2) for (let i = 0; i < 3; i++) if (r.chance(0.6)) { const a = r.pick([0, w]), b = r.pick([0, h]), s = r.range(30, 110); x.fillStyle = '#6f675a'; x.beginPath(); x.moveTo(a, b); for (let j = 0; j <= 7; j++) { const q = j / 7 * Math.PI / 2; x.lineTo(a + (a ? -1 : 1) * Math.cos(q) * s * r.range(0.7, 1.2), b + (b ? -1 : 1) * Math.sin(q) * s * r.range(0.7, 1.2)) } x.fill() }
  }
  private words(x: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, most: number) { x.font = `700 ${size}px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(text).width; x.save(); x.translate(cx, cy); x.scale(Math.min(1, most / w), 1); x.fillText(text, 0, 0); x.restore() }
  private name(text: string, area: Area) { this.within(area, (x, w, h) => { x.fillStyle = '#17375a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e6e1d2'; x.lineWidth = 7; x.strokeRect(15, 15, w - 30, h - 30); x.fillStyle = '#f0ecdf'; this.words(x, capitals(text), w / 2, h / 2 + 5, 112, w - 110); this.aged(x, w, h) }) }
  private sign(area: Area, way: number) {
    this.within(area, (x, w, h) => { x.fillStyle = '#e6e1d2'; x.fillRect(0, 0, w, h); x.fillStyle = '#17375a'; x.fillRect(way > 0 ? w - h : 0, 0, h, h); x.strokeStyle = '#e6e1d2'; x.lineWidth = 11; const c = way > 0 ? w - h / 2 : h / 2, s = 27; x.beginPath(); x.moveTo(c - s * way, h / 2); x.lineTo(c + s * way, h / 2); x.moveTo(c, h / 2 - s); x.lineTo(c + s * way, h / 2); x.lineTo(c, h / 2 + s); x.stroke(); x.fillStyle = '#17375a'; this.words(x, shown(WAY_OUT), way > 0 ? (w - h) / 2 : h + (w - h) / 2, h / 2 + 3, 62, w - h - 40); this.aged(x, w, h) })
  }
  private poster(area: Area, kind: number) {
    this.within(area, (x, w, h) => {
      const disc = (c: string, a: number, b: number, r: number) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill() }, shape = (c: string, ...p: number[]) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.fill() }, bars = (c: string, y: number, n: number) => { x.fillStyle = c; for (let i = 0; i < n; i++) x.fillRect(w * (0.2 + 0.05 * (i % 2)), y + i * 13, w * (0.6 - 0.1 * (i % 2)), i ? 5 : 12) }
      if (kind === 0) { const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#d9a154'); q.addColorStop(1, '#a8482e'); x.fillStyle = q; x.fillRect(0, 0, w, h); disc('#f0e2bc', w * 0.62, h * 0.32, 50); shape('#6b3a34', 0, 250, 60, 180, 120, 236, 190, 160, 256, 230, 256, 384, 0, 384); shape('#33262c', 0, 290, 90, 250, 170, 292, 256, 262, 256, 384, 0, 384); shape('#e6d2a0', 60, 262, 74, 262, 74, 276, 60, 276); bars('#ecdcb4', 324, 3) }
      else if (kind === 1) { x.fillStyle = '#2c625e'; x.fillRect(0, 0, w, h); disc('#d3aa48', w / 2, 165, 96); shape('#5e1a18', 108, 300, 106, 170, 116, 134, 118, 74, 138, 74, 140, 134, 150, 170, 148, 300); shape('#c9c0a4', 109, 196, 147, 196, 147, 246, 109, 246); shape('#8d3a34', 114, 180, 119, 150, 119, 290, 114, 290); bars('#e6dcbc', 326, 3) }
      else if (kind === 2) { x.fillStyle = '#141312'; x.fillRect(0, 0, w, h); x.strokeStyle = '#a5412a'; x.lineWidth = 5; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * 116, 170 + Math.sin(a) * 84); x.lineTo(w / 2 + Math.cos(a) * 190, 170 + Math.sin(a) * 150); x.stroke() } x.fillStyle = '#ded6c0'; x.beginPath(); x.moveTo(24, 170); x.quadraticCurveTo(w / 2, 66, w - 24, 170); x.quadraticCurveTo(w / 2, 274, 24, 170); x.fill(); disc('#a5412a', w / 2, 170, 44); disc('#0c0b0a', w / 2, 170, 21); disc('#f0ead8', w / 2 + 13, 157, 7); bars('#ded6c0', 316, 3) }
      else { x.fillStyle = '#4c1418'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#671c20' : '#38090e'; x.fillRect(i * 29, 0, 16, 290) } x.fillStyle = '#ddd3b8'; x.beginPath(); x.ellipse(w / 2, 160, 66, 88, 0, 1.571, 4.712); x.fill(); x.fillStyle = '#161314'; x.beginPath(); x.ellipse(w / 2, 160, 66, 88, 0, -1.571, 1.571); x.fill(); for (const [s, c] of [[-1, '#161314'], [1, '#ddd3b8']] as const) { x.fillStyle = c; x.beginPath(); x.ellipse(w / 2 + s * 29, 142, 15, 8, s * 0.3, 0, 7); x.fill() } x.strokeStyle = '#a5412a'; x.lineWidth = 7; x.beginPath(); x.arc(w / 2, 178, 30, 0.3, 2.84); x.stroke(); bars('#ddd3b8', 316, 3) }
      x.strokeStyle = '#d8d0ba'; x.lineWidth = 15; x.strokeRect(0, 0, w, h); this.aged(x, w, h, true)
    })
  }
  private plan(area: Area) {
    this.within(area, (x, w, h) => {
      x.fillStyle = '#ddd6c2'; x.fillRect(0, 0, w, h); x.lineJoin = x.lineCap = 'round'; const lines: [string, number[]][] = [['#a8322a', [40, 250, 170, 250, 280, 140, 430, 140, 520, 60]], ['#22527e', [60, 60, 190, 60, 280, 140, 280, 300, 330, 340]], ['#3c7a4a', [40, 160, 150, 160, 250, 250, 470, 250, 570, 160]], ['#c08a24', [430, 330, 430, 140, 370, 70, 370, 30]]]
      for (const [c, p] of lines) { x.strokeStyle = c; x.lineWidth = 11; x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke() } for (const [, p] of lines) for (let i = 0; i + 3 < p.length; i += 2) for (const k of [0, 0.5]) { const a = p[i] + (p[i + 2] - p[i]) * k, b = p[i + 1] + (p[i + 3] - p[i + 1]) * k; x.fillStyle = '#f4f0e4'; x.strokeStyle = '#1d1c1a'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, k ? 6 : 9, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#4b463c'; x.fillRect(a + 13, b - 14, 34, 4) }
      x.strokeStyle = '#4b463c'; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12); this.aged(x, w, h, true)
    })
  }

  // ---- hanging ----
  /** Puts a piece of the sheet on a wall, in a frame, leaning as the wall does there. */
  private put(d: Dresser, b: Bay, [ax, ay, aw, ah]: Area, y: number, wide: number, shift = 0): boolean {
    const { l } = this, high = wide * ah / aw, V = l.vaults, lean = d.lean(b, y), pitch = V ? Math.atan2(d.lean(b, y + high / 2) - d.lean(b, y - high / 2), high) : 0; if (pitch > 0.5) return false
    const key = `board ${ax} ${ay} ${wide.toFixed(2)}`, S = new Sheet(1), u0 = ax / W, u1 = (ax + aw) / W, v0 = 1 - (ay + ah) / this.high, v1 = 1 - ay / this.high, x = b.x + b.dx * shift + b.nx * (lean + 0.03), z = b.z + b.dz * shift + b.nz * (lean + 0.03), put = { room: d.room.id, far: 70 }, px = ax === 0 && ay === 0 ? 3 : 2, e = px / W
    S.quad([-wide / 2, -high / 2, 0.014], [wide / 2, -high / 2, 0.014], [wide / 2, high / 2, 0.014], [-wide / 2, high / 2, 0.014], [0, 0, 1], [u0 + e, v0 + e, u1 - e, v0 + e, u1 - e, v1 - e, u0 + e, v1 - e]); l.stills.geometry(this.mat, S.geometry(), l.stills.matrix(x, d.y + y, z, b.yaw, pitch), put, key); l.stills.box(FRAME, wide + 0.07, high + 0.07, 0.022, x, d.y + y, z, { ...put, yaw: b.yaw, pitch, round: 0.006 }); return true
  }
  /** The walls along a platform: its name again and again, posters between, and one plan of the lines. */
  station(d: Dresser) {
    const { room } = d, name = this.called.get(room) ?? '', i = this.names.get(name) ?? 0, area: Area = i ? [0, H + (i - 1) * 176, W, 176] : [0, 0, W, 176], runs = new Map<object, Bay[]>(); for (const b of d.bays) if (!b.hole && !d.used.has(b) && (room.way === 'x' ? b.nz : b.nx)) { const l = runs.get(b.run); l ? l.push(b) : runs.set(b.run, [b]) } let plan = true, n = d.rng.int(0, 3)
    for (const l of runs.values()) { l.sort((p, q) => p.s - q.s); const mid = (l.length - 1) >> 1; l.forEach((b, k) => { const m = ((k - mid) % 3 + 3) % 3; if (m === 0) { if (name && b.left > 1.4 && b.right > 1.4) this.put(d, b, area, 2.3, 2.8) } else if (b.left < 0.9 || b.right < 0.9) return; else if (m === 1 && plan && !b.pool) { plan = !this.put(d, b, PLAN, 1.55, 1.7); d.used.add(b) } else if (d.rng.chance(0.75) && this.put(d, b, POSTERS[n++ % 4], 1.42, 1.02)) d.used.add(b) }) }
  }
  /** Posters along a corridor, and signs where one can see from here that the way out lies to one side. */
  passage(d: Dresser) {
    const out = this.wayOut(d.room); let last = -1e9, n = d.rng.int(0, 3), told = 0
    for (const b of [...d.bays].sort((p, q) => p.run.len === q.run.len ? p.s - q.s : q.run.len - p.run.len)) {
      if (b.hole || d.used.has(b) || b.left < 0.9 || b.right < 0.9) continue; if (b.s < last) last = -1e9; if (b.s - last < 5.5) continue
      const s = out ? (out.pos.x - b.x) * b.dx + (out.pos.z - b.z) * b.dz : 0; if (out && told < 3 && Math.abs(s) > 2.5) { if (this.put(d, b, SIGNS[s > 0 ? 0 : 1], 1.75, 1.7)) { told++; last = b.s; d.used.add(b) } } else if (d.rng.chance(0.7) && this.put(d, b, POSTERS[n++ % 4], 1.42, 0.98)) { last = b.s; d.used.add(b) }
    }
  }
  /** The door by which one leaves a room on the shortest way to a ticket hall, or into the open. */
  private wayOut(from: LevelRoom): LevelCell | undefined {
    const { l } = this, doors = l.cells.filter((c) => c.kind === 'door' || c.kind === 'arch'), sides = (c: LevelCell) => [c.dir, (c.dir + 2) % 4].map((k) => l.read.storeys[c.floor].at(c.col + DIRS[k][0], c.row + DIRS[k][1])?.room), seen = new Map<LevelRoom, LevelCell | undefined>([[from, undefined]])
    for (const [r, first] of seen) { if (r.theme === 'tickethall' && r !== from) return first; for (const c of doors) { const [a, b] = sides(c); if (a !== r && b !== r) continue; const to = a === r ? b : a; if (!to) return first ?? c; if (!seen.has(to)) seen.set(to, first ?? c) } } return undefined
  }
}
