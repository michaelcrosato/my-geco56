// A rope as the graphics card draws it: one tube whose corners a shader bends, between two places in the world. It hangs through, runs out in coils and quivers when it is caught, and is never thinner than a pixel.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3, Vector4, type Color } from 'three'
import { hook, type Hook } from '../../gpu/shader'

const ALONG = 56, ROUND = 7
let tube: BufferGeometry | undefined
/** x and y go round, z along: the shader makes a place of them. */
function shape() {
  if (tube) return tube; const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= ALONG; i++) for (let j = 0; j <= ROUND; j++) { const a = j / ROUND * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), i / ALONG); uv.push(j / ROUND, i / ALONG); if (i && j) { const k = i * (ROUND + 1) + j, o = ROUND + 1; idx.push(k - o - 1, k - 1, k - o, k - o, k - 1, k) } }
  tube = new BufferGeometry(); tube.setAttribute('position', new Float32BufferAttribute(pos, 3)); tube.setAttribute('normal', new Float32BufferAttribute(pos.map((x, i) => i % 3 === 2 ? 0 : x), 3)); tube.setAttribute('uv', new Float32BufferAttribute(uv, 2)); tube.setIndex(idx); tube.userData.keep = true; return tube
}
const BENDS: Omit<Hook, 'uniforms'> = {
  name: 'rope of a hook',
  defs: /* wgsl */`fn ropeAt(u: f32, a: vec3f, b: vec3f, how: vec4f, stir: vec4f, side: vec3f, high: vec3f) -> vec3f {
  let belly = 4.0 * u * (1.0 - u); var q = mix(a, b, u); q.y -= how.x * belly; let turn = u * how.w - how.z; let wide = how.y * belly * (1.1 - 0.7 * u);
  return q + (side * cos(turn) + high * sin(turn)) * wide + (high * stir.x + side * stir.y) * sin(u * 9.4248) * smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
}`,
  world: /* wgsl */`{
  let span = m.ropeB - m.ropeA; let long = max(length(span), 1e-3); let dir = span / long; let side = normalize(cross(dir, select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(dir.y) > 0.96))); let high = cross(side, dir);
  let u = in.position.z; let here = ropeAt(u, m.ropeA, m.ropeB, m.ropeHow, m.ropeStir, side, high); let on = ropeAt(u + 0.01, m.ropeA, m.ropeB, m.ropeHow, m.ropeStir, side, high) - ropeAt(u - 0.01, m.ropeA, m.ropeB, m.ropeHow, m.ropeStir, side, high); let way = normalize(on + dir * 1e-4);
  let s = normalize(cross(way, high + side * 1e-3)); let h = cross(s, way); let wide = max(m.ropeThick, select(0.0, 1.5 * dot(here - g.eye, g.look) / (g.proj[1][1] * g.size.y), g.persp > 0.5)); wn = s * in.position.x + h * in.position.y; w = here + wn * wide; uv = vec2f(in.uv.x, u * long);
}`,
  surface: /* wgsl */`{ let strand = fract(v.uv.x * 3.0 + v.uv.y * 7.0); let fine = smoothstep(0.03, 0.006, spot.perPixel); s.albedo *= mix(0.86, 0.62 + 0.5 * smoothstep(0.0, 0.35, strand) * smoothstep(1.0, 0.65, strand), fine); }`,
}
export class Line {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>; readonly a = new Vector3(); readonly b = new Vector3()
  /** Metres it hangs through; metres its coils reach out, how far they have run, how many radians of them there are. */ readonly how = new Vector4(0, 0, 0, 30); /** How far it quivers just now, upwards and sideways. */ readonly stir = new Vector4()
  constructor(color: Color) {
    const mat = new MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 }); mat.name = 'rope of a hook'; hook(mat, { ...BENDS, uniforms: { ropeA: { value: this.a }, ropeB: { value: this.b }, ropeHow: { value: this.how }, ropeStir: { value: this.stir }, ropeThick: { value: 0.022 } } })
    this.mesh = Object.assign(new Mesh(shape(), mat), { rests: true }); this.mesh.name = 'rope'; this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.noCollide = true; this.mesh.matrixAutoUpdate = false
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose() }
}
