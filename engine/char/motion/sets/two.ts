// Two people: a hand up, carried, led, hugged. He goes up to the other one, who turns to him and waits; from there on both make their half of it by
// one clock (pairs.ts). Any press and any push of the stick lets go again: nobody is held against his will, but by a foe.
import { Vector3 } from 'three'
import type { RecipeOptions } from '../../../audio/dsp'
import { clamp, wrapAngle, yawOf } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { bears, bones, heft, LIFTS, reachFor, Rider, type Riding, type Seat } from '../../borne'
import type { Entity } from '../../../core/entity'
import { holdOf } from '../../carry'
import type { Body } from '../body'
import { carry } from '../drive'
import { boxOf, gripOn } from '../knobs'
import type { HeroJob, HeroMove, LimbName, MoveSet } from '../move'
import { able, belly, bodyOf, clasps, faces, Flesh, joins, kneels, leaves, Meet, offs, on, parts, stands, stoops, UPWARDS, type Bone, type Pair } from '../pairs'
import { runOf, Work } from '../work'
import { stirs } from './ails'
import { lowTop } from './ledge'

/** Whatever else he wants he does at once. */ const LIGHT = { world: 0, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0, stick: 0 } as const
/** Seconds that he follows somebody who does not wait for him, and metres from his place at which he is there. */ const COMES = 2.4, THERE = 0.14
interface Meeting {
  /** What is against it; what else they need. */ when?(b: Body, m: Body): string | void
  /** Where he stands for it, and which way he looks there. */ where(b: Body, m: Body, to: Vector3): number
  /** Metres from there at which it will do, if something keeps him from it. */ near?: number
  /** He is there. does: what the game wants of it. */ then(b: Body, m: Body, does: () => void): void
}
/** With whom: whoever the game or the button names. Or in words why not. */
export function mateOf(b: Body): Body | string {
  const e = b.found instanceof Work ? b.found.e : b.target, m = bodyOf(e); if (!e) return 'there is nobody to do it with'; if (!m || m === b || !able(m)) return `${e.label} cannot do that`
  return b.e.g._alone ? 'this step is only foreseen' : e.parent ? 'he sits in something' : m.pair || b.pair || m.rider ? 'he is busy with somebody' : b.on !== 'ground' ? 'he does not stand' : m
}
/** Is he on his feet, and has a mind for it? */
const upright = (_b: Body, m: Body) => !m.e.alive ? 'he is dead' : m.on === 'ground' && !m.e.swimming ? undefined : 'the other one does not stand'
/** Face to face, so many metres apart, from wherever he comes; or only from where the other one looks. */
const facing = (apart: (b: Body, m: Body) => number, before = false) => (b: Body, m: Body, to: Vector3) => {
  let x = b.pos.x - m.pos.x, z = b.pos.z - m.pos.z, far = Math.hypot(x, z) || 1; if (before && Math.abs(wrapAngle(yawOf(x, z) - m.yaw)) > 0.9) { x = Math.sin(m.yaw); z = Math.cos(m.yaw); far = 1 }
  const d = Math.max(apart(b, m), b.r + m.r /* nearer he would push a giant along before him and never be there */) / far; to.set(m.pos.x + x * d, m.pos.y, m.pos.z + z * d); return yawOf(-x, -z)
}
const _at = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3()
/** Somebody sits between him and where he wants to stand: then he goes round him, and to is a place on that way. */
function round(b: Body, m: Body, to: Vector3): boolean {
  const x = to.x - b.pos.x, z = to.z - b.pos.z, l = Math.hypot(x, z) || 1, X = m.pos.x - b.pos.x, Z = m.pos.z - b.pos.z, k = (X * x + Z * z) / (l * l), side = (X * z - Z * x) / l, wide = 0.25 * (b.full + m.full); if (k < 0.05 || k > 1 || Math.abs(side) > 0.8 * wide) return false
  const s = (side > 0 ? -wide : wide) / l; to.set(m.pos.x + z * s, to.y, m.pos.z - x * s); return true
}
/** He goes up to him; then both begin. */
const meets = (say: string, o: Meeting): HeroJob => ({ of: 'go', like: 'stand', say, legs: 1, beats: { come: COMES }, cut: LIGHT,
  when: (b: Body) => { const m = mateOf(b); if (typeof m === 'string') return m; const no = o.when?.(b, m); if (no) return no; if (!(b.found instanceof Work)) b.found = new Work(m.e, { how: 'touch', run: runOf(b, m.e) }) },
  begin: (b: Body) => { b.work = b.found as Work; b.now.own = 0 },
  step: (b: Body) => {
    const w = b.work!, m = bodyOf(w.e); if (!m || w.called || m.pair || m.rider || o.when?.(b, m)) return ''; let yaw = o.where(b, m, _at); const off = Math.hypot(_at.x - b.pos.x, _at.z - b.pos.z), past = m.on === 'down' && off > THERE && round(b, m, _at), { x, z } = _at; if (past) yaw = yawOf(x - b.pos.x, z - b.pos.z)
    // He waits for him, and looks who comes. Whoever is played goes on as he likes.
    if (m.on === 'ground' && off < 2.5) { if (!m.steered) m.e.rooted = Math.max(m.e.rooted, 0.1); if (m.speed < 0.3 && m.pad.push < 0.2) m.yaw += clamp(wrapAngle(yawOf(b.pos.x - m.pos.x, b.pos.z - m.pos.z) - m.yaw), -9 * STEP, 9 * STEP) }
    const there = (off < THERE || !b.lead && b.now.own > 0 && off < (o.near ?? 0)) && m.speed < 1, turn = wrapAngle(yaw - b.yaw)
    // Whoever has come round somebody who lies there turns to him before he goes down to him.
    if (there && m.on === 'down' && Math.abs(turn) > 0.5) { b.lead = undefined; b.now.own = 1; b.vel.x = b.vel.z = 0; b.yaw += clamp(turn, -10 * STEP, 10 * STEP); return }
    if (there) { const { x: own } = b.job; b.lead = undefined; b.work = undefined; o.then(b, m, () => w.does()); return b.job.x === own ? '' : undefined /* his hands are at it already */ }
    const { lead: L } = b; if (L) { if (Math.hypot(L.x - x, L.z - z) > 0.3) { L.least = undefined; L.idle = 0 } /* another way: he begins anew to come nearer */ L.x = x; L.z = z; L.yaw = yaw; L.sure = true; L.stops = !past } else if (b.now.own > 2) return ''; else { b.lead = { x, z, yaw, t: COMES, sure: true, stops: !past }; b.now.own++ }
  },
  end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} })
/** Both make their half of it by one clock from there on. */
const both = (lead: string, mate: string) => (b: Body, m: Body, does: () => void) => { joins(b, m, lead, mate, does) }

/** Neither of them walks off by himself, and his stick lets go only when it is pushed anew. */
const BOTH = { stick: false, world: false, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0 } as const
/** Where his two hands wait for what flies to him. */ const catching = new WeakMap<Body, [Meet, Meet]>()
/** Whoever throws somebody up has his back to the wall, if there is one within two steps, and throws him at that. mid: where he stands. */
function walls(P: Pair) {
  const { mate: m, way } = P, { pos: p, around: a, full: h } = m; P.mid.copy(p as Vector3); let least = 1.7
  for (let i = 0; i < 8; i++) { const s = Math.sin(i * Math.PI / 4), c = Math.cos(i * Math.PI / 4), f = a.cast(p.x, p.y + 0.6 * h, p.z, s, 0, c, least); if (!f || Math.abs(f.normal.y) > 0.3) continue; least = f.timeOfImpact; way.set(-f.normal.x, 0, -f.normal.z).normalize(); P.mid.set(p.x + s * least - way.x * 0.4 * h, p.y, p.z + c * least - way.z * 0.4 * h) }
}
/** Whom he wakes. */ const waking = new WeakMap<Body, { m: Body; does: () => void }>()
/** He lies on something, by his own rules on his feet beside it. */ const inBed = (m: Body) => m.body.name === 'lying'
/** Before the bed on which he lies, nearer to his head than he would stand himself, and turned to his shoulders. */
function bedside(b: Body, m: Body, to: Vector3) {
  const { yaw: y, turn, lies } = m.seat, c = Math.cos(y), s = Math.sin(y), up = -Math.sign(turn) * 0.27 * m.full, k = up * 1.25, X = m.pos.x + c * up - s * lies, Z = m.pos.z - s * up - c * lies; to.set(m.pos.x + c * k, m.pos.y, m.pos.z - s * k); return yawOf(X - to.x, Z - to.z)
}
/** Before the knees of whoever sleeps on the ground, which are drawn up to the side on which he does not lie. */
function byKnees(b: Body, m: Body, to: Vector3) { const a = m.yaw + (m.body.side ? -0.8 : 0.8), s = Math.sin(a), c = Math.cos(a), d = 0.235 * (b.full + m.full); to.set(m.pos.x + s * d, m.pos.y, m.pos.z + c * d); return yawOf(-s, -c) }
/** For whom he holds his hand down over the edge, and where that hand is. */ const reaching = new WeakMap<Body, { w: Work; hand: Meet }>()
/** Heights of his own below the edge on which he lies that his hand gets down to. */ const DOWN = 0.17
/** The edge of what he stands on, on the way to somebody below: that place goes to _a, out of its wall to _b. */
function rim(b: Body, m: Body): boolean {
  const { pos: p, around: a } = b; let x = m.pos.x - p.x, z = m.pos.z - p.z; const d = Math.hypot(x, z) || 1; x /= d; z /= d
  for (let k = 0; k <= Math.min(4, d + 0.8); k += 0.12) if (a.floor(p.x + x * k, p.y, p.z + z * k) === undefined) {
    const f = a.cast(p.x + x * (k + 0.3), p.y - 0.12, p.z + z * (k + 0.3), -x, 0, -z, 0.6); if (!f || Math.abs(f.normal.y) > 0.3) return false
    const far = k + 0.3 - f.timeOfImpact; _a.set(p.x + x * far, p.y, p.z + z * far); _b.set(f.normal.x, 0, f.normal.z).normalize(); const o = (m.pos.x - _a.x) * _b.z - (m.pos.z - _a.z) * _b.x, X = _a.x + _b.z * o, Z = _a.z - _b.x * o
    if (Math.abs(o) < 3 && a.floor(X - _b.x * 0.2, p.y, Z - _b.z * 0.2) !== undefined) { _a.x = X; _a.z = Z } return true
  } return false
}
/** In an opening he has no place nearer to its posts than he is wide: there he would push against them. x: he is about to go through that one. */
function beside(b: Body, p: Vector3, x = b.e.g.physics.gates?.round(b.e as Entity, b.r, b.h, _b.set(0, 0, 0))) { if (x) { const k = x.across(p), most = Math.max(0, x.half[0] - b.r); p.addScaledVector(x.right, clamp(k, -most, most) - k) } return p }
/** Too far from each other to hold on, or one of them does something for which he needs his hands. */
const strays = (b: Body, m: Body, at = m.pos) => Math.hypot(b.pos.x - at.x, b.pos.z - at.z) > 0.42 * (b.full + m.full) || Math.abs(b.pos.y - at.y) > 0.6 * b.full || b.on === 'hold' || m.on === 'hold' || b.on === 'water' || m.on === 'down' || b.on === 'down' || (b.body.x.m.tall ?? 1) < 0.7 || (m.body.x.m.tall ?? 1) < 0.7
/** What the two halves of such a move share. */
const half = (say: string, more: Partial<HeroMove> & Pick<HeroMove, 'beats' | 'look'>, each: (b: Body, lead: boolean) => string | void): HeroMove => ({ of: 'go', like: 'stand', say, cut: BOTH, then: { left: 'fall' }, ...more,
  step: (b: Body) => { if (!b.pair && more.open && b.body.past(more.open)) { b.glide(20); return } if (!b.pair) return more.then?.time ?? ''; if (b.steered && b.t > 0.2 && b.pad.fresh && b.pad.push > 0.3) return ''; return each(b, b === b.pair.lead) }, end: (b: Body) => { more.end?.(b); parts(b) } })
/** The place where hands meet: between the two, so high over the ground on which both stand, so far towards the mate. */
function between(b: Body, high: number, on_ = 0, aside = 0) { const P = b.pair!, { way: w, mid: m, meet: k } = P; k.goes(m.x + w.x * on_ + w.z * aside, Math.max(P.lead.pos.y, P.mate.pos.y) + high, m.z + w.z * on_ - w.x * aside) }
/** Lays a hand on the other one's body. */
const lays = (b: Body, limb: 'handL' | 'handR', bone: Bone, way: readonly [number, number, number], seconds: number, along = 0) => b.hold(limb, on(new Flesh(b.pair!.other(b).e, bone, { x: way[0], y: way[1], z: way[2] }, along), 'flat'), seconds)
/** The lower shoulders of the two. */
const low = (b: Body) => Math.min(b.shoulder, b.pair!.other(b).shoulder)
/** How high the shoulders of the taller one are when he has bent, or gone down on a knee, to give the other one his hand. */
const bent = (b: Body, o: Body) => { const h = o.shoulder / b.shoulder; return b.shoulder - (0.24 * kneels(h) + 0.06 * stoops(h)) * b.full }
/** Metres between two who give each other a hand, by what their arms are long: not all of that, and still less of short ones, whose shoulders are wide. And where on the way from the one to the other those meet. */
const armsApart = (k: number) => (b: Body, m: Body) => armOf(b, k) + armOf(m, k), armOf = (b: Body, k: number) => (b.shortArms ? k - 0.14 : k) * b.arm
/** The same with their bellies between them, which faces() adds by itself. */
const withBellies = (k: number) => (b: Body, m: Body) => { const d = armsApart(k)(b, m); return d + belly(b, d / 2) + belly(m, d / 2) }
/** As high as he lifts his hand to somebody ahead of him. */
const lifts = (b: Body) => b.shoulder + 0.35 * b.arm
const nearer = (b: Body, k: number) => { const { lead: a, mate: m } = b.pair!; return (armOf(a, k) - armOf(m, k)) / 2 }
/** Down on a knee takes longer than a step: then both of them take their time. */
const takesTime = (b: Body, much: number) => { const o = b.pair!.other(b), [a, m] = o.shoulder > b.shoulder ? [o, b] : [b, o]; b.body.stretch = 1 + much * kneels(m.shoulder / a.shoulder) }
/** So high that both can reach there, as near to this as may be. */
const within = (b: Body, y: number) => { const o = b.pair!.other(b), [a, m] = o.shoulder > b.shoulder ? [o, b] : [b, o]; return Math.min(Math.max(y, bent(a, m) - 0.5 * a.arm), m.shoulder + 0.8 * m.arm) }
/** Whoever of the two is seen through his own eyes. For him hands meet where he sees them: so high over the ground, and so far to his right. */
const eyed = (b: Body) => { const { lead: a, mate: m } = b.pair!; return through(a) ? a : through(m) ? m : undefined }, through = (b: Body) => b.steered && b.e.player!.input.view === 'first', eyes = (b: Body) => (b.e as { eye?: number }).eye ?? 0.93 * b.full
const seenAt = (b: Body, y: number, below: number, on_: number, right: number, up = 0) => { const s = eyed(b); between(b, within(b, s ? eyes(s) - below : y) + up, on_, !s ? 0 : s === b.pair!.lead ? -right : right) }
/** Two palms that slap, a hand on a back, one that closes round another. */
const CLAP: RecipeOptions = { volume: 0.5, layers: [{ wave: 'noise', seconds: 0.07, attack: 0.0008, filter: 'band', cutoff: 1900, cutoffTo: 900, q: 0.8, fade: 4, volume: 1 }, { wave: 'noise', delay: 0.006, seconds: 0.14, filter: 'band', cutoff: 1300, q: 0.7, fade: 3, volume: 0.4 }] }
const PAT: RecipeOptions = { volume: 0.3, layers: [{ wave: 'noise', seconds: 0.08, attack: 0.002, filter: 'low', cutoff: 700, fade: 4, volume: 1 }, { wave: 'sine', freq: 130, to: 80, seconds: 0.09, fade: 3, volume: 0.6 }] }
const GRASP: RecipeOptions = { volume: 0.3, layers: [{ wave: 'noise', seconds: 0.05, attack: 0.001, filter: 'band', cutoff: 1100, cutoffTo: 600, q: 0.8, fade: 4, volume: 1 }] }
const sound = (b: Body, r: RecipeOptions | string, volume: number, pitch = 1) => b.e.g.sfx?.(r, { at: b.e, volume, pitch, vary: 0.06 })

export const two: MoveSet = {
  // ---- hands that meet ----
  high_five: meets(text`[use] beside a friend.`, { when: upright, where: facing(withBellies(0.735)), then: both('fives', 'fived') }),
  ...pairOf('fives', 'fived', text`Slaps his palm against that of a friend.`, { hands: 1, beats: { wind: 0.2, clap: 0.1, rest: 0.34 }, look: { stance: 'fives', palm: 'flat', face: 'joy' } }, (b, lead) => {
    const o = b.pair!.other(b), d = armsApart(0.735)(b, o); faces(b, d); if (b.at('wind')) takesTime(b, 0.7); if (lead) { const { meet, way } = b.pair!; meet.out.copy(way).negate(); meet.rod.set(0, 1, 0); seenAt(b, low(b) + 0.16 * Math.min(b.full, o.full), 0.1, nearer(b, 0.735), 0.09) }
    if (b.at('clap')) clasps(b, 'handR', 'flat', 0.1); if (b.at('rest') && lead) { b.pair!.does?.(); sound(b, CLAP, 1); const p = b.pair!.meet.now; b.e.g.fx?.('hit_spark', [p.x, p.y, p.z], { scale: eyed(b) ? 0.14 : 0.35, sfx: false }) } if (b.beat === 'rest' && b.u > 0.18) b.drop()
  }),
  handshake: meets(text`[use] beside somebody one meets.`, { when: upright, where: facing(withBellies(0.7)), then: both('shakes', 'shaken') }),
  ...pairOf('shakes', 'shaken', text`Shakes hands with him.`, { hands: 1, beats: { out: 0.28, shake: 1, back: 0.24 }, look: { stance: 'shakes', palm: 'loose', face: 'smile' } }, (b, lead) => {
    const d = armsApart(0.7)(b, b.pair!.other(b)); faces(b, d); if (b.at('out')) takesTime(b, 0.3); if (lead) { const { meet, way } = b.pair!; meet.out.set(-way.z, 0, way.x).negate(); meet.rod.copy(way); const up = b.beat === 'shake' ? 0.045 * Math.sin(6 * Math.PI * b.u) * (1 - 0.4 * b.u) /* three times */ : 0; seenAt(b, 0.76 * low(b), 0.24, nearer(b, 0.7), 0.03, up); if (b.at('shake')) b.pair!.does?.() }
    if (b.at('out')) clasps(b, 'handR', 'clasp', 0.28); if (b.at('back')) b.drop()
  }),
  // ---- arms round somebody ----
  hug: meets(text`[use] beside somebody one likes. Hold it to stay in his arms.`, { when: upright, where: facing((b, m) => near(b, m) + 0.16 * b.full), then: both('hugs', 'hugged') }),
  ...pairOf('hugs', 'hugged', text`Takes somebody in his arms.`, { hands: 2, beats: { open: 0.42, hold: 1.7, part: 0.4 }, look: { stance: 'hugs', palm: 'flat', face: 'smile' } }, (b, lead) => {
    const o = b.pair!.other(b); const in_ = b.beat === 'open' ? b.u : b.beat === 'part' ? 1 - b.u : 1; faces(b, near(b, o) + (b.beat === 'open' ? 0.16 : 0.14) * (1 - in_) * b.full, 0.045 * Math.min(b.full, o.full) * in_ /* or they would meet nose to nose */)
    if (b.beat === 'hold' && b.pair!.lead.steered && b.pair!.lead.pad.down('use')) b.now.t = Math.min(b.now.t, 1.6)
    // Whoever is taller has his arms round the other one's shoulder blades, below the chin; those of the other one go under them and round his ribs. Arms that do not go round somebody lie at his sides.
    if (b.beat === 'open' && b.t > 0.2 && !b.holds.handL) {
      if (b.grown < 0.5 * o.grown) return // only holds out her arms to him: they reach nothing of a giant that one could hold
      const small = b.full < 0.8 * o.full || b.shortArms, tall = b.full > o.full || b.full === o.full && lead
      lays(b, 'handR', tall || small ? 'chest' : 'middle', small ? [1, 0, -0.1] : tall ? [0.2, -0.1, -1] : [0.4, 0.45, -1], 0.24); lays(b, 'handL', tall && !small ? 'chest' : 'middle', small ? [-1, 0.2, -0.1] : tall ? [-0.35, -0.45, -1] : [-0.35, 0, -1], 0.2)
    }
    if (b.at('hold') && lead) { b.pair!.does?.(); sound(b, PAT, 0.7, 0.8) }
    if (b.beat === 'hold' && b.holds.handR && b.body.name === 'hugged') { const x = b.t - 0.75, k = x > 0 && x < 0.9 ? Math.max(0, Math.sin(x * 14)) : 0; b.holds.handR.grip.at.z = 0.05 * k; if (k === 0 && x > 0.1 && x < 0.9 && Math.sin((x - STEP) * 14) > 0) sound(b, PAT, 0.6) }
    if (b.at('part')) b.drop()
  }),
  // Down to it if it is small, and a hand goes from its head to its neck and back again. A person gets a hand on the shoulder.
  pet: meets(text`[use] beside an animal that lets itself be stroked.`, { when: upright, where: facing((b, m) => 0.2 * b.full + m.r + 0.06), then: both('pets', 'petted') }),
  ...halves(text`Strokes an animal.`, { pets: { hands: 1, look: { stance: 'pets', palm: 'flat', face: 'smile', feet: 'hold' } }, petted: { look: { stance: 'hugs', clip: 'idle_calm', face: 'joy' } } }, { down: 0.42, stroke: 1.9, up: 0.35 }, (b, lead) => {
    const P = b.pair!, { mate: m, way: w } = P; if (!lead) { b.glide(20); b.yaw += clamp(wrapAngle(yawOf(-w.x, -w.z) - b.yaw), -5 * STEP, 5 * STEP); return } stands(b, P.mid.x - w.x * (0.1 * b.full + m.r / 2 + 0.03), P.mid.z - w.z * (0.1 * b.full + m.r / 2 + 0.03), yawOf(w.x, w.z))
    const u = b.beat === 'stroke' ? (b.u * 3) % 1 : 0, back = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3; if (b.t > 0.24 && b.beat !== 'up' && !b.holds.handR) b.hold('handR', on(new Flesh(m.e, 'head', { x: 0, y: 1, z: 0.1 }), 'flat'), 0.24)
    const g = b.holds.handR?.grip; if (g) { g.at.z = 0.02 + (u < 0.7 ? 0 : 0.05); g.at.y = -0.12 * m.full * back } if (b.at('stroke')) P.does?.(); if (b.at('up')) b.drop()
  }),
  // ---- up from the ground ----
  help_up: meets(text`[use] beside somebody who lies on the ground.`, { near: 0.4, when: (_b, m) => m.on === 'down' || inBed(m) ? undefined : 'he does not lie on the ground', where: (b, m, to) => inBed(m) ? bedside(b, m, to) : m.body.name === 'asleep' && bones(m) ? byKnees(b, m, to) : facing((b, m) => offs(b, 0.27) + offs(m, 0.27), true)(b, m, to),
    then: (b, m, does) => { if (m.body.name === 'asleep' && bones(m) && bones(b) || inBed(m)) { waking.set(b, { m, does }); b.becomes('wakes') } else joins(b, m, 'helps_up', 'helped_up', does) } }),
  // A hand on him first, that shakes him a little: then he takes the other one, or gets out of his bed by himself.
  wakes: { of: 'go', like: 'crouch', say: text`Wakes a sleeper with a hand on him.`, hands: 1, beats: { down: 0.34, shake: 0.62 }, cut: BOTH, then: { left: 'fall' },
    step: (b: Body) => {
      const { m, does } = waking.get(b)!, bed = inBed(m); if (!m.e.alive || !bed && m.body.name !== 'asleep' || b.steered && b.t > 0.2 && b.pad.fresh && b.pad.push > 0.3) return ''; b.glide(24); b.body.side = bed ? 1 : 0; if (!m.steered) m.e.rooted = Math.max(m.e.rooted, 0.1)
      b.yaw += clamp(wrapAngle((bed ? bedside(b, m, _at) : yawOf(m.pos.x - b.pos.x, m.pos.z - b.pos.z)) - b.yaw), -8 * STEP, 8 * STEP); const arm = m.seat.turn < 0 ? 1 : -1 // the one on her side of the bed
      if (b.at('down')) b.hold('handR', on(bed ? new Flesh(m.e, arm > 0 ? 'armL' : 'armR', { x: 0.7 * arm, y: 0, z: 0.8 }, 0.35) : new Flesh(m.e, 'calfL', { x: 1, y: 0.2, z: 0.4 }, 0.3), 'flat'), 0.32); const g = b.holds.handR?.grip, x = b.beat === 'shake' ? Math.sin(2 * Math.PI * 3.2 * (b.t - 0.34)) : 0; if (g) g.at.x = 0.03 * x
      if (b.beat === 'shake' && x > 0 && Math.sin(2 * Math.PI * 3.2 * (b.t - STEP - 0.34)) <= 0) { m.jolt('hit', 0.06, b.e.right); sound(b, PAT, 0.5) }
      if (b.t >= 0.96 - STEP) { if (!bed) { joins(b, m, 'helps_up', 'helped_up', does); return } does(); m.e._woke?.(); m.becomes('stand_up'); return '' }
    }, end: (b: Body) => { waking.delete(b) }, look: { stance: 'wakes', palm: 'flat', face: 'smile', feet: 'hold' } },
  ...halves(text`Pulls somebody to his feet.`, { helps_up: { hands: 1, look: { stance: 'helps_up', palm: 'loose', face: 'effort', effort: 'hup', feet: 'hold' } }, helped_up: { hands: 1, on: 'down', tall: 0.6, look: { stance: 'helped_up', palm: 'loose', face: 'effort', feet: 'free' } } }, { reach: 0.42, pull: 0.62, stand: 0.36 }, (b, lead) => {
    // His feet stay where they are and he comes up over them: so he goes on by what they were ahead of him. She goes back with her weight a little.
    const P = b.pair!, { mate: m, meet, way, mid } = P, r = b.beat === 'reach' ? 0 : b.beat === 'pull' ? b.u ** 1.6 * (2.6 - 1.6 * b.u) : 1, own = offs(P.lead, 0.27), d = own + offs(m, 0.27), back = 0.13 * P.lead.full * r, on = 0.24 * m.full * r
    if (lead) {
      stands(b, mid.x - way.x * (d / 2 + back), mid.z - way.z * (d / 2 + back), yawOf(way.x, way.z)); meet.out.set(-way.z, 0, way.x).negate(); meet.rod.copy(way); /* no higher than his chest while he squats, or his arm would lie over his face */ const l = Math.min(b.full, m.full), top = through(b) ? eyes(b) - 0.3 : Math.min(0.62 * l, 0.5 * m.full); const from = Math.min(0.44 * m.full, lifts(b)); between(b, from + (top - from) * r * r, (own - d / 2) * (1 - r) + 0.04 - (0.44 * on + 0.56 * back) - 0.15 * r); if (b.at('pull')) { P.does?.(); sound(b, GRASP, 1) }
    } else stands(b, mid.x + way.x * (d / 2 - on), mid.z + way.z * (d / 2 - on), yawOf(-way.x, -way.z), 14)
    if (b.at('reach')) clasps(b, 'handR', 'clasp', 0.4); if (b.at('stand')) { b.drop('handR'); if (lead) lays(b, 'handL', 'armR', [-0.7, 0, 0.7], 0.16, 0.55) } if (b.beat === 'stand' && b.u > 0.75) b.drop()
  }),
  // ---- on somebody ----
  carry: takes(text`[use] beside somebody who cannot walk, or who lets himself be carried.`), shoulder: takes(text`[use] beside somebody who is to go along, whether he likes it or not.`, 'shoulder'),
  hoists: { of: 'go', like: 'stand', say: text`Takes somebody on his back or in his arms.`, hands: 2, beats: { down: 0.42, up: 0.55 }, cut: { ...BOTH, hit: 'up' }, then: { left: 'fall' },
    step: (b: Body) => {
      const R = b.load; if (!(R instanceof Rider) || R.lost) return ''; const { m } = R
      if (b.beat === 'down') { const yaw = reachFor(b, m, R.hold, _at); stands(b, _at.x, _at.z, yaw); if (!m.steered) m.e.rooted = Math.max(m.e.rooted, 0.1) } else { b.glide(20); if (b.at('up')) { R.lifts(0.5); sound(b, PAT, 0.8, 0.7) } }
    },
    end: (b: Body) => { const R = b.load; if (R instanceof Rider && !R.up) R.lets() }, look: { stance: 'hoists', palm: 'loose', face: 'effort', effort: 'hup', feet: 'hold' } },
  borne: { of: 'go', like: 'stand', on: 'hold', tall: 0.6, say: text`Carried by somebody. [jump] and he is on his own feet again.`, hands: 2, cut: { ...BOTH, hit: false, dash: false, jump: false, roll: false, crouch: false, use: false, attack: false },
    begin: (b: Body) => { const R = b.rider; if (!R || R.limp) return; const l = R.hold === 'back' ? ['handL', 'handR'] as const : R.hold === 'arms' ? [R.side > 0 ? 'handR' : 'handL'] as const : []; for (const k of l) { const s = k === 'handL' ? 1 : -1; b.hold(k, on(R.hold === 'back' ? new Flesh(R.b.e, 'chest', { x: 0.42 * s, y: 0.28, z: 1 }) : new Flesh(R.b.e, 'chest', { x: -0.4 * R.side, y: 0.75, z: -1 }), 'flat'), 0.32) } },
    step: (b: Body) => { const R = b.rider; if (!R) return ''; b.body.side = R.side > 0 ? 1 : 0; b.vel.set(0, 0, 0); b.clings(); if (b.steered && b.pad.waits('jump')) { b.pad.eat('jump'); R.lets(); b.leap(0.5); return '' } }, end: (b: Body) => b.rider?.lets(), look: { stance: 'borne', side: 'foot', palm: 'flat', feet: 'free', join: 0.4, about: 0 } },
  set_off: { of: 'go', like: 'stand', on: 'hold', say: text`Set on his feet again.`, cut: { ...BOTH, hit: false, dash: false, jump: false, roll: false, crouch: false, use: false, attack: false }, step: (b: Body) => { if (!b.rider) return ''; b.vel.set(0, 0, 0); b.clings() }, end: (b: Body) => b.rider?.lets(), look: { stance: 'set_off', feet: 'free', join: 0.3, about: 0 } },
  // ---- hand in hand ----
  lead: meets(text`[use] beside a friend, and again to let go.`, { when: upright, where: facing((b, m) => 0.2 * (b.full + m.full)), then: both('leads', 'led') }),
  leads: { of: 'go', like: 'stand', legs: 1, hands: 1, say: text`Hand in hand: he goes ahead, the other one comes along.`, beats: { on: Infinity }, cut: { world: 0, hit: 0, dash: 0, roll: 0, attack: 0 },
    step: (b: Body) => {
      const P = b.pair; if (!P || b !== P.lead || strays(b, P.mate, P.seen(b, _c.copy(P.mate.pos as Vector3))) || P.gate?.open === false) return ''; const { mate: m, meet, gate } = P, far = P.far ??= new Meet(b.e), y = b.yaw, s = Math.sin(y), c = Math.cos(y), half = 0.1 * b.full, own = 0.1 * m.full
      // Whoever has no player of his own, or lets go of the stick, comes along on the left, half a step behind.
      if (m.on === 'ground' && !(m.steered && m.pad.push > 0.15 && !m.lead?.along /* else that is no stick, but how he is led */)) { const aside = 0.15 * (b.full + m.full), back = 0.1 * b.full + 0.05 * b.speed, { x, z } = beside(m, P.seen(m, _a.set(b.pos.x + c * aside - s * back, b.pos.y, b.pos.z - s * aside - c * back)), gate), way = _b.set(s, 0, c), yaw = gate ? yawOf(gate.other.way(way).x, way.z) : y; if (b.speed > 0.2 || Math.hypot(x - m.pos.x, z - m.pos.z) > 0.12) m.lead = { x, z, yaw, t: 0.2, along: gate ? { vel: gate.other.way(new Vector3().copy(b.vel as Vector3)) } : b }; else m.yaw += clamp(wrapAngle(yaw - m.yaw), -4 * STEP, 4 * STEP) }
      if (b.vel.y > 2 && !b.m.grounded && m.m.grounded) m.becomes('jump')
      // Between their shoulders, as far down as both arms let it hang; and it swings a little with their steps.
      const a = _a.set(b.pos.x + c * half, b.pos.y + b.shoulder, b.pos.z - s * half), o = P.seen(b, _b.set(m.pos.x - Math.cos(m.yaw) * own, m.pos.y + m.shoulder, m.pos.z + Math.sin(m.yaw) * own)), long = 0.5 * (0.27 * b.full + 0.27 * m.full), d = Math.hypot(a.x - o.x, a.z - o.z) / 2, w = 0.05 * Math.sin(2 * Math.PI * b.phase) * Math.min(1, b.speed / 1.5)
      meet.out.set(a.x - o.x, 0, a.z - o.z); if (meet.out.lengthSq() < 1e-4) meet.out.set(-c, 0, s); meet.out.normalize(); meet.rod.set(s, 0, c); const at = _at.set((a.x + o.x) / 2 + s * w, Math.min(a.y, o.y) - Math.sqrt(Math.max(0.0004, long * long - d * d)) * 0.97, (a.z + o.z) / 2 + c * w), hers = P.seen(m, _c.copy(at))
      far.out.copy(meet.out); far.rod.copy(meet.rod); if (gate) { gate.other.way(far.out); gate.other.way(far.rod) } far.goes(hers.x, hers.y, hers.z); meet.goes(at.x, at.y, at.z); if (!b.holds.handL) clasps(b, 'handL', 'clasp', 0.25); if (P.does) { const { does } = P; P.does = undefined; does() }
    }, end: (b: Body) => parts(b), look: {} } as HeroJob,
  led: { of: 'go', like: 'stand', legs: 1, hands: 1, say: text`Hand in hand: whoever lets go of the stick is taken along.`, beats: { on: Infinity }, cut: { world: 0, hit: 0, dash: 0, roll: 0, attack: 0 },
    step: (b: Body) => { const P = b.pair; if (!P) return ''; if (P.meet.now.lengthSq() && !b.holds.handR) clasps(b, 'handR', 'clasp', 0.25) }, end: (b: Body) => { if (b.lead?.along) { b.lead = undefined; if (!b.steered) b.e.wish.set(0, 0, 0) } parts(b) }, look: {} } as HeroJob,
  // ---- from hand to hand ----
  // His hands are where it comes, and close on it (carry.ts throws it at whoever can).
  catch: { of: 'go', like: 'stand', say: text`Stand free when a friend throws something to you: you catch it. hero.do('catch', ball).`, hands: 2, legs: 0.4, beats: { wait: 1.6 }, cut: { world: 0, hit: 0, dash: 0, roll: 0, use: false, attack: 0 }, when: (b: Body) => b.load ? 'his hands are full' : b.target?.body?.kind === 'dynamic' ? undefined : 'nothing comes that he could catch',
    begin: (b: Body) => { b.work = new Work(b.target!, { how: 'lift' }); catching.set(b, [new Meet(b.e), new Meet(b.e)]) },
    step: (b: Body) => {
      const w = b.work!, { e } = w, knobs = catching.get(b)!; if (!e.alive || b.load || !e.data.$lift) return ''; const box = boxOf(e), half = Math.max(0.05, Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2), one = holdOf(e) === 'one', at = _a.copy(box.min).add(box.max).multiplyScalar(0.5).applyQuaternion(e.quat).add(e.pos), y = b.yaw, s = Math.sin(y), c = Math.cos(y)
      const x = at.x - b.pos.x, z = at.z - b.pos.z, far = Math.hypot(x, z); if (far > 0.25) b.yaw += clamp(wrapAngle(yawOf(x, z) - y), -12 * STEP, 12 * STEP); if (far > 0.8 && x * e.vel.x + z * e.vel.z > 0 || at.y < b.pos.y + 0.1 * b.h) return '' /* it is past him */
      const near = Math.hypot(x - s * 0.16 * b.h, at.y - b.pos.y - 0.92 * b.shoulder, z - c * 0.16 * b.h)
      if (near < half + 0.24 * b.h) {
        const grab = (l: LimbName, k: number) => { b.hold(l, gripOn(e, 'point', 'flat', { x: at.x + c * half * k, y: at.y, z: at.z - s * half * k }, { x: c * k, y: 0, z: -s * k }), 0.05); w.limbs.push(l) }, hard = Math.min(1, Math.hypot(e.vel.x, e.vel.y, e.vel.z) / 14)
        if (!one) grab('handL', 1); grab('handR', -1); w.over = true; e.vel.set(0, 0, 0); (e.data.$lift as (who: Entity) => void)(b.e); b.jolt('hit', 0.1 + 0.2 * hard, { x, y: 0, z }); sound(b, PAT, 0.7 + 0.6 * hard); b.tell('catch', e); return ''
      }
      // Up to it as far as his arms go, a little ahead of where it is.
      _b.copy(at).addScaledVector(e.vel, 0.05); _b.x -= b.pos.x; _b.y -= b.pos.y + 0.94 * b.shoulder; _b.z -= b.pos.z; _b.clampLength(0, 0.9 * b.arm + 0.04 * b.h); _b.x += b.pos.x; _b.y += b.pos.y + 0.94 * b.shoulder; _b.z += b.pos.z
      for (let i = 0; i < 2; i++) { const k = i ? -1 : 1, o = (one ? 0.05 : half + 0.03) * k, K = knobs[i]; K.out.set(-c * k, 0, s * k).addScaledVector(UPWARDS, 0.2).normalize(); K.rod.set(0, 1, 0); K.goes(_b.x + c * o, _b.y, _b.z - s * o); if (b.t > 0.06 && !b.holds[i ? 'handR' : 'handL']) b.hold(i ? 'handR' : 'handL', on(K, 'loose'), 0.2) }
    }, end: (b: Body) => { b.work = undefined; catching.delete(b) }, look: { face: 'smile' } } as HeroJob,
  // ---- up a wall ----
  leg_up: meets(text`[use] beside a friend at a wall: he makes a step of his hands and throws you up.`, { when: upright, where: facing((b, m) => 0.21 * (b.full + m.full), true), then: (b, m, does) => { walls(joins(b, m, 'climbs', 'boosts', does)) } }),
  boost: meets(text`[use] beside a friend at a wall: he goes up over your hands.`, { when: upright, where: facing((b, m) => 0.21 * (b.full + m.full)), then: (b, m, does) => { walls(joins(m, b, 'climbs', 'boosts', does)) } }),
  cups: { of: 'go', like: 'crouch', say: text`Hands made into a step: whoever runs into them is thrown up. hero.do('cups').`, hands: 2, beats: { down: 0.3, wait: Infinity }, open: 'wait', cut: { world: false, hit: 0 }, then: { left: 'fall' },
    step: (b: Body) => {
      b.glide(24); if (b.beat !== 'wait' || b.e.g.clock.tick % 3) return; if (!b.steered && b.t > 8) return '' // nobody wants it
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw); for (const e of b.e.g.entities) {
        const m = e !== b.e && e.actor ? bodyOf(e) : undefined; if (!m || m.pair || upright(b, m) || Math.abs(m.pos.y - b.pos.y) > 0.4) continue
        const x = m.pos.x - b.pos.x, z = m.pos.z - b.pos.z, d = Math.hypot(x, z); if (d < 0.36 * (b.full + m.full) && (x * s + z * c) > 0.7 * d && (m.pad.push > 0.3 || m.speed > 1) && -(m.vel.x * x + m.vel.z * z) > 0.4 * d * m.speed) { walls(joins(m, b, 'climbs', 'boosts')); return }
      }
    }, look: { stance: 'boosts', palm: 'loose', feet: 'hold' } },
  climbs: half(text`A foot in the hands of a friend, and up.`, { on: 'hold', hands: 2, beats: { step: 0.36, up: 0.3 }, look: { stance: 'climbs_by', palm: 'flat', face: 'effort', effort: 'hup', feet: 'free', about: 0 } }, (b) => {
    const P = b.pair!, { mate: m, meet, way: w } = P, u = b.beat === 'up' ? b.u * b.u : 0, k = b.beat === 'up' ? 1 : clamp((b.u - 0.45) / 0.55), y = m.pos.y + (0.34 + 0.44 * u) * m.full; meet.out.copy(UPWARDS); meet.rod.set(w.z, 0, -w.x); meet.goes(m.pos.x - w.x * 0.17 * m.full, y, m.pos.z - w.z * 0.17 * m.full)
    if (b.at('step')) { b.from.copy(b.pos); b.hold('footR', on(meet, 'flat'), 0.22); for (const s of [1, -1] as const) b.hold(s > 0 ? 'handL' : 'handR', on(new Flesh(m.e, s > 0 ? 'armR' : 'armL', { x: 0, y: 1, z: 0.2 }, 0.05), 'flat'), 0.2) }
    if (b.at('up')) { P.does?.(); sound(b, GRASP, 0.8) } if (u > 0.5) b.drop('hands')
    // Over the foot that stands in those hands.
    const e = k * k * (3 - 2 * k), X = m.pos.x - w.x * 0.24 * b.full, Z = m.pos.z - w.z * 0.24 * b.full; _a.set(b.from.x + (X - b.from.x) * Math.min(1, b.t / 0.3), b.from.y + (y - 0.12 * b.full * (1 - u) - b.from.y) * e, b.from.z + (Z - b.from.z) * Math.min(1, b.t / 0.3)); b.stay(_a); b.face(w.x, w.z, 12)
    if (b.t > 0.645) { b.along.copy(w); return 'boosted' }
  }),
  boosted: { of: 'go', like: 'jump', on: 'air', air: 1, say: text`Thrown up by a friend: push the stick to where you want to be.`, cut: { jump: 0.25 }, then: { land: 'go' },
    begin: (b: Body) => { const j = b.e.jumpHeight, H = 0.92 * b.full; b.leap(H / j, 2, yawOf(b.along.x, b.along.z)); b.whole = true; sound(b, 'whoosh', 0.5) }, step: (b: Body) => {
      // Without the stick too he flies over his friend's head, and takes hold of the edge that he has been thrown up to.
      if (b.pad.push > 0.2) { b.fly(1); return } b.e.wish.copy(b.along); if (b.vel.y < 2 && b.e.skills.ledge) { if (b.around.lip()) return 'hang'; if (lowTop(b) !== undefined) return 'pull_up' } carry(b)
    }, end: lands, look: { clip: 'jump', effort: 'yah', feet: 'free' } },
  boosts: half(text`Makes a step of his hands for a friend, and throws him up.`, { hands: 2, beats: { step: 0.36, up: 0.27, after: 0.45 }, open: 'after', look: { stance: 'boosts', palm: 'loose', face: 'effort', effort: 'hup', feet: 'hold' } }, (b) => {
    const { way: w, mid: at } = b.pair!; stands(b, at.x, at.z, yawOf(-w.x, -w.z)); if (b.at('step')) { const { meet } = b.pair!; meet.once(() => { for (const l of ['handL', 'handR'] as const) b.hold(l, { ...on(meet, 'clasp', true), at: { x: l === 'handL' ? -0.045 : 0.045, y: 0, z: 0 } }, 0.18) }) }
  }),
  // Flat on his belly at the edge, one arm down: whoever hangs there, or leaps at that hand, is pulled up.
  hand_up: { of: 'go', like: 'stand', say: text`[use] at an edge over a friend: you pull him up.`, legs: 1, beats: { come: COMES }, cut: LIGHT,
    when: (b: Body) => { const m = mateOf(b); return typeof m === 'string' ? m : m.pos.y > b.pos.y - 0.6 * b.full ? 'the other one is not below him' : rim(b, m) ? undefined : 'there is no edge over the other one' },
    begin: (b: Body) => { const m = bodyOf(b.found instanceof Work ? b.found.e : b.target)!; b.work = b.found instanceof Work ? b.found : new Work(m.e, { how: 'touch', run: runOf(b, m.e) }); rim(b, m); b.from.copy(_a); b.out.copy(_b); b.lead = { x: _a.x - _b.x * 0.18 * b.full, z: _a.z - _b.z * 0.18 * b.full, yaw: yawOf(_b.x, _b.z), t: COMES, sure: true, stops: true } },
    step: (b: Body) => { if (b.lead) return; const w = b.work!; b.work = undefined; if (w.called || Math.hypot(b.from.x - b.out.x * 0.18 * b.full - b.pos.x, b.from.z - b.out.z * 0.18 * b.full - b.pos.z) > 0.4) return ''; b.found = w; b.becomes('reaches_down'); b.found = undefined; return '' }, end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} } as HeroJob,
  reaches_down: { of: 'go', like: 'crouch', on: 'down', tall: 0.4, say: text`Reaches down over an edge: a friend who hangs there or leaps at that hand is pulled up.`, hands: 1, beats: { down: 0.45, wait: Infinity }, cut: { ...BOTH, jump: 'wait', roll: 'wait', use: 'wait', hit: 0 }, then: { left: 'fall' },
    begin: (b: Body) => { b.mark = b.e.g.clock.tick; const hand = new Meet(b.e); reaching.set(b, { w: b.found as Work, hand }); b.e.g.sfx?.(PAT, { at: b.e, volume: 0.6 }) },
    step: (b: Body) => {
      const { w, hand } = reaching.get(b)!, m = bodyOf(w.e), { from: e, out: n } = b; if (!m || !m.e.alive || b.beat === 'wait' && stirs(b)) return ''; stands(b, e.x - n.x * 0.18 * b.full, e.z - n.z * 0.18 * b.full, yawOf(n.x, n.z)); 
      // It beckons a little.
      const t = b.t, o = 0.075 * b.full; hand.out.set(n.z, 0, -n.x); hand.rod.set(n.x, -1, n.z).normalize(); hand.goes(e.x + n.x * o, e.y + (0.012 * Math.sin(5 * t) - DOWN) * b.full, e.z + n.z * o); if (b.t > 0.24 && !b.holds.handR) b.hold('handR', on(hand, 'loose'), 0.24)
      if (b.beat !== 'wait') return
      const x = m.pos.x - e.x, z = m.pos.z - e.z, along = x * n.z - z * n.x, off = x * n.x + z * n.z, low = e.y - 0.25 * b.full, high = m.pos.y + (m.on === 'hold' ? 1.02 : 1.12) * m.full
      // He slides along the edge to be over him.
      if (Math.abs(along) > 0.05 && Math.abs(along) < 1.6 && !b.steered) { const s = Math.sign(along) * Math.min(Math.abs(along), 0.9 * STEP); if (b.around.floor(e.x + n.z * Math.sign(along) * 0.3 - n.x * 0.2, e.y, e.z - n.x * Math.sign(along) * 0.3 - n.z * 0.2) !== undefined) { e.x += n.z * s; e.z -= n.x * s } }
      if (Math.abs(along) < 0.45 * b.full && off < 0.6 * m.full && off > -0.3 && high > low && m.vel.y < 4.5 && (m.body.name === 'hang' || m.on === 'air')) { m.from.copy(e); m.out.copy(n); m.brim = e.y; m.host = b.m.ground; joins(b, m, 'pulls_up', 'pulled_up', () => w.does()); return }
      // Whom nobody plays takes it by himself.
      if (m.steered || m.on !== 'ground' || m.busy || (b.e.g.clock.tick - b.mark) * STEP < 0.75) return; b.mark = b.e.g.clock.tick; m.found = new Work(b.e, { how: 'touch' }); m.becomes('take_hand'); m.found = undefined
    }, end: (b: Body) => { reaching.delete(b) }, button: (b: Body) => b.beat === 'wait' ? text`Stand up` /* button: she lies at an edge and holds her hand down to a friend, max 14 */ : undefined, look: { stance: 'reaches_down', palm: 'loose', feet: 'free', join: 0.3 } },
  // He comes to stand under that hand and leaps at it.
  take_hand: { of: 'go', like: 'stand', say: text`[use] or [jump] under the hand that a friend holds down to you: he pulls you up.`, legs: 1, beats: { come: COMES }, cut: LIGHT, when: (b: Body) => { const m = mateOf(b); return typeof m === 'string' ? m : reaching.has(m) ? undefined : 'nobody holds a hand down to him' },
    begin: (b: Body) => { b.work = b.found instanceof Work ? b.found : new Work(b.target!, { how: 'touch', run: runOf(b, b.target!) }) },
    step: (b: Body) => {
      const w = b.work!, m = bodyOf(w.e); if (!m || w.called || !reaching.has(m) || b.on !== 'ground') return ''; const { from: e, out: n } = m, x = e.x + n.x * 0.24 * b.full, z = e.z + n.z * 0.24 * b.full
      if (Math.hypot(x - b.pos.x, z - b.pos.z) > 0.2) { if (b.lead) { b.lead.x = x; b.lead.z = z } else if (b.now.own) return ''; else { b.lead = { x, z, yaw: yawOf(-n.x, -n.z), t: COMES, sure: true, stops: true }; b.now.own = 1 } return }
      b.lead = undefined; b.vel.set(0, 0, 0); b.yaw = yawOf(-n.x, -n.z); w.does(); b.becomes('jump'); b.rising = false; b.whole = true /* as high as he can, whatever button that was */; return ''
    }, end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} } as HeroJob,
  pulls_up: half(text`Pulls a friend up over an edge.`, { on: 'down', tall: 0.6, hands: 1, beats: { catch: 0.16, haul: 0.7, stand: 0.3 }, look: { stance: 'pulls_up', palm: 'loose', face: 'effort', effort: 'hup', feet: 'free' } }, (b) => {
    const { mate: m, meet, does } = b.pair!, { from: e, out: n } = b, u = b.beat === 'catch' ? 0 : b.beat === 'haul' ? b.u : 1, k = u * u * (3 - 2 * u), back = (0.18 + 0.3 * k) * b.full, y = e.y + ((0.61 + DOWN) * k - DOWN) * b.full, o = 0.07 * b.full * (1 - k) - 0.22 * b.full * k
    stands(b, e.x - n.x * back, e.z - n.z * back, yawOf(n.x, n.z)); meet.out.set(n.z, 0, -n.x); meet.rod.set(n.x * (1 - k), k - 1, n.z * (1 - k)); if (meet.rod.lengthSq() < 0.01) meet.rod.set(n.x, 0, n.z); meet.goes(e.x + n.x * o, y, e.z + n.z * o)
    if (b.at('catch')) { b.mark = m.pos.y; clasps(b, 'handR', 'clasp', 0.1); sound(b, CLAP, 0.6, 0.8) } if (b.at('haul')) { does?.(); b.e.g.sfx?.(PAT, { at: b.e, volume: 0.8, pitch: 0.7 }) } if (b.at('stand')) b.drop()
  }),
  pulled_up: half(text`Is pulled up by a friend.`, { on: 'hold', hands: 1, beats: { catch: 0.16, haul: 0.7, stand: 0.3 }, look: { stance: 'pulled_up', palm: 'loose', face: 'effort', feet: 'free', about: 0 } }, (b) => {
    // Up along the wall first, then in over the edge: his feet stay under him.
    const { from: e, out: n } = b, u = b.beat === 'catch' ? 0 : b.beat === 'haul' ? b.u : 1, k = u * u * (3 - 2 * u), over = clamp((k - 0.5) / 0.5), low = e.y - (1.02 + DOWN) * b.full, off = 0.24 * b.full
    if (b.at('catch')) { b.grip = undefined; clasps(b, 'handR', 'clasp', 0.1); b.to.copy(b.pos); b.span = 0 } b.span = Math.min(1, b.span + STEP / 0.14); const x = e.x + n.x * (off - (off + 0.17 * b.full) * over), z = e.z + n.z * (off - (off + 0.17 * b.full) * over), y = low + (e.y + 0.01 - low) * k, s = b.span
    _a.set(b.to.x + (x - b.to.x) * s, b.to.y + (y - b.to.y) * s, b.to.z + (z - b.to.z) * s); b.stay(_a); b.face(-n.x, -n.z, 14); if (u >= 1) { b.m.grounded = true; b.m.air = 0 } if (b.at('stand')) b.drop()
  }),
  // ---- rough ----
  tackle: { of: 'go', like: 'run', say: text`[use] at a run at somebody: both of you go down.`, legs: 1, beats: { come: 1.6 }, cut: { ...LIGHT, stick: false }, when: (b: Body) => { const m = mateOf(b); return typeof m === 'string' ? m : upright(b, m) },
    begin: (b: Body) => { b.work = b.found instanceof Work ? b.found : new Work(bodyOf(b.target)!.e, { how: 'touch', run: runOf(b, b.target!) }) },
    step: (b: Body) => {
      const w = b.work!, m = bodyOf(w.e); if (!m || w.called || m.pair || upright(b, m)) return ''; const x = m.pos.x - b.pos.x, z = m.pos.z - b.pos.z, d = Math.hypot(x, z)
      if (d < 0.4 * (b.full + m.full) + 0.05 * b.speed) { b.lead = undefined; b.work = undefined; joins(b, m, 'tackles', 'tackled', () => w.does()); return '' } if (b.lead) { b.lead.x = m.pos.x; b.lead.z = m.pos.z } else if (b.now.own) return ''; else b.lead = { x: m.pos.x, z: m.pos.z, yaw: yawOf(x, z), t: 1.6, sure: true, way: { x: x / d, y: 0, z: z / d } }; b.now.own = 1
    }, end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} } as HeroJob,
  ...halves(text`Throws himself at somebody: both go down.`, { tackles: { hands: 2, on: 'down', tall: 0.5, middle: [0.3, 0.14, 0.5], open: 'lie', cut: { ...BOTH, jump: 'lie', roll: 'lie', dash: 'lie' }, then: { time: 'push_up' }, look: { stance: 'tackles', palm: 'flat', face: 'rage', effort: 'yah', feet: 'free', join: 0.12 } }, tackled: { on: 'down', tall: 0.5, middle: [0.3, 0.12, 0.45], look: { stance: 'tackled', face: 'shock', effort: 'uff', feet: 'free', join: 0.14 } } }, { fly: 0.3, down: 0.18, lie: 0.34 }, (b, lead) => {
    const P = b.pair!, { way: w, lead: a, mate: m } = P; if (b.at('fly')) { if (lead) { P.looks(); b.mark = Math.max(3.4, Math.min(7, b.speed)); sound(b, PAT, 1, 0.6); for (const s of [1, -1] as const) b.hold(s > 0 ? 'handL' : 'handR', on(new Flesh(m.e, 'hips', { x: -0.9 * s, y: 0.5, z: -0.5 }), 'flat'), 0.1) } }
    const v = a.mark * (b.beat === 'fly' ? 1 : b.beat === 'down' ? 1 - 0.75 * b.u : 0.25 * (1 - b.u)), d = 0.3 * a.full; b.vel.x = w.x * v; b.vel.z = w.z * v; if (lead) { b.yaw = yawOf(w.x, w.z); const x = m.pos.x - w.x * d - b.pos.x, z = m.pos.z - w.z * d - b.pos.z; b.vel.x += x * 9; b.vel.z += z * 9 } else b.yaw += clamp(wrapAngle(yawOf(-w.x, -w.z) - b.yaw), -14 * STEP, 14 * STEP); b.glide(0)
    if (b.at('down') && lead) { P.does?.(); a.e.player?.camera.shake(0.25) } if (b.at('lie')) { b.drop(); if (!lead) { leaves(P); return 'floored' } }
  }),
  throw: meets(text`[use] beside somebody whom one throws over the hip.`, { when: upright, where: facing((b, m) => 0.17 * (b.full + m.full)), then: both('throws', 'thrown_over') }),
  ...halves(text`Throws somebody over his shoulder.`, { throws: { hands: 2, open: 'slam', look: { stance: 'throws', palm: 'fist', face: 'effort', effort: 'yah', feet: 'hold' } }, thrown_over: { on: 'hold', hands: 1, look: { stance: 'thrown_over', face: 'shock', effort: 'uff', feet: 'free', about: 0 } } }, { grab: 0.2, turn: 0.24, over: 0.36, slam: 0.3 }, (b, lead) => {
    const P = b.pair!, { way: w, mid, lead: a, mate: m, meet } = P, turn = b.beat === 'grab' ? 0 : b.beat === 'turn' ? b.u * b.u * (3 - 2 * b.u) : 1, over = b.beat === 'over' ? b.u : b.beat === 'slam' ? 1 : 0, d = 0.17 * (a.full + m.full), y = a.pos.y; if (b.at('grab') && lead) P.looks()
    if (lead) {
      stands(b, mid.x - w.x * d * (0.5 - 0.42 * turn), mid.z - w.z * d * (0.5 - 0.42 * turn), yawOf(w.x, w.z), 14); b.yaw = yawOf(w.x, w.z) + Math.PI * turn
      // The arm that he has got hold of goes over his shoulder and down before him.
      const f = a.full, o = 0.02 * f - 0.05 * f * turn - 0.3 * f * over; meet.out.set(w.z, 0, -w.x); meet.rod.copy(w); meet.goes(mid.x + w.x * o, y + (0.62 + 0.14 * turn - 0.56 * over * over) * f, mid.z + w.z * o)
      if (b.at('grab')) { clasps(b, 'handR', 'clasp', 0.16); b.hold('handL', { ...on(meet, 'clasp'), at: { x: 0.09, y: 0, z: 0 } }, 0.2) } if (b.at('over')) sound(b, 'whoosh', 0.5); if (b.at('slam')) { P.does?.(); b.drop() }
      return
    }
    if (b.at('grab')) clasps(b, 'handR', 'loose', 0.16); if (b.beat !== 'slam') { const x = d * (0.5 - 0.22 * turn) - over * (d * 0.28 + 0.5 * m.full), h = 4 * over * (1 - over) * 0.3 * m.full + 0.06 * m.full * turn * (1 - over); _a.set(mid.x + w.x * x, y + h, mid.z + w.z * x); b.stay(_a, b.beat === 'grab' ? 0.3 : 1); b.yaw = yawOf(-w.x, -w.z) } else { leaves(P); b.m.grounded = true; a.e.player?.camera.shake(0.35); return 'floored' }
  }),
  // Out of the seat of a car, by the collar and an arm, and onto the road beside whoever does it (kit/garage/board.ts).
  ...halves(text`Drags a driver out of his car.`, { hauls: { hands: 2, open: 'drop', then: {}, look: { stance: 'hauls_out', palm: 'fist', face: 'effort', effort: 'yah', feet: 'hold' } }, hauled: { on: 'hold', tall: 0.6, look: { stance: 'hauled', face: 'shock', effort: 'hah', feet: 'free', about: 0 } } }, { grab: 0.38, heave: 0.48, drop: 0.3 }, (b, lead) => {
    const P = b.pair!, { way: w, mate: m } = P, k = b.beat === 'grab' ? 0 : b.beat === 'heave' ? b.u * b.u * (3 - 2 * b.u) : 1
    if (lead) {
      if (b.at('grab')) { P.looks(); m.from.copy(m.pos); m.to.set(b.pos.x + w.x * 0.06 * b.full + w.z * 0.3 * b.full, b.pos.y, b.pos.z + w.z * 0.06 * b.full - w.x * 0.3 * b.full); const s = Math.sin(m.yaw) * w.z - Math.cos(m.yaw) * w.x > 0 ? 1 : -1; b.hold('handR', on(new Flesh(m.e, 'chest', { x: 0.9 * s, y: 0.7, z: 0.35 }), 'fist'), 0.36); b.hold('handL', on(new Flesh(m.e, s > 0 ? 'armL' : 'armR', { x: 0.8 * s, y: 0, z: 0.4 }, 0.6), 'fist'), 0.36) }
      b.glide(20); b.yaw = yawOf(w.x, w.z) + 1.15 * k; if (b.at('heave')) { P.does?.(); sound(b, GRASP, 1) } if (b.at('drop')) b.drop(); return
    }
    if (b.beat === 'drop') { leaves(P); b.m.grounded = true; b.vel.set(-w.x * 1.6 + w.z * 1.2, 0, -w.z * 1.6 - w.x * 1.2); return 'floored' }
    const p = b.from, q = b.to; if (b.at('grab')) b.span = b.yaw; _a.set(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k + 0.1 * b.full * Math.sin(Math.PI * k), p.z + (q.z - p.z) * k); b.stay(_a); b.yaw = b.span + wrapAngle(yawOf(w.x, w.z) - b.span) * k
  }),
}
/** Thrown up onto something he takes a step in from its edge. Whom nobody plays goes on that way only until he stands there, over the edge by his hands if he must. */
function lands(b: Body) {
  const { along: { x, z }, e } = b, { clock } = e.g, steps = () => { if (b.steered && b.pad.push > 0.2) return; const d = 0.3 * b.full, { pos: p } = b; b.lead = { x: p.x + x * d, z: p.z + z * d, yaw: yawOf(x, z), t: 0.7, sure: true, stops: true } }
  if (b.m.grounded) { steps(); return } if (b.steered) return
  const from = clock.tick, on = clock.every(STEP, () => { const up = b.body.name === 'hang' || b.on === 'air'; if (e.alive && up && clock.tick - from < 240) { e.wish.set(x, 0, z); return } on.cancel(); e.wish.set(0, 0, 0); if (b.m.grounded) steps() })
}
/** Goes to where he can pick somebody up, and does. */
function takes(say: string, hold?: Seat): HeroJob {
  const seat = (b: Body, e: Body['e']) => hold ?? (e.data.$ride as Riding | undefined)?.hold
  return meets(say, { when: (b, m) => b.load ? 'his hands are full' : m.grown > 1.4 * b.grown ? 'he is too big for him' : heft(b, m) > LIFTS ? 'he is too heavy for him' : !m.e.alive ? 'he is dead' : m.on === 'air' || m.on === 'hold' ? 'the other one does not stand' : undefined,
    where: (b, m, to) => reachFor(b, m, seat(b, m.e), to), then: (b, m, does) => { bears(b, m, { ...m.e.data.$ride as Riding, hold: seat(b, m.e) }); does(); b.becomes('hoists') } })
}
/** Metres between their middles when their chests touch: what one is thick, and so much less the more one of them goes down to the other. */
function near(b: Body, m: Body) { return 0.115 * (b.full + m.full) + 0.25 * Math.max(0, Math.abs(b.grown - m.grown) - 1) /* before the knee of a giant, not between his legs */ }
/** Both halves of a move that is the same for both. */
function pairOf(lead: string, mate: string, say: string, more: Partial<HeroMove> & Pick<HeroMove, 'beats' | 'look'>, each: (b: Body, lead: boolean) => string | void): MoveSet { return { [lead]: half(say, more, each), [mate]: half(say, more, each) } }
/** Both halves of one in which each has something else to do. */
function halves(say: string, both: Record<string, Partial<HeroMove> & Pick<HeroMove, 'look'>>, beats: Record<string, number>, each: (b: Body, lead: boolean) => string | void): MoveSet { return Object.fromEntries(Object.entries(both).map(([name, more]) => [name, half(say, { ...more, beats }, each)])) }
