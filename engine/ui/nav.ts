// Moving through menus with anything: arrow keys, WASD, controllers, a mouse or a finger. The engine's own screens, and any HTML of a game.
import type { MenuKey } from '../input/menu'
import type { Player } from '../input/input'
import type { Ui } from './ui'
import { Ears } from '../input/devices'
import { check, fail, guard } from '../core/errors'
import { t } from './lines'

export type Move = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'start' | 'prev' | 'next' | 'other'
export type Hand = 'keyboard' | 'gamepad' | 'touch' | 'mouse'
/** Where a press came from. id is 'keys', 'keys:left', 'keys:right', 'pad:0', 'touch' or 'touch:2', as the input module names them. */
export interface From { hand: Hand; id: string; /** The key, where it means nothing in menus. 'alt' is the button for a second choice: X. */ key?: string }
export interface OverOptions {
  /** What Back does: Escape, the right button of a controller. Without it that opens the pause menu, as in play. */
  back?: () => void
  /** What is lit at first: an element in it, or a selector. Default: the first button. */
  start?: HTMLElement | string
  /** Only this player moves it, while the others play on. */
  player?: Player
  /** Hears every press first: 'up' 'down' 'left' 'right' 'ok' 'back' 'start' 'prev' 'next' 'alt', who pressed it and on what: 'keys', 'pad:0', 'touch'. Return true to keep it. */
  press?: (key: MenuKey, player: Player | undefined, device: string) => boolean | void
  /** True: none of the engine's sounds. */
  quiet?: boolean
}
/** One open screen, or one player's part of it. */
export interface Layer {
  el: HTMLElement
  /** The thing that is lit. */ at: HTMLElement | null
  /** Only this player's devices move it. */ player?: Player
  /** What Back does. Without it Back does nothing. */ back?: () => void
  /** Hears every press first. Return true to keep it. again: the key is only held. */ press?: (m: Move, from: From, p?: Player, again?: boolean) => boolean | void
  /** HTML of a game: every button, link and field in it can be lit, and is clicked. */ any?: boolean
  /** Hears what nobody had a use for. */ rest?: (m: Move, from: From, p?: Player) => void
  /** Makes no sounds. */ quiet?: boolean
  /** It lies on top again. */ wake?: () => void
  /** Runs on every frame while it is open. */ frame?: (dt: number) => void
  /** Draws it again with the words as they are now. */ redraw?: () => void
  /** When it goes, however it goes. */ undo?: () => void
  /** Does not take the players' buttons away from the game. */ loose?: boolean
  /** Can be interrupted by the pause menu. */ light?: boolean
  /** The interface's own: the pause menu and all that is opened from it, which lie over what the game opens. */ own?: boolean
  /** Hears any key, click or controller button while the game has them too: lines spoken in a cutscene. Goes with loose. */ ears?: () => void
  /** Left and right are those of the picture in it, whichever way one reads: a ring of choices, a map. */ eye?: boolean
  /** Chosen from by scripts that press actions. */ picks?: boolean
  /** Seconds in which nothing can be chosen yet. */ calm?: number
  /** What its buttons do, for the line below it, where that is more than choose and back: [['$ok', 'Set a mark']]. */ hints?: () => [key: string, word: string][]
  /** Takes it away without an answer: the life it belongs to is over. */ drop?: () => void
  /** @internal ends the input module's menu */ stop?: () => void
  /** @internal the step it was opened on */ born?: number
  /** The title of a game that made its own: left alone, clips begin. */ home?: boolean
  /** Takes the place of the display, which steps back. */ full?: boolean
}
const DIR: Partial<Record<Move, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const AROUND: Partial<Record<Move, Move>> = { left: 'right', right: 'left', prev: 'next', next: 'prev' }
/** What can be used on a page that is not the engine's. */
const FIELDS = '[data-f],[data-do],button,a[href],input,select,textarea,[role=button],[tabindex]'

/** Moves through menus: g.ui.nav. */
export class MenuNav {
  /** @internal */ readonly layers: Layer[] = []
  /** The kind of device used last: 'keyboard', 'gamepad', 'touch' or 'mouse'. */
  hand: Hand
  /** @internal the last press: who is in the lobby first */ from: From = { hand: 'keyboard', id: 'keys' }
  private mx = -1; private my = -1; private buttons = -1; /** Hears the page while something is open, and only then. */ private page = new Ears()
  constructor(/** @internal */ readonly ui: Ui) {
    this.hand = ui.touch ? 'touch' : 'keyboard'
    // "Press anything": keys that mean nothing in menus. And while someone types, Enter and Escape still work.
    this.page.add(window, 'keydown', (e: KeyboardEvent) => {
      if (!this.top || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (this.top.ears && e.code !== 'Escape') { this.top.ears(); return }
      if (e.defaultPrevented) return
      const from: From = { hand: 'keyboard', id: 'keys', key: e.code }, field = (e.target as Element)?.closest?.<HTMLElement>('input,textarea')
      if (field) { if (e.key === 'Escape') this.press('back', from); else if (e.key === 'Enter' && field.tagName === 'INPUT') { if (!this.top.any) e.preventDefault() /* a form of the game's own is sent */; field.dispatchEvent(new CustomEvent('pick')) } } else if (/^(Key|Digit|Numpad\d)/.test(e.code)) this.press('other', from)
    }, { capture: true })
    this.page.add(window, 'pointerdown', () => this.top?.ears?.(), { capture: true })
    const root = ui.el; this.hear(root)
    // A form that is sent has the browser load the page anew, and the round with it. Whoever listens hears of it all the same, and one with an address of its own goes there.
    addEventListener('submit', (e) => { const f = e.target as HTMLFormElement; if (!f.hasAttribute('action') && f.getAttribute('method') !== 'dialog') e.preventDefault() })
    // Someone speaks: a tap or click anywhere reads on, not only on the box.
    ui.g.root.addEventListener('pointerdown', (e) => {
      const t = e.target as Element; if (!e.isPrimary || e.button > 0 || !this.top?.light || this.top.ears || t.closest?.('[data-f],.ui-pause,.ui-box,.ui-screen')) return
      const r = root.getBoundingClientRect(), l = this.active().find((x) => { if (!x.player || !x.light) return !!x.light; const [vx, vy, vw, vh] = ui.g.render.rects()[Math.min(x.player.view, ui.g.render.rigs.length - 1)], px = e.clientX - r.left, py = r.height - (e.clientY - r.top); return px >= vx && px < vx + vw && py >= vy && py < vy + vh })
      if (l) { const mouse = e.pointerType === 'mouse'; this.use(mouse ? 'mouse' : 'touch'); l.press?.('other', { hand: this.hand, id: mouse ? 'keys' : 'touch' }, l.player) }
    })
  }
  /** Clicks, fingers and a mouse that moves over something, in an element. */
  private hear(root: HTMLElement) {
    if (this.heard.has(root)) return; this.heard.add(root)
    root.addEventListener('click', (e) => {
      const t = e.target as Element, el = t.closest?.<HTMLElement>('[data-f]'), l = this.layerOf(t); if (!l && el?.closest('.ui-html') && !this.top) this.activate(el); if (!l || l.any || l.ears || !this.active().includes(l) || (l.calm! > 0 && e.isTrusted)) return
      if (el) { this.focus(el, true); this.activate(el) } else l.press?.('other', { hand: this.hand, id: this.hand === 'touch' ? 'touch' : 'keys' })
    })
    // HTML of a game: lit and heard before its own listeners run, which may take it away.
    root.addEventListener('click', (e) => { const t = e.target as Element, l = this.layerOf(t), el = l?.any && this.active().includes(l) && this.items(l).find((x) => x.contains(t)); if (el) { this.focus(el, true); this.activate(el, true) } }, true)
    root.addEventListener('pointerdown', (e) => { const mouse = e.pointerType === 'mouse'; this.use(mouse ? 'mouse' : 'touch'); this.from = mouse ? { hand: 'mouse', id: 'keys' } : { hand: 'touch', id: 'touch' } }, true)
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || (Math.abs(e.clientX - this.mx) < 2 && Math.abs(e.clientY - this.my) < 2)) return
      this.mx = e.clientX; this.my = e.clientY; this.use('mouse')
      const t = e.target as Element, l = this.layerOf(t), el = l?.any ? this.items(l).find((x) => x.contains(t)) : t.closest?.<HTMLElement>('[data-f]'); if (el && l && this.active().includes(l) && l.at !== el) this.focus(el)
    })
  }
  private heard = new WeakSet<HTMLElement>()
  /**
   * Moves through HTML of your own with every device, as through the engine's menus: its buttons, links and fields are lit one after the other
   * (class ui-on) by arrows, W A S D, sticks and direction pads, pressed by Enter, Space and the bottom button, and left and right move a range or
   * a select. An element with data-f can be lit as well and gets a 'pick' event. Meanwhile the game hears no controls; g.paused is yours.
   * Gives a function that ends it: const close = g.ui.nav.over(el, { back: () => { close(); el.remove() } }).
   */
  over(el: HTMLElement, o: OverOptions = {}): () => void {
    if (!(el instanceof HTMLElement)) fail('g.ui.nav.over() needs an element of the page.', "Example: const el = g.ui.el.appendChild(document.createElement('div')); el.innerHTML = '<button>Start</button>'; const close = g.ui.nav.over(el).")
    check(o, 'OverOptions', 'g.ui.nav.over'); if (!el.isConnected) fail('g.ui.nav.over(): the element is not on the page yet.', 'Add it first: g.ui.el.append(el).')
    if (typeof o.start === 'string' && !el.querySelector(o.start)) fail(`g.ui.nav.over(): nothing in it matches start: '${o.start}'.`, 'Give a selector of something in it, such as #play.')
    const layer = this.own(el, o, {}); return () => this.close(layer)
  }
  /** @internal Opens HTML of a game as a layer of its own. gone: runs when it goes, however it goes. */
  own(el: HTMLElement, o: OverOptions, { gone, ...more }: Partial<Layer> & { gone?: () => void }): Layer {
    const layer: Layer = { el, at: null, any: true, quiet: o.quiet, player: o.player, back: o.back, own: this.ui.shell.inside, press: o.press && ((m, from, p) => m === 'other' && from.key !== 'alt' ? false : guard('g.ui.nav.over press', () => o.press!(m === 'other' ? 'alt' : m, p, from.id))), ...more }
    this.lay(layer); const { undo } = layer; if (gone) layer.undo = () => { undo?.(); gone() }; return this.open(layer, typeof o.start === 'string' ? el.querySelector<HTMLElement>(o.start) : o.start)
  }
  /** HTML of a game becomes a screen. What was opened from the pause menu is seen over it. */
  private lay(l: Layer) { const { classList: C } = l.el; if (!this.ui.el.contains(l.el)) this.hear(l.el); C.add('ui-over'); C.toggle('ui-inside', !!l.own); l.undo = () => C.remove('ui-over', 'ui-inside') }
  /** @internal g.inputs.menu with inside: fn hears what the buttons in there have no use for. */
  rest(el: HTMLElement, player: Player | undefined, fn: (key: MenuKey, p: Player | undefined, device: string, again: boolean) => void): () => void {
    const layer: Layer = { el, at: null, any: true, quiet: true, player, own: this.ui.shell.inside, rest: (m, from, p) => { if (m !== 'other' || from.key === 'alt') fn(m === 'other' ? 'alt' : m, p, from.id, false) } }; this.lay(layer); this.open(layer); return () => this.close(layer)
  }
  /** @internal The buttons of a page that has no screen of ours, for controllers. */
  stray(m: Move) { const d = DIR[m], l = this.bare ??= { el: this.ui.g.root, at: null, any: true }; if (!d && m !== 'ok') return; if (!l.at?.isConnected || !this.items(l).includes(l.at)) { const e = this.items(l)[0]; if (e) this.lit(l, e) } else if (!d) l.at.click(); else if (!this.turn(l.at, d[0])) this.move(l, d[0], d[1], false) }
  private bare?: Layer
  /** @internal */ get top(): Layer | undefined { return this.layers[this.layers.length - 1] }
  /** @internal The layers that listen now: the top one, or all the players' own ones when several choose at once. */
  active(): Layer[] { const t = this.top; if (!t) return []; if (!t.player) return [t]; const out: Layer[] = []; for (let i = this.layers.length - 1; i >= 0 && this.layers[i].player; i--) out.push(this.layers[i]); return out }
  private layerOf(el: Element) { for (let i = this.layers.length - 1; i >= 0; i--) if (this.layers[i].el.contains(el)) return this.layers[i] }
  /** @internal */ use(h: Hand) { if (h !== this.hand) { this.hand = h; this.ui.el.dataset.hand = h; if (h !== 'touch') this.top?.at?.classList.add('ui-on'); this.ui.shell.hints() } }

  /** @internal */ open(layer: Layer, first?: HTMLElement | null) {
    layer.own ||= this.ui.shell.inside; const p = this.ui.shell.pausing?.layer, i = p && !layer.own ? this.layers.indexOf(p) : -1; if (i >= 0) this.layers.splice(i, 0, layer); else this.layers.push(layer); this.page.set(true); this.ui.shell.under(); layer.born = this.ui.g.clock.tick
    if (!layer.loose) layer.stop = (this.ui.g.inputs as any).menu?.((key: string, p: Player | undefined, device: any, again = false) => { const id = String(device?.id ?? 'keys'); this.press(key === 'alt' ? 'other' : key as Move, { id, hand: id.startsWith('pad') ? 'gamepad' : id === 'touch' ? 'touch' : 'keyboard', ...(key === 'alt' ? { key } : {}) }, again, p) }, { player: layer.player })
    // Under a finger nothing is lit before it is touched.
    this.ui.gate(); const el = first ?? layer.el.querySelector<HTMLElement>('[data-first]') ?? this.items(layer)[0]; if (el) this.lit(layer, el, true, this.hand === 'touch' && !layer.player); return layer
  }
  /** @internal The game goes on beside an open screen and keeps its buttons, or stops for it again. */
  share(layer: Layer, on: boolean) {
    layer.loose = on; layer.stop?.(); layer.stop = this.ui.g.inputs.devices.menus.add({ player: layer.player, beside: on, fn: (key, p, device, again) => this.press(key === 'alt' ? 'other' : key, { id: device.id, hand: device.kind === 'gamepad' ? 'gamepad' : 'keyboard', ...(key === 'alt' ? { key } : {}) }, again, p) }); this.ui.gate(); this.ui.shell.hints()
  }
  /** @internal */ close(layer: Layer) {
    const i = this.layers.indexOf(layer); if (i < 0) return; const was = this.top === layer; this.layers.splice(i, 1); this.page.set(this.layers.length > 0); this.ui.shell.under(); layer.stop?.(); layer.undo?.(); if (layer.any) layer.at?.classList.remove('ui-on'); this.ui.gate()
    const t = this.top; if (t?.at && !t.at.isConnected) t.at = this.items(t)[0] ?? null; if (was) t?.wake?.(); this.ui.shell.hints()
  }
  /** @internal The scene ends, and everything that lay over it. */
  clear() { for (const l of this.layers.splice(0)) l.undo?.(); this.page.set(false) }
  /** @internal */ items(l: Layer) {
    const all = [...l.el.querySelectorAll<HTMLElement>(l.any ? FIELDS : '[data-f]')].filter((e) => e.getClientRects().length > 0)
    return l.any ? all.filter((e) => !(e as HTMLButtonElement).disabled && (e.dataset.f !== undefined || e.tabIndex >= 0 || e.getAttribute('tabindex') === null) && getComputedStyle(e).visibility !== 'hidden') : all
  }

  /** Lights something in an open menu, or in HTML given to over. */
  focus(el: HTMLElement, quiet = false) { const l = this.layerOf(el); if (l) this.lit(l, el, quiet) }
  /** dim: it is where the next step begins, but does not show it. */
  private lit(l: Layer, el: HTMLElement, quiet = false, dim = false) {
    if (l.at && l.at !== el) { l.at.classList.remove('ui-on', 'geco-focus'); l.at.dispatchEvent(new CustomEvent('dark')) }
    const fresh = l.at !== el; l.at = el; if (!dim) el.classList.add(l === this.bare ? 'geco-focus' : 'ui-on')
    if (!dim && !l.player && (l === this.top || l === this.bare)) el.focus?.({ preventScroll: true })
    if (l.any) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    // Bring it into view inside its own list only; the page itself never scrolls.
    const LISTS = '.ui-body,.ui-cards,.ui-table,.ui-stack,.ui-tabline'; let box = el.parentElement?.closest<HTMLElement>(LISTS); while (box && !/auto|scroll/.test(getComputedStyle(box).overflow)) box = box.parentElement?.closest<HTMLElement>(LISTS)
    if (box) { const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(), m = 14 * this.ui.u; if (a.top < b.top + m) box.scrollTop -= b.top + m - a.top; else if (a.bottom > b.bottom - m) box.scrollTop += a.bottom - b.bottom + m; if (a.left < b.left + m) box.scrollLeft -= b.left + m - a.left; else if (a.right > b.right - m) box.scrollLeft += a.right - b.right + m }
    if (fresh) { el.dispatchEvent(new CustomEvent('light')); if (!quiet && !l.quiet) this.ui.sound('ui_move'); if (l === this.top) this.ui.shell.hints() }
  }
  /** Presses something. clicked: a mouse, a finger or a script has clicked it already. */
  private activate(el: HTMLElement, clicked = false) {
    const l = this.layerOf(el); if (l?.any && !clicked) { el.click(); return } // comes back here, and the page hears it too
    if (el.classList.contains('ui-off')) { this.refuse(el); return }
    if (!l?.quiet) this.ui.sound(el.dataset.f === 'back' ? 'ui_back' : 'ui_ok'); if (!l?.any || el.dataset.f !== undefined) el.dispatchEvent(new CustomEvent('pick'))
  }
  /** Left and right on a field of a page: a range moves, a select chooses. */
  private turn(el: HTMLElement, dx: number) {
    if (!dx) return false; if (getComputedStyle(el).direction === 'rtl') dx = -dx; const tell = () => { for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true })) }
    if (el instanceof HTMLInputElement && el.type === 'range') { if (dx > 0) el.stepUp(); else el.stepDown(); tell(); return true }
    if (el instanceof HTMLSelectElement) { const n = el.options.length; if (n) { el.selectedIndex = (el.selectedIndex + dx + n) % n; tell() } return true } return false
  }
  /** @internal Shakes something that cannot be chosen. */
  refuse(el: HTMLElement | null) { this.ui.sound('ui_error'); el?.animate?.([{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { duration: 300 }) }

  /** @internal One press from any device. */
  press(m: Move, from: From, repeat = false, p?: Player) {
    this.use(from.hand); this.from = from
    const open = this.active(), shell = this.ui.shell; if (!open.length || (this.top!.light && m === 'start')) { if (!repeat && (m === 'start' || m === 'back')) shell.pause(p); return }
    const l = open.length === 1 && (!open[0].player || this.ui.g.players.length === 1) ? open[0] : open.find((x) => x.player === p); if (!l) return
    const d = DIR[m]; if (l.calm! > 0 && !d) return
    // The pause button works over whatever the game shows, and so does Back where there is no way back. Without the engine's pause menu it closes what the game has opened: that may be the game's own.
    if (!repeat && !l.own && !l.light && !l.rest && !l.home && (m === 'start' && !(l.any && l.back && this.ui.g.config.menu === false) || m === 'back' && !l.back) && !this.ui.g.demo && !this.ui.g.over) { shell.pause(p); return }
    // What is written from right to left begins on the right: there the key on the left goes on, not back. Only to what stands beside it a press goes by the eye.
    const around = t.rtl && !l.any && !l.eye; if (around) m = AROUND[m] ?? m; const dx = d && (around ? 0 - d[0] : d[0]); if (l.press?.(m, from, p, repeat)) return
    if (d) { const used = l.at && ((l.at as any)._adjust?.(dx, d[1], repeat) || l.any && this.turn(l.at, dx!)); if (used) { if (used !== 'quiet' && !l.quiet) this.ui.sound('ui_move'); return } this.move(l, d[0], d[1], repeat); return }
    if (repeat) return
    if (m === 'ok') { if (l.at) this.activate(l.at) }
    else if ((m === 'back' || m === 'start') && l.back) { if (!l.quiet) this.ui.sound('ui_back'); l.back() }
    else if (l.rest) l.rest(m, from, p)
    else if (m === 'prev' || m === 'next') { const list = this.items(l), i = l.at ? list.indexOf(l.at) : -1; if (list.length) this.focus(list[(i + (m === 'prev' ? -1 : 1) + list.length) % list.length]) }
  }
  /** @internal controllers, for layers with ears; and scripts, which press actions rather than keys: they read on, or take what is lit */
  frame(dt = 0) {
    for (const x of [...this.layers]) x.frame?.(dt); if (this.ui.g.paused) this.typed()
    const l = this.top; if (!l?.ears) { this.buttons = -1; return } let now = 0
    try { for (const p of navigator.getGamepads?.() ?? []) p?.buttons.forEach((b, i) => { if (b.pressed && i !== 9) now |= 1 << i }) } catch { /* not allowed in this frame */ }
    const fresh = this.buttons >= 0 && now & ~this.buttons; this.buttons = now; if (fresh) l.ears()
  }
  /** @internal */ tick() {
    const l = this.top, { g } = this.ui; if (!g.tool.hold || !l) return
    // The press that opened something does not answer it as well.
    if (l.ears) { if (l.born !== g.clock.tick && g.players.some((p) => p.input.isForced && p.input._now & ~p.input._was)) l.ears() } else this.typed()
  }
  /** What scripts pressed while a menu was open: they read on, or take what is lit. */
  private typed() { for (const p of this.ui.g.players) if (p.input._typed()) { const l = this.active().find((x) => !x.player || x.player === p); if (l && (l.light || l.picks)) this.press('ok', { hand: this.hand, id: 'keys' }, false, p) } }
  private move(l: Layer, dx: number, dy: number, repeat: boolean) {
    // The cross in the corner is for mice and fingers: with a key or a controller Back is quicker.
    const every = this.items(l), some = every.filter((e) => !e.classList.contains('ui-x')), list = some.length ? some : every; if (!list.length) return
    if (!l.at || !list.includes(l.at)) { this.lit(l, list[0]); return }
    const a = l.at.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2; let best: HTMLElement | null = null, low = Infinity, far: HTMLElement | null = null, high = -Infinity
    for (const el of list) {
      if (el === l.at) continue
      const b = el.getBoundingClientRect(), ox = b.left + b.width / 2 - cx, oy = b.top + b.height / 2 - cy, ahead = ox * dx + oy * dy, off = Math.abs(dx ? oy : ox)
      const gap = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom
      const aside = Math.max(0, dx ? Math.max(b.top - a.bottom, a.top - b.bottom) : Math.max(b.left - a.right, a.left - b.right))
      // Something wide right below is nearer than something small further down, wherever their middles are.
      const lap = dx ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left), cover = Math.max(0, lap) / Math.max(1, Math.min(dx ? a.height : a.width, dx ? b.height : b.width))
      if (ahead > 3 && gap > -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.7) { const s = Math.max(0, gap) + aside * 3 + off * (0.35 - 0.32 * cover); if (s < low) { low = s; best = el } }
      else if (ahead < -3 && aside === 0) { const s = -ahead - off; if (s > high) { high = s; far = el } }
    }
    // At the end of a list it comes round to the other side, but not while a key is held.
    if (best) this.lit(l, best); else if (far && !repeat) this.lit(l, far)
  }
}
