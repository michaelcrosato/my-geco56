// What stands around tracks that have no landscape: a skyline for streets, giant toys for the nursery floor.
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import type { Rng } from '../../core/math'
import { hook, type Hook } from '../../gpu/shader'
import { egg, lathe, rbox, type P3 } from '../../kit/garage/bodyshop'
import type { Furniture, Spot } from './furniture'

/** A place beside the road: how far it is from every stretch of it, and the ground there. */
export interface Site { /** Places beside the road, about every so many metres on both sides, this far from its edge. */ along(step: number, away: number): { x: number; z: number; yaw: number }[]; /** Metres to the nearest edge of the road. */ clear(x: number, z: number): number; ground(x: number, z: number): number }
export interface Tower { x: number; y: number; z: number; yaw: number; w: number; h: number; d: number; color: string }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), Y = new Vector3(0, 1, 0), WALLS = ['#d8c4a0', '#c2694a', '#8fa8bd', '#eadfca', '#a5563f', '#9cc0c4', '#e0a868', '#7f93ad', '#d98d6a', '#f0d9a8']

/** Rows of buildings: low ones near the road, towers behind. */
export function skyline(site: Site, rng: Rng, neon: boolean): Tower[] {
  const out: Tower[] = [], add = (step: number, away: () => number, w: [number, number], h: [number, number]) => { for (const a of site.along(step, 0)) {
    const W = rng.range(...w), D = rng.range(...w), r = Math.hypot(W, D) / 2, far = away() + D / 2, x = a.x + Math.sin(a.yaw) * far, z = a.z + Math.cos(a.yaw) * far
    if (site.clear(x, z) < r + 5 || out.some((o) => Math.hypot(o.x - x, o.z - z) < (r + Math.hypot(o.w, o.d) / 2) * 0.82)) continue
    out.push({ x, y: site.ground(x, z) - 0.5, z, yaw: a.yaw, w: W, d: D, h: rng.range(...h) * (rng.chance(0.12) ? 1.6 : 1), color: neon ? rng.pick(['#1b1e30', '#22253c', '#171a28', '#2a2440']) : rng.pick(WALLS) })
  } }
  add(26, () => rng.range(9, 14), [13, 22], neon ? [14, 34] : [9, 24]); add(34, () => rng.range(42, 66), [18, 30], [30, 74]); add(60, () => rng.range(95, 130), [24, 38], [50, 110]); return out
}
/** Rows of windows, shops at the foot and a ledge at the top, painted on a box: they light up when it gets dark. on: metres from the middle of the foot; own: a number for each tower. */
const WINDOWS: Hook = {
  name: 'towers', vary: 'on: vec3f, side: vec3f, size: vec3f, @flat own: f32',
  vertex: 'v.size = vec3f(length(in.im0.xyz), length(in.im1.xyz), length(in.im2.xyz)); v.on = p * v.size; v.side = n; v.own = fract(sin(dot(in.im3.xz, vec2f(12.9898, 78.233))) * 43758.5);',
  defs: 'fn luck(q: vec2f, own: f32) -> f32 { return fract(sin(dot(q, vec2f(41.31, 289.17)) + own * 91.7) * 7331.73); }',
  surface: /* wgsl */`
  let way = abs(v.side); s.rough = 0.85;
  if (way.y > 0.5) { s.albedo = s.albedo * 0.175 + 0.1; }
  else {
    let x = select(v.on.x, v.on.z, way.x > 0.5); let wide = select(v.size.x, v.size.z, way.x > 0.5); let y = v.on.y; let tall = v.size.y; let shop = y < 4.4;
    let cell = select(select(vec2f(1.7, 3.6), vec2f(2.3, 3.4), v.own < 0.7), vec2f(3.4, 3.6), v.own < 0.34); let frame = select(select(select(vec2f(0.05, 0.14), vec2f(0.24, 0.18), v.own < 0.7), vec2f(0.2, 0.22), v.own < 0.34), vec2f(0.07, 0.1), shop);
    let many = floor(select((wide - 1.2) / cell.x, wide / 4.6, shop)); let q = select(vec2f((x + many * cell.x * 0.5) / cell.x, (y - 4.6) / cell.y), vec2f((x + wide * 0.5) * many / wide, (y - 0.9) / 3.0), shop);
    let id = floor(q); let f = fract(q); let aa = fwidth(q) + 1e-4; let far = smoothstep(0.35, 1.0, max(aa.x, aa.y)); let open = smoothstep(frame - aa, frame + aa, f) * (1.0 - smoothstep(1.0 - frame - aa, 1.0 - frame + aa, f));
    let there = q.x >= 0.0 && q.x <= many && q.y >= 0.0 && y <= tall - 1.7; let pane = select(0.0, mix(open.x * open.y, 0.4, far), there); let lit = mix(select(step(0.52, luck(id + floor(v.side.xz * 2.0 + 0.5), v.own)), 1.0, shop), 0.45, far);
    s.albedo *= (0.86 + 0.14 * smoothstep(0.0, 9.0, y)) * select(1.0, 1.14, y >= tall - 1.1 || abs(y - 4.6) <= 0.22) * (0.95 + 0.1 * luck(vec2f(floor(y / cell.y), 1.0), v.own));
    s.albedo = mix(s.albedo, mix(vec3f(0.045, 0.07, 0.1), vec3f(0.12, 0.2, 0.28), luck(id, v.own)), pane); s.rough = mix(0.85, 0.12, pane);
    var glow = mix(vec3f(1.0, 0.72, 0.4), vec3f(0.75, 0.88, 1.0), step(0.72, luck(id * 1.7 + 3.0, v.own))) * pane * lit * (1.0 - smoothstep(0.25, 1.1, max(g.sunColor.r, g.sunColor.g))) * select(1.05, 1.7, shop);
#if NEON
    let e = min(wide * 0.5 - abs(x), min(tall - y, y)); let a = select(m.tN1, m.tN2, v.own >= 0.5); let b = select(m.tN2, m.tN1, v.own >= 0.5);
    glow = glow * 0.55 + a * (exp(-e * e * 14.0) * 2.6 + exp(-e * 1.3) * 0.22) + b * exp(-pow2((wrap(y, 14.0) - 7.0) / 0.16)) * 1.3 * step(0.4, fract(v.own * 7.0));
#endif
    s.glow += glow;
  }`,
}
/** Draws towers with rows of windows that light up when it gets dark. neon: tubes of these two colours along their edges. */
export function towers(list: Tower[], neon?: [string, string]): InstancedMesh {
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat = new MeshStandardMaterial({ roughness: 1 }); mat.name = 'towers'; hook(mat, neon ? { ...WINDOWS, flags: { NEON: 1 }, uniforms: { tN1: { value: new Color(neon[0]) }, tN2: { value: new Color(neon[1]) } } } : WINDOWS)
  const m = new InstancedMesh(box, mat, list.length); list.forEach((t, i) => { m.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(Y, t.yaw), _s.set(t.w, t.h, t.d))); m.setColorAt(i, new Color(t.color)) }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noCollide = true; m.name = 'towers'; return m
}

const LIE: P3 = [0, 0, Math.PI / 2]
/** Things from a toy box, metres tall, scattered around the track. */
export function toys(F: Furniture, site: Site, rng: Rng, count: number) {
  const kinds = [
    F.shape((s) => { s.put(rbox(5, 5, 5, 0.5, 3), 'own', { at: [0, 2.5, 0] }); for (const [x, y, z, a, b] of [[0, 2.5, 2.52, 0, 0], [0, 2.5, -2.52, Math.PI, 0], [2.52, 2.5, 0, Math.PI / 2, 0], [-2.52, 2.5, 0, -Math.PI / 2, 0], [0, 5.02, 0, 0, -Math.PI / 2]] as const) s.put(rbox(3.9, 3.9, 0.12, 0.05), 'white', { at: [x, y, z], rot: [b, a, 0] }) }, 1),
    F.shape((s) => { const w = { c: '#e8b98a', r: 0.7 }; s.put(lathe([[0, 6.6], [0.9, 6.6], [0.9, -4.6]], 6), 'own', { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0.9, -4.6], [0.24, -6.6], [0, -6.6]], 12), w, { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0.245, -6.6], [0.02, -7.35], [0, -7.35]], 12), 'dark', { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0, 7.5], [0.95, 7.5], [0.95, 6.55], [0, 6.55]], 18), 'steel', { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0, 8.6], [0.7, 8.6], [0.9, 8.3], [0.9, 7.45]], 18), { c: '#f59ab0', r: 0.8 }, { at: [0, 0.8, 0], rot: LIE }) }, 1),
    F.shape((s) => { s.put(egg(2.6, 2.6, 2.6, { seg: 30 }), 'own', { at: [0, 2.6, 0], rot: [0.5, 0, 0.35] }); s.put(lathe([[2.44, -1.02], [2.61, -0.5], [2.655, 0], [2.61, 0.5], [2.44, 1.02]], 34, 2), 'white', { at: [0, 2.6, 0], rot: [0.5, 0, 0.35] }) }, 1.2),
    F.shape((s) => { let y = 0; for (const [w, h, d, a, c] of [[9, 1.5, 6.4, 0, 'own'], [8, 1.2, 5.8, 0.25, 'accent'], [6.6, 1.7, 4.8, -0.2, 'paint']] as const) { s.put(rbox(w, h, d, 0.14), c, { at: [0, y + h / 2, 0], rot: [0, a, 0] }); s.put(rbox(w - 0.3, h - 0.36, d, 0.04), 'white', { at: [0.32, y + h / 2, 0.06], rot: [0, a, 0] }); y += h } }, 1),
    F.shape((s) => { s.put(rbox(3.6, 3.6, 3.6, 0.55, 4), 'white', { at: [0, 1.8, 0] }); const dot = (x: number, y: number, z: number, r: P3) => s.put(egg(0.34, 0.34, 0.08, { seg: 14 }), 'dark', { at: [x, y, z], rot: r }); dot(0, 1.8, 1.79, [0, 0, 0]); for (const a of [-0.85, 0.85]) { dot(1.79, 1.8 + a, a, [0, Math.PI / 2, 0]); dot(-1.79, 1.8 + a, a, [0, Math.PI / 2, 0]); for (const b of [-0.85, 0.85]) { dot(a, 1.8 + b, -1.79, [0, 0, 0]); dot(a, 3.59, b, [Math.PI / 2, 0, 0]) } } dot(-1.79, 1.8, 0, [0, Math.PI / 2, 0]) }, 1),
  ], sizes = [3.6, 8.4, 2.7, 5.6, 2.6], spots: Spot[][] = kinds.map(() => []), all: { x: number; z: number; r: number }[] = []
  for (const a of rng.shuffle(site.along(17, 0))) { if (all.length >= count) break; const k = rng.weighted({ 0: 3, 1: 2.4, 2: 2, 3: 1.6, 4: 1.6 }) as any as number, s = rng.range(0.8, 1.35), r = sizes[k] * s, far = r + rng.range(5, 22), x = a.x + Math.sin(a.yaw) * far, z = a.z + Math.cos(a.yaw) * far; if (site.clear(x, z) < r + 3 || all.some((o) => Math.hypot(o.x - x, o.z - z) < r + o.r + 1)) continue; all.push({ x, z, r }); spots[k].push({ x, y: site.ground(x, z), z, yaw: rng.range(0, 6.28), s, color: rng.pick(['#e8322c', '#2f7de0', '#ffc814', '#37b34a', '#ff7ab8', '#8a4fe0', '#ff8a1f']) }) }
  kinds.forEach((g, k) => F.many(g, spots[k]))
}
