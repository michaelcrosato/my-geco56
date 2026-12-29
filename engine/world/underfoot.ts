// What somebody walks on, for steps that are heard, that others hear, and that leave prints.
import type { Entity } from '../core/entity'
import type { Game } from '../game'

/** First what lies there (snow, ash, ice), then what he stands on, then the ground itself. */
export const underfoot = (g: Game, at: { x: number; y: number; z: number }, on?: Entity): string => g._lies?.(at.x, at.z, at.y) ?? (on?.data.surface as string | undefined) ?? g.surfaceAt?.(at.x, at.z) ?? 'stone'
