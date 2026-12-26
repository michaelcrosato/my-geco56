// A shell round somebody that keeps blows off until the right kind of blow breaks it: fire against ice, a heavy one against stone, a parry, a hook. Whoever strikes it with something else is told what it takes.
// The rules are the same for whoever plays and for foes; how a shell looks stands in ward/shell.ts.
import { Color, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity, type Hurt } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import { toColor, type Tint } from '../core/math'
import { say, texts } from '../ui/lines'
import { playerOf } from './status'
import { BREAKS, RINGS, WAKES } from './ward/sounds'
import { Shells } from './ward/shell'

export interface WardOptions {
  /** Share of all harm that it keeps off, and of the push. Default 0.8; 1 lets nothing through. */
  blocks?: number
  /** What breaks it: the kind of a blow, or several. 'fire' (also what burns or explodes), 'ice', 'poison', 'heavy', 'blast', 'shot', 'stomp', 'pound', 'thrown', 'hook', 'parry', or a kind of your own. Left out: any blow, once it has taken enough. */
  breaks?: string | string[]
  /** Harm of that kind it takes until it breaks. Default: the first such blow breaks it; 40 where any blow does. */
  holds?: number
  /** Seconds after which it is there again. Default: never. */
  back?: number
  /** Seconds for which whoever wore it stands dazed. Default 1.6. */
  daze?: number
  /** Default goes by what breaks it: pale blue against fire, ember against ice, sand against heavy blows. */
  color?: Tint
  /** What players read when a blow does nothing, false for nothing. Default says what breaks it, for a kind of your own that something else is needed. */
  say?: string | false
  /** Runs when it breaks. The event 'ward' comes as well, also when it is there again. */
  broken?: (who: any, by?: any) => void
}
declare module '../core/entity' {
  interface Entity {
    /** Puts a shell round it that keeps blows off until the right kind breaks it: e.ward({ blocks: 0.8, breaks: 'fire' }). null takes it away. */
    ward(o: WardOptions | null): Ward
    /** The shell it wears, broken or not. */
    ward(): Ward | undefined
    /** @internal */ _ward?: Ward
  }
}
/** What counts as fire, and so on. */
const SAME: Record<string, string[]> = { fire: ['burn', 'explosion', 'blast', 'lava', 'flame'], ice: ['freeze', 'frost', 'slow'], blast: ['explosion'], heavy: ['pound', 'stomp', 'slam', 'charge', 'explosion'], shot: ['bullet', 'arrow'], thrown: ['throw'], strike: ['heavy'] }
const HUES: Record<string, string> = { fire: '#8fdcff', ice: '#ff8b45', poison: '#ffe27a', heavy: '#e2c08c', blast: '#e2c08c', stomp: '#e2c08c', pound: '#e2c08c', thrown: '#e2c08c', shot: '#c9a2ff', hook: '#a4ec7c', parry: '#ffdf7a' }, PLAIN = '#7fb4ff'
/** @internal Icons over somebody whose shell only this breaks. */ export const SIGNS: Record<string, string> = { fire: 'flame', ice: 'snowflake', poison: 'potion', heavy: 'hammer', blast: 'bomb', stomp: 'boot_stomp', pound: 'boot_stomp', thrown: 'thrown_charcoal', shot: 'crosshair', hook: 'grapple', parry: 'broken_shield' }
/** Said over a shell on which a blow has done nothing. */
const SAYS = texts({
  fire: 'Only fire breaks it' /* a foe's magic shell keeps blows off: what is needed */, ice: 'Only ice breaks it' /* the same */, poison: 'Only poison breaks it' /* the same */, heavy: 'Only a heavy blow breaks it' /* the same */, blast: 'Only a blast breaks it' /* the same: an explosion */, stomp: 'Jump on it to break it' /* the same */, pound: 'Crash down on it to break it' /* the same: from above, out of a jump */,
  thrown: 'Throw something at it to break it' /* the same */, shot: 'Only a shot breaks it' /* the same */, hook: 'Tear it off with the hook' /* the same: a grappling hook on a rope */, parry: 'Parry a blow to break it' /* the same */, other: 'This does nothing to it' /* the same, where nobody knows what is needed */, holds: 'It holds, but it cracks' /* a shell that any blow breaks after a while */,
})
const live = new WeakMap<Game, Ward[]>(), shells = new WeakMap<Game, Shells>(), _v = new Vector3()

/** A shell that somebody wears, as e.ward() gives it. */
export class Ward {
  /** Is it there, and whole? */ on = true
  /** Harm of the right kind it can still take. */ left: number
  /** Share of harm it keeps off. */ blocks: number
  readonly breaks: string[]
  /** @internal */ readonly color: Color; /** @internal seconds until it is back; when it came and when it broke, for the picture; the way the last blow came, and when; when it was said what it takes */ due = 0; came: number; gone = -9; readonly hit = new Vector3(0, 0, 1); hitAt = -9; told = -9; /** @internal it has been taken off for good */ over = false
  constructor(readonly e: Entity, /** @internal */ readonly o: WardOptions) {
    this.breaks = o.breaks === undefined ? [] : typeof o.breaks === 'string' ? [o.breaks] : [...o.breaks]; this.blocks = o.blocks ?? 0.8; this.left = this.most; this.came = e.g.time; this.color = toColor(o.color ?? HUES[this.breaks[0]] ?? PLAIN, new Color())
  }
  /** Harm of the right kind it can take when it is whole. */ get most() { return this.o.holds ?? (this.breaks.length ? 1 : 40) }
  /** Does this kind of blow break it? */
  takes(kind?: string): boolean { return !this.breaks.length || !!kind && this.breaks.some((b) => b === kind || SAME[b]?.includes(kind)) }
  /** @internal Does this sound like something that breaks it? For computer players, who have to guess like everybody else. */
  named(what: string): boolean { return this.breaks.some((b) => [b, ...SAME[b] ?? []].some((k) => what.toLowerCase().includes(k))) }
  /** Breaks it now, as the right blow would. */
  break(by?: Entity) {
    if (!this.on) return; const { e, o } = this, { g } = e, who = e as any, daze = o.daze ?? 1.6; this.on = false; this.left = 0; this.gone = g.time; this.due = o.back ?? 0; const at = who.center ?? e.pos, tall = who.height ?? 1.4
    g.sfx?.(BREAKS, { at: e }); g.fx?.('_ward', at, { scale: Math.max(0.6, tall / 1.8), color: `#${this.color.getHexString()}`, sfx: false }); g.shake?.(0.35, e.pos); (g as any).hitstop?.(0.08)
    if (daze > 0 && e.alive) { e.brain?.cancel?.(); e.brain?.daze?.(daze); if (typeof who.stun === 'function' && !playerOf(e)) who.stun(daze) } if (o.broken) guard(`${e.label}.ward() broken`, () => o.broken!(e, by)); e.emit('ward', this)
  }
  /** Makes it whole again. */
  mend() { if (this.over || !this.e.alive) return; const was = this.on; this.on = true; this.left = this.most; this.due = 0; if (was) return; this.came = this.e.g.time; this.e.g.sfx?.(WAKES, { at: this.e }); this.e.emit('ward', this) }
  /** Takes it away for good, without a word. */
  end() { this.on = false; this.over = true; const l = live.get(this.e.g), i = l?.indexOf(this) ?? -1; if (i >= 0) l!.splice(i, 1); if (this.e._ward === this) this.e._ward = undefined }
  /** @internal A blow comes: what is left of it. */
  meet(i: Hurt) {
    const { e } = this, { g } = e, right = this.takes(i.kind) || !!this.breaks.length && (this.takes(i.move) || this.takes(i.leaves)); if (i.point) this.hit.subVectors(i.point, _v.copy(e.pos).setY(e.pos.y + ((e as any).height ?? 1.4) * 0.5)); else if (i.dir) this.hit.copy(i.dir).negate(); if (this.hit.lengthSq() > 1e-6) this.hit.normalize(); if (!i.soft || right) this.hitAt = g.time
    if (right) { this.left -= Math.max(1, i.amount); if (this.left <= 0) { this.break(i.from); return } } const full = i.amount; i.amount *= 1 - this.blocks; if (i.push) i.push *= 1 - this.blocks; if (i.soft) return
    g.sfx?.(RINGS, { at: e, volume: 0.8 }); g.fx?.('hit_spark', i.point ?? _v.copy(e.pos).setY(e.pos.y + 1), { color: `#${this.color.getHexString()}`, scale: 0.9, sfx: false }); const p = i.from instanceof Entity ? playerOf(i.from) : undefined, { say: own } = this.o
    // It says so a moment later: a blow may bring along what breaks it, as a torch does.
    if (p && full > 0 && own !== false && g.time - this.told > 2.5) { this.told = g.time; const k = this.breaks[0]; g.after(0.1, () => { if (this.on && e.alive) (p.local && !p.bot ? p.hud : g.hud)?.popup(e, own ?? say(!k ? SAYS.holds : k in SAYS ? SAYS[k as 'fire'] : SAYS.other), { icon: k && SIGNS[k], color: `#${this.color.getHexString()}` }) }) }
  }
}

export const wardPlugin: Plugin = {
  name: 'ward', order: 3,
  install(g) {
    live.set(g, []); const show = new Shells(g, live.get(g)!); shells.set(g, show); g.plugins.push({ name: 'shells', order: 78, frame: () => show.frame() })
    g.on('incoming', (e: Entity, i: Hurt) => { const w = e._ward; if (w?.on && (i.amount > 0 || i.leaves)) w.meet(i) })
    // Whom somebody sets on fire has lost a shell that fire breaks, before it has burnt him at all.
    g.on('afflict', (e: Entity, a: { name: string; from?: Entity }) => { const w = e._ward; if (w?.on && w.breaks.length && w.takes(a.name) && --w.left <= 0) w.break(a.from) })
    g.on('parry', (_e: Entity, by: Entity) => { const w = by instanceof Entity ? by._ward : undefined; if (w?.on && w.breaks.includes('parry')) w.break(_e) })
    Entity.prototype.ward = function (this: Entity, o?: WardOptions | null): any {
      if (o === undefined) return this._ward; const was = this._ward; was?.end(); if (o === null) return was; check(o, 'WardOptions', `${this.label}.ward`); if (this.maxHp <= 0) fail(`${this.label}.ward(): it has no health, so there is nothing to keep off.`, 'Give it some: hp: 40.')
      if (o.blocks !== undefined && !(o.blocks > 0 && o.blocks <= 1)) fail(`${this.label}.ward(): blocks is ${o.blocks}.`, 'It is the share of harm that it keeps off: 0.8, and 1 for all of it.'); if (o.holds !== undefined && !(o.holds > 0)) fail(`${this.label}.ward(): holds is ${o.holds}.`, 'It is how much harm of the right kind it takes, above 0. Leave it out and the first such blow breaks it.')
      const w = this._ward = new Ward(this, o); live.get(this.g)!.push(w); show.add(w); this.emit('ward', w); return w
    } as Entity['ward']
  },
  sceneStart(g) { live.get(g)!.length = 0; shells.get(g)!.clear() },
  tick(g, dt) { const l = live.get(g)!; for (let i = l.length - 1; i >= 0; i--) { const w = l[i]; if (!g.entities.includes(w.e)) l.splice(i, 1); else if (!w.on && w.due > 0 && w.e.alive && (w.due -= dt) <= 0) w.mend() } },
  sceneEnd(g) { live.get(g)!.length = 0; shells.get(g)!.clear() },
}
