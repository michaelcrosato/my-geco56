// Words and a bar for whatever takes a moment. Two show them: the first page, a program of its own that runs before the rest of the game is here (first.ts), and the curtain between two scenes (loading.ts).
// What they are written on is only HTML: an element with data-load="bar", "words", "more", "percent" or "step" shows that, wherever it stands, and the element around them all has it as --load, 0 to 1.

/** What the event 'geco-loading' on #geco tells a loading screen of your own, as its detail. */
export interface LoadingNews { /** From 1. */ step: number; /** How many steps there are. */ of: number; /** 0..1 of this step. */ part: number; /** 0..1 of everything. It never goes back. */ all: number; /** What is being done now. */ words: string; /** The scene that is being built, once one is. */ scene?: string }
/** One step of the way: what it is called, and its share of the bar. */
export interface Step { words: string; share: number }

const percent = (k: number) => { try { return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'percent' }).format(k) } catch { return Math.round(k * 100) + '%' } }
const scale = (k: number) => `scaleX(${Math.max(0.015, k).toFixed(4)})`
/** How a bar moves that the browser moves by itself: as far each second, or, where nobody knows how long it takes, ever slower. */
export const EVEN = (k: number) => k, SLOWER = (k: number) => 1 - (1 - k) ** 3

export class Board {
  /** 0..1 of everything, and never less than before. */ all = 0; scene?: string
  private done: number[]; private own: Record<number, string> = {}; private more: Record<number, string> = {}; private last = 0; private moving: Animation[] = []; private run?: { from: number; to: number; how: (k: number) => number; at: number; ms: number }
  constructor(readonly el: HTMLElement, readonly steps: Step[], private told: (x: LoadingNews) => void = () => {}) { this.done = steps.map(() => 0); this.say() }
  /** The first step that is not finished. */ get step() { const i = this.done.findIndex((d) => d < 1); return i < 0 ? this.steps.length - 1 : i }
  get words() { return this.own[this.step] ?? this.steps[this.step].words }
  /** So much of a step is done. words: what is being done, if that is more than the name of the step; more: a small addition, such as 7 of 13 MB. */
  set(step: number, part: number, words?: string, more?: string) {
    if (this.done[step] >= 1) return // over, and told: a late word about it must not stop the bar, which the browser may be moving
    if (words !== undefined) this.own[step] = words; if (more !== undefined) this.more[step] = more; this.done[step] = Math.max(this.done[step], Math.min(1, part))
    if (part >= 1 || words !== undefined || performance.now() - this.last > 40) this.say() // hundreds of small files are not told one by one
  }
  /** Other words, told but not drawn: the browser is moving the bar just now, and must not be stopped. */
  note(words: string) { const i = this.step; this.own[i] = words; this.told({ step: i + 1, of: this.steps.length, part: this.done[i], all: this.now, words, scene: this.scene }) }
  /** A step begins, so all before it are over. */
  begin(step: number) { for (let i = 0; i < step; i++) this.done[i] = 1; this.say() }
  private each(name: string, fn: (e: HTMLElement) => void) { this.el.querySelectorAll<HTMLElement>(`[data-load=${name}]`).forEach(fn) }
  private sum(done = this.done) { let n = 0, all = 0; this.steps.forEach((s, i) => { n += s.share * done[i]; all += s.share }); return n / all }
  /** Where the bar stands, also while the browser moves it. */ private get now() { const r = this.run; return r ? r.from + (r.to - r.from) * r.how(Math.max(0, Math.min(1, (performance.now() - r.at) / r.ms))) : this.all }
  private say() {
    const i = this.step, { words } = this, all = this.all = Math.max(this.now, this.sum()), text = (s: string) => (e: HTMLElement) => { if (e.textContent !== s) e.textContent = s }
    if (this.moving.length) { for (const a of this.moving.splice(0)) { try { a.commitStyles?.() } catch { /* it has left the page */ } a.cancel() } this.run = undefined; void this.el.offsetWidth } // on from where the browser had got to
    this.last = performance.now(); this.el.style.setProperty('--load', all.toFixed(4)); this.each('bar', (e) => { e.style.transform = scale(all) }); this.each('words', text(words)); this.each('more', text(this.more[i] ?? '')); this.each('percent', text(percent(all))); this.each('step', text(`${i + 1} / ${this.steps.length}`))
    this.el.querySelectorAll('[role=progressbar]').forEach((e) => { e.setAttribute('aria-valuenow', String(Math.round(all * 100))); e.setAttribute('aria-valuetext', `${words}, ${percent(all)}`) })
    this.told({ step: i + 1, of: this.steps.length, part: this.done[i], all, words, scene: this.scene })
  }
  /** The browser itself moves the bar on, and counts along, as far as `part` of the step that runs: that goes on while a scene is built in one go and nothing else can run. said: what else to say on the way, and at which share of the time. */
  glide(part: number, seconds: number, how = EVEN, delay = 0, said: [number, string][] = []) {
    const i = this.step, from = this.all, to = this.sum(this.done.map((d, k) => k === i ? Math.max(d, part) : d)), at = (k: number) => from + (to - from) * how(k), ms = Math.max(50, seconds * 1000), o: KeyframeAnimationOptions = { duration: ms, delay: delay * 1000, fill: 'forwards' }; if (to <= from) return
    this.run = { from, to, how, at: performance.now() + delay * 1000, ms }; this.each('bar', (e) => { this.moving.push(e.animate(Array.from({ length: 25 }, (_, k) => ({ transform: scale(at(k / 24)) })), o)) })
    const first = Math.round(from * 100), last = Math.round(to * 100), when = [0]; for (let k = 1; k <= 200; k++) while (when.length <= last - first && Math.round(at(k / 200) * 100) >= first + when.length) when.push(k / 200)
    this.each('percent', (e) => { this.roll(e, when.map((_, n) => percent((first + n) / 100)), when, o).style.textAlign = 'right' }); if (said.length) this.each('words', (e) => this.roll(e, [this.words, ...said.map((x) => x[1])], [0, ...said.map((x) => x[0])], o))
  }
  /** Lines stand below each other behind a slit and are pushed up, each at its moment. */
  private roll(e: HTMLElement, lines: string[], when: number[], o: KeyframeAnimationOptions) {
    const slit = document.createElement('span'), all = document.createElement('span'), frames: Keyframe[] = when.map((offset, i) => ({ offset, transform: `translateY(${-i * 1.4}em)`, easing: 'step-end' })); frames.push({ ...frames[frames.length - 1], offset: 1 })
    slit.style.cssText = 'display:inline-block;height:1.4em;overflow:hidden;vertical-align:bottom'; all.style.cssText = 'display:block;will-change:transform'
    lines.forEach((text, i) => { const s = document.createElement('span'); s.style.cssText = 'display:block;height:1.4em;line-height:1.4em;white-space:nowrap'; s.textContent = text; if (i) s.setAttribute('aria-hidden', 'true'); all.append(s) }); slit.append(all); e.replaceChildren(slit); this.moving.push(all.animate(frames, o)); return slit
  }
}
