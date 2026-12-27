// The skeleton is drawn from the same frame as the body. Blue marks the joints,
// gold the contacts. Small gold marks are places the limbs are still reaching for.
import { THREE, type Character, type Creature, type Game, type Hero } from 'geco'
import { moveNamed } from 'geco/char/motion/move'
import { B, UP } from 'geco/char/motion/pose'
import type { Poser } from 'geco/char/motion/poser'
import type { Place } from './yard'

const LIMBS = ['handL', 'handR', 'footL', 'footR'] as const
const over = (o: THREE.Object3D) => { o.renderOrder = 90; o.frustumCulled = false; return o }
const look = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false } as const
type Pair = [child: number, parent: number]

function joints(g: Game, h: Character | Creature | Hero, pose?: Poser) {
  const points: THREE.Vector3[] = [], pairs: Pair[] = []
  if (pose?.body) {
    // The solver has resolved the names and the bones this rig shares or omits.
    const { bones } = pose.body
    bones.forEach((b, i) => {
      if (!b) return
      points[i] = new THREE.Vector3()
      let parent = UP[i]
      while (parent >= 0 && !bones[parent]) parent = UP[parent]
      if (parent >= 0) pairs.push([i, parent])
    })
    return { points, pairs, sample() {
      h._ob.updateWorldMatrix(true, true)
      points.forEach((v, i) => v.setFromMatrixPosition(bones[i]!.matrixWorld))
    } }
  }
  if ('_pose' in h) {
    // The fox shares a draw call with its herd. The instance supplies its
    // transform and the creature pose has the joints in that space.
    const { rig, p } = h._pose, world = new THREE.Matrix4()
    rig.parent.forEach((parent, i) => {
      points[i] = new THREE.Vector3()
      if (parent > 0) pairs.push([i, parent])
    })
    return { points, pairs, sample() {
      g.herd.mesh.getMatrixAt(h._row, world)
      points.forEach((v, i) => v.fromArray(p, i * 3).applyMatrix4(world))
    } }
  }
  // Bean has four rigid pieces with pivots at the hips and shoulders.
  const pins: { part: THREE.Object3D; point: THREE.Vector3 }[] = []
  function add(part: THREE.Object3D, parent: number, x = 0, y = 0, z = 0) {
    const i = pins.length
    pins.push({ part, point: new THREE.Vector3(x, y, z) }); points.push(new THREE.Vector3())
    if (parent >= 0) pairs.push([i, parent])
    return i
  }
  const hips = add(h.model, -1, 0, 0.5), chest = add(h.model, hips, 0, 1.08)
  add(h.model, chest, 0, 1.42, 0.02)
  for (const side of ['l', 'r']) {
    const leg = h.model.getObjectByName('leg_' + side), arm = h.model.getObjectByName('arm_' + side)
    if (leg) add(leg, add(leg, hips), 0, -0.42, 0.05)
    if (arm) add(arm, add(arm, chest), side === 'l' ? 0.07 : -0.07, -0.48)
  }
  return { points, pairs, sample() {
    h._ob.updateWorldMatrix(true, true)
    pins.forEach(({ part, point }, i) => points[i].copy(point).applyMatrix4(part.matrixWorld))
  } }
}

function overlay(n: number) {
  const line = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array((n + 4) * 6), 3)
  line.setAttribute('position', at)
  const lines = new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: '#ffffff', ...look }))
  const knots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.022), new THREE.MeshBasicMaterial({ color: '#2f86dd', ...look }), n)
  const holds = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: '#ffb400', ...look }), 4)
  const root = new THREE.Group()
  root.name = 'skeleton view'; root.add(over(lines), over(knots), over(holds))
  return { root, lines, knots, holds, at }
}

/** Ask for the same line and marker materials as the live view. */
export function previewSkeleton() { return overlay(1).root }

export function skeleton(g: Game, place: Place) {
  const h = g.player.entity as Character | Creature | Hero, who = 'anim' in h ? h : undefined
  const pose = who?._look as Poser | undefined, { points, pairs, sample } = joints(g, h, pose)
  const { root, lines, knots, holds, at } = overlay(pairs.length)
  g.scene.add(root)
  // Clear the station instructions while the same corner is showing measurements.
  g.hud.hide('sign')
  const text = g.hud.html('bones', '<strong></strong><div></div><details><summary></summary><div></div></details>', { at: 'top-left', plate: false })
  text.style.cssText = 'flex-direction:column;align-items:stretch;gap:0;box-sizing:border-box;max-width:min(298px,72vw);padding:10px 13px;color:#eff7ff;background:#0d1f32e8;border:1px solid #ffffff26;border-radius:12px;text-align:left;text-shadow:none;white-space:pre-wrap;overflow-wrap:anywhere;font:500 clamp(11px,calc(12*var(--u)),14px)/1.5 ui-monospace,monospace;font-variant-numeric:tabular-nums'
  const [title, values, moves] = Array.from(text.children) as [HTMLElement, HTMLElement, HTMLDetailsElement]
  const [summary, reasons] = Array.from(moves.children) as HTMLElement[]
  moves.open = innerWidth >= 840 && innerHeight >= 500
  moves.style.cssText = 'margin-top:0.55em;padding-top:0.5em;border-top:1px solid #ffffff32'
  summary.style.cssText = 'pointer-events:auto;cursor:pointer;color:#c2e1ff;font-weight:650;font-family:system-ui,sans-serif'
  title.style.cssText = 'display:block;color:#ffc65c;font-size:1.14em;font-weight:800;margin-bottom:2px'
  reasons.style.cssText = 'margin-top:0.35em;max-height:23vh;overflow:auto;overscroll-behavior:contain;pointer-events:auto;font:500 1.04em/1.35 system-ui,sans-serif;color:#d6e4ef'
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), nothing = m.clone().makeScale(0, 0, 0)
  const put = (i: number, p: THREE.Vector3) => at.setXYZ(i, p.x, p.y, p.z)
  const n = (x: number, d = 2) => x.toFixed(d)
  const status = { air: 'in air', water: 'in water', hold: 'holding on', ground: 'on ground', down: 'down' }
  // g.frame runs before animation. The view sees the bones that will be drawn.
  const stop = g.on('view', () => {
    if (!h.alive) return
    sample()
    pairs.forEach(([child, parent], i) => {
      put(i * 2, points[child]); put(i * 2 + 1, points[parent])
      knots.setMatrixAt(i, m.makeTranslation(points[child]))
    })
    LIMBS.forEach((limb, i) => {
      const k = (pairs.length + i) * 2, joint = points[B[limb]]
      if (!joint || !pose?.limbs?.contact(limb, v)) {
        holds.setMatrixAt(i, nothing); put(k, h.pos); put(k + 1, h.pos)
        return
      }
      const radius = pose.seen.held[limb] ? 1 : 0.55
      holds.setMatrixAt(i, m.makeScale(radius, radius, radius).setPosition(v))
      put(k, v); put(k + 1, joint)
    })
    knots.instanceMatrix.needsUpdate = holds.instanceMatrix.needsUpdate = at.needsUpdate = true
    const q = who?.cues.now, b = q?.body
    if (!who || !q || !b) {
      moves.hidden = true
      title.textContent = h.doing
      values.textContent = `${n(h.pacing, 1)} m/s`
      return
    }
    let near = Infinity, station
    for (const s of place.stations) {
      const d = (s.at[0] - h.pos.x) ** 2 + (s.at[1] - h.pos.z) ** 2
      if (d < near) { near = d; station = s }
    }
    title.textContent = `${b.name}${q.job ? ' + ' + q.job.name : ''}  ${n(b.t)} s`
    values.textContent = [
      ...(b.beat ? [`${b.beat} · ${n(b.u)}`] : []),
      `${status[q.on]} · height ${n(q.tall)}×`,
      `${n(Math.hypot(q.vel.x, q.vel.z), 1)} m/s of ${n(q.asked, 1)} · up ${n(q.vel.y, 1)}`,
      `step ${q.steps} · phase ${n(q.phase)}`,
      ...(q.landing ? [`lands in ${n(q.landing.t)} s`] : []),
    ].join('\n')
    // A station can also name automatic habits. Only moves can be asked why.
    const blocked: string[] = []
    for (const move of station?.moves ?? []) {
      if (move === b.name || !moveNamed(move)) continue
      const why = who.why(move)
      if (why) blocked.push(`${move} · ${why}`)
    }
    const note = blocked.join('\n')
    moves.hidden = !note
    if (reasons.textContent !== note) {
      reasons.textContent = note
      summary.textContent = `Unavailable moves (${blocked.length})`
    }
  })
  return { remove() {
    stop(); root.removeFromParent(); g.hud.remove('bones'); g.hud.show('sign')
    for (const o of [lines, knots, holds]) { o.geometry.dispose(); (o.material as THREE.Material).dispose() }
    knots.dispose(); holds.dispose()
  } }
}
