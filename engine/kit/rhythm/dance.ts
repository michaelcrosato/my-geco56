// Dancing in time: moves fitted to the tempo, and for everything without a dance of its own a bounce, a sway, a hop on the beat. For looks only.
import type { Game } from '../../game'
import { Entity } from '../../core/entity'
import { clamp } from '../../core/math'

export interface DanceOptions {
  /** A move of theirs, such as 'dance2' or 'dance_hips', or one that anything can do: 'bounce', 'sway', 'hop', 'spin', 'nod'. Default: their own dance if they have one, and what suits the part of the song. */
  move?: string
  /** 0 small to 2 wild. Default 1. */
  size?: number
  /** Beats behind the others, for waves through a crowd. */
  late?: number
}
export const STEPS = ['bounce', 'sway', 'hop', 'spin', 'nod'] as const
interface Beat { (): { beat: number; spb: number; level: number; power: boolean } }
/** One who dances. Give away what stop returns to end it. */
export function dance(g: Game, e: Entity, o: DanceOptions, now: Beat): () => void {
  const c = e as any, size = o.size ?? 1, late = o.late ?? 0, own = typeof c.play === 'function' && !!c.anim && (o.move && !(STEPS as readonly string[]).includes(o.move) ? o.move : !o.move && c.can?.('dance') ? 'dance' : ''); let act: any, was = '', stopped = false
  const start = (move: string) => { if (was === move) return; was = move; const p = c.play(move, { loop: true, fade: 0.25 }); p.catch?.(() => {}); act = p.action }
  const stop = g.frame(() => {
    if (stopped || !e.alive || !e._ob) return; const { beat, spb, level, power } = now(); if (!(spb > 0)) return
    const b = beat - late, x = ((b % 1) + 1) % 1, k = size * (0.55 + 0.6 * level) * (power ? 1.35 : 1), ob = e._ob, h = c.height ?? 1
    if (own) {
      const bar = Math.floor(b / 8), move = o.move ? own : level > 0.8 && c.can('dance2') ? 'dance2' : level < 0.4 && c.can('clap') && bar % 2 ? 'clap' : own; if (act?.ending || !was) was = ''; start(move)
      // The clip is stretched to whole beats, and its beginning falls on one.
      if (act) { const beats = Math.max(1, Math.round(act.clip.dur / spb)), at = (((b / beats) % 1) + 1) % 1 * act.clip.dur; act.speed = 1e-6; act.t = at }
      ob.position.y += 0.05 * h * k * Math.abs(Math.sin(Math.PI * x)); return
    }
    const two = Math.floor(b), m = o.move ?? (power ? 'spin' : level > 0.75 ? 'hop' : level < 0.4 ? 'sway' : 'bounce'), dip = Math.exp(-x * 6), up = Math.sin(Math.PI * x)
    if (m === 'sway') { ob.rotation.z += Math.sin(b * Math.PI) * 0.13 * k; ob.position.y -= 0; return }
    if (m === 'nod') { ob.rotation.x += dip * 0.16 * k; return }
    const squash = clamp((dip * 0.2 - up * 0.08) * k, -0.3, 0.4); ob.scale.y *= 1 - squash; ob.scale.x *= 1 + squash * 0.55; ob.scale.z *= 1 + squash * 0.55; if (m !== 'bounce') ob.position.y += up * 0.28 * h * k; ob.rotation.z += (two % 2 ? 1 : -1) * up * 0.10 * k
    if (m === 'spin' && two % 4 === 3) ob.rotateY(x * x * (3 - 2 * x) * Math.PI * 2)
  })
  return () => { stopped = true; stop(); if (act) c.stop?.() }
}
