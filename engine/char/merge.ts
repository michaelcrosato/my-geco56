import { AddEquation, BufferAttribute, BufferGeometry, Color, type ColorRepresentation, CustomBlending, GreaterDepth, Material, Matrix4, Mesh, MeshBasicMaterial, NotEqualStencilFunc, OneFactor, OneMinusSrcAlphaFactor, ReplaceStencilOp, SrcAlphaFactor, ZeroFactor, Object3D, SkinnedMesh, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const cache = new Map<string, BufferGeometry>(), _v = new Vector3()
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
    const id = `${key}#${n++}`; let geo = cache.get(id)
    if (!geo) {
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
      geo = mergeGeometries(parts, false) ?? undefined; if (!geo) return false; geo.userData = { ...list.find((m) => m.geometry.userData.regions)?.geometry.userData }; cache.set(id, geo)
    }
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
    let g = cache.get(k); if (!g) { g = new BufferGeometry(); for (const [a, v] of Object.entries(s.attributes)) g.setAttribute(a, v); g.setIndex(s.index); g.userData = s.userData; const c = s.attributes.color, out = new Float32Array(reg.count * 3), by = names.map((x) => want.find(([r]) => r === x)?.[1]); for (let i = 0; i < reg.count; i++) { const f = by[reg.getX(i)]; for (let j = 0; j < 3; j++) out[i * 3 + j] = (c ? c.getComponent(i, j) : 1) * (f ? f[j] : 1) } g.setAttribute('color', new BufferAttribute(out, 3)); cache.set(k, g) }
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
  const id = key + '|shadow'; let geo = cache.get(id)
  if (!geo) {
    let n = 0, k = 0; for (const m of all) { n += m.geometry.attributes.position.count; k += m.geometry.index?.count ?? m.geometry.attributes.position.count }
    const pos = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), index = new Uint32Array(k); let v = 0, i = 0
    for (const m of all) {
      const a = m.geometry.attributes, ix = m.geometry.index, c = a.position.count
      for (let j = 0; j < c; j++) { _v.fromBufferAttribute(a.position as any, j).applyMatrix4(m.bindMatrix).toArray(pos, (v + j) * 3); for (let q = 0; q < 4; q++) { si[(v + j) * 4 + q] = a.skinIndex.getComponent(j, q); sw[(v + j) * 4 + q] = a.skinWeight.getComponent(j, q) } }
      for (let j = 0; j < (ix?.count ?? c); j++) index[i++] = v + (ix ? ix.getX(j) : j); v += c
    }
    geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('skinIndex', new BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new BufferAttribute(sw, 4)); geo.setIndex(new BufferAttribute(index, 1)); cache.set(id, geo)
  }
  const m = new SkinnedMesh(geo, unseen); m.name = 'shade'; m.bind(all[0].skeleton, new Matrix4()); m.layers.set(1); m.castShadow = true; m.frustumCulled = false; m.userData.noRoof = m.userData.noCollide = true
  for (const x of all) x.castShadow = false
  return m
}

/** Paints where something solid stands before a body, and nowhere else. Veil says how strongly. */
export function hiddenMaterial() { const mat = new MeshBasicMaterial({ opacity: 0, depthFunc: GreaterDepth, depthWrite: false, fog: false, stencilWrite: true, stencilRef: 1, stencilFunc: NotEqualStencilFunc, stencilZPass: ReplaceStencilOp, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }); mat.name = 'hidden'; return mat }
/** The same for models without a skeleton: gives every mesh in it a twin that shows only behind walls. Returns the twins, which share a material. */
export function hiddenTwins(root: Object3D): Mesh[] {
  const mat = hiddenMaterial(), out: Mesh[] = [], all: Mesh[] = []; root.traverse((x) => { const m = x as Mesh; if (m.isMesh && !(m as any).isSkinnedMesh && !(m.material as Material).transparent) all.push(m) })
  for (const m of all) { m.renderOrder = 2; const t = new Mesh(m.geometry, mat); t.name = 'hidden'; t.renderOrder = 1; t.userData.noCollide = t.userData.noRoof = true; m.add(t); out.push(t) } return out
}
/**
 * The same plain body once more, drawn only where something solid stands before it: from above, walls and doorways would swallow the
 * hero. It is drawn after the world and before the body itself (render orders 1 and 2), so that the body never shines through itself.
 */
export function hiddenBody(shade: SkinnedMesh): SkinnedMesh {
  const m = new SkinnedMesh(shade.geometry, hiddenMaterial()); m.name = 'hidden'; m.bind(shade.skeleton, new Matrix4()); m.frustumCulled = false; m.renderOrder = 1; m.userData.noRoof = m.userData.noCollide = true; return m
}
/** Shows such bodies this strongly, or not at all. */
export function showHidden(list: Mesh[], k: number, color: ColorRepresentation) { for (const t of list) t.visible = k > 0; if (k > 0 && list[0]) { const m = list[0].material as MeshBasicMaterial; m.opacity = k; m.color.set(color) } }
