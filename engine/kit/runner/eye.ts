// The view of a run: from behind over the shoulders, from the side as in a side-scroller, or from above. It hangs on the way and not on the runner, so it turns
// into a bend before he does, and a leap or a step aside moves him in the picture and not the picture with him. Looks only.
import { Vector3 } from 'three'
import { clamp, smooth } from '../../core/math'
import type { CameraOptions, CameraRig } from '../../render/camera'
import { AIR, type Legs } from './rules'
import type { Way } from './way'

export type RunnerView = 'behind' | 'side' | 'top'
/** Whom it looks at, between two steps. */
export interface Seen { /** Metres along the way, to the right, over it; what he stands on. */ s: number; x: number; y: number; floor: number; legs: Legs; /** m/s, and how far it has got towards the last speed. */ v: number; share: number; height: number; /** 0 to 1: a gift carries him along above everything. */ aloft: number; /** Seconds since the run began, and since it was over for him. */ since: number; ended: number; why: string }
/** Metres behind him and over the way, metres ahead to the place it looks at, and how high that is; degrees. */
const BEHIND = { back: 5.5, up: 3.15, ahead: 8.5, at: 0.85, fov: 58 }, SIDE = { back: 11.5, up: 2.6, at: 1.7, fov: 40 }, TOP = { back: 6.5, up: 13.5, ahead: 4.6, fov: 46 }
const _p = new Vector3(), _a = new Vector3(), _d = new Vector3()

export class Eye {
  private x = 0; private y = 0; private wide = 0; private lean = 0; private hop = 0; private far = 1; private was = 0
  constructor(readonly way: Way, readonly view: RunnerView, readonly o: CameraOptions, /** Shows him from the front first, and goes round him. */ private readonly opens: boolean) {}
  /** Places the camera. Returns how many degrees wider it sees than usual. */
  frame(rig: CameraRig, m: Seen, dt: number, cut: boolean): number {
    const { way, view, o } = this, cam = rig.three, k = (r: number) => cut ? 1 : 1 - Math.exp(-r * dt), size = Math.pow(m.height / 1.78, 0.6), upright = cam.aspect < 0.8, floor = way.level(m.s)
    // A hop leaves the picture where it is; what he stands on takes it along.
    this.x += (m.x - this.x) * k(upright ? 11 : 8.5); this.y += (Math.max(0, m.aloft > 0 ? m.y - 0.6 : m.floor > -20 ? m.floor : 0) - this.y) * k(m.aloft > 0 ? 3 : m.legs.mode === AIR ? 2.4 : 6); this.hop += (Math.max(0, m.y - this.y) - this.hop) * k(12); this.wide += (m.share * 9 + m.aloft * 10 - this.wide) * k(2.5); this.far += (1 + m.share * 0.1 + m.aloft * 0.25 - this.far) * k(2)
    const gone = m.ended > 0 && m.why === 'fell' ? Math.min(1, m.ended) : 0, base = floor + this.y
    if (view === 'side') {
      // He runs in the left third, so that what comes is seen; on a narrow screen as far to the left as it lets him.
      const d = (o.distance ?? SIDE.back) * size * (upright ? 1.25 : 1) * this.far, ahead = Math.min((o.lead ?? 4.5) + m.v * 0.12, 0.56 * d * Math.tan(cam.fov * Math.PI / 360) * cam.aspect); way.place(m.s + ahead, d, 0, _p); _p.y = base + SIDE.up * size + this.hop * 0.35; way.place(m.s + ahead, 0, 0, _a); _a.y = base + (o.height ?? SIDE.at) * size + this.hop * 0.35
      cam.position.copy(_p); cam.lookAt(_a); this.told(rig, m); return (o.fov === undefined ? SIDE.fov - 58 : 0) + this.wide * 0.4
    }
    if (view === 'top') {
      way.place(m.s - TOP.back * size, this.x * 0.35, 0, _p); _p.y = base + (o.distance ?? TOP.up) * size * (upright ? 1.2 : 1) * this.far; way.place(m.s + TOP.ahead * size, this.x * 0.35, 0, _a); _a.y = base; cam.position.copy(_p); cam.lookAt(_a); this.told(rig, m); return (o.fov === undefined ? TOP.fov - 58 : 0) + this.wide * 0.5
    }
    const back = (o.distance ?? BEHIND.back) * size * (upright ? 1.12 : 1) * this.far, up = (o.pitch === undefined ? BEHIND.up : BEHIND.at + Math.tan(o.pitch) * (BEHIND.back + BEHIND.ahead)) * size * (upright ? 1.16 : 1), share = upright ? 0.86 : 0.66
    way.place(m.s - back, this.x * share, 0, _p); _p.y = Math.max(_p.y + 1.2, base + up + this.hop * 0.42 - gone * 0.5); way.place(m.s + BEHIND.ahead * size, this.x * (share - 0.16), 0, _a); _a.y += this.y + (o.height ?? BEHIND.at + (upright ? 1.9 : 0)) + this.hop * 0.3 - gone * 3
    // It leans into bends and steps aside, a little: more is felt in the stomach.
    const u = dt > 0 && !cut ? (this.x - this.was) / Math.max(dt, 1e-3) : 0; this.was = this.x; this.lean += (clamp(way.bend(m.s + 6) * m.v * 0.09 - u * 0.004, -0.07, 0.07) - this.lean) * k(5)
    // Round him, from in front of his face to over his shoulders, while he sets out; and back again once he is there.
    const w = m.why === 'finish' ? 1 - smooth(0.25, 2, m.ended) : this.opens ? smooth(0.15, 1.5, m.since) : 1; if (w < 1) {
      const a = Math.PI * (1 - w), r = 3 + (back - 3) * w; _d.copy(_a); way.place(m.s - Math.cos(a) * r, this.x * (share * w + 1 - w) + Math.sin(a) * r * 0.8, 0, _a); _p.set(_a.x, base + 1.25 + (up - 1.25) * w, _a.z); way.place(m.s, m.x, m.height * 0.72, _a); _a.lerp(_d, w)
    }
    cam.position.copy(_p); cam.lookAt(_a); cam.rotateZ(this.lean); this.told(rig, m); return (upright ? 12 : 0) + this.wide
  }
  /** On a title: ahead of him and a little aside, low, going along backwards, so that one sees his face, who comes after him and where they run. */
  title(rig: CameraRig, m: Seen, t: number) {
    // The lettering is above or in the middle, buttons below: he runs to the right of them, or between them on an upright phone.
    const { way } = this, h = m.height, { aspect } = rig.three, tall = aspect < 0.8, fov = tall ? 50 : 42, d = (2.4 + h * 1.05) * (tall ? 1.25 : 1), half = d * Math.tan(fov * Math.PI / 360), side = 0.7 + Math.sin(t * 0.16) * 0.8
    way.place(m.s + d, m.x + side, h * 0.55 + 0.2 * Math.sin(t * 0.23), _p); way.place(m.s, m.x + (tall ? 0 : half * aspect * 0.52), h * 0.52 + half * (tall ? 0.08 : 0.2), _a); rig.look(_p, _a, fov)
  }
  /** What others read of a view: which way it looks, and how far off its subject is. */
  private told(rig: CameraRig, m: Seen) { rig.three.getWorldDirection(_d); rig.yaw = Math.atan2(_d.x, _d.z); rig.pitch = -Math.asin(clamp(_d.y, -1, 1)); this.way.place(m.s, m.x, m.y + m.height / 2, _a); rig.aim.copy(_a); rig.focus = rig.three.position.distanceTo(_a) }
}
