// What other kits have to know of bags, without knowing bags: whose there is, and what can be in one.
import type { Object3D } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'

/** One sort of thing, as a kit or a game describes it. */
export interface BagItemOptions {
  /** What players read. Default: its name. */ label?: string
  /** One or two lines about it. */ text?: string
  /** Its picture: an icon by name. */ icon?: string
  /** Or what it looks like: a library model, a g.model, or a function that gives a three.js object. Its picture is taken from that, and it is seen in the hand. */ model?: any
  /** How many lie in one slot. Default 99; tools 1. */ stack?: number
  /** What it is worth: that is what a shop asks for it. */ price?: number
  /** Share of that which a shop gives for one. Default 0.5; for what grows on a field 1. */ pays?: number
  /** Using it: gives back that much health. */ heals?: number
  /** Using it, from the bag or with the item button. One is gone afterwards, unless it returns false. */ use?: (who: any) => unknown
  /** What it is good for in a hand: 'dig', 'water', 'chop' … A kit or your own code asks for the word: bag.tool('chop', who). */ tool?: string
  /** How much better it is than a plain one: 3 takes three squares, three times the harm. Default 1. */ power?: number
  /** What it belongs to: the crop of a bag of seeds, the lock of a key. */ of?: string
  /** False: it is not seen in a hand. Or how it lies there: { rot, pos, scale }. */ hold?: false | { rot?: [number, number, number]; pos?: [number, number, number]; scale?: number }
}
/** A sort of thing as bags know it. */
export interface BagItem extends BagItemOptions { id: string; label: string; stack: number; /** @internal Is it of any use just now? For the computer when it shops. */ now?(): boolean; /** @internal It is set down in the world by whoever has it in his hand: furniture. */ stands?: boolean }
/** Some of one sort. */
export interface Stack { id: string; n: number }
/** What a slot holds, with what is known of it. */
export interface Holding extends Stack { item: BagItem; /** What is seen in the hand. */ model(): Object3D | undefined }
export interface BagLike {
  held(who?: Entity): Holding | undefined; tool(word: string, who?: Entity): Holding | undefined; knows(word: string): boolean; all(word: string): Holding[]
  add(id: string | Record<string, number>, n?: number): number; take(what: string | Record<string, number>, n?: number): boolean; count(id: string): number
  /** Money, and whether there is any in this game. */ readonly money: number; readonly rich: boolean
  /** How many more of it find room. */ room(id: string): number
  /** Puts things in; what finds no room lies at that place, and he is told. */ give(who: Entity | undefined, what: Record<string, number>, at?: { x: number; y: number; z: number }): number
  /** Lights the slot of a thing for as long as it is at work. Gives what puts the light back, if it was elsewhere. */ lends(id: string, who: Entity): (() => void) | undefined
}

/** What is kept of a bag: its slots, money, the slot that is lit, the works it has ever had a tool for. */
export interface BagNote { s?: ([string, number] | 0)[]; m?: number; l?: number; h?: string[] }

interface Shelf { items: Map<string, BagItem>; /** Names that nobody has described so far. */ guessed: Set<string>; of: (who?: Entity) => BagLike | undefined }
const shelves = new WeakMap<Game, Shelf>()
export const shelfOf = (g: Game): Shelf => { let s = shelves.get(g); if (!s) shelves.set(g, s = { items: new Map(), guessed: new Set(), of: () => undefined }); return s }
export const noShelf = (g: Game) => { shelves.delete(g) }
/** The bag of somebody, or the one that all share. */
export const bagOf = (g: Game, who?: Entity): BagLike | undefined => shelfOf(g).of(who)
/** Sorts of things that a kit brings along. What the game says of one counts more. */
export function learn(g: Game, all: Record<string, BagItemOptions & Pick<BagItem, 'now' | 'stands'>>) { const { items, guessed } = shelfOf(g); for (const [id, o] of Object.entries(all)) items.set(id, { label: id, stack: 99, ...o, ...(guessed.delete(id) ? {} : items.get(id)), id } as BagItem) }
