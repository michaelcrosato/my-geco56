// Every number of the game that is worth turning.
import type { CreatureLookOptions } from 'geco'

export interface Animal { id: string; name: string; look: CreatureLookOptions; tall: number; weight: number; speed: number; shove: number; jump: number; perk: string; text: string }
const round = { width: 1.3, legs: 0.72, arms: 0.95, armWidth: 1.25, legWidth: 1.35, eyes: 1.12 }
export const ANIMALS: Animal[] = [
  { id: 'panda', name: 'Bao', tall: 1.5, weight: 1.12, speed: 5.3, shove: 1.06, jump: 1.5, perk: 'brace', text: 'The rock. Charging a shove braces him twice as well.', look: { kind: 'panda', sizes: { ...round } } },
  { id: 'fox', name: 'Kitsu', tall: 1.42, weight: 0.88, speed: 6.3, shove: 0.94, jump: 1.7, perk: 'dash', text: 'Quick feet. Her dash is ready again in half the time.', look: { kind: 'fox', sizes: { ...round, tail: 1.2, width: 1.18 } } },
  { id: 'penguin', name: 'Pip', tall: 1.42, weight: 0.98, speed: 5.6, shove: 1, jump: 1.45, perk: 'ice', text: 'Born on ice. Never slips, whatever is underfoot.', look: { kind: 'penguin', sizes: { ...round, legs: 0.7, arms: 1.1 } } },
  { id: 'frog', name: 'Kero', tall: 1.32, weight: 0.84, speed: 5.8, shove: 0.94, jump: 2.4, perk: 'flop', text: 'Highest jump, widest belly flop.', look: { kind: 'frog', plan: 'biped', legs: 2, arms: 'normal', sizes: { ...round, legs: 0.8, eyes: 1.3 } } },
  { id: 'rabbit', name: 'Mimi', tall: 1.5, weight: 0.8, speed: 6.1, shove: 0.92, jump: 1.7, perk: 'jump', text: 'Light as mochi. Can jump again in mid-air.', look: { kind: 'rabbit', sizes: { ...round, width: 1.2, feet: 1.2 } } },
  { id: 'pig', name: 'Tonko', tall: 1.42, weight: 1.15, speed: 5.1, shove: 1.08, jump: 1.4, perk: 'belly', text: 'Never late for lunch. Starts every round one dumpling up.', look: { kind: 'pig', sizes: { ...round, width: 1.35 } } },
  { id: 'raccoon', name: 'Tanu', tall: 1.44, weight: 1, speed: 5.6, shove: 1, jump: 1.6, perk: 'steal', text: 'Light fingers. Her big shoves steal the dumpling, not just spill it.', look: { kind: 'raccoon', sizes: { ...round, tail: 1.2 } } },
  { id: 'elephant', name: 'Momo', tall: 1.62, weight: 1.36, speed: 4.75, shove: 1.18, jump: 1.2, perk: 'heavy', text: 'The heaviest of all. Islands lean when he yawns.', look: { kind: 'elephant', plan: 'biped', legs: 2, arms: 'normal', feet: 'round', color: '#86aede', sizes: { ...round, ears: 1.05, width: 1.32 } } },
]
export const animal = (id?: string) => ANIMALS.find((a) => a.id === id)

/** Hats are earned: knock-offs and matches won on this device. */
export const HATS: { id: string; label: string; kos?: number; wins?: number }[] = [
  { id: 'none', label: 'No hat' }, { id: 'flower', label: 'Blossom' }, { id: 'party', label: 'Party cone', kos: 3 }, { id: 'beanie', label: 'Beanie', kos: 8 }, { id: 'chef', label: 'Dumpling chef', kos: 15 }, { id: 'headphones', label: 'Headphones', wins: 1 },
  { id: 'cowboy', label: 'Cowboy', kos: 25 }, { id: 'viking', label: 'Viking', wins: 3 }, { id: 'wizard', label: 'Wizard', kos: 50 }, { id: 'crown', label: 'Yokozuna crown', wins: 6 },
]
export const COLORS = ['#ff4b3e', '#2f8bff', '#ffc21f', '#35c46a']

export const MOVE = {
  /** Seconds to wind up a full shove. */ wind: 0.75, cool: 0.4, tap: 0.22,
  range: 1.0, arc: 2.1, push: [2.2, 6], lift: [0.9, 2.5],
  /** Each belly adds this much. */ tall: 0.13, weight: 0.17, slow: 0.055, strong: 0.09, most: 4,
  brace: 0.72, flop: { r: 2.5, push: 7.5, lift: 4 },
}
export type ItemId = 'dumpling' | 'chili' | 'fan' | 'cloud' | 'potato' | 'snow'
export const ITEMS: Record<ItemId, { label: string; icon: string; color: string; share: number; seconds?: number; uses?: number; tip: string }> = {
  dumpling: { label: 'Dumpling', icon: 'dumpling_bao', color: '#fff0d2', share: 7, tip: 'Grow! Heavier, stronger, a little slower.' },
  chili: { label: 'Hot chili', icon: 'chili', color: '#ff4a26', share: 2.2, seconds: 7, tip: 'Run hot: faster, and every shove is a full one.' },
  fan: { label: 'Storm fan', icon: 'fan', color: '#59d6c2', share: 2.2, uses: 3, tip: 'Three shoves become long gusts of wind.' },
  cloud: { label: 'Lucky cloud', icon: 'cloud', color: '#cfe6ff', share: 1.6, tip: 'Catches you once when you fall.' },
  potato: { label: 'Hot potato', icon: 'bomb', color: '#c98a4b', share: 1.8, seconds: 6.5, tip: 'It will blow. Bump somebody to hand it over!' },
  snow: { label: 'Snow cone', icon: 'ice_cream_cone', color: '#8fe0ff', share: 2, uses: 2, tip: 'Two shoves freeze whoever they hit.' },
}
export const SKILL: Record<string, number> = { Easy: 0.25, Normal: 0.55, Hard: 0.88 }
