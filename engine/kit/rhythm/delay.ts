// Ten seconds that put loudspeaker and screen in time: tap to a click, then tap to a flash.
import type { Game } from '../../game'
import type { Ear } from '../../audio/player'

const N = 9, GAP = 0.5
const CSS = `.ui-rd{display:grid;justify-items:center;gap:min(calc(var(--u)*16),2.4vh);text-align:center;padding:0 calc(var(--u)*10)}.ui-rd-disc{--s:min(calc(var(--u)*190),27vh);width:var(--s);height:var(--s);border-radius:50%;display:grid;place-items:center;background:#8883;color:var(--g-ink);font-size:calc(var(--s)*.34);touch-action:none;box-shadow:inset 0 0 0 calc(var(--u)*5) #8885}.ui-rd-disc svg{width:1em;height:1em}.ui-rd-disc.ui-lit{background:#fff;color:#111;box-shadow:0 0 calc(var(--u)*60) #fff}.ui-rd-disc.ui-tap{box-shadow:inset 0 0 0 calc(var(--u)*11) var(--g-accent)}.ui-rd p{margin:0;font-size:calc(var(--u)*21);max-width:30em}.ui-rd-dots{display:flex;gap:calc(var(--u)*7)}.ui-rd-dots i{width:calc(var(--u)*12);height:calc(var(--u)*12);border-radius:50%;background:#8886}.ui-rd-dots i.ui-y{background:var(--g-accent)}`
/** The middle of a list, and how far the others lie from it. */
export function middle(l: number[]) { const s = [...l].sort((a, b) => a - b), m = s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0, d = s.map((x) => Math.abs(x - m)).sort((a, b) => a - b); return { at: m, off: d.length ? d[d.length >> 1] : 1, n: l.length } }

/** Runs the test. Gives milliseconds for sound and picture, or null when it was left or tapped too unevenly. */
export function delayTest(g: Game, ear: Ear): Promise<{ sound: number; picture: number } | null> {
  if (!document.getElementById('geco-delay')) { const s = document.createElement('style'); s.id = 'geco-delay'; s.textContent = CSS; document.head.appendChild(s) }
  return new Promise((done) => {
    const ui = (g as any).ui, icon = (n: string) => ui.icon(n), ctx = g.audio.ctx as AudioContext; let over = false, run = 0, beats: number[] = [], taps: number[] = [], raf = 0, sound = 0, live = false
    const S = ui.panel(`<div class="ui-rd"><p></p><div class="ui-rd-disc"></div><div class="ui-rd-dots">${'<i></i>'.repeat(N)}</div><button class="ui-btn ui-lead" type="button" data-f="go"><span class="ui-bt">Start</span></button></div>`, { title: 'Timing', back: () => end(null) }), q = (s: string) => S.el.querySelector(s) as HTMLElement, say = q('p'), disc = q('.ui-rd-disc'), dots = [...S.el.querySelectorAll('.ui-rd-dots i')] as HTMLElement[], go = q('[data-f=go]'), label = q('.ui-bt')
    const off: (() => void)[] = [], on = (t: EventTarget, k: string, fn: (e: any) => void) => { t.addEventListener(k, fn, { capture: true, passive: false }); off.push(() => t.removeEventListener(k, fn, true)) }
    const end = (r: { sound: number; picture: number } | null) => { if (over) return; over = true; cancelAnimationFrame(raf); clearInterval(timer); off.forEach((f) => f()); done(r) }
    const tap = (e: Event | number) => { if (!live) return; const n = performance.now(), t = typeof e === 'number' ? e : e.timeStamp > 0 && n - e.timeStamp < 400 ? e.timeStamp : n; taps.push(t); disc.classList.add('ui-tap'); setTimeout(() => disc.classList.remove('ui-tap'), 90); if (typeof e !== 'number') { e.preventDefault(); e.stopImmediatePropagation() } }
    on(window, 'keydown', (e: KeyboardEvent) => { if (!e.repeat && e.code !== 'Escape' && !e.ctrlKey) tap(e) }); on(g.root, 'pointerdown', (e: PointerEvent) => { if (!(e.target as Element).closest('.ui-x')) tap(e) }); on(g.root, 'click', (e: Event) => { if (live && !(e.target as Element).closest('.ui-x')) { e.preventDefault(); e.stopImmediatePropagation() } })
    let was = false; const timer = window.setInterval(() => { const P = g.inputs.devices.pads; if (!live || !P.connected.length) return; P.poll(); const now = P.connected.some((p) => p.v.some((v) => v > 0.5)); if (now && !was) tap(performance.now()); was = now }, 4)
    /** How far each tap lies from the beat next to it, in ms. The first two beats only set the pace. */
    const read = () => middle(taps.map((t) => { let d = 1e9; for (const b of beats.slice(2)) if (Math.abs(t - b) < Math.abs(d)) d = t - b; return d }).filter((d) => Math.abs(d) < GAP * 500))
    const step = (kind: 'sound' | 'picture') => {
      run++; const me = run; taps = []; beats = []; live = true; go.style.display = 'none'; dots.forEach((d) => d.classList.remove('ui-y')); disc.innerHTML = icon(kind === 'sound' ? 'sound' : 'eye'); disc.classList.remove('ui-lit'); say.innerHTML = kind === 'sound' ? '<b>1 of 2.</b> Close your eyes and tap along with the clicks: any key, button, or here.' : '<b>2 of 2.</b> Now without sound: tap whenever it flashes.'
      const t0 = performance.now() + 900; for (let i = 0; i < N; i++) beats.push(t0 + i * GAP * 1000)
      if (kind === 'sound') { ear.look(); const card0 = ear.heard(t0) + ear.delays.sound / 1000; for (let i = 0; i < N; i++) { const o = ctx.createOscillator(), v = ctx.createGain(), at = Math.max(ctx.currentTime, card0 + i * GAP); o.frequency.value = i % 4 ? 1500 : 2100; v.gain.setValueAtTime(0.6, at); v.gain.exponentialRampToValueAtTime(0.001, at + 0.045); o.connect(v).connect(g.audio.mixer.graph.bus.ui); o.start(at); o.stop(at + 0.06) } }
      const loop = () => { if (over || me !== run) return; const now = performance.now(); beats.forEach((b, i) => { if (now >= b) dots[i].classList.add('ui-y') }); if (kind === 'picture') disc.classList.toggle('ui-lit', beats.some((b) => now >= b - 8 && now < b + 90)); if (now < beats[N - 1] + 420) { raf = requestAnimationFrame(loop); return } live = false; finish(kind) }; raf = requestAnimationFrame(loop)
    }
    const again = (why: string) => { say.textContent = why; disc.innerHTML = icon('restart'); go.style.display = ''; label.textContent = 'Once more'; ui.nav.focus(go, true) }
    const finish = (kind: 'sound' | 'picture') => {
      const m = read(); if (m.n < 4 || m.off > 45) { again(m.n < 4 ? 'Hardly any taps came. Tap once for every beat.' : 'That was a little uneven. Find the beat first, then tap on it.'); return }
      if (kind === 'sound') { sound = Math.round(m.at); step('picture'); return }
      const r = { sound: Math.max(-60, Math.min(400, sound)), picture: Math.max(-40, Math.min(200, Math.round(m.at))) }; g.save.$delay = r; g.emit('setting', '$delay', r); disc.innerHTML = icon('check'); disc.classList.remove('ui-lit'); say.innerHTML = `In time. Sound <b>${r.sound} ms</b>, picture <b>${r.picture} ms</b>. Do it again when you change loudspeakers.`; label.textContent = 'Done'; go.style.display = ''; go.dataset.f = 'done'; ui.nav.focus(go, true); go.addEventListener('pick', () => { S.close(); end(r) })
    }
    say.textContent = 'Ten seconds: tap to a click, then to a flash. After that every note is judged by what you hear and see here.'; disc.innerHTML = icon('music'); go.addEventListener('pick', () => { if (go.dataset.f === 'go' && !live) step('sound') }); ui.nav.focus(go, true)
  })
}
