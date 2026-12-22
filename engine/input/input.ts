import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import type { CameraRig } from '../render/camera'
import { check, fail, suggest } from '../core/errors'
import { clamp, wrapAngle } from '../core/math'
import { resolveActions, type Action, type ActionOptions, type PadButton } from './actions'
import { Devices } from './devices'

export type { ActionOptions, PadButton }
export type Device = 'keyboard' | 'gamepad' | 'touch' | 'remote' | 'bot' | 'online'
export interface ControlsOptions {
  /** Set false if the game has no moving about. */
  move?: boolean
  /** Set false if the player does not turn the view. */
  look?: boolean
  /** Point, tap, drag and pinch at things instead of steering: strategy, puzzles, menus. */
  pointer?: boolean
  [action: string]: boolean | PadButton | ActionOptions | undefined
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
    /** What the player can do. Names such as jump, attack, interact, fire, dash need no more than true: { jump: true }, or a list: ['jump', 'attack']. */
    controls?: ControlsOptions | string[]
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
    /** The input system: actions, devices, recording. */
    inputs: Inputs
  }
}

/** Bytes of one player's input for one step. The same bytes drive people, bots, tests, replays and online play. */
export const FRAME_BYTES = 36

interface Forced { move?: [number, number]; dir?: Vector3; yaw?: number; pitch?: number; hold: Set<string>; press: Map<string, number> }
/** What one player is pressing. Read it in update code; it changes once per step. */
export class Input {
  /** The move stick: x to the right, y forward, each -1..1. */
  readonly move = { x: 0, y: 0 }
  /** The move stick turned by this player's camera: the direction to walk in the world. Length 0..1. */
  readonly dir = new Vector3()
  /** Where this player's camera looks, in radians. */
  yaw = 0; pitch = 0
  /** Mouse, finger or remote pointer. x and y are 0..1 across the screen, ground is where it meets the world. */
  readonly pointer = { x: 0.5, y: 0.5, down: false, pressed: false, released: false, tap: false, dragX: 0, dragY: 0, zoom: 0, ground: new Vector3(), over: undefined as Entity | undefined, active: false }
  /** @internal */ _now = 0; _was = 0; _values = [0, 0, 0, 0]; _since: number[] = []; _last: number[] = []
  private forced: Forced | null = null
  constructor(readonly g: Game, readonly player: Player) {}
  private bit(name: string, where: string) { const i = this.g.inputs.index.get(name); if (i === undefined) fail(`input.${where}('${name}'): the game has no action called "${name}".`, `${suggest(name, this.g.inputs.index.keys())} Add it in game({ controls: { ${name}: true } }).`); return i }
  /** Held now? */
  down(action: string) { return (this._now >>> this.bit(action, 'down') & 1) === 1 }
  /** Pressed on this step? With within, also true if it was pressed up to that many seconds ago and not used yet: good for jumps pressed a little early. */
  pressed(action: string, within = 0) { const i = this.bit(action, 'pressed'); if (!within) return (this._now & ~this._was) >>> i & 1 ? true : false; const at = this._last[i]; if (at !== undefined && this.g.time - at <= within) { this._last[i] = -1e9; return true } return false }
  /** Let go on this step? */
  released(action: string) { return (~this._now & this._was) >>> this.bit(action, 'released') & 1 ? true : false }
  /** Seconds it has been held, 0 if it is not. */
  held(action: string) { const i = this.bit(action, 'held'); return this._now >>> i & 1 ? this.g.time - (this._since[i] ?? this.g.time) : 0 }
  /** 0..1 for triggers and sticks used as buttons; 0 or 1 for keys. */
  value(action: string) { const i = this.bit(action, 'value'), a = this.g.inputs.analog.indexOf(action); return a >= 0 && a < 4 && this._values[a] ? this._values[a] : this._now >>> i & 1 }
  /** Shakes the controller, or the phone. */
  rumble(strength = 0.5, seconds = 0.15) { this.g.inputs.devices.rumble(this.player, clamp(strength), seconds) }
  /** Plays the part of the player: for bots and tests. Values stay until you set them again; press lasts one step. */
  set(o: { move?: [number, number]; dir?: { x: number; z: number } | null; yaw?: number; pitch?: number; hold?: string[]; press?: string[] }) {
    const f: Forced = this.forced ??= { hold: new Set(), press: new Map() }
    if (o.move) f.move = o.move, f.dir = undefined
    if (o.dir !== undefined) f.dir = o.dir ? new Vector3(o.dir.x, 0, o.dir.z) : new Vector3()
    if (o.yaw !== undefined) f.yaw = o.yaw
    if (o.pitch !== undefined) f.pitch = o.pitch
    if (o.hold) { for (const n of o.hold) this.bit(n, 'set'); f.hold = new Set(o.hold) }
    for (const n of o.press ?? []) { this.bit(n, 'set'); f.press.set(n, 1) }
  }
  /** Gives control back to the person. */
  free() { this.forced = null }
  get isForced() { return !!this.forced }
  /** @internal writes what set() asked for into a frame */
  _force(v: DataView) {
    const f = this.forced; if (!f) return; let bits = 0
    for (const n of f.hold) bits |= 1 << this.g.inputs.index.get(n)!; for (const n of f.press.keys()) bits |= 1 << this.g.inputs.index.get(n)!
    f.press.clear(); v.setUint32(0, bits >>> 0, true)
    const yaw = f.yaw ?? this.yaw; v.setUint16(10, Math.round((wrapAngle(yaw) / Math.PI * 0.5 + 0.5) * 65535), true); v.setInt16(12, Math.round((f.pitch ?? this.pitch) * 10000), true)
    if (f.dir) { const s = Math.sin(yaw), c = Math.cos(yaw), x = -f.dir.x * c + f.dir.z * s, y = f.dir.x * s + f.dir.z * c; v.setInt8(8, Math.round(clamp(x, -1, 1) * 127)); v.setInt8(9, Math.round(clamp(y, -1, 1) * 127)) }
    else if (f.move) { v.setInt8(8, Math.round(clamp(f.move[0], -1, 1) * 127)); v.setInt8(9, Math.round(clamp(f.move[1], -1, 1) * 127)) }
  }
  /** @internal */ _apply(v: DataView) {
    this._was = this._now; this._now = v.getUint32(0, true); for (let i = 0; i < 4; i++) this._values[i] = v.getUint8(4 + i) / 255
    this.move.x = v.getInt8(8) / 127; this.move.y = v.getInt8(9) / 127; this.yaw = (v.getUint16(10, true) / 65535 - 0.5) * 2 * Math.PI; this.pitch = v.getInt16(12, true) / 10000
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.dir.set(-c * this.move.x + s * this.move.y, 0, s * this.move.x + c * this.move.y); const l = this.dir.length(); if (l > 1) this.dir.divideScalar(l)
    const p = this.pointer, fl = v.getUint8(14); p.active = !!(fl & 1); p.pressed = !!(fl & 4); p.released = !!(fl & 8); p.tap = !!(fl & 16); p.down = !!(fl & 2); p.zoom = v.getInt8(15) / 40; p.x = v.getUint16(16, true) / 65535; p.y = v.getUint16(18, true) / 65535
    p.dragX = v.getInt8(20) / 500; p.dragY = v.getInt8(21) / 500; p.ground.set(v.getFloat32(24, true), v.getFloat32(28, true), v.getFloat32(32, true)); const id = v.getUint16(22, true); p.over = id ? this.g.entities.find((e) => (e.id & 0xffff) === id) : undefined
    const now = this.g.time, down = this._now & ~this._was; for (let i = 0; down >>> i && i < 32; i++) if (down >>> i & 1) { this._since[i] = now; this._last[i] = now }
  }
  /** @internal */ _clear() { this._now = this._was = 0; this._since = []; this._last = []; this.move.x = this.move.y = 0; this.dir.set(0, 0, 0); this.pointer.down = this.pointer.pressed = this.pointer.released = this.pointer.tap = false; this.forced = null }
}
const COLORS = ['#ff5a4e', '#3f9bff', '#ffc53a', '#49cf73', '#b678ff', '#ff8fd0', '#5fe0e0', '#ff9a3f']
/** Someone who plays: a person on this device, a computer player, or a person online. */
export class Player {
  name: string; color: string
  /** Played from this device. */ local = true
  /** Played by the computer: set think to say how. */ bot = false
  device: Device = 'keyboard'
  readonly input: Input
  /** What they control. g.character with control sets this. */ entity?: Entity
  score = 0
  /** Your own values. Kept from scene to scene. */ data: Record<string, any> = {}
  /** Runs at the start of every step for a computer player: look around, then call player.input.set({ … }). */
  think?: (p: Player, dt: number) => void
  /** @internal which screen shows them */ view = 0
  constructor(readonly g: Game, readonly index: number) { this.name = `Player ${index + 1}`; this.color = COLORS[index % COLORS.length]; this.input = new Input(g, this) }
  private blind?: { of: CameraRig; rig: CameraRig }
  /** Their camera. Whoever has no view on this screen, such as a computer player or somebody online, gets one that nobody looks through. */
  get camera(): CameraRig {
    const { rigs } = this.g.render, here = (p: Player) => p.local && !p.bot
    if (here(this) || this === this.g.player && !this.g.players.some(here)) return rigs[Math.min(this.view, rigs.length - 1)]
    if (this.blind?.of !== rigs[0]) this.blind = { of: rigs[0], rig: new (rigs[0].constructor as new (g: Game) => CameraRig)(this.g) }
    const { rig } = this.blind!; if (!rig.target) rig.mode = rigs[0].mode
    return rig
  }
}

export class Inputs {
  readonly actions: Action[]; readonly index = new Map<string, number>(); readonly analog: string[]
  readonly devices: Devices
  readonly usesMove: boolean; readonly usesLook: boolean; readonly usesPointer: boolean
  /** Set by the online module: gives the bytes for each player for this step. */
  source?: (local: Uint8Array[]) => Uint8Array[]
  private buffers: Uint8Array[] = []
  constructor(readonly g: Game) {
    const c = g.config.controls, o: ControlsOptions = Array.isArray(c) ? Object.fromEntries(c.map((n) => [n, true])) : c ?? {}
    this.usesPointer = !!o.pointer; this.usesMove = o.move ?? !o.pointer; this.usesLook = o.look ?? !o.pointer
    this.actions = resolveActions(o); this.actions.forEach((a, i) => this.index.set(a.name, i)); this.analog = this.actions.filter((a) => a.analog).map((a) => a.name)
    if (this.actions.length > 32) fail(`The game has ${this.actions.length} actions; 32 is the most.`, 'Combine some: one interact action can do different things in different places.')
    this.devices = new Devices(g, this)
  }
  /** Changes who plays. Usually the lobby does this. */
  setPlayers(n: number) {
    const list = this.g.players; while (list.length > n) list.pop()
    while (list.length < n) list.push(new Player(this.g, list.length))
    this.buffers = list.map(() => new Uint8Array(FRAME_BYTES))
  }
  /** @internal */ tick(dt: number) {
    const g = this.g
    g.players.forEach((p, i) => { const b = this.buffers[i] ??= new Uint8Array(FRAME_BYTES); if (p.bot && p.think) p.think(p, dt); b.fill(0); const v = new DataView(b.buffer); if (p.local && !p.bot) this.devices.sample(p, v); p.input._force(v) })
    const all = this.source ? this.source(this.buffers) : this.buffers
    g.players.forEach((p, i) => { const b = all[i]; if (b) p.input._apply(new DataView(b.buffer, b.byteOffset)) })
  }
}
export const inputPlugin: Plugin = {
  name: 'input', order: -50,
  install(g) {
    const p = g.config.players, o: PlayersOptions = typeof p === 'number' ? { min: 1, max: p } : check(p, 'PlayersOptions', 'game({ players })') ?? {}
    if ((o.max ?? 1) > 8) fail(`players.max is ${o.max}.`, 'Up to 8 can play.')
    g.players = []; g.inputs = new Inputs(g); g.inputs.setPlayers(Math.max(1, o.min ?? 1))
    Object.defineProperty(g, 'player', { get: () => g.players.find((x) => x.local && !x.bot) ?? g.players[0], configurable: true })
    Object.defineProperty(g, 'input', { get: () => g.player.input, configurable: true })
  },
  sceneStart(g) { for (const p of g.players) { p.input._clear(); p.entity = undefined; p.think = undefined; p.score = 0 } },
  tick(g, dt) { g.inputs.tick(dt) },
  frame(g, dt) { g.inputs.devices.frame(dt) },
}
