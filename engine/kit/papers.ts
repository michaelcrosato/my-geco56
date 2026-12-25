// Letters, notes, reports, screens, photographs and newspapers that one really reads, and the journal that keeps them.
import type { Game, Plugin } from '../game'
import { check, pickNamed } from '../core/errors'
import { paintSheet } from './sheet'
import { drawPlan, hasPlan, planTick } from './plan'
import { Box3, CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { toVec, type Place } from '../core/math'
import { visit } from '../core/save'
import { lay, loose, wallNear } from './devices'
import { askCode, CODE_CSS, online } from './code'
import { glint } from './supplies'
import type { Layer } from '../ui/nav'
import { styles } from '../ui/mirror'
import { dense, num, pieces, shown, sourceOf, t } from '../ui/lines'
import { esc } from '../ui/ui'

export interface ReadOptions {
  title?: string
  /** What stands on it. An empty line starts a paragraph, *stars* underline or strike home. */ text: string
  /** Default 'note'. */ look?: 'letter' | 'note' | 'report' | 'screen' | 'photo' | 'newspaper'
  /** Who signed it. */ by?: string
  /** Shown as the writer put it: '14 March 1987'. */ date?: string
  /** Stamped across a corner: 'CONFIDENTIAL'. */ stamp?: string
  /** A picture on it: a library texture or a data: address. Photos need one. */ image?: string
  /** Not a sheet but a thing, turned before the eyes with the text beneath: a library model, or a function that makes one. */ model?: string | (() => any)
  /** Old blood on the sheet. */ stained?: boolean
  /** Kept in the journal. Default true. */ keep?: boolean
  /** The world goes on while it is read. Default: it waits for somebody who plays alone. */ live?: boolean
}
export interface PaperOptions extends ReadOptions {
  /** Where it lies, on the ground or at that height. */ at?: Place
  /** What it lies on: something that stands in the level (l.thing('desk')) or an entity. */ on?: { pos: { x: number; y: number; z: number }; top?: number; yaw: number; size?: number[] } | Entity
  /** It hangs on the nearest wall. */ wall?: boolean
  /** How it lies, in radians. */ rot?: number
  /** Said on the prompt. Default 'Read', of a thing 'Look at it'. */ label?: string
  /** Runs when it has been read, the first time. */ then?: (who: any) => void
  tag?: string | string[]
}
const LOOKS = { letter: 1, note: 1, report: 1, screen: 1, photo: 1, newspaper: 1 }
/** Fonts that the build packs with every g.read(): a hand, a typewriter, a printer and a terminal. */
const HAND = 'Caveat,"Segoe Print","Bradley Hand",cursive', TYPE = '"Special Elite","American Typewriter","Courier New",monospace', SERIF = '"Playfair Display",Georgia,serif', TERM = 'VT323,"Courier New",monospace', FAMILY: Record<string, string> = { letter: HAND, note: HAND, photo: HAND, report: TYPE, newspaper: SERIF, screen: TERM }
const CSS = `.ui-paper .ui-panel{width:min(92vw,calc(var(--u)*640))!important;max-height:94%!important;margin:0!important;padding:0!important;color:#2a2119;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;clip-path:none!important;backdrop-filter:none!important;transform:rotate(-.6deg)}
.ui-paper .ui-panel::before,.ui-paper .ui-panel::after{content:none!important}.ui-paper>header{position:absolute;z-index:2;right:calc(var(--g-right,0px) + 14px);top:calc(var(--g-top,0px) + 14px)}.ui-paper .ui-x{color:#efe6d2!important;background:rgba(20,16,12,.72)!important;border:1.5px solid rgba(239,230,210,.55)!important;border-radius:50%!important;font-size:max(22px,calc(var(--u)*22))!important;width:max(44px,calc(var(--u)*44))!important;height:max(44px,calc(var(--u)*44))!important}
.ui-paper>.ui-hints span:first-child:not(:last-child){display:none}.ui-paper .ui-body{padding:0!important;overflow-y:auto!important;color:inherit!important;-webkit-mask-image:none!important;mask-image:none!important;filter:drop-shadow(0 calc(var(--u)*14) calc(var(--u)*20) rgba(0,0,0,.6))}.ui-paper .ui-leaf{position:relative;font-size:calc(var(--f)*1px);line-height:var(--lead);padding:calc(var(--u)*44) calc(var(--u)*50) calc(var(--u)*50)}.ui-paper .ui-leaf>canvas{position:absolute;left:0;top:0;width:100%;height:100%;z-index:0}.ui-paper .ui-leaf>:not(canvas){position:relative;z-index:1}
.ui-paper h2{font:inherit!important;font-size:1.3em!important;line-height:1.12!important;font-weight:700!important;color:inherit!important;text-transform:none!important;letter-spacing:0!important;text-shadow:none!important;-webkit-text-stroke:0!important;text-align:left;margin:0 0 .45em!important}
.ui-paper .ui-leaf p{margin:0 0 .8em;color:inherit;font:inherit}.ui-paper .ui-leaf p:last-child{margin-bottom:0}.ui-paper .ui-leaf em{font-style:inherit!important;font-weight:700;color:#8d1812!important;border-bottom:.07em solid rgba(141,24,18,.75);background:none!important;text-shadow:none!important}.ui-paper .ui-sig{text-align:right;font-size:1.12em!important;margin-top:.6em!important}.ui-paper .ui-date{opacity:.78}.ui-paper img{display:block;width:100%;margin:0 0 .7em;filter:sepia(.32) contrast(1.06) brightness(.97);box-shadow:0 0 0 1px rgba(40,28,14,.35),inset 0 0 40px #000}.ui-paper .ui-stamped{padding-bottom:calc(var(--u)*104)!important}
.ui-paper.ui-letter .ui-leaf{color:#1d2547}.ui-paper.ui-letter .ui-date{text-align:right}.ui-paper.ui-letter p:nth-child(odd){transform:rotate(-.35deg)}.ui-paper.ui-letter .ui-sig{font-size:1.45em!important;transform:rotate(-3deg)}
.ui-paper.ui-note .ui-panel{width:min(92vw,calc(var(--u)*500))!important;transform:rotate(1.1deg)}.ui-paper.ui-note .ui-leaf{color:#23242c;padding-left:calc(var(--u)*62)}.ui-paper.ui-note .ui-txt{background:repeating-linear-gradient(transparent 0 calc(1em*var(--lead) - 1.5px),rgba(52,84,146,.34) calc(1em*var(--lead) - 1.5px) calc(1em*var(--lead)));margin:0 calc(var(--u)*-50) 0 calc(var(--u)*-62);padding:0 calc(var(--u)*50) 0 calc(var(--u)*62)}.ui-paper.ui-note .ui-txt p{margin:0 0 calc(1em*var(--lead))}.ui-paper.ui-note .ui-txt p:last-child{margin:0}.ui-paper.ui-note .ui-leaf::after{content:"";position:absolute;z-index:1;top:2px;bottom:2px;left:calc(var(--u)*50);width:1.5px;background:rgba(176,46,40,.42)}
.ui-paper.geco-report .ui-leaf{padding-left:calc(var(--u)*66)}.ui-paper.geco-report h2{font-size:1.16em!important;padding-bottom:.45em;border-bottom:.09em solid rgba(40,32,24,.75)}.ui-paper.geco-report .ui-panel{transform:rotate(.4deg)}
.ui-paper.ui-newspaper .ui-panel{width:min(94vw,calc(var(--u)*760))!important}.ui-paper.ui-newspaper h2{font-size:2.1em!important;font-weight:900!important;line-height:1.02!important;text-align:center!important;margin:0 0 .28em!important}.ui-paper.ui-newspaper .ui-date{text-align:center;padding:.25em 0;border-top:1px solid;border-bottom:3px double;font-size:.86em}.ui-paper.ui-newspaper .ui-txt{columns:calc(var(--u)*250) 2;column-gap:1.5em;column-rule:1px solid rgba(40,32,24,.35);text-align:justify;hyphens:auto;-webkit-hyphens:auto}.ui-paper.ui-newspaper em{font-style:italic!important}
.ui-paper.ui-photo .ui-panel{width:min(88vw,calc(var(--u)*460))!important;transform:rotate(-2deg)}.ui-paper.ui-photo .ui-leaf{padding:calc(var(--u)*24) calc(var(--u)*24) calc(var(--u)*34);color:#23242c}
.ui-paper.geco-screen .ui-panel{transform:none;border-radius:16px!important;overflow:hidden;box-shadow:0 0 60px rgba(60,255,130,.2),0 0 0 calc(var(--u)*10) #14171a,0 0 0 calc(var(--u)*12) #2b3034!important}.ui-paper.geco-screen .ui-body{filter:none}.ui-paper.geco-screen .ui-leaf{color:#9dffb4;text-shadow:0 0 8px rgba(110,255,150,.55);background:repeating-linear-gradient(rgba(0,0,0,.3) 0 1px,transparent 1px 3px),radial-gradient(ellipse at 50% 40%,#0d2d1a,#04100a)}.ui-paper.geco-screen .ui-leaf em{color:#eafff0!important;border-color:currentColor}.ui-paper.geco-screen .ui-leaf .ui-sig,.ui-paper.geco-screen .ui-leaf .ui-date{opacity:.8}
@media (max-height:480px){.ui-paper .ui-leaf{padding-top:calc(var(--u)*28);padding-bottom:calc(var(--u)*32)}.ui-paper .ui-stamped{padding-bottom:calc(var(--u)*92)!important}}
.ui-plan .ui-panel{width:auto!important;max-height:none!important;transform:rotate(-.5deg)}.ui-plan .geco-plan{position:relative}.ui-plan canvas{display:block}.ui-plan .ui-storey{position:absolute;right:10px}.ui-plan .ui-body{overflow:visible!important}
@media (pointer:coarse){.ui-journal .ui-list button{min-height:44px}}
.ui-journal .ui-panel{width:min(92vw,calc(var(--u)*620))!important;min-height:min(70%,calc(var(--u)*380))}.ui-journal .ui-list{display:grid;gap:.4em}.ui-journal .geco-task{margin:0 0 1em;padding:0 0 .9em;border-bottom:1px solid var(--g-line);opacity:.9}.ui-journal .ui-list button{display:grid;grid-template-columns:auto 1fr;column-gap:.7em;padding:.5em .8em;text-align:left;justify-content:start;align-items:center;width:100%;height:auto}.ui-journal .ui-list button .ui-pre{grid-column:1/-1;opacity:.62;font-size:.82em;font-weight:400;text-transform:none;letter-spacing:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;max-width:100%}.ui-journal .ui-list button>*{min-width:0}
.ui-paper.ui-thing .ui-panel{transform:none;width:min(88vw,calc(var(--u)*600))!important;color:#f0e9da}.ui-paper.ui-thing .ui-leaf{color:#f0e9da;text-align:center;padding:0 calc(var(--u)*30) calc(var(--u)*24);font-family:var(--g-font)!important;text-shadow:0 1px 3px #000}.ui-paper.ui-thing .ui-leaf em{color:var(--g-accent)!important;border-color:currentColor}.ui-paper.ui-thing h2{text-align:center;font-size:1.25em!important}.ui-paper.ui-thing .ui-body{filter:none}.ui-paper.ui-thing .geco-turn{height:min(48vh,calc(var(--u)*380));display:grid;place-items:center;background:radial-gradient(ellipse 52% 50% at 50% 54%,rgba(214,200,170,.2),transparent)}.ui-paper.ui-thing .geco-turn{-webkit-mask-image:radial-gradient(ellipse 50% 50% at 50% 50%,#000 62%,transparent);mask-image:radial-gradient(ellipse 50% 50% at 50% 50%,#000 62%,transparent)}[data-theme=noir] .ui-paper.ui-thing .geco-turn{filter:grayscale(1)}.ui-paper.ui-thing .geco-turn canvas,.ui-paper.ui-thing .geco-turn img{width:100%!important;height:100%!important;object-fit:contain;box-shadow:none;filter:none}
`
export interface Paper extends ReadOptions { /** Seconds into the visit when it was read. */ at: number; /** Where the reader stood. */ where?: [number, number, number] }
declare module '../game' {
  interface Game {
    /** Shows a sheet of paper, a screen or a photograph to read, and goes on when it is put away: await g.read({ title: 'Ward 6', look: 'report', text: '…', stamp: 'CONFIDENTIAL' }). It is kept in the journal; the game stands still meanwhile, online it goes on. */
    read(o: ReadOptions): Promise<void>
    /** Something that lies there to be read or looked at, and is kept in the journal: a sheet, g.paper({ on: l.thing('desk', { room: 'A' }), title: 'Ward 6', text: '…' }), a notice (wall: true), or a clue: g.paper({ at: l.at(3, 2), model: 'real_bottle_wine_1', title: 'Two glasses', text: '…', then: () => s.clues++ }). A table at that place carries it. */
    paper(o: PaperOptions): Entity
    /** Opens the journal with everything read in this visit, and the map. The action 'journal' does it too. */ journal(): void
    /** Opens the map of the level, drawn by itself: rooms seen so far, doors, locks with their keys, papers, hiding places, the goal. The action 'map' does it too. */ map(): void
  }
}
/** The journal. Online every device keeps its own. */
export const papers = (g: Game): Paper[] => (g.net?.session?.on ? visit(g) : g.session as any).$papers ??= []
export const papersPlugin: Plugin = {
  name: 'papers', order: 60,
  install(g) {
    styles('geco-papers', CSS + CODE_CSS, g.root)
    const show = (o: ReadOptions, back?: () => void) => {
      const S = g.ui.shell, rich = (t: string) => g.ui.rich(t), look = o.look ?? 'note', thing = !!o.model, src = o.image ? (g.assets.has('texture', o.image) ? picture(g, o.image, (sharp) => { const im = leaf.querySelector('img'); if (im) im.src = sharp }) : o.image) : '', text = shown(o.text).trim().split(/\n\s*\n/).map((x) => `<p>${rich(x.trim()).replace(/\n/g, '<br>')}</p>`).join('')
      const s = S.sheet('', '', { cls: `ui-paper ${thing ? 'ui-thing' : look === 'screen' || look === 'report' ? `geco-${look}` : `ui-${look}`}`, back, game: true, live: o.live }), panel = s.el.querySelector<HTMLElement>('.ui-panel')!, head = panel.querySelector('header')!, leaf = document.createElement('div'); leaf.className = `ui-leaf${(o.stamp || o.stained) && !thing && look !== 'screen' ? ' ui-stamped' : ''}`
      const title = o.title ? `<h2>${rich(o.title)}</h2>` : '', date = o.date ? `<p class="ui-date">${rich(o.date)}</p>` : '', pic = src ? `<img alt="" src="${src.replace(/"/g, '&quot;')}">` : ''; leaf.innerHTML = `${look === 'letter' ? date + title : title + date}${pic}<div class="ui-txt">${text}</div>${o.by ? `<p class="ui-sig">${rich(o.by)}</p>` : ''}${o.stamp && look === 'screen' ? `<p class="ui-date">[ ${rich(o.stamp)} ]</p>` : ''}`
      // What one closes it with lies beside the sheet, not on it.
      head.querySelector('h2')!.remove(); s.el.append(head); s.body.append(leaf); if (thing) { const box = document.createElement('div'); box.className = 'geco-turn'; leaf.prepend(box); const shot = g.ui.studio.show(box, upright(g, o.model!), true); shot.spin = true; (s.layer as any).undo = () => shot.stop() }
      // A long one goes on: the button turns to the next part and at last puts it away. Wheel, finger, stick and arrows move it too.
      const B = s.body, rest = () => B.scrollHeight - B.clientHeight - B.scrollTop, next = () => { if (rest() > 6) { B.scrollBy({ top: B.clientHeight * 0.82, behavior: 'smooth' }); g.sfx?.(g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_move', { volume: 0.25 } as any) } else s.layer.back!() }, go = S.button(' ', 'chevron_down', next, 'ui-goon'); s.el.append(go); let said = ''
      const tell = () => { const n = Math.max(1, Math.ceil((B.scrollHeight - 6) / Math.max(1, B.clientHeight * 0.82) - 0.22)), i = rest() <= 6 ? n : Math.min(n, 1 + Math.round(B.scrollTop / Math.max(1, B.clientHeight * 0.82))), more = rest() > 6, label = more ? `${S.word('readon')}  ${num(i)} / ${num(n)}` : S.word('putaway'); if (label !== said) { said = label; (go.querySelector('.ui-bt') ?? go).textContent = label; go.classList.toggle('ui-last', !more); s.el.classList.toggle('ui-goes', more) } }
      B.addEventListener('scroll', tell, { passive: true }); const press = s.layer.press; s.layer.press = (m, from, p) => { if (m === 'prev') { B.scrollBy({ top: -B.clientHeight * 0.82, behavior: 'smooth' }); return true } if (m === 'next' || m === 'other' && from.hand !== 'mouse' && from.hand !== 'touch') { next(); return true } return press?.(m, from, p) }; g.ui.nav.focus(go, true); S.hints(); if (!thing) leaf.style.fontFamily = FAMILY[look]
      const size = () => { const u = g.ui.u, hand = FAMILY[look] === HAND; leaf.style.setProperty('--f', String(Math.max(18, u * 20.5) * (hand ? 1.36 : look === 'screen' ? 1.26 : look === 'report' ? 0.96 : 1))); leaf.style.setProperty('--lead', hand ? '1.22' : look === 'screen' ? '1.2' : '1.5') }
      size(); if (thing) leaf.style.setProperty('--f', String(Math.max(17, g.ui.u * 19))); else if (look !== 'screen') { const c = document.createElement('canvas'), seed = `${o.title}|${o.text}`; leaf.prepend(c); let had = ''; const paint = () => { size(); const w = leaf.offsetWidth, h = leaf.offsetHeight, key = `${w}x${h}`; if (w && h && key !== had) { had = key; paintSheet(c, look, w, h, seed, { stained: o.stained, stamp: o.stamp && shown(o.stamp), font: TYPE }) } }; paint(); const watch = new ResizeObserver(() => { paint(); tell() }); watch.observe(leaf); (s.layer as any).undo = () => watch.disconnect() }
      tell(); requestAnimationFrame(tell); g.sfx?.(look === 'screen' ? 'click' : g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_open', { volume: 0.5 } as any); return s
    }
    const lift = (o: ReadOptions, told = false): Promise<void> => {
      check(o, 'ReadOptions', 'g.read'); pickNamed(LOOKS, o.look ?? 'note', 'look', 'g.read()'); if (o.keep !== false) { const all = papers(g), kept = { ...o, title: o.title && sourceOf(o.title), text: sourceOf(o.text) } /* the journal keeps what is written in the source, and shows it in the language of the day */; if (!all.some((p) => p.title === kept.title && p.text === kept.text)) { const me = g.player?.entity; all.push({ ...kept, at: g.time, where: me && [me.pos.x, me.pos.y, me.pos.z] }) } }
      if (g.demo) return Promise.resolve(); if (g.net?.status && g.net.status !== 'off') { show(o); if (!told) g.emit('paper', o); return Promise.resolve() /* nobody else waits for a reader */ } return new Promise((done) => { show(o, () => { g.emit('paper', o); done() }) })
    }
    g.read = (o) => lift(o)
    g.paper = (o) => {
      const { at, on, wall, rot, label, then, tag, ...page } = o; check(o, 'PaperOptions', 'g.paper'); const look = pickNamed(LOOKS, o.look ?? 'note', 'look', 'g.paper()') && (o.look ?? 'note'); if (at === undefined && !on) fail('g.paper() was not told where it lies.', "Example: g.paper({ on: l.thing('desk', { room: 'A' }), text: '…' }), or { at: l.at(3, 4), text: '…' }.")
      const [w, h] = look === 'newspaper' ? [0.36, 0.5] : look === 'photo' ? [0.15, 0.17] : look === 'note' ? [0.17, 0.22] : look === 'screen' ? [0.3, 0.2] : [0.21, 0.297], ob = new Group(), thing = page.model === undefined ? undefined : typeof page.model === 'string' ? g.assets.model(page.model, 'g.paper model').root.clone(true) : page.model(), sheet = new Mesh(new PlaneGeometry(w, h, 6, 6), new MeshStandardMaterial({ map: small(g, page as ReadOptions, w, h), color: '#817b6f', roughness: 0.95, side: 2 })), P = sheet.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) / w * 2, y = P.getY(i) / h * 2; P.setZ(i, (wall ? 0.002 : 0.004) + 0.018 * Math.max(0, x * y - 0.35) * (wall ? 1.2 : 1)) } sheet.geometry.computeVertexNormals(); sheet.castShadow = false; sheet.receiveShadow = true; ob.add(thing ?? sheet)
      const pos = new Vector3(); let turn = rot ?? ((sourceOf(String(o.text)).length * 7) % 10 - 5) * 0.06
      if (on) { const T = on as any, y = T.top ?? T.pos.y + (T.height ?? 0.75), d = (T.size?.[2] ?? 0.4) * 0.5 - h * 0.7; pos.set(T.pos.x + Math.sin(T.yaw) * Math.max(0, d), y + 0.004, T.pos.z + Math.cos(T.yaw) * Math.max(0, d)); turn += rot === undefined ? T.yaw : 0 } else toVec(at!, pos, (x, z) => g.groundAt(x, z), 'g.paper at'); if (!on && !wall) lay(g, pos); if (thing && wall) fail('g.paper(): a thing cannot hang on the wall.', 'Leave wall out, or leave model out.')
      const W = wall ? wallNear(g, pos, [w, h, 0.01], 1.5) : undefined; if (wall) { if (!W && rot === undefined) loose('g.paper({ wall: true })'); if (W) { pos.copy(W.pos); turn = W.rot } else if (pos.y - g.groundAt(pos.x, pos.z) < 0.5) pos.y += 1.5; sheet.rotation.z = rot === undefined ? 0.03 : 0 } else { sheet.rotation.x = -Math.PI / 2; pos.y += 0.003 }
      const e = g.add(ob, { pos: [pos.x, pos.y, pos.z], rot: turn, tag: ['paper', ...(typeof tag === 'string' ? [tag] : tag ?? [])] } as any); e.name = 'paper'; e.data.$bulk = [0, 0.16]; e.data.$at = wall ? w : 0; let first = true; const dull = g.ui.grave ? glint(g, e, wall ? 0 : 0.05, 0.2) : undefined
      g.use(e, { label: label ?? (thing ? t`Look at it` /* button, max 14 */ : t`Read` /* button: a letter that lies there, max 14 */), r: 2.4, run: (who) => { if (online(g)) { if (who.player?.local) void lift(page as ReadOptions, true); g.emit('paper', page); if (first) { first = false; dull?.(); then?.(who) } return } void g.read(page as ReadOptions).then(() => { if (first) { first = false; dull?.(); then?.(who) } }) } }); return e
    }
    g.code = (o) => askCode(g, o)
    /** Keys of the game that go on working over a sheet: the one that opened it closes it. */
    const keys = (l: Layer, does: Record<string, () => void>) => { const press = l.press; l.press = (m, from, p) => { const a = m === 'other' && g.inputs.actions.find((x) => does[x.name] && x.keys.includes(from.key ?? '')); if (a) { does[a.name](); return true } return press?.(m, from, p) } }
    g.map = () => {
      const S = g.ui.shell; if (!hasPlan(g)) { const s = S.sheet(S.word('map'), `<p>${esc(S.word('nomap'))}</p>`, { cls: 'ui-journal', game: true }); keys(s.layer, { map: s.layer.back! }); return }
      const s = S.sheet('', '', { cls: 'ui-paper ui-plan', game: true }), panel = s.el.querySelector<HTMLElement>('.ui-panel')!, head = panel.querySelector('header')!; head.querySelector('h2')!.remove(); s.el.append(head); const box = document.createElement('div'); box.className = 'geco-plan'; s.body.append(box); let floor: number | undefined
      const draw = () => { const r = g.root, w = Math.min(r.clientWidth * 0.9, r.clientHeight * 1.32), h = Math.min(r.clientHeight * 0.88, w * 0.78), d = drawPlan(g, Math.round(w), Math.round(h), papers(g), floor); if (!d) return; box.innerHTML = ''; box.append(d.el); if (d.floors.length > 1) for (const f of d.floors) { const b = S.button(num(f + 1), '', () => { floor = f; draw() }, f === d.floor ? 'ui-minor ui-on' : 'ui-minor'); b.classList.add('ui-storey'); b.style.bottom = `${12 + f * 40}px`; box.append(b) } }
      const off = g.on('resize', () => { if (box.isConnected) draw(); else off() })
      draw(); void document.fonts?.load?.(`20px Caveat`).then(() => { if (box.isConnected) draw() }); const press = s.layer.press; s.layer.press = (m, from, p) => { if (m === 'next' || m === 'other' && from.hand !== 'mouse' && from.hand !== 'touch') { s.layer.back!(); return true } return press?.(m, from, p) }; S.hints(); g.sfx?.(g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_open', { volume: 0.4 } as any)
    }
    g.journal = () => {
      const S = g.ui.shell, all = papers(g), aim = g.hud?.quest?.text, s = S.sheet(S.word('journal'), `${aim ? `<p class="geco-task">${g.ui.rich(aim)}</p>` : ''}${all.length ? '<div class="ui-list"></div>' : `<p>${esc(S.word('unread'))}</p>`}`, { cls: 'ui-journal', game: true }), list = s.body.querySelector('.ui-list')
      if (list) for (const p of all) { const b = S.button(p.title || shown(p.text).replace(/\*/g, '').slice(0, 32), p.model ? 'search' : p.look === 'photo' ? 'photo_camera' : 'paper', () => { show(p) }, 'ui-minor'); if (p.title) { const t = document.createElement('span'); t.className = 'ui-pre'; t.textContent = shown(p.text).replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 90); b.append(t) } list.append(b) } if (hasPlan(g)) { const b = S.button(S.word('map'), 'map', () => g.map(), 'ui-minor'); if (list) list.prepend(b); else s.body.prepend(b) } if (list) g.ui.nav.focus((list.children[1] ?? list.firstElementChild) as HTMLElement, true)
      keys(s.layer, { journal: s.layer.back!, map: () => g.map() })
    }
  },
  tick(g) { planTick(g); for (const p of g.players) p.input._own = true; if (g.inputs.index.has('map')) for (const p of g.players) if (p.local && !p.bot && p.input.pressed('map') && !p.input._asked.has('map') /* a map of the game's own */) { g.map(); break }
    if (g.inputs.index.has('journal')) for (const p of g.players) if (p.local && !p.bot && p.input.pressed('journal') && !p.input._asked.has('journal')) { g.journal(); break }
    for (const p of g.players) p.input._own = false },
}
/** What is flat is held up to be seen, not shown from its edge. */
function upright(g: Game, model: string | (() => any)): string | (() => any) {
  if (typeof model === 'string' && !g.assets.has('model', model)) return model; const make = () => typeof model === 'string' ? g.assets.model(model, 'g.read model').root.clone(true) : model(), s = new Box3().setFromObject(make()).getSize(new Vector3()); if (s.y > Math.min(s.x, s.z) * 0.35) return model
  return () => { const G = new Group(), ob = make(); ob.rotation.x += 1.15; G.add(ob); return G }
}
/** The sheet as one sees it lying there: its own words, too small to read. */
function small(g: Game, o: ReadOptions, w: number, h: number) {
  const c = document.createElement('canvas'), look = o.look ?? 'note', W = 256, H = Math.round(W * h / w), k = globalThis.devicePixelRatio || 1; paintSheet(c, look === 'screen' ? 'report' : look, W / k, H / k, `${o.title}|${o.text}`, { stained: o.stained, stamp: o.stamp && shown(o.stamp), font: TYPE }); const x = c.getContext('2d')!, s = c.width / W; x.setTransform(s, 0, 0, s, 0, 0)
  const draw = () => { if (look === 'photo') { x.fillStyle = '#23211d'; x.fillRect(18, 18, W - 36, H - 70); x.fillStyle = 'rgba(190,180,160,.35)'; x.beginPath(); x.ellipse(W / 2, H * 0.42, 26, 34, 0, 0, 7); x.fill(); x.fillRect(W / 2 - 44, H * 0.55, 88, H * 0.14); return } const f = FAMILY[look], hand = f === HAND, size = hand ? 21 : 14; x.fillStyle = hand ? '#26305a' : '#2a2119'; x.textBaseline = 'top'; x.direction = t.rtl ? 'rtl' : 'ltr'; x.textAlign = t.rtl ? 'right' : 'left'; const at = t.rtl ? W - 28 : 28; let y = 26; if (o.title) { x.font = `700 ${size * 1.25}px ${f}`; x.fillText(shown(o.title).replace(/\*/g, ''), at, y, W - 56); y += size * 1.9 } x.font = `${size}px ${f}`; let line = ''; for (const [i, word] of shown(o.text).replace(/\*/g, '').split(/(\s+)/).flatMap((w) => /^\s/.test(w) ? ' ' : dense() ? pieces(w) : w).entries()) { if (i && x.measureText(line + word).width > W - 58) { x.fillText(line, at, y); line = ''; y += size * 1.2; if (y > H - 34) return } line += word } x.fillText(line, at, y) }
  draw(); const pic = new CanvasTexture(c); pic.colorSpace = SRGBColorSpace; pic.anisotropy = 4; return pic
}
/** A library picture as an address: a blurred one at once, the sharp one a moment later. */
function picture(g: Game, name: string, sharp: (address: string) => void) { const c = document.createElement('canvas'), address = () => c.toDataURL('image/jpeg', 0.85); void g.assets.paint(name, c, 900).then(() => sharp(address())); return address() }
