// Shapes as plain numbers, as the browser keeps them between visits, and back: see visits.ts.
import { Box3, BufferAttribute, BufferGeometry, Float16BufferAttribute, Sphere, Vector3 } from 'three'

export interface Flat { at: [name: string, array: any, size: number, whole: boolean, half: boolean][]; index: any; groups: { start: number; count: number; materialIndex?: number }[]; ball?: number[]; box?: number[]; data: Record<string, any> }
/** Nothing as long as something in it is still on its way (see render/late.ts), or if it is no plain shape. */
export function flat(g: BufferGeometry): Flat | undefined {
  const at: Flat['at'] = []; for (const [k, a] of Object.entries(g.attributes) as [string, any][]) { if (a.late && !a.there || a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute) return; at.push([k, a.array, a.itemSize, a.normalized, !!a.isFloat16BufferAttribute]) } if (Object.keys(g.morphAttributes).length) return
  const s = g.boundingSphere, b = g.boundingBox; return { at, index: g.index?.array ?? null, groups: g.groups, ball: s ? [...s.center.toArray(), s.radius] : undefined, box: b ? [...b.min.toArray(), ...b.max.toArray()] : undefined, data: g.userData }
}
export function full(f: Flat): BufferGeometry {
  const g = new BufferGeometry(); for (const [k, a, size, whole, half] of f.at) g.setAttribute(k, half ? new Float16BufferAttribute(a, size, whole) : new BufferAttribute(a, size, whole)); if (f.index) g.setIndex(new BufferAttribute(f.index, 1)); for (const x of f.groups) g.addGroup(x.start, x.count, x.materialIndex)
  if (f.ball) g.boundingSphere = new Sphere(new Vector3(...f.ball as [number, number, number]), f.ball[3]); if (f.box) g.boundingBox = new Box3(new Vector3(f.box[0], f.box[1], f.box[2]), new Vector3(f.box[3], f.box[4], f.box[5])); g.userData = f.data; return g
}
