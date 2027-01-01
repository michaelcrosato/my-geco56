// Trees far away as one flat picture each: every shape is photographed from eight sides, from the ground and from above, colours and slopes apart, so that the picture takes the light, haze and snow of the moment
// like the tree itself. That is done behind the first picture of a scene, one kind at a time: until then the tree stands there as it is.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshLambertMaterial, NoBlending, OrthographicCamera, Scene, Vector2, Vector3, Vector4, type Material } from 'three'
import { listOf, orderOf } from '../core/corners'
import { Kept } from '../core/kept'
import type { Game } from '../game'
import type { Sheet } from '../gpu/pictures'
import { hook, Shader } from '../gpu/shader'
import type { CrowdPart } from './crowd'

const SIDES = 8, /** From so high it is seen, as an angle: from the ground, and from above. */ LIFT = 0.75, cam = new OrthographicCamera()
/** A crown keeps the light from itself. The room it takes up is cut into cells: how many leaves lie in each, and what they leave of the light that comes from above, from straight up and from five sides. openTo() below reads them again, by the same numbers. */
const CELLS = [12, 14, 12], ABOVE = [[0, 1, 0], ...Array.from({ length: 5 }, (_, i) => [Math.sin(i * 1.2566) * 0.7, 0.7, Math.cos(i * 1.2566) * 0.7])]
function lightIn(name: string, parts: CrowdPart[], R: number, high: number) {
  const [a, b, c] = CELLS, cell = new Vector3(2 * R / a, high / b, 2 * R / c), open = crowns.get(`${name} ${R} ${high}`, () => opened(parts, cell)), list = Array.from({ length: open.length / 4 }, (_, i) => new Vector4().fromArray(open, i * 4)); return { open: { value: list }, cell: { value: cell } }
}
/** How much light gets into each cell. */ const crowns = new Kept<Float32Array>(99, 'crown')
function opened(parts: CrowdPart[], cell: Vector3) {
  const [a, b, c] = CELLS, full = new Float32Array(a * b * c), open = new Float32Array(full.length), in_ = (x: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(x)))
  for (const { geo } of parts) for (let i = 0, P = listOf(geo.attributes.position, 3), I = orderOf(geo); i + 2 < I.length; i += 3) {
    const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3, px = P[p], py = P[p + 1], pz = P[p + 2], qx = P[q], qy = P[q + 1], qz = P[q + 2], rx = P[r], ry = P[r + 1], rz = P[r + 2], x = in_((px + qx + rx) / 3 / cell.x + a / 2, a), y = in_((py + qy + ry) / 3 / cell.y, b), z = in_((pz + qz + rz) / 3 / cell.z + c / 2, c)
    const ux = qx - px, uy = qy - py, uz = qz - pz, vx = rx - px, vy = ry - py, vz = rz - pz, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; full[x + a * (y + b * z)] += Math.sqrt(nx * nx + ny * ny + nz * nz) * 0.15 // half of each triangle is leaf, and turned any way it stops half as much light
  }
  const step = Math.min(cell.x, cell.y, cell.z), much = step / (cell.x * cell.y * cell.z), ways = ABOVE.map(([u, v, w]) => Int32Array.from(Array.from({ length: Math.ceil(b * cell.y / step / 0.7) + 1 /* by then it is above */ }, (_, k) => [u * ++k * step / cell.x, v * k * step / cell.y, w * k * step / cell.z]).flat(), (x) => Math.floor(x + 0.5)) /* from the middle of any cell, so many cells further */); for (let z = 0, j = 0; z < c; z++) for (let y = 0; y < b; y++) for (let x = 0; x < a; x++, j++) {
    let sum = 0; for (const go of ways) { let t = 0; for (let k = 0; k < go.length; k += 3) { const X = x + go[k], Y = y + go[k + 1], Z = z + go[k + 2]; if (X < 0 || X >= a || Y >= b || Z < 0 || Z >= c) break; t += full[X + a * (Y + b * Z)] } sum += Math.exp(-t * much) } open[j] = sum / ABOVE.length
  } return open
}
/** Takes both pictures at once: colours, and behind the slopes how much light gets there. Where nothing is they stay black and empty: so their smaller copies mix only what is there, and dividing by the last number of the colours gives it. grown: it has the leaves of flora.ts. */
const shot = (m: any, grown: unknown, shaded: boolean, light: ReturnType<typeof lightIn>) => new Shader({ name: 'tree from one side', side: DoubleSide, blending: NoBlending, uniforms: { tMap: { value: grown ?? m.map }, cut: { value: m.userData.leaf ? 0.4 : 0 }, ...light }, flags: { SHADED: shaded, GROWN: !!grown }, code: /* wgsl */`#include globals
struct In { position: vec3f, normal: vec3f,
#if GROWN
  aPic: vec4f,
#else
  uv: vec2f,
#endif
#if SHADED
  color: vec3f,
#endif
}
struct Vary { pic: vec4f, color: vec3f, n: vec3f, at: vec3f, open: f32 }
fn openTo(p: vec3f) -> f32 {
  let q = clamp(p / m.cell + vec3f(5.5, -0.5, 5.5), vec3f(0), vec3f(10.99, 12.99, 10.99)); let i = vec3u(q); let f = q - vec3f(i); var sum = 0.0;
  for (var k = 0u; k < 8u; k++) { let d = vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u); let c = i + d; let j = c.x + 12u * (c.y + 14u * c.z); let w = mix(1.0 - f, f, vec3f(d)); sum += m.open[j >> 2u][j & 3u] * w.x * w.y * w.z; } return sum;
}
struct Out { @location(0) color: vec4f, @location(1) slope: vec4f }
@vertex fn corner(in: In) -> Vary {
  var v: Vary; v.n = in.normal; v.color = vec3f(1); v.at = in.position; v.open = openTo(in.position); v.clip = g.viewProj * vec4f(in.position, 1);
#if GROWN
  v.pic = in.aPic;
#else
  v.pic = vec4f(in.uv, 0, 0);
#endif
#if SHADED
  v.color = in.color;
#endif
  return v;
}
@fragment fn paint(v: Vary) -> Out {
  var n = normalize(v.n);
#if GROWN
  let t = textureSample(tMap, tMapS, v.pic.xy, i32(v.pic.z + 0.5)); let edge = abs(dot(normalize(cross(dpdx(v.at), dpdy(v.at))), g.look)); if (t.g < 0.45 || (v.pic.w > 0.9 && edge < 0.2)) { discard; } // see PLANT in flora.ts
  if (v.pic.w < 0.2 && dot(n, g.look) > 0.0) { n = -n; } let light = t.r / 0.55; let c = v.color * mix(light, light * light, 0.35);
#else
  let t = textureSample(tMap, tMapS, v.pic.xy); if (t.a * 1.35 < m.cut) { discard; } if (m.cut <= 0.0 && dot(n, g.look) > 0.0) { n = -n; } let c = t.rgb * v.color;
#endif
  return Out(vec4f(sqrt(c), 1), vec4f(vec3f(dot(n, g.toWorld[0].xyz), dot(n, g.toWorld[1].xyz), -dot(n, g.look)) * 0.5 + 0.5, v.open));
}` })
/** So many pixels high a photo is: that of a tree which came as a model, or one that grew in flora.ts. */
const high = (quality: { name: string }, grown: boolean) => (quality.name === 'low' ? 128 : 256) / (grown ? 2 : 1)
/** So far off the trees of a large land begin to go down into the colour of its woods, and there they are gone. One for all of them, for the quality of the picture may change in the middle of play. */
export const ENDS = { value: new Vector2(1, 1) }
/** From so many metres on a tree of this radius that grew here is no higher in the picture than its photo. (Seen through a lens of 60 degrees in a picture 1080 pixels high: see offAt() in render/stand.ts.) */
export const flatFrom = (quality: { name: string; rough: [number, number] }, radius: number) => radius * 2048 / high(quality, true) * quality.rough[0]
interface Flat { sheets: Sheet[]; part: CrowdPart; /** Takes its photos; false if some shader was not there yet. */ take: (loose: boolean) => boolean; taken: boolean; /** Is the shader there as well that shows them? */ shown: boolean }
const known = new Map<string, Flat>()

/** The part a crowd draws for the farthest copies of a tree. leaves: the pictures on it, if it grew in flora.ts. */
export function flatPicture(g: Game, name: string, parts: CrowdPart[], leaves?: unknown, ends?: typeof ENDS): CrowdPart {
  const had = known.get(name); if (had) return { ...had.part, geo: had.part.geo.clone() }
  let R = 0.5, hi = 1; for (const p of parts) { const a = listOf(p.geo.attributes.position, 3); for (let i = 0; i < a.length; i += 3) { R = Math.max(R, Math.hypot(a[i], a[i + 2])); hi = Math.max(hi, a[i + 1]) } }
  // The same frame for all of them: as high as the tree looks from above, where its width counts as well.
  const { pipeline, gpu, quality } = g.render, half = hi / 2, H = Math.max(half, half * Math.cos(LIFT) + R * Math.sin(LIFT)), h = high(quality, !!leaves), w = Math.max(16, Math.min(h * 1.5, Math.round(h * R / H / 16) * 16)), mips = Math.floor(Math.log2(Math.max(w, h))) + 1
  const sheets = ['far tree', 'slopes of a far tree'].map((label) => gpu.pictures.sheet(label, w, h, 'rgba8unorm', { mips, layers: SIDES * 2, storage: true })); gpu.halvers('rgba8unorm stack')
  let light: ReturnType<typeof lightIn> | undefined; const take = (loose: boolean) => {
    light ??= lightIn(`${name} ${quality.name === 'low'}`, parts, R, hi); const scene = new Scene(), depth = gpu.pictures.sheet('depth of a far tree', w, h, 'depth32float'); let all = true; for (const p of parts) { const x = new Mesh(p.geo, shot(p.material, leaves, !!p.geo.attributes.color, light!)); x.frustumCulled = false; scene.add(x) }
    cam.left = -R; cam.right = R; cam.top = H; cam.bottom = -H; cam.near = 0; cam.far = 200; cam.updateProjectionMatrix()
    for (let i = 0; all && i < SIDES * 2; i++) { const a = i / SIDES * Math.PI * 2, up = i < SIDES ? 0 : LIFT; cam.position.set(Math.sin(a) * Math.cos(up) * 100, half + Math.sin(up) * 100, Math.cos(a) * Math.cos(up) * 100); cam.lookAt(0, half, 0); all = pipeline.picture(scene, cam, { w, h, colors: sheets.map((s) => s.faces[i]), fine: [], depth: depth.faces[0], formats: sheets.map((s) => s.made), depthFormat: depth.made, samples: 1 }, { loose }) }
    if (all) { light = undefined; for (const s of sheets) gpu.pictures.halve(s.tex) } for (const x of scene.children) ((x as Mesh).material as Material).dispose(); depth.dispose(); return all
  }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array([-R, -H, 0, R, -H, 0, R, H, 0, -R, H, 0]), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); geo.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeBoundingSphere(); geo.computeBoundingBox()
  const f: Flat = { sheets, take, taken: false, shown: false, part: { geo, material: picture(sheets, half, R, !!leaves, ends), ready: () => f.shown } }; known.set(name, f); (sheets[0].again = () => { f.taken = f.shown = g.tool.hold ? take(false) : false })(); return { ...f.part, geo: geo.clone() }
}
/** @internal Takes the photos of one more kind of tree, if there is one without. Behind the curtain of a scene to play in, of all of them: else each would hold up one of its first pictures. */
export function develop(g: Game) {
  for (const f of known.values()) if (!f.taken) { if (!(f.taken = f.take(true))) return; const m = new Mesh(f.part.geo, f.part.material); m.receiveShadow = true; void g.render.pipeline.foresee([m], cam, true).then(() => { f.shown = f.taken }); if (!g.render.gpu.hurry || g.sceneName === 'title') return }
}
/** The card turns to the eye and shows the side of the tree that is nearest to what the eye would see. Half-way between two sides one gives way to the other. half: so high its middle stands. R: how wide it is. */
function picture([tFlat, tSlope]: Sheet[], half: number, R: number, grown: boolean, ends?: typeof ENDS) {
  const m = new MeshLambertMaterial({ side: DoubleSide, alphaTest: 0.4 }); m.name = 'far tree'; m.alphaToCoverage = true; m.userData.leaf = true
  return hook(m, {
    name: 'far tree', uniforms: { tFlat: { value: tFlat }, tSlope: { value: tSlope }, half: { value: half }, wide: { value: R }, ...(ends ? { ends } : {}) }, flags: { ENDS: !!ends, ONE_FACE: 1, CUTS: 1, GROWN: grown, SIDES, LIFT: LIFT.toFixed(2), KEEP_SNOW: '0.72', KEEP_WET: '0.35' /* as much as a tree that sways in the wind */ }, vary: 'out: vec3f, up: vec3f, @flat side: vec2i, @flat next: f32, @flat clear: f32', defs: '#include leaving, season\nvar<private> open: f32;',
    world: /* wgsl */`
      let ex = vec3f(o.a.x, o.b.x, o.c.x); let ey = vec3f(o.a.y, o.b.y, o.c.y); let ez = vec3f(o.a.z, o.b.z, o.c.z); let mid = vec3f(o.a.w, o.b.w, o.c.w) + ey * m.half; let way = g.eye - mid + vec3f(1e-4, 0, 0); let to = normalize(vec3f(way.x, 0, way.z)); let high = atan2(way.y, length(way.xz)); let turned = atan2(dot(to, normalize(ex)), dot(to, normalize(ez))) / (2.0 * PI) * $SIDES.0; let i = floor(turned + 0.5);
      let row = step(0.5, high / $LIFT); let near = i32(wrap(i, $SIDES.0)); let above = 0.5 * smoothstep(0.12, 0.0, abs(high / $LIFT - 0.5)); let beside = 0.5 * smoothstep(0.4, 0.5, abs(turned - i)); v.next = max(above, beside);
      v.side = vec2i(near + i32(row) * $SIDES, select(i32(wrap(i + sign(turned - i), $SIDES.0)) + i32(row) * $SIDES, near + i32(1.0 - row) * $SIDES, above > beside)); let tilt = row * $LIFT; v.out = to * cos(tilt) + vec3f(0, sin(tilt), 0); v.up = vec3f(0, cos(tilt), 0) - to * sin(tilt); v.clear = m.wide * length(ex) * 1.3;
      let tip = clamp(high, -0.5, 1.5); w = mid + vec3f(to.z, 0, -to.x) * in.position.x * length(ex) + (vec3f(0, cos(tip), 0) - to * sin(tip)) * in.position.y * length(vec2f(length(ey) * cos(tip), length(ex) * sin(tip)));
#if ENDS
      { let foot = vec3f(o.a.w, o.b.w, o.c.w); w = foot + (w - foot) * smoothstep(m.ends.y, m.ends.x, distance(g.eye, foot) * 1.7320508 / g.proj[1][1]); }
#endif`,
    surface: /* wgsl */`
      var t = textureSample(tFlat, tFlatS, uv, v.side.x); var e = textureSample(tSlope, tSlopeS, uv, v.side.x); let ux = dpdx(uv); let uy = dpdy(uv); if (v.next > 0.0) { t = mix(t, textureSampleGrad(tFlat, tFlatS, uv, v.side.y, ux, uy), v.next); e = mix(e, textureSampleGrad(tSlope, tSlopeS, uv, v.side.y, ux, uy), v.next); }
      let d = vec2f(ux.x, uy.x) * f32(textureDimensions(tFlat).x); var a = t.a * (1.0 + max(0.0, 0.5 * log2(max(dot(d, d), 1e-6))) * 0.3);
#if VEIL // of the photo of a tree the foot stays: that is its trunk
      let left = leavesLeft(v.id, v.at); a *= max(left.a * (1.0 - 0.5 * bud), smoothstep(0.62, 0.7, uv.y) * smoothstep(0.12, 0.05, abs(uv.x - 0.5))); s.glow += left.rgb;
#endif
#if A2C
      a = clamp((a - 0.4) / max(fwidth(a), 0.05) + 0.5, 0.0, 1.0); if (a < 0.02) { discard; }
#endif
      let c = t.rgb / max(t.a, 0.01); let n = e.xyz / max(t.a, 0.01) * 2.0 - 1.0; open = e.a / max(t.a, 0.01); s.albedo *= c * c;
#if SEASON && GROWN
      s.albedo = seasoned(s.albedo, fract(f32(v.id) * 0.61803));
#endif
      s.alpha *= a; s.normal = normalize(cross(v.up, v.out) * n.x + v.up * n.y + v.out * n.z); spot.flat = s.normal;
      spot.shadeAt += g.sunDir * v.clear; // its own crown shades it by how it is turned to the sun: only what stands before that throws a shadow on it
#if GROWN
      s.leaf = 0.4 + 0.4 * smoothstep(-0.2, 0.6, dot(s.normal, g.sunDir)); /* less light comes through where the crown shades itself */ s.through = mix(vec3f(1.05), vec3f(1.15, 1.09, 0.73), smoothstep(0.0, 0.12, s.albedo.g - s.albedo.b));
#else
      s.leaf = 0.4; s.through = vec3f(1); // from afar a crown lets light through as a whole
#endif`,
    ready: 's.albedo *= 0.35 + 0.85 * open;', // also what snow lies on it
  })
}
/** @internal frees the pictures of a scene */
export function dropPictures() { for (const f of known.values()) { for (const s of f.sheets) s.dispose(); f.part.material.dispose(); f.part.geo.dispose() } known.clear() }
