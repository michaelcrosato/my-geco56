// The view of a siege: it comes as near as all foes allow, leans in for a boss and for the last one, and lets go as soon as the player looks for himself.
import { Vector3 } from 'three'
import type { Siege } from '../siege'
import { clamp, damp } from '../../core/math'
import { choosing } from '../choose'

export class Eye {
  private view = { at: [0, 0, 0] as [number, number, number], r: 1e4, look: new Vector3(), share: 0, distance: undefined as number | undefined }
  private near = 1; private free = -9; private was = [0, 0, 0]; private hand = -9; private clock = 0; private gazes = -9; private gazed = new Vector3(); private mid = new Vector3()
  /** Until when it looks at a boss who has just come. */ guest = -9
  constructor(readonly s: Siege) { const { g } = s; g.camera.hint(this.view); const aim = () => { this.hand = this.clock }, on = ['pointermove', 'pointerdown']; for (const n of on) addEventListener(n, aim); g.onEnd(() => { for (const n of on) removeEventListener(n, aim) }) }
  /** Turns to a place for some seconds. */ gaze(at: Vector3, seconds: number) { this.gazed.copy(at); this.gazes = this.s.g.time + seconds }
  frame(dt: number) {
    this.clock += dt; const { s, view: v } = this, g = s.g, rig = g.camera; if (!(rig.target instanceof Vector3) || rig.mode !== 'top') return; const t = rig.target, now = [t.x, t.z, rig.distance], H = g.render.height, small = H < 500 || g.render.width / H < 0.85
    if (now.some((x, i) => Math.abs(x - this.was[i]) > 0.02) && this.was[2] && !g.boards[0]?.settling) this.free = this.clock + 7; this.was = now; if (g.players.some((p) => choosing(p))) return /* a ring is open: nothing moves under it */; if (this.clock - this.hand < 1.2) return // nor under a pointer that is on its way
    const L = s.foes, boss = L.find((e) => s.kinds[e.data.kind].boss), one = s.left === 1 && L.length === 1 && s.waves[s.n - 1]?.foes.reduce((n, f) => n + f[1], 0) > 3 ? L[0] : undefined, held = this.clock < this.free || s.ended || g.render.rigs.length > 1 /* in a divided picture everybody sees all of it */, spot = g.time < this.gazes
    // The crowd: as near as all of them fit with some road around them.
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const e of L) { const p = e._ob.position; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z) } const W = g.render.width / H, T = rig.distance * Math.tan((rig.o.fov ?? 36) * (W < 1 ? Math.min(1.45, 1 + (1 - W) * 0.75) : 1) * Math.PI / 360), round = Math.abs(Math.sin(rig.yaw)) > 0.7, wide = (round ? z1 - z0 : x1 - x0) / 2, deep = (round ? x1 - x0 : z1 - z0) / 2, all = L.length ? clamp(Math.max(wide / (T * W) + 0.46, deep * Math.sin(rig.pitch) / T + 0.42), small ? 0.66 : 0.74, 1) : 1; this.mid.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    const [e, share, near] = spot ? [this.gazed, 0.6, 0.74] as const : held ? [undefined, 0, 1] as const : boss && g.time < this.guest ? [boss._ob.position, 0.85, 0.5] as const : one ? [one._ob.position, 0.6, s.n === s.waves.length ? 0.6 : 0.7] as const : boss && small ? [boss._ob.position, 0.5, 0.74] as const : L.length ? [this.mid, (1 - all) * 1.4, all] as const : [undefined, 0, 1] as const
    const quick = g.time < this.guest ? 3.2 : 1.1; if (e) { if (v.share < 0.03) v.look.copy(e); else v.look.set(damp(v.look.x, e.x, quick * 1.6, dt), 0, damp(v.look.z, e.z, quick * 1.6, dt)) } v.share = damp(v.share, share, quick, dt); this.near = damp(this.near, near, quick, dt); v.distance = rig.distance * this.near
  }
}
