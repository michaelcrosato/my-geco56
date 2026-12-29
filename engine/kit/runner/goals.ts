// Three small goals at a time: whoever has reached them all gets more for every metre from then on, and three new ones. They are kept in the save.
import type { Game } from '../../game'
import { t } from '../../ui/lines'
import type { Need } from './patterns'
import type { RunnerGame, RunnerState } from './run'
import type { RunnerGoalOptions } from './setup'

interface Goal { on: string; n: readonly number[]; text: (n: number, coin: string) => string; once?: boolean; if?: (x: unknown) => boolean; needs?: Need | 'lanes' | 'feet' | 'gifts' | 'coins' }
const GOALS: readonly Goal[] = [
  { on: 'metres', n: [250, 500, 900, 1500, 2500], text: (n) => t`Run ${n} m in one go`, once: true },
  { on: 'coin', n: [60, 160, 320, 600, 1000], text: (n, coin) => coin ? t`Collect ${n} ${coin}` /* then comes a small picture of what is picked up */ : t`Collect ${n} coins`, needs: 'coins' },
  { on: 'jump', n: [12, 30, 60, 100, 160], text: (n) => t`Jump ${n} times`, needs: 'feet' },
  { on: 'praise', n: [3, 7, 13, 21, 32], text: (n) => t`Get away at the last moment ${n} times`, if: (x) => x === 'close' },
  { on: 'gift', n: [2, 4, 7, 11, 16], text: (n) => t`Take ${n} gifts`, needs: 'gifts' },
  { on: 'duck', n: [6, 15, 30, 55, 90], text: (n) => t`Slide ${n} times`, needs: 'feet' },
  { on: 'whole', n: [200, 400, 700, 1100, 1600], text: (n) => t`Run ${n} m without a stumble`, once: true },
  { on: 'grind', n: [2, 5, 9, 14, 20], text: (n) => t`Slide along ${n} rails`, needs: 'rail' },
  { on: 'coin', n: [40, 90, 160, 260, 400], text: (n, coin) => coin ? t`Collect ${n} ${coin} in one run` /* with a small picture of what is picked up */ : t`Collect ${n} coins in one run`, once: true, needs: 'coins' },
  { on: 'wallrun', n: [2, 5, 9, 14, 20], text: (n) => t`Run along ${n} walls`, needs: 'side' },
  { on: 'lane', n: [25, 60, 110, 180, 260], text: (n) => t`Change lanes ${n} times`, needs: 'lanes' },
]
export interface GoalNow { text: string; n: number; got: number; done: boolean }
interface Kept { step: number; got: number[] }

export class Goals {
  readonly now: GoalNow[] = []; private readonly rules: Goal[] = []; private kept!: Kept; private readonly list: readonly Goal[]; /** Seconds since one was reached. */ fresh = 99
  constructor(readonly g: Game, readonly run: RunnerGame, readonly w: RunnerState, own: RunnerGoalOptions[] | undefined, /** Its picture, where coins are something else here. */ private readonly coin: string) {
    const { has, ground } = run.o; this.list = own ? own.map((o) => ({ on: o.on, n: [o.n], text: () => o.text.replace('{n}', String(o.n)), once: o.once, if: o.if })) : GOALS.filter((x) => !x.needs || (x.needs === 'lanes' ? ground.m.lanes > 1 : x.needs === 'feet' ? ground.m.jumps && ground.m.ducks : x.needs === 'gifts' ? ground.gifts.length > 0 : x.needs === 'coins' ? run.o.options.coins !== false : has.has(x.needs)))
    const k = g.save.$runner as Kept | undefined; this.kept = k && k.step >= 0 && Array.isArray(k.got) ? { step: k.step, got: [...k.got] } : { step: 0, got: [0, 0, 0] }; this.deal(); for (const on of new Set(this.list.map((x) => x.on))) w.who.on(on as never, (x: unknown) => this.counts(on, x))
  }
  /** Three of them for this step: others each time, and larger ones the further somebody has got. */
  private deal() { const { step, got } = this.kept, l = this.list, n = Math.min(3, l.length), round = Math.floor(step * n / l.length); this.now.length = this.rules.length = 0; for (let i = 0; i < n; i++) { const r = l[(step * n + i) % l.length], k = r.n[Math.min(r.n.length - 1, round)]; this.rules.push(r); this.now.push({ text: r.text(k, this.coin), n: k, got: r.once && got[i] < k ? 0 : Math.min(k, got[i] ?? 0), done: (got[i] ?? 0) >= k }) } this.run.times = Math.min(20, 1 + step) }
  private counts(on: string, x: unknown) { this.rules.forEach((r, i) => { if (r.on === on && (!r.if || r.if(x))) this.set(i, this.now[i].got + (on === 'coin' && typeof x === 'number' ? x : 1)) }) }
  private set(i: number, got: number) { const q = this.now[i]; if (q.done || got <= q.got) return; q.got = Math.min(q.n, got); if (q.got >= q.n) { q.done = true; this.fresh = 0; this.w.who.emit('goal', q.text); this.g.sfx('levelup', { volume: 0.5 }); this.w.player?.hud?.toast(q.text, { icon: 'check', kind: 'good' }) } }
  tick(dt: number) {
    this.fresh += dt; const { w } = this; this.rules.forEach((r, i) => { if (r.on === 'metres') this.set(i, Math.floor(w.metres)); else if (r.on === 'whole' && !w.stumbles) this.set(i, Math.floor(w.metres)) })
    if (this.now.length && this.now.every((q) => q.done) && this.fresh > 1.4) { this.kept = { step: this.kept.step + 1, got: [0, 0, 0] }; this.deal(); this.fresh = 0; w.who.emit('times', this.run.times); this.g.music?.stinger('discovery'); this.w.player?.hud?.banner(t`Everything counts ×${this.run.times}` /* the reward for three goals: points are multiplied */); this.keep() }
  }
  /** Writes down how far one has got. */
  keep() { this.kept.got = this.now.map((q, i) => this.rules[i].once && !q.done ? 0 : q.got); this.g.save.$runner = { step: this.kept.step, got: this.kept.got } }
}
