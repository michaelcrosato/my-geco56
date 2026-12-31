// What he is asked to do: where the stick points and how far it is pushed, presses and how long each waits, a stick that goes round.
// Read on every step, whatever he does, so that no press is ever stale. Brains, stories and tests press the same buttons here.
import { Vector3 } from 'three'
import { clamp, wrapAngle } from '../../core/math'
import type { Input } from '../../input/input'
import type { Body } from './body'
import { HELP } from './law'
import type { Act, V3, Wishes } from './move'

/** What the presses are called in the controls of a game, in the order in which they are looked at. */
const KEYS: Record<Act, string> = { dash: 'dash', jump: 'jump', roll: 'roll', crouch: 'crouch', use: 'interact', attack: 'attack', world: '' }
export const PRESSES = ['dash', 'jump', 'roll', 'crouch', 'use', 'attack'] as const satisfies readonly Act[]
/** Where today's numbers rule and nothing holds him, a crouch comes before a jump. */
export const CROUCH_FIRST = ['dash', 'crouch', 'jump', 'roll', 'use', 'attack'] as const satisfies readonly Act[]
/** Today's numbers: a crouch counts on the step on which it is pressed, and a dash or a roll that is refused is gone. */
const CRISP: Record<Act, number> = { ...HELP.early, jump: 0.13, crouch: 0 }, GONE: Partial<Record<Act, true>> = { dash: true, roll: true }
/** Steps over which turns of the stick are counted, and how far it has to be pushed for that. */
const ROUND = 33, RIM = 0.7, LONG_AGO = -1e9

const UP = new Vector3(0, 1, 0), never = (): Record<Act, number> => ({ dash: LONG_AGO, jump: LONG_AGO, roll: LONG_AGO, crouch: LONG_AGO, use: LONG_AGO, attack: LONG_AGO, world: LONG_AGO })

export class Pad implements Wishes {
  push = 0; readonly way: V3 = { x: 0, y: 0, z: 1 }; sprint = 0; fresh = false
  /** The stick as the hand holds it: to the right and ahead. */ x = 0; y = 0; /** Where it points in the world, before a leap bends it. */ readonly plain = new Vector3()
  /** Whoever moves him knows only the world and sees no picture of him: his code, a script or the computer. */ blind = true
  /** hero.do asks: as if everything were pressed just now. */ willing = false
  private input?: Input; private low = false; private ducked = LONG_AGO; private readonly own = never(); private readonly shut = never()
  /** Turns of the last steps in a ring, and the angle before. */ private readonly turns = new Float64Array(ROUND); private at = 0; private last = NaN; private rested = false
  constructor(readonly b: Body) {}

  /** Takes in this step: stick and buttons of a player, or only where his code wants him to go. */
  read(i?: Input) {
    const { b } = this, w = b.e.wish; this.input = i; this.blind = !i || i.blind; let low = false
    if (i) {
      this.x = i.move.x; this.y = i.move.y; w.copy(i.dir); if (this.bent) if (w.dot(this.pointed) < 0.75 * w.length() || w.lengthSq() < 0.09) this.bent = 0; else w.applyAxisAngle(UP, this.bent)
      // Side views know only to and fro, and there a little is enough.
      const k = b.plane; if (k) { w[k === 'x' ? 'z' : 'x'] = 0; const v = w[k]; w[k] = Math.abs(v) < 0.2 ? 0 : clamp(v * 1.35, -1, 1) }
      this.sprint = this.has('sprint') ? i.value('sprint') : 0; low = this.has('crouch') ? i.down('crouch') : !!k && this.y < -0.6
    } else this.x = this.y = this.sprint = 0
    if (low && !this.low) this.ducked = b.e.g.time; this.low = low; this.plain.copy(w); this.aim()
    // Turned in the hand, not in the world: whoever swings the camera round while he runs turns no stick.
    if (!i) return; const a = Math.atan2(this.x, this.y), round = this.push >= RIM, d = round ? wrapAngle(a - this.last) : NaN
    this.turns[this.at = (this.at + 1) % ROUND] = Math.abs(d) < 2.4 /* thrown straight back is no turn */ ? d : 0; this.last = round ? a : NaN
    if (this.push < 0.2) this.rested = true; else if (this.rested) this.fresh = true
  }
  /** Radians to the left that the stick means more than it says, as long as it is held where it was, and where that is. */ private bent = 0; private readonly pointed = new Vector3()
  /** From here on a stick that stays where it is means this way in the world: up on the stick has taken him over an edge, and that led on from it, not to where up lies on the ground. */
  bends(x: number, z: number) { const w = this.b.e.wish; if (this.push < 0.3) return; this.pointed.copy(w).applyAxisAngle(UP, -this.bent).normalize(); this.bent += wrapAngle(Math.atan2(x, z) - Math.atan2(w.x, w.z)); w.set(x, 0, z).normalize().multiplyScalar(this.push); this.plain.copy(w); this.aim() }
  /** Takes way and push from where he wishes to go. */
  aim() { const w = this.b.e.wish, l = Math.hypot(w.x, w.z); this.push = Math.min(1, l); if (l > 1e-6) { this.way.x = w.x / l; this.way.z = w.z / l } }
  /** A move begins: a stick that is held on from before is no new push. */ begun() { this.rested = this.push < 0.2; this.fresh = false }
  private has(a: string) { return this.b.e.g.inputs.index.has(a) }
  private index(a: Act) { return this.b.e.g.inputs.index.get(KEYS[a]) ?? -1 }
  /** When it was pressed last, if nobody has used that up. */
  pressed(a: Act) { return Math.max(this.own[a], !this.input ? LONG_AGO : a === 'crouch' ? this.ducked : this.has(KEYS[a]) ? this.input._when(KEYS[a]) : LONG_AGO) }

  get turn() { return wrapAngle(Math.atan2(this.way.x, this.way.z) - this.b.course) }
  /** Turns of the stick in the last .55 s, to the right above 0. */ get round() { let n = 0; for (let i = 0; i < ROUND; i++) n += this.turns[i]; return n / (Math.PI * 2) }
  get whirl() { return this.willing ? 1 : Math.abs(this.round) } /** These turns are used up. */ unwind() { this.turns.fill(0) }
  waits(a: Act, crisp = CRISP[a]) {
    if (this.willing) return true; const now = this.b.e.g.time, at = this.pressed(a), early = HELP.early[a]; if (!this.b.flows) return now - at <= crisp
    // What is pressed in the middle of a move that lets nothing in waits for the moment that does.
    return now - at <= early || now - at <= HELP.patient && at <= this.shut[a] && now - this.shut[a] <= early
  }
  /** His move does not let that press in now. */ shuts(a: Act) { this.shut[a] = this.b.e.g.time }
  eat(a: Act) { this.own[a] = LONG_AGO; if (a === 'crouch') this.ducked = LONG_AGO; const i = this.index(a); if (this.input && i >= 0) this.input._last[i] = LONG_AGO }
  /** Nobody took it: it waits, except where today's numbers rule. */ spare(a: Act) { if (!this.b.flows && GONE[a]) this.eat(a) }
  down(a: Act) { return this.willing || (a === 'crouch' ? this.low : !!this.input && this.has(KEYS[a]) && this.input.down(KEYS[a])) }
  since(a: Act) { return this.willing ? 0 : this.b.e.g.time - Math.max(this.own[a], this.input?._since[this.index(a)] ?? LONG_AGO) }
  press(a: Act) { this.own[a] = this.b.e.g.time }
  /** Is code pressing something for him? */ get told() { const t = this.b.e.g.time - HELP.early.use; for (let i = 0; i < PRESSES.length; i++) if (this.own[PRESSES[i]] >= t) return true; return false }
}
