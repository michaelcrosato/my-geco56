import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import type { Gate } from '../physics/gates'
import type { CameraRig } from '../render/camera'
import { check, fail, suggest, warn } from '../core/errors'
import { clamp, toVec, wrapAngle, type Place } from '../core/math'
import { resolveActions, type Action, type ActionOptions, type Bindings, type PadButton } from './actions'
import { Devices, KINDS, type Controller } from './devices'
import type { MenuFn } from './menu'
import type { TouchButtonOptions } from './touch'
import { bindingHtml, glyph, help, type HelpRow } from './glyphs'
import type { PadFamily } from './gamepad'
import { PadExtras } from './pads'
import { hubSettings } from '../core/hub'
import { t } from '../ui/lines'

const _up = new Vector3(0, 1, 0)
export type { ActionOptions, PadButton, Controller, HelpRow, TouchButtonOptions }
export type { MenuKey } from './menu'
export type { Finger, PadParts, PadSoundOptions, TriggerOptions } from './pads'
export { PadExtras } from './pads'
export type InputDevice = 'keyboard' | 'gamepad' | 'touch' | 'bot' | 'online'
export interface ControlsOptions {
  /** Set false if the game has no moving about: no stick on touch, and W A S D are free. 'sideways': only left and right, so touch gets a two-way pad and hints show A D. A 'side' camera does the last by itself. */
  move?: boolean | 'sideways'
  /** Set false if the player neither turns the view nor aims. */
  look?: boolean
  /** Point, tap, drag and pinch at things instead of steering: strategy, puzzles, board games. */
  pointer?: boolean
  /** All that a character does by itself, in one word: jump, roll and dive, crouch, use (interact), sprint and, for keys, walk, each where a thumb or a finger finds it; a sprint goes as far as the trigger is pulled. aim, fire and attack keep their usual places beside it. An entry of the same name changes one of them, false leaves it out. An object in place of true is an action of your own by that name. */
  hero?: boolean | ActionOptions
  /** What g.bag needs: opening it, the next and the last slot of its bar, and using what is in the hand (inventory, next, prev, item). */
  bag?: boolean | ActionOptions
  /** What g.placing needs: setting a thing down, turning it, taking the last one back, putting it away (item, rotate, undo, cancel). */
  placing?: boolean | ActionOptions
  /** Beside stick and keys, a tap or click on the ground sends the hero there, round what stands in the way; on something usable it goes and uses it, on a foe it goes and attacks, if the game has attack. The stick takes over at once. For views from above or from the side; in third person for fingers only. The left mouse button then belongs to this. */
  tapToWalk?: boolean
  [action: string]: boolean | string | ActionOptions | undefined
}
export interface PlayersOptions {
  /** Fewest players to start with. Default 1. */
  min?: number
  /** Most players. Default 1. */
  max?: number
  /** Fills the places up to max with computer players. Your game says what they do with player.think. */
  bots?: boolean
  /** Several players on one display each get their own part of it. */
  split?: boolean
  /** Lets people play over the internet in private rooms. */
  online?: boolean
}
declare module '../game' {
  interface GameConfig {
    /** What the player can do: ['jump', 'attack'], or { jump: true }. Names such as jump, attack, fire, dash need no more; hero is all of getting about. false: the game reads its devices itself, and the engine listens only while a screen of its own is open. */
    controls?: ControlsOptions | string[] | false
    /** One player if left out. */
    players?: number | PlayersOptions
  }
  interface Game {
    /** Everyone playing, people and computer players. */
    players: Player[]
    /** The person at this device (the first one, if several share it). */
    readonly player: Player
    /** Short for g.player.input. */
    readonly input: Input
    /** The input system: actions, devices, menus, settings, help. */
    inputs: Inputs
    /** A small picture of the key, button or gesture for an action, as HTML, for the device in the player's hands: `${g.glyph('jump')} to jump`. It changes by itself when they pick up another device. Also: 'move', 'look', 'pause', 'ok', 'back', 'tap', 'zoom'. */
    glyph(action: string, player?: Player): string
  }
}

/**
 * Bytes of one player's input for one step. The same bytes drive people, bots, tests, replays and online play.
 *
 *   0 actions, one bit each (u32)      14 flags: 1 pointer active, 2 down, 4 pressed, 8 released, 16 tap;   22 entity it is over (u16)
 *   4 four analog actions (u8)            the top three bits are the device + 1, or 0 for no change         24 where it meets the world (3 × f32)
 *   8 move x, y (i8 / 127)             15 zoom (i8 / 40)                                                    36 two fingers turning (i8 / 100)
 *  10 yaw (u16 for a whole turn)       16 pointer x, y (u16)                                                37 flags: 1 second click, 2 first person, 4 third person,
 *  12 pitch (i16 / 10000)              20 drag x, y (i8 / 500)                                                 8 the pointer sets a mark, 16 go, 32 never mind, 64 and 128 see turns
 *                                                                                                          38 look x, y (i8 / 200)
 *                                                                                                          40 flags: 1 a script gave the way
 */
export const FRAME_BYTES = 41
/** All that rules may know of a camera besides yaw and pitch, so that it is the same on every machine: bits 2 and 3 of byte 37. */
const VIEWS = ['', 'first', 'third', 'free']

export interface InputSetOptions {
  /** The stick: x to the right, y forward, each -1..1. */
  move?: [number, number]
  /** Direction to walk in the world, whatever the camera does. null stands still. */
  dir?: { x: number; z: number } | null
  /** Where to look, in radians. 0 looks along +Z. */
  yaw?: number
  /** Up or down, in radians: + looks down. */
  pitch?: number
  /** Actions held down until you set hold again: ['sprint', 'fire']. */
  hold?: string[]
  /** Actions pressed for one step: ['jump']. */
  press?: string[]
  /** What the pointer is on: an entity or a place. null: on nothing any more. */
  point?: Place | null
  /** Taps there: pressed on this step, let go on the next. */
  tap?: boolean
  /** Holds the pointer down, for dragging. */
  down?: boolean
}
export interface InputMenuOptions {
  /** Arrows and sticks choose among the buttons in this element, and OK presses the one that is lit. */
  inside?: HTMLElement
  /** Only this player is in the menu; the others play on. */
  player?: Player
}
interface Forced { move?: [number, number]; dir?: Vector3; yaw?: number; pitch?: number; hold: Set<string>; press: Set<string>; point?: Vector3; over?: Entity; down: boolean; /** Steps of a tap still to come. */ tap: number }
/** What one player is pressing. Read it in update code; it changes once per step. */
export class Input {
  /** The move stick: x to the right, y forward, each -1..1. In a pointer game, reading it says that your code steps through things with it: stick and arrows then move no cursor. */
  readonly move: { x: number; y: number }
  /** The move stick turned by this player's camera: the direction to walk in the world. Length 0..1. */
  readonly dir = new Vector3()
  /** Where this player's camera looks, in radians. */
  yaw = 0; pitch = 0
  /** How far the view turned on this step, in radians: x right, y down. For cameras of your own; the engine's cameras turn by themselves. */
  readonly look = { x: 0, y: 0 }
  /**
   * Mouse, finger, or a controller's cursor. x and y are 0..1 across the screen, ground is where it meets the world, over is the entity there.
   * tap is true on the step of a click or short touch, alt on a right click or long touch; dragX and dragY are this step's drag as part of the screen, zoom is in wheel steps (+ is closer), turn is two fingers turning, in radians.
   * In third and first person it is the centre of the screen. Seen from above it is where the player aims, and active says whether they do.
   * Set taken to true while your game uses a drag itself, so that the camera stays still.
   */
  readonly pointer = ((me: Input) => ({
    x: 0.5, y: 0.5, get ground() { me.asks(); return me._at }, get over() { me.asks(); return me._on }, set over(e: Entity | undefined) { me._on = e }, active: false, taken: false,
    down: false, pressed: false, released: false, tap: false, alt: false, dragX: 0, dragY: 0, zoom: 0, turn: 0,
  }))(this)
  /** @internal Where that is, and what is there. */ readonly _at = new Vector3(); _on?: Entity
  /** @internal Has anybody asked for one of the two so far? Before that nobody looks for what the middle of the picture is on: most games in which one looks over a shoulder never want to know. */ _aims = false
  private asks() { if (this._aims) return; this._aims = true; const { player: p } = this; if (p.local && !p.bot && !this.g.net?.session?.on /* there it has come with the step, the same for all */) this.g.inputs.devices.view.seek(p) }
  /** @internal */ _now = 0; _was = 0; _values = [0, 0, 0, 0]; _since: number[] = []; _last: number[] = []; _alt = false
  /** @internal */ forced: Forced | null = null
  /** @internal The way of this step was given in the world, by a script or a computer player, and not by somebody who looks at a picture: set({ dir }). */ blind = false
  constructor(readonly g: Game, readonly player: Player) {
    const inputs = g.inputs, read = () => { inputs.readAt = g.clock.tick }; let x = 0, y = 0
    this.move = inputs.usesPointer && !inputs.usesMove ? { get x() { read(); return x }, set x(v) { x = v }, get y() { read(); return y }, set y(v) { y = v } } : { x, y }
  }
  /** @internal actions the game itself has asked about */ readonly _asked = new Set<string>(); /** @internal the engine is asking */ _own = false
  private bit(name: string, where: string) {
    if (!this._own && where !== 'released' && where !== 'set') this._asked.add(name) // whoever presses one does not ask for it
    const i = this.g.inputs.index.get(name); if (i !== undefined) return i
    fail(`input.${where}('${name}'): the game has no action called "${name}".`, `${suggest(name, this.g.inputs.index.keys())} Add it in game({ controls: { ${name}: true } }).`)
  }
  /** Held now? */
  down(action: string) { return (this._now >>> this.bit(action, 'down') & 1) === 1 }
  /** @internal Any button at all on this step? Whoever wants to go on presses what they like: that makes none of them a button of the game's. */
  _any(but?: { has(name: string): boolean }) { const on = this._now & ~this._was; if (on) for (const [name, i] of this.g.inputs.index) if (on >>> i & 1 && !but?.has(name)) return true; return false }
  /** @internal down(), asked by the engine: that makes it no button of the game's. */
  _does(action: string) { const was = this._own; this._own = true; try { return this.down(action) } finally { this._own = was } }
  /** Pressed on this step? With within, also true if it was pressed up to that many seconds ago and not used yet: good for jumps pressed a little early. */
  pressed(action: string, within = 0) {
    const i = this.bit(action, 'pressed'); if (!within) return ((this._now & ~this._was) >>> i & 1) === 1
    if (this.g.time - (this._last[i] ?? -1e9) > within) return false
    this._last[i] = -1e9; return true
  }
  /** @internal The time at which it was pressed last, if nobody has used that up: a body lets a press wait until its move lets it in. */
  _when(action: string) { return this._last[this.bit(action, 'when')] ?? -1e9 }
  /** Let go on this step? */
  released(action: string) { return ((~this._now & this._was) >>> this.bit(action, 'released') & 1) === 1 }
  /** Seconds it has been held, 0 if it is not. */
  held(action: string) { const i = this.bit(action, 'held'); return this._now >>> i & 1 ? this.g.time - (this._since[i] ?? this.g.time) : 0 }
  /** How far a held action is wound up, 0..1, and on the step on which it is let go how far it was: if (i.released('bump')) g.shove(me, { power: i.charge('bump') }). Full after the seconds given here or as charge in controls, else 0.75. g.abilities does the rest: ring, sound, cooldown. */
  charge(action: string, seconds?: number) { const i = this.bit(action, 'charge'); return (this._now | this._was) >>> i & 1 ? clamp((this.g.time - (this._since[i] ?? this.g.time)) / Math.max(1e-3, seconds ?? this.g.inputs.actions[i].charge)) : 0 }
  /** 0..1 for triggers and sticks used as buttons; 0 or 1 for keys. */
  value(action: string) { const i = this.bit(action, 'value'), a = this.g.inputs.analog.indexOf(action); return a >= 0 && a < 4 && this._values[a] ? this._values[a] : this._now >>> i & 1 }
  /** Shakes the controller, or the phone. */
  rumble(strength = 0.5, seconds = 0.15) { this.g.inputs.devices.rumble(this.player, clamp(strength), seconds) }
  /** Plays the part of the player: for bots and tests. Values stay until you set them again; press and tap last one step. */
  set(o: InputSetOptions) {
    check(o, 'InputSetOptions', 'input.set')
    // Online the computer moves this one on every machine alike, also the hero of somebody who is just running through what they missed. What a button of the game's own presses meanwhile, only this machine would know.
    if (this.player.bot && !this.g._inTick && this.g.net?.session?.on) return
    const f: Forced = this.forced ??= { hold: new Set(), press: new Set(), down: false, tap: 0 }
    if (o.move) { f.move = o.move; f.dir = undefined }
    if (o.dir !== undefined) f.dir = o.dir ? new Vector3(o.dir.x, 0, o.dir.z) : new Vector3()
    if (o.yaw !== undefined) f.yaw = o.yaw
    if (o.pitch !== undefined) f.pitch = o.pitch
    // Whoever looks somewhere sees it: the view of a person at this machine turns along.
    if (this.player.local && !this.player.bot) { const c = this.player.camera; if (c?.mode === 'third' || c?.mode === 'first') { if (o.yaw !== undefined) c.yaw = o.yaw; if (o.pitch !== undefined) c.pitch = o.pitch } }
    if (o.hold) { for (const n of o.hold) this.bit(n, 'set'); f.hold = new Set(o.hold) }
    for (const n of o.press ?? []) { this.bit(n, 'set'); f.press.add(n) }
    if (o.point === null) f.point = f.over = undefined; else if (o.point !== undefined) { f.point = toVec(o.point, f.point, (x, z) => this.g.groundAt(x, z), 'input.set point'); f.over = o.point instanceof Entity ? o.point : undefined }
    if (o.down !== undefined) f.down = o.down
    if (o.tap) f.tap = 2
  }
  /** @internal Holds one action or lets it go, and leaves the others as they are. */
  _thumb(action: string, on: boolean) { const f: Forced = this.forced ??= { hold: new Set(), press: new Set(), down: false, tap: 0 }; if (on) { this.bit(action, 'set'); f.hold.add(action) } else f.hold.delete(action) }
  /** Gives control back to the person. */
  free() { this.forced = null }
  /** @internal How often a portal has turned whoever it moves, up to 3 and from 0 again, and the last times. What this device says goes with that number: online it is still on its way when he goes through, and whatever was said before means the way as it was then. */ turns = 0; private readonly lately: { by: number; x?: Gate }[] = []
  /** @internal Whoever it moves has been turned by so many radians, as in a portal: ahead is still ahead. x: one of its ends lies, so eyes look steeply up or down now, or no longer. */
  _turned(by: number, x?: Gate) {
    const f = this.forced, l = this.lately; this.turns = this.turns + 1 & 3; l.push({ by, x }); if (l.length > 3) l.shift(); if (f?.dir) f.dir.applyAxisAngle(_up, by)
    if (f?.yaw !== undefined) { const at = this.beyond(f.yaw, f.pitch ?? this.pitch, l[l.length - 1]); f.yaw = at[0]; if (f.pitch !== undefined) f.pitch = at[1] } [this.yaw, this.pitch] = this.beyond(this.yaw, this.pitch, l[l.length - 1])
  }
  /** The way somebody looks when he has been turned like that. */
  private beyond(yaw: number, pitch: number, { by, x }: { by: number; x?: Gate }): [number, number] { return x && this.view === 'first' ? x.look(yaw, pitch) : [wrapAngle(yaw + by), pitch] }
  get isForced() { return !!this.forced }
  /** A menu or a conversation has this player's buttons. */ private get inMenu() { return this.player.local && !this.player.bot && this.g.inputs.devices.menus.holds(this.player) }
  /** @internal Did a script press something while a menu was open? That is meant for the menu, as with real buttons. */
  _typed() { const f = this.forced; if (!f?.press.size || !this.inMenu) return false; f.press.clear(); return true }
  /** @internal writes what set() asked for into a frame */
  _force(v: DataView) {
    const f = this.forced, { index } = this.g.inputs; if (!f || this.inMenu) return
    let bits = 0; for (const n of f.hold) bits |= 1 << index.get(n)!; for (const n of f.press) bits |= 1 << index.get(n)!
    f.press.clear(); v.setUint32(0, bits >>> 0, true)
    const { player } = this, rig = player.bot && this.g.net?.session?.on ? player.unseen : player.camera, yaw = f.yaw ?? (rig.mode === 'side' ? rig.yaw : this.yaw), s = Math.sin(yaw), c = Math.cos(yaw), move = f.dir ? [-f.dir.x * c + f.dir.z * s, f.dir.x * s + f.dir.z * c] : f.move
    v.setUint16(10, Math.round((wrapAngle(yaw) / Math.PI * 0.5 + 0.5) * 65535), true); v.setInt16(12, Math.round((f.pitch ?? this.pitch) * 10000), true)
    if (move) for (const i of [0, 1]) v.setInt8(8 + i, Math.round(clamp(move[i], -1, 1) * 127)); if (f.dir && v.byteLength > 40) v.setUint8(40, 1)
    if (!f.point && !f.tap && !f.down) return
    const at = f.point ?? this.pointer.ground, was = this.pointer.down, down = f.down || f.tap === 2, tapped = f.tap === 1; if (f.tap) f.tap--
    v.setUint8(14, (v.getUint8(14) & 0xe0) | 1 | (down ? 2 : 0) | (down && !was ? 4 : 0) | (!down && was ? 8 : 0) | (tapped ? 16 : 0))
    v.setFloat32(24, at.x, true); v.setFloat32(28, at.y, true); v.setFloat32(32, at.z, true); v.setUint16(22, this.g.inputs.refOf(f.over?.alive ? f.over : undefined), true); if (f.point) v.setUint8(37, v.getUint8(37) | 8)
  }
  /** @internal how they see the world, alike on every machine: '' from above or from the side */ view = ''
  /** @internal The way they look. Nothing where they look at whom they play from above or from the side: there it is the body that aims. */
  get sight(): Vector3 | undefined { if (!this.view) return; const { yaw, pitch } = this, c = Math.cos(pitch); return new Vector3(Math.sin(yaw) * c, -Math.sin(pitch), Math.cos(yaw) * c) }
  /** @internal The pointer says where a mark shall stand, or is still what it was before somebody aimed; and: do it now, never mind. Each is told once. See kit/ability. */ _marks = false; _go = false; _off = false; private told = 0
  /** @internal takes in the bytes of this step */
  _apply(v: DataView) {
    const { move, dir, look, pointer: p } = this, now = this.g.time, flags = v.getUint8(14), more = v.getUint8(37), alt = (more & 1) === 1, once = more & ~this.told; this.view = VIEWS[more >> 1 & 3]; this._marks = (more & 8) > 0; this._go = (once & 16) > 0; this._off = (once & 32) > 0; this.blind = v.byteLength > 40 && (v.getUint8(40) & 1) > 0; this.told = more
    this._was = this._now; this._now = v.getUint32(0, true); for (let i = 0; i < 4; i++) this._values[i] = v.getUint8(4 + i) / 255
    const fresh = this._now & ~this._was; for (let i = 0; i < 32; i++) if (fresh >>> i & 1) this._since[i] = this._last[i] = now
    const mx = move.x = v.getInt8(8) / 127, my = move.y = v.getInt8(9) / 127; this.yaw = (v.getUint16(10, true) / 65535 - 0.5) * 2 * Math.PI; this.pitch = v.getInt16(12, true) / 10000; for (let i = this.lately.length - (this.turns - (more >> 6) & 3); i < this.lately.length; i++) if (i >= 0) [this.yaw, this.pitch] = this.beyond(this.yaw, this.pitch, this.lately[i])
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); dir.set(-c * mx + s * my, 0, s * mx + c * my).clampLength(0, 1); look.x = v.getInt8(38) / 200; look.y = v.getInt8(39) / 200
    if (flags >> 5) this.player.device = KINDS[(flags >> 5) - 1]
    p.active = (flags & 1) > 0; p.down = (flags & 2) > 0; p.pressed = (flags & 4) > 0; p.released = (flags & 8) > 0; p.tap = (flags & 16) > 0; p.alt = alt && !this._alt; this._alt = alt
    p.x = v.getUint16(16, true) / 65535; p.y = v.getUint16(18, true) / 65535; p.dragX = v.getInt8(20) / 500; p.dragY = v.getInt8(21) / 500; p.zoom = v.getInt8(15) / 40; p.turn = v.getInt8(36) / 100
    this._at.set(v.getFloat32(24, true), v.getFloat32(28, true), v.getFloat32(32, true)); this._on = this.g.inputs.byRef(v.getUint16(22, true), this._on); if (!p.down && !p.released) p.taken = false
  }
  /** @internal */ _clear() {
    this._now = this._was = 0; this._since = []; this._last = []; this._alt = this._marks = this._go = this._off = this.blind = false; this.told = 0; this.view = ''; this.forced = null; this.yaw = this.pitch = this.turns = this.lately.length = 0; this.move.x = this.move.y = this.look.x = this.look.y = 0; this.dir.set(0, 0, 0)
    Object.assign(this.pointer, { over: undefined, active: false, taken: false, down: false, pressed: false, released: false, tap: false, alt: false, dragX: 0, dragY: 0, zoom: 0, turn: 0 })
  }
}
const COLORS = ['#ff5a4e', '#3f9bff', '#ffc53a', '#49cf73', '#b678ff', '#ff8fd0', '#5fe0e0', '#ff9a3f']
/** Someone who plays: a person on this device, a computer player, or a person online. */
export class Player {
  name: string; color: string
  /** Played from this device. */ local = true
  /** Played by the computer: set think to say how. */ bot = false
  /** What they play with just now. */ device: InputDevice = 'keyboard'
  readonly input: Input
  /** What their controller can do beyond its buttons: light, triggers that push back, motion, a pad for fingers, a speaker. All of it is safe to use on any device. */
  readonly pad: PadExtras
  /** What they control. g.character with control sets this. */ entity?: Entity
  score = 0
  /** Your own values. Kept from scene to scene. */ data: Record<string, any> = {}
  /** Runs at the start of every step for a computer player: look around, then call player.input.set({ … }). */
  think?: (p: Player, dt: number) => void
  /** @internal which screen shows them */ view = 0
  constructor(readonly g: Game, readonly index: number) { this.name = `Player ${index + 1}`; this.color = COLORS[index % COLORS.length]; this.input = new Input(g, this); this.pad = new PadExtras(g, this) }
  private blind?: { of: CameraRig; rig: CameraRig; both?: CameraRig }
  /** Their camera. Whoever has no view on this screen, such as a computer player or somebody online, gets one that nobody looks through. */
  get camera(): CameraRig {
    const { rigs } = this.g.render, here = (p: Player) => p.local && !p.bot, own = rigs[Math.min(this.view, rigs.length - 1)]; if (here(this)) return own
    const lent = this === this.g.player && !this.g.players.some(here); if (lent && !this.g.net?.session?.on) return own; const rig = this.unseen; if (!lent) return rig
    // Whoever comes late builds the scene for a character that the computer still steers. What the rules tell its camera goes to their view, and to the one that nobody looks through, as on all other machines.
    return this.blind!.both ??= new Proxy(own, { get: (_, k: keyof CameraRig) => { const v = own[k] as any; return typeof v === 'function' ? (...a: any[]) => { (rig[k] as any)(...a); return v.apply(own, a) } : v }, set: (_, k, v) => { Object.assign(own, { [k]: v }); Object.assign(rig, { [k]: v }); return true } })
  }
  /** @internal The view that nobody looks through. Online the computer steers by this one: what somebody sees, only their own machine knows. */
  get unseen(): CameraRig {
    const { rigs } = this.g.render; if (this.blind?.of !== rigs[0]) this.blind = { of: rigs[0], rig: new (rigs[0].constructor as new (g: Game) => CameraRig)(this.g) }
    const { rig } = this.blind!; if (!rig.target) rig.mode = rigs[0].mode
    return rig
  }
}

/** The player's own settings for the controls, kept between visits in g.save.$controls. */
export interface ControlSettings {
  /** 1 is normal, 2 turns twice as fast. */ sensitivity: number
  /** Moving up looks down. */ invert: boolean
  /** How strongly controllers shake, 0 to 1. Phones shake above 0. */ rumble: number
  /** Whose signs stand for the buttons of a controller: 'auto' for its own, 'playstation', 'xbox' or 'nintendo'. */ signs: 'auto' | PadFamily
  /** How much turning a DualSense turns the view, or steers when driving: 0 not at all, 1 as far as the hand, up to 3. */ motion: number
  /** A DualSense may light up, and its triggers push back. In 52in1 its own settings say so. */ light: boolean; triggers: boolean
  /** The game may listen how loud it is at the microphone. */ mic: boolean
  /** Thumbs get a little help with aiming. */ assist: boolean
  /** Touch: stick on the right, buttons on the left. */ lefty: boolean
  /** Touch: 0.7 to 1.5 times the normal size. */ touchSize: number
}
const SETTINGS: ControlSettings = { sensitivity: 1, invert: false, rumble: 1, signs: 'auto', motion: 0, light: true, triggers: true, mic: false, assist: true, lefty: false, touchSize: 1 }, SIGNS = ['auto', 'playstation', 'xbox', 'nintendo']

export class Inputs {
  actions: Action[] = []; readonly index = new Map<string, number>(); readonly analog: string[]
  readonly devices: Devices
  readonly usesMove: boolean; readonly usesLook: boolean; readonly usesPointer: boolean; /** @internal */ readonly mayLook: boolean; /** Taps on the ground send the hero there. */ readonly taps: boolean
  /** Moving is only ever left and right. */ readonly level: boolean
  /** Is moving drawn as left and right for this player? */ sideways(p: Player) { return this.level || this.usesMove && p.camera?.mode === 'side' }
  /** The game has something to aim: fire, shoot, throw … */ readonly aimed: boolean
  /** @internal which action makes keys walk, or -1 */ slow = -1
  /** @internal the step on which game code last read the stick */ readAt = -1e9
  /** A pointer game whose code steps from thing to thing with the stick, as g.grid, g.picker and g.wheel do. Otherwise controllers get a cursor. */
  get stepping() { return this.usesPointer && !this.usesMove && this.g.clock.tick - this.readAt < 20 }
  /** Fewest and most players, and whether computer players fill the empty places. */ least = 1; most = 1; fills = false
  /** Read and write these on a settings screen. They take effect at once and are saved. */
  readonly settings = {} as ControlSettings
  /** Set by the online module: gives the bytes for each player for this step. */
  source?: (local: Uint8Array[]) => Uint8Array[]
  /** @internal writes moments finer than a step into the bytes of a player at this machine */ fine?: (p: Player, v: DataView) => void
  private buffers: Uint8Array[] = []; private wanted: Record<string, any>; private firstId = 0
  constructor(readonly g: Game) {
    const c = g.config.controls, o: ControlsOptions = this.wanted = c === false ? { move: false, look: false } : Array.isArray(c) ? Object.fromEntries(c.map((n) => [n, true])) : check(c, 'ControlsOptions', 'game({ controls })') ?? {}
    this.usesPointer = !!o.pointer; this.taps = !!o.tapToWalk; if (this.taps && this.usesPointer) warn('controls: tapToWalk and pointer are both on.', 'With pointer every tap is yours. Leave it out: tapToWalk keeps the stick and walks by tap.'); this.usesMove = !!(o.move ?? !o.pointer); this.level = o.move === 'sideways'; this.usesLook = o.look ?? !o.pointer; this.mayLook = o.look !== false
    // Shaking was once only on or off. Whoever has the hub aim by motion wants it where the engine has to do that itself.
    const tidy = (k: string, v: unknown) => k === 'rumble' && typeof v === 'boolean' ? +v : v, usual = (k: keyof ControlSettings) => k === 'motion' && hubSettings()?.dualsense?.aim ? 1 : SETTINGS[k]
    for (const k of Object.keys(SETTINGS) as (keyof ControlSettings)[]) Object.defineProperty(this.settings, k, {
      enumerable: true, get: () => tidy(k, g.save.$controls?.[k] ?? (k === 'rumble' ? g.save.$rumble : undefined)) ?? usual(k),
      set: (x) => { const v = tidy(k, x); if (typeof v !== typeof SETTINGS[k] || Number.isNaN(v) || k === 'signs' && !SIGNS.includes(v as string)) fail(`g.inputs.settings.${k} was set to ${v}.`, k === 'signs' ? `It is one of: ${SIGNS.join(', ')}.` : `It is a ${typeof SETTINGS[k]}, such as ${SETTINGS[k]}.`); (g.save.$controls ??= {})[k] = v; if (k === 'signs') this.devices.relabel() },
    })
    this.resolve(); this.analog = this.actions.filter((a) => a.analog).map((a) => a.name); this.aimed = this.actions.some((a) => a.aim)
    if (this.actions.length > 32) fail(`The game has ${this.actions.length} actions; 32 is the most.`, 'Combine some: one interact action can do different things in different places.')
    if (this.analog.length > 4) warn(`${this.analog.length} actions are analog, but only the first 4 can be pressed part way: ${this.analog.join(', ')}.`, 'Leave analog out where on or off is enough.')
    this.devices = new Devices(g, this)
  }
  private resolve() {
    const mine: Bindings | undefined = this.g.save.$controls, skills = this.actions.filter((a) => a.skill).map((a) => a.name); this.actions = resolveActions(this.wanted, { move: this.usesMove, pointer: this.usesPointer, taps: this.taps, free: this.g.config.menu === false }, mine); for (const a of this.actions) a.skill = skills.includes(a.name)
    this.actions.forEach((a, i) => this.index.set(a.name, i)); this.slow = this.actions.findIndex((a) => a.slow)
    this.beside = this.actions.map((a) => this.actions.reduce((bits, b, i) => b !== a && [...a.keys, ...a.pads].some((k) => b.keys.includes(k) || b.pads.includes(k as PadButton)) ? bits | 1 << i : bits, 0))
  }
  /** For each action the bits of those that have a button in common with it. */ private beside: number[] = []; private readonly held: number[] = []; private readonly mute: number[] = []
  /** Where a game has two actions on one button and one of them uses what is offered just now, a press does that and nothing else until it is let go: a chest before him is opened, not struck. It is settled here, before the step travels, so every machine hears the same. */
  private first(p: Player, v: DataView) {
    const k = p.index, now = v.getUint32(0, true), fresh = now & ~this.held[k]; this.held[k] = now; const use = p.data.$use as { o?: { action?: string } } | undefined, i = use ? this.index.get(use.o?.action ?? 'interact') ?? -1 : -1
    if (i >= 0 && fresh >>> i & 1) this.mute[k] = this.beside[i]; else if (!(now & this.mute[k])) this.mute[k] = 0; const m = this.mute[k]; if (!m) return
    v.setUint32(0, (now & ~m) >>> 0, true); this.analog.forEach((a, j) => { if (j < 4 && m >>> this.index.get(a)! & 1) v.setUint8(4 + j, 0) })
  }
  /** Changes who plays. Usually the lobby does this. */
  setPlayers(n: number) {
    if (!(n >= 1 && n <= 8)) fail(`g.inputs.setPlayers(${n}) is not possible.`, 'Between 1 and 8 can play.')
    const list = this.g.players; while (list.length > n) list.pop()
    while (list.length < n) list.push(new Player(this.g, list.length))
    this.buffers = list.map(() => new Uint8Array(FRAME_BYTES))
  }

  // ---- for the interface ----
  /** Every control of the game for the device in use, for a How to play screen: [{ action, label, glyph, how }]. glyph is HTML. */
  help(player: Player = this.g.player): HelpRow[] { return help(this.devices, player) }
  /** Where the touch controls are, in page pixels, so that nothing important is drawn under them: [{ x, y, w, h }]. Empty while there are none. g.on('controls', fn) tells when they change. */
  touchRects() { return [...this.devices.touch.rects(), ...this.devices.touch2.rects()] }
  /** Changes how the touch button of an action looks: g.inputs.button('interact', { show: near, label: 'Open' }), g.inputs.button('skill1', { ready: 0.4, count: 3 }). */
  button(action: string, o: TouchButtonOptions) {
    if (!this.index.has(action)) fail(`g.inputs.button('${action}'): the game has no action called "${action}".`, suggest(action, this.index.keys()))
    check(o, 'TouchButtonOptions', `g.inputs.button('${action}')`); this.devices.touch.look(action, o); this.devices.touch2.look(action, o)
  }
  /**
   * Opens a menu for every kind of device. Until you call the function it gives back, the game gets no input and the mouse is free, and fn hears
   * 'up' 'down' 'left' 'right' 'ok' 'back' 'start' 'prev' 'next' 'alt' from keys and controllers, with the player and the device. Mouse and touch use the page as usual.
   * With inside, the buttons in that element are chosen and pressed for you, and fn only hears the rest; g.ui.nav.over does the same and more. With player, only that player is in the menu.
   */
  menu(fn: MenuFn | null, o: InputMenuOptions = {}): () => void {
    const { inside, player } = check(o, 'InputMenuOptions', 'g.inputs.menu'), hear: MenuFn = fn ?? (() => { /* it only keeps the controls */ })
    return inside ? this.g.ui.nav.rest(inside, player, (key, p, id, again) => hear(key, p, this.devices.controller(id), again)) : this.devices.menus.add({ fn: hear, player })
  }
  /** For a lobby: calls fn when someone presses a button on a device nobody has claimed, with { id, kind, name }. One person has the whole keyboard; J lets a second one in on its other half. Give them a place with join(device). Returns a function that stops it. */
  joining(fn: (device: Controller) => void) { return this.devices.joining(fn) }
  /** Gives a device to a player: the one you name, or the first without one of their own, or a new one. Undefined when everyone has a place already. */
  join(device: Controller, player?: Player): Player | undefined { return this.devices.join(device, player) }
  /** Takes a player's device back, so that someone else can have it. */
  leave(player: Player) { this.devices.leave(player) }
  /** The settings worth showing for the device in use: sliders have min, max and step, others choices; the rest are on or off. Read and write g.inputs.settings[id]. */
  options(player: Player = this.g.player): { id: keyof ControlSettings; label: string; min?: number; max?: number; step?: number; choices?: { id: string; label: string }[] }[] {
    const { extras } = this.devices, kind = this.devices.kind(player), look = this.usesLook && this.devices.view.turned, out: ReturnType<Inputs['options']> = [], own = kind === 'gamepad' && !hubSettings() ? player.pad.has : undefined
    if (look) out.push({ id: 'sensitivity', label: t`Look speed`, min: 0.3, max: 3, step: 0.1 }, { id: 'invert', label: t`Invert up and down` })
    if (kind === 'touch' && (this.usesMove || this.actions.some((a) => a.touch))) out.push({ id: 'lefty', label: t`Left-handed` /* switch: the stick of a phone is on the right */ }, { id: 'touchSize', label: t`Button size` /* slider: the round buttons on a phone */, min: 0.7, max: 1.5, step: 0.1 })
    if (kind === 'gamepad') out.push({ id: 'signs', label: t`Button signs` /* whose pictures stand for the buttons of a controller */, choices: [['auto', t`Automatic` /* the pictures of the controller that is there */], ['playstation', 'PlayStation'], ['xbox', 'Xbox'], ['nintendo', 'Nintendo']].map(([id, label]) => ({ id, label })) }, { id: 'rumble', label: t`Vibration` /* how much the controller shakes, or whether the phone does */, min: 0, max: 1, step: 0.1 })
    if (kind === 'touch' && typeof navigator.vibrate === 'function' && (this.usesMove || this.actions.some((a) => a.touch))) out.push({ id: 'rumble', label: t`Vibration` })
    if ((kind === 'touch' || kind === 'gamepad') && this.aimed && look) out.push({ id: 'assist', label: t`Aim help` /* switch: shots find their target more easily */ })
    if (own?.light) out.push({ id: 'light', label: t`Light of the controller` }); if (own?.triggers) out.push({ id: 'triggers', label: t`Triggers push back` /* switch: the lower shoulder buttons of a controller resist the finger */ })
    if (extras.moves(player)) out.push({ id: 'motion', label: !look ? t`Steer by tilting` /* the controller is held at a slant */ : this.devices.drives ? t`Aim and steer by tilting` : t`Aim by tilting` /* the controller is held at a slant */, min: 0, max: 3, step: 0.5 })
    return out
  }
  /** Every action and what it is on now, for a screen to change it: [{ action, label, key, pad }]. key and pad are HTML. */
  bindings() { return this.actions.map((a) => ({ action: a.name, label: a.label, key: bindingHtml(this.devices, a, 'key', this.g.player), pad: bindingHtml(this.devices, a, 'pad', this.g.player) })) }
  /** Waits for the next key ('key', mouse buttons too) or controller button ('pad') and gives it to an action. An action that had it gets the old one in return. Resolves to false when cancelled with Escape or Start. */
  async rebind(action: string, slot: 'key' | 'pad' = 'key'): Promise<boolean> {
    const i = this.index.get(action); if (i === undefined) fail(`g.inputs.rebind('${action}'): the game has no action called "${action}".`, suggest(action, this.index.keys()))
    const got = await this.devices.listen(slot); if (got === null) return false
    const field = slot === 'key' ? 'keys' : 'pads', on = (a: Action): string[] => a[field], a = this.actions[i], other = this.actions.find((x) => x !== a && on(x).includes(got)), mine = (this.g.save.$controls ??= {}), changed: Record<string, string[]> = { ...mine[field], [action]: [got] }
    if (other) { const rest = on(other).filter((x) => x !== got), old = on(a)[0]; changed[other.name] = rest.length || !old || old === got ? rest : [old] }
    mine[field] = changed; this.resolve(); this.devices.bind(); return true
  }
  /** Puts every key and button back as the game made them. */
  resetBindings() { if (this.g.save.$controls) { delete this.g.save.$controls.keys; delete this.g.save.$controls.pads } this.resolve(); this.devices.bind() }

  // ---- steps ----
  /** What a player at this machine does on this step, as bytes. */
  sample(p: Player, into: Uint8Array = new Uint8Array(FRAME_BYTES)): Uint8Array {
    const v = new DataView(into.buffer, into.byteOffset, into.byteLength); into.fill(0)
    if (p.bot) v.setUint8(14, KINDS.indexOf('bot') + 1 << 5); else if (p.local) this.g._apart(() => { this.devices.sample(p, v); this.first(p, v); this.fine?.(p, v) })
    p.input._force(v); const at = p.bot ? 0 : VIEWS.indexOf(p.camera.plays ?? p.camera.mode); v.setUint8(37, v.getUint8(37) & 57 | Math.max(0, at) << 1 | p.input.turns << 6); return into
  }
  /** Plays a player's bytes for this step. */
  apply(p: Player, bytes: Uint8Array) { p.input._apply(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)) }
  /** @internal entities as numbers that mean the same on every machine */
  refOf(e?: Entity) { return e ? (e.id - this.firstId + 1 & 0xffff) || 1 : 0 }
  /** @internal */ byRef(ref: number, last?: Entity) { if (!ref) return; if (last?.alive && this.refOf(last) === ref) return last; for (const e of this.g.entities) if (this.refOf(e) === ref) return e }
  /** @internal */ sceneReady() { this.firstId = this.g.entities.length ? this.g.entities[0].id : 0 }
  /** @internal What a kit presses for a computer player after it has thought: its abilities. */ helps?: (p: Player) => void
  /** @internal */ tick(dt: number) {
    const list = this.g.players; this.devices.begin()
    for (let i = 0; i < list.length; i++) { const p = list[i]; if (p.bot && p.think) { p.think(p, dt); this.helps?.(p) } this.sample(p, this.buffers[i] ??= new Uint8Array(FRAME_BYTES)) }
    const all: Uint8Array[] = this.source ? this.source(this.buffers) : this.buffers
    for (let i = 0; i < list.length; i++) if (all[i]) this.apply(list[i], all[i])
    for (const { input: i, input: { _on: on } } of list) if (i.pointer.tap && on?.alive) on.emit('click', i.player)
  }
}
export const inputPlugin: Plugin = {
  name: 'input', order: -50,
  install(g) {
    const p = g.config.players, o: PlayersOptions = typeof p === 'number' ? { min: 1, max: p } : check(p, 'PlayersOptions', 'game({ players })') ?? {}, most = Math.max(o.max ?? 1, o.min ?? 1)
    if (!(most >= 1 && most <= 8)) fail(`players.max is ${most}.`, 'Between 1 and 8 can play.')
    if (o.split && most > 4) warn(`players.split is on for up to ${most} players.`, 'A display can be divided between 4 at most: set max: 4, or leave split out so that everyone shares one view.')
    g.players = []; const inputs = g.inputs = new Inputs(g); inputs.least = Math.max(1, o.min ?? 1); inputs.most = most; inputs.fills = !!o.bots
    inputs.setPlayers(o.bots ? most : inputs.least); for (const x of g.players) if (x.index >= inputs.least) { x.bot = true; x.device = 'bot' }
    Object.defineProperty(g, 'player', { get: () => g.players.find((x) => x.local && !x.bot) ?? g.players[0], configurable: true })
    Object.defineProperty(g, 'input', { get: () => g.player.input, configurable: true })
    g.glyph = (action, player = g.player) => glyph(inputs.devices, action, player)
    inputs.devices.bind()
    // After the renderer has set the scene up with one view, and before the scene itself runs.
    g.plugins.push({ name: 'views', order: 55, sceneStart() {
      const here = g.players.filter((x) => x.local && !x.bot); g.players.forEach((x) => { x.view = 0 })
      if (o.split && here.length > 1 && g.sceneName !== 'title') { here.slice(0, 4).forEach((x, i) => { x.view = i }); g.render.split(Math.min(4, here.length)) }
    } })
  },
  sceneStart(g) {
    g.inputs.readAt = -1e9; g.on('usable', (p: Player, what: { action: string; label: string; hold?: number; got?: () => number } | null) => { g.inputs.devices.touchOf(p)?.offer(what) })
    const here = g.players.every((p) => p.local); for (const p of g.players) { p.input._clear(); p.entity = undefined; p.think = undefined; p.score = 0; for (const k in p.data) if (k[0] === '$') delete p.data[k] /* notes of the engine, with times and things of the last round */; if (here) p.device = p.bot ? 'bot' : g.inputs.devices.kind(p) }
    g.inputs.devices.settle()
  },
  sceneReady(g) { g.inputs.sceneReady() },
  tick(g, dt) { g.inputs.tick(dt) },
  frame(g, dt) { g.inputs.devices.frame(dt) },
  sceneEnd(g) { g.inputs.devices.clear() },
}
