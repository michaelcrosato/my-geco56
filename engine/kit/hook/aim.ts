// What a hook would catch: the best thing near where somebody looks or runs, with a clear line to it, and the floor on which they come down there. It runs in steps and
// asks only what travels with the input, so it is the same on every machine.
import { Box3, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import type { Nimble } from '../../char/skills'
import { angleTo, clamp, yawOf } from '../../core/math'
import { floorAt } from '../ability/aim'

/** Something a hook can catch. post: it holds fast there, and whoever threw it goes. */
export interface Prey { e: Entity; post: boolean }
/** Nearer than this there is nothing to throw at. */
const NEAR = 1.5
const _to = new Vector3(), _v = new Vector3(), _w = new Vector3()
/** The box round a thing as it was made, seen from where it stands. What is drawn in one batch with others has no picture of its own: there the batch knows its shape. */
export function boxOf(e: Entity): Box3 {
  const made = (e as unknown as { slot?: { stand: { copies: { box: Box3 } } | null } | null }).slot?.stand?.copies.box, box = new Box3(); if (made) { box.copy(made); box.min.multiply(e.scale); box.max.multiply(e.scale); return box }
  const own = e._alone(); if (own) { box.setFromObject(own); box.min.multiply(e.scale); box.max.multiply(e.scale); return box }
  if (e._true((ob) => box.setFromObject(ob)).isEmpty()) return box; const back = e.quat.clone().invert(), mid = box.getCenter(new Vector3()).sub(e.parent ? e.place : e.pos).applyQuaternion(back), half = box.getSize(new Vector3()).multiplyScalar(0.5); return box.set(mid.clone().sub(half), mid.add(half))
}
/** Where it takes hold of a thing, seen from the thing; measured once. */
const grips = new WeakMap<Entity, Vector3>()
/** Where a hook takes hold: where data.hook says, at the chest of somebody, near the top of what stands, in the middle of what is small. */
export function gripOf(e: Entity, out: Vector3): Vector3 {
  const at = e.parent ? e.place : e.pos, own = e.data.hook as [number, number, number] | undefined
  if (!own && (e.actor || (e as { height?: number }).height)) return out.copy(at).setY(at.y + ((e as { height?: number }).height ?? 1) * 0.62)
  let g = grips.get(e); if (own) g = _v.fromArray(own)
  if (!g) { const box = boxOf(e), high = box.max.y - box.min.y; g = new Vector3(); if (!box.isEmpty()) { box.getCenter(g); if (high > 1.2) g.y = box.max.y - Math.min(0.2, high * 0.1) } grips.set(e, g) }
  return out.copy(e.local(g.x, g.y, g.z))
}
/** Half as wide as a thing is, as far as somebody has to keep beside it. */
export const wideOf = (e: Entity): number => (e as { radius?: number }).radius ?? (e as { half?: Vector3 }).half?.x ?? e.data.radius ?? 0.2

/** Where whoever has a hook wants it to go: a direction, whether they look there with their own eyes, and the way they run. */
export interface Aim { yaw: number; /** Up is above 0. */ lift: number; /** How much height counts: all of it for whoever looks along the line itself. */ steep: number; /** Radians to the side at most. */ wide: number; run?: number; /** In side views it is a direction in the picture: across, and up. */ flat?: [number, number] }
export function aimOf(e: Nimble): Aim {
  const i = e.player?.input, w = e.wish, runs = w.lengthSq() > 0.06 ? yawOf(w.x, w.z) : undefined, plane = e.skills.plane
  if (plane) { const s = Math.sin(e.yaw), k = plane === 'x' ? Math.abs(w.x) > 0.2 ? Math.sign(w.x) : Math.sign(s) || 1 : Math.abs(w.z) > 0.2 ? Math.sign(w.z) : Math.sign(Math.cos(e.yaw)) || 1, up = i ? clamp(i.move.y, -1, 1) : 0; return { yaw: plane === 'x' ? k * Math.PI / 2 : k > 0 ? 0 : Math.PI, lift: 0, steep: 0, wide: 1.2, flat: runs === undefined && up > 0.4 ? [0, 1] : [k, up > 0.4 ? 1.2 : up < -0.4 ? -0.8 : 0.55] } }
  if (i?.view === 'first') return { yaw: i.yaw, lift: -i.pitch, steep: 1, wide: 0.62 }
  if (i?.view === 'third') return { yaw: i.yaw, lift: -i.pitch, steep: 0.22, wide: 0.95, run: runs }
  return { yaw: runs ?? e.yaw, lift: 0, steep: 0, wide: 1.15 }
}
/** How far beside where somebody aims a place lies, and how far away: the less the better. Infinity: not that one. */
export function rate(a: Aim, from: Vector3, at: Vector3, reach: number): number {
  _to.subVectors(at, from); const d = _to.length(), flat = Math.hypot(_to.x, _to.z); if (d > reach || d < NEAR) return Infinity
  if (a.flat) { const [x, y] = a.flat, l = Math.hypot(x, y), side = _to.x * Math.sin(a.yaw) + _to.z * Math.cos(a.yaw), off = Math.acos(clamp((side * Math.abs(x) + _to.y * y) / (l * d), -1, 1)); return off > a.wide ? Infinity : off + 0.3 * d / reach }
  // What hangs overhead lies on no side.
  const k = flat / d, yaw = yawOf(_to.x, _to.z), off = flat < 0.4 ? 0 : Math.abs(angleTo(a.yaw, yaw)) * k, up = Math.abs(Math.atan2(_to.y, flat) - a.lift) * a.steep; if (off > a.wide || a.steep === 1 && Math.hypot(off, up) > a.wide) return Infinity
  return off + up + 0.3 * d / reach + (a.run === undefined || flat < 0.4 ? 0 : 0.35 * k * Math.abs(angleTo(a.run, yaw)))
}

/**
 * Floor to come down on at a thing: on top of it, where that is broad enough, else beside it; the highest of all, for that is what one goes there for. Where all are alike, a little past it on the side
 * one comes by, so that whoever runs goes on running. Undefined: nothing but air.
 */
export function floorBy(g: Game, e: Nimble, post: Entity, grip: Vector3, out: Vector3, from: Vector3 = e.pos): Vector3 | undefined {
  const x = grip.x - from.x, z = grip.z - from.z, l = Math.hypot(x, z), fx = l > 0.3 ? x / l : Math.sin(e.yaw), fz = l > 0.3 ? z / l : Math.cos(e.yaw), at = post.parent ? post.place : post.pos, low = Math.max(2.4, grip.y - at.y + 0.5), top = grip.y + 2.3, wide = wideOf(post) + e.radius + 0.25
  const floor = (X: number, Z: number, but?: Entity) => { const y = floorAt(g, X, Z, top, but); return y !== undefined && y > grip.y - low && y < grip.y + 1.3 && !drowned(g, X, y, Z, e.height) ? y : undefined }, steady = (X: number, Z: number, y: number, but?: Entity, r = e.radius * 0.8) => { for (const [a, b] of RING) { const q = floorAt(g, X + a * r, Z + b * r, y + 0.8, but); if (q === undefined || Math.abs(q - y) > 0.5) return false } return true }
  const room = (X: number, y: number, Z: number) => g.physics.clear(_v.set(X, y + 0.4, Z), _w.set(X, y + e.height, Z), [e, post]), plane = e.skills.plane, y0 = floor(grip.x, grip.z); if (y0 !== undefined && y0 > grip.y - 0.7 && steady(grip.x, grip.z, y0, undefined, e.radius + 0.25) && room(grip.x, y0, grip.z)) return out.set(grip.x, y0, grip.z)
  const w = e.wish, turn = w.x * fz - w.z * fx > 0.05 ? 1 : w.x * fz - w.z * fx < -0.05 ? -1 : 0; let best = -Infinity, found: Vector3 | undefined
  for (const [ahead, side, plus] of plane ? LINE : SIDES) for (const s of side ? turn ? [turn, -turn] : [1, -1] : [0]) {
    const X = grip.x + (fx * ahead + fz * side * s) * wide, Z = grip.z + (fz * ahead - fx * side * s) * wide, y = floor(X, Z, post); if (y === undefined) continue; const k = y + plus - (s === -turn && s ? 0.05 : 0); if (k <= best || !steady(X, Z, y, post) || !room(X, y, Z)) continue; best = k; found = out.set(X, y, Z)
  } return found
}
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
/** Places round a thing, in widths: ahead, to the side, and how much higher another floor has to be to be better. */
const SIDES = [[0.7, 1, 0.3], [1.5, 0.5, 0.2], [1.5, 0, 0.1], [0, 1, 0.1], [-0.8, 0.8, 0], [-1.3, 0, 0]] as const, LINE = [[1.3, 0, 0.2], [-1.3, 0, 0], [0.7, 0, 0.1]] as const
/** Does water stand there over their heads, or nearly? */
const drowned = (g: Game, x: number, y: number, z: number, tall: number) => { const w = (g as unknown as { water?: { height(x: number, z: number): number | undefined } }).water?.height?.(x, z); return w !== undefined && w - y > tall * 0.55 }
