// Menus for every device: keys, sticks and direction pads all say the same few words.
import type { Controller, Devices } from './devices'
import type { Player } from './input'
import { guard } from '../core/errors'

/** 'ok' chooses, 'back' closes, 'start' is the pause button, 'prev' and 'next' are the shoulder buttons (for tabs), 'alt' is a second choice. */
export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'start' | 'prev' | 'next' | 'alt'
export type MenuFn = (key: MenuKey, player: Player | undefined, device: Controller) => void
interface Menu { fn?: MenuFn; inside?: HTMLElement; player?: Player; last?: HTMLElement }

const KEYS: Record<MenuKey, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ok: 'Enter', back: 'Escape', start: 'Escape', prev: 'PageUp', next: 'PageDown', alt: 'KeyX' }
const WAY: Partial<Record<MenuKey, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const CHOICES = 'button,a[href],input,select,textarea,[role=button],[tabindex]:not([tabindex="-1"])'

export class Menus {
  private list: Menu[] = []
  constructor(private d: Devices) {}
  get open() { return this.list.length > 0 }
  /** Is this player in a menu? Without a player: is everybody? */
  holds(p?: Player) { return this.list.some((m) => !m.player || m.player === p) }
  add(m: Menu) {
    this.list.push(m); this.d.keys.unlock()
    if (m.inside && this.d.kind(m.player ?? this.d.g.player) !== 'touch') { const first = this.choices(m.inside)[0]; if (first && !m.inside.contains(document.activeElement)) this.focus(first, m) }
    return () => { const i = this.list.indexOf(m); if (i < 0) return; this.list.splice(i, 1); m.last?.classList.remove('geco-focus'); this.d.settle() }
  }
  clear() { for (const m of this.list) m.last?.classList.remove('geco-focus'); this.list.length = 0; this.page = {} }
  send(key: MenuKey, p: Player | undefined, c: Controller) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]; if (m.player && m.player !== p) continue
      if (!(m.inside && this.walk(m.inside, key, m)) && m.fn) guard('g.inputs.menu()', () => m.fn!(key, p, c)); return
    }
    this.fake(key)
  }
  /** Nobody listens to controllers here, so press the matching key, and if that does nothing move through the page's own buttons. */
  private fake(key: MenuKey) {
    const root = this.d.g.root, at = root.contains(document.activeElement) ? document.activeElement! : root, code = KEYS[key]
    const e = new KeyboardEvent('keydown', { key: code === 'KeyX' ? 'x' : code, code, bubbles: true, cancelable: true }); (e as any).geco = true
    if (at.dispatchEvent(e)) this.walk(root, key, this.page)
  }
  private page: Menu = {}
  private choices(el: HTMLElement) { return [...el.querySelectorAll<HTMLElement>(CHOICES)].filter((e) => !(e as HTMLButtonElement).disabled && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden') }
  private focus(e: HTMLElement, m: Menu) { m.last?.classList.remove('geco-focus'); m.last = e; e.classList.add('geco-focus'); e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
  /** Moves the focus to the nearest button in a direction, round the edge if there is none, or presses it. False for keys it does not use. */
  private walk(el: HTMLElement, key: MenuKey, m: Menu): boolean {
    const way = WAY[key]; if (!way && key !== 'ok') return false
    const all = this.choices(el), now = all.find((e) => e === document.activeElement) ?? all.find((e) => e === m.last); if (!all.length) return false
    if (!now) { this.focus(all[0], m); return true }
    if (!way) { now.click(); return true }
    if (now instanceof HTMLInputElement && now.type === 'range' && way[0]) { way[0] > 0 ? now.stepUp() : now.stepDown(); for (const t of ['input', 'change']) now.dispatchEvent(new Event(t, { bubbles: true })); return true }
    const c = now.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best: HTMLElement | undefined, cost = Infinity
    // First the nearest one that way; if there is none, the farthest the other way, so that a list goes round.
    for (const pass of [1, -1]) if (!best) for (const e of all) {
      const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, along = (dx * way[0] + dy * way[1]) * pass; if (e === now || along < 6) continue
      const side = way[0] ? Math.max(0, Math.abs(dy) - (r.height + c.height) / 4) : Math.max(0, Math.abs(dx) - (r.width + c.width) / 4), k = pass > 0 ? along + side * 2.5 : side * 6 - along
      if (k < cost) { cost = k; best = e }
    }
    if (best) this.focus(best, m)
    return true
  }
}
