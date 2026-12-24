// Edges: hanging, along, up, down, and over low things. Package 6; rows 16 to 19.
import { Vector3 } from 'three'
import { gripOn, gripPlace, gripWay } from '../knobs'
import { later, type Grip, type Lip, type MoveSet, type Moving } from '../move'

const _at = new Vector3(), _out = new Vector3(), UP = new Vector3(0, 1, 0)
/** The line of an edge, for both hands. */
const lineOf = (l: Lip): Grip => gripOn(l.host, 'line', 'hook', l.at, l.out, l.along)
/** Where he hangs from it: his hands at the edge, his chest at the wall. */
const under = (g: Grip, b: Moving) => { gripPlace(g, _at).addScaledVector(gripWay(g, g.out, _out), b.r); _at.y -= b.h * b.e._reach; return _at }
/** A place on top of it, so many metres in. */
const onto = (g: Grip, x: number) => gripPlace(g, _at).addScaledVector(gripWay(g, g.out, _out), -x)
/** Where his foot comes up beside his hands. */
const footOn = (g: Grip): Grip => gripOn(g.host as Lip['host'], 'point', 'flat', onto(g, 0.18), UP)

export const ledge: MoveSet = {
  hang: { of: 'ledge', like: 'hang', on: 'hold', say: 'Jump at an edge.', hands: 2,
    starts: { world: 'air' }, when: (b) => b.vel.y > 2 ? 'still rising' : b.around.lip() ? undefined : 'no edge within reach of the hands',
    keep: 0, beats: { catch: 0.1, on: Infinity }, cut: { jump: 'on', crouch: 'on' }, nums: { along: 1.5, wait: 0.2 },
    begin: (b) => { b.grip = lineOf(b.around.lip()!); b.hold('hands', b.grip, 0.05) },
    step: (b) => { b.stay(under(b.grip!, b)); return b.t > b.n.wait && b.pad.push > 0.4 && Math.abs(b.pad.turn) < 1 ? 'pull_up' : undefined }, then: { gone: 'fall' },
    look: { clip: 'ledge_hang', stance: 'hang_legs', palm: 'hook', feet: 'free' } },
  pull_up: { of: 'ledge', like: 'pull', on: 'hold', say: 'Hang on an edge: push on, or [jump].', hands: 2,
    starts: { jump: 'hold', world: 'air' }, when: (b) => b.on === 'hold' ? undefined : (b.around.lip()?.y ?? Infinity) - b.pos.y < 0.55 * b.h ? undefined : 'too high to scramble',
    beats: { press: 0.16, knee: 0.12, stand: 0.14 }, open: 'stand', keep: 0,
    begin: (b) => { b.grip ??= lineOf(b.around.lip()!); b.hold('hands', b.grip, 0.05) },
    step: (b) => { if (b.at('knee')) b.hold('footL', footOn(b.grip!), 0.1); if (b.at('stand')) b.drop('hands'); b.stay(b.beat === 'press' ? under(b.grip!, b) : onto(b.grip!, b.beat === 'knee' ? 0.5 * b.u : 1), b.u) },
    look: { clip: 'ledge_up', cut: { press: [0.5, 0.95], knee: [0.95, 1.35], stand: [1.35, 1.75] }, hips: 'level', palm: 'flat' } },
  kick_off: later, let_go: later, lower: later, vault: later, hop_down: later,
}
