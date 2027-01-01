// Two who go together. The button says what the one can do for the other just now: help him up, carry him, a leg up at a wall, a hand down from
// its top, a hug when all is well. If one of them is played by nobody, he has a small mind of his own: he comes along, stands at the wall that
// is too high for one, gets the other one onto his feet again, throws back what he catches, and is glad when the other one is.
import type { Game, Plugin } from '../game'
import { check, fail } from '../core/errors'
import { clamp, wrapAngle } from '../core/math'
import type { Entity } from '../core/entity'
import { tooMuch } from '../char/borne'
import { bodyOf } from '../char/motion/pairs'
import { HELP } from '../char/motion/law'
import { beyond, climbsTo } from '../char/motion/sets/two'
import type { Nimble } from '../char/skills'
import { sourceOf, t } from '../ui/lines'

export interface BuddiesOptions {
  /** Whom nobody plays comes along with the other one. Default true. */
  follows?: boolean
  /** Metres that he keeps then, at the other one's side. Default 1.3. */
  near?: number
  /** What the button says when nobody needs help: moves that take two, by turns. [] for nothing. Default ['High five', 'Hug']. */
  greets?: string[]
  /** Runs each time one has done something with the other, with a button or by himself: 'High five', 'Hug', 'Leg up', 'Pull up', 'Help up', 'Carry' …, who did it (who went up, for a leg up), and with whom. */
  run?: (what: string, who: any, friend: any) => void
}
declare module '../game' {
  interface Game {
    /** Two friends: g.buddies(hero, friend). Beside each other the button helps up, carries, gives a leg up or a hand, and hugs; whom nobody plays comes along and helps by himself. Works for two players as well. */
    buddies(a: Entity, b: Entity, o?: BuddiesOptions): void
  }
}
type Pal = Nimble & { do(move: string, at?: Entity): Promise<boolean>; motion: { name: string; t: number }; player?: { bot?: unknown; input: { view: string; yaw: number } }; hp: number; maxHp: number; height: number; chase(e: Entity, o?: object): unknown; grounded: boolean; goTo(at: readonly number[], o?: object): unknown; _legs?: { stop(): void } }
interface Two { a: Pal; b: Pal; o: BuddiesOptions; turn: number; busy: number; follows: boolean; stood: number; /** When there was last something to throw. */ ball: number; /** On which side of the other one he goes, 1 is her left, and seconds that he has stood in her way. */ side: 1 | -1; hid: number; /** What he does because she does it. */ glad: string }
const LIES = new Set(['asleep', 'downed', 'floored', 'face_down', 'dazed', 'lying']), GLAD = new Set(['dance', 'cheer', 'clap', 'sing'])
/** What was done, by the move of whoever did it, and as the game hears of it whatever language the button speaks. */
const DEEDS: Record<string, string> = { fives: 'High five', shakes: 'Shake hands', hugs: 'Hug', pets: 'Pet', helps_up: 'Help up', climbs: 'Leg up', pulls_up: 'Pull up', leads: 'Take hands', tackles: 'Tackle', throws: 'Throw' }
const all = new WeakMap<Game, Two[]>(), EVERY = 8, SECONDS = EVERY / 60
/** An animal is a friend too, but it can hold nobody. */ const holds = (e: Pal) => !!(e as unknown as { rig?: unknown }).rig
const at = (e: Entity) => e.parent ? e.place : e.pos
/** Is he too big or too heavy to be lifted by the other one, or too far below him to be pulled up? Then nobody offers it. */
const lifts = (w: Pal, m: Pal) => { const b = bodyOf(w), c = bodyOf(m); return !!b && !!c && !tooMuch(b, c) }, reaches = (w: Pal, m: Pal) => lifts(w, m) && !beyond(bodyOf(w)!, bodyOf(m)!)
const job = (e: Pal) => e.skills.by?.job ?? '', apart = (a: Entity, b: Entity) => { const p = at(a), q = at(b); return Math.hypot(p.x - q.x, p.z - q.z) }

/** The wall before him onto which nobody just leaps, and over which he gets by the hands of the other one: where somebody stands at its foot, and the way out of it. */
function wallOf(g: Game, e: Pal, by: Pal): { x: number; z: number; nx: number; nz: number } | undefined {
  const h = e.height, least = Math.max(1.25 * h, e.jumpHeight + HELP.toes[0] + HELP.toes[1] * h), most = climbsTo(bodyOf(e)!, bodyOf(by)!), ignore = g.entities.filter((x) => x.actor)
  // Whoever comes to a wall aslant goes along it, and does not look at it when he stops there: so what is close beside him counts as well.
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
    const a = e.yaw + turn, hit = g.physics.ray([e.pos.x, e.pos.y + 0.6 * h, e.pos.z], [Math.sin(a), 0, Math.cos(a)], { max: turn ? 0.5 + 0.6 * h : 2.4, ignore }); if (!hit || Math.abs(hit.normal.y) > 0.3) continue
    const { x, z } = hit.point, top = g.physics.ground(x - hit.normal.x * 0.35, z - hit.normal.z * 0.35, e.pos.y + most + 0.1, e)?.y; if (top === undefined || top - e.pos.y < least || top - e.pos.y > most) continue
    const l = Math.hypot(hit.normal.x, hit.normal.z) || 1, nx = hit.normal.x / l, nz = hit.normal.z / l; return { x: x + nx * 0.42 * by.height, z: z + nz * 0.42 * by.height, nx, nz }
  }
}
/** A place some metres from him with floor all the way there, as straight on from where the other one stands now as there is one. */
function room(g: Game, w: Pal, m: Pal, far: number): [number, number] | undefined {
  const a = Math.atan2(m.pos.x - w.pos.x, m.pos.z - w.pos.z); for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) {
    const s = Math.sin(a + off), c = Math.cos(a + off); let ok = true; for (let d = 1.2; ok && d <= far + 0.8; d += 0.8) { const y = g.physics.ground(w.pos.x + s * d, w.pos.z + c * d, w.pos.y + 0.9 * w.height, w)?.y; ok = y !== undefined && Math.abs(y - w.pos.y) < 0.5 } if (ok) return [w.pos.x + s * far, w.pos.z + c * far]
  } return
}
/** The way her picture looks, as her buttons tell it to everybody, else the way she does: whoever stands in the quarter opposite to it hides her. */
const looks = (w: Pal) => { const p = w.player; return p && !p.bot && p.input.view ? p.input.yaw : w.yaw }
/** Radians from there at which he goes and stands: beside her and a little ahead, so that both are seen. */ const PLACES = [1.25, 0.85, 1.7]
/** Such a place with free ground between the two, rather on the side where he is. None where it is too narrow for two. */
function beside(g: Game, T: Two, m: Pal, w: Pal, near: number, off: number): [number, number] | undefined {
  const a = looks(w), p = at(w); if (Math.abs(off) > 0.3 && Math.abs(off) < 2.8) T.side = off > 0 ? 1 : -1
  for (const k of [1, 0.68]) for (const by of PLACES) for (const s of [T.side, -T.side] as const) {
    const x = p.x + Math.sin(a + s * by) * near * k, z = p.z + Math.cos(a + s * by) * near * k; if (taken(g, w, m, x, z) || !g.nav.straight(w, [x, p.y, z], { as: m })) continue
    T.side = s as 1 | -1; return [x, z]
  } return
}
/** Another friend of hers is there already. */
const taken = (g: Game, w: Pal, m: Pal, x: number, z: number) => all.get(g)!.some((U) => { const o = U.a === w ? U.b : U.b === w ? U.a : m; return o !== m && !o.player && Math.hypot(o.pos.x - x, o.pos.z - z) < 0.8 })
const CLIMB = () => t`Leg up` /* button: a friend at a wall, max 14 */
/** What the one can do for the other, and how he greets him when there is nothing: words that are moves as well (char/motion/knobs.ts). */
function what(g: Game, w: Pal, m: Pal, T: Two): [need: string, greet: string] {
  const up = w.pos.y - m.pos.y, h = w.height; if (up > 0.7 * h) return [up < 3 * h && holds(w) && holds(m) && reaches(w, m) ? t`Pull up` /* button: a friend who stands below, max 14 */ : '', '']
  if (up < -0.7 * h) return [m.motion.name === 'reaches_down' ? t`Take the hand` /* button: a friend on top of a wall holds his hand down to you, max 14 */ : '', '']
  if (LIES.has(m.motion.name)) return [t`Help up` /* button: a friend who lies there, max 14 */, '']; if ((m.afflicted?.('dizzy') || m.afflicted?.('drunk') || m.maxHp > 0 && m.hp < 0.3 * m.maxHp) && lifts(w, m)) return [t`Carry`, '']
  if ((m.motion.name === 'cups' || holds(w) && holds(m) && apart(w, m) < 1.8 && lifts(m, w) && wallOf(g, w, m)) && lifts(m, w)) return [CLIMB(), '']; const l = T.o.greets ?? [t`High five` /* button: a friend, max 14 */, t`Hug` /* button: a friend, max 14 */]; return ['', l.length ? l[T.turn % l.length] : '']
}
export const buddyPlugin: Plugin = {
  name: 'buddy', order: 4,
  install(g: Game) {
    g.buddies = (a, b, o = {}) => {
      check(o, 'BuddiesOptions', 'g.buddies'); for (const e of [a, b]) if (!(e as Nimble)?.skills?.by?.makes) fail(`g.buddies(): ${e?.label ?? 'nobody'} has no moves of his own.`, "Give two characters or creatures: g.buddies(hero, g.character('ranger_m', { skills: true }))."); if (a === b) fail(`g.buddies(): ${a.label} was given twice.`, 'It takes two: g.buddies(hero, friend).')
      const T: Two = { a: a as Pal, b: b as Pal, o, turn: 0, busy: 0, follows: false, stood: 0, ball: -9, side: 1, hid: 0, glad: '' }, l = all.get(g) ?? []; if (!l.length) all.set(g, l); l.push(T)
      const did = (deed: string, w: Pal, m: Pal) => { T.turn++; o.run?.(deed, w, m) }
      for (const [w, m] of [[T.a, T.b], [T.b, T.a]] as const) {
        // A greeting is for whoever stands or strolls: nobody runs through a whole game with that on the screen.
        let word = '', at = -9; const asks = () => { at = g.clock.tick; const [need, greet] = what(g, w, m, T); word = need || (w.pacing < 2.2 ? greet : ''); u.prefer = need && (need !== CLIMB() || m.motion.name === 'cups' /* he holds his hands for her */) ? 1.5 : -1.2 /* whatever else there is to use comes before a hug, and before a way up that may be meant */; return word }
        const u = { r: 2.4, prefer: 0, when: (who: Entity) => who === w && !w.skills.by!.carries /* that is thrown first */ && !m.skills.by!.made && (g.clock.tick - at >= 6 ? asks() : word) !== '', label: () => word, run: () => { if (!w.skills.by!.with(m)) did(sourceOf(word), w, m) /* else the move says it */ } }; g.use(m, u)
        // What was done is told by the move that does it, as they have hold of each other: whoever has begun it, and whatever the button says by then.
        const e = w as unknown as Entity; e.on('move', (name: string) => { const deed = DEEDS[name], P = deed ? bodyOf(w)?.pair : undefined; if (P?.lead.e !== w || P.mate.e !== m) return; const { does } = P; P.does = () => { does?.(); did(deed, w, m) } }); e.on('lift', (x: Entity) => { if (x === m) did('Carry', w, m) })
      }
      const throws = (e: Pal, to: Pal) => (e as unknown as Entity).on('catch', () => { if (!e.player) g.after(0.7, () => { if (e.alive && e.skills.by?.carries) void e.do('toss', to) }) }); throws(T.a, T.b); throws(T.b, T.a)
    }
  },
  sceneStart(g: Game) { all.delete(g) },
  tick(g: Game) { const l = all.get(g); if (l && g.clock.tick % EVERY === 0) for (const T of l) { if (T.a.asleep && T.b.asleep) continue /* far from everybody they rest side by side */; if (!T.b.player && T.b.alive) minds(g, T, T.b, T.a); else if (!T.a.player && T.a.alive) minds(g, T, T.a, T.b) } },
}
/** What somebody does by himself whom nobody plays. m: him, w: the other one. */
function minds(g: Game, T: Two, m: Pal, w: Pal) {
  const by = m.skills.by!, name = m.motion.name, d = apart(m, w), stays = () => { if (T.follows) { T.follows = m.sprinting = false; m._legs?.stop() } }
  if (by.made || LIES.has(name) || name === 'borne' || name === 'hoists' || w.motion.name === 'reaches_down' || m.parent || g.time < T.busy) { stays(); return } if (name === 'cups' || by.carries) { if (by.carries) T.ball = g.time; else if (d > 3.2) void m.do('go') /* she has gone on */; stays(); return }
  // First of all he helps, then he is glad with him, then he comes along.
  if (LIES.has(w.motion.name) && Math.abs(w.pos.y - m.pos.y) < 1 && d < 12) { if (d < 2.4) { stays(); if (w.motion.t > 1.1 /* she lies, and he has seen it */) { T.busy = g.time + 2.5; void m.do('help_up', w) } } else if (!T.follows) { T.follows = true; m.chase(w, { near: 1.4 }) } return }
  // From the top of a wall he holds his hand down to who stands at its foot.
  const down = m.pos.y - w.pos.y; if (down > 0.7 * w.height && down < 2.4 * w.height && d < 1.6 && m.grounded && w.grounded && holds(m) && holds(w) && !by.carries && reaches(m, w)) { stays(); T.busy = g.time + 3; void m.do('hand_up', w); return }
  if (GLAD.has(job(w)) && d < 9) { stays(); T.glad = job(w); if (job(m) !== job(w)) { T.busy = g.time + 0.4; void m.do(job(w)) } return } if (T.glad) { by.quits(T.glad); T.glad = '' }
  if (T.o.follows === false || (m as unknown as Entity).brain /* that steers him */) return; T.stood = Math.hypot(w.vel.x, w.vel.z) < 0.4 ? T.stood + SECONDS : 0
  // The other one stands at a wall that is too high: he goes there first, turns his back to it and makes a step of his hands.
  const uses = (w.player as unknown as { data: { $use?: { e?: unknown } } } | undefined)?.data.$use?.e, wall = T.stood > 0.6 && (!uses || uses === m /* else she wants something there, and not up */) && holds(m) && holds(w) && Math.abs(w.pos.y - m.pos.y) < 0.6 && lifts(m, w) ? wallOf(g, w, m) : undefined; if (wall) { const s = Math.sign((m.pos.x - w.pos.x) * wall.nz - (m.pos.z - w.pos.z) * wall.nx) || 1; wall.x += wall.nz * s * 0.45 * m.height; wall.z -= wall.nx * s * 0.45 * m.height } // beside whoever stands before it already
  if (wall) { const off = Math.hypot(wall.x - m.pos.x, wall.z - m.pos.z); if (off < 0.35) { stays(); m.yaw = Math.atan2(wall.nx, wall.nz); T.busy = g.time + 0.5; void m.do('cups') } else { T.follows = true; m.goTo([wall.x, wall.z], { near: 0.2 }) } return }
  // Out of the way of whoever comes running at him, to the side on which he stands already.
  const { x: vx, z: vz } = w.vel, v = Math.hypot(vx, vz), x = m.pos.x - w.pos.x, z = m.pos.z - w.pos.z; if (v > 1 && d < 2.4 && x * vx + z * vz > 0.7 * v * d) { const s = (x * vz - z * vx > 0 ? 1.4 : -1.4) / v; T.follows = true; m.goTo([m.pos.x + vz * s, m.pos.z - vx * s], { near: 0.2, look: w }); return }
  // Whoever stands there with something to throw and looks at him wants to throw it: he runs off some steps, and looks. All else she may carry where she likes, and he comes along.
  const load = w.skills.by!.carries as { throwable?: boolean } | undefined, has = !!load?.throwable && !w.skills.by!.with(m) && T.stood > 0.25 && w.forward.dot(w.dirTo(m)) > 0.7; if (has) T.ball = g.time
  if (has && d < 3.2) { if (d < 2.8) { const to = room(g, w, m, 4.4); if (to) { T.follows = true; m.goTo(to, { near: 0.3, look: w }) } } return } if (g.time - T.ball < 1.8 && d < 9) { stays(); (m as unknown as { face(e: Entity): void }).face(w); return }
  along(g, T, m, w, d, v, stays)
}
/** He comes along at her side, as fast as she is, and stops there when she does. Then he stands still, as long as he does not hide her. */
function along(g: Game, T: Two, m: Pal, w: Pal, d: number, v: number, stays: () => void) {
  if (!w.grounded && !w.swimming && d < 6) return // she leaps: he goes on as he did
  const near = T.o.near ?? 1.3, p = at(w), q = m.pos, goes = v > 0.6, off = wrapAngle(Math.atan2(q.x - p.x, q.z - p.z) - looks(w)), hides = d < 0.45 * near || Math.abs(off) > 1.95 && d < 4.5; T.hid = hides && !goes ? T.hid + SECONDS : 0
  if (!goes && !hides && d < near + 0.7) { stays(); return } if (!goes && !T.follows && T.hid < 0.35 && d < near + 0.9) return
  const to = Math.abs(p.y - q.y) < 0.6 * m.height && d < 8 && !w.skills.plane ? beside(g, T, m, w, near, off) : undefined, run = v > 1.05 * m.speed || d > near + 2 ? m.sprintSpeed : m.speed, straight = (x: number, z: number) => g.nav.straight(m, [x, p.y, z], { as: m })
  // From far off, from another floor, round a corner and in a narrow passage he only comes after her.
  if (!to || !straight(to[0], to[1])) { m.sprinting = run > m.speed; if (d > near + 0.7 || T.follows && d > near + 0.1) { T.follows = true; m.chase(w, { near }) } else stays(); return }
  const x = to[0] - q.x, z = to[1] - q.z, l = Math.hypot(x, z); if (!goes) { m.sprinting = false; if (l < 0.3) stays(); else { T.follows = true; m.goTo(to, { near: 0.2, speed: l < 1.4 ? 1.3 * m.walkSpeed : m.speed }) } return }
  // Her pace, and a little more or less until he is there.
  const vx = w.vel.x + 1.8 * x, vz = w.vel.z + 1.8 * z, speed = clamp(Math.hypot(vx, vz), 0, run); if (speed < 0.5) { stays(); return } m.sprinting = speed > 1.08 * m.speed
  const X = to[0] + 0.4 * w.vel.x, Z = to[1] + 0.4 * w.vel.z; T.follows = true; m.goTo(straight(X, Z) ? [X, Z] : to, { near: 0.15, speed })
}
