// Rooms that are there twice, at two times: the same walls, the same things in the same places, what the years between them did to those, and the way from one time to the other.
import { Color, Matrix4, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { check, fail } from '../../core/errors'
import { clamp, Rng, toColor, toVec, type Place } from '../../core/math'
import { Dresser } from './dress'
import type { LampOptions } from './fixtures'
import { WALL } from './furniture'
import type { Level, LevelRoomOptions, PlaceOptions } from './level'
import type { LevelLamp } from './light'
import { DIRS, type LevelRoom } from './map'
import type { Still } from './mesh'
import type { LevelThing } from './things'

export interface LevelCrossOptions {
  /** Which time to go to, by the letter of its room, where there are more than two. Default the next one. */
  to?: string
  /** What the eye notices of it: 'flash' (default), 'dark' for a blink, or 'none'. */
  look?: 'flash' | 'dark' | 'none'
  /** What is heard: a sound of the library, or false for nothing. Default 'reverse_whoosh_medium_strong'. */
  sfx?: string | false
}
/** What years do to a room, 0 to 1 each; and the strength of its lamps. */
export interface Years { wear: number; blood: number; mould: number; light?: number; /** @internal How far its lamps lean to a warm white: rooms of a better time. */ warm?: number }
interface Pair { room: LevelRoom; of: LevelRoom; /** Metres, columns, rows and storeys from the first to this one. */ d: Vector3; by: [number, number, number]; /** Furnished as the first is, and not in a way of its own. */ same: boolean }
/** What was put into a room, in the order it came: a thing, or a lamp with what holds it. */
interface Put { name: string; x: number; y: number; z: number; yaw: number; t?: LevelThing; o?: PlaceOptions; lamp?: LampOptions; /** What a lamp hangs in, as it was drawn. */ stills?: Still[] }

/** What only lies about where nobody has cleaned for years. */
const LITTER = /^(papers|debris|bag_rubbish|tile_fallen|ceiling_gap|rubble|books_fallen|tray_fallen|shelf_fallen|panel_open|cables_floor)$/
const WHITE = new Color(1, 1, 1), DUST = new Color('#94897a'), TIP = Math.PI / 2
/** The cells of a room, by their places in it. */
const plan = (r: LevelRoom) => { const c0 = Math.min(...r.cells.map((c) => c.col)), r0 = Math.min(...r.cells.map((c) => c.row)); return { c0, r0, w: Math.max(...r.cells.map((c) => c.col)) - c0 + 1, h: Math.max(...r.cells.map((c) => c.row)) - r0 + 1, at: new Map(r.cells.map((c) => [`${c.col - c0},${c.row - r0}`, c.kind])) } }
const unlike = (a: ReturnType<typeof plan>, b: ReturnType<typeof plan>) => { for (const [k, v] of a.at) if (b.at.get(k) !== v) return k; return a.at.size === b.at.size ? undefined : [...b.at.keys()].find((k) => !a.at.has(k)) }

export class Twins {
  readonly pairs: Pair[] = []; private readonly by = new Map<LevelRoom, Pair>(); private readonly laid = new Map<LevelRoom, { put: Put[]; loose: [number, number] }>(); private log?: Put[]; private readonly letters = new Map<string, LevelRoom>()
  constructor(private readonly l: Level, asked: Record<string, string | LevelRoomOptions>) {
    const { read } = l, room = (ch: string) => read.marks.find((c) => c.ch === ch && c.room)?.room, own = new Set<LevelRoom>(), want = Object.entries(asked).flatMap(([ch, o]) => { const r = room(ch); if (r) { own.add(r); this.letters.set(ch, r) } return typeof o === 'object' && o?.twin !== undefined && r ? [{ ch, r, o, twin: o.twin }] : [] })
    for (const { ch, r, o, twin } of want) {
      let first = room(twin), from = twin; const where = `g.level rooms.${ch}.twin`; if (!first) return fail(`${where}: there is no "${twin}" in a room of the map.`, `Give the letter of the room that this one is at another time: rooms: { A: 'library', ${ch}: { twin: 'A', wear: 1 } }.`)
      for (const seen = new Set([ch]); !seen.has(from);) { seen.add(from); const up = asked[from]; if (typeof up !== 'object' || up.twin === undefined || !room(up.twin)) break; from = up.twin; first = room(from)! } if (first === r) fail(`${where}: "${ch}" and "${twin}" are the same room.`, 'Draw the room a second time, somewhere else on the map, and put the other letter into that one.')
      const a = plan(first), b = plan(r), k = unlike(b, a); if (k !== undefined) { const [c, y] = k.split(',').map(Number), is = (p: typeof a) => p.at.get(k) ?? 'wall'; fail(`${where}: the room of "${ch}" is not drawn like that of "${from}": ${a.w !== b.w || a.h !== b.h ? `it is ${b.w} × ${b.h} cells, the other ${a.w} × ${a.h}` : `${c + 1} to the right and ${y + 1} down in it is ${is(b)}, in the other ${is(a)}`}.`, 'Twins have the same floor, pillars and water. Only doors, windows and your own letters may differ.') }
      this.add(r, first, [b.c0 - a.c0, b.r0 - a.r0, r.floor - first.floor], o.theme === undefined || asked[from] === o.theme || (asked[from] as LevelRoomOptions)?.theme === o.theme, own)
    }
    for (const r of read.rooms) { const all = this.all(r); if (all.length > 1) r.twins = all.filter((q) => q !== r) }
  }
  /** A pair, and what lies behind its doors as far as that is drawn the same as well: so whole houses are there twice. */
  private add(room: LevelRoom, of: LevelRoom, by: [number, number, number], same: boolean, own: Set<LevelRoom>) {
    const { l } = this, S = l.read.storeys, d = room.cells[0].pos.clone().sub(S[of.floor].at(room.cells[0].col - by[0], room.cells[0].row - by[1])!.pos), todo: Pair[] = [{ room, of, d, by, same }], years = l.years[room.id]
    for (const p of todo) {
      if (this.by.has(p.room)) continue; this.by.set(p.room, p); this.pairs.push(p); l.years[p.room.id] ??= years && { ...years }; const at = l.years[p.room.id], gone = at ? at.wear - l.wearOf(p.of) : 0; if (at) { at.light ??= 1 - 0.4 * clamp(gone, 0, 1) + 0.55 * clamp(-gone, 0, 1) /* old lamps are dirty, and those of a better time burn brighter */; at.warm = 0.55 * clamp(-gone, 0, 1); const first = l.years[p.of.id]; if (first && gone > 0) first.warm = Math.max(first.warm ?? 0, 0.55 * clamp(gone, 0, 1)) }
      for (const c of p.room.cells) for (const [x, z] of DIRS) {
        let q = S[c.floor].at(c.col + x, c.row + z); if (q && !q.room) q = S[c.floor].at(c.col + x * 2, c.row + z * 2); const next = q?.room, was = q && S[c.floor - by[2]]?.at(q.col - by[0], q.row - by[1])?.room
        if (!next || !was || next === was || own.has(next) || this.by.has(next) || this.by.has(was) || this.pairs.some((o) => o.of === next) || next.cells.length !== was.cells.length || unlike(plan(next), plan(was)) !== undefined || S[c.floor].kind(c.col + x, c.row + z) !== S[c.floor - by[2]].kind(c.col + x - by[0], c.row + z - by[1])) continue
        l.years[was.id] ??= l.years[of.id] && { ...l.years[of.id]! }; todo.push({ room: next, of: was, d, by, same: true })
      }
    }
  }
  /** The room that it is at another time: itself, if it is none's twin. */ of(r: LevelRoom) { return this.by.get(r)?.of ?? r }
  /** Is it furnished like another? */ copy(r: LevelRoom) { return !!this.by.get(r)?.same }
  /** The same room at all its times. */ all(r: LevelRoom) { const o = this.of(r); return [o, ...this.pairs.filter((p) => p.of === o).map((p) => p.room)] }

  // ---- the same things ----
  /** Remembers what is put into a room from here on, if that is there a second time. */
  watch(r?: LevelRoom) { const { stills } = this.l; if (this.log) for (const x of this.laid.values()) if (x.put === this.log) x.loose[1] = stills.count; this.log = undefined; if (!r || !this.pairs.some((p) => p.of === r && p.same)) return; this.log = []; this.laid.set(r, { put: this.log, loose: [stills.count, stills.count] }) }
  note(p: Put) { this.log?.push(p) }
  /** A lamp takes the place of the thing that was put for it. */
  lamp(put: () => LevelLamp | undefined, p: Put) { const { log } = this, n = log?.length ?? 0, lamp = put(); if (log) { p.stills = log.slice(n).flatMap((q) => q.t?.stills ?? []); log.length = n; log.push(p) } return lamp }
  furnish() { this.watch(); for (const p of this.pairs) if (p.same) this.fill(p) }
  /** Puts the things of the first room into its twin, the way so many years have left them. */
  private fill({ room: r, of, d }: Pair) {
    const { l } = this, got = this.laid.get(of); if (!got) return; const D = new Dresser(l, r, l.space(r.floor)), rng = new Rng(`${l.seed}/years/${r.id}`), wear = l.wearOf(r), k = clamp(wear - l.wearOf(of), 0, 1), clean = wear < 0.25, S = D.space, was = l.space(of.floor), now = new Map<LevelThing, LevelThing | undefined>(), done = new Set<Still>()
    // A door of its own may be where something hangs or stands in the first room.
    const barred = (x: number, z: number, w: number, q: number, y: number, wall: boolean) => wall ? D.bays.some((b) => b.hole && b.hole.y1 > y && Math.abs((x - b.x) * b.nx + (z - b.z) * b.nz) < 0.5 && Math.abs((x - b.hole.cell.pos.x) * b.dx + (z - b.hole.cell.pos.z) * b.dz) < l.skin.door.w / 2 + w / 2) : !!(S.box(x, z, w / 2, q / 2, 0) & 2) && !(was.box(x - d.x, z - d.z, w / 2, q / 2, 0) & 2)
    for (const e of got.put) {
      let { name, x, y, z, yaw } = e; x += d.x; y += d.y; z += d.z; const base = e.lamp?.on ?? e.o?.on, on = base && now.get(base); for (const s of e.stills ?? []) done.add(s)
      if (e.lamp) { if (name === 'exit' || e.lamp.backup && clean || base && !on || base && k > 0.3 && rng.chance(k * 0.6)) continue; const hung = y - D.y > 1.3 && y - D.y < D.tall - 0.5; if (!barred(x, z, 0.4, 0.4, y - 0.2, hung)) D.level.fixture(name, x, y, z, yaw, r, { ...e.lamp, on }); continue }
      const t = e.t!, [w, h, q] = t.size, wall = WALL.has(name) || !!e.o!.pose && !base || l.g.assets.meta('model', name)?.mount === 'wall', hangs = wall || !!e.o!.top, tint = k > 0.05 ? toColor(e.o!.tint ?? WHITE, new Color()).multiply(_c.copy(WHITE).lerp(DUST, k * rng.range(0.35, 0.7))) : e.o!.tint; let o: PlaceOptions = { ...e.o, room: r.id, floor: r.floor, on, tint, ...(e.o!.of ? { of: r } : {}) }; for (const s of t.stills) done.add(s)
      if (LITTER.test(name) ? clean : !base && barred(x, z, w, q, y, wall) || base && !on && (!k || rng.chance(0.75))) continue
      if (clean && o.roll) { o.roll = 0; y = D.y }
      if (k > 0.05 && !LITTER.test(name)) {
        const floor = !base && !hangs && y < D.y + 0.05, heavy = w * h * q > 0.55 || Math.max(w, q) > 1.5, fall = (lies: boolean, bx: number, bz: number, reach: number) => { for (let i = 0; i < 5; i++) { const a = rng.range(0, 6.28), X = bx + Math.sin(a) * reach, Z = bz + Math.cos(a) * reach; if (S.box(X, Z, (lies ? h : w) / 2, q / 2, 0) & 7) continue; x = X; z = Z; y = D.y + (lies ? w / 2 : 0); yaw = rng.range(0, 6.28); o = { ...o, on: undefined, pose: undefined, roll: lies ? TIP : 0, solid: false, low: false }; return true } return false }
        if (base) { if (rng.chance(k * 0.5)) continue; if (!on || rng.chance(k * 0.4)) { const b = on ?? base, R = Math.max(b.size[0], b.size[2]) / 2 + 0.25; if (!fall(h > Math.max(w, q) * 1.1, b.pos.x + (on ? 0 : d.x), b.pos.z + (on ? 0 : d.z), R)) continue } else yaw += rng.range(-1, 1) * k }
        else if (hangs) { if (wall && rng.chance(k * 0.3)) continue; if (wall && !o.pose && !e.o!.stretch && w < 1.3 && rng.chance(k * 0.55)) o.pose = { size: t.size, k: o.scale ?? 1, pitch: 0, roll: rng.range(0.06, 0.3) * (rng.chance(0.5) ? 1 : -1), lift: 0, along: 0, aside: 0 } }
        else if (floor && !o.roll) { if (!heavy && rng.chance(k * 0.16)) continue; if (!heavy && h > 0.4 && h < 1.5 && rng.chance(k * 0.7)) fall(true, x, z, 0.3); else if (rng.chance(k * 0.5)) { const a = yaw + rng.range(-0.16, 0.16) * k * (heavy ? 0.6 : 2), s = rng.range(0, 0.14) * k, X = x + Math.sin(yaw) * s, Z = z + Math.cos(yaw) * s; if (!(S.box(X, Z, w / 2, q / 2, a) & 1)) { x = X; z = Z; yaw = a } } }
      }
      const c = l.place(name, x, y, z, yaw, o); if (!c) continue; now.set(t, c); c.twin ??= t; t.twin ??= c; if (!base && !hangs && y < D.y + 0.5 && (o.solid || o.low)) S.box(x, z, c.size[0] / 2, c.size[2] / 2, yaw, 4)
      // What glows in front of a screen went on with its power.
      const more = t.stills.slice(c.stills.length); if (more.length && k < 0.3 && c.stills[0]) c.stills.push(...l.stills.copy(more, _m.copy(t.stills[0].m).invert().premultiply(c.stills[0].m), r.id))
    }
    const loose = l.stills.between(...got.loose).filter((s) => s.room === of.id && !done.has(s) && !(k > 0.3 && rng.chance(k * 0.3))); l.stills.copy(loose, _m.makeTranslation(d.x, d.y, d.z), r.id);
  }

  // ---- from one time to the other ----
  private pick(r: LevelRoom, to?: string): LevelRoom | undefined { const all = this.all(r); if (all.length < 2) return; if (to === undefined) return all[(all.indexOf(r) + 1) % all.length]; const q = this.letters.get(to); if (!q) fail(`level.cross: there is no room "${to}".`, `Give the letter of a room: ${[...this.letters.keys()].join(', ')}.`); return all.find((o) => o === q) ?? all.find((o) => o !== r && this.together(o, q)) }
  /** Do two rooms belong to the same time: are they as far away from their firsts? */
  together(a: LevelRoom, b: LevelRoom) { const z = [0, 0, 0], p = this.by.get(a)?.by ?? z, q = this.by.get(b)?.by ?? z; return p.every((v, i) => v === q[i]) }
  private shift(r: LevelRoom) { return this.by.get(r)?.d ?? _zero }
  /** Where a place of one room lies in another that is the same. */ onto(p: Vector3, from: LevelRoom, to: LevelRoom) { return p.clone().sub(this.shift(from)).add(this.shift(to)) }
  /** The same place at another time, and the room it lies in. */
  place(p: Place, to?: string): { at: Vector3; room: LevelRoom } | undefined { const at = toVec(p, new Vector3()).clone(), r = this.l.roomAt(at) ?? this.l.under(at)?.room, q = r && this.pick(r, to); return q && q !== r ? { at: this.onto(at, r, q), room: q } : undefined }
  /** The time that a place belongs to: how far its rooms are from the first ones. */ private when(p: Vector3) { const c = this.l.under(p), r = this.l.roomAt(p) ?? c?.room ?? (c && DIRS.map(([x, z]) => this.l.read.storeys[c.floor].at(c.col + x, c.row + z)?.room).find((q) => q)); return r && (this.by.get(r) ?? { by: [0, 0, 0], d: _zero }) }
  /**
   * Of a place at another time than that in which somebody is, where it lies in his own: at is the same place in the same room, or where that would be; over is where he can go over to that time.
   * Nothing if there is no such thing between them.
   */
  apart(p: Vector3, from: Vector3): { at: Vector3; over?: Vector3 } | undefined {
    const there = this.when(p), here = this.when(from); if (!there || !here || there.by.every((v, i) => v === here.by[i])) return; const { l } = this, at = p.clone().sub(there.d).add(here.d), like = (r: LevelRoom, t: { by: number[] }) => (this.by.get(r)?.by ?? [0, 0, 0]).every((v, i) => v === t.by[i]), leads = (r?: LevelRoom) => !!r && like(r, here) && this.all(r).some((q) => like(q, there))
    const near = leads(l.roomAt(at)) ? at : leads(l.roomAt(from)) ? from.clone() : l.rooms.filter(leads).map((r) => l.nearest(r.center)).sort((a, b) => a.distanceToSquared(from) - b.distanceToSquared(from))[0]; return { at, over: near }
  }
  /** What a player did when somebody was last taken over: an action, a thing that he used. The computer does it alike. */ how?: { action?: string; thing?: Entity }
  cross(who: Entity | Entity[], o: LevelCrossOptions): LevelRoom | undefined {
    check(o, 'LevelCrossOptions', 'level.cross'); const { g } = this.l, list = [who].flat(), look = o.look ?? 'flash'; let into: LevelRoom | undefined, seen = false
    for (const p of g.players) if (p.entity && list.includes(p.entity)) { const thing = (p.data.$use as { e?: Entity } | undefined)?.e, action = g.inputs.actions.find((a) => p.input.pressed(a.name))?.name; if (thing || action) this.how = { action, thing: action && action !== 'interact' ? undefined : thing } }
    for (const e of list as any[]) {
      if (!e?.pos || !g.entities.includes(e)) fail('level.cross() needs somebody who is in the world.', "Example: if (g.input.pressed('cross')) level.cross(hero)."); const p = this.place(e.pos, o.to); if (!p) continue; into ??= p.room
      const from = e.pos.clone(), y = p.at.y, at = this.l.free(p.at, Math.min(0.35, e.radius ?? 0.35)) ? p.at : this.l.nearest(p.at, e.radius ?? 0.4).setY(y); e.pos.copy(at); e._snap?.(); this.l.moved(e)
      for (const { camera: c, local, bot } of g.players.filter((q) => q.entity === e || q.camera.target === e)) { c.three.position.add(at).sub(from); c.aim.add(at).sub(from); c.cut(); seen ||= local && !bot }
    }
    if (into) { if (seen) { this.l.fresh(); if (look !== 'none' && g.render.rigs.length < 2 /* it would blind the others */) g.flash(look === 'dark' ? '#000000' : '#f4f1ff', look === 'dark' ? 1 : 0.92, look === 'dark' ? 0.8 : 0.6) } if (o.sfx !== false) g.sfx(o.sfx ?? 'reverse_whoosh_medium_strong', { at: list[0], volume: 0.7 }) } return into
  }
}
const _c = new Color(), _m = new Matrix4(), _zero = new Vector3()
