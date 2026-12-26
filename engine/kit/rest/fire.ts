// A fire one is glad to see: a ring of stones with logs in it that smoulders until somebody lights it, and then burns, warms the ground round it and shows from far away.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import type { Effect } from '../../fx/effects'
import type { FxRecipeOptions } from '../../fx/recipe'
import type { RecipeOptions } from '../../audio/dsp'
import type { Sculpture } from '../../render/sculpt'

const models = new WeakMap<Game, Sculpture>()
/** Stones, ash and a cone of logs, 1.4 m across. */
export function campfire(g: Game): Sculpture {
  let m = models.get(g); if (!m) models.set(g, m = g.model((m) => {
    m.paint('#2f2a28', 'stone'); m.ball(0.5, 14).scale(1, 0.1, 1).at(0, 0.02, 0).noise(0.03, 5); m.paint('#8c857c', 'stone'); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + m.rng.range(-0.1, 0.1); m.rock(m.rng.range(0.26, 0.36), m.rng.range(0.2, 0.3)).turn(0, a, 0).at(Math.sin(a) * 0.62, 0.08, Math.cos(a) * 0.62) }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; m.paint(i % 2 ? '#5b4130' : '#6d4e37', 'wood'); m.cylinder(0.062, 0.78, { top: 0.05, sides: 7 }).noise(0.008, 9).turn(0.62, 0, 0).at(0, 0.3, -0.2).turn(0, a, 0) } m.paint('#4a352a', 'wood'); m.cylinder(0.07, 0.9, { sides: 7 }).turn(0, 0.5, Math.PI / 2).at(0.05, 0.1, 0.05)
  }, { shape: 'none', wobble: 0.01 })); return m
}
/** Seen when a fire is lit: a gust of flame, sparks that climb, light that runs out over the ground. */
export const KINDLE: FxRecipeOptions = { about: 'A fire catches', color: '#ff9a3c', sfx: 'flame', where: 'feet', light: { color: '#ffb868', power: 3.4, range: 16, seconds: 1.1, h: 1 }, shake: 0.12, bend: 1.4, layers: [
  { decal: 'wave', size: [0.6, 9], life: 0.9, power: [1.5, 0], alpha: [0.9, 0], color: '#ffb45a' }, { sprite: 'glow', life: 0.5, size: [2.4, 4.4], power: [1.3, 0], color: '#ff8a34', vary: 0, h: 0.7 }, { sprite: 'flame', count: 16, life: [0.4, 0.85], turn: 'up', tall: 1.6, shape: 'disc', r: 0.35, go: 'up', spread: 0.5, speed: [2, 5], drag: 2, size: [[0, 0.5], [0.3, 1.3], [1, 0.2]], power: [[0, 2], [1, 0.8]], color: ['#ffb43a', '#ff7a1c'] },
  { sprite: 'dot', count: 46, delay: [0, 0.35], life: [1.1, 2.6], shape: 'disc', r: 0.4, go: 'up', spread: 0.5, speed: [2.5, 7], drag: 1, gravity: -0.4, swirl: 6, size: [[0, 0.05], [1, 0.015]], power: [[0, 5], [0.7, 3], [1, 0]], color: ['#ffc060', '#ff5a14'] },
] }
/** Embers under ash, and a thread of smoke: here a fire could burn. */
export const SMOULDER: FxRecipeOptions = { about: 'Embers under ash', color: '#ff6a24', loop: true, where: 'feet', light: { color: '#ff7a34', power: 0.25, range: 3, h: 0.3 }, layers: [
  { sprite: 'wisp', rate: 3, life: [2, 3.2], h: 0.35, shape: 'disc', r: 0.12, go: 'up', spread: 0.15, speed: [0.5, 0.8], drag: 0.2, wind: 1, size: [0.16, 0.9], color: ['#a39d98', '#c8c2bc'], alpha: [[0, 0], [0.2, 0.4], [1, 0]], spin: 0.3 }, { sprite: 'glow', rate: 4, life: 0.8, size: [0.5, 0.7], power: 0.5, color: '#ff4a12', alpha: [0, 0.9, 0], h: 0.15 }, { sprite: 'dot', rate: 1.2, life: [0.9, 1.6], h: 0.2, shape: 'disc', r: 0.2, go: 'up', speed: [0.3, 0.7], size: 0.02, power: [3, 0], color: '#ff8a3a', wind: 1 },
] }
/** Somebody sinks down beside it, and all is well for a moment. */
export const RESTS: RecipeOptions = { volume: 0.3, room: 0.4, layers: [{ wave: 'sine', freq: 'D4', to: 'D4', seconds: 1.8, attack: 0.5, hold: 0.3, fade: 2, unison: [3, 0.08], wide: 0.6, volume: 0.5 }, { wave: 'sine', freq: 'A4', delay: 0.35, seconds: 1.7, attack: 0.5, hold: 0.2, fade: 2, unison: [3, 0.08], wide: 0.6, volume: 0.42 }, { body: 'bar', freq: 'F#5', delay: 0.8, seconds: 1.2, ring: 1, volume: 0.35 }] }

/** What burns there, or smoulders. */
export class Flame {
  private fx?: Effect; private warm?: { stop?(): void }
  constructor(readonly g: Game, readonly e: Entity, readonly size: number, readonly color: string | undefined, /** Metres over its foot. */ readonly up: number) { if (!g.fx.names().includes('_kindle')) { g.fx.define('_kindle', KINDLE); g.fx.define('_smoulder', SMOULDER) } }
  private get at() { return new Vector3(this.e.pos.x, this.e.pos.y + this.up, this.e.pos.z) }
  burn(fresh: boolean) { const { g, e, size, color, at } = this; this.out(); if (fresh) { g.fx('_kindle', at, { scale: size, color }); if (g.assets.has('sfx', 'fire_ignite')) g.sfx?.('fire_ignite', { at: e, volume: 0.8 }) } this.fx = g.fx('fire', at, { scale: size, color }) }
  ash() { this.out(); this.fx = this.g.fx('_smoulder', this.at, { scale: this.size, color: this.color, sfx: false }) }
  out() { this.fx?.stop(); this.fx = undefined }
}
