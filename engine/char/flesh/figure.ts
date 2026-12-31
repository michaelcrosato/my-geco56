// Somebody taking shape: his bones, the limbs that they move, and the list of all that is to be knitted. The parts (flesh.ts, face.ts, hair.ts,
// wear.ts …) add their fields and triangles here; what each needs to know of the others stands here as well: how wide he is, where his skin is.
import { Color } from 'three'
import { toColor, type Tint } from '../../core/math'
import { Field, march, type Blob, type V3 } from '../creature-mesh'
import { Frame, type Numbers } from './frame'
import type { Shared } from './cloth'
import type { Chain, Cover, Hinge, Layer, Patch, Plan, Pull, Stuff, Zone } from './knit'

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], size = (a: V3) => Math.hypot(a[0], a[1], a[2]), unit = (a: V3): V3 => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, flip = (a: V3): V3 => [-a[0], a[1], a[2]]
/** The limbs by number. Fingers follow: five for each hand from FINGER on, the left hand first. */
export const TRUNK = 0, HEAD = 1, ARM = [2, 3], LEG = [4, 5], FINGER = 6
/** The zone of the left arm, by number; that of the right one and that of both legs follow. */ export const LIMBS = 6
export const SIDES = ['l', 'r'] as const, sign = (s: 0 | 1) => s ? -1 : 1
/** A rod inside of him that holds a cape off: from a place that goes with one bone to one that goes with another, and how thick it is at each, with all he wears. */
export interface Prop { a: [bone: string, at: V3]; b: [bone: string, at: V3]; r: number; s: number }
/** A sheet or a strand that swings: its pins row by row (numbers of bones), and the bone that holds it. */
export interface Drape { on: string; cols: number; rows: number; closed: boolean; pins: number[]; /** Where each column hangs from. */ top: V3[]; /** How soon it comes back to its shape, 1 as heavy cloth. */ stiff: number; /** Legs push it. */ legs?: boolean; /** It hangs down his back and never comes before it. */ back?: boolean; /** Metres that its folds are deep, for cloth: where it lies on the ground none of them goes in. */ deep: number; /** Who else holds the upper edge, for each column. */ shared?: ReturnType<Shared>[] }
const _c = new Color()
/** A colour as light. */ export const light = (c: Tint): V3 => { toColor(c, _c); return [_c.r, _c.g, _c.b] }
export const shade = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k], blend = (a: V3, b: V3, k: number): V3 => mix(a, b, k)

/** Several things one over the other. The outermost counts, and none melts into the next: in one field they would swell each other by a finger's breadth. */
class Nest extends Field {
  constructor(private readonly parts: Field[]) { super([]) }
  override at(x: number, y: number, z: number): number { let v = 1e3; for (const p of this.parts) v = Math.min(v, p.at(x, y, z, p.all)); return v }
  override slope(x: number, y: number, z: number, _list: ArrayLike<number>, g: Float64Array, e: number): number { let best = this.parts[0], v = 1e3; for (const p of this.parts) { const w = p.at(x, y, z, p.all); if (w < v) { v = w; best = p } } return best.slope(x, y, z, best.all, g, e) }
}
export class Figure {
  readonly layers: Layer[] = []; readonly patches: Patch[] = []; readonly chains: Chain[] = []; readonly zones: Zone[] = []; readonly covers: Cover[] = []; readonly drapes: Drape[] = []; /** Bones of wings, which beat. */ readonly wings: number[] = []; /** Kinds of his feet, left and right; nothing where he wears shoes. */ feet: (string | undefined)[] = []
  /** What holds a cape off his back, and what holds a skirt off his hips. */ props: Prop[] = []; hips?: Prop; /** Metres of cloth on his legs, and on his arms. */ over = 0; sleeves = 0; /** How thick his boots are round the shin, from its middle. */ shaft = 0; /** How wide a skirt is at his hips and at its hem, and how far below his hips that is. */ skirt?: [number, number, number]; /** All of his flesh, and that of trunk and limbs alone. */ skin: Blob[] = []; limbs0: Blob[] = []
  /** What can have another colour, by name, and which that is now. */ readonly regions: string[] = []; readonly colors: Record<string, V3> = {}
  /** Metres that 1 of somebody grown is for him, for the size of his head, and how thick his limbs are. */ readonly k: number; readonly K: number; readonly t: number
  constructor(readonly frame: Frame, readonly n: Numbers) { this.k = frame.k; this.K = frame.K; this.t = frame.k * n.thick * (1 + 0.45 * (n.fat - 0.22) + 0.16 * (n.muscle - 0.35)); this.limbs() }
  at(bone: string) { return this.frame.at(bone) } bone(name: string) { return this.frame.no(name) }
  /** The number of something that can have a colour of its own. */
  region(name: string, c: V3) { let i = this.regions.indexOf(name); if (i < 0) { i = this.regions.push(name) - 1; this.colors[name] = c } return i }
  /** Which bones move what. */
  private limbs() {
    const { frame: F, k, K, t } = this, at = (n: string) => F.at(n), no = (n: string) => F.no(n), half = (of: string) => F.add({ name: `${of}_half`, up: '', at: [0, 0, 0], half: of }), way = (a: string, b: string) => unit(sub(at(b), at(a)))
    const spine = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'], clavicles: Pull[] = SIDES.map((s, i) => ({ bone: no(`clavicle_${s}`), at: add(at(`upperarm_${s}`), [-0.03 * k * sign(i as 0 | 1), 0.01 * k, 0]), r: [0.13 * k, 0.13 * k, 0.14 * k], much: 0.85 }))
    const up: Hinge[] = spine.slice(1).map((n, i) => { const a = at(spine[i]), b = at(n), mid = i === 4 ? add(b, [0, 0.004 * k, 0]) : b; return { at: mid, dir: unit(sub(b, a)), r: i === 4 ? 0.022 * k : i === 3 ? 0.035 * k : 0.075 * k, bone: no(n), half: -1, pulls: i >= 3 ? clavicles : undefined } })
    this.chains.push({ root: no('pelvis'), soft: 0.05 * k, hinges: up, line: [add(at('pelvis'), [0, -1, 0]), at('pelvis'), at('spine_02'), at('neck_01'), at('head')], front: [0, 0, 1], girth: 0.92 * k, hides: true })
    this.chains.push({ root: no('head'), soft: 0.02 * K, hinges: [], line: [at('head'), add(at('head'), [0, 0.2 * K, 0])], front: [0, 0, 1], pulls: [], girth: 0.56 * K })
    for (const i of [0, 1] as const) {
      const s = SIDES[i], sh = at(`upperarm_${s}`), el = at(`lowerarm_${s}`), wr = at(`hand_${s}`), tw = F.add({ name: `lowerarm_twist_${s}`, up: '', at: [0, 0, 0], twist: `hand_${s}` }), a = way(`upperarm_${s}`, `lowerarm_${s}`), b = way(`lowerarm_${s}`, `hand_${s}`)
      this.chains.push({ root: no(`clavicle_${s}`), soft: 0.055 * k, line: [sh, el, wr, add(wr, b, 0.1 * k)], front: [0, 0, 1], girth: 0.31 * t, hinges: [
        { at: add(sh, a, 0.012 * k), dir: unit(add(a, [sign(i) * 0.5, 0, 0])), r: 0.075 * k, bone: no(`upperarm_${s}`), half: half(`upperarm_${s}`) }, { at: el, dir: unit(add(a, b)), r: 0.05 * t, bone: no(`lowerarm_${s}`), half: half(`lowerarm_${s}`) },
        { at: mix(el, wr, 0.6), dir: b, r: 0.09 * k, bone: tw, half: -1 }, { at: wr, dir: b, r: 0.026 * k, bone: no(`hand_${s}`), half: -1 }] })
    }
    for (const i of [0, 1] as const) {
      const s = SIDES[i], hi = at(`thigh_${s}`), kn = at(`calf_${s}`), an = at(`foot_${s}`), ba = at(`ball_${s}`), a = way(`thigh_${s}`, `calf_${s}`), b = way(`calf_${s}`, `foot_${s}`)
      this.chains.push({ root: no('pelvis'), soft: 0.05 * k, line: [hi, kn, an], front: [0, 0, 1], girth: 0.45 * t, hides: true, hinges: [
        { at: add(hi, a, 0.02 * k), dir: unit([sign(i) * 0.5, -0.8, 0]), r: 0.1 * k, bone: no(`thigh_${s}`), half: half(`thigh_${s}`) }, { at: kn, dir: unit(add(a, b)), r: 0.066 * t, bone: no(`calf_${s}`), half: half(`calf_${s}`) },
        { at: add(an, [0, 0.012 * k, 0.004 * k]), dir: unit([0, -0.8, 0.55]), r: 0.036 * k, bone: no(`foot_${s}`), half: -1 }, { at: ba, dir: [0, 0, 1], r: 0.026 * k * this.n.feet, bone: no(`ball_${s}`), half: -1 }] })
    }
    for (const s of SIDES) for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      const p = [1, 2, 3].map((j) => at(`${f}_0${j}_${s}`)), tip = add(p[2], unit(sub(p[2], p[1])), 0.024 * k * this.n.hands), way = [unit(sub(p[1], p[0])), unit(sub(p[2], p[1])), unit(sub(p[2], p[1]))]
      this.chains.push({ root: no(`hand_${s}`), soft: 0.011 * k * this.n.hands, line: [...p, tip], front: [0, 0, 1], girth: 0.06 * k, hinges: p.map((q, j) => ({ at: q, dir: way[j], r: (j ? 0.0085 : 0.012) * k * this.n.hands, bone: no(`${f}_0${j + 1}_${s}`), half: -1 })) })
    }
  }
  /** One more limb of a kind of its own, with one bone or several in a row. */
  chain(c: Chain) { return this.chains.push(c) - 1 }
  /** Where a line from a place meets the skin of a field, or the place itself. */
  meet(blobs: Blob[], from: V3, dir: V3, far = 2 * this.n.tall): V3 | null { return march(this.field(blobs), from, dir, far) }
  private fields = new WeakMap<Blob[], Field>(); private nests = new WeakMap<Blob[], Field>()
  field(blobs: Blob[]): Field { let f = this.nests.get(blobs) ?? this.fields.get(blobs); if (!f || f.n && f.n !== blobs.length) this.fields.set(blobs, f = new Field(blobs)); return f }
  /** Garments one over the other, as one list. */ nest(lists: Blob[][]): Blob[] { const all = lists.flat(); this.nests.set(all, new Nest(lists.map((l) => this.field(l)))); return all }
  layer(l: Wanted) { this.layers.push({ ...PLAIN, deep: [0.3, 0.2, 0.26], last: 2, ...l }) }
  /** The same for what reaches along his limbs. arms, legs: metres from its middle to its skin where it is thinnest: if cells are too wide for that, these limbs are made in finer ones, near by and far away. zones: those it is made in already. */
  along(l: Wanted, { arms = 9, legs = 9 }: { arms?: number; legs?: number }, zones: number[] = []) {
    const big = this.n.tall / 1.78, slim = [arms, arms, legs].flatMap((r, i) => r < 1.15 * l.h * big ? [{ zone: LIMBS + i, h: Math.max(0.0036, 0.72 * r / big), most: Math.max(1.2 * r, 0.013 * big) }] : []), among = [...zones, ...slim.map((x) => x.zone)]
    this.layer(among.length ? { ...l, zone: 0, among } : l); for (const x of slim) this.layer({ ...l, ...x, among }); return among
  }
  patch(p: Omit<Patch, keyof Stuff | 'dim' | 'last'> & Partial<Stuff> & { dim?: boolean; last?: number }) { this.patches.push({ ...PLAIN, last: 2, dim: true, ...p }) }
  plan(): Plan { const trim = this.region('trim', [0.6, 0.6, 0.6]), { list } = this.frame, other = (n: string) => n.replace(/_(l|r)(?=_|$)/, (_, s) => s === 'l' ? '_r' : '_l'); return { layers: this.layers, patches: this.patches, chains: this.chains, zones: this.zones, covers: this.covers, tall: this.n.tall, trim, colors: this.regions.map((r) => this.colors[r]), mates: Uint8Array.from(list, (j, i) => { const n = other(j.name); return this.frame.has(n) ? this.frame.no(n) : i }) } }
}
type Wanted = Omit<Layer, keyof Stuff | 'deep' | 'last'> & Partial<Stuff> & { deep?: V3; last?: number }
export const PLAIN: Stuff = { c: [0.6, 0.6, 0.6], rough: 0.8, metal: 0, glow: 0, stuff: 0, d: [0.5, 0.5, 0.5], much: 0, size: 0.03 }
export type { Blob, V3 }
