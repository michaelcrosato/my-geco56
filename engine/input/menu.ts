// Menus for every device: keys, sticks and direction pads all say the same few words.
import type { Controller, Devices } from './devices'
import type { Player } from './input'
import { guard } from '../core/errors'

/** 'ok' chooses, 'back' closes, 'start' is the pause button, 'prev' and 'next' are the shoulder buttons (for tabs), 'alt' is a second choice. */
export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'start' | 'prev' | 'next' | 'alt'
/** again: the key or stick is only held. */
export type MenuFn = (key: MenuKey, player: Player | undefined, device: Controller, again: boolean) => void
interface Menu { fn: MenuFn; player?: Player; /** The game goes on beside it and keeps its buttons: it only has the arrows, Enter and Escape, or the direction pad. */ beside?: boolean }

const KEYS: Record<MenuKey, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ok: 'Enter', back: 'Escape', start: 'Escape', prev: 'PageUp', next: 'PageDown', alt: 'KeyX' }

export class Menus {
  private list: Menu[] = []
  constructor(private d: Devices) {}
  get open() { return this.list.length > 0 }
  /** Is this player in a menu? Without a player: is everybody? */
  holds(p?: Player) { return this.list.some((m) => !m.beside && (!m.player || m.player === p)) }
  /** Has this player nothing but a menu beside the game? */
  beside(p?: Player) { return !this.holds(p) && this.list.some((m) => m.beside && (!m.player || m.player === p)) }
  add(m: Menu) {
    this.list.push(m); this.d.heed(); this.d.keys.unlock()
    return () => { const i = this.list.indexOf(m); if (i < 0) return; this.list.splice(i, 1); this.d.forget(); this.d.settle(m.player); this.d.heed() }
  }
  clear() { this.list.length = 0; this.d.heed() }
  send(key: MenuKey, p: Player | undefined, c: Controller, again = false) {
    for (let i = this.list.length - 1; i >= 0; i--) { const m = this.list[i]; if (!m.player || m.player === p) { guard('g.inputs.menu()', () => m.fn(key, p, c, again)); return } }
    if (this.d.engineMenus) this.fake(key)
  }
  /** The game has stopped and shows something of its own, and no screen of ours hears the controller: press and let go the matching key, and if that does nothing move through the page's own buttons. A game that said menu: false does all of this itself. */
  private fake(key: MenuKey) {
    const { g } = this.d, at = g.root.contains(document.activeElement) ? document.activeElement! : g.root, code = KEYS[key]
    const [down] = ['keydown', 'keyup'].map((type) => { const e = new KeyboardEvent(type, { key: code === 'KeyX' ? 'x' : code, code, bubbles: true, cancelable: true }); (e as any).geco = true; return at.dispatchEvent(e) })
    if (down) g.ui?.nav.stray(key === 'alt' ? 'other' : key)
  }
}
