// Touch controls: a stick that appears under the left thumb, looking by dragging on the right, and buttons around the right thumb.
import { Vector3 } from 'three'
import { papers } from '../kit/papers'
import { hasPlan, inPlan } from '../kit/plan'
import type { Game } from '../game'
import { FEET, LONG, WHEELS, type Action } from './actions'
import type { Devices, Mix, Pull } from './devices'
import { rests } from './rests'
import type { Player } from './input'
import { onPlane } from './pointer'
import { clamp, wrapAngle } from '../core/math'
import { iconHtml } from './glyphs'
import { shapeStick } from './gamepad'
import { Switches } from './keyboard'
import { num, shown, t } from '../ui/lines'

const _at = new Vector3()
/** What a button is for just now: a word for it, seconds that it wants to be held, and how far that has come. */ export interface Offer { action: string; label: string; hold?: number; got?: () => number }
export interface Spot { x: number; y: number; r: number }
export interface TouchRoom {
  w: number; h: number
  /** Notches and rounded corners. */ top: number; right: number; bottom: number; left: number
  /** The player's own size setting, 1 is normal. */ size: number
  stick: boolean; lefty: boolean
  /** The picture itself is what fingers are for, so the buttons stay small. */ light?: boolean
}
/**
 * Places the buttons: the first where the right thumb rests, the next ones on arcs around it, quiet ones in a column above the stick.
 * All in CSS pixels, which are about 0.16 mm on phones of every size, so buttons are as big as a thumb on each of them.
 */
export function placeButtons(list: { big: boolean; quiet: boolean; /** One of g.abilities. */ skill?: boolean }[], o: TouchRoom): { buttons: Spot[]; stick: Spot; unit: number } {
  const { w, h } = o, tall = h > w, short = Math.min(w, h), tablet = short > 600
  // As big as thumbs like it, or as big as a narrow screen allows with the stick beside the buttons.
  const u = Math.min(clamp(short / 390, 0.86, 1.25) * o.size, o.stick ? (w - o.left - o.right - 6) / 327 : 9)
  const loud: number[] = [], quiet: number[] = []; list.forEach((b, i) => (b.quiet && list.length > 1 ? quiet : loud).push(i)); if (!loud.length && quiet.length) loud.push(quiet.shift()!)
  const R0 = (o.light && !list[loud[0]]?.skill ? 31 : 40) * u, gap = 11 * u, side = (tablet ? 34 : 20) * u, low = tall ? clamp(h * 0.085, 34, 130) : tablet ? h * 0.07 : 20 * u
  const stick = { x: o.left + side + 62 * u, y: h - o.bottom - low - 58 * u, r: 54 * u }
  const main = { x: w - o.right - side - R0, y: h - o.bottom - low - R0, r: R0 }, out: Spot[] = []
  const rest = loud.slice(1), radius = (i: number) => (list[i].skill ? 33 : list[i].big && !o.light ? 32 : o.light ? 26 : 28) * u
  if (loud.length) out[loud[0]] = main
  let done = 0, inner = R0 + gap
  for (let ring = 0; done < rest.length; ring++) {
    const room = ring === 0 ? 3 : ring === 1 ? (tall ? 4 : 5) : 6, items = rest.slice(done, done + room), n = items.length, r = Math.max(...items.map(radius))
    // The arc in degrees, from straight left (180) to straight up (90). On narrow screens the outer arcs start higher, clear of the stick.
    const [from, to] = ring > 0 ? [tall ? 152 : 178, 91] : n === 1 ? [153, 153] : n === 2 ? [168, 106] : [181, 91], step = n > 1 ? (from - to) / (n - 1) : 0
    const D = Math.max(inner + r, n > 1 ? (r + gap * 0.42) / Math.sin(step * RAD / 2) : 0)
    // On the outer arcs, fewer buttons than fit stay close together around the middle.
    const close = ring > 0 && n > 1 ? Math.min(step, 2 * Math.asin(Math.min(1, (r + gap * 0.62) / D)) / RAD) : step, start = (from + to) / 2 + close * (n - 1) / 2
    items.forEach((i, k) => { const a = (start - close * k) * RAD; out[i] = { x: main.x + Math.cos(a) * D, y: main.y - Math.sin(a) * D, r: radius(i) } })
    done += n; inner = D + r + gap * 0.7
  }
  const q = 22 * u, pitch = 2 * q + gap * 0.8, top = o.stick ? stick.y - stick.r - 14 * u - q : h - o.bottom - low - q, rows = Math.max(1, Math.floor((top - o.top - h * 0.24) / pitch) + 1)
  quiet.forEach((i, k) => { out[i] = { x: o.left + side * 0.8 + q + Math.floor(k / rows) * pitch, y: top - (k % rows) * pitch, r: q } })
  if (o.lefty) { for (const s of out) s.x = w - s.x; stick.x = w - stick.x }
  return { buttons: out, stick, unit: u }
}

interface Finger { id: number; role: 'stick' | 'look' | 'aim' | 'button' | 'point' | 'mark' | 'stroke' | 'done'; /** The way of its last stroke, and when it moved last. */ went?: string; moved?: number; /** Where the thumb went down that steers. */ from?: number; /** It has pulled a mark out of its button. */ out?: boolean; /** The folded button this finger is over. */ over?: Button; /** It draws over the squares of a field. */ draws?: boolean; x0: number; y0: number; x: number; y: number; t: number; far: boolean; /** Pictures in which it lay still. */ still?: number; b?: Button; /** What it switched on goes off with it. */ holds?: boolean; /** Steps for which it has been down. */ steps: number }
/** At most five buttons stand around the thumb and two above the stick; what is needed less often is folded behind one more. */
const needed = (a: { name?: string; skill?: boolean }) => a.skill || /^(light|torch|shoot|fire|attack|interact|use|reload)$/.test(a.name ?? '')
export function foldButtons<T extends { quiet: boolean; name?: string; skill?: boolean }>(all: T[]): { shown: T[]; folded: T[]; /** Where the button that opens the fold stands: among the loud ones or the quiet ones. */ more?: 'loud' | 'quiet' } {
  const loud = all.filter((a) => !a.quiet), quiet = all.filter((a) => a.quiet); if (!loud.length && quiet.length) loud.push(quiet.shift()!)
  // What a hand needs at once is never folded away: the torch, the shot, the grip, the magazine.
  const pick = (l: T[], n: number) => { const keep = new Set([...l].sort((a, b) => +needed(b) - +needed(a)).slice(0, n)); return [l.filter((x) => keep.has(x)), l.filter((x) => !keep.has(x))] }
  if (loud.length > 5) { const [a, b] = pick(loud, 4), [c, d] = pick(quiet, 2); return { shown: [...a, ...c], folded: [...b, ...d], more: 'loud' } }
  if (quiet.length > 2) { const [c, d] = pick(quiet, Math.max(1, Math.min(2, quiet.filter(needed).length))); return { shown: [...loud, ...c], folded: d, more: 'quiet' } }
  return { shown: all, folded: [] }
}
/** Places for n buttons that open around a point, inside a room: the nearest ones, towards its middle. */
export function fan(n: number, from: Spot, r: number, o: { x: number; y: number; w: number; h: number }): Spot[] {
  const out: Spot[] = [], gap = r * 0.32, mid = Math.atan2(o.y + o.h / 2 - from.y, o.x + o.w / 2 - from.x)
  for (let ring = 0; out.length < n && ring < 6; ring++) {
    const D = from.r + gap + r + ring * (2 * r + gap), step = 2 * Math.asin(Math.min(1, (r + gap / 2) / D)), k = Math.floor(Math.PI * 2 / step)
    for (let i = 0; i < k && out.length < n; i++) { const a = mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step, x = from.x + Math.cos(a) * D, y = from.y + Math.sin(a) * D; if (x > o.x + r && x < o.x + o.w - r && y > o.y + r && y < o.y + o.h - r) out.push({ x, y, r }) }
  }
  while (out.length < n) out.push({ ...from, r }); return out
}
/** How the touch button of an action looks just now. */
export interface TouchButtonOptions {
  /** False hides it, for something that cannot be done here. */
  show?: boolean
  /** 0..1: how far it has recovered. Below 1 it is dimmed under a clock. */
  ready?: number
  /** A small number on it: shots, potions. '' takes it away. */
  count?: number | string
  /** Another picture for now. undefined goes back to its own. */
  icon?: string
  /** Another word for now: 'Open', 'Talk'. undefined goes back to its own. */
  label?: string
  /** Lights up its rim: use me now. */
  glow?: boolean
  /** Has to be held this many seconds: a ring fills round it meanwhile. */
  hold?: number
  /** Seconds until it can be used again, as a large number on it. 0: none. */
  left?: number
  /** 0..1: how far it is wound up. A ring grows round it, and burns when it is full. */
  charge?: number
  /** A picture that fills it instead of the icon: the address of an image. */
  image?: string
}
/** A round button, for a thumb or on the display. */
export interface Round { a: Action; el: HTMLElement; look: TouchButtonOptions; /** How often it was used: its name goes when it is known. */ uses: number; /** @internal what is on it */ html: string; /** Nothing to use just now. */ none?: boolean; /** Opens the folded ones. */ more?: boolean }
interface Button extends Round { /** Lies folded away until it is asked for. */ fold?: boolean; spot: Spot; on: boolean; finger: number }
/** Puts on a round button what belongs there: picture, name, number, the clock until it is ready, the ring while it is held. */
export function dress(g: Game, b: Round) {
  const { icon, label, count, ready, glow, show, left, charge, image } = b.look, word = shown(label ?? b.a.label), pic = b.more ? DOTS : image && !icon ? `<i><img src="${image}" alt=""></i>` : iconHtml(g, icon ?? b.a.icon, !icon && !b.a.ownIcon)
  // A long name goes on two lines under the picture.
  const brief = word.length > 9 && word.includes(' ') ? halves(word) : word, two = brief.includes('\n'), small = word.length > 7 ? ' ui-small' : ''
  const face = pic ? `${pic}<span${two ? ' class="ui-two"' : ''}>${esc(brief)}</span>` : `<em class="ui-word${small}">${esc(word)}</em>`, badge = count === undefined || count === '' ? '' : `<s>${esc(String(count))}</s>`, html = `${face}${badge}${left ? `<b>${num(Math.ceil(left))}</b>` : ''}`
  if (b.html !== html) b.el.innerHTML = (b.html = html) + '<u></u>'
  const { style, classList } = b.el; style.setProperty('--c', String(ready === undefined ? 0 : 1 - clamp(ready))); if (charge !== undefined) style.setProperty('--w', charge.toFixed(3))
  // The name of a button goes when it is known, but never a word for what can be done just here.
  classList.toggle('ui-known', b.uses >= 3 && label === undefined); classList.toggle('ui-wait', ready !== undefined && ready < 1); classList.toggle('ui-glow', !!glow); classList.toggle('ui-holds', !!b.look.hold); style.setProperty('--hold', `${b.look.hold ?? 0}s`); classList.toggle('ui-off', show === false || !!b.none)
  classList.toggle('ui-counts', !!left); classList.toggle('ui-winds', charge !== undefined); classList.toggle('ui-full', charge !== undefined && charge >= 1)
}
/** A button says no, or that it is there again. */
export const cue = (el: HTMLElement, what: 'no' | 'ready') => { el.classList.remove('ui-no', 'ui-ready'); void el.offsetWidth; el.classList.add(`ui-${what}`) }
const RAD = Math.PI / 180, DOTS = '<svg viewBox="0 0 256 256"><circle cx="56" cy="128" r="26"/><circle cx="128" cy="128" r="26"/><circle cx="200" cy="128" r="26"/></svg>', SIDES = '<svg viewBox="0 0 140 100"><path d="M10 50l15-13v26zM130 50l-15-13v26z"/></svg>', CHEVRONS = '<svg viewBox="0 0 100 100"><path d="M50 9l6 7h-12zM50 91l6-7h-12zM9 50l7-6v12zM91 50l-7-6v12z"/></svg>'

export class Touch {
  readonly on = new Switches()
  readonly el = document.createElement('div')
  private stickEl!: HTMLElement; private knob!: HTMLElement; private aimEl!: HTMLElement; private pullEl!: HTMLElement
  private buttons: Button[] = []; private fingers = new Map<number, Finger>()
  private rest: Spot = { x: 90, y: 300, r: 54 }; private unit = 1; private touchedAt = -1e9
  private sx = 0; private sy = 0; private rim = false; private shown = false; private had = ''
  private pinch: { x: number; y: number; d: number; a: number } | null = null; /** The last short tap of a thumb that looks. */ private readonly tapped = { t: -1e9, x: 0, y: 0 }
  /** The page reports notches here. */ private safe = document.createElement('div')
  /** The fold is open. */ private open = false; private peek?: Spot
  /** Whoever these controls belong to. */ private get who() { return this.d.touchers[this.which] }
  constructor(private d: Devices, /** 0, or 1 for the second person at the same screen. */ readonly which = 0) {
    const root = d.g.root, listen = (t: EventTarget, type: string, fn: (e: any) => void) => d.ears.add(t, type, fn)
    this.safe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
    this.el.className = 'geco-touch'; this.el.dataset.touch = this.el.dataset.layer = 'touch'; root.append(this.safe, this.el)
    listen(root, 'pointerdown', (e) => this.start(e)); listen(window, 'pointermove', (e) => this.move(e)); listen(window, 'pointerup', (e) => this.end(e, false)); listen(window, 'pointercancel', (e) => this.end(e, true))
    // Without this, phones follow a touch with a pretend mouse click, a magnifying glass or a zoom.
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) listen(root, t, (e) => { if (this.ours(e.target) && e.cancelable) e.preventDefault() })
    listen(window, 'blur', (e) => { if (e.target === window) this.release() })
  }
  get busy() { return this.fingers.size > 0 }
  private get filming() { return !!(this.d.g as any).filming }
  /** Was the screen touched just now? Browsers pretend that the mouse did it too. */
  recent() { return performance.now() - this.touchedAt < 900 }
  /** Touches on panels and HUD buttons are theirs; only the picture itself is ours. */
  private ours(t: EventTarget | null) { return t === this.d.canvas || t === this.d.g.root }

  // ---- building ----
  /** Makes the buttons. Called again when the controls or their size change. */
  build(keep = false) {
    const was = new Map(this.buttons.map((b) => [b.a.name, b] as const)); if (keep) { for (const [id, f] of this.fingers) if (f.role === 'button') { if (f.b) this.let(f.b); this.fingers.delete(id) } for (const b of this.buttons) b.el.remove() } else { this.el.textContent = ''; this.release() }
    const make = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; this.el.append(e); return e }
    if (!keep) { this.stickEl = make('geco-stick', '<i></i><svg></svg>'); this.two = undefined; this.knob = this.stickEl.appendChild(document.createElement('b')); this.aimEl = make('geco-aim'); this.pullEl = make('geco-pull', '<i></i><b></b>')
    this.stickEl.style.display = this.hasStick ? '' : 'none' }
    const acts = this.d.order.filter((a) => a.touch && !(a.touch === 'stick' && this.hasStick) && !this.idle.has(a.name))
    // Without a gun the hand is what the thumb needs most.
    if (this.idle.has('fire')) { const i = acts.findIndex((a) => a.name === 'interact'); if (i > 0) acts.unshift(...acts.splice(i, 1)) }
    if (this.d.inputs.usesPointer) acts.sort((a, b) => +!!b.skill - +!!a.skill)
    const { shown, folded, more } = foldButtons(acts), button = (a: Action, o: Partial<Button> = {}): Button => ({ a, el: make(`geco-btn${a.quiet && !o.fold ? ' ui-quiet' : ''}${o.fold ? ' ui-fold' : ''}${a.skill ? ' ui-skill' : ''}`), spot: { x: 0, y: 0, r: 0 }, on: false, finger: 0, uses: 0, look: {}, html: '', ...o }); this.open = false; this.el.classList.remove('geco-open')
    this.buttons = shown.map((a) => button(a)); if (more) { const b = button({ name: '$more', label: (this.d.g.config as any).menu?.words?.more ?? t`More`, icon: 'more', touch: 'small', quiet: more === 'quiet', toggle: false, aim: false, ownIcon: false } as Action, { more: true }); if (more === 'loud') this.buttons.splice(4, 0, b); else this.buttons.push(b) }
    this.buttons.push(...folded.map((a) => button(a, { fold: true })))
    for (const b of this.buttons) { const o = was.get(b.a.name); if (keep && o) { b.look = o.look; b.uses = o.uses } else if (keep && !b.more) b.el.classList.add('ui-fresh'); this.draw(b) }
    this.place(keep)
  }
  /** Is the stick drawn as a two-way pad? */ private two?: boolean
  /** The part of the page that belongs to whoever has the touch screen: all of it, or their half of a divided display. */
  private get area() {
    const { box, g } = this.d, p = this.who, r = g.render?.rigs.length > 1 && p ? g.render.rects()[p.view] : undefined
    // Two people and one picture: each has a half, side by side, or above each other on an upright screen.
    if (!r && this.d.touchers[1]) { const { width: w, height: h } = box, side = w > h; return { x: side ? this.which * w / 2 : 0, y: side ? 0 : (1 - this.which) * h / 2, w: side ? w / 2 : w, h: side ? h : h / 2 } }
    return r ? { x: r[0], y: box.height - r[1] - r[3], w: r[2], h: r[3] } : { x: 0, y: 0, w: box.width, h: box.height }
  }
  private get hasStick() { return this.d.inputs.usesMove && !this.strokes }
  /** How fingers steer that stroke over the picture, if they do: see Seat. */ private get strokes() { const p = this.who; return p && this.d.seat(p).strokes }
  /** Strokes that are still to be told, each for two steps with one between them: rules see a stick that is pushed and let go. */ private readonly beats: [x: number, y: number, steps: number][] = []
  /** A new scene starts with every button there and ready. */
  reset() { this.early = true; this.wait = 0; this.release(); this.unfold(false); this.offered = undefined; this.others = []; this.counts.clear(); for (const b of this.buttons) { b.look = {}; this.draw(b) } }
  private draw(b: Button) { dress(this.d.g, b); if (b.look.show === false && b.on) this.let(b); if (b.fold) this.settle() }
  /** Writes the words of all buttons again, in the language of now. */
  reword() { for (const b of this.buttons) this.draw(b) }
  /** The button of an action says that it cannot be used now, or that it can again. */
  cue(name: string, what: 'no' | 'ready') { const b = this.buttons.find((x) => x.a.name === name); if (b) { cue(b.el, what); if (what === 'no') this.tick(30) } }
  /** Opens or closes the fold. */
  private unfold(on: boolean) { if (this.open === on) return; this.open = on; this.el.classList.toggle('geco-open', on); this.settle(); this.d.g.emit('controls') }
  /** Can this button be seen? One that lies folded comes out alone when it can be used just now. */
  private there(b: Button) { return b.look.show !== false && !b.none && (!b.fold || this.open || b === this.out) }
  private out?: Button; private fans: Spot[] = []
  private settle() {
    const list = this.buttons.filter((b) => b.fold), was = this.out; this.out = this.open ? undefined : list.find((b) => b.look.glow && b.look.show !== false); if (was !== this.out) this.d.g.emit('controls')
    let i = 0; for (const b of list) { const s = this.open ? this.fans[i++] : b === this.out ? this.peek : undefined; b.el.classList.toggle('ui-there', !!s && this.there(b)); if (s) this.stand(b, s) }
  }
  private stand(b: Button, s: Spot) { b.spot = s; Object.assign(b.el.style, { left: `${s.x - s.r}px`, top: `${s.y - s.r}px`, width: `${2 * s.r}px`, height: `${2 * s.r}px` }) }
  /** Changes how the button of an action looks: hide it, show a cooldown, a number, another icon or word. */
  look(name: string, o: TouchButtonOptions) {
    if ('count' in o) this.counts.set(name, o.count); const b = this.buttons.find((x) => x.a.name === name); if (!b) return
    let changed = false; for (const k in o) if ((b.look as any)[k] !== (o as any)[k]) { (b.look as any)[k] = (o as any)[k]; changed = true }
    if (changed) this.draw(b)
  }
  /** @internal the number the game put on a button */ looks(name: string) { const b = this.buttons.find((x) => x.a.name === name); if (b) this.counts.set(name, b.look.count); return this.counts.get(name) }
  private counts = new Map<string, unknown>()
  private offered?: string; private got?: () => number; /** What other buttons are for meanwhile. */ private others: readonly Offer[] = []
  /** Actions with nothing to do just now: their buttons are not there. */ private idle = new Set<string>(); private wait = 0; private early = true
  /** Something can be used just now: its button lights up and says what for, and so do the buttons of the others. False when there is no button for the first. */
  offer(what: Offer | null, others = this.others) {
    this.got = what?.got; const was = [this.offered, ...this.others.map((o) => o.action)], now = what ? [what, ...others] : others; this.offered = what?.action; this.others = others
    for (const a of was) if (a && !now.some((o) => o.action === a)) this.look(a, { label: undefined, glow: false, hold: undefined })
    for (const o of now) this.look(o.action, { label: o.hold ? t`Hold: ${o.label}` /* on a round button: a finger stays on it */ : o.label, glow: true, hold: o.hold }); return !what || this.buttons.some((b) => b.a.name === what.action)
  }
  /** The ring round a button that is held. */
  private fills(name: string | undefined, got: () => number) { const b = this.buttons.find((b) => b.a.name === name); if (!b) return; const k = got(), s = k.toFixed(2); if (b.el.dataset.k !== s) { b.el.dataset.k = s; b.el.style.setProperty('--k', s); b.el.classList.toggle('ui-part', k > 0.01) } }
  /** Finds the room there is and puts everything in it. */
  place(keep = false) {
    const c = getComputedStyle(this.safe), edge = (s: string) => parseFloat(s) || 0, { settings, usesPointer } = this.d.inputs, { width, height } = this.d.box, A = this.area
    const fixed = this.buttons.filter((b) => !b.fold), folds = this.buttons.length - fixed.length, list: { big: boolean; quiet: boolean; skill?: boolean }[] = fixed.map((x) => ({ big: x.a.touch === 'big', quiet: x.a.quiet, skill: x.a.skill })); if (folds) list.push({ big: false, quiet: false })
    const { unit, stick, buttons } = placeButtons(list, {
      w: A.w, h: A.h, top: A.y > 1 ? 0 : edge(c.paddingTop), right: A.x + A.w < width - 1 ? 0 : edge(c.paddingRight), bottom: A.y + A.h < height - 1 ? 0 : edge(c.paddingBottom), left: A.x > 1 ? 0 : edge(c.paddingLeft), size: settings.touchSize, stick: this.hasStick, lefty: settings.lefty, light: usesPointer,
    })
    for (const s of [stick, ...buttons]) { s.x += A.x; s.y += A.y }
    const p = this.who, two = !!p && this.d.inputs.sideways(p); if (two !== this.two) { this.two = two; this.stickEl.classList.toggle('ui-two', two); this.stickEl.querySelector('svg')!.outerHTML = two ? SIDES : CHEVRONS }
    this.unit = unit; this.rest = stick; this.el.style.fontSize = `${10 * unit}px`
    fixed.forEach((b, i) => { this.stand(b, buttons[i]); b.el.classList.toggle('ui-main', i === 0 && !usesPointer) })
    if (folds) { this.peek = buttons[fixed.length]; this.fans = fan(folds, fixed.find((b) => b.more)!.spot, 29 * unit, { x: A.x + 8, y: A.y + 8, w: A.w - 16, h: A.h - 16 }); this.settle() }
    if (!keep || !this.has('stick')) this.home(); this.d.g.emit('controls')
  }
  private home() { this.drawStick(this.rest.x, this.rest.y, 0, 0, false) }
  private drawStick(x: number, y: number, kx: number, ky: number, on: boolean) {
    const r = this.rest.r, e = this.stickEl; if (!e) return
    e.style.width = e.style.height = `${2 * r}px`; e.style.transform = `translate(${x - r}px,${y - r}px)`; this.knob.style.transform = `translate(${kx}px,${ky}px)`
    e.classList.toggle('ui-on', on); e.classList.toggle('ui-rim', this.rim)
  }
  /** Where the controls are, in page pixels, for others to stay clear of. Empty while they are hidden. */
  rects(): { x: number; y: number; w: number; h: number }[] {
    if (!this.shown) return []
    const box = (s: Spot) => ({ x: s.x - s.r, y: s.y - s.r, w: 2 * s.r, h: 2 * s.r })
    return [...(this.hasStick ? [this.two ? { ...box(this.rest), x: this.rest.x - this.rest.r * 1.4, w: this.rest.r * 2.8 } : box(this.rest)] : []), ...this.buttons.filter((b) => this.there(b)).map((b) => box(b.spot))]
  }

  // ---- fingers ----
  private start(e: PointerEvent) {
    if (e.pointerType === 'mouse') return
    this.touchedAt = performance.now(); const d = this.d, p = this.who; if (!p) return
    // The other half is somebody else's.
    { const A = this.area, x = e.clientX - d.box.left, y = e.clientY - d.box.top; if (d.touchers[1] && (x < A.x || x > A.x + A.w || y < A.y || y > A.y + A.h)) return }
    d.heard(p, 'touch'); if (!(this.filming || this.ours(e.target)) || !d.playing(p)) return
    if (!this.filming) e.preventDefault(); try { window.focus() } catch { /* in a frame we may not */ }
    if (document.activeElement !== document.body) (document.activeElement as HTMLElement | null)?.blur?.()
    const x = e.clientX - d.box.left, y = e.clientY - d.box.top, f: Finger = { id: e.pointerId, role: 'done', x0: x, y0: y, x, y, t: d.when(e), far: false, steps: 0 }
    this.fingers.set(e.pointerId, f)
    // In a cutscene the controls are away, and a finger anywhere is just a finger.
    if (this.filming) { f.role = 'point'; this.points(p); return }
    // In a divided display the other half is somebody else's.
    const A = this.area, { w, h } = A; if (x < A.x || x > A.x + w || y < A.y || y > A.y + h) return
    const direct = this.near(x, y, 1.18, 7 * this.unit); if (this.open && !direct?.fold) { this.unfold(false); if (!direct || direct.more) return } if (direct) { this.press(direct, f); return }
    if (this.strokes) { f.role = 'stroke'; f.from = x; f.moved = performance.now(); return }
    // Somebody sets a mark, and nothing is held: it goes where the finger is.
    if (d.seat(p).aims?.stays && !d.seat(p).aims!.winds) { if (!this.has('mark')) { f.role = 'mark'; this.mark(p, f) } return }
    const { usesPointer, usesMove, settings } = d.inputs, tall = h > w, across = settings.lefty ? A.x + w - x : x - A.x
    const looks = d.view.turns(p), aims = d.view.aims(p) && (p.camera.mode === 'top' || p.camera.mode === 'iso'), alone = !this.buttons.length && !looks && !aims && !usesPointer
    // From above a finger that comes down on a square of a field with something to do is drawn over the others: it is no thumb on a stick, but for right beside that.
    if (d.inputs.taps && !looks && !usesPointer && p.entity && d.g._plots && Math.hypot(x - this.rest.x, y - this.rest.y) > this.rest.r * 1.5 && !this.has('point')) { const [nx, ny] = d.view.spot(p, x, y), at = onPlane(p.camera, nx, ny, p.entity.pos.y, _at); if (at) d.g._plots.sees(p.camera, nx, ny, at); if (at && d.g._plots.asks(p.entity, at)) { f.role = 'point'; f.draws = true; this.points(p); return } }
    if (usesMove && !this.has('stick') && (alone || across < w * (tall ? 0.5 : 0.45)) && y - A.y > h * (tall ? 0.38 : 0.2)) { f.role = 'stick'; this.steer(f) }
    else if (usesPointer) { f.role = 'point'; this.points(p) }
    else if (looks) { f.role = 'look'; if (this.count('look') === 2) this.pinch = null }
    else if (aims) f.role = 'aim'
    else if (d.inputs.taps) f.role = 'done'
    else {
      // Nothing to look at or aim at: the free space belongs to the buttons. Without a stick, two buttons share the screen.
      const b = !usesMove && this.buttons.length === 2 ? this.buttons[across < w / 2 ? 0 : 1] : this.near(x, y, 2.4, 40) ?? this.buttons[0]
      if (b && b.look.show !== false) this.press(b, f)
    }
  }
  private has(role: Finger['role']) { return this.count(role) > 0 }
  private count(role: Finger['role']) { let n = 0; for (const f of this.fingers.values()) if (f.role === role) n++; return n }
  /** The button under or beside a finger: the closest one, measured by its size. */
  private near(x: number, y: number, times: number, extra: number) {
    let best: Button | undefined, least = 1
    for (const b of this.buttons) { if (!this.there(b)) continue; const k = Math.hypot(x - b.spot.x, y - b.spot.y) / (b.spot.r * times + extra); if (k < least) { least = k; best = b } }
    return best
  }
  private press(b: Button, f: Finger) {
    if (b.more) { f.role = 'button'; f.b = b; b.el.classList.add('ui-on'); this.unfold(true); this.tick(); return }
    // Off the ground there is no crouch to switch on: there it is a button like any other.
    const holds = f.holds = !b.a.toggle || !!b.a.brief && !this.low; if (holds && b.on) this.on.set(b.a.name, false)
    f.role = 'button'; f.b = b; b.finger = f.id; b.on = holds || !b.on; this.on.set(b.a.name, b.on); b.el.classList.toggle('ui-on', b.on); if (++b.uses === 3) this.draw(b)
    this.tick()
  }
  /** Can a crouch that was only tapped go on? */ private get low() { const p = this.who; return !p || this.d.seat(p).low }
  private let(b: Button) { b.on = false; this.on.set(b.a.name, false); b.el.classList.remove('ui-on') }
  /** A short tick in the hand, on phones that have it. */
  private tick(ms = 9) { if (this.d.inputs.settings.rumble) try { navigator.vibrate?.(ms) } catch { /* not allowed yet */ } }

  private move(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId), d = this.d, p = this.who; if (!f || !p) return
    this.touchedAt = performance.now()
    const x = e.clientX - d.box.left, y = e.clientY - d.box.top, dx = x - f.x, dy = y - f.y; f.x = x; f.y = y
    if (!f.far && Math.hypot(x - f.x0, y - f.y0) > 9) f.far = true
    if (f.role === 'stick') this.steer(f)
    else if (f.role === 'stroke') this.stroke(f, Math.hypot(dx, dy))
    else if (f.role === 'point') {
      const { point } = d.seat(p); if (this.count('point') > 1) { this.spread(p, 'point'); return }
      if (f.far && point.down) { const [nx, ny] = d.view.spot(p, x, y); d.view.drag(p, point.x, point.y, nx, ny); point.move(nx, ny) }
    }
    else if (f.role === 'look') { if (this.count('look') > 1 && p.camera.o.zoom) this.spread(p, 'look'); else if (f.far) d.view.swipe(p, dx, dy) }
    else if (f.role === 'aim') { if (f.far) this.aim(p, f) } else if (f.role === 'mark') this.mark(p, f)
    else if (f.role === 'button' && f.b!.more) { const n = this.near(x, y, 1.1, 0), over = n?.fold ? n : undefined; if (over !== f.over) { f.over?.el.classList.remove('ui-on'); over?.el.classList.add('ui-on'); f.over = over; if (over) this.tick() } }
    else if (f.role === 'button') {
      const b = f.b!, look = d.view.turns(p) && !d.inputs.usesPointer, dist = Math.hypot(x - f.x0, y - f.y0), pull = p.camera.mode === 'first' ? undefined : d.seat(p).pulls.get(b.a.name)
      if (pull) this.pull(p, f, b, pull)
      else if (look) { if (dist > (b.a.aim ? 6 : 16)) f.far = true; else f.far = false; if (f.far || (b.a.aim && dist > 6)) d.view.swipe(p, dx, dy) }
      else if (b.a.aim && d.view.aims(p)) { if (dist > 12) this.aim(p, f) }
      // Rolling the thumb from one button onto the next presses that one.
      else if (!b.a.toggle) { const n = this.near(x, y, 1, 0); if (n && n !== b) { this.let(b); b.finger = 0; this.press(n, f) } }
    }
  }
  private end(e: PointerEvent, lost: boolean) {
    const f = this.fingers.get(e.pointerId), d = this.d, p = this.who; if (!f) return
    this.touchedAt = performance.now(); this.fingers.delete(e.pointerId); if (!p) return
    const { point } = d.seat(p), short = !lost && !f.far, held = d.when(e) - f.t
    // A short touch that went nowhere is a tap on the world, unless it was on the stick itself.
    const tap = d.inputs.taps && short && held < 260 && !d.inputs.usesPointer && !this.filming && Math.hypot(f.x - this.rest.x, f.y - this.rest.y) > this.rest.r * 1.15
    if (f.role === 'stroke') { this.sx = 0; if (short && held < 260) { if (this.strokes === 'tap') this.beats.push([0, 1, 3]); else if (d.inputs.taps) point.tap(...d.view.spot(p, f.x, f.y)) } }
    else if (f.role === 'stick') { if (tap) point.tap(...d.view.spot(p, f.x, f.y)); this.sx = this.sy = 0; this.rim = false; this.home() }
    // Out of the fold: slide onto one and let go, or let go and tap it.
    else if (f.role === 'button' && f.b!.more) { f.b!.el.classList.remove('ui-on'); const o = f.over; if (o) { o.el.classList.remove('ui-on'); if (o.a.toggle) { o.on = !o.on; this.on.set(o.a.name, o.on) } else this.on.pulse(o.a.name); this.unfold(false) } else if (f.far) this.unfold(false) }
    else if (f.role === 'mark') { const s = d.seat(p); if (lost) s.off = true; else s.go = true }
    else if (f.role === 'button') { const b = f.b!; if (d.seat(p).pulls.has(b.a.name)) { if (lost || f.out && !d.seat(p).pull) d.seat(p).off = true; d.seat(p).back = false; this.pullEl.classList.remove('ui-on'); b.el.classList.remove('ui-back') } if (b.fold && this.open) this.unfold(false); if (b.finger === f.id && (f.holds || b.a.brief && f.steps > LONG)) this.let(b); if (b.a.aim) this.aimEl.classList.remove('ui-on') }
    else if (f.role === 'aim' || f.role === 'done') { this.aimEl.classList.remove('ui-on'); if (tap && !this.filming) point.tap(...d.view.spot(p, f.x, f.y)) }
    else if (f.role === 'look') {
      this.pinch = null; if (!short || held > 260) return; point.tap(...d.view.spot(p, f.x, f.y))
      // Two quick taps of the thumb that looks put the view behind him.
      const twice = f.t - this.tapped.t < 380 && Math.hypot(f.x0 - this.tapped.x, f.y0 - this.tapped.y) < 60 * this.unit; this.tapped.t = twice ? -1e9 : f.t; this.tapped.x = f.x0; this.tapped.y = f.y0; if (twice && d.view.ahead(p, 'touch')) { p.camera.recenter(); this.tick() }
    }
    else if (f.role === 'point' && !this.pinch) point.release(short && held < 450)
    else if (f.role === 'point') {
      // One of two fingers went: the other goes on dragging.
      this.pinch = null; const o = [...this.fingers.values()].find((x) => x.role === 'point'); if (o) { o.far = true; point.press(...d.view.spot(p, o.x, o.y)) }
    }
  }
  /** Fingers of a game made for pointing: one points and drags, two move, spread and turn the view. */
  private points(p: Player) {
    const { point } = this.d.seat(p), all = [...this.fingers.values()], f = all[all.length - 1]; point.slack = 26
    if (this.count('point') === 1) point.press(...this.d.view.spot(p, f.x, f.y)); else { point.release(false); this.pinch = null }
  }
  private spread(p: Player, role: 'point' | 'look') {
    const [a, b] = [...this.fingers.values()].filter((f) => f.role === role), was = this.pinch
    const now = this.pinch = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(b.x - a.x, b.y - a.y)), a: Math.atan2(b.y - a.y, b.x - a.x) }
    if (was) this.d.view.pinch(p, now.x, now.y, now.x - was.x, now.y - was.y, now.d / was.d, wrapAngle(now.a - was.a))
  }
  /** Aiming from above: the thumb pulls a line out of where it went down. */
  private aim(p: Player, f: Finger) {
    const s = this.d.seat(p), x = f.x - f.x0, y = f.y - f.y0, l = Math.hypot(x, y) || 1, k = Math.min(1, l / (46 * this.unit))
    s.aimX = x / l * k; s.aimY = -y / l * k; s.aimUntil = performance.now() + 250
    const e = this.aimEl; e.classList.add('ui-on'); e.style.transform = `translate(${f.x0}px,${f.y0}px) rotate(${Math.atan2(y, x)}rad) scaleX(${k})`
  }
  /** The thumb pulls a mark out of a button: as far from somebody as it goes, or to where it is. Back on the button it means never mind. */
  private pull(p: Player, f: Finger, b: Button, P: Pull) {
    const s = this.d.seat(p), u = this.unit, x = f.x - f.x0, y = f.y - f.y0, l = Math.hypot(x, y) || 1, on = l < (f.out ? 20 : 13) * u, R = 72 * u, k = clamp((l - 13 * u) / (R - 13 * u)), was = !!s.pull
    if (on) s.pull = undefined; else { f.out = true; s.pull = P.from ? { x: x / l * k, y: -y / l * k } : { x: 0, y: 0 }; if (!P.from) s.point.move(...this.d.view.spot(p, f.x, f.y - 46 * u)) }
    if (was === on && f.out) this.tick(on ? 14 : 9); b.el.classList.toggle('ui-back', s.back = on && !!f.out); const e = this.pullEl, m = Math.min(1, R / l); e.classList.toggle('ui-on', !!P.from && !on); e.style.width = e.style.height = `${2 * R}px`; e.style.transform = `translate(${f.x0 - R}px,${f.y0 - R}px)`; (e.lastElementChild as HTMLElement).style.transform = `translate(${x * m}px,${y * m}px)`
  }
  /** A finger on the picture itself: the mark is there, and once it slides a little above, where it can be seen. */
  private mark(p: Player, f: Finger) { const s = this.d.seat(p), far = Math.hypot(f.x - f.x0, f.y - f.y0); s.pull = { x: 0, y: 0 }; s.point.move(...this.d.view.spot(p, f.x, f.y - 46 * this.unit * clamp(far / (50 * this.unit)))) }
  /**
   * A stroke counts as soon as it is one: the thumb need not be lifted, and may go on to the next from where it is. The same way again it has to have rested for a moment, or one long stroke would be two:
   * nothing was heard of it, and it sets out slowly. After a hitch of the page nothing was heard of it either, but then it is far away at once.
   * Whoever steers to any place does that by how far the thumb is from where it went down, which comes along when it goes too far.
   */
  private stroke(f: Finger, by: number) {
    const u = this.unit, now = performance.now(), rested = now - (f.moved ?? now) > 70 && by < 9 * u, free = this.strokes === 'free', x = f.x - f.x0, y = f.y - f.y0, side = !free && Math.abs(x) > Math.abs(y), far = side ? Math.abs(x) : Math.abs(y), way = side ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up'; f.moved = now
    if (free) { const R = 54 * u, d = f.x - f.from!; if (Math.abs(d) > R * 1.15) f.from = f.x - Math.sign(d) * R * 1.15; this.sx = clamp((f.x - f.from!) / R, -1, 1); if (Math.abs(this.sx) < 0.08) this.sx = 0 }
    if (f.went === way && !rested) { f.x0 = f.x; f.y0 = f.y; return } if (far < (free ? 30 : 20) * u || free && Math.abs(y) < Math.abs(x) * 0.9) { if (rested && f.went && far > 6 * u) f.went = undefined; return }
    f.went = way; f.x0 = f.x; f.y0 = f.y; if (this.beats.length < 3) { this.beats.push([side ? x > 0 ? 1 : -1 : 0, side ? 0 : y > 0 ? -1 : 1, 3]); this.tick(7) }
  }
  private steer(f: Finger) {
    const R = this.rest.r, { actions } = this.d.inputs, runs = actions.some((a) => a.touch === 'stick' && a.name !== 'gas' && a.name !== 'brake'), reach = R * (runs ? 1.75 : 1.15)
    // The stick follows a thumb that wanders off, so turning back works at once.
    let x = f.x - f.x0, y = f.y - f.y0; const far = Math.hypot(x, y), over = Math.max(0, 1 - reach / (far || 1)); f.x0 += x * over; f.y0 += y * over; x -= x * over; y -= y * over
    const l = Math.min(far, reach), was = this.rim; this.rim = runs && l > R * (was ? 1.02 : 1.32); if (this.rim && !was) { this.tick(14); for (const b of this.buttons) if (b.on && b.a.brief) this.let(b) /* up, to sprint */ }
    // At the wheel, steering and speed do not take away from each other as they do when walking.
    if (this.d.drives) { this.sx = clamp(x / (R * 0.85), -1, 1); this.sy = clamp(-y / R, -1, 1) } else { const v = shapeStick(x / R, -y / R, 0.12, 1.1, { x: 0, y: 0 }); this.sx = v.x; this.sy = v.y }
    // A thumb that goes left and right wanders up and down: only a clear pull means a ladder or a crouch.
    if (this.two) { if (this.d.inputs.level || Math.abs(this.sy) < 0.6 || Math.abs(this.sy) < Math.abs(this.sx)) this.sy = 0; y *= 0.35 }
    const k = 0.78 * Math.min(1, R / (l || 1)); this.drawStick(f.x0, f.y0, x * k, y * k, true)
  }
  /** Lets go of everything. */
  release() { const p = this.who; if (p && this.fingers.size && this.d.seat(p).aims) this.d.seat(p).off = true; this.fingers.clear(); this.pinch = null; this.sx = this.sy = 0; this.rim = false; for (const b of this.buttons) this.let(b); this.aimEl?.classList.remove('ui-on'); this.pullEl?.classList.remove('ui-on'); this.home() }

  /** Adds what the thumbs say to a player's step. */
  read(m: Mix) {
    const acts = this.d.inputs.actions, held = this.has('stick')
    for (const f of this.fingers.values()) f.steps++
    if (!this.low) for (const b of this.buttons) if (b.on && b.a.brief) { const f = this.fingers.get(b.finger); if (f?.b === b) f.holds = true; else this.let(b) }
    for (let i = 0; i < acts.length; i++) {
      const a = acts[i]; if (this.on.is(a.name)) m.press(i)
      if (a.touch !== 'stick' || !held) continue
      // Driving: a thumb on the stick is a foot on the gas, pulling it back brakes.
      if (a.name === 'gas') { if (this.sy > -0.4) m.press(i) } else if (a.name === 'brake') { if (this.sy <= -0.4) m.press(i, clamp((-this.sy - 0.3) * 1.8)) } else if (this.rim) m.press(i)
    }
    if (held) m.steer(this.sx, this.sy); if (this.strokes) { const b = this.beats[0], on = b && b[2] > 1; m.steer(on && b[0] || this.sx, on ? b[1] : 0); if (b && --b[2] <= 0) this.beats.shift() } else this.beats.length = 0
  }
  /** @internal */ frame() {
    const d = this.d, p = this.who, on = !!p && d.kind(p) === 'touch' && d.playing(p) && !this.filming
    if (on !== this.shown) { this.shown = on; this.el.classList.toggle('ui-show', on); if (!on) { this.release(); this.unfold(false) } d.g.emit('controls') }
    if (!on && !this.filming) return
    const now = performance.now(), wants = `${d.inputs.settings.touchSize}${d.inputs.settings.lefty}${d.g.render.rigs.length}${p?.view}${!!p && d.inputs.sideways(p)}${!!d.touchers[1]}${this.strokes}`; if (wants !== this.had) { this.had = wants; this.stickEl.style.display = this.hasStick ? '' : 'none'; this.place(); this.wait = 0 }
    if ((this.wait -= 1) <= 0) { this.wait = 12; const c = p?.entity as any, was = [...this.idle].join(); this.idle = c ? idleOf(d.g, p!, c) : this.idle; if ([...this.idle].join() !== was) { this.build(!this.early); this.early = false } else if (c && d.g.time > 1) this.early = false }
    // The button for using things is there while there is something to use; its place stays free. At the wheel it is the way out.
    const hand = this.buttons.find((b) => b.a.name === 'interact'); if (hand && p) { const none = (p.camera?.mode === 'first' || !!hand.a.shy && !(p.entity as any)?.controls) && this.offered !== 'interact' && !p.input._asked.has('interact') && hand.look.show === undefined; if (none !== !!hand.none) { hand.none = none; hand.el.classList.toggle('ui-off', none); d.g.emit('controls') } }
    if (this.got) this.fills(this.offered, this.got); for (const o of this.others) if (o.got) this.fills(o.action, o.got)
    // Where it was pulled to still counts on the step on which it is let go.
    { const s = d.seat(p!); if (s.pull && !s.go && ![...this.fingers.values()].some((f) => f.role === 'mark' || f.b && s.pulls.has(f.b.a.name)) && ![...s.pulls.keys()].some((n) => this.on.is(n))) s.pull = undefined }
    for (const f of this.fingers.values()) {
      if (f.role === 'aim' || (f.role === 'button' && f.b!.a.aim)) { const s = d.seat(p!); if (f.far && s.aimUntil) s.aimUntil = now + 250 }
      // A finger held still is the second mouse button. Seen lying still in several pictures, that is: after a hitch the word that it has moved may still be on its way.
      if (f.role === 'point' && !f.draws && !this.filming && !f.far && !this.pinch && (f.still = (f.still ?? 0) + 1) > 3 && d.when() - f.t > 480) { f.role = 'done'; const s = d.seat(p!).point; s.release(false); s.alt(); d.keys.on.pulse('mouse2'); this.tick(18) }
    }
  }
}
/**
 * Which buttons have nothing to do just now: those of the wheel for whoever walks, those of the feet for whoever drives, and in first person what is not at hand. What the game itself asks for
 * (g.input.pressed('fire') without a gun of the engine), and abilities, are always there.
 */
function idleOf(g: any, p: Player, c: any): Set<string> {
  const out = new Set<string>(); if (g.inputs.devices.seat(p).strokes) for (const a of ['jump', 'slide', 'crouch', 'roll', 'up', 'down', 'rise', 'dive']) out.add(a); if (g.inputs.usesPointer) return out; const asked = p.input._asked, has = g.inputs.index as Map<string, number>, no = (a: string, idle: boolean) => { if (idle && !asked.has(a)) out.add(a) }
  for (const a of rests.get(p) ?? []) out.add(a) // what a kit has no use for just now: turning furniture with nothing in the hand
  const drives = !!c.controls && !!c.tune, lifts = /^(heli|ship)$/.test(c.kind), serves = (a: string) => a === 'roll' ? lifts || c.kind === 'plane' : a === 'jump' ? lifts ? !has.has('up') : c.kind !== 'plane' && !has.has('drift') : a === 'crouch' && lifts && !has.has('down') /* it stands in for what the wheel has no button for */, skill = (a: string) => !!g.inputs.devices.order.find((x: Action) => x.name === a)?.skill
  if (drives || c.actor) for (const a of drives ? FEET : WHEELS) if (has.has(a) && !skill(a)) no(a, !drives || !serves(a))
  if (p.camera?.mode !== 'first') return out; const gun = c.gun, shoots = gun && gun.o?.kind !== 'melee'
  no('fire', !gun); no('aim', !shoots); no('reload', !shoots); for (const a of ['next', 'prev']) no(a, !((c.guns?.length ?? 0) > 1)); no('inspect', !gun); no('light', !g.torches?.get(c))
  no('journal', !papers(g).length); no('map', hasPlan(g) && inPlan(g, p) ? !Object.values((g.state.$seen ?? {}) as Record<string, number[]>).some((l) => l.length > 1) : !g._mapped)
  // Nothing to throw: the display counts it, and says none.
  const n = p.hud?.stock?.() ?? g.hud?.stock?.(), look = g.inputs.devices.touch.looks('throw'); if (n === 0 || look === 0 || look === '0') out.add('throw'); return out
}
/** Breaks a text where both lines come out about as long, and shortens what still does not fit on a button. */
const halves = (s: string) => { const w = s.split(/\s+/), cut = w.slice(1).map((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')]).sort((a, b) => Math.max(a[0].length, a[1].length) - Math.max(b[0].length, b[1].length))[0]; return cut.map((x) => x.length > 11 ? x.slice(0, 10).trimEnd() + '…' : x).join('\n') }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
