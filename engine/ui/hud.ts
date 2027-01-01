// What players see while playing: bars, counters, goals, markers, a map. Every element is written to only when its value changes.
import { Box3, Matrix4, Vector3 } from 'three'
import type { Game } from '../game'
import type { Player } from '../input/input'
import type { Guide, GuideTarget } from '../kit/guide'
import type { Bot } from '../play/bot'
import type { StandingOptions } from './standings'
import type { Ui } from './ui'
import { Entity } from '../core/entity'
import { check, fail, guard, report, suggest, warn } from '../core/errors'
import { clamp, damp, fxRng, toVec, type Place } from '../core/math'
import { areaOf, drawMap, ownMap, type MapImage } from '../world/map'
import { drawVeils } from '../world/veil/above'
import { Above } from '../world/above'
import { contrast } from './tint'
import { around, meet, RANK, shift, spots, tall, wide, type Box, type FreeRect } from './room'
import { cls, div, esc } from './ui'
import { clock, num, shown as inTheirs, sourceOf, t as text } from './lines'

export type HudAnchor = 'top-left' | 'top' | 'top-right' | 'left' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right' | 'center'
export type Crosshair = 'dot' | 'cross' | 'circle' | 'brackets' | 'none'
export interface HudBarOptions {
  /** Stays on the screen. Default: in first person and in dark looks it shows for some seconds when it changes, and while Tab is held. */
  keep?: boolean
  /** What it shows now: () => hero.hp. */
  value: () => number
  /** What full means. Default 1. */
  max?: number | (() => number)
  /** A picture before it: './geco find icon shield' lists names. */
  icon?: string
  /** #rrggbb. Default: red with the heart icon, else the accent colour. */
  color?: string
  /** Default 'top-left'. */
  at?: HudAnchor
  /** Cuts the bar into this many pieces. */
  segments?: number
  /** Words before it. */
  label?: string
  /** Shows the number on it. */
  number?: boolean
  /** Length in interface units. Default 190. */
  width?: number
  /** Below this part of full it pulses. Default 0.25; 0 never. */
  low?: number
}
export interface HudCountOptions {
  /** Stays on the screen. Default: in first person and in dark looks it shows for some seconds when it changes, and while Tab is held. */
  keep?: boolean
  /** What it shows now: () => coins. */
  value: () => number | string
  /** Shown after it as "3 / 5". */
  max?: number | (() => number)
  /** Its picture. Default: the one called like the counter, as with count('coins', …) or 'keys', 'lives', 'kills'; '' for none. */
  icon?: string
  /** Colour of the icon. */
  color?: string
  /** Small words beside it. */
  label?: string
  /** Default 'top-right'. */
  at?: HudAnchor
  /** Turns the number into text: (n) => n + ' m'. */
  format?: (n: number) => string
}
export interface HudTextOptions {
  /** Stays on the screen. Default: in first person and in dark looks it shows for some seconds when it changes, and while Tab is held. */
  keep?: boolean
  /** What it says: a text, or a function that gives one. */
  value: string | (() => string)
  /** Default 'top'. */
  at?: HudAnchor
  /** Default 'normal'. */
  size?: 'small' | 'normal' | 'big' | 'huge'
  icon?: string
  color?: string
}
export interface HudTimerOptions {
  /** Words before it, or a function that says them at any time. */
  label?: string | (() => string)
  /** Counts down from this many seconds. Without it, it counts up from now. */
  from?: number
  /** Or shows your own number of seconds. */
  value?: () => number
  /** Runs once when the countdown is over. */
  done?: () => void
  /** Turns red for the last seconds of a countdown. Default 10. */
  warn?: number
  icon?: string
  /** Default 'top'. */
  at?: HudAnchor
}
export interface HudToastOptions {
  icon?: string
  /** Colours it. */
  kind?: 'info' | 'good' | 'warn' | 'bad'
  /** Default 2.8. */
  seconds?: number
}
export interface HudHealthOptions {
  /** Shows it all the time. Default: for a few seconds after a change. */
  always?: boolean
  /** #rrggbb. Default: the bad colour. */
  color?: string
  /** Metres above its feet. Default: just over its head. */
  height?: number
  /** Shows the name above the bar. */
  name?: boolean
}
export interface HudMarkerOptions {
  icon?: string
  label?: string
  /** #rrggbb. Default the accent colour. */
  color?: string
  /** Waits at the edge of the screen, pointing the way, while its place is out of view. Default true. */
  edge?: boolean
  /** Shows how far it is. At eye level only on the nearest sign, and no longer once one is there. */
  distance?: boolean
  /** Metres above the place. Default: just over a thing's head. */
  height?: number
  /** Disappears when the player is this near, in metres. */
  near?: number
}
export interface HudMinimapOptions {
  /** Metres from the middle to the rim. Default 40. */
  range?: number
  /** Default 'circle'. */
  shape?: 'circle' | 'square'
  /** What to show, by tag: { enemy: '#ff4d4d', chest: { icon: 'chest', color: '#ffd24a' } }. Default: enemies. */
  icons?: Record<string, string | { color?: string; icon?: string; size?: number; /** Waits at the rim while it is out of range. */ edge?: boolean }>
  /** Default 'top-right'. */
  at?: HudAnchor
  /** North stays up. Default: the map turns with the view. */
  north?: boolean
  /** Width in interface units. Default 132. */
  size?: number
  /** A picture of your own: a name in assets/, a canvas, an image or a data: address. Without one it shows the land, the streets, or a picture that the engine takes from above. false: only a grid. */
  image?: MapImage['image'] | false
  /** What part of the world the picture shows, in metres: [minX, minZ, maxX, maxZ]. Without image the engine takes the picture of just that part. */
  area?: [number, number, number, number]
}
export interface HudPopupOptions {
  /** #rrggbb. Default white. */
  color?: string
  /** 1 is normal. */
  size?: number
  /** Bigger, with a jolt. */
  crit?: boolean
  icon?: string
}
export interface SlotOptions {
  icon?: string
  /** Number in the corner. */
  count?: number
  /** 0 is ready, 1 has just been used. */
  cooldown?: number
  /** Letter or action in the other corner. */
  key?: string
  /** Shown faded. */
  off?: boolean
}
export interface HudSlotsOptions {
  /** Stays on the screen. Default: in first person and in dark looks it shows for some seconds when it changes, and while Tab is held. */
  keep?: boolean
  /** What is in them now; null for an empty one. */
  items: () => (SlotOptions | null | undefined)[]
  /** Which one is in use, from 0. */
  selected?: number | (() => number)
  /** Default 'bottom'. */
  at?: HudAnchor
  /** Runs when one is tapped or clicked. */
  pick?: (index: number) => void
  /** A word over the row, such as the name of what is in use: it shows for a moment when it changes. */
  title?: () => string | undefined
}
export interface HudHtmlOptions {
  /** Default 'top-left'. */
  at?: HudAnchor
  /** The theme's dark plate behind it, so that it can be read over any picture. Default: yes, unless its words already stand on a background of yours. */
  plate?: boolean
}
export interface HudHintOptions {
  /** Return true once the player has done it. Default: when every [button] in the text has been used; without buttons, after the time it takes to read. */
  done?: () => boolean
  /** Goes away after this long, done or not. Default: when it is done, at the latest after 12; who awaits it goes on waiting until it is done. */
  seconds?: number
  /** Waits unseen until this is true: () => hero.dist(gap) < 5. Several may wait at the same time. */
  when?: () => unknown
  /** A name: whoever has done it once is not taught it again, also on another day. */
  once?: string
  /** Small words behind it: '2 / 5'. */
  note?: string
  icon?: string
}
export interface HudGoalOptions {
  /** Where it is to be done: a thing, somebody, a place, a tag for the nearest one, or a function that says so at any time. g.guide leads there until the goal is another. null: to find it is the game. */
  at?: GuideTarget | null
  /** What it is about, if that is several: a tag, a list of entities or a list of places. What is left gets a sign, the nearest one also from the edge of the screen, and the goal counts them. */
  of?: string | (Entity | Place)[]
  /** With of: is this one done? (key) => key.data.wound. Default: it is gone. */
  done?: (thing: any) => unknown
  /** How far it is, behind the words: () => `${n} / 3`. */
  value?: () => string | number
  /** With at: arrows on the ground along the way there. Default: for whoever drives, where there are roads. */
  route?: boolean
  /** With at: so near, in metres, one is there. As large is the ring on the ground. */
  r?: number
  /** Icon of the signs. Default 'arrow_down', with at 'flag'. */
  icon?: string
  /** Colour of the signs, #rrggbb. Default the accent colour. */
  color?: string
  /** How the computer does it, in tests, clips and for g.bot, where going there, fighting or using it is not enough: (g, bot) => bot.jump(). */
  play?: (g: Game, bot: Bot) => unknown
}
export interface HudWarningOptions {
  icon?: string
  /** Default 1.6. Called on every step, it stays as long as it is called. */
  seconds?: number
}
export interface HudBannerOptions {
  /** Default 2.2. While somebody plays it is big for the first second, then a strip at the top. */
  seconds?: number
  /** Stops the game while it shows, for the entrance of a boss: await g.hud.banner('Marmalade', 'She is awake', { hold: true }). */
  hold?: boolean
}
export interface HudCrosshairOptions {
  color?: string
  /** How far it opens, 0 to 1: () => gun.spread. */
  spread?: () => number
}
interface Item { el: HTMLElement; /** Seconds it stays when it need not; undefined: always there. */ stir?: number; quiet?: boolean; /** Decides on the plate once it is drawn. */ plate?: boolean; html?: boolean; /** Its own box is empty, but things are drawn from it: where they are. */ odd?: string; /** Where it was asked to stand, and where it does. */ want?: HudAnchor; at?: Spot; /** Comes and goes with every step: no part of what the display covers for good. */ passes?: boolean; /** A map: whom it shows, by tag. */ tags?: string[]; update?: (dt: number) => void; hidden?: boolean; gone?: () => void }
interface Pop { el: HTMLElement; span: HTMLElement; t: number; life: number; at: Vector3; dx: number; dy: number; size: number; crit: boolean; live: boolean; key: string; on: Entity | null; n: number; first: number; /** Half its size, where it is just now, and how far it had to move aside. */ w: number; h: number; x: number; y: number; ax: number; ay: number }
/** A sign that a game has set: in a divided picture there is one in every part, and they change with it. */ interface Sign { to: Entity | Place | (() => Entity | Place | null | undefined); o: HudMarkerOptions; pins: Mark[] }
interface Mark { el: HTMLElement; ptr: HTMLElement; far: HTMLElement | null; text: string; /** Says in every picture what it is for now. */ ask?: () => Entity | Place | null | undefined; /** Nothing: it is for nothing just now. */ to?: Entity | Vector3; /** Where that is. */ at: Vector3; o: HudMarkerOptions; h: number; edge: boolean | null; turn: number; shown: boolean; alive: boolean; x: number; y: number; /** Behind big lettering. */ lost?: boolean; /** Out of view, and how far away. */ out?: boolean; d?: number; faint?: boolean; /** Its words stand above it: the arrow points down. */ up?: boolean; /** Size and strength it is drawn with, and how much larger its words. */ k?: number; f?: number; z?: string }
interface Lesson { /** Its time has not come yet. */ early?: boolean; /** Shown long enough: it only waits to be done. */ quiet?: boolean; /** Where a finger has sent it away. */ away?: Set<Hud>; text: string; o: HudHintOptions; acts: string[]; used: Set<string>; went: number; t: number; end: () => void; told: Promise<void> }
/** A message that passes. rank: 1 news, 2 what happened to me, 3 a wave, a place, a lap, 4 what decides a race. */ interface Note { el: HTMLElement; rank: number; left: number; seen: number; wait: number }
interface Life { faint?: boolean; el: HTMLElement; bar: HTMLElement; trail: HTMLElement; e: Entity; o: HudHealthOptions; h: number; was: number; now: number; late: number; hold: number; show: number; on: boolean; a: string; b: string }
/** stays: large to its end. brief: becomes a line. size: how wide its letters may be. */ interface Lettering { el: HTMLElement; letters: (most: number, high: number) => HTMLElement; stays: boolean; brief: () => void; size?: number }
interface Hunt { o: HudGoalOptions; stop(): void; look(dt: number): string }
interface Goal extends Item { more?: () => string | number; hunt?: Hunt }
type Spot = HudAnchor | 'goal'
const SIDE: Record<Spot, string> = { 'top-left': 'tl', top: 't', 'top-right': 'tr', left: 'l', right: 'r', 'bottom-left': 'bl', bottom: 'b', 'bottom-right': 'br', center: 'c', goal: 'goal' }
const CORNERS: HudAnchor[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const _v = new Vector3(), _m = new Matrix4(), _box = new Box3(), _p = { x: 0, y: 0, w: 1 }, _at = { x: 0, y: 0 }
/** @internal The signs of goals, which rest with their goal. */ export const SIGNS = new WeakSet<object>()
/** What is to be done: as the game gave it, also where the display does not show it, as in a clip. */ interface Task { text: string; o: HudGoalOptions; lead?: Guide }
const call = <T>(v: T | (() => T)): T => typeof v === 'function' ? (v as () => T)() : v

/** The heads-up display of one player, or of everybody. */
export class Hud {
  /** Covers this player's part of the screen. */
  readonly el = div('ui-hud')
  /** @internal its size or contents changed */ dirty = true; /** @internal its part of the picture, in pixels of all of it */ area: Box = { l: 0, t: 0, r: 1, b: 1 }
  private world = div('ui-world'); private stacks = new Map<Spot, HTMLElement>(); private items = new Map<string, Item>(); private toasts = div('ui-toasts'); private marks: Mark[] = []; private signs: Sign[] = []; private lives = new Map<Entity, Life>(); private pops: Pop[] = []; private banners: (() => void)[] = []; private banned = false; private lessons: Lesson[] = []; private asked = new Map<string, number>()
  /** What it says goes by these names with the keeper of space: the warning, the messages, big lettering. */ private words = [{}, {}, {}] as const; private busyTill = 0; private now = 0; private check = 0; /** Whose health stands in the big bar. */ private chief?: Entity
  private pv = new Matrix4(); private aimEl?: HTMLElement; private aimed?: [Crosshair, HudCrosshairOptions]; private watch: ResizeObserver; private spare: Life[] = []
  constructor(readonly ui: Ui, readonly player: Player | null) {
    this.el.dataset.layer = this.world.dataset.world = this.world.dataset.off = ''; this.el.append(this.world, this.toasts); ui.el.insertBefore(this.el, ui.el.querySelector(':scope>.ui-talk,:scope>.ui-screen,:scope>.ui-wipe'))
    // The figures of a clock are not all as wide: a little less room than the widest needed so far moves nobody.
    const last = new WeakMap<Element, [number, number]>()
    this.watch = new ResizeObserver((list) => { for (const { target: e, contentRect: { width: w, height: h } } of list) { const was = last.get(e), off = (n: number, o: number) => n > o + 2 || n < o * 0.85 - 8 || !n !== !o; if (!was || off(w, was[0]) || off(h, was[1])) { last.set(e, [w, h]); this.dirty = true } } }); if (!player) { this.el.classList.add('ui-all'); if (ui.g.config.menu !== false && (ui.touch || ui.g.inputs.usesPointer)) this.pauseButton() }
  }
  private get g() { return this.ui.g }
  /** A calm picture: goal, counts and bars show for some seconds when they change and while Tab is held, names of places stand small in a corner. By itself so in first person and in dark looks; g.hud.calm = false keeps everything on the screen. */
  get calm(): boolean { const r = this.g.render.rigs[this.view]; return this._calm ?? (!!r && (r.mode === 'first' || this.ui.grave)) }
  set calm(v: boolean) { this._calm = v; for (const p of this.player ? [] : this.g.players) p.hud._calm = v }
  /** Messages are small, one at a time, and banners a line. By itself while somebody fights, races, aims or is hunted; g.hud.busy = true, false or () => boolean says so yourself, undefined leaves it to the engine. */
  get busy(): boolean { const own = this._busy ?? this.ui.huds[0]._busy; return own === undefined ? this.ui.lane || this.tense > 0 : !!(typeof own === 'function' ? this.read('busy', own) : own) }
  set busy(v: boolean | (() => boolean) | undefined) { this._busy = v }
  private _busy?: boolean | (() => boolean); /** Seconds for which the last sign of danger still counts. */ private tense = 0; /** Messages come one at a time. */ private one = false
  /** @internal */ _calm?: boolean; private lost = 0; private stood = new Vector3(); private peeks = false; private stocks = new Map<string, () => unknown>(); private hushed = false
  /** @internal what is left to throw, if the display counts it */ stock(): number | undefined { let n: number | undefined; for (const f of this.stocks.values()) { const v = Number(f()); if (isFinite(v)) n = (n ?? 0) + v } return n }
  /** Who shows itself and who rests. */
  private settle(dt: number) {
    const { g } = this, calm = this.calm, me = (this.player ?? g.player)?.entity as any, goal = this.items.get('goal'); this.el.classList.toggle('ui-calm', calm)
    this.peeks = !calm || g.inputs.devices.keys.on.is('Tab')
    // Whoever has found nothing and gone nowhere for a minute is told again.
    if (goal && me && !g.paused) { if (me.drawnAt.distanceToSquared(this.stood) > 144) { this.stood.copy(me.drawnAt); this.lost = 0 } if ((this.lost += dt) > 60) { this.lost = 0; goal.stir = 6 } }
    const aims = !!me?.gun && me.aiming > 0.3
    for (const [id, i] of this.items) { if (i.stir === undefined) continue; if (i.stir > 0) i.stir -= dt; const off = !this.peeks && i.stir <= 0 && !(aims && i.el.matches('.ui-count,.ui-text')); if (off !== !!i.quiet) i.el.classList.toggle('ui-rest', i.quiet = off); if (id === 'goal') this.hushed = off }
    if (!goal) this.hushed = false
  }
  /** Is somebody after them, or do they look down their sights? What was so a moment ago counts for a while. */
  private feel(dt: number) {
    const { g } = this; this.tense = Math.max(0, this.tense - dt)
    for (const p of this.player ? [this.player] : g.players) { const e = p.entity as any; if (!e?.alive || !p.local || p.bot) continue; if (e.aiming > 0.3 || p.data.$aims || g.time - (e.data.$hurtAt ?? -99) < 3 || (g.ai?.brains ?? []).some((b) => b.on && b.e.alive && b.level === 'alert' && b.target === e && !b.def?.peaceful && b.e.dist(e) < (e.arms ? 500 : 26))) this.tense = 2.5 }
    const { busy } = this, one = busy || this.small; this.toasts.classList.toggle('ui-brief', busy); if (one !== this.one) { this.one = one; this.pick() }
  }
  /** @internal What rests in a calm picture shows itself for so many seconds. */ stir(id: string, seconds: number) { const i = this.items.get(id); if (i) i.stir = Math.max(i.stir ?? 0, seconds) }
  /** @internal Somebody is after them, or they look down their sights. */ get hunted() { return this.tense > 0 }
  /** @internal The goal rests with its signs: a calm picture shows it only for a while. */ get rests() { return this.hushed }
  /** Which camera it belongs to. */ private get view() { return this.player ? Math.min(this.player.view, this.g.render.rigs.length - 1) : 0 }
  /** @internal Whoever speaks to everybody in a divided picture is heard in each part of it. */
  each(): Hud[] { const g = this.g; return !this.player && g.render.rigs.length > 1 ? g.players.filter((p) => p.local && !p.bot).slice(0, g.render.rigs.length).map((p) => p.hud) : [this] }

  // ---- places ----
  /**
   * Where the screen is free for good of bars, buttons, maps and <div data-solid>: { left, top, right, bottom } in pixels, as in g.render.toScreen().
   * player: in their part of a split screen. shape: width by height of what shall fit in large.
   */
  free(player?: Player | null, shape?: number): FreeRect {
    if (player && !player.hud) fail('g.hud.free(player) was given something that is not a player.', 'g.hud.free() is for the whole screen, g.hud.free(g.players[1]) for the part of the second player.')
    const h = player ? player.hud : this, { ui } = h; if (this.g.demo || (this.g as any).filming) { const [x, y, w, d] = h.rect(); return { left: x, top: y, right: x + w, bottom: y + d } } ui.seat()
    if (h.open?.stood !== ui.room.stood || h.open.shape !== shape || h.open.area !== h.area) { const { l, t, r, b } = ui.room.free(h.area, shape); h.open = { stood: ui.room.stood, shape, area: h.area, is: { left: l, top: t, right: r, bottom: b } } } return h.open.is
  }
  private open?: { stood: number; shape?: number; area: Box; is: FreeRect }
  /** Its part of the picture: left, top, width, height. */
  private rect(): [number, number, number, number] { const { g, ui } = this, [x, y, w, h] = this.player && g.render.rigs.length > 1 ? g.render.rects()[this.view] : [0, 0, ui.w, ui.h]; return [x, ui.h - y - h, w, h] }
  /** Where something goes that was asked to stand somewhere. Several people on one picture: everyone keeps to a corner of their own. In a divided one what all share stands over the seam, and in each part everything stands where it was asked to. */
  private corner(at: HudAnchor): HudAnchor {
    const parts = this.g.render.rigs.length > 1; if (at === 'center') return at
    return this.player ? parts ? at : CORNERS[this.player.index % 4] : parts ? at.startsWith('top') ? 'top' : at.startsWith('bottom') ? 'bottom' : at : at
  }
  private stack(at: Spot) {
    if (!(at in SIDE)) fail(`There is no place "${at}" on the screen.`, suggest(at, Object.keys(SIDE).filter((x) => x !== 'goal')))
    let s = this.stacks.get(at); if (!s) { this.stacks.set(at, s = div(`ui-at ui-at-${SIDE[at]}`)); this.el.insertBefore(s, this.toasts); this.watch.observe(s) } return s
  }
  private put(id: string, item: Item) { this.remove(id); if (item.want) { this.stack(item.want); this.lodge(item) } this.items.set(id, item); this.dirty = true; return item.el }
  /** Puts something into the stack where it belongs just now. */
  private lodge(i: Item) {
    const c = this.corner(i.want!), seam = !this.player && this.g.render.rigs.length > 1, at: Spot = i.el.matches('.ui-goal') && !seam ? 'goal' : seam && i.el.matches('.ui-map') && this.g.render.rigs.length > 2 ? 'center' /* where all four meet */ : c; if (at === i.at) return
    i.at = at; const s = this.stack(at), P = this.player, whose = P && this.g.render.rigs.length < 2 && this.g.players.length > 1 ? P : undefined; s.classList.toggle('ui-whose', !!whose); if (whose) { s.dataset.who = inTheirs(whose.name); s.style.setProperty('--own', whose.color) } /* several people on one picture: whose corner is it? */ if (at.startsWith('bottom')) s.insertBefore(i.el, s.firstChild); else s.appendChild(i.el); i.el.classList.toggle('ui-flip', c.endsWith('right'))
  }
  /** What can be done without where there is no room for all: the map first, the health and the boss last. */ private weight(i: Item) { const at = ['ui-map', 'ui-text', 'ui-count', 'ui-html', 'ui-slots', 'ui-goal', 'ui-timer', 'ui-bar'].findIndex((c) => i.el.classList.contains(c)); return at < 0 || i.el.classList.contains('ui-boss') ? 9 : at }
  /** @internal what this display has no room for, by name */ get left(): string[] { return [...this.items].filter(([, i]) => i.el.classList.contains('ui-thin')).map(([id]) => id) }
  /** Reads a value of the game's, and says which one it was when that goes wrong. */
  private read(id: string, f: () => any) { const v = guard(`g.hud '${id}'`, f); if (typeof v === 'number' && Number.isNaN(v)) { report(new Error(`g.hud '${id}': its value is NaN.\n  Fix: the function you gave it reads something that is not a number yet.`)); return 0 } return v }

  // ---- bars, counters, text ----
  /** A bar that follows a value, with a trail where it shrinks and a pulse when it is low. Give an entity instead of options to show its health. */
  bar(id: string, o: HudBarOptions | Entity | (() => number)): HTMLElement {
    if (typeof o === 'function') o = { value: o }; if (o instanceof Entity) { const e = o; o = { value: () => e.hp, max: () => e.maxHp, icon: 'heart' } }
    check(o, 'HudBarOptions', `g.hud.bar('${id}')`); const opt = o, col = o.color ?? (o.icon === 'heart' || !o.icon && /health|life|hp/i.test(id) ? 'var(--g-bad)' : 'var(--g-accent)')
    const el = div(`ui-it ui-bar ${o.number ? 'ui-told' : ''}`, `${this.ui.icon(o.icon)}${o.label ? `<span class="ui-lab">${esc(o.label)}</span>` : ''}<div class="ui-track"><div class="ui-trail"></div><div class="ui-fill"></div>${o.segments ? '<div class="ui-seg"></div>' : ''}${o.number ? '<div class="ui-n"></div>' : ''}</div>`), q = (c: string) => el.querySelector<HTMLElement>(c)!, fill = q('.ui-fill'), trail = q('.ui-trail'), number = o.number ? q('.ui-n') : null
    el.style.setProperty('--c', col); if (o.width) el.style.setProperty('--w', String(o.width)); if (o.segments) el.style.setProperty('--s', String(o.segments))
    let now = -1, want = 0, late = 0, hold = 0, fa = '', ta = '', tx = '', low = false; const min = o.low ?? 0.25, way = text.rtl ? -100 : 100 /* it empties towards the end of a line */
    const item: Item = { stir: o.keep ? undefined : 6, el, want: o.at ?? 'top-left', update: (dt) => {
      const v = this.read(id, opt.value), max = opt.max === undefined ? 1 : this.read(id, () => call(opt.max!)), k = max > 0 ? v >= max ? 1 : clamp(v / max) || 0 /* not a number yet */ : 0
      if (now < 0) now = late = want = k
      if (item.stir !== undefined && k !== want && (Math.abs(k - want) > 0.015 || Math.floor(k * 4) !== Math.floor(want * 4)) || low && k > 0) item.stir = Math.max(item.stir ?? 0, 3.5); if (o.keep) item.stir = undefined
      if (k !== want) { if (k < want) hold = 0.4; want = k; const l = min > 0 && k <= min; if (l !== low) { el.classList.toggle('ui-low', low = l); if (l && k > 0 && opt.icon === 'heart' && late > 0 && !this.g.over && !this.calm) this.warning(this.ui.shell.word('lowhealth'), { icon: 'heart' }) } }
      now = Math.abs(now - want) < 0.002 ? want : damp(now, want, 18, dt); if (hold > 0) hold -= dt; else late = late > now ? Math.max(now, late - dt * 0.8) : now; if (late < now) late = now
      const a = `translateX(${((now - 1) * way).toFixed(1)}%)`, b = `translateX(${((late - 1) * way).toFixed(1)}%)`; if (a !== fa) fill.style.transform = fa = a; if (b !== ta) trail.style.transform = ta = b
      if (number) { const s = num(Math.ceil(v) || 0); if (s !== tx) number.textContent = tx = s }
    } }; return this.put(id, item)
  }
  /** A number with an icon: coins, kills, ammunition. It hops when it changes. */
  count(id: string, o: HudCountOptions | (() => number | string)): HTMLElement {
    if (typeof o === 'function') o = { value: o }; check(o, 'HudCountOptions', `g.hud.count('${id}')`); const icon = o.icon ?? (/^(wave|point)s?$/.test(id) ? undefined /* both are hands */ : [id, id.replace(/s$/, '')].find((n) => this.ui.has(n))), el = div('ui-it ui-count', `${this.ui.icon(icon)}<span class="ui-v"></span>${o.label ? `<span class="ui-lab">${esc(o.label)}</span>` : ''}`), v = el.querySelector<HTMLElement>('.ui-v')!; if (o.color) el.style.setProperty('--c', o.color)
    if (icon) { const title = o.label ?? id.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()); this.ui.lore.set(`count:${id}`, { title, icon, color: o.color }) }
    const text = document.createTextNode(''), more = document.createElement('small'); v.append(text, more); let was: any, shown = 0, s = '', m = ''; const O = o; if (/bottle|stone|rock|cans?$|flare|brick|throw|grenade/i.test(`${id} ${icon ?? ''}`)) this.stocks.set(id, () => O.value()); else this.stocks.delete(id)
    const item: Item = { stir: o.keep ? undefined : 6, el, want: o.at ?? 'top-right', update: (dt) => {
      const n = this.read(id, o.value), max = o.max === undefined ? undefined : this.read(id, () => call(o.max!))
      if (n !== was) { if (item.stir !== undefined && was !== undefined) item.stir = 4; if (was === undefined || typeof n !== 'number') shown = +n || 0; else v.animate?.([{ transform: 'none' }, { transform: `scale(${n > was ? 1.28 : 0.84})` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); was = n }
      if (typeof n === 'number') shown = Math.abs(shown - n) < 0.6 || !isFinite(shown - n) ? n : damp(shown, n, 14, dt)
      const t = typeof n !== 'number' ? String(n ?? '') : o.format ? String(this.read(id, () => o.format!(shown === n ? n : Math.round(shown)))) : num(shown === n ? n : Math.round(shown)); if (t !== s) text.data = s = t
      const x = max === undefined ? '' : ` / ${typeof max === 'number' ? num(max) : max}`; if (x !== m) more.textContent = m = x
    } }; return this.put(id, item)
  }
  /** Words on the screen. *word* stands out, [jump] shows the button. */
  text(id: string, o: HudTextOptions | string | (() => string)): HTMLElement {
    const opt: HudTextOptions = typeof o === 'string' || typeof o === 'function' ? { value: o } : check(o, 'HudTextOptions', `g.hud.text('${id}')`), el = div(`ui-it ui-text ${cls(opt.size)}`, `${this.ui.icon(opt.icon)}<span></span>`), v = el.lastElementChild as HTMLElement; if (opt.color) el.style.color = opt.color; let s: string | undefined
    const item: Item = { stir: opt.keep || opt.size === 'big' || opt.size === 'huge' || opt.at === 'center' ? undefined : 6, el, want: opt.at ?? 'top', update: () => { const t = String(typeof opt.value === 'function' ? this.read(id, opt.value) ?? '' : opt.value); if (t !== s) { if (item.stir !== undefined) item.stir = 4.5; v.innerHTML = this.ui.rich(s = t, this.player ?? undefined); el.classList.toggle('ui-hide', !t) } } }; return this.put(id, item)
  }
  /** A clock: counts up, or down with from. Taking it away, or starting it again, also calls off what it would have done. */
  timer(id: string, o: HudTimerOptions | number = {}): HTMLElement {
    if (typeof o === 'number') o = { from: o }; check(o, 'HudTimerOptions', `g.hud.timer('${id}')`); const { g } = this, t0 = g.time, end = o.from !== undefined && o.done && !g.demo ? g.after(o.from, o.done) : undefined, el = div('ui-it ui-timer', `${this.ui.icon(o.icon)}${o.label ? '<small class="ui-lab"></small>' : ''}<span></span>`), v = el.lastElementChild as HTMLElement, word = el.querySelector('small'); let s = '', w = '', tick = -1, late = false
    return this.put(id, { el, want: o.at ?? 'top', gone: () => end?.cancel(), update: () => {
      if (word) { const l = typeof o.label === 'function' ? this.read(id, o.label) : o.label!; if (l !== w) { word.textContent = w = l; word.hidden = !l } }
      const down = o.from !== undefined, t = Math.max(0, o.value ? this.read(id, o.value) : down ? o.from! - (g.time - t0) : g.time - t0), whole = down ? Math.ceil(t) : Math.floor(t), last = down && t <= (o.warn ?? 10) && t > 0
      const x = clock(whole); if (x !== s) v.textContent = s = x; if (last !== late) el.classList.toggle('ui-late', late = last); if (last && whole !== tick && !this.g.over) { tick = whole; this.ui.sound('tick'); if (whole <= 5) this.warning(num(whole), { seconds: 1.05 /* until the next: else messages that wait would flash in between */ }) }
    } })
  }
  /**
   * What there is to do. Say where, and g.guide leads there: g.hud.goal('Talk to the miller', { at: miller }). Or what it is about, and it marks and counts what is left: { of: 'key', done: (k) => k.data.wound }. A function shows your own progress: () => `${n} / 3`. null ends it.
   */
  goal(text: string | null, value?: (() => string | number) | HudGoalOptions): void {
    const o: HudGoalOptions = typeof value === 'function' ? { value } : check(value, 'HudGoalOptions', 'g.hud.goal') ?? {}, left = (o: HudGoalOptions) => o.of === undefined ? undefined : this.leftOf(o)
    if (o.of !== undefined && typeof o.of !== 'string' && !Array.isArray(o.of)) fail('g.hud.goal() was not told what it is about.', "Give a tag or a list: g.hud.goal('Wind the keys', { of: 'key', done: (k) => k.data.wound }).")
    if ('at' in o && o.at === undefined) fail(`g.hud.goal(${JSON.stringify(text)}, { at }): at is undefined.`, 'Make the thing first and give it then. null says that the player has to find it.')
    const T = this.task, same = T?.text === text, old = this.items.get('goal') as Goal | undefined; if (same) T!.o = o; else { T?.lead?.remove(); this.task = text ? { text, o } : undefined } if (this.task) this.lead(this.task)
    if (same && old) { old.more = o.value; if (o.of !== undefined && old.hunt) old.hunt.o = o; else { old.hunt?.stop(); old.hunt = left(o) } return }
    if (old) { old.el.classList.add('ui-done'); old.el.querySelector('.ui-ic')!.innerHTML = this.ui.icon('check'); this.items.delete('goal'); old.gone?.(); this.ui.later(1.1, () => { old.el.remove(); this.dirty = true }) }
    this.lost = 0; if (!text || this.g.attract?.now || this.g.challenge && !this.g.challenge.round) return // a clip has none, and a challenge one of its own
    const el = div('ui-it ui-goal', `${this.ui.icon('flag')}<span>${this.ui.rich(text, this.player ?? undefined)}<b></b></span>`), b = el.querySelector('b')!; let s = ''
    const item: Goal = { el, stir: 6, want: 'top-left', hunt: left(o), more: o.value, gone: () => item.hunt?.stop(), update: (dt) => { const own = item.more ? String(this.read('goal', item.more) ?? '') : undefined, n = item.hunt?.look(dt) ?? '', t = own ?? n; if (t !== s) { item.stir = 6; this.lost = 0; if (s) b.animate?.([{ transform: 'scale(1.4)' }, { transform: 'none' }], { duration: 300 }); b.textContent = s = t } } }
    this.remove('goal'); this.put('goal', item); el.animate?.([{ opacity: 0, transform: 'translateX(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)' })
  }
  /** @internal The goal in the words of now. */ reword() { const b = this.items.get('goal')?.el.querySelector('span>b'), s = b?.parentElement; if (!s || !this.task) return; s.innerHTML = this.ui.rich(this.task.text, this.player ?? undefined); s.append(b) }
  private task?: Task
  /** Leads to where the goal is to be done. Whoever has called g.guide() since then is not disturbed. */
  private lead(T: Task) { const { at, route, icon, color, r } = T.o; if (at === undefined || at === null || at instanceof Entity && !at.alive) { T.lead?.remove(); T.lead = undefined } else if (T.lead?.alive) T.lead.to(at, r); else T.lead = this.g.guide.goal(at, { route, icon, color, r, player: this.player ?? undefined }) }
  /** @internal Takes the goal away without a tick: it was not reached. */
  unset() { this.task?.lead?.remove(); this.task = undefined; this.remove('goal') }
  /** @internal Does anything show where the goal is: a sign, a guide, a map with what it is about? Or need nothing show it? For the tools. */
  get leads(): boolean { const T = this.task, { g } = this; return !T || T.o.at !== undefined || T.o.of !== undefined || !!g.guide.of(this.player ?? g.player) || g.ui.huds.some((h) => h.marks.some((m) => m.alive && m.to) || [...h.items.values()].some((i) => i.tags?.some((t) => t !== 'enemy' && g.count(t) > 0))) }
  /** @internal The goal as it was given, for whoever puts another in its place for a while. */ get given(): { text: string; o: HudGoalOptions } | undefined { return this.task && { text: this.task.text, o: this.task.o } }
  /** @internal What of the goal is still to be done, and how, for whoever plays by himself. */
  get wanted(): { text: string; things: (Entity | Place)[]; o: HudGoalOptions } | undefined {
    const T = this.task; if (!T) return; const { of, done, at } = T.o, open = (x: Entity | Place) => !(x instanceof Entity && !x.alive) && !(done && this.read('goal', () => done(x))), to = at && T.lead?.at(this.player ?? this.g.player)
    return { text: T.text, o: T.o, things: to ? [to] : of === undefined ? [] : (typeof of === 'string' ? this.g.all(of) as Entity[] : of).filter(open) }
  }

  /** @internal Follows the things a goal is about: who is left, their signs, and how many are done. */
  leftOf(o: HudGoalOptions, whose = 'g.hud.goal()'): Hunt {
    const { g } = this, known: (Entity | Place)[] = [], signs = new Map<Entity | Place, { sign: { remove(): void }; o: HudMarkerOptions }>(), at = new Vector3(); let wait = 0, said = '', had = -1
    const far = (x: Entity | Place) => { const eye = g.render.rigs[this.view].three.position; let least = Infinity; if (x instanceof Entity) at.copy(x.drawnAt); else toVec(x, at, (a, b) => g.groundAt(a, b), 'g.hud.goal of'); for (const p of this.player ? [this.player] : g.players) if (p === g.player || p.local && !p.bot) least = Math.min(least, at.distanceToSquared(p.entity?._ob.position ?? eye)); return least }
    // Lists are often written anew on every step: the same place is still the same one.
    const same = (a: any, b: any) => a === b || (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => v === b[i]) : !!a?.isVector3 && !!b?.isVector3 && a.equals(b)); let tag: unknown, none = 0
    const hunt = { o, stop: () => { for (const s of signs.values()) s.sign.remove(); signs.clear() }, look: (dt: number) => {
      if ((wait -= dt) > 0) return said; wait = 0.12; const { of = [], done, icon = 'arrow_down', color } = hunt.o
      if (typeof of === 'string') { if (tag !== of) { tag = of; known.length = none = 0 } if (!known.length && none >= 0 && (none += 0.12) > 5) { none = -1; warn(`${whose} is about "${of}", but nothing with that tag has been there for 5 seconds.`, suggest(of, [...(g as any).byTag.keys()]) || `Give the things tag: '${of}', or a list: { of: [door, [4, 12]] }.`) } for (const e of g.all(of)) if (!known.includes(e)) known.push(e) } else { const now = of.map((x) => known.find((k) => same(k, x)) ?? x); known.length = 0; known.push(...now) }
      const open = known.filter((x) => !(done ? this.read('goal', () => done(x)) : x instanceof Entity && !x.alive) && !(x instanceof Entity && !x.alive)), near = open.map((x) => ({ x, d: far(x) })).sort((a, b) => a.d - b.d).slice(0, 6)
      for (const [x, s] of signs) if (!near.some((n) => n.x === x)) { s.sign.remove(); signs.delete(x); if (!open.includes(x) && x instanceof Entity && x.alive) this.popup(x, '', { icon: 'check', color: this.ui.current.good, size: 1.5 }) }
      near.forEach(({ x }, i) => { let s = signs.get(x); if (!s) { const so: HudMarkerOptions = { icon, color }; SIGNS.add(so); signs.set(x, s = { o: so, sign: this.marker(x as Entity, so) }) } s.o.edge = !i })
      if (had >= 0 && open.length < had) this.ui.sound('ui_ok'); had = open.length; return said = known.length > 1 ? `${num(known.length - open.length)} / ${num(known.length)}` : ''
    } }; return hunt
  }

  /** @internal A part of a kit's own that floats over the world, in this player's part of the picture. Whoever hangs it there moves it. */ float(el: HTMLElement) { this.world.append(el) }
  /** @internal the goal as it can be written down, for a checkpoint */ get quest(): { text: string; of?: string | number[][]; at?: string | number[] } | undefined {
    const T = this.items.has('goal') ? this.task : undefined; if (!T) return; const { text, o: { of, done, at } } = T, flat = (x: Entity | Place) => toVec(x, new Vector3(), (a, b) => this.g.groundAt(a, b)).toArray(), list = Array.isArray(at) && typeof at[0] !== 'number'
    return { text, ...(typeof of === 'string' && !done ? { of } : Array.isArray(of) && !done && !of.some((x) => x instanceof Entity) ? { of: of.map(flat) } : {}), ...(typeof at === 'string' ? { at } : at && typeof at === 'object' && !list && !(at instanceof Entity) ? { at: flat(at as Place) } : {}) }
  }
  /** @internal what the player should do, for How to play */ get aim(): string | undefined { return this.items.has('goal') ? this.task?.text : undefined }

  // ---- messages ----
  private line: Note[] = []; /** Those of them that can be seen. */ private on: Note[] = []; private muted = 0
  /** Tells it in every part of a divided picture, not across the seam. */
  /** Whose display this is sits nowhere near it: a computer player, or somebody at another machine. What is said to them alone would only mislead whoever does look. */ private get unread() { const p = this.player; return !!p && (p.bot || !p.local) }
  private halves(tell: (h: Hud) => void) { const all = this.each().filter((h) => h !== this); all.forEach(tell); return all.length > 0 }
  /** @internal Nothing is said for some seconds: something large stands there. */ mute(seconds: number) { this.muted = seconds; this.pick() }
  /** @internal rank: 1 news, 2 what happened to me, 3 laps, 4 what decides the race */
  say(html: string, o: { rank?: number; seconds?: number; kind?: string; cls?: string } = {}): HTMLElement { const el = div(o.cls ?? `ui-toast ${cls(o.kind)}`, html); this.queue(el, o.rank ?? 1, o.seconds ?? 2.2); return el }
  /** @internal Takes back what is over before it was read: the line of a banner by its title, or all lines of a kind. */ unsay(what: string | { cls: string }) { for (const n of this.line.filter(({ el }) => typeof what === 'object' ? el.matches(what.cls) : el.matches('.ui-strip') && el.firstElementChild?.textContent === what)) this.drop(n); this.pick() }
  private queue(el: HTMLElement, rank: number, seconds: number) {
    this.toasts.insertBefore(el, this.line.find((x) => x.rank < rank && rank > 2)?.el ?? null); this.ui.flow(el); const n: Note = { el, rank, left: seconds, seen: 0, wait: 0 }; this.line.push(n); this.ui.swipes.note(el, () => { this.drop(n); this.pick() })
    // At leisure the newest is read at once. In a hurry they wait for each other: see run().
    if (!this.one) while (this.line.length > (this.calm ? 1 : 2)) this.drop(this.line[0]); this.pick()
  }
  /** Decides who is seen: two at leisure, one in a hurry or on a small screen, the most important first. A lesson waits for the news, and a warning comes before all. */
  private pick() {
    const most = this.muted > 0 || this.alarm ? 0 : this.one ? 1 : 2, was = this.on, at = most && this.one ? this.next() : undefined
    if (at && was[0] && was[0] !== at) { if (was[0].left < 0.9) this.drop(was[0]); else was[0].wait = 0 }
    this.on = most && this.one ? at ? [at] : [] : most ? this.line.slice(-most) : []; for (const n of this.line) n.el.classList.toggle('ui-hide', !this.on.includes(n))
    this.items.get('$hint')?.el.classList.toggle('ui-hide', !most || this.on.length >= most); this.ui.room.turn++
  }
  /** Whoever stands there may be read for a second, unless something matters more. */
  private next(): Note | undefined {
    const on = this.on[0]; let best = on && this.line.includes(on) ? on : undefined; if (best && best.seen > 1.1) for (const n of this.line) if (n.rank === best.rank && n.wait < best.wait + 1e3 && n !== best) best = n
    for (const n of this.line) if (!best || n.rank > best.rank) best = n; return best
  }
  private drop(n: Note) { this.line = this.line.filter((x) => x !== n); this.on = this.on.filter((x) => x !== n); n.el.remove() }
  private run(dt: number) {
    let turn = this.muted > 0 && (this.muted -= dt) <= 0; const shut = this.muted > 0 || !!this.alarm
    for (const n of [...this.line]) {
      if (this.on.includes(n)) { n.left -= dt; n.seen += dt; if (n.left <= 0) { turn = true; if (this.line.length > 1 || this.one) this.drop(n); else { this.line = []; this.on = []; n.el.classList.add('ui-out'); this.later(0.2, () => { n.el.remove(); this.ui.room.turn++ }) } } }
      else if ((n.wait += dt) > (shut ? 4 : 1.6 + n.rank) && (!shut || n.rank < 3)) this.drop(n)
    }
    if (turn || !this.on.length && this.line.length && !shut || this.one && this.on[0]?.seen > 1.1 && this.line.length > 1) this.pick()
  }
  /**
   * Teaches while playing: one line with one lesson, gone once it is done. g.hud.hint('[jump] twice to fly') goes when jump has been used; { done: () => bell.data.awake } when you say so; { when: () => hero.dist(gap) < 5, once: 'fly' } waits for its moment.
   * A new one comes before an older one, which returns after it. Await it to go on when it is done, or another took its place. null ends all. Several in a row: g.lessons.
   */
  hint(text: string | null, o: HudHintOptions = {}): Promise<void> {
    check(o, 'HudHintOptions', 'g.hud.hint'); const { g } = this; if (g.demo) return new Promise(() => { /* nobody learns anything behind the title */ }); if (g.attract?.now || g.challenge && !g.challenge.round) return g.wait(0.1) // in a clip the computer knows already, and a challenge says what there is to do
    if (!text) { for (const l of this.lessons.splice(0)) l.end(); this.teach(); return Promise.resolve() }
    // Called on every step while a player stands somewhere: what they have learned does not come back until they return.
    const last = this.asked.get(text), old = this.lessons.find((l) => l.text === text); this.asked.set(text, g.time); if (old) { old.o = o; return old.told } if (last !== undefined && g.time - last < 0.5 || o.once && knows(g, o.once)) return Promise.resolve()
    const acts = [...text.matchAll(/\[(\w+)\]/g)].map((m) => m[1]).filter((n) => n === 'move' || n === 'look' || g.inputs.index.has(n)); let end!: () => void; const told = new Promise<void>((r) => { end = () => { g.clock.woke = true; r() } })
    for (const [, n] of text.matchAll(/\[(\w+)\]/g)) if (!acts.includes(n)) warn(`g.hud.hint(${JSON.stringify(text)}): the game has no button called "${n}".`, suggest(n, ['move', 'look', ...g.inputs.index.keys()]))
    // One without an end of its own only stays until the next. Whoever waits for it goes on.
    const wait = this.lessons.filter((l) => l.early), keep = [...wait, ...this.lessons.filter((l) => !l.early && (l.o.done || l.acts.length)).slice(-3)]; for (const l of this.lessons) if (!keep.includes(l)) l.end(); this.lessons = keep; keep.push({ early: !!o.when, text, o, acts, used: new Set(), went: 0, t: 0, end, told }); this.teach(); return told
  }
  /** @internal Shows a lesson once more that has gone after a while without being done. False: there is none. */
  remind(text: string): boolean { const l = this.lessons.find((x) => x.text === text); if (!l) return false; if (l.quiet || l.away) { l.quiet = l.away = undefined; l.t = 0; this.teach() } return true }
  /** @internal They have done it before anybody explained it: the lesson need not come any more. */
  known(text: string, once: string) { learn(this.g, once); const l = this.lessons.find((x) => x.early && x.text === text); if (l) { this.lessons.splice(this.lessons.indexOf(l), 1); l.end() } }
  /** @internal the picture was divided, or is whole again */ divided() { this.dirty = true; if (this.aimed && !this.player) this.crosshair(...this.aimed); this.teach(); for (const s of this.signs) this.stick(s) }
  /** Shows the lesson of now, never more than one. What everybody shall learn is counted here and shown in each part of a divided picture. */
  private teach() {
    if (!this.player && this.each()[0] !== this) { this.remove('$hint'); for (const h of this.each()) h.teach(); return }
    const top = (l: Lesson[]) => l.filter((x) => !x.early && !x.quiet && !x.away?.has(this)).pop(), l = top(this.lessons) ?? (this.player && this.g.render.rigs.length > 1 ? top(this.ui.huds[0].lessons) : undefined), old = this.items.get('$hint') as any; if (old?.lesson === l) return
    if (!l) { if (old) { old.lesson = null; old.el.classList.add('ui-out'); this.later(0.25, () => { if (this.items.get('$hint') === old) this.remove('$hint') }) } return }
    const el = div('ui-it ui-hint', `${this.ui.icon(l.o.icon)}<span>${this.ui.rich(l.text, this.player ?? undefined)}</span>${l.o.note ? `<small>${esc(l.o.note)}</small>` : ''}`); this.put('$hint', { el, lesson: l } as any); this.toasts.insertBefore(el, this.toasts.firstChild); this.ui.swipes.note(el, () => { (l.away ??= new Set()).add(this); this.remove('$hint'); this.teach() }); this.pick()
  }
  /** Takes the lesson that is over off the display; a moment longer if it can be seen that it was done. */
  private learnt(l: Lesson, done: boolean) {
    for (const h of this.each()) { const it = h.items.get('$hint') as any; if (it?.lesson !== l) continue; it.lesson = null; if (done) { it.el.classList.add('ui-done'); this.ui.sound('ui_ok') } h.later(done ? 0.55 : 0, () => { if (h.items.get('$hint') === it) h.teach() }) }
  }
  /** @internal lessons end in game time, so that rules may wait for them */
  tick(dt: number) {
    if (!this.lessons.length || this.ui.talk.busy && !this.ui.shell.online) return
    for (const l of this.lessons.filter((x) => x.early && !!guard('g.hud.hint when', x.o.when!))) { l.early = false; this.lessons.splice(this.lessons.indexOf(l), 1); this.lessons.push(l); this.teach() }
    const top = this.lessons.filter((x) => !x.early && !x.quiet).pop()
    for (const l of [...this.lessons]) {
      if (l.early) continue
      for (const n of l.acts) if (!l.used.has(n)) for (const p of this.player ? [this.player] : this.g.players) { if (p.bot) continue; const i = p.input; if (n === 'move' ? i.dir.lengthSq() > 0.1 && (l.went += dt) > 0.35 : n === 'look' ? Math.abs(i.look.x) + Math.abs(i.look.y) > 1e-4 && (l.went += dt) > 0.35 : i._does(n)) l.used.add(n) }
      // Its time only runs while it can be read, but what is done meanwhile is done.
      const seen = l === top || !!l.quiet; if (seen) l.t += dt; const { done, seconds } = l.o, did = done ? !!guard('g.hud.hint done', done) : l.acts.length > 0 && l.used.size === new Set(l.acts).size
      const over = did ? !seen || l.t > (done ? 0.7 : 1.6) : !done && !l.acts.length && l.t > (seconds ?? Math.min(12, 2.4 + sourceOf(l.text).length / 15 /* the same on every machine of a round, whatever language it shows */))
      // Nobody reads the same line for a whole lap: it goes, and what waits for it to be done goes on waiting.
      if (!over && !(seconds && l.t > seconds)) { if (!l.quiet && !seconds && l.t > 12) { l.quiet = true; this.teach() } continue }
      if (did && l.o.once) learn(this.g, l.o.once); this.lessons.splice(this.lessons.indexOf(l), 1); l.end(); this.learnt(l, did)
    }
  }
  private alarm?: { el: HTMLElement; text: string; until: number }
  /** Something the player must know now: g.hud.warning('Wrong way!'). It has a place of its own that nothing else covers, and hints step aside for it. Call it on every step for as long as it is true, or once. null takes it away. Low health and the last seconds of a clock warn by themselves. */
  warning(text: string | null, o: HudWarningOptions = {}): void {
    check(o, 'HudWarningOptions', 'g.hud.warning'); if (this.g.demo || this.unread && text !== null || this.halves((h) => h.warning(text, o))) return; const old = this.alarm, until = this.now + (o.seconds ?? (old?.text === text ? 0.35 : 1.6)); if (old && old.text === text) { old.until = Math.max(old.until, until); return }
    old?.el.remove(); this.alarm = undefined; if (text) { const el = div(`ui-alarm ${text.length < 3 ? 'geco-count' : ''}`, `${text.length < 3 && !o.icon ? '' : this.ui.icon(o.icon ?? 'warning')}<span>${this.ui.rich(text, this.player ?? undefined)}</span>`); this.el.appendChild(el); this.alarm = { el, text, until } } this.pick()
  }
  /** A short message at the top that goes away by itself. */
  toast(text: string, o: HudToastOptions = {}): void {
    check(o, 'HudToastOptions', 'g.hud.toast'); if (this.g.demo || this.unread || this.g.challenge?.state === 'ready' || this.halves((h) => h.toast(text, o))) return; const { one } = this
    const icon = o.icon ?? { good: 'check', warn: 'warning', bad: 'warning', info: undefined }[o.kind ?? 'info']; this.queue(div(`ui-toast ${cls(o.kind)}`, `${this.ui.icon(icon)}<span>${this.ui.rich(text, this.player ?? undefined)}</span>`), o.kind === 'bad' || o.kind === 'warn' ? 2 : 1, one ? Math.min(2.4, o.seconds ?? 2.2) : o.seconds ?? 2.8)
  }
  /** Big lettering across the picture: g.hud.banner('Wave 3', 'Fliers incoming'). It soon becomes a line at the top, in a fight, race or hunt at once; { hold: true } stops the game for it instead. Several wait for each other. Await it to go on after. */
  banner(title: string, text = '', o: HudBannerOptions | number = {}): Promise<void> {
    const { g, ui } = this; if (g.demo) return new Promise(() => { /* the title has lettering of its own */ }); if (g.challenge?.state === 'ready') return g.wait(0.1) // and so has a challenge before it starts
    const { seconds = 2.2, hold = false } = typeof o === 'number' ? { seconds: o } : check(o, 'HudBannerOptions', 'g.hud.banner'), stop = hold && !ui.shell.online; let told!: () => void
    // Who waits for it does so in game time, which is the same on every machine.
    const read = stop ? new Promise<void>((r) => { told = r }) : g.wait((this.busyTill = Math.max(g.time, this.busyTill) + seconds) - g.time)
    if (hold && !stop) for (const p of g.players) { const e: any = p.entity; if (!e || e.steers === false) continue; e.steers = false; e.move?.({ x: 0, z: 0 }); e.safe = Math.max(e.safe ?? 0, seconds); g.after(seconds, () => { e.steers = true }) }
    if (this.unread) return read; if (hold || (g as any).filming) this.large(title, text, seconds, true, stop ? told : undefined); else { const all = this.each(); for (const h of all) h.letter(title, text, seconds, all.length > 1) } return read
  }
  /** @internal The name of a place that somebody has come to for the first time: large for two seconds where nobody is in a hurry, on a phone as well, and a line for four more. In a divided picture only his own part has it. All others read small who it was. */
  arrives(title: string, line: string, p: Player) {
    const { g } = this; if (g.demo || g.challenge?.state === 'ready') return; const all = this.each(); for (const h of all) if (p.local && !p.bot && (all.length < 2 || h.player === p)) h.letter(title, line, 6, false, 2); else h.toast(text`${p.name} has found ${title}` /* another player has come to a place */, { icon: 'map' })
  }
  /** Large for a second where nobody is in a hurry and there is room for it, else a line at once. A word for a second, as in a countdown, is meant to be large. big: for so many seconds, on a small screen too. */
  private letter(title: string, text: string, seconds: number, part: boolean, big?: number) {
    if (this.calm) this.place(title, text, Math.max(3.4, seconds)); else if (seconds > 1.2 && (this.busy || part || !big && (this.small || this.ui.phone))) this.strip(null, title, text, Math.max(1.6, seconds)); else this.large(title, text, seconds, false, undefined, big)
  }
  private lettering?: Lettering
  /** stays: it is large to its end. told: the game stands still until then. wide: seconds for which it is large, if not one. */
  private large(title: string, text: string, seconds: number, stays = false, told?: () => void, wide = text ? 1.15 : 0.95) {
    const { g, ui } = this, big = stays ? seconds : Math.min(seconds, wide), later = told ? (s: number, fn: () => void) => void ui.later(s, fn) : (s: number, fn: () => void) => this.later(s, fn), begin = () => {
      const go = told ? ui.hold() : undefined, t0 = this.now
      // One that is soon a line stands there at once: many themes take longer than that to write it.
      const el = div('ui-banner'), next = () => { this.banned = false; this.lettering = undefined; ui.room.turn++; this.banners.shift()?.() }, letters = (most: number, high: number) => ui.shell.letters(title, Math.min(most, 720 * this.u), Math.min(high, 112 * this.u), { rows: 2, align: 'center', arc: 0 }, stays).el
      let gone = false; const leave = () => { if (gone) return; gone = true; el.classList.add('ui-out'); this.lettering = undefined; ui.room.turn++; later(0.24, () => { el.remove(); if (go) { go(); ui.boxes.answer(told!) } next() }) }, brief = (at?: HTMLElement) => { if (gone) return; gone = true; if (!at) el.remove(); this.strip(at ?? null, title, text, Math.max(1.4, seconds - this.now + t0)); next() }
      if (text) el.appendChild(div('', ui.rich(text, this.player ?? undefined), 'p')); this.el.appendChild(el); this.banned = true; this.lettering = { el, letters, stays, brief }; ui.room.turn++; later(big, () => { if (seconds - big < 0.3 || (g as any).filming) leave(); else brief(el) })
    }
    if (this.banned) this.banners.push(begin); else begin()
  }
  /** The name of a place or a chapter, small in a corner. */
  private place(title: string, text: string, seconds: number) { const el = div('ui-it ui-place', `<b>${esc(title)}</b>${text ? `<span>${this.ui.rich(text, this.player ?? undefined)}</span>` : ''}`); this.put('$place', { el, want: this.ui.touch ? 'top-left' : 'bottom-left', passes: true }); this.later(seconds, () => { if (this.items.get('$place')?.el !== el) return; el.classList.add('ui-rest'); this.later(0.6, () => { if (this.items.get('$place')?.el === el) this.remove('$place') }) }) }
  /** What a banner shrinks to while somebody plays: a line at the top edge, first among the messages. */
  private strip(big: HTMLElement | null, title: string, text: string, seconds: number) {
    const from = big?.querySelector('.ui-tl')?.getBoundingClientRect(), el = div('ui-strip', `<b>${esc(title)}</b>${text ? `<span>${this.ui.rich(text, this.player ?? undefined)}</span>` : ''}`); big?.remove(); if (!this.one) for (const n of [...this.line]) if (n.el.matches('.ui-strip')) this.drop(n); this.queue(el, 3, this.one ? Math.min(3, seconds) : seconds); this.ui.seat()
    const to = el.getBoundingClientRect(), move = { duration: from ? 340 : 300, easing: 'cubic-bezier(.3,.8,.3,1)' }; if (!to.width) return
    if (from) el.animate?.([{ transform: `translate(${(from.left + from.width / 2 - to.left - to.width / 2).toFixed(0)}px,${(from.top + from.height / 2 - to.top - to.height / 2).toFixed(0)}px) scale(${Math.min(3, from.height / Math.max(1, to.height)).toFixed(2)})`, opacity: 0.5 }, { transform: 'none', opacity: 1 }], move); else el.animate?.([{ transform: `scale(${this.one ? 1.2 : 1.7})`, opacity: 0 }, { transform: 'none', opacity: 1 }], move)
  }
  /**
   * Who stands where, while the scene goes on: faces, places, scores, and what has changed. g.hud.standings('After round 2', g.players), or with { name, score, text, color, portrait }.
   * It leaves after some seconds, or with null. g.report({ scores }) waits for the players instead, g.win({ scores }) ends the round.
   */
  standings(title: string | null, scores: (Player | StandingOptions)[] = [], o: { /** Default 4. 0 stays until the next one or null. */ seconds?: number; /** A line below the list: 'Press a button to go on'. */ note?: string } = {}): void {
    const old = this.board; this.board = undefined; this.g.root.classList.toggle('ui-boarded', title !== null && !this.g.demo); this.ui.room.turn++; if (old) { old.classList.add('ui-out'); this.later(0.2, () => old.remove()) } if (title === null || this.g.demo) return
    const el = this.board = div('ui-board', title ? `<h2>${esc(title)}</h2>` : ''), list = el.appendChild(div('')), table = this.ui.standings.list(list, scores, 'g.hud.standings()'); if (o.note) el.appendChild(div('ui-note', this.ui.rich(o.note, this.player ?? undefined))); this.el.appendChild(el); table.fit(); table.slide()
    const { seconds = 4 } = o; if (seconds) this.later(seconds, () => { if (this.board === el) this.standings(null) })
  }
  private board?: HTMLElement
  /** What the places of the warning and of the messages were found for. */ private sat: string[] = []
  /** @internal Gives its words their place: a warning first, then the messages, then big lettering. They stand at the top in the middle, or as near to it as nothing is covered. */
  tell() {
    const { ui, u, area, toasts, el, W, H } = this, { room } = ui, gap = 8 * u, [alarm, news, title] = this.words, mid = area.l + W / 2, base = this.safe.t
    // Displays that lie over the same picture: each keeps clear of those before it, and of whatever matters more in those after it, such as the warning of one player.
    const after = ui.huds.slice(ui.huds.indexOf(this) + 1), later = (rank: number) => after.flatMap((h) => h.words.filter((_, i) => [RANK.alarm, RANK.news, RANK.title][i] <= rank)), away = el.matches('.ui-away') ? ['hands', 'pause', 'own', 'guests', ...ui.huds.flatMap((h) => [h, h.world])] : [], walls = (rank: number, me: object) => room.near(area, rank, me, ...later(rank), ...away), put = (e: HTMLElement, x: number, y: number) => { e.style.left = `${(x - area.l).toFixed(0)}px`; e.style.top = `${(y - area.t).toFixed(0)}px` }
    room.hold(this.toasts, RANK.part, this.board ? [ui.boxOf(this.board)] : [])
    // Whoever finds all as it was stands as they stood.
    const till = area.t + H * 0.6, sat = (k: number, e: HTMLElement, l: Box[]) => { const now = `${e.outerHTML} ${this.one} ${spots([this.safe, ...l])}`; return this.sat[k] === now || (this.sat[k] = now, false) }, A = this.alarm?.el, before = walls(RANK.alarm, alarm); if (A && !sat(0, A, before)) {
      const size = (w: number): [number, number] => { A.style.maxWidth = `${w}px`; return [Math.max(ui.snug(A), A.offsetWidth), A.offsetHeight] }
      const r = room.row(this.safe, { from: this.one ? base : Math.max(base, area.t + H * 0.15), till, mid, most: W * 0.86, least: 110 * u, gap }, before, size); size(r?.width ?? W * 0.86); const w = A.offsetWidth, at = r ?? { l: mid - w / 2, t: area.t + H * 0.22, r: mid + w / 2, b: area.t + H * 0.22 + A.offsetHeight }; put(A, at.l, at.t); room.hold(alarm, RANK.alarm, [at]); sat(0, A, before)
    } else if (!A) { room.hold(alarm, RANK.alarm); this.sat[0] = '' }
    const list = walls(RANK.news, news), some = [...toasts.children].some((c) => !c.matches('.ui-hide,.ui-out')); if (some && !sat(1, toasts, list)) {
      // In one line below what stands at the top, or in two beside it: wherever they take less of the picture. Where there is no such place they say less, and wait if there is none for that either.
      const S = toasts.style, most = Math.min(620 * u, wide(this.safe)), fit = (width: number): [number, number] => { S.setProperty('--mw', `${width}px`); let w = 0; for (const c of toasts.children) if (!c.matches('.ui-hide')) w = Math.max(w, ui.snug(c as HTMLElement)); return [Math.max(w, toasts.offsetWidth), toasts.offsetHeight] }
      const seek = (low: number) => room.row(this.safe, { from: base, till: low, mid, most, least: 190 * u, gap }, list, fit); toasts.classList.remove('ui-lean', 'ui-none'); let r = seek(till); if (!r) { toasts.classList.add('ui-lean'); r = seek(area.t + H * 0.85) }
      toasts.classList.toggle('ui-none', !r); if (r) { fit(r.width); S.transition = room.has(news) ? '' : 'none'; put(toasts, r.l, r.t) } room.hold(news, RANK.news, r ? [r] : []); sat(1, toasts, list)
    } else if (!some) { room.hold(news, RANK.news); this.sat[1] = '' }
    const b = this.lettering; if (!b) { room.hold(title, RANK.title); return }
    const under = walls(RANK.title, title), hero = this.heroBox(), from = Math.max(area.t + H * (ui.short ? 0.16 : 0.24), base), wish = (w: number) => ({ x: mid - w / 2, y: from, side: Infinity, gap }), sizes = b.size ? [b.size] : (b.stays ? [0.78] : [0.78, 0.55, 0.36]).map((k) => k * W); let p: { y: number } | undefined, w = 0, h = 0
    for (const size of sizes) { if (b.size !== size) { b.el.querySelector(':scope>.ui-tl')?.remove(); b.el.prepend(b.letters(size, H * (size < W * 0.6 ? 0.15 : 0.2))); b.size = size } w = 0; for (const c of b.el.children) w = Math.max(w, (c as HTMLElement).offsetWidth * 1.05 /* outlines */); h = b.el.offsetHeight; p = room.find(area, w, h, wish(w), hero ? [...under, hero] : under); if (p && p.y + h < area.t + H * 0.86) break; p = undefined }
    // It never lies on the hero or on the display: then it is a line at once. Only where the game stands still for it, it may.
    if (!p && !b.stays) { b.brief(); return } p ??= room.find(area, w, h, wish(w), under) ?? { y: from }; b.el.style.top = `${(p.y - area.t).toFixed(0)}px`; room.hold(title, RANK.title, [{ l: mid - w / 2, t: p.y, r: mid + w / 2, b: p.y + h }])
  }
  /** Where the hero is on the screen. */
  private heroBox(): Box | undefined {
    const e = (this.player ?? this.g.player)?.entity; if (!e?.alive) return; this.aimView(); const q = e.drawnAt, high = tallness(e), a = this.project(q.x, q.y + high, q.z), t = a.y, x = a.x; if (a.w < 0) return; const b = this.project(q.x, q.y, q.z).y, half = Math.max(10 * this.u, (b - t) * 0.4); return shift({ l: x - half, r: x + half, t, b }, this.area.l, this.area.t)
  }
  private later(s: number, fn: () => void) { this.timed.push({ t: s, fn }) } private timed: { t: number; fn: () => void }[] = []
  /** The big bar of a boss at the top, instead of one over the head. It leaves when the boss does. */
  boss(e: Entity, name?: string): HTMLElement {
    if (!(e instanceof Entity)) fail('g.hud.boss() needs the boss first.', "Example: g.hud.boss(guardian, 'The Guardian').")
    const box = this.bar('boss', { value: () => e.alive ? e.hp : 0, max: () => e.maxHp, at: 'top', color: 'var(--g-bad)', low: 0 }); box.style.setProperty('--w', String(this.ui.tall ? 236 : this.ui.short ? 300 : 420)); box.classList.add('ui-boss'); box.insertBefore(div('ui-nm', esc(name ?? e.name)), box.firstChild)
    const item = this.items.get('boss')!, run = item.update!; let gone = 0; this.chief = e; item.gone = () => { if (this.chief === e) this.chief = undefined }; item.update = (dt) => { run(dt); if (!e.alive && (gone += dt) > 1.4) this.remove('boss') }; return box
  }
  /** @internal Is their health in the big bar, so that nothing need stand over the head? */ chiefly(e: Entity) { return this.ui.huds.some((h) => h.chief === e && !h.items.get('boss')?.hidden) }
  /** The button for something that can be done here: g.hud.prompt('Open', 'interact'). Pass null to take it away. hold says how far it has been held, 0 to 1: then it says so and a ring fills. */
  prompt(text: string | null, action?: string, hold?: () => number): void {
    const old = this.items.get('prompt') as any, key = `${text}|${action}|${!!hold}`; if (old?.key === key) return
    if (!text || this.g.attract?.now) { this.remove('prompt'); return }
    // Under a thumb the button itself lights up and says what it does.
    const d = this.g.inputs.devices, p = this.player ?? this.g.player; if (action && d.kind(p) === 'touch' && d.touchOf(p)?.offer({ action, label: text })) { this.put('prompt', { el: div('ui-hide'), key, gone: () => d.touchOf(p)?.offer(null) } as any); return }
    this.word('prompt', key, text, action, hold)
  }
  /** Shows a button and what it does. */
  private word(id: string, key: string, text: string, action?: string, hold?: () => number) {
    const face = action ? this.ui.glyph(action, this.player ?? undefined) : '', el = div(`ui-it ui-prompt ${hold ? 'ui-holds' : ''}`, `${hold ? `<span class="ui-hw">${esc(this.ui.shell.word('holdit'))}</span><span class="ui-ring">${face}</span>` : face}<span>${this.ui.rich(text, this.player ?? undefined)}</span>`); let was = ''
    this.put(id, { el, want: 'bottom', passes: true, key, update: hold ? () => { const k = clamp(hold()).toFixed(2); if (k !== was) el.style.setProperty('--k', was = k) } : undefined } as any)
  }
  /** @internal A second prompt beside the first, for what the thing in his hand does meanwhile: Set down, while the first one says Chest. A thumb has a button for each. */
  also(text: string | null, action = '', hold?: () => number, id = 'also'): void {
    const old = this.items.get(id) as any, key = `${text}|${action}|${!!hold}`; if (text ? old?.key === key : !old) return; const p = this.player ?? this.g.player; if (!text || this.g.inputs.devices.kind(p) === 'touch') { this.remove(id); return }
    this.word(id, key, text, action, hold)
  }
  /** @internal What buttons of the game's own do with what is near, one prompt for each. */
  others(l: readonly { action: string; label: string; got?: () => number }[]) { for (const id of [...this.items.keys()]) if (id.startsWith('$use:') && !l.some((o) => id === `$use:${o.action}`)) this.remove(id); for (const o of l) this.also(o.label, o.action, o.got, `$use:${o.action}`) }
  /** The mark in the middle that shows where shots go. 'none' takes it away. */
  crosshair(kind: Crosshair = 'dot', o: HudCrosshairOptions = {}): void {
    const kinds: Crosshair[] = ['dot', 'cross', 'circle', 'brackets', 'none']; if (!kinds.includes(kind)) fail(`g.hud.crosshair('${kind}'): there is no such crosshair.`, suggest(kind, kinds)); check(o, 'HudCrosshairOptions', 'g.hud.crosshair')
    this.aimed = [kind, o]; this.aimEl?.remove(); this.aimEl = undefined; this.items.delete('crosshair')
    // In a divided picture the middle is the seam: everybody has one in their own part.
    const parts = this.parts(); for (const h of parts) h.crosshair(kind, o); if (kind === 'none' || parts.length) return
    const u = this.u, el = this.aimEl = div('ui-aim'), arm = (a: number) => `<div style="position:absolute;transform:rotate(${a}deg)"><i style="left:${7 * u}px;top:${-u}px;width:${9 * u}px;height:${2 * u}px"></i></div>`, hit = (a: number) => `<i style="left:${9 * u}px;top:${-1.25 * u}px;width:${11 * u}px;height:${2.5 * u}px;transform-origin:${-9 * u}px 50%;transform:rotate(${a}deg)"></i>`
    el.innerHTML = (kind === 'dot' ? `<i style="left:${-2.5 * u}px;top:${-2.5 * u}px;width:${5 * u}px;height:${5 * u}px;border-radius:50%"></i>` : kind === 'cross' ? [0, 90, 180, 270].map(arm).join('') + `<i style="left:${-u}px;top:${-u}px;width:${2 * u}px;height:${2 * u}px"></i>` : `<div class="ui-o" style="position:absolute;left:${-15 * u}px;top:${-15 * u}px;width:${30 * u}px;height:${30 * u}px;border:${2 * u}px solid currentColor;border-radius:${kind === 'circle' ? '50%' : 0};${kind === 'brackets' ? `border-left-color:transparent;border-right-color:transparent;clip-path:polygon(0 0,30% 0,30% 100%,70% 100%,70% 0,100% 0,100% 100%,0 100%)` : ''}"></div><i style="left:${-1.5 * u}px;top:${-1.5 * u}px;width:${3 * u}px;height:${3 * u}px;border-radius:50%"></i>`) + `<div class="ui-hit">${[45, 135, 225, 315].map(hit).join('')}</div>`
    if (o.color) el.style.color = o.color; this.el.appendChild(el); const arms = [...el.querySelectorAll<HTMLElement>(':scope>div>i')].filter((x) => !x.closest('.ui-hit')), ring = el.querySelector<HTMLElement>('.ui-o'); let was = -1
    if (o.spread) this.items.set('crosshair', { el, update: () => { const s = Math.round(clamp(this.read('crosshair', o.spread!)) * 40) / 40; if (s === was) return; was = s; for (const a of arms) a.style.transform = `translateX(${s * 22 * u}px)`; if (ring) ring.style.transform = `scale(${1 + s * 0.9})` } })
  }
  /** The displays of everybody in a divided picture, when this one is for all. */
  private parts(): Hud[] { const { g, ui } = this; return this.player || g.render.rigs.length < 2 ? [] : g.players.filter((p) => p.local && !p.bot).map((p) => ui.hudOf(p)) }
  /** Shows on the crosshair that a shot hit, in red when it killed. */
  hit(kill = false): void { for (const p of this.parts()) p.hit(kill); const h = this.aimEl?.querySelector<HTMLElement>('.ui-hit'); if (!h) return; h.style.color = kill ? 'var(--g-bad)' : ''; h.animate?.([{ opacity: 1, transform: `scale(${kill ? 1.7 : 1.35})` }, { opacity: 1, transform: 'none', offset: 0.35 }, { opacity: 0, transform: 'none' }], { duration: kill ? 420 : 240 }) }
  /** A row of slots: items, weapons, skills. */
  slots(id: string, o: HudSlotsOptions): HTMLElement {
    check(o, 'HudSlotsOptions', `g.hud.slots('${id}')`); const el = div('ui-it ui-slots'), list: { el: HTMLElement; icon?: string; n?: number; cd: number; sel: boolean; off?: boolean; q: HTMLElement; d: HTMLElement; pic: HTMLElement; k: HTMLElement; key?: string }[] = [], head = o.title && el.appendChild(div('ui-slotname')); let said: string | undefined, first = true
    if (o.pick) el.addEventListener('click', (e) => { const i = list.findIndex((s) => s.el.contains(e.target as Node)); if (i >= 0) { this.ui.sound('ui_move'); guard(`g.hud '${id}' pick`, () => o.pick!(i)) } })
    return this.put(id, { el, want: o.at ?? 'bottom', update: () => {
      if (head) { const now = this.read(id, () => call(o.title!)); if (now !== said) { said = now; head.textContent = now ? inTheirs(now) : ''; if (!first) head.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1700 }) } first = false }
      const all = this.read(id, o.items) ?? [], sel = o.selected === undefined ? -1 : this.read(id, () => call(o.selected!))
      while (list.length < all.length) { const s = div('ui-slot ui-nil', '<div class="ui-cd"></div><span class="ui-ic"></span><span class="ui-q"></span><span class="ui-k"></span>'), c = s.children as any; el.appendChild(s); list.push({ el: s, cd: 0, sel: false, off: true, d: c[0], pic: c[1], q: c[2], k: c[3] }); s.appendChild(c[0]); this.dirty = true }
      while (list.length > all.length) { list.pop()!.el.remove(); this.dirty = true }
      list.forEach((s, i) => { const it = all[i], off = !it || !!it.off; if (it?.icon !== s.icon) { s.icon = it?.icon; s.pic.innerHTML = s.icon ? this.ui.icon(s.icon) : '' } if (it?.count !== s.n) { s.n = it?.count; s.q.textContent = s.n === undefined ? '' : String(s.n) } if (off !== s.off) s.el.classList.toggle('ui-nil', !!(s.off = off)); if ((i === sel) !== s.sel) s.el.classList.toggle('ui-sel', s.sel = i === sel); const cd = Math.round(clamp(it?.cooldown ?? 0) * 50) / 50; if (cd !== s.cd) s.d.style.transform = `scaleY(${s.cd = cd})`; if (it?.key !== s.key) { s.key = it?.key; s.k.innerHTML = s.key ? this.g.inputs.index.has(s.key) ? this.ui.glyph(s.key, this.player ?? undefined) : esc(s.key) : '' } })
    } })
  }
  /** Your own HTML in one of the places. Gives the element, to change as you like. */
  html(id: string, html: string, o: HudHtmlOptions = {}): HTMLElement { check(o, 'HudHtmlOptions', `g.hud.html('${id}')`); return this.faces(this.put(id, { el: div(`ui-it ui-html ${o.plate ? 'ui-plate' : o.plate === false ? 'ui-bare' : ''}`, html), want: o.at ?? 'top-left', html: true, plate: o.plate })) }
  /** Fills in <span class="face" data-who="0"></span>: the face of a player by number, or of anybody by name. */
  private faces(el: HTMLElement) { for (const e of el.querySelectorAll<HTMLElement>('.ui-face[data-who]')) { const n = e.dataset.who!, p = this.g.players[+n]; this.ui.face(e, p ?? n) } return el }
  /** Takes something off the screen until show(id). It keeps counting. */
  hide(id: string): void { this.set(id, true) }
  /** Puts back what hide(id) took off. */
  show(id: string): void { this.set(id, false) }
  private set(id: string, hidden: boolean) { const i = this.items.get(id); if (!i) { if (hidden) return; fail(`g.hud.show('${id}'): there is nothing called "${id}".`, suggest(id, this.items.keys()) || 'Make it first, for example with g.hud.bar().') } i.hidden = hidden; i.el.classList.toggle('ui-hide', hidden); this.dirty = true }
  /** Takes an element away for good. */
  remove(id: string): void { const i = this.items.get(id); if (!i) return; i.gone?.(); i.el.remove(); this.items.delete(id); this.dirty = true }

  /** @internal What a game has put there, bars, clocks, signs and more, each with what takes it away. The goal and what comes and goes by itself is not among it. */
  *shown(): Generator<[object, () => void]> { for (const [id, i] of this.items) if (id[0] !== '$' && id !== 'goal' && id !== 'prompt') yield [i, () => { if (this.items.get(id) === i) this.remove(id) }]; for (const s of this.signs) if (!SIGNS.has(s.o)) yield [s, () => this.pull(s)] }
  /** @internal Takes away what an element belongs to. */ away(el: Element) { for (const [id, i] of this.items) if (i.el === el) { this.remove(id); return true } return false }
  /** Do the words in an element stand on a background of their own, or is it a drawing? */
  private backed(el: HTMLElement): boolean | undefined {
    const all = el.getBoundingClientRect(); if (all.width < 2 || all.height < 2) return
    for (const p of el.querySelectorAll('svg,canvas,img')) { const r = p.getBoundingClientRect(); if (r.width * r.height > all.width * all.height * 0.45) return true }
    let words = false; const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { if (!walk.currentNode.nodeValue!.trim()) continue; words = true; let e = walk.currentNode.parentElement, on = false; for (; e && e !== el; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0(\.[012]\d*)?\))$/.test(s.backgroundColor)) { on = true; break } } if (!on) return false }
    return words || undefined
  }
  /** What is really drawn of an item whose own box is empty, such as a line placed with position: absolute. */
  private drawn(el: HTMLElement): Box | null {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity; const seen = (e: Element) => { for (let x: Element | null = e; x && x !== el; x = x.parentElement) { const s = getComputedStyle(x); if (+s.opacity < 0.05 || s.visibility === 'hidden') return false } return true }
    for (const e of el.querySelectorAll('*')) { const q = e.getBoundingClientRect(); if (q.width > 4 && q.height > 4 && (q.left < l || q.top < t || q.right > r || q.bottom > b) && seen(e)) { l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom) } } return r > l ? { l, t, r, b } : null
  }

  // ---- things in the world ----
  /** A sign over a thing, a place or what a function says, which waits at the edge of the screen while that is out of view. To show where to go: g.guide. */
  marker(to: Entity | Place | (() => Entity | Place | null | undefined), o: HudMarkerOptions = {}): { remove(): void } {
    check(o, 'HudMarkerOptions', 'g.hud.marker'); if (typeof to !== 'function' && !(to instanceof Entity)) to = toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z), 'g.hud.marker'); const s: Sign = { to, o, pins: [] }; this.signs.push(s); this.stick(s)
    return { remove: () => this.pull(s) }
  }
  private pull(s: Sign) { this.signs = this.signs.filter((x) => x !== s); for (const m of s.pins) m.alive = false }
  /** Puts up a sign, in a divided picture one in every part. */
  private stick(s: Sign) { for (const m of s.pins) m.alive = false; s.pins = this.each().map((h) => h.pin(s.to, s.o)) }
  private pin(to: Sign['to'], o: HudMarkerOptions): Mark {
    const el = div('ui-pin ui-mark', `<div class="ui-dot">${this.ui.icon(o.icon ?? 'flag')}<span class="ui-ptr"></span></div>${o.label ? `<span class="ui-nm">${esc(o.label)}</span>` : ''}${o.distance ? '<span class="ui-far"></span>' : ''}`); el.style.setProperty('--c', o.color ?? 'var(--g-accent)'); el.style.setProperty('--ci', inkOn(o.color, this.ui)); el.style.visibility = 'hidden'; this.world.appendChild(el)
    const m: Mark = { el, ptr: el.querySelector('.ui-ptr')!, far: el.querySelector('.ui-far'), text: '', ...(typeof to === 'function' ? { ask: to } : { to: to as Entity | Vector3 }), at: new Vector3(), o, h: this.over(to as Entity, o), edge: null, turn: 9, shown: false, alive: true, x: 0, y: 0 }
    this.marks.push(m); return m
  }
  /** How high above its place a sign stands. */
  private over(to: unknown, o: HudMarkerOptions) { return o.height ?? (to instanceof Entity ? tallness(to) + 0.5 : 1.2) }
  /** Finds out where a sign is now, and for what. */
  private find(m: Mark) {
    if (m.ask) { const t = this.read('marker', m.ask) as Entity | Place | null | undefined, now = t instanceof Entity ? t.alive ? t : undefined : t ? toVec(t, m.to instanceof Vector3 ? m.to : new Vector3(), (x, z) => this.g.groundAt(x, z), 'g.hud.marker') : undefined; if (now !== m.to) { m.to = now; m.h = this.over(now, m.o) } }
    if (m.to) m.at.copy(m.to instanceof Entity ? m.to.drawnAt : m.to)
  }
  /** A small health bar that floats over someone. Comes by itself when they are hurt. */
  health(e: Entity, o: HudHealthOptions = {}): void {
    if (!(e instanceof Entity)) fail('g.hud.health() needs an entity.', 'Example: g.hud.health(enemy).'); check(o, 'HudHealthOptions', 'g.hud.health')
    const all = this.each(); if (all[0] !== this) { for (const h of all) h.health(e, o); return } if (this.lives.has(e)) return
    let l = o.name ? undefined : this.spare.pop(); if (!l) { const el = div('ui-pin ui-tag', `${o.name ? `<span class="ui-mark" style="display:block">${esc(e.name)}</span>` : ''}<div class="ui-hp" style="position:relative"><u></u><i></i></div>`); this.world.insertBefore(el, this.world.firstChild); l = { el, bar: el.querySelector('i')!, trail: el.querySelector('u')! } as any as Life }
    Object.assign(l, { e, o, h: o.height ?? tallness(e) + 0.28, was: 1, now: 1, late: 1, hold: 0, show: 0, on: true, a: '', b: '' }); l.el.style.setProperty('--c', o.color ?? 'var(--g-bad)'); this.lives.set(e, l)
  }
  /** Words that jump up from a place and fade: damage, points, "Miss". */
  popup(at: Entity | Place, text: string | number, o: HudPopupOptions = {}): void {
    if (this.g.demo) return; check(o, 'HudPopupOptions', 'g.hud.popup'); const all = this.each(); if (all[0] !== this) { for (const h of all) h.popup(at, text, o); return }
    // The same words over the same thing are one message that stays, not a pile. Numbers are blows: a few of them may fly side by side.
    const key = `${o.icon ?? ''}|${text}`, on = at instanceof Entity ? at : null; if (on) { _v.copy(on.drawnAt); _v.y += tallness(on) * 0.85 } else toVec(at as Place, _v, undefined, 'g.hud.popup')
    let same: Pop | undefined, many = 0; for (const x of this.pops) if (x.live && x.key === key && x.on === on && (on || x.at.distanceToSquared(_v) < 0.4)) { many++; if (!same || x.t < same.t) same = x }
    if (same && (/^[-+−]?\d/.test(String(text)) ? many > 3 : same.t < 0.62)) {
      if (this.now - same.first > 1) { same.first = this.now; same.n = 0 } if (++same.n === 15) warn(`g.hud.popup('${text}') was called ${same.n} times within a second on the same thing.`, 'Call it on the change, not on every step.')
      same.t = Math.min(same.t, same.life * 0.3); same.at.copy(_v); return
    }
    let p = this.pops.find((x) => !x.live); if (!p) { if (this.pops.length > 40) p = this.pops.reduce((a, b) => a.t > b.t ? a : b); else { const el = div('ui-pin ui-pop', '<span></span>'); el.dataset.world = el.dataset.off = ''; this.el.insertBefore(el, this.toasts); this.pops.push(p = { el, span: el.firstElementChild as HTMLElement, at: new Vector3() } as any as Pop) } }
    p!.at.copy(_v)
    p!.span.innerHTML = `${this.ui.icon(o.icon)}${esc(text)}`; p!.el.style.setProperty('--c', o.color ?? (o.crit ? 'var(--g-warn)' : '#fff')); p!.el.style.display = ''; Object.assign(p!, { t: 0, life: o.crit ? 1.05 : 0.85, dx: (fxRng.next() - 0.5) * 46, dy: -(52 + fxRng.next() * 18), size: (o.size ?? 1) * (o.crit ? 1.5 : 1), crit: !!o.crit, live: true, key, on, n: 0, first: this.now, w: 0, h: 0, ax: 0, ay: 0 })
  }

  /** @internal what the minimap shows, for the large map */ minimapIcons?: { list: { tag: string; color: string; icon?: string; edge: boolean }[]; range: number }
  /** A map around each player, with everything that has one of the given tags. */
  minimap(o: HudMinimapOptions = {}): HTMLElement {
    check(o, 'HudMinimapOptions', 'g.hud.minimap'); const each = this.each().filter((h) => h !== this).map((h) => h.minimap(o)); if (each.length) return each[0]; const { g, ui } = this, size = o.size ?? (ui.short || ui.tall ? 100 : 132), el = div(`ui-it ui-map ${o.shape === 'square' ? 'ui-square' : ''}`, '<canvas></canvas>'), c = el.firstElementChild as HTMLCanvasElement, x = c.getContext('2d')!; el.style.setProperty('--d', String(size)); if (g.inputs.index.has('map')) { el.setAttribute('role', 'button'); el.setAttribute('aria-label', ui.shell.word('map')); Object.assign(el.style, { pointerEvents: 'auto', cursor: 'pointer' }); el.addEventListener('click', () => g.map(this.player ?? undefined)) } const range = o.range ?? 40, paths = new Map<string, { p: Path2D; w: number }>(); let wait = 0, turn: number | undefined
    const list = Object.entries(o.icons ?? { enemy: ui.current.bad }).map(([tag, v]) => ({ tag, size: 1, edge: false, color: '#ffffff', ...(typeof v === 'string' ? { color: v } : v) })), pathOf = (n: string) => { let p = paths.get(n); if (!p) { const s = ui.icon(n), d = / d="([^"]+)"/.exec(s)?.[1] ?? '', w = +(/viewBox="0 0 (\d+)/.exec(s)?.[1] ?? 512); paths.set(n, p = { p: new Path2D(d), w }) } return p }
    this.minimapIcons = { list, range }; const own = o.image ? ownMap(g, { image: o.image, area: o.area! }, 'g.hud.minimap()') : undefined, part = !own && o.area && o.image !== false ? new Above(g, areaOf(o.area, 'g.hud.minimap()')) : undefined
    return this.put('minimap', { el, want: o.at ?? 'top-right', tags: list.map((b) => b.tag), update: (dt) => {
      const map = o.image === false ? undefined : own ?? (part ? part.look() : g.worldMap); if ((wait -= dt) > 0 && turn === map?.turn) return; wait = 0.032; turn = map?.turn
      const u = this.u, dpr = Math.min(2, devicePixelRatio || 1), n = Math.round(size * u * dpr); if (c.width !== n) c.width = c.height = n
      const p = this.player ?? g.player, me = p?.entity, rig = g.render.rigs[p?.view ?? 0] ?? g.render.rigs[0], cx = me ? me.drawnAt.x : rig.three.position.x, cz = me ? me.drawnAt.z : rig.three.position.z, dir = rig.three.getWorldDirection(_v), yaw = o.north ? 0 : Math.atan2(dir.x, dir.z) + Math.PI, k = n / 2 / range, co = Math.cos(yaw), si = Math.sin(yaw), R = n / 2
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = `rgba(${ui.current.shade},.72)`; x.clearRect(0, 0, n, n); x.fillRect(0, 0, n, n)
      x.translate(R, R); x.rotate(yaw)
      if (map?.image) { x.globalAlpha = 0.92; if (map.rim) { x.fillStyle = map.rim; x.fillRect(-n, -n, n * 2, n * 2) } drawMap(x, map, cx, cz, k, range * 1.45); x.globalAlpha = 1 }
      else { x.strokeStyle = 'rgba(255,255,255,.13)'; x.lineWidth = dpr; const step = range / 2, ox = ((cx % step) + step) % step, oz = ((cz % step) + step) % step; x.beginPath(); for (let i = -4; i <= 4; i++) { x.moveTo((i * step - ox) * k, -n); x.lineTo((i * step - ox) * k, n); x.moveTo(-n, (i * step - oz) * k); x.lineTo(n, (i * step - oz) * k) } x.stroke() } if (g._veils.length) drawVeils(x, g, cx, cz, k, me?.place.y)
      x.setTransform(1, 0, 0, 1, R, R); const blip = (px: number, pz: number, b: typeof list[number]) => {
        let sx = ((px - cx) * co - (pz - cz) * si) * k, sy = ((px - cx) * si + (pz - cz) * co) * k; const rim = R - 7 * dpr * u, far = o.shape === 'square' ? Math.max(Math.abs(sx), Math.abs(sy)) : Math.hypot(sx, sy); if (far > rim) { if (!b.edge) { if (far > R + 6) return } else { sx *= rim / far; sy *= rim / far } }
        const s = (b.icon ? 8 : 3.6) * b.size * dpr * u; if (b.icon) { const q = pathOf(b.icon), z = s * 2 / q.w; x.save(); x.translate(sx - s, sy - s); x.scale(z, z); x.lineWidth = 3 * dpr / z; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineJoin = 'round'; x.stroke(q.p); x.fillStyle = b.color; x.fill(q.p); x.restore() } else { x.beginPath(); x.arc(sx, sy, s, 0, 6.29); x.fillStyle = b.color; x.fill(); x.lineWidth = 1.4 * dpr; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke() }
      }
      // The way there, as the arrows on the ground show it.
      const guide = p && g.guide.shown(p), way = guide?.way(p) ?? []; if (way.length > 1) { x.beginPath(); way.forEach((q, i) => { const sx = ((q.x - cx) * co - (q.z - cz) * si) * k, sy = ((q.x - cx) * si + (q.z - cz) * co) * k; if (i) x.lineTo(sx, sy); else x.moveTo(sx, sy) }); x.lineJoin = x.lineCap = 'round'; for (const [w, c] of [[6, 'rgba(0,0,0,.6)'], [3.2, solid(ui, guide!.o.color)]] as const) { x.lineWidth = w * dpr * u; x.strokeStyle = c; x.stroke() } }
      for (const b of list) for (const e of g.all(b.tag)) if (e !== me && e._ob.visible) { const q = e.drawnAt; blip(q.x, q.z, b) }
      for (const m of this.marks) if (m.alive && m.to) blip(m.at.x, m.at.z, { tag: '', size: 1, edge: true, color: solid(ui, m.o.color), icon: m.o.icon })
      for (const q of g.players) if (q !== p && q.entity?.alive) blip(q.entity.drawnAt.x, q.entity.drawnAt.z, { tag: '', size: 1.25, edge: false, color: q.color })
      const face = me ? me.yaw : Math.atan2(dir.x, dir.z), a = -face + yaw + Math.PI, s = 6.4 * dpr * u; x.save(); x.translate(0, 0); x.rotate(a); x.beginPath(); x.moveTo(0, -s * 1.15); x.lineTo(s * 0.8, s * 0.85); x.lineTo(0, s * 0.42); x.lineTo(-s * 0.8, s * 0.85); x.closePath(); x.fillStyle = this.player ? this.player.color : '#fff'; x.fill(); x.lineWidth = 1.6 * dpr; x.strokeStyle = 'rgba(0,0,0,.75)'; x.stroke(); x.restore()
    } })
  }
  private pauseButton() { const b = div('ui-pause', this.ui.icon('pause'), 'button'); b.addEventListener('click', () => this.ui.shell.pause()); this.el.appendChild(b) }

  // ---- every picture ----
  /** @internal What it says just now. Then Ui.seat() gives everybody their place, and follow() what floats over the world. */ frame(dt: number) {
    this.now += dt; if ((this.check -= dt) < 0) { this.check = 0.2; for (const i of this.items.values()) if (i.odd !== undefined && this.oddly(i) !== i.odd) { this.dirty = true; break } this.feel(0.2) }
    for (const i of this.items.values()) if (!i.hidden) i.update?.(dt)
    this.settle(dt)
    if (this.alarm && this.now > this.alarm.until) { this.alarm.el.remove(); this.alarm = undefined; this.pick() }
    const go = this.g.paused ? 0 : dt; if (this.line.length || this.muted > 0) this.run(go); for (const t of [...this.timed]) if ((t.t -= go) <= 0) { this.timed.splice(this.timed.indexOf(t), 1); t.fn() }
  }
  private oddly(i: Item) { const b = this.drawn(i.el); return b ? `${b.l | 0},${b.t | 0},${b.r | 0},${b.b | 0}` : '' }
  /** Where a point of the world is on this display. w is below 0 behind the camera. */
  private project(x: number, y: number, z: number) { const e = this.pv.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15], k = 1 / (Math.abs(w) || 1e-6); _p.x = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * k * 0.5 + 0.5) * this.W; _p.y = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * k * 0.5) * this.H; _p.w = w; return _p }
  private W = 1; private H = 1; /** Little height: there is room for one message. */ private small = false; /** @internal its part of the picture without its rims */ safe: Box = { l: 0, t: 0, r: 1, b: 1 }; private bodies: { e: Entity; l: number; t: number; r: number; b: number }[] = []
  /** Everything is drawn a little smaller in a small part of a divided screen. */ private k = 1
  private get u() { return this.ui.u * this.k }
  private aimView() {
    const cam = this.g.render.rigs[this.view].three, asp = this.W / this.H; if (Math.abs(cam.aspect - asp) > 1e-3) cam.aspect = asp
    // The camera moved just now, after the last picture: work with where it is, not where it was.
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.pv.multiplyMatrices(cam.projectionMatrix, _m.copy(cam.matrixWorld).invert()); return cam
  }
  /** What signs and words over things keep clear of, and big lettering, in pixels of this display. */ private walls: Box[] = []; private titles: Box[] = []; private seen = -1; private readonly whole: Box = { l: 0, t: 0, r: 1, b: 1 }
  /** @internal */ follow(dt: number) {
    if (!this.marks.length && !this.lives.size && !this.pops.some((p) => p.live)) return
    const { g } = this, { room } = this.ui, cam = this.aimView(), u = this.u, area = this.whole; const eye = cam.position, zoom = this.H / (2 * Math.tan(cam.fov * Math.PI / 360))
    if (this.seen !== room.turn) { this.seen = room.turn; const own = (b: Box) => shift(b, -this.area.l, -this.area.t); area.r = this.W; area.b = this.H; this.walls = room.near(this.area, RANK.news).map(own); this.titles = room.just(this.area, RANK.title).map(own) }
    // Seen at eye level a sign is a guest in the picture: one is large, and it makes itself small in the middle and near what it shows. In first person it also keeps off the hands.
    const { walls, titles } = this, mode = g.render.rigs[this.view].mode, eyes = mode === 'first', level = eyes || mode === 'third', mine = (this.player ?? g.player)?.entity as any, busy = eyes && mine?._fp?.on && (mine.gun || g.torches?.has(mine)), foot = this.H * (busy ? 0.6 : 1); let lead: Mark | undefined, best = Infinity
    if (level) for (const m of this.marks) { const d = (m.d ?? 1e6) * (m.o.edge && !m.o.label ? 0.3 : 1); if (m.shown && d < best) { best = d; lead = m } }
    for (const m of this.marks) if (m.alive) this.find(m)
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i], e = m.to instanceof Entity ? m.to : null; if (!m.alive || (e && !e.alive)) { m.el.remove(); this.marks.splice(i, 1); continue }
      if (!m.to) { m.out = false; m.d = undefined; if (m.shown) { m.shown = false; m.el.style.visibility = 'hidden' } continue }
      const q = m.at, p = this.project(q.x, q.y + m.h, q.z), pad = 46 * u, me = (this.player ?? g.player)?.entity, d = me ? Math.hypot(q.x - me.drawnAt.x, q.z - me.drawnAt.z) : Math.hypot(q.x - eye.x, q.z - eye.z); let { x, y } = p, out = p.w < 0 || x < pad || x > this.W - pad || y < pad || y > Math.min(foot, this.H - pad)
      let see = !(out && m.o.edge === false) && !(m.o.near && d < m.o.near)
      // Signs for the same place are one sign: the newest.
      if (see) for (let j = this.marks.length - 1; j > i; j--) { const n = this.marks[j]; if (n.shown && (n.to === m.to || n.at.distanceToSquared(q) < 2)) { see = false; break } }
      // Only the nearest wait at the edge: more of them point nowhere.
      m.out = out && see; m.d = d; if (m.out) { let nearer = 0; for (const n of this.marks) if (n !== m && n.out && (n.d! < d || n.d === d && n.edge)) nearer++; if (nearer >= (this.ui.phone ? 2 : 4)) see = false }
      if (this.hushed && SIGNS.has(m.o)) see = false
      if (see !== m.shown) m.el.style.visibility = (m.shown = see) ? '' : 'hidden'; if (!see) continue
      const tx = x, ty = y, behind = p.w < 0; if (out) { let dx = x - this.W / 2, dy = y - this.H / 2; if (behind) { dy = Math.abs(dy) + this.H * 0.2; dx = dx || 1 } const k = Math.min((this.W / 2 - pad) / Math.max(1, Math.abs(dx)), (this.H / 2 - pad) / Math.max(1, Math.abs(dy))); x = this.W / 2 + dx * k; y = Math.min(foot, this.H / 2 + dy * k) }
      // Beside the display, the messages and other signs at the edge, never on them. Its words stand below it, but above it when the arrow points down.
      const R = 24 * u, say = ((m.o.label && !out ? 16 : 0) + (m.far && m.text ? 15 : 0)) * u, side = out ? R : Math.max(R, Math.min(62, (m.o.label?.length ?? 0) * 3.7) * u), free = room.aside(area, x, y, side, R + (m.up ? say : 0), R + (m.up ? 0 : say), walls, _at), moved = free.x !== x || free.y !== y; x = free.x; y = free.y
      if (out || moved) for (let j = this.marks.length - 1; j > i; j--) { const n = this.marks[j]; if (!n.shown || !n.edge || Math.abs(n.x - x) > 42 * u || Math.abs(n.y - y) > 42 * u) continue; if (x < R * 2.4 || x > this.W - R * 2.4) y = n.y + (y > n.y || n.y < this.H * 0.2 ? 43 : -43) * u; else x = n.x + (x > n.x ? 43 : -43) * u }
      const lost = titles.some((b) => x > b.l - R && x < b.r + R && y > b.t - R && y < b.b + R); if (lost !== !!m.lost) m.f = undefined, m.el.classList.toggle('ui-lost', m.lost = lost)
      m.x = x; m.y = y; if (moved && !out && (tx - x) ** 2 + (ty - y) ** 2 > 900 * u * u) out = true; let up = false
      if (out) { const a = behind ? Math.atan2(y - this.H / 2, x - this.W / 2) : Math.atan2(ty - y, tx - x); up = Math.sin(a) > 0.5; if (Math.abs(a - m.turn) > 0.02) m.ptr.style.transform = `rotate(${(m.turn = a).toFixed(2)}rad)` }
      if (out !== m.edge) m.el.classList.toggle('ui-edge', m.edge = out); if (up !== !!m.up) m.el.classList.toggle('ui-up', m.up = up)
      let k = 1, f = 1; if (level) {
        const c = out ? 1 : clamp((Math.hypot(x - this.W / 2, y - this.H / 2) / this.H - 0.07) / 0.13); k = (m === lead ? eyes ? 0.74 : 0.9 : eyes ? 0.46 : 0.62) * (0.75 + 0.25 * c); f = (eyes ? 0.3 + 0.7 * c : 0.55 + 0.45 * c) * (eyes ? clamp((d - 1.6) / 2.2) : 0.35 + 0.65 * clamp((d - 1.5) / 3)) * (m === lead ? 1 : 0.75)
        k = m.k = m.k === undefined ? k : damp(m.k, k, 9, dt)
      }
      if (f !== m.f) m.el.style.opacity = m.lost ? '' : (m.f = f) < 0.995 ? f.toFixed(2) : ''
      m.el.style.transform = `translate3d(${x.toFixed(1)}px,${(y - 18 * u).toFixed(1)}px,0)${k < 0.995 ? ` scale(${k.toFixed(2)})` : ''}`; const z = Math.max(1, 0.95 / k).toFixed(1); if (z !== m.z) m.el.style.setProperty('--z', m.z = z) // its words shrink no further than one can read them
      // How far it is matters while it is far, and for the one sign that leads.
      if (m.far) { const metres = level && d > 30 ? Math.round(d / 5) * 5 : Math.round(d), t = level && (m !== lead || d < 8) ? '' : text`${metres} m` /* how far away it is: metres */; if (t !== m.text) m.far.textContent = m.text = t }
    }
    // Where everybody stands: a name does not lie on somebody else.
    const bodies = this.bodies; let bn = 0; for (const [, l] of this.lives) if (l.o.name) { bn = -1; break } if (bn < 0 || this.marks.some((m) => m.o.label && m.to instanceof Entity)) {
      bn = 0; const put = (e: Entity) => { for (let i = 0; i < bn; i++) if (bodies[i].e === e) return; const q = e.drawnAt, tall = tallness(e), a = this.project(q.x, q.y + tall, q.z), y = a.y, x = a.x; if (a.w < 0) return; const b = this.project(q.x, q.y, q.z).y, half = Math.max(6 * u, (b - y) * 0.3), s = bodies[bn] ??= { e, l: 0, t: 0, r: 0, b: 0 }; s.e = e; s.l = x - half; s.r = x + half; s.t = y; s.b = b; bn++ }
      for (const p of g.players) if (p.entity?.alive) put(p.entity); for (const e of this.lives.keys()) if (e.alive) put(e)
    } else bn = 0
    const covers = (own: Entity, x: number, t: number, b: number, half: number) => { for (let i = 0; i < bn; i++) { const s = bodies[i]; if (s.e !== own && s.l < x + half && s.r > x - half && s.t < b && s.b > t) return true } return false }
    if (bn) for (const m of this.marks) if (m.shown && m.o.label && m.to instanceof Entity) { const on = !m.edge && covers(m.to, m.x, m.y + 18 * u, m.y + 34 * u, m.o.label.length * 3.6 * u); if (on !== !!m.faint) m.el.classList.toggle('ui-faint', m.faint = on) }
    for (const [e, l] of this.lives) {
      if (!e.alive && l.show <= 0 || !e._ob.parent && l.now <= 0.01) { this.lives.delete(e); if (l.o.name) l.el.remove(); else { l.el.style.visibility = 'hidden'; l.on = false; this.spare.push(l) } continue }
      const k = e.maxHp > 0 ? clamp(e.hp / e.maxHp) : 0; if (k !== l.was) { if (k < l.was) l.hold = 0.35; l.was = k; l.show = e.alive ? 3.5 : 0.7 } l.show -= dt
      const q = e.drawnAt, p = this.project(q.x, q.y + l.h, q.z), dist = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z), y = p.y - 8 * u, see = (l.show > 0 || !!l.o.always) && p.w > 0 && dist < 60 && p.x > -60 && p.x < this.W + 60 && p.y > -30 && p.y < this.H + 30 && !this.chiefly(e) && !walls.some((b) => p.x > b.l - 22 * u && p.x < b.r + 22 * u && y > b.t - 6 * u && y < b.b + 6 * u); if (see !== l.on) l.el.style.visibility = (l.on = see) ? '' : 'hidden'; if (!see) continue
      l.now = damp(l.now, k, 20, dt); if (l.hold > 0) l.hold -= dt; else l.late = Math.max(l.now, l.late - dt * 1.3); if (l.late < l.now) l.late = l.now
      const a = `translateX(${((l.now - 1) * 100).toFixed(0)}%)`, b = `translateX(${((l.late - 1) * 100).toFixed(0)}%)`; if (a !== l.a) l.bar.style.transform = l.a = a; if (b !== l.b) l.trail.style.transform = l.b = b
      l.el.style.transform = `translate3d(${p.x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${clamp(zoom / dist / 60 / u, 0.55, 1.15).toFixed(2)})`
      if (l.o.name) { const on = covers(e, p.x, p.y - 30 * u, p.y, 34 * u); if (on !== !!l.faint) l.el.classList.toggle('ui-faint', l.faint = on) }
    }
    this.fly(dt)
  }
  /** How large popups are, by their words: numbers of as many figures are as wide. */ private sizes = new Map<string, [number, number]>()
  /** @internal another size of the screen, or other letters */ anew() { this.dirty = true; if (this.aimed) this.crosshair(...this.aimed); this.sat = []; this.sizes.clear(); for (const p of this.pops) p.w = 0 }
  /** Words that jump up stay on the screen and beside messages and the display. Where several start at one place the older ones climb. */
  private fly(dt: number) {
    const { u, W, H } = this, { room } = this.ui, signs = this.marks.filter((m) => m.shown).map((m) => { const say = (m.o.label && !m.edge ? 16 : 0) + (m.far && m.text ? 15 : 0); return { l: m.x - 22 * u, t: m.y - (22 + (m.up ? say : 0)) * u, r: m.x + 22 * u, b: m.y + (22 + (m.up ? 0 : say)) * u } }), walls = this.titles.length || signs.length ? [...this.walls, ...this.titles, ...signs] : this.walls, live = this.pops.filter((p) => p.live).sort((a, b) => a.t - b.t)
    for (const p of live) if (!p.w) { const key = p.span.innerHTML.replace(/\d/g, '0'); let s = this.sizes.get(key); if (!s) { if (this.sizes.size > 300) this.sizes.clear(); this.sizes.set(key, s = [p.span.offsetWidth / 2 + 5 * u, p.span.offsetHeight / 2 + 2 * u]) } [p.w, p.h] = s }
    const set: Pop[] = []; for (const p of live) {
      p.t += dt; const k = p.t / p.life; if (k >= 1) { p.live = false; p.el.style.display = 'none'; continue }
      const s = this.project(p.at.x, p.at.y, p.at.z); if (s.w < 0 || s.x < -0.06 * W || s.x > 1.06 * W || s.y < -0.06 * H || s.y > 1.06 * H) { p.el.style.opacity = '0'; continue }
      const up = 1 - (1 - Math.min(1, k * 1.5)) ** 3, grow = k < 0.12 ? 0.4 + k / 0.12 * 0.95 : k < 0.24 ? 1.35 - (k - 0.12) / 0.12 * 0.35 : 1, jolt = p.crit && k < 0.4 ? Math.sin(k * 90) * 3 * u : 0, x0 = s.x + p.dx * up * u, y0 = s.y + p.dy * up * u
      // Whoever had to move stays on that side and comes back slowly. Where there is no room near by it gets smaller, and in the end it stays away: far off nobody knows what it is about.
      const keep = p.t > dt * 1.5 ? Math.exp(-5 * dt) : 0, all = set.length < 14 ? [...walls, ...set.map((q) => ({ l: q.x - q.w * q.size, t: q.y - q.h * q.size * 0.9, r: q.x + q.w * q.size, b: q.y + q.h * q.size * 0.9 }))] : walls
      const fits = () => {
        const hx = p.w * p.size, hy = p.h * p.size, l = clamp(x0 + p.ax * keep, Math.min(hx + 4 * u, W / 2), Math.max(W - hx - 4 * u, W / 2)) - hx, t = clamp(y0 + p.ay * keep, hy + 4 * u, H - hy - 4 * u) - hy, at = { l, t, r: l + 2 * hx, b: t + 2 * hy }
        const free = all.some((b) => meet(b, at)) ? room.find(this.whole, 2 * hx, 2 * hy, { x: l, y: t, side: 1.6, down: 1.3, up: 1, gap: 0 }, all.filter((b) => meet(b, at, 130 * u)), all) : { x: l, y: t, far: 0 }, near = !!free && free.far < 200 * u; if (near) { p.x = free.x + hx; p.y = free.y + hy } return near
      }
      let fit = fits(); while (!fit && p.size > 0.8) { p.size *= 0.8; fit = fits() } if (!fit) { p.el.style.opacity = '0'; continue }
      // It jumps up larger than it will be, and stays on the screen with that too.
      const hx = p.w * p.size * Math.max(1, grow), hy = p.h * p.size * Math.max(1, grow); p.ax = p.x - x0; p.ay = p.y - y0; p.x = clamp(p.x, Math.min(hx, W / 2), Math.max(W - hx, W / 2)); p.y = clamp(p.y, hy, H - hy); set.push(p)
      p.el.style.transform = `translate3d(${(p.x + jolt).toFixed(1)}px,${p.y.toFixed(1)}px,0) scale(${(grow * p.size).toFixed(2)})`; p.el.style.opacity = k > 0.65 ? ((1 - k) / 0.35).toFixed(2) : '1'
    }
  }

  /** @internal Gives everything that stays its place, clear of notches, thumbs, a game's own HTML and each other. */
  lay() {
    this.dirty = false
    for (const i of this.items.values()) if (i.html) { const r = i.el.getBoundingClientRect(), empty = r.width < 2 || r.height < 2; if (i.plate === undefined && !empty) { const own = this.backed(i.el); if (own !== undefined) i.el.classList.toggle('ui-plate', !(i.plate = own)) } else if (i.plate === false && !empty) { i.plate = true; if (this.backed(i.el)) i.el.classList.remove('ui-bare') } const was = i.odd; i.odd = empty && i.el.childElementCount ? this.oddly(i) : undefined; if (i.odd && was === undefined) { const id = [...this.items].find((x) => x[1] === i)![0]; warn(`g.hud.html('${id}') has no size, but things are drawn from it, so the display cannot make room for them.`, "Give it a size instead of position: absolute. For lessons there is g.hud.hint('…').") } }
    const { ui, el } = this, { room } = ui, [x, y, w, h] = this.rect(), k = this.k = this.player ? clamp(Math.min(w / ui.u / 600, h / ui.u / 400), 0.66, 1) : 1, u = this.u, inner = `${9 * u}px`, area = this.area = { l: x, t: y, r: x + w, b: y + h }, gap = 8 * u, before = room.stood
    this.W = w; this.H = h; this.small = h < 430 * u; el.style.cssText = `--u:calc(var(--g-u)*${k.toFixed(3)}px);left:${x}px;top:${y}px;width:${w}px;height:${h}px;--l:${x <= 1 ? 'var(--g-left)' : inner};--t:${y <= 1 ? 'var(--g-top)' : inner};--r:${x + w >= ui.w - 1 ? 'var(--g-right)' : inner};--b:${y + h >= ui.h - 1 ? 'var(--g-bottom)' : inner}`
    el.classList.toggle('ui-seam', !this.player && this.g.render.rigs.length > 1); for (const i of this.items.values()) { if (i.want) this.lodge(i); i.el.classList.remove('ui-thin') }
    for (const [a, s] of this.stacks) { s.style.transform = ''; s.classList.toggle('ui-high', a.startsWith('top')) } for (const i of this.items.values()) if (i.el.matches('.ui-slots')) { i.el.style.setProperty('--per', String(Math.max(1, i.el.querySelectorAll('.ui-slot').length))); i.el.style.setProperty('--of', `${w - 10}px`) }
    // Read everything first, then write.
    const css = getComputedStyle(el), edge = (s: 'Left' | 'Top' | 'Right' | 'Bottom') => parseFloat(css[`padding${s}`]) || 0, safe = this.safe = { l: area.l + edge('Left'), t: area.t + edge('Top'), r: area.r - edge('Right'), b: area.b - edge('Bottom') }
    const items = [...this.items.values()].filter((i) => !i.hidden), odd = items.filter((i) => i.odd), size = new Map<Spot, Box>(), stays = new Map<Spot, Box | undefined>(), from = ui.origin
    const measure = (a: Spot, s: HTMLElement) => { const all = around([ui.boxOf(s), ...odd.filter((i) => i.at === a).flatMap((i) => { const d = this.drawn(i.el); return d ? shift(d, -from.x, -from.y) : [] })]); if (wide(all) < 1) { size.delete(a); return } size.set(a, all); const mine = items.filter((i) => i.at === a), fixed = mine.filter((i) => !i.passes && (a !== 'center' || i.el.matches('.ui-map'))); stays.set(a, fixed.length === mine.length ? all : fixed.length ? around(fixed.map((i) => ui.boxOf(i.el))) : undefined) }
    for (const [a, s] of this.stacks) if (s.childElementCount && a !== 'goal') measure(a, s)
    // What all share stays where it is, and everybody's own things make room for it.
    const after = ui.huds.slice(ui.huds.indexOf(this)).flatMap((d) => [d, d.world]), shut = room.near(area, RANK.part, ...after, ...ui.huds.map((d) => d.toasts)), order: Spot[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right', 'center'], span = (a: Spot) => { const b = size.get(a); return b ? wide(b) + gap * 2 : 0 }
    // Where three do not fit side by side, as on a phone held upright, the middle one goes first and the corners make room.
    const passing = (a: Spot) => [...this.stacks.get(a)?.children ?? []].every((c) => odd.some((i) => i.el === c)) // what floats there does not push the corners about
    for (const row of ['top', 'bottom'] as const) if (span(row) && !passing(row) && span(row) + span(`${row}-left`) + span(`${row}-right`) > w && w < h) { order.splice(order.indexOf(row), 1); order.unshift(row) }
    const good: Box[] = [], brief: Box[] = [], under = this.corner('top-left'), midst = this.midst(), late: Spot[] = []; let above: Box | undefined
    const put = (a: Spot, last = false) => {
      let b = size.get(a), p: { x: number; y: number } | undefined; if (!b) return; const s = this.stacks.get(a)!, mid = a === 'top' || a === 'bottom', bar = mid ? s.querySelector<HTMLElement>(':scope>.ui-slots:not(.ui-hide)') : null, walls = [...shut, ...bar || a.startsWith('bottom') ? midst : []]
      if (bar) {
        const still = [...s.children].filter((e) => !items.some((i) => i.el === e && i.passes)) as HTMLElement[], r = this.bed(a, s, bar, still, walls, midst, last); if (!r && !last) { late.push(a); return } if (!r) bar.classList.add('ui-thin'); measure(a, s); b = size.get(a)
        if (r && b) p = { x: (r.l + r.r - wide(b)) / 2, y: s.matches('.ui-high') ? r.t : r.b - tall(b) } // a button that comes and goes stands on that side of the bar where the middle is, and moves nothing
      }
      const find = (walls: readonly Box[]) => b && room.find(area, wide(b), tall(b), { x: b.l, y: b.t, gap, side: mid ? 1 : a.startsWith('top') ? 0.8 : 1.15, down: mid ? 1.5 : a.startsWith('top') ? 1.2 : 1 }, walls), look = () => p ??= find(walls) ?? find(shut)
      // Where there is no room for all of it, the least important things stay away.
      if (a !== 'center') for (const i of look() || !b ? [] : items.filter((i) => i.at === a).sort((x, y) => this.weight(x) - this.weight(y)).slice(0, -1)) { i.el.classList.add('ui-thin'); measure(a, s); b = size.get(a); if (look()) break }
      if (!b) return; p ??= { x: b.l, y: b.t }; const fixed = stays.get(a), dx = p.x - b.l, dy = p.y - b.t, name = s.matches('.ui-high') && s.querySelector('.ui-slotname') ? Math.max(14, 17 * u) + 7 * u : 0 /* what he has taken into his hand is said below it */, at = (b: Box) => { const now = shift(b, dx, dy); now.b += name; return now }, now = at(b)
      shut.push(now); if (a === under) above = now; if (fixed) good.push(at(fixed)); if (fixed !== b) brief.push(now); if (dx || dy) s.style.transform = `translate(${dx.toFixed(0)}px,${dy.toFixed(0)}px)`
    }
    for (const a of order) put(a)
    const goal = this.fitGoal(under, shut, above); if (goal) { good.push(goal); shut.push(goal) } for (const a of late) put(a, true)
    room.hold(this, RANK.part, good, true); room.hold(this.world, RANK.part, brief); if (!this.player && before !== room.stood) for (const d of ui.huds) if (d !== this) d.dirty = true
  }
  /** The middle of every part of the picture that lies under this display: there stands whoever plays, and there is what they look at. */
  private midst(): Box[] { const all = this.player || this.g.render.rigs.length < 2 ? [this.rect()] : this.g.render.views.map(({ x, y, w, h }) => [x, y, w, h]); return all.map(([x, y, w, h]) => { const half = Math.min(w * 0.17, h * 0.15) - 8 * this.u /* the air that all keep from each other */, mid = x + w / 2; return { l: mid - half, t: y + h * 0.4 + 8 * this.u, r: mid + half, b: y + h * 0.76 - 8 * this.u } }) }
  /**
   * Makes the slots of a bar as large as there is room for them, and says where: at the edge where it was asked to stand, between the thumbs. Where a finger would not find them there any more it goes (last) to the other edge instead of up over whoever plays, and only then they
   * get smaller still. Nothing: there is no room at all, and under a thumb they would take away what its buttons are for.
   */
  private bed(a: Spot, s: HTMLElement, bar: HTMLElement, still: readonly HTMLElement[], walls: readonly Box[], midst: readonly Box[], last: boolean): Box | undefined {
    const { u, area, safe, ui: { room } } = this, n = bar.querySelectorAll('.ui-slot').length, air = parseFloat(getComputedStyle(bar).columnGap) || 0, full = 52 * u, hand = Math.min(full, 33), tiny = Math.min(full, 20), own = a === 'bottom', one = midst.length < 2, wides = (per: number, size: number) => per * (size + air) - air
    for (const [least, low] of last ? [[full, !own], [hand, !own], [tiny, own], [tiny, !own]] as const : [[full, own], [hand, own]] as const) {
      const size = (width: number): [number, number] => { let per = n, w = 0, h = -7 * u; while (per > 1 && wides(per, least) > width + 1) per = Math.ceil(per / 2); bar.style.setProperty('--per', String(per)); bar.style.setProperty('--of', `${width}px`); for (const e of still) if (e.offsetHeight) { w = Math.max(w, e.offsetWidth); h += e.offsetHeight + 7 * u } return [w, h] }; s.classList.toggle('ui-high', !low)
      const r = room.row({ l: area.l + 5, r: area.r - 5, t: safe.t, b: safe.b }, { from: low ? safe.b : safe.t, up: low, till: one ? low ? midst[0].b : midst[0].t : low ? area.t : area.b, mid: (area.l + area.r) / 2, most: wides(n, least === tiny ? tiny : full), least: wides(least < full ? Math.ceil(n / 2) : n, least), gap: 8 * u }, walls, size); if (r) { size(r.width); return r }
    }
  }
  /** The goal takes the width there is: beside what stands across from it, or below that where beside it only a word or two would stand on each line. */
  private fitGoal(corner: HudAnchor, shut: readonly Box[], above?: Box): Box | undefined {
    const s = this.stacks.get('goal'); if (!s?.childElementCount) return; const { ui, u, safe, area } = this, gap = 8 * u, right = corner.endsWith('right') !== text.rtl /* where one writes from right to left all corners are the other way round */, low = corner.startsWith('bottom'), from = low ? above ? above.t - gap : safe.b : above ? above.b + gap : safe.t, faded = 14 * u /* its shade ends before it does */; s.classList.toggle('ui-right', corner.endsWith('right'))
    const fit = (width: number) => { s.style.setProperty('--gw', `${width.toFixed(0)}px`); const w = s.offsetWidth - faded, h = s.offsetHeight, x = right ? safe.r - w : safe.l, y = low ? from - h : from, p = ui.room.find(safe, w, h, { x, y, side: 3, gap }, shut) ?? { x, y }; return { x: p.x, y: p.y, w, h, reach: low ? -p.y : p.y + h } }
    const most = Math.min(400 * u, wide(safe)); let best = fit(most), room = wide(safe); for (const b of shut) if (b !== above && b.t < from + (low ? 0 : 44 * u) && b.b > from - (low ? 44 * u : 0)) room = Math.min(room, (right ? safe.r - b.r : b.l - safe.l) - gap)
    if (room < most && room > 200 * u) { const beside = fit(room + faded); if (beside.reach <= best.reach + 4) best = beside; else fit(most) }
    s.style.transform = `translate(${(best.x - (right ? faded : 0) - area.l).toFixed(0)}px,${(best.y - area.t).toFixed(0)}px)`; return { l: best.x, t: best.y, r: best.x + best.w, b: best.y + best.h }
  }
  /** @internal */ dispose() { this.g.root.classList.remove('ui-boarded'); this.watch.disconnect(); for (const a of this.el.getAnimations?.({ subtree: true }) ?? []) a.cancel() /* one that never began would hold the whole round */; for (const who of [this, this.world, this.toasts, ...this.words]) this.ui.room.hold(who, 0); this.el.remove(); this.items.clear(); this.marks = []; this.signs = []; this.task = undefined; this.lives.clear(); this.pops = []; this.timed = []; this.lessons = []; this.line = []; this.on = []; this.lettering = undefined }
}
/** Where something is seen, also what rides or is carried. */
/** What somebody has learnt once and for all: names, kept on this device. */
export const knows = (g: Game, name: string): boolean => (g.save.$taught as string[] | undefined)?.includes(name) ?? false
export const learn = (g: Game, name: string) => { if (!knows(g, name)) g.save.$taught = [...g.save.$taught ?? [], name] }
/** How tall something is, from its model. */
export function tallness(e: Entity): number { const own = (e as any).tall ?? (e as any).height; if (typeof own === 'number' && own > 0) return own; const size = e.g.assets.meta('model', e.name)?.size; if (size) return size[1] * e.scale.y; const b = _box.setFromObject(e._ob); return Number.isFinite(b.max.y) ? Math.max(0.3, b.max.y - e._ob.position.y) : 1.6 * e.scale.y }
/** Dark or white, whichever is read better on a colour the game chose. */
const inkOn = (c: string | undefined, ui: Ui) => !c || !/^#([\da-f]{3}){1,2}$/i.test(c) ? 'var(--g-accent-ink)' : contrast('#ffffff', c) >= 2.6 ? '#fff' : '#20242c'
const solid = (ui: Ui, c?: string) => !c || c.startsWith('var') ? ui.current.accent : c
