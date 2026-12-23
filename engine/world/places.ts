// Places for the realistic landscapes, built of scanned wood, canvas and iron: a cabin one can enter, a camp, a pier; and what stands along a road.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import type { Game } from '../game'
import type { Rng } from '../core/math'
import type { Prop } from './props'

export interface PlaceKit { g: Game; rng: Rng; /** Height of the ground. */ y: (x: number, z: number) => number; /** Height of the water, if there is any. */ low: number | null }
export interface PlaceDef { /** Ground it takes. */ r: number; /** Radius that is made level. */ level: number; make: (k: PlaceKit, x: number, z: number, yaw: number) => void }
type P3 = [number, number, number]
/** Turns places of a plan (x to its left, z ahead) into places in the world. */
const plan = (x: number, y: number, z: number, yaw: number) => (a: number, h: number, b: number): P3 => [x + a * Math.cos(yaw) + b * Math.sin(yaw), y + h, z - a * Math.sin(yaw) + b * Math.cos(yaw)]
/** Flat faces from corners, both sides seen, with the texture at its real size. */
function faces(list: P3[][], tile = 1): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], a = new Vector3(), b = new Vector3(), n = new Vector3(); for (const f of list) {
    a.set(f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]); b.set(f[f.length - 1][0] - f[0][0], f[f.length - 1][1] - f[0][1], f[f.length - 1][2] - f[0][2]); n.crossVectors(a, b).normalize(); a.normalize(); b.crossVectors(n, a); const at = (p: P3) => { pos.push(...p); const d = [p[0] - f[0][0], p[1] - f[0][1], p[2] - f[0][2]]; uv.push((d[0] * a.x + d[1] * a.y + d[2] * a.z) / tile, (d[0] * b.x + d[1] * b.y + d[2] * b.z) / tile) }
    for (let i = 1; i + 1 < f.length; i++) { at(f[0]); at(f[i]); at(f[i + 1]) }
  } const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
/** Hanging wires as thin three-sided tubes, all in one geometry. */
function wires(list: [P3, P3, number][], r: number): BufferGeometry {
  const pos: number[] = [], idx: number[] = [], N = 10; for (const [a, b, sag] of list) { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / l, sz = (b[0] - a[0]) / l, n = sag > 0.05 ? N : 1, o = pos.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, h = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t; pos.push(x + sx * r, h - r * 0.6, z + sz * r, x - sx * r, h - r * 0.6, z - sz * r, x, h + r, z); if (i) for (let k = 0; k < 3; k++) { const p = o + (i - 1) * 3 + k, q = o + (i - 1) * 3 + (k + 1) % 3; idx.push(p, q, q + 3, p, q + 3, p + 3) } } }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g
}
/** Library things that a place would like: left out where the file does not have them. */
const has = (g: Game, n: string) => g.assets.has('model', n), mat = (g: Game, base: string, or: string, color?: string): any => g.assets.has('material', base) ? { base, ...(color ? { color } : {}) } : { color: or }

export const REAL_PLACES: Record<string, PlaceDef> = {
  cabin: { r: 8, level: 6.5, make: ({ g, y, rng }, x, z, yaw) => {
    const W = 6.4, D = 5, H = 2.45, T = 0.2, at = plan(x, y(x, z) + 0.22, z, yaw), log = mat(g, 'log_wall', '#6b5a48', '#8e8a84'), plank = mat(g, 'planks_old', '#6a5d50'), tin = mat(g, 'metal_corrugated_rusty', '#6d5a4c', '#a8a29a'), box = (a: number, h: number, b: number, size: P3, m: any) => g.box({ pos: at(a, h, b), rot: yaw, size, mat: m, body: 'static' })
    box(0, -0.2, 0, [W + 0.1, 0.4, D + 0.1], mat(g, 'concrete_worn', '#77736b')); box(0, 0.03, 0, [W - 0.1, 0.06, D - 0.1], plank); box(0, -0.09, D / 2 + 0.95, [W, 0.18, 1.9], plank)
    // front with a door, two sides with a window, a closed back
    const wall = (from: number, to: number, side: 0 | 1, off: number, hole?: [number, number, number, number]) => { const put = (a: number, b: number, lo: number, hi: number) => { if (b - a < 0.02 || hi - lo < 0.02) return; const m = (a + b) / 2, h = (lo + hi) / 2; box(side ? off : m, h, side ? m : off, side ? [T, hi - lo, b - a] : [b - a, hi - lo, T], log) }; if (!hole) return put(from, to, 0, H); const [a, b, lo, hi] = hole; put(from, a, 0, H); put(b, to, 0, H); put(a, b, 0, lo); put(a, b, hi, H) }
    wall(-W / 2, W / 2, 0, D / 2 - T / 2, [-0.55, 0.5, 0, 2.05]); wall(-W / 2, W / 2, 0, -D / 2 + T / 2); wall(-D / 2 + T, D / 2 - T, 1, -W / 2 + T / 2, [-0.6, 0.6, 0.95, 1.85]); wall(-D / 2 + T, D / 2 - T, 1, W / 2 - T / 2, [-0.6, 0.6, 0.95, 1.85])
    for (const s of [-1, 1]) { box(s * (W / 2 - T / 2), 1.4, 0, [0.05, 0.9, 0.05], plank); box(s * (W / 2 - T / 2), 1.4, 0, [0.05, 0.05, 1.2], plank); box(s * (W / 2 - 0.15), 1.1, D / 2 + 1.7, [0.14, 2.35, 0.14], plank) }
    const R = 1.75, e = 0.45, d0 = -D / 2 - e, d1 = D / 2 + 2.1, hw = W / 2 + e, low = H - e * R / (W / 2), roof = faces([[[-hw, low, d1], [0, H + R, d1], [0, H + R, d0], [-hw, low, d0]], [[0, H + R, d1], [hw, low, d1], [hw, low, d0], [0, H + R, d0]]], 1.6); g.mesh(roof, { pos: at(0, 0.02, 0), rot: yaw, mat: { ...tin, both: true }, shape: 'mesh', body: 'static' } as any)
    g.mesh(faces([[[-W / 2, H, D / 2 - 0.1], [W / 2, H, D / 2 - 0.1], [0, H + R, D / 2 - 0.1]], [[W / 2, H, -D / 2 + 0.1], [-W / 2, H, -D / 2 + 0.1], [0, H + R, -D / 2 + 0.1]]], 1.4), { pos: at(0, 0, 0), rot: yaw, mat: { ...plank, both: true }, body: 'none' })
    const door: Prop = g.box({ pos: at(-0.98, 1.03, D / 2 + 0.38), rot: yaw + 1.2, size: [1, 2.02, 0.06], mat: plank, body: 'none' }); void door
    const put = (n: string, a: number, b: number, turn: number, h = 0.06, o: any = {}) => { if (has(g, n)) return g.prop(n, { pos: at(a, h, b), rot: yaw + turn, ...o }) }
    put('real_stove_barrel', -2.45, -1.75, 0.3); put('real_bed_iron', 2.2, -1.2, 0); put('real_table_wood', -2.1, 0.9, 1.57); put('real_lantern_oil', -2.1, 0.95, rng.range(0, 6), 0.82, { lit: true, body: 'none' }); put('real_bucket_wood_1', 2.4, 1.7, 1); put('real_axe_wood', 1.4, D / 2 + 0.3, 0, 0.02, { body: 'none' })
  } },
  camp: { r: 7, level: 5, make: ({ g, y, rng }, x, z, yaw) => {
    const at = plan(x, y(x, z), z, yaw), put = (n: string, a: number, b: number, turn: number, o: any = {}) => { if (has(g, n)) return g.prop(n, { pos: at(a, 0, b), rot: yaw + turn, ...o }) }
    const tent = (a: number, b: number, turn: number, color: string) => { const w = 1.15, h = 1.45, l = 1.5, p = at(a, 0, b); g.mesh(faces([[[-w, 0, l], [0, h, l], [0, h, -l], [-w, 0, -l]], [[0, h, l], [w, 0, l], [w, 0, -l], [0, h, -l]], [[w, 0, -l], [-w, 0, -l], [0, h, -l]], [[-w, 0, l], [-w * 0.5, 0, l + 0.12], [0, h, l]], [[w * 0.5, 0, l + 0.12], [w, 0, l], [0, h, l]]], 0.8), { pos: p, rot: yaw + turn, mat: { ...mat(g, 'fabric_canvas', color, color), both: true }, shape: 'mesh', body: 'static' } as any); g.box({ pos: [p[0], p[1] + 0.02, p[2]], rot: yaw + turn, size: [2, 0.03, 2.8], mat: mat(g, 'burlap', '#4a4236', '#8d8372'), body: 'none' }) }
    tent(-2.7, -2.2, 0.75, '#8f8a6c'); tent(2.9, -2, -0.8, '#76806a'); put('real_fire_pit', 0, 0.4, 0); g.fx('bonfire', at(0, 0.12, 0.4), { scale: 0.32 } as any)
    put('real_log_dead_1', -1.9, 1.5, 0.7); put('real_log_dead_2', 1.9, 1.7, -0.7); put('real_bucket_wood_1', 3.1, 0.9, 1); put('real_kettle', 0.95, 0.9, rng.range(0, 6), { body: 'none' }); put('real_axe_wood', -1.2, 3, 2, { body: 'none' }); put('real_crate_military', -3.9, 0.4, 0.4); put('real_lantern_oil', -3.9, 1.2, 0, { lit: true, body: 'none' })
  } },
  pier: { r: 9, level: 0, make: ({ g, y, low }, x, z, yaw) => {
    // it starts on the bank and runs to where the water is deep, whatever way it was turned
    const top = (low ?? y(x, z)) + 0.55; let best = yaw, deep = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283185, h = y(x + Math.sin(a) * 11, z + Math.cos(a) * 11) + y(x + Math.sin(a) * 6, z + Math.cos(a) * 6); if (h < deep) { deep = h; best = a } }
    const at = plan(x, top, z, best), plank = mat(g, 'planks_old', '#6a5d50'), L = 13; g.box({ pos: at(0, -0.02, L / 2 - 1), rot: best, size: [1.9, 0.09, L], mat: plank, body: 'static' }); for (const s of [-1, 1]) g.box({ pos: at(s * 0.8, -0.16, L / 2 - 1), rot: best, size: [0.14, 0.2, L], mat: plank, body: 'none' })
    for (let b = 0.4; b < L - 0.9; b += 2.6) for (const s of [-1, 1]) { const p = at(s * 0.98, 0, b), foot = Math.min(y(p[0], p[2]), top - 0.4) - 0.5, h = top + 0.75 - foot; g.cylinder({ pos: [p[0], foot + h / 2, p[2]], r: 0.09, h, mat: mat(g, 'wood_dark', '#4e443a'), body: 'static' }) }
    if (has(g, 'real_bucket_wood_1')) g.prop('real_bucket_wood_1', { pos: at(0.6, 0.03, L - 2.2), rot: 1 })
  } },
}

export interface RoadsideOptions {
  /** Metres across. Default 4.5. */ width?: number
  /** Power poles with hanging wires along its left side. Default true in a 'real' landscape. */ poles?: boolean
  /** A wire fence along its right side. Default false. */ fence?: boolean
  /** Puddles in its ruts. Default true. */ puddles?: boolean
}
/** Everything that stands along a road. line: its middle, about a metre apart. */
export function roadside(g: Game, line: { x: number; z: number }[], w: number, o: RoadsideOptions, y: (x: number, z: number) => number, room: (x: number, z: number, r: number) => void) {
  const beside = (i: number, off: number) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: line[i].x + (b.z - a.z) / l * off, z: line[i].z - (b.x - a.x) / l * off, yaw: Math.atan2(b.x - a.x, b.z - a.z) } }, each = (step: number, fn: (i: number) => void) => { let run = step; for (let i = 0; i < line.length; i++) { if (i) run += Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z); if (run >= step) { run = 0; fn(i) } } }
  const dark = { color: '#1c1b1a', rough: 0.7 }
  if (o.poles && has(g, 'real_power_pole_2')) { const arms: P3[][] = []; each(27, (i) => { const p = beside(i, w / 2 + 2.4), h = y(p.x, p.z); room(p.x, p.z, 1.4); g.prop('real_power_pole_2', { pos: [p.x, h - 0.1, p.z], rot: p.yaw }); arms.push([-0.5, 0.5].map((s): P3 => [p.x + Math.cos(p.yaw) * s, h + 5.75, p.z - Math.sin(p.yaw) * s])) }); const list: [P3, P3, number][] = []; for (let i = 1; i < arms.length; i++) for (const k of [0, 1]) list.push([arms[i - 1][k], arms[i][k], 0.75]); if (list.length) g.mesh(wires(list, 0.011), { mat: dark, body: 'none', pos: [0, 0, 0] }) }
  if (o.fence) { const tops: P3[] = []; each(3.2, (i) => { const p = beside(i, -(w / 2 + 1.5)), h = y(p.x, p.z); room(p.x, p.z, 0.5); g.cylinder({ pos: [p.x, h + 0.5, p.z], r: 0.055, h: 1.35, mat: mat(g, 'wood_dark', '#574b3f', '#a39a8c'), rot: (i * 0.7) % 6 }); tops.push([p.x, h, p.z]) }); const list: [P3, P3, number][] = []; for (let i = 1; i < tops.length; i++) for (const h of [0.45, 0.75, 1.05]) list.push([[tops[i - 1][0], tops[i - 1][1] + h, tops[i - 1][2]], [tops[i][0], tops[i][1] + h, tops[i][2]], 0.02]); if (list.length) g.mesh(wires(list, 0.004), { mat: { color: '#6b6660', rough: 0.6 }, body: 'none', pos: [0, 0, 0] }) }
}
