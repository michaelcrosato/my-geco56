// What is said and heard of a run: metres, coins and goals on the display, words of praise, sounds, music that follows the speed, and what comes when it is over.
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { num, t } from '../../ui/lines'
import type { Hud } from '../../ui/hud'
import { Goals } from './goals'
import type { Recording } from '../record'
import type { RunnerGame, RunnerState } from './run'

const WORDS: Record<string, () => string[]> = { close: () => [t`Close!` /* praise: somebody got away at the last moment */, t`Phew!` /* praise: that was close */, t`Nice!` /* praise */], smash: () => [t`Smash!` /* something breaks */] }
/** Is somebody of flesh and blood at this machine, in a game that is neither a clip nor a challenge? */
const plays = (g: Game, w: RunnerState) => !!w.player?.local && !w.player.bot && !g.challenge && !g.attract?.now && !g.demo

export class Board {
  readonly goals?: Goals; private el?: HTMLElement; private shown = ''; private mood = 0; private asked = false; private answer: 'yes' | 'no' | '' = ''; private readonly best: number; private crossed = false; private said = 0; private rests = 0; private rush = 0; private path?: Recording; private readonly key?: string
  constructor(readonly g: Game, readonly run: RunnerGame) {
    const { options: o, style } = run.o, first = run.all[0]; this.best = g.best?.('Metres') ?? 0; this.sounds()
    // The same way again: the best run goes along as a see-through figure. Another way each time: a golden line lies where the best one ended.
    if (o.ghost !== false && plays(g, first) && run.all.length === 1) if (o.seed !== undefined) { this.key = `runner:${o.seed}`; const k = g.save[this.key] as { metres: number; run: string } | undefined; if (k?.run) g.ghost(k.run, { like: first.who, time: () => run.over ? -1 : Math.max(0, run.time + (g.alpha - 1) / 60) }); this.path = g.record(first.who) } else if (this.best > 80 && !run.o.long) this.marks = this.best
    if (o.coins) g.picture(o.coins as never, { name: this.coin = 'run_coin', size: 96 })
    if (style.music !== false && style.music && !g.music?.now && !g.config.music) g.music({ style: style.music, intensity: 0.4 }); if (style.ambience) g.ambience(style.ambience)
    if (g.ui) g.ui.lane = true; if (o.goals !== false && run.all.length === 1 && plays(g, first)) { this.goals = new Goals(g, run, first, o.goals || undefined, o.coins ? `:${this.coin}:` : ''); g.onEnd(() => this.goals!.keep()) } if (o.hud === false) return; if (plays(g, first)) this.teaches(first)
    for (const w of run.all) { const hud: Hud | undefined = run.all.length > 1 ? w.player?.hud : g.hud; if (!hud || run.all.length > 1 && (!w.player?.local || w.player.bot)) continue; if (this.goals) hud.text('score', { value: () => `${num(w.score)}${run.times > 1 ? `  ×${run.times}` : ''}`, at: 'top-right', size: 'big' }); hud.text('metres', { value: () => `${w.metres.toFixed(0)} m`, at: 'top-right', size: this.goals ? 'normal' : 'big' }); if (o.coins !== false) hud.count('coins', { value: () => w.coins, icon: this.coin }); if (run.o.hearts) hud.bar('hearts', { value: () => Math.max(0, w.hearts), max: run.o.hearts, icon: 'heart', segments: run.o.hearts }) }
  }
  /** Tells whoever has never run how it is done, on what he plays with. */
  private teaches(w: RunnerState) {
    const { g, run } = this, { m, free } = run.ground, p = w.player!, touch = p.device === 'touch', both = m.jumps && m.ducks, { going: c } = w; if (g.save.$ran) return; const said = (text: string, done: () => boolean, once: string) => p.hud?.hint(text, { done, once, when: () => run.time > 1.6 })
    const flat = m.lanes === 1 /* there is nothing beside it */, long = () => run.time > 9; if (run.o.tap) void said(touch ? t`Tap to jump` : t`[move] up or [jump] to jump`, () => c.leaps > 0, 'run-tap')
    else if (touch) void said(free ? both ? t`Slide your thumb left and right, swipe up and down` : t`Slide your thumb left and right` : flat ? t`Swipe up to jump, down to slide` : both || m.rows ? t`Swipe left, right, up and down` : t`Swipe left and right`, long, 'run-touch')
    else void said(free && !both ? t`Steer with [move]` : flat ? t`[move] up to jump, down to slide` : t`[move] left, right, up and down`, long, 'run-keys')
  }
  /** Metres at which the golden line lies, if there is one. */ marks = 0; /** The picture of what is picked up. */ private coin = 'coin'
  private sounds() {
    const { g, run } = this, fast = () => 0.9 + 0.25 * run.share(run.metres), on = (who: Entity, name: string, fn: (x: any, by?: any, n?: any) => void) => who.on(name as never, fn)
    for (const w of run.all) {
      const e = w.who, near = () => w.player?.local || !w.player, sfx = (name: string, volume: number, pitch = 1) => { if (near()) g.sfx(name, { at: e, volume, pitch: pitch * fast(), vary: 0.05 }) }, water = run.o.style.water, ride = !!w.ride
      on(e, 'jump', (how) => { sfx(how === 'ramp' ? 'whoosh' : 'jump', how === 'ramp' ? 0.7 : 0.4); if (w.going.leaps % 4 === 3) sfx('whoosh', 0.3, 1.2) }); on(e, 'lane', () => sfx('whoosh', 0.16, 1.35)); on(e, 'row', () => sfx('whoosh', 0.16, 1.2)); on(e, 'duck', () => { sfx(ride ? 'whoosh' : 'skid', ride ? 0.3 : 0.16); if (!ride) g.fx('dust', e, { scale: 0.5, sfx: false }) }); on(e, 'rollon', () => { sfx('land', 0.6, 0.8); g.fx('land', e, { scale: 0.9, sfx: false }); g.shake(0.12, e) }); on(e, 'grind', () => sfx('impact_metal', 0.25, 1.5)); on(e, 'wallrun', () => sfx('footstep_stone', 0.5))
      on(e, 'touchdown', (hard: number) => { if (water) g.fx('splash', e, { scale: 0.8 }); else if (ride) g.fx('land', e, { scale: 0.4 + hard * 0.7 }) }); on(e, 'saved', () => { sfx('glass', 0.6); g.fx('shockwave', e, { scale: 0.5, color: '#5ad0ff', sfx: false }) }); on(e, 'again', () => { sfx('powerup', 0.7); g.fx('levelup', e) })
      on(e, 'praise', (what: string) => { const hud = w.player?.local ? w.player.hud ?? g.hud : g.hud; if (!plays(g, w) && !g.attract?.now || g.time - this.said < 0.9) return; this.said = g.time; const l = WORDS[what]?.() ?? [what]; hud?.popup(e, l[w.stumbles + w.going.leaps & 1 ? 0 : (w.coins + 1) % l.length], { color: '#ffe27a', size: 1.15 }); sfx('whoosh', 0.35, 0.8) })
    }
  }
  tick(dt: number) {
    const { run, g } = this, w = run.all[0]; this.goals?.tick(dt); const m = Math.min(1, 0.28 + 0.5 * run.share(run.metres) + (w.near > 0 && run.time > 3 ? 0.25 : 0) + (w.aloft > 0 ? 0.2 : 0)); if (Math.abs(m - this.mood) > 0.04) { this.mood = m; g.music?.mood(m) }
    // The faster, the more the air rushes past.
    if ((this.rests -= dt) <= 0) { this.rests = 0.4; const v = w.alive && !g.demo ? Math.min(0.55, Math.max(0, (w.speed - 13) / 22)) + (w.aloft > 0 ? 0.35 : 0) : 0; if (Math.abs(v - this.rush) > 0.04 || !v && this.rush) { this.rush = v; g.rush(v) } }
    // The best there was, on the way: whoever gets past it hears of it.
    if (this.best > 80 && !this.crossed && w.metres > this.best && plays(g, w)) { this.crossed = true; g.sfx('win', { volume: 0.5 }); g.fx('confetti', w.who, { scale: 1.4 }); w.player?.hud?.banner(t`New record!`); w.who.emit('record', w.metres) }
  }
  frame() {
    // The goals stand there while one sets out, and for a moment when one of them is reached.
    const { goals, run, g } = this; if (!goals || !g.hud) return; const there = run.time < 7 || goals.fresh < 3.2 || run.over, html = there ? goals.now.map((q) => `<div style="display:flex;align-items:center;gap:.5em;opacity:${q.done ? 1 : 0.92}">${g.ui.icon(q.done ? 'check' : 'target')}<span>${g.ui.rich(q.text).replace(/class="ui-ic *"/g, 'class="ui-ic" style="font-size:1.2em;vertical-align:-.22em"')}</span><b style="margin-left:auto;padding-left:.8em;font-variant-numeric:tabular-nums">${q.done ? '' : `${q.got} / ${q.n}`}</b></div>`).join('') : ''
    if (html === this.shown) return; this.shown = html; if (!html) { g.hud.remove('goals'); this.el = undefined; return } if (!this.el) this.el = g.hud.html('goals', '', { at: 'top-left', plate: true }); this.el.innerHTML = `<div style="display:grid;gap:.35em;font-size:.86em">${html}</div>`
  }

  // ---- the end ----
  /** Nobody runs any more, since so many seconds. True once that is for good. */
  ends(last: RunnerState, since: number): boolean {
    const { run, g } = this, { options: o } = run.o, won = last.end === 'finish', price = o.coins === false ? false : o.again ?? 100; if (g.over) return true; if (since < (won ? 0.9 : g.challenge ? 0.3 : 1.15)) return false
    if (!won && price !== false && run.all.length === 1 && last.coins >= price && !this.asked && plays(g, last) && !g.net?.enabled) { this.asked = true; void g.ask(t`Go on from here for ${price} :${this.coin}:?`, [t`Go on`, t`That was it`]).then((i) => { this.answer = i === 0 ? 'yes' : 'no'; if (i === 0) { last.coins -= price; last.again() } }); return false }
    if (this.asked && !this.answer) return false; this.finish(last, won); return true
  }
  private finish(last: RunnerState, won: boolean) {
    const { run, g } = this, { options: o } = run.o, m = Math.floor(run.metres), many = run.all.length > 1; this.goals?.keep(); if (this.path) { this.path.stop(); const was = g.save[this.key!] as { metres: number; time: number } | undefined, time = +run.time.toFixed(2); if (!g.dev?.touched && this.path.seconds < 600 && (!was || (run.o.long ? won && (time < was.time || was.metres < run.o.long) || m > was.metres : m > was.metres))) g.save[this.key!] = { metres: m, time, run: this.path.text() } } last.who.emit('over', m); if (plays(g, last)) g.save.$ran = true; if (g.ui) g.ui.lane = false; if (o.end) { o.end(run); return }
    const stats = { [t`Metres`]: m, ...(o.coins === false ? {} : { [o.coins ? `:${this.coin}:` : t`Coins`]: run.coins }), ...(run.times > 1 ? { [t`Multiplier`]: `×${run.times}` } : {}) }, best = { ...(this.goals ? { Score: last.score } : {}), Metres: m }
    if (won) g.win({ stats, best: { ...(this.goals ? { Score: last.score } : {}), ...(o.coins === false ? {} : { Coins: run.coins }) }, stars: last.stumbles ? last.stumbles > 2 ? 1 : 2 : 3, delay: 0.6 }); else if (many) g.win({ scores: run.all.map((w) => ({ name: w.player?.name ?? (w.who.name || t`Computer`), ...(w.player ? { player: w.player } : {}), score: Math.floor(w.metres), ...(o.coins === false ? {} : { text: `${w.coins} :${this.coin}:` }), portrait: w.who })), delay: 0.4 }); else g.lose({ title: last.end === 'caught' ? t`Caught!` : last.end === 'fell' ? t`Down you go!` /* somebody fell into a gap */ : t`Bonk!` /* somebody ran into a wall */, stats, best, delay: 0.35 })
  }
}
