// Screens made of rows: sliders, choices, switches, buttons, keys, words. The settings, the pause menu and a game's own screens are all
// made of these, so all of them work alike with every device.
import type { Game } from '../game'
import type { Player } from '../input/input'
import { bindingHtml } from '../input/glyphs'
import type { Layer } from './nav'
import type { ChoiceOptions, Shell } from './shell'
import type { Ui } from './ui'
import { check, fail, guard, suggest, warn } from '../core/errors'
import { clamp } from '../core/math'
import { div, esc } from './ui'
import { num, percent, sourceOf, t } from './lines'

export interface RowOptions {
  /** Your name for it: what g.ui.sheet gives back when it is chosen, and in menu.settings what g.option reads. Default: the label. */
  id?: string
  /** What stands on it. */
  label?: string
  /** A line under the label, or () => a line about how things stand now. */
  note?: string | ((save: any) => string | undefined)
  icon?: string
  /** A slider: [value, least, most], and a fourth number for the step. Steps are round numbers by default. */
  slide?: [value: number, least: number, most: number, step?: number]
  /** One of several: ['Low', 'High'], [1, 2, 4], or with options: [{ id, label, locked }]. */
  pick?: (string | number | ChoiceOptions)[]
  /** A switch: true for on. */
  toggle?: boolean
  /** The action whose key or button is changed here: 'jump'. */
  keys?: string
  /** Runs when it is chosen. The screen stays; g.menu, g.ask and g.ui.sheet open over it. */
  run?: (g: Game) => any
  /** Words to read, or () => words that change. *word* stands out, [jump] shows the button. With a label that is their heading. On a row with an id or something to do it is the line under the label, as note. */
  text?: string | ((save: any) => string)
  /** What is chosen in pick at first. Default: the first. */
  value?: string | number
  /** Reads the value from your code, again and again while the screen is open: () => T.speed. Without it the row remembers what the player set. */
  get?: (g: Game) => any
  /** Runs at every change: (v) => { T.speed = v }. */
  set?: (value: any, g: Game) => any
  /** Turns the number of a slider into text: (n) => `${n} km/h`. Default: the number, or percent from 0 to 1. */
  format?: (n: number) => string
  /** Shows that it was changed, and puts back with one press what it was at first. */
  reset?: boolean
  /** True while it cannot be used, or better a text that says why: stars < 9 && 'Needs 9 stars'. Or (save) => either. */
  locked?: boolean | string | ((save: any) => boolean | string | undefined)
  /** Return true to leave it out. Gets g.save. */
  hidden?: (save: any) => boolean
  /** Heading for this row and those after it. In menu.settings also 'game', 'sound', 'controls' or 'picture', to stand with the built-in ones. */
  group?: string
  /** Runs when it is lit, to show something in the scene: () => { car.data.look = 'red' }. */
  light?: (g: Game) => void
}
/** Rows as a game writes them: with options, or only words. What is false is left out: [a, stars > 3 && b]. */
export type Rows = (RowOptions | string | false | null | undefined)[]
export interface SheetOptions {
  title?: string
  /** A line under the title. */
  text?: string
  /** What stands on it: words, or with options. False leaves one out. As a function it is asked again after every change: () => [ … ]. */
  rows?: Rows | (() => Rows)
  /** Several pages by name instead: { Engine: [ … ], Paint: () => [ … ] }. Shoulder buttons, Q and E turn them. */
  tabs?: Record<string, Rows | (() => Rows)>
  /** At a side the scene stays clear and moves over, for a garage or a wardrobe; upright it is below. Default 'center'. */
  at?: 'left' | 'center' | 'right'
  /** Can be left without choosing; the result is then null. Default true. */
  cancel?: boolean
  /** The id of the row that is lit at first. */
  start?: string
  /** Only this player, in their part of the screen, while the others play on. */
  player?: Player
  /** The world goes on meanwhile. Default false: the game waits. */
  live?: boolean
  /** How much the scene behind is darkened and blurred: 0 leaves it clear, 1 all but hides it. Default 0.5, with live or at a side 0. */
  veil?: number
}
/** What g.ui.sheet gives: await it for the id of the row that was chosen, or null when they went back. */
export interface OpenSheet extends Promise<string | null> {
  /** Ends it as if they had gone back. */ close(): void
  /** Asks for its rows again and draws them. It does so by itself after every change on it. */ redraw(): void
}

/** A row as the engine keeps it: every short form written out. */
export interface Row extends Omit<RowOptions, 'pick'> { pick?: Choice[]; /** It is in use, in a list of choices. */ on?: boolean; /** The first and largest button. */ main?: boolean; /** What it runs may open screens: a game wrote it, or another part of the engine. */ theirs?: boolean; /** Its name within its list, also when two have the same label. */ key?: string }
interface Choice extends Omit<ChoiceOptions, 'id'> { id: any; label: string }
type Kind = 'slide' | 'pick' | 'toggle' | 'keys' | 'run' | 'words' | 'choice' | 'group'
const VALUES = ['slide', 'pick', 'toggle'] as const, KINDS = [...VALUES, 'keys', 'run'] as const
export const kindOf = (r: Row): Kind => KINDS.find((k) => r[k] !== undefined) ?? (r.text !== undefined && r.id === undefined ? 'words' : r.label !== undefined || r.icon ? 'choice' : 'group')
const nameOf = (r: Row) => r.id ?? (r.label === undefined ? r.keys ?? '' : sourceOf(r.label))
const decimals = (n: number) => { const s = String(Math.abs(n)), e = /e-(\d+)$/.exec(s); return e ? +e[1] : s.split('.')[1]?.length ?? 0 }
/** Steps that suit a range: round numbers, about so many of them, such that the first value can be reached again. */
export function stepOf(value: number, least: number, most: number, many = 20): number {
  const wide = most - least, unit = 10 ** -Math.max(decimals(value), decimals(least), decimals(most)), fits = (s: number) => Math.abs((value - least) / s - Math.round((value - least) / s)) < 1e-6
  for (let e = Math.ceil(Math.log10(wide / many)); e > -9; e--) for (const m of [5, 2, 1]) { const s = +`${m}e${e}`; if (s <= wide / many * 1.0001 && fits(s)) return unit === 1 && wide >= 5 ? Math.max(1, s) : s }
  return unit
}
/** Where a value stands on its slider, 0..1, and back. A factor, such as 0.3 to 3, has 1 near the middle. */
function scale([, least, most]: number[]) {
  const factor = least > 0 && least < 1 && most > 1 && most / least >= 8, a = factor ? Math.log(least) : least, b = factor ? Math.log(most) : most
  return { at: (v: number) => clamp(((factor ? Math.log(Math.max(v, least)) : v) - a) / (b - a)), to: (k: number) => { const v = a + (b - a) * clamp(k); return factor ? Math.exp(v) : v } }
}

/** Writes out the short forms of a list of rows, and stops at one that cannot work. keeps: the engine remembers the value of a row with an id. */
export function rowsOf(g: Game, list: Rows, where: string, keeps = false): Row[] {
  if (!Array.isArray(list)) fail(`${where} should be a list of rows, but is ${JSON.stringify(list)}.`, "Example: [{ label: 'Speed', slide: [5, 1, 9], set: (v) => { T.speed = v } }, { label: 'Start', run: () => start() }].")
  const seen = new Set<string>(); return list.flatMap((x, i): Row[] => {
    if (x === false || x === null || x === undefined) return []; const at = `${where}[${i}]`, r = typeof x === 'string' ? { label: x } : check(x, 'RowOptions', at) as RowOptions; if (typeof r !== 'object') fail(`${at} is ${JSON.stringify(r)}, not a row.`, "Give it options, or only words: 'Drive'.")
    if (r.id !== undefined) { if (seen.has(r.id)) fail(`${where}: two rows have the id "${r.id}".`, 'Give every one its own id.'); seen.add(r.id) }
    const kinds = KINDS.filter((k) => r[k] !== undefined), kind = kinds[0], name = r.label ?? r.id ?? r.keys ?? ''; if (kinds.length > 1) fail(`${at} has ${kinds.join(' and ')}, but a row does one thing.`, 'Make a row for each.')
    if (kind === 'slide') {
      const [value, least, most, step] = r.slide!; if (r.slide!.length < 3 || ![value, least, most, step ?? 1].every((n) => typeof n === 'number' && Number.isFinite(n))) fail(`${at} "${name}": slide is ${JSON.stringify(r.slide)}.`, 'It is [value, least, most], and a fourth number for the step if you like: slide: [5.2, 3, 9].')
      if (!(least < most) || step !== undefined && !(step > 0)) fail(`${at} "${name}": the slider goes from ${least} to ${most}${step === undefined ? '' : ` in steps of ${step}`}.`, 'Write [value, least, most, step], with least below most: slide: [5.2, 3, 9, 0.1].')
      if (value < least || value > most) fail(`${at} "${name}": its value ${value} is not between ${least} and ${most}.`, 'The order is [value, least, most].')
    }
    if (kind === 'keys' && !g.inputs.index.has(r.keys!)) fail(`${at}: the game has no action called "${r.keys}".`, suggest(r.keys!, g.inputs.index.keys()))
    if (!kind && r.label === undefined && r.text === undefined && r.group === undefined) fail(`${at} has nothing on it.`, "Give it a label and what it does: { label: 'Speed', slide: [5, 1, 9], set: (v) => { T.speed = v } }.")
    if (kind && kind !== 'keys' && r.label === undefined && !r.icon) fail(`${at} has ${kind}, but no label.`, `Say what it is: { label: 'Speed', ${kind}: … }.`)
    const pick = r.pick?.map((c): Choice => typeof c === 'object' ? { ...check(c, 'ChoiceOptions', `${at} → pick`), label: c.label ?? String(c.id) } : { id: typeof c === 'string' ? sourceOf(c) : c, label: String(c) })
    if (pick && !pick.length) fail(`${at} "${name}": there is nothing to pick from.`, "Example: pick: ['Low', 'High'].")
    if (pick && r.value !== undefined && !pick.some((c) => c.id === r.value)) fail(`${at} "${name}": value is ${JSON.stringify(r.value)}, which is not one of its choices.`, `Choices: ${pick.map((c) => c.id).join(', ')}.`)
    if (VALUES.some((k) => k === kind) && !r.set && !(keeps && r.id)) warn(`${at} "${name}" can be changed, but nobody hears of it.`, keeps ? `Give it an id and read it with g.option('…'), or set: (v) => { … }.` : 'Say what it changes: set: (v) => { T.speed = v }.')
    return [{ ...r, pick, note: r.note ?? (kind || r.id !== undefined ? r.text : undefined), theirs: true }]
  })
}

/** One row on the screen. */
interface View { r: Row; el: HTMLElement; kind: Kind; /** Writes what has changed. */ draw(): void; /** Room for the longest number, in em. */ wide?: number }
/** How sure a finger has to be that it slides and does not scroll, in pixels. */ const SURE = 7

/** Rows in an element. It keeps them as they are now, and the light on the same one when others come and go. */
export class RowList {
  /** Which of several pages it shows: a value that only the row remembers belongs to its page. */ page = 0
  private views: View[] = []; private parts: HTMLElement[] = []; private wait = 0; private dragging = false; private had = new Map<string, { from: unknown; v: unknown }>(); private said = ''; private run = { dx: 0, n: 0 }
  constructor(readonly S: Shell, readonly box: HTMLElement, readonly o: {
    /** The rows as they are now. */ rows: () => Row[]
    /** One without anything to do was chosen. */ choose?: (id: string) => void
    /** The screen they stand on. */ layer: () => Layer
    /** Draws what is only chosen as large buttons, as in the pause menu. */ buttons?: boolean
    /** Never more than one column. */ narrow?: boolean
    player?: Player
  }) {}
  private get ui(): Ui { return this.S.ui }
  /** The rows that can be lit, in their order. */
  get lights() { return this.views.filter((v) => v.el.dataset.f !== undefined).map((v) => v.el) }

  // ---- values ----
  private first(r: Row) { return r.slide ? r.slide[0] : r.pick ? r.value ?? r.pick[0].id : !!r.toggle }
  private read(r: Row): any { const from = this.first(r), own = this.had.get(r.key!); if (r.get) return guard(`the row "${nameOf(r)}"`, () => this.S.real(() => r.get!(this.S.g))) ?? from; return own && own.from === from ? own.v : from }
  private write(r: Row, v: unknown) { this.had.set(r.key!, { from: this.first(r), v }); const { S } = this; if (r.set) { if (r.theirs) S.within(() => { r.set!(v, S.g) }, `the row "${nameOf(r)}"`); else r.set(v, S.g) } this.sync() }
  private why(r: { locked?: Row['locked'] }) { return this.S.live(r.locked) || false }

  // ---- drawing ----
  /** Brings the screen up to date. Rows of the same kind are only written anew; others are built, and the light stays where it was. */
  sync(all = true) {
    if (!all) { for (const v of this.views) v.draw(); return }
    const rows = this.o.rows().filter((r) => !r.hidden || !guard('a row, hidden', () => r.hidden!(this.S.kept))), said = JSON.stringify(rows.map((r) => [kindOf(r), r.label, r.icon, r.group, r.id, r.keys, r.slide?.slice(1), r.pick?.map((c, i) => [typeof c.id === 'object' ? i : c.id, c.label]), !!r.reset, r.on])), many = new Map<string, number>()
    for (const r of rows) { const name = nameOf(r), n = many.get(name) ?? 0; many.set(name, n + 1); r.key = `${this.page} ${n} ${name}` }
    if (said === this.said) { this.views.forEach((v, i) => { v.r = rows[i]; v.draw() }); return }
    if (this.dragging) { this.sync(false); return }
    this.said = said; const l = this.o.layer(), old = this.views.findIndex((v) => v.el === l.at), was = this.views[old]?.r, top = this.box.scrollTop; this.box.textContent = ''; this.parts = []; let part = this.o.buttons ? this.box : undefined
    this.views = rows.map((r) => { if (!part || r.group !== undefined && !this.o.buttons) { this.parts.push(part = div('ui-section')); if (r.group) part.appendChild(div('ui-group', esc(r.group))) } const v = this.view(r); if (v.kind !== 'group') part.appendChild(v.el); v.draw(); return v }).filter((v) => v.kind !== 'group')
    // Labels begin on one line, and all sliders end on one.
    if (!this.o.buttons && rows.some((r) => r.icon || r.reset)) for (const v of this.views) if (!v.r.icon && v.kind !== 'words') v.el.prepend(div('ui-ic', '', 'span')); this.box.style.setProperty('--vw', `${Math.max(0, ...this.views.map((v) => v.wide ?? 0)).toFixed(2)}em`)
    this.lay(); this.box.scrollTop = top
    if (old < 0) return
    const lit = this.lights, next = this.views.find((v) => v.el.dataset.f !== undefined && v.r.key === was!.key); l.at = null; const to = next?.el ?? lit[Math.min(old, lit.length - 1)]; if (to) this.ui.nav.focus(to, true)
  }
  /** One column, or two where one is too high for the screen and there is room beside it. */
  lay() {
    if (this.o.buttons) { const { box } = this, all = box.parentElement!, high = () => { const a = all.getBoundingClientRect(), t = (all.querySelector('.ui-headline') ?? box).getBoundingClientRect(), b = box.getBoundingClientRect(); return t.top < a.top + 20 * this.ui.u /* lettering is larger than its box */ || b.bottom > a.bottom - 6 }; box.classList.remove('ui-twin'); if (high()) box.classList.add('ui-twin'); return }
    this.split(); this.tuck()
  }
  /** Where a label and what belongs to it do not fit side by side, as with large text or long words, they stand below each other. */
  private tuck() {
    const rows = this.views.filter((v) => v.el.matches('.ui-row')).map((v) => v.el), pad = rows[0] ? parseFloat(getComputedStyle(rows[0]).paddingRight) : 0; for (const el of rows) el.classList.remove('ui-two')
    const tight = rows.filter((el) => { const ic = el.querySelector<HTMLElement>(':scope>.ui-ic'), b = el.querySelector<HTMLElement>(':scope>b')!, box = el.getBoundingClientRect(), ends = [...el.querySelectorAll('.ui-value,.ui-pick,.ui-switch,.ui-k')].map((e) => e.getBoundingClientRect()); return ends.some((e) => t.rtl ? e.left < box.left + pad - 1.5 : e.right > box.right - pad + 1.5) || !!ic && b.offsetTop >= ic.offsetTop + ic.offsetHeight })
    for (const el of tight) el.classList.add('ui-two')
  }
  private split() {
    // What went on in the second column belongs to its group again.
    const { box, ui } = this, parts = this.parts = this.parts.filter((p, i, l) => { if (p.dataset.rest === undefined) return true; l[i - 1].append(...p.querySelectorAll(':scope>:not(.ui-group)')); p.remove(); return false }), panel = box.closest<HTMLElement>('.ui-panel') ?? box, lit = this.o.layer().at
    panel.classList.remove('ui-broad'); box.classList.remove('ui-twin'); box.append(...parts); if (this.o.narrow || ui.tall || this.views.length < 6 || box.scrollHeight <= box.clientHeight + 2) return
    // About the same height on both sides. Where that is far off, a long group is cut and goes on in the second column.
    const size = (p: HTMLElement) => p.childElementCount, all = parts.reduce((n, p) => n + size(p), 0), cols = [div('ui-col'), div('ui-col')]; let k = 0, at = parts.findIndex((p) => (k += size(p)) - size(p) / 2 > all / 2); if (at < 0) at = parts.length
    const left = parts.slice(0, at).reduce((n, p) => n + size(p), 0); if (Math.abs(left - all / 2) > 2 || parts.length === 1) {
      k = 0; const i = parts.findIndex((p) => (k += size(p)) > all / 2), long = parts[i], keep = Math.ceil(all / 2) - (k - size(long)); if (size(long) > 6 && keep > 2 && size(long) - keep > 1) { const rest = div('ui-section'), head = long.querySelector(':scope>.ui-group'); rest.dataset.rest = ''; rest.append(...[...long.children].slice(keep)); if (head) rest.prepend(head.cloneNode(true)); parts.splice(i + 1, 0, rest); at = i + 1 }
    }
    cols[0].append(...parts.slice(0, at)); cols[1].append(...parts.slice(at)); panel.classList.add('ui-broad'); box.classList.add('ui-twin'); box.append(...cols); if (lit?.isConnected) this.ui.nav.focus(lit, true)
  }
  private view(r: Row): View {
    const { ui, S } = this, kind = kindOf(r), v: View = { r, kind, el: div(''), draw: () => {} }
    if (kind === 'group') return v
    if (kind === 'words') { v.el = div('ui-prose'); let was = ''; v.draw = () => { const html = `${v.r.label ? `<b>${esc(v.r.label)}</b>` : ''}<p>${ui.rich(S.live(v.r.text) ?? '', this.o.player)}</p>`; if (html !== was) { v.el.innerHTML = was = html } }; return v }
    const big = this.o.buttons && (kind === 'run' || kind === 'choice'), el = v.el = big ? S.button(r.label ?? '', r.icon, () => {}, r.main ? 'ui-main' : 'ui-minor') : div('ui-row', `${ui.icon(r.icon)}<b>${esc(r.label ?? (r.keys ? S.g.inputs.actions[S.g.inputs.index.get(r.keys)!].label : ''))}</b>`), name = big ? el.querySelector<HTMLElement>('.ui-bt')! : el.querySelector('b')!
    el.dataset.f = ''; el.tabIndex = -1; if (r.id !== undefined) el.dataset.id = r.id; el.setAttribute('role', 'button')
    // The words under the label: how things stand, or why it cannot be used.
    let note: HTMLElement | undefined, said: string | undefined = '', shut: boolean | string = false
    const tell = () => { shut = this.why(v.r); const t = typeof shut === 'string' ? shut : S.live(v.r.note); el.classList.toggle('ui-off', !!shut); if (t !== said) { said = t; if (t && !note) name.append(note = div('', '', 'small')); if (note) { note.innerHTML = t ? ui.rich(t, this.o.player) : ''; note.classList.toggle('ui-hide', !t) } } }
    const act = big ? { draw: () => {}, pick: () => this.go(v.r) } : this.end(v, el)
    v.draw = () => { tell(); act.draw() }
    el.addEventListener('pick', () => { if (shut) ui.nav.refuse(el); else act.pick() })
    if (act.adjust) (el as any)._adjust = (dx: number, _dy: number, again: boolean) => { if (!dx) return false; if (shut) { if (!again) ui.nav.refuse(el); return 'quiet' } return act.adjust!(dx, again) }
    if (act.back) (el as any)._reset = act.back; el.addEventListener('light', () => { const { light } = v.r; if (light) guard(`the row "${nameOf(v.r)}"`, () => S.real(() => light(S.g))) }); return v
  }
  private go(r: Row) { const { S } = this; if (!r.run) this.o.choose?.(nameOf(r)); else { if (r.theirs) S.within(() => r.run!(S.g), `the row "${nameOf(r)}"`); else r.run(S.g); this.sync() } }

  /** What stands at the right end of a row, and what it does. */
  private end(v: View, el: HTMLElement): { draw: () => void; pick: () => void; adjust?: (dx: number, again: boolean) => boolean | 'quiet'; back?: () => boolean } {
    const { ui, S } = this, r0 = v.r, changed = () => !!v.r.reset && this.read(v.r) !== this.first(v.r)
    const undo = r0.reset ? div('ui-undo', ui.icon('restart'), 'button') as HTMLButtonElement : undefined, back = () => { if (!changed()) return false; ui.sound('ui_back'); this.write(v.r, this.first(v.r)); return true }; if (undo) { undo.type = 'button'; undo.tabIndex = -1; undo.setAttribute('aria-label', S.word('undo')); undo.addEventListener('click', (e) => { e.stopPropagation(); back() }) }
    if (undo) el.append(undo); const mark = () => { const c = changed(); if (undo && c !== el.classList.contains('ui-changed')) { el.classList.toggle('ui-changed', c); if (this.o.layer().at === el) S.hints() } }
    if (v.kind === 'slide') {
      const box = div('ui-slide', `<div class="ui-pips">${'<i></i>'.repeat(10)}</div><span class="ui-value"></span>`), pips = box.firstElementChild as HTMLElement, dots = [...pips.children] as HTMLElement[], value = box.lastElementChild as HTMLElement, range = r0.slide!, [, least, most] = range, axis = scale(range as number[])
      const step = range[3] ?? stepOf(range[0], least, most), digits = Math.max(decimals(step), decimals(least)), part = least === 0 && most === 1, text = (n: number) => v.r.format ? String(guard(`the row "${nameOf(r0)}", format`, () => v.r.format!(n))) : part ? percent(n) : num(n, digits)
      const round = (n: number) => +clamp(least + Math.round((n - least) / step) * step, least, most).toFixed(digits + 2), now = () => +this.read(v.r); v.wide = Math.max(...[least, most, range[0]].map((n) => text(n).length)) * 0.6
      const set = (n: number) => { const to = round(n), k = axis.at(to); if (to === now()) return false; this.write(v.r, to); ui.sound('ui_move', { pitch: 0.8 + k * 0.45 }); return true }; let was = ''
      if (r0.reset) { const home = div('ui-norm', '', 'u'); home.style.setProperty('--at', axis.at(range[0]).toFixed(3)); pips.append(home) } // where it stood at first
      const draw = () => { mark(); const n = now(), t = text(n), k = axis.at(n) * 10, key = `${t}|${k.toFixed(2)}`; if (key === was) return; was = key; value.textContent = t; dots.forEach((p, i) => { const f = clamp(k - i); p.classList.toggle('ui-y', f > 0.99); p.style.opacity = f > 0.01 && f <= 0.99 ? String((0.22 + f * 0.7).toFixed(2)) : '' }); el.setAttribute('aria-valuenow', String(n)); el.setAttribute('aria-valuetext', t) }
      el.setAttribute('role', 'slider'); el.setAttribute('aria-valuemin', String(least)); el.setAttribute('aria-valuemax', String(most)); if (r0.label) el.setAttribute('aria-label', r0.label); el.classList.add('ui-slides')
      // A mouse sets it at once. A finger may want to scroll the list: it sets it when it goes sideways, or when it taps.
      let id = -1, x0 = 0, sure = false; const to = (e: PointerEvent) => { const [first, last] = t.rtl ? ['right', 'left'] as const : ['left', 'right'] as const, a = dots[0].getBoundingClientRect()[first], b = dots[9].getBoundingClientRect()[last]; if (!this.why(v.r)) set(axis.to((e.clientX - a) / (b - a))) }, over = () => { id = -1; this.dragging = false; this.sync() }
      pips.addEventListener('pointerdown', (e) => { id = e.pointerId; x0 = e.clientX; sure = e.pointerType === 'mouse'; ui.nav.focus(el, true); if (sure) { this.dragging = true; pips.setPointerCapture?.(id); to(e) } })
      pips.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; if (!sure && Math.abs(e.clientX - x0) > SURE) { sure = this.dragging = true; pips.setPointerCapture?.(id) } if (sure) to(e) })
      pips.addEventListener('pointerup', (e) => { if (e.pointerId === id) { if (!sure) to(e); over() } }); pips.addEventListener('pointercancel', (e) => { if (e.pointerId === id) over() }); pips.addEventListener('click', (e) => e.stopPropagation()); el.append(box)
      // Held, it goes faster and faster.
      return { draw, back, pick: () => {}, adjust: (dx, again) => { const { run } = this; run.n = again && run.dx === dx ? run.n + 1 : 0; run.dx = dx; set(now() + dx * step * (run.n > 16 ? 5 : run.n > 7 ? 2 : 1)); return 'quiet' } }
    }
    if (v.kind === 'pick') {
      const box = div('ui-pick', `<button type="button" tabindex="-1">${ui.icon('chevron_left')}</button><span></span><button type="button" tabindex="-1">${ui.icon('chevron_right')}</button>`), text = box.children[1]; let look: number | undefined, was = ''
      // Something locked can be looked at, with the reason, but what was chosen before stays chosen.
      const at = () => look ?? Math.max(0, v.r.pick!.findIndex((c) => c.id === this.read(v.r))), draw = () => { mark(); const c = v.r.pick![at()], shut = this.why(c), html = `${shut ? ui.icon('lock') : ''}${esc(c.label)}${typeof shut === 'string' ? `<small>${esc(shut)}</small>` : ''}`; if (html !== was) { text.innerHTML = was = html; box.classList.toggle('ui-shut', !!shut) } el.setAttribute('aria-label', `${v.r.label ?? ''}: ${c.label}`) }
      const go = (i: number) => { const n = v.r.pick!.length, c = v.r.pick![look = (i + n) % n]; if (this.why(c)) draw(); else { look = undefined; this.write(v.r, c.id) } }, step = (d: number) => go(at() + d); el.addEventListener('dark', () => { look = undefined; draw() }); box.classList.toggle('ui-one', r0.pick!.length < 2)
      ;[0, 2].forEach((i) => box.children[i].addEventListener('click', (e) => { e.stopPropagation(); ui.nav.focus(el, true); if (this.why(v.r)) { ui.nav.refuse(el); return } ui.sound('ui_move'); step(i - 1) })); el.append(box)
      // Many choices are easier to find in a list.
      return { draw, back, adjust: (dx) => { step(dx); return true }, pick: () => { if (v.r.pick!.length > 6) this.S.choices(v.r.label ?? '', v.r.pick!, this.read(v.r), go); else step(1) } }
    }
    if (v.kind === 'toggle') {
      const box = div('ui-switch', '<span></span><i></i>'); let was: boolean | undefined; el.setAttribute('role', 'switch'); el.append(box); const flip = () => this.write(v.r, !this.read(v.r))
      return { back, pick: flip, adjust: (dx) => { if (!!this.read(v.r) !== dx > 0) flip(); return true }, draw: () => { mark(); const on = !!this.read(v.r); if (on === was) return; was = on; box.firstElementChild!.textContent = S.word(on ? 'on' : 'off'); box.classList.toggle('ui-y', on); el.setAttribute('aria-checked', String(on)) } }
    }
    if (v.kind === 'keys') {
      const chip = div('ui-k'), I = S.g.inputs, slot = () => ui.nav.hand === 'gamepad' ? 'pad' : 'key'; let was = '', waits = false; el.append(chip)
      const draw = () => { const html = waits ? `${esc(S.word('press'))} …` : bindingHtml(I.devices, I.actions[I.index.get(v.r.keys!)!], slot(), this.o.player ?? S.g.player); if (html !== was) chip.innerHTML = was = html }
      return { draw, pick: () => { if (waits) return; waits = true; draw(); void I.rebind(v.r.keys!, slot()).then((ok) => { waits = false; ui.sound(ok ? 'ui_ok' : 'ui_back'); this.sync() }) } }
    }
    if (v.kind === 'run') el.append(div('', ui.icon('chevron_right'), 'span')); else if (r0.on) el.append(div('', ui.icon('check'), 'span'))
    return { draw: () => {}, pick: () => this.go(v.r) }
  }

  // ---- moving ----
  /** Up and down go through all rows in their order, whatever columns they stand in, and round the ends unless the key is held. True when it did something. */
  move(d: number, again: boolean): boolean {
    const l = this.o.layer(), lit = this.lights, i = lit.indexOf(l.at!); if (i < 0 || this.o.buttons && this.box.classList.contains('ui-twin') /* side by side the eye goes by place */) return false
    // Long words between two rows, or after the last, are read first.
    const { box } = this, near = lit[i + d], b = box.getBoundingClientRect(), n = near?.getBoundingClientRect(), left = n ? d > 0 ? n.top - b.bottom : b.top - n.bottom : d > 0 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop
    if (left > (n ? b.height * 0.4 : 40 * this.ui.u)) { box.scrollBy({ top: d * Math.min(left, b.height * 0.6), behavior: 'smooth' }); return true }
    const to = near ?? (again ? undefined : lit[d > 0 ? 0 : lit.length - 1]); if (to && to !== l.at) this.ui.nav.focus(to); return true
  }
  /** All of it anew: the words have changed. */ anew() { this.said = ''; this.sync() }
  /** Values that change by themselves are read a few times a second. */
  frame(dt: number) { if ((this.wait -= dt) > 0) return; this.wait = 0.2; this.sync(false) }
}
