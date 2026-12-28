// What takes long to work out and always comes out the same is kept for the next scene: the title shows the place that Play opens, and whoever tries again wants that place once more.

/** The last few results of one kind of work, each by what it was made from. Whoever gets one must not change it. */
export class Kept<T> {
  private readonly all = new Map<string, T>()
  constructor(/** How many. */ private readonly most: number) {}
  get(key: string, make: () => T): T {
    let v = this.all.get(key); if (v === undefined) v = make(); else this.all.delete(key)
    this.all.set(key, v); if (this.all.size > this.most) this.all.delete(this.all.keys().next().value!); return v
  }
}
const _f = new Float64Array(1), _u = new Uint32Array(_f.buffer)
/** A short name for many numbers. Two lists that differ get the same one about as often as somebody guesses a number of twenty digits; so do the same numbers in lists of another kind. */
export function nameOf(...lists: ArrayLike<number>[]): string {
  let a = 2166136261, b = 5381; const mix = (w: ArrayLike<number>, n: number) => { let p = a, q = b; for (let i = 0; i < n; i++) { p = Math.imul(p ^ w[i], 16777619); p ^= p >>> 15; q = Math.imul(q ^ (w[i] + (p >>> 13)), 2654435761); q ^= q >>> 15 } a = p; b = q }
  for (const l of lists) {
    _u[0] = l.length; mix(_u, 1); if (ArrayBuffer.isView(l) && !(l.byteOffset & 3)) { const whole = l.byteLength >> 2; mix(new Uint32Array(l.buffer, l.byteOffset, whole), whole); mix(new Uint8Array(l.buffer, l.byteOffset + whole * 4, l.byteLength & 3), l.byteLength & 3) }
    else for (let i = 0; i < l.length; i++) { _f[0] = l[i]; mix(_u, 2) }
  }
  return `${a >>> 0}/${b >>> 0}`
}
