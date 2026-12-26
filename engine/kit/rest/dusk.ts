// The eyes of whoever rests close for a moment: his part of the picture goes dark and comes back, while the display stays, so that one sees health and flask fill up. For show only, by the game's own time.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { clamp } from '../../core/math'

/** Closes them within so many seconds. Gives back what opens them again, as slowly. */
export function dusk(g: Game, p: Player | undefined, seconds: number): () => void {
  if (!p?.local || p.bot || !g.hud) return () => {}
  const el = document.createElement('div'); el.className = 'ui-pin'; el.style.cssText = 'width:100%;height:100%;opacity:0;background:radial-gradient(120% 120% at 50% 55%,#140a06,#050303)'; p.hud.float(el); let k = 0, closing = true
  const off = g.frame((dt) => { k = clamp(k + (closing ? dt : -dt) / seconds); el.style.opacity = (k * k * (3 - 2 * k)).toFixed(3); if (!closing && !k) { off(); el.remove() } }); return () => { closing = false }
}
