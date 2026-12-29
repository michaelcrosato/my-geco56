// An open bag: its slots, beside them a chest, a shelf or a bench, and below what is lit. Dragged with a mouse or a finger, picked up and put
// down with keys and controllers. It only shows and asks: what happens is done by the rules (Bag.does), on every machine.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { Layer, Move } from '../../ui/nav'
import { div, esc } from '../../ui/ui'
import { styles } from '../../ui/mirror'
import { num, shown, t } from '../../ui/lines'
import type { Bag, Stall, Wish } from '../bag'
import { iconOf } from './bar'

/** What stands beside the bag: another bag, or a stall by its number. own: a page of the bag itself. */
export interface Side { title: string; bag?: Bag; trade?: number; bench?: number; own?: boolean }
/** One slot of a bag, or one row of a shelf, as it was written last. */
interface Cell { el: HTMLElement; bag?: Bag; i: number; id?: string; key: string }

const CSS = `
.ui-bagscreen{z-index:3}.ui-bagscreen header h2{min-width:0;overflow-wrap:normal}.ui-bagscreen>.ui-panel{width:max-content;max-width:calc(100% - 20u)}.ui-bagscreen .ui-body{display:flex;flex-direction:column;gap:14u;padding:4u 24u 22u;-webkit-mask-image:none!important;mask-image:none!important}
.ui-bagsides{display:flex;gap:26u;align-items:flex-start;justify-content:center}.ui-tall .ui-bagsides{flex-direction:column;align-items:stretch;gap:12u}.ui-tall .ui-bagshelf{width:100%}
.ui-bagside h3{margin:0 0 8u;font:var(--head,400) 19t/1.1 var(--g-title);opacity:.8;display:flex;align-items:center;gap:8u}.ui-bagside h3 span{flex:1}
.ui-baggrid{display:grid;grid-template-columns:repeat(var(--n),calc(var(--sz)*1u));gap:6u}.ui-bagbar{--n:var(--nb);--sz:var(--sb);margin-top:12u;padding-top:12u;border-top:2u dashed var(--g-line)}
.ui-bagslot{position:relative;width:calc(var(--sz)*1u);height:calc(var(--sz)*1u);display:grid;place-items:center;border-radius:calc(var(--g-round)*.5 + 4u);cursor:pointer;outline:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;transition:transform .12s var(--spring),box-shadow .12s}
:is(.ui-bagslot,.ui-bagrow,.ui-bagtell)::before{content:"";position:absolute;inset:0;border-radius:inherit;background:currentColor;opacity:.1;pointer-events:none}.ui-bagslot::before{box-shadow:inset 0 2u 6u #000}
.ui-root .ui-bagslot .ui-ic>.ui-still{width:1.13em;height:1.13em;margin:0}.ui-root :is(.ui-bagrow,.ui-bagtell)>.ui-ic>.ui-still{width:1.08em;height:1.08em;margin:0}.ui-bagslot .ui-ic{position:relative;font-size:calc(var(--sz)*.84u);pointer-events:none;transition:transform .16s var(--spring)}.ui-bagslot .ui-q{position:absolute;right:5u;bottom:4u;font:800 15t/1 var(--g-font);color:#fff;text-shadow:0 0 3u #000,0 1u 2u #000,0 0 2u #000}
.ui-bagslot .ui-bagtag{position:absolute;left:4u;top:4u;display:flex;align-items:center;gap:2u;font:800 12t/1 var(--g-font);color:#fff;text-shadow:0 0 3u #000,0 1u 2u #000}.ui-bagtag .ui-ic{font-size:13u!important}.ui-bagsmall .ui-bagtag{display:none}
.ui-bagslot.ui-on{box-shadow:0 0 0 3.5u var(--g-accent);transform:scale(1.05);z-index:1}.ui-bagslot.ui-on .ui-ic{transform:scale(1.08)}.ui-bagslot.ui-baglit::after{content:"";position:absolute;left:28%;right:28%;bottom:-6u;height:3.5u;border-radius:9u;background:var(--g-accent)}
.ui-bagslot.ui-bagup{opacity:.35}.ui-bagslot.ui-bagto{box-shadow:0 0 0 3.5u var(--g-good);transform:scale(1.07)}
/*world*/.ui-baghand{position:absolute;left:0;top:0;z-index:9;pointer-events:none;width:64u;height:64u;margin:-38u 0 0 -32u;display:grid;place-items:center;filter:drop-shadow(0 9u 7u rgba(0,0,0,.4))}.ui-baghand .ui-ic{font-size:60u}/*page*/
.ui-bagtell{position:relative;display:flex;gap:14u;align-items:center;min-height:78u;padding:10u 14u;border-radius:calc(var(--g-round)*.8 + 3u)}.ui-bagtell>*{position:relative}.ui-tall .ui-bagtell{flex-wrap:wrap}.ui-tall .ui-bagtell nav{width:100%}.ui-bagtell>.ui-ic{font-size:56u;flex:none}.ui-bagtell>div{flex:1;min-width:0;max-width:26em}.ui-bagtell b{font:var(--head,400) 20t/1.15 var(--g-title)}.ui-bagtell p{margin:2u 0 0;font-size:15t;line-height:1.3;opacity:.85}
.ui-bagtell>:is(.ui-bagcost,nav){margin-left:auto}.ui-bagtell>.ui-bagcost+nav{margin-left:0}.ui-bagtell nav{display:flex;gap:7u;flex-wrap:wrap;justify-content:flex-end}.ui-bagtell .ui-btn{min-height:42u;padding:0 14u;font-size:15t}
.ui-bagshelf{display:flex;flex-direction:column;gap:5u;width:400u;max-width:100%;max-height:calc(var(--sh)*1u);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin}
.ui-bagrow{display:flex;flex:none;align-items:center;gap:12u;min-height:58u;padding:5u 13u 5u 7u;border-radius:calc(var(--g-round)*.6 + 3u);position:relative;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}.ui-bagrow>.ui-ic{font-size:47u;flex:none}.ui-bagrow>div{flex:1;min-width:0}.ui-bagrow b{display:block;font-size:17t;line-height:1.15}.ui-bagrow small{display:block;font-size:13t;line-height:1.25;opacity:.8}
.ui-bagrow>*{position:relative}.ui-bagrow.ui-on{background:var(--g-accent);color:var(--g-accent-ink)}.ui-bagrow.ui-off{opacity:.5}.ui-bagcost{display:flex;align-items:center;gap:5u;font:800 18t/1 var(--g-font);white-space:nowrap}.ui-bagcost .ui-ic{font-size:20u;color:var(--g-warn)}.ui-bagneed{display:inline-flex;align-items:center;gap:3u;margin-right:9u;font-weight:800}.ui-bagneed .ui-ic{font-size:20u}.ui-bagneed.ui-dear{color:var(--g-bad)}.ui-bagrow.ui-on .ui-bagneed.ui-dear{color:inherit;text-decoration:line-through}
.ui-bagpurse{display:flex;align-items:center;gap:7u;font:800 20t/1 var(--g-font)}.ui-bagpurse .ui-ic{color:var(--g-warn);font-size:23u}`.replace(/(-?[\d.]+)u\b/g, 'calc($1*var(--u))').replace(/([\d.]+)t\b/g, 'calc($1*var(--t,var(--u)))')

export class BagScreen {
  private readonly el: HTMLElement; private readonly panel: HTMLElement; private readonly tell: HTMLElement; private readonly purse: HTMLElement; private cells: Cell[] = []; private readonly layer: Layer; private readonly go?: () => void; private readonly unfit: () => void; private turn = -1; private open = true; private told = ''
  /** What is on its way: picked up with a button, or held by a pointer. */ private up?: { cell: Cell; n: number; by: 'keys' | 'pointer'; ghost?: HTMLElement; x: number; y: number }
  private down?: { cell: Cell; x: number; y: number; id: number }; private clicked?: { cell: Cell; at: number }
  constructor(readonly g: Game, readonly p: Player, readonly bag: Bag, readonly side: Side | undefined, private readonly done: () => void) {
    styles('geco-bag', CSS); const { ui } = g, el = this.el = div('ui-screen ui-bagscreen'), alone = g.players.filter((q) => !q.bot).length < 2 && !ui.shell.online && g.config.waits !== false; if (!alone) el.classList.add('ui-live'); el.append(div('ui-veil')); if (!alone) ui.boxes.part(el, p)
    const panel = this.panel = div('ui-panel'), head = div('', `<h2>${esc(side && !side.own ? side.title : bag.o.label ?? t`Bag` /* what one carries with one */)}</h2>`, 'header'), body = div('ui-body'), sides = div('ui-bagsides'); this.purse = div('ui-bagpurse', '', 'span'); head.append(this.purse)
    const x = div('ui-x', ui.icon('close'), 'button'); x.dataset.f = 'back'; x.addEventListener('pick', () => this.close()); head.append(x); if (side) sides.append(this.beside(side)); sides.append(this.slots(bag, side ? bag.o.label ?? t`Bag` : '')); this.tell = div('ui-bagtell'); body.append(sides, this.tell); panel.append(head, body); el.append(panel); ui.put(el)
    this.go = alone ? ui.hold() : undefined; this.layer = { el, at: null, player: alone ? undefined : p, picks: true, back: () => { if (this.up) this.drops(); else this.close() }, press: (m, _from, _p, again) => this.press(m, _from.key, again), redraw: () => { for (const c of this.cells) c.key = ''; this.turn = -1 }, solve: () => this.deals() } as Layer & { solve(): void }
    this.draw(); this.unfit = ui.onFit(() => this.fit()); ui.nav.open(this.layer, (side && !side.own && this.cells.find((c) => c.id) /* in a shop what one can have, not what one could lose */ || this.cells.find((c) => c.bag === bag && !!bag.slots[c.i]) || this.cells[0])?.el); this.hear(); ui.sound('ui_open')
  }
  /** Tells the rules what somebody wants: at once where one plays alone, for the world stands meanwhile; else with the step that all machines take. */
  private ask(w: Wish) { if (this.g.net?.session?.on) this.g.net.send('$bag', w, this.p); else this.bag.does.call(this.of(w.b), this.p, w) }
  private of(b: number) { return b === this.bag.index ? this.bag : this.side!.bag! }

  // ---- what is written ----
  /** The slots of a bag: those of its bar apart, below the others. */
  private slots(bag: Bag, title: string): HTMLElement {
    const box = div('ui-bagside'); if (title || bag === this.bag) { const h = div('', title ? `<span>${esc(title)}</span>` : '<span></span>', 'h3'); if (bag === this.bag && bag.slots.length > bag.bar + 7) { const b = this.g.ui.shell.button(t`Tidy` /* a button: puts the things in a bag in order */, 'sort_descending', () => this.ask({ do: 'sort', b: bag.index }), 'ui-minor'); b.dataset.f = ''; h.append(b) } if (title || h.childElementCount > 1) box.append(h) }
    const grid = (from: number, to: number, cls: string) => { const g = div(`ui-baggrid ${cls}`); for (let i = from; i < to; i++) { const el = div('ui-bagslot'); el.dataset.f = ''; el.tabIndex = -1; const c: Cell = { el, bag, i, key: '\0' }; el.addEventListener('pick', () => this.takes(c)); el.addEventListener('light', () => this.says(c)); this.cells.push(c); g.append(el) } return g }
    if (bag.slots.length > bag.bar) box.append(grid(bag.bar, bag.slots.length, '')); if (bag.bar) box.append(grid(0, bag.bar, bag.slots.length > bag.bar ? 'ui-bagbar' : '')); return box
  }
  private beside(s: Side): HTMLElement {
    if (s.bag) return this.slots(s.bag, s.title); const { bag } = this, stall = bag._stall(s.trade ?? s.bench!), box = div('ui-bagside'), list = div('ui-bagshelf ui-stack'); if (s.own) box.append(div('', `<span>${esc(s.title)}</span>`, 'h3')); box.append(list)
    for (const id of stall.trade ? Array.isArray(stall.trade.sells) ? stall.trade.sells : Object.keys(stall.trade.sells ?? {}) : Object.keys(stall.bench!.recipes)) { const el = div('ui-bagrow'); el.dataset.f = ''; const c: Cell = { el, i: -1, id, key: '\0' }; el.addEventListener('pick', () => this.takes(c)); el.addEventListener('light', () => this.says(c)); this.cells.push(c); list.append(el) } return list.childElementCount ? box : div('')
  }
  /** Writes anew what has changed. */
  private draw() {
    const { g, bag, side } = this, { ui } = g, T = side?.trade === undefined ? undefined : bag._stall(side.trade), coin = ui.icon(bag.o.coin ?? 'coin'); this.turn = bag.turn + (side?.bag?.turn ?? 0); this.purse.innerHTML = bag.rich ? `${coin}<span>${num(bag.money)}</span>` : ''
    for (const c of this.cells) {
      if (c.bag) {
        const s = c.bag.slots[c.i], x = s && c.bag.item(s.id), lit = c.bag === bag && c.i < bag.bar && c.i === bag.at(this.p.entity), pays = s && T?.trade && c.bag === bag ? bag.worth(T.trade, s.id) : undefined, key = `${s?.id}|${s?.n}|${lit}|${pays}`; if (key === c.key) continue; c.key = key; c.el.classList.toggle('ui-baglit', lit)
        c.el.innerHTML = s ? `${ui.icon(iconOf(g, x!))}${s.n > 1 ? `<span class="ui-q">${num(s.n)}</span>` : ''}${pays !== undefined ? `<span class="ui-bagtag">${coin}${num(pays)}</span>` : ''}` : ''; c.el.setAttribute('aria-label', s ? `${shown(x!.label)} ${s.n}` : '')
      } else {
        const id = c.id!, x = bag.item(id), price = T?.trade ? bag.priced(T.trade, id)! : 0, left = T?.left?.[id], r = T ? undefined : bag.recipe(bag._stall(side!.bench!).bench!.recipes[id]), why = r ? bag.lacks(r) : '', off = T ? price > bag.money || left === 0 : !!why, key = [bag.count(id), price > bag.money, left, why, r && Object.keys(r.needs).map((k) => bag.count(k))].join('|'); if (key === c.key) continue; c.key = key; c.el.classList.toggle('ui-off', off)
        const had = bag.count(id), under = r ? Object.entries(r.needs).map(([k, n]) => `<span class="ui-bagneed ${bag.count(k) < n ? 'ui-dear' : ''}">${ui.icon(iconOf(g, bag.item(k)))}${num(bag.count(k))}/${num(n)}</span>`).join('') : `${x.text ? esc(x.text) : ''}`
        c.el.innerHTML = `${ui.icon(iconOf(g, x))}<div><b>${esc(x.label)}${(r?.makes ?? 1) > 1 ? ` × ${num(r!.makes!)}` : ''}${had ? ` <small style="display:inline">${esc(t`have ${had}`) /* beside something in a shop: so many one has already */}</small>` : ''}</b><small>${under}</small></div>${T ? `<span class="ui-bagcost">${coin}${num(price)}</span>` : ''}`
      }
    } const at = this.cells.find((c) => c.el === this.layer?.at) ?? this.cells.find((c) => c.bag?.slots[c.i]) ?? this.cells[0]; this.told = ''; if (at) this.says(at)
  }
  /** Tells about what is lit, and what one can do with it. */
  private says(c: Cell) {
    const { g, bag, side } = this, { ui } = g, s = c.bag ? c.bag.slots[c.i] : undefined, id = c.id ?? s?.id, x = id && bag.item(id), key = `${id}|${c.bag?.index}|${c.i}|${s?.n}`; if (key === this.told) return; this.told = key; this.tell.style.visibility = x ? '' : 'hidden'; if (!x) return
    const T = side?.trade === undefined ? undefined : bag._stall(side.trade).trade, pays = s && T && c.bag === bag ? bag.worth(T, x.id) : undefined, costs = c.id && T ? bag.priced(T, x.id) : pays, words = [x.text, x.heals ? t`Gives back ${x.heals} health.` /* about something to eat or drink */ : ''].filter(Boolean).join(' '); this.tell.innerHTML = `${ui.icon(iconOf(g, x))}<div><b>${esc(x.label)}</b><p>${ui.rich(words, this.p)}</p></div>${costs === undefined ? '' : `<span class="ui-bagcost">${ui.icon(bag.o.coin ?? 'coin')}${num(costs)}</span>`}`
    const nav = div('', '', 'nav'), put = (word: string, icon: string, fn: () => void) => { const b = ui.shell.button(word, icon, fn, 'ui-minor'); b.dataset.f = ''; nav.append(b) }
    if (c.id && T) { put(t`Buy` /* a button in a shop */, 'plus', () => this.takes(c)); put(t`Buy 5` /* a button in a shop */, 'plus', () => this.ask({ do: 'buy', at: side!.trade!, b: bag.index, id: x.id, n: 5 })) } else if (c.id) put(t`Make it` /* a button at a workbench */, 'hammer', () => this.takes(c))
    else if (s) {
      if (pays !== undefined) { put(t`Sell` /* a button in a shop: one of them */, 'coin', () => this.ask({ do: 'sell', at: side!.trade!, b: bag.index, id: x.id, n: 1 })); if (bag.count(x.id) > 1) put(t`Sell all` /* a button in a shop */, 'coins', () => this.ask({ do: 'sell', at: side!.trade!, b: bag.index, id: x.id, n: bag.count(x.id) })) }
      if (side?.bag) put(c.bag === bag ? t`Put in` /* a button: out of the bag into the chest */ : t`Take` /* a button: out of the chest into the bag */, c.bag === bag ? 'next' : 'back', () => this.over(c)); else if (pays === undefined && (x.use || x.heals)) put(x.heals ? t`Eat` /* a button */ : t`Use` /* a button: does what the thing is for */, x.heals ? 'heart' : 'hand', () => this.ask({ do: 'use', b: c.bag!.index, i: c.i }))
      if (s.n > 1 && !T) put(t`Halve` /* a button: takes half of a pile */, 'swap', () => this.lifts(c, Math.ceil(s.n / 2))); if (!T && this.p.entity) put(t`Put down` /* a button: lays a thing on the ground */, 'hand_arrow_down', () => this.ask({ do: 'drop', b: c.bag!.index, i: c.i }))
    } this.tell.append(nav)
  }
  /** The slots as large as the screen allows, eight side by side if a finger still finds them. */
  private fit() {
    const { ui } = this.g, { panel, bag, side } = this, u = ui.u * +(this.el.dataset.k ?? 1), tall = ui.tall && !this.el.dataset.k, two = side?.bag && !tall, room = (this.el.clientWidth / u - 34 - 48 - (two ? 26 : side && !tall ? 426 : 0)) / (two ? 2 : 1), P = panel.style, high = this.el.clientHeight - 16 * u, set = (n: number, sz: number) => { const nb = Math.max(1, bag.bar); P.setProperty('--n', String(n)); P.setProperty('--sz', sz.toFixed(1)); P.setProperty('--nb', String(nb)); P.setProperty('--sb', Math.min(sz * 1.12, (n * (sz + 6)) / nb - 6).toFixed(1)); P.setProperty('--sh', String(Math.max(150, tall ? 230 : 5 * (sz + 6)))) }
    const h = panel.querySelector('h2')!; h.style.fontSize = ''; for (let px = parseFloat(getComputedStyle(h).fontSize); h.scrollWidth > h.clientWidth + 1 && px > 14;) h.style.fontSize = `${(px *= 0.93).toFixed(1)}px` // a long word beside the purse
    const grids = panel.querySelectorAll<HTMLElement>('.ui-baggrid'), sides = panel.querySelector<HTMLElement>('.ui-bagsides')!; let best = 8, most = 0; for (const n of [8, 6, 5]) {
      let sz = Math.min(66, room / n - 6); for (let i = 0; i < 14; i++) { set(n, sz); const body = panel.querySelector<HTMLElement>('.ui-body')!, over = panel.offsetHeight + body.scrollHeight - body.clientHeight - high, z = sides.lastElementChild as HTMLElement, wide = Math.max(z.offsetLeft + z.offsetWidth - (sides.firstElementChild as HTMLElement).offsetLeft - sides.clientWidth, ...[...grids].map((e) => e.scrollWidth - e.clientWidth)); if (over <= 1 && wide <= 1 || sz < 24) break; sz -= Math.max(over > 1 ? Math.max(1.5, over / u / 8) : 0, wide > 1 ? wide / u / n + 0.1 : 0) }
      if (sz > most * 1.12) { most = sz; best = n } if (sz * u >= (ui.touch ? 33 : 38)) break
    } set(best, Math.max(26, most)); panel.classList.toggle('ui-bagsmall', most < 46) // no room for a price on the picture: it stands below, beside what one chooses
  }

  // ---- what is done ----
  private dealt = 0
  /** The computer at a shop or a bench, one thing at a time: sells what it has grown, buys what is of use just now, makes what it can, and goes. */
  private deals() {
    const { bag, side } = this, b = bag.index, { trade } = side?.trade === undefined ? {} as Stall : bag._stall(side.trade), { bench } = side?.bench === undefined ? {} as Stall : bag._stall(side.bench), n = this.dealt++; if (trade) {
      const grown = bag.slots.find((s) => s && bag.item(s.id).pays === 1 && bag.worth(trade, s.id) !== undefined); if (grown) { this.ask({ do: 'sell', at: side!.trade!, b, id: grown.id, n: bag.count(grown.id) }); return }
      const wants = this.cells.flatMap((c) => c.id && bag.item(c.id).now?.() && bag.count(c.id) < 8 && bag.priced(trade, c.id)! <= bag.money ? [c.id] : []); if (wants.length && n < 12) { this.ask({ do: 'buy', at: side!.trade!, b, id: wants[n % wants.length], n: 4 }); return }
    } else if (bench && n < 4) { const id = Object.keys(bench.recipes).find((k) => !bag.lacks(bag.recipe(bench.recipes[k]))); if (id) { this.ask({ do: 'make', at: side!.bench!, b, id, n: 1 }); return } } this.close()
  }
  /** The main button on something: buys, makes, or picks up and puts down. With a chest beside it, it goes over. */
  private takes(c: Cell) {
    const { bag, side, up } = this; if (up) { if (c.bag) this.puts(c); else this.drops(); return } if (c.id) { this.ask(side!.trade !== undefined ? { do: 'buy', at: side!.trade, b: bag.index, id: c.id, n: 1 } : { do: 'make', at: side!.bench!, b: bag.index, id: c.id, n: 1 }); return }
    const s = c.bag!.slots[c.i]; if (!s) return; if (side?.trade !== undefined && this.g.ui.nav.hand !== 'mouse') { if (bag.worth(bag._stall(side.trade).trade!, s.id) !== undefined) this.ask({ do: 'sell', at: side.trade, b: bag.index, id: s.id, n: 1 }); return }
    const { hand } = this.g.ui.nav; if (hand === 'touch' || hand === 'mouse') { const now = performance.now(), twice = this.clicked?.cell === c && now - this.clicked.at < 380; this.clicked = { cell: c, at: now }; if (twice) { this.clicked = undefined; this.second(c) } return } if (side?.bag) this.over(c); else this.lifts(c, s.n)
  }
  /** The second button, or two clicks: over to the other side, sold, or used. */
  private second(c: Cell) { const { bag, side } = this, s = c.bag?.slots[c.i]; if (c.id) { if (side?.trade !== undefined) this.ask({ do: 'buy', at: side.trade, b: bag.index, id: c.id, n: 5 }); return } if (!s) return; if (side?.bag) this.over(c); else if (side?.trade !== undefined) this.ask({ do: 'sell', at: side.trade, b: bag.index, id: s.id, n: s.n }); else if (this.bag.item(s.id).use || this.bag.item(s.id).heals) this.ask({ do: 'use', b: c.bag!.index, i: c.i }) }
  private over(c: Cell) { const to = c.bag === this.bag ? this.side!.bag! : this.bag; this.ask({ do: 'over', b: c.bag!.index, i: c.i, to: to.index }) }
  private lifts(c: Cell, n: number, by: 'keys' | 'pointer' = 'keys') { const s = c.bag?.slots[c.i]; if (!s) return; this.drops(); const ghost = div('ui-baghand', this.g.ui.icon(iconOf(this.g, this.bag.item(s.id)))); this.el.append(ghost); c.el.classList.add('ui-bagup'); this.up = { cell: c, n, by, ghost, x: NaN, y: NaN }; this.g.ui.sound('ui_move') }
  private drops() { const { up } = this; if (!up) return; up.ghost?.remove(); up.cell.el.classList.remove('ui-bagup'); for (const c of this.cells) c.el.classList.remove('ui-bagto'); this.up = undefined }
  private puts(c: Cell) { const { up } = this; if (!up) return; const from = up.cell, { n } = up; this.drops(); if (c !== from) this.ask({ do: 'move', b: from.bag!.index, i: from.i, to: c.bag!.index, j: c.i, n }) }
  private press(m: Move, key: string | undefined, again?: boolean): boolean {
    if (again) return false; const at = this.cells.find((c) => c.el === this.layer.at), d = /^Digit([1-9])$/.exec(key ?? '')?.[1]; if (m === 'other' && key === 'alt') { if (at) this.second(at); return true } if (m === 'other' && (key === 'KeyI' || key === 'KeyB')) { this.close(); return true }
    if (d && at?.bag && at.bag.slots[at.i] && +d <= this.bag.bar) { this.ask({ do: 'move', b: at.bag.index, i: at.i, to: this.bag.index, j: +d - 1 }); return true } return false
  }
  /** Mouse and finger: something is dragged once it has moved a little. */
  private hear() {
    const cell = (e: PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.ui-bagslot'); return this.cells.find((c) => c.el === el) }, { el } = this
    el.addEventListener('pointerdown', (e) => { const c = cell(e); if (this.up?.by === 'keys') return; if (c?.bag?.slots[c.i]) { this.down = { cell: c, x: e.clientX, y: e.clientY, id: e.pointerId }; if (e.button === 2) { this.lifts(c, Math.ceil(c.bag.slots[c.i]!.n / 2), 'pointer'); this.follows(e) } } })
    el.addEventListener('pointermove', (e) => { const { down, up } = this; if (down && !up && down.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) this.lifts(down.cell, down.cell.bag!.slots[down.cell.i]?.n ?? 0, 'pointer'); if (this.up && (this.up.by === 'pointer' || e.pointerType === 'mouse')) this.follows(e) })
    const end = (e: PointerEvent, gone: boolean) => { const { up, down } = this; this.down = undefined; if (!up || up.by !== 'pointer' || down && down.id !== e.pointerId) return; const c = gone ? undefined : cell(e); if (c) this.puts(c); else { const out = !gone && !document.elementFromPoint(e.clientX, e.clientY)?.closest('.ui-panel'), { cell: from, n } = up; this.drops(); if (out && this.p.entity && this.side?.trade === undefined) this.ask({ do: 'drop', b: from.bag!.index, i: from.i, n }) } }
    el.addEventListener('pointerup', (e) => end(e, false)); el.addEventListener('pointercancel', (e) => end(e, true)); el.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  private follows(e: PointerEvent) { const { up } = this; if (!up) return; const r = this.el.getBoundingClientRect(); up.x = e.clientX - r.left; up.y = e.clientY - r.top; const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.ui-bagslot'); for (const c of this.cells) c.el.classList.toggle('ui-bagto', c.el === over && c !== up.cell) }
  frame(_dt: number) {
    if (!this.open) return; if (this.bag.turn + (this.side?.bag?.turn ?? 0) !== this.turn) { this.draw(); if (this.up && !this.up.cell.bag!.slots[this.up.cell.i]) this.drops() }
    const { up } = this; if (up?.ghost) { if (up.by === 'keys' && this.layer.at) { const a = this.layer.at.getBoundingClientRect(), r = this.el.getBoundingClientRect(); up.x = a.left + a.width * 0.5 - r.left; up.y = a.top + a.height * 0.3 - r.top } up.ghost.style.transform = Number.isFinite(up.x) ? `translate(${up.x}px,${up.y}px)` : 'translate(-999px,0)' }
  }
  close() { if (!this.open) return; this.open = false; this.drops(); this.unfit(); this.g.ui.nav.close(this.layer); this.go?.(); this.el.classList.add('ui-out'); this.g.ui.later(0.16, () => this.el.remove()); this.g.ui.boxes.answer(this.done) }
}
