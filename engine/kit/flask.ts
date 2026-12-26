// A flask with too few sips. Drinking takes a moment in which one is slow and strikes nobody, and a blow or a roll before it has worked spills nothing: the sip is still there. It is filled again at a fire (rest.ts).
// The button with its sips, the refusal, tests and computer players come from g.abilities.
import type { Game, Plugin } from '../game'
import { Entity, type Hurt } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import type { Tint } from '../core/math'
import type { RecipeOptions } from '../audio/dsp'
import { t } from '../ui/lines'
import type { PlayerAbility } from './ability'
import { Bottles } from './flask/bottle'
import { playerOf } from './status'

export interface FlaskOptions {
  /** Sips it holds. Default 3. */
  of?: number
  /** Health a sip gives. Default 40. */
  heals?: number
  /** The action that drinks. Default 'flask'. */
  action?: string
  /** Seconds a sip takes. Halfway through it works; until then a blow or a roll ends it and the sip is kept. Default 1. */
  seconds?: number
  /** What it is called on its button. Default that of the action. */
  label?: string
  icon?: string
  /** Colour of the drink. */
  color?: Tint
  /** Runs when a sip has worked. */
  drunk?: (who: any) => void
}
declare module '../core/entity' {
  interface Entity {
    /** A flask to drink from with the action 'flask': hero.flask = { of: 3, heals: 40 }. Then hero.flask.left, .of, .heals, .fill(). g.rest fills it. null takes it away. */
    get flask(): Flask | undefined
    set flask(o: FlaskOptions | Flask | null | undefined)
    /** @internal */ _flask?: Flask
  }
}
/** How much slower one walks with it at the mouth, and at which part of a sip it works. */
const PACE = 0.45, WORKS = 0.55
const GULP: RecipeOptions = { volume: 0.3, layers: [{ wave: 'sine', freq: 210, to: 420, curve: 1, seconds: 0.1, attack: 0.01, fade: 3, repeat: { count: 3, every: 0.17, random: 0.15, pitch: 2, fade: 0.92 } }, { wave: 'noise', seconds: 0.07, filter: 'band', cutoff: 700, q: 2, fade: 3, repeat: { count: 3, every: 0.17, random: 0.15, fade: 0.9 }, volume: 0.5 }] }
const POURS: RecipeOptions = { volume: 0.26, room: 0.15, layers: [{ wave: 'noise', seconds: 0.5, attack: 0.05, filter: 'band', cutoff: 900, cutoffTo: 2600, q: 1.6, fade: 1, gust: [22, 0.6] }, { body: 'glass', freq: 620, to: 1240, delay: 0.42, seconds: 0.4, ring: 0.4, hit: 0.001, volume: 0.6 }] }

/** Somebody's flask, as hero.flask gives it. */
export class Flask {
  /** Health a sip gives. */ heals: number
  /** Seconds he has been drinking; 0 when he is not. */ drinking = 0
  private more: number; private worked = false; /** @internal the button it hangs on, once somebody plays him */ on?: PlayerAbility; private rest: number
  constructor(readonly who: Entity, /** @internal */ readonly o: FlaskOptions) { this.more = this.rest = Math.max(1, Math.round(o.of ?? 3)); this.heals = o.heals ?? 40 }
  /** Sips left. */ get left(): number { return this.on ? this.on.stock : this.rest }
  set left(n: number) { const k = Math.max(0, Math.min(this.more, Math.round(n))); this.rest = k; if (!this.on) return; this.on.stock = k; if (k < this.more) this.on.left = Infinity }
  /** Sips it holds: hero.flask.of++ gives one more, a full one. */ get of(): number { return this.more }
  set of(n: number) { if (!(n >= 1)) fail(`${this.who.label}.flask.of is ${n}.`, 'It is how many sips it holds, 1 or more.'); const by = Math.round(n) - this.more; this.more = Math.round(n); if (this.on) this.on.most = this.more; this.left = this.left + Math.max(0, by) }
  /** Fills it, or gives so many sips back. */
  fill(sips = this.more) { const was = this.left; this.left = was + sips; if (this.left > was) this.who.g.sfx?.(POURS, { at: this.who, volume: 0.6 }) }
  /** Takes a sip now. False when it is empty, or he is well, drinking or dead. */
  drink(): boolean { if (this.on) return this.on.use(); if (this.rest < 1 || !this.sip()) return false; this.rest--; return true }
  /** @internal */ sip(): boolean {
    const { who, o } = this, { g } = who, e = who as any; if (!who.alive || this.drinking) return false; this.drinking = 1e-3; this.worked = false; who.mod('$sip', { speed: PACE }); const seconds = o.seconds ?? 1
    if (e.can?.('drink') ?? !!e.play) e.play(e.can ? 'drink' : 'eat', { upper: true, seconds, fade: 0.08 }); if (e._fightT) e._fightT.next = Math.max(e._fightT.next, g.time + seconds * 0.9); g.sfx?.(GULP, { at: who }); e.expression?.('happy', seconds); who.emit('drink', this); return true
  }
  /** @internal He is struck, or rolls out of the way. */
  spill() { if (!this.drinking || this.worked) return; this.left = this.left + 1; this.stop(); const e = this.who as any; e.stop?.(0.08) }
  private stop() { this.drinking = 0; this.who.mod('$sip', null) }
  /** @internal */ tick(dt: number) {
    if (!this.drinking) return; const { who, o } = this, { g } = who, seconds = o.seconds ?? 1; if (!who.alive) { this.stop(); return } this.drinking += dt
    if (!this.worked && this.drinking >= seconds * WORKS) { this.worked = true; who.heal(this.heals); g.fx?.('heal', who, { scale: 0.8, color: o.color as string }); if (o.drunk) guard(`${who.label}.flask drunk`, () => o.drunk!(who)) } if (this.drinking >= seconds) this.stop()
  }
}
const flasks = new WeakMap<Game, Set<Flask>>(), bottles = new WeakMap<Game, Bottles>()
export const flaskPlugin: Plugin = {
  name: 'flask', order: 3,
  install(g) {
    const all = new Set<Flask>(), show = new Bottles(g); flasks.set(g, all); bottles.set(g, show); g.plugins.push({ name: 'bottles', order: 78, frame: (_g, _dt, alpha) => { if (all.size) show.frame(all, alpha) } }); Object.defineProperty(Entity.prototype, 'flask', {
      configurable: true, get(this: Entity) { return this._flask }, set(this: Entity, o: FlaskOptions | Flask | null | undefined) {
        const was = this._flask, p = playerOf(this); if (was) { all.delete(was); if (was.on) was.on.on = false } if (!o) { this._flask = undefined; return } if (o instanceof Flask) o = o.o; check(o, 'FlaskOptions', `${this.label}.flask`)
        for (const k of ['of', 'heals', 'seconds'] as const) if (o[k] !== undefined && !(o[k]! > 0)) fail(`${this.label}.flask: ${k} is ${o[k]}.`, { of: 'It is how many sips it holds: 3.', heals: 'It is the health a sip gives: 40.', seconds: 'It is how long a sip takes: 1.' }[k])
        const f = this._flask = new Flask(this, o); all.add(f); if (!p) return; const action = o.action ?? 'flask'; if (!g.inputs.index.has(action)) fail(`${this.label}.flask: the game has no action called "${action}", so no button drinks from it.`, `Add it: game({ controls: ['attack', '${action}'] }).`)
        f.on = g.abilities(this, { [action]: { stock: f.of, every: Infinity, icon: o.icon, label: o.label, when: () => !f.drinking && (this.hp < this.maxHp || t`You are well`), spent: t`Empty. Rest at a fire.` /* somebody wants to drink from a flask that is empty */, run: () => { if (!f.sip()) f.left++ }, bot: (me) => me.hp < me.maxHp * 0.45 && !f.drinking } })[action]
      },
    })
    g.on('hurt', (e: Entity, i: Hurt) => { if (e._flask?.drinking && !i.soft && !i.blocked && i.amount > 0) e._flask.spill() }); g.on('dash', (e: Entity) => e._flask?.spill()); g.on('resume', () => { for (const f of all) f.fill() })
  },
  sceneStart(g) { flasks.get(g)!.clear(); bottles.get(g)!.clear() },
  tick(g, dt) { for (const f of flasks.get(g)!) if (!g.entities.includes(f.who)) flasks.get(g)!.delete(f); else f.tick(dt) },
}
