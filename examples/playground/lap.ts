// The lap: once round the yard without a stop. It is written as places, not as times, so that any body can run it, forwards and back. A
// package that builds a station of the lap puts its legs in here.
import type { Body, Driver } from './keys'

type XZ = readonly [number, number]
/** Something to press on a leg. */
export interface Press {
  /** A button, or several at once: 'jump', 'crouch+roll'. */ key: string
  /** The thing it is for, by its middle, and how many metres before it the button goes down, from whichever side he comes. */ at: XZ; before: number; /** The same on the way back, if it is another. */ home?: number
  /** Seconds it is held. Default 0.15. */ hold?: number
}
export interface Leg {
  /** Where he runs to. */ to: XZ
  /** How far the stick is pushed. Default a sprint. */ push?: 'sprint' | 'run' | 'walk'
  press?: readonly Press[]
  /** Metres from the place that count as there. Default 1.6: he turns to the next before he has reached it, and so keeps his speed. */ near?: number
  /** Only on the way out, or only on the way back. Whoever does not get up the shaft goes the way back from there, the other way round. */ only?: 'out' | 'back'
  /** Does something on the way there that takes more than running. It is over when it says null. */ how?(): Driver
}
const PUSH = { sprint: 1, run: 1, walk: 0.5 }

/** Up a shaft between two walls that stand to his left and his right, by their x and by the height of the right one: off the one, off the other, until he is over the edge of it. */
const up = (left: number, right: number, top: number): Driver => {
  let side = 1, held = -7, tries = 0
  return (who) => {
    // Whoever has no legs for it gives up after a while and goes round.
    if (who.grounded && (who.pos.y > top - 0.1 || ++tries > 150)) return null
    // Held for as long as it lifts him, then let go for a while, which also a controller that is asked only now and then tells: only a new press is one.
    const near = Math.abs((side > 0 ? left : right) - who.pos.x) < who.radius + (who.grounded ? 0.9 : 0.2), over = side < 0 && who.pos.y > top - who.height * 1.15 /* from here on his hands reach the edge */, hop = held <= -7 && near && !over && !(who.grounded && side < 0)
    if (hop) { held = 11; if (!who.grounded) side = -side } else held--
    return { dir: { x: side, z: who.pos.z < 28 ? 0.5 : 0 }, hold: held > 0 ? ['jump'] : [], press: hop ? ['jump'] : [] }
  }
}

/**
 * Along the wall with the left hand on it, under the beams, over the fence, over the ditch in one leap, head first through the paper, up the shaft, over the long house along a beam and along a wall, down
 * the line to the hill, down its chute, off the lip and over both hedges, each jump higher than the last, and home along the fence with the right hand on it. The way back goes round the house and up the steps.
 */
export const LAP: readonly Leg[] = [
  { to: [12, -14.5] }, { to: [15.6, -15.16], near: 0.6 }, { to: [25.5, -15.16], near: 0.6 }, { to: [29.6, -14.5] }, { to: [34.4, -11.5] },
  { to: [35, -3], press: [{ key: 'crouch', at: [35, -8], before: 2.9, hold: 0.6 }] }, { to: [35, 0], press: [{ key: 'jump', at: [35, -3.9], before: 1.3 }] }, { to: [35, 9], press: [{ key: 'crouch', at: [35, 4], before: 4.7 }, { key: 'jump', at: [35, 4], before: 3.6, hold: 0.3 }] }, { to: [35, 19], near: 2.6, press: [{ key: 'roll', at: [35, 15], before: 2.05 }] },
  { to: [35, 27.4], only: 'out', near: 0.6 }, { to: [31, 30.5], only: 'out', near: 1.2, how: () => up(36.5, 33.5, 5) }, { to: [25.6, 32.3], only: 'out', near: 0.5 }, { to: [19, 32.3], only: 'out', near: 0.6 }, { to: [14.4, 32.9], only: 'out', near: 0.7 },
  { to: [6, 34.6], only: 'out', near: 2, press: [{ key: 'jump', at: [13, 33.2], before: 0.7, hold: 0.3 }] }, { to: [-1, 32.3], only: 'out', near: 0.8 }, { to: [-12, 32.3], only: 'out', near: 2.4, press: [{ key: 'jump', at: [-9, 32.3], before: 1.9, hold: 0.3 }] }, { to: [-27, 26.8], only: 'out', near: 2.5 }, { to: [-29.4, 22], only: 'out', near: 0.8 },
  { to: [14, 21.2], only: 'back', near: 2.4 }, { to: [-13, 24.4], only: 'back', near: 1.4 }, { to: [-26.4, 24.4], only: 'back', near: 0.9 }, { to: [-28.6, 22.6], only: 'back', near: 1.2 }, { to: [-29, 14], near: 1 }, { to: [-29, 6.4], near: 1, press: [{ key: 'jump', at: [-29, 6.4], before: 1.5, home: 3.4, hold: 0.3 }] }, { to: [-29, -10], near: 2, press: [{ key: 'jump', at: [-29, -1], before: 3.9, home: 2.9, hold: 0.3 }, { key: 'jump', at: [-29, -8.2], before: 4.9, home: 2.3, hold: 0.3 }] },
  { to: [-23.5, -12.8], near: 0.5 }, { to: [-7.8, -12.8], near: 0.6 }, { to: [0, -9], near: 1 },
]
/** On the lawn, for the title: she walks, runs and throws herself about, round and round. */
export const LAWN: readonly Leg[] = [
  { to: [4.5, -4.5], push: 'walk' }, { to: [6.5, 2.5], push: 'run' }, { to: [1, 7], push: 'run', press: [{ key: 'jump', at: [4, 5], before: 1.2, hold: 0.25 }] }, { to: [-6, 4.5], push: 'walk' }, { to: [-6.5, -2], push: 'run' }, { to: [0, 0], push: 'run', press: [{ key: 'roll', at: [-3, -1], before: 1 }] },
  { to: [6, -1.5] }, { to: [1, -7] }, { to: [-5, -4], push: 'run', press: [{ key: 'jump', at: [-2, -5.5], before: 1.2, hold: 0.25 }] }, { to: [-4, 2], push: 'walk' }, { to: [0, 1], push: 'walk' },
]
/** Runs such legs: once, from the last place back to the first, or round and round. */
export function run(all: readonly Leg[], how: 'once' | 'back' | 'round' = 'once'): Driver {
  const back = how === 'back', legs = all.filter((l) => !l.only || l.only === (back ? 'back' : 'out')), used = new Set<Press>(); let way = back ? legs.map((l, i) => ({ ...legs[Math.min(i + 1, legs.length - 1)], to: l.to, near: l.near })).reverse() : legs, i = back ? 1 : 0, key = '', left = 0, busy = way[i].how?.()
  return (who: Body) => {
    if (busy) { const o = busy(who); if (o) return o; busy = undefined; if (who.pos.y < 1) { way = all.filter((l) => l.only !== 'out'); i = way.findIndex((l) => l.only) } }
    let leg = way[i], dx = leg.to[0] - who.pos.x, dz = leg.to[1] - who.pos.z, d = Math.hypot(dx, dz)
    if (d < (leg.near ?? 1.6)) { if (++i === way.length) { if (how !== 'round') return null; i = 0; used.clear() } leg = way[i]; busy = leg.how?.(); dx = leg.to[0] - who.pos.x; dz = leg.to[1] - who.pos.z; d = Math.hypot(dx, dz) }
    const push = leg.push ?? 'sprint', press: string[] = []; if (left > 0) left--; else key = ''
    // What is far off its thing may be pressed before the leg to it has begun.
    for (const l of [leg, way[i + 1]]) for (const p of l?.press ?? []) if (!used.has(p) && Math.hypot(p.at[0] - who.pos.x, p.at[1] - who.pos.z) < (back && p.home || p.before)) { used.add(p); key = p.key; left = Math.round((p.hold ?? 0.15) * 60); press.push(...key.split('+')) }
    return { dir: { x: dx / d * PUSH[push], z: dz / d * PUSH[push] }, hold: [...(push === 'sprint' ? ['sprint'] : []), ...(key ? key.split('+') : [])], press }
  }
}
