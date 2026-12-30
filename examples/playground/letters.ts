// All that is written in the yard: the names on the boards, and heights and distances on walls and ground. One picture, one draw.
import { THREE, type Game } from 'geco'

interface Word { text: string; /** Metres: width of a board, height of both. */ wide?: number; tall: number; at: THREE.Matrix4 }
const PX = 216, WIDE = 1536
export class Letters {
  private words: Word[] = []
  constructor(private readonly g: Game) {}
  /** Chalk on a wall or on the ground, digits so many metres high. face: the way one looks who reads it. */
  paint(text: string, [x, y, z]: readonly [number, number, number], o: { tall?: number; face?: number; flat?: boolean } = {}) {
    const at = new THREE.Matrix4().makeRotationY((o.face ?? 0) + Math.PI); if (o.flat) at.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); this.words.push({ text, tall: (o.tall ?? 0.34) / 0.6, at: at.setPosition(x, y, z) })
  }
  /** The face of a board of this size. */
  board(text: string, wide: number, tall: number, at: THREE.Matrix4) { this.words.push({ text, wide, tall, at }) }
  /** Draws what was written. */
  done() {
    const { g, words } = this; if (!words.length) return; const cv = document.createElement('canvas'), c = cv.getContext('2d')!, family = g.assets.meta('font', g.ui.current.title)?.family ?? 'sans-serif', font = (px: number) => { c.font = `700 ${px}px '${family}', sans-serif` }
    // Cells in rows, all equally high.
    let px = 0, py = 0; font(186); const cells = words.map((w) => { const wide = Math.ceil(w.wide ? w.wide / w.tall * PX : c.measureText(w.text).width + 24); if (px + wide > WIDE) { px = 0; py += PX } px += wide; return { x: px - wide, y: py, wide } })
    // As sharp as somebody who stands before a board can see on this screen: the whole picture is seven pages long.
    const high = py + PX, k = /high|ultra/.test(g.render.quality.name) ? 1 : 0.6; cv.width = Math.round(WIDE * k); cv.height = Math.round(high * k); c.scale(cv.width / WIDE, cv.height / high)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = new THREE.Vector3()
    words.forEach((w, i) => {
      const { x, y, wide } = cells[i], half = w.tall * wide / PX / 2; let size = 186; c.fillStyle = '#f6f3ea'
      if (w.wide) { size = 118; c.fillStyle = '#efe5c8'; c.fillRect(x, y, wide, PX); c.strokeStyle = '#2c5f93'; c.lineWidth = 9; c.beginPath(); c.roundRect(x + 16, y + 16, wide - 32, PX - 32, 20); c.stroke(); c.fillStyle = '#14293f' }
      do { font(size); size -= 6 } while (w.wide && c.measureText(w.text).width > wide - 72); c.strokeStyle = c.fillStyle; c.lineWidth = 4; c.strokeText(w.text, x + wide / 2, y + PX / 2 + 8); c.fillText(w.text, x + wide / 2, y + PX / 2 + 8)
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(sx * half, sy * w.tall / 2, 0).applyMatrix4(w.at); pos.push(v.x, v.y, v.z); uv.push((x + (sx + 1) / 2 * wide) / WIDE, 1 - (y + (1 - sy) / 2 * PX) / high) }
      const n = i * 4; idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    })
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; g.mesh(geo, { pos: [0, 0, 0], mat: new THREE.MeshStandardMaterial({ map, roughness: 1, alphaTest: 0.5 }), body: 'none', shadow: false })
  }
}
