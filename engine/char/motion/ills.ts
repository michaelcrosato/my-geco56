// What ails him while he goes on with all he does: too much wine, a blow on the head, poison, cold, fear. It comes from what a hit or a
// drink has left behind (kit/status.ts: e.afflict('dizzy')) or from hero.do('dizzy'), bends his way by the rules, and shows in his body
// (bearing.ts), whatever move that makes.
import type { Body } from './body'

export type Ail = 'drunk' | 'dizzy' | 'poison' | 'fear' | 'slow'
/** Which of several is seen. */ const WORST: readonly Ail[] = ['drunk', 'dizzy', 'poison', 'fear', 'slow']
/** Those that he only plays. */ const PLAYS: Record<string, Ail> = { drunk: 'drunk', dizzy: 'dizzy', sick: 'poison' }
export function ailOf(b: Body): Ail | undefined {
  const ill = b.e._ill; if (b.busy && b.job.name in PLAYS) return PLAYS[b.job.name]; if (!ill?.size) return; for (const a of WORST) if (ill.has(a)) return a; return
}
/** Radians by which his way goes astray now: to and fro in waves that never meet twice alike, the same on every machine. */
export function astray(b: Body): number {
  const { ail } = b; if (ail !== 'drunk' && ail !== 'dizzy') return 0; const t = b.e.g.clock.tick / 60 + b.e.id * 1.7
  return ail === 'drunk' ? 0.62 * Math.sin(1.35 * t) + 0.4 * Math.sin(2.23 * t + 1) : 0.42 * Math.sin(2.9 * t) + 0.3 * Math.sin(4.7 * t + 2)
}
