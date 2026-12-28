// Game controllers: any make, plugged in or out at any time, all read as if they were the same.
import type { Devices, Mix } from './devices'
import { LONG, PAD_EXTRAS, type PadButton } from './actions'

export type PadFamily = 'xbox' | 'playstation' | 'nintendo'
type Name = PadButton | 'start'
/** What every controller has, in the order of the Gamepad API, and what only some have. */
const ORDER: Name[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right', ...PAD_EXTRAS], COMMON = 16
export const PAD = Object.fromEntries(ORDER.map((n, i) => [n, i])) as Record<Name, number>
/** Is it a side of the direction pad? */
export const isWay = (k: number) => k >= PAD.up && k <= PAD.right

/** Where a controller that browsers do not know keeps its buttons (in ORDER, -1 for none), sticks, trigger axes and direction pad. */
interface Layout { b: number[]; s: [number, number, number, number]; t?: [number, number]; hat?: number | [number, number] }
const LAYOUTS: Record<string, Layout> = {
  // Linux: Xbox style, PlayStation, Nintendo.
  xpad: { b: [0, 1, 2, 3, 4, 5, -1, -1, 6, 7, 9, 10], s: [0, 1, 3, 4], t: [2, 5], hat: [6, 7] },
  sony: { b: [0, 1, 3, 2, 4, 5, 6, 7, 8, 9, 11, 12], s: [0, 1, 3, 4], t: [2, 5], hat: [6, 7] },
  switch: { b: [0, 1, 3, 2, 5, 6, 7, 8, 9, 10, 12, 13], s: [0, 1, 2, 3], hat: [4, 5] },
  // Plain USB controllers, as Windows and macOS show them: left, bottom, right, top; or top, right, bottom, left.
  plain: { b: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11], s: [0, 1, 2, 5], hat: 9 },
  cheap: { b: [2, 1, 3, 0, 4, 5, 6, 7, 8, 9, 10, 11], s: [0, 1, 2, 5], hat: 9 },
}
const ids = (id: string) => { const m = /vendor:\s*([0-9a-f]{4})\s*product:\s*([0-9a-f]{4})/i.exec(id) ?? /^([0-9a-f]{3,4})-([0-9a-f]{3,4})-/i.exec(id); return m ? [m[1].padStart(4, '0').toLowerCase(), m[2].padStart(4, '0').toLowerCase()] : ['', ''] }
export function familyOf(id: string): PadFamily {
  const [vendor] = ids(id)
  if (vendor === '057e' || /nintendo|switch|joy-?con/i.test(id)) return 'nintendo'
  if (vendor === '045e' || /xbox|xinput|microsoft/i.test(id)) return 'xbox'
  return vendor === '054c' || /playstation|dual ?(shock|sense)|sony|ps[2345]\b|^wireless controller/i.test(id) ? 'playstation' : 'xbox'
}
function layoutOf(gp: Gamepad): Layout {
  const [vendor] = ids(gp.id), family = familyOf(gp.id)
  if (vendor === '0079' || vendor === '0810' || vendor === '081f') return LAYOUTS.cheap
  if (family === 'nintendo' && gp.buttons.length >= 14) return LAYOUTS.switch
  if (gp.axes.length === 8 || (gp.axes.length >= 6 && gp.buttons.length <= 11)) return family === 'playstation' || gp.buttons.length >= 13 ? LAYOUTS.sony : LAYOUTS.xpad
  return LAYOUTS.plain
}

/** Takes away the wobble around the middle and the last bit before the rim, all round alike. power above 1 gives finer control near the middle. */
export function shapeStick(x: number, y: number, dead: number, power: number, out: { x: number; y: number }) {
  const l = Math.hypot(x, y), k = l <= dead ? 0 : Math.min(1, (l - dead) / (0.95 - dead)) ** power / l
  out.x = x * k; out.y = y * k; return out
}

/** One controller as the engine sees it. */
export interface Pad {
  index: number; id: string; family: PadFamily; on: boolean; /** It has motors. */ shakes: boolean
  /** 0..1 for each button, in PAD order. */ v: Float32Array
  /** When it was last used. */ usedAt: number
  /** Left stick, right stick: x right, y up. */ left: { x: number; y: number }; right: { x: number; y: number }
  /** @internal */ was: Float32Array; mute: boolean[]; downAt: number[]; latch: boolean; /** Stick clicks switched on. */ flip: boolean[]; /** Steps for which one that crouches has been held. */ steady: number; layout?: Layout; awake: boolean[]; shake: number; until: number
}

export class Pads {
  readonly all: Pad[] = []
  /** Goes up whenever one comes or goes. */ version = 0
  constructor(private d: Devices) {
    d.ears.add(window, 'gamepadconnected gamepaddisconnected', () => this.poll())
  }
  get connected() { return this.all.filter((p) => p?.on) }
  /** Reads every controller, and tells the menus and the device switch about new presses. */
  poll() {
    let raw: readonly (Gamepad | null)[] = []
    try { raw = navigator.getGamepads?.() ?? [] } catch { /* not allowed in this frame */ }
    for (let i = 0; i < Math.max(raw.length, this.all.length); i++) {
      const gp = raw[i]; let p = this.all[i]
      if (!gp || !gp.connected) { if (p?.on) { p.on = false; p.v.fill(0); p.left.x = p.left.y = p.right.x = p.right.y = 0; this.version++; this.d.padGone(p) } continue }
      if (!p || p.id !== gp.id || !p.on) {
        p = this.all[i] = {
          index: i, id: gp.id, family: familyOf(gp.id), layout: gp.mapping === 'standard' ? undefined : layoutOf(gp), on: true, shakes: !!(gp.vibrationActuator ?? gp.hapticActuators?.length), usedAt: 0,
          v: new Float32Array(ORDER.length), was: new Float32Array(ORDER.length), left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, mute: [], downAt: [], latch: false, flip: [], steady: 0, awake: [], shake: 0, until: 0,
        }
        this.version++; this.d.padCame(p)
      }
      this.read(p, gp); this.d.extras.feed(p, gp)
      for (let k = 0; k < ORDER.length; k++) {
        const now = p.v[k] > 0.5; if (now === p.was[k] > 0.5) continue
        p.was[k] = now ? 1 : 0
        if (now) { p.downAt[k] = performance.now(); if (k === PAD.l3) p.latch = true; if (k === PAD.l3 || k === PAD.r3) p.flip[k] = !p.flip[k] } else p.mute[k] = false
        this.d.pad(p, ORDER[k], now)
      }
      if (Math.hypot(p.left.x, p.left.y) > 0.4 || Math.hypot(p.right.x, p.right.y) > 0.4) this.d.padMoved(p)
    }
  }
  private read(p: Pad, gp: Gamepad) {
    const L = p.layout, b = gp.buttons, ax = gp.axes, val = (i: number) => { const x = b[i]; return !x ? 0 : typeof x === 'number' ? x : Math.max(x.value, x.pressed ? 1 : 0) }
    if (!L) for (let i = 0; i < COMMON; i++) p.v[i] = i === PAD.lt || i === PAD.rt ? (b[i]?.value ?? 0) || (b[i]?.pressed ? 1 : 0) : val(i)
    else {
      for (let i = 0; i < 12; i++) p.v[i] = L.b[i] < 0 ? 0 : val(L.b[i])
      // Trigger axes rest at -1, but say 0 until they are first touched.
      L.t?.forEach((a, i) => { const t = ax[a] ?? 0; if (t < -0.5) p.awake[i] = true; p.v[PAD.lt + i] = Math.max(p.v[PAD.lt + i], p.awake[i] ? (t + 1) / 2 : Math.max(0, t)) })
      let u = 0, d = 0, l = 0, r = 0
      if (Array.isArray(L.hat)) { const x = ax[L.hat[0]] ?? 0, y = ax[L.hat[1]] ?? 0; l = +(x < -0.5); r = +(x > 0.5); u = +(y < -0.5); d = +(y > 0.5) }
      // A single axis goes round the clock in steps of 2/7 and rests outside -1..1.
      else if (L.hat !== undefined && Math.abs(ax[L.hat] ?? 9) <= 1.01) { const s = Math.round((ax[L.hat] + 1) * 3.5); u = +(s === 7 || s <= 1); r = +(s >= 1 && s <= 3); d = +(s >= 3 && s <= 5); l = +(s >= 5 && s <= 7) }
      if (b.length > 15) { u ||= val(12); d ||= val(13); l ||= val(14); r ||= val(15) }
      p.v[PAD.up] = u; p.v[PAD.down] = d; p.v[PAD.left] = l; p.v[PAD.right] = r
    }
    const [lx, ly, rx, ry] = L ? L.s : [0, 1, 2, 3]
    shapeStick(ax[lx] ?? 0, -(ax[ly] ?? 0), 0.16, 1.15, p.left); shapeStick(ax[rx] ?? 0, -(ax[ry] ?? 0), 0.13, 1.9, p.right)
  }
  /** A button pressed just now chose something in a menu: it counts again once it is let go. */
  settle(which: (Pad | null | undefined)[] = this.all) { const now = performance.now(); for (const p of which) if (p) { p.latch = false; p.flip = []; for (let k = 0; k < ORDER.length; k++) if (p.v[k] > 0.3 && now - (p.downAt[k] ?? 0) < 600) p.mute[k] = true } }
  is(p: Pad, k: number) { return p.v[k] > 0.5 && !p.mute[k] }

  /** Adds what this controller says to a player's step. */
  step(m: Mix, p: Pad, /** Can a crouch that was only tapped go on? */ low = true) {
    const { actions, usesMove, usesPointer, stepping } = this.d.inputs; let dpad = true
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i]; let v = 0
      for (const b of a.pads) {
        const k = PAD[b]; if (isWay(k)) dpad = false
        // With a cursor on the screen the bottom button clicks, and that is all it does.
        if (p.mute[k] || (k === PAD.a && usesPointer && !stepping)) continue
        if (a.toggle && (k === PAD.l3 || k === PAD.r3)) { const on = p.v[k] > 0.5; if (a.brief) { p.steady = on ? p.steady + 1 : 0; if (!low || p.steady > LONG) p.flip[k] = false } if (p.flip[k] || a.brief && on) v = 1; continue }
        const trigger = k === PAD.lt || k === PAD.rt
        v = Math.max(v, a.analog && trigger ? Math.max(0, (p.v[k] - 0.05) / 0.93) : p.v[k] > (trigger ? 0.35 : 0.5) ? 1 : 0)
      }
      // Sprint is a click, not a hold: it lasts until the stick comes back.
      if (a.pads[0] === 'l3' && a.touch === 'stick') { if (Math.hypot(p.left.x, p.left.y) < 0.35) p.latch = false; else if (p.latch) v = 1 }
      if (v) m.press(i, Math.min(1, v))
    }
    if (!usesMove && !stepping) return
    // The direction pad walks too, unless the game gave it something else to do.
    if (dpad) { const x = +this.is(p, PAD.right) - +this.is(p, PAD.left), y = +this.is(p, PAD.up) - +this.is(p, PAD.down); if (x || y) { const k = x && y ? Math.SQRT1_2 : 1; m.steer(x * k, y * k) } }
    m.steer(p.left.x, p.left.y); this.d.extras.steer(m, p)
  }

  /** Shakes a controller, with its heavy motor and its fine one. A weaker shake does not cut off a stronger one. */
  rumble(p: Pad, low: number, high: number, seconds: number) {
    const now = performance.now(), strength = Math.max(low, high / 1.2); if (now < p.until && strength < p.shake * 0.8) return
    p.shake = strength; p.until = now + seconds * 1000
    let gp: any; try { gp = navigator.getGamepads()[p.index] } catch { return }
    const ms = Math.min(5000, Math.max(16, seconds * 1000)), done = (r: any) => r?.catch?.(() => { /* it was unplugged */ })
    if (gp?.vibrationActuator?.playEffect) done(gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: low, weakMagnitude: high }))
    else done(gp?.hapticActuators?.[0]?.pulse?.(strength, ms))
  }
}
