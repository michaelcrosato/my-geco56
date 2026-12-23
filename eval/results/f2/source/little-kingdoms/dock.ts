// The two big buttons at the thumb: Dame Bramble and the train, with their faces and the time until they are ready.
import type { Game } from 'geco'
import { HERO, TRAIN } from './data'
import type { Bramble } from './hero'
import type { Rail } from './twists'

export const CSS = `
.h-html.lk-dock{display:flex;gap:14u;align-items:flex-end;padding:0;background:none;box-shadow:none}
.lk-dock button{position:relative;width:78u;height:78u;padding:0;border:0;border-radius:50%;background:none;color:#fff;font:inherit;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent;touch-action:none}
.lk-dock .f{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 40% 30%,#ffe9b0,#d98f3a);box-shadow:0 0 0 4u #fff4da,0 0 0 6u #6b4426,0 6u 14u #0008;display:grid;place-items:center}
.lk-dock .t .f{background:radial-gradient(circle at 40% 30%,#ff9a80,#b8322a)}
.lk-dock img{width:100%;height:100%;display:block}.lk-dock .f svg{width:62%;height:62%}
.lk-dock .c{position:absolute;inset:0;border-radius:50%;background:conic-gradient(#0000 calc(var(--k,1)*360deg),#1a1016c4 0)}
.lk-dock .s{position:absolute;inset:0;display:grid;place-items:center;font-weight:800;font-size:max(20px,26u);text-shadow:0 2u 4u #000,0 0 3u #000}
.lk-dock .n{position:absolute;left:50%;bottom:-7u;transform:translateX(-50%);white-space:nowrap;font-weight:800;font-size:max(12px,13u);background:#3a2416;color:#fff4da;border-radius:99px;padding:3u 9u;box-shadow:0 2u 5u #0006}
.lk-dock kbd{position:absolute;right:-2u;top:-2u;min-width:22u;height:22u;display:grid;place-items:center;border-radius:6u;background:#f5f6f8;color:#20242c;font:800 max(11px,13u)/1 inherit;box-shadow:0 2u 0 #a9afba}
.lk-dock .ready .f{animation:lk-glow 1.6s infinite ease-in-out}@keyframes lk-glow{50%{box-shadow:0 0 0 4u #fff4da,0 0 0 9u #ffc53d,0 6u 18u #0008}}
.lk-dock .aim .f{background:#c8402f}.lk-dock .on .f,.lk-dock button:active .f{transform:scale(1.07)}
.lk-aiming .g-siege .v{visibility:hidden}
.ui.tall .lk-dock button{width:72u;height:72u}
.ui-talk.pass .ui-sub{max-width:min(40em,calc(100% - 410u))}.ui.tall .ui-talk.pass .ui-sub{max-width:44em;margin-bottom:112u}`

export function dock(g: Game, H: Bramble, rail?: Rail) {
  const el = g.hud.html('dock', '', { at: 'bottom-left', plate: false } as any) as HTMLElement; el.classList.add('lk-dock'); let face = ''; try { face = g.portrait({ kind: 'hedgehog', hat: 'viking', lids: -0.2, mouth: 'smile', extra: ['brows'], colors: { main: '#a06a3c', belly: '#ffe6c4', second: '#5c3820' } } as any, { size: 160, view: 'face' } as any) as any } catch { /* the icon will do */ }
  const cap = (a: string) => `<kbd class="k" data-a="${a}"></kbd>`, icon = (n: string) => (g.ui as any).icon?.(n) ?? ''
  el.innerHTML = `<button type="button" data-f class="h" aria-label="Send Dame Bramble"><span class="f">${face ? `<img src="${face}" alt="">` : icon('viking_helmet')}</span><span class="c"></span><span class="s"></span><span class="n">Bramble</span>${cap('hero')}</button>${rail ? `<button type="button" data-f class="t" aria-label="Signal the train"><span class="f"><svg viewBox="0 0 24 24" fill="#fff4da"><path d="M3 4h7v6h5V5h-1V3h5v2h-1v5h1.500a2.500 2.500 0 0 1 2.500 2.500V17h-1.200a3 3 0 0 1-5.600 0h-1.400a3 3 0 0 1-5.600 0A3 3 0 0 1 3 16zM5 6v4h3V6z"/><path d="M4.500 19h15v1.600h-15z" opacity=".7"/></svg></span><span class="c"></span><span class="s"></span><span class="n">Train</span>${cap('train')}</button>` : ''}`
  const h = el.querySelector<HTMLElement>('.h')!, t = el.querySelector<HTMLElement>('.t'); h.addEventListener('pick', () => { H.aim(g.player) }); t?.addEventListener('pick', () => { rail!.now() })
  const show = (b: HTMLElement, rest: number, all: number, busy: boolean) => { const s = b.querySelector<HTMLElement>('.s')!, txt = rest > 0 && !busy ? String(Math.ceil(rest)) : ''; if (s.textContent !== txt) s.textContent = txt; b.style.setProperty('--k', rest > 0 ? (1 - rest / all).toFixed(3) : '1'); b.classList.toggle('ready', rest <= 0 && !busy) }
  let caps = ''; g.frame(() => {
    show(h, H.rest, HERO.every, H.aiming); if (t) show(t, rail!.rest, TRAIN.every, false); const aim = H.aiming; if (h.classList.contains('aim') !== aim) { h.classList.toggle('aim', aim); h.querySelector('.n')!.textContent = aim ? 'Cancel' : 'Bramble' }
    const mode = g.ui.touch ? 'touch' : (g.inputs.devices as any).tv && !/remote/.test(String(g.player.device)) ? 'gamepad' : g.player.device; if (mode !== caps) { caps = mode as string; for (const k of el.querySelectorAll<HTMLElement>('.k')) { const pad = /gamepad|remote/.test(caps); k.style.display = caps === 'touch' || caps === 'remote' ? 'none' : ''; k.textContent = k.dataset.a === 'hero' ? pad ? 'X' : 'B' : pad ? 'LB' : 'T' } }
  })
  let tip: any; g.on('aim', (on: boolean) => { g.ui.el.classList.toggle('lk-aiming', on); if (on) tip = g.hud.html('aimtip', g.ui.touch ? 'Slide to aim, let go to launch' : (g.inputs.devices as any).tv || /gamepad|remote/.test(String(g.player.device)) ? 'Aim with the stick. A launches, B cancels' : 'Click where she shall land. Right click cancels', { at: 'bottom' } as any); else { g.hud.remove('aimtip'); tip = undefined } }); void tip
}
