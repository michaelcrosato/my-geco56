// A room that shuts behind the players and opens when the fight in it is won.
import type { Entity } from '../../core/entity'
import { guard } from '../../core/errors'
import { Door } from './doors'
import type { Level, LevelHoldOptions } from './level'
import { DIRS, type LevelCell, type LevelRoom } from './map'
import { surfacesOf } from './level'

export class LevelHold {
  /** 'open' before the fight, 'shut' during it, 'clear' when it is won. */ state: 'open' | 'shut' | 'clear' = 'open'
  private ways: LevelCell[]; private mine: Door[] = []; private bars: Door[] = []; private since = 0
  constructor(readonly level: Level, readonly room: LevelRoom, readonly o: LevelHoldOptions) {
    const s = level.read.storeys[room.floor]; this.ways = s.cells.filter((c) => (c.kind === 'door' || c.kind === 'arch') && c.ch !== '%' && [1, -1].some((k) => this.has(s.at(c.col + DIRS[c.dir][0] * k, c.row + DIRS[c.dir][1] * k)?.room)))
  }
  private has(r?: LevelRoom) { return !!r && r.main === this.room.main }
  /** Whoever has to be beaten and is in the room. */
  get foes(): Entity[] { return this.level.g.all(this.o.tag ?? 'enemy').filter((e) => e.alive && this.has(this.level.roomAt(e.pos))) }
  /** Shuts the doors now. */
  shut() {
    if (this.state !== 'open') return; const { level: l, room } = this, g = l.g as any; this.state = 'shut'; this.since = g.time
    for (const c of this.ways) {
      const own = l.doors.find((d) => d.pos.distanceToSquared(c.pos) < 0.05); if (own) { if (!own.locked) { own.lock(); this.mine.push(own) } continue }
      const q = l.shell.opening(c)!, d = new Door(g, { at: c.pos, rot: c.dir % 2 ? Math.PI / 2 : 0, size: [q.w, q.h], top: q.top, look: this.o.look ?? 'bars', seconds: 0.3 }, surfacesOf(g)); d.open(); d.t = 1; d.lock(); this.bars.push(d)
    }
    g.sfx?.('impact_metal', { at: this.ways[0]?.pos ?? room.center, pitch: 0.6 }); g.shake?.(0.25); g.emit('hold', room); if (this.o.enter) guard('level.hold enter', () => this.o.enter!(room))
  }
  /** Opens the doors, whether or not the fight is won. */
  open() {
    if (this.state === 'clear') return; const g = this.level.g as any, was = this.state; this.state = 'clear'; for (const d of this.mine) { d.locked = false; d.open() } for (const d of this.bars) { d.locked = false; d.open(); g.after(1, () => d.remove()) } this.mine = this.bars = []
    if (was === 'shut') { if (g.players.filter((p: any) => !p.bot).length === 1) g.slowmo?.(0.35, 0.5); g.sfx?.('unlock', { at: this.room.center }); g.emit('clear', this.room); if (this.o.clear) guard('level.hold clear', () => this.o.clear!(this.room)) }
  }
  /** @internal */ tick() {
    const g = this.level.g; if (this.state === 'clear' || g.clock.tick % 10) return
    if (this.state === 'shut') { if (g.time - this.since > 0.8 && !this.foes.length) this.open(); return }
    const who = g.players.map((p) => p.entity).filter((e): e is Entity => !!e && e.alive); if (!who.length || !who.every((e) => this.level.roomAt(e.pos) === this.room && !this.ways.some((c) => Math.hypot(c.pos.x - e.pos.x, c.pos.z - e.pos.z) < 1.9))) return
    if (this.o.enter || this.foes.length) this.shut(); else this.state = 'clear'
  }
}
