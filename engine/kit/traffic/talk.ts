// What one hears of the streets, and what people call after whoever nearly ran them over. Only for ears and eyes: nothing here is a rule.
import { clamp, damp } from '../../core/math'
import { say, texts } from '../../ui/lines'
import type { Traffic } from '../traffic'
import type { Fleet, Shown } from './fleet'
import type { Car } from './flow'
import type { Person, Word } from './folk'

const CALLS = texts({ /* what people in the street call after a reckless driver, short and funny, max 26 */ hey: 'Hey! Watch it!', mad: 'Are you out of your mind?', walk: 'People walk here!', brake: 'It has brakes, you know!', licence: 'Who gave you a licence?', coffee: 'My coffee!', shoes: 'New shoes!', police: "I'm calling the police!", lane: 'That is a pavement!', grandma: 'My gran drives better!' })
const HURT = texts({ /* what somebody says who was pulled out of his car or knocked over, max 26 */ car: 'My car!', stop: 'Stop! Thief!', back: 'My back …', why: 'What was that for?', plate: 'I have your number!' })
const HER = /_f/, MOTOR: Record<string, string> = { bus: 'truck', police: 'sport' }
interface Loop { set(rpm: number, load?: number): void; stop(fade?: number): void; volume: number }
export class Talk {
  private last = -9; private motors = new Map<Shown, { run: Loop; rpm: number }>(); private steps = new Map<Person, number>(); private bad = 0; /** The cars one hears, chosen anew a few times a second. */ private close: Shown[] = []; private heard = 0
  constructor(readonly T: Traffic) {}
  private get g() { return this.T.g as any }
  /** Metres to the nearest ear. */
  private away(x: number, z: number) { let d = Infinity; for (const r of this.g.render.rigs) d = Math.min(d, Math.hypot(r.three.position.x - x, r.three.position.z - z)); return d }
  horn({ what, car }: { what: 'honk' | 'brakes'; car: Car }) {
    if (this.away(car.x, car.z) > 60) return; const at = { x: car.x, y: car.y + 1, z: car.z }, big = car.frame.len > 6; if (what === 'honk') this.g.sfx?.(big ? 'car_horn_4' : `car_horn_${1 + car.id % 3}`, { at, volume: 0.55, pitch: big ? 0.8 : 0.94 + (car.id % 7) * 0.02, range: 60 }); else this.g.sfx?.('tyre_skid_2', { at, volume: 0.35, range: 45 })
  }
  word({ what, who, speed = 0 }: Word) {
    const d = this.away(who.x, who.z); if (d > 40) return; const at = { x: who.x, y: who.y + 1.6, z: who.z }, her = HER.test(this.T.look(who) ?? ''), now = this.g.time, high = 0.92 + (who.id % 9) * 0.03
    if (what === 'scream') { if (now - this.bad > 0.35) { this.bad = now; this.g.sfx?.(her ? `female_scream_${1 + who.id % 3}` : `male_scream_${1 + who.id % 6}`, { at, volume: 0.5, pitch: high }) } }
    else if (what === 'struck') { this.g.sfx?.('hit_blunt', { at, volume: clamp(speed / 12, 0.3, 1) }); this.g.sfx?.(her ? 'female_scream_2' : `male_scream_${1 + who.id % 6}`, { at, volume: 0.4, pitch: high, delay: 0.08 }) }
    else if (what === 'leap' || what === 'gasp') { if (now - this.last > 0.4) this.g.sfx?.('gasp', { at, volume: 0.6, pitch: her ? 1.15 : 0.9 }) }
    if (what !== 'call' || d > 24 || now - this.last < 1.6 || this.T.o.calls === false) return; this.last = now; const own = this.T.o.calls, l = Object.values(who.data.robbed ? HURT : CALLS), text = own?.length ? own[who.id % own.length] : say(l[(who.id * 7 + Math.floor(now)) % l.length]); this.g.hud?.popup?.([who.x, who.y + 2.05, who.z], text, { size: 0.85 }); this.g.sfx?.(her ? 'female_yell' : 'male_yeah', { at, volume: 0.35, pitch: her ? high : 0.8 * high })
  }
  end() { for (const m of this.motors.values()) m.run.stop(0.1); this.motors.clear() }
  /** Motors of the few cars that are close, and steps of those who pass. */
  frame(dt: number, F: Fleet) {
    const { g } = this, a = g.audio; if (typeof a?.engine === 'function') {
      if (this.heard++ % 12 === 0) this.close = [...F.shown].filter((o) => o.car && o.far < 38).sort((p, q) => p.far - q.far).slice(0, 5); const { close } = this, there = (o: Shown) => close.includes(o) && F.shown.has(o) && this.T.near.autos.has(o.car!); for (const [o, m] of this.motors) if (!there(o)) { m.run.stop(0.4); this.motors.delete(o) }
      for (const o of close) { if (!there(o)) continue; const c = o.car!; let m = this.motors.get(o); if (!m) this.motors.set(o, m = { run: a.engine(MOTOR[this.T.kinds[o.coat.kind].role ?? ''] ?? (c.frame.len > 6 ? 'truck' : 'car'), { at: this.T.near.autos.get(c), volume: 0.2, pitch: 0.9 + (c.id % 11) * 0.02 }), rpm: 0.1 }); const gear = (c.v % 4.5) / 4.5; m.rpm = damp(m.rpm, c.v < 0.3 ? 0.06 : 0.16 + gear * 0.22 + c.v * 0.012, 6, dt); m.run.set(m.rpm, clamp(c.a / 2)) }
    }
    for (const w of this.T.folk.people) { if (w.mood !== 'walk' || w.v < 0.4 || this.away(w.x, w.z) > 7) { this.steps.delete(w); continue } const n = Math.floor(w.gone / 0.74), was = this.steps.get(w); if (n !== was) { this.steps.set(w, n); if (was !== undefined) g.sfx?.('footstep_stone', { at: { x: w.x, y: w.y, z: w.z }, volume: 0.16, range: 12 }) } }
  }
}
