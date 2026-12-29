// Stations: ring, trail, target, drops, beams, stairs, slopes, hill, lip, raft: what everybody can do without a word in skills.
import { smooth, type Entity } from 'geco'
import { bell } from '../bells'
import { ruin } from '../castle'
import { sheet } from '../garden'
import { HARBOUR } from '../land'
import { leap } from '../leap'
import { chute, HILL, SIZE, SLIDE } from '../sizes'
import { station, type Station, type Yard } from '../yard'

const RIGHT = -Math.PI / 2, LEFT = Math.PI / 2, BACK = Math.PI

/** From the lawn onto the fourth of the drops, and on to its edge. */
const UP = 'jump 0.3, until land, run 0.2, jump 0.3, until land, run 0.2, jump 0.4, until land, run 0.17, left+run 0.35, jump 0.3, until land, back+run 1'

export const lawn: Station[] = [
  station({ id: 'ring', at: [0, 0], from: [0, -9], sign: 'The lawn', post: [-3.6, -8.2], say: ['A little push: you tiptoe. [sprint]: you fly.', '[jump], [roll], [dash]: try them while you run.'], moves: ['go', 'roll', 'jump', 'dash', 'skid', 'air_jump', 'breath'],
    show: 'creep 1.2, walk 0.8, run 0.7, sprint 0.8, back+sprint 0.9, left+sprint 0.2, jump 0.25, until land, run 0.45, roll, run 0.5, stop 0.6' }),

  station({ id: 'trail', at: [19, -17], face: LEFT, from: [-10, 1.88], moves: ['trail'], show: 'sprint 2.6, stop 0.5',
    build(y) {
      // Smooth plaster for the left hand, with a yellow band where the palm lies.
      const z = 1.14, h = 2.5; y.block('plaster', [0, h / 2, z], [16, h, 0.44]).block('rubble', [0, 0.18, z - 0.02], [16.1, 0.36, 0.5]).block('stone', [0, h + 0.06, z], [16.2, 0.12, 0.62], { round: 0.03 }).block('hands', [0, SIZE.hand, z + 0.19], [15.2, 0.17, 0.066], { round: 0.004, air: true })
      for (const s of [-1, 1]) y.block('rubble', [s * 8.2, 1.35, z], [0.7, 2.7, 0.7]).block('stone', [s * 8.2, 2.78, z], [0.86, 0.16, 0.86], { round: 0.04 })
      // On the way home a rail for the right one.
      const [from, to] = [-41, -28], n = 6; y.block('hands', [(from + to) / 2, SIZE.fence - 0.05, 4.8], [to - from + 0.2, 0.1, 0.16], { round: 0.03 }); for (const up of [0.35, 0.66]) y.block('oak', [(from + to) / 2, up, 4.8], [to - from, 0.11, 0.05])
      for (let i = 0; i <= n; i++) y.block('oak', [from + (to - from) * i / n, 0.45, 4.8], [0.13, 0.9, 0.13])
    } }),

  station({ id: 'target', at: [6.5, -26], face: BACK, from: [0.6, 1.4], sign: 'The target', post: [2.8, 1.1], say: '[interact] here, and you keep your eyes on it.', moves: ['go'], show: 'use, wait 0.3, left+walk 0.8, left+run 0.8, ahead+run 0.3, right+run 1.4, back+run 0.6, stop 0.3, use',
    build(y) {
      const e = y.model([0, 0, -1.5], (m) => {
        m.paint('#d8b36a', 'cloth'); m.cylinder(0.62, 0.24, { sides: 28 }).turn(Math.PI / 2).at(0, 1.35, 0); for (const [r, c] of [[0.54, '#f6f3ea'], [0.42, '#2f86dd'], [0.29, '#e23c28'], [0.15, '#ffb400']] as const) { m.paint(c, 'matte'); m.cylinder(r, 0.03, { bevel: 0.004 }).turn(Math.PI / 2).at(0, 1.35, 0.12 + (0.54 - r) * 0.03) }
        m.paint('#8a5f38', 'wood'); for (const [x, z, a] of [[-0.42, 0.02, 0.16], [0.42, 0.02, -0.16]] as const) m.box(0.09, 2.1, 0.09).turn(0, 0, a).at(x, 1, z - 0.16); m.box(0.09, 2.1, 0.09).turn(0.42).at(0, 0.95, -0.55)
      }, { name: 'target', sculpt: { shape: 'cylinder' } })
      watch(y, e)
    } }),

  station({ id: 'drops', at: [-18, 7.6], face: RIGHT, from: [6.4, -3], sign: 'The broken keep', post: [6.7, -5.4], say: 'Jump off, hold a direction, and you roll.', moves: ['land_roll', 'land_hard', 'fall'], // Up to the fourth and off it with the stick, once round, and off it again without.
    show: `run 0.2, ${UP}, until fall, until land, run 0.75, right+run 0.8, ahead+run 0.55, ${UP}, until fall, stop 0.1, until land, stop 0.8`,
    build(y) {
      // Five blocks round a corner, each a jump higher than the last: .7, 1.4, 2.7, 3.8 and the tower in the middle.
      const at = [[3, -3], [0, -3], [-3, -1.5], [-1.5, 3], [0, 0]] as const, size = [[3, 3], [3, 3], [3, 6], [6, 3], [3, 3]] as const
      at.forEach(([x, z], i) => { const h = SIZE.drops[i], [w, d] = size[i]; y.block('stone', [x, (h - 0.12) / 2, z], [w, h - 0.12, d]).block('hands', [x, h - 0.06, z], [w + 0.1, 0.12, d + 0.1], { round: 0.03 }).block('oak', [x, h + 0.002, z], [w - 0.24, 0.02, d - 0.24], { round: 0.002 }) })
      // How high each is, where one lands who comes down from it.
      const say = (i: number, x: number, z: number, face: number) => y.paint(`${SIZE.drops[i]}`, [x, SIZE.drops[i] - 0.12 - (i ? 0.42 : 0.29), z], { face, tall: i ? 0.42 : 0.3 }), off = 0.006
      say(0, 4.5 + off, -3, RIGHT); say(1, 0, -4.5 - off, 0); say(2, -3, -4.5 - off, 0); say(2, -4.5 - off, -1.5, LEFT); say(3, -1.5, 4.5 + off, BACK); say(3, -4.5 - off, 3, LEFT); say(4, 1.5 + off, 0, RIGHT)
      ruin(y, [3.4, 4.26], 3.8, [3.8, 3.5, 2.6, 1.6, 0.9], { windows: [-0.9], sill: 0.9 })
    } }),

  station({ id: 'beams', at: [35, -9], from: [0, -5], sign: 'Under and over', post: [2.7, -4.6], say: '[crouch] at a run, and you slide under.', moves: ['crouch', 'slide'], show: 'sprint 0.45, crouch 0.6, wait 0.2, stop 0.8',
    build(y) {
      // Beams across the track: two to duck under, one to slide under. They push back, so they are red.
      for (const [z, h] of [[-0.3, SIZE.duck], [0.9, SIZE.duck], [2.3, SIZE.low]] as const) { for (const s of [-1, 1]) y.block('oak', [s * 1.75, (h + 0.42) / 2, z], [0.2, h + 0.42, 0.2]); y.block('push', [0, h + 0.13, z], [3.3, 0.26, 0.26], { round: 0.1 }) }
      // Beside it a tunnel for hands and knees, and a slot for the belly.
      const tunnel = (x: number, w: number, h: number, long: number) => { for (const s of [-1, 1]) y.block('stone', [x + s * (w / 2 + 0.12), h / 2, 0.2], [0.24, h, long]); y.block('oak', [x, h + 0.07, 0.2], [w + 0.6, 0.14, long + 0.16]) }; tunnel(-2.72, 1, SIZE.low, 3.4); tunnel(2.72, 1, SIZE.belly, 1.6)
      y.g.camera.hint({ at: y.to(0, 1, 0.6), size: [7, 4, 7], pitch: 0.46, distance: 5.6 }) // seen from higher up, no beam hides him
    } }),

  station({ id: 'stairs', at: [16.5, -9], face: LEFT, from: [-6.2, 0.5], sign: 'Steps and ramps', post: [-6.4, 3.6], say: 'Run up the steps: your feet miss none.', moves: ['go'], show: 'walk 1.2, run 1.3, stop 0.4', build: stairs }),
  station({ id: 'slopes', at: [16.5, -9], face: RIGHT, from: [6.4, 0.5], with: 'stairs', say: 'Down the ramps you lean back.', moves: ['go'], show: 'walk 1.2, run 1.3, stop 0.4' }),

  station({ id: 'hill', at: [-29, 23], face: RIGHT, from: [14, 1.4], sign: 'The slide', post: [13.2, -1.2], say: 'Up the steps, then run at the slide.', moves: ['hill_slide'], show: 'run 2.88, right+run 0.35, right+sprint 2.2, stop 0.47',
    build(y) {
      const [x0, x1] = HILL.stairs.map((x) => x + 29), n = Math.round(HILL.top / SIZE.stair), tread = (x0 - x1) / n, z = 1.4, rise = HILL.top / n
      for (let i = 0; i < n; i++) y.block('stone', [x0 - (i + 0.5) * tread, (i + 1) * rise - 0.25, z], [tread + 0.04, 0.5, 2.6], { round: 0.012 })
      // A low wall on both sides, which climbs with them.
      const long = Math.hypot(x0 - x1, HILL.top), up = Math.atan2(HILL.top, x0 - x1); for (const s of [-1, 1]) y.block('rubble', [(x0 + x1) / 2, HILL.top / 2 - 0.05, z + s * 1.53], [0.46, 0.9, long + 0.3], { turn: RIGHT, tip: -up }).block('stone', [(x0 + x1) / 2 - Math.sin(up) * 0.46, HILL.top / 2 + 0.41, z + s * 1.53], [0.6, 0.12, long + 0.5], { turn: RIGHT, tip: -up, round: 0.03 })
      y.block('oak', [0, HILL.top + 0.06, SLIDE.from + 1.6 - 23], [SLIDE.wide + 0.3, 0.18, 3.3]) // where the chute begins
      y.g.camera.hint({ at: y.to(0, 2, -9), size: [6, 9, 15], pitch: 0.65, distance: 5.6 }) // rise before the crest so the slope stays below the camera
    } }),
  station({ id: 'lip', at: [-29, 8.5], face: BACK, from: [0, 11.6], with: 'hill', say: 'Jump off its lip: which bell can you reach?', moves: ['hill_slide'], bell: [0, 3.7, -3.9], show: 'sprint 1.6, jump 0.3, until land, run 0.4, stop 0.8',
    build(y) {
      // The chute: its bed, two rims, and walls of rubble under them, down to the grass.
      const { from, to, wide } = SLIDE, w = wide / 2, out = w + 0.14, N = 48, rows = Array.from({ length: N + 1 }, (_, i) => from + (to - from) * i / N), bed = [[w, 0.3], [w - 0.1, 0.28], [w - 0.3, 0.05], [w - 0.55, 0], [0.55 - w, 0], [0.3 - w, 0.05], [0.1 - w, 0.28], [-w, 0.3]], rim = [[out, -0.1], [out, 0.34], [w, 0.34], [w, 0.3]], under = [[out, -9], [out, -0.1]]
      /** A cross-section, metres to the left and above the bed, drawn along the chute. What is far below ends in the ground. */
      const skin = (cut: number[][]) => {
        const pos: number[] = [], uv: number[] = [], idx: number[] = []; let run = 0
        rows.forEach((z, i) => { if (i) run += Math.hypot(z - rows[i - 1], chute(z) - chute(rows[i - 1])); let s = 0; const at = cut.map(([x, up]) => [x, Math.max(-0.35, chute(z) + up)]); at.forEach(([x, up], k) => { if (k) s += Math.hypot(x - at[k - 1][0], up - at[k - 1][1]); pos.push(x, up, z - 8.5); uv.push(s / 1.4, run / 1.4); if (i && k) { const a = i * cut.length + k, b = a - cut.length; idx.push(b - 1, a - 1, b, b, a - 1, a) } }) }); return sheet(pos, uv, idx)
      }, right = (cut: number[][]) => cut.map(([x, up]) => [-x, up]).reverse()
      y.shape('run', skin(bed)); for (const s of [rim, right(rim)]) y.shape('chalk', skin(s)); for (const s of [under, right(under)]) y.shape('rubble', skin(s)); y.block('run', [0, chute(to) / 2 - 0.05, to + 0.03 - 8.5], [wide + 0.28, chute(to) + 0.1, 0.06], { round: 0.005 })
      leap(y, to - 8.5, -1, [4, 6, 8, 10]); bell(y, [0, 3.55, -8], BACK) // the second one only for who came fast
    } }),

  station({ id: 'raft', at: [-6.5, -26.5], face: BACK, from: [0, 7.2], sign: 'The raft', post: [-2.6, 5.7], say: 'Jump aboard, and off again over there.', moves: ['jump'], show: 'run 0.64, jump 0.25, until land, run 0.26, jump 0.25, until land, run 0.3, stop 0.6',
    ready: (g) => Math.abs(g.state.raft % 3.5 - 2.25) > 0.65, // it is just coming over, and one would meet its side
    build(y) {
      // Quays round the water, and the raft between them.
      const [x, z, w, d] = [HARBOUR[0] + 6.5, HARBOUR[1] + 26.5, HARBOUR[2], HARBOUR[3]], quay = (at: [number, number], size: [number, number]) => y.block('stone', [at[0], -0.11, at[1]], [size[0] + 0.2, 0.22, size[1] + 0.2], { round: 0.03 }).block('rubble', [at[0], -1.6, at[1]], [size[0], 2.8, size[1]])
      quay([x - 0.4, z + d / 2 + 0.5], [w + 2.8, 1]); quay([x - 0.4, z - d / 2 - 0.5], [w + 2.8, 1]); quay([x + w / 2 + 0.5, z], [1, d])
      const raft = y.model([0, -0.32, -0.5], (m) => {
        m.paint('#a8773f', 'wood'); m.row(9, 0.5, () => m.box(0.47, 0.12, 4.2, 0.02).at(0, 0.24, 0)); m.paint('#7d5630', 'wood'); for (const s of [-1.5, 1.5]) m.box(4.5, 0.16, 0.2).at(0, 0.1, s); m.paint('#3f6f9a', 'paint'); for (const a of [-1, 1]) for (const b of [-1.35, 0, 1.35]) m.cylinder(0.3, 1.2, { sides: 14 }).turn(0, 0, LEFT).at(a * 1.35, -0.12, b)
        m.paint('#8a5f38', 'wood'); for (const a of [-1, 1]) for (const b of [-1, 1]) m.cylinder(0.05, 0.98).at(a * 2.12, 0.78, b * 1.9); m.paint('#ffb400', 'cloth'); for (const a of [-2.12, 2.12]) m.tube([[a, 1.2, -1.9], [a, 1.06, 0], [a, 1.2, 1.9]], 0.032)
      }, { name: 'raft', body: 'kinematic', sculpt: { shape: 'mesh' }, data: { surface: 'wood' } })
      // From side to side, with a rest at each: it is always somewhere under whoever jumps straight across. It goes while somebody is near; else the water rests.
      const x0 = raft.pos.x, { state, players } = y.g; state.raft = 0; raft.float({ draught: 0.19, bob: 0.4, sway: 0.4 })
      raft.update = (dt) => { if (!players.some((p) => p.entity && p.entity.pos.distanceTo(raft.pos) < 18)) return; const t = (state.raft += dt) % 7 / 3.5, way = smooth(0.12, 0.88, t % 1); raft.pos.x = x0 + 2 * (t < 1 ? way * 2 - 1 : 1 - way * 2) }
    } }),
]

/** Three flights side by side, each higher than the one before it: steps up from the lawn, a ramp down behind. */
function stairs(y: Yard) {
  const from = -3.5, to = 3.5, s = SIZE.stair, tread = 0.3, ramp = 0.2
  for (const [n, z, flat] of [[4, 2.8, 1.9], [8, 0.5, 1.3], [12, -1.8, 0.9]]) {
    const h = n * s, end = from + (n - 1) * tread + flat, long = to - end, a = Math.atan2(h, long)
    for (let i = 0; i < n; i++) { const deep = i < n - 1 ? tread : flat; y.block('stone', [from + i * tread + deep / 2, (i + 1) * s / 2, z], [deep, (i + 1) * s, 2.28], { round: 0.012 }) }
    y.block('run', [end + long / 2 - Math.sin(a) * ramp / 2, h / 2 - Math.cos(a) * ramp / 2, z], [2.28, ramp, Math.hypot(h, long)], { turn: LEFT, tip: a, round: 0.01 })
    y.prism('stone', [[0, 0], [long - 0.25, 0], [0, h - 0.12]], 2.24, [end, 0, z])
  }
}
/** While he looks at it he goes sideways and back, his eyes stay on it, and so does the camera. */
function watch({ g }: Yard, target: Entity) {
  let who: any; const look = (on: any) => { if (who?.alive) { who.strafe = false; who.look?.() } g.player.camera.lock(on ? target : undefined); who = on; if (on) { on.strafe = true; on.look?.(target) } }
  g.use(target, { label: 'Look at it', r: 3.4, run: (e) => { if (e === g.player.entity) look(who ? undefined : e) } })
  g.update(() => { if (!who) return; const e = g.player.entity; if (who !== e || who.dist(target) > 9) return look(undefined); if (g.input.pressed('interact') && who.dist(target) > 3.4) look(undefined) })
}
