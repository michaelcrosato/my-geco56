// Where something flat has room on a wall, a floor or a ceiling: portals and mirrors. Told is only roughly where, by a ray or by a place in a room; found is the nearest piece that is flat all over and has nothing right before it.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { RayHit } from '../physics/physics'
import { wallNear } from './devices'

/** A piece of a wall: its middle, its sides as whoever stands before it sees them, and the way it looks. */
export interface Spot { at: Vector3; right: Vector3; up: Vector3; front: Vector3 }
/** Why there is no room: the ray met nothing, the wall is too small or not flat, something stands before it, something else is there already. */
export type Lack = 'nothing' | 'small' | 'blocked' | 'taken'
export interface RoomOptions { /** Which way is up where it lies. */ up?: Vector3; /** Its foot comes to stand on the floor, unless that is more than a metre below. */ stands?: boolean; /** Is something else there? */ taken?: (s: Spot) => boolean; /** It is asked for the wall behind what was hit. */ behind?: boolean }
const UP = new Vector3(0, 1, 0), _p = new Vector3(), _d = new Vector3(), /** No thing has this tag: rays pass by all that can walk or roll away. */ NOBODY = '\u0000none'
/** Metres that it may slide along the wall, and that have to be free before it. */
const SLIDES = 1, FREE = 0.7

/** The piece of wall nearest to where a ray has met it that has room for something so wide and high. */
export function roomOn(g: Game, hit: RayHit | undefined, w: number, h: number, o: RoomOptions = {}): Spot | Lack {
  if (!hit || hit.normal.lengthSq() < 0.5 /* it began in the middle of something */) return 'nothing'
  const P = g.physics, front = hit.normal.clone().normalize(), flat = Math.abs(front.y) > 0.7, up = (flat && o.up ? o.up : UP).clone(); up.addScaledVector(front, -up.dot(front)); if (up.lengthSq() < 1e-4) up.set(0, 0, 1).addScaledVector(front, -front.z)
  up.normalize(); const right = new Vector3().crossVectors(up, front), at = hit.point.clone(), back = front.clone().negate(), over = P.ray(_p.copy(at).addScaledVector(front, 0.05), front, { max: FREE, tag: NOBODY }), deep = Math.max(0.15, Math.min(FREE, (over?.dist ?? FREE) - 0.05)), off = flat ? 0.12 : 0.05
  let stands = false; if (o.stands && !flat) {
    _p.copy(at).addScaledVector(front, 0.1); const top = P.ray(_p, UP, { max: h, tag: NOBODY }); if (top) at.y = Math.min(at.y, _p.y + top.dist - h / 2)
    const f = P.ground(at.x + front.x * 0.4, at.z + front.z * 0.4, at.y + 0.1)?.y; if (f !== undefined && at.y - h / 2 - f < 1) { at.y = f + h / 2; stands = true }
  }
  // The wall is felt at points as far apart as that, so its rims lie on some of them.
  const nx = Math.ceil(w / 0.12), ny = Math.ceil(h / 0.24), sx = w / nx, sy = h / ny, known = new Map<number, Lack | ''>()
  const feel = (i: number, j: number): Lack | '' => {
    const key = i * 4096 + j; let v = known.get(key); if (v !== undefined) return v; const y = j * sy - h / 2, foot = stands && j === 0 ? 0.12 : j === ny && stands ? -0.03 : 0 /* what lies on the floor is in nobody's way */
    const q = P.ray(_p.copy(at).addScaledVector(right, i * sx - w / 2).addScaledVector(up, y + foot).addScaledVector(front, deep), back, { max: deep + off + 0.05, tag: NOBODY }), d = q ? q.dist - deep : 9; v = d > off ? 'small' : d < -off ? 'blocked' : q!.normal.dot(front) < (flat ? 0.94 : 0.99) ? 'small' : ''; known.set(key, v); return v
  }
  const fits = (a: number, b: number): Lack | '' => { for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const v = feel(a + i, b + j); if (v) return v } return '' }, X = Math.floor(SLIDES / sx), Y = Math.floor(SLIDES / sy), ways: [number, number][] = []
  for (let a = -X; a <= X; a++) for (let b = stands ? 0 : -Y; b <= (stands ? 0 : Y); b++) if (Math.hypot(a * sx, b * sy) <= SLIDES + 1e-6) ways.push([a, b]); ways.sort((p, q) => Math.hypot(p[0] * sx, p[1] * sy) - Math.hypot(q[0] * sx, q[1] * sy) || p[0] - q[0] || p[1] - q[1])
  let why: Lack | undefined; for (const [a, b] of ways) { const v = fits(a, b); if (!v) { const s = { at: at.clone().addScaledVector(right, a * sx).addScaledVector(up, b * sy), right, up, front }; if (!o.taken?.(s)) return s } why ??= v || 'taken' }
  // It has met a cupboard: the wall behind that is meant.
  const e = hit.entity, wall = !flat && !o.behind && e ? P.ray(_p.copy(hit.point).addScaledVector(front, 0.05), back, { max: 1.5, ignore: e, tag: NOBODY }) : undefined, s = wall && roomOn(g, wall, w, h, { ...o, behind: true }); return s && typeof s !== 'string' ? s : why!
}
/** The nearest free piece of wall in the room of a place. What stands or hangs there goes, as it does for g.device. Without a level: the wall that is nearest all around. foot: metres from the floor to its lower rim. */
export function wallBy(g: Game, at: Vector3, w: number, h: number, foot: number, o: RoomOptions = {}): Spot | Lack {
  const n = wallNear(g, at, [w, h, 0], foot + h / 2), up = UP.clone(); if (n) { const front = new Vector3(Math.sin(n.rot), 0, Math.cos(n.rot)); return { at: n.pos.addScaledVector(front, -0.02), right: new Vector3().crossVectors(up, front), up, front } }
  const from = _p.copy(at).clone(); from.y += foot + h / 2; let best: RayHit | undefined; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, hit = g.physics.ray(from, _d.set(Math.sin(a), 0, Math.cos(a)), { max: 8, tag: NOBODY }); if (hit && Math.abs(hit.normal.y) < 0.2 && hit.dist < (best?.dist ?? 9)) best = hit } return roomOn(g, best, w, h, o)
}
/** Do two pieces of the same wall lie over each other, with less than so much between them? */
export function over(a: Spot, [w, h]: readonly [number, number], b: Spot, [w1, h1]: readonly [number, number], gap: number): boolean {
  if (a.front.dot(b.front) < 0.95 || Math.abs(_d.subVectors(b.at, a.at).dot(a.front)) > 0.3) return false; const d = _d.clone(), reach = (s: Spot, v: Vector3, w: number, h: number) => (Math.abs(s.right.dot(v)) * w + Math.abs(s.up.dot(v)) * h) / 2
  return [a.right, a.up, b.right, b.up].every((v) => Math.abs(d.dot(v)) < reach(a, v, w, h) + reach(b, v, w1, h1) + gap)
}
