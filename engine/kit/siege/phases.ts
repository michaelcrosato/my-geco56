// What a foe does as its health goes down: calls others, runs, hides in its shell, heals, holds towers, takes off or comes down.
import type { Siege } from '../siege'
import type { Foe } from './foes'
import { known, type HoldLook } from '../hold'
import type { Entity } from '../../core/entity'
import { Vector3 } from 'three'
import { fail, guard } from '../../core/errors'
import { visit } from '../../core/save'
import { voice } from '../fray'
import { drag } from '../strike'
import { t } from '../../ui/lines'

export interface FoePhaseOptions {
  /** Share of its health at which it begins: 0.5. */ at: number
  /** Shown when it begins. */ title?: string
  text?: string
  /** Who comes to its side: '4 grunt', or '4' of those this siege has most of. */ calls?: string
  /** Times as fast as before: 1.8, or 0.5. */ speed?: number
  /** Share of the damage it shrugs off from now on, 0 to 0.95: 0.9 hides in its shell. */ armour?: number
  /** Share of its full health that it gets back: 0.2. */ heals?: number
  /** Puts so many towers near it out of action, until the players press them free: 2, or [2, 'web']. Ways: ice web vines sleep fire. */ holds?: number | [number, HoldLook]
  /** Metres above the road from now on: 0 lands a flier, where cannons reach it. */ fly?: number
  /** Seconds speed and armour last. Default: until the next phase. */ seconds?: number
  /** Seconds it stands still when it begins. Default 1.1 for a boss, 0 for others. */ rest?: number
  /** Whatever else: (foe, siege) => …. */ run?: (foe: Entity, siege: Siege) => void
}
/** Metres within which it holds towers. */
const FAR = 6.5
/** Reads the list: mistakes are told when the siege is made, not when a boss is half beaten. */
export function readPhases(s: Siege, list: FoePhaseOptions[], where: string): FoePhaseOptions[] {
  for (const [i, p] of list.entries()) {
    if (!(p.at > 0 && p.at < 1)) fail(`${where}[${i}].at is ${p.at}.`, 'It is the share of health at which it begins: 0.5 when half is gone.'); if (p.calls !== undefined) s._called(p.calls, `${where}[${i}].calls`); if (Array.isArray(p.holds)) known(p.holds[1], `${where}[${i}].holds`)
  } return [...list].sort((a, b) => b.at - a.at)
}
/** Watches one foe. */
export function phases(s: Siege, e: Entity, f: Foe) { let n = 0; e.on('hurt', () => { while (n < f.phases.length && e.alive && e.hp <= e.maxHp * f.phases[n].at) begin(s, e, f, f.phases[n++]) }) }
function begin(s: Siege, e: Entity, f: Foe, p: FoePhaseOptions) {
  const g = s.g, rest = p.rest ?? (f.boss ? 1.1 : 0), road = Math.max(0, s.roads.indexOf(e._route?.r as never)); g.emit('phase', e, p)
  if (!g.demo) { if (p.title && f.boss) g.hud.banner(p.title, p.text ?? ''); else if (p.title) g.hud.popup(e, p.title, { color: f.color }) } if (f.boss) { voice(g, 'roar', e, { volume: 1, gap: 0 }); (e as any).play?.('roar'); g.camera.shake(0.25); g.fx('shockwave', e, { scale: 0.7, sfx: false }) } else g.fx('pulse', e, { color: f.color, scale: 0.5, sfx: false })
  e.mod('phase', null); e.data.$armour = undefined; const from = rest > 0 ? rest : 0; if (rest > 0) e.mod('phase rest', { speed: 0, seconds: rest })
  const last = p.seconds, now = () => { if (!e.alive) return; if (p.speed !== undefined) e.mod('phase', { speed: p.speed, ...(last ? { seconds: last } : {}) }); if (p.armour !== undefined) { e.data.$armour = p.armour; if (last) g.after(last, () => { if (e.data.$armour === p.armour) e.data.$armour = undefined }) } }
  if (from) g.after(from, now); else now(); if (p.heals) { e.heal(p.heals * e.maxHp); g.fx('heal', e, { scale: 0.9 }) }
  if (p.calls) { const c = s._called(p.calls, 'phase calls'), hp = s.waves[s.n - 1]?.hp ?? 1; for (let i = 0; i < c.count; i++) g.after(0.35 + i * 0.24, () => { if (!e.alive) return; const x = s.spawn(c.kind, road, Math.max(0.5, e.along + (i % 2 ? 1 : -1) * (0.9 + Math.floor(i / 2) * 0.8)), hp); g.fx('puff', x, { scale: 0.8, sfx: false }) }) }
  if (p.holds) { const [many, how] = Array.isArray(p.holds) ? p.holds : [p.holds, 'ice' as HoldLook]; hold(s, e, many, how, from * 0.5) }
  if (p.fly !== undefined) { const r = e._route; if (r) { if (p.fly > 0) { if (!r.o.height) { r.now = 0; r.down = g.time } r.o.height = p.fly } else { drag(e, 1e6); g.fx('feathers', e, { scale: 0.9, sfx: false }) } } }
  if (p.run) guard('g.siege phase run', () => p.run!(e, s))
}
/** Something flies from it to the best towers around, and holds them. */
function hold(s: Siege, e: Entity, many: number, how: HoldLook, wait: number) {
  const g = s.g, near = g.builders.flatMap((b) => b.built).filter((b) => b.gun && b.ready && !b.held && b.dist(e) <= FAR).sort((a, b) => b.gun!.total - a.gun!.total || a.id - b.id).slice(0, many); if (!near.length) return
  for (const [i, b] of near.entries()) g.after(wait + i * 0.18, () => {
    if (!e.alive || !b.alive) return; const from = new Vector3(e.pos.x, e.pos.y + ((e as any).height ?? 1.5) * 0.7, e.pos.z), to = new Vector3(b.pos.x, b.pos.y + b.tallNow * 0.7, b.pos.z)
    g.shoot({ from: e, pos: from, at: to, damage: 0, tag: 'nobody', speed: 14, r: 0.24, length: 1.4, life: from.distanceTo(to) / 14, color: { ice: '#bff0ff', web: '#ffffff', vines: '#9fe070', sleep: '#e0b8ff', fire: '#ff8a2a', none: '#ffffff' }[how], sfx: false, fx: false }); g.after(from.distanceTo(to) / 14, () => { if (b.alive) b.hold(how, { seconds: 14, taps: 3 }) })
  })
  if (!g.demo && !visit(g).$freed) g.after(wait + 1, () => { if (near.some((b) => b.held)) void g.hud.hint(g.ui.touch ? t`Tap a tower that is held until it is free` : t`Choose a tower that is held, until it is free`, { done: () => near.every((b) => !b.held) }).then(() => { visit(g).$freed = true }) })
}
