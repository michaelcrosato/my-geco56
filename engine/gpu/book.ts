// The book of the land: numbers for places, which every shader may look up while it draws: how much ash lies here, how deep a foot has sunk. A phone allows a shader 16 pictures, and a rich ground with a house on it
// needs all of them; of lists it allows eight, and this one is the fifth. WebGL2 has no such lists: there it is a picture, and as that holds numbers with a point, all whole ones in here stay below 2^24.
import type { Gpu } from './gpu'
import { part } from './wgsl'

/** Words that belong to nobody else: what veil.ts and prints.ts say of all they have. Behind them everybody gets as many leaves as asked for. */
export const COVER = 512, /** Words of a leaf. */ LEAF = 1280
part('book', /* wgsl */`
#if GL
@group(0) @binding(9) var landBook: texture_2d<f32>;
/// A number with a point, and a whole one, from the book of the land.
fn bookFloat(i: u32) -> f32 { let t = i >> 2u; let v = textureLoad(landBook, vec2u(t & 1023u, t >> 10u), 0); return v[i & 3u]; }
fn bookWord(i: u32) -> u32 { return u32(bookFloat(i)); }
#else
#if !LENT // a compute shader brings it along in a list of its own
@group(0) @binding(9) var<storage, read> landBook: array<u32>;
#endif
fn bookFloat(i: u32) -> f32 { return bitcast<f32>(landBook[i]); }
fn bookWord(i: u32) -> u32 { return landBook[i]; }
#endif
fn bookRow(i: u32) -> vec4f { return vec4f(bookFloat(i), bookFloat(i + 1u), bookFloat(i + 2u), bookFloat(i + 3u)); }
`)
export class Book {
  /** The same words as whole numbers and as those with a point. Write whole ones into ints, the others into floats, and say so with changed(). */ ints!: Uint32Array | Float32Array; floats!: Float32Array<ArrayBuffer>
  buffer!: GPUBuffer; private top = 1; private spare = new Map<number, number[]>(); private stale = new Uint8Array(0); private any = false
  constructor(readonly gpu: Gpu) { this.room(8) }
  /** The leaves there is room for. */
  private room(n: number) {
    const old = this.floats?.buffer as ArrayBuffer | undefined, words = new ArrayBuffer((COVER + (n - 1) * LEAF) * 4); if (old) new Uint8Array(words).set(new Uint8Array(old)); this.floats = new Float32Array(words); this.ints = this.gpu.card.kind === 'webgl2' ? this.floats : new Uint32Array(words)
    this.stale = new Uint8Array(n); this.anew()
  }
  /** Another buffer, on the card of today, and everything is sent once more. */
  anew() { const { gpu } = this; if (this.buffer) gpu.pictures.later(this.buffer); this.buffer = gpu.device.createBuffer({ label: 'book of the land', size: this.floats.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.stale.fill(1); this.any = true; gpu.bound() }
  /** So many leaves that lie behind each other: where their first word stands. */
  take(leaves = 1): number {
    const had = this.spare.get(leaves)?.pop(); if (had !== undefined) return had; const at = this.top; this.top += leaves; if (this.top > this.stale.length) this.room(Math.max(this.top, this.stale.length * 2)); return COVER + (at - 1) * LEAF
  }
  give(at: number, leaves = 1) { const l = this.spare.get(leaves); if (l) l.push(at); else this.spare.set(leaves, [at]) }
  /** So many words from here on are other ones. */
  changed(at: number, n: number) { this.any = true; const leaf = (i: number) => i < COVER ? 0 : 1 + Math.floor((i - COVER) / LEAF); for (let l = leaf(at); l <= leaf(at + n - 1); l++) this.stale[l] = 1 }
  /** Sends what has changed, before the picture is drawn. */
  send() {
    if (!this.any) return; this.any = false; const { stale, gpu: { device: { queue } } } = this, from = (l: number) => l ? COVER + (l - 1) * LEAF : 0
    for (let l = 0; l < stale.length; l++) if (stale[l]) { const a = from(l); while (stale[l]) stale[l++] = 0; queue.writeBuffer(this.buffer, a * 4, this.floats, a, from(l) - a) }
  }
  /** Everything in it is over with the scene. */ clear() { this.top = 1; this.spare.clear(); this.floats.fill(0, 0, COVER); this.changed(0, COVER) }
}
