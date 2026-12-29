// What hands, backs and heads can carry.
import type { Object3D } from 'three'
import { fail } from '../core/errors'
import { Sculpture } from '../render/sculpt'

/** A library model by its name, one of g.model, or a three.js object: its origin is the grip, a blade points up. */
export type Held = string | Sculpture | Object3D
/** Places on a body: the hands, also by the names 'handR' and 'handL', and where something is worn. */
export type HoldPlace = 'right' | 'left' | 'back' | 'head' | 'face' | 'chest' | 'shoulderL' | 'shoulderR' | 'hips' | 'handL' | 'handR' | 'footL' | 'footR'
/** @internal What each of them is called inside. */
export const HOLDS: Record<HoldPlace, HoldPlace> = { right: 'right', left: 'left', back: 'back', head: 'head', face: 'face', chest: 'chest', shoulderL: 'shoulderL', shoulderR: 'shoulderR', hips: 'hips', handL: 'left', handR: 'right', footL: 'footL', footR: 'footR' }
/** @internal Where something is worn on a model that does not say it: beside which joint, and how far from it (to his left, up, ahead) in shares of his height. */
export const WORN: Partial<Record<HoldPlace, [joint: string, x: number, y: number, z: number]>> = { face: ['head', 0, 0.052, 0.072], chest: ['chest', 0, 0.035, 0.08], shoulderL: ['clavicleL', 0, 0.036, 0], shoulderR: ['clavicleR', 0, 0.036, 0], hips: ['hips', 0, 0.02, -0.06], footL: ['footL', 0, 0.01, 0.03], footR: ['footR', 0, 0.01, 0.03] }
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
