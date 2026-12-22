// Guns, first-person hands and torches.
import { Mesh, Object3D, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail, pickNamed } from '../core/errors'
import { clamp, damp, fxRng, noise2, type Tint } from '../core/math'
import { Character } from '../char/character'
import { finishSculpt, Maker, Sculpture } from '../render/sculpt'
import type { Player } from '../input/input'
import type { CameraRig } from '../render/camera'
import type { Lamp } from '../render/renderer'

export type GunKind = 'pistol' | 'revolver' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'launcher' | 'laser' | 'plasma' | 'flame' | 'crossbow' | 'melee'
export interface GunOptions {
  /** Sets every number and the look to start from. Default 'pistol'. */
  kind?: GunKind
  /** Shown when it is picked. */
  name?: string
  /** Library model, something made with g.model, or a three.js object, barrel along +Z. Default: a gun built for its kind. */
  model?: string | Sculpture | Object3D
  /** Per bullet. */
  damage?: number
  /** Shots per second. */
  rate?: number
  /** Keeps firing while held. */
  auto?: boolean
  /** Shots before reloading. 0 for no magazine. */
  mag?: number
  /** Spare shots to start with. Infinity for no limit. */
  ammo?: number
  /** Seconds to reload. */
  reload?: number
  /** Radians of scatter from the hip; a third of that when aiming. */
  spread?: number
  /** Bullets per shot. */
  pellets?: number
  /** Kick of the view, 1 is a pistol. */
  recoil?: number
  /** Metres per second for things that fly. Left out, it hits at once. */
  speed?: number
  /** Explodes with this radius. */
  blast?: number
  /** Narrows the view when aiming: 2 is twice as close. */
  zoom?: number
  push?: number
  /** Colour of the shot and its light. */
  color?: Tint
  sfx?: string | false
  /** Metres it reaches. */
  range?: number
  /** Runs for everything it hits. */
  hit?: (target: any, point: Vector3) => void
}
type Full = Required<Omit<GunOptions, 'model' | 'hit' | 'blast' | 'speed' | 'name' | 'color'>> & GunOptions
const KINDS: Record<GunKind, Omit<Full, 'kind'>> = {
  pistol: { damage: 18, rate: 5, auto: false, mag: 12, ammo: 48, reload: 1.2, spread: 0.018, pellets: 1, recoil: 1, zoom: 1.25, push: 2, sfx: 'pistol', range: 80 },
  revolver: { damage: 45, rate: 2, auto: false, mag: 6, ammo: 24, reload: 1.9, spread: 0.012, pellets: 1, recoil: 2.4, zoom: 1.35, push: 5, sfx: 'revolver', range: 90 },
  smg: { damage: 9, rate: 13, auto: true, mag: 32, ammo: 160, reload: 1.5, spread: 0.045, pellets: 1, recoil: 0.5, zoom: 1.2, push: 1.2, sfx: 'smg', range: 60 },
  rifle: { damage: 16, rate: 9, auto: true, mag: 30, ammo: 120, reload: 1.8, spread: 0.022, pellets: 1, recoil: 0.75, zoom: 1.6, push: 2, sfx: 'rifle', range: 120 },
  shotgun: { damage: 11, rate: 1.25, auto: false, mag: 6, ammo: 30, reload: 2.1, spread: 0.085, pellets: 8, recoil: 3, zoom: 1.2, push: 3.4, sfx: 'shotgun', range: 28 },
  sniper: { damage: 95, rate: 0.9, auto: false, mag: 5, ammo: 20, reload: 2.4, spread: 0.05, pellets: 1, recoil: 3.4, zoom: 4, push: 8, sfx: 'sniper', range: 300 },
  launcher: { damage: 80, rate: 0.9, auto: false, mag: 4, ammo: 12, reload: 2.4, spread: 0.01, pellets: 1, recoil: 2.6, speed: 30, blast: 4.5, zoom: 1.3, push: 12, sfx: 'launcher', range: 120 },
  laser: { damage: 14, rate: 7, auto: true, mag: 24, ammo: Infinity, reload: 1.4, spread: 0.006, pellets: 1, recoil: 0.35, zoom: 1.5, push: 1, color: '#ff4a3d', sfx: 'laser', range: 150 },
  plasma: { damage: 22, rate: 4.5, auto: true, mag: 18, ammo: 90, reload: 1.6, spread: 0.02, pellets: 1, recoil: 0.8, speed: 42, zoom: 1.4, push: 4, color: '#5fe3ff', sfx: 'plasma', range: 90 },
  flame: { damage: 3.2, rate: 18, auto: true, mag: 120, ammo: 360, reload: 2, spread: 0.14, pellets: 1, recoil: 0.08, speed: 15, zoom: 1, push: 0.4, color: '#ff9a3a', sfx: 'flame', range: 9 },
  crossbow: { damage: 55, rate: 1, auto: false, mag: 1, ammo: 20, reload: 1.1, spread: 0.006, pellets: 1, recoil: 1.2, speed: 48, zoom: 1.7, push: 5, sfx: 'bow', range: 120 },
  melee: { damage: 24, rate: 1.9, auto: false, mag: 0, ammo: Infinity, reload: 0, spread: 0, pellets: 1, recoil: 0.6, zoom: 1, push: 6, sfx: 'whoosh', range: 2.4 },
}
export interface TorchOptions {
  /** 1 is a good hand torch. */ power?: number
  /** Metres. Default 26. */ range?: number
  /** Width of the beam in radians. Default 0.85. */ cone?: number
  color?: Tint
  /** Seconds a full battery lasts. Leave out for endless. */ battery?: number
  /** Starts switched on. Default true. */ on?: boolean
}
/** A gun in somebody's hands. */
export class Gun {
  readonly o: Full; loaded: number; spare: number
  /** Seconds until it can fire again. */ cool = 0
  /** Seconds left of reloading. */ reloading = 0
  /** Current scatter from firing fast, 0..1. */ heat = 0
  readonly name: string
  constructor(readonly g: Game, readonly owner: Character, o: GunOptions, readonly view: Object3D) { this.o = { ...pickNamed(KINDS, o.kind ?? 'pistol', 'gun kind', 'hero.arm()'), ...o, kind: o.kind ?? 'pistol' } as Full; this.loaded = this.o.mag; this.spare = this.o.ammo; this.name = o.name ?? this.o.kind[0].toUpperCase() + this.o.kind.slice(1) }
  get muzzle() { return MUZZLE[this.o.kind] ?? 0.5 }
  /** Fires if it can. */
  fire(aim: Vector3, from: Vector3, aiming = false): boolean {
    const o = this.o, g = this.g, w = this.owner; if (this.cool > 0 || this.reloading > 0) return false
    if (o.mag > 0 && this.loaded <= 0) { this.cool = 0.25; g.sfx?.('gun_empty', { at: w, volume: 0.5 }); this.load(); return false }
    this.cool = 1 / o.rate; if (o.mag > 0) this.loaded--
    const wide = (o.spread * (aiming ? 0.3 : 1) * (1 + this.heat * 1.6) * (w.pacing > 3 && !aiming ? 1.5 : 1)); this.heat = Math.min(1, this.heat + 0.12 * Math.max(0.4, o.recoil * 0.5))
    if (o.kind === 'melee') { w.strike({ damage: o.damage, range: o.range, arc: 1.4, push: o.push, at: 0.13, recover: 0.4, lunge: 0.3, sfx: o.sfx, hit: (e) => o.hit?.(e, e.pos) }); w.emit('fire', this); return true }
    for (let i = 0; i < o.pellets; i++) g.shoot({ from: w, pos: from, dir: aim, spread: wide, damage: o.damage, push: o.push / Math.sqrt(o.pellets), speed: o.speed ?? 0, range: o.range, blast: o.blast, color: o.color, life: o.speed ? o.range / o.speed : undefined, gravity: o.kind === 'launcher' ? 0.25 : o.kind === 'crossbow' ? 0.18 : 0, r: o.speed ? (o.kind === 'flame' ? 0.4 : 0.1) : 0.03, fx: o.kind === 'flame' ? 'fire_hit' : undefined, sfx: i ? false : o.sfx, hit: o.hit, model: undefined })
    w.emit('fire', this); g.emit('noise', w.pos, o.kind === 'crossbow' ? 6 : 34, w); return true
  }
  /** Reloads if there is something to put in. */
  load() { const o = this.o; if (this.reloading > 0 || o.mag <= 0 || this.loaded >= o.mag || this.spare <= 0) return false; this.reloading = o.reload; this.g.sfx?.('reload', { at: this.owner, volume: 0.6 }); if (this.owner.can('reload')) this.owner.play('reload', { upper: 1, seconds: o.reload }); this.owner.emit('reload', this); return true }
  /** @internal */ tick(dt: number) { this.cool -= dt; this.heat = Math.max(0, this.heat - dt * 1.7); if (this.reloading > 0 && (this.reloading -= dt) <= 0) { const n = Math.min(this.o.mag - this.loaded, this.spare); this.loaded += n; this.spare -= n; this.owner.emit('loaded', this) } }
  /** Adds spare shots. */ give(n: number) { this.spare += n }
}
const MUZZLE: Record<GunKind, number> = { pistol: 0.24, revolver: 0.3, smg: 0.42, rifle: 0.62, shotgun: 0.66, sniper: 0.82, launcher: 0.72, laser: 0.5, plasma: 0.52, flame: 0.6, crossbow: 0.5, melee: 0.4 }
/** How hands take it: a pistol in one, a rifle in two. */
const kindOf = (gun: Gun) => gun.o.kind === 'melee' ? 'one' : gun.o.kind === 'pistol' || gun.o.kind === 'revolver' ? 'gun' : 'long'
/** Guns built from pieces, barrel along +Z, grip at the origin. */
function buildGun(kind: GunKind, color?: Tint) {
  const m = new Maker(3), dark = '#2b2e34', mid = '#4a4f58', glow = color ?? '#5fe3ff'; const grip = (c = '#1d1f24') => { m.paint(c, 'rubber'); m.box(0.036, 0.12, 0.05, 0.012).turn(-0.25).at(0, -0.045, -0.012) }, guard = () => { m.paint(dark, 'metal'); m.ring(0.028, 0.005).turn(0, 0, Math.PI / 2).at(0, -0.012, 0.045) }
  switch (kind) {
    case 'pistol': grip(); guard(); m.paint(mid, 'metal'); m.box(0.036, 0.042, 0.23, 0.008).at(0, 0.045, 0.085); m.paint(dark, 'metal'); m.box(0.034, 0.024, 0.2, 0.006).at(0, 0.016, 0.075); m.cylinder(0.009, 0.03).turn(Math.PI / 2).at(0, 0.045, 0.21); m.row(5, 0.009, () => m.box(0.038, 0.03, 0.003, 0), 'z').at(0, 0.046, 0.0); m.box(0.005, 0.01, 0.008, 0).at(0, 0.071, 0.185); m.box(0.018, 0.01, 0.008, 0).at(0, 0.071, -0.02); break
    case 'revolver': grip('#6b3d20'); guard(); m.paint(mid, 'metal'); m.box(0.026, 0.05, 0.1, 0.006).at(0, 0.03, 0.03); m.cylinder(0.026, 0.06, { sides: 12 }).turn(Math.PI / 2).at(0, 0.04, 0.055); m.around(6, 0.02, () => m.cylinder(0.007, 0.064).turn(Math.PI / 2)).turn(Math.PI / 2).at(0, 0.04, 0.055); m.cylinder(0.013, 0.2).turn(Math.PI / 2).at(0, 0.052, 0.18); m.box(0.012, 0.014, 0.19, 0.003).at(0, 0.034, 0.175); m.box(0.004, 0.014, 0.014, 0).at(0, 0.07, 0.27); break
    case 'shotgun': grip('#6b3d20'); guard(); m.paint(dark, 'metal'); m.box(0.042, 0.055, 0.2, 0.01).at(0, 0.035, 0.06); m.cylinder(0.015, 0.5).turn(Math.PI / 2).at(0, 0.052, 0.4); m.cylinder(0.013, 0.42).turn(Math.PI / 2).at(0, 0.022, 0.36); m.paint('#7a4726', 'wood'); m.box(0.046, 0.044, 0.16, 0.014).at(0, 0.02, 0.33); m.box(0.036, 0.075, 0.24, 0.016).turn(0.14).at(0, 0.0, -0.15); break
    case 'sniper': case 'rifle': case 'smg': { const L = kind === 'sniper' ? 0.72 : kind === 'rifle' ? 0.5 : 0.3; grip(); guard(); m.paint(mid, 'metal'); m.box(0.044, 0.062, 0.26, 0.01).at(0, 0.04, 0.06); m.paint(dark, 'metal'); m.box(0.04, 0.042, L * 0.55, 0.008).at(0, 0.042, 0.19 + L * 0.27); m.cylinder(0.011, L * 0.6).turn(Math.PI / 2).at(0, 0.048, 0.19 + L * 0.7); m.cylinder(0.016, 0.05).turn(Math.PI / 2).at(0, 0.048, 0.19 + L); m.box(0.026, 0.13, 0.05, 0.006).turn(0.18).at(0, -0.05, 0.11); m.paint(dark, 'plastic'); m.box(0.032, 0.07, 0.19, 0.012).at(0, 0.02, -0.17); m.row(7, 0.022, () => m.box(0.03, 0.007, 0.012, 0), 'z').at(0, 0.075, 0.1); if (kind === 'sniper') { m.paint(dark, 'metal'); m.cylinder(0.024, 0.22).turn(Math.PI / 2).at(0, 0.112, 0.08); m.cylinder(0.03, 0.05).turn(Math.PI / 2).at(0, 0.112, 0.19); m.paint('#7fc8ff', 'glow'); m.cylinder(0.024, 0.004).turn(Math.PI / 2).at(0, 0.112, 0.217) } else { m.paint(dark, 'metal'); m.box(0.03, 0.036, 0.05, 0.006).at(0, 0.1, 0.07); m.paint('#ff5a3c', 'glow'); m.box(0.012, 0.012, 0.003, 0).at(0, 0.104, 0.096) } break }
    case 'launcher': grip(); guard(); m.paint('#5d6b48', 'paint'); m.cylinder(0.062, 0.66).turn(Math.PI / 2).at(0, 0.075, 0.2); m.paint(dark, 'metal'); m.cylinder(0.074, 0.06).turn(Math.PI / 2).at(0, 0.075, 0.54); m.cylinder(0.074, 0.05).turn(Math.PI / 2).at(0, 0.075, -0.12); m.cylinder(0.05, 0.02).turn(Math.PI / 2).at(0, 0.075, 0.565).color('#0c0d10'); m.box(0.03, 0.05, 0.1, 0.008).at(0.05, 0.14, 0.12); break
    case 'crossbow': grip('#6b3d20'); guard(); m.paint('#7a4726', 'wood'); m.box(0.04, 0.045, 0.5, 0.01).at(0, 0.03, 0.12); m.paint(dark, 'metal'); m.both(() => m.tube([[0, 0.04, 0.36], [0.14, 0.04, 0.34], [0.26, 0.04, 0.24]], (t) => 0.014 - t * 0.006)); m.paint('#e8e0d0', 'cloth'); m.both(() => m.tube([[0.26, 0.04, 0.24], [0.13, 0.05, 0.13], [0, 0.056, 0.06]], 0.003)); m.paint('#c9b28f', 'wood'); m.cylinder(0.005, 0.34).turn(Math.PI / 2).at(0, 0.062, 0.23); m.paint(mid, 'metal'); m.cone(0.011, 0.04, 6).turn(Math.PI / 2).at(0, 0.062, 0.42); break
    case 'melee': m.paint('#6b3d20', 'wood'); m.cylinder(0.018, 0.3).at(0, 0.02, 0); m.paint('#c23b2e', 'paint'); m.plate([[-0.02, -0.05], [0.12, -0.08], [0.15, 0], [0.12, 0.06], [-0.02, 0.04]], 0.026).turn(0, -Math.PI / 2, 0).at(0, 0.24, 0.02); m.paint(mid, 'metal'); m.box(0.03, 0.07, 0.05, 0.006).at(0, 0.235, 0); break
    default: grip(); guard(); m.paint('#e4e8ee', 'gloss'); m.box(0.056, 0.074, 0.3, 0.022).at(0, 0.045, 0.1); m.paint(dark, 'metal'); m.box(0.046, 0.05, 0.16, 0.012).at(0, 0.042, 0.3); m.cylinder(0.02, 0.1).turn(Math.PI / 2).at(0, 0.045, 0.42); m.paint(glow, 'neon'); m.box(0.06, 0.012, 0.2, 0.004).at(0, 0.05, 0.12); m.row(4, 0.03, () => m.ring(0.026, 0.005).turn(Math.PI / 2), 'z').at(0, 0.045, 0.36)
  }
  return finishSculpt(m, { fade: 0.1, vary: 0.05, shade: 0.6 }, 12)
}
/** Two gloved hands on a gun. */
function hands(kind: GunKind, sleeve: Tint) {
  const m = new Maker(5), two = !['pistol', 'revolver', 'melee'].includes(kind), hold = kind === 'rifle' || kind === 'sniper' ? 0.33 : kind === 'shotgun' ? 0.33 : kind === 'launcher' ? 0.3 : kind === 'smg' ? 0.22 : 0.2
  const fist = () => { m.paint('#2a2622', 'cloth'); m.box(0.07, 0.08, 0.085, 0.024); m.row(4, 0.02, () => m.capsule(0.0125, 0.075).turn(0, 0, Math.PI / 2).at(0.012, 0, 0), 'y').at(0.005, 0, 0.042); m.capsule(0.014, 0.075).turn(1.1).at(-0.03, 0.03, 0.03) }
  m.group(() => { fist(); m.paint(sleeve, 'cloth'); m.cylinder(0.05, 0.3, { top: 0.042 }).turn(Math.PI / 2 - 0.25).at(0.03, -0.055, -0.2); m.ring(0.045, 0.01).turn(Math.PI / 2 - 0.25).at(0.008, -0.02, -0.06) }).at(0, -0.045, -0.02)
  if (kind !== 'melee') m.group(() => { fist(); m.paint(sleeve, 'cloth'); m.cylinder(0.05, 0.34, { top: 0.042 }).turn(Math.PI / 2 - 0.35, -0.5).at(-0.1, -0.1, -0.19) }).at(two ? 0 : -0.032, two ? -0.03 : -0.05, two ? hold : 0.03)
  return finishSculpt(m, { fade: 0.1, vary: 0.06, shade: 0.6 }, 10)
}

declare module '../char/character' {
  interface Character {
    /** The guns it carries, and the one in its hands. */ guns: Gun[]; gun?: Gun
    /** Looking down the sights, 0..1. */ aiming: number
    /** Gives it a gun. A player's fire, aim, reload, next and prev actions then work by themselves. */ arm(o: GunOptions | GunKind): Gun
    /** Takes another of its guns in hand. */ draw(gun: Gun | number): void
    /** Gives it a torch that shines where it looks; the light action switches it. */ torch(o?: TorchOptions): Torch
    /** @internal */ _carry(): void
    /** @internal */ _fp?: { on: boolean; root: Object3D; sway: { x: number; y: number }; bob: number; kick: number; raise: number; yaw: number; pitch: number }
  }
}
export interface Torch { /** @internal metres to what it shines on */ near?: number; lamp: Lamp; /** Light thrown back by whatever it shines on. */ bounce: Lamp; on: boolean; /** 0..1 */ charge: number; battery: number }
const _q = new Quaternion(), _v = new Vector3()

declare module '../game' { interface Game { /** @internal */ torches: Map<Character, Torch> } }
export const shooterPlugin: Plugin = {
  name: 'shooter', order: 7,
  install(g) {
    g.torches = new Map(); const C = Character.prototype as Character
    C.arm = function (this: Character, o: GunOptions | GunKind) {
      const opt = check(typeof o === 'string' ? { kind: o } : o, 'GunOptions', `${this.label}.arm`), kind = opt.kind ?? 'pistol'; pickNamed(KINDS, kind, 'gun kind', 'hero.arm()')
      const m = opt.model, ob = !m ? buildGun(kind, opt.color) : typeof m === 'string' ? g.assets.model(m, 'hero.arm model').root.clone(true) : m instanceof Sculpture ? m.copy() : m; ob.traverse((x) => { if ((x as Mesh).isMesh) x.frustumCulled = false })
      const gun = new Gun(g, this, opt, ob); (this.guns ??= []).push(gun); this.draw(gun); return gun
    }
    C.draw = function (this: Character, x: Gun | number) {
      const gun = typeof x === 'number' ? this.guns[x] : x; if (!gun || !this.guns.includes(gun)) fail(`${this.label}.draw(): it has no such gun.`, `It has ${this.guns?.length ?? 0}. Give it one with ${this.label}.arm('rifle').`); this.gun = gun; gun.reloading = 0; gun.cool = 0.3; this.aiming = 0
      this._carry(); this.emit('draw', gun); g.sfx?.('draw_gun', { at: this, volume: 0.4 })
    }
    // Whoever looks through its eyes sees its hands; everybody else sees the gun in the hand of the model.
    C._carry = function (this: Character) {
      if (this._fp) { this._fp.on = false; this._fp.root.clear() }
      const gun = this.gun!, p = this.player, first = p?.local && !p.bot && p.camera.mode === 'first'
      if (first) { const f = this._fp ??= { on: false, root: new Object3D(), sway: { x: 0, y: 0 }, bob: 0, kick: 0, raise: 1, yaw: 0, pitch: 0 }; f.root.clear(); f.root.add(gun.view, hands(gun.o.kind, '#46525e')); f.root.traverse((n) => { n.castShadow = false; n.receiveShadow = true; n.renderOrder = 5; const m = (n as Mesh).material as any; if (m && !m.userData.gFill) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData, gFill: { value: 0.4 } }; (n as Mesh).material = c } }); f.raise = 1; g.scene.add(f.root) }
      else this._grip('right', gun.view, kindOf(gun), 'gun')
    }
    C.torch = function (this: Character, o: TorchOptions = {}) { check(o, 'TorchOptions', 'hero.torch'); const old = g.torches.get(this); old?.lamp.remove(); old?.bounce.remove(); const lamp = g.light({ pos: [0, 1.5, 0], toward: [0, 1.4, 1], power: (o.power ?? 1) * 4, range: o.range ?? 26, cone: o.cone ?? 0.95, color: o.color ?? '#fff2d8', shadow: true }), bounce = g.light({ pos: [0, 1, 0], power: 0.1, range: 7, color: o.color ?? '#fff2d8' }), t: Torch = { lamp, bounce, on: o.on ?? true, charge: 1, battery: o.battery ?? Infinity }; g.torches.set(this, t); return t }
  },
  sceneEnd(g) { g.torches.clear() },
  tick(g, dt) {
    for (const p of g.players) {
      const c = p.entity as Character | undefined; if (!(c instanceof Character) || !c.alive) continue; const i = p.input, has = (a: string) => g.inputs.index.has(a), t = g.torches.get(c)
      if (t) { if (has('light') && i.pressed('light')) { t.on = !t.on; g.sfx?.('click', { at: c }) } if (t.on && isFinite(t.battery)) { t.charge = Math.max(0, t.charge - dt / t.battery); if (!t.charge) t.on = false } }
      if (!c.gun || !c.steers) continue; const gun = c.gun, o = gun.o
      const aim = has('aim') && i.down('aim') && gun.reloading <= 0 && !c.sprinting; c.aiming = clamp(c.aiming + (aim ? dt : -dt) * 6.5); c.pace = aim ? 0.6 : 1
      if (has('fire') && c.rooted <= 0 && (o.auto ? i.down('fire') : i.pressed('fire', 0.12))) { const eye = c.eyes, dir = c.aim; if (gun.fire(dir, eye.clone().addScaledVector(dir, 0.35), c.aiming > 0.5)) { p.camera.kick(0.012 * o.recoil * (c.aiming > 0.5 ? 0.7 : 1), (g.rng.next() - 0.5) * 0.008 * o.recoil); i.rumble(Math.min(1, 0.25 * o.recoil), 0.08) } }
      if (has('reload') && i.pressed('reload')) gun.load()
      const step = (has('next') && i.pressed('next') ? 1 : 0) - (has('prev') && i.pressed('prev') ? 1 : 0); if (step && c.guns.length > 1) c.draw(c.guns[(c.guns.indexOf(gun) + step + c.guns.length) % c.guns.length])
    }
    for (const e of g.entities) if (e instanceof Character && e.guns) for (const x of e.guns) x.tick(dt)
  },
  frame(g, dt) {
    for (const [c, t] of g.torches) { // The beam follows the eyes a little late, as a hand would.
      const l = t.lamp, f = c.player && !c.player.bot ? c.aim : c.forward, eye = c.eyes; if (c._fp?.on) eye.copy(c.player!.camera.three.position); l.enabled = t.on && c.alive; l.pos.copy(eye).add(_v.set(-Math.cos(c.yaw) * 0.16, -0.14, Math.sin(c.yaw) * 0.16)).addScaledVector(f, Math.min(c._fp ? 0.75 : 0.35, (t.near ?? 7) * 0.12)); l.dir.lerp(f, 1 - Math.exp(-16 * dt)).normalize(); const wall = g.physics.ray(eye, f, { max: 7, ignore: [c] })?.dist ?? 7; t.near = t.near === undefined ? wall : t.near + (wall - t.near) * (1 - Math.exp(-7 * dt)); l._f = (t.charge < 0.18 ? (fxRng.next() < 0.12 ? 0.35 : 0.85) : 1) * clamp(t.near / 5.5, 0.09, 1) ** 2
      const b = t.bounce, h = l.enabled ? g.physics.ray(eye, l.dir, { max: 14, ignore: [c] }) : undefined; b.enabled = !!h; if (h) { const off = clamp(h.dist * 0.6, 0.5, 1.6); b.pos.copy(h.point).addScaledVector(h.normal, off); b.power = (l.power / 4) * 0.42 * off * off * 2 * clamp(h.dist / 5.5, 0.12, 1) / (1 + h.dist * h.dist * 0.06) }
    }
    for (const p of g.players) {
      const c = p.entity as Character | undefined, f = c?._fp; if (!c || !f || !c.gun) continue; const cam = p.camera, eye = cam.three, gun = c.gun, dy = cam.yaw - f.yaw, dp = cam.pitch - f.pitch; f.yaw = cam.yaw; f.pitch = cam.pitch
      f.sway.x = damp(f.sway.x, clamp(dy * 2.2, -0.12, 0.12), 9, dt); f.sway.y = damp(f.sway.y, clamp(dp * 2.2, -0.1, 0.1), 9, dt); const s = c.pacing, a = c.aiming * c.aiming * (3 - 2 * c.aiming); f.bob += dt * (s > 0.5 && c.grounded ? 5 + s * 1.3 : 1.4); const w = (s > 0.5 ? Math.min(1, s / 6) : 0.16) * (1 - a * 0.85)
      f.kick = damp(f.kick, 0, 13, dt); f.raise = damp(f.raise, gun.reloading > 0 ? 0.55 : c.sprinting ? 0.35 : 0, gun.reloading > 0 ? 9 : 7, dt); const sight = gun.o.kind === 'sniper' ? -0.112 : gun.o.kind === 'pistol' || gun.o.kind === 'revolver' ? -0.078 : -0.104
      const x = -0.17 * (1 - a) + f.sway.x * 0.35 + Math.cos(f.bob) * 0.012 * w, y = -0.17 * (1 - a) + sight * a - f.sway.y * 0.3 - Math.abs(Math.sin(f.bob)) * 0.014 * w - f.raise * 0.26, z = 0.34 - f.kick * 0.09 - a * 0.05
      eye.updateMatrixWorld(); f.root.position.set(-x, y, -z).applyMatrix4(eye.matrixWorld); f.root.quaternion.copy(eye.quaternion).multiply(_q.setFromAxisAngle(UP, Math.PI + f.sway.x * 0.9 + (c.sprinting ? 0.35 * (1 - a) : 0))).multiply(_q.setFromAxisAngle(RIGHT, -f.kick * 0.32 + f.raise * 0.85 + noise2(f.bob * 0.4, 3) * 0.008 * (1 - a))); f.on = p.local && !p.bot && c.alive && !(gun.o.kind === 'sniper' && a > 0.85) && cam.mode === 'first' && !cam.inShot
      const zoom = 1 + (gun.o.zoom - 1) * a; if (zoom > 1.001) { cam.three.fov = Math.atan(Math.tan((cam.o.fov ?? 74) * Math.PI / 360) / zoom) * 360 / Math.PI; cam.three.updateProjectionMatrix() }
    }
  },
  sceneStart(g) {
    g.on('view', (rig: CameraRig) => { for (const e of g.entities) { const f = (e as Character)._fp; if (f) f.root.visible = f.on && (e as Character).player?.camera === rig } })
    // Somebody takes over a character in the middle of a game, or leaves it to the computer.
    for (const what of ['join', 'leave']) g.on(what, (p: Player) => { const c = p.entity as Character | undefined; if (c instanceof Character && c.gun) c._carry() })
    g.on('fire', (c: Character, gun: Gun) => { if (!(gun instanceof Gun)) return; const f = c._fp?.on ? c._fp : undefined, o = gun.o; if (f) f.kick = Math.min(1.6, f.kick + 0.35 + o.recoil * 0.25); if (o.kind === 'melee') return; const p = f ? _v.set(0, 0.05, gun.muzzle).applyQuaternion(f.root.quaternion).add(f.root.position).clone() : c.part('right', new Vector3()).addScaledVector(c.aim, gun.muzzle); g.fx?.('muzzle', p, { dir: c.aim, color: o.color, scale: 0.6 + o.recoil * 0.2 }); if (!o.speed && !o.color && o.kind !== 'laser') g.fx?.('shell', p.clone().addScaledVector(c.aim, -gun.muzzle * 0.7), { dir: c.right }); if (!f && c.can('shoot')) c.play(['rifle', 'shotgun', 'sniper', 'smg'].includes(o.kind) ? 'rifle_shoot' : 'shoot', { upper: 1, speed: 1.4, fade: 0.05 }) })
  },
}
const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0)
