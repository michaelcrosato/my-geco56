// What one sees of a challenge: the verb in large letters while the scene is still being built, a fuse along the top edge that burns down, the goal with the seconds and the count
// between the corners, and at the end how far one got. Looks only: the rules stand in ../challenge.ts.
import type { Game } from '../../game'
import type { Challenge } from '../challenge'
import type { ChallengeInfo, ChallengeVerb } from './table'
import { clamp } from '../../core/math'
import { units } from '../../ui/style'
import { div, esc } from '../../ui/ui'
import { styles } from '../../ui/mirror'
import { clock, num, percent, say, shown, t, texts } from '../../ui/lines'

/** What the screens say. menu.words can change all of it, the verbs as do_drift. */
const SAYS = texts({
  challenges: 'Challenges' /* little games of a few seconds or minutes */,
  allofthem: 'All challenges', moments: 'Moments' /* a heading: those of a few seconds */,
  short: 'Short' /* a heading: short ones */,
  medium_: 'Medium' /* a heading: those of medium length */,
  long: 'Long' /* a heading: long ones */,
  cleared: 'Cleared!' /* at the end, large */, missed: 'Missed!' /* at the end, large */, timeup: 'Time is up!' /* at the end, large */, close: 'So close!' /* at the end, large */, welldone: 'Well done!' /* at the end, large */,
  seconds: 'seconds' /* what is counted, behind a number */,
  ofway: '{far} of the way' /* how far somebody got: 64% of the way */,
  percentway: 'percent of the way' /* what is counted, behind a number */,
  done: 'done' /* behind a number: 2 of 3 done */,
  time: 'Time',
})
/** The verbs as a cue: read at a glance, a moment before one has to do it. */
const CUES: Record<ChallengeVerb, string> = texts({ /* one word that says what to do now, very large, max 12 */
  aim: 'Aim!', balance: 'Balance!', block: 'Block!', build: 'Build!', catch: 'Catch!', climb: 'Climb!', collect: 'Collect!', defeat: 'Fight!', defend: 'Defend!', destroy: 'Destroy!', dodge: 'Dodge!', drift: 'Drift!', escape: 'Escape!', find: 'Find it!', fly: 'Fly!',
  hide: 'Hide!', hit: 'Hit!', jump: 'Jump!', land: 'Land!', park: 'Park!', race: 'Race!', reach: 'Get there!', score: 'Score!', shoot: 'Shoot!', sneak: 'Sneak!', solve: 'Solve it!', steer: 'Steer!', stop: 'Stop!', survive: 'Survive!', throw: 'Throw!',
})
export const WORDS: Record<string, string> = { ...SAYS, ...Object.fromEntries(Object.entries(CUES).map(([k, v]) => [`do_${k}`, v])) }

const CSS = /* css */`
.ui-cue{position:absolute;inset:0;z-index:55;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14u;padding:var(--g-top) var(--g-right) 13vh var(--g-left);text-align:center;pointer-events:none;color:var(--g-hud);--em:var(--g-hot);transition:opacity .2s .06s}
.ui-cue::before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 72% 46% at 50% 44%,rgba(var(--g-shade),.72),rgba(var(--g-shade),.34) 58%,rgba(var(--g-shade),0) 100%);animation:ui-fade .16s both;transition:opacity .2s}
.ui-cue>*{position:relative;transition:transform .26s cubic-bezier(.6,0,.9,.4)}
.ui-cue-word{animation:ui-slam .3s cubic-bezier(.2,.9,.3,1.12) both}
.ui-cue-goal{font:800 30t/1.2 var(--g-font);max-width:20em;text-wrap:balance;text-shadow:var(--g-lift);animation:ui-up .26s .16s var(--spring) both}
.ui-cue-tip{font:700 19t/1.3 var(--g-font);max-width:32em;text-wrap:balance;padding:7u 18u;border-radius:99u;background:rgba(var(--g-shade),.6);animation:ui-up .26s .3s var(--spring) both}.ui-cue-tip .geco-glyph{font-size:1em}
.ui-cued>.ui-screen{opacity:0;transition:opacity .12s}
.ui-cue.ui-out{opacity:0}.ui-cue.ui-out::before{opacity:0}.ui-cue.ui-out>*{transform:translateY(-34vh) scale(.36)}
.ui-short .ui-cue{gap:8u;padding-bottom:9vh}.ui-short .ui-cue-goal{font-size:23t}.ui-short .ui-cue-tip{font-size:16t;padding:4u 15u}.ui-tall .ui-cue-goal{font-size:27t}
.ui-task{display:flex;align-items:center;justify-content:center;gap:4u 15u;max-width:min(720u,100%);padding:5u 18u 6u 14u;border-radius:calc(var(--g-round)*.6 + 7u);background:rgba(var(--g-shade),.62);--em:var(--g-hot);animation:ui-drop .24s .1s var(--spring) both;transition:background-color .15s}
.ui-task.ui-wait,.ui-fuse.ui-wait{visibility:hidden;animation:none}
.ui-task-time{font:var(--num,800) 32t/1 var(--g-font);min-width:1.36em;text-align:center;color:var(--g-hot)}.ui-task-time .ui-ic{font-size:.9em}
.ui-task-goal{font:700 17t/1.16 var(--g-font);text-wrap:balance;max-width:22em}
.ui-task-n{font:var(--num,800) 25t/1 var(--g-font);white-space:nowrap}.ui-task-n small{font:700 .58em/1 var(--g-font);opacity:.85;margin-left:.35em}
.ui-task.ui-late:not(.ui-holds) .ui-task-time{color:var(--g-warn)}.ui-task.ui-met{background:linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,.42)),var(--g-good);color:#fff;--em:#fff}.ui-task.ui-miss{background:linear-gradient(rgba(0,0,0,.2),rgba(0,0,0,.2)),var(--g-bad);color:#fff;--em:#fff}.ui-task:is(.ui-met,.ui-miss) .ui-task-time{color:inherit}
.ui-short .ui-task{padding:3u 14u 4u 10u;gap:2u 11u}.ui-short .ui-task-time{font-size:25t}.ui-short .ui-task-goal{font-size:14t}.ui-short .ui-task-n{font-size:20t}
.ui-tall .ui-task{flex-wrap:wrap;justify-content:space-between;max-width:min(430u,64vw);padding:6u 15u 8u}.ui-tall .ui-task-goal{order:3;flex:1 0 100%;max-width:none;text-align:center;font-size:15t}.ui-tall .ui-task:not(:has(.ui-task-n)){justify-content:center}
.ui-fuse{position:absolute;left:0;right:0;top:env(safe-area-inset-top,0px);height:7u;z-index:6;pointer-events:none;background:rgba(var(--g-shade),.55);overflow:hidden}
.ui-fuse i{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,0) 55%),var(--g-hot);transform-origin:0 50%}
.ui-fuse u{position:absolute;left:-26u;top:0;bottom:0;width:26u;background:linear-gradient(90deg,rgba(255,255,255,0),#fff);opacity:.9}
.ui-fuse.ui-late:not(.ui-holds) i{background-color:var(--g-bad)}.ui-fuse.ui-holds.ui-late i{background-color:var(--g-good)}.ui-fuse.ui-late{height:10u}
.ui-hurry{position:absolute;inset:0;z-index:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 130u 14u var(--g-bad)}.ui-hurry.ui-holds{box-shadow:inset 0 0 130u 14u var(--g-good)}
.ui-far-box{display:flex;flex-direction:column;align-items:center;gap:11u;width:min(440u,100%)}
.ui-far-n{font:700 22t/1.1 var(--g-font);color:var(--g-hud);text-shadow:var(--g-lift)}.ui-far-n b{font:var(--num,800) 62t/.95 var(--g-font);margin-right:.14em}
.ui-far-bar{position:relative;width:100%;height:17u;border-radius:99u;background:rgba(var(--g-shade),.72);box-shadow:0 0 0 2u rgba(255,255,255,.28)}
.ui-far-bar i{position:absolute;left:0;top:0;bottom:0;width:calc(var(--k)*100%);min-width:17u;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.38),rgba(255,255,255,0) 50%,rgba(0,0,0,.16)),var(--c);animation:ui-fill .55s .12s cubic-bezier(.2,.7,.3,1) both}
.ui-far-bar u{position:absolute;left:calc(var(--k)*100%);top:-7u;bottom:-7u;width:4u;margin-left:-2u;border-radius:3u;background:#fff;box-shadow:0 1u 4u rgba(0,0,0,.6)}
.ui-far-bar u b{position:absolute;top:100%;left:50%;transform:translateX(-50%);font:700 15t/1.35 var(--g-font);color:var(--g-hud);text-shadow:var(--g-lift)}.ui-far-bar:has(u){margin-bottom:22u}
.ui-far-new{display:flex;align-items:center;gap:6u;font:800 19t/1 var(--g-font);color:var(--g-hot);text-shadow:var(--g-lift);animation:ui-slam .3s .75s both}
.ui-far-box .ui-stats{gap:9u}.ui-short .ui-far-box{gap:7u}.ui-short .ui-far-n{font-size:17t}.ui-short .ui-far-n b{font-size:40t}.ui-short .ui-far-bar{height:12u}:is(.ui-crowd,.ui-snug) .ui-far-n b{font-size:34t}
.ui-cards>.ui-group{flex:0 0 100%;margin:8u 0 -4u;text-align:center;color:var(--g-hud);text-shadow:var(--g-lift);opacity:.95}.ui-cards.geco-strip>.ui-group{flex:none;writing-mode:vertical-rl;transform:rotate(180deg);margin:0 -4u;align-self:center}
.ui-hubwait{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:1u 11u;max-width:min(620u,100%);padding:7u 20u 8u;border-radius:calc(var(--g-round)*.6 + 7u);background:rgba(var(--g-shade),.72);color:var(--g-hud);text-align:center;animation:ui-drop .3s var(--spring) both}
.ui-hubwait .ui-ic{font-size:24t;color:var(--g-hot)}.ui-hubwait b{font:800 21t/1.2 var(--g-font)}.ui-hubwait span{font:600 17t/1.25 var(--g-font);opacity:.92}
.ui-short .ui-hubwait{padding:4u 14u 5u}.ui-short .ui-hubwait .ui-ic{font-size:18t}.ui-short .ui-hubwait b{font-size:16t}.ui-short .ui-hubwait span{font-size:14t}
.ui-card .ui-bolt.ui-met{color:var(--g-fine)}.ui-card.ui-on .ui-bolt.ui-met{color:inherit}
@keyframes ui-slam{0%{opacity:0;transform:scale(2.1) rotate(-3deg)}70%{opacity:1;transform:scale(.96)}100%{transform:none}}
@keyframes ui-fill{from{width:0}}
`
/** 3, 41.5 or 1,200. */
export const plain = (n: number) => num(Math.floor(n * 10 + 1e-6) / 10)
/** How much time there is: 10 s, 2:30. */
export const span = (s: number) => s < 60 ? t`${s} s` /* seconds */ : clock(s)

interface Far { n: string; pre: string; rest: string }
export const inOne = (f: Far) => [f.pre, f.n, f.rest].filter(Boolean).join(' ')

export class ChallengeScreen {
  private cued?: { el: HTMLElement; undo: () => void; at: number }; private last = ''; /** Whoever tries again has just read it. */ quick = false; private bar?: { box: HTMLElement; time: HTMLElement; n?: HTMLElement; fuse: HTMLElement; glow: HTMLElement; whole: number; count: string; late: boolean; waits?: boolean }
  constructor(readonly g: Game) { if (g.config.challenges?.length || g.hub.mode) this.style() }
  /** A word of these screens, in the game's own language if it gave one. */
  word(k: string) { const own = this.g.ui.shell.o.words?.[k]; return own === undefined ? say(WORDS[k]) : shown(own) }
  /** What somebody does, as a name: Drift. */
  verb(c: ChallengeInfo) { return this.word(`do_${c.verb}`).replace(/\s*[!！¡]/g, '') }
  /** What the score counts, as 52in1 writes it beside the number. */
  label(c: ChallengeInfo) { return c.label ? shown(c.label) : this.word(c.kind === 'hold' ? 'seconds' : c.to !== undefined ? 'percentway' : 'done') }
  /** The score as one reads it: "2 / 3 corners", "64% of the way", "43 coins". Nothing where there is only one thing to do. The number comes alone, to be written large, and before and behind it what a language puts there. */
  far(c: ChallengeInfo, score: number, target = c.target): Far | undefined {
    if (c.round) return c.label ? { n: plain(score), pre: '', rest: this.label(c) } : undefined
    if (c.to !== undefined) { const [a, b] = this.word('ofway').split('{far}'); return { n: percent(Math.floor(score) / 100), pre: b === undefined ? '' : a.trim(), rest: (b ?? a).trim() } } if (c.kind === 'most') return { n: plain(score), pre: '', rest: this.label(c) }
    return target === 1 && !c.label ? undefined : { n: plain(score), pre: '', rest: `/ ${plain(target)} ${this.label(c)}` }
  }
  private style() { styles('geco-challenge', units(CSS).replace(/\n+/g, '\n')) }

  /** @internal In one line, for scripts: 2 / 3 corners in 8.1 of 10 s. */
  told(c: Challenge) { const f = this.far(c.o, c.score, c.target); return `${f ? inOne(f) : c.cleared ? 'done' : 'not done'} in ${plain(c.time)} of ${c.seconds} s` }

  // ---- the cue ----
  /** Large over whatever is there: it stays while the scene behind it is built, so that nobody waits and then reads. */
  cue(c: ChallengeInfo) {
    this.uncue(); this.quick = this.last === c.id; this.last = c.id; const { ui } = this.g, S = ui.shell, el = div('ui-cue'), word = div('ui-cue-word'); el.dataset.layer = el.dataset.off = ''; el.setAttribute('role', 'status'); el.append(word, div('ui-cue-goal', ui.rich(c.goal), 'p')); if (c.tip) el.append(div('ui-cue-tip', ui.rich(c.tip), 'p')); ui.el.appendChild(el); ui.el.classList.add('ui-cued') // what was chosen from steps back at once
    const undo = ui.onFit(() => { word.replaceChildren(S.letters(this.word(`do_${c.verb}`), Math.min(ui.w * (ui.tall ? 0.88 : 0.72), 820 * ui.u), Math.min(ui.h * (ui.short ? 0.36 : ui.tall ? 0.2 : 0.3), 190 * ui.u), { rows: 2, align: 'center' }, false).el) })
    this.cued = { el, undo, at: performance.now() }; ui.sound('whoosh', { pitch: 1.25, volume: 0.6 }); ui.later(0.13, () => { if (this.cued?.el === el) ui.sound('hit', { pitch: 0.7, volume: 0.35 }) })
  }
  /** For how many seconds it has been there, or undefined where there is none. */ get shown(): number | undefined { return this.cued && (performance.now() - this.cued.at) / 1000 }
  /** It goes: at once, or up to where the goal stands from now on. */
  uncue(up = false) { const { ui } = this.g, q = this.cued; if (!q) return; this.cued = undefined; q.undo(); ui.el.classList.remove('ui-cued'); if (!up) { q.el.remove(); return } q.el.classList.add('ui-out'); ui.later(0.3, () => q.el.remove()) }

  // ---- the clock and the count ----
  /** Goal, seconds and count at the top. Made before the scene's own display, so that it stands above that. */
  begin(c: Challenge) {
    if (c.o.seconds === Infinity) return // a round without a clock looks as the game always does
    const { g } = this, { ui } = g, { o } = c; ui.el.classList.remove('ui-cued'); const far = this.far(o, 0, c.target), holds = o.kind === 'hold' ? 'ui-holds' : ''; ui.el.querySelectorAll(':scope>:is(.ui-fuse,.ui-hurry)').forEach((e) => e.remove())
    const el = g.hud.html('challenge', `<div class="ui-task ${holds}"><b class="ui-task-time"></b><span class="ui-task-goal">${ui.rich(o.goal)}</span>${far && !holds ? '<span class="ui-task-n"></span>' : ''}</div>`, { at: 'top', plate: false }), fuse = div(`ui-fuse ${holds}`, '<i></i><u></u>'), glow = div(`ui-hurry ${holds}`)
    fuse.dataset.layer = glow.dataset.layer = ''; ui.el.insertBefore(glow, ui.el.firstChild); ui.el.insertBefore(fuse, ui.el.querySelector(':scope>.ui-wipe')); this.bar = { box: el.firstElementChild as HTMLElement, time: el.querySelector('.ui-task-time')!, n: el.querySelector<HTMLElement>('.ui-task-n') ?? undefined, fuse, glow, whole: -1, count: '', late: false }; this.draw(c)
  }
  /** On every frame: only what has changed is written. */
  draw(c: Challenge) {
    const b = this.bar; if (!b) return; const { ui } = this.g, { o } = c, whole = Math.ceil(c.left - 1e-4), k = clamp(c.left / c.seconds), late = c.state === 'run' && whole <= (o.size === 'moment' ? 3 : 10)
    if (b.waits !== (c.state === 'ready')) { b.waits = c.state === 'ready'; b.box.classList.toggle('ui-wait', b.waits); b.fuse.classList.toggle('ui-wait', b.waits) } // the cue leads to them
    if (c.state !== 'over') {
      const [bar, spark] = b.fuse.children as unknown as HTMLElement[]; bar.style.transform = `scaleX(${k.toFixed(4)})`; spark.style.transform = `translateX(${(t.rtl ? -k : k) * ui.w}px)`
      if (whole !== b.whole) {
        b.time.textContent = whole >= 60 && c.seconds > 60 ? span(whole) : num(whole)
        // A moment ticks from its first second on, a longer one towards its end.
        if (c.state === 'run' && whole > 0 && (o.size === 'moment' || late)) { ui.sound('tick', { pitch: late ? 1.5 : 1, volume: late ? 1 : 0.5 }); if (late) { b.glow.animate?.([{ opacity: 0.5 }, { opacity: 0 }], { duration: 780, easing: 'ease-out' }); b.time.animate?.([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 360, easing: 'ease-out' }); this.shake(0.25, 0.07) } } b.whole = whole
      }
      if (late !== b.late) { b.late = late; b.box.classList.toggle('ui-late', late); b.fuse.classList.toggle('ui-late', late) }
    }
    const far = b.n && this.far(o, c.score, c.target), text = far ? `${far.n}|${far.rest}` : ''; if (!far || text === b.count) return
    b.n!.innerHTML = o.kind === 'reach' && o.to === undefined && !o.round ? `${far.n} / ${plain(c.target)}` : `${far.n}${o.kind === 'most' || o.round ? `<small>${esc(far.rest)}</small>` : ''}`; if (b.count && c.state !== 'ready') { b.n!.animate?.([{ transform: 'scale(1.55)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); if (o.kind === 'reach' && !o.of /* whose signs have a sound of their own */ && c.target <= 30) ui.sound('blip', { pitch: 1 + c.score / c.target * 0.6, volume: 0.7 }) } b.count = text
  }
  /** Whoever holds a controller feels it too. */
  private shake(strong: number, seconds: number) { if (!this.g.attract.now) for (const p of this.g.players) if (p.local && !p.bot) p.input.rumble(strong, seconds) }
  /** It is over: green or red for a moment, until the panel comes. */
  close(met: boolean) { const b = this.bar; if (!b) return; this.shake(met ? 0.5 : 0.9, met ? 0.12 : 0.3); b.box.classList.add(met ? 'ui-met' : 'ui-miss'); b.time.innerHTML = this.g.ui.icon(met ? 'check' : 'close'); b.fuse.remove() }
  /** The scene ends, and with it the display. */
  end() { this.bar?.fuse.remove(); this.bar?.glow.remove(); this.bar = undefined }

  /** How far one got, for the panel at the end: the number, a bar with the mark to reach, and beside it what counts of the time and the best so far. */
  result(c: Challenge, chips: { name: string; value: string; fresh?: boolean }[], record = false): HTMLElement {
    const { ui } = this.g, S = ui.shell, { o } = c, most = o.kind === 'most', all = most ? Math.max(c.target * 1.25, c.score) : c.target, far = this.far(o, c.score, c.target)
    const stats = chips.map((x) => `<div class="ui-stat ui-best ${x.fresh ? 'ui-fresh' : ''}"><b>${esc(x.value)}</b><span>${esc(x.name)}</span><i>${x.fresh ? `${ui.icon('star')}${esc(S.word('record'))}` : ''}</i></div>`).join('')
    return div('ui-far-box', `${far ? `<div class="ui-far-n">${esc(far.pre)}<b>${esc(far.n)}</b>${esc(far.rest)}</div><div class="ui-far-bar" style="--c:var(--g-${c.cleared ? 'good' : 'hot'})"><i style="--k:${clamp(c.score / all).toFixed(3)}"></i>${most ? `<u style="--k:${(c.target / all).toFixed(3)}"><b>${esc(plain(c.target))}</b></u>` : ''}</div>` : ''}${record ? `<span class="ui-far-new">${ui.icon('star')}${esc(S.word('record'))}</span>` : ''}${stats ? `<div class="ui-stats">${stats}</div>` : ''}`)
  }
}
