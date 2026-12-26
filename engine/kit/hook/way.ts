// The way over gaps by hook, for whoever plays by himself: which posts to take one after the other, where to stand for each, and the buttons that do it. The map of the ground knows nothing of ropes, so this is asked only
// where it finds no way on foot.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import type { Player } from '../../input/input'
import type { Grapple } from '../hook'
import { yawOf, type Place } from '../../core/math'
import { floorAt } from '../ability/aim'
import { floorBy, gripOf } from './aim'

/** One flight on the rope. */
export interface Flight { /** Where he stands for it; nothing: he throws it in the air, off the one before. */ from?: Vector3; post: Entity; /** Floor on which he comes down, unless he takes the next post before that. */ to?: Vector3 }
interface Spot { at: Vector3; /** In the air, on his way there. */ way?: Vector3; by?: Flight; up?: Spot }
const _v = new Vector3(), _g = new Vector3(), _w = new Vector3()

/** Which flights lead to a place, or nothing. */
export function wayBy(h: Grapple, to: Place): Flight[] | undefined {
  const { g, e } = h, { nav } = g, posts = h.posts.flatMap((t) => g.all(t) as Entity[]).filter((x) => !x.data.$off), o = { as: e }, hand = e.height * 0.72; if (!h.on || !posts.length) return
  const free = (a: Vector3, b: Vector3, x: Entity) => g.physics.clear(a, b, [e, x]), open: Spot[] = [{ at: e.pos.clone() }], taken = new Set<Entity>()
  /** As near to a post as he can walk, but not right below it. */
  const stand = (from: Vector3, grip: Vector3): Vector3 | undefined => {
    const good = (p: Vector3 | null | undefined) => { if (!p) return; const d = Math.hypot(grip.x - p.x, grip.y - p.y - hand, grip.z - p.z); return d < h.reach * 0.94 && d > 2 && free(_v.set(p.x, p.y + hand, p.z), grip, taking!) ? p.clone() : undefined }
    const way = nav.path(from, [grip.x, from.y, grip.z], { ...o, partial: true }), end = way?.at(-1), l = Math.hypot(grip.x - from.x, grip.z - from.z), here = good(from); if (end && end.distanceTo(from) > 0.5) { const back = way!.length > 1 ? way!.at(-2)! : from, p = good(end.clone().lerp(back, Math.min(0.9, 0.7 / Math.max(0.7, end.distanceTo(back))))); if (p) return p }
    for (let d = Math.floor(l); d > 0.5; d--) { const f = nav.floor([from.x + (grip.x - from.x) * d / l, from.y, from.z + (grip.z - from.z) * d / l], 0.7), p = f && good(f); if (p && nav.reachable(from, p, o)) return p } return here
  }
  /** Where he comes down when a ring in the air has let him go: on the first floor below his flight with room behind its edge, for he can brake in the air. */
  const beyond = (grip: Vector3, x: number, z: number) => {
    const s = (h.opts.speed ?? 19) * 0.8, up = e.mover!.rise(Math.max(1.2, e.jumpHeight) * 0.95), G = g.physics.gravity * e.mover!.heavy * 1.15, y0 = grip.y - e.height * 0.95, floor = (d: number, y: number) => floorAt(g, grip.x + x * d, grip.z + z * d, y + 1.2, e)
    for (let d = 3; d < 26; d += 0.7) { const t = d / s, y = y0 + up * t - G * t * t / 2, f = floor(d, y); if (f === undefined || y > f + 16) { if (y < y0 - 30) return; continue } if (y < f - 0.3) return; const in2 = floor(d + 2, y), k = in2 !== undefined && Math.abs(in2 - f) < 0.5 ? 2 : floor(d + 1, y) !== undefined ? 1 : 0.5; return new Vector3(grip.x + x * (d + k), f, grip.z + z * (d + k)) } return undefined
  }
  let taking: Entity | undefined; for (let turn = 0; open.length && turn < 40; turn++) {
    const q = open.shift()!; if (!q.way && q.by && nav.reachable(q.at, to, o)) { const out: Flight[] = []; for (let s: Spot | undefined = q; s?.by; s = s.up) out.unshift(s.by); return out }
    for (const x of posts) {
      if (taken.has(x)) continue; taking = x; const grip = gripOf(x, new Vector3()), d = q.at.distanceTo(grip); let from: Vector3 | undefined
      if (q.way) { if (d > h.reach + 3 || d < 3 || _w.subVectors(grip, q.at).setY(0).normalize().dot(q.way) < 0.2 || !free(q.at, grip, x)) continue } else { from = stand(q.at, grip); if (!from) continue }
      const start = from ?? q.at, land = floorBy(g, e, x, grip, _g, start)?.clone(), l = Math.hypot(grip.x - start.x, grip.z - start.z) || 1, wx = (grip.x - start.x) / l, wz = (grip.z - start.z) / l; taken.add(x)
      if (land) { open.push({ at: land, by: { from, post: x, to: land }, up: q }); continue } const down = beyond(grip, wx, wz); if (down) open.push({ at: down, by: { from, post: x, to: down }, up: q }); open.push({ at: grip.clone(), way: new Vector3(wx, 0, wz), by: { from, post: x }, up: q })
    }
  } return undefined
}

/** Presses the buttons for such a way, one step after the other. */
export class Crossing {
  private i = 0; private t = 0; private phase: 'walk' | 'aim' | 'fly' = 'walk'; private walk?: { done: boolean }
  constructor(readonly h: Grapple, readonly p: Player, readonly way: Flight[], private readonly go: (to: Vector3) => { done: boolean }, private readonly halt: () => void) {}
  /** Looks to where the hook shall go: with the eyes, or, where the view stays as it is, by turning there. */
  private aim(x: Entity) { const { h: { e }, p } = this, grip = gripOf(x, _g), dx = grip.x - e.pos.x, dz = grip.z - e.pos.z; if (/third|first/.test(p.input.view)) p.input.set({ yaw: yawOf(dx, dz), pitch: -Math.atan2(grip.y - e.pos.y - e.height * 0.8, Math.hypot(dx, dz)) * (p.input.view === 'first' ? 1 : 0.6) }); else e.face(grip) }
  private push(to?: Vector3) { const { e } = this.h; if (!to) { this.p.input.set({ dir: { x: 0, z: 0 } }); return } const x = to.x - e.pos.x, z = to.z - e.pos.z, l = Math.hypot(x, z) || 1; this.p.input.set({ dir: { x: x / l, z: z / l } }) }
  /** In the air: faster or slower, so that he comes down where he means to. */
  private steer(to: Vector3) {
    const { e } = this.h, v = e.vel, G = e.g.physics.gravity * e.mover!.heavy * 1.2, high = e.pos.y - to.y, t = high > 0 ? (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * G * high))) / G : 0.4, x = to.x - e.pos.x, z = to.z - e.pos.z, l = Math.hypot(x, z) || 1, now = (v.x * x + v.z * z) / l, want = l / Math.max(0.15, t), k = now > want * 1.12 ? -1 : now < want * 0.95 ? 1 : 0; this.p.input.set({ dir: { x: x / l * k, z: z / l * k } })
  }
  tick(dt: number): 'there' | 'lost' | undefined {
    const { h, p, way } = this, { e } = h, f = way[this.i], next = way[this.i + 1]; this.t += dt; if (!f) return 'there'
    if (this.phase === 'walk') { if (!f.from) { this.phase = 'aim'; this.t = 0 } else { this.walk ??= this.go(f.from); if (!this.walk.done && this.t < 20) return; this.halt(); this.push(); this.phase = 'aim'; this.t = 0 } }
    if (this.phase === 'aim') { this.aim(f.post); if (this.t < 0.1 && f.from) return; if (h.target === f.post && h.ready) p.input.set({ press: [h.action] }); else if (this.t > 0.9 && h.ready) h.throw(f.post); else if (this.t > 2) return 'lost'; else return; this.phase = 'fly'; this.t = 0; return }
    // On his way: on to the next as soon as that can be caught, else until he stands.
    if (f.to && !h.carries && h.doing !== 'out' && !e.grounded) this.steer(f.to); else this.push(f.to ?? (next ? gripOf(next.post, _w) : undefined)); if (next && !next.from && h.doing !== 'out' && this.t > 0.3) { this.aim(next.post); if (h.target === next.post && h.ready) { p.input.set({ press: [h.action] }); this.i++; this.t = 0; return } }
    if (e.grounded && !h.carries && h.doing !== 'out' && this.t > 0.4) { this.push(); this.i++; this.phase = 'walk'; this.walk = undefined; this.t = 0; if (f.to && f.to.distanceTo(e.pos) > 9) return 'lost'; return this.i >= way.length ? 'there' : undefined } return this.t > 5 ? 'lost' : undefined
  }
}
