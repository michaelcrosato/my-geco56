// A low wall of light on the rim of a round mark, for whoever looks at it from eye level: there the ground lies flat, and grass hides what is painted on it.
import { CustomBlending, CylinderGeometry, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, type Color } from 'three'
import { Shader } from '../../gpu/shader'

const VEIL = /* wgsl */`#include object, air
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec3f, y: f32 }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.at = place(o, in.position); v.y = in.position.y; v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let a = pow(1.0 - v.y, 1.7) * (0.72 + 0.1 * sin(g.time * 5.0)) * m.k * smoothstep(0.8, 3.0, distance(g.eye, v.at)) * (1.0 - airAmount(v.at, g.eye)); return vec4f(m.color * g.white * a, a * 0.85);
}`
let shape: CylinderGeometry | undefined
/** color and k, how strongly it shines, are read with every picture. Its middle stands on the ground, one metre of it is one radius. */
export function veil(color: Color, k: { value: number }): Mesh {
  shape ??= new CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0) as CylinderGeometry
  const m = new Mesh(shape, new Shader({ name: 'veil of a mark', code: VEIL, uniforms: { color: { value: color }, k }, side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }))
  m.name = 'veil of a mark'; m.renderOrder = 6; m.frustumCulled = false; m.userData.noCollide = true; return m
}
