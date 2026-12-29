// Keyboard and mouse. Keys are read by their place, so W A S D works on every layout; what is shown is the letter on the player's own key.
import { WALK } from './actions'
import type { Devices, Mix } from './devices'
import { say, texts } from '../ui/lines'

interface Switch { on: boolean; seen: boolean; queue: boolean[]; at: number; mute: boolean }
/** Buttons that may go down and up again between two steps. Each step sees at most one change of each, so a quick tap is never lost. */
export class Switches {
  private all = new Map<string, Switch>()
  set(code: string, down: boolean) {
    let s = this.all.get(code); if (!s) this.all.set(code, s = { on: false, seen: false, queue: [], at: 0, mute: false })
    if (s.on === down) return
    s.on = down; s.queue.push(down); if (down) s.at = performance.now()
  }
  /** Down and up at once, for things without an up of their own, such as the wheel. */
  pulse(code: string) { this.set(code, true); this.set(code, false) }
  /** Moves on by one step. */
  step() { for (const s of this.all.values()) if (s.queue.length) { s.seen = s.queue.shift()!; if (!s.seen) s.mute = false } }
  /** Is anything held that went down after a moment? */ since(t: number) { for (const s of this.all.values()) if (s.seen && !s.mute && s.at > t) return true; return false }
  is(code: string) { const s = this.all.get(code); return !!s && s.seen && !s.mute }
  /** The same at any moment, for screens over a game that stands still. */ down(code: string) { return !!this.all.get(code)?.on }
  /** What went down just now had another meaning: it counts for nothing until it is let go. */ hush(code: string) { const s = this.all.get(code); if (s) s.mute = true }
  /** When it last went down. */
  at(code: string) { return this.all.get(code)?.at ?? 0 }
  /** Lets go of everything, as when the window loses the keyboard. */
  release() { for (const s of this.all.values()) if (s.on) { s.on = false; s.queue.push(false) } }
  /** Forgets what happened while nobody was playing. A button pressed just now chose something in a menu: it counts again once it is let go. */
  settle(which?: (code: string) => boolean) { const now = performance.now(); for (const [c, s] of this.all) if (!which || which(c)) { s.queue.length = 0; s.seen = s.on; s.mute = s.on && now - s.at < 600 } }
}

/** What stands on a key, or what everybody calls it. A translator leaves in English what keyboards in that country have in English. */
const KEYS: Record<string, string> = texts({
  Space: 'Space' /* the long key at the bottom of a keyboard */, Enter: 'Enter' /* a key */, Tab: 'Tab' /* a key */, Backspace: 'Backspace' /* a key */, Escape: 'Esc' /* a key */, ShiftLeft: 'Shift' /* a key */, ShiftRight: 'Right Shift' /* a key */, ControlLeft: 'Ctrl' /* a key */, ControlRight: 'Right Ctrl' /* a key */,
  AltLeft: 'Alt' /* a key */, AltRight: 'Right Alt' /* a key */, CapsLock: 'Caps Lock' /* a key */, PageUp: 'Page Up' /* a key */, PageDown: 'Page Down' /* a key */, Home: 'Home' /* a key */, End: 'End' /* a key */, Insert: 'Insert' /* a key */, Delete: 'Delete' /* a key */,
})
const SIGNS: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
  NumpadEnter: 'Num Enter', NumpadDecimal: 'Num .', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /',
}
/** Is this a field for writing in? Then keys are letters, not controls. */
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t instanceof HTMLInputElement && !/^(button|checkbox|radio|range|submit|reset|color|image)$/.test(t.type)))

export class Keyboard {
  readonly on = new Switches()
  /** Mouse movement that has not turned the view yet, in mouse counts. */ dx = 0; dy = 0
  /** The browser holds the mouse for us: it is hidden and can turn for ever. */ locked = false
  /** Turn the view without holding the mouse. Tools do this, and pages that may not hold it. */ free = false
  /** Where the mouse is on the page, and whether it is over the game (not over a panel or outside). */ mx = 0; my = 0; inside = false; movedAt = -1e9; started = false
  private layout = new Map<string, string>()
  /** Walks with the arrow keys rather than W A S D, as far as we have seen. */ arrows = false
  walk = { up: [''], down: [''], left: [''], right: [''] }
  private asking = false; private letting = false; private refusals = 0; private ever = false; private again = 0; private wish = 0; private lostAt = -1e9
  private roll = 0; private rolledAt = 0; private pulsedAt = 0; private shift = 0; private hidden = false
  constructor(private d: Devices) {
    const on = (t: EventTarget, types: string, fn: (e: any) => void) => d.ears.add(t, types, fn, { capture: true, passive: false })
    this.free = d.g.tool.look === 'free' || (Object.keys(d.g.tool).length > 0 && d.g.tool.look !== 'lock')
    on(window, 'keydown', (e) => this.key(e, true)); on(window, 'keyup', (e) => this.key(e, false))
    on(window, 'mousedown', (e) => this.button(e, true)); on(window, 'mouseup', (e) => this.button(e, false))
    on(window, 'mousemove', (e) => this.moved(e)); on(document, 'mouseleave', () => { this.inside = false })
    on(window, 'wheel', (e) => this.wheel(e)); on(d.g.root, 'contextmenu', (e) => { if (!typing(e.target)) e.preventDefault() })
    on(window, 'blur', (e) => { if (e.target !== window) return /* the light went from one row of a menu to the next */; this.on.release(); this.dx = this.dy = 0; this.inside = false })
    on(document, 'pointerlockchange', (e) => {
      // Letting go on purpose, for a menu or another device, is nobody else's business.
      if (this.letting) e.stopImmediatePropagation()
      const had = this.locked; this.locked = document.pointerLockElement === d.canvas; this.dx = this.dy = 0; this.heldAt = performance.now()
      if (this.locked) { this.ever = true; this.refusals = 0 } else if (had) { if (!this.letting) { this.lostAt = performance.now(); d.wantPause() } this.on.release() }
      this.letting = false
    })
    this.readLayout()
  }

  // ---- letters ----
  private readLayout() {
    const kb = (navigator as any).keyboard, lang = (navigator.language || '').toLowerCase(), put = (s: string) => { for (const p of s.split(' ')) this.layout.set('Key' + p[0], p[1]) }
    if (/^fr(-fr|-be|$)/.test(lang)) put('QA AQ WZ ZW'); else if (/^(de|cs|sk|hu|sl|hr|sq)\b/.test(lang)) put('YZ ZY')
    const read = () => kb?.getLayoutMap?.().then((m: Map<string, string>) => { for (const [c, k] of m) if (c.startsWith('Key') && k.length === 1) this.layout.set(c, k.toUpperCase()); this.d.relabel() }).catch(() => { /* not allowed in this frame */ })
    read(); kb?.addEventListener?.('layoutchange', read)
  }
  /** What is printed on a key of this player's keyboard. */
  name(code: string): string { return Object.hasOwn(KEYS, code) ? say(KEYS[code]) : SIGNS[code] ?? this.layout.get(code) ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ') }
  /** Works out which keys walk: all of W A S D and the arrows, less those the game uses for something else. */
  bind() {
    const taken = new Set(this.d.inputs.actions.filter((a) => a.name !== 'gas' && a.name !== 'brake').flatMap((a) => a.keys)), [w, a, s, d] = WALK.left, [u, l, dn, r] = WALK.right, free = (...k: string[]) => k.map((c) => taken.has(c) ? '' : c)
    this.walk = { up: free(w, u), left: free(a, l), down: free(s, dn), right: free(d, r) }
  }

  // ---- events ----
  private key(e: KeyboardEvent & { geco?: boolean }, down: boolean) {
    const d = this.d; if (e.geco || down && typing(e.target) /* a key that was held when the field opened is let go here too */) return
    const code = e.code; if (!code) return
    if (/^(Meta|OS)/.test(code)) { this.on.release(); return }
    if (e.metaKey) return
    if (down && code.startsWith('Key') && e.key?.length === 1 && !e.altKey && !e.ctrlKey && /\p{L}/u.test(e.key)) { const k = e.key.toUpperCase(); if (this.name(code) !== k) { this.layout.set(code, k); d.relabel() } }
    if (code === 'Escape' && performance.now() - this.lostAt < 300) { e.preventDefault(); return }
    const arrow = code.startsWith('Arrow'); if (down && arrow !== this.arrows && Object.values(this.walk).some((k) => k.includes(code))) { this.arrows = arrow; if (d.playing()) d.relabel() }
    const used = d.key(code, down, e.repeat, e.shiftKey)
    if (used === 'taken') { e.preventDefault(); e.stopImmediatePropagation() }
    else if (used && !((e.ctrlKey || e.altKey) && /^(KeyR|KeyC|KeyV|KeyL|KeyT|KeyN|F\d+)$/.test(code))) e.preventDefault()
  }
  private button(e: MouseEvent, down: boolean) {
    const d = this.d; if (d.touch.recent()) return
    const ours = this.locked || e.target === d.canvas; this.place(e, ours)
    if (!down) { d.key('mouse' + e.button, false, false, false); d.view.mouse(e.button, false, d.when(e)); return }
    if (!ours) return
    try { window.focus() } catch { /* in a frame we may not */ }
    if (e.button !== 0 || document.activeElement !== document.body) { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.() }
    if (d.wantsMouse() && !this.locked && !this.free) { this.lock(); d.heard(d.mousePlayer, 'keyboard'); return }
    if (d.key('mouse' + e.button, true, false, false) !== 'taken') d.view.mouse(e.button, true, d.when(e))
  }
  private place(e: MouseEvent, ours: boolean) { const r = this.d.box; this.mx = e.clientX - r.left; this.my = e.clientY - r.top; this.inside = ours }
  /** When the mouse was taken or let go. */ private heldAt = -1e4
  private moved(e: MouseEvent) {
    const d = this.d; if (d.touch.recent() || this.asking) return
    const x = e.movementX || 0, y = e.movementY || 0, first = !this.started; if (!x && !y && !first) return
    this.started = true
    if (!this.locked) this.place(e, e.target === d.canvas)
    // The very first movement is only the mouse arriving (in Chrome 159 and later it has no length), and now and then browsers report one huge jump.
    if (!this.locked && !(this.free && d.wantsMouse())) d.view.mouseMove(); else if (!first && Math.abs(x) + Math.abs(y) < 900 && !(performance.now() - this.heldAt < 250 && Math.abs(x) + Math.abs(y) > 50) /* the pointer jumps when it is taken: nobody looked at the ceiling */) { this.dx += x; this.dy += y }
    this.movedAt = performance.now(); this.shift += Math.abs(x) + Math.abs(y); if (this.shift > 24) { this.shift = 0; d.heard(d.mousePlayer, 'keyboard') }
  }
  private wheel(e: WheelEvent) {
    const d = this.d; if (!this.locked && e.target !== d.canvas) { if (e.ctrlKey) e.preventDefault(); return }
    e.preventDefault(); const now = performance.now(), notches = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) / (e.ctrlKey ? 12 : 100)
    if (now - this.rolledAt > 250) this.roll = 0
    this.rolledAt = now; this.roll += notches
    if (d.inputs.actions.some((a) => a.keys.some((k) => k.startsWith('wheel')))) {
      if (Math.abs(this.roll) >= 0.9 && now - this.pulsedAt > 60) { const code = this.roll > 0 ? 'wheeldown' : 'wheelup'; for (const down of [true, false]) d.key(code, down, false, false); this.roll = 0; this.pulsedAt = now }
    } else d.view.zoom(d.mousePlayer, -Math.max(-3, Math.min(3, notches)), this.mx, this.my)
  }

  // ---- holding the mouse ----
  /** Asks the browser to hold the mouse. It only agrees just after a click or a key press. */
  lock(again = false) {
    if (!again) this.wish = performance.now()
    if (this.locked || this.asking || this.free) return
    const c = this.d.canvas as any; if (!c.requestPointerLock) { this.free = true; return }
    this.asking = true
    const ask = (o?: object) => new Promise<void>((yes, no) => {
      const r = o ? c.requestPointerLock(o) : c.requestPointerLock(); if (r?.then) { r.then(yes, no); return }
      // Older browsers answer with an event.
      document.addEventListener('pointerlockchange', () => yes(), { once: true }); document.addEventListener('pointerlockerror', no, { once: true }); setTimeout(no, 1500)
    })
    // Raw movement, without the system's acceleration, where the browser has it.
    ask({ unadjustedMovement: true }).catch((e) => e?.name === 'NotSupportedError' ? ask() : Promise.reject(e)).then(() => { this.again = 0 }, (e) => {
      // Just after Escape browsers refuse for about a second, so ask again. Where they always refuse, look without it.
      if (!this.ever && (++this.refusals >= 4 || e?.name === 'SecurityError')) this.free = true
      else if (performance.now() - this.wish < 3500) this.again = performance.now() + 300
    }).then(() => { this.asking = false })
  }
  unlock() { this.again = 0; if (this.locked) { this.letting = true; document.exitPointerLock?.() } }
  /** @internal */ frame(dt: number) {
    const d = this.d, now = performance.now(), wants = d.wantsMouse()
    if (this.locked && !wants) this.unlock()
    if (this.again && now > this.again) { this.again = 0; if (wants && (navigator as any).userActivation?.isActive !== false) this.lock(true) }
    // Where the page may not hold the mouse, resting it near the edge keeps the view turning.
    if (this.free && wants && this.inside && !Object.keys(d.g.tool).length) {
      const push = (v: number, size: number) => { const z = size * 0.12, k = v < z ? v / z - 1 : v > size - z ? 1 - (size - v) / z : 0; return k * Math.abs(k) }
      this.dx += push(this.mx, d.box.width) * 1100 * dt; this.dy += push(this.my, d.box.height) * 600 * dt
    }
    // The arrow goes away while it means nothing: looking around, resting, or playing with something else.
    const { usesPointer } = d.inputs, hide = !d.apart && (this.free && wants || (usesPointer ? d.kind(d.mousePlayer) !== 'keyboard' : d.playing() && now - this.movedAt > 2500))
    if (hide !== this.hidden) { this.hidden = hide; d.canvas.style.cursor = hide ? 'none' : '' }
  }

  /** Adds what these keys say to a player's step. */
  read(m: Mix, half: 'keys' | 'left' | 'right') {
    const { actions, usesMove, stepping } = this.d.inputs, on = this.on
    for (let i = 0; i < actions.length; i++) for (const k of actions[i][half]) if (on.is(k)) m.press(i)
    if (!usesMove && !stepping) return
    // Where the arrows step from thing to thing, W A S D may be busy moving the map.
    const busy = !usesMove && !!this.d.mousePlayer?.camera?.o.pan
    const pick = (way: string[]) => { for (let i = busy ? 1 : 0; i < 2; i++) if (half !== (i ? 'left' : 'right') && on.is(way[i])) return way[i]; return '' }, { up, down, left, right } = this.walk
    // With both of a pair held, the one pressed last wins: turning round never stops you.
    const way = (plus: string, minus: string) => plus && minus ? (on.at(plus) > on.at(minus) ? 1 : -1) : plus ? 1 : minus ? -1 : 0, x = way(pick(right), pick(left)), y = way(pick(up), pick(down))
    if (x || y) { const k = x && y ? Math.SQRT1_2 : 1; m.steer(x * k, y * k) }
  }
}
