// Missions: plain code that waits. Each is one async function that reads from top to bottom: a goal, what has to happen, the next goal. What it owns goes
// when it ends. Whoever fails is asked once, and begins again from its start in the same world, as if the try had never been.
import { Object3D, type Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Character } from '../char/character'
import type { Player } from '../input/input'
import type { HudGoalOptions } from '../ui/hud'
import { Entity } from '../core/entity'
import { check, fail, GecoError, guard, report, warn } from '../core/errors'
import { toVec, yawOf, type Place } from '../core/math'
import type { UseOptions } from './combat'
import { guides } from './guide'
import { holdings, restore, type Who } from './point'
import { seatOf, type Vehicle } from './vehicle'
import type { Lamp } from '../render/renderer'
import { say, signed, t, texts } from '../ui/lines'

export interface MissionOptions {
  /** After a failure it asks whether to try again: then everybody stands at the start with what they had, all that the try had made is gone, and the script begins from the top. Default true. false: a failure is the end of it. */
  retry?: boolean
  /** A line under its name when it begins. */
  text?: string
  /** Shows its name when it begins and that it is done. Default true. */
  title?: boolean
  /** Its goal and its signs are shown from the start. Default true: the newest comes first. With false it runs beside the one that is shown until that is over. */
  follow?: boolean
  /** It fails when everybody who plays is dead. Default true. false: the game brings them back itself, and the mission goes on. */
  death?: boolean
  /** The number that pay() adds to, by its name in g.save or g.state. Default 'money'. */
  money?: string
}
/** What can go with a mission: a thing, whatever has remove(), cancel() or stop(), a three.js object, a function that runs at its end, or a list of these. */
export type Owned = Entity | Object3D | Element | { remove(): unknown } | { cancel(): unknown } | { stop(): unknown } | (() => unknown) | readonly Owned[]
type Script = (m: Mission, g: Game) => unknown
const WORDS = texts({ mission: 'Mission' /* what somebody has to do for somebody else, in a large town for example */, missions: 'Missions' /* heading over several of them */, done: 'Done' /* large: a mission has been done */, late: 'Time is up.', fell: 'You did not make it.', leave: 'Leave it' /* button: does not try the mission again */, giveup: 'Give up this mission' /* in the pause menu */ })
type MissionWord = keyof typeof WORDS

/** One try of a mission: what its script gets. */
export class Mission {
  /** False once it is over. */ on = true
  /** Which try this is, from 1. */ readonly tries: number
  /** @internal */ task?: { text: string; o: HudGoalOptions }; /** @internal what pay() gave in this try */ paid = 0
  /** The goal whose ring is as large as the last near() asked for. */ private ringed?: Mission['task']
  private from: number; private bag: Owned[] = []; private rules: { test: () => unknown; why: string }[] = []; private clock?: { end: number; why: string }
  /** @internal */ constructor(readonly g: Game, /** What g.mission gave back. */ readonly run: MissionRun) { this.from = g.time; this.tries = run.tries }
  get name() { return this.run.name }
  /** Seconds since this try began. */ get time() { return this.g.time - this.from }
  /** Seconds that are left of limit(); Infinity without one. */ get left() { return this.clock ? Math.max(0, this.clock.end - this.g.time) : Infinity }

  // ---- what to do ----
  /** What the players should do now, as g.hud.goal: m.goal('Get into the van', { at: van }) leads there, { of: 'crate' } marks and counts what is left. It ends with the mission. null: nothing just now. */
  goal(text: string | null, o?: (() => string | number) | HudGoalOptions): void { if (!this.on) return; this.task = text ? { text, o: typeof o === 'function' ? { value: o } : o ?? {} } : undefined; this.run.show() }
  /** Goes on once test() is true, and gives back its value. With seconds it goes on after that long all the same, and gives back false. Await it. */
  async until<T>(test: () => T, seconds = Infinity): Promise<T | false> { if (typeof test !== 'function') fail(`${this.at}: m.until() needs a function.`, 'Example: await m.until(() => van.rider === hero).'); let v: T | undefined; const end = this.g.time + seconds; await this.pause(() => (v = test()) || this.g.time >= end); return v || false }
  /** Goes on once somebody who plays is so near, in metres, on foot or in whatever they steer, and gives back who. Default 3. */
  async near(place: Entity | Place, r = 3, who?: Entity): Promise<Entity> {
    const { g, task } = this, at = place instanceof Entity ? place : toVec(place, new Vector3(), (x, z) => g.groundAt(x, z), `${this.at}: m.near()`); if (!(r > 0)) fail(`${this.at}: m.near() cannot be ${r} metres.`, 'Example: await m.near(pier, 6).')
    if (task && alike(task.o.at, place) && (task.o.r === undefined || task === this.ringed)) { task.o = { ...task.o, r }; this.ringed = task; this.run.show(true) } // the ring on the ground shows how near
    let one: Entity | undefined; await this.pause(() => { const to = at instanceof Entity ? at.place : at; return one = (who ? [who] : people(g).map((x) => x.e)).find((e) => { const p = e.place; return e.alive && Math.hypot(p.x - to.x, p.z - to.z) <= r && Math.abs(p.y - to.y) < Math.max(3, r) }) }); return one!
  }
  /** Goes on once somebody has used it, and gives back who: await m.use(mira, 'Talk'), await m.use(safe, { label: 'Crack it', hold: 3 }). Its button is offered until then, as with g.use. */
  async use(thing: Entity, o: string | Partial<UseOptions> = {}): Promise<Entity> {
    if (!this.on) await NEVER; const { g } = this, p = typeof o === 'string' ? { label: o } : o; let who: Entity | undefined; g.use(thing, { ...p, run: (x, self) => { who = x; p.run?.(x, self) } })
    const all = (g as unknown as { _usable: object[] })._usable, mine = all.at(-1)!, off = () => { const i = all.indexOf(mine); if (i >= 0) all.splice(i, 1) }; this.bag.push(off); await this.pause(() => who); off(); return who!
  }
  /** Goes on after some seconds, or when something else is done, and gives back what came of it: await m.wait(2), await m.wait(hero.play('cheer')), await m.wait(g.ask('Deal?', ['Yes', 'No'])). */
  async wait<T = void>(what: number | PromiseLike<T>): Promise<T> {
    if (typeof what === 'number') { const end = this.g.time + what - 1e-6; await this.pause(() => this.g.time >= end); return undefined as T } if (typeof what?.then !== 'function') fail(`${this.at}: m.wait(${what}) cannot wait for that.`, "Give seconds, or what can be awaited: await m.wait(2), await m.wait(g.say(ann, 'Here!')).")
    let done = false, v: T | undefined; what.then((x) => { v = x; done = true; this.g.clock.woke = true }, (e) => { done = true; report(e, this.at) }); await this.pause(() => done); return v as T
  }
  /** Somebody says some lines in passing, one after the other, while the players go on: void m.say(ann, 'It is late.', 'Hurry!'). Await it to go on when all has been said. */
  async say(who: Entity | string, ...lines: string[]): Promise<void> { for (const text of lines) { if (!this.on) await NEVER; let done = false; void this.g.say(who, text, { seconds: 1.4 + text.length / 16 }).then(() => { done = true }); await this.pause(() => done, true) } }

  // ---- what may go wrong ----
  /** From now on so many seconds are left, shown on a clock; after that it has failed. null stops the clock. */
  limit(seconds: number | null, why?: string): void {
    if (!this.on) return; if (seconds !== null && !(seconds > 0)) fail(`${this.at}: m.limit(${seconds}) is not possible.`, 'Give seconds: m.limit(90). m.limit(null) stops the clock.')
    const { g, run } = this, id = `$mission${run.id}`; if (this.clock) g.hud.remove(id); this.clock = undefined; if (seconds === null) return; this.clock = { end: g.time + seconds, why: why ?? run.word('late') }; if (!(g as { challenge?: unknown }).challenge /* that shows a clock of its own */) g.hud.timer(id, { from: seconds, label: () => g.missions.now === run ? '' : this.name })
  }
  /** It has failed as soon as test() is true: m.fail(() => van.hp <= 0, 'The van is wrecked.'). Gives back a function that ends this rule. Or at once, for a reason: m.fail('They have seen you.'). When everybody who plays is dead it fails by itself. */
  fail(test: () => unknown, why: string): () => void
  fail(why: string): void
  fail(test: string | (() => unknown), why?: string): (() => void) | void {
    if (typeof test === 'string') return this.run.finish(this, 'failed', test); if (typeof test !== 'function' || !why) fail(`${this.at}: m.fail() needs a test and the reason that players read.`, "Example: m.fail(() => van.hp <= 0, 'The van is wrecked.').")
    const rule = { test, why }; this.rules.push(rule); return () => { this.rules = this.rules.filter((r) => r !== rule) }
  }
  /** Gone when it ends, also when it is done: const crate = m.own(g.prop('crate')), m.own([a, b]). Or what has to be put right then: m.own(() => gate.open()). What listens, repeats or is shown goes by itself. */
  own<T extends Owned>(what: T): T { if (what === undefined || what === null) fail(`${this.at}: m.own(${what}) has nothing to own.`, "Example: const crate = m.own(g.prop('crate', { pos: [4, 0] })).") ; if (this.on) this.bag.push(what); else away(this.g, what); return what }
  /** Pays the players: adds to g.save.money or g.state.money, wherever there is one (option money: another name), and says so. Whoever tries again gives it back. */
  pay(amount: number, why = ''): void { if (!this.on) return; if (typeof amount !== 'number' || !isFinite(amount)) fail(`${this.at}: m.pay(${amount}) needs a number.`, 'Example: m.pay(200).'); const { g } = this; this.paid += amount; pay(g, this.run.o.money, amount); g.hud.toast(why ? t`${why} ${signed(amount)}` /* what for, and how much money: Reward +200 */ : signed(amount), { icon: 'coin', kind: amount < 0 ? 'bad' : 'good' }); g.sfx?.('coin') }
  /** Calls it off: neither done nor failed, and nobody is asked. All that it had made goes. */
  quit(): void { if (this.on) this.run.finish(this, 'left') }

  // ---- inside ----
  private get at() { return `mission "${this.name}"` }
  /** Waits that are under way, by the step on which they began. */ private waits: number[] = []; private woke = -1; private strange = false
  /** Waits by the steps of the game. Once the mission is over nobody wakes any more. aside: talk that goes on while the script does. */
  private async pause(test: () => unknown, aside = false): Promise<void> {
    if (!this.on) await NEVER; const { g, waits: W } = this, { tick } = g.clock; this.claim()
    if (!aside && !W.length && this.woke !== tick && !this.strange) { this.strange = true; warn(`${this.at} waited for something without m: if it ends meanwhile, its script goes on all the same.`, "Let the mission wait: await m.wait(2) for g.wait, m.until for g.until, and m.wait(…) around everything else: await m.wait(g.say(ann, 'Here!')).") }
    if (!aside) W.push(tick); await g.until(() => !this.on || test()); if (!aside) W.splice(W.indexOf(tick), 1); if (!this.on) await NEVER
    this.wake(); void (async () => { for (let i = 0; i < 8; i++) await null; this.claim() })() // by then the script has gone on, to wherever it waits next
  }
  /** What there was when the script woke on this step. What is new when it waits again it has begun itself. */ private was?: ReturnType<Mission['mark']>
  /** What it has made, begun and shown so far. tied: a loop by which the engine keeps a thing going. */ private made: Entity[] = []; private lamps: Lamp[] = []; private begun: { end: () => void; of?: Entity; tied?: boolean }[] = []; private shown: (() => void)[] = []
  private mark() { const { g } = this; return { tick: g.clock.tick, id: g.entities.reduce((n, e) => Math.max(n, e.id), 0), lamps: new Set(g.render.lamps), going: new Set([...g._going(), ...displays(g)].map(([x]) => x)), ears: new Map(g.entities.flatMap((e) => [...e._ears].map((l) => [l, l.length] as const))) } }
  /** @internal */ wake() { this.woke = this.g.clock.tick; this.was = this.mark() }
  /** @internal */ claim() {
    const { g, was, made } = this; if (!was || was.tick !== g.clock.tick) return
    for (const e of g.entities) if (e.id > was.id) made.push(e); else for (const l of e._ears) for (const fn of l.slice(was.ears.get(l) ?? 0)) this.begun.push({ of: e, end: () => { const i = l.lastIndexOf(fn); if (i >= 0) l.splice(i, 1) } })
    for (const l of g.render.lamps) if (!was.lamps.has(l) && !l._looks) this.lamps.push(l); for (const [x, end, of] of g._going()) if (!was.going.has(x)) this.begun.push({ end, of, tied: 'of' in x }); for (const [x, end] of displays(g)) if (!was.going.has(x)) this.shown.push(end)
    for (const { now } of g.missions.list) if (now?.on && now.was?.tick === g.clock.tick) now.was = now.mark() // others that woke on the same step have not made that
  }
  /** @internal Did its script come to its end while a wait of the same moment still waits? Then an await is missing. */ get rushed() { return this.waits.includes(this.g.clock.tick) }
  /** @internal */ tick() {
    const { g, run } = this; for (const r of this.rules) if (guard(`${this.at}: m.fail()`, r.test)) return run.finish(this, 'failed', r.why); if (this.clock && this.left <= 0) return run.finish(this, 'failed', this.clock.why)
    if (run.o.death !== false && fallen(g)) run.finish(this, 'failed', run.word('fell'), true)
  }
  /** @internal Nothing of it goes on: its rules, its clock, what it has put on the display, its listeners, loops and timers. done: except for what keeps things going that it has made to stay. */
  end(done: boolean) {
    if (!this.on) return; const { g, made } = this; this.claim(); this.on = false; this.task = undefined; if (this.clock) g.hud.remove(`$mission${this.run.id}`); this.clock = undefined; for (const end of this.shown.splice(0)) end()
    const own = this.bag.flat(9), stays = (e?: Entity) => !!e && done && made.includes(e) && !own.includes(e); for (const { end, of, tied } of this.begun.splice(0)) if (!stays(of) && !(tied && of && !made.includes(of))) end()
  }
  /** @internal What it owns goes; unless it was done also everything else that this try has made. unseen: behind a curtain. */
  clear(done: boolean, unseen = false) { const { g } = this; for (const x of this.bag.splice(0).reverse()) away(g, x, unseen); if (!done) { for (const e of this.made.reverse()) if (!people(g).some((x) => x.e === e)) away(g, e, unseen); for (const l of this.lamps) l.remove() } this.made = []; this.lamps = [] }
}
/** The same thing, or the same place written twice. */
const alike = (a: unknown, b: unknown) => a === b || Array.isArray(a) && Array.isArray(b) && a.join() === b.join()
const _v = new Vector3(), NEVER = new Promise<never>(() => { /* nobody wakes */ })
const displays = (g: Game): [object, () => void][] => [...g.ui.huds.flatMap((h) => [...h.shown()]), ...guides(g).map((x): [object, () => void] => [x, () => x.remove()])]
/** Everybody who plays: the people themselves, also those who sit in something, or what they steer. */
const people = (g: Game): { p: Player; e: Entity }[] => g.players.filter((p) => !p.bot || g.players.every((q) => q.bot)).flatMap((p) => p.entity ? [{ p, e: craft(p.entity) && (p.entity.rider as Character | undefined)?.player ? p.entity.rider! : p.entity }] : [])
/** A vehicle, or what moves by rules of the game's own (kit/actor): somebody may sit in it. */
const craft = (e: any): e is Vehicle => typeof e?.drive === 'function' && typeof e.leave === 'function'
const fallen = (g: Game) => { const all = people(g); return all.length > 0 && all.every((x) => !x.e.alive) }
/** Takes something away, whatever it is. */
function away(g: Game, x: Owned, unseen = false): void {
  if (typeof x === 'function') { guard('m.own()', x as () => unknown); return } if (Array.isArray(x)) { for (const y of [...x].reverse()) away(g, y, unseen); return }
  if (x instanceof Entity) { if (!g.entities.includes(x)) return; if (!unseen && x.visible && !x.is('corpse')) { const at = x.place; at.y += 0.5; g.fx?.('vanish', at, { sfx: false }) } x.remove(); return }
  if (x instanceof Element) { if (!g.ui.huds.some((h) => h.away(x))) x.remove(); return } if (x instanceof Object3D) { x.removeFromParent(); return }
  const o = x as Record<string, (() => void) | undefined>; for (const k of ['remove', 'cancel', 'stop']) if (typeof o[k] === 'function') { guard('m.own()', () => o[k]!()); return }
}
/** Money goes where the game keeps it already: into g.save, else into g.state. */
const pay = (g: Game, name = 'money', n: number) => { const at = typeof g.save[name] === 'number' ? g.save : g.state; at[name] = (typeof at[name] === 'number' ? at[name] : 0) + n }

/** Where somebody was when it began, and what they had. */
interface Start { p: Player; at: Vector3; yaw: number; has: Who; ride?: { car: Vehicle; hp: number } }
/** What stood still when it began and can be moved or driven away. */
interface Loose { e: Entity; pos: Vector3; quat: Quaternion; hp: number }
/** What g.mission gives back: await it for true, it was done, or false. */
export class MissionRun implements PromiseLike<boolean> {
  /** How often it was begun. */ tries = 0; /** Is it over, for good? */ over = false; /** Was it done? */ won = false; /** The try that is on just now. */ now?: Mission; /** Why the last try failed. */ why = ''
  /** @internal whether to try again is asked, or about to be */ asking = false; private start: Start[]; private loose: Loose[]; private result: Promise<boolean>; private done!: (won: boolean) => void; private brief = 0; private task?: Mission['task']
  /** @internal */ constructor(readonly g: Game, /** @internal */ readonly id: number, readonly name: string, private script: Script, /** @internal */ readonly o: MissionOptions) {
    this.result = new Promise((r) => { this.done = r }); this.loose = g.entities.filter((e) => e.alive && !e.parent && e.vel.lengthSq() < 0.25 && (craft(e) || e.body?.kind === 'dynamic')).map((e) => ({ e, pos: e.pos.clone(), quat: e.quat.clone(), hp: e.hp }))
    this.start = people(g).map(({ p, e }) => { const car = craft(p.entity) ? p.entity : undefined, body = car ?? e; return { p, at: body.pos.clone(), yaw: car ? car.yaw : p.input.yaw, has: craft(e) ? { hp: e.hp, guns: [], hand: -1 } : holdings(g, e as Character), ...(car && e !== car ? { ride: { car, hp: car.hp } } : {}) } })
  }
  then<A = boolean, B = never>(yes?: ((won: boolean) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> { return this.result.then(yes, no) }
  /** Shows its goal and its signs from now on, and those of the others no longer. */
  follow() { this.g.missions.follow(this) }
  /** Calls it off. It gives false, and nobody is asked. */
  quit() { if (this.now?.on) this.now.quit(); else this.close(false) }
  /** @internal */ word(k: MissionWord): string { return wordOf(this.g, k) }
  /** @internal Where whoever comes back to life meanwhile stands: at its start. */ get spot(): number[] | undefined { const [s] = this.start; return s && [...s.at.toArray(), s.yaw] }
  /** Nobody can be asked, or needs a name: a clip shows the game, a challenge has a clock and an end of its own. */
  private get quiet() { const { g } = this; return g.over || !!g.attract.now || !!(g as { challenge?: unknown }).challenge }

  // ---- from its start to its end ----
  /** @internal */ begin() {
    const { g, name } = this; this.tries++; const m = this.now = new Mission(g, this); g.missions.home()
    if (this.tries === 1 && name && this.o.title !== false && !this.quiet) void g.hud.banner(name, this.o.text ?? ''); m.wake()
    const work = (async () => this.script(m, g))(); m.claim(); void work.then((said) => {
      if (!m.on) return; if (!m.rushed) return this.finish(m, said === false ? 'left' : 'won')
      report(new GecoError(`mission "${name}" came to its end while it still waited for something.`, 'Write await in front of m.until(…), m.near(…) and m.wait(…): without it the script runs on at once.')); this.finish(m, 'left')
    }, (e) => { if (!m.on) return; report(e, `mission "${name}"`); this.finish(m, 'left') })
  }
  /** @internal One try is over. */
  finish(m: Mission, how: 'won' | 'failed' | 'left', why = '', fell = false) {
    if (!m.on || m !== this.now) return; const { g, name } = this, { retry = true, title = true } = this.o, { time } = m
    this.hide(how === 'won'); m.end(how === 'won'); g.clock.woke = true; if (name) for (const h of g.ui.huds) h.unsay(name)
    if (how === 'won') { m.clear(true); if (name) { const all: Record<string, number> = g.save.$wonmissions ?? {}; g.save.$wonmissions = { ...all, [name]: (all[name] ?? 0) + 1 }; if (title && !this.quiet) { for (const h of g.hud.each()) h.say(`<b>${g.ui.rich(name)}</b><span>${g.ui.rich(this.word('done'))}</span>`, { rank: 3, seconds: 2.6, cls: 'ui-strip' }); g.sfx?.('checkpoint') } } this.close(true); return }
    this.why = why; if (how === 'left' || this.quiet) { m.clear(false); this.close(false); return }
    // What was lost in the first try and is not made anew would fail for ever.
    this.brief = time < 0.5 ? this.brief + 1 : 0; if (this.tries > 1 && this.brief) { warn(`mission "${name}" fails again as soon as it begins: ${why}`, 'Something it needs was lost in the try before. Make it in the script, then it is there anew: const van = g.vehicle(…).'); m.clear(false); this.close(false); if (fell) this.rise(); return }
    if (retry) { void this.ask(m, why, fell); return } if (title) { g.hud.toast(why, { kind: 'bad', seconds: 4 }); g.sfx?.('lose') } m.clear(false); this.close(false); if (fell) g.after(1.8, () => this.rise())
  }
  /** Asks once. Meanwhile everything stands there as it was when it failed. */
  private async ask(m: Mission, why: string, fell: boolean) {
    const { g } = this, S = g.ui.shell, off = () => this.over || g.over, leave = () => { m.clear(false); this.close(false) }; this.asking = true; g.sfx?.('lose'); await g.wait(fell ? 1.5 : 0.25); if (off()) return leave()
    const pick = await g.menu({ title: this.name || this.word('mission'), text: why, items: [{ id: 'again', label: S.word('retry') }, { id: 'leave', label: this.word('leave') }], cancel: false }); if (off()) return leave()
    if (pick !== 'again') { leave(); if (fell) this.rise(); return }
    g.emit('fade', 'out', 0.3); await g.wait(0.36); m.clear(false, true); if (off()) return leave(); this.asking = false; pay(g, this.o.money, -m.paid); this.back(); g.emit('fade', 'in', 0.4); this.begin()
  }
  private close(won: boolean) { if (this.over) return; const { g } = this; this.over = true; this.won = won; this.asking = false; g.missions.gone(this); g.clock.woke = true; this.done(won) }
  /** Whoever fell in it stands up again at its start. */
  private rise() { const { g } = this; if (g.over || !fallen(g)) return; g.emit('fade', 'out', 0.3); g.after(0.36, () => { if (!g.over && fallen(g)) this.back(true); g.emit('fade', 'in', 0.4) }) }
  /** Everybody goes back to where it began, with what they had then, and so does what they have moved. dead: only those who fell. */
  private back(dead = false) {
    const { g } = this; for (const { p, at, yaw, has, ride } of this.start) {
      const one = people(g).find((x) => x.p === p)?.e; if (!one || dead && one.alive) continue
      if (craft(one)) { if (!one.alive) continue; one.hp = Math.max(one.hp, has.hp); one.reset(at, yaw); p.camera.cut(); continue } const c = one as Character, seat = seatOf(c); if (seat && (seat !== ride?.car || !seat.alive)) seat.leave()
      if (!ride?.car.alive) { restore(g, c, has, at, yaw, true); continue } const { car, hp } = ride; if (car.rider !== c) { restore(g, c, has, at, yaw, true); car.enter(c, p) } else { if (!c.alive) c.revive?.(); c.hp = Math.max(Math.min(has.hp, c.maxHp), Math.ceil(c.maxHp * 2 / 3)) } car.hp = Math.max(car.hp, hp); car.reset(at, yaw); p.camera.cut()
    }
    if (!dead) for (const { e, pos, quat, hp } of this.loose) {
      if (!e.alive || e.parent || craft(e) && (e.rider || e.player) || e.pos.distanceToSquared(pos) < 0.25 && Math.abs(e.quat.dot(quat)) > 0.98) continue
      e.hp = Math.max(e.hp, hp); if (craft(e)) { e.reset(pos, yawOf(_v.set(0, 0, 1).applyQuaternion(quat).x, _v.z)); continue } e.pos.copy(pos); e.quat.copy(quat); e.vel.set(0, 0, 0); e.body?.spin.set(0, 0, 0); e._snap()
    } g.ai?.calm(2.5); for (const p of g.players) p.data.$let = g.time // what was held when it failed is let go first
  }

  // ---- on the display ----
  /** @internal Shows its goal, if it is the one that is followed. again: its options have changed. */
  show(again = false) { const { g } = this, t = this.now?.on ? this.now.task : undefined; if (g.missions.now !== this || t === this.task && !again) return; if (!t) this.hide(true); this.task = t; if (t) g.hud.goal(t.text, t.o) }
  /** @internal Takes its goal off the display, ticked or not. What the game itself has put there since stays. */
  hide(done = false) { const { hud } = this.g, t = this.task; this.task = undefined; if (t && hud.given?.text === t.text) if (done) hud.goal(null); else hud.unset() }
}

export class Missions {
  private all: MissionRun[] = []; private first?: MissionRun; private before?: { text: string; o: HudGoalOptions }; private count = 0; private set: unknown; private was: unknown
  constructor(readonly g: Game) {}
  /** Those that are on, the oldest first. */ get list(): readonly MissionRun[] { return this.all }
  /** The one whose goal and signs are shown. */ get now(): MissionRun | undefined { return this.first }
  /** Shows the goal and the signs of this one from now on. */
  follow(run: MissionRun) { if (run.over || this.first === run) return; if (this.first) this.first.hide(); else this.before = this.g.hud.given; this.first = run; run.show() }
  /** How often a mission of this name was done, also on other days. */
  won(name: string): number { return (this.g.save.$wonmissions as Record<string, number> | undefined)?.[name] ?? 0 }
  /** @internal */ start(name: string, script: Script, o: MissionOptions): MissionRun { const r = new MissionRun(this.g, ++this.count, name, script, o); this.all.push(r); if (o.follow !== false || !this.first) this.follow(r); r.begin(); return r }
  /** @internal One is over: the newest of the others is shown, or the goal that stood there before. */
  gone(r: MissionRun) {
    this.all = this.all.filter((x) => x !== r); this.home(); if (this.first !== r) return; this.first = undefined; const { before, g } = this, next = this.all.at(-1); if (next) { this.first = next; next.show(); return } this.before = undefined; if (before && !g.over && !g.hud.given) g.hud.goal(before.text, before.o)
  }
  /** @internal Who comes back to life stands at the start of the newest one; after the last where the game itself had said, also if it has said so since. */
  home() { const S = this.g.state, at = this.all.at(-1)?.spot; if (S.$checkpoint !== this.set) this.was = S.$checkpoint; S.$checkpoint = this.set = at ?? this.was }
  /** @internal */ tick() {
    const { g } = this; if (this.all.length) for (const r of [...this.all]) if (!g.over) { if (r.now?.on) r.now.tick() } else { if (!g.won && fallen(g) && r.o.retry !== false && r.o.death !== false && !(g as { challenge?: unknown }).challenge) warn(`The hero died in the mission "${r.name}", and the game ended the round with g.lose().`, 'A mission asks by itself whether to try again. Leave g.lose() out while one is on: if (!g.missions.now) g.lose().'); r.quit() }
  }
}
const wordOf = (g: Game, k: MissionWord): string => (g.ui.shell.o.words as Record<string, string> | undefined)?.[k] ?? say(WORDS[k])
declare module '../game' {
  interface Game {
    /**
     * A mission, a job, a quest: plain code that waits. const won = await g.mission('Night delivery', async (m) => { m.goal('Get into the van', { at: van }); await m.until(() => van.rider === hero); m.limit(90); m.goal('Bring it to the pier', { at: pier }); await m.near(pier, 6); m.pay(200) }).
     * Coming to the end of the script is success. Whoever fails is asked whether to try again, from its start and in the same world. What m.own() was given goes with it. Several may run side by side; one of them is shown.
     */
    mission(name: string, script: (m: Mission, g: Game) => unknown, o?: MissionOptions): MissionRun
    /** The missions that are on: g.missions.list, .now (the one that is shown), .follow(run), and .won('Night delivery'), how often it was done. */ missions: Missions
  }
}
export const missionPlugin: Plugin = {
  name: 'mission', order: 6,
  install(g) {
    g.missions = new Missions(g); const S = g.ui.shell; for (const k in WORDS) S.vocabulary.add(k)
    g.mission = (name, script, o = {}) => {
      if (typeof name !== 'string' || typeof script !== 'function') fail('g.mission() needs a name and a script.', "Example: await g.mission('Night delivery', async (m) => { m.goal('Bring the crate to the pier', { at: pier }); await m.near(pier, 6) }). The name may be ''.")
      check(o, 'MissionOptions', 'g.mission'); return g.demo ? new MissionRun(g, 0, name, script, o) /* behind the title nobody plays: it never begins, and never ends */ : g.missions.start(name, script, o)
    }
    // Who has several at a time chooses in the pause menu which one is shown.
    S.halts.push({ id: 'missions', get label() { return wordOf(g, 'missions') }, get pick() { return g.missions.list.length > 1 ? g.missions.list.map((r) => ({ id: r.id, label: r.name || wordOf(g, 'mission') })) : undefined }, get: () => g.missions.now?.id, set: (id: number) => { g.missions.list.find((r) => r.id === id)?.follow() }, order: 12, hidden: () => g.missions.list.length < 2 })
    S.halts.push({ id: 'giveup', get label() { return wordOf(g, 'giveup') }, note: () => g.missions.now?.name, icon: 'flag', order: 13, hidden: () => !g.missions.now, run: () => { const r = g.missions.now; g.resume(); if (r) g.net.send('$giveup', r.id) } })
  },
  sceneStart(g) { g.missions = new Missions(g); g.on('$giveup', (_p: Player, id: number) => { g.missions.list.find((r) => r.id === id)?.quit() }) /* online on every machine */ },
  tick(g) { g.missions.tick() },
}
