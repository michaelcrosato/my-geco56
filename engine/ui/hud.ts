// What players see while playing: bars, counters, goals, markers, a map. Every element is written to only when its value changes.
import { Box3, Matrix4, Vector3 } from 'three'
import type { Player } from '../input/input'
import type { StandingOptions } from './standings'
import type { Ui } from './ui'
import { Entity } from '../core/entity'
import { check, fail, guard, report, suggest, warn } from '../core/errors'
import { clamp, damp, fxRng, toVec, type Place } from '../core/math'
import { contrast } from './tint'
import { cls, div, esc } from './ui'
import { clock, num, sourceOf, t as text } from './lines'

export type HudAnchor = 'top-left' | 'top' | 'top-right' | 'left' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right' | 'center'
export type Crosshair = 'dot' | 'cross' | 'circle' | 'brackets' | 'none'
export interface HudBarOptions {
  /** Stays on the screen. Default: in first person and in dark looks it shows for some seconds when it changes, and while Tab is held. */
  keep?: boolean
  /** What it shows now: () => hero.hp. */
  value: () => number
  /** What full means. Default 1. */
  max?: number | (() => number)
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
  icon?: string
}
export interface HudGoalOptions {
  /** What it is about: a tag, a list of entities or a list of places. What is left gets a sign, the nearest one also from the edge of the screen, and the goal counts them. */
  of: string | (Entity | Place)[]
  /** Is this one done? (key) => key.data.wound. Default: it is gone. */
  done?: (thing: any) => unknown
  /** Icon of the signs. Default 'arrow_down'. */
  icon?: string
  /** Colour of the signs, #rrggbb. Default the accent colour. */
  color?: string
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
interface Item { el: HTMLElement; /** Seconds it stays when it need not; undefined: always there. */ stir?: number; quiet?: boolean; /** Decides on the plate once it is drawn. */ plate?: boolean; html?: boolean; /** Its own box is empty, but things are drawn from it: where they are. */ odd?: string; at?: HudAnchor; update?: (dt: number) => void; hidden?: boolean; gone?: () => void }
interface Pop { el: HTMLElement; span: HTMLElement; t: number; life: number; at: Vector3; dx: number; dy: number; size: number; crit: boolean; live: boolean; key: string; on: Entity | null; n: number; first: number }
interface Mark { el: HTMLElement; ptr: HTMLElement; far: HTMLElement | null; text: string; to: Entity | Vector3; o: HudMarkerOptions; h: number; edge: boolean | null; turn: number; shown: boolean; alive: boolean; x: number; y: number; /** Behind big lettering. */ lost?: boolean; /** Out of view, and how far away. */ out?: boolean; d?: number; faint?: boolean; /** Size and strength it is drawn with. */ k?: number; f?: number }
interface Lesson { /** Shown long enough: it only waits to be done. */ quiet?: boolean; text: string; o: HudHintOptions; acts: string[]; used: Set<string>; went: number; t: number; end: () => void; told: Promise<void> }
interface Box { l: number; t: number; r: number; b: number }
interface Life { faint?: boolean; el: HTMLElement; bar: HTMLElement; trail: HTMLElement; e: Entity; o: HudHealthOptions; h: number; was: number; now: number; late: number; hold: number; show: number; on: boolean; a: string; b: string }
const SIDE: Record<HudAnchor, string> = { 'top-left': 'tl', top: 't', 'top-right': 'tr', left: 'l', right: 'r', 'bottom-left': 'bl', bottom: 'b', 'bottom-right': 'br', center: 'c' }
const CORNERS: HudAnchor[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const _v = new Vector3(), _m = new Matrix4(), _box = new Box3(), _p = { x: 0, y: 0, w: 1 }
/** The signs of goals, which rest with their goal. */ const SIGNS = new WeakSet<object>()
const call = <T>(v: T | (() => T)): T => typeof v === 'function' ? (v as () => T)() : v

/** The heads-up display of one player, or of everybody. */
export class Hud {
  /** Covers this player's part of the screen. */
  readonly el = div('ui-hud')
  /** @internal its size or contents changed */ dirty = true
  private world = div('ui-world'); private stacks = new Map<HudAnchor, HTMLElement>(); private items = new Map<string, Item>(); private toasts = div('ui-toasts'); private marks: Mark[] = []; private lives = new Map<Entity, Life>(); private pops: Pop[] = []; private banners: (() => void)[] = []; private banned = false; private lessons: Lesson[] = []; private asked = new Map<string, number>()
  /** Where the display and the thumbs are: messages and signs keep clear of it. */ private solid: Box[] = []; /** The same for signs, with one box for each hand. */ private walls: Box[] = []; /** Where the messages are. */ private said: Box = { l: 0, t: -1e5, r: 0, b: -1e4 }; /** Where big lettering stands. */ private big: Box = { l: 0, t: -1e5, r: 0, b: -1e4 }; private busyTill = 0; private now = 0; private check = 0
  /** Height taken at the bottom, so that subtitles stay above it. */ private floor = 0
  private pv = new Matrix4(); private rect = [0, 0, 1, 1]; private aimEl?: HTMLElement; private watch: ResizeObserver; private wait = 0; private spare: Life[] = []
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
  /** @internal */ _calm?: boolean; private lost = 0; private stood = new Vector3(); private peeks = false; private stocks = new Map<string, () => unknown>(); private hushed = false
  /** @internal what is left to throw, if the display counts it */ stock(): number | undefined { let n: number | undefined; for (const f of this.stocks.values()) { const v = Number(f()); if (isFinite(v)) n = (n ?? 0) + v } return n }
  /** Who shows itself and who rests. */
  private settle(dt: number) {
    const { g } = this, calm = this.calm, me = (this.player ?? g.player)?.entity as any, goal = this.items.get('goal'); this.el.classList.toggle('ui-calm', calm)
    this.peeks = !calm || g.inputs.devices.keys.on.is('Tab')
    // Whoever has found nothing and gone nowhere for a minute is told again.
    if (goal && me && !g.paused) { if (me._ob.position.distanceToSquared(this.stood) > 144) { this.stood.copy(me._ob.position); this.lost = 0 } if ((this.lost += dt) > 60) { this.lost = 0; goal.stir = 6 } }
    const aims = !!me?.gun && me.aiming > 0.3
    for (const [id, i] of this.items) { if (i.stir === undefined) continue; if (i.stir > 0) i.stir -= dt; const off = !this.peeks && i.stir <= 0 && !(aims && i.el.matches('.ui-count,.ui-text')); if (off !== !!i.quiet) i.el.classList.toggle('ui-rest', i.quiet = off); if (id === 'goal') this.hushed = off }
    if (!goal) this.hushed = false
  }
  /** Which camera it belongs to. */ private get view() { return this.player ? Math.min(this.player.view, this.g.render.rigs.length - 1) : 0 }
  /** The displays that show things in the world: this one, or every player's when the shared one is asked. */
  private each(): Hud[] { const g = this.g; return !this.player && g.render.rigs.length > 1 ? g.players.filter((p) => p.local && !p.bot).slice(0, g.render.rigs.length).map((p) => p.hud) : [this] }

  // ---- places ----
  private stack(at: HudAnchor) {
    if (!(at in SIDE)) fail(`There is no place "${at}" on the screen.`, suggest(at, Object.keys(SIDE)))
    let s = this.stacks.get(at); if (!s) { this.stacks.set(at, s = div(`ui-at ui-at-${SIDE[at]}`)); this.el.insertBefore(s, this.toasts); this.watch.observe(s) } return s
  }
  private put(id: string, item: Item) {
    this.remove(id)
    // Several people on one picture: everyone keeps to a corner of their own.
    if (this.player && this.g.render.rigs.length === 1 && item.at && item.at !== 'center') item.at = CORNERS[this.player.index % 4]
    if (item.at) { const s = this.stack(item.at); if (item.at.startsWith('bottom')) s.insertBefore(item.el, s.firstChild); else s.appendChild(item.el); if (/right/.test(item.at)) item.el.classList.add('ui-flip') }
    this.items.set(id, item); this.dirty = true; return item.el
  }
  /** Reads a value of the game's, and says which one it was when that goes wrong. */
  private read(id: string, f: () => any) { const v = guard(`g.hud '${id}'`, f); if (typeof v === 'number' && Number.isNaN(v)) { report(new Error(`g.hud '${id}': its value is NaN.\n  Fix: the function you gave it reads something that is not a number yet.`)); return 0 } return v }

  // ---- bars, counters, text ----
  /** A bar that follows a value, with a trail where it shrinks and a pulse when it is low. Give an entity instead of options to show its health. */
  bar(id: string, o: HudBarOptions | Entity | (() => number)): HTMLElement {
    if (typeof o === 'function') o = { value: o }; if (o instanceof Entity) { const e = o; o = { value: () => e.hp, max: () => e.maxHp, icon: 'heart' } }
    check(o, 'HudBarOptions', `g.hud.bar('${id}')`); const opt = o, col = o.color ?? (o.icon === 'heart' || !o.icon && /health|life|hp/i.test(id) ? 'var(--g-bad)' : 'var(--g-accent)')
    const el = div('ui-it ui-bar', `${this.ui.icon(o.icon)}${o.label ? `<span class="ui-lab">${esc(o.label)}</span>` : ''}<div class="ui-track"><div class="ui-trail"></div><div class="ui-fill"></div>${o.segments ? '<div class="ui-seg"></div>' : ''}${o.number ? '<div class="ui-n"></div>' : ''}</div>`), q = (c: string) => el.querySelector<HTMLElement>(c)!, fill = q('.ui-fill'), trail = q('.ui-trail'), number = o.number ? q('.ui-n') : null
    el.style.setProperty('--c', col); if (o.width) el.style.setProperty('--w', String(o.width)); if (o.segments) el.style.setProperty('--s', String(o.segments))
    let now = -1, want = 0, late = 0, hold = 0, fa = '', ta = '', tx = '', low = false; const min = o.low ?? 0.25
    const item: Item = { stir: o.keep ? undefined : 6, el, at: o.at ?? 'top-left', update: (dt) => {
      const v = this.read(id, opt.value), max = opt.max === undefined ? 1 : this.read(id, () => call(opt.max!)), k = max > 0 ? clamp(v / max) : 0
      if (now < 0) now = late = want = k
      if (item.stir !== undefined && k !== want && (Math.abs(k - want) > 0.015 || Math.floor(k * 4) !== Math.floor(want * 4)) || low && k > 0) item.stir = Math.max(item.stir ?? 0, 3.5); if (o.keep) item.stir = undefined
      if (k !== want) { if (k < want) hold = 0.4; want = k; const l = min > 0 && k <= min; if (l !== low) { el.classList.toggle('ui-low', low = l); if (l && k > 0 && opt.icon === 'heart' && late > 0 && !this.g.over && !this.calm) this.warning(this.ui.shell.word('lowhealth'), { icon: 'heart' }) } }
      now = Math.abs(now - want) < 0.002 ? want : damp(now, want, 18, dt); if (hold > 0) hold -= dt; else late = late > now ? Math.max(now, late - dt * 0.8) : now; if (late < now) late = now
      const a = `translateX(${((now - 1) * 100).toFixed(1)}%)`, b = `translateX(${((late - 1) * 100).toFixed(1)}%)`; if (a !== fa) fill.style.transform = fa = a; if (b !== ta) trail.style.transform = ta = b
      if (number) { const s = num(Math.ceil(v)); if (s !== tx) number.textContent = tx = s }
    } }; return this.put(id, item)
  }
  /** A number with an icon: coins, kills, ammunition. It hops when it changes. */
  count(id: string, o: HudCountOptions | (() => number | string)): HTMLElement {
    if (typeof o === 'function') o = { value: o }; check(o, 'HudCountOptions', `g.hud.count('${id}')`); const el = div('ui-it ui-count', `${this.ui.icon(o.icon)}<span class="ui-v"></span>${o.label ? `<span class="ui-lab">${esc(o.label)}</span>` : ''}`), v = el.querySelector<HTMLElement>('.ui-v')!; if (o.color) el.style.setProperty('--c', o.color)
    if (o.icon) { const title = o.label ?? id.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()); this.ui.lore.set(`count:${id}`, { title, icon: o.icon, color: o.color }) }
    const text = document.createTextNode(''), more = document.createElement('small'); v.append(text, more); let was: any, shown = 0, s = '', m = ''; const O = o; if (/bottle|stone|rock|cans?$|flare|brick|throw|grenade/i.test(`${id} ${o.icon ?? ''}`)) this.stocks.set(id, () => O.value()); else this.stocks.delete(id)
    const item: Item = { stir: o.keep ? undefined : 6, el, at: o.at ?? 'top-right', update: (dt) => {
      const n = this.read(id, o.value), max = o.max === undefined ? undefined : this.read(id, () => call(o.max!))
      if (n !== was) { if (item.stir !== undefined && was !== undefined) item.stir = 4; if (was === undefined || typeof n !== 'number') shown = +n || 0; else v.animate?.([{ transform: 'none' }, { transform: `scale(${n > was ? 1.28 : 0.84})` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); was = n }
      if (typeof n === 'number') shown = Math.abs(shown - n) < 0.6 ? n : damp(shown, n, 14, dt)
      const t = typeof n !== 'number' ? String(n ?? '') : o.format ? String(this.read(id, () => o.format!(shown === n ? n : Math.round(shown)))) : num(shown === n ? n : Math.round(shown)); if (t !== s) text.data = s = t
      const x = max === undefined ? '' : ` / ${typeof max === 'number' ? num(max) : max}`; if (x !== m) more.textContent = m = x
    } }; return this.put(id, item)
  }
  /** Words on the screen. *word* stands out, [jump] shows the button. */
  text(id: string, o: HudTextOptions | string | (() => string)): HTMLElement {
    const opt: HudTextOptions = typeof o === 'string' || typeof o === 'function' ? { value: o } : check(o, 'HudTextOptions', `g.hud.text('${id}')`), el = div(`ui-it ui-text ${cls(opt.size)}`, `${this.ui.icon(opt.icon)}<span></span>`), v = el.lastElementChild as HTMLElement; if (opt.color) el.style.color = opt.color; let s: string | undefined
    const item: Item = { stir: opt.keep || opt.size === 'big' || opt.size === 'huge' || opt.at === 'center' ? undefined : 6, el, at: opt.at ?? 'top', update: () => { const t = String(typeof opt.value === 'function' ? this.read(id, opt.value) ?? '' : opt.value); if (t !== s) { if (item.stir !== undefined) item.stir = 4.5; v.innerHTML = this.ui.rich(s = t, this.player ?? undefined); el.classList.toggle('ui-hide', !t) } } }; return this.put(id, item)
  }
  /** A clock: counts up, or down with from. Taking it away, or starting it again, also calls off what it would have done. */
  timer(id: string, o: HudTimerOptions | number = {}): HTMLElement {
    if (typeof o === 'number') o = { from: o }; check(o, 'HudTimerOptions', `g.hud.timer('${id}')`); const { g } = this, t0 = g.time, end = o.from !== undefined && o.done && !g.demo ? g.after(o.from, o.done) : undefined, el = div('ui-it ui-timer', `${this.ui.icon(o.icon)}<span></span>`), v = el.lastElementChild as HTMLElement; let s = '', tick = -1, late = false
    return this.put(id, { el, at: o.at ?? 'top', gone: () => end?.cancel(), update: () => {
      const down = o.from !== undefined, t = Math.max(0, o.value ? this.read(id, o.value) : down ? o.from! - (g.time - t0) : g.time - t0), whole = down ? Math.ceil(t) : Math.floor(t), last = down && t <= (o.warn ?? 10) && t > 0
      const x = clock(whole); if (x !== s) v.textContent = s = x; if (last !== late) el.classList.toggle('ui-late', late = last); if (last && whole !== tick) { tick = whole; this.ui.sound('tick'); if (whole <= 5 && !this.g.over) this.warning(num(whole), { seconds: 0.96 }) }
    } })
  }
  /** What the player should do now, with progress if you like: g.hud.goal('Relight the beacons', () => `${n} / 3`). Or tell it what it is about, and it marks what is left, points there and counts: g.hud.goal('Wind the keys', { of: 'key', done: (k) => k.data.wound }). Pass null when there is nothing to do. */
  goal(text: string | null, value?: (() => string | number) | HudGoalOptions): void {
    if (value && typeof value !== 'function') { check(value, 'HudGoalOptions', 'g.hud.goal'); if (typeof value.of !== 'string' && !Array.isArray(value.of)) fail('g.hud.goal() was not told what it is about.', "Give a tag or a list: g.hud.goal('Wind the keys', { of: 'key', done: (k) => k.data.wound }).") }
    const old = this.items.get('goal'), left = (o: HudGoalOptions) => this.leftOf(o); if (old && (old as any).say === text) { const it = old as any, about = value && typeof value !== 'function' ? value : undefined; it.more = about ? undefined : value; if (about && it.hunt) it.hunt.o = about; else { it.hunt?.stop(); it.hunt = about && left(about) } return }
    if (old) { old.el.classList.add('ui-done'); old.el.querySelector('.ui-ic')!.innerHTML = this.ui.icon('check'); this.items.delete('goal'); old.gone?.(); this.ui.later(1.1, () => { old.el.remove(); this.dirty = true }) }
    this.lost = 0; if (!text || this.g.attract?.now || this.g.challenge) return // a clip has none, and a challenge one of its own
    const el = div('ui-it ui-goal', `${this.ui.icon('flag')}<span>${this.ui.rich(text, this.player ?? undefined)}<b></b></span>`), b = el.querySelector('b')!; let s = ''
    const item: Item & { say: string; more?: () => string | number; hunt?: ReturnType<typeof left> } = { el, stir: 6, at: 'top-left', say: text, hunt: value && typeof value !== 'function' ? left(value) : undefined, more: typeof value === 'function' ? value : undefined, gone: () => item.hunt?.stop(), update: (dt) => { const t = item.hunt ? item.hunt.look(dt) : item.more ? String(this.read('goal', item.more) ?? '') : ''; if (t !== s) { item.stir = 6; this.lost = 0; if (s) b.animate?.([{ transform: 'scale(1.4)' }, { transform: 'none' }], { duration: 300 }); b.textContent = s = t } } }
    this.remove('goal'); this.put('goal', item); el.animate?.([{ opacity: 0, transform: 'translateX(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)' })
  }

  /** @internal Follows the things a goal is about: who is left, their signs, and how many are done. */
  leftOf(o: HudGoalOptions, whose = 'g.hud.goal()') {
    const { g } = this, known: (Entity | Place)[] = [], signs = new Map<Entity | Place, { sign: { remove(): void }; o: HudMarkerOptions }>(), at = new Vector3(); let wait = 0, said = '', had = -1
    const far = (x: Entity | Place) => { const eye = g.render.rigs[this.view].three.position; let least = Infinity; if (x instanceof Entity) at.copy(x._ob.position); else toVec(x, at, (a, b) => g.groundAt(a, b), 'g.hud.goal of'); for (const p of this.player ? [this.player] : g.players) if (p === g.player || p.local && !p.bot) least = Math.min(least, at.distanceToSquared(p.entity?._ob.position ?? eye)); return least }
    // Lists are often written anew on every step: the same place is still the same one.
    const same = (a: any, b: any) => a === b || (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => v === b[i]) : !!a?.isVector3 && !!b?.isVector3 && a.equals(b)); let tag: unknown, none = 0
    const hunt = { o, stop: () => { for (const s of signs.values()) s.sign.remove(); signs.clear() }, look: (dt: number) => {
      if ((wait -= dt) > 0) return said; wait = 0.12; const { of, done, icon = 'arrow_down', color } = hunt.o
      if (typeof of === 'string') { if (tag !== of) { tag = of; known.length = none = 0 } if (!known.length && none >= 0 && (none += 0.12) > 5) { none = -1; warn(`${whose} is about "${of}", but nothing with that tag has been there for 5 seconds.`, suggest(of, [...(g as any).byTag.keys()]) || `Give the things tag: '${of}', or a list: { of: [door, [4, 12]] }.`) } for (const e of g.all(of)) if (!known.includes(e)) known.push(e) } else { const now = of.map((x) => known.find((k) => same(k, x)) ?? x); known.length = 0; known.push(...now) }
      const open = known.filter((x) => !(done ? this.read('goal', () => done(x)) : x instanceof Entity && !x.alive) && !(x instanceof Entity && !x.alive)), near = open.map((x) => ({ x, d: far(x) })).sort((a, b) => a.d - b.d).slice(0, 6)
      for (const [x, s] of signs) if (!near.some((n) => n.x === x)) { s.sign.remove(); signs.delete(x); if (!open.includes(x) && x instanceof Entity && x.alive) this.popup(x, '', { icon: 'check', color: this.ui.current.good, size: 1.5 }) }
      near.forEach(({ x }, i) => { let s = signs.get(x); if (!s) { const so: HudMarkerOptions = { icon, color }; SIGNS.add(so); signs.set(x, s = { o: so, sign: this.marker(x as Entity, so) }) } s.o.edge = !i })
      if (had >= 0 && open.length < had) this.ui.sound('ui_ok'); had = open.length; return said = known.length > 1 ? `${num(known.length - open.length)} / ${num(known.length)}` : ''
    } }; return hunt
  }

  /** @internal the goal as it can be written down, for a checkpoint */ get quest(): { text: string; of?: string | number[][] } | undefined {
    const it = this.items.get('goal') as any, o = it?.hunt?.o as HudGoalOptions | undefined; if (!it?.say) return; if (!o || o.done) return { text: it.say }
    if (typeof o.of === 'string') return { text: it.say, of: o.of }; return o.of.some((x) => x instanceof Entity) ? { text: it.say } : { text: it.say, of: o.of.map((x) => toVec(x, new Vector3(), (a, b) => this.g.groundAt(a, b)).toArray()) }
  }
  /** @internal what the player should do, for How to play */ get aim(): string | undefined { return (this.items.get('goal') as any)?.say }

  // ---- messages ----
  /** @internal One message at a time in one place at the top, the most important first; the others wait a moment or are dropped. For games too fast to read two: races switch it on (ui.lane). */
  private get lane() { return this.ui.lane } private line: { el: HTMLElement; rank: number; left: number; seen: number; wait: number }[] = []; private on?: { el: HTMLElement; rank: number; left: number; seen: number; wait: number }; private muted = 0
  /** In split screen a message for everybody is told in each half, not across the seam. */
  private halves(tell: (h: Hud) => void) { const all = this.lane ? this.each().filter((h) => h !== this) : []; all.forEach(tell); return all.length > 0 }
  /** @internal Nothing is said for some seconds: something large stands there. */ mute(seconds: number) { this.muted = seconds; this.pickLine() }
  /** @internal rank: 1 news, 2 what happened to me, 3 laps, 4 what decides the race */
  say(html: string, o: { rank?: number; seconds?: number; kind?: string; cls?: string } = {}): HTMLElement { const el = div(o.cls ?? `ui-toast ${cls(o.kind)}`, html); this.queue(el, o.rank ?? 1, o.seconds ?? 2.2); return el }
  private queue(el: HTMLElement, rank: number, seconds: number) { el.classList.add('ui-hide'); this.toasts.appendChild(el); this.ui.flow(el); const l = { el, rank, left: seconds, seen: 0, wait: 0 }; this.line.push(l); this.ui.swipes.note(el, () => { this.drop(l); this.pickLine() }); this.pickLine() }
  private pickLine() {
    let best = this.on; if (best && best.seen > 1.1) for (const l of this.line) if (l.rank === best.rank && l.wait < best.wait + 1e3 && l !== best) best = l; for (const l of this.line) if (!best || l.rank > best.rank) best = l
    if (best !== this.on) { const was = this.on; if (was && was.left < 0.9) this.drop(was); else if (was) was.wait = 0; this.on = best }
    const quiet = this.muted > 0 || !!this.alarm; for (const l of this.line) l.el.classList.toggle('ui-hide', quiet || l !== this.on); this.under()
  }
  private drop(l: { el: HTMLElement }) { this.line = this.line.filter((x) => x !== l); l.el.remove(); if (this.on === l) this.on = undefined }
  private runLine(dt: number) {
    let turn = false; if (this.muted > 0 && (this.muted -= dt) <= 0) turn = true; if (this.muted > 0 || this.alarm) { for (const l of [...this.line]) if ((l.wait += dt) > 4 && l.rank < 3) this.drop(l); return }
    for (const l of [...this.line]) if (l === this.on) { l.left -= dt; l.seen += dt; if (l.left <= 0) { this.drop(l); turn = true } } else if ((l.wait += dt) > 1.6 + l.rank) this.drop(l)
    if (turn || !this.on && this.line.length || this.on && this.on.seen > 1.1 && this.line.length > 1) this.pickLine()
  }
  /**
   * Teaches while playing: one strip with one lesson, gone once it is done. g.hud.hint('[jump] twice to fly') goes when jump has been used; g.hud.hint('Wake the bell', { done: () => bell.data.awake }) when you say so.
   * A new one comes before an older one, which returns if it is still to be done; the same text again changes nothing, so it may be called on every step. Await it to go on when it is done, or when another took its place. null takes all away.
   */
  hint(text: string | null, o: HudHintOptions = {}): Promise<void> {
    check(o, 'HudHintOptions', 'g.hud.hint'); const { g } = this; const told2: Promise<void>[] = []; if (this.halves((h) => { told2.push(h.hint(text, o)) })) return Promise.race(told2); if (g.demo) return new Promise(() => { /* nobody learns anything behind the title */ }); if (g.attract?.now || g.challenge) return g.wait(0.1) // in a clip the computer knows already, and a challenge says what there is to do
    if (!text) { for (const l of this.lessons.splice(0)) l.end(); this.teach(); return Promise.resolve() }
    // Called on every step while a player stands somewhere: what they have learned does not come back until they return.
    const last = this.asked.get(text), old = this.lessons.find((l) => l.text === text); this.asked.set(text, g.time); if (old) { old.o = o; return old.told } if (last !== undefined && g.time - last < 0.5) return Promise.resolve()
    const acts = [...text.matchAll(/\[(\w+)\]/g)].map((m) => m[1]).filter((n) => n === 'move' || n === 'look' || g.inputs.index.has(n)); let end!: () => void; const told = new Promise<void>((r) => { end = () => { g.clock.woke = true; r() } })
    for (const [, n] of text.matchAll(/\[(\w+)\]/g)) if (!acts.includes(n)) warn(`g.hud.hint(${JSON.stringify(text)}): the game has no button called "${n}".`, suggest(n, ['move', 'look', ...g.inputs.index.keys()]))
    // One without an end of its own only stays until the next. Whoever waits for it goes on.
    const keep = this.lessons.filter((l) => l.o.done || l.acts.length).slice(-3); for (const l of this.lessons) if (!keep.includes(l)) l.end(); this.lessons = keep; keep.push({ text, o, acts, used: new Set(), went: 0, t: 0, end, told }); this.teach(); return told
  }
  private teach() {
    const l = this.lessons.filter((x) => !x.quiet).pop(), old = this.items.get('$hint') as any; if (old?.lesson === l) return; if (!l) { if (old) { old.lesson = null; old.el.classList.add('ui-out'); this.later(0.25, () => { if (this.items.get('$hint') === old) this.remove('$hint') }) } return }
    this.put('$hint', { el: div('ui-it ui-hint', `${this.ui.icon(l.o.icon)}<span>${this.ui.rich(l.text, this.player ?? undefined)}</span>`), lesson: l } as any); const el = this.items.get('$hint')!.el; this.toasts.insertBefore(el, this.toasts.firstChild); el.classList.toggle('ui-wide', el.scrollWidth > el.clientWidth + 2); this.under(); this.ui.swipes.note(el, () => { l.quiet = true; this.remove('$hint'); this.teach() })
  }
  /** @internal lessons end in game time, so that rules may wait for them */
  tick(dt: number) {
    if (!this.lessons.length || this.ui.talk.busy && !this.ui.shell.online) return; const top = this.lessons.filter((x) => !x.quiet).pop()
    for (const l of [...this.lessons]) {
      if (l !== top && !l.quiet) continue; l.t += dt
      for (const n of l.acts) if (!l.used.has(n)) for (const p of this.player ? [this.player] : this.g.players) { if (p.bot) continue; const i = p.input; if (n === 'move' ? i.dir.lengthSq() > 0.1 && (l.went += dt) > 0.35 : n === 'look' ? Math.abs(i.look.x) + Math.abs(i.look.y) > 1e-4 && (l.went += dt) > 0.35 : i.down(n)) l.used.add(n) }
      const { done, seconds } = l.o, over = l.t > 0.7 && (done ? !!guard('g.hud.hint done', done) : l.acts.length ? l.t > 1.6 && l.used.size === new Set(l.acts).size : l.t > (seconds ?? Math.min(12, 2.4 + sourceOf(l.text).length / 15 /* the same on every machine of a round, whatever language it shows */)))
      // Nobody reads the same line for a whole lap: it goes, and what waits for it to be done goes on waiting.
      if (!over && !(seconds && l.t > seconds)) { if (!l.quiet && !seconds && l.t > 12) { l.quiet = true; this.teach() } continue }
      this.lessons.splice(this.lessons.indexOf(l), 1); l.end(); const it = this.items.get('$hint') as any; if (it?.lesson === l) { it.lesson = null; if (over && (done || l.acts.length)) { it.el.classList.add('ui-done'); this.ui.sound('ui_ok') } this.later(over ? 0.55 : 0, () => { if (this.items.get('$hint') === it) this.teach() }) }
    }
  }
  private alarm?: { el: HTMLElement; text: string; until: number }; /** Where the warning stands. */ private alert: Box = { l: 0, t: -1e5, r: 0, b: -1e4 }
  /** Something the player must know now: g.hud.warning('Wrong way!'). It has a place of its own that nothing else covers, and hints step aside for it. Call it on every step for as long as it is true, or once. null takes it away. Low health and the last seconds of a clock warn by themselves. */
  warning(text: string | null, o: HudWarningOptions = {}): void {
    check(o, 'HudWarningOptions', 'g.hud.warning'); if (this.g.demo || this.halves((h) => h.warning(text, o))) return; const old = this.alarm, until = this.now + (o.seconds ?? (old?.text === text ? 0.35 : 1.6)); if (old && old.text === text) { old.until = Math.max(old.until, until); return }
    old?.el.remove(); this.alarm = undefined; if (text) { const el = div(`ui-alarm ${text.length < 3 ? 'geco-count' : ''}`, `${text.length < 3 && !o.icon ? '' : this.ui.icon(o.icon ?? 'warning')}<span>${this.ui.rich(text, this.player ?? undefined)}</span>`); this.el.appendChild(el); this.alarm = { el, text, until } } if (this.lane) this.pickLine(); else this.under()
  }
  /** A short message at the top that goes away by itself. */
  toast(text: string, o: HudToastOptions = {}): void {
    check(o, 'HudToastOptions', 'g.hud.toast'); if (this.g.demo || this.g.challenge?.state === 'ready' || this.halves((h) => h.toast(text, o))) return
    const icon = o.icon ?? { good: 'check', warn: 'warning', bad: 'warning', info: undefined }[o.kind ?? 'info'], el = div(`ui-toast ${cls(o.kind)}`, `${this.ui.icon(icon)}<span>${this.ui.rich(text, this.player ?? undefined)}</span>`); if (this.lane) { this.queue(el, o.kind === 'bad' || o.kind === 'warn' ? 2 : 1, Math.min(2.4, o.seconds ?? 2.2)); return } this.toasts.appendChild(el); this.ui.flow(el); const all = this.toasts.querySelectorAll('.ui-toast'); for (let i = 0; i < all.length - (this.calm ? 1 : 2); i++) all[i].remove(); this.under(); const gone = () => { el.remove(); this.under() }
    this.ui.swipes.note(el, gone); this.later(o.seconds ?? 2.8, () => { el.classList.add('ui-out'); this.later(0.2, gone) })
  }
  /** Big lettering across the picture: g.hud.banner('Wave 3', 'Fliers incoming'). While somebody plays it soon becomes a strip at the top; { hold: true } stops the game for it instead. Several wait for each other. Await it to go on after it. */
  banner(title: string, text = '', o: HudBannerOptions | number = {}): Promise<void> {
    const { g, ui } = this; if (g.demo) return new Promise(() => { /* the title has lettering of its own */ }); if (g.challenge?.state === 'ready') return g.wait(0.1) // and so has a challenge before it starts
    const { seconds = 2.2, hold = false } = typeof o === 'number' ? { seconds: o } : check(o, 'HudBannerOptions', 'g.hud.banner'), stop = hold && !ui.shell.online; let told!: () => void
    // Who waits for it does so in game time, which is the same on every machine.
    const read = stop ? new Promise<void>((r) => { told = r }) : g.wait((this.busyTill = Math.max(g.time, this.busyTill) + seconds) - g.time)
    if (hold && !stop) for (const p of g.players) { const e: any = p.entity; if (!e || e.steers === false) continue; e.steers = false; e.move?.({ x: 0, z: 0 }); e.safe = Math.max(e.safe ?? 0, seconds); g.after(seconds, () => { e.steers = true }) }
    if (this.lane && !hold) { const tell = (h: Hud) => h.say(`<b>${esc(title)}</b>${text ? `<span>${this.ui.rich(text, h.player ?? undefined)}</span>` : ''}`, { cls: 'ui-strip', rank: 3, seconds: Math.max(1.6, Math.min(3, seconds)) }); if (!this.halves(tell)) tell(this); return read }
    if (this.calm && !hold) { this.place(title, text, Math.max(3.4, seconds)); return read }
    const show = () => {
      const free = !hold && !(g as any).filming, big = free ? Math.min(seconds, text ? 1.15 : 0.95) : seconds, quick = free && ui.phone && seconds > 1.2, later = stop ? (s: number, fn: () => void) => void ui.later(s, fn) : (s: number, fn: () => void) => this.later(s, fn), go = stop ? ui.hold() : undefined
      if (quick) { this.strip(null, title, text, Math.max(1.6, seconds)); this.banned = false; later(Math.max(1.6, seconds), () => this.banners.shift()?.()); return }
      this.banned = true; const el = div('ui-banner'), [, , w, h] = this.rect, W = w * this.ui.w, H = h * this.ui.h; const letters = (wide: number) => this.ui.shell.letters(title, Math.min(wide, 720 * this.u), Math.min(H * (free && ui.phone ? 0.15 : 0.2), 112 * this.u), { rows: 2, align: 'center', arc: 0 }, !free).el; el.appendChild(letters(W * 0.78)); if (text) el.appendChild(div('', this.ui.rich(text, this.player ?? undefined), 'p')); this.el.appendChild(el)
      // One that is soon a strip stands there at once: many themes take longer than that to write it.
      // Where so much stands on a small screen that it fits nowhere, it goes between the corners.
      if (!this.under()) { el.firstElementChild!.replaceWith(letters(Math.max(W * 0.32, parseFloat(this.el.style.getPropertyValue('--mid')) || 0))); this.under() }
      const next = () => { this.banned = false; this.banners.shift()?.() }, leave = () => { el.classList.add('ui-out'); this.under(); later(0.24, () => { el.remove(); if (go) { go(); ui.boxes.answer(told) } next() }) }
      later(big, () => { if (seconds - big < 0.3 || (g as any).filming) leave(); else { this.strip(el, title, text, Math.max(1.4, seconds - big)); next() } })
    }
    if (this.banned) this.banners.push(show); else show(); return read
  }
  /** The name of a place or a chapter, small in a corner. */
  private place(title: string, text: string, seconds: number) { const el = div('ui-it ui-place', `<b>${esc(title)}</b>${text ? `<span>${this.ui.rich(text, this.player ?? undefined)}</span>` : ''}`); this.put('$place', { el, at: this.ui.touch ? 'top-left' : 'bottom-left' }); this.later(seconds, () => { if (this.items.get('$place')?.el !== el) return; el.classList.add('ui-rest'); this.later(0.6, () => { if (this.items.get('$place')?.el === el) this.remove('$place') }) }) }
  /** What a banner shrinks to while somebody plays: a line at the top edge, first among the messages. */
  private strip(big: HTMLElement | null, title: string, text: string, seconds: number) {
    const from = big && (big.querySelector('.ui-tl') ?? big).getBoundingClientRect(), el = div('ui-strip', `<b>${esc(title)}</b>${text ? `<span>${this.ui.rich(text, this.player ?? undefined)}</span>` : ''}`); big?.remove(); this.toasts.querySelector('.ui-strip')?.remove(); const first = this.toasts.firstElementChild; this.toasts.insertBefore(el, first?.classList.contains('ui-hint') ? first.nextSibling : first); this.under()
    if (!from) el.animate?.([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.3,.8,.3,1)' })
    const to = el.getBoundingClientRect(), k = !from ? 1 : Math.min(3, from.height / Math.max(1, to.height)); if (from) el.animate?.([{ transform: `translate(${(from.left + from.width / 2 - to.left - to.width / 2).toFixed(0)}px,${(from.top + from.height / 2 - to.top - to.height / 2).toFixed(0)}px) scale(${k.toFixed(2)})`, opacity: 0.5 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.3,.8,.3,1)' })
    const gone = () => { el.remove(); this.under() }; this.ui.swipes.note(el, gone); this.later(seconds, () => { el.classList.add('ui-out'); this.later(0.2, gone) })
  }
  /**
   * Who stands where, beside the scene that goes on: faces, places, scores, and what has changed since the last list. g.hud.standings('After round 2', g.players), or with { name, score, text, color, portrait }.
   * It leaves after some seconds, with null, or when the next one comes. g.report({ scores }) waits for the players instead, g.win({ scores }) ends the round.
   */
  standings(title: string | null, scores: (Player | StandingOptions)[] = [], o: { /** Default 4. 0 stays until the next one or null. */ seconds?: number; /** A line below the list: 'Press a button to go on'. */ note?: string } = {}): void {
    const old = this.board; this.board = undefined; this.g.root.classList.toggle('ui-boarded', title !== null && !this.g.demo); if (old) { old.classList.add('ui-out'); this.later(0.2, () => old.remove()) } if (title === null || this.g.demo) return
    const el = this.board = div('ui-board', title ? `<h2>${esc(title)}</h2>` : ''), list = el.appendChild(div('')), table = this.ui.standings.list(list, scores, 'g.hud.standings()'); if (o.note) el.appendChild(div('ui-note', this.ui.rich(o.note, this.player ?? undefined))); this.el.appendChild(el); table.fit(); table.slide()
    const { seconds = 4 } = o; if (seconds) this.later(seconds, () => { if (this.board === el) this.standings(null) })
  }
  private board?: HTMLElement
  /** Lines of even length leave air beside them: the box goes with the words. */
  private snug(el: HTMLElement) {
    const words = el.querySelector(':scope>span:last-child'); if (!words) return; el.style.width = ''; const s = document.createRange(); s.selectNodeContents(words); const r = words.getBoundingClientRect(); let l = Infinity, e = -Infinity; for (const q of s.getClientRects()) { l = Math.min(l, q.left); e = Math.max(e, q.right) }
    const spare = r.width - (e - l); if (spare > 6 && l < e) el.style.width = `${Math.ceil(el.offsetWidth - spare + 1)}px`
  }
  /** Messages and lettering of the other displays that lie over the same picture. */
  private others(): Box[] {
    const { ui, rect } = this, out: Box[] = []; for (const h of ui.huds) if (h !== this) { const x = (h.rect[0] - rect[0]) * ui.w, y = (h.rect[1] - rect[1]) * ui.h; for (const b of [h.said, h.big]) if (b.b > 0) out.push({ l: b.l + x, t: b.t + y, r: b.r + x, b: b.b + y }) } return out
  }
  /** The highest free place for something this wide in the middle, from a height on down. */
  private room(from: number, w: number, h: number, more?: Box, mid = this.W / 2) {
    const all = [...this.solid, ...this.others()]; if (this.alert.b > 0) all.push(this.alert); if (more) all.push(more); const gap = 8 * this.u, l = mid - w / 2 - gap, r = mid + w / 2 + gap; let y = from
    for (let i = 0; i < 12; i++) { let hit: Box | undefined; for (const s of all) if (s.l < r && s.r > l && s.t < y + h + gap && s.b > y - gap) { hit = s; break } if (!hit) return y; y = hit.b + gap + 1 }
    return -1
  }
  /** Messages stand under what is at the top, big lettering below the messages and off the hero. */
  private under(): boolean {
    for (const c of this.toasts.children) if (!c.classList.contains('ui-strip')) this.snug(c as HTMLElement)
    const { toasts, u, H } = this, base = parseFloat(getComputedStyle(this.el).paddingTop) || 0; let low = base
    // A warning comes before all else. Of the rest two at a time: the newest, and a lesson waits for the news.
    const A = this.alarm?.el; this.alert.b = -1e4; if (A) { const w = A.offsetWidth, h = A.offsetHeight, y = this.room(this.lane ? base : Math.max(base, H * 0.15), w, h), t = y < 0 || y > H * 0.62 ? H * 0.22 : y; A.style.top = `${t.toFixed(0)}px`; Object.assign(this.alert, { l: (this.W - w) / 2, r: (this.W + w) / 2, t, b: t + h }) }
    const lesson = toasts.querySelector('.ui-hint'), strip = toasts.querySelector('.ui-strip:not(.ui-out)'), news = [...toasts.querySelectorAll('.ui-toast:not(.ui-out)')], many = news.length + (strip ? 1 : 0); if (this.lane) lesson?.classList.toggle('ui-hide', !!A || !!this.on || this.muted > 0); else { lesson?.classList.toggle('ui-hide', !!A || many > 1); news.forEach((x, i) => x.classList.toggle('ui-hide', !!strip && i < news.length - 1)) }
    if (toasts.childElementCount) {
      const wide = () => { let w = 0; for (const c of toasts.children) w = Math.max(w, (c as HTMLElement).offsetWidth); return w }, S = toasts.style; S.left = S.right = ''; let w = wide(), h = toasts.offsetHeight, mid = this.W / 2, y = this.room(base, w, h)
      // Where the middle is taken, beside it: from the display on one side to the display on the other.
      if (y < 0 || y > H * 0.4) { let a = 0, b = this.W; for (const s of this.solid) if (s.t < base + 70 * u) { if (s.l + s.r < this.W * 1.1) a = Math.max(a, s.r); else b = Math.min(b, s.l) } a += 10 * u; b -= 10 * u; if (b - a > 180 * u) { S.left = `${a.toFixed(0)}px`; S.right = `${(this.W - b).toFixed(0)}px`; w = wide(); h = toasts.offsetHeight; const z = this.room(base, w, Math.min(h, 80 * u), undefined, (a + b) / 2); if (z >= 0 && (y < 0 || z < y)) { y = z; mid = (a + b) / 2 } else S.left = S.right = '' } }
      // Where nothing is free at all, at least not on what stands in the middle.
      low = y; if (y < 0 || y > H * 0.62) { low = base; for (const s of this.solid) if (s.l < mid + 20 * u && s.r > mid - 20 * u && s.t < low + 20 * u && s.b < H * 0.5) low = Math.max(low, s.b + 8 * u) } S.top = `${low.toFixed(0)}px`; this.said.l = mid - w / 2; this.said.r = mid + w / 2; this.said.t = low; this.said.b = low + h; low += h + 12 * u } else this.said.b = -1e4
    this.big.b = -1e4; const b = this.el.querySelector<HTMLElement>(':scope>.ui-banner:not(.ui-out)'); if (!b) return true
    let w = 0; for (const c of b.children) w = Math.max(w, (c as HTMLElement).offsetWidth); const h = b.offsetHeight, from = Math.max(low, H * (this.ui.short ? 0.16 : 0.24)), hero = this.heroBox(), clear = (y: number) => y >= 0 && y + h < H * 0.86
    const y = [this.room(from, w, h, hero), this.room(low, w, h, hero), this.room(low, w, h)].filter(clear).sort((a, c) => Math.abs(a - from) - Math.abs(c - from))[0]; b.style.top = `${(y ?? from).toFixed(0)}px`; this.big.t = y ?? from; this.big.b = this.big.t + h; this.big.l = (this.W - w) / 2; this.big.r = (this.W + w) / 2; return y !== undefined
  }
  /** Where the hero is on the screen. */
  private heroBox(): Box | undefined {
    const e = (this.player ?? this.g.player)?.entity; if (!e?.alive) return; this.aimView(); const q = e._ob.position, tall = tallness(e), a = this.project(q.x, q.y + tall, q.z), t = a.y, x = a.x; if (a.w < 0) return; const b = this.project(q.x, q.y, q.z).y, half = Math.max(10 * this.u, (b - t) * 0.4); return { l: x - half, r: x + half, t, b }
  }
  private later(s: number, fn: () => void) { this.timed.push({ t: s, fn }) } private timed: { t: number; fn: () => void }[] = []
  /** The big bar of a boss at the top. It leaves when the boss does. */
  boss(e: Entity, name?: string): HTMLElement {
    if (!(e instanceof Entity)) fail('g.hud.boss() needs the boss first.', "Example: g.hud.boss(guardian, 'The Guardian').")
    const box = this.bar('boss', { value: () => e.alive ? e.hp : 0, max: () => e.maxHp, at: 'top', color: 'var(--g-bad)', low: 0 }); box.style.setProperty('--w', String(this.ui.tall ? 236 : this.ui.short ? 300 : 420)); box.classList.add('ui-boss'); box.insertBefore(div('ui-nm', esc(name ?? e.name)), box.firstChild)
    const item = this.items.get('boss')!, run = item.update!; let gone = 0; item.update = (dt) => { run(dt); if (!e.alive && (gone += dt) > 1.4) this.remove('boss') }; return box
  }
  /** The button for something that can be done here: g.hud.prompt('Open', 'interact'). Pass null to take it away. hold says how far it has been held, 0 to 1: then it says so and a ring fills. */
  prompt(text: string | null, action?: string, hold?: () => number): void {
    const old = this.items.get('prompt') as any, key = `${text}|${action}|${!!hold}`; if (old?.key === key) return
    if (!text || this.g.attract?.now) { this.remove('prompt'); return }
    // Under a thumb the button itself lights up and says what it does.
    const d = this.g.inputs.devices, p = this.player ?? this.g.player; if (action && d.kind(p) === 'touch' && d.touchOf(p)?.offer({ action, label: text })) { this.put('prompt', { el: div('ui-hide'), key, gone: () => d.touchOf(p)?.offer(null) } as any); return }
    const face = action ? this.ui.glyph(action, this.player ?? undefined) : '', el = div(`ui-it ui-prompt ${hold ? 'ui-holds' : ''}`, `${hold ? `<span class="ui-hw">${esc(this.ui.shell.word('holdit'))}</span><span class="ui-ring">${face}</span>` : face}<span>${this.ui.rich(text, this.player ?? undefined)}</span>`); let was = ''
    this.put('prompt', { el, at: 'bottom', key, update: hold ? () => { const k = clamp(hold()).toFixed(2); if (k !== was) el.style.setProperty('--k', was = k) } : undefined } as any)
  }
  /** The mark in the middle that shows where shots go. 'none' takes it away. */
  crosshair(kind: Crosshair = 'dot', o: HudCrosshairOptions = {}): void {
    const kinds: Crosshair[] = ['dot', 'cross', 'circle', 'brackets', 'none']; if (!kinds.includes(kind)) fail(`g.hud.crosshair('${kind}'): there is no such crosshair.`, suggest(kind, kinds)); check(o, 'HudCrosshairOptions', 'g.hud.crosshair')
    this.aimEl?.remove(); this.aimEl = undefined; this.items.delete('crosshair'); if (kind === 'none') return
    const u = this.u, el = this.aimEl = div('ui-aim'), arm = (a: number) => `<div style="position:absolute;transform:rotate(${a}deg)"><i style="left:${7 * u}px;top:${-u}px;width:${9 * u}px;height:${2 * u}px"></i></div>`, hit = (a: number) => `<i style="left:${9 * u}px;top:${-1.25 * u}px;width:${11 * u}px;height:${2.5 * u}px;transform-origin:${-9 * u}px 50%;transform:rotate(${a}deg)"></i>`
    el.innerHTML = (kind === 'dot' ? `<i style="left:${-2.5 * u}px;top:${-2.5 * u}px;width:${5 * u}px;height:${5 * u}px;border-radius:50%"></i>` : kind === 'cross' ? [0, 90, 180, 270].map(arm).join('') + `<i style="left:${-u}px;top:${-u}px;width:${2 * u}px;height:${2 * u}px"></i>` : `<div class="ui-o" style="position:absolute;left:${-15 * u}px;top:${-15 * u}px;width:${30 * u}px;height:${30 * u}px;border:${2 * u}px solid currentColor;border-radius:${kind === 'circle' ? '50%' : 0};${kind === 'brackets' ? `border-left-color:transparent;border-right-color:transparent;clip-path:polygon(0 0,30% 0,30% 100%,70% 100%,70% 0,100% 0,100% 100%,0 100%)` : ''}"></div><i style="left:${-1.5 * u}px;top:${-1.5 * u}px;width:${3 * u}px;height:${3 * u}px;border-radius:50%"></i>`) + `<div class="ui-hit">${[45, 135, 225, 315].map(hit).join('')}</div>`
    if (o.color) el.style.color = o.color; this.el.appendChild(el); const arms = [...el.querySelectorAll<HTMLElement>(':scope>div>i')].filter((x) => !x.closest('.ui-hit')), ring = el.querySelector<HTMLElement>('.ui-o'); let was = -1
    if (o.spread) this.items.set('crosshair', { el, update: () => { const s = Math.round(clamp(this.read('crosshair', o.spread!)) * 40) / 40; if (s === was) return; was = s; for (const a of arms) a.style.transform = `translateX(${s * 22 * u}px)`; if (ring) ring.style.transform = `scale(${1 + s * 0.9})` } })
  }
  /** Shows on the crosshair that a shot hit, in red when it killed. */
  hit(kill = false): void { const h = this.aimEl?.querySelector<HTMLElement>('.ui-hit'); if (!h) return; h.style.color = kill ? 'var(--g-bad)' : ''; h.animate?.([{ opacity: 1, transform: `scale(${kill ? 1.7 : 1.35})` }, { opacity: 1, transform: 'none', offset: 0.35 }, { opacity: 0, transform: 'none' }], { duration: kill ? 420 : 240 }) }
  /** A row of slots: items, weapons, skills. */
  slots(id: string, o: HudSlotsOptions): HTMLElement {
    check(o, 'HudSlotsOptions', `g.hud.slots('${id}')`); const el = div('ui-it ui-slots'), list: { el: HTMLElement; icon?: string; n?: number; cd: number; sel: boolean; off?: boolean; q: HTMLElement; d: HTMLElement; pic: HTMLElement; k: HTMLElement; key?: string }[] = []
    if (o.pick) el.addEventListener('click', (e) => { const i = list.findIndex((s) => s.el.contains(e.target as Node)); if (i >= 0) { this.ui.sound('ui_move'); guard(`g.hud '${id}' pick`, () => o.pick!(i)) } })
    return this.put(id, { el, at: o.at ?? 'bottom', update: () => {
      const all = this.read(id, o.items) ?? [], sel = o.selected === undefined ? -1 : this.read(id, () => call(o.selected!))
      while (list.length < all.length) { const s = div('ui-slot ui-nil', '<div class="ui-cd"></div><span class="ui-ic"></span><span class="ui-q"></span><span class="ui-k"></span>'), c = s.children as any; el.appendChild(s); list.push({ el: s, cd: 0, sel: false, off: true, d: c[0], pic: c[1], q: c[2], k: c[3] }); s.appendChild(c[0]); this.dirty = true }
      while (list.length > all.length) { list.pop()!.el.remove(); this.dirty = true }
      list.forEach((s, i) => { const it = all[i], off = !it || !!it.off; if (it?.icon !== s.icon) { s.icon = it?.icon; s.pic.innerHTML = s.icon ? this.ui.icon(s.icon) : '' } if (it?.count !== s.n) { s.n = it?.count; s.q.textContent = s.n === undefined ? '' : String(s.n) } if (off !== s.off) s.el.classList.toggle('ui-nil', !!(s.off = off)); if ((i === sel) !== s.sel) s.el.classList.toggle('ui-sel', s.sel = i === sel); const cd = Math.round(clamp(it?.cooldown ?? 0) * 50) / 50; if (cd !== s.cd) s.d.style.transform = `scaleY(${s.cd = cd})`; if (it?.key !== s.key) { s.key = it?.key; s.k.innerHTML = s.key ? this.g.inputs.index.has(s.key) ? this.ui.glyph(s.key, this.player ?? undefined) : esc(s.key) : '' } })
    } })
  }
  /** Your own HTML in one of the places. Gives the element, to change as you like. */
  html(id: string, html: string, o: HudHtmlOptions = {}): HTMLElement { check(o, 'HudHtmlOptions', `g.hud.html('${id}')`); return this.faces(this.put(id, { el: div(`ui-it ui-html ${o.plate ? 'ui-plate' : o.plate === false ? 'ui-bare' : ''}`, html), at: o.at ?? 'top-left', html: true, plate: o.plate })) }
  /** Fills in <span class="face" data-who="0"></span>: the face of a player by number, or of anybody by name. */
  private faces(el: HTMLElement) { for (const e of el.querySelectorAll<HTMLElement>('.ui-face[data-who]')) { const n = e.dataset.who!, p = this.g.players[+n]; this.ui.face(e, p ?? n) } return el }
  /** Takes something off the screen until show(id). It keeps counting. */
  hide(id: string): void { this.set(id, true) }
  /** Puts back what hide(id) took off. */
  show(id: string): void { this.set(id, false) }
  private set(id: string, hidden: boolean) { const i = this.items.get(id); if (!i) { if (hidden) return; fail(`g.hud.show('${id}'): there is nothing called "${id}".`, suggest(id, this.items.keys()) || 'Make it first, for example with g.hud.bar().') } i.hidden = hidden; i.el.classList.toggle('ui-hide', hidden); this.dirty = true }
  /** Takes an element away for good. */
  remove(id: string): void { const i = this.items.get(id); if (!i) return; i.gone?.(); i.el.remove(); this.items.delete(id); this.dirty = true }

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
  /** A sign over a thing or a place, which waits at the edge of the screen while that is out of view. Gives back { remove() }. */
  marker(to: Entity | Place, o: HudMarkerOptions = {}): { remove(): void } {
    check(o, 'HudMarkerOptions', 'g.hud.marker'); const all = this.each(); if (all[0] !== this) { const m = all.map((h) => h.marker(to, o)); return { remove: () => { for (const x of m) x.remove() } } }
    const el = div('ui-pin ui-mark', `<div class="ui-dot">${this.ui.icon(o.icon ?? 'flag')}<span class="ui-ptr"></span></div>${o.label ? `<span class="ui-nm">${esc(o.label)}</span>` : ''}${o.distance ? '<span class="ui-far"></span>' : ''}`); el.style.setProperty('--c', o.color ?? 'var(--g-accent)'); el.style.setProperty('--ci', inkOn(o.color, this.ui)); el.style.visibility = 'hidden'; this.world.appendChild(el)
    const m: Mark = { el, ptr: el.querySelector('.ui-ptr')!, far: el.querySelector('.ui-far'), text: '', to: to instanceof Entity ? to : toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z), 'g.hud.marker'), o, h: o.height ?? (to instanceof Entity ? tallness(to) + 0.5 : 1.2), edge: null, turn: 9, shown: false, alive: true, x: 0, y: 0 }
    this.marks.push(m); return { remove: () => { m.alive = false } }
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
    const key = `${o.icon ?? ''}|${text}`, on = at instanceof Entity ? at : null; if (on) { _v.copy(on._ob.position); _v.y += tallness(on) * 0.85 } else toVec(at as Place, _v, undefined, 'g.hud.popup')
    let same: Pop | undefined, many = 0; for (const x of this.pops) if (x.live && x.key === key && x.on === on && (on || x.at.distanceToSquared(_v) < 0.4)) { many++; if (!same || x.t < same.t) same = x }
    if (same && (/^[-+−]?\d/.test(String(text)) ? many > 3 : same.t < 0.62)) {
      if (this.now - same.first > 1) { same.first = this.now; same.n = 0 } if (++same.n === 15) warn(`g.hud.popup('${text}') was called ${same.n} times within a second on the same thing.`, 'Call it on the change, not on every step.')
      same.t = Math.min(same.t, same.life * 0.3); same.at.copy(_v); return
    }
    let p = this.pops.find((x) => !x.live); if (!p) { if (this.pops.length > 40) p = this.pops.reduce((a, b) => a.t > b.t ? a : b); else { const el = div('ui-pin ui-pop', '<span></span>'); el.dataset.world = el.dataset.off = ''; this.el.insertBefore(el, this.toasts); this.pops.push(p = { el, span: el.firstElementChild as HTMLElement, at: new Vector3() } as any as Pop) } }
    p!.at.copy(_v)
    p!.span.innerHTML = `${this.ui.icon(o.icon)}${esc(text)}`; p!.el.style.setProperty('--c', o.color ?? (o.crit ? 'var(--g-warn)' : '#fff')); p!.el.style.display = ''; Object.assign(p!, { t: 0, life: o.crit ? 1.05 : 0.85, dx: (fxRng.next() - 0.5) * 46, dy: -(52 + fxRng.next() * 18), size: (o.size ?? 1) * (o.crit ? 1.5 : 1), crit: !!o.crit, live: true, key, on, n: 0, first: this.now })
  }

  /** A map around the player, with everything that has one of the given tags. */
  minimap(o: HudMinimapOptions = {}): HTMLElement {
    check(o, 'HudMinimapOptions', 'g.hud.minimap'); const { g, ui } = this, size = o.size ?? (ui.short || ui.tall ? 100 : 132), el = div(`ui-it ui-map ${o.shape === 'square' ? 'ui-square' : ''}`, '<canvas></canvas>'), c = el.firstElementChild as HTMLCanvasElement, x = c.getContext('2d')!; el.style.setProperty('--d', String(size)); const range = o.range ?? 40, paths = new Map<string, { p: Path2D; w: number }>(); let wait = 0
    const list = Object.entries(o.icons ?? { enemy: ui.current.bad }).map(([tag, v]) => ({ tag, size: 1, edge: false, color: '#ffffff', ...(typeof v === 'string' ? { color: v } : v) })), pathOf = (n: string) => { let p = paths.get(n); if (!p) { const s = ui.icon(n), d = / d="([^"]+)"/.exec(s)?.[1] ?? '', w = +(/viewBox="0 0 (\d+)/.exec(s)?.[1] ?? 512); paths.set(n, p = { p: new Path2D(d), w }) } return p }
    return this.put('minimap', { el, at: o.at ?? 'top-right', update: (dt) => {
      if ((wait -= dt) > 0) return; wait = 0.032
      const u = this.u, dpr = Math.min(2, devicePixelRatio || 1), n = Math.round(size * u * dpr); if (c.width !== n) c.width = c.height = n
      const p = this.player ?? g.player, me = p?.entity, rig = g.render.rigs[p?.view ?? 0] ?? g.render.rigs[0], cx = me ? me._ob.position.x : rig.three.position.x, cz = me ? me._ob.position.z : rig.three.position.z, dir = rig.three.getWorldDirection(_v), yaw = o.north ? 0 : Math.atan2(dir.x, dir.z) + Math.PI, k = n / 2 / range, co = Math.cos(yaw), si = Math.sin(yaw), R = n / 2
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = `rgba(${ui.current.shade},.72)`; x.clearRect(0, 0, n, n); x.fillRect(0, 0, n, n)
      const map = (g as any).worldMap as { image: CanvasImageSource; x: number; z: number; w: number; h: number } | undefined
      x.translate(R, R); x.rotate(yaw)
      if (map?.image) { x.globalAlpha = 0.92; x.drawImage(map.image, (map.x - cx) * k, (map.z - cz) * k, map.w * k, map.h * k); x.globalAlpha = 1 }
      else { x.strokeStyle = 'rgba(255,255,255,.13)'; x.lineWidth = dpr; const step = range / 2, ox = ((cx % step) + step) % step, oz = ((cz % step) + step) % step; x.beginPath(); for (let i = -4; i <= 4; i++) { x.moveTo((i * step - ox) * k, -n); x.lineTo((i * step - ox) * k, n); x.moveTo(-n, (i * step - oz) * k); x.lineTo(n, (i * step - oz) * k) } x.stroke() }
      x.setTransform(1, 0, 0, 1, R, R); const blip = (px: number, pz: number, b: typeof list[number]) => {
        let sx = ((px - cx) * co - (pz - cz) * si) * k, sy = ((px - cx) * si + (pz - cz) * co) * k; const rim = R - 7 * dpr * u, far = o.shape === 'square' ? Math.max(Math.abs(sx), Math.abs(sy)) : Math.hypot(sx, sy); if (far > rim) { if (!b.edge) { if (far > R + 6) return } else { sx *= rim / far; sy *= rim / far } }
        const s = (b.icon ? 8 : 3.6) * b.size * dpr * u; if (b.icon) { const q = pathOf(b.icon), z = s * 2 / q.w; x.save(); x.translate(sx - s, sy - s); x.scale(z, z); x.lineWidth = 3 * dpr / z; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineJoin = 'round'; x.stroke(q.p); x.fillStyle = b.color; x.fill(q.p); x.restore() } else { x.beginPath(); x.arc(sx, sy, s, 0, 6.29); x.fillStyle = b.color; x.fill(); x.lineWidth = 1.4 * dpr; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke() }
      }
      for (const b of list) for (const e of g.all(b.tag)) if (e !== me && e._ob.visible) blip(e._ob.position.x, e._ob.position.z, b)
      for (const m of this.marks) if (m.alive) { const q = m.to instanceof Entity ? m.to._ob.position : m.to; blip(q.x, q.z, { tag: '', size: 1, edge: true, color: solid(ui, m.o.color), icon: m.o.icon }) }
      for (const q of g.players) if (q !== p && q.entity?.alive) blip(q.entity._ob.position.x, q.entity._ob.position.z, { tag: '', size: 1.25, edge: false, color: q.color })
      const face = me ? me.yaw : Math.atan2(dir.x, dir.z), a = -face + yaw + Math.PI, s = 6.4 * dpr * u; x.save(); x.translate(0, 0); x.rotate(a); x.beginPath(); x.moveTo(0, -s * 1.15); x.lineTo(s * 0.8, s * 0.85); x.lineTo(0, s * 0.42); x.lineTo(-s * 0.8, s * 0.85); x.closePath(); x.fillStyle = this.player ? this.player.color : '#fff'; x.fill(); x.lineWidth = 1.6 * dpr; x.strokeStyle = 'rgba(0,0,0,.75)'; x.stroke(); x.restore()
    } })
  }
  private pauseButton() { const b = div('ui-pause', this.ui.icon('pause'), 'button'); b.addEventListener('click', () => this.ui.shell.pause()); this.el.appendChild(b) }

  // ---- every frame ----
  /** @internal */ frame(dt: number) {
    this.now += dt; if ((this.check -= dt) < 0) { this.check = 0.2; for (const i of this.items.values()) if (i.odd !== undefined && this.oddly(i) !== i.odd) { this.dirty = true; break } }
    // First what they say, then where they stand.
    for (const i of this.items.values()) if (!i.hidden) i.update?.(dt)
    this.settle(dt)
    if (this.dirty) { this.dirty = false; this.layout() } else if ((this.wait -= dt) < 0) { this.wait = 0.5; if (this.ui.touch) this.dirty = true }
    if (this.alarm && this.now > this.alarm.until) { this.alarm.el.remove(); this.alarm = undefined; this.under() }
    const run = this.g.paused ? 0 : dt; if (this.lane) this.runLine(run); for (const t of [...this.timed]) if ((t.t -= run) <= 0) { this.timed.splice(this.timed.indexOf(t), 1); t.fn() }
    if (this.marks.length || this.lives.size || this.pops.some((p) => p.live)) this.follow(dt)
  }
  private oddly(i: Item) { const b = this.drawn(i.el); return b ? `${b.l | 0},${b.t | 0},${b.r | 0},${b.b | 0}` : '' }
  /** Where a point of the world is on this display. w is below 0 behind the camera. */
  private project(x: number, y: number, z: number) { const e = this.pv.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15], k = 1 / (Math.abs(w) || 1e-6); _p.x = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * k * 0.5 + 0.5) * this.W; _p.y = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * k * 0.5) * this.H; _p.w = w; return _p }
  private W = 1; private H = 1; private bodies: { e: Entity; l: number; t: number; r: number; b: number }[] = []
  /** Everything is drawn a little smaller in a small part of a divided screen. */ private k = 1
  private get u() { return this.ui.u * this.k }
  private aimView() {
    const cam = this.g.render.rigs[this.view].three, asp = this.W / this.H; if (Math.abs(cam.aspect - asp) > 1e-3) cam.aspect = asp
    // The camera moved just now, after the last picture: work with where it is, not where it was.
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.pv.multiplyMatrices(cam.projectionMatrix, _m.copy(cam.matrixWorld).invert()); return cam
  }
  private follow(dt: number) {
    const { g } = this, cam = this.aimView(), u = this.u; const eye = cam.position, zoom = this.H / (2 * Math.tan(cam.fov * Math.PI / 360)), sign = this.big.b > 0 || !this.player ? this : this.ui.huds[0], big = sign.big, bx = (sign.rect[0] - this.rect[0]) * this.ui.w, by = (sign.rect[1] - this.rect[1]) * this.ui.h
    // Seen at eye level a sign is a guest in the picture: one is large, and it makes itself small in the middle and near what it shows. In first person it also keeps off the hands.
    const mode = g.render.rigs[this.view].mode, eyes = mode === 'first', level = eyes || mode === 'third', mine = (this.player ?? g.player)?.entity as any, busy = eyes && mine?._fp?.on && (mine.gun || g.torches?.has(mine)), foot = this.H * (busy ? 0.6 : 1); let lead: Mark | undefined, best = Infinity
    if (level) for (const m of this.marks) { const d = (m.d ?? 1e6) * (m.o.edge && !m.o.label ? 0.3 : 1); if (m.shown && d < best) { best = d; lead = m } }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i], e = m.to instanceof Entity ? m.to : null; if (!m.alive || (e && !e.alive)) { m.el.remove(); this.marks.splice(i, 1); continue }
      const q = e ? e._ob.position : m.to as Vector3, p = this.project(q.x, q.y + m.h, q.z), pad = 46 * u, me = (this.player ?? g.player)?.entity, d = me ? Math.hypot(q.x - me._ob.position.x, q.z - me._ob.position.z) : Math.hypot(q.x - eye.x, q.z - eye.z); let { x, y } = p, out = p.w < 0 || x < pad || x > this.W - pad || y < pad || y > Math.min(foot, this.H - pad)
      let see = !(out && m.o.edge === false) && !(m.o.near && d < m.o.near)
      // Signs for the same place are one sign: the newest.
      if (see) for (let j = this.marks.length - 1; j > i; j--) { const n = this.marks[j]; if (!n.shown) continue; const z = n.to instanceof Entity ? n.to._ob.position : n.to as Vector3; if (n.to === m.to || (z.x - q.x) ** 2 + (z.y - q.y) ** 2 + (z.z - q.z) ** 2 < 2) { see = false; break } }
      // Only the nearest wait at the edge: more of them point nowhere.
      m.out = out && see; m.d = d; if (m.out) { let nearer = 0; for (const n of this.marks) if (n !== m && n.out && (n.d! < d || n.d === d && n.edge)) nearer++; if (nearer >= (this.ui.phone ? 2 : 4)) see = false }
      if (this.hushed && SIGNS.has(m.o)) see = false
      if (see !== m.shown) m.el.style.visibility = (m.shown = see) ? '' : 'hidden'; if (!see) continue
      const tx = x, ty = y, behind = p.w < 0; if (out) { let dx = x - this.W / 2, dy = y - this.H / 2; if (behind) { dy = Math.abs(dy) + this.H * 0.2; dx = dx || 1 } const k = Math.min((this.W / 2 - pad) / Math.max(1, Math.abs(dx)), (this.H / 2 - pad) / Math.max(1, Math.abs(dy))); x = this.W / 2 + dx * k; y = Math.min(foot, this.H / 2 + dy * k) }
      // Beside the display and other signs at the edge, never on them.
      const R = 24 * u, words = (m.o.label && !out ? 16 : 0) + (m.far && m.text ? 15 : 0), T = R + words * u; let moved = false
      for (let n = 0; n < 4; n++) for (let z = -2; z < this.walls.length; z++) { const s = z === -1 ? this.said : z < 0 ? this.alert : this.walls[z]; if (x > s.l - R && x < s.r + R && y > s.t - T && y < s.b + R) { const a = x - s.l + R, b = s.r + R - x, c = y - s.t + T, e = s.b + R - y, least = Math.min(s.l - R > R ? a : 1e9, s.r + R < this.W - R ? b : 1e9, s.t - T > R ? c : 1e9, s.b + R < this.H - R ? e : 1e9); if (least === a) x -= a; else if (least === b) x += b; else if (least === c) y -= c; else if (least === e) y += e; moved = true } }
      if (out || moved) for (let j = this.marks.length - 1; j > i; j--) { const n = this.marks[j]; if (!n.shown || !n.edge || Math.abs(n.x - x) > 42 * u || Math.abs(n.y - y) > 42 * u) continue; if (x < R * 2.4 || x > this.W - R * 2.4) y = n.y + (y > n.y || n.y < this.H * 0.2 ? 43 : -43) * u; else x = n.x + (x > n.x ? 43 : -43) * u }
      const lost = big.b > 0 && x > big.l + bx - R && x < big.r + bx + R && y > big.t + by - R && y < big.b + by + R; if (lost !== !!m.lost) m.f = undefined, m.el.classList.toggle('ui-lost', m.lost = lost)
      m.x = x; m.y = y; if (moved && !out && (tx - x) ** 2 + (ty - y) ** 2 > 900 * u * u) out = true
      if (out) { const a = behind ? Math.atan2(y - this.H / 2, x - this.W / 2) : Math.atan2(ty - y, tx - x); if (Math.abs(a - m.turn) > 0.02) m.ptr.style.transform = `rotate(${(m.turn = a).toFixed(2)}rad)` }
      if (out !== m.edge) m.el.classList.toggle('ui-edge', m.edge = out)
      let k = 1, f = 1; if (level) {
        const c = out ? 1 : clamp((Math.hypot(x - this.W / 2, y - this.H / 2) / this.H - 0.07) / 0.13); k = (m === lead ? eyes ? 0.74 : 0.9 : eyes ? 0.46 : 0.62) * (0.75 + 0.25 * c); f = (eyes ? 0.3 + 0.7 * c : 0.55 + 0.45 * c) * (eyes ? clamp((d - 1.6) / 2.2) : 0.35 + 0.65 * clamp((d - 1.5) / 3)) * (m === lead ? 1 : 0.75)
        k = m.k = m.k === undefined ? k : damp(m.k, k, 9, dt)
      }
      if (f !== m.f) m.el.style.opacity = m.lost ? '' : (m.f = f) < 0.995 ? f.toFixed(2) : ''
      m.el.style.transform = `translate3d(${x.toFixed(1)}px,${(y - 18 * u).toFixed(1)}px,0)${k < 0.995 ? ` scale(${k.toFixed(2)})` : ''}`
      // How far it is matters while it is far, and for the one sign that leads.
      if (m.far) { const metres = level && d > 30 ? Math.round(d / 5) * 5 : Math.round(d), t = level && (m !== lead || d < 8) ? '' : text`${metres} m` /* how far away it is: metres */; if (t !== m.text) m.far.textContent = m.text = t }
    }
    // Where everybody stands: a name does not lie on somebody else.
    const bodies = this.bodies; let bn = 0; for (const [, l] of this.lives) if (l.o.name) { bn = -1; break } if (bn < 0 || this.marks.some((m) => m.o.label && m.to instanceof Entity)) {
      bn = 0; const put = (e: Entity) => { for (let i = 0; i < bn; i++) if (bodies[i].e === e) return; const q = e._ob.position, tall = tallness(e), a = this.project(q.x, q.y + tall, q.z), y = a.y, x = a.x; if (a.w < 0) return; const b = this.project(q.x, q.y, q.z).y, half = Math.max(6 * u, (b - y) * 0.3), s = bodies[bn] ??= { e, l: 0, t: 0, r: 0, b: 0 }; s.e = e; s.l = x - half; s.r = x + half; s.t = y; s.b = b; bn++ }
      for (const p of g.players) if (p.entity?.alive) put(p.entity); for (const e of this.lives.keys()) if (e.alive) put(e)
    } else bn = 0
    const covers = (own: Entity, x: number, t: number, b: number, half: number) => { for (let i = 0; i < bn; i++) { const s = bodies[i]; if (s.e !== own && s.l < x + half && s.r > x - half && s.t < b && s.b > t) return true } return false }
    if (bn) for (const m of this.marks) if (m.shown && m.o.label && m.to instanceof Entity) { const on = !m.edge && covers(m.to, m.x, m.y + 18 * u, m.y + 34 * u, m.o.label.length * 3.6 * u); if (on !== !!m.faint) m.el.classList.toggle('ui-faint', m.faint = on) }
    for (const [e, l] of this.lives) {
      if (!e.alive && l.show <= 0 || !e._ob.parent && l.now <= 0.01) { this.lives.delete(e); if (l.o.name) l.el.remove(); else { l.el.style.visibility = 'hidden'; l.on = false; this.spare.push(l) } continue }
      const k = e.maxHp > 0 ? clamp(e.hp / e.maxHp) : 0; if (k !== l.was) { if (k < l.was) l.hold = 0.35; l.was = k; l.show = e.alive ? 3.5 : 0.7 } l.show -= dt
      const q = e._ob.position, p = this.project(q.x, q.y + l.h, q.z), dist = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z), see = (l.show > 0 || !!l.o.always) && p.w > 0 && dist < 60 && p.x > -60 && p.x < this.W + 60 && p.y > -30 && p.y < this.H + 30; if (see !== l.on) l.el.style.visibility = (l.on = see) ? '' : 'hidden'; if (!see) continue
      l.now = damp(l.now, k, 20, dt); if (l.hold > 0) l.hold -= dt; else l.late = Math.max(l.now, l.late - dt * 1.3); if (l.late < l.now) l.late = l.now
      const a = `translateX(${((l.now - 1) * 100).toFixed(0)}%)`, b = `translateX(${((l.late - 1) * 100).toFixed(0)}%)`; if (a !== l.a) l.bar.style.transform = l.a = a; if (b !== l.b) l.trail.style.transform = l.b = b
      l.el.style.transform = `translate3d(${p.x.toFixed(1)}px,${(p.y - 8 * u).toFixed(1)}px,0) scale(${clamp(zoom / dist / 60 / u, 0.55, 1.15).toFixed(2)})`
      if (l.o.name) { const on = covers(e, p.x, p.y - 30 * u, p.y, 34 * u); if (on !== !!l.faint) l.el.classList.toggle('ui-faint', l.faint = on) }
    }
    for (const p of this.pops) {
      if (!p.live) continue; p.t += dt; const k = p.t / p.life; if (k >= 1) { p.live = false; p.el.style.display = 'none'; continue }
      const s = this.project(p.at.x, p.at.y, p.at.z); if (s.w < 0) { p.el.style.opacity = '0'; continue }
      const up = 1 - (1 - Math.min(1, k * 1.5)) ** 3, grow = k < 0.12 ? 0.4 + k / 0.12 * 0.95 : k < 0.24 ? 1.35 - (k - 0.12) / 0.12 * 0.35 : 1, jolt = p.crit && k < 0.4 ? Math.sin(k * 90) * 3 * u : 0
      p.el.style.transform = `translate3d(${(s.x + p.dx * up * u + jolt).toFixed(1)}px,${(s.y + p.dy * up * u).toFixed(1)}px,0) scale(${(grow * p.size).toFixed(2)})`; p.el.style.opacity = k > 0.65 ? ((1 - k) / 0.35).toFixed(2) : '1'
    }
  }

  /** Gives every stack its place, clear of notches, touch controls and each other. */
  private layout() {
    for (const i of this.items.values()) if (i.html) { const r = i.el.getBoundingClientRect(), empty = r.width < 2 || r.height < 2; if (i.plate === undefined && !empty) { const own = this.backed(i.el); if (own !== undefined) i.el.classList.toggle('ui-plate', !(i.plate = own)) } else if (i.plate === false && !empty) { i.plate = true; if (this.backed(i.el)) i.el.classList.remove('ui-bare') } const was = i.odd; i.odd = empty && i.el.childElementCount ? this.oddly(i) : undefined; if (i.odd && was === undefined) { const id = [...this.items].find((x) => x[1] === i)![0]; warn(`g.hud.html('${id}') has no size, but things are drawn from it, so the display cannot make room for them.`, "Give it a size instead of position: absolute. For lessons there is g.hud.hint('…').") } }
    const { g, ui, el } = this, W0 = ui.w, H0 = ui.h, r = this.player && g.render.rigs.length > 1 ? g.render.rects()[this.view] : [0, 0, W0, H0], [x, y, w, h] = r, top = H0 - y - h, left = x; this.k = this.player ? clamp(Math.min(w / ui.u / 600, h / ui.u / 400), 0.66, 1) : 1; const u = this.u, inner = `${9 * u}px`
    this.W = w; this.H = h; this.rect = [x / W0, top / H0, w / W0, h / H0]; el.style.cssText = `--u:calc(var(--g-u)*${this.k.toFixed(3)}px);left:${left}px;top:${top}px;width:${w}px;height:${h}px;--l:${left <= 1 ? 'var(--g-left)' : inner};--t:${top <= 1 ? 'var(--g-top)' : inner};--r:${left + w >= W0 - 1 ? 'var(--g-right)' : inner};--b:${top + h >= H0 - 1 ? 'var(--g-bottom)' : inner}`
    const shut: { l: number; t: number; r: number; b: number }[] = [], base = el.getBoundingClientRect(), box = (e: Element) => { const b = e.getBoundingClientRect(); return { l: b.left - base.left, t: b.top - base.top, r: b.right - base.left, b: b.bottom - base.top } }
    for (const t of guard('touch controls', () => (g.inputs as any).touchRects?.()) as any[] ?? []) shut.push({ l: t.x - left, t: t.y - top, r: t.x + t.w - left, b: t.y + t.h - top }); const touch = shut.length, knob = ui.huds[0]?.el.querySelector('.ui-pause'), pause = knob?.getClientRects().length ? knob : null; if (pause) shut.push(box(pause)); for (const line of ui.el.querySelectorAll(':scope>.ui-attract>p')) shut.push(box(line)) // and of what a clip of attract mode says
    // What everybody shares lies over all parts, so the players' own things make room for it.
    if (this.player) { for (const s of ui.huds[0].stacks.values()) if (s.childElementCount) shut.push(box(s)) } else for (const x of ui.huds) if (x !== this) x.dirty = true
    const odd = [...this.items.values()].filter((i) => i.odd), around = (s: HTMLElement) => { const b = box(s); for (const i of odd) if (i.el.parentElement === s) { const d = this.drawn(i.el); if (d) { b.l = Math.min(b.l, d.l - base.left); b.t = Math.min(b.t, d.t - base.top); b.r = Math.max(b.r, d.r - base.left); b.b = Math.max(b.b, d.b - base.top) } } return b }
    this.floor = 0; const gap = 8 * u, order: HudAnchor[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right']
    for (const s of this.stacks.values()) s.style.transform = ''
    // Read everything first, then write.
    const size = new Map(order.map((a) => { const s = this.stacks.get(a); return [a, s && s.childElementCount ? around(s) : null] })), wide = (a: HudAnchor) => { const b = size.get(a); return b ? b.r - b.l + gap * 2 : 0 }, moves = new Map<HudAnchor, string>()
    // Where three do not fit side by side, as on a phone held upright, the middle one goes first and the corners make room.
    const passing = (a: HudAnchor) => [...this.stacks.get(a)?.children ?? []].every((c) => odd.some((i) => i.el === c)) // what floats there does not push the corners about
    for (const row of ['top', 'bottom'] as const) if (wide(row) && !passing(row) && wide(row) + wide(`${row}-left`) + wide(`${row}-right`) > w && w < h) { order.splice(order.indexOf(row), 1); order.unshift(row) }
    for (const a of order) {
      const b = size.get(a); if (!b || b.r - b.l < 1) continue
      const hits = (x: number, y: number) => shut.some((s) => b.l + x < s.r + gap && b.r + x > s.l - gap && b.t + y < s.b + gap && b.b + y > s.t - gap), mid = a === 'top' || a === 'bottom'; let dx = 0, dy = 0
      // The nearest free place lies flush against something: try all of those. The middle ones rather slide sideways than leave the edge.
      if (hits(0, 0)) { let least = Infinity; for (const x of [0, ...shut.flatMap((s) => [s.r + gap - b.l + 1, s.l - gap - b.r - 1])]) for (const y of [0, ...shut.flatMap((s) => [s.b + gap - b.t + 1, s.t - gap - b.b - 1])]) { const far = Math.abs(x) * (mid ? 1 : 1.15) + Math.abs(y) * (mid ? 1.5 : 1); if (far < least && b.l + x >= 0 && b.r + x <= w && b.t + y >= 0 && b.b + y <= h && !hits(x, y)) { least = far; dx = x; dy = y } } }
      shut.push({ l: b.l + dx, t: b.t + dy, r: b.r + dx, b: b.b + dy }); if (dx || dy) moves.set(a, `translate(${dx.toFixed(0)}px,${dy.toFixed(0)}px)`)
      if (a === 'bottom') this.floor = h - b.t - dy + gap
    }
    // Messages fit between the corners where there is room for a line, so that they stay at the top.
    const upper = ['top-left', 'top-right'].map((a) => size.get(a as HudAnchor)), side = Math.max(upper[0] ? upper[0].r : 0, upper[1] ? w - upper[1].l : 0, pause && !this.player ? w - box(pause).l : 0), mid = w - 2 * (side + gap * 1.5); if (mid > 250 * u) el.style.setProperty('--mid', `${mid.toFixed(0)}px`); else el.style.removeProperty('--mid')
    this.solid = shut
    // Signs keep off all the buttons under a thumb, not only off each: between two of them is no place for one.
    const hands = [0, 1].map((side) => shut.slice(0, touch).filter((s) => s.b > h * 0.3 && +(s.l + s.r > w) === side)).filter((l) => l.length); this.walls = [...shut.slice(touch), ...shut.slice(0, touch).filter((s) => !hands.some((l) => l.includes(s))), ...hands.map((l) => ({ l: Math.min(...l.map((s) => s.l)), t: Math.min(...l.map((s) => s.t)), r: Math.max(...l.map((s) => s.r)), b: Math.max(...l.map((s) => s.b)) }))]
    for (const [a, m] of moves) this.stacks.get(a)!.style.transform = m
    if (!this.player) {
      // Remarks in passing stand between the thumbs, or above them where the screen is narrow.
      const S = ui.el.style, low = ui.touch ? shut.slice(0, touch).filter((s) => s.b > h * 0.55) : [], l = Math.max(0, ...low.filter((s) => s.l + s.r < w).map((s) => s.r + gap)), r = Math.max(0, ...low.filter((s) => s.l + s.r >= w).map((s) => w - s.l + gap)), both = Math.max(l, r), least = Math.min(300 * u, w * 0.6)
      const [sl, sr] = !low.length ? [0, 0] : w - 2 * both >= least ? [both, both] : w - l - r >= least ? [l, r] : [-1, -1]
      if (sl < 0) this.floor = Math.max(this.floor, h - Math.min(...low.map((s) => s.t)) + gap)
      S.setProperty('--by', `${this.floor.toFixed(0)}px`); for (const [k, v] of [['--sl', sl], ['--sr', sr]] as const) if (v > 0) S.setProperty(k, `${v.toFixed(0)}px`); else S.removeProperty(k)
    }
    this.under()
  }
  /** @internal */ dispose() { this.g.root.classList.remove('ui-boarded'); this.watch.disconnect(); for (const a of this.el.getAnimations?.({ subtree: true }) ?? []) a.cancel() /* one that never began would hold the whole round */; this.el.remove(); this.items.clear(); this.marks = []; this.lives.clear(); this.pops = []; this.timed = []; this.lessons = []; this.line = []; this.on = undefined }
}
/** How tall something is, from its model. */
function tallness(e: Entity): number { const own = (e as any).tall ?? (e as any).height; if (typeof own === 'number' && own > 0) return own; const size = e.g.assets.meta('model', e.name)?.size; if (size) return size[1] * e.scale.y; const b = _box.setFromObject(e._ob); return Number.isFinite(b.max.y) ? Math.max(0.3, b.max.y - e._ob.position.y) : 1.6 * e.scale.y }
/** Dark or white, whichever is read better on a colour the game chose. */
const inkOn = (c: string | undefined, ui: Ui) => !c || !/^#([\da-f]{3}){1,2}$/i.test(c) ? 'var(--g-accent-ink)' : contrast('#ffffff', c) >= 2.6 ? '#fff' : '#20242c'
const solid = (ui: Ui, c?: string) => !c || c.startsWith('var') ? ui.current.accent : c
