// Timing. A guest plays what the host has sent as close behind as the connection allows, never running dry and never jumping;
// the host takes each guest's input as soon as it can without missing any.
import { FRAME_BYTES } from '../input/input'

/** How fast a guest moves through the steps it holds. */
export class Pace {
  /** Steps kept in hand on top of what the last second needed. Grows when it runs dry, shrinks slowly. */ margin = 0.6
  /** Times it ran dry. */ dry = 0
  private clock = 0; private lows = [Infinity]; private t = 0; private holding = false
  /** Forget what was learned: after a scene change or a new host. */
  reset() { this.clock = 0; this.lows = [Infinity]; this.t = 0; this.holding = false }
  /**
   * pos: steps played, with the fraction. end: steps held. dt: real seconds. rate: steps per second the host is making.
   * Returns how far to move on, in steps.
   */
  move(pos: number, end: number, dt: number, rate: number): number {
    const usual = dt * rate; this.clock += usual; this.t += dt
    if (this.t > 0.15) { this.t = 0; this.lows.unshift(Infinity); if (this.lows.length > 8) this.lows.pop() }
    // How far the steps we hold are ahead of a steady clock. The least of the last second says where it is safe to be.
    this.lows[0] = Math.min(this.lows[0], end - this.clock)
    const off = this.clock + Math.min(...this.lows) - this.margin - pos
    this.margin = Math.max(0.6, this.margin - dt * 0.12)
    let go = usual; const far = Math.abs(off)
    if (far > 0.5) go += off > 20 ? Math.min(off, usual * (off - 14) * 0.12) : Math.sign(off) * Math.min((far - 0.5) * 4 * dt, usual * (off > 0 ? 0.12 + far * 0.012 : 0.12))
    if (pos + go <= end) { this.holding = false; return Math.max(0, go) }
    if (!this.holding) { this.holding = true; if (usual > 0) { this.dry++; this.margin = Math.min(9, this.margin + 0.8) } }
    return Math.max(0, end - pos)
  }
}

// What the bytes of an input frame mean (engine/input/input.ts). Buttons 0-3, triggers 4-7, stick 8-9, yaw and pitch 10-13,
// flags 14 (1 pointer shown, 2 down, 4 pressed, 8 released, 16 tap, the rest names the device), pointer 16-19 and 22-35, right button and views 37, a script's way 40.
const ONCE = 4 | 8 | 16, SAME = [0, 1, 2, 3, 37, 40].filter((i) => i < FRAME_BYTES)
/** Amounts that belong to one step and add up: zoom, drags, two fingers turning, looking about. */
const SUMS = [15, 20, 21, 36, 38, 39].filter((i) => i < FRAME_BYTES)
/** A player who does nothing and looks along +Z. */
export const blank = () => { const f = new Uint8Array(FRAME_BYTES); f[11] = 128; return f }
/** The same input held for another step: without what happens only once. */
function held(f: Uint8Array) { const c = f.slice(); for (let i = 0; i < c.length; i += FRAME_BYTES) { c[i + 14] &= ~ONCE; for (const k of SUMS) c[i + k] = 0 } return c }
/** Hands off everything, still looking the same way: while the player's own menu is open. */
export function rest(f: Uint8Array) { f.fill(0, 0, 10); f[14] &= ~(ONCE | 2); for (const k of SUMS) f[k] = 0; return f }
const signed = (v: number) => v << 24 >> 24
/** Lets b stand for both a and b. Not if a press or a tap would get lost. */
function absorb(a: Uint8Array, b: Uint8Array): boolean {
  for (let i = 0; i < a.length; i += FRAME_BYTES) if (a[i + 14] & ONCE || SAME.some((k) => a[i + k] !== b[i + k])) return false
  for (let i = 0; i < a.length; i += FRAME_BYTES) for (const k of SUMS) b[i + k] = Math.max(-127, Math.min(127, signed(a[i + k]) + signed(b[i + k])))
  return true
}
/** The host's queue of one guest's input. */
export class Feed {
  /** Number of the last input received, and of the last one used. */ seq = 0; used = 0
  /** Steps on which nothing new was there in time. */ late = 0
  private q: [number, Uint8Array][] = []; private last: Uint8Array; private low = Infinity; private wait = 60; private extra = 0; private heap = 0
  constructor(readonly seats: number) { this.last = new Uint8Array(seats * FRAME_BYTES); for (let i = 0; i < seats; i++) this.last.set(blank(), i * FRAME_BYTES) }
  add(seq: number, f: Uint8Array) { if (seq > this.seq) { this.seq = seq; this.q.push([seq, f]); if (this.q.length > 90) this.thin() } }
  /** Far behind, as after a stutter: what waits is merged, so that no press gets lost. What is older than five seconds is forgotten. */
  private thin() { const old = this.q.splice(0, 60).filter(([n]) => n > this.seq - 300), next = this.q[0]; this.q.unshift(...old.filter((x, i) => !absorb(x[1], (old[i + 1] ?? next)[1]))) }
  private take() { const [n, f] = this.q.shift()!; this.used = n; return f }
  /** The input for the next step. If it is late the guest goes on doing what they did: nobody waits. */
  next(): Uint8Array {
    if (!this.q.length) { if (this.seq) this.late++; this.wait = 150; this.low = Infinity; this.extra = 0; return held(this.last) }
    let f = this.take()
    // Input that was waiting all through the last second only makes the guest's actions show later: merge that many steps into others.
    this.low = Math.min(this.low, this.q.length); if (--this.wait <= 0) { this.extra = this.low; this.wait = 60; this.low = Infinity }
    // A whole heap of it, as after a hiccup, goes sooner.
    this.heap = this.q.length > 12 ? this.heap + 1 : 0; if (this.heap > 25) { this.extra = Math.max(this.extra, this.q.length - 8); this.heap = 0 }
    for (let n = this.extra > 12 ? 4 : 1; n > 0 && this.extra > 0 && this.q.length && absorb(f, this.q[0][1]); n--) { f = this.take(); this.extra-- }
    return this.last = f
  }
}
