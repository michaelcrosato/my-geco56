// The hands of a player whom the computer plays. They walk somewhere, look, jump, fight, use things, answer what the game asks and find their own way
// through it, always with the buttons a person has. Attract mode plays its clips with them, and the pilot of the tools is built on them (tools/pilot.js).
// Everything here waits only through pass(), so that the same code runs in a game and under a script that decides itself when time goes on.
// The tools bundle it by itself, so it knows the classes of the engine only as types: what it asks them is asked through g.
import type { AutopilotOptions } from '../ai/bots'
import type { Entity } from '../core/entity'
import { fail } from '../core/errors'
import type { Place } from '../core/math'
import type { Game } from '../game'
import type { Player } from '../input/input'
import type { RaceReport } from '../kit/race/pilot'
import type { Layer } from '../ui/nav'
import { builds, command, type CommandOptions, type Commanded } from './command'

export interface ExploreOptions {
  /** A scene, an event or a tag it should get to, or a test: it stops there. */
  until?: string | (() => unknown)
  /** Seconds of game time. Default 300. */
  seconds?: number
}
export interface DrivingOptions {
  /** 0..1: 0.4 is somebody's first evening, 0.75 knows the game, 1 is as good as it gets. Default 0.75. */
  skill?: number
  /** Drives for so long. Default: to the finish of the race. */
  seconds?: number
  /** Or until something is true: a test, an event of g, another scene. */
  until?: string | (() => unknown)
}
/** What one kind of enemy did to a bot that explored: how many it met and beat, seconds of fighting, health lost on both sides. */
export interface Foes { met: number; beaten: number; seconds: number; dealt: number; taken: number }
/** How it went for a bot that explored. */
export interface Explored {
  /** 'won', 'lost', 'stuck', 'time', or what it was to get to. */ end: string
  seconds: number
  /** What hurt it last, when it lost. */ killedBy?: string
  /** Where it was and why it could not go on. */ stuckAt?: string
  /** By the name of the enemy. */ foes: Record<string, Foes>
  /** Of a game with g.days: every day that it ended, what was added up on it, and the money it had left. */ days?: { name: string; did: Record<string, number>; money?: number }[]
}
/** Parts of the engine that have no public name, as far as the explorer looks at them. */
type Inside = Game & { _usable?: Use[]; _levels?(): Rooms[]; _pickers?: unknown[] }
/** A level, as far as somebody looks at it who goes about in it. */
interface Rooms { rooms: Room[]; roomAt(at: Place): Room | undefined; apart?(p: Spot, from: Spot): { over?: Spot } | undefined; twins?: { how?: { action?: string; thing?: Entity } } }
interface Spot { x: number; y: number; z: number }
interface Room { center: { x: number; y: number; z: number } }
interface Use { e: Entity; done: boolean; o: { label?: string | ((who: Entity) => string); action?: string; hold?: number; r?: number; when?(who: Entity): unknown; needs?(who: Entity): unknown }; $used?: number }
/** What it is on its way to. asked: it does what the game asks for, as long as that is the same. */
interface Goal { what: unknown; name: string; t: number; most: number; fights?: boolean; done?: boolean; bad?: string; foe?: Entity; thing?: Entity; asked?: string; arrive?(): Promise<void> }
/** What the game asks for just now: the goal of a mission or of the display, a lesson, where a guide leads. */
interface Asked { key: string; what: string; thing?: Entity; at?: Place; /** So near is there. */ r: number; /** Buttons to use, how often, or held for how long. */ acts?: string[]; times?: number; seconds?: number; play?: (g: Game, bot: Bot) => unknown }

const place = (p: { x: number; y: number; z: number }) => `(${[p.x, p.y, p.z].map((n) => +n.toFixed(2)).join(', ')})`
const isThing = (x: unknown): x is Entity => typeof x === 'object' && x !== null && 'pos' in x && 'id' in x
/** Where a place is, however it is written. */
const spot = (at: Place): { x: number; y: number; z: number } => Array.isArray(at) ? { x: at[0], y: at.length > 2 ? at[1] : 0, z: at.at(-1)! } : isThing(at) ? at.place : 'pos' in at ? at.pos as { x: number; y: number; z: number } : at
/** He has pressed for it, and his hand is still on its way: what it does comes when that is there. Asked without a word of the engine's classes, for scripts bring this file along by itself. */
export const reaches = (who: Entity, e: Entity): boolean => { const w = (who as { skills?: { by?: { b?: { work?: { e: Entity; over: boolean } } } } }).skills?.by?.b?.work; return !!w && w.e === e && !w.over }
/** What a button may be called that takes somebody to another time. */
const TIMES = /cross|time|shift|warp|travel|swi[tc]|phase|past|future|flip|blink|over/i
/** Things that lead on. */
const DOORS = ['exit', 'stairs', 'portal', 'goal', 'door_exit']

/** Plays for one player, with that player's own buttons. */
export class Bot {
  /** @internal Nobody watches: the view turns at once instead of over a moment, and menus are answered before they could be read. For tests. */ quick = false
  /** Watches cutscenes to their end instead of holding a button to skip them. */ films = false
  /** Whom it fights just now. */ foe?: Entity
  private held = new Set<string>(); private looks = 0; private song?: object
  constructor(readonly g: Game, readonly player: Player, private pass: (seconds: number) => Promise<void> = (s) => g.wait(s)) {}
  /** Whom it steers. */
  get hero(): Entity { return this.player.entity ?? fail(`${this.player.name} has no character to steer.`, 'Use g.character(…, { control: true }), or set player.entity = yourEntity.') }
  private get in(): Inside { return this.g as Inside }
  private tags() { const { entities } = this.g, names = [...new Set(entities.map((e) => e.name).filter(Boolean))]; return `Tags in use: ${[...new Set(entities.flatMap((e) => [...e.tags]))].join(', ')}.${names.length ? ` Names: ${names.slice(0, 12).join(', ')}.` : ''}` }

  // ---- buttons ----
  /** Lets some seconds of the game pass. */
  wait(seconds = 1) { return this.pass(seconds) }
  /** Lets time pass until test() is true. Fails after timeout seconds. */
  async until(test: () => unknown, timeout = 30, what = String(test)) { for (let t = 0; t < timeout; t += 0.1) { if (test()) return; await this.pass(0.1) } await this.pass(0); fail(`Waited ${timeout} s of game time, but this never happened: ${what}`, 'Give it more time, or look at what is in the way.') }
  /** Presses actions for one step: bot.press('dash'). With a number at the end it holds them for so many seconds: await bot.press('hook', 1.2). */
  press(...actions: string[]): void; press(action: string, seconds: number): Promise<void>
  press(...a: (string | number)[]): void | Promise<void> {
    const long = typeof a.at(-1) === 'number' ? a.pop() as number : 0, names = a as string[]; if (!(long > 0)) return this.player.input.set({ press: names })
    this.hold(...names); return this.pass(long).then(() => this.release(...names))
  }
  /** Holds actions down, also on the way somewhere, until release(). */
  hold(...actions: string[]) { for (const a of actions) this.held.add(a); this.player.input.set({ hold: [...this.held] }) }
  /** Lets go of these, or of everything, the stick too. */
  release(...actions: string[]) { if (actions.length) for (const a of actions) this.held.delete(a); else { this.held.clear(); this.move() } this.player.input.set({ hold: [...this.held] }) }
  /** Pushes the stick: x to the right, y forward, as the camera sees it. */
  move(x = 0, y = 0) { this.player.input.set({ move: [x, y], ...(this.turns ? {} : { yaw: this.player.camera.yaw }) }) }
  /** Does the picture turn with whoever plays? From above or from the side it stays, and so does the way the stick goes. */
  private get turns() { const { mode, o } = this.player.camera; return o.turn ?? /^(third|first|chase|free)$/.test(mode) }
  /** Jumps. Held longer it goes higher, where the game has that. */
  async jump(seconds = 0.35) { this.hold('jump'); await this.pass(seconds); this.release('jump') }
  /** Turns the view to a place, an entity, the nearest thing with a tag, or to yaw and pitch in radians. Where the camera stays as it is, from above or from the side, the hero turns there and aims at it. */
  look(to: Place | string | number, pitch?: number): Promise<void> {
    const { player: p } = this, at = typeof to === 'string' ? this.nearest(to, 'look') : to, mine = ++this.looks
    const aim = (): [number, number | undefined] => {
      if (typeof at === 'number') return [at, pitch]; const h = this.hero as Entity & { eye?: number }, q = spot(at), dx = q.x - h.pos.x, dz = q.z - h.pos.z
      return [Math.atan2(dx, dz), pitch ?? -Math.atan2(q.y + ((at as { height?: number }).height ?? 0) * 0.6 - h.pos.y - (h.eye ?? 1.6), Math.hypot(dx, dz))]
    }
    if (!this.turns) {
      const [yaw, up = 0] = aim(), I = this.g.inputs, h = p.entity; h?.face([h.pos.x + Math.sin(yaw), h.pos.y, h.pos.z + Math.cos(yaw)])
      p.input.set({ yaw, pitch: up, ...(I.usesLook && !I.usesPointer && !I.taps && typeof at !== 'number' ? { point: at } : {}) }); return Promise.resolve()
    }
    if (!this.quick && p.entity) return this.turn(aim, mine)
    const [yaw, up] = aim(), c = p.camera; c.yaw = yaw; if (up !== undefined && (pitch !== undefined || /third|first|free/.test(c.mode))) c.pitch = up; p.input.set({ yaw, ...(up !== undefined ? { pitch: up } : {}) }); return Promise.resolve()
  }
  /** As a hand does it: over a moment, until it is there or something else is asked for. */
  private async turn(aim: () => [number, number | undefined], mine: number) {
    const { g, player: p } = this, i = p.input
    for (let n = 0; n < 100 && mine === this.looks && p.entity; n++) {
      const [yaw, up = 0.05] = aim(), e = p.entity as Entity & { eye?: number }, off = yaw - i.yaw; g.autopilot(p).turnTo([e.pos.x + Math.sin(yaw) * 20, e.pos.y + (e.eye ?? 1.5) - 0.3 - Math.tan(up) * 20, e.pos.z + Math.cos(yaw) * 20], 0.12)
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) + Math.abs(up - i.pitch) < 0.04) return; await this.pass(1 / 60)
    }
  }

  // ---- errands ----
  /** A car in the streets of a city is only a place from afar; near it, it is a thing with a door. */
  private close(x: Place, o?: AutopilotOptions): Place | Entity | Promise<Place | Entity> { const { g } = this, e = isThing(x) ? x : g._stands?.(x); return e || !('lane' in x) ? e ?? x /* at once: whoever asks right away whether it has something to do sees it go */ : this.goTo(spot(x), { ...o, near: 14 }).then(() => g._stands?.(x) ?? x) }
  /** The nearest thing with a tag, or somebody by the name that players read. */
  private nearest(tag: string, who: string): Entity {
    const { g, hero } = this, called = () => g.entities.filter((e) => e.name === tag && e.alive && e !== hero).sort((a, b) => a.dist(hero) - b.dist(hero))[0]
    return g.nearest(hero.pos, tag, Infinity, this.player.entity) ?? called() ?? fail(`${who}('${tag}'): nothing has that tag or name.`, this.tags())
  }
  /** The level in which a place lies at another time than whoever is played, where rooms are there at two of them. */
  private elsewhere(at: Place): Rooms | undefined { const p = spot(at), h = this.player.entity; return h && this.in._levels?.().find((l) => l.apart?.(p, h.place)) }
  /** Goes over to the time in which a place is, the way the game has a person do it: with its button, or with the thing that did it before. */
  private async over(at: Place) {
    const { g } = this, l = this.elsewhere(at); if (!l) return; const { over } = l.apart!(spot(at), this.hero.place)!, how = l.twins?.how, there = () => this.elsewhere(at) !== l; if (how?.thing?.alive) { await this.use(how.thing); await this.pass(0.4); if (there()) return }
    if (over && Math.hypot(over.x - this.hero.place.x, over.z - this.hero.place.z) > 0.8) await this.walk(over as Place, {})
    for (const a of how?.action ? [how.action] : g.inputs.actions.filter((a) => TIMES.test(a.name) || TIMES.test(a.label ?? '')).map((a) => a.name)) { this.press(a); await this.pass(0.3); if (there()) return }
    fail('It is at another time of this level, and nobody has shown yet how one gets there.', "level.cross(hero) takes somebody over. Do in the script once what a player does for that, such as t.press('cross'), and it finds the way from then on.")
  }
  /** Walks, drives or flies to a place, an entity or the nearest thing with a tag, around what is in the way, also to the other time of a room that is there twice. Fails with the reason when there is no way. */
  async goTo(to: Place | string, o: AutopilotOptions = {}) {
    const near = typeof to === 'string' ? this.nearest(to, 'goTo') : this.close(to, o), at = near instanceof Promise ? await near : near; if (this.elsewhere(at)) await this.over(at); await this.walk(at, o, typeof to === 'string' ? to : undefined)
  }
  private async walk(at: Place, o: AutopilotOptions, name?: string) {
    const { g, player } = this; let done = false, bad: unknown; this.looks++
    g.autopilot(player).goTo(at, o).then(() => { done = true }, (e) => { bad = e }); if (this.held.size) this.hold() // what it holds it goes on holding: sprint
    await this.until(() => { if (bad) throw bad; return done }, o.timeout ?? 60, `reach ${name ?? (Array.isArray(at) ? `(${at.join(', ')})` : 'pos' in at ? (at as Entity).label ?? place(at.pos) : place(at))}`); this.move(0, 0)
  }
  /** Fights somebody, or the nearest one with a tag that can be reached. True once they are beaten, false when the hero died first. Fails at once with the reason when nobody can be reached. */
  async fight(who: Entity | string = 'enemy', o: AutopilotOptions = {}): Promise<boolean> {
    const { g, player } = this, a = g.autopilot(player), h = this.hero, foe = typeof who === 'string' ? a.reach(who) ?? this.nearest(who, 'fight') : who, from = g.time; let done = false, bad: unknown; this.looks++; this.foe = foe
    a.attack(foe, o).then(() => { done = true }, (e) => { bad = e }); const over = () => done || !foe.alive || !h.alive || g.over || g.time < from
    try { await this.until(() => { if (over()) return true; if (bad) throw bad }, o.timeout ?? 60, `beat ${foe.label}, which has ${Math.ceil(foe.hp)} of ${foe.maxHp} health left`) } finally { this.foe = undefined; if (h.alive) a.stop(); this.release(); this.move(0, 0) } return !foe.alive
  }
  /** What g.use offers at a place, or right beside it. */ private offered(at: Place): Entity | undefined { const p = spot(at), far = ({ e }: Use) => Math.hypot(e.place.x - p.x, (e.place.y - p.y) * 0.5, e.place.z - p.z); return (this.in._usable ?? []).filter((u) => u.e !== this.player.entity && u.e.alive && !u.done && far(u) < 2).sort((a, b) => far(a) - far(b))[0]?.e }
  /** What the button says of a thing. */ private word({ o: { label } }: Use) { return typeof label === 'function' ? label(this.hero) : label ?? 'Use' }
  /** Goes up to a thing, or the nearest one with a tag, looks at it and uses it. What takes a while is held that long. Fails with the reason when the hand gets hold of something else. */
  async use(what: Entity | Place | string, action = 'interact') {
    const near = typeof what === 'string' ? this.nearest(what, 'use') : await this.close(what), { data } = this.player, e = isThing(near) ? near : this.offered(near) ?? fail(`use(): within two metres of ${place(spot(near))} nothing can be used.`, 'Give it the place that g.use([x, y, z], …) was given, the thing itself, or its tag. A car of a city can be used where take is on: g.city({ take: true }).'); const said = typeof what === 'string' ? `'${what}'` : e.label; await this.goTo(e, { near: 1.4 }); await this.look(e)
    const can = this.in._usable?.some((x) => x.e === e && !x.done && (!x.o.when || x.o.when(this.hero))), held = (): Use | undefined => { const l = [data.$use, ...(data.$also ?? []).map((o: { u: Use }) => o.u)].filter((u) => u?.e === e); return l.find((u) => (u.o.action ?? 'interact') === action) ?? l[0] ?? data.$use }; data.$want = e // of two things side by side it takes this one
    try {
      if (can) for (let i = 0; held()?.e !== e; i++) { if (i > 15) { const other = held(); fail(`use(${said}): the hand does not reach it${other?.e ? `, but "${this.word(other)}" of ${other.e.label}` : ` from ${this.hero.dist(e).toFixed(1)} m away`}.`, `${other?.e ? 'Give it more room' : 'Look whether a wall or its height is in the way'}, or let it be used from further away: g.use(…, { r: 3 }).`) } await this.pass(1 / 60) }
      const o = can ? held()?.o : undefined, act = o?.action ?? action; if (o?.hold) { await this.pass(0.1); this.hold(act); await this.pass(o.hold + 0.4); this.release(act) } else this.press(act); await this.pass(0.3); for (let i = 0; i < 24 && reaches(this.hero, e); i++) await this.pass(0.05)
    } finally { data.$want = undefined }
  }

  /**
   * Uses one of g.abilities with its button: aims at somebody, a place or the nearest thing with a tag, winds it up so far, 0 to 1, and lets go. Without a place it goes where the mark goes by
   * itself. Fails with the reason when it cannot be used, or not there.
   */
  async cast(name: string, at?: Entity | Place | string, power = 1) {
    const { g, player: p } = this, i = p.input, all = g.abilities.of(p), a = all[name] ?? fail(`cast('${name}'): ${p.name} has no ability of that name.`, `${Object.keys(all).length ? `There are: ${Object.keys(all).join(', ')}` : 'Give some with g.abilities(hero, { … })'}.`), { aim, charge = 0 } = a.o
    if (!a.ready) fail(`cast('${name}'): it is not ready${a.left > 0 ? `, but in ${a.left.toFixed(1)} s` : typeof a.may === 'string' ? `: ${a.may}` : ''}.`, `await t.until(() => g.abilities.of(g.player).${name}.ready)`)
    const to = typeof at !== 'string' ? at : p.entity ? this.nearest(at, 'cast') : g.all(at)[0] ?? fail(`cast('${name}', '${at}'): nothing has that tag.`, this.tags()), uses = a.uses, hold = Math.max(aim ? 0.35 : 0, charge * power); if (!hold) this.press(name)
    else { this.hold(name); for (let t = 0; t < hold; t += 0.1) { if (to) i.set({ point: to }); await this.pass(Math.min(0.1, hold - t)) } if (to) i.set({ point: to }); this.release(name) }
    await this.pass(0.05); if (to) i.set({ point: null }); if (a.uses === uses) fail(`cast('${name}'): nothing came of it.`, `${a.why ? `It cannot go there: ${a.why}. ` : ''}Aim at a place that the ability reaches and its valid() allows, and see that nobody stuns ${p.entity?.label ?? p.name} meanwhile.`)
  }

  /** Throws the hook of g.hook at something in reach, by its tag, its name or itself. hold: so many seconds the button stays down, to swing on a ring. Waits until the hook is home again, and fails with the reason when it would not catch it. */
  async hook(at: Entity | string, hold = 0) {
    const { g, hero } = this, e = typeof at === 'string' ? this.nearest(at, 'hook') : at, h = g.hook.of(hero) ?? fail(`hook(): ${hero.label} has none.`, 'Give one: g.hook(hero).'), far = e.dist(hero, true); await this.look(e)
    for (let i = 0; h.target !== e || !h.ready; i++) { if (i > 40) fail(`hook(${typeof at === 'string' ? `'${at}'` : e.label}): it does not get there: ${!h.on ? 'hook.on is false' : far > h.reach + 1 ? `it is ${far.toFixed(1)} m away, and the hook flies ${h.reach}` : h.target && h.target !== e ? `${h.target.label} is nearer to where it aims` : 'something is in the way, or neither posts nor pulls has its tag'}.`, 'Go nearer first: await t.goTo(…). What it would catch is g.hook.of(t.hero).target.'); await this.pass(1 / 60) }
    const n = h.throws; if (hold) this.hold(h.action); else this.press(h.action); await this.until(() => h.throws > n, 1, 'the hook flies'); if (hold) { await this.pass(hold); this.release(h.action) } await this.until(() => !h.doing || !hero.alive, 8, 'the hook is home again')
  }

  /**
   * Goes a race to its end, whatever one races with, or drives a vehicle along its track without a race, as well as somebody of that skill: bot.drive({ skill: 0.4 }). To the finish, for some seconds, or until something is true.
   * Gives how the race went: the place, near (the share of it with somebody within 30 m), swaps, hits and more.
   */
  async drive(o: DrivingOptions = {}): Promise<RaceReport | undefined> {
    const odd = Object.keys(o).find((k) => !['skill', 'seconds', 'until'].includes(k)); if (odd) fail(`drive() has no option "${odd}": it takes skill (0 to 1), seconds and until (a scene, an event or a test).`, 'Example: drive({ skill: 0.4 }).')
    const { g, player } = this, { skill, seconds, until } = o, race = g.race.now, v = this.hero as Entity & { track?: unknown; controls?: unknown }, start = g.sceneName; if (!race?.of(player) && (!v.controls || !v.track)) fail(`drive(): ${v.label} is in no race and on no track.`, 'Everywhere else goTo(place) goes there.')
    if (!race && seconds === undefined && until === undefined) fail('drive(): this game has no g.race, so nobody knows when it is over.', 'Say how long: drive({ seconds: 20 }).')
    const me = race?.of(player), pilot = g.race.drive(skill === undefined ? {} : { skill }, player), over = () => me?.done || g.over || g.sceneName !== start || (typeof until === 'function' ? until() : heard); let heard = false; if (typeof until === 'string') g.on(until, () => { heard = true })
    try { for (let t = 0; !over() && !(seconds !== undefined && t >= seconds - 1e-6); t += 0.1) { if (t > 600) fail(`drive(): not home after ten minutes: lap ${me?.lap} of ${race?.laps}, place ${me?.place}.`, 'Look at where it hangs: shot().'); await this.pass(0.1) } } finally { if (seconds === undefined || me?.done) pilot.rest() }
    return pilot.report && { ...pilot.report }
  }

  // ---- by itself ----
  /** What the game says is to be done next, and where. Of several things the nearest that was not tried in vain. */
  private asks(tried: (x: unknown) => number): Asked | undefined {
    const { g, player } = this, h = this.hero, say = (t: string) => t.replace(/\*/g, ''), what = (x?: Entity | Place): Pick<Asked, 'thing' | 'at'> => x === undefined ? {} : isThing(x) ? { thing: x, at: x } : { at: x }
    // A place that moves a little is still the same one.
    const named = (x?: Entity | Place) => { if (x === undefined) return ''; if (isThing(x)) return `#${x.id}`; const v = spot(x); return `${Math.round(v.x / 4)}, ${Math.round(v.z / 4)}` }
    const l = g.lessons.of(player), guide = g.guide.of(player), to = guide?.at(player); if (l) return { key: `lesson ${l.say}`, what: say(l.say), ...what(l.acts.length ? undefined : to), r: to ? guide!.reach(to) : 1.4, acts: l.acts, times: l.times, seconds: l.seconds, play: l.play }
    const w = player.hud.wanted ?? g.hud.wanted; if (w) {
      const x = w.things.map((x) => ({ x, d: h.dist(x) + tried(`goal ${w.text} ${named(x)}`) * 500 })).sort((a, b) => a.d - b.d)[0]?.x; if (x !== undefined || w.o.play) return { key: `goal ${w.text} ${named(x)}`, what: say(w.text), ...what(x), r: w.o.r ?? 1.6, play: w.o.play }
    }
    return to && { key: `guide ${named(to)}`, what: 'where the guide leads', ...what(to), r: guide!.reach(to) }
  }
  /** Sets out to do that: goes there on foot or at the wheel, and fights, takes or uses what it is about. count: how much of its patience that has cost, 4 is all of it. */
  private errand(ask: Asked, use: Use[], rival: (e: Entity) => boolean, count: (n: number) => void): Goal {
    const { g, player } = this, h = this.hero as Entity & { rider?: Entity; speed?: number; drive?: unknown }, a = g.autopilot(player), { thing, at, r } = ask, wheel = typeof h.drive === 'function', seated = wheel && !!h.rider
    const q: Goal = { what: ask.key, asked: ask.key, name: ask.what, t: 0, most: 60, fights: true }, ends = [() => { q.done = true }, (e: Error) => { q.done = true; q.bad = e?.message ?? String(e) }] as const, go = (how: () => unknown, most: number, cost: number) => { q.most = most; q.arrive = async () => { count(cost) }; void (async () => how())().then(...ends); return q }
    if (at !== undefined && this.elsewhere(at)) return go(() => this.over(at), 45, 0.4)
    if (ask.play) return go(() => ask.play!(g, this), 120, 1); if (ask.acts?.length) return go(() => this.practise(ask.acts!, ask.times, ask.seconds), 60, 0.5); if (at === undefined) return go(() => {}, 1, 1)
    if (thing && rival(thing)) { q.foe = this.foe = thing; q.most = 90; a.attack(thing, { timeout: 100 }).then(...ends); return q }
    const u = thing && use.find((x) => x.e === thing && !x.done && (!x.o.when || x.o.when(h.rider ?? h))), far = h.dist(at), alight = async () => { this.press('interact'); await this.pass(0.8) }; if (u && seated && far < 9) return go(alight, 5, 0.3) // one uses things on foot
    const near = u ? seated ? 6 : Math.min(1.5, (u.o.r ?? 2.2) * 0.7) : thing && (thing.is('pickup') || thing.data.pickup) ? 0.15 : thing ? Math.max(1.2, r * 0.7) : Math.max(0.5, r * 0.55); q.thing = thing; q.most = 25 + far * (wheel ? 0.35 : 0.6); a.goTo(at, { near, fight: !wheel, timeout: q.most + 5 }).then(...ends)
    q.arrive = async () => {
      if (wheel) { const stop = ['brake', 'drift'].find((x) => g.inputs.index.has(x)); for (let i = 0; i < 12 && Math.abs(h.speed ?? 0) > 1; i++) { if (stop) this.hold(stop); this.move(0, 0); await this.pass(0.1) } this.release() } if (u && seated) return
      if (u) { await this.look(thing); await this.handle(u); await this.pass(0.6); count(1); return }
      // It is there, and the game still asks for it: that may take a while, or has to be done on foot.
      for (let t = 0; t < 2 && this.asks(() => 0)?.key === ask.key; t += 0.2) await this.pass(0.2); count(0.3); if (this.satAt !== ask.key) { this.satAt = ask.key; this.sat = 0 } if (seated && ++this.sat > 2) { this.sat = 0; await alight() }
    }; return q
  }
  /** How often it has sat in a car at a place, and nothing came of it. */ private sat = 0; private satAt = ''
  /** Presses what uses a thing, or holds it as long as that takes. */
  private async handle(u: Use) { const act = u.o.action ?? 'interact'; if (u.o.hold) { this.hold(act); await this.pass(u.o.hold + 0.3); this.release(act) } else { this.press(act); await this.pass(0.25) } }
  /** Uses buttons as a lesson asks for it: so many times, or held for so long. */
  private async practise(acts: string[], times = 1, seconds?: number) {
    for (const x of acts) {
      if (!seconds && x !== 'move' && x !== 'look') { for (let i = 0; i < times; i++) { this.press(x); await this.pass(0.5) } continue }
      if (x === 'look') await this.look(this.player.input.yaw + 0.8); else { if (x !== 'move') this.hold(x); if (this.g.inputs.usesMove) this.move(0, 1) } await this.pass((seconds ?? 0.4) + 0.15); this.release(); this.move(0, 0)
    } await this.pass(0.8)
  }
  /**
   * Plays the mission that is on, or the one of this name as soon as it begins, to its end: await bot.mission('Night delivery'). True when it was done, false when it failed: g.missions tells why. Stops with the reason when it does not know how to go on.
   * It goes where the goals lead, and fights, takes and uses what they are about. What it cannot know a goal tells it: m.goal('Ring three times', { at: bell, play: (g, bot) => … }).
   */
  async mission(name?: string, seconds = 300): Promise<boolean> {
    const { g } = this, find = () => name === undefined ? g.missions.now : g.missions.list.find((r) => r.name === name); await this.until(find, 10, name === undefined ? 'a mission begins' : `the mission "${name}" begins${g.missions.list.length ? `; "${g.missions.list.map((r) => r.name).join('", "')}" is on` : ''}`)
    const run = find()!; run.follow(); const r = await this.explore({ until: () => run.over || run.asking, seconds })
    // Whether to try again is asked of a person: a test wants to know how it went.
    if (run.asking) { const no = () => g.ui.nav.top?.el.querySelector<HTMLElement>('[data-id="leave"]'); await this.until(() => run.over || no(), 6, 'it asks whether to try again'); no()?.click(); await this.until(() => run.over, 4, 'the mission is given up') }
    if (!run.over) fail(`The computer could not finish the mission "${run.name}"${'stuckAt' in r && r.stuckAt ? `: ${r.stuckAt}` : r.end === 'time' ? ` within ${seconds} seconds` : ` (${r.end})`}.`, "Say in the goal where it is, { at: … } or { of: … }, or how it is done: { play: (g, bot) => bot.press('ring') }.")
    return run.won
  }
  private asked = new Map<string, number>()
  /** Answers whatever has the buttons just now: reads on, opens a lock, chooses something new each time, and leaves a menu it has seen often enough. False when nothing asks. */
  answer(): boolean {
    const { nav } = this.g.ui, l = nav.top as Layer & { solve?(): void } | undefined; if (!l || l.loose && !l.ears) return false; if (l.ears) l.ears(); else if (l.solve) l.solve() /* a code: whoever plays has read it */; else {
      const key = (l.el.textContent ?? '').slice(0, 60), n = this.asked.get(key) ?? 0, items = [...l.el.querySelectorAll<HTMLElement>('[data-f]')].filter((x) => !x.classList.contains('ui-off') && x.getClientRects().length); this.asked.set(key, n + 1)
      if (n < 3 && items.length) items[n % items.length].click(); else nav.press('back', { hand: nav.hand, id: 'keys' }); if (n > 12) items.at(-1)?.click()
    } return true
  }
  /** @internal Is this a game of building and choosing on a board, with nobody to walk about? */
  get builds() { return builds(this.g) }
  /** Plays a game of building seen from above: a tower defence, a town. explore() does this by itself where there is nobody to steer. */
  command(o: CommandOptions = {}): Promise<Commanded> { return command(this, o) }
  /**
   * Plays with sense: fights whom it can reach, takes what lies about, uses each thing once, answers menus, visits the rooms, looks for the way on. Stops when the round is over, when nothing is left to do, or when it got where it should.
   */
  async explore(o: ExploreOptions = {}): Promise<Explored | Commanded> {
    const odd = Object.keys(o).find((k) => k !== 'until' && k !== 'seconds'); if (odd) fail(`explore() has no option "${odd}": it takes until (a scene, an event, a tag or a test) and seconds.`, "Example: explore({ until: 'boss', seconds: 120 }).")
    if (!this.player.entity && this.builds) return this.command(o)
    const { until, seconds: most = 300 } = o, { g, player } = this, STEP = 0.2, start = g.sceneName, foes: Record<string, Foes> = {}, met = new Set<Entity>()
    let spent = 0, was = Infinity, heard = false, lastHit: string | undefined, days: NonNullable<Explored['days']> = [], dead = 0, goal: Goal | null = null, seen = new Set<unknown>(), tries = new Map<unknown, number>(), dull = 0, idle = 0, round = 0, news = 0, skips = ''; this.asked.clear()
    const kind = (e: Entity): string => e.name || e.data?.kind || (e as { modelName?: string }).modelName || [...e.tags].find((x) => x !== 'enemy') || [...e.tags][0] || 'something', row = (e: Entity) => { const r = foes[kind(e)] ??= { met: 0, beaten: 0, seconds: 0, dealt: 0, taken: 0 }; if (!met.has(e)) { met.add(e); r.met++ } return r }
    const mine = (e?: Entity) => !!e && g.players.some((p) => p.entity === e), rival = (e: Entity) => e.alive && e.maxHp > 0 && !mine(e) && (e.is('enemy') || !!e.team && e.team !== (player.entity?.team ?? 'heroes') && !e.is('neutral'))
    // Listeners end with their scene: in the next one it begins to listen, and to look about, anew.
    const listen = () => {
      seen = new Set(); tries = new Map(); goal = null; round = 0; g.on('morning', () => { tries = new Map(); for (const u of this.in._usable ?? []) u.$used = 0 }) // a new day: the shop is open again
      g.on('evening', (_: number, D: { tally: NonNullable<Explored['days']>[number] }) => { days.push(D.tally) })
      g.on('hurt', (e: Entity, i: { from?: Entity; kind?: string; amount: number }) => { if (mine(e)) { lastHit = i.from ? kind(i.from) : i.kind || 'the world'; if (i.from && !mine(i.from)) row(i.from).taken += i.amount } else if (rival(e) || met.has(e)) row(e).dealt += i.amount })
      g.on('death', (e: Entity) => { if (met.has(e)) { row(e).beaten++; news++ } }); if (typeof until === 'string') g.on(until, () => { heard = true })
    }
    const out = (end: string, more: Partial<Explored> = {}): Explored => { if (player.entity) g.autopilot(player).stop(); g.race.now?.pilots.get(player)?.rest(); player.entity?.data.runner?.drive(false); this.foe = undefined; this.release(); for (const r of Object.values(foes)) for (const k in r) r[k as keyof Foes] = Math.round(r[k as keyof Foes] * 10) / 10; return { end, seconds: Math.round(spent), ...more, foes, ...(days.length && { days }) } }
    for (;;) {
      if (g.time < was - 0.001) listen(); was = g.time; const h = player.entity as Entity & { hiding?: unknown; gun?: unknown; height?: number } | undefined
      if (g.over) return g.won ? out('won') : out('lost', { killedBy: lastHit })
      if (until && (typeof until === 'function' ? until() : heard || g.sceneName === until && start !== until || !!h && g.all(until).some((e) => e !== h && e.dist(h) < 2))) return out(typeof until === 'function' ? 'until' : until)
      if (spent >= most) return out('time', { stuckAt: goal?.name })
      await this.pass(STEP); spent += STEP
      // Menus and conversations: something new each time, and out again after a while. Where somebody watches, attract mode answers, once they could be read.
      if (g.ui?.busy) { goal = null; if (this.quick) this.answer(); await this.pass(0.1); spent += 0.1; continue }
      if (h?.data.runner) { const w = h.data.runner; if (!w.pilot) w.drive(0.85); continue } // whoever runs by himself only steps aside, jumps and ducks
      const race = h?.data.racer && g.race.now; if (race) { if (!h.data.racer.done && !race.pilots.get(player)?.on) g.race.drive({}, player); continue } // a race is driven
      const R = g.rhythm?.now; if (R && !g.demo) { if (this.song !== R) { this.song = R; R.tracks.forEach((_, i) => { if (!g.players[i]?.bot) R.play(0.85, i) }) } continue } // a song is played through by somebody who is good, not perfect
      if (skips && !g.filming) { this.release(skips); skips = '' }
      if (g.filming || !h) { if (g.filming && !this.films && !skips) this.hold(skips = g.inputs.index.has('interact') ? 'interact' : g.inputs.actions[0]?.name ?? ''); if ((dead += STEP) > 60) return out('stuck', { stuckAt: h ? 'a cutscene that does not end' : 'the player has no character' }); continue }
      if (h.hiding) { this.press('interact'); await this.pass(1.2); spent += 1.2; continue }
      if (!h.alive) { goal = null; if ((dead += STEP) > 12) return out('stuck', { killedBy: lastHit, stuckAt: `${h.label} died, but the round goes on and nobody comes back` }); continue } dead = 0
      const a = g.autopilot(player), near = (e: { pos: { y: number }; dist(to: Entity): number }) => e.dist(h) + Math.abs(e.pos.y - h.pos.y) * 2, tried = (x: unknown) => tries.get(x) ?? 0, L = this.in._levels?.() ?? [], use = this.in._usable ?? [], wheel = typeof (h as { drive?: unknown }).drive === 'function', arms = !!h.gun || g.inputs.index.has('attack')
      for (const e of g.entities) if (rival(e) && !met.has(e) && near(e) < 11 && g.physics.clear([h.pos.x, h.pos.y + 1.4, h.pos.z], [e.pos.x, e.pos.y + ((e as { height?: number }).height ?? 1) * 0.7, e.pos.z])) row(e)
      for (const l of L) { const r = l.roomAt(h.pos); if (r) seen.add(r) }
      if (goal) {
        const now: Goal = goal; idle = 0; if (now.foe) row(now.foe).seconds += STEP; now.t += STEP; const urgent = !now.foe && !wheel && arms && now.t > 0.5 && g.entities.some((e) => rival(e) && near(e) < 6 && tried(e) < 3 && e.brain?.level === 'alert')
        // The game asks for something else by now, or for something at last.
        const asked = this.asks(tried); if (now.asked !== undefined ? asked?.key !== now.asked : !now.foe && now.fights !== false && !!asked && tried(asked.key) < 4) { a.stop(); this.release(); this.move(0, 0); goal = null; this.foe = undefined; news++; continue }
        if (!now.done && !(now.t > now.most) && !(now.foe && !now.foe.alive) && !(now.thing && !now.thing.alive)) { if (!urgent || now.fights) continue }
        if (now.bad || now.t > now.most) tries.set(now.what, tried(now.what) + (now.foe && now.foe.hp > now.foe.maxHp * 0.9 && !now.bad ? 9 /* a straw man never falls */ : 1)); else if (now.arrive) { const t0 = g.time; await now.arrive(); spent += Math.max(0, g.time - t0) } if (player.entity) g.autopilot(player).stop(); goal = null; this.foe = undefined; continue
      }
      const ends = (q: Goal) => [() => { q.done = true }, (e: Error) => { q.done = true; q.bad = e.message }] as const
      const to = (what: unknown, name: string, at: Place, most: number, more: Partial<Goal> & { near?: number } = {}) => { const { near: close = 0.7, ...rest } = more, q: Goal = goal = { what, name, t: 0, most, fights: true, ...rest }; a.goTo(at, { near: close, fight: true, timeout: most + 5 }).then(...ends(q)) }
      const list = <T extends Entity>(l: T[], n: number) => l.filter((e) => tried(e) < n).sort((x, y) => near(x) - near(y)), pick = <T extends Entity>(l: T[], n: number, far = Infinity) => list(l, n).filter((e) => near(e) < far).slice(0, 12).find((e) => { if (a.can(e)) return true; tries.set(e, tried(e) + 0.25); return false })
      // What the game asks for comes before everything that only lies about, but not before whoever is near and means harm.
      const ask = this.asks(tried), errand = () => { goal = this.errand(ask!, use, rival, (n) => tries.set(ask!.key, tried(ask!.key) + n)) }; if (ask && wheel && tried(ask.key) < 4) { errand(); continue }
      const low = h.maxHp > 0 && h.hp < h.maxHp * 0.5, items = g.entities.filter((e) => e.alive && e.visible && (e.is('pickup') || e.is('key') || e.data.pickup || e.data.key)), quick = low && pick(items, 2, 9); if (quick) { to(quick, quick.label, quick, 8, { near: 0.15, thing: quick, fights: false, arrive: async () => { tries.set(quick, tried(quick) + 1) } }); continue }
      // A challenge says itself what is wanted.
      const dare = g.challenge?.state === 'run' ? g.challenge.o : undefined, wanted = dare?.of ? g.all(dare.of) as Entity[] : [], there = typeof dare?.to === 'string' ? g.nearest(h.pos, dare.to) as Entity | undefined : dare?.to
      if (dare && there !== undefined && tried(dare) < 3) { to(dare, 'the goal', there, 90, { near: 0.5, fights: false, arrive: async () => { tries.set(dare, tried(dare) + 1) } }); continue }
      const enemies = arms ? g.entities.filter(rival) : [] /* nothing to fight with: it goes about its errands */, foe = pick(enemies.filter((e) => wanted.includes(e)), 3) ?? pick(enemies, 3, 12); if (foe) { const q: Goal = goal = { what: foe, foe, name: kind(foe), t: 0, most: 45 }; this.foe = foe; a.attack(foe, { timeout: 60 }).then(...ends(q)); continue }
      if (ask && tried(ask.key) < 4) { errand(); continue }
      if (g._gardens?.(player)) { idle = 0; dull = 0; continue } // a field that asks for something
      const item = pick(wanted.filter((e) => !rival(e)), 3) ?? pick(items, 2, 16) ?? pick(items.filter((e) => e.is('key') || e.data.key), 3); if (item) { const hand = use.some((u) => u.e === item); to(item, item.label, item, 14, { near: hand ? 1.4 : 0.15, thing: item, arrive: async () => { if (hand) { await this.look(item); await this.pass(0.1); this.press('interact'); await this.pass(0.3) } tries.set(item, tried(item) + 1); news++ } }); continue }
      const ready = use.filter((u) => !u.done && u.e.alive && u.e !== h && !u.$used && (!u.o.when || u.o.when(h)) && !u.o.needs?.(h) && !u.e.is('hideout') && !u.e.data.$inside), byE = new Map(ready.map((u) => [u.e, u])), thing = pick([...byE.keys()], 2); if (thing) {
        const u = byE.get(thing)!; to(thing, `${this.word(u)} (${thing.label})`, thing, 30, { near: Math.min(1.5, (u.o.r ?? 2.2) * 0.7), arrive: async () => { await this.look(thing); await this.handle(u); u.$used = round + 1; news++; tries.set(thing, tried(thing) + 0.5) } }); continue
      }
      const zones = g.entities.filter((e) => e.alive && e.data.$zone && h.is(e.data.$zone)), zone = pick(zones.filter((z) => !seen.has(z)), 1), rooms = L.flatMap((l) => l.rooms).filter((r) => !seen.has(r) && tried(r) < 2).map((r) => ({ r, pos: r.center, dist: (e: Entity) => Math.hypot(r.center.x - e.pos.x, r.center.z - e.pos.z) })).sort((x, y) => near(x) - near(y)), room = rooms.slice(0, 14).find((q) => { if (g.nav.reachable(h, q.pos, { as: h })) return true; tries.set(q.r, tried(q.r) + 0.2); return false })
      if (room) { to(room.r, `the room at ${place(room.pos)}`, room.pos, 30, { near: 1.2, arrive: async () => { seen.add(room.r) } }); continue }
      // Here everything has been seen: the rooms at another time are still to come.
      const then = rooms.find((q) => tried(q.r) < 2 && this.elsewhere(q.pos as Place)); if (then) { const q: Goal = goal = { what: then.r, name: 'the other time of these rooms', t: 0, most: 45, arrive: async () => { tries.set(then.r, tried(then.r) + 1); news++ } }; this.over(then.pos as Place).then(...ends(q)); continue }
      const other = pick(enemies, 4); if (other) { to(other, kind(other), other, 40, { near: 5 }); tries.set(other, tried(other) + 0.5); continue }
      if (zone) { seen.add(zone); to(zone, zone.label, zone, 30, { near: 0.3 }); continue }
      // Whoever has a map to fill goes and looks.
      const blank = [...g.map?.places ?? []].filter((q) => !q.found && tried(q) < 2).sort((x, y) => x.at.distanceTo(h.pos) - y.at.distanceTo(h.pos))[0]; if (blank) { tries.set(blank, tried(blank) + 1); to(blank, blank.name, blank.at, 40 + blank.at.distanceTo(h.pos) / 2, { near: Math.max(1, (blank.o.r ?? 40) * 0.6) }); continue }
      const door = pick(g.entities.filter((e) => DOORS.some((x) => e.is(x)) && !e.is('level')), 2); if (door) { tries.set(door, tried(door) + 1); to(door, door.label, door, 40, { near: 0.4 }); continue }
      if (g._gardens?.(player, true)) { idle = 0; continue } // to bed: tomorrow there is something to do again
      // Everything has been seen: use things again if something has changed since, or stroll about in open country.
      if (news && round < 4) { round++; news = 0; for (const u of use) u.$used = 0; for (const [k, v] of tries) tries.set(k, v > 2 ? 1 : 0); for (const z of zones) seen.delete(z); continue }
      const patient = !ask && !!g.missions.now /* a mission that says nothing just now goes on by itself */; if (!L.length && dull < 14 && !patient) { dull++; const p = g.nav.random(h, 34); if (p) { to(p, 'somewhere else', p, 20, { near: 2 }); continue } }
      // The end of a round, a door that opens or a wave may take a moment.
      if ((idle += STEP) < (patient ? 40 : 5)) continue
      const left = [...enemies, ...use.filter((u) => !u.done && !u.$used && u.e.alive).map((u) => u.e), ...items].filter((e, i, l) => l.indexOf(e) === i).slice(0, 4), locked = use.filter((u) => u.e.alive && !u.done && u.o.when && !u.o.when(h)).slice(0, 3).map((u) => `"${this.word(u)}" at ${place(u.e.pos)} cannot be used yet`)
      return out('stuck', { stuckAt: [`at ${place(h.place)}, with nothing left to do`, ...(ask ? [`the goal "${ask.what}"${ask.thing ? `, ${ask.thing.label}: ${a.can(ask.thing) ? 'it was there, but nothing came of it' : a.why(ask.thing)}` : ask.at ? `: it was at ${place(spot(ask.at))}, but nothing came of it` : ''}`] : []), ...left.map((e) => `${e.label}: ${a.why(e)}`), ...locked].join('; ') })
    }
  }
}
