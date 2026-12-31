// Named checkpoints: what everybody had is kept, "Try again" goes on from there, and so does the title after the page was closed.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { toVec, type Place } from '../core/math'
import type { Character } from '../char/character'
import type { HudGoalOptions } from '../ui/hud'
import type { Gun } from './shooter'
import type { Brain } from '../ai/brain'
import { angleTo, yawOf } from '../core/math'
import { ease, fairStart } from './fair'
import { keepsOf } from './keep'
import { pocket, refill } from './supplies'

export interface CheckpointOptions {
  /** Where they come back. Default: where the player stands. */ at?: Place
  /** Which way they look then, in radians. Default: the way they look now. */ yaw?: number
  /** What foes who are still alive have when it goes on from here: 'fresh' health and the first phase of their fight (default), or what was left of them, 'hurt'. Each hears the event 'reset'. */ foes?: 'fresh' | 'hurt'
  /** Without a word, for what has changed at a place that was kept a moment ago: something bought there. */ quiet?: boolean
}
declare module '../game' {
  interface GameConfig {
    /** Checkpoints come by themselves: when an aim is reached, a new room is entered or two minutes are near, and nothing hunts. After a death "Try again" goes on from there. Default: in the look horror. */ checkpoints?: boolean
  }
  interface Game {
    /** Keeps everything under a name: g.checkpoint('Ward 6'). After that "Try again" goes on from there in the same world, and the title offers to continue, also on another day: place, health (never below two thirds), guns with their shots, torch (never below two fifths), what they carry (g.supply), papers, g.state, bags, fields and what was set down, what was taken or killed and which doors were unlocked. While something hunts the player near by it waits until that is over, or until the round is left. With a place in front, g.checkpoint(shrine), only the place is remembered, for g.respawn(hero). In the look horror checkpoints come by themselves too (game({ checkpoints: false }) ends that); creatures then stand at their places again, none near or in sight. */
    checkpoint(name: string, o?: CheckpointOptions): void
    checkpoint(at: Place, yaw?: number): void
    /** After Continue on the title: the name of the checkpoint this round goes on from, else undefined. Everything a checkpoint keeps is put back by itself when play has built the scene; use it to skip an intro or to set again what your code had changed by then: if (g.continued) gate.open(). */
    continued?: string
  }
}
interface GunNote { kind: string; name: string; loaded: number; spare: number; o: Record<string, unknown> }
/** @internal */ export interface Who { hp: number; guns: GunNote[]; hand: number; torch?: { charge: number; on: boolean }; /** What they carry: g.supply. */ pocket?: Record<string, number> }
/** Everything in it is plain, so that it can be saved and sent. */
interface Note { name: string; scene: string; params: any; seed: number | string; run: { mode?: string | number; level?: string | number }; at: [number, number, number]; yaw: number; who: Who[]; state: any; /** Bags, fields, what was set down. */ kits?: Record<string, unknown>; papers: unknown[]; /** Films seen by then. */ films?: string[]; built: string; gone: number[]; open: number[]; goal?: { text: string; of?: string | number[][]; at?: string | number[] }; /** Made by the engine. */ auto?: boolean; hurt?: boolean }
interface Book { note?: Note; /** The guns themselves, while the round lasts. */ guns: Map<Entity, Gun[]>; wait?: { name: string; o: CheckpointOptions }; built: Entity[]; sign: string; from?: Note; read?: boolean; coming?: number; /** The last one the game made itself. */ named?: Note; /** Deaths since the last one. */ falls: number; /** The yes, no and words of g.state while everybody was alive. */ alive?: any; places: Map<Entity, [Vector3, number]>; /** When a checkpoint was last shown. */ told: number; auto: { at: number; goal: string; rooms: Set<object>; stood: Vector3 } }
const books = new WeakMap<Game, Book>(), bookOf = (g: Game) => { let b = books.get(g); if (!b) books.set(g, b = { guns: new Map(), built: [], sign: '', falls: 0, told: -99, places: new Map(), auto: { at: 0, goal: '', rooms: new Set(), stood: new Vector3() } }); return b }
/** Where somebody looks, alike on every machine. */
const facing = (c: Character) => c.player?.input.yaw ?? c.yaw
const people = (g: Game) => g.players.filter((p) => p.entity instanceof Entity && !p.bot)

/** @internal What can be written down of a value: numbers, words, lists and plain objects. */
export function plain(v: any, deep = 0): any {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v; if (typeof v === 'number') return isFinite(v) ? v : v > 0 ? '$Infinity' : undefined; if (typeof v !== 'object' || deep > 6) return undefined
  if (Array.isArray(v)) { const l = v.map((x) => plain(x, deep + 1)); return l.some((x, i) => x === undefined && v[i] !== undefined) ? undefined : l } if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return undefined
  const o: any = {}; for (const [k, x] of Object.entries(v)) if (k[0] !== '$') { const y = plain(x, deep + 1); if (y !== undefined) o[k] = y } return o
}
const back = (v: any): any => v === '$Infinity' ? Infinity : Array.isArray(v) ? v.map(back) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v
/** @internal Puts values back without replacing the lists and objects the game holds on to. */
export function pour(into: any, from: any) { for (const [k, x] of Object.entries(from)) { const old = into[k]; if (Array.isArray(x) && Array.isArray(old)) old.splice(0, old.length, ...back(x)); else if (x && typeof x === 'object' && !Array.isArray(x) && old && Object.getPrototypeOf(old) === Object.prototype) pour(old, x); else into[k] = back(x) } }

/** Is somebody after a player, and near? */
const hunted = (g: Game) => (g.ai?.brains ?? []).some((b) => b.on && b.e.alive && b.level === 'alert' && b.target?.player && !b.target.player.bot && b.e.dist(b.target) < 18)
/** Where somebody stands; for those who hide, the place they stepped in from: nobody can come back inside a locker. */
const standing = (e: Entity): Vector3 => (e as Character).hiding?.data.$hideout?._from.pos ?? e.pos
/** @internal What somebody has: health, guns with their shots, the torch, what they carry. Their body waits from now on, however long an end screen is read. */
export function holdings(g: Game, c: Character): Who { const t = g.torches?.get(c); c.data.$stays = true; return { hp: c.hp, guns: (c.guns ?? []).map((x) => ({ kind: x.o.kind, name: x.name, loaded: x.loaded, spare: isFinite(x.spare) ? x.spare : -1, o: plain(x.o) })), hand: c.gun ? c.guns.indexOf(c.gun) : -1, torch: t && { charge: t.charge, on: t.on || !!c.hiding?.data.$hideout?._from.lit }, pocket: pocket(g, c) } }
function keep(g: Game, name: string, o: CheckpointOptions, auto?: 'first' | 'new' | 'time') {
  const B = bookOf(g), first = people(g)[0]?.entity as Character | undefined; if (!first) return; const at = o.at === undefined ? standing(first).clone() : toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.checkpoint at'), S = g.ui?.shell; B.guns.clear()
  const who = people(g).map((p): Who => { const c = p.entity as Character; if (c.guns?.length) B.guns.set(c, [...c.guns]); return holdings(g, c) })
  B.note = { hurt: o.foes === 'hurt' || undefined, name, scene: g.sceneName, params: plain(g.sceneParams ?? {}) ?? {}, seed: g.seed, run: { mode: S?.run.mode?.id, level: S?.run.level?.id }, at: [at.x, at.y, at.z], yaw: o.yaw ?? facing(first), who, state: plain(g.state) ?? {}, kits: plain(keepsOf(g).all()), papers: plain((g.session as any).$papers ?? []) ?? [], films: [...g.session.$films ?? []], built: B.sign, gone: B.built.flatMap((e, i) => e.alive ? [] : [i]), open: B.built.flatMap((e, i) => (e as any).key && (e as any).locked === false || (e as any).kind && (e as any).shelf && (e as any).done ? [i] : []), goal: g.hud?.quest, ...(auto ? { auto: true } : {}) }
  B.falls = 0; ease(g, false); B.auto.at = g.time; B.auto.stood.copy(first.pos); if (!auto) { B.named = B.note; (g.session as any).$points = true }
  g.state.$checkpoint = [at.x, at.y, at.z, B.note.yaw]; if (!g.demo && (!auto || g.config.checkpoints || (g.session as any).$points)) g.save.$point = B.note; if (auto === 'first' /* where the game begins */ || o.quiet) return /* nobody needs to hear of it */; if (!auto || auto === 'new' && g.time - B.told > 75) { B.told = g.time; g.hud?.toast(S?.word('kept') ?? '', { icon: 'flag' }); g.sfx?.('checkpoint', { volume: 0.5 }) } g.emit('checkpoint', name, auto ? 'by itself' : undefined)
}
/** @internal Somebody stands there again, alive and with what they had: at least that, for in the same round (same) they may have found more since. mine: the guns themselves. */
export function restore(g: Game, c: Character, w: Who, at: { x: number; y: number; z: number }, yaw: number, same: boolean, mine?: Gun[]) {
  c.hiding?.data.$hideout?._lift(); if (!c.alive) c.revive?.(); (c as any).cure?.(); c.hp = Math.max(Math.min(w.hp, c.maxHp), Math.ceil(c.maxHp * 2 / 3)); if (c.maxStamina) c.stamina = c.maxStamina
  c.vel.set(0, 0, 0); c.pos.set(at.x, at.y + 0.02, at.z); c.yaw = yaw; c._snap(); c.safe = Math.max(c.safe, 3); if (c.steers === false && !g.filming) c.steers = true
  const rig = g.players.find((p) => p.entity === c)?.camera; if (rig && (rig.mode === 'third' || rig.mode === 'first')) { rig.yaw = yaw; rig.pitch = rig.mode === 'first' ? 0 : rig.pitch } rig?.cut()
  if (w.guns.length && c.arm) {
    c.guns ??= []; if (same) for (const x of mine ?? []) if (!c.guns.includes(x)) c.guns.push(x)
    const used = new Set<Gun>(); for (const n of w.guns) { let x = c.guns.find((q) => !used.has(q) && q.o.kind === n.kind && q.name === n.name); if (!x) { const { kind, ...rest } = back(n.o); x = c.arm({ ...rest, kind, ...(typeof rest.model === 'string' ? {} : { model: undefined }) }) } used.add(x); const spare = n.spare < 0 ? Infinity : n.spare; x.loaded = same ? Math.max(x.loaded, n.loaded) : n.loaded; x.spare = same ? Math.max(x.spare, spare) : spare; x.reloading = 0 }
    const hand = c.guns[Math.max(0, w.hand)]; if (w.hand >= 0 && hand && c.gun !== hand) c.draw(hand); else c._carry()
  }
  if (w.torch && c.torch) { const t = g.torches.get(c) ?? c.torch(); t.charge = Math.max(same ? t.charge : 0, w.torch.charge, 0.4); if (same) t.on = t.on || w.torch.on; else t.on = w.torch.on }
  refill(g, c, w.pocket, same)
}
/** Gives everybody what they had, side by side at one place. */
function give(g: Game, N: Note, same: boolean) {
  people(g).forEach((p, i) => { const c = p.entity as Character, w = N.who[i] ?? N.who[0]; if (!w || !c) return; const side = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.9 : 0; restore(g, c, w, { x: N.at[0] + Math.cos(N.yaw) * side, y: N.at[1], z: N.at[2] - Math.sin(N.yaw) * side }, N.yaw, same, bookOf(g).guns.get(c)) })
}
const flags = (g: Game) => { const o: any = {}; for (const k in g.state) if (k[0] !== '$' && (typeof (g.state as any)[k] === 'boolean' || typeof (g.state as any)[k] === 'string')) o[k] = (g.state as any)[k]; return o }
/** What the game noted down at a death, such as "dead" or "caught", is taken back. Numbers stay: it may count its tries. */
function unsay(g: Game, B: Book) {
  const old = B.alive, S = g.state as any; B.alive = undefined; if (!old) return
  for (const k of Object.keys(S)) if (k[0] !== '$' && (typeof S[k] === 'boolean' || typeof S[k] === 'string') && S[k] !== old[k]) { if (k in old) S[k] = old[k]; else delete S[k] }
}
const _o = new Vector3(), _p = new Vector3()
/** @internal Whoever hunted thinks of nothing any more. fresh: a boss begins his fight anew. */
export function settles(b: Brain, fresh: boolean) { b.cancel(); b.done(); b.senses.target = undefined; b.senses.sees = false; b.senses.sure = 0; b.senses.seenAt = -1e9; if (b.level !== 'calm') b.senses.set('calm'); b.act = null; b.e._legs?.stop(); if (fresh && b.mem.phase !== undefined) { b.mem.begun = false; b.mem.step = 0 } }
/** Whoever hunted goes back to its place and thinks of nothing: not within ten metres, not in sight, and for two seconds it notices nobody. */
function calm(g: Game, N: Note) {
  const at = new Vector3(...N.at), sees = (p: Vector3) => g.physics.clear(_o.copy(at).setY(at.y + 1.5), _p.copy(p).setY(p.y + 1.2), []) && (at.distanceTo(p) < 30 && Math.abs(angleTo(N.yaw, yawOf(p.x - at.x, p.z - at.z))) < 1 || at.distanceTo(p) < 14), ok = (p: Vector3) => at.distanceTo(p) >= 12 && !sees(p); 
  const put = (e: Entity, home: Vector3, yaw?: number) => {
    let to = home; if (!ok(home)) { let most = -Infinity; for (let i = 0; i < 24 && most < 100; i++) { const p = g.nav.random(i % 2 ? home : at, 14 + i * 1.5, { as: e } as any); if (!p) continue; const d = at.distanceTo(p), s = (d >= 12 ? 50 : d) + (sees(p) ? 0 : 60) - home.distanceTo(p) * 0.2; if (s > most) { most = s; to = p.clone() } } }
    if (!N.hurt && e.maxHp > 0) { e.hp = e.maxHp; (e as any)._beaten = false; (e as any).cure?.() } e.emit('reset')
    if (to.distanceTo(e.pos) > 0.3) { e.pos.copy(to); if (yaw !== undefined) e.yaw = yaw; (e as any)._snap?.() } e.vel?.set(0, 0, 0)
  }
  for (const b of g.ai?.brains ?? []) { if (!b.on || !b.e.alive || b.e.parent || !people(g).some((p) => b.hostile(p.entity!)) || b.def.peaceful) continue; settles(b, !N.hurt); if (b.e._legs) put(b.e, b.home.clone(), b.homeYaw) }
  // Creatures that the game moves itself.
  for (const e of [...g.entities] as any[]) { if (e.brain || e.player || !e.alive || e.parent || !(e.data.$bit || e.actor && (e.is('enemy') || /^(foe|enemy)$/.test(e.team ?? '')))) continue; const P = bookOf(g).places.get(e); if (e.actor || e._legs || P && P[0].distanceTo(e.pos) > 0.5) put(e, (P?.[0] ?? e.pos).clone(), P?.[1]) }
}
/** Is anybody near who means harm, also of those the game moves itself? */
const watched = (g: Game, me: Entity) => g.time - (me.data.$hurtAt ?? -99) < 8 || g.entities.some((e: any) => e.alive && e !== me && !e.player && (e.data.$bit && e.body?.kind !== 'static' || e.brain && e.brain.level === 'alert' && e.brain.target === me || e.actor && !e.brain && e.is('enemy')) && e.dist(me) < 12)
/** An aim reached, a room entered for the first time, or a hundred seconds gone: whoever dies then has lost little. */
function byItself(g: Game, B: Book) {
  if (!(g.config.checkpoints ?? g.render?.lookName === 'horror') || g.demo || g.over || g.filming || B.wait || B.coming !== undefined || g.net?.session?.on) return; const all = people(g), me = all[0]?.entity as Character | undefined; if (all.length !== 1 || !me) return
  for (const e of g.entities as any[]) if ((e.actor || e._legs) && !e.player && !B.places.has(e)) B.places.set(e, [e.pos.clone(), e.yaw])
  const A = B.auto, goal = g.hud?.quest?.text ?? '', since = g.time - A.at; let room: any, fresh = false; for (const l of (g as any)._levels?.() ?? []) room ??= l.roomAt(me.pos); if (room && !A.rooms.has(room)) { fresh = A.rooms.size > 0; if (!fresh || since > 25) A.rooms.add(room) }
  const aim = !!A.goal && goal !== A.goal && since > 8, why = B.note && !aim && !(fresh && since > 25) ? since > 100 && me.pos.distanceTo(A.stood) > 5 ? 'time' as const : undefined : !B.note && g.time < 3 ? undefined : 'new' as const; if (!why) return
  if (!me.alive || me.hiding || me.grounded === false || me.steers === false || me.parent || me.hp < me.maxHp * 0.25 || g.ui?.busy || hunted(g) || watched(g, me)) return
  A.goal = goal; keep(g, B.note && typeof room?.name === 'string' ? room.name : '', {}, B.note ? why : 'first')
}

/** @internal */
export function installPoints(g: Game) {
  g.checkpoint = ((at: Place | string, o?: number | CheckpointOptions) => {
    if (typeof at !== 'string') { const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.checkpoint'); g.state.$checkpoint = [p.x, p.y, p.z, (o as number) ?? null]; return }
    if (!at.trim()) fail('g.checkpoint() needs a name.', "Example: g.checkpoint('Ward 6').") ; check((o ?? {}) as object, 'CheckpointOptions', 'g.checkpoint'); bookOf(g).wait = { name: at, o: { ...(o as CheckpointOptions) } }; if ((o as CheckpointOptions)?.at === undefined) { const e = people(g)[0]?.entity; if (e) bookOf(g).wait!.o = { yaw: facing(e as Character), ...(o as CheckpointOptions), at: standing(e).clone() } }
  }) as Game['checkpoint']
  Object.defineProperty(g, 'continued', { get: () => { const B = bookOf(g); B.read = true; return B.from?.name }, configurable: true })
}
/** @internal a scene begins, perhaps in the middle */
export function pointsStart(g: Game) {
  const B = bookOf(g); B.note = B.named = B.wait = B.from = B.coming = B.alive = undefined; B.falls = 0; B.told = -99; B.places.clear(); B.auto = { at: g.time, goal: '', rooms: new Set(), stood: new Vector3() }; fairStart(g); g.on('hurt', (e: Entity) => { if ((e as any).player && !(e as any).player.bot && e.hp <= 0) B.alive = flags(g) }); g.on('death', (e: Entity) => { if ((e as any).player && !(e as any).player.bot) B.falls++ }); B.read = false; B.guns.clear(); B.built = []; const P = g.sceneParams; if (P?.$from) { B.from = P.$from as Note; delete P.$from; if (!('seed' in B.from.params)) delete P.seed; pour(g.state, B.from.state); (g.session as any).$papers = back(B.from.papers); if (B.from.films) g.session.$films = [...B.from.films] }
  // One that still waits until nobody hunts is kept when somebody leaves meanwhile: they have come that far.
  g.onEnd(() => { const W = B.wait; if (W && !g.over && !g.demo && people(g).every((p) => p.entity!.alive)) { B.wait = undefined; keep(g, W.name, { ...W.o, quiet: true }) } })
  const S = g.ui?.shell; if (!S) return; const i = S.items.findIndex((x) => x.id === 'continue'); if (i >= 0) S.items.splice(i, 1); const N = g.save.$point as Note | undefined
  if (N && g.sceneTable()[N.scene]) S.items.push({ id: 'continue', label: S.word('continue'), icon: 'flag', note: N.name, order: -1, run: () => { const modes = S.o.modes, mode = modes.find((m) => String(m.id) === String(N.run.mode)), list = (mode?.levels || S.o.levels) as typeof S.run.list; S.run = { mode, level: list.find((l) => String(l.id) === String(N.run.level)), list }; follow(g, JSON.parse(JSON.stringify(N))) } })
}
/** @internal the scene is built: what was taken by then goes, what they had comes */
export function pointsReady(g: Game) {
  const B = bookOf(g), N = B.from; B.built = g.entities.filter((e) => !(e as any).player && e.life === Infinity); B.sign = `${B.built.length}|${B.built.reduce((h, e) => { for (const ch of `${e.name}${[...e.tags][0] ?? ''}`) h = (h * 31 + ch.charCodeAt(0)) | 0; return h }, 7)}`; if (!N) return
  if (B.sign === N.built) { for (const i of N.open) { const e = B.built[i] as any; if (e.shelf) e.set(true); else e.locked = false } for (const i of N.gone) { const e = B.built[i]; if (g.entities.includes(e)) g._remove(e, true) } }
  pour(g.state, N.state); if (N.kits) keepsOf(g).give(back(N.kits)); give(g, N, false); B.note = N; for (const p of people(g)) p.entity!.data.$stays = true; for (const p of people(g)) if (p.entity && (p.entity as Character).guns) B.guns.set(p.entity, [...(p.entity as Character).guns]); g.state.$checkpoint = [...N.at, N.yaw]; if (N.goal && !B.read) { const { text, ...o } = N.goal; g.hud?.goal(text, o as HudGoalOptions) } g.emit('resume', N.name)
}
const follow = (g: Game, N: Note) => g.ui.shell.go(N.scene, { ...back(N.params), seed: N.seed, $from: N })
/** @internal where "Try again" leads, if somewhere else than to the beginning */
export const pointName = (g: Game) => noteOf(g)?.name
/** One the engine made is for those who died. Who ran out of time begins again, or where the game itself said. */
const noteOf = (g: Game) => { const B = bookOf(g); return B.note?.auto && people(g).some((p) => p.entity!.alive) ? B.named : B.note }
/** @internal Goes on from the last checkpoint: here in the same world, online in a new one, built alike on every machine. */
export function resume(g: Game) {
  const B = bookOf(g), N = B.note = noteOf(g); if (!N || B.coming !== undefined) return; if (g.net?.session?.on) { follow(g, N); return } g.emit('fade', 'out', 0.35); B.coming = 0.42
}
/** @internal */
export function pointsTick(g: Game, dt: number) {
  const B = bookOf(g)
  if (B.coming !== undefined && (B.coming -= dt) <= 0) { B.coming = undefined; const N = B.note!; g.over = g.won = false; g.ui.shell.back(); give(g, N, true); g.ai?.calm(2.5); if (B.falls >= 3) ease(g, true); unsay(g, B); calm(g, N); if (N.kits) keepsOf(g).again(back(N.kits)); for (const p of people(g)) p.data.$let = g.time /* what was held at the death is let go first */; g.emit('fade', 'in', 0.45); g.emit('resume', N.name) }
  if (g.clock.tick % 30 === 0) byItself(g, B); if (B.note && g.clock.tick % 6 === 0 && !g.over && people(g).every((p) => p.entity!.alive)) B.alive = flags(g)
  const W = B.wait; if (!W || g.over || g.clock.tick % 6) return; if (people(g).some((p) => !p.entity!.alive) || hunted(g)) return; B.wait = undefined; keep(g, W.name, W.o)
}
/** @internal the story is told: nothing to continue */
export function pointsWon(g: Game) { const N = g.save.$point as Note | undefined; if (N && N.scene === g.sceneName) delete g.save.$point }
