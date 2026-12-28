// Life on the roads: cars that keep their lanes, give way and queue, and people on the pavements. The sums of all of them are in traffic/flow.ts and folk.ts, the streets in net.ts; this puts them on the
// roads of a scene, lets everything that stands or moves there be seen by them, and shows them.
import type { Game, Plugin } from '../game'
import { check, fail } from '../core/errors'
import { Rng } from '../core/math'
import { shapeOf } from './garage/motor'
import { ALL_MOVES, Crowd, dressFor, FIGURES, type Dress } from './traffic/crowd'
import { coatFor, Fleet, frameOf, KINDS, type Coat, type Shown } from './traffic/fleet'
import { Car, Flow, type Frame } from './traffic/flow'
import { Folk, Person } from './traffic/folk'
import { Net, type Lane, type Street } from './traffic/net'
import { Signs } from './traffic/signs'

export interface TrafficOptions {
  /** Cars on the road at the same time. Default: one for every 34 m of lane, 70 at most. */
  cars?: number
  /** People on the pavements. Default: one for every 14 m, 110 at most. */
  people?: number
  /** Share of the places at the kerb where a car stands, 0 to 1. Default 0.55. */
  parked?: number
  /** Traffic lights where streets cross. Default true. */
  lights?: boolean
  /** Cars keep to the left. Default false. */
  left?: boolean
  /** Metres per second that are allowed. Default 11, which is 40 km/h. */
  speed?: number
  /** Metres of pavement along roads that have none of their own, such as those of g.roads.add(). Default 0: nobody walks there. */
  walk?: number
  /** Same seed, same traffic. Default the scene's seed. */
  seed?: number | string
}
export class Traffic {
  readonly net: Net; readonly flow: Flow; readonly folk: Folk; readonly rng: Rng; private frames: Frame[]; private road: Lane[]
  private fleet?: Fleet; private crowd?: Crowd; private signs?: Signs; private coats = new Map<Car, Coat>(); readonly wears = new Map<Person, Dress>(); private drivers = new Map<Car, Dress>(); private shown = new Map<Car, Shown>(); readonly parked: { coat: Coat; x: number; y: number; z: number; yaw: number }[] = []
  constructor(readonly g: Game, readonly o: TrafficOptions, streets: Street[]) {
    this.rng = new Rng(`${o.seed ?? g.seed}/traffic`); const net = this.net = new Net(streets, o.left ? -1 : 1, { lights: o.lights, limit: o.speed ?? 11 }), { rng } = this; this.flow = new Flow(net, rng); this.folk = new Folk(net, rng); this.frames = KINDS.map((k) => frameOf(g, k)); this.road = net.lanes.filter((l) => !l.turn && l.len > 9)
    const lanes = this.road.reduce((a, l) => a + l.len, 0), ways = net.walks.filter((w) => !w.over), walks = ways.reduce((a, w) => a + w.len, 0), cars = o.cars ?? Math.min(70, Math.round(lanes / 34)), people = o.people ?? Math.min(110, Math.round(walks / 14))
    for (let i = 0, t = 0; i < cars && t < cars * 30; t++) { const k = this.kind(), l = rng.pick(this.road), f = this.frames[k]; if (!Flow.fits(f, l)) continue; const c = new Car(k, f, rng.range(0.86, 1.14)); if (this.flow.put(c, l, rng.range(f.len / 2 + 0.5, l.len - f.len / 2 - 0.5))) { this.coats.set(c, coatFor(KINDS, k, rng)); this.drivers.set(c, dressFor(FIGURES, this.figure(), rng)); i++ } }
    if (ways.length) for (let i = 0; i < people; i++) { const w = rng.pick(ways), p = this.folk.put(new Person(0, rng.range(1.15, 1.65), rng.range(0.7, 1.3)), w, rng.range(0, w.len), rng.chance(0.5) ? 1 : -1); this.wears.set(p, dressFor(FIGURES, this.figure(), rng)) }
    for (const b of net.bays) if (rng.chance(o.parked ?? 0.55)) { const k = this.kind(4); this.parked.push({ coat: coatFor(KINDS, k, rng), x: b.at.x, y: b.at.y, z: b.at.z, yaw: Math.atan2(b.at.dx, b.at.dz) }) }
  }
  private roll(l: { often: number }[], most = Infinity) { let sum = 0; for (const [i, k] of l.entries()) if (i <= most) sum += k.often; let r = this.rng.next() * sum; for (const [i, k] of l.entries()) if (i <= most && (r -= k.often) <= 0) return i; return 0 }
  private kind(most = Infinity) { return this.roll(KINDS, most) }
  private figure() { return this.roll(FIGURES) }
  tick(dt: number) { this.flow.step(dt); this.folk.step(dt, [], () => false); this.flow.news.length = this.folk.news.length = 0 }
  frame(dt: number, k: number) {
    const { g } = this, F = this.fleet ??= new Fleet(g, KINDS), C = this.crowd ??= new Crowd(g, FIGURES, 260); if (!this.signs) { this.signs = new Signs(g, this.net); for (const p of this.parked) F.park(F.add(p.coat), p.x, p.y, p.z, p.yaw) }
    for (const [c, coat] of this.coats) if (!this.shown.has(c)) this.shown.set(c, F.add(coat, c)); for (const [p, d] of this.wears) if (!C.has(p)) C.add(p, d)
    F.frame(dt, k); C.frame(dt, k, F.shown, (o) => o.car && this.drivers.get(o.car), (o) => F.shapeOf(o.coat)); this.signs.frame(this.flow.time)
  }
  dispose() { this.fleet?.dispose(); this.crowd?.dispose(); this.signs?.dispose() }
}
void ALL_MOVES; void shapeOf
const all = new WeakMap<Game, Traffic>()
declare module '../game' {
  interface Game {
    /** Cars and people on all roads of the scene: g.city() has them by itself. */
    traffic(o?: TrafficOptions): Traffic
  }
}
export const trafficPlugin: Plugin = {
  name: 'traffic', order: 6,
  install(g) {
    g.traffic = (o = {}) => { check(o, 'TrafficOptions', 'g.traffic'); if (all.has(g)) fail('g.traffic(): there is traffic already.', 'One scene has one: change what g.city() makes with its options.'); const s = g.roads.streets().map((r): Street => ({ walk: o.walk ?? 0, park: 0, kerb: 0, ...r })), T = new Traffic(g, o, s); all.set(g, T); return T }
  },
  sceneEnd(g) { all.get(g)?.dispose(); all.delete(g) },
  tick(g, dt) { all.get(g)?.tick(dt) },
  frame(g, dt, k) { all.get(g)?.frame(dt, k) },
}
