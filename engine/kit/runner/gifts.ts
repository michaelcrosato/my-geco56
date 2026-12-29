// What a gift does for whoever takes it. The usual ones are powers of the body (kit/status.ts), with a dial that runs down.
import { t } from '../../ui/lines'
import type { RunnerGame, RunnerState } from './run'
import type { RunnerGiftOptions } from './setup'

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
  const { who } = w, u = USUAL[kind], { gifts } = run.o.options, own = gifts && !Array.isArray(gifts) && typeof (gifts as Record<string, unknown>)[kind] === 'object' ? (gifts as Record<string, RunnerGiftOptions>)[kind] : undefined; who.emit('gift', kind); run.g.sfx('powerup', { at: who, volume: 0.6 })
  if (own) { own.take?.(who, run); if (own.seconds) who.power(kind, { seconds: own.seconds, icon: own.icon ?? u?.icon, label: own.label, color: own.color === undefined ? u?.color : String(own.color), end: () => own.end?.(who, run) }); return }
  if (kind === 'heart') { w.hearts = Math.min(run.o.hearts, w.hearts + 1); return } if (!u) return
  if (kind === 'wings') { w.soars(u.seconds); who.power(kind, { seconds: u.seconds, icon: u.icon, label: u.label(), color: u.color }); return } who.power(kind, { seconds: u.seconds, icon: u.icon, label: u.label(), color: u.color })
}
