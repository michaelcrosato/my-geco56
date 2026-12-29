// How a field is drawn: its earth, the plants that grow on it day and night, what flies up when somebody works, and the square one means.
// It reads the rules and decides nothing. One place for all fields of a scene keeps the plants of one kind together, whoever grows them.
import { Box3, Color, Matrix4, Mesh, Object3D, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'
import type { Game } from '../../game'
import { clamp, damp, toColor } from '../../core/math'
import { Crowd, type CrowdItem, type CrowdKind } from '../../world/crowd'
import { floraMaterial } from '../../world/flora'
import type { Crop } from './crops'
import { AT, LOOKS, plantShape, yieldShape } from './grow'
import type { FieldSquare } from './rules'
import { Frame } from '../frame'
import { gardenTool } from './tools'

/** What stands on one square just now. */
interface Plant { key: string; item: CrowdItem; /** Its size, and where that is going. */ size: number; to: number; /** A spring that sets it swinging: how far it is out, and how fast. */ pop: number; v: number; droop: number; tone: number; turn: number; asleep: boolean }
const _m = new Matrix4(), _q = new Quaternion(), _t = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0)

/** The plants of all fields of a scene. */
export class Beds {
  readonly crowd: Crowd; readonly material: Material
  constructor(readonly g: Game) { this.crowd = new Crowd(g); this.crowd.root.name = 'beds'; g.scene.add(this.crowd.root); this.material = floraMaterial(g, 1, true); Frame.ahead(g); this.crowd.add('radish/0/0', () => this.kind('radish', 0, 0), _m.makeScale(0, 0, 0), [1, 1, 1]) /* nobody sees it, but its shader is there before the first seed */ }
  kind(look: string, step: number, v: number): CrowdKind {
    const lods = [0, 1, 2].map((l) => [{ geo: plantShape(look, step, v, l), material: this.material }]), radius = lods[0][0].geo.boundingSphere!.radius
    return { lods, radius, tinted: true, yields: LOOKS[look].tall > 2, detail: 1.1, far: 60 + radius * 70 }
  }
  frame(dt: number) { this.crowd.frame(this.g.render.rigs.map((r) => r.three), dt) }
  dispose() { this.crowd.clear(); this.crowd.root.removeFromParent(); this.material.dispose() }
}
/** The step that is drawn, and how large within it: between two shapes a plant only grows. */
export function stepOf(s: FieldSquare): [step: number, size: number] {
  if (s.ripe) return [AT.length - 1, 1]; const age = clamp(s.age, 0, 0.999); let i = 0; while (i < AT.length - 2 && age >= AT[i + 1] - 0.05) i++
  const from = i ? AT[i] - 0.05 : 0, next = AT[i + 1] - 0.05; return [i, i === AT.length - 2 ? 1 : (i ? 1 : 0.45 + 0.55 * clamp(age / from || age / next)) * (1 + 0.16 * clamp((age - from) / (next - from)))]
}

export class Plants {
  private readonly on = new Map<number, Plant>(); /** Weeds, and how high they stood when they were last drawn. */ private readonly wild = new Map<number, { item: CrowdItem; high: number }>(); private busy = true; private turn = -1; private clock = 0
  constructor(readonly beds: Beds, readonly crops: Map<string, Crop>, private readonly place: (s: FieldSquare, out: Vector3) => Vector3, readonly yaw: number, readonly cell: number) {}
  /** Looks which plants have changed. turn: counts what the rules do. */
  sync(all: readonly FieldSquare[], turn: number, once = false) {
    if (turn === this.turn) return; this.turn = turn
    for (const s of all) {
      this.weeds(s); const k = s.crop ? this.crops.get(s.crop) : undefined, had = this.on.get(s.i); if (!k) { if (had) this.pull(s.i); continue }
      const [step, size] = stepOf(s), v = LOOKS[k.look].to === 1 ? (s.look + s.i) % 3 : s.look, key = `${k.look}/${step}/${v}`, tall = k.size ? k.size / LOOKS[k.look].tall : 1, big = size * tall * this.cell * (s.giant ? 1 + 0.75 * s.age : 1)
      let p = had; if (p && p.key !== key) { this.beds.crowd.remove(p.item); p.item = this.add(key, k.look, step, v); p.key = key; p.v += 2.2; p.asleep = false }
      if (!p) { this.on.set(s.i, p = { key, item: this.add(key, k.look, step, v), size: once ? big : 0.05, to: big, pop: 0, v: once ? 0 : 2, droop: 0, tone: -1, turn: ((s.i * 7) % 4) * Math.PI / 2, asleep: false }); if (once) p.droop = this.sad(s) }
      if (Math.abs(p.to - big) > 0.004 || Math.abs(p.droop - this.sad(s)) > 0.01) { p.to = big; p.asleep = false } this.busy = true
    }
  }
  private weeds(s: FieldSquare) {
    const w = this.wild.get(s.i), high = s.weeds > 0.12 ? 0.35 + 0.65 * s.weeds : 0; if (!high) { if (w) { this.beds.crowd.remove(w.item); this.wild.delete(s.i) } return } if (w && Math.abs(w.high - high) < 0.04) return
    const v = (s.c * 5 + s.r * 3) % 3, item = w?.item ?? this.beds.crowd.add(`weed/${v}`, () => this.beds.kind('weed', AT.length - 1, v), _m.makeScale(0, 0, 0), [1, 1, 1]); this.wild.set(s.i, { item, high })
    item.group.stand.set(item.index, _m.compose(this.place(s, _p), _q.setFromAxisAngle(UP, this.yaw + v * 1.3), _s.setScalar(high * this.cell)))
  }
  private sad(s: FieldSquare) { return s.dead ? 1.6 : clamp((s.dry - 0.7) / 0.6) }
  private add(key: string, look: string, step: number, v: number) { return this.beds.crowd.add(key, () => this.beds.kind(look, step, v), _m.makeScale(0, 0, 0), [1, 1, 1]) }
  private pull(i: number) { const p = this.on.get(i); if (p) { this.beds.crowd.remove(p.item); this.on.delete(i) } }
  /** Sets one swinging: watered, brushed against, reaped from. */
  nudge(i: number, much: number) { const p = this.on.get(i); if (p) { p.v += much; p.asleep = false; this.busy = true } }
  frame(all: readonly FieldSquare[], dt: number) {
    if (!this.busy) return; this.busy = false; this.clock += dt; const d = Math.min(dt, 1 / 20)
    for (const [i, p] of this.on) {
      if (p.asleep) continue; const s = all[i], sad = this.sad(s), k = s.crop ? this.crops.get(s.crop) : undefined; if (!k) continue
      p.size = damp(p.size, p.to, 7, dt); p.v += (-p.pop * 190 - p.v * 11) * d; p.pop += p.v * d; p.droop = damp(p.droop, sad, 3, dt)
      const w = p.size * (1 - 0.5 * p.pop), h = p.size * (1 + p.pop) * (1 - 0.24 * Math.min(1, p.droop)), it = p.item, tone = Math.round(p.droop * 24); this.place(s, _p)
      _q.setFromAxisAngle(UP, this.yaw + p.turn).multiply(_t.setFromAxisAngle(X, 0.2 * Math.min(1.2, p.droop))); it.group.stand.set(it.index, _m.compose(_p, _q, _s.set(w, h, w)))
      if (tone !== p.tone) { p.tone = tone; const a = Math.min(1, p.droop), b = Math.max(0, p.droop - 1) / 0.6, c = k.tint === undefined ? WHITE : toColor(k.tint, _c); it.group.stand.copies.color(it.index, c.r * (1 + 0.5 * a) * (1 - 0.55 * b), c.g * (1 - 0.12 * a) * (1 - 0.62 * b), c.b * (1 - 0.45 * a) * (1 - 0.5 * b)) }
      if (Math.abs(p.size - p.to) < 0.002 && Math.abs(p.pop) < 0.002 && Math.abs(p.v) < 0.02 && Math.abs(p.droop - sad) < 0.005) p.asleep = true; else this.busy = true
    }
  }
  clear() { for (const i of [...this.on.keys()]) this.pull(i); for (const w of this.wild.values()) this.beds.crowd.remove(w.item); this.wild.clear() }
}
const WHITE = new Color(1, 1, 1), _c = new Color()

/** What was reaped, as a thing: for cards, and to fly into somebody's bag. */
export function yieldMesh(g: Game, look: string, material: Material = floraMaterial(g, 1, true)): Mesh {
  let geo = yields.get(look); if (!geo) yields.set(look, geo = yieldShape(look)); const m = new Mesh(geo, material); m.name = look; m.castShadow = true; m.userData.noCollide = true; return m
}
const yields = new Map<string, BufferGeometry>()
/** A bag of seeds, with what comes of them on top. */
export function packet(g: Game, look: string): Object3D { const o = new Object3D(), bag = gardenTool(g, 'seeds').copy(), on = yieldMesh(g, look), box = new Box3().setFromObject(on), size = box.getSize(new Vector3()), k = 0.15 / Math.max(size.x, size.y, size.z); on.scale.setScalar(k); on.position.set(-(box.min.x + box.max.x) / 2 * k, 0.075 - box.min.y * k, -(box.min.z + box.max.z) / 2 * k); o.add(bag, on); return o }
