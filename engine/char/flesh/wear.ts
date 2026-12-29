// Clothes. What lies close to the body is a field like the flesh, a little wider, so it bends with it and has folds where cloth is pressed
// together; what hangs is a sheet; what is sewn on are bands and buttons. Each garment goes over all that he wears already.
import { PATTERNS, STUFF } from './look'
import { Field, type Blob, type V3 } from '../creature-mesh'
import { band, cuff, girth, gripOf, onto, pinned, rowsOf, sheet, type Grip, type Spot } from './cloth'
import { add, ARM, LEG, mix, shade, sign, SIDES, size, sub, TRUNK, unit, type Figure } from './figure'
import { Heap } from './hair'
import type { Fold, Stuff } from './knit'
import { arm, ball, leg, limb, trunk } from './limbs'

/** One piece of clothing as it is made: all colours are light, all lengths shares of the usual ones. */
export interface Cloth { c: V3; d: V3; stuff: string; pattern?: string; /** Metres of a repeat of the pattern. */ size: number; trim?: V3; /** 0 to 1. */ folds: number; /** How much wider than the skin, 1 is the usual. */ wide: number }
/** How much wider than his skin he is by now at the trunk, the arms and the legs, in metres, and down to where. */
export interface Over { trunk: number; arms: number; legs: number }
const DEEP: V3 = [0.34, 0.27, 0.36], ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) }

export class Wardrobe {
  readonly over: Over = { trunk: 0, arms: 0, legs: 0 }; /** Metres that plates stand off all of that. */ plates = 0; /** The outermost cloth round the trunk, or his skin. */ outer: Blob[]; /** The outermost round the legs. */ low: Blob[]
  readonly k: number; /** All that he has on, his skin first. */ private readonly worn: Blob[][]
  constructor(readonly f: Figure, skin: Blob[]) { this.outer = skin; this.low = skin; this.k = f.k; this.worn = [skin] }
  /** Heights: 0 the seat, 1 the waist, 2 the armpits; below 0 down to the ground at -1. */
  high(t: number) { const { f } = this, P = f.at('pelvis')[1], W = f.at('spine_01')[1] + 0.02 * f.k, A = f.at('spine_03')[1] + 0.06 * f.k; return t < 0 ? P * (1 + t) : t < 1 ? P - 0.02 * f.k + (W - P + 0.02 * f.k) * t : W + (A - W) * (t - 1) }
  /** What a cloth is for the card. */ look(o: Cloth, region: string): Stuff & { region: number } { const s = STUFF[o.stuff], p = o.pattern ? PATTERNS[o.pattern] ?? 0 : 0; return { region: this.f.region(region, o.c), c: o.c, d: o.d, rough: s.rough, metal: s.metal, glow: 0, stuff: s.id | p << 4, much: o.pattern ? 1 : 0, size: o.size } }
  /** Of what he wears, that round the trunk and the legs: a belt does not go round the arms. */ round(...lists: Blob[][]): Blob[] { const had = this.rounds.find((r) => r.of.length === lists.length && r.of.every((l, i) => l === lists[i])); if (had) return had.is; const is = [...new Set(lists.flat())].filter((b) => !b.carve && b.bone !== ARM[0] && b.bone !== ARM[1]); this.rounds.push({ of: lists, is }); return is } private readonly rounds: { of: Blob[][]; is: Blob[] }[] = []
  /** All that he has on, round trunk and legs. */ get all() { return this.round(...this.worn) } /** The same with the tops of his arms: what a cape lies on. */ get upright() { return this.worn.flat().filter((b) => !b.carve && (b.form === 'ball' || b.bone !== ARM[0] && b.bone !== ARM[1])) }
  /** How far out something that hangs from his waist is there, for a turn and a height. */ sheets(a: number, y: number) { let r = 0; for (const s of this.hung) if (y <= s.from && y >= s.to) r = Math.max(r, s.out(a, y)); return r } /** How low the lowest of that reaches. */ get hemmed(): number | undefined { return this.hung.length ? Math.min(...this.hung.map((s) => s.to)) : undefined } private readonly hung: { from: number; to: number; out(a: number, y: number): number; grip(a: number, y: number): Grip }[] = []
  /** What holds the outermost of them there: whatever lies on it goes along. */ gripAt(a: number, y: number): Grip | undefined { let r = 0, best: Grip | undefined; for (const s of this.hung) if (y <= s.from + 0.05 * this.k && y >= s.to) { const q = s.out(a, y); if (q > r) { r = q; best = s.grip(a, y) } } return best }
  /** The middle line of what hangs from his waist, and how far before him it is at a place. */ private get axis() { return this.f.at('pelvis')[2] + 0.03 * this.k } ahead(x: number, y: number) { const r = this.sheets(Math.atan2(x, 1), y); return this.axis + Math.sqrt(Math.max(0, r * r - x * x)) }
  /** Something that lies on what hangs from his waist, and goes along with it. */ riding(H: Heap) { const { pos } = H; for (let v = 0; v < H.n; v++) { const [b, s] = this.gripAt(Math.atan2(pos[v * 3], pos[v * 3 + 2] - this.axis), pos[v * 3 + 1]) ?? [[this.f.bone('pelvis'), 0, 0, 0], [1, 0, 0, 0]]; H.bones.push(...b); H.shares.push(...s) } return H.arrays }
  /** Cuts what lies below a height out of fields that stand upright, and leaves out what lies there altogether. */
  private hem(list: Blob[], y: number, soft: number): Blob[] { return list.flatMap((b) => { if (b.form === 'limb') return Math.max(b.at[1], b.to![1]) + b.r[0] < y ? [] : [b]; if (b.at[1] + b.r[1] < y) return []; return b.at[1] - b.r[1] > y ? [b] : [{ ...b, rot: undefined, cut: [y - b.at[1], soft] as [number, number] }] }) }
  /** The other way round: what lies above. */
  private waist(list: Blob[], y: number, soft: number): Blob[] { return list.flatMap((b) => { if (b.form === 'limb') return [b]; if (b.at[1] - b.r[1] > y) return []; return b.at[1] + b.r[1] < y ? [b] : [{ ...b, rot: [Math.PI, 0, 0] as V3, cut: [b.at[1] - y, soft] as [number, number] }] }) }
  private creases(o: Cloth, sleeves: number, hem: number): Fold[] {
    const { f, k } = this, out: Fold[] = [], a = 0.0075 * k * o.folds, W = this.high(1); if (!o.folds) return out
    for (const i of [0, 1] as const) { const s = SIDES[i], S = f.at(`upperarm_${s}`), E = f.at(`lowerarm_${s}`), H = f.at(`hand_${s}`); if (sleeves > 0.9) out.push({ at: add(E, [0, 0, 0.012 * k]), dir: unit(sub(H, S)), r: 0.11 * k, n: 21 / k, deep: a, slant: 0.5 * sign(i) }); if (sleeves > 1.6) out.push({ at: mix(E, H, 0.82), dir: unit(sub(H, E)), r: 0.075 * k, n: 27 / k, deep: a * 0.8, slant: 0.2 }); out.push({ at: add(S, [-0.045 * k * sign(i), -0.1 * k, 0.01 * k]), dir: unit([sign(i) * 0.75, 0.66, 0]), r: 0.12 * k, n: 17 / k, deep: a * 0.7, slant: 0 }) }
    if (hem < W) out.push({ at: [0, W + 0.03 * k, f.at('spine_01')[2]], dir: [0, 1, 0], r: 0.21 * k, n: 19 / k, deep: a * 0.75, slant: 1 }); return out
  }

  /** Anything with a trunk: shirts, jumpers, waistcoats, coats. hem: how far down, as in high(); sleeves: 0 none, 1 to the elbow, 2 to the wrist; neck: how wide it is open there; front: metres that it stands open, and down to which height it is closed as in high(). Gives the number of its first layer. */
  top(o: Cloth & { hem: number; sleeves: number; neck: 'round' | 'v' | 'high' | 'open'; thick: number; flare?: number; region?: string; depth?: number; open?: number; /** There is a collar over the opening for the neck: that lies inside of his neck, or its edge would be seen in steps on his skin. */ collar?: boolean; /** Its end is under a skirt, and nobody sees it. */ into?: boolean }): number {
    const first = this.f.layers.length; if (this.skirted && o.hem < 0.6) o = { ...o, hem: 0.6, into: true }; if (this.tucked && !o.region && o.hem < 0.93) o = { ...o, hem: 0.93 }; const { f, k, over } = this, d = o.thick * k * o.wide, g = Math.max(over.trunk, o.hem < 0.85 && this.waisted ? over.legs + 0.004 * k : 0) + d, ga = over.arms + d * 0.9, y = this.high(o.hem), N = f.at('neck_01'), loose = 1.25 + 0.5 * (o.wide - 1)
    const body = trunk(f, g, loose).filter((_, i) => i !== 4), blobs = [...this.hem(body, y, 0.008 * k), ...(o.sleeves > 0 ? [0, 1].flatMap((i) => arm(f, i as 0 | 1, ga, o.sleeves, { loose: 1.2, flare: (o.flare ?? 0) * k, close: this.sleeved && !o.region })) : [0, 1].map((i) => ball(ARM[i], add(f.at(`upperarm_${SIDES[i]}`), [-0.02 * k * sign(i as 0 | 1), -0.006 * k, 0]), [0.05 * f.t + ga, 0.055 * f.t + ga, 0.056 * f.t + ga], 0.04 * k)))]
    if (o.hem < 0.6 && !o.into) for (const i of [0, 1] as const) blobs.push({ ...limb(TRUNK, [sign(i) * 0.075 * k * f.n.hips, y, f.at('pelvis')[2] + 0.028 * k], [sign(i) * 0.075 * k * f.n.hips, y + 0.16 * k, f.at('pelvis')[2] + 0.028 * k], (0.094 + 0.02 * (1 - o.hem)) * f.t * (0.5 + 0.5 * f.n.hips) + g, 0.07 * f.t + g, 0.06 * k), cut: [0, 0.008 * k] })
    const R = 0.054 * k * (0.35 + 0.65 * f.n.thick), carve = (b: Blob, soft = 0.006) => blobs.push({ ...b, k: soft * k, carve: true })
    // Whatever is put on or cut out round his neck ends before his back, however slim that is: else a roll neck comes out through the coat over it when he bends his head, and a cut leaves a hole at his nape: a wall thinner than a cell and a half of the knit falls between its cells.
    const whole = [...blobs], backs = [0, 0.03, 0.05, 0.065].flatMap((x) => [-0.11, -0.09, -0.07, -0.05, -0.035, -0.015, 0.005, 0.025].map((h): V3 => [x * k, N[1] + h * k, f.meet(whole, [x * k, N[1] + h * k, -f.n.tall], [0, 0, 1])?.[2] ?? 0])).filter((p) => p[2] < N[2] - 0.03 * k)
    /** Moves something ahead until so much cloth is left behind it, at all places up to that height. */ const before = (make: (ahead: number) => Blob, gap: number, high: number) => { let b = make(0); for (let i = 1; i < 20; i++) { const F = new Field([b]); if (backs.every((p) => p[1] > N[1] + high * k || F.at(p[0], p[1], p[2], F.all) > gap * k)) break; b = make(i * 0.01 * k) } return b }
    const roll = add(mix(N, f.at('head'), 0.56), [0, 0, -0.004 * k]); if (o.neck === 'high') blobs.push(before((z) => ({ ...limb(TRUNK, roll, add(N, [0, -0.02 * k, z]), R + g + 0.004 * k, R + g + 0.012 * k, 0.03 * k), cut: [0, 0.008 * k] }), 0.014, -0.03))
    let hole: [V3, V3, number, number] | undefined; if (o.neck !== 'high') {
      const w = o.neck === 'open' ? 1.5 : o.collar ? 0.7 : 1.2, r = R * w + over.trunk, at = (z: number): [V3, V3, number, number] => [add(N, [0, (o.collar ? 0.004 : -0.012) * k, (o.neck === 'open' ? 0.03 : o.collar ? 0.004 : 0.012) * k + z]), add(N, [0, 0.12 * k, (o.neck === 'open' ? 0.045 : 0.03) * k]), r, R * w * 1.25 + over.trunk]; carve(before((z) => limb(TRUNK, ...(hole = at(z)), 0), 0.026, -0.03))
    }
    if (o.neck === 'v' || o.neck === 'open') { // a wedge out of its front, down to a point
      const low = this.high(2) - (o.depth ?? 0.5) * (this.high(2) - this.high(1)), a = 0.04 * k + R * 0.6, z = f.meet(whole, [0, low, f.n.tall], [0, 0, -1])?.[2] ?? N[2] + 0.13 * k; carve(before((to) => ({ ...limb(TRUNK, [0, low, z], [0, N[1] + 0.05 * k, N[2] + 0.075 * k + to], 0.005 * k, a, 0), flat: 2.3 }), 0.026, 0.03), 0.004)
    }
    if (o.open) carve({ form: 'box', bone: TRUNK, at: [0, (y + N[1]) / 2 - 0.05 * k, N[2] + 0.19 * k], r: [o.open * k, (N[1] - y) / 2 + 0.1 * k, 0.18 * k], round: 0.004 * k })
    f.along({ ...this.look(o, o.region ?? 'top'), blobs, h: 0.0162, even: true, covers: true, deep: DEEP, folds: this.creases(o, o.sleeves, o.hem) }, { arms: o.sleeves ? (o.sleeves > 1 ? 0.0275 : 0.041) * f.t + ga : undefined }); const sewn = f.layers.length - 1; this.outer = blobs; this.worn.push(blobs); over.trunk = g; over.arms = Math.max(over.arms, o.sleeves ? ga : 0)
    // Hems: a band round each sleeve, round the neck and below.
    const H = new Heap(), rim = o.trim ?? shade(o.c, 0.86), w = 0.018 * k, t = 0.005 * k; if (o.sleeves > 0) for (const i of [0, 1] as const) { const s = SIDES[i], S = f.at(`upperarm_${s}`), E = f.at(`lowerarm_${s}`), W = f.at(`hand_${s}`), fore = o.sleeves > 1, A = fore ? E : S, B = fore ? W : E, l = size(sub(B, A)); band(H, cuff(f, blobs, ARM[i], A, B, (fore ? o.sleeves - 1 : o.sleeves) - w * 0.42 / l), w, t, { closed: true }) }
    if (o.neck === 'v') { // up along one side of the wedge, round his nape and down along the other
      const low = this.high(2) - (o.depth ?? 0.5) * (this.high(2) - this.high(1)), top = N[1] + 0.012 * k, a = 0.04 * k + R * 0.6, sides = [1, -1].map((s) => { const line: Spot[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = low - 0.006 * k + (top - low) * t, u = Math.max(0, (y - low) / (N[1] + 0.05 * k - low)), q = onto(f, whole, [s * (0.004 * k + a * 0.94 * u * u * (3 - 2 * u)), y, f.n.tall], [0, 0, -1], 0.001 * k); if (q) line.push(q) } return line }), n = 28; if (sides.every((l) => l.length > 4)) band(H, [...sides[0], ...this.edge(blobs, hole!, n).filter((_, i) => i > n * 0.19 && i < n * 0.81), ...sides[1].reverse()], 0.021 * k, 0.006 * k, { round: 0.7 })
    }
    if (o.neck === 'round' && !o.collar) band(H, this.edge(blobs, hole!), 0.02 * k, 0.0055 * k, { closed: true, round: 0.9 })
    if (o.neck === 'high') band(H, Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, d: V3 = [Math.sin(a), 0, Math.cos(a)]; return { p: add(add(roll, [0, (0.002 - 0.008 * Math.cos(a)) * k, 0]), d, R + g + 0.004 * k), out: d } }), 0.03 * k, 0.007 * k, { closed: true, round: 0.9 })
    if (o.hem < 0.7 && !o.into) band(H, girth(f, this.round(blobs), y + w * 0.38, 36), w, t, { closed: true }); if (H.n) f.patch({ ...this.look(o, o.region ?? 'top'), c: rim, much: 0, stuff: STUFF[o.stuff].id, ...H.arrays, on: sewn }); return first
  }

  /** Round the opening for the neck, on the outside of a garment and a little below its edge: where it gets thinner than a cell the cloth ends sooner than it should, in points, and the trim covers those. */
  private edge(blobs: Blob[], [low, high, r0, r1]: [V3, V3, number, number], n = 28): Spot[] {
    const { f, k } = this, whole = blobs.filter((b) => !b.carve), F = f.field(whole), all = whole.map((_, i) => i); return Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2, d: V3 = [Math.sin(a), 0, Math.cos(a)], at = (t: number): V3 => add(mix(low, high, t), d, r0 + (r1 - r0) * t); let lo = -0.8, hi = 1; for (let j = 0; j < 14; j++) { const m = (lo + hi) / 2, p = at(m); if (F.at(p[0], p[1], p[2], all) < 0) lo = m; else hi = m }
      const p = at(lo), c = mix(low, high, lo), far = f.n.tall; return onto(f, whole, [c[0] + d[0] * far, p[1] - 0.009 * k, c[2] + d[2] * far], [-d[0], 0, -d[2]], 0.001 * k) ?? { p, out: unit([d[0], 0.9, d[2] + 0.25]) } })
  }

  /** Trousers. to: 1 the knee, 2 the ankle. */
  trousers(o: Cloth & { to: number; flare?: number }) {
    const ends = [0, 1].map((i) => this.f.feet[i] === 'peg' ? Math.min(o.to, 1.24) /* it is seen */ : this.boots > 0.3 ? Math.min(o.to, 2.1 - this.boots) /* tucked into boots */ : o.to);
    const { f, k, over } = this, g = Math.max(over.legs, 0) + 0.009 * k * o.wide, y = this.high(0.92), up = Math.max(g, over.trunk + 0.003 * k)
    const seat = this.waist(trunk(f, up, 1).filter((b) => b.form === 'ball' && b.at[1] < this.high(1.3)), y, 0.008 * k), blobs = [...seat, ...[0, 1].flatMap((i) => leg(f, i as 0 | 1, g, ends[i], { flare: (o.flare ?? 0) * k, loose: 0.8 }))]
    const folds: Fold[] = [], a = 0.008 * k * o.folds
    for (const i of [0, 1] as const) { const to = ends[i]; const s = SIDES[i], T = f.at(`thigh_${s}`), C = f.at(`calf_${s}`), A = f.at(`foot_${s}`), d = unit(sub(A, T)); if (a) { folds.push({ at: add(C, [0, 0, -0.02 * k]), dir: d, r: 0.12 * k, n: 21 / k, deep: a, slant: 0.4 }, { at: add(T, [0, -0.03 * k, 0.05 * k]), dir: unit([sign(i) * 0.5, -0.85, 0]), r: 0.12 * k, n: 19 / k, deep: a * 0.25, slant: 0 }); if (to > 1.8) folds.push({ at: mix(C, A, 0.92), dir: d, r: 0.12 * k, n: 25 / k, deep: a * 1.1, slant: 0.35 }) } }
    f.along({ ...this.look(o, 'legs'), blobs, h: 0.0178, even: ends[0] === ends[1], covers: true, deep: DEEP, folds }, { legs: (Math.max(...ends) > 1 ? 0.036 : 0.0545) * f.t + g }); const sewn = f.layers.length - 1; this.low = blobs; this.worn.push(blobs); over.legs = g
    const H = new Heap(), w = 0.018 * k
    for (const i of [0, 1] as const) { const s = SIDES[i], T = f.at(`thigh_${s}`), C = f.at(`calf_${s}`), A = f.at(`foot_${s}`), to = ends[i], shin = to > 1, p = shin ? C : T, q = shin ? A : C, l = size(sub(q, p)); band(H, cuff(f, blobs, LEG[i], p, q, (shin ? to - 1 : to) - w * 0.42 / l), w, 0.005 * k, { closed: true }) } f.patch({ ...this.look(o, 'legs'), c: o.trim ?? shade(o.c, 0.86), much: 0, stuff: STUFF[o.stuff].id, ...H.arrays, on: sewn })
    if (over.trunk < up + 0.001 && this.outer !== blobs) this.waisted = { blobs, y }
  }
  /** How far up his boots go: 1 is the knee. */ boots = 0
  /** Something is worn over his shirt, so that is tucked into his trousers. */ tucked = false
  /** And that has sleeves, so those of his shirt lie close to his arms. */ sleeved = false
  /** Trousers or a skirt that end at the waist, over whatever is worn above. */ waisted?: { blobs: Blob[]; y: number }

  /** Something that hangs all the way round from a height: skirts, the lower half of dresses, robes and coats. to: how far down as in high(); flare: how much wider it gets, open: turns that stay open in front. */
  skirt(o: Cloth & { from: number; to: number; flare: number; region?: string; open?: number; hem?: V3; /** The first layer of its upper half, by number, if it has one. */ top?: number; /** Colour and width of the band over its upper edge. */ band?: V3; waist?: number }) {
    const { f, k } = this, y0 = this.high(o.from), y1 = this.high(o.to), blobs = this.round(...this.worn), cols = o.open ? 44 : 52, rows = Math.max(5, Math.round((y0 - y1) / (0.065 * k))), gap = (o.open ?? 0) * Math.PI, lift = 0.004 * k, P = f.at('pelvis'), nf = Math.round(9 + 5 * o.wide), seed = o.c[0] * 7
    const top = Array.from({ length: cols + 1 }, (_, i) => { const a = o.open ? gap + (Math.PI * 2 - 2 * gap) * i / cols : i / cols * Math.PI * 2; return a }), z = this.axis, probe = (a: number, y: number) => { const d: V3 = [Math.sin(a), 0, Math.cos(a)], q = onto(f, blobs, [d[0] * f.n.tall, y, z + d[2] * f.n.tall], [-d[0], 0, -d[2]]); return q ? Math.hypot(q.p[0], q.p[2] - z) : 0 }
    const R0 = top.map((a) => probe(a, y0) + lift), hips = [0.25, 0.5].map((t) => top.map((a) => probe(a, Math.max(y0 + (y1 - y0) * t, P[1] - 0.1 * k)) + lift * 1.6)), grow = (y0 - y1) * (0.16 + 0.34 * o.flare), below = [...this.hung], inner = (a: number, y: number) => { let r = 0; for (const s of below) if (y <= s.from && y >= s.to) r = Math.max(r, s.out(a, y) + 0.016 * k); return r } // a coat goes over a skirt
    const at = (u: number, t: number, wavy = 1): V3 => { const x = u * cols, i = Math.min(cols, Math.round(x)), a = top[i], wave = Math.cos(a * nf + Math.sin(a * 3 + seed) * 1.1) * 0.6 + 0.4 * Math.cos(a * (nf * 2 - 3) + seed), cone = R0[i] + grow * Math.pow(t, 0.85), least = Math.max(R0[i], hips[0][i] * Math.min(1, t / 0.25), t > 0.25 ? hips[1][i] * Math.min(1, t / 0.4) : 0), r = Math.max(cone, least, below.length ? inner(a, y0 + (y1 - y0) * t) : 0) + wavy * wave * o.folds * (0.004 + 0.024 * Math.pow(t, 1.2)) * k * (0.4 + o.flare + 0.3); return [Math.sin(a) * r, y0 + (y1 - y0) * t, z + Math.cos(a) * r] }
    const H = new Heap(), C = o.open ? 9 : 10, long = (y0 - y1) / k, lap = Math.min(0.4, 0.11 / long) /* there it breaks where he bends: a thigh that comes up lifts it */, Rw = long > 0.85 ? 4 : long > 0.55 ? 3 : long > 0.3 ? 2 : 1, pins = pinned(f, o.region ?? 'skirt', 'pelvis', C, [lap, ...Array.from({ length: Rw }, (_, j) => lap + (1 - lap) * (j + 1) / Rw)], !o.open, (u, t) => at(u, t, 0), 1, 'legs', o.folds * 0.028 * k * (0.7 + o.flare) + 0.01 * k, { bone: 'spine_01', share: ease(0.5 + 0.5 * (y0 - f.at('spine_01')[1]) / (0.075 * k)) }), grip = (u: number, t: number) => gripOf(f, pins, u, t)
    const hem = 0.03 * k / (y0 - y1), rim = o.hem ?? o.trim ?? shade(o.c, 0.84), ts = rowsOf(rows, hem)
    sheet(H, cols, ts, (u, t) => { const p = at(u, t), e = t > 1 - hem - 1e-6 ? 0.0025 * k : 0, w = unit([p[0], 0, p[2] - z]); return add(p, w, e) }, 0.005 * k, { closed: !o.open, grip, hem: { from: rows + 1, c: [rim[0] / o.c[0], rim[1] / o.c[1], rim[2] / o.c[2]] }, c: (_u, t) => 1.04 - 0.16 * t })
    const B = new Heap(), line = top.slice(0, o.open ? cols + 1 : cols).map((_, i): Spot => { const p = at(i / cols, 0, 0), out = unit([p[0], 0, p[2] - z]); return { p: add([p[0], p[1] + 0.003 * k, p[2]], out, 0.003 * k), out } }); band(B, line, (o.waist ?? 0.018) * k, 0.005 * k, { closed: !o.open }); for (let v = 0; v < B.n; v++) { const [b, q] = grip(Math.min(line.length - 1, v < line.length * 8 ? v >> 3 : (v & 1) * cols) / cols, 0); B.bones.push(...b); B.shares.push(...q) }
    // A thigh that comes up to his chest is thicker than any cloth can give way.
    const deep = (o.open ? 0.045 : 0.2) * k; f.covers.push({ layers: f.layers.length, patches: f.patches.length, from: y0 + 0.02 * k, to: y1 - 0.07 * k, deep, waist: o.open ? 0 : o.top ?? f.layers.length })
    f.patch({ ...this.look(o, o.region ?? 'legs'), ...H.arrays, less: H.less, lining: { from: H.back[0], to: H.back[1], deep: deep + 0.01 * k }, girth: Math.PI * 2 * (R0[0] + grow * 0.78) }); f.patch({ ...this.look(o, o.band ? 'trim' : o.region ?? 'legs'), c: o.band ?? shade(o.c, 0.96), much: 0, ...B.arrays, near: 0.012 * k }); this.skirted = true; const across = (a: number) => (((o.open ? a - gap : a) / (o.open ? Math.PI * 2 - 2 * gap : Math.PI * 2)) % 1 + 1) % 1
    this.hung.push({ from: y0, to: y1, out: (a, y) => { const p = at(across(a), Math.max(0, (y0 - y) / (y0 - y1))); return Math.hypot(p[0], p[2] - z) }, grip: (a, y) => grip(across(a), Math.max(0, (y0 - y) / (y0 - y1))) })
  }

  /** Something hangs from his waist all round: what is worn above ends there. */ skirted = false
  /** A belt with a buckle, round whatever is there. */
  belt(o: { c: V3; at?: number; wide?: number; buckle?: V3 }) {
    const { f, k } = this, y = this.high(o.at ?? 0.92), all = this.round(this.outer, this.waisted?.blobs ?? []), H = new Heap(), w = 0.034 * k * (o.wide ?? 1), line = girth(f, all, y, 40, 0.0005 * k); band(H, line, w, 0.006 * k, { closed: true }); f.patch({ c: o.c, rough: 0.5, stuff: STUFF.leather.id, region: f.region('leather', o.c), ...H.arrays })
    if (o.buckle) { const B = new Heap(), s = onto(f, all, [0, y, f.n.tall], [0, 0, -1], 0.006 * k)!, a = 0.024 * k * (o.wide ?? 1), b = 0.021 * k * (o.wide ?? 1), ring: Spot[] = Array.from({ length: 20 }, (_, i) => { const q = i / 20 * Math.PI * 2, x = Math.cos(q), v = Math.sin(q), m = Math.max(Math.abs(x), Math.abs(v)) ** 0.7; return { p: [s.p[0] + x / m * a, s.p[1] + v / m * b, s.p[2]], out: s.out } }); band(B, ring, 0.0075 * k, 0.005 * k, { closed: true }); band(B, [{ p: add(s.p, [0, 0, 0.002 * k]), out: s.out }, { p: add(s.p, [a, 0, 0.003 * k]), out: s.out }], 0.005 * k, 0.004 * k); f.patch({ c: o.buckle, rough: 0.3, metal: 1, stuff: STUFF.metal.id, region: f.region('metal', o.buckle), ...B.arrays, root: s.p }) }
  }
  /** Small round things sewn on in a row down the front. */
  buttons(c: V3, from: number, to: number, n: number, r = 0.0085, x = 0, metal = 0) {
    const { f, k } = this; let was = -1e9; for (let i = n; i--;) { const y = this.high(from + (to - from) * i / Math.max(1, n - 1)), s = onto(f, this.outer, [x * k, y, f.n.tall], [0, 0, -1]); if (!s || s.p[2] < was - 0.1 * k) continue /* there it is open */; was = s.p[2]; knob(f, s, r * k, 0.0045 * k, { c, rough: metal ? 0.3 : 0.45, metal, stuff: metal ? STUFF.metal.id : 0, region: f.region('buttons', c) }) }
  }
}
/** A button: a flat dome on the skin. */
export function knob(f: Figure, s: Spot, r: number, high: number, look: Partial<Stuff> & { region: number; bone?: number }) {
  const H = new Heap(), S = 12, d = s.out, x = unit(Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [d[2], 0, -d[0]]), y: V3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]], rows: [number, number, number, number][] = [[1, -0.4, 1, 0.1], [1, 0.55, 0.8, 0.6], [0.8, 1, 0.3, 0.95], [0.5, 0.86, -0.1, 1]]
  rows.forEach(([a, h, nx, ny]) => { for (let i = 0; i < S; i++) { const q = i / S * Math.PI * 2, u = add([x[0] * Math.cos(q), x[1] * Math.cos(q), x[2] * Math.cos(q)], y, Math.sin(q)); H.corner(add(add(s.p, u, r * a), d, high * h), unit(add([u[0] * nx, u[1] * nx, u[2] * nx], d, ny))) } }); const c = H.corner(add(s.p, d, high * 0.84), d)
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; H.quad(a, b, b + S, a + S) } for (let i = 0; i < S; i++) H.tri(c, (rows.length - 1) * S + i, (rows.length - 1) * S + (i + 1) % S); f.patch({ ...look, ...H.arrays, ...(look.bone === undefined ? { root: s.p } : {}) })
}
