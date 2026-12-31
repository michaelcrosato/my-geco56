// Stations where the world pushes back: narrow places, fists and kerbs, walls, ice and coals, floors that move, wind, and the pond.
// What is red here pushes, trips or hits. Hill, chute and raft are in lawn.ts.
import { clamp, Rng, smooth, type Character, type Entity, type RecipeOptions } from 'geco'
import { pane, ruin } from '../castle'
import { SEA } from '../sizes'
import { station, type Station, type Yard } from '../yard'

const RIGHT = -Math.PI / 2, LEFT = Math.PI / 2, BACK = Math.PI, RED = '#e23c28', CREAM = '#f6f3ea', STEEL = '#aab2ba', WOOD = '#8a5f38', GOLD = '#ffb400'
type Place = readonly [number, number, number]
/** Whoever is played, or his double if that one is nearer, and where he is, seen from a place of the yard. */
function near(y: Yard, [x, h, z]: Place) {
  const o = y.to(x, h, z), far = (e?: Character) => e?.alive ? Math.hypot(e.pos.x - o[0], e.pos.z - o[2]) : Infinity, a = y.g.player.entity as Character | undefined, b = y.g.state.double as Character | undefined, e = far(b) < far(a) ? b : a
  return e?.alive ? { e, x: e.pos.x - o[0], y: e.pos.y - o[1], z: e.pos.z - o[2] } : undefined
}

export const world: Station[] = [
  // ---- narrow places ----
  station({ id: 'squeeze', at: [16.3, 0.4], from: [0, -4.7], sign: 'Narrow places', post: [-2, -3.9], say: 'Into the gap: just push on.', moves: ['squeeze'], show: 'run 3.4, stop 0.5',
    build(y) {
      const gap = 0.44, w = 1.2; for (const s of [-1, 1]) y.block('rubble', [s * (gap + w) / 2, 1.1, 0], [w, 2.2, 2.6]).block('stone', [s * (gap + w + 0.06) / 2, 2.26, 0], [w + 0.06, 0.14, 2.8], { round: 0.03 })
      y.g.camera.hint({ at: y.to(0, 1, 0), size: [2.4, 4, 5], pitch: 0.75, distance: 4.4 }) // from above one sees him in there
    } }),
  station({ id: 'shelf', at: [19, 0.2], face: BACK, from: [-0.35, 5.2], with: 'squeeze', say: 'Along the ledge you go with your back flat.', moves: ['sidle'], show: 'run 0.45, turn -24, run 3.6, stop 0.6',
    build(y) {
      // Two steps up, then a ledge too narrow to walk on, with a wall at his back.
      const top = 1.26, w = 0.21; y.block('stone', [-0.4, 0.21, 3.95], [1.22, 0.42, 0.52]).block('stone', [-0.4, 0.42, 3.45], [1.22, 0.84, 0.52]); for (const [z, d] of [[2.35, 1.7], [-2.3, 1.6]]) y.block('stone', [-0.4, top / 2, z], [1.22, top, d])
      y.block('rubble', [0, top / 2, 0], [2 * w, top, 3.1]).block('hands', [w - 0.004, top + 1.08, 0], [0.012, 0.2, 3.1], { round: 0, air: true }); ruin(y, [w + 0.22, 0], 6.4, [3.4, 4.2, 4.6, 4.6, 5.2, 4.4, 3.6], { turn: LEFT, thick: 0.44 }); for (const z of [-1.9, 0, 1.9]) pane(y, [w + 0.44, 1.5, z], LEFT, 0.7, 1.3)
    } }),

  // ---- blows ----
  station({ id: 'drill', at: [6.5, -33], face: LEFT, from: [-5.6, 0], sign: 'Three fists', post: [-4.9, 2.6], say: 'If you stroll, they get you. Run, or duck.', moves: ['stagger', 'roll_aside', 'spring_up'], show: 'walk 5.4, stop 1.2, run 1, stop 0.5',
    build(y) {
      // An alley, not too high to look into. The third fist throws him against the other wall.
      // Behind the start there is a wall: the view comes down over it. Then it looks along the alley, over its walls, from whichever end one comes.
      y.g.camera.hint({ at: y.to(-5.5, 1, 0), size: [2.6, 4, 3.4], pitch: 0.95, distance: 3.7 }); y.g.camera.hint({ at: y.to(0.6, 1, 0), size: [9.4, 4, 3.4], yaw: [LEFT, RIGHT], pitch: 0.5, distance: 5.2 })
      for (const s of [-1, 1]) y.block('rubble', [0.5, 0.95, s * 1.62], [9.6, 1.9, 0.4]).block('stone', [0.5, 1.95, s * 1.62], [9.8, 0.12, 0.56], { round: 0.03 })
      fist(y, [-3, 1.22, -1.4], 1, { weight: 0.25, push: 3 }); fist(y, [0.2, 1.22, 1.4], -1, { weight: 0.65, push: 5 }); fist(y, [3.6, 1.22, -1.4], 1, { weight: 1, push: 7.5, lift: 4 })
    } }),
  station({ id: 'thrower', at: [6.5, -28.9], face: RIGHT, from: [5.7, 0], moves: ['breakfall', 'roll_aside', 'spring_up'], show: 'run 0.98, stop 0.22, roll 0.1, wait 0.7, run 0.4, stop 0.5',
    build(y) {
      const x = 2.5, e = y.block('oak', [x, 0.03, 0], [1.7, 0.06, 1.5]).model([x, 0, 0], (m) => {
        m.part('flap', [0, 0.1, -0.75], () => { m.paint(RED, 'paint'); m.box(1.3, 0.07, 1.5, 0.03).at(0, 0.11, 0); m.paint(CREAM, 'paint'); for (const z of [-0.36, 0, 0.36]) m.box(0.9, 0.012, 0.1).at(0, 0.148, z) })
      }, { name: 'flap', shadow: false, rot: LEFT, sculpt: { shape: 'box' } }), flap = e.part('flap'); let up = 0, rest = 0; small(y, e)
      y.g.update((dt) => {
        rest -= dt; up = up > 0.01 && rest < 0.8 ? up * Math.exp(-6 * dt) : up; const h = near(y, [x, 0.14, 0]); if (!h || rest > 0 || !h.e.grounded || Math.abs(h.x) > 0.8 || Math.abs(h.z) > 0.75 || h.y > 0.2) return
        // However fast he comes, he flies five metres.
        rest = 1.2; up = 1; h.e.hurt(0, { weight: 1, push: Math.max(1, 5 + h.e.vel.x), lift: 10, from: y.to(x + h.x + 2, 0, h.z) }); y.g.sfx('bounce', { at: e, volume: 0.8 })
      }); y.g.frame(() => { flap.rotation.x = -1.1 * up })
    } }),
  station({ id: 'startle', at: [10.6, -25.6], face: BACK, from: [0, 4.2], moves: ['startle'], show: 'walk 1.95, stop 1.2, right+walk 0.8, back+run 0.8, stop 0.4', build: surprise }),
  station({ id: 'kerb', at: [-2.4, -18], face: BACK, from: [0, 5.2], moves: ['stumble'], show: 'sprint 0.95, stop 0.6',
    build(y) { small(y, y.model([0, 0, 0], (m) => { m.paint(RED, 'paint'); for (const z of [2.3, -2.1]) m.box(3, 0.15, 0.22, 0.04).at(0, 0.065, z) }, { name: 'sills', tag: 'trips', shadow: false, sculpt: { shape: 'mesh' } })) } }),
  station({ id: 'bonk', at: [-11, 32.5], face: LEFT, from: [-8, 0], moves: ['rebuff', 'bonk'], show: 'sprint 1.2, stop 0.4, back+run 1, ahead+sprint 0.5, roll 0.1, wait 0.3, stop 1.6, back+run 0.7, stop 0.5',
    build(y) { for (const [r, c] of [[0.72, 0], [0.5, 1], [0.27, 0]]) y.block(c ? 'chalk' : 'push', [-0.004 - (0.72 - r) * 0.02, 1.15, 0], [0.02, r * 2, r * 2], { round: 0, air: true }) } }), // on the end of the castle, as high as nobody jumps

  // ---- underfoot ----
  station({ id: 'ice', at: [-18, -6.9], face: RIGHT, from: [6.6, 0], sign: 'Four beds', post: [5.8, -1.7], say: 'Ice, mud, oil, embers: how do you get across?', moves: ['slip'], show: 'sprint 0.75, stop 0.5, back+run 1.1, ahead+run 0.8, stop 0.9', build(y) {
      y.g.puddle('ice', { at: y.to(0, 0, 0), size: [9.4, 2] }); const flat = { air: true, round: 0 }; for (let i = 0; i < 5; i++) y.block('paving', [0, 0.012, -1.175 + 2.35 * i], [9.4, 0.024, 0.33], flat); for (const x of [-4.86, 4.86]) y.block('paving', [x, 0.013, 3.525], [0.34, 0.024, 9.73], flat) // all four of them between flagstones
    } }),
  station({ id: 'mud', at: [-18, -4.55], face: RIGHT, from: [6.6, 0], with: 'ice', moves: ['go'], show: 'run 2.4, jump 0.2, until land, run 0.6, stop 0.4', build: (y) => { y.g.puddle('mud', { at: y.to(0, 0, 0), size: [9.4, 2] }) } }),
  station({ id: 'oil', at: [-18, -2.2], face: RIGHT, from: [6.6, 0], with: 'ice', moves: ['slip'], show: 'sprint 0.9, back+sprint 0.4, stop 1.9, run 0.5, stop 0.6', build: (y) => { y.g.puddle('oil', { at: y.to(1, 0, 0), size: [7.4, 2] }); y.block('paving', [-3.7, 0.012, 0], [2, 0.024, 2.02], { air: true, round: 0 }) } }), // whoever slides off it comes to rest on stone, and not on the belt
  station({ id: 'coals', at: [-18, 0.15], face: RIGHT, from: [6.6, 0], with: 'ice', moves: ['hot_foot'], show: 'run 1, stop 0.8, run 1.6, stop 0.5',
    build(y) {
      const bed = y.model([0, 0, 0], (m) => {
        m.paint('#2b2422', 'stone'); m.box(9.2, 0.07, 1.9, 0.03).at(0, 0.02, 0); for (let i = 0; i < 90; i++) { const hot = m.rng.next() < 0.45; m.paint(hot ? '#ff5a14' : '#3a302c', hot ? 'glow' : 'stone'); m.rock(m.rng.range(0.1, 0.24), m.rng.range(0.05, 0.1)).at(m.rng.range(-4.4, 4.4), 0.05, m.rng.range(-0.8, 0.8)) }
      }, { name: 'coals', tag: 'hot', shadow: false, sculpt: { shape: 'box' } }); bed.data.surface = 'stone'; small(y, bed, 34); y.g.sfx('fire', { at: bed, loop: true, range: 13, volume: 0.8 }); if (y.g.render.quality.name !== 'low') for (const x of [-3, 0, 3]) y.g.fx('embers', y.to(x, 0.1, 0), { scale: 0.7 })
    } }),

  // ---- what moves ----
  station({ id: 'belt', at: [-24, -2], from: [0, -4.6], with: 'ice', moves: ['go'], show: 'run 0.4, walk 1.3, run 1.9, stop 0.5, back+walk 1, stop 1',
    build: belt }),
  station({ id: 'lift', at: [-10.8, -33.05], face: RIGHT, from: [2.5, 0], sign: 'Lift and wind', post: [2.4, 1.2], say: 'Jump while it rises: you fly far into the water.', moves: ['jump', 'swim'], show: 'walk 1.15, stop 0.8, left+run 0.3, jump 0.3, until swim, left+run 0.8, stop 0.6',
    build: lift }),
  station({ id: 'wind', at: [-6, -35], face: RIGHT, from: [6, 0], with: 'lift', say: 'Into the wind you get only with [sprint].', moves: ['go'], show: 'walk 0.8, run 2.2, sprint 2.4, stop 1.2', build: blower }),

  // ---- the pond ----
  station({ id: 'shallows', at: [-19, -21], face: BACK, from: [0, 5], with: 'bank', moves: ['go'], show: 'run 0.9, left+run 1.7, back+run 1.2, stop 0.6' }),
  station({ id: 'bank', at: [-26, -20], face: BACK, from: [0, 4.6], sign: 'The lake', post: [-3.4, 3.2], say: 'Swim against an edge, and you climb out.', moves: ['swim', 'climb_out'], show: 'run 1.6, stop 0.9, back+run 2.7, stop 0.5',
    build(y) { y.block('oak', [0, -0.03, 0], [1.9, 0.16, 5.4], { round: 0.03 }); for (const z of [-2.4, -0.2, 2]) for (const s of [-1, 1]) y.block('oak', [s * 0.86, -1.35, z], [0.2, 2.9, 0.2], { round: 0.03 }); y.block('oak', [0, -0.75, -2.5], [1.6, 1.1, 0.1]).block('hands', [0, 0.052, -2.62], [1.9, 0.02, 0.18], { round: 0.004 }) } }),
  station({ id: 'deep', at: [-38, -20], face: BACK, from: [0, 4.8], with: 'bank', say: 'Off the tower [roll] is a header. [crouch] dives deeper.', moves: ['dive_in', 'sink', 'kick_up', 'leap_out'], show: 'run 0.6, until ladder, run 1.25, sprint 0.18, roll 0.1, stop 0.8, hold crouch, turn 100, run 0.85, drop crouch, jump 0.13, stop 1.2, turn -100, run 0.75, jump 0.2, wait 0.45, stop 1.8',
    build(y) {
      const top = 3; y.block('rubble', [0, top / 2 - 0.5, 0.9], [2.2, top + 0.88, 2.2]).block('stone', [0, top - 0.05, 0.9], [2.4, 0.14, 2.4], { round: 0.03 }).block('oak', [0, top + 0.03, -1.5], [0.9, 0.08, 3.4], { round: 0.02 }); small(y, y.g.ladder({ at: y.to(0, 0, 2.06), h: top + 0.02, rot: 0 }))
      ring(y, [0, SEA - 1.85, -11.6])
    } }),
  station({ id: 'current', at: [-31, -34.2], face: RIGHT, from: [5.7, 0], with: 'bank', say: 'Against the race you need [sprint].', moves: ['swim', 'climb_out'], show: 'run 0.5, stop 0.9, back+sprint 1.4, ahead+run 2.2, stop 0.8',
    build(y) {
      // A mill race through the pond, with a quay at either end.
      for (const s of [-1, 1]) y.block('rubble', [0, -0.95, s * 1.35], [9.2, 1.5, 0.5]).block('stone', [0, -0.18, s * 1.35], [9.3, 0.1, 0.62], { round: 0.03 }); for (const s of [-1, 1]) y.block('stone', [s * 5.5, -0.9, 0], [1.8, 1.54, 3.3], { round: 0.03 }).block('hands', [s * 4.62, -0.12, 0], [0.1, 0.03, 2.2], { round: 0.004 })
      y.g.water({ level: SEA + 0.06, kind: 'river', area: { at: [y.at[0], y.at[1]], size: [9.2, 2.2] }, dig: false, plants: false }).current.set(-2.1, 0, 0)
    } }),
]

/** Small things are drawn only from near by: so many metres, fewer on a weak phone. */
export function small(y: Yard, e: Entity, far = 24) { const { g } = y, most = g.render.quality.name === 'low' ? Math.min(far, 12) : far; g.frame(() => { e.visible = g.players.some((p) => p.entity && Math.hypot(e.pos.x - p.entity.pos.x, e.pos.z - p.entity.pos.z) < most) }) }
/** A fist on a spring, in a wall with a box behind it. It shoots out after somebody who strolls by, and whoever ducks or is quick gets away. */
function fist(y: Yard, at: Place, way: 1 | -1, blow: { weight: number; push: number; lift?: number }) {
  const long = 1.35, size = 0.2 + 0.09 * blow.weight, e = y.block('oak', [at[0], at[1], at[2] - way * 1.12], [size * 2.6, size * 2.6, 1.42]).model(at, (m) => {
    m.part('glove', [0, 0, 0], () => {
      m.paint(STEEL, 'metal'); m.tube(Array.from({ length: 73 }, (_, i) => [Math.cos(i * 0.785) * size * 0.42, Math.sin(i * 0.785) * size * 0.42, 0.34 - i / 72 * 1.62]), 0.018); m.paint(CREAM, 'cloth'); m.cylinder(size * 0.62, 0.12, { sides: 16 }).turn(LEFT).at(0, 0, 0.35)
      m.paint(RED, 'gloss'); m.ball(size).scale(1, 0.95, 1.15).at(0, 0, 0.38 + size); m.capsule(size * 0.32, size * 0.7).turn(0.5, 0, 0.9).at(size * 0.75, size * 0.42, 0.36 + size * 0.7)
    })
  }, { name: 'fist', shadow: false, rot: way < 0 ? BACK : 0, sculpt: { shape: 'none' } }), glove = e.part('glove'); let t = 9, out = 0, met = true, left = true; small(y, e)
  y.g.update((dt) => {
    // It waits, trembles, shoots out, and is drawn back in.
    t += dt; const h = near(y, [at[0], 0, at[2]]), here = !!h && Math.abs(h.x) < 1.15 && h.z * way > 0 && h.z * way < 2.6 && h.y < 1.4; if (!here) left = true; else if (t > 1.6 && left) { t = 0; met = left = false; y.g.sfx('click', { at: e, volume: 0.7 }) }
    out = t < 0.34 ? -0.07 : t < 0.42 ? (t - 0.34) / 0.08 : t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) / 0.6); if (met || t < 0.36) return; if (t > 0.6) met = true
    if (h && here && Math.abs(h.x) < 0.62 && h.y + h.e.mover!.s.height > at[1] - size * 0.6) { met = true; h.e.hurt(0, { ...blow, from: y.to(at[0] + h.x * 0.6, 0, at[2] - 0.6 * way), kind: 'fist' }) } else if (t < 0.36 + dt) y.g.sfx('whoosh', { at: e, volume: 0.6 })
  })
  y.g.frame(() => { glove.position.set(t < 0.34 ? Math.sin(y.g.time * 70) * 0.012 : 0, 0, out * long) })
}
/** A box with somebody in it. */
function surprise(y: Yard) {
  const e = y.model([0, 0, -0.9], (m) => {
    m.paint(RED, 'paint'); m.box(0.72, 0.62, 0.72, 0.03).at(0, 0.31, 0); m.paint(GOLD, 'paint'); for (const s of [-1, 1]) for (const k of [-1, 1]) m.box(0.08, 0.64, 0.08, 0.02).at(s * 0.33, 0.32, k * 0.33); m.ball(0.12).scale(1, 1, 0.3).at(0, 0.32, 0.36)
    m.part('lid', [0, 0.62, -0.36], () => { m.paint(RED, 'paint'); m.box(0.78, 0.08, 0.78, 0.03).at(0, 0.66, 0); m.paint(GOLD, 'paint'); m.box(0.8, 0.05, 0.1, 0.02).at(0, 0.69, 0) })
    m.part('jack', [0, 0.3, 0], () => {
      m.paint(STEEL, 'metal'); m.tube(Array.from({ length: 57 }, (_, i) => [Math.cos(i * 0.785) * 0.12, 0.3 + i / 56 * 0.42, Math.sin(i * 0.785) * 0.12]), 0.016); m.paint('#ffd9b0', 'matte'); m.ball(0.2).at(0, 0.88, 0); m.paint(RED, 'gloss'); m.ball(0.06).at(0, 0.86, 0.2); m.both(() => { m.paint('#23405f', 'gloss'); m.ball(0.032).at(0.08, 0.94, 0.17); m.paint(GOLD, 'cloth'); m.ball(0.1).at(0.2, 0.92, -0.02) })
      m.paint('#2f86dd', 'cloth'); m.cone(0.15, 0.34, 14).at(0, 1.17, -0.02); m.paint(CREAM, 'cloth'); m.ball(0.05).at(0, 1.35, -0.02); m.lathe([[0.02, 0], [0.24, -0.03], [0.26, 0.02], [0.02, 0.06]]).at(0, 0.7, 0)
    })
  }, { name: 'red box', shadow: false, sculpt: { shape: 'box' } }), lid = e.part('lid'), jack = e.part('jack'); let open = 0, speed = 0, out = false; small(y, e)
  y.g.update((dt) => {
    const h = near(y, [0, 0, -0.9]), far = h ? Math.hypot(h.x, h.z) : 9; if (!out && far < 1.75) { out = true; y.g.sfx('bounce', { at: e, volume: 0.9, pitch: 1.3 }); y.g.fx('confetti', y.to(0, 1, -0.9), { scale: 0.5 }); void h!.e.do('startle', e) } else if (out && far > 5) out = false
    // Out it comes on its spring, and dances until everybody has gone.
    speed += ((out ? 1 : 0) - open) * (out ? 190 : 40) * dt; speed *= Math.exp(-(out ? 3.2 : 9) * dt); open = Math.max(0, open + speed * dt)
  })
  y.g.frame(() => { lid.rotation.x = -Math.min(1.9, open * 2.2); jack.scale.setScalar(0.45 + 0.55 * Math.min(1, open)); jack.scale.y *= 0.3 + 0.7 * open; jack.rotation.z = Math.sin(y.g.time * 5) * 0.12 * open; jack.visible = open > 0.03 })
}
/** A motor under it hums, and every joint of the tread clacks as it goes over the roller. */
const MOTOR: RecipeOptions = { seconds: 1.392, loop: true, volume: 0.17, layers: [{ wave: 'saw', freq: 47, seconds: 1.392, filter: 'low', cutoff: 230, volume: 0.7 }, { wave: 'noise', seconds: 1.392, filter: 'band', cutoff: 620, q: 0.7, volume: 0.22 }, ...[0.1, 0.448, 0.796, 1.144].map((delay) => ({ body: 'wood' as const, freq: 150, seconds: 0.09, delay, volume: 0.35 }))] }
/** A tread that runs towards whoever comes. Its arrows come out from under one roller and go in under the other. */
function belt(y: Yard) {
  const long = 6, speed = 2.3, apart = 0.8, e = y.model([0, 0, 0], (m) => {
    m.paint('#4a5058', 'rubber'); m.box(1.5, 0.14, long, 0.02).at(0, 0.07, 0); m.paint(RED, 'paint'); for (const s of [-1, 1]) m.box(1.6, 0.17, 0.56, 0.06).at(0, 0.085, s * (long / 2 - 0.1))
    m.part('arrows', [0, 0, 0], () => { m.paint(GOLD, 'paint'); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) m.box(0.12, 0.008, 0.62).turn(0, Math.PI / 2 + s * 0.75, 0).at(s * 0.21, 0.142, (3 - i) * apart - 0.02) })
  }, { name: 'belt', sculpt: { shape: 'box' }, shadow: false, data: { belt: { x: 0, z: -speed }, surface: 'metal' } }), arrows = e.part('arrows'); small(y, e, 34); y.g.sfx(MOTOR, { at: e, loop: true, range: 12 }); y.g.frame(() => { arrows.position.z = -(y.g.time * speed % apart) })
}
/** Up it goes with whoever stands on it, and down again when it has waited a while. */
function lift(y: Yard) {
  const high = 2.8, e = y.model([0, 0, 0], (m) => { m.paint(RED, 'paint'); m.box(2, 0.1, 1.7, 0.03).at(0, 0.07, 0); m.paint(GOLD, 'paint'); for (const s of [-1, 1]) m.box(2, 0.012, 0.12).at(0, 0.124, s * 0.72); m.paint(STEEL, 'metal'); m.box(1.2, 0.05, 1.1).at(0, 0.02, 0) }, { name: 'lift', body: 'kinematic', sculpt: { shape: 'box' }, data: { surface: 'metal' } }); let way = 0, rest = 0
  y.g.update((dt) => {
    const h = near(y, [0, 0, 0]), on = !!h && h.e.mover?.ground === e; if (!way && (e.pos.y < 0.01 ? on : true)) { rest += dt; if (rest > (e.pos.y < 0.01 ? 0.12 : 1.2)) { way = e.pos.y < 0.01 ? 1 : -1; rest = 0; y.g.sfx('click', { at: e, volume: 0.5 }) } } else if (!way) rest = 0
    e.pos.y = clamp(e.pos.y + way * high * dt, 0, high); if (e.pos.y === 0 || e.pos.y === high) way = 0
  })
}
/** A wind machine at the end of a lane. It never rests, and has its gusts. */
function blower(y: Yard) {
  const far = -6.1, wide = 0.95, e = y.model([far, 0, 0], (m) => {
    m.paint(WOOD, 'wood'); m.box(0.7, 0.14, 1.7, 0.03).at(-0.1, 0.07, 0); for (const s of [-1, 1]) m.box(0.12, 1.1, 0.12).turn(0, 0, -0.18).at(-0.22, 0.6, s * 0.6); m.paint(RED, 'paint'); m.ring(0.92, 0.09).turn(0, 0, LEFT).at(0, 1.2, 0); m.paint(STEEL, 'metal'); for (let i = 0; i < 4; i++) m.cylinder(0.014, 1.8, { sides: 6 }).turn(i * Math.PI / 4, 0, 0).at(0.12, 1.2, 0)
    m.part('blades', [0, 1.2, 0], () => { m.paint(CREAM, 'paint'); for (let i = 0; i < 5; i++) m.group(() => m.box(0.05, 0.66, 0.34, 0.02).turn(0, 0.5, 0).at(0, 0.48, 0)).turn(i / 5 * 2 * Math.PI, 0, 0).at(0, 1.2, 0); m.paint(RED, 'paint'); m.ball(0.16).at(0, 1.2, 0) })
  }, { name: 'wind machine', shadow: false, sculpt: { shape: 'box' } }), blades = e.part('blades'), r = new Rng('gusts') /* only to be seen */; let puff = 0; small(y, e, 40)
  /* Now and then a squall that carries off whoever only runs. */ const squall = () => smooth(0.84, 0.96, Math.sin(y.g.time * 1.37)), gust = () => 4.3 + 0.7 * smooth(0.3, 1, Math.sin(y.g.time * 1.9)) + 2.6 * squall(), blown = (o: Entity) => { const x = o.pos.x - e.pos.x, z = o.pos.z - e.pos.z; return x > 0.4 && x < 12 && Math.abs(z) < wide + 0.1 && o.pos.y < 2.2 ? clamp((12 - x) / 1.2) : 0 }
  y.g.update((dt) => {
    for (const o of y.g.entities) { const h = o as Character, k = h.mover ? blown(h) : 0; if (k) h.mover!.blown.x += gust() * k }
    const h = near(y, [0, 0, 0]); if ((puff -= dt) > 0 || !h || Math.abs(h.x) > 14 || Math.abs(h.z) > 12) return; puff = 0.08 - 0.05 * squall(); y.g.fx('gust', y.to(far + r.range(0.5, 9), r.range(0.3, 1.9), r.range(-wide, wide)), { dir: [1, 0, 0], sfx: false })
  })
  // It howls where she is in it, and swells with every gust.
  const gale = y.g.sfx('wind', { at: e, loop: true, range: 15 }); let heard = 0
  y.g.frame((dt) => {
    blades.rotation.x += dt * (8 + 3 * gust()); if ((heard -= dt) > 0) return; heard = 0.1
    const h = near(y, [0, 0, 0]), k = (gust() - 4.3) / 3.3; gale.set({ at: y.to(clamp(h?.x ?? far, far, 5), 1.3, 0), volume: 0.8 + 1.1 * k, pitch: 0.75 + 0.45 * k })
  })
}
/** A golden ring under water. Whoever swims through it rings it, and it comes back after a while. */
function ring(y: Yard, at: Place) {
  const e = y.model(at, (m) => { m.part('ring', [0, 0, 0], () => { m.paint('gold'); m.ring(0.55, 0.06).turn(LEFT); m.paint(GOLD, 'glow'); for (let i = 0; i < 8; i++) m.ball(0.035).at(Math.cos(i * 0.785) * 0.55, Math.sin(i * 0.785) * 0.55, 0.055) }) }, { name: 'ring', shadow: false, sculpt: { shape: 'none' } }), part = e.part('ring'); let rest = 0; small(y, e); small(y, e)
  y.g.update((dt) => { rest -= dt; const h = near(y, at); if (rest > 0 || !h || Math.hypot(h.x, h.y, h.z) > 0.9) return; rest = 6; y.g.sfx('bell_ding', { at: e }); y.g.fx('sparkle', y.to(...at)); y.g.emit('bell', at) })
  y.g.frame((dt) => { part.rotation.y += dt * 1.4; part.scale.setScalar(rest > 0 ? 0.001 : 1) })
}
