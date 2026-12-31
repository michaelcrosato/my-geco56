// How the people of a city look: who they are, what they wear, and which move goes with what they do (Folk). Drawn by the hundred (char/extras.ts). Nothing here is a rule.
import type { Game } from '../../game'
import { fail } from '../../core/errors'
import { angleTo, clamp, damp, toColor, wrapAngle, type Rng, type Tint } from '../../core/math'
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Matrix4, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Extras, type Extra } from '../../char/extras'
import { GLOBALS } from '../../gpu/globals'
import { Stand } from '../../render/stand'
import type { Mood, Passer } from './folk'

/** A figure of the library, how many of a hundred look like that, and how it walks. */
export interface Figure { model: string; often: number; walk: string[]; run: string; tops?: Tint[]; legs?: Tint[]; hair?: Tint[]; /** Of a cap or a pack. */ gear?: Tint[]; /** Default all; a figure that is painted dark cannot be made very pale. */ skins?: Tint[]; /** Named by the game: it keeps its colours, and its steps are as long as its legs. */ own?: boolean }
const TOPS: Tint[] = ['#8c3b2e', '#2f4f6b', '#d9d2c3', '#3f5a42', '#c78a3a', '#6b4a6e', '#23262b', '#a9b4b8', '#b5533c', '#4d7a86', '#e3c7a8', '#7a2f3d'], LEGS: Tint[] = ['#26303f', '#3b3a38', '#5a4c3c', '#1d2024', '#6d6a5f', '#39465a'], HAIR: Tint[] = ['#2a1d15', '#14110f', '#5b3a22', '#8a6237', '#c9a66b', '#7d7a76', '#6e2f1b'], SKIN: Tint[] = ['#f1c7a5', '#e0a982', '#c98a62', '#a76b46', '#7a4a2e', '#553421'], YOUNG: Tint[] = ['#d8c23a', '#c9503f', '#3f7fb5', '#4f9a6a', '#e8e2d6', '#e08a3c', '#7a5aa0', '#2b2e36', '#d97b9a', '#8fb8c9'], SHORTS: Tint[] = ['#5a5a4a', '#3d4f6b', '#8a7a5c', '#2a2c31', '#6f7d86', '#7a4f3a'], PACKS: Tint[] = ['#c8452f', '#2f5f8a', '#3f7a5a', '#33363d', '#c9922f', '#6f4a86', '#8a8f96'], SUITS: Tint[] = ['#2f3b52', '#23262b', '#4a4640', '#5a3f3f', '#6b6f78', '#7a6a55']
const her = ['walk_woman', 'walk', 'walk_relaxed'], his = ['walk', 'walk_relaxed', 'walk_happy']
export const FIGURES: Figure[] = [
  { model: 'casual_f_1', often: 16, walk: her, run: 'run_woman', tops: TOPS, legs: LEGS, hair: HAIR }, { model: 'casual_m_1', often: 16, walk: his, run: 'run', tops: TOPS, legs: LEGS, hair: HAIR }, { model: 'casual_f_2', often: 15, walk: her, run: 'run_woman', tops: TOPS, legs: LEGS, hair: HAIR },
  { model: 'casual_m_2', often: 15, walk: his, run: 'run', tops: TOPS, legs: LEGS, hair: HAIR, skins: SKIN.slice(2) }, { model: 'teen_f', often: 9, walk: ['walk_happy', 'walk_woman'], run: 'run_woman', tops: YOUNG, legs: SHORTS, hair: HAIR, gear: PACKS }, { model: 'teen_m', often: 9, walk: ['walk_relaxed', 'walk_happy'], run: 'run', tops: YOUNG, legs: SHORTS, hair: HAIR, gear: PACKS },
  { model: 'agent_f', often: 6, walk: ['walk_woman', 'walk_formal'], run: 'run_woman', tops: SUITS, legs: SUITS, hair: HAIR }, { model: 'worker_m', often: 3, walk: ['walk_heavy', 'walk'], run: 'run' },
  { model: 'police_m', often: 0, walk: ['walk'], run: 'run' }, // at the wheel of police cars
]
/** What one of them wears: rolled once, by the rules, for whoever is pulled out of a car keeps his face. */
export interface Dress { kind: number; top?: Tint; legs?: Tint; hair?: Tint; gear?: Tint; skin?: Tint; scale: number; style: number }
export const dressFor = (figures: Figure[], kind: number, rng: Rng): Dress => { const f = figures[kind], of = (l?: Tint[]) => l && rng.pick(l); return { kind, top: of(f.tops), legs: of(f.legs), hair: of(f.hair), gear: of(f.gear), skin: f.own ? undefined : rng.pick(f.skins ?? SKIN), scale: rng.range(0.95, 1.05), style: rng.next() } }

/** Figures of the names that a game gives: painted people, or bodies of its own, each with its own walk. The police stays as it is. */
export const figuresOf = (g: Game, names?: string[]): Figure[] => !names?.length ? FIGURES : [...names.map((model): Figure => { const m = g.assets.model(model, 'folk').meta as { rig?: string; instead?: Record<string, string> }; if (m.rig !== 'universal') fail(`folk: "${model}" is no person.`, "Name painted people such as 'casual_f_1', or bodies of your own: g.body('baker', …)."); return { model, often: 100 / names.length, walk: [m.instead?.walk ?? 'walk'], run: m.instead?.run ?? 'run', own: true } }), FIGURES[FIGURES.length - 1]]
/** How an umbrella is held. */ const HOLDS = 'idle_torch', BROLLY: Tint[] = ['#1b1d22', '#1b1d22', '#23304a', '#7c1f24', '#3b4a3c', '#c9a227', '#8d3f6a', '#2f6f74']
/** The moves for each mood; for the first ones the walk of the figure stands in. */
const MOVES: Record<Exclude<Mood, 'walk'>, string[]> = { wait: ['idle', 'idle_look', 'idle_calm'], window: ['idle_look', 'think'], phone: ['phone'], chat: ['talk', 'idle_calm', 'nod', 'talk'], stare: ['idle_alert', 'point'], leap: ['dodge'], down: ['knockdown', 'fall_side'], rise: ['get_up'], angry: ['insult', 'angry'], cower: ['scared'], dead: ['die', 'fall_heap'] }
export const ALL_MOVES = [...new Set([...Object.values(MOVES).flat(), ...FIGURES.flatMap((f) => [...f.walk, f.run]), 'walk', 'walk_phone', 'sprint', 'drive', 'sit_idle', 'idle', HOLDS])]

/** Somebody at a wheel: where the car is, and where in it the seat is. */
export interface Seat { key: object; dress: Dress; x: number; y: number; z: number; yaw: number; pitch: number; steer: number; at: [number, number, number]; /** He only rides along, on the seat beside. */ rides?: boolean }
interface Seen { who: Passer; dress: Dress; body?: Extra; mood?: Mood; walks: string; /** Its umbrella, how far it is open, and where the hand is. */ roof?: number; open: number; hand?: [number, number, number]; /** Its telephone. */ cell?: number }
export class Crowd {
  readonly extras: Extras; private seen = new Map<Passer, Seen>(); private drivers = new Map<object, { body: Extra; hips: [number, number, number]; there: number }>(); private turn = 0
  private brollies?: { stand: Stand; mat: MeshStandardMaterial }; private spare: number[] = []; private cells?: { stand: Stand; mat: MeshStandardMaterial }; private idle: number[] = []
  /** Which of the figures drawn stands for which: weak devices draw five instead of nine, for each is a few draw calls. */ private as: number[]
  constructor(readonly g: Game, readonly figures: Figure[], readonly most: number) { const few = g.render.quality.name === 'low' && figures === FIGURES ? [0, 1, 0, 1, 4, 5, 0, 1, 8] : figures.map((_, i) => i), used = [...new Set(few)]; this.as = few.map((k) => used.indexOf(k)); this.extras = new Extras(g, used.map((k) => figures[k].model), most, figures === FIGURES ? ALL_MOVES : [...ALL_MOVES, ...figures.flatMap((f) => [...f.walk, f.run])]) }
  /** For g.prepare: umbrellas, too, before it rains. */ ready() { this.brollies ??= brolly(this.g, this.extras.root); this.cells ??= cell(this.g, this.extras.root) }
  /** Shows exactly these. */ keep(all: Map<Passer, Dress>) { for (const who of this.seen.keys()) if (!all.has(who)) this.remove(who); for (const [who, d] of all) if (!this.seen.has(who)) this.add(who, d, this.turn > 0 && !who.data.robbed) }
  add(who: Passer, dress: Dress, fades = false) { const f = this.figures[dress.kind], body = this.extras.add(this.as[dress.kind], dress); if (body) { body.scale = dress.scale; if (fades) body.there = 0 } this.seen.set(who, { who, dress, body, open: 0, walks: dress.style > 0.93 ? 'walk_phone' : f.walk[Math.floor(dress.style * 97) % f.walk.length] }) }
  remove(who: Passer) { const s = this.seen.get(who); if (!s) return; if (s.body) this.extras.remove(s.body); this.shut(s); this.hangs(s); this.seen.delete(who) }
  private hangs(s: Seen) { if (s.cell === undefined) return; this.cells!.stand.set(s.cell, _m.makeScale(0, 0, 0)); this.idle.push(s.cell); s.cell = undefined }
  /** Whoever telephones has something at his ear. */
  private calls(s: Seen) {
    const b = s.body; if (!b || b.move !== 'phone' && b.move !== 'walk_phone' || this.extras.distance(b) > 26) { this.hangs(s); return } const C = this.cells ??= cell(this.g, this.extras.root); s.cell ??= this.idle.pop() ?? C.stand.add(_m.makeScale(0, 0, 0)); C.stand.set(s.cell, this.extras.wrist(b, _m).multiply(IN_HAND))
  }
  private shut(s: Seen) { if (s.roof === undefined) return; this.brollies!.stand.set(s.roof, _m.makeScale(0, 0, 0)); this.spare.push(s.roof); s.roof = undefined; if (s.body) s.body.grip = 0 }
  /** Umbrellas go up when it rains: of three people two have one with them. */
  private shelter(s: Seen, b: Extra, dt: number, wet: boolean) {
    const { who, dress: d } = s, on = wet && (d.style * 53) % 1 < 0.68 && (who.mood === 'walk' && who.fear <= 0 || who.mood === 'wait' || who.mood === 'window' || who.mood === 'stare' || who.mood === 'chat'); s.open = damp(s.open, on ? 1 : 0, on ? 3 : 9, dt); if (s.open < 0.03) { this.shut(s); return } b.hold = HOLDS; b.grip = Math.min(1, s.open * 1.2)
    const B = this.brollies ??= brolly(this.g, this.extras.root); if (s.roof === undefined) { s.roof = this.spare.pop() ?? B.stand.add(_m.makeScale(0, 0, 0)); const c = toColor(BROLLY[Math.floor(d.style * 331) % BROLLY.length]); B.stand.copies.color(s.roof, c.r, c.g, c.b) } const h = s.hand ??= this.extras.grasp(this.as[d.kind], HOLDS), k = b.scale, c = Math.cos(b.yaw), n = Math.sin(b.yaw), bob = Math.sin(who.gone * 8.4) * 0.012
    B.stand.set(s.roof, _m.compose(_p.set(b.x + (c * h[0] + n * h[2]) * k, b.y + h[1] * k + bob, b.z + (c * h[2] - n * h[0]) * k), _q.setFromAxisAngle(_p2.set(c, 0, -n), Math.min(0.1, who.v * 0.06) - 0.3 /* over the head, not before it */).multiply(_q2.setFromAxisAngle(UP, b.yaw + d.style * 6)), _s.set(s.open, 0.6 + 0.4 * s.open, s.open)))
  }
  private move(s: Seen): void {
    const { who, body: b, dress: d } = s, x = this.extras; if (!b) return
    if (who.mood === 'walk') {
      const f = this.figures[d.kind], fast = who.v > 2.3, name = who.v < 0.12 ? 'idle' : fast ? who.v > 4.6 ? 'sprint' : f.run : s.walks; x.play(b, name, 0.22); const m = x.about(b.move); b.rate = m?.speed ? f.own ? clamp(who.v / m.speed / x.stride(b.kind), 0.4, 2.6) : clamp(who.v / m.speed, 0.4, 1.9) : 1; s.mood = 'walk'; return
    }
    const l = MOVES[who.mood]; if (s.mood !== who.mood) { s.mood = who.mood; x.play(b, l[who.id % l.length], who.mood === 'leap' || who.mood === 'down' ? 0.08 : 0.25); if (who.mood === 'rise') b.rate = Math.max(0.6, (x.about('get_up')?.dur ?? 1.3) / who.long) } else if (who.mood === 'chat') { const k = (Math.floor(who.t / 2.6) + who.id) % l.length; x.play(b, l[k], 0.35) }
  }
  /** Before every picture: k is how far it is between two steps. */
  frame(dt: number, k: number, seats: Iterable<Seat>) {
    const x = this.extras, wet = GLOBALS.gRain.value > 0.12
    for (const s of this.seen.values()) {
      const { who, body: b } = s; if (!b) continue; b.x = who.x0 + (who.x - who.x0) * k; b.y = who.y0 + (who.y - who.y0) * k; b.z = who.z0 + (who.z - who.z0) * k; b.yaw = who.yaw0 + wrapAngle(who.yaw - who.yaw0) * k; this.move(s); if (b.there < 1) b.there = Math.min(1, b.there + dt * 1.6)
      // They look at what goes on, at whom they talk to, and both ways before they cross.
      let to = 0; if (who.mood === 'stare' || who.mood === 'angry' || who.mood === 'chat' || who.mood === 'window') to = angleTo(b.yaw, Math.atan2(who.ex - b.x, who.ez - b.z)); else if (who.mood === 'wait') to = Math.sin(who.t * 1.3 + who.id) * 0.9; else if (who.mood === 'walk' && !who.walk.over && who.fear <= 0) to = Math.sin(who.gone * 0.35 + who.id * 2.1) * 0.35; b.look = damp(b.look, clamp(to, -1.1, 1.1), 4, dt); if (wet || s.roof !== undefined) this.shelter(s, b, dt, wet)
    }
    // Whoever sits at a wheel.
    this.turn++; for (const o of seats) {
      let d = this.drivers.get(o.key); if (!d) { const w = o.dress, body = x.add(this.as[w.kind], w); if (!body) continue; const move = o.rides ? 'sit_idle' : 'drive'; x.play(body, move, 0.01); body.scale = w.scale * 0.97 * (this.figures[w.kind].own ? Math.min(1, 1.72 / x.high(this.as[w.kind])) : 1) /* no hat of a game's own goes through the roof */; this.drivers.set(o.key, d = { body, hips: x.hips(this.as[w.kind], move), there: 0 }) } d.there = this.turn
      const b = d.body, S = b.scale, sx = (o.rides ? -o.at[0] : o.at[0]) - d.hips[0] * S, up = o.at[1] - d.hips[1] * S, z0 = o.at[2] - d.hips[2] * S, p = Math.sin(o.pitch), sz = z0 + up * p, c = Math.cos(o.yaw), n = Math.sin(o.yaw); b.x = o.x + c * sx + n * sz; b.y = o.y + up - z0 * p; b.z = o.z - n * sx + c * sz; b.yaw = o.yaw; b.pitch = o.pitch; b.look = damp(b.look, o.rides ? Math.sin(this.turn * 0.011 + o.dress.style * 9) * 0.7 : clamp(o.steer * 1.4, -0.7, 0.7), 5, dt)
    } for (const [key, d] of this.drivers) if (d.there !== this.turn) { x.remove(d.body); this.drivers.delete(key) }
    x.frame(dt); for (const s of this.seen.values()) this.calls(s)
  }
  dispose() { for (const o of [this.brollies, this.cells]) { o?.stand.end(); o?.mat.dispose() } this.extras.dispose(); this.seen.clear(); this.drivers.clear() }
}
/** How a telephone lies in a right hand, seen from its wrist. */ const IN_HAND = new Matrix4().compose(new Vector3(-0.036, 0.09, -0.004), new Quaternion(0, 0.7742, 0.633, 0), new Vector3(1, 1, 1))
/** A telephone with its screen towards the cheek. */
function cell(g: Game, root: Object3D) { const geo = new BoxGeometry(0.009, 0.148, 0.072), mat = new MeshStandardMaterial({ color: '#15171b', roughness: 0.25, metalness: 0.3 }); return { mat, stand: new Stand(g, root, 'telephones', [{ off: 0, pieces: [{ geo, material: mat, shadow: false }] }], { far: 40, shadow: false }) } }
const _m = new Matrix4(), _p = new Vector3(), _p2 = new Vector3(), _s = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion(), UP = new Vector3(0, 1, 0)
/** An open umbrella, its handle at the origin: eight panels that sag between their ribs, black below. */
function brolly(g: Game, root: Object3D) {
  const R = 0.56, top = 0.86, cone = new ConeGeometry(R, 0.24, 16, 4, true), p = cone.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) / R, a = Math.atan2(z, x); p.setY(i, top - 0.27 * r * r - Math.abs(Math.sin(a * 4)) * -0.03 * r); const k = 1 - 0.07 * Math.abs(Math.sin(a * 4)) * r; p.setXYZ(i, x * k, p.getY(i), z * k) } cone.computeVertexNormals()
  const pole = new CylinderGeometry(0.009, 0.009, top + 0.12, 6); pole.translate(0, top / 2 + 0.02, 0); const inks = (q: BufferGeometry, c: number) => { q.setAttribute('color', new Float32BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(c), 3)); return q }
  const mat = new MeshStandardMaterial({ roughness: 0.55, side: DoubleSide, vertexColors: true }), geo = mergeGeometries([inks(cone, 1), inks(pole, 0.12)])!; return { mat, stand: new Stand(g, root, 'umbrellas', [{ off: 0, pieces: [{ geo, material: mat }] }], { far: 110 }) }
}
