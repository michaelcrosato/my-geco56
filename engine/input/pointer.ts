// Pointing: what a mouse, a finger or a controller's cursor did, where that is in the world, and what stands there.
import { Box3, Plane, Ray, Sphere, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { CameraRig } from '../render/camera'
import { clamp } from '../core/math'

type Happened = { what: 'down' | 'up' | 'tap' | 'alt'; x: number; y: number }
/** One player's pointer between two steps. x and y are 0..1 across that player's screen. */
export class Point {
  x = 0.5; y = 0.5
  /** There is something to point with now. */ active = false
  down = false
  /** Gathered since the last step: drags as a part of the screen, zoom in wheel notches (+ is closer), turn in radians. */ dragX = 0; dragY = 0; zoom = 0; turn = 0
  /** How far beside a thing still counts as on it, in pixels: fingers are thicker than mouse pointers. */ slack = 3
  private queue: Happened[] = []; private held = false
  press(x: number, y: number) { this.x = x; this.y = y; this.down = true; this.queue.push({ what: 'down', x, y }) }
  /** tap: it was short and did not move. */
  release(tap: boolean) { if (!this.down) return; this.down = false; this.queue.push({ what: tap ? 'tap' : 'up', x: this.x, y: this.y }) }
  /** The second kind of click: right mouse button, or a finger held still. */
  alt(x = this.x, y = this.y) { this.queue.push({ what: 'alt', x, y }) }
  /** A tap that is not part of holding or dragging. */
  tap(x: number, y: number) { this.queue.push({ what: 'down', x, y }, { what: 'tap', x, y }) }
  move(x: number, y: number) { if (this.down) { this.dragX += x - this.x; this.dragY += y - this.y } this.x = x; this.y = y }
  clear() { this.queue.length = 0; this.held = this.down = false; this.dragX = this.dragY = this.zoom = this.turn = 0 }
  /** Writes this step's part into a frame, and says where on the screen it is about. */
  write(v: DataView, at: { x: number; y: number; moved: boolean }) {
    const e = this.queue.shift(), was = this.held; let fl = 0, alt = 0
    if (e) { if (e.what === 'down') this.held = true; else if (e.what === 'alt') alt = 1; else { this.held = false; if (e.what === 'tap') fl |= 16 } }
    at.x = clamp(e ? e.x : this.x); at.y = clamp(e ? e.y : this.y); at.moved = !!e
    if (this.active || e) fl |= 1; if (this.held) fl |= 2; if (this.held && !was) fl |= 4; if (!this.held && was) fl |= 8
    // Small movements that do not fit into this step's byte are kept for the next one, so nothing is lost.
    const put = (at: number, value: number, unit: number) => { const n = Math.round(clamp(value * unit, -127, 127)); v.setInt8(at, n); return value - n / unit }
    v.setUint8(14, fl | (v.getUint8(14) & 0xe0)); v.setUint8(37, alt)
    this.zoom = put(15, this.zoom, 40); this.dragX = put(20, this.dragX, 500); this.dragY = put(21, this.dragY, 500); this.turn = put(36, this.turn, 100)
    v.setUint16(16, Math.round(at.x * 65535), true); v.setUint16(18, Math.round(at.y * 65535), true)
  }
}

const _ray = new Ray(), _p = new Vector3(), _c = new Vector3(), _plane = new Plane(new Vector3(0, 1, 0), 0), _box = new Box3(), _s = new Sphere(), _from = new Vector3()
const sizes = new WeakMap<Entity, { r: number; up: number }>(), _man = { r: 0, up: 0 }
/** Half the size of a thing at scale 1, and how far its middle is above its pos. Of people and creatures the height says enough, and it is asked each time, for they grow: to go through every corner of a person takes 4 ms. */
function sizeOf(e: Entity) {
  const tall = (e as any)._tall as number | undefined; if (tall) { _man.r = _man.up = tall / 2; return _man } let s = sizes.get(e)
  if (!s) {
    const own = e._alone(), { x, y } = e._ob.scale /* as it stands in the picture: the rules may be a step ahead */
    if (_box.setFromObject(own ?? e._ob).isEmpty()) s = { r: 0.5, up: 0 }; else { _box.getBoundingSphere(_s); s = own ? { r: Math.min(_s.radius, 30) * 0.8, up: _s.center.y } : { r: Math.min(_s.radius, 30) * 0.8 / (Math.max(x, y) || 1), up: (_s.center.y - e._ob.position.y) / (y || 1) } }
    sizes.set(e, s)
  }
  return s
}
/** The line from the camera through a point of its screen (0..1, y down). */
export function screenRay(rig: CameraRig, x: number, y: number) {
  const cam = rig.three; _ray.origin.setFromMatrixPosition(cam.matrixWorld)
  _ray.direction.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(cam).sub(_ray.origin).normalize(); return _ray
}
/** Where a point of the screen meets the level plane at height y0. */
export function onPlane(rig: CameraRig, x: number, y: number, y0: number, out: Vector3) { const r = screenRay(rig, x, y); _plane.constant = -y0; return r.intersectPlane(_plane, out) && out.distanceTo(r.origin) < 2000 ? out : undefined }

const can = new Set<Entity>()
/** What g.use() made usable, with a tag or without. Asked once for each look: there may be hundreds of things, and dozens to use. */
const usable = (g: Game) => { can.clear(); for (const u of ((g as any)._usable ?? []) as { e: Entity; done: boolean }[]) if (!u.done) can.add(u.e); return can }
const matters = (use: Set<Entity>, e: Entity) => e.alive && e._ob.visible && (e.maxHp > 0 || e.tags.size > 0 || e._has('click') || e._has('interact') || use.has(e))
/**
 * Finds what a point of the screen is on. ground is the first thing solid enough to stand on (with aim: the first thing of any kind);
 * over is the thing there. A near miss counts when it is within slack pixels, and things without a body are found by where they appear.
 */
export function look(g: Game, rig: CameraRig, x: number, y: number, o: { aim: boolean; slack: number; self?: Entity; high: number }, ground: Vector3): Entity | undefined {
  const ray = screenRay(rig, x, y), from = _from.copy(ray.origin), dir = ray.direction, ignore = o.self ? [o.self] : undefined
  // Behind a character, only what is in front of the character counts.
  if (o.aim && o.self) { const t = _p.copy(o.self.drawnAt).sub(from).dot(dir); if (t > 0) from.addScaledVector(dir, Math.max(0, t - 0.2)) }
  const any = g.physics.ray(from, dir, { max: 600, ignore }), solid = !any || o.aim || !any.entity || any.entity.body?.kind === 'static' ? any : g.physics.ray(from, dir, { max: 600, ignore, tag: '\u0000none' })
  if (solid) ground.copy(solid.point)
  else {
    const y0 = o.self?.pos.y ?? (rig.target instanceof Vector3 ? rig.target.y : 0), t = dir.y < -1e-3 ? (y0 - from.y) / dir.y : 1e9
    ground.copy(from).addScaledVector(dir, t > 0 && t < 400 ? t : 80)
  }
  const use = usable(g), direct = any?.entity && any.entity !== o.self && matters(use, any.entity) && sizeOf(any.entity).r < 12 ? any.entity : undefined
  let best = direct, depth = any?.dist ?? Infinity, near = o.slack, sure = false
  const perMetre = o.high / 2 / Math.tan(rig.three.fov * Math.PI / 360)
  for (const e of g.entities) {
    if (e.body && (direct || !near /* only the line itself counts, and that has met what has a body */) || e === o.self || (o.self && e.parent === o.self) || !matters(use, e)) continue
    const s = sizeOf(e), r = s.r * Math.max(e.scale.x, e.scale.y); if (r > 12) continue
    _c.copy(e.drawnAt); _c.y += s.up * e.scale.y; const along = _p.copy(_c).sub(from).dot(dir); if (along < 0.2 || along - r > depth + 0.3) continue
    const miss = Math.max(0, (_p.copy(from).addScaledVector(dir, along).distanceTo(_c) - r * 0.75) * perMetre / along)
    if (!e.body && !miss) { if (along - r < depth) { best = e; depth = along; sure = true } }
    else if (!direct && !sure && miss < near) { best = e; near = miss }
  }
  return best ?? any?.entity
}
