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
import { check, fail, guard, report, suggest, warn } from '../core/errors'
import { clamp, damp } from '../core/math'
import { howto, type HowtoCardOptions } from './howto'
import { curtain, type CardOptions } from '../core/loading'
import { iconAuthors } from './icons'
import { lettering, splitTitle, type LetterOptions } from './letters'
import { Confetti, MoteField } from './motes'
import { kindOf, RowList, rowsOf, type OpenSheet, type Row, type RowOptions, type Rows, type SheetOptions } from './rows'
import type { StandingOptions } from './standings'
import { Tally } from './tally'
import { div, esc } from './ui'
import { blanks, clock, languageName, languages, say, shown, sourceOf, t, texts, type Blank } from './lines'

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
  /** Your name for it: what g.option gives, or set hears. */
  id: string | number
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
  /** Runs when it is chosen. g.ui.sheet, g.menu, g.shop, g.say, g.ask and g.report open over the title, g.save can be read and written, g.go starts a scene. */
  run: (g: Game) => any
}
export interface ShellOptions {
  /** Ways to play: ['Story', 'Endless'], or with options. Up to three without levels stand on the title itself; more open from Play. */
  modes?: (ModeOptions | string)[]
  /** Levels to choose from: how many (params.level is then 1, 2, 3 …), their names, or with options. Stars given to g.win are kept and shown. */
  levels?: (LevelOptions | string)[] | number
  /** Each level opens when the one before it has been won. */
  inOrder?: boolean
  /** The rules of a round, in the settings and in the lobby: { difficulty: ['Easy', 'Normal', 'Hard'] }, or with options: { difficulty: { label, choices, value: 'Normal' } }. Read them with g.option('difficulty'). */
  options?: Record<string, SettingOptions | (string | ChoiceOptions)[]>
  /** Your own rows on the settings page: [{ id: 'hum', label: 'Engine hum', group: 'sound', slide: [0.8, 0, 1] }]. What has an id is kept and read with g.option('hum'); get and set reach into your code instead. */
  settings?: Rows
  /** Your own buttons in the pause menu: [{ label: 'Field guide', icon: 'book', run: (g) => guide(g) }]. What they open lies over it. Words, { text: () => 'Day 3' }, stand above them. */
  pause?: Rows
  /** Things each player chooses before the game starts, by name: { car: { label: 'Choose your car', items: [...] } }. Read them as player.data.car. */
  picks?: Record<string, PickOptions | (MenuItemOptions | string)[]>
  /** Who stands on a player's card, if several of picks make them together: ({ hero, hat }) => person(hero, hat), an object, a g.model, or the name of a model or creature. Lists and results show this face too. */
  figure?: (choice: Record<string, string>, g: Game) => any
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
  /** What to show for it, by name: { Time: '1:23', Coins: 40 }; a name may be a picture: { ':gem:': 3 }. They count up one after the other. */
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
  /** Replaces the panel by a screen of your own, when it would have come: done: (r) => myEnd(r). Stars and records are kept all the same, r.records says what became of them. In a clip or a challenge it does not run. */
  done?: (r: EndResult) => unknown
}
/** What an end screen of a game's own has to know. */
export interface EndResult {
  won: boolean
  /** Those of best: what it was this time, the best there is now, and whether the one before was beaten. */ records: { name: string; value: number; best: number; fresh: boolean }[]
}
/** An entry on the title screen, for other parts of the engine and for your own. */
export interface TitleItem { id: string; label: string; icon?: string; run: () => void; /** Small words beside the label. */ note?: string; /** Lower comes first. Play is 0, How to play 50. */ order?: number }

const WORDS = texts({
  // Buttons, and the headings they lead to.
  play: 'Play' /* button on the title: the game begins */, how: 'How to play' /* button and heading: the rules and the moves */, settings: 'Settings' /* button and heading */, credits: 'Credits' /* button and heading: who made what */, paused: 'Paused' /* large, while the game stands still */, goeson: 'The game goes on' /* large, over the menu that one opens while the others play on */, resume: 'Resume' /* button: the game goes on after a pause */,
  restart: 'Restart' /* button: this round again from the beginning */, quit: 'Quit to title' /* button: ends the round */, next: 'Next' /* button: on to the next level */, again: 'Play again' /* button after winning */, retry: 'Try again' /* button after losing */, continue: 'Continue' /* button on the title: on from the last checkpoint */,
  kept: 'Checkpoint' /* a short message: a place was reached from which the game goes on after losing */, menu: 'Menu' /* button after a round: back to the title */, won: 'Victory!' /* large, after winning */, lost: 'Game over' /* large, after losing */, back: 'Back' /* button: to the menu before */, select: 'Select' /* beside the picture of a key: what it does in a menu */,
  modes: 'Choose a mode' /* heading: ways to play, such as story or endless */, levels: 'Choose a level', start: 'Start' /* button: the round begins */, skip: 'Skip' /* the rest of a film */, hold: 'Hold to skip' /* a button is held to end a film */, holdit: 'Hold' /* beside the picture of a button: keep it pressed */, readon: 'Read on' /* beside the picture of a button: there is more on this page */,
  putaway: 'Put away' /* beside the picture of a button: a letter that was read */, tryit: 'Try it' /* button: is this code the right one? */, goon: 'Continue' /* button: closes a list of results */, keep: 'Keep playing' /* button: does not end the round after all */, theend: 'The end' /* large, after a story has ended well */,
  // The settings.
  game: 'Game' /* heading in the settings: the rules of a round */, sound: 'Sound' /* heading in the settings */, controls: 'Controls' /* heading: keys, buttons, touch */, picture: 'Picture' /* heading in the settings: how the game is drawn */, all: 'Volume' /* slider: of everything that is heard */, music: 'Music' /* slider: how loud the music is */,
  effects: 'Effects' /* slider: how loud all sounds are but music and voices */, voices: 'Voices' /* slider: how loud people speak */, captions: 'Captions' /* switch: sounds in words, for those who do not hear them */, keys: 'Change the buttons' /* button and heading: other keys for the moves */, press: 'Press a button' /* now: it becomes the new one for this move */, reset: 'Back to the original buttons',
  look: 'Look speed' /* slider: how fast the view turns */, invert: 'Invert up and down' /* switch: the view turns the other way */, quality: 'Quality' /* of the picture: low, medium, high */, brightness: 'Brightness' /* slider: how light the picture is */, shake: 'Screen shake' /* slider: how much the picture shakes when something explodes */, text: 'Text size', fullscreen: 'Full screen' /* switch */, on: 'On' /* a switch */, off: 'Off' /* a switch */,
  auto: 'Auto' /* quality of the picture: the game finds out what this device can do */, low: 'Low' /* quality of the picture */, medium: 'Medium' /* quality of the picture */, high: 'High' /* quality of the picture */, ultra: 'Ultra' /* quality of the picture: the highest */, small: 'Small' /* text size */, normal: 'Normal' /* text size */, large: 'Large' /* text size */, huge: 'Huge' /* text size */,
  language: 'Language' /* button and heading: in which language the game speaks */, change: 'Change' /* beside the picture of keys: they change the value in a row of the settings */, undo: 'Undo' /* beside the picture of a key: puts a row of the settings back to what it was */,
  // Who plays.
  join: 'Join' /* beside the picture of a button: whoever presses it plays along */, tapjoin: 'Tap to join' /* on a phone: a second person plays along */, lefthalf: 'Left half' /* of the screen, where this player's fingers go */, righthalf: 'Right half' /* of the screen, where this player's fingers go */, above: 'Upper half' /* of the screen, where this player's fingers go */,
  below: 'Lower half' /* of the screen, where this player's fingers go */, cpus: 'Computers' /* how many players are played by the computer */, computer: 'Computer' /* this player is played by the computer */, players: 'Who is playing?' /* heading over the seats, and on a phone a button that leads there */, arrows: 'Arrow keys' /* what this player plays with */, ready: 'Ready!' /* this player has chosen */, gone: 'Controller lost' /* its cable or its battery */,
  // During and after a round.
  by: 'Killed by {who}', best: 'Best' /* before a record: Best 0:48 */, record: 'New record!', lowhealth: 'Low health' /* a warning during play */, finds: 'What you find' /* heading in How to play: things in the game */, tips: 'Good to know' /* heading in How to play */, using: 'In use' /* on a thing in a shop: the player wears it or plays with it now */, yours: 'Yours' /* on a thing in a shop: it is bought already */,
  sure: { one: 'The last minute will be lost.', other: 'The last {count} minutes will be lost.' }, saved: 'What has been saved stays.', turn: 'Turn your phone' /* to its long or its short side */, more: 'More' /* a round button that shows further ones, max 9 */, map: 'Map' /* heading */, nomap: 'There is no map of this place.',
  journal: 'Journal' /* heading: letters and notes that were found */, unread: 'Nothing found yet. What you read is kept here.', packs: 'Art, type and sound' /* heading in the credits */, icons: 'Icons' /* in the credits: who drew the small pictures */, made: 'Made with' /* heading in the credits: the tools */,
  anykey: 'Press any key', anybutton: 'Press any button', anywhere: 'Tap anywhere',
})
export type Word = keyof typeof WORDS
/** What else a game may call them. */
const SAME: Partial<Record<Word, string[]>> = { lost: ['lose', 'over', 'gameover'], won: ['win', 'victory'] }, ALSO = new Set([...Object.values(SAME).flat(), 'player', 'sure1' /* for one minute */])
/** The menu options with every short form written out. */
export interface Menu extends Omit<ShellOptions, 'modes' | 'levels' | 'options' | 'picks' | 'items' | 'settings' | 'pause'> { settings: Row[]; pause: Row[]; items?: (TitleItemOptions & { label: string })[]; modes: Mode[]; levels: Level[]; options: Record<string, Omit<SettingOptions, 'choices'> & { label: string; choices?: (ChoiceOptions & { label: string })[] }>; picks: Record<string, Pick> }
export interface Mode extends ModeOptions { label: string; levels?: Level[] | false }
export interface Level extends LevelOptions { label: string }
export interface Pick extends PickOptions { label: string; items: Item[] }
/** timeLimit becomes "Time limit". */
export const nice = (s: string) => { const w = s.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`).trim(); return w.charAt(0).toUpperCase() + w.slice(1) }
/** Completes the entries of a list that may be plain words, checks each, and makes sure no two have the same id. */
export function entries<T extends { id: string | number; label?: string }>(list: (T | string)[], type: string, where: string): (T & { label: string })[] {
  if (!Array.isArray(list)) fail(`${where} should be a list, but is ${JSON.stringify(list)}.`, `Example: ['One', 'Two'], or [{ id: 'one', label: 'One' }].`)
  const seen = new Set<any>(); return list.map((x, i) => {
    const e = typeof x === 'string' ? { id: sourceOf(x), label: x } as T : check(x, type, `${where}[${i}]`); if (seen.has(e.id)) fail(`${where}: two entries have the id "${e.id}".`, 'Give every one its own id.'); seen.add(e.id); return { ...e, label: e.label ?? nice(String(e.id)) }
  })
}
/** Writes out every short form of game({ menu }), and checks all of it. */
export function tidy(o: ShellOptions, g: Game): Menu {
  const at = 'game({ menu })'; check(o, 'ShellOptions', at); const pause = rowsOf(g, o.pause ?? [], `${at} → pause`)
  for (const r of pause) if (!r.run && !r.slide && !r.pick && !r.keys && r.toggle === undefined && r.text === undefined) fail(`${at} → pause: "${r.label ?? ''}" does nothing.`, "Example: pause: [{ label: 'Field guide', icon: 'book', run: (g) => guide(g) }].")
  const levels = (l: ShellOptions['levels'], where: string): Level[] => typeof l === 'number' ? Array.from({ length: l }, (_, i) => ({ id: i + 1, label: '' })) : entries<LevelOptions>(l ?? [], 'LevelOptions', where)
  return {
    ...o, pause, settings: rowsOf(g, o.settings ?? [], `${at} → settings`, true), items: entries<TitleItemOptions>(o.items ?? [], 'TitleItemOptions', `${at} → items`).map((i) => { if (typeof i.run !== 'function') fail(`${at} → items → ${i.id} has nothing to run.`, "Example: { id: 'coats', label: 'Paint box', run: (g) => g.shop({ keep: 'coat', items: COATS }) }."); return i }), levels: levels(o.levels, `${at} → levels`), modes: entries<ModeOptions>(o.modes ?? [], 'ModeOptions', `${at} → modes`).map((m) => ({ ...m, levels: m.levels ? levels(m.levels, `${at} → modes → ${m.id} → levels`) : m.levels === undefined ? undefined : false })),
    options: Object.fromEntries(Object.entries(o.options ?? {}).map(([k, v]) => { const s: SettingOptions = Array.isArray(v) ? { choices: v } : check(v, 'SettingOptions', `${at} → options → ${k}`), choices = s.choices && entries<ChoiceOptions>(s.choices, 'ChoiceOptions', `${at} → options → ${k} → choices`); if (s.value !== undefined && choices && !choices.some((c) => c.id === s.value)) fail(`${at} → options → ${k}: value is "${s.value}", which is not one of its choices.`, `Choices: ${choices.map((c) => c.id).join(', ')}.`); return [k, { ...s, choices, label: s.label ?? nice(k) }] })),
    picks: Object.fromEntries(Object.entries(o.picks ?? {}).map(([k, v]) => { const p: PickOptions = Array.isArray(v) ? { items: v } : check(v, 'PickOptions', `${at} → picks → ${k}`), items = entries<MenuItemOptions>(p.items, 'MenuItemOptions', `${at} → picks → ${k} → items`); if (!items.length) fail(`${at} → picks → ${k}: there is nothing to choose from.`, 'Add items.'); return [k, { ...p, label: p.label ?? nice(k), items }] })),
  }
}
interface Sheet { el: HTMLElement; body: HTMLElement; layer: Layer; close: () => void }
interface SheetLook extends Omit<SheetOptions, 'title' | 'text' | 'rows' | 'tabs' | 'cancel' | 'start'> { back?: () => void; wide?: boolean; cls?: string; /** Not one of the shell's own. */ game?: boolean; /** There is no way back. */ stays?: boolean; /** Whoever opens it says whether the game stands still. */ free?: boolean; /** Puts in what stands on it, and gives what is lit at first. */ fill?: (s: Sheet) => HTMLElement | undefined }
/** A button of the game's own at work, on the title or in the pause menu. */
interface Errand { /** The screens that were open before. */ had: Set<Layer>; /** Its function has come to its end. */ ran: boolean; /** Waits that it began. */ waits: number; /** Its end is being looked at. */ asked: boolean; /** Gives back what it had borrowed. */ back: () => void }

const NONE: Menu = { modes: [], levels: [], options: {}, picks: {}, settings: [], pause: [] }
/** The parts of the settings page. */ const PAGES = ['game', 'sound', 'controls', 'picture'] as const

export class Shell {
  /** Set by the online module: the game cannot be stopped, so the pause menu lies over a running game. */
  online = false
  /** @internal Set in 52in1, whose clock runs on whatever one opens: the pause menu lies over the running game, and nothing in it leads away from the round. */ hosted = false
  /** A screen lies over the game that also hides its display. */
  covers = false
  /** Entries other parts add to the title screen. Push to it before the title is shown. */
  readonly items: TitleItem[] = []
  /** The mode and level being played. */
  run: { mode?: Mode; level?: Level; list: Level[] } = { list: [] }
  private home?: HTMLElement; private homeLayer?: Layer; private motes?: MoteField; private unfit?: () => void; private paused?: { el: HTMLElement; layer: Layer; list: RowList }; private burst?: Confetti; private hint = div('ui-hints'); private fx: ((dt: number) => boolean)[] = []; private turned?: HTMLElement; private halt?: () => void
  private eye?: { yaw: number; pitch: number; dist: number; at: Vector3; mode: 'hero' | 'far' | 'still'; swing: number; t: number; h: number }
  private wiper = div('ui-wipe')
  constructor(readonly ui: Ui) { ui.el.appendChild(this.wiper) }
  get g() { return this.ui.g }
  /** What the game wrote in menu, with short forms written out. */ get o(): Menu { return this.g.config.menu as Menu || NONE }
  /** The words that menu.words can change. Other parts of the engine add theirs. */ readonly vocabulary = new Set<string>(Object.keys(WORDS))
  /** A word of the interface: the game's own for it, or ours in the player's language. */
  word(k: Word, values?: Record<string, Blank>): string { const all = this.o.words, own = (values?.count === 1 ? all?.[`${k}1`] : undefined) ?? all?.[k] ?? SAME[k]?.map((x) => all?.[x]).find(Boolean); return own !== undefined ? blanks(shown(own), values) : say(WORDS[k], values) }
  /** @internal Best 0:48 */ record(text: string) { const own = this.o.words?.best; return own ? `${shown(own)} ${text}` : t`Best ${text}` /* a record, on a button or a card: Best 0:48 */ }
  /** What somebody is called who has not said so. The number, not the word, goes to the other machines. */ called(n: number) { return `${this.o.words?.player ?? 'Player'} ${n}` }

  // ---- the game's own settings ----
  option(id: string) {
    const o = this.o.options[id], v = this.g.save.$options?.[id]; if (o) return v !== undefined && (!o.choices || o.choices.some((c) => c.id === v && !this.live(c.locked))) ? v : o.value ?? (o.choices ? o.choices[0].id : false)
    const r = this.o.settings.find((x) => x.id === id && (x.get || x.slide || x.pick || x.toggle !== undefined)); if (!r) fail(`g.option('${id}'): there is no such option.`, `${suggest(id, [...Object.keys(this.o.options), ...this.o.settings.flatMap((x) => x.id ?? [])])} Add it: game({ menu: { options: { ${id}: ['Easy', 'Normal', 'Hard'] } } }).`.trim())
    if (r.get) return r.get(this.g); if (r.slide) return typeof v === 'number' && v >= r.slide[1] && v <= r.slide[2] ? v : r.slide[0]
    return r.pick ? r.pick.some((c) => c.id === v && !this.live(c.locked)) ? v : r.value ?? r.pick[0].id : typeof v === 'boolean' ? v : !!r.toggle
  }
  /** What a card says now: a text, or what the game works out from the save. */
  live<T extends string | boolean | undefined>(v: T | ((save: any) => T)): T | undefined { return typeof v === 'function' ? guard('menu', () => this.real(() => (v as (save: any) => T)(this.kept))) : v }
  /** The things to pick, as they are with this save. */
  get picks(): Record<string, Pick> { return Object.fromEntries(Object.entries(this.o.picks).map(([k, p]) => [k, { ...p, items: this.ready(p.items) }])) }
  /** Computer players go by the name of whom they play, where that is somebody. */
  nameBots() {
    const { players } = this.g, had = new Set(players.filter((p) => !p.bot).map((p) => p.name)); let n = 0
    for (const p of players) if (p.bot) { n++; const it = this.chosenBy(p); if (!it?.model && !it?.image) continue; const own = sourceOf(it.label); let name = own; for (let i = 2; had.has(name); i++) name = `${own} ${i}`; had.add(name); if (/^CPU \d+$/.test(p.name) || p.data.$named === p.name) p.data.$named = p.name = name }
  }
  private figures = new Map<string, Item['model']>()
  /** What menu.figure makes of a choice. The same choice has the same figure. */
  figureOf(choice: Record<string, string>): Item['model'] {
    const make = this.o.figure; if (!make) return; const key = Object.keys(this.o.picks).map((k) => choice[k]).join('|'); if (!this.figures.has(key)) { const m = guard('menu.figure', () => this.real(() => make({ ...choice }, this.g))); this.figures.set(key, m instanceof Entity || m?.isObject3D ? () => m : m) } return this.figures.get(key)
  }
  private worn = new WeakMap<Item[], Map<string, Item[]>>()
  /** What there is to choose of one kind. If menu.figure makes somebody of it, each shows itself together with the rest that is chosen. */
  shownWith(k: string, items: Item[], choice: Record<string, string>): Item[] {
    if (!this.o.figure || items.some((i) => i.model || i.image || i.icon)) return items; const key = Object.keys(this.o.picks).filter((x) => x !== k).map((x) => choice[x]).join('|'); let all = this.worn.get(items); if (!all) this.worn.set(items, all = new Map())
    let l = all.get(key); if (!l) all.set(key, l = items.map((i) => ({ ...i, model: this.figureOf({ ...choice, [k]: i.id }) }))); return l
  }
  /** What a player took from the first of menu.picks that shows somebody, or what all of it makes together. */
  chosenBy(p: Player): Item | undefined { const whole = this.chosen1(p), model = whole && this.figureOf(p.data as Record<string, string>); return model ? { ...whole, model } : whole }
  private chosen1(p: Player): Item | undefined { let plain: Item | undefined; for (const [k, c] of Object.entries(this.o.picks)) { const it = c.items.find((x) => x.id === p.data[k]); if (it?.model || it?.image) return it; plain ??= it } return plain }
  ready(list: Item[]): Item[] { return list.map((i) => ({ ...i, text: this.live(i.text), note: this.live(i.note), locked: this.live(i.locked) })) }
  setOption(id: string, v: any) { this.g.save.$options = { ...this.g.save.$options, [id]: v }; this.g.emit('option', id, v) }

  // ---- big lettering in the theme's style ----
  letters(text: string, w: number, h: number, more: Partial<LetterOptions> = {}, enter = true) {
    const { letters, weight } = this.ui.current, o: LetterOptions = { font: `${weight} 100px ${this.g.root.style.getPropertyValue('--g-title')}`, ...letters, ...more }
    if (this.ui.tall) o.align = 'center'
    const r = lettering(shown(text), Math.max(40, w), Math.max(20, h), o); if (enter) r.el.classList.add('ui-in'); return r
  }

  // ---- title ----
  /** @internal the scene called 'title' */
  titleScene: SceneFn = (g, params) => {
    g.demo = true; this.spoke = false; this.eye = undefined; this.fill(true); this.shield()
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
  /** @internal What is really saved, also behind the title. */ get kept() { return this.saved ?? this.g.save }
  private errand?: Errand
  /** @internal A button of the game's own is at work, on the title or in the pause menu. */ get acting() { return !!this.errand }
  /** @internal Does what opens now belong to the pause menu, and lie over it? */ get inside() { return !!this.paused && !!this.errand }
  /**
   * @internal Runs what a button or a row of the game's own does. On the title and in the pause menu the screens that it opens lie over this one, and it
   * is at work until the last of them has gone, whether or not its function gives back a promise. Meanwhile the save is the real one, not the copy of the scene behind, and g.wait goes by the clock on the wall.
   */
  within<T>(fn: () => T, where = 'a button of the menu'): T | undefined {
    const { g, ui } = this, G = g as any, title = g.demo, real = this.behind; if (this.errand || !title && !this.paused) { const out = guard(where, fn); (out as any)?.then?.(undefined, (e: unknown) => report(e, where)); return out } if (title && !real) return
    const copy = { save: G.save, session: G.session, go: G.go, sfx: G.sfx, music: G.music, wait: G.wait }, go = real?.go ?? copy.go, held = g.paused, E: Errand = this.errand = { had: new Set(ui.nav.layers), ran: false, waits: 0, asked: false, back: () => { Object.assign(G, copy); if (title && !this.leaving && g.demo) g.paused = held } }
    Object.assign(G, real, { go: (name: string, params?: any) => { if (title) this.solo = name !== 'play'; G.go = go; this.go(name, params) } /* a button of the game's own starts a scene for whoever pressed it */, wait: (s: number) => { E.waits++; return new Promise<void>((r) => { ui.later(s, () => { E.waits--; r() }) }) } }); if (title) g.paused = true
    const out = guard(where, fn), ran = () => { E.ran = true; void this.done(E) }; if (typeof (out as any)?.then === 'function') (out as any).then(ran, (e: unknown) => { report(e, where); ran() }); else { E.ran = true; if (!this.leaving && !this.at(E)) this.finish() } return out
  }
  /** Ends it when nothing is open any more. Whoever waited for the last screen goes on first, and may open another. */
  private async done(E: Errand) { if (E.asked || !E.ran || this.at(E)) return; E.asked = true; for (let i = 0; i < 24; i++) await null; E.asked = false; if (E === this.errand && !this.leaving && !this.at(E)) this.finish() }
  /** Is a screen of it still open, or does it wait? */
  private at(E: Errand) { const { nav, talk } = this.ui; return E.waits > 0 || talk.busy || nav.layers.some((l) => !E.had.has(l) && l !== this.homeLayer) }
  private finish() { const E = this.errand; if (!E) return; this.errand = undefined; E.back(); this.spoke = this.g.demo; this.renote(); this.paused?.list.sync() }
  /** @internal Reads something of the game's while its title is on: with the real save, not with the copy that the scene behind has. */
  real<T>(fn: () => T): T { const G = this.g as any, R = this.behind; if (!R || this.errand) return fn(); const { save, session } = G; G.save = R.save; G.session = R.session; try { return fn() } finally { G.save = save; G.session = session } }
  private act(it: TitleItemOptions) { const E = this.errand; if (E) { if (this.at(E)) return; this.finish() } this.within(() => it.run(this.g), `menu.items '${it.id}'`) }
  /** What the buttons say may have changed with the save. */
  private renote() { for (const i of this.home ? this.o.items ?? [] : []) { const b = this.home!.querySelector<HTMLElement>(`.ui-btn[data-id="${CSS.escape(i.id)}"]`); if (!b) continue; const note = this.live(i.note), old = b.querySelector('small'); if (old) old.textContent = note ?? ''; else if (note) b.querySelector('.ui-bt')!.appendChild(div('', esc(note), 'small')) } }
  /** A button on this title has had its say. */ private spoke = false
  /** @internal Nobody can answer behind the title: its scene never gets further. When that comes from a button that was thought to be done, it says so. */
  nobody(what: string): Promise<never> { if (this.spoke && !this.stepping) warn(`${what} was called behind the title, where nobody can answer, and does nothing.`, 'The function of the button has ended already. Let it give back its promise: run: async (g) => { await …; await g.menu(…) }.'); return new Promise(() => { /* nobody is there */ }) }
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
  /**
   * @internal Who plays next without a lobby, in a clip of attract mode or a challenge: so many people at this machine, and so many computer players beside them. Without a number for those the game fills its
   * seats as it always does; with nobody in front of the machine, where the game has computer players, they play alone, as behind the title.
   */
  cast(people: number, bots?: number) {
    const { g } = this, p = g.config.players, o = typeof p === 'object' ? p : {}, here = people || !o.bots ? Math.max(1, people, bots === undefined ? o.min ?? 1 : 1) : 0; g.inputs.setPlayers(here ? here + (bots ?? 0) : o.max ?? 1); this.solo = this.acted = false; this.seated = !here || bots !== undefined
    for (const x of g.players) { const bot = x.bot = x.index >= here, n = x.index + 1; if (bot) x.name = `CPU ${n - here}`; else if (/^CPU \d+$/.test(x.name) || x.data.$named === x.name) x.name = this.called(n); for (const k in this.o.picks) delete x.data[k] }
  }
  /** @internal That is over: whoever comes next is seated anew. */ uncast() { this.acted = true; this.seated = false }
  private showHome(lit?: string) {
    const { ui, g } = this; this.covers = true; this.home?.remove(); this.motes = undefined
    const t = ui.current, el = this.home = div(`ui-screen ui-home ui-${t.layout}`); el.dataset.layer = ''; el.innerHTML = '<div class="ui-scrim"></div><div class="ui-frame"><i></i></div><div class="ui-logo"></div><nav class="ui-nav"></nav>'
    if (t.motes) { this.motes = new MoteField(t.motes); el.insertBefore(this.motes.el, el.children[1]) }
    const nav = el.querySelector<HTMLElement>('.ui-nav')!, logo = el.querySelector<HTMLElement>('.ui-logo')!, more = div('ui-more')
    for (const k of Object.keys(this.o.words ?? {})) if (!this.vocabulary.has(k) && !ALSO.has(k) && ((g as any).net?.enabled !== true || this.vocabulary.has('online'))) warn(`menu.words has "${k}", which the interface never says.`, `${suggest(k, this.vocabulary)} Words: ${[...this.vocabulary].join(' ')}.`.trim())
    const modes = this.modes(), direct = modes.length > 0 && modes.length <= 3 && modes.every((m) => !this.levelsOf(m).length)
    const main: TitleItem[] = direct ? modes.map((m, i) => ({ id: m.id, label: m.label, icon: m.icon, note: this.bestOf(`mode:${m.id}`), run: () => { this.many = false; this.begin(m) }, order: i * 0.01 })) : [{ id: 'play', label: this.begins, icon: 'play', note: this.bestOf('game') && this.record(this.bestOf('game')), run: () => { this.many = false; this.play() }, order: 0 }]
    const mine = (this.o.items ?? []).filter((i) => !i.hidden || !guard('menu.items hidden', () => i.hidden!(this.kept))).map((i): TitleItem => ({ id: i.id, label: i.label, icon: i.icon, order: i.order, note: this.live(i.note), run: () => this.act(i) }))
    const all = [...main, ...mine, ...this.items, ...this.fingers ? [{ id: 'players', label: this.word('players'), icon: 'user', run: () => { this.many = true; this.play() }, order: 55 }] : [], { id: 'how', label: this.word('how'), icon: 'help', run: () => this.howto(), order: 50 }, { id: 'settings', label: this.word('settings'), icon: 'gear', run: () => this.settings(), order: 60 }, { id: 'credits', label: this.word('credits'), icon: 'info', run: () => this.credits(), order: 70 }, ...languages().length ? [{ id: 'language', label: this.speaks, icon: 'globe', run: () => this.tongues(), order: 80 }] : []].sort((a, b) => (a.order ?? 40) - (b.order ?? 40))
    all.forEach((it, i) => { const lead = (it.order ?? 40) < 50, b = this.button(it.label, it.icon, () => it.run(), i === 0 ? 'ui-main' : lead ? 'ui-mid' : 'ui-minor'); b.dataset.id = it.id; if (!it.icon && t.layout === 'left') { const room = div('ui-ic', '', 'span'); room.style.width = '1em'; b.prepend(room) } if (it.note) b.querySelector('.ui-bt')!.appendChild(div('', esc(it.note), 'small')); if (i === 0) b.dataset.first = ''; (lead ? nav : more).appendChild(b) })
    nav.appendChild(more); el.classList.toggle('ui-crowd', all.length > 4); ui.el.insertBefore(el, this.wiper)
    const [name, second] = splitTitle(shown(g.config.title)), tag = g.config.tagline ?? second, sub = g.config.tagline ? second : ''
    this.unfit?.(); let last = ''
    this.unfit = ui.onFit(() => {
      const key = `${ui.w}x${ui.h}x${ui.u}`; if (key === last || !el.isConnected) return
      const enter = !last; last = key; logo.innerHTML = ''; if (tag) logo.appendChild(div('ui-tagline', esc(tag), 'p'))
      const left = t.layout === 'left' && !ui.tall, box = logo.getBoundingClientRect(), tagH = tag ? (logo.firstElementChild as HTMLElement).offsetHeight + 18 * ui.u : 8 * ui.u
      const wide = ui.tall ? ui.w * 0.84 : left ? ui.w * (ui.short ? 0.5 : 0.52) : Math.min(ui.w * 0.68, 1000 * ui.u), high = Math.min(Math.max(40, box.height - tagH - (left ? 26 * ui.u : 0)), ui.h * (ui.tall ? 0.3 : 0.44))
      const tall = high * (this.ui.themeName === 'comic' ? 0.78 : t.letters.arc && ui.short ? 0.76 : 0.94), art = this.letters(name, wide * (t.letters.arc ? 0.95 : 1), tall * (sub ? 0.74 : 1), {}, enter); logo.insertBefore(art.el, logo.firstChild)
      if (sub) { const room = Math.max(art.w * 0.86, wide * 0.6), line = (rows: number) => this.letters(sub, room, Math.min(tall * 0.2, art.size * 0.5) * (rows > 1 ? 3.4 : 1), { rows, lines: 'even', arc: 0, jitter: (t.letters.jitter ?? 0) / 2 }, enter); let l = line(1); if (l.size < 16 * ui.u && l.w > room * 0.95 /* it is long, not only high */) l = line(2); l.el.classList.add('ui-minor'); logo.insertBefore(l.el, art.el.nextSibling) }
      logo.style.setProperty('--tw', `${Math.round(art.w)}px`)
    })
    const layer: Layer = this.homeLayer = { el, at: null, press: (m, from) => { if (m === 'other' && layer.at === nav.firstElementChild && from.hand !== 'mouse' && from.hand !== 'touch' /* a stray tap starts nothing */) { ui.sound('ui_ok'); all[0].run(); return true } } }
    ui.nav.open(layer, lit === undefined ? undefined : nav.querySelector<HTMLElement>(`[data-id="${CSS.escape(lit)}"]`)); this.hints()
  }
  private modes() { return this.o.modes.filter((m) => !m.hidden || !guard('menu.modes hidden', () => m.hidden!(this.kept))) }
  /** @internal */ levelsOf(m?: Mode): Level[] { return m?.levels === false ? [] : m?.levels ?? this.o.levels }
  /** @internal Every level of the menu and every mode that has none, as the menu would start them: for the tools and for attract mode. */
  rounds(): { scene: string; params: Record<string, string | number>; label: string }[] {
    const { modes, levels } = this.o, run = (m?: Mode, l?: Level) => ({ scene: l?.scene ?? m?.scene ?? 'play', params: { ...(m ? { mode: m.id } : {}), ...(l ? { level: l.id } : {}) }, label: l?.label || m?.label || '' }), shared = modes.find((m) => m.levels === undefined)
    return [...(shared || !modes.length ? levels.map((l) => ({ ...run(shared, l), params: { level: l.id } })) : []), ...modes.flatMap((m) => m.levels ? m.levels.map((l) => run(m, l)) : this.levelsOf(m).length ? [] : [run(m)])]
  }
  private play() {
    const modes = this.modes(); if (!modes.length) { this.begin(); return }
    this.ui.boxes.show({ title: this.word('modes'), items: modes.map((m) => ({ id: m.id, label: m.label, text: this.live(m.text), note: this.live(m.note), ...this.told(m.facts, `mode:${m.id}`), icon: m.icon, locked: this.live(m.locked) })), cancel: true, at: this.g.save.$last?.mode }, (id) => { if (id !== null) this.begin(modes.find((m) => m.id === id)) })
  }
  /** Under which name a level is kept in $won. Levels of a mode of their own count for that mode only. */
  private name(l: Level, m?: Mode) { return m?.levels ? `${m.id}/${l.id}` : String(l.id) }
  /** @internal another screen in place of the cards of the levels, such as a list of songs */ choose?: (list: { id: string; locked: boolean | string; stars?: number }[], at: string, then: (id: string) => void) => void
  /** @internal rows that parts of the engine add to the settings; group says where: 'game', 'sound', 'controls', 'picture' */ readonly more: RowOptions[] = []
  /** @internal buttons that parts of the engine add to the pause menu. order: Resume 0, Restart 10, the game's own 20, How to play 30, Settings 40, Quit 90 */ readonly halts: (RowOptions & { order: number })[] = []
  /** @internal All of a round is kept by itself (g.days): nothing is lost when one leaves it. */ keeps = false
  /** @internal What Restart does in such a game: back to this morning, and what is said before that. */ dawn?: { label: string; text: string; run(): void }
  /** @internal A game that goes on from day to day lies there. Whoever begins anew in its scene is asked first. */ lies?: { scene: string; name: string }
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
    if (this.fingers && !this.many) { this.ui.boxes.alone(); go() }
    else if (max > 1 || Object.keys(this.picks).length) this.ui.boxes.lobby({ max, min: typeof p === 'number' ? 1 : p?.min ?? 1, bots: typeof p === 'object' && !!p.bots, picks: this.picks, first: this.ui.nav.from }, go)
    else go()
  }
  /** Fingers are all there is to play with, a second person is not needed, and there is nothing to choose or to set: then Play begins at once, and the question who plays has a button of its own on the title. */
  private get fingers() { const { config: { players: p }, inputs: { devices: D } } = this.g; return (typeof p === 'number' ? p : p?.max ?? 1) > 1 && !(typeof p === 'object' && ((p.min ?? 1) > 1 || p.bots)) && !Object.keys(this.picks).length && !this.rules().length && D.single }
  /** That button was pressed. */ private many = false
  /** Starts a mode and level at once, as if they had been chosen in the menus. */
  start(mode?: Mode, level?: Level, list: Level[] = this.levelsOf(mode)) {
    const scene = level?.scene ?? mode?.scene ?? 'play'; if (this.lies?.scene === scene) { this.anew(this.lies.name, () => { this.lies = undefined; this.start(mode, level, list) }); return }
    this.run = { mode, level, list }; this.solo = !!mode?.alone; this.g.save.$last = { mode: mode?.id, level: level?.id }
    this.go(scene, { ...mode?.params, ...level?.params, ...(mode ? { mode: mode.id } : {}), ...(level ? { level: level.id } : {}) })
  }
  /** What the button says that begins a round. */ private get begins() { return this.lies ? t`New game` /* a button on the title */ : this.word('play') }
  private anew(name: string, go: () => void) {
    const s = this.sheet(t`Begin anew?`, `<p>${esc(t`${shown(name)} will be lost.` /* a game that was saved, by its day: Spring 3 will be lost. */)}</p>`, { cls: 'ui-sure' }), foot = div('', '', 'footer'), stay = this.button(this.word('back'), 'back', () => s.close(), 'ui-lead')
    foot.append(this.button(t`New game`, 'play', go), stay); s.el.querySelector('.ui-panel')!.appendChild(foot); this.ui.nav.focus(stay, true)
  }
  /** @internal A scene started by a script begins as if chosen in the menus, so stars, unlocking and Next work: params.mode and params.level name the entries, a value for one of menu.options sets that option, one for menu.picks is what the first player chose, and players says how many people play at this machine; 0: the computer players of the game have all seats. Returns what the scene gets. */
  chosen(scene: string, params: any = {}) {
    const { g } = this, { players: n } = params, p = g.config.players, most = typeof p === 'number' ? p : p?.max ?? 1
    if (n === 0 && typeof p === 'object' && p.bots) this.cast(0) // nobody: the computer players of the game have all seats, as behind the title
    else if (typeof n === 'number') { if (!(n >= 1 && n <= most)) fail(`players: ${n} is not possible, ${most} can play at one machine.`, `Set players: { max: ${Math.max(2, Math.round(n) || 2)} } in game().`); this.acted = false; if (!this.online) this.seated = false; g.inputs.setPlayers(n); for (const x of g.players) { x.bot = false; x.name = this.called(x.index + 1) } }
    const people = g.players.filter((x) => !x.bot).length; for (const x of g.players) if (x.bot) x.name = `CPU ${x.index + 1 - people}`
    if (g.config.menu === false) return params
    { const all = [this.o.levels, ...this.o.modes.map((m) => m.levels || [])].flat(), n = params.level; if (typeof n === 'number' && all.length && !all.some((l) => String(l.id) === String(n)) && all[n - 1]) params = { ...params, level: all[n - 1].id } } // the third level, by whatever name
    const same = (a: unknown, b: unknown) => String(a) === String(b), at = (m?: Mode, l?: Level) => (l?.scene ?? m?.scene ?? 'play') === scene, has = (m?: Mode) => this.levelsOf(m).find((l) => same(l.id, params.level) && at(m, l)), { modes, options } = this.o
    const mode = modes.find((m) => params.mode !== undefined ? same(m.id, params.mode) && (at(m) || has(m)) : params.level !== undefined && has(m)), level = mode || !modes.length ? has(mode) : undefined
    const known = (k: string, list: { id: unknown }[]) => { if (params[k] !== undefined && list.length && !list.some((x) => same(x.id, params[k]))) warn(`The menu has no ${k} "${params[k]}".`, `It has: ${[...new Set(list.map((x) => x.id))].join(', ')}.`) }
    // Scenes of a game's own, which the menu does not lead to, may call their params what they like.
    if (scene === 'play' || modes.some((m) => at(m) || this.levelsOf(m).some((l) => at(m, l))) || this.o.levels.some((l) => at(undefined, l))) { known('level', [this.o.levels, ...modes.map((m) => m.levels || [])].flat()); known('mode', modes) }
    for (const [k, v] of Object.entries(params)) if (options[k]) { const all: unknown[] = options[k].choices?.map((c) => c.id) ?? [true, false]; if (all.includes(v as never)) this.setOption(k, v); else warn(`The option ${k} cannot be ${JSON.stringify(v)}.`, `Choices: ${all.join(', ')}.`) }
    for (const [k, c] of Object.entries(this.o.picks)) if (params[k] !== undefined) { if (c.items.some((i) => i.id === params[k])) g.players[0].data[k] = params[k]; else warn(`There is no ${k} "${params[k]}" to pick.`, `Choices: ${c.items.map((i) => i.id).join(', ')}.`) }
    this.run = { mode, level, list: level ? this.levelsOf(mode) : [] }; if (mode || level) this.g.save.$last = { mode: mode?.id, level: level?.id }
    return { ...mode?.params, ...level?.params, ...params, ...(mode ? { mode: mode.id } : {}), ...(level ? { level: level.id } : {}) }
  }
  /** Changes scene from a menu. What lies over the picture goes at once: the next scene brings its own, maybe before the curtain is closed. */
  go(name: string, params: any = {}) {
    if (this.leaving) return
    this.leaving = true; const { g } = this
    // After a lobby other people play than the scene behind it was made for, so it must not take another step.
    const frozen = g.demo && g.paused; g.paused = false; this.swift = !g.tool.hold && !g.net?.session?.on; try { g.go(name, params, 0.32) } catch (e) { this.leaving = false; throw e } /* there is no such scene: the other buttons go on */ finally { this.swift = false } if (g._soon()) g.root.classList.add('ui-going'); else if (frozen) g._freeze()
  }
  /** @internal the way to another scene has begun */ leaving = false; /** Nobody needs the scene that is left: see g._soon(). */ private swift = false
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
      const t = rig.target; if (e.mode === 'hero' && t instanceof Entity) { const p = t.drawnAt; e.at.x = damp(e.at.x, p.x, 3, dt); e.at.y = damp(e.at.y, p.y, 3, dt); e.at.z = damp(e.at.z, p.z, 3, dt) }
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
  sheet(title: string, html: string, o: SheetLook = {}): Sheet {
    const ui = this.ui, own = !o.game || this.inside, had = ui.under(own, o.player), side = o.at === 'left' || o.at === 'right', el = div(`ui-screen ${o.cls ?? ''} ${side ? `ui-at-${o.at}` : ''} ${o.live ? 'ui-live' : ''}`), much = o.veil ?? (side ? 0 : o.live ? 0.2 : undefined); if (much !== 0 && !this.veiled(o.player)) { const v = div('ui-veil'); if (much !== undefined) v.style.setProperty('--v', String(clamp(much))); el.appendChild(v) }
    el.dataset.layer = ''; ui.boxes.part(el, o.player); const p = div('ui-panel'); if (o.wide) p.style.width = 'calc(var(--u)*880)'
    p.innerHTML = `${o.stays && !title ? '' : `<header><h2>${esc(title)}</h2>${o.stays ? '' : `<button class="ui-x" data-f="back" aria-label="${esc(this.word('back'))}">${ui.icon('close')}</button>`}</header>`}<div class="ui-body" data-off>${html}</div>`; el.appendChild(p); ui.put(el, own)
    const body = p.querySelector<HTMLElement>('.ui-body')!; had?.classList.add('ui-under'); const go = !o.free && !this.g.demo && !this.online && !this.hosted && !o.player && !(o.game && (o.live ?? this.g.config.waits === false)) ? ui.hold() : undefined
    let open = true; const close = () => { if (!open) return; open = false; ui.nav.close(layer); had?.classList.remove('ui-under'); go?.(); el.classList.add('ui-out'); ui.later(0.16, () => el.remove()); if (side) this.lean(0) }
    const layer: Layer = { el, at: null, own, player: o.player, back: o.stays ? undefined : () => { close(); o.back?.() }, press: (m) => { const d = m === 'up' ? -1 : m === 'down' ? 1 : 0; if (d && ui.nav.items(layer).length < 2) { body.scrollBy({ top: d * 90 * ui.u, behavior: 'smooth' }); return true } } }
    p.querySelector('.ui-x')?.addEventListener('pick', () => layer.back!()); const s = { el, body, layer, close }, first = o.fill?.(s)
    ui.nav.open(layer, first ?? ui.nav.items(layer)[o.stays ? 0 : 1]); if (side && !this.g.demo) this.lean(o.at === 'left' ? -1 : 1); this.hints(); return s
  }
  /** @internal A screen of rows, or of several pages of them. */
  list(o: SheetLook & { title: () => string; text?: string; pages: [string, () => Row[]][]; choose?: (id: string) => void; start?: string; /** The page it opens with, and who hears of another one. */ page?: number; turned?: (page: number) => void }): Sheet & { list: RowList } {
    const { ui } = this; let page = o.page ?? 0, list!: RowList; const tabs = o.pages.length > 1 ? div('ui-tabs', '', 'nav') : undefined, line = div('ui-tabline') /* slides under the shoulder buttons when there are many */, marks = tabs ? o.pages.map(([name], i) => { const b = div('ui-tab', esc(name), 'button') as HTMLButtonElement; b.type = 'button'; b.dataset.f = ''; b.addEventListener('pick', () => turn(i)); b.addEventListener('light', () => { if (ui.nav.hand === 'keyboard' || ui.nav.hand === 'gamepad') turn(i, true) }); line.append(b); return b }) : []; tabs?.append(div('ui-tabkey', ui.glyph('$prev', o.player), 'span'), line, div('ui-tabkey', ui.glyph('$next', o.player), 'span'))
    /** Shows another page. stay: the light is on its tab, and stays there. */
    const turn = (n: number, stay = false) => { page = list.page = (n + o.pages.length) % o.pages.length; o.turned?.(page); marks.forEach((b, i) => b.classList.toggle('ui-sel', i === page)); marks[page].scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (!stay) s.layer.at?.classList.remove('ui-on'), s.layer.at = null; list.sync(); s.body.scrollTop = 0; const e = list.lights[0]; if (!stay && e) ui.nav.focus(e, true) }
    const s = this.sheet(o.title(), '', { ...o, fill: (x) => {
      const { layer, body } = x; list = new RowList(this, body, { rows: () => o.pages[page][1](), choose: o.choose, layer: () => layer, narrow: !!o.player || o.at === 'left' || o.at === 'right', player: o.player })
      if (o.text) body.before(div('ui-txt', ui.rich(o.text, o.player), 'p')); if (tabs) { body.before(tabs); list.page = page; marks[page].classList.add('ui-sel') }
      layer.press = (m, _from, _p, again) => {
        const d = m === 'up' ? -1 : m === 'down' ? 1 : 0, lit = list.lights, on = marks.indexOf(layer.at as HTMLButtonElement)
        if (tabs && !again && (m === 'prev' || m === 'next')) { ui.sound('ui_move'); turn(page + (m === 'prev' ? -1 : 1)); return true } if (m === 'other' && _from.key === 'alt') return !!(layer.at as any)?._reset?.()
        if (!d) return; if (on >= 0) { const e = lit[d > 0 ? 0 : lit.length - 1]; if (e && (d > 0 || !again)) ui.nav.focus(e); return true } if (tabs && d < 0 && layer.at === lit[0] && lit.length) { if (!again) ui.nav.focus(marks[page]); body.scrollTop = 0; return true }
        if (list.move(d, !!again)) { if (layer.at === lit[0]) body.scrollTop = 0; return true } body.scrollBy({ top: d * 90 * ui.u, behavior: 'smooth' }); return true
      }
      layer.frame = (dt) => list.frame(dt); layer.wake = () => list.sync(); layer.redraw = () => { const h = x.el.querySelector('h2'); if (h) h.textContent = shown(o.title()); marks.forEach((b, i) => { b.textContent = shown(o.pages[i][0]) }); list.anew() }
      list.sync(); layer.undo = ui.onFit(() => list.lay()); return (o.start === undefined ? undefined : list.lights.find((e) => e.dataset.id === o.start)) ?? list.lights[0]
    } }); if (page) marks[page].scrollIntoView({ block: 'nearest', inline: 'nearest' }); return { ...s, list }
  }
  /** @internal g.ui.sheet */
  rows(o: SheetOptions): OpenSheet {
    const { ui, g } = this, where = 'g.ui.sheet()'; check(o, 'SheetOptions', where); if (!!o?.rows === !!o?.tabs) fail(o?.rows ? `${where} has rows and tabs.` : `${where} has no rows.`, o?.rows ? 'Put the rows on one of the pages: tabs: { Engine: [ … ], Paint: [ … ] }.' : "Example: const id = await g.ui.sheet({ title: 'Camp', rows: [{ id: 'sleep', label: 'Sleep until dawn' }, { label: 'Fire', slide: [2, 0, 5], set: (v) => { fire.power = v } }] }).")
    const read = (what: SheetOptions['rows'], at: string): (() => Row[]) => { if (typeof what !== 'function') { const rows = rowsOf(g, what!, at); return () => rows } let last = this.real(() => rowsOf(g, what(), at)), first = true; return () => { if (!first) last = guard(at, () => this.real(() => rowsOf(g, what(), at))) ?? last; first = false; return last } }
    const pages = o.tabs ? Object.entries(o.tabs).map(([name, rows]): [string, () => Row[]] => [name, read(rows, `${where} → tabs → ${name}`)]) : [['', read(o.rows, `${where} → rows`)] as [string, () => Row[]]]; if (!pages.length) fail(`${where} has no pages.`, 'Example: tabs: { Engine: [ … ], Paint: [ … ] }.')
    if (g.demo && !this.acting) return Object.assign(this.nobody(where), { close: () => {}, redraw: () => {} })
    if (!pages.some(([, r]) => r().length)) warn(`${where} "${o.title ?? ''}" was opened with nothing on it.`, 'Better: do not offer it while there is nothing in it, or say so: rows: [{ text: \'Nothing here yet.\' }].')
    let tell!: (id: string | null) => void; const out = new Promise<string | null>((r) => { tell = r }), can = o.cancel !== false, end = (id: string | null) => { s.close(); ui.boxes.answer(() => tell(id)) }
    const s = this.list({ title: () => o.title ?? '', text: o.text, pages, choose: end, start: o.start, at: o.at, player: o.player, live: o.live, veil: o.veil, game: true, stays: !can, cls: 'ui-rowed', back: () => ui.boxes.answer(() => tell(null)) })
    s.layer.drop = () => { if (can) end(null); else s.close() }; return Object.assign(out, { close: () => end(null), redraw: () => s.layer.redraw!() })
  }
  /** @internal A choice among many, as a list of its own. */
  choices(title: string, all: NonNullable<Row['pick']>, now: unknown, then: (i: number) => void) {
    const under = this.ui.nav.top, rows = all.map((c, i): Row => ({ id: String(i), label: c.label, locked: c.locked, on: c.id === now })), s = this.list({ title: () => title, pages: [['', () => rows]], start: String(all.findIndex((c) => c.id === now)), game: !under?.own, live: true, player: under?.player, choose: (id) => { s.close(); then(+id) } })
  }
  /** Death, another scene or a new try: whatever the old life was asked or was reading goes away without an answer. With a player only what is theirs. What the player opened (pause, settings) stays. */
  old(p?: Player, asks = false) {
    for (const l of [...this.ui.nav.layers].reverse()) if (!l.own && !l.loose && l.born !== this.g.clock.tick && (!p || l.player === p)) { if (l.drop) l.drop(); else if (l.back && l.el.matches('.ui-screen:not(.ui-end):not(.ui-pausescreen)')) l.back() } if (!p) this.ui.talk.drop(asks)
  }
  /** A blow puts away what somebody is only reading, where the world does not wait for it. */
  startle(p: Player) { const l = this.ui.nav.top; if (l && !l.own && l.el.classList.contains('ui-paper') && (!l.player || l.player === p) && !this.g.paused) l.back?.() }
  /** @internal Does something already darken the picture, or this player's part of it? */
  veiled(p?: Player) { return [...this.ui.el.querySelectorAll('.ui-veil')].some((v) => { const s = v.closest<HTMLElement>('.ui-screen'); return !v.closest('.ui-out') && (!s?.classList.contains('ui-part') || !!p && s.dataset.player === String(p.index)) }) }
  button(label: string, icon: string | undefined, fn: () => void, cls = '') { const b = div(`ui-btn ${cls}`, `${this.ui.icon(icon)}<span class="ui-bt">${esc(label)}</span>`, 'button') as HTMLButtonElement; b.type = 'button'; b.dataset.f = ''; b.addEventListener('pick', fn); return b }

  /** The rules of a round, as rows of the settings or as part of the lobby. */
  rules(): Row[] { return Object.entries(this.o.options).map(([id, o]) => ({ id, icon: o.icon ?? 'options', label: o.label, note: o.text, ...(o.choices ? { pick: o.choices } : { toggle: !!o.value }), get: () => this.option(id), set: (v: any) => this.setOption(id, v) })) }
  /** A row that stands upright: its name over what is chosen. */
  pill(r: Row) {
    const e = div(''), layer: Layer = { el: e, at: null }, all = r.toggle === undefined ? r.pick! : [{ id: true, label: this.word('on') }, { id: false, label: this.word('off') }]
    const list = new RowList(this, e, { rows: () => [{ ...r, icon: undefined, note: undefined, toggle: undefined, pick: all }], layer: () => layer }); list.sync(); const el = e.querySelector<HTMLElement>('.ui-row')!; el.classList.add('ui-pill'); (el as any)._sync = () => list.sync(false); return el
  }
  /** The game's own rows of the settings, and those of other parts of the engine, by the part of the page they stand in. */
  private mine() {
    const { g } = this, out = new Map<string, Row[]>(); let at = 'game'; const put = (r: Row) => { if (r.group !== undefined) { const low = r.group.toLowerCase(); at = (PAGES as readonly string[]).includes(low) ? low : r.group } out.set(at, [...out.get(at) ?? [], { ...r, group: undefined }]) }
    for (const r of rowsOf(g, this.more, 'shell.more')) { at = 'game'; put(r) } at = 'game'
    for (const r of this.o.settings) put(r.id !== undefined && !r.get && !r.run ? { ...r, get: () => this.option(r.id!), set: (v) => { this.setOption(r.id!, v); r.set?.(v, g) } } : r); return out
  }

  settings() {
    const { g, ui } = this, w = (k: Word) => this.word(k), P = g.settings, part = (k: 'volume' | 'music' | 'effects' | 'voices' | 'shake') => ({ slide: [1, 0, 1, 0.1] as [number, number, number, number], get: () => P[k], set: (v: number) => { P[k] = v } })
    // The input module knows what is worth changing for the device in use, and keeps it.
    const I = g.inputs, icons: Record<string, string> = { sensitivity: 'sensitivity', invert: 'invert', rumble: 'vibrate', touchSize: 'zoom', lefty: 'hand', assist: 'crosshair', signs: 'gamepad', light: 'lightbulb', triggers: 'gauge', motion: 'move' }
    const qualities: Word[] = ['auto', 'low', 'medium', 'high', 'ultra'], sizes: [number, Word][] = [[0.88, 'small'], [1, 'normal'], [1.2, 'large'], [1.4, 'huge']]
    const own: Record<typeof PAGES[number], () => (Row | false)[]> = {
      game: () => [...t.langs.length ? [{ icon: 'globe', label: w('language'), pick: t.langs, get: () => t.lang, set: (v: string) => ui.language(v) }] : [], ...this.rules()],
      sound: () => [{ icon: 'sound', label: w('all'), ...part('volume') }, (!!g.assets.names('music').length || !!g.config.music || !!(g as any).audio?.music?.used) && { icon: 'music', label: w('music'), ...part('music') }, { icon: 'bell', label: w('effects'), ...part('effects') }, !!g.assets.names('voice').length && { icon: 'chat', label: w('voices'), ...part('voices') }, { icon: 'text', label: w('captions'), toggle: g.render.lookName === 'horror', get: () => P.captions, set: (v) => { P.captions = v } }],
      controls: () => [...I.options().map((o): Row => ({ icon: icons[o.id] ?? 'gamepad', label: o.label, get: () => I.settings[o.id], set: (v) => { (P as any)[o.id] = v }, ...(o.choices ? { pick: o.choices } : o.min !== undefined ? { slide: [1, o.min, o.max!, o.step!] } : { toggle: false }), ...(o.id === 'motion' ? { format: (n: number) => n ? `${n}×` : w('off') } : {}) })), ...I.devices.extras.rows(g.player), !!I.actions.length && ui.nav.hand !== 'touch' && { icon: 'keyboard', label: w('keys'), run: () => this.rebind() }],
      picture: () => [{ icon: 'quality', label: w('quality'), pick: qualities.map((q) => ({ id: q, label: w(q) })), get: () => P.quality, set: (v) => { P.quality = v } }, { icon: 'sun', label: w('brightness'), slide: [0, -1, 1, 0.1], get: () => P.brightness, set: (v: number) => { P.brightness = v } }, g.render.gpu.card.glow && { icon: 'sun', label: 'HDR', toggle: true, get: () => P.hdr, set: (v) => { P.hdr = v } }, { icon: 'shake', label: w('shake'), ...part('shake') },
        { icon: 'text', label: w('text'), pick: sizes.map(([id, k]) => ({ id, label: w(k) })), get: () => P.textSize, set: (v) => { P.textSize = v } }, document.fullscreenEnabled && { icon: 'fullscreen', label: w('fullscreen'), toggle: false, get: () => !!document.fullscreenElement, set: (v) => { const p = v ? document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) : document.exitFullscreen?.(); p?.then(() => { if (v && g.config.orientation && g.config.orientation !== 'any') return (screen.orientation as any)?.lock?.(g.config.orientation) }).catch(() => { /* not allowed here */ }) } }],
    }
    const rows = (): Row[] => { const mine = this.mine(), built = (k: string): k is typeof PAGES[number] => (PAGES as readonly string[]).includes(k); return ['game', ...[...mine.keys()].filter((k) => !built(k)), 'sound', 'controls', 'picture'].flatMap((k) => { const list = [...built(k) ? own[k]().filter((r): r is Row => !!r) : [], ...mine.get(k) ?? []]; return list.map((r, i) => i ? r : { ...r, group: built(k) ? w(k) : k }) }) }
    return this.list({ title: () => w('settings'), cls: 'ui-settings', pages: [['', rows]] })
  }

  /** The languages of the game, each by its own name. */
  private get speaks() { return languageName(t.lang) } private tongues() { const all = t.langs; this.choices(this.word('language'), all, t.lang, (i) => this.ui.language(all[i].id)) }
  howto() {
    const { ui } = this, s = this.sheet(this.word('how'), '', { wide: true, cls: 'ui-howto' }); howto(this, s.body)()
    this.redo = { el: s.el, hand: ui.nav.hand, fn: () => { s.close(); this.howto() } }; return s
  }
  /** What to draw again when another device is picked up. */ private redo?: { el: HTMLElement; hand: string; fn: () => void }
  /** Lets the player change the buttons. The input module keeps and applies them. */
  private rebind() {
    const I = this.g.inputs; this.list({ title: () => this.word('keys'), pages: [['', () => [...I.actions.map((a): Row => ({ keys: a.name })), { icon: 'restart', label: this.word('reset'), run: () => I.resetBindings() }]]] })
  }

  credits() {
    const { g, ui } = this, M = g.assets.manifest, table: Record<string, any> = (M['data:credits'] as any)?.inline ?? (M['data:credits'] as any)?.sources ?? {}, used = new Set<string>(); for (const m of Object.values(M)) for (const s of [m?.src ?? []].flat() /* a scanned thing may come from several places */) if (s && s !== 'this game') used.add(String(s))
    const own = [this.o.credits ?? []].flat().map((t: any) => typeof t === 'object' && t ? Object.values(t).flat().join(' · ') : String(t)), nice = (id: string) => String(id).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    const packs = [...used].sort().map((id) => { const s = table[id]; return `<p><b>${esc(s?.name ?? nice(id))}</b>${s?.author ? ` · ${esc(s.author)}` : ''}${s?.licence ? ` · ${esc(s.licence)}` : ''}</p>` })
    const by = iconAuthors(g).filter((a) => a !== 'geco'), drawn = by.filter((a) => a !== 'phosphor').map(nice)
    if (drawn.length) packs.push(`<p><b>${esc(this.word('icons'))}</b> · ${esc(drawn.join(', '))} · game-icons.net · CC BY 3.0</p>`); if (by.includes('phosphor')) packs.push('<p><b>Phosphor Icons</b> · MIT</p>')
    return this.sheet(this.word('credits'), `<div class="ui-credits"><p><b>${esc(g.config.title)}</b></p>${own.map((t) => `<p>${ui.rich(t)}</p>`).join('')}${packs.length ? `<h3>${esc(this.word('packs'))}</h3>${packs.join('')}` : ''}<h3>${esc(this.word('made'))}</h3><p>geco56 · three.js · MIT</p><p>Rapier · Apache 2.0</p></div>`)
  }

  // ---- pause ----
  /** What the pause menu offers. */
  private offers(): Row[] {
    const { g } = this, w = (k: Word) => this.word(k), all: (Row & { order: number })[] = [
      { id: 'resume', label: w('resume'), icon: 'play', main: true, order: 0, run: () => this.resume() }, { id: 'how', label: w('how'), icon: 'help', order: 30, run: () => { this.howto() } }, { id: 'settings', label: w('settings'), icon: 'gear', order: 40, run: () => { this.settings() } }, ...this.o.pause.map((r) => ({ ...r, order: kindOf(r) === 'words' ? -1 : 20 })), ...this.halts.flatMap(({ order, ...r }) => rowsOf(g, [r], 'shell.halts').map((x) => ({ ...x, order }))),
    ]
    if (this.hosted) return all.filter((r) => kindOf(r) === 'words' || r.id === 'resume' || r.id === 'how' || r.id === 'settings').sort((a, b) => a.order - b.order)
    if (!this.online) all.push({ id: 'restart', label: this.o.words?.restart ? w('restart') : this.dawn?.label ?? w('restart'), icon: 'restart', order: 10, run: () => this.sure('restart', () => this.dawn ? this.dawn.run() : g.challenge ? g.challenges.start(g.challenge.id) : this.go(g.sceneName, g.sceneParams)) }); if (this.hasTitle) all.push({ id: 'quit', label: w('quit'), icon: 'exit', order: 90, run: () => this.online ? this.quit() : this.sure('quit', () => this.quit()) })
    return all.sort((a, b) => a.order - b.order)
  }
  /** Somebody asks for a pause. Everybody who listens hears who it was; without the engine's menus that is all. why: 'gone', the controller of that player is not there any more. */
  pause(by?: Player, why?: string) {
    const { g, ui } = this, who = by ?? g.player; if (g.attract?.now) return; if (g.config.menu === false) { if (!this.telling) { this.telling = true; g.emit('pause', who); this.telling = false } return } if (this.paused || g.demo || g.over || this.leaving || this.hosted && why === 'gone') return
    const goes = this.online || this.hosted; if (!goes) this.free = ui.hold()
    const el = div('ui-screen ui-pausescreen', '<div class="ui-veil"></div>'), title = div('ui-headline'), say = div('ui-txt', '', 'p'), stack = div('ui-stack'); el.dataset.layer = ''; el.append(title, stack); ui.sound('ui_back'); ui.el.insertBefore(el, this.wiper)
    if (why === 'gone') { say.textContent = `${g.players.filter((p) => p.local && !p.bot).length > 1 ? `${who.name}: ` : ''}${this.word('gone')}`; el.insertBefore(say, stack) } const back = g.on('controller', (here: boolean) => { if (here) say.remove() })
    const layer: Layer = { el, at: null, own: true, back: () => this.resume(), press: (m, _from, _p, again) => { if (m === 'start') { this.resume(); return true } const d = m === 'up' ? -1 : m === 'down' ? 1 : 0; return !!d && list.move(d, !!again) }, frame: (dt) => list.frame(dt), wake: () => list.sync(), redraw: () => { fit(); list.anew() } }
    const list = new RowList(this, stack, { rows: () => this.offers(), layer: () => layer, buttons: true }), fit = () => { title.innerHTML = ''; title.appendChild(this.letters(this.word(goes ? 'goeson' : 'paused'), Math.min(ui.w * 0.7, 460 * ui.u), Math.min(ui.h * 0.2, 96 * ui.u), { rows: goes ? 2 : 1, align: 'center', arc: 0 }).el); list.lay() }
    list.sync(); const undo = ui.onFit(fit); layer.undo = () => { undo(); back() }; this.paused = { el, layer, list }; ui.nav.open(layer, list.lights[0]); this.hints(); g.emit('pause', who)
  }
  /** A game hears that somebody asked for a pause, and may call g.pause() itself. */ private telling = false
  /** @internal the pause menu, while it is open */ get pausing() { return this.paused }
  /** Seconds played before this scene, and what the save was when the round began. */ private past = 0; private stock = ''
  private get goods() { return JSON.stringify(Object.entries(this.kept).filter(([k]) => k[0] !== '$')) }
  /** Asks before a round that has gone on for a while is thrown away, and says what is lost. */
  private sure(what: 'restart' | 'quit', go: () => void) {
    const { g, ui } = this, played = g.time + (what === 'quit' ? this.past : 0); if (g.over || (this.keeps ? what === 'quit' : played < 30)) { go(); return }
    const n = Math.max(1, Math.round(played / 60)), text = this.dawn && !this.o.words?.sure ? this.dawn.text : this.word('sure', { count: n, n }), own = this.o.words?.[what] ?? (what === 'restart' && this.dawn?.label), s = this.sheet(own ? `${shown(own)}?` : what === 'quit' ? t`Quit to title?` : t`Restart?`, `<p>${ui.rich(text)}${this.goods !== this.stock && !g.challenge ? ` ${ui.rich(this.word('saved'))}` : ''}</p>`, { cls: 'ui-sure' }), foot = div('', '', 'footer')
    const stay = this.button(this.word('keep'), 'play', () => this.resume(), 'ui-lead'); foot.append(this.button(own ? shown(own) : this.word(what), what === 'quit' ? 'exit' : 'restart', go), stay); s.el.querySelector('.ui-panel')!.appendChild(foot); ui.nav.focus(stay, true)
  }
  private free?: () => void
  resume() {
    const p = this.paused, { ui, g } = this; if (!p) return; for (const l of [...ui.nav.layers].reverse()) { if (l === p.layer) break; if (l.own) (l.drop ?? l.back)?.() }
    this.paused = undefined; ui.nav.close(p.layer); p.el.classList.add('ui-out'); ui.later(0.16, () => p.el.remove()); this.free?.(); this.free = undefined; if (!ui.holds.size && !ui.busy /* else a menu of the game's own was open before, and is again */) g.paused = false; g.emit('unpause')
  }
  /** Leaves the round for the title. */
  quit() { this.g.emit('quit'); this.go(this.hasTitle ? 'title' : 'play') }
  /** @internal */ get hasTitle() { return !!this.g.sceneTable().title }

  // ---- winning and losing ----
  end(won: boolean, o: EndOptions) {
    const { g, ui } = this; if (g.over || g.demo || g.challenges?.ends(won, o)) return // a challenge has an end of its own
    if (o.best) o = { ...o, best: Object.fromEntries(Object.entries(o.best).map(([k, v]) => [sourceOf(k), v])) } // the names in which they are kept
    for (const [name, value] of Object.entries(o.best ?? {})) if (typeof value !== 'number' || !Number.isFinite(value)) fail(`g.${won ? 'win' : 'lose'}({ best }): ${name} is ${JSON.stringify(value)}, which is not a number.`, 'Give times in seconds: best: { Time: g.time }.')
    this.old(undefined, true); g.over = true; g.won = won; g.emit(won ? 'win' : 'lose', o); for (const p of g.players) if (won && p.entity) p.entity.safe = 1e9; if (g.attract?.now) return // a clip keeps nothing and shows no panel: it ends a moment later
    // Who has turned numbers or cheated sees what came of it, but nothing of that is a record.
    this.counts = !g.dev.touched; const { level, mode } = this.run, id = level && this.name(level, mode); if (won && id && this.counts) { const was = g.save.$won?.[id]?.stars ?? 0; g.save.$won = { ...g.save.$won, [id]: { stars: Math.max(was, o.stars ?? 0) } } }
    this.keep(won, o.best ?? {})
    const down = won ? undefined : fallen(g); if (down?.by?.name && o.by === undefined) o = { ...o, by: down.by as { name?: string } }; let left = o.delay ?? (down ? 2.6 : 1.2), comes = true; const show = () => { comes = false; due.cancel(); if (o.done) guard(`g.${won ? 'win' : 'lose'}({ done })`, () => o.done!({ won, records: this.marks.map((m) => ({ name: shown(m.name), value: m.value, best: m.now, fresh: m.fresh })) })); else this.showEnd(won, o) }, due = g.after(left, show)
    // A game may have stopped its time for good by now: then it is the clock on the wall that counts.
    this.fx.push((dt) => { if (comes && (g.paused ? !ui.holds.size : !g.speed) && (left -= dt) <= 0) show(); return comes })
  }
  /** Under which name the records of what is being played are kept. */
  private get place() { const { level, mode } = this.run; return level ? this.name(level, mode) : mode ? `mode:${mode.id}` : 'game' }
  /** Does what this round achieved count? */ private counts = true
  /** What this round did to the records: by name, the value, the record before it, and whether that was beaten. */ private marks: { name: string; value: number; was?: number; now: number; fresh: boolean }[] = []
  private keep(won: boolean, best: Record<string, number>) {
    const S = this.g.save, at = this.place, all = { ...S.$best?.[at] }, lost = new Set<string>(S.$lost?.[at]); this.marks = []
    for (const [name, value] of Object.entries(best)) {
      // How long somebody lasted and how fast somebody won are not the same record: the first win replaces what defeats have left, and no defeat replaces a win.
      const quick = lessIsBetter(name), was = won && quick && lost.has(name) ? undefined : all[name] as number | undefined
      const fresh = this.counts && (was === undefined || (won ? (quick ? value < was : value > was) : value > was && (!quick || lost.has(name))))
      if (fresh) { all[name] = value; if (won) lost.delete(name); else lost.add(name) } this.marks.push({ name, value, was, now: all[name] ?? value, fresh: fresh && was !== undefined })
    }
    if (this.marks.length && this.counts) { S.$best = { ...S.$best, [at]: all }; S.$lost = { ...S.$lost, [at]: [...lost] } }
  }
  /** A record of what is being played, or of a level or mode by id. */
  best(name: string, of?: string | number): number | undefined {
    name = sourceOf(name); const all = this.kept.$best ?? {}; if (of === undefined) return all[this.place]?.[name]; const { modes, levels } = this.o, known = [...modes.flatMap((m) => [m.id, ...(m.levels || []).map((l) => this.name(l, m))]), ...levels.map((l) => String(l.id))]
    if (!known.includes(String(of))) fail(`g.best('${name}', '${of}'): there is no level or mode with that id.`, known.length ? suggest(String(of), known) : "Without levels and modes ask for g.best('Time')."); return (all[String(of)] ?? all[`mode:${of}`])?.[name]
  }
  private bestOf(at: string) { const all = Object.entries(this.kept.$best?.[at] ?? {}); return all.map(([k, v]) => `${all.length > 1 && !TIME.test(k) ? `${shown(k)} ` : ''}${amount(k, v as number)}`).join(' · ') }
  /** What a card says about records: rows where the game gave some of its own, else one line. */
  private told(facts: Facts | undefined, at: string): { best?: string; facts?: [string, string][] } {
    if (!facts) return { best: this.bestOf(at) }
    const own = Object.entries(facts).map(([k, v]) => [sourceOf(k), typeof v === 'function' ? this.live(v as any) : v] as [string, string | number | undefined]), clocks = own.some(([, v]) => /^\d+:\d\d/.test(String(v))), all = Object.entries(this.kept.$best?.[at] ?? {}) as [string, number][]
    const say = (k: string, v: number) => clocks && TIME.test(k) ? clock(v, true) : amount(k, v), rows = own.map(([k, v]): [string, string | undefined] => [k, typeof v === 'number' ? say(k, v) : v]), fresh: [string, string][] = []
    all.forEach(([k, v], i) => { const row = rows.find((r) => r[0].toLowerCase() === k.toLowerCase()) ?? (i ? undefined : rows.find((r) => /^best\b/i.test(r[0]))); if (row) row[1] = say(k, v); else fresh.push([all.length > 1 ? k : this.word('best'), say(k, v)]) })
    return { facts: [...fresh, ...rows].filter((r): r is [string, string] => r[1] !== undefined && r[1] !== '') }
  }
  /** @internal own: what a challenge shows in place of figures and buttons. */
  showEnd(won: boolean, o: EndOptions, own?: { body: HTMLElement; buttons: HTMLElement[]; sound: string; back?: () => void; press?: Layer['press'] }) {
    const { g, ui } = this, mood: Mood = o.mood ?? (ui.grave ? 'bleak' : 'proud'), slow = mood !== 'proud' && (won || ui.grave || !!o.mood), beside = g.render.rigs.length === 1 && !slow, el = div(`ui-screen ui-end ${won ? 'ui-won' : 'ui-lost'} ${slow ? `ui-slow ui-${mood} ${won ? '' : 'ui-quick'}` : ''} ${beside ? 'ui-beside' : ''} ${o.scores?.length ? 'ui-many' : ''}`, '<div class="ui-veil"></div>'), res = div('ui-res'), t = ui.current; el.dataset.layer = ''; this.covers = true; if (slow) { for (const s of TOLL[mood as 'bleak' | 'calm']) ui.sound(s as any, { volume: won ? 0.5 : 0.4 }) } else ui.sound(own?.sound ?? (won ? 'win' : 'lose'))
    if (won && !slow && !ui.grave && o.stars !== 0) { this.burst = new Confetti(t.party, ui.themeName === 'pixel'); el.appendChild(this.burst.el) }
    const head = div('ui-headline'); res.appendChild(head); let table: ReturnType<Ui['standings']['list']> | undefined
    if (o.stars !== undefined && !(slow && ui.grave)) { const n = clamp(Math.round(o.stars), 0, 3), s = div('ui-stars', `<div class="ui-s">${ui.icon('star')}</div>`.repeat(3)); res.appendChild(s); for (let i = 0; i < n; i++) ui.later(0.45 + i * 0.3, () => { s.children[i].appendChild(div('ui-y', ui.icon('star'))); ui.sound('coin', { pitch: 1 + i * 0.14 }) }) }
    const by = typeof o.by === 'string' ? o.by : o.by?.name; if (by) res.appendChild(div('ui-txt', `<b>${esc(this.word('by', { who: by }))}</b>`, 'p'))
    if (o.text) res.appendChild(div('ui-txt', ui.rich(o.text), 'p')); if (o.tip) res.appendChild(div('ui-txt', `<i>${ui.rich(o.tip)}</i>`, 'p'))
    if (o.scores?.length) { const list = div(''); table = ui.standings.list(list, o.scores, won ? 'g.win' : 'g.lose'); res.appendChild(list) }
    if (own) res.appendChild(own.body); const stats = Object.entries(o.stats ?? {}); if (!own && (stats.length || this.marks.length)) { const box = div('ui-stats'), tally = new Tally(ui, 0.35 + (o.stars ? 0.45 + o.stars * 0.3 : 0)); res.appendChild(box); this.fx.push((dt) => { tally.frame(dt); return !tally.done }); for (const m of this.marks) box.appendChild(div(`ui-stat ui-best ${m.fresh ? 'ui-fresh' : ''}`, `<b>${esc(amount(m.name, m.value))}</b><span>${esc(m.name)}</span><i>${m.fresh ? `${ui.icon('star')}${esc(this.word('record'))}` : m.was === undefined ? '' : esc(this.record(amount(m.name, m.now)))}</i>`)); if (this.marks.some((m) => m.fresh)) ui.later(0.9, () => ui.sound('ui_ok'))
      for (const [k, v] of stats) if (!this.marks.some((m) => m.name === sourceOf(k))) { const s = div('ui-stat', `<b></b><span>${ui.rich(k)}</span>`); box.appendChild(s); tally.add(s, s.firstElementChild as HTMLElement, v) } }
    if (!this.counts && !own) res.appendChild(div('ui-txt ui-uncounted', esc(g.dev.uncounted), 'p'))
    const at = this.run.level ? this.run.list.indexOf(this.run.level) : -1, after = at >= 0 ? this.run.list[at + 1] : undefined, nx = o.next === false ? undefined : o.next ?? (won && after ? { label: undefined } : undefined), btns = div('ui-btns')
    if (nx) btns.appendChild(this.button(nx.label ?? this.word('next'), 'next', () => { if (o.next) this.go(nx.scene ?? g.sceneName, nx.params ?? g.sceneParams); else this.start(this.run.mode, after!, this.run.list) }, 'ui-lead'))
    const point = won || own ? undefined : pointName(g), again = this.button(this.word(won ? 'again' : 'retry'), 'restart', () => point === undefined ? this.go(g.sceneName, g.sceneParams) : resume(g), nx ? '' : 'ui-lead'); if (point) again.querySelector('.ui-bt')!.appendChild(div('', esc(point), 'small')); if (own) btns.replaceChildren(...own.buttons); else btns.append(again, ...(this.hasTitle ? [this.button(this.word('menu'), 'home', () => this.quit())] : [])); res.appendChild(btns); el.appendChild(res); ui.put(el)
    // On a wide screen it stands beside the picture, on an upright one below it: who won stays in view.
    // What is too high for the screen gets its figures in one line, a smaller headline and smaller stars, in this order: the buttons stay on the screen.
    const undo = ui.onFit(() => {
      const side = beside && !ui.tall, W = side ? res.clientWidth : ui.w * (ui.tall ? 0.9 : 0.8), over = () => btns.offsetTop + btns.offsetHeight > res.clientHeight + 1
      const title = (k: number) => { head.innerHTML = ''; head.appendChild(this.letters(o.title ?? this.word(slow && won ? 'theend' : won ? 'won' : 'lost'), Math.min(W, 760 * ui.u), Math.min(ui.h * (slow ? 0.13 : ui.short ? 0.2 : ui.tall ? 0.16 : 0.24), (slow ? 96 : 170) * ui.u) * k, { rows: 2, align: 'center' }).el) }
      res.classList.remove('ui-crowd', 'ui-snug'); title(1); if (table && !table.fit(true)) { res.classList.add('ui-crowd'); table.fit() }
      if (over()) res.classList.add('ui-snug'); if (over()) title(0.8); if (over()) { res.classList.add('ui-crowd'); table?.fit() } if (over()) title(0.6)
    }); table?.slide(); if (beside) this.aside = 0
    // Whoever is still hammering the attack button must not leave by accident.
    const layer: Layer = { el, at: null, calm: slow && won ? 3.6 : own ? 0.45 : 0.7, back: own?.back, press: (m, ...x) => !!table?.scroll(m) || own?.press?.(m, ...x) }; this.fx.push((dt) => (layer.calm! -= dt) > 0); (layer as any).undo = undo
    ui.nav.open(layer); this.ends = { el, layer }; ui.gate(); this.hints()
  }
  private ends?: { el: HTMLElement; layer: Layer }
  /** @internal the end was not the end: the same round goes on */
  back() { const { ui, g } = this; if (this.ends) { (this.ends.layer as any).undo?.(); ui.nav.close(this.ends.layer); this.ends.el.remove(); this.ends = undefined } this.burst = undefined; this.covers = false; this.aside = -1; for (const r of g.render.rigs) r.three.clearViewOffset(); ui.gate() }
  /** How far the picture has made room for the panel at the end, 0 to 1. */ private aside = -1
  /** The same for a sheet at a side: -1 it stands on the left, 1 on the right. */ private lent?: { k: number; to: number }
  private lean(to: number) { if (to || this.lent) this.lent = { k: this.lent?.k ?? 0, to } }

  // ---- between scenes ----
  /** Keeps the last picture on the screen while a scene is built, and lets it go. */
  wipe(way: 'in' | 'out', seconds: number, card?: CardOptions) {
    if (way === 'in') this.g.root.classList.remove('ui-going')
    const { ui, g } = this, tips = g.config.loading?.tips ?? [], T = ui.current, words = `${card?.title ?? ''} ${card?.text ?? ''}`.split(/\s+/).length
    curtain(this.wiper, way, seconds, { kind: T.wipe, shade: T.shade, accent: 'var(--g-accent)', card: card && this.cardOf(card), stay: card?.seconds ?? 0.8 + words * 0.22, tip: !card?.text && tips.length && !g.net?.session?.on ? ui.rich(tips[Math.floor(Math.random() * tips.length)]) : undefined, below: this.swift ? ui.el : undefined }, () => g.render.still(this.swift), (s, fn) => ui.later(s, fn))
    const pic = way === 'out' && card?.picture && !/^\s*</.test(card.picture) ? this.wiper.querySelector<HTMLElement>('.geco-pic') : null; if (pic) this.ui.studio.picture(pic, card!.picture!)
  }
  private cardOf(o: CardOptions) { return `${o.picture ? `<div class="geco-pic">${/^\s*</.test(o.picture) ? o.picture : ''}</div>` : ''}${o.title ? `<h2>${esc(o.title)}</h2>` : ''}${o.text ? `<p>${this.ui.rich(o.text)}</p>` : ''}` }
  /** @internal */ sceneStart() { this.leaving = false; this.g.demo = false; this.covers = false; if (this.g.sceneName !== 'title' || this.g.config.scenes?.title) this.fill(false) }
  /** @internal */ sceneReady() { this.turned?.remove(); this.turned = undefined; this.checkTurn() /* it holds this scene as well */; this.ui.gate(); if (!this.past) this.stock = this.goods }
  /** @internal takes every screen of the old scene away */
  sceneEnd() {
    // Going on into another scene of the same round adds up; a menu that led here, or the end of a round, starts afresh.
    const ui = this.ui, { g } = this; this.past = this.leaving || g.demo || g.over ? 0 : this.past + g.time; { const E = this.errand; this.errand = undefined; E?.back() } this.unshield?.(); this.unfit?.(); this.unfit = undefined; ui.nav.clear(); this.lent = undefined
    for (const s of [...ui.el.querySelectorAll('.ui-screen,.ui-talk')]) s.remove()
    this.home = this.homeLayer = undefined; this.motes = undefined; this.burst = undefined; this.paused = undefined; this.ends = undefined; this.aside = -1; this.fx = []; this.redo = undefined; for (const r of this.g.render.rigs) r.three.clearViewOffset(); this.eye = undefined; ui.gate()
  }
  /** @internal The words of the title step back while something lies over them, and screens of the game's own lie below ours that came after them. */
  under() {
    const { layers } = this.ui.nav, h = this.homeLayer; this.home?.classList.toggle('ui-under', !!h && layers.includes(h) && layers.at(-1) !== h)
    layers.forEach((l, i) => { if (l.any) l.el.classList.toggle('ui-below', layers.slice(i + 1).some((x) => !x.any)) })
  }
  /** @internal Writes every open screen anew, in the words of now. */
  redraw() { for (const l of [...this.ui.nav.layers]) l.redraw?.(); this.repaint(); this.hints() }
  /** Builds the title anew, below what lies over it. */
  repaint() {
    const { nav, el } = this.ui, was = this.homeLayer, i = was ? nav.layers.indexOf(was) : -1; if (!was || i < 0 || !this.home?.isConnected) return
    const next = this.home.nextSibling, lit = was.at?.dataset.id; this.unfit?.(); nav.layers.splice(i, 1); was.stop?.(); this.showHome(lit); const now = this.homeLayer!, over = nav.layers.length - 1 > i; if (!over) return
    nav.layers.splice(nav.layers.indexOf(now), 1); nav.layers.splice(i, 0, now); el.insertBefore(this.home!, next); nav.top!.at?.focus({ preventScroll: true }); this.under(); this.hints()
  }

  // ---- hints and turning the phone ----
  hints() {
    const ui = this.ui, l = ui.nav?.top, h = ui.nav?.hand; if (!l || l.loose || l.player || h === 'touch' || h === 'mouse' || !l.el.classList.contains('ui-screen')) { this.hint.remove(); return }
    const at = l.at as any, says: [string, Word][] = at?._adjust ? [['$turn', 'change']] : at || l.el.querySelector('[data-f]') ? [['$ok', 'select']] : []; if (at?.classList.contains('ui-changed')) says.push(['$undo', 'undo']); if (l.back) says.push(['$back', 'back'])
    this.hint.innerHTML = l.hints ? l.hints().map(([k, x]) => `<span>${ui.glyph(k)} ${esc(x)}</span>`).join('') : says.map(([k, x]) => `<span>${ui.glyph(k)} ${esc(this.word(x))}</span>`).join(''); const head = l.el.matches('.ui-at-left,.ui-at-right') ? null : l.el.querySelector(':scope>.ui-panel>header'), into = head ?? l.el; if (this.hint.parentElement !== into) if (head) head.insertBefore(this.hint, head.querySelector('.ui-x')); else into.appendChild(this.hint)
    const r = this.redo; if (r && r.hand !== h) { this.redo = undefined; if (r.el === l.el) r.fn() }
  }
  /** @internal */ checkTurn() {
    const want = this.g.config.orientation ?? 'any', ui = this.ui, wrong = ui.touch && Math.min(ui.w, ui.h) < 560 && ((want === 'landscape' && ui.h > ui.w) || (want === 'portrait' && ui.w > ui.h))
    if (wrong === !!this.turned) return; this.halt?.(); this.halt = undefined
    if (wrong) { this.turned = div('ui-turn', `${ui.icon('phone')}<div>${esc(this.word('turn'))}</div>`); ui.el.appendChild(this.turned); if (!this.online && !this.hosted && !this.g.tool.hold) this.halt = ui.hold() /* nobody sees what goes on behind it */ } else { this.turned!.remove(); this.turned = undefined }
  }

  /** @internal */ frame(dt: number) {
    const { ui, g } = this; this.stepping = false; const fx = this.fx; this.fx = []; this.fx = fx.filter((f) => f(dt)).concat(this.fx) /* one may begin another */; if (this.errand) void this.done(this.errand)
    if (this.lent && g.render.rigs.length === 1 && !g.demo) { const L = this.lent, r = g.render.rigs[0].three as PerspectiveCamera; L.k = damp(L.k, L.to, 5, dt); if (!L.to && Math.abs(L.k) < 0.01) { this.lent = undefined; r.clearViewOffset() } else r.setViewOffset(ui.w, ui.h, ui.tall ? 0 : 0.17 * ui.w * L.k, ui.tall ? 0.2 * ui.h * Math.abs(L.k) : 0, ui.w, ui.h) }
    if (g.demo && !g._bare && g.render.rigs[0]) { this.aim(g.render.rigs[0].three as PerspectiveCamera, dt); for (const p of g.players) if (p.entity) p.entity.safe = 1 }
    if (this.aside >= 0 && g.render.rigs.length === 1) { this.aside = damp(this.aside, 1, 3.2, dt); const k = this.aside, r = g.render.rigs[0].three as PerspectiveCamera; r.setViewOffset(ui.w, ui.h, ui.tall ? 0 : 0.21 * ui.w * k, ui.tall ? 0.2 * ui.h * k : 0, ui.w, ui.h) }
    if (this.home) this.motes?.frame(dt, ui.w, ui.h, ui.u)
    if (this.burst && !this.burst.frame(dt, ui.w, ui.h, ui.u)) { this.burst.el.remove(); this.burst = undefined }
  }
}
/** Records where less is better. */ const LESS = /time|lap|moves?\b|turns?\b|steps?\b|strokes?|tries|falls|deaths?/i, MORE = /left|remain|bonus|surviv/i, TIME = /time|lap/i
export const lessIsBetter = (name: string) => LESS.test(name) && !MORE.test(name)
/** 24.6 s, 1:23.4 or 1,200. */
const amount = (name: string, v: number) => TIME.test(name) ? v < 60 ? t`${t.num(v, 1)} s` /* seconds */ : clock(v, true) : t.num(Math.round(v * 10) / 10)
const _at = new Vector3(), _dir = new Vector3()
