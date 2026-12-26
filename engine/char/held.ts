// What hands, backs and heads can carry.
import type { Object3D } from 'three'
import { fail } from '../core/errors'
import { Sculpture } from '../render/sculpt'

/** A library model by its name, one of g.model, or a three.js object: its origin is the grip, a blade points up. */
export type Held = string | Sculpture | Object3D
export interface HeldOptions {
  /** 2 is twice as big. */
  scale?: number
  /** Turns it in the hand: [x, y, z] in radians. */
  rot?: [number, number, number]
  /** Moves it in the hand, in metres. */
  pos?: [number, number, number]
}
/** Is it one thing to hold, and no list of places? */
export const isHeld = (x: unknown): x is Held => typeof x === 'string' || x instanceof Sculpture || !!(x as Object3D)?.isObject3D
/** Something of your own as an object that can hang on a bone. */
export function heldObject(what: Sculpture | Object3D, where: string): Object3D {
  if (what instanceof Sculpture) return what.copy(); if ((what as Object3D)?.isObject3D) return what
  return fail(`${where}: ${typeof what === 'object' ? 'this' : JSON.stringify(what)} cannot be held.`, "Give the name of a library model ('sword_long'), something made with g.model, or a three.js object.")
}
