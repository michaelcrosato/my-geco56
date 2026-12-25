// Two ways to what a DualSense has beyond its buttons. In 52in1 the hub holds the controller and passes on what the player allows; elsewhere the page may open it through WebHID,
// once the player has said yes. What its reports hold, and where, is known from Linux (hid-playstation), and the effects of its triggers from work by Nielk1 (MIT).
import type { HubSettings, Three } from '../core/hub'
import { clamp } from '../core/math'

export interface TriggerOptions {
  /** 'resist' pushes back from `from` on, as a brake or a bowstring; 'weapon' gives way at `to`, as a gun does; 'vibrate' buzzes from `from` on. Default 'resist'. */
  kind?: 'resist' | 'weapon' | 'vibrate'
  /** Where it begins, 0 let go to 1 pulled through. Default 0.2. */
  from?: number
  /** For 'weapon': where it gives way. Default 0.3 further on. */
  to?: number
  /** How hard, 0 to 1. Default 0.5. */
  force?: number
  /** For 'vibrate': how often a second, 1 to 255. Default 30. */
  rate?: number
}
export interface Finger { id: number; /** 0 to 1 from the top left. */ x: number; y: number }
export type Extra = 'light' | 'triggers' | 'tilt' | 'touch' | 'speaker'
/** One way to a DualSense. */
export interface Link {
  /** It is there. */ readonly on: boolean
  /** Does it have this, and may the game use it? */ may(what: Extra): boolean
  /** How it turns, in degrees a second: x tips its front up (+), y turns it left (+), z rolls it left (+). */ readonly turn: Three
  /** What holds it up, in g: lying still 0, 1, 0; x grows as it rolls left, z as it tips away from you. */ readonly pull: Three
  readonly fingers: Finger[]
  /** The buttons that are down, as the Gamepad API counts them, one bit each. */ readonly buttons?: number
  /** null gives the light back. */ light(color: string | null): void
  trigger(side: 'left' | 'right', o: TriggerOptions | null): void
  speaker(ctx: BaseAudioContext): Promise<AudioNode | null>
}
const REST: Three = { x: 0, y: 0, z: 0 }, UP: Three = { x: 0, y: 1, z: 0 }

// ---- 52in1 ----
const FLAG = { light: 'lightbar', triggers: 'triggers', tilt: 'motion', touch: 'touchpad', speaker: 'speaker' } as const
/** The one that the hub holds. Its motion is only read where somebody needs it: from then on the hub no longer adds it to the stick. */
export class HubLink implements Link {
  constructor(private hub: HubSettings) {}
  private get d() { return this.hub.dualsense }
  get on() { return !!this.d?.connected }
  may(what: Extra) { return this.on && !!this.d![FLAG[what]] }
  get turn() { return this.may('tilt') ? this.d!.gyro ?? REST : REST }
  get pull() { return this.may('tilt') ? this.d!.accel ?? UP : UP }
  get fingers() { return this.may('touch') ? this.d!.touches ?? [] : [] }
  light(color: string | null) { if (this.may('light')) this.d!.light(color) }
  trigger(side: 'left' | 'right', o: TriggerOptions | null) { if (!this.may('triggers')) return; const t = o && full(o); this.d!.trigger(side, !t || !t.force ? null : t.kind === 'weapon' ? { kind: 'weapon', from: t.from, to: t.to, strength: t.force } : t.kind === 'vibrate' ? { kind: 'vibrate', from: t.from, strength: t.force, frequency: t.rate } : { kind: 'resist', from: t.from, strength: t.force }) }
  async speaker(ctx: BaseAudioContext) { return this.may('speaker') ? this.d!.openSpeaker(ctx) : null }
}
/** With everything that was left out. */
const full = (o: TriggerOptions) => { const from = clamp(o.from ?? 0.2); return { kind: o.kind ?? 'resist', from, to: clamp(o.to ?? from + 0.3, from, 1), force: clamp(o.force ?? 0.5), rate: Math.round(clamp(o.rate ?? 30, 1, 255)) } }

// ---- reports ----
/** What a report says. */
export interface Sense { turn: Three; pull: Three; fingers: Finger[]; buttons: number; /** Something is plugged into it: headphones. */ phones: boolean }
/** Vendor and products: the DualSense and the DualSense Edge. */
export const SONY = 0x054c, DUALSENSE = [0x0ce6, 0x0df2]
/** Bits a report has for its buttons, in the order of the Gamepad API: [byte, bit]. The direction pad is a number instead. */
const BITS: [number, number][] = [[7, 5], [7, 6], [7, 4], [7, 7], [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 6], [8, 7]], WAYS = [1, 9, 8, 10, 2, 6, 4, 5] /* up 1, down 2, left 4, right 8: from the top round to the right */
/** Reads what came in: over the cable report 1, over Bluetooth report 0x31, which has one byte more before it. Short reports hold only buttons. */
export function decode(id: number, d: DataView): Sense | undefined {
  const k = id === 0x31 && d.byteLength >= 64 ? 1 : id === 0x01 && d.byteLength >= 63 ? 0 : -1; if (k < 0) return
  const three = (at: number, unit: number) => { const [x, y, z] = [0, 2, 4].map((i) => d.getInt16(k + at + i, true) / unit); return { x, y, z } }, b = (at: number) => d.getUint8(k + at), hat = b(7) & 15, fingers: Finger[] = []; let buttons = 0
  BITS.forEach(([at, bit], i) => { if (b(at) >> bit & 1) buttons |= 1 << i }); if (hat < 8) buttons |= WAYS[hat] << 12; if (b(9) & 1) buttons |= 1 << 16; if (b(9) & 2) buttons |= 1 << 17
  for (const at of [32, 36]) { const c = b(at); if (!(c & 0x80)) fingers.push({ id: c & 0x7f, x: (b(at + 1) | (b(at + 2) & 15) << 8) / 1919, y: (b(at + 2) >> 4 | b(at + 3) << 4) / 1079 }) }
  return { turn: three(15, 16.384), pull: three(21, 8192), fingers, buttons, phones: !!(b(53) & 1) }
}
/** The eleven bytes of a trigger: its way, then its travel in ten zones, with three bits of force for each. */
export function effect(o: TriggerOptions | null): Uint8Array {
  const out = new Uint8Array(11); out[0] = 0x05; if (!o) return out; const t = full(o); if (t.force <= 0) return out
  const force = Math.round(t.force * 7), zone = (v: number, a: number, b: number) => clamp(Math.round(v * 9), a, b)
  if (t.kind === 'weapon') { const a = zone(t.from, 2, 7), z = 1 << a | 1 << Math.max(a + 1, zone(t.to, 3, 8)); out.set([0x25, z & 255, z >> 8, force]); return out }
  let zones = 0, all = 0; for (let i = zone(t.from, 0, 9); i < 10; i++) { zones |= 1 << i; all += force * 2 ** (3 * i) } // thirty bits: too many for << to count on
  out[0] = t.kind === 'vibrate' ? 0x26 : 0x21; out[1] = zones & 255; out[2] = zones >> 8; for (let i = 0; i < 4; i++) out[3 + i] = Math.floor(all / 256 ** i) & 255
  if (t.kind === 'vibrate') out[9] = t.rate; return out
}
let table: Uint32Array | undefined
/** The sum that a report over Bluetooth ends with. */
export function crc32(bytes: Iterable<number>) {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n })
  let c = 0xffffffff; for (const b of bytes) c = table[(c ^ b) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0
}
/** What a report asks for. What is left out stays as it is. */
export interface Wish { light?: string; left?: TriggerOptions | null; right?: TriggerOptions | null; /** Lets the page have the light, which the controller keeps at first. */ begin?: boolean; /** Sound of the right channel to its own speaker. */ speaker?: boolean }
export function encode(w: Wish, bluetooth: boolean, count = 0): [id: number, data: Uint8Array<ArrayBuffer>] {
  const c = new Uint8Array(47); if (w.right !== undefined) { c[0] |= 4; c.set(effect(w.right), 10) } if (w.left !== undefined) { c[0] |= 8; c.set(effect(w.left), 21) }
  if (w.light) { c[1] |= 4; const n = parseInt(w.light.slice(1), 16); c.set([n >> 16 & 255, n >> 8 & 255, n & 255], 44) } if (w.begin) { c[38] |= 2; c[41] = 2 } if (w.speaker) { c[0] |= 0xa0; c[1] |= 0x80; c[5] = 0x64; c[7] = 0x30; c[37] = 2 }
  if (!bluetooth) return [0x02, c]; const d = new Uint8Array(77); d[0] = (count & 15) << 4; d[1] = 0x10; d.set(c, 2); new DataView(d.buffer).setUint32(73, crc32([0xa2, 0x31, ...d.subarray(0, 73)]), true); return [0x31, d]
}

// ---- WebHID ----
/** As much of WebHID as is used here; not every browser has it, nor does TypeScript. */
export interface HidDevice extends EventTarget { vendorId: number; productId: number; productName?: string; opened: boolean; collections?: { outputReports?: { reportId: number }[] }[]; open(): Promise<void>; close?(): Promise<void>; sendReport(id: number, data: BufferSource): Promise<void>; receiveFeatureReport(id: number): Promise<DataView> }
interface Hid extends EventTarget { getDevices(): Promise<HidDevice[]>; requestDevice(o: { filters: object[] }): Promise<HidDevice[]> }
export const hid = (): Hid | undefined => (navigator as { hid?: Hid }).hid
export const isDualSense = (d?: HidDevice): d is HidDevice => !!d && d.vendorId === SONY && DUALSENSE.includes(d.productId)

/** One that the page has opened itself. */
export class HidLink implements Link {
  on = false; readonly bluetooth: boolean; private now?: Sense; private wish: Wish = {}; private sent: Wish = {}; private busy = false; private count = 0
  constructor(readonly device: HidDevice) { this.bluetooth = !!device.collections?.some((c) => c.outputReports?.some((r) => r.reportId === 0x31)); device.addEventListener('inputreport', (e) => { const { reportId, data } = e as Event & { reportId: number; data: DataView }, s = decode(reportId, data); if (s) this.now = s }) }
  async open() {
    try { if (!this.device.opened) await this.device.open(); this.on = true; if (this.bluetooth) await this.device.receiveFeatureReport(0x05).catch(() => { /* asking for this makes it send whole reports */ }); await this.send({ begin: true }) } catch { this.on = false }
    return this.on
  }
  gone() { this.on = false; this.now = undefined; this.sent = {}; this.wish = {} }
  may(what: Extra) { return this.on && (what !== 'speaker' || !!this.out) }
  get turn() { return this.now?.turn ?? REST }
  get pull() { return this.now?.pull ?? UP }
  get fingers() { return this.now?.fingers ?? [] }
  get buttons() { return this.now?.buttons ?? 0 }
  light(color: string | null) { this.want({ light: color ?? '#0000ff' }) } // it cannot be asked for its own: a clear blue, as when it is connected
  trigger(side: 'left' | 'right', o: TriggerOptions | null) { this.want({ [side]: o }) }
  private want(w: Wish) { Object.assign(this.wish, w); void this.flush() }
  /** Sends what has changed since the last report; while one is on its way the next one waits and takes all of it along. */
  private async flush() {
    if (this.busy || !this.on) return; const { wish, sent } = this, fresh: Wish = {}; for (const k of ['light', 'left', 'right'] as const) if (k in wish && JSON.stringify(wish[k]) !== JSON.stringify(sent[k])) Object.assign(fresh, { [k]: wish[k] })
    if (!Object.keys(fresh).length) return; this.busy = true; Object.assign(sent, fresh); await this.send(fresh); this.busy = false; void this.flush()
  }
  private send(w: Wish) { const [id, d] = encode(w, this.bluetooth, this.count++); return this.device.sendReport(id, d).catch(() => { /* it was pulled out just now */ }) }

  // ---- its speaker: a sound card of its own, as long as a cable is in ----
  private out?: string; private node?: Promise<AudioNode | null>
  /** Browsers name sound cards only to pages that may use the microphone. */
  async find() { try { const list = await navigator.mediaDevices.enumerateDevices(), d = list.find((x) => x.kind === 'audiooutput' && /dualsense|wireless controller/i.test(x.label)); this.out = !this.bluetooth && 'setSinkId' in HTMLMediaElement.prototype ? d?.deviceId : undefined } catch { /* no sound cards to be seen */ } }
  speaker(ctx: BaseAudioContext) {
    return this.node ??= (async () => {
      if (!this.out || !('createMediaStreamDestination' in ctx)) return null; const to = (ctx as AudioContext).createMediaStreamDestination(), el = new Audio() as HTMLAudioElement & { setSinkId(id: string): Promise<void> }; el.srcObject = to.stream
      try { await el.setSinkId(this.out); await el.play(); await this.send({ speaker: !this.now?.phones }); return to } catch { this.node = undefined; return null }
    })()
  }
}
