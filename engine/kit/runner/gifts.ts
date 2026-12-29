// What a gift does for whoever takes it, or is handed it by the game. The usual ones are powers of the body (kit/status.ts), with a dial that runs down.
import { fail, suggest } from '../../core/errors'
import { t } from '../../ui/lines'
import type { RunnerGame, RunnerState } from './run'
import { GIFTS, type RunnerGiftOptions } from './setup'

interface Usual { seconds: number; icon: string; color: string; label: () => string }
const USUAL: Record<string, Usual> = {
  magnet: { seconds: 9, icon: 'magnet', color: '#ff5a6a', label: () => t`Magnet` /* it draws coins */ },
  shield: { seconds: 25, icon: 'shield', color: '#5ad0ff', label: () => t`Shield` },
  boots: { seconds: 10, icon: 'boots', color: '#7dff9a', label: () => t`Spring boots` },
  double: { seconds: 12, icon: 'coins', color: '#ffd23f', label: () => t`Double coins` },
  wings: { seconds: 5.5, icon: 'wings', color: '#ffffff', label: () => t`Wings` },
}
/** Somebody has taken it. */
export function gives(run: RunnerGame, w: RunnerState, kind: string) {
  const known = new Set([...run.o.ground.gifts, ...GIFTS]); if (!known.has(kind)) fail(`run.of(…).give: there is no gift "${kind}".`, `${suggest(kind, known)} Your own go into gifts: { feather: { … } }.`)
  const { who } = w, u = USUAL[kind], { gifts } = run.o.options, own = gifts && !Array.isArray(gifts) && typeof (gifts as Record<string, unknown>)[kind] === 'object' ? (gifts as Record<string, RunnerGiftOptions>)[kind] : undefined; who.emit('gift', kind); run.g.sfx('powerup', { at: who, volume: 0.6 })
  if (own) { own.take?.(who, run); if (own.seconds) who.power(kind, { seconds: own.seconds, icon: own.icon ?? u?.icon, label: own.label, color: own.color === undefined ? u?.color : String(own.color), glow: false, end: () => own.end?.(who, run) }); return }
  if (kind === 'heart') { w.hearts = Math.min(run.o.hearts, w.hearts + 1); return } if (!u) return
  if (kind === 'wings') { w.soars(u.seconds); } who.power(kind, { seconds: u.seconds, icon: u.icon, label: u.label(), color: u.color, glow: false })
}
