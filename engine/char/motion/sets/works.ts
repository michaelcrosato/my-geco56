// Work with a tool or with the whole body, meals, and what is said with the hands. Row 36 of the plan. The thing answers when the blade is in
// it; as long as the button is held the work goes on. What he holds in his hand is the business of the game: holds: 'axe'.
import type { RecipeOptions } from '../../../audio/dsp'
import { surfaceFrom } from '../../../audio/names'
import type { Entity } from '../../../core/entity'
import { clamp } from '../../../core/math'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { boxOf, gripOn, type How } from '../knobs'
import type { HeroJob, MoveLook, MoveSet, V3 } from '../move'
import { Meet } from '../pairs'
import { asks, calms, comes, reachOf, runOf, Work } from '../work'

const LIGHT = { world: 0, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0, stick: 0 } as const
/** Seconds after which he works, however far it still is; and after which what he works on answers at the latest, by the numbers of before. */ const TRY = 0.7, SOON = 0.45
/** Heights of his before him at which the head of a tool comes down, and metres that it goes in over the rim. */ const BEFORE = 0.42, RIM = 0.09
/** From this many of his heights on something is high enough for a stroke from the side. */ const SIDEWAYS = 0.76
/**
 * A round of work. clip, and the seconds of it at which he begins to swing, the blade is in it, and the round is over: a clip that goes round may run on beyond its end.
 * as: the second of the blow in the clip, and its length. into: seconds from the press until then. Whatever is worked on, the ground if there is nothing, answers at that moment.
 * above: the stroke of the clip comes from the side, at something that stands as high as his chest; and how he works from above on what is lower.
 */
function labour(how: How, say: string, clip: string, [from, hit, end]: readonly [number, number, number], as: readonly [number, number], into: number, more: Partial<HeroJob> = {}, above?: Pick<MoveLook, 'clip' | 'cut' | 'as'>): HeroJob {
  const back = Math.min(1.1, (end - hit) * into / Math.max(0.1, hit - from)); return { of: 'go', like: 'stand', say, hands: 2, legs: 0, beats: { swing: into, back }, cut: { ...LIGHT, use: 'back' /* whoever hammers on the button works no slower */ },
    when: (b: Body) => { if (b.found instanceof Work) return; b.found = b.target ? new Work(b.target, { how, run: runOf(b, b.target) }) : undefined; return b.on === 'ground' ? undefined : 'he does not stand' },
    begin: (b: Body) => { b.now.own = 0; b.work = b.found instanceof Work ? b.found : undefined; const e = b.work?.e; if (above) b.now.take = e && !e.actor && e.place.y + boxOf(e).max.y - b.pos.y < SIDEWAYS * b.h ? 1 : 0; if (b.work) { comes(b); if (b.lead) b.work.legs = 1 } },
    step: (b: Body) => {
      const w = b.work; if (w && !w.e.alive && !w.over) return ''; if (w) { w.t += STEP; if (w.t < 0.07) { const { t } = b.now; calms(b); if (b.lead) w.legs = 1; else b.now.t = t } } if (!(b.now.x.m as HeroJob).legs && (b.now.own = b.pad.push > 0.3 && !b.lead ? b.now.own + STEP : 0) > (w && !w.over ? 0.4 : 0.1)) return '' /* he wants to go */; if (w && !w.o.own && !b.flows && w.t > SOON) w.does(); if (b.lead && w!.t < TRY) { b.now.t = Math.min(b.now.t, 0.04); return } if (w) w.legs = undefined
      if (w && b.flows && !w.hit && !b.lead) { w.led = !above || b.now.take > 0; w.hit = strikes(b, w.e, w.led) }
      if (b.at('back')) { const heard = b.e.g.audio?.log.at(-1); w?.does(); b.tell('work', w?.e, w?.hit); if (b.e.g.audio?.log.at(-1) === heard) sounds(b, how, w?.e) /* else the game has a sound of its own for it */; b.jolt('press', 0.5) }
      // On to the next one, as long as the button is held; or because it was pressed again meanwhile, and then it counts once more.
      if (b.beat === 'back' && b.t > b.now.x.ends[1] - 1.5 * STEP && (w?.next || (w?.on || b.steered && b.pad.down('use')) && (!w || asks(b, w.e)))) { b.now.t = 0; if (!b.flows || !w) b.now.x.m.begin?.(b); else if (w.next) { const n = b.work = new Work(w.e, w.next); n.t = w.t; n.hit = w.hit; n.led = w.led } }
    }, end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: { clip, cut: { swing: [from, hit], back: [hit, end] }, as, by: (c) => {
      // Gather speed slightly earlier, then follow through without a hitch at
      // the blow. Both beats still meet at the recorded moment of contact.
      const m = c.job ?? c.body, u = m.u, change = 0.17 * u * (1 - u)
      return m.beat === 'swing' ? u + change * u : u - change * (1 - u)
    }, part: 'all', palm: 'clip', join: 0.16, also: above && [above] }, ...more }
}
/** Where the head of his tool meets what he works on: on top of it, as far before him as that comes down, or a little nearer if that is higher; or from the side, at the rim that is nearest to him. */
function strikes(b: Body, e: Entity, down: boolean): V3 | undefined {
  if (e.actor) return undefined
  const { min, max } = boxOf(e), at = e.place, y = e.yaw, c = Math.cos(y), s = Math.sin(y), top = at.y + max.y, k = Math.min(RIM, (max.x - min.x) / 2), l = Math.min(RIM, (max.z - min.z) / 2); let best: V3 | undefined
  for (let far = down ? BEFORE * b.h : 0; far >= 0; far -= 0.08) {
    const x = b.pos.x + Math.sin(b.yaw) * far - at.x, z = b.pos.z + Math.cos(b.yaw) * far - at.z, U = clamp(x * c - z * s, min.x + k, max.x - k), V = clamp(x * s + z * c, min.z + l, max.z - l), X = at.x + U * c + V * s, Z = at.z + V * c - U * s
    if (!down) return { x: X, y: Math.min(top - 0.05, b.pos.y + 0.72 * b.h), z: Z }
    const h = b.around.cast(X, top + 0.3, Z, 0, -1, 0, max.y - min.y + 0.3), Y = h ? top + 0.3 - h.timeOfImpact : top; if (!best || Y > best.y + 0.05) best = { x: X, y: Y, z: Z }; if (Y > top - 0.06) break
  } return best
}
/** Where the hand with the saw is. */ const saws = new WeakMap<Body, Meet>()
/** What is heard when a tool meets what it works on: by what that is made of. A game that plays a sound of its own at that moment is not talked over. */
const HITS: Partial<Record<How, string>> = { chop: 'impact_wood', dig: 'impact_soft' }, OF: Record<string, string> = { wood: 'impact_wood', metal: 'impact_metal', stone: 'impact_stone' }
const RUSH = (from: number, to: number, seconds: number, q = 0.6): RecipeOptions => ({ volume: 0.3, layers: [{ wave: 'noise', seconds, attack: seconds * 0.3, filter: 'band', cutoff: from, cutoffTo: to, q, fade: 2, volume: 1 }, { wave: 'crackle', freq: 700, seconds: seconds * 0.8, attack: seconds * 0.25, filter: 'high', cutoff: 1800, volume: 0.5 }] })
const SWEEPS = RUSH(2600, 1200, 0.3), SAWS = RUSH(1300, 2300, 0.26, 1.4), POURS = RUSH(3200, 2200, 0.5)
function sounds(b: Body, how: How, e?: Entity) {
  if (!SOUND.has(how)) return; const of = e && (e.data.surface as string ?? surfaceFrom(`${e.name} ${[...e.tags].join(' ')}`)), what = how === 'sweep' ? SWEEPS : how === 'saw' ? SAWS : how === 'pour' ? POURS : HITS[how] ?? OF[of ?? ''] ?? (how === 'mine' ? 'impact_stone' : 'impact_metal')
  b.e.g.sfx?.(what, { at: e ?? b.e, volume: 0.6, vary: 0.12 })
}
const SOUND = new Set<How>(['chop', 'mine', 'hammer', 'dig', 'sweep', 'pour', 'saw'])
/** Something said with the hands or the head while the legs go on. */
const says = (say: string, seconds: number, look: HeroJob['look'], hands: 0 | 1 | 2 = 1): HeroJob => ({ of: 'go', like: 'stand', say, hands, legs: 1, beats: { say: seconds }, cut: LIGHT, begin: (b: Body) => { if (b.target) { b.found = new Work(b.target, { how: 'talk' }); turns(b) } b.now.side = 1 }, step: () => {}, look })
/** He turns to whom he means, if he stands. */
const turns = (b: Body, e = b.target!) => { const p = e.place; if (b.speed < 0.3) b.yaw = Math.atan2(p.x - b.pos.x, p.z - b.pos.z) }

export const works: MoveSet = {
  chop: labour('chop', text`[use] at a tree or a log. Hold it to go on.`, 'chop', [0.62, 1.14, 1.59], [1.14, 0.967], 0.35, {}, { clip: 'mine', cut: { swing: [0, 0.53], back: [0.53, 1.5] }, as: [0.53, 1.5] }),
  mine: labour('mine', text`[use] at a rock. Hold it to go on.`, 'mine', [0, 0.53, 1.5], [0.53, 1.5], 0.34),
  hammer: labour('hammer', text`[use] at an anvil or a nail. Hold it to go on.`, 'hammer', [0.72, 1.27, 1.72], [1.27, 1], 0.28),
  dig: labour('dig', text`[use] where he can dig. Hold it to go on.`, 'dig', [0.9, 1.77, 3.67], [1.77, 2.767], 0.42),
  sweep: { ...labour('sweep', text`[use] at dirt. Hold it to go on.`, 'idle', [0, 0.5, 1], [0.5, 1], 0.42), look: { stance: 'sweep', part: 'all', palm: 'bar', join: 0.2 } },
  // His left hand holds it fast beside the cut, the right one goes to and fro.
  saw: ((): HeroJob => {
    const L = labour('saw', text`[use] at a beam or a board, with a saw. Hold it to go on.`, 'idle', [0, 0.5, 1], [0.5, 1], 0.4); return { ...L, look: { stance: 'saws', part: 'all', palm: 'bar', face: 'effort', join: 0.22 }, step: (b: Body) => {
      const to = L.step!(b, STEP), w = b.work; if (to !== undefined || !w?.hit || b.lead) return to; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), { x, y, z } = w.hit, k = b.beat === 'swing' ? 0.5 - 0.5 * Math.cos(Math.PI * b.u) : 0.5 + 0.5 * Math.cos(Math.PI * b.u), far = (0.31 - 0.17 * k) * b.h; let hand = saws.get(b); if (!hand) saws.set(b, hand = new Meet(b.e))
      hand.out.set(0, 1, 0); hand.rod.set(s, 0, c); hand.goes(x - s * far, y + 0.045 * b.h, z - c * far); if (b.now.has.handR?.host !== hand) { b.hold('handR', { host: hand, kind: 'point', palm: 'fist', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, along: { x: 1, y: 0, z: 0 } }, 0.2); b.hold('handL', gripOn(w.e, 'point', 'flat', { x: x + c * 0.13 * b.h, y, z: z - s * 0.13 * b.h }, { x: 0, y: 1, z: 0 }), 0.2) } if (b.at('swing') && b.now.t > STEP) sounds(b, 'saw', w.e)
    } }
  })(),
  pour: labour('pour', text`[use] at flowers: he waters them.`, 'water', [0.25, 0.9, 1.9], [0.9, 2.267], 0.32),
  plant: labour('plant', text`[use] at a bed for seeds.`, 'plant', [0.45, 1.05, 2.45], [1.05, 2.767], 0.34),
  pluck: labour('pluck', text`[use] at what has grown.`, 'harvest', [0.25, 0.8, 2.1], [0.8, 2.5], 0.32),
  eat: labour('eat', text`Takes a bite of what he holds: hero.do('eat').`, 'eat', [0.1, 0.72, 1.3], [0.72, 1.333], 0.45, { legs: 1, hands: 1 }),
  drink: labour('drink', text`Takes a draught from what he holds: hero.do('drink').`, 'drink', [0.25, 0.9, 2.05], [0.9, 2.267], 0.45, { legs: 1, hands: 1 }),
  // ---- said with the hands ----
  wave: says(text`Waves to somebody: hero.do('wave', who).`, 1.3, { stance: 'hello', part: 'arm', side: 'hand', palm: 'flat' }),
  nod: says(text`Nods, which means yes: hero.do('nod').`, 0.7, { clip: 'nod', part: 'head' }, 0),
  shake: says(text`Shakes his head, which means no: hero.do('shake').`, 1, { clip: 'shake_head', cut: [0.1, 1.3], part: 'head' }, 0),
  point: says(text`Points at a thing or a place: hero.do('point', at).`, 1.1, { stance: 'point', part: 'arm', side: 'hand', palm: 'point' }),
  beckon: says(text`Waves somebody nearer: hero.do('beckon', who).`, 1.2, { stance: 'beckon', part: 'arm', side: 'hand', palm: 'flat' }),
  shrug: says(text`Shrugs, who knows: hero.do('shrug').`, 0.9, { stance: 'shrug', part: 'arms', palm: 'loose' }, 2),
  // Held out to somebody: it is his when the hand is there.
  give: { ...says(text`[use] at somebody who gets something, or hero.do('give', who).`, 1, { stance: 'give', part: 'arm', side: 'hand', palm: 'loose' }), beats: { out: 0.28, there: 0.3, back: 0.15 }, when: (b: Body) => b.target || b.found instanceof Work ? undefined : 'there is nobody to give it to',
    begin: (b: Body) => { const w = b.work = b.found instanceof Work ? b.found : new Work(b.target!, { how: 'give', run: runOf(b, b.target!) }); turns(b, w.e); b.now.side = 1; const p = w.e.place, d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z), near = 1.6 * reachOf(b, b.pos.y + b.shoulder); if (d > near && b.pad.push < 0.15) b.lead = { x: p.x - (p.x - b.pos.x) / d * near, z: p.z - (p.z - b.pos.z) / d * near, yaw: b.yaw, t: TRY } },
    step: (b: Body) => { const w = b.work!; w.t += STEP; if (b.lead && w.t < TRY) b.now.t = 0; if (b.at('there') || w.t > 0.6) w.does() }, end: (b: Body) => { b.work = undefined; b.lead = undefined } },
}
