// What floats around the fight: a sea of clouds, small islands with trees and lanterns, and those who watch.
import { THREE, type Creature, type Entity, type Game } from 'geco'
import { TAU, type Models } from './models'

export function scenery(g: Game, M: Models) {
  const clouds: { e: Entity; v: number }[] = []
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + g.range(-0.1, 0.1), r = 15 + (i * 7) % 48 + g.range(-1, 1), s = g.range(1.2, 2) * (r > 36 ? 1.9 : 1); clouds.push({ e: M.puff(i % 4).put({ pos: [Math.sin(a) * r, -16 - g.range(0, 6) - r * 0.09, Math.cos(a) * r + 8], rot: g.range(-0.5, 0.5), scale: s, body: 'none', shadow: false }) as Entity, v: g.range(0.25, 0.7) }) }
  const isles: [number, number, number, number, 'grass' | 'stone' | 'sand' | 'snow'][] = [[-17, 0.5, 13, 3.6, 'grass'], [18, -1, 11, 3.8, 'grass'], [1, 3.5, 27, 5.4, 'grass'], [-31, 6, 34, 6, 'grass'], [30, 4, 32, 5.5, 'grass'], [-21, -4, -3, 2.8, 'grass'], [22, -4, -4, 2.6, 'grass']]
  isles.forEach(([x, y, z, r, style], i) => { g.island({ at: [x, y, z], r, style, dress: i === 2 ? 0 : 0.35, seed: i + 3 }); if (i !== 2) for (const k of [0, 1]) g.prop(['tree_cherry_1', 'tree_cherry_2', 'tree_cherry_3'][(i + k) % 3], { pos: [x + (k ? -0.5 : 0.45) * r, y, z + 0.4 * r], tall: 4 + ((i + k) % 3) * 0.9, rot: i, body: 'none' }) })
  M.torii().put({ pos: [1, 3.5, 26], body: 'none', scale: 1.15 })
  // Lanterns on long ropes between the islands.
  const swing: Entity[] = []; const rope = (a: [number, number, number], b: [number, number, number], n: number) => { const pts: THREE.Vector3[] = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 2.2, a[2] + (b[2] - a[2]) * t)) } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.05, 5), g.mat('#4b3340')); g.add(m, { body: 'none' }); for (let i = 1; i < n; i++) { const q = pts[Math.round(i / n * 20)]; swing.push(M.lantern(i % 2 ? '#ff5a3c' : '#ffd15a').put({ pos: [q.x, q.y - 1.1, q.z], body: 'none', scale: 1.15 }) as Entity) } }
  rope([-17, 7, 13], [1 - 3.2, 9.6, 26], 6); rope([18, 5.6, 11], [1 + 3.2, 9.6, 26], 6)
  // The crowd.
  const kinds = ['chick', 'cat', 'sheep', 'mouse', 'duck', 'koala', 'cow', 'owl'] as const, crowd: Creature[] = []
  for (const [k, [ix, iy, iz, r]] of [isles[0], isles[1]].entries()) for (let i = 0; i < 4; i++) { const a = Math.atan2(-ix, -iz) + (i - 1.5) * 0.5, c = g.creature(kinds[k * 4 + i], { pos: [ix + Math.sin(a) * r * 0.72, iy + 0.05, iz + Math.cos(a) * r * 0.72], rot: a, tall: 1.25, physics: 'none', tag: 'crowd' }) as Creature; crowd.push(c) }
  let t = 0; g.update((dt) => { t += dt; for (const c of clouds) { c.e.pos.x += c.v * dt; if (c.e.pos.x > 68) c.e.pos.x = -68 } swing.forEach((e, i) => e.setRot([Math.sin(t * 1.3 + i) * 0.08, 0, Math.sin(t * 1.1 + i * 2) * 0.12])) })
  const cheer = (big = false) => { for (const c of crowd) if (big || g.chance(0.6)) g.after(g.range(0, 0.4), () => { if (c.alive) void c.play(g.chance(0.5) ? 'cheer' : 'hop') }) }
  return { crowd, cheer }
}
