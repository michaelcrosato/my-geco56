import { hook, THREE, type Game, type Hook, type Plugin } from 'geco'
import { AT } from './data'

let late = () => {}
/** Trees and stones put themselves up when the first picture is made. They get their ash right after that and before anything is drawn, so that nobody ever sees them without. */
export const ashes: Plugin = { name: 'ashes', order: 40, frame(g) { if (g.time < 1.5) late() }, sceneEnd() { late = () => {} } }

/** The look of the game: everything that grows is ash, and colour comes back in rings around the fires that burn. */
export function ashLand(g: Game) {
  const fires = Array.from({ length: 14 }, () => new THREE.Vector4(0, 0, 0, 0)), uniforms = { uFires: { value: fires }, uMire: { value: new THREE.Vector3(88, -28, 46) }, uCinder: { value: new THREE.Vector3(AT.cinder[0], AT.cinder[1], 44) }, uRidge: { value: new THREE.Vector3(AT.ridge[0], AT.ridge[1], 46) } }
  const ash: Hook = { name: 'ash', uniforms, surface: /* wgsl */`
  let at = v.at.xz; let wob = sin(at.x * 0.9 + sin(at.y * 0.7) * 2.0) * 0.5 + sin(at.y * 2.3 + at.x * 1.7) * 0.25; var warm = 0.0; var edge = 0.0;
  for (var i = 0; i < 14; i++) { let r = m.uFires[i].z; if (r <= 0.0) { continue; } let d = distance(at, m.uFires[i].xy) + wob * min(2.5, r * 0.12); warm = max(warm, 1.0 - smoothstep(r - min(9.0, r * 0.45), r, d)); edge += m.uFires[i].w * exp(-abs(d - r) * 0.8); }
  let l = dot(s.albedo, vec3f(0.34, 0.5, 0.16)); let wm = 1.0 - smoothstep(m.uMire.z * 0.62, m.uMire.z, distance(at, m.uMire.xy)); let wc = 1.0 - smoothstep(m.uCinder.z * 0.6, m.uCinder.z, distance(at, m.uCinder.xy)); let wr = 1.0 - smoothstep(m.uRidge.z * 0.55, m.uRidge.z, distance(at, m.uRidge.xy));
  var live = s.albedo; live = mix(live, l * vec3f(0.62, 1.35, 0.72), wm * 0.72); live = mix(live, l * vec3f(0.78, 1.42, 0.5), wc * 0.6); live = mix(live, l * vec3f(0.72, 1.22, 0.86), wr * 0.68);
  var ash = mix(vec3f(l) * vec3f(0.96, 1.0, 1.03) * 1.08 + 0.012, s.albedo, 0.16); ash = mix(ash, l * vec3f(0.66, 0.95, 0.98), wm * 0.7); ash = mix(ash, l * vec3f(0.62, 0.5, 0.52), wc * 0.85); ash = mix(ash, l * vec3f(0.92, 1.05, 1.22), wr * 0.7);
  s.albedo = mix(ash, live, warm); s.glow += vec3f(1.0, 0.42, 0.1) * edge;` }
  const done = new WeakSet<THREE.Material>(), names = new Set<string>()
  const wrap = (m: THREE.Material) => { if (done.has(m)) return; done.add(m); if (!/^(ground|stone|flora|grass|far|crowd|horizon)/.test(m.name)) { names.add(m.name); return } hook(m, ash) }
  const paint = late = () => g.scene.traverse((o: any) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) wrap(m) })
  let n = 0
  return { paint, names, add(x: number, z: number, r: number, slow = 0) { const v = fires[n++]; if (!v) return; v.set(x, z, slow ? 0.1 : r, 0); if (slow) { v.w = r > 30 ? 1.2 : 0.45; g.tween(v, { z: r }, slow); g.tween(v, { w: 0 }, slow) } return v } }
}
