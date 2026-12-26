// What a controller can do beyond its buttons, as player.pad: its light, triggers that push back, how it is turned and held, fingers on its pad, its own speaker, the microphone.
// A DualSense has all of it, others at least shake. What is not there does nothing, quietly, so a game asks no questions first; and a game that asks for nothing still gets the
// light in the colour of its player and triggers that feel like what they do.
import type { RecipeOptions, Sound } from '../audio/audio'
import { check, fail } from '../core/errors'
import { hubSettings, type Axes } from '../core/hub'
import { clamp, toColor, type Tint } from '../core/math'
import type { Game } from '../game'
import type { Row } from '../ui/rows'
import type { Devices, Mix } from './devices'
import { DUALSENSE, hid, HidLink, HubLink, isDualSense, SONY, type Extra, type Finger, type Link, type TriggerOptions } from './dualsense'
import { PAD, type Pad } from './gamepad'
import type { Player } from './input'
import { t } from '../ui/lines'

export type { TriggerOptions, Finger }
export interface PadSoundOptions {
  /** 1 is as loud as that sound should be. */
  volume?: number
  /** 2 is an octave higher and twice as quick, 0.5 an octave lower. */
  pitch?: number
}
type Side = 'left' | 'right'
/** What the controller in somebody's hands has and may use just now. */
export interface PadParts { rumble: boolean; light: boolean; triggers: boolean; tilt: boolean; touch: boolean; speaker: boolean; mic: boolean }
const RAD = Math.PI / 180, STILL: Axes = { x: 0, y: 0, z: 0 }
/** Degrees a second: slower turns move no aim. */ const DEAD = 1.5

/** What a controller can do beyond its buttons: g.player.pad. Every call is safe on every device. */
export class PadExtras {
  /** @internal what the game asked for in this scene */ readonly own: { light?: string } & Partial<Record<Side, TriggerOptions>> = {}
  constructor(private g: Game, readonly player: Player) {}
  private get x() { return this.g.inputs.devices.extras }
  private get link() { return this.x.linkOf(this.player) }
  /** What is there just now, and allowed: { rumble, light, triggers, tilt, touch, speaker, mic }. Nothing needs to be asked before it is used; it is for words such as 'Shout to call the dog'. */
  get has(): PadParts { const l = this.link, may = (x: Extra) => !!l?.may(x); return { rumble: this.g.inputs.devices.shakes(this.player), light: may('light'), triggers: may('triggers'), tilt: may('tilt'), touch: may('touch'), speaker: may('speaker'), mic: this.x.hears } }
  /** The colour of its light, for as long as the scene lasts: an alarm, a team, how much is loaded. null gives it back to the engine, which shows the player's colour and blinks red when little health is left. */
  light(color: Tint | null) { this.own.light = color === null ? undefined : `#${toColor(color).getHexString()}` }
  /** Shakes it: low is the slow, heavy motor, high the quick, fine one, each 0 to 1. Phones only know how long. */
  rumble(low = 0.5, high = low, seconds = 0.15) { if (!(low >= 0 && high >= 0 && seconds >= 0)) fail(`player.pad.rumble(${low}, ${high}, ${seconds}) is not possible.`, 'It takes the heavy motor and the fine one, 0 to 1 each, and seconds: rumble(0.8, 0.3, 0.2).'); this.g.inputs.devices.rumble(this.player, low, seconds, high) }
  /** Makes a trigger push back, until the scene ends: pad.trigger('right', { kind: 'weapon', from: 0.3, to: 0.6, force: 0.8 }). null gives it back to the engine, which knows guns, pedals and bows; { force: 0 } lets it go loose. */
  trigger(side: Side | 'both', o: TriggerOptions | null) {
    if (side !== 'left' && side !== 'right' && side !== 'both') fail(`player.pad.trigger('${side}'): there is no such trigger.`, "Use 'left', 'right' or 'both'.")
    const t = o && check(o, 'TriggerOptions', `player.pad.trigger('${side}')`)
    for (const s of side === 'both' ? ['left', 'right'] as const : [side]) this.own[s] = t ? { ...t } : undefined
  }
  /** How fast it is being turned, in radians a second: x tips its front up (+), y turns it left (+), z rolls it left (+). Only this machine knows it: good for looks and for your own aiming, not for rules that others or a replay have to follow. */
  get tilt(): Axes { const l = this.link; if (!l?.may('tilt')) return STILL; const { x, y, z } = this.x.turned(l); return { x: x * RAD, y: y * RAD, z: z * RAD } }
  /** How it is held, as if it were a stick: x to the right, y away from you, -1 to 1 for 35 degrees. y counts from how it was held when the scene first asked. */
  get lean() { const l = this.link; return l?.may('tilt') ? this.x.held(l) : { x: 0, y: 0 } }
  /** Fingers on its pad, two at most: [{ id, x, y }], 0 to 1 from the top left. Swipes and a press on it are easier as buttons: controls: { dash: { pad: ['b', 'swipe_left'] } }. */
  get touch(): readonly Finger[] { return this.link?.fingers ?? [] }
  /** Plays a sound out of the controller itself: a radio call, a telephone, a reload. Where it has no speaker the sound plays with all the others. */
  speaker(sound: string | RecipeOptions, o: PadSoundOptions = {}): Sound { return this.g.audio.mixer.play(sound, { ...check(o, 'PadSoundOptions', 'player.pad.speaker'), ...this.x.voice(this.link) }, 'player.pad.speaker') }
  /** How loud it is at the microphone, 0 to 1: a whisper is about 0.2, a shout 0.8. The first time a game asks, its settings get a switch for it; until the player allows it this is 0. */
  get mic(): number { return this.x.loud() }
  /** Asks the player to let this page use the light, triggers, motion and pad of their DualSense. Browsers allow the question only right after a click or a key. The settings have a row for it already; true when it worked. */
  connect() { return this.x.connect() }
}

/** How triggers feel by what they do. Guns that go on firing buzz as long as they do. */
const PEDAL: Record<string, TriggerOptions> = { gas: { from: 0.05, force: 0.15 }, brake: { from: 0.1, force: 0.6 } }, AIM: TriggerOptions = { from: 0.15, force: 0.2 }, FIRE: Record<string, TriggerOptions> = {
  pistol: { kind: 'weapon', from: 0.3, to: 0.55, force: 0.5 }, revolver: { kind: 'weapon', from: 0.25, to: 0.65, force: 0.9 }, shotgun: { kind: 'weapon', from: 0.3, to: 0.6, force: 0.9 }, sniper: { kind: 'weapon', from: 0.3, to: 0.7, force: 1 },
  launcher: { kind: 'weapon', from: 0.25, to: 0.7, force: 1 }, crossbow: { from: 0.1, force: 0.7 }, smg: { kind: 'weapon', from: 0.3, to: 0.5, force: 0.35 }, rifle: { kind: 'weapon', from: 0.25, to: 0.5, force: 0.6 }, laser: { from: 0.4, force: 0.2 }, plasma: { from: 0.4, force: 0.3 }, flame: { from: 0.2, force: 0.3 },
}
const SWIPES = ['swipe_left', 'swipe_right', 'swipe_up', 'swipe_down'] as const
/** What is kept for each controller that has more than buttons. */
class Hand {
  /** Where a finger was a moment ago, and the swipe it made. */ finger = -1; x = 0; y = 0; way = -1; until = 0
  /** How much it is being shaken, 0..1. */ jolt = 0; at = 0
  /** What its gyro says while it lies still, for each axis, and for how long it has said the same. */ readonly rest = [0, 0, 0]; readonly mean = [0, 0, 0]; readonly from = [0, 0, 0]; readonly calm = [0, 0, 0]; readonly turn = { x: 0, y: 0, z: 0 }
  /** Its slant when the scene first asked. */ slant?: number
  /** What it was told last. */ told: { light?: string; left?: string; right?: string } = {}
  /** When its motion was last read: the hub then leaves the stick alone. */ read = -1e9; health = 1; hurt = -1e9
}

/** All of it for the people at this machine. */
export class Extras {
  private links: Link[] = []; private hands = new Map<Link, Hand>(); private pairs = new Map<Pad, Link>(); private sum = ''; private readonly hub = hubSettings(); private no = ''
  constructor(private d: Devices) {
    if (this.hub) { if (this.hub.dualsense) this.links = [new HubLink(this.hub)]; this.hub.addEventListener('change', () => d.g.ui?.redraw()); return } const H = hid(); if (!H) return
    void H.getDevices().then((l) => { for (const x of l) void this.open(x) }, () => { /* not in this frame */ })
    H.addEventListener('connect', (e) => { void this.open((e as Event & { device: Parameters<typeof isDualSense>[0] }).device) })
    H.addEventListener('disconnect', (e) => { const i = this.links.findIndex((l) => l instanceof HidLink && l.device === (e as Event & { device: unknown }).device); if (i >= 0) { (this.links[i] as HidLink).gone(); this.links.splice(i, 1) } })
    for (const [to, type] of [[document, 'visibilitychange'], [window, 'pagehide']] as const) to.addEventListener(type, () => { if (document.hidden || type === 'pagehide') this.drop() })
  }
  private async open(device: Parameters<typeof isDualSense>[0]) {
    if (!isDualSense(device) || this.links.some((l) => l instanceof HidLink && l.device === device)) return false; const l = new HidLink(device); if (!await l.open()) return false; this.links.push(l); void l.find(); this.pair(); this.d.g.ui?.redraw(); return true
  }
  async connect(): Promise<boolean> {
    if (this.hub) return !!this.hub.dualsense?.connected; const H = hid(); if (!H) return false; this.no = ''
    try { const l = await H.requestDevice({ filters: DUALSENSE.map((productId) => ({ vendorId: SONY, productId })) }); return (await Promise.all(l.map((x) => this.open(x)))).some((x) => x) } catch { this.no = t`The browser does not allow it on this page` /* under a choice in the settings */; this.d.g.ui?.redraw(); return false }
  }
  /** Which controller belongs to which link: with one of each that is clear, otherwise the same buttons are down on both. */
  private pair() {
    const pads = this.d.pads.connected.filter((p) => p.family === 'playstation'), on = this.links.filter((l) => l.on), sum = `${this.d.pads.version} ${on.length} ${pads.length}`
    if (sum !== this.sum) { this.sum = sum; for (const [p, l] of this.pairs) if (!pads.includes(p) || !on.includes(l)) this.pairs.delete(p) }
    const free = pads.filter((p) => !this.pairs.has(p)), rest = on.filter((l) => ![...this.pairs.values()].includes(l)); if (!free.length || !rest.length) return
    const named = free.filter((p) => /0ce6|0df2|dualsense/i.test(p.id)), one = named.length === 1 ? named : free.length === 1 ? free : undefined
    if (rest.length === 1 && (one || rest[0].buttons === undefined)) { this.pairs.set((one ?? named.concat(free))[0], rest[0]); return }
    // Triggers say "down" at different depths, so they are left out.
    const down = (p: Pad) => { let n = 0; for (let i = 0; i < 16; i++) if (i !== PAD.lt && i !== PAD.rt && p.v[i] > 0.5) n |= 1 << i; return n }
    for (const l of rest) { const b = (l.buttons ?? 0) & 0xff3f, like = b ? free.filter((p) => down(p) === b) : []; if (like.length === 1 && rest.every((x) => x === l || ((x.buttons ?? 0) & 0xff3f) !== b)) this.pairs.set(like[0], l) }
  }
  private hand(l: Link) { let h = this.hands.get(l); if (!h) this.hands.set(l, h = new Hand()); return h }
  of(p: Pad) { const l = this.pairs.get(p); return l?.on ? l : undefined }
  linkOf(p: Player) { if (!p.local || p.bot || this.d.kind(p) !== 'gamepad') return; const pad = this.d.padOf(p); return pad && this.of(pad) }

  // ---- motion ----
  /** Is it read here? Then the hub no longer adds it to the stick, and the engine has to. */
  private mine(l: Link) { return !(l instanceof HubLink) || performance.now() - this.hand(l).read < 400 }
  /** How fast it turns, in degrees a second, less what its gyro says while it is held still. */
  turned(l: Link) { this.hand(l).read = performance.now(); return this.hand(l).turn }
  held(l: Link) { const h = this.hand(l), { x, y, z } = l.pull; h.read = performance.now(); const slant = Math.atan2(z, Math.hypot(x, y)); h.slant ??= slant; const full = 35 * RAD; return { x: clamp(-Math.atan2(x, Math.hypot(y, z)) / full, -1, 1), y: clamp((slant - h.slant) / full, -1, 1) } }
  /**
   * A gyro at rest says a few tenths of a degree a second, and an aim would creep away with it. Only what moves no aim is learned: a reading that stays the same for half a second near
   * what is known already, for longer the further off it is; and never more than one degree a second, so that a slow turn is not taken for rest.
   */
  private learn(l: Link, h: Hand, dt: number) {
    const now = l.turn; (['x', 'y', 'z'] as const).forEach((a, i) => {
      h.mean[i] += (now[a] - h.mean[i]) * Math.min(1, dt * 4); if (Math.abs(h.mean[i] - h.from[i]) > 0.5 || Math.abs(now[a] - h.mean[i]) > 2) { h.from[i] = h.mean[i]; h.calm[i] = 0 } else h.calm[i] += dt
      const off = Math.abs(h.mean[i] - h.rest[i]), wait = off < 0.5 ? 0.5 : off < DEAD ? 2.5 : 15; if (h.calm[i] > wait) h.rest[i] = clamp(h.rest[i] + (h.mean[i] - h.rest[i]) * Math.min(1, dt / (wait < 1 ? 1 : 4)), -1, 1)
      h.turn[a] = now[a] - h.rest[i]
    })
  }
  /** Does this player drive just now? Then the motion steers instead of aiming. */
  private rides(p: Player) { return this.d.drives && !!p.entity && 'controls' in p.entity }
  /** Can the motion of this player's controller do something here, beside what the hub does with it? */
  moves(p: Player) { const l = this.linkOf(p); return !!l?.may('tilt') && (this.rides(p) || !(l instanceof HubLink) && this.d.view.turned) }
  /** Adds how the controller is held to the stick of somebody who drives. */
  steer(m: Mix, pad: Pad) { const l = this.of(pad), k = this.d.inputs.settings.motion, p = k > 0 && l?.may('tilt') ? this.d.ownerOf(pad) : undefined; if (!p || !this.rides(p)) return; const { x } = this.held(l!), on = Math.abs(x) - 0.08; if (on > 0) m.x = clamp(m.x + Math.sign(x) * on * 1.3 * k, -1, 1) }

  // ---- as buttons ----
  /** A press on the pad, swipes over it and shaking the controller count as buttons, so that they are part of a player's input like all others: online, in replays, and where somebody changes the buttons. */
  feed(p: Pad, gp: Gamepad) {
    const l = this.of(p), { v } = p, now = performance.now(); v[PAD.touchpad] = p.family === 'playstation' && gp.buttons[17]?.pressed || (l?.buttons ?? 0) >> 17 & 1 ? 1 : 0; if (!l) { for (const k of [...SWIPES, 'shake'] as const) v[PAD[k]] = 0; return }
    const h = this.hand(l), dt = clamp((now - h.at) / 1000, 0, 0.1), f = l.fingers[0]; h.at = now
    if (!f) h.finger = -1; else if (f.id !== h.finger) { h.finger = f.id; h.x = f.x; h.y = f.y; h.way = -1 } else if (h.way < 0) {
      // What the finger left behind follows slowly: only a quick one gets away from it. The pad is about twice as wide as it is high.
      const k = Math.min(1, dt * 6), x = f.x - (h.x += (f.x - h.x) * k), y = (f.y - (h.y += (f.y - h.y) * k)) * 0.56; if (Math.hypot(x, y) > 0.14) { h.way = Math.abs(x) > Math.abs(y) ? +(x > 0) : 2 + +(y > 0); h.until = now + 100 }
    }
    SWIPES.forEach((s, i) => { v[PAD[s]] = h.way === i && now < h.until ? 1 : 0 })
    if (this.d.inputs.actions.some((a) => a.pads.includes('shake'))) { const { x, y, z } = l.pull; h.read = now; h.jolt = clamp(h.jolt + (Math.abs(Math.hypot(x, y, z) - 1) * 8 - 3) * dt); v[PAD.shake] = h.jolt > (v[PAD.shake] ? 0.2 : 0.5) ? 1 : 0 }
  }

  // ---- light and triggers ----
  /** What the light says while the game says nothing: who this is, that it hurt, and when it gets serious. */
  private glow(p: Player, h: Hand): string {
    const e = p.entity, now = performance.now(), k = e && e.maxHp > 0 ? clamp(e.hp / e.maxHp) : 1; if (k < h.health - 0.001) h.hurt = now; h.health = k
    if (now - h.hurt < 130) return '#ffffff'; if (k < 0.3) return Math.floor(now / 380) % 2 ? '#ff1606' : '#300200'; const { players, ui } = this.d.g; return players.length > 1 ? `#${toColor(p.color).getHexString()}` : ui.current.accent
  }
  /** What a trigger feels like while the game says nothing. */
  private feel(p: Player, side: Side): TriggerOptions | undefined {
    const { inputs } = this.d, a = inputs.actions.find((x) => x.pads.includes(side === 'left' ? 'lt' : 'rt')), e = p.entity; if (!a || !e) return; if (this.rides(p)) return PEDAL[a.name]
    const gun = 'gun' in e ? e.gun as { o: { kind: string; auto: boolean; rate: number; mag: number }; loaded: number; reloading: number } | undefined : undefined; if (!gun?.o) return; if (a.name === 'aim') return AIM
    if (a.name !== 'fire' && a.name !== 'shoot' || gun.reloading > 0 || gun.o.mag > 0 && gun.loaded <= 0) return; if (gun.o.auto && p.input._now >>> inputs.index.get(a.name)! & 1) return { kind: 'vibrate', from: 0.1, force: 0.45, rate: gun.o.rate }; return FIRE[gun.o.kind]
  }
  private tell(l: Link, light: string | undefined, left: TriggerOptions | undefined, right: TriggerOptions | undefined) {
    const { told } = this.hand(l), say = (k: keyof Hand['told'], v: string | undefined, fn: () => void) => { if (told[k] !== v) { told[k] = v; fn() } }
    say('light', light, () => l.light(light ?? null)); say('left', left && JSON.stringify(left), () => l.trigger('left', left ?? null)); say('right', right && JSON.stringify(right), () => l.trigger('right', right ?? null))
  }
  /** @internal Lets go of everything: nobody plays, or the page is not seen. */ drop() { for (const l of this.links) if (l.on) this.tell(l, undefined, undefined, undefined) }
  /** A new scene begins with nothing of the last one. */ clear() { for (const h of this.hands.values()) { h.slant = undefined; h.health = 1 } for (const p of this.d.g.players) for (const k of ['light', 'left', 'right'] as const) delete p.pad.own[k] }
  frame(dt: number) {
    if (this.links.length) this.pair(); const { d } = this, S = d.inputs.settings, hidden = document.hidden
    for (const l of this.links) {
      const h = this.hand(l); if (!l.on) { h.told = {}; continue } const pad = [...this.pairs].find(([, x]) => x === l)?.[0], p = pad && d.ownerOf(pad), on = !!p && !hidden && d.playing(p) && d.kind(p) === 'gamepad', { own } = p?.pad ?? {}
      if (this.mine(l) && l.may('tilt')) this.learn(l, h, dt)
      this.tell(l, on && S.light ? own!.light ?? this.glow(p, h) : undefined, on && S.triggers ? own!.left ?? this.feel(p, 'left') : undefined, on && S.triggers ? own!.right ?? this.feel(p, 'right') : undefined)
      // Aiming by motion adds to the stick. In the hub it does that itself, unless something here reads the motion.
      if (on && S.motion > 0 && this.mine(l) && l.may('tilt') && !this.rides(p) && d.view.turns(p)) { const { x, y } = h.turn, fast = Math.hypot(x, y), k = clamp(fast - DEAD) * RAD * S.motion * dt; if (k) d.view.turn(p, -y * k, S.invert ? x * k : -x * k) }
    }
  }

  // ---- sound ----
  private out?: { link: Link; on: boolean }
  /** Where a sound for a controller goes: to its speaker, or with all the others. */
  voice(l?: Link): { bus?: 'sfx' } {
    const { audio } = this.d.g; if (!l?.may('speaker') || !audio.live) return {}; if (this.out?.link !== l) { const mine: { link: Link; on: boolean } = this.out = { link: l, on: false }; void l.speaker(audio.live).then((to) => { if (to && this.out === mine) { const { pad } = audio.mixer.graph.bus; pad.disconnect(); pad.connect(to); mine.on = true } }, () => { /* it plays with the others */ }) }
    return this.out?.on ? { bus: 'pad' as 'sfx' } : {}
  }
  private ear?: { stream?: MediaStream; node?: AnalyserNode; data: Float32Array<ArrayBuffer>; at: number; level: number }; /** The game listens. */ private listens = false
  get hears() { return this.hub ? this.hub.mic && !this.hub.micLater && !this.hub.muted : this.d.inputs.settings.mic }
  loud(): number {
    if (!this.listens) { this.listens = true; this.d.g.ui?.redraw() } const ctx = this.d.g.audio?.live, { hub } = this; if (!this.hears || !ctx) { if (this.ear) { for (const t of this.ear.stream?.getTracks() ?? []) t.stop(); this.ear = undefined } return 0 }
    const E = this.ear ??= { data: new Float32Array(1024), at: 0, level: 0 }, now = performance.now()
    if (!E.at) { E.at = now; void Promise.resolve(hub ? hub.openMicrophone() : navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } })).then((s) => { if (!s) return; if (this.ear !== E) { for (const t of s.getTracks()) t.stop(); return } E.stream = s; E.node = ctx.createAnalyser(); E.node.fftSize = 1024; ctx.createMediaStreamSource(s).connect(E.node) }, () => { if (!hub) this.d.inputs.settings.mic = false }) }
    if (!E.node || now - E.at < 12) return E.level; E.at = now; E.node.getFloatTimeDomainData(E.data); let sum = 0; for (const x of E.data) sum += x * x; const to = clamp((10 * Math.log10(sum / E.data.length + 1e-9) + 55) / 45); return E.level = to > E.level ? to : E.level + (to - E.level) * 0.2
  }

  // ---- settings ----
  /** What stands in the settings beside switches and sliders: allowing a DualSense, and the microphone where a game listens. */
  rows(p: Player): Row[] {
    const pad = this.d.padOf(p), sony = this.d.kind(p) === 'gamepad' && !!pad && /0ce6|0df2|dualsense/i.test(pad.id), { hub } = this, out: Row[] = [], S = this.d.inputs.settings
    if (sony && !this.of(pad) && (hub || hid())) out.push({ id: '$dualsense', icon: 'gamepad', label: t`Light, triggers and motion` /* button: allows the game to use what only a PlayStation 5 controller has */, note: () => this.no || t`The browser asks which controller it is`, locked: !!hub && t`Connect it in the settings of 52in1`, run: () => { void this.connect() } })
    if (this.listens && (hub || navigator.mediaDevices)) out.push({ id: '$mic', icon: 'sound', label: t`Microphone` /* switch */, toggle: false, get: () => this.hears, set: (v: boolean) => { S.mic = v }, locked: () => !!hub && (hub.muted ? t`It is switched off at the controller` /* the microphone */ : hub.micLater ? t`Open the game again to use it` /* the microphone */ : !hub.mic && t`Allow it in the settings of 52in1, under Sound` /* the microphone */), note: hub ? undefined : t`Only its loudness is used, and only here` /* of what the microphone hears */ })
    return out
  }
}
