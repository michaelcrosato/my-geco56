// Somebody or something by its look. Whoever drives in a race, stands on a podium or crosses a road may be a creature, a person of the library, a model or an entity of the game's own.
import { Object3D } from 'three'
import type { Game } from '../game'
import { Entity, type EntityOptions } from '../core/entity'
import { fail } from '../core/errors'
import { Sculpture } from '../render/sculpt'
import { KINDS, type CreatureKind, type CreatureLookOptions } from '../char/creature-kinds'

/** A kind of creature ('crab'), a description of one ({ kind: 'crab', color: 'teal', hat: 'crown' }), a person or model of the library, something made with g.model, a three.js object, an entity, or a function that gives one of these. */
export type Figure = string | CreatureLookOptions | Sculpture | Object3D | Entity | (() => any)
/** Is it alive: somebody who can wave, sit and drive, and no thing? */
export const lives = (e: any): boolean => !!e?.actor

/** Brings it into the world. tall: metres, for creatures and people that do not say so themselves. */
export function figure(g: Game, of: Figure, where: string, o: EntityOptions & { tall?: number } = {}): Entity {
  const { tall, ...rest } = o
  if (typeof of === 'function') return figure(g, (of as () => Figure)(), where, o)
  if (of instanceof Entity) { if (rest.pos !== undefined) { const p = rest.pos as number[]; of.pos.set(p[0], p[1], p[2]); of._snap() } return of }
  if (typeof of === 'string') {
    if (of in KINDS) return g.creature(of as CreatureKind, { ...rest, physics: 'none', ...(tall ? { tall } : {}) })
    if (!g.assets.has('model', of)) g.assets.need('model', of, where)
    if (g.assets.meta('model', of)?.rig) { const e = g.character(of, { ...rest, ...(tall ? { tall } : {}) } as any); e.body?.rb.setEnabled(false); return e }
    const root = g.assets.model(of, where).root.clone(true); return g.add(root, { ...rest, body: 'none' })
  }
  if (of instanceof Sculpture) return g.add(of.copy(), { ...rest, body: 'none' })
  if ((of as Object3D)?.isObject3D) return g.add(of as Object3D, { ...rest, body: 'none' })
  if (of && typeof of === 'object') { const { tall: own, ...look } = of as CreatureLookOptions & { tall?: number }; return g.creature(look as CreatureLookOptions, { ...rest, physics: 'none', ...(own ?? tall ? { tall: own ?? tall } : {}) }) }
  return fail(`${where}: ${JSON.stringify(of)} is nobody and nothing.`, "Give a kind of creature ('crab'), { kind: 'crab', color: 'teal' }, a library name, a g.model, or a function that gives one of these.")
}
