// Where a thing may stand that somebody is about to set down, and what is against it, in words. The same on every machine: it goes by where he
// looks and points, never by what a camera shows.
import { Vector3, type Box3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { clamp, toVec, wrapAngle, type Place } from '../../core/math'
import type { Player } from '../../input/input'
import { GROUPS } from '../../physics/physics'
import { shown, t } from '../../ui/lines'
import type { PlaceKindOptions, PlacedThing } from '../placing'
import { sparedAt } from './spare'

export type On = 'floor' | 'table' | 'wall' | 'water'
export interface Kind extends PlaceKindOptions { id: string; label: string; where: On[]; /** Width, height and depth, and its middle seen from its origin. */ size: Vector3; mid: Vector3; /** The rectangle in which its feet stand: a mast has a wide yard and one foot. */ feet: Box3; /** Where a lamp shines from. */ flame?: Vector3 }
/** Where a thing would stand (over a raft as in still water; lift: so much higher the waves have it just now), and what is against it: '' if nothing is. */
export interface Spot { pos: Vector3; yaw: number; lift?: number; on?: PlacedThing; why: string; /** It goes on where another of its kind ends. */ joined?: boolean }
export interface Site { readonly g: Game; readonly things: PlacedThing[]; readonly reach: number; readonly area?: { at: Place; r: number } | ((at: Vector3, kind: string) => boolean | string); kind(x: PlacedThing): Kind; count(kind: string): number; readonly rafts: { lift(x: number, z: number, more?: number): number | undefined; still(x: number, z: number): number } }

/** How far a thing may stick out over an edge, and ground may rise under it; half the width of a gap that it bridges. */ const HANGS = 0.35, RISES = 0.3, GAP = 0.12
/** Rays that look for a floor meet what stands still, and the decks of rafts, which bear this tag. */ export const AFLOAT = '$afloat'
const _v = new Vector3()
/** From the space of a thing to the world, above the ground. */
export const turned = (x: number, z: number, yaw: number): [number, number] => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c + z * s, z * c - x * s] }
/** The middle of its feet. */
export const middle = (k: Kind, pos: { x: number; z: number }, yaw: number): [number, number] => { const [x, z] = turned(k.mid.x, k.mid.z, yaw); return [pos.x + x, pos.z + z] }
/** Does it stand over this place? */
export function covers(k: Kind, x: PlacedThing, X: number, Z: number, more = 0): boolean {
  const [a, b] = turned(X - x.pos.x, Z - x.pos.z, -x.yaw); return Math.abs(a - k.mid.x) <= k.size.x / 2 + more && Math.abs(b - k.mid.z) <= k.size.z / 2 + more
}
/** Do two rectangles on the ground share more than so much? One of their four sides would part them. */
function meets(ax: number, az: number, a: number, aw: number, ad: number, bx: number, bz: number, b: number, bw: number, bd: number, by: number): boolean {
  const half = (t: number, r: number, w: number, d: number) => Math.abs(Math.cos(t - r)) * w + Math.abs(Math.sin(t - r)) * d
  return [a, a + Math.PI / 2, b, b + Math.PI / 2].every((t) => Math.abs((bx - ax) * Math.cos(t) - (bz - az) * Math.sin(t)) < half(t, a, aw, ad) + half(t, b, bw, bd) - by)
}

/** Do two things stand so near each other that no more than a gap lies between them? */
export function touches(k: Kind, x: PlacedThing, K: Kind, X: PlacedThing, gap: number) { const [a, b] = middle(k, x.pos, x.yaw), [c, d] = middle(K, X.pos, X.yaw); return meets(a, b, x.yaw, k.size.x / 2, k.size.z / 2, c, d, X.yaw, K.size.x / 2, K.size.z / 2, -gap) }

/** Where it goes: before him, as far as he looks down, or where he points. turn: steps it has been turned by hand. after: a fence goes on from this piece. */
export function whereTo(S: Site, k: Kind, p: Player, turn: number, after?: PlacedThing): Spot {
  const { g } = S, e = p.entity!, i = p.input, { view } = i, looks = view ? i.yaw : e.yaw, step = k.turn ?? (k.snap ? Math.PI / 2 : Math.PI / 4)
  const eye = (e as { eye?: number }).eye ?? 1.5; let yaw = (Math.round((looks + Math.PI) / step) + turn) * step, joined = false
  if (k.where.includes('wall')) {
    const W = onWall(S, k, e, looks, view ? i.pitch : 0, eye); if (W) return W
    if (k.where.length === 1) { const [x, z] = turned(0, 1.6, looks); return { pos: new Vector3(e.pos.x + x, e.pos.y + 1.3, e.pos.z + z), yaw, why: t`It belongs on a wall.` /* why something cannot be set down here */ } }
  }
  const pos = before(k, p, looks, eye, S.reach); if (k.snap) { pos.x = Math.round(pos.x / k.snap) * k.snap; pos.z = Math.round(pos.z / k.snap) * k.snap }
  if (k.joins) { const a = joins(S, k, pos, yaw, after); if (a !== undefined) { joined = true; yaw = a } } else if (!k.flat && !k.snap) yaw = leans(S, k, pos, yaw, e) ?? yaw
  const top = S.things.find((x) => S.kind(x).top && covers(S.kind(x), x, pos.x, pos.z, 0.05)); if (top && k.where.includes('table')) { onTop(S.kind(top), top, k, pos); const lift = S.rafts.lift(top.pos.x, top.pos.z); return { pos, yaw, on: top, lift, why: against(S, k, pos, yaw, e, top, false, lift) } }
  if (k.where.includes('water') && g.water.depth(pos.x, pos.z) > 0.1 && !S.things.some((x) => S.kind(x).flat && covers(S.kind(x), x, pos.x, pos.z))) { pos.y = S.rafts.still(pos.x, pos.z); return { pos, yaw, lift: k.floats ? S.rafts.lift(pos.x, pos.z, Math.max(k.size.x, k.size.z) / 2 + 0.2) ?? g.water.height(pos.x, pos.z) - pos.y : 0, why: against(S, k, pos, yaw, e, undefined, true) } }
  if (k.where.length === 1 && k.where[0] === 'water') return { pos: pos.setY(g.groundAt(pos.x, pos.z)), yaw, why: t`It floats on water.` /* why something cannot be set down here */ }
  if (!k.where.includes('floor')) return { pos: pos.setY(g.groundAt(pos.x, pos.z)), yaw, why: t`It stands on a table.` /* why something cannot be set down here */ }
  const lift = S.rafts.lift(pos.x, pos.z) ?? 0; pos.y = carries(S, pos.x, pos.z, e.pos.y + 1.6) - lift; return { pos, yaw, joined, lift, why: against(S, k, pos, yaw, e, undefined, false, lift) }
}
/** The place he means, still on the height of his feet. */
function before(k: Kind, p: Player, looks: number, eye: number, reach: number): Vector3 {
  const e = p.entity!, { view, pointer: q, pitch } = p.input; if (!view && q.active && Math.hypot(q.ground.x - e.pos.x, q.ground.z - e.pos.z) < reach * 1.6) return q.ground.clone()
  const far = view === 'first' ? eye / Math.tan(Math.max(0.12, pitch)) : k.size.z / 2 + 1.3 + (view ? clamp((0.3 - pitch) * 3, -0.4, 1.4) : 0), least = 0.55 + Math.min(k.size.x, k.size.z) / 2
  // Whoever looks over his shoulder would see nothing of it behind his back: there it stands a little to the right. Not so what keeps to a grid: that would be the next square.
  const [x, z] = turned(view === 'third' ? k.snap ? -0.15 : -0.45 - Math.min(0.5, k.size.x / 3) : 0, Math.min(reach, Math.max(least, far)), looks); return new Vector3(e.pos.x + x, e.pos.y, e.pos.z + z)
}
/** What a thing could stand on there: the land, a floor, a path, but not the table that stands on it. */
function floorAt(S: Site, x: number, z: number, from: number): number | undefined { return S.g.physics.ray([x, from, z], [0, -1, 0], { max: 3.2, tag: AFLOAT, ignore: S.things.filter((q) => !S.kind(q).flat).map((q) => q.e) })?.point.y }
/** The height of what carries it there. A gap between two boards does as they do, if they lie on both sides of it. enough: so high it need not look for one. */
function carries(S: Site, x: number, z: number, from: number, enough = Infinity): number {
  const { g } = S, at = (x: number, z: number) => { const y = floorAt(S, x, z, from); if (y !== undefined) return y; const deep = g.water.depth(x, z); return deep > 0.1 ? g.water.height(x, z) - deep : g.groundAt(x, z) }; let y = at(x, z); if (y >= enough) return y
  for (const [a, b] of [[GAP, 0], [0, GAP], [GAP, GAP], [GAP, -GAP]]) { const h = at(x + a, z + b); if (h > y) y = Math.max(y, Math.min(h, at(x - a, z - b))) } return y
}
/** On top of a table, so that it does not hang over its edge. */
function onTop(T: Kind, top: PlacedThing, k: Kind, pos: Vector3) {
  const [x, z] = turned(pos.x - top.pos.x, pos.z - top.pos.z, -top.yaw), w = Math.max(0, T.size.x / 2 - k.size.x / 2), d = Math.max(0, T.size.z / 2 - k.size.z / 2), [X, Z] = turned(T.mid.x + clamp(x - T.mid.x, -w, w), T.mid.z + clamp(z - T.mid.z, -d, d), top.yaw)
  pos.set(top.pos.x + X, top.pos.y + T.mid.y + T.size.y / 2, top.pos.z + Z)
}
/** On the wall before him, as high as he looks. */
function onWall(S: Site, k: Kind, e: Entity, yaw: number, pitch: number, eye: number): Spot | undefined {
  const { g } = S, tilt = pitch * 0.6, hit = g.physics.ray([e.pos.x, e.pos.y + eye, e.pos.z], [Math.sin(yaw) * Math.cos(tilt), -Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)], { max: S.reach + 0.6, ignore: [e] }); if (!hit || Math.abs(hit.normal.y) > 0.35) return
  const { normal: n } = hit, pos = hit.point.clone().addScaledVector(n, 0.005), a = Math.atan2(n.x, n.z); pos.y = clamp(pos.y, e.pos.y + 0.5 + k.size.y / 2, e.pos.y + 2.4)
  for (const x of S.things) { const K = S.kind(x); if (K.where.includes('wall') && Math.abs(wrapAngle(x.yaw - a)) < 0.4 && Math.abs(x.pos.y - pos.y) < (K.size.y + k.size.y) / 2 && Math.hypot(x.pos.x - pos.x, x.pos.z - pos.z) < (K.size.x + k.size.x) / 2) return { pos, yaw: a, why: inTheWay(K) } }
  for (const s of [-1, 1]) { _v.set(Math.cos(a) * s * k.size.x * 0.45, 0, -Math.sin(a) * s * k.size.x * 0.45).add(pos).addScaledVector(n, 0.3); const at = g.physics.ray(_v, { x: -n.x, y: 0, z: -n.z }, { max: 0.6, ignore: [e] }); if (!at || Math.abs(at.dist - 0.3) > 0.12) return { pos, yaw: a, why: t`The wall ends there.` /* why a picture cannot hang here */ } }
  return { pos, yaw: a, why: forbids(S, k, pos) }
}
/** One end of a fence finds the end of another, if that is near, or the open edge of a deck as long as itself. after: it goes on from that one, straight or in a soft bend. */
function joins(S: Site, k: Kind, pos: Vector3, yaw: number, after?: PlacedThing): number | undefined {
  const L = k.joins! / 2, near = (after ? [after] : S.things).filter((x) => S.kind(x).joins && Math.abs(x.pos.y - pos.y) < 1.2); let best: { x: number; z: number; yaw: number } | undefined, least = 0.95
  for (const q of near) for (const end of [-1, 1]) for (const a of [q.yaw, yaw, q.yaw + Math.PI / 2]) for (const s of [-1, 1]) {
    const bend = Math.abs(Math.sin(a - q.yaw)); if (after && bend > 0.75) continue; const [ex, ez] = turned(S.kind(q).joins! / 2 * end, 0, q.yaw), [dx, dz] = turned(L * s, 0, a), x = q.pos.x + ex + dx, z = q.pos.z + ez + dz
    const d = Math.hypot(x - pos.x, z - pos.z) + Math.abs(Math.sin(a - yaw)) * 0.4 + bend * 0.25; if (d < least && !S.things.some((o) => S.kind(o).joins && Math.hypot(o.pos.x - x, o.pos.z - z) < 0.2)) { least = d; best = { x, z, yaw: a } }
  }
  for (const q of S.things) for (let i = 0; i < 4 && !after; i++) {
    const K = S.kind(q), a = q.yaw + i * Math.PI / 2, [w, l] = i % 2 ? [K.size.z, K.size.x] : [K.size.x, K.size.z]; if (!K.floats || !K.flat || Math.abs(w - k.joins!) > 0.25) continue
    const [mx, mz] = middle(K, q.pos, q.yaw), [dx, dz] = turned(0, l / 2, a), x = mx + dx * 0.92, z = mz + dz * 0.92, d = Math.hypot(x - pos.x, z - pos.z) + Math.abs(Math.sin(a - yaw)) * 0.4
    if (d < least && !S.things.some((o) => S.kind(o).joins ? Math.hypot(o.pos.x - x, o.pos.z - z) < 0.2 : S.kind(o).floats && covers(S.kind(o), o, mx + dx * 1.2, mz + dz * 1.2))) { least = d; best = { x, z, yaw: a } }
  }
  if (best) { pos.x = best.x; pos.z = best.z } return best?.yaw
}
/** What is held close to a wall turns one of its sides to that and stands against it. */
function leans(S: Site, k: Kind, pos: Vector3, yaw: number, e: Entity): number | undefined {
  const dx = pos.x - e.pos.x, dz = pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1, hit = S.g.physics.ray([e.pos.x, e.pos.y + 0.5, e.pos.z], [dx / l, 0, dz / l], { max: l + k.size.z / 2 + 0.45, ignore: [e, ...S.things.map((x) => x.e)] }); if (!hit || Math.abs(hit.normal.y) > 0.3 || hit.entity?.actor) return
  const { normal: n, point } = hit, a = Math.atan2(n.x, n.z); if (Math.abs(Math.sin(2 * (yaw - a))) > 0.75) return // held slantwise: that is meant
  const q = Math.round(wrapAngle(yaw - a) / (Math.PI / 2)), deep = (q % 2 ? k.size.x : k.size.z) / 2 + 0.03; pos.x = point.x + n.x * deep; pos.z = point.z + n.z * deep; return a + q * Math.PI / 2
}

const inTheWay = (k: Kind) => t`${shown(k.label)} is in the way.` /* the name of a thing that stands there: Table is in the way. */
function forbids(S: Site, k: Kind, pos: Vector3): string {
  const { area } = S; if (k.most !== undefined && S.count(k.id) >= k.most) return t`There may be no more than ${k.most} of them.`
  if (typeof area === 'function') { const ok = area(pos, k.id); return ok === true ? '' : ok === false ? t`Not here.` : ok } if (area) { toVec(area.at, _v); if (Math.hypot(_v.x - pos.x, _v.z - pos.z) > area.r) return t`That is too far out.` /* why something cannot be set down here */ } return ''
}
/** What is against it, in words; '' if nothing is. */
function against(S: Site, k: Kind, pos: Vector3, yaw: number, e: Entity, on?: PlacedThing, floats = false, lift = 0): string {
  const { g } = S, Y = pos.y + lift, W = k.size.x / 2, D = k.size.z / 2, [mx, mz] = middle(k, pos, yaw), no = forbids(S, k, pos); if (no) return no
  if (!on && !floats) { const { min: A, max: B } = k.feet; for (const [a, b] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]]) {
    const [dx, dz] = turned(A.x + (B.x - A.x) * a, A.z + (B.z - A.z) * b, yaw), x = pos.x + dx, z = pos.z + dz, why = sparedAt(g, x, z); if (why) return why; const y = carries(S, x, z, Y + 0.7, Y - 0.05)
    if (y < Y - HANGS) return t`It would hang over the edge.`; if (g.water.depth(x, z) > 0.08 && y < S.rafts.still(x, z) + lift) return t`Not in the water.` /* why something cannot be set down here */
    if (y > Y + (k.flat ? RISES - 0.1 : RISES)) return t`The ground is too uneven.`
  } }
  for (const x of S.things) {
    const K = S.kind(x), wall = (o: Kind) => o.where.length === 1 && o.where[0] === 'wall'; if (x === on || wall(K) !== wall(k) || !!K.flat !== !!k.flat || Math.abs(x.pos.y - pos.y) > (x.pos.y > pos.y ? k.size.y : K.size.y) - 0.02) continue
    const [X, Z] = middle(K, x.pos, x.yaw); if (meets(mx, mz, yaw, W, D, X, Z, x.yaw, K.size.x / 2, K.size.z / 2, k.joins && K.joins ? 0.1 : 0.03)) return K.id === k.id && k.flat ? t`There is one already.` : inTheWay(K)
  }
  if (k.flat) return ''; const tall = Math.max(0.1, k.size.y - 0.2), P = g.physics, room = new P.R.Cuboid(Math.max(0.02, W - 0.04), tall / 2, Math.max(0.02, D - 0.04)); P.flush()
  const own = new Set(S.things.map((x) => x.e)), hit = P.world.intersectionWithShape({ x: mx, y: Y + 0.16 + tall / 2, z: mz }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, room, P.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.anyQuery & ~64 /* not the land: its shape was asked above */, undefined, undefined, (c) => { const o = P.owners.get(c.handle); return !o || !own.has(o) })
  if (!hit) return ''; const who = P.owners.get(hit.handle); return who === e ? t`You stand there yourself.` : who?.actor ? t`Somebody stands there.` : t`Something is in the way.`
}
