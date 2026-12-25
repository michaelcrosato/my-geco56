// Phones as controllers for one shared screen. The computer opens a small room of its own; a phone that opens the same page with #pad=CODE does not run
// the game but shows its touch controls, and sends what the thumbs do. In menus it shows arrows, OK and Back instead.
import { iconSvg } from '../ui/icons'
import { FRAME_BYTES, type Player } from '../input/input'
import { Reader, Writer, getChange, putChange } from './codec'
import type { Net } from './net'
import { Feed } from './pace'
import { Room, newId, type RoomSetup } from './room'
import { shown, sourceOf, t } from '../ui/lines'
import { esc } from '../ui/ui'

const INPUT = 9, GOT = 10, TALK = 11
const CODE = /[#&]pad=([a-z]{4})\b/i
/** Is this page only a controller? */
export const isPad = () => typeof location === 'object' && CODE.test(location.hash)
/** A controller needs no models, pictures or sounds: only letters and icons. Called before the game reads its list of assets. */
export function travelLight() { const el = document.getElementById('geco-manifest'); if (el) el.textContent = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(listed() || '{}')).filter(([k]) => /^(font|data):/.test(k)))) }
export const listed = () => document.getElementById('geco-manifest')?.textContent ?? ''
const talk = (o: any) => new Writer().u8(TALK).json(o).done(), wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

interface Phone { id: string; name: string; n: number; feed: Feed; yaw: number; pitch: number; fresh: boolean; told: string }
/** The side of the shared screen. */
export class PadHost {
  readonly phones = new Map<string, Phone>(); private room: Room; private t = 0
  constructor(readonly net: Net, setup: RoomSetup, private changed: () => void) {
    const room: Room = this.room = new Room(`${sourceOf(net.g.config.title)}/pads`, { id: newId(), name: 'Screen', seats: 1 }, { ...setup, max: 9 }, {
      change: () => changed(), hello: () => ({}), closed: () => false, led: () => {}, over: () => { this.phones.clear(); changed() },
      joined: (m) => { let n = 10; while ([...this.phones.values()].some((p) => p.n === n)) n++; this.phones.set(m.id, { id: m.id, name: m.name, n: this.phones.get(m.id)?.n ?? n, feed: new Feed(1), yaw: 0, pitch: 0, fresh: true, told: '' }); changed() },
      left: (m) => { this.phones.delete(m.id); changed() },
      data: (from, d) => {
        const p = this.phones.get(from), r = new Reader(d), kind = r.u8(); if (!p) return
        if (kind === INPUT) { const first = r.num(), n = r.num(); let was = new Uint8Array(FRAME_BYTES); for (let i = 0; i < n; i++) { const f = was.slice(); getChange(r, f); p.feed.add(first + i, f); was = f } room.send(from, new Writer(8).u8(GOT).num(p.feed.seq).done(), false) }
        else if (kind === TALK) this.key(p, r.json().k)
      },
    }); room.facts = { pads: true }
  }
  get code() { return this.room.code }
  get link() { return `${location.href.split('#')[0]}#pad=${this.code}` }
  open() { return this.room.create() }
  close() { this.room.leave() }
  private get devices() { return this.net.g.inputs.devices as any }
  private device(p: Phone) { return this.devices.controller?.(`pad:${p.n}`) }
  /** The player a phone belongs to: the one it joined as, or the only one here. */
  private owner(p: Phone): Player | undefined { const here = this.net.g.players.filter((x) => x.local && !x.bot); return here.find((x) => this.devices.seat?.(x).claim?.id === `pad:${p.n}`) ?? (here.length === 1 ? here[0] : undefined) }
  /** A button for menus. */
  private key(p: Phone, k: string) {
    const d = this.devices, who = this.owner(p); if (!d.menus) return
    if (k === 'ok' && !(who && d.seat(who).claim) && d.offer?.(`pad:${p.n}`)) return // someone new for the lobby
    if (!d.playing(who)) d.menus.send(k, who, this.device(p)); else if (k === 'start' || k === 'back') d.wantPause()
  }
  /** Several people at this screen: gives each a phone, in the order they came. */
  seat() { const l = [...this.phones.values()], g = this.net.g, here = g.players.filter((p) => p.local && !p.bot); if (l.length && here.length > 1) (g.inputs as any).assign?.(g.players.map((p) => { const i = here.indexOf(p); return l[i] && this.device(l[i]) })) }
  /** Mixes what the phones say into this step's input of their players. */
  fill(local: Uint8Array[]) {
    for (const p of this.phones.values()) {
      const f = p.feed.next(), who = this.owner(p), out = who && local[who.index]; if (!p.feed.seq || !who || !out) continue
      const v = new DataView(f.buffer, f.byteOffset), o = new DataView(out.buffer, out.byteOffset), yaw = (v.getUint16(10, true) / 65535 - 0.5) * 2 * Math.PI, pitch = v.getInt16(12, true) / 10000, size = (d: DataView) => d.getInt8(8) ** 2 + d.getInt8(9) ** 2
      o.setUint32(0, (o.getUint32(0, true) | v.getUint32(0, true)) >>> 0, true); for (let i = 4; i < 8; i++) out[i] = Math.max(out[i], f[i]); if (size(v) > size(o)) { out[8] = f[8]; out[9] = f[9] }
      // The phone looks about in a world of its own; only how far it turned counts here.
      if (!p.fresh && (yaw !== p.yaw || pitch !== p.pitch)) { const c = who.camera; c.turn(-wrap(yaw - p.yaw), pitch - p.pitch); o.setUint16(10, Math.round((wrap(c.yaw) / Math.PI * 0.5 + 0.5) * 65535), true); o.setInt16(12, Math.round(c.pitch * 10000), true) }
      p.yaw = yaw; p.pitch = pitch; p.fresh = false; if (this.devices.kind?.(who) !== 'touch') this.devices.heard?.(who, 'touch')
    }
  }
  /** Tells each phone whether to show its controls or the buttons for menus, and whose. */
  frame(dt: number) {
    if ((this.t += dt) < 0.12) return; this.t = 0
    for (const p of this.phones.values()) { const d = this.devices, who = this.owner(p), o = { menu: d.playing ? !d.playing(who) : false, name: who && this.net.g.players.filter((x) => !x.bot).length > 1 ? who.name : '', color: who?.color ?? '#8d96ab', look: !!who && !!d.view?.turns(who) }, s = JSON.stringify(o); if (s !== p.told) { p.told = s; this.room.send(p.id, talk(o), true) } }
  }
  /** Shakes a player's phone. False if they have none. */
  rumble(who: Player, strength: number, seconds: number) { for (const p of this.phones.values()) if (this.owner(p) === who) { this.room.send(p.id, talk({ shake: Math.round(Math.min(400, seconds * 1000 * (0.35 + strength * 0.65))) }), false); return true } return false }
}

const CSS = `
.ui-phonepad{position:absolute;inset:0;pointer-events:none;--c:#8d96ab;background:radial-gradient(90% 120% at 50% 118%,var(--c) -30%,transparent 62%),linear-gradient(#171b26,#0d1017);color:#fff;font:600 16px/1.3 var(--g-font,system-ui,sans-serif);transition:background .4s}
.ui-phonepad header{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 12px);transform:translateX(-50%);display:flex;align-items:center;gap:9px;padding:8px 16px;border-radius:99px;background:#ffffff14;white-space:nowrap}.ui-phonepad header i{width:12px;height:12px;border-radius:50%;background:var(--c)}
.ui-phonepad header.ui-off i{background:#ff5a4e;animation:ui-pad 1s infinite}@keyframes ui-pad{50%{opacity:.2}}
.ui-pad-menu,.ui-pad-stop{pointer-events:auto}.ui-pad-menu{position:absolute;inset:0;z-index:70;display:none;grid-template-columns:1fr 1fr;align-items:center;justify-items:center;background:inherit;touch-action:none}.ui-phonepad.ui-menu .ui-pad-menu{display:grid}
.ui-pad-menu button{all:unset;display:grid;place-items:center;border-radius:50%;background:#ffffff1c;box-shadow:inset 0 0 0 2px #ffffff26;cursor:pointer;-webkit-tap-highlight-color:transparent}.ui-pad-menu button.ui-on{background:#fff;color:#14161c;transform:scale(.95)}.ui-pad-menu svg{width:44%;height:44%}
.ui-pad-way{--s:min(74px,17vmin);display:grid;grid-template-columns:repeat(3,var(--s));grid-template-rows:repeat(3,var(--s));gap:6px}.ui-pad-way button{width:var(--s);height:var(--s);border-radius:24%}
.ui-pad-do{display:flex;align-items:center;gap:22px}.ui-pad-do .ui-ok{width:min(140px,34vmin);height:min(140px,34vmin);background:var(--c);font-size:24px}.ui-pad-do .ui-back{width:min(84px,20vmin);height:min(84px,20vmin)}
.ui-pad-stop{position:absolute;right:calc(env(safe-area-inset-right,0px) + 14px);top:calc(env(safe-area-inset-top,0px) + 12px);width:44px;height:44px;border-radius:50%;border:0;background:#ffffff1c;color:#fff;display:grid;place-items:center;z-index:30}.ui-pad-stop svg{width:20px;height:20px}
@media (orientation:portrait){.ui-pad-menu{grid-template-columns:1fr;grid-template-rows:1fr 1fr}}`
/** The side of the phone: a scene with nothing in it but controls. */
export function runPad(net: Net, setup: RoomSetup) {
  const g = net.g, code = CODE.exec(location.hash)![1].toUpperCase(), el = document.createElement('div'), style = document.createElement('style'); style.textContent = CSS; document.head.append(style)
  const icon = (n: string) => iconSvg(g, n, '100%'), arrow = (r: number) => `<svg viewBox="0 0 24 24" style="transform:rotate(${r}deg)"><path fill="currentColor" d="M12 6l8 10H4z"/></svg>`
  el.className = 'ui-phonepad ui-menu'; el.innerHTML = `<header class="ui-off"><i></i><span>${code} …</span></header><button class="ui-pad-stop" data-k="start" aria-label="${esc(t`Pause`)}">${icon('pause')}</button><div class="ui-pad-menu"><div class="ui-pad-way"><i></i><button data-k="up">${arrow(0)}</button><i></i><button data-k="left">${arrow(-90)}</button><i></i><button data-k="right">${arrow(90)}</button><i></i><button data-k="down">${arrow(180)}</button><i></i></div><div class="ui-pad-do"><button class="ui-back" data-k="back" aria-label="${esc(t`Back`)}">${icon('back')}</button><button class="ui-ok" data-k="ok">${esc(t`OK` /* a large button on a phone: chooses what is lit in a menu, max 6 */)}</button></div></div>`
  const head = el.querySelector('header')!, text = head.querySelector('span')!; let room!: Room, seq = 0, got = 0, look = true, sentAt = 0, name = ''; const mine: Uint8Array[] = []
  const send = (o: any) => room.send(room.host, talk(o), true), say = () => { const ok = room.status === 'open'; head.classList.toggle('ui-off', !ok); text.textContent = ok ? name || shown(g.config.title) : `${code} …` }
  // Arrows repeat while they are held.
  let timer: any; const stop = () => { clearInterval(timer); el.querySelectorAll('.ui-on').forEach((b) => b.classList.remove('ui-on')) }
  el.addEventListener('pointerdown', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-k]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const k = b.dataset.k!; b.classList.add('ui-on'); navigator.vibrate?.(8); send({ k }); let n = 0; clearInterval(timer); if (/up|down|left|right/.test(k)) timer = setInterval(() => { if (++n > 3) send({ k }) }, 110) }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, stop)
  addEventListener('pointerdown', () => { const n = navigator as any; n.wakeLock?.request('screen').catch(() => {}); if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {}) }, { capture: true })
  g.builtin.pad = () => { document.getElementById('geco-load')?.remove(); g.render.canvas.after(el); g.render.draw = () => {}; const ui = (g as any).ui?.el; if (ui) ui.style.display = 'none'; follow() }
  // The first scene to run. Not in the list of what a tool has set, because no tool is at work here.
  Object.defineProperty(g.tool, 'scene', { value: 'pad', configurable: true, enumerable: false })
  const follow = () => { if (look) g.camera.follow([0, 0, 0], { mode: 'third', collide: false }); else g.camera.look([0, 2, -5], [0, 0, 0]) }
  g.inputs.source = (local) => {
    const t = performance.now(), open = room?.status === 'open'; if (!open && !seq) return local; mine.push(local[0].slice()); seq++; while (mine.length > 240) mine.shift() /* four seconds: a phone that stutters, or whose line is down for a moment, must not lose a press */
    if (!open) return local; const gap = room.lines.get(room.host)?.gap ?? 0; if (t - sentAt < gap) return local
    sentAt = t; while (mine.length > 1 && seq - mine.length < got) mine.shift(); const w = new Writer(256).u8(INPUT).num(seq - mine.length + 1).num(mine.length); let was: Uint8Array = new Uint8Array(FRAME_BYTES); for (const f of mine) { putChange(w, was, f); was = f } room.send(room.host, w.done(), false); return local
  }
  net.phone = () => `${room?.status} by ${room?.lines.get(room.host)?.kind}, ${seq} steps told, ${got} heard, ${mine.length} kept`
  const start = () => {
    room = new Room(`${sourceOf(g.config.title)}/pads`, { id: newId(), name: net.name, seats: 1, pad: true }, setup, {
      change: say, hello: () => ({}), closed: () => false, joined() {}, left() {}, led() {},
      data: (_, d) => {
        const r = new Reader(d), kind = r.u8(); if (kind === GOT) { got = Math.max(got, r.num()); return } if (kind !== TALK) return
        const o = r.json(); if (o.shake) { navigator.vibrate?.(o.shake); return }
        el.classList.toggle('ui-menu', o.menu); el.style.setProperty('--c', o.color); name = o.name; if (look !== o.look) { look = o.look; follow() } say()
      },
      over: (why) => { head.classList.add('ui-off'); text.textContent = why || code; el.classList.add('ui-menu'); setTimeout(start, 3000) },
    }); room.join(code)
  }; start()
}
