// Edges: hanging, along, up, off, down, and over low things. Hanging, up and off with today's numbers; package 6 goes on from here; rows 16 to 19.
import { Vector3 } from 'three'
import { clamp } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import type { Cue } from '../cue'
import { gripOn } from '../knobs'
import { later, type MoveSet } from '../move'
import { kick } from './wall'

const _a = new Vector3()
/** He goes with what he hangs on. False when that is gone. */
function along(b: Body): boolean {
  const h = b.host; if (!h) return true; if (!h.alive) return false
  _a.copy(h.pos).sub(b.hostAt); b.pos.add(_a); b.from.add(_a); b.to.add(_a); b.mark += _a.y; b.hostAt.copy(h.pos); return true
}
/** How far the stick points away from the wall he hangs on: 1 is straight away. */
const away = (b: Body) => b.e.wish.dot(b.out)

/** Seconds of the recording in which he is over the top; and how far he is under it by then, in heights of his hips, at which second. */
const PULL = 1.55, UNDER = [[0, 1.55], [0.06, 1.47], [0.21, 1.36], [0.44, 1.2], [0.76, 0.82], [1.18, 0.52], [1.66, 0.29], [2.25, 0]] as const
/** The recording goes evenly. Whoever comes from the end of a ladder has the top before his chest already, and begins in the middle of it. */
function pulled(c: Cue, b: { readonly hip: number }) {
  const L = c.landing, left = L ? (L.y - c.pos.y) / b.hip : 0, even = L ? c.body.t / Math.max(0.01, c.body.t + L.t) : 1
  let i = 1; while (i < UNDER.length - 1 && left > UNDER[i][0]) i++; const [x, a] = UNDER[i - 1], [y, z] = UNDER[i]; return Math.max(even, (a + (z - a) * clamp((left - x) / (y - x)) - 0.6) / PULL)
}

export const ledge: MoveSet = {
  hang: { of: 'ledge', like: 'hang', on: 'hold', say: text`Jump at an edge.`, hands: 2, starts: { world: 'air' }, cut: { dash: 0, jump: 0.11, crouch: 0.11, world: false }, nums: { along: 1.5, wait: 0.2 },
    when: (b: Body) => b.vel.y > 2 ? 'still rising' : b.again > 0 ? 'he has only just let go' : b.around.lip() ? undefined : 'no edge within reach of the hands',
    begin: (b: Body) => {
      const { e, m } = b, p = e.pos, l = b.around.lip()!, was = p.y; b.out.copy(l.out); b.host = l.host; if (l.host) b.hostAt.copy(l.host.pos)
      p.x -= l.by.x * l.gap; p.z -= l.by.z * l.gap; p.y = l.y - b.h * e._reach; m.lift = clamp(was - p.y, -0.7, 0.7); b.mark = l.y; b.stick = 0; e.vel.set(0, 0, 0); e._fresh(); b.dashes = e.skills.dashes; b.sailed = 0; b.armed = false; b.same.set(0, 0, 0)
      b.grip = gripOn(l.host, 'line', 'hook', _a.set(p.x - b.out.x * b.r * 0.96, l.y, p.z - b.out.z * b.r * 0.96), b.out, l.along); b.hold('hands', b.grip, 0.05); e.g.sfx?.('land', { at: e, volume: 0.25 }); b.moved = true
    },
    step: (b: Body) => {
      const { e, pad, out: n } = b, p = e.pos, w = e.wish; b.stick = away(b) < -0.4 || pad.y > 0.6 && Math.abs(pad.x) < 0.6 ? b.stick + STEP : 0; if (pad.y < -0.7 && b.t > 0.27) return 'let_go'; if (b.stick > b.n.wait) return 'pull_up'
      if (!along(b)) return ''; e.vel.set(0, 0, 0); const S = e.skills, way = b.plane ? 0 : w.x * n.z - w.z * n.x; S.rate = 0
      if (Math.abs(way) > 0.4 && b.t > 0.15) {
        const d = Math.sign(way) * b.n.along * STEP, x = n.z * d, z = -n.x * d; p.x += x * 14; p.z += z * 14; const t = b.around.top(n, b.h * (e._reach + 0.25), 0); p.x -= x * 13; p.z -= z * 13
        if (t === undefined || Math.abs(t - b.mark) > 0.12) { p.x -= x; p.z -= z } else S.rate = Math.sign(way)
      }
      b.stay(p); b.face(-n.x, -n.z, 30)
    },
    then: { gone: 'fall' }, end: (b: Body) => { b.again = 0.28 }, look: { clip: 'ledge_hang', stance: 'hang_legs', palm: 'hook', feet: 'free' } },
  pull_up: { of: 'ledge', like: 'pull', on: 'hold', say: text`Hang on an edge: push on, or [jump].`, hands: 2, starts: { jump: 'hold' }, cut: { dash: false, crouch: 0 }, then: { gone: 'fall' }, beats: { press: 0.16, knee: 0.12, stand: 0.14 },
    when: (b: Body) => b.body.name === 'hang' ? undefined : 'he does not hang on an edge',
    // Over the top of a ladder it is the same move: there the way is set already, and how long it takes.
    begin: (b: Body) => {
      const { e, body, out: n } = b, k = b.r * 2 + 0.12; if (b.clung === 'hang') { b.from.copy(e.pos); b.to.set(e.pos.x - n.x * k, b.mark + 0.01, e.pos.z - n.z * k); b.span = clamp((b.to.y - e.pos.y) * 0.24, 0.16, 0.42) } body.stretch = b.span / 0.42; if (b.clung !== 'hang') return
      if (b.grip) b.hold('hands', b.grip, 0.05); e.emit('pull'); e.g.sfx?.('footstep_' + (b.host?.data.surface ?? 'stone'), { at: e, volume: 0.3 })
    },
    step: (b: Body) => {
      const { e, m, from: a, to: z } = b; along(b); const k = clamp(b.t / b.span), y = clamp(k / 0.72), f = clamp((k - 0.4) / 0.6); if (k > 0.6) b.drop('hands')
      e.pos.set(a.x + (z.x - a.x) * f * f, a.y + (z.y - a.y) * (1 - (1 - y) ** 2), a.z + (z.z - a.z) * f * f); e.vel.set(0, 0, 0); b.moved = true; m.air = 0; m.grounded = k >= 1; if (k < 1) return
      m.free = 0; e.pos.copy(z); e.vel.copy(e.wish).multiplyScalar(e.speed * 0.5); return ''
    },
    look: { clip: 'ledge_up', cut: [0, PULL], by: pulled, hips: 'way', palm: 'flat' } },
  kick_off: { of: 'ledge', like: 'jump', say: text`Hang on an edge: pull away and [jump].`, starts: { jump: 'hold' }, tap: true, air: 1, when: (b: Body) => b.body.name !== 'hang' ? 'he does not hang on an edge' : away(b) > 0.4 ? undefined : 'the stick does not point away', begin: kick, look: { clip: 'jump', by: 'rise', side: 'wall', hips: 'level' } },
  // Whatever he holds on to: the press that lets go starts nothing else.
  let_go: { of: 'go', like: 'fall', say: text`[crouch] lets go of whatever he holds.`, starts: { crouch: 'hold' }, air: 1, when: (b: Body) => b.rail && !b.rail.hang ? 'he stands on a rail' : undefined, look: { clip: 'fall' } },
  lower: later, vault: later, hop_down: later,
}
