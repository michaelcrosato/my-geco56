// Walking by tap, beside stick and keys: controls: { tapToWalk: true }. A tap on the ground sends the hero there round what stands in
// the way, a tap on something usable uses it, a tap on a foe goes and fights it. Squares of a field are done one after the other as they were
// tapped, or as a finger was drawn over them. It reads nothing but the players' own bytes and
// answers through input.dir and their buttons, so it is the same on every machine and works for heroes of any kind.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { damp, type Tint } from '../core/math'
import type { Player } from '../input/input'
import type { Decal } from '../fx/decals'
import type { Ai } from './ai'
import type { Legs, Trip } from './legs'
import { radiusOf } from './body'
import type { PlotGoal } from '../kit/field/hands'

type Why = 'walk' | 'use' | 'fight'
interface Goal { why: Why; at: Vector3; e?: Entity; trip?: Trip; ok?: boolean; /** Seconds since the tap, and since it got there. */ t: number; there: number; /** Straight on, without a map: for side-scrollers. */ line: boolean; stuck: number; x: number; z: number }
/** The blow a tap on a foe strikes with. */
const BLOWS = ['attack', 'punch', 'melee', 'swing', 'hit']
const _v = new Vector3()

class Walk {
  goal?: Goal; readonly dir = new Vector3(); private legs?: Legs; private press?: string; private held = 0; /** The finger was set down on a square that asks for something, and is drawn over others. */ private sweeps = false; private mark?: Decal; private of?: Goal; private big = 0
  /** Takes the place of the player's buttons while the legs find the way. */
  private readonly hands = { input: { set: (o: { dir?: { x: number; z: number } | null }) => { if (o.dir !== undefined) this.dir.set(o.dir?.x ?? 0, 0, o.dir?.z ?? 0) }, _thumb() {} } } as unknown as Player
  constructor(readonly ai: Ai, readonly p: Player) {}
  get g(): Game { return this.ai.g }
  private action(names: string[]) { return names.find((n) => this.g.inputs.index.has(n)) }
  private usable(e: Entity, who: Entity) { const l = ((this.g as any)._usable as { e: Entity; o: any; done: boolean }[] | undefined)?.filter((u) => u.e === e && !u.done && (!u.o.when || u.o.when(who))); return l?.find((u) => !u.o.action || u.o.action === 'interact') ?? l?.[0] }

  /** Before the legs: hears taps, and gives up when the player does something else. */
  before() {
    const { p, g } = this, e: any = p.entity, i = p.input, q = i.pointer; this.press = undefined; this.dir.set(0, 0, 0)
    if (this.goal && (!e?.alive || e.steers === false || e.parent || g.filming || g.over || Math.hypot(i.move.x, i.move.y) > 0.25 || this.legs?.e !== e || (this.goal.e && !this.goal.e.alive))) this.end()
    if (!e?.alive || p.bot || e.steers === false || e.parent || g.filming || e._legs?.pilot === p && e._legs.order) return
    // Where the hand turns the view, a click is not a place. A finger is.
    const turns = !!i.view, plots = g._plots; if (q.taken && !this.sweeps || turns && p.device !== 'touch') return
    if (q.tap) { this.held = 0; const x = this.sweeps ? plots!.taps(e, q.ground) ?? true : this.close(q.over, q.ground, e); this.sweeps = false; if (x !== true) this.go(x, q.ground) }
    else if (q.down) {
      if (!this.held) this.sweeps = !turns && !!plots?.asks(e, q.ground); this.held += 1 / 60
      if (this.sweeps) { q.taken = true; if (this.held > 0.12) plots!.draws(e, q.ground) /* he sets out when it is lifted: else the picture would move under it */ } else if (this.held > 0.25 && g.clock.tick % 8 === 0) this.go(undefined, q.ground)
    } else { this.held = 0; this.sweeps = false }
    if (!this.goal && !this.sweeps) { const x = plots?.next(e); if (x) this.go(x, x.pos) }
  }
  /** What a tap means: the thing under it, or else the nearest usable one within a finger's width. Flowers are small, and what lies beside them is often the ground. */
  private close(over: Entity | undefined, ground: Vector3, who: Entity): Entity | true | undefined {
    if (over && over !== who && (over.maxHp > 0 && over.alive || this.usable(over, who) || over._has('click'))) return over
    const plot = this.g._plots?.taps(who, ground); if (plot) return plot // a square of a field
    const at = over && over !== who && over.body?.kind !== 'static' ? over.pos : ground; let best: Entity | undefined, least = 1
    for (const u of ((this.g as any)._usable ?? []) as { e: Entity; o: any; done: boolean }[]) { if (u.done || !u.e.alive || u.e === who) continue; const q = u.e.parent ? u.e.place : u.e.pos; if (Math.abs(q.y - at.y) > 2.5) continue; const k = Math.hypot(q.x - at.x, q.z - at.z) / (0.35 + Math.min(1, radiusOf(u.e))); if (k < least && (!u.o.when || u.o.when(who))) { least = k; best = u.e } }
    return best ?? over
  }
  private go(over: Entity | undefined, ground: Vector3) {
    const { p, g } = this, e: any = p.entity, near = over && over !== e && over.parent !== e ? over : undefined; if (near?._has('click')) return
    const use = near && this.usable(near, e), foe = !use && near && near.maxHp > 0 && near.alive && !(e.team && near.team === e.team) && !(near.is('player') && !near.team) && !!this.action(BLOWS)
    const loose = near && (near.is('pickup') || near.body?.kind === 'sensor' || !near.body && near.tags.size > 0), at = use || foe || loose ? near!.pos.clone() : ground.clone(), why: Why = use ? 'use' : foe ? 'fight' : 'walk'
    const line = !!(e.skills?.plane ?? e.mover?.plane); if (!line && why === 'walk') { const f = g.nav.floor(at, 2.5, { as: e }); if (f) at.copy(f) }
    if (why === 'walk' && Math.hypot(at.x - e.pos.x, at.z - e.pos.z) < 0.3) return; this.end()
    const goal: Goal = this.goal = { why, at, e: why === 'walk' ? undefined : near, t: 0, there: 0, line, stuck: 0, x: e.pos.x, z: e.pos.z }, l = this.legs = this.ai.legs(e)
    l.pilot = this.hands; l.can = { jump: 0, drop: 2.2, swim: true }; if (line) return
    goal.trip = foe ? l.chase(near!, { near: this.reach(e, near!) }) : l.goTo(use ? near! : at, { near: use ? this.reach(e, near!) : 0.25 }); void goal.trip.then((ok) => { goal.ok = ok })
  }
  /** How near is near enough, from middle to middle. */
  private reach(e: any, x: Entity, far = 0.62) { const plot = x.data.$plot as PlotGoal | undefined; if (plot) return plot.near; const use = this.usable(x, e); return use ? Math.max(0.6, (use.o.r ?? 2.2) * far + (x.data.radius ?? 0)) : radiusOf(e) + radiusOf(x) + 0.75 }
  end() { const l = this.legs; this.goal = undefined; this.p.data.$want = undefined; this.legs = undefined; if (l?.pilot === this.hands) { l.stop(); l.pilot = undefined } }

  /** After the legs: tells the hero where to go and presses its buttons. */
  after(dt: number) {
    const G = this.goal, e: any = this.p.entity, i = this.p.input; if (!G || !e) return; G.t += dt
    const plot = G.e?.data.$plot as PlotGoal | undefined; if (plot) plot.at = this.g.time; if (G.e) G.at.copy(G.e.pos); const dx = G.at.x - e.pos.x, dz = G.at.z - e.pos.z, d = Math.hypot(dx, dz), near = G.why !== 'walk' && G.e && d <= (G.line || G.ok !== undefined || G.stuck > 0.2 ? this.reach(e, G.e, 0.94) : this.reach(e, G.e) + 0.25) && Math.abs(G.at.y - e.pos.y) < 2.4
    if (G.line) {
      const k = e.skills?.plane === 'z' ? 'z' : 'x', far = k === 'x' ? dx : dz; if (Math.abs(far) > (G.why === 'walk' ? 0.2 : 0.7) && !near) this.dir.set(0, 0, 0)[k] = Math.sign(far) * Math.min(1, 0.45 + Math.abs(far)); else G.ok = true
      if (Math.abs(e.pos.x - G.x) + Math.abs(e.pos.z - G.z) > 0.02) { G.x = e.pos.x; G.z = e.pos.z; G.stuck = 0 } else if ((G.stuck += dt) > 0.6) G.ok = false
    }
    if (near || G.ok !== undefined && G.why !== 'fight') {
      if (G.why === 'walk' || !near) { this.end(); return }
      // There: it turns to the thing, and then presses the button.
      this.dir.set(0, 0, 0); if (plot) { this.end(); plot.does(); return } G.there += dt; if (d > 0.05) e.face(G.e, 16, dt); if (G.why === 'use') { const u = this.usable(G.e!, e); if (!u) { this.end(); return } this.p.data.$want = G.e; if (G.there > 0.1) this.hold(u.o.action ?? 'interact', G.there < 0.2 + (u.o.hold ?? 0)); if (G.there > 0.3 + (u.o.hold ?? 0)) this.end() }
      else if (G.there > 0.08 && !(e.rooted > 0.1) && this.g.clock.tick % 6 === 0) this.hold(this.action(BLOWS)!, true)
    } else G.there = 0
    if (this.dir.lengthSq() > 0) i.dir.copy(this.dir)
  }
  private hold(action: string, on: boolean) { const i = this.p.input as any, n = this.g.inputs.index.get(action); if (n === undefined || !on) return; if (!(i._was >>> n & 1)) i._since[n] = i._last[n] = this.g.time; i._now |= 1 << n }

  /** The mark at the goal, on the screen of whoever tapped. */
  frame(dt: number) {
    const G = this.goal, g = this.g, p = this.p; if (!p.local || p.bot) return
    if (G !== this.of) { this.of = G; if (!G) { this.mark?.remove(0.25); this.mark = undefined } else if (this.mark?.alive && !G.e && !this.mark._on) this.big = Math.min(this.big, 0.35); else { this.mark?.remove(0.1); this.mark = undefined } }
    if (!G) return; const size = G.e ? radiusOf(G.e) * 1.35 + 0.1 : 0.34
    if (!this.mark?.alive) { const color: Tint = G.why === 'fight' ? '#ff6a4a' : g.players.length > 1 ? p.color : '#fff1c9'; this.mark = g.decal('halo', G.e ?? G.at, { size: size * 2, color, seconds: 0, glow: 0.6, rot: 0 }); this.big = 0.7 }
    if (!G.e) this.mark.pos.set(G.at.x, G.at.y, G.at.z); this.big = damp(this.big, 0, 9, dt); this.mark.w = this.mark.l = size * (1 + this.big + 0.05 * Math.sin(g.time * 7))
  }
}
/** All who walk by tap. */
export class Taps {
  private readonly of = new Map<Player, Walk>()
  constructor(readonly ai: Ai) {}
  before() { for (const p of this.ai.g.players) { let w = this.of.get(p); if (!w) this.of.set(p, w = new Walk(this.ai, p)); w.before() } }
  after(dt: number) { for (const w of this.of.values()) w.after(dt) }
  frame(dt: number) { for (const w of this.of.values()) w.frame(dt) }
  reset() { this.of.clear() }
}
