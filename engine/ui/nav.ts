// Moving through menus with anything: arrow keys, WASD, a TV remote, controllers, a mouse or a finger.
import type { Player } from '../input/input'
import type { Ui } from './ui'

export type Move = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'start' | 'prev' | 'next' | 'other'
export type Hand = 'keyboard' | 'gamepad' | 'touch' | 'mouse' | 'remote'
/** Where a press came from. id is 'keys', 'keys:left', 'keys:right', 'pad:0', 'touch', 'touch:2' or 'remote', as the input module names them. */
export interface From { hand: Hand; id: string; /** The key, where it means nothing in menus. */ key?: string }
/** One open screen, or one player's part of it. */
export interface Layer {
  el: HTMLElement
  /** The thing that is lit. */ at: HTMLElement | null
  /** Only this player's devices move it. */ player?: Player
  /** What Back does. Without it Back does nothing. */ back?: () => void
  /** Hears every press first. Return true to keep it. */ press?: (m: Move, from: From, p?: Player) => boolean | void
  /** Does not take the players' buttons away from the game. */ loose?: boolean
  /** Can be interrupted by the pause menu. */ light?: boolean
  /** The interface's own: the pause menu and all that is opened from it, which lie over what the game opens. */ own?: boolean
  /** Hears any key, click or controller button while the game has them too: lines spoken in a cutscene. Goes with loose. */ ears?: () => void
  /** Chosen from by scripts that press actions. */ picks?: boolean
  /** Seconds in which nothing can be chosen yet. */ calm?: number
  /** Takes it away without an answer: the life it belongs to is over. */ drop?: () => void
  /** @internal ends the input module's menu */ stop?: () => void
  /** @internal the step it was opened on */ born?: number
}
const DIR: Partial<Record<Move, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

export class Nav {
  readonly layers: Layer[] = []
  /** The kind of device used last, for the hints. */
  hand: Hand
  /** The last press: who is in the lobby first. */ from: From = { hand: 'keyboard', id: 'keys' }
  private mx = -1; private my = -1; private buttons = -1
  constructor(readonly ui: Ui) {
    this.hand = ui.tv ? 'remote' : ui.touch ? 'touch' : 'keyboard'
    // "Press anything": keys that mean nothing in menus. And while someone types, Enter and Escape still work.
    addEventListener('keydown', (e) => {
      if (!this.top || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (this.top.ears && e.code !== 'Escape') { this.top.ears(); return }
      if (e.defaultPrevented) return
      const from: From = { hand: 'keyboard', id: 'keys', key: e.code }, field = (e.target as Element)?.closest?.<HTMLElement>('input,textarea')
      if (field) { if (e.key === 'Escape') this.press('back', from); else if (e.key === 'Enter' && field.tagName === 'INPUT') { e.preventDefault(); field.dispatchEvent(new CustomEvent('pick')) } } else if (/^(Key|Digit|Numpad\d)/.test(e.code)) this.press('other', from)
    }, true)
    addEventListener('pointerdown', () => this.top?.ears?.(), true)
    const root = ui.el
    root.addEventListener('click', (e) => {
      const t = e.target as Element, el = t.closest?.<HTMLElement>('[data-f]'), l = this.layerOf(el ?? t); if (!l && el?.closest('.h-html') && !this.top) this.activate(el); if (!l || l.ears || !this.active().includes(l) || (l.calm! > 0 && e.isTrusted)) return
      if (el) { this.focus(el, true); this.activate(el) } else l.press?.('other', { hand: this.hand, id: this.hand === 'touch' ? 'touch' : 'keys' })
    })
    // Someone speaks: a tap or click anywhere reads on, not only on the box.
    ui.g.root.addEventListener('pointerdown', (e) => {
      const t = e.target as Element; if (!e.isPrimary || e.button > 0 || !this.top?.light || this.top.ears || t.closest?.('[data-f],.ui-pause,.ui-box,.ui-screen')) return
      const r = root.getBoundingClientRect(), l = this.active().find((x) => { if (!x.player || !x.light) return !!x.light; const [vx, vy, vw, vh] = ui.g.render.rects()[Math.min(x.player.view, ui.g.render.rigs.length - 1)], px = e.clientX - r.left, py = r.height - (e.clientY - r.top); return px >= vx && px < vx + vw && py >= vy && py < vy + vh })
      if (l) { const mouse = e.pointerType === 'mouse'; this.use(mouse ? 'mouse' : 'touch'); l.press?.('other', { hand: this.hand, id: mouse ? 'keys' : 'touch' }, l.player) }
    })
    root.addEventListener('pointerdown', (e) => { const mouse = e.pointerType === 'mouse'; this.use(mouse ? 'mouse' : 'touch'); this.from = mouse ? { hand: 'mouse', id: 'keys' } : { hand: 'touch', id: 'touch' } }, true)
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || (Math.abs(e.clientX - this.mx) < 2 && Math.abs(e.clientY - this.my) < 2)) return
      this.mx = e.clientX; this.my = e.clientY; this.use('mouse')
      const el = (e.target as Element).closest?.<HTMLElement>('[data-f]'), l = el && this.layerOf(el); if (el && l && this.active().includes(l) && l.at !== el) this.focus(el)
    })
  }
  get top(): Layer | undefined { return this.layers[this.layers.length - 1] }
  /** The layers that listen now: the top one, or all the players' own ones when several choose at once. */
  active(): Layer[] { const t = this.top; if (!t) return []; if (!t.player) return [t]; const out: Layer[] = []; for (let i = this.layers.length - 1; i >= 0 && this.layers[i].player; i--) out.push(this.layers[i]); return out }
  private layerOf(el: Element) { return this.layers.find((l) => l.el.contains(el)) }
  /** @internal */ use(h: Hand) { if (h !== this.hand) { this.hand = h; this.ui.el.dataset.hand = h; this.ui.shell.hints() } }

  open(layer: Layer, first?: HTMLElement | null) {
    const p = this.ui.shell.pausing?.layer, i = p && !layer.own ? this.layers.indexOf(p) : -1; if (i >= 0) this.layers.splice(i, 0, layer); else this.layers.push(layer); this.ui.shell.under(); layer.born = this.ui.g.clock.tick
    if (!layer.loose) layer.stop = (this.ui.g.inputs as any).menu?.((key: string, p: Player | undefined, device: any) => { const id = String(device?.id ?? 'keys'); this.press(key === 'alt' ? 'other' : key as Move, { id, hand: id.startsWith('pad') ? 'gamepad' : id === 'touch' || id === 'remote' ? id : 'keyboard' }, false, p) }, { player: layer.player })
    this.ui.gate(); const el = first ?? layer.el.querySelector<HTMLElement>('[data-first]') ?? this.items(layer)[0]; if (el) this.focus(el, true)
    return layer
  }
  close(layer: Layer) { const i = this.layers.indexOf(layer); if (i < 0) return; this.layers.splice(i, 1); this.ui.shell.under(); layer.stop?.(); this.ui.gate(); const t = this.top; if (t?.at && !t.at.isConnected) t.at = this.items(t)[0] ?? null; this.ui.shell.hints() }
  items(l: Layer) { return [...l.el.querySelectorAll<HTMLElement>('[data-f]')].filter((e) => e.getClientRects().length > 0) }

  focus(el: HTMLElement, quiet = false) {
    const l = this.layerOf(el); if (!l) return
    if (l.at && l.at !== el) { l.at.classList.remove('on'); l.at.dispatchEvent(new CustomEvent('dark')) }
    const fresh = l.at !== el; l.at = el; el.classList.add('on')
    if (!l.player && l === this.top) el.focus?.({ preventScroll: true })
    // Bring it into view inside its own list only; the page itself never scrolls.
    const box = el.parentElement?.closest<HTMLElement>('.body,.ui-cards,.ui-table')
    if (box) { const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(), m = 14 * this.ui.u; if (a.top < b.top + m) box.scrollTop -= b.top + m - a.top; else if (a.bottom > b.bottom - m) box.scrollTop += a.bottom - b.bottom + m; if (a.left < b.left + m) box.scrollLeft -= b.left + m - a.left; else if (a.right > b.right - m) box.scrollLeft += a.right - b.right + m }
    if (fresh) { el.dispatchEvent(new CustomEvent('light')); if (!quiet) this.ui.sound('ui_move') }
  }
  private activate(el: HTMLElement) {
    if (el.classList.contains('off')) { this.refuse(el); return }
    this.ui.sound(el.dataset.f === 'back' ? 'ui_back' : 'ui_ok'); el.dispatchEvent(new CustomEvent('pick'))
  }
  /** Shakes something that cannot be chosen. */
  refuse(el: HTMLElement | null) { this.ui.sound('ui_error'); el?.animate?.([{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { duration: 300 }) }

  /** One press from any device. */
  press(m: Move, from: From, repeat = false, p?: Player) {
    this.use(from.hand); this.from = from
    const open = this.active(), shell = this.ui.shell; if (!open.length || (this.top!.light && m === 'start')) { if (!repeat && (m === 'start' || m === 'back')) shell.pause(); return }
    const l = open.length === 1 && (!open[0].player || this.ui.g.players.length === 1) ? open[0] : open.find((x) => x.player === p); if (!l) return
    const d = DIR[m]; if (l.calm! > 0 && !d) return
    // The pause button works over whatever the game shows, and so does Back where there is no way back.
    if (!repeat && !l.own && !l.light && (m === 'start' || m === 'back' && !l.back) && !this.ui.g.demo && !this.ui.g.over) { shell.pause(); return }
    if (l.press?.(m, from, p)) return
    if (d) { if (l.at && (l.at as any)._adjust?.(d[0], d[1])) { this.ui.sound('ui_move'); return } this.move(l, d[0], d[1], repeat); return }
    if (repeat) return
    if (m === 'ok') { if (l.at) this.activate(l.at) }
    else if ((m === 'back' || m === 'start') && l.back) { this.ui.sound('ui_back'); l.back() }
    else if (m === 'prev' || m === 'next') { const list = this.items(l), i = l.at ? list.indexOf(l.at) : -1; if (list.length) this.focus(list[(i + (m === 'prev' ? -1 : 1) + list.length) % list.length]) }
  }
  /** @internal controllers, for layers with ears; and scripts, which press actions rather than keys: they read on, or take what is lit */
  frame() {
    if (this.ui.g.paused) this.typed()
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
    const list = this.items(l); if (!list.length) return
    if (!l.at || !list.includes(l.at)) { this.focus(list[0]); return }
    const a = l.at.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2; let best: HTMLElement | null = null, low = Infinity, far: HTMLElement | null = null, high = -Infinity
    for (const el of list) {
      if (el === l.at) continue
      const b = el.getBoundingClientRect(), ox = b.left + b.width / 2 - cx, oy = b.top + b.height / 2 - cy, ahead = ox * dx + oy * dy, off = Math.abs(dx ? oy : ox)
      const gap = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom
      const aside = Math.max(0, dx ? Math.max(b.top - a.bottom, a.top - b.bottom) : Math.max(b.left - a.right, a.left - b.right))
      if (ahead > 3 && gap > -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.7) { const s = Math.max(0, gap) + aside * 3 + off * 0.35; if (s < low) { low = s; best = el } }
      else if (ahead < -3 && aside === 0) { const s = -ahead - off; if (s > high) { high = s; far = el } }
    }
    // At the end of a list it comes round to the other side, but not while a key is held.
    if (best) this.focus(best); else if (far && !repeat) this.focus(far)
  }
}
