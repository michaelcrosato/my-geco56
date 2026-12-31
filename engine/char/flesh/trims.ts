// What is laid over clothes and faces: collars, lapels, ruffs, scarves, bows, aprons, capes, glasses, patches, bags, plates of armour, beards.
import { Rng, smooth } from '../../core/math'
import type { Blob, V3 } from '../creature-mesh'
import { band, cross, girth, gripOf, hang, onto, pinned, rowsOf, sheet, strand, type Grip, type Shared, type Spot } from './cloth'
import { add, ARM, LEG, mix, shade, sign, SIDES, sub, unit, type Figure } from './figure'
import { Heap, lock } from './hair'
import { type Head } from './head'
import { ball, limb } from './limbs'
import { STUFF } from './look'
import type { Stuff } from './knit'
import { knob, type Cloth, type Wardrobe } from './wear'

type Look = Stuff & { region: number }
/** The front of what is worn at a height, x metres to his left. */
const front = (w: Wardrobe, x: number, y: number, lift = 0) => onto(w.f, w.round(w.outer), [x, y, w.f.n.tall], [0, 0, -1], lift)
/** A collar that is folded over: a slope from the neck outwards, longer where it ends in front. points: how long its tips are; gap: turns that it stands open. */
export function collar(w: Wardrobe, L: Look, o: { wide?: number; points?: number; gap?: number; stand?: number } = {}) {
  const { f, k } = w, N = f.at('neck_01'), R = 0.054 * k * (0.35 + 0.65 * f.n.thick) + 0.008 * k + w.over.trunk * 0.5, H = new Heap(), gap = (o.gap ?? 0.035) * Math.PI * 2, W = (o.wide ?? 0.034) * k, P = (o.points ?? 0.028) * k, up = (o.stand ?? 0.03) * k, dip = Math.max(0, 0.05 * k - f.at('head')[1] + N[1]) /* whose chin sits low has it lower in front */, all = w.round(w.outer), F = f.field(all), ix = all.map((_, i) => i)
  const at = (u: number, t: number): V3 => { const a = gap / 2 + u * (Math.PI * 2 - gap), c = Math.cos(a), near = Math.pow(Math.abs(u - 0.5) * 2, 6), long = W + P * near, d: V3 = [Math.sin(a), 0, c], r = R * (1.02 + 0.1 * (1 - t)), y = N[1] + 0.018 * k + up * (0.55 - 0.5 * c) - dip * (0.5 + 0.5 * c); if (t < 0.2) return [d[0] * r, y - 0.006 * k * (1 - t * 5), N[2] + 0.014 * k + d[2] * r * 1.02]
    let p: V3 = [d[0] * (r + long * 0.62 * (t - 0.2)), y - long * 0.95 * (t - 0.2), N[2] + 0.014 * k + d[2] * (r * 1.02 + long * 0.62 * (t - 0.2))]; const lies = Math.min(1, (t - 0.2) / 0.4); for (let i = 0; i < 6; i++) { const v = F.at(p[0], p[1], p[2], ix), to = 0.0042 * k; if (v < to || v > to + 0.002 * k) p = add(p, unit([d[0], 0.9, d[2]]), v < to ? to - v : (to - v) * lies * 0.7) } return p }
  sheet(H, 34, [0, 0.1, 0.2, 0.36, 0.6, 0.8, 1], at, 0.0045 * k); f.patch({ ...L, ...H.arrays })
}
/** Lapels along the opening of a coat: a leaf on each side of it. */
export function lapels(w: Wardrobe, L: Look, from: number, to: number, x0: number, x1: number, wide = 0.05) {
  const { f, k } = w, H = new Heap()
  for (const s of [1, -1]) { const line: Spot[] = []; for (let i = 0; i <= 9; i++) { const t = i / 9, y = w.high(from + (to - from) * t), x = (x0 + (x1 - x0) * t + wide * 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * k * s, q = front(w, x, y, 0.0025 * k); if (q) line.push(q) } if (line.length > 4) band(H, line, (t) => wide * k * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.12))) * (1 - 0.8 * Math.max(0, t - 0.75) * 4 * 0.9), 0.006 * k, { round: 0.6 }) } if (H.n) f.patch({ ...L, ...H.arrays })
}
/** A strip down the front, on which buttons sit. */
export function placket(w: Wardrobe, L: Look, from: number, to: number, x = 0, wide = 0.026) { const { f, k } = w, H = new Heap(), line: Spot[] = []; for (let i = 0; i <= 12; i++) { const q = front(w, x * k, w.high(to + (from - to) * i / 12), 0.0005 * k), was = line[line.length - 1]; if (q && was && q.p[2] < was.p[2] - 0.062 * k) break /* the opening for the neck */; if (q) line.push(q) } if (line.length > 2) { line.reverse(); band(H, line, wide * k, 0.0035 * k); f.patch({ ...L, ...H.arrays }) } }
/** A flat piece that lies on what is there: pockets, bibs, patches. from: its middle on the front (or back) of him, in metres; w and h: its size. */
export function pad(f: Figure, blobs: Blob[], L: Look, mid: V3, w: number, h: number, thick: number, dir: V3 = [0, 0, -1], round = 0.25, root = false, lift = 0) {
  const H = new Heap(), x = unit(cross([0, 1, 0], [-dir[0], -dir[1], -dir[2]])), y = unit(cross([-dir[0], -dir[1], -dir[2]], x)), at = (u: number, v: number): Spot | null => { const a = Math.max(0, Math.abs(u) - (1 - round)) / round, b = Math.max(0, Math.abs(v) - (1 - round)) / round, l = Math.hypot(a, b), s = l > 1 ? 1 / l : 1, U = Math.sign(u) * (Math.min(Math.abs(u), 1 - round) + a * s * round), V = Math.sign(v) * (Math.min(Math.abs(v), 1 - round) + b * s * round); return onto(f, blobs, add(add(add(mid, x, U * w / 2), y, V * h / 2), dir, -f.n.tall), dir) }
  const n = 6, g: (Spot | null)[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g.push(at(i / n * 2 - 1, j / n * 2 - 1)); if (g.some((q) => !q)) return; const edge: number[] = []; for (let i = 0; i < n; i++) edge.push(i); for (let j = 0; j < n; j++) edge.push(j * (n + 1) + n); for (let i = n; i > 0; i--) edge.push(n * (n + 1) + i); for (let j = n; j > 0; j--) edge.push(j * (n + 1))
  g.forEach((q, i) => { const e = edge.includes(i); H.corner(add(q!.p, q!.out, lift + thick * (e ? 0.55 : 1)), q!.out) }); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; H.quad(a, a + 1, a + n + 2, a + n + 1) }
  const m = edge.length, c = add(g[(n + 1) * (n >> 1) + (n >> 1)]!.p, [0, 0, 0]), b0 = H.n
  for (const i of edge) { const q = g[i]!, o = unit(sub(q.p, c)); H.corner(add(q.p, q.out, lift + thick * 0.55), unit(add(o, q.out, 0.5)), 0.9); H.corner(add(q.p, q.out, -0.002 * f.k), o, 0.75) } for (let i = 0; i < m; i++) { const a = b0 + i * 2, b = b0 + ((i + 1) % m) * 2; H.quad(a, b, b + 1, a + 1) } f.patch({ ...L, ...H.arrays, ...(root ? { root: c } : {}) })
}
/** A ring of pleats round the neck. */
export function ruff(w: Wardrobe, L: Look, big: number) { const { f, k } = w, N = f.at('neck_01'), H = new Heap(), R = 0.056 * k * (0.35 + 0.65 * f.n.thick) + w.over.trunk * 0.6, n = 13; for (const lay of [0, 1]) sheet(H, n * 8, rowsOf(3), (u, t) => { const a = u * Math.PI * 2, r = R + 0.075 * big * k * t; return [Math.sin(a) * r, N[1] + (0.03 + lay * 0.014) * k + 0.016 * k * big * t * Math.sin(a * n + lay * 1.6) - 0.012 * k * Math.cos(a) * t, N[2] + 0.016 * k + Math.cos(a) * r * 0.98] }, 0.003 * k, { closed: true, c: (_u, t) => 0.86 + 0.2 * t }); f.patch({ ...L, ...H.arrays, bone: f.bone('neck_01') }) }
/** A bow: two loops, two ends and a knot. */
export function bow(f: Figure, L: Look, s: Spot, big: number, ends = 0.6) {
  const k = f.k * big, H = new Heap(), x: V3 = unit(cross([0, 1, 0], s.out)), y = unit(cross(s.out, x)), at = (a: number, b: number, c: number): V3 => add(add(add(s.p, x, a * k), y, b * k), s.out, c * k)
  for (const e of [1, -1]) { lock(H, [at(0, 0, 0.01), at(e * 0.02, 0.012, 0.016), at(e * 0.045, 0.02, 0.014), at(e * 0.062, 0.006, 0.01), at(e * 0.068, -0.012, 0.004)], Array(5).fill(s.out), 0.024 * k, 0.012 * k, 1, 0.9, 0.25); if (ends) lock(H, [at(0, 0, 0.004), at(e * 0.012, -0.025, 0.008), at(e * 0.022, -0.055 * ends - 0.02, 0.008), at(e * 0.03, -0.095 * ends - 0.02, 0.004)], Array(4).fill(s.out), 0.013 * k, 0.004 * k, 0.92, 0.9, 0.5) }
  f.patch({ ...L, ...H.arrays, root: s.p }); knob(f, { p: at(0, -0.001, 0.004), out: s.out }, 0.013 * k, 0.017 * k, L)
}
/** A scarf: twice round the neck, with one end that hangs before him. */
export function scarf(w: Wardrobe, L: Look, long: number) {
  const { f, k } = w, N = f.at('neck_01'), R = 0.058 * k * (0.35 + 0.65 * f.n.thick) + w.over.trunk * 0.7, H = new Heap()
  for (const [y, r, lean] of [[0.012, 1.25, 0.03], [0.04, 1.06, -0.012]]) band(H, Array.from({ length: 26 }, (_, i): Spot => { const a = i / 26 * Math.PI * 2, d: V3 = [Math.sin(a), 0, Math.cos(a)]; return { p: [d[0] * (R * r + 0.008 * k), N[1] + y * k - lean * k * Math.cos(a) + 0.004 * k * Math.sin(a * 3), N[2] + 0.018 * k + d[2] * (R * r + 0.008 * k)], out: unit([d[0], 0.35, d[2]]) } }), 0.046 * k, 0.022 * k, { closed: true, round: 1 })
  f.patch({ ...L, ...H.arrays })
  const top = front(w, 0.03 * k, N[1] - 0.012 * k, 0.02 * k); if (!top) return; const pins = strand(f, 'scarf', 'spine_03', Array.from({ length: 5 }, (_, i) => { const q = front(w, (0.034 + 0.004 * i) * k, top.p[1] - i / 4 * 0.33 * k * long, 0.012 * k); return q ? q.p : add(top.p, [0, -i / 4 * 0.33 * k * long, 0]) })), E = new Heap()
  hang(E, pins, (t) => [0.05 * k * (0.86 + 0.2 * t), 0.012 * k], [0, 0, 1], 12); f.patch({ ...L, ...E.arrays })
}

/** Where the outside of all that he wears lies at a place, seen from behind: how far ahead of his heels that is, or 9 where nothing is. */
const behind = (w: Wardrobe, all: Blob[], x: number, y: number): number => { const { f, k } = w, z = f.at('pelvis')[2] + 0.03 * k, r = w.sheets(x < 0 ? Math.PI * 1.02 : Math.PI * 0.98, y); return Math.min(f.meet(all, [x, y, -f.n.tall], [0, 0, 1], 2 * f.n.tall)?.[2] ?? 9, r > Math.abs(x) ? z - Math.sqrt(r * r - x * x) : 9) }
/** What holds a cape and long hair off him while he moves: rods from side to side across his back and his seat, and along his arms, as far out as he is there with all he wears. */
export function backbone(w: Wardrobe) {
  const { f, k } = w, all = w.upright, P = f.at('pelvis'), T = f.at('spine_03'), N = f.at('neck_01'), side = 0.06 * k, thick = 0.08 * k, off = 0.012 * k + w.plates; if (f.props.length) return
  for (const [bone, y] of [['pelvis', P[1] - 0.02 * k], ['spine_01', f.at('spine_01')[1]], ['spine_02', f.at('spine_02')[1]], ['spine_03', T[1]], ['spine_03', T[1] + (N[1] - T[1]) * 0.55]] as const) {
    const z = Math.min(...[0, 0.05, 0.09, 0.12].map((x) => behind(w, all, x * k, y) + Math.sqrt(thick * thick - Math.min(1, ((x * k - side) / thick) ** 2) * thick * thick))); if (z < 8) f.props.push({ a: [bone, [side, y, z]], b: [bone, [-side, y, z]], r: thick + off, s: thick + off })
  }
  for (const l of SIDES) { const [S, E, H] = [`upperarm_${l}`, `lowerarm_${l}`, `hand_${l}`], g = w.over.arms + off; f.props.push({ a: [S, mix(f.at(S), f.at(E), 0.45)], b: [E, f.at(E)], r: 0.048 * f.t + g, s: 0.043 * f.t + g }, { a: [E, f.at(E)], b: [H, f.at(H)], r: 0.043 * f.t + g, s: 0.034 * f.t + g }) }
}
/** A cloth from a collar over both shoulders and down his back. It hangs from whatever stands out furthest under it, and does not go in again below that. */
export function cape(w: Wardrobe, L: Look, long: number, c: Cloth, clasp?: V3) {
  const { f, k } = w, N = f.at('neck_01'), sh = f.at('upperarm_l'), all = w.upright, y1 = w.high(-0.78 * Math.min(1.24, long)), cols = 6, rows = long > 0.8 ? 5 : 4, seed = c.c[1] * 9, far = f.n.tall, gap = 0.02 * k + w.plates, R = 0.058 * k * (0.35 + 0.65 * f.n.thick) + w.over.trunk
  const above = (x: number, z: number) => f.meet(all, [x, far * 1.2, z], [0, -1, 0])?.[1] ?? -9; const full = sh[0] + 0.024 * k + w.over.trunk, low = sh[1] - 0.03 * k; let W = full; while (W > 0.3 * full && above(W, sh[2]) < low) W -= 0.004 * k // out to where there is a shoulder to lie on
  if (above(W, sh[2]) < low) W = full // there is none: somebody without a body
  // Its rows: close to each other where it goes over the shoulders. Before 0 it lies on them, from the collar on.
  const ts = [0, 0.014, 0.032, 0.055, 0.085, 0.125, ...Array.from({ length: 12 }, (_, i) => 0.18 + 0.79 * i / 11), 1], across = 16, X = (u: number, t: number) => (1 - u * 2) * W * (1 + 0.14 * Math.min(1, t * 5) + 0.62 * t * c.wide)
  const neck = N[2] + 0.014 * k, end = Math.max(low, above(W, sh[2])), top = Array.from({ length: across + 1 }, (_, i): V3 => { const x = X(i / across, 0), a = Math.pow(Math.abs(x) / W, 1.4), z = neck - (R * 1.25 + 0.026 * k) * (1 - a) + (sh[2] + 0.018 * k - neck) * a; return [x, Math.max(N[1] + 0.014 * k + (end - N[1] - 0.014 * k) * a, Math.min(N[1] + 0.03 * k, above(x, z))) + 0.007 * k, z] }), Z: number[][] = []; ts.forEach((t, j) => {
    const row = top.map(([, y, z], i) => { const u = i / across; return Math.min(z - 0.12 * k * t, j ? behind(w, all, X(u, t), y + (y1 - y) * t) - gap * Math.min(1, 0.3 + t * 12) : 9, j ? Z[j - 1][i] - 0.05 * k * (t - ts[j - 1]) : 9) })
    Z.push(row.map((z, i) => { let m = z; for (let a = 0; a < i; a++) for (let b = i + 1; b <= across; b++) m = Math.min(m, row[a] + (row[b] - row[a]) * (i - a) / (b - a)); return z + (m - z) * 0.85 })) // it spans what lies lower between two that stand out, and sags a little there
  })
  const yoke = [-1, -0.7, -0.4], lies = yoke.map((t) => top.map(([x, y, z]): V3 => { const a = x / W, turn = Math.PI - Math.sign(a) * 1.85 * Math.pow(Math.abs(a), 0.8), n: V3 = [Math.sin(turn) * R * 1.2, N[1] + (0.02 - 0.028 * Math.cos(turn)) * k, neck + Math.cos(turn) * R * 1.12], p = mix(n, [x, y, z], 1 + t); return t > -1 ? [p[0], Math.max(p[1] - 0.012 * k, above(p[0], p[2]) + 0.007 * k), p[2]] : p })), rest = [...lies, top]
  const at = (u: number, t: number, wavy = 1): V3 => {
    const i = Math.min(across - 1, Math.floor(u * across)), b = u * across - i; if (t < 0) { let j = 0; while (j < yoke.length - 1 && yoke[j + 1] <= t) j++; const to = j < yoke.length - 1 ? yoke[j + 1] : 0, a = (t - yoke[j]) / (to - yoke[j]); return mix(mix(rest[j][i], rest[j][i + 1], b), mix(rest[j + 1][i], rest[j + 1][i + 1], b), a) }
    let j = 0; while (j < ts.length - 2 && ts[j + 1] <= t) j++; const a = (t - ts[j]) / (ts[j + 1] - ts[j]), x = u * 2 - 1, m = (l: number[]) => l[i] * (1 - b) + l[i + 1] * b, y = m(top.map((p) => p[1])); return [X(u, t), y + (y1 - y) * t, m(Z[j]) * (1 - a) + m(Z[j + 1]) * a - wavy * (1 + Math.cos(x * 11 + seed) * 0.6 + Math.cos(x * 19 + 2) * 0.4) * c.folds * 0.014 * k * Math.pow(t, 0.8)]
  }
  // His shoulders take it along, more the further out it lies.
  const shared: Shared = (u) => ({ bone: u < 0.5 ? 'clavicle_l' : 'clavicle_r', share: 0.8 * smooth(0.3, 0.9, Math.abs(1 - 2 * u)) }), spine = f.bone('spine_03'), nape = f.bone('neck_01'), NECK = 0.3, pins = pinned(f, 'cape', 'spine_03', cols, rows, false, (u, t) => at(u, t, 0), 1, 'back', (0.01 + 0.04 * c.folds) * k, shared), grip = (u: number, t: number): Grip => { if (t >= 0) return gripOf(f, pins, u, t); const { bone, share } = shared(u); return [[spine, f.bone(bone), nape, 0], [1 - share * (1 + t) + NECK * t, share * (1 + t), -NECK * t, 0]] }
  backbone(w); w.cloak = [-0.5, 0.01, 0.05, 0.1, 0.16, 0.23, 0.3, 0.38, 0.46].map((t) => { const [a, b] = [0.12, 0.88].map((u) => add(at(u, t, 0), t < 0 ? [0, -0.05 * k, 0] : [0, 0, 0.05 * k])); return limb(0, a, b, 0.055 * k, 0.055 * k, 0.03 * k) }) // as thick as the room under it, or hair would find a way there
  const H = new Heap(), all1 = [...yoke, ...ts.slice(0, -1), 0.975, 1].filter((t, i, l) => !i || t > l[i - 1]); sheet(H, 32, all1, at, 0.005 * k, { grip, hem: { from: all1.length - 1, c: [0.8, 0.8, 0.8] }, c: (_u, t) => 1.02 - 0.14 * Math.max(0, t), back: c.d.map((x, i) => x / Math.max(0.02, c.c[i])) as V3 }); f.patch({ ...L, ...H.arrays, less: H.less, near: 0.02 * k, lining: H.back })
  // Its collar, and what holds it before the throat.
  const C = new Heap(); band(C, Array.from({ length: 22 }, (_, i): Spot => { const a = 0.35 + i / 21 * (Math.PI * 2 - 0.7), d: V3 = [Math.sin(a), 0, Math.cos(a)], x = d[0] * R * 1.3, z = neck + d[2] * R * 1.22; return { p: [x, Math.max(N[1] + (0.018 - 0.028 * Math.cos(a)) * k, above(x, z) + 0.014 * k) /* on the shoulders of a strong man */, z], out: unit([d[0], 0.45, d[2]]) } }), 0.045 * k, 0.012 * k, { round: 1 }); for (let v = 0; v < C.n; v++) { C.bones.push(spine, nape, 0, 0); C.shares.push(1 - NECK, NECK, 0, 0) } f.patch({ ...L, ...C.arrays })
  if (clasp) for (const x of [1, -1]) { const q = front(w, x * 0.028 * k, N[1] - 0.022 * k, 0.008 * k); if (q) knob(f, q, 0.015 * k, 0.009 * k, { c: clasp, metal: 1, rough: 0.3, stuff: STUFF.metal.id, region: f.region('metal', clasp) }) }
}
/** A cloth before his lap, with a bib and ribbons. */
export function apron(w: Wardrobe, L: Look, long: number, c: Cloth, bib = true) {
  const { f, k } = w, y0 = w.high(1.02), y1 = w.high(-0.36 * long), all = w.all, P = f.at('pelvis'), z = P[2] + 0.03 * k, cols = 4, rows = 2, reach = 1.12, H = new Heap(), out = (a: number, y: number) => { const d: V3 = [Math.sin(a), 0, Math.cos(a)], q = onto(f, all, [d[0] * f.n.tall, y, z + d[2] * f.n.tall], [-d[0], 0, -d[2]]); return q ? Math.hypot(q.p[0], q.p[2] - z) : 0 }, hung = (a: number, y: number) => w.sheets(a, y)
  const r0 = Array.from({ length: 17 }, (_, i) => out((i / 16 * 2 - 1) * reach, y0) + 0.006 * k), r1 = r0.map((r, i) => Math.max(r, out((i / 16 * 2 - 1) * reach, P[1] + 0.02 * k) + 0.012 * k)), at = (u: number, t: number): V3 => { const i = Math.min(16, Math.round(u * 16)), a = (u * 2 - 1) * reach, y = y0 + (y1 - y0) * t, under = Math.max(hung(a - 0.08, y), hung(a, y), hung(a + 0.08, y)), r = Math.max(under && under + 0.013 * k, r0[i] + (r1[i] - r0[i]) * Math.min(1, t * 2.2) + 0.012 * k * t) + 0.007 * k * c.folds * t * Math.cos(a * 9 + 1); return [Math.sin(a) * r, y, z + Math.cos(a) * r] }
  const over = (u: number, t: number) => w.gripAt((u * 2 - 1) * reach, y0 + (y1 - y0) * t), rides = !!over(0.5, 0) && !!over(0.5, 1), pins = rides ? undefined : pinned(f, 'apron', 'pelvis', cols, rows, false, at, 1.3, 'legs', 0.01 * k) // on a skirt it goes along with that
  const rim = c.trim ?? shade(c.c, 0.88); sheet(H, 16, rowsOf(8, 0.06), at, 0.004 * k, { grip: pins ? (u, t) => gripOf(f, pins, u, t) : over, hem: { from: 9, c: [rim[0] / c.c[0], rim[1] / c.c[1], rim[2] / c.c[2]] } }); f.patch({ ...L, ...H.arrays, less: H.less, near: 0.012 * k }); const T = { ...L, c: rim, much: 0 }, B = new Heap(); band(B, girth(f, w.round(w.outer), y0, 36, 0.002 * k), 0.026 * k, 0.005 * k, { closed: true }); f.patch({ ...T, ...B.arrays })
  const back = onto(f, w.round(w.outer), [0, y0, -f.n.tall], [0, 0, 1], 0.006 * k); if (back) bow(f, T, back, 1.15, 1); if (!bib) return
  pad(f, w.round(w.outer), L, [0, w.high(1.62), 0], 0.21 * k * f.n.shoulders, w.high(2.12) - w.high(1.0), 0.005 * k, [0, 0, -1], 0.12, false, 0.008 * k); const S = new Heap(), N = f.at('neck_01')
  for (const x of [1, -1]) { const line: Spot[] = []; for (let i = 0; i <= 10; i++) { const t = i / 10, q = t < 0.55 ? front(w, x * (0.084 - 0.006 * t) * k * f.n.shoulders, w.high(2.08) + (N[1] - 0.005 * k - w.high(2.08)) * Math.min(1, t / 0.5), 0.008 * k) : onto(f, w.round(w.outer), [x * (0.08 - 0.05 * (t - 0.55)) * k, N[1] + 0.3 * k, N[2] + (0.02 - 0.09 * (t - 0.5) * 2) * k], [0, -1, 0], 0.002 * k); if (q) line.push(q) } if (line.length > 3) band(S, line, 0.022 * k, 0.004 * k) } f.patch({ ...T, ...S.arrays })
}
/** Glasses: rings before the eyes, a bridge and two arms to the ears. one: only that eye. */
export function glasses(f: Figure, h: Head, eyes: { at: V3; r: number }[], c: V3, big: number, one?: 0 | 1) {
  const { K } = h, H = new Heap(), L: Look = { region: f.region('metal', c), c, rough: 0.35, metal: 0.4, glow: 0, stuff: 0, d: c, much: 0, size: 0.03 }, rim = (e: { at: V3; r: number }) => Array.from({ length: 26 }, (_, i): Spot => { const a = i / 26 * Math.PI * 2, r = e.r * 1.36 * big; return { p: [e.at[0] + Math.cos(a) * r, e.at[1] - 0.05 * r + Math.sin(a) * r * 0.94, e.at[2] + e.r * 1.02 - Math.abs(Math.cos(a) * r + (e.at[0] > 0 ? 0 : 0)) * 0.12], out: [Math.cos(a), Math.sin(a), 0] } })
  eyes.forEach((e, i) => { if (one !== undefined && one !== i) return; band(H, rim(e), 0.0052 * K, 0.0042 * K, { closed: true, round: 1 }) }); const [a, b] = eyes; if (one === undefined && a && b) {
    const ra = a.r * 1.36 * big, z = a.at[2] + a.r * 1.02; band(H, [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): Spot => { const x = a.at[0] - 0.92 * ra + (b.at[0] + 0.92 * ra - (a.at[0] - 0.92 * ra)) * t, y = a.at[1] + (0.34 + 0.16 * Math.sin(t * Math.PI)) * ra; return { p: [x, y, Math.max(z, h.front(x / K / h.s.wide, (y - h.J[1]) / K / h.s.high)[2] + 0.0045 * K)], out: [0, 0.4, 1] } }), 0.0062 * K, 0.004 * K, { round: 1 })
    for (const x of [1, -1]) { const e = x > 0 ? a : b, p0: V3 = [e.at[0] + x * ra, e.at[1] + 0.12 * ra, z - ra * 0.12], ear = h.at(x * 0.0795, 0.112, -0.012); band(H, [0, 0.3, 0.6, 1].map((t): Spot => { const p = mix(p0, ear, t); return { p: [Math.sign(p[0]) * Math.max(Math.abs(p[0]), Math.abs(p0[0]) + (Math.abs(ear[0]) - Math.abs(p0[0])) * Math.pow(t, 0.6)), p[1], p[2]], out: [x, 0, 0.2] } }), 0.0055 * K, 0.0035 * K) }
  } f.patch({ ...L, ...H.arrays, bone: f.bone('head') })
}
/** A patch over an eye, with its ribbon round the head. */
export function eyepatch(f: Figure, h: Head, e: { at: V3; r: number }, c: V3) {
  const { K } = h, H = new Heap(), S = 14, L = { region: f.region('leather', c), c, rough: 0.62, stuff: STUFF.plain.id, bone: f.bone('head') }, rows: [number, number][] = [[1.34, 0.78], [1.28, 0.98], [0.8, 1.08], [0.4, 1.11]]
  rows.forEach(([r, z]) => { for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2, y = Math.sin(a), n = unit([Math.cos(a) * r * 0.6, y * r * 0.6, z]); H.corner([e.at[0] + Math.cos(a) * r * e.r, e.at[1] + (y * r - (y < 0 ? 0.12 * r : 0)) * e.r, e.at[2] + z * e.r], n) } }); const m = H.corner([e.at[0], e.at[1], e.at[2] + 1.12 * e.r], [0, 0, 1])
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < S; i++) H.quad(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i); for (let i = 0; i < S; i++) H.tri(m, 3 * S + i, 3 * S + (i + 1) % S)
  const x = Math.sign(e.at[0]), line: Spot[] = []
  for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, d: V3 = [Math.sin(a), 0, Math.cos(a)], y = e.at[1] + (0.022 - 0.022 * Math.cos(a - x * 0.42)) * K + 0.03 * K * Math.max(0, Math.cos(a + x * 0.7)), q = onto(f, h.blobs, [d[0] * 0.5 * K, y, h.J[2] + d[2] * 0.5 * K], [-d[0], 0, -d[2]], 0.0115 * K); if (q) line.push(q) } band(H, line, 0.009 * K, 0.003 * K, { closed: true })
  f.patch({ ...L, ...H.arrays })
}
/** Plates: breast and back, shoulders, forearms, thighs, knees and shins. */
export function armour(w: Wardrobe, c: Cloth, gold: V3) {
  const { f, k } = w, L = { ...w.look(c, 'metal') }, trim = { ...L, c: gold }, t = f.t; w.top({ ...c, hem: 0.72, sleeves: 0, neck: 'round', thick: 0.02, folds: 0, region: 'metal', trim: gold })
  w.plates = 0.024 * k; for (const y of [0.78, 0.5, 0.22]) { const H = new Heap(); band(H, girth(f, w.all, w.high(y), 40, (0.006 + 0.012 * (0.78 - y)) * k), 0.056 * k, 0.007 * k, { closed: true }); f.patch({ ...L, ...H.arrays }) }
  for (const i of [0, 1] as const) {
    const s = SIDES[i], x = sign(i), S = f.at(`upperarm_${s}`), E = f.at(`lowerarm_${s}`), W = f.at(`hand_${s}`), T = f.at(`thigh_${s}`), C = f.at(`calf_${s}`), A = f.at(`foot_${s}`), d = unit(sub(E, S)), blobs: Blob[] = []
    for (let j = 0; j < 3; j++) { const p = add(S, d, (0.004 + j * 0.036) * k), r = (0.078 - j * 0.007) * t + w.over.arms + 0.02 * k; blobs.push({ ...ball(ARM[i], p, [r, r, r * 0.96], 0.002 * k), rot: [0, 0, x * -0.72], cut: [-r * 0.12, 0.003 * k] }) }
    f.layer({ ...L, blobs, h: 0.0105, even: false, covers: false, deep: [0.25, 0.25, 0.3] });
    const plate = (chain: number, a: V3, b: V3, ra: number, rb: number) => { f.layer({ ...L, blobs: [{ ...limb(chain, b, a, rb, ra, 0.02 * k), cut: [0, 0.004 * k] }], h: 0.0115, even: false, covers: true, deep: [0.25, 0.25, 0.3] }) }
    plate(ARM[i], mix(E, W, 0.26), mix(E, W, 0.86), 0.054 * t + w.over.arms, 0.041 * t + w.over.arms); f.layer({ ...trim, blobs: [ball(ARM[i], add(E, [0, 0, -0.012 * k]), [0.053 * t + w.over.arms, 0.053 * t + w.over.arms, 0.05 * t + w.over.arms], 0.01)], h: 0.012, even: false, covers: false })
    plate(LEG[i], mix(T, C, 0.34), mix(T, C, 0.86), 0.092 * t + w.over.legs, 0.068 * t + w.over.legs); plate(LEG[i], mix(C, A, 0.14), mix(C, A, 0.84), 0.066 * t + w.over.legs, 0.05 * t + w.over.legs)
    f.layer({ ...trim, blobs: [ball(LEG[i], add(C, [0, 0, 0.014 * k]), [0.062 * t + w.over.legs, 0.064 * t + w.over.legs, 0.06 * t + w.over.legs], 0.01), ball(LEG[i], add(C, [x * 0.045 * k, 0, 0]), [0.02 * k + w.over.legs, 0.034 * k, 0.034 * k], 0.02 * k)], h: 0.012, even: false, covers: false })
  }
}

/** Beards by kind. */
export function beard(f: Figure, h: Head, kind: string, o: { c: V3; long: number; full: number; seed: string; mouth: V3; wide: number }) {
  const { K } = h, rng = new Rng(`beard ${o.seed}`), region = f.region('hair', o.c), L: Look = { region, c: o.c, rough: 0.55, metal: 0, glow: 0, stuff: STUFF.hair.id, d: o.c, much: 0, size: 0.03 }, low = new Heap(), high = new Heap(), J = h.J, skin = (x: number, y: number): V3 => { const p = h.front(x, y), q = sub(p, J); return p[2] > J[2] ? p : add(J, q) }, out = (p: V3): V3 => unit([p[0] * 1.1, (p[1] - h.at(0, 0.05, 0)[1]) * 0.7, p[2] - h.at(0, 0, 0.0)[2] + 0.02 * K])
  const Y = (o.mouth[1] - J[1]) / K / h.s.high, w = o.wide / K / h.s.wide, tuft = (H: Heap, x: number, y: number, long: number, way: V3, wide: number, thick: number) => { const a = add(skin(x, y), out(skin(x, y)), -0.004 * K), n = out(a), P: V3[] = [], O: V3[] = []; for (let i = 0; i <= 6; i++) { const t = i / 6; P.push(add(add(a, unit(way), long * K * t), n, (0.011 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) + 0.002) * K)); O.push(n) } lock(H, P, O, wide * K, thick * K * o.full, rng.range(0.86, 1.1), 0.15) }
  const lip = (curl: number, long: number, thick: number) => { for (const s of [1, -1]) for (let j = 0; j < 3; j++) { const P: V3[] = [], O: V3[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8, x = s * (0.002 + (w * 1.12 + 0.018 * long) * t), y = Y + 0.0165 - 0.004 * j - (0.012 + 0.006 * j) * t * t * (curl > 0 ? 0.6 : 1.5) + curl * 0.03 * Math.pow(t, 3.2), p = skin(Math.sign(x) * Math.min(Math.abs(x), 0.05), Math.min(y, 0.07)), over = Math.max(0, Math.abs(x) - 0.05); P.push(add([p[0] + s * over * K, h.at(0, y, 0)[1], p[2]], [0, 0, 1], (0.007 + 0.006 * Math.sin(Math.PI * t)) * K)); O.push(unit([s * 0.4 * t, 0.25, 1])) } lock(high, P, O, 0.0085 * K * thick, 0.0075 * K * o.full, rng.range(0.88, 1.08), curl > 0 ? 0.12 : 0.2) } }
  if (kind === 'moustache') lip(0, 1, 1.15); else if (kind === 'handlebar') lip(1, 1.7, 1)
  else if (kind !== 'stubble') {
    const goat = kind === 'goatee', long = kind === 'long' ? 2.6 : kind === 'braided' ? 1.4 : 1, side = goat ? 0.024 : 0.068; if (kind !== 'goatee') lip(0, 0.6, 1.1); else lip(0, 0.2, 0.8)
    for (let r = 0; r < (goat ? 4 : 6); r++) { const n = goat ? 5 : 9, y = (goat ? 0.012 : 0.034) - r * 0.0105; for (let i = 0; i < n; i++) { const u = (i + 0.5 * (r % 2)) / (n - 1) * 2 - 1, x = u * side, q = Math.abs(u); if (q > 1.05) continue; const yy = y + q * q * (goat ? 0.004 : 0.042); if (Math.abs(x) < w * 1.05 && yy > Y - 0.017) continue; const len = (0.026 + 0.024 * (1 - q)) * o.long * (1 + (long - 1) * Math.max(0, 1 - q * 1.6) * (r / 5)); tuft(low, x, yy, len, [u * 0.3, -1, 0.16 + 0.12 * (1 - q)], 0.0135, 0.0095) } }
    if (kind === 'long' || kind === 'braided') { // the end of it swings
      const top = h.jaw(0, -0.018, 0.074), end = 0.17 * o.long * (kind === 'long' ? 1 : 1.15), s = strand(f, 'beard', 'head', Array.from({ length: 5 }, (_, i) => add(top, [0, -end * i / 4, 0.022 * Math.sin(i / 4 * 2)], K)), 1.4), H = new Heap()
      if (kind === 'long') for (const x of [-0.55, 0.55, 0]) hang(H, { ...s, path: s.path.map((p, i) => add(p, [x * 0.034 * (1 - i / 5), 0, x ? -0.005 : 0.004], K)) }, (t) => [0.024 * K * (1 - 0.72 * t * t), 0.017 * K * (1 - 0.6 * t)], [0, 0, 1], 12, (t, a) => (0.9 + 0.2 * t) * (1 + 0.07 * Math.sin(a * 5)))
      else hang(H, s, (t) => { const b = 0.72 + 0.28 * Math.abs(Math.sin(t * Math.PI * 5)); return [0.021 * K * b * (1 - 0.35 * t), 0.018 * K * b * (1 - 0.35 * t)] }, [0, 0, 1], 24); f.patch({ ...L, ...H.arrays })
    }
  }
  if (low.n) f.patch({ ...L, ...low.arrays, dim: false, bone: f.bone('jaw') }); if (high.n) f.patch({ ...L, ...high.arrays, dim: false, bone: f.bone('head') })
}
