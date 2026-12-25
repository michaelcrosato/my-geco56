// Fingers, keys and controllers at the moment they touch, not at the next picture. What they do travels in the bytes of the step, with its time, so that rules, replays and other machines see the same.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { t } from '../../ui/lines'

/** Where the time of each lane lies in the bytes of a step: fields that only games with aiming use. */
const SLOT = [4, 5, 6, 7, 36], UNIT = 0.002, TURN = 255 * UNIT
/** Second of the song in one byte: 0 says nothing, 1 to 255 goes round every half second. */
export const pack = (t: number) => 1 + ((Math.round(t / UNIT) % 255) + 255) % 255
/** The moment nearest to now that has this byte; a little ahead is possible, far ahead is not. */
export const unpack = (b: number, now: number) => { const x = (b - 1) * UNIT, k = Math.floor((now + 0.06 - x) / TURN); return x + k * TURN }

export interface Seen { /** Which player's lane lies under a point of the page. power: the button that lights it. */ (x: number, y: number, target: Element | null): { player: number; lane: number } | { player: number; power: true } | null }
interface Press { lane: number; down: boolean; t: number }

export class Hands {
  private queue = new Map<number, Press[]>(); private held = new Map<number, boolean[]>(); private power = new Set<number>(); private used = new Set<number>(); private off: (() => void)[] = []; private fingers = new Map<number, { player: number; lane: number }>(); private was = new Map<object, boolean[]>()
  /** song: second of the song at a moment of performance.now(), or undefined while nobody may play. */
  constructor(readonly g: Game, readonly lanes: number, readonly song: (ms: number) => number | undefined, readonly seen: Seen) {
    if (g.tool.hold) return
    const on = (t: EventTarget, k: string, fn: (e: any) => void) => { const o = { capture: true, passive: false }; t.addEventListener(k, fn, o); this.off.push(() => t.removeEventListener(k, fn, o)) }
    on(window, 'keydown', (e) => this.key(e, true)); on(window, 'keyup', (e) => this.key(e, false))
    on(g.root, 'pointerdown', (e: PointerEvent) => {
      if (e.button > 0 || !this.live(e)) return; const w = this.seen(e.clientX, e.clientY, e.target as Element); if (!w) return; if (e.pointerType !== 'mouse') e.preventDefault()
      if ('power' in w) { this.power.add(w.player); return } this.fingers.set(e.pointerId, w); this.add(w.player, w.lane, true, e)
    })
    // A finger that slides over to another lane lets the first one go and presses the next.
    on(g.root, 'pointermove', (e: PointerEvent) => { const f = this.fingers.get(e.pointerId); if (!f) return; const w = this.seen(e.clientX, e.clientY, null); if (!w || 'power' in w || w.player !== f.player || w.lane === f.lane) return; const old = f.lane; this.fingers.set(e.pointerId, w); this.add(w.player, w.lane, true, e); this.let(f.player, old, e) })
    const up = (e: PointerEvent) => { const f = this.fingers.get(e.pointerId); if (f) { this.fingers.delete(e.pointerId); this.let(f.player, f.lane, e) } }; on(window, 'pointerup', up); on(window, 'pointercancel', up)
    on(window, 'blur', () => this.free()); const timer = window.setInterval(() => this.pads(), 4); this.off.push(() => clearInterval(timer))
  }
  private when(e: Event) { const n = performance.now(), t = e.timeStamp; return t > 0 && t <= n + 1 && n - t < 400 ? t : n }
  private live(e: Event) { return this.song(this.when(e)) !== undefined }
  private let(p: number, lane: number, e: Event) { if (![...this.fingers.values()].some((f) => f.player === p && f.lane === lane)) this.add(p, lane, false, e) }
  private add(p: number, lane: number, down: boolean, e: Event | number) { const t = this.song(typeof e === 'number' ? e : this.when(e)); this.used.add(p); let q = this.queue.get(p); if (!q) this.queue.set(p, q = []); q.push({ lane, down, t: t ?? -1e9 }) }
  /** Everybody lets go. */ free() { this.fingers.clear(); for (const p of this.g.players) for (let l = 0; l < this.lanes; l++) if (this.held.get(p.index)?.[l]) this.add(p.index, l, false, performance.now()) }
  private people() { return this.g.players.filter((p) => p.local && !p.bot) }
  private lane(name: string) { return /^lane[1-5]$/.test(name) ? +name[4] - 1 : -1 }
  private key(e: KeyboardEvent, down: boolean) {
    if (e.repeat || e.ctrlKey || e.metaKey || down && !this.live(e)) return; const D = this.g.inputs.devices
    for (const p of this.people()) { const half = D.seat(p).keys; if (!half) continue; for (const a of this.g.inputs.actions) { const l = this.lane(a.name); if (l >= 0 && l < this.lanes && a[half].includes(e.code)) { this.add(p.index, l, down, e); return } } }
  }
  /** Browsers only say what a controller does when asked: often, so that a press is never a whole picture late. */
  private pads() {
    const D = this.g.inputs.devices; if (!D.pads.connected.length) return; const now = performance.now(), live = this.song(now) !== undefined; D.pads.poll()
    for (const p of this.people()) for (const pad of D.seat(p).pads) { const old = this.was.get(pad) ?? [], cur: boolean[] = []; for (const a of this.g.inputs.actions) { const l = this.lane(a.name); if (l >= 0 && l < this.lanes) cur[l] = a.pads.some((b) => pad.v[ORDER.indexOf(b)] > 0.4) } for (let l = 0; l < this.lanes; l++) if (!!cur[l] !== !!old[l] && (live || !cur[l])) this.add(p.index, l, !!cur[l], now); this.was.set(pad, cur) }
  }
  /** Writes what a player at this machine did into the bytes of this step. now: second of the song on this step. */
  sample(p: Player, v: DataView, now: number) {
    if (!p.local || p.bot || this.g.tool.hold) return; let bits = v.getUint32(0, true); const set = (name: string, on: boolean) => { const i = this.g.inputs.index.get(name); if (i !== undefined) bits = on ? bits | 1 << i : bits & ~(1 << i) }
    if (this.used.has(p.index)) {
      const q = this.queue.get(p.index)!, h = this.held.get(p.index) ?? []; this.held.set(p.index, h); for (const s of SLOT) v.setUint8(s, 0)
      for (let l = 0; l < this.lanes; l++) { const i = q.findIndex((x) => x.lane === l); if (i >= 0 && q[i].t <= now + 0.004) { const x = q.splice(i, 1)[0]; h[l] = x.down; if (now - x.t < 0.45) v.setUint8(SLOT[l], pack(x.t)) } set(`lane${l + 1}`, !!h[l]) }
    }
    if (this.power.delete(p.index)) set('power', true); v.setUint32(0, bits >>> 0, true)
  }
  /** The time that came with this step's change on a lane, or undefined. */
  static time(p: Player, lane: number, now: number) { const i = p.input, b = lane < 4 ? Math.round(i._values[lane] * 255) : Math.round(i.pointer.turn * 100) & 255; return b ? Math.min(now, unpack(b, now)) : now }
  end() { for (const f of this.off) f(); this.off = [] }
}
const ORDER = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right']

type Bind = { key: string[]; pad: string[]; halves: [string[], string[]] }
/** Which buttons play the lanes: under both hands, and on both halves of a keyboard two people share. */
export function lanesOn(lanes: number, arrows: boolean): Record<string, Bind & { label: string; icon: string; touch: false }> {
  const A = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'], K = (s: string) => s.split(' ').map((c) => c.length === 1 ? 'Key' + c : c)
  const keys: string[][] = arrows ? [['ArrowLeft', 'KeyD'], ['ArrowDown', 'KeyF'], ['ArrowUp', 'KeyJ'], ['ArrowRight', 'KeyK']] : lanes === 3 ? [['KeyF', 'ArrowLeft'], ['Space', 'ArrowDown'], ['KeyJ', 'ArrowRight']] : lanes === 5 ? [['KeyD'], ['KeyF'], ['Space'], ['KeyJ'], ['KeyK']] : K('D F J K').map((k, i) => [k, A[i]])
  const pad: string[][] = arrows ? [['left', 'x'], ['down', 'a'], ['up', 'y'], ['right', 'b']] : lanes === 3 ? [['left', 'lb'], ['a', 'down'], ['b', 'rb']] : lanes === 5 ? [['left', 'lt'], ['right', 'lb'], ['a', 'down'], ['x', 'rb'], ['b', 'rt']] : [['left', 'lt'], ['right', 'lb'], ['x', 'rb'], ['b', 'rt']]
  const L = lanes === 3 ? K('A S D') : lanes === 5 ? K('A S D F G') : K('A S D F'), R = lanes === 3 ? K('J K L') : lanes === 5 ? K('H J K L Semicolon') : K('J K L Semicolon'), names = arrows ? [t`Left` /* a control, max 10 */, t`Down` /* a control, max 10 */, t`Up` /* a control, max 10 */, t`Right` /* a control, max 10 */] : Array.from({ length: lanes }, (_, i) => t`Lane ${i + 1}` /* a control: one of the roads on which notes come, max 12 */), out: Record<string, any> = {}
  for (let i = 0; i < lanes; i++) out[`lane${i + 1}`] = { label: names[i], icon: arrows ? ['left', 'down', 'up', 'right'][i] : 'music', key: keys[i], pad: pad[i], touch: false, halves: [[L[i]], arrows || lanes === 4 ? [R[i], A[i]] : [R[i]]] }
  out.power = { label: t`Power` /* a control: doubles the points for a while, max 8 */, icon: 'star', key: keys.flat().includes('Space') ? ['Enter', 'ShiftLeft'] : ['Space', 'Enter'], pad: arrows ? ['rb', 'lb'] : ['y', 'up'], touch: false, halves: [['Space'], ['Enter', 'ShiftRight']] }; return out
}
