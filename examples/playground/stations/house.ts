// Stations: doors, pull, locked, burst, chairs, bed, drawers, counter, talk in the house; handles, chests, carry, crates, work beside it;
// and proof, where it all comes in one run. Whatever a hand is on does something, and is ready again by itself. A phone draws all of it:
// what stands still is built of the yard's own blocks, which cost nothing more, and only what moves is a thing of its own, seen from near.
import { clamp, THREE, type Door, type Entity, type Maker, type Prop, type PropOptions } from 'geco'
import type { Body } from '../keys'
import type { V3 } from '../mason'
import { station, type Station, type Yard } from '../yard'

const BACK = Math.PI, LEFT = Math.PI / 2, HIGH = 2.6
/** A wall along x or z between two places, with holes for doors: where along it, how wide, how high. */
function wall(y: Yard, [x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number], holes: readonly (readonly [at: number, wide: number, high?: number])[] = [], high = HIGH) {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), a = along ? Math.min(x0, x1) : Math.min(z0, z1), b = along ? Math.max(x0, x1) : Math.max(z0, z1)
  const put = (mat: 'plaster' | 'rubble' | 'stone', from: number, to: number, low: number, top: number, thick: number) => { if (to - from > 0.02) y.block(mat, along ? [(from + to) / 2, (low + top) / 2, z0] : [x0, (low + top) / 2, (from + to) / 2], along ? [to - from, top - low, thick] : [thick, top - low, to - from]) }
  let at = a; for (const [p, w, h = 2.2] of [...holes].sort((p, q) => p[0] - q[0])) { put('plaster', at, p - w / 2, 0, high, 0.26); put('rubble', at, p - w / 2, 0, 0.36, 0.34); put('plaster', p - w / 2, p + w / 2, h, high, 0.26); at = p + w / 2 } put('plaster', at, b, 0, high, 0.26); put('rubble', at, b, 0, 0.36, 0.34); put('stone', a - 0.1, b + 0.1, high, high + 0.1, 0.42)
}
/** Shuts by itself some seconds after somebody opened it the last time, when nobody is in it. */
const shuts = (y: Yard, d: Door, seconds: number) => { let n = 0; d.on('open', () => { const i = ++n; y.g.after(seconds, () => { if (i === n) d.close() }) }); return d }
/** Something with a part that a hand moves. what it does happens when the hand is there. */
const use = (y: Yard, e: Entity, label: string, how: 'button' | 'lever' | 'valve' | 'crank' | 'pump' | 'cord' | 'chest' | 'drawer', run: () => void) => { y.g.use(e, { label, how, run }); return e }
/** A thing that moves: its shape, in one paint, without a shadow, and not drawn for who is far off. */
const SMALL = { shadow: false, far: 11 } as const, thing = (y: Yard, at: V3, make: (m: Maker) => void, o: PropOptions = {}) => y.model(at, make, { ...SMALL, ...o })
/** A place to use in what is built of blocks: a name, and how big that is. */
const spot = (y: Yard, name: string, at: V3, size: V3) => y.g.add(new THREE.Object3D(), { pos: y.to(...at), name, data: { $size: size } })
const ding = (y: Yard, at: Entity, pitch = 1) => y.g.sfx('bell_ding', { at, pitch, volume: 0.6 })

export const house: Station[] = [
  station({ id: 'door', at: [41, -25], face: BACK, from: [0, 9.3], post: [-1, 8.3], sign: 'Four doors', moves: ['door'], say: 'Do not slow down. Then come back.', show: 'sprint 2.4, stop 0.5',
    build(y) {
      wall(y, [-2.2, -9], [-2.2, 9]); wall(y, [2.2, -9], [2.2, 9]); const doors = [[6, 'wood', 1.2], [2, 'manor', 2.2], [-2, 'wood', 1.2], [-6, 'manor', 2.2]] as const
      for (const [z, look, w] of doors) { wall(y, [-2.2, z], [2.2, z], [[0, w]]); y.g.door({ at: y.to(0, 0, z), look, size: [w, 2.2] }) }
      y.g.camera.hint({ at: y.to(0, 1, 0), size: [5, 4, 20], pitch: 0.42, distance: 5.4 }) // over the walls, so that one sees the next door
    } }),

  // The front of the house: three doors that wait, and behind them one room.
  station({ id: 'pull', at: [29, -20], face: BACK, from: [0, 3.4], post: [-1.25, 2.4], sign: 'Pull', moves: ['door'], say: 'This one opens towards you.', show: 'run 0.36, stop 0.05, use, wait 0.9, run 1.1, stop 0.4',
    build(y) {
      wall(y, [-1.7, 0], [9.6, 0], [[0, 1.2], [3.4, 1.2], [6.8, 1.2]]); wall(y, [-1.7, 0], [-1.7, -14.4]); wall(y, [-1.7, -14.4], [9.6, -14.4]); wall(y, [9.6, 0], [9.6, -14.4]); y.block('oak', [3.95, 0.015, -7.2], [11.1, 0.03, 14.2], { round: 0 })
      shuts(y, y.g.door({ at: y.to(0, 0, 0), look: 'wood', swing: 1, auto: false }), 4); y.g.camera.hint({ at: y.to(4, 1, -7), size: [11, 4, 14], pitch: 0.5, distance: 5.6 })
    } }),
  station({ id: 'locked', at: [32.4, -20], face: BACK, from: [0, 3.4], post: [1.25, 2.4], sign: 'Locked', moves: ['door', 'take'], say: 'It rattles. The key hangs beside it.', show: 'run 0.36, stop 0.05, use, wait 0.8, left+walk 0.5, stop 0.05, use, wait 0.7, right+walk 0.5, stop 0.05, use, wait 0.6, ahead+run 1.2, stop 0.4',
    build(y) {
      const d = y.g.door({ at: y.to(0, 0, 0), look: 'wood', lock: 'gold', auto: false }), key = thing(y, [-1.15, 1.3, 0.2], (m) => { m.paint('#ffc42e', 'paint'); m.ring(0.05, 0.014).turn(Math.PI / 2).at(0, 0.05, 0); m.cylinder(0.012, 0.16).at(0, -0.06, 0); m.box(0.05, 0.02, 0.012).at(0.02, -0.12, 0); m.box(0.035, 0.02, 0.012).at(0.016, -0.085, 0) }, { name: 'key', body: 'none' })
      y.g.use(key, { label: 'Take the key', when: () => d.locked, run: () => { key.pos.y -= 9; d.unlock(); y.g.after(9, () => { key.pos.y += 9; d.close(); d.lock() }) } }); shuts(y, d, 3)
    } }),
  station({ id: 'burst', at: [35.8, -20], face: BACK, from: [0, 5.4], post: [-1.3, 3.8], sign: 'Burst in', moves: ['burst'], say: 'No time for the latch: sprint.', show: 'sprint 1.5, stop 0.6', build(y) { shuts(y, y.g.door({ at: y.to(0, 0, 0), look: 'wood', swing: -1, auto: false }), 2.5) } }),

  station({ id: 'chair', at: [30, -25.4], face: BACK, from: [2.6, 3], post: [1.35, 2], sign: 'Sit down', moves: ['sit', 'seated', 'stand_up'], say: 'A chair, a bench, a stool: press [use]. The stick gets you up.', show: 'run 0.45, stop 0.05, use, wait 2.4, right+run 0.8, stop 0.3',
    build(y) {
      y.block('oak', [0, 0.77, 0], [1.3, 0.06, 0.9]).block('oak', [0, 0.46, -1.6], [1.9, 0.08, 0.46]); for (const u of [-1, 1]) { y.block('oak', [u * 0.8, 0.21, -1.6], [0.09, 0.42, 0.4]); for (const v of [-1, 1]) y.block('oak', [u * 0.56, 0.39, v * 0.36], [0.08, 0.72, 0.08]) }
      const sit = (e: Entity) => y.g.use(e, { label: 'Sit', run: () => {} }), chair = (x: number, z: number, rot: number) => sit(y.g.prop('chair', { pos: y.to(x, 0.03, z), rot, body: 'static', ...SMALL }))
      chair(1.5, 0, LEFT); chair(-0.2, 1.25, 0); sit(spot(y, 'bench', [0, 0, -1.6], [1.9, 0.5, 0.46]))
    } }),
  station({ id: 'bed', at: [30, -31.6], face: BACK, from: [2.4, 2.8], post: [1.15, 1.8], sign: 'A bed', moves: ['lie', 'lying'], show: 'run 0.5, stop 0.05, use, wait 3, right+run 0.9, stop 0.3', build(y) { y.g.use(y.g.prop('bed_1', { pos: y.to(0, 0.03, -0.6), body: 'static', ...SMALL }), { label: 'Lie down', run: () => {} }) } }),
  station({ id: 'drawers', at: [37.6, -30.4], face: LEFT, from: [-3, 0], post: [-1.75, 1.25], sign: 'Drawers', moves: ['drawer'], show: 'run 0.35, stop 0.05, use, wait 1, back+run 1, stop 0.3',
    build(y) {
      y.block('oak', [0.5, 0.54, 0], [0.5, 1.02, 1.3]).block('stone', [0.5, 1.07, 0], [0.56, 0.05, 1.38]); for (const up of [0.59, 0.31]) y.block('plaster', [0.235, up, 0], [0.04, 0.24, 1.16]).block('hands', [0.2, up, 0], [0.03, 0.03, 0.26], { round: 0.01, air: true })
      const e = thing(y, [0.5, 0.03, 0], (m) => m.part('drawer', [-0.25, 0.84, 0], () => { m.paint('#fff0d2', 'paint'); m.box(0.04, 0.24, 1.16).at(-0.265, 0.84, 0); m.box(0.4, 0.2, 1.1).at(-0.05, 0.84, 0); m.paint('#ffc020', 'paint'); m.cylinder(0.014, 0.26).turn(Math.PI / 2).at(-0.31, 0.84, 0) }), { name: 'drawers', body: 'none' })
      use(y, e, 'Open', 'drawer', () => y.g.sfx('door_open', { at: e, volume: 0.3, pitch: 1.5 }))
    } }),
  station({ id: 'counter', at: [37.4, -24.4], face: LEFT, from: [-3, 0], post: [-2.75, 1.5], sign: 'The counter', moves: ['lean', 'leaning'], show: 'run 0.35, stop 0.05, use, wait 1.8, back+run 1, stop 0.3',
    build(y) {
      y.block('oak', [0, 0.52, 0], [0.44, 0.98, 2.4]).block('stone', [0, 1.04, 0], [0.6, 0.06, 2.6]); for (const z of [-0.8, 0.7, 0.9]) y.block('chalk', [0.12, 1.13, z], [0.07, 0.12, 0.07], { round: 0.02, air: true })
      y.g.use(spot(y, 'counter', [0, 0, 0], [0.6, 1.07, 2.6]), { label: 'Lean', how: 'lean', run: () => {} })
    } }),
  station({ id: 'talk', at: [34.3, -33.4], face: BACK, from: [0, 3.4], post: [1.5, 1.4], sign: 'Say hello', moves: ['talk', 'wave', 'give'], show: 'run 0.42, stop 0.05, use, wait 1.4, use, wait 1.2, back+run 0.9, stop 0.3',
    build(y) {
      const { g } = y, who = g.character('ranger_m', { pos: y.to(0, 0.03, 0), skills: true }), lines = ['wave', 'nod', 'shrug', 'point'] as const; let n = 0
      g.use(who, { label: 'Talk', run: (by: any) => { who.look(by); g.after(0.35, () => { who.do(lines[n++ % lines.length], by) }) } })
    } }),

  // ---- beside the house: what hands do ----
  station({ id: 'handles', at: [20, -31.4], face: BACK, from: [4.4, 0.7], post: [5.65, -0.05], sign: 'Six handles', moves: ['pump', 'crank', 'lever', 'button', 'valve', 'cord'], say: 'Try them all. Hold [use] at the wheel, the crank and the pump.',
    show: 'run 0.15, stop 0.05, use, wait 1.7, left+run 0.38, stop 0.05, use, wait 1.85, left+run 0.38, stop 0.05, use, wait 1, left+run 0.29, stop 0.05, use, wait 0.7, left+run 0.29, stop 0.16, use, wait 1.7, left+run 0.16, stop 0.05, use, wait 0.9', build: handles }),
  station({ id: 'chest', at: [14.6, -30], face: BACK, from: [0.8, 4.1], post: [-0.6, 3.1], sign: 'Chests', moves: ['chest'], show: 'run 0.34, stop 0.05, use, wait 1.2, run 0.36, stop 0.05, use, wait 1.2, back+run 0.7, stop 0.3',
    build(y) {
      const lid = y.g.model((m) => m.part('lid', [-0.28, 0.45, 0], () => { m.paint('#a8733f', 'paint'); m.box(0.6, 0.2, 1).at(0, 0.55, 0); m.paint('#ffc020', 'paint'); for (const s of [-1, 1]) m.box(0.62, 0.22, 0.06).at(0, 0.55, s * 0.34) }))
      for (const z of [1.2, -1.4]) {
        y.block('oak', [-0.6, 0.22, z], [0.56, 0.44, 0.96]).block('hands', [-0.6, 0.42, z], [0.42, 0.06, 0.82], { air: true }); const e = lid.put({ pos: y.to(-0.6, 0, z), name: 'chest', ...SMALL })
        use(y, e, 'Open', 'chest', () => { y.g.fx('confetti', [e.pos.x, 0.7, e.pos.z], { amount: 0.5 }); ding(y, e, 1.4) })
      }
    } }),
  station({ id: 'carry', at: [17, -24.4], face: BACK, from: [2.4, 3.2], post: [4.2, 4.2], sign: 'Pick it up', moves: ['lift', 'toss', 'set_down'], say: 'One hand, two hands, over your head. Then knock down the tins.', show: 'run 0.26, stop 0.05, use, wait 1, run 0.2, use, stop 0.5, left+run 0.24, stop 0.05, use, wait 1.2, back+run 0.6, use, stop 0.6', build: tins }),
  station({ id: 'crates', at: [24.6, -25.4], face: BACK, from: [0, 3], post: [-1, 2], sign: 'Crates', moves: ['push', 'pull', 'drag'], say: 'Push the crate onto the red plate, and the gate stays open. Hold [use] to pull it back.', show: 'run 3.4, stop 0.4, use+back+run 1.7, stop 0.5', build: crates }),
  station({ id: 'gate', at: [22.7, -28.6], face: -LEFT, from: [3, 0], post: [2.6, -1.5], sign: 'Heave ho', moves: ['gate'], say: 'Lift it and run through: it comes down again.', show: 'run 0.26, stop 0.05, use, wait 1.1, run 0.9, stop 0.6' }),
  station({ id: 'work', at: [18.6, -29.8], face: BACK, from: [0, 2.2], post: [-1.25, 2.7], sign: 'Odd jobs', moves: ['chop', 'mine', 'hammer'], say: 'Hold [use] and go on.', show: 'run 0.2, stop 0.05, use 2.2, wait 0.7, left+run 0.42, stop 0.05, use, wait 1.1, right+run 0.78, stop 0.05, use, wait 1.2, back+run 0.4', build: jobs }),

  // ---- all of it in one run ----
  station({ id: 'proof', at: [-6.5, -26.5], face: BACK, from: [0.8, 7.2], post: [2.9, 5.5], sign: 'Do not stop', moves: ['jump', 'lever', 'door'], say: 'Over the raft, pull the lever in passing, and through the door before it shuts.', show: 'run 0.64, jump 0.25, until land, run 0.26, jump 0.25, until land, right+run 0.26, use, right+run 1.4, stop 0.5', ready: (g) => Math.abs(g.time % 7 - 1.75) < 0.7, // the raft is in the middle twice in seven seconds, and one of them suits
    build(y) {
      wall(y, [5.1, -7.6], [5.1, -4], [[-5.6, 1.2]]); const d = y.g.door({ at: y.to(5.1, 0, -5.6), rot: LEFT, look: 'wood', auto: false, seconds: 0.3 }); shuts(y, d, 2.2)
      const e = lever(y, [3.5, 0, -6.2]); use(y, e, 'Pull', 'lever', () => { d.open(); ding(y, e) })
    } }),
]

/** A lever on a post; it is pulled towards whoever stands at +z. */
const lever = (y: Yard, at: V3) => { y.block('stone', [at[0], at[1] + 0.31, at[2]], [0.3, 0.62, 0.26]); return thing(y, at, (m) => m.part('arm', [0, 0.58, 0], () => { m.paint('#d6dde4', 'paint'); m.cylinder(0.022, 0.56).turn(-0.3, 0, 0).at(0, 0.84, -0.08); m.paint('#ffc020', 'paint'); m.ball(0.055).at(0, 1.12, -0.17) }), { name: 'lever', body: 'none' }) }

/** Six things to take hold of, side by side, and each does something. */
function handles(y: Yard) {
  const { g } = y, z = -1.6, none = { body: 'none' } as const; y.block('stone', [0, 0.06, z - 0.1], [11.6, 0.12, 1.5], { round: 0.04 })
  // The pump blows up a balloon, which flies off.
  y.block('stone', [4.4, 0.6, z], [0.28, 0.96, 0.28]); const pump = thing(y, [4.4, 0.12, z], (m) => m.part('handle', [0, 0.95, 0], () => { m.paint('#d6dde4', 'paint'); m.box(0.035, 0.04, 0.62).at(0, 1, 0.28); m.paint('#ffc020', 'paint'); m.cylinder(0.026, 0.3).turn(0, 0, Math.PI / 2).at(0, 1, 0.58) }), { name: 'pump', ...none })
  const balloon = g.ball({ pos: y.to(3.8, 1.1, z), r: 0.3, mat: '#ff4f64', ...SMALL, ...none }); let air = 0.25, flies = 0; balloon.scale.setScalar(air)
  use(y, pump, 'Pump', 'pump', () => { if (flies) return; air = Math.min(1.5, air + 0.42); g.sfx('whoosh', { at: pump, volume: 0.4, pitch: 0.7 + air / 3 }); if (air >= 1.5) flies = 0.01 })
  balloon.update = (dt) => { const s = balloon.scale.x; if (Math.abs(air - s) > 0.001) balloon.scale.setScalar(s + (air - s) * Math.min(1, dt * 7)); if (!flies) return; flies += dt; balloon.pos.y += dt * (0.8 + flies); balloon.pos.x += Math.sin(flies * 2) * dt * 0.4; if (flies > 5) { flies = 0; air = 0.25; balloon.scale.setScalar(0.05); balloon.pos.set(...y.to(3.8, 1.1, z)) } }
  // The crank hoists a flag; at the top it is let go.
  y.block('stone', [2.2, 0.67, z], [0.24, 1.1, 0.22]).block('chalk', [1.9, 2.6, z - 0.2], [0.09, 5, 0.09], { round: 0.03 }); const crank = thing(y, [2.2, 0.12, z], (m) => m.part('crank', [0, 0.95, 0.13], () => { m.paint('#d6dde4', 'paint'); m.box(0.035, 0.24, 0.03).at(0, 1.05, 0.13); m.paint('#ffc020', 'paint'); m.cylinder(0.024, 0.14).turn(Math.PI / 2).at(0, 1.15, 0.21) }), { name: 'crank', ...none })
  const flag = thing(y, [1.86, 1.4, z - 0.2], (m) => { m.paint('#e23c28', 'paint'); m.box(0.9, 0.55, 0.03).at(-0.48, 0, 0) }, { name: 'flag', far: 40, ...none }); let hoist = 0
  use(y, crank, 'Turn', 'crank', () => { hoist = Math.min(1, hoist + 0.34); if (hoist >= 1) { ding(y, crank, 1.6); g.after(3, () => { hoist = 0 }) } }); flag.update = (dt) => { flag.pos.y += clamp(1.4 + hoist * 3.2 - flag.pos.y, -4 * dt, 1.3 * dt); flag.yaw = Math.sin(g.time * 2.1) * 0.12 }
  // The lever lets a ball fly.
  const arm = lever(y, [0.2, 0.12, z]); use(y, arm, 'Pull', 'lever', () => { const b = g.ball({ pos: y.to(-0.5, 0.9, z - 0.7), r: 0.15, mat: '#ffc020', body: 'dynamic', ...SMALL }); b.vel.set(0, 9.5, -1.2); g.after(7, () => { b.remove() }); g.sfx('cartoon_pop_1', { at: arm, volume: 0.7 }) })
  y.block('stone', [-1.7, 0.6, z], [0.32, 0.96, 0.26]); const button = thing(y, [-1.7, 0.12, z], (m) => m.part('button', [0, 0.95, 0], () => { m.paint('#e23c28', 'paint'); m.cylinder(0.1, 0.07).at(0, 0.985, 0) }), { name: 'button', ...none }); use(y, button, 'Press', 'button', () => { g.fx('confetti', y.to(-1.7, 1.7, z - 0.4), { amount: 0.45 }); g.sfx('cartoon_pop_1', { at: button, pitch: 1.3 }) })
  // The wheel opens the water.
  y.block('stone', [-3.4, 0.78, z - 0.1], [0.2, 1.3, 0.2]); const pipe = thing(y, [-3.4, 0.12, z], (m) => m.part('wheel', [0, 1, 0.16], () => { m.paint('#ffc020', 'paint'); m.ring(0.22, 0.02).turn(Math.PI / 2).at(0, 1, 0.16); for (let i = 0; i < 3; i++) m.cylinder(0.013, 0.42).turn(0, 0, i * Math.PI / 3).at(0, 1, 0.16); m.cylinder(0.03, 0.16).turn(Math.PI / 2).at(0, 1, 0.08) }), { name: 'valve', ...none }); let jet: { stop(): void } | undefined
  use(y, pipe, 'Turn', 'valve', () => { if (jet) return; jet = g.fx('fountain', y.to(-3.4, 1.5, z - 0.1), { loop: true, scale: 0.62, amount: 0.28 }); g.after(5, () => { jet?.stop(); jet = undefined }) })
  // And a bell rope.
  y.block('oak', [-5.4, 1.62, z - 0.2], [0.16, 3, 0.16]).block('oak', [-5.1, 3.07, z - 0.125], [0.7, 0.14, 0.22])
  y.block('chalk', [-4.95, 2.58, z - 0.05], [0.028, 0.84, 0.028], { round: 0.01, air: true })
  const rope = thing(y, [-5, 0.12, z], (m) => {
    // Leave enough rope inside the bell to pay out through a full pull.
    m.part('cord', [0.05, 2.36, -0.05], () => {
      m.paint('#ffeac4', 'paint'); m.cylinder(0.019, 1.56).at(0.05, 1.58, -0.05)
      m.paint('#cb4f35', 'paint'); m.cylinder(0.024, 0.09).at(0.05, 0.88, -0.05)
      m.paint('#ffc020', 'paint'); m.ball(0.06).at(0.05, 0.8, -0.05)
    })
  }, { name: 'rope', ...none })
  const bell = thing(y, [-4.95, 3, z - 0.05], (m) => {
    m.paint('#e8b23a', 'paint')
    m.lathe([[0.03, 0], [0.12, -0.05], [0.16, -0.24], [0.25, -0.34]]).at(0, 0, 0)
  }, { name: 'bell', ...none })
  // Another pull adds to the swing wherever it is in its arc. Whoever rings fast climbs a scale, and at the end of it sparks fly.
  const TUNE = [0, 2, 4, 7, 9, 12]
  let swing = 0, speed = 0, note = 0, rung = -9
  use(y, rope, 'Ring', 'cord', () => {
    speed = Math.min(6.4, speed + 5.8)
    note = g.time - rung < 1.1 ? Math.min(note + 1, TUNE.length - 1) : 0; rung = g.time
    g.sfx('bell_ding', { at: bell, volume: 0.8, pitch: 0.6 * 2 ** (TUNE[note] / 12) }); if (note === TUNE.length - 1) g.fx('confetti', bell.pos, { amount: 0.5 })
  })
  bell.update = (dt) => {
    if (!speed && !swing) return
    speed -= (67 * Math.sin(swing) + 4.4 * speed) * dt
    swing += speed * dt
    if (Math.abs(swing) + 0.12 * Math.abs(speed) < 0.002) swing = speed = 0
    bell.quat.set(Math.sin(swing / 2), 0, 0, Math.cos(swing / 2))
  }
}

/** Things of three sizes, and tins that stand up again. */
function tins(y: Yard) {
  const { g } = y, home = (e: Prop, seconds = 9) => { const at = e.pos.clone(); let t = 0; e.update = (dt) => { t = e.pos.distanceTo(at) > 0.4 ? t + dt : 0; if (t > seconds && e.body?.colliders[0]?.isEnabled()) { t = 0; e.vel.set(0, 0, 0); e.pos.copy(at); e.quat.identity(); e._snap() } }; return e }, loose = { body: 'dynamic', ...SMALL } as const
  const ball = home(g.ball({ pos: y.to(2.4, 0.15, 0.8), r: 0.15, mat: '#ffc020', mass: 3, ...loose })), box = home(g.box({ pos: y.to(0.7, 0.26, 0.8), size: 1, scale: 0.5, mat: 'planks_oak', mass: 12, ...loose })), big = home(g.box({ pos: y.to(-1.2, 0.45, 0.8), size: 1, scale: 0.88, mat: 'planks_oak', mass: 24, ...loose })); for (const e of [ball, box, big]) g.carry(e, { throw: 9 })
  y.block('oak', [2.4, 1.2, -2.4], [2, 0.1, 0.6]); for (const s of [-1, 1]) y.block('oak', [2.4 + s * 0.85, 0.58, -2.4], [0.12, 1.16, 0.5]) // as high as a ball flies from three steps away
  for (const [x, up] of [[-0.34, 0], [0, 0], [0.34, 0], [-0.17, 1], [0.17, 1], [0, 2]]) home(g.cylinder({ pos: y.to(2.4 + x, 1.402 + up * 0.302, -2.4), r: 0.13, h: 0.3, mat: '#e23c28', mass: 0.4, ...loose }), 4)
}

/** A crate, a sack, and a gate that a weight on the plate holds open. */
function crates(y: Yard) {
  const { g } = y, crate = g.box({ pos: y.to(0, 0.5, 0.6), size: 1, mat: 'planks_oak', body: 'dynamic', mass: 60, ...SMALL }); thing(y, [1.9, 0, -0.4], (m) => { m.paint('#c9a873', 'paint'); m.box(0.7, 0.4, 1, 0.16).at(0, 0.2, 0); m.box(0.24, 0.14, 0.2, 0.05).at(0, 0.24, 0.56) }, { body: 'dynamic', mass: 45, name: 'sack' })
  y.block('stone', [0, 0.02, -3.2], [1.5, 0.04, 1.5]).block('push', [0, 0.045, -3.2], [1.2, 0.05, 1.2]); const [px, , pz] = y.to(0, 0, -3.2), [gx] = y.to(-1.9, 0, 0)
  const gate = thing(y, [-1.9, 0, -3.2], (m) => { m.paint('#4a4d55', 'paint'); for (let i = -3; i <= 3; i++) m.cylinder(0.028, 1.94).at(0, 1.12, i * 0.24); for (const up of [0.16, 1.1, 2.05]) m.box(0.07, 0.08, 1.6).at(0, up, 0) }, { name: 'gate', body: 'kinematic' })
  for (const s of [-1, 1]) y.block('rubble', [-1.9, 2.05, -3.2 + s * 1.1], [0.4, 4.1, 0.5]); y.block('stone', [-1.9, 4.22, -3.2], [0.54, 0.26, 2.9])
  // Up it goes by hand, for as long as somebody is under it and a little longer, and for good while the crate is on its plate. Pushed away for good the crate comes back.
  const at = crate.pos.clone(); let on = false, far = 0, up = 0, falls = 0; g.use(gate, { label: 'Lift', how: 'gate', when: () => gate.pos.y < 0.3, run: () => { up = 1.6 } })
  const under = (e: Entity | undefined) => !!e && Math.abs(e.pos.x - gx) < 0.6 && Math.abs(e.pos.z - pz) < 1
  crate.update = (dt) => {
    const c = crate.pos, is = Math.abs(c.x - px) < 0.7 && Math.abs(c.z - pz) < 0.7; if (is !== on) { on = is; if (on) ding(y, gate) } far = c.distanceTo(at) > 6 ? far + dt : 0; if (far > 3) { far = 0; crate.vel.set(0, 0, 0); c.copy(at); crate.quat.identity(); crate._snap() }
    up -= dt; const was = gate.pos.y, open = on || up > 0 || was > 0.5 && (under(g.player.entity) || under(g.state.double)); falls = open ? 0 : falls + 14 * dt; gate.pos.y = open ? Math.min(1.95, was + 2.5 * dt) : Math.max(0, was - falls * dt); if (was > 0 && gate.pos.y === 0) g.sfx('impact_metal', { at: gate, volume: 0.6, pitch: 0.7 })
  }
}

/** What he works with: it is in his hand as long as he works, and a moment longer. */
const TOOLS: Record<string, string> = { chop: 'axe_small', mine: 'pickaxe_bronze', hammer: 'real_hammer_claw' }
/** A log, a rock and an anvil. */
function jobs(y: Yard) {
  const { g } = y, has = new WeakMap<Entity, { tool: string; t: number }>(); void g.prepare(() => { for (const k in TOOLS) g.prop(TOOLS[k], { pos: y.to(0, 0, 0), body: 'none' }) })
  g.update((dt) => { for (const who of [g.player.entity, g.state.double] as (Partial<Body> & Entity | undefined)[]) {
    if (!who?.hold) continue; const tool = TOOLS[who.skills?.by?.job ?? ''], x = has.get(who); if (tool) { if (x?.tool !== tool) who.hold('right', tool); has.set(who, { tool, t: 0.7 }) } else if (x && (x.t -= dt) < 0) { has.delete(who); who.hold('right') }
  } })
  const job = (name: string, at: V3, size: V3, label: string, how: 'chop' | 'mine' | 'hammer', sound: string, fx: string) => {
    const e = spot(y, name, at, size); g.use(e, { label, how, run: () => {} }); g.on('work', (_by: unknown, x: unknown, hit?: Entity['pos']) => { if (x !== e) return; g.sfx(sound, { at: e, volume: 0.6 }); g.fx(fx, hit ?? y.to(at[0], size[1], at[2]), { amount: 0.6, ...(fx === 'debris' && { scale: 0.35 }) }) })
  }, round = (mat: 'oak' | 'rubble', r: number, h: number, [x, up, z]: V3) => y.shape(mat, new THREE.CylinderGeometry(r, r * 1.08, h, 14).translate(x, up, z))
  round('oak', 0.3, 0.9, [0, 0.45, -0.3]); round('rubble', 0.62, 0.7, [2.2, 0.35, -0.6]); round('rubble', 0.36, 0.45, [2.7, 0.22, -0.3]); round('oak', 0.28, 0.5, [-2.2, 0.25, -0.4]); y.block('stone', [-2.2, 0.58, -0.4], [0.3, 0.16, 0.2]).block('stone', [-2.2, 0.73, -0.4], [0.7, 0.16, 0.24], { round: 0.03 })
  job('trunk', [0, 0, -0.3], [0.6, 0.9, 0.6], 'Chop', 'chop', 'wood_chop_1', 'debris'); job('rock', [2.2, 0, -0.6], [1.2, 0.7, 1.2], 'Mine', 'mine', 'impact_stone', 'sparks'); job('anvil', [-2.2, 0, -0.4], [0.7, 0.81, 0.5], 'Hammer', 'hammer', 'impact_metal', 'sparks')
}
