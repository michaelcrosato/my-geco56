// Regions on a map: what lies on the land, from above and in its own colours. Painted while somebody looks at a map, a few dots for each square, and only the squares that have changed.
import { Color } from 'three'
import type { Game } from '../../game'
import type { Veil } from '../veil'
import { SIDE } from './cells'

interface Sheet { canvas: HTMLCanvasElement; x: CanvasRenderingContext2D; dots: ImageData; /** What each square was when it was painted. */ was: Float64Array; turn: number }
const sheets = new WeakMap<Veil, Sheet>(), _c = new Color(), _d = new Color()
/** Lays all regions over a map that has cx, cz in the middle, k pixels for a metre. y: how high whoever reads it stands: down in a cellar and on the land there are others. */
export function drawVeils(x: CanvasRenderingContext2D, g: Game, cx: number, cz: number, k: number, y = g.terrainHeight?.(cx, cz) ?? 0) {
  for (const v of g._veils) { if (!v._spans(y)) continue; const c = v._cells, wide = c.n * c.side; x.drawImage(paint(v).canvas, (c.x0 - cx) * k, (c.z0 - cz) * k, wide * k, wide * k) }
}
function paint(v: Veil): Sheet {
  const c = v._cells, l = v._o, { n } = c, D = n > 128 ? 4 : 8, step = SIDE / D; let s = sheets.get(v)
  if (!s) { const canvas = document.createElement('canvas'); canvas.width = canvas.height = n * D; const x = canvas.getContext('2d')!; sheets.set(v, s = { canvas, x, dots: x.createImageData(D, D), was: new Float64Array(n * n), turn: -1 }) } if (s.turn === c.turn) return s; s.turn = c.turn
  const night = l.kind === 'dark', much = night ? 0.72 * l.dark : l.kind === 'plain' ? Math.max(l.cover[1], l.dye[1]) * 0.7 : 0.3 + 0.5 * l.cover[1]; _c.set(night ? '#070b1a' : l.cover[1] ? l.cover[0] : l.dye[0]); if (l.kind === 'veins') _c.lerp(_d.set(l.edge[0]), 0.4)
  const R = _c.getHex() >> 16, G = _c.getHex() >> 8 & 255, B = _c.getHex() & 255, { data } = s.dots
  for (let q = 0; q < n * n; q++) {
    const t = c.tiles[q], is = t ? 2 + t.turn : c.even[q]; if (s.was[q] === is) continue; s.was[q] = is
    for (let j = 0, o = 0; j < D; j++) for (let i = 0; i < D; i++, o += 4) { const a = t ? t.a[(j * step + step / 2) * SIDE + i * step + step / 2] : c.even[q]; data[o] = R; data[o + 1] = G; data[o + 2] = B; data[o + 3] = 255 * much * a * a * (3 - 2 * a) } s.x.putImageData(s.dots, q % n * D, Math.floor(q / n) * D)
  } return s
}
