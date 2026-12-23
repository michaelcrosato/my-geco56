// The screens of online play: opening a room, joining one, waiting in it, and short news while playing. With the interface module it
// uses its panels, buttons and themes; without it a plain stand-in. Everything can be done with a mouse, a finger, keys, a controller
// or a TV remote.
import { iconSvg } from '../ui/icons'
import { guard } from '../core/errors'
import type { Net, NetNews, Person } from './net'
import { qrSvg } from './qr'
import { LETTERS } from './signal'

const WORDS = {
  online: 'Play online', yourname: 'Your name', openroom: 'Open a room', orjoin: 'or join one', join: 'Join', opening: 'Opening a room …', joining: 'Looking for room {code} …', cancel: 'Cancel', code: 'Room code', scan: 'Scan it with a phone, or send the link', scantv: 'Scan it with a phone or tablet to join', tell: 'Your friends open this same game, choose “Play online” and enter these letters.',
  copylink: 'Copy the link', copied: 'Copied', sharelink: 'Send the link', start: 'Start', ready: 'I am ready', notready: 'Not ready yet', waits: 'Waiting for {name} to start', needs: 'At least {n} players are needed', leaveroom: 'Leave the room', you: 'you', cpus: '{n} computer players', cpu: '1 computer player', here: 'People at this device', mode: 'Mode', level: 'Level', running: 'The game is running. You will be in at once.',
  came: '{name} is here', went: '{name} has left', plays: '{name} plays along', took: 'The computer takes over for {name}', leads: '{name} leads the room now', youlead: 'You lead the room now', lost: 'Connection lost. Looking for the others …', catching: 'Catching up …', waiting: 'Waiting for {name} …', others: 'the others', phones: 'Phones as controllers', phonetell: 'Every phone that scans this is a controller for this screen.', nophones: 'No phone yet', done: 'Done', next: 'You are in from the next round', free: 'Free seat', returning: 'Going back to room {code} …', gone: 'You were in room {code}, but it is closed now.', nobody: 'Room {code} is not open.', retry: 'Try again', alone: 'Play alone', slow: 'This device is too slow to keep up with the others',
}
const HUES = ['#ff5a4e', '#3f9bff', '#ffc53a', '#49cf73', '#b678ff', '#ff8fd0', '#5fe0e0', '#ff9a3f']
// "12u" is 12 interface units, "15t" a text size that is never too small to read.
const CSS = `
.net{--n:calc(var(--g-u,1)*1px);display:flex;flex-direction:column;gap:14u;font-family:var(--g-font,system-ui,sans-serif);color:var(--g-ink,#f2f4f8)}
.net label,.net-line{display:flex;align-items:center;gap:14u;min-height:46u}
.net label>span,.net-line>b{flex:1;font-weight:600;font-size:16t}
.net input{font:600 18t/1 var(--g-font,system-ui,sans-serif);color:inherit;background:rgba(127,127,127,.16);border:0;border-radius:var(--g-round,10px);box-shadow:inset 0 0 0 1.5px var(--g-line,rgba(255,255,255,.22));height:46u;padding:0 14u;width:210u;outline:none;box-sizing:border-box;-webkit-appearance:none;user-select:text;-webkit-user-select:text}
.net input.on,.net input:focus{box-shadow:inset 0 0 0 2.5px var(--g-accent,#ffc53a)}
.net-row{display:flex;flex-wrap:wrap;gap:10u;align-items:center;justify-content:center}
.net-or{display:flex;align-items:center;gap:14u;opacity:.65;font-size:14t;margin:2u 0}.net-or::before,.net-or::after{content:'';flex:1;height:1px;background:currentColor;opacity:.45}
.net .net-code{position:relative;display:flex;gap:8u}
.net-code i{display:grid;place-items:center;width:52u;height:60u;border-radius:var(--g-round,10px);background:rgba(127,127,127,.16);box-shadow:inset 0 0 0 1.5px var(--g-line,rgba(255,255,255,.22));font:700 32t/1 var(--g-font,system-ui,sans-serif);font-style:normal}
.net-code input{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:32t;letter-spacing:30u;cursor:pointer}
.net-code:focus-within i,.net-code.on i{box-shadow:inset 0 0 0 2px var(--g-accent,#ffc53a)}.net-code:focus-within i.at,.net-code.turn i.at{background:var(--g-accent,#ffc53a);color:var(--g-accent-ink,#14161c)}
.net-code i{position:relative}.net-code.turn i.at::before,.net-code.turn i.at::after{content:'';position:absolute;left:50%;margin-left:-7u;border:7u solid transparent}.net-code.turn i.at::before{top:-15u;border-bottom-color:var(--g-accent,#ffc53a)}.net-code.turn i.at::after{bottom:-15u;border-top-color:var(--g-accent,#ffc53a)}
.net-why{margin:0;text-align:center;font-size:15t;line-height:1.4;color:var(--g-bad,#ff7a6b);text-wrap:balance}.net-why:empty{display:none}
.net-spin{width:54u;height:54u;margin:18u auto 4u;border-radius:50%;border:5u solid rgba(127,127,127,.28);border-top-color:var(--g-accent,#ffc53a);animation:net-spin 1s linear infinite}@keyframes net-spin{to{transform:rotate(1turn)}}
.net-calm{text-align:center;font-size:16t;opacity:.85;margin:0;text-wrap:balance;line-height:1.4}
.net-room{display:grid;grid-template-columns:auto minmax(0,1fr);gap:22u 28u;align-items:start}
.net-invite{display:flex;flex-direction:column;align-items:center;gap:8u;width:216u;text-align:center}
.net-invite small{font-size:13t;opacity:.72;line-height:1.35;text-wrap:balance}
.net-big{font:800 50t/1 var(--g-title,var(--g-font,system-ui,sans-serif));letter-spacing:.14em;margin:2u 0 2u .14em;user-select:text;-webkit-user-select:text}
.net-qr{width:150u;height:150u;border-radius:calc(var(--g-round,10px)*.7);overflow:hidden;background:#fff}.net-qr svg{display:block;width:100%;height:100%}
.net-side{display:flex;flex-direction:column;gap:10u;min-width:0}
.net-list{display:flex;flex-direction:column;gap:6u}
.net-list>div{display:flex;align-items:center;gap:11u;min-height:44u;padding:0 14u 0 10u;border-radius:var(--g-round,10px);background:rgba(127,127,127,.13);font-size:17t}
.net-list>div>i{flex:none;width:15u;height:15u;border-radius:50%;background:var(--c)}.net-list b{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.net-list small{font-size:13t;opacity:.7;white-space:nowrap}
.net-list .end{margin-left:auto;display:flex;align-items:center;gap:9u;flex:none}.net-list .away{opacity:.45}.net-list .free{background:none;box-shadow:inset 0 0 0 1.5px var(--g-line,rgba(255,255,255,.2));opacity:.7}
.net-list svg{display:block;width:1.05em;height:1.05em}.net-list .yes{color:var(--g-good,#49cf73)}
.net-bars{display:flex;align-items:flex-end;gap:2u;height:14u}.net-bars u{width:4u;background:currentColor;opacity:.25;border-radius:1px}.net-bars u.y{opacity:1}
.net-room{grid-template-columns:190u minmax(0,1fr)!important}.net-room .net-side{gap:12u}.net-room .ui-seats{width:100%;height:262u;flex:none;gap:9u;padding:4u}.short .net-room .ui-seats{height:160u}.net-room .ui-seat>.pick{font-size:18t}.net-room .ui-seat>p{display:none}.net-room .ui-seat .tail .yes{color:var(--g-good,#49cf73)}.net-room .ui-strip-faces{--mug:calc(var(--n)*48);flex:none}.net-room .net-side{overflow:visible}
.net-pills{display:flex;flex-wrap:wrap;gap:8u;justify-content:center}.net-in{display:contents}.net-said:empty{display:none}.net-pills .ui-row.pill{background:rgba(127,127,127,.15);min-height:52u}.net-pills .ui-row.pill.on{background:var(--g-accent)}
.net-said{display:flex;flex-wrap:wrap;gap:6u 22u;justify-content:center;font-size:16t}.net-said small{opacity:.7;margin-right:7u}.net-gone{font-size:20t;font-weight:700;opacity:1}
.net-gone~.net-row,.net-gone{margin-top:4u}.net.net-gone{align-items:center}
.net-pick{display:flex;align-items:center;gap:4u;border-radius:var(--g-round,10px);cursor:pointer;margin:0 -8u;padding:0 8u;min-height:42u}.net-pick>b{flex:1;font-weight:600;font-size:16t}
.net-pick span{min-width:104u;text-align:center;font-weight:700;font-size:16t}.net-pick button{all:unset;cursor:pointer;width:36u;height:40u;display:grid;place-items:center;font-size:17t}
.net-pick.on{background:var(--g-accent,#ffc53a);color:var(--g-accent-ink,#14161c)}
.net.net-foot{flex-direction:row;flex-wrap:wrap;gap:10u;align-items:center;justify-content:flex-end;padding:6u 26u 20u}.net-foot .net-calm{flex:1 1 160u;text-align:left}
.tall .net-room{grid-template-columns:1fr!important}.tall .net-room .ui-seats{height:auto}.tall .net-room .ui-seat{height:auto}.tall .net-room .ui-seat>.pic{flex:none;height:96u}.tall .net-room .ui-seat .stats{display:none}.short .net-room .ui-seat .stats{display:none}.short .net-room{grid-template-columns:max-content minmax(0,1fr)!important}.tall .net-qr{display:none}.tall .net-scan{display:none}.tall .net-invite{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:2u 16u;text-align:left}.tall .net-invite small:first-child{grid-column:1}.tall .net-invite .net-big{grid-column:1;margin:0;font-size:40t}.tall .net-invite .ui-btn{grid-column:2;grid-row:1/3}.tall .guest .net-qr,.tall .guest .net-scan{display:none}.tall .net-invite{width:auto}.tall .net-foot{justify-content:center;row-gap:20u}.tall .net-foot .net-calm{flex:1 0 100%;text-align:center}
.short .net-room{gap:8u 22u}.short .net-qr{width:118u;height:118u}.short .net-big{font-size:34t}.short .net-invite{gap:5u;width:auto;min-width:150u;max-width:190u}.short .net-list>div{min-height:36u}.short .net.net-foot{padding:4u 20u 12u}
.net-pill{position:absolute;z-index:60;left:50%;top:calc(var(--g-top,14px) + 6px);transform:translate(-50%,-160%);--n:calc(var(--g-u,1)*1px);display:flex;align-items:center;gap:10u;padding:10u 20u;border-radius:99px;background:rgba(12,14,20,.82);color:#fff;font:600 15t/1.2 var(--g-font,system-ui,sans-serif);transition:transform .3s cubic-bezier(.2,.8,.3,1.1),opacity .2s;opacity:0;pointer-events:none;overflow:hidden;white-space:nowrap}
.net-pill.y{transform:translate(-50%,0);opacity:1}.net-pill u{position:absolute;left:0;bottom:0;height:3u;background:var(--g-accent,#ffc53a)}
.net-plain{position:absolute;inset:0;z-index:50;display:grid;place-items:center;background:rgba(8,10,16,.66);padding:var(--g-top,16px) var(--g-right,16px) var(--g-bottom,16px) var(--g-left,16px)}
.net-plain>div{max-width:100%;max-height:100%;overflow:auto;box-sizing:border-box;padding:22px 26px 26px;border-radius:18px;background:var(--g-paper,#1d222d);box-shadow:0 24px 80px #000a}.net-plain h2{margin:0 0 16px;font:800 26px/1.1 system-ui,sans-serif;color:#fff}
.net-btn{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:9u;min-height:46u;padding:0 22u;border-radius:var(--g-round,10px);background:rgba(127,127,127,.24);font:700 17t/1 var(--g-font,system-ui,sans-serif)}.net-btn svg{width:1.1em;height:1.1em}
.net-btn.lead{background:var(--g-accent,#ffc53a);color:var(--g-accent-ink,#14161c)}.net-btn.on{box-shadow:0 0 0 3px #fff8}.net-btn.off{opacity:.45}
`.replace(/([\d.]+)u\b/g, 'calc(var(--n)*$1)').replace(/([\d.]+)t\b/g, 'max(var(--g-min,13px),calc(var(--n)*$1))').replace('font-size:32t', 'font-size:32px')
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
interface Panel { body: HTMLElement; close(): void; layer?: any }

export class Lobby {
  private panel?: Panel; private view: string = ''; private draw: () => void = () => {}; private pill?: HTMLElement; private news: [string, number][] = []; private waited = 0; private first = true; private styled = false; private busy = false
  constructor(readonly net: Net) {
    net.watch((what, who) => this.hear(what, who))
    // The interface module adds what is in this list to the title screen.
    const ui = (net.g as any).ui, items = ui?.shell?.items; if (net.enabled) items?.push({ id: 'online', label: this.word('online'), icon: 'globe', order: 10, run: () => this.open() })
    // On a TV phones are the best controllers there are.
    if (ui?.tv && net.canPads) items?.push({ id: 'phones', label: this.word('phones'), icon: 'phone', order: 12, run: () => this.openPads() })
  }
  /** Words can be changed in game({ menu: { words: { … } } }), for other languages. */
  private word(k: keyof typeof WORDS, o: Record<string, any> = {}) { return String((this.net.g.config as any).menu?.words?.[k] ?? WORDS[k]).replace(/\{(\w+)\}/g, (_, n) => o[n] ?? '') }
  private get ui() { return (this.net.g as any).ui }

  // ---- opening and closing ----
  /** Is the screen open? */
  get shown() { return !!this.panel }
  /** Opens the screen: the room if there is one, or the way to it. */
  open() { this.show(this.net.status === 'off' ? 'home' : this.net.status === 'connecting' ? 'wait' : 'room') }
  /** Opens the screen that lets phones be controllers. */
  openPads() { this.net.openPads(); this.show('pads') }
  close() { const p = this.panel; this.undo?.(); this.undo = undefined; this.panel = undefined; this.view = ''; this.draw = () => {}; p?.close() }
  private style() { if (this.styled) return; this.styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s) }
  private show(view: 'home' | 'wait' | 'room' | 'pads' | 'gone') {
    this.style(); if (this.view === view && this.panel) { this.draw(); return }
    // Back from the room or from waiting leaves it; back from the first page only closes the screen.
    const back = () => { this.panel = undefined; const v = this.view; this.view = ''; if (v === 'room' || v === 'wait') { this.net.leave(); this.open() } }
    if (!this.panel || !this.panel.body.isConnected) {
      const shell = this.ui?.shell, title = this.word(view === 'pads' ? 'phones' : 'online'), s = shell?.sheet?.(title, '', { back, wide: true }); this.panel = s ? { body: s.body, close: s.close, layer: s.layer } : plainPanel(this.net.g.root, title, back)
    }
    this.undo?.(); this.undo = undefined; this.view = view; const body = this.panel.body, box = h('div', `net net-${view}`), frame = body.parentElement!; body.textContent = ''; body.append(box); this.draw = () => {}
    frame.querySelector('.net-foot')?.remove(); frame.style.width = view === 'room' ? 'calc(var(--g-u,1)*1010px)' : view === 'pads' ? 'calc(var(--g-u,1)*760px)' : 'calc(var(--g-u,1)*520px)'
    const first = view === 'home' ? this.home(box) : view === 'gone' ? this.goneView(box) : view === 'wait' ? this.wait(box) : view === 'pads' ? this.padView(box) : this.roomView(box); this.draw(); this.light(first)
  }
  private light(e: HTMLElement) { const nav = this.ui?.nav; if (nav && this.panel?.layer) nav.focus(e, true); else e.focus?.({ preventScroll: true }) }
  private button(label: string, icon: string, fn: () => void, cls = '') {
    const make = this.ui?.shell?.button; if (make) return make.call(this.ui.shell, label, icon, fn, cls) as HTMLElement
    const b = h('button', `net-btn ${cls}`); b.innerHTML = `${iconSvg(this.net.g, icon)}<span class="bt"></span>`; b.lastElementChild!.textContent = label; b.dataset.f = ''; b.addEventListener('pick', () => guard('lobby', fn)); return b
  }
  private relabel(b: HTMLElement, t: string) { const s = b.querySelector('.bt') ?? b; if (s.textContent !== t) s.textContent = t }

  // ---- the first page ----
  private home(box: HTMLElement) {
    const { net } = this, name = h('label'), field = h('input') as HTMLInputElement, why = h('p', 'net-why', net.why); name.append(h('span', '', this.word('yourname')), field)
    Object.assign(field, { value: net.name, maxLength: 16, autocomplete: 'off', spellcheck: false }); field.dataset.f = ''; field.addEventListener('focus', () => { if (!(field as any).was) field.select() }); field.addEventListener('input', () => { net.name = field.value })
    const open = this.button(this.word('openroom'), 'plus', () => this.go(() => net.create()), 'lead'), or = h('div', 'net-or', this.word('orjoin')), row = h('div', 'net-row'), lead = h('div', 'net-row')
    const code = this.codeField((c) => this.go(() => net.join(c))); row.append(code.el, this.button(this.word('join'), 'sign_in', () => code.send())); lead.append(open); box.append(name, lead, or, row, why)
    if (net.canPads && !this.ui?.tv && !this.ui?.touch) { const more = h('div', 'net-row'); more.append(this.button(this.word('phones'), 'phone', () => { const p = this.panel; this.panel = undefined; this.view = ''; p?.close(); this.openPads() }, 'sub')); box.append(more) }
    this.draw = () => { why.textContent = net.why }; return open
  }
  /** The code for phones, and the phones that are there. */
  private padView(box: HTMLElement) {
    box.className = 'net net-room'; const invite = h('div', 'net-invite'), side = h('div', 'net-side'), list = h('div', 'net-list'), foot = h('footer', 'net net-foot'), done = this.button(this.word('done'), 'check', () => { const p = this.panel; this.panel = undefined; this.view = ''; p?.close() }, 'lead'); let drawn = ''
    side.append(h('p', 'net-calm', this.word('phonetell')), list); foot.append(done); box.append(invite, side); this.panel!.body.after(foot)
    this.draw = () => {
      const p = this.net.pads; if (p?.code && drawn !== p.code) { drawn = p.code; invite.textContent = ''; invite.append(h('small', '', this.word('code')), h('div', 'net-big', p.code)); const qr = h('div', 'net-qr'); try { qr.innerHTML = qrSvg(p.link); invite.append(qr) } catch { /* too long to draw */ } }
      list.textContent = ''; const l = [...p?.phones.values() ?? []]; l.forEach((x, n) => { const d = h('div'), dot = h('i'); dot.style.setProperty('--c', HUES[n % 8]); d.append(dot, h('b', '', x.name)); list.append(d) }); if (!l.length) { const d = h('div', 'free'); d.append(h('small', '', this.word('nophones'))); list.append(d) }
    }; return done
  }
  /** Four boxes for the letters: typed, or turned with up and down on a controller or remote. */
  private codeField(done: (code: string) => void) {
    const el = h('div', 'net-code'), field = h('input') as HTMLInputElement, cells = [0, 1, 2, 3].map(() => h('i')); let at = 0, turn = false; el.append(...cells, field)
    Object.assign(field, { maxLength: 4, autocomplete: 'off', spellcheck: false, autocapitalize: 'characters', enterKeyHint: 'go' }); field.dataset.f = ''; field.setAttribute('aria-label', this.word('code'))
    const draw = () => { cells.forEach((c, i) => { c.textContent = field.value[i] ?? ''; c.classList.toggle('at', i === at) }); el.classList.toggle('turn', turn) }, send = () => { if (field.value.length === 4) done(field.value); else this.light(field) }
    field.addEventListener('input', () => { field.value = field.value.toUpperCase().replace(new RegExp(`[^${LETTERS}]`, 'g'), ''); at = Math.min(3, field.value.length); turn = false; draw(); if (field.value.length === 4) done(field.value) })
    const adjust = (dx: number, dy: number) => {
      if (!turn) return false
      if (dx) at = Math.max(0, Math.min(3, field.value.length, at + dx)); else { const v = [...field.value], k = v[at] ? LETTERS.indexOf(v[at]) + dy : 0; v[at] = LETTERS[(k + 18) % 18]; field.value = v.join('') } draw(); return true
    }
    ;(field as any)._adjust = adjust; field.addEventListener('blur', () => { turn = false; draw() })
    field.addEventListener('pick', () => {
      const hand = this.ui?.nav?.hand; if (hand === 'mouse' || hand === 'touch' || !hand && !turn && field.value.length === 4) { if (field.value.length === 4) done(field.value); return }
      if (!turn) { if (hand === 'keyboard' && field.value.length === 4) return done(field.value); turn = true; at = Math.min(3, field.value.length); if (!field.value[at]) adjust(0, 0) } else if (at === 3) { turn = false; draw(); return send() } else { at++; if (!field.value[at]) adjust(0, 0) } draw()
    })
    const l = this.panel?.layer, press = l?.press; if (l) l.press = (m: string, ...a: any[]) => { if (turn && m === 'back') { turn = false; draw(); return true } return press?.(m, ...a) }
    draw(); return { el, send }
  }
  /** Does something that takes a moment, and shows how it went. */
  private async go(f: () => Promise<any>) { if (this.busy) return; this.busy = true; try { const p = f(); this.show('wait'); await p } finally { this.busy = false } if (this.panel) this.show(this.net.status === 'off' ? 'home' : 'room') }
  /** Goes to a room whose code came with the address of the page, and says plainly how it went. again: this device was in it before. */
  async enter(f: () => Promise<any>, code: string, again: boolean) { this.back = again; await this.go(f); if (this.net.status === 'off') { this.lost = { f, code, again }; this.show('gone') } this.back = false }
  private back = false; private lost?: { f: () => Promise<any>; code: string; again: boolean }
  /** The room of a link, or the one from before the page was loaded again, is not there. */
  private goneView(box: HTMLElement) {
    const { f, code, again } = this.lost!, row = h('div', 'net-row'), retry = this.button(this.word('retry'), 'restart', () => void this.enter(f, code, again), 'lead'); row.append(retry, this.button(this.word('openroom'), 'plus', () => this.go(() => this.net.create()), ''), this.button(this.word('alone'), 'home', () => { const p = this.panel; this.panel = undefined; this.view = ''; p?.close() }, ''))
    box.append(h('div', 'net-big', code), h('p', 'net-calm net-gone', this.word(again ? 'gone' : 'nobody', { code })), h('p', 'net-calm', this.net.why), row); return retry
  }
  private wait(box: HTMLElement) {
    const text = h('p', 'net-calm'), row = h('div', 'net-row'), cancel = this.button(this.word('cancel'), 'close', () => { this.net.leave() }, 'sub'); row.append(cancel); box.append(h('div', 'net-spin'), text, row)
    this.draw = () => { text.textContent = this.net.code && this.net.room?.members.length !== 1 ? this.word(this.back ? 'returning' : 'joining', { code: this.net.code }) : this.word('opening') }; return cancel
  }

  // ---- the room ----
  /** The way in, and what the others need for it. */
  private invite() {
    const { net } = this, g = net.g, invite = h('div', 'net-invite'), link = net.link, tv = !!this.ui?.tv; invite.append(h('small', '', this.word('code')), h('div', 'net-big', net.code)); if (!link) { invite.append(h('small', '', this.word('tell'))); return invite }
    const qr = h('div', 'net-qr'); try { qr.innerHTML = qrSvg(link); invite.append(qr) } catch { /* an address that long is only good for copying */ }
    const phone = !!navigator.share && matchMedia('(pointer: coarse)').matches, b = this.button(this.word(phone ? 'sharelink' : 'copylink'), phone ? 'share' : 'copy', () => phone ? navigator.share({ title: g.config.title, url: link }).catch(() => {}) : copyText(link).then(() => { this.relabel(b, this.word('copied')); setTimeout(() => this.relabel(b, this.word('copylink')), 1800) }), 'sub'); invite.append(h('small', 'net-scan', this.word(tv ? 'scantv' : 'scan'))); if (!tv) invite.append(b)
    return invite
  }
  private roomView(box: HTMLElement) {
    const { net, ui } = this, g = net.g, p = g.config.players, o = typeof p === 'object' ? p : {}, menu = (g.config as any).menu ?? {}, S = ui?.shell, max = o.max ?? 1, picks = Object.entries(S?.picks ?? menu.picks ?? {}) as [string, any][]
    const invite = this.invite(), side = h('div', 'net-side'), foot = h('footer', 'net net-foot'), hint = h('p', 'net-calm'), opts = h('div', 'net-pills'), pills = h('div', 'net-in'), said = h('div', 'net-said'), rows: HTMLElement[] = []
    const mine = () => net.people.find((x) => x.me)?.data[0] ?? {}, item = (k: string, id: any) => picks.find((x) => x[0] === k)![1].items.find((x: any) => x.id === id), choose = (k: string, id: any) => { net.bring({ [k]: id }); g.save.$picks = { ...g.save.$picks, [k]: id } }
    const pick = (label: string, list: [any, string][], get: () => any, set: (v: any) => void) => { const e = S ? S.pill({ label, pick: { list, get, set } }) as HTMLElement : this.pick(label, list, get, set); rows.push(e); return e }
    // What each device chooses: the people at it, what they bring, and for the host what is played.
    if (max > 2) pills.append(pick(this.word('here'), Array.from({ length: Math.min(4, max) }, (_, i) => [i + 1, String(i + 1)]), () => net.seats, (n) => { net.seats = n }))
    for (const [k, c] of picks) pills.append(pick(c.label, c.items.filter((x: any) => !x.locked).map((x: any) => [x.id, x.label]), () => mine()[k], (id) => choose(k, id)))
    const modes: any[] = (menu.modes ?? []).filter((m: any) => !m.hidden?.(g.save) && !(typeof m.locked === 'function' ? m.locked(g.save) : m.locked)), hosts = h('div', 'net-in'); let mode = modes[0], level: any
    const levels = (): any[] => (mode?.levels === false ? [] : mode?.levels ?? menu.levels ?? []).filter((l: any) => !(typeof l.locked === 'function' ? l.locked(g.save) : l.locked)), name = (l: any) => l.label || String(l.id), set = () => { if (!levels().includes(level)) level = levels()[0]; net.scene = level?.scene ?? mode?.scene ?? 'play'; net.params = { ...mode?.params, ...level?.params, ...(mode ? { mode: mode.id } : {}), ...(level ? { level: level.id } : {}) } }; set()
    const fillHost = () => {
      hosts.textContent = ''; if (modes.length > 1) hosts.append(pick(this.word('mode'), modes.map((m) => [m, name(m)]), () => mode, (m) => { mode = m; set(); fillHost(); this.light(hosts.firstElementChild as HTMLElement) }))
      if (levels().length > 1) hosts.append(pick(this.word('level'), levels().map((l) => [l, name(l)]), () => level, (l) => { level = l; set(); tell() })); for (const r of S?.rules() ?? []) hosts.append(S.pill({ ...r, pick: { ...r.pick, set: (v: any) => { r.pick.set(v); tell() } } }))
    }
    // Everybody sees by which rules it will be played.
    const tell = () => { const rules = [...(modes.length > 1 ? [[this.word('mode'), name(mode)]] : []), ...(levels().length > 1 ? [[this.word('level'), name(level)]] : []), ...(S?.rules() ?? []).map((r: any) => [r.label, r.pick.list.find((x: any) => x[0] === r.pick.get())?.[1] ?? ''])]; net.tellFacts({ rules, bots: rivals() }) }; fillHost()
    const start = this.button(this.word('start'), 'play', () => { if (enough()) { tell(); net.start() } }, 'lead'), ready = this.button(this.word('ready'), 'check', () => net.ready(!net.people.find((x) => x.me)?.ready), 'lead'), leave = this.button(this.word('leaveroom'), 'exit', () => { net.leave(); this.open() }, 'sub')
    const here = () => net.people.filter((x) => !x.away), count = () => here().reduce((n, x) => n + x.seats, 0), enough = () => o.bots || count() >= (o.min ?? 1)
    /** Whom the computer plays: what the host gave it, as long as nobody wants it. */
    const rivals = () => { if (!o.bots) return []; const had: any[] = net.room?.facts.bots ?? [], out: any[] = []; for (let i = 0; i < max - count(); i++) { const x: any = {}; for (const [k, c] of picks) { const taken = [...here().flatMap((y) => y.data.map((d) => d?.[k])), ...out.map((y) => y[k])], fine = (y: any) => y && !y.locked && (c.same || !taken.includes(y.id)), all = c.items as any[]; x[k] = (fine(all.find((y) => y.id === had[i]?.[k])) ? had[i][k] : (all.slice(i * 3 % all.length).concat(all).find(fine) ?? all[i % all.length]).id) } out.push(x) } return out }
    const step = (all: any[], from: any, d: number, fine: (x: any) => boolean) => { const i = Math.max(0, all.findIndex((x) => x.id === from)); for (let j = 1; j <= all.length; j++) { const x = all[(i + d * j + all.length * j) % all.length]; if (!x.locked && fine(x)) return x.id } return from }
    const seats = S ? h('div', `ui-seats ${max > 4 ? 'lots' : ''}`) : undefined, list = h('div', 'net-list'), first = picks.find(([, c]) => c.items.some((x: any) => x.model || x.image)) ?? picks[0]
    const cards: any[] = seats ? Array.from({ length: max }, (_, i) => { const c = ui.boxes.seat(i); seats.append(c.el); c.el.addEventListener('click', (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('[data-d]'); if (!b) return; const [k, c2] = picks[+b.dataset.r!], d = +b.dataset.d!, n = i - count(); ui.sound('ui_move'); if (n < 0) choose(k, step(c2.items, mine()[k], d, (x) => c2.same || !here().some((y) => !y.me && y.data[0]?.[k] === x.id))); else { const bots = rivals(); bots[n][k] = step(c2.items, bots[n][k], d, (x) => c2.same || !here().some((y) => y.data[0]?.[k] === x.id) && !bots.some((y) => y[k] === x.id)); net.tellFacts({ bots }) } this.draw() }); return c }) : []
    const strip = seats && first ? ui.boxes.strip((i: number) => { const it = first[1].items[i], taken = !first[1].same && here().some((y) => !y.me && y.data[0]?.[first[0]] === it.id); if (it.locked || taken) ui.sound('ui_error'); else { ui.sound('ui_move'); choose(first[0], it.id); this.draw() } }) : undefined
    side.append(seats ?? list, ...(strip ? [strip.el] : []), opts, said); opts.append(pills, hosts); foot.append(hint, leave, start, ready); box.append(invite, side); this.panel!.body.after(foot); let host = net.host
    const code = net.code; this.draw = () => {
      if (net.code !== code) { this.view = ''; this.show('room'); return } // it was taken, and there is a new one
      const all = net.people, lead = all.find((x) => x.host), me = all.find((x) => x.me); invite.classList.toggle('guest', !net.host); list.textContent = ''; let n = 0
      // Whoever came later gives way when two want the same.
      for (const [k, c] of picks) if (me && !c.same) { const before = all.slice(0, all.indexOf(me)).map((x) => x.data[0]?.[k]), own = me.data[0]?.[k]; if (!own || before.includes(own)) { const taken = all.filter((x) => x !== me).map((x) => x.data[0]?.[k]), free = c.items.find((x: any) => !x.locked && !taken.includes(x.id)); if (free) { net.bring({ [k]: free.id }); return } } } else if (me && !me.data[0]?.[k]) { const free = c.items.find((x: any) => !x.locked); if (free) { net.bring({ [k]: free.id }); return } }
      if (net.host) tell(); for (const r of rows) (r as any).draw?.()
      const hue = (i: number) => g.players[i]?.color ?? HUES[i % 8], bots: any[] = net.room?.facts.bots ?? [], own: string[][] = []
      if (seats) {
        const put = (v: any) => { cards[n].color(hue(n)); if (first && v.item) (own[first[1].items.indexOf(v.item)] ??= []).push(hue(n)); cards[n++].show(v) }, labels = (d: any) => picks.map(([k]) => ({ label: item(k, d?.[k])?.label ?? '–' }))
        for (const x of all) for (let i = 0; i < (x.away ? 0 : x.seats) && n < max; i++) { const d = x.data[i], it = first && item(first[0], d?.[first[0]]); put({ who: `${x.id}${i}|${it?.id ?? ''}`, head: i ? `${x.name} ${i + 1}` : x.name, kind: 'person', item: it, icon: 'user', rows: d ? labels(d) : [], fixed: !x.me || i > 0, eye: x.me && !i, ready: x.ready && !x.host, tail: i ? '' : [x.me ? esc(this.word('you')) : '', x.host ? `<span class="ic">${iconSvg(g, 'crown_simple')}</span>` : x.ready ? `<span class="ic yes">${iconSvg(g, 'check')}</span>` : '', this.bars(x)].filter(Boolean).join(' ') }) }
        for (let i = 0; n < max; i++) { const d = bots[i], it = d && first && item(first[0], d[first[0]]); put(o.bots ? { who: `c|${it?.id ?? ''}`, head: S.word('computer'), kind: 'cpu', item: it, icon: 'robot', rows: d ? labels(d) : [], fixed: !net.host } : { who: 'e', head: '', kind: 'empty', icon: 'plus', rows: [], tail: esc(this.word('free')) }) }
        strip?.show(first![1].items, own, first![1].items.findIndex((x: any) => x.id === me?.data[0]?.[first![0]]))
      } else { for (const x of all) { list.append(this.person(x, n, picks.map(([k]) => item(k, x.data[0]?.[k])?.label).filter(Boolean).join(', '))); n += x.away ? 0 : x.seats } if (n < max) { const d = h('div', 'free'); d.append(h('small', '', o.bots ? max - n === 1 ? this.word('cpu') : this.word('cpus', { n: max - n }) : `${n} / ${max}`)); list.append(d) } }
      said.textContent = ''; if (!net.host) for (const [k, v] of net.room?.facts.rules ?? []) { const d = h('span'); d.append(h('small', '', String(k)), h('b', '', String(v))); said.append(d) }
      start.style.display = hosts.style.display = net.host ? '' : 'none'; ready.style.display = net.host ? 'none' : ''; start.classList.toggle('off', !enough()); this.relabel(ready, this.word(me?.ready ? 'notready' : 'ready'))
      hint.textContent = net.host ? enough() ? '' : this.word('needs', { n: o.min }) : net.room?.facts.playing ? this.word('running') : this.word('waits', { name: lead?.name ?? '' }); hint.style.display = hint.textContent ? '' : 'none'
      if (host !== net.host) { host = net.host; this.light(host ? start : ready) }
    }; this.undo = () => { for (const c of cards) c.stop() }
    return net.host ? start : ready
  }
  private undo?: () => void
  private bars(x: Person) { if (x.me || !x.ping) return ''; const good = x.ping < 70 ? 4 : x.ping < 130 ? 3 : x.ping < 220 ? 2 : 1; return `<span class="net-bars" title="${x.ping} ms">${[1, 2, 3, 4].map((i) => `<u class="${i <= good ? 'y' : ''}" style="height:${i * 25}%"></u>`).join('')}</span>` }
  private person(x: Person, n: number, picked: string) {
    const d = h('div', x.away ? 'away' : ''), end = h('span', 'end'), dot = h('i'), icon = (name: string, cls = '') => { const s = h('span', cls); s.innerHTML = iconSvg(this.net.g, name); return s }; dot.style.setProperty('--c', this.net.g.players[n]?.color ?? HUES[n % 8]); d.append(dot, h('b', '', x.name)); if (x.seats > 1) d.append(h('small', '', `× ${x.seats}`)); if (x.me) d.append(h('small', '', `(${this.word('you')})`)); if (picked) end.append(h('small', '', picked))
    if (x.host) end.append(icon('crown_simple')); else if (x.ready) end.append(icon('check', 'yes'))
    end.insertAdjacentHTML('beforeend', this.bars(x))
    d.append(end); return d
  }
  /** A line with something to choose: arrows at the sides, or left and right. */
  private pick(label: string, list: [any, string][], get: () => any, set: (v: any) => void): HTMLElement {
    const el = h('div', 'net-pick'), text = h('span'), draw = () => { text.textContent = list.find((x) => x[0] === get())?.[1] ?? list[0]?.[1] ?? '' }, step = (d: number) => { const i = Math.max(0, list.findIndex((x) => x[0] === get())); set(list[(i + d + list.length) % list.length][0]); draw() }, arrow = (d: number, name: string) => { const b = h('button'); b.tabIndex = -1; b.innerHTML = iconSvg(this.net.g, name); b.addEventListener('click', (e) => { e.stopPropagation(); step(d) }); return b }
    el.dataset.f = ''; el.tabIndex = 0; (el as any)._adjust = (dx: number) => { if (!dx) return false; step(dx); return true }; el.append(h('b', '', label), arrow(-1, 'chevron_left'), text, arrow(1, 'chevron_right'))
    ;(el as any).draw = draw; el.addEventListener('pick', () => step(1)); draw(); return el
  }

  // ---- while playing ----
  private hear(what: NetNews, who?: any) {
    const net = this.net, name = who?.name ?? '', playing = net.status === 'playing' || net.status === 'catching up', quiet = net.progress < 1
    if (what === 'start') { this.news = []; this.close() }
    else if (what === 'stop') this.waited = 0
    else if (what === 'over' && net.why && !this.busy) { if (net.g.sceneName === 'title' || !this.ui) this.open(); else this.say(net.why, 7) }
    else if (this.view === 'pads') this.draw()
    else if (!playing) { if (this.panel && !this.busy && this.view !== 'gone') this.show(net.status === 'off' ? 'home' : net.status === 'connecting' ? 'wait' : 'room') }
    else if (quiet) return
    else if (what === 'join' && !who.local) this.say(this.word('plays', { name })); else if (what === 'leave') this.say(this.word(net.g.config.players && (net.g.config.players as any).bots ? 'took' : 'went', { name })); else if (what === 'host') this.say(net.host ? this.word('youlead') : this.word('leads', { name }))
    else if (what === 'live' && !net.g.players.some((p) => p.local)) this.say(this.word('next'), 5)
    if (this.panel && what === 'change') this.draw()
  }
  /** Shows a line at the top for a moment. */
  say(text: string, seconds = 3) { this.news.push([text, seconds]) }
  /** @internal */ frame(dt: number) {
    const net = this.net; if (net.status === 'off' && !this.news.length && !this.pill) return
    // Something that lasts comes before the news.
    const s = net.session, st = net.status; let text = '', part = -1
    if (st === 'lost') text = this.word('lost'); else if (st === 'catching up' && s!.catching!.to - s!.catching!.from > 60) { text = this.word(this.waited > 25 ? 'slow' : 'catching'); part = net.progress } else if (st === 'playing' && s!.waitingFor.length) text = this.word('waiting', { name: s!.waitingFor.join(', ') || this.word('others') })
    this.waited = text ? this.waited + dt : 0; if (this.waited < 0.7) text = ''
    if (!text && this.news.length) { text = this.news[0][0]; if ((this.news[0][1] -= dt) <= 0) { this.news.shift(); text = '' } }
    if (!text && !this.pill) return
    this.style(); if (!this.pill) { this.pill = h('div', 'net-pill'); this.pill.append(h('span'), h('u')); net.g.root.append(this.pill) }
    const [a, b] = [...this.pill.children] as HTMLElement[]; if (text) a.textContent = text; b.style.width = part < 0 ? '0' : `${(part * 100).toFixed(1)}%`; this.pill.classList.toggle('y', !!text)
  }
  /** @internal a scene stands */
  sceneReady() {
    if (this.first) { this.first = false; this.net._arrive() }
    // Back from a game the room is still there.
    else if (this.net.status === 'lobby') this.open()
  }
}

/** Puts text on the clipboard, also where the page is not allowed to ask for it nicely. */
async function copyText(t: string) { try { await navigator.clipboard.writeText(t) } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove() } }
/** Stands in where the interface module is switched off: a panel whose [data-f] elements can be reached with keys and controllers. */
function plainPanel(root: HTMLElement, title: string, back: () => void): Panel {
  const el = h('div', 'net-plain'), box = h('div'), body = h('div'); box.append(h('h2', '', title), body); el.append(box); root.append(el); let open = true, held = ''
  const items = () => [...body.querySelectorAll<HTMLElement>('[data-f]')].filter((e) => e.offsetParent), at = () => items().find((e) => e === document.activeElement)
  const press = (m: string) => {
    const l = items(), now = at(), d = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as any)[m]; if (m === 'ok') now?.dispatchEvent(new CustomEvent('pick')); else if (m === 'back') { close(); back() }
    else if (d && !(now as any)?._adjust?.(d[0], d[1])) l[(Math.max(0, l.indexOf(now!)) + (d[0] + d[1]) + l.length) % l.length]?.focus()
  }
  const key = (e: KeyboardEvent) => { const typing = (e.target as Element).tagName === 'INPUT', m = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: typing ? '' : 'left', ArrowRight: typing ? '' : 'right', Enter: 'ok', Escape: 'back' } as any)[e.key]; e.stopPropagation(); if (m) { e.preventDefault(); press(m) } }
  const click = (e: Event) => { const t = (e.target as Element).closest<HTMLElement>('[data-f]'); if (t) { t.focus(); t.dispatchEvent(new CustomEvent('pick')) } }, lit = () => { for (const e of items()) e.classList.toggle('on', e === document.activeElement) }
  const poll = () => { if (!open) return; requestAnimationFrame(poll); let m = ''; for (const p of navigator.getGamepads?.() ?? []) if (p) { const b = (i: number) => p.buttons[i]?.pressed; m ||= b(0) ? 'ok' : b(1) ? 'back' : b(12) || p.axes[1] < -0.6 ? 'up' : b(13) || p.axes[1] > 0.6 ? 'down' : b(14) || p.axes[0] < -0.6 ? 'left' : b(15) || p.axes[0] > 0.6 ? 'right' : '' } if (m !== held) { held = m; if (m) press(m) } }
  const close = () => { if (!open) return; open = false; el.remove(); removeEventListener('keydown', key, true) }
  addEventListener('keydown', key, true); el.addEventListener('click', click); el.addEventListener('focusin', lit); poll(); return { body, close }
}
