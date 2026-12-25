// Habits: what arms, head and trunk do by themselves while nobody else needs them: a hand along the wall, arms out on a beam, a glance back.
// They run in frames, move nobody and tell nobody anything, so no game online ever parts over them. All names of the plan stand here from
// the first day; package 9 writes those that say later. Habits are for all people near the camera; { habits: false } or a list chooses.
import { clamp, lerp } from '../../core/math'
import { t as text } from '../../ui/lines'
import type { Cue } from './cue'
import { wayOn } from './knobs'
import { HELP } from './law'
import { later, type Grip, type Knob, type Side, type Wall } from './move'
import type { Six } from './springs'

/** What a habit may ask about the frame that is being drawn. */
export interface Feels {
  readonly cue: Cue; /** Flat, m/s. */ readonly speed: number; /** His height. */ readonly h: number
  /** Does nobody else have this arm? */ free(s: Side): boolean
  /** Seconds since the habit took hold. */ since(): number
  /** The wall beside him, found by a ray: up in shares of his height, so many seconds ahead, no further off than so many metres. */ side(s: Side, up: number, ahead: number, far: number): Wall | null
  /** The latch of a door he runs through, if this is the hand for it. */ door(s: Side): Knob | null
  /** Of what he stands on, across his way; Infinity unless it drops on both sides. */ width(): number
}
export interface HeroHabit {
  /** When it comes, in one line: docs and signs. */ say: string
  limb: 'arm' | 'arms' | 'head' | 'trunk'
  /** Seconds he waits before it. */ after?: number; /** Seconds there and back. */ out: number; back: number; /** Seconds without a reason that it bridges. */ patience?: number
  /** What it found, or nothing. on: it lasts already, so it may let go later than it took hold. */ want(f: Feels, s: Side, on: boolean): unknown
  /** Where the limb goes: fills in the grip, on every frame. */ at?(f: Feels, s: Side, found: any, g: Grip): void
  /** What the rest of the body does with it, by the share that is reached. */ lay?(f: Feels, share: number, add: Six): void
}

export const HABITS: Record<string, HeroHabit | typeof later> = {
  // The hand along the wall.
  trail: { say: text`Run close along a wall, a fence or a crate.`, limb: 'arm', after: 0.1, out: 0.16, back: 0.12, patience: 0.2,
    want: (f, s, on) => {
      if (f.cue.on !== 'ground' || f.cue.tall < 0.9 || !f.free(s) || f.speed < (on ? 1 : 1.2)) return
      const [begin, end, tight] = HELP.trail, w = f.side(s, 0.66, 0.1, 0.75), v = f.cue.vel; return w && w.gap > tight && w.gap < (on ? end : begin) && w.top > 0.8 && Math.abs(v.x * w.out.x + v.z * w.out.z) < 0.57 * f.speed ? w : undefined
    },
    at: (f, _s, w: Wall, g) => { g.host = w.host; g.kind = 'plane'; g.palm = 'flat'; wayOn(w.host, w.out, g.out); g.at.x = w.gap; g.at.y = clamp(w.top - 0.02, 0.8, 0.66 * f.h); g.at.z = lerp(0.2, -0.1, clamp(f.since() / 0.3)) },
    lay: (_f, k, add) => { add.aside += 0.05 * k; add.twist += 0.16 * k } },
  // Our doors open by themselves: only the hand is missing.
  door: { say: text`Run through a door.`, limb: 'arm', out: 0.16, back: 0.12,
    want: (f, s) => f.door(s) ?? undefined,
    at: (_f, _s, latch: Knob, g) => { g.host = latch; g.kind = 'point'; g.palm = 'bar'; g.at.x = g.at.y = g.at.z = g.out.x = g.out.y = 0; g.out.z = 1 },
    lay: (_f, k, add) => { add.bend += 0.06 * k; add.twist += 0.2 * k } },
  palms: later, use: later, reach: later, beam: later, teeter: later, ready: later, flail: later, look: later, nod: later, breath: later, shoulder: later, hill: later, idle: later,
}
