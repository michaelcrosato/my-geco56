// Stations: a beam with a plank at its end, and a quiet place to be left alone. The hand along the wall has its own in lawn.ts.
import { THREE, wrapAngle, type Character } from 'geco'
import { SIZE } from '../sizes'
import { station, type Station, type Yard } from '../yard'

const RIGHT = -Math.PI / 2

export const habits: Station[] = [
  station({ id: 'beam', at: [29.5, -3.6], from: [0, -6.3], post: [-1.35, -5.1], sign: 'The beam', moves: ['beam', 'teeter'], say: 'Walk across. The second half rolls about. Then stop with your toes over the end.', show: 'walk 6.08, stop 2.2, run 0.5, until land, stop 0.4',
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
      const x0 = e.pos.x; e.update = () => { e.pos.x = x0 + 0.13 * Math.sin(y.g.time * 1.9) }
    } }),

  station({ id: 'rest', at: [-17.5, -9.9], face: RIGHT, from: [3.6, 0.2], post: [1.7, -1.5], sign: 'A quiet place', moves: ['idle', 'look', 'breath'], say: 'Put the stick down and wait. Press [use] at the mask and he is in another mood.', show: 'walk 2.6, stop 0.4, use, stop 9, ahead+run 0.3, stop 0.5',
    build(y) {
      // Paving with a low wall round half of it, a mask on a post, and a cat that comes and goes.
      y.shape('stone', new THREE.CylinderGeometry(1.9, 1.94, 0.09, 40).translate(-1.6, 0.015, 0)); for (let i = 0; i < 7; i++) { const a = Math.PI * (0.62 + i * 0.127), r = 2.45; y.block('rubble', [-1.6 + Math.sin(a - Math.PI / 2) * -r, 0.2, Math.cos(a - Math.PI / 2) * r * 0.78], [1.02, 0.4, 0.4], { turn: Math.PI / 2 - a }) }
      y.g.camera.hint({ at: y.to(-1.3, 1, -0.7), r: 1.5, distance: 3.3, pitch: 0.14 }) // near enough to see a face
      mask(y); y.g.creature('cat', { pos: y.to(-2.9, 0, 0.9), rot: 1.2, name: 'cat', speed: 2.2, walk: 0.7, brain: 'wander' })
    } }),
]

/** Which face he makes, and how the mask shows it: how far its mouth is bent, up or down, and its brows. */
const MOODS = [['calm', 0.35, 0], ['joy', 1, 0.12], ['sad', -0.75, 0.42], ['stern', -0.12, -0.42]] as const
/** A mask on a post. Whoever uses it is in the next mood until he is far away: how he stands and goes, and what he does when he is left alone. */
function mask(y: Yard) {
  const face = y.model([-1.6, 0, -1.65], (m) => {
    m.paint('#8a5f38', 'wood'); m.cylinder(0.05, 1.3).at(0, 0.65, 0); m.paint('#fff0d2', 'paint'); m.ball(0.27, 22).scale(1, 1.12, 0.42).at(0, 1.42, 0); m.paint('#2b2422', 'paint'); for (const s of [-1, 1]) m.ball(0.035).scale(1, 1.3, 0.5).at(s * 0.095, 1.47, 0.105)
    m.part('mouth', [0, 1.33, 0.1], () => { m.ring(0.095, 0.016, Math.PI).turn(0, 0, Math.PI).at(0, 1.35, 0.1) }); for (const s of [-1, 1]) m.part(s < 0 ? 'right' : 'left', [s * 0.095, 1.565, 0.095], () => { m.box(0.1, 0.022, 0.02, 0.008).at(s * 0.095, 1.565, 0.095) })
  }, { name: 'mask', sculpt: { shape: 'cylinder' } }), mouth = face.part('mouth'), brows = [face.part('left'), face.part('right')]; let mood = 0, bent = MOODS[0][1] as number, frown = 0, who: Character | undefined, shows = 0, side = 1, yaw = 0
  y.g.use(face, { label: 'Another mood', r: 2.7, run: (e) => { if (e !== y.g.player.entity) return; who = e as Character; mood = (mood + 1) % MOODS.length; who.feel(MOODS[mood][0], 0); shows = 2.4 } })
  y.g.update(() => { if (!mood || who?.alive && who.dist(face) < 24) return; mood = 0; if (who?.alive) who.feel('calm', 0) })
  y.g.frame((dt) => { const k = 1 - Math.exp(-9 * dt), [, m, b] = MOODS[mood]; bent += (m - bent) * k; frown += (b - frown) * k; mouth.rotation.z = bent < 0 ? Math.PI : 0; mouth.scale.y = Math.max(0.08, Math.abs(bent)); brows[0].rotation.z = -frown; brows[1].rotation.z = frown
    // The view comes round to her face, unless she walks off or somebody turns it.
    const rig = y.g.player.camera; if (shows <= 0 || !who) return; if (shows === 2.4) { yaw = rig.yaw; side = wrapAngle(rig.yaw - who.yaw - Math.PI) < 0 ? -1 : 1 } const { x, y: ahead } = y.g.player.input.move; if (x * x + ahead * ahead > 0.02 || Math.abs(wrapAngle(rig.yaw - yaw)) > 0.02) { shows = 0; return }
    shows -= dt; yaw = rig.yaw = wrapAngle(rig.yaw + wrapAngle(who.yaw + Math.PI + side * 0.9 - rig.yaw) * (1 - Math.exp(-4 * dt)))
  })
}
