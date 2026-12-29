// What the cars of a city are, and how hundreds of them are drawn: the realistic vehicles of the library, one draw call for each part of a kind. Every copy has its own paint, wear, lamps, wheels that turn
// and steer, and a body that leans on its springs (FLEET in garage/motor.ts). Rules know of all this only the measures (Frame) and the number of a kind.
import { Color, Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp, damp, smooth, toColor, wrapAngle, type Rng, type Tint } from '../../core/math'
import { GLOBALS } from '../../gpu/globals'
import { offAt, Stand } from '../../render/stand'
import type { Lamp } from '../../render/renderer'
import { LAMPS, shapeOf, Skin, type Shape } from '../garage/motor'
import type { Car, Frame } from './flow'

/** One kind of car: its model, how many of a hundred there are, and what it is painted. top, pull: metres per second at most, and how hard it pulls away. */
export interface Kind { model: string; often: number; top: number; pull: number; paints?: Tint[]; trim?: Tint; role?: 'taxi' | 'bus' | 'police' | 'doctor' }
const STREET: Tint[] = ['#e4e4de', '#e4e4de', '#b9bdc0', '#b9bdc0', '#1e2126', '#5b6166', '#a01f1a', '#a01f1a', '#1f4a7d', '#1f4a7d', '#3f7f93', '#b2402a', '#2f5a43', '#d0b071', '#6d2436', '#7d8f4a']
/** Who drives through a city. */
export const KINDS: Kind[] = [
  { model: 'real_sedan', often: 46, top: 15, pull: 2.6, paints: STREET }, { model: 'real_sedan', often: 13, top: 16, pull: 3, paints: ['#d99a12'], role: 'taxi' }, { model: 'real_pickup', often: 13, top: 14, pull: 2.4, paints: STREET },
  { model: 'real_van', often: 11, top: 13, pull: 2, paints: ['#e2e2dd', '#e2e2dd', '#a9adb0', '#35586a', '#7d1f1c', '#b59b62'] }, { model: 'real_jeep', often: 7, top: 14, pull: 2.4, paints: ['#474a31', '#6b5a3a', '#24272b', '#7d1f1c'] },
  { model: 'real_truck', often: 4, top: 11, pull: 1.4, paints: ['#c9c6ba', '#23405f', '#7d1f1c', '#4a5347'] }, { model: 'real_bus', often: 4, top: 11, pull: 1.2, role: 'bus' }, { model: 'real_police_car', often: 2, top: 17, pull: 3.4, role: 'police' },
]
/** What those who count have to know of a model. */
export function frameOf(g: Game, k: Kind): Frame { const s = shapeOf(g.assets.model(k.model, 'g.traffic')), z = s.bones.filter((b) => /^wheel/.test(b.name)).map((b) => b.at.z); return { len: s.size.z, wide: s.size.x - 0.12 /* mirrors give way */, base: Math.max(...z) - Math.min(...z), top: k.top, pull: k.pull } }
/** What one of them looks like: rolled once, by the rules, for whoever takes it keeps its paint. */
export interface Coat { kind: number; color: string; trim?: string; wear: number }
export const coatFor = (kinds: Kind[], kind: number, rng: Rng): Coat => { const k = kinds[kind], wear = Math.max(0, rng.next() * 0.62 - 0.3) /* most are clean, a few are not */; return { kind, color: k.paints ? '#' + toColor(rng.pick(k.paints)).getHexString() : '', wear: k.role === 'police' ? wear * 0.4 : wear } }

/** Which lamps burn, a bit for each: what fleets and their lamps on the road read. */
export const lit = { head: 1 << LAMPS.head | 1 << LAMPS.tail | 1 << LAMPS.sign, brake: 1 << LAMPS.brake, left: 1 << LAMPS.left, right: 1 << LAMPS.right, back: 1 << LAMPS.back, alarm: 1 << LAMPS.blue | 1 << LAMPS.red }
/** One car as it is seen. */
export interface Shown { readonly coat: Coat; /** Where it is drawn, and how it lies on the road. */ x: number; y: number; z: number; yaw: number; pitch: number; lean: number; nod: number; roll: number; spin: number; steer: number; bits: number; /** @internal */ slot: number; stand: number; /** How fast it was drawn last, for its springs. */ v: number; turn: number; beam?: Lamp; far: number; /** The car behind it, or none for one that stands at the kerb. */ car?: Car; there: number }
/** Weak devices take the simpler shapes so much sooner. */ const COARSE: Record<string, number> = { low: 0.5, medium: 0.7 }
const _m = new Matrix4(), _q = new Quaternion(), _e = new Vector3(), _r = new Quaternion(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), AHEAD = new Vector3(0, 0, 1), _c = new Color()

export class Fleet {
  readonly root = new Object3D(); readonly shown = new Set<Shown>(); private stands: { stand: Stand; skin: Skin; shape: Shape; paint: Color; trim: Color }[] = []; private byModel = new Map<string, number>(); private beams: Lamp[] = []; /** Lamps are lit. */ night = 0
  constructor(readonly g: Game, readonly kinds: Kind[]) { this.root.name = 'fleet'; g.scene.add(this.root) }
  private standFor(model: string): number {
    let i = this.byModel.get(model); if (i !== undefined) return i; const { g } = this, shape = shapeOf(g.assets.model(model, 'g.traffic')), skin = new Skin(g, model, {}, true), hubs = skin.u.uHubs.value, mid = shape.bones.filter((b) => /^wheel/.test(b.name)).reduce((a, b, _, l) => a + b.at.z / l.length, 0)
    shape.bones.forEach((b, k) => { if (/^wheel/.test(b.name)) hubs.set([b.at.x, b.at.y, b.at.z, b.at.z > mid + 0.2 ? 1 : 2], k * 4) }); const stand = new Stand(g, this.root, `fleet ${model}`, [0, 1, 2].map((l) => ({ off: offAt([0, 13, 42][l] * (COARSE[g.render.quality.name] ?? 1)), pieces: [{ geo: shape.solid[l], material: skin.solid }, { geo: shape.glass[l], material: skin.glass, shadow: false }] })), { far: 420 })
    stand.copies.rows(['iPaint', 4], ['iTrim', 4], ['iRide', 4]); stand.copies.ball.radius *= 1.05; for (const m of stand.meshes) if (m.name && (m as any).material === skin.glass) m.renderOrder = 2; this.stands.push({ stand, skin, shape, paint: skin.u.uPaint.value.clone(), trim: skin.u.uPaint2.value.clone() }); this.byModel.set(model, i = this.stands.length - 1); return i
  }
  /** All that are ever drawn, for g.prepare. */ ready() { for (const k of this.kinds) this.standFor(k.model); return this.stands.flatMap((s) => s.stand.meshes) }
  shapeOf(coat: Coat) { return this.stands[this.standFor(this.kinds[coat.kind].model)].shape }
  /** fades: it has come during the play, and appears within a moment. */
  add(coat: Coat, car?: Car, fades = false): Shown {
    const at = this.standFor(this.kinds[coat.kind].model), s = this.stands[at], o: Shown = { coat, x: 0, y: -1e3, z: 0, yaw: 0, pitch: car?.pitch ?? 0, lean: 0, nod: 0, roll: 0, spin: 0, steer: 0, bits: 0, slot: s.stand.add(_m.makeScale(0, 0, 0)), stand: at, v: 0, turn: 0, far: 0, car, there: fades ? 0 : 1 }, C = s.stand.copies
    const p = coat.color ? toColor(coat.color, _c) : s.paint; C.row(o.slot, 0, p.r, p.g, p.b, coat.wear); this.shown.add(o); this.trim(o); return o
  }
  private trim(o: Shown) { const s = this.stands[o.stand], t = o.coat.trim ? toColor(o.coat.trim, _c) : s.trim; s.stand.copies.row(o.slot, 1, t.r, t.g, t.b, o.bits) }
  remove(o: Shown) { if (!this.shown.delete(o)) return; this.stands[o.stand].stand.remove(o.slot); this.dim(o) }
  private dim(o: Shown) { if (o.beam) { o.beam.enabled = false; this.beams.push(o.beam); o.beam = undefined } }
  /** Puts it where it is now. */
  private place(o: Shown) { const { stand } = this.stands[o.stand]; _q.setFromAxisAngle(UP, o.yaw); if (o.pitch || o.lean) _q.multiply(_r.setFromAxisAngle(SIDE, o.pitch)).multiply(_r.setFromAxisAngle(AHEAD, o.lean)); _m.compose(_e.set(o.x, o.y, o.z), _q, _s); stand.set(o.slot, _m); if (o.there < 1) stand.copies.put(o.slot, 27, 0.25 + 0.75 * o.there) }
  /** One that stands still. */
  park(o: Shown, x: number, y: number, z: number, yaw: number) { o.x = x; o.y = y; o.z = z; o.yaw = yaw; this.place(o) }

  /** Before every picture: k is how far it is between two steps. */
  frame(dt: number, k: number) {
    const { g } = this, eyes = g.render.rigs.map((r) => r.three.position), dark = 1 - GLOBALS.gWhite.value, wet = GLOBALS.gRain?.value ?? 0; this.night = dark > 0.35 || wet > 0.25 ? 1 : 0; const t = GLOBALS.gTime.value, tick = t * 1.45 % 1 < 0.52
    for (const o of this.shown) {
      const c = o.car; if (!c) { o.far = Infinity; continue } o.x = c.x0 + (c.x - c.x0) * k; o.y = c.y0 + (c.y - c.y0) * k; o.z = c.z0 + (c.z - c.z0) * k; const yaw = c.yaw0 + wrapAngle(c.yaw - c.yaw0) * k, turned = wrapAngle(yaw - o.yaw); o.yaw = yaw
      let far = Infinity; for (const e of eyes) far = Math.min(far, Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z)); o.far = far; o.pitch = c.pitch; const high = far < 80 ? (c.lane.edge ?? c.lane.turn?.from.edge)?.street.high : undefined; if (high) { const w = c.frame.wide / 2, rx = Math.cos(yaw) * w, rz = -Math.sin(yaw) * w; o.lean = Math.atan2(high(o.x + rx, o.y, o.z + rz) - high(o.x - rx, o.y, o.z - rz), w * 2) } else o.lean = 0; if (o.there < 1) o.there = Math.min(1, o.there + dt * 1.6); this.place(o); if (far > 160) continue
      const s = this.stands[o.stand], hub = s.shape.bones.find((b) => /^wheel/.test(b.name))!; o.spin = (c.gone / hub.at.y) % (Math.PI * 2); o.steer = damp(o.steer, -c.steer, 10, dt); if (dt > 0) { const a = (c.v - o.v) / dt; o.v = c.v; o.turn = damp(o.turn, clamp(turned / dt, -1.5, 1.5), 8, dt); o.nod = damp(o.nod, clamp(-a * 0.0055, -0.03, 0.045), 5, dt); o.roll = damp(o.roll, clamp(-o.turn * c.v * 0.011, -0.05, 0.05), 5, dt) }
      s.stand.copies.row(o.slot, 2, o.spin, o.steer, o.nod, o.roll); const bits = (this.night ? lit.head : 0) | (c.v < -0.1 ? lit.back : c.a < -0.6 || c.v < 0.1 && c.a <= 0.05 ? lit.brake : 0) | (tick ? (c.blink < 0 || c.data.hazard ? lit.left : 0) | (c.blink > 0 || c.data.hazard ? lit.right : 0) : 0) | (c.data.alarm ? lit.alarm : 0); if (bits !== o.bits) { o.bits = bits; this.trim(o) }
    }
    for (const s of this.stands) { s.skin.lights = ALL; s.skin.frame(t); s.skin.u.uLamp.value[LAMPS.left] = s.skin.u.uLamp.value[LAMPS.right] = 5 * (0.75 + 1.5 * (1 - dark)); s.skin.u.uLamp.value[LAMPS.tail] = 1.9 * (0.75 + 1.5 * (1 - dark)); s.skin.u.uLamp.value[0] = 0; s.skin.u.uLamp.value[LAMPS.brake] = 9 * (0.75 + 1.5 * (1 - dark)) }
    this.light(dark)
  }
  /** The nearest ones throw their light on the road. */
  private light(dark: number) {
    const { g } = this, q = g.render.quality.name, most = q === 'low' ? 0 : q === 'medium' ? 8 : 20, on = this.night && dark > 0.35 && most > 0; if (!on) this.nearest.length = 0; else if (this.looked++ % 8 === 0) this.nearest = [...this.shown].filter((o) => o.car && o.far < 90).sort((a, b) => a.far - b.far).slice(0, most); const near = this.nearest
    for (const o of this.shown) if (o.beam && !near.includes(o)) this.dim(o)
    for (const o of near) {
      if (!this.shown.has(o)) continue; const at = this.stands[o.stand].shape.meta.lamps.head?.[0]; if (!at) continue; if (!o.beam) { o.beam = this.beams.pop() ?? this.lamp(); o.beam.enabled = true; o.beam._level = 0 } const s = Math.sin(o.yaw), c = Math.cos(o.yaw), d = at[2] + 0.2
      o.beam.pos.set(o.x + s * d, o.y + at[1], o.z + c * d); o.beam.dir.set(s, -0.1 - o.pitch, c).normalize(); o.beam.power = 4 * smooth(90, 65, o.far) * smooth(0.35, 0.7, dark)
    }
  }
  /** Whose lamps throw light, chosen anew every few pictures. */ private nearest: Shown[] = []; private looked = 0
  private lamp(): Lamp { const l = this.g.light({ pos: [0, 0, 0], toward: [0, -0.1, 1], cone: 0.8, power: 4, range: 26, color: '#ffe6bd' }); l._looks = true; return l }
  dispose() { for (const s of this.stands) { s.stand.end(); s.skin.dispose() } for (const l of [...this.beams, ...[...this.shown].flatMap((o) => o.beam ?? [])]) l.remove(); this.shown.clear(); this.root.removeFromParent() }
}
const _s = new Vector3(1, 1, 1), /** Which of them burn is told copy by copy. */ ALL = { head: true, tail: true, brake: true, left: true, right: true, back: true, alarm: true }
