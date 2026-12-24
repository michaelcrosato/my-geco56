// A lock with a word or a number: wheels to turn like a safe's, or keys to press like a pad's. Every device can work it.
import type { Game } from '../game'
import type { Player } from '../input/input'
import { check, fail } from '../core/errors'

export interface CodeOptions {
  /** What is right: digits or letters, two to eight of them. */ answer: string
  /** What it says above. */ title?: string
  /** A hint below. */ hint?: string
  /** wheels to turn, or keys to press (digits only). Default wheels. */ look?: 'wheels' | 'keys'
  /** Runs at every wrong try; online only on the machine of whoever tries, so for looks and sounds. */ wrong?: () => void
  /** The world goes on meanwhile. Default: it waits for somebody who plays alone. */ live?: boolean
  /** Who is asked, when several play. */ player?: Player
}
declare module '../game' { interface Game {
  /** Asks for a code and tells whether it was found: if (await g.code({ title: 'The safe', answer: '1934' })) open(). The world waits; Back gives false. Safes and keypads ask by themselves: g.device('safe', { code: '1934' }). */
  code(o: CodeOptions): Promise<boolean>
} }
export const CODE_CSS = `.ui-code .ui-panel{width:auto!important;min-width:min(86vw,calc(var(--u)*380));text-align:center}.ui-code .ui-body{overflow:visible!important}
.ui-code .ui-set{display:flex;justify-content:center;gap:calc(var(--u)*10);margin:calc(var(--u)*6) 0 calc(var(--u)*16)}.ui-code .ui-wheel{position:relative;width:calc(var(--u)*62);cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.ui-code .ui-wheel b,.ui-code .ui-wheel i{display:block;font-style:normal;font-variant-numeric:tabular-nums;line-height:1}.ui-code .ui-wheel i{height:calc(var(--u)*44);display:grid;place-items:center;opacity:.42;font-size:calc(var(--u)*24)}.ui-code .ui-wheel b{font-size:calc(var(--u)*42);font-weight:700;padding:calc(var(--u)*14) 0;border:1.5px solid var(--g-line);border-radius:calc(var(--u)*5);background:linear-gradient(rgba(0,0,0,.6),rgba(120,112,96,.28) 45%,rgba(120,112,96,.28) 55%,rgba(0,0,0,.6));color:#f3ecda;text-shadow:0 1px 2px #000}
.ui-code .ui-wheel.ui-on b{border-color:var(--g-accent);box-shadow:0 0 0 2px var(--g-accent)}.ui-code .ui-wheel.ui-on i{opacity:.85}
.ui-code .ui-read{height:calc(var(--u)*54);display:flex;align-items:center;justify-content:center;gap:.5em;margin:0 auto calc(var(--u)*12);width:calc(var(--u)*230);background:#07110c;color:#8dffb0;border:1.5px solid var(--g-line);border-radius:calc(var(--u)*5);font:700 calc(var(--u)*32)/1 monospace;text-shadow:0 0 8px rgba(110,255,150,.6)}
.ui-code .ui-pad{display:grid;grid-template-columns:repeat(3,calc(var(--u)*72));gap:calc(var(--u)*8);justify-content:center}.ui-code .ui-pad button{height:max(44px,calc(var(--u)*52));padding:0;justify-content:center;text-align:center;margin:0!important;min-width:0;width:100%;border:1.5px solid var(--g-line)!important;border-radius:calc(var(--u)*5)!important;background:rgba(150,145,130,.12)!important;font-size:calc(var(--u)*24)!important}.ui-code .ui-pad button.ui-on{border-color:var(--g-accent)!important;background:rgba(200,190,170,.26)!important}
.ui-code .ui-bad{animation:geco-code .32s}@keyframes geco-code{25%{transform:translateX(-9px)}60%{transform:translateX(9px)}80%{transform:translateX(-4px)}}.ui-code .geco-hint{margin:.8em 0 0;opacity:.8}
@media (max-height:480px){.ui-code .ui-wheel i{height:calc(var(--u)*34)}.ui-code .ui-pad button{height:44px}.ui-code.ui-pads .ui-body{display:grid;grid-template-columns:auto auto;gap:0 calc(var(--u)*22);align-items:center}.ui-code .ui-set{margin-bottom:calc(var(--u)*8)}}`
/** @internal What has to be entered, or a word about why nobody could. */
export function codeOf(answer: unknown, where: (said: string) => string, name = 'answer') { const c = String(answer ?? '').toUpperCase(); return /^(\d{2,8}|[A-Z]{2,8})$/.test(c) ? c : fail(`${where(JSON.stringify(answer))} cannot be entered.`, `Two to eight digits or two to eight letters: { ${name}: '1934' } or { ${name}: 'RAVEN' }.`) }
/** @internal */
export const online = (g: Game) => !!g.net?.session?.on
export function askCode(g: Game, o: CodeOptions, here = false): Promise<boolean> {
  if (!here && online(g)) return g.net.choose<boolean>(o.player, (done) => { void askCode(g, o, true).then(done) }).then((x) => !!x)
  check(o, 'CodeOptions', 'g.code'); const right = codeOf(o.answer, (x) => `g.code({ answer: ${x} })`), num = /^\d/.test(right)
  if (g.demo) return Promise.resolve(false); const S = g.ui.shell, nav = g.ui.nav, SET = num ? '0123456789' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', keys = o.look === 'keys' && num, sound = (n: string, volume: number, pitch = 1) => g.sfx?.(n as any, { volume, pitch } as any)
  return new Promise((done) => {
    let over = false; const s = S.sheet(o.title ?? '', '', { cls: `ui-code${keys ? ' ui-pads' : ''}`, game: true, live: o.live, back: () => { if (!over) { over = true; done(false) } } }), box = document.createElement('div'); s.body.append(box); let try_ = () => {}
    const judge = (said: string) => { if (over) return; if (said === right) { over = true; sound(keys ? 'beep_double' : 'door_unlock_open', 0.6); s.close(); done(true) } else { sound(keys ? 'spaceship_warning_beep' : 'door_lock', 0.5); box.classList.remove('ui-bad'); void box.offsetWidth; box.classList.add('ui-bad'); o.wrong?.() } }
    if (keys) {
      let said = ''; box.className = 'ui-read'; const show = () => { box.textContent = (said + '–'.repeat(right.length)).slice(0, right.length).split('').join(' ') }, put = (k: string) => { if (said.length >= right.length) said = ''; said += k; sound('phone_keypad', 0.35, 0.9 + Number(k) * 0.03); show(); if (said.length === right.length) { judge(said); if (!over) { said = ''; g.ui.later(0.5, show) } } }, pad = document.createElement('div'); pad.className = 'ui-pad'
      for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0']) { if (!k) { pad.append(document.createElement('span')); continue } pad.append(S.button(k, undefined, () => put(k), 'ui-minor')) } show(); s.body.append(pad)
      const press = s.layer.press; s.layer.press = (m, from, p) => { const d = /^(?:Digit|Numpad)(\d)$/.exec(from.key ?? '')?.[1]; if (m === 'other' && d) { put(d); return true } return press?.(m, from, p) }; nav.focus(pad.querySelector<HTMLElement>('[data-f]')!, true)
    } else {
      const at = [...right].map(() => 0), wheels: HTMLElement[] = []; box.className = 'ui-set'; const draw = (i: number) => { const n = SET.length, w = wheels[i]; w.children[0].textContent = SET[(at[i] + n - 1) % n]; w.children[1].textContent = SET[at[i]]; w.children[2].textContent = SET[(at[i] + 1) % n]; w.setAttribute('aria-valuetext', SET[at[i]]) }, turn = (i: number, by: number) => { at[i] = (at[i] + by + SET.length) % SET.length; draw(i); sound('switch_click_small', 0.4, 0.8) }
      at.forEach((_, i) => { const w = document.createElement('div'); w.className = 'ui-wheel'; w.dataset.f = `wheel${i}`; w.tabIndex = -1; w.setAttribute('role', 'spinbutton'); w.innerHTML = '<i></i><b></b><i></i>'; wheels.push(w); box.append(w); draw(i); (w as any)._adjust = (dx: number, dy: number) => dy ? (turn(i, dy), true) : false; let y0 = 0, turned = false
        w.addEventListener('pointerdown', (e) => { y0 = e.clientY; turned = false; try { w.setPointerCapture(e.pointerId) } catch { /* a finger that is gone */ } }); w.addEventListener('pointermove', (e) => { if (!e.buttons) return; const d = Math.trunc((y0 - e.clientY) / (26 * g.ui.u)); if (d) { y0 -= d * 26 * g.ui.u; turned = true; turn(i, d) } })
        w.addEventListener('wheel', (e) => { e.preventDefault(); nav.focus(w, true); turn(i, e.deltaY > 0 ? 1 : -1) }, { passive: false }); w.addEventListener('click', (e) => { if (turned) return; const b = w.getBoundingClientRect(); turn(i, e.clientY && e.clientY < b.top + b.height * 0.36 ? -1 : 1) }) })
      try_ = () => judge(at.map((i) => SET[i]).join('')); const go = S.button(S.word('tryit'), 'lock', try_, 'ui-main'); s.body.append(go)
      const press = s.layer.press; s.layer.press = (m, from, p) => { const k = /^(?:Digit|Numpad|Key)(\w)$/.exec(from.key ?? '')?.[1], i = Math.max(0, wheels.indexOf(s.layer.at!)); if (m === 'other' && k && SET.includes(k)) { at[i] = SET.indexOf(k); draw(i); sound('switch_click_small', 0.4, 0.8); nav.focus(wheels[i + 1] ?? go, true); return true } if (m === 'ok' && wheels.includes(s.layer.at!)) { nav.focus(wheels[wheels.indexOf(s.layer.at!) + 1] ?? go); return true } return press?.(m, from, p) }; nav.focus(wheels[0], true)
    }
;(s.layer as any).solve = () => judge(right) /* for t.explore and t.solve */
    if (o.hint) { const h = document.createElement('p'); h.className = 'geco-hint'; h.innerHTML = g.ui.rich(o.hint); s.body.append(h) } S.hints()
  })
}
