// Conversations are staged: the camera moves in and frames both people, they turn to each other, and it all goes back afterwards.
import { Vector3 } from 'three'
import type { Player } from '../input/input'
import type { CameraRig } from '../render/camera'
import type { Ui } from './ui'
import { Entity } from '../core/entity'
import { angleTo, clamp, yawOf } from '../core/math'

const _at = new Vector3(), _dir = new Vector3(), _aim = new Vector3()
const way = (yaw: number, pitch: number, out: Vector3) => out.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
const tallOf = (e: Entity) => clamp((e as any).height ?? 1.7, 0.5, 6), ease = (k: number) => k * k * (3 - 2 * k)

interface Stand { e: Entity; yaw: number; last: number }
export class Stage {
  /** Set false to leave the camera alone in every conversation. */
  camera = true
  private rig?: CameraRig; private by?: Entity; private hero?: Entity; private on = false; private k = 0; private rest = 0; private hp = 0; private away = false
  /** The view they get: the middle, the way it looks, and how far off. */ private mid = new Vector3(); private yaw = 0; private pitch = 0; private dist = 1
  /** Who turned, and how they stood before. */ private turned?: Stand; private mine?: Stand
  constructor(readonly ui: Ui) {}
  /** Somebody begins to speak. */
  begin(who: Entity | undefined, player: Player | undefined, camera: boolean) {
    this.rest = 0; const { g } = this.ui, p = player ?? g.player, hero = p?.entity; if (!who || !hero || who === hero || !hero.alive || (g as any).filming || !who.alive) return
    const by: any = who, far = who.dist(hero); if (!(by.actor || typeof by.play === 'function') || by.player || far > 9 || far < 0.3) return
    // Spoken to again while turning back: what counts is how they stood at first.
    const stood = (e: Entity): Stand => { const i = this.homes.findIndex((h) => h.e === e), yaw = i < 0 ? e.yaw : this.homes.splice(i, 1)[0].yaw; return { e, yaw, last: e.yaw } }; const online = this.ui.shell.online; if (!this.mine && !online) this.mine = stood(hero)
    if (by !== this.by) { this.back(); if (!online && !by.parent && !by.legs?.moving && (by.vel?.lengthSq() ?? 0) < 0.04) this.turned = stood(who) } this.by = who; this.hero = hero
    if (by.actor && !by.watching) { by.look?.(hero); this.away = true }
    const rigs = g.render.rigs, rig = rigs[Math.min(p.view, rigs.length - 1)]
    if (!camera || !this.camera || hero.parent || !['third', 'iso', 'top', 'side'].includes(rig.mode) || rigs.length === 1 && g.players.filter((x) => x.local && !x.bot).length > 1 || this.danger()) { this.on = false; return }
    this.hp = hero.hp; this.place(rig, who, hero); this.rig = rig
  }
  /** Does anything attack the hero, or is about to? */
  private danger() { const h = this.hero!; return h.hp < this.hp || !!this.ui.g.ai?.brains.some((b) => b.on && b.level === 'alert' && !b.def.peaceful && b.target && b.e !== this.by && b.e.dist(h) < 22) }
  /** Finds a view from which both are seen, near the way the camera looks already. */
  private place(rig: CameraRig, a: Entity, b: Entity) {
    const { g } = this.ui, cam = rig.three, tall = Math.max(tallOf(a), tallOf(b)), gap = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), see = Math.max(tall * 2.1, (gap * 0.82 + tall) * 1.2 / Math.max(0.4, cam.aspect)), slope = 2 * Math.tan(cam.fov * Math.PI / 360)
    cam.getWorldDirection(_dir); const yaw = Math.atan2(_dir.x, _dir.z), pitch = -Math.asin(clamp(_dir.y, -1, 1)), dist = Math.min(see / slope, Math.max(1.5, rig.focus) * (cam.aspect < 0.8 ? 1.3 : 0.92)), low = Math.min(a.pos.y, b.pos.y)
    this.mid.set((a.pos.x + b.pos.x) / 2, low + tall * 0.55 - dist * slope * 0.13, (a.pos.z + b.pos.z) / 2); this.dist = dist; this.yaw = yaw; this.pitch = Math.min(pitch, 0.42)
    if (rig.mode === 'side') { this.pitch = pitch; this.on = true; return }
    const to = yawOf(a.pos.x - b.pos.x, a.pos.z - b.pos.z), free = (e: Vector3, d: Vector3, max: number) => (g.physics.sweep(e, d, 0.2, { max, ignore: [a, b], tag: '\u0000none' })?.dist ?? max) / max; let best = 1e9
    // Over the hero's shoulder, from the side that is nearest; from behind the speaker only when that is a long way round.
    for (const [turn, cost] of [[0.95, 0], [-0.95, 0], [1.35, 0.1], [-1.35, 0.1], [2.1, 1.3], [-2.1, 1.3]]) for (const p of [clamp(pitch * 0.45, 0.14, 0.34), 0.55]) {
      const y = to + turn; _at.set(this.mid.x, low + tall * 0.75, this.mid.z); way(y, p, _dir).negate(); let bad = 1 - free(_at, _dir, dist)
      for (const e of [a, b]) { _at.set(e.pos.x, e.pos.y + tallOf(e) * 0.85, e.pos.z); _aim.copy(this.mid).addScaledVector(_dir, dist).sub(_at); const l = _aim.length(); bad += (1 - free(_at, _aim.divideScalar(l), l * 0.95)) * 0.6 }
      const cost2 = Math.abs(angleTo(yaw, y)) * 0.55 + cost + bad * 6 + (p > 0.5 ? 0.5 : 0); if (cost2 < best && bad < 0.7) { best = cost2; this.yaw = y; this.pitch = p }
    }
    this.on = true
  }
  /** The last words were read. The view stays for a moment: often somebody goes on. */
  end() { this.rest = 0.45 }
  /** Everybody stands as they did before. */
  private back() { const t = this.turned; if (this.away && this.by?.alive) (this.by as any).look?.(); this.away = false; this.turned = undefined; if (t && t.e.alive && Math.abs(angleTo(t.e.yaw, t.last)) < 0.02) this.homes.push({ e: t.e, yaw: t.yaw, t: 0.9 }) }
  /** The hero looks where they looked, unless the player has turned them. */
  private free() { const m = this.mine; this.mine = undefined; if (m?.e.alive && Math.abs(angleTo(m.e.yaw, m.last)) < 0.02) this.homes.push({ e: m.e, yaw: m.yaw, t: 0.9 }) }
  private homes: { e: Entity; yaw: number; t: number }[] = []
  /** @internal turning is part of the game, so it happens on its steps */
  tick(dt: number) {
    if (this.rest > 0 && (this.rest -= dt) <= 0) { this.on = false; this.back(); this.free(); this.by = undefined }
    if (this.on && this.danger()) this.on = false
    const { by, hero, turned } = this; if (by?.alive && hero?.alive && !this.ui.shell.online && !this.rest) { if (turned) { by.face(hero, 5, dt); turned.last = by.yaw } if (!hero.parent && (hero.vel?.lengthSq() ?? 0) < 0.04) { hero.face(by, 7, dt); if (this.mine) this.mine.last = hero.yaw } }
    for (let i = this.homes.length - 1; i >= 0; i--) { const h = this.homes[i]; if ((h.t -= dt) <= 0 || !h.e.alive || h.e === by || (h.e.vel?.lengthSq() ?? 0) > 0.04) { this.homes.splice(i, 1); continue } h.e.yaw += angleTo(h.e.yaw, h.yaw) * (1 - Math.exp(-6 * dt)) }
  }
  /** @internal after the camera has moved, before it draws */
  frame(dt: number) {
    const { rig } = this; if (!rig) return; const { g } = this.ui; if ((g as any).filming || rig.inShot || rig.mode === 'free' || rig.mode === 'fixed') { this.k = 0; this.on = false; return }
    this.k = clamp(this.k + (this.on ? dt / 0.95 : -dt / 0.7)); if (!this.k) { this.rig = this.on ? rig : undefined; return }
    const k = ease(this.k), cam = rig.three, focus = Math.max(0.5, rig.focus); cam.getWorldDirection(_dir); const yaw = Math.atan2(_dir.x, _dir.z), pitch = -Math.asin(clamp(_dir.y, -1, 1)); _aim.copy(cam.position).addScaledVector(_dir, focus).lerp(this.mid, k)
    const dist = focus * (this.dist / focus) ** k; way(yaw + angleTo(yaw, this.yaw) * k, pitch + (this.pitch - pitch) * k, _dir); cam.position.copy(_aim).addScaledVector(_dir, -dist)
    const floor = g.terrainHeight?.(cam.position.x, cam.position.z); if (floor !== undefined && cam.position.y < floor + 0.4) cam.position.y = floor + 0.4
    cam.lookAt(_aim); rig.focus = dist
  }
  /** Is a view being held or given back? */ get busy() { return this.k > 0 }
  clear() { this.rig = this.by = this.hero = this.turned = this.mine = undefined; this.on = this.away = false; this.k = this.rest = 0; this.homes = [] }
}
