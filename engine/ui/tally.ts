// Results that count up one after the other, with sounds: the end of a day, a wave, a race, and the panel after a round.
import type { Player } from '../input/input'
import type { Layer } from './nav'
import type { StandingOptions } from './standings'
import type { Ui } from './ui'
import { fail } from '../core/errors'
import { clamp } from '../core/math'
import { cls, div, esc } from './ui'
import { num, shown } from './lines'

export interface ReportRowOptions {
  icon?: string
  label: string
  /** Numbers count up, and so do texts such as '1:23' and '3 / 5'. */
  value?: number | string
  /** Colours it and gives it a sound. 'total' is the big last line. */
  kind?: 'good' | 'warn' | 'bad' | 'total'
}
export interface ReportOptions {
  title: string
  /** A line under the title. */
  text?: string
  /** What there is to tell, in this order: { icon: 'carrot', label: 'Carrots sold', value: 12, kind: 'good' }. */
  rows?: ReportRowOptions[]
  /** Who stands where after this round, with faces, places and what has changed: g.players, or a list of { name, score, text, color, portrait }. */
  scores?: (Player | StandingOptions)[]
  /** The button that goes on. Default 'Continue'. */
  next?: string
  /** A second button, and Escape, that take it back: 'Get up'. The report then gives false. Without it every way out goes on. */
  back?: string
  /** The rules go on meanwhile. Default false: the game waits. */
  live?: boolean
  /** How much the scene behind is darkened: 0 leaves it clear, 1 all but hides it. Default 0.3. */
  veil?: number
  /** Only for this player, in their part of the screen. */
  player?: Player
}

interface Part { row: HTMLElement; el?: HTMLElement; to: number; from: string; write: (v: number) => string; seconds: number; kind?: string }
const plain = (v: number) => num(Math.round(v * 10) / 10).replace('-', '−')
/** Takes a value apart into a number that can be counted and the words around it. */
function parts(v: number | string | undefined): { to: number; write: (v: number) => string } {
  if (typeof v === 'number') { const whole = Number.isInteger(v); return { to: v, write: (x) => plain(whole ? Math.round(x) : x) } }
  const s = String(v ?? ''), clock = /^(\d+):(\d\d)(\.\d+)?$/.exec(s); if (clock) { const n = clock[3] ? clock[3].length - 1 : 0, wide = n ? 3 + n : 2; return { to: +clock[1] * 60 + +clock[2] + +(clock[3] ?? 0), write: (x) => { const t = Math.round(x * 10 ** n) / 10 ** n; return `${Math.floor(t / 60)}:${(t % 60).toFixed(n).padStart(wide, '0')}` } } }
  const m = /^([^\d]{0,2})(\d+)(?![\d.,:])([^]*)$/.exec(s); return m ? { to: +m[2], write: (x) => `${m[1]}${Math.round(x)}${m[3]}` } : { to: 0, write: () => s }
}
/** Lets rows appear and count, one after the other. */
export class Tally {
  private list: Part[] = []; private at = 0; private t: number; private tock = 0
  constructor(readonly ui: Ui, wait = 0.35) { this.t = -wait }
  /** row appears when its turn has come, and the number in el counts up. */
  add(row: HTMLElement, el: HTMLElement | undefined, value: number | string | undefined, kind?: string) {
    const { to, write } = parts(value), last = String(typeof value === 'number' ? write(value) : value ?? ''); if (el) { el.textContent = to ? write(0) : last }
    row.classList.add('ui-wait'); this.list.push({ row, el, to, from: last, write, kind, seconds: to ? clamp(0.18 + Math.log10(1 + Math.abs(to)) * 0.2, 0.2, kind === 'total' ? 0.9 : 0.55) : 0.16 })
  }
  get done() { return this.at >= this.list.length }
  /** Everything at once, for whoever cannot wait. */
  finish() { for (; this.at < this.list.length; this.at++) { const p = this.list[this.at]; p.row.classList.remove('ui-wait'); if (p.el) p.el.textContent = p.from } }
  frame(dt: number) {
    // A long step, as when time stands still for a script, may take several rows.
    for (dt *= Math.max(1, this.list.length / 7); dt > 0 && !this.done;) { const p = this.list[this.at], step = Math.min(dt, p.seconds - this.t + 1e-3); this.step(p, step); dt -= step }
  }
  private step(p: Part, dt: number) {
    const was = this.t; this.t += dt; if (this.t < 0) return
    if (was <= 0) { p.row.classList.remove('ui-wait'); if (!p.to) this.ui.sound('ui_move') }
    const k = clamp(this.t / p.seconds); if (p.to && p.el) { const s = k < 1 ? p.write(p.to * (1 - (1 - k) ** 2)) : p.from; if (s !== p.el.textContent) { p.el.textContent = s; if ((this.tock -= dt) <= 0) { this.tock = 0.05; this.ui.sound('tick', { pitch: 0.9 + k * 0.6, volume: 0.5 }) } } }
    if (k < 1) return
    p.row.classList.add('ui-hop'); if (p.kind === 'total') this.ui.sound('ui_ok'); else if (p.kind === 'bad') this.ui.sound('ui_back'); else if (p.kind === 'good') this.ui.sound('coin', { pitch: 1 + Math.min(this.at, 8) * 0.06 })
    this.at++; this.t = -0.09
  }
}

/** g.report */
export function report(ui: Ui, o: ReportOptions, then: (on: boolean) => void): () => void {
  const odd = o?.scores && !o.rows ? -1 : Array.isArray(o?.rows) ? o.rows.findIndex((r) => !r || typeof r !== 'object' || Array.isArray(r)) : -2
  if (odd > -1 || odd < -1) fail(odd < 0 ? 'g.report() has no rows.' : `g.report() → rows[${odd}] is ${JSON.stringify(o.rows![odd])}, not a row.`, "Example: await g.report({ title: 'Spring 3', rows: [{ icon: 'carrot', label: 'Carrots sold', value: 12 }, { icon: 'coin', label: 'Earned', value: 140, kind: 'total' }], next: 'Good morning' }).")
  const { g } = ui, S = ui.shell, el = div(`ui-screen ui-reportscreen ${o.live ? 'ui-live' : ''}`), veil = div('ui-veil'), head = div('ui-headline'), body = div('ui-panel ui-report'), list = div('ui-body'), tally = new Tally(ui); let open = true
  veil.style.setProperty('--v', String(clamp(o.veil ?? 0.3))); el.dataset.layer = ''; const part = ui.boxes.part(el, o.player)
  const rows = o.rows ?? [], ranks = o.scores?.length ? div('') : undefined, table = ranks && ui.standings.list(ranks, o.scores!, 'g.report')
  for (const r of rows) { const p = r.icon ? undefined : g.players.length > 1 && g.players.find((x) => x.name === r.label), row = div(`ui-line ${cls(r.kind)}`, `${p ? '<span class="ui-face"></span>' : ui.icon(r.icon) || '<span class="ui-ic"></span>'}<span>${ui.rich(r.label, o.player)}</span><b></b>`); list.appendChild(row); if (p) ui.face(row.firstElementChild as HTMLElement, p); tally.add(row, row.lastElementChild as HTMLElement, r.value, r.kind) }
  if (!rows.some((r) => r.icon)) list.classList.add('ui-bare')
  const next = S.button(o.next ?? S.word('goon'), 'next', () => goes(), 'ui-lead'); if (o.text) body.appendChild(div('ui-txt', ui.rich(o.text, o.player), 'p')); if (ranks) { ranks.classList.add('ui-in'); body.appendChild(ranks); body.classList.add('ui-ranks') } if (rows.length) body.append(list); const foot = o.back ? div('ui-btns') : undefined; if (foot) foot.append(S.button(o.back!, 'back', () => close(false), 'ui-minor ui-ready'), next); el.append(veil, head, body, foot ?? next)
  const undo = ui.onFit(() => { const w = part ? part[2] : ui.w, h = part ? part[3] : ui.h; head.innerHTML = ''; head.appendChild(S.letters(o.title, Math.min(w * 0.8, 620 * ui.u), Math.min(h * (ui.short ? 0.15 : 0.18), 96 * ui.u), { rows: 1, align: 'center' }).el); table?.fit() })
  const go = !o.live && !o.player && !S.online ? ui.hold() : undefined
  const close = (on = true) => { if (!open) return; open = false; undo(); ui.boxes.reports.delete(run); ui.nav.close(layer); go?.(); el.classList.add('ui-out'); ui.later(0.16, () => el.remove()); then(on) }
  // Any press that is not on the button hurries the counting along, or goes on. solve: so does the computer, which would not know which of two buttons it wants.
  const goes = () => { if (tally.done) close(); else tally.finish() }, layer: Layer & { solve?(): void } = { el, at: null, player: o.player, picks: true, back: () => { if (o.back) close(false); else goes() }, ...(o.back && { solve: goes }), hints: () => [['$ok', shown(o.next ?? S.word('goon'))], ...(o.back ? [['$back', shown(o.back)] as [string, string]] : [])], press: (m) => { if (table?.scroll(m)) return true; if ((m === 'up' || m === 'down') && list.scrollHeight > list.clientHeight + 4) { list.scrollBy({ top: m === 'up' ? -90 : 90, behavior: 'smooth' }); return true } if (m === 'other') { goes(); return true } } }
  const run = (dt: number) => { const was = tally.done; tally.frame(g.tool.hold && g.paused ? dt * 5 : dt); if (!was) list.scrollTop = 1e5 * +(list.querySelectorAll('.ui-wait').length < rows.length - 5); if (!was && tally.done) next.classList.add('ui-ready') }
  ui.boxes.reports.add(run); ui.put(el); table?.fit(); table?.slide(); if (!rows.length) next.classList.add('ui-ready'); ui.flow(el); ui.nav.open(layer, next); S.hints(); return close
}
