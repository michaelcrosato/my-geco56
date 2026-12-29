// Two who go together. The button says what the one can do for the other just now: help him up, carry him, a leg up at a wall, a hand down from
// its top, a hug when all is well. If one of them is played by nobody, he has a small mind of his own: he comes along, stands at the wall that
// is too high for one, gets the other one onto his feet again, throws back what he catches, and is glad when the other one is.
import type { Game, Plugin } from '../game'
import { check, fail } from '../core/errors'
import type { Entity } from '../core/entity'
import type { Nimble } from '../char/skills'
import { t } from '../ui/lines'

export interface BuddiesOptions {
  /** Whom nobody plays comes along with the other one. Default true. */
  follows?: boolean
  /** Metres that he keeps then. Default 1.8. */
  near?: number
  /** What the button says when nobody needs help: moves that take two, by turns. [] for nothing. Default ['High five', 'Hug']. */
  greets?: string[]
  /** Runs when one has done something with the other: what it was, by its word on the button. */
  run?: (what: string, who: any, friend: any) => void
}
declare module '../game' {
  interface Game {
    /** Two friends: g.buddies(hero, friend). Beside each other the button helps up, carries, gives a leg up or a hand, and hugs; whom nobody plays comes along and helps by himself. Works for two players as well. */
    buddies(a: Entity, b: Entity, o?: BuddiesOptions): void
  }
}
type Pal = Nimble & { do(move: string, at?: Entity): Promise<boolean>; motion: { name: string; t: number }; player?: { bot?: unknown }; hp: number; maxHp: number; height: number; chase(e: Entity, o?: object): unknown; grounded: boolean; goTo(at: readonly number[], o?: object): unknown; halt?(): void; _legs?: { stop(): void } }
interface Two { a: Pal; b: Pal; o: BuddiesOptions; turn: number; busy: number; follows: boolean; stood: number; /** When there was last something to throw. */ ball: number }
const LIES = new Set(['asleep', 'downed', 'floored', 'face_down', 'dazed', 'lying']), GLAD = new Set(['dance', 'cheer', 'clap', 'sing'])
const all = new WeakMap<Game, Two[]>()
/** An animal is a friend too, but it can hold nobody. */ const holds = (e: Pal) => !!(e as unknown as { rig?: unknown }).rig
const job = (e: Pal) => e.skills.by?.job ?? '', apart = (a: Entity, b: Entity) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)

/** The wall before him that is too high for one and not for two: where somebody stands at its foot, and the way out of it. */
function wallOf(g: Game, e: Pal): { x: number; z: number; nx: number; nz: number } | undefined {
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw), h = e.height, hit = g.physics.ray([e.pos.x, e.pos.y + 0.6 * h, e.pos.z], [s, 0, c], { max: 2.4, ignore: g.entities.filter((x) => x.actor) }); if (!hit || Math.abs(hit.normal.y) > 0.3) return
  const { x, z } = hit.point, top = g.physics.ground(x - hit.normal.x * 0.35, z - hit.normal.z * 0.35, e.pos.y + 2.5 * h, e)?.y; if (top === undefined || top - e.pos.y < 1.25 * h || top - e.pos.y > 2.4 * h) return
  const l = Math.hypot(hit.normal.x, hit.normal.z) || 1, nx = hit.normal.x / l, nz = hit.normal.z / l; return { x: x + nx * 0.42 * h, z: z + nz * 0.42 * h, nx, nz }
}
/** A place some metres from him with floor all the way there, as straight on from where the other one stands now as there is one. */
function room(g: Game, w: Pal, m: Pal, far: number): [number, number] | undefined {
  const a = Math.atan2(m.pos.x - w.pos.x, m.pos.z - w.pos.z); for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) {
    const s = Math.sin(a + off), c = Math.cos(a + off); let ok = true; for (let d = 1.2; ok && d <= far + 0.8; d += 0.8) { const y = g.physics.ground(w.pos.x + s * d, w.pos.z + c * d, w.pos.y + 0.9 * w.height, w)?.y; ok = y !== undefined && Math.abs(y - w.pos.y) < 0.5 } if (ok) return [w.pos.x + s * far, w.pos.z + c * far]
  } return
}
/** What the one can do for the other, and how he greets him when there is nothing: words that are moves as well (char/motion/knobs.ts). */
function what(g: Game, w: Pal, m: Pal, T: Two): [need: string, greet: string] {
  const up = w.pos.y - m.pos.y, h = w.height; if (up > 0.7 * h) return [up < 3 * h && holds(w) && holds(m) ? t`Pull up` /* button: a friend who stands below, max 14 */ : '', '']; if (up < -0.7 * h) return ['', '']
  if (LIES.has(m.motion.name)) return [t`Help up` /* button: a friend who lies there, max 14 */, '']; if (m.afflicted?.('dizzy') || m.afflicted?.('drunk') || m.maxHp > 0 && m.hp < 0.3 * m.maxHp) return [t`Carry`, '']
  if (m.motion.name === 'cups' || holds(w) && holds(m) && apart(w, m) < 1.8 && wallOf(g, w)) return [t`Leg up` /* button: a friend at a wall, max 14 */, '']; const l = T.o.greets ?? [t`High five` /* button: a friend, max 14 */, t`Hug` /* button: a friend, max 14 */]; return ['', l.length ? l[T.turn % l.length] : '']
}
export const buddyPlugin: Plugin = {
  name: 'buddy', order: 4,
  install(g: Game) {
    g.buddies = (a, b, o = {}) => {
      check(o, 'BuddiesOptions', 'g.buddies'); for (const e of [a, b]) if (!(e as Nimble)?.skills?.by?.makes) fail(`g.buddies(): ${e?.label ?? 'nobody'} has no moves of his own.`, "Give two characters or creatures: g.buddies(hero, g.character('ranger_m', { skills: true })).")
      const T: Two = { a: a as Pal, b: b as Pal, o, turn: 0, busy: 0, follows: false, stood: 0, ball: -9 }, l = all.get(g) ?? []; if (!l.length) all.set(g, l); l.push(T)
      for (const [w, m] of [[T.a, T.b], [T.b, T.a]] as const) {
        let word = '', at = -9; const asks = () => { at = g.clock.tick; const [need, greet] = what(g, w, m, T); word = need || (w.forward.dot(w.dirTo(m)) > 0.5 ? greet : ''); u.prefer = need ? 1.5 : -1.2 /* whatever else lies there comes before a hug */; return word }
        const u = { r: 2.4, prefer: 0, when: (who: Entity) => who === w && !w.skills.by!.carries /* that is thrown first */ && !m.skills.by!.made && (g.clock.tick - at >= 6 ? asks() : word) !== '', label: () => word, run: () => { T.turn++; o.run?.(word, w, m) } }; g.use(m, u)
      }
      const throws = (e: Pal, to: Pal) => (e as unknown as Entity).on('catch', () => { if (!e.player) g.after(0.7, () => { if (e.alive && e.skills.by?.carries) void e.do('toss', to) }) }); throws(T.a, T.b); throws(T.b, T.a)
    }
  },
  sceneStart(g: Game) { all.delete(g) },
  tick(g: Game) { const l = all.get(g); if (l && g.clock.tick % 8 === 0) for (const T of l) { if (!T.b.player && T.b.alive) minds(g, T, T.b, T.a); else if (!T.a.player && T.a.alive) minds(g, T, T.a, T.b) } },
}
/** What somebody does by himself whom nobody plays. m: him, w: the other one. */
function minds(g: Game, T: Two, m: Pal, w: Pal) {
  const by = m.skills.by!, name = m.motion.name, d = apart(m, w), stays = () => { if (T.follows) { T.follows = false; m._legs?.stop() } }
  if (by.made || LIES.has(name) || name === 'borne' || name === 'hoists' || w.motion.name === 'reaches_down' || m.parent || g.time < T.busy) { stays(); return } if (name === 'cups' || by.carries) { if (by.carries) T.ball = g.time; else if (d > 3.2) by.stop() /* she has gone on */; stays(); return }
  // First of all he helps, then he is glad with him, then he comes along.
  if (LIES.has(w.motion.name) && Math.abs(w.pos.y - m.pos.y) < 1 && d < 12) { if (d < 2.4) { stays(); if (w.motion.t > 1.1 /* she lies, and he has seen it */) { T.busy = g.time + 2.5; void m.do('help_up', w) } } else if (!T.follows) { T.follows = true; m.chase(w, { near: 1.4 }) } return }
  // From the top of a wall he holds his hand down to who stands at its foot.
  const down = m.pos.y - w.pos.y; if (down > 0.7 * w.height && down < 2.4 * w.height && d < 1.6 && m.grounded && w.grounded && holds(m) && holds(w) && !by.carries) { stays(); T.busy = g.time + 3; void m.do('hand_up', w); return }
  if (GLAD.has(job(w)) && d < 9) { stays(); if (job(m) !== job(w)) { T.busy = g.time + 0.4; void m.do(job(w)) } return }
  if (T.o.follows === false || (m as unknown as Entity).brain /* that steers him */) return; T.stood = Math.hypot(w.vel.x, w.vel.z) < 0.4 ? T.stood + 8 / 60 : 0
  // The other one stands at a wall that is too high: he goes there first, turns his back to it and makes a step of his hands.
  const wall = T.stood > 0.6 && holds(m) && holds(w) && Math.abs(w.pos.y - m.pos.y) < 0.6 ? wallOf(g, w) : undefined; if (wall) { const s = Math.sign((m.pos.x - w.pos.x) * wall.nz - (m.pos.z - w.pos.z) * wall.nx) || 1; wall.x += wall.nz * s * 0.45 * m.height; wall.z -= wall.nx * s * 0.45 * m.height } // beside whoever stands before it already
  if (wall) { const off = Math.hypot(wall.x - m.pos.x, wall.z - m.pos.z); if (off < 0.35) { stays(); m.yaw = Math.atan2(wall.nx, wall.nz); T.busy = g.time + 0.5; void m.do('cups') } else { T.follows = true; m.goTo([wall.x, wall.z], { near: 0.2 }) } return }
  // Out of the way of whoever comes running at him, to the side on which he stands already.
  const { x: vx, z: vz } = w.vel, v = Math.hypot(vx, vz), x = m.pos.x - w.pos.x, z = m.pos.z - w.pos.z; if (v > 1 && d < 2.4 && x * vx + z * vz > 0.7 * v * d) { const s = (x * vz - z * vx > 0 ? 1.4 : -1.4) / v; T.follows = true; m.goTo([m.pos.x + vz * s, m.pos.z - vx * s], { near: 0.2, look: w }); return }
  // Whoever has a ball in his hands wants to throw it: he runs off some steps, and looks.
  const near = T.o.near ?? 1.8, has = w.skills.by!.carries && !w.skills.by!.with(m); if (has) T.ball = g.time; const plays = g.time - T.ball < 1.8; if (has && d < 3.2) { if (d < 2.8 && !T.follows) { const at = room(g, w, m, 4.4); if (at) { T.follows = true; m.goTo(at, { near: 0.3, look: w }) } } return } if (plays && d < 9) { stays(); (m as unknown as { face(e: Entity): void }).face(w); return }
  if (d > near + 0.7) { if (!T.follows) { T.follows = true; m.chase(w, { near }) } } else if (d < near + 0.1) stays()
}
