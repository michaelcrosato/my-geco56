// The view of a run: from behind over the shoulders, from the side as in a side-scroller, or from above. It hangs on the way and not on the runner, so it turns
// into a bend before he does, and a leap or a step aside moves him in the picture and not the picture with him. Looks only.
import { Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { clamp, smooth } from '../../core/math'
import type { CameraOptions, CameraRig } from '../../render/camera'
import { AIR, type Legs, type SolidKind } from './rules'
import type { RunnerGame } from './run'

export type RunnerView = 'behind' | 'side' | 'top'
/** Whom it looks at, between two steps. */
export interface Seen { /** Metres along the way, to the right, over it; what he stands on. */ s: number; x: number; y: number; floor: number; legs: Legs; /** m/s, and how far it has got towards the last speed. */ v: number; share: number; height: number; /** 0 to 1: a gift carries him along above everything. */ aloft: number; /** Seconds since the run began, and since it was over for him. */ since: number; ended: number; why: string; /** Where he was so many metres back. */ trace: Float32Array; /** Metres between the outermost of those who share the picture. */ spread: number }
/** Metres behind him and over the way, metres ahead to the place it looks at, and how high that is; degrees. Who flies has it nearer behind him, over his own middle. */
const BEHIND = { back: 5.5, up: 3.15, ahead: 8.5, at: 0.85, fov: 58 }, FLIGHT = { back: 5.2, up: 1.55, ahead: 14 }, SIDE = { back: 11.5, up: 2.6, at: 1.7, fov: 40 }, TOP = { back: 6.5, up: 13.5, ahead: 4.6, fov: 46 }
/** Metres from his feet to his middle, for whoever flies. */ const MID = 0.4
/** Into these no camera runs. */ const OPEN: Partial<Record<SolidKind, true>> = { gap: true, side: true, corner: true, rail: true }
const _p = new Vector3(), _a = new Vector3(), _d = new Vector3(), _h = new Vector3(), _q = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)

export class Eye {
  private x = 0; private y = 0; private wide = 0; private lean = 0; private hop = 0; private far = 1; private was = 0; /** How far it goes where he went, and not where it would like to, 0 to 1. */ private slips = 0; private readonly hole = { x: 0, y: 0 }
  constructor(readonly run: RunnerGame, readonly view: RunnerView, readonly o: CameraOptions, /** Shows him from the front first, and goes round him. */ private readonly opens: boolean) {}
  /** Places the camera. Returns how many degrees wider it sees than usual. */
  frame(rig: CameraRig, m: Seen, dt: number, cut: boolean): number {
    const { view, o, run } = this, { way } = run, flies = run.o.wings, cam = rig.three, k = (r: number) => cut ? 1 : 1 - Math.exp(-r * dt), size = Math.pow(m.height / 1.78, 0.6), upright = cam.aspect < 0.8, floor = way.level(m.s)
    // A hop leaves the picture where it is; what he stands on takes it along. Who flies takes it along up and down as well.
    this.x += (m.x - this.x) * k(upright ? 11 : 8.5); this.y += (flies ? m.y + MID - this.y : Math.max(0, m.aloft > 0 ? m.y - 0.6 : m.floor > -20 ? m.floor : 0) - this.y) * k(flies ? 8 : m.aloft > 0 ? 3 : m.legs.mode === AIR ? 2.4 : 6); this.hop += (flies ? 0 : Math.max(0, m.y - this.y) - this.hop) * k(12); this.wide += (m.share * 9 + m.aloft * 10 - this.wide) * k(2.5); this.far += (1 + m.share * 0.1 + m.aloft * 0.25 - this.far) * k(2)
    const gone = m.ended > 0 && m.why === 'fell' ? Math.min(1, m.ended) : 0, base = floor + this.y
    if (view === 'side') {
      // He runs in the left third, so that what comes is seen; on a narrow screen as far to the left as it lets him.
      const d = (o.distance ?? SIDE.back) * size * (upright ? 1.25 : 1) * this.far, ahead = Math.min((o.lead ?? 4.5) + m.v * 0.12, 0.56 * d * Math.tan(cam.fov * Math.PI / 360) * cam.aspect), low = flies ? 1.6 : 0; way.place(m.s + ahead, d, 0, _p); _p.y = base + SIDE.up * size - low + this.hop * 0.35; way.place(m.s + ahead, 0, 0, _a); _a.y = base + (o.height ?? SIDE.at) * size - low + this.hop * 0.35
      cam.position.copy(_p); cam.lookAt(_a); this.told(rig, m); return (o.fov === undefined ? SIDE.fov - 58 : 0) + this.wide * 0.4
    }
    if (view === 'top') {
      way.place(m.s - TOP.back * size, this.x * 0.35, 0, _p); _p.y = base + (o.distance ?? TOP.up) * size * (upright ? 1.2 : 1) * this.far; way.place(m.s + TOP.ahead * size, this.x * 0.35, 0, _a); _a.y = base; cam.position.copy(_p); cam.lookAt(_a); this.told(rig, m); return (o.fov === undefined ? TOP.fov - 58 : 0) + this.wide * 0.5
    }
    const V = flies ? FLIGHT : BEHIND, back = (o.distance ?? V.back) * size * (upright ? 1.12 : 1) * this.far, up = (o.pitch === undefined ? V.up : (flies ? 0 : BEHIND.at) + Math.tan(o.pitch) * (V.back + V.ahead)) * size * (upright ? 1.16 : 1), share = flies ? 0.94 : upright ? 0.86 : 0.66
    way.place(m.s + V.ahead * size, this.x * (share - (flies ? 0.1 : 0.16)), 0, _a); _a.y += this.y + (flies ? (o.height ?? 0) + (upright ? 1.2 : 0.1) : (o.height ?? BEHIND.at + (upright ? 1.9 : 0)) + this.hop * 0.3 - gone * 3); this.stands(m, back, this.x * share, flies ? way.level(m.s - back) + this.y + up : Math.max(way.level(m.s - back) + 1.2, base + up + this.hop * 0.42 - gone * 0.5), k)
    // It leans into bends and steps aside, a little: more is felt in the stomach.
    const u = dt > 0 && !cut ? (this.x - this.was) / Math.max(dt, 1e-3) : 0; this.was = this.x; this.lean += (clamp(way.bend(m.s + 6) * m.v * 0.09 - u * (flies ? 0.012 : 0.004), flies ? -0.12 : -0.07, flies ? 0.12 : 0.07) - this.lean) * k(5)
    // Round him, from in front of his face to over his shoulders, while he sets out; and back again once he is there.
    const w = m.why === 'finish' ? 1 - smooth(0.25, 2, m.ended) : this.opens ? smooth(0.2, 1.55, m.since) : 1; if (w < 1) this.round(m, w, upright, size)
    cam.position.copy(_p); cam.lookAt(_a); if (w < 1) this.holds(cam); cam.rotateZ(this.lean); this.told(rig, m); return (upright ? 12 : 0) + this.wide
  }
  /** Where it stands: where it would like to. Only what would stand in its way there, and what he has got through a moment ago, makes it go through the same hole. */
  private stands(m: Seen, back: number, x: number, y: number, k: (r: number) => number) {
    const { way, field, o: { wings } } = this.run, s = m.s - back, h = y - way.level(s), soon = back + m.v * 0.2, { hole } = this; let w = 0
    for (const q of field.all) { if (q.s0 > s + soon) break; if (q.off || q.s1 < s - 0.6 || OPEN[q.kind] || x < q.x0 - 0.45 || x > q.x1 + 0.45 || h < q.y0 - 0.4 || h > q.y1 + (wings ? 0.4 : 1)) continue; const near = 1 - smooth(back * 0.5, soon, q.s0 - s), at = Math.max(s, Math.min(m.s, q.s0)), t = (Math.floor(Math.max(0, at) * 2) & 255) * 2; if (near > w) { w = near; hole.x = m.trace[t]; hole.y = m.trace[t + 1] } }
    this.slips = w > this.slips ? w : this.slips + (w - this.slips) * k(6); way.place(s, x + (clamp(x, hole.x - 0.5, hole.x + 0.5) - x) * this.slips, 0, _p); _p.y = y + (wings ? (way.level(s) + hole.y + MID + 0.45 - y) * this.slips : 0)
  }
  /** w: how far it has got from in front of him to where it stands behind him. All the time it is as far from him as his size and the picture ask for, and goes round on the side on which nobody is after him. */
  private round(m: Seen, w: number, upright: boolean, size: number) {
    const { way, o: { wings } } = this.run, yaw = way.yaw(m.s); way.place(m.s, m.x, m.y + (wings ? MID : m.height * 0.62), _h); _d.copy(_p).sub(_h); const far = _d.length(), rise = Math.asin(clamp(_d.y / far, -1, 1)), end = Math.atan2(_d.x, _d.z), side = m.x > 0.5 ? -1 : 1, from = yaw - side * 0.3 /* so that whoever comes after him stands beside him in the first picture */
    let turn = (end - from) * side % (2 * Math.PI); if (turn < 0) turn += 2 * Math.PI
    const a = from + side * turn * w, b = 0.1 + (rise - 0.1) * w, d = ((upright ? 4.7 : 3.5) * size + m.spread * (upright ? 1.7 : 0.8)) * (1 - w) + far * w; _p.set(_h.x + Math.sin(a) * Math.cos(b) * d, _h.y + Math.sin(b) * d, _h.z + Math.cos(a) * Math.cos(b) * d); _a.sub(_h).multiplyScalar(smooth(0.45, 1, w)).add(_h)
  }
  /** He stays in the picture while it goes round him. */
  private holds(cam: PerspectiveCamera) {
    const v = Math.tan(cam.fov * Math.PI / 360), at = _d.copy(_h).sub(cam.position).applyQuaternion(_q.copy(cam.quaternion).conjugate()), z = Math.max(0.1, -at.z), x = Math.atan(at.x / z), y = Math.atan(at.y / z), X1 = Math.atan(v * cam.aspect * 0.42), Y1 = Math.atan(v * 0.45); if (Math.abs(x) > X1) cam.rotateOnWorldAxis(Y, -(x - Math.sign(x) * X1)); if (Math.abs(y) > Y1) cam.rotateOnAxis(X, y - Math.sign(y) * Y1)
  }
  /** On a title: ahead of him and a little aside, low, going along backwards, so that one sees his face, who comes after him and where they run. */
  title(rig: CameraRig, m: Seen, t: number) {
    // The lettering is above or in the middle, buttons below: he runs to the right of them, or between them on an upright phone.
    const { way } = this.run, h = m.height, { aspect } = rig.three, tall = aspect < 0.8, fov = tall ? 50 : 42, d = (2.4 + h * 1.05) * (tall ? 1.25 : 1), half = d * Math.tan(fov * Math.PI / 360), side = 0.7 + Math.sin(t * 0.16) * 0.8, y = this.run.o.wings ? m.y + MID - h * 0.5 : 0
    way.place(m.s + d, m.x + side, y + h * 0.55 + 0.2 * Math.sin(t * 0.23), _p); way.place(m.s, m.x + (tall ? 0 : half * aspect * 0.52), y + h * 0.52 + half * (tall ? 0.08 : 0.2), _a); rig.look(_p, _a, fov)
  }
  /** What others read of a view: which way it looks, and how far off its subject is. */
  private told(rig: CameraRig, m: Seen) { rig.three.getWorldDirection(_d); rig.yaw = Math.atan2(_d.x, _d.z); rig.pitch = -Math.asin(clamp(_d.y, -1, 1)); this.run.way.place(m.s, m.x, m.y + m.height / 2, _a); rig.aim.copy(_a); rig.focus = rig.three.position.distanceTo(_a) }
}
