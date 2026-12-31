// Where to: the one way to show it. A column of light over the place, a sign that waits at the edge of the screen, the map, and arrows along the way there.
// It follows what moves, goes when that is gone, and is worked out for every part of a divided picture by itself. All of it is only for looks.
import { folded, type Beyond } from './beyond'
import { Vector3 } from 'three'
import type { NavPathOptions } from '../ai/nav'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import type { Gate } from '../physics/gates'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest, warn } from '../core/errors'
import { clamp, damp, smooth, toColor, toVec, type Place } from '../core/math'
import { SIGNS, tallness, type Hud } from '../ui/hud'
import { t } from '../ui/lines'
import { GuideLook, type GroundMark } from './guide/look'
import { Vehicle } from './vehicle'

/** What can be led to: a thing, somebody, a place, a tag or a list for the nearest one of several, or a function that says so at any time. */
export type GuideTarget = Entity | Place | string | (Entity | Place)[] | (() => Entity | Place | (Entity | Place)[] | null | undefined)
export interface GuideOptions {
  /** Arrows on the ground and a line on the map along the way there: on roads for whoever drives, else where one can walk. Default: for whoever drives, where there are roads. */
  route?: boolean
  /** Icon of the sign. Default 'flag'. */
  icon?: string
  /** A word below the sign. */
  label?: string
  /** #rrggbb. Default the accent colour. */
  color?: string
  /** So near, in metres, one is there: as large is the ring on the ground, and the sign goes. Default 2.5, for a thing or somebody a little more than their own size. */
  r?: number
  /** The column of light. Default true, but not in the look horror. */
  beam?: boolean
  /** Leads only this player. Default: everybody. */
  player?: Player
}
export class Guide {
  /** Does it still lead somewhere? */ alive = true
  /** @internal nothing with its tag has been there yet, for so long */ lost = 0
  constructor(readonly g: Game, private target: GuideTarget, readonly o: GuideOptions, /** @internal It belongs to a goal of the display and rests with it. */ readonly quest = false) { this.r = o.r }
  private r?: number
  /** Leads somewhere else from now on. r: how near one is there. */
  to(target: GuideTarget, r?: number) { if (target !== this.target) { this.target = known(target); this.lost = 0 } this.r = r ?? this.o.r }
  /** What it leads a player to: a thing or a place, of several the nearest. Undefined while there is nothing. */
  at(p: Player = this.g.player): Entity | Vector3 | undefined { const from = whereIs(p); let best: Entity | Vector3 | undefined, least = Infinity; for (const x of this.all) { const d = from ? spotOf(x).distanceToSquared(from) : 0; if (d < least) { least = d; best = x } } return best }
  /** Metres to it, as the crow flies. Infinity without one. */
  far(p: Player = this.g.player): number { const to = this.at(p), from = whereIs(p); return to && from ? Math.hypot(spotOf(to).x - from.x, spotOf(to).z - from.z) : Infinity }
  /** Is the player there? */
  there(p: Player = this.g.player): boolean { const to = this.at(p), from = whereIs(p); return !!to && !!from && this.far(p) < this.reach(to) && Math.abs(spotOf(to).y - from.y) < 3.5 }
  /** The way there as the arrows and the map show it: places from the player to the target. Empty without { route: true }. */
  way(p: Player = this.g.player): Vector3[] { return leadsOf(this.g).find((l) => l.guide === this && l.who.includes(p))?.way ?? [] }
  /** Takes it away. */
  remove() { this.alive = false }
  /** @internal Does it lead there already, in the same way? */ leads(target: GuideTarget, o: GuideOptions): boolean { return alike(target, this.target) && [...new Set([...Object.keys(o), ...Object.keys(this.o)])].every((k) => o[k as keyof GuideOptions] === this.o[k as keyof GuideOptions]) }
  /** @internal Does a function say where to? */ get asks() { return typeof this.target === 'function' }
  /** @internal how near one is there */ reach(to: Entity | Vector3) { return this.r ?? (to instanceof Entity ? Math.max(1.4, bulk(to) + 0.9) : 2.5) }
  /** @internal everything it may lead to now */
  get all(): (Entity | Vector3)[] {
    const { g } = this, t = this.target, now = typeof t === 'function' ? guard('g.guide()', t) : typeof t === 'string' ? g.all(t) as Entity[] : t; if (!now) return []
    return (several(now) ? now : [now as Entity | Place]).filter(Boolean).flatMap((x): (Entity | Vector3)[] => x instanceof Entity ? x.alive ? [x] : [] : [g._stands?.(x) ?? toVec(x, new Vector3(), (a, b) => g.groundAt(a, b), 'g.guide()')])
  }
  /** @internal */ tick(dt: number) {
    const t = this.target; if (t instanceof Entity && !t.alive) { this.alive = false; return }
    if (typeof t === 'string' && this.lost >= 0) if (this.g.count(t)) this.lost = -1; else if ((this.lost += dt) > 5) { this.lost = -1; warn(`g.guide('${t}'): nothing with that tag has been there for 5 seconds.`, suggest(t, [...(this.g as any).byTag.keys()]) || `Give the thing tag: '${t}', or pass it itself.`) }
  }
}
const several = (t: unknown): t is (Entity | Place)[] => Array.isArray(t) && typeof t[0] !== 'number'
/** Something that can be led to, or it says what is wrong. */
function known(t: GuideTarget): GuideTarget {
  if (t === undefined || t === null) fail(`g.guide(${t}): there is nothing to lead to.`, 'Make the thing first and pass it then, or a function that finds it: g.guide(() => crates.find((c) => !c.data.home)). g.guide(null) takes the guide away.')
  if (typeof t !== 'function' && typeof t !== 'string') for (const x of several(t) ? t : [t]) if (!(x instanceof Entity)) toVec(x, _v, undefined, 'g.guide()'); return t
}
const spotOf = (x: Entity | Vector3): Vector3 => x instanceof Entity ? x.parent ? x.place : x.pos : x
const whereIs = (p: Player): Vector3 | undefined => p.entity && spotOf(p.entity)
/** Half as wide as something is. */
const bulk = (e: Entity): number => { const x = e as Entity & { half?: Vector3; radius?: number }; return x.half ? Math.max(x.half.x, x.half.z) * 0.8 : x.radius ?? Math.min(3, Math.max(...(e.g.assets.meta('model', e.name)?.size ?? [1, 1, 1]).filter((_: number, i: number) => i !== 1)) / 2 * e.scale.x) }
/** Does a way go on at this end of a portal? One in the ceiling lets people fall as deep as the room is high. */
const ends = (p: Vector3, x: Gate) => { const a = p.x - x.at.x, b = p.z - x.at.z, up = p.y - x.at.y; return a * a + b * b < 6 && up < x.half[1] + 1 && (x.flat || up > -x.half[1] - 1) }
const root = (e: Entity): Entity => { while (e.parent) e = e.parent; return e }
const _v = new Vector3(), _w = new Vector3()
/** Metres between two arrows, how near the player the first and how far away the last one lies, and half their width and length: on foot and at the wheel. */
const FOOT = { gap: 2.3, from: 1.8, to: 24, w: 0.44, l: 0.5 }, ROAD = { gap: 7, from: 6, to: 80, w: 1.25, l: 2.3 }
/** What one view shows: whoever looks through it, to where they are led, and the way there. */
class Lead {
  guide?: Guide; to?: Entity | Vector3; way: Vector3[] = []; /** The portal through which the way goes first: the sign stands there. */ private via?: Vector3; private look?: GuideLook; private sign?: { remove(): void }; private k = 0; private wait = 0; private ask = 0; private arrows: GroundMark[] = []; private set: GroundMark[] = []; private at = new Vector3(); private drives = false; /** What it leads to is at another time or through a hatch, and only the way to it is shown. */ private then?: Beyond; /** ?noui: a picture without any signs. */ private readonly bare = document.documentElement.classList.contains('geco-noui')
  constructor(readonly g: Game, readonly view: number) {}
  /** The people who look through this view. */
  get who(): Player[] { const { g } = this, n = g.render.rigs.length, l = g.players.filter((p) => p.local && !p.bot && (n === 1 || p.view === this.view)); return l.length ? l : [g.player] }
  private get hud(): Hud { return this.g.render.rigs.length > 1 ? this.who[0].hud : this.g.hud }
  frame(dt: number) {
    const { g, who } = this, G = who.map((p) => g.guide.shown(p)).find(Boolean); if (G !== this.guide) this.change(G)
    if (!G) return; const me = (who.find((p) => p.entity?.alive) ?? who[0]).entity, mine = me && root(me)
    if ((this.wait -= dt) <= 0) { this.wait = G.asks ? 0 : 0.12; this.choose(G, mine) } const to = this.to, { look } = this; if (!look) return
    // What one steers or carries oneself needs no sign.
    const own = to instanceof Entity && mine && root(to) === mine, off = !to || own || g.over || this.bare || !!(g as any).filming || G.quest && this.hud.rests && g.ui.grave /* in dark pictures it rests with its goal, else only the sign does */, spot = to && (to instanceof Entity ? to.drawnAt : to); if (spot) this.at.copy(spot)
    const r = to ? G.reach(to) : 1, from = mine?.drawnAt, d = from && to ? Math.hypot(this.at.x - from.x, this.at.z - from.z) : Infinity, there = d < r && Math.abs(this.at.y - from!.y) < 3.5
    this.k = off ? damp(this.k, 0, 12, dt) : damp(this.k, there ? 0.3 : 1, 6, dt); look.k.value = this.k; if (!to || this.k < 0.01) { this.way = []; look.lay([]); return }
    const thing = to instanceof Entity, high = thing ? tallness(to) + 0.35 : 0; look.foot.copy(this.at).y += high; look.r.value = thing ? 0.4 : clamp(r * 0.24, 0.55, 1.3); look.tall.value = thing ? 5 : 8; look.beam = G.o.beam ?? g.render.lookName !== 'horror'
    const drives = mine instanceof Vehicle && !mine.flies && mine.kind !== 'boat', route = !off && !there && from && !(mine as any)?.flies && (G.o.route ?? (drives && g.roads.any(3)))
    // Where portals are the way may lead through one, and then the sign stands there, with or without arrows on the ground.
    const doors = !!from && !!g.physics.gates?.all.some((x) => x.open && x.walk); if (!doors) this.via = undefined; if (!route) { this.way = []; this.arrows.length = 0 } if ((route || doors) && (this.ask -= dt) <= 0) { const t = performance.now(); this.find(mine!, to, d, drives); if (!route) { this.way = []; this.arrows.length = 0 } this.ask = Math.min(3, 0.4 + (performance.now() - t) / 8) }
    // Where the ring lies: on the ground below whatever it is, unless somebody carries that.
    const all = this.set; all.length = 0; if (!(thing && to.parent) && (thing || !(mine as any)?.flies)) all.push(this.ring(r)); const K = this.drives ? ROAD : FOOT
    for (const a of this.arrows) { const x = a.x - from!.x, z = a.z - from!.z, e = Math.hypot(x, z); a.k = x * a.dx + z * a.dz < 0 && e < 14 ? 0 : 0.95 * smooth(K.from, K.from + K.gap, e) * smooth(K.to, K.to * 0.6, e); if (a.k > 0.02) all.push(a) } look.lay(all)
  }
  private round: GroundMark = { x: 0, y: 0, z: 0, deep: 0.7, dx: 0, dz: 1, w: 1, l: 1, kind: 1, k: 0.9, run: 0, rise: 0 }
  private ring(r: number): GroundMark { const m = this.round, a = this.at; if (m.x !== a.x || m.z !== a.z || m.w !== r) { const y = this.g.physics.ground(a.x, a.z, a.y + 0.6)?.y; m.x = a.x; m.y = y !== undefined && a.y - y < 6 ? y : a.y; m.z = a.z; m.w = m.l = r; m.deep = 0.5 + r * 0.12 } return m }
  /** Of several the nearest; the one shown now stays until another one is clearly nearer. */
  private choose(G: Guide, mine?: Entity) {
    const p = mine && spotOf(mine), was = this.to, same = (x: Entity | Vector3) => x === was || x instanceof Vector3 && was instanceof Vector3 && x.distanceToSquared(was) < 4; let best: Entity | Vector3 | undefined, least = Infinity, then: Beyond | undefined
    for (const x of G.all) { const off = p && folded(this.g, spotOf(x), p), to = off?.at ?? x, q = spotOf(to), d = p ? (Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) * 1.5) * (same(to) ? 0.85 : 1) : 0; if (d < least) { least = d; best = to; then = off?.by } }
    if (then !== this.then) { this.then = then; if (this.sign) this.raise(G) } if (best && same(best)) { if (best instanceof Vector3) (was as Vector3).copy(best); return } this.to = best; this.ask = 0; this.k = Math.min(this.k, 0.3)
  }
  private change(G?: Guide) {
    this.guide = G; this.sign?.remove(); this.sign = undefined; this.to = undefined; this.wait = this.ask = 0; this.way = []; this.arrows.length = 0; if (!G) { this.look?.remove(); this.look = undefined; this.k = 0; return }
    const { g } = this, { o } = G; this.look ??= new GuideLook(g.render.pipeline.late); this.k = 0; const c = toColor(o.color ?? g.ui.current.accent, this.look.color); c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, 0.05)) /* light of a dark colour shines all the same */; if (g.attract?.now) return // a clip shows the place, but no signs
    this.choose(G, this.who[0].entity && root(this.who[0].entity)); this.raise(G)
  }
  /** Puts up its sign. Over somebody it stands above the head, at a place in the column until one is there. */
  private raise(G: Guide) {
    const { o } = G, self = this, { then } = this, sign = { icon: then === 'time' ? 'hourglass' : o.icon ?? 'flag', color: o.color, label: then === 'time' ? t`Another time` /* below the sign of a goal that lies in this place, but in the past or the future, max 18 */ : then === 'down' ? t`Down here` /* below the sign of a goal that lies under this hatch, max 18 */ : then === 'up' ? t`Up here` /* below the sign of a goal that lies above this ladder, max 18 */ : o.label, distance: true, get height() { return self.via ? 0 : self.to instanceof Entity ? undefined : 2.2 }, get near() { return self.to instanceof Vector3 && !self.then ? G.reach(self.to) : 0 } }; if (G.quest) SIGNS.add(sign)
    this.sign?.remove(); this.sign = this.hud.marker(() => self.hidden ? undefined : self.via ?? self.to, sign)
  }
  /** Is it what the player steers himself? */ private get hidden() { const e = this.who[0].entity; return this.to instanceof Entity && !!e && root(this.to) === root(e) }
  /** Finds the way, and lays arrows along it. They count from its end, so that they stay where they are while one goes along. */
  private find(me: Entity, to: Entity | Vector3, d: number, drives: boolean) {
    const { g } = this, a = me.pos, b = spotOf(to); this.arrows.length = 0; this.drives = drives; const road = drives || d > 90 ? g.roads.route(a, b, { wide: drives ? 3 : 0, ...(drives ? { yaw: me.yaw } : {}) }) : undefined
    const { gates } = g.physics, doors = !!gates?.all.length, go = (o?: NavPathOptions) => g.nav.path(a, to, { as: me, ...o }), K = drives ? ROAD : FOOT
    // Who falls out of a hatch may land on a bed, and steps down from that: a way like this counts where there is no other.
    const way = this.way = road ?? (drives || d > 160 ? [] : (doors ? go() ?? go({ drop: 3 }) : undefined) ?? go({ partial: true }) ?? [])
    if (doors) { this.via = undefined; for (let i = 1; i < way.length && !this.via; i++) { const x = gates!.all.find((x) => x.open && ends(way[i - 1], x) && ends(way[i], x.other)); if (x) { this.via = x.at; way.length = i } } if (!way.length) this.via = gates!.shorter(a, b)?.at } if (way.length < 2) return
    const far = [0]; for (let i = 1; i < way.length; i++) far.push(far[i - 1] + way[i].distanceTo(way[i - 1])); const all = far[far.length - 1]; let i = 1
    const at = (s: number, out: Vector3) => { let k = i; while (k > 1 && far[k - 1] > s) k--; while (k < way.length - 1 && far[k] < s) k++; return out.lerpVectors(way[k - 1], way[k], clamp((s - far[k - 1]) / Math.max(1e-6, far[k] - far[k - 1]))) }
    for (let s = all % K.gap + (all % K.gap < K.from * 0.5 ? K.gap : 0), n = 0; s < Math.min(all - (this.guide?.reach(to) ?? 1) - K.l, K.to) && n < 16; s += K.gap, n++) {
      while (i < way.length - 1 && far[i] < s) i++; const p = at(s, new Vector3()), q = at(Math.min(all, s + K.gap * 0.4), _v), o = at(Math.max(0, s - K.gap * 0.4), _w), dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz); if (l < 0.05) continue
      const h = g.physics.ground(p.x, p.z, p.y + 1.6), y = h && Math.abs(h.y - p.y) < 1.6 ? h.y : p.y, rise = h && h.normal.y > 0.5 ? -(h.normal.x * dx + h.normal.z * dz) / l / h.normal.y : (q.y - o.y) / l
      this.arrows.push({ x: p.x, y, z: p.z, deep: drives ? 0.6 : 0.4, dx: dx / l, dz: dz / l, w: K.w, l: K.l, kind: 0, k: 0, run: (all - s) / K.gap, rise })
    }
  }
  show(on: boolean) { this.look?.show(on) }
  end() { this.change(undefined) }
}

/** on: the oldest first. The newest of those for a player leads them; when it goes the one before it does again. */
interface Slots { on: Guide[]; leads: Lead[]; /** Marks that players have set on the map: only for looks, so the rules never hear of them. */ mine: Map<Player, Guide> }
const states = new WeakMap<Game, Slots>(), slots = (g: Game): Slots => { let s = states.get(g); if (!s) states.set(g, s = { on: [], leads: [], mine: new Map() }); return s }
const leadsOf = (g: Game) => slots(g).leads
/** @internal Those that the game has set itself. */
export const guides = (g: Game): Guide[] => slots(g).on.filter((x) => x.alive && !x.quest)
/** A mark goes once its player is there: on foot, or past it at the wheel or in the air. */
const arrived = (p: Player, x: Guide) => { const e = p.entity as (Entity & { flies?: boolean }) | undefined; return !!e && x.far(p) < (e instanceof Vehicle ? e.flies ? 60 : 16 : 6) }
/** The same thing, or the same place written anew. */
const alike = (a: unknown, b: unknown): boolean => a === b || (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => alike(x, b[i])) : a instanceof Vector3 && b instanceof Vector3 && a.equals(b))

export interface GuideCall {
  (target: null): undefined
  (target: GuideTarget, o?: GuideOptions): Guide
  /** The guide that leads the player at this device just now. */ readonly now: Guide | undefined
  /** The one that leads some player. */ of(p: Player): Guide | undefined
  /** @internal what a player sees: a mark of their own first */ shown(p: Player): Guide | undefined
  /** @internal a mark of a player's own, from the map; null takes it away */ mark(at: Vector3 | null, p: Player): void
  /** @internal */ marked(p: Player): Vector3 | undefined
  /** @internal one that belongs to a goal */ goal(target: GuideTarget, o: GuideOptions): Guide
}
declare module '../game' {
  interface Game {
    /**
     * Shows players where to go: a column of light over the place, a sign that waits at the edge of the screen, a mark on the map, with { route: true } arrows on the ground. g.guide(van), g.guide([40, 12]), g.guide('crate') for the nearest one, g.guide(() => next).
     * There is one at a time: a new one takes the place of the old, g.guide(null) takes it away. It follows what moves and goes with whoever dies. g.hud.goal('…', { at: van }) does it by itself, and leads there again when yours is gone.
     */
    guide: GuideCall
  }
}
export const guidePlugin: Plugin = {
  name: 'guide', order: 78, // after the camera, before the display
  install(g) {
    const lead = (target: GuideTarget | null, o: GuideOptions = {}, quest = false): Guide | undefined => {
      const S = slots(g); check(o, 'GuideOptions', 'g.guide'); if (o.r !== undefined && !(o.r > 0)) fail(`g.guide(): r is ${o.r}.`, 'Give metres above 0: so near one is there.')
      const old = S.on.filter((x) => x.alive && x.quest === quest && (!o.player || x.o.player === o.player)), last = old.at(-1); if (target === null) { for (const x of old) x.remove(); return }
      if (last && last.o.player === o.player && last.leads(target, o)) return last // a loop may say it on every step
      const G = new Guide(g, known(target), o, quest); if (g.demo) { G.alive = false; return G } /* nobody goes anywhere behind the title */ for (const x of old) x.remove(); S.on.push(G); return G
    }
    const of = (p: Player) => slots(g).on.filter((x) => x.alive && (!x.o.player || x.o.player === p)).at(-1), shown = (p: Player) => slots(g).mine.get(p) ?? of(p)
    const mark = (at: Vector3 | null, p: Player) => { const { mine } = slots(g); mine.delete(p); if (at) mine.set(p, new Guide(g, at, { player: p, color: '#ff5fa2', icon: 'flag', r: 12, route: g.roads.any(3) || undefined })) }
    g.guide = Object.defineProperty(Object.assign(((t: GuideTarget | null, o?: GuideOptions) => lead(t, o)) as GuideCall, { of, shown, mark, marked: (p: Player) => slots(g).mine.get(p)?.at(p) as Vector3 | undefined, goal: (t: GuideTarget, o: GuideOptions) => lead(t, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)), true)! }), 'now', { get: () => of(g.player), enumerable: true })
  },
  sceneStart(g) {
    states.delete(g); g.on('split', () => { const S = slots(g); for (const l of S.leads) l.end(); S.leads = [] })
    g.on('view', (rig: unknown) => { const i = g.render.rigs.indexOf(rig as never); for (const l of slots(g).leads) l.show(l.view === i) })
  },
  tick(g, dt) { const S = slots(g); if (!S.on.length) return; for (const x of S.on) x.tick(dt); if (S.on.some((x) => !x.alive)) S.on = S.on.filter((x) => x.alive) },
  frame(g, dt) { const S = slots(g); for (const [p, x] of S.mine) if (arrived(p, x)) { S.mine.delete(p); g.ui.sound('ui_ok') } if (!S.on.length && !S.leads.length && !S.mine.size) return; const n = g.render.rigs.length; while (S.leads.length < n) S.leads.push(new Lead(g, S.leads.length)); for (const l of S.leads) l.frame(g.paused ? 0 : dt) },
  sceneEnd(g) { for (const l of slots(g).leads) l.end(); states.delete(g) },
}
