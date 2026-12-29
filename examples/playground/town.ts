// The town at the end of the way that leads out of the gate, and the best kept secret here: nobody in the garden says that one may go there.
// Houses round a well, one door that opens, somebody who lives behind it, and a watch tower from which the cloth carries home.
import { turret } from './castle'
import { casement, lid, roof, timber, wall } from './houses'
import { TOWN } from './land'
import type { V3 } from './mason'
import type { Yard } from './yard'

const LEFT = Math.PI / 2
export function town(all: Yard) {
  const { g } = all, [x, z] = TOWN, level = g.groundAt(x, z), y = all.turned([x, level, z], 0); g.village({ at: [x, z], houses: 5, r: 16, seed: 39, models: ['chapel', 'house_1', 'house_4', 'house_small_1', 'house_2'] })
  hut(y.turned([-11.2, 0, -9.7], 0.86)); lookout(all.turned([x + 24, g.groundAt(x + 24, z - 9), z - 9], 0))
}
/** The king of the half-ruined castle, who has moved to where the roof keeps the rain out. */
function hut(y: Yard) {
  const { g } = y, W = 6.4, D = 5.2; wall(y, [-W / 2, D / 2], [W / 2, D / 2], [[0, 1.2]]); wall(y, [-W / 2, -D / 2], [W / 2, -D / 2]); for (const s of [-1, 1]) wall(y, [s * W / 2, -D / 2], [s * W / 2, D / 2]); y.block('oak', [0, 0.02, 0], [W, 0.04, D], { round: 0 }).block('paving', [0, -0.3, 0.4], [W + 1, 0.62, D + 2.2])
  timber(y.turned([0, 0, D / 2 + 0.13], 0), W, 'wxdxw'); for (const s of [-1, 1]) timber(y.turned([s * (W / 2 + 0.13), 0, 0], s * LEFT), D, '/w\\'); timber(y.turned([0, 0, -D / 2 - 0.13], Math.PI), W, 'x.w.x')
  lid(y, W, D, () => roof(y, [W, D], 2.3, { chimney: [1.9, 4.6, -1.2] })); g.door({ at: y.to(0, 0, D / 2), rot: y.turn, look: 'wood' }); g.camera.hint({ at: y.to(0, 1, 0), r: 3.4, pitch: 0.6, distance: 5.4 }); if (g.render.quality.name !== 'low') g.fx('smoke', y.to(1.9, 5.2, -1.2), { scale: 0.8, color: '#f2eee8' }) // seen from the garden: somebody is at home
  // A bed, a table, and what he took along: his chair, his colours, his portrait of the tower.
  y.block('oak', [-2.2, 0.26, -1.4], [1.3, 0.4, 2]).block('chalk', [-2.2, 0.5, -1.5], [1.2, 0.12, 1.8], { round: 0.05 }).block('cloth', [-2.2, 0.54, -1.1], [1.26, 0.13, 1.2], { round: 0.05 }).block('cloth', [0.2, 0.045, 0.3], [2.4, 0.02, 1.7], { air: true }).block('oak', [1.9, 0.42, 1.2], [0.9, 0.8, 0.9]).block('hands', [1.9, 0.9, 1.2], [0.24, 0.16, 0.24], { air: true })
  y.block('cloth', [0.4, 0.45, -1.7], [0.9, 0.12, 0.7]).block('oak', [0.4, 0.2, -1.7], [0.9, 0.4, 0.7]).block('oak', [0.4, 1, -2.1], [0.96, 1.5, 0.12]).drum('hands', [0.4, 1.74, -2.1], 0.12, 0.2, { sides: 8, air: true }); casement(y.turned([0, 0, -D / 2 + 0.13], 0), [2, 1.5, 0], 0.7)
  // He is at home as soon as somebody comes up the way: from the garden nobody would see him.
  const says = ['Oh! A guest! And no ladder far and wide.', 'The castle? It rains into every room.', 'Rang my bell, did you? One hears it up here.', 'Take the tower. The way home is through the air.'] as const, does = ['wave', 'shrug', 'nod', 'point'] as const, at = y.to(0.4, 0.05, -0.7), make = () => g.character('king', { pos: at, rot: y.turn, skills: true }); let home = false, n = 0; void g.prepare(make)
  g.update(() => {
    if (home || !g.players.some((p) => p.entity && Math.hypot(p.entity.pos.x - at[0], p.entity.pos.z - at[2]) < 40)) return; home = true; const king = make()
    g.use(king, { label: 'Talk', run: (by) => { king.look(by); king.do(does[n % does.length], by); void g.say('The king', says[n++ % says.length]) } })
  })
}
/** Ivy, a ledge that leads round, a ladder: up there one sees over all of the garden. */
function lookout(y: Yard) {
  const { g } = y, at = (a: number, r: number, up: number): V3 => [Math.sin(a) * r, up, Math.cos(a) * r], front = -2, back = front + 2.4; turret(y, [0, 0], 1.9, 11); y.drum('stone', [0, -0.6, 0], 2.9, 5.8).ring('trim', [0, 5, 0], [2.6, 2.98], 0.2)
  g.ivy({ at: y.to(...at(front, 2.92, 0)), size: [2.8, 5.2], rot: y.turn + front, round: 2.9, bloom: true }); g.ladder({ at: y.to(...at(back, 2.02, 5.2)), rot: y.turn + back, h: 5.9 })
}
