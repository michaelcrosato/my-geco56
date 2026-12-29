// Places under the ground with round ceilings: the metro, with stations, tunnels and tiled ways between them, and wine cellars. What they are
// built of, what stands there, and what each room is for.
import type { Maker } from '../../render/sculpt'
import type { Dresser } from './dress'
import type { Style } from './styles'
import type { Surf } from './surface'
import { ceilingLights, wallLights } from './hang'
import { M } from './skins'
import type { Bay } from './shell'

const X = Math.PI / 2, IRON = '#2d2f2f', STEEL = '#7c8486', WOOD = '#7a4a28', DARK = '#121414', RED = '#a52a1c', CREAM = '#cfc6ac', OAK = '#8a5f38'
/** Glazed tiles as underground stations wear them, twice as wide as they are high, each with a broken edge. */
const glazed = (tint = '#ece8dc', o: Partial<Surf> = {}): Surf => ({ map: 'stucco', plain: true, tile: 1.8, tint, plate: [0.152, 0.076, 0.004], bond: true, rough: 0.2, bump: 0.2, tone: 0.16, runs: 0.4, hands: 0.35, ...o })
const brick = (tint: string, o: Partial<Surf> = {}): Surf => ({ map: 'brick_old', tile: 2.2, tint, tone: 0.45, grime: 0.5, ...o }), stone = (tint: string, o: Partial<Surf> = {}): Surf => ({ map: 'concrete_worn', tile: 2.6, tint, tone: 0.45, grime: 0.5, ...o })

// ---- furniture ----
/** Boards round a drum, held by hoops. */
const barrel = (m: Maker, r: number, long: number, wood = OAK, hoop = IRON) => m.group(() => { m.paint(wood, 'wood'); m.lathe([[0, -long / 2 + 0.03], [r * 0.8, -long / 2 + 0.03], [r * 0.82, -long / 2], [r * 0.88, -long / 2], [r * 0.97, -long * 0.22], [r, 0], [r * 0.97, long * 0.22], [r * 0.88, long / 2], [r * 0.82, long / 2], [r * 0.8, long / 2 - 0.03], [0, long / 2 - 0.03]], 24); m.paint(hoop, 'metal'); for (const [y, q] of [[-0.45, 0.9], [-0.26, 0.965], [0.26, 0.965], [0.45, 0.9]]) m.cylinder(r * q + 0.012, long * 0.045, { sides: 24, bevel: 0.004 }).at(0, y * long, 0) })
export const UNDER: Record<string, (m: Maker) => void> = {
  // ---- on the track ----
  track_steps(m) {
    m.paint('#6e6a5e', 'metal'); for (const [y, z] of [[0.6, 0.21], [0.3, 0.63]]) { m.box(0.94, 0.035, 0.4, 0.004).at(0, y - 0.018, z); m.paint('#b98f2a', 'paint'); m.box(0.94, 0.037, 0.035, 0.003).at(0, y - 0.018, z + 0.19); m.paint('#6e6a5e', 'metal') } for (const s of [-1, 1]) { m.plate([[0, 0], [0.84, 0], [0.84, 0.24], [0.45, 0.56], [0.03, 0.86], [0, 0.86]], 0.025, 0.003).turn(0, -X, 0).at(s * 0.485, 0, 0.0) }
    m.paint(STEEL, 'metal'); for (const s of [-1, 1]) m.pipe([[s * 0.5, 0.1, 0.8], [s * 0.5, 1.02, 0.7], [s * 0.5, 1.86, 0.02], [s * 0.5, 1.86, -0.34], [s * 0.5, 0.92, -0.34]], 0.018, 0.12)
  },
  buffer_stop(m) {
    m.paint('#4b4640', 'metal'); for (const s of [-1, 1]) { m.box(0.16, 1.1, 0.16, 0.01).at(s * 0.72, 0.55, 0); m.box(0.12, 1.35, 0.12, 0.01).turn(0.72, 0, 0).at(s * 0.72, 0.5, -0.5) } m.box(1.9, 0.1, 0.12, 0.01).at(0, 0.18, 0); m.paint(RED, 'paint'); m.box(2.3, 0.42, 0.14, 0.012).at(0, 1, 0.12); m.paint(CREAM, 'paint'); for (const x of [-0.76, 0, 0.76]) m.box(0.34, 0.424, 0.146, 0.004).at(x, 1, 0.12)
    m.paint(DARK, 'rubber'); for (const s of [-1, 1]) { m.cylinder(0.2, 0.06).turn(X, 0, 0).at(s * 0.86, 1, 0.5); m.paint(STEEL, 'metal'); m.cylinder(0.07, 0.3).turn(X, 0, 0).at(s * 0.86, 1, 0.33); m.paint(DARK, 'rubber') } m.paint(IRON, 'metal'); m.box(0.24, 0.34, 0.16, 0.02).at(0, 1.4, 0.06); m.cylinder(0.02, 0.2).at(0, 1.2, 0.06); m.paint('#ff3420', 'glow'); m.cylinder(0.075, 0.03).turn(X, 0, 0).at(0, 1.42, 0.15)
  },
  cave_in(m) {
    const r = m.rng, tones = ['#6f6a60', '#5c5850', '#7d766a', '#4f4a43', '#6b5648', '#5a4a40'], put = (n: number, wide: number, high: number, a: number, b: number) => { for (let i = 0; i < n; i++) { const x = r.range(-1, 1), t = Math.sqrt(r.next()), y = high * (1 - t) * (1 - 0.35 * Math.abs(x)), z = t * wide * r.range(0.85, 1.05) - 0.6; m.paint(r.pick(tones), 'stone'); const s = r.range(a, b); m.rock(s, s * r.range(0.6, 0.95), s * r.range(0.8, 1.1), 1).turn(0, r.range(0, 6), r.range(-0.4, 0.4)).at(x * 1.9, y, z) } }
    m.paint('#57524a', 'stone'); m.blob([[0, 0.5, -0.5, 1.5], [-1.2, 0.3, -0.4, 1.1], [1.2, 0.3, -0.4, 1.1], [0, 1.9, -0.9, 1.2], [-1, 2.4, -1, 1], [1, 2.2, -1, 1]], 0.5, 20).noise(0.25, 2); put(26, 1.9, 2.9, 0.35, 0.8); put(40, 2.4, 1.6, 0.12, 0.34)
    m.paint('#6b4a30', 'wood'); m.box(0.22, 2.9, 0.22, 0.015).turn(0.5, 0.2, 0.55).at(-0.7, 1.3, 0.7); m.box(0.2, 2.4, 0.2, 0.015).turn(0.75, -0.3, -0.7).at(0.95, 1, 0.8); m.paint('#5e4436', 'metal'); m.box(0.12, 2.6, 0.16, 0.006).turn(1.1, 0.5, 0.2).at(0.2, 1.2, 1)
  },
  signal(m) { m.paint(IRON, 'paint'); m.box(0.26, 0.62, 0.14, 0.02).at(0, 0, 0.1); m.paint(DARK); for (const y of [-0.14, 0.14]) { m.cylinder(0.085, 0.1, { top: 0.1 }).turn(X, 0, 0).at(0, y, 0.2); m.cylinder(0.066, 0.02).turn(X, 0, 0).at(0, y, 0.175) } m.paint('#ff3420', 'glow'); m.cylinder(0.062, 0.02).turn(X, 0, 0).at(0, -0.14, 0.19); m.paint(CREAM, 'paint'); m.box(0.2, 0.12, 0.01, 0).at(0, -0.42, 0.1); m.paint(IRON, 'metal'); m.pipe([[0, 0.3, 0.06], [0, 0.6, 0.06], [0, 0.6, 0.01]], 0.015, 0.05) },
  culvert(m) { m.paint('#55534a', 'stone'); m.ring(0.6, 0.13).turn(X, 0, 0).at(0, 0, 0.06); m.paint('#060706'); m.cylinder(0.56, 0.02).turn(X, 0, 0).at(0, 0, 0.03); m.paint(IRON, 'metal'); for (let i = -2; i <= 2; i++) m.cylinder(0.022, 2 * Math.sqrt(0.36 - (i * 0.2) ** 2)).at(i * 0.2, 0, 0.12); m.box(1.12, 0.05, 0.03, 0.004).at(0, 0.14, 0.12) },
  grating(m) { m.paint('#4b4f49', 'metal'); for (const s of [-1, 1]) m.box(3.7, 0.055, 0.05, 0.004).at(0, 0.05, s * 0.53); for (const s of [-1, 1]) m.box(0.05, 0.055, 1.1, 0.004).at(s * 1.825, 0.05, 0); m.row(40, 0.09, () => m.box(0.028, 0.03, 1.04, 0).at(0, 0.058, 0), 'x'); for (const z of [-0.2, 0.2]) m.box(3.64, 0.03, 0.03, 0).at(0, 0.035, z) },
  // ---- in a station ----
  bench_station(m) { m.paint(IRON, 'metal'); for (const s of [-0.75, 0.75]) { m.pipe([[s, 0.02, 0.27], [s, 0.4, 0.23], [s, 0.4, -0.16], [s, 0.02, -0.24]], 0.02, 0.06); m.pipe([[s, 0.4, -0.12], [s, 0.86, -0.27]], 0.018); m.box(0.05, 0.02, 0.62, 0.004).at(s, 0.012, 0) } m.paint(WOOD, 'wood'); for (let i = 0; i < 5; i++) m.box(1.8, 0.028, 0.074, 0.008).at(0, 0.436, -0.14 + i * 0.09); for (let i = 0; i < 4; i++) m.box(1.8, 0.078, 0.026, 0.008).turn(-0.31, 0, 0).at(0, 0.54 + i * 0.1, -0.178 - i * 0.033) },
  turnstiles(m) {
    for (const x of [-1.5, -0.5, 0.5, 1.5]) { m.paint('#5d6a62', 'paint'); m.box(0.24, 0.98, 1.05, 0.025).at(x, 0.49, 0); m.paint(STEEL, 'metal'); m.box(0.26, 0.04, 1.07, 0.008).at(x, 1, 0); m.paint('#a3834a', 'metal'); m.box(0.12, 0.09, 0.02, 0.004).at(x, 0.84, 0.53) } for (const x of [-1, 0, 1]) { m.paint(STEEL, 'metal'); m.cylinder(0.05, 0.16).turn(0, 0, X).at(x - 0.31, 0.82, 0); for (const [a, b, c] of [[0.46, 0, 0], [0.16, -0.36, 0.24], [0.16, -0.36, -0.24]]) m.tube([[x - 0.27, 0.82, 0], [x - 0.27 + a / 2, 0.82 + b / 2, c / 2], [x - 0.27 + a, 0.82 + b, c]], 0.019) }
  },
  booth_ticket(m) {
    m.paint(WOOD, 'wood'); m.box(2.4, 1, 1.5, 0.02).at(0, 0.5, 0); m.box(2.5, 0.12, 1.6, 0.02).at(0, 0.06, 0); for (const x of [-1.15, 1.15]) for (const z of [-0.7, 0.7]) m.box(0.1, 1.4, 0.1, 0.01).at(x, 1.65, z); m.box(2.5, 0.3, 1.6, 0.03).at(0, 2.42, 0); m.box(2.6, 0.06, 1.7, 0.02).at(0, 2.6, 0); m.box(2.3, 1.3, 0.05, 0.006).at(0, 1.65, -0.7); m.box(2.5, 0.05, 0.34, 0.01).at(0, 1.02, 0.86)
    m.paint('#a3834a', 'metal'); for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) m.cylinder(0.008, 1.18).at(s * 0.56 - 0.4 + i * 0.1, 1.62, 0.72); m.box(0.98, 0.03, 0.03, 0.004).at(s * 0.56, 1.22, 0.72); m.box(0.98, 0.03, 0.03, 0.004).at(s * 0.56, 2.12, 0.72) } m.paint(CREAM, 'paint'); m.box(1.7, 0.2, 0.02, 0.004).at(0, 2.42, 0.81); m.paint('#1e2a26', 'paint'); for (let i = 0; i < 3; i++) m.box(0.7 - i * 0.12, 0.018, 0.004, 0).at(-0.4 + i * 0.5, 2.42, 0.823)
    m.paint('#4a3626', 'wood'); m.box(0.5, 0.05, 0.4, 0.01).at(-0.5, 1.03, 0.2); m.paint(IRON, 'metal'); m.box(0.34, 0.26, 0.3, 0.02).at(-0.5, 1.18, 0.15); m.paint('#ffdca0', 'glow'); m.ball(0.05).at(0.5, 2.1, 0.1)
  },
  clock_station(m) { m.paint(IRON, 'metal'); m.cylinder(0.025, 0.5).at(0, -0.25, 0); m.cylinder(0.08, 0.04).at(0, -0.02, 0); m.cylinder(0.34, 0.16, { bevel: 0.03 }).turn(X, 0, 0).at(0, -0.82, 0); for (const s of [-1, 1]) { m.paint('#dcd5bd', 'gloss'); m.cylinder(0.3, 0.012).turn(X, 0, 0).at(0, -0.82, s * 0.08); m.paint(DARK); for (let i = 0; i < 12; i++) m.box(0.02, i % 3 ? 0.035 : 0.06, 0.004, 0).at(0, 0.25, 0).turn(0, 0, i * Math.PI / 6).at(0, -0.82, s * 0.088); m.box(0.022, 0.17, 0.004, 0).at(0, 0.07, 0).turn(0, 0, s * 1.05).at(0, -0.82, s * 0.09); m.box(0.014, 0.25, 0.004, 0).at(0, 0.1, 0).turn(0, 0, s * -2.6).at(0, -0.82, s * 0.092) } },
  bin_station(m) { m.paint('#47524b', 'paint'); m.cylinder(0.24, 0.72, { top: 0.27, sides: 18 }).at(0, 0.4, 0); m.paint(IRON, 'metal'); m.ring(0.27, 0.018).at(0, 0.76, 0); m.cylinder(0.2, 0.05).at(0, 0.03, 0); m.paint(DARK); m.cylinder(0.24, 0.01).at(0, 0.755, 0); m.paint('#a39a82', 'print'); for (let i = 0; i < 4; i++) m.box(0.16, 0.12, 0.05, 0.02).noise(0.05, 6).turn(m.rng.range(0, 3), m.rng.range(0, 3), 0).at(m.rng.range(-0.1, 0.1), 0.78, m.rng.range(-0.1, 0.1)) },
  // ---- in a cellar ----
  tun(m) {
    m.group(() => barrel(m, 0.98, 1.9, OAK)).turn(X, 0, 0).at(0, 1.2, 0); m.paint('#5b4028', 'wood'); for (const z of [-0.6, 0.6]) { m.box(1.7, 0.26, 0.2, 0.02).at(0, 0.13, z); for (const s of [-1, 1]) m.plate([[0, 0], [0.42, 0], [0.42, 0.34], [0, 0.06]], 0.2, 0.012).turn(0, s > 0 ? 0 : Math.PI, 0).at(s * 0.4, 0.25, z) } m.box(1.5, 0.12, 0.05, 0.01).at(0, 1.2, 0.93); m.box(0.12, 1.4, 0.05, 0.01).at(0, 1.2, 0.93)
    m.paint('#a3834a', 'metal'); m.cylinder(0.035, 0.22).turn(X, 0, 0).at(0, 0.5, 1); m.cylinder(0.016, 0.12).at(0, 0.56, 1.05); m.box(0.1, 0.018, 0.018, 0.004).at(0, 0.62, 1.05); m.paint(CREAM, 'paint'); m.box(0.36, 0.2, 0.01, 0.002).at(0.42, 1.62, 0.9); m.paint('#4a2c1a', 'wood'); m.cylinder(0.24, 0.2, { sides: 14 }).at(0, 0.1, 1.12)
  },
  cask_rack(m) { m.paint('#5b4028', 'wood'); for (const z of [-0.26, 0.26]) m.box(2.3, 0.14, 0.12, 0.012).at(0, 0.07, z); for (let i = 0; i < 3; i++) m.group(() => barrel(m, 0.36, 0.86, m.rng.pick([OAK, '#7d5430', '#946a40']))).turn(X, 0, 0).at(-0.74 + i * 0.74, 0.48, 0); for (let i = 0; i < 2; i++) m.group(() => barrel(m, 0.36, 0.86, m.rng.pick([OAK, '#7d5430']))).turn(X, 0, 0).at(-0.37 + i * 0.74, 1.12, 0); m.paint('#a3834a', 'metal'); for (let i = 0; i < 3; i++) m.cylinder(0.014, 0.12).turn(X, 0, 0).at(-0.74 + i * 0.74, 0.26, 0.48) },
  bottle_wall(m) {
    const W = 2.2, H = 1.95; m.paint('#5b4028', 'wood'); for (const x of [-W / 2, 0, W / 2]) m.box(0.07, H, 0.42, 0.01).at(x, H / 2, 0); for (const y of [0.05, H - 0.03]) m.box(W, 0.06, 0.42, 0.01).at(0, y, 0); for (const s of [-1, 1]) for (const a of [-1, 1]) for (let i = -1; i <= 1; i++) { const long = (H - 0.12) / Math.SQRT2 * (i ? 0.52 : 1.02); m.box(0.022, long, 0.36, 0).turn(0, 0, a * Math.PI / 4).at(s * W / 4 + (i ? i * 0.36 : 0), H / 2 + (i ? i * a * 0.36 : 0), 0) }
    const r = m.rng; for (const s of [-1, 1]) for (let row = 0; row < 15; row++) for (let i = 0; i < 9; i++) { const x = s * W / 4 + (i - 4 + (row % 2) * 0.5) * 0.104, y = 0.17 + row * 0.116, a = Math.abs(((x - s * W / 4 + y) % 0.72 + 0.72) % 0.72 - 0.36), b = Math.abs(((x - s * W / 4 - y) % 0.72 + 0.72) % 0.72 - 0.36); if (Math.abs(x - s * W / 4) > 0.48 || y > H - 0.12 || r.chance(0.24) || Math.min(a, b) < 0) continue; m.paint(r.pick(['#1d2a18', '#22301c', '#2c1a14', '#141c12']), 'gloss'); m.cylinder(0.036, 0.2, { sides: 7, bevel: 0 }).turn(X, 0, 0).at(x, y, 0.02); m.cylinder(0.014, 0.1, { sides: 6, bevel: 0 }).turn(X, 0, 0).at(x, y, 0.17); if (r.chance(0.5)) { m.paint(r.pick(['#7a1f1c', '#a3834a', '#2a2a2a']), 'gloss'); m.cylinder(0.016, 0.03, { sides: 6, bevel: 0 }).turn(X, 0, 0).at(x, y, 0.21) } }
  },
  wine_press(m) {
    m.paint('#5b4028', 'wood'); m.box(1.5, 0.22, 1.3, 0.02).at(0, 0.3, 0); for (const x of [-0.6, 0.6]) m.box(0.22, 0.2, 1.1, 0.015).at(x, 0.1, 0); m.around(26, 0.5, () => m.box(0.09, 0.85, 0.03, 0.006).turn(0, X, 0).at(0, 0.86, 0)); m.paint(IRON, 'metal'); for (const y of [0.55, 0.86, 1.18]) m.cylinder(0.535, 0.045, { sides: 28 }).at(0, y, 0); m.paint('#2a1420'); m.cylinder(0.47, 0.02).at(0, 1.2, 0); m.paint('#6d4a2c', 'wood'); m.cylinder(0.46, 0.12).at(0, 1.3, 0); m.box(0.7, 0.16, 0.22, 0.015).at(0, 1.44, 0)
    for (const x of [-0.68, 0.68]) m.box(0.16, 2.1, 0.2, 0.015).at(x, 1.3, 0); m.box(1.75, 0.26, 0.28, 0.02).at(0, 2.3, 0); m.paint('#8b8f8c', 'metal'); m.cylinder(0.06, 1.2).at(0, 1.95, 0); m.paint('#6d4a2c', 'wood'); m.cylinder(0.035, 1.5).turn(0, 0.5, X).at(0, 1.72, 0); m.paint('#4a2c1a', 'wood'); m.cylinder(0.3, 0.32, { top: 0.34, sides: 16 }).at(0, 0.16, 0.92); m.paint('#3a0d18', 'gloss'); m.cylinder(0.29, 0.01).at(0, 0.29, 0.92)
  },
  tub(m) { m.paint(OAK, 'wood'); m.cylinder(0.6, 0.62, { top: 0.68, sides: 22 }).at(0, 0.31, 0); m.paint(IRON, 'metal'); for (const y of [0.14, 0.46]) m.cylinder(0.62 + y * 0.1, 0.045, { sides: 22 }).at(0, y, 0); m.paint('#2a0f1c', 'gloss'); m.cylinder(0.6, 0.02).at(0, 0.61, 0); const r = m.rng; for (let i = 0; i < 60; i++) { const a = r.range(0, 6.28), q = Math.sqrt(r.next()) * 0.54; m.paint(r.pick(['#3d1630', '#2a1030', '#54203c']), 'gloss'); m.ball(0.032, 6).at(Math.cos(a) * q, 0.63 + r.range(0, 0.05), Math.sin(a) * q) } },
  corks(m) { const r = m.rng; for (let i = 0; i < 17; i++) { const a = r.range(0, 6.28), q = Math.sqrt(r.next()) * 0.4; m.paint(r.pick(['#a5805a', '#8f6a48', '#6e2a30']), 'matte'); m.cylinder(0.012, 0.042, { sides: 8 }).turn(X, r.range(0, 6.28), 0).at(Math.cos(a) * q, 0.012, Math.sin(a) * q) } m.paint('#2f4a30', 'gloss'); for (let i = 0; i < 9; i++) { const a = r.range(0, 6.28), q = r.range(0.05, 0.3); m.box(r.range(0.02, 0.06), 0.004, r.range(0.015, 0.05), 0).turn(r.range(-0.3, 0.3), r.range(0, 6), 0).at(Math.cos(a) * q, 0.008, Math.sin(a) * q) } },
  crate_broken(m) { const r = m.rng; m.paint(OAK, 'wood'); m.box(0.62, 0.02, 0.42, 0.003).at(0, 0.012, 0); for (const y of [0.09, 0.2]) m.box(0.62, 0.085, 0.016, 0.003).turn(-0.08, 0, 0).at(0, y, -0.205); m.box(0.016, 0.085, 0.42, 0.003).turn(0, 0, 0.1).at(-0.3, 0.09, 0); for (let i = 0; i < 6; i++) m.box(r.range(0.25, 0.6), 0.016, 0.085, 0.003).turn(r.range(-0.1, 0.1), r.range(0, 3.1), r.range(-0.05, 0.05)).at(r.range(-0.35, 0.45), 0.03 + i * 0.014, r.range(0.05, 0.45)) },
  glass_wine(m) { m.paint('#cfd8d4', 'gloss'); m.cylinder(0.034, 0.004).at(0, 0.002, 0); m.cylinder(0.004, 0.08).at(0, 0.044, 0); m.lathe([[0.006, 0.08], [0.03, 0.1], [0.038, 0.13], [0.034, 0.17], [0.032, 0.17], [0.036, 0.13], [0.028, 0.104]], 12); m.paint('#4a0c18', 'gloss'); m.lathe([[0, 0.085], [0.027, 0.1], [0.034, 0.125], [0, 0.126]], 12) },
}
export const UNDER_WALL = ['signal', 'culvert'], UNDER_TOP = ['clock_station']

// ---- rooms ----
/** Every so many metres along the walls that want says, from the middle outwards. */
function along(d: Dresser, every: number, want: (b: Bay) => boolean, fn: (b: Bay, i: number) => boolean) {
  const lines = new Map<object, Bay[]>(); for (const b of d.bays) if (!b.hole && want(b)) { const l = lines.get(b.run); l ? l.push(b) : lines.set(b.run, [b]) }
  for (const l of lines.values()) { l.sort((a, b) => a.s - b.s); let last = -1e9, i = 0; for (const b of l) if (b.s - last > every - 0.1 && fn(b, i)) { last = b.s; i++ } }
}
export const ROOMS: Record<string, (d: Dresser) => void> = {
  platform(d) {
    d.level.boards?.station(d); const seats = d.free((b) => b.left > 0.95 && b.right > 0.95); let n = Math.round(Math.max(d.w, d.d) / 6)
    for (const b of seats) { if (n <= 0) break; if (d.back('bench_station', b)) { d.used.add(b); n--; if (d.rng.chance(0.4)) d.put('bin_station', b.x + b.dx * 1.3 + b.nx * 0.45, b.z + b.dz * 1.3 + b.nz * 0.45) } } d.wall(['vending', 'real_fire_extinguisher'], 1); d.corner(['real_cardboard_box', 'bag_rubbish', 'debris'], d.wear > 0.3 ? 2 : 0)
    if (d.wear > 0.3) d.strew(['papers', 'debris', 'papers', 'tile_fallen'], Math.round(d.w * d.d / 34), { edge: true }); const { x, z } = d.room.center, y = d.y + Math.min(d.tall - 0.1, 3.9), up = d.level.vaults?.top(d.room.id, x, z) ?? y; d.level.place('clock_station', x, y, z, d.room.way === 'x' ? X : 0, { room: d.room.id, floor: d.room.floor, top: true, far: 70 }); if (up > y + 0.05 && up < 99) d.level.stills.box(ROD, 0.05, up - y + 0.05, 0.05, x, (up + y) / 2, z, { room: d.room.id, top: true, far: 70, round: 0 })
  },
  tunnel(d) { if (d.wear > 0.3) for (const c of d.room.cells) if (d.rng.chance(0.16 + d.wear * 0.12)) { const e = d.rng.chance(0.5) ? 1 : -1, o = d.level.cell - d.level.skin.thick / 2 - 0.55, x = d.level.read.storeys[c.floor].kind(c.col + 1, c.row) === 'track'; d.put(d.rng.pick(['debris', 'debris', 'real_cardboard_box', 'bag_rubbish', 'bucket']), c.pos.x + (x ? d.rng.range(-1, 1) : e * o), c.pos.z + (x ? e * o : d.rng.range(-1, 1)), d.rng.range(0, 6)) } },
  passage(d) { d.level.boards?.passage(d); d.wall(['bench_station'], Math.round(Math.max(d.w, d.d) / 16)); if (d.wear > 0.3) d.strew(['papers', 'debris', 'tile_fallen'], Math.round(d.room.cells.length / 3), { edge: true }) },
  casks(d) { along(d, 2.3, (b) => !d.used.has(b) && b.left > 1 && b.right > 1, (b) => d.back('tun', b) && !!d.used.add(b)); d.wall(['cask_rack', 'cask_rack', 'bottle_wall'], 2 + Math.round(d.w * d.d / 40)); d.corner(['barrel', 'crate_wood', 'bucket_wood'], 3) },
  bottles(d) { for (const b of d.free((b) => b.left > 1.05 && b.right > 1.05)) if (d.back('bottle_wall', b)) d.used.add(b); const m = d.middle(2.6, 1.6); if (m) d.put('cask_rack', m.x, m.z, m.yaw); d.corner(['crate_wood', 'barrel'], 2) },
  tasting(d) {
    const [w, h, t] = d.size('table_large'), m = d.middle(w + 0.6, t + 1.9); if (m) { d.put('table_large', m.x, m.z, m.yaw); const c = Math.cos(m.yaw), s = Math.sin(m.yaw); for (const e of [-1, 1]) d.put('bench', m.x + e * (t / 2 + 0.32) * s, m.z + e * (t / 2 + 0.32) * c, m.yaw, { gap: -0.1, with: true }); d.top(['glass_wine', 'glass_wine', 'real_bottle_wine_1', 'glass_wine', 'plate', 'real_bottle_wine_3', 'glass_wine'], 12, m.x, m.z, m.yaw, w - 0.2, t - 0.2, h); d.lamp('candles', m.x, h, m.z, m.yaw, { power: 1.4 }) }
    d.wall(['bottle_wall', 'cask_rack', 'bottle_wall'], 2 + Math.round(d.w * d.d / 34)); d.wall(['tun'], 1); d.corner(['barrel', 'crate_wood'], 2)
  },
  press(d) { const m = d.middle(2.2, 2.4); if (m) d.put('wine_press', m.x, m.z, m.yaw); d.wall(['tub', 'cask_rack', 'tub'], 3); d.corner(['tub', 'bucket_wood', 'crate_wood'], 3); d.wall(['tun'], 1) },
  cellarway(d) { along(d, 6, (b) => !d.used.has(b) && d.side(b) && b.left > 1 && b.right > 1, (b) => d.back(d.rng.pick(['cask_rack', 'bottle_wall', 'barrel']), b) && !!d.used.add(b)) },
}

// ---- light ----
const ROD: Surf = { tint: '#26282a', metal: 0.3, rough: 0.55 }
const metroLight = (d: Dresser) => {
  const { room } = d; if (room.way && room.narrow) { wallLights(d, 'cage', 2.75, 9, { power: 1.1 }); return } if (room.narrow || room.kind === 'corridor') { ceilingLights(d, 'tube', 6, { power: 0.8 }); return }
  if (!room.way) { ceilingLights(d, 'tube', 5, { power: 0.9 }); return }
  // Two rows of tubes hang over the length of a platform.
  const x = room.way === 'x', long = x ? d.w : d.d, wide = x ? d.d : d.w, n = Math.max(2, Math.round(long / 5)); for (const e of [-0.24, 0.24]) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n * long - long / 2, v = e * wide, px = room.center.x + (x ? u : v), pz = room.center.z + (x ? v : u), y = d.y + Math.min(d.tall, 3.6), top = d.level.vaults?.top(room.id, px, pz) ?? y; d.lamp('tube', px, y - d.y, pz, x ? 0 : X, { power: 0.8 }); if (top < 99) for (const s of [-0.45, 0.45]) d.level.stills.box(ROD, 0.014, top - y + 0.05, 0.014, px + (x ? s : 0), (top + y) / 2, pz + (x ? 0 : s), { room: room.id, top: true, far: 40, round: 0 })
  }
}

const BLUE = '#1f4668', DOORWAY = { s: M.iron('#7c7f7a'), w: 0.12, out: 0.05 }
export const UNDERGROUND = {
  metro: {
    era: 'new', litter: ['papers', 'debris', 'papers', 'tile_fallen', 'papers', 'real_cardboard_box'], star: 'bulkhead', wear: 0.55, exits: true, about: 'Tiled stations under wide vaults, round tunnels with rails, ways between them; ~ is the track, a step of 0.9 m below the floor.', ground: 'stone', ambience: 'water_drip', door: 'rusty', doorColor: '#6d7a72', locked: 'blast', tracks: ['tunnel', 'platform'],
    mood: { haze: 0.013, air: '#0b0e10', fill: '#9aa6ac', fillPower: 0.12, bounce: 1.5, lift: 0.12, least: 0.85, night: '#9fb0c0' }, spare: ['bulkhead', 9, 0.6],
    skin: {
      cell: 3, thick: 2, tall: 3.3, wallGap: 0.06, wall: [{ s: glazed(BLUE), to: 1.05, out: 0.012 }, { s: glazed() }], cap: { tint: '#0f1112', metal: 0.3, rough: 0.55 }, floor: { map: 'tiles_slate', tile: 2.4, tint: '#a9a79e', tone: 0.35, rough: 0.5, wet: 0.5, grime: 0.4 }, other: M.vinyl(), ceil: glazed('#dedacd', { wet: 0.5 }), moldings: [{ s: glazed('#16334c'), pts: [[-0.02, 0.17], [0.03, 0.17], [0.04, 0.15], [0.04, 0]] }],
      vault: { from: 1.45, round: true }, door: { w: 1.25, h: 2.2, top: 'flat', frame: DOORWAY, reveal: glazed('#cfcabb') }, arch: { w: 2.5, h: 2.75, top: 'arch', frame: { s: glazed('#16334c'), w: 0.16, out: 0.03 }, reveal: glazed('#cfcabb') }, portal: { w: 3.3, h: 3.5, top: 'arch', frame: { s: M.boarded('#8f8c82'), w: 0.24, out: 0.08 }, reveal: M.boarded('#7d7a72') }, window: { w: 1.7, h: 2.1, sill: 1.05, top: 'flat', frame: DOORWAY },
      pool: { kind: 'track', depth: 0.9, level: 0, s: M.boarded('#77746b'), bed: { map: 'gravel', tile: 2.2, tint: '#8d857a', tone: 0.4, wet: 0.55, bump: 1.4 } }, stairs: { s: { map: 'terrazzo', tile: 1.3, tint: '#a9a49a' }, side: glazed(BLUE) }, pillar: { s: glazed(), r: 0.32, every: 2, base: 0.3, cap: 0.2 },
    },
    paint: {
      platform: { vault: { from: 1.9 }, air: ['#0b0e10', 0.0055] }, passage: { air: ['#0b0e10', 0.009] },
      tunnel: { wall: [{ s: M.boarded('#8a877d', { runs: 0.6 }) }], ceil: M.boarded('#7f7c73', { wet: 0.6, runs: 0.5 }), moldings: [], vault: { from: 0.95, ring: { s: M.iron('#6f716c'), w: 0.22, d: 0.11, every: 1.5 } }, air: ['#090b0c', 0.014] },
      tickethall: {}, controls: { vault: false }, switchroom: { vault: false }, stores: { vault: false }, washroom: { vault: false }, foreman: { vault: false }, pumps: { vault: false },
    },
    light: metroLight, rooms: { tickethall: 0.6, controls: 0.7, switchroom: 1, stores: 0.8, washroom: 0.7, foreman: 0.7, pumps: 0.7 }, corridor: 'passage',
  },
  winecellar: {
    star: 'candelabra', litter: ['crate_broken', 'corks', 'straw', 'straw'], about: 'Brick barrels on low walls: great casks, walls of bottles, a long table by candlelight.', ground: 'stone', ambience: 'tavern', door: 'wood', locked: 'bars', mood: { haze: 0.008, air: '#241812', fill: '#b89a80', fillPower: 0.3, bounce: 1.9 },
    skin: {
      cell: 3, thick: 1.2, tall: 3.3, wallGap: 0.1, wall: [{ s: stone('#b0a390', { map: 'stone_wall', tile: 2.6 }), to: 1.15, out: 0.03 }, { s: brick('#d8c0ac') }], cap: { tint: '#121110', rough: 1 }, floor: { map: 'cobblestone', tile: 2.6, tint: '#b8aa98', tone: 0.4, grime: 0.4, wet: 0.3 }, other: { map: 'planks_old', tile: 2, tint: '#c0a07c' }, ceil: brick('#cdb29c'), moldings: [{ s: stone('#a89c8a'), pts: [[-0.1, 0.3], [0.05, 0.3], [0.09, 0.24], [0.09, 0]] }],
      vault: { from: 1.15, ring: { s: brick('#c2a48e'), w: 0.5, d: 0.16, every: 3 } }, door: { w: 1.6, h: 2.35, top: 'arch', frame: { s: stone('#b0a390'), w: 0.24, out: 0.07 } }, window: { w: 1, h: 2.1, sill: 1.3, top: 'arch', frame: { s: stone('#b0a390'), w: 0.16, out: 0.05 } }, pool: { kind: 'water', depth: 0.4, level: 0.12, s: stone('#8a8070') }, stairs: { s: stone('#b0a390') },
      ribs: { s: brick('#c2a48e'), kind: 'arch', w: 0.5, h: 0.3, every: 1, pillar: { s: stone('#b5a894'), r: 0.4, every: 2, base: 0.4, cap: 0.3 } },
    },
    light(d) { wallLights(d, 'torch', 1.75, 6, { power: 0.8 }); if (d.big > 7) ceilingLights(d, 'chandelier', 8, { power: 0.8 }) }, rooms: { casks: 2, bottles: 1.4, tasting: 1.2, press: 0.9 }, corridor: 'cellarway',
  },
} satisfies Record<string, Style>
