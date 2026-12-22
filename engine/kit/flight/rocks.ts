// A field of rocks to fly between: solid, turning slowly, drawn in a few calls.
import { IcosahedronGeometry, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry, type Mesh } from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Game } from '../../game'
import { check, fail } from '../../core/errors'
import { Rng, toVec, type Place, type Tint } from '../../core/math'
import { finishSculpt, Maker } from '../../render/sculpt'

export interface AsteroidOptions {
  /** Middle of the field. Default the origin. */
  pos?: Place
  /** Half its size: one number for a ball, or [x, y, z]. Default [400, 90, 400]. */
  size?: number | [number, number, number]
  /** How many rocks. Default 120. */
  count?: number
  /** Smallest and largest radius in metres. Default [3, 22]. */
  r?: [number, number]
  color?: Tint
  /** Places to leave free, with a radius in metres: [[x, y, z, r], …]. */
  clear?: [number, number, number, number][]
  seed?: number | string
}
const _m = new Matrix4(), _q = new Quaternion(), _s = new Vector3(), _r = new Vector3()
/** Rocks as placed: [x, y, z, radius] each. */
export function asteroids(g: Game, o: AsteroidOptions = {}): { rocks: [number, number, number, number][]; remove(): void } {
  check(o, 'AsteroidOptions', 'g.asteroids'); const n = o.count ?? 120, [r0, r1] = o.r ?? [3, 22], c = o.pos === undefined ? new Vector3() : toVec(o.pos, new Vector3(), () => 0), size = typeof o.size === 'number' ? [o.size, o.size, o.size] : o.size ?? [400, 90, 400], rng = new Rng(`${o.seed ?? g.seed}/rocks`)
  if (!(n > 0) || n > 3000) fail(`g.asteroids: count is ${n}.`, 'Use 1 to 3000; 120 fill a field of 800 metres.'); if (!(r0 > 0) || r1 < r0) fail(`g.asteroids: r is [${r0}, ${r1}].`, 'Give the smallest first: r: [3, 22].')
  const rocks: [number, number, number, number][] = [], free = [...(o.clear ?? []), ...g.vehicles.map((v) => [v.pos.x, v.pos.y, v.pos.z, 25 + Math.max(v.half.x, v.half.z)])]
  for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) { const r = r0 + (r1 - r0) * rng.next() ** 3, x = c.x + rng.range(-1, 1) * size[0], y = c.y + rng.bell() * 0.6 * size[1], z = c.z + rng.range(-1, 1) * size[2]; if (free.some((f) => Math.hypot(f[0] - x, f[1] - y, f[2] - z) < f[3] + r) || rocks.some((k) => Math.hypot(k[0] - x, k[1] - y, k[2] - z) < (k[3] + r) * 1.15)) continue; rocks.push([x, y, z, r]); i++ }
  const kinds = [0, 1, 2].map((k) => { const m = new Maker(k * 7 + 3); m.paint(o.color ?? '#776b61', 'stone'); m.geometry(new IcosahedronGeometry(1, Math.round((n > 400 ? 5 : { low: 4, medium: 6 }[g.render.quality.name as string] ?? 9) * (k ? 0.62 : 1)))).noise(0.36, 0.75, k * 9).noise(0.16, 1.9, k * 5).noise(0.055, 5, k).noise(0.022, 12, k); m.raws[0].crease = 1.15; return finishSculpt(m, { fade: 0, shade: 0.9, vary: 0 }, 12) }), holder = new Object3D(); holder.name = 'asteroids'
  const large = new Set(rocks.map((_, j) => j).sort((a, b) => rocks[b][3] - rocks[a][3]).slice(0, Math.ceil(rocks.length / 3))) // the finest shape is for the largest
  const world: RAPIER.Collider[] = [], spin = rocks.map(() => [new Quaternion(rng.bell(), rng.bell(), rng.bell(), rng.bell() + 0.01).normalize(), new Vector3(rng.bell(), rng.bell(), rng.bell() + 0.01).normalize(), rng.range(0.01, 0.07)] as const)
  const meshes = kinds.map((k, i) => { const src = k.children[0] as Mesh, mine = rocks.map((_, j) => j).filter((j) => (large.has(j) ? 0 : 1 + j % 2) === i), m = new InstancedMesh(src.geometry as BufferGeometry, src.material, mine.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.noCollide = true; holder.add(m); return { m, mine } })
  for (const [x, y, z, r] of rocks) world.push(g.physics.addWorld(RAPIER.ColliderDesc.ball(r * 0.94).setTranslation(x, y, z))); g.scene.add(holder)
  const draw = () => { for (const { m, mine } of meshes) { mine.forEach((j, i) => { const [x, y, z, r] = rocks[j], [q, a, w] = spin[j]; _m.compose(_s.set(x, y, z), _q.setFromAxisAngle(a, g.time * w).multiply(q), _r.set(r, r * 0.9, r)); m.setMatrixAt(i, _m) }); m.instanceMatrix.needsUpdate = true } }
  draw(); let t = 0; const stop = g.frame((dt) => { if ((t += dt) > 0.032) { t = 0; draw() } })
  return { rocks, remove() { stop(); holder.removeFromParent(); for (const w of world) g.physics.world.removeCollider(w, false); g.physics.dirty = true } }
}
declare module '../../game' {
  interface Game {
    /** A field of solid rocks to fly between: g.asteroids({ count: 150, size: [500, 120, 500] }). Computer pilots steer round them. Returns { rocks: [x, y, z, r][], remove }. */
    asteroids(o?: AsteroidOptions): { rocks: [number, number, number, number][]; remove(): void }
  }
}
