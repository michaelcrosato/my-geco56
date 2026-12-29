// What a hit, a drink or a fright leaves behind: burning, poison, frost, cold, a head that swims, sleep and fear; factors by name on speed and damage; and powers that last for a while or for so
// many uses. Any number of them at once, and one rule for characters, creatures, vehicles, models and plain shapes.
import type { Game } from '../game'
import { Entity, type Hurt } from '../core/entity'
import { check, fail, guard, pickNamed, warn } from '../core/errors'
import type { Effect } from '../fx/effects'
import type { RecipeOptions } from '../audio/dsp'
import type { Player } from '../input/input'

export type StatusName = 'burn' | 'poison' | 'slow' | 'freeze' | 'stun' | 'dizzy' | 'drunk' | 'sleep' | 'fear'
export interface AfflictOptions {
  /** How long it lasts. Default burn 3, poison 6, slow 2.5, freeze 1.6, stun 1.2, dizzy 5, drunk 12, sleep 8, fear 4. */
  seconds?: number
  /** Health it takes per second. Default burn 4, poison 2 (a second dose adds to the first, up to three). */
  damage?: number
  /** For slow: share of its speed that is left. Default 0.5. */
  pace?: number
  /** Who did it: their own team is spared, and whoever is afraid runs from there. */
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
  // Their way sways, and all of them with it (char/motion).
  dizzy: { seconds: 5, pace: 0.8, fx: 'dizzy' }, drunk: { seconds: 12, pace: 0.75 },
  // Lies there until the time is over, a blow or a friend wakes them; whoever is played wakes by any button.
  sleep: { seconds: 8, pace: 0, fx: 'sleep' }, fear: { seconds: 4 },
}
/** Which colour is seen when there are several. */
const TOP: StatusName[] = ['freeze', 'burn', 'poison', 'slow', 'stun']
export interface ModOptions {
  /** Times as fast on its feet, on its road or at the wheel: 0.5 is half as fast, 1.5 half as fast again, 0 holds it. */
  speed?: number
  /** Times as much damage as it takes: 1.5 is half as much again, 0 is none. */
  taken?: number
  /** Times as much damage as it does to others. */
  dealt?: number
  /** Seconds it lasts. Default: until e.mod(name, null). */
  seconds?: number
}
export interface PowerOptions extends ModOptions {
  /** Seconds it lasts. Default: until its uses are spent, or until who.power(name)?.end(). */
  seconds?: number
  /** How often it can be used: who.power('snow')?.use() takes one away, and after the last it is over. */
  uses?: number
  /** Icon on its dial. Default 'sparkle'. */
  icon?: string
  /** What it is called, said over the head when it begins. Default its name; false says nothing. */
  label?: string | false
  /** #rrggbb of its dial, and of a glow on the body. */
  color?: string
  /** false: only the dial has that colour, the body keeps its own. */
  glow?: boolean
  /** An effect that stays on the body meanwhile: 'burn', 'aura'. */
  fx?: string
  /** What is left is shown by a dial that runs down: in a row on the player's display, over the head where several people share one picture. Default true for players and computer players. */
  dial?: boolean
  /** Takes the place of any other power of the same slot: { slot: 'hand' } for things one can only hold one of. */
  slot?: string
  /** Runs when it begins. The same power again while it lasts starts its time and uses over, and runs nothing. */
  start?: (who: any, power: Power) => void
  /** Runs when it is over, however that came about: its time, its uses, a death. */
  end?: (who: any, power: Power) => void
}
/** Something somebody can do or has for a while: a chilli that makes fast, three snowballs. who.power('chilli') gives it. */
export class Power {
  /** Seconds left; Infinity without an end. */ left: number; /** Uses left, if they are counted. */ uses?: number; /** Is it still on? */ on = true
  /** @internal */ fx?: Effect; tick = 0
  constructor(readonly who: Entity, readonly name: string, readonly o: PowerOptions) { this.left = o.seconds ?? Infinity; this.uses = o.uses }
  /** Uses it once, and ends it after the last. True if it was still there: if (me.power('snow')?.use()) freeze(foe). */
  use(times = 1): boolean { if (!this.on) return false; if (this.uses === undefined) return true; this.uses = Math.max(0, this.uses - times); if (!this.uses) this.end(); return true }
  /** Ends it now. */
  end() { if (this.on) over(this, true) }
}
interface Ill { until: number; next: number; damage: number; doses: number; pace: number; from?: any; fx?: Effect }

declare module '../core/entity' {
  interface Entity {
    /** Leaves something behind on it, with look, sound and damage. False when it is immune; 'burn' and 'poison' need somebody with health (hp). Fire and ice undo each other; bosses shake off freeze and stun soon. */
    afflict(what: StatusName, o?: AfflictOptions): boolean
    /** Does it suffer from this, or from anything? */ afflicted(what?: StatusName): boolean
    /** Takes one of them away, or all. */ cure(what?: StatusName): void
    /** What cannot be done to it: ['freeze', 'stun']. */ immune?: StatusName[]
    /** Factors by name: e.mod('hex', { speed: 0.6, taken: 1.5, seconds: 4 }). Several multiply; null ends it. */
    mod(name: string, o: ModOptions | null): void
    /** Has it for a while, with a dial: who.power('chilli', { seconds: 8, speed: 1.5 }). */
    power(name: string, o: PowerOptions): Power
    /** By name: the one it has now. */
    power(name: string): Power | undefined
    readonly powers: readonly Power[]
    /** @internal He is up already, so his sleep is over. */ _woke?(): void; /** @internal */ _ill?: Map<StatusName, Ill>; _mods?: Map<string, ModOptions & { until: number }>; _powers?: Power[]
  }
}
/** Its colour while nothing flashes: what it suffers from, or what the game gave it. */
export function dye(e: Entity) {
  if (e._ill) for (const k of TOP) if (e._ill.has(k) && KINDS[k].hue) { const [c, a] = KINDS[k].hue!; e._dye(c, a); return }
  const p = e._powers?.findLast((x) => x.o.color && x.o.glow !== false); if (p) { e._dye(p.o.color!, 0.18); return }
  if (e._hue) e._dye(e._hue[0], e._hue[1]); else e._dye(null, 0)
}
/** What cold, frost and all factors make of its speed. */
const pace = (e: Entity) => { let k = 1; if (e._ill) for (const s of e._ill.values()) k = Math.min(k, s.pace); if (e._mods) for (const m of e._mods.values()) k *= m.speed ?? 1; e._slow = k; e._ice = !!e._ill?.has('freeze') }
/** All its factors of one kind together. */
const factor = (e: Entity | undefined, of: 'taken' | 'dealt') => { let k = 1; if (e?._mods) for (const m of e._mods.values()) k *= m[of] ?? 1; return k }
/** Takes a power away. told: its own end is run. */
function over(p: Power, told: boolean) {
  const { who: e, o } = p, l = e._powers; p.on = false; p.left = 0; p.fx?.stop(); if (l) { l.splice(l.indexOf(p), 1); if (!l.length) { e._powers = undefined; bearers.delete(e) } } e._mods?.delete(`$${p.name}`); pace(e); if (e.alive) dye(e)
  if (told && o.end) guard(`${e.label}.power('${p.name}') end`, () => o.end!(e, p)); e.g.emit('powerend', e, p)
}
/** Sounds of a power that comes to its end: two short falling notes for a warning, and a longer one. */
const WANES: RecipeOptions = { volume: 0.2, layers: [{ wave: 'tri', freq: 740, to: 620, seconds: 0.07, fade: 3 }] }, GONE: RecipeOptions = { volume: 0.3, layers: [{ wave: 'tri', freq: 520, to: 210, curve: 1, seconds: 0.26, fade: 3, unison: [2, 0.12] }] }
/** Seconds before the end from which on it is heard and its dial blinks. */
export const WANE = 2
export function installStatus(g: Game) {
  const live: Entity[] = [], P = Entity.prototype, own = (e: Entity) => { if (!live.includes(e)) live.push(e) }
  // Before anything a game says about damage, and for everybody.
  g.on('incoming', (e: Entity, i: Hurt) => { const k = factor(e, 'taken') * factor(i.from instanceof Entity ? i.from : undefined, 'dealt'); if (k !== 1) i.amount *= k })
  g.on('hurt', (e: Entity, i: Hurt) => { if (!i.soft && e._ill?.has('sleep')) end(e, 'sleep') })
  P.mod = function (name, o) {
    if (typeof name !== 'string' || !name) fail(`${this.label}.mod() needs a name first.`, "Example: e.mod('hex', { speed: 0.6, taken: 1.5, seconds: 4 }); e.mod('hex', null) ends it.")
    if (o) { check(o, 'ModOptions', `${this.label}.mod('${name}')`); for (const k of ['speed', 'taken', 'dealt'] as const) if (o[k] !== undefined && !(o[k]! >= 0 && o[k]! < 1e4)) fail(`${this.label}.mod('${name}'): ${k} is ${o[k]}.`, 'It is a factor: 1 changes nothing, 0.5 is half, 2 is double.'); if (!this.alive) return; (this._mods ??= new Map()).set(name, { ...o, until: g.time + (o.seconds ?? Infinity) }); own(this) } else this._mods?.delete(name)
    pace(this)
  }
  P.power = function (this: Entity, name: string, o?: PowerOptions): any {
    const had = this._powers?.find((p) => p.name === name); if (o === undefined) return had
    if (typeof name !== 'string' || !name) fail(`${this.label}.power() needs a name first.`, "Example: who.power('chilli', { seconds: 8, speed: 1.5 }).")
    check(o, 'PowerOptions', `${this.label}.power('${name}')`); if (o.seconds !== undefined && !(o.seconds > 0)) fail(`${this.label}.power('${name}'): seconds is ${o.seconds}.`, 'Give a time above 0, leave it out for a power that is only counted, or end one with who.power(name)?.end().'); if (o.uses !== undefined && !(o.uses >= 1)) fail(`${this.label}.power('${name}'): uses is ${o.uses}.`, 'It is how often it can be used: 1 or more.')
    const { speed, taken, dealt } = o, mod = () => { if ([speed, taken, dealt].some((k) => k !== undefined) /* 0 counts: nothing hurts them */) this.mod(`$${name}`, { speed, taken, dealt }) }; if (had) { had.left = o.seconds ?? Infinity; had.uses = o.uses; mod(); return had }
    if (o.slot) for (const x of [...this._powers ?? []]) if (x.o.slot === o.slot) x.end(); const p = new Power(this, name, o); if (!this.alive) { p.on = false; return p } (this._powers ??= []).push(p); bearers.add(this); own(this); mod()
    const tall = (this as any).height ?? 1.4; if (o.color && o.glow !== false) dye(this); if (o.fx) p.fx = g.fx?.(o.fx, this, { on: this, scale: Math.max(0.6, tall / 1.8), color: o.color, sfx: false }); g.sfx?.('powerup', { at: this, volume: 0.5 }); g.fx?.('pickup', this, { color: o.color, sfx: false, scale: Math.max(0.7, tall / 1.6) })
    const said = o.label ?? name.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase()), q = playerOf(this); if (said && (o.dial ?? !!q)) (q?.local && !q.bot ? q.hud : g.hud)?.popup(this, said, { color: o.color, size: 1.1 })
    if (o.start) guard(`${this.label}.power('${name}') start`, () => o.start!(this, p)); g.emit('power', this, p); return p
  }
  Object.defineProperty(P, 'powers', { configurable: true, get(this: Entity) { return this._powers ?? NONE } })
  const end = (e: Entity, k: StatusName, up = false) => { const s = e._ill?.get(k); if (!s) return; s.fx?.stop(); e._ill!.delete(k); pace(e); if (e.alive) { if (k === 'sleep') { e.brain?.wake?.(); if (!up && (e as any).did?.('asleep')) void (e as any).do('comes_to') } else if (k === 'fear' && !e.brain && !playerOf(e)) e._legs?.stop(); dye(e); if (KINDS[k].end) g.sfx?.(KINDS[k].end!, { at: e, volume: 0.4 }); e.emit('cure', k) } }
  const known = (e: Entity, what: string, where: string) => pickNamed(KINDS, what, 'status', `${e.label}.${where}`)
  P.afflicted = function (what) { if (what) known(this, what, 'afflicted'); return !!this._ill && (what ? this._ill.has(what) : this._ill.size > 0) }
  P._woke = function () { end(this, 'sleep', true) }
  P.cure = function (what) { if (what) known(this, what, 'cure'); if (!this._ill) return; if (what) end(this, what); else for (const k of [...this._ill.keys()]) end(this, k) }
  P.afflict = function (what, o = {}) {
    const K = known(this, what, 'afflict'), now = g.time; for (const k of this.immune ?? []) known(this, k, 'immune'); check(o, 'AfflictOptions', `${this.label}.afflict`)
    if (!this.alive || this.safe > 0 || this.immune?.includes(what) || (o.from?.team && o.from.team === this.team)) return false
    // Sleep, wine and fear cost no health, so nobody needs any for them; fire and poison have to take it from something.
    if (this.maxHp <= 0 && (K.damage || !this.actor)) { if (this.actor) warn(`${this.label}.afflict('${what}') does nothing: ${what} takes health, and it has none.`, "Give it some: hp: 100. 'sleep', 'dizzy', 'drunk', 'fear', 'slow', 'freeze' and 'stun' work without."); return false }
    const held = what === 'freeze' || what === 'stun' || what === 'sleep', boss = held && (this.brain?.kind === 'boss' || this.is('boss')); if (boss && (this.data.$held ?? 0) > now) return false
    const seconds = (o.seconds ?? K.seconds) * (boss ? 1 / 3 : 1); if (!(seconds > 0)) fail(`${this.label}.afflict('${what}'): seconds is ${o.seconds}.`, "Give a time above 0, or end it with e.cure('" + what + "')."); if (boss) this.data.$held = now + seconds + 4
    if (what === 'burn') { end(this, 'freeze'); end(this, 'slow') } if (what === 'freeze') end(this, 'burn')
    const ill = this._ill ??= new Map<StatusName, Ill>(), was = ill.get(what), damage = o.damage ?? K.damage ?? 0
    const s: Ill = was ?? { until: 0, next: now + (K.every ?? 1), damage: 0, doses: 0, pace: 1 }; s.until = Math.max(s.until, now + seconds); s.from = o.from ?? s.from; s.pace = what === 'slow' ? Math.min(s.pace, o.pace ?? K.pace!) : K.pace ?? 1
    if (what === 'poison') { s.doses = Math.min(3, s.doses + 1); s.damage = Math.max(s.damage, damage) } else { s.doses = 1; s.damage = Math.max(s.damage, damage) }
    ill.set(what, s); own(this); pace(this)
    if (!was) { if (K.fx) s.fx = g.fx?.(K.fx, this, { on: this, scale: Math.max(0.6, ((this as any).height ?? 1.4) / 1.8) }); if (K.start) g.fx?.(K.start, this, { scale: Math.max(0.6, ((this as any).height ?? 1.4) / 1.8) }); if (K.sfx) g.sfx?.(K.sfx, { at: this, volume: 0.6 }); dye(this) }
    // Whatever it was about to do comes to nothing.
    const x = this as any; if (what === 'sleep') { if (this.brain?.sleep) this.brain.sleep(seconds); else if (x.motion?.name === 'lying' /* in his bed he sleeps where he is */) this.emit('stun', seconds); else if (x.do && x.can('asleep')) void x.do('asleep'); else this.emit('stun', seconds) } else if (held) { if (what === 'stun' && typeof x.stun === 'function') x.stun(seconds); else this.emit('stun', seconds) }
    // Whoever has a mind of his own runs by that (ai/brain.ts).
    if (what === 'fear' && !this.brain && !playerOf(this)) x.flee?.(s.from ?? this.pos.clone(), { far: 14 })
    this.emit('afflict', { name: what, seconds, from: o.from }); return true
  }
  /** Whatever it had goes with it. */
  const clear = (e: Entity) => { if (e._ill) { for (const s of e._ill.values()) s.fx?.stop(); e._ill.clear() } for (const p of [...e._powers ?? []]) p.end() /* unless the end of one before it has ended it */; e._mods = undefined; pace(e) }
  return {
    tick(dt: number) {
      const now = g.time
      for (let i = live.length - 1; i >= 0; i--) {
        const e = live[i], ill = e._ill; if (!e.alive || !ill?.size && !e._mods?.size && !e._powers) { clear(e); live.splice(i, 1); continue }
        if (ill) for (const [k, s] of ill) {
          if (s.damage && now >= s.next) { const { every = 1 } = KINDS[k]; s.next += every; e.hurt(s.damage * s.doses * every, { from: s.from, kind: KINDS[k].kind, soft: true }); if (!e.alive) break }
          if (now >= s.until) end(e, k)
        }
        if (e._mods) for (const [k, m] of e._mods) if (now >= m.until) { e._mods.delete(k); pace(e) }
        for (const p of [...e._powers ?? []]) {
          p.left -= dt; if (p.left <= 0) { g.sfx?.(GONE, { at: e, volume: 0.6 }); p.end(); continue }
          if (p.left < WANE && (p.tick -= dt) <= 0) { p.tick = 0.5; if (p.o.dial ?? !!playerOf(e)) g.sfx?.(WANES, { at: e, volume: 0.5, pitch: 1.2 - p.left * 0.1 }) }
        }
      }
    },
    reset() { live.length = 0; bearers.clear() },
  }
}
const NONE: readonly Power[] = []
/** Whoever has a power just now, for the dials (kit/ability/display). */
export const bearers = new Set<Entity>()
/** Who plays somebody: a character knows it by itself, a box that was made the player's body does not. */
export const playerOf = (e: Entity): Player | undefined => (e as any).player ?? e.g.players.find((p) => p.entity === e)
/** Gives somebody what a hit leaves behind. */
export const leave = (e: Entity, l: Leaves | undefined, from?: any) => { if (!l || !e.alive) return; typeof l === 'string' ? e.afflict(l, { from }) : e.afflict(l[0], { from, ...l[1] }) }
