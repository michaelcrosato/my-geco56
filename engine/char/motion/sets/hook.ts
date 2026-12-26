// On the rope of a hook. Where it takes him the hook says (kit/hook.ts), which has him from the moment it holds until it lets go; here
// stands that these are moves like all others, and how they look.
import { clamp } from '../../../core/math'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import type { HeroMove, MoveSet } from '../move'

/** Nothing else begins while it has him: the hook hears his buttons itself. */
const towed: Pick<HeroMove, 'of' | 'on' | 'hands' | 'cut' | 'begin' | 'step' | 'end'> = {
  of: 'go', on: 'hold', hands: 2, cut: { dash: false, jump: false, roll: false, crouch: false, use: false, attack: false, world: false },
  // Whoever hangs on it has all his jumps and dashes again.
  begin: (b: Body) => { b.e._fresh(); b.dashes = b.e.skills.dashes; b.sailed = 0; b.armed = false; b.same.set(0, 0, 0); b.moved = true },
  step: (b: Body, dt: number) => { const { tow } = b.e.skills; if (!tow?.step(dt)) return ''; b.moved = true },
  end: (b: Body) => b.e.skills.tow?.drop(),
}
export const hook: MoveSet = {
  hook: { ...towed, like: 'hook', say: text`Throw the hook at a post, and fly.`, look: { clip: 'hook_fly', palm: 'bar', feet: 'free', tilt: ({ vel: { x, y, z } }, out) => { out.x = -0.7 * clamp(y / (Math.hypot(x, y, z) || 1), -0.8, 0.9) } } },
  hook_swing: { ...towed, like: 'swing', say: text`Hold its button on a ring in the air, and swing.`, look: { clip: 'swing_hang', palm: 'bar', feet: 'free' } },
}
