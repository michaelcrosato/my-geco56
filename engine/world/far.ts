// Trees far away as one flat picture each: every shape is photographed from six sides while loading, colours and slopes apart,
// so that the picture takes the light, haze and snow of the moment like the tree itself.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshLambertMaterial, NoBlending, OrthographicCamera, Scene, type Material } from 'three'
import type { Game } from '../game'
import type { Sheet } from '../gpu/pictures'
import { hook, Shader } from '../gpu/shader'
import type { CrowdPart } from './crowd'

const SIDES = 6, cam = new OrthographicCamera()
/** Takes both pictures at once. Where nothing is they stay black and empty: so their smaller copies mix only what is there, and dividing by the last number gives its colour. */
const shot = (map: unknown, cut: number, shaded: boolean) => new Shader({ name: 'tree from one side', side: DoubleSide, blending: NoBlending, uniforms: { tMap: { value: map }, cut: { value: cut } }, flags: { SHADED: shaded }, code: /* wgsl */`#include globals
struct In {
  position: vec3f, normal: vec3f, uv: vec2f,
#if SHADED
  color: vec3f,
#endif
}
struct Vary { uv: vec2f, color: vec3f, n: vec3f }
struct Out { @location(0) color: vec4f, @location(1) slope: vec4f }
@vertex fn corner(in: In) -> Vary {
  var v: Vary; v.uv = in.uv; v.n = in.normal; v.color = vec3f(1); v.clip = g.viewProj * vec4f(in.position, 1);
#if SHADED
  v.color = in.color;
#endif
  return v;
}
@fragment fn paint(v: Vary) -> Out {
  let t = textureSample(tMap, tMapS, v.uv); if (t.a * 1.35 < m.cut) { discard; } var n = normalize(v.n); if (m.cut <= 0.0 && dot(n, g.look) > 0.0) { n = -n; }
  return Out(vec4f(sqrt(t.rgb * v.color), 1), vec4f(vec3f(dot(n, g.toWorld[0].xyz), n.y, -dot(n, g.look)) * 0.5 + 0.5, 1));
}` })
interface Flat { sheets: Sheet[]; part: CrowdPart }
const known = new Map<string, Flat>()

/** The part a crowd draws for the farthest copies of a tree. */
export function flatPicture(g: Game, name: string, parts: CrowdPart[]): CrowdPart {
  const had = known.get(name); if (had) return { geo: had.part.geo.clone(), material: had.part.material }
  let R = 0.5, hi = 1; for (const p of parts) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i++) { R = Math.max(R, Math.hypot(a.getX(i), a.getZ(i))); hi = Math.max(hi, a.getY(i)) } }
  const { pipeline, gpu, quality } = g.render, h = quality.name === 'low' ? 128 : 256, w = Math.max(16, Math.min(h * 1.5, Math.round(h * 2 * R / hi / 16) * 16)), mips = Math.floor(Math.log2(Math.max(w, h))) + 1
  const sheets = ['far tree', 'slopes of a far tree'].map((label) => gpu.pictures.sheet(label, w, h, 'rgba8unorm', { mips, layers: SIDES }))
  const take = sheets[0].again = () => {
    const scene = new Scene(), depth = gpu.pictures.sheet('depth of a far tree', w, h, 'depth32float'); for (const p of parts) { const m = p.material as any, x = new Mesh(p.geo, shot(m.map, m.userData.leaf ? 0.4 : 0, !!p.geo.attributes.color)); x.frustumCulled = false; scene.add(x) }
    cam.left = -R; cam.right = R; cam.top = hi; cam.bottom = 0; cam.near = 0; cam.far = 200; cam.updateProjectionMatrix()
    for (let i = 0; i < SIDES; i++) { const a = i / SIDES * Math.PI * 2; cam.position.set(Math.sin(a) * 100, 0, Math.cos(a) * 100); cam.lookAt(0, 0, 0); pipeline.picture(scene, cam, { w, h, colors: sheets.map((s) => s.faces[i]), fine: [], depth: depth.faces[0], formats: sheets.map((s) => s.made), depthFormat: depth.made, samples: 1 }) }
    for (const s of sheets) gpu.pictures.halve(s.tex); for (const x of scene.children) ((x as Mesh).material as Material).dispose(); depth.dispose()
  }; take()
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array([-R, 0, 0, R, 0, 0, R, hi, 0, -R, hi, 0]), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); geo.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeBoundingSphere(); geo.computeBoundingBox()
  const part = { geo, material: picture(sheets) }; known.set(name, { sheets, part }); return { geo: geo.clone(), material: part.material }
}
/** The card turns to the eye and shows the side of the tree that is nearest to what the eye would see. Half-way between two sides one gives way to the other. */
function picture([tFlat, tSlope]: Sheet[]) {
  const m = new MeshLambertMaterial({ side: DoubleSide, alphaTest: 0.4 }); m.name = 'far tree'; m.alphaToCoverage = true; m.userData.leaf = true
  return hook(m, {
    name: 'far tree', uniforms: { tFlat: { value: tFlat }, tSlope: { value: tSlope } }, flags: { ONE_FACE: 1, CUTS: 1, SIDES, KEEP_SNOW: '0.72', KEEP_WET: '0.35' /* as much as a tree that sways in the wind */ }, vary: 'out: vec3f, @flat side: vec2i, @flat next: f32',
    world: /* wgsl */`
      let at = vec3f(o.a.w, o.b.w, o.c.w); let ex = vec3f(o.a.x, o.b.x, o.c.x); let ey = vec3f(o.a.y, o.b.y, o.c.y); let ez = vec3f(o.a.z, o.b.z, o.c.z); let to = normalize(vec3f(g.eye.x - at.x + 1e-4, 0, g.eye.z - at.z)); let turned = atan2(dot(to, normalize(ex)), dot(to, normalize(ez))) / (2.0 * PI) * $SIDES.0; let i = floor(turned + 0.5); v.out = to;
      v.side = vec2i(wrap2(vec2f(i, i + sign(turned - i)), $SIDES.0)); v.next = 0.5 * smoothstep(0.4, 0.5, abs(turned - i));
      w = at + vec3f(to.z * in.position.x * length(ex), in.position.y * length(ey), -to.x * in.position.x * length(ex));`,
    surface: /* wgsl */`
      var t = textureSample(tFlat, tFlatS, uv, v.side.x); var e = textureSample(tSlope, tSlopeS, uv, v.side.x); let ux = dpdx(uv); let uy = dpdy(uv); if (v.next > 0.0) { t = mix(t, textureSampleGrad(tFlat, tFlatS, uv, v.side.y, ux, uy), v.next); e = mix(e, textureSampleGrad(tSlope, tSlopeS, uv, v.side.y, ux, uy), v.next); }
      let d = vec2f(ux.x, uy.x) * f32(textureDimensions(tFlat).x); var a = t.a * (1.0 + max(0.0, 0.5 * log2(max(dot(d, d), 1e-6))) * 0.3);
#if A2C
      a = clamp((a - 0.4) / max(fwidth(a), 0.05) + 0.5, 0.0, 1.0); if (a < 0.02) { discard; }
#endif
      let c = t.rgb / max(t.a, 0.01); let n = e.xyz / max(e.a, 0.01) * 2.0 - 1.0; s.albedo *= c * c; s.alpha *= a; s.normal = normalize(vec3f(v.out.z, 0, -v.out.x) * n.x + vec3f(0, n.y, 0) + v.out * n.z); spot.flat = s.normal;
      s.leaf = 0.4; s.through = vec3f(1); // from afar a crown lets light through as a whole`,
  })
}
/** @internal frees the pictures of a scene */
export function dropPictures() { for (const f of known.values()) { for (const s of f.sheets) s.dispose(); f.part.material.dispose(); f.part.geo.dispose() } known.clear() }
