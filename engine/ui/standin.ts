// Does for the menus what the input module normally does: keys and controllers, keeping menu presses from the game, pictures of buttons.
// Only used when g.inputs has no menu() of its own, as when a game brings a simpler input part.
import type { Player } from '../input/input'
import type { PadButton } from '../input/actions'
import type { From, Move } from './nav'
import type { Ui } from './ui'
const KEYS: Record<string, Move> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', Tab: 'next' }
const LEFT = /^(Key|Space|Escape|Tab)/, TURN = /^(up|down|left|right)$/
interface Pad { was: Set<number>; dir: Move | null; wait: number }
export class Standin {
  private pads = new Map<number, Pad>(); private stale: number[] = []; private held: boolean[] = []; private let = 0
  constructor(readonly ui: Ui) {
    addEventListener('keydown', (e) => this.key(e), true); addEventListener('gamepaddisconnected', (e) => { this.pads.delete((e as GamepadEvent).gamepad.index); this.wantPause() })
    addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && performance.now() - this.let > 400) this.wantPause() }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.wantPause() })
    const d = ui.g.inputs.devices as any, sample = d.sample.bind(d); d.sample = (p: Player, v: DataView) => { sample(p, v); this.filter(p, v) }
  }
  private wantPause() { const { ui } = this; if (!ui.busy && !ui.g.paused && !ui.g.over) ui.shell.pause() }
  /** A menu is open: frees the mouse, and remembers that what is pressed now is not meant for the game. */ free() { for (const p of this.ui.g.players) this.held[p.index] = true; if (document.pointerLockElement) { this.let = performance.now(); document.exitPointerLock?.() } }
  /** The game sees nothing while a menu is open, and not the press that closed it. */
  private filter(p: Player, v: DataView) {
    const i = p.index, bits = v.getUint32(0, true); if (this.ui.g.demo || this.ui.nav.layers.some((l) => !l.loose && (!l.player || l.player === p))) { this.held[i] = true; for (let k = 0; k < v.byteLength; k++) if (k < 10 || k > 13) v.setUint8(k, 0); return }
    if (this.held[i]) { this.held[i] = false; this.stale[i] = bits }
    const s = this.stale[i] = (this.stale[i] ?? 0) & bits; if (s) { v.setUint32(0, (bits & ~s) >>> 0, true); v.setUint32(4, 0, true) }
  }
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element)?.matches?.('input,textarea')) return
    const { ui } = this, { nav } = ui, back = [10009, 461].includes(e.keyCode) || e.key === 'GoBack' || e.key === 'BrowserBack', m: Move | undefined = back ? 'back' : e.code === 'Tab' && e.shiftKey ? 'prev' : KEYS[e.code || e.key] ?? (e.key === 'Enter' ? 'ok' : undefined), left = LEFT.test(e.code)
    const from: From = ui.tv && !left ? { hand: 'remote', id: 'remote' } : { hand: 'keyboard', id: left ? 'keys:left' : 'keys:right' }
    if ((!nav.top || nav.top.light) && (e.code === 'Escape' || back || (e.code === 'KeyP' && !ui.g.inputs.actions.some((a) => a.keys.includes('KeyP'))))) { e.preventDefault(); if (!e.repeat) nav.press('start', from); return }
    if (!nav.top || nav.top.ears || !m) return
    e.preventDefault(); if (!e.repeat || TURN.test(m)) nav.press(m, from, e.repeat)
  }
  /** Controllers are read on every drawn frame, so menus work while the game stands still. */
  poll(dt: number) {
    let list: (Gamepad | null)[]; try { list = [...navigator.getGamepads?.() ?? []] } catch { return }
    const { nav } = this.ui, open = () => nav.top && !nav.top.ears
    for (const p of list) {
      if (!p || !p.connected) continue
      let s = this.pads.get(p.index); const fresh = !s; if (!s) this.pads.set(p.index, s = { was: new Set(), dir: null, wait: 0 })
      const on = (i: number) => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.5) }, x = p.axes[0] ?? 0, y = p.axes[1] ?? 0, now = new Set<number>(); for (let i = 0; i < p.buttons.length; i++) if (on(i)) now.add(i)
      const dir: Move | null = on(12) || y < -0.6 ? 'up' : on(13) || y > 0.6 ? 'down' : on(14) || x < -0.6 ? 'left' : on(15) || x > 0.6 ? 'right' : null, from: From = { hand: 'gamepad', id: `pad:${p.index}` }, hit = (i: number) => now.has(i) && !s!.was.has(i)
      if (!fresh) {
        if (dir !== s.dir) { s.wait = 0.38; if (dir && open()) nav.press(dir, from) } else if (dir && (s.wait -= dt) <= 0) { s.wait = 0.11; if (open()) nav.press(dir, from, true) }
        const what: Move | undefined = hit(9) ? 'start' : !open() ? undefined : hit(0) ? 'ok' : hit(1) ? 'back' : hit(4) ? 'prev' : hit(5) ? 'next' : hit(2) || hit(3) ? 'other' : undefined; if (what) nav.press(what, from)
      }
      s.dir = dir; s.was = now
    }
  }
  /** Whose device is this? The first player on the keyboard has its left half. */
  owner(from: From): Player | undefined {
    const people = this.ui.g.players.filter((x) => x.local && !x.bot); if (people.length < 2) return people[0]
    const pads = people.filter((x) => x.device === 'gamepad'), keys = people.filter((x) => x.device !== 'gamepad'); return from.hand === 'gamepad' ? pads[+from.id.slice(4) % Math.max(1, pads.length)] : keys[Math.min(from.id === 'keys:right' ? 1 : 0, keys.length - 1)]
  }

  // ---- pictures of buttons ----
  private cap(html: string, cls = '') { return `<span class="ui-key ${cls}">${html}</span>` }
  private keyCap(code: string) {
    const i = (n: string) => this.ui.icon(n), named: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab', Backspace: 'Back', mouse0: i('mouse_left_click'), mouse1: i('mouse_middle_click'), mouse2: i('mouse_right_click'), ArrowUp: i('arrow_up'), ArrowDown: i('arrow_down'), ArrowLeft: i('arrow_left'), ArrowRight: i('arrow_right') }
    return this.cap(named[code] ?? code.replace(/^(Key|Digit|Numpad)/, ''))
  }
  private padCap(b: PadButton | 'start') { const way = /^(up|down|left|right)$/.test(b); return way ? this.cap(this.ui.icon(`arrow_${b}`), 'pad') : b.length === 1 ? this.cap(b.toUpperCase(), `pad ${b}`) : this.cap({ select: 'View', start: 'Menu' }[b as string] ?? b.toUpperCase(), 'pad wide') }
  glyph(action: string, p?: Player): string {
    const { ui } = this, h = ui.nav.hand, pad = p?.device === 'gamepad' || h === 'gamepad', touch = h === 'touch', tap = this.cap(ui.icon('touch'), 'pad'), a = ui.g.inputs.actions.find((x) => x.name === action)
    if (a) return pad ? (a.pad ? this.padCap(a.pad) : '') : touch ? ui.has(a.icon) ? this.cap(ui.icon(a.icon), 'pad') : tap : a.keys[0] ? this.keyCap(a.keys[0]) : ''
    switch (action) {
      case 'move': return pad ? this.cap('L', 'pad') : touch ? tap : ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((k) => this.keyCap(k)).join('')
      case 'look': return pad ? this.cap('R', 'pad') : touch ? tap : this.cap(ui.icon('mouse'))
      case 'ok': case 'tap': return pad ? this.padCap('a') : touch ? tap : ui.tv ? this.cap('OK') : action === 'tap' ? this.keyCap('mouse0') : this.keyCap('Enter')
      case 'back': return pad ? this.padCap('b') : ui.tv || touch ? this.cap(ui.icon('back')) : this.keyCap('Escape')
    }
    return ''
  }
}
