// The town at the end of the way that leads out of the gate, and the best kept secret here: nobody in the garden says that one may go there.
// Houses round a well, people at their work, one door that opens, somebody who lives behind it, and a watch tower from which the cloth carries home.
// All of it is built of the garden's few surfaces: so it costs no draw more, and is as solid as it looks.
import { THREE, type Character, type Entity } from 'geco'
import { nearest, type Yard } from './builder'
import { pane, turret } from './castle'
import { lantern, setts } from './garden'
import { casement, HIGH, house, lives, roof, timber } from './houses'
import { TOWN } from './land'
import type { V3 } from './mason'

const LEFT = Math.PI / 2, AIR = { air: true } as const
export function town(all: Yard) {
  const { g } = all, on = (x: number, z: number, turn = 0) => { const [a, , b] = all.to(TOWN[0] + x, 0, TOWN[1] + z); return all.turned([TOWN[0] + x, g.groundAt(a, b) - all.up, TOWN[1] + z], turn) }, y = on(0, 0)
  setts(y, 7.4); well(y); market(y); chapel(on(-4.6, 17, 2.98))
  tall(on(14.9, 9, -2.08), [6.4, 7], 2, ['xwdwx', '/w.w\\', 'xw.wx', '/w.w\\']); tall(on(11.8, -11.5, -0.77), [7.4, 6.6], 2, ['wxdxw', 'x.w.x', 'w./\\.w', 'x.w.x'], true); tall(on(-5.3, -16.4, 0.18), [6, 5], 1, ['w/d\\w', '/w\\', 'x..x', '/w\\']); tall(on(-16.3, 0.6, 1.69), [6.2, 6.6], 2, ['/wdw\\', 'xw.wx', '/w.w\\', 'xw.wx'], true)
  hut(on(-11.2, -9.7, 0.86)); lookout(on(24, -9))
}

// ---- houses ----
/** Stone below and timber above, which stands out over the street: by the middle of its foot, its front along +z. Its walls in letters, as in houses.ts. balcony: under the windows of the upper floor. */
function tall(y: Yard, [w, d]: readonly [number, number], floors: 1 | 2, walls: readonly string[], balcony = false) {
  const out = floors > 1 ? 0.35 : 0, W = w + 2 * out, D = d + 2 * out, foot = floors > 1 ? 2.75 : 0; y.block('paving', [0, -0.35, 0], [w + 1.3, 0.8, d + 1.3])
  if (foot) { y.block('rubble', [0, foot / 2, 0], [w, foot, d]).block('oak', [0, foot, 0], [W + 0.06, 0.2, D + 0.06]); for (const e of [-1, 1]) for (let i = 0; i < 6; i++) y.block('oak', [(i / 5 - 0.5) * (w - 0.3), foot - 0.2, e * (d / 2 + 0.16)], [0.16, 0.2, 0.5], AIR) }
  const up = y.turned([0, foot, 0]); up.block('plaster', [0, HIGH / 2, 0], [W, HIGH, D]); walls.forEach((letters, k) => { const a = k * LEFT, deep = (k % 2 ? W : D) / 2, long = k % 2 ? D : W; timber(up.turned([Math.sin(a) * (deep + 0.01), 0, Math.cos(a) * (deep + 0.01)], a), long, foot ? letters.replace('d', 'w') : letters, foot ? 0.1 : 0.36) })
  roof(up, [W, D], W * 0.52, { over: 0.45, chimney: [W * 0.24, HIGH + W * 0.46, -D * 0.2] })
  // The front: a door with a step and a lantern, windows with flowers.
  const f = y.turned([0, 0, d / 2]), h = 2.05; f.block('oak', [0, h / 2 + 0.05, 0.03], [1.05, h, 0.1], AIR).block('stone', [0, 0.05, 0.45], [1.7, 0.2, 0.8]).block('trim', [0, h + 0.16, 0.05], [1.45, 0.16, 0.24], AIR).block('hands', [0.36, 1.05, 0.1], [0.05, 0.16, 0.06], AIR); for (const s of [-1, 1]) f.block('trim', [s * 0.62, h / 2 + 0.05, 0.04], [0.16, h, 0.2], AIR)
  if (foot) for (const s of [-1, 1]) { casement(f, [s * w * 0.32, 1.5, 0.02], 0.9, 0.95, true); flowers(f, [s * w * 0.32, 0.95, 0.16], 1) }
  if (balcony) { const deep = 1.5 /* less is a rim for a camera, which looks past it from above */, z = deep / 2 - 0.05, b = up.turned([0, 0.25, (D + deep) / 2]); b.block('oak', [0, 0, 0], [W * 0.62, 0.12, deep]).block('hands', [0, 0.95, z], [W * 0.62, 0.09, 0.1]); for (let i = 0; i < 9; i++) b.block('oak', [(i / 8 - 0.5) * W * 0.6, 0.48, z], [0.07, 0.9, 0.07], AIR); for (const s of [-1, 1]) b.block('oak', [s * W * 0.3, 0.48, 0], [0.07, 0.07, deep], AIR).block('oak', [s * W * 0.28, -0.42, -0.35], [0.12, 0.12, 1.1], { tip: -0.8, air: true }); flowers(b, [0, 1.06, z], 2.6) }
  lantern(y, [-w / 2 - 0.55, 0, d / 2 + 0.7])
}
/** A box of flowers, so wide. */
function flowers(y: Yard, [x, up, z]: V3, wide: number) { y.block('oak', [x, up, z], [wide, 0.16, 0.2], AIR).block('leaf', [x, up + 0.13, z], [wide - 0.06, 0.14, 0.2], { air: true, round: 0.05 }); const n = Math.round(wide / 0.16); for (let i = 0; i < n; i++) y.block(i % 3 === 1 ? 'chalk' : i % 3 ? 'hands' : 'push', [x + ((i + 0.5) / n - 0.5) * (wide - 0.1), up + 0.22 + (i % 2) * 0.03, z + (i % 2 - 0.5) * 0.07], [0.09, 0.08, 0.09], { air: true, round: 0.03 }) }
/** A nave, a tower with a pointed roof, windows with a light behind them. */
function chapel(y: Yard) {
  const w = 5.6, d = 9, h = 4.6, t = 1.75, high = 11.5, at = y.turned([0, 0, -3]); y.block('paving', [0, -0.35, -1], [w + 1.6, 0.8, d + 6])
  at.block('stone', [0, h / 2, 0], [w, h, d]).block('trim', [0, h - 0.1, 0], [w + 0.24, 0.24, d + 0.24]); for (const e of [-1, 1]) at.prism('stone', [[-w / 2, 0], [w / 2, 0], [0, 4.2]], 0.5, [0, h, e * (d / 2 - 0.25)]); const tip = Math.atan2(4.2, w / 2), far = w / 2 + 0.35, long = far / Math.cos(tip)
  for (const s of [-1, 1]) { at.block('slate', [s * far / 2, h + 0.16 + 4.2 * (1 - far / w), 0], [d + 0.7, 0.16, long + 0.08], { turn: s * LEFT, tip }); for (const z of [-3, 0, 3]) { at.block('stone', [s * (w / 2 + 0.25), 1.5, z - 1.5], [0.6, 3.1, 0.55]).block('trim', [s * (w / 2 + 0.25), 3.08, z - 1.5], [0.68, 0.1, 0.63]); pane(at, [s * w / 2, 1.5, z], s * LEFT, 0.7, 1.3) } }
  const f = y.turned([0, 0, 2.6]); f.block('stone', [0, high / 2, 0], [t * 2, high, t * 2]); for (const up of [4.2, 8, high]) f.block('trim', [0, up, 0], [t * 2 + 0.3, 0.22, t * 2 + 0.3]); f.drum('slate', [0, high + 0.1, 0], t * 1.72, 7.4, { top: 0, sides: 4 }).drum('oak', [0, high + 7.4, 0], 0.05, 1.3, { sides: 6 }); for (const k of [0, 1, 2, 3]) { const a = k * LEFT; pane(f, [Math.sin(a) * t, 8.9, Math.cos(a) * t], a, 1, 1.2); if (k % 2) pane(f, [Math.sin(a) * t, 5, Math.cos(a) * t], a, 0.5, 1) }
  const arch = (a: number, up: number): [number, number][] => [[-a, 0], [a, 0], [a, up], [a * 0.72, up + a * 0.75], [0, up + a * 1.4], [-a * 0.72, up + a * 0.75], [-a, up]]; f.prism('oak', arch(0.75, 1.7), 0.1, [0, 0.1, t + 0.02], 0, AIR).prism('trim', arch(1, 1.75), 0.3, [0, 0.1, t + 0.04], 0, { air: true, holes: [arch(0.75, 1.7)] }).block('stone', [0, 0.05, t + 0.7], [2.6, 0.2, 1.3]); pane(f, [0, 5, t], 0, 0.8, 1.2); lantern(f, [1.6, 0, t + 0.9])
}
/** The king of the half-ruined castle, who has moved to where the roof keeps the rain out. */
function hut(y: Yard) {
  const { g } = y, W = 6.4, D = 5.2; y.block('paving', [0, -0.3, 0.4], [W + 1, 0.62, D + 2.2]); house(y, { size: [W, D], walls: ['wxdxw', '/w\\', 'x.w.x', '/w\\'], rise: 2.3, chimney: [1.9, 4.6, -1.2] }); y.door({ at: [0, 0, D / 2], look: 'wood' }); y.hint({ at: [0, 1, 0], r: 3.4, pitch: 0.6, distance: 5.4 }); if (g.render.quality.name !== 'low') g.fx('smoke', y.to(1.9, 5.2, -1.2), { scale: 0.8, color: '#f2eee8' }) // seen from the garden: somebody is at home
  // A bed, a table, and what he took along: his chair, his colours.
  y.block('oak', [-2.2, 0.26, -1.4], [1.3, 0.4, 2]).block('chalk', [-2.2, 0.5, -1.5], [1.2, 0.12, 1.8], { round: 0.05 }).block('cloth', [-2.2, 0.54, -1.1], [1.26, 0.13, 1.2], { round: 0.05 }).block('cloth', [0.2, 0.045, 0.3], [2.4, 0.02, 1.7], AIR).block('oak', [1.9, 0.42, 1.2], [0.9, 0.8, 0.9]).block('hands', [1.9, 0.9, 1.2], [0.24, 0.16, 0.24], AIR)
  y.block('cloth', [0.4, 0.45, -1.7], [0.9, 0.12, 0.7]).block('oak', [0.4, 0.2, -1.7], [0.9, 0.4, 0.7]).block('oak', [0.4, 1, -2.1], [0.96, 1.5, 0.12]).drum('hands', [0.4, 1.74, -2.1], 0.12, 0.2, { sides: 8, air: true }).lamp([1.9, 1.5, 1.2], { power: 1, range: 6 })
  let rang = false, n = 0; g.on('great', () => { rang = true }); const says = ['Oh! A guest! And no ladder far and wide.', 'The castle? It rains into every room.', 'There is a bell on my tower. I miss it.', 'Take the tower. The way home is through the air.'] as const, does = ['wave', 'shrug', 'nod', 'point'] as const
  lives(y, [0.4, 0.05, -0.7], () => { const king = g.character('king', { pos: y.to(0.4, 0.05, -0.7), rot: y.turn, skills: true }); return g.use(king, { label: 'Talk', run: (by) => { const i = n++ % says.length; king.look(by); king.do(does[i], by); void g.say('The king', i === 2 && rang ? 'Rang my bell, did you? One hears it up here.' : says[i]) } }), king }, 13 /* behind his walls nobody sees him from afar */)
}
/** Ivy, a ledge that leads round, a ladder: up there one sees over all of the garden. */
function lookout(y: Yard) {
  const at = (a: number, r: number, up: number): V3 => [Math.sin(a) * r, up, Math.cos(a) * r], front = -2, back = front + 2.4; turret(y, [0, 0], 1.9, 11); y.drum('stone', [0, -0.6, 0], 2.9, 5.8).ring('trim', [0, 5, 0], [2.6, 2.98], 0.215)
  y.ivy({ at: at(front, 2.92, 0), size: [2.8, 5.2], rot: front, round: 2.9, bloom: true }); y.ladder({ at: at(back, 2.02, 5.2), rot: back, h: 5.9 })
}

// ---- the square ----
/** A round thing that stands on its rim, such as a wheel: its hub, how large and how thick it is, and the way its axle points. */
const wheel = (y: Yard, [x, up, z]: V3, r: number, deep: number, face: number) => { const rim = (k: number) => Array.from({ length: 14 }, (_, i): [number, number] => [Math.sin(i / 7 * Math.PI) * k, Math.cos(i / 7 * Math.PI) * k]); y.prism('oak', rim(r), deep, [x, up, z], face, { air: true, holes: [rim(r * 0.8)] }).block('dark', [x, up, z], [0.16, 0.16, deep + 0.1], { turn: face, air: true }); for (const a of [0, 1, 2]) { const c = Math.cos(a * Math.PI / 3) * r * 0.86, s = Math.sin(a * Math.PI / 3) * r * 0.86, q = 0.035; y.prism('oak', [[-c - s * q / r, -s + c * q / r], [c - s * q / r, s + c * q / r], [c + s * q / r, s - c * q / r], [-c + s * q / r, -s - c * q / r]], deep * 0.7, [x, up, z], face, AIR) } }
function well(y: Yard) {
  y.drum('stone', [0, -0.1, 0], 1.05, 0.95, { sides: 12 }).ring('trim', [0, 0.85, 0], [0.7, 1.14], 0.1).drum('glass', [0, 0.86, 0], 0.7, 0.03, AIR); for (const s of [-1, 1]) y.block('oak', [s * 0.9, 1.5, 0], [0.13, 1.5, 0.13]).block('tiles', [0, 2.42, s * 0.42], [2.3, 0.09, 1], { tip: s * 0.6, shade: true })
  y.block('oak', [0, 1.95, 0], [1.9, 0.12, 0.12], AIR).block('chalk', [0, 1.5, 0], [0.03, 0.9, 0.03], AIR).drum('oak', [0, 0.98, 0], 0.15, 0.26, { top: 0.18, sides: 10, air: true })
}
/** What lies on the stalls, and those who live round the square: there while somebody is near enough to see them. */
function market(y: Yard) {
  const { g } = y, weak = g.render.quality.name === 'low', far = weak ? 26 : 40, stripes = ['push', 'chalk', 'push', 'chalk', 'push', 'chalk', 'push'] as const
  /** A table under a striped cloth. */
  const stall = (at: Yard, w = 2.3) => { at.block('oak', [0, 0.82, 0], [w, 0.08, 1]).block('oak', [0, 0.45, 0.42], [w - 0.1, 0.5, 0.06], AIR); for (const s of [-1, 1]) for (const z of [-0.45, 0.45]) at.block('oak', [s * (w / 2 - 0.06), 1.15 + z * 0.4, z], [0.1, 2.3 + z * 0.8, 0.1]); stripes.forEach((mat, i) => { const x = ((i + 0.5) / stripes.length - 0.5) * (w + 0.3); at.block(mat, [x, 2.36, 0.05], [(w + 0.3) / stripes.length, 0.05, 1.5], { tip: -0.28, air: true }).block(mat, [x, 2.43, 0.77], [(w + 0.3) / stripes.length, 0.24, 0.04], AIR) }); at.block('chalk', [0, 2.36, 0.05], [w + 0.3, 0.05, 1.5], { tip: -0.28, bare: true, shade: true }) }
  const bread = y.turned([-1.8, 0, -5], 0.3), fruit = y.turned([2.4, 0, 5], 3.5); stall(bread); stall(fruit)
  /** Loaves and cheeses, pumpkins and cabbages: a colour, how large, how flat, how long, how many, and where. */
  const goods = (at: Yard, rows: readonly (readonly [color: string, r: number, flat: number, long: number, n: number, z: number])[]) => at.model([0, 0.86, 0], (m) => { for (const [color, r, flat, long, n, z] of rows) { m.paint(color, 'matte'); for (let i = 0; i < n; i++) m.ball(r, 12).scale(long, flat, 1).turn(0, m.rng.range(-0.3, 0.3)).at((i - (n - 1) / 2) * r * 2.1 * long, r * flat, z + m.rng.range(-0.02, 0.02)) } }, { name: 'goods', body: 'none', shadow: false, far: 60 })
  goods(bread, [['#b8763a', 0.085, 0.75, 1.5, 6, 0.24], ['#e9c659', 0.13, 0.45, 1, 6, -0.08]]); goods(fruit, [['#e07b26', 0.17, 0.74, 1, 5, -0.12], ['#7daa46', 0.12, 0.9, 1, 7, 0.24]])
  // Barrels and a crate of apples, a cart, the anvil, a bench.
  for (const [x, z] of [[-0.2, -6.1], [4.3, 5.2]]) y.drum('oak', [x, 0, z], 0.32, 0.8, { sides: 12 }).ring('dark', [x, 0.2, z], [0.28, 0.345], 0.06, undefined, AIR).ring('dark', [x, 0.56, z], [0.28, 0.345], 0.06, undefined, AIR); y.block('oak', [-3.6, 0.17, -4.4], [0.8, 0.34, 0.5], { turn: 0.5 }); for (let i = 0; i < 8; i++) y.shape('push', new THREE.SphereGeometry(0.085, 8, 6).translate(-3.6 + (i % 4 - 1.5) * 0.17 + (i > 3 ? 0.04 : 0), 0.37, -4.4 + (i > 3 ? 0.1 : -0.1) - (i % 4 - 1.5) * 0.09), AIR)
  const cart = y.turned([6.6, 0, 1.6], 1.1); cart.block('oak', [0, 0.72, 0], [1.3, 0.1, 2.4]); for (const s of [-1, 1]) { cart.block('oak', [s * 0.63, 0.95, 0], [0.06, 0.4, 2.4]).block('oak', [s * 0.45, 0.6, 1.9], [0.09, 0.09, 1.8], { tip: 0.16 }); wheel(cart, [s * 0.78, 0.55, -0.25], 0.55, 0.1, LEFT) } cart.block('oak', [0, 0.95, -1.18], [1.3, 0.4, 0.06]); for (const [x, up, z] of [[-0.25, 0.95, -0.5], [0.3, 0.93, 0.3], [0, 1.3, -0.1]]) cart.drum('hands', [x, up - 0.17, z], 0.3, 0.42, { top: 0.24, sides: 9, air: true })
  y.drum('oak', [7.6, 0, -5.6], 0.36, 0.62, { sides: 12 }); const iron = y.turned([7.6, 0.62, -5.6], 0.6); iron.block('dark', [0, 0.07, 0], [0.42, 0.14, 0.28]).block('dark', [0, 0.18, 0], [0.24, 0.12, 0.18]).block('dark', [0, 0.32, 0], [0.8, 0.18, 0.26]).drum('dark', [0.46, 0.27, 0], 0.09, 0.12, { sides: 8 })
  const seat = y.turned([-4, 0, 2.2], 1.9); seat.block('oak', [0, 0.46, 0], [2, 0.08, 0.46]); for (const s of [-1, 1]) seat.block('oak', [s * 0.8, 0.21, 0], [0.09, 0.42, 0.4]); lantern(y, [-7.2, 0, -3.4])
  const place = (name: string, at: Yard, size: V3) => g.add(new THREE.Object3D(), { pos: at.to(0, 0, 0), rot: at.turn, name, data: { $size: size } }), anvil = place('anvil', y.turned([7.6, 0, -5.6], 0.6), [0.8, 1.02, 0.5]), bench = place('bench', seat, [2, 0.5, 0.46])

  /** One of them: who, where, what they say, and what they do all day long. */
  const somebody = (name: string, [x, z]: readonly [number, number], rot: number, says: readonly string[], day: (e: Character) => Promise<unknown>) => lives(y, [x, 0, z], () => {
    const e = g.character(name, { pos: y.to(x, 0, z), rot: rot + y.turn, skills: true }); let n = 0, met = -99
    g.use(e, { label: 'Talk', run: (by: Entity) => { e.look(by); void g.say(e, says[n++ % says.length]) } })
    // Whoever comes by is looked at for a moment.
    e.on('remove', g.update(() => { if (g.time - met < 40) return; const by = g.players.find((p) => p.entity && p.entity.dist(e) < 4.5)?.entity; if (by) { met = g.time; e.look(by); g.after(3, () => { if (e.alive) e.look() }) } }))
    void (async () => { while (e.alive) { await day(e); await g.wait(0.6 + g.rng.next()) } })(); return e
  }, far)
  somebody('merchant', [-2.05, -5.9], 0.3, ['Bread! So fresh that it still sings.', 'You came through the gate? Nobody ever does.', 'From the watch tower one can fly home. I have seen it done.'], async (e) => { await g.wait(5); await e.do(g.rng.pick(['beckon', 'nod', 'clap'])) })
  somebody('blacksmith', [7.1, -4.7], 2.6, ['Mind the sparks.', 'I made the bell of the great tower. My best piece.'], async (e) => { for (let i = 0; i < 6 && e.alive; i++) { e.hold('right', 'real_hammer_claw'); await e.do('hammer', anvil) } await g.wait(1.5) })
  somebody('villager_m_4', [-2.9, 1.8], 1.9, ['Three storeys I climbed, when I was young. Then came the bars.', 'Ring the bell, and it is evening.'], async (e) => { if (e.motion.name !== 'seated') await e.do('sit', bench); await g.wait(4) })
  // Two hens, which run as soon as somebody runs at them.
  for (const [x, z] of [[3.4, -3.4], [4.4, -2.2]]) lives(y, [x, 0, z], () => {
    const e = g.creature('chick', { pos: y.to(x, 0, z), tall: 0.38, speed: 1.2, name: 'hen', color: '#f4efe2' }), cluck = (volume: number, pitch: number) => g.sfx('chicken_cluck_1', { at: e, volume, pitch })
    g.brain(e, { states: { pecks: (b) => {
      e.wander(3); if (b.every('cluck', 7)) cluck(0.35, 1); const by = nearest(g, [e.pos.x, e.pos.z]) as Character | undefined; if (!by || by.dist(e) > 2.6 || by.pacing < 3) return
      void e.flee(by.pos, { far: 7, speed: 4.6 }); cluck(0.7, 1.35); g.fx('feathers', e, { scale: 0.4 }); return 'runs'
    }, runs: (b) => b.t > 1.5 ? 'pecks' : undefined } }); return e
  }, far * 0.7)
  if (weak) return
  somebody('villager_f_2', [1.6, 2.2], 0, ['Water from the well, bread from the stall: what else does one need?'], async (e) => { for (const [x, z] of [[8.8, 6.2], [3.2, 2.8], [-9.6, 1.2], [1.6, 2.2]]) { await e.goTo(y.to(x, 0, z), { walk: true }); await g.wait(2.5) } })
}
