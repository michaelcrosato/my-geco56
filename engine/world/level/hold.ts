// A room that shuts behind the players and opens when the fight in it is won.
import { Entity } from '../../core/entity'
import { guard, report } from '../../core/errors'
import { Door } from './doors'
import type { Level, LevelHoldOptions } from './level'
import { DIRS, type LevelCell, type LevelRoom } from './map'
import { surfacesOf } from './surface'

export class LevelHold {
  /** 'open' before the fight, 'shut' during it, 'clear' when it is won. */ state: 'open' | 'shut' | 'clear' = 'open'
  private ways: LevelCell[]; private mine: Door[] = []; private bars: Door[] = []; private since = 0
  /** enter has run, what it began is still going on, and what it sends. */ private met = false; private busy = false; private coming: object[] = []; /** Everybody who was in the room while it was shut. */ private seen = new Set<Entity>()
  constructor(readonly level: Level, readonly room: LevelRoom, readonly o: LevelHoldOptions) {
    const s = level.read.storeys[room.floor]; this.ways = s.cells.filter((c) => (c.kind === 'door' || c.kind === 'arch') && c.ch !== '%' && [1, -1].some((k) => this.has(s.at(c.col + DIRS[c.dir][0] * k, c.row + DIRS[c.dir][1] * k)?.room)))
  }
  private has(r?: LevelRoom) { return !!r && r.main === this.room.main }
  /** In the room, or on its side of a doorway. */
  private holds(e: Entity) {
    const c = this.level.under(e.pos); if (!c || this.has(c.room)) return !!c; if (!this.ways.includes(c)) return false
    const [dx, dz] = DIRS[c.dir], s = this.level.read.storeys[c.floor], k = this.has(s.at(c.col + dx, c.row + dz)?.room) ? 1 : -1; return ((e.pos.x - c.pos.x) * dx + (e.pos.z - c.pos.z) * dz) * k > -0.3
  }
  /** Whoever has to be beaten and is in the room. */
  get foes(): Entity[] { return this.level.g.all(this.o.tag ?? 'enemy').filter((e) => e.alive && this.holds(e)) }
  /** Is the fight over? Not before every wave that enter sends has come. */
  private get won() { const ai = (this.level.g as any).ai; return !this.busy && !this.coming.some((w) => ai.coming.includes(w)) && !this.foes.length && (this.state === 'shut' || ![...this.seen].some((e) => e.alive)) }
  /** Shuts the doors now. */
  shut() {
    if (this.state !== 'open') return; const { level: l, room } = this, g = l.g as any; this.state = 'shut'; this.since = g.time
    for (const c of this.ways) {
      const own = l.doors.find((d) => d.pos.distanceToSquared(c.pos) < 0.05); if (own) { if (!own.locked) { own.lock(); this.mine.push(own) } continue }
      const q = l.shell.opening(c)!, d = new Door(g, { at: c.pos, rot: c.dir % 2 ? Math.PI / 2 : 0, size: [q.w, q.h], top: q.top, look: this.o.look ?? 'bars', seconds: 0.3 }, surfacesOf(g)); d.open(); d.t = 1; d.lock(); this.bars.push(d)
    }
    g.sfx?.('impact_metal', { at: this.ways[0]?.pos ?? room.center, pitch: 0.6 }); g.shake?.(0.25); g.emit('hold', room); if (this.met) return; this.met = true
    const were = [...g.ai?.coming ?? []], sent = () => { this.busy = false; this.coming = (g.ai?.coming ?? []).filter((w: any) => !were.includes(w) && w.total !== Infinity) }
    const r: any = this.o.enter && guard('level.hold enter', () => this.o.enter!(room)); sent()
    if (typeof r?.then === 'function' && !(r instanceof Entity)) { this.busy = true; r.then(sent, (e: unknown) => { sent(); report(e, 'level.hold enter') }) }
  }
  private free() { const g = this.level.g; for (const d of this.mine) { d.locked = false; d.open() } for (const d of this.bars) { d.locked = false; d.open(); g.after(1, () => d.remove()) } this.mine = []; this.bars = [] }
  /** Opens the doors, whether or not the fight is won. */
  open() {
    if (this.state === 'clear') return; const g = this.level.g as any; this.state = 'clear'; this.free()
    if (this.met) { if (g.players.filter((p: any) => !p.bot).length === 1) g.slowmo?.(0.35, 0.5); g.sfx?.('unlock', { at: this.room.center }); g.emit('clear', this.room); if (this.o.clear) guard('level.hold clear', () => this.o.clear!(this.room)) }
  }
  /** @internal The level goes, and its bars with it. */ end() { for (const d of this.bars) d.remove(); this.bars = [] }
  /** @internal */ tick() {
    const g = this.level.g; if (this.state === 'clear' || g.clock.tick % 10) return
    const who = g.players.map((p) => p.entity).filter((e): e is Entity => !!e && e.alive)
    if (this.state === 'shut') for (const e of this.foes) this.seen.add(e)
    if (this.met && g.time - this.since > 0.8 && this.won) { this.open(); return }
    // Whoever came back to life outside must be able to return to the fight.
    if (this.state === 'shut') { if (who.length && !who.some((e) => this.holds(e))) { this.state = 'open'; this.free() } return }
    if (!who.length || !who.every((e) => this.has(this.level.roomAt(e.pos)) && !this.ways.some((c) => Math.hypot(c.pos.x - e.pos.x, c.pos.z - e.pos.z) < 1.9))) return
    if (this.met || this.o.enter || this.foes.length) this.shut(); else this.state = 'clear'
  }
}
