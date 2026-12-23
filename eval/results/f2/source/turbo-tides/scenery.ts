// The sights that belong to each place, built here: a sandcastle, a wreck, a skull of basalt, a wheel of light.
import { THREE, type Game } from 'geco'

type Put = (model: any, t: number, side: number, o?: { up?: number; turn?: number; scale?: number }) => any
export function sights(g: Game, track: any, id: string) {
  const put: Put = (model, t, side, o = {}) => { const a = track.at(t, side), y = g.terrainHeight?.(a.pos.x, a.pos.z) ?? a.pos.y; return model.put({ pos: [a.pos.x, y + (o.up ?? 0), a.pos.z], rot: Math.atan2(-a.dir.x, -a.dir.z) + (o.turn ?? 0), scale: o.scale ?? 1, body: 'none' }) }
  if (id === 'coral') {
    const castle = g.model((m) => {
      m.paint('#ecca86', 'clay'); m.cylinder(6.4, 1.6, { top: 5.6, sides: 20 }).at(0, 0.6); m.box(6, 3.4, 6, 0.3).at(0, 3); m.cylinder(1.9, 5.6, { top: 1.6, sides: 14 }).at(0, 5.8); m.around(8, 1.55, () => m.box(0.6, 0.7, 0.5, 0.1).at(0, 8.8)); m.cone(1.7, 2.2, 14).at(0, 10.2)
      for (const [x, z] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) { m.cylinder(1.3, 5.2, { top: 1.1, sides: 12 }).at(x, 2.9, z); m.group(() => m.around(6, 1, () => m.box(0.45, 0.55, 0.4, 0.08).at(0, 5.7))).at(x, 0, z) }
      m.paint('#7a5a34'); m.box(1.7, 2.2, 0.3, 0.1).at(0, 2.4, 3); m.paint('#ff7aa8', 'gloss'); m.ball(0.5).at(-1.6, 3.6, 3.05); m.paint('#5fd0e8', 'gloss'); m.ball(0.45).at(1.6, 3.6, 3.05); m.paint('#fff3dc', 'gloss'); m.ball(0.4).at(0, 4.3, 3.05)
      m.paint('wood'); m.cylinder(0.08, 2.6).at(0, 12); m.part('flag', [0, 12.6, 0], () => { m.paint('#ff5a4a', 'cloth'); m.plate([[0, 0], [1.8, 0.45], [0, 0.95]], 0.05).at(0, 12.2) })
    })
    const c = put(castle, 0.145, -22, { turn: 0.5 }); g.frame(() => { const f = c.part?.('flag'); if (f) f.rotation.y = Math.sin(g.time * 2.4) * 0.5 })
    const wreck = g.model((m) => {
      const hull: any = [[-9, 3.4, 4.4, 1.6], [-5, 5, 4.2, 0.9], [0, 5.4, 4, 0.6], [5, 4, 4.2, 0.9], [8.6, 0.6, 4.8, 1.7]]; m.paint('#7a5234', 'wood'); m.loft(hull, { square: 3, belly: 1.7 }); m.paint('#5a3a24', 'wood'); m.loft(hull, { square: 3, belly: 1.7, arc: [0.9, 1], grow: 0.16 }); m.box(4.2, 2.2, 3.4, 0.15).at(0, 3.6, -7)
      m.paint('#8a6238', 'wood'); m.cylinder(0.3, 13, { top: 0.2, sides: 9 }).turn(0.06, 0, 0.1).at(0, 8, 0); m.cylinder(0.14, 7, { sides: 7 }).turn(0, 0, 1.57 + 0.1).at(0.5, 11, 0); m.cylinder(0.2, 6, { sides: 8 }).turn(1.1).at(0, 4.6, 9.4)
      m.paint('#efe3c8', 'cloth'); m.plate([[-3.2, 0], [-2.2, -1.2], [-1.6, -4.6], [-0.2, -3.6], [1, -5], [2.4, -2.6], [3.2, 0]], 0.08).turn(0, 0, 0.1).at(0.5, 10.9, 0.25); m.paint('lamp'); m.box(0.7, 0.6, 0.1).at(-1, 3.7, -8.75); m.box(0.7, 0.6, 0.1).at(1, 3.7, -8.75)
    })
    const a = track.at(0.47, 26); for (const [u, r] of [[0.2, 9], [0.5, 12], [0.8, 9]]) { const q = track.cutAt(0, u).pos; clearing(g, q.x, q.z, r) } clearing(g, a.pos.x, a.pos.z, 24); const w = wreck.put({ pos: [a.pos.x, -1.2, a.pos.z], rot: 2.1, body: 'none' } as any); g.frame(() => { (w as any)._ob.rotation.z = 0.16 + Math.sin(g.time * 0.5) * 0.02 })
  }
  if (id === 'cinder') {
    const skull = g.model((m) => {
      m.paint('#4a4042', 'stone'); m.blob([[0, 8, 0, 5.4], [0, 5, 3.4, 3.6], [0, 9.5, -2, 4.4]] as any, 1.6).noise(0.5, 1.2); m.both(() => { m.cone(1.1, 5, 9).turn(0, 0, -0.75).at(5.4, 12.4, -0.6); m.box(2, 6, 3, 0.6).at(3.6, 1.8, 2) }); m.paint('#ff7a1a', 'neon'); m.both(() => m.ball(1.25).scale(1, 0.75, 0.5).at(2, 8.3, 4.75)); m.box(3.6, 0.5, 0.4, 0.1).at(0, 4.1, 6.5)
      m.paint('#e8dcc4', 'stone'); m.row(5, 0.95, () => m.cone(0.4, 1.4, 6).turn(Math.PI).at(0, 3.2, 6.4), 'x' as any)
    })
    put(skull, 0.35, -27, { turn: 0.2, scale: 1.15 }); put(skull, 0.05, 27, { turn: -0.4, scale: 0.8 })
  }
  if (id === 'neon') {
    const wheel = g.model((m) => {
      m.paint('#2a2d44', 'metal'); m.both(() => m.box(0.9, 25, 0.9, 0.1).turn(0, 0, 0.32).at(4, 10.5, 1.6)); m.part('wheel', [0, 21, 0], () => { m.paint('#22e0ff', 'neon'); m.ring(13, 0.28).turn(1.5708).at(0, 21, 0); m.paint('#ff2fa8', 'neon'); m.ring(9.4, 0.18).turn(1.5708).at(0, 21, 0); for (let k = 0; k < 6; k++) { m.paint(k % 2 ? '#ffd23f' : '#7a4dff', 'neon'); m.box(26, 0.16, 0.16).turn(0, 0, k * Math.PI / 6).at(0, 21, 0) } for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; m.paint(['#ff2fa8', '#22e0ff', '#ffd23f'][k % 3], 'gloss'); m.box(1.8, 1.8, 1.5, 0.4).at(Math.cos(a) * 13, 21 + Math.sin(a) * 13, 0) } })
    })
    const a = track.at(0.93, 34), w = wheel.put({ pos: [a.pos.x, -5, a.pos.z], rot: Math.atan2(-a.dir.x, -a.dir.z), body: 'none' } as any); g.frame(() => { const p = w.part?.('wheel'); if (p) p.rotation.z = g.time * 0.18 })
  }
}

/** Takes away whatever the kit has built within r metres of a place, to make room for something of ours. */
export function clearing(g: Game, x: number, z: number, r: number, towers = false) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), big = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0); g.scene.updateMatrixWorld(true)
  g.scene.traverse((o: any) => { if (!o.isInstancedMesh || (towers ? o.name !== 'towers' : /^(road|deck|pad|item boxes)\b/.test(o.name))) return; let n = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); if (o.name === 'towers') big.setFromMatrixScale(m); else big.set(0, 0, 0); if (Math.hypot(p.x - x, p.z - z) < r + Math.max(big.x, big.z) * 0.6) { o.setMatrixAt(i, none); n++ } } if (n) o.instanceMatrix.needsUpdate = true })
  if (!towers) g.scene.traverse((o: any) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry || /^(road|deck|pad|item boxes|surf|water|ocean|sky|ground|terrain|land|grass|plants)\b/.test(o.name)) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const b = o.geometry.boundingSphere; p.copy(b.center).applyMatrix4(o.matrixWorld); if (b.radius < 30 && Math.hypot(p.x - x, p.z - z) < r) o.visible = false })
}
