import { BufferAttribute, BufferGeometry, Material, Matrix4, Mesh, Object3D, SkinnedMesh, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const cache = new Map<string, BufferGeometry>(), _v = new Vector3()
/** Joins the skinned meshes of a character that share a material into one, so it costs one draw call instead of nine. key names the model and the parts shown. */
export function mergeSkinned(root: Object3D, key: string): boolean {
  const all: SkinnedMesh[] = []; root.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh && m.visible) all.push(m) })
  if (all.length < 2) return false
  const first = all[0], names = first.skeleton.bones.map((b) => b.name).join()
  if (all.some((m) => m.skeleton.bones.map((b) => b.name).join() !== names || Array.isArray(m.material) || m.morphTargetInfluences?.length)) return false
  const groups = new Map<Material, SkinnedMesh[]>(); for (const m of all) { const l = groups.get(m.material as Material); l ? l.push(m) : groups.set(m.material as Material, [m]) }
  const base = new Matrix4().copy(first.skeleton.boneInverses[0]).invert(), made: SkinnedMesh[] = []; let n = 0
  for (const [mat, list] of groups) {
    const id = `${key}#${n++}`; let geo = cache.get(id)
    if (!geo) {
      const parts = list.map((m) => {
        // Compressed models carry their scale in the bind matrices: undo it so that all parts agree with the first.
        const T = new Matrix4().multiplyMatrices(base, m.skeleton.boneInverses[0]).multiply(m.bindMatrix), g = new BufferGeometry(), s = m.geometry, count = s.attributes.position.count
        const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), N = s.attributes.normal, U = s.attributes.uv
        for (let i = 0; i < count; i++) { _v.fromBufferAttribute(s.attributes.position as any, i).applyMatrix4(T).toArray(pos, i * 3); if (N) _v.fromBufferAttribute(N as any, i).transformDirection(T).toArray(nor, i * 3); if (U) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i) } let t = 0; for (let k = 0; k < 4; k++) { si[i * 4 + k] = s.attributes.skinIndex.getComponent(i, k); t += sw[i * 4 + k] = s.attributes.skinWeight.getComponent(i, k) } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= t || 1 }
        g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4))
        if (s.attributes.color) g.setAttribute('color', s.attributes.color)
        g.setIndex(s.index ? Array.from(s.index.array) : Array.from({ length: count }, (_, i) => i)); return g
      })
      if (parts.some((p) => !!p.attributes.color !== !!parts[0].attributes.color)) return false
      geo = mergeGeometries(parts, false) ?? undefined; if (!geo) return false; cache.set(id, geo)
    }
    const m = new SkinnedMesh(geo, mat); m.name = 'body'; m.bind(first.skeleton, new Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; made.push(m)
  }
  // Shared world transform: the bones move it, so where it hangs does not matter as long as it is under the root.
  for (const m of all) m.removeFromParent()
  for (const m of made) root.add(m)
  return true
}
void Mesh
