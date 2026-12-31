// All that is written: numbers in chalk on walls and ground, and the boards of the signs. One picture, two draws.
import { boxGeometry, THREE, type Game } from 'geco'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { finished, Ways, type Way } from './mason'

interface Word { text: string; /** Metres that it is high. */ tall: number; at: THREE.Matrix4 }
/** A board: metres wide and high, how far its middle is over the ground, and how far it leans back towards whoever reads it, in radians. */
const BOARD = { wide: 1.12, tall: 0.46, up: 0.68, back: 0.42 }, PX = 216, WIDE = 1536
/** A sign: it is put somewhere, and bent, also while somebody plays. */
export interface Board { stand(at: THREE.Matrix4): void }

export class Letters {
  private readonly words: Word[] = []; private readonly boards: (Word & { way: ReturnType<Ways['add']> })[] = []; private readonly ways: Ways; private all?: THREE.BatchedMesh; private drawn = false
  constructor(private readonly g: Game) { this.ways = new Ways(g); finished(g, 'The letters', () => this.drawn || !this.words.length && !this.boards.length) }
  /** Chalk on a wall or on the ground, digits so many metres high. face: the way one looks who reads it. */
  paint(text: string, [x, y, z]: readonly [number, number, number], o: { tall?: number; face?: number; flat?: boolean } = {}) {
    const at = new THREE.Matrix4().makeRotationY((o.face ?? 0) + Math.PI); if (o.flat) at.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); this.words.push({ text, tall: (o.tall ?? 0.34) / 0.6, at: at.setPosition(x, y, z) })
  }
  /** A wooden sign, and when it is in somebody's way: then hardly any of it is there. */
  board(text: string, way: Way): Board {
    const i = this.boards.push({ text, tall: BOARD.tall, at: new THREE.Matrix4(), way: this.ways.add({ least: 0.1, ...way }) }) - 1; return { stand: (at) => { this.boards[i].at.copy(at); if (this.all) { this.all.setMatrixAt(i, at); this.ways.again() } } }
  }
  /** Draws what was written. */
  done() {
    this.drawn = true; if (!this.words.length && !this.boards.length) return; const { g, words, boards } = this, cv = document.createElement('canvas'), c = cv.getContext('2d')!, family = g.assets.meta('font', g.ui.current.title)?.family ?? 'sans-serif', font = (px: number) => { c.font = `700 ${px}px '${family}', sans-serif` }, full = Math.ceil(BOARD.wide / BOARD.tall * PX)
    // Cells in rows, all equally high; the first is white, for wood that is only painted.
    let px = 0, py = 0; font(186); const cells = [{ text: '' }, ...words, ...boards].map((w, i) => { const wide = !i ? 40 : i > words.length ? full : Math.ceil(c.measureText(w.text).width + 24); if (px + wide > WIDE) { px = 0; py += PX } px += wide; return { x: px - wide, y: py, wide, text: w.text, board: i > words.length } })
    // As sharp as somebody who stands before a board can see on this screen: the whole picture is seven pages long.
    const high = py + PX, k = /high|ultra/.test(g.render.quality.name) ? 1 : 0.6; cv.width = Math.round(WIDE * k); cv.height = Math.round(high * k); c.scale(cv.width / WIDE, cv.height / high)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, 40, PX); for (const { x, y, wide, text, board } of cells) {
      let size = 186; c.fillStyle = '#f6f3ea'; if (board) { size = 124; c.fillStyle = '#f4ead0'; c.fillRect(x, y, wide, PX); c.strokeStyle = '#8a5f38'; c.lineWidth = 8; c.beginPath(); c.roundRect(x + 15, y + 15, wide - 30, PX - 30, 22); c.stroke(); c.fillStyle = '#3a2718' }
      do { font(size); size -= 6 } while (board && c.measureText(text).width > wide - 76); c.strokeStyle = c.fillStyle; c.lineWidth = 4; c.strokeText(text, x + wide / 2, y + PX / 2 + 8); c.fillText(text, x + wide / 2, y + PX / 2 + 8)
    }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, alphaTest: 0.5, vertexColors: true })
    /** The picture of a cell on a rectangle that looks along +z, and wood in one colour. */ const sheet = (i: number, tall: number) => { const { x, y, wide } = cells[i], s = new THREE.PlaneGeometry(tall * wide / PX, tall), { uv } = s.attributes; for (let k = 0; k < 4; k++) uv.setXY(k, (x + uv.getX(k) * wide) / WIDE, 1 - (y + (1 - uv.getY(k)) * PX) / high); return paint(s, '#ffffff') }
    const paint = (s: THREE.BufferGeometry, color: string) => { const { r, g, b } = new THREE.Color(color), n = s.attributes.position.count; s.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, k) => [r, g, b][k % 3]), 3)); return s }, wood = (w: number, h: number, d: number, color: string) => { const s = boxGeometry(w, h, d, 0.02), { uv } = s.attributes; for (let k = 0; k < uv.count; k++) uv.setXY(k, 20 / WIDE, 1 - 100 / high); return paint(s, color) }
    if (words.length) g.mesh(mergeGeometries(words.map((w, i) => sheet(i + 1, w.tall).applyMatrix4(w.at))), { pos: [0, 0, 0], mat, body: 'none', shadow: false })
    if (!boards.length) return; const shapes = boards.map((w, i) => { const { wide, tall, up, back } = BOARD, face = [wood(wide + 0.09, tall + 0.09, 0.05, '#9a6a3c'), sheet(1 + words.length + i, w.tall).rotateY(Math.PI).translate(0, 0, -0.027)].map((s) => s.rotateX(back).translate(0, up, 0)); return mergeGeometries([wood(0.09, up, 0.09, '#7d5631').translate(0, up / 2 - 0.02, 0.03), ...face]) })
    const all = this.all = new THREE.BatchedMesh(boards.length, shapes.reduce((n, s) => n + s.attributes.position.count, 0), shapes.reduce((n, s) => n + s.index!.count, 0), mat); shapes.forEach((s, i) => { all.setMatrixAt(all.addInstance(all.addGeometry(s)), boards[i].at) }); all.castShadow = all.receiveShadow = true; all.name = 'signs'; g.scene.add(all); this.ways.dress(all, boards.map((b) => b.way))
  }
}
