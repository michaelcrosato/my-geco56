// What makes a race an event: the flight over the track, the line-up with faces, the photo finish and the lap of honour.
import { Vector3 } from 'three'
import { clamp, lerp, smooth } from '../../core/math'
import type { CameraRig } from '../../render/camera'
import type { Race, Racer } from './race'
import { esc } from './hud'

/** Seconds of flight over the track, and along the grid. */
const FLY = 3.2, LINE = 2.7
export const INTRO = FLY + LINE
const _a = new Vector3(), _b = new Vector3()

export class Show {
  /** Seconds since the race was called; the countdown comes when it is over. */ t = 0
  private el?: HTMLElement; private shots: number[] = []; private photo?: { r: Racer; t: number; done: boolean }; private cut = new Map<Racer, number>()
  constructor(readonly race: Race) {}
  // ---- before the start ----
  begin() {
    const { race } = this, { g, track: T } = race; this.views = g.render.rigs.length; if (this.views > 1) g.render.split(1); const len = T.length, e = this.el = document.createElement('div'); e.className = 'rc rc-show'; g.root.insertBefore(e, (g as any).ui?.el ?? null); g.onEnd(() => e.remove())
    // Worth seeing from the air: a jump or something to dodge first, then a place far from the start.
    const first = (T.ramps[0]?.s ?? (T.dodges[0]?.t ?? 0.3) * len) / len, away = (x: number) => Math.min(x, 1 - x); this.shots = [away(first) > 0.12 ? first : 0.32, 0.62]
    e.innerHTML = `<div class="rc-title"><small>${esc(race.o.cup ? `${race.o.cup.o.name ?? 'Cup'} · Race ${race.o.cup.index + 1} of ${race.o.cup.o.races.length}` : 'Race')}</small><b>${esc(race.name)}</b><small>${T.closed ? `${race.laps} ${race.laps === 1 ? 'lap' : 'laps'}` : ''}</small></div><div class="rc-line">${race.racers.map((r) => `<div class="${r.player ? 'me' : ''}" style="--c:${esc(r.color)}"><i></i><span>${esc(r.name)}</span></div>`).join('')}</div>`
    const cells = [...e.querySelectorAll('.rc-line>div')]; race.racers.forEach((r, i) => race.face(cells[i].querySelector('i')!, r)); (g as any).filming = true; g.emit('filming', true)
  }
  /** One step of the opening. True when it is over, or somebody has seen enough. */
  open(dt: number): boolean {
    this.t += dt; if (this.t < INTRO && !(this.t > 0.6 && this.race.anyPress())) return false
    this.end(); return true
  }
  private views = 1
  private end() { const { g } = this.race; if (this.views > 1) g.render.split(this.views); (g as any).filming = false; g.emit('filming', false); const e = this.el; if (e) { e.classList.add('out'); g.after(0.5, () => e.remove()); this.el = undefined } for (const h of this.race.huds) { h.r.vehicle.view(); h.player.camera.cut() } }
  // ---- while it runs ----
  /** The last metres of a close finish are seen from the line, slowly. Runs in the rules, so that everybody online sees the same. */
  tick(dt: number) {
    const { race } = this, { g, track: T } = race, p = this.photo; if (p) { p.t += dt; if (p.r.done && !p.done) { p.done = true; p.t = 0 } if (p.t > (p.done ? 0.35 : 1.6)) { this.photo = undefined; if (p.r.done) this.honour(p.r); else { p.r.vehicle.view(); p.r.player!.camera.cut() } } return }
    if (race.people !== 1 || !T.closed) return; const r = race.racers.find((x) => x.player), left = r ? (race.laps - r.progress) * T.length : 99; if (!r || r.done || left > 15 || left < 6 || r.vehicle.speed < 12) return
    let rival: Racer | undefined, best = 9; for (const o of race.racers) { const d = Math.abs(race.gap(r, o)); if (o !== r && !o.done && d < best) { best = d; rival = o } } if (!rival) return
    this.photo = { r, t: 0, done: false }; g.slowmo?.(0.32, 1.5); race.sound('whoosh', r.vehicle, 0.8); (g as any).rush?.(0)
  }
  get filming() { return !!this.photo }
  // ---- cameras, once per picture ----
  frame() {
    const { race } = this, { track: T, g } = race; if (this.el && race.state === 'grid') { for (const rig of this.rigs()) this.fly(rig); return }
    if (this.photo && this.photo.r.player?.local) { const a = T.at(0), s = T.widthAt(0) / 2 + 1.6, rig = this.photo.r.player.camera; _a.copy(a.pos).addScaledVector(a.right, s).addScaledVector(a.dir, 4.5); _a.y += 1.25; _b.copy(a.pos).addScaledVector(a.dir, -1.5); _b.y += 0.7; rig.look(_a, _b, 50) }
    // The lap of honour: from the front, from the side, from the road's edge.
    for (const [r, from] of this.cut) { const rig = r.player?.camera, k = Math.floor((g.clock.time - from) / 4.5) % 3, was = (rig as any)?._honour; if (!rig || race.state === 'over' && race.results.length === 0) continue; if (was !== k) { (rig as any)._honour = k; rig.follow(r.vehicle, k === 0 ? { mode: 'orbit', distance: 5.2, height: 0.75, pitch: 0.13, yaw: r.vehicle.yaw + 2.7, spin: 0.22, fov: 50, lag: 18, blend: 0 } : k === 1 ? { mode: 'orbit', distance: 7.5, height: 0.6, pitch: 0.07, yaw: r.vehicle.yaw + 1.5, spin: -0.18, fov: 42, lag: 18, blend: 0 } : { mode: 'orbit', distance: 11, height: 1.2, pitch: 0.5, yaw: r.vehicle.yaw + 0.5, spin: 0.12, fov: 46, lag: 18, blend: 0 }); rig.cut() } }
  }
  private rigs(): CameraRig[] { return this.race.g.render.rigs }
  private fly(rig: CameraRig) {
    const { race, t } = this, T = race.track, len = T.length
    if (t < FLY) {
      const n = this.shots.length, k = Math.min(n - 1, Math.floor(t / FLY * n)), f = t / FLY * n - k, s = this.shots[k] * len + (f - 0.6) * 46, a = T.along(s, k ? -5 : 6), b = T.along(s + 34), up = k ? lerp(15, 9, f) : lerp(5.5, 8, f), floor = race.g.terrainHeight?.(a.pos.x, a.pos.z) ?? -1e9
      rig.look(_a.copy(a.pos).setY(Math.max(a.pos.y, floor) + up), _b.copy(b.pos).setY(b.pos.y + 0.5), 58)
    } else {
      // Past the noses from the first row to the last, close and low.
      const f = smooth(0, 1, clamp((t - FLY) / LINE)), front = T.grid(0), back = T.grid(race.racers.length - 1), s0 = front.t * len, s1 = back.t * len + (front.t < back.t ? -len : 0), s = lerp(s0 + 6.5, s1 + 5.5, f), a = T.along(s, lerp(T.width * 0.36, -T.width * 0.08, f)), b = T.along(s - 7.5, lerp(-0.5, 0.8, f)); rig.look(_a.copy(a.pos).setY(a.pos.y + 1.5), _b.copy(b.pos).setY(b.pos.y + 0.55), 52)
    }
    this.el!.classList.toggle('grid', t >= FLY)
  }
  /** Follows somebody who has finished. */
  honour(r: Racer) { this.cut.set(r, this.race.g.clock.time) }
}
