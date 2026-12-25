// The skeleton view: the bones over the body, a yellow mark where a hand or a foot holds on, and in words what the rules think: his move and
// its beat, his step, his speed, and why the moves of this station do not start.
import { THREE, type Character, type Game } from 'geco'
import { gripDrawn } from 'geco/char/motion/limbs'
import type { Place } from './yard'

/** The 22 bones that carry the body; fingers and face are left out. */
const BODY = /^(pelvis|spine_0\d|neck_01|head|clavicle_[lr]|(upper|lower)arm_[lr]|hand_[lr]|thigh_[lr]|calf_[lr]|foot_[lr]|ball_[lr])$/, LIMBS = { handL: 'hand_l', handR: 'hand_r', footL: 'foot_l', footR: 'foot_r' } as const
const over = (o: THREE.Object3D) => { o.renderOrder = 90; o.frustumCulled = false; return o }, look = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false } as const

export function skeleton(g: Game, place: Place) {
  const h = g.player.entity as Character, all = h.anim?.bones ?? [], bones = all.filter((b) => BODY.test(b.name)), pairs = (bones.length ? bones : all).filter((b) => all.includes(b.parent as THREE.Bone) && b.parent!.name !== 'root'), dumb = h.why?.(''), v = new THREE.Vector3(), m = new THREE.Matrix4()
  const line = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array((pairs.length + 4) * 6), 3); line.setAttribute('position', at)
  const lines = over(new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: '#ffffff', ...look }))), knots = over(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.022), new THREE.MeshBasicMaterial({ color: '#2f86dd', ...look }), pairs.length || 1)) as THREE.InstancedMesh, holds = over(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: '#ffb400', ...look }), 4)) as THREE.InstancedMesh
  const root = new THREE.Group(); root.name = 'skeleton view'; root.add(lines, knots, holds); g.scene.add(root); const text = g.hud.html('bones', '', { at: 'left' }); text.style.cssText = 'font:500 max(11px,calc(13*var(--g-u,1px)))/1.5 ui-monospace,monospace;white-space:pre;text-align:left'
  const nothing = m.clone().makeScale(0, 0, 0), stop = g.frame(() => {
    if (!h.alive) return; h._ob.updateWorldMatrix(true, true); const put = (i: number) => at.setXYZ(i, v.x, v.y, v.z)
    pairs.forEach((b, i) => { b.getWorldPosition(v); put(i * 2); knots.setMatrixAt(i, m.makeTranslation(v)); b.parent!.getWorldPosition(v); put(i * 2 + 1) }); knots.instanceMatrix.needsUpdate = true
    const q = h.cues?.now; Object.entries(LIMBS).forEach(([limb, bone], i) => { const hold = q?.holds[limb as keyof typeof LIMBS], k = (pairs.length + i) * 2; if (!hold) { holds.setMatrixAt(i, nothing); v.copy(h.pos); put(k); put(k + 1); return } gripDrawn(hold.grip, v); holds.setMatrixAt(i, m.makeTranslation(v)); put(k); h.part(bone, v); put(k + 1) }); holds.instanceMatrix.needsUpdate = true; at.needsUpdate = true
    const s = place.stations.map((x) => ({ x, d: Math.hypot(x.at[0] - h.pos.x, x.at[1] - h.pos.z) })).sort((a, b) => a.d - b.d)[0]?.x, b = q?.body, n = (x: number, d = 2) => x.toFixed(d)
    text.textContent = q && b ? [`${b.name}${b.beat ? ` · ${b.beat} ${n(b.u)}` : ''}   ${n(b.t)} s`, ...(q.job ? [`and ${q.job.name}`] : []), `on ${q.on}   tall ${n(q.tall)}`, `${n(Math.hypot(q.vel.x, q.vel.z), 1)} m/s of ${n(q.asked, 1)}   up ${n(q.vel.y, 1)}`, `step ${q.steps}   phase ${n(q.phase)}`, ...(q.landing ? [`lands in ${n(q.landing.t)} s`] : []), ...(s?.moves ?? []).filter((k) => k !== b.name).map((k) => [k, h.why(k)]).filter(([, why]) => why && why !== dumb).map(([k, why]) => `${k}: ${why}`)].join('\n') : `${h.doing}   ${n(h.pacing, 1)} m/s`
  })
  return { remove() { stop(); root.removeFromParent(); line.dispose(); for (const o of [lines, knots, holds] as THREE.Mesh[]) (o.material as THREE.Material).dispose(); g.hud.remove('bones') } }
}
