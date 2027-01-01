// Everything drawn over the picture: title, pause, settings, menus, dialogue and the head-up display, in fourteen themes.
import { playerSettings, type PlayerSettings } from './settings'
import type { CardOptions } from '../core/loading'
import { GRAVE } from './grave'
import { Captions } from './captions'
import type { Game, Plugin, SceneFn } from '../game'
import { Entity } from '../core/entity'
import { Player } from '../input/input'
import type { Offer } from '../input/touch'
import { check, fail, guard, pickNamed, warn } from '../core/errors'
import { clamp } from '../core/math'
import type { HowtoCardOptions } from './howto'
import { hasIcon, iconSvg } from './icons'
import { Hud } from './hud'
import { MenuBox, type MenuOptions, type ShopOptions } from './menu'
import { MenuNav, type Layer } from './nav'
import { meet, RANK, Room, together, wide, type Box } from './room'
import type { OpenSheet, SheetOptions } from './rows'
import { screen, type OpenScreen, type ScreenOptions } from './screen'
import type { SeatsOptions } from './seats'
import { Shell, tidy, type EndOptions, type ShellOptions } from './shell'
import { Standings } from './standings'
import { Studio } from './studio'
import type { PictureOptions } from './stills'
import type { CreatureLookOptions } from '../char/creature-kinds'
import type { Sculpture } from '../render/sculpt'
import type { Object3D } from 'three'
import { stylesheet } from './style'
import { Swipes } from './swipe'
import { report, type ReportOptions } from './tally'
import { Talk, type SayOptions, type SpeakOptions, type AskOptions } from './talk'
import { fillFourth, fourthOf } from './fourth'
import { THEMES, bright, dark, fadeTo, light, onPaper, type Theme, type ThemeName } from './themes'
import { contrast, hex, legible, recolour, rgbOf } from './tint'
import { change, givenLines, shown, t, told } from './lines'
import { directed, restyle } from './mirror'
import { TRIALS, tongue } from '../core/tongue'

export { Hud } from './hud'
export type { HudAnchor, HudBarOptions, HudCountOptions, HudTextOptions, HudTimerOptions, HudToastOptions, HudHealthOptions, HudMarkerOptions, HudMinimapOptions, HudPopupOptions, HudSlotsOptions, HudHtmlOptions, HudCrosshairOptions, HudHintOptions, HudWarningOptions, HudGoalOptions, HudBannerOptions, SlotOptions, Crosshair } from './hud'
export type { MenuOptions, MenuItemOptions, ShopOptions } from './menu'
export type { OpenSheet, RowOptions, Rows, SheetOptions } from './rows'
export type { OpenScreen, ScreenOptions } from './screen'
export type { SeatsOptions } from './seats'
export type { OverOptions } from './nav'
export type { StandingOptions } from './standings'
export type { ReportOptions, ReportRowOptions } from './tally'
export type { ChoiceOptions, EndOptions, EndResult, LevelOptions, ModeOptions, PickOptions, SettingOptions, ShellOptions, TitleItem, TitleItemOptions } from './shell'
export type { HowtoCardOptions } from './howto'
export type { SayOptions, SpeakOptions, AskOptions } from './talk'
export type { ThemeName } from './themes'
export { iconSvg } from './icons'

/** Your own colours and fonts on top of a theme. */
export interface ThemeOptions {
  /** The theme to start from. Default: the one that suits the look. */
  base?: ThemeName
  /** The one strong colour: focus, main button, highlights. #rrggbb */
  accent?: string
  /** Text on the accent colour. */
  accentInk?: string
  /** Text on panels. */
  ink?: string
  /** Panels. */
  paper?: string
  good?: string
  warn?: string
  bad?: string
  /** Text right over the picture. */
  hud?: string
  /** Library font for text: './geco find font'. */
  font?: string
  /** Library font for titles. */
  title?: string
  /** Corner radius in interface units. */
  round?: number
  /** Extra CSS, added last. In it, 12u means 12 interface units. */
  css?: string
}

declare module '../game' {
  interface GameConfig {
    /** The title with modes, levels and choices, and your own rows in the settings and the pause menu. false: none of it; Escape, P, Start and a phone's back button are yours, and g.on('pause', (player) => …) tells who asked. */
    menu?: ShellOptions | false
    /** False: the world goes on while somebody reads, answers or listens. Default: for one person it waits (for a talk only while something is after them); with several or online it goes on, nobody is hurt over a question, and the first blow puts a paper away. One call: { live: true }. */
    waits?: boolean
    /** Interface theme, or changes to it. Default: the one that suits the look. */
    theme?: ThemeName | ThemeOptions
    /** Asks phone players to turn their phone this way. Default 'any'. */
    orientation?: 'any' | 'landscape' | 'portrait'
  }
  interface Game {
    /** The interface: themes, panels, title entries. */
    ui: Ui
    /**
     * A picture of a model, a prop, a person or a creature, for cards, bags and tickets, as the src of an image: `<img src="${g.picture(soup)}">`. Nothing is behind it, it is cut to what is seen, and taken once.
     * With a name texts show it like an icon: g.picture(soup, { name: 'soup' }), then g.hud.toast('One more :soup:').
     */
    picture(of: Sculpture | Entity | (() => Object3D | Entity | Sculpture) | CreatureLookOptions | string, o?: PictureOptions): string
    /** Health bars, counters, goals, markers: everything shown while playing. With split screen this one covers the whole display; each player also has player.hud. */
    hud: Hud
    /** True while the play scene runs as the moving backdrop of the title screen: nobody is playing. */
    demo: boolean
    /** The player's choice for one of menu.options, or for a row of menu.settings that has an id. */
    option(id: string): any
    /** What players set for themselves on the settings page: g.settings.volume, .quality, .shake … Read it, or write it from a menu of your own: it takes effect at once and is kept. g.on('setting', (name, value) => …) hears of every change. */
    readonly settings: PlayerSettings
    /** The round is won: shows the winning panel with stars, stats and what comes next; with done your own end screen instead of the panel. */
    win(o?: EndOptions): void
    /** The round is lost: shows the losing panel with another try. */
    lose(o?: EndOptions): void
    /** The record kept by g.win({ best }) or g.lose({ best }): g.best('Time') of what is being played, g.best('Time', 'level_2') of another level or mode ('endless/2' for a level that belongs to a mode). */
    best(name: string, of?: string | number): number | undefined
    /** Opens the pause menu. Escape, P, Start and the touch button do this by themselves. g.on('pause', (player) => …) hears who asked, g.on('unpause', () => …) when it goes on. */
    pause(player?: Player): void
    /** Closes the pause menu and goes on. */
    resume(): void
    /** Lets the player choose: shops, upgrades, characters. Gives the id chosen, or null if they went back. */
    menu(o: MenuOptions): Promise<string | null>
    /** A wardrobe, or a shop for things one keeps: from one list, with turning previews. What is bought and what is in use stay in g.save: g.shop({ keep: 'coat', money: 'gems', items: [{ id: 'red', model: 'fox' }, { id: 'gold', model: () => coat('gold'), cost: 20 }] }), then read g.save.coat. Gives what is in use when they leave. */
    shop(o: ShopOptions): Promise<string>
    /** The end of a day, a wave, a race: rows that count up one by one, over the scene. await g.report({ title: 'Day 3', rows: [{ icon: 'carrot', label: 'Harvested', value: 12, kind: 'good' }], next: 'Good morning' }). With back: 'Get up' there is a second button, and it gives false if they took that. */
    report(o: ReportOptions): Promise<boolean>
    /** Someone speaks. Await it to go on when the player has read it. Pass '' as who for a narrator. */
    say(who: Entity | string, text: string, o?: SayOptions): Promise<void>
    /** Someone speaks, and nothing is shown: announcers, a radio, shouts in a fight. From their place if they are in the world; voices from elsewhere take turns. Await it to go on when it has been said. */
    speak(who: Entity | string, text: string, o?: SpeakOptions): Promise<void>
    /** Asks a question. Gives the number of the answer, from 0. */
    ask(question: string, answers: string[], o?: AskOptions): Promise<number>
  }
}
declare module '../input/input' { interface Player { /** This player's own health, counters and markers, in their part of the screen. */ hud: Hud } }

export const div = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e }
/** The class for a word that comes from elsewhere: 'good' is ui-good. Every class of the engine begins with ui- or geco-, so that no rule of ours or of a game's hits the other's elements. */
export const cls = (word?: string | false) => word ? `ui-${word}` : ''
/** A text as HTML, in the player's language: every text of the interface goes through here. */
export const esc = (s: any) => shown(String(s ?? '')).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export class Ui {
  /** The element everything of the interface is in. Style it, or add your own to it: that goes with the scene. */
  readonly el: HTMLDivElement
  /** Goes through menus with every device. g.ui.nav.over(el) does so with HTML of your own. */ readonly nav: MenuNav; readonly shell: Shell; readonly talk: Talk; readonly boxes: MenuBox; readonly studio: Studio; /** @internal */ readonly swipes: Swipes; /** @internal */ readonly standings = new Standings(this)
  /** The theme in use, with its colours. */
  current!: Theme; themeName: ThemeName = 'clean'
  /** One interface unit in pixels, and the size of the display in units. */
  u = 1; w = 1280; h = 720; /** @internal pixels at the top that something above all else has: the developer's strip */ inset = 0
  readonly touch: boolean
  /** Longer than wide; little height, as a phone on its side; a phone, held either way. */
  tall = false; short = false; phone = false
  /** The heads-up displays of this scene: the shared one first. */
  huds: Hud[] = []; /** @internal a race or a match is on: messages are small and come one at a time, see Hud.busy */ lane = false
  /** @internal Who stands where: everything that takes room on the screen asks here for its place. */ readonly room = new Room()
  /** What there is to find in the game, for How to play: other parts and the display add to it, by name. */ readonly lore = new Map<string, HowtoCardOptions>()
  /** The colour of panels, as #rrggbb. */ plain = '#ffffff'
  private css = document.createElement('style'); private fit = new Set<() => void>(); private due: { t: number; fn: () => void }[] = []; private extra = ''; /** Themes whose fonts were missed, to say so once. */ private lost = new Set<string>(); private even = CSS.supports?.('text-wrap', 'balance') ?? false
  constructor(readonly g: Game) {
    this.touch = navigator.maxTouchPoints > 0 && (matchMedia('(pointer: coarse)').matches || !!g.tool.device?.match(/phone|portrait|tablet/))
    this.css.id = 'geco-ui'; document.head.appendChild(this.css)
    this.el = document.createElement('div'); this.el.className = 'ui-root'; g.root.appendChild(this.el)
    this.studio = new Studio(this); this.shell = new Shell(this); this.talk = new Talk(this); this.boxes = new MenuBox(this); this.nav = new MenuNav(this); this.swipes = new Swipes(this); this.el.dataset.hand = this.nav.hand
    const t = g.config.theme; this.theme(typeof t === 'string' ? t : t ? { ...t } : g.render.look.ui as ThemeName)
    addEventListener('resize', () => this.measure()); new ResizeObserver(() => this.measure()).observe(g.root); this.measure()
    document.fonts?.addEventListener?.('loadingdone', () => { for (const h of this.huds) h.anew() }) // letters that have only now arrived are wider or narrower
  }

  // ---- look ----
  /** Changes the theme: a name, or your own colours and fonts on top of one. */
  theme(t: ThemeName | ThemeOptions) {
    const o: ThemeOptions = typeof t === 'string' ? { base: t } : check(t, 'ThemeOptions', 'g.ui.theme') ?? {}, base = o.base ?? (this.current ? this.themeName : this.g.render.look.ui as ThemeName)
    const def = pickNamed(THEMES, base, 'theme', 'g.ui.theme'), own = Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && k !== 'base' && k !== 'css')) as Partial<Theme>
    for (const k of ['accent', 'accentInk', 'ink', 'good', 'warn', 'bad', 'hud'] as const) if (own[k] !== undefined && !/^#[0-9a-f]{6}$/i.test(own[k])) fail(`g.ui.theme(): ${k} is "${own[k]}".`, 'Write colours as #rrggbb, for example #ff8800.')
    if (own.paper !== undefined && !/^(#[0-9a-f]{6}|rgba?\([\d.,\s]+\))$/i.test(own.paper)) fail(`g.ui.theme(): paper is "${own.paper}".`, 'Write it as #rrggbb, or rgba(20,10,30,.85) to let the picture shine through.')
    const c = this.current = recolour(def, own), plain = this.plain = hex(rgbOf(c.paper)), mine = !!(own.accent || own.paper); this.themeName = base; this.extra = o.css ?? ''
    const face = (n: string, where: string) => { const m = this.g.assets.meta('font', n); if (m) return `'${m.family ?? n}'`; if (n !== def.font && n !== def.title) throw this.g.assets.missing('font', n, where); if (!this.lost.has(base)) { this.lost.add(base); warn(`The theme "${base}" is written in fonts that are not in this build ("${n}").`, `The build packs it when the theme's name stands in quotes in your code; for a name that is put together while running add game({ assets: ['${def.font}', '${def.title}'] }).`) } return `'${n}'` }
    const s = this.g.root.style, set = (k: string, v: string) => s.setProperty(`--g-${k}`, v), back = /mono|vt323|press|pixel/.test(c.font) ? 'monospace' : /alegreya|playfair|cormorant|elite/.test(c.font) ? 'Georgia,serif' : "'Trebuchet MS',system-ui,sans-serif"
    for (const [k, v] of Object.entries({ ink: c.ink, paper: c.paper, line: c.line, accent: c.accent, 'accent-ink': c.accentInk, 'accent-dark': dark(c.accent), 'accent-light': light(c.accent), glow: fadeTo(c.accent, 0.5), hot: o.accent || !c.hot ? bright(c.accent) : c.hot, strong: mine ? legible(c.accent, plain) : onPaper(c.accent, c.paper), mark: legible(c.accent, plain, 2.6), fill: contrast(c.accent, plain) < 1.4 ? legible(c.accent, plain, 2) : c.accent, dear: legible(c.bad, plain, 3), fine: legible(c.good, plain), good: c.good, warn: c.warn, bad: c.bad, hud: c.hud, shade: c.shade, stage: c.stage, lift: c.lift, font: `${face(c.font, 'theme font')},${back}`, title: `${face(c.title, 'theme title')},${back}` })) set(k, v)
    for (const [k, v] of [['own', legible(c.accent, plain, 4)], ['lit', bright(c.accent)]]) if (mine) set(k, v); else s.removeProperty(`--g-${k}`)
    if (c.secondInk) set('second-ink', c.secondInk); else s.removeProperty('--g-second-ink')
    if (own.accent) set('lit-ink', c.accentInk); else s.removeProperty('--g-lit-ink')
    s.setProperty('--spring', c.spring)
    for (const [k, f] of [['tex', c.texture], ['worn', c.worn]] as const) { if (!f) { set(k, 'none'); continue } const el = document.createElement('canvas'); el.width = el.height = 256; f(el.getContext('2d', { willReadFrequently: true })! /* painted by the processor: it is read back at once */, 256); if (this.g.tool.hold) set(k, `url(${el.toDataURL()})`); else { set(k, 'none'); el.toBlob((b) => { if (b && this.current === c) set(k, `url(${URL.createObjectURL(b)})`) }, 'image/webp', 1) } /* packed beside the page, and a short name in place of a hundred thousand letters in every style */ }
    this.el.dataset.theme = base; this.g.root.classList.toggle('ui-grave', this.grave = GRAVE.has(base)); this.paint(); this.studio?.forget(true); this.measure(); this.shell.repaint()
  }
  /** Writes the styles for the theme and the language. */
  private paint() { const c = this.current; this.el.dir = t.rtl ? 'rtl' : 'ltr'; this.css.textContent = directed(stylesheet(this.extra ? { ...c, css: (x) => c.css(x) + this.extra } : c)) }
  /** @internal HTML that stands in the page itself, page/end.html for example: <b data-line="menu.start"></b> shows the text with this id. */
  page() { for (const el of document.querySelectorAll<HTMLElement>('[data-line]')) { el.textContent = t(el.dataset.line!); el.dir = t.rtl ? 'rtl' : 'ltr' } }
  /** Another language from now on, and at the next visit: 'de'. What stands on the screen changes at once. The settings and the title offer all there are. */
  language(code: string) {
    const { all } = tongue(); if (!all.includes(code) && !TRIALS.includes(code)) fail(`g.ui.language('${code}'): the game does not speak it.`, `It speaks: ${all.join(', ')}. Another one goes into translations/${code}.json in the game's folder: ./geco docs words`)
    if (code === t.lang) return; change(code); this.paint(); restyle(); this.page(); document.title = shown(this.g.config.title); this.g.inputs.devices.relabel(true); this.g.emit('language', code); this.redraw(); this.reword(); this.measure()
  }
  /** What stands on the screen, in the words of now. A text with emphasis in it that only the rules know follows with the next scene. */
  private reword() {
    const walk = document.createTreeWalker(this.g.root, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode as Text, to = shown(n.data); if (to !== n.data) n.data = to.replace(/\*/g, '') } for (const h of this.huds) h.reword()
  }
  /** @internal what has been said in another language than that of the source */ get told() { return told() }
  /** @internal sounds in words */ captions?: Captions
  /** Dark and realistic: nothing of the interface may shine. */ grave = false
  /** Sizes everything for this display. */
  measure() {
    const r = this.g.root, w = r.clientWidth || innerWidth, h = r.clientHeight || innerHeight, small = Math.min(w, h), phone = this.touch && small < 560, tall = this.tall = w < h * 0.92
    // Computers and tablets show the same thing, larger or smaller: 1040 units across.
    const k = tall ? Math.min(w / 640, h / 900) : Math.min(w / 1040, h / 584); let u = phone ? clamp(small / 390, 0.9, 1.3) : Math.max(this.touch ? 1 : 0.74, k)
    u *= clamp(this.g.save.$text ?? 1, 0.8, 1.6); this.u = u; this.w = w; this.h = h; this.phone = phone; this.short = !tall && h / u < 520
    const s = r.style, edge = phone ? [10, 14] : [16 * u, 20 * u]
    s.setProperty('--g-u', u.toFixed(3)); s.setProperty('--g-vh', String(h)); s.setProperty('--g-min', `${phone ? 14 : Math.max(13, Math.round(Math.min(h / 45, w / (tall ? 45 : 80))))}px`); s.setProperty('--g-round', `${(this.current.round * u).toFixed(1)}px`)
    for (const [side, m] of [['top', edge[0] + this.inset], ['bottom', edge[0]], ['left', edge[1]], ['right', edge[1]]] as const) s.setProperty(`--g-${side}`, `calc(env(safe-area-inset-${side},0px) + ${m.toFixed(1)}px)`)
    this.el.classList.toggle('ui-tall', this.tall); this.el.classList.toggle('ui-short', this.short); this.el.classList.toggle('ui-phone', this.phone); this.el.classList.toggle('ui-plain', this.g.render.quality.name === 'low')
    this.parts(); for (const f of [...this.fit]) f(); this.flow(); for (const x of this.huds) x.anew(); this.shell.checkTurn()
  }
  /** What only one player reads goes along when the picture is divided anew, or is turned on its side. */
  private parts() { for (const e of this.el.querySelectorAll<HTMLElement>('.ui-part')) this.boxes.part(e, this.g.players[+e.dataset.player!]); this.talk.part() }
  /** Runs fn now and whenever the size of the display changes, until the returned function is called. */
  onFit(fn: () => void) { this.fit.add(fn); fn(); return () => { this.fit.delete(fn) } }

  // ---- small services ----
  /** The screen that one put now will lie over. What is only for one player lies over their own, not over the others'. */
  under(own = this.shell.inside, player?: Player) { const l = this.nav.layers, p = this.shell.pausing; let i = p && !own ? l.indexOf(p.layer) - 1 : l.length - 1; if (player) while (i >= 0 && l[i].player && l[i].player !== player) i--; return l[i]?.any ? l[i].el : l[i]?.el.closest<HTMLElement>('.ui-screen') ?? undefined }
  /** Puts a screen over the others. What the game opens while it is paused waits under the pause menu; own says that the pause menu opened it. */
  put(el: HTMLElement, own = this.shell.inside) { const p = this.shell.pausing; this.el.insertBefore(el, p && !own && p.el.isConnected ? p.el : this.el.querySelector(':scope>.ui-wipe')) }
  icon(name: string | undefined, cls = '') { return name ? `<span class="ui-ic ${t.rtl && /^(chevron_left|chevron_right|back|next|exit|sign_in)$/.test(name) ? 'ui-around ' : ''}${cls}">${/^\s*</.test(name) ? name : iconSvg(this.g, name)}</span>` : '' }
  has(name: string) { return hasIcon(this.g, name) }
  /** Plays an interface sound: ui_move, ui_ok, ui_back, ui_error. */
  sound(name: string, o?: any) { const sfx = (this.g as any).sfx; if (sfx) try { sfx.call(this.g, name, o) } catch { /* the sound is not in this game */ } }
  /** Stops the game until what it returns is called. Several may do so at once and end in any order: it goes on after the last. */
  hold(): () => void { const { g, holds } = this, me = {}; if (!holds.size) this.halted = g.paused; holds.add(me); g.paused = true; return () => { if (holds.delete(me) && !holds.size) g.paused = this.halted } }
  /** @internal how many of them are questions: the world stands still for them, but who speaks is heard and moves the lips */ asks = 0
  /** @internal */ get asking() { return this.asks > 0 && this.holds.size === this.asks }
  /** Does the world wait while somebody reads or answers? For one person alone, unless the game says no, and not against the clock of a challenge. */
  waits(o: { live?: boolean; player?: Player } = {}) { const { g } = this; return !(o.live ?? g.config.waits === false) && !g.demo && !(g as any).filming && !g.attract?.now && !g.challenge && !this.shell.online && !(g.net?.status && g.net.status !== 'off') && g.players.filter((p) => !p.bot).length < 2 }
  /** Stops the game for a question. */
  ask(): () => void { const go = this.hold(); this.asks++; let on = true; return () => { if (on) { on = false; this.asks--; go() } } }
  /** @internal who stops the game just now */ readonly holds = new Set<object>(); private halted = false
  /** Runs fn some real seconds from now, also while the game is paused. */
  later(seconds: number, fn: () => void) { const j = { t: seconds, fn }; this.due.push(j); return () => { const i = this.due.indexOf(j); if (i >= 0) this.due.splice(i, 1) } }
  /** Turns *stars* into emphasis, [jump] into the button for that action, and :coin: into an icon. Everything else is shown as it is written. */
  rich(text: string, p?: Player) {
    const html = esc(text).replace(/\*([^*\n]+)\*/g, '<em data-layer>$1</em>').replace(/\[(\w+)\]([.,:;!?]*)/g, (all, n, dot) => n === 'move' || n === 'look' || this.g.inputs.index.has(n) ? dot ? `<span class="ui-bit">${this.glyph(n, p)}${dot}</span>` /* no line begins with a comma */ : this.glyph(n, p) : all).replace(/:(\w+):/g, (all, n) => this.has(n) ? this.icon(n) : all).replace(/\n/g, '<br>')
    // Lines break at the dots between parts first. Browsers that cannot balance lines at least leave no word alone.
    const parts = html.split(' · '), whole = parts.length > 1 && parts.every((x) => x.split('<em').length === x.split('</em>').length); if (whole) return parts.map((x) => `<span class="ui-bit">${x}</span>`).join('<span class="ui-dot">\u00a0·</span> ')
    return this.even || /<br>/.test(html) ? html : html.replace(/((?:\S+\s+){3}\S+) (\S{1,9})$/, '$1\u00a0$2')
  }
  /** Takes away the dots that ended up at the end of a line. */
  flow(root: Element = this.el) {
    const dots = root.querySelectorAll<HTMLElement>('.ui-dot'); if (!dots.length) return; for (const d of dots) d.classList.remove('geco-end')
    const last = [...dots].filter((d) => { const a = d.previousElementSibling as HTMLElement | null, b = d.nextElementSibling as HTMLElement | null; return a && b && b.offsetTop > a.offsetTop + a.offsetHeight * 0.6 }); for (const d of last) d.classList.add('geco-end')
  }
  /** The button for an action, drawn for the device in use. */
  glyph(action: string, p?: Player): string { const own = (this.g as any).glyph; return own ? guard('g.glyph', () => own.call(this.g, action, p ?? this.g.player)) ?? '' : '' }

  /** Shows who somebody is in an element: a player's choice or character, a model, a kind of creature, somebody in the world. Until the picture is there, or without one, the first letter on their colour. */
  face(el: HTMLElement, who: Player | Entity | string | (() => any) | undefined, color?: string, name = '') {
    const p = who instanceof Player ? who : typeof who === 'string' ? this.g.players.find((x) => x.name === who) : undefined, label = name || p?.name || (typeof who === 'string' ? who : ''), c = color ?? p?.color; if (c) el.style.setProperty('--c', c)
    el.innerHTML = `<span>${esc(label.replace(/^(Player|CPU)\s+/, '').slice(0, 1).toUpperCase())}</span>`; el.classList.remove('ui-seen')
    if (!p) { if (typeof who === 'string') { if (this.studio.portrait(el, undefined, `who:${who}`)) return; if (!this.studio.known(who)) return } this.studio.portrait(el, who as any); return }
    const it = this.shell.chosenBy(p); if (it?.model) this.studio.portrait(el, it.model); else if (it?.image) { this.studio.picture(el, it.image); el.classList.add('ui-seen') } else if (!this.studio.portrait(el, p.entity?.alive ? p.entity : undefined, `p:${p.index}`) && it?.icon) el.innerHTML = this.icon(it.icon)
  }

  // ---- who stands where ----
  /** Where an element is, in pixels of the game's picture. */
  boxOf(e: Element): Box { const { x, y } = this.origin, r = e.getBoundingClientRect(); return { l: r.left - x, t: r.top - y, r: r.right - x, b: r.bottom - y } }
  /** @internal where that picture lies on the page */ get origin() { const r = this.g.root.getBoundingClientRect(); return { x: r.left, y: r.top } }
  /** @internal Lines of even length leave air beside them: the box goes with the words. Returns how wide it has to be for its longest word. */
  snug(el: HTMLElement): number {
    el.style.width = ''; const s = document.createRange(), words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), all = [...el.querySelectorAll('svg,kbd,img,canvas,.geco-glyph')].map((e) => e.getBoundingClientRect()); while (words.nextNode()) { s.selectNode(words.currentNode); all.push(...s.getClientRects()) }
    let l = Infinity, r = -Infinity; for (const q of all) if (q.width) { l = Math.min(l, q.left); r = Math.max(r, q.right) }
    const css = getComputedStyle(el), k = el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1 /* it may still be growing */, spare = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - (r - l) / k, high = el.offsetHeight, fit = el.offsetWidth - spare
    // A button at the end of a line has some air of its own: then a little more, or no line would stay as it is.
    if (spare > 6 && l < r) for (const air of [1, 9, spare]) { el.style.width = `${Math.ceil(fit + air)}px`; if (el.offsetHeight <= high) break }
    return l < r ? el.offsetWidth - Math.min(0, spare + 1) : 0
  }
  private glance = 0; private stood = -1; private seated = -1; private seating = false
  /** @internal Looks for what nobody tells about: buttons under the thumbs, and HTML that is marked data-solid (data-solid="passing": it goes again, and no camera moves for it). */
  look() {
    const { g, room, nav } = this, away = !!nav.top && !nav.top.loose || !!(g as any).filming; this.glance = 0.2
    // While a menu is open or a film runs all of it is hidden. What stands on the display does not move for that.
    if (!away) {
      // Between two buttons of a thumb is no place for anybody.
      room.hold('hands', RANK.part, together(this.thumbs(), 26 * this.u), true)
      const own = [...g.root.querySelectorAll<HTMLElement>('[data-solid]:not([data-solid=false])')].filter((e) => !e.closest('.ui-at') && (e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true } as any) ?? true)), brief = (e: HTMLElement) => e.dataset.solid === 'passing'
      room.hold('own', RANK.part, own.filter((e) => !brief(e)).map((e) => this.boxOf(e)), true); room.hold('guests', RANK.part, own.filter(brief).map((e) => this.boxOf(e)))
    }
    this.clear()
    room.hold('beside', RANK.part, nav.top ? [...this.el.querySelectorAll('.ui-end.ui-beside:not(.ui-out) .ui-res,:is(.ui-at-left,.ui-at-right):not(.ui-out)>.ui-panel')].map((e) => this.boxOf(e)) : [])
    if (this.stood !== room.stood) { this.stood = room.stood; for (const h of this.huds) h.dirty = true }
  }
  /** @internal Gives everybody their place where something has changed: first what stays, then whoever speaks, then the messages. */
  seat() {
    if (this.seating) return; this.seating = true; const { huds, room } = this
    try { if (this.glance <= 0) this.look(); for (const h of huds) if (h.dirty) h.lay(); this.stood = room.stood; for (let n = 0; n < 3 && this.seated !== room.turn; n++) { this.seated = room.turn; this.talk.stand(); for (const h of huds) h.tell() } this.seated = room.turn } finally { this.seating = false }
  }

  // ---- who gets the buttons ----
  /** True while a screen or a conversation takes the players' buttons. */
  get busy() { return this.g.demo || this.nav.layers.some((l) => !l.loose) }
  /** @internal called when a layer opens or closes */ gate() { const b = this.busy, film = !!(this.g as any).filming, whole = this.nav.layers.filter((l) => l.full || l.el.matches('.ui-screen:not(.ui-live)')), mine = (l: Layer) => l.el.matches('.ui-part'), still = whole.some((l) => !mine(l)), part = (p: Player | null) => !!p && whole.some((l) => mine(l) && l.player === p); this.g.root.classList.toggle('ui-open', b); this.g.root.classList.toggle('ui-paused', !!this.shell.pausing); this.el.classList.toggle('geco-paused', !!this.shell.pausing); this.el.classList.toggle('ui-film', film); this.el.classList.toggle('ui-covered', this.shell.covers && !this.g.demo); for (const h of this.huds) h.el.classList.toggle('ui-away', this.g.demo || this.shell.covers || film || still || part(h.player)); this.room.turn++; this.glance = 0; this.clear() }
  /** What all share steps back where it would lie on what one player reads in their part. */
  private clear() {
    const all = this.huds[0]; if (!all) return; const read = this.nav.layers.flatMap((l) => l.el.matches('.ui-screen.ui-part') ? [...l.el.children].filter((e) => !e.matches('.ui-veil')).map((e) => this.boxOf(e)) : [])
    if (read.length || all.el.querySelector('.ui-behind')) for (const s of all.el.querySelectorAll(':scope>.ui-at>.ui-it')) { const a = this.boxOf(s); s.classList.toggle('ui-behind', read.some((b) => meet(a, b))) }
    const b = all.el.querySelector<HTMLElement>('.ui-pause'); if (b) this.halt(all, b)
  }
  /** The buttons under the thumbs. */ private thumbs(): Box[] { return (guard('touch controls', () => this.g.inputs.touchRects?.()) ?? []).map((t) => ({ l: t.x, t: t.y, r: t.x + t.w, b: t.y + t.h })) }
  /**
   * Whoever plays on may want to pause while somebody else reads, but what closes that lies just where the button is; and where three or four share a phone the thumbs reach up to it. Then it stands at the nearest place that is free in a part where nobody reads,
   * and if all of them do nowhere, as for one who plays alone.
   */
  private halt(all: Hud, b: HTMLElement) {
    const { room } = this; if (b.style.transform) b.style.transform = ''; const home = this.boxOf(b), s = wide(home); if (s < 1) { room.hold('pause', 0); return }
    const read = this.nav.layers.flatMap((l) => l.player || l.el.matches('.ui-screen') ? [this.boxOf(l.el)] : []), shut = [...read, ...this.thumbs()].some((r) => meet(r, home)); let to: { x: number; y: number } | undefined, least = Infinity
    for (const { safe, area } of shut ? all.each() : []) { const p = safe.r - safe.l > s && room.find(safe, s, s, { x: t.rtl ? safe.l : safe.r - s, y: safe.t, gap: 8 * this.u }, [...room.near(area, RANK.part, 'pause'), ...read]), far = p ? Math.hypot(p.x - home.l, p.y - home.t) : Infinity; if (p && far < least) { least = far; to = p } }
    if (to) b.style.transform = `translate(${(to.x - home.l).toFixed(0)}px,${(to.y - home.t).toFixed(0)}px)`; b.classList.toggle('ui-behind', shut && !to); room.hold('pause', RANK.part, to ? [home, this.boxOf(b)] : [home], true) // its corner stays its own, or all would move there and back
  }
  /** A screen made of rows, for every device: sliders, choices, switches, buttons, keys, words. Await it for the id of the row that was chosen, or null when they went back: const id = await g.ui.sheet({ title: 'Garage', rows: [{ label: 'Grip', slide: [5, 1, 9], set: (v) => { car.grip = v } }, { id: 'drive', label: 'Drive' }] }). */
  sheet(o: SheetOptions): OpenSheet { return this.shell.rows(o) }
  /**
   * A whole screen of your own HTML: a title, a pause menu, a map. Keys, controllers, fingers and the mouse go through its buttons, sliders and links; what they do stands in do, by data-do.
   * It goes with the scene, hides your screen below it, and is written anew in another language where the HTML is a function. Await it for the button that closed it, or null when they went
   * back: const what = await g.ui.screen(`<h1>Paused</h1><button data-do="on">Go on</button>`).
   */
  screen(html: string | (() => string), o?: ScreenOptions): OpenScreen { return screen(this, html, o) }
  /**
   * Who is playing? Opens the lobby, the screen on which a second player joins: everybody takes a place with a controller, half of the keyboard or half of a touch screen; whoever pressed the
   * button has the first. Where the engine has the title it comes by itself. For a menu of your own: if (await g.ui.seats()) g.go('play'). False: they went back.
   */
  seats(o: SeatsOptions = {}): Promise<boolean> {
    check(o, 'SeatsOptions', 'g.ui.seats'); const { g, shell } = this, p = g.config.players, set = typeof p === 'number' ? { max: p } : p ?? {} as Exclude<typeof p, number | undefined>, max = o.max ?? (set.max! > 1 ? set.max! : 2), was = g.paused
    if (!(max >= 2 && max <= 8)) fail(`g.ui.seats({ max: ${max} }) has no seats to give out.`, 'From 2 to 8 people can play at one machine.'); if (g.demo && !shell.acting) return shell.nobody('g.ui.seats()')
    return new Promise((done) => { const end = (yes: boolean) => { g.paused = was; this.boxes.answer(() => done(yes)) }; this.boxes.lobby({ max, min: o.min ?? set.min ?? 1, bots: o.bots ?? !!set.bots, picks: shell.picks, first: this.nav.from, back: () => end(false) }, () => end(true)) })
  }
  /** Writes every open menu anew, in the words of now. */
  redraw() { this.shell.redraw() }
  /** Shows a panel of your own HTML over the game, which waits. Anything in it with data-f can be chosen with every device and sends a 'pick' event. */
  panel(html: string, o: { title?: string; wide?: boolean; back?: () => void } = {}): { el: HTMLElement; close(): void } {
    const s = this.shell.sheet(o.title ?? '', html, { back: o.back, wide: o.wide, game: true }); return { el: s.body, close: s.close }
  }

  // ---- running ----
  private posed = 0; /** Seconds for which more than one has played. */ private several = 0
  /** @internal */ frame(dt: number) {
    const g = this.g, hold = !!g.tool.hold; if (hold && g.paused) dt = Math.max(dt, 0.6)
    for (const j of [...this.due]) if ((j.t -= dt) <= 0) { const i = this.due.indexOf(j); if (i >= 0) this.due.splice(i, 1); guard('interface', j.fn) }
    this.nav.frame(dt); this.shell.frame(dt); this.talk.frame(dt); this.boxes.frame(dt)
    // Answers come with the next step. While a screen holds the game there is none: whoever opened a second one over it hears at once.
    if (this.shell.acting) this.talk.tick(dt); if (this.shell.acting || g.paused && !this.shell.pausing) { this.talk.settle(); this.boxes.tick() }
    if (!g.demo) { for (const h of this.huds) h.frame(dt); if ((this.glance -= dt) < 0) this.look(); this.seat(); for (const h of this.huds) h.follow(dt) }
    // Whoever plays is photographed while they stand there: at the end they may be gone.
    if (g.demo || g.players.length < 2 || g.time <= 0.5) this.several = 0; else if ((this.several += dt) > (g.work > 12 ? 20 : 0) /* where pictures have no time to spare it waits a while */ && (this.posed -= dt) < 0) { this.posed = 1; for (const p of g.players) if (p.entity?.alive && !this.shell.chosenBy(p)?.model) this.studio.portrait(null, p.entity, `p:${p.index}`) }
    this.studio.frame(dt)
    if (hold) this.step(dt)
  }
  /** With the command-line tools time stands still between steps, so motion made with CSS is moved on by hand. */
  private step(dt: number) { for (const a of document.getAnimations?.() ?? []) { const end = Number(a.effect?.getComputedTiming().endTime ?? 0), t = Number(a.currentTime ?? 0) + (a.playState === 'paused' ? dt * 1000 : 0); try { if (t >= end) a.finish(); else { a.pause(); a.currentTime = t } } catch { /* it ended by itself */ } } }
  /** What was on the page before the scene began. */ private had = new Set<Element>()
  /** @internal HTML that a scene has put on the display goes with it, as everything else does: into g.ui.el, or beside it into g.root. What is there before the first scene, such as that of a plugin, stays. */
  sweep() { for (const e of [...this.el.children, ...this.g.root.children]) if (!this.had.has(e) && !/(^|\s)(ui|geco)-/.test(e.getAttribute('class') ?? '') && !e.id.startsWith('geco') && !/^(canvas|style|script|link)$/.test(e.localName)) e.remove() }
  /** @internal */ start() { this.had = new Set([...this.el.children, ...this.g.root.children]); if (this.holds.size) this.g.paused = false; this.holds.clear(); this.asks = 0; this.lane = false; for (const h of this.huds) h.dispose(); this.huds = []; this.room.clear(); this.glance = 0; this.g.hud = new Hud(this, null); this.huds.push(this.g.hud) }
  private fourth?: { kind: string; frame?: (dt: number) => void }
  /** @internal The part that nobody has shows something else now, or what it shows goes on. */ quarter(dt: number) { const f = this.fourth; if (!f) return; if (f.kind !== fourthOf(this.g)) this.divide(); this.fourth?.frame?.(dt) }
  /** @internal lines between the parts of a divided screen, and something for the part nobody has */
  divide() {
    this.parts(); for (const h of [...this.huds]) h.divided(); this.el.querySelector(':scope>.ui-cut')?.remove(); const n = this.g.render.rigs.length; if (n < 2 || this.g.demo) return
    const wide = this.w >= this.h, cut = div('ui-cut', `${n > 2 || wide ? '<i class="ui-v"></i>' : ''}${n > 2 || !wide ? '<i class="ui-h"></i>' : ''}`); this.el.insertBefore(cut, this.el.firstChild)
    this.fourth = undefined; if (n === 3) { const rest = div('ui-rest'); cut.appendChild(rest); this.fourth = { kind: fourthOf(this.g), frame: fillFourth(this, rest) } }
  }
  /** The display of a player: the shared one for somebody playing alone, their part of a divided screen, or a corner of a shared one. */
  hudOf(p: Player): Hud {
    const g = this.g, views = g.render.rigs.length, people = g.players.filter((x) => x.local && !x.bot); if (views < 2 && (people.length < 2 && p === g.player || !p.local)) return this.huds[0]
    let h = this.huds.find((x) => x.player === p); if (!h) { this.huds.push(h = new Hud(this, p)); this.gate() } return h
  }
}

export const uiPlugin: Plugin = {
  name: 'ui', order: 80,
  install(g) {
    givenLines(g.config.lines); if (g.config.menu) (g.config as any).menu = tidy(g.config.menu, g)
    g.demo = false
    const ui = g.ui = new Ui(g), s = ui.shell; ui.page(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => ui.page(), { once: true }) // the end of the page may still be on its way
    g.option = (id) => s.option(id); g.picture = (of, o) => ui.studio.stills.of(of as any, o)
    ;(g as { settings: PlayerSettings }).settings = playerSettings(g)
    g.win = (o) => s.end(true, check(o, 'EndOptions', 'g.win') ?? {}); g.lose = (o) => s.end(false, check(o, 'EndOptions', 'g.lose') ?? {})
    g.best = (name, of) => s.best(name, of); g.pause = (p, why?: string) => s.pause(p, why); g.resume = () => s.resume()
    g.menu = (o) => ui.boxes.open(check(o, 'MenuOptions', 'g.menu'))
    g.say = (who, text, o) => ui.talk.say(who, text, check(o, 'SayOptions', 'g.say') ?? {})
    g.speak = (who, text, o) => ui.talk.speak(who, text, check(o, 'SpeakOptions', 'g.speak') ?? {})
    g.ask = (q, a, o) => ui.talk.ask(q, a, check(o, 'AskOptions', 'g.ask') ?? {})
    g.shop = (o, at?: Record<string, any>) => ui.boxes.shop(check(o, 'ShopOptions', 'g.shop'), at)
    g.report = (o) => { check(o, 'ReportOptions', 'g.report'); return g.demo && !s.acting ? s.nobody('g.report()') : new Promise((done) => { ui.boxes.shut = report(ui, o, (on) => ui.boxes.answer(() => done(on))) }) }
    if (g.config.menu !== false) g.builtin.title = s.titleScene as SceneFn
    // Behind the title no film is shown: the scene stays as it was before its first cutscene.
    const film = (g as any).cutscene; if (film) (g as any).cutscene = (f: any, o: any) => g.demo ? new Promise(() => {}) : film(f, o)
    Object.defineProperty(Player.prototype, 'hud', { configurable: true, get(this: Player) { return this.g.ui.hudOf(this) } })
    ui.start()
  },
  sceneStart(g) { g.ui.studio.forget(); g.ui.start(); g.ui.talk.clear(); g.ui.boxes.clear(); g.on('fade', (way: 'in' | 'out', seconds: number, card?: CardOptions) => g.ui.shell.wipe(way, seconds, card)); g.on('split', () => g.ui.divide()); g.on('controls', () => g.ui.look()); g.on('device', () => { g.ui.room.turn++ /* other buttons in the words, wider or narrower */ }); g.on('filming', () => g.ui.gate()); g.on('usable', (p: Player, u: Offer | null, others?: Offer[]) => { if (!p.local || p.bot || g.ui.touch || g.attract?.now) return; p.hud.prompt(u?.label ?? null, u?.action, u?.hold ? u.got ?? (() => p.input.held(u.action) / u.hold!) : undefined); if (others) p.hud.others(others) }); g.on('death', (e: Entity) => { const p = g.players.find((x) => x.entity === e && !x.bot); if (p) g.ui.shell.old(g.players.some((x) => !x.bot && x.entity?.alive) ? p : undefined) }); g.on('resume', () => g.ui.shell.old()); g.on('hurt', (e: Entity, i: any) => { if (i?.amount > 0 && !i.soft) for (const p of g.players) if (p.entity === e && p.local && !p.bot) g.ui.shell.startle(p) }); g.on('look', () => { if (!g.config.theme) g.ui.theme(g.render.look.ui as ThemeName) }); g.ui.shell.sceneStart() },
  sceneReady(g) { g.ui.divide(); g.ui.shell.sceneReady() },
  tick(g, dt) { g.ui.shell.stepping = true; g.ui.nav.tick(); g.ui.talk.tick(dt); g.ui.boxes.tick(); if (!g.demo) for (const h of g.ui.huds) h.tick(dt) },
  frame(g, dt) { g.ui.quarter(dt); g.ui.frame(dt); (g.ui.captions ??= new Captions(g)).frame(dt) },
  sceneEnd(g) { g.ui.shell.sceneEnd(); g.ui.studio.clear(); g.ui.sweep() },
}
