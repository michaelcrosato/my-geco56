// What a racer sees: place, lap, time, item, map, countdown and calls. One set for each player on this device.
import type { Player } from '../../input/input'
import type { Race, Racer } from './race'

const CSS = `
.rc{font-family:var(--g-title,'Arial Black',system-ui,sans-serif);color:#fff;line-height:1;--k:var(--u,calc(var(--g-u,1)*var(--part,1)*1px));text-shadow:0 calc(2*var(--k)) 0 #0008,0 0 calc(8*var(--k)) #0006;font-weight:800;pointer-events:none}
.rc-place{display:flex;align-items:baseline;gap:calc(2*var(--k));font-size:calc(66*var(--k));-webkit-text-stroke:calc(2.5*var(--k)) #14161c;paint-order:stroke fill;transition:color .25s}.rc-place sup{font-size:.42em;align-self:flex-start;margin-top:.12em}.rc-place.hop b{animation:rc-hop .38s}
.rc-lap{font-size:calc(21*var(--k));display:flex;gap:calc(6*var(--k));align-items:baseline;opacity:.96}.rc-lap small{font-size:.74em;opacity:.85;font-family:var(--g-font,inherit)}
.rc-time{text-align:right;font-size:calc(25*var(--k));font-variant-numeric:tabular-nums}.rc-time small{display:block;font-size:.58em;opacity:.8;margin-top:calc(4*var(--k))}
.rc-item{width:calc(74*var(--k));height:calc(74*var(--k));border-radius:calc(20*var(--k));background:#12151dcc;border:calc(3*var(--k)) solid #ffffffd0;box-shadow:0 calc(4*var(--k)) calc(14*var(--k)) #0007;display:grid;place-items:center;position:relative;transition:background .2s,transform .2s}.rc-item>i{width:78%;height:78%;display:grid;place-items:center;font-size:calc(46*var(--k));filter:drop-shadow(0 calc(2*var(--k)) 0 #0006)}.rc-item.empty{opacity:.42}.rc-item.roll>i{animation:rc-roll .14s linear infinite}.rc-item.got{animation:rc-hop .35s}.rc-item b{position:absolute;right:calc(-7*var(--k));bottom:calc(-7*var(--k));background:#fff;color:#14161c;text-shadow:none;border-radius:99px;font-size:calc(17*var(--k));min-width:calc(25*var(--k));height:calc(25*var(--k));display:grid;place-items:center}
.rc-row{display:flex;align-items:center;gap:calc(14*var(--k))}
.rc-map{width:calc(136*var(--k));height:calc(136*var(--k));display:block;margin-left:auto;margin-top:calc(8*var(--k));overflow:visible}
.rc-big{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:4}.rc-big span{font-size:calc(150*var(--k));-webkit-text-stroke:calc(5*var(--k)) #14161c;paint-order:stroke fill;animation:rc-count .9s both cubic-bezier(.2,1.6,.4,1)}.rc-big.go span{color:#7dff6a;font-size:calc(170*var(--k))}
.rc-call{position:absolute;left:0;right:0;top:24%;text-align:center;font-size:calc(38*var(--k));-webkit-text-stroke:calc(2.5*var(--k)) #14161c;paint-order:stroke fill;pointer-events:none;z-index:4}.rc-call span{display:inline-block;animation:rc-in .4s both}.rc-call.bad{color:#ff5a4a}.rc-call.bad span{animation:rc-blink .5s infinite alternate}
.rc-speed{text-align:right;font-size:calc(42*var(--k));font-variant-numeric:tabular-nums}.rc-speed small{font-size:.38em;opacity:.8;margin-left:.2em}.rc-nitro{height:calc(9*var(--k));width:calc(150*var(--k));border-radius:99px;background:#0007;border:calc(2*var(--k)) solid #fff9;margin-top:calc(4*var(--k));overflow:hidden;margin-left:auto}.rc-nitro i{display:block;height:100%;background:linear-gradient(90deg,#2ad0ff,#9dfcff)}
@keyframes rc-hop{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}@keyframes rc-roll{from{transform:translateY(-22%)}to{transform:translateY(22%)}}@keyframes rc-count{0%{transform:scale(2.4);opacity:0}35%{transform:scale(1);opacity:1}80%{opacity:1}100%{transform:scale(.8);opacity:0}}@keyframes rc-in{from{transform:translateY(calc(14*var(--k)));opacity:0}to{transform:none;opacity:1}}@keyframes rc-blink{from{opacity:.35}to{opacity:1}}`
const PLACE = ['#ffd23f', '#e3e9f2', '#ff9d5c', '#ffffff']
export const ordinal = (n: number) => n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'
/** 1:23.45 */
export const clock = (s: number) => !Number.isFinite(s) ? '–' : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export class RaceHud {
  private el: Record<string, HTMLElement> = {}; private dots: SVGElement[] = []; private last: Record<string, any> = {}; private box: HTMLElement; private map?: { x: number; z: number; k: number }; private calls?: { text: string; until: number; bad: boolean }; private rolled = ''
  constructor(readonly race: Race, readonly player: Player, readonly r: Racer) {
    const g = race.g, d = document; if (!d.getElementById('geco-race')) { const s = d.createElement('style'); s.id = 'geco-race'; s.textContent = CSS; d.head.appendChild(s) }
    // Large things lie over this player's part of the screen; the rest sits where the interface puts it.
    this.box = d.createElement('div'); this.box.className = 'rc'; this.box.style.cssText = 'position:absolute;overflow:hidden;pointer-events:none;z-index:3'; g.root.appendChild(this.box); g.onEnd(() => this.box.remove())
    const put = (id: string, html: string, at: string) => { const hud = (player as any).hud ?? (g as any).hud; if (hud?.html) return hud.html(id, html, { at, plate: false }) as HTMLElement; const e = d.createElement('div'), c: Record<string, string> = { 'top-left': 'left:18px;top:16px', 'top-right': 'right:18px;top:16px;text-align:right', 'bottom-right': 'right:20px;bottom:18px' }; e.innerHTML = html; e.style.cssText = `position:absolute;${c[at]}`; this.box.appendChild(e); return e }
    const items = race.items.boxes.length ? '<div class="rc-item empty"><i></i></div>' : ''
    const left = put('race', `<div class="rc rc-row">${items}<div><div class="rc-place"${race.racers.length < 2 ? ' style="display:none"' : ''}><b>1</b><sup>st</sup></div><div class="rc-lap"><small>Lap</small><span>1/${race.laps}</span></div></div></div>`, 'top-left')
    const right = put('race-time', `<div class="rc"><div class="rc-time"><span>0:00.00</span><small></small></div>${this.drawMap()}</div>`, 'top-right'); const q = (e: HTMLElement, s: string) => e.querySelector(s) as HTMLElement
    Object.assign(this.el, { item: q(left, '.rc-item'), place: q(left, '.rc-place'), lap: q(left, '.rc-lap span'), time: q(right, '.rc-time span'), best: q(right, '.rc-time small'), map: q(right, '.rc-map') }); this.dots = [...right.querySelectorAll('.rc-map g')] as any
    if (r.vehicle.kind !== 'kart' && r.vehicle.kind !== 'board') { const s = put('race-speed', `<div class="rc rc-speed"><span>0</span><small>km/h</small>${r.vehicle.tune.nitro ? '<div class="rc-nitro"><i></i></div>' : ''}</div>`, 'bottom-right'); this.el.speed = q(s, 'span'); this.el.nitro = q(s, '.rc-nitro i') }
  }
  private drawMap() {
    const p = this.race.track.outline; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) } const k = 100 / Math.max(x1 - x0, z1 - z0, 1); this.map = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, k }; const at = ([x, z]: number[]) => `${(-(x - this.map!.x) * k).toFixed(1)} ${(-(z - this.map!.z) * k).toFixed(1)}`, d = `M${p.map(at).join('L')}${this.race.track.closed ? 'Z' : ''}`
    const s = this.race.track.at(0), a = [s.pos.x + s.right.x * 9 / k * 0.6, s.pos.z + s.right.z * 9 / k * 0.6], b = [s.pos.x - s.right.x * 9 / k * 0.6, s.pos.z - s.right.z * 9 / k * 0.6]
    return `<svg class="rc-map" viewBox="-58 -58 116 116"><path d="${d}" fill="none" stroke="#10131b" stroke-opacity=".75" stroke-width="11" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M${at(a)}L${at(b)}" stroke="#ff4a3d" stroke-width="3"/>${this.race.racers.map((r) => `<g><circle r="${r === this.r ? 6.5 : 4.6}" fill="${r.color}" stroke="${r === this.r ? '#fff' : '#10131b'}" stroke-width="${r === this.r ? 2.6 : 1.6}"/></g>`).join('')}</svg>`
  }
  private set(key: string, v: any, fn: () => void) { if (this.last[key] !== v) { this.last[key] = v; fn() } }
  /** A big word in the middle. */
  big(text: string, go = false) { const e = this.el.big ??= this.box.appendChild(document.createElement('div')); e.className = `rc-big${go ? ' go' : ''}`; e.innerHTML = `<span>${text}</span>` }
  /** A line across the upper part for a moment. */
  call(text: string, seconds = 2, bad = false) { this.calls = { text, until: this.race.g.time + seconds, bad } }
  /** A table of names, times and points, with everybody's face, beside the scene. */
  table(title: string, rows: { place: number; name: string; color: string; time?: string; points?: string; me: boolean; portrait?: any; was?: number }[]) { const hud = (this.player as any).hud ?? (this.race.g as any).hud; hud?.standings?.(title, rows.map((r) => ({ name: r.name, color: r.color, place: r.place, me: r.me, portrait: r.portrait, was: r.was, gain: r.points && r.time !== undefined ? r.points : undefined, score: r.time ?? r.points })), { seconds: 0 }) }
  clear() { ((this.player as any).hud ?? (this.race.g as any).hud)?.standings?.(null) }
  hide() { this.clear(); for (const id of ['race', 'race-time', 'race-speed']) ((this.player as any).hud ?? (this.race.g as any).hud)?.remove?.(id); this.box.remove() }
  frame() {
    const { race, r, el } = this, g = race.g, v = r.vehicle, [x, y, w, h] = g.render.rects()[Math.min(this.player.view, g.render.rigs.length - 1)] ?? [0, 0, g.render.width, g.render.height]; this.set('rect', `${x},${y},${w},${h}`, () => { this.box.style.left = x + 'px'; this.box.style.bottom = y + 'px'; this.box.style.width = w + 'px'; this.box.style.height = h + 'px'; const u = parseFloat(getComputedStyle(g.root).getPropertyValue('--g-u')) || 1; this.box.style.setProperty('--part', String(Math.min(1, Math.max(0.6, Math.min(w / 600, h / 400) / u)))) })
    this.set('place', r.place, () => { el.place.innerHTML = `<b>${r.place}</b><sup>${ordinal(r.place)}</sup>`; el.place.style.color = PLACE[Math.min(3, r.place - 1)]; el.place.classList.remove('hop'); void el.place.offsetWidth; el.place.classList.add('hop') })
    this.set('lap', Math.min(race.laps, Math.max(1, r.lap)), () => { el.lap.textContent = `${Math.min(race.laps, Math.max(1, r.lap))}/${race.laps}` }); const t = r.done ? r.time : Math.max(0, race.time); this.set('time', Math.floor(t * 30), () => { el.time.textContent = clock(t) }); this.set('best', r.best, () => { el.best.textContent = Number.isFinite(r.best) ? `Best ${clock(r.best)}` : '' })
    if (el.item) {
      if (r.roll > 0) { const names = Object.keys(race.items.defs), n = names[Math.floor(g.time * 11) % names.length]; if (n !== this.rolled) { this.rolled = n; const d = race.items.defs[n]; el.item.className = 'rc-item roll'; (el.item.firstChild as HTMLElement).innerHTML = race.picture(d); el.item.style.background = '#12151dcc' } this.last.item = '' }
      else this.set('item', `${r.item}${r.left}`, () => { const d = r.item ? race.items.defs[r.item] : undefined; el.item.className = `rc-item ${d ? 'got' : 'empty'}`; el.item.innerHTML = `<i>${d ? race.picture(d) : ''}</i>${d && r.left > 1 ? `<b>${r.left}</b>` : ''}`; el.item.style.background = d ? `${d.color}` : '#12151dcc'; this.rolled = '' })
    }
    const m = this.map!; race.racers.forEach((o, i) => { const p = o.vehicle._ob.position; this.dots[i]?.setAttribute('transform', `translate(${(-(p.x - m.x) * m.k).toFixed(1)} ${(-(p.z - m.z) * m.k).toFixed(1)})`) })
    if (el.speed) this.set('speed', v.kmh, () => { el.speed.textContent = String(v.kmh) }); if (el.nitro) this.set('nitro', Math.round(v.nitro * 50), () => { el.nitro.style.width = `${v.nitro * 100}%` })
    if (r.wrong > 0.9 && !r.done) ((this.player as any).hud ?? (g as any).hud)?.warning?.('Wrong way!')
    const c = this.calls && g.time < this.calls.until ? this.calls : undefined; this.set('call', c?.text, () => { el.call?.remove(); delete el.call; if (c) { const e = el.call = this.box.appendChild(document.createElement('div')); e.className = `rc-call${c.bad ? ' bad' : ''}`; e.innerHTML = `<span>${esc(c.text)}</span>` } })
  }
}
