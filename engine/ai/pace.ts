// The rhythm of fear: a sign, a visit, then peace. One hunter at a time comes, looks for somebody, strikes or loses the trail, and goes away again.
import { Line3, Vector3 } from 'three'
import type { Game } from '../game'
import { clamp } from '../core/math'
import type { Ai } from './ai'
import type { Brain } from './brain'
import { cry } from '../kit/cues'
import { armsLength } from './space'
import { eased } from '../kit/fair'

/** Seconds on Normal. */
const FIRST = 60, REST = 20, SIGN = [4, 7], STAY = 34, AWAY = [20, 40], LOSE = 5, REACH = 90
/** Kinds that have a rhythm of their own or harm nobody. */
const OWN = new Set(['boss', 'companion', 'turret', 'healer', 'wingman', 'escort'])
/** Kinds that watch and shoot. */
const SEES = new Set(['guard', 'ranged', 'sniper'])
const _a = new Vector3(), _b = new Vector3()
interface Way { /** Where it is going. */ to?: Vector3; /** Seconds it stands there and looks about. */ wait: number; /** When there last was nothing between it and its target. */ clear: number; tries: number }

export class Pace {
  /** Whose turn it is. */ now?: Brain
  /** Seconds before anybody may come. */ peace = FIRST
  private phase: 'peace' | 'sign' | 'visit' = 'peace'; private t = 0; private near = 0; private ways = new Map<Brain, Way>(); private rooms = new Set<object>(); private roomAt = 0; private begun = false; private left = -99; private stirred = false; private aim = ''; /** It has found somebody in this visit. */ private hot = false
  constructor(readonly ai: Ai) {}
  private get g(): Game { return this.ai.g }
  /** How long everything takes: 1.4 on Easy, 1 on Normal, 0.6 on Hard. */ get k() { return clamp(1.667 - 1.333 * this.ai.skill, 0.4, 1.5) * (eased(this.g) ? 1.35 : 1) }
  reset() { this.now = undefined; this.phase = 'peace'; this.peace = FIRST; this.t = this.near = 0; this.ways.clear(); this.rooms.clear(); this.roomAt = 0; this.begun = false; this.left = -99; this.stirred = false; this.aim = '' }
  /** Does the scene begin in the look horror? One that only grows dark in the middle, for a boss say, calls nobody off. */ private dark = false
  /** Is this one led by the rhythm? By itself only what hunts with claws and teeth: whoever guards, holds a gun or is there to be crept past has seen you when it has seen you. */
  leads(b: Brain) {
    const o = b.o, a = b.asked, dark = this.dark && this.g.render?.lookName === 'horror' && !(b.arena || SEES.has(b.kind) || a.patrol || a.cone || a.signs || (b.e as any).gun); if (o.relentless || o.hunts === false || !o.hunts && !dark || b.def.peaceful || OWN.has(b.kind) || !b.e._legs) return false
    return !(b.e.team && this.g.players.some((p) => p.entity?.team === b.e.team))
  }
  private people() { return this.g.players.map((p) => p.entity as any).filter((e) => e?.alive && !e.player?.bot) }
  /** Metres to the nearest player. */ private far(at: Vector3) { let d = Infinity; for (const e of this.people()) d = Math.min(d, Math.hypot(e.pos.x - at.x, e.pos.z - at.z) + Math.abs(e.pos.y - at.y) * 2); return d }
  private open(a: Vector3, b: Vector3) { return this.g.physics.clear(_a.copy(a).setY(a.y + 1.5), _b.copy(b).setY(b.y + 1.5), []) }
  /** Nobody comes for at least so long. Who is on somebody's heels stays there; who only looks round goes away. */
  hush(seconds: number, soft = false) { this.peace = Math.max(this.peace, seconds * this.k); const b = this.now; if (b && b.level !== 'alert' && !(soft && (this.hot || this.far(b.e.pos) < 12))) this.leave() }
  /** Something loud was done, or an aim reached: they do not wait out their peace, except right after a visit. */
  stir(seconds: number) { if (this.begun && this.phase === 'peace' && this.g.time - this.left > 14 * this.k) { this.peace = Math.min(this.peace, seconds * this.k); this.stirred = true } }
  /** The visit is over. */
  leave() {
    const b = this.now; this.now = undefined; this.phase = 'peace'; this.left = this.g.time; this.stirred = false; this.peace = Math.max(this.peace, this.g.range(AWAY[0], AWAY[1]) * this.k); if (!b) return
    this.ways.delete(b); b.cancel(); b.done(); if (b.level !== 'calm') b.senses.set('calm'); b.go(b.idleState); this.g.emit('hunt', 'leave', b.e)
  }
  /** Somebody hurt it or ran into it: then it is its turn. */
  roused(b: Brain) { if (this.now === b) { if (this.phase === 'sign') this.come(); return true } if (this.now?.level === 'alert') return false; this.now = b; this.come(); return true }
  private come() { this.phase = 'visit'; this.hot = false; this.t = this.near = 0; const b = this.now!; this.ways.delete(b); this.g.emit('hunt', 'visit', b.e) }
  /** May it look and listen just now? */
  awake(b: Brain) { return this.now === b && this.phase === 'visit' }

  tick(dt: number) {
    const { g } = this; if (g.clock.tick < 3) this.dark = g.render?.lookName === 'horror'; if (!this.ai.brains.length) return; const people = this.people(), free = !g.demo && !(g as any).filming && !g.over && people.some((e) => e.steers !== false || e.hiding); if (!free) return
    // The first minute begins when somebody first steers.
    if (!this.begun) { if (!g.players.some((p) => !p.bot && (p.input.dir.lengthSq() > 0.01 || Math.abs(p.input.look.x) + Math.abs(p.input.look.y) > 1e-4)) && g.time < 30) return; this.begun = true }
    if (g.clock.tick % 12 === 0) { this.places(people); const aim = g.hud?.quest?.text ?? ''; if (aim !== this.aim) { if (this.aim && g.time > 20) this.stir(14); this.aim = aim } }
    if (this.peace > 0) this.peace -= dt; this.t += dt; const b = this.now
    if (b && (!b.on || !b.e.alive || !this.leads(b))) { this.now = undefined; this.phase = 'peace'; this.peace = Math.max(this.peace, AWAY[0] * this.k); return }
    if (this.phase === 'peace') { if (this.peace <= 0 && g.clock.tick % 30 === 0) this.choose() }
    else if (this.phase === 'sign') { if (this.peace > 0) this.leave(); else if (this.t > this.near) this.come() }
    else if (b) {
      const d = this.far(b.e.pos); if (d < 13) this.near += dt
      if (b.level === 'alert') { this.hot = true; this.trail(b) } else if (b.level === 'calm' && (this.hot || this.near > STAY / Math.sqrt(this.k) || this.t > REACH)) this.leave()
    }
  }
  /** A room nobody has been in gives time to look round, but not every few steps. */
  private places(people: any[]) {
    for (const e of people) for (const l of (this.g as any)._levels?.() ?? []) { const r = l.roomAt(e.pos); if (!r || this.rooms.has(r)) continue; const first = !this.rooms.size; this.rooms.add(r); if (!first && this.g.time - this.roomAt > 60) { this.roomAt = this.g.time; if (!this.stirred) this.hush(REST, true) /* whoever is close by already still comes */ } }
  }
  /** The next one: not on top of somebody, not at the other end of the world. */
  private choose() {
    const list = this.ai.brains.filter((b) => b.on && b.e.alive && !b.e.parent && this.leads(b)); if (!list.length) return
    const cost = (b: Brain) => { const d = this.far(b.e.pos); return (d < 9 ? 40 : Math.abs(d - 18)) + (b.mem.$came ?? 0) * 12 + (b.o.leash && d > b.o.leash ? 1e3 : 0) }
    let best = list[0], least = Infinity; for (const b of list) { const c = cost(b); if (c < least) { least = c; best = b } } if (least >= 1e3) return
    best.mem.$came = (best.mem.$came ?? 0) + 1; this.now = best; this.phase = 'sign'; this.t = 0; this.near = this.g.range(SIGN[0], SIGN[1]); this.sign(best)
  }
  /** One hears it before one sees it: far off, but from where it will come. */
  private sign(b: Brain) {
    const { g } = this, who = this.people().sort((x, y) => x.dist(b.e) - y.dist(b.e))[0]; if (!who) return; const at = b.e.pos.clone(), d = at.distanceTo(who.pos); if (d > 13) at.lerp(who.pos, 1 - 13 / d)
    const c = cry(g, b.e); if (c) g.sfx?.(c[0] as any, { at: [at.x, at.y + 1.4, at.z], volume: 0.7, pitch: c[1] * 0.86 } as any); g.emit('hunt', 'sign', b.e)
  }
  /** It loses who hides, and who has had something between them for a while. */
  private trail(b: Brain) {
    const { g } = this, W = this.way(b), T = b.target; if (!T) return; if (W.clear < 0) W.clear = g.time
    if (g.clock.tick % 6 === 0 && !T.hiding && b.e.dist(T) < 26 && this.open(b.e.pos, T.pos)) W.clear = g.time
    if (g.time - W.clear > (b.asked.memory ?? LOSE / Math.sqrt(this.k))) { W.clear = -1; b.senses.set('lost') }
  }
  private way(b: Brain) { let w = this.ways.get(b); if (!w) this.ways.set(b, w = { wait: 0, clear: -1, tries: 0 }); return w }
  /** Leads one that is calm. True when it did. */
  steer(b: Brain, dt: number): boolean {
    if (b.level !== 'calm' || b.busy || !this.begun) return false; const e = b.e, visit = this.awake(b), W = this.way(b), d = this.far(e.pos)
    // Before and between visits it does what it always does, as long as nobody is near.
    if (!visit && !W.to && (d > 15 || d > 9 && !this.seen(e.pos))) return false
    if (W.wait > 0) { W.wait -= dt; e.legs.stop(); e.yaw += Math.sin(g60(W.wait)) * 0.012; return true }
    if (W.to && (e.dist(W.to) < 1.5 || e.legs.short)) { W.to = undefined; W.wait = visit ? 1.4 : 2.4; return true }
    // It does not walk against whoever stands in its way: it stops, and goes somewhere else.
    if (W.to && this.held(b, W.to, visit)) { W.to = undefined; W.wait = 0.9; return true }
    W.to ??= visit ? this.closer(b) : this.off(b); if (!W.to) { W.wait = 2.4; return true }
    // It walks. Only far away, where nobody sees it, does it make haste; and out of somebody's face it goes briskly.
    e.goTo(W.to, { near: 1.2, speed: e.legs.speed * (visit ? d > 20 ? 0.75 : 0.4 : d < 9 ? 0.6 : 0.42) }); return true
  }
  private seen(at: Vector3) { return this.people().some((e) => this.open(at, e.pos)) }
  /** Somewhere near the one it looks for: it does not know exactly where. */
  private closer(b: Brain) { const who = this.people().sort((x, y) => x.dist(b.e) - y.dist(b.e))[0]; if (!who) return; const r = b.mem.$came > 1 ? 5 : 7; return this.g.nav.random(who.pos, r, { as: b.e } as any) ?? who.pos.clone() }
  /** Away from everybody, out of sight, and not past anybody. */
  private off(b: Brain) {
    const e = b.e, all: [number, Vector3][] = []; for (let i = 0; i < 9; i++) { const p = this.g.nav.random(i % 3 ? e.pos : b.home, [10, 26, 5][i % 3], { as: e } as any), way = p ? p.distanceTo(e.pos) : 0; if (p && way > 2) all.push([Math.min(30, this.far(p)) - (this.seen(p) ? 9 : 0) - way * 0.15, p]) }
    return all.sort((x, y) => y[0] - x[0]).find(([, p]) => !this.past(b, p))?.[1]
  }
  /** Does the way there lead closer past somebody than they let it come? */
  private past(b: Brain, to: Vector3) {
    const e = b.e, who = this.people().filter((t) => !t.hiding); if (!who.length) return false; const way = this.g.nav.path(e.pos, to, { as: e } as any); if (!way) return true
    return who.some((t) => { const near = Math.min((b.size(t) + b.size(e) + armsLength(e, t) + 0.3) * 0.8, way[0].distanceTo(t.pos) - 0.1); return way.some((q, i) => i > 0 && _l.set(way[i - 1], q).closestPointToPoint(t.pos, true, _a).distanceTo(t.pos) < near) })
  }
  /** It has come no nearer for some steps, or sees from a few metres off that somebody stands there. */
  private held(b: Brain, to: Vector3, visit: boolean) {
    const { order: o, speed } = b.e.legs; return !!o && o.t - o.bestAt > 1 + 1.2 / speed || !visit && (this.g.clock.tick + b.e.id) % 20 === 0 && this.far(b.e.pos) < 5 && this.past(b, to)
  }
}
const g60 = (t: number) => t * 2.6, _l = new Line3()
