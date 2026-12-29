// Numbers of a shape that nobody has to wait for until somebody reads them: how open the corners of a model are takes longest of all in many scenes, and a thread can find it out while the page goes on building.
// What comes into a game that is being played is drawn at once, without that shading, and gets it a picture or two later: see draft().
import { BufferAttribute, BufferGeometry, type BatchedMesh } from 'three'
import { aside } from '../core/aside'
import { openness, type Spots } from './crease'

type Numbers = ArrayLike<number>
/** Where some of the numbers come from: another list, which may be late itself, or a thread. */
interface Source { readonly array: Numbers; /** Reading it takes no time. */ readonly there?: boolean; /** As far as it is known. */ known?(): Numbers; /** Says when it is there. */ tell?(l: Late): void }
/** Some of the numbers of a list, n from one on, and how they get there. */
interface Fill { of: Source; from: number; n: number; put(to: Float32Array, x: Numbers): void }
let still = false; const isThere = (f: Fill) => f.of.there !== false
/** An attribute that is filled in when somebody first reads it. */
export class Late extends BufferAttribute {
  private declare all: Float32Array; private fills?: Fill[]; /** Those that were made from what it knew so far. */ private waits?: Set<Late>; /** Somebody has drawn it as it was. */ private shown?: boolean
  constructor(all: Float32Array, size: number, fill?: Fill) { super(all, size); if (fill) this.fills = [fill] }
  /** Something in it is not there yet. */ get late() { return !!this.fills } /** What is missing could be put in at once. */ get there() { return !this.fills || this.fills.every(isThere) }
  /** These belong in it as well. */ more(f: Fill) { (this.fills ??= []).push(f) }
  /** All numbers of another one belong in it, from there on. */ take(a: Late, at: number) { this.more({ of: a, from: at, n: a.count * a.itemSize, put: (to, x) => to.set(x, at) }) }
  /** It takes the place of another one, and what was to come into that comes into this. */ heir(a: Late) { this.fills = a.fills; a.fills = undefined }
  private fill() { const l = this.fills; if (!l) return; if (this.shown) this.settle(true) /* whoever has drawn it hears of it */; else { this.fills = undefined; for (const f of l) f.put(this.all, f.of.array) } }
  /** @internal */ get _all() { if (!still) this.fill(); return this.all } set _all(a) { this.all = a }
  /** @internal */ known() { if (this.there) return this.array; for (const f of this.fills!) if (f.of.known) f.put(this.all, f.of.known()); return this.all }
  /** @internal */ tell(l: Late) { (this.waits ??= new Set()).add(l); for (const f of this.fills ?? []) f.of.tell?.(this) }
  /** For whoever draws it: what is known of it, while a thread is at work on the rest. When that has come it has another version. Nothing if it is complete. */
  draft(): BufferAttribute | undefined { if (this.there) return; this.shown = true; const x = this.known(); for (const f of this.fills!) f.of.tell?.(this); return Object.assign(new BufferAttribute(x as Float32Array, this.itemSize), { count: this.count }) }
  /** Whoever has drawn it as it was draws it again with all that there is now. all: also what only the page can find out in time. */
  settle(all = false) {
    const l = this.fills; if (l) { while (l.length && (all || isThere(l[0]))) { const f = l.shift()!; f.put(this.all, f.of.array); this.addUpdateRange(f.from, f.n) } if (!l.length) this.fills = undefined; this.needsUpdate = true }
    if (!this.fills && this.waits) { const w = this.waits; this.waits = undefined; for (const x of w) x.settle() }
  }
  override clone(): this { return new BufferAttribute(this.array, this.itemSize).copy(this) as this }
}
Object.defineProperty(Late.prototype, 'array', Object.getOwnPropertyDescriptor(Late.prototype, '_all')!)
/** The colours of a shape, or something else that its corners wear, if they are plain numbers: whoever makes another shape from it can take the same list, and what is late stays late. */
export function paintOf(g: BufferGeometry, name = 'color', size = 3): BufferAttribute | undefined { const a = g.attributes[name] as BufferAttribute | undefined; return a && a.itemSize === size && !a.normalized && !(a as any).isInterleavedBufferAttribute && (a instanceof Late || (a as any).array instanceof Float32Array) ? a : undefined }

/** The colours of a batch are late ones from the beginning: were they that later on, the whole batch would have to go to the card again. */
function lately(mesh: BatchedMesh): Late | undefined { const g = mesh.geometry, a = g.attributes.color as BufferAttribute | undefined; if (!a || a instanceof Late || !(a.array instanceof Float32Array)) return a as Late | undefined; const l = new Late(a.array, a.itemSize); l.version = a.version; l.updateRanges = a.updateRanges; g.setAttribute('color', l); return l }
/** Puts a shape into a batch. Colours that are still late stay so; whatever else is late is needed now. */
export function into(mesh: BatchedMesh, g: BufferGeometry): number {
  if (!g.boundingSphere) g.computeBoundingSphere() /* the batch keeps it: it would go over all triangles for it */; const a = g.attributes.color, late = a instanceof Late && a.late ? a : undefined; let from = g; if (late) { from = new BufferGeometry(); from.attributes = { ...g.attributes, color: Object.assign(new BufferAttribute(new Float32Array(0), a.itemSize), { count: a.count }) }; from.index = g.index; from.boundingBox = g.boundingBox; from.boundingSphere = g.boundingSphere }
  for (const a of Object.values(from.attributes)) if (a instanceof Late) void a.array; still = true; let id: number; try { id = mesh.addGeometry(from) } finally { still = false } const own = lately(mesh); if (late) own!.take(late, mesh.getGeometryRangeAt(id).vertexStart * late.itemSize); return id
}
/** Gives a batch more room. */
export function grow(mesh: BatchedMesh, corners: number, index: number) { const old = mesh.geometry.attributes.color; still = true; try { mesh.setGeometrySize(corners, index) } finally { still = false } const own = lately(mesh); if (old instanceof Late) own!.heir(old) }

/** What the threads are still at, in the order in which it was asked. finish(): a part of it is worked out here after all. */ export const asked = new Set<{ finish(): unknown }>()
/** How open the corners of a model are. Whoever wants to know before a thread has said it finds out here. */
export class Openness implements Source {
  private got?: Float32Array; private waits = new Set<Late>()
  constructor(private job?: Spots) { if (aside('open', job, (got) => { asked.delete(this); if (got) { this.got ??= got; this.job = undefined } const w = this.waits; this.waits = new Set(); for (const l of w) l.settle() })) asked.add(this) }
  get array(): Float32Array { if (!this.got) { this.got = openness(this.job!); this.job = undefined; asked.delete(this) } return this.got }
  get there() { return !!this.got || !asked.has(this) }
  finish() { return this.array }
  tell(l: Late) { this.waits.add(l) }
}
/** What the browser is asked for from the last visit: it answers in a moment. */ export const soon = new Set<Promise<unknown>>()
/** Before a scene is drawn for the first time: the threads go on from the front, and the page helps from the back. */
export async function shaded() { if (soon.size) await Promise.race([Promise.all(soon), new Promise((r) => setTimeout(r, 250))]); while (asked.size) { [...asked].pop()!.finish(); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }) } }
