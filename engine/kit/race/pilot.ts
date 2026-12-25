// A person at the wheel, played by the computer: it presses that person's own buttons, as well or as badly as somebody of that skill does.
// It sees what a computer driver sees, but its hands are late and it slips up like people do: it lifts its foot before bends, runs wide,
// looks away, forgets to drift and holds on to its items. 0.4 is somebody's first evening, 0.75 knows the game, 1 has driven for weeks.
import { check, fail } from '../../core/errors'
import { Vector3 } from 'three'
import { clamp, lerp, Rng, smooth } from '../../core/math'
import type { Player } from '../../input/input'
import type { Vehicle } from '../vehicle'
import { free, press, wayTo } from './craft'
import { Driver, type Scene } from './driver'
import type { Race, Racer } from './race'

export interface PilotOptions {
  /** 0..1: 0.4 is somebody's first evening, 0.75 knows the game, 1 is as good as it gets. Default 0.75. */
  skill?: number
}
/** How a race went for one racer, in numbers. */
export interface RaceReport {
  /** Place now, or in the end, and how many took part. */ place: number; of: number
  /** Seconds at the line, or driven so far. */ time: number; done: boolean
  /** Share of the race with somebody within 30 m: below 0.75 it is lonely. */ near: number
  /** Share of the race in front. */ lead: number
  /** How often the place changed for a second and longer, and how often in the last third. */ swaps: number; late: number
  /** Metres from the first to the last, on average. */ spread: number
  /** Hits taken, boosts of any kind, shortcuts taken, times put back on the road. */ hits: number; boosts: number; cuts: number; rescues: number
}

/** What hands are doing: the stick, and the buttons that are down. */
interface Hands { steer: number; gas: boolean; brake: boolean; drift: boolean; boost: boolean; /** For what has no wheel: where to go, and how hard. */ to: Vector3; go: number }
const HUMAN = { late: 0.02, lag: 0.14, lagPow: 1.2, often: 0.34, oftenPow: 1.5, long: 0.6 }
type Lapse = 'wide' | 'lift' | 'away' | 'brake'
const _way = new Vector3()

export class Pilot {
  readonly driver: Driver; readonly racer?: Racer; readonly skill: number
  /** How it has gone so far. */ report?: RaceReport; /** Its hands are on the wheel. */ on = true
  private rng: Rng; private late: Hands[] = []; private lapse?: Lapse; private left = 0; private by = 0; private use = 0; private drifts = true; private was = false; private start: number
  constructor(readonly v: Vehicle, readonly player: Player, o: PilotOptions = {}, readonly race?: Race) {
    check(o, 'PilotOptions', 'g.race.drive'); const skill = this.skill = o.skill ?? 0.75, T = race?.track ?? v.track; if (!(skill >= 0 && skill <= 1)) fail(`g.race.drive({ skill: ${o.skill} }): skill is out of range.`, 'From 0 to 1: 0.4 is a beginner, 0.75 somebody who knows the game, 1 an expert.')
    if (!T) fail(`${v.label} is on no track, so nobody knows which way to drive.`, 'Make the road first: const track = g.track(), then g.vehicle(…). Everywhere else goTo(place) drives there.')
    this.rng = new Rng(`pilot/${v.g.seed}/${player.index}`); this.racer = race?.of(player); this.driver = new Driver(v, T!, { skill, nerve: 0.4, lane: this.rng.range(-0.5, 0.5) }, `pilot/${v.g.seed}/${player.index}`); this.driver.hands = false
    // The pedal goes down when the countdown shows 1, sooner or later.
    this.start = 0.72 + this.rng.bell() * (1 - skill) * 1.1
  }
  /** One step: looks, decides, and presses what it decided a moment ago. */
  tick(dt: number) {
    const { v, race, racer: me, player, skill, rng } = this, has = this.v.g.inputs.index; if (!this.on) return; if (me?.done || v.player !== player) { this.rest(); return }
    if (race && race.state !== 'run') { player.input.set({ move: [0, 0], hold: race.state === 'count' && -race.time < this.start && has.has('gas') ? ['gas'] : [] }); return }
    const clumsy = 1 - skill, scene: Scene = { vehicles: race?.scene.vehicles ?? v.g.vehicles, hazards: race?.items.hazards ?? [], boxes: race?.items.boxes ?? [], wants: !!me && !me.item && me.roll <= 0 }; this.driver.think(dt, scene); const c = v.controls
    const now: Hands = { steer: c.steer, gas: c.gas > 0.2, brake: c.brake > 0.4, drift: c.drift, boost: c.boost, to: this.driver.aim.clone(), go: c.brake > 0.2 ? -c.brake : c.gas }
    // A drift is begun with a decision: beginners often do not think of it.
    if (now.drift && !this.was) this.drifts = rng.next() < smooth(0.2, 0.85, skill); this.was = now.drift; if (!this.drifts) now.drift = false
    // Lapses: the less skill, the more often and the longer.
    if (this.left > 0) this.left -= dt; else { this.lapse = undefined; if (rng.next() < dt * HUMAN.often * clumsy ** HUMAN.oftenPow) { this.lapse = rng.pick(['wide', 'lift', 'lift', 'away', 'brake'] as const); this.left = rng.range(0.4, 1.1) * (HUMAN.long + clumsy); this.by = rng.range(0.3, 0.8) * (rng.chance(0.5) ? 1 : -1) } }
    // Just before a gate even beginners look where they go.
    if (me?.gate && this.lapse && this.lapse !== 'lift' && me.gate.pos.distanceTo(v.pos) < 6 + v.vel.length() * (1 + skill)) { this.lapse = undefined; this.left = 0 }
    const last = this.late[this.late.length - 1]
    if (this.lapse === 'wide') now.steer = clamp(now.steer * 0.4 + this.by, -1, 1); else if (this.lapse === 'away' && last) Object.assign(now, last); else if (this.lapse === 'lift') now.gas = false; else if (this.lapse === 'brake' && v.speed > v.tune.speed * 0.55) { now.gas = false; now.brake = true }
    // Hands are late.
    this.late.push(now); const wait = Math.round((HUMAN.late + HUMAN.lag * clumsy ** HUMAN.lagPow) / dt); while (this.late.length > wait + 1) this.late.shift(); const h = this.late[0], hold: string[] = []
    for (const [k, on] of [['gas', h.gas], ['brake', h.brake], ['drift', h.drift], ['boost', h.boost]] as const) if (on && has.has(k)) hold.push(k)
    // On foot, in the air and in a craft of the game's own the hands do something else: they go for a place.
    if (free(v)) { if (this.lapse === 'wide') h.to.x += this.by * 8, h.to.z += this.by * 8; if (v.flies && !press(v, h.to, 1)) { const speed = v.vel.length(); wayTo(v, h.to, _way).setLength(h.go > 0.5 ? speed * 1.6 + 20 : speed * 0.8); h.to.copy(v.center).add(_way); /* near a place it would slow down */ v._buttons(h.to, false, skill, dt); return } const i = press(v, h.to, this.lapse === 'lift' ? 0 : h.go); if (i) player.input.set({ ...i, press: this.item(dt) }); return }
    // The game bends the stick a little towards its middle: the hand knows that.
    player.input.set({ move: [Math.sign(h.steer) * Math.abs(h.steer) ** 0.8, has.has('gas') ? 0 : h.brake ? -1 : h.gas ? 1 : 0], hold, press: this.item(dt) })
  }
  /** Good players keep an item for the right moment; beginners try it out some time later, or forget it. */
  private item(dt: number): string[] {
    const { racer: me, race } = this; if (!me?.item || !race || !this.v.g.inputs.index.has('item')) { this.use = 0; return [] }
    this.use += dt; const def = race.items.defs[me.item], wise = this.rng.next() < this.skill * 1.2 - 0.2, ready = this.use > lerp(3.5, 0.4, this.skill); if (!ready) return []
    return (wise && def.when ? def.when(race, me) || this.use > 9 : this.rng.next() < dt * 0.6) ? ['item'] : []
  }
  /** Lets go of the wheel. g.race.drive() takes it again. */
  rest() { this.on = false; this.player.input.free() }
}

/** Counts what happens to one racer from now on. */
export function watch(race: Race, r: Racer): RaceReport {
  const g = race.g, out: RaceReport = { place: r.place, of: race.racers.length, time: 0, done: false, near: 0, lead: 0, swaps: 0, late: 0, spread: 0, hits: 0, boosts: 0, cuts: 0, rescues: 0 }; let n = 0, was = r.place, held = 0, near = 0, lead = 0, spread = 0, cut = false
  g.on('strike', (x: Racer) => { if (x === r) out.hits++ }); g.on('rescue', (x: Racer) => { if (x === r) out.rescues++ }); r.vehicle.on('boost', () => { out.boosts++ })
  g.update(() => {
    if (race.state !== 'run' || out.done) return; n++; if (race.racers.some((x) => x !== r && Math.abs(race.gap(r, x)) < 30)) near++; if (r.place === 1) lead++; spread += race.gap(race.order[race.order.length - 1], race.order[0])
    if (r.place === was) held = 0; else if (++held > 60) { was = r.place; held = 0; out.swaps++; if (r.progress > race.laps * 2 / 3) out.late++ } const on = r.vehicle.near.cut >= 0; if (on && !cut) out.cuts++; cut = on
    Object.assign(out, { place: r.place, time: r.done ? r.time : race.time, done: r.done, near: near / n, lead: lead / n, spread: Math.round(spread / n) })
  }); return out
}
