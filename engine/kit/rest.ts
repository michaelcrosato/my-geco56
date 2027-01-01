// Places to rest: a fire that somebody lights and comes back to. Whoever sits down there is whole again and has a full flask, what he has reached is kept, and whoever he has beaten stands at his place again.
// There he can also buy what makes him stronger, and go to other fires that burn. All of it in steps and by the game's own clock, so it is the same for everybody.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { Entity } from '../core/entity'
import { check, fail, guard, warn } from '../core/errors'
import { yawOf, type Place } from '../core/math'
import { t } from '../ui/lines'
import { dusk } from './rest/dusk'
import { Foes } from './rest/foes'
import { campfire, Flame, RESTS } from './rest/fire'
import { boxOf } from './hook/aim'
import { playerOf, selfOf } from './person'

export interface RestFlameOptions {
  /** 1 is a fire 1.3 m high. Default 0.8. */ size?: number
  /** Metres over the foot of the thing. Default: on top of it. */ up?: number
  /** #rrggbb. Default the colour of a wood fire. */ color?: string
}
export interface RestUpgradeOptions {
  /** Its level is kept as g.state.upgrades[id]. */
  id: string
  /** Default: the id. */
  label?: string
  /** What the next level does, in one line, or (level) => a line. */
  text?: string | ((level: number) => string)
  icon?: string
  /** What it costs. A list makes as many levels: [10, 25, 60]. */
  cost?: number | number[]
  /** Makes it so. level: how far it has come, from 1. It runs again when somebody goes on from a checkpoint, so set values and do not add to them: (who, level) => { who.maxHp = 100 + 25 * level }. */
  run: (who: any, level: number) => void
}
export interface RestOptions {
  /** What the place is called: shown when its fire is lit, in the list of places and beside Continue on the title. */
  name?: string
  /** Does it burn already? Default false: whoever comes first lights it. */
  lit?: boolean
  /** Health it gives back: all of it (default), so much, or none (false). */
  heals?: boolean | number
  /** Who comes back while somebody rests. Default true: all foes with a mind who have fallen, but no boss, nobody tagged 'once' and nobody from g.waves; the others go home. A tag: only those. A function: it sets them up itself. false: nobody. */
  foes?: boolean | string | (() => void)
  /** Everything is kept here, so that "Try again" goes on from this place. Default true. */
  saves?: boolean
  /** What can be bought here. */
  upgrades?: RestUpgradeOptions[]
  /** What it is paid with, a number in g.state by its name: 'shards' is g.state.shards. */
  money?: string
  /** One can go from here to other places that burn. Default false. */
  travel?: boolean
  /** Its flames, or false for a bed or a bench. */
  flame?: false | RestFlameOptions
  /** On the button, once it burns. Default 'Rest'. */
  label?: string
  /** Metres from which it can be used. Default 2.6. */
  r?: number
  /** Runs after every rest. */
  run?: (who: any, rest: Rest) => void
}
declare module '../game' {
  interface Game {
    /** A place to rest: g.rest([4, 2], { name: 'Mill Bridge' }) builds a fire there, g.rest(shrine) makes one of a thing. It heals, fills hero.flask, keeps what was reached, and foes come back. Events: 'lit' and 'rest' (who, place). */
    rest(at: Place | Entity, o?: RestOptions): Rest
  }
}
const all = new WeakMap<Game, { list: Rest[]; foes: Foes }>()
/** Seconds in which the picture goes dark, and stays so. */
const DARK = 0.45

/** A place to rest, as g.rest() gives it. */
export class Rest {
  /** Does it burn? */ lit = false
  /** Who sits there now. */ who?: Entity
  readonly name: string; private readonly flame?: Flame; private readonly key: string
  constructor(readonly g: Game, /** What it stands on: the fire itself, or your thing. */ readonly entity: Entity, /** @internal */ readonly o: RestOptions, own: boolean, nth: number) {
    this.name = o.name ?? ''; this.key = o.name ?? `#${nth}`; const { size = 0.8, up, color } = o.flame || {}
    if (o.flame !== false) { const box = own ? undefined : boxOf(entity); this.flame = new Flame(g, entity, size, color, up ?? (box && !box.isEmpty() ? Math.max(0, box.max.y - 0.08) : 0.12)) }
    if (o.lit ?? (!this.flame || !!g.state.rests?.[this.key])) this.light(undefined, true); else this.flame?.ash()
    // Two offers of one thing: what it says depends on whether it burns.
    if (this.flame) g.use(entity, { label: t`Light the fire` /* button: a camp fire to rest at, max 18 */, r: o.r ?? 2.6, when: () => !this.lit && !this.who, run: (who) => { void this.rest(who) } })
    g.use(entity, { label: o.label ?? t`Rest` /* button: sits down at a camp fire, max 14 */, r: o.r ?? 2.6, when: () => this.lit && !this.who, run: (who) => { void this.rest(who) } }); entity.on('remove', () => { this.flame?.out(); const l = all.get(g)!.list, i = l.indexOf(this); if (i >= 0) l.splice(i, 1) })
  }
  /** Lights it. quiet: as if it had always burnt. */
  light(who?: Entity, quiet = false) {
    if (this.lit) return; const { g, entity: e } = this; this.lit = true; (g.state.rests ??= {})[this.key] = true; this.flame?.burn(!quiet); if (quiet) return
    if (this.flame) { g.fx.beacon(e, { color: this.flame.color ?? '#ffb45a', seconds: 3.2, tall: 60, foot: false }); g.shake?.(0.12, e.pos) } if (this.name) void g.hud?.banner(this.name, this.flame ? t`The fire burns` /* under the name of a place, when its camp fire has just been lit */ : '', { seconds: 1.1 }); g.emit('lit', who, this)
  }
  /** Puts it out: it can be lit again. */
  out() { if (!this.lit || !this.flame) return; this.lit = false; if (this.g.state.rests) delete this.g.state.rests[this.key]; this.flame.ash() }

  /** Somebody rests here. Done when he is on his feet again. */
  async rest(who: Entity): Promise<void> {
    const { g, entity: at } = this, e = who as any; if (this.who || !who?.alive || g.over) return; const p = playerOf(who), fresh = !this.lit; this.who = who; const up = this.sit(who, p); let wake = () => {}
    try {
      if (fresh) { this.light(who); await g.wait(0.9) } else await g.wait(0.45); g.sfx?.(RESTS, { at: who, volume: 0.8 }); wake = dusk(g, p, DARK); await g.wait(DARK + 0.1); if (g.over) return
      if (p?.input.view === 'first') { p.camera.yaw = yawOf(at.pos.x - who.pos.x, at.pos.z - who.pos.z); p.camera.pitch = 0.3 } this.mend(who); if (p) this.keep(who); this.calls(); await g.wait(0.2); wake(); await g.wait(DARK * 0.7); if (g.over) return
      if (this.o.run) guard('g.rest run', () => this.o.run!(who, this)); g.emit('rest', who, this); if (p && !p.bot && (this.o.upgrades?.length || this.others.length)) await this.trade(who, p); else if (p) await this.idle(p)
    } finally { wake(); up(); this.who = undefined; if (e.alive) e.steers = true }
  }
  /** Down beside the fire, with his eyes on it. Gives back what puts him on his feet again. */
  private sit(who: Entity, p?: Player): () => void {
    const { entity: at } = this, e = who as any, was = e.rest, low = e.can?.('sit_ground') ? 'sit_ground' : e.moves?.includes?.('sit') ? 'sit' : undefined; e.steers = false; e.move?.({ x: 0, z: 0 }); e.blocking = false; if (e.target) { e.target = undefined; p?.camera.lock() } who.vel.set(0, 0, 0); who.face(at); if (low) e.rest = low; e.look?.(at)
    const back = p?.input.view === 'third' ? p.camera.hint({ at, r: 40, distance: 3.4 + (e.height ?? 1.7) * 0.5, pitch: 0.2, look: at, share: 0.5, yaw: yawOf(at.pos.x - who.pos.x, at.pos.z - who.pos.z) + 0.95 }) : undefined
    return () => { back?.(); if (low) e.rest = was; e.look?.() }
  }
  /** Everybody who plays is whole again, and whoever lay on the ground stands beside him. */
  private mend(who: Entity) {
    const { g, o } = this, heals = o.heals ?? true; g.players.forEach((p, i) => {
      const e = selfOf(p) as any; if (!e || !g.entities.includes(e)) return; if (!e.alive) { if (typeof e.revive !== 'function') return; e.revive(); e.pos.copy(who.pos).add(new Vector3(Math.cos(who.yaw) * (i % 2 ? 1 : -1), 0.02, Math.sin(who.yaw) * (i % 2 ? -1 : 1))); e._snap() }
      e.cure?.(); if (heals !== false) e.heal(heals === true ? e.maxHp : heals); if (e.maxStamina) e.stamina = e.maxStamina; e.flask?.fill(); g.fx?.('heal', e, { scale: 0.8, sfx: false })
    })
  }
  /** "Try again" and Continue go on from here. quiet: once more, with what he has bought meanwhile. */
  private keep(who: Entity, quiet = false) { const { pos: at } = this.entity, { pos } = who; if (this.o.saves !== false) this.g.checkpoint(this.name || t`By the fire` /* the name of a place where one goes on, when it has none of its own */, { at: pos.clone(), yaw: yawOf(at.x - pos.x, at.z - pos.z), quiet }) }
  /** Foes stand at their places again. */
  private calls() { const { foes = true } = this.o, { g } = this; if (foes === false) return; if (typeof foes === 'function') { guard('g.rest foes', foes); return } all.get(g)!.foes.back(foes === true ? undefined : foes); g.ai?.calm(1.5) }
  /** He sits there until he wants to go on. */
  private async idle(p: Player) { const { g } = this; await g.until(() => g.over || !this.who?.alive || p.input._any() || p.input.move.x ** 2 + p.input.move.y ** 2 > 0.1 || p.device === 'bot' && !!p.think) }

  // ---- what can be had here ----
  /** Other places that burn, and can be gone to from here. */
  private get others() { return this.o.travel ? all.get(this.g)!.list.filter((r) => r !== this && r.lit && r.name) : [] }
  private async trade(who: Entity, p: Player) {
    const { g, o } = this, S = g.state, up: Record<string, number> = S.upgrades ??= {}, money = o.money, alone = g.players.filter((q) => !q.bot).length < 2; let start: string | undefined
    for (;;) {
      const items = (o.upgrades ?? []).map((u) => { const n = up[u.id] ?? 0, costs = [u.cost ?? 0].flat(), full = n >= costs.length; return { id: u.id, label: u.label ?? u.id, icon: u.icon, text: typeof u.text === 'function' ? u.text(Math.min(n + 1, costs.length)) : u.text, note: costs.length > 1 ? `${n} / ${costs.length}` : undefined, cost: full || !costs[n] ? undefined : costs[n], locked: full ? t`Complete` /* an upgrade that cannot go any further, max 16 */ : false } })
      if (this.others.length) items.push({ id: '$go', label: t`Go to another fire` /* menu at a camp fire: travels to one that was lit before */, icon: 'campfire', text: undefined, note: undefined, cost: undefined, locked: false })
      const id = await g.menu({ title: this.name || t`By the fire`, items, start, ...(money ? { money: +(S[money] ?? 0), coin: [money, money.replace(/s$/, '')].find((n) => g.ui.has(n)) ?? 'coin' } : {}), ...(alone ? {} : { player: p }) }); if (!id || g.over) return; start = id; if (id === '$go') { if (await this.go(who, p, alone)) return; continue }
      const u = o.upgrades!.find((x) => x.id === id)!, n = up[id] ?? 0, cost = [u.cost ?? 0].flat()[n] ?? 0; if (money) S[money] = (S[money] ?? 0) - cost; up[id] = n + 1; guard(`g.rest upgrade "${id}"`, () => u.run(who, n + 1)); g.fx?.('levelup', who, { scale: 0.8 }); this.keep(who, true)
    }
  }
  /** To another fire, in the dark between two pictures. */
  private async go(who: Entity, p: Player, alone: boolean): Promise<boolean> {
    const { g, others } = this, id = await g.menu({ title: t`Where to?` /* menu: a list of places with camp fires */, items: others.map((r) => ({ id: r.name, label: r.name, icon: 'campfire' })), ...(alone ? {} : { player: p }) }), to = others.find((r) => r.name === id); if (!to) return false
    const wake = dusk(g, p, DARK); await g.wait(DARK + 0.1); for (const [i, q] of g.players.entries()) { const e = q.entity as any; if (!e?.alive || q !== p && !alone) continue; const a = i * 0.9 + 0.4, x = to.entity.pos.x + Math.sin(a) * 1.7, z = to.entity.pos.z + Math.cos(a) * 1.7; e.pos.set(x, (g.nav?.floor([x, to.entity.pos.y, z], 2)?.y ?? to.entity.pos.y) + 0.02, z); e.vel.set(0, 0, 0); e.face(to.entity); e._snap(); q.camera.cut() }
    to.keep(who, true); await g.wait(0.1); wake(); return true
  }
}

export const restPlugin: Plugin = {
  name: 'rest', order: 4,
  install(g) {
    all.set(g, { list: [], foes: new Foes(g) })
    g.rest = (at, o = {}) => {
      check(o, 'RestOptions', 'g.rest'); if (at === undefined || at === null) fail('g.rest() was not told where.', "Example: g.rest([4, 2], { name: 'Mill Bridge' }) builds a fire there; g.rest(bed, { flame: false, label: 'Sleep' }) makes a place to rest of a thing.")
      if (!g.inputs.index.has('interact')) fail('g.rest() needs the "interact" action, which this game does not have.', "Add it: game({ controls: ['interact', …] })."); if (o.flame) check(o.flame, 'RestFlameOptions', 'g.rest flame'); const A = all.get(g)!, own = !(at instanceof Entity)
      for (const u of o.upgrades ?? []) { check(u, 'RestUpgradeOptions', `g.rest upgrades "${u?.id}"`); if (!u.id || typeof u.run !== 'function') fail('g.rest(): an upgrade needs an id and a function that makes it so.', "Example: upgrades: [{ id: 'heart', label: 'Stout heart', icon: 'heart', cost: [10, 25], run: (who, level) => { who.maxHp = 100 + 25 * level } }].") }
      if (o.upgrades?.some((u) => u.cost) && !o.money) warn('g.rest(): its upgrades have a cost, but nobody knows what they are paid with.', "Name a number in g.state: { money: 'shards' }."); if (o.name && A.list.some((r) => r.name === o.name)) warn(`g.rest(): two places are called "${o.name}".`, 'Give each a name of its own: which fires burn is kept by it.')
      const e = own ? campfire(g).put({ pos: at as Place, body: 'none', name: o.name }) : at as Entity; if (o.foes !== false && typeof o.foes !== 'function') A.foes.watch(); const r = new Rest(g, e, o, own, A.list.length + 1); A.list.push(r); return r
    }
    // Whoever goes on from a checkpoint has what he had bought.
    g.on('resume', () => { const up = g.state.upgrades as Record<string, number> | undefined; if (up) for (const id in up) { const u = all.get(g)!.list.flatMap((r) => r.o.upgrades ?? []).find((x) => x.id === id); if (u && up[id] > 0) for (const p of g.players) { const who = selfOf(p); if (who) guard(`g.rest upgrade "${id}"`, () => u.run(who, up[id])) } } })
  },
  sceneStart(g) { const A = all.get(g)!; A.list = []; A.foes.clear() },
}
