// What a shot of a tower does where it lands: all of it numbers of its turret, so that a tower can be described, compared, played by the computer and lent something by its neighbours.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Turret, TurretOptions } from './defense'
import { Entity } from '../core/entity'
import { clamp, type Place } from '../core/math'
import { leave, type Leaves } from './status'

export type Spill = 'ice' | 'tar' | 'fire'
/** Metres a jump reaches, seconds a mark stays, and seconds until what grows is grown. */
const LEAP = 2.4, MARKED = 4, GROWN = 3
/** Whom a shot of this turret may hurt at all. */
const prey = (t: Turret, e: Entity) => e.alive && (!t.o.can || t.o.can(e))
/** Times the damage that this one takes from this turret: by its tags, by a mark of its own, by how long it was shot at. */
export function hits(t: Turret, e: Entity, now = e.g.time): number {
  let k = t.might; for (const tag in t.o.against) if (e.is(tag)) k *= t.o.against[tag]
  const G = t.o.grows; if (G) { const h = (t.heat ??= new WeakMap<Entity, { since: number; last: number }>()).get(e); if (!h || now - h.last > 1.2) t.heat.set(e, { since: now, last: now }); else { h.last = now; k *= 1 + (G - 1) * clamp((now - h.since) / GROWN) } }
  return k
}
/** Hurts one of them and leaves on him what the turret leaves. Gives the damage that was done. */
export function strike(from: Entity, e: Entity, at: Vector3 = e.pos, share = 1): number {
  const t = from._turret!, o = t.o, g = from.g; if (!prey(t, e)) return 0
  const had = e.hp, did = Math.min(had, e.hurt(Math.max(1, Math.round((o.shot?.damage ?? o.damage) * hits(t, e) * share * 100) / 100), { from, point: at.clone(), kind: o.kind ?? o.shot?.kind ?? 'shot' })); t.total += did; if (!e.alive) { if (had > 0) t.beaten++; return did }
  const boss = e.is('boss'); leave(e, o.leaves, from); if (t.lends) leave(e, t.lends, from); if (o.marks) { e.mod('marked', { taken: o.marks, seconds: MARKED }); e.data.$marked = g.time + MARKED }
  if (o.pushes && e._route && g.time > (e.data.$pushed ?? -9) + 1.5) { e.data.$pushed = g.time; const far = o.pushes * (boss ? 0.25 : 1); e.along = Math.max(0, e.along - far); g.emit('pushed', e, far) }
  if (o.grounds && !boss) drag(e, o.grounds); return did
}
/** What a landing looks like: each one who is hurt (k: how many leaps after the first, from: the one before him), and each small shell on its way. */
export interface Show { hit?(e: Entity, k: number, from?: Entity): void; burst?(from: Vector3, to: Vector3, seconds: number): void }
/** Everybody within so many metres of a place is hurt, a third as much at the rim. */
function blast(from: Entity, at: Vector3, r: number, share: number, show?: Show): Entity[] {
  const t = from._turret!, hit: Entity[] = []; for (const e of [...from.g.all(t.o.at ?? 'enemy') as Entity[]]) { if (!prey(t, e)) continue; const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z, Math.max(0, Math.abs(e.pos.y - at.y) - 1.5)); if (d > r) continue; hit.push(e); show?.hit?.(e, 0); strike(from, e, at, share * (1 - 0.67 * d / r)) } return hit
}
/** A shot has come down at a place, on somebody or on nobody: everything that its turret promises follows from here. Gives those who were hurt. */
export function land(from: Entity, at: Vector3, foe?: Entity, show?: Show): Entity[] {
  const t = from._turret; if (!t) return []; const o = t.o, g = from.g, tag = o.at ?? 'enemy', cold = !!foe && /lightning/.test(o.kind ?? '') && foe.afflicted('slow'), hit = o.splash ? blast(from, at, o.splash, 1, show) : []
  if (!o.splash && foe?.alive) { hit.push(foe); show?.hit?.(foe, 0); strike(from, foe, at) }
  if (foe) for (let i = 1, last: Entity = foe; i <= (o.jumps ?? 0) + (cold && o.jumps ? 1 : 0); i++) { const next = (g.near(last, LEAP, tag) as Entity[]).find((x) => prey(t, x) && !hit.includes(x)); if (!next) break; hit.push(next); show?.hit?.(next, i, last); strike(from, next, next.pos, 0.8 ** i); last = next }
  for (let i = 0; i < (o.bursts ?? 0); i++) { const a = g.range(0, Math.PI * 2), r = o.splash ?? 1, far = r * g.range(0.7, 1.25), to = new Vector3(at.x + Math.cos(a) * far, 0, at.z + Math.sin(a) * far), seconds = g.range(0.28, 0.5); to.y = g.groundAt(to.x, to.z); show?.burst?.(at, to, seconds); g.after(seconds, () => { if (from.alive) blast(from, to, r * 0.6, 0.34) }) }
  if (o.spills) spill(g, o.spills[0], at, { r: Math.max(0.8, (o.splash ?? 1.1) * 0.85), seconds: o.spills[1], from }); return hit
}
/** A blow all around a turret: everybody within its reach. */
export function sweep(from: Entity, show?: Show): Entity[] {
  const t = from._turret!, far = t.o.range * t.reach, hit = (from.g.all(t.o.at ?? 'enemy') as Entity[]).filter((e) => prey(t, e) && from.dist(e) <= far); for (const e of hit) { show?.hit?.(e, 0); strike(from, e) } if (t.o.spills) spill(from.g, t.o.spills[0], from.pos, { r: far, seconds: t.o.spills[1], from }); return hit
}
/** How much a turret would like to shoot at somebody. */
export const wants = (o: Turret['o'], from: Entity, x: Entity) => o.pick === 'near' ? -from.dist(x) : o.pick === 'strong' ? x.hp : o.pick === 'weak' ? -x.hp : x.along
/** The first few whom a turret would take, best first: for whoever shoots at several at once. */
export function several(t: Turret, from: Entity, all: readonly Entity[], many: number): Entity[] { const far = t.o.range * t.reach; return all.filter((x) => prey(t, x) && from.dist(x) <= far).sort((a, b) => wants(t.o, from, b) - wants(t.o, from, a) || a.id - b.id).slice(0, many) }

// ---- dragged down ----
/** A flier walks for a while, and is struck there by what cannot reach fliers. */
export function drag(e: Entity, seconds: number) { const f = e._route; if (!f?.o.height || !e.is('flying') && !f.down) return; f.down = Math.max(f.down ?? 0, e.g.time + seconds) }
/** @internal With every step: how high somebody on a road is just now. */
export function aloft(e: Entity, dt: number): number {
  const f = e._route!, H = f.o.height ?? 0; if (f.down === undefined) return H; const low = e.g.time < f.down; f.now = clamp((f.now ?? H) + (low ? -5 : 2) * dt, 0, H)
  if (f.now < 0.4 && e.is('flying')) { e.removeTag('flying'); e.g.emit('dragged', e) } else if (!low && f.now > H * 0.7 && !e.is('flying')) e.addTag('flying'); const at = f.now; if (!low && f.now >= H) f.down = f.now = undefined; return at
}

// ---- what lies on the road ----
interface Pool { kind: Spill; at: Vector3; r: number; until: number; from?: Entity; look: { remove?: () => void; stop?: () => void }[] }
const pools = new WeakMap<Game, Pool[]>()
/** Something is spilled on the ground and lies there for some seconds: ice makes slow, tar makes slow and burns well, fire burns. The same thing beside itself runs together. */
export function spill(g: Game, kind: Spill, place: Place | Vector3, o: { r?: number; seconds?: number; from?: Entity } = {}) {
  let all = pools.get(g); if (!all) { pools.set(g, all = []); const list = all; let wait = 0; g.update((dt) => { if ((wait -= dt) > 0) return; wait = 0.25; soak(g, list) }); g.onEnd(() => { pools.delete(g) }) }
  const at = place instanceof Vector3 ? place.clone() : new Vector3(...(place as [number, number, number])), r = o.r ?? 1, seconds = o.seconds ?? 4; at.y = g.groundAt(at.x, at.z)
  const near = all.find((p) => p.kind === kind && Math.hypot(p.at.x - at.x, p.at.z - at.z) < Math.max(p.r, r) * 0.55); if (near) { near.until = Math.max(near.until, g.time + seconds); return }
  const look: Pool['look'] = []; if (kind === 'fire') look.push(g.fx('fire', at, { scale: r * 0.6, seconds, sfx: false }), g.decal('scorch', at, { size: r * 1.9, seconds: seconds + 3 })); else look.push(g.decal('pool', at, { size: r * 2.3, seconds: seconds + 0.5, color: kind === 'ice' ? '#cdf1ff' : '#1a1412' }))
  all.push({ kind, at, r, until: g.time + seconds, from: o.from, look })
}
function soak(g: Game, all: Pool[]) {
  for (let i = all.length - 1; i >= 0; i--) {
    const p = all[i]; if (g.time >= p.until) { all.splice(i, 1); continue }
    for (const e of g.near(p.at, p.r + 0.2, p.from?._turret?.o.at ?? 'enemy') as Entity[]) {
      if (e.is('flying') || !e.alive) continue; if (p.kind === 'fire') { e.afflict('burn', { seconds: 1.2, damage: 9, from: p.from }); continue }
      if (p.kind === 'tar') { e.data.$tar = g.time + 1.2; if (e.afflicted('burn')) { all.splice(i, 1); spill(g, 'fire', p.at, { r: p.r, seconds: Math.min(4, p.until - g.time + 1), from: p.from }); break } } e.afflict('slow', { seconds: 0.6, pace: p.kind === 'ice' ? 0.5 : 0.6, from: p.from })
    }
  }
}
/** @internal Does tar stick to it? It then burns well. */ export const tarred = (e: Entity) => (e.data.$tar ?? -1) > e.g.time
export type { Leaves, TurretOptions }
