// What a vehicle makes you hear and feel: engine and tyres, thumps and scrapes, the kick of a boost.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { shows } from '../../core/entity'
import { clamp, damp, smooth } from '../../core/math'
import type { Vehicle, VehicleKind } from '../vehicle'
import { DRIFT_COLORS, type WheelFx } from './fx'

const MOTOR: Record<VehicleKind, string | null> = { kart: 'kart', car: 'car', racer: 'sport', truck: 'truck', buggy: 'car', bike: 'bike', hover: 'hover', board: null, tank: 'tank', boat: 'boat', plane: 'prop', heli: 'heli', ship: 'spaceship' }
const GEARS: Partial<Record<VehicleKind, number>> = { kart: 3, car: 5, racer: 7, truck: 6, bike: 6, buggy: 4 }
/** Streaks and blur on this screen: a small one has less room for them. */
const room = (g: any) => (g.render.height < 520 || g.render.width < 520 ? 0.45 : 1)
interface Loop { stop(fade?: number): void; set(o: { volume?: number; pitch?: number }): void }
const _a = new Vector3(), _b = new Vector3()

export class Juice {
  private motor?: { set(rpm: number, load?: number): void; stop(fade?: number): void; volume: number }; private dip = 0; private loud = 0; private skid?: Loop; private wind?: Loop; private rumble?: Loop; private windy = 0; private rough = 0; private shook = 0; private rpm = 0; private squeal = 0; private quiet = 0; private started = false; private gear = 0; private between = 0; private grind?: Loop; private grinding = 0; private sparked = 0
  constructor(readonly v: Vehicle, readonly fx: () => WheelFx) {
    const near = () => v.player?.local ? v.player : undefined, cam = () => near()?.camera, say = (name: string, volume = 1, pitch = 1) => { if (volume > 0.25) this.dip = Math.max(this.dip, Math.min(1, volume)); if (volume > 0.03) this.g.sfx?.(name, { at: v, volume, pitch }) }, single = () => v.g.render.rigs.length === 1, on = (event: string, fn: (x: any) => void) => v.on(event, shows(fn))
    on('hop', () => say('jump', 0.32, 1.35)); on('jump', () => say('jump', 0.6)); on('trick', () => { say('whoosh', 0.8, 1.2); near()?.input.rumble(0.3, 0.12) })
    on('land', ({ speed, air }) => { if (speed < 2.5) return; const k = clamp(speed / 14); say('land', 0.35 + k * 0.8, 1.1 - k * 0.3); this.at(0, 0.02, 0); const wet = (this.g.water?.depth(v.pos.x, v.pos.z) ?? 0) > 0.2; if (air > 0.25 && !(wet && v.kind === 'boat') /* a hull throws up water: g.water.slapped */) fx().burst(wet ? 'spray' : 'dust', _a, { n: Math.round(6 + k * 14), size: 0.6 + k * 0.7, color: wet ? '#e8f6ff' : this.dust, vel: v.vel }); if (air > 0.35) cam()?.shake(0.1 + k * 0.32); near()?.input.rumble(0.25 + k * 0.5, 0.14) })
    on('charge', ({ level }) => { say('charge', 0.4, 0.85 + level * 0.22); for (const s of [1, -1]) { this.at(s * v.half.x * 0.8, 0.12, -v.half.z * 0.62); fx().burst('charge', _a, { color: DRIFT_COLORS[level - 1], n: 10 + level * 4, vel: v.vel, size: 0.8 }) } near()?.input.rumble(0.2 + level * 0.12, 0.1) })
    on('boost', ({ seconds, power }) => { if (seconds < 0.2) return; say('boost', 0.9, 1.1 - Math.min(0.3, seconds * 0.08)); if (near()) say('whoosh', 0.55, 0.7); cam()?.punch(5 + power * 20); cam()?.kick(-0.012); if (near() && single()) this.g.rush?.(0.62 * room(this.g), Math.min(seconds, 1.2)); near()?.input.rumble(0.5, 0.2) })
    on('crash', ({ speed, square, normal }) => { const k = clamp(speed / 22); say(square > 0.5 ? 'impact_metal' : 'impact_soft', 0.4 + k, 1.1 - k * 0.3); if (k > 0.15) { say('hit_heavy', 0.3 + k * 0.9, 0.62); if (square > 0.5 && k > 0.35) say('crunch', k * 0.7, 0.8); } _a.copy(v.pos).addScaledVector(normal, -Math.min(v.half.x, v.half.z)).addScaledVector(v.up, v.half.y * 0.7); fx().burst('sparks', _a, { n: Math.round(5 + k * 22), dir: normal, vel: v.vel, size: 0.7 + k * 0.5 }); cam()?.shake(0.08 + k * 0.5); near()?.input.rumble(0.3 + k * 0.7, 0.16 + k * 0.14) })
    on('bump', ({ other, speed }) => { const k = clamp(speed / 12); say('impact_soft', 0.45 + k * 0.7); say('impact_metal', 0.2 + k * 0.5, 0.82); if (k > 0.3) say('hit_heavy', k * 0.7, 0.7); _a.copy(v.pos).add(other.pos).multiplyScalar(0.5).addScaledVector(v.up, 0.5); fx().burst('sparks', _a, { n: Math.round(4 + k * 10), vel: v.vel, size: 0.7 }); cam()?.shake(0.1 + k * 0.22); near()?.input.rumble(0.3 + k * 0.4, 0.12) })
    on('spinout', () => { say('skid', 1, 0.9); say('hit_heavy', 1, 0.7); say('impact_metal', 0.6, 0.75); this.at(0, v.half.y, 0); fx().burst('sparks', _a, { n: 18, color: '#ffe08a', size: 1 }); if (this.g.fx) this.g.fx('stars', v, { seconds: 1.1 }); cam()?.shake(0.55); near()?.input.rumble(1, 0.4) })
    on('honk', () => say('horn', 0.8, v.kind === 'truck' ? 0.7 : v.kind === 'kart' || v.kind === 'bike' ? 1.3 : 1)); on('slipstream', () => say('whoosh', 0.7)); on('reset', () => { say('teleport', 0.5); cam()?.cut() }); on('nearmiss', ({ side }: any) => { say('whoosh', 0.9, 1.35); near()?.input.rumble(0.22, 0.09); const c = cam(); if (c) { c.shake(0.09); c.punch(1.6) } void side }); on('splash', () => say('splash', 1)); v.on('remove', () => this.stop())
  }
  /** Something else is to be heard: the motor steps back, 0..1. */ hush(k: number) { this.dip = Math.max(this.dip, k) }
  private get g(): any { return this.v.g }
  private get dust() { const s = this.v.surface; return s === 'grass' ? '#8f9a62' : s === 'sand' || s === 'packed' ? '#e2c892' : s === 'snow' || s === 'piste' ? '#dbe9ff' : s === 'dirt' || s === 'path' ? '#b08a62' : '#c9c6c2' }
  /** A point of the vehicle in the world, into _a. */
  private at(x: number, y: number, z: number) { const v = this.v; _a.copy(v.pos).addScaledVector(v.up, y); _b.set(x, 0, z).applyQuaternion(v.quat); _a.add(_b) }
  frame(dt: number) {
    const v = this.v, a = this.g.audio, kind = v.rig.motor?.meta.sound as typeof MOTOR[VehicleKind] ?? MOTOR[v.kind]; if (typeof a?.engine !== 'function') return
    // Parked and forgotten: switched off, until somebody drives it again.
    const live = !!v.player || v.controls.gas > 0 || v.vel.lengthSq() > 1 || v._rev > 0; this.quiet = live ? 0 : this.quiet + dt; if (this.quiet > 4) { if (this.started) this.stop(); return }
    if (!this.started) { this.started = true; if (kind) this.motor = a.engine(kind, { at: v, volume: this.loud = v.player ? 0.42 : 0.17, pitch: 0.95 + (v.id * 37 % 11) * 0.011 }) }
    const top = v.tune.speed, u = clamp(Math.abs(v.speed) / top, 0, 1.25), n = GEARS[v.kind] ?? 1; let r = u
    if (n > 1) { let g = Math.min(n - 1, Math.floor(u ** 0.8 * n)); if (g < this.gear && u ** 0.8 * n > this.gear - 0.18) g = this.gear; if (g !== this.gear) { if (g > this.gear && v.controls.gas > 0.3 && v.grounded) { this.between = 0.13; if (v.player) this.g.sfx?.('pop', { at: v, volume: 0.32, pitch: 0.55 + g * 0.05 }) } this.gear = g } const lo = (g / n) ** 1.25, hi = ((g + 1) / n) ** 1.25; r = 0.4 + 0.56 * clamp((u - lo) / (hi - lo)) + g * 0.02; if (u < 0.02) r = 0; else if (g === 0) r = 0.12 + 0.84 * clamp(u / hi) } else if (v.kind === 'heli') r = 0.55 + u * 0.45
    if (v._rev > 0) r = 0.5 + 0.35 * Math.abs(Math.sin(v.g.clock.time * 9 + v.id)); if (!v.grounded && v.controls.gas > 0.3 && !(v.kind === 'plane' || v.kind === 'heli' || v.kind === 'ship')) r = Math.min(1.1, r + 0.22); if (v.boosting > 0) r = Math.min(1.12, r + 0.12); if (v.drifting) r = Math.min(1.05, r + 0.06)
    this.rpm = damp(this.rpm, r, r < this.rpm - 0.2 ? 22 : 9, dt); this.between -= dt; this.motor?.set(this.rpm, this.between > 0 ? 0 : Math.max(v.controls.gas, v.boosting > 0 ? 1 : 0, v._rev))
    // What happens is louder than what goes on: the motor steps back for a moment.
    if (this.motor && this.dip > 0) { this.dip = Math.max(0, this.dip - dt * 1.6); this.motor.volume = this.loud * (1 - 0.6 * Math.min(1, this.dip * 1.4)) }
    const off = !!v.track && v.near.dist > 0.05, kerb = off && v.near.dist < 0.95 && v.track!.style.kerb && Math.abs(v.track!.line.bend[v.near.i]) > 1 / 95; this.feel(dt, u, v.kind === 'hover' || v.kind === 'boat' || v.flies ? 0 : kerb ? 0.75 : v.surface === 'road' ? 0 : v.surface === 'boards' ? 0.35 : off ? 0.9 : 0.4)
    this.scrape(dt)
    // Tyres: heard for people, and for others only close by.
    const hard = v.surface === 'road' || v.surface === 'boards', slide = !v.grounded || v.kind === 'hover' || v.kind === 'boat' || v.kind === 'tank' || v.kind === 'ship' ? 0 : v.drifting ? 0.55 : smooth(0.16, 0.45, Math.abs(v.slip)) * smooth(5, 14, v.vel.length()) + (v.controls.brake > 0.5 && v.speed > 7 ? 0.45 : 0); this.squeal = damp(this.squeal, clamp(slide) * (hard ? 1 : 0.35), 12, dt)
    if (this.squeal > 0.04 && !this.skid && (v.player || v.kind !== 'board')) this.skid = this.g.sfx?.('skid', { at: v, loop: true, volume: 0.01, range: v.player ? 60 : 28 }); if (this.skid) { if (this.squeal < 0.02) { this.skid.stop(0.1); this.skid = undefined } else this.skid.set({ volume: this.squeal * (v.player ? 0.42 : 0.26), pitch: 0.82 + u * 0.32 }) }
  }
  /** Along a wall: a stream of sparks from the side that touches, and the noise of it. */
  private scrape(dt: number) {
    const v = this.v as any, on = v._contact > 0.02 && v.bumped <= 0 && v.vel.length() > 6 ? smooth(6, 22, v.vel.length()) : 0; this.grinding = damp(this.grinding, on, on ? 20 : 9, dt); if (this.grinding > 0.08 && !this.grind && this.v.player) this.grind = this.g.sfx?.('tyres_rough', { at: v, loop: true, volume: 0.01, pitch: 1.9 }); if (this.grind) { if (this.grinding < 0.04) { this.grind.stop(0.1); this.grind = undefined } else this.grind.set({ volume: this.grinding * 0.85, pitch: 1.6 + this.grinding * 0.5 }) }
    if ((this.sparked -= dt) <= 0 && on > 0.05) { this.sparked = 0.05; _a.copy(v.pos).addScaledVector(v.wall, -Math.min(v.half.x, v.half.z)).addScaledVector(v.up, v.half.y * 0.5); this.fx().burst('sparks', _a, { n: 2 + Math.round(on * 3), dir: v.wall, vel: v.vel, size: 0.65 }); if (this.v.player?.local) { this.v.player.camera.shake(0.05 + on * 0.08); this.v.player.input.rumble(0.2 + on * 0.25, 0.07) } }
  }
  /** What only the one who drives it hears and feels: air rushing past, the ground through the wheels, streaks at the edge of the view. */
  private feel(dt: number, u: number, bumpy: number) {
    const v = this.v, g = this.g, p = v.player; if (!p?.local || p.bot || p.camera.target !== v) { this.still(); return } const alone = g.render.rigs.length === 1, fast = smooth(0.55, 1.15, u) * (v.held ? 0 : 1)
    this.windy = damp(this.windy, fast * (v.grounded ? 1 : 1.25) + (v.draft > 0.1 ? 0.35 : 0), 5, dt); if (this.windy > 0.05 && !this.wind) this.wind = g.sfx?.('wind', { loop: true, volume: 0.01 }); this.wind?.set({ volume: this.windy * (alone ? 0.34 : 0.18), pitch: 0.9 + this.windy * 0.75 })
    const on = v.grounded ? bumpy * smooth(0.08, 0.6, u) : 0; this.rough = damp(this.rough, on, 14, dt); if (this.rough > 0.06 && !this.rumble) this.rumble = g.sfx?.('tyres_rough', { loop: true, volume: 0.01 }); this.rumble?.set({ volume: this.rough * (alone ? 0.5 : 0.28), pitch: 0.7 + u * 0.6 })
    if (alone && u > 0.86 && v.grounded && v.boosting <= 0) g.rush?.((0.16 + 0.18 * smooth(0.9, 1.1, u) + v.draft * 0.3) * room(g), 0.12)
    this.shook -= dt; if (this.rough > 0.25 && this.shook <= 0) { this.shook = 0.09; p.camera.shake(0.09 + this.rough * 0.13); p.input.rumble(0.12 + this.rough * 0.25, 0.08) }
  }
  private still() { this.wind?.stop(0.3); this.rumble?.stop(0.2); this.wind = this.rumble = undefined; this.windy = this.rough = 0 }
  stop() { this.still(); this.motor?.stop(0.3); this.motor = undefined; this.started = false; this.skid?.stop(0.1); this.grind?.stop(0.1); this.skid = this.grind = undefined; this.quiet = 5 }
}
export type { Game }
