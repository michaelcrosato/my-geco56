// Makes the corners and triangles of a body out of its plan: flesh and close clothes are fields of distances (creature-mesh.ts finds their skin),
// loose cloth, hair and hard things come as triangles already. Here all of it gets its bones, its colours and its shade. Plain numbers in, plain
// numbers out, so that a thread beside the game can do it (core/thread.ts). Nothing here knows what a sleeve is: that is up to parts.ts and wear.ts.
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { noise3 } from '../../core/math'
import { Field, hide, type Blob, type V3 } from '../creature-mesh'

/** What a surface is made of. c: its colour, d: a second one for its pattern (all as light, not as they look on a screen). stuff: what the shader knows it by, see STUFF in look.ts. */
export interface Stuff { c: V3; rough: number; metal: number; glow: number; stuff: number; d: V3; /** How strongly the pattern of what it is made of shows: spots, moss. */ much: number; /** Metres from one repeat of a pattern of cloth to the next, up to half a metre; of an eye the kind of pupil. */ size: number }
/** A soft patch of another colour. both: on the other side as well. */
export interface Dab { at: V3; r: V3; c: V3; much: number; /** Share of it over which it fades. */ soft: number; both?: boolean }
/** Another colour where some of the fields of a layer come to the surface, from one to another in its list: lips, a nose in the cold. reach: metres over which it fades. */
export interface Ink { from: number; to: number; c: V3; much: number; reach: number }
/** Creases of cloth: ridges stacked along dir, n to the metre, within r of a place. */
export interface Fold { at: V3; dir: V3; r: number; n: number; deep: number; /** How far they slant, in turns for a way round. */ slant: number }
/** What bends: from the bone before to this one, across a plane; r: metres over which it goes from the one to the other. half: the bone that turns half as far. */
export interface Hinge { at: V3; dir: V3; r: number; bone: number; half: number; /** Who takes a part of what stays with the bone before. */ pulls?: Pull[] }
/** Takes a share of the skin around a place along, as a brow or the corner of a mouth does. */
export interface Pull { bone: number; at: V3; r: V3; much: number }
/** The share of the way from the middle of a mouth to its side from which on its lips close. */ export const CORNER = 0.68
/** The lower half of a mouth: skin that lies more than the angle from under a hinge across the head goes with the jaw, as far as it is before that. wide: how far the mouth goes to each side; beyond that the skin between the lips is whole. */
export interface Jaw { bone: number; y: number; z: number; from: number; wide: number; /** Radians over which it goes from the one to the other between the lips, and beside them. */ near: number; far: number; /** Radians by which the lips stand apart in the middle while he is modelled; in the corners they meet. Left out for a muzzle, whose jaw drops as a whole, and for lips that are sewn up. */ gap?: number; /** Metres before the hinge from which on it goes along fully. */ ahead: number; /** What takes a share of what goes with the jaw: the lower lip. */ pulls?: Pull[] }
/** A limb, the trunk or the head: which bones move what belongs to it. line: along its middle, for patterns. */
export interface Chain { root: number; soft: number; hinges: Hinge[]; pulls?: Pull[]; jaw?: Jaw; line: V3[]; front: V3; /** Metres round it. */ girth: number; /** A skirt hides it: trunk and legs. */ hides?: boolean }
/** A part of the space that is made in cells of its own size: within r of c, or of the line from there to e, and beyond d along n. */
export interface Zone { c: V3; e?: V3; r: number; n: V3; d: number }
/** One field, with one surface. */
export interface Layer extends Stuff {
  region: number; blobs: Blob[]; /** Metres of a cell, near by. */ h: number; /** The last degree of detail that still shows it. */ last: number; /** 0 is what no zone has. Left out: all of it. */ zone?: number; /** The zones that count for it, by number. Left out: all. */ among?: number[]
  /** Metres of cells and no more, however far away: what is thin has to stay so. */ most?: number
  dabs?: Dab[]; inks?: Ink[]; folds?: Fold[]; /** How far around a place its shade is looked for, as a share of the usual way. */ sky?: number; /** Hides what lies under it. */ covers?: boolean; /** Is it alike on both sides? */ even: boolean; /** Creases are this colour, times its own. */ deep: V3; rocky?: number
  /** Within these the surface is the inside of a mouth. */ maw?: { at: V3; r: V3; c: V3 }
}
/** Triangles that are there already. */
export interface Patch extends Stuff {
  region: number; pos: Float32Array; nor: Float32Array; idx: Uint32Array; /** The same with fewer triangles, for each further degree of detail. Left out: they are found. */ less?: Uint32Array[]; /** A colour for each corner, times c. */ col?: Float32Array; /** Along and around it, for patterns. */ lie?: Float32Array; /** Its surface for each corner, if it has more than one: rough, metal, glow. */ mat?: Float32Array
  /** All of it goes with one bone; or each corner as the skin near it, or as what it is sewn on, a layer by its number; or all of it as the skin at one place. */ bone?: number; on?: number; root?: V3; /** Bones and shares, four for each corner. */ bones?: Uint8Array; shares?: Float32Array; /** Metres round it, for patterns. */ girth?: number
  last: number; /** Its shade is found out. */ dim: boolean
  /** Metres that it covers what lies before it, as cloth does over a body that moves; and which of its corners are its lining, which gives way to what lies behind it instead. */ near?: number; lining?: [from: number, to: number]
}
/** Something that hangs round his legs, from one height down to another: whatever he wears under it, that is the first so many layers and patches, is so many metres thinner there. */
export interface Cover { layers: number; patches: number; from: number; to: number; thin: number; /** So many layers are left out round its upper edge: one garment ends there and another begins, and whoever bends would show through between them. */ waist: number }
export interface Plan { layers: Layer[]; patches: Patch[]; chains: Chain[]; zones: Zone[]; covers: Cover[]; /** The bone on his other side for each bone; those in the middle are their own. */ mates: Uint8Array; /** The colour of each region, and the number of the one for what has quite another colour than its region: a golden hem stays golden on a coat that is dyed. */ colors: V3[]; trim: number; /** Metres that he is tall. */ tall: number }
/** What the card gets, see dress() in flesh.ts. */
export interface Knit { pos: Float32Array; nor: Int16Array; col: Uint16Array; mat: Uint8Array; lie: Int16Array; dye: Uint8Array; bone: Uint8Array; wei: Uint8Array; region: Uint8Array; idx: Uint16Array | Uint32Array }

/** Cells are so many times as wide in each degree of detail, and so many of the triangles of patches are left. */
const COARSE = [1, 1.9, 3.7], FEWER = [1, 0.4, 0.12]
/** Nothing may be thinner than so many cells to each side, or some of it would fall between them. */ const LEAST = 0.8
/** Metres away from the skin at which it is asked how much is in the way, and how much each counts. */ const SKY = [0.02, 0.4, 0.07, 0.36, 0.2, 0.3]
/** Metres that what lies under a skirt counts as farther from the eye. */ const GIVES = 0.02
/** How the fourth number of a colour says how much nearer than it is something counts, in metres up to a quarter of one: 1 not at all, from there down to 0.5 farther, and from 0.5 to 0 nearer. */
const nearly = (m: number) => m <= 0 ? 1 - Math.min(0.49 /* half would be read as nearer */, -m * 2) : 0.5 - Math.min(0.5, m * 2) - 1e-4
const unit = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (x: number) => { x = unit(x); return x * x * (3 - 2 * x) }, dot = (a: V3, x: number, y: number, z: number) => a[0] * x + a[1] * y + a[2] * z

/** Lists that grow. */
class Bulk<T extends Float32Array | Int16Array | Uint16Array | Uint8Array | Uint32Array> { n = 0; constructor(public a: T) {} room(more: number) { if (this.n + more > this.a.length) { const b = new (this.a.constructor as any)(Math.max(this.n + more, this.a.length * 2)); b.set(this.a); this.a = b } return this.a } }

/** Is a place in a zone? */
const within = ({ c, e, r, n, d }: Zone, x: number, y: number, z: number, more = 0) => {
  if (r + more <= 0 || dot(n, x, y, z) <= d - more) return false; let a = x - c[0], b = y - c[1], q = z - c[2]
  if (e) { const u = e[0] - c[0], v = e[1] - c[1], w = e[2] - c[2], t = unit((a * u + b * v + q * w) / (u * u + v * v + w * w)); a -= u * t; b -= v * t; q -= w * t } return a * a + b * b + q * q < (r + more) ** 2
}

/** What of some fields counts within r metres of a place, found once for every cube of space that is asked about. */
class Near {
  private readonly cubes = new Map<number, { f: Field; l: Int32Array }[]>(); constructor(private readonly of: Field[], private readonly size: number, private readonly r: number) {}
  at(x: number, y: number, z: number) { const { size: s, cubes } = this, a = Math.floor(x / s), b = Math.floor(y / s), c = Math.floor(z / s), key = (a + 512) * 1048576 + (b + 512) * 1024 + c + 512; let q = cubes.get(key); if (!q) cubes.set(key, q = this.of.map((f) => ({ f, l: f.near((a + 0.5) * s, (b + 0.5) * s, (c + 0.5) * s, this.r + s * 0.867) })).filter((x) => x.l.length)); return q }
  /** Metres to the nearest of them, at most r. */ far(x: number, y: number, z: number, r = this.r): number { for (const { f, l } of this.at(x, y, z)) { const v = f.at(x, y, z, l); if (v < r) r = v } return r }
}

/** Which limb a place belongs to: that of the nearest blob. */
function limbAt(f: Field, blobs: readonly Blob[], near: ArrayLike<number>, x: number, y: number, z: number): number { let c = 0, lo = 1e9; for (let j = 0; j < near.length; j++) { const i = near[j]; if (f.carves(i)) continue; const d = f.one(i, x, y, z); if (d < lo) { lo = d; c = blobs[i].bone } } return c }

/** The bones of a place and their shares. */
class Weigher {
  private readonly far: Float64Array; private readonly met: number[] = []; readonly w = new Map<number, number>()
  constructor(private readonly chains: Chain[]) { this.far = new Float64Array(chains.length).fill(1e9) }
  /** near: the blobs that count there. */
  at(f: Field, blobs: readonly Blob[], near: ArrayLike<number>, x: number, y: number, z: number) {
    const { far, met, w, chains } = this; let lo = 1e9; w.clear(); met.length = 0
    for (let j = 0; j < near.length; j++) { const i = near[j]; if (f.carves(i)) continue; const c = blobs[i].bone, d = f.one(i, x, y, z); if (far[c] > 1e8) met.push(c); if (d < far[c]) far[c] = d; if (d < lo) lo = d }
    for (const c of met) { const t = 1 - (far[c] - lo) / chains[c].soft; far[c] = 1e9; if (t > 0) this.along(chains[c], t * t * (3 - 2 * t), x, y, z) }
  }
  private put(bone: number, m: number) { if (m > 1e-4) this.w.set(bone, (this.w.get(bone) ?? 0) + m) }
  private pull(l: Pull[] | undefined, m: number, x: number, y: number, z: number) {
    if (l) for (const p of l) { const a = (x - p.at[0]) / p.r[0], b = (y - p.at[1]) / p.r[1], c = (z - p.at[2]) / p.r[2], d = a * a + b * b + c * c; if (d >= 1) continue; const q = m * p.much * (1 - d) * (1 - d); this.put(p.bone, q); m -= q } return m
  }
  /** Shares out what belongs to a limb among its bones, from its root on. */
  private along(c: Chain, m: number, x: number, y: number, z: number) {
    let bone = c.root; for (const h of c.hinges) {
      const a = ease(0.5 + 0.5 * dot(h.dir, x - h.at[0], y - h.at[1], z - h.at[2]) / h.r); if (a <= 0) break
      const stays = h.half < 0 ? 1 - a : (1 - a) * (1 - a); this.put(bone, this.pull(h.pulls, m * stays, x, y, z)); if (h.half >= 0) this.put(h.half, 2 * m * a * (1 - a)); m *= h.half < 0 ? a : a * a; bone = h.bone; if (m < 1e-4) return
    }
    const { jaw: j } = c; if (j) { // how far under the line of the mouth, as seen from the hinge
      const dz = z - j.z, a = Math.atan2(j.y - y, Math.max(1e-4, dz)) - j.from, u = Math.abs(x) / j.wide, s = j.gap ? ease((u - CORNER) / (1 - CORNER)) : ease((u - 0.9) / 0.5)
      // Between open lips from the one to the other at once; in their corners, which are half way between them, and beside the mouth its skin is pushed together.
      const sharp = ease(0.5 + a / (2 * (j.gap ? 0.01 + 0.26 * j.gap * (1 - s) : j.near + (j.far - j.near) * s))), q = m * (j.gap ? (1 - s) * sharp + s * ease(0.5 + a / (2 * j.far)) : sharp) * ease(dz / j.ahead); this.put(j.bone, this.pull(j.pulls, q, x, y, z)); m -= q
    }
    this.put(bone, this.pull(c.pulls, m, x, y, z))
  }
  /** The four that count most, as shares of 255. */
  write(bone: Uint8Array, wei: Uint8Array, o: number) {
    const top = [...this.w].sort((a, b) => b[1] - a[1]).slice(0, 4); let s = 0, left = 255; for (const t of top) s += t[1]
    top.forEach((t, i) => { const q = i === top.length - 1 ? left : Math.min(left, Math.round(t[1] / s * 255)); left -= q; bone[o + i] = t[0]; wei[o + i] = q })
  }
}

/** How far along a limb a place is, in metres, and how far round it: in turns from its front, once cut behind and once in front, so that a pattern has no seam. */
function lieOf(c: Chain, x: number, y: number, z: number, out: Float64Array) {
  let best = 1e9, run = 0; for (let i = 0; i + 1 < c.line.length; i++) {
    const a = c.line[i], b = c.line[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], l = Math.hypot(ux, uy, uz), t = ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (l * l), s = i ? Math.max(0, t) : t, q = i + 2 < c.line.length ? Math.min(1, s) : s, px = x - a[0] - ux * q, py = y - a[1] - uy * q, pz = z - a[2] - uz * q, d = px * px + py * py + pz * pz
    if (d < best) { best = d; const f = c.front, k = (f[0] * ux + f[1] * uy + f[2] * uz) / (l * l), fx = f[0] - ux * k, fy = f[1] - uy * k, fz = f[2] - uz * k, sx = (uy * fz - uz * fy) / l, sy = (uz * fx - ux * fz) / l, sz = (ux * fy - uy * fx) / l, turn = Math.atan2(px * sx + py * sy + pz * sz, px * fx + py * fy + pz * fz) / (2 * Math.PI); out[0] = run + q * l; out[1] = turn; out[2] = turn < 0 ? turn + 0.5 : turn - 0.5 } run += l
  }
}
/** Metres that the folds lift the cloth at a place. */
function lift(folds: Fold[], x: number, y: number, z: number): number {
  let s = 0; for (const f of folds) {
    const dx = x - f.at[0], dy = y - f.at[1], dz = z - f.at[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) / f.r; if (d >= 1) continue
    const a = f.dir, along = dx * a[0] + dy * a[1] + dz * a[2], round = Math.atan2(dx - a[0] * along, dz - a[2] * along) / 6.2832, w = 0.6 * noise3(x * 7 + 3, y * 7, z * 7 + f.n), t = along * f.n + round * f.slant + w, c = 0.5 + 0.5 * Math.cos(t * 6.2832); s += f.deep * (1 - d * d) * (c * c * (0.75 + noise3(x * 5, y * 5 + 9, z * 5)) - 0.35)
  } return s
}

/** Something worn as it would be if all its openings were wider and its ends higher: what lies under that is never seen, whoever bends. */
const shorter = (b: Blob, m: number): Blob => b.carve ? { ...b, r: b.r.map((r) => r + m) } : b.cut ? { ...b, cut: [b.cut[0] + m, b.cut[1]] } : b

/** One more whenever something else comes out of the same plan: browsers keep what was made. */ export const EDITION = 6
/** Degrees of detail. */ export const LEVELS = COARSE.length
/** Makes one degree of detail: 0 is the finest. */
export function knit(plan: Plan, level: number): Knit {
  const { chains, zones, tall } = plan, layers = plan.layers.filter((l) => level <= l.last), k = COARSE[level], big = tall / 1.78, cell = layers.map((l) => Math.min(l.h * k * big, l.most ?? 1)), blobsOf = layers.map((l) => level ? l.blobs.filter((b) => !b.fine) : l.blobs), fields = layers.map((l, i) => new Field(blobsOf[i], cell[i] * LEAST, l.rocky)), covers = layers.map((l, i) => l.covers && !l.zone ? i : -1).filter((i) => i >= 0)
  const pos = new Bulk(new Float32Array(3e4)), nor = new Bulk(new Int16Array(4e4)), col = new Bulk(new Uint16Array(4e4)), mat = new Bulk(new Uint8Array(4e4)), lie = new Bulk(new Int16Array(4e4)), dye = new Bulk(new Uint8Array(4e4)), bone = new Bulk(new Uint8Array(4e4)), wei = new Bulk(new Uint8Array(4e4)), region = new Bulk(new Uint8Array(1e4)), idx = new Bulk(new Uint32Array(6e4)), weigher = new Weigher(chains), L = new Float64Array(3)
  let count = 0
  /** Of the fields that hold him together each is one: the same skin made in several zones shades itself once. */
  const solid = fields.filter((_, i) => !layers[i].zone), close = new Near(solid, 0.06 * big, 0.08 * big), wide = new Near(solid, 0.12 * big, 0.21 * big), over = covers.map((i) => new Near([new Field(blobsOf[i].map((b) => shorter(b, 0.032 * big)), cell[i] * LEAST)], 0.08 * big, 0.01 * big)), shade = (x: number, y: number, z: number, a: number, b: number, c: number, share = 1) => {
    let ao = 0; for (let q = 0; q < SKY.length; q += 2) { const r = SKY[q] * share * big + (q ? 0 : 0.003), X = x + a * r, Y = y + b * r, Z = z + c * r, d = (r > 0.08 * big ? wide : close).far(X, Y, Z, r); ao += SKY[q + 1] * Math.min(1, Math.max(0, r - d) / r) } return unit(1 - ao)
  }
  const fours = [nor, col, mat, lie, dye, bone, wei], add = (n: number) => { pos.room(n * 3); pos.n += n * 3; for (const b of fours) { b.room(n * 4); b.n += n * 4 } region.room(n); region.n += n }
  /** The same corner on his other side. */
  const twin = (a: number, b: number) => { for (let i = 0; i < 3; i++) pos.a[b * 3 + i] = pos.a[a * 3 + i]; for (const l of fours) for (let i = 0; i < 4; i++) l.a[b * 4 + i] = l.a[a * 4 + i]; pos.a[b * 3] *= -1; nor.a[b * 4] *= -1; lie.a[b * 4 + 1] *= -1; lie.a[b * 4 + 2] *= -1; for (let i = 0; i < 4; i++) bone.a[b * 4 + i] = plan.mates[bone.a[a * 4 + i]]; region.a[b] = region.a[a] }
  const put = (v: number, s: Stuff, girth: number, r: number, x: number, y: number, z: number, a: number, b: number, c: number) => {
    pos.a[v * 3] = x; pos.a[v * 3 + 1] = y; pos.a[v * 3 + 2] = z; nor.a[v * 4] = a * 32767; nor.a[v * 4 + 1] = b * 32767; nor.a[v * 4 + 2] = c * 32767; mat.a[v * 4] = unit(s.rough) * 255; mat.a[v * 4 + 1] = unit(s.metal) * 255; mat.a[v * 4 + 2] = unit(s.glow / 4) * 255; mat.a[v * 4 + 3] = s.stuff
    for (let i = 0; i < 3; i++) dye.a[v * 4 + i] = Math.sqrt(unit(s.d[i])) * 255; const print = s.stuff >> 4; dye.a[v * 4 + 3] = unit(print ? s.size * 2 : s.much) * 255; region.a[v] = r; lie.a[v * 4] = Math.max(-1, Math.min(1, print ? L[0] / s.size / 64 : L[0] / 4)) * 32767; lie.a[v * 4 + 1] = L[1] * 32767; lie.a[v * 4 + 2] = L[2] * 32767
    lie.a[v * 4 + 3] = Math.min(255, s.stuff === 1 ? s.size : girth ? Math.max(2, Math.round(girth / (print ? s.size : 0.0095) / 2) * 2) : 0) * 128
  }
  const paint = (v: number, r: number, g: number, b: number, near = 0) => { col.a[v * 4] = unit(r) * 65535; col.a[v * 4 + 1] = unit(g) * 65535; col.a[v * 4 + 2] = unit(b) * 65535; col.a[v * 4 + 3] = unit(nearly(near)) * 65535 }
  /** How far something lies under a skirt, from 0 at the hem to 1 a hand above it: so much thinner it is there, where nobody sees that, and so much it gives way to the cloth over it wherever that is pressed to it. */
  const under = (x: number, y: number, is: (c: Cover) => boolean) => { let best = 0, thin = 0; if (Math.abs(x) < 0.34 * big /* not what is on his arms */) for (const c of plan.covers) if (y < c.from && is(c)) { const s = ease((y - c.to) / (0.16 * big)) * ease((c.from - y) / (0.06 * big) - 1.2 /* at the waist one looks in from above */); best = Math.max(best, s); thin = Math.max(thin, c.thin * s) } hid = best; return thin }; let hid = 0

  /** Which region a corner of a colour belongs to. */
  const partOf = (r: number, c: number, d: number, e: number) => { const b = plan.colors[r], x = (c + 0.01) / (b[0] + 0.01), y = (d + 0.01) / (b[1] + 0.01), z = (e + 0.01) / (b[2] + 0.01), hi = Math.max(x, y, z); return hi > 1.9 || hi > 2.1 * Math.min(x, y, z) ? plan.trim : r }

  layers.forEach((l, li) => {
    const at = plan.layers.indexOf(l), f = fields[li], blobs = blobsOf[li], h = cell[li], own = l.zone, zone = own ? zones[own - 1] : undefined, half = l.even && !(zone && zone.c[0]) /* a hand is not alike on both sides */, among = own === undefined ? [] : l.among ?? zones.map((_, i) => i + 1), zoneOf = (x: number, y: number, z: number) => among.find((i) => within(zones[i - 1], x, y, z)) ?? 0
    const s = hide(f, blobs, h, half, own === undefined ? undefined : zone ? { c: zone.c, e: zone.e, r: zone.r, wants: (x, y, z, r) => within(zone, x, y, z, r + h) } : { wants: (x, y, z, r) => !among.some((i) => within(zones[i - 1], x, y, z, -r - h)) })
    const { n, at: Q, way: N, near, quads, seam } = s, slot = new Int32Array(n * 2).fill(-1), gone = new Uint8Array(n), mine = own === undefined ? undefined : new Uint8Array(n)
    for (let v = 0; v < n; v++) {
      const x = Q[v * 3], y = Q[v * 3 + 1], z = Q[v * 3 + 2]; if (mine) mine[v] = +(zoneOf(x, y, z) === own)
      if (mine && !mine[v]) { const d = h * 0.12; Q[v * 3] -= N[v * 3] * d; Q[v * 3 + 1] -= N[v * 3 + 1] * d; Q[v * 3 + 2] -= N[v * 3 + 2] * d } // beyond its own zone it goes under the skin of the next one
      for (let c = 0; c < covers.length; c++) if (covers[c] > li && over[c].far(x, y, z) < -0.0045 * big) { gone[v] = 1; break }
      if (!gone[v]) for (const c of plan.covers) if (li < c.waist && y > c.from - 0.075 * big && y < c.from + 0.06 * big && chains[limbAt(f, blobs, near[v], x, y, z)].hides) gone[v] = 1
    }
    if (l.folds) { // the cloth is lifted, and faces another way there
      const e = h * 0.4, P = Q.slice(); for (let v = 0; v < n; v++) {
        const o = v * 3, x = P[o], y = P[o + 1], z = P[o + 2], d = lift(l.folds, x, y, z), a = N[o], b = N[o + 1], c = N[o + 2]; if (!d && !lift(l.folds, x + e, y, z)) continue
        const gx = (lift(l.folds, x + e, y, z) - d) / e, gy = (lift(l.folds, x, y + e, z) - d) / e, gz = (lift(l.folds, x, y, z + e) - d) / e, g = gx * a + gy * b + gz * c; let p = a - gx + g * a, q = b - gy + g * b, r = c - gz + g * c; const m = 1 / Math.hypot(p, q, r); p *= m; q *= m; r *= m
        if (seam[v]) { const w = 1 / (Math.hypot(q, r) || 1); p = 0; q *= w; r *= w } Q[o] = seam[v] ? 0 : x + a * d; Q[o + 1] = y + b * d; Q[o + 2] = z + c * d; N[o] = p; N[o + 1] = q; N[o + 2] = r
      }
    }
    const keep = (a: number, b: number, c: number) => !(gone[a] && gone[b] && gone[c]) && (!mine || mine[a] || mine[b] || mine[c]), corner = (v: number, side: 0 | 1) => {
      if (side && seam[v]) side = 0; const q = v * 2 + side; if (slot[q] >= 0) return slot[q]; if (side) { const from = corner(v, 0), w = slot[q] = count++; add(1); twin(from, w); return w } const w = slot[q] = count++; add(1)
      const x = Q[v * 3], y = Q[v * 3 + 1], z = Q[v * 3 + 2], a = N[v * 3], b = N[v * 3 + 1], c = N[v * 3 + 2], by = near[v], c0 = limbAt(f, blobs, by, x, y, z)
      weigher.at(f, blobs, by, x, y, z); weigher.write(bone.a, wei.a, w * 4); lieOf(chains[c0], x, y, z, L)
      put(w, l, chains[c0].girth, l.region, x, y, z, a, b, c); let [r, g, bl] = l.c; if (l.dabs) for (const p of l.dabs) { const px = p.both ? Math.abs(x) : x, d = Math.hypot((px - p.at[0]) / p.r[0], (y - p.at[1]) / p.r[1], (z - p.at[2]) / p.r[2]); if (d >= 1) continue; const t = p.much * ease((1 - d) / Math.max(0.01, p.soft)); r += (p.c[0] - r) * t; g += (p.c[1] - g) * t; bl += (p.c[2] - bl) * t }
      if (l.inks) for (const p of l.inks) { let d = 1e9; for (let i = p.from; i < p.to; i++) d = Math.min(d, f.one(i, x, y, z)); if (d >= p.reach) continue; const t = p.much * ease(1 - d / p.reach); r += (p.c[0] - r) * t; g += (p.c[1] - g) * t; bl += (p.c[2] - bl) * t }
      if (l.maw) { const p = l.maw, d = Math.hypot((x - p.at[0]) / p.r[0], (y - p.at[1]) / p.r[1], (z - p.at[2]) / p.r[2]), t = ease((1.06 - d) / 0.12); r += (p.c[0] - r) * t; g += (p.c[1] - g) * t; bl += (p.c[2] - bl) * t }
      region.a[w] = partOf(l.region, r, g, bl); const o = shade(x, y, z, a, b, c, l.sky); let gives = 0; if (chains[c0].hides) { const thin = under(0 /* a leg, however far out the thighs of a giant are */, y, (q) => at < q.layers); if (hid) { pos.a[w * 3] -= a * thin; pos.a[w * 3 + 1] -= b * thin; pos.a[w * 3 + 2] -= c * thin; gives = -GIVES * big * hid } }
      paint(w, r * (o + (1 - o) * l.deep[0]), g * (o + (1 - o) * l.deep[1]), bl * (o + (1 - o) * l.deep[2]), gives); return w
    }
    const far = (a: number, b: number) => (Q[a * 3] - Q[b * 3]) ** 2 + (Q[a * 3 + 1] - Q[b * 3 + 1]) ** 2 + (Q[a * 3 + 2] - Q[b * 3 + 2]) ** 2, tri = (a: number, b: number, c: number) => {
      if (!keep(a, b, c)) return; idx.room(6); const i = idx.a; let o = idx.n; i[o++] = corner(a, 0); i[o++] = corner(b, 0); i[o++] = corner(c, 0); if (half) { i[o++] = corner(a, 1); i[o++] = corner(c, 1); i[o++] = corner(b, 1) } idx.n = o
    }
    for (let i = 0; i < quads.length; i += 4) { const a = quads[i], b = quads[i + 1], c = quads[i + 2], d = quads[i + 3]; if (far(a, c) <= far(b, d)) { tri(a, b, c); tri(a, c, d) } else { tri(a, b, d); tri(b, c, d) } }
  })

  const everywhere = fields.map((f) => Array.from({ length: f.n }, (_, i) => i)); for (const [pi, p] of plan.patches.entries()) {
    if (level > p.last) continue; let ix = level && p.less?.[level - 1] || p.idx; if (level && !p.less && ix.length > 90 && M.supported) { const [out] = M.simplify(ix, p.pos, 3, Math.floor(ix.length * FEWER[level] / 3) * 3, 1, ['Prune']); ix = out }
    const to = new Int32Array(p.pos.length / 3).fill(-1), on = Math.max(0, p.on === undefined ? 0 : layers.indexOf(plan.layers[p.on])), f = fields[on], blobs = blobsOf[on], all = everywhere[on]; L.fill(0); if (p.root) weigher.at(f, blobs, all, ...p.root)
    idx.room(ix.length); for (let i = 0; i < ix.length; i++) {
      const v = ix[i]; if (to[v] < 0) {
        const w = to[v] = count++; add(1); const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2], a = p.nor[v * 3], b = p.nor[v * 3 + 1], c = p.nor[v * 3 + 2]
        if (p.bones) { let left = 255; for (let q = 3; q >= 0; q--) { const s = q ? Math.min(left, Math.round(p.shares![v * 4 + q] * 255)) : left; bone.a[w * 4 + q] = p.bones[v * 4 + q]; wei.a[w * 4 + q] = s; left -= s } } else if (p.bone !== undefined) { bone.a[w * 4] = p.bone; wei.a[w * 4] = 255 } else { if (!p.root) weigher.at(f, blobs, all, x, y, z); weigher.write(bone.a, wei.a, w * 4) }
        const thin = under(x, y, (q) => pi < q.patches), t = p.lining ? 0 : thin /* a skirt under a coat keeps its width */; if (p.lie) { L[0] = p.lie[v * 3]; L[1] = p.lie[v * 3 + 1]; L[2] = p.lie[v * 3 + 2] } put(w, p.mat ? { ...p, rough: p.mat[v * 3], metal: p.mat[v * 3 + 1], glow: p.mat[v * 3 + 2] } : p, p.girth ?? 0, p.region, x - a * t, y - b * t, z - c * t, a, b, c); const o = p.dim ? 0.25 + 0.75 * shade(x, y, z, a, b, c) : 1, q = p.col
        region.a[w] = partOf(p.region, p.c[0] * (q ? q[v * 3] : 1), p.c[1] * (q ? q[v * 3 + 1] : 1), p.c[2] * (q ? q[v * 3 + 2] : 1)); paint(w, p.c[0] * o * (q ? q[v * 3] : 1), p.c[1] * o * (q ? q[v * 3 + 1] : 1), p.c[2] * o * (q ? q[v * 3 + 2] : 1), p.lining && v >= p.lining[0] && v < p.lining[1] ? -(p.near ?? 0) - 0.005 * big : (p.near ?? 0) - GIVES * big * hid)
      } idx.a[idx.n++] = to[v]
    }
  }
  const cut = <T extends Float32Array | Int16Array | Uint16Array | Uint8Array | Uint32Array>(b: Bulk<T>) => b.a.slice(0, b.n) as T
  return { pos: cut(pos), nor: cut(nor), col: cut(col), mat: cut(mat), lie: cut(lie), dye: cut(dye), bone: cut(bone), wei: cut(wei), region: cut(region), idx: count > 65535 ? cut(idx) : Uint16Array.from(idx.a.subarray(0, idx.n)) }
}
/** Points on the outside of a body, with their bones: how far his soles, hands, back and hat reach is known from them long before he is knitted. */
export function outline(plan: Plan): Pick<Knit, 'pos' | 'bone' | 'wei'> {
  const pos: number[] = [], bone: number[] = [], wei: number[] = [], weigher = new Weigher(plan.chains), b4 = new Uint8Array(4), w4 = new Uint8Array(4), put = (x: number, y: number, z: number) => { b4.fill(0); w4.fill(0); weigher.write(b4, w4, 0); pos.push(x, y, z); bone.push(...b4); wei.push(...w4) }
  const soft = Math.max(...plan.chains.map((c) => c.soft)) + 0.004; for (const l of plan.layers) { if (l.zone) continue; const f = new Field(l.blobs); l.blobs.forEach((b, i) => { // from outside towards the middle of each blob, until it is met
    if (b.carve || b.fine) return; const small = f.reach[i] < 0.04 * plan.tall / 1.78 // of a finger six sides are enough
    for (const c of b.to ? [b.at, b.to] : [b.at]) for (let q = 0; q < 26; q++) { const n = q < 13 ? q : q + 1, X = n % 3 - 1, Y = Math.floor(n / 3) % 3 - 1, Z = Math.floor(n / 9) - 1, m = 1 / Math.hypot(X, Y, Z); if (small && m < 1) continue; let t = f.reach[i] + 0.02; let v = 1; for (let k = 0; k < 24 && Math.abs(v) > 5e-4; k++) t -= v = f.one(i, c[0] + X * m * t, c[1] + Y * m * t, c[2] + Z * m * t); if (Math.abs(v) > 3e-3) continue; const x = c[0] + X * m * t, y = c[1] + Y * m * t, z = c[2] + Z * m * t; const by = f.near(x, y, z, soft) /* asking all of them would take ten times as long */; if (f.at(x, y, z, by) < -0.004) continue; weigher.at(f, l.blobs, by, x, y, z); put(x, y, z) }
  }) }
  for (const p of plan.patches) { const n = p.pos.length / 3, step = Math.max(1, Math.floor(n / 160)); if (p.last < 1) continue; for (let v = 0; v < n; v += step) { let left = 255; const at = [0, 1, 2, 3].map((q) => p.bones ? p.bones[v * 4 + q] : q ? 0 : p.bone ?? -1), s = [3, 2, 1, 0].map((q) => { const x = p.bones ? q ? Math.min(left, Math.round(p.shares![v * 4 + q] * 255)) : left : q ? 0 : 255; left -= x; return x }).reverse(); if (at[0] < 0) continue; pos.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]); bone.push(...at); wei.push(...s) } }
  return { pos: Float32Array.from(pos), bone: Uint8Array.from(bone), wei: Uint8Array.from(wei) }
}
