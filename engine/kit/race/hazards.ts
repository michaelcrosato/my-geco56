// Dangers that come and go in a race: what falls onto the road after a mark has warned of it, what bursts out of it, what walks across, what sweeps along it.
// Computer drivers see them as people do and steer round. The rules run in steps; what is seen follows them.
import { Mesh, Object3D, Quaternion, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { check, fail, pickNamed } from '../../core/errors'
import { clamp, Rng, yawOf } from '../../core/math'
import { figure, lives, type Figure } from '../figure'
import { egg, lathe, rbox, type P3 } from '../garage/bodyshop'
import type { Hazard } from './driver'
import type { Race, Racer } from './race'

/** Where a danger is, some seconds after it came. What is left out stays as it was. */
export interface DangerPlace { /** Along the track, 0..1. */ t?: number; /** Metres right of the middle. */ side?: number }
interface Common {
  /** What it looks like: a kind of creature ('crab'), { kind: 'crab', color: 'teal' }, a library name, a g.model, an entity, or a function that gives one. Default: something that suits the track. */
  model?: Figure
  /** Colour of its mark on the road, and of the ready-made look. */
  color?: string
  /** Metres it is high: whoever flies over that is safe. */
  tall?: number
  /** Upward speed of whoever is hit. Default 4. */
  toss?: number
  /** What becomes of whoever it hits, instead of spinning them: (racer) => racer.vehicle.shrink(3). */
  hit?: (racer: Racer) => void
  /** Its name in g.on('strike', (racer, by, name) => …). Default 'hazard' or 'sweep'. */
  name?: string
}
export interface RoadHazardOptions extends Common {
  /** Where along the track, 0..1. */
  t?: number
  /** Or in front of somebody: just where they will be when it comes, so that they have to steer. */
  ahead?: Racer
  /** Metres right of the middle. Default: anywhere on the road. */
  side?: number
  /** Metres from its middle to its edge. Default 1.4. */
  r?: number
  /** How it comes: 'sky' falls onto its mark, 'ground' bursts out of the road, 'there' simply stands or goes about. Default 'sky', with a path 'there'. */
  from?: 'sky' | 'ground' | 'there'
  /** Seconds a mark on the road warns of it. Default 1.5, and none for what is simply there. */
  warn?: number
  /** Seconds it stays. Default 2.5; what is simply there stays until remove(). */
  seconds?: number
  /** Comes again and again: seconds from one time to the next. */
  every?: number
  /** Where it goes: 'across' from edge to edge and back, or your own way by the seconds since it came: (s) => ({ side: Math.sin(s) * 4 }). */
  path?: 'across' | ((seconds: number) => DangerPlace)
  /** Metres a second for 'across'. Default 3. */
  speed?: number
}
export interface SweepOptions extends Common {
  /** Who sends it: it starts just in front of them and spares them. */
  by?: Racer
  /** Or where it starts, 0..1. */
  t?: number
  /** Metres a second along the road. Below 0 it comes towards everybody. Default 38. */
  speed?: number
  /** Metres it goes. Default 110. */
  length?: number
  /** Metres across. Default the road less 3.4, so that there is a way past. */
  width?: number
  /** Metres right of the middle. Default: at one of the edges. */
  side?: number
}

const _p = new Vector3(), _q = new Quaternion(), X = new Vector3(1, 0, 0), LIE: P3 = [0, Math.PI / 2, 0]
/** What bursts out of the ground on each kind of track. */
const JETS: Record<string, [fx: string, color: string | undefined]> = { lava: ['flamethrower', undefined], castle: ['flamethrower', undefined], neon: ['jet', '#ff2fa8'], space: ['jet', '#7fe3ff'], rainbow: ['jet', '#ffe14d'], city: ['steam', undefined], asphalt: ['steam', undefined], dirt: ['steam', undefined], desert: ['steam', '#e8c89a'], toy: ['confetti', undefined], candy: ['fountain', '#ff9ac8'] }

/** One danger on the road. */
export class Danger {
  /** Where along the track, 0..1, and metres right of the middle. */ t = 0; side = 0
  /** It can hit somebody now. */ live = false; /** It has been taken away. */ gone = false
  /** What is seen of it. */ e?: Entity
  /** @internal */ readonly seen: Hazard = { x: 0, z: 0, r: 1, s: 0, side: 0, plain: true }; protected age = 0; protected known = false
  readonly pos = new Vector3()
  constructor(readonly race: Race, readonly o: Common, readonly r: number, readonly tall: number) {}
  protected put(t: number, side: number) { const T = this.race.track, a = T.at(this.t = t, this.side = side); this.pos.copy(a.pos); Object.assign(this.seen, { x: a.pos.x, z: a.pos.z, s: (T.closed ? t - Math.floor(t) : t) * T.length, side, r: this.r }); return a }
  /** Drivers see it, or no longer. */
  protected tell(on: boolean) { if (on === this.known) return; this.known = on; const l = this.race.items.hazards, i = l.indexOf(this.seen); if (on) l.push(this.seen); else if (i >= 0) l.splice(i, 1) }
  /** Is somebody there who watches? For what costs something and is only seen or heard. */
  protected get watched() { return this.race.racers.some((r) => r.player && r.vehicle.pos.distanceToSquared(this.pos) < 32000) || !this.race.people }
  protected smite(r: Racer, by?: Racer) { const { o, race } = this, v = r.vehicle; if (o.hit) { if (v.safe > 0 || r.star > 0) return false; v.safe = 1.6; (v as { shies?(s: number): void }).shies?.(1.6); o.hit(r); return true } return race.strike(r, { by, kind: o.name ?? 'hazard', toss: o.toss ?? 4 }) }
  tick(_dt: number): boolean { return false }
  frame(_dt: number) {}
  /** Takes it away. */
  remove() { if (this.gone) return; this.gone = true; this.live = false; this.tell(false); if (this.e && !(this.o.model === this.e)) this.e.remove(); this.e = undefined }
}

/** Something that comes down, bursts out, stands or walks about. */
export class RoadHazard extends Danger {
  private from: 'sky' | 'ground' | 'there'; private warn: number; private stay: number; private phase: 'warn' | 'live' | 'rest' = 'warn'; private left = 0; private dir = 1; private home: [number, number]; private rng: Rng; private jet?: { stop(): void }; private tail?: { stop(): void }; private roll = 0; private seed: number
  constructor(race: Race, readonly h: RoadHazardOptions, n: number) {
    super(race, h, h.r ?? 1.4, h.tall ?? 1.8); const say = 'race.hazard'; check(h, 'RoadHazardOptions', say); this.seed = n; this.rng = new Rng(`hazard/${race.g.seed}/${n}`)
    if (h.t === undefined && !h.ahead) fail(`${say}() was not told where.`, 'Say where along the track: race.hazard({ t: 0.3 }), or in front of whom: race.hazard({ ahead: race.of() }).'); if (h.t !== undefined && !(h.t >= 0 && h.t <= 1)) fail(`${say}: t is ${h.t}.`, 'It is a place along the lap, from 0 at the start line to 1 once around.')
    if (h.from) pickNamed({ sky: 1, ground: 1, there: 1 }, h.from, 'way to come', say); if (h.path !== undefined && h.path !== 'across' && typeof h.path !== 'function') fail(`${say}: path is ${JSON.stringify(h.path)}.`, "'across', or a function of the seconds since it came: (s) => ({ side: Math.sin(s) * 4 }).")
    if (!(this.r > 0)) fail(`${say}: r is ${h.r}.`, 'Metres from its middle to its edge, such as 1.5.'); this.from = h.from ?? (h.path ? 'there' : 'sky'); this.warn = h.warn ?? (this.from === 'there' ? 0 : 1.5); this.stay = h.seconds ?? (this.from === 'there' ? Infinity : 2.5)
    this.home = [h.t ?? 0, h.side ?? 0]; this.begin()
  }
  /** Chooses its place and warns of it. */
  private begin() {
    const { h, race, rng } = this, T = race.track, a = h.ahead; let t = h.t ?? 0; if (a) { const v = a.vehicle, far = Math.max(22, v.vel.length() * (this.warn + 0.35)); t = v.near.t + far / T.length; t = T.closed ? t - Math.floor(t) : clamp(t) }
    const room = Math.max(0, T.widthAt(t) / 2 - this.r - 0.3); this.home = [t, clamp(h.side ?? (h.path ? 0 : rng.range(-1, 1) * room), -T.widthAt(t), T.widthAt(t))]; this.put(...this.home); this.age = 0; this.phase = 'warn'; this.left = this.warn; this.dir = rng.chance(0.5) ? 1 : -1
    if (this.warn > 0) { this.tell(true); if (this.watched) { race.g.telegraph?.({ shape: 'circle', at: [this.pos.x, this.pos.y, this.pos.z], size: this.r + 0.5, seconds: this.warn, color: h.color ?? '#ff4a2a' }); if (this.from === 'sky') race.sound('whoosh', this as any, 0.7) } if (this.from === 'sky') this.body(this.height(0)) } else this.land()
  }
  /** How high above the road it still is, k of the way through its warning: it falls ever faster. */
  private height(k: number) { return 46 * (1 - k * k) }
  /** What is seen: the game's own, or something that suits the track. */
  private body(up = 0) {
    const { race, h } = this, g = race.g, T = race.track; if (this.e?.alive) return
    if (h.model !== undefined) this.e = figure(g, h.model, 'race.hazard model', { pos: [this.pos.x, this.pos.y + up, this.pos.z], ...(typeof h.model === 'string' || !(h.model as any).tall ? { tall: this.tall * 1.15 } : {}) })
    else { const F = T.furniture, o = new Object3D(), wild = !!T.style.biome && T.styleName !== 'candy', k = wild ? this.r / 0.72 : this.r; const m = new Mesh(wild ? race.shape(`rock ${this.seed % 4}`, () => F.boulder(this.seed % 4)) : race.shape('ball', () => F.shape((s) => { s.put(egg(1, 1, 1, { seg: 20 }), T.style.glow ? 'glow' : 'paint'); for (let i = 0; i < 2; i++) s.put(lathe([[0.95, -0.14], [1.03, -0.1], [1.03, 0.1], [0.95, 0.14]], 22), 'white', { rot: [i * 1.2, i * 0.8, 0] }) })), F.mat()); m.scale.setScalar(k); m.position.y = wild ? 0 : k * 0.9; m.castShadow = true; m.userData.noCollide = true; o.add(m); this.e = g.add(o, { pos: [this.pos.x, this.pos.y + up, this.pos.z], body: 'none', tag: 'hazard' }) }
    if (up > 0 && T.styleName === 'lava') this.tail = g.fx?.('fireball', [0, this.r, 0], { on: this.e, scale: this.r, sfx: false } as any); this.e!._ob.visible = true; this.e!._snap()
  }
  /** It is there: with a blow, a burst, or just so. */
  private land() {
    const { race, h } = this, g = race.g; this.phase = 'live'; this.live = true; this.left = this.stay; this.age = 0; this.tell(true)
    if (this.from === 'ground') { if (h.model !== undefined) this.body(); else if (this.watched) { const [name, color] = JETS[race.track.styleName] ?? ['fountain', undefined]; this.jet = g.fx?.(name as any, [this.pos.x, this.pos.y, this.pos.z], { dir: [0, 1, 0], scale: this.r * 0.9, color: h.color ?? color, sfx: false } as any) } if (this.watched) race.sound('whoosh', this as any, 0.8) } else this.body()
    this.tail?.stop(); this.tail = undefined; if (this.from === 'sky' && this.watched) { g.fx?.(race.track.styleName === 'lava' ? 'explosion' : 'slam', [this.pos.x, this.pos.y, this.pos.z], { scale: 0.7 + this.r * 0.25 } as any); g.shake?.(0.3, this.pos) }
  }
  override tick(dt: number): boolean {
    if (this.gone) return false; const { race, h, e } = this, T = race.track; this.age += dt; this.left -= dt
    if (this.phase === 'rest') { if (this.left <= 0) this.begin(); return true }
    if (this.phase === 'warn') { if (this.from === 'sky' && e) e.pos.y = this.pos.y + this.height(clamp(1 - this.left / this.warn)); if (this.left <= 0) this.land(); return true }
    if (h.path) {
      const was = _p.copy(this.pos), from = this.side, wide = T.widthAt(this.home[0]) / 2 - this.r - 0.2; if (h.path === 'across') { let s = this.side + this.dir * (h.speed ?? 3) * dt; if (Math.abs(s) > wide) { this.dir = -Math.sign(s); s = Math.sign(s) * wide } this.put(this.t, s) } else { const p = h.path(this.age); if (p?.side !== undefined && !Number.isFinite(p.side) || p?.t !== undefined && !Number.isFinite(p.t)) fail('race.hazard: path gives no place.', '(seconds) => ({ side: 2 }), or { t: 0.3, side: 2 }: numbers.'); this.put(p?.t ?? this.home[0], p?.side ?? this.home[1]) }
      const dx = this.pos.x - was.x, dz = this.pos.z - was.z, l = Math.hypot(dx, dz); this.roll += l; this.seen.v = (this.side - from) / dt; if (e) { e.pos.copy(this.pos); if (l > 1e-4) e.yaw = yawOf(dx, dz) }
    }
    for (const r of race.racers) { const v = r.vehicle; if (r.done || v.safe > 0 || r.star > 0 || v.pos.y - this.pos.y > this.tall || v.pos.y < this.pos.y - 2 || (v.pos.x - this.pos.x) ** 2 + (v.pos.z - this.pos.z) ** 2 > (this.r + v.half.x * 0.7) ** 2) continue; if (this.smite(r) && e && lives(e)) { const x = e as any; for (const m of ['swipe', 'stomp', 'attack']) if (x.can?.(m)) { void x.play(m); break } } }
    if (this.left > 0) return true
    this.live = false; this.tell(false); this.jet?.stop(); this.jet = undefined; if (e && this.watched && this.from !== 'ground') race.burst('dust', e, h.color ?? '#b8b0a4', 14); if (h.every && !h.path) { if (e === h.model) { if (e) e._ob.visible = false } else e?.remove(); this.e = undefined; this.phase = 'rest'; this.left = Math.max(0.2, h.every - this.warn - this.stay); return true } this.remove(); return false
  }
  override frame() { const m = this.e && this.o.model === undefined ? this.e._ob.children[0] : undefined; if (m && this.phase === 'warn') m.rotation.set(this.age * 5, this.age * 3, 0); else if (m && this.h.path) m.rotation.set(this.roll / this.r, 0, 0) }
  override remove() { this.jet?.stop(); this.tail?.stop(); super.remove() }
}

/** Something that rolls along the road and takes whoever does not jump over it or steer past. */
export class Sweeper extends Danger {
  private s: number; private readonly speed: number; private left: number; private readonly wide: number; private readonly hits = new Set<Racer>(); private roll = 0; private grown = 0
  constructor(race: Race, readonly w: SweepOptions) {
    const T = race.track, by = w.by, t = by ? by.vehicle.near.t : w.t, say = 'race.sweep'; check(w, 'SweepOptions', say); if (t === undefined) fail(`${say}() was not told where it starts.`, 'Somebody sends it: race.sweep({ by: racer }), or it starts at a place along the lap: race.sweep({ t: 0.3 }).')
    const road = T.widthAt(t!), wide = w.width ?? Math.max(3, road - 3.4); if (!(wide > 0)) fail(`${say}: width is ${w.width}.`, 'Metres across, such as 6.'); super(race, { name: 'sweep', ...w }, wide / 2, w.tall ?? 1.3); this.wide = wide; this.speed = w.speed ?? 38; if (!this.speed) fail(`${say}: speed is 0.`, 'Metres a second along the road; below 0 it comes towards everybody. For something that stands: race.hazard.')
    this.left = w.length ?? 110; this.s = t! * T.length + (by ? 4 + by.vehicle.half.z : 0); if (by) { this.hits.add(by); if (this.speed > 0) this.speed = Math.max(this.speed, by.vehicle.speed + 11) }
    const rng = new Rng(`sweep/${race.g.seed}/${Math.round(this.s)}`), slack = (road - wide) / 2; this.put(this.s / T.length, w.side ?? (slack > 0.4 ? (rng.chance(0.5) ? 1 : -1) * slack : 0)); this.live = true; this.tell(true)
    if (w.model !== undefined) this.e = figure(race.g, w.model, `${say} model`, { pos: [this.pos.x, this.pos.y, this.pos.z] })
    else { const F = T.furniture, R = 0.75, L = wide / 2, o = new Object3D(), m = new Mesh(race.shape(`roll ${wide}`, () => F.shape((s) => { s.put(lathe([[0, -L], [R * 0.72, -L], [R, -L + 0.18], [R, L - 0.18], [R * 0.72, L], [0, L]], 26, 2), 'paint', { rot: LIE }); const n = Math.max(3, Math.round(wide / 1.3)); for (let k = 0; k < n; k++) s.put(lathe([[R * 0.98, -0.16], [R * 1.05, -0.12], [R * 1.05, 0.12], [R * 0.98, 0.16]], 26), T.style.glow ? 'glow' : k % 2 ? 'accent' : 'white', { rot: LIE, at: [(k - (n - 1) / 2) * wide / n, 0, 0] }); for (let k = 0; k < 6; k++) s.put(rbox(wide * 0.94, 0.09, 0.16, 0.03), 'dark', { at: [0, Math.sin(k * Math.PI / 3) * R, Math.cos(k * Math.PI / 3) * R], rot: [-k * Math.PI / 3 + Math.PI / 2, 0, 0] }) })), F.mat()); m.position.y = R; m.castShadow = true; m.userData.noCollide = true; o.add(m); this.e = race.g.add(o, { pos: [this.pos.x, this.pos.y, this.pos.z], body: 'none', tag: 'hazard' }) }
    race.sound('whoosh', this as any, 1); if (this.watched) race.g.shake?.(0.2, this.pos)
  }
  override tick(dt: number): boolean {
    if (this.gone) return false; const { race, e } = this, T = race.track, len = T.length, step = this.speed * dt; this.s += step; this.left -= Math.abs(step); this.roll += step; this.grown = Math.min(1, this.grown + dt * 5); if (this.left <= 0 || !T.closed && (this.s > len || this.s < 0)) { if (e && this.watched) race.burst('dust', e, '#c8c0b4', 22); this.remove(); return false }
    const t = this.s / len, a = this.put(t, this.side); if (e) { e.pos.copy(this.pos); e.yaw = yawOf(a.dir.x * Math.sign(this.speed), a.dir.z * Math.sign(this.speed)) }
    for (const r of race.racers) { const v = r.vehicle; if (this.hits.has(r) || r.done || v.near.cut >= 0 || Math.abs(race.gapS(t - Math.floor(t), v.near.t)) > 1.1 + Math.abs(step) + v.half.z * 0.6 || Math.abs(v.near.side - this.side) > this.wide / 2 + v.half.x * 0.6 || v.pos.y - this.pos.y > this.tall) continue; this.hits.add(r); this.smite(r, this.w.by) }
    return true
  }
  override frame() { const e = this.e; if (!e) return; const k = this.grown * clamp(this.left / 8, 0.02, 1); e._ob.scale.setScalar(k); if (this.o.model === undefined) e._ob.children[0]?.quaternion.copy(_q.setFromAxisAngle(X, this.roll / 0.75 * Math.sign(this.speed))) }
}
