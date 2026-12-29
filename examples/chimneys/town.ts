// The old town of Chimney Green, all made of painted pieces: houses down to their streets, the flat roofs one walks on, chimneys, a top hat.
import { vec, type Game, type Prop } from 'geco'

type XZ = [number, number]
export interface Roof { at: XZ; size: XZ; y: number; mat: string }
/** The flat roofs, by their middle: at home, and two that planks lead to. */
export const ROOFS: Roof[] = [{ at: [0, 0], size: [15, 12], y: 0, mat: 'tiles_terracotta' }, { at: [16.5, 1.5], size: [11, 10], y: 0.5, mat: 'paving_slabs' }, { at: [1.5, 15], size: [13, 9], y: 0.9, mat: 'paving_brick' }]
const STREET = -13, WALLS = ['#e8d3a8', '#d9a876', '#c98468', '#e3c3b0', '#b9c2ae', '#d8cdbd'], TILES = ['#a5452f', '#8c3b30', '#b55a38', '#7a4a3c'], BRICK = '#9c5341'
export const roofAt = (p: { x: number; z: number }) => ROOFS.findIndex(({ at: [x, z], size: [w, d] }) => Math.abs(p.x - x) < w / 2 && Math.abs(p.z - z) < d / 2)

/** A house with a steep roof. lit: only its bright windows, for the night. */
const house = (g: Game, i: number, lit: boolean) => g.model((m) => {
  const w = 8.4, d = [9.5, 11, 8.5, 10][i % 4], h = [10.5, 12.5, 11.5, 13.4][i % 4], high = 4.4; let n = i * 7
  if (!lit) {
    m.paint(WALLS[i % 6]); m.box(w, h, d, 0.04).at(0, h / 2); m.plate([[-w / 2, 0], [0, high], [w / 2, 0]], d, 0.02).at(0, h); m.paint(TILES[i % 4], 'clay')
    for (const x of [-1, 1]) m.box(Math.hypot(w / 2, high) + 0.7, 0.24, d + 0.9, 0.05).turn(0, 0, -x * Math.atan2(high, w / 2)).at(x * (w / 4 + 0.12), h + high / 2 - 0.02); m.paint('#5e2c24', 'clay'); m.box(0.34, 0.26, d + 1).at(0, h + high + 0.05)
    m.paint(BRICK, 'stone'); m.box(0.95, 2.6, 0.95, 0.03).at(w * 0.24, h + high * 0.75, d * 0.22); m.paint('#c9b9a4', 'stone'); m.box(1.15, 0.2, 1.15).at(w * 0.24, h + high * 0.75 + 1.35, d * 0.22)
  }
  const pane = (x: number, y: number, z: number, side: boolean) => { const on = (n = (n * 31 + 17) % 101) % 3 === 0; if (lit !== on && lit) return; if (lit) m.paint('#ffc873', 'lamp'); else m.paint(on ? '#8f8468' : '#46525c', 'gloss'); const k = lit ? 0.05 : 0.04; m.box(side ? k : 0.95, 1.35, side ? 0.95 : k, 0.01).at(x, y, z); if (!lit) { m.paint('#f1e9da'); m.box(side ? 0.07 : 1.15, 0.1, side ? 1.15 : 0.07).at(x, y - 0.75, z) } }
  for (let y = 2; y < h - 0.6; y += 2.7) { for (const x of [-2.6, 0, 2.6]) for (const z of [-1, 1]) pane(x, y, z * (d / 2 + 0.01), false); for (const z of [-3, 0, 3]) for (const x of [-1, 1]) pane(x * (w / 2 + 0.01), y, z, true) } for (const z of [-1, 1]) pane(0, h + 1.2, z * (d / 2 + 0.01), false)
})
/** A chimney one can warm one's hands at: where smoke leaves it is 2.75 m up. */
export const chimney = (g: Game) => g.model((m) => {
  m.paint(BRICK, 'stone'); for (let i = 0; i < 9; i++) { m.paint(['#9c5341', '#a65d49', '#8f4a3a'][i % 3], 'stone'); m.box(1.3 - (i % 2) * 0.03, 0.27, 1.3 - ((i + 1) % 2) * 0.03, 0.02).at(0, 0.135 + i * 0.27) } m.paint('#d3c4ae', 'stone'); m.box(1.62, 0.17, 1.62, 0.03).at(0, 2.5)
  m.paint('#b8653f', 'clay'); for (const x of [-0.3, 0.3]) m.cylinder(0.2, 0.42, { top: 0.16 }).at(x, 2.78); m.paint('#3b3f45', 'iron'); m.box(0.62, 0.7, 0.08, 0.03).at(0, 0.75, 0.67); m.paint('#c9a24a', 'gold'); m.ball(0.04).at(0.2, 0.75, 0.73)
})
/** The hoist over the street: whatever the market sells comes up in its basket. */
export const hoist = (g: Game) => g.model((m) => {
  m.paint('#7a5432', 'wood'); m.box(0.2, 2.9, 0.2, 0.02).at(0, 1.45); m.box(0.16, 0.16, 2.2, 0.02).at(0, 2.8, -0.8); m.box(0.12, 1.2, 0.12, 0.02).turn(0.8).at(0, 2.35, -0.42); m.paint('#d9c9a0', 'cloth'); m.cylinder(0.015, 1.9, { sides: 5 }).at(0, 1.85, -1.75)
  m.paint('#b98a4e', 'wood'); m.lathe([[0.02, 0], [0.34, 0.02], [0.44, 0.42], [0.4, 0.42], [0.31, 0.06], [0.02, 0.05]], 16).at(0, 0.5, -1.75); m.ring(0.42, 0.03).at(0, 0.92, -1.75); m.paint('#d8432f', 'gloss'); for (const [x, z] of [[0.1, 0.1], [-0.14, 0], [0.02, -0.16]]) m.ball(0.12).at(x, 0.72, -1.75 + z)
})
export const letterbox = (g: Game) => g.model((m) => { m.paint('#7a5432', 'wood'); m.box(0.1, 1.05, 0.1).at(0, 0.52); m.paint('#b8432f', 'enamel'); m.box(0.36, 0.3, 0.5, 0.05).at(0, 1.18); m.paint('#f3ead6'); m.box(0.24, 0.03, 0.02).at(0, 1.24, 0.26) })
/** What a sweep wears. */
export const topHat = (g: Game) => g.model((m) => { m.paint('#23232b', 'cloth'); m.lathe([[0.2, 0], [0.2, 0.015], [0.125, 0.03], [0.118, 0.14], [0.13, 0.27], [0.02, 0.275]], 24); m.paint('#b8432f', 'cloth'); m.lathe([[0.125, 0.032], [0.127, 0.032], [0.123, 0.075], [0.12, 0.075]], 24) })

/** Builds the town. Gives a function that says whether its windows are lit. */
export function build(g: Game): (dark: boolean) => void {
  g.plane({ size: 320, pos: [0, STREET, 0], mat: 'cobblestone' }); g.mist({ at: [0, STREET + 4, 8], size: [190, 7, 190], color: '#dfe6ee' })
  for (const { at: [x, z], size: [w, d], y, mat } of ROOFS) { // a flat roof with a parapet all round, and the house below it
    g.box({ pos: [x, y - 0.25, z], size: [w, 0.5, d], mat, body: 'static' }); g.box({ pos: [x, (y - 0.5 + STREET) / 2, z], size: [w - 0.3, y - 0.5 - STREET, d - 0.3], mat: WALLS[Math.round(x + z) % 6] }); const rim = (px: number, pz: number, sx: number, sz: number) => g.box({ pos: [px, y + 0.22, pz], size: [sx, 0.5, sz], mat: '#cbb89a', body: 'static' })
    for (const s of [-1, 1]) for (const [px, pz, sx, sz] of [[x, z + s * d / 2, w + 0.3, 0.3], [x + s * w / 2, z, 0.3, d]] as const) { // it is open where planks begin
      const along = sx > sz, gap = PLANKS.flatMap((p) => p.ends).find((q) => Math.abs(along ? q[1] - pz : q[0] - px) < 0.9 && Math.abs(along ? q[0] - px : q[1] - pz) < (along ? sx : sz) / 2); if (!gap) { rim(px, pz, sx, sz); continue }
      const from = (along ? px : pz) - (along ? sx : sz) / 2, to = from + (along ? sx : sz), c = along ? gap[0] : gap[1]; for (const [a, b] of [[from, c - 0.95], [c + 0.95, to]]) along ? rim((a + b) / 2, pz, b - a, sz) : rim(px, (a + b) / 2, sx, b - a)
    }
  }
  for (const { ends: [[x0, z0], [x1, z1]], y: [y0, y1] } of PLANKS) { const a = vec(x0, y0, z0), b = vec(x1, y1, z1), long = a.distanceTo(b), yaw = Math.atan2(b.x - a.x, b.z - a.z); for (const s of [-0.55, 0, 0.55]) g.box({ pos: a.clone().lerp(b, 0.5).add(vec(Math.cos(yaw) * s, -0.06, -Math.sin(yaw) * s)), size: [0.5, 0.09, long + 1.1], rot: [Math.asin((y0 - y1) / long), yaw, 0], mat: 'planks_old', body: 'static' }) }
  const day = [0, 1, 2, 3, 4, 5].map((i) => house(g, i, false)), night = [0, 1, 2, 3, 4, 5].map((i) => house(g, i, true)), lights: Prop[] = []; let n = 0
  for (let i = -6; i <= 6; i++) for (let j = -5; j <= 7; j++) { const x = i * 12 + (j % 2) * 3, z = j * 14.5 - 4; if (ROOFS.some((r) => Math.abs(x - r.at[0]) < r.size[0] / 2 + 5 && Math.abs(z - r.at[1]) < r.size[1] / 2 + 6.2)) continue; const k = (i * 5 + j * 3 + 60) % 6, o = { pos: [x, STREET - (n++ % 3) * 0.8, z] as [number, number, number], rot: j % 2 ? Math.PI / 2 : 0 }; day[k].put(o); lights.push(night[k].put({ ...o, shadow: false })) }
  let was = true; return (dark) => { if (dark !== was) { was = dark; for (const l of lights) l.visible = dark } }
}
/** Ways from roof to roof. */
const PLANKS: { ends: [XZ, XZ]; y: [number, number] }[] = [{ ends: [[7.5, 1.6], [11, 1.6]], y: [0.02, 0.52] }, { ends: [[-1.5, 6], [-1.5, 10.5]], y: [0.02, 0.92] }]
