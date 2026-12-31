// The quarter of the display that nobody has when three people share it: a view of all of them, the map with everybody on it, how they stand, or the name of the game.
import type { Game } from '../game'
import type { CameraRig } from '../render/camera'
import { div, esc, type Ui } from './ui'

/** What that quarter shows. */
export type FourthPart = 'all' | 'map' | 'score' | 'title' | CameraRig
const people = (g: Game) => g.players.filter((p) => p.local && !p.bot)
/** What it can show now: a map only where there is one, a view of all only where the device can draw one more. */
export function fourthOf(g: Game): Exclude<FourthPart, CameraRig> | 'camera' {
  const { fourth } = g.render; if (fourth && typeof fourth === 'object') return 'camera'; const want = fourth ?? (g.render.quality.name === 'low' ? g.worldMap ? 'map' : 'title' : 'all'); return want === 'map' && !g.worldMap ? g.render.quality.name === 'low' ? 'title' : 'all' : want
}
/** Fills the quarter, and gives what keeps it up to date. */
export function fillFourth(ui: Ui, el: HTMLElement): ((dt: number) => void) | undefined {
  const { g } = ui, kind = fourthOf(g); el.classList.toggle('ui-clear', kind === 'all' || kind === 'camera'); if (kind === 'all' || kind === 'camera') return
  if (kind === 'title') { el.appendChild(ui.shell.letters(g.config.title, ui.w * 0.34, ui.h * 0.22, { align: 'center', rows: 2 }, false).el); return }
  if (kind === 'score') {
    const list = div('ui-fourth'); el.appendChild(list); let was = ''; return () => {
      const all = [...people(g)].sort((a, b) => b.score - a.score), now = all.map((p) => `${p.index}:${p.score}:${p.name}`).join(); if (now === was) return; was = now
      list.innerHTML = all.map((p) => `<p style="--c:${p.color}"><i></i><b>${esc(p.name)}</b><span>${Math.round(p.score)}</span></p>`).join('')
    }
  }
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.className = 'ui-fourthmap'; el.appendChild(c); let wait = 0, turn: number | undefined
  return (dt) => {
    const m = g.worldMap; if (!m || (wait -= dt) > 0 && turn === m.turn) return; wait = 0.05; turn = m.turn; const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(ui.w / 2 * dpr), H = Math.round(ui.h / 2 * dpr); if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    // As much of the land as everybody needs to be on it, and never so near that nothing is known around them.
    const at = people(g).flatMap((p) => p.entity?.alive ? [{ p, e: p.entity }] : []), xs = at.map((q) => q.e.drawnAt.x), zs = at.map((q) => q.e.drawnAt.z), cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : m.x + m.w / 2, cz = zs.length ? (Math.min(...zs) + Math.max(...zs)) / 2 : m.z + m.h / 2
    const wide = Math.max(60, xs.length ? (Math.max(...xs) - Math.min(...xs)) * 1.35 : m.w), tall = Math.max(60 * H / W, zs.length ? (Math.max(...zs) - Math.min(...zs)) * 1.35 : m.h), k = Math.min(W / wide, H / tall); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = `rgb(${ui.current.shade})`; x.fillRect(0, 0, W, H)
    x.translate(W / 2, H / 2); x.drawImage(m.image, (m.x - cx) * k, (m.z - cz) * k, m.w * k, m.h * k); const s = 9 * ui.u * dpr
    for (const { p, e } of at) { const X = (e.drawnAt.x - cx) * k, Y = (e.drawnAt.z - cz) * k; x.save(); x.translate(X, Y); x.rotate(Math.PI - e.yaw); x.beginPath(); x.moveTo(0, -s * 1.15); x.lineTo(s * 0.8, s * 0.85); x.lineTo(0, s * 0.42); x.lineTo(-s * 0.8, s * 0.85); x.closePath(); x.lineWidth = 3 * dpr; x.strokeStyle = 'rgba(0,0,0,.65)'; x.stroke(); x.fillStyle = p.color; x.fill(); x.restore() }
  }
}
