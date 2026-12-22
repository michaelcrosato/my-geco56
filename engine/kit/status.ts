// What a hit leaves behind: burning, poison, frost, cold and dizziness. One rule for characters, creatures, models and plain shapes.
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed } from '../core/errors'
import type { Effect } from '../fx/effects'

export type StatusName = 'burn' | 'poison' | 'slow' | 'freeze' | 'stun'
export interface AfflictOptions {
  /** How long it lasts. Default burn 3, poison 6, slow 2.5, freeze 1.6, stun 1.2. */
  seconds?: number
  /** Health it takes per second. Default burn 4, poison 2 (a second dose adds to the first, up to three). */
  damage?: number
  /** For slow: share of its speed that is left. Default 0.5. */
  pace?: number
  /** Who did it: their own team is spared. */
  from?: any
}
/** What strikes, shots and attacks may leave behind: a name, or a name with options. */
export type Leaves = StatusName | [StatusName, AfflictOptions]
interface Kind { seconds: number; damage?: number; every?: number; kind?: string; pace?: number; hue?: [string, number]; fx?: string; start?: string; sfx?: string; end?: string }
const KINDS: Record<StatusName, Kind> = {
  burn: { seconds: 3, damage: 4, every: 0.5, kind: 'fire', hue: ['#ff6a1e', 0.32], fx: 'burn', sfx: 'flame' },
  poison: { seconds: 6, damage: 2, every: 1, kind: 'poison', hue: ['#74d13a', 0.36], fx: 'poison', sfx: 'curse' },
  slow: { seconds: 2.5, pace: 0.5, hue: ['#5a9cff', 0.34], start: 'debuff' },
  freeze: { seconds: 1.6, pace: 0, hue: ['#c4f0ff', 0.72], fx: 'freeze', start: 'frost', sfx: 'ice', end: 'break_glass' },
  stun: { seconds: 1.2, pace: 0 },
}
/** Which colour is seen when there are several. */
const TOP: StatusName[] = ['freeze', 'burn', 'poison', 'slow', 'stun']
interface Ill { until: number; next: number; damage: number; doses: number; pace: number; from?: any; fx?: Effect }

declare module '../core/entity' {
  interface Entity {
    /** Leaves something behind on it, with look, sound and damage: e.afflict('burn'), 'poison', 'slow', 'freeze', 'stun', { seconds, damage, from }. False when it is immune. Fire and ice undo each other; bosses shake off freeze and stun three times as fast. */
    afflict(what: StatusName, o?: AfflictOptions): boolean
    /** Does it suffer from this, or from anything? */ afflicted(what?: StatusName): boolean
    /** Takes one of them away, or all. */ cure(what?: StatusName): void
    /** What cannot be done to it: ['freeze', 'stun']. */ immune?: StatusName[]
    /** @internal */ _ill?: Map<StatusName, Ill>
  }
}
/** Its colour while nothing flashes: what it suffers from, or what the game gave it. */
export function dye(e: Entity) {
  if (e._ill) for (const k of TOP) if (e._ill.has(k) && KINDS[k].hue) { const [c, a] = KINDS[k].hue!; e._dye(c, a); return }
  if (e._hue) e._dye(e._hue[0], e._hue[1]); else e._dye(null, 0)
}
export function installStatus(g: Game) {
  const live: Entity[] = [], P = Entity.prototype
  const pace = (e: Entity) => { let k = 1; if (e._ill) for (const s of e._ill.values()) k = Math.min(k, s.pace); e._slow = k; e._ice = !!e._ill?.has('freeze') }
  const end = (e: Entity, k: StatusName) => { const s = e._ill?.get(k); if (!s) return; s.fx?.stop(); e._ill!.delete(k); pace(e); if (e.alive) { dye(e); if (KINDS[k].end) g.sfx?.(KINDS[k].end!, { at: e, volume: 0.4 }); e.emit('cure', k) } }
  const known = (e: Entity, what: string, where: string) => pickNamed(KINDS, what, 'status', `${e.label}.${where}`)
  P.afflicted = function (what) { if (what) known(this, what, 'afflicted'); return !!this._ill && (what ? this._ill.has(what) : this._ill.size > 0) }
  P.cure = function (what) { if (what) known(this, what, 'cure'); if (!this._ill) return; if (what) end(this, what); else for (const k of [...this._ill.keys()]) end(this, k) }
  P.afflict = function (what, o = {}) {
    const K = known(this, what, 'afflict'), now = g.time; for (const k of this.immune ?? []) known(this, k, 'immune'); check(o, 'AfflictOptions', `${this.label}.afflict`)
    if (!this.alive || this.maxHp <= 0 || this.safe > 0 || this.immune?.includes(what) || (o.from?.team && o.from.team === this.team)) return false
    const held = what === 'freeze' || what === 'stun', boss = held && this.brain?.kind === 'boss'; if (boss && (this.data.$held ?? 0) > now) return false
    const seconds = (o.seconds ?? K.seconds) * (boss ? 1 / 3 : 1); if (!(seconds > 0)) fail(`${this.label}.afflict('${what}'): seconds is ${o.seconds}.`, "Give a time above 0, or end it with e.cure('" + what + "')."); if (boss) this.data.$held = now + seconds + 4
    if (what === 'burn') { end(this, 'freeze'); end(this, 'slow') } if (what === 'freeze') end(this, 'burn')
    const ill = this._ill ??= new Map<StatusName, Ill>(), was = ill.get(what), damage = o.damage ?? K.damage ?? 0
    const s: Ill = was ?? { until: 0, next: now + (K.every ?? 0), damage: 0, doses: 0, pace: 1 }; s.until = Math.max(s.until, now + seconds); s.from = o.from ?? s.from; s.pace = what === 'slow' ? Math.min(s.pace, o.pace ?? K.pace!) : K.pace ?? 1
    if (what === 'poison') { s.doses = Math.min(3, s.doses + 1); s.damage = Math.max(s.damage, damage) } else { s.doses = 1; s.damage = Math.max(s.damage, damage) }
    ill.set(what, s); if (!live.includes(this)) live.push(this); pace(this)
    if (!was) { if (K.fx) s.fx = g.fx?.(K.fx, this, { on: this, scale: Math.max(0.6, ((this as any).height ?? 1.4) / 1.8) }); if (K.start) g.fx?.(K.start, this, { scale: Math.max(0.6, ((this as any).height ?? 1.4) / 1.8) }); if (K.sfx) g.sfx?.(K.sfx, { at: this, volume: 0.6 }); dye(this) }
    // Whatever it was about to do comes to nothing.
    if (held) { if (what === 'stun' && typeof (this as any).stun === 'function') (this as any).stun(seconds); else this.emit('stun', seconds) }
    this.emit('afflict', { name: what, seconds, from: o.from }); return true
  }
  return {
    tick() {
      const now = g.time
      for (let i = live.length - 1; i >= 0; i--) {
        const e = live[i], ill = e._ill!; if (!e.alive || !ill.size) { for (const s of ill.values()) s.fx?.stop(); ill.clear(); e._slow = 1; e._ice = false; live.splice(i, 1); continue }
        for (const [k, s] of ill) {
          if (s.damage && now >= s.next) { s.next += KINDS[k].every!; e.hurt(s.damage * s.doses * KINDS[k].every!, { from: s.from, kind: KINDS[k].kind, soft: true }); if (!e.alive) break }
          if (now >= s.until) end(e, k)
        }
      }
    },
    reset() { live.length = 0 },
  }
}
/** Gives somebody what a hit leaves behind. */
export const leave = (e: Entity, l: Leaves | undefined, from?: any) => { if (!l || !e.alive) return; typeof l === 'string' ? e.afflict(l, { from }) : e.afflict(l[0], { from, ...l[1] }) }
