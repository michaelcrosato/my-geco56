// Notes that hang in the air where a good leap passes. Whoever flies the way they lie hears a scale, all of a line in one go end it with a
// chord, and a moment later they hang there again. Nobody counts them. One draw for all.
import { clamp, THREE, type Character, type Game, type RecipeOptions } from 'geco'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BODY } from './sizes'
import { finished, type V3 } from './mason'

/** A bar of a glockenspiel, and the steps of a scale in which no two sound wrong together. */
const BAR: RecipeOptions = { body: 'glock', freq: 'G4', seconds: 1.1, ring: 0.7, hit: 0.002, room: 0.25, volume: 0.55 }, FIVE = [0, 2, 4, 7, 9]
/** Seconds he has for the next one, and after which a whole line is back. */
const PATIENCE = 1.5, BACK = 1.2
interface Line { at: readonly V3[]; /** When each was taken, 0: it hangs there; and since when it does. */ gone: number[]; since: number[]; got: number; last: number; middle: THREE.Vector3; far: number; whole?: () => void }

export class Notes {
  private readonly lines: Line[] = []; private drawn = false
  constructor(private readonly g: Game) { finished(g, 'The notes', () => this.drawn || !this.lines.length) }
  /** A line of them, by their places in the order in which he comes through. whole: what happens when he has taken all of it in one go. */
  add(at: readonly V3[], whole?: () => void) {
    const box = new THREE.Box3().setFromPoints(at.map((p) => new THREE.Vector3(...p))), ball = box.getBoundingSphere(new THREE.Sphere())
    this.lines.push({ at, gone: at.map(() => 0), since: at.map(() => -9), got: 0, last: 0, middle: ball.center, far: ball.radius + 2, whole })
  }
  done() {
    this.drawn = true; const { g, lines } = this, n = lines.reduce((a, l) => a + l.at.length, 0); if (!n) return
    const notes = new THREE.InstancedMesh(shape(), g.mat({ color: '#ffc020', metal: 0.2, rough: 0.35, glow: 0.35 }), n), o = new THREE.Object3D(); notes.frustumCulled = false; g.scene.add(notes)
    g.update(() => { for (const { entity } of g.players) if (entity?.alive) for (const l of lines) this.pass(l, entity as Character) })
    let first = true; g.frame(() => {
      const t = g.time, { eyes } = g.render, all = notes.instanceMatrix; let k = 0
      for (const l of lines) {
        // They turn and bob, but only before somebody's eyes.
        const from = k, m = l.middle; if (!first && !eyes.sees(m.x, m.y, m.z, l.far)) { k += l.at.length; continue } const eye = eyes.nearest(m).at
        for (let i = 0; i < l.at.length; i++) {
          // Taken it leaps up and is gone; it comes back a little too large, and settles. One that hangs before the camera makes itself small.
          const [x, y, z] = l.at[i], near = clamp((Math.hypot(x - eye.x, y - eye.y, z - eye.z) - 1.2) / 2.4), off = l.gone[i] ? (t - l.gone[i]) / 0.14 : 0, on = clamp((t - l.since[i]) / 0.4), s = off ? Math.max(0, 1 + off * 1.5 - off * off * 2.5) : on * (1 + 1.6 * Math.sin(on * Math.PI) * (1 - on))
          o.position.set(x, y - 0.12 + 0.05 * Math.sin(t * 2.2 + i * 0.8) + off * 0.25, z); o.rotation.y = t * 1.7 + i * 0.55 + off * 3; o.scale.setScalar(Math.max(1e-3, s * near)); o.updateMatrix(); notes.setMatrixAt(k++, o.matrix)
        }
        all.addUpdateRange(from * 16, (k - from) * 16); all.needsUpdate = true
      }
      first = false
    })
  }
  private pass(l: Line, who: Character) {
    const { g } = this, t = g.time, n = l.at.length, { pos, height: h } = who, y = pos.y + 0.52 * h
    if (l.got && t - l.last > (l.got === n ? BACK : PATIENCE)) { l.got = 0; for (let i = 0, k = 0; i < n; i++) if (l.gone[i]) { l.gone[i] = 0; l.since[i] = t + 0.05 * k++ } }
    if (Math.abs(pos.x - l.middle.x) > l.far || Math.abs(pos.z - l.middle.z) > l.far) return
    // Arms out he reaches further.
    const r = (/^(whirl|spin_jump)$/.test(who.motion?.name ?? '') ? 1.35 : 0.8) * h / BODY.tall
    for (let i = 0; i < n; i++) {
      const p = l.at[i]; if (l.gone[i] || t < l.since[i] || Math.hypot(p[0] - pos.x, p[1] - y, p[2] - pos.z) > r) continue
      l.gone[i] = l.last = t; const from = (5 - (n - 1) % 5) % 5 + (n > 11 ? 0 : 5), ring = (step: number, delay = 0, volume = 0.5) => { g.sfx(BAR, { at: [p[0], p[1], p[2]], pitch: 2 ** ((12 * Math.floor(step / 5) + FIVE[step % 5]) / 12), vary: 0, delay, volume }) }
      // The last one comes home to the first tone of the scale, so an ear hears that nothing is missing.
      ring(from + l.got); if (++l.got < n) continue
      for (const [k, d] of [[2, 0.09], [3, 0.18], [5, 0.27]]) ring(from + n - 1 + k, d, 0.35); g.fx('stars', [p[0], p[1], p[2]], { scale: 0.8, sfx: false }); g.emit('line', l.at); l.whole?.()
    }
  }
}
/** An eighth note, cut out of thin gold. */
function shape() {
  const flag = new THREE.Shape(); flag.moveTo(0.075, 0.44); flag.bezierCurveTo(0.1, 0.34, 0.27, 0.32, 0.2, 0.13); flag.bezierCurveTo(0.21, 0.25, 0.12, 0.27, 0.075, 0.3); const head = new THREE.Shape(); head.absellipse(0, 0, 0.115, 0.082, 0, Math.PI * 2, false, 0.35)
  const stem = new THREE.Shape(); stem.moveTo(0.075, 0.02); stem.lineTo(0.108, 0.02); stem.lineTo(0.108, 0.44); stem.lineTo(0.075, 0.44)
  return mergeGeometries([flag, head, stem].map((s) => new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 5 }).translate(-0.03, 0, -0.03)))
}
