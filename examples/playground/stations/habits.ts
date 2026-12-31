// Stations: a beam with a plank at its end, and a quiet place to be left alone. The hand along the wall has its own in lawn.ts.
import { THREE, wrapAngle, type Character, type Player } from 'geco'
import { lives } from '../houses'
import { SIZE } from '../sizes'
import { somebody, station, type Station, type Yard } from '../yard'
import { small } from './world'

const RIGHT = -Math.PI / 2

export const habits: Station[] = [
  station({ id: 'beam', at: [29.5, -3.6], from: [0, -6.3], say: 'Walk along the beam. Its second half rolls about.', moves: ['beam', 'teeter'], show: 'walk 6.08, stop 2.2, run 0.5, until land, stop 0.4',
    build(y) {
      // Up by two steps, along a beam to a post, on over one that rolls from side to side, and out onto a plank over nothing.
      const top = 3 * SIZE.step, w = SIZE.beam, trim = (z: number, long: number, wide: number) => y.block('run', [0, top - 0.02, z], [wide, 0.04, long], { round: 0.012 })
      for (const [i, z] of [[1, -4.95], [2, -4.4]] as const) y.block('stone', [0, i * SIZE.step / 2, z], [1.3, i * SIZE.step, 0.56]); for (const [z, long] of [[-3.8, 0.66], [4.2, 1]]) y.block('stone', [0, (top - 0.04) / 2, z], [1.3, top - 0.04, long]), trim(z, long, 1.3)
      y.block('oak', [0, top - 0.17, -1.45], [w - 0.04, 0.26, 4.06]); trim(-1.45, 4.06, w); y.block('rubble', [0, (top - 0.1) / 2, 0.75], [0.5, top - 0.1, 0.5]); trim(0.75, 0.5, 0.56); y.block('oak', [0, top - 0.09, 5.2], [0.5, 0.1, 1.4]); trim(5.3, 1.2, 0.5)
      for (const z of [1.3, 3.4]) y.block('oak', [0, 0.05, z], [1.3, 0.1, 0.16])
      const long = 2.66, e = y.model([0, 0.1, 2.35], (m) => {
        m.paint('#8a5f38', 'wood'); m.box(w - 0.04, 0.26, long, 0.03).at(0, top - 0.27, 0); for (const z of [-1.05, 1.05]) m.box(0.16, top - 0.56, 0.16).at(0, (top - 0.24) / 2, z); m.paint('#2f86dd', 'paint'); m.box(w, 0.04, long, 0.012).at(0, top - 0.12, 0)
        m.paint('#ffb400', 'paint'); for (const z of [-1.05, 1.05]) m.cylinder(0.09, 0.24, { sides: 18 }).turn(Math.PI / 2).at(0, 0.09, z)
      }, { name: 'beam', body: 'kinematic', sculpt: { shape: 'box' }, data: { surface: 'wood' } })
      const x0 = e.pos.x; e.update = () => { if (somebody(y.g, e.pos)) e.pos.x = x0 + 0.13 * Math.sin(y.g.time * 1.9) }
    } }),

  station({ id: 'rest', at: [-38.2, -9.6], face: RIGHT, from: [3.6, 0.2], sign: 'A quiet place', post: [1.9, -1.9], say: ['Put the stick down, and wait.', 'Or [crouch], and see who comes to you.'], moves: ['idle', 'look', 'breath'], show: 'walk 2.6, stop 0.4, use, stop 9, ahead+run 0.3, stop 0.5',
    build(y) {
      // Paving with a low wall round half of it, a mask on a post, and a cat that comes and goes.
      y.shape('stone', new THREE.CylinderGeometry(1.9, 1.94, 0.09, 40).translate(-1.6, 0.015, 0)); for (let i = 0; i < 7; i++) { const a = Math.PI * (0.62 + i * 0.127), r = 2.45; y.block('rubble', [-1.6 + Math.sin(a - Math.PI / 2) * -r, 0.2, Math.cos(a - Math.PI / 2) * r * 0.78], [1.02, 0.4, 0.4], { turn: Math.PI / 2 - a }) }
      y.hint({ at: [-1.3, 1, -0.7], r: 1.5, distance: 3.3, pitch: 0.14 }) // near enough to see a face
      mask(y); lives(y, [0, 0, 0], () => cat(y, [-2.9, 0, 0.9]), 26)
    } }),
]

/** Which face he makes, and how the mask shows it: how far its mouth is bent, up or down, and its brows. */
const MOODS = [['calm', 0.35, 0], ['joy', 1, 0.12], ['sad', -0.75, 0.42], ['stern', -0.12, -0.42]] as const
/** A mask on a post. Whoever uses it is in the next mood until he is far away: how he stands and goes, and what he does when he is left alone. */
function mask(y: Yard) {
  const face = y.model([-1.6, 0, -1.65], (m) => {
    m.paint('#8a5f38', 'wood'); m.cylinder(0.05, 1.3).at(0, 0.65, 0); m.paint('#fff0d2', 'paint'); m.ball(0.27, 22).scale(1, 1.12, 0.42).at(0, 1.42, 0); m.paint('#2b2422', 'paint')
    // It looks to both sides: at him, and at whoever sees him from the front.
    for (const z of [1, -1]) {
      for (const s of [-1, 1]) m.ball(0.035).scale(1, 1.3, 0.5).at(s * 0.095, 1.47, z * 0.105)
      m.part('mouth' + z, [0, 1.33, z * 0.1], () => { m.ring(0.095, 0.016, Math.PI).turn(Math.PI / 2).at(0, 1.35, z * 0.1) }); for (const s of [-1, 1]) m.part(`brow${s}${z}`, [s * 0.095, 1.565, z * 0.095], () => { m.box(0.1, 0.022, 0.02, 0.008).at(s * 0.095, 1.565, z * 0.095) })
    }
  }, { name: 'mask', shadow: false, sculpt: { shape: 'cylinder' } }), sides = [1, -1].map((z) => ({ mouth: face.part('mouth' + z), brows: [1, -1].map((s) => face.part(`brow${s}${z}`)) })); let mood = 0, bent = MOODS[0][1] as number, frown = 0, who: Character | undefined; const round = turner(y); small(y, face)
  y.g.use(face, { label: 'Another mood', r: 2.7, run: (e) => { if (who && who !== e && who.alive) who.feel('calm', 0); who = e as Character; mood = (mood + 1) % MOODS.length; who.feel(MOODS[mood][0], 0); round(who, Math.PI - 0.9) } })
  y.g.update(() => { if (!mood || who?.alive && who.dist(face) < 24) return; mood = 0; if (who?.alive) who.feel('calm', 0) })
  y.g.frame((dt) => { const k = 1 - Math.exp(-9 * dt), [, m, b] = MOODS[mood]; bent += (m - bent) * k; frown += (b - frown) * k; for (const { mouth, brows } of sides) { mouth.rotation.z = bent < 0 ? Math.PI : 0; mouth.scale.y = Math.max(0.08, Math.abs(bent)); brows[0].rotation.z = -frown; brows[1].rotation.z = frown } })
}
/** Has the view come round somebody by and by, so many radians from behind his back, to the side that is nearer, or where nothing stands in the way; unless he walks off, or whoever plays turns it. */
function turner(y: Yard) {
  let left = 0, to = 0, yaw = NaN, of: Player | undefined; y.g.frame((dt) => {
    if (left <= 0 || !of) return; const rig = of.camera, { x, y: ahead } = of.input.move; if (x * x + ahead * ahead > 0.02 || Math.abs(wrapAngle(rig.yaw - yaw)) > 0.02) { left = 0; return }
    left -= dt; yaw = rig.yaw = wrapAngle(rig.yaw + wrapAngle(to - rig.yaw) * (1 - Math.exp(-4 * dt)))
  })
  return (who: Character, by: number) => {
    of = y.g.players.find((p) => p.entity === who); if (!of) return; const { pos: p } = who, open = (a: number) => !y.g.physics.ray([p.x, p.y + 1.2, p.z], [-Math.sin(a), 0.25, -Math.cos(a)], { max: 4, ignore: who }); yaw = of.camera.yaw
    if (wrapAngle(yaw - who.yaw) < 0) by = -by; to = who.yaw + (!open(who.yaw + by) && open(who.yaw - by) ? -by : by); left = 2.4
  }
}
/** It goes about its own business, and comes to whoever gets down to it, to be stroked and to purr. */
function cat(y: Yard, at: [number, number, number]) {
  const { g } = y, e = g.creature('cat', { pos: y.to(...at), rot: 1.2, name: 'cat', speed: 2.6, walk: 0.7 }), who = () => { let best: Character | undefined; for (const { entity } of g.players) { const h = entity as Character | undefined; if (h?.alive && h.crouching && h.grounded && h.vel.lengthSq() < 0.5 && h.dist(e) < (best?.dist(e) ?? 9)) best = h } return best }, round = turner(y); let purr: { stop(fade?: number): void } | undefined, back: (() => void) | undefined
  g.brain(e, { states: {
    strolls: (b) => { e.wander(4); if (b.t > 1 && who()) return 'comes' },
    comes: (b) => { const h = who(); if (!h) return 'strolls'; e.chase(h, { near: 0.62 }); if (h.dist(e) < 0.95) return 'purrs' },
    purrs: { enter: () => { purr = g.sfx({ wave: 'saw', freq: 27, seconds: 1.48, loop: true, filter: 'low', cutoff: 700, gust: [1.35, 0.6], volume: 0.13 }, { at: e, loop: true, fade: 0.4 }); g.fx('hearts', e, { scale: 0.6 }); const h = who(); if (h) { round(h, 1.9); void h.do('pet', e) } back = g.camera.hint({ at: e, r: 9, distance: 2.7, pitch: 0.24 }) /* as long as it purrs */ }, exit: () => { purr?.stop(0.5); back?.() }, tick: (b) => { const h = g.player.entity as Character | undefined; if (!h?.alive || !h.crouching || h.dist(e) > 1.4) return 'strolls'; e.face(h); if (b.every('hand', 3.6)) void h.do('pet', e); if (b.every('heart', 2.6)) g.fx('hearts', e, { scale: 0.4 }) } },
  } }); return e
}
