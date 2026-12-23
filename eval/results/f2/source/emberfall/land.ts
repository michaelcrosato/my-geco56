import { type Game } from 'geco'
import { AT, BEACONS, BRAZIERS, IDS, LANTERNS, RELICS, SIZE, type P2 } from './data'
import { type Models } from './models'

const sm = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const far = (x: number, z: number, p: P2) => Math.hypot(x - p[0], z - p[1])
export const ISLES: [number, number, number][] = [[AT.mire[0], AT.mire[1], 9], [54, -30, 9], ...LANTERNS.map((l) => [l.at[0], l.at[1], 6] as [number, number, number]), [112, -26, 5], [76, -14, 6], [68, -26, 5], [92, -56, 4], [118, -8, 4]]

/** The shape of the valley: a drowned hollow, a high ridge, and a crater behind the gate. */
function height(x: number, z: number, natural: number) {
  let h = 2 + Math.max(-1, natural) * 0.55
  const dr = far(x, z, AT.ridge); h = mix(h, 15 + Math.min(1, natural * 0.1), sm(1 - (dr - 19) / 29))
  const dm = far(x, z, [88, -28]); if (dm < 48) { const k = sm(1 - (dm - 30) / 14); let low = -0.42; for (const [a, b, r] of ISLES) low = Math.max(low, mix(-0.42, 0.75, sm(1 - (Math.hypot(x - a, z - b) - r * 0.72) / (r * 0.5)))); h = mix(h, low, k) }
  const dv = far(x, z, AT.village); h = mix(h, 2.2, sm(1 - (dv - 20) / 14)); h = mix(h, 2.6, sm(1 - (far(x, z, AT.hearth) - 11) / 12))
  const da = far(x, z, AT.arena); h = mix(h, 5, sm(1 - (da - 24) / 26)); if (Math.abs(x) < 9 && z < AT.arena[1]) h = mix(h, 5, sm((z - 58) / 16))
  const gap = z < AT.arena[1] ? sm((Math.abs(x) - 7) / 5) : 1; h += 15 * sm((da - 23.5) / 7) * sm(1 - (da - 31) / 8) * gap
  return h
}

export function land(g: Game, m: Models) {
  const w = g.world({
    biome: 'autumn', size: SIZE, seed: 'emberfall', hills: 0.6, water: false, trees: 0.55, grass: 0.8, landmarks: false, edge: 'mountains', height, time: 18, weather: 'ash',
    flat: [{ at: AT.hearth, r: 10 }, { at: AT.village, r: 17 }, { at: AT.meadow, r: 7 }, ...IDS.filter((i) => i !== 'mire').map((i) => ({ at: BEACONS[i].at, r: 11 })), { at: AT.giant, r: 10 }, { at: AT.arena, r: 22 }],
    paths: [[AT.hearth, [3, -88], [-2, -66], [0, -48], [-3, -32], [2, -8], [0, 14]], [[4, 20], [2, 44], [0, 66], [0, 84]], [[4, -44], [26, -38], [46, -32], [58, -30]], [[-5, -40], [-28, -30], [-52, -22], [-74, -18]], [[4, 16], [22, 26], [38, 40], [54, 50], [63, 57]], [[-4, 18], [-24, 36], [-44, 50], [-56, 54]]], width: 3,
  })
  g.water({ area: { at: [88, -28], r: 41 }, level: 0, dig: false, kind: 'swamp', color: '#3d8a86', deep: '#143c42', clear: 0.55, plants: false })
  w.clear(AT.cinder, 40); w.clear(AT.arena, 26); w.clear([0, 74], 14); w.clear(AT.mire, 12)
  const keep: [number, number, number][] = [[AT.cinder[0], AT.cinder[1], 13], [-52, -22, 5], [-64, -20, 4], [-108, -34, 3], [-100, 2, 2], [-74, -44, 2]]
  // Cinderwood: burnt trunks over glowing ground.
  g.scatter(['tree_black', 'tree_dead', 'tree_black'], { count: 85, from: AT.cinder, r: 40, avoid: keep, scale: [0.8, 1.5], seed: 3 }); g.scatter(['stump', 'log', 'rock'], { count: 34, from: AT.cinder, r: 36, avoid: keep, seed: 4 })
  for (const p of [[-70, -30], [-76, -2], [-98, -14], [-88, -40], [-104, -24], [-66, -8]] as P2[]) { g.fx('embers', [p[0], g.groundAt(p[0], p[1]) + 0.3, p[1]], { scale: 2.2, sfx: false }); g.fx('smoke', [p[0], g.groundAt(p[0], p[1]), p[1]], { scale: 1.1, amount: 0.4, sfx: false, light: false }) }
  // The Mire
  g.scatter(['willow', 'tree_dead'], { count: 16, from: AT.mire, r: 42, avoid: [[86, -28, 15], ...ISLES], seed: 5 }); g.scatter(['reeds', 'lily', 'reeds'], { count: 90, from: AT.mire, r: 38, avoid: [[86, -28, 9]], seed: 6, body: 'none' })
  g.fx('mist', [88, 0.6, -28], { scale: 5, sfx: false }); g.fx('mist', [72, 0.6, -40], { scale: 4, sfx: false }); g.fx('fireflies', [88, 1.5, -20], { scale: 4, sfx: false })
  // Windscar
  g.scatter(['pine_tall', 'pine', 'pine_small'], { count: 34, from: AT.ridge, r: 40, avoid: [[AT.ridge[0], AT.ridge[1], 17], [44, 45, 7], [54, 50, 6], [31, 33, 6], [38, 40, 5]], seed: 8 }); g.scatter(['rock_tall', 'rock_big', 'slab'], { count: 24, from: AT.ridge, r: 34, avoid: [[AT.ridge[0], AT.ridge[1], 14], [44, 45, 6], [54, 50, 5], [38, 40, 5], [84, 74, 3], [48, 76, 2], [60, 54, 5]], seed: 9 })
  g.grass({ at: AT.ridge, r: 14, kind: 'bell' }); g.grass({ at: AT.meadow, r: 17, kind: 'daisy' }); g.grass({ at: AT.giant, r: 15, kind: 'lavender' })
  // The Crown of Ash
  g.scatter(['rock_tall', 'spire', 'rock_big'], { count: 26, area: [-34, 78, 34, 142], avoid: [[0, 108, 22.5], [0, 82, 13]], steep: 4, seed: 10 })
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2, x = AT.arena[0] + Math.sin(a) * 21, z = AT.arena[1] + Math.cos(a) * 21; if (z < 91 && Math.abs(x) < 9) continue; (i % 3 ? m.column(3 + i % 4, i % 2) : m.column(6, 1)).put({ pos: [x, z], rot: a }) }

  // The village
  const at = (x: number, z: number) => [x, z] as P2, H: [number, number, number][] = [[14, -50, -1.3], [-14, -52, 1.5], [15, -28, -2], [-16, -33, 1.2], [-9, -18, 2.8], [11, -15, 3.4]]
  H.forEach(([x, z, r], i) => m.house(i).put({ pos: at(x, z), rot: r }))
  m.arch.put({ pos: [0, -61], rot: 0.05 }); m.arch.put({ pos: [27, -38], rot: 1.4, scale: 0.9 }); m.arch.put({ pos: [-26, -31], rot: 1.35, scale: 0.9 })
  g.prop('low_well', { pos: [6, -40], scale: 1.6 }); g.prop('cart', { pos: [-7, -44], rot: 0.7 }); for (const [x, z] of [[9, -55], [10, -54.2], [-9, -47], [17, -40]]) g.prop('barrel', { pos: at(x, z), tag: 'crate', hp: 8 }); for (const [x, z] of [[-10, -46.4], [16, -41.2], [21, -53.6]]) g.prop('crate_wood', { pos: at(x, z), tag: 'crate', hp: 8 })
  for (const [x, z, r] of [[7, -74, 0.4], [-8, -78, 1.2], [-6, -94, 0.2], [9, -58, 0.9], [36, -24, 0.5], [-38, -36, 0.8], [18, 8, 1], [-14, 6, 2.2], [14, 46, 0.3], [-12, 48, 1.8]]) m.wall.put({ pos: at(x, z), rot: r })
  for (const [x, z, h, v] of [[4.6, -99, 3.4, 1], [-4.6, -99, 2, 0], [5, 6, 2.4, 0], [-5.5, 8, 4.4, 1], [5.4, 50, 4.6, 1], [-5.4, 50, 2.6, 0], [5.6, 71, 4.6, 1], [-5.6, 71, 4.6, 1], [48, -36, 2.8, 0], [48, -25, 4, 1], [-46, -28, 2, 0], [-46, -17, 3.6, 1], [60, 66, 3.8, 1], [76, 57, 2.4, 0], [76, 69, 4.4, 1]]) m.column(h, v).put({ pos: at(x, z) })
  // The hearth
  m.stall.put({ pos: [6, -110], rot: -1.2 }); g.prop('low_campfire', { pos: [3.4, -113.4], scale: 1.2, body: 'none' }); g.fx('fire', [3.4, g.groundAt(3.4, -113.4) + 0.2, -113.4], { sfx: false }); g.prop('barrel', { pos: [8.4, -109] }); g.prop('crate_wood', { pos: [8.2, -111.4], rot: 0.3 })
  // Landmarks
  m.oathblade.put({ pos: [0, w.height(0, 22) - 0.3, 22], rot: [0.05, 0.35, 0.13] }); m.giant.put({ pos: AT.giant, rot: 2.6 }); m.chapel.put({ pos: [86, 0.35, -26], rot: 0 })
  return w
}
export const lanternAt = LANTERNS.map((l) => l.at)
export { BRAZIERS, RELICS }
