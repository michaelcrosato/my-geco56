// Trees that stand between the eye and the player, or loom into a picture taken from above, give up their crown: it fades
// as a whole, down to the trunk and the shadow, and comes back when it is out of the way. From behind the player only what
// lies on the line of sight goes, of crowns, bushes and trunks alike (g.hole in gpu/surface.ts): the tree still stands, and
// its leaves frame the picture.
import { Matrix4, Vector3, type BufferGeometry, type Material } from 'three'
import { hook } from '../gpu/shader'
import { Entity } from '../core/entity'
import type { Game } from '../game'
import type { CameraRig } from './camera'

/** Where the crown of a model sits, in its own metres: middle, half width, half height, and the height up to which the trunk stays. */
export interface Crown { y: number; r: number; h: number; base: number; /** How tall and how thick below the crown. */ top: number; trunk: number; /** A bush: only the view from behind looks through it. */ low: boolean }
/** How much is left of something that makes way: its crown, and its trunk. */
export interface Left { k: number; foot: number }
const _v = new Vector3(), _m = new Matrix4()
/** Leaves of library models are pictures with holes. */
const cutOut = (m?: Material | Material[]) => (Array.isArray(m) ? m : [m]).some((x) => !!x && (x.alphaTest > 0 || x.alphaToCoverage))
/** Finds the crown: whatever is made of leaves, or else the upper, wider half. Low and slender things have none. */
export function crownOf(parts: { geo: BufferGeometry; local?: Matrix4; material?: Material | Material[] }[]): Crown | null {
  let top = 0, lo = 1e9, hi = -1e9, r = 0, leaves = 0, all = 0
  for (const { geo, local } of parts) { geo.computeBoundingBox(); top = Math.max(top, _v.copy(geo.boundingBox!.max).applyMatrix4(local ?? _m.identity()).y) }
  for (const pass of [0, 1]) {
    if (pass && leaves > all * 0.2) break; if (pass) { lo = 1e9; hi = -1e9; r = 0 }
    for (const { geo, local, material } of parts) { const p = geo.attributes.position, pic = geo.attributes.aPic, cut = !pic && cutOut(material), step = Math.max(1, Math.floor(p.count / 900)); for (let i = 0; i < p.count; i += step) { all++; const leaf = cut || pic && pic.getW(i) > 0.1; if (leaf) leaves++; _v.fromBufferAttribute(p as any, i); if (local) _v.applyMatrix4(local); if (pass ? _v.y < top * 0.45 : !leaf) continue; lo = Math.min(lo, _v.y); hi = Math.max(hi, _v.y); r = Math.max(r, Math.hypot(_v.x, _v.z)) } }
  }
  if (top < 0.9 || hi <= lo) return null; const low = top < 1.6 || r < 0.8; if (low && (!leaves || top < 1)) return null
  const base = low ? -1 : Math.min(lo + 0.25, top * 0.55); let trunk = low ? r : 0.12; if (!low) for (const { geo, local } of parts) { const p = geo.attributes.position; for (let i = 0; i < p.count; i += 3) { _v.fromBufferAttribute(p as any, i); if (local) _v.applyMatrix4(local); if (_v.y > top * 0.12 && _v.y < base) trunk = Math.max(trunk, Math.hypot(_v.x, _v.z)) } }
  return { y: (lo + hi) / 2, r: r * 0.94, h: (hi - lo) / 2, base, top, trunk: Math.min(trunk, r, 0.9), low }
}

interface Eye { at: Vector3; look: Vector3; reach: number; /** Half the picture's height at one metre. */ open: number; aspect: number; /** The camera looks on from above or from the side: nothing nearer than the player may fill the picture. */ aside: boolean; /** Right behind the player. */ behind: boolean; heroes: { p: Vector3; depth: number }[] }
/** Knows every frame what the cameras need to see. */
export class Veil {
  private eyes: Eye[] = []; private n = 0
  /** True in the frame after a cut: crowns change at once instead of fading. */ cut = true
  constructor(readonly g: Game) {}
  /** Whoever plays has to be seen: so this goes by their cameras alone, and a tree in a mirror is as open as before it. */
  look() {
    const { own } = this.g.render.eyes; this.cut = this.n !== own.length; this.n = 0
    own.forEach(({ three: c, rig: by }, i) => {
      const rig = by!, e = this.eyes[this.n++] ??= { at: new Vector3(), look: new Vector3(), reach: 0, open: 1, aspect: 1, aside: false, behind: false, heroes: [] }, m = c.matrixWorld.elements
      if (Math.abs(e.at.x - m[12]) + Math.abs(e.at.y - m[13]) + Math.abs(e.at.z - m[14]) > 3) this.cut = true; e.at.set(m[12], m[13], m[14]); e.look.set(-m[8], -m[9], -m[10]); e.open = Math.tan(c.fov * Math.PI / 360); e.aspect = c.aspect; let k = 0; const f = rig.inShot ? undefined : this.of(rig, i)
      for (const h of f ?? NONE) { if (!h?.alive || k > 3) continue; const s = e.heroes[k++] ??= { p: new Vector3(), depth: 0 }; s.p.copy(h.drawnAt).y += Math.min(1.1, ((h as any).height ?? 1.4) * 0.6); s.depth = _v.copy(s.p).sub(e.at).dot(e.look); if (s.depth < 0.3) k-- }
      e.behind = !rig.inShot && (rig.mode === 'third' || rig.mode === 'chase')
      if (e.behind && k === 1) { const s = e.heroes[k++] ??= { p: new Vector3(), depth: 0 }, h = f![0]; s.p.copy(h.drawnAt).y += ((h as any).height ?? 1.4) * 0.92; s.depth = e.heroes[0].depth } // chest and head
      e.heroes.length = k; e.reach = k ? Math.max(...e.heroes.map((h) => h.p.distanceTo(e.at))) : rig.focus; e.aside = !rig.inShot && (rig.mode === 'iso' || rig.mode === 'top' || rig.mode === 'side' || rig.mode === 'group' || (rig.mode === 'free' && k > 0 && e.look.y < -0.35))
    })
  }
  private of(rig: CameraRig, i: number): Entity[] | undefined {
    const T: any = rig.target; if (T instanceof Entity) { ONE[0] = T; return ONE } if (Array.isArray(T)) return T
    if (rig.mode !== 'free') return; const p = this.g.players?.filter((q) => q.local)[i]?.entity; if (!p) return; ONE[0] = p; return ONE
  }
  /** Is a ball near enough to one of the eyes to matter? */
  near(x: number, y: number, z: number, r: number) { for (let i = 0; i < this.n; i++) { const e = this.eyes[i]; if ((e.at.x - x) ** 2 + (e.at.y - y) ** 2 + (e.at.z - z) ** 2 < (e.reach + r) ** 2) return true } return false }
  /** Moves the state of something that makes way on; false when nothing changes any more. away: what hides() said. */
  step(left: Left, away: 0 | 1 | 2, dt: number): boolean { const s = this.cut ? 1 : dt / FADE, k = left.k, f = left.foot; left.k = away ? Math.max(0, k - s) : Math.min(1, k + s); left.foot = away === 2 ? Math.max(0, f - s) : Math.min(1, f + s); return left.k !== k || left.foot !== f }
  /** What aFade holds for it: how much of the crown is left, and the height in the world above which that counts. */
  static mark(left: Left, c: Crown, y: number, scale: number, a: { [n: number]: number }, i: number) { a[i] = left.k * left.k * (3 - 2 * left.k); a[i + 1] = y + c.base * scale - (1 - left.foot) * (c.base * scale + 1.5) }
  /** Is this crown in the way (1), or the trunk as well (2)? The matrix holds its place, turn and size. */
  hides(a: ArrayLike<number>, o: number, c: Crown): 0 | 1 | 2 {
    const crown = this.crowned(a, o, c); if (c.low) return crown ? 2 : 0; for (let i = 0; i < this.n; i++) if (this.eyes[i].behind && this.barred(this.eyes[i], a, o, c)) return 2; return crown ? 1 : 0
  }
  /** Does the trunk stand between an eye and its hero? */
  private barred(e: Eye, a: ArrayLike<number>, o: number, c: Crown) {
    const x = a[o + 12] - e.at.x, y = a[o + 13], z = a[o + 14] - e.at.z, r = c.trunk * Math.hypot(a[o], a[o + 1], a[o + 2]) + 0.42, tall = c.top * Math.hypot(a[o + 4], a[o + 5], a[o + 6])
    for (const q of e.heroes) { const dx = q.p.x - e.at.x, dz = q.p.z - e.at.z, l = dx * dx + dz * dz; if (l < 0.1) continue; const t = Math.max(0, (x * dx + z * dz) / l); if (t > 1 - 0.35 / Math.sqrt(l)) continue; const h = e.at.y + (q.p.y - e.at.y) * t; if (h > y - 0.3 && h < y + tall && (x - dx * t) ** 2 + (z - dz * t) ** 2 < r * r) return true } return false
  }
  private crowned(a: ArrayLike<number>, o: number, c: Crown): boolean {
    const s = Math.hypot(a[o + 4], a[o + 5], a[o + 6]), x = a[o + 12] + a[o + 4] * c.y, y = a[o + 13] + a[o + 5] * c.y, z = a[o + 14] + a[o + 6] * c.y, r = c.r * Math.hypot(a[o], a[o + 1], a[o + 2]), h = c.h * s
    for (let i = 0; i < this.n; i++) {
      const e = this.eyes[i]; if (c.low && !e.behind) continue; const dx = x - e.at.x, dy = y - e.at.y, dz = z - e.at.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > e.reach + r + h) continue
      const inside = (px: number, py: number, pz: number, k: number) => { const u = (px - x) / (r * k), v = (py - y) / (h * k), w = (pz - z) / (r * k); return u * u + v * v + w * w < 1 }
      if (inside(e.at.x, e.at.y, e.at.z, 1 + (e.aside ? 3 : 0.5) / r)) return true // from above, leaves right beside the lens would hang into the picture as well
      for (const q of e.heroes) for (let t = 0.08; t < 0.97; t += 0.11) if (inside(e.at.x + (q.p.x - e.at.x) * t, e.at.y + (q.p.y - e.at.y) * t, e.at.z + (q.p.z - e.at.z) * t, e.behind ? 1.06 : 0.92)) return true
      if (!e.aside) continue
      // Seen from above or from the side: a crown well before the player that takes up much of the picture.
      const depth = dx * e.look.x + dy * e.look.y + dz * e.look.z, big = Math.max(r, h), hero = e.heroes.length ? Math.min(...e.heroes.map((k) => k.depth)) : e.reach; if (depth < 0.2 || depth + big * 0.5 > hero * 0.86) continue
      const across = Math.sqrt(Math.max(0, d * d - depth * depth)) - big, half = depth * e.open; if (big > half * 0.3 && across < half * Math.max(1, e.aspect)) return true
    }
    return false
  }
}
const ONE: Entity[] = [], NONE: Entity[] = []
/** Seconds a crown takes to go and to come back. */
export const FADE = 0.28

const ghosts = new WeakMap<Material, Material>()
/** The same material for copies on their way out: every copy brings aFade, how much of its crown is left and the height above which that counts. Leaves go however low they hang. Where only some corners are leaves, userData.crown says in WGSL which. */
export function fading(m: Material): Material {
  let c = ghosts.get(m); if (c) return c; c = m.clone(); c.userData = m.userData; c.alphaToCoverage = true; hook(c, { name: 'veil', flags: { FADE: 1, CUTS: 1, LEAF: String(m.userData.crown ?? cutOut(m)) } })
  m.addEventListener('dispose', () => c!.dispose()); ghosts.set(m, c); return c
}
