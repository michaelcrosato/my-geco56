// The display while playing, in HTML of our own: which doors are awake, how far the night is, one line of advice.
import { t, type Game } from 'geco'
import type { Hands } from './hands'
import { shaped } from './pages'
import type { Tray } from './tray'

export class Display {
  private el: HTMLElement
  private shown = ''
  private quiet = 0

  constructor(private readonly g: Game, private readonly tray: Tray, private readonly hands: Hands, private readonly two: boolean, pause: () => void) {
    this.el = g.ui.el.appendChild(document.createElement('div')); this.el.className = 'cm cm-play'
    this.draw(); const off = g.on('language', () => this.draw()), unfit = g.ui.onFit(() => shaped(g, this.el))
    this.el.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.cm-pause')) pause() })
    g.onEnd(() => { off(); unfit(); this.el.remove() })
  }
  private draw(): void {
    const { g, tray } = this
    this.el.innerHTML = `<div class="cm-hud"><div class="cm-tag"><b>${tray.valley.name}</b><span class="cm-doors">${tray.houses.map(() => `<b>${g.ui.icon('house')}</b>`).join('')}</span></div>
      <div class="cm-tag cm-night"><svg class="cm-arc" viewBox="0 0 104 40"><path d="M6 36 A46 40 0 0 1 98 36" fill="none" stroke="#26315c44" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 8"/><path class="way" d="M6 36 A46 40 0 0 1 98 36" fill="none" stroke="#f08a2c" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/><circle r="7" fill="#f08a2c"/></svg><span class="green"></span></div><button class="cm-pause" aria-label="${t`Pause`}">${g.ui.icon('pause')}</button></div><div class="cm-hint" style="opacity:0"></div>`
    this.shown = ''
  }
  private advice(): string {
    const { hands, tray, two } = this
    if (tray.sun.under > 0) return t`Out! It comes back at the last door.`
    if (tray.open) return tray.moved && !tray.sun.home ? t`Everybody is awake. Roll the sun into the bowl.` : ''
    if (tray.time > 9 || tray.sun.home) return ''
    if (tray.moved || two) return tray.valley.hint ?? ''
    if (hands.last === 'touch') return t`Put a finger down and pull: the tray tips.`
    if (hands.last === 'keys') return t`Tip the tray with W A S D or the arrow keys. Shift tips it gently.`
    return hands.last === 'mouse' ? t`Move the mouse: the tray tips after it.` : t`Tip the tray with the left stick.`
  }
  frame(): void {
    const { tray, el } = this, k = Math.min(1, tray.time / tray.valley.rooster), a = Math.PI * (1 - k), text = this.advice()
    const state = `${tray.awake}|${Math.round(k * 200)}|${Math.floor(tray.green * 100)}|${text}`
    if (state === this.shown) return
    this.shown = state
    el.querySelectorAll('.cm-doors b').forEach((d, i) => d.classList.toggle('on', i < tray.awake))
    el.querySelector('.way')!.setAttribute('stroke-dasharray', `${k * 100} 100`)
    const c = el.querySelector('circle')!; c.setAttribute('cx', String(52 + 46 * Math.cos(a))); c.setAttribute('cy', String(36 - 30 * Math.sin(a))); c.setAttribute('fill', k >= 1 ? '#8a94b8' : '#f08a2c')
    el.querySelector('.green')!.textContent = t`${t.num(Math.floor(tray.green * 100))} % green`
    const hint = el.querySelector<HTMLElement>('.cm-hint')!; if (text) hint.textContent = text
    hint.style.opacity = text ? '1' : '0'
  }
}
