// Walls for cover. What he holds up at somebody is no move: it shows over whatever he does (sights() in runner.ts, points() in poser.ts).
import { clamp, wrapAngle, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Character } from '../../character'
import type { Body } from '../body'
import type { MoveSet } from '../move'

/** Metres to a wall that he takes for his back, for somebody 1.78 m tall; seconds of pulling away until he is off it; how fast he goes along it; and how far he leans out past its end. */
const REACH = 1.5, AWAY = 0.12, ALONG = 1.7, OUT = 0.5
interface Shelter { x: number; z: number; /** Out of the wall. */ out: { x: number; z: number }; /** So low that he crouches behind it. */ low: boolean; gap: number }
/** What stands so near that it can hide him: the nearest side of it. */
function near(b: Body, x = b.pos.x, z = b.pos.z, most = REACH * b.full / 1.78): Shelter | undefined {
  const y = b.pos.y, h = b.full; let best: Shelter | undefined
  for (let i = 0; i < 16; i++) {
    const a = b.yaw + i * Math.PI / 8, s = Math.sin(a), c = Math.cos(a), f = b.around.cast(x, y + 0.38 * h, z, s, 0, c, best?.gap ?? most); if (!f || Math.abs(f.normal.y) > 0.3) continue
    const { x: X, z: Z } = f.normal, l = Math.hypot(X, Z), high = b.around.cast(x, y + 0.9 * h, z, s, 0, c, f.timeOfImpact + 0.4); best = { x: x + s * f.timeOfImpact, z: z + c * f.timeOfImpact, out: { x: X / l, z: Z / l }, low: !high, gap: f.timeOfImpact }
  } return best
}
/** Does the wall go on so many metres to his left, or to his right below 0? */
const goesOn = (b: Body, far: number, high: number) => { const { x, z } = b.out, X = b.pos.x + z * far, Z = b.pos.z - x * far; return !!b.around.cast(X, b.pos.y + high * b.full, Z, -x, 0, -z, 0.9 * b.full) && !b.around.cast(b.pos.x, b.pos.y + high * b.full, b.pos.z, Math.sign(far) * z, 0, -Math.sign(far) * x, Math.abs(far) + b.r) }

export const aim: MoveSet = {
  /** His back to a wall, or low behind something. Along it with the stick, with his gun up he leans out where it ends or rises over its top. */
  cover: { of: 'go', like: 'stand', say: text`By name, hero.do('cover'): takes cover at the nearest wall. The stick goes along it, [aim] leans out, pull away and you are off it.`, beats: { comes: 0.22, on: Infinity }, open: 'on', cut: { stick: false, world: false, hit: 0 }, then: { left: 'fall' }, nums: { along: ALONG },
    when: (b: Body) => near(b) ? undefined : 'there is no wall beside him',
    begin: (b: Body) => { const s = near(b)!; b.out.set(s.out.x, 0, s.out.z); b.brim = +s.low; b.stick = 0; b.mark = 0; b.to.set(s.x, b.pos.y, s.z); b.body.side = 1 },
    step: (b: Body) => {
      const { out, pad } = b, c = b.e as Character, aims = (c.aiming ?? 0) > 0.05 || c._aims !== undefined, w = pad.way, k = pad.push > 0.2 ? pad.push : 0, off = k * (w.x * out.x + w.z * out.z), low = b.brim > 0, far = 0.42 * b.full
      b.mark = off > 0.6 && !aims ? b.mark + STEP : 0; if (b.mark > AWAY) return ''; if (!goesOn(b, 0, 0.38) && b.beat === 'on' && !b.stick) return ''
      // Along the wall as far as it goes. b.stick: metres that he leans out past its end.
      let v = k * (w.x * out.z - w.z * out.x) * b.n.along; if (Math.abs(v) > 0.05 && !aims) { b.body.side = v > 0 ? 1 : 0; if (!goesOn(b, Math.sign(v) * far, 0.38)) v = 0 } if (aims) v = 0
      const end = aims && !low ? goesOn(b, far, 0.38) ? goesOn(b, -far, 0.38) ? 0 : -1 : 1 : 0; if (end) b.body.side = end > 0 ? 1 : 0; const lean = end * OUT * b.full / 1.78, went = clamp(lean - b.stick, -3.2 * STEP, 3.2 * STEP); b.stick += went; v += went / STEP
      const gap = b.around.cast(b.pos.x - out.z * b.stick, b.pos.y + 0.38 * b.full, b.pos.z + out.x * b.stick, -out.x, 0, -out.z, 2)?.timeOfImpact ?? b.r, on = clamp((b.r + 0.02 - gap) * 12, -4, 4); b.vel.x = out.z * v + out.x * on; b.vel.z = -out.x * v + out.z * on
      if (!c.strafe) b.yaw += clamp(wrapAngle(yawOf(out.x, out.z) - b.yaw), -12 * STEP, 12 * STEP); b.duck(low && !aims ? 0.55 : 1); c.crouching = low && !aims; b.glide(0)
    },
    end: (b: Body) => { b.e.crouching = false; b.duck(1) }, look: { stance: 'covers', side: 'hand', palm: 'bar', join: 0.2 } },
}
