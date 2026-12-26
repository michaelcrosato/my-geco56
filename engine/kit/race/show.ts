// What makes a race an event: the flight over the track, the line-up with faces, the photo finish and the lap of honour.
import { Vector3 } from 'three'
import { clamp, lerp, smooth } from '../../core/math'
import type { CameraRig } from '../../render/camera'
import type { Race, Racer } from './race'
import { esc } from '../../ui/ui'
import { shown, t } from '../../ui/lines'

/** Seconds of flight over the track, and along the grid. */
const FLY = 3.2, LINE = 2.7
export const INTRO = FLY + LINE
const _a = new Vector3(), _b = new Vector3()

/** A camera beside the road: metres along, how many before it, where, and how often the view had been placed when it last looked. */ interface Cut { s: number; n: number; at: Vector3; looks?: number }
export class Show {
  /** Seconds since the race was called; the countdown comes when it is over. */ t = 0
  private el?: HTMLElement; private shots: number[] = []; private faces: [HTMLElement, Racer][] = []; private photo?: { r: Racer; t: number; done: boolean }; private cut = new Map<Racer, Cut>()
  constructor(readonly race: Race) {}
  // ---- before the start ----
  begin() {
    const { race } = this, { g, track: T } = race; this.views = g.render.rigs.length; if (this.views > 1) g.render.split(1); const len = T.length, e = this.el = document.createElement('div'); e.className = 'ui-rc ui-rc-show'; g.root.insertBefore(e, (g as any).ui?.el ?? null); g.onEnd(() => e.remove())
    // Worth seeing from the air: a jump or something to dodge first, then a place far from the start.
    const first = (T.ramps[0]?.s ?? (T.dodges[0]?.t ?? 0.3) * len) / len, away = (x: number) => Math.min(x, 1 - x); this.shots = [away(first) > 0.12 ? first : 0.32, 0.62]
    e.innerHTML = `<div class="ui-rc-title"><small>${esc(race.o.cup ? `${shown(race.o.cup.o.name ?? t`Cup`)} · ${t`Race ${race.o.cup.index + 1} of ${race.o.cup.o.races.length}`}` : t`Race` /* over the name of the track */)}</small><b>${esc(race.name)}</b><small>${T.closed ? esc(t.n(race.laps, { one: '{count} lap', other: '{count} laps' })) : ''}</small></div><div class="ui-rc-line">${race.racers.map((r) => `<div class="${r.player ? 'ui-me' : ''}" style="--c:${esc(r.color)}"><i></i><span>${esc(r.name)}</span></div>`).join('')}</div>`
    const cells = [...e.querySelectorAll('.ui-rc-line>div')]; this.faces = race.racers.map((r, i) => [cells[i].querySelector('i')!, r]); (g as any).filming = true; g.emit('filming', true)
  }
  /** One step of the opening. True when it is over, or somebody has seen enough. */
  open(dt: number): boolean {
    // Faces are taken during the flight, one at a time: while the scene is built nobody can be drawn yet.
    this.t += dt; if (this.t > 0.4) { const x = this.faces.shift(); if (x) this.race.face(...x) } if (this.t < INTRO && !(this.t > 0.6 && this.race.anyPress())) return false
    this.end(); return true
  }
  private views = 1
  private end() { const { g } = this.race; if (this.views > 1) g.render.split(this.views); (g as any).filming = false; g.emit('filming', false); const e = this.el; if (e) { e.classList.add('ui-out'); g.after(0.5, () => e.remove()); this.el = undefined } for (const h of this.race.huds) { h.r.vehicle.view(); h.player.camera.cut() } }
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
    // The lap of honour, as television shows it: from cameras beside the road, each until they are past it.
    for (const [r, c] of this.cut) { const rig = r.player?.camera; if (!rig || (g as any).replay?.playing) continue; if (c.looks !== undefined && (rig.looks !== c.looks || rig.mode !== 'free')) { this.cut.delete(r); continue } /* the game has turned it elsewhere: an ending of its own */ const v = r.vehicle, s = v.near.t * T.length, past = c.s < 0 ? 99 : race.gapS(c.s / T.length, v.near.t), rest = r.driver?.rest; if (rest ? c.s < 0 : past > 16 || past < -75) { c.n++; c.s = (s + 34) % T.length; this.stand(c, rest); rig.cut() } _b.copy(v._ob.position); _b.y += 0.6; const d = c.at.distanceTo(_b); rig.look(c.at, _b, clamp(Math.atan2(5.2, d) * 114.6, 17, 58)); c.looks = rig.looks }
  }
  /** A place for a camera beside the road: outside of the bend, now low, now high, and never inside a hill. Where they come to rest it stands in front of them, and looks over the rows before. */
  private stand(c: Cut, rest?: { s: number; side: number }) {
    const { track: T, g } = this.race; if (rest) { const a = T.along(rest.s, rest.side + 2.5); c.at.copy(a.pos).addScaledVector(a.dir, 10); c.at.y = Math.max(c.at.y, g.terrainHeight?.(c.at.x, c.at.z) ?? -1e9) + 3.2; return }
    const t = c.s / T.length, a = T.at(t), bend = T.line.bend[Math.floor(t * T.line.n) % T.line.n], side = Math.abs(bend) > 1 / 120 ? -Math.sign(bend) : c.n % 2 ? 1 : -1, roof = T.covered(c.s, 8), out = roof ? a.width / 2 - 0.4 : a.width / 2 + 2; c.at.copy(a.pos).addScaledVector(a.right, side * out); c.at.y = Math.max(c.at.y, roof ? -1e9 : g.terrainHeight?.(c.at.x, c.at.z) ?? -1e9) + (roof ? 1.6 : [1.1, 3.6, 1.7][c.n % 3])
  }
  /** Beside the line, looking back at those who come: where the finish is seen from. In the air a good way behind the ring, so that they come through it. */
  private line() { const { track: T, goal, course } = this.race, sky = course?.ground === 'air', a = T.at(goal), p = a.pos.clone().addScaledVector(a.right, sky ? 7 : T.widthAt(goal) / 2 + 1.4).addScaledVector(a.dir, sky ? 38 : 7.5); p.y = Math.max(p.y, this.race.g.terrainHeight?.(p.x, p.z) ?? -1e9) + 1.3; return p }
  /** The finish once more, slowly, from beside the line, and then the lap of honour. */
  private async again(r: Racer) {
    const { race } = this, g = race.g as any, since = g.time; if (race.people !== 1 || !r.player || !g.replay?.keeps && !g.replay?.keep || g.demo) return; await g.wait(1.7); if (race.state !== 'run') return
    const near = race.racers.filter((x) => x !== r).sort((a, b) => Math.abs(race.gap(r, a)) - Math.abs(race.gap(r, b)))[0], me = race.huds.find((h) => h.r === r); me?.quiet(true); this.again_ = true; try { await g.replay({ of: near && Math.abs(race.gap(r, near)) < 25 ? [r.who, near.who] : r.who, seconds: 3.1, at: g.time - since, slow: 0.35, camera: this.line() }) } finally { this.again_ = false; me?.quiet(false); r.player?.camera.cut() }
  }
  private again_ = false; /** @internal the finish is being shown once more: the table waits */ get showing() { return this.again_ }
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
    this.el!.classList.toggle('ui-grid', t >= FLY)
  }
  /** Follows somebody who has finished. */
  honour(r: Racer) { this.cut.set(r, { s: -1, n: 0, at: new Vector3() }); void this.again(r) }
}
