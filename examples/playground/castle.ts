// The castle in the north, half of it a ruin. Its roof is a part of the lap; its great tower is what one sees from everywhere, and has a bell on
// top. Nobody says how one gets up there: ivy, a ledge, edges, bars, a pole and what else one has learned below lead round it from storey to
// storey, each narrower than the one under it. Down it goes under the cloth, over the whole garden into the lake.
// The tower stands by itself, too, wherever a game wants one: tower(site(g, { at: [0, 40] })).
import { greatBell } from './bells'
import type { Yard } from './builder'
import { slim, type V3 } from './mason'
import { SIZE } from './sizes'

const { roof: ROOF } = SIZE, LEFT = Math.PI / 2, BACK = Math.PI, RAD = Math.PI / 180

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
  y.prism('stone', line, thick, [x, 0, z], turn, { air: true, holes }); for (const u of o.windows ?? []) y.prism('trim', hole(u, 0.56), thick + 0.12, [x, 0, z], turn, { air: true, holes: [hole(u, 0.405)] })
}
/** A window with a pointed arch, by the middle of its sill on the wall, and the way it looks out. In the evening somebody has a light there, or not. */
export function pane(y: Yard, [x, up, z]: V3, face: number, w = 0.7, h = 1.1, lit = true) {
  const arch = (a: number, b: number): [number, number][] => [[-a, -b], [a, -b], [a, h], [a * 0.72, h + a * 0.75], [0, h + a * 1.5], [-a * 0.72, h + a * 0.75], [-a, h]], out = (d: number): V3 => [x + Math.sin(face) * d, up, z + Math.cos(face) * d]
  y.prism('dark', arch(w / 2, 0), 0.05, out(0.005), face, { air: true }).prism('trim', arch(w / 2 + 0.13, 0), 0.12, out(0.03), face, { air: true, holes: [arch(w / 2, 0)] }).block('trim', [out(0.08)[0], up - 0.066, out(0.08)[2]], [w + 0.5, 0.14, 0.22], { turn: face, air: true })
  if (lit) y.lit(arch(w / 2, 0), out(0.04), face)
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
// ---- the castle ----
export function castle(y: Yard) {
  // Its roof, over which the lap goes: a rib of an old bridge, a run along the chapel over a gap, a kerb. Whoever falls walks out below, and up the ladder again.
  const z = 32.5, front = z - 3.5, back = 35.8
  for (const [x, w] of [[28, 6], [16.25, 6.5], [-2, 18]]) y.block('stone', [x, (ROOF - 0.46) / 2 - 0.3, z], [w, ROOF + 0.14, 7]).block('paving', [x, ROOF - 0.08, z], [w, 0.16, 7], { round: 0.02 }).block('trim', [x, ROOF - 0.62, front - 0.03], [w, 0.14, 0.1], { air: true })
  for (const [x0, x1, broken = x0] of [[25, 31, 29.2], [13, 17.3], [-11, 7]]) { y.block('stone', [(x0 + x1) / 2, ROOF + 0.36, back], [x1 - x0, 0.72, 0.4]); teeth(y, [broken, back], [x1, back], ROOF + 0.72) }
  y.block('oak', [22.25, ROOF - 0.15, 32.3], [5.7, 0.3, SIZE.beam]).prism('stone', [[-2.75, 0], [-2.75, -2.6], [-2.1, -1.5], [-1.1, -0.75], [0, -0.5], [1.1, -0.75], [2.1, -1.5], [2.75, -2.6], [2.75, 0]], 0.26, [22.25, ROOF - 0.3, 32.3])
  // Between the towers and the roof all is filled up, as high as the wall there: whoever falls off the first gallery walks back over it.
  y.block('stone', [27, ROOF / 2, 37.25], [4.2, ROOF + 1.3, 2.5]).block('paving', [27, ROOF + 0.68, 37.25], [4.1, 0.1, 2.44])
  chapel(y); chimney(y); gate(y); const [x, tz] = TOWER.at, from = ([a, up, b]: V3): V3 => [a - x, up, b - tz]; tower(y.turned([x, 0, tz]), { foot: ROOF, line: [from([4, 11, 4.6]), from([-27, 4.2, -25])] })
  y.block('stone', [18.4, ROOF - 0.4, 36.4], [2.2, 0.8, 0.8]).block('paving', [18.4, ROOF - 0.05, 36.4], [2.22, 0.1, 0.82]) // on to its ivy
  y.drum('oak', [-27, -4, -25.4], 0.12, 10.2, { sides: 10 }).block('oak', [-27, 4.3, -25.2], [0.12, 0.12, 0.6], { air: true }) // where its line ends, in the lake
  for (const u of [1.9, -10]) pane(y, [u, 1.5, front], BACK); banner(y, [7.9, 4.4, 34.09], BACK); banner(y, [12.1, 4.4, 34.09], BACK)
  y.flag([-11.6, 9.9, 38.4]).flag([-17.4, 9.9, 38.4]).flag([40.6, 14.9, 37.6])
}
/** What is left of the chapel: the wall with the round window, through which one sees the mountains. */
function chapel(y: Yard) {
  const round = (r: number, up: number) => Array.from({ length: 20 }, (_, i): [number, number] => [Math.sin(i / 10 * Math.PI) * r, up + Math.cos(i / 10 * Math.PI) * r])
  y.block('stone', [10, 4.2, 34.4], [8.8, 8.4, 0.6]).block('run', [10, 6.6, 34.08], [8.2, 1.3, 0.04], { air: true, round: 0.006 }).block('trim', [10, 7.32, 34.06], [8.6, 0.14, 0.12], { air: true }).block('trim', [10, 5.88, 34.06], [8.6, 0.14, 0.12], { air: true }).block('stone', [1, ROOF + 0.1, 32.5], [0.3, 0.2, 6.9], { round: 0.03 })
  y.prism('stone', [[-4.4, 0], [4.4, 0], [4.4, 0.9], [0.3, 4.9], [-0.5, 4.2], [-1.3, 4.1], [-1.7, 3.1], [-2.6, 2.6], [-2.9, 1.5], [-4.4, 0.7]], 0.6, [10, 8.4, 34.4], 0, { holes: [round(1.25, 2)] }).prism('trim', round(1.5, 2), 0.72, [10, 8.4, 34.4], 0, { air: true, holes: [round(1.22, 2)] })
  for (const a of [0, 1, 2, 3]) y.prism('trim', [[-1.25, -0.05], [1.25, -0.05], [1.25, 0.05], [-1.25, 0.05]].map(([u, v]): [number, number] => { const c = Math.cos(a * Math.PI / 4), s = Math.sin(a * Math.PI / 4); return [u * c - v * s, 2 + u * s + v * c] }), 0.14 + 0.01 * a, [10, 8.4, 34.4], 0, { air: true })
}
/** The shaft is the hearth of a great kitchen that has lost its roof; above it stands the chimney. */
function chimney(y: Yard) {
  y.prism('dark', [[-1.15, 0], [1.15, 0], [1.15, 1.7], [0, 2.3], [-1.15, 1.7]], 0.04, [35, 0, 33.49], BACK, { air: true }).block('oak', [35, 2.5, 33.38], [2.9, 0.3, 0.3], { air: true })
  y.block('stone', [35, 9.4, 34.5], [2.6, 4.6, 1.8]).block('trim', [35, 11.6, 34.5], [2.9, 0.2, 2.1], { round: 0.04 }).block('stone', [35, 12.1, 34.5], [2.2, 0.9, 1.4]).block('trim', [35, 12.6, 34.5], [2.5, 0.18, 1.7], { round: 0.04 }); if (y.g.render.quality.name !== 'low') y.g.fx('smoke', y.to(35, 12.8, 34.5), { scale: 0.8, color: '#f2eee8' })
  turret(y, [40.6, 37.6], 2, 9.4, 4.4); pane(y, [40.6 - 0.9, 6.2, 37.6 - 1.8], BACK + 0.46, 0.5, 0.9)
}
/** Two towers with a gate between them; its grate is up, and behind it one sees the town. */
function gate(y: Yard) {
  const x = -14.5, z = 38.4; for (const s of [-1, 1]) { turret(y, [x + s * 2.9, z], 1.5, 7); pane(y, [x + s * 2.9, 3.4, z - 1.5], BACK, 0.3, 1.1) } banner(y, [x, 6.2, z - 0.66], BACK, 1.2)
  y.prism('stone', [[-1.6, 3], [-1.1, 3.9], [0, 4.4], [1.1, 3.9], [1.6, 3], [1.6, 6.4], [-1.6, 6.4]], 1.2, [x, 0, z]).block('trim', [x, 6.45, z], [3.2, 0.12, 1.3], { round: 0.03 }); teeth(y, [x - 1.5, z - 0.45], [x + 1.5, z - 0.45], 6.5)
  for (let i = -3; i <= 3; i++) y.block('dark', [x + i * 0.4, 4, z], [0.07, 1.5, 0.07], { air: true })
}

// ---- the great tower ----
/** Where it stands in the yard; and of its four storeys how thick they are and how high each ends. */
export const TOWER = { at: [22.25, 38.6], r: [4.8, 4, 3.2, 2.6], up: [8.9, 12.3, 17.9, 24.2] } as const
/** A place on it as whoever stands before its front sees it (the garden, -z): degrees to the left, metres from its middle, height. */
const on = (deg: number, r: number, up: number): V3 => [Math.sin(deg * RAD) * r, up, -Math.cos(deg * RAD) * r]
/** The same in the yard. */
export const onTower = (deg: number, r: number, up: number): V3 => { const [x, y, z] = on(deg, r, up); return [TOWER.at[0] + x, y, TOWER.at[1] + z] }
/** Which way looks what stands there with its back to it. */
const away = (deg: number) => BACK - deg * RAD, part = (a: number, b: number): readonly [number, number] => [away(b), away(a)]
export interface TowerOptions { /** Height from which its ivy leads up to the first storey. Default 0: the ground. */ foot?: number; /** Where the line goes that begins on the lesser tower, seen from the middle of this one. Without it there is none. */ line?: readonly V3[] }
/** It stands round the middle of y, some 7 m to all sides, and its front looks along -z. Whoever comes up under the bell rings it: g.on('great', (bell, who) => …). */
export function tower(y: Yard, { foot = 0, line }: TowerOptions = {}) {
  const { r, up } = TOWER, floor = up[3], from = [-0.6, ...up]
  r.forEach((k, i) => { y.drum('stone', [0, from[i], 0], k, up[i] - from[i], { sides: 36 }).ring('trim', [0, up[i] - 0.2, 0], [k - 0.3, k + 0.08], 0.215) /* a finger higher than the stone, or the two would flicker */ })
  // Onto the first storey: ivy.
  y.ivy({ at: on(-46, r[0] + 0.02, foot - 0.4), size: [3, up[0] - foot + 0.4], rot: away(-46), round: r[0], bloom: true })
  // A buttress leaves only a ledge there. Behind it an edge for hands, onto the second; that one it shuts, and bars lead past it to a pole. They begin right before whoever has come up.
  y.ring('stone', [0, up[0], 0], [3, (u) => 3.98 + 0.42 * Math.min(1, 4.4 * Math.min(u, 1 - u))], up[1] - up[0] + 3.6, part(-34, 1)) /* without a corner in which somebody could be caught */; for (const [from, to] of [[6, 46], [-64, -37]]) y.ring('hands', [0, up[1] - 0.2, 0], [3.7, 4.12], 0.24, part(from, to)); y.ring('stone', [0, up[1], 0], [3, 4.05], 3.4, part(50, 61))
  // As high as hands are in the middle of a leap, and leading outwards: whoever leaps straight out goes along them, and so takes hold.
  const bars = up[1] + 3.15, a = [3.7, -4.2], b = [-2.35, -6.7]; y.bars([a[0], bars, a[1]], [b[0], bars, b[1]], { posts: false, w: 1.5 }); for (const [x, z] of [[2.9, -4.55], [-1.8, -6.45]]) { const far = Math.hypot(x, z) + 0.7, way = Math.atan2(x, z); y.block('oak', [Math.sin(way) * (far + 3) / 2, bars + 0.12, Math.cos(way) * (far + 3) / 2], [0.14, 0.14, far - 3], { turn: way, shade: true }) }
  y.pole({ at: on(-82, 4.5, up[1] - 0.4), h: 5.2, r: 0.055 }); y.block('oak', on(-82, 3.9, up[1] - 0.45), [0.3, 0.16, 1.5], { turn: away(-82) })
  // Along the third to a bar, off which one swings over to the lesser tower; and two steps up from there lies the top.
  const side = on(82, 6.7, 0), to = up[2] + 2.3; y.bar({ at: on(24, 3.5, up[2] + 2.75), w: 1.5, rot: LEFT - 24 * RAD, posts: false }); y.block('oak', on(24, 2.9, up[2] + 2.9), [0.12, 0.12, 2.2], { turn: away(24), shade: true })
  y.drum('stone', [side[0], -0.6, side[2]], 1.7, to - 0.9).drum('stone', [side[0], to - 1.5, side[2]], 1.7, 0.6, { top: 2.1 }).drum('stone', [side[0], to - 0.9, side[2]], 2.1, 0.9).ring('hands', [side[0], to - 0.2, side[2]], [1.7, 2.18], 0.24).ring('stone', [side[0], to, side[2]], [1.75, 2.12], 0.9, [away(82) - 1.7, away(82) + 1.7]).ring('trim', [side[0], to + 0.9, side[2]], [1.7, 2.18], 0.09, [away(82) - 1.72, away(82) + 1.72])
  y.block('stone', on(82, 3.7, to - 0.34), [1.5, 0.72, 2.6], { turn: away(82) }).block('run', on(82, r[3] + 0.02, to + 1.7), [1.5, 2.4, 0.05], { turn: away(82), air: true, round: 0.006 })
  // From the lesser tower a line goes down over the garden, and drops whoever hangs on it into the lake.
  if (line) { const ax = side[0] + 0.6, az = side[2] - 2.3; y.rail([[ax, to + 2.5, az], ...line], { hang: true, posts: false, color: '#ffc23d' }); y.block('oak', [ax, to + 1.4, az + 0.3], [0.16, 2.8, 0.16]).block('oak', [ax, to + 2.7, az], [0.16, 0.16, 0.9], { air: true }) }
  // The bell under its roof, by a fire in the evening, and a plank from which one leaps; notes in the air show the way down.
  for (let i = 0; i < 8; i++) { const at = on(i * 45 + 22.5, 2.35, floor); y.over({ least: 0.12, ...slim(y.to(...at), 0.4, 2.2) }, () => y.drum('trim', at, 0.13, 3.4, { sides: 10 })) } y.ring('trim', [0, floor + 3.4, 0], [1.9, 2.75], 0.3).drum('slate', [0, floor + 3.7, 0], 3.5, 6, { top: 0, sides: 36 }).drum('oak', [0, floor + 9.3, 0], 0.05, 1.8, { sides: 8 }).block('oak', [0, floor + 3.45, 0], [4.4, 0.24, 0.24]); greatBell(y, [0, floor + 2.2, 0]); y.flag([0, floor + 11, 0])
  y.lamp([0, floor + 2.6, 0], { power: 3.4, range: 13, flicker: 0.3 }).notes(Array.from({ length: 16 }, (_, i): V3 => { const s = 7 + i * 4.3, [a, , b] = on(-38, s, 0); return [a, floor + 1.9 - (s - 4.5) * 0.314, b] }))
  y.block('oak', on(-38, 3.6, floor - 0.1), [0.9, 0.12, 2.4], { turn: away(-38) }).block('run', on(-38, 3.6, floor), [0.8, 0.09, 2.3], { turn: away(-38) })
  // Whoever stands on the lesser tower sees where it goes on, and whoever is at the top the plank and all of the garden, from under the bell.
  y.hint({ at: [side[0], to + 1, side[2]], r: 2.2, yaw: away(82) + BACK, pitch: 0.06 }); y.hint({ at: [0, floor + 1, 0], r: 2.7, yaw: away(-38), pitch: 0.02 })
  for (const [deg, k, h, lit] of [[14, 0, 5.6, true], [-68, 1, 10, true], [72, 1, 10.2, false], [20, 2, 14.2, false], [-34, 2, 15.6, true], [-6, 3, 20.6, true], [50, 3, 21.4, true]] as const) pane(y, on(deg, r[k] - 0.01, h), away(deg), 0.5, 1, lit)
}
