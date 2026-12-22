import type { Game, Hero } from 'geco'
import type { Leg } from './bot'
import { kit } from './course'
import type { Models } from './models'
/** Mill Ridge: a course seen from the side, from the lake up to the mountain post. */
export function ridge(g: Game, m: Models) {
  const k = kit(g, m), X = -82 // the middle of the world is the middle of the course
  const R = (a: number, b: number, top: number, h: number) => k.rock(a + X, b + X, top, h), L = (...p: [number, number][]) => k.letters(...p.map(([x, y]) => [x + X, y, 0] as [number, number, number])), A = (a: [number, number], b: [number, number], up: number, n?: number) => k.arc([a[0] + X, a[1], 0], [b[0] + X, b[1], 0], up, n)
  g.world({ biome: 'cherry', time: 'golden', size: 280, trees: 0.8, landmarks: ['torii', 'temple'], height: (_x, z, n) => n * 0.8 - 15 * Math.max(0, 1 - Math.abs(z) / 62) })
  // The lake shore: run, jump, tread, slide.
  R(-9, 10, 3, 6); m.arrow.put({ pos: [4 + X, 3, -1.2], body: 'none' }); A([9.5, 3], [14, 4], 1.7); R(13.5, 20, 4, 7); k.foe('mushroom', [17.4 + X, 4, 0], [1.4, 0])
  A([19.5, 4], [23.5, 4], 1.8); R(23, 47, 4, 7); m.gate.put({ pos: [30 + X, 4, 0], body: 'none' }); g.box({ pos: [30 + X, 7.4, 0], size: [1.1, 5.1, 3], shadow: false }).visible = false; L([28.4, 4], [30, 3.75], [31.6, 4])
  // Hand over hand: an edge, then a shaft to kick up between two walls.
  R(41, 57, 7.3, 10); k.foe('hedgehog', [36.5 + X, 4, 0], [2.4, 0]); L([42.5, 7.6]); k.post('Shaft', [44 + X, 7.3, 0], Math.PI / 2, -0.9)
  g.platform({ at: [48.2 + X, 16.4, 0], size: [1.2, 6.6, 3.2], style: 'stone' }); R(52, 63, 14.8, 17); L([50, 9.2], [50, 11], [50, 12.8], [50, 14.6]); m.mill.put({ pos: [57.5 + X, 13, -7], body: 'none', tag: 'mill' })
  k.post('Mill', [55 + X, 14.8, 0], Math.PI / 2, -0.9)
  // Over the water: a raft in the air, a rope.
  g.platform({ move: [[67.4 + X, 14.8, 0], [74.2 + X, 16.4, 0]], size: [3.4, 0.5, 3], style: 'wood', wait: 0.7, seconds: 2.6, tag: 'raft' }); L([68, 16.2], [70.4, 16.7], [72.8, 17.2]); R(77.5, 83, 16.6, 19); g.rope({ at: [88.3 + X, 25, 0], h: 6.8 }); L([86, 19.6], [88.3, 18.6], [90.6, 19.6]); R(94.5, 103, 17, 20); k.post('Ropes', [96 + X, 17, 0], Math.PI / 2, -0.9)
  // Up the ladder, down the wire, over boards that break.
  g.ladder({ at: [101 + X, 17, -0.6], h: 6 }); g.platform({ at: [102 + X, 23, 0], size: [5, 0.4, 3], style: 'wood', through: true }); L([101, 19], [101, 21]); m.arrow.put({ pos: [103.4 + X, 23, -1], body: 'none' })
  g.rail([[106.5, 23.2], [112, 21.6], [117, 18.4], [122, 18.6], [127, 20]].map(([x, y]) => [x + X, y, 0] as [number, number, number]), { color: '#e0483e' }); L([110, 22.6], [114, 20.6], [118, 18.6], [122, 18.9])
  R(130, 136, 18, 21); k.post('Wire', [131.5 + X, 18, 0], Math.PI / 2, -0.9); for (let i = 0; i < 3; i++) { g.platform({ at: [139 + i * 3.6 + X, 18.4 + i * 0.5, 0], size: [2.4, 0.4, 2.6], style: 'wood', falls: 0.55 }); L([139 + i * 3.6, 19.2 + i * 0.5]) }
  // Open the glider in the rising air.
  g.updraft({ at: [152.5 + X, 14, 0], r: 2.4, h: 17, power: 7 }); L([152.5, 22], [152.5, 25], [152.5, 28], [157, 28.6]); R(160, 178, 26, 26)
  const home = m.postbox.put({ pos: [169 + X, 26, -1.6], scale: 2.4, body: 'none' }); g.light({ pos: [169 + X, 29.5, 1.5], color: '#ffd9a0', power: 1.4, range: 9 }); g.camera.hint({ at: [168 + X, 27, 0], size: [14, 12, 6], look: [169 + X, 28, -2], share: 0.6, distance: 13 }); g.camera.hint({ at: [50 + X, 11, 0], size: [6, 11, 6], distance: 16, look: [50 + X, 14, 0], share: 0.25 })
  const x = (v: number) => (h: Hero) => h.pos.x > v + X, landed = (v: number) => (h: Hero) => h.pos.x > v + X && h.grounded, go: [number, number] = [1, 0], J = ['jump']
  const legs: Leg[] = [
    { move: go, until: x(9.3) }, { move: go, hold: J, until: landed(13.7) }, { move: go, until: x(19.4) }, { move: go, hold: J, until: landed(23.2) }, { move: go, until: x(27.9) }, { move: go, hold: ['crouch'], until: x(31.8) },
    { move: [0, 0], until: () => { const e = g.find('spiky'); return !e || Math.abs(e.pos.x - (36 + X)) < 0.9 && e.vel.x > 0 || g.time > 60 }, most: 9 }, { move: go, until: () => { const h: any = g.player.entity, e = g.find('spiky'); return !e || e.pos.x - h.pos.x < 2 } }, { move: go, hold: J, until: landed(37.5) }, { move: go, until: x(39.3) }, { move: go, hold: J, until: landed(41.3) }, { move: go, until: x(45), save: true },
    { move: go, until: x(50.4) }, { move: go, hold: J, until: (h) => h.doing === 'wall' },
    ...Array.from({ length: 4 }, (_, i) => [{ move: [i % 2 ? 1 : -1, 0] as [number, number], press: J, hold: J, until: (h: Hero) => h.doing !== 'wall' && h.skills.t > 0.1 }, { move: [i % 2 ? 1 : -1, 0] as [number, number], until: (h: Hero) => h.doing === 'wall' || h.doing === 'hang' || h.pos.y > 14.75, most: 2 }]).flat(),
    { move: go, until: landed(52.2), most: 3 }, { move: go, until: x(56), save: true }, { move: go, until: x(62) }, { until: () => { const r = g.find('raft'); return r.pos.x < 67.5 + X } }, { move: go, until: x(62.7) }, { move: go, hold: J, until: landed(65.5) }, { until: () => g.find('raft').pos.x > 73.9 + X }, { move: go, until: x(75.4) }, { move: go, hold: J, until: landed(77.8) },
    { move: go, until: x(82.6) }, { move: go, hold: J, until: (h) => h.doing === 'rope' }, { move: go, until: (h) => h.pos.x > 90.2 + X && h.vel.x > 0 }, { move: go, press: J, hold: J, until: landed(94.7) }, { move: go, until: x(97), save: true }, { move: go, until: x(100.8) }, { move: [0, 1], until: (h) => h.pos.y > 22.9 && h.grounded }, { move: go, until: x(103.9) }, { move: go, hold: J, until: (h) => h.doing === 'rail' }, { until: x(126.4) }, { move: go, press: J, hold: J, until: landed(130.2) }, { move: go, until: x(132.5), save: true },
    { move: go, until: x(135.5) }, ...[137.9, 141.5, 145.1].flatMap((v, i) => [{ move: go, hold: J, until: landed(v) }, { move: go, until: x(v + (i === 2 ? 2 : 1.8)) }]), { move: go, hold: J, until: (h) => h.vel.y < 2 }, { move: go, until: () => true }, { move: go, press: J, hold: J, until: x(152.5) }, { to: [152.5 + X, 0], hold: J, until: (h) => h.pos.y > 28.5, most: 9 }, { move: go, hold: J, until: landed(160.2) }, { move: go, until: x(168.6), most: 9 },
  ]
  return { start: [-4 + X, 3, 0] as [number, number, number], yaw: Math.PI / 2, camera: 'side' as const, goal: home, at: [169 + X, 26, 0] as [number, number, number], floor: 0.6, legs }
}
