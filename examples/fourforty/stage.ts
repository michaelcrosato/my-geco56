// What stands in the hall, all of it drawn here: a tuning fork in tails, five strings over the neck of something enormous, and an orchestra as large as houses.
import { hook, THREE, type Game, type Sculpture } from 'geco'

/** Metres of one beat of music: one fret of the neck. And from string to string. */ export const BEAT = 5.5, WIDE = 2.1
const GOLD = '#d9a441', EBONY = '#1d1416', CREAM = '#efe3c8', WINE = '#7c1f2e', VARNISH = '#9c4a1c'

/** He stands on his prongs. Front along +Z; what moves are parts. */
export const fork = (g: Game) => g.model((m) => {
  for (const [name, x] of [['left', 0.17], ['right', -0.17]] as const) m.part(name, [x, 0.86, 0], () => { m.paint('#c3d3e6', 'chrome'); m.box(0.105, 0.8, 0.13, 0.025).at(x, 0.42, 0); m.ball(0.075, 12).at(x, 0.84, 0) })
  m.paint('#c3d3e6', 'chrome'); m.tube(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [Math.cos(a) * 0.17, 0.86 + Math.sin(a) * 0.16, 0] as [number, number, number] }), 0.062, 12); m.cylinder(0.05, 0.42, { sides: 14 }).at(0, 1.2, 0); m.ball(0.17, 20).at(0, 1.52, 0)
  // His tails: a coat round the stem, a collar and a bow.
  m.paint('#17151c', 'cloth'); m.lathe([[0.17, 0.98], [0.2, 1.06], [0.17, 1.24], [0.1, 1.34], [0.05, 1.36]], 20); for (const [name, x] of [['tailL', 0.075], ['tailR', -0.075]] as const) m.part(name, [x, 1.06, -0.13], () => { m.paint('#17151c', 'cloth'); m.plate([[-0.075, 0], [0.075, 0], [0.05, -0.36], [0, -0.44], [-0.05, -0.36]], 0.03).at(x, 1.07, -0.16) })
  m.paint('#ffffff', 'cloth'); m.cylinder(0.105, 0.07, { top: 0.085, sides: 18 }).at(0, 1.36, 0); m.plate([[-0.05, 0], [0.05, 0], [0, -0.2]], 0.03).at(0, 1.32, 0.13); m.paint('#d8243c', 'cloth'); m.both(() => m.plate([[0, 0.012], [0.11, 0.06], [0.11, -0.06], [0, -0.012]], 0.045).at(0, 1.36, 0.115)); m.ball(0.028, 10).at(0, 1.36, 0.13)
  m.both(() => { m.paint('#101014', 'gloss'); m.ball(0.032, 14).scale(1, 1.5, 0.6).at(0.062, 1.54, 0.152); m.paint('#ffffff', 'glow'); m.ball(0.0095, 8).at(0.068, 1.56, 0.172) }); m.paint('#17151c', 'gloss'); m.tube([[-0.04, 1.468, 0.158], [0, 1.455, 0.162], [0.04, 1.468, 0.158]], 0.008, 8)
}, { shade: 0.6 })

/** The strings, thick to thin. ring(i, at) strikes one: light runs along it, both ways, and it swings until it is still. */
export function strings(g: Game) {
  const at = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 99)), tile = new THREE.Group(), add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; tile.add(o) }
  const neck = g.model((m) => {
    m.paint(EBONY, 'gloss'); m.box(5 * WIDE + 0.5, 0.5, BEAT, 0).at(0, -0.42, 0); m.paint(CREAM, 'gloss'); m.both(() => m.box(0.14, 0.52, BEAT, 0).at(2.5 * WIDE + 0.3, -0.42, 0))
    m.paint(GOLD, 'gold'); m.box(5 * WIDE + 0.4, 0.09, 0.13, 0.03).at(0, -0.16, -BEAT / 2 + 0.1); m.paint('#f3efe4', 'gloss'); m.both(() => m.cylinder(0.2, 0.03, { sides: 28 }).at(WIDE * 0.5, -0.165, 0))
  }).copy(); tile.add(neck)
  at.forEach((v, i) => {
    const r = 0.095 - i * 0.013, geo = new THREE.CylinderGeometry(r, r, BEAT, 10, 22, true).rotateX(Math.PI / 2), mat = hook(new THREE.MeshStandardMaterial({ color: i < 3 ? '#c98f4e' : '#e6dccb', roughness: 0.32, metalness: 0.85 }), {
      name: 'string', uniforms: { hit: { value: v } }, defs: 'fn swing(at: vec3f, h: vec4f) -> vec2f { let d = distance(at, h.xyz); let front = h.w * 70.0; let on = smoothstep(front, front - 4.0, d) * exp(-d * 0.02); return vec2f(on * exp(-h.w * 2.4) * smoothstep(0.0, 3.0, d), exp(-abs(d - front) * 0.45) * exp(-h.w * 1.1)); }',
      world: 'w += wn * swing(w, m.hit).x * 0.13 * (0.6 + 0.4 * sin(g.time * 90.0 + w.x + w.z));', surface: `${i < 3 ? 's.albedo *= 0.78 + 0.3 * abs(sin(v.at.x * 46.0 + v.at.z * 46.0)) * exp(-spot.depth * 0.12);' : ''} let q = swing(v.at, m.hit); s.glow += vec3f(1.0, 0.62, 0.22) * (q.x * 1.6 + q.y * 7.0);`,
    }); add(geo, mat, (2 - i) * WIDE, 0, 0)
  })
  return { tile, ring(i: number, p: { x: number; y: number; z: number }) { at[i].set(p.x, p.y, p.z, 0) }, frame(dt: number) { for (const v of at) v.w += dt } }
}

/** A note that lies on a string. */
export const note = (g: Game) => g.model((m) => { m.paint('#ffcf4a', 'gold'); m.ball(0.26, 14).scale(1.25, 0.85, 0.6).turn(0, 0, 0.45).at(-0.12, -0.25, 0); m.cylinder(0.034, 0.92, { sides: 8 }).at(0.17, 0.22, 0); m.plate([[0, 0], [0.32, -0.18], [0.27, -0.44], [0.13, -0.26], [0, -0.2]], 0.06).at(0.17, 0.68, 0) })

// ---- in his way ----
/** To be jumped: the bridge of a violin, lying across a string. */
export const bridge = (g: Game) => g.model((m) => { m.paint('#dcb37a', 'wood'); m.plate([[-0.95, 0], [-0.62, 0], [-0.52, 0.2], [-0.2, 0.28], [0.2, 0.28], [0.52, 0.2], [0.62, 0], [0.95, 0], [0.86, 0.52], [0.6, 0.76], [0, 0.86], [-0.6, 0.76], [-0.86, 0.52]], 0.2); m.paint(WINE, 'cloth'); m.both(() => m.box(0.36, 0.05, 0.26).at(0.78, 0.02, 0)) })
/** To slide under: a bow, drawn across. */
export const bow = (g: Game) => g.model((m) => { m.paint(VARNISH, 'gloss'); m.tube([[-1.05, 0.34, 0], [-0.4, 0.27, 0], [0.4, 0.27, 0], [1.05, 0.34, 0]], 0.055, 10); m.paint('#f6f0df', 'cloth'); m.box(2.1, 0.05, 0.2, 0.01).at(0, 0.06, 0); m.paint('#17151c', 'gloss'); m.box(0.2, 0.28, 0.22, 0.04).at(0.94, 0.18, 0); m.paint(GOLD, 'gold'); m.ball(0.05, 10).at(0.94, 0.18, 0.12) })
/** To go round: a metronome that has stopped. */
export const metronome = (g: Game) => g.model((m) => {
  m.paint(VARNISH, 'gloss'); m.cylinder(0.98, 2.2, { top: 0.45, sides: 4 }).turn(0, Math.PI / 4, 0).at(0, 1.2, 0); m.paint('#2a1712', 'gloss'); m.box(1.55, 0.18, 1.55, 0.04).at(0, 0.1, 0); m.paint(GOLD, 'gold'); m.ball(0.13, 12).at(0, 2.42, 0)
  m.group(() => { m.paint(CREAM, 'gloss'); m.plate([[-0.36, 0.2], [0.36, 0.2], [0.18, 1.85], [-0.18, 1.85]], 0.05); m.paint('metal'); m.box(0.05, 1.8, 0.05).turn(0, 0, 0.26).at(-0.2, 1.05, 0.07); m.paint(GOLD, 'gold'); m.box(0.22, 0.2, 0.1, 0.03).turn(0, 0, 0.26).at(-0.32, 1.5, 0.1) }).turn(-0.167, 0, 0).at(0, 0.18, 0.69)
})
/** What rolls across: a cymbal. */
export const cymbal = (g: Game) => g.model((m) => { m.paint(GOLD, 'gold'); m.lathe([[0.48, 0], [0.3, 0.05], [0.14, 0.08], [0.12, 0.14], [0.03, 0.17]], 28).turn(Math.PI / 2, 0, 0).at(0, 0.48, 0) })

// ---- the orchestra, on both sides, its feet in the dark ----
const FOOT = -15
export const pipes = (g: Game, n = 7) => g.model((m) => { m.row(n, 1.7, (i) => { const k = 1 - Math.abs(i - (n - 1) / 2) / n, h = 13 + k * 17, r = 0.55 + k * 0.22; m.paint(i % 2 ? '#c9b27a' : '#d8c48f', 'gold'); m.cylinder(r, h, { sides: 20 }).at(0, FOOT + 6 + h / 2, 0); m.cylinder(0.14, 6, { top: r, sides: 20 }).at(0, FOOT + 3, 0); m.paint('#17100f'); m.box(r * 1.25, 0.55, 0.3).at(0, FOOT + 7.2, r * 0.86) }); m.paint(WINE, 'gloss'); m.box(n * 1.7 + 0.8, 1, 2.2, 0.2).at(0, FOOT + 5.6, -0.1) })
/** The body of a cello, seen from the front. */
const outline = (k: number) => { const half = [[0, 4.6], [1.6, 4.35], [2.35, 3.4], [2.05, 2.3], [1.5, 1.5], [1.5, 0.3], [2.3, -0.7], [2.95, -2.1], [2.6, -3.7], [1.5, -4.6], [0, -4.8]], round = new THREE.SplineCurve([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y]), half[0]].map(([x, y]) => new THREE.Vector2(x * k, y * k))).getPoints(48); return round.slice(1).reverse().map((p) => [p.x, p.y] as [number, number]) }
export const cello = (g: Game) => g.model((m) => {
  m.paint(VARNISH, 'gloss'); m.plate(outline(1.5), 1.7, 0.25).at(0, -3, 0); m.paint('#b9622a', 'gloss'); m.plate(outline(1.38), 0.3, 0.12).at(0, -3, 0.85); m.paint('#17100f', 'gloss'); m.both(() => m.tube([[1.55, -1.4, 1.06], [1.3, -1.9, 1.06], [1.75, -3.4, 1.06], [1.5, -4, 1.06]], 0.13, 8)); m.box(1, 13, 0.35, 0.05).at(0, 5.6, 1.2); m.plate([[-0.6, 0], [0.6, 0], [0.28, -3.6], [-0.28, -3.6]], 0.3).at(0, -5.4, 1.15)
  m.paint('#dcb37a', 'wood'); m.plate([[-1.2, 0], [1.2, 0], [0.8, 1], [-0.8, 1]], 0.22).at(0, -3.6, 1.35); m.paint('#e6dccb', 'metal'); m.row(4, 0.24, () => m.box(0.04, 17, 0.04).at(0, 3, 1.75)); m.paint(VARNISH, 'gloss'); m.box(0.9, 3.6, 0.9, 0.2).at(0, 13.2, 0.8); m.cylinder(0.85, 1.1, { sides: 24 }).turn(0, 0, Math.PI / 2).at(0, 15.4, 1); m.both(() => { m.cylinder(0.13, 1.3, { sides: 10 }).turn(0, 0, Math.PI / 2).at(1, 12.6, 0.8); m.cylinder(0.13, 1.3, { sides: 10 }).turn(0, 0, Math.PI / 2).at(1, 13.8, 0.8) })
})
export const drum = (g: Game) => g.model((m) => { m.paint('#b5673a', 'copper'); m.lathe([[0.4, -4.2], [2.6, -3.2], [3.8, -1.4], [4, 0]], 40); m.paint(CREAM, 'cloth'); m.cylinder(3.95, 0.16, { sides: 48 }).at(0, 0.05, 0); m.paint('metal'); m.ring(4.05, 0.13).at(0, 0.05, 0); m.around(8, 4.15, () => { m.cylinder(0.09, 1.4, { sides: 8 }).at(0, -0.5, 0); m.box(0.5, 0.09, 0.09).at(0, 0.24, 0) }); m.paint('#2a1712', 'gloss'); m.around(3, 2.2, () => m.cylinder(0.2, 11, { sides: 8 }).at(0, -9.4, 0)) })
export const horn = (g: Game) => g.model((m) => { m.paint(GOLD, 'gold'); m.lathe([[4.2, 0.1], [4, 0], [2.6, -0.9], [1.5, -2.6], [0.9, -5], [0.62, -9]], 44).turn(-1.2, 0, 0).at(0, 1, 2); for (const [r, y] of [[2.7, 0], [2.2, 0.35]] as const) m.ring(r, 0.42).turn(Math.PI / 2, 0, 0).at(0, y - 3.4, -3.4); m.pipe([[0, FOOT, -3.4], [0, -5.5, -3.4], [2.4, -4.5, -3.4]], 0.4, 1) })
export const harp = (g: Game) => g.model((m) => {
  m.paint(GOLD, 'gold'); m.tube([[3.2, -7, 0], [3.4, 0, 0], [3.1, 7.4, 0]], 0.42, 14); m.tube([[3.1, 7.4, 0], [1.6, 6, 0], [-0.4, 6.4, 0], [-2.2, 5.2, 0], [-3, 3.4, 0]], 0.44, 14); m.tube([[-3, 3.4, 0], [-1, -2.4, 0], [2.6, -7, 0]], 0.62, 14); m.ball(0.8, 16).at(3.1, 8.2, 0); m.box(3.4, 1, 2.6, 0.2).at(2.4, -7.4, 0)
  m.paint('#f4ead2', 'glow'); m.row(11, 0.48, (i) => { const top = 5.2 + Math.sin(i / 10 * 3.1) * 1.05, low = 1.4 - i * 0.78; m.box(0.035, top - low, 0.035).at(0, (top + low) / 2, 0) })
})
/** A stand with a lit page, beside the way. */
export const stand = (g: Game) => g.model((m) => { m.paint('#17151c', 'metal'); m.cylinder(0.05, 3.4, { sides: 8 }).at(0, -0.6, 0); m.box(1.5, 1, 0.06).turn(-0.35, 0, 0).at(0, 1.45, 0); m.paint(CREAM, 'lamp'); m.box(1.36, 0.92, 0.03).turn(-0.35, 0, 0).at(0, 1.47, 0.05); m.paint('#2a2024'); for (let i = 0; i < 4; i++) m.box(1.2, 0.035, 0.02).turn(-0.35, 0, 0).at(0, 1.2 + i * 0.18, 0.18 - i * 0.065) })
/** The end of the neck: a curtain, drawn aside, and behind it the stage with its carpet. */
export const curtain = (g: Game) => g.model((m) => {
  m.both(() => { m.paint(WINE, 'cloth'); for (let i = 0; i < 9; i++) m.cylinder(0.75, 26, { top: 0.6, sides: 12 }).at(8.4 + i * 1.05, 2 + i * 0.3, Math.sin(i * 1.7) * 0.35); m.paint(GOLD, 'gold'); m.ring(1.5, 0.16).turn(0.3, 0, 0).at(9.2, 1.2, 0.2) })
  m.paint(WINE, 'cloth'); for (let i = -8; i <= 8; i++) m.cylinder(1.1, 4.4 - Math.cos(i * 0.78) * 0.9, { sides: 14 }).at(i * 1.05, 13.2 + Math.cos(i * 0.78) * 0.45, 0.4); m.paint(GOLD, 'gold'); m.box(19, 0.5, 1.2, 0.1).at(0, 15.6, 0.4)
  m.paint('#8f2434', 'cloth'); m.cylinder(14, 0.5, { sides: 72 }).at(0, -0.13, -14.5); m.paint(GOLD, 'gold'); m.ring(14, 0.16).at(0, 0.06, -14.5); m.paint('#5a2c18', 'gloss'); m.cylinder(14.6, 1.4, { sides: 72 }).at(0, -1.1, -14.5)
})
/** Everybody is there: the orchestra stands round the stage behind the curtain. */
export function orchestra(at: { pos: [number, number, number]; rot: number }, all: Sculpture[]) {
  const [x, y, z] = at.pos, dir = at.rot + Math.PI, mid = [x + Math.sin(dir) * 14.5, z + Math.cos(dir) * 14.5]
  return Array.from({ length: 9 }, (_, i) => { const a = dir + (i - 4) * 0.36; return all[i * 2 % all.length].put({ pos: [mid[0] + Math.sin(a) * (22 + i % 2 * 5), y + 1.5 + i % 2 * 2, mid[1] + Math.cos(a) * (22 + i % 2 * 5)], rot: a + Math.PI, scale: 0.62, body: 'none' }) })
}
