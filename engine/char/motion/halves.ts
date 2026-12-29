// What the face of a character (character.ts) asks of its two halves: rules that move him, in steps, and a look that draws him, in
// frames. Only the cue lies between them. Each half is the new one (runner.ts, poser.ts), or that of before if a tool asks for it
// (walk-today.ts, show-today.ts); a line in the constructor of Character chooses. The face keeps every public name; whatever others write
// there (rooted, pace, crouching, steers, strafe, burst) both kinds of rules must heed, and whatever others read there (mover, skills,
// swimming, sprinting) both must keep true.
import type { Vector3 } from 'three'
import type { Entity, Hurt } from '../../core/entity'
import type { Game } from '../../game'
import type { Cue, Note } from './cue'
import type { Stroke } from './strokes'

/** Is this half the new one? It is, unless a tool names those that are to be: { motion: 'rules' } draws the new rules with the look of before, and with 'before' neither half is new. */
export const renewed = (g: Game, half: 'rules' | 'look') => (g.tool.motion ?? 'rules look').includes(half)

export interface Dash { dir?: { x: number; z: number }; speed?: number; seconds?: number; move?: string; safe?: number; drag?: number }
export interface Rules {
  /**
   * One step. Not called for passengers of a vehicle; whoever has a parent or goes a way of his own (_route) is moved by others, and is still asked.
   * Time goes on here for what play() shows as well: c.anim.advance(dt, 0), because blows and the end of a move hang on it.
   */
  step(dt: number): void
  /** He has gone through an opening, with all that he carries and stands on. */ through?(): void
  /** Adds to the record of a step what only the rules know. Called when all have moved, for everybody. */ tell(q: Note): void
  /** Where brains, stories and games want him to go on this step. */ move(dir: { x: number; z: number }, run: boolean): void
  /** Leaves the ground, this many metres high. */ leap(height: number, how: string): boolean
  dash(o: Dash): boolean
  /** His guard took a blow, or beat it aside: does his body show it? */ wards?(info: Hurt, aside: boolean): boolean
  /** What he aims with goes off, so hard. */ fires?(recoil: number): void
  /** Somebody threw him. */ thrown(v: Vector3): void
  /** A blow that he outlived. */ struck(info: Hurt): void
  /** Has all his jumps again. */ fresh(): void
  /** Does he go by the numbers for whoever is played from behind? */ readonly flows?: boolean
  /** He strikes: his body shows it by this move, or not. */ strikes?(o: Stroke, move: string): boolean; /** And it comes to nothing. */ calls?(): void; /** What the game calls the blow that he strikes. */ readonly stroke?: string
  /** What [attack] is besides the next blow of his combo: what he strikes then; true: he is on his way already. */ special?(): Record<string, unknown> | boolean; /** Held on after a blow it gathers strength. */ charges?(): boolean
  // Moves by name: only the new rules know them.
  do?(move: string, at?: Entity): Promise<boolean>
  why?(move: string): string
  did?(move: string, seconds: number): boolean
  /** As it is now, also in the middle of a step, when the cue still tells of the one before. */ readonly motion?: { name: string; beat: string; t: number }
  /** Is he in the middle of a move that others should not disturb? */ readonly busy?: boolean
  /** Radians that he has turned at once, all together: whoever flows does so when he goes slowly, and a look takes him round by and by. */ readonly spun?: number
}

/** How much a frame does for him: everything (fingers, face, hair, habits), a good deal (22 bones, joins, springs, held feet), little (a clip and its join), or now and then a pose. */
export type Care = 0 | 1 | 2 | 3
export interface Look {
  /** Does he show the moves of the rules, and not only what play() has him show? */ readonly knows?: boolean
  /** The first pose, when he has been made. */ begin(): void
  /** What a look counts in steps: today's mix of loops. */ count?(dt: number): void
  /** Where the drawn body stands and leans: on every frame, also when nobody sees him, because cameras and round shadows go by it. */ place?(dt: number): void
  /** The pose. alpha: how far between the two steps. dt: seconds since his last one. */ frame(before: Cue, now: Cue, alpha: number, dt: number, care: Care): void
  /** Forgets what was shown: he was out of sight. */ snap?(): void
  /** What he does while a game moves him by hand: stands on what is close below, hangs from an edge, or falls. */ readonly perch?: { readonly kind: 'stand' | 'hang' | 'air' }
  /** Where a bone is by the rules alone, the same on every machine: what part() answers inside a step. */ plain?(now: Cue, bone: string, out: Vector3): Vector3
}
