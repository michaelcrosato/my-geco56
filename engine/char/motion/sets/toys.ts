// On a board, on skates, on a sledge (char/toys.ts): push off, roll, lean, brake, jump, and off again. And with a rod by the water. Package 14.
import { Vector3 } from 'three'
import type { Entity } from '../../../core/entity'
import { STEP } from '../../../core/time'
import { t as text } from '../../../ui/lines'
import { toys as all, type Toy } from '../../toys'
import type { Body } from '../body'
import type { HeroJob, MoveSet } from '../move'
import { underfoot } from '../small'
import { runOf, Work } from '../work'

export const toyOf = (b: Body, e = b.target) => all.get(b.e.g)?.find((t) => t.e === e)
export const riding: MoveSet = {
  ride: { of: 'go', like: 'stand', say: text`[use] beside a board, skates or a sledge.`, legs: 1, beats: { come: 1.4 }, cut: { world: 0, hit: 0, dash: 0, jump: 0, roll: 0, crouch: 0, use: 0, attack: 0, stick: 0 },
    when: (b: Body) => { const e = b.found instanceof Work ? b.found.e : b.target, t = toyOf(b, e); return !t?.n ? 'that is nothing to ride on' : t.rider ? 'somebody is on it' : b.on !== 'ground' ? 'he does not stand' : undefined },
    begin: (b: Body) => { const w = b.work = b.found instanceof Work ? b.found : new Work(b.target!, { how: 'touch', run: runOf(b, b.target!) }), p = w.e.pos; b.lead = { x: p.x, z: p.z, yaw: w.e.yaw, t: 1.3, sure: true } },
    step: (b: Body) => { const w = b.work!, t = toyOf(b, w.e); if (!t || t.rider || w.called) return ''; if (b.lead && Math.hypot(w.e.pos.x - b.pos.x, w.e.pos.z - b.pos.z) > 0.16 + 0.05 * b.speed) return; b.lead = undefined; t.takes(b); w.does(); return '' }, end: (b: Body) => { b.work = undefined; b.lead = undefined }, look: {} } as HeroJob,
  // Whenever he comes back to the ground with it under his feet he rolls on.
  rides: { of: 'go', like: 'run', say: text`On a board, on skates, on a sledge: push the stick to push off and to steer, pull it back to brake, [jump] to jump, [crouch] to go low. [use], or [crouch] when you stand, and you are off.`, starts: { world: 'ground' }, tall: 0.92, beats: { push: 0.55, roll: Infinity }, cut: { world: false, jump: 0, hit: 0, dash: false, roll: false, crouch: false, attack: 0 }, then: { left: 'fall' },
    when: (b: Body) => b.toy?.n ? undefined : 'he has nothing to ride on', begin: (b: Body) => { const { toy } = b; b.body.stretch = toy!.n!.every / 0.55; if (!toy!.slow) b.body.t = 9; b.stick = 0; b.dust = 0 },
    step: (b: Body) => {
      const t = b.toy; if (!t?.n) return ''; if (t.rolls(b)) { if ((b.dust -= STEP) < 0) { b.dust = 0.09; b.e.g.fx?.('step', b.pos, { amount: 0.7 }); b.e.g.sfx?.('skid', { at: b.e, volume: 0.12 }) } } b.e.g.prints._rolls(t.e, t.kind === 'sledge' ? t.kind : 'wheels', underfoot(b), t.n.wide)
      // One foot after the other on skates, the same one on a board.
      const { every } = t.n; if (b.body.t > every * 1.04 && t.slow) { b.body.t = 0; b.steps++; if (t.kind === 'skates') b.stick = 1 - b.stick; scrape(b, t) } b.body.side = t.kind === 'skates' && b.stick ? 0 : 1
      // Straight into a wall: it stays there, and he does not.
      if (b.m.wall && b.met > 1.05 * b.run) { t.leaves(); return 'bonk' }
      if (b.steered && b.speed < 1 && b.pad.waits('crouch')) { b.pad.eat('crouch'); return 'gets_off' }
      if (b.steered && b.pad.waits('use') && !(b.e.player?.data as { $use?: unknown } | undefined)?.$use) { b.pad.eat('use'); return 'gets_off' }
    },
    button: () => text`Get off` /* button: of a board, skates or a sledge, max 14 */, look: { stance: 'rides', side: 'foot', palm: 'loose', feet: 'free', join: 0.22, about: 0 } },
  gets_off: { of: 'go', like: 'stand', say: text`Steps off what he rides on: [use], or hero.do('gets_off').`, beats: { off: 0.3 }, open: 'off', cut: { world: false }, when: (b: Body) => b.toy?.n ? undefined : 'he rides on nothing', begin: (b: Body) => { b.toy?.leaves() }, step: (b: Body) => { b.glide(14) }, look: {} },
  // The line goes out with a swing over his head, the float lies there until something takes it, and then one press has to come in time.
  fish: { of: 'go', like: 'stand', say: text`[use] at a rod by the water, or hero.do('fish', pond): he casts. When the float goes under, [use] pulls it in.`, hands: 2, beats: { cast: 1.35, wait: Infinity }, cut: { stick: false, world: false, hit: 0, dash: false, jump: false, roll: false, crouch: false, use: false, attack: false }, then: { left: 'fall' },
    when: (b: Body) => { const w = b.found instanceof Work ? b.found : undefined; return b.on !== 'ground' ? 'he does not stand' : !pool(b, w?.e ?? b.target) ? 'there is no water before him' : undefined },
    begin: (b: Body) => { const w = b.found instanceof Work ? b.found : undefined, t = toyOf(b, w?.e ?? b.target); pool(b, w?.e ?? b.target); b.to.copy(_p); if (t && !t.n && !t.rider) { t.takes(b); w?.does() } b.mark = 0; b.stick = 0 },
    step: (b: Body) => {
      b.glide(24); const t = b.toy, { to } = b, x = to.x - b.pos.x, z = to.z - b.pos.z, d = Math.hypot(x, z) || 1; b.face(x, z, 9); const f = _p, u = (b.t - THROWS) / 0.62
      // Out of the tip, in a bow, and onto the water: that is when it is heard.
      if (u > 0 && u <= 1) f.set(b.pos.x + x / d * (1.4 + (d - 1.4) * u), b.pos.y + 1.6 * b.h * (1 - u) + (to.y - b.pos.y) * u + 1.5 * u * (1 - u), b.pos.z + z / d * (1.4 + (d - 1.4) * u)); else f.set(to.x, to.y + 0.012 * Math.sin(b.t * 2.3) - (bites(b) ? 0.09 + 0.05 * Math.sin(b.t * 21) : 0), to.z)
      if (t && !t.n && u > 0) { if (!t.out) { t.out = true; t.float.copy(f) } t.drift.copy(t.float); t.float.copy(f) } if (u >= 1 && !b.mark) { b.mark = b.t; b.stick = b.t + 2.5 + (b.e.g.clock.tick * 7 + b.e.id * 13) % 240 / 60; plops(b, to, 0.5); b.tell('work', t?.e, to) }
      if (b.beat !== 'wait') return; if (b.steered && b.pad.push > 0.3 && b.pad.fresh || b.steered && !bites(b) && b.pad.waits('use')) { b.pad.eat('use'); b.stick = -1; return 'reels' } if (b.t > b.stick && b.t - STEP <= b.stick) { plops(b, to, 1.4); t?.sounds?.(b.e, 0); b.tell('bite', to) }
      // Whom nobody plays has it on the hook at once. Who is too late waits for the next one.
      if (bites(b) && (b.steered ? b.pad.waits('use') : b.t > b.stick + 0.3)) { b.pad.eat('use'); caught.add(b); b.stick = -1; return 'reels' } if (b.t > b.stick + BITE) b.stick = b.t + 2 + (b.e.g.clock.tick * 5) % 180 / 60
    }, button: (b: Body) => b.beat !== 'wait' ? undefined : bites(b) ? text`Pull!` /* button: a fish is on the line, max 14 */ : text`Reel in` /* button: the line of a fishing rod, max 14 */, end: (b: Body) => { if (b.stick >= 0 /* else he pulls it in now */ && b.toy && !b.toy.n) b.toy.leaves() }, look: { clip: (c) => c.body.beat === 'cast' ? 'fish_cast' : 'fish_idle', by: (c) => c.body.beat === 'cast' ? c.body.u * 0.66 : (c.body.t / 3) % 1, palm: 'clip', feet: 'hold', join: 0.25 } },
  reels: { of: 'go', like: 'stand', say: text`Pulls the line in, with whatever hangs on it.`, hands: 2, beats: { reel: 0.9, lift: 0.75, rest: 0.3 }, open: 'rest', cut: { world: false, hit: 0 }, then: { left: 'fall' },
    step: (b: Body) => {
      b.glide(24); const t = b.toy, { to } = b, k = b.beat === 'reel' ? 0.75 * b.u : b.beat === 'lift' ? 0.75 + 0.25 * b.u : 1, x = b.pos.x - to.x, z = b.pos.z - to.z, d = Math.hypot(x, z) || 1, l = (d - 0.9) * k; if (b.at('lift')) { if (t && !t.n) t.hooked = caught.has(b); plops(b, _p.set(to.x + x / d * l, to.y, to.z + z / d * l), caught.has(b) ? 1 : 0.4); if (caught.has(b)) b.tell('fish', t?.e) }
      if (t && !t.n) { t.drift.copy(t.float); t.float.set(to.x + x / d * l, to.y + (b.beat === 'reel' ? 0.02 * Math.sin(b.t * 19) : b.beat === 'lift' ? (b.pos.y + 0.85 * b.h - to.y) * b.u * b.u * (3 - 2 * b.u) : b.pos.y + 0.85 * b.h - to.y), to.z + z / d * l) }
    }, end: (b: Body) => { caught.delete(b); if (b.toy && !b.toy.n) b.toy.leaves() }, look: { clip: (c) => c.body.beat === 'reel' ? 'fish_reel' : 'fish_catch', by: (c) => c.body.beat === 'reel' ? c.body.t / 1.467 % 1 : 0.12 + (c.body.beat === 'rest' ? 0.5 + 0.2 * c.body.u : 0.5 * c.body.u), face: 'joy', effort: 'hup', palm: 'clip', feet: 'hold', join: 0.2 } },
}
/** Seconds from the beginning of the swing until the line leaves the tip, and those in which a bite has to be answered. */ const THROWS = 0.62, BITE = 1.1, _p = new Vector3()
/** Whoever has something on his hook. */ const caught = new WeakSet<Body>()
const bites = (b: Body) => b.mark > 0 && b.t > b.stick && b.t < b.stick + BITE
const wet = (b: Body, x: number, z: number) => (b.e.g as { water?: { depth?(x: number, z: number): number } }).water?.depth?.(x, z) ?? 0
const plops = (b: Body, at: Vector3, much: number) => { if (wet(b, at.x, at.z) > 0) b.e.g.fx?.('splash', [at.x, at.y, at.z], { scale: 0.35 * much, sfx: false }); b.e.g.sfx?.('splash_small', { at: [at.x, at.y, at.z], volume: 0.5 * much, pitch: 1.3 }) }
/** Where his float will lie: on the thing that he was told, or on the water where he looks, four metres off or a little more or less. To _p. */
function pool(b: Body, e?: Entity): boolean {
  if (e && !toyOf(b, e)) { const p = e.place, d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z); _p.set(p.x, p.y, p.z); return d > 1.2 && d < 9 } const W = (b.e.g as { water?: { height?(x: number, z: number): number } }).water, s = Math.sin(b.yaw), c = Math.cos(b.yaw)
  for (const a of ROUND) for (const far of FAR) { const x = b.pos.x + (s * Math.cos(a) + c * Math.sin(a)) * far, z = b.pos.z + (c * Math.cos(a) - s * Math.sin(a)) * far; if (wet(b, x, z) > 0.25) { _p.set(x, W!.height!(x, z), z); return true } } return false
}
const FAR = [4.2, 5.4, 3.2, 6.6], ROUND = [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, Math.PI]
/** A sole pushes off, wheels take it up. */
const scrape = (b: Body, t: Toy) => b.e.g.sfx?.({ volume: 0.22, layers: [{ wave: 'noise', seconds: 0.22, attack: 0.04, filter: 'band', cutoff: t.kind === 'sledge' ? 900 : 1700, cutoffTo: 600, q: 0.6, fade: 3, volume: 1 }] }, { at: b.e, vary: 0.1 })
