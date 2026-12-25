// What an eye sees, or the sun while it draws its shadows; and how finely things have to be drawn for it.
import { Vector3, type Camera, type Matrix4 as M4 } from 'three'

/** The planes that bound what an eye sees. */
export class Sight {
  readonly p = new Float64Array(40); /** So many numbers of it count: four to a plane. */ private n = 24; get sides() { return this.n } /** Bits of the layers it sees. */ mask = 1; /** Whose eye it is, for things that want to know before they are drawn. */ eye?: Camera; readonly at = new Vector3(); readonly dir = new Vector3()
  /** Does it see things smaller the farther away they are? */ lens = true; /** Of a map of shadows: how many metres it covers, one metre away or, without a lens, anywhere. */ wide = 0; /** How far off a simpler version of a shape may be: so many metres for every metre of distance, or without a lens so many anywhere. It is about a pixel of the picture, or of a shadow's map. 0: everything is drawn as finely as it is. */ loose = 0
  /** The same for something so far away; of the sun, for something whose shadow falls so far. */ may(d: number) { return this.lens ? this.loose * Math.max(0, d) : Math.max(this.loose, Math.min(this.softest, this.soft * d)) }
  /** Shadows grow softer the farther they fall, and soft ones tell less of the shape that throws them: so much more a shape may be off for every metre, and at most. */ soft = 0; softest = 0
  /** How many times as large it shows things as a lens of 60 degrees; 1 for wider ones. */ zoom = 1
  /** Its measure for a picture so many pixels high, seen through a projection: so many of them a shape may be off. */ measure(proj: M4, high: number, pixels: number) { this.lens = proj.elements[15] === 0; this.zoom = this.lens ? Math.max(1, Math.abs(proj.elements[5]) / Math.sqrt(3)) : 1; this.loose = 2 * pixels / (high * Math.abs(proj.elements[5])) }
  /** From the matrix that takes the world to the screen (depth 0 to 1, either way round). */
  from(m: M4): this {
    const e = m.elements, p = this.p, row = (i: number) => [e[i], e[i + 4], e[i + 8], e[i + 12]], x = row(0), y = row(1), z = row(2), w = row(3)
    ;[[w, x, 1], [w, x, -1], [w, y, 1], [w, y, -1], [z, z, 0], [w, z, -1]].forEach(([a, b, s]: any, i) => { let l = 0; for (let k = 0; k < 4; k++) { p[i * 4 + k] = a[k] + b[k] * s; if (k < 3) l += p[i * 4 + k] ** 2 } l = Math.sqrt(l) || 1; if (l < 1e-9) l = 1; for (let k = 0; k < 4; k++) p[i * 4 + k] /= l }); this.n = 24; this.falls = false; return this
  }
  /** Is a place so many metres inside of all its planes? */
  holds(x: number, y: number, z: number, deep: number) { const { p, n } = this; for (let i = 0; i < n; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < deep) return false; return true }
  /** Other sides than the four that from() found: at most eight planes that look inwards. */
  within(sides: number[]) { this.p.copyWithin(sides.length, 16, 24); this.p.set(sides); this.n = sides.length + 8 }
  /** How much of a ball lies in sight, about: 0 if none of it does. */
  part(x: number, y: number, z: number, r: number) { const { p, n } = this; let k = 1; for (let i = 0; i < n; i += 4) { const d = p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3]; if (d < -r) return 0; if (d < r) k *= 0.5 + 0.5 * d / r } return k }
  /** Of the sun: six planes round the stretch of a view whose shadows it draws. Whoever stands beside that may throw a shadow into it, but not whoever stands behind it. */ readonly stretch = new Float64Array(24); /** How fast a shadow that falls comes into each of them, for every metre. */ private readonly rate = new Float64Array(6); /** Has it such a stretch? */ falls = false
  /** The stretch is known, and which way the light goes. */
  fell(way: Vector3) { this.falls = true; const { stretch: p, rate } = this; for (let i = 0; i < 6; i++) rate[i] = p[i * 4] * way.x + p[i * 4 + 1] * way.y + p[i * 4 + 2] * way.z }
  /** How far the shadow of a ball falls at least before it is in that stretch; -1 if it never comes there. drop: it lies so many metres below its lowest point at most. */
  fall(x: number, y: number, z: number, r: number, drop = Infinity): number {
    const { stretch: p, rate, dir } = this; let from = 0, to = dir.y < -1e-3 && drop < 1e6 ? (2 * r + drop) / -dir.y : Infinity
    for (let i = 0, k = 0; k < 6; i += 4, k++) { const s = p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] + r, v = rate[k]; if (s < 0) { if (v < 1e-6) return -1; const t = -s / v; if (t > from) { if (t > to) return -1; from = t } } else if (v < -1e-6) { const t = s / -v; if (t < to) { if (t < from) return -1; to = t } } } return from
  }
  sees(x: number, y: number, z: number, r: number) { if (this.falls) return this.fall(x, y, z, r) >= 0; const { p, n } = this; for (let i = 0; i < n; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false; return true }
}
/** How many times as long a matrix makes what it makes longest. */
export const widest = (e: ArrayLike<number>, k = 0) => Math.sqrt(Math.max(e[k] ** 2 + e[k + 1] ** 2 + e[k + 2] ** 2, e[k + 4] ** 2 + e[k + 5] ** 2 + e[k + 6] ** 2, e[k + 8] ** 2 + e[k + 9] ** 2 + e[k + 10] ** 2))
/** The simplest version of a shape that is not off by more than so much. */
export const version = (off: number[], may: number) => { let l = off.length - 1; while (l > 0 && off[l] > may) l--; return l }
/** What is not as large as this many pixels to every side is left out. */
export const SPECK = 0.6
