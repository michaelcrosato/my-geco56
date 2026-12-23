// Named checkpoints: what everybody had is kept, "Try again" goes on from there, and so does the title after the page was closed.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { toVec, type Place } from '../core/math'
import type { Character } from '../char/character'
import type { Gun } from './shooter'

export interface CheckpointOptions {
  /** Where they come back. Default: where the player stands. */ at?: Place
  /** Which way they look then, in radians. Default: the way they look now. */ yaw?: number
}
declare module '../game' {
  interface Game {
    /** Keeps everything under a name: g.checkpoint('Ward 6'). After that "Try again" goes on from there in the same world, and the title offers to continue, also on another day: place, health (never below two thirds), guns with their shots, torch, papers, g.state, what was taken or killed and which doors were unlocked. While something hunts the player near by it waits until that is over. With a place in front, g.checkpoint(shrine), only the place is remembered, for g.respawn(hero). */
    checkpoint(name: string, o?: CheckpointOptions): void
    checkpoint(at: Place, yaw?: number): void
    /** After Continue on the title: the name of the checkpoint this round goes on from, else undefined. Everything a checkpoint keeps is put back by itself when play has built the scene; use it to skip an intro or to set again what your code had changed by then: if (g.continued) gate.open(). */
    continued?: string
  }
}
interface GunNote { kind: string; name: string; loaded: number; spare: number; o: Record<string, unknown> }
interface Who { hp: number; guns: GunNote[]; hand: number; torch?: { charge: number; on: boolean } }
/** Everything in it is plain, so that it can be saved and sent. */
interface Note { name: string; scene: string; params: any; seed: number | string; run: { mode?: string | number; level?: string | number }; at: [number, number, number]; yaw: number; who: Who[]; state: any; papers: unknown[]; built: string; gone: number[]; open: number[]; goal?: { text: string; of?: string | number[][] } }
interface Book { note?: Note; /** The guns themselves, while the round lasts. */ guns: Map<Entity, Gun[]>; wait?: { name: string; o: CheckpointOptions }; built: Entity[]; sign: string; from?: Note; read?: boolean; coming?: number }
const books = new WeakMap<Game, Book>(), bookOf = (g: Game) => { let b = books.get(g); if (!b) books.set(g, b = { guns: new Map(), built: [], sign: '' }); return b }
const people = (g: Game) => g.players.filter((p) => p.entity instanceof Entity && !p.bot)

/** What can be written down of a value: numbers, words, lists and plain objects. */
function plain(v: any, deep = 0): any {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v; if (typeof v === 'number') return isFinite(v) ? v : v > 0 ? '$Infinity' : undefined; if (typeof v !== 'object' || deep > 6) return undefined
  if (Array.isArray(v)) { const l = v.map((x) => plain(x, deep + 1)); return l.some((x, i) => x === undefined && v[i] !== undefined) ? undefined : l } if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return undefined
  const o: any = {}; for (const [k, x] of Object.entries(v)) if (k[0] !== '$') { const y = plain(x, deep + 1); if (y !== undefined) o[k] = y } return o
}
const back = (v: any): any => v === '$Infinity' ? Infinity : Array.isArray(v) ? v.map(back) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v
/** Puts values back without replacing the lists and objects the game holds on to. */
function pour(into: any, from: any) { for (const [k, x] of Object.entries(from)) { const old = into[k]; if (Array.isArray(x) && Array.isArray(old)) old.splice(0, old.length, ...back(x)); else if (x && typeof x === 'object' && !Array.isArray(x) && old && Object.getPrototypeOf(old) === Object.prototype) pour(old, x); else into[k] = back(x) } }

/** Is somebody after a player, and near? */
const hunted = (g: Game) => (g.ai?.brains ?? []).some((b) => b.on && b.e.alive && b.level === 'alert' && b.target?.player && !b.target.player.bot && b.e.dist(b.target) < 18)
function keep(g: Game, name: string, o: CheckpointOptions) {
  const B = bookOf(g), first = people(g)[0]?.entity as Character | undefined; if (!first) return; const at = o.at === undefined ? first.pos.clone() : toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.checkpoint at'), S = g.ui?.shell; B.guns.clear()
  const who = people(g).map((p): Who => { const c = p.entity as Character, t = g.torches?.get(c); c.data.$stays = true /* its body waits, however long the end screen is read */; if (c.guns?.length) B.guns.set(c, [...c.guns]); return { hp: c.hp, guns: (c.guns ?? []).map((x) => ({ kind: x.o.kind, name: x.name, loaded: x.loaded, spare: isFinite(x.spare) ? x.spare : -1, o: plain(x.o) })), hand: c.gun ? c.guns.indexOf(c.gun) : -1, torch: t && { charge: t.charge, on: t.on } } })
  B.note = { name, scene: g.sceneName, params: plain(g.sceneParams ?? {}) ?? {}, seed: g.seed, run: { mode: S?.run.mode?.id, level: S?.run.level?.id }, at: [at.x, at.y, at.z], yaw: o.yaw ?? first.player?.camera.yaw ?? first.yaw, who, state: plain(g.state) ?? {}, papers: plain((g.session as any).$papers ?? []) ?? [], built: B.sign, gone: B.built.flatMap((e, i) => e.alive ? [] : [i]), open: B.built.flatMap((e, i) => (e as any).key && (e as any).locked === false ? [i] : []), goal: g.hud?.quest }
  g.state.$checkpoint = [at.x, at.y, at.z, B.note.yaw]; if (!g.demo) g.save.$point = B.note; g.hud?.toast(S?.word('kept') ?? 'Checkpoint', { icon: 'flag' }); g.sfx?.('checkpoint', { volume: 0.5 }); g.emit('checkpoint', name)
}
/** Gives everybody what they had: at least that, for in the same round they may have found more since. */
function give(g: Game, N: Note, same: boolean) {
  people(g).forEach((p, i) => {
    const c = p.entity as Character, w = N.who[i] ?? N.who[0]; if (!w || !c) return; if (!c.alive) c.revive?.(); (c as any).cure?.(); c.hp = Math.max(Math.min(w.hp, c.maxHp), Math.ceil(c.maxHp * 2 / 3)); if (c.maxStamina) c.stamina = c.maxStamina
    const side = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.9 : 0; c.vel.set(0, 0, 0); c.pos.set(N.at[0] + Math.cos(N.yaw) * side, N.at[1] + 0.02, N.at[2] - Math.sin(N.yaw) * side); c.yaw = N.yaw; c._snap(); c.safe = Math.max(c.safe, 3); if (c.steers === false && !g.filming) c.steers = true
    const rig = p.camera; if (rig && (rig.mode === 'third' || rig.mode === 'first')) { rig.yaw = N.yaw; rig.pitch = rig.mode === 'first' ? 0 : rig.pitch } rig?.cut()
    if (w.guns.length && c.arm) {
      const mine = bookOf(g).guns.get(c); c.guns ??= []; if (same) for (const x of mine ?? []) if (!c.guns.includes(x)) c.guns.push(x)
      const used = new Set<Gun>(); for (const n of w.guns) { let x = c.guns.find((q) => !used.has(q) && q.o.kind === n.kind && q.name === n.name); if (!x) { const { kind, ...rest } = back(n.o); x = c.arm({ ...rest, kind, ...(typeof rest.model === 'string' ? {} : { model: undefined }) }) } used.add(x); const spare = n.spare < 0 ? Infinity : n.spare; x.loaded = same ? Math.max(x.loaded, n.loaded) : n.loaded; x.spare = same ? Math.max(x.spare, spare) : spare; x.reloading = 0 }
      const hand = c.guns[Math.max(0, w.hand)]; if (w.hand >= 0 && hand && c.gun !== hand) c.draw(hand); else c._carry()
    }
    if (w.torch && c.torch) { const t = g.torches.get(c) ?? c.torch(); t.charge = Math.max(same ? t.charge : 0, w.torch.charge, 0.34); if (same) t.on = t.on || w.torch.on; else t.on = w.torch.on }
  })
}
/** Whoever hunted goes home and thinks of nothing. */
function calm(g: Game, at: number[]) { for (const b of g.ai?.brains ?? []) { if (!b.on || !b.e.alive || b.e.parent || (b.e.team && people(g).some((p) => p.entity!.team === b.e.team))) continue; b.senses.target = undefined; b.senses.sees = false; b.senses.sure = 0; b.senses.seenAt = -1e9; if (b.level !== 'calm') b.senses.set('calm'); b.act = null; b.e._legs?.stop(); if (Math.hypot(b.home.x - at[0], b.home.z - at[2]) > 5 && b.home.distanceTo(b.e.pos) > 2) { b.e.pos.copy(b.home); b.e.vel.set(0, 0, 0); b.e._snap() } } }

/** @internal */
export function installPoints(g: Game) {
  g.checkpoint = ((at: Place | string, o?: number | CheckpointOptions) => {
    if (typeof at !== 'string') { const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.checkpoint'); g.state.$checkpoint = [p.x, p.y, p.z, (o as number) ?? null]; return }
    if (!at.trim()) fail('g.checkpoint() needs a name.', "Example: g.checkpoint('Ward 6').") ; check((o ?? {}) as object, 'CheckpointOptions', 'g.checkpoint'); bookOf(g).wait = { name: at, o: { ...(o as CheckpointOptions) } }; if ((o as CheckpointOptions)?.at === undefined) { const e = people(g)[0]?.entity; if (e) bookOf(g).wait!.o = { yaw: (e as Character).player?.camera.yaw ?? e.yaw, ...(o as CheckpointOptions), at: e.pos.clone() } }
  }) as Game['checkpoint']
  Object.defineProperty(g, 'continued', { get: () => { const B = bookOf(g); B.read = true; return B.from?.name }, configurable: true })
}
/** @internal a scene begins, perhaps in the middle */
export function pointsStart(g: Game) {
  const B = bookOf(g); B.note = B.wait = B.from = B.coming = undefined; B.read = false; B.guns.clear(); B.built = []; const P = g.sceneParams; if (P?.$from) { B.from = P.$from as Note; delete P.$from; if (!('seed' in B.from.params)) delete P.seed; pour(g.state, B.from.state); (g.session as any).$papers = back(B.from.papers) }
  const S = g.ui?.shell; if (!S) return; const i = S.items.findIndex((x) => x.id === 'continue'); if (i >= 0) S.items.splice(i, 1); const N = g.save.$point as Note | undefined
  if (N && g.sceneTable()[N.scene]) S.items.push({ id: 'continue', label: S.word('continue'), icon: 'flag', note: N.name, order: -1, run: () => { const modes = S.o.modes, mode = modes.find((m) => String(m.id) === String(N.run.mode)), list = (mode?.levels || S.o.levels) as typeof S.run.list; S.run = { mode, level: list.find((l) => String(l.id) === String(N.run.level)), list }; follow(g, JSON.parse(JSON.stringify(N))) } })
}
/** @internal the scene is built: what was taken by then goes, what they had comes */
export function pointsReady(g: Game) {
  const B = bookOf(g), N = B.from; B.built = g.entities.filter((e) => !(e as any).player && e.life === Infinity); B.sign = `${B.built.length}|${B.built.reduce((h, e) => { for (const ch of `${e.name}${[...e.tags][0] ?? ''}`) h = (h * 31 + ch.charCodeAt(0)) | 0; return h }, 7)}`; if (!N) return
  if (B.sign === N.built) { for (const i of N.open) (B.built[i] as any).locked = false; for (const i of N.gone) { const e = B.built[i]; if (g.entities.includes(e)) g._remove(e, true) } }
  pour(g.state, N.state); give(g, N, false); B.note = N; for (const p of people(g)) p.entity!.data.$stays = true; for (const p of people(g)) if (p.entity && (p.entity as Character).guns) B.guns.set(p.entity, [...(p.entity as Character).guns]); g.state.$checkpoint = [...N.at, N.yaw]; if (N.goal && !B.read) g.hud?.goal(N.goal.text, N.goal.of ? { of: N.goal.of as string } : undefined); g.emit('resume', N.name)
}
const follow = (g: Game, N: Note) => g.ui.shell.go(N.scene, { ...back(N.params), seed: N.seed, $from: N })
/** @internal where "Try again" leads, if somewhere else than to the beginning */
export const pointName = (g: Game) => bookOf(g).note?.name
/** @internal Goes on from the last checkpoint: here in the same world, online in a new one, built alike on every machine. */
export function resume(g: Game) {
  const B = bookOf(g), N = B.note; if (!N || B.coming !== undefined) return; if (g.net?.session?.on) { follow(g, N); return } g.emit('fade', 'out', 0.35); B.coming = 0.42
}
/** @internal */
export function pointsTick(g: Game, dt: number) {
  const B = bookOf(g)
  if (B.coming !== undefined && (B.coming -= dt) <= 0) { B.coming = undefined; const N = B.note!; g.over = g.won = false; g.ui.shell.back(); give(g, N, true); calm(g, N.at); g.emit('fade', 'in', 0.45); g.emit('resume', N.name) }
  const W = B.wait; if (!W || g.over || g.clock.tick % 6) return; if (people(g).some((p) => !p.entity!.alive) || hunted(g)) return; B.wait = undefined; keep(g, W.name, W.o)
}
/** @internal the story is told: nothing to continue */
export function pointsWon(g: Game) { const N = g.save.$point as Note | undefined; if (N && N.scene === g.sceneName) delete g.save.$point }
