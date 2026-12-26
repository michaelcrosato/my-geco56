// What a hero can do besides walking and striking: a slam that is aimed, a dash that is wound up, a shout that has to recover. Each hangs on an action of the
// game. One call gives a player several; buttons, cooldown, aiming, winding up and refusing are the same for mouse, finger, stick, tests and computer players.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import type { CreatureKind, CreatureLookOptions } from '../char/creature'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import { Aiming, aimOf, TAP, type AimOptions } from './ability/aim'
import { against, think, wish } from './ability/bot'
import { Display, WORDS } from './ability/display'
import { engage } from './choose'
import { playerOf } from './status'
export type { AimOptions } from './ability/aim'

export interface PlayerAbilityOptions {
  /** Does it. at: where it was aimed, without aim where whoever does it stands. power: how far it was wound up, 0 to 1; without charge 1. */
  run: (at: Vector3, power: number, who: any) => unknown
  /** Seconds until it can be used again. Infinity: what is used up does not come back by itself, only with kit.slam.reset(). */
  every?: number
  /** How many uses are kept: each takes those seconds to come back. Default 1. */
  stock?: number
  /** Says first where it goes: hold the button, aim, let go. true for a round place of 2.5 metres, or options. */
  aim?: true | AimOptions
  /** Seconds it is held until it is wound up all the way. Let go before that it is weaker; a stun or a hard blow ends it. */
  charge?: number
  /** Can it be used now? False, or the reason why not, which is shown: () => s.mana >= 20 || 'Not enough mana'. */
  when?: () => boolean | string
  /** Said when it is asked for and no use is left: 'Rest at a fire to fill it'. */
  spent?: string
  /** False: whoever plays does not have it yet, and there is no button. Give it later with kit.slam.on = true. */
  on?: boolean
  /** Icon of its button. Default that of the action. */
  icon?: string
  /** Its name. Default that of the action. */
  label?: string
  /** Somebody's face on the button instead of an icon: a kind of creature, the look of one, a library character. */
  face?: CreatureKind | CreatureLookOptions | (string & {})
  /** One line about it, for How to play. */
  text?: string
  /** How fast one goes on foot while winding it up: 1 is as fast as ever. Default 0.6. */
  pace?: number
  /** A move the body makes while it is aimed or wound up: 'cast_loop', 'bow_aim'. Default: people bend their knees and clench their fists, creatures that wind up crouch and tremble. false: nothing. */
  pose?: string | false
  /** In one world with others over the internet: run does no more than move who, as a dash or a leap does, so that whoever plays may see it at once (docs: 52in1). */
  ahead?: boolean
  /** When a computer player uses it: false for never, or (me, foes) => true, a place to aim at, or how far to wind it up. Default: when it catches somebody, and what heals or shields when hurt. */
  bot?: false | ((me: any, foes: Entity[]) => boolean | number | Place | undefined)
}
export interface AimAskOptions extends AimOptions {
  /** Who aims. Default the player at this device. */
  player?: Player
  /** What for, in a few words beside the buttons: 'Where shall it rain?' */
  text?: string
  /** Icon over the mark. */
  icon?: string
}
/** One thing somebody can do, as g.abilities gives it. */
export class PlayerAbility {
  /** Does whoever plays have it? False: no button, and nothing happens. */ on: boolean
  /** Seconds until the next use is there. */ left = 0
  /** Uses that are there now. */ stock: number
  /** How far it is wound up just now, 0 to 1. */ charge = 0
  /** @internal when it was asked for and could not be given yet; how often it was used; what may said on this step */ want = -9; uses = 0; can: boolean | string = true; /** @internal why it was refused last */ why = ''; /** @internal how far a finger pulls its mark, and out of whom if not of whoever does it */ pull?: { reach: number; from?: Entity }
  /** @internal how many are kept */ most: number
  constructor(/** @internal */ readonly of: Caster, readonly name: string, readonly o: PlayerAbilityOptions) { this.on = o.on !== false; this.stock = this.most = Math.max(1, Math.round(o.stock ?? 1)) }
  /** Could it be used now? */
  get ready(): boolean { return this.on && this.stock > 0 && this.may === true }
  /** @internal true, false, or why not */
  get may(): boolean | string { const { when } = this.o; if (!when) return true; const r = guard(`ability "${this.name}" when`, when) as boolean | string | undefined; return r ?? true }
  /** Uses it now, by code: at a place, with a power from 0 to 1. False if it is not ready. */
  use(at?: Place, power = 1): boolean { if (!this.ready) return false; const { who, g } = this.of; this.of.fire(this, at === undefined ? this.of.here : toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), `ability "${this.name}" use`), clamp(power), at !== undefined && !!who); return true }
  /** Calls off aiming and winding up. */
  cancel(): void { if (this.of.now === this) this.of.stop() }
  /** All uses are there again at once. */
  reset(): void { this.stock = this.most; this.left = 0 }
}
/** How people gather strength: with a move for it, or low. */
const GATHER = ['power_up', 'crouch']
/** The abilities of one body, and what its player does with them. Whoever goes from body to body has those of the one he is in; the others recover meanwhile. */
export class Caster {
  readonly list = new Map<string, PlayerAbility>()
  /** What is aimed or wound up just now, and what g.aim asks. */ now?: PlayerAbility; aim?: Aiming; ask?: { o: AimAskOptions; done: (at: Vector3 | null) => void }
  /** Real seconds since that began. */ t = 0; /** The move that is held meanwhile, whether it leaves the legs free, and how it ends. */ private posed = ''; private strides = false; private rise?: () => void; private heavy = false
  /** body: whose they are. Without one they are the player's, whatever he is. */
  constructor(readonly g: Game, readonly p: Player, readonly body?: Entity) {}
  get who(): Entity | undefined { return this.body ?? this.p.entity }
  /** Where whoever does it stands. */
  get here(): Vector3 { const e = this.who; return e ? (e.parent ? e.place : e.pos.clone()) : this.p.input.pointer.ground.clone() }
  /** Can they do anything just now? */
  private get able(): boolean { const e = this.who as any, { g } = this; return !g.over && !g.demo && !(g as any).filming && (!e || e.alive && !e._ice && !(e.rooted > 0.12) && e.steers !== false && !e.parent?.rider) }
  give(name: string, o: PlayerAbilityOptions) {
    const { g } = this, where = `g.abilities ${name}`; check(o, 'PlayerAbilityOptions', where)
    if (!g.inputs.index.has(name)) fail(`g.abilities(): the game has no action called "${name}", so no button could do it.`, `${suggest(name, g.inputs.index.keys())} Add it: game({ controls: { ${name}: { label: '${o.label ?? name[0].toUpperCase() + name.slice(1)}', icon: '${o.icon ?? 'sparkle'}' } } }).`.trim())
    if (o.charge !== undefined && !(o.charge > 0)) fail(`${where}: charge is ${o.charge}.`, 'It is the seconds until it is wound up all the way: { charge: 0.75 }.'); if (o.every !== undefined && !(o.every >= 0)) fail(`${where}: every is ${o.every}.`, 'It is the seconds until it can be used again: { every: 8 }.')
    const body = this.who as any; if (o.pose && body?.can && !body.can(o.pose)) fail(`${where}: ${body.label} has no move "${o.pose}".`, suggest(o.pose, body.moves ?? []) || 'Leave pose out.')
    const a = new PlayerAbility(this, name, o); if (o.aim) { const w = aimOf(o.aim, `${where} aim`); a.pull = { reach: new Aiming(g, this.p, w, name, `${where} aim`).reach, from: w.from instanceof Entity ? w.from : undefined } } this.list.set(name, a); return a
  }
  /** What they press, one step of the game after the other. */
  tick(dt: number) {
    const { g, p } = this, i = p.input, real = dt / clamp(g.speed, 0.15, 4), now = g.time
    for (const a of this.list.values()) { if (a.stock < a.most && (a.left -= dt) <= 0) { a.stock++; a.left = a.stock < a.most ? a.o.every ?? 0 : 0 } a.can = a.may }
    if (this.body && !g.entities.includes(this.body)) { this.stop(); casters.delete(this); return } if (casterOf(p) !== this) { if (this.now || this.aim) this.stop(); return }
    // The press is theirs: no dash or blow of the body's own comes of it as well.
    for (const a of this.list.values()) if (i.pressed(a.name)) { i.pressed(a.name, 1); if (a !== this.now) a.want = now }
    // Another one takes the place of the one that is just being aimed.
    if (this.now && this.aim && [...this.list.values()].some((a) => a !== this.now && a.want === now && a.ready)) this.stop()
    if (this.now || this.aim) { this.hold(real); return }
    if (g.demo || g.over) return
    for (const a of this.list.values()) {
      if (now - a.want > 0.25 || !a.on) continue; if (a.stock < 1 ? a.left < 0.25 : !this.able) continue // a moment early is early enough
      const may = a.may; if (a.stock < 1 || may !== true) { a.want = -9; this.refuse(a, typeof may === 'string' ? may : a.stock < 1 ? a.o.spent ?? '' : ''); continue } a.want = -9; this.begin(a); return
    }
  }
  private begin(a: PlayerAbility) {
    const { o } = a; if (o.aim && this.g._alone) return /* its mark waits for the world */; if (!o.aim && !o.charge) { this.fire(a, this.here, 1, false); return }
    this.now = a; this.t = 0; a.charge = 0; if (o.aim) this.mark(new Aiming(this.g, this.p, aimOf(o.aim, a.name), a.name, a.name)); else this.seat(); this.g.emit('aim', this.p, a.name)
  }
  /** Fingers, stick and mouse buttons are for the mark from now on, and nothing else is chosen meanwhile. */
  mark(aim: Aiming) { this.aim = aim.begin(); this.t = 0; const { p } = this; p.data.$aims = true; if (this.g.inputs.usesPointer) engage(p, this); this.seat() }
  /** @internal Tells the devices what their buttons are for. */ seat() { const { p, aim } = this; if (p.local && !p.bot) { const s = this.g.inputs.devices.seat(p); s.aims = aim ? { own: aim.own, stays: aim.stays } : this.now && { own: this.now.name, stays: false, winds: true } } }
  /** Aims, winds up, and lets go. */
  private hold(real: number) {
    const { g, p, now: a, aim, who } = this, e = who as any, i = p.input; this.t += real
    if (a && who && (!who.alive || e._ice || e.rooted > 0.3)) { this.stop(); return }
    if (a?.o.charge) { a.charge = clamp(this.t / a.o.charge); this.brace(a.charge) } else if (this.t > TAP * 0.6) this.brace(0)
    if (aim) {
      aim.step(real); this.seat(); p.input.pointer.taken = true; if (this.alone && this.t > 0.1) g._lag(aim.o.slow ?? 0.35); const said = aim.said(); if (e && !e.strafe && typeof e.face === 'function' && aim.start.distanceToSquared(aim.at) > 0.1 && (aim.by !== 'point' || Math.hypot(who!.vel.x, who!.vel.z) < 0.6)) e.face(aim.at, 14, real)
      if (said === 'off') { this.stop(); if (this.mine) g.sfx?.('ui_back', { volume: 0.5 }) } else if (said === 'go') { if (!aim.ok) { if (a) this.refuse(a, aim.why); if (!aim.stays) this.stop(); return } const at = aim.at.clone(), { ask } = this, power = a?.o.charge ? a.charge : 1; if (ask) { this.ask = undefined; this.stop(); g.clock.woke = true; ask.done(at) } else { this.stop(); if (!this.still(a!)) return; if (this.mine) display(g).done(a!.name); this.fire(a!, at, power, true) } }
      return
    }
    if (i._off) { this.stop(); return } if (i.down(a!.name)) return; const power = Math.max(0.12, a!.charge); this.stop(); if (this.still(a!)) this.fire(a!, this.here, power, false)
  }
  /** Meanwhile it may have been used by code, or what it costs be spent on something else. */
  private still(a: PlayerAbility) { const { may } = a; if (a.stock > 0 && may === true) return true; this.refuse(a, typeof may === 'string' ? may : ''); return false }
  /** One person alone at the game: only then may time go slower for them. */ private get alone() { const { g } = this; return g.players.filter((x) => !x.bot).length < 2 && !g.net?.enabled }
  /** Is it somebody at this machine? */ get mine() { return this.p.local && !this.p.bot }
  /** The body gathers itself: slower, and in the pose it has for that. */
  private brace(k: number) {
    const e = this.who as any, a = this.now; if (!e || !a) return; const beast = typeof e.charge === 'function', { pose, charge, pace = 0.6 } = a.o
    if (charge && k > 0.1) { if (!this.heavy) { this.heavy = true; e.mod('$wind', { speed: beast && pose === undefined ? pace / 0.35 /* who crouches is slow already */ : pace }) } if (beast && pose === undefined) { e.charge(k); this.rise = () => e.charge(0) } }
    // People bend their knees and clench their fists. On the way, and in the air, only the upper half of them does.
    if (pose === false || pose === undefined && (beast || this.t < 0.12)) return; const move = pose ?? GATHER.find((m) => e.can?.(m)); if (!move || !e.play) return
    const strides = !beast && (e.grounded === false || Math.hypot(e.vel.x, e.vel.z) > (this.strides ? 0.7 : 1.5)); if (move === this.posed && strides === this.strides) return
    this.rise?.(); this.posed = move; this.strides = strides; const { action } = e.play(move, { loop: true, upper: strides ? pose ? 0.9 : 0.5 : 0, fade: 0.14 }) ?? {}; this.rise = () => action && e.anim ? e.anim.stop(action, 0.12) : e.stop?.(beast ? move : 0.12)
  }
  private relax() { const e = this.who as any, { rise } = this; this.rise = undefined; this.posed = ''; this.strides = false; if (this.heavy) { this.heavy = false; e.mod('$wind', null) } if (e?.alive) rise?.() }
  /** Ends aiming and winding up without doing anything. */
  stop() {
    const { p, ask } = this, was = !!this.aim; if (this.now) this.now.charge = 0; this.relax(); this.now = this.aim = undefined; p.data.$aims = false; engage(p, this, false); this.seat(); if (was) this.g._lag(1)
    if (ask) { this.ask = undefined; this.g.clock.woke = true; ask.done(null) }
  }
  /** It happens. */
  fire(a: PlayerAbility, at: Vector3, power: number, face: boolean) {
    const { g } = this, e = this.who as any, { o } = a; if (o.every) { if (a.stock === a.most) a.left = o.every; a.stock-- } a.uses++; if (o.charge && power > 0.3 && this.mine) this.p.camera.punch(7 * power); if (face && e && !e.strafe && at.distanceToSquared(e.pos) > 0.05) e.face?.(at)
    if (!g._alone || o.ahead) guard(`ability "${a.name}"`, () => { const r = o.run(at, power, e ?? this.p) as Promise<unknown> | undefined; if (typeof r?.then === 'function') r.then(undefined, (x) => guard(`ability "${a.name}"`, () => { throw x })) }); g.emit('ability', this.p, a.name, at, power)
  }
  /** Not now. It is said once, not on every press of somebody who hammers the button. */
  refuse(a: PlayerAbility, why: string) { a.why = why; if (this.mine && !this.g._alone) display(this.g).refuse(this, a, why) }
}

interface Abilities {
  /** Gives a player abilities, by the names of the game's actions: g.abilities(hero, { slam: { every: 8, aim: { size: 3, reach: 12 }, run: (at) => g.explode(at, { r: 3, damage: 40, from: hero }) }, dash: { charge: 0.75, run: (at, power) => hero.dash({ speed: 8 + 10 * power }) } }). Gives them back to look at and change: kit.slam.left, .ready, .on. Called again for the same hero it adds to them. */
  <K extends string>(who: Entity | Player, list: Record<K, PlayerAbilityOptions>): Record<K, PlayerAbility>
  /** What somebody has now, by name. */ of(who: Entity | Player): Record<string, PlayerAbility>
  /** @internal What a computer player of that skill would do now, if anything. */ wish(who: Player, skill: number): { name: string; at?: Vector3; power?: number } | undefined
}
declare module '../game' {
  interface Game {
    /** Abilities on the buttons of the game: aimed, wound up, with a cooldown. g.abilities.of(hero) gives those somebody has. */
    abilities: Abilities
    /** Lets a player choose a place in the world, with mouse, finger or stick: const at = await g.aim({ size: 3, slow: 0.3, text: 'Where shall it rain?' }). null when they think better of it. For something on a button use g.abilities. */
    aim(o?: AimAskOptions): Promise<Vector3 | null>
    /** @internal Slows the game down while somebody aims, until it is told 1. */ _lag(speed: number): void
    /** @internal What a player's buttons do with the abilities of their body on a step. */ _casts(c: Caster, dt: number): void
  }
}
const casters = new Set<Caster>(), displays = new WeakMap<Game, Display>(), display = (g: Game) => displays.get(g)!
/** @internal The abilities that a player has just now: those of the body he is in, or his own. */ export const casterOf = (p: Player): Caster | undefined => { let own: Caster | undefined; for (const c of casters) if (c.p === p) { if (c.body && c.body === p.entity) return c; if (!c.body) own = c } return own }
const ownerOf = (g: Game, who: unknown, where: string): Player => { const p = who instanceof Entity ? playerOf(who) : (who as Player)?.input && who as Player; return p ?? fail(`${where} needs somebody who is played, by a person or by the computer.`, 'Give it a character made with { control: true } or { control: p }, or a player: g.abilities(g.player, { … }) where nobody walks about. Enemies attack with g.brain(e, { attacks: […] }).') }

export const abilityPlugin: Plugin = {
  name: 'abilities', order: 2,
  install(g) {
    g._casts = (c, dt) => c.tick(dt); displays.set(g, new Display(g, casters, casterOf)); g.plugins.push({ name: 'marks', order: 79, frame: (g, dt) => display(g).frame(dt) }) // after the camera has moved, and before the display is laid out
    g.inputs.helps = (p) => { const c = casterOf(p); if (c) think(c) }
    const give = (p: Player, body?: Entity) => { for (const c of casters) if (c.p === p && c.body === body) return c; const c = new Caster(g, p, body); casters.add(c); return c }
    const of = (who: unknown) => { const p = ownerOf(g, who, 'g.abilities.of()'); return Object.fromEntries((who instanceof Entity ? [...casters].find((c) => c.body === who) : casterOf(p))?.list ?? []) }
    g.abilities = Object.assign((who: Entity | Player, list: Record<string, PlayerAbilityOptions>) => {
      const p = ownerOf(g, who, 'g.abilities()'); if (!list || typeof list !== 'object') fail('g.abilities() was not told what they are.', "Example: g.abilities(hero, { slam: { every: 8, aim: true, run: (at) => g.explode(at, { r: 3, damage: 40 }) } }).")
      const c = give(p, who instanceof Entity ? who : undefined), out = Object.fromEntries(Object.entries(list).map(([n, o]) => [n, c.give(n, o)])); display(g).given(c); return out
    }, { of, wish: (p: Player, skill: number) => { const c = casterOf(p); if (c && !c.now && !g.over) for (const a of c.list.values()) { const w = wish(c, a, against(c), skill); if (w) return { name: a.name, ...w } } } }) as Abilities
    g.aim = (o = {}) => {
      check(o, 'AimAskOptions', 'g.aim'); const p = o.player ?? g.player; if (g.demo) return g.wait(2).then(() => null); const aim = new Aiming(g, p, o, undefined, 'g.aim'); if (p.bot) return g.wait(0.7).then(() => aim.begin().ok ? aim.at.clone() : null) // whoever asks in a loop must not go round it for ever within one step
      const c = casterOf(p) ?? give(p); c.stop(); display(g).given(c); return new Promise((done) => { c.ask = { o, done }; c.mark(aim) })
    }
  },
  sceneStart(g) {
    casters.clear(); display(g).clear(); for (const k in WORDS) g.ui.shell.vocabulary.add(k)
    // Whoever is stunned or thrown lets go of everything.
    const lose = (e: Entity) => { for (const c of casters) if (c.who === e && (c.now || c.aim)) c.stop() }; g.on('stun', lose); g.on('blow', (e: Entity, _by: Entity, power: number) => { if (power > 0.25) lose(e) })
  },
  tick(g, dt) { for (const c of casters) { g._casts(c, dt); if (!c.p.bot && g.time - (c.p.data.$fights ?? -9) < 0.05) think(c) /* a script that fights for a person */ } },
  sceneEnd(g) { for (const c of casters) { c.ask = undefined /* no answer, as with all that waits: a script of this scene must not go on in the next */; c.stop() } casters.clear(); display(g).clear() },
}
