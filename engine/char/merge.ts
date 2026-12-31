import { BufferAttribute, BufferGeometry, Uint16BufferAttribute, Color, DoubleSide, type ColorRepresentation, Material, Matrix4, Mesh, MeshBasicMaterial, Object3D, SkinnedMesh, Vector3, Vector4 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { flat, full } from '../core/flat'
import { Kept } from '../core/kept'
import { Shader } from '../gpu/shader'
import { GLASS } from '../render/pipeline'
import { part } from '../gpu/wgsl'
/** Joined bodies, by the name of the model and of what is shown of it. */ const joined = new Kept<BufferGeometry | null>(400, 'skin', (g) => g && flat(g), (x) => x && full(x))
const cache = new Map<string, BufferGeometry>(), _v = new Vector3(), _c = new Color()
/** Share the original attributes between outfits. Only the influences
 * which move onto additional bones need their own index buffer. */
export function reskin(source: BufferGeometry) {
  const geometry = new BufferGeometry(), old = source.attributes.skinIndex
  const skin = new Uint16BufferAttribute(4 * old.count, 4)
  geometry.name = source.name
  geometry.setDrawRange(source.drawRange.start, source.drawRange.count)
  for (const g of source.groups) geometry.addGroup(g.start, g.count, g.materialIndex)
  for (const [key, attribute] of Object.entries(source.attributes)) geometry.setAttribute(key, attribute)
  for (let i = 0; i < old.count; i++) for (let j = 0; j < 4; j++) skin.setComponent(i, j, old.getComponent(i, j))
  geometry.setAttribute('skinIndex', skin)
  geometry.setIndex(source.index)
  geometry.userData = source.userData
  return { geometry, skin }
}

/** Joins the skinned meshes of a character that share a material into one, so it costs one draw call instead of nine. key names the model and the parts shown. */
export function mergeSkinned(root: Object3D, key: string): boolean {
  const all: SkinnedMesh[] = []; root.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh && m.visible) all.push(m) })
  if (all.length < 2) return false
  const first = all[0], names = first.skeleton.bones.map((b) => b.name).join()
  if (all.some((m) => m.skeleton.bones.map((b) => b.name).join() !== names || Array.isArray(m.material) || m.morphTargetInfluences?.length)) return false
  const groups = new Map<Material, SkinnedMesh[]>(); for (const m of all) { const l = groups.get(m.material as Material); l ? l.push(m) : groups.set(m.material as Material, [m]) }
  // One skeleton for all meshes, so that the bones go to the graphics card once.
  if (groups.size === all.length) { for (const m of all) if (m !== first && m.skeleton.boneInverses.every((b, i) => b.elements.every((v, k) => Math.abs(v - first.skeleton.boneInverses[i].elements[k]) < 1e-6))) m.bind(first.skeleton, m.bindMatrix); return false }
  const base = new Matrix4().copy(first.skeleton.boneInverses[0]).invert(), made: SkinnedMesh[] = []; let n = 0
  for (const [mat, list] of groups) {
    const geo = joined.get(`${key}#${n++}`, () => {
      const colored = list.some((m) => m.geometry.attributes.color), regions = list.some((m) => m.geometry.attributes._region), parts = list.map((m) => {
        // Compressed models carry their scale in the bind matrices: undo it so that all parts agree with the first.
        const T = new Matrix4().multiplyMatrices(base, m.skeleton.boneInverses[0]).multiply(m.bindMatrix), g = new BufferGeometry(), s = m.geometry, count = s.attributes.position.count
        const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), N = s.attributes.normal, U = s.attributes.uv
        for (let i = 0; i < count; i++) { _v.fromBufferAttribute(s.attributes.position as any, i).applyMatrix4(T).toArray(pos, i * 3); if (N) _v.fromBufferAttribute(N as any, i).transformDirection(T).toArray(nor, i * 3); if (U) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i) } let t = 0; for (let k = 0; k < 4; k++) { si[i * 4 + k] = s.attributes.skinIndex.getComponent(i, k); t += sw[i * 4 + k] = s.attributes.skinWeight.getComponent(i, k) } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= t || 1 }
        g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4))
        if (colored) g.setAttribute('color', s.attributes.color ?? new BufferAttribute(new Float32Array(count * 3).fill(1), 3))
        if (regions) { const r = new Uint8Array(count), a = s.attributes._region; if (a) for (let i = 0; i < count; i++) r[i] = a.getX(i); g.setAttribute('_region', new BufferAttribute(r, 1)) }
        g.setIndex(s.index ? Array.from(s.index.array) : Array.from({ length: count }, (_, i) => i)); return g
      })
      const geo = mergeGeometries(parts, false) ?? null; if (geo) geo.userData = { ...list.find((m) => m.geometry.userData.regions)?.geometry.userData }; return geo
    }); if (!geo) return false
    const m = new SkinnedMesh(geo, mat); m.name = 'body'; m.bind(first.skeleton, new Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; made.push(m)
  }
  // Shared world transform: the bones move it, so where it hangs does not matter as long as it is under the root.
  for (const m of all) m.removeFromParent()
  for (const m of made) root.add(m)
  return true
}
/** Gives parts of a body other colours: { top: '#336', hair: 'black' }. was: the colours it has now, from the catalogue. */
export function recolor(root: Object3D, key: string, colors: Record<string, ColorRepresentation>, was: Record<string, string>) {
  const want = Object.entries(colors).map(([r, c]) => { const a = new Color(was[r]), b = new Color(c as any); return [r, [b.r / Math.max(a.r, 0.004), b.g / Math.max(a.g, 0.004), b.b / Math.max(a.b, 0.004)]] as const }), id = key + JSON.stringify(colors); let n = 0
  root.traverse((o) => {
    const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return; const s = m.geometry, reg = s.attributes._region, names: string[] | undefined = s.userData.regions, k = `${id}#${n++}`; if (!reg || !names) return
    let g = cache.get(k); if (!g) { g = new BufferGeometry(); for (const [a, v] of Object.entries(s.attributes)) g.setAttribute(a, v); g.setIndex(s.index); g.userData = s.userData; const c = s.attributes.color, n = c?.itemSize ?? 3, out = new Float32Array(reg.count * n), by = names.map((x) => want.find(([r]) => r === x)?.[1]); for (let i = 0; i < reg.count; i++) { const f = by[reg.getX(i)]; for (let j = 0; j < n; j++) out[i * n + j] = (c ? c.getComponent(i, j) : 1) * (f && j < 3 ? f[j] : 1) } g.setAttribute('color', new BufferAttribute(out, n)); cache.set(k, g) }
    m.geometry = g
  })
}

const unseen = new MeshBasicMaterial(); unseen.name = 'shadow'
/**
 * One plain body for a whole level of detail that is only drawn into shadow maps (layer 1), so that a person casts a shadow with
 * one draw call, however many surfaces they wear. Null when the parts do not hang on one skeleton; then they cast it themselves.
 */
export function shadowBody(box: Object3D, key: string): SkinnedMesh | null {
  const all: SkinnedMesh[] = []; box.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) all.push(o as SkinnedMesh) })
  if (!all.length || all.some((m) => m.skeleton !== all[0].skeleton || m.morphTargetInfluences?.length)) return null
  const geo = all.length === 1 && all[0].geometry.userData.whole ? all[0].geometry /* one that is a whole body already casts its own shadow, also when it is filled in later */ : joined.get(`${key}|shadow`, () => {
    let n = 0, k = 0; for (const m of all) { n += m.geometry.attributes.position.count; k += m.geometry.index?.count ?? m.geometry.attributes.position.count }
    const pos = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), index = new Uint32Array(k); let v = 0, i = 0
    for (const m of all) {
      const a = m.geometry.attributes, ix = m.geometry.index, c = a.position.count
      for (let j = 0; j < c; j++) { _v.fromBufferAttribute(a.position as any, j).applyMatrix4(m.bindMatrix).toArray(pos, (v + j) * 3); for (let q = 0; q < 4; q++) { si[(v + j) * 4 + q] = a.skinIndex.getComponent(j, q); sw[(v + j) * 4 + q] = a.skinWeight.getComponent(j, q) } }
      for (let j = 0; j < (ix?.count ?? c); j++) index[i++] = v + (ix ? ix.getX(j) : j); v += c
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('skinIndex', new BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new BufferAttribute(sw, 4)); geo.setIndex(new BufferAttribute(index, 1)); return geo
  })!
  const m = new SkinnedMesh(geo, unseen); m.name = 'shade'; m.bind(all[0].skeleton, new Matrix4()); m.layers.set(1); m.castShadow = true; m.frustumCulled = false; m.userData.noRoof = m.userData.noCollide = true
  for (const x of all) x.castShadow = false
  return m
}

part('body', /* wgsl */`
#include limbs
struct In {
  position: vec3f,
#if NORMAL
  normal: vec3f,
#endif
#if SKIN || BATCH
  skinIndex: vec4u,
  skinWeight: vec4f,
#endif
  slot: u32,
}
struct Body { at: vec3f, n: vec3f }
/// Where a corner of a body is in the world and where it faces, whatever moves it: the bones of a character, those of a creature, or nothing.
fn bodyAt(in: In, o: Obj) -> Body {
#if NORMAL
  let n = in.normal;
#else
  let n = vec3f(0, 1, 0);
#endif
#if BATCH
  let l = limb(u32(o.more.y), in.skinIndex, in.skinWeight); return Body(place(o, moved(l, in.position)), face(o, turned(l, n)));
#elif SKIN
  let q = vec4f(in.position, 1); var a = vec4f(0); var b = vec4f(0); var c = vec4f(0); for (var i = 0; i < 4; i++) { let k = u32(o.more.y) + in.skinIndex[i] * 3u; let t = in.skinWeight[i]; a += bone(k) * t; b += bone(k + 1u) * t; c += bone(k + 2u) * t; }
  return Body(vec3f(dot(a, q), dot(b, q), dot(c, q)), vec3f(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)));
#else
  return Body(place(o, in.position), face(o, n));
#endif
}
`)
const DEPTH = new Shader({ name: 'depth of a body', code: `#include body\nstruct Vary {}\n@vertex fn corner(in: In) -> Vary { return Vary(g.viewProj * vec4f(bodyAt(in, thing(in.slot)).at, 1)); }` })
/** For the material of bodies one looks through: only their nearest side is seen, be it the inside of a sleeve, and not the far arm through the chest. Their shader asks outermost(v.clip). */
export function seeThrough(m: Shader): Shader { m.userData.glass = DEPTH; m.side = DoubleSide; return m }
/**
 * A body behind something solid, as a pale shape with a clear outline: from above, walls and doorways would swallow the hero. It is there only where something stands before the body, and the body
 * never shines through itself. What it wears as mesh.paint.tint is its colour and how strongly it shows.
 */
export const HIDDEN = seeThrough(new Shader({ name: 'hidden', transparent: true, depthWrite: false, depthTest: false, uniforms: { glassDepth: GLASS }, code: /* wgsl */`
#include body, glass, maths
struct Vary { @flat look: vec4f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); return Vary(g.viewProj * vec4f(bodyAt(in, o).at, 1), o.tint); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  if (!outermost(v.clip) || behindDepth(screenUv(v.clip)) > metresAt(v.clip.z, screenUv(v.clip)) - 0.05) { discard; }
  let wide = max(1.0, g.size.y / 600.0); var bare = 0.0; for (var i = 0; i < 8; i++) { let a = f32(i) * PI / 4.0; bare += step(1.0, glassAt(vec2i(v.clip.xy + vec2f(cos(a), sin(a)) * wide))); }
  return vec4f(v.look.rgb, min(1.0, v.look.a * (0.8 + 2.2 * smoothstep(0.0, 4.0, bare))));
}` }))
/** Such a twin of a mesh. */
export function hiddenTwin(m: Mesh | SkinnedMesh): Mesh {
  let t: Mesh; if ('skeleton' in m) { const s = new SkinnedMesh(m.geometry, HIDDEN); s.bind(m.skeleton, m.bindMatrix); t = s } else t = new Mesh(m.geometry, HIDDEN)
  t.name = 'hidden'; t.renderOrder = -1; t.frustumCulled = false; t.userData.noRoof = t.userData.noCollide = true; (t as any).paint = { tint: new Vector4() }; return t
}
/** For models without a skeleton: every mesh gets one. */
export function hiddenTwins(root: Object3D): Mesh[] { const all: Mesh[] = []; root.traverse((x) => { const m = x as Mesh; if (m.isMesh && !(m as any).isSkinnedMesh && !(m.material as Material).transparent) all.push(m) }); return all.map((m) => { const t = hiddenTwin(m); m.add(t); return t }) }
/** For characters: one for the plain body that casts their shadow. */
export const hiddenBody = (shade: SkinnedMesh) => hiddenTwin(shade) as SkinnedMesh
/** Shows them this strongly, or not at all. */
export function showHidden(list: Mesh[], k: number, color: ColorRepresentation) { _c.set(color); for (const t of list) { t.visible = k > 0; ((t as any).paint.tint as Vector4).set(_c.r, _c.g, _c.b, k) } }
