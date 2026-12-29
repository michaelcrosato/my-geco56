// Stations: shaft, ledges, terrace, twosteps, lower, ladders, pole, cliff, rope, bars, highbar, rail, zip, glide, vault, wallrun: all that
// one goes up, along and over with hands and feet. In the north they lean against one long house: on its roof the lap goes on.
import { clamp } from 'geco'
import { bellRope } from '../bells'
import { ruin } from '../castle'
import type { Body } from '../keys'
import type { Mat, V3 } from '../mason'
import { SIZE } from '../sizes'
import { station, type Station, type Yard } from '../yard'

const RIGHT = -Math.PI / 2, LEFT = Math.PI / 2, BACK = Math.PI
const { roof: ROOF, hang: HANG, two: TWO, scramble: LOW } = SIZE
/** A block with a rim on top that says what it is for: yellow takes hands. */
const stack = (y: Yard, x: number, z: number, w: number, d: number, top: number, mat: Mat = 'stone') => y.block(mat, [x, (top - 0.2) / 2 - 0.2, z], [w, top + 0.2, d]).block('hands', [x, top - 0.1, z], [w + 0.05, 0.2, d + 0.05], { round: 0.03 })
/** The top of this one sits loose: it gives way under whoever takes hold of it or stands on it, grinds and dusts, and holds all the same. */
function loose(y: Yard, x: number, z: number) {
  const { g } = y, w = 1.2, d = 1.88, high = 0.42; y.block('stone', [x, (HANG - high - 0.16) / 2, z], [w, HANG - high - 0.16, d])
  const stone = g.box({ pos: y.to(x, HANG - high / 2, z), size: [w, high, d], mat: '#ffc020', body: 'kinematic', data: { surface: 'stone' } }), top = stone.pos.y; let down = 0
  stone.update = (dt) => {
    const on = ([g.player.entity, g.state.double] as (Body | undefined)[]).some((e) => { const dx = Math.abs((e?.pos.x ?? 99) - stone.pos.x), dz = Math.abs((e?.pos.z ?? 99) - stone.pos.z); return !!e && dx < w / 2 + 0.5 && dz < d / 2 + 0.5 && (/^(hang|pull_up)$/.test(e.motion?.name ?? '') || e.grounded && Math.abs(e.pos.y - stone.pos.y - high / 2) < 0.1) })
    if (on && !down) { g.sfx('impact_stone', { at: stone, volume: 0.7, pitch: 0.6 }); g.fx('step', [stone.pos.x, stone.pos.y - high / 2, stone.pos.z - d / 2], { amount: 2 }) }
    const to = on ? 1 : 0; down += clamp(to - down, -0.5 * dt, 9 * dt); stone.pos.y = top - 0.15 * down
  }
}
/** Blue on a wall: here feet go on it. */
const blue = (y: Yard, [x, up, z]: V3, [w, h, d]: V3) => { y.block('run', [x, up, z], [w, h, d], { air: true, round: 0.006 }); for (const s of [-1, 1]) y.block('trim', [x, up + s * (h / 2 + 0.06), z], [w + 0.05 + 0.14 * +(w > d), 0.12, d + 0.05 + 0.14 * +(d > w)], { air: true }) }

export const walls: Station[] = [
  station({ id: 'shaft', at: [35, 29], from: [0, -5.6], sign: 'The chimney', post: [2.8, -4.6], say: '[jump] from wall to wall, all the way up.', moves: ['wall_kick', 'wall_slide'], show: 'run 0.75, left+run 0.1, jump 0.25, wait 0.05, jump 0.25, wait 0.1, jump 0.25, wait 0.1, jump 0.25, ahead+run 0.5, stop 0.6',
    build(y) {
      // Three metres from wall to wall. The left one is higher: from there he comes over the edge of the right one, and on to the roof.
      stack(y, -2.75, 1.5, 2.5, 9, ROOF); y.block('stone', [2.1, 3.5, 1.5], [1.2, 7.4, 9]).block('trim', [2.1, 7.28, 1.5], [1.4, 0.16, 9.2], { round: 0.04 }).block('stone', [0, 3.5, 5.25], [3, 7.4, 1.5])
      blue(y, [-1.49, 2.5, 1.4], [0.04, 4, 3.6]); blue(y, [1.49, 3.4, 1.4], [0.04, 5.8, 3.6]); y.g.camera.hint({ at: y.to(0, 3, 0.6), size: [3, 6, 7], pitch: 0.12, distance: 7 })
    } }),

  station({ id: 'ledges', at: [29.4, 25.4], from: [0, -5], sign: 'Yellow edges', post: [-1.9, -3.6], say: 'Jump, and you hang. Then go along, round every corner.', moves: ['hang', 'pull_up', 'edge_leap', 'kick_off'], show: 'run 0.5, jump 0.35, until hang, left+run 0.6, left+jump 0.1, left+run 0.5, stop 0.5, right+run+jump 0.1, right+run 3.6, stop 0.2, jump, until go, stop 0.6',
    build(y) { stack(y, 0, 0, 2.6, 2.6, HANG); stack(y, 0.7, 2.45, 1.2, 2.3, HANG); loose(y, 3.2, -0.385) /* up to the wall of the shaft: no gap to get caught in */ } }),

  station({ id: 'terrace', at: [25.4, 26.2], from: [0, -5.4], with: 'ledges', say: 'The low one you climb in one go.', moves: ['scramble', 'hop_down'], show: 'run 0.55, jump 0.3, until go, right+walk 0.62, jump, until land, walk 0.4, stop 0.5',
    build(y) { stack(y, 0, 0, 2.4, 2.6, LOW) } }),

  station({ id: 'twosteps', at: [20.6, 27.2], from: [0.9, -6.9], sign: 'Two steps up', post: [2.9, -5], say: 'Run straight at the blue, and [jump].', moves: ['two_steps'], show: 'run 0.62, jump 0.35, until scramble, until go, run 0.3, stop 0.6',
    build(y) { stack(y, 0, 0, 3.4, 3.6, TWO); blue(y, [0.8, 1.65, -1.79], [1.6, 2.3, 0.04]) } }),
  station({ id: 'lower', at: [20.6, 27.4], face: BACK, from: [0.6, 1.1], with: 'twosteps', say: 'Up there, [crouch] at the edge lets you down.', moves: ['lower', 'let_go'], show: 'walk 1.4, stop 0.15, crouch 0.2, until hang, wait 0.6, crouch, until land, run 0.6, stop 0.6' }),

  station({ id: 'ladders', at: [12, 26], from: [-2.6, -4.4], sign: 'Ladders', post: [-0.2, -3.4], say: 'Walk up to a ladder, and up you go.', moves: ['ladder', 'leap_off'], show: 'run 1.5, stop 0.2, back+walk 0.2, until ladder, sprint 0.42, stop 0.6',
    build(y) {
      // A stage with a ladder before it; beside it the long one, up to the roof.
      y.block('oak', [-2.6, 2.92, 0.7], [4.7, 0.16, 2.7], { round: 0.03 }); for (const x of [-4.8, -0.4]) { for (const z of [-0.45, 1.85]) y.block('oak', [x, 1.42, z], [0.2, 2.84, 0.2]); y.block('oak', [x, 2.72, 0.7], [0.16, 0.24, 2.4]) } y.block('oak', [-2.6, 2.72, 1.85], [4.4, 0.24, 0.16]); y.g.ladder({ at: y.to(-2.6, 0, -0.76), h: 3, rot: BACK }); y.g.ladder({ at: y.to(2.6, 0, 2.88), h: ROOF, rot: BACK })
    } }),
  station({ id: 'pole', at: [5.4, 26], from: [0, -4.4], with: 'ladders', say: 'Jump at the pole. From its top you leap far.', moves: ['pole', 'pole_top'], show: 'run 0.5, jump 0.3, until pole, run 2.3, stop 0.3, run+jump 0.3, until land, run 0.2, stop 0.5', build(y) { y.g.pole({ at: y.to(0, 0, 0), h: 5.2, r: 0.055 }) } }),

  station({ id: 'ivy', at: [-3, 26.4], from: [2, -4.4], sign: 'The ivy', post: [3.6, -3.4], say: 'Jump at it and climb. [jump] takes you further.', moves: ['climb', 'climb_leap'], show: 'run 0.4, jump 0.3, until climb, run 0.6, right+run 0.5, jump, right+run 0.5, ahead+run 0.4, jump, run 1.4, stop 0.5', build(y) { y.g.ivy({ at: y.to(0, 0, 2.6), size: [7, ROOF], rot: BACK, bloom: true }) } }),

  // One leads to the next, from the gate to the tower, without a foot on the ground: a rope, the bars of the pergola, the bar for the washing, a rail, and up onto the roof.
  station({ id: 'rope', at: [-12, 18], face: LEFT, from: [-5.4, 0], sign: 'The high road', post: [-3.2, -2.2], say: 'Swing on the rope, and let go when it glints.', moves: ['rope'], show: 'run 0.6, jump 0.3, until rope, run 0.5, jump 0.3, until go, stop 0.6',
    build(y) {
      for (const s of [-1, 1]) { y.block('oak', [0, 3.1, s * 1.75], [0.22, 6.2, 0.22]); for (const k of [-1, 1]) y.block('oak', [k * 0.62, 0.62, s * 1.75], [0.14, 1.7, 0.14], { turn: LEFT, tip: k * 0.72, air: true }) } y.block('oak', [0, 6.2, 0], [0.26, 0.24, 4.1], { round: 0.03 }); bellRope(y, [0, 6.06, 0], 4.7)
      y.block('stone', [8.4, 1.32, 0], [2.4, 3.04, 2.4]).block('paving', [8.4, 2.92, 0], [2.6, 0.16, 2.6], { round: 0.03 })
    } }),
  station({ id: 'bars', at: [3.2, 18], face: LEFT, from: [-5.2, 0], with: 'rope', say: 'Jump up to the bars, and go to their end.', moves: ['bars'], show: 'run 0.42, jump 0.3, until bars, run 2.2, crouch, until land, run 0.2, stop 0.5', build: pergola }),
  station({ id: 'highbar', at: [9.1, 18], face: LEFT, from: [-4.6, 0], with: 'rope', say: 'Swing round the bar, then fly on to the rail.', moves: ['high_bar'], bell: [4.6, 4.3, 0], show: 'run 0.6, jump 0.3, until high_bar, run 1.92, jump 0.3, until land, run 0.2, stop 0.5', 
    build(y) {
      // The pole of a clothes line, on which the washing hangs.
      y.g.bar({ at: y.to(0, 2.75, 0), rot: LEFT }); y.block('oak', [0, 1.3, -4.3], [0.12, 2.6, 0.12]).block('chalk', [0, 2.42, -2.55], [0.02, 0.02, 3.5], { air: true, round: 0 })
      for (const [mat, z, w, long] of [['chalk', -1.5, 0.9, 1.3], ['cloth', -2.5, 0.7, 0.9], ['leaf', -3.45, 0.85, 1.15]] as const) y.prism(mat, [[-w / 2, 0], [w / 2, 0], [w / 2, -long], [w / 6, -long - 0.06], [-w / 5, -long + 0.05], [-w / 2, -long - 0.03]], 0.02, [0, 2.42, z], LEFT, { air: true })
    } }),
  station({ id: 'rail', at: [17.4, 22], face: LEFT, from: [-6.9, -4], with: 'rope', say: 'Leap off its end, and you are on the roof.', moves: ['rail'], show: 'run 0.62, jump 0.3, until rail, run 0.8, jump 0.3, until land, run 0.3, stop 0.5', build(y) { y.g.rail([[-4.2, 0.8, -4], [1.4, 0.95, -4], [2.8, 1.35, -2.6], [2, 2.2, 1.4], [-0.4, 3.1, 5.7]].map(([x, h, z]) => y.to(x, h, z)), { color: '#2f86dd' }) } }),

  station({ id: 'zip', at: [-8.4, 32.3], face: RIGHT, from: [6.4, 0], sign: 'The line', post: [4.2, 2.4], say: 'Jump at it: it takes you to the hill.', moves: ['zip'], show: 'sprint 0.75, jump 0.3, until zip, wait 1.9, until land, run 0.2, stop 0.6',
    build(y) {
      const [x, z] = y.at, end = [-26.8 - x, 6.4, 27 - z] as const, way = Math.atan2(end[0], end[2]); y.g.rail([y.to(-0.5, 7.5, 0), y.to(end[0] / 2, 6.8, end[2] / 2), y.to(...end)], { hang: true })
      // At both ends it hangs in a gate.
      for (const [gx, gz, turn, foot] of [[-1.1, 0, RIGHT, ROOF], [end[0] - 0.2, end[2] - 0.07, way, 3.7]]) { const c = Math.cos(turn), s = -Math.sin(turn), top = foot === ROOF ? 7.9 : 6.8; for (const k of [-1.25, 1.25]) y.block('oak', [gx + c * k, (foot + top) / 2, gz + s * k], [0.18, top - foot, 0.18], { turn }); y.block('oak', [gx, top + 0.08, gz], [2.9, 0.2, 0.22], { turn, round: 0.03 }) }
    } }),
  station({ id: 'glide', at: [-18, 7.6], face: LEFT, from: [-0.9, 0], with: 'drops', say: '[jump] again in the air and hold: you glide.', moves: ['glide'], show: 'run 0.3, jump 0.25, wait 0.1, jump 1.9, until land, run 0.3, stop 0.5' }),

  station({ id: 'vault', at: [35, -5.8], from: [0, -0.4], with: 'beams', say: 'Sprint at the fence, and you are over it.', moves: ['vault'], show: 'sprint 0.85, stop 0.6',
    build(y) {
      // A low wall across the way. On the left it is as thick as it is high, on the right it is a hurdle.
      y.g.camera.hint({ at: y.to(0, 1, 0), size: [3.4, 4, 1.2], pitch: 0.82, distance: 4.7 }) // whoever begins here is seen over the beams behind his back
      y.block('rubble', [0, 0.38, 1.9], [3.3, 0.76, 0.34]).block('hands', [0, 0.82, 1.9], [3.36, 0.12, 0.42], { round: 0.03 }).block('rubble', [2.6, 0.44, 2.4], [1.7, 0.88, 1.7]).block('hands', [2.6, 0.94, 2.4], [1.76, 0.12, 1.76], { round: 0.03 }); for (const s of [-1, 1]) y.block('oak', [-2.6 + s * 0.78, 0.36, 1.9], [0.1, 0.72, 0.1]); y.block('oak', [-2.6, 0.33, 1.9], [1.5, 0.4, 0.06]).block('hands', [-2.6, 0.64, 1.9], [1.7, 0.12, 0.12], { round: 0.03 })
    } }),
  station({ id: 'wallrun', at: [25.6, -4], from: [0.5, -7], sign: 'The blue wall', post: [2.9, -6.9], say: 'Sprint beside it and [jump]: you run along it.', moves: ['wall_run'], pits: [{ at: [-0.1, 0.4, 2.6, 5.6], deep: 0.8 }], show: 'sprint 0.55, turn 16, jump 0.3, sprint 0.9, until land, ahead+run 0.4, stop 0.5',
    build(y) { ruin(y, [1.85, 0], 13, [2.9, 3.9, 4.3, 4.3, 3.7, 3.7, 4.4, 4.4, 4, 3.4, 2.6], { turn: LEFT }); blue(y, [1.59, 1.6, 0.4], [0.04, 1.6, 8.4]); for (const z of [-4.6, 0.4, 5.2]) y.block('stone', [2.25, 1.2, z], [0.5, 2.6, 0.7]).block('trim', [2.25, 2.54, z], [0.62, 0.1, 0.82]) } }),
]

/** Bars for hands under a roof of roses. */
function pergola(y: Yard) {
  y.g.bars(y.to(-2.8, 2.6, 0), y.to(2.8, 2.6, 0), { w: 1.06, posts: false }); for (const x of [-2.6, 0, 2.6]) { for (const s of [-1, 1]) y.block('trim', [x, 1.6, s * 0.95], [0.2, 3.2, 0.2], { round: 0.03 }); y.block('oak', [x, 3.24, 0], [0.16, 0.18, 2.7], { air: true }) }
  for (const s of [-1, 1]) y.block('oak', [0, 3.08, s * 0.95], [6.2, 0.16, 0.14], { air: true }); for (const s of [-0.5, 0, 0.5]) y.block('oak', [0, 3.36, s * 1.6], [6.4, 0.08, 0.08], { air: true })
  const { plants } = y.g.land!; for (const [x, z, k] of [[-2.6, -0.95, 0.7], [-2.5, 0.9, 0.55], [-1.2, 0.1, 0.62], [0.2, -0.9, 0.6], [0.1, 0.95, 0.66], [1.5, 0.2, 0.55], [2.6, -0.9, 0.6], [2.7, 0.95, 0.7]]) plants.put('bush_flower', y.at[0] + x, y.at[1] + z, y.g.rng, { y: 3.1, scale: k, solid: false })
  y.g.camera.hint({ at: y.to(0, 1.5, 0), size: [7.4, 3.4, 2.4], pitch: 0, distance: 4.4 }) // from under them, else they hide him
}
