// Today's look: a mix of loops with moves over it, a lean, a squash, a head that turns, feet on uneven ground; word for word as it stood in
// character.ts before the motion system. It reads the face of a character and the knocks of the cue, so it draws old rules and new ones.
// The file goes when everybody is drawn by poser.ts.
import { Quaternion, Vector3 } from 'three'
import { angleTo, clamp, damp, smooth, toVec, yawOf, type Place } from '../../core/math'
import type { Animator } from '../anim'
import type { Character } from '../character'
import { plantFeet, type FootState } from '../ik'
import { Perch } from '../perch'
import { after, type Cue, type Jolt } from './cue'
import type { Look } from './halves'
import { Round } from './join'
import { Loops, Shares, WalkToday } from './walk-today'

const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion(), UP = new Vector3(0, 1, 0)
/** Shares of a look of three joints: of the trunk and the head when he aims, else of chest, neck and head. */
const AIMS = [0.35, 0.35, 0.3], TURNS = [0.2, 0.25, 0.55]
/** How much each knock squashes (below 0) or stretches the whole body. */
const SQUASH: Record<string, (j: Jolt) => number> = { jump: () => 0.16, land: (j) => -clamp(j.from.y / 45, 0.04, 0.3), pound: () => -0.22, rise: () => -0.1 }

export class ShowToday implements Look {
  private readonly round = new Round(); private mix = new Shares(); private still = new Shares(); private own?: Loops; private slots: Animator['base'] = []
  private lean = 0; private pitch = 0; private squash = 0; private behind = 0; private ropeUp = new Vector3(0, 1, 0); private lookQ = { yaw: 0, pitch: 0 }; perch?: Perch; private feet: FootState = { l: 0, r: 0, drop: 0, on: 0 }; private heard = 0; private turns = [new Quaternion(), new Quaternion(), new Quaternion()]
  constructor(readonly c: Character) {}
  begin() { this.count(0); this.c.anim.pose() }
  /** The loops that show now: as today's rules have counted them, or counted here from what other rules did. None for somebody who is carried or frozen stiff. */
  private loops(dt: number): Loops | undefined {
    const { c } = this, r = c._rules, L = r instanceof WalkToday ? r.loops : this.own ??= new Loops(c); if (!dt) L.ask(0)
    else if (L === this.own) { L.ask(dt); const A = c.anim; A.phase = ((A.phase + L.cycle * dt) % 1 + 1) % 1 }
    return L.tick === c.g.clock.tick ? L : undefined
  }
  count(dt: number) {
    const { c, mix, perch } = this, L = this.loops(dt); if (!L) return; let target = L.want
    if (c.lifted > 9 && perch && perch.kind !== 'air' && !L.held) { target = this.still; target.clear(); target.set(perch.kind === 'hang' ? 'ledge_hang' : c.rest, 1) }
    let sum = 0; for (let i = 0; i < target.n; i++) if (mix.find(target.names[i]) < 0) mix.set(target.names[i], 0)
    for (let i = 0; i < mix.n; i++) { const w = mix.w[i], j = target.find(mix.names[i]), n = w + ((j < 0 ? 0 : target.w[j]) - w) * L.pull; if (n < 0.004 && j < 0) mix.drop(i--); else { mix.w[i] = n; sum += n } }
    const base = c.anim.base; let n = 0; for (let i = 0; i < mix.n; i++) { const k = mix.names[i], b = c._clip(c.opts.moves?.[k] ?? k); if (!b) continue; const s = this.slots[n] ??= { clip: b, w: 0 }; s.clip = b; s.w = mix.w[i] / (sum || 1); base[n++] = s } base.length = n
  }
  place(dt: number) {
    const { c } = this, S = c.skills, P = c.pivot; this.round.lay(c, c._rules.spun ?? 0, c.height / 1.8, dt)
    if (c.lifted > 9 || this.perch) { const p = this.perch ??= new Perch(c, () => c.height, () => c.radius, () => c._reach), a = c.anim.actions.find((x) => !x.ending && x.upper < 0.5); p.update(dt, c.lifted > 9 && !S.state && c.alive, a?.clip.name.replace(/^.*[/:]/, '')); c._ob.position.add(p.off); if (p.turn) c._ob.quaternion.multiply(_q.setFromAxisAngle(UP, p.turn)); if (!c.lifted && !p.off.lengthSq()) this.perch = undefined }
    // Leaning into turns and squashing on landing
    for (let j; (j = after(c.cues.now, this.heard)); this.heard = j.n) this.squash = SQUASH[j.kind]?.(j) ?? this.squash
    const s = c.pacing, turn = angleTo(c.yaw, s > 0.5 ? yawOf(c.vel.x, c.vel.z) : c.yaw)
    this.lean = damp(this.lean, c.strafe ? 0 : clamp(-turn * s * 0.035, -0.2, 0.2), 8, dt); this.pitch = damp(this.pitch, c.sprinting && s > 4 ? 0.09 : 0, 6, dt); this.squash = damp(this.squash, 0, 11, dt)
    P.rotation.set(this.pitch, 0, this.lean); const q = 1 + this.squash; P.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q))
    // Rolled up it turns over once before it crashes down. On a rope it leans with it, and the rope runs past its chest, not through it.
    const over = S.state === 'pound' && S.t < S.span ? smooth(0, 1, S.t / S.span) * Math.PI * 2 : 0, swing = S.state === 'swing', rope = S.state === 'rope' || swing
    if (over) { const h = c.height * 0.5; P.rotation.x += over; P.position.y += h - Math.cos(over) * h; P.position.z = -Math.sin(over) * h } else P.position.x = P.position.z = 0
    this.behind = damp(this.behind, rope ? 1 : 0, 12, dt); if (rope || this.behind > 0.01) { if (rope) this.ropeUp.lerp(S._up(_v), 1 - Math.exp(-20 * dt)).normalize(); _q.setFromUnitVectors(UP, _w.copy(this.ropeUp).applyQuaternion(_q2.copy(c._ob.quaternion).invert())).slerp(_q2.identity(), 1 - this.behind); P.quaternion.premultiply(_q); const h = c.height * (swing ? 1 : 0.62) /* where the hands are */; _v.set(0, -h, swing ? 0 : -c.radius * 0.8 * this.behind).applyQuaternion(_q); P.position.x += _v.x; P.position.y += _v.y + h; P.position.z += _v.z } else this.ropeUp.copy(UP)
    c.nerves?.place(dt)
  }
  frame(_before: Cue, _now: Cue, _alpha: number, dt: number) {
    const { c } = this, N = c.nerves; this.gaze(dt, c.watching ?? N?.notice())
    if (c.far < 24) N?.pose(dt, c.anim.extra); c.anim.pose(); N?.lie(); N?.late(dt)
    if (c.far < 16 && !c._route && !c.parent && c.g.render.quality.name !== 'low' && !N?.clung) plantFeet(c, this.feet, dt)
  }
  private gaze(dt: number, at?: Place) {
    const { c } = this, B = c.rig.bones; if (B.head < 0) return; let yaw = 0, pitch = 0
    if (at && c.alive) { toVec(at, _v); const e: any = (at as any).height ? at : null; _v.y += e ? e.eye ?? e.height * 0.9 : 0; _w.copy(c.pos); _w.y += c.eye; _v.sub(_w); yaw = clamp(angleTo(c.yaw, yawOf(_v.x, _v.z)), -1.25, 1.25); pitch = clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.6, 0.6); if (Math.abs(angleTo(c.yaw, yawOf(_v.x, _v.z))) > 2.2) yaw = pitch = 0 }
    else if (c.strafe && c.player) pitch = clamp(c.player.input.pitch, -0.9, 0.9)
    const l = this.lookQ; l.yaw = damp(l.yaw, yaw, 7, dt); l.pitch = damp(l.pitch, pitch, 10, dt); const E = c.anim.extra; E.clear(); if (Math.abs(l.yaw) + Math.abs(l.pitch) < 0.01) return
    for (let i = 0; i < 3; i++) {
      const b = i > 1 ? B.head : i ? c.strafe ? B.chest : B.neck : c.strafe ? B.spine : B.chest, k = (c.strafe ? AIMS : TURNS)[i]; if (b < 0 || E.has(b)) continue; const parent = c.anim.bones[b].parent; if (!parent) continue
      parent.getWorldQuaternion(_q).invert(); const up = _v.copy(UP).applyQuaternion(_q), right = _w.set(1, 0, 0).applyQuaternion(c._ob.quaternion).applyQuaternion(_q); E.set(b, this.turns[i].setFromAxisAngle(up, l.yaw * k).multiply(_q2.setFromAxisAngle(right, l.pitch * k)))
    }
  }
}
