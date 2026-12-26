// Who comes: the foes that are there from the start, what can be said about a foe, and what of it the rules need.
import type { CreatureKind, CreatureLookOptions } from '../../char/creature'
import type { Entity } from '../../core/entity'
import type { Body } from './ranks'
import type { FoePhaseOptions } from './phases'
import { t } from '../../ui/lines'

export type FoeName = 'grunt' | 'runner' | 'swarm' | 'brute' | 'shell' | 'bat' | 'healer' | 'ghost' | 'slime' | 'warlord' | 'drake'
export interface FoeOptions {
  /** One of the ready foes: grunt runner swarm brute shell bat healer ghost slime, bosses warlord drake. Default: the key, if it is one of these names. */ like?: FoeName
  /** Its look: a kind of creature, a description of one, or a library character. */ model?: CreatureKind | CreatureLookOptions | string
  /** Or makes it yourself: (at) => g.character(…). Give it hp. */ make?: (at: [number, number, number]) => Entity
  label?: string
  /** One line about it, for the first time it comes. */ text?: string
  hp?: number
  /** Metres per second. */ speed?: number
  /** Money for beating it. */ pay?: number
  /** Lives it costs when it gets through. Default 1. */ harm?: number
  /** Share of the damage it shrugs off, 0 to 0.9. Magic, fire and lightning go through. */ armour?: number
  /** Flies this many metres high: cannons cannot hit it. */ fly?: number
  /** Metres tall. Default for the ready ones: as large as their road allows, for they are seen from above. */ tall?: number
  /** Colour of the ring at its feet, and of its body unless it has a model of its own. */ color?: string
  /** What cannot be done to it: ['slow', 'freeze']. */ immune?: ('burn' | 'poison' | 'slow' | 'freeze' | 'stun')[]
  /** Breaks into others when beaten: ['swarm', 3]. */ splits?: [string, number]
  /** Heals those around it: [metres, health per second]. */ heals?: [number, number]
  /** What it does as its health goes down: [{ at: 0.5, title: 'To me!', calls: '4 grunt' }, { at: 0.25, speed: 1.8 }]. The ready bosses have some; [] takes them away. */ phases?: FoePhaseOptions[]
  /** Comes with an entrance and a bar of its own. */ boss?: boolean
  /** Your own values, copied to foe.data. */ data?: Record<string, any>
}
/** @internal A foe as the rules know it: every number there. */
export interface Foe { label: string; text: string; model?: FoeOptions['model']; make?: FoeOptions['make']; hp: number; speed: number; pay: number; harm: number; armour: number; fly: number; tall: number; color: string; immune?: FoeOptions['immune']; splits?: [string, number]; heals?: [number, number]; phases: FoePhaseOptions[]; boss: boolean; signs: string[]; own: boolean; tint: boolean; data?: any; body: Body }

const P = (label: string, text: string, model: FoeOptions['model'], color: string, hp: number, speed: number, pay: number, tall: number, more: FoeOptions = {}): FoeOptions => ({ label, text, model, color, hp, speed, pay, tall, ...more })
export const FOES: Record<FoeName, FoeOptions> = {
  grunt: P(t`Grunt`, t`Marches straight on.`, { kind: 'imp', horns: 'devil', ears: 'fox', pattern: 'mask', belly: 'patch', teeth: 'fangs', mouth: 'jagged', lids: -0.4, tail: 'curl', extra: ['brows', 'claws'], colors: { main: '#e8483a', belly: '#ffcf9a', second: '#6e1a22', horns: '#fff0d0' } }, '#ff5a4a', 42, 1.25, 6, 0.95), runner: P(t`Runner`, t`Very fast. Slow it down.`, { kind: 'wolf', pattern: 'back', ears: 'fox', tail: 'bushy', tuft: 'mohawk', teeth: 'sharp', lids: -0.5, colors: { main: '#e8a838', belly: '#fff2cf', second: '#6b3a1a' } }, '#ffd23f', 32, 2.35, 6, 0.82),
  swarm: P(t`Swarm`, t`Weak, but many. Blasts work.`, { kind: 'spider', pattern: 'stripes', eyes: 'big', eyeCount: 4, extra: ['fangs'], colors: { main: '#b04fe0', belly: '#f0c8ff', second: '#3c1656' } }, '#e07bff', 15, 1.75, 2, 0.58), brute: P(t`Brute`, t`Slow and very tough.`, { kind: 'golem', pattern: 'moss', spikes: 'plates', hat: 'helmet', eyes: 'glow', lids: -0.5, colors: { main: '#a88a6c', belly: '#ff9a3a', second: '#54402f', eyes: '#ffb83a' } }, '#ff8f3a', 230, 0.82, 16, 1.4, { harm: 2 }),
  shell: P(t`Shellback`, t`Its armour stops arrows. Use magic.`, { kind: 'turtle', spikes: 'plates', hat: 'viking', lids: -0.3, colors: { main: '#7fd48a', belly: '#fff0b8', second: '#2a6a72' } }, '#5fd0a8', 85, 1, 11, 0.95, { armour: 0.65 }), bat: P(t`Bat`, t`Flies: cannons cannot hit it.`, { kind: 'bat', ears: 'long', belly: 'face', eyes: 'big', teeth: 'fangs', mouth: 'smile', colors: { main: '#4a78d8', belly: '#d8ecff', second: '#22315e' } }, '#6fb8ff', 40, 1.75, 8, 0.72, { fly: 1.35 }),
  healer: P(t`Healer`, t`Heals the others. Stop it first.`, { kind: 'mushroom', pattern: 'spots', cheeks: 1, mouth: 'smile', colors: { main: '#f2ffe6', belly: '#fff4d8', second: '#2fae4a' } }, '#7fe07a', 80, 1.1, 13, 0.95, { heals: [2.4, 6] }), ghost: P(t`Ghost`, t`Cold and fire do nothing to it.`, { kind: 'ghost', colors: { main: '#b79cff', second: '#6a48c8' } }, '#c9b8ff', 75, 1.5, 11, 1, { immune: ['slow', 'freeze', 'burn', 'stun'] }),
  slime: P(t`Slime`, t`Bursts into three small ones.`, { kind: 'slime', mouth: 'smile', pattern: 'dots', antennae: 'ball', colors: { main: '#8fd838', belly: '#e8ffb0', second: '#3f7a1c' } }, '#a8e04a', 95, 1.05, 8, 0.95, { splits: ['swarm', 3] }), warlord: P(t`Goblin King`, t`The road shakes under him.`, { kind: 'monster', hat: 'crown', pattern: 'spots', belly: 'patch', horns: 'ram', teeth: 'fangs', lids: -0.6, extra: ['brows', 'claws'], colors: { main: '#5f9a4a', belly: '#e8d89a', second: '#2a4a30', horns: '#f4e6c0' } }, '#ff3b5c', 1500, 0.62, 120, 2.1, { harm: 10, armour: 0.25, boss: true, phases: [{ at: 0.6, title: t`To me!` /* a king of goblins calls his guard */, calls: '4' }, { at: 0.3, title: t`Now he is angry` /* a boss gets faster */, speed: 1.9, seconds: 6 }] }),
  drake: P(t`Dragon`, t`Over walls and cannons it comes.`, { kind: 'dragon', horns: 'dragon', spikes: 'back', belly: 'patch', pattern: 'back', teeth: 'sharp', lids: -0.5, colors: { main: '#d8402a', belly: '#ffd07a', second: '#5a1420', horns: '#fff0d0' } }, '#ff6a2a', 1300, 0.75, 120, 1.9, { harm: 10, fly: 1.5, boss: true, phases: [{ at: 0.66, title: t`Breath of fire` /* a dragon sets towers on fire */, holds: [2, 'fire'] }, { at: 0.33, title: t`Its wings are torn` /* a dragon has to walk now */, text: t`Cannons reach it now.`, fly: 0 }] }),
}
