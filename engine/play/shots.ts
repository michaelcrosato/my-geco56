// Cameras that film somebody from outside, for the clips of attract mode: ahead of them, beside them, low over the ground, high above, round them.
// They find a free side by themselves, keep out of walls, and keep both in the picture when two fight.
import { Box3, type PerspectiveCamera, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { clamp, damp, dampAngle, yawOf } from '../core/math'

/** 'play' is the player's own view. The others film from outside: 'front' ahead of them, 'side' beside them, 'behind', 'low' from the ground up, 'high' from far above, 'turn' round them, 'stand' from one spot that they pass, 'face' close up. */
export type ClipView = 'play' | 'front' | 'side' | 'behind' | 'low' | 'high' | 'turn' | 'stand' | 'face'
/** A camera of a clip: its view, or [view, seconds], or [view, seconds, whom it films: a tag]. */
export type ClipShot = ClipView | [view: ClipView, seconds: number, of?: string]

/** way: from ahead of them (0) by the side (1.57) to behind (3.14); up: over the horizon, both in radians. see: how many of their heights fit in the picture; aim: how high on them it looks; fov in degrees. turn: radians a second on round them; near: the part of the way it comes closer in a second. */
interface Stand { way: number; up: number; see: number; aim: number; fov: number; turn?: number; near?: number }
const STANDS: Record<Exclude<ClipView, 'play'>, Stand> = {
  front: { way: 0.5, up: 0.07, see: 2.5, aim: 0.6, fov: 38, near: 0.035 }, side: { way: 1.5, up: 0.09, see: 2.9, aim: 0.56, fov: 38, turn: -0.03 }, behind: { way: 2.7, up: 0.24, see: 3.3, aim: 0.62, fov: 44 },
  low: { way: 0.75, up: -0.14, see: 2.3, aim: 0.72, fov: 46, turn: 0.05 }, high: { way: 2.5, up: 0.82, see: 8.5, aim: 0.3, fov: 40, turn: 0.05 }, turn: { way: 0.5, up: 0.2, see: 3.3, aim: 0.55, fov: 40, turn: 0.36 },
  stand: { way: 0.4, up: 0.1, see: 3.4, aim: 0.55, fov: 40 }, face: { way: 0.35, up: 0.03, see: 0.85, aim: 0.88, fov: 28, near: 0.02 },
}
export const VIEWS = ['play', ...Object.keys(STANDS)] as ClipView[]
/** Whom it films: where, how tall, which way they go or look. */
interface Subject { pos: Vector3; tall: number; way: number }
type Body = Entity & { height?: number; tall?: number }
/** How near two who fight are together in the picture, in heights. */
const TOGETHER = 7
const _dir = new Vector3(), _at = new Vector3(), _go = new Vector3(), _size = new Vector3(), _box = new Box3()

export class Lens {
  /** The view of now. */ view: ClipView = 'play'
  /** Whom it films, and whom they fight just now. */ private of?: Entity; private foe: () => Entity | undefined = () => undefined
  /** What it looks at and which way that goes, followed softly; metres from the top of the picture to its bottom; the share of its way back that is free. */
  private at = new Vector3(); private way = 0; private wide = 1; private pull = 1; private go = new Vector3(); private last = new Vector3()
  /** Which side it took, how much further round and higher than its view says. */ private side = 1; private round = 0; private raise = 0
  private t = 0; private hidden = 0; private tall = 1.7; private spot?: Vector3; private scene?: Subject
  constructor(readonly g: Game) {}
  private get stand() { return STANDS[this.view as Exclude<ClipView, 'play'>] }
  /** Metres back for so many metres of view. */ private get back() { return this.wide / 2 / Math.tan(this.stand.fov * Math.PI / 360) }

  /** Cuts to a view of somebody. Without anybody it films what the player's view looks at. */
  cut(view: ClipView, of?: Entity, foe: () => Entity | undefined = () => undefined) {
    const { g } = this, rig = g.render.rigs[0]; if (this.view === 'play') this.scene = this.seen(); this.view = view; g.render.whole = view !== 'play' && g.render.rigs.length > 1
    if (view === 'play') rig.director = undefined; else {
      this.of = of; this.foe = foe; this.t = this.hidden = 0; if (of) this.tall = this.measure(of); const s = this.subject(); this.tall = s.tall
      this.wide = this.wants(); this.follow(s); this.choose(); rig.director = (cam, aim, dt) => this.film(cam, aim, dt)
    } for (const r of g.render.rigs) r.cut()
  }
  private measure(e: Body) { const own = e.tall ?? e.height; if (own) return own; _box.setFromObject(e._ob); if (_box.isEmpty()) return 1; const s = _box.getSize(_size); return clamp(Math.max(s.y, Math.max(s.x, s.z) * 0.62), 0.3, 40) || 1 /* a part that is nowhere */ }
  /** What the player's view shows where nobody walks about: a board, a table, a town. */
  private seen(): Subject { const r = this.g.render.rigs[0], far = clamp(r.focus, 3, 60); return { pos: r.three.getWorldDirection(new Vector3()).multiplyScalar(far).add(r.three.position), tall: far * 0.2, way: r.yaw + Math.PI } }
  private subject(): Subject { const e = this.of; if (!e) return this.scene!; const { x, z } = e.vel; return { pos: e._ob.position, tall: this.tall, way: Math.hypot(x, z) > 1.2 ? yawOf(x, z) : e.yaw } }
  /** Whom they fight, while that is near enough to be in the picture too, and how far apart they are. */
  private pair(): [Body, number] | undefined { const f = this.view === 'face' ? undefined : this.foe(), e = this.of; if (!f?.alive || !e) return; const a = f._ob.position, b = e._ob.position, apart = Math.hypot(a.x - b.x, a.z - b.z); return apart < this.tall * TOGETHER ? [f, apart] : undefined }
  /** Metres it should see from top to bottom. */
  private wants() { const two = this.pair(), { aspect } = this.g.render.rigs[0].three; let see = this.tall * this.stand.see; if (two) see = Math.max(see, (two[1] + this.tall * 1.3) * 1.25 / clamp(aspect, 0.55, 1.5), (two[0].height ?? 1) * 1.7); return see }
  /** Looks where they are. Two who fight are seen from the side of the line between them. Without dt at once. */
  private follow(s: Subject, dt = 0) {
    const two = this.pair(), { at } = this; let { way } = s; _at.copy(s.pos).setY(s.pos.y + s.tall * this.stand.aim)
    if (two) { const q = two[0]._ob.position, dx = q.x - s.pos.x, dz = q.z - s.pos.z; _at.x += dx * 0.45; _at.z += dz * 0.45; if (two[1] > 0.3) way = yawOf(dx, dz) }
    // What follows softly trails behind whoever is fast. So it looks ahead of them, by as much as it would trail.
    const { go, last } = this; if (dt) { const v = _go.copy(s.pos).sub(last).divideScalar(dt); if (v.length() < 200) go.lerp(v, 1 - Math.exp(-3 * dt)); at.x = damp(at.x, _at.x + go.x / 9, 9, dt); at.z = damp(at.z, _at.z + go.z / 9, 9, dt); at.y = damp(at.y, _at.y + go.y / 4.5, 4.5, dt); this.way = dampAngle(this.way, way, 1.5, dt) }
    else { at.copy(_at); this.way = way; if (this.of) go.copy(this.of.vel); else go.set(0, 0, 0) } last.copy(s.pos)
  }

  // ---- finding a place ----
  /** The share of the way back that is free in a direction. What does not stop a camera but stands in between, such as a trunk, counts against it. */
  private free(way: number, up: number, d: number) {
    const P = this.g.physics, v = _dir.set(Math.sin(way) * Math.cos(up), Math.sin(up), Math.cos(way) * Math.cos(up)), room = P.room(this.at, v, Math.min(0.2, this.tall * 0.1), d, this.of)
    const hit = room > 0.5 && P.ray(this.at, v, { max: room * 0.95, ignore: [this.of, this.foe()].filter((e): e is Entity => !!e) }); return (hit ? Math.max(hit.dist, room * 0.55) : room) / d
  }
  /** Takes the side with the most air: the one before, the other one, further round, higher up. */
  private choose() {
    this.spot = undefined; if (this.view === 'stand') { this.settle(); return } const S = this.stand, d = this.back, was = this.side; let best = -1
    for (const raise of [0, 0.22, 0.5]) for (const round of [0, 0.45, -0.45, 0.9]) for (const side of [was, -was]) {
      if (best > 0.93) return; const free = this.free(this.way + side * (S.way + round), S.up + raise, d), k = free - raise * 0.3 - Math.abs(round) * 0.12; if (k > best + 0.02) { best = k; this.side = side; this.round = round; this.raise = raise; this.pull = clamp(free, 0.2, 1) }
    }
  }
  /** A spot ahead of them and a little aside, from which they are seen coming, passing and going. */
  private settle() {
    const { g, of, at } = this, s = this.subject(), ahead = Math.max(this.back * 0.55, of ? Math.hypot(of.vel.x, of.vel.z) * 1.7 : 0); let best = -1
    for (const off of [0.42, 0.8, 0.15]) for (const side of [1, -1]) {
      const w = this.way + side * off, x = s.pos.x + Math.sin(w) * ahead, z = s.pos.z + Math.cos(w) * ahead, y = Math.max(at.y, (g.physics.ground(x, z, s.pos.y + this.tall * 2, of)?.y ?? s.pos.y) + this.tall * 0.55), v = _dir.set(x, y, z).sub(at), l = v.length(), free = g.physics.room(at, v.divideScalar(l), 0.2, l, of) / l
      if (free - off * 0.1 > best + 0.02) { best = free - off * 0.1; this.spot = at.clone().addScaledVector(v, l * Math.min(1, free)) }
    }
  }
  /** Something has been in the way for a while: it cuts to a better place, if there is one, and otherwise looks for one again later. */
  private blocked(yes: boolean, dt: number) {
    this.hidden = yes ? this.hidden + dt : Math.min(0, this.hidden + dt); if (this.hidden < 0.7) return; const { side, round, raise, pull, spot } = this; this.hidden = -2.5; this.choose()
    if (!spot && this.pull < pull + 0.15) { Object.assign(this, { side, round, raise, pull }); return } this.t = 0; this.g.render.pipeline.cut()
  }

  /** Places the camera and what it looks at, and gives its degrees. */
  private film(cam: PerspectiveCamera, aim: Vector3, dt: number): number {
    const S = this.stand, { at, g } = this, P = g.physics; this.t += dt; if (!this.of || this.of.alive || this.of.is('corpse')) this.follow(this.subject(), dt || 1e-6); aim.copy(at); this.wide = damp(this.wide, this.wants(), 1.6, dt)
    if (this.spot) {
      const l = this.spot.distanceTo(at) || 1; this.blocked(l > this.wide * 5 || P.room(at, _dir.copy(this.spot).sub(at).divideScalar(l), 0.12, l, this.of) < l * 0.9, l > this.wide * 5 ? 1 : dt); cam.position.copy(this.spot)
      return clamp(Math.atan(this.wide / 2 / l) * 360 / Math.PI, 16, 58)
    }
    const way = this.way + this.side * (S.way + this.round + (S.turn ?? 0) * this.t), up = S.up + this.raise, d = this.back * (1 - Math.min(0.22, (S.near ?? 0) * this.t)), v = _dir.set(Math.sin(way) * Math.cos(up), Math.sin(up), Math.cos(way) * Math.cos(up)), free = clamp(P.room(at, v, Math.min(0.2, this.tall * 0.1), d, this.of) / d, 0.05, 1)
    this.pull = damp(this.pull, free, free < this.pull ? 12 : 1.8, dt); cam.position.copy(at).addScaledVector(v, d * this.pull); this.blocked(free < 0.62, dt)
    const { x, z } = cam.position, floor = Math.max(g.groundAt(x, z), g.water?.height?.(x, z) ?? -Infinity); if (floor < at.y) cam.position.y = Math.max(cam.position.y, floor + Math.min(0.35, this.tall * 0.22))
    return clamp(Math.atan(this.wide / 2 / (this.back * this.pull)) * 360 / Math.PI, S.fov, 62) // with a wall at its back it sees wider
  }
}
