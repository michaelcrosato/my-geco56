// Letters, notes, reports, screens, photographs and newspapers that one really reads, and the journal that keeps them.
import type { Game, Plugin } from '../game'
import { check, pickNamed } from '../core/errors'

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
}
const LOOKS = { letter: 1, note: 1, report: 1, screen: 1, photo: 1, newspaper: 1 }
const HAND = '"Segoe Print","Bradley Hand","Noteworthy","Chalkboard SE","Comic Neue","URW Chancery L",cursive', TYPE = '"Courier Prime","American Typewriter","Courier New",Courier,monospace', SERIF = 'Georgia,"Times New Roman",serif'
const grain = (c: string, k = 0.1) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='a'><feTurbulence type='fractalNoise' baseFrequency='.012 .018' numOctaves='5' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .32 0 0 0 0 .2 0 0 0 0 .08 0 0 0 ${k * 14} ${-k * 6}'/></filter><filter id='b'><feTurbulence type='fractalNoise' baseFrequency='.7' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .2 0 0 0 0 .15 0 0 0 0 .1 0 0 0 .5 -.2'/></filter><rect width='320' height='320' fill='${c}'/><rect width='320' height='320' filter='url(#a)'/><rect width='320' height='320' filter='url(#b)' opacity='.5'/></svg>`)}")`
const blood = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='260' height='220'><filter id='r'><feTurbulence type='fractalNoise' baseFrequency='.035' numOctaves='4' seed='9'/><feDisplacementMap in='SourceGraphic' scale='46'/></filter><g filter='url(#r)' fill='#5a0d08'><ellipse cx='150' cy='110' rx='62' ry='44' opacity='.72'/><ellipse cx='168' cy='122' rx='38' ry='26' opacity='.6'/><circle cx='62' cy='64' r='9' opacity='.7'/><circle cx='86' cy='170' r='6' opacity='.7'/></g></svg>")}")`
const CSS = `.ui-paper .ui-panel{position:relative;width:min(92%,calc(var(--u)*620))!important;max-height:88%;padding:calc(var(--u)*30) calc(var(--u)*42)!important;color:#2a2119;border:0!important;border-radius:2px!important;background:${grain('#e2d3b0')}!important;box-shadow:0 26px 70px rgba(0,0,0,.72),inset 0 0 70px rgba(92,58,18,.36)!important;transform:rotate(-.7deg);clip-path:none;backdrop-filter:none!important;overflow:auto}
.ui-paper .ui-panel::before,.ui-paper .ui-panel::after{content:none!important}.ui-paper header{border:0!important;background:none!important;padding:0 0 .5em!important}.ui-paper h2{font:inherit!important;font-size:max(23px,calc(var(--u)*27))!important;font-weight:700!important;color:inherit!important;text-transform:none!important;letter-spacing:0!important;text-shadow:none!important;-webkit-text-stroke:0!important}.ui-paper .ui-x{color:inherit!important;background:rgba(60,36,10,.16)!important}
.ui-paper .body{font-size:max(18px,calc(var(--u)*21));line-height:1.55;color:inherit;overflow:visible!important;max-height:none!important}.ui-paper .body p{margin:0 0 .85em;color:inherit;font:inherit}.ui-paper .body b{font-weight:700;color:#7c1410}.ui-paper .sig{text-align:right;font-size:1.12em}.ui-paper .date{opacity:.72;margin-bottom:1em}.ui-paper img{display:block;width:100%;margin:0 0 1em;filter:sepia(.35) contrast(1.05)}
.ui-paper .stamp{position:absolute;right:8%;bottom:9%;transform:rotate(-13deg);padding:.15em .5em;border:.14em solid;border-radius:.2em;font:700 max(19px,calc(var(--u)*25))/1.2 ${TYPE};letter-spacing:.08em;color:#a3231a;opacity:.62;mix-blend-mode:multiply;pointer-events:none}.ui-paper .stain{position:absolute;right:-3%;top:34%;width:46%;aspect-ratio:1.2;background:${blood} center/contain no-repeat;mix-blend-mode:multiply;opacity:.8;pointer-events:none}
.ui-paper.note .ui-panel,.ui-paper.letter .ui-panel{font-family:${HAND}}.ui-paper.note .ui-panel{width:min(90%,calc(var(--u)*480))!important;background:repeating-linear-gradient(transparent 0 calc(1.55em - 1px),rgba(66,92,140,.2) calc(1.55em - 1px) 1.55em),${grain('#e9dfc0')}!important;transform:rotate(1.1deg)}
.ui-paper.report .ui-panel{font-family:${TYPE};background:${grain('#dcd6c4', 0.07)}!important;transform:rotate(.35deg)}.ui-paper.report header{border-bottom:2px solid rgba(40,32,24,.6)!important;margin-bottom:.8em}
.ui-paper.newspaper .ui-panel{font-family:${SERIF};background:${grain('#d3cbb5', 0.09)}!important;width:min(94%,calc(var(--u)*720))!important}.ui-paper.newspaper h2{font-size:max(28px,calc(var(--u)*42))!important;line-height:1.05;text-align:center}.ui-paper.newspaper header{border-bottom:4px double rgba(30,24,18,.8)!important;margin-bottom:.7em}.ui-paper.newspaper .txt{columns:calc(var(--u)*250) 2;column-gap:1.4em;text-align:justify}
.ui-paper.photo .ui-panel{font-family:${HAND};background:${grain('#ece7da', 0.05)}!important;width:min(88%,calc(var(--u)*470))!important;transform:rotate(-2deg)}
.ui-paper.screen .ui-panel{font-family:${TYPE};color:#9dffb4;transform:none;background:repeating-linear-gradient(rgba(0,0,0,.28) 0 1px,transparent 1px 3px),radial-gradient(ellipse at 50% 40%,#0c2a18,#04100a)!important;box-shadow:0 0 60px rgba(60,255,130,.2),inset 0 0 90px #000!important;border-radius:14px!important;text-shadow:0 0 8px rgba(110,255,150,.55)}.ui-paper.screen .body b{color:#fff}.ui-paper.screen .ui-x{background:rgba(120,255,160,.16)!important}
.ui-journal .list{display:grid;gap:.5em}`
export interface Paper extends ReadOptions { /** Seconds into the visit when it was read. */ at: number }
declare module '../game' {
  interface Game {
    /** Shows a sheet of paper, a screen or a photograph to read, and goes on when it is put away: await g.read({ title: 'Ward 6', look: 'report', text: '…', stamp: 'CONFIDENTIAL' }). It is kept in the journal; the game stands still meanwhile, online it goes on. */
    read(o: ReadOptions): Promise<void>
    /** Opens the journal with everything read in this visit. The action 'journal' does it too. */ journal(): void
  }
}
const papers = (g: Game): Paper[] => (g.session as any).$papers ??= []
export const papersPlugin: Plugin = {
  name: 'papers', order: 60,
  install(g) {
    const style = document.createElement('style'); style.textContent = CSS; g.root.append(style)
    const show = (o: ReadOptions, back?: () => void) => {
      const S = g.ui.shell, rich = (t: string) => g.ui.rich(t), look = o.look ?? 'note', src = o.image ? (g.assets.has('texture', o.image) ? picture(g, o.image) : o.image) : '', text = o.text.trim().split(/\n\s*\n/).map((x) => `<p>${rich(x.trim()).replace(/\n/g, '<br>')}</p>`).join('')
      const s = S.sheet(o.title ?? '', `${o.date ? `<p class="date">${rich(o.date)}</p>` : ''}${src ? `<img alt="" src="${src.replace(/"/g, '&quot;')}">` : ''}<div class="txt">${text}</div>${o.by ? `<p class="sig">${rich(o.by)}</p>` : ''}`, { cls: `ui-paper ${look}`, back }), panel = s.el.querySelector('.ui-panel')!
      if (o.stamp) { const d = document.createElement('div'); d.className = 'stamp'; d.textContent = o.stamp; panel.append(d) } if (o.stained) { const d = document.createElement('div'); d.className = 'stain'; panel.append(d) } g.sfx?.(look === 'screen' ? 'click' : g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_open', { volume: 0.5 } as any); return s
    }
    g.read = (o) => {
      check(o, 'ReadOptions', 'g.read'); pickNamed(LOOKS, o.look ?? 'note', 'look', 'g.read()'); if (o.keep !== false) { const all = papers(g); if (!all.some((p) => p.title === o.title && p.text === o.text)) all.push({ ...o, at: g.time }) }
      if (g.demo) return Promise.resolve(); if (g.net?.status && g.net.status !== 'off') { show(o); return Promise.resolve() /* nobody else waits for a reader */ } return new Promise((done) => { show(o, done) })
    }
    g.journal = () => {
      const S = g.ui.shell, all = papers(g), s = S.sheet('Journal', all.length ? '<div class="list"></div>' : '<p>Nothing read yet.</p>', { cls: 'ui-journal' }), list = s.body.querySelector('.list')
      if (list) for (const p of all) list.append(S.button(p.title || p.text.slice(0, 32), p.look === 'photo' ? 'photo_camera' : 'paper', () => { show(p) }, 'sub')); if (list) g.ui.nav.focus(list.firstElementChild as HTMLElement, true)
    }
  },
  tick(g) { if (g.inputs.index.has('journal')) for (const p of g.players) if (p.local && !p.bot && p.input.pressed('journal')) { g.journal(); break } },
}
/** A library picture as an address. */
function picture(g: Game, name: string) { const t = g.assets.texture(name), im = t.image as ImageBitmap, c = document.createElement('canvas'); c.width = Math.min(900, im.width); c.height = Math.round(c.width * im.height / im.width); c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85) }
