// Stations: a rack with what one can take in hand, somebody to try it on, somebody who strikes back, and two walls to hide behind. Package 14.
import { type Character } from 'geco'
import { station, type Station, type Yard } from '../yard'

const BACK = Math.PI
/** What hangs on the rack, and then again nothing: his fists. */
const TAKES = [['sword_1', 'shield_round'], ['claymore_red', undefined], ['axe_battle', undefined], [undefined, undefined]] as const
/** Somebody made of stuff that lasts: he stands there again whatever one does to him. Nobody sees him from the other end of the yard. */
const sparring = (y: Yard, at: readonly [number, number], hold?: string): Character => {
  const spot = y.to(at[0], 0.03, at[1]), who = y.g.character('toy_knight', { pos: spot, hp: 9999, tag: 'enemy', team: 'yard', ...(hold && { hold: { right: hold } }) }), me = () => y.g.player.entity as Character
  y.g.every(0.25, () => { who.visible = who.dist(me()) < 14; who.hp = who.maxHp; if (who.dist(spot) > 0.4 && who.pacing < 0.2 && who.grounded && me().dist(who) > 2.6) who.pos = spot }); return who
}

export const sets: Station[] = [
  station({ id: 'blades', at: [-0.8, -15.6], face: BACK, from: [0, 2.4], post: [1.6, 1.4], sign: 'Take a blade', moves: ['cut', 'dash_cut', 'rising_cut', 'plunge'], say: 'Press [use] at the rack for another one. [attack], and again.', show: 'run 0.42, stop 0.1, use, wait 0.8, right+run 0.42, ahead+run 0.1, stop 0.15, attack 0.1, wait 0.38, attack 0.1, wait 0.38, attack 0.1, wait 1, back+run 0.7, stop 0.3',
    build(y) {
      let n = -1; const rack = y.model([0, 0, -1.7], (m) => { m.paint('#8a5a33', 'wood'); m.box(1.5, 0.1, 0.16, 0.02).at(0, 1.02, 0); m.box(1.5, 0.08, 0.12, 0.02).at(0, 0.42, 0); for (const x of [-0.7, 0.7]) m.box(0.1, 1.16, 0.12, 0.02).at(x, 0.58, 0) }, { name: 'rack' }); y.g.prop('sword_long', { pos: y.to(-0.4, 0.1, -1.54), rot: BACK }); y.g.prop('axe_battle', { pos: y.to(0.4, 0.1, -1.54), rot: BACK })
      y.g.use(rack, { label: () => TAKES[(n + 1) % TAKES.length][0] ? 'Take it' : 'Put it back', r: 1.7, run: (who: Character) => { const [right, left] = TAKES[++n % TAKES.length]; who.hold('right', right); who.hold('left', left) } }); sparring(y, [-2.9, -1.3])
    } }),
  station({ id: 'guard', at: [-8.4, -15.6], face: BACK, from: [0, 2.4], post: [1.6, 1.4], sign: 'Keep your guard', moves: ['quick_step', 'sway', 'thrust'], say: 'He strikes when you stand before him. Hold [block], or raise it just in time.', show: 'hold block, run 1, stop 1.6, left+run+dash 0.1, stop 0.7, roll 0.1, wait 0.12, attack 0.1, wait 0.7, drop block, back+run 0.8, stop 0.3',
    build(y) { const who = sparring(y, [0, -1.4], 'toy_axe_hand'); y.g.every(2.4, () => { const me = y.g.player.entity as Character; if (who.dist(me) < 2.4 && who.grounded) { who.face(me); who.strike({ damage: 0.01, push: 4, lunge: 0.4, at: 0.55, range: 2.2 }) } }) } }),
  station({ id: 'cover', at: [-14, -15.6], face: BACK, from: [0, 2.4], post: [1.7, 1.4], sign: 'Take cover', moves: ['covers'], say: 'Press [use]. The stick goes along, pull away and you are off it.', show: 'run 0.42, stop 0.1, use, wait 1.1, right+walk 0.8, stop 0.4, left+walk 1.4, stop 0.4, back+run 0.8, stop 0.3',
    build(y) { y.block('stone', [-1.1, 1.1, -1.7], [2.2, 2.2, 0.5]); y.block('stone', [1.1, 0.45, -1.7], [2.2, 0.9, 0.5]); y.g.use(y.to(0, 0.8, -1.45), { label: 'Take cover', r: 1.9, run: (who: Character) => { void who.do('cover') } }) } }),
]
