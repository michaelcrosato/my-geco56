// Life on the roads of a scene: cars that keep their lanes, give way and queue, people on the pavements who wait, look, dive aside and run. How they behave are sums (traffic/flow.ts, folk.ts) on the streets
// as net.ts knows them; near.ts gives bodies to what is near a player, fleet.ts, crowd.ts and signs.ts show it, talk.ts lets it be heard. This puts them on the roads and keeps as many there as are wanted.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check, fail, warn } from '../core/errors'
import { Rng, toVec, type Place } from '../core/math'
import { Crowd, dressFor, figuresOf, type Dress, type Figure, type Seat } from './traffic/crowd'
import { coatFor, Fleet, frameOf, KINDS, type Coat, type Kind, type Shown } from './traffic/fleet'
import { Car, Flow, type Frame } from './traffic/flow'
import { Folk, Passer, type Word } from './traffic/folk'
import { Auto, Near, type Loose, type Parked } from './traffic/near'
import { Net, type Arm, type Lane, type Street, type Walk } from './traffic/net'
import { Signs } from './traffic/signs'
import { Talk } from './traffic/talk'
import type { Player } from '../input/input'
import { t } from '../ui/lines'
import { teach } from '../ai/bots'
import { Chauffeur } from './traffic/chauffeur'
import { Vehicle } from './vehicle'

export interface TrafficOptions {
  /** Cars on the road at the same time. Default: one for every 24 m of lane, 90 at most. */
  cars?: number
  /** People on the pavements. Default: one for every 7 m, 220 at most. */
  people?: number
  /** Who walks the streets and sits in the cars: names of painted people, or of bodies of your own: ['baker', 'granny']. Default: people of the library in many colours. */
  folk?: string[]
  /** Share of the places at the kerb where a car stands, 0 to 1. Default 0.5. */
  parked?: number
  /** Whoever is on foot may take any car by its door, and pull out whoever sits there. Tells 'theft'. Default false. */
  take?: boolean
  /** People can die: shots and hard blows kill them. Default false: they fall, get up and complain. */
  mortal?: boolean
  /** Traffic lights where four streets meet. Default true. */
  lights?: boolean
  /** Cars keep to the left. Default false. */
  left?: boolean
  /** Metres per second that are allowed. Default 11, which is 40 km/h. */
  speed?: number
  /** Metres of pavement along roads that have none of their own, such as those of g.roads.add(). Default 0: nobody walks there. */
  walk?: number
  /** What they call after whoever nearly ran them over. Default: a few words of the engine. false: nothing. */
  calls?: string[] | false
  /** Same seed, same traffic. Default the scene's seed. */
  seed?: number | string
}
/** Where streets meet. */
export interface Crossing {
  /** Its middle, on the road. */ readonly at: Vector3; /** Metres from there to the line where cars stop. */ readonly r: number
  /** What whoever comes from this place sees there: 'green', 'yellow' or 'red'; 'none' where no lights stand. crossing.light(car) */ light(from: Place): 'green' | 'yellow' | 'red' | 'none'
}
/** So far from every player cars and people are forgotten, and nearer than that new ones come only where a house hides them; from FAIR on nobody can tell. */
const GONE = { cars: 190, people: 125 }, FAIR = { cars: 140, people: 85 }, SOON = { cars: 55, people: 32 }, /** As far as this from a player the streets are busy. */ BUSY = 48
const _v = new Vector3(), _w = new Vector3(), at0 = { x: 0, y: 0, z: 0, dx: 0, dz: 1 }, SEAT: [number, number, number] = [0.37, 0.5, 0]

export class Traffic {
  /** @internal */ readonly net: Net; /** @internal */ readonly flow: Flow; /** @internal */ readonly folk: Folk; /** @internal */ readonly rng: Rng; /** @internal */ readonly kinds: Kind[] = KINDS; private frames: Frame[]; private road: Lane[]; private ways: Walk[]; /** @internal */ readonly near: Near; /** Cars at the kerb. */ readonly parked: Parked[] = []
  private coats = new Map<Car, Coat>(); /** @internal */ readonly wears = new Map<Passer, Dress>(); private drivers = new Map<Car, Dress>(); /** @internal Who sits in cars that have left their lane. */ readonly wheel = new Map<Vehicle, Dress>()
  /** What has happened since the last picture: for ears and eyes. */ private words: Word[] = []; private horns: Flow['news'] = []
  /** It has been seen once: from now on whoever comes fades in. */ private begun = false; /** It knows where the players are. */ private met = false
  private fleet?: Fleet; private crowd?: Crowd; private readonly figures: Figure[]; /** Their masts are in the way of whoever drives: there from the first step on. */ private signs: Signs; private talk = new Talk(this); private shown = new Map<Car | Parked, Shown>(); private want: { cars: number; people: number }
  /** @internal A game has asked for it, not only a city. */ asked = false
  constructor(readonly g: Game, readonly o: TrafficOptions, streets: Street[]) {
    this.figures = figuresOf(g, o.folk); this.rng = new Rng(`${o.seed ?? g.seed}/traffic`); const net = this.net = new Net(streets, o.left ? -1 : 1, { lights: o.lights, limit: o.speed ?? 11 }), { rng } = this; this.flow = new Flow(net, rng); this.folk = new Folk(net, rng); this.near = new Near(this); this.frames = KINDS.map((k) => frameOf(g, k))
    this.road = net.lanes.filter((l) => !l.turn && l.len > 9); this.ways = net.walks.filter((w) => !w.over && w.len > 1); this.want = { cars: o.cars ?? 90, people: o.people ?? 220 }; this.fill(true)
    for (const b of net.bays) if (rng.chance(o.parked ?? 0.5) && this.free(b.at.x, b.at.z, 3.4)) { const k = this.roll(KINDS, 4), p: Parked = { coat: coatFor(KINDS, k, rng), x: b.at.x, y: b.at.y, z: b.at.z, yaw: Math.atan2(b.at.dx, b.at.dz), frame: this.frames[k], lane: b.lane }, on = b.lane.path.near(p.x, p.z); this.parked.push(p); b.lane.kerb.push({ s: on.s, side: on.side, half: p.frame.len / 2, wide: p.frame.wide / 2, v: 0, who: p }) }
    this.signs = new Signs(g, net); if (o.take && !g.inputs.index.has('interact')) warn('take: true lets nobody take a car, for there is no button for it.', 'Add interact to the controls, or take them all from one place: game({ controls: cityControls() }).')
  }
  /** All cars that drive just now. */ get cars(): readonly Car[] { return this.flow.cars }
  /** Everybody on the pavements. */ get people(): readonly Passer[] { return this.folk.people }
  /** Is it dark enough for lamps? */ get dark() { const h = this.g.sky?.now?.hour ?? 12; return h < 6.5 || h > 18.8 }

  // ---- what others of the traffic ask ----
  /** @internal */ has(c: Car) { return this.coats.has(c) }
  /** @internal */ coat(c: Car) { return this.coats.get(c) }
  /** @internal */ driver(c: Car) { return this.drivers.get(c) }
  /** @internal It is no part of the sums any more. */ forget(c: Car | Parked) { if (c instanceof Car) { this.flow.drop(c); this.coats.delete(c); this.drivers.delete(c) } else { const i = this.parked.indexOf(c); if (i >= 0) this.parked.splice(i, 1); const l = c.lane.kerb, k = l.findIndex((s) => s.who === c); if (k >= 0) l.splice(k, 1) } const s = this.shown.get(c); if (s) { this.fleet!.remove(s); this.shown.delete(c) } }
  /** @internal Somebody is not on the pavement any more. */ lose(p: Passer) { this.folk.drop(p); this.wears.delete(p) }
  /** @internal Which figure somebody is. */ look(p: Passer) { const d = this.wears.get(p); return d && this.figures[d.kind].model }
  /** @internal A vehicle is one of the many again: it stays where it was drawn, and glides into its lane. */ take(c: Car, coat: Coat, dress: Dress) { this.coats.set(c, coat); this.drivers.set(c, dress) }
  /** @internal One more car of a kind, with somebody at the wheel. */ make(kind: number) { const { rng } = this; return { car: new Car(kind, this.frames[kind], rng.range(0.86, 1.14)), coat: coatFor(KINDS, kind, rng), dress: this.dress(KINDS[kind].role) } }
  /** @internal A place on a road that no player sees, so far from a place. */ spot(at: Vector3, from: number, to: number) { for (let i = 0; i < 24; i++) { const lane = this.rng.pick(this.road), s = this.rng.range(5, Math.max(5, lane.len - 6)), q = lane.path.at(s, at0), d = Math.hypot(q.x - at.x, q.z - at.z); if (d > from && d < to && this.fresh(q.x, q.y, q.z, 'cars')) return { lane, s } } }
  /** @internal Somebody gets out onto the road. */ enter(d: Dress, x: number, y: number, z: number, yaw: number) { const w = new Passer(0, 1.4, this.rng.range(0.7, 1.3)); if (this.folk.land(w, x, y, z, yaw)) this.wears.set(w, d); else w.out = true; return w }
  /** @internal The same dirt in the same places as when it was one of many. */ dressUp(v: Vehicle, coat: Coat) { const u = v.rig.motor?.skin.u; if (!u) return; const p = u.uPaint.value, f = (x: number) => (x - Math.floor(x)) * 5; u.uSeed.value.set(f(p.r * 37.3 + p.b * 11.9), f(p.g * 37.3 + coat.wear * 11.9)) }
  /** @internal */ offers(e: Auto | Vehicle) { if (!this.o.take || !this.g.inputs.index.has('interact')) return; this.g.use(e, { label: t`Take the car`, r: 2.4, how: false, when: (who: Entity) => !who.parent && !(who instanceof Vehicle) && !(e as Vehicle).rider && !(e as Vehicle)._boards && Math.abs(e.speed) < 3, run: (who: Entity) => { void this.near.take(e, who) } }) }
  /** @internal */ alarm(v: Vehicle) { v.data.$alarm = this.g.time + 9; v.lights({ hazard: true }) }
  /** @internal It has run into something, or something into it: a crash is told once, however long they grind along each other. */ crashed(l: Loose, speed: number) { const { time } = this.g; if (time - l.told < 1 && speed < l.worst * 1.4) return; l.told = time; l.worst = speed; const by = l.state === 'ours' ? undefined : l.by; this.scare(l.v.pos, Math.min(9, 2 + speed * 0.6), by); this.g.emit('crashed', { car: l.v, by, speed }) }

  // ---- what a game asks ----
  /** Frightens people within r metres of a place: they run, and whoever is a little farther away looks. Shots and explosions do it by themselves. */
  scare(place: Place, r = 14, by?: Entity) { const p = toVec(place, _w); this.folk.scare(p.x, p.z, r, by); for (const c of this.flow.cars) if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 < r * r * 0.6) c.fear = 4; return this }
  /** The nearest car, rather one at the kerb than one that drives away: any, or one of a kind: 'taxi', 'bus', 'police', 'real_pickup', 'real_van'. For a goal, g.guide(() => city.traffic.nearest(hero, 'real_van')) and t.use(…) in tests. */
  nearest(place: Place, what?: string): Car | Parked | undefined { const p = toVec(place, _w); let best: Car | Parked | undefined, d = Infinity; for (const l of [this.flow.cars, this.parked]) for (const c of l) { const coat = c instanceof Car ? this.coats.get(c) : c.coat; if (!coat || what && KINDS[coat.kind].role !== what && KINDS[coat.kind].model !== what) continue; const x = Math.hypot(c.x - p.x, c.z - p.z) + (c instanceof Car ? 60 : 0); if (x < d) { d = x; best = c } } return best }

  private meets?: Crossing[]
  /** Where streets meet, with their lights. */
  get crossings(): readonly Crossing[] {
    return this.meets ??= this.net.nodes.filter((n) => n.arms.length > 2).map((n): Crossing => ({ at: new Vector3(n.x, n.y, n.z), r: Math.max(...n.arms.map((a) => a.stop)), light: (from) => { if (!n.lights) return 'none'; const q = toVec(from, _w), x = q.x - n.x, z = q.z - n.z, to = (a: Arm) => x * Math.sin(a.a) + z * Math.cos(a.a); return Net.sign(n.arms.reduce((a, b) => to(b) > to(a) ? b : a), this.flow.time).is } }))
  }
  /** Before which line the nose of a player's car is, to know when it drives over it. */ private lines = new Map<Vehicle, Arm>()
  /** Tells who drives over the line while the light is red. */
  private reds() {
    const { g, net, flow } = this; for (const v of g.vehicles) {
      if (!v.player || !v.alive || v.flies) continue; const s = Math.sin(v.yaw), k = Math.cos(v.yaw), x = v.pos.x + s * v.half.z, z = v.pos.z + k * v.half.z; let on: Arm | undefined
      const over = (a: Arm) => (x - a.node.x) * Math.sin(a.a) + (z - a.node.z) * Math.cos(a.a) - a.stop + 1, beside = (a: Arm) => Math.abs((x - a.node.x) * Math.cos(a.a) - (z - a.node.z) * Math.sin(a.a)) - a.half
      for (const n of net.nodes) if (n.lights && (n.x - x) ** 2 + (n.z - z) ** 2 < (n.r + 20) ** 2) for (const a of n.arms) { const u = over(a); if (u > 0 && u < 12 && beside(a) < 0 && s * Math.sin(a.a) + k * Math.cos(a.a) < -0.3) on = a }
      const was = this.lines.get(v); if (was && was !== on && over(was) <= 0 && over(was) > -5 && beside(was) < 2 && v.speed > 2 && Net.sign(was, flow.time).is === 'red') g.emit('redlight', { who: v.rider, car: v, crossing: this.crossings.find((c) => c.at.x === was.node.x && c.at.z === was.node.z) }); if (on) this.lines.set(v, on); else this.lines.delete(v)
    }
  }

  // ---- how many there are ----
  private roll(l: { often: number }[], most = Infinity) { let sum = 0; for (const [i, k] of l.entries()) if (i <= most) sum += k.often; let r = this.rng.next() * sum; for (const [i, k] of l.entries()) if (i <= most && (r -= k.often) <= 0) return i; return 0 }
  private dress(role?: Kind['role']) { return dressFor(this.figures, role === 'police' ? this.figures.length - 1 : this.roll(this.figures), this.rng) }
  /** Clothes for somebody in the street: nobody near wears the same. */
  private clothe(p: Passer) { const by = this.folk.people.filter((o) => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < 25), like = (d: Dress) => by.some((o) => { const w = this.wears.get(o); return w && w.top === d.top && (w.kind === d.kind || Math.hypot(o.x - p.x, o.z - p.z) < 9) }); let d = this.dress(); for (let i = 0; i < 6 && like(d); i++) d = this.dress(); this.wears.set(p, d) }
  // Can a player see this place? As far as houses are in the way; the same for everybody.
  /** @internal */ hidden(x: number, y: number, z: number) { const { physics } = this.g; return this.near.eyes.every((e) => !physics.clear(_v.set(e.x, e.y + 1.7, e.z), _w.set(x, y + 1.2, z))) }
  /** Is nothing there that a game has put there: a car, somebody? */
  private free(x: number, z: number, r = 5.5) { const { g } = this; return !g.vehicles.some((v) => (v.pos.x - x) ** 2 + (v.pos.z - z) ** 2 < (r + v.half.z) ** 2) && !g.players.some((p) => p.entity && !p.entity.parent && (p.entity.pos.x - x) ** 2 + (p.entity.pos.z - z) ** 2 < r * r) }
  /** May something new appear there? */
  private fresh(x: number, y: number, z: number, k: 'cars' | 'people') { const d = this.near.dist(x, z); return d === Infinity || d > FAIR[k] && d < GONE[k] || d > SOON[k] && d < GONE[k] && this.hidden(x, y, z) }
  /** Brings in who is missing, and forgets who is far away. */
  private fill(all = !this.met && this.near.eyes.length > 0) {
    const { rng, flow, folk, near } = this, reach = <T extends { path: Lane['path']; len: number }>(l: T[], r: number) => near.eyes.length ? l.filter((x) => { const a = x.path.at(x.len / 2, at0); return near.dist(a.x, a.z) < r + x.len / 2 }) : l
    if (all) for (const p of [...folk.people]) this.lose(p); if (near.eyes.length) {
      this.met = true; for (let i = flow.cars.length - 1; i >= 0; i--) { const c = flow.cars[i]; if (!c.led && (near.dist(c.x, c.z) > GONE.cars || c.wait > 40 && near.dist(c.x, c.z) > SOON.cars && this.hidden(c.x, c.y, c.z)) /* whoever is stuck comes again elsewhere */) this.forget(c) }
      for (let i = folk.people.length - 1; i >= 0; i--) { const p = folk.people[i]; if (near.dist(p.x, p.z) > GONE.people || p.mood === 'dead' && p.t > 14 && near.dist(p.x, p.z) > 24 && this.hidden(p.x, p.y, p.z)) this.lose(p) }
    }
    const road = reach(this.road, GONE.cars), ways = reach(this.ways, GONE.people), sum = (l: { len: number }[]) => l.reduce((a, x) => a + x.len, 0), cars = road.length ? this.o.cars ?? Math.min(this.want.cars, Math.round(sum(road) / 24)) : 0, people = ways.length ? this.o.people ?? Math.min(this.want.people, Math.round(sum(ways) / 7)) : 0
    for (let i = 0, n = all ? cars * 30 : 6; i < n && flow.cars.length < cars; i++) { const k = this.roll(KINDS), l = rng.pick(road), f = this.frames[k], s = rng.range(f.len / 2 + 0.5, l.len - f.len / 2 - 0.5), q = l.path.at(s, at0); if (!Flow.fits(f, l) || !all && !this.fresh(q.x, q.y, q.z, 'cars') || !this.free(q.x, q.z)) continue; const c = this.make(k); if (flow.put(c.car, l, s)) this.take(c.car, c.coat, c.dress) }
    // Most of them are where somebody sees them: in the streets round a player they walk closer together than three streets away. Whoever is missing there comes from far away.
    const far = (w: Walk) => { const a = w.path.at(w.len / 2, at0); return near.dist(a.x, a.z) }, close = near.eyes.length ? ways.filter((w) => far(w) < BUSY) : [], full = Math.min(people * 0.5, sum(close) / 5), few = () => { let n = 0; for (const p of folk.people) if (near.dist(p.x, p.z) < BUSY) n++; return n < full }
    if (!all && folk.people.length >= people && close.length && few()) { let last: Passer | undefined, most = SOON.people + BUSY; for (const p of folk.people) { const d = near.dist(p.x, p.z); if (d > most && !p.lead && p.calm && (d > FAIR.people || this.hidden(p.x, p.y, p.z))) { most = d; last = p } } if (last) this.lose(last) }
    for (let i = 0, n = all ? people * 2 : 6; i < n && folk.people.length < people; i++) {
      const w = rng.pick(close.length && few() ? close : ways), s = rng.range(0, w.len), q = w.path.at(s, at0); if (!all && !this.fresh(q.x, q.y, q.z, 'people')) continue; const pace = rng.range(1.15, 1.65), p = folk.put(new Passer(0, pace, rng.range(0.7, 1.3)), w, s, rng.chance(0.5) ? 1 : -1); this.clothe(p)
      if (rng.chance(0.24) && folk.people.length < people) { const o = new Passer(0, pace, p.nerve); folk.put(o, w, s, p.dir); folk.pair(o, p, 0.68); this.clothe(o) }
    }
  }

  /** @internal */
  tick(dt: number) {
    const { near, flow, folk, g } = this; near.before(); if (g.clock.tick % 12 === 0) this.fill(); for (const v of g.vehicles) if (v.data.$siren) flow.siren(v.pos.x + v.vel.x * 1.2, v.pos.z + v.vel.z * 1.2, 34)
    flow.step(dt); folk.step(dt, near.threats, (w) => near.dist(w.x, w.z) < 60); near.after(dt); this.reds()
    for (const n of folk.news) { if (n.what === 'struck') g.emit('struck', { who: near.walkers.get(n.who), person: n.who, by: n.by, speed: n.speed }); if (this.words.length < 40) this.words.push(n) } for (const n of flow.news) if (this.horns.length < 40) this.horns.push(n); flow.news.length = folk.news.length = 0
  }
  /** @internal */
  frame(dt: number, k: number) {
    const { F, C } = this.looks()
    for (const [c, coat] of this.coats) if (!this.shown.has(c)) this.shown.set(c, F.add(coat, c, this.begun && !c.data.here)); this.begun = true; for (const p of this.parked) if (!this.shown.has(p)) { const s = F.add(p.coat); this.shown.set(p, s); F.park(s, p.x, p.y, p.z, p.yaw) } C.keep(this.wears)
    F.frame(dt, k); C.frame(dt, k, this.seats(F)); this.signs.frame(this.flow.time); for (const n of this.words) this.talk.word(n); for (const n of this.horns) this.talk.horn(n); this.words.length = this.horns.length = 0; this.talk.frame(dt, F)
  }
  /** @internal All of it stands before the first picture, so that nobody waits for a shader later: every kind of car, whoever sits there, umbrellas, a car that wakes with its dents and its parts. */
  ready() {
    const { g } = this, { F, C } = this.looks(); F.ready(); C.ready(); if (this.net.lanes.length) void g.prepare(() => { const v = g.vehicle('car', { body: KINDS[0].model, breaks: true, lights: true, auto: false }); for (let i = 0; i < 2; i++) v._damage!.blow(v.forward, 40) /* its bonnet comes off */ })
  }
  private looks() { const { g } = this; return { F: this.fleet ??= new Fleet(g, KINDS), C: this.crowd ??= new Crowd(g, this.figures, Math.min(900, this.want.people + 70)) } }
  /** Two of five drivers have somebody beside them: always the same one. */
  private beside(d: Dress) { let w = this.pals.get(d); if (!w) { const k = (n: number) => (d.style * n) % 1, kind = Math.floor(k(37) * (this.figures.length - 1) /* all but the police */); this.pals.set(d, w = { ...d, kind, style: k(71), skin: d.skin, hair: undefined, top: this.figures[kind].own ? undefined : k(13) > 0.5 ? '#6b4a6e' : '#4d7a86', scale: 0.95 + k(29) * 0.1 }) } return w }
  private pals = new Map<Dress, Dress>()
  /** Who sits at which wheel. It is the same object every time: whoever asks reads it at once. */
  private *seats(F: Fleet): Generator<Seat> {
    const s = this.seat, put = (key: object, dress: Dress, o: { x: number; y: number; z: number }, yaw: number, pitch: number, steer: number, at: [number, number, number], rides = false) => { s.key = key; s.dress = dress; s.x = o.x; s.y = o.y; s.z = o.z; s.yaw = yaw; s.pitch = pitch; s.steer = steer; s.at = at; s.rides = rides; return s }
    for (const o of F.shown) { const d = o.car && o.far < 55 && this.drivers.get(o.car); if (d) { const at = F.shapeOf(o.coat).meta.seat ?? SEAT; yield put(o, d, o, o.yaw, o.pitch, o.steer, at); const w = o.far < 34 && d.style > 0.6 && at[0] < 0.6 && this.beside(d); if (w) yield put(w, w, o, o.yaw, o.pitch, 0, at, true) } }
    for (const [v, d] of this.wheel) { _v.set(0, 0, 1).applyQuaternion(v._ob.quaternion); yield put(v, d, v._ob.position, v.yaw, -Math.asin(Math.max(-1, Math.min(1, _v.y))), v.steer, v.rig.motor?.meta.seat ?? SEAT) }
  }
  private seat = {} as Seat
  /** @internal */ dispose() { this.fleet?.dispose(); this.crowd?.dispose(); this.signs.dispose(); this.talk.end(); this.near.end() }
}

const all = new WeakMap<Game, Traffic>(), /** What the cities of a scene have asked for: it is made when all of them stand. */ asked = new WeakMap<Game, TrafficOptions>(), /** Those cities. */ homes = new WeakMap<Game, { gone?: boolean }[]>()
function make(g: Game, o: TrafficOptions) { asked.delete(g); all.get(g)?.dispose(); const T = new Traffic(g, o, g.roads.streets().map((r): Street => ({ walk: o.walk ?? 0, park: 0, kerb: 0, ...r }))); all.set(g, T); return T }
/** The traffic of a scene, if it has any. */
export const trafficOf = (g: Game) => { const o = asked.get(g); return o ? make(g, o) : all.get(g) }
declare module '../game' {
  interface Game {
    /** Cars and people on all roads of the scene. g.city() has them by itself; a world with roads, a track and roads of your own (g.roads.add) get them by this. */
    traffic(o?: TrafficOptions): Traffic
    /** @internal a city that wants to be alive says so */ _lives(o: TrafficOptions, of: { gone?: boolean }): void
    /** @internal the body of a car in the streets, as long as somebody is near it: from afar such a car is only a place */ _stands?(x: unknown): Entity | undefined
  }
}
export const trafficPlugin: Plugin = {
  name: 'traffic', order: 6,
  install(g) {
    g.traffic = (o = {}) => {
      check(o, 'TrafficOptions', 'g.traffic'); if (all.has(g)) fail('g.traffic(): this scene has traffic already.', 'A city brings its own. Tell it what you want: g.city({ cars: 40, people: 60, take: true }), or call g.traffic({ … }) once, right after building all roads.'); const T = make(g, { ...asked.get(g), ...o }); T.asked = true; if (!T.net.lanes.length && o.cars !== 0) warn('g.traffic(): no road here is wide enough for cars.', 'Eight metres carry two lanes: g.roads.add(points, 8), or g.world({ paths: […], width: 8 }). For people alone say { cars: 0, walk: 2 }.'); return T
    }
    g._lives = (o, of) => { asked.set(g, { ...asked.get(g), ...o }); (homes.get(g) ?? homes.set(g, []).get(g)!).push(of) }
    g._stands = (x) => all.get(g)?.near.autos.get(x as Car)
    // At the wheel through the streets, as a person would: one car more, with an eye on the others. Where it is led it stops.
    const hands = new WeakMap<Player, { v: Vehicle; pilot: Chauffeur }>(); g._drives = (a, e, to) => {
      if (!(e instanceof Vehicle) || e.flies || e.kind === 'boat' || !trafficOf(g)) return false; const p = a.player; let h = hands.get(p); if (h?.v !== e) { h?.pilot.leave(); hands.set(p, h = { v: e, pilot: new Chauffeur(g, e, (c) => { const has = (x: string) => g.inputs.index.has(x), hold = [c.gas > 0.1 && has('gas') ? 'gas' : '', c.brake > 0.1 && has('brake') ? 'brake' : ''].filter(Boolean); p.input.set({ move: [Math.sign(c.steer) * Math.abs(c.steer) ** 0.8, has('gas') ? 0 : c.gas - c.brake], hold }) }) }) }
      h.pilot.step(1 / 60, to, { flees: !!p.data.$stars }); return h.pilot.there ? 'there' : true
    }
    teach('driver', (a, o) => {
      const e = a.e, to = typeof o.to === 'function' ? o.to() : o.to ?? g.guide.of(a.player)?.at(a.player), at = to && toVec(to, new Vector3()); if (!(e instanceof Vehicle)) { if (at) a.legs.goTo(at, { near: 1 }); else a.legs.wander(20); return }
      if (at && e.dist(at) < 6) { a.player.input.set({ move: [0, 0], hold: e.speed > 0.4 && g.inputs.index.has('brake') ? ['brake'] : [] }); return } g._drives!(a, e, at)
    })
    g.on('noise', (at: Place, loud: number, by?: Entity) => { if (loud >= 20) all.get(g)?.scare(at, Math.min(34, loud * 0.55), by) })
  },
  sceneReady(g) { trafficOf(g)?.ready() },
  sceneEnd(g) { all.get(g)?.dispose(); all.delete(g); asked.delete(g); homes.delete(g) },
  tick(g, dt) {
    // A city that is taken away takes its cars along; another one that still stands keeps its own.
    const H = homes.get(g), T = trafficOf(g); if (T && H?.some((l) => l.gone)) { homes.set(g, H.filter((l) => !l.gone)); T.dispose(); all.delete(g); if (homes.get(g)!.length || g.roads.streets().length && T.asked) make(g, T.o) } trafficOf(g)?.tick(dt)
  },
  frame(g, dt, k) { all.get(g)?.frame(dt, k) },
}
