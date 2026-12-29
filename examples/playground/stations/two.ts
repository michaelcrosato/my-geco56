// Stations: a friend, a wall that takes two, and toys. Package 14. Everybody and everything is ready again by itself.
import { type Character } from 'geco'
import { station, type Station, type Yard } from '../yard'

const BACK = Math.PI
/** Somebody who stands there for whoever comes near: nobody sees him from the other end of the yard, and a phone does not draw him. */
const friend = (y: Yard, name: 'ranger_m' | 'toy_knight', rot = 0): Character => { const who = y.g.character(name, { pos: y.to(0, 0.03, 0), rot, skills: true }); y.g.every(0.25, () => { who.visible = who.dist(y.g.player!.entity!) < 11 }); return who }
/** Back to his place, some seconds after somebody has had him. */
const home = (y: Yard, who: Character) => y.g.after(5, () => { if (who.motion.name === 'go' && who.dist(y.g.player!.entity!) > 3) who.pos = y.to(0, 0.03, 0) })
/** What he is for just now: each time something else. */
const TURNS = ['High five', 'Hug', 'Shake hands', 'Carry'] as const

export const two: Station[] = [
  station({ id: 'friend', at: [4.6, -4.2], face: BACK, from: [0, 2.9], post: [-1.3, 1.6], sign: 'A friend', moves: ['high_five', 'hug'], say: 'Press [use], and again. In the end he wants to be carried: [crouch] sets him down.', show: 'run 0.3, stop 0.05, use, wait 1.4, use, wait 2.8, back+run 0.9, stop 0.3',
    build(y) { const who = friend(y, 'ranger_m'); let n = 0; y.g.use(who, { label: () => TURNS[n % TURNS.length], run: () => { n++; home(y, who) } }) } }),
  station({ id: 'legup', at: [-9.4, 8.2], face: 0, from: [0, -3.4], post: [1.9, -2], sign: 'It takes two', moves: ['leg_up', 'climbs', 'boosted'], say: 'Too high for one. Press [use] at your friend, and push on.', show: 'run 0.4, stop 0.05, use, wait 0.7, run 1.2, stop 0.5, back+run 0.9, stop 0.3',
    build(y) {
      y.block('stone', [0, 1.6, 1.75], [3, 3.2, 2]).block('hands', [0, 3.21, 0.8], [3, 0.03, 0.14], { air: true }); const who = friend(y, 'toy_knight', BACK); y.g.use(who, { label: 'Leg up', run: () => {} })
    } }),
  station({ id: 'toys', at: [-9, -3], face: 0, from: [1, -2.8], post: [2.4, -1.6], sign: 'Toys', moves: ['ride', 'rides', 'gets_off'], say: 'Step onto the board and push the stick. Stand, and [crouch] gets you off.', show: 'run 0.26, stop 0.05, use, wait 0.4, run 1.6, stop 1.6, crouch 0.1, wait 0.4',
    build(y) { const far = 14, at = y.to(1, 0.03, -0.6), board = y.g.toy('board', { pos: at, far }); board.on('exit', () => y.g.after(6, () => { if (!board.data.$rider) board.pos = at })); y.g.toy('guitar', { pos: y.to(-0.6, 0.03, -0.6), rot: 0.5, far }); y.g.toy('drum', { pos: y.to(-1.6, 0.03, 0.2), far }) } }),
]
