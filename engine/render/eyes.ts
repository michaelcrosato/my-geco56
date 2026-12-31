// Everything that looks at the scene in this picture, in one list: the cameras of those who play, and whatever else shows the scene somewhere: mirrors, monitors, portals (views.ts), the view of all in the part of the
// display that nobody has. Whatever decides what is drawn (people, rooms, crowds, grass, lamps, how finely) asks this list and never the cameras of the players: so nobody is missing in a mirror, and nobody's part of a
// divided picture goes by what somebody else sees.
import { Frustum, Matrix4, Vector3, type PerspectiveCamera, type Plane } from 'three'
import type { CameraRig } from './camera'

/** Shaders that work something out once for all who look have room for so many: four players, and two that show the scene in it. */ export const EYES = 6
const _m = new Matrix4()
/** One that looks. For every player there is one, as long as their camera lasts, so whoever keeps something for an eye keeps it by this. */
export class Eye {
  /** Where it stands. */ readonly at = new Vector3()
  /** Where its view begins: the same place, but for a mirror a place before the glass, and for a portal one before its other end. What stands between the two is not seen. Rooms and their air go by this one. */ readonly from: Vector3 = this.at
  /** What it sees. */ readonly frustum = new Frustum()
  /** Nothing on the far side of this is seen: the glass of a mirror. */ cut?: Plane
  /** The camera behind a monitor, if that is one that follows somebody as those of players do. */ led?: CameraRig
  /** So many times as coarse as the picture of a player are its pixels: simpler shapes will do. */ coarse = 1; /** Page pixels from the top to the bottom of what its lens sees. */ high = 1
  constructor(readonly three: PerspectiveCamera, /** The camera of a player, if it is one. */ readonly rig?: CameraRig, /** Whose picture it is in: the eye before the glass. */ readonly by?: Eye) { if (by) this.from = new Vector3() }
  /** The player's eye that it belongs to: itself, or the one that sees it in a mirror. Nobody's for a monitor. */ get root(): Eye | undefined { return this.rig ? this : this.by?.root }
  /** So many times as large as through the usual lens is what it sees: things can be told apart as much farther away. */ get zoom() { return 60 / Math.max(10, this.three.fov) / this.coarse }
  /** Metres that a page pixel covers one metre ahead: for lines that shall never get thinner than one. */ get pixel() { return 2 * Math.tan(this.three.fov * Math.PI / 360) / Math.max(200, this.high) }
  /** Looks again: its camera has been moved. */
  look() {
    const { three: c, frustum: f, cut } = this; c.updateMatrixWorld(); this.at.setFromMatrixPosition(c.matrixWorld); f.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); if (cut) f.planes[5].copy(cut)
  }
  /** Is any of a ball in its picture? */ sees(x: number, y: number, z: number, r: number) { const P = this.frustum.planes; for (let i = 0; i < 6; i++) { const { normal: n, constant } = P[i]; if (n.x * x + n.y * y + n.z * z + constant < -r) return false } return true }
  /** Metres to a place, more for one whose picture is coarse. */ far(p: Vector3) { return this.at.distanceTo(p) * this.coarse }
}
/** Who looks at the scene in this picture. */
export class Eyes {
  /** All that look at the scene in this picture: first one for each part of the display, then all others. */ readonly list: Eye[] = []
  /** Those of the players alone, one for each part of the display. For what hangs on whom a camera follows, never for whether something is drawn. */ readonly own: Eye[] = []
  /** Where all of them stand, in the same order. */ readonly at: Vector3[] = []
  private readonly known = new WeakMap<CameraRig, Eye>()
  /** The eye behind a camera. */ of(rig: CameraRig): Eye { let e = this.known.get(rig); if (!e) this.known.set(rig, e = new Eye(rig.three, rig)); return e }
  private readonly was = new Set<Eye>()
  /** Says who looks: the cameras of the display, and who else. Is there somebody among them whom nobody knew of until now? */
  set(rigs: readonly CameraRig[], others: readonly Eye[]): boolean {
    const { list, own, at } = this; list.length = own.length = 0; for (const r of rigs) { const e = this.of(r); own.push(e); list.push(e) } for (const e of others) list.push(e)
    at.length = 0; for (const e of list) { e.look(); at.push(e.at) } this.most = Math.max(this.most, list.length); let fresh = false; const { was } = this; for (const e of list) if (!was.has(e)) fresh = true; was.clear(); for (const e of list) was.add(e); return fresh
  }
  /** So many of them at once at most, as things are now: whoever makes room for each of them makes it for all. */ most = 1
  /** Metres from the nearest of them to a place. */ near(p: Vector3): number { let d = Infinity; for (const e of this.list) d = Math.min(d, e.at.distanceToSquared(p)); return Math.sqrt(d) }
  /** The same, as large as it looks: a coarse picture counts as farther away. */ far(p: Vector3): number { let d = Infinity; for (const e of this.list) d = Math.min(d, e.far(p)); return d }
  /** The same, as large as it looks through its lens: from high above with a long one people are as near as from behind them. */ looks(p: Vector3): number { let d = Infinity; for (const e of this.list) d = Math.min(d, e.at.distanceTo(p) / e.zoom); return d }
  /** The nearest of them. */ nearest(p: Vector3): Eye { let best = this.list[0], d = Infinity; for (const e of this.list) { const x = e.at.distanceToSquared(p); if (x < d) { d = x; best = e } } return best }
  /** Does any of them see some of a ball? */ sees(x: number, y: number, z: number, r: number) { for (const e of this.list) if (e.sees(x, y, z, r)) return true; return false }
}
