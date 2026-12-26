// Lessons: what a player has to learn, one after the other. Each is one line that stays until it has been done, and everybody learns in their own part of the picture.
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import type { Bot } from '../play/bot'
import type { Entity } from '../core/entity'
import { check, fail, guard, suggest } from '../core/errors'
import { knows, learn, type Hud } from '../ui/hud'
import type { GuideTarget, Guide } from './guide'
import { num, shown, t } from '../ui/lines'

export interface LessonOptions {
  /** What to do, in one line: 'Hold [sprint] to run'. Buttons in brackets are drawn for the device that is used. */
  say: string
  /** The action to use, or several. Default: the buttons in say. */
  do?: string | string[]
  /** How often. Default 1. */
  times?: number
  /** For how many seconds in all it is held. */
  seconds?: number
  /** Your own test instead: () => hero.pos.y > 3. */
  until?: () => unknown
  /** Leads there. Without do and until it is learnt on arrival. */
  at?: GuideTarget
  /** Somebody who says something to it, and what: [master, 'Up and over!']. */
  told?: [who: Entity | string, line: string]
  /** Runs when it begins, to put up what is needed. What it gives back is gone afterwards: () => g.prop('crate', { pos: [4, 0] }). */
  begin?: () => unknown
  /** How the computer does it, in tests, clips and for g.bot, where using the buttons or going there is not enough: (g, bot) => bot.goTo(top). */
  play?: (g: Game, bot: Bot) => unknown
  icon?: string
}
export interface LessonsOptions {
  /** A name: whoever has learnt all of them is not taught again, also on another day. */
  once?: string
  /** Shows how many there are: 2 / 5. Default: from three on. */
  count?: boolean
  /** Only this player learns. Default: everybody. */
  player?: Player
}
/** Seconds after which a lesson that was not done comes back: the line goes after twelve by itself. */
const AGAIN = 24
/** What is done for a while and not pressed. */
const SOFT = /^(move|look)$/
/** How far somebody has got with one lesson. */
class Pupil {
  private n = new Map<string, number>(); private held = new Set<string>(); done = false; /** When it was done. */ at = 0
  constructor(readonly p: Player) {}
  /** Another lesson begins. What is held just now counts once it was let go. */
  begin(acts: readonly string[]) { this.n.clear(); this.done = false; this.at = 0; for (const a of acts) if (!SOFT.test(a) && this.down(a)) this.held.add(a) }
  private down(a: string) { const i = this.p.input; return a === 'move' ? i.dir.lengthSq() > 0.1 : a === 'look' ? Math.abs(i.look.x) + Math.abs(i.look.y) > 1e-4 : i._does(a) }
  use(acts: readonly string[], times: number, seconds: number | undefined, dt: number) {
    const { n, held } = this; for (const a of acts) { const soft = SOFT.test(a), on = this.down(a), more = !on ? 0 : seconds !== undefined || soft ? dt : held.has(a) ? 0 : 1; if (more) n.set(a, (n.get(a) ?? 0) + more); if (on && !soft) held.add(a); else held.delete(a) }
    return acts.every((a) => (n.get(a) ?? 0) >= (seconds ?? (SOFT.test(a) ? 0.35 : times)) - 1e-6)
  }
}
/** The lessons as somebody goes through them: one player, or all who share a picture. */
class Course {
  private i = -1; over = false; private seen = 0; private guide?: Guide; private props: unknown
  constructor(readonly g: Game, readonly list: LessonOptions[], readonly pupils: Pupil[], readonly hud: Hud, readonly count: boolean) { this.next() }
  get now(): LessonOptions | undefined { return this.over ? undefined : this.list[this.i] }
  get acts(): string[] { return this.now ? actsOf(this.g, this.now) : [] }
  private next() {
    this.end(); this.i++; const l = this.list[this.i], { g } = this, to = this.hud.player ? { player: this.hud.player } : {}; if (!l) { this.over = true; return } this.seen = 0; for (const p of this.pupils) p.begin(this.acts); this.props = l.begin && guard('g.lessons begin', l.begin)
    if (l.at !== undefined) this.guide = g.guide(l.at, to); if (l.told) void g.say(l.told[0], l.told[1], { seconds: 1.4 + l.told[1].length / 16, ...to }); this.tell(l)
  }
  /** Shows it, where somebody of them looks at this screen. */
  private tell(l: LessonOptions) { if (this.pupils.some((p) => p.p.local)) void this.hud.hint(l.say, { done: () => this.now !== l || this.pupils.some((p) => p.done), icon: l.icon, ...(this.count ? { note: `${num(this.i + 1)} / ${num(this.list.length)}` } : {}) }) }
  private end() { this.guide?.remove(); this.guide = undefined; for (const x of [this.props].flat()) (x as { remove?(): void } | undefined)?.remove?.(); this.props = undefined }
  tick(dt: number) {
    const l = this.now, { g, acts } = this; if (!l) return; this.seen += dt; let first = Infinity
    for (const p of this.pupils) { if (!p.done && (l.until ? guard('g.lessons until', l.until) : acts.length ? p.use(acts, l.times ?? 1, l.seconds, dt) : this.guide?.there(p.p))) { p.done = true; p.at = g.time } if (p.done) first = Math.min(first, p.at) }
    // Whoever shares a picture learns together: once somebody has done it, the others get a moment more. And that it was done can be seen for a moment.
    if (g.time - first > (this.pupils.every((p) => p.done) ? 0.45 : 6)) this.next(); else if (this.seen > AGAIN) { this.seen = AGAIN / 2; if (!this.hud.remind(l.say)) this.tell(l) }
  }
  stop() { this.over = true; this.end() }
}
const actsOf = (g: Game, l: LessonOptions): string[] => l.until ? [] : l.do !== undefined ? [l.do].flat() : [...l.say.matchAll(/\[(\w+)\]/g)].map((m) => m[1]).filter((n) => n === 'move' || n === 'look' || g.inputs.index.has(n))
interface Class { courses: Course[]; o: LessonsOptions; done: (taught: boolean) => void }
const running = new WeakMap<Game, Class[]>()

export interface LessonsCall {
  (list: LessonOptions[], o?: LessonsOptions): Promise<boolean>
  /** Ends all that are going on, as if they had been learnt. */ skip(): void
  /** @internal what somebody learns just now, and with which buttons */ of(p: Player): LessonOptions & { acts: string[] } | undefined
}
declare module '../game' {
  interface Game {
    /**
     * Teaches what a player has to know, one thing after the other: g.lessons([{ say: 'Hold [sprint] to run', seconds: 1 }, { say: 'Jump the gap', until: () => hero.pos.z > 12, at: ledge }], { once: 'first steps' }).
     * Each stays until it has been done, and comes back if it is not. Everybody learns in their own part of the picture. Await it: true when it was taught, false when they knew it already.
     */
    lessons: LessonsCall
  }
}
const SKIP = t`Skip the lessons` /* in the pause menu */
export const lessonsPlugin: Plugin = {
  name: 'lessons', order: 7,
  install(g) {
    const teach = (list: LessonOptions[], o: LessonsOptions = {}): Promise<boolean> => {
      check(o, 'LessonsOptions', 'g.lessons'); if (!Array.isArray(list) || !list.length) fail('g.lessons() needs a list of lessons.', "Example: g.lessons([{ say: 'Hold [sprint] to run', seconds: 1 }, { say: 'Climb up here', at: tower }]).")
      list.forEach((l, i) => {
        const at = `g.lessons[${i}]`; check(l, 'LessonOptions', at); for (const a of l.do === undefined ? [] : [l.do].flat()) if (a !== 'move' && a !== 'look' && !g.inputs.index.has(a)) fail(`${at}: the game has no action called "${a}".`, suggest(a, ['move', 'look', ...g.inputs.index.keys()]))
        if (!l.until && l.at === undefined && !actsOf(g, l).length) fail(`${at} "${l.say}" has no end: nothing tells when it has been learnt.`, "Say which button: do: 'jump', or put it into the words: '[jump] over it'. Or until: () => hero.pos.y > 3, or at: tower.")
      })
      if (g.demo) return new Promise(() => { /* nobody learns anything behind the title */ }); if (o.once && knows(g, o.once) || g.attract.now || (g as { challenge?: unknown }).challenge) return g.wait(0).then(() => false)
      const all = running.get(g) ?? []; running.set(g, all); const people = o.player ? [o.player] : g.players.filter((p) => !p.bot), count = o.count ?? list.length > 2, own = g.render.rigs.length > 1 || !!o.player || people.some((p) => !p.local)
      return new Promise((done) => { all.push({ o, done, courses: own ? people.map((p) => new Course(g, list, [new Pupil(p)], p.hud, count)) : [new Course(g, list, people.map((p) => new Pupil(p)), g.hud, count)] }) })
    }
    g.lessons = Object.assign(teach, {
      skip: () => { for (const c of running.get(g) ?? []) for (const x of c.courses) x.stop() },
      of: (p: Player) => { for (const c of running.get(g) ?? []) for (const x of c.courses) { const l = x.now; if (l && x.pupils.some((q) => q.p === p && !q.done)) return { ...l, acts: x.acts } } return undefined },
    })
    const S = g.ui.shell; S.vocabulary.add('skiplessons')
    S.halts.push({ id: 'skiplessons', get label() { return (S.o.words as Record<string, string> | undefined)?.skiplessons ?? shown(SKIP) }, icon: 'next', order: 14, hidden: () => !running.get(g)?.length, run: () => { g.resume(); g.net.send('$skiplessons') } })
  },
  sceneStart(g) { running.set(g, []); g.on('$skiplessons', () => g.lessons.skip()) /* online on every machine */ },
  tick(g, dt) {
    const all = running.get(g)!; if (!all.length || g.filming) return
    for (const c of [...all]) { for (const x of c.courses) x.tick(dt); if (!c.courses.every((x) => x.over)) continue; all.splice(all.indexOf(c), 1); if (c.o.once) learn(g, c.o.once); g.clock.woke = true; c.done(true) }
  },
}
