// Stations: shaft, ledges, terrace, twosteps, lower, ladders, pole, cliff, rope, bars, highbar, rail, zip, glide, vault, wallrun: all that
// one goes up, along and over with hands and feet. In the north they lean against one long house: on its roof the lap goes on.
import { clamp } from 'geco'
import type { Body } from '../keys'
import type { Mat, V3 } from '../mason'
import { SIZE } from '../sizes'
import { station, type Station, type Yard } from '../yard'

const RIGHT = -Math.PI / 2, LEFT = Math.PI / 2, BACK = Math.PI
const { roof: ROOF, hang: HANG, two: TWO, scramble: LOW } = SIZE
/** A block of rubble with a rim on top that says what it is for: yellow takes hands. */
const tower = (y: Yard, x: number, z: number, w: number, d: number, top: number, rim: Mat = 'hands') => y.block('rubble', [x, (top - 0.2) / 2, z], [w, top - 0.2, d]).block(rim, [x, top - 0.1, z], [w + 0.05, 0.2, d + 0.05], { round: 0.03 })
/** The top of this one sits loose: it gives way under whoever takes hold of it or stands on it, grinds and dusts, and holds all the same. */
function loose(y: Yard, x: number, z: number) {
  const { g } = y, w = 1.2, d = 1.88, high = 0.42; y.block('rubble', [x, (HANG - high - 0.16) / 2, z], [w - 0.06, HANG - high - 0.16, d - 0.06])
  const stone = g.box({ pos: y.to(x, HANG - high / 2, z), size: [w + 0.05, high, d + 0.05], mat: '#ffc020', body: 'kinematic', data: { surface: 'stone' } }), top = stone.pos.y; let down = 0
  stone.update = (dt) => {
    const on = ([g.player.entity, g.state.double] as (Body | undefined)[]).some((e) => { const dx = Math.abs((e?.pos.x ?? 99) - stone.pos.x), dz = Math.abs((e?.pos.z ?? 99) - stone.pos.z); return !!e && dx < w / 2 + 0.5 && dz < d / 2 + 0.5 && (/^(hang|pull_up)$/.test(e.motion?.name ?? '') || e.grounded && Math.abs(e.pos.y - stone.pos.y - high / 2) < 0.1) })
    if (on && !down) { g.sfx('impact_stone', { at: stone, volume: 0.7, pitch: 0.6 }); g.fx('step', [stone.pos.x, stone.pos.y - high / 2, stone.pos.z - d / 2], { amount: 2 }) }
    const to = on ? 1 : 0; down += clamp(to - down, -0.5 * dt, 9 * dt); stone.pos.y = top - 0.15 * down
  }
}
/** Blue on a wall: here feet go on it. */
const blue = (y: Yard, at: V3, size: V3) => y.block('run', at, size, { air: true, round: 0.006 })

export const walls: Station[] = [
  station({ id: 'shaft', at: [35, 29], from: [0, -5.6], post: [2.1, -4.4], sign: 'The shaft', moves: ['wall_kick', 'wall_slide'], say: 'From wall to wall, all the way up.', show: 'run 0.75, left+run 0.1, jump 0.25, wait 0.05, jump 0.25, wait 0.1, jump 0.25, wait 0.1, jump 0.25, ahead+run 0.5, stop 0.6',
    build(y) {
      // Three metres from wall to wall. The left one is higher: from there he comes over the edge of the right one, and on to the roof.
      tower(y, -2.75, 1.5, 2.5, 9, ROOF); y.block('rubble', [2.1, 3.6, 1.5], [1.2, 7.2, 9]).block('stone', [2.1, 7.28, 1.5], [1.4, 0.16, 9.2], { round: 0.04 }).block('rubble', [0, 3.6, 5.25], [3, 7.2, 1.5])
      blue(y, [-1.49, 2.5, 1.4], [0.04, 4, 3.6]); blue(y, [1.49, 3.4, 1.4], [0.04, 5.8, 3.6]); y.g.camera.hint({ at: y.to(0, 3, 0.6), size: [3, 6, 7], pitch: 0.12, distance: 7 })
    } }),

  station({ id: 'ledges', at: [29.4, 25.4], from: [0, -5], post: [-1.9, -3.4], sign: 'Edges', moves: ['hang', 'pull_up', 'edge_leap', 'kick_off'], say: 'Yellow takes hands. Go along it, round every corner.', show: 'run 0.5, jump 0.35, until hang, left+run 0.6, left+jump 0.1, left+run 0.5, stop 0.5, right+run+jump 0.1, right+run 3.6, stop 0.2, jump, until go, stop 0.6',
    build(y) { tower(y, 0, 0, 2.6, 2.6, HANG); tower(y, 0.7, 2.45, 1.2, 2.3, HANG); loose(y, 3.2, -0.385) /* up to the wall of the shaft: no gap to get caught in */ } }),

  station({ id: 'terrace', at: [25.4, 26.2], from: [0, -5.4], post: [-1.5, -4], sign: 'The terrace', moves: ['scramble', 'hop_down'], say: 'Up over the edge in one go, and down on the other side.', show: 'run 0.55, jump 0.3, until go, right+walk 0.62, jump, until land, walk 0.4, stop 0.5',
    build(y) { tower(y, 0, 0, 2.4, 2.6, LOW) } }),

  station({ id: 'twosteps', at: [20.6, 27.2], from: [0, -7.4], post: [-1.7, -5.1], sign: 'Two steps up', moves: ['two_steps'], say: 'Too high for a jump, unless you run straight at it.', show: 'run 0.62, jump 0.35, until scramble, until go, run 0.3, stop 0.6',
    build(y) { tower(y, 0, 0, 3.4, 3.6, TWO); blue(y, [0, 1.65, -1.79], [1.5, 2.3, 0.04]) } }),
  station({ id: 'lower', at: [20.6, 27.4], face: BACK, from: [0.6, 1.1], post: [-1.2, 0.6], sign: 'Over the edge', moves: ['lower', 'let_go'], say: 'Nobody has to jump down from here.', show: 'walk 1.4, stop 0.15, crouch 0.2, until hang, wait 0.6, crouch, until land, run 0.6, stop 0.6' }),

  station({ id: 'ladders', at: [12, 26], from: [-2.6, -4.4], post: [-0.3, -3.2], sign: 'Ladders', moves: ['ladder', 'leap_off'], show: 'run 1.5, stop 0.2, back+walk 0.2, until ladder, sprint 0.42, stop 0.6',
    build(y) {
      // A stage with a ladder before it; beside it the long one, up to the roof.
      y.block('rubble', [-2.6, 1.42, 0.7], [4.6, 2.84, 2.6]).block('oak', [-2.6, 2.92, 0.7], [4.7, 0.16, 2.7], { round: 0.03 }); y.g.ladder({ at: y.to(-2.6, 0, -0.76), h: 3, rot: BACK }); y.g.ladder({ at: y.to(2.6, 0, 2.88), h: ROOF, rot: BACK })
    } }),
  station({ id: 'pole', at: [4.4, 26], from: [0, -4.4], post: [-1.7, -3], sign: 'The pole', moves: ['pole', 'pole_top'], show: 'run 0.5, jump 0.3, until pole, run 2.3, stop 0.3, run+jump 0.3, until land, run 0.2, stop 0.5', build(y) { y.g.pole({ at: y.to(0, 0, 0), h: 5.2, r: 0.055 }) } }),

  station({ id: 'cliff', at: [-5, 26], from: [2.4, -4], post: [0.6, -3.2], sign: 'The cliff', moves: ['climb', 'climb_leap'], show: 'run 0.4, until climb, run 1.1, right+run 0.5, jump, right+run 0.7, ahead+run 0.4, jump, run 1.6, stop 0.5', build: cliff }),

  station({ id: 'rope', at: [10, 18.2], from: [0, -5.4], post: [-2, -3.6], sign: 'The rope', moves: ['rope'], say: 'Let go on the way up, and the stage behind it is yours.', show: 'run 0.6, jump 0.3, until rope, run 0.5, jump 0.3, until go, stop 0.6',
    build(y) { for (const s of [-1, 1]) y.block('oak', [s * 1.75, 3.1, 0], [0.2, 6.2, 0.2]); y.block('oak', [0, 6.2, 0], [4, 0.22, 0.24], { round: 0.03 }); y.g.rope({ at: y.to(0, 6.06, 0), h: 4.7 }) } }),
  station({ id: 'bars', at: [5.2, 18.6], from: [0, -5.8], post: [-1.6, -4.4], sign: 'Monkey bars', moves: ['bars'], show: 'run 0.55, jump 0.3, until bars, run 3, jump 0.3, until land, run 0.2, stop 0.5', build(y) { y.g.bars(y.to(0, 2.6, -2.8), y.to(0, 2.6, 2.8), { w: 1.06 }); y.g.camera.hint({ at: y.to(0, 1.5, 0), size: [2.4, 3.4, 7.4], pitch: 0, distance: 4.4 }) /* from under them, else they hide him */ } }),
  station({ id: 'highbar', at: [0.4, 17.4], from: [0, -4.6], post: [-1.9, -3.4], sign: 'The high bar', moves: ['high_bar'], bell: [0, 4.3, 4.6], show: 'run 0.6, jump 0.3, until high_bar, run 1.92, jump 0.3, until land, run 0.2, stop 0.5', build(y) { y.g.bar({ at: y.to(0, 2.75, 0) }) } }),
  station({ id: 'rail', at: [-6.6, 18.4], from: [2.6, -5.8], post: [1, -4.6], sign: 'The rail', moves: ['rail'], show: 'run 0.62, jump 0.3, until rail, run 1, jump 0.3, until land, run 0.3, stop 0.5', build(y) { y.g.rail([[2.6, 0.7, -3.2], [2.5, 1.15, -0.5], [1, 1.5, 2], [-1.5, 1.45, 1.9], [-2.7, 1.1, -0.4], [-2.8, 0.75, -3.2]].map(([x, h, z]) => y.to(x, h, z))) } }),

  station({ id: 'zip', at: [-8.4, 32.3], face: RIGHT, from: [6.4, 0], post: [4.4, 1.9], sign: 'The zip line', moves: ['zip'], say: 'Jump at the line and let it take you to the hill.', show: 'sprint 0.75, jump 0.3, until zip, wait 1.9, until land, run 0.2, stop 0.6',
    build(y) {
      roof(y); const [x, z] = y.at, end = [-26.8 - x, 6.4, 27 - z] as const, way = Math.atan2(end[0], end[2]); y.g.rail([y.to(-0.5, 7.5, 0), y.to(end[0] / 2, 6.8, end[2] / 2), y.to(...end)], { hang: true })
      // At both ends it hangs in a gate.
      for (const [gx, gz, turn, foot] of [[-1.1, 0, RIGHT, ROOF], [end[0] - 0.2, end[2] - 0.07, way, 3.7]]) { const c = Math.cos(turn), s = -Math.sin(turn), top = foot === ROOF ? 7.9 : 6.8; for (const k of [-1.25, 1.25]) y.block('oak', [gx + c * k, (foot + top) / 2, gz + s * k], [0.18, top - foot, 0.18], { turn }); y.block('oak', [gx, top + 0.08, gz], [2.9, 0.2, 0.22], { turn, round: 0.03 }) }
    } }),
  station({ id: 'glide', at: [-18, -3], face: LEFT, from: [-0.9, 0], post: [0.3, 1.1], sign: 'The cloth', moves: ['glide'], show: 'run 0.3, jump 0.25, wait 0.1, jump 1.9, until land, run 0.3, stop 0.5' }),

  station({ id: 'vault', at: [35, -5.8], from: [0, -0.4], post: [-2.4, 0.6], sign: 'The fence', moves: ['vault'], show: 'sprint 0.85, stop 0.6',
    build(y) {
      // A low wall across the way. On the left it is as thick as it is high, on the right it is a hurdle.
      y.g.camera.hint({ at: y.to(0, 1, 0), size: [3.4, 4, 1.2], pitch: 0.82, distance: 4.7 }) // whoever begins here is seen over the beams behind his back
      y.block('rubble', [0, 0.38, 1.9], [3.3, 0.76, 0.34]).block('hands', [0, 0.82, 1.9], [3.36, 0.12, 0.42], { round: 0.03 }).block('rubble', [2.6, 0.44, 2.4], [1.7, 0.88, 1.7]).block('hands', [2.6, 0.94, 2.4], [1.76, 0.12, 1.76], { round: 0.03 }); for (const s of [-1, 1]) y.block('oak', [-2.6 + s * 0.78, 0.36, 1.9], [0.1, 0.72, 0.1]); y.block('oak', [-2.6, 0.33, 1.9], [1.5, 0.4, 0.06]).block('hands', [-2.6, 0.64, 1.9], [1.7, 0.12, 0.12], { round: 0.03 })
    } }),
  station({ id: 'wallrun', at: [25.6, -4], from: [0.5, -7], post: [-0.5, -6.7], sign: 'Run the wall', moves: ['wall_run'], pits: [{ at: [-0.1, 0.4, 2.6, 5.6], deep: 0.8 }], show: 'sprint 0.55, turn 16, jump 0.3, sprint 0.9, until land, ahead+run 0.4, stop 0.5',
    build(y) { y.block('rubble', [1.85, 1.75, 0], [0.5, 3.5, 13]).block('stone', [1.85, 3.58, 0], [0.7, 0.16, 13.2], { round: 0.04 }); blue(y, [1.59, 1.75, 0.4], [0.04, 2.2, 8.4]) } }),
]

/** Rough rock, with a pillar before it and yellow knobs all over: one sees that it wants to be climbed, and hands and feet go to them. */
function cliff(y: Yard) {
  const high = 5.6, D = Math.PI / 180, side = (x: number, z: number, long: number, nx: number, nz: number) => ({ x, z, long, nx, nz })
  // The rock and the pillar, each with the faces that one climbs: where they begin, how long they are, which way they look.
  const rocks = [{ at: [0.4, 1.6], size: [9.6, 2.8], faces: [side(-4.4, 0.2, 9.6, 0, -1)] }, { at: [-1.4, -0.45], size: [2.4, 1.4], faces: [side(-2.6, -1.15, 2.4, 0, -1), side(-2.6, -1.15, 1.35, -1, 0), side(-0.2, -1.15, 1.35, 1, 0)] }]
  let seed = 7; const any = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const { at: [bx, bz], size: [w, d], faces } of rocks) {
    const holds: V3[] = []
    // In rows and columns, each a little off its place, so that there is one within reach wherever he is.
    for (const { x, z, long, nx, nz } of faces) for (let r = 0; r < 10; r++) for (let c = 0, n = Math.round(long / 0.54); c < n; c++) {
      const k = (c + 0.5 + (r % 2 ? 0.2 : -0.2) + (any() - 0.5) * 0.4) * long / n, h = 0.42 + r * 0.53 + (any() - 0.5) * 0.24, s = 0.07 + any() * 0.05, tip = any() * 30 - 15; if (k < 0.12 || k > long - 0.12 || nz && z > 0 && x + k > -2.7 && x + k < -0.1) continue
      const X = x + (nz ? k : 0) + nx * 0.02, Z = z + (nx ? k : 0) + nz * 0.02; y.block('hands', [X, h, Z], nz ? [s * 2, s, 0.12] : [0.12, s, s * 2], { round: 0.02, air: true, turn: tip * D }); holds.push([X + nx * 0.045 - bx, h + s / 2 - high / 2, Z + nz * 0.045 - bz])
    }
    y.g.box({ pos: y.to(bx, high / 2, bz), size: [w, high, d], mat: { base: 'rock_cliff', color: '#e8d9c0' }, body: 'static', climb: { holds }, data: { surface: 'stone' } })
  }
}
/** The long house in the north: over its roof goes the lap, along a beam, along a wall over a gap, over a kerb, to the line. Whoever falls walks out below, and up the ladder again. */
function roof(y: Yard) {
  const at = (x: number, h: number, z: number): V3 => [x - y.at[0], h, z - y.at[1]], z = 32.5
  for (const [x, w] of [[28, 6], [16.25, 6.5], [-2, 18]]) y.block('rubble', at(x, (ROOF - 0.16) / 2, z), [w, ROOF - 0.16, 7]).block('stone', at(x, ROOF - 0.08, z), [w, 0.16, 7], { round: 0.02 }).block('rubble', at(x, ROOF + 0.36, 35.8), [w, 0.72, 0.4]).block('stone', at(x, ROOF + 0.77, 35.8), [w, 0.1, 0.52], { round: 0.03 })
  y.block('oak', at(22.25, ROOF - 0.15, 32.3), [5.7, 0.3, SIZE.beam]).block('oak', at(22.25, ROOF / 2 - 0.15, 32.3), [0.24, ROOF - 0.3, 0.24])
  y.block('rubble', at(10, 4.2, 34.4), [8.8, 8.4, 0.6]).block('stone', at(10, 8.48, 34.4), [9, 0.16, 0.8], { round: 0.04 }).block('run', at(10, 6.9, 34.08), [8, 2.4, 0.04], { air: true, round: 0.006 }).block('stone', at(1, ROOF + 0.1, z), [0.3, 0.2, 6.9], { round: 0.03 })
}
