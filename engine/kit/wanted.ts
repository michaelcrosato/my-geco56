// The police of a city. What players do is seen by them, or told by people who saw it. They come to the place where they knew somebody last, chase whom they see, get out and seize whoever lets them come near,
// search when they have lost him, and give up in the end. All of it in steps, the same for everybody; stars and sirens only show it.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Character } from '../char/character'
import type { Entity } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import { toVec, type Place } from '../core/math'
import type { Player } from '../input/input'
import { signed, t } from '../ui/lines'
import { styles } from '../ui/mirror'
import { trafficOf, type Traffic } from './traffic'
import type { Passer } from './traffic/folk'
import type { Loose } from './traffic/near'
import { Chauffeur } from './traffic/chauffeur'
import { doorOf } from './garage/board'
import { purse } from './mission'
import { restore } from './point'
import { seatOf, selfOf } from './person'
import { Vehicle } from './vehicle'

/** What the police mind: a car taken, somebody run over, another car rammed, one of theirs rammed, a shot, somebody killed, a red light, driving much too fast. */
export type Crime = 'theft' | 'struck' | 'crash' | 'police' | 'shot' | 'death' | 'red' | 'speed'
const WORTH: Record<Crime, number> = { theft: 1, struck: 0.5, crash: 0.5, police: 0.8, shot: 0.6, death: 1.5, red: 0, speed: 0 }, /** Nobody telephones because of these. */ PETTY = new Set<Crime | number>(['crash', 'red', 'speed'])
export interface WantedOptions {
  /** Most stars there are, 1 to 5. Default 5. */
  most?: number
  /** Seconds they search at one star, from when one of them has come to where he was seen last; every further star adds half as many. While none has got there the clock runs at half speed. Default 14. */
  patience?: number
  /** Police cars after somebody at the same time, at most. One star brings two, every further star one more. Default 5. */
  cars?: number
  /** From so many stars on the officers who get out shoot, and seize nobody. Default never. */
  shoots?: number
  /** What each deed counts in stars: { theft: 1, struck: 0.5, crash: 0.5, police: 0.8, shot: 0.6, death: 1.5, red: 0, speed: 0 }. Whatever counts half or more brings the first star at once, after that they add up. 0: they do not mind; so red lights and speeding are free until you say { red: 0.5, speed: 0.5 }. */
  crimes?: Partial<Record<Crime, number>>
  /** Stars at the top of the screen, for each player at it. Default true. */
  stars?: boolean
  /** What it costs to be seized: taken from g.save.money or g.state.money, wherever there is one, as far as it goes. Default nothing. */
  fine?: number
  /** Where whoever was seized is let go again: a place before your police station, say. Default: the pavement where his round began. */
  station?: Place
  /** What happens to whoever is seized, in place of all that: nobody moves him, takes his money or his car. */
  busted?: (who: Player) => void
}
/** Somebody they are after. */
export interface Suspect {
  readonly player: Player; /** Stars, with fractions. */ heat: number; /** One of them sees him now. */ seen: boolean; /** Where they knew him last. */ readonly last: Vector3; /** Seconds since then, as patience counts them. */ lost: number; came: boolean; /** The car they know him by. */ car?: Entity; /** Seconds somebody has had a hand on him. */ held: number
  /** Where he is let go again, and which way he looks. */ readonly home: Vector3; turn: number; /** Seconds since he was seized, until he is let go. */ taken?: number; /** Seconds he has driven much too fast before their eyes. */ fast: number
}
interface Unit { l: Loose; v: Vehicle; pilot: Chauffeur; of: Suspect; goal: Vector3; t: number; officer?: Character; /** How long he has looked for somebody on foot. */ looks: number; off: boolean; siren?: { stop(fade?: number): void } }
/** Seconds with his hands up, and after how many it is dark and he stands elsewhere. */
const UP = 0.55, DARK = 2.3, FREE = 2.75
/** So many times what is allowed is much too fast. */ const MUCH = 1.75
const _p = new Vector3(), _q = new Vector3(), _r = new Vector3()

export class Wanted {
  /** @internal */ readonly suspects: Suspect[] = []; /** @internal */ readonly units: Unit[] = []; /** Somebody who has seen it is on the phone. */ private calls: { who: Passer; of: Suspect; worth: number; at: Vector3; t: number }[] = []; private shot = -9; private hit = -9
  constructor(readonly g: Game, readonly o: WantedOptions) {
    const by = (e: any): Player | undefined => { const x = e?.player ? e : e?.rider ?? e; return x && g.players.find((p) => p.entity && (p.entity === x || p.entity === e || seatOf(x) === p.entity)) }
    g.on('theft', (i: { who: Entity; car: Vehicle }) => { const p = by(i.who); if (p) this.crime(p, 'theft', i.car.pos) }); g.on('struck', (i: { by: Entity; person: Passer }) => { const p = by(i.by); if (p) this.crime(p, 'struck', _p.set(i.person.x, i.person.y, i.person.z)) }); g.on('death', 'pedestrian', (e: Entity, h: any) => { const p = by(h?.from); if (p) this.crime(p, 'death', e.pos) })
    g.on('redlight', (i: { who?: Entity; car: Vehicle }) => { const p = by(i.car); if (p) this.crime(p, 'red', i.car.pos) })
    g.on('crashed', (i: { car: Vehicle; by?: Entity; speed: number }) => { const p = i.by && by(i.by); if (!p || i.car === seatOf(p.entity!) || g.time - this.hit < 1.5) return; const what = i.car.is('police') ? 'police' : 'crash'; if (i.speed > (what === 'police' ? 4 : 6)) { this.hit = g.time; this.crime(p, what, i.car.pos) } })
    g.on('noise', (_at: unknown, loud: number, e?: Entity) => { const p = e && by(e); if (!p) return; if (loud >= 20 && g.time - this.shot > 1.5) { this.shot = g.time; this.crime(p, 'shot', e.place) } else { const s = this.find(p); if (s && s.heat >= 1 && !s.seen && this.units.some((u) => u.v.dist(e) < loud * 1.6)) { s.last.copy(e.place); s.lost = Math.min(s.lost, 3) } } })
  }
  private find(p: Player) { return this.suspects.find((x) => x.player === p) }
  private of(p: Player) { let s = this.find(p); if (!s) { const e = p.entity; this.suspects.push(s = { player: p, heat: 0, seen: false, last: new Vector3(), lost: 0, came: false, held: 0, fast: 0, home: new Vector3(), turn: e?.yaw ?? 0 }); this.house(s, e) } return s }
  /** Where somebody is let go: where he is now, or on the pavement nearest to it if that is a road. */
  private house(s: Suspect, e?: Entity) {
    const { g } = this, at = this.o.station !== undefined ? toVec(this.o.station, s.home, (x, z) => g.groundAt(x, z), 'g.wanted station') : e ? s.home.copy(e.place) : s.home, w = trafficOf(g)?.folk.kerb(at.x, at.z); if (w && Math.hypot(w.x - at.x, w.z - at.z) > 1.7) { at.set(w.x, w.y, w.z); s.turn = w.yaw }
  }
  /** Stars that somebody has, 0 to 5; the player at this device, if nobody is named. */
  level(p: Player = this.g.player) { return Math.floor((this.find(p)?.heat ?? 0) + 1e-6) }
  /** Does one of them see him just now? */ seen(p: Player = this.g.player) { return !!this.find(p)?.seen }
  /** Somebody has done something. It only counts if the police see it, or somebody who does calls them. worth: stars, for a deed of your own. */
  crime(p: Player, what: Crime | number, at: Vector3 = p.entity!.place) {
    const worth = typeof what === 'number' ? what : this.o.crimes?.[what] ?? WORTH[what], s = this.of(p), T = trafficOf(this.g); if (!(worth > 0) || !T || this.g.over || s.taken !== undefined) return; if (s.heat >= 1 && s.lost < 2 || this.eyes(T).some((e) => e.distanceTo(at) < 55 && this.clear(e, at))) { this.add(s, worth, p.entity!.place); return }
    if (PETTY.has(what)) return; let who: Passer | undefined, best = 24; for (const x of T.folk.people) { const d = Math.hypot(x.x - at.x, x.z - at.z); if (d < best && d > 3 && x.mood !== 'down' && x.mood !== 'dead' && !this.calls.some((c) => c.who === x)) { best = d; who = x } } if (who) this.calls.push({ who, of: s, worth, at: at.clone(), t: 4 })
  }
  /** Gives stars, or takes them. */
  private add(s: Suspect, worth: number, at: Vector3) { if (s.taken !== undefined) return; const was = Math.floor(s.heat), most = this.o.most ?? 5; s.heat = Math.min(most, Math.max(s.heat + worth, worth >= 0.5 ? 1 : 0)); s.last.copy(at); s.lost = 0; s.came = false; s.car = seatOf(s.player.entity!) ?? (s.player.entity instanceof Vehicle ? s.player.entity : undefined); if (Math.floor(s.heat) !== was) { this.g.sfx?.('siren_police', { volume: 0.25 }); this.g.emit('wanted', s.player, Math.floor(s.heat)) } }
  /** Lets somebody go. */
  pardon(p: Player = this.g.player) { const s = this.find(p); if (s && s.heat > 0) { s.heat = 0; s.seen = false; this.g.emit('wanted', p, 0) } }
  private clear(a: Vector3, b: Vector3) { return this.g.physics.clear(_q.set(a.x, a.y + 1.4, a.z), _r.set(b.x, b.y + 1, b.z)) }
  /** Everywhere somebody of the police looks from. */
  private eyes(T: Traffic): Vector3[] { const l = this.units.flatMap((u) => u.officer?.alive ? [u.v.pos, u.officer.pos] : [u.v.pos]); for (const c of T.flow.cars) if (T.kinds[c.kind].role === 'police') l.push(new Vector3(c.x, c.y, c.z)); return l }

  /** @internal */
  tick(dt: number) {
    const { g } = this, T = trafficOf(g); if (!T) return; for (const p of g.players) if (p.entity) p.data.$stars = Math.floor((this.find(p) ?? this.of(p) /* where he is now his round has begun */).heat)
    for (const c of [...this.calls]) { if (c.who.mood === 'down' || c.who.mood === 'dead' || c.who.out) { this.calls.splice(this.calls.indexOf(c), 1); continue } if ((c.t -= dt) <= 0) { this.calls.splice(this.calls.indexOf(c), 1); this.add(c.of, c.worth, c.at) } else if (c.t < 2.6 && c.who.fear <= 0 && c.who.mood === 'walk') T.folk.turn(c.who, 'phone', 5) }
    for (const s of this.suspects) { if (s.taken !== undefined) this.takes(s, dt); else { if (s.heat >= 1) this.hunt(s, T, dt); this.clocks(s, T, dt) } } for (const u of [...this.units]) this.drive(u, T, dt)
  }
  /** Much too fast for a while, and before their eyes. */
  private clocks(s: Suspect, T: Traffic, dt: number) {
    if (!(this.o.crimes?.speed! > 0)) return; const v = s.player.entity && (seatOf(s.player.entity) ?? s.player.entity); s.fast = v instanceof Vehicle && Math.abs(v.speed) > (T.o.speed ?? 11) * MUCH ? s.fast + dt : Math.min(0, s.fast + dt); if (s.fast > 1) { s.fast = -6; this.crime(s.player, 'speed', v!.pos) }
  }
  private hunt(s: Suspect, T: Traffic, dt: number) {
    const { g } = this, e = s.player.entity; if (!e || !e.alive || g.over) return; const at = e.place, now = e.parent ?? e, known = !s.car || s.car === now || s.car === (seatOf(e) ?? now), range = (T.dark ? 40 : 58) * (known ? 1 : 0.3); if (g.clock.tick % 6 === 0) { s.seen = this.eyes(T).some((x) => { const d = x.distanceTo(at); return d < 12 && known /* so near they hear him */ || d < range && this.clear(x, at) }) }
    if (s.seen) { s.last.copy(at); s.lost = 0; s.came = false; s.car = seatOf(e) ?? (e instanceof Vehicle ? e : undefined) } else { s.came ||= this.units.some((u) => u.of === s && u.v.dist(s.last) < 30); s.lost += dt * (s.came ? 1 : 0.5) } const patience = (this.o.patience ?? 14) * (0.5 + Math.floor(s.heat) * 0.5); if (s.lost > patience) { s.heat = 0; s.held = 0; g.emit('escaped', s.player); g.emit('wanted', s.player, 0); return }
    // Whoever has one of them beside him for a moment, and does not get away, is theirs.
    const slow = Math.hypot((e.parent ?? e).vel.x, (e.parent ?? e).vel.z), inside = !!e.parent || e instanceof Vehicle, by = this.units.some((u) => u.of === s && u.officer?.alive && !u.officer.is('enemy') && u.officer.dist(at) < (inside ? 2.6 : 1.7) && Math.abs(u.officer.pos.y - at.y) < 2.4 /* no roof of a car is out of their reach */); s.held = by && slow < 5.6 ? s.held + dt : Math.max(0, s.held - dt); if (s.held > (inside ? 1.5 : 0.7)) { this.seize(s); return }
    const want = Math.min(this.o.cars ?? 5, Math.floor(s.heat) + 1), mine = this.units.filter((u) => u.of === s && !u.off).length; if (mine >= want || g.clock.tick % 45) return
    // A patrol that is near takes it up; else one comes from where nobody can see it.
    let near: Loose | undefined; for (const [c, a] of T.near.autos) if (a.car && T.kinds[a.car.kind].role === 'police' && a.car === c && a.dist(at) < 48) { near = T.near.wake(a); break } near ??= T.near.born('police', s.last); if (!near) return
    near.state = 'ours'; near.v.addTag('police'); near.v.data.$siren = true; near.v.lights({ head: T.dark, tail: T.dark, alarm: true }); this.units.push({ l: near, v: near.v, pilot: new Chauffeur(g, near.v), of: s, goal: s.last.clone(), t: 0, looks: 0, off: false })
  }
  private drive(u: Unit, T: Traffic, dt: number) {
    const { g } = this, { v, of: s } = u, e = s.player.entity; u.t += dt; if (!v.alive) { u.pilot.leave(); u.officer?.remove(); u.siren?.stop(); this.units.splice(this.units.indexOf(u), 1); return }
    if (s.taken !== undefined && !u.off) { u.pilot.leave(); v.halt(); if (e && u.officer?.alive) { u.officer.goTo(u.officer); u.officer.yaw = Math.atan2(e.place.x - u.officer.pos.x, e.place.z - u.officer.pos.z) } return } // they have him: everybody stands
    if (s.heat < 1 && !u.off) { u.off = true; u.t = 0; v.data.$siren = false; v.lights(T.dark); u.siren?.stop(1); u.siren = undefined; if (u.officer) { u.officer.remove(); u.officer = undefined } }
    if (u.off) { u.pilot.step(dt); if (u.t > 4 && T.near.gone(v)) { u.pilot.leave(); v.remove() } return }
    const loud = v.dist(T.near.eyes[0] ?? v.pos) < 130; if (loud && !u.siren) u.siren = g.sfx?.(v.id % 2 ? 'siren_wail_us_loop' : 'siren_yelp_us_loop', { at: v, loop: true, volume: 0.3, range: 150 }) as any
    if (!e?.alive) { u.pilot.leave(); v.halt(); return } const at = e.place, car = seatOf(e) ?? (e instanceof Vehicle ? e : undefined), slow = Math.hypot((car ?? e).vel.x, (car ?? e).vel.z), d = v.dist(at)
    if (u.officer) { this.foot(u, e, car, slow, dt); return }
    // Seen: after him, to where he is going to be. Lost: to where he was last, and when one of them has been there, here and there around it.
    if (s.seen) { u.goal.copy(at); if (car) u.goal.addScaledVector(car.vel, Math.min(1.1, d / 30)) } else if (!s.came || s.lost < 1) u.goal.copy(s.last); else if (v.dist(u.goal) < 9 || u.t > 9) { u.t = 0; const r = Math.min(70, 14 + s.lost * 4), a = g.range(0, Math.PI * 2); u.goal.set(s.last.x + Math.sin(a) * r * g.range(0.3, 1), s.last.y, s.last.z + Math.cos(a) * r) }
    const jam = (u.pilot.car?.wait ?? 0) > 3 /* no way through by car */; if (s.seen ? slow < 2.4 && (d < 12 || d < 50 && jam) : jam && !s.car && !s.came && v.dist(s.last) < 60) { u.pilot.leave(); v.halt(); if (Math.abs(v.speed) < 2) this.out(u, e, T); return } u.pilot.step(dt, u.goal, { rush: true, straight: s.seen, top: s.seen ? Math.max(18, Math.min(34, slow + 7)) : 18 })
  }
  /** One of them gets out. */
  private out(u: Unit, e: Entity, T: Traffic) {
    const { g } = this, { v } = u, side = v.rig.seat.position.x < 0 ? -1 : 1, p = v.local(side * (v.half.x + 0.6), 0, v.rig.seat.position.z); void v.open(doorOf(v)); T.wheel.delete(v)
    const o = u.officer = g.character('police_m', { pos: [p.x, p.y + 0.05, p.z], rot: v.yaw + side * Math.PI / 2, hp: 60, tag: 'police', team: 'police', name: t`Officer` /* a policeman: over his health, max 14 */ }); u.t = 0
    if (u.of.heat >= (this.o.shoots ?? Infinity)) { o.addTag('enemy'); o.arm('pistol'); g.brain(o, { kind: 'ranged', foe: e, damage: 6, range: 20, sight: 60, memory: 6, notice: 0.2, calls: 0 }) }
  }
  /** On foot: he runs after him and seizes him, or to where he was last, and looks round there. When he is gone or drives off: back to the car. */
  private foot(u: Unit, e: Entity, car: Entity | undefined, slow: number, dt: number) {
    const { g } = this, o = u.officer!, s = u.of; u.v.halt(); if (!o.alive) { u.officer = undefined; s.heat = Math.min(this.o.most ?? 5, s.heat + (this.o.crimes?.death ?? WORTH.death)); u.off = true; u.t = 0; u.v.data.$siren = false; u.goal.copy(u.v.pos); return }
    if (s.seen) u.looks = 0; else u.looks += o.dist(s.last) < 2.5 ? dt : dt / 4; const away = car && slow > 4 || o.dist(e.place) > 60 || !s.seen && (!!s.car || u.looks > 3); if (away) { if (o.brain?.on) o.brain.end(); o.goTo(u.v.local(u.v.half.x + 0.6, 0, 0), { near: 0.8 }); if (o.dist(u.v) < 2.6 || u.t > 14) { o.remove(); u.officer = undefined; u.t = 0; void u.v.open(doorOf(u.v), false) } return } u.t = 0
    if (!o.brain) { if (s.seen) o.chase(car ?? e, { near: car ? 1.6 : 1.3, speed: 6.4 }); else if (o.dist(s.last) > 2) o.goTo(s.last, { near: 1.5, speed: 6.4 }); else o.yaw += Math.sin(g.time * 1.7) * 1.8 * dt } else if (s.seen && !o.brain.sees && g.clock.tick % 30 === 0) o.brain.senses.tell(car ?? e) // what one of them sees, all of them know
  }
  private seize(s: Suspect) {
    const { g } = this, p = s.player, e = p.entity!; s.heat = 0; s.held = 0; s.seen = false; if (this.o.busted) { g.emit('busted', p); g.emit('wanted', p, 0); guard('g.wanted busted', () => this.o.busted!(p)); return }
    s.taken = 0; const v = seatOf(e); if (v instanceof Vehicle) { v.halt(); void v.alight() } else v?.leave(); if (e instanceof Vehicle) { e.halt(); if (e.rider) void e.alight(); else e.leave() } g.emit('busted', p); g.emit('wanted', p, 0)
  }
  /** Out of the car, hands up; the picture goes dark, and he stands before the station, or where his round began. */
  private takes(s: Suspect, dt: number) {
    const { g } = this, p = s.player, was = s.taken!, now = s.taken = was + dt, at = (x: number) => was < x && now >= x, who = selfOf(p) as Character | undefined, alone = p.local && !p.bot && g.render.rigs.length === 1; if (!who?.alive || g.over) { s.taken = undefined; return }
    who.rooted = Math.max(who.rooted ?? 0, 0.1); if (at(UP) || at(UP + 1.4)) who.play?.('help', { speed: 0.6, fade: 0.2 }); if (at(DARK - 0.4) && alone) g.emit('fade', 'out', 0.35)
    if (at(DARK)) {
      seatOf(who)?.leave(); who.stop?.(); restore(g, who, { hp: who.hp, guns: [], hand: -1 }, s.home, s.turn, true); for (const u of this.units) if (u.of === s && u.officer) { u.officer.remove(); u.officer = undefined }
      const { fine = 0 } = this.o, cost = typeof g.save.money === 'number' && !p.local /* what is saved belongs to whoever plays there */ ? 0 : Math.min(fine, Math.max(0, purse(g))); if (cost > 0) purse(g, -cost); if (p.local && !p.bot) { p.hud.toast(t`The police got you`, { icon: 'handcuffs', kind: 'bad' }); if (cost > 0) p.hud.toast(signed(-cost), { icon: 'coin', kind: 'bad' }) }
    }
    if (now >= FREE) { s.taken = undefined; if (alone) g.emit('fade', 'in', 0.45) }
  }
  private shown = new Map<Player, { el?: HTMLElement; key: string }>()
  /** @internal The stars of everybody at this screen, blinking while nobody sees them. */
  frame() {
    const { g } = this; if (this.o.stars === false || g.demo) return; const most = this.o.most ?? 5, here = g.players.filter((p) => p.local && !p.bot); for (const p of here) {
      let q = this.shown.get(p); if (!q) this.shown.set(p, q = { key: '' }); const s = this.find(p), n = Math.floor((s?.heat ?? 0) + 1e-6), key = `${n}/${n && !s!.seen ? 1 : 0}`; if (key === q.key) continue; q.key = key; if (!n && !q.el) continue
      const html = n ? `<b class="ui-heat${s!.seen ? '' : ' ui-heat-lost'}">${'<i>★</i>'.repeat(n)}${'<i class="ui-heat-none">★</i>'.repeat(Math.max(0, most - n))}</b>` : ''; if (q.el) q.el.innerHTML = html; else { styles('geco-wanted', CSS); q.el = (here.length > 1 ? p.hud : g.hud).html('wanted', html, { at: 'top-right', plate: false }) }
    }
  }
  /** @internal */ end() { for (const u of this.units) u.siren?.stop() }
}
const CSS = '.ui-heat{font-size:calc(26*var(--g-u)*1px);letter-spacing:.06em;color:var(--g-accent);text-shadow:0 1px 3px #000a;display:block}.ui-heat i{font-style:normal}.ui-heat .ui-heat-none{opacity:.28;color:#fff}.ui-heat-lost{animation:ui-heat 1s steps(2) infinite}@keyframes ui-heat{50%{opacity:.35}}'

const all = new WeakMap<Game, Wanted>()
export const wantedOf = (g: Game) => all.get(g)
declare module '../game' {
  interface Game {
    /** The police: whoever takes a car, runs somebody over, rams or shoots gets stars once they see it or somebody tells them. They come, chase, seize, search and give up. Tells 'wanted' (player, stars), 'escaped' and 'busted'. Needs the traffic of a city. */
    wanted(o?: WantedOptions): Wanted
  }
}
export const wantedPlugin: Plugin = {
  name: 'wanted', order: 7,
  install(g) { g.wanted = (o = {}) => { check(o, 'WantedOptions', 'g.wanted'); if (o.most !== undefined && !(o.most >= 1 && o.most <= 5)) fail(`g.wanted: most is ${o.most}.`, 'There are 1 to 5 stars.'); if (all.has(g)) fail('g.wanted(): the police are there already.', 'Call it once in a scene; law.level() and law.crime() are there afterwards.'); const w = new Wanted(g, o); all.set(g, w); return w } },
  sceneReady(g) { if (!all.has(g)) return; void g.prepare(() => g.character('police_m')); if (!trafficOf(g)) fail('g.wanted(): there are no streets for the police.', 'They drive where cars drive: build a city with g.city(), or give your roads traffic with g.traffic().') },
  sceneEnd(g) { all.get(g)?.end(); all.delete(g) },
  tick(g, dt) { all.get(g)?.tick(dt) },
  frame(g) { all.get(g)?.frame() },
}
