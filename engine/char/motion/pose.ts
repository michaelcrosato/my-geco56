// One person's pose on flat arrays: 22 bones, turns in the parent, then turns and places in the space of the model. Everything is worked
// out here and written into the three.js bones once a frame. All turns are against the resting body and in its axes (x to his left, y up,
// z ahead), whatever way the bones of a file point: so a clip fits everybody, its mirror is a change of signs, and a hand at rest points
// to the side with its palm down in every model.
import { Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three'
import type { Rig } from '../anim'
import type { Table } from './clips'
import type { LimbName, V3 } from './move'

/** Parts that show one source each. The hips belong to the legs. */
export type Region = 'legs' | 'trunk' | 'armL' | 'armR' | 'head'
export interface Footfall { stand: number; /** The left one stands this share longer, the right one comes down so much later and stands so much shorter: he limps. */ lame?: number; ahead: readonly [number, number] }
export interface BodyPose {
  readonly n: 22
  /** Turns in the parent, 4 numbers for each bone, and where the hips are. */ q: Float32Array; hip: V3
  /** Turns (4) and places (3) of each bone in the space of the model. */ G: Float32Array; P: Float32Array
  /** That space in the world as it is drawn, 16 numbers. */ at: Float32Array
  /** While he goes: the share of his round that a foot is down, and how far ahead of him the left and the right one come down, along the way he goes. */ gait?: Footfall
  /** Metres, from the model: each limb, height of hips and shoulders, half the width of the shoulders, and how far off a wall is that he touches. */ readonly size: Record<LimbName | 'hip' | 'shoulder' | 'wide' | 'round', number>
}

const ROLES = ['hips', 'spine', 'middle', 'chest', 'neck', 'head', 'shoulderL', 'armL', 'forearmL', 'handL', 'shoulderR', 'armR', 'forearmR', 'handR', 'thighL', 'calfL', 'footL', 'toeL', 'thighR', 'calfR', 'footR', 'toeR'] as const
/** The number of a bone by what it is. */
export const B = Object.fromEntries(ROLES.map((r, i) => [r, i])) as Record<typeof ROLES[number], number>
/** What each bone hangs on. It always comes before it. */
export const UP: readonly number[] = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
/** The last bone that hangs on each. */
export const LAST: readonly number[] = [21, 13, 13, 13, 5, 5, 9, 9, 9, 9, 13, 13, 13, 13, 17, 17, 17, 17, 21, 21, 21, 21]
export const PARTS: Record<Region, readonly number[]> = { legs: [0, 14, 15, 16, 17, 18, 19, 20, 21], trunk: [1, 2, 3], armL: [6, 7, 8, 9], armR: [10, 11, 12, 13], head: [4, 5] }
const N = 22, _q = new Quaternion(), _v = new Vector3(), _w = new Vector3(), _m = new Matrix4()

// ---- turns on flat arrays: bone i of one, bone j of another, into bone o of a third, which may be one of both ----
/** First b, then a. */
export function mul(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float32Array, o: number) {
  i *= 4; j *= 4; o *= 4; const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  out[o] = aw * bx + ax * bw + ay * bz - az * by; out[o + 1] = aw * by - ax * bz + ay * bw + az * bx; out[o + 2] = aw * bz + ax * by - ay * bx + az * bw; out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** b as seen from a. */
export function from(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float32Array, o: number) {
  i *= 4; j *= 4; o *= 4; const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  out[o] = aw * bx + ax * bw + ay * bz - az * by; out[o + 1] = aw * by - ax * bz + ay * bw + az * bx; out[o + 2] = aw * bz + ax * by - ay * bx + az * bw; out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** Part of the way from a to b. */
export function blend(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, k: number, out: Float32Array, o: number) {
  i *= 4; j *= 4; o *= 4; const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -k : k, u = 1 - k, x = a[i] * u + b[j] * s, y = a[i + 1] * u + b[j + 1] * s, z = a[i + 2] * u + b[j + 2] * s, w = a[i + 3] * u + b[j + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1)
  out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = w * l
}
/** Unit length again. */
export function norm(q: Float32Array, bones: readonly number[]) { for (let k = 0; k < bones.length; k++) { const o = bones[k] * 4, l = 1 / Math.sqrt(q[o] * q[o] + q[o + 1] * q[o + 1] + q[o + 2] * q[o + 2] + q[o + 3] * q[o + 3] || 1); q[o] *= l; q[o + 1] *= l; q[o + 2] *= l; q[o + 3] *= l } }

// ---- how thick he is ----
/** The joints that count here: those of the trunk, and that of the head with all that hangs on it. */
export const THICK: readonly number[] = [B.hips, B.spine, B.middle, B.chest, B.head]
const eggs = new WeakMap<Rig, Float32Array>()
/**
 * An egg about each of these joints, round what the model has there, hair, armour and hat included, but for the outermost fiftieth: its middle and its half axes, seen from the joint, at rest.
 * Cloth that hangs loose gives way and does not count, so nothing reaches lower than he is thick. skin: the model as it was stored; bone: the bone of him that has a name.
 */
function eggsOf(skin: Object3D | undefined, bone: (name: string) => Object3D | undefined, bones: readonly (Object3D | undefined)[], at: readonly Vector3[], within: (o: Object3D) => Matrix4): Float32Array {
  const out = new Float32Array(N * 6), spots = THICK.map((): [number[], number[], number[]] => [[], [], []]), head = bones[B.head], owner = (b?: Object3D) => { for (let o: Object3D | null | undefined = b; o; o = o.parent) if (o === head) return THICK.length - 1; return b ? THICK.findIndex((i) => bones[i] === b) : -1 }
  skin?.traverse((o) => {
    const m = o as SkinnedMesh; if (!m.isSkinnedMesh || /_lod[1-9]|cape|cloak|skirt|robe|coat|scarf/i.test(`${m.parent?.name} ${m.name}`)) return
    const { position: p, skinIndex: of, skinWeight: by } = m.geometry.attributes, { boneInverses } = m.skeleton, own = m.skeleton.bones.map((b) => bone(b.name)), to = own.map(owner), turn = own.map((b, i) => to[i] < 0 ? _m : within(b!).clone().multiply(boneInverses[i]).multiply(m.bindMatrix))
    for (let i = 0; i < p.count; i++) { let most = 0, b = 0; for (let k = 0; k < 4; k++) { const w = by.getComponent(i, k); if (w > most) { most = w; b = of.getComponent(i, k) } } if (to[b] < 0) continue; _v.fromBufferAttribute(p, i).applyMatrix4(turn[b]).sub(at[THICK[to[b]]]); spots[to[b]].forEach((l, a) => l.push(_v.getComponent(a))) }
  })
  THICK.forEach((i, k) => {
    const o = i * 6, few = spots[k][0].length < 20; spots[k].forEach((l, a) => { const s = Float32Array.from(l).sort(), n = s.length, lo = few ? -0.1 * at[0].y : s[Math.floor(0.02 * n)], hi = few ? -lo : s[Math.ceil(0.98 * n) - 1]; out[o + a] = (lo + hi) / 2; out[o + 3 + a] = (hi - lo) / 2 })
    const low = out[o + 1] - out[o + 4], more = -(out[o + 3] + out[o + 5]) / 2 - low; if (more > 0) { out[o + 1] += more / 2; out[o + 4] -= more / 2 }
  }); return out
}

/** A body at rest, and the bones of the model that belong to it. Made while the model still stands as it was stored. */
export class Build {
  readonly bones: readonly (Object3D | undefined)[]; /** What each really hangs on: the next one above it that has a bone. */ private readonly over: readonly number[]
  /** Each joint from the one it hangs on, in metres. */ readonly off = new Float32Array(N * 3)
  readonly hip = new Vector3(); readonly size: BodyPose['size']; /** How high the balls of the feet are when he stands, and the ankles. */ readonly toe: number; readonly ankle: number
  /** Bodies of the same build have the same one. */ readonly kind: string
  /** Metres that 1 in a table is worth for the hips of this body: clips tell tenths of a millimetre for one of the family's own size. */ readonly unit: number
  /** How thick he is about the joints of THICK: eggsOf(). */ private readonly egg: Float32Array
  /** How each bone is turned at rest, and the turn of what carries it, undone. */ private readonly rest = new Float32Array(N * 4); private readonly undo = new Float32Array(N * 4)
  /** From metres to the numbers of what carries the hips. */ private readonly into = new Matrix4()
  constructor(rig: Rig, find: (bone: number) => Object3D | undefined, root: Object3D, round: number, skin?: Object3D) {
    const own: Record<string, string> = rig.info?.bones ?? {}, at = ROLES.map(() => new Vector3())
    // Worked out from the root on, not from the world: so it is the same to the bit for all who have this model, wherever they are made.
    const within = (o: Object3D | null) => { _m.identity(); for (; o && o !== root; o = o.parent) { o.updateMatrix(); _m.premultiply(o.matrix) } return _m }
    // Toys have fewer bones than we count: one that stands for two belongs to the first of them.
    this.bones = ROLES.map((r) => find(rig.index.get(own[r]) ?? rig.bones[r] ?? -1)).map((b, i, all) => b && all.indexOf(b) < i ? undefined : b); this.over = UP.map((on) => { while (on > 0 && !this.bones[on]) on = UP[on]; return on })
    this.bones.forEach((b, i) => {
      if (!b) { this.rest[i * 4 + 3] = this.undo[i * 4 + 3] = 1; if (i) at[i].copy(at[UP[i]]); return }
      within(b.parent).decompose(_v, _q, _w); _q.invert().toArray(this.undo, i * 4); within(b).decompose(at[i], _q, _w); _q.toArray(this.rest, i * 4)
    })
    // What has no bone turns about the place of the next one that has: so the pose stands where the bones do.
    for (let i = 1; i < N - 1; i++) if (!this.bones[i] && UP[i + 1] === i) at[i].copy(at[i + 1]); for (let i = 1; i < N; i++) _v.copy(at[i]).sub(at[UP[i]]).toArray(this.off, i * 3)
    this.hip.copy(at[0]); this.into.copy(within(this.bones[0]?.parent ?? null)).invert()
    this.toe = at[B.toeL].y; this.ankle = at[B.footL].y; let high = rig.info?.hips ?? 0; if (!high) { const p = new Vector3(), line: number[] = []; for (let i = rig.index.get(own.hips) ?? rig.bones.hips; i >= 0; i = rig.parent[i]) line.push(i); for (const i of line) p.applyQuaternion(_q.fromArray(rig.restQ, i * 4)).add(_v.fromArray(rig.restP, i * 3)); high = p.applyQuaternion(rig.baseQ).add(rig.baseP).y } this.unit = 1e-4 * this.hip.y / (high || 1)
    const far = (a: number, b: number, c: number) => at[a].distanceTo(at[b]) + at[b].distanceTo(at[c]), leg = (a: number) => far(a, a + 1, a + 2)
    this.size = { handL: leg(B.armL), handR: leg(B.armR), footL: leg(B.thighL), footR: leg(B.thighR), hip: this.hip.y, shoulder: at[B.armL].y, wide: Math.abs(at[B.armL].x), round }; this.kind = [...this.off, this.hip.y].join()
    let e = eggs.get(rig); if (!e) eggs.set(rig, e = eggsOf(skin, (n) => find(rig.index.get(n) ?? -1), this.bones, at, within)); this.egg = e
  }
  /** Metres that he reaches from one of the joints of THICK in a direction, as he is turned there (G of a pose). */
  thick(G: Float32Array, i: number, x: number, y: number, z: number) {
    const e = this.egg, o = i * 6, q = i * 4, a = -G[q], b = -G[q + 1], c = -G[q + 2], w = G[q + 3], k = 2 * (b * z - c * y), l = 2 * (c * x - a * z), m = 2 * (a * y - b * x), X = x + w * k + b * m - c * l, Y = y + w * l + c * k - a * m, Z = z + w * m + a * l - b * k, u = e[o + 3] * X, v = e[o + 4] * Y, t = e[o + 5] * Z
    return e[o] * X + e[o + 1] * Y + e[o + 2] * Z + Math.sqrt(u * u + v * v + t * t)
  }
  /** Is there everything that this kind of pose needs? */
  get whole() { return [B.hips, B.chest, B.head, B.armL, B.forearmL, B.handL, B.armR, B.forearmR, B.handR, B.thighL, B.calfL, B.footL, B.thighR, B.calfR, B.footR].every((i) => this.bones[i]) }
  /** Writes a pose into the bones, by its turns in the space of the model. */
  write(p: Pose) {
    const { G } = p
    // Straight into the numbers of each turn: else three.js would work out the three angles of every bone as well, and nobody reads those.
    for (let i = 0; i < N; i++) { const b = this.bones[i]; if (!b) continue; if (i) { from(G, this.over[i], G, i, _t, 0); mul(this.undo, i, _t, 0, _t, 0) } else mul(this.undo, 0, G, 0, _t, 0); mul(_t, 0, this.rest, i, _t, 0); const t = b.quaternion as unknown as { _x: number; _y: number; _z: number; _w: number }; t._x = _t[0]; t._y = _t[1]; t._z = _t[2]; t._w = _t[3] }
    this.bones[0]!.position.set(p.P[0], p.P[1], p.P[2]).applyMatrix4(this.into)
  }
}
const _t = new Float32Array(4), _a = new Float32Array(4), _c = new Float32Array(4), _s = new Float32Array(4)

export class Pose implements BodyPose {
  gait?: Footfall
  readonly n = N; readonly q = new Float32Array(N * 4); readonly hip = new Vector3(); readonly G = new Float32Array(N * 4); readonly P = new Float32Array(N * 3); readonly at = new Float32Array(16); readonly size: BodyPose['size']
  constructor(readonly build: Build) { this.size = build.size; for (let i = 0; i < N; i++) this.q[i * 4 + 3] = this.G[i * 4 + 3] = 1 }
  copy(p: Pose) { this.q.set(p.q); this.hip.copy(p.hip); return this }
  /**
   * Turns bone i and all that hangs on it about the joint in which it hangs, in the space of the model: by a turn (x y z w). Only G and P know of it.
   * All that hangs on a bone stands behind it in a row, up to LAST.
   */
  turn(i: number, x: number, y: number, z: number, w: number) {
    const { G, P } = this, o = i * 3, X = P[o], Y = P[o + 1], Z = P[o + 2]; _t[0] = x; _t[1] = y; _t[2] = z; _t[3] = w
    for (let j = i; j <= LAST[i]; j++) { mul(_t, 0, G, j, G, j); if (j === i) continue; const k = j * 3, vx = P[k] - X, vy = P[k + 1] - Y, vz = P[k + 2] - Z, tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); P[k] = X + vx + w * tx + y * tz - z * ty; P[k + 1] = Y + vy + w * ty + z * tx - x * tz; P[k + 2] = Z + vz + w * tz + x * ty - y * tx }
  }
  /** The place of one bone from the one it hangs on. */ hang(i: number) { hang(this.G, this.P, this.build.off, i) }
  /** The turns in the parent again, after bones were turned in the space of the model. */
  settle(bones: readonly number[]) { const { q, G } = this; for (let k = 0; k < bones.length; k++) { const i = bones[k]; if (i) from(G, UP[i], G, i, q, i); else { q[0] = G[0]; q[1] = G[1]; q[2] = G[2]; q[3] = G[3] } } }
  /** Turns and places in the space of the model, from the turns in the parent. Without a list: all. */
  stand(bones: readonly number[] = ALL) {
    const { q, G, P } = this, { off } = this.build
    for (let k = 0; k < bones.length; k++) { const i = bones[k]; if (!i) { G[0] = q[0]; G[1] = q[1]; G[2] = q[2]; G[3] = q[3]; P[0] = this.hip.x; P[1] = this.hip.y; P[2] = this.hip.z } else { mul(G, UP[i], q, i, G, i); hang(G, P, off, i) } }
  }
}
const ALL = ROLES.map((_, i) => i)
/** The place of a joint from the one it hangs on. */
function hang(G: Float32Array, P: Float32Array, off: Float32Array, i: number) {
  const k = UP[i], e = k * 4, x = G[e], y = G[e + 1], z = G[e + 2], w = G[e + 3], o = i * 3, u = k * 3, vx = off[o], vy = off[o + 1], vz = off[o + 2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx)
  P[o] = P[u] + vx + w * tx + y * tz - z * ty; P[o + 1] = P[u + 1] + vy + w * ty + z * tx - x * tz; P[o + 2] = P[u + 2] + vz + w * tz + x * ty - y * tx
}

/**
 * Two bones, a and the one after it, bend so that joint c comes to a place in the space of the model: a hand, a foot. The whole triangle turns
 * with the line from its first joint to its last, so that a knee stays on its side; a limb that is straight, or that is to be bent so (always),
 * bends to the side of (bx, by, bz). c keeps its turn. Returns how many metres were missing.
 */
export function reach(p: BodyPose & { build: Build }, a: number, x: number, y: number, z: number, bx: number, by: number, bz: number, always = false): number {
  const { G, P } = p, { off } = p.build, b = a + 1, c = a + 2, A = a * 3, M = b * 3, C = c * 3, l1 = Math.sqrt(off[M] * off[M] + off[M + 1] * off[M + 1] + off[M + 2] * off[M + 2]), l2 = Math.sqrt(off[C] * off[C] + off[C + 1] * off[C + 1] + off[C + 2] * off[C + 2])
  let dx = x - P[A], dy = y - P[A + 1], dz = z - P[A + 2]; const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, d = Math.min(Math.max(far, Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.992); dx /= far; dy /= far; dz /= far
  const kx = P[M] - P[A], ky = P[M + 1] - P[A + 1], kz = P[M + 2] - P[A + 2]; let px = bx, py = by, pz = bz
  if (!always) {
    // The side on which the middle joint was, turned along with the line; near a straight limb more and more the side that is asked for.
    let ex = P[C] - P[A], ey = P[C + 1] - P[A + 1], ez = P[C + 2] - P[A + 2]; const e = 1 / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1); ex *= e; ey *= e; ez *= e; const u = kx * ex + ky * ey + kz * ez; let sx = kx - ex * u, sy = ky - ey * u, sz = kz - ez * u; const v = bx * ex + by * ey + bz * ez, r = Math.max(0, 1 - Math.sqrt(sx * sx + sy * sy + sz * sz) / (0.08 * l1)) * 0.08 * l1
    sx += (bx - ex * v) * r; sy += (by - ey * v) * r; sz += (bz - ez * v) * r; arc(ex, ey, ez, dx, dy, dz); const X = _t[0], Y = _t[1], Z = _t[2], W = _t[3], tx = 2 * (Y * sz - Z * sy), ty = 2 * (Z * sx - X * sz), tz = 2 * (X * sy - Y * sx); px = sx + W * tx + Y * tz - Z * ty; py = sy + W * ty + Z * tx - X * tz; pz = sz + W * tz + X * ty - Y * tx
  }
  const v = px * dx + py * dy + pz * dz; px -= dx * v; py -= dy * v; pz -= dz * v; const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sin = Math.sqrt(1 - cos * cos) / (Math.sqrt(px * px + py * py + pz * pz) || 1)
  arc(kx / l1, ky / l1, kz / l1, dx * cos + px * sin, dy * cos + py * sin, dz * cos + pz * sin); mul(_t, 0, G, a, G, a); mul(_t, 0, G, b, G, b); hang(G, P, off, b); hang(G, P, off, c)
  const nx = P[A] + dx * d - P[M], ny = P[A + 1] + dy * d - P[M + 1], nz = P[A + 2] + dz * d - P[M + 2], n = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); arc((P[C] - P[M]) / l2, (P[C + 1] - P[M + 1]) / l2, (P[C + 2] - P[M + 2]) / l2, nx * n, ny * n, nz * n); mul(_t, 0, G, b, G, b); hang(G, P, off, c); return Math.max(0, far - d)
}
/** Toes or fingers that point into the ground, whose way out is (nx, ny, nz), are bent up onto it. room: how high their joint is over it, in lengths of theirs. side: toes point ahead at rest (0), a left hand to the left (1), a right one to the right (-1). */
export function flatten(G: Float32Array, i: number, nx: number, ny: number, nz: number, room: number, side = 0) {
  const o = i * 4, x = G[o], y = G[o + 1], z = G[o + 2], w = G[o + 3], fx = side ? side * (1 - 2 * (y * y + z * z)) : 2 * (x * z + w * y), fy = side ? side * 2 * (x * y + w * z) : 2 * (y * z - w * x), fz = side ? side * 2 * (x * z - w * y) : 1 - 2 * (x * x + y * y), into = fx * nx + fy * ny + fz * nz, t = -into - Math.max(0, room); if (t <= 0) return
  let bx = fx + nx * t, by = fy + ny * t, bz = fz + nz * t; const l = 1 / Math.sqrt(bx * bx + by * by + bz * bz); bx *= l; by *= l; bz *= l; arc(fx, fy, fz, bx, by, bz); mul(_t, 0, G, i, G, i)
}
/** Turns a bone, in the space of the model, by the shortest turn that takes a into b. They are as long as each other. */
export function swing(G: Float32Array, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) { const l = 1 / (Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1), k = Math.sqrt(l); arc(ax * k, ay * k, az * k, bx * k, by * k, bz * k); mul(_t, 0, G, i, G, i) }
/** The shortest turn from one way to another, into _t. */
function arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 + ax * bx + ay * by + az * bz; if (w < 1e-6) { _t[0] = 1; _t[1] = _t[2] = _t[3] = 0; return } const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); _t[0] = x * l; _t[1] = y * l; _t[2] = z * l; _t[3] = w * l
}

/**
 * The chest stands as its own clip has it, whatever the hips under it do: the difference is spread over the spine. under: the turn of the hips in the clip that the trunk comes from.
 * lean: radians that it is bent ahead beyond that, while his arms hang and his head looks as they did; sway: the share of its leaning to the sides that is left.
 */
export function bear(p: Pose, under: ArrayLike<number>, lean = 0, sway = 1) {
  const { q } = p; _s[0] = _a[0] = q[0]; _s[1] = _a[1] = q[1]; _s[2] = _a[2] = q[2]; _s[3] = _a[3] = q[3]; for (let j = 0; j < 4; j++) _c[j] = under[j]
  if (sway < 1) { for (let j = 0; j < 4; j++) _t[j] = under[j]; for (let i = 1; i < 4; i++) mul(_t, 0, q, i, _t, 0); const [x, y, z, w] = _t; roll(_c, 0, 0, (1 - sway) * Math.atan2(2 * (x * y - w * z), 1 - 2 * (x * x + z * z))) } if (lean) { roll(_a, 0, lean, 0); roll(_c, 0, lean, 0); roll(q, B.armL, -lean, 0); roll(q, B.armR, -lean, 0); roll(q, B.neck, -lean / 2, 0); roll(q, B.head, -lean / 2, 0) }
  for (let i = 1; i < 4; i++) { mul(_a, 0, q, i, _a, 0); mul(_c, 0, q, i, _c, 0); blend(_a, 0, _c, 0, i / 3, _t, 0); from(_s, 0, _t, 0, q, i); _s.set(_t) }
}
/** Turns a bone, seen from what it hangs on, by so many radians ahead (x) or to its right side (z). */
export function roll(q: Float32Array, i: number, x: number, z: number) { const a = x || z; _r[0] = x ? Math.sin(a / 2) : 0; _r[1] = 0; _r[2] = x ? 0 : Math.sin(a / 2); _r[3] = Math.cos(a / 2); mul(_r, 0, q, i, q, i) } const _r = new Float32Array(4)
/** The four pictures around a moment, and how much each counts: a curve through all of them, without a kink, so that a clip of 30 pictures a second goes evenly at 144 and in slow motion. */
const four = new Int32Array(4), much = new Float64Array(4)
function around(T: Table, x: number, w: number) {
  const n = T.frames - 1, at = (x < 0 ? 0 : x > 1 ? 1 : x) * n, f = Math.min(n - 1, at | 0), u = at - f, v = u * u, c = v * u
  four[0] = f > 0 ? f - 1 : T.loop ? n - 1 : 0; four[1] = f; four[2] = f + 1; four[3] = f + 2 <= n ? f + 2 : T.loop ? 1 : n; much[0] = (v - 0.5 * (c + u)) * w; much[1] = (1.5 * c - 2.5 * v + 1) * w; much[2] = (2 * v - 1.5 * c + 0.5 * u) * w; much[3] = 0.5 * (c - v) * w
}
/** Adds a share of a clip to the turns of some bones. x: how far through it, 0..1. The first one replaces what is there; norm() them after the last. */
export function sample(T: Table, x: number, w: number, q: Float32Array, bones: readonly number[], first: boolean) {
  around(T, x, w / 32767); const S = T.q, A = four[0] * N * 4, B_ = four[1] * N * 4, C = four[2] * N * 4, D = four[3] * N * 4, a = much[0], b = much[1], c = much[2], d = much[3]
  for (let k = 0; k < bones.length; k++) {
    const o = bones[k] * 4, i = A + o, j = B_ + o, l = C + o, m = D + o, X = S[i] * a + S[j] * b + S[l] * c + S[m] * d, Y = S[i + 1] * a + S[j + 1] * b + S[l + 1] * c + S[m + 1] * d, Z = S[i + 2] * a + S[j + 2] * b + S[l + 2] * c + S[m + 2] * d, W = S[i + 3] * a + S[j + 3] * b + S[l + 3] * c + S[m + 3] * d
    if (first) { q[o] = X; q[o + 1] = Y; q[o + 2] = Z; q[o + 3] = W } else { const s = q[o] * X + q[o + 1] * Y + q[o + 2] * Z + q[o + 3] * W < 0 ? -1 : 1; q[o] += X * s; q[o + 1] += Y * s; q[o + 2] += Z * s; q[o + 3] += W * s }
  }
}
/** The same for the place of the hips. w: the share, times what a number of the table is worth on this body (Build.unit). */
export function sampleHip(T: Table, x: number, w: number, hip: V3, first: boolean) {
  around(T, x, w); if (first) hip.x = hip.y = hip.z = 0; for (let k = 0; k < 4; k++) { const f = four[k] * 3, m = much[k]; hip.x += T.hip[f] * m; hip.y += T.hip[f + 1] * m; hip.z += T.hip[f + 2] * m }
}
/** Turns hips and their place about the middle of him, to his left. */
export function swivel(q: Float32Array, hip: Vector3, turn: number) { if (!turn) return; const c = Math.cos(turn / 2), s = Math.sin(turn / 2), x = q[0], y = q[1], z = q[2], w = q[3], C = Math.cos(turn), S = Math.sin(turn), X = hip.x, Z = hip.z; q[0] = c * x + s * z; q[1] = c * y + s * w; q[2] = c * z - s * x; q[3] = c * w - s * y; hip.x = X * C + Z * S; hip.z = Z * C - X * S }
