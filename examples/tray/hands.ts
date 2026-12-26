// Input of our own: a mouse, fingers, keys and controllers all end up as one wish, how the tray should stand on the screen.
// Alone one tips it with whatever one likes. Together each of two people has one direction of it.
import type { Game } from 'geco'

export type Device = 'mouse' | 'touch' | 'keys' | 'left-keys' | 'right-keys' | 'left-thumb' | 'right-thumb' | `pad${number}`
type Pair = [number, number]
const KEYS: Record<string, [Device, number, number]> = {
  KeyA: ['left-keys', -1, 0], KeyD: ['left-keys', 1, 0], KeyW: ['left-keys', 0, 1], KeyS: ['left-keys', 0, -1],
  ArrowLeft: ['right-keys', -1, 0], ArrowRight: ['right-keys', 1, 0], ArrowUp: ['right-keys', 0, 1], ArrowDown: ['right-keys', 0, -1],
}
const PULL = 76                                  // pixels a finger goes for the whole way

/** Who tips which way when two carry it: the first left and right, the second away and near. Stays while the page is open. */
export const seats: { list: Device[] } = { list: [] }

export class Hands {
  /** -1 to 1, right and away from us. */
  readonly wish = { x: 0, y: 0 }
  /** What was used last: decides which advice is shown. */
  last: Device
  private keys = new Set<string>()
  private mouse?: Pair
  private fingers = new Map<number, { x: number; y: number; dx: number; dy: number; side: Device }>()
  private started = new Map<string, boolean>()

  constructor(private readonly g: Game, private readonly two: boolean, readonly onPause: () => void) {
    const stop = new AbortController(), on = { signal: stop.signal }
    this.last = g.player.device === 'gamepad' ? 'pad0' : g.ui.touch ? 'touch' : 'mouse'      // the engine knows what pressed the button of our title
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat && !g.ui.busy) onPause(); return }
      if (KEYS[e.code]) { this.keys.add(e.code); this.last = 'keys'; e.preventDefault() }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.add('Shift')
    }, on)
    addEventListener('keyup', (e) => { this.keys.delete(e.code.startsWith('Shift') ? 'Shift' : e.code) }, on)
    addEventListener('blur', () => { this.keys.clear(); this.fingers.clear() }, on)
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || g.ui.busy || (e.target as HTMLElement).closest('button')) return
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, dx: 0, dy: 0, side: e.clientX < innerWidth / 2 ? 'left-thumb' : 'right-thumb' }); this.last = 'touch'
    }, on)
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') {
        const r = Math.min(innerWidth, innerHeight) * 0.36
        this.mouse = [(e.clientX - innerWidth / 2) / r, (innerHeight / 2 - e.clientY) / r]; this.last = 'mouse'; return
      }
      const f = this.fingers.get(e.pointerId); if (f) { f.dx = (e.clientX - f.x) / PULL; f.dy = (f.y - e.clientY) / PULL }
    }, on)
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { this.fingers.delete((e as PointerEvent).pointerId) }, on)
    g.onEnd(() => stop.abort())
  }

  /** What one device asks for just now, or nothing. */
  private ask(d: Device): Pair | undefined {
    if (d === 'mouse') return this.mouse
    if (d.startsWith('pad')) {
      const p = navigator.getGamepads()[Number(d.slice(3))]; if (!p) return undefined
      const b = (i: number) => (p.buttons[i]?.pressed ? 1 : 0), x = p.axes[0] + b(15) - b(14), y = -p.axes[1] + b(12) - b(13)
      return Math.hypot(x, y) < 0.12 ? undefined : [x, y]
    }
    if (d === 'touch' || d.endsWith('thumb')) { for (const f of this.fingers.values()) if (d === 'touch' || f.side === d) return [f.dx, f.dy]; return undefined }
    let x = 0, y = 0
    for (const [code, [side, kx, ky]] of Object.entries(KEYS)) if (this.keys.has(code) && (d === 'keys' || d === side)) { x += kx; y += ky }
    const soft = this.keys.has('Shift') ? 0.45 : 1
    return x || y ? [x * soft, y * soft] : undefined
  }

  step(): void {
    const { wish, g } = this
    for (const p of navigator.getGamepads()) if (p) {
      const start = !!p.buttons[9]?.pressed; if (start && !this.started.get(p.id + p.index) && !g.ui.busy) this.onPause(); this.started.set(p.id + p.index, start)
      if (Math.hypot(p.axes[0], p.axes[1]) > 0.3) this.last = `pad${p.index}`
    }
    if (g.ui.busy) { wish.x = wish.y = 0; return }
    let x = 0, y = 0
    if (this.two && seats.list.length === 2) { x = this.ask(seats.list[0])?.[0] ?? 0; const b = this.ask(seats.list[1]); y = b ? (Math.abs(b[1]) >= Math.abs(b[0]) ? b[1] : 0) : 0 }
    else {
      const pads = [...navigator.getGamepads()].filter((p) => !!p).map((p) => `pad${p!.index}` as Device)
      const hand = this.ask('touch') ?? this.ask('keys') ?? pads.map((p) => this.ask(p)).find((v) => v) ?? (this.last === 'mouse' ? this.mouse : undefined)
      if (hand) [x, y] = hand
    }
    const far = Math.max(1, Math.hypot(x, y)); wish.x = x / far; wish.y = y / far
  }
}

/** Hears the first press of any device, for the people who take a handle each. Gives a function that ends it. */
export function listen(g: Game, fn: (d: Device) => void): () => void {
  const stop = new AbortController(), on = { signal: stop.signal, capture: true }, held = new Set<number>()
  addEventListener('keydown', (e) => { const k = KEYS[e.code]; if (k) fn(k[0]) }, on)
  addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) fn(e.pointerType === 'touch' ? (e.clientX < innerWidth / 2 ? 'left-thumb' : 'right-thumb') : 'mouse') }, on)
  for (const p of navigator.getGamepads()) if (p?.buttons.some((b) => b.pressed)) held.add(p.index)
  const off = g.frame(() => {
    for (const p of navigator.getGamepads()) if (p) {
      const any = p.buttons.some((b) => b.pressed) || Math.hypot(p.axes[0], p.axes[1]) > 0.6
      if (any && !held.has(p.index)) { held.add(p.index); fn(`pad${p.index}`) } else if (!any) held.delete(p.index)
    }
  })
  return () => { stop.abort(); off() }
}
