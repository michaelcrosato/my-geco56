// The computer player for arenas: keeps its feet on what holds, jumps what sweeps, runs from what is about to land, picks things up, comes from the inside and pushes outwards.
// How well it does all that is its skill: the less there is of it, the later it notices, the worse it judges a distance, and the more it wants what it had better leave alone.
import { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { check } from '../core/errors'
import { clamp, TAU, toVec, type Place } from '../core/math'
import type { Telegraph } from '../fx/decals'
import type { Autopilot, BotOptions } from './bots'
import { radiusOf } from './body'
import { footingOf } from './footing'
import { casterOf } from '../kit/ability'

/** Who was last picked by whom, and struck at last, so that not all go for the same one at once. */
const hunted = new WeakMap<Entity, { by: Entity; t: number }>(), struck = new WeakMap<Entity, { by: Entity; t: number }>()
/** Metres added to somebody's distance: the less sharp they are, the more computer players leave people alone at first, and the less they gang up. */
const manners = (x: Entity, me: Entity, k: number, age: number, now: number) => { const h = hunted.get(x), p = (x as any).player as { bot: boolean } | undefined; return (p && !p.bot ? (1 - k) * (age < 6 ? 9 : 2.5) : 0) + (h && h.by !== me && h.by.alive && now - h.t < 1.5 ? 5 * (1 - 0.6 * k) : 0) }
/** Ways to try beside the straight one, the nearest first. */
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, Math.PI]
/** Buttons that throw somebody, the best first. A dash does it where nothing else does. */
const BLOWS = ['attack', 'shove', 'push', 'bump', 'slap', 'heavy', 'punch', 'kick', 'dash']

/** What it keeps in mind from step to step. */
interface Mind {
  age: number; beat: number; foe?: Entity; side: number; think: number; item?: Entity; rest: number; wound: number; want: number; err: number; errT: number
  hop?: { lead: number; miss: boolean; wise: boolean }; hopped: number; seen: Map<object, number>; to?: Vector3; toT: number; roam?: { x: number; z: number; t: number }; fell: number; duck: number; /** Where a leap is to end. */ land?: { x: number; z: number }; dir: { x: number; z: number }; hold: string[]; panic: number
}
const _mid = new Vector3(), _w = new Vector3(), _to = new Vector3()

export function brawl(a: Autopilot, o: BotOptions, dt: number, mem: Partial<Mind>, all: Entity[]) {
  const g = a.g, e = a.e, k = a.skill, i = a.player.input, F = footingOf(g), { x, y, z } = e.pos as Vector3, v = e.vel as Vector3, R = radiusOf(e), now = g.time, has = (n: string) => g.inputs.index.has(n), dice = (p: number) => g.rng.next() < p
  const m = (mem.age === undefined ? Object.assign(mem, { age: 0, beat: 0, side: 1, think: 0, rest: g.range(1.2, 2.8 - k * 0.6), wound: 0, want: 0.5, err: 0, errT: 0, hopped: -9, seen: new Map(), toT: -9, fell: -9, duck: 0, dir: { x: 0, z: 0 }, hold: [], panic: 0 }) : mem) as Mind
  const press = (list: string[]) => i.set({ dir: m.dir, hold: m.hold, press: list }), go = (dx: number, dz: number, list: string[] = [], hold: string[] = []) => { const l = Math.hypot(dx, dz), s = l > 1e-3 ? Math.min(1, l * 3) / l : 0; m.dir = { x: dx * s, z: dz * s }; m.hold = hold; press(list) }
  // One of g.abilities on the button that throws: it is wound up for as long as that takes, and waited for.
  const own = casterOf(a.player)?.list; a.player.data.$hands = [blowOf(), 'dash', 'jump']
  m.age += dt; m.rest -= dt; if (!F.live()) { m.wound = 0; go(0, 0); return }
  const grounded = e.grounded !== false, speed = Math.hypot(v.x, v.z), firm = (X: number, Z: number, soon: number) => o.safe ? o.safe(X, Z, soon) : F.firm(X, y, Z, soon, e)
  // What is about to land, once it has been noticed: late, or not at all, by those who are clumsy.
  const noticed = (t: object, miss: number) => { let at = m.seen.get(t); if (at === undefined) { if (m.seen.size > 40) m.seen.clear(); m.seen.set(t, at = dice(miss) ? Infinity : now + (1 - k) * (0.12 + 0.4 * g.rng.next())) } return at <= now }
  const marks = a.ai.dangers.filter((t: Telegraph) => t._on !== e && t.from !== e && !(t.from?.team && t.from.team === e.team) && t.until - now < 1.8 && noticed(t, (1 - k) * 0.4)), hot = (X: number, Z: number, soon: number) => !!o.avoid?.(X, Z) || marks.some((t) => t.has([X, y, Z], R + 0.2)) || k > 0.2 && F.hot(X, y, Z, R, soon * k)

  // ---- in the air: to where it meant to land, or back to the floor by whatever means there are ----
  if (!grounded && m.land && now - m.hopped < 1 && firm(m.land.x, m.land.z, 0.3)) { const dx = m.land.x - x, dz = m.land.z - z; go(dx, dz, [], now - m.hopped < 0.3 ? ['jump'] : []); return } if (grounded && now - m.hopped > 0.2) m.land = undefined
  if (!grounded && !firm(x, z, 0)) {
    if (now - m.toT > 0.25) { m.to = refuge(); m.toT = now } const to = m.to!, tries = [has('jump') && v.y < 0 && now - m.fell > 0.3 ? 'jump' : '', has('dash') && v.y < 1 && Math.abs(y - to.y) < 0.45 && !((F.nearest(e.pos)?.lowest ?? y) < y - 1) /* there is no other storey to land on */ && now - m.fell > 0.9 && dice(0.05 + 0.2 * k) ? 'dash' : ''].filter(Boolean); if (tries.length) m.fell = now
    go(to.x - x, to.z - z, tries, has('jump') ? ['jump'] : []); return
  }
  // ---- something low comes round: up, at the right moment ----
  if (has('jump')) {
    const s = Math.min(o.sweep?.(x, z) ?? Infinity, F.sweep(x, y, z, R)); if (s > 1.4) m.hop = undefined; else m.hop ??= { lead: clamp(0.21 + g.rng.bell() * (1 - k) * 0.3, 0.02, 0.6), miss: dice((1 - k) * 0.32), wise: dice(k * 1.1) }
    // Another arm would be overhead just then: the wise run along with the lower one until that has gone by.
    if (m.hop?.wise && grounded && s > 0.08 && s < m.hop.lead + 0.35 && F.above(x, y, z, R) < 0.8) { const f = F.next?.against?.(x, z); if (f && firm(x - f.x * 1.3, z - f.z * 1.3, 0.5)) { go(-f.x, -f.z); return } }
    if (m.hop && !m.hop.miss && grounded && s <= m.hop.lead && now - m.hopped > 0.45) { m.hopped = now; const f = F.next?.against?.(x, z); if (f && firm(x + f.x * 2.6, z + f.z * 2.6, 0.8)) go(f.x + m.dir.x * 0.3, f.z + m.dir.z * 0.3, ['jump'], ['jump']); else press(['jump']); return }
    if (now - m.hopped < 0.35) { press([]); return } // the jump is held, and nothing else is thought of
  }
  // Hands and eyes are not quicker than a person's: between two looks it goes on with what it was doing.
  if ((m.beat -= dt) > 0) { press([]); return } m.beat = 0.03 + (1 - k) * 0.11; if (m.panic > now) { press([]); return }
  if (now > m.errT) { m.errT = now + g.range(0.5, 1.2); m.err = g.rng.bell() * (1 - k) * 0.75 }

  const mid = middle(), wind = F.wind(x, y, z, _w), grip = (e.mover?.grip as number | undefined) ?? 1, slide = 0.24 + (1 - Math.min(1, grip)) * 0.55
  const wish = o.wants?.(a.player); if (wish) { check(wish, 'BotWishOptions', 'g.bot → wants'); a.player.data.$wish = now }
  /** Goes that way as far as the ground is good, else past what is not. True if it is the straight way. */
  const steer = (dx: number, dz: number, list: string[] = [], hold: string[] = []): boolean => {
    let l = Math.hypot(dx, dz); if (l < 0.05) { go(-wind.x, -wind.z, list, hold); return true } dx = dx / l - wind.x * 0.22; dz = dz / l - wind.z * 0.22; l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const far = 1.7 - 0.5 * (1 - k)
    for (const t of TURNS) { const s = Math.sin(t), c = Math.cos(t), X = dx * c + dz * s, Z = dz * c - dx * s, nx = x + X * 0.9 + v.x * slide, nz = z + Z * 0.9 + v.z * slide; if (!firm(nx, nz, 0.45) || !firm(x + X * far, z + Z * far, 0.35) || k > 0.25 && (hot(nx, nz, 0.4) || wish && hot(x + X * far, z + Z * far, 0.5) /* whoever is on the way somewhere gives the post of an arm a wide berth */)) continue; go(X, Z, t ? list.filter((n) => n !== 'dash') : list, hold); return !t }
    // Over a gap, if there is ground behind it.
    if (has('jump') && grounded && now - m.hopped > 0.6) for (const t of TURNS) { const s = Math.sin(t), c = Math.cos(t), X = dx * c + dz * s, Z = dz * c - dx * s; if (firm(x + X * 2.7, z + Z * 2.7, 0.8) && firm(x + X * 3.3, z + Z * 3.3, 0.8)) { m.hopped = now; m.land = { x: x + X * 3, z: z + Z * 3 }; go(X, Z, ['jump'], ['jump']); return false } }
    const to = refuge(); go(to.x - x, to.z - z, [], hold); return false
  }

  // ---- thrown, or too quick, and on the way over the edge: against it with all there is ----
  const going = grounded && !firm(x, z, 0.5 + 0.25 * k), thrown = speed > (e.speed ?? 5) * 1.15
  if (grounded && (thrown || !going && k > 0.3 && speed > (e.speed ?? 5) * 0.6)) {
    const far = speed * speed / (2 * (grip < 1 ? 3 + 11 * grip : 14)) + (thrown ? 0 : 0.2), nx = x + v.x / speed * far, nz = z + v.z / speed * far
    if (!firm(nx, nz, 0.3)) { m.wound = 0; const bx = mid.x - x, bz = mid.z - z, b = Math.hypot(bx, bz) || 1; go(-v.x / speed + bx / b * 0.6, -v.z / speed + bz / b * 0.6, thrown && has('dash') && now - m.fell > 0.8 && dice(0.1 + 0.8 * k * k) ? (m.fell = now, ['dash']) : []); return }
  }
  // ---- the ground goes, or something lands here ----
  const lands = hot(x, z, 1.3)
  if (going || lands) {
    const key = going && F.floors.map((f: any) => f.at?.([x, y, z])).find(Boolean); if (key && !noticed(key, 0)) { press([]); return } if (going && k < 0.55 && dice((1 - k) * 0.05)) { m.panic = now + 0.22; go(g.range(-1, 1), g.range(-1, 1)); return }
    if (now - m.toT > 0.2) { m.to = refuge(); m.toT = now } const to = m.to!, dx = to.x - x, dz = to.z - z, d = Math.hypot(dx, dz) || 1, gap = d > 1.3 && !firm(x + dx / d * 0.95, z + dz / d * 0.95, 0.1), /* the sharp ones leap from piece to piece: what they fly over stays */ leap = going && !lands && d > 0.9 && (v.x * dx + v.z * dz) / d > (e.speed ?? 5) * 0.7 && dice(0.35 * k) && [2.3, 2.9, 3.5].every((q) => firm(x + dx / d * q, z + dz / d * q, 0.9)), near = foe(R + 1.4)
    m.wound = 0; go(dx - v.x * 0.2 * k, dz - v.z * 0.2 * k /* so as not to run past it */, (gap || leap) && has('jump') && grounded && now - m.hopped > 0.5 ? (m.hopped = now, m.land = leap ? { x: x + dx / d * 2.9, z: z + dz / d * 2.9 } : { x: to.x, z: to.z }, ['jump']) : near && m.rest <= 0 && (blowOf() ?? 'dash') !== 'dash' && dice(0.3 * k) ? strikeNow() : [], has('jump') && now - m.hopped < 0.3 ? ['jump'] : []); return
  }

  // ---- what the game's own rules ask of it ----
  if (wish) {
    const list = Array.isArray(wish.to) && typeof wish.to[0] !== 'number' ? (wish.to as Entity[]).filter((q) => q.alive && q !== e) : undefined, again = m.think <= now; if (again) { m.think = now + g.range(0.7, 1.6); m.side = dice(0.5) ? 1 : -1 }
    if (list && (again || !m.foe || !list.includes(m.foe))) m.foe = list.map((q) => [e.dist(q) - (q === m.foe ? 1.5 : 0) + manners(q, e, k, m.age, now), q] as const).sort((p, q) => p[0] - q[0])[0]?.[1]; if (list && m.foe) hunted.set(m.foe, { by: e, t: now })
    const to = (list ? list.length ? m.foe : undefined : wish.to) as Place | undefined; let gx = 0, gz = 0, far = Infinity; const off = Math.hypot(x - mid.x, z - mid.z)
    if (to) { const T = to as Partial<Entity>, d = toVec(to, _to).distanceTo(e.pos), soon = T.vel ? Math.min(0.7, d / 9) * k : 0; gx = _to.x + (T.vel?.x ?? 0) * soon - x; gz = _to.z + (T.vel?.z ?? 0) * soon - z; const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l; far = d }
    for (const q of [wish.from ?? []].flat()) { const X = x - q.pos.x, Z = z - q.pos.z, d = Math.hypot(X, Z) || 0.1, s = Math.min(4, 9 / (d * d)); gx += X / d * s; gz += Z / d * s; if (!to) far = Math.min(far, d) }
    if (!to && far > 6.5) { roam(); return }
    // Driven to the edge it runs along it, and back inside.
    if (!to && off > 2 && !firm(x + (x - mid.x) / off * 2.4, z + (z - mid.z) / off * 2.4, 0.3)) { const s = Math.hypot(gx, gz); gx += ((mid.x - x) * 0.8 - (z - mid.z) * m.side) / off * s; gz += ((mid.z - z) * 0.8 + (x - mid.x) * m.side) / off * s }
    const l = Math.hypot(gx, gz) || 1, long = 3.4 + 1.2 * k, room = (r: number) => firm(x + gx / l * r, z + gz / l * r, 0.3), quick = wish.dash && has('dash') && grounded && m.rest <= 0 && (to ? far > R + 0.8 : far < 3) && room(long) && room(long * 0.55) && dice(0.2 + 0.7 * k)
    if (quick) m.rest = 2.4 - k + g.range(0, 0.8); steer(gx, gz, quick ? ['dash'] : []); return
  }

  // ---- whom, and what ----
  const foes = all.filter((q) => q.alive && Math.abs(q.pos.y - y) < 3.2 && (q as any).data.$gone === undefined)
  if (m.think <= now || !m.foe?.alive || !foes.includes(m.foe)) {
    m.think = now + 0.7 + (1 - k) * 0.8 + g.range(0, 0.4); m.side = dice(0.5) ? 1 : -1; m.want = clamp(0.3 + 0.35 * k + g.rng.bell() * 0.25, 0.15, 1)
    const best = foes.map((q) => [e.dist(q) - Math.hypot(q.pos.x - mid.x, q.pos.z - mid.z) * 0.55 * k + g.range(0, 2) + manners(q, e, k, m.age, now), q] as const).sort((p, q) => p[0] - q[0])[0]; m.foe = best?.[1]; if (m.foe) hunted.set(m.foe, { by: e, t: now })
    const worth = typeof o.collect === 'function' ? o.collect : undefined, things = (worth ? g.entities.filter((q) => q.alive && q !== e && q.is('pickup')) : g.all((o.collect as string) ?? 'pickup')).filter((q: Entity) => q.visible !== false && Math.abs(q.pos.y - y) < 2.5 && (firm(q.pos.x, q.pos.z, 1.2) || dice((1 - k) * 0.3)))
    const pick = things.map((q: Entity) => [e.dist(q) - 3 * ((worth?.(q) ?? 1) - 1), q, worth?.(q) ?? 1] as const).filter((q) => q[2] > 0 && q[0] < 5 + 3 * k).sort((p, q) => p[0] - q[0])[0]; m.item = pick && dice(clamp((0.45 + 0.35 * k) * pick[2])) ? pick[1] : undefined
  }
  if (m.item?.alive && m.item.visible !== false && m.wound <= 0) { steer(m.item.pos.x - x, m.item.pos.z - z); return }
  const T = m.foe as any; if (!T) { roam(); return }

  // ---- the fight ----
  const tx = T.pos.x - mid.x, tz = T.pos.z - mid.z, tl = Math.hypot(tx, tz), ox = x - mid.x, oz = z - mid.z, ol = Math.hypot(ox, oz), dx = T.pos.x - x, dz = T.pos.z - z, d = Math.hypot(dx, dz) || 0.01, near = R + radiusOf(T), blow = blowOf()
  // Somebody comes flying, or winds up right in front: aside, towards the inside. The sharper, the more often in time.
  const comes = now > m.duck && foes.find((q: any) => { const X = x - q.pos.x, Z = z - q.pos.z, D = Math.hypot(X, Z) || 1, gap = D - R - radiusOf(q); return (q.vel.x * X + q.vel.z * Z) / D > 6 && gap < 3 || q.charging > 0.3 && gap < 1.4 })
  if (comes) { m.duck = now + 0.8; if (dice(0.06 + 0.85 * k * k)) { const X = x - comes.pos.x, Z = z - comes.pos.z, side = Z * ox - X * oz > 0 ? -1 : 1; m.wound = 0; m.panic = now + 0.24; steer(Z * side - ox * 0.1, -X * side - oz * 0.1); return } }
  // Never with one's back to the edge while somebody is near.
  const edge = ol > 2 && !firm(x + ox / ol * 2.6, z + oz / ol * 2.6, 0.3); if (edge && d < 4.2 && tl < ol && k > 0.25 && m.wound <= 0) { steer(-ox / ol - oz / ol * m.side * 1.1, -oz / ol + ox / ol * m.side * 1.1); return }
  const reach = near + 0.95, seen = d + g.rng.bell() * (1 - k) * 0.5, turn = m.err, aim = { x: dx * Math.cos(turn) + dz * Math.sin(turn), z: dz * Math.cos(turn) - dx * Math.sin(turn) }, over = !firm(T.pos.x + dx / d * 3.2, T.pos.z + dz / d * 3.2, 0.2), taken = struck.get(T), mine = !taken || taken.by === e || now - taken.t > 0.3 + 0.5 * (1 - k)
  if (blow && blow !== 'dash') {
    if (m.wound > 0 || m.rest <= 0 && mine && grounded && seen < reach + (o.charge === 0 ? 0 : 0.7) + (dice((1 - k) * 0.12) ? 0.9 : 0)) {
      // Winds up on the way, lets go when it will tell: sooner if that sends them over the edge.
      const full = o.charge ?? own?.get(blow)?.o.charge ?? 0.55, ready = m.wound >= full * (over ? Math.min(m.want, 0.5) : m.want); if (m.wound > 0 && (ready && seen < reach || m.wound > full + 0.6)) { m.wound = 0; m.rest = 0.45 + (1 - k) * 0.9 + g.range(0, 0.3); struck.set(T, { by: e, t: now }); go(aim.x, aim.z); return }
      const first = m.wound <= 0; m.wound += m.beat; steer(dx, dz, first ? [blow] : [], [blow]); return
    }
  } else if (blow && m.rest <= 0 && mine && grounded && seen < 2.9 + near * 0.4 && d > near * 0.7) {
    // A dash carries it as far as it goes: only where there is floor behind the other one, unless it forgets to look.
    const long = 3.4 + 1.2 * k, room = firm(x + dx / d * long, z + dz / d * long, 0.3) && firm(x + dx / d * 2.2, z + dz / d * 2.2, 0.3) || d < near + 0.5 && over && firm(x + dx / d * 2.2, z + dz / d * 2.2, 0.3) || dice((1 - k) ** 3 * 0.25), inside = ol < tl + 0.4 || tl < 1.6 || over; if (room && (inside || dice((1 - k) * 0.4))) { m.rest = 3.3 - 1.2 * k + g.range(0, 1.1); struck.set(T, { by: e, t: now }); go(aim.x, aim.z, ['dash']); return }
  }
  if (has('jump') && T.pos.y > y + 0.6 && d < 3 && grounded && dice(0.12)) { go(dx, dz, ['jump'], ['jump']); return }
  // Round to the inside, so that a push goes outwards.
  let gx = T.pos.x, gz = T.pos.z; if (tl > 2 && ol > tl - 0.4 && k > 0.25) { gx = mid.x + tx * 0.55 - tz / tl * m.side * 1.4; gz = mid.z + tz * 0.55 + tx / tl * m.side * 1.4 } else if (m.rest > 0.4 && d < reach + 0.6) { gx = x - dz * m.side - dx * 0.4; gz = z + dx * m.side - dz * 0.4 }
  const wx = gx - x, wz = gz - z, w = Math.hypot(wx, wz); if (w < 0.35) roam(); else steer(wx * Math.cos(turn * 0.6) + wz * Math.sin(turn * 0.6), wz * Math.cos(turn * 0.6) - wx * Math.sin(turn * 0.6))

  // ---- small helpers that need all of the above ----
  function middle() { if (o.middle) return toVec(o.middle, _mid); const f = F.nearest(e.pos); if (f) return _mid.copy(f.pos); _mid.set(0, 0, 0); let n = 0; for (const p of g.players) if (p.entity?.alive) { _mid.add(p.entity.pos); n++ } return n ? _mid.divideScalar(n) : _mid }
  function refuge() { const c = middle(); if (!o.safe) return F.refuge(e, R, c, 1 + 0.5 * k, k); for (const r of [0, 1.2, 2.4, 3.6, 5, 7, 9]) for (let j = 0; j < (r ? 12 : 1); j++) { const q = Math.atan2(c.x - x, c.z - z) + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * TAU / 12, X = x + Math.sin(q) * r, Z = z + Math.cos(q) * r; if (o.safe(X, Z, 1.5) && !hot(X, Z, 1)) return new Vector3(X, y, Z) } return c.clone() }
  function foe(r: number) { return all.find((q) => q.alive && e.dist(q) < r + radiusOf(q)) }
  function blowOf() { return o.strike && has(o.strike) ? o.strike : BLOWS.find((n) => has(n) && own?.get(n)?.ready !== false) }
  function strikeNow() { m.rest = 0.8 + (1 - k); return [blowOf()!] }
  /** Nothing to do: it does not stand about, but looks for a better place. */
  function roam() { let r = m.roam; if (!r || now > r.t || Math.hypot(r.x - x, r.z - z) < 0.5 || !firm(r.x, r.z, 1)) { const q = g.range(0, TAU), l = g.range(1.5, 3.5), c = middle(); r = m.roam = { x: x * 0.6 + c.x * 0.4 + Math.sin(q) * l, z: z * 0.6 + c.z * 0.4 + Math.cos(q) * l, t: now + g.range(0.8, 1.8) } } steer(r.x - x, r.z - z) }
}
