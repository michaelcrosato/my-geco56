// Guns, first-person hands and torches.
import { Box3, Mesh, Object3D, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail, pickNamed } from '../core/errors'
import { clamp, type Tint } from '../core/math'
import { Character } from '../char/character'
import { Entity, shows } from '../core/entity'
import { finishSculpt, Maker, Sculpture } from '../render/sculpt'
import type { Player } from '../input/input'
import type { CameraRig } from '../render/camera'
import type { SleeveOptions } from './arms'
import { FirstPerson, type Gesture, type Held } from './view'
import { Torch, type TorchOptions } from './torch'
import { deedsFrame, deedsReady, deedsStart, deedsTick, installDeeds } from './deeds'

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
  /** Sleeves, gloves and skin of the arms in first person: { sleeve: '#2f3d2c', glove: '#26231f' }; false for none. Default what the character wears. */
  arms?: SleeveOptions
  /** Runs for everything it hits. */
  hit?: (target: any, point: Vector3) => void
  /** Adds to its model before it is taken in hand: a lamp, a gauge, a strap. fit: (model) => { model.add(lamp) }. */
  fit?: (model: Object3D) => void
}
type Full = Required<Omit<GunOptions, 'model' | 'arms' | 'hit' | 'fit' | 'blast' | 'speed' | 'name' | 'color'>> & GunOptions
const KINDS: Record<GunKind, Omit<Full, 'kind'>> = {
  pistol: { damage: 18, rate: 5, auto: false, mag: 12, ammo: 48, reload: 1.2, spread: 0.018, pellets: 1, recoil: 1.15, zoom: 1.25, push: 2.6, sfx: 'pistol', range: 80 },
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
/** A gun in somebody's hands. */
export class Gun {
  readonly o: Full; loaded: number; spare: number
  /** Seconds until it can fire again. */ cool = 0
  /** Seconds left of reloading. */ reloading = 0
  /** Current scatter from firing fast, 0..1. */ heat = 0; /** @internal When it was fired last, in seconds of the game. */ shotAt = -9
  readonly name: string
  constructor(readonly g: Game, readonly owner: Character, o: GunOptions, readonly view: Object3D) { this.o = { ...pickNamed(KINDS, o.kind ?? 'pistol', 'gun kind', 'hero.arm()'), ...o, kind: o.kind ?? 'pistol' } as Full; this.loaded = this.o.mag; this.spare = this.o.ammo; this.name = o.name ?? this.o.kind[0].toUpperCase() + this.o.kind.slice(1) }
  /** @internal */ get muzzle() { return MUZZLE[this.o.kind] ?? 0.5 }
  /** Fires if it can. */
  fire(aim: Vector3, from: Vector3, aiming = false): boolean {
    const o = this.o, g = this.g, w = this.owner; if (this.cool > 0 || this.reloading > 0) return false
    if (o.mag > 0 && this.loaded <= 0) { this.cool = 0.25; g.sfx?.('gun_empty', { at: w, volume: 0.5 }); this.load(); return false }
    this.cool = 1 / o.rate; if (o.mag > 0) this.loaded--; if (o.kind !== 'melee') { this.shotAt = g.time; w._rules.fires?.(o.recoil) }
    const wide = (o.spread * (aiming ? 0.3 : 1) * (1 + this.heat * 1.6) * (w.pacing > 3 && !aiming ? 1.5 : 1)); this.heat = Math.min(1, this.heat + 0.12 * Math.max(0.4, o.recoil * 0.5))
    if (o.kind === 'melee') { w.strike({ damage: o.damage, range: o.range, arc: 1.4, push: o.push, at: 0.15, recover: 0.4, lunge: 0.3, sfx: o.sfx, hit: (e) => { w._fp?.stick(); o.hit?.(e, e.pos) } }); w.emit('fire', this); return true }
    for (let i = 0; i < o.pellets; i++) g.shoot({ from: w, pos: from, dir: aim, spread: wide, damage: o.damage, push: o.push / Math.sqrt(o.pellets), speed: o.speed ?? 0, range: o.range, blast: o.blast, color: o.color, life: o.speed ? o.range / o.speed : undefined, gravity: o.kind === 'launcher' ? 0.25 : o.kind === 'crossbow' ? 0.18 : 0, r: o.speed ? (o.kind === 'flame' ? 0.4 : 0.1) : 0.03, fx: o.kind === 'flame' ? 'fire_hit' : undefined, sfx: i ? false : o.sfx, hit: o.hit, model: undefined })
    w.emit('fire', this); g.emit('noise', w.pos, o.kind === 'crossbow' ? 6 : 34, w); return true
  }
  /** Reloads if there is something to put in. */
  load() { const o = this.o; if (this.reloading > 0 || o.mag <= 0 || this.loaded >= o.mag || this.spare <= 0) return false; this.reloading = o.reload; this.g.sfx?.('reload', { at: this.owner, volume: 0.6 }); if (this.owner.can('reload')) this.owner.play('reload', { upper: 1, seconds: o.reload }); this.owner.emit('reload', this); return true }
  /** @internal */ tick(dt: number) { this.cool -= dt; this.heat = Math.max(0, this.heat - dt * 1.7); if (this.reloading > 0 && (this.reloading -= dt) <= 0) { const n = Math.min(this.o.mag - this.loaded, this.spare); this.loaded += n; this.spare -= n; this.owner.emit('loaded', this) } }
  /** Adds spare shots. */ give(n: number) { this.spare += n }
}
const MUZZLE: Record<GunKind, number> = { pistol: 0.165, revolver: 0.235, smg: 0.42, rifle: 0.62, shotgun: 0.62, sniper: 0.86, launcher: 0.6, laser: 0.47, plasma: 0.47, flame: 0.47, crossbow: 0.44, melee: 0.4 }
/** Metres from the grip up to the line of sight. */
const SIGHT: Partial<Record<GunKind, number>> = { pistol: 0.068, revolver: 0.079, shotgun: 0.074, sniper: 0.112, rifle: 0.108, smg: 0.108, launcher: 0.15, crossbow: 0.085 }
/** How hands take it: a pistol in one, a rifle in two. */
const kindOf = (gun: Gun) => gun.o.kind === 'melee' ? 'one' : gun.o.kind === 'pistol' || gun.o.kind === 'revolver' ? 'gun' : 'long'
/** Guns built from pieces, barrel along +Z, grip at the origin. What moves is a part: slide, mag, pump. */
function buildGun(kind: GunKind, color?: Tint) {
  const m = new Maker(4), dark = '#3a3e45', steel = '#5b616b', mid = '#7c838e', glow = color ?? '#5fe3ff', lie = Math.PI / 2
  const grip = (c = '#2a2c30', mat = 'rubber') => { m.paint(c, mat as any); m.group(() => { m.box(0.03, 0.105, 0.046, 0.011).at(0, -0.05, 0); m.row(8, 0.009, () => m.box(0.0325, 0.0035, 0.036, 0.001), 'y').at(0, -0.05, 0) }).turn(0.29).at(0, 0.004, -0.008) }
  const guard = () => { m.paint(dark, 'metal'); m.tube([[0, 0.004, 0.066], [0, -0.022, 0.064], [0, -0.03, 0.048], [0, -0.026, 0.022]], 0.0032); m.tube([[0, 0.004, 0.036], [0, -0.012, 0.041], [0, -0.02, 0.038]], 0.0026) }
  const mag = (w: number, h: number, d: number, at: [number, number, number], lean: number, c = steel) => m.part('mag', [0, 0, 0], () => { m.paint(c, 'metal'); m.box(w, h, d, 0.004).turn(lean).at(...at); m.paint('#c79a4a', 'metal'); m.cylinder(0.0045, d * 0.72).turn(lie + lean).at(at[0], at[1] + h * 0.5, at[2] + lean * h * 0.5) })
  const screws = (list: [number, number][], x: number) => m.both(() => { m.paint(dark, 'metal'); for (const [y, z] of list) m.cylinder(0.0032, 0.003, { sides: 8 }).turn(0, 0, lie).at(x, y, z) })
  switch (kind) {
    case 'pistol': grip(); guard(); m.paint(dark, 'metal'); m.box(0.027, 0.022, 0.158, 0.005).at(0, 0.016, 0.05); m.box(0.02, 0.012, 0.05, 0.003).at(0, 0.003, 0.098); m.cylinder(0.0062, 0.02).turn(lie).at(0, 0.043, 0.152); screws([[0.016, 0.02], [0.016, 0.052]], 0.0138)
      m.part('slide', [0, 0, 0], () => { m.paint(steel, 'metal'); m.box(0.0265, 0.031, 0.19, 0.006).at(0, 0.0425, 0.058); m.box(0.017, 0.006, 0.186, 0.002).at(0, 0.0575, 0.058); m.paint(dark, 'metal'); m.row(7, 0.0052, () => m.box(0.0276, 0.021, 0.0018, 0), 'z').at(0, 0.041, -0.012); m.box(0.012, 0.004, 0.032, 0.001).at(-0.006, 0.0572, 0.062); m.box(0.004, 0.008, 0.008, 0.001).at(0, 0.0635, 0.142); m.both(() => m.box(0.006, 0.009, 0.007, 0.001).at(0.0065, 0.0635, -0.028)); m.paint('#8dffb0', 'glow'); m.cylinder(0.0013, 0.001).turn(lie).at(0, 0.0655, 0.1375) }); mag(0.022, 0.1, 0.034, [0, -0.052, -0.022], 0.29); break
    case 'revolver': grip('#4a2a17', 'wood'); guard(); m.paint(steel, 'metal'); m.box(0.02, 0.05, 0.088, 0.006).at(0, 0.03, 0.026); m.box(0.016, 0.012, 0.06, 0.003).at(0, 0.064, 0.03); m.paint(mid, 'metal'); m.cylinder(0.0205, 0.044, { sides: 18 }).turn(lie).at(0, 0.036, 0.042); m.paint(dark, 'metal'); m.around(6, 0.0125, () => m.cylinder(0.0046, 0.0465)).turn(lie).at(0, 0.036, 0.044); m.paint(steel, 'metal'); m.cylinder(0.0098, 0.16).turn(lie).at(0, 0.05, 0.15); m.box(0.011, 0.014, 0.15, 0.003).at(0, 0.034, 0.145); m.box(0.008, 0.007, 0.155, 0.001).at(0, 0.063, 0.145); m.box(0.0035, 0.013, 0.013, 0.001).at(0, 0.071, 0.216); m.box(0.008, 0.02, 0.012, 0.003).turn(-0.5).at(0, 0.064, -0.018); m.both(() => m.box(0.004, 0.009, 0.005, 0.001).at(0.005, 0.074, -0.002)); break
    case 'shotgun': grip('#1a1b1e'); guard(); m.paint(steel, 'metal'); m.box(0.036, 0.05, 0.2, 0.009).at(0, 0.034, 0.05); m.paint(dark, 'metal'); m.box(0.0375, 0.017, 0.062, 0.003).at(-0.0008, 0.043, 0.052); m.box(0.022, 0.004, 0.07, 0.001).at(0, 0.0085, 0.092); m.paint(steel, 'metal'); m.cylinder(0.0115, 0.47).turn(lie).at(0, 0.052, 0.385); m.cylinder(0.0125, 0.4).turn(lie).at(0, 0.024, 0.345); m.box(0.03, 0.05, 0.012, 0.004).at(0, 0.038, 0.53); m.cylinder(0.003, 0.008).at(0, 0.067, 0.61); m.box(0.006, 0.006, 0.4, 0.001).at(0, 0.0655, 0.35); screws([[0.02, 0.0], [0.02, 0.1]], 0.018)
      m.part('pump', [0, 0, 0], () => { m.paint('#2a2c30', 'plastic'); m.box(0.042, 0.038, 0.15, 0.013).at(0, 0.022, 0.31); m.row(9, 0.014, () => m.box(0.0435, 0.034, 0.004, 0.002), 'z').at(0, 0.021, 0.31) }); m.paint('#2a2c30', 'plastic'); m.box(0.032, 0.055, 0.2, 0.013).turn(0.1).at(0, 0.012, -0.155); m.paint('#0d0d0f', 'rubber'); m.box(0.034, 0.1, 0.018, 0.007).at(0, -0.002, -0.262); break
    case 'sniper': case 'rifle': case 'smg': { const L = kind === 'sniper' ? 0.6 : kind === 'rifle' ? 0.36 : 0.18, F = 0.17 + L * 0.42; grip(); guard(); m.paint(dark, 'metal'); m.box(0.032, 0.03, 0.18, 0.006).at(0, 0.018, 0.055); m.paint(steel, 'metal'); m.box(0.034, 0.034, 0.24, 0.008).at(0, 0.05, 0.05); m.paint(dark, 'metal'); m.box(0.0355, 0.014, 0.05, 0.002).at(-0.0005, 0.05, 0.07); m.box(0.02, 0.007, 0.24 + L * 0.5, 0.001).at(0, 0.0705, 0.05 + L * 0.25); m.row(Math.round(13 + L * 24), 0.0135, () => m.box(0.022, 0.006, 0.0068, 0.0008), 'z').at(0, 0.0755, 0.05 + L * 0.25)
      m.paint('#33373d', 'plastic'); m.box(0.044, 0.046, L * 0.62, 0.012).at(0, 0.044, 0.17 + L * 0.31); m.paint('#0b0c0e', 'metal'); m.both(() => m.row(Math.max(2, Math.round(L * 14)), 0.036, () => m.box(0.002, 0.012, 0.022, 0.003), 'z').at(0.0221, 0.044, 0.17 + L * 0.31)); m.paint(steel, 'metal'); m.cylinder(0.0088, L * 0.6).turn(lie).at(0, 0.048, 0.17 + L * 0.8); m.cylinder(0.0125, 0.048, { sides: 14 }).turn(lie).at(0, 0.048, 0.17 + L * 1.1 + 0.01); m.paint(dark, 'metal'); m.row(3, 0.011, () => m.box(0.0265, 0.006, 0.005, 0.001), 'z').at(0, 0.048, 0.17 + L * 1.1 + 0.01); screws([[0.02, 0.0], [0.02, 0.075], [0.05, 0.14]], 0.0172)
      m.part('slide', [0, 0, 0], () => { m.paint(dark, 'metal'); m.box(0.05, 0.007, 0.014, 0.002).at(0, 0.064, -0.056) }); mag(0.022, kind === 'smg' ? 0.15 : 0.13, kind === 'smg' ? 0.034 : 0.058, [0, -0.058, 0.108], kind === 'rifle' ? -0.2 : -0.06); m.paint(dark, 'metal'); m.cylinder(0.013, 0.12).turn(lie).at(0, 0.048, -0.12); m.paint('#33373d', 'plastic'); m.box(0.032, 0.05, 0.11, 0.011).at(0, 0.038, -0.185); m.box(0.03, 0.105, 0.02, 0.007).at(0, 0.018, -0.236); void F
      if (kind === 'sniper') { m.paint(dark, 'metal'); m.cylinder(0.0165, 0.2).turn(lie).at(0, 0.112, 0.06); m.cylinder(0.024, 0.06).turn(lie).at(0, 0.112, 0.18); m.cylinder(0.021, 0.04).turn(lie).at(0, 0.112, -0.05); m.row(2, 0.1, () => m.box(0.02, 0.03, 0.016, 0.003), 'z').at(0, 0.09, 0.06); m.paint('#5a7fa8', 'gloss'); m.cylinder(0.021, 0.003).turn(lie).at(0, 0.112, 0.2095) } else { m.paint(dark, 'metal'); m.box(0.028, 0.01, 0.045, 0.003).at(0, 0.083, 0.045); m.tube([[0.016, 0.086, 0.045], [0.018, 0.108, 0.045], [0.009, 0.126, 0.045], [-0.009, 0.126, 0.045], [-0.018, 0.108, 0.045], [-0.016, 0.086, 0.045]], 0.0032); m.paint('#ff4a30', 'glow'); m.cylinder(0.0011, 0.001).turn(lie).at(0, 0.108, 0.046) } break }
    case 'launcher': grip(); guard(); m.paint('#4a5238', 'paint'); m.cylinder(0.048, 0.62, { sides: 24 }).turn(lie).at(0, 0.075, 0.2); m.paint(dark, 'metal'); for (const [r, d, z] of [[0.056, 0.05, 0.5], [0.056, 0.04, -0.09], [0.051, 0.014, 0.06], [0.051, 0.014, 0.33]]) m.cylinder(r, d, { sides: 24 }).turn(lie).at(0, 0.075, z); m.cylinder(0.041, 0.012).turn(lie).at(0, 0.075, 0.521).color('#060607'); m.box(0.03, 0.03, 0.11, 0.006).at(0, 0.02, 0.06); m.paint('#2a2c30', 'rubber'); m.box(0.034, 0.075, 0.034, 0.011).at(0, -0.01, 0.3); m.paint(dark, 'metal'); m.box(0.012, 0.05, 0.012, 0.002).at(0, 0.142, 0.14); m.tube([[0.014, 0.142, 0.14], [0.014, 0.17, 0.14], [-0.014, 0.17, 0.14], [-0.014, 0.142, 0.14]], 0.002); m.paint('#c8a23a', 'paint'); m.cylinder(0.0485, 0.012, { sides: 24 }).turn(lie).at(0, 0.075, 0.42); break
    case 'crossbow': grip('#4a2a17', 'wood'); guard(); m.paint('#5a351d', 'wood'); m.box(0.036, 0.042, 0.46, 0.011).at(0, 0.03, 0.12); m.box(0.032, 0.06, 0.17, 0.012).turn(0.1).at(0, 0.012, -0.16); m.paint(dark, 'metal'); m.box(0.016, 0.006, 0.4, 0.001).at(0, 0.053, 0.14); m.both(() => m.tube([[0, 0.04, 0.34], [0.11, 0.042, 0.335], [0.2, 0.044, 0.29], [0.26, 0.045, 0.22]], (t) => 0.011 - t * 0.005)); m.paint('#d8cfbb', 'cloth'); m.both(() => m.tube([[0.26, 0.045, 0.22], [0.13, 0.053, 0.135], [0, 0.058, 0.06]], 0.0019)); m.paint('#a98a5c', 'wood'); m.cylinder(0.0042, 0.32).turn(lie).at(0, 0.0605, 0.22); m.paint(mid, 'metal'); m.cone(0.008, 0.035, 6).turn(lie).at(0, 0.0605, 0.395); m.both(() => { m.paint('#7a1d18', 'cloth'); m.box(0.012, 0.0012, 0.045, 0).at(0.007, 0.062, 0.085) }); break
    case 'melee': m.paint('#5a3a20', 'wood'); m.tube([[0, -0.14, -0.012], [0, -0.05, 0.002], [0, 0.08, 0], [0, 0.3, 0.004]], (t) => 0.0165 - Math.sin(t * 3.1) * 0.0025); m.paint('#8d2418', 'paint'); m.plate([[-0.03, -0.028], [0.035, -0.034], [0.085, -0.062], [0.1, 0], [0.088, 0.058], [0.035, 0.03], [-0.03, 0.026]], 0.02).turn(0, -lie, 0).at(0, 0.275, 0.004); m.paint('#8b9099', 'metal'); m.plate([[0.084, -0.064], [0.101, -0.03], [0.106, 0], [0.101, 0.03], [0.087, 0.06], [0.09, 0]], 0.009).turn(0, -lie, 0).at(0, 0.275, 0.004); m.box(0.026, 0.05, 0.034, 0.004).at(0, 0.275, -0.03); break
    default: grip(); guard(); m.paint('#d4d9df', 'gloss'); m.box(0.05, 0.062, 0.27, 0.02).at(0, 0.045, 0.085); m.paint(dark, 'metal'); m.box(0.042, 0.042, 0.15, 0.012).at(0, 0.042, 0.28); m.cylinder(0.017, 0.12).turn(lie).at(0, 0.045, 0.41); m.box(0.02, 0.006, 0.2, 0.001).at(0, 0.079, 0.1); m.paint(glow, 'neon'); m.box(0.052, 0.008, 0.17, 0.003).at(0, 0.05, 0.1); m.row(4, 0.026, () => m.ring(0.021, 0.004).turn(lie), 'z').at(0, 0.045, 0.4); m.part('mag', [0, 0, 0], () => { m.paint(glow, 'neon'); m.cylinder(0.014, 0.07).at(0, -0.02, 0.14); m.paint(dark, 'metal'); m.cylinder(0.017, 0.014).at(0, -0.055, 0.14) })
  }
  return finishSculpt(m, { fade: 0.08, vary: 0.04, shade: 0.55 }, 12)
}
/** The gun as hands and eyes need to know it. */
function heldBy(gun: Gun): Held {
  const o = gun.o, own = typeof o.model === 'string' ? gun.g.assets.meta('model', o.model) : undefined, box = new Box3().setFromObject(gun.view), len = isFinite(box.max.z) ? box.max.z : 0.3, tool = /axe|hammer|bat|club|pipe|crowbar|wrench|mace|shovel|pick/.test(String(o.model ?? 'axe'))
  if (o.kind === 'melee') return { object: gun.view, kind: 'melee', way: tool ? 'tool' : 'blade', sight: 0, muzzle: new Vector3(0, 0.3, 0), tip: own?.tip?.[1] ?? (isFinite(box.max.y) ? box.max.y : 0.4) }
  const z = own?.muzzle ? new Vector3(...(own.muzzle as [number, number, number])) : o.model ? new Vector3(0, 0.05, len) : new Vector3(0, o.kind === 'launcher' ? 0.075 : 0.045, gun.muzzle)
  return { object: gun.view, kind: o.kind, way: o.kind === 'pistol' || o.kind === 'revolver' ? 'gun' : o.kind === 'launcher' ? 'tube' : 'long', muzzle: z, sight: o.model ? Math.max(z.y + 0.03, isFinite(box.max.y) ? box.max.y + 0.004 : 0.08) : SIGHT[o.kind] ?? 0.1 }
}

declare module '../char/character' {
  interface Character {
    /** The guns it carries, and the one in its hands. */ guns: Gun[]; gun?: Gun
    /** Looking down the sights, 0..1. */ aiming: number; /** @internal He goes sideways only as long as he aims. */ _sidles?: boolean
    /** Gives it a gun, which a player's fire, aim, reload, next and prev actions work. */ arm(o: GunOptions | GunKind): Gun
    /** Takes another of its guns in hand. */ draw(gun: Gun | number): void
    /** Gives it a torch that shines where it looks; the light action switches it. */ torch(o?: TorchOptions): Torch
    /** Looks at what it holds, as the action 'inspect' does. */ inspect(): void
    /** Stretches out a free hand, in first person; g.use does it by itself. */ reach(at: Entity | Vector3, way?: 'push' | 'take' | 'climb'): void
    /** Dresses the arms seen in first person: hero.sleeves({ sleeve: '#2f3d2c', glove: '#26231f' }). */ sleeves(o: SleeveOptions): void
    /** Inside a hiding place, see g.hide. */ hiding?: Entity
    /** @internal */ _carry(): void
    /** @internal */ _fp?: FirstPerson; _arms?: SleeveOptions; /** What is in his hand and no gun, for his own eyes. */ _shows?: Held
  }
}

declare module '../game' { interface Game { /** @internal */ torches: Map<Character, Torch>; /** @internal What a player's buttons do with the gun and the light of their character on a step. */ _arms(p: Player, c: Character, dt: number): void } }
export const shooterPlugin: Plugin = {
  name: 'shooter', order: 7,
  install(g) {
    installDeeds(g); g._arms = (p, c, dt) => arms(g, p, c, dt); g.torches = new Map(); const C = Character.prototype as Character
    C.arm = function (this: Character, o: GunOptions | GunKind) {
      const opt = check(typeof o === 'string' ? { kind: o } : o, 'GunOptions', `${this.label}.arm`), kind = opt.kind ?? 'pistol'; pickNamed(KINDS, kind, 'gun kind', 'hero.arm()'); if (opt.arms) this._arms = check(opt.arms, 'SleeveOptions', `${this.label}.arm arms`)
      const m = opt.model, ob = !m ? buildGun(kind, opt.color) : typeof m === 'string' ? g.assets.model(m, 'hero.arm model').root.clone(true) : m instanceof Sculpture ? m.copy() : m; ob.traverse((x) => { if ((x as Mesh).isMesh) x.frustumCulled = false; if (/_lod\d$/.test(x.name)) x.visible = false }); opt.fit?.(ob)
      const gun = new Gun(g, this, opt, ob); (this.guns ??= []).push(gun); this.draw(gun); return gun
    }
    C.draw = function (this: Character, x: Gun | number) {
      const gun = typeof x === 'number' ? this.guns?.[x] : x; if (!gun || !this.guns.includes(gun)) fail(`${this.label}.draw(): it has no such gun.`, `It has ${this.guns?.length ?? 0}. Give it one with ${this.label}.arm('rifle').`); this.gun = gun; gun.reloading = 0; gun.cool = 0.3; this.aiming = 0
      this._carry(); this.emit('draw', gun); g.sfx?.('draw_gun', { at: this, volume: 0.4 })
    }
    C.inspect = function (this: Character) { this._fp?.inspect() }
    C.sleeves = function (this: Character, arms: SleeveOptions) { this._arms = check(arms, 'SleeveOptions', `${this.label}.sleeves`); this._carry() }
    C.reach = function (this: Character, at: Entity | Vector3, way: Gesture = 'take') { if (seeing(this)) { if (!this._fp) this._carry(); this._fp!.reach(at instanceof Entity ? at.pos.clone().setY(at.pos.y + Math.min(1.1, (at as any).height ?? 0.9)) : at, way, way === 'take' && at instanceof Entity ? small(at) : way === 'give' ? this.holding('right')?.clone() : undefined) } }
    // Whoever looks through its eyes sees its hands; everybody else sees the gun in the hand of the model.
    C._carry = function (this: Character) {
      const gun = this.gun, t = g.torches.get(this), first = seeing(this), f = first ? this._fp ??= new FirstPerson(g, this) : this._fp; if (f) { f.on = first; if (first) { f.take(gun ? heldBy(gun) : this._shows, this._arms); f.shine(t && gun?.view !== t.body && (!gun || gun.o.kind !== 'launcher') ? t.body : undefined); if (f.root.parent !== g.scene) g.scene.add(f.root) } else f.root.removeFromParent() }
      if (!first) { if (gun) this._grip('right', gun.view, kindOf(gun), 'gun'); if (t) this._grip('left', t.body, 'one', 'torch') }
    }
    C.torch = function (this: Character, o: TorchOptions = {}) { check(o, 'TorchOptions', 'hero.torch'); g.torches.get(this)?.remove(); const t = new Torch(g, this, o); g.torches.set(this, t); this._carry(); return t }
  },
  tick(g, dt) {
    deedsTick(g); for (const p of g.players) if (p.entity instanceof Character && p.entity.alive) g._arms(p, p.entity, dt)
    for (const [c, t] of g.torches) if (c.alive) t.tick(dt)
    for (const e of g.entities) if (e instanceof Character && e.guns) for (const x of e.guns) x.tick(dt)
  },
  frame(g, dt) {
    deedsFrame(g, g.paused ? 0 : dt)
    for (const t of g.torches.values()) t.frame(dt)
    for (const p of g.players) {
      const near = p.camera.mode === 'first' ? 0.05 : 0.1; if (p.camera.three.near === (near === 0.05 ? 0.1 : 0.05) /* only what the camera brought along, not a game's own */) { p.camera.three.near = near; p.camera.three.updateProjectionMatrix() }
      const c = p.entity as Character | undefined, f = c?._fp; if (!c || !f) continue; const cam = p.camera, gun = c.gun, a = c.aiming * c.aiming * (3 - 2 * c.aiming), t = g.torches.get(c), scoped = gun?.o.kind === 'sniper' && a > 0.85
      f.frame(dt, cam, { aim: gun ? c.aiming : 0, reload: gun?.reloading ?? 0, reloadFor: gun?.o.reload ?? 1, sprint: c.sprinting, lampOn: !!t?.on, empty: !!gun && o_mag(gun) && gun.loaded === 0 && gun.reloading <= 0 }); f.on = seeing(c) && c.alive && !scoped && !cam.inShot && !c.hiding && !g.demo
      const zoom = gun ? 1 + (gun.o.zoom - 1) * a : 1; if (zoom > 1.001) { cam.three.fov = Math.atan(Math.tan((cam.o.fov ?? 74) * Math.PI / 360) / zoom) * 360 / Math.PI; cam.three.updateProjectionMatrix() }
    }
  },
  sceneReady(g) { deedsReady(g) },
  sceneStart(g) {
    deedsStart(g)
    g.on('view', (rig: CameraRig) => { for (const e of g.entities) { const f = (e as Character)._fp; if (f) f.root.visible = f.on && !g.replay?.playing && (e as Character).player?.camera === rig } })
    // Somebody takes over a character in the middle of a game, or leaves it to the computer.
    for (const what of ['join', 'leave']) g.on(what, (p: Player) => { const c = p.entity as Character | undefined; if (c instanceof Character && (c.gun || g.torches.has(c))) c._carry() })
    g.on('fire', shows((c: Character, gun: Gun) => { if (!(gun instanceof Gun)) return; const f = c._fp?.on ? c._fp : undefined, o = gun.o; if (o.kind === 'melee') { f?.strike(); return } f?.fire(o.recoil, c.aiming); const p = f ? f.muzzle(new Vector3()) : c.part('right', new Vector3()).addScaledVector(c.aim, gun.muzzle); g.fx?.('muzzle', p, { dir: c.aim, color: o.color, scale: (0.6 + o.recoil * 0.2) * (f ? 0.42 : 1) }); if (!o.speed && !o.color && o.kind !== 'laser') g.fx?.('shell', p.clone().addScaledVector(c.aim, -gun.muzzle * 0.7), { dir: c.right, scale: f ? 0.45 : 1 }); if (!f && !c._bodied /* else he holds it up and it jumps in his hands: fires() */ && c.can('shoot')) c.play(['rifle', 'shotgun', 'sniper', 'smg'].includes(o.kind) ? 'rifle_shoot' : 'shoot', { upper: 1, speed: 1.4, fade: 0.05 }) }))
  },
}
/** Whoever is seen from behind and has his gun up looks where the camera looks and goes sideways, as long as that lasts: nobody aims over his shoulder. */
function sidles(c: Character, on: boolean) { if (on ? !c.strafe && c._bodied && c.player!.input.view === 'third' : c._sidles) { c.strafe = c._sidles = on } }
/** What a player's buttons do with the light and the gun of their character on a step. */
function arms(g: Game, p: Player, c: Character, dt: number) {
  const i = p.input, has = (a: string) => g.inputs.index.has(a), t = g.torches.get(c); i._own = true
  if (t && has('light') && i.pressed('light')) t.toggle(); if (has('inspect') && i.pressed('inspect')) c.inspect()
  if (c.gun && c.steers) {
    const gun = c.gun, o = gun.o, aim = has('aim') && i.down('aim') && gun.reloading <= 0 && !c.sprinting; c.aiming = clamp(c.aiming + (aim ? dt : -dt) * 6.5); c.pace = aim ? 0.6 : 1; sidles(c, aim || g.time - gun.shotAt < 0.8 && !c.sprinting)
    if (has('fire') && c.rooted <= 0 && (o.auto ? i.down('fire') : i.pressed('fire', 0.12))) { const eye = c.eyes, dir = c.aim; if (gun.fire(dir, eye.clone().addScaledVector(dir, 0.35), c.aiming > 0.5)) { p.camera.kick(0.017 * o.recoil * (c.aiming > 0.5 ? 0.7 : 1), (g.rng.next() - 0.5) * 0.008 * o.recoil); i.rumble(Math.min(1, 0.25 * o.recoil), 0.08) } }
    if (has('reload') && i.pressed('reload')) gun.load()
    const step = (has('next') && i.pressed('next') ? 1 : 0) - (has('prev') && i.pressed('prev') ? 1 : 0); if (step && c.guns.length > 1) c.draw(c.guns[(c.guns.indexOf(gun) + step + c.guns.length) % c.guns.length])
  } i._own = false
}
/** A likeness of what is small enough for a hand, to bring it along. */
function small(e: Entity) { const b = new Box3().setFromObject(e._ob), s = b.getSize(new Vector3()), n = Math.max(s.x, s.y, s.z); if (!(n > 0.01 && n < 0.42)) return; const o = new Object3D(), c = e._ob.clone(true); c.position.set(0, 0, 0).sub(b.getCenter(new Vector3()).sub(e._ob.position)); c.traverse((x) => { x.frustumCulled = false; x.castShadow = false }); o.add(c); return o }
/** The slide stays back on an empty magazine. */
const o_mag = (gun: Gun) => gun.o.mag > 0 && (gun.o.kind === 'pistol' || gun.o.kind === 'smg' || gun.o.kind === 'rifle')
/** Does somebody at this machine look through its eyes? */
const seeing = (c: Character) => { const p = c.player; return !!p?.local && !p.bot && p.camera.mode === 'first' }
