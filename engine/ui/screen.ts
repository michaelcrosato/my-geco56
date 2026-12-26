// Screens all of a game's own: its HTML and its look. Every device goes through them, they lie over each other like ours, and nothing of them has to be cleared away.
import type { Player } from '../input/input'
import { check, fail, guard, report, suggest, warn } from '../core/errors'
import type { Layer, OverOptions } from './nav'
import { div, type Ui } from './ui'

export interface ScreenOptions extends Pick<OverOptions, 'start' | 'player' | 'press' | 'quiet'> {
  /** What its buttons, sliders and choices do, by the name in data-do: { play: () => g.go('play'), music: (v) => { g.settings.music = +v } } for <button data-do="play"> and <input type="range" data-do="music">. The value is that of the field, or what stands in value="…" of a button. A button that is not named here closes the screen, and its name is the answer. */
  do?: Record<string, (value: string, el: HTMLElement) => unknown>
  /** Its class, for your CSS: then all of its look is yours, on the whole display. Without one it looks like the engine's menus. */
  class?: string
  /** It is the title of the game: nobody goes back from it, the scene lives on behind it, and after ten quiet seconds the clips of attract mode begin. */
  title?: boolean
  /** False: only its buttons lead out of it. Default: Escape, Start and the right button of a controller close it, and the answer is null. */
  back?: false
  /** The game goes on behind it. Default: it waits, but not behind a title. */
  live?: boolean
  /** Your screen below stays in sight: for a small question over it. */
  over?: boolean
  /** Runs each time it has been written, also when the language changes: draw your canvas, fill your lists. */
  fill?: (el: HTMLElement) => void
}
/** What g.ui.screen gives: await it for the name of the button that closed it, or null when they went back. */
export interface OpenScreen extends Promise<string | null> {
  /** The element your HTML is in. */ readonly el: HTMLElement
  /** Takes it away, as if they had gone back. */ close(): void
  /** Writes it anew, where the HTML is a function: () => `…`. What was lit stays lit. */ redraw(): void
}

const isField = (e: Element): e is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => e instanceof HTMLSelectElement || e instanceof HTMLTextAreaElement || e instanceof HTMLInputElement && !/^(button|submit|reset|image)$/.test(e.type)
const valueOf = (e: HTMLElement) => e instanceof HTMLInputElement && /^(checkbox|radio)$/.test(e.type) ? e.checked ? 'on' : '' : isField(e) || e instanceof HTMLButtonElement ? e.value : e.getAttribute('value') ?? ''

export function screen(ui: Ui, html: string | (() => string), o: ScreenOptions = {}): OpenScreen {
  const where = 'g.ui.screen()', { g, nav, shell } = ui; check(o, 'ScreenOptions', where)
  if (typeof html !== 'string' && typeof html !== 'function') fail(`${where} needs your HTML first.`, "Example: const what = await g.ui.screen('<h1>Paused</h1><button data-do=\"on\">Go on</button><button data-do=\"out\">To the title</button>').")
  if (g.demo && !shell.acting) return Object.assign(shell.nobody(where), { el: div(''), close: () => {}, redraw: () => {} })
  const el = div(o.class ?? 'ui-screen'), can = o.back !== false && !o.title, below = nav.layers.at(-1), under = o.over ? undefined : ui.under(undefined, o.player); let tell!: (id: string | null) => void, heard = false, open = true
  const answer = new Promise<string | null>((r) => { tell = r })
  const write = () => {
    el.innerHTML = (o.class ? '' : '<div class="ui-veil"></div>') + (typeof html === 'function' ? html() : html)
    for (const e of el.querySelectorAll<HTMLElement>('[data-do]')) if (!e.matches('button,a[href],input,select,textarea')) { e.tabIndex = 0; e.setAttribute('role', 'button') }
    if (!o.class) for (const [i, b] of [...el.querySelectorAll('button:not([class])')].entries()) b.className = i ? 'ui-btn' : 'ui-btn ui-main'
    if (o.fill) guard(`${where}, fill`, () => o.fill!(el))
  }
  el.dataset.layer = ''; ui.boxes.part(el, o.player); ui.put(el); write()
  if (typeof o.start === 'string' && !el.querySelector(o.start)) { el.remove(); fail(`${where}: nothing in it matches start: '${o.start}'.`, 'Give a selector of something in your HTML, such as [data-do=play].') }
  // On a title the scene lives on, also behind what is opened from it; elsewhere the world waits, as it does for the engine's menus.
  const go = !o.title && !o.live && !o.player && !shell.online && g.config.waits !== false && !nav.layers.some((l) => l.home) ? ui.hold() : undefined
  const shut = () => { if (!open) return false; open = false; nav.close(layer); under?.classList.remove('ui-under'); go?.(); return true }
  const end = (id: string | null) => { if (shut()) ui.boxes.answer(() => tell(id)) }
  const act = (e: HTMLElement) => {
    const name = e.dataset.do!, fn = o.do && Object.hasOwn(o.do, name) ? o.do[name] : undefined, at = `the ${isField(e) ? 'field' : 'button'} data-do="${name}"`
    if (fn) { const r = guard(at, () => fn(valueOf(e), e)); (r as Promise<unknown> | undefined)?.then?.(undefined, (x: unknown) => report(x, at)); return }
    if (name === 'back' && can) { end(null); return }
    if (isField(e) || !heard && name !== 'back') warn(`${at[0].toUpperCase()}${at.slice(1)} of a screen has nothing to do.`, `${o.do ? `${suggest(name, Object.keys(o.do))} ` : ''}Say what it does, do: { ${/^\w+$/.test(name) ? name : `'${name}'`}: (value) => … }${isField(e) ? '.' : ', or await the screen: const what = await g.ui.screen(…).'}`)
    if (!isField(e)) end(name)
  }
  const hit = (e: Event, field: boolean) => { const b = (e.target as Element).closest<HTMLElement>('[data-do]'); if (!b || !el.contains(b) || isField(b) !== field) return; if (b.localName === 'a') e.preventDefault(); if (!(b as HTMLButtonElement).disabled && nav.active().includes(layer)) act(b) }
  el.addEventListener('click', (e) => hit(e, false)); el.addEventListener('input', (e) => hit(e, true))
  const redraw = () => { if (!open) return; const all = nav.items(layer), i = layer.at ? all.indexOf(layer.at) : -1, had = layer.at?.dataset.do; write(); const now = nav.items(layer), next = (had !== undefined && now[i]?.dataset.do !== had ? now.find((e) => e.dataset.do === had) : undefined) ?? now[Math.max(0, i)]; if (next) nav.focus(next, true) }
  const layer: Layer = nav.own(el, { ...o, ...(can ? { back: () => end(null) } : { back: undefined }) }, { home: o.title, full: !o.live && !o.over, redraw: typeof html === 'function' ? redraw : undefined, gone: () => el.remove() })
  under?.classList.add('ui-under'); if (!can && !o.title && !nav.items(layer).length) warn(`${where}: there is no way out of this screen.`, 'Put a button into it, <button data-do="on">Go on</button>, or leave back: false out.')
  if (o.title && below) warn(`${where}: a title was opened over another screen.`, 'Open it first, when the scene begins, and close what was there before.')
  // Not a promise itself but as good as one: await asks a real one without calling its then, and nobody would know whether the answer is waited for.
  const ask = <T>(p: () => T) => { heard = true; return p() }
  return { el, redraw, close: () => end(null), then: (a, b) => ask(() => answer.then(a, b)), catch: (f) => ask(() => answer.catch(f)), finally: (f) => ask(() => answer.finally(f)), [Symbol.toStringTag]: 'Promise' }
}
