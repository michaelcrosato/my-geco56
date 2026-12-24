// A finger sends things away: messages, lessons, remarks in passing, and panels with a way back. They follow it and fade; let go too early, they come back.
import type { Ui } from './ui'
import { clamp } from '../core/math'

/** How far a finger goes before it is a swipe and no tap; how far it must send something, or how fast, in interface units and units a second. */
const SURE = 11, FAR = 84, FAST = 480
/** What goes sideways itself, inside a panel. */
const SIDEWAYS = '.ui-pips,.ui-tabs,.geco-strip,.ui-pick,input,select,textarea,[data-sideways]'

export class Swipes {
  private notes = new WeakMap<HTMLElement, () => void>(); private on?: { el: HTMLElement; id: number; x: number; y: number; t: number; way: '' | 'x' | 'y'; note: boolean; away: () => void; k: number }
  constructor(readonly ui: Ui) {
    ui.el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || !e.isPrimary || this.on) return; const t = e.target as Element, note = t.closest<HTMLElement>('[data-away]'), l = note ? undefined : ui.nav.active().find((x) => x.el.contains(t))
      const el = note ?? (l?.back && !t.closest(SIDEWAYS) ? l.el.querySelector<HTMLElement>(':scope>.ui-panel,:scope>.ui-cards') : undefined), away = note ? this.notes.get(note) : () => { ui.sound('ui_back'); l!.back!() }
      if (el?.contains(t) && away) this.on = { el, id: e.pointerId, x: e.clientX, y: e.clientY, t: 0, way: '', note: !!note, away, k: 0 }
    })
    addEventListener('pointermove', (e) => {
      const s = this.on; if (e.pointerId !== s?.id) return; const dx = e.clientX - s.x, dy = e.clientY - s.y
      if (!s.way) { if (Math.hypot(dx, dy) < SURE * ui.u) return; s.way = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'; s.t = e.timeStamp; s.el.style.transition = 'none'; if (s.way === 'y' && !s.note) { this.end(false); return } /* a list that scrolls */ }
      s.k = s.way === 'x' ? dx : dy; s.el.style.translate = s.way === 'x' ? `${s.k}px` : `0 ${s.k}px`; s.el.style.opacity = String(clamp(1.1 - Math.abs(s.k) / (ui.u * 260), 0.2, 1))
    })
    const up = (e: PointerEvent) => { const s = this.on; if (e.pointerId !== s?.id) return; const d = Math.abs(s.k) / ui.u; this.end(e.type === 'pointerup' && !!s.way && (d > FAR || d > SURE * 2 && d / Math.max(0.02, (e.timeStamp - s.t) / 1000) > FAST)) }
    addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  /** Lets go: it flies off, or comes back to its place. */
  private end(gone: boolean) {
    const { ui } = this, s = this.on!, { style } = s.el; this.on = undefined; style.transition = 'translate .18s ease-out,opacity .18s ease-out'
    if (!gone) { style.translate = style.opacity = ''; ui.later(0.2, () => { style.transition = '' }); return }
    const far = `${Math.sign(s.k) * 110}vmax`; style.translate = s.way === 'x' ? far : `0 ${far}`; style.opacity = '0'; if (s.note) ui.later(0.18, s.away); else s.away()
  }
  /** This can be sent away in any direction. */
  note(el: HTMLElement, away: () => void) { el.dataset.away = ''; this.notes.set(el, away) }
}
