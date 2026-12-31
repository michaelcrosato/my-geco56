// Sitting on chairs, benches and the edges of beds, lying down, kneeling, leaning on a rail. Row 35 of the plan. By the rules he stays on his
// feet before the thing: nothing is in his way when he gets up, and he goes with whatever carries him. The picture puts his hips on the seat.
import { Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { clamp, wrapAngle } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { boxOf, seatOf } from '../knobs'
import type { HeroJob, HeroMove, MoveSet } from '../move'
import { comes, runOf, Work } from '../work'

/** What rests on a seat, for others who want to sit there. */ const taken = new WeakMap<Entity, Body[]>()
/** Who lies on it and has come to rest, for a blanket that is to cover him. */ export const lyingOn = (e: Entity): Entity | undefined => taken.get(e)?.find((b) => b.host === e && b.e.alive && b.body.name === 'lying' && b.body.beat === 'rest')?.e
/** Does somebody lie on a bed just now? */ export const lies = (e: Entity): boolean => (e as { skills?: { by?: { b?: Body } } }).skills?.by?.b?.body.name === 'lying'
const _h = new Vector3(), _l = new Vector3(), _o = new Vector3(), _p = new Vector3(), _at = new Vector3(), UP = new Vector3(0, 1, 0)
/** Seconds that he looks for his way to a seat; metres that one person takes on a bench; how deep somebody 1.78 m tall sits on it, and how far his hips are over it. */
const TRY = 1.4, ROOM = 0.62, DEEP = 0.33, FLESH = 0.09
/** Where he will be on it: b.seat for the picture, the place of his feet goes to _at; and how far along it that is. Undefined when nothing is free there. */
function place(b: Body, e: Entity, lies: boolean): number | undefined {
  const S = seatOf(e), at = e.place, yaw = e.parent ? e.yaw + e.parent.yaw : e.yaw, k = b.h / 1.78; _h.set(b.pos.x - at.x, 0, b.pos.z - at.z).applyAxisAngle(UP, -yaw).sub(_p.copy(S.at).setY(0)); const wide = S.wide.x >= S.wide.z
  // Out of a chair the way that its back wants it; off a bench or a bed on the side where he stands, a long one over its long side.
  const o = _o.copy(S.out), long = Math.max(S.wide.x, S.wide.z) > 1.5 * Math.min(S.wide.x, S.wide.z); if (long && (wide ? o.x : o.z)) o.set(0, 0, 0)
  if (!o.lengthSq()) { if (long ? !wide : Math.abs(_h.x) - S.wide.x / 2 > Math.abs(_h.z) - S.wide.z / 2) o.x = Math.sign(_h.x) || 1; else o.z = Math.sign(_h.z) || 1 }
  const l = _l.set(o.z, 0, -o.x), deep = Math.abs(o.x) * S.wide.x + Math.abs(o.z) * S.wide.z, room = Math.abs(l.x) * S.wide.x + Math.abs(l.z) * S.wide.z, free = Math.max(0, room / 2 - ROOM / 2), others = (taken.get(e) ?? []).filter((x) => x !== b && x.host === e && x.e.alive); let u = room > 1.7 * ROOM && !lies ? clamp(_h.dot(l), -free, free) : 0
  // Beside whoever sits there already.
  if (others.length) { let best = Infinity, to = NaN; for (let i = -4; i <= 4; i++) { const x = u + i * ROOM * 0.55, d = Math.abs(x - u); if (Math.abs(x) <= free + 1e-6 && d < best && others.every((q) => Math.abs(q.mark - x) > ROOM * 0.95)) { best = d; to = x } } if (Number.isNaN(to)) return; u = to }
  // He stands before what sticks out farthest there: the frame of a bed.
  const { min, max } = boxOf(e), rim = Math.min(0.4, Math.max(0, (o.x ? (o.x > 0 ? max.x - S.at.x : S.at.x - min.x) : o.z > 0 ? max.z - S.at.z : S.at.z - min.z) - deep / 2)), sits = Math.min(DEEP * k, 0.6 * deep), away = b.r + 0.04 + rim, up = at.y + S.at.y - b.pos.y; if (up > 0.95 * b.h || up < -0.2) return
  _p.copy(S.at).setY(0).addScaledVector(l, u).addScaledVector(o, deep / 2 + away).applyAxisAngle(UP, yaw); _at.set(at.x + _p.x, b.pos.y, at.z + _p.z); _p.copy(o).applyAxisAngle(UP, yaw); const s = b.seat; s.yaw = Math.atan2(_p.x, _p.z); s.up = up + FLESH * k; s.back = away + sits; s.aside = 0; s.turn = 0; s.edge = away; s.floor = up; s.pillow = s.rise = 0
  if (lies) {
    // With his head where the bed has its high end, else to his left. Hips a little below its middle.
    const cushion = S.pillow?.dot(l) ?? 0
    if (S.pillow && Math.abs(cushion) > 0.2 * room) { s.rise = S.pillow.y; s.pillow = Math.abs(cushion) }
    const head = s.pillow ? Math.sign(cushion) : S.out.lengthSq() && Math.abs(S.out.dot(l)) > 0.5 ? -Math.sign(S.out.dot(l)) : 1
    s.turn = head > 0 ? -Math.PI / 2 : Math.PI / 2
    s.lies = away + deep / 2
    s.aside = -head * 0.04 * b.h
  } return u
}
/** Goes to it, and then sits or lies down. Whoever is on it already gets up. */
const goes = (how: 'sit' | 'lie' | 'lean' | 'kneel', next: string, say: string): HeroJob => ({ of: 'go', like: 'stand', say, legs: 1, beats: { come: TRY + 0.2 }, cut: { stick: 0, jump: 0, dash: 0, roll: 0, crouch: 0, hit: 0, use: 0, attack: 0, world: 0 },
  when: (b: Body) => { if (b.flows && b.on !== 'ground' && !b.pad.willing) return 'he is in the air'; if (b.found instanceof Work) return; if (!b.target) return how === 'kneel' ? undefined : 'there is nothing for that within reach'; b.found = new Work(b.target, { how, run: runOf(b, b.target) }) },
  begin: (b: Body) => {
    const w = b.found instanceof Work ? b.found : undefined; if (!w) { b.becomes(next); return } b.work = w; if (b.host === w.e && b.body.name === next) { b.now.own = -1; b.becomes('stand_up'); return }
    if (how === 'lean' || how === 'kneel') { comes(b); return } if (place(b, w.e, how === 'lie') === undefined) { b.now.own = -1; w.does(); return } if (Math.hypot(_at.x - b.pos.x, _at.z - b.pos.z) > 0.06) b.lead = { x: _at.x, z: _at.z, yaw: b.yaw, t: TRY, sure: true, on: w.e.parent && w.e }
  },
  step: (b: Body) => {
    const w = b.work; if (!w || b.now.own < 0) return ''; if (b.lead && (b.speed > 0.1 || (b.now.own += STEP) < 0.2)) return; b.lead = undefined; const sits = how !== 'lean' && how !== 'kneel', u = sits ? place(b, w.e, how === 'lie') : 0
    if (u === undefined || sits && Math.hypot(_at.x - b.pos.x, _at.z - b.pos.z) > 0.5) { w.does() /* the game's part of it needs no seat */; return '' } b.host = w.e; b.mark = u; b.becomes(next); w.does(); return ''
  },
  end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} })

/** Stays where he is, and looks where he should: out of the seat. The stick, pushed anew, gets him up. */
const stays = (b: Body, next = 'stand_up', turns = true) => { b.glide(30); if (b.beat === 'rest' && b.pad.push > 0.3 && b.pad.fresh) return next; if (turns) { const d = wrapAngle(b.seat.yaw - b.yaw), s = Math.min(Math.abs(d), 9 * STEP); b.yaw += Math.sign(d) * s } if (b.host && (!b.host.alive || b.host.dist(b.pos as Vector3) > 4 /* somebody has put him elsewhere */)) return next }
/** Any press gets him up, and is done. */
const DOWN = { stick: false, jump: 'rest', roll: 'rest', dash: 'rest', crouch: 'rest', use: 'rest', attack: 'rest', hit: 0, world: false } as const
const sits: Pick<HeroMove, 'begin' | 'step' | 'end'> = {
  begin: (b: Body) => { const { host: e } = b; if (e) { const l = taken.get(e) ?? []; if (!l.includes(b)) l.push(b); taken.set(e, l) } b.e.g.sfx?.('footstep_wood', { at: b.e, volume: 0.15, pitch: 0.7 }) }, step: (b: Body) => stays(b),
  end: (b: Body) => { const l = b.host && taken.get(b.host); if (l?.includes(b)) l.splice(l.indexOf(b), 1) },
}

export const seats: MoveSet = {
  sit: goes('sit', 'seated', text`[use] at a chair, a bench, the edge of a bed.`),
  lie: goes('lie', 'lying', text`[use] at a bed.`),
  lean: goes('lean', 'leaning', text`[use] at a rail or a counter.`),
  kneel: goes('kneel', 'kneeling', text`[use] at something low, or hero.do('kneel').`),
  seated: { of: 'go', like: 'stand', say: text`Sits until the stick or a button gets him up.`, beats: { down: 0.85, rest: Infinity }, then: { time: 'stand_up', left: 'fall' }, cut: DOWN, ...sits, look: { clip: (c) => c.body.beat === 'down' ? 'sit' : 'sit_idle', cut: { down: [0, 0.95] }, as: [0, 1.3], hips: 'seat', feet: 'hold' } },
  lying: { of: 'go', like: 'stand', say: text`Lies until the stick or a button gets him up.`, beats: { down: 0.8, rest: Infinity }, then: { time: 'stand_up', left: 'fall' }, cut: DOWN, ...sits,
    look: { clip: (c) => c.body.beat === 'down' ? 'sit' : 'sleep', cut: { down: [0, 0.95] }, as: [0, 1.3], hips: 'seat', feet: 'free', join: 0.55, tilt: (c, o) => { if (c.body.beat === 'rest') o.y = c.seat?.turn ?? 0 }, face: 'asleep' } },
  stand_up: { of: 'go', like: 'stand', say: text`Sit or lie, and push the stick.`, beats: { up: 0.3, stand: 0.25 }, open: 'stand', step: (b: Body) => { stays(b) }, end: (b: Body) => { b.host = undefined }, look: { clip: 'stand_up', cut: { up: [0.15, 0.7], stand: [0.7, 1.03] }, as: [0, 1.033], hips: 'seat', feet: 'hold', join: 0.25 } },
  kneeling: { of: 'go', like: 'crouch', say: text`On one knee, until the stick or a button gets him up.`, tall: 0.7, beats: { down: 0.55, rest: Infinity }, then: { time: 'rises', left: 'fall' }, cut: DOWN, step: (b: Body) => stays(b, 'rises', false), look: { clip: 'kneel', by: (c) => c.body.beat === 'down' ? 0.1 + 0.57 * c.body.u : 0.67, feet: 'free' } },
  rises: { of: 'go', like: 'stand', say: text`Kneel, and push the stick.`, beats: { up: 0.28, stand: 0.14 }, open: 'stand', step: (b: Body) => { stays(b, '', false) }, end: (b: Body) => { b.host = undefined }, look: { clip: 'kneel', by: (c) => 0.67 - 0.6 * Math.min(1, c.body.t / 0.42), feet: 'free' } },
  leaning: { of: 'go', like: 'stand', say: text`Leans until the stick or a button gets him up.`, hands: 2, beats: { down: 0.35, rest: Infinity }, then: { left: 'fall' }, cut: DOWN,
    begin: (b: Body) => {
      // His forearms lie on it, side by side: the hands are held a little beyond its edge.
      const e = b.host; if (!e) return; const { max } = boxOf(e), y = b.yaw, x = Math.sin(y), z = Math.cos(y), top = e.place.y + max.y - b.pos.y; if (top > 0.85 * b.shoulder || top < 0.4 * b.shoulder) return
      const far = 0.24 * b.h, at = (k: number) => ({ kind: 'point' as const, palm: 'loose' as const, at: { x: b.pos.x + x * far * 1.35 + z * k * 0.07 * b.h, y: b.pos.y + top + 0.02, z: b.pos.z + z * far * 1.35 - x * k * 0.07 * b.h }, out: { x: 0, y: 1, z: 0 } }); if (!e.parent && !e.vel.lengthSq()) { b.hold('handL', at(1), 0.3); b.hold('handR', at(-1), 0.3) }
    }, step: (b: Body) => stays(b, '', false), end: (b: Body) => { b.host = undefined }, look: { clip: 'lean', feet: 'hold', join: 0.35 } },
}
