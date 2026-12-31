// The castle in the north, half of it a ruin. Its roof is a part of the lap; its great tower is what one sees from everywhere, and has a bell on
// top. Nobody says how one gets up there: ivy, a ledge, edges, bars, a pole and what else one has learned below lead round it from storey to
// storey, each narrower than the one under it. Down it goes under the cloth, over the whole garden into the lake.
import { THREE, type Game } from 'geco'
import { greatBell } from './bells'
import type { V3 } from './mason'
import { SIZE } from './sizes'
import type { Yard } from './yard'

const { roof: ROOF } = SIZE, LEFT = Math.PI / 2, BACK = Math.PI, RAD = Math.PI / 180, VIOLET = '#7d5bb5'

// ---- what castles are made of ----
/** Teeth along the edge of a roof. */
function teeth(y: Yard, [x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number], up: number) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.45)), turn = Math.atan2(x1 - x0, z1 - z0)
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u; y.block('stone', [x, up + 0.34, z], [0.44, 0.7, 0.84], { turn, round: 0.03 }).block('trim', [x, up + 0.72, z], [0.54, 0.09, 0.94], { turn, round: 0.03 }) }
}
/** What is left of a wall along x: how high it still is, at places equally far apart, and pointed windows that one sees through: metres from its middle. */
export function ruin(y: Yard, [x, z]: readonly [number, number], long: number, tops: readonly number[], o: { turn?: number; windows?: readonly number[]; thick?: number; sill?: number } = {}) {
  const n = tops.length, at = (i: number) => (i / n - 0.5) * long, line: [number, number][] = [[-long / 2, -0.3], [long / 2, -0.3]], sill = o.sill ?? 1.2, thick = o.thick ?? 0.5; for (let i = n - 1; i >= 0; i--) line.push([at(i + 1), tops[i]], [at(i), tops[i] - (i % 2) * 0.12])
  const hole = (u: number, a: number): [number, number][] => [[u - a, sill - (a - 0.42)], [u - a, sill + 1.1], [u - a * 0.7, sill + 1.1 + a * 0.8], [u, sill + 1.1 + a * 1.5], [u + a * 0.7, sill + 1.1 + a * 0.8], [u + a, sill + 1.1], [u + a, sill - (a - 0.42)]], holes = (o.windows ?? []).map((u) => hole(u, 0.42))
  const { turn = 0 } = o, c = Math.cos(turn), v = Math.sin(turn); tops.forEach((h, i) => { const u = at(i + 0.5); y.block('stone', [x + u * c, h / 2 - 0.15, z - u * v], [long / n, h + 0.3, thick], { turn, bare: true }) }) // solid, for a shell is a gap to whoever squeezes through gaps
  y.prism('stone', line, thick, [x, 0, z], turn, { air: true, holes }); for (const u of o.windows ?? []) y.prism('trim', hole(u, 0.56), thick + 0.12, [x, 0, z], turn, { air: true, holes: [hole(u, 0.42)] })
}
/** A window with a pointed arch, by the middle of its sill on the wall, and the way it looks out. */
export function pane(y: Yard, [x, up, z]: V3, face: number, w = 0.7, h = 1.1) {
  const arch = (a: number, b: number): [number, number][] => [[-a, -b], [a, -b], [a, h], [a * 0.72, h + a * 0.75], [0, h + a * 1.5], [-a * 0.72, h + a * 0.75], [-a, h]], out = (d: number): V3 => [x + Math.sin(face) * d, up, z + Math.cos(face) * d]
  y.prism('dark', arch(w / 2, 0), 0.05, out(0.005), face, { air: true }).prism('trim', arch(w / 2 + 0.13, 0), 0.12, out(0.03), face, { air: true, holes: [arch(w / 2, 0)] }).block('trim', [out(0.08)[0], up - 0.07, out(0.08)[2]], [w + 0.5, 0.14, 0.22], { turn: face, air: true })
}
/** A long cloth in the colours of the house. */
function banner(y: Yard, [x, up, z]: V3, face: number, long = 2.2) {
  const out = (d: number): V3 => [x + Math.sin(face) * d, up, z + Math.cos(face) * d]; y.prism('cloth', [[-0.42, 0], [0.42, 0], [0.42, -long], [0, -long - 0.4], [-0.42, -long]], 0.03, out(0.06), face, { air: true })
  y.prism('chalk', [[0, -0.42], [0.24, -0.8], [0, -1.18], [-0.24, -0.8]], 0.03, out(0.075), face, { air: true }).block('oak', [out(0.08)[0], up + 0.02, out(0.08)[2]], [1.1, 0.07, 0.07], { turn: face, air: true })
}
/** A round tower that has teeth, or under a pointed roof none. */
export function turret(y: Yard, [x, z]: readonly [number, number], r: number, h: number, roof = 0) {
  y.drum('stone', [x, -0.6, z], r, h + 0.6).drum('stone', [x, h - 0.7, z], r, 0.5, { top: r + 0.28 }).drum('stone', [x, h - 0.2, z], r + 0.28, 0.5).ring('trim', [x, h + 0.3, z], [r - 0.2, r + 0.36], 0.08)
  if (roof) return void y.drum('slate', [x, h + 0.38, z], r + 0.55, roof, { top: 0 })
  for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * Math.PI; y.block('stone', [x + Math.sin(a) * (r + 0.1), h + 0.7, z + Math.cos(a) * (r + 0.1)], [0.8, 0.66, 0.36], { turn: a, round: 0.03 }) }
}
/** Flags that wave, all of them one thing: the tops of their poles. */
function flags(g: Game, tops: readonly V3[]) {
  const N = 9, geo = new THREE.PlaneGeometry(1, 1, N * tops.length - 1, 1), at = geo.attributes.position as THREE.BufferAttribute, idx: number[] = [], W = N * tops.length; tops.forEach((_, f) => { for (let i = 0; i + 1 < N; i++) { const a = f * N + i; idx.push(a, a + W, a + 1, a + W, a + W + 1, a + 1) } }); geo.setIndex(idx)
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: VIOLET, side: THREE.DoubleSide, roughness: 0.9 })); mesh.frustumCulled = false; mesh.castShadow = false; g.scene.add(mesh)
  g.frame(() => { if (at.version && !tops.some(([x, y, z]) => g.render.eyes.sees(x + 0.75, y - 0.5, z, 1.6))) return /* nobody looks at any of them */; tops.forEach(([x, y, z], f) => { for (let i = 0; i < N; i++) { const u = i / (N - 1), w = Math.sin(g.time * 5 - u * 5 + f * 2) * 0.22 * u; for (const k of [0, 1]) at.setXYZ(k * W + f * N + i, x + u * 1.5, y - 0.05 - k * 0.8 * (1 - u * 0.55) - u * 0.22 + w * 0.25, z + w) } }); at.needsUpdate = true; geo.computeVertexNormals() })
}

// ---- the castle ----
export function castle(y: Yard) {
  // Its roof, over which the lap goes: a rib of an old bridge, a run along the chapel over a gap, a kerb. Whoever falls walks out below, and up the ladder again.
  const z = 32.5, front = z - 3.5, back = 35.8
  for (const [x, w] of [[28, 6], [16.25, 6.5], [-2, 18]]) y.block('stone', [x, (ROOF - 0.46) / 2 - 0.3, z], [w, ROOF + 0.14, 7]).block('paving', [x, ROOF - 0.08, z], [w, 0.16, 7], { round: 0.02 }).block('trim', [x, ROOF - 0.62, front - 0.03], [w, 0.14, 0.1], { air: true })
  for (const [x0, x1] of [[25, 31], [13, 17.3], [-11, 7]]) { y.block('stone', [(x0 + x1) / 2, ROOF + 0.36, back], [x1 - x0, 0.72, 0.4]); teeth(y, [x0, back], [x1, back], ROOF + 0.72) }
  y.block('oak', [22.25, ROOF - 0.15, 32.3], [5.7, 0.3, SIZE.beam]).prism('stone', [[-2.75, 0], [-2.75, -2.6], [-2.1, -1.5], [-1.1, -0.75], [0, -0.5], [1.1, -0.75], [2.1, -1.5], [2.75, -2.6], [2.75, 0]], 0.26, [22.25, ROOF - 0.3, 32.3])
  chapel(y); chimney(y); gate(y); tower(y)
  for (const x of [1.9, -10]) pane(y, [x, 1.5, front], BACK); banner(y, [7.9, 4.4, 34.09], BACK); banner(y, [12.1, 4.4, 34.09], BACK)
  flags(y.g, [[22.25, 35.2, 38.6], [-11.6, 9.9, 38.4], [-17.4, 9.9, 38.4], [40.6, 14.9, 37.6]])
}
/** What is left of the chapel: the wall with the round window, through which one sees the mountains. */
function chapel(y: Yard) {
  const round = (r: number, up: number) => Array.from({ length: 20 }, (_, i): [number, number] => [Math.sin(i / 10 * Math.PI) * r, up + Math.cos(i / 10 * Math.PI) * r])
  y.block('stone', [10, 4.2, 34.4], [8.8, 8.4, 0.6]).block('run', [10, 6.6, 34.08], [8.2, 1.3, 0.04], { air: true, round: 0.006 }).block('trim', [10, 7.32, 34.06], [8.6, 0.14, 0.12], { air: true }).block('trim', [10, 5.88, 34.06], [8.6, 0.14, 0.12], { air: true }).block('stone', [1, ROOF + 0.1, 32.5], [0.3, 0.2, 6.9], { round: 0.03 })
  y.prism('stone', [[-4.4, 0], [4.4, 0], [4.4, 0.9], [0.3, 4.9], [-0.5, 4.2], [-1.3, 4.1], [-1.7, 3.1], [-2.6, 2.6], [-2.9, 1.5], [-4.4, 0.7]], 0.6, [10, 8.4, 34.4], 0, { holes: [round(1.25, 2)] }).prism('trim', round(1.5, 2), 0.72, [10, 8.4, 34.4], 0, { air: true, holes: [round(1.22, 2)] })
  for (const a of [0, 1, 2]) y.block('trim', [10, 10.4, 34.4], [0.1, 2.5, 0.14], { air: true }).prism('trim', [[-1.25, -0.05], [1.25, -0.05], [1.25, 0.05], [-1.25, 0.05]].map(([u, v]): [number, number] => { const c = Math.cos(a * Math.PI / 3), s = Math.sin(a * Math.PI / 3); return [u * c - v * s, 2 + u * s + v * c] }), 0.14, [10, 8.4, 34.4], 0, { air: true })
}
/** The shaft is the hearth of a great kitchen that has lost its roof; above it stands the chimney. */
function chimney(y: Yard) {
  y.prism('dark', [[-1.15, 0], [1.15, 0], [1.15, 1.7], [0, 2.3], [-1.15, 1.7]], 0.04, [35, 0, 33.49], BACK, { air: true }).block('oak', [35, 2.5, 33.38], [2.9, 0.3, 0.3], { air: true })
  y.block('stone', [35, 9.4, 34.5], [2.6, 4.6, 1.8]).block('trim', [35, 11.6, 34.5], [2.9, 0.2, 2.1], { round: 0.04 }).block('stone', [35, 12.1, 34.5], [2.2, 0.9, 1.4]).block('trim', [35, 12.6, 34.5], [2.5, 0.18, 1.7], { round: 0.04 }); if (y.g.render.quality.name !== 'low') y.g.fx('smoke', [35, 12.8, 34.5], { scale: 0.8, color: '#f2eee8' })
  turret(y, [40.6, 37.6], 2, 9.4, 4.4); pane(y, [40.6 - 0.9, 6.2, 37.6 - 1.8], BACK + 0.46, 0.5, 0.9)
}
/** Two towers with a gate between them; its grate is up, and behind it one sees the town. */
function gate(y: Yard) {
  const x = -14.5, z = 38.4; for (const s of [-1, 1]) { turret(y, [x + s * 2.9, z], 1.5, 7); pane(y, [x + s * 2.9, 3.4, z - 1.5], BACK, 0.3, 1.1) } banner(y, [x, 6.2, z - 0.66], BACK, 1.2)
  y.prism('stone', [[-1.6, 3], [-1.1, 3.9], [0, 4.4], [1.1, 3.9], [1.6, 3], [1.6, 6.4], [-1.6, 6.4]], 1.2, [x, 0, z]).block('trim', [x, 6.45, z], [3.2, 0.12, 1.3], { round: 0.03 }); teeth(y, [x - 1.5, z - 0.45], [x + 1.5, z - 0.45], 6.5)
  for (let i = -3; i <= 3; i++) y.block('dark', [x + i * 0.4, 4, z], [0.07, 1.5, 0.07], { air: true })
}

// ---- the great tower ----
/** Its middle; and of its four storeys how thick they are and how high each ends. */
export const TOWER = { at: [22.25, 38.6], r: [4.8, 4, 3.2, 2.6], up: [8.9, 12.3, 17.9, 24.2] } as const
/** A place on it as the garden sees it: degrees to the left of its front, metres from its middle, height. */
export const onTower = (deg: number, r: number, up: number): V3 => [TOWER.at[0] + Math.sin(deg * RAD) * r, up, TOWER.at[1] - Math.cos(deg * RAD) * r]
/** Which way looks what stands there with its back to it. */
const away = (deg: number) => BACK - deg * RAD, part = (a: number, b: number): readonly [number, number] => [away(b), away(a)]
function tower(y: Yard) {
  const { g } = y, { at: [x, z], r, up } = TOWER, floor = up[3], from = [-0.6, ...up]
  r.forEach((k, i) => { y.drum('stone', [x, from[i], z], k, up[i] - from[i], { sides: 36 }).ring('trim', [x, up[i] - 0.2, z], [k - 0.3, k + 0.08], 0.2) })
  // Onto the first storey: ivy, from the roof of the castle.
  y.block('stone', [18.4, ROOF - 0.4, 36.4], [2.2, 0.8, 0.8]).block('paving', [18.4, ROOF - 0.05, 36.4], [2.2, 0.1, 0.8]); g.ivy({ at: y.to(...onTower(-46, r[0] + 0.02, ROOF - 0.4)), size: [3, up[0] - ROOF + 0.4], rot: away(-46), round: r[0], bloom: true })
  // A buttress leaves only a ledge there. Behind it an edge for hands, onto the second; that one it shuts, and bars lead past it to a pole.
  y.ring('stone', [x, up[0], z], [3, (u) => 3.98 + 0.42 * Math.min(1, 4.4 * Math.min(u, 1 - u))], up[1] - up[0] + 3.6, part(-34, 1)) /* without a corner in which somebody could be caught */; y.ring('hands', [x, up[1] - 0.2, z], [3.7, 4.12], 0.21, part(6, 46)); y.ring('stone', [x, up[1], z], [3, 4.05], 3.4, part(50, 61))
  g.bars(y.to(...onTower(8, 5, up[1] + 2.6)), y.to(...onTower(-37, 5, up[1] + 2.6)), { posts: false, w: 1.3 }); for (const a of [6, -35]) y.block('oak', onTower(a, 4.1, up[1] + 2.72), [0.14, 0.14, 2.8], { turn: away(a), air: true })
  g.pole({ at: y.to(...onTower(-82, 4.5, up[1] - 0.4)), h: 5.2, r: 0.055 }); y.block('oak', onTower(-82, 3.9, up[1] - 0.45), [0.3, 0.16, 1.5], { turn: away(-82) })
  // Along the third to a bar, off which one swings over to the lesser tower; and two steps up from there lies the top.
  const side = onTower(82, 6.7, 0), to = up[2] + 2.3; g.bar({ at: y.to(...onTower(24, 3.5, up[2] + 2.75)), w: 1.5, rot: LEFT - 24 * RAD, posts: false }); y.block('oak', onTower(24, 2.9, up[2] + 2.9), [0.12, 0.12, 2.2], { turn: away(24), air: true })
  y.drum('stone', [side[0], -0.6, side[2]], 1.7, to - 0.9).drum('stone', [side[0], to - 1.5, side[2]], 1.7, 0.6, { top: 2.1 }).drum('stone', [side[0], to - 0.9, side[2]], 2.1, 0.9).ring('hands', [side[0], to - 0.2, side[2]], [1.7, 2.18], 0.21).ring('stone', [side[0], to, side[2]], [1.75, 2.12], 0.9, [away(82) - 1.7, away(82) + 1.7]).ring('trim', [side[0], to + 0.9, side[2]], [1.7, 2.18], 0.09, [away(82) - 1.72, away(82) + 1.72])
  y.block('stone', onTower(82, 3.7, to - 0.35), [1.5, 0.7, 2.6], { turn: away(82) }).block('run', onTower(82, r[3] + 0.02, to + 1.7), [1.5, 2.4, 0.05], { turn: away(82), air: true, round: 0.006 })
  // From the lesser tower a line goes down over the garden, and drops whoever hangs on it into the lake.
  const ax = side[0] + 0.6, az = side[2] - 2.3; g.rail([y.to(ax, to + 2.5, az), y.to(4, 11, 4.6), y.to(-27, 4.2, -25)], { hang: true, posts: false, color: '#ffc23d' }); y.drum('oak', [-27, -4, -25.4], 0.12, 10.2, { sides: 10 }).block('oak', [-27, 4.3, -25.2], [0.12, 0.12, 0.6], { air: true }).block('oak', [ax, to + 1.4, az + 0.3], [0.16, 2.8, 0.16]).block('oak', [ax, to + 2.7, az], [0.16, 0.16, 0.9], { air: true })
  // The bell under its roof, and a plank from which one leaps; notes in the air show the way down, over the whole garden into the lake.
  for (let i = 0; i < 8; i++) y.drum('trim', onTower(i * 45 + 22.5, 2.35, floor), 0.13, 3.4, { sides: 10 }); y.ring('trim', [x, floor + 3.4, z], [1.9, 2.75], 0.3).drum('slate', [x, floor + 3.7, z], 3.5, 6, { top: 0, sides: 36 }).drum('oak', [x, floor + 9.3, z], 0.05, 1.8, { sides: 8 }).block('oak', [x, floor + 3.45, z], [4.4, 0.24, 0.24]); greatBell(y, [x, floor + 2.2, z])
  y.notes(Array.from({ length: 16 }, (_, i): V3 => { const s = 7 + i * 4.3, [a, , b] = onTower(-38, s, 0); return [a, floor + 1.9 - (s - 4.5) * 0.314, b] }))
  y.block('oak', onTower(-38, 3.3, floor - 0.12), [0.9, 0.12, 3], { turn: away(-38) }).block('run', onTower(-38, 3.3, floor - 0.03), [0.8, 0.06, 2.9], { turn: away(-38) })
  // Whoever stands on the lesser tower sees where it goes on, and whoever is at the top the plank and all of the garden, from under the bell.
  g.camera.hint({ at: y.to(side[0], to + 1, side[2]), r: 2.2, yaw: away(82) + BACK, pitch: 0.06 }); g.camera.hint({ at: y.to(x, floor + 1, z), r: 2.7, yaw: away(-38), pitch: 0.02 })
  for (const [deg, k, h] of [[14, 0, 5.6], [-68, 1, 10], [72, 1, 10.2], [36, 2, 14.6], [-34, 2, 15.6], [-6, 3, 20.6], [50, 3, 21.4]] as const) pane(y, onTower(deg, r[k] - 0.01, h), away(deg), 0.5, 1)
}
