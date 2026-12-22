// People for the yard: characters from the library when there are any, wooden pegs until then.
import { THREE, type Entity, type Game } from 'geco'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const HATS: Record<string, [string, string]> = { hero: ['#3f7fd8', '#f2c84b'], raider: ['#c8493a', '#5b2a26'], archer: ['#7a9b3a', '#3d4f22'], guard: ['#6b6f86', '#2e3145'], monk: ['#e6d9b8', '#a0703a'], folk: ['#d79a5a', '#7d4a2c'], sheep: ['#f4f1ea', '#3b3634'], beast: ['#8a4fb0', '#33204a'] }
const MODELS: Record<string, string[]> = { hero: ['ranger_f'], raider: ['bandit_m', 'bandit_f'], archer: ['hunter_m'], guard: ['guard_m_1'], monk: ['monk'], folk: ['villager_m_1', 'villager_f_1', 'villager_f_3'], beast: ['orc'] }
const HOLDS: Record<string, string> = { hero: 'sword_1', raider: 'axe_battle', guard: 'spear' }
const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), pegs = new Map<string, THREE.BufferGeometry>()
/** A turned wooden figure, 1 m tall, all in one mesh. */
function peg(sort: string): THREE.BufferGeometry {
  let g = pegs.get(sort); if (g) return g
  const [coat, hat] = HATS[sort] ?? HATS.folk, sheep = sort === 'sheep', r = sheep ? 0.36 : 0.21, list: THREE.BufferGeometry[] = []
  const part = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => { const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.translate(x, y, z); list.push(geo) }
  part(new THREE.CylinderGeometry(r * 0.62, r, 0.62, 20), coat, 0, 0.31, 0); part(new THREE.SphereGeometry(r * 0.86, 24, 16), sheep ? hat : '#f0c9a0', 0, 0.74, sheep ? r * 0.6 : 0)
  if (sheep) part(new THREE.SphereGeometry(r * 1.15, 18, 12), coat, 0, 0.5, -r * 0.2); else { part(new THREE.ConeGeometry(r * 0.95, 0.24, 20), hat, 0, 0.95, 0); part(new THREE.SphereGeometry(r * 0.17, 10, 8), '#e29a78', 0, 0.72, r * 0.88) }
  for (const s of [-1, 1]) part(new THREE.SphereGeometry(r * 0.12, 8, 8), '#22252b', s * r * 0.33, 0.79, r * (sheep ? 1.36 : 0.76))
  pegs.set(sort, g = mergeGeometries(list)!); return g
}

/** Somebody of a sort, with health and a name to find them by. */
export function person(g: Game, sort: string, pos: [number, number] | [number, number, number], o: { hp?: number; tag?: string; team?: string; tall?: number; rot?: number; control?: boolean } = {}): Entity {
  const G = g as any, list = MODELS[sort], model = list?.[(G.state.made = (G.state.made ?? -1) + 1) % list.length], tag = o.tag ?? sort, hp = o.hp ?? 30, item = HOLDS[sort]
  if (sort === 'sheep' && G.creature) return G.creature('sheep', { pos, rot: o.rot, hp, tag })
  if (G.character && model && g.assets.has('model', model)) return G.character(model, { pos, rot: o.rot, hp, tag, team: o.team, tall: o.tall, control: o.control, camera: o.control ? 'third' : undefined, fight: o.control, hold: item && g.assets.has('model', item) ? item : undefined })
  const body = new THREE.Mesh(peg(sort), paint), tall = o.tall ?? (sort === 'sheep' ? 0.9 : 1.7); body.scale.setScalar(tall); body.castShadow = body.receiveShadow = true
  const e = g.add(new THREE.Group().add(body), { pos, rot: o.rot, hp, tag, team: o.team, body: 'kinematic', shape: 'capsule' })
  // Pegs hop along as they walk.
  let hop = 0; g.frame((dt) => { const v = Math.hypot(e.vel.x, e.vel.z); hop += dt * v * 2.6; body.position.y = Math.abs(Math.sin(hop)) * 0.09 * Math.min(1, v / 2) * tall; body.rotation.z = Math.sin(hop) * 0.05 * Math.min(1, v / 2) })
  if (o.control) steer(g, e); return e
}
/** The simplest way to walk and strike by the player's buttons. g.character with control: true does this properly. */
function steer(g: Game, e: Entity) {
  g.player.entity = e; g.camera.follow(e, { mode: 'third', distance: 9, pitch: 0.45 }); e.addTag('player')
  g.update(() => {
    const d = g.input.dir; if (!e.alive) return
    if (g.input.pressed('attack')) for (const x of g.near(e.pos, 2.4, 'enemy')) if (e.sees(x, 3, 2.2)) x.hurt(12, { from: e, push: 5 })
    if (e.legs.pilot) { const floor = g.physics.ground(e.pos.x, e.pos.z, e.pos.y + 1, e)?.y ?? 0; e.vel.x += (d.x * 5 - e.vel.x) * 0.2; e.vel.z += (d.z * 5 - e.vel.z) * 0.2; if (e.pos.y > floor + 0.02 || e.vel.y > 0) e.vel.y -= 0.33; else { e.vel.y = 0; e.pos.y = floor } if (d.lengthSq() > 0.04) e.yaw = Math.atan2(d.x, d.z) } else if (d.lengthSq() > 0.02) e.goTo([e.pos.x + d.x * 1.6, e.pos.y, e.pos.z + d.z * 1.6], { speed: 5.5 * d.length() }); else e.stop()
  })
}
