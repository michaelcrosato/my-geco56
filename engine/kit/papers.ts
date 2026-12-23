// Letters, notes, reports, screens, photographs and newspapers that one really reads, and the journal that keeps them.
import type { Game, Plugin } from '../game'
import { check, pickNamed } from '../core/errors'
import { paintSheet } from './sheet'
import { drawPlan, hasPlan, planTick } from './plan'

export interface ReadOptions {
  title?: string
  /** What stands on it. An empty line starts a paragraph, *stars* underline or strike home. */ text: string
  /** Default 'note'. */ look?: 'letter' | 'note' | 'report' | 'screen' | 'photo' | 'newspaper'
  /** Who signed it. */ by?: string
  /** Shown as the writer put it: '14 March 1987'. */ date?: string
  /** Stamped across a corner: 'CONFIDENTIAL'. */ stamp?: string
  /** A picture on it: a library texture or a data: address. Photos need one. */ image?: string
  /** Old blood on the sheet. */ stained?: boolean
  /** Kept in the journal. Default true. */ keep?: boolean
  /** The world goes on while it is read. Default: it waits for somebody who plays alone. */ live?: boolean
}
const LOOKS = { letter: 1, note: 1, report: 1, screen: 1, photo: 1, newspaper: 1 }
/** Fonts that the build packs with every g.read(): a hand, a typewriter, a printer and a terminal. */
const HAND = 'Caveat,"Segoe Print","Bradley Hand",cursive', TYPE = '"Special Elite","American Typewriter","Courier New",monospace', SERIF = '"Playfair Display",Georgia,serif', TERM = 'VT323,"Courier New",monospace', FAMILY: Record<string, string> = { letter: HAND, note: HAND, photo: HAND, report: TYPE, newspaper: SERIF, screen: TERM }
const CSS = `.ui-paper .ui-panel{width:min(92vw,calc(var(--u)*640))!important;max-height:94%!important;margin:0!important;padding:0!important;color:#2a2119;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;clip-path:none!important;backdrop-filter:none!important;transform:rotate(-.6deg)}
.ui-paper .ui-panel::before,.ui-paper .ui-panel::after{content:none!important}.ui-paper>header{position:absolute;z-index:2;right:calc(var(--g-right,0px) + 14px);top:calc(var(--g-top,0px) + 14px)}.ui-paper .ui-x{color:#efe6d2!important;background:rgba(20,16,12,.72)!important;border:1.5px solid rgba(239,230,210,.55)!important;border-radius:50%!important;font-size:max(22px,calc(var(--u)*22))!important;width:max(44px,calc(var(--u)*44))!important;height:max(44px,calc(var(--u)*44))!important}
.ui-paper>.ui-hints span:first-child:not(:last-child){display:none}.ui-paper .body{padding:0!important;overflow-y:auto!important;color:inherit!important;-webkit-mask-image:none!important;mask-image:none!important;filter:drop-shadow(0 calc(var(--u)*14) calc(var(--u)*20) rgba(0,0,0,.6))}.ui-paper .leaf{position:relative;font-size:calc(var(--f)*1px);line-height:var(--l);padding:calc(var(--u)*44) calc(var(--u)*50) calc(var(--u)*50)}.ui-paper .leaf>canvas{position:absolute;left:0;top:0;width:100%;height:100%;z-index:0}.ui-paper .leaf>:not(canvas){position:relative;z-index:1}
.ui-paper h2{font:inherit!important;font-size:1.3em!important;line-height:1.12!important;font-weight:700!important;color:inherit!important;text-transform:none!important;letter-spacing:0!important;text-shadow:none!important;-webkit-text-stroke:0!important;text-align:left;margin:0 0 .45em!important}
.ui-paper .leaf p{margin:0 0 .8em;color:inherit;font:inherit}.ui-paper .leaf p:last-child{margin-bottom:0}.ui-paper .leaf em{font-style:inherit!important;font-weight:700;color:#8d1812!important;border-bottom:.07em solid rgba(141,24,18,.75);background:none!important;text-shadow:none!important}.ui-paper .sig{text-align:right;font-size:1.12em!important;margin-top:.6em!important}.ui-paper .date{opacity:.78}.ui-paper img{display:block;width:100%;margin:0 0 .7em;filter:sepia(.32) contrast(1.06) brightness(.97);box-shadow:0 0 0 1px rgba(40,28,14,.35),inset 0 0 40px #000}.ui-paper .stamped{padding-bottom:calc(var(--u)*104)!important}
.ui-paper.letter .leaf{color:#1d2547}.ui-paper.letter .date{text-align:right}.ui-paper.letter p:nth-child(odd){transform:rotate(-.35deg)}.ui-paper.letter .sig{font-size:1.45em!important;transform:rotate(-3deg)}
.ui-paper.note .ui-panel{width:min(92vw,calc(var(--u)*500))!important;transform:rotate(1.1deg)}.ui-paper.note .leaf{color:#23242c;padding-left:calc(var(--u)*62)}.ui-paper.note .txt{background:repeating-linear-gradient(transparent 0 calc(1em*var(--l) - 1.5px),rgba(52,84,146,.34) calc(1em*var(--l) - 1.5px) calc(1em*var(--l)));margin:0 calc(var(--u)*-50) 0 calc(var(--u)*-62);padding:0 calc(var(--u)*50) 0 calc(var(--u)*62)}.ui-paper.note .txt p{margin:0 0 calc(1em*var(--l))}.ui-paper.note .txt p:last-child{margin:0}.ui-paper.note .leaf::after{content:"";position:absolute;z-index:1;top:2px;bottom:2px;left:calc(var(--u)*50);width:1.5px;background:rgba(176,46,40,.42)}
.ui-paper.report .leaf{padding-left:calc(var(--u)*66)}.ui-paper.report h2{font-size:1.16em!important;padding-bottom:.45em;border-bottom:.09em solid rgba(40,32,24,.75)}.ui-paper.report .ui-panel{transform:rotate(.4deg)}
.ui-paper.newspaper .ui-panel{width:min(94vw,calc(var(--u)*760))!important}.ui-paper.newspaper h2{font-size:2.1em!important;font-weight:900!important;line-height:1.02!important;text-align:center!important;margin:0 0 .28em!important}.ui-paper.newspaper .date{text-align:center;padding:.25em 0;border-top:1px solid;border-bottom:3px double;font-size:.86em}.ui-paper.newspaper .txt{columns:calc(var(--u)*250) 2;column-gap:1.5em;column-rule:1px solid rgba(40,32,24,.35);text-align:justify;hyphens:auto;-webkit-hyphens:auto}.ui-paper.newspaper em{font-style:italic!important}
.ui-paper.photo .ui-panel{width:min(88vw,calc(var(--u)*460))!important;transform:rotate(-2deg)}.ui-paper.photo .leaf{padding:calc(var(--u)*24) calc(var(--u)*24) calc(var(--u)*34);color:#23242c}
.ui-paper.screen .ui-panel{transform:none;border-radius:16px!important;overflow:hidden;box-shadow:0 0 60px rgba(60,255,130,.2),0 0 0 calc(var(--u)*10) #14171a,0 0 0 calc(var(--u)*12) #2b3034!important}.ui-paper.screen .body{filter:none}.ui-paper.screen .leaf{color:#9dffb4;text-shadow:0 0 8px rgba(110,255,150,.55);background:repeating-linear-gradient(rgba(0,0,0,.3) 0 1px,transparent 1px 3px),radial-gradient(ellipse at 50% 40%,#0d2d1a,#04100a)}.ui-paper.screen .leaf em{color:#eafff0!important;border-color:currentColor}.ui-paper.screen .leaf .sig,.ui-paper.screen .leaf .date{opacity:.8}
@media (max-height:480px){.ui-paper .leaf{padding-top:calc(var(--u)*28);padding-bottom:calc(var(--u)*32)}.ui-paper .stamped{padding-bottom:calc(var(--u)*92)!important}}
.ui-plan .ui-panel{width:auto!important;max-height:none!important;transform:rotate(-.5deg)}.ui-plan .plan{position:relative}.ui-plan canvas{display:block}.ui-plan .storey{position:absolute;right:10px}.ui-plan .body{overflow:visible!important}
.ui-journal .list{display:grid;gap:.5em}`
export interface Paper extends ReadOptions { /** Seconds into the visit when it was read. */ at: number; /** Where the reader stood. */ where?: [number, number, number] }
declare module '../game' {
  interface Game {
    /** Shows a sheet of paper, a screen or a photograph to read, and goes on when it is put away: await g.read({ title: 'Ward 6', look: 'report', text: '…', stamp: 'CONFIDENTIAL' }). It is kept in the journal; the game stands still meanwhile, online it goes on. */
    read(o: ReadOptions): Promise<void>
    /** Opens the journal with everything read in this visit, and the map. The action 'journal' does it too. */ journal(): void
    /** Opens the map of the level, drawn by itself: rooms seen so far, doors, locks with their keys, papers, hiding places, the goal. The action 'map' does it too. */ map(): void
  }
}
const papers = (g: Game): Paper[] => (g.session as any).$papers ??= []
export const papersPlugin: Plugin = {
  name: 'papers', order: 60,
  install(g) {
    const style = document.createElement('style'); style.textContent = CSS; g.root.append(style)
    const show = (o: ReadOptions, back?: () => void) => {
      const S = g.ui.shell, rich = (t: string) => g.ui.rich(t), look = o.look ?? 'note', src = o.image ? (g.assets.has('texture', o.image) ? picture(g, o.image) : o.image) : '', text = o.text.trim().split(/\n\s*\n/).map((x) => `<p>${rich(x.trim()).replace(/\n/g, '<br>')}</p>`).join('')
      const s = S.sheet('', '', { cls: `ui-paper ${look}`, back, game: true, live: o.live }), panel = s.el.querySelector<HTMLElement>('.ui-panel')!, head = panel.querySelector('header')!, leaf = document.createElement('div'); leaf.className = `leaf${(o.stamp || o.stained) && look !== 'screen' ? ' stamped' : ''}`
      const title = o.title ? `<h2>${rich(o.title)}</h2>` : '', date = o.date ? `<p class="date">${rich(o.date)}</p>` : '', pic = src ? `<img alt="" src="${src.replace(/"/g, '&quot;')}">` : ''; leaf.innerHTML = `${look === 'letter' ? date + title : title + date}${pic}<div class="txt">${text}</div>${o.by ? `<p class="sig">${rich(o.by)}</p>` : ''}${o.stamp && look === 'screen' ? `<p class="date">[ ${rich(o.stamp)} ]</p>` : ''}`
      // What one closes it with lies beside the sheet, not on it.
      head.querySelector('h2')!.remove(); s.el.append(head); s.body.append(leaf)
      // A long one goes on: the button turns to the next part and at last puts it away. Wheel, finger, stick and arrows move it too.
      const B = s.body, rest = () => B.scrollHeight - B.clientHeight - B.scrollTop, next = () => { if (rest() > 6) { B.scrollBy({ top: B.clientHeight * 0.82, behavior: 'smooth' }); g.sfx?.(g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_move', { volume: 0.25 } as any) } else s.layer.back!() }, go = S.button(' ', 'chevron_down', next, 'goon'); s.el.append(go); let said = ''
      const tell = () => { const n = Math.max(1, Math.ceil((B.scrollHeight - 6) / Math.max(1, B.clientHeight * 0.82) - 0.22)), i = rest() <= 6 ? n : Math.min(n, 1 + Math.round(B.scrollTop / Math.max(1, B.clientHeight * 0.82))), more = rest() > 6, t = more ? `${S.word('readon')}  ${i} / ${n}` : S.word('putaway'); if (t !== said) { said = t; (go.querySelector('.bt') ?? go).textContent = t; go.classList.toggle('last', !more); s.el.classList.toggle('goes', more) } }
      B.addEventListener('scroll', tell, { passive: true }); const press = s.layer.press; s.layer.press = (m, from, p) => { if (m === 'prev') { B.scrollBy({ top: -B.clientHeight * 0.82, behavior: 'smooth' }); return true } if (m === 'next' || m === 'other' && from.hand !== 'mouse' && from.hand !== 'touch') { next(); return true } return press?.(m, from, p) }; g.ui.nav.focus(go, true); S.hints(); leaf.style.fontFamily = FAMILY[look]
      const size = () => { const u = g.ui.u, hand = FAMILY[look] === HAND; leaf.style.setProperty('--f', String(Math.max(18, u * 20.5) * (hand ? 1.36 : look === 'screen' ? 1.26 : look === 'report' ? 0.96 : 1))); leaf.style.setProperty('--l', hand ? '1.22' : look === 'screen' ? '1.2' : '1.5') }
      size(); if (look !== 'screen') { const c = document.createElement('canvas'), seed = `${o.title}|${o.text}`; leaf.prepend(c); let had = ''; const paint = () => { size(); const w = leaf.offsetWidth, h = leaf.offsetHeight, key = `${w}x${h}`; if (w && h && key !== had) { had = key; paintSheet(c, look, w, h, seed, { stained: o.stained, stamp: o.stamp, font: TYPE }) } }; paint(); const watch = new ResizeObserver(() => { paint(); tell() }); watch.observe(leaf); (s.layer as any).undo = () => watch.disconnect() }
      tell(); requestAnimationFrame(tell); g.sfx?.(look === 'screen' ? 'click' : g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_open', { volume: 0.5 } as any); return s
    }
    g.read = (o) => {
      check(o, 'ReadOptions', 'g.read'); pickNamed(LOOKS, o.look ?? 'note', 'look', 'g.read()'); if (o.keep !== false) { const all = papers(g); if (!all.some((p) => p.title === o.title && p.text === o.text)) { const me = g.player?.entity; all.push({ ...o, at: g.time, where: me && [me.pos.x, me.pos.y, me.pos.z] }) } }
      if (g.demo) return Promise.resolve(); if (g.net?.status && g.net.status !== 'off') { show(o); g.emit('paper', o); return Promise.resolve() /* nobody else waits for a reader */ } return new Promise((done) => { show(o, () => { g.emit('paper', o); done() }) })
    }
    g.map = () => {
      const S = g.ui.shell; if (!hasPlan(g)) { S.sheet(S.word('map'), `<p>${S.word('nomap')}</p>`, { cls: 'ui-journal', game: true }); return }
      const s = S.sheet('', '', { cls: 'ui-paper ui-plan', game: true }), panel = s.el.querySelector<HTMLElement>('.ui-panel')!, head = panel.querySelector('header')!; head.querySelector('h2')!.remove(); s.el.append(head); const box = document.createElement('div'); box.className = 'plan'; s.body.append(box); let floor: number | undefined
      const draw = () => { const r = g.root, w = Math.min(r.clientWidth * 0.9, r.clientHeight * 1.32), h = Math.min(r.clientHeight * 0.88, w * 0.78), d = drawPlan(g, Math.round(w), Math.round(h), papers(g), floor); if (!d) return; box.innerHTML = ''; box.append(d.el); if (d.floors.length > 1) for (const f of d.floors) { const b = S.button(String(f + 1), '', () => { floor = f; draw() }, f === d.floor ? 'sub on' : 'sub'); b.classList.add('storey'); b.style.bottom = `${12 + f * 40}px`; box.append(b) } }
      draw(); void document.fonts?.load?.(`20px Caveat`).then(() => { if (box.isConnected) draw() }); const press = s.layer.press; s.layer.press = (m, from, p) => { if (m === 'next' || m === 'other' && from.hand !== 'mouse' && from.hand !== 'touch') { s.layer.back!(); return true } return press?.(m, from, p) }; S.hints(); g.sfx?.(g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_open', { volume: 0.4 } as any)
    }
    g.journal = () => {
      const S = g.ui.shell, all = papers(g), s = S.sheet('Journal', all.length ? '<div class="list"></div>' : '<p>Nothing read yet.</p>', { cls: 'ui-journal', game: true }), list = s.body.querySelector('.list')
      if (list) for (const p of all) list.append(S.button(p.title || p.text.slice(0, 32), p.look === 'photo' ? 'photo_camera' : 'paper', () => { show(p) }, 'sub')); if (hasPlan(g)) { const b = S.button(S.word('map'), 'map', () => g.map(), 'sub'); if (list) list.prepend(b); else s.body.prepend(b) } if (list) g.ui.nav.focus((list.children[1] ?? list.firstElementChild) as HTMLElement, true)
    }
  },
  tick(g) { planTick(g); for (const p of g.players) p.input._own = true; if (g.inputs.index.has('map')) for (const p of g.players) if (p.local && !p.bot && p.input.pressed('map')) { g.map(); break }
    if (g.inputs.index.has('journal')) for (const p of g.players) if (p.local && !p.bot && p.input.pressed('journal')) { g.journal(); break }
    for (const p of g.players) p.input._own = false },
}
/** A library picture as an address. */
function picture(g: Game, name: string) { const t = g.assets.texture(name), im = t.image as ImageBitmap, c = document.createElement('canvas'); c.width = Math.min(900, im.width); c.height = Math.round(c.width * im.height / im.width); c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85) }
