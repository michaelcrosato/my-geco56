// The frame around every game: title over the live scene, modes and levels, players joining, pause, settings, help, credits, winning and losing.
import { TOLL, type Mood } from './grave'
import { pointName, resume } from '../kit/point'
import { fallen } from '../kit/dread'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Game, SceneFn } from '../game'
import type { Player } from '../input/input'
import type { Item, MenuItemOptions } from './menu'
import type { Layer } from './nav'
import type { Ui } from './ui'
import { Entity } from '../core/entity'
import { machine } from '../core/device'
import { check, fail, guard, report, suggest, warn } from '../core/errors'
import { clamp, damp } from '../core/math'
import { howto, type HowtoCardOptions } from './howto'
import { curtain, type CardOptions } from '../core/loading'
import { iconAuthors } from './icons'
import { lettering, splitTitle, type LetterOptions } from './letters'
import { Confetti, MoteField } from './motes'
import type { StandingOptions } from './standings'
import { Tally } from './tally'
import { div, esc } from './ui'

/** Short rows on a card, by name: { Star: '0:48', Jewels: (save) => `${save.jewels ?? 0} / 3` }. */
export type Facts = Record<string, string | number | ((save: any) => string | number | undefined)>
export interface ModeOptions {
  /** Your name for it. The scene gets it as params.mode. */
  id: string
  /** Default: the id. */
  label?: string
  /** One line about it, or (save) => a line that says what the save knows. */
  text?: string | ((save: any) => string)
  /** A short remark beside the name: 'New', or (save) => `${save.rubies ?? 0} / 3`. */
  note?: string | ((save: any) => string)
  /** Short rows on its card: see LevelOptions. */
  facts?: Facts
  icon?: string
  /** Scene to start. Default 'play'. */
  scene?: string
  /** For one person, at once: no lobby, no computer players. For practice, a time trial, a tutorial. */
  alone?: boolean
  /** Values passed to the scene. */
  params?: Record<string, any>
  /** Return true while it cannot be chosen yet, or better a text that says why: (save) => save.coins >= 10 ? false : 'Find 10 coins'. */
  locked?: boolean | string | ((save: any) => boolean | string)
  /** Return true to leave it out, for example "Continue" when there is nothing to continue. Gets g.save. */
  hidden?: (save: any) => boolean
  /** Levels of this mode only, or false for a mode without levels. Default: menu.levels. */
  levels?: (LevelOptions | string)[] | number | false
}
export interface LevelOptions {
  /** Your name for it. The scene gets it as params.level. */
  id: string | number
  /** Default: the id. */
  label?: string
  /** One line about it, or (save) => a line that says what the save knows. */
  text?: string | ((save: any) => string)
  /** A short remark under the name: 'New', or (save) => `${save.rubies ?? 0} / 3`. Records from g.win({ best }) are shown by themselves. */
  note?: string | ((save: any) => string)
  /** Short rows on its card: { Best: '–', Star: '0:48', Jewels: (save) => `${save.jewels ?? 0} / 3` }. The record from g.win({ best }) takes the place of the row with its name, or of 'Best'. */
  facts?: Facts
  icon?: string
  /** Library texture shown as its picture. */
  image?: string
  /** Scene to start. Default 'play'. */
  scene?: string
  /** Values passed to the scene. */
  params?: Record<string, any>
  /** Return true while it cannot be chosen yet, or better a text that says why: (save) => save.coins >= 10 ? false : 'Find 10 coins'. */
  locked?: boolean | string | ((save: any) => boolean | string)
}
export interface ChoiceOptions {
  /** What g.option gives. */
  id: string
  /** Default: the id. */
  label?: string
  /** True, or a text that says why it cannot be chosen yet: (save) => save.stars >= 9 ? false : 'Needs 9 stars'. */
  locked?: boolean | string | ((save: any) => boolean | string)
}
export interface SettingOptions {
  /** Shown in the settings. Default: its name. */
  label?: string
  /** The choices, for example ['Easy', 'Normal', 'Hard'], or with options: [{ id: 'gold', label: 'Gold paint', locked: (save) => save.wins ? false : 'Win a race' }]. Leave out for an on/off switch. */
  choices?: (string | ChoiceOptions)[]
  /** Starting value. Default: the first choice, or off. */
  value?: string | boolean
  /** One line about it. */
  text?: string
  icon?: string
}
export interface PickOptions {
  /** Heading: 'Choose your racer'. Default: its name. */
  label?: string
  /** What to choose from: like the items of g.menu, with model for a 3D preview. */
  items: (MenuItemOptions | string)[]
  /** Set true if two players may take the same one. */
  same?: boolean
}
export interface TitleItemOptions {
  /** Your name for it. */
  id: string
  /** Default: the id. */
  label?: string
  icon?: string
  /** Small words beside the label, or (save) => words. */
  note?: string | ((save: any) => string)
  /** Lower comes first. Play is 0, How to play 50. Default 40. */
  order?: number
  /** Return true to leave it out. Gets g.save. */
  hidden?: (save: any) => boolean
  /** Runs when it is chosen. g.menu, g.shop, g.say, g.ask and g.report open over the title, g.save can be read and written, g.go starts a scene. */
  run: (g: Game) => any
}
export interface ShellOptions {
  /** Ways to play: ['Story', 'Endless'], or with options. Up to three without levels stand on the title itself; more open from Play. */
  modes?: (ModeOptions | string)[]
  /** Levels to choose from: how many (params.level is then 1, 2, 3 …), their names, or with options. Stars given to g.win are kept and shown. */
  levels?: (LevelOptions | string)[] | number
  /** Each level opens when the one before it has been won. */
  inOrder?: boolean
  /** Your own settings, shown first: { difficulty: ['Easy', 'Normal', 'Hard'] }, or with options: { difficulty: { label, choices, value: 'Normal' } }. Read them with g.option('difficulty'). */
  options?: Record<string, SettingOptions | (string | ChoiceOptions)[]>
  /** Things each player chooses before the game starts, by name: { car: { label: 'Choose your car', items: [...] } }. Read them as player.data.car. */
  picks?: Record<string, PickOptions | (MenuItemOptions | string)[]>
  /** What it is about and what is good to know, for How to play. Moves, goal and finds have their cards already; a sentence with [jump] goes on the card of that button. *word* stands out. Cards of your own: { title: 'Shield', icon: 'shield', text: 'Holds one hit' }. */
  howto?: string | (string | HowtoCardOptions)[]
  /** Your own buttons on the title: [{ id: 'coats', label: 'Paint box', icon: 'palette', run: (g) => g.shop({ keep: 'coat', items: COATS }) }]. */
  items?: TitleItemOptions[]
  /** Builds another scene behind the title. Default: the play scene itself, with nobody playing. */
  backdrop?: (g: Game) => any
  /** Extra lines for the credits. */
  credits?: string | string[]
  /** Your own words for the built-in ones, for other languages or to say it better: { play: 'Spielen', restart: 'Back to this morning', won: 'Saved!', lost: 'The night won', sure: 'The day since breakfast is lost.' }. */
  words?: Record<string, string>
}
export interface EndOptions {
  /** Default 'Victory!' or 'Game over'. */
  title?: string
  /** A line or two under the title. */
  text?: string
  /** Who or what ended it, after g.lose: a character or words. In first person its killer is named by itself if it has a name. */
  by?: { name?: string } | string
  /** A piece of advice for the next try, after g.lose. */
  tip?: string
  /** How it feels: 'bleak' a slow dark close over the last picture, 'calm' the same in peace, 'proud' fanfare, rays and confetti. Default 'proud', in the looks horror, noir, cinematic and western (dusty) 'bleak'. */
  mood?: Mood
  /** What to show for it, by name: { Time: '1:23', Coins: 40 }. They count up one after the other. */
  stats?: Record<string, string | number>
  /** 0 to 3. Kept for the level that was played. */
  stars?: number
  /** Records to keep, for this level (or mode, or the game): { Time: 24.6 } in seconds, { Score: 1200 }. Shown here, on the level's card and by g.best('Time'). After a win less is better for times, laps, moves, turns, steps, strokes, tries, falls and deaths (not for 'Time left'); everything else is better when it is more. A game that only ever ends with g.lose keeps the longest time. */
  best?: Record<string, number>
  /** Results of several players: g.players, or a list of { name, score, text, color, portrait }. They stand with their faces, best first; the people at this device stand out. */
  scores?: (Player | StandingOptions)[]
  /** The button that leads on. Default: the next level, if the game was started from menu.levels. */
  next?: { label?: string; scene?: string; params?: any } | false
  /** Seconds until the panel comes, so the last moment can be seen. Default 1.2. */
  delay?: number
}
/** An entry on the title screen, for other parts of the engine and for your own. */
export interface TitleItem { id: string; label: string; icon?: string; run: () => void; /** Small words beside the label. */ note?: string; /** Lower comes first. Play is 0, How to play 50. */ order?: number }

const WORDS = {
  play: 'Play', how: 'How to play', settings: 'Settings', credits: 'Credits', paused: 'Paused', resume: 'Resume', restart: 'Restart', quit: 'Quit to title', next: 'Next', again: 'Play again', retry: 'Try again', continue: 'Continue', kept: 'Checkpoint', menu: 'Menu', won: 'Victory!', lost: 'Game over', back: 'Back', select: 'Select',
  modes: 'Choose a mode', levels: 'Choose a level', sound: 'Sound', all: 'Volume', music: 'Music', effects: 'Effects', voices: 'Voices', controls: 'Controls', look: 'Look speed', invert: 'Invert up and down', picture: 'Picture', quality: 'Quality', shake: 'Screen shake', text: 'Text size', fullscreen: 'Full screen', game: 'Game', on: 'On', off: 'Off',
  by: 'Killed by {who}', auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', small: 'Small', normal: 'Normal', large: 'Large', huge: 'Huge', move: 'Move', lookaround: 'Look around', turn: 'Turn your phone', player: 'Player', join: 'Join', tapjoin: 'Tap to join', lefthalf: 'Left half', righthalf: 'Right half', above: 'Upper half', below: 'Lower half', cpus: 'Computers', lowhealth: 'Low health', finds: 'What you find', tips: 'Good to know', more: 'More', ready: 'Ready!', start: 'Start', computer: 'Computer', players: 'Who is playing?', arrows: 'Arrow keys', keys: 'Change the buttons', press: 'Press a button', reset: 'Back to the original buttons', point: 'Choose', best: 'Best', record: 'New record!', goon: 'Continue', using: 'In use', yours: 'Yours', keep: 'Keep playing', sure: 'The last {n} minutes will be lost.', sure1: 'The last minute will be lost.', saved: 'What has been saved stays.', skip: 'Skip', hold: 'Hold to skip', holdit: 'Hold', captions: 'Captions', theend: 'The end', map: 'Map', nomap: 'There is no map of this place.', readon: 'Read on', putaway: 'Put away', tryit: 'Try it', journal: 'Journal', unread: 'Nothing found yet. What you read is kept here.', packs: 'Art, type and sound', icons: 'Icons', made: 'Made with',
  anykey: 'Press any key', anybutton: 'Press any button', anywhere: 'Tap anywhere',
}
export type Word = keyof typeof WORDS
/** What else a game may call them. */
const SAME: Partial<Record<Word, string[]>> = { lost: ['lose', 'over', 'gameover'], won: ['win', 'victory'] }, ALSO = new Set(Object.values(SAME).flat())
/** The menu options with every short form written out. */
export interface Menu extends Omit<ShellOptions, 'modes' | 'levels' | 'options' | 'picks' | 'items'> { items?: (TitleItemOptions & { label: string })[]; modes: Mode[]; levels: Level[]; options: Record<string, Omit<SettingOptions, 'choices'> & { label: string; choices?: (ChoiceOptions & { label: string })[] }>; picks: Record<string, Pick> }
export interface Mode extends ModeOptions { label: string; levels?: Level[] | false }
export interface Level extends LevelOptions { label: string }
export interface Pick extends PickOptions { label: string; items: Item[] }
/** timeLimit becomes "Time limit". */
const nice = (s: string) => { const w = s.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`).trim(); return w.charAt(0).toUpperCase() + w.slice(1) }
/** Completes the entries of a list that may be plain words, checks each, and makes sure no two have the same id. */
export function entries<T extends { id: string | number; label?: string }>(list: (T | string)[], type: string, where: string): (T & { label: string })[] {
  if (!Array.isArray(list)) fail(`${where} should be a list, but is ${JSON.stringify(list)}.`, `Example: ['One', 'Two'], or [{ id: 'one', label: 'One' }].`)
  const seen = new Set<any>(); return list.map((x, i) => {
    const e = typeof x === 'string' ? { id: x, label: x } as T : check(x, type, `${where}[${i}]`); if (seen.has(e.id)) fail(`${where}: two entries have the id "${e.id}".`, 'Give every one its own id.'); seen.add(e.id); return { ...e, label: e.label ?? nice(String(e.id)) }
  })
}
/** Writes out every short form of game({ menu }), and checks all of it. */
export function tidy(o: ShellOptions): Menu {
  const at = 'game({ menu })'; check(o, 'ShellOptions', at)
  const levels = (l: ShellOptions['levels'], where: string): Level[] => typeof l === 'number' ? Array.from({ length: l }, (_, i) => ({ id: i + 1, label: '' })) : entries<LevelOptions>(l ?? [], 'LevelOptions', where)
  return {
    ...o, items: entries<TitleItemOptions>(o.items ?? [], 'TitleItemOptions', `${at} → items`).map((i) => { if (typeof i.run !== 'function') fail(`${at} → items → ${i.id} has nothing to run.`, "Example: { id: 'coats', label: 'Paint box', run: (g) => g.shop({ keep: 'coat', items: COATS }) }."); return i }), levels: levels(o.levels, `${at} → levels`), modes: entries<ModeOptions>(o.modes ?? [], 'ModeOptions', `${at} → modes`).map((m) => ({ ...m, levels: m.levels ? levels(m.levels, `${at} → modes → ${m.id} → levels`) : m.levels === undefined ? undefined : false })),
    options: Object.fromEntries(Object.entries(o.options ?? {}).map(([k, v]) => { const s: SettingOptions = Array.isArray(v) ? { choices: v } : check(v, 'SettingOptions', `${at} → options → ${k}`), choices = s.choices && entries<ChoiceOptions>(s.choices, 'ChoiceOptions', `${at} → options → ${k} → choices`); if (s.value !== undefined && choices && !choices.some((c) => c.id === s.value)) fail(`${at} → options → ${k}: value is "${s.value}", which is not one of its choices.`, `Choices: ${choices.map((c) => c.id).join(', ')}.`); return [k, { ...s, choices, label: s.label ?? nice(k) }] })),
    picks: Object.fromEntries(Object.entries(o.picks ?? {}).map(([k, v]) => { const p: PickOptions = Array.isArray(v) ? { items: v } : check(v, 'PickOptions', `${at} → picks → ${k}`), items = entries<MenuItemOptions>(p.items, 'MenuItemOptions', `${at} → picks → ${k} → items`); if (!items.length) fail(`${at} → picks → ${k}: there is nothing to choose from.`, 'Add items.'); return [k, { ...p, label: p.label ?? nice(k), items }] })),
  }
}
interface Sheet { el: HTMLElement; body: HTMLElement; layer: Layer; close: () => void }
export interface Row { icon?: string; label: string; text?: string; slide?: { get: () => number; set: (v: number) => void }; pick?: { list: [any, string][]; get: () => any; set: (v: any) => void; /** True or why, for what cannot be chosen. */ shut?: (v: any) => boolean | string }; go?: () => void }

const NONE: Menu = { modes: [], levels: [], options: {}, picks: {} }

export class Shell {
  /** Set by the online module: the game cannot be stopped, so the pause menu lies over a running game. */
  online = false
  /** A screen lies over the game that also hides its display. */
  covers = false
  /** Entries other parts add to the title screen. Push to it before the title is shown. */
  readonly items: TitleItem[] = []
  /** The mode and level being played. */
  run: { mode?: Mode; level?: Level; list: Level[] } = { list: [] }
  private home?: HTMLElement; private homeLayer?: Layer; private motes?: MoteField; private unfit?: () => void; private paused?: { el: HTMLElement; layer: Layer }; private burst?: Confetti; private hint = div('ui-hints'); private fx: ((dt: number) => boolean)[] = []; private turned?: HTMLElement
  private eye?: { yaw: number; pitch: number; dist: number; at: Vector3; mode: 'hero' | 'far' | 'still'; swing: number; t: number; h: number }
  private wiper = div('ui-wipe')
  constructor(readonly ui: Ui) { ui.el.appendChild(this.wiper) }
  get g() { return this.ui.g }
  /** What the game wrote in menu, with short forms written out. */ get o(): Menu { return this.g.config.menu as Menu || NONE }
  /** The words that menu.words can change. Other parts of the engine add theirs. */ readonly vocabulary = new Set<string>(Object.keys(WORDS))
  /** A word of the interface, in the game's own language if it gave one. */
  word(k: Word) { const own = this.o.words; return own?.[k] ?? SAME[k]?.map((x) => own?.[x]).find(Boolean) ?? WORDS[k] }

  // ---- the game's own settings ----
  option(id: string) {
    const o = this.o.options[id]; if (!o) fail(`g.option('${id}'): there is no such option.`, `${suggest(id, Object.keys(this.o.options))} Add it: game({ menu: { options: { ${id}: ['Easy', 'Normal', 'Hard'] } } }).`.trim())
    const v = this.g.save.$options?.[id]; return v !== undefined && (!o.choices || o.choices.some((c) => c.id === v && !this.live(c.locked))) ? v : o.value ?? (o.choices ? o.choices[0].id : false)
  }
  /** What a card says now: a text, or what the game works out from the save. */
  live<T extends string | boolean | undefined>(v: T | ((save: any) => T)): T | undefined { return typeof v === 'function' ? guard('menu', () => (v as (save: any) => T)(this.kept)) : v }
  /** The things to pick, as they are with this save. */
  get picks(): Record<string, Pick> { return Object.fromEntries(Object.entries(this.o.picks).map(([k, p]) => [k, { ...p, items: this.ready(p.items) }])) }
  /** Computer players go by the name of whom they play, where that is somebody. */
  nameBots() {
    const { players } = this.g, had = new Set(players.filter((p) => !p.bot).map((p) => p.name)); let n = 0
    for (const p of players) if (p.bot) { n++; const it = this.chosenBy(p); if (!it?.model && !it?.image) continue; let name = it.label; for (let i = 2; had.has(name); i++) name = `${it.label} ${i}`; had.add(name); if (/^CPU \d+$/.test(p.name) || p.data.$named === p.name) p.data.$named = p.name = name }
  }
  /** What a player took from the first of menu.picks that shows somebody. */
  chosenBy(p: Player): Item | undefined { let plain: Item | undefined; for (const [k, c] of Object.entries(this.o.picks)) { const it = c.items.find((x) => x.id === p.data[k]); if (it?.model || it?.image) return it; plain ??= it } return plain }
  ready(list: Item[]): Item[] { return list.map((i) => ({ ...i, text: this.live(i.text), note: this.live(i.note), locked: this.live(i.locked) })) }
  setOption(id: string, v: any) { this.g.save.$options = { ...this.g.save.$options, [id]: v }; this.g.emit('option', id, v) }

  // ---- big lettering in the theme's style ----
  letters(text: string, w: number, h: number, more: Partial<LetterOptions> = {}, enter = true) {
    const t = this.ui.current, meta = this.g.assets.meta('font', t.title), family = meta?.family ?? t.title, o: LetterOptions = { font: `${t.weight} 100px '${family}',serif`, ...t.letters, ...more }
    if (this.ui.tall) o.align = 'center'
    const r = lettering(text, Math.max(40, w), Math.max(20, h), o); if (enter) r.el.classList.add('in'); return r
  }

  // ---- title ----
  /** @internal the scene called 'title' */
  titleScene: SceneFn = (g, params) => {
    g.demo = true; this.eye = undefined; this.fill(true); this.shield()
    const fn = (this.o.backdrop ?? g.sceneTable().play) as SceneFn, own = <T>(run: () => T) => { this.stepping = true; try { return run() } finally { this.stepping = false } }
    let out: any; try { out = own(() => fn(g, params ?? {})) } finally { if (typeof out?.next !== 'function') this.showHome() } if (typeof out?.next !== 'function') return out
    const home = () => this.showHome(); return (async function* () { try { for (;;) { const r = await own(() => out.next()); if (r.done) return r.value; yield r.value } } finally { home() } })() // a scene that builds in steps
  }
  /** The scene behind the title plays with copies: nothing it does is kept, and it cannot lead away from the title. */
  private shield() {
    const g = this.g as any, { save, session, go, sfx, music, wait } = g, own = Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(save))).filter(([k]) => k[0] !== '$')), at = (k: string | symbol, t: any) => typeof k === 'string' && k[0] === '$' ? save : t
    g.save = new Proxy(own, { get: (t, k) => at(k, t)[k as any], set: (t, k, v) => { at(k, t)[k as any] = v; return true }, deleteProperty: (t, k) => { delete at(k, t)[k as any]; return true } }) as Record<string, any>
    this.behind = { save, session, go, sfx, music, wait }; this.saved = save; g.session = { ...session }; g.go = (...a: any[]) => { if (this.leaving || !this.stepping) go.apply(g, a) }
    // Nobody plays, so only the menu makes sounds. The title's own music, if it has any, stays.
    if (sfx) g.sfx = (n: any, o: any) => sfx.call(g, n, /^ui_/.test(n) ? o : { ...o, volume: 0 })
    const m = g.config.music; if (music && m && (typeof m === 'string' || m.style || 'title' in m)) g.music = new Proxy(music, { apply: (f, self, a) => this.stepping ? undefined : f.apply(self, a) })
    this.unshield = () => { Object.assign(g, this.behind); this.saved = this.unshield = this.behind = undefined }
  }
  private unshield?: () => void
  private saved?: Record<string, any>
  /** What is really saved, also behind the title. */ private get kept() { return this.saved ?? this.g.save }
  /** @internal a title button of the game's own is at work: menus and the save are real, and the scene behind waits */ acting = false
  private async act(it: { id: string; label: string; run: (g: Game) => any }) {
    if (this.acting) return; const { g } = this, G = g as any, copy = { save: G.save, session: G.session, go: G.go, sfx: G.sfx, music: G.music, wait: G.wait }, real = this.behind, scene = g.sceneName, held = g.paused; if (!real) return
    this.acting = true; Object.assign(G, real, { go: (name: string, params?: any) => { this.solo = name !== 'play'; G.go = real.go; this.go(name, params) } /* a button of the game's own starts a scene for whoever pressed it */, wait: (s: number) => new Promise<void>((r) => { this.ui.later(s, r) }) }); g.paused = true
    try { await it.run(g) } catch (e) { report(e, `menu.items '${it.id}'`) }
    this.acting = false; if (this.leaving || !g.demo || g.sceneName !== scene || this.behind !== real) return
    Object.assign(G, copy); g.paused = held
    // What the buttons say may have changed with the save.
    for (const i of this.o.items ?? []) { const b = this.home?.querySelector<HTMLElement>(`.ui-btn[data-id="${CSS.escape(i.id)}"]`); if (!b) continue; const note = this.live(i.note), old = b.querySelector('small'); if (old) old.textContent = note ?? ''; else if (note) b.querySelector('.bt')!.appendChild(div('', esc(note), 'small')) }
  }
  /** What the scene behind the title has copies of. */ private behind?: Record<string, any>
  /** @internal the game's own code is running, not a button of the interface */ stepping = false
  /** Makes sure everybody who should play is there: computer players in the empty places, and something chosen for everyone. */
  private fill(show: boolean) {
    if (show) this.solo = false; const solo = this.solo, { g } = this, p = g.config.players, o = typeof p === 'object' ? p : {}, picks = Object.entries(this.picks), list = () => g.players
    if (solo && (this.acted || g.players.length > 1) || this.acted && !this.seated) { g.inputs.setPlayers(solo ? 1 : Math.max(1, o.min ?? 1)); for (const x of list()) x.bot = false }
    this.acted = false
    if (o.bots && !solo) { const had = show ? 0 : list().length; if (!this.seated && list().length < (o.max ?? 1)) g.inputs.setPlayers(o.max!); if (!this.seated || show) list().forEach((x, i) => { if (i >= had) { x.bot = true; x.device = 'bot'; x.name = `CPU ${i - had + 1}` } }); this.acted = show }
    list().forEach((x, i) => { for (const [k, c] of picks) if (show || !c.items.some((m) => m.id === x.data[k])) { const taken = list().slice(0, i).map((y) => y.data[k]), open = c.items.filter((m) => !m.locked && (c.same || !taken.includes(m.id))), own = !x.bot && c.items.find((m) => m.id === g.save.$picks?.[k] && !m.locked); x.data[k] = own ? own.id : (open.length ? open : c.items)[x.bot ? Math.floor(Math.random() * (open.length || c.items.length)) : 0].id } })
    if (show) this.seated = false; else this.nameBots()
  }
  /** The players were turned into computer players for the title. */ private acted = false
  /** @internal somebody chose who plays */ seated = false
  /** One person alone, by a button or a mode made for that. */ private solo = false
  /** @internal Who plays a clip of attract mode: one person, whose buttons the clip presses, with computer players in the other seats; or, where the game has some, computer players only, as behind the title. */
  cast(person: boolean) {
    const { g } = this, p = g.config.players, o = typeof p === 'object' ? p : {}, people = person || !o.bots ? Math.max(1, o.min ?? 1) : 0; g.inputs.setPlayers(people || (o.max ?? 1)); this.solo = this.acted = false; this.seated = !people
    for (const x of g.players) { x.bot = !people; if (!people) x.name = `CPU ${x.index + 1}`; else if (/^CPU \d+$/.test(x.name) || x.data.$named === x.name) x.name = `${this.word('player')} ${x.index + 1}`; for (const k in this.o.picks) delete x.data[k] }
  }
  /** @internal The clip is over: whoever comes next is seated anew. */ uncast() { this.acted = true; this.seated = false }
  private showHome() {
    const { ui, g } = this; this.covers = true; this.home?.remove(); this.motes = undefined
    const t = ui.current, el = this.home = div(`ui-screen ui-home ${t.layout}`); el.dataset.layer = ''; el.innerHTML = '<div class="ui-scrim"></div><div class="ui-frame"><i></i></div><div class="ui-logo"></div><nav class="ui-nav"></nav>'
    if (t.motes) { this.motes = new MoteField(t.motes); el.insertBefore(this.motes.el, el.children[1]) }
    const nav = el.querySelector<HTMLElement>('.ui-nav')!, logo = el.querySelector<HTMLElement>('.ui-logo')!, more = div('ui-more')
    for (const k of Object.keys(this.o.words ?? {})) if (!this.vocabulary.has(k) && !ALSO.has(k) && ((g as any).net?.enabled !== true || this.vocabulary.has('online'))) warn(`menu.words has "${k}", which the interface never says.`, `${suggest(k, this.vocabulary)} Words: ${[...this.vocabulary].join(' ')}.`.trim())
    const modes = this.modes(), direct = modes.length > 0 && modes.length <= 3 && modes.every((m) => !this.levelsOf(m).length)
    const main: TitleItem[] = direct ? modes.map((m, i) => ({ id: m.id, label: m.label, icon: m.icon, note: this.bestOf(`mode:${m.id}`), run: () => this.begin(m), order: i * 0.01 })) : [{ id: 'play', label: this.word('play'), icon: 'play', note: this.bestOf('game') && `${this.word('best')} ${this.bestOf('game')}`, run: () => this.play(), order: 0 }]
    const mine = (this.o.items ?? []).filter((i) => !i.hidden || !guard('menu.items hidden', () => i.hidden!(this.kept))).map((i): TitleItem => ({ id: i.id, label: i.label, icon: i.icon, order: i.order, note: this.live(i.note), run: () => { void this.act(i) } }))
    const all = [...main, ...mine, ...this.items, { id: 'how', label: this.word('how'), icon: 'help', run: () => this.howto(), order: 50 }, { id: 'settings', label: this.word('settings'), icon: 'gear', run: () => this.settings(), order: 60 }, { id: 'credits', label: this.word('credits'), icon: 'info', run: () => this.credits(), order: 70 }].sort((a, b) => (a.order ?? 40) - (b.order ?? 40))
    all.forEach((it, i) => { const lead = (it.order ?? 40) < 50, b = this.button(it.label, it.icon, () => it.run(), i === 0 ? 'main' : lead ? 'mid' : 'sub'); b.dataset.id = it.id; if (!it.icon && t.layout === 'left') { const room = div('ic', '', 'span'); room.style.width = '1em'; b.prepend(room) } if (it.note) b.querySelector('.bt')!.appendChild(div('', esc(it.note), 'small')); if (i === 0) b.dataset.first = ''; (lead ? nav : more).appendChild(b) })
    nav.appendChild(more); el.classList.toggle('crowd', all.length > 4); ui.el.insertBefore(el, this.wiper)
    const [name, second] = splitTitle(g.config.title), tag = g.config.tagline ?? second, sub = g.config.tagline ? second : ''
    this.unfit?.(); let last = ''
    this.unfit = ui.onFit(() => {
      const key = `${ui.w}x${ui.h}x${ui.u}`; if (key === last || !el.isConnected) return
      const enter = !last; last = key; logo.innerHTML = ''; if (tag) logo.appendChild(div('ui-tagline', esc(tag), 'p'))
      const left = t.layout === 'left' && !ui.tall, box = logo.getBoundingClientRect(), tagH = tag ? (logo.firstElementChild as HTMLElement).offsetHeight + 18 * ui.u : 8 * ui.u
      const wide = ui.tall ? ui.w * 0.84 : left ? ui.w * (ui.short ? 0.5 : 0.52) : Math.min(ui.w * 0.68, 1000 * ui.u), high = Math.min(Math.max(40, box.height - tagH - (left ? 26 * ui.u : 0)), ui.h * (ui.tall ? 0.3 : 0.44))
      const tall = high * (this.ui.themeName === 'comic' ? 0.78 : t.letters.arc && ui.short ? 0.76 : 0.94), art = this.letters(name, wide * (t.letters.arc ? 0.95 : 1), tall * (sub ? 0.74 : 1), {}, enter); logo.insertBefore(art.el, logo.firstChild)
      if (sub) { const line = (rows: number) => this.letters(sub, Math.max(art.w * 0.86, wide * 0.6), Math.min(tall * 0.2, art.size * 0.5) * (rows > 1 ? 3.4 : 1), { rows, lines: 'even', arc: 0, jitter: (t.letters.jitter ?? 0) / 2 }, enter); let l = line(1); if (l.size < 16 * ui.u) l = line(2); l.el.classList.add('sub'); logo.insertBefore(l.el, art.el.nextSibling) }
      logo.style.setProperty('--tw', `${Math.round(art.w)}px`)
    })
    const layer: Layer = this.homeLayer = { el, at: null, press: (m, from) => { if (m === 'other' && layer.at === nav.firstElementChild && from.hand !== 'mouse') { ui.sound('ui_ok'); all[0].run(); return true } } }
    ui.nav.open(layer); this.hints()
  }
  private modes() { return this.o.modes.filter((m) => !m.hidden || !guard('menu.modes hidden', () => m.hidden!(this.kept))) }
  private levelsOf(m?: Mode): Level[] { return m?.levels === false ? [] : m?.levels ?? this.o.levels }
  /** @internal Every level of the menu and every mode that has none, as the menu would start them: for the tools and for attract mode. */
  rounds(): { scene: string; params: Record<string, string | number>; label: string }[] {
    const { modes, levels } = this.o, run = (m?: Mode, l?: Level) => ({ scene: l?.scene ?? m?.scene ?? 'play', params: { ...(m ? { mode: m.id } : {}), ...(l ? { level: l.id } : {}) }, label: l?.label || m?.label || '' }), shared = modes.find((m) => m.levels === undefined)
    return [...(shared || !modes.length ? levels.map((l) => ({ ...run(shared, l), params: { level: l.id } })) : []), ...modes.flatMap((m) => m.levels ? m.levels.map((l) => run(m, l)) : this.levelsOf(m).length ? [] : [run(m)])]
  }
  private play() {
    const modes = this.modes(); if (!modes.length) { this.begin(); return }
    this.ui.boxes.show({ title: this.word('modes'), items: modes.map((m) => ({ id: m.id, label: m.label, text: this.live(m.text), note: this.live(m.note), ...this.told(m.facts, `mode:${m.id}`), icon: m.icon ?? 'play', locked: this.live(m.locked) })), cancel: true, at: this.g.save.$last?.mode }, (id) => { if (id !== null) this.begin(modes.find((m) => m.id === id)) })
  }
  /** Under which name a level is kept in $won. Levels of a mode of their own count for that mode only. */
  private name(l: Level, m?: Mode) { return m?.levels ? `${m.id}/${l.id}` : String(l.id) }
  /** @internal another screen in place of the cards of the levels, such as a list of songs */ choose?: (list: { id: string; locked: boolean | string; stars?: number }[], at: string, then: (id: string) => void) => void
  /** @internal lines that parts of the engine add to the game's own settings */ readonly more: Row[] = []
  /** Goes on from a mode: levels, players, choices, then the scene. */
  begin(mode?: Mode) {
    const list = this.levelsOf(mode); if (!list.length) { this.seats(mode, undefined, list); return }
    const all = this.g.save.$won ?? {}, won = (l: Level) => all[this.name(l, mode)], shut = (l: Level, i: number): boolean | string => l.locked !== undefined ? this.live(l.locked) ?? false : !!this.o.inOrder && i > 0 && !won(list[i - 1])
    const next = list.find((l, i) => !shut(l, i) && !won(l))
    if (this.choose) { this.choose(list.map((l, i) => ({ id: String(l.id), locked: shut(l, i), stars: won(l)?.stars })), String(this.g.save.$last?.level ?? next?.id ?? ''), (id) => this.seats(mode, list.find((l) => String(l.id) === id), list)); return }
    this.ui.boxes.show({ title: this.word('levels'), level: true, at: next?.id ?? this.g.save.$last?.level, cancel: true, items: list.map((l, i) => ({ id: l.id, label: l.label, text: this.live(l.text), note: this.live(l.note), ...this.told(l.facts, this.name(l, mode)), icon: l.icon, image: l.image, num: i + 1, locked: shut(l, i), stars: won(l)?.stars, done: !!won(l) })) }, (id) => { if (id !== null) this.seats(mode, list.find((l) => l.id === id), list) })
  }
  private seats(mode: Mode | undefined, level: Level | undefined, list: Level[]) {
    const go = () => this.start(mode, level, list), p = this.g.config.players, max = typeof p === 'number' ? p : p?.max ?? 1
    if (mode?.alone) { go(); return }
    if (max > 1 || Object.keys(this.picks).length) this.ui.boxes.lobby({ max, min: typeof p === 'number' ? 1 : p?.min ?? 1, bots: typeof p === 'object' && !!p.bots, picks: this.picks, first: this.ui.nav.from }, go)
    else go()
  }
  /** Starts a mode and level at once, as if they had been chosen in the menus. */
  start(mode?: Mode, level?: Level, list: Level[] = this.levelsOf(mode)) {
    this.run = { mode, level, list }; this.solo = !!mode?.alone; this.g.save.$last = { mode: mode?.id, level: level?.id }
    this.go(level?.scene ?? mode?.scene ?? 'play', { ...mode?.params, ...level?.params, ...(mode ? { mode: mode.id } : {}), ...(level ? { level: level.id } : {}) })
  }
  /** @internal A scene started by a script begins as if chosen in the menus, so stars, unlocking and Next work: params.mode and params.level name the entries, a value for one of menu.options sets that option, one for menu.picks is what the first player chose, and players says how many people play at this machine. Returns what the scene gets. */
  chosen(scene: string, params: any = {}) {
    const { g } = this, { players: n } = params, p = g.config.players, most = typeof p === 'number' ? p : p?.max ?? 1
    if (typeof n === 'number') { if (!(n >= 1 && n <= most)) fail(`players: ${n} is not possible, ${most} can play at one machine.`, `Set players: { max: ${Math.max(2, Math.round(n) || 2)} } in game().`); this.acted = false; g.inputs.setPlayers(n); for (const x of g.players) { x.bot = false; x.name = `${this.word('player')} ${x.index + 1}` } }
    const people = g.players.filter((x) => !x.bot).length; for (const x of g.players) if (x.bot) x.name = `CPU ${x.index + 1 - people}`
    if (g.config.menu === false) return params
    { const all = [this.o.levels, ...this.o.modes.map((m) => m.levels || [])].flat(), n = params.level; if (typeof n === 'number' && all.length && !all.some((l) => String(l.id) === String(n)) && all[n - 1]) params = { ...params, level: all[n - 1].id } } // the third level, by whatever name
    const same = (a: unknown, b: unknown) => String(a) === String(b), at = (m?: Mode, l?: Level) => (l?.scene ?? m?.scene ?? 'play') === scene, has = (m?: Mode) => this.levelsOf(m).find((l) => same(l.id, params.level) && at(m, l)), { modes, options } = this.o
    const mode = modes.find((m) => params.mode !== undefined ? same(m.id, params.mode) && (at(m) || has(m)) : params.level !== undefined && has(m)), level = mode || !modes.length ? has(mode) : undefined
    const known = (k: string, list: { id: unknown }[]) => { if (params[k] !== undefined && list.length && !list.some((x) => same(x.id, params[k]))) warn(`The menu has no ${k} "${params[k]}".`, `It has: ${[...new Set(list.map((x) => x.id))].join(', ')}.`) }
    known('level', [this.o.levels, ...modes.map((m) => m.levels || [])].flat()); known('mode', modes)
    for (const [k, v] of Object.entries(params)) if (options[k]) { const all: unknown[] = options[k].choices?.map((c) => c.id) ?? [true, false]; if (all.includes(v as never)) this.setOption(k, v); else warn(`The option ${k} cannot be ${JSON.stringify(v)}.`, `Choices: ${all.join(', ')}.`) }
    for (const [k, c] of Object.entries(this.o.picks)) if (params[k] !== undefined) { if (c.items.some((i) => i.id === params[k])) g.players[0].data[k] = params[k]; else warn(`There is no ${k} "${params[k]}" to pick.`, `Choices: ${c.items.map((i) => i.id).join(', ')}.`) }
    this.run = { mode, level, list: level ? this.levelsOf(mode) : [] }; if (mode || level) this.g.save.$last = { mode: mode?.id, level: level?.id }
    return { ...mode?.params, ...level?.params, ...params, ...(mode ? { mode: mode.id } : {}), ...(level ? { level: level.id } : {}) }
  }
  /** Changes scene from a menu: closes it and lets time run so the fade can finish. */
  go(name: string, params: any = {}) {
    if (this.leaving) return
    this.leaving = true; const { g } = this
    // After a lobby other people play than the scene behind it was made for, so it must not take another step.
    const frozen = g.demo && g.paused; g.paused = false; g.go(name, params, 0.32); if (frozen) g._freeze()
  }
  private leaving = false
  /** @internal A change of scene that has not begun yet is called off. */ stay() { if (!this.leaving) return; this.leaving = false; this.g._stay(); this.g.emit('fade', 'in', 0.2) }

  // ---- the camera behind the title ----
  private looked = 0; private driven = 0
  private aim(cam: PerspectiveCamera, dt: number) {
    const g = this.g, rig = g.render.rigs[0]; if (!rig) return
    // A game that places its camera on every frame keeps it, behind the title too.
    if (rig.looks > this.looked + 1) this.looked = rig.looks
    else if (rig.looks > this.looked) { this.looked = rig.looks; if (++this.driven > 1) { this.eye = undefined; cam.setViewOffset(this.ui.w, this.ui.h, 0, -0.05 * this.ui.h, this.ui.w, this.ui.h); return } } else this.driven = 0
    if (!this.eye) {
      const target = rig.target, hero = target instanceof Entity && ['third', 'chase', 'side'].includes(rig.mode) ? target : undefined, dir = cam.getWorldDirection(new Vector3()), yaw = Math.atan2(dir.x, dir.z), pitch = -Math.asin(clamp(dir.y, -1, 1))
      if (rig.mode === 'first') this.eye = { yaw, pitch: 0, dist: 0, at: cam.position.clone(), mode: 'still', swing: 0.32, t: 0, h: 0 }
      else if (hero) { const tall = Math.max(0.8, Math.min(4, (hero as any).tall ?? (hero as any).height ?? 1.7)); this.eye = { yaw: hero.yaw + Math.PI + 0.62, pitch: 0.13, dist: rig.mode === 'chase' ? 6.2 : 2.4 + tall * 2, at: hero.pos.clone(), mode: 'hero', swing: 0.42, t: 0, h: tall * 0.62 } }
      else { const d = Math.max(3, rig.focus || 12); this.eye = { yaw, pitch: Math.max(0.1, pitch * 0.92), dist: d * (rig.mode === 'orbit' ? 1 : 0.94), at: cam.position.clone().addScaledVector(dir, d), mode: rig.mode === 'fixed' ? 'still' : 'far', swing: rig.mode === 'free' || rig.mode === 'fixed' ? 0.2 : 6.3, t: 0, h: 0 }; if (rig.mode === 'fixed') this.eye.at.copy(cam.position) }
    }
    const e = this.eye; e.t += dt; const turn = e.swing > 6 ? e.t * 0.055 : Math.sin(e.t * 0.13) * e.swing, yaw = e.yaw + turn
    if (e.mode === 'still') { cam.position.copy(e.at); cam.rotation.set(-e.pitch + Math.sin(e.t * 0.21) * 0.02, yaw + Math.PI, 0, 'YXZ') }
    else {
      const t = rig.target; if (e.mode === 'hero' && t instanceof Entity) { const p = t._ob.position; e.at.x = damp(e.at.x, p.x, 3, dt); e.at.y = damp(e.at.y, p.y, 3, dt); e.at.z = damp(e.at.z, p.z, 3, dt) }
      _at.copy(e.at); _at.y += e.h; _dir.set(-Math.sin(yaw) * Math.cos(e.pitch), Math.sin(e.pitch), -Math.cos(yaw) * Math.cos(e.pitch)); let d = e.dist * (this.ui.tall ? 1.25 : 1)
      if (e.mode === 'hero') { const hit = guard('title camera', () => g.physics.sweep(_at, _dir, 0.25, { max: d, ignore: t instanceof Entity ? [t] : [] } as any)); if (hit) d = Math.max(1.2, (hit as any).dist) }
      cam.position.copy(_at).addScaledVector(_dir, d); const floor = g.terrainHeight?.(cam.position.x, cam.position.z); if (floor !== undefined && cam.position.y < floor + 0.4) cam.position.y = floor + 0.4
      cam.lookAt(_at); rig.focus = d
    }
    if (e.mode === 'hero') cam.fov = this.ui.tall ? 52 : 40
    // Leave room for the lettering: what matters stands beside or below it.
    const w = this.ui.w, h = this.ui.h, left = this.ui.current.layout === 'left' && !this.ui.tall, hero = e.mode === 'hero', sx = this.ui.tall ? 0 : left ? -0.2 : hero ? -0.25 : 0, sy = this.ui.tall ? -0.02 : left ? -0.02 : hero ? -0.19 : -0.05
    cam.setViewOffset(w, h, sx * w, sy * h, w, h)
  }

  // ---- sheets: panels over everything ----
  sheet(title: string, html: string, o: { back?: () => void; wide?: boolean; cls?: string; /** Not one of the shell's own. */ game?: boolean; live?: boolean } = {}): Sheet {
    const ui = this.ui, had = ui.under(!o.game), el = div(`ui-screen ${o.cls ?? ''}`); if (!this.veiled()) el.appendChild(div('ui-veil'))
    el.dataset.layer = ''; const p = div('ui-panel'); if (o.wide) p.style.width = 'calc(var(--u)*880)'
    p.innerHTML = `<header><h2>${esc(title)}</h2><button class="ui-x" data-f="back" aria-label="${esc(this.word('back'))}">${ui.icon('close')}</button></header><div class="body" data-off>${html}</div>`; el.appendChild(p); ui.put(el, !o.game)
    const body = p.querySelector<HTMLElement>('.body')!; had?.classList.add('under'); const go = !this.g.demo && !this.online && !(o.game && (o.live ?? this.g.config.waits === false)) ? ui.hold() : undefined
    let open = true; const close = () => { if (!open) return; open = false; ui.nav.close(layer); had?.classList.remove('under'); go?.(); el.classList.add('out'); ui.later(0.16, () => el.remove()) }
    const layer: Layer = { el, at: null, own: !o.game, back: () => { close(); o.back?.() }, press: (m) => { const d = m === 'up' ? -1 : m === 'down' ? 1 : 0; if (d && ui.nav.items(layer).length < 2) { body.scrollBy({ top: d * 90 * ui.u, behavior: 'smooth' }); return true } } }
    p.querySelector('.ui-x')!.addEventListener('pick', () => layer.back!())
    ui.nav.open(layer, ui.nav.items(layer)[1]); this.hints(); return { el, body, layer, close }
  }
  /** Death, another scene or a new try: whatever the old life was asked or was reading goes away without an answer. With a player only what is theirs. What the player opened (pause, settings) stays. */
  old(p?: Player, asks = false) {
    for (const l of [...this.ui.nav.layers].reverse()) if (!l.own && !l.loose && l.born !== this.g.clock.tick && (!p || l.player === p)) { if (l.drop) l.drop(); else if (l.back && l.el.matches('.ui-screen:not(.ui-end):not(.ui-pausescreen)')) l.back() } if (!p) this.ui.talk.drop(asks)
  }
  /** A blow puts away what somebody is only reading, where the world does not wait for it. */
  startle(p: Player) { const l = this.ui.nav.top; if (l && !l.own && l.el.classList.contains('ui-paper') && (!l.player || l.player === p) && !this.g.paused) l.back?.() }
  /** Does something already darken the picture? */
  private veiled() { return [...this.ui.el.querySelectorAll('.ui-veil')].some((v) => !v.closest('.out')) }
  button(label: string, icon: string | undefined, fn: () => void, cls = '') { const b = div(`ui-btn ${cls}`, `${this.ui.icon(icon)}<span class="bt">${esc(label)}</span>`, 'button') as HTMLButtonElement; b.type = 'button'; b.dataset.f = ''; b.addEventListener('pick', fn); return b }

  /** One line of the settings: a slider, a choice or something to open. */
  private row(r: Row) {
    const ui = this.ui, el = div('ui-row', `${ui.icon(r.icon)}<b>${esc(r.label)}${r.text ? `<small>${esc(r.text)}</small>` : ''}</b>`); el.dataset.f = ''; el.tabIndex = -1; el.setAttribute('role', 'button')
    if (r.slide) {
      const s = r.slide, pips = div('ui-pips', '<i></i>'.repeat(10)), draw = () => { const n = Math.round(s.get() * 10);[...pips.children].forEach((p, i) => p.classList.toggle('y', i < n)) }, put = (v: number) => { const n = clamp(Math.round(v * 10) / 10); if (n !== Math.round(s.get() * 10) / 10) { s.set(n); draw(); return true } return false }
      const drag = (e: PointerEvent) => { const b = pips.getBoundingClientRect(); if (put(Math.ceil((e.clientX - b.left) / b.width * 10 - 0.2) / 10)) ui.sound('ui_move') }
      pips.addEventListener('pointerdown', (e) => { pips.setPointerCapture?.(e.pointerId); drag(e) }); pips.addEventListener('pointermove', (e) => { if (e.buttons) drag(e) }); pips.addEventListener('click', (e) => e.stopPropagation());
      (el as any)._adjust = (dx: number) => { if (!dx) return false; put(s.get() + dx * 0.1); return true }; el.appendChild(pips); draw()
    } else if (r.pick) {
      const s = r.pick, box = div('ui-pick', `<button type="button" tabindex="-1">${ui.icon('chevron_left')}</button><span></span><button type="button" tabindex="-1">${ui.icon('chevron_right')}</button>`), text = box.children[1]; let at = 0
      // Something locked can be looked at, with the reason, but what was chosen before stays chosen.
      const draw = () => { const [v, label] = s.list[at] ?? [s.get(), String(s.get())], shut = s.shut?.(v); text.innerHTML = `${shut ? ui.icon('lock') : ''}${esc(label)}${typeof shut === 'string' ? `<small>${esc(shut)}</small>` : ''}`; box.classList.toggle('shut', !!shut) }, back = () => { at = Math.max(0, s.list.findIndex((x) => x[0] === s.get())); draw() }
      const step = (d: number) => { at = (at + d + s.list.length) % s.list.length; const v = s.list[at][0]; if (!s.shut?.(v)) s.set(v); draw() }; el.addEventListener('dark', back)
      ;[0, 2].forEach((i) => box.children[i].addEventListener('click', (e) => { e.stopPropagation(); ui.sound('ui_move'); step(i - 1) }));
      (el as any)._adjust = (dx: number) => { if (!dx) return false; step(dx); return true }; (el as any).draw = back; el.addEventListener('pick', () => step(1)); el.appendChild(box); back()
    } else if (r.go) { el.appendChild(div('', ui.icon('chevron_right'), 'span')); el.addEventListener('pick', r.go) }
    return el
  }

  /** The game's own settings, as lines of the settings or as part of the lobby. */
  rules(): Row[] {
    const yes: [any, string][] = [[true, this.word('on')], [false, this.word('off')]]
    return Object.entries(this.o.options).map(([id, o]) => ({ icon: o.icon ?? 'options', label: o.label, text: o.text, pick: { list: o.choices ? o.choices.map((c) => [c.id, c.label] as [any, string]) : yes, get: () => this.option(id), set: (v: any) => this.setOption(id, v), shut: (v: any) => this.live(o.choices?.find((c) => c.id === v)?.locked) ?? false } }))
  }
  /** A line of the settings that stands upright: its name over what is chosen. */
  pill(r: Row) { const el = this.row({ label: r.label, pick: r.pick }); el.classList.add('pill'); return el }

  settings() {
    const { g, ui } = this, S = g.save, s = this.sheet(this.word('settings'), '', { cls: 'ui-settings' }), b = s.body, w = (k: Word) => this.word(k), group = (k: Word, rows: (Row | false)[]) => { const list = rows.filter(Boolean) as Row[]; if (!list.length) return; const part = div('part'); part.appendChild(div('ui-group', esc(w(k)))); for (const r of list) part.appendChild(this.row(r)); tall.push([part, list.length + 1]) }, tall: [HTMLElement, number][] = []
    const set = (k: string, v: any) => { S[k] = v; g.emit('setting', k, v) }, num = (k: string, d: number) => ({ get: () => S[k] ?? d, set: (v: number) => set(k, v) }), yes: [any, string][] = [[true, w('on')], [false, w('off')]]
    group('game', [...this.rules(), ...this.more])
    group('sound', [{ icon: 'sound', label: w('all'), slide: num('$sound', 1) }, (!!g.assets.names('music').length || !!g.config.music || !!(g as any).audio?.music?.used) && { icon: 'music', label: w('music'), slide: num('$music', 1) }, { icon: 'bell', label: w('effects'), slide: num('$sfx', 1) }, !!g.assets.names('voice').length && { icon: 'chat', label: w('voices'), slide: num('$voice', S.$sfx ?? 1) }, { icon: 'text', label: w('captions'), pick: { list: yes, get: () => S.$captions ?? g.render.lookName === 'horror', set: (v) => set('$captions', v) } }])
    // The input module knows what is worth changing for the device in use, and keeps it.
    const I = g.inputs as any, icons: Record<string, string> = { sensitivity: 'sensitivity', invert: 'invert', rumble: 'vibrate', touchSize: 'zoom', lefty: 'hand', assist: 'crosshair' }
    group('controls', I.options ? [...I.options().map((o: any): Row => ({ icon: icons[o.id] ?? 'gamepad', label: o.label, ...(o.min !== undefined ? { slide: scale(o.min, o.max, () => I.settings[o.id], (v) => { I.settings[o.id] = v }) } : { pick: { list: yes, get: () => !!I.settings[o.id], set: (v: any) => { I.settings[o.id] = v } } }) })), !!g.inputs.actions.length && ui.nav.hand !== 'touch' && { icon: 'keyboard', label: w('keys'), go: () => this.rebind() }]
      : g.inputs.usesLook ? [{ icon: 'sensitivity', label: w('look'), slide: scale(0.3, 3, () => S.$look ?? 1, (v) => set('$look', v)) }, { icon: 'invert', label: w('invert'), pick: { list: yes, get: () => !!S.$invert, set: (v) => set('$invert', v) } }] : [])
    const auto: [any, string][] = [['auto', w('auto')], ...(['low', 'medium', 'high', 'ultra'] as const).map((q) => [q, w(q)] as [any, string])], full = document.fullscreenEnabled
    group('picture', [{ icon: 'quality', label: w('quality'), pick: { list: auto, get: () => S.$quality ?? 'auto', set: (v) => { if (v === 'auto') delete S.$quality; else S.$quality = v; g.render.setQuality(v === 'auto' ? machine().name : v); ui.measure(); g.emit('setting', '$quality', v) } } }, { icon: 'shake', label: w('shake'), slide: num('$shake', 1) },
      { icon: 'text', label: w('text'), pick: { list: [[0.88, w('small')], [1, w('normal')], [1.2, w('large')], [1.4, w('huge')]], get: () => S.$text ?? 1, set: (v) => { set('$text', v); ui.measure() } } }, full && { icon: 'fullscreen', label: w('fullscreen'), pick: { list: yes, get: () => !!document.fullscreenElement, set: (v) => { const p = v ? document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) : document.exitFullscreen?.(); p?.then(() => { if (v && g.config.orientation && g.config.orientation !== 'any') return (screen.orientation as any)?.lock?.(g.config.orientation) }).catch(() => { /* not allowed here */ }) } } }])
    // In two columns, of about the same length; up and down go through both.
    const all = tall.reduce((n, x) => n + x[1], 0), cols = [div('col'), div('col')]; let n = 0; for (const [e, k] of tall) { cols[n + k / 2 > all / 2 ? 1 : 0].appendChild(e); n += k } b.append(...cols)
    const old = s.layer.press; s.layer.press = (m, f, p) => { const l = [...b.querySelectorAll<HTMLElement>('.ui-row')], i = l.indexOf(s.layer.at!), n = m === 'up' ? i - 1 : m === 'down' ? i + 1 : -9; if (i >= 0 && l[n]) { ui.nav.focus(l[n]); return true } return old?.(m, f, p) }
    ui.nav.focus(b.querySelector('[data-f]')!, true); return s
  }

  howto() {
    const { ui } = this, s = this.sheet(this.word('how'), '', { wide: true, cls: 'ui-howto' }); howto(this, s.body)()
    this.redo = { el: s.el, hand: ui.nav.hand, fn: () => { s.close(); this.howto() } }; return s
  }
  /** What to draw again when another device is picked up. */ private redo?: { el: HTMLElement; hand: string; fn: () => void }
  /** Lets the player change the buttons. The input module keeps and applies them. */
  private rebind() {
    const { ui } = this, I = this.g.inputs as any, slot = ui.nav.hand === 'gamepad' ? 'pad' : 'key', s = this.sheet(this.word('keys'), ''), draw = () => {
      const at = s.layer.at ? [...s.body.children].indexOf(s.layer.at) : 0; s.body.innerHTML = ''
      for (const b of I.bindings() as { action: string; label: string; key: string; pad: string }[]) { const el = this.row({ label: b.label }), k = div('k', b[slot]); el.appendChild(k); el.addEventListener('pick', async () => { k.textContent = `${this.word('press')} …`; if (!await I.rebind(b.action, slot)) ui.sound('ui_back'); else ui.sound('ui_ok'); draw() }); s.body.appendChild(el) }
      const back = this.row({ icon: 'restart', label: this.word('reset') }); back.addEventListener('pick', () => { I.resetBindings(); draw() }); s.body.appendChild(back); s.layer.at = null; ui.nav.focus(s.body.children[Math.max(0, at)] as HTMLElement, true)
    }; draw()
  }

  credits() {
    const { g, ui } = this, M = g.assets.manifest, table: Record<string, any> = (M['data:credits'] as any)?.inline ?? (M['data:credits'] as any)?.sources ?? {}, used = new Set<string>(); for (const m of Object.values(M)) for (const s of [m?.src ?? []].flat() /* a scanned thing may come from several places */) if (s && s !== 'this game') used.add(String(s))
    const own = [this.o.credits ?? []].flat().map((t: any) => typeof t === 'object' && t ? Object.values(t).flat().join(' · ') : String(t)), nice = (id: string) => String(id).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    const packs = [...used].sort().map((id) => { const s = table[id]; return `<p><b>${esc(s?.name ?? nice(id))}</b>${s?.author ? ` · ${esc(s.author)}` : ''}${s?.licence ? ` · ${esc(s.licence)}` : ''}</p>` })
    const by = iconAuthors(g).filter((a) => a !== 'geco'), drawn = by.filter((a) => a !== 'phosphor').map(nice)
    if (drawn.length) packs.push(`<p><b>${esc(this.word('icons'))}</b> · ${esc(drawn.join(', '))} · game-icons.net · CC BY 3.0</p>`); if (by.includes('phosphor')) packs.push('<p><b>Phosphor Icons</b> · MIT</p>')
    return this.sheet(this.word('credits'), `<div class="ui-credits"><p><b>${esc(g.config.title)}</b></p>${own.map((t) => `<p>${ui.rich(t)}</p>`).join('')}${packs.length ? `<h3>${esc(this.word('packs'))}</h3>${packs.join('')}` : ''}<h3>${esc(this.word('made'))}</h3><p>Geco · three.js · MIT</p><p>Rapier · Apache 2.0</p></div>`)
  }

  // ---- pause ----
  pause(reason = '') {
    const { g, ui } = this; if (this.paused || g.demo || g.over || this.leaving || g.attract?.now || g.config.menu === false) return
    if (!this.online) this.free = ui.hold()
    const el = div('ui-screen ui-pausescreen', '<div class="ui-veil"></div>'); el.dataset.layer = ''; ui.sound('ui_back'); ui.el.insertBefore(el, this.wiper)
    const stack = div('ui-stack'), close = () => this.resume(), title = div('ui-headline'); el.append(title, stack); if (reason) el.insertBefore(div('txt', esc(reason), 'p'), stack)
    const undo = ui.onFit(() => { title.innerHTML = ''; title.appendChild(this.letters(this.word('paused'), Math.min(ui.w * 0.7, 460 * ui.u), Math.min(ui.h * 0.2, 96 * ui.u), { rows: 1, align: 'center', arc: 0 }).el) })
    stack.append(this.button(this.word('resume'), 'play', close, 'main'), ...(this.online ? [] : [this.button(this.word('restart'), 'restart', () => this.sure('restart', () => this.go(g.sceneName, g.sceneParams)), 'sub')]), this.button(this.word('how'), 'help', () => this.howto(), 'sub'), this.button(this.word('settings'), 'gear', () => this.settings(), 'sub'), ...(this.hasTitle ? [this.button(this.word('quit'), 'exit', () => this.online ? this.quit() : this.sure('quit', () => this.quit()), 'sub')] : []))
    const layer: Layer = { el, at: null, own: true, back: close, press: (m) => { if (m === 'start') { close(); return true } } }; this.paused = { el, layer }; (layer as any).undo = undo
    ui.nav.open(layer); this.hints(); g.emit('pause', true)
  }
  /** @internal the pause menu, while it is open */ get pausing() { return this.paused }
  /** Seconds played before this scene, and what the save was when the round began. */ private past = 0; private stock = ''
  private get goods() { return JSON.stringify(Object.entries(this.kept).filter(([k]) => k[0] !== '$')) }
  /** Asks before a round that has gone on for a while is thrown away, and says what is lost. */
  private sure(what: 'restart' | 'quit', go: () => void) {
    const { g, ui } = this, played = g.time + (what === 'quit' ? this.past : 0); if (played < 30 || g.over) { go(); return }
    const n = Math.round(played / 60), own = this.o.words, text = n < 2 && (own?.sure1 || !own?.sure) ? this.word('sure1') : this.word('sure').replace('{n}', String(Math.max(1, n))), s = this.sheet(`${this.word(what)}?`, `<p>${ui.rich(text)}${this.goods !== this.stock ? ` ${ui.rich(this.word('saved'))}` : ''}</p>`, { cls: 'ui-sure' }), foot = div('', '', 'footer')
    const stay = this.button(this.word('keep'), 'play', () => { s.close(); this.resume() }, 'lead'); foot.append(this.button(this.word(what), what === 'quit' ? 'exit' : 'restart', go), stay); s.el.querySelector('.ui-panel')!.appendChild(foot); ui.nav.focus(stay, true)
  }
  private free?: () => void
  resume() { const p = this.paused; if (!p) return; this.paused = undefined; (p.layer as any).undo?.(); this.ui.nav.close(p.layer); p.el.classList.add('out'); this.ui.later(0.16, () => p.el.remove()); this.free?.(); this.free = undefined; if (!this.ui.holds.size) this.g.paused = false; this.g.emit('pause', false) }
  /** Leaves the round for the title. */
  quit() { this.g.emit('quit'); this.go(this.hasTitle ? 'title' : 'play') }
  private get hasTitle() { return !!this.g.sceneTable().title }

  // ---- winning and losing ----
  end(won: boolean, o: EndOptions) {
    const { g } = this; if (g.over || g.demo) return
    for (const [name, value] of Object.entries(o.best ?? {})) if (typeof value !== 'number' || !Number.isFinite(value)) fail(`g.${won ? 'win' : 'lose'}({ best }): ${name} is ${JSON.stringify(value)}, which is not a number.`, 'Give times in seconds: best: { Time: g.time }.')
    this.old(undefined, true); g.over = true; g.won = won; g.emit(won ? 'win' : 'lose', o); for (const p of g.players) if (won && p.entity) p.entity.safe = 1e9; if (g.attract?.now) return // a clip keeps nothing and shows no panel: it ends a moment later
    const { level, mode } = this.run, id = level && this.name(level, mode); if (won && id) { const was = g.save.$won?.[id]?.stars ?? 0; g.save.$won = { ...g.save.$won, [id]: { stars: Math.max(was, o.stars ?? 0) } } }
    this.keep(won, o.best ?? {})
    const down = won ? undefined : fallen(g); if (down?.by?.name && o.by === undefined) o = { ...o, by: down.by as { name?: string } }; g.after(o.delay ?? (down ? 2.6 : 1.2), () => this.showEnd(won, o))
  }
  /** Under which name the records of what is being played are kept. */
  private get place() { const { level, mode } = this.run; return level ? this.name(level, mode) : mode ? `mode:${mode.id}` : 'game' }
  /** What this round did to the records: by name, the value, the record before it, and whether that was beaten. */ private marks: { name: string; value: number; was?: number; now: number; fresh: boolean }[] = []
  private keep(won: boolean, best: Record<string, number>) {
    const S = this.g.save, at = this.place, all = { ...S.$best?.[at] }, lost = new Set<string>(S.$lost?.[at]); this.marks = []
    for (const [name, value] of Object.entries(best)) {
      // How long somebody lasted and how fast somebody won are not the same record: the first win replaces what defeats have left, and no defeat replaces a win.
      const quick = LESS.test(name) && !MORE.test(name), was = won && quick && lost.has(name) ? undefined : all[name] as number | undefined
      const fresh = was === undefined || (won ? (quick ? value < was : value > was) : value > was && (!quick || lost.has(name)))
      if (fresh) { all[name] = value; if (won) lost.delete(name); else lost.add(name) } this.marks.push({ name, value, was, now: all[name], fresh: fresh && was !== undefined })
    }
    if (this.marks.length) { S.$best = { ...S.$best, [at]: all }; S.$lost = { ...S.$lost, [at]: [...lost] } }
  }
  /** A record of what is being played, or of a level or mode by id. */
  best(name: string, of?: string | number): number | undefined {
    const all = this.kept.$best ?? {}; if (of === undefined) return all[this.place]?.[name]; const { modes, levels } = this.o, known = [...modes.flatMap((m) => [m.id, ...(m.levels || []).map((l) => this.name(l, m))]), ...levels.map((l) => String(l.id))]
    if (!known.includes(String(of))) fail(`g.best('${name}', '${of}'): there is no level or mode with that id.`, known.length ? suggest(String(of), known) : "Without levels and modes ask for g.best('Time')."); return (all[String(of)] ?? all[`mode:${of}`])?.[name]
  }
  private bestOf(at: string) { const all = Object.entries(this.kept.$best?.[at] ?? {}); return all.map(([k, v]) => `${all.length > 1 && !TIME.test(k) ? `${k} ` : ''}${amount(k, v as number)}`).join(' · ') }
  /** What a card says about records: rows where the game gave some of its own, else one line. */
  private told(facts: Facts | undefined, at: string): { best?: string; facts?: [string, string][] } {
    if (!facts) return { best: this.bestOf(at) }
    const own = Object.entries(facts).map(([k, v]) => [k, typeof v === 'function' ? this.live(v as any) : v] as [string, string | number | undefined]), clocks = own.some(([, v]) => /^\d+:\d\d/.test(String(v))), all = Object.entries(this.kept.$best?.[at] ?? {}) as [string, number][]
    const say = (k: string, v: number) => clocks && TIME.test(k) ? `${Math.floor(v / 60)}:${(Math.floor(v % 60 * 10) / 10).toFixed(1).padStart(4, '0')}` : amount(k, v), rows = own.map(([k, v]): [string, string | undefined] => [k, typeof v === 'number' ? say(k, v) : v]), fresh: [string, string][] = []
    all.forEach(([k, v], i) => { const row = rows.find((r) => r[0].toLowerCase() === k.toLowerCase()) ?? (i ? undefined : rows.find((r) => /^best\b/i.test(r[0]))); if (row) row[1] = say(k, v); else fresh.push([all.length > 1 ? k : this.word('best'), say(k, v)]) })
    return { facts: [...fresh, ...rows].filter((r): r is [string, string] => r[1] !== undefined && r[1] !== '') }
  }
  private showEnd(won: boolean, o: EndOptions) {
    const { g, ui } = this, mood: Mood = o.mood ?? (ui.grave ? 'bleak' : 'proud'), slow = mood !== 'proud' && (won || ui.grave || !!o.mood), beside = g.render.rigs.length === 1 && !slow, el = div(`ui-screen ui-end ${won ? 'won' : 'lost'} ${slow ? `slow ${mood} ${won ? '' : 'quick'}` : ''} ${beside ? 'beside' : ''} ${o.scores?.length ? 'many' : ''}`, '<div class="ui-veil"></div>'), res = div('ui-res'), t = ui.current; el.dataset.layer = ''; this.covers = true; if (slow) { for (const s of TOLL[mood as 'bleak' | 'calm']) ui.sound(s as any, { volume: won ? 0.5 : 0.4 }) } else ui.sound(won ? 'win' : 'lose')
    if (won && !slow && !ui.grave && o.stars !== 0) { this.burst = new Confetti(t.party, ui.themeName === 'pixel'); el.appendChild(this.burst.el) }
    const head = div('ui-headline'); res.appendChild(head); let table: ReturnType<Ui['standings']['list']> | undefined
    if (o.stars !== undefined && !(slow && ui.grave)) { const n = clamp(Math.round(o.stars), 0, 3), s = div('ui-stars', `<div class="s">${ui.icon('star')}</div>`.repeat(3)); res.appendChild(s); for (let i = 0; i < n; i++) ui.later(0.45 + i * 0.3, () => { s.children[i].appendChild(div('y', ui.icon('star'))); ui.sound('coin', { pitch: 1 + i * 0.14 }) }) }
    const by = typeof o.by === 'string' ? o.by : o.by?.name; if (by) res.appendChild(div('txt', `<b>${esc(this.word('by').replace('{who}', by))}</b>`, 'p'))
    if (o.text) res.appendChild(div('txt', ui.rich(o.text), 'p')); if (o.tip) res.appendChild(div('txt', `<i>${ui.rich(o.tip)}</i>`, 'p'))
    if (o.scores?.length) { const list = div(''); table = ui.standings.list(list, o.scores, won ? 'g.win' : 'g.lose'); res.appendChild(list) }
    const stats = Object.entries(o.stats ?? {}); if (stats.length || this.marks.length) { const box = div('ui-stats'), tally = new Tally(ui, 0.35 + (o.stars ? 0.45 + o.stars * 0.3 : 0)); res.appendChild(box); this.fx.push((dt) => { tally.frame(dt); return !tally.done }); for (const m of this.marks) box.appendChild(div(`ui-stat best ${m.fresh ? 'fresh' : ''}`, `<b>${esc(amount(m.name, m.value))}</b><span>${esc(m.name)}</span><i>${m.fresh ? `${ui.icon('star')}${esc(this.word('record'))}` : m.was === undefined ? '' : `${esc(this.word('best'))} ${esc(amount(m.name, m.now))}`}</i>`)); if (this.marks.some((m) => m.fresh)) ui.later(0.9, () => ui.sound('ui_ok'))
      for (const [k, v] of stats) if (!this.marks.some((m) => m.name === k)) { const s = div('ui-stat', `<b></b><span>${esc(k)}</span>`); box.appendChild(s); tally.add(s, s.firstElementChild as HTMLElement, v) } }
    const at = this.run.level ? this.run.list.indexOf(this.run.level) : -1, after = at >= 0 ? this.run.list[at + 1] : undefined, nx = o.next === false ? undefined : o.next ?? (won && after ? { label: undefined } : undefined), btns = div('ui-btns')
    if (nx) btns.appendChild(this.button(nx.label ?? this.word('next'), 'next', () => { if (o.next) this.go(nx.scene ?? g.sceneName, nx.params ?? g.sceneParams); else this.start(this.run.mode, after!, this.run.list) }, 'lead'))
    const point = won ? undefined : pointName(g), again = this.button(this.word(won ? 'again' : 'retry'), 'restart', () => point === undefined ? this.go(g.sceneName, g.sceneParams) : resume(g), nx ? '' : 'lead'); if (point) again.querySelector('.bt')!.appendChild(div('', esc(point), 'small')); btns.append(again); if (this.hasTitle) btns.append(this.button(this.word('menu'), 'home', () => this.quit())); res.appendChild(btns); el.appendChild(res); ui.put(el)
    // On a wide screen it stands beside the picture, on an upright one below it: who won stays in view.
    // What is too high for the screen gets its figures in one line, a smaller headline and smaller stars, in this order: the buttons stay on the screen.
    const undo = ui.onFit(() => {
      const side = beside && !ui.tall, W = side ? res.clientWidth : ui.w * (ui.tall ? 0.9 : 0.8), over = () => btns.offsetTop + btns.offsetHeight > res.clientHeight + 1
      const title = (k: number) => { head.innerHTML = ''; head.appendChild(this.letters(o.title ?? this.word(slow && won ? 'theend' : won ? 'won' : 'lost'), Math.min(W, 760 * ui.u), Math.min(ui.h * (slow ? 0.13 : ui.short ? 0.2 : ui.tall ? 0.16 : 0.24), (slow ? 96 : 170) * ui.u) * k, { rows: 2, align: 'center' }).el) }
      res.classList.remove('crowd', 'snug'); title(1); if (table && !table.fit(true)) { res.classList.add('crowd'); table.fit() }
      if (over()) res.classList.add('snug'); if (over()) title(0.8); if (over()) { res.classList.add('crowd'); table?.fit() } if (over()) title(0.6)
    }); table?.slide(); if (beside) this.aside = 0
    // Whoever is still hammering the attack button must not leave by accident.
    const layer: Layer = { el, at: null, calm: slow && won ? 3.6 : 0.7, press: (m) => !!table?.scroll(m) }; this.fx.push((dt) => (layer.calm! -= dt) > 0); (layer as any).undo = undo
    ui.nav.open(layer); this.ends = { el, layer }; ui.gate(); this.hints()
  }
  private ends?: { el: HTMLElement; layer: Layer }
  /** @internal the end was not the end: the same round goes on */
  back() { const { ui, g } = this; if (this.ends) { (this.ends.layer as any).undo?.(); ui.nav.close(this.ends.layer); this.ends.el.remove(); this.ends = undefined } this.burst = undefined; this.covers = false; this.aside = -1; for (const r of g.render.rigs) r.three.clearViewOffset(); ui.gate() }
  /** How far the picture has made room for the panel at the end, 0 to 1. */ private aside = -1

  // ---- between scenes ----
  /** Keeps the last picture on the screen while a scene is built, and lets it go. */
  wipe(way: 'in' | 'out', seconds: number, card?: CardOptions) {
    const { ui, g } = this, tips = g.config.loading?.tips ?? [], T = ui.current, words = `${card?.title ?? ''} ${card?.text ?? ''}`.split(/\s+/).length
    curtain(this.wiper, way, seconds, { kind: T.wipe, shade: T.shade, accent: 'var(--g-accent)', card: card && this.cardOf(card), stay: card?.seconds ?? 0.8 + words * 0.22, tip: !card?.text && tips.length && !g.net?.session?.on ? ui.rich(tips[Math.floor(Math.random() * tips.length)]) : undefined }, () => g.render.still(), (s, fn) => ui.later(s, fn))
    const pic = way === 'out' && card?.picture && !/^\s*</.test(card.picture) ? this.wiper.querySelector<HTMLElement>('.geco-pic') : null; if (pic) this.ui.studio.picture(pic, card!.picture!)
  }
  private cardOf(o: CardOptions) { return `${o.picture ? `<div class="geco-pic">${/^\s*</.test(o.picture) ? o.picture : ''}</div>` : ''}${o.title ? `<h2>${esc(o.title)}</h2>` : ''}${o.text ? `<p>${this.ui.rich(o.text)}</p>` : ''}` }
  /** @internal */ sceneStart() { this.leaving = false; this.g.demo = false; this.covers = false; if (this.g.sceneName !== 'title' || this.g.config.scenes?.title) this.fill(false) }
  /** @internal */ sceneReady() { this.checkTurn(); this.ui.gate(); if (!this.past) this.stock = this.goods }
  /** @internal takes every screen of the old scene away */
  sceneEnd() {
    // Going on into another scene of the same round adds up; a menu that led here, or the end of a round, starts afresh.
    const ui = this.ui, { g } = this; this.past = this.leaving || g.demo || g.over ? 0 : this.past + g.time; this.acting = false; this.unshield?.(); this.unfit?.(); this.unfit = undefined; for (const l of ui.nav.layers.splice(0)) (l as any).undo?.()
    for (const s of [...ui.el.querySelectorAll('.ui-screen,.ui-talk')]) s.remove()
    this.home = this.homeLayer = undefined; this.motes = undefined; this.burst = undefined; this.paused = undefined; this.ends = undefined; this.aside = -1; this.fx = []; this.redo = undefined; for (const r of this.g.render.rigs) r.three.clearViewOffset(); this.eye = undefined; ui.gate()
  }
  /** Rebuilds the title after the theme changed. */
  /** @internal The words of the title step back while something lies over them. */
  under() { const { layers } = this.ui.nav, h = this.homeLayer; this.home?.classList.toggle('under', !!h && layers.includes(h) && layers.at(-1) !== h) }
  repaint() { if (this.home?.isConnected && this.homeLayer) { this.unfit?.(); this.ui.nav.close(this.homeLayer); this.showHome() } }

  // ---- hints and turning the phone ----
  hints() {
    const ui = this.ui, l = ui.nav?.top, h = ui.nav?.hand; if (!l || l.loose || l.player || h === 'touch' || h === 'mouse' || !l.el.classList.contains('ui-screen')) { this.hint.remove(); return }
    this.hint.innerHTML = `<span>${ui.glyph('$ok')} ${esc(this.word('select'))}</span>${l.back ? `<span>${ui.glyph('$back')} ${esc(this.word('back'))}</span>` : ''}`; const head = l.el.querySelector(':scope>.ui-panel>header'), at = head ?? l.el; if (this.hint.parentElement !== at) if (head) head.insertBefore(this.hint, head.lastElementChild); else at.appendChild(this.hint)
    const r = this.redo; if (r && r.hand !== h) { this.redo = undefined; if (r.el === l.el) r.fn() }
  }
  /** @internal */ checkTurn() {
    const want = this.g.config.orientation ?? 'any', ui = this.ui, wrong = ui.touch && Math.min(ui.w, ui.h) < 560 && ((want === 'landscape' && ui.h > ui.w) || (want === 'portrait' && ui.w > ui.h))
    if (wrong === !!this.turned) return
    if (wrong) { this.turned = div('ui-turn', `${ui.icon('phone')}<div>${esc(this.word('turn'))}</div>`); ui.el.appendChild(this.turned) } else { this.turned!.remove(); this.turned = undefined }
  }

  /** @internal */ frame(dt: number) {
    const { ui, g } = this; this.stepping = false; this.fx = this.fx.filter((f) => f(dt))
    if (g.demo && g.render.rigs[0]) { this.aim(g.render.rigs[0].three as PerspectiveCamera, dt); for (const p of g.players) if (p.entity) p.entity.safe = 1 }
    if (this.aside >= 0 && g.render.rigs.length === 1) { this.aside = damp(this.aside, 1, 3.2, dt); const k = this.aside, r = g.render.rigs[0].three as PerspectiveCamera; r.setViewOffset(ui.w, ui.h, ui.tall ? 0 : 0.21 * ui.w * k, ui.tall ? 0.2 * ui.h * k : 0, ui.w, ui.h) }
    if (this.home) this.motes?.frame(dt, ui.w, ui.h, ui.u)
    if (this.burst && !this.burst.frame(dt, ui.w, ui.h, ui.u)) { this.burst.el.remove(); this.burst = undefined }
  }
}
/** Records where less is better. */ const LESS = /time|lap|moves?\b|turns?\b|steps?\b|strokes?|tries|falls|deaths?/i, MORE = /left|remain|bonus|surviv/i, TIME = /time|lap/i
/** 24.6 s, 1:23.4 or 1,200. */
const amount = (name: string, v: number) => TIME.test(name) ? v < 60 ? `${v.toFixed(1)} s` : `${Math.floor(v / 60)}:${(Math.floor(v % 60 * 10) / 10).toFixed(1).padStart(4, '0')}` : (Math.round(v * 10) / 10).toLocaleString('en')
const _at = new Vector3(), _dir = new Vector3()
/** A value from min to max on a slider from 0 to 1. Where the range is wide, equal steps multiply, so that 1 is near the middle. */
const scale = (min: number, max: number, get: () => number, set: (v: number) => void) => max / min > 5 ? { get: () => Math.log(get() / min) / Math.log(max / min), set: (v: number) => set(min * (max / min) ** v) } : { get: () => (get() - min) / (max - min), set: (v: number) => set(min + v * (max - min)) }
