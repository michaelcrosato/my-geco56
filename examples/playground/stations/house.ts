// Stations: doors, pull, locked, burst, chairs, bed, drawers, counter, talk in the house; handles, chests, carry, crates, work beside it;
// and proof, where it all comes in one run. Whatever a hand is on does something, and is ready again by itself.
import { clamp, type Door, type Entity, type Prop } from 'geco'
import { station, type Station, type Yard } from '../yard'

const BACK = Math.PI, LEFT = Math.PI / 2, HIGH = 2.6
/** A wall along x or z between two places, with holes for doors: where along it, how wide, how high. */
function wall(y: Yard, [x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number], holes: readonly (readonly [at: number, wide: number, high?: number])[] = [], high = HIGH) {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), a = along ? Math.min(x0, x1) : Math.min(z0, z1), b = along ? Math.max(x0, x1) : Math.max(z0, z1)
  const put = (mat: 'plaster' | 'rubble' | 'stone', from: number, to: number, low: number, top: number, thick: number) => { if (to - from > 0.02) y.block(mat, along ? [(from + to) / 2, (low + top) / 2, z0] : [x0, (low + top) / 2, (from + to) / 2], along ? [to - from, top - low, thick] : [thick, top - low, to - from]) }
  let at = a; for (const [p, w, h = 2.2] of [...holes].sort((p, q) => p[0] - q[0])) { put('plaster', at, p - w / 2, 0, high, 0.26); put('rubble', at, p - w / 2, 0, 0.36, 0.34); put('plaster', p - w / 2, p + w / 2, h, high, 0.26); at = p + w / 2 } put('plaster', at, b, 0, high, 0.26); put('rubble', at, b, 0, 0.36, 0.34); put('stone', a - 0.1, b + 0.1, high, high + 0.1, 0.42)
}
/** Shuts by itself some seconds after somebody opened it, when nobody is in it. */
const shuts = (y: Yard, d: Door, seconds: number) => { d.on('open', () => y.g.after(seconds, () => d.close())); return d }
/** Something with a part that a hand moves. what it does happens when the hand is there. */
const use = (y: Yard, e: Entity, label: string, how: 'button' | 'lever' | 'valve' | 'crank' | 'pump' | 'cord' | 'chest' | 'drawer', run: () => void) => { y.g.use(e, { label, how, run }); return e }
const ding = (y: Yard, at: Entity, pitch = 1) => y.g.sfx('bell_ding', { at, pitch, volume: 0.6 })

export const house: Station[] = [
  station({ id: 'door', at: [41, -25], face: BACK, from: [0, 9.3], post: [-1, 8.3], sign: 'Four doors', moves: ['door'], say: 'Do not slow down. Then come back.', show: 'sprint 2.4, stop 0.5',
    build(y) {
      wall(y, [-2.2, -9], [-2.2, 9]); wall(y, [2.2, -9], [2.2, 9]); const doors = [[6, 'wood', 1.2], [2, 'manor', 2.2], [-2, 'glass', 1.8], [-6, 'office', 1.2]] as const
      for (const [z, look, w] of doors) { wall(y, [-2.2, z], [2.2, z], [[0, w]]); y.g.door({ at: y.to(0, 0, z), look, size: [w, 2.2] }) }
      y.g.camera.hint({ at: y.to(0, 1, 0), size: [5, 4, 20], pitch: 0.42, distance: 5.4 }) // over the walls, so that one sees the next door
    } }),

  // The front of the house: three doors that wait, and behind them one room.
  station({ id: 'pull', at: [29, -20], face: BACK, from: [0, 3.4], post: [-1.25, 2.4], sign: 'Pull', moves: ['door'], say: 'This one opens towards you.', show: 'run 0.36, stop 0.05, use, wait 0.9, run 1.1, stop 0.4',
    build(y) {
      wall(y, [-1.7, 0], [9.6, 0], [[0, 1.2], [3.4, 1.2], [6.8, 1.2]]); wall(y, [-1.7, 0], [-1.7, -14.4]); wall(y, [-1.7, -14.4], [9.6, -14.4]); wall(y, [9.6, 0], [9.6, -14.4]); y.block('oak', [3.95, 0.015, -7.2], [11.1, 0.03, 14.2], { round: 0 })
      shuts(y, y.g.door({ at: y.to(0, 0, 0), look: 'planks', swing: 1, auto: false }), 4); y.g.camera.hint({ at: y.to(4, 1, -7), size: [11, 4, 14], pitch: 0.5, distance: 5.6 })
    } }),
  station({ id: 'locked', at: [32.4, -20], face: BACK, from: [0, 3.4], post: [1.25, 2.4], sign: 'Locked', moves: ['door', 'take'], say: 'It rattles. The key hangs beside it.', show: 'run 0.36, stop 0.05, use, wait 0.8, left+walk 0.5, stop 0.05, use, wait 0.7, right+walk 0.5, stop 0.05, use, wait 0.6, ahead+run 1.2, stop 0.4',
    build(y) {
      const d = y.g.door({ at: y.to(0, 0, 0), look: 'rusty', lock: 'gold', auto: false }), key = y.model([-1.15, 1.3, 0.2], (m) => { m.paint('#ffc42e', 'gloss'); m.ring(0.05, 0.014).turn(Math.PI / 2).at(0, 0.05, 0); m.cylinder(0.012, 0.16).at(0, -0.06, 0); m.box(0.05, 0.02, 0.012).at(0.02, -0.12, 0); m.box(0.035, 0.02, 0.012).at(0.016, -0.085, 0) }, { name: 'key', body: 'none' })
      y.g.use(key, { label: 'Take the key', when: () => d.locked, run: () => { key.object.visible = false; d.unlock(); y.g.after(9, () => { key.object.visible = true; d.close(); d.lock() }) } }); shuts(y, d, 3)
    } }),
  station({ id: 'burst', at: [35.8, -20], face: BACK, from: [0, 5.4], post: [-1.3, 3.8], sign: 'Burst in', moves: ['burst'], say: 'No time for the latch: sprint.', show: 'sprint 1.5, stop 0.6', build(y) { shuts(y, y.g.door({ at: y.to(0, 0, 0), look: 'wood', color: '#c8503a', swing: -1, auto: false }), 2.5) } }),

  station({ id: 'chair', at: [30, -25.4], face: BACK, from: [2.6, 3], post: [1.35, 2], sign: 'Sit down', moves: ['sit', 'seated', 'stand_up'], say: 'A chair, a bench, a stool: press [use]. The stick gets you up.', show: 'run 0.45, stop 0.05, use, wait 2.4, right+run 0.8, stop 0.3',
    build(y) {
      y.g.prop('real_table_plain', { pos: y.to(0, 0.03, 0), body: 'static' })
      const sit = (name: string, x: number, z: number, rot: number) => y.g.use(y.g.prop(name, { pos: y.to(x, 0.03, z), rot, body: 'static' }), { label: 'Sit', run: () => {} })
      sit('chair', 1.5, 0, LEFT); sit('chair', -0.2, 1.25, 0); sit('bench', 0, -1.6, 0)
    } }),
  station({ id: 'bed', at: [30, -31.6], face: BACK, from: [2.4, 2.8], post: [1.15, 1.8], sign: 'A bed', moves: ['lie', 'lying'], show: 'run 0.5, stop 0.05, use, wait 3, right+run 0.9, stop 0.3', build(y) { y.g.use(y.g.prop('bed_1', { pos: y.to(0, 0.03, -0.6), body: 'static' }), { label: 'Lie down', run: () => {} }) } }),
  station({ id: 'drawers', at: [37.6, -30.4], face: LEFT, from: [-3, 0], post: [-1.75, 1.25], sign: 'Drawers', moves: ['drawer'], show: 'run 0.35, stop 0.05, use, wait 1, back+run 1, stop 0.3',
    build(y) {
      const e = y.model([0.5, 0.03, 0], (m) => {
        m.paint('#8a5a34', 'wood'); m.box(0.5, 1.02, 1.3).at(0, 0.51, 0); m.paint('#6d472f', 'wood'); m.box(0.56, 0.05, 1.38).at(0, 1.045, 0)
        ;[0.84, 0.56, 0.28].forEach((up, i) => m.part(i ? `tray_${i}` : 'drawer', [-0.25, up, 0], () => { m.paint('#b98250', 'wood'); m.box(0.04, 0.24, 1.16).at(-0.26, up, 0); m.paint('#e8c46a', 'metal'); m.cylinder(0.013, 0.24).turn(Math.PI / 2).at(-0.305, up, 0) }))
      }, { name: 'drawers' }); use(y, e, 'Open', 'drawer', () => y.g.sfx('door_open', { at: e, volume: 0.3, pitch: 1.5 }))
    } }),
  station({ id: 'counter', at: [37.4, -24.4], face: LEFT, from: [-3, 0], post: [-2.75, 1.5], sign: 'The counter', moves: ['lean', 'leaning'], show: 'run 0.35, stop 0.05, use, wait 1.8, back+run 1, stop 0.3',
    build(y) { const e = y.model([0, 0.03, 0], (m) => { m.paint('#9a6a40', 'wood'); m.box(0.44, 0.98, 2.4).at(0, 0.49, 0); m.paint('#5d3c26', 'wood'); m.box(0.6, 0.06, 2.6).at(0, 1.01, 0); m.paint('#e9f2ff', 'gloss'); for (const z of [-0.8, 0.7, 0.9]) m.cylinder(0.04, 0.13).at(0.12, 1.1, z) }, { name: 'counter' }); y.g.use(e, { label: 'Lean', how: 'lean', run: () => {} }) } }),
  station({ id: 'talk', at: [34.3, -33.4], face: BACK, from: [0, 3.4], post: [1.5, 1.4], sign: 'Say hello', moves: ['talk', 'wave', 'give'], show: 'run 0.42, stop 0.05, use, wait 1.4, use, wait 1.2, back+run 0.9, stop 0.3',
    build(y) {
      const { g } = y, who = g.character('ranger_m', { pos: y.to(0, 0.03, 0), skills: true }), lines = ['wave', 'nod', 'shrug', 'point'] as const; let n = 0
      g.use(who, { label: 'Talk', run: (by: any) => { who.look(by); g.after(0.35, () => { who.do(lines[n++ % lines.length], by) }) } })
    } }),

  // ---- beside the house: what hands do ----
  station({ id: 'handles', at: [20, -31.4], face: BACK, from: [4.4, 0.7], post: [5.65, -0.05], sign: 'Six handles', moves: ['pump', 'crank', 'lever', 'button', 'valve', 'cord'], say: 'Try them all. Hold [use] at the wheel, the crank and the pump.',
    show: 'run 0.15, stop 0.05, use, wait 1.3, left+run 0.38, stop 0.05, use, wait 1.5, left+run 0.38, stop 0.05, use, wait 0.8, left+run 0.29, stop 0.05, use, wait 0.6, left+run 0.33, stop 0.05, use, wait 1.4, left+run 0.16, stop 0.05, use, wait 0.8', build: handles }),
  station({ id: 'chest', at: [14.6, -30], face: BACK, from: [0.8, 4.1], post: [-0.6, 3.1], sign: 'Chests', moves: ['chest'], show: 'run 0.34, stop 0.05, use, wait 1.2, run 0.36, stop 0.05, use, wait 1.2, back+run 0.7, stop 0.3',
    build(y) {
      for (const [z, tint] of [[1.2, '#8a5f38'], [-1.4, '#3f6f8f']] as const) {
        const e = y.model([-0.6, 0, z], (m) => { m.paint(tint, 'wood'); m.box(0.56, 0.44, 0.96).at(0, 0.22, 0); m.paint('#ffc42e', 'gloss'); m.box(0.4, 0.06, 0.8).at(0, 0.42, 0); m.part('lid', [-0.28, 0.45, 0], () => { m.paint(tint, 'wood'); m.box(0.6, 0.2, 1).at(0, 0.55, 0); m.paint('#d8b04a', 'metal'); for (const s of [-1, 1]) m.box(0.62, 0.22, 0.06).at(0, 0.55, s * 0.34) }) }, { name: 'chest', rot: 0 })
        use(y, e, 'Open', 'chest', () => { y.g.fx('confetti', [e.pos.x, 0.7, e.pos.z], { amount: 0.5 }); ding(y, e, 1.4) })
      }
    } }),
  station({ id: 'carry', at: [17, -24.4], face: BACK, from: [2.4, 3.2], post: [4.2, 4.2], sign: 'Pick it up', moves: ['lift', 'toss', 'set_down'], say: 'One hand, two hands, over your head. Then knock down the tins.', show: 'run 0.26, stop 0.05, use, wait 1, run 0.2, use, stop 0.5, left+run 0.24, stop 0.05, use, wait 1.2, back+run 0.6, use, stop 0.6', build: tins }),
  station({ id: 'crates', at: [24.6, -25.4], face: BACK, from: [0, 3], post: [-1, 2], sign: 'Crates', moves: ['push', 'pull', 'drag'], say: 'Push the crate onto the red plate, and the gate stays open. Hold [use] to pull it back.', show: 'run 3.4, stop 0.4, use+back+run 1.7, stop 0.5', build: crates }),
  station({ id: 'work', at: [18.6, -29.8], face: BACK, from: [0, 2.2], post: [-1.25, 2.7], sign: 'Odd jobs', moves: ['chop', 'mine', 'dig', 'hammer', 'sweep'], say: 'Hold [use] and go on.', show: 'run 0.2, stop 0.05, use 2.2, wait 0.7, left+run 0.42, stop 0.05, use, wait 1.1, right+run 0.78, stop 0.05, use, wait 1.2, back+run 0.4', build: jobs }),

  // ---- all of it in one run ----
  station({ id: 'proof', at: [-6.5, -26.5], face: BACK, from: [0.8, 7.2], post: [2.9, 5.5], sign: 'Do not stop', moves: ['jump', 'lever', 'door'], say: 'Over the raft, pull the lever in passing, and through the door before it shuts.', show: 'run 0.64, jump 0.25, until land, run 0.26, jump 0.25, until land, right+run 0.2, use, right+run 1.4, stop 0.5',
    build(y) {
      wall(y, [5.1, -7.6], [5.1, -4], [[-5.6, 1.2]]); const d = y.g.door({ at: y.to(5.1, 0, -5.6), rot: LEFT, look: 'steel', auto: false, seconds: 0.3 }); shuts(y, d, 2.2)
      const e = lever(y, [2.9, 0, -6.9]); use(y, e, 'Pull', 'lever', () => { d.open(); ding(y, e) })
    } }),
]

/** A lever on a post; it is pulled towards whoever stands at +z. */
const lever = (y: Yard, at: [number, number, number]) => y.model(at, (m) => { m.paint('#6b6f78', 'metal'); m.box(0.3, 0.62, 0.26).at(0, 0.31, 0); m.part('arm', [0, 0.58, 0], () => { m.paint('#d6dde4', 'metal'); m.cylinder(0.022, 0.56).turn(-0.3, 0, 0).at(0, 0.84, -0.08); m.paint('#ffc020', 'gloss'); m.ball(0.055).at(0, 1.12, -0.17) }) }, { name: 'lever', rot: 0 })

/** Six things to take hold of, side by side, and each does something. */
function handles(y: Yard) {
  const { g } = y, z = -1.6; y.block('stone', [0, 0.06, z - 0.1], [11.6, 0.12, 1.5], { round: 0.04 })
  // The pump blows up a balloon, which flies off.
  const pump = y.model([4.4, 0.12, z], (m) => { m.paint('#2f86dd', 'paint'); m.cylinder(0.15, 0.95).at(0, 0.48, 0); m.paint('#d6dde4', 'metal'); m.cylinder(0.03, 0.5).turn(0, 0, Math.PI / 2).at(-0.35, 0.7, 0); m.part('handle', [0, 0.95, 0], () => { m.paint('#d6dde4', 'metal'); m.box(0.035, 0.04, 0.62).at(0, 1, 0.28); m.paint('#ffc020', 'gloss'); m.cylinder(0.026, 0.3).turn(0, 0, Math.PI / 2).at(0, 1, 0.58) }) }, { name: 'pump' })
  const balloon = g.ball({ pos: y.to(3.8, 1.1, z), r: 0.3, mat: '#ff4f64', body: 'none' }); let air = 0.25, flies = 0; balloon.scale.setScalar(air)
  use(y, pump, 'Pump', 'pump', () => { if (flies) return; air = Math.min(1.5, air + 0.42); g.sfx('whoosh', { at: pump, volume: 0.4, pitch: 0.7 + air / 3 }); if (air >= 1.5) flies = 0.01 })
  balloon.update = (dt) => { const s = balloon.scale.x; balloon.scale.setScalar(s + (air - s) * Math.min(1, dt * 7)); if (!flies) return; flies += dt; balloon.pos.y += dt * (0.8 + flies); balloon.pos.x += Math.sin(flies * 2) * dt * 0.4; if (flies > 5) { flies = 0; air = 0.25; balloon.scale.setScalar(0.05); balloon.pos.set(...y.to(3.8, 1.1, z)) } }
  // The crank hoists a flag; at the top it is let go.
  const post = y.model([2.2, 0.12, z], (m) => { m.paint('#6b6f78', 'metal'); m.box(0.24, 1.1, 0.22).at(0, 0.55, 0); m.paint('#f3efe4', 'paint'); m.cylinder(0.05, 5).at(-0.3, 2.5, -0.2); m.part('crank', [0, 0.95, 0.13], () => { m.paint('#d6dde4', 'metal'); m.box(0.035, 0.24, 0.03).at(0, 1.05, 0.13); m.paint('#ffc020', 'gloss'); m.cylinder(0.024, 0.14).turn(Math.PI / 2).at(0, 1.15, 0.21) }) }, { name: 'crank' }), flag = y.model([1.88, 1.4, z - 0.2], (m) => { m.paint('#e23c28', 'cloth'); m.box(0.9, 0.55, 0.03).at(-0.48, 0, 0) }, { name: 'flag', body: 'none' }); let hoist = 0
  use(y, post, 'Turn', 'crank', () => { hoist = Math.min(1, hoist + 0.34); if (hoist >= 1) { ding(y, post, 1.6); g.after(3, () => { hoist = 0 }) } }); flag.update = (dt) => { const to = y.to(0, 1.4 + hoist * 3.2, 0)[1]; flag.pos.y += clamp(to - flag.pos.y, -4 * dt, 1.3 * dt); flag.yaw = Math.sin(g.time * 2.1) * 0.12 }
  // The lever lets a ball fly.
  const arm = lever(y, [0.2, 0.12, z]); use(y, arm, 'Pull', 'lever', () => { const b = g.ball({ pos: y.to(-0.5, 0.9, z - 0.7), r: 0.16, mat: ['#ffc020', '#2f86dd', '#e23c28'][g.clock.tick % 3], body: 'dynamic' }); b.vel.set(0, 9.5, -1.2); g.after(7, () => { b.remove() }); g.sfx('cartoon_pop_1', { at: arm, volume: 0.7 }) })
  const button = y.model([-1.7, 0.12, z], (m) => { m.paint('#6b6f78', 'metal'); m.box(0.32, 0.95, 0.26).at(0, 0.475, 0); m.part('button', [0, 0.95, 0], () => { m.paint('#e23c28', 'gloss'); m.cylinder(0.1, 0.07).at(0, 0.985, 0) }) }, { name: 'button' }); use(y, button, 'Press', 'button', () => { g.fx('confetti', y.to(-1.7, 1.7, z - 0.4), { amount: 1 }); g.sfx('cartoon_pop_1', { at: button, pitch: 1.3 }) })
  // The wheel opens the water.
  const pipe = y.model([-3.4, 0.12, z], (m) => { m.paint('#3f7f6a', 'paint'); m.cylinder(0.09, 1.25).at(0, 0.62, -0.1); m.cylinder(0.05, 0.2).turn(Math.PI / 2).at(0, 1, 0.05); m.cylinder(0.07, 0.4).turn(0.3).at(0, 1.4, -0.16); m.part('wheel', [0, 1, 0.16], () => { m.paint('#ffc020', 'paint'); m.ring(0.22, 0.02).turn(Math.PI / 2).at(0, 1, 0.16); for (let i = 0; i < 3; i++) m.cylinder(0.013, 0.42).turn(0, 0, i * Math.PI / 3).at(0, 1, 0.16) }) }, { name: 'valve' }); let jet: { stop(): void } | undefined
  use(y, pipe, 'Turn', 'valve', () => { if (jet) return; jet = g.fx('fountain', y.to(-3.4, 1.7, z - 0.3), { loop: true }); g.after(5, () => { jet?.stop(); jet = undefined }) })
  // And a bell rope.
  const bell = y.model([-5, 0.12, z], (m) => { m.paint('#8a5f38', 'wood'); m.box(0.16, 3, 0.16).at(-0.4, 1.5, -0.2); m.box(0.7, 0.14, 0.14).at(-0.1, 2.95, -0.2); m.part('bell', [0, 2.88, -0.2], () => { m.paint('#e8b23a', 'gloss'); m.lathe([[0.03, 0], [0.12, -0.05], [0.16, -0.24], [0.25, -0.34]]).at(0, 2.88, -0.2) }); m.paint('#f3e3b8', 'cloth'); m.cylinder(0.018, 1.4).at(0.05, 1.75, -0.05); m.paint('#ffc020', 'gloss'); m.ball(0.05).at(0.05, 1.05, -0.05) }, { name: 'rope' })
  let rings = 0; y.g.use(bell, { label: 'Ring', how: 'cord', grip: [0.05, 1.35, -0.05], run: () => { rings = 1.6; g.sfx('bell_ding', { at: bell, volume: 0.8, pitch: 0.6 }) } }); bell.update = (dt) => { if (rings > 0) { rings -= dt; const b = bell.object.getObjectByName('bell'); if (b) b.rotation.x = Math.sin(rings * 11) * 0.5 * Math.max(0, rings) } }
}

/** Things of three sizes, and tins that stand up again. */
function tins(y: Yard) {
  const { g } = y, home = (e: Prop, seconds = 9) => { const at = e.pos.clone(); let t = 0; e.update = (dt) => { t = e.pos.distanceTo(at) > 0.4 && e.data.$by !== undefined ? t + dt : 0; if (t > seconds && e.body?.colliders[0]?.isEnabled()) { t = 0; e.vel.set(0, 0, 0); e.pos.copy(at); e.quat.identity(); e._snap() } }; return e }
  const ball = home(g.ball({ pos: y.to(2.4, 0.15, 0.8), r: 0.15, mat: '#ffc020', body: 'dynamic', mass: 3 })), box = home(g.box({ pos: y.to(0.7, 0.26, 0.8), size: 0.5, mat: 'planks_oak', body: 'dynamic', mass: 12 })), big = home(g.box({ pos: y.to(-1.2, 0.45, 0.8), size: [0.9, 0.9, 0.7], mat: 'planks_nailed', body: 'dynamic', mass: 24 })); for (const e of [ball, box, big]) g.carry(e, { throw: 9 })
  y.block('oak', [2.4, 0.92, -2.4], [2, 0.1, 0.6]); for (const s of [-1, 1]) y.block('oak', [2.4 + s * 0.85, 0.44, -2.4], [0.12, 0.88, 0.5])
  for (const [x, up, i] of [[-0.34, 0], [0, 0], [0.34, 0], [-0.17, 1], [0.17, 1], [0, 2]].map((p, i) => [...p, i])) home(g.cylinder({ pos: y.to(2.4 + x, 1.12 + up * 0.302, -2.4), size: [0.26, 0.3, 0.26], mat: i % 2 ? '#2f86dd' : '#e23c28', body: 'dynamic', mass: 0.4 }), 4)
}

/** A crate, a sack, and a gate that a weight on the plate holds open. */
function crates(y: Yard) {
  const { g } = y, crate = g.box({ pos: y.to(0, 0.5, 0.6), size: 1, mat: 'planks_oak', body: 'dynamic', mass: 60 }), sack = g.model((m) => { m.paint('#c9a873', 'cloth'); m.box(0.7, 0.4, 1, 0.16).at(0, 0.2, 0); m.box(0.24, 0.14, 0.2, 0.05).at(0, 0.24, 0.56) }).put({ pos: y.to(1.9, 0, -0.4), body: 'dynamic', mass: 45, name: 'sack' }); void sack
  const plate = y.model([0, 0, -3.2], (m) => { m.paint('#6b6f78', 'metal'); m.box(1.5, 0.05, 1.5).at(0, 0.025, 0); m.paint('#e23c28', 'gloss'); m.box(1.2, 0.05, 1.2).at(0, 0.055, 0) }, { name: 'plate', body: 'none' }), gate = y.model([-1.9, 0, -3.2], (m) => { m.paint('#4a4d55', 'metal'); for (let i = -3; i <= 3; i++) m.cylinder(0.028, 2).at(0, 1, i * 0.24); for (const up of [0.4, 1.7]) m.box(0.07, 0.08, 1.6).at(0, up, 0) }, { name: 'gate', body: 'kinematic' }); for (const s of [-1, 1]) y.block('rubble', [-1.9, 1.1, -3.2 + s * 1.1], [0.4, 2.2, 0.5])
  let was = false; plate.update = () => { const c = crate.pos, on = Math.abs(c.x - plate.pos.x) < 0.7 && Math.abs(c.z - plate.pos.z) < 0.7; if (on !== was) { was = on; g.sfx('impact_metal', { at: gate, volume: 0.5, pitch: 0.7 }); if (on) ding(y, plate) } }
  gate.update = (dt) => { gate.pos.y += clamp((was ? -1.9 : 0) - gate.pos.y, -3 * dt, 2 * dt) }
  // Pushed out of the way for good, it comes back.
  const at = crate.pos.clone(); let far = 0; crate.update = (dt) => { far = crate.pos.distanceTo(at) > 6 ? far + dt : 0; if (far > 3) { far = 0; crate.vel.set(0, 0, 0); crate.pos.copy(at); crate.quat.identity(); crate._snap() } }
}

/** A log, a rock, an anvil, earth and leaves. */
function jobs(y: Yard) {
  const { g } = y, job = (e: Entity, label: string, how: 'chop' | 'mine' | 'hammer' | 'dig' | 'sweep', sound: string, fx: string, up: number) => { g.use(e, { label, how, run: () => {} }); const hit = (x: unknown) => { if (x !== e) return; g.sfx(sound, { at: e, volume: 0.6 }); g.fx(fx, [e.pos.x, e.pos.y + up, e.pos.z], { amount: 0.6 }) }; g.on('work', (by: unknown, x: unknown) => hit(x ?? by)) }
  job(y.model([0, 0, -0.3], (m) => { m.paint('#8a5f38', 'wood'); m.cylinder(0.3, 0.9).at(0, 0.45, 0); m.paint('#e2c08a', 'wood'); m.cylinder(0.27, 0.02).at(0, 0.91, 0) }, { name: 'trunk' }), 'Chop', 'chop', 'wood_chop_1', 'debris', 0.8)
  job(y.model([2.2, 0, -0.6], (m) => { m.paint('#8f8b80', 'stone'); m.ball(0.62).at(0, 0.35, 0); m.ball(0.4).at(0.45, 0.2, 0.2) }, { name: 'rock' }), 'Mine', 'mine', 'impact_stone', 'sparks', 0.7)
  job(y.model([-2.2, 0, -0.4], (m) => { m.paint('#8a5f38', 'wood'); m.cylinder(0.28, 0.5).at(0, 0.25, 0); m.paint('#5a6068', 'metal'); m.box(0.66, 0.16, 0.24).at(0, 0.72, 0); m.box(0.3, 0.16, 0.2).at(0, 0.58, 0) }, { name: 'anvil' }), 'Hammer', 'hammer', 'impact_metal', 'sparks', 0.85)
}
