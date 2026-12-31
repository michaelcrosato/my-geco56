// Presses in words: 'sprint 1, jump 0.2, until land, left+run 0.5, stop 0.4'. A station's show is written like this; the test, the film
// and the double all play it. The engine's own tests know the same words (tests/motion-kit.mjs).
import { fail, type Entity, type Game, type InputSetOptions, type Player } from 'geco'

/** Whoever has legs: somebody of the library, a creature, a model of one's own. */
export type Body = Entity & { height: number; radius: number; grounded: boolean; doing: string; steers: boolean; /** How hard he is to push aside. */ weight: number; hold?(slot: 'right', what?: string): unknown; /** Only people tell which move they make. */ motion?: { name: string; beat: string; t: number }; /** And what their hands do besides: by.job. */ skills?: { by?: { readonly job: string; readonly carries?: unknown } }; strafe?: boolean; pacing: number; jumps: number }
/** Says on every step what his player presses, or null when it is over. */
export type Driver = (who: Body) => InputSetOptions | null

/** How far the stick is pushed, and which way, in radians to the left of ahead. */
const PUSH: Record<string, number> = { stop: 0, creep: 0.15, stroll: 0.35, walk: 0.5, jog: 0.7, run: 1, sprint: 1 }, WAY: Record<string, number> = { ahead: 0, left: Math.PI / 2, right: -Math.PI / 2, back: Math.PI }, ALSO: Record<string, string> = { use: 'interact' }
interface Part { push?: number; sprint?: boolean; way?: number; press: string[]; hold: string[]; drop: string[]; until?: string; seconds: number }

/**
 * Each part lasts its seconds: a push of the stick stays until the next one, a button is let go again (0.1 s without a number). Joined
 * with + things begin together. Also: wait 0.3 · hold crouch, drop crouch · turn 45 (degrees to the left of ahead) · until land, until
 * hang: at most three seconds, by what he does or by the name of his move; until ripe: until it is the moment to let go of a rope or a bar.
 */
export function parse(text: string): Part[] {
  return text.split(',').map((x) => x.trim()).filter(Boolean).map((part) => {
    const o: Part = { press: [], hold: [], drop: [], seconds: NaN }, [, body, time] = /^(.*?)(?:\s+(-?[\d.]+))?$/.exec(part)!
    for (const word of body.split('+').map((w) => w.trim())) {
      const [first, second] = word.split(/\s+/), two = /^(until|hold|drop)$/.test(first); if (!first || two !== !!second) fail(`keys: "${part}" is no part of a script.`, "Example: 'sprint 1, jump 0.2, until land, left+run 0.5, hold crouch, stop 0.4'.")
      if (first === 'until') { o.until = second; o.seconds = 3 } else if (first === 'hold' || first === 'drop') o[first].push(ALSO[second] ?? second)
      else if (first === 'turn') { o.way = +time * Math.PI / 180; o.seconds = 0; return o } else if (first in PUSH) { o.push = PUSH[first]; o.sprint = first === 'sprint' } else if (first in WAY) o.way = WAY[first]; else if (first !== 'wait') o.press.push(ALSO[first] ?? first)
    }
    if (Number.isNaN(o.seconds)) o.seconds = time === undefined ? 0.1 : +time; if (!(o.seconds >= 0)) fail(`keys: "${part}" has no time.`, "Write seconds behind it: 'run 0.5'."); return o
  })
}
const doing = (who: Body, what: string, way: number) => {
  if (what === 'land') return who.grounded; if (what !== 'ripe') return who.doing === what || who.motion?.name === what
  const { x, y, z } = who.vel, on = x * Math.sin(way) + z * Math.cos(way); return on > 2.4 && y > 0.6 * on // he swings up, the way the stick points: whoever lets go now flies furthest
}
/** The buttons that such words press. */
export const buttons = (text: string) => { const all = parse(text); return [...new Set([...(all.some((p) => p.sprint) ? ['sprint'] : []), ...all.flatMap((p) => [...p.press, ...p.hold])])] }
/** Plays such words. ahead: the way that counts as ahead, in radians. */
export function keys(text: string, ahead = 0): Driver {
  const parts = parse(text), held = new Set<string>(); let i = -1, left = 0, push = 0, way = 0, sprint = false
  return (who) => {
    let p = parts[i], first = false
    while (i < parts.length && (left <= 0 || p?.until && !first && doing(who, p.until, ahead + way))) { if (!(p = parts[++i])) return null; left = Math.round(p.seconds * 60); first = true; if (p.push !== undefined) { push = p.push; sprint = !!p.sprint } way = p.way ?? way; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k) }
    left--; const a = ahead + way; return { dir: { x: Math.sin(a) * push, z: Math.cos(a) * push }, hold: [...held, ...p.press, ...(sprint ? ['sprint'] : [])], press: first ? p.press : [] }
  }
}
/** Plays the show of a station, as soon as what moves there is where it should be. */
export const showing = (g: Game, s: { show: string; face?: number; ready?(g: Game): boolean }): Driver => {
  const presses = keys(s.show, s.face)
  let on = !s.ready, first = true
  return (who) => {
    if (!on && !s.ready!(g)) return {}
    on = true
    const o = presses(who)
    // A move such as climbing a ladder reads the stick as well as
    // the direction in the world. Give the double and the replay
    // the station's starting view, even after a change of body.
    if (first && o) { o.yaw = s.face ?? 0; first = false }
    return o
  }
}
/** A player of the computer who does what a driver says: the double, and she who plays behind the title, where the menu has everybody else's buttons. */
export function bot(g: Game, driver: Driver): Player {
  const n = g.players.length; g.inputs.setPlayers(n + 1); g.onEnd(() => { if (g.players.length > n) g.inputs.setPlayers(n) }); const p = g.players[n]; p.bot = true; p.device = 'bot'
  p.think = () => { const o = p.entity?.alive ? driver(p.entity as Body) : null; p.input.set({ hold: [], dir: null, ...o }); if (!o) p.think = undefined }; return p
}
/** Gives a player his buttons back. */
export function release(p: Player) { if (p.data.$driver) { p.data.$driver = undefined; p.input.free() } }
/** Lets a driver have a player's buttons until it is done, or until another one takes them. */
export function drive(g: Game, driver: Driver, p: Player = g.player): Promise<void> {
  p.data.$driver = driver
  return new Promise((done) => { const stop = g.update(() => { const who = p.entity as Body | undefined, mine = p.data.$driver === driver, o = mine && who?.alive ? driver(who) : null; if (o) return p.input.set({ hold: [], ...o }); if (mine) release(p); stop(); done() }) })
}
