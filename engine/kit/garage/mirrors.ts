// The side mirrors of vehicles with a cockpit: for whoever sits at the wheel and looks out of it they show what comes from behind, and as much of it as slightly round glass does. That is so where the device has power to spare;
// elsewhere, and for everybody else, they are polished metal.
import { Mesh, Vector3 } from 'three'
import { Pane } from '../../render/panes'
import { cut, pieces, watch, type Piece, type SceneView } from '../views'
import type { Vehicle } from '../vehicle'
import type { Shape } from './motor'

const BACK = new Vector3(0, 0, -1), known = new WeakMap<Shape, Piece[]>()
/** Half of what one sees in such a mirror from side to side, and how far it looks outwards and down, in radians; its picture has so many lines. */
const WIDE = 0.24, OUT = 0.13, DOWN = 0.05, LINES = 176
/** Glass that looks back at the driver from outside the body, ahead of his eyes. */
const glassOf = (s: Shape, [, ey, ez]: number[]): Piece[] => {
  let l = known.get(s); if (l) return l; const wide = s.size.x / 2; l = pieces(new Mesh(s.solid[0]), BACK).filter(({ n, x, y, box: [a, b, c, d], area, fills, ahead, tris, mesh }) => {
    const at = new Vector3().fromBufferAttribute(mesh.geometry.attributes.position, mesh.geometry.index ? mesh.geometry.index.getX(tris[0] * 3) : tris[0] * 3), mid = x.clone().multiplyScalar((a + c) / 2).addScaledVector(y, (b + d) / 2).addScaledVector(n, at.dot(n))
    return tris.length < 9 && area > 0.008 && area < 0.12 && (c - a) / (d - b) > 0.4 && (c - a) / (d - b) < 3 && fills > 0.85 && ahead > 0.96 && Math.abs(mid.x) > wide * 0.72 && mid.z > ez + 0.2 && Math.abs(mid.y - ey) < 0.6
  }); known.set(s, l); return l
}
export class SideMirrors {
  private readonly on: SceneView[] = []; private bare = false
  constructor(readonly v: Vehicle) {}
  frame() {
    const { v, on } = this, { g, player: p } = v, M = v.rig.motor, eye = M?.meta.eye, seen = !!eye && v.alive && !!p?.local && !p.bot && p.camera.mode === 'first' && p.camera.target === v && /high|ultra/.test(g.render.quality.name)
    if (!seen) { for (const x of on.splice(0)) x.remove(); return } if (on.length || this.bare) return
    for (const q of glassOf(M!.shape, eye!)) {
      const f = cut(q), at = new Vector3().setFromMatrixPosition(f.place), side = Math.sign(at.x), pane = new Pane(g, 'screen', f.shape, f.place, f.w, f.h), { skeleton: k, geometry: G } = M!.solid, bone = M!.shape.solid[0].attributes.skinIndex.getX(G.index ? M!.shape.solid[0].index!.getX(q.tris[0] * 3) : q.tris[0] * 3)
      pane.mesh.matrixAutoUpdate = false; pane.mesh.matrix.copy(k.boneInverses[bone]); pane.mesh.matrixWorldNeedsUpdate = true; k.bones[bone].add(pane.mesh); g.render.panes.add(pane)
      on.push(watch(g, pane, { from: v, off: [-at.x, at.y, at.z - 0.09], yaw: Math.PI - side * OUT, pitch: -DOWN, fov: 2 * Math.atan(Math.tan(WIDE) * f.h / f.w) * 180 / Math.PI, every: 1 / 30, flip: true }, LINES))
    } this.bare = !on.length
  }
}
