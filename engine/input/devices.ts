// Who plays with what: shares the devices of this machine out among the people at it, and fills in their part of every step.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import type { InputDevice, Inputs, Player } from './input'
import { fail, guard } from '../core/errors'
import { clamp, wrapAngle } from '../core/math'
import { STEP } from '../core/time'
import { byThumb, HALF, WALK, type Action, type PadButton } from './actions'
import { Keyboard, Switches } from './keyboard'
import { isWay, PAD, Pads, type Pad, type PadFamily } from './gamepad'
import { Extras } from './pads'
import { hubSettings } from '../core/hub'
import { Touch } from './touch'
import { View } from './view'
import { Point } from './pointer'
import { Menus, type MenuKey } from './menu'
import { refresh } from './glyphs'
import { STYLE } from './style'
import { t } from '../ui/lines'

export const KINDS: InputDevice[] = ['keyboard', 'gamepad', 'touch', 'bot', 'online']
/** What the devices of one player say on one step. */
export class Mix {
  /** 0..1 for each action. */ readonly v = new Float32Array(32)
  x = 0; y = 0
  clear() { this.v.fill(0); this.x = this.y = 0; return this }
  press(action: number, value = 1) { if (value > this.v[action]) this.v[action] = value }
  /** Several devices may steer at once: the strongest wins. */
  steer(x: number, y: number) { if (x * x + y * y > this.x * this.x + this.y * this.y) { this.x = x; this.y = y } }
}
/** Listeners on the page that can be taken off together and put on again. */
export class Ears {
  private list: [EventTarget, string, (e: any) => void, AddEventListenerOptions][] = []; on = false
  add(t: EventTarget, types: string, fn: (e: any) => void, o: AddEventListenerOptions = { passive: false }) { for (const type of types.split(' ')) { this.list.push([t, type, fn, o]); if (this.on) t.addEventListener(type, fn, o) } }
  set(on: boolean) { if (on === this.on) return; this.on = on; for (const [t, type, fn, o] of this.list) if (on) t.addEventListener(type, fn, o); else t.removeEventListener(type, fn, o) }
}
/** Something one person can play with: a controller, the keyboard or half of it, the touch screen. */
export interface Controller { /** 'keys', 'keys:left', 'keys:right', 'pad:0', 'touch' or 'touch:2'. */ id: string; kind: InputDevice; /** For the lobby: 'Controller 2', 'Keyboard, arrow keys'. */ name: string; toString(): string }
/** Somebody says where a mark shall stand (kit/ability): meanwhile fingers, stick and mouse buttons are for that. */
export interface Aims { /** The action whose button does it, if one does. */ own?: string; /** Nothing is held down: it goes on until they say so. */ stays: boolean; /** A button is only held to wind something up: there is no mark. */ winds?: boolean }
/** A button that sets a mark while it is held. Pulled all the way out a finger means so many metres from somebody; without anybody the mark lies where the finger is. */
export interface Pull { reach: number; from?: Entity }
/** Everything the engine keeps for one person at this machine. */
export class Seat {
  keys: 'keys' | 'left' | 'right' | '' = 'keys'; pads: Pad[] = []; /** 1, or 2 for the second half of the screen. */ touch = 1; mouse = true; kind: InputDevice; claim?: Controller
  readonly point = new Point(); readonly rect = { x: 0, y: 0, w: 1, h: 1 }
  /** Looking, aiming, zooming and sliding that has not been used yet. */
  lookX = 0; lookY = 0; aimX = 0; aimY = 0; aimUntil = 0; zoomLeft = 0; zoomX = 0.5; zoomY = 0.5; readonly spin = { x: 0, y: 0 }; hand: [number, number, number, number] | null = null
  readonly fling = new Vector3(); flungAt = 0; slideX = 0; slideY = 0; pushX = 0; pushY = 0; ramp = 0; slow = 1
  /** The cursor of a controller in games made for pointing: its picture, whether this press became a drag, the page's button it pressed and the one it is on. */
  cursor?: HTMLElement; cursorFar = false; cursorHtml: HTMLElement | null = null; under: HTMLElement | null = null; overThing = false
  /** What it pointed at when that was looked for last: for which picture and place of the screen, and for how many steps that has done. */ readonly saw = { picture: -1, x: 0, y: 0, steps: 0, at: new Vector3(), over: undefined as Entity | undefined }
  /** They set a mark just now; by which buttons they can; how far a finger pulls it: x to the right, y away from the eye, 0..1; and what they said since the last step: do it, never mind. */
  aims?: Aims; readonly pulls = new Map<string, Pull>(); pull?: { x: number; y: number }; go = false; off = false; /** The finger is back on its button: letting go means never mind. */ back = false
  /** Pulled to the rim of a view that turns, a mark takes it along: to the right above 0. */ swing = 0
  /** Where a finger or a button came down in a game walked by taps: on the screen, in the world, and on what. */ readonly came: { x: number; y: number; at: Vector3; over?: Entity; /** Was it a square of a field with something to do? */ plot?: boolean } = { x: 0, y: 0, at: new Vector3() }
  /** Buttons of the display that they click, by action, and the finger that holds one: only it lets go. */ readonly clicks = new Switches(); finger?: number
  /** What aiming is helped towards, and where it was. */ assisted?: Entity; assistYaw = 0; assistPitch = 0
  /** 0..1: from tiptoe to a walk, with the key for walking held. */ gone = 0
  /** Fingers stroke over the picture instead of pushing a stick: from lane to lane, to any place with a finger that stays down, or a tap is all there is. */ strokes?: 'lanes' | 'free' | 'tap'
  /** Can a crouch that was only tapped go on? Not off the ground or in the water, nor once a slide is over, nor with something in his arms, which it sets down. */ low = true; private slid = false; private up = 0
  constructor(kind: InputDevice) { this.kind = kind }
  /** @internal once a step: how whoever is played stands */
  stands(e: Entity | undefined) {
    const c = e as any, S: string = c?.skills?.state ?? '', slides = S === 'slide'; this.up = c?.mover && (!c.mover.grounded || c.swimming) || S && !slides ? this.up + STEP : 0
    this.low = this.up < 0.12 && (slides || !this.slid) && !c?.skills?.by?.carries; this.slid = slides
  }
}
const KEY_MENU: Record<string, MenuKey> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', PageUp: 'prev', KeyQ: 'prev', PageDown: 'next', KeyE: 'next', Tab: 'next', KeyP: 'start', KeyX: 'alt',
}
/** What a menu beside the running game has of the keyboard. */
const BESIDE: Record<string, MenuKey> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', Escape: 'back', KeyP: 'start', PageUp: 'prev', PageDown: 'next', Backspace: 'alt' }
const PAD_MENU: Record<string, MenuKey> = { a: 'ok', b: 'back', x: 'alt', lb: 'prev', rb: 'next', start: 'start' }
const WAYS: MenuKey[] = ['up', 'down', 'left', 'right']
/** Keys of the right half of a keyboard two people share; all the others are on the left. */
const onRight = (code: string) => WALK.right.includes(code) || HALF.right.slice(0, 5).includes(code) || /^Numpad|Right$/.test(code)
/** Volume keys and the like: pressing them says nothing about what someone plays with. */
const NOT_PLAYING = /^(Audio|Media|Browser|Launch|Power|Print|Caps|NumLock|Alt|Control|F\d)/
/** Keys that let someone into a lobby. The arrows do not: they are for choosing. */
const LETS_IN = { left: HALF.left, right: ['Enter', 'ShiftRight', 'Numpad0', 'NumpadEnter'] }

/** Reads keyboard, mouse, controllers and touch, and turns them into input frames. */
export class Devices {
  /** The engine has a title and a pause menu. Without them (menu: false) Escape, P, Start and the back button of a phone are the game's, which only hears who pressed them: g.on('pause'). */ readonly engineMenus: boolean
  /** controls: false: the game reads its devices itself, and the engine listens only while a screen of its own is open or a clip runs. */ readonly apart: boolean; readonly ears = new Ears()
  readonly canvas: HTMLElement; readonly keys: Keyboard; readonly pads: Pads; /** What some controllers have beyond buttons. */ readonly extras: Extras; readonly touch: Touch; /** The controls of a second person at the same screen. */ readonly touch2: Touch; readonly view: View; readonly menus: Menus
  /** Where the game is on the page. */ box = { left: 0, top: 0, width: 1, height: 1 }
  /** The actions, in the order of the touch buttons. */ order: Action[] = []
  /** Forward and back are gas and brake. */ drives = false
  /** An action uses the direction pad. */ padWays = false
  /** @internal Hears that somebody uses a controller. Attract mode waits for that, as it does for keys, mouse and fingers. */ stir?: () => void
  private mix = new Mix(); private list = new Map<Player, Seat>(); private bound = new Set<string>()
  /** The half of the keyboard that was used last. */ private last: 'left' | 'right' = 'left'
  private joiners: ((c: Controller) => void)[] = []; private waiting: { slot: 'key' | 'pad'; done: (b: string | null) => void } | null = null
  private polled = false; private was = false; private sum = -1; private first: InputDevice; private fresh = true; private lamp: any = null; private boxAge = 99; private trapped = false
  private held = new Map<Pad, { dir: MenuKey | '' | 'stale'; at: number }>()
  constructor(readonly g: Game, readonly inputs: Inputs) {
    this.engineMenus = g.config.menu !== false; this.apart = g.config.controls === false; const style = document.createElement('style'); style.textContent = STYLE; g.root.append(style)
    this.canvas = (g.render as any)?.canvas ?? g.root
    const coarse = matchMedia('(pointer: coarse)').matches, phone = navigator.maxTouchPoints > 0 && (coarse || /android|iphone|ipad|mobile/i.test(navigator.userAgent))
    this.first = phone ? 'touch' : 'keyboard'
    this.view = new View(this); this.menus = new Menus(this); this.extras = new Extras(this); this.pads = new Pads(this); this.touch = new Touch(this); this.touch2 = new Touch(this, 1); this.keys = new Keyboard(this)
    const size = () => { this.measure(); this.touch.place(); this.touch2.place() }; addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250))
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.drop(); this.keys.on.release(); this.touch.release(); this.touch2.release() } this.lamp = null })
    this.ears.add(window, 'pointerup pointercancel', (e: PointerEvent) => { for (const s of this.list.values()) if (s.finger === undefined || s.finger === e.pointerId) { s.finger = undefined; s.clicks.release() } }); this.ears.add(window, 'blur', () => { this.drop(); for (const s of this.list.values()) s.clicks.release() })
    // Phones leave the page when the player goes back. While a game is on, one step of history in between opens the pause menu instead.
    if (this.engineMenus) addEventListener('popstate', () => {
      const had = this.trapped; this.trapped = false; if (!had || g.sceneName === 'title') return
      if (this.playing()) this.wantPause(); else if (this.menus.open) this.menus.send('back', g.player, this.controller('touch')); else return
      this.trap()
    }); this.heed()
  }
  /** @internal Nothing that somebody does counts any more: 52in1 shows its results. */ hush() { this.deaf = true; this.heed(); this.extras.drop(); this.g.root.inert = true } private deaf = false
  /** Listens to the page, or no longer. */
  heed() { const on = !this.deaf && (!this.apart || this.menus.open || this.joiners.length > 0 || !!this.g.attract?.now /* a controller ends a clip */); if (on === this.ears.on) return; this.ears.set(on); if (!on) { this.keys.on.release(); this.keys.unlock(); this.touch.release(); this.touch2.release() } }
  private trap() { if (this.engineMenus && this.first === 'touch' && !Object.keys(this.g.tool).length && !this.g.hub.mode /* there the page around it goes back */) try { history.pushState({ geco: 1 }, ''); this.trapped = true } catch { /* not in this frame */ } }
  private measure() {
    const r = this.g.root.getBoundingClientRect(); this.box = { left: r.left, top: r.top, width: r.width || innerWidth, height: r.height || innerHeight }; this.boxAge = 0
  }
  /** Takes in the list of actions. Called again after the player changes a button. */
  bind() {
    const acts = this.inputs.actions; this.order = byThumb(acts); this.drives = acts.some((a) => a.name === 'gas'); this.padWays = acts.some((a) => a.pads.some((b) => isWay(PAD[b])))
    // Keys the page would otherwise scroll, search or leave with are ours too.
    this.bound = new Set(['Tab', ...acts.flatMap((a) => [...a.keys, ...a.left, ...a.right]), ...WALK.left, ...WALK.right, 'Space', 'Tab', 'Slash', 'Quote', 'Backspace', 'mouse1', 'mouse3', 'mouse4'])
    this.keys.bind(); this.measure(); this.touch.build(); this.touch2.build(); this.relabel()
  }

  /** These actions are abilities in this scene: large buttons, and never folded away. */
  skills(names: ReadonlySet<string>) { let other = false; for (const a of this.inputs.actions) if (!!a.skill !== names.has(a.name)) { a.skill = names.has(a.name); other = true } if (other) { this.touch.build(true); this.touch2.build(true) } }

  // ---- who has what ----
  seat(p: Player): Seat { let s = this.list.get(p); if (!s) this.list.set(p, s = new Seat(this.first)); return s }
  kind(p?: Player): InputDevice { return p ? this.seat(p).kind : this.first }
  /** Has the keyboard and mouse. */ mousePlayer?: Player
  /** Who plays with their fingers: one, or two who share the screen. */ readonly touchers: (Player | undefined)[] = [undefined, undefined]
  /** Has the touch screen, or the first half of it. */ get touchPlayer() { return this.touchers[0] }
  /** The touch controls of a player, if they have some. */ touchOf(p?: Player) { return p && p === this.touchers[1] ? this.touch2 : p && p === this.touchers[0] ? this.touch : undefined }
  private people() { return this.g.players.filter((p) => p.local && !p.bot) }
  /** Shares the devices out again when somebody or something came or went. */
  private deal() {
    let sum = this.pads.version * 64 + this.g.players.length; for (const p of this.g.players) sum = (sum * 4 + (p.local ? 1 : 0) + (p.bot ? 2 : 0)) % 1e9
    if (sum === this.sum) return
    this.sum = sum
    for (const [p, s] of [...this.list]) if (!this.g.players.includes(p)) { s.cursor?.remove(); this.list.delete(p) }
    const people = this.people(), pads = this.pads.connected
    if (people.length > 1) this.divide(people, pads)
    else { const p = this.mousePlayer = this.touchers[0] = people[0]; this.touchers[1] = undefined; if (p) { const s = this.seat(p); s.keys = 'keys'; s.pads = pads; s.touch = 1; s.mouse = true } }
    this.relabel()
  }
  /** Several people: what they claimed in the lobby first, then controllers, then the halves of the keyboard. */
  private divide(people: Player[], pads: Pad[]) {
    const seats = people.map((p) => this.seat(p))
    for (const s of seats) {
      const c = s.claim?.id; s.keys = c === 'keys:left' ? 'left' : c === 'keys:right' ? 'right' : c === 'keys' ? 'keys' : ''
      s.touch = c === 'touch' ? 1 : c === 'touch:2' ? 2 : 0; s.mouse = false; s.pads = pads.filter((x) => c === `pad:${x.index}`)
    }
    let rest = seats.filter((s) => !s.claim); const spare = pads.filter((x) => !seats.some((s) => s.pads.includes(x)))
    if (this.first === 'touch' && !seats.some((s) => s.touch) && rest.length) rest.shift()!.touch = 1
    if (this.first === 'touch' && !spare.length && rest.length && seats.some((s) => s.touch === 1) && !seats.some((s) => s.touch === 2)) rest.shift()!.touch = 2
    // Whoever is left without a controller shares the keyboard, the first of them on W A S D.
    const halves = (['left', 'right'] as const).filter((h) => !seats.some((s) => s.keys === h || s.keys === 'keys')), typing = rest.slice(0, Math.min(halves.length, Math.max(0, rest.length - spare.length)))
    typing.forEach((s, i) => { s.keys = halves[i] }); rest = rest.filter((s) => !typing.includes(s)); rest.forEach((s, i) => { if (spare[i]) s.pads = [spare[i]] })
    // Whose controller has died takes up one that nobody has.
    seats.filter((s) => s.claim?.kind === 'gamepad' && !s.pads.length).forEach((s, i) => { const x = spare[rest.length + i]; if (x) s.pads = [x] })
    // Alone at the keyboard, someone has all of it.
    const keyed = seats.filter((s) => s.keys); if (keyed.length < 2) (keyed[0] ?? seats[0]).keys = 'keys'
    const mouse = seats.findIndex((s) => s.keys === 'keys' || s.keys === 'left'), touch = seats.findIndex((s) => s.touch === 1), second = seats.findIndex((s) => s.touch === 2)
    this.mousePlayer = people[Math.max(0, mouse)]; this.seat(this.mousePlayer).mouse = true; this.touchers[0] = people[Math.max(0, touch)]; this.touchers[1] = people[second]
    seats.forEach((s, i) => { this.heard(people[i], s.claim?.kind ?? (s.pads.length && !s.keys ? 'gamepad' : s.kind === 'gamepad' && !s.pads.length ? 'keyboard' : s.kind)) })
  }
  /** Someone used a device: prompts and touch buttons follow. */
  heard(p: Player | undefined, kind: InputDevice) {
    if (!p) return
    const s = this.seat(p); if (s.kind === kind) return
    s.kind = kind; if (!this.inputs.source && !p.bot) p.device = kind
    this.relabel(); this.g.emit('device', p)
  }
  relabel(words = false) { if (words) for (const x of [this.touch, this.touch2]) x.reword(); if (this.g.player) refresh(this) }
  /** When a button or a finger went down or up, in milliseconds: as the browser saw it, not when a busy page heard of it. Where a tool holds the time that of the game counts, for two of its steps may last a second there. */
  when(e?: Event): number { return this.g.tool.hold ? (globalThis as any).__geco.played * 1000 : e?.timeStamp || performance.now() }
  /** Keys in the hand of someone who has not used the mouse for a while: show them the key, not the mouse button. */
  get mouseIdle() { return this.keys.started && performance.now() - this.keys.movedAt > 60000 }
  /** The controller a player used last. */
  padOf(p: Player): Pad | undefined { let best: Pad | undefined; for (const x of this.seat(p).pads) if (!best || x.usedAt > best.usedAt) best = x; return best ?? (this.people().length <= 1 ? this.pads.connected[0] : undefined) }
  /** Whose signs stand for its buttons: those the player chose, or its own. */
  signs(pad?: Pad): PadFamily { const { signs } = this.inputs.settings; return signs === 'auto' ? pad?.family ?? 'xbox' : signs }
  ownerOf(pad: Pad) { return this.people().find((p) => this.seat(p).pads.includes(pad)) }
  /** Is no action on this controller button? */
  freePad(b: PadButton) { return !this.inputs.actions.some((a) => a.pads.includes(b)) }
  /** Is there nothing here to play with but fingers? */ get single() { return this.first === 'touch' && !this.pads.connected.length }
  /** Can people here play with their fingers? */ get touchable() { return this.first === 'touch' || navigator.maxTouchPoints > 0 }
  controller(id: string): Controller {
    const n = +id.slice(4), name = id === 'keys' ? t`Keyboard` /* what somebody plays with */ : id === 'keys:left' ? t`Keyboard, W A S D` : id === 'keys:right' ? t`Keyboard, arrow keys` : id === 'touch' ? t`Touch` /* what somebody plays with: the screen */ : id === 'touch:2' ? t`Touch, second half` : t`Controller ${n + 1}` /* what somebody plays with */
    return { id, name, kind: id.startsWith('keys') ? 'keyboard' : id.startsWith('touch') ? 'touch' : 'gamepad', toString: () => name }
  }
  /** Gives a device to a player: the one named, or the first person without one of their own, or a computer player's place, or a new one. */
  join(c: Controller, p?: Player): Player | undefined {
    const g = this.g, taken = this.people().find((x) => this.seat(x).claim?.id === c.id); if (taken && (!p || p === taken)) return taken
    if (taken) this.seat(taken).claim = undefined
    p ??= this.people().find((x) => !this.seat(x).claim) ?? g.players.find((x) => x.local && x.bot)
    if (!p) { if (g.players.length >= this.inputs.most) return; this.inputs.setPlayers(g.players.length + 1); p = g.players[g.players.length - 1] }
    p.bot = false; p.think = undefined; p.device = c.kind; this.seat(p).claim = c; this.sum = -1; this.deal(); this.heard(p, c.kind); return p
  }
  leave(p: Player) {
    const n = this.g.players.length; this.seat(p).claim = undefined; this.sum = -1
    if (this.inputs.fills && this.people().length > this.inputs.least) { p.bot = true; p.device = 'bot' } else if (p.index === n - 1 && n > this.inputs.least) this.inputs.setPlayers(n - 1)
    this.deal()
  }
  joining(fn: (c: Controller) => void) { this.joiners.push(fn); this.heed(); return () => { const i = this.joiners.indexOf(fn); if (i >= 0) { this.joiners.splice(i, 1); this.heed() } } }
  private offer(id: string) {
    if (!this.joiners.length || this.people().some((p) => this.seat(p).claim?.id === id)) return false
    const c = this.controller(id); for (const f of [...this.joiners]) guard('g.inputs.joining()', () => f(c)); return true
  }

  // ---- is it being played? ----
  /** True while the game itself gets this player's input: not in a menu, on the title or paused. */
  playing(p?: Player) {
    const g = this.g; if (g.paused || (g as any).demo || g.attract?.now || !g.sceneName || this.waiting || this.menus.holds(p)) return false
    return g.sceneName !== 'title' || !!g.config.scenes?.title
  }
  /** Somebody asks for a pause. Where the game has menus of its own it hears of every press, also while it has stopped itself. */
  wantPause(p: Player | undefined = this.mousePlayer ?? this.g.player, why?: string) { this.drop(); if (this.engineMenus ? this.playing() && !this.g.over : !this.menus.holds(p)) guard('g.pause()', () => (this.g.pause as ((p?: Player, why?: string) => void) | undefined)?.(p, why)) }
  /** The buttons are taken away from whoever was setting a mark: letting go like that does not mean go. */
  drop() { for (const s of this.list.values()) if (s.aims) s.off = true }
  /** While somebody sets a mark a click says go, the right mouse button and Escape never mind, and nothing else; so do the bottom button of a controller and the one beside it. Whatever holds the mark keeps its own meaning. */
  private said(p: Player, b: string, pad?: Pad): boolean {
    const s = this.seat(p), A = s.aims; if (!A || A.winds) return false; const own = this.inputs.actions.find((a) => a.name === A.own), mine: string[] = own ? pad ? own.pads : [...own.keys, ...own.left, ...own.right] : []; if (mine.includes(b)) return false
    let go = b === 'mouse0' || A.stays && /^(Enter|NumpadEnter|Space)$/.test(b), off = b === 'mouse2' || b === 'Escape'
    if (pad) { const [ok, back] = this.signs(pad) === 'nintendo' ? ['b', 'a'] : ['a', 'b']; go = b === ok && !mine.includes(back); off = b === back || b === ok && !go }
    if (off) s.off = true; else if (go) s.go = true; return go || off
  }
  /** Should the browser hold the mouse, because moving it looks around? */
  wantsMouse() { const p = this.mousePlayer; return !!p && !this.apart && !this.inputs.usesPointer && !this.g.over && this.playing(p) && !this.menus.beside(p) && this.view.turns(p) && this.seat(p).kind === 'keyboard' }
  /** When play begins or goes on: forget what was pressed in the menu, and hold the mouse again. */
  private watch() {
    const now = this.playing(); if (now === this.was) return
    this.was = now; if (!now) return
    this.settle(); this.fresh = true; if (!this.trapped) this.trap()
  }
  /** Menus and lobbies end with their scene. */
  clear() { this.forget(); this.joiners.length = 0; this.menus.clear(); this.touch.reset(); this.touch2.reset(); this.extras.clear() }
  /** p: only what is in the hands of this one, and the others go on. */
  settle(p?: Player) {
    const s = p && this.people().length > 1 ? this.seat(p) : undefined, { keys, touch, touch2 } = this; this.pads.settle(s?.pads)
    if (!s) keys.on.settle(); else if (s.keys || s.mouse) keys.on.settle((c) => /^(mouse|wheel)/.test(c) ? s.mouse : s.keys === 'keys' || s.keys === (onRight(c) ? 'right' : 'left'))
    if (!s || s.touch === 1) touch.on.settle(); if (!s || s.touch === 2) touch2.on.settle(); for (const x of s ? [s] : this.list.values()) { x.point.clear(); x.clicks.settle() }
  }

  // ---- what devices report ----
  /** A key or mouse button changed. 'taken' means nothing else on the page should see it, true that the game uses it. */
  key(code: string, down: boolean, repeat: boolean, shift: boolean): 'taken' | boolean {
    const mouse = code.startsWith('mouse') || code.startsWith('wheel'), aside = down && !this.waiting && this.menus.beside(this.mousePlayer) ? BESIDE[code] : undefined
    if (aside) { if (!repeat || WAYS.includes(aside)) this.menus.send(aside, this.mousePlayer, this.controller('keys'), repeat); return 'taken' }
    if (!repeat) this.keys.on.set(code, down)
    if (!down) return this.playing() && this.bound.has(code)
    if (this.waiting) { if (!repeat && (this.waiting.slot === 'key' || code === 'Escape')) this.caught(code === 'Escape' ? null : code); return 'taken' }
    const people = this.people(), half = onRight(code) ? 'right' : 'left', p = (people.length > 1 && !mouse && people.find((x) => this.seat(x).keys === half)) || this.mousePlayer || people[0]
    if (!repeat && !mouse && this.joiners.length) {
      // One person at the keyboard has all of it, so none of their keys brings in somebody else; J (or 2) does, on the half they do not use.
      const typing = people.map((x) => this.seat(x)).filter((x) => x.claim?.id.startsWith('keys')), one = typing.length === 1 ? typing[0] : undefined
      if (one && (code === 'KeyJ' || code === 'Digit2') && !this.inputs.actions.some((a) => a.keys.includes(code))) { const own = one.claim!.id === 'keys' ? this.last : one.claim!.id.slice(5); if (one.claim!.id === 'keys') one.claim = this.controller(`keys:${own}`); if (this.offer(`keys:${own === 'left' ? 'right' : 'left'}`)) return 'taken' }
      if (!typing.length && LETS_IN[half].includes(code) && this.offer(`keys:${half}`)) return 'taken'
    }
    if (!mouse) this.last = half
    if (!repeat && !mouse && !NOT_PLAYING.test(code)) this.heard(p, 'keyboard')
    if (this.menus.holds(p)) {
      const say = code === 'Tab' && shift ? 'prev' : KEY_MENU[code]; if (mouse || !say) return false
      if (!repeat || WAYS.includes(say)) this.menus.send(say, p, this.controller(`keys:${half}`), repeat)
      return 'taken'
    }
    if (p && !repeat && this.playing(p) && this.said(p, code)) { this.keys.on.hush(code); return 'taken' }
    const asks = !repeat && (code === 'Escape' || code === 'KeyP') && !this.bound.has(code); if (asks && !this.engineMenus) { this.wantPause(p); return false } // and the page hears the key as well
    if (!this.playing(p)) return false
    if (asks) { this.wantPause(p); return 'taken' }
    if (p && !repeat && this.view.puts(p, code)) return true
    return this.bound.has(code)
  }
  /** A controller button changed. */
  pad(pad: Pad, name: PadButton | 'start', down: boolean) {
    if (down) { pad.usedAt = performance.now(); this.stir?.() } if (this.g.attract?.now) return
    if (this.waiting) { if (down && (this.waiting.slot === 'pad' || name === 'start')) this.caught(name === 'start' ? null : name); return }
    if (name === 'start' && down && pad.v[PAD.select] > 0.5 && hubSettings()) return // in 52in1 both together open its bar
    this.deal(); const p = this.ownerOf(pad), dir = isWay(PAD[name])
    if ((dir || name === 'start' || name === 'select') && this.menus.beside(p)) { pad.mute[PAD[name]] = down; if (down) this.heard(p, 'gamepad'); if (down && !dir) this.menus.send(name === 'start' ? 'start' : 'ok', p, this.controller(`pad:${pad.index}`)); return }
    if (down && !dir && this.offer(`pad:${pad.index}`)) return
    // On Nintendo controllers the button marked A is on the right, and that is the one people choose with.
    const nav = PAD_MENU[this.signs(pad) === 'nintendo' && (name === 'a' || name === 'b') ? (name === 'a' ? 'b' : 'a') : name]
    if (!p) { if (down && nav && this.menus.open) this.menus.send(nav, p, this.controller(`pad:${pad.index}`)); return }
    if (down) this.heard(p, 'gamepad')
    if (name === 'start' && !this.engineMenus && !this.menus.holds(p)) { if (down) this.wantPause(p); return }
    if (!this.playing(p)) { if (down && nav) this.menus.send(nav, p, this.controller(`pad:${pad.index}`)); return }
    if (name === 'start') { if (down) this.wantPause(p); return }
    if (down && this.said(p, name, pad)) { pad.mute[PAD[name]] = true; return }
    if (down && name === 'r3') this.view.puts(p, name)
    if (this.inputs.usesPointer) { if (name === 'a' && !(down && this.inputs.stepping)) this.view.cursorPress(p, down); else if (name === 'b' && down && this.freePad('b')) this.seat(p).point.alt() }
  }
  padMoved(pad: Pad) { pad.usedAt = performance.now(); this.stir?.(); const p = this.ownerOf(pad); if (p) this.heard(p, 'gamepad') }
  padCame(_pad: Pad) { this.g.emit('controller', true) }
  padGone(pad: Pad) { const p = this.people().find((x) => this.seat(x).pads.includes(pad)); this.g.emit('controller', false, p); if (p && this.seat(p).kind === 'gamepad') this.wantPause(p, 'gone') }
  /** Moves through menus with a stick or direction pad: once at a push, then again and again while it is held. */
  private padMenus(now: number) {
    for (const pad of this.pads.connected) {
      const p = this.ownerOf(pad); let h = this.held.get(pad); if (!h) this.held.set(pad, h = { dir: '', at: 0 })
      // A stick still pushed from the game does not move the menu that just opened.
      const aside = this.menus.beside(p); if (!aside && (p ? this.playing(p) || !!this.g.attract?.now : !this.menus.open)) { h.dir = 'stale'; continue }
      const v = pad.v, x = v[PAD.right] - v[PAD.left] || (aside ? 0 : pad.left.x), y = v[PAD.up] - v[PAD.down] || (aside ? 0 : pad.left.y), push = Math.max(Math.abs(x), Math.abs(y))
      const dir = push < (h.dir ? 0.35 : 0.55) ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down'
      if (h.dir === 'stale' && dir) continue
      const again = dir === h.dir; if (!again) { h.dir = dir; h.at = now + 380 } else if (!dir || now < h.at) continue; else h.at = now + 110
      if (dir) this.menus.send(dir, p, this.controller(`pad:${pad.index}`), again)
    }
  }

  // ---- changing buttons ----
  /** Waits for the next key or button. Null when it was cancelled. */
  listen(slot: 'key' | 'pad'): Promise<string | null> {
    if (slot !== 'key' && slot !== 'pad') fail(`g.inputs.rebind(…, '${slot}'): there is no such slot.`, "Use 'key' or 'pad'.")
    this.waiting?.done(null); return new Promise((done) => { this.waiting = { slot, done } })
  }
  /** @internal The screen that asked for a key has gone: nobody waits for one any more. */ forget() { if (this.waiting) this.caught(null) }
  private caught(b: string | null) { const w = this.waiting; this.waiting = null; this.settle(); w?.done(b) }

  // ---- every step ----
  /** @internal once per step, before anyone's frame is filled */
  begin() {
    this.deal(); if (!this.polled) { this.polled = true; if (this.ears.on) this.pads.poll() }
    this.watch(); this.keys.on.step(); this.touch.on.step(); this.touch2.on.step(); for (const s of this.list.values()) s.clicks.step(); this.view.flush()
  }
  /** When the film under way began, or 0. */ private film = 0
  /** @internal fills one player's frame for this step */
  sample(p: Player, v: DataView) {
    const s = this.seat(p), m = this.mix.clear(), acts = this.inputs.actions, cam = p.camera
    if (this.playing(p)) { s.stands(p.entity); if (s.keys) this.keys.read(m, s.keys); for (const pad of s.pads) this.pads.step(m, pad, s.low); if (s.touch) (s.touch === 2 ? this.touch2 : this.touch).read(m); for (let i = 0; i < acts.length; i++) if (s.clicks.is(acts[i].name)) m.press(i) }
    // Keys know only all or nothing. With the one for walking held he sets out on tiptoe and walks within a second; whoever taps goes on on his toes, and whoever ran walks at once.
    if (cam?.mode === 'third') cam.meant(m)
    const slow = this.inputs.slow, goes = m.x !== 0 || m.y !== 0; if (slow >= 0) { const on = goes && m.v[slow] > 0.5; s.gone = !goes ? 0 : on ? Math.min(1, s.gone + STEP / 0.9) : 1; if (on) { const k = 0.16 + 0.34 * s.gone; m.x *= k; m.y *= k } }
    let bits = 0, n = 0
    for (let i = 0; i < acts.length; i++) { const x = m.v[i], a = acts[i]; if (x > (a.analog ? 0.08 : 0.5)) bits |= 1 << i; if (a.analog && n < 4) v.setUint8(4 + n++, Math.round(clamp(x) * 255)) }
    v.setUint32(0, bits >>> 0, true); v.setInt8(8, Math.round(clamp(m.x, -1, 1) * 127)); v.setInt8(9, Math.round(clamp(m.y, -1, 1) * 127))
    v.setUint16(10, Math.round((wrapAngle(cam.yaw) / Math.PI * 0.5 + 0.5) * 65535), true); v.setInt16(12, Math.round(clamp(cam.pitch, -3.2, 3.2) * 10000), true)
    v.setUint8(14, KINDS.indexOf(s.kind) + 1 << 5); this.view.sample(p, s, v)
    // In a film any key, click or controller button counts, also one the game has no use for: held, it skips. Not what was held already when it began, such as the key that walked into it.
    if (!(this.g as any).filming) this.film = 0; else if (!this.film) this.film = performance.now()
    if (this.film && this.playing(p) && ((p === this.mousePlayer && this.keys.on.since(this.film)) || s.pads.some((x) => x.v.some((k, i) => k > 0.5 && !x.mute[i] && x.downAt[i] > this.film)))) v.setUint8(14, v.getUint8(14) | 2)
  }
  /** @internal once per drawn frame */
  frame(dt: number) {
    const now = performance.now(); if (++this.boxAge > 90) this.measure()
    this.deal(); if (!this.polled && this.ears.on) this.pads.poll(); this.polled = false
    this.watch(); this.padMenus(now); this.view.frame(dt); this.touch.frame(); this.touch2.frame(); this.keys.frame(dt)
    if (this.fresh && this.was) { this.fresh = false; if (this.wantsMouse() && (navigator as any).userActivation?.isActive) this.keys.lock() }
    this.extras.frame(dt); this.stayAwake()
  }
  rectOf(p: Player): [number, number, number, number] { const r = this.g.render.rects(); return r[Math.min(p.view, r.length - 1)] }
  /** Screens go dark when nobody touches the computer; playing with a controller does not count as touching it. */
  private stayAwake() {
    const p = this.g.player, on = this.was && !!p && this.kind(p) === 'gamepad'; if (on === !!this.lamp || Object.keys(this.g.tool).length) return
    if (!on) { this.lamp?.release?.(); this.lamp = null; return }
    this.lamp = {}; (navigator as any).wakeLock?.request('screen').then((l: any) => { this.lamp = l }).catch(() => { /* not allowed: nothing lost */ })
  }
  /** Shakes the controller or the phone of a player at this machine. */
  rumble(p: Player, low: number, seconds: number, high = low * 1.2) {
    const k = this.inputs.settings.rumble; if (!p.local || p.bot || this.g.attract?.now || k <= 0 || !(low > 0 || high > 0)) return
    const kind = this.kind(p), pad = this.padOf(p)
    if (kind === 'gamepad' && pad) this.pads.rumble(pad, clamp(low) * k, clamp(high) * k, seconds)
    // Phones cannot shake softly, only briefly.
    else if (kind === 'touch') try { navigator.vibrate?.(Math.round(clamp(seconds * 1000 * (0.35 + Math.max(low, high * 0.7) * 0.65), 8, 400))) } catch { /* not allowed yet */ }
  }
  /** Can what this player holds shake? */
  shakes(p: Player) { const kind = this.kind(p); return p.local && !p.bot && this.inputs.settings.rumble > 0 && (kind === 'gamepad' ? !!this.padOf(p)?.shakes : kind === 'touch' && typeof navigator.vibrate === 'function') }
}
