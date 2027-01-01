// Bytes on the wire: small numbers, only what changed in the players' input, and the log of every step since the scene began.
import { FRAME_BYTES } from '../input/input'

const te = new TextEncoder(), td = new TextDecoder()
/** Writes bytes one after another. */
export class Writer {
  private b: Uint8Array; n = 0
  constructor(size = 256) { this.b = new Uint8Array(size) }
  private room(k: number) { if (this.n + k > this.b.length) { const c = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); c.set(this.b); this.b = c } }
  u8(v: number) { if (this.n >= this.b.length) this.room(1); this.b[this.n++] = v; return this }
  u16(v: number) { return this.u8(v & 255).u8(v >> 8 & 255) }
  u32(v: number) { return this.u16(v & 65535).u16(v >>> 16) }
  /** A whole number from 0 up. Below 128 it takes one byte. */
  num(v: number) { while (v > 127) { this.u8(v % 128 | 128); v = Math.floor(v / 128) } return this.u8(v) }
  bytes(a: Uint8Array) { this.room(a.length); this.b.set(a, this.n); this.n += a.length; return this }
  /** Bytes with their length in front. */
  block(a: Uint8Array) { return this.num(a.length).bytes(a) }
  json(o: any) { return this.block(te.encode(JSON.stringify(o))) }
  /** Changes a byte written before. */
  patch(at: number, v: number) { this.b[at] = v }
  done() { return this.b.slice(0, this.n) }
}
/** Reads them back. Stops with an error at the end, so a broken packet can never be half understood. */
export class Reader {
  n = 0
  constructor(readonly b: Uint8Array) {}
  get left() { return this.b.length - this.n }
  u8() { if (this.n >= this.b.length) throw new RangeError('packet too short'); return this.b[this.n++] }
  u16() { return this.u8() | this.u8() << 8 }
  u32() { return (this.u16() | this.u16() << 16) >>> 0 }
  num() { let v = 0, m = 1, c: number; do { c = this.u8(); v += (c & 127) * m; m *= 128 } while (c & 128); return v }
  bytes(k: number) { if (k > this.left) throw new RangeError('packet too short'); return this.b.subarray(this.n, this.n += k) }
  block() { return this.bytes(this.num()) }
  json() { return JSON.parse(td.decode(this.block())) }
}
export const toText = (b: Uint8Array) => td.decode(b), toBytes = (s: string) => te.encode(s)
export const hex = (b: Uint8Array) => { let s = ''; for (const x of b) s += (x < 16 ? '0' : '') + x.toString(16); return s }
export const unhex = (s: string) => Uint8Array.from({ length: s.length >> 1 }, (_, i) => parseInt(s.slice(i * 2, i * 2 + 2), 16))
export const base64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s) }
export const unbase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// ---- input ----
const GROUPS = Math.ceil(FRAME_BYTES / 8)
/** Writes the bytes that differ between two input frames: 1 byte if nothing changed, about 5 while someone looks around. */
export function putChange(w: Writer, was: Uint8Array, now: Uint8Array) {
  const at = w.n; let groups = 0; w.u8(0)
  for (let g = 0; g < GROUPS; g++) {
    const from = g * 8, to = Math.min(FRAME_BYTES, from + 8); let mask = 0
    for (let i = from; i < to; i++) if (was[i] !== now[i]) mask |= 1 << i - from
    if (mask) { groups |= 1 << g; w.u8(mask); for (let i = from; i < to; i++) if (mask >> i - from & 1) w.u8(now[i]) }
  }
  w.patch(at, groups)
}
/** Applies what putChange wrote. */
export function getChange(r: Reader, frame: Uint8Array) {
  const groups = r.u8()
  for (let g = 0; g < GROUPS; g++) if (groups >> g & 1) { const mask = r.u8(); for (let i = 0; i < 8; i++) if (mask >> i & 1) { const v = r.u8(); if (g * 8 + i < FRAME_BYTES) frame[g * 8 + i] = v } }
}
export const sameFrame = (a: Uint8Array, b: Uint8Array) => { for (let i = 0; i < FRAME_BYTES; i++) if (a[i] !== b[i]) return false; return true }

// ---- the log ----
/** What happened on every step since the scene began. Playing it again gives the same scene, which is how late players get in. */
export class Log {
  private b = new Uint8Array(8192); private ends: number[] = []; private n = 0
  /** Who put which steps in order: from this step on it was the host that drew this number when it began to. Where two logs have the same number at the same step, they are the same up to there. */
  reigns: [from: number, by: number][] = []
  /** From this step on they are somebody else's. */
  mark(from: number, by: number) { this.reigns = [...this.reigns.filter((r) => r[0] < from), [from, by]] }
  /** The last step up to which another log, told by its reigns and its last step, is the same as this one. -1 if they have nothing in common. */
  same(reigns: [number, number][], last: number): number {
    const end = (l: [number, number][], i: number, last: number) => Math.min(last, (l[i + 1]?.[0] ?? Infinity) - 1); let best = -1
    this.reigns.forEach(([from, by], i) => { const k = reigns.findIndex((r) => r[1] === by); if (k < 0) return; const to = Math.min(end(this.reigns, i, this.last), end(reigns, k, last)); if (to >= Math.max(from, reigns[k][0]) - 1) best = Math.max(best, to) }); return best
  }
  /** first is the number of the first step it holds. */
  constructor(public first: number) {}
  /** The last step held; first - 1 while empty. */
  get last() { return this.first + this.ends.length - 1 }
  add(step: Uint8Array) {
    if (this.n + step.length > this.b.length) { const c = new Uint8Array(Math.max(this.b.length * 2, this.n + step.length)); c.set(this.b); this.b = c }
    this.b.set(step, this.n); this.n += step.length; this.ends.push(this.n)
  }
  get(step: number): Uint8Array { const i = step - this.first; return this.b.subarray(i ? this.ends[i - 1] : 0, this.ends[i]) }
  /** Forgets the steps before this one. */
  drop(step: number) { const i = step - this.first, at = this.ends[i - 1]; this.b.copyWithin(0, at, this.n); this.n -= at; this.ends = this.ends.slice(i).map((e) => e - at); this.first = step; this.reigns = this.reigns.filter((_, k, l) => (l[k + 1]?.[0] ?? Infinity) > step) }
  /** Forgets this step and all after it. A log that does not reach so far stays as it is: to make a list longer would fill it with steps that nobody has heard. */
  cut(step: number) { this.ends.length = Math.max(0, Math.min(this.ends.length, step - this.first)); this.n = this.ends[this.ends.length - 1] ?? 0 }
  /** Writes steps from one number on, as many as fit; gives the last one written. Of those before its first it knows nothing. */
  write(w: Writer, from: number, max: number): number {
    from = Math.max(from, this.first); let to = from - 1, size = 0; while (to < this.last) { const k = this.get(to + 1).length + 1; if (size && size + k > max) break; size += k; to++ }
    w.num(from).num(to - from + 1); for (let s = from; s <= to; s++) w.block(this.get(s)); return to
  }
  /** Takes steps from a packet; those it has already are skipped, and a gap leaves the rest for the next packet. */
  read(r: Reader) { const from = r.num(), count = r.num(); for (let i = 0; i < count; i++) { const s = r.block(); if (from + i === this.last + 1) this.add(s) } }
}

// ---- fingerprints ----
const num = new Float64Array(1), int = new Int32Array(num.buffer)
/** A running 32-bit fingerprint of numbers and words. */
export class Print {
  h = 0x811c9dc5 | 0
  private mix(k: number) { let h = Math.imul(this.h ^ Math.imul(k, 0x9e3779b1), 0x85ebca6b); h = h << 13 | h >>> 19; this.h = h + 0x27d4eb2f | 0 }
  /** Zero and minus zero count as the same, and so does every kind of NaN. */
  add(v: number) { num[0] = v === 0 ? 0 : v !== v ? NaN : v; this.mix(int[0]); this.mix(int[1]) }
  text(s: string) { for (let i = 0; i < s.length; i++) this.mix(s.charCodeAt(i)); this.mix(s.length) }
  get value() { let h = this.h; h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return (h ^ h >>> 15) >>> 0 }
}
