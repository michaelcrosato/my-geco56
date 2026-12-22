// The panel where players change their keys and buttons.
import type { Inputs } from './input'

/** What it needs of the interface: g.ui. Things marked data-f can be chosen with every device and send a 'pick' event. */
export interface PanelMaker { panel(html: string, o?: { title?: string; wide?: boolean }): { el: HTMLElement; close(): void } }
export function bindingPanel(inputs: Inputs, ui: PanelMaker) {
  const { el } = ui.panel('<div class="g-binds"></div><button type="button" data-f="" class="g-bind g-undo">Put everything back</button>', { title: 'Keys and buttons', wide: true }), box = el.querySelector('.g-binds')!
  const slot = (action: string, s: 'key' | 'pad', html: string) => `<button type="button" data-f="" class="g-bind" data-a="${action}" data-s="${s}"><span class="g-glyph">${html || '–'}</span></button>`
  const change = async (b: HTMLElement) => {
    const { a, s } = b.dataset; b.classList.add('wait'); b.textContent = s === 'key' ? 'Press a key' : 'Press a button'
    await inputs.rebind(a!, s as 'key' | 'pad'); if (!box.isConnected) return
    draw(); box.querySelector<HTMLElement>(`[data-a="${a}"][data-s="${s}"]`)?.focus()
  }
  const draw = () => {
    box.innerHTML = inputs.bindings().map((b) => `<div><span>${b.label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>${slot(b.action, 'key', b.key)}${slot(b.action, 'pad', b.pad)}</div>`).join('')
    for (const b of box.querySelectorAll<HTMLElement>('.g-bind')) b.addEventListener('pick', () => change(b))
  }
  draw(); el.querySelector('.g-undo')!.addEventListener('pick', () => { inputs.resetBindings(); draw() })
}
