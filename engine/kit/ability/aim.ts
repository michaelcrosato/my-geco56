// Where a power is to strike, on every device: a mark that goes with the mouse, with a finger pulled out of the button, or with the stick, and jumps to where
// it makes sense. This is the part that counts: it runs in steps and knows only what travels with the input, so it is the same on every machine.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { Entity } from '../../core/entity'
import { check, fail, guard, suggest } from '../../core/errors'
import { angleTo, clamp, toVec, yawOf, type Place, type Tint } from '../../core/math'
import { radiusOf } from '../../ai/body'

export interface AimOptions {
  /** 'circle' a round place, 'line' a lane that begins at whoever aims, 'cone' a fan before them. Default 'circle'. */
  shape?: 'circle' | 'line' | 'cone'
  /** Metres: radius of a circle, length of a cone, [width, length] of a line. Default 2.5 for a circle, 8 for a cone, [1.6, 12] for a line. */
  size?: number | [number, number]
  /** Width of a cone in radians. Default 1.2. */
  angle?: number
  /** Metres from whoever aims to the middle of a circle, at most. Default 12; on a board, where nobody stands, as far as it goes. */
  reach?: number
  /** Where it starts: somebody, or a place. Default whoever aims. */
  from?: Entity | Place
  /** How fast the game runs meanwhile. Default 0.35, about a third. Only for somebody who plays alone: with others at the same game nothing slows down. */
  slow?: number
  /** What the mark jumps to when it comes near: a tag, 'road' for the roads of a board, false for nothing, or your own (at) => place. Default whoever is hostile, so that it catches as many as it can, and roads where there is a g.siege. */
  snap?: string | false | ((at: Vector3) => Place | null | undefined)
  /** May it go there? False or the reason why not turn the mark red: (at) => at.y > 0 || 'Not into the water'. */
  valid?: (at: Vector3) => boolean | string
  /** Walls stop the mark. Default true, false for what comes from above. */
  walls?: boolean
  /** Seconds until it strikes: the mark goes ahead of whoever is on the move. Default 0. */
  lead?: number
  /** What a short press of the button does: 'go' uses it at once, at the crosshair or the best place near; 'stay' keeps the mark until a click, a touch or the bottom button says where. Holding the button and letting go always works. Default 'stay' in games made for pointing, else 'go'. */
  tap?: 'go' | 'stay'
  /** Colour of the mark. Default the accent colour, with several players at one screen their own. */
  color?: Tint
}
/** Metres by which a mark goes aside for a better place, and the angle for lanes and cones. */
const NEAR = 1.4, TURN = 0.2
/** A press shorter than this, in real seconds, is a tap. */
export const TAP = 0.24
const _v = new Vector3(), _w = new Vector3(), _d = new Vector3()

/** Is b somebody a would strike? Whoever is an enemy, or of another team. */
export const hostile = (a: Entity | undefined, b: Entity) => b !== a && b.alive && (b.maxHp > 0 || !!(b as any).player) && !(a?.team && b.team === a.team) && (b.is('enemy') || !!a?.team && !!b.team && b.team !== 'neutral')
/** Where somebody will be in some seconds, on a road or on foot. */
function soon(e: Entity, seconds: number, out: Vector3) {
  out.copy(e.parent ? e.place : e.pos); if (!(seconds > 0)) return out; const f = e._route; if (f) return out.copy(f.r.at(e.along + (f.o.speed ?? 2) * e.haste * e._slow * seconds).pos)
  return out.addScaledVector(e.vel, seconds)
}
/** The floor below a height: of a level, of a thing, of the land. */
export function floorAt(g: Game, x: number, z: number, top: number, ignore?: Entity): number | undefined { const h = g.physics.ground(x, z, top, ignore)?.y, t = g.terrainHeight?.(x, z); return h === undefined ? t : t === undefined || t > top ? h : Math.max(h, t) }

export class Aiming {
  /** Where it strikes: the middle of a circle, the far end of a lane or a cone. */ readonly at = new Vector3()
  /** Where it starts, if it starts somewhere, and the way it goes from there. */ readonly start = new Vector3(); readonly way = new Vector3(0, 0, 1)
  readonly shape: 'circle' | 'line' | 'cone'; /** Radius of a circle, else the length; and the width of a lane. */ readonly r: number; readonly w: number; readonly half: number; readonly reach: number
  /** Whom it would strike now. */ caught: Entity[] = []
  /** Can it go there, and if not, why. */ ok = true; why = ''
  /** The mark has jumped to something. */ snapped?: Entity | 'place'; /** Nothing is held: it goes on until they say so. */ stays: boolean
  /** Real seconds since it began. */ t = 0; /** What moves the mark. */ by: 'point' | 'stick' | '' = ''
  private raw = new Vector3(); private rel = new Vector3(); private yaw = 0; private px = 0; private py = 0; private pushed = 0; private free: boolean; private from?: Entity; private spot?: Vector3; private asked = new Vector3(Infinity); private first = true
  constructor(readonly g: Game, readonly p: Player, readonly o: AimOptions, /** The action that is held for it. */ readonly own: string | undefined, where: string) {
    const { shape = 'circle', size, from } = o; this.shape = shape; if (!['circle', 'line', 'cone'].includes(shape)) fail(`${where}: there is no shape "${shape}".`, suggest(shape, ['circle', 'line', 'cone']) || "Use 'circle', 'line' or 'cone'.")
    this.r = Array.isArray(size) ? size[1] : size ?? { circle: 2.5, line: 12, cone: 8 }[shape]; this.w = Array.isArray(size) ? size[0] : 1.6; this.half = (o.angle ?? 1.2) / 2; if (!(this.r > 0)) fail(`${where}: size is ${JSON.stringify(size)}.`, 'It is metres above 0: 2.5 for a circle, [1.6, 12] for a lane.')
    if (from instanceof Entity) this.from = from; else if (from !== undefined) this.spot = toVec(from, new Vector3(), (x, z) => g.groundAt(x, z), `${where} from`).clone(); else this.from = p.entity
    if (shape !== 'circle' && !this.from && !this.spot) fail(`${where}: a ${shape} has to start somewhere, and ${p.name} has no hero.`, "Say from where: { shape: 'line', from: tower }.")
    this.reach = shape === 'circle' ? o.reach ?? (this.from || this.spot ? 12 : Infinity) : this.r; this.free = !this.from && !this.spot; this.stays = !own; this.yaw = p.input.yaw; const P = p.input.pointer; this.px = P.x; this.py = P.y
    if (o.snap === 'road' && !this.roads.length) fail(`${where}: snap is 'road', but there is no road.`, 'Make a board with one, g.board({ paths: […] }), or give your own: snap: (at) => place.')
  }
  /** The mark appears: where it does most, until somebody points. */
  begin() { this.raw.copy(this.best() ?? this.ahead()); this.keep(); this.step(0); return this }
  /** Who aims, if it is somebody. */ get who(): Entity | undefined { return this.from }
  /** @internal is there anybody to hold a mark, and does the game go on? */ get gone() { return this.g.over || !!this.from && (!this.from.alive || !this.g.entities.includes(this.from)) }
  private get roads() { const { g } = this; return (g.sieges?.[0]?.roads ?? g.boards?.[0]?.routes ?? []) }
  private get origin(): Vector3 | undefined { return this.from ? this.start.copy(this.from.parent ? this.from.place : this.from.pos) : this.spot ? this.start.copy(this.spot) : undefined }
  /** Where the mark is counted from somebody, it goes along with them. */ private keep() { const o = this.origin; if (o) this.rel.copy(this.raw).sub(o) }
  /** Whom it goes for. */
  private get prey(): Entity[] { const { g } = this, { snap } = this.o; if (typeof snap === 'string' && snap !== 'road') return (g.all(snap) as Entity[]).filter((e) => e !== this.from); const me = this.from ?? this.p.entity, own = this.from; return g.entities.filter((e) => e !== own && hostile(me, e)) }

  // ---- where a mark does most ----
  /** Is a place in what it strikes, if it stood there? extra: half the width of who stands at the place. */
  private holds(at: Vector3, way: Vector3, q: Vector3, extra: number) {
    if (this.shape === 'circle') return Math.hypot(q.x - at.x, q.z - at.z) <= this.r + extra; const x = q.x - this.start.x, z = q.z - this.start.z, along = x * way.x + z * way.z, side = Math.abs(x * way.z - z * way.x), d = Math.hypot(x, z)
    return this.shape === 'line' ? along >= -extra && along <= this.r + extra && side <= this.w / 2 + extra : d <= this.r + extra && Math.atan2(side, along) <= this.half + Math.asin(Math.min(1, extra / Math.max(d, 1e-3)))
  }
  private count(at: Vector3, way: Vector3, all: { e: Entity; q: Vector3 }[]) { let n = 0; for (const { e, q } of all) if (this.holds(at, way, q, Math.min(0.6, radiusOf(e)) * 0.6)) n += e.is('boss') ? 1.5 : 1; return n }
  private there(): { e: Entity; q: Vector3 }[] { const lead = this.o.lead ?? 0; return this.prey.map((e) => ({ e, q: soon(e, lead, new Vector3()) })) }
  /** The best place of all within reach, for whoever does not point: where it catches most, of those the nearest and before them rather than behind. */
  best(all = this.there()): Vector3 | undefined {
    const o = this.origin, yaw = this.p.input.yaw; if (typeof this.o.snap === 'function' || this.o.snap === false) return; let top = 0, best: Vector3 | undefined
    for (const { q } of all) {
      const d = o ? Math.hypot(q.x - o.x, q.z - o.z) : 0, l = d || 1; if (d > this.reach + (this.shape === 'circle' ? this.r * 0.4 : 0)) continue; if (o) _w.set((q.x - o.x) / l, 0, (q.z - o.z) / l)
      const n = this.count(q, _w, all) - (o ? 0.03 * d + 0.12 * Math.abs(angleTo(yaw, yawOf(_w.x, _w.z))) : 0); if (n > top) { top = n; best = q }
    } return best?.clone()
  }
  /** Without anybody to strike: a little before them, or on the road where most of it has been walked. */
  private ahead(): Vector3 {
    const o = this.origin, { g } = this; if (o) { const y = this.p.entity === this.from ? this.p.input.yaw : this.from?.yaw ?? 0, d = Math.min(this.reach * 0.6, 6); return new Vector3(o.x + Math.sin(y) * d, o.y, o.z + Math.cos(y) * d) }
    const r = this.roads[0]; if (r) return r.at(r.length * 0.6).pos.clone(); const P = this.p.input.pointer; return P.active ? P.ground.clone() : new Vector3(0, g.groundAt(0, 0), 0)
  }
  /** Goes aside to where it makes sense, if that is near. */
  private jump(at: Vector3, all: { e: Entity; q: Vector3 }[]): void {
    const { snap } = this.o, had = this.snapped; this.snapped = undefined; if (snap === false) return
    if (typeof snap === 'function') { const to = guard('aim snap', () => snap(at)); if (to) { toVec(to, _v, (x, z) => this.g.groundAt(x, z), 'aim snap'); if (_v.distanceToSquared(at) > 1e-4) this.snapped = 'place'; at.copy(_v) } return }
    if (this.shape !== 'circle') {
      const way = this.way, here = this.count(at, way, all); let top = here + 0.3, to: Vector3 | undefined
      for (const { e, q } of all) { const x = q.x - this.start.x, z = q.z - this.start.z, d = Math.hypot(x, z); if (d > this.r + 0.5 || d < 0.2) continue; const off = Math.abs(angleTo(yawOf(way.x, way.z), yawOf(x, z))) * (e === had ? 0.75 : 1); if (off > Math.max(TURN, 0.9 / d)) continue; _w.set(x / d, 0, z / d); const n = this.count(q, _w, all) + (e === had ? 0.25 : 0) - off; if (n > top || here > 0 && !to && n >= here && off > 0.01) { top = Math.max(top, n); to = q; this.snapped = e } }
      if (to) { way.set(to.x - this.start.x, 0, to.z - this.start.z).normalize(); at.set(this.start.x + way.x * this.r, at.y, this.start.z + way.z * this.r) } return
    }
    // Onto the road first, then along it.
    const road = snap === 'road' || snap === undefined && this.free && !!this.g.sieges?.length ? this.roads.map((r) => ({ r, ...r.near(at) })).sort((a, b) => a.dist - b.dist)[0] : undefined, near = NEAR + this.r * 0.35; let from = at
    if (road && road.dist < near + 0.8) { from = _d.copy(road.r.at(road.d).pos); this.snapped = 'place' }
    let top = this.count(from, this.way, all) + 0.15, to: Vector3 | undefined; for (const { e, q } of all) { const d = Math.hypot(q.x - at.x, q.z - at.z) * (e === had ? 0.7 : 1); if (d > near) continue; const n = this.count(q, this.way, all) + (e === had ? 0.25 : 0) - d / near * 0.3; if (n > top) { top = n; to = q; this.snapped = e } }
    if (to ?? this.snapped) at.set((to ?? from).x, at.y, (to ?? from).z)
  }

  // ---- every step ----
  /** real: the seconds that have passed for whoever holds the controller, however slowly the game runs. */
  step(real: number) {
    const { g, p, raw } = this, i = p.input, P = i.pointer, o = this.origin, push = Math.hypot(i.dir.x, i.dir.z); this.t += real; if (o) raw.copy(o).add(this.rel)
    // A mouse, a finger or the right stick points. Until the devices know that somebody aims, only a mouse counts, or a script.
    const mouse = p.device === 'keyboard' || p.device === 'bot', moved = Math.abs(P.x - this.px) + Math.abs(P.y - this.py) > 0.002, points = P.active && (i._marks || mouse && this.first && (i.view !== '' || moved || g.inputs.usesPointer)); this.px = P.x; this.py = P.y; if (i._marks) this.first = false
    if (points && !(this.by === 'stick' && !moved)) { raw.copy(P.ground); this.by = 'point' }
    // The stick moves it, quicker the longer it is pushed. Nobody walks meanwhile, and a view that turns takes the mark along.
    if (i._marks && push > 0.12 && p.device !== 'touch' && (this.free ? g.inputs.usesPointer : !P.active)) { this.by = 'stick'; this.pushed += real; const v = (this.free ? 13 : clamp(this.reach * 1.7, 7, 24)) * (0.4 + 0.6 * clamp(this.pushed / 0.25)) * real; raw.x += i.dir.x * v; raw.z += i.dir.z * v } else this.pushed = 0
    if (o && this.by !== 'point' && i.view === 'third') { const a = angleTo(this.yaw, i.yaw); if (Math.abs(a) > 1e-4) { const x = raw.x - o.x, z = raw.z - o.z, s = Math.sin(a), c = Math.cos(a); raw.x = o.x + x * c + z * s; raw.z = o.z + z * c - x * s } } this.yaw = i.yaw
    if (!P.active && i._marks && p.device !== 'touch') { i.dir.set(0, 0, 0); i.move.x = i.move.y = 0 }
    this.put(o); this.keep()
  }
  /** Finds out where the mark stands for the place that is pointed at. */
  private put(o: Vector3 | undefined) {
    const { g, at, raw, way } = this, all = this.there(), board = g.boards?.[0]; if (o) { const x = raw.x - o.x, z = raw.z - o.z, d = Math.hypot(x, z); if (d > 0.05) way.set(x / d, 0, z / d); if (d > this.reach) { raw.x = o.x + way.x * this.reach; raw.z = o.z + way.z * this.reach } } else if (board) { const [w, h] = board.size; raw.x = clamp(raw.x, 0.6 - w / 2, w / 2 - 0.6); raw.z = clamp(raw.z, 0.6 - h / 2, h / 2 - 0.6) }
    at.copy(raw); if (this.shape !== 'circle') at.set(o!.x + way.x * this.r, raw.y, o!.z + way.z * this.r); this.jump(at, all)
    if (o && this.shape === 'circle') { const x = at.x - o.x, z = at.z - o.z, d = Math.hypot(x, z); if (d > this.reach) { at.x = o.x + x / d * this.reach; at.z = o.z + z / d * this.reach } if (d > 0.05) way.set(x / d, 0, z / d) }
    // Not behind a wall: right before it.
    const top = o ? Math.max(o.y + 2.2, this.by === 'point' ? raw.y + 0.6 : -Infinity) : raw.y + 40; let y = floorAt(g, at.x, at.z, top, this.from)
    if (o && this.o.walls !== false) { const high = o.y + Math.min(1.4, ((this.from as any)?.height ?? 1.6) * 0.8), hit = this.wall(o, high, at, y ?? o.y); if (hit !== undefined && this.shape === 'circle') { const d = Math.max(0, hit - 0.35); at.x = o.x + way.x * d; at.z = o.z + way.z * d; y = floorAt(g, at.x, at.z, o.y + 2.2, this.from) } }
    at.y = y ?? (o?.y ?? raw.y); this.caught = all.filter(({ e, q }) => this.holds(at, way, q, Math.min(0.6, radiusOf(e)) * 0.6)).map((x) => x.e)
    // Nothing below for a long way: nobody lands there.
    const deep = this.shape === 'circle' && (y === undefined || !!o && y < o.y - 14); if (deep) { this.ok = false; this.why = ''; this.asked.setScalar(Infinity); return } const { valid } = this.o; if (!valid) { this.ok = true; return }
    if (this.asked.distanceToSquared(at) > 1e-4 || g.clock.tick % 10 === 0) { this.asked.copy(at); const r = guard('aim valid', () => valid(at.clone())); this.ok = r === true || r === undefined; this.why = typeof r === 'string' ? r : '' }
  }
  private wall(o: Vector3, high: number, at: Vector3, y: number): number | undefined { _v.set(o.x, high, o.z); _w.set(at.x - o.x, y + 0.7 - high, at.z - o.z); const d = Math.hypot(_w.x, _w.z), l = _w.length(); if (d < 0.3) return; const h = this.g.physics.ray(_v, _w, { max: l, ignore: this.from ? [this.from] : [], tag: '\u0000none' }); return h && h.dist < l - 0.3 ? h.dist * d / l : undefined }

  /** What they say on this step: do it, never mind, or nothing yet. */
  said(): 'go' | 'off' | undefined {
    const { g, own, stays } = this, i = this.p.input, has = (a: string) => a !== own && g.inputs.index.has(a), pressed = (a: string) => { i._own = true; try { return has(a) && i.pressed(a) } finally { i._own = false } }; if (i._off || this.gone || pressed('cancel')) return 'off'
    if (stays) return own && i.pressed(own) ? 'off' : i._go || i.pointer.tap || pressed('confirm') ? 'go' : undefined
    if (i._go) return 'go'; if (i.down(own!)) return
    // A short press: at once, or the mark stays until they have said where.
    if (this.t < TAP && !(this.p.device === 'touch' && this.by === 'point') && this.by !== 'stick' && (this.o.tap ?? (g.inputs.usesPointer ? 'stay' : 'go')) === 'stay') { this.stays = true; return } return 'go'
  }
}
/** Checks what somebody wrote, and says what is wrong with it. */
export const aimOf = (o: AimOptions | true | undefined, where: string): AimOptions => o === true || o === undefined ? {} : check(o, 'AimOptions', where)
