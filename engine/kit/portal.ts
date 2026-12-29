// Portals: two openings, and whoever goes into one comes out of the other. The rules stand in physics/gates.ts, the pictures in render/panes.ts. Here is what a game calls, and all that makes one believe it: whoever stands in
// an opening is seen on both sides, lamps shine through, sounds come through, walkers and the computer's own players know the way, and the camera of whoever goes through does not jump.
import { BoxGeometry, BufferGeometry, Color, Group, Material, Matrix4, Mesh, type Object3D, Quaternion, SkinnedMesh, TorusGeometry, Vector3 } from 'three'
import { Twins } from '../char/creature-draw'
import { Entity } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import { clamp, toColor, toVec, type Place, type Tint } from '../core/math'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { Gate, Gates } from '../physics/gates'
import type { RayHit } from '../physics/physics'
import type { CameraRig } from '../render/camera'
import type { Eye } from '../render/eyes'
import type { Pane } from '../render/panes'
import type { Lamp } from '../render/renderer'
import { LV } from '../world/level/wgsl'
import { paneAt, Shows } from './views'

export interface PortalPlace {
  /** The middle of the opening; [x, z] stands it on the ground. */
  at: Place
  /** Which way it looks, in radians: 0 along +Z, as entities do. One steps in from there. Default 0. */
  yaw?: number
  /** Leans it back, in radians: -1.57 lies in the floor and looks up, 1.57 hangs under the ceiling and looks down. Default 0. */
  pitch?: number
}
export interface PortalOptions {
  /** Metres wide and high, both ends alike. Default [1.4, 2.3]; a car wants [4, 3]. */
  size?: [number, number]
  /** An oval as wide and high as its size. Default false. */
  round?: boolean
  /** Do people, creatures, cars, shots and thrown things go through? false: one only looks through it, as through a window to elsewhere. Default true. */
  walk?: boolean
  /** What is seen of the opening itself: 'ring' a shining rim, 'frame' a door frame, 'none' nothing. Default 'ring'. */
  look?: 'ring' | 'frame' | 'none'
  /** Colour of the rim, or one for each end. Default ['#3aa0ff', '#ff8a2a']. */
  color?: Tint | [Tint, Tint]
  /** Sound when somebody goes through; false is none. Default 'whoosh_1' if the game has it. */
  sfx?: string | false
  /** How fine what lies behind it is drawn: pixels for each pixel of the display. Default 1. */
  fine?: number
}
declare module '../game' {
  interface Game {
    /**
     * Two openings that lead into each other: const [a, b] = g.portal({ at: [0, 5], yaw: Math.PI }, { at: [40, -3] }). One sees, walks, drives, shoots and throws through, light and sound come through, and one in the floor keeps the speed of a fall.
     * An end may be left out and put somewhere later, onto what a ray has hit as well: a.put(g.ray(eye, dir)). See: ./geco docs views
     */
    portal(a?: PortalPlace | Place | null, b?: PortalPlace | Place | null, o?: PortalOptions): [Portal, Portal]
  }
}
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), UP = new Vector3(0, 1, 0), _day = new Color()

/** One end of a portal. Made by g.portal(). */
export class Portal extends Shows {
  /** Where one comes out. */ other!: Portal; /** @internal */ readonly gate: Gate; private set = false; private way?: { remove(): void }
  constructor(g: Game, pane: Pane, /** @internal */ readonly body: Entity, /** Metres wide and high. */ readonly size: [number, number], round: boolean, /** @internal */ readonly o: PortalOptions) { super(g, pane, body, true); this.gate = new Gate(size[0], size[1], round) }
  /** Is it somewhere, and does it lead somewhere? Set false to shut it: then it is a wall of its colour. */
  get open() { return this.gate.open } set open(v: boolean) { this.want = v; this.other.want = v; this.settle(); this.other.settle() } private want = true
  /** @internal */ get placed() { return this.set && this.alive }
  /** The middle of the opening. */ get pos() { return this.body.pos }
  /** Puts it somewhere: a place, a place with yaw and pitch, or what a ray has hit, where it hangs flat on that. up: which way is up on a floor, such as hero.forward. Where a wall is too small for it nothing happens and the answer is false. */
  put(to: PortalPlace | Place | RayHit | undefined, up?: Vector3): boolean {
    const { g, body, size: [, h] } = this; if (!to) return false; const hit = (to as RayHit).normal ? to as RayHit : undefined, p = hit || !(to as PortalPlace).at ? undefined : to as PortalPlace
    if (hit) {
      if (hit.normal.lengthSq() < 0.5) return false // the ray began in the middle of something
      const n = _a.copy(hit.normal).normalize(), u = _b.copy(up && Math.abs(n.y) > 0.7 ? up : UP).addScaledVector(n, -_b.copy(up && Math.abs(n.y) > 0.7 ? up : UP).dot(n)); if (u.lengthSq() < 1e-4) u.set(0, 0, 1).addScaledVector(n, -n.z); u.normalize()
      const x = new Vector3().crossVectors(u, n), at = this.fit(hit.point.clone(), x, u.clone(), n.clone()); if (!at) return false; body.pos.copy(at).addScaledVector(n, 0.015); body.quat.setFromRotationMatrix(_m.makeBasis(x, u, n))
    } else {
      const at = toVec(p ? p.at : to as Place, new Vector3(), (x, z) => g.groundAt(x, z) + (Math.abs(p?.pitch ?? 0) > 0.8 ? 0.02 : h / 2), 'g.portal → at'), half = (p?.yaw ?? 0) / 2, lean = (p?.pitch ?? 0) / 2; body.pos.copy(at); body.quat.set(0, Math.sin(half), 0, Math.cos(half)).multiply(_q.set(Math.sin(lean), 0, 0, Math.cos(lean)))
    } body._snap(); this.set = true; this.settle(); this.other?.settle(); return true
  }
  /** Is there room on the wall? It gives way to a corner or an edge by up to half its size. */
  private fit(at: Vector3, x: Vector3, y: Vector3, n: Vector3): Vector3 | undefined {
    const { physics: P } = this.g, [w, h] = this.size, but = [this.body, this.other.body], wall = (a: number, b: number) => { const p = at.clone().addScaledVector(x, a * w / 2).addScaledVector(y, b * h / 2).addScaledVector(n, 0.12), q = P.ray(p, n.clone().negate(), { max: 0.22, ignore: but }); return !!q && Math.abs(q.dist - 0.12) < 0.05 && q.normal.dot(n) > 0.99 && P.clear(at.clone().addScaledVector(n, 0.12), p, but) }
    for (let i = 0; i < 40; i++) { const l = wall(-1, 0) && wall(-1, -0.9) && wall(-1, 0.9), r = wall(1, 0) && wall(1, -0.9) && wall(1, 0.9), u = wall(0, 1) && wall(0.9, 1) && wall(-0.9, 1), d = wall(0, -1) && wall(0.9, -1) && wall(-0.9, -1); if (l && r && u && d) return at; if (!l && !r || !u && !d) return; if (l !== r) at.addScaledVector(x, l ? -0.06 : 0.06); if (u !== d) at.addScaledVector(y, d ? 0.06 : -0.06) }
  }
  /** @internal Tells everybody where it is, and whether it leads anywhere. */
  settle() {
    const { gate, other, pane, body, g } = this; gate.put(body.pos, body.quat); const on = this.set && !!other?.set && this.want && this.alive && other.alive; gate.open = on; pane.exit = on ? other.pane : undefined; body._ob.visible = this.set; pierce(g); gatesOf(g)?.moved(gate); this.way?.remove(); this.way = undefined
    if (on && gate.walk) this.way = this.path()
  }
  /** Walkers know the way: up to the one end, and on from before the other. One in the floor is a way down that nobody takes by chance: they go round it, unless they want to where it leads. */
  private path() {
    const { g, gate: x, other: { gate: o, way } } = this, { nav, physics: P } = g, foot = (x: Gate) => { const p = x.at.clone().addScaledVector(x.front, 0.75); p.y -= x.half[1] - 0.05; const y = g.groundAt(p.x, p.z); return p.y - y < 0.6 && p.y > y - 0.4 ? p.setY(y) : undefined }
    const both = !x.flat && !o.flat; if (!nav || both && way) return; const a = x.flat ? x.front.y > 0 ? x.at : undefined : foot(x), below = o.flat && o.front.y < 0 ? P.ground(o.at.x, o.at.z, o.at.y - 0.3) : undefined, b = o.flat ? below && o.at.clone().setY(below.y) : foot(o); if (!a || !b) return
    const link = nav.link(a, b, { both, cost: 0.6, use: (e, to) => pulled.get(g)!.set(e, { gate: to.distanceToSquared(b) < 0.1 ? x : o, t: 0 }) }), dear = x.flat ? nav.zone(x.at, Math.max(...x.half), { cost: 12 }) : undefined; return { remove() { link.remove(); dear?.remove() } }
  }
  /** @internal */ follow() { const { gate, body } = this; if (!gate.at.equals(body.pos) || !gate.quat.equals(body.quat)) { gate.put(body.pos, body.quat); gatesOf(this.g)?.moved(gate); pierce(this.g) } }
  /** Takes both ends away. */
  override remove() { if (!this.alive) return; const { other, g } = this; super.remove(); this.way?.remove(); const l = gatesOf(g)?.all, i = l?.indexOf(this.gate) ?? -1; if (i >= 0) l!.splice(i, 1); const all = portals.get(g), k = all?.indexOf(this) ?? -1; if (k >= 0) all!.splice(k, 1); pierce(g); if (other.alive) other.remove() }
}
/** The walls of levels have panels and mouldings that nobody walks into: where there is an opening they make way. */
function pierce(g: Game) {
  const H = LV.holes.value, l = (portals.get(g) ?? []).filter((p) => p.placed).slice(0, 4); l.forEach(({ gate: x, o }, i) => {
    const rim = { ring: 0.045, frame: 0.12, none: 0 }[o.look ?? 'ring'], foot = _a.copy(x.at).addScaledVector(x.front, 0.3), low = x.flat || foot.y - x.half[1] - (g.physics.ground(foot.x, foot.z, foot.y)?.y ?? -99) > rim + 0.05 ? rim : 0 /* the floor stays */, mid = _b.copy(x.at).addScaledVector(x.up, (rim - low) / 2)
    H[i * 3].set(mid.x, mid.y, mid.z, x.half[0] + rim); H[i * 3 + 1].set(x.right.x, x.right.y, x.right.z, x.half[1] + (rim + low) / 2); H[i * 3 + 2].set(x.front.x, x.front.y, x.front.z, x.round ? 2 : 1)
  }); for (let i = l.length; i < 4; i++) H[i * 3 + 2].w = 0
}
const portals = new WeakMap<Game, Portal[]>(), pulled = new WeakMap<Game, Map<Entity, { gate: Gate; t: number }>>(), shows = new WeakMap<Game, Straddle>(), gatesOf = (g: Game) => g.physics.gates

/** A rim round the opening, in the colour of its end. */
function rim(g: Game, w: number, h: number, round: boolean, look: 'ring' | 'frame', tint: Tint): Object3D {
  const G = new Group(), add = (x: BufferGeometry, m: Material) => { const q = new Mesh(x, m); q.userData.noCollide = true; q.castShadow = look === 'frame'; q.receiveShadow = true; G.add(q) }, t = look === 'ring' ? 0.05 : 0.14, d = look === 'ring' ? 0.05 : 0.2, m = look === 'ring' ? g.mat({ color: tint, glow: tint, power: 3.2, rough: 0.5 }) : g.mat({ color: '#5a5348', rough: 0.85 })
  if (round) add(new TorusGeometry(0.5, t / 2 / Math.max(w, h), 10, 72).scale(w + t, h + t, Math.max(w, h)), m); else for (const s of [-1, 1]) { add(new BoxGeometry(t, h + t * 2, d).translate(s * (w + t) / 2, 0, 0), m); add(new BoxGeometry(w, t, d).translate(0, s * (h + t) / 2, 0), m) } return G
}

/** Somebody seen a second time, where he comes out: the same shapes in the same clothes, moved by the same bones, drawn elsewhere. */
class Twin {
  readonly root = new Group(); private readonly pairs: [from: Mesh, to: Mesh][] = []; seen = 0; /** What it is copied from: the thing itself, or, of one that is drawn together with others of its kind, one made for this. */ private readonly own: Object3D
  constructor(readonly e: Entity) {
    this.own = (e as { _alone?(): Object3D | undefined })._alone?.() ?? e._ob; if (this.own !== e._ob) this.own.matrixAutoUpdate = false; this.root.name = 'twin'; this.own.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh || m.name === 'pane' || (m as { isBatchedMesh?: boolean }).isBatchedMesh || (m as { isInstancedMesh?: boolean }).isInstancedMesh) return; const s = m as SkinnedMesh; let q: Mesh
      if (s.isSkinnedMesh) { const k = new SkinnedMesh(m.geometry, m.material); k.bindMode = 'detached'; k.bind(s.skeleton, s.bindMatrix); k.bindMatrixInverse.identity(); q = k } else q = new Mesh(m.geometry, m.material)
      q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.castShadow = m.castShadow; q.receiveShadow = m.receiveShadow; q.layers.mask = m.layers.mask; q.renderOrder = m.renderOrder; q.userData.noCollide = true; this.root.add(q); this.pairs.push([m, q])
    })
  }
  /** Where he comes out now. */
  follow(way: Matrix4) { const { own: top, e: { _ob: ob } } = this; if (top !== ob) { ob.updateWorldMatrix(true, false); top.matrix.copy(ob.matrixWorld); top.matrixWorldNeedsUpdate = true } for (const [m, q] of this.pairs) { let on = true; for (let o: Object3D | null = m; o; o = o === top ? null : o.parent) on &&= o.visible; q.visible = on; (q as { paint?: unknown }).paint = (m as { paint?: unknown }).paint; m.updateWorldMatrix(true, false); if ((m as SkinnedMesh).isSkinnedMesh) q.matrixWorld.copy(way); else q.matrixWorld.multiplyMatrices(way, m.matrixWorld) } }
}
/** What is known of a camera: where it was in the last picture, the opening through which it looks at its hero, and how far it keeps from its place for that. */
interface Looker { p: Vector3; gate?: Gate; off: Vector3; seen: boolean }
/** Everything that is seen of portals beside their pictures: who stands in one, whose light falls through, where the camera is. */
class Straddle {
  readonly twins = new Map<Entity, Twin>(); private readonly herd: Twins; private turn = 0; private readonly beams = new Map<string, Lamp>(); private readonly eyes = new WeakMap<CameraRig, Looker>()
  constructor(readonly g: Game, readonly all: Portal[]) { const { mesh } = g.herd; this.herd = new Twins(mesh as never, 6, mesh.material as Material, 'through'); this.herd.castShadow = this.herd.receiveShadow = true; g.scene.add(this.herd) }
  /** The way of whoever goes into an opening, as a matrix. */ private through(p: Portal, to = _m) { return p.pane.way(to) }
  frame() {
    const { g, all, twins, herd } = this; this.turn++; herd.share(); herd.begin()
    for (const p of all) if (p.gate.open && p.gate.walk) for (const e of g.entities as (Entity & { mover?: unknown; height?: number; radius?: number; _row?: number })[]) {
      if (e.parent || !e._ob.visible || e.body?.kind === 'static' || e === p.body || e.tags.has('shot')) continue; const { gate: x } = p, up = e.mover ? (e.height ?? 1.8) / 2 : 0, c = _a.copy(e._ob.position); c.y += up; const d = x.before(c), big = e.mover ? x.flat ? up : (e.radius ?? 0.4) + 0.35 : gatesOf(g)!.size(e)
      if (Math.abs(d) > big || !x.holds(c, 0.1)) continue; const way = this.through(p), row = e._row
      if (row !== undefined && row >= 0) { if (g.herd.mesh.getVisibleAt(row)) { g.herd.mesh.getMatrixAt(row, _n); herd.copy1(row, g.herd.mesh.getGeometryIdAt(row), _n.premultiply(way)) } continue }
      let t = twins.get(e); if (!t) { twins.set(e, t = new Twin(e)); g.scene.add(t.root) } t.seen = this.turn; t.follow(way)
    }
    herd.end(); for (const [e, t] of twins) if (t.seen !== this.turn) { t.root.removeFromParent(); twins.delete(e) }
  }
  /** Nobody meets his own twin right before his eyes. */
  viewed(rig: CameraRig | undefined) { for (const [e, t] of this.twins) t.root.visible = !(rig?.mode === 'first' && rig.target === e) }
  /** Whom a camera follows has gone through an opening. */ passed(rig: CameraRig, x: Gate) { const s = this.eyes.get(rig); if (s) x.way(s.off) }
  /**
   * If there is an opening between a camera and whom it follows, it looks through that: it stands before the one end while he is behind the other. As long as it does, it keeps low enough to see him through the hole,
   * and goes back to its place when it has come through itself: so there is no cut.
   */
  bend(rig: CameraRig, dt: number) {
    const { g, all } = this, T = rig.target, { three: c } = rig, G = gatesOf(g); if (!G || rig.inShot) return; const p = c.position.clone(), q = c.quaternion.clone(); let bent = false; const image = rig.image.identity(), over = (x: Gate) => { x.place(p); x.turn(q); bent = true; image.premultiply(this.through(all.find((o) => o.gate === x)!)) }
    let s = this.eyes.get(rig); if (!s) this.eyes.set(rig, s = { p: p.clone(), off: new Vector3(), seen: false })
    if (T instanceof Entity && rig.mode !== 'free') {
      const h = _a.copy(T.drawnAt); h.y += ((T as { height?: number }).height ?? 1) * 0.55; const inside = all.find((o) => o.gate.open && o.gate.walk && o.gate.before(h) < 0 && o.gate.before(h) > -1.2 && o.gate.holds(h, 0.1))?.gate // he is drawn a little behind the opening through which he comes
      const { off } = s, aside = () => { const was = _b.subVectors(p, h).normalize().clone(); p.add(off); q.premultiply(_q.setFromUnitVectors(was, _b.subVectors(p, h).normalize())); bent = true }, first = G.cross(h, _b.subVectors(p, h).normalize(), p.distanceTo(h))?.gate
      if (first?.walk) { s.gate = first; off.multiplyScalar(Math.exp(-8 * dt)); if (off.lengthSq() > 1e-5) aside() } else {
        const x = s.gate, at = x?.open && rig.mode !== 'first' ? G.inside(x, h, p, _c) : undefined; if (at) { const a = x!.before(h); off.copy(at).sub(h).multiplyScalar((a - x!.before(p)) / a).add(h).sub(p); aside() } else { s.gate = undefined; off.multiplyScalar(Math.exp(-5 * dt)); if (off.lengthSq() > 1e-5) aside() }
      } if (s.gate) G.held.set(T, s.gate); else G.held.delete(T)
      if (inside) { inside.place(h); over(inside) } for (let i = 0; i < 4; i++) { const d = _b.subVectors(p, h), l = d.length(); if (l < 1e-4) break; const k = G.cross(h, d.divideScalar(l), l); if (!k || !k.gate.walk) break; const { gate, d: far } = k; h.addScaledVector(d, far + 1e-4); gate.place(h); over(gate) }
    }
    let near = rig.mode === 'first' ? 0.05 : 0.1; for (const { gate: x, pane } of all) if (pane.exit) { const d = x.before(p); if (d >= 0 && d < 0.4 && x.holds(p, 0.4)) near = Math.min(near, Math.max(0.004, d * 0.35)) } // so near nothing of the pane may be cut off
    if (s.seen && s.p.distanceToSquared(p) > 0.6) for (const o of all) if (o.gate.place(_b.copy(s.p)).distanceToSquared(p) < 0.6) { g.render.pipeline.carried(c, this.through(o)); break } s.p.copy(p); s.seen = true
    if (bent || near < c.near - 1e-6) rig.bend(p, q, Math.min(near, c.near))
  }
  private readonly days = new WeakMap<Gate, number>()
  /** The daylight before one end, 0 to 1, where that stands in the open and the other one in a room: it falls in as through a window. Looked at now and then. */
  private day(from: Gate, to: Gate): number {
    let v = this.days.get(from); if (v !== undefined && this.turn % 20) return v; const rooms = ((this.g as any)._levels?.() ?? []) as { inside(p: Vector3): boolean }[], at = (x: Gate) => x.at.clone().addScaledVector(x.front, 0.8), a = at(from), b = at(to)
    v = rooms.some((l) => l.inside(b)) && !rooms.some((l) => l.inside(a)) ? this.g.lit(a) : 0; this.days.set(from, v); return v
  }
  /** Lamps near one end shine out of the other: each has an image behind it, whose light comes only through the opening. Of a torch it is the spot that its beam makes there. */
  shine() {
    const { g, all, beams } = this, seen = new Set<string>(); let n = 0; const most = { low: 0, medium: 4, high: 8, ultra: 8 }[g.render.quality.name as 'low'] ?? 4
    for (const p of all) {
      const { gate: x } = p; if (!x.open) continue; const from = x.other, near: Shining[] = [], add = (of: object, at: Vector3, color: Shining['color'], power: number, range: number, spot?: Shining['spot']) => { if (power > 0.02 && from.before(at) > 0.05 && at.distanceTo(from.at) < range * 0.9) near.push({ of, at, color, power, range, spot }) }
      for (const l of g.render.lamps) if (l.enabled && !l.hole && !l.pane) if (l.cone <= 0) add(l, l.on ? l._w : l.pos, l.color, l.power, l.range); else {
        const d = from.before(l._w), into = -l._d.dot(from.front); if (d < 0.05 || into < 0.1) continue; const t = d / into, at = _a.copy(l._w).addScaledVector(l._d, t), wide = Math.min(t * Math.tan(Math.min(1.2, l.cone / 2)), from.half[0], from.half[1]), a = from.across(at), b = from.above(at), u = clamp(a, wide - from.half[0], from.half[0] - wide), v = clamp(b, wide - from.half[1], from.half[1] - wide); if (Math.hypot(a - u, b - v) < wide) add(l, l._w, l.color, l.power * 4.3, l.range, [u, v, wide])
      }
      const day = this.day(from, x); if (day > 0.05) near.push({ of: p, at: from.at.clone().addScaledVector(from.front, 1.6).addScaledVector(from.up, 0.8), color: _day.copy(g.render.sun.color).lerp(g.render.hemi.color, 0.5), power: day * 6, range: 12 })
      for (const L of ((g as any)._levels?.() ?? []) as { lamps: { on: boolean; power: number; pos: Vector3; range: number; color: Shining['color']; live?: number }[] }[]) for (const l of L.lamps) if (l.on && l.pos.distanceToSquared(from.at) < 81) add(l, l.pos, l.color, l.power * (l.live ?? 1), l.range)
      const worth = (s: Shining) => (s.spot ? 9 : 1) * s.power / (1 + s.at.distanceToSquared(from.at)); near.sort((a, b) => worth(b) - worth(a))
      for (const { of, at, color, power, range, spot } of near.slice(0, 3)) {
        if (n >= most) break; n++; const key = `${all.indexOf(p)}/${idOf(of)}`; seen.add(key); let l = beams.get(key); if (!l) { l = g.light({ pos: [0, 0, 0], power: 0, range: 1 }); l._looks = true; beams.set(key, l) } from.place(l.pos.copy(at)); l.color.setRGB(color.r, color.g, color.b); l.power = power; l.range = range * 1.15; l.enabled = true; l.dir.copy(x.front)
        const mid = x.at.clone(), [w, h] = spot ? [spot[2], spot[2]] : x.half; if (spot) mid.addScaledVector(x.right, -spot[0]).addScaledVector(x.up, spot[1]); l.hole = { at: mid, right: x.right.clone().multiplyScalar(w), high: h, round: !!spot || x.round, deep: Math.max(0.05, -x.before(l.pos)) }
      }
    }
    for (const [k, l] of beams) if (!seen.has(k)) { l.remove(); beams.delete(k) }
  }
}
/** A lamp before one end; spot: the round one that a torch makes in the opening, its middle to the right and up, and how wide it is. */
interface Shining { of: object; at: Vector3; color: { r: number; g: number; b: number }; power: number; range: number; spot?: [number, number, number] }
const ids = new WeakMap<object, number>(); let last = 0; const idOf = (o: object) => { let i = ids.get(o); if (!i) ids.set(o, i = ++last); return i }

export const portalPlugin: Plugin = {
  name: 'portals', order: 92, // when everybody has moved
  install(g) {
    g.portal = (a, b, o = {}) => {
      check(o, 'PortalOptions', 'g.portal'); for (const x of [a, b]) if (x && !Array.isArray(x) && 'at' in x) check(x, 'PortalPlace', 'g.portal'); const [w, h] = o.size ?? [1.4, 2.3], look = o.look ?? 'ring', tints = (Array.isArray(o.color) ? o.color : [o.color ?? '#3aa0ff', o.color ?? '#ff8a2a']) as [Tint, Tint]; if (!(w > 0.3 && h > 0.3)) fail(`g.portal(): an opening of ${w} by ${h} metres is too small.`, 'size is [width, height] in metres: people want [1.4, 2.3], cars [4, 3].')
      const G = g.physics.gates ??= new Gates(g), make = (tint: Tint) => { const pane = paneAt(g, 'door', w, h, !!o.round, { tint: toColor(tint).clone() }), body = new Group(); body.add(pane.mesh); if (look !== 'none') body.add(pane.rim = rim(g, w, h, !!o.round, look, tint)); pane.fine = o.fine ?? 1; const e = g.add(body, { pos: [0, -500, 0], tag: 'portal', body: 'none' }), p = new Portal(g, pane, e, [w, h], !!o.round, o); p.gate.walk = o.walk !== false; p.gate.open = false; G.all.push(p.gate); return p }
      const A = make(tints[0]), B = make(tints[1]); A.other = B; B.other = A; A.gate.other = B.gate; B.gate.other = A.gate; let l = portals.get(g); if (!l) { portals.set(g, l = []); pulled.set(g, new Map()); shows.set(g, new Straddle(g, l)); g.render.bend = (rig, dt) => shows.get(g)?.bend(rig, dt) } l.push(A, B); A.settle(); B.settle(); if (a) A.put(a); if (b) B.put(b); return [A, B]
    }
  },
  sceneStart(g) { g.on('view', (_rig: unknown, eye: Eye) => shows.get(g)?.viewed(eye.root?.rig)) },
  tick(g) {
    const l = portals.get(g); if (!l?.length) return; for (const p of l) p.follow()
    // Whoever has come to one on his way is led in: his path goes on behind it.
    for (const [e, k] of pulled.get(g)!) { if (!e.alive || ++k.t > 90 || !k.gate.open) { pulled.get(g)!.delete(e); continue } const v = Math.max(2.4, Math.min(5, (e as { speed?: number }).speed ?? 3)), x = k.gate; if (x.flat) { e.vel.x = clamp((x.at.x - e.pos.x) * 8, -v, v); e.vel.z = clamp((x.at.z - e.pos.z) * 8, -v, v); continue } const side = Math.max(-1, Math.min(1, x.across(e.pos) * 3)); e.vel.x = -x.front.x * v - x.right.x * side; e.vel.z = -x.front.z * v - x.right.z * side }
  },
  postTick(g) {
    const l = portals.get(g), G = g.physics.gates; if (!l?.length || !G) return
    for (const [e, x, turn] of G.pass()) {
      const p = l.find((q) => q.gate === x)!; (e as { player?: Player }).player?.input._turned(turn); (e as { _through?(x: Gate, turn: number): void })._through?.(x, turn); pulled.get(g)!.delete(e); for (const rig of g.render?.rigs ?? []) if (rig.target === e && !rig.inShot) { rig.through(x); shows.get(g)!.passed(rig, x) } e.emit('portal', p); const s = p.o.sfx ?? (g.assets.has('sfx', 'whoosh_1') ? 'whoosh_1' : false); if (s && e.vel.lengthSq() > 0.2) guard('g.portal sfx', () => g.sfx?.(s, { at: p.other, volume: 0.35, pitch: 0.8 }))
    }
  },
  frame(g) { if (portals.get(g)?.length) shows.get(g)!.frame() },
  sceneEnd(g) { portals.delete(g); pierce(g); pulled.delete(g); shows.delete(g); if (g.render) g.render.bend = undefined },
}
/** The lamps' images want to be there before the renderer reads all lamps. */
export const portalLightPlugin: Plugin = { name: 'light through portals', order: 45, frame(g) { if (portals.get(g)?.length) shows.get(g)!.shine() } }
