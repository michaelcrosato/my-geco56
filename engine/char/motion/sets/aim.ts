// Walls for cover. What he holds up at somebody is no move: it shows over whatever he does (sights() in runner.ts, points() in poser.ts).
import { clamp, wrapAngle, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Character } from '../../character'
import type { Body } from '../body'
import type { HeroJob, MoveSet } from '../move'

/** Metres to a wall to which he goes for that, for somebody 1.78 m tall; seconds of pulling away until he is off it; how fast he goes along it; and how far he leans out past its end. */
const REACH = 3.2, AWAY = 0.12, ALONG = 1.7, OUT = 0.5
/** How far down he is behind what is hardly up to his belt, if 1 is what is up to his chest. */ const LOWEST = 1.8
interface Shelter { x: number; z: number; /** Out of the wall. */ out: { x: number; z: number }; /** So low that he crouches behind it. */ low: boolean; gap: number }
/** What stands so near that it can hide him: the nearest side of it. */
function near(b: Body, x = b.pos.x, z = b.pos.z, most = REACH * b.full / 1.78): Shelter | undefined {
  const y = b.pos.y, h = b.full; let best: Shelter | undefined
  for (let i = 0; i < 16; i++) {
    const a = b.yaw + i * Math.PI / 8, s = Math.sin(a), c = Math.cos(a), f = b.around.cast(x, y + 0.38 * h, z, s, 0, c, best?.gap ?? most); if (!f || Math.abs(f.normal.y) > 0.3) continue
    const { x: X, z: Z } = f.normal, l = Math.hypot(X, Z), high = b.around.cast(x, y + 0.9 * h, z, s, 0, c, f.timeOfImpact + 0.4); best = { x: x + s * f.timeOfImpact, z: z + c * f.timeOfImpact, out: { x: X / l, z: Z / l }, low: !high, gap: f.timeOfImpact }
  } return best
}
/** Is there a wall behind his back, so high up, as a share of his own height; and so many metres to his left, or to his right below 0? */
const behind = (b: Body, high: number, far = 0) => { const { x, z } = b.out; return !!b.around.cast(b.pos.x + z * far, b.pos.y + high * b.full, b.pos.z - x * far, -x, 0, -z, 0.9 * b.full) }
/** Does it go on there, and is the way free? */
const goesOn = (b: Body, far: number) => { const { x, z } = b.out, s = Math.sign(far); return behind(b, 0.38, far) && !b.around.cast(b.pos.x, b.pos.y + 0.38 * b.full, b.pos.z, s * z, 0, -s * x, Math.abs(far) + b.r) }

export const aim: MoveSet = {
  /** To the nearest wall, by the shortest way. */
  cover: { of: 'go', like: 'stand', say: text`By name, hero.do('cover'): takes cover at the nearest wall. The stick goes along it, [aim] leans out, pull away and you are off it.`, legs: 1, beats: { come: 1.4 }, cut: { stick: 0, hit: 0, dash: 0, jump: 0, roll: 0, attack: 0 },
    when: (b: Body) => near(b) ? undefined : 'there is no wall near him',
    begin: (b: Body) => {
      const s = near(b)!, x = s.x + s.out.x * (b.r + 0.06), z = s.z + s.out.z * (b.r + 0.06), there = (k: number) => !!b.around.cast(x + s.out.z * k, b.pos.y + 0.38 * b.full, z - s.out.x * k, -s.out.x, 0, -s.out.z, 2 * b.r), l = there(b.r), k = l === there(-b.r) ? 0 : l ? b.r : -b.r // not at the very corner of it: all of him behind it
      b.lead = { x: x + s.out.z * k, z: z - s.out.x * k, yaw: yawOf(s.out.x, s.out.z), t: 1.4, sure: true, stops: true }
    },
    step: (b: Body) => { if (b.lead && Math.hypot(b.lead.x - b.pos.x, b.lead.z - b.pos.z) > 0.16) return; b.lead = undefined; b.becomes('covers'); return '' }, end: (b: Body) => { b.lead = undefined }, look: {} } as HeroJob,
  /** His back to it, or low behind something. Along it with the stick, with his gun up he leans out where it ends or rises over its top. */
  covers: { of: 'go', like: 'stand', say: text`Comes of hero.do('cover').`, beats: { comes: 0.22, on: Infinity }, open: 'on', cut: { stick: false, world: false, hit: 0 }, then: { left: 'fall' }, nums: { along: ALONG },
    begin: (b: Body) => { const s = near(b); if (!s) return; b.out.set(s.out.x, 0, s.out.z); b.brim = +s.low; b.stick = b.hid = 0; b.mark = 0; b.to.set(s.x, b.pos.y, s.z); b.body.side = 1 },
    step: (b: Body) => {
      const { out, pad } = b, c = b.e as Character, aims = (c.aiming ?? 0) > 0.05 || c._aims !== undefined, w = pad.way, k = pad.push > 0.2 ? pad.push : 0, off = k * (w.x * out.x + w.z * out.z), far = 0.42 * b.full
      b.mark = off > 0.6 && !aims ? b.mark + STEP : 0; if (b.mark > AWAY) return ''; if (!b.stick && b.beat === 'on') { if (!behind(b, 0.38)) return ''; b.brim = behind(b, 0.9) ? 0 : behind(b, 0.66) ? 1 : LOWEST } const low = b.brim > 0 // it may go on lower or higher
      // Along the wall as far as it goes. b.stick: metres that he leans out past its end.
      let v = k * (w.x * out.z - w.z * out.x) * b.n.along; if (Math.abs(v) > 0.05 && !aims) { b.body.side = v > 0 ? 1 : 0; if (!goesOn(b, Math.sign(v) * far)) v = 0 } if (aims) v = 0
      const end = aims && !low ? goesOn(b, far) ? goesOn(b, -far) ? 0 : -1 : 1 : 0; if (end) b.body.side = end > 0 ? 1 : 0; const lean = end * OUT * b.full / 1.78, went = clamp(lean - b.stick, -3.2 * STEP, 3.2 * STEP); b.stick += went; v += went / STEP
      const gap = b.around.cast(b.pos.x - out.z * b.stick, b.pos.y + 0.38 * b.full, b.pos.z + out.x * b.stick, -out.x, 0, -out.z, 2)?.timeOfImpact ?? b.r, on = clamp((b.r + 0.02 - gap) * 12, -4, 4); b.vel.x = out.z * v + out.x * on; b.vel.z = -out.x * v + out.z * on
      if (!c.strafe && !(aims && c._aims !== undefined && c._aims !== true) /* he turns to that */) b.yaw += clamp(wrapAngle(yawOf(out.x, out.z) - b.yaw), -12 * STEP, 12 * STEP); b.duck(low && !aims ? 0.55 : 1); b.hid += clamp((aims ? 0 : b.brim) - b.hid, -6 * STEP, 6 * STEP); c.crouching = low && !aims; b.glide(0)
    },
    end: (b: Body) => { b.e.crouching = false; b.duck(1); b.hid = 0 }, look: { stance: 'covers', side: 'hand', palm: 'bar', join: 0.2 } },
}
