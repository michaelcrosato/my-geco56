// How a thing lies in the world of which there is only a picture: a large round token with that on both sides, where a ball of light would not say what it is.
import { CanvasTexture, CircleGeometry, Mesh, MeshStandardMaterial, SRGBColorSpace, type Object3D } from 'three'
import type { Game } from '../../game'
import { canvas } from '../../core/canvas'
import type { Sculpture } from '../../render/sculpt'

const FACE = '#f6ecd0', INK = '#46362a', RIM = '#d29a3c', R = 0.25
const faces = new Map<string, CanvasTexture>(), blanks = new WeakMap<Game, Sculpture>()
export function tokenOf(g: Game, icon: string): Object3D {
  let map = faces.get(icon); if (!map) {
    const [c, x] = canvas(128, 128), svg = g.ui?.icon(icon) ?? '', w = +(/viewBox="0 0 (\d+)/.exec(svg)?.[1] ?? 512); x.fillStyle = FACE; x.fillRect(0, 0, 128, 128); x.fillStyle = INK; x.translate(24, 24); x.scale(80 / w, 80 / w); for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) x.fill(new Path2D(d))
    map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; faces.set(icon, map)
  }
  let blank = blanks.get(g); if (!blank) blanks.set(g, blank = g.model((m) => { m.paint(RIM, 'gold'); m.cylinder(R, 0.05, { sides: 32, bevel: 0.012 }).turn(Math.PI / 2, 0, 0).at(0, R, 0) }, { shape: 'none' }))
  const o = blank.copy(), skin = new MeshStandardMaterial({ map, roughness: 0.85 }); for (const s of [1, -1]) { const p = new Mesh(new CircleGeometry(R * 0.86, 32), skin); p.position.set(0, R, s * 0.0265); if (s < 0) p.rotation.y = Math.PI; o.add(p) } return o
}
