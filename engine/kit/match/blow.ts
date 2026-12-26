// A blow without weapons or health: a shove, a bump, a belly. One call pushes, squashes, stops time, kicks up dust and is heard over the music, and all of it grows with its power.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { check, fail } from '../../core/errors'
import { angleTo, clamp, yawOf } from '../../core/math'
import { radiusOf } from '../../ai/body'
import type { RecipeOptions } from '../../audio/dsp'

export interface BlowOptions {
  /** Who struck. They get the credit if it knocks somebody out, and it goes away from them. */
  from?: Entity
  /** 0 a tap to 1 everything there is. Sets push, sound, dust, the stop and the camera together. Default 0.5. */
  power?: number
  /** Metres per second it throws them. Default 4 to 12 by power. */
  push?: number
  /** Metres per second upwards. Default 1 to 5 by power. */
  lift?: number
  /** Which way, instead of away from whoever struck. */
  dir?: { x: number; z: number }
  /** Health it takes. Default none. */
  damage?: number
}
export interface ShoveOptions {
  /** 0 to 1, such as how long a button was held. Default 0.5. */
  power?: number
  /** Metres it reaches beyond their own bodies. Default 1.1. */
  range?: number
  /** How wide, in radians. Default 2. TAU for all round. */
  arc?: number
  /** Metres per second it steps forward. Default 3 to 9 by power, and none where the floor ends. */
  lunge?: number
  /** Metres per second it throws them, and upwards. Default by power. */
  push?: number; lift?: number
  /** Only things with this tag. Default: other players, and whatever has health and is not on the same team. */
  tag?: string
  damage?: number
}
const _d = new Vector3()
/** The crack on top of a blow: what is heard over music, where the thud is only felt. */
const CRACK: RecipeOptions = { volume: 0.62, layers: [{ wave: 'noise', seconds: 0.022, filter: 'high', cutoff: 2600, fade: 3, volume: 1.5 }, { wave: 'noise', seconds: 0.1, filter: 'band', cutoff: 3000, cutoffTo: 1100, q: 0.6, fade: 5, volume: 1.7 }, { body: 'skin', freq: 340, seconds: 0.09, hit: 0.0012, volume: 0.6 }] }
export function blow(g: Game, who: Entity, o: BlowOptions = {}): void {
  if (!(who instanceof Entity)) fail('g.blow() needs somebody to hit.', 'Example: g.blow(foe, { from: me, power: 0.8 }).')
  check(o, 'BlowOptions', 'g.blow'); if (!who.alive || who.safe > 0) return; const e = who as any, by = o.from, p = clamp(o.power ?? 0.5), big = p >= 0.68
  if (o.dir) _d.set(o.dir.x, 0, o.dir.z); else if (by) _d.set(who.pos.x - by.pos.x, 0, who.pos.z - by.pos.z); else _d.set(-who.vel.x, 0, -who.vel.z); if (_d.lengthSq() < 1e-6) _d.copy(by?.forward ?? who.forward).setY(0); _d.normalize(); const dir = _d.clone(), tall = e.height ?? 1.4
  if (o.damage) who.hurt(o.damage, { from: by, soft: true }); who.push(dir.clone().multiplyScalar((o.push ?? 4 + 8 * p) * ((by as any)?.player?.bot ? 1 - 0.5 * (e.data.$guest ?? 0) : 1)).setY(o.lift ?? 1 + 4 * p)); if ('rooted' in e) e.rooted = Math.max(e.rooted, 0.1 + 0.3 * p); g.emit('blow', who, by, p)
  // What it looks and sounds like. Nothing below here touches the rules.
  const at = who.pos.clone().setY(who.pos.y + tall * 0.5); if (by) at.addScaledVector(dir, -radiusOf(who)); const size = clamp(tall / 1.6, 0.6, 2)
  g.fx?.(big ? 'blow_big' : 'blow', at, { dir, scale: size * (0.75 + 0.5 * p), sfx: false, shake: false }); if (big && e.grounded !== false) g.fx?.('land', who.pos, { scale: tall * (0.7 + 0.6 * p), sfx: false })
  e._pose?.bump?.(-(3 + 7 * p)); e.life2?.bump?.(-(3 + 6 * p)); if (e.can?.(big ? 'hit_big' : 'hit')) void e.play(big ? 'hit_big' : 'hit'); who.flash('#fff4dc', 0.1 + 0.08 * p, 0.05 + 0.03 * p)
  g.sfx?.(CRACK, { at: who, volume: 0.35 + 1.25 * p, pitch: 1.35 - 0.55 * p }); g.sfx?.('hit', { at: who, volume: 0.8 + 0.7 * p, pitch: 1.3 - 0.5 * p }); if (p > 0.3) g.sfx?.('hit_heavy', { at: who, volume: 0.35 + 1.15 * p, pitch: 1.25 - 0.45 * p }); if (big) g.sfx?.('land', { at: who, volume: 1.7 * p, pitch: 0.55 }); (g as any).audio?.duck(0.1 + 0.3 * p, 0.25 + 0.45 * p)
  g.hitstop?.(0.025 + 0.085 * p * p + (big ? 0.02 : 0)); for (const r of g.render?.rigs ?? []) { r.shake(0.08 + 0.34 * p * p); if (big) r.punch(1.5 + 3 * p) } for (const x of [who, by] as any[]) if (x?.player?.local && !x.player.bot) x.player.input.rumble(0.3 + 0.7 * p, 0.08 + 0.2 * p)
}
export function shove(g: Game, me: Entity, o: ShoveOptions = {}): Entity[] {
  if (!(me instanceof Entity)) fail('g.shove() needs whoever shoves.', 'Example: g.shove(p.entity, { power: 0.8 }).'); check(o, 'ShoveOptions', 'g.shove'); if (!me.alive) return []
  const p = clamp(o.power ?? 0.5), e = me as any, half = (o.arc ?? 2) / 2, f = me.forward, dir = e.player?.input.dir; if (dir && dir.lengthSq() > 0.1) { me.yaw = yawOf(dir.x, dir.z); f.set(dir.x, 0, dir.z).normalize() } const far = g.physics.ground(me.pos.x + f.x * (1.2 + p), me.pos.z + f.z * (1.2 + p), me.pos.y + 1, me), go = o.lunge ?? (far && far.y > me.pos.y - 1.5 ? 3 + 6 * p : 0); if (go) me.push(f.clone().multiplyScalar(go))
  const move = ['push', 'punch', 'attack'].find((m) => e.can?.(m)); if (move) void e.play(move, { speed: 1.4 }); g.sfx?.('whoosh', { at: me, volume: 0.35 + 0.35 * p, pitch: 1.25 - 0.4 * p })
  const out: Entity[] = []; for (const x of g.entities as any[]) { if (x === me || !x.alive || x.parent || o.tag && !x.is(o.tag) || !o.tag && !(x.player || x.maxHp > 0 && x.is('enemy')) || me.team && x.team === me.team) continue; const dx = x.pos.x - me.pos.x, dz = x.pos.z - me.pos.z, d = Math.hypot(dx, dz), r = radiusOf(me) + radiusOf(x); if (d - r > (o.range ?? 1.1) + go * 0.06 || Math.abs(x.pos.y - me.pos.y) > (e.height ?? 1.4) * 1.1 || d > 0.3 && Math.abs(angleTo(yawOf(f.x, f.z), yawOf(dx, dz))) > half) continue; out.push(x) }
  for (const x of out) blow(g, x, { from: me, power: p, push: o.push, lift: o.lift, damage: o.damage }); return out
}
