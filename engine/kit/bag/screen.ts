// An open bag: its slots, beside them a chest, a shelf or a bench, and below the card of what was chosen, with all that one can do with it. A mouse
// that passes only lights, a click or a tap chooses, a button of the card acts; keys and controllers choose by going there. Nothing but the player
// chooses: what was bought, sold or made leaves the card as it is, or empties it, so that no button turns into another one under a finger.
// Stacks are dragged with a mouse or a finger, picked up and put down with keys and controllers. All this only shows and asks: what happens is done
// by the rules (Bag.does), on every machine.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { Layer, Move } from '../../ui/nav'
import { div, esc } from '../../ui/ui'
import { styles } from '../../ui/mirror'
import { num, shown, t } from '../../ui/lines'
import type { Bag, Sold, Stall, Wish } from '../bag'
import { iconOf } from './bar'

/** What stands beside the bag: another bag, or a stall by its number. own: a page of the bag itself. */
export interface Side { title: string; bag?: Bag; trade?: number; bench?: number; own?: boolean }
/** One slot of a bag, or one row of a shelf, as it was written last. back: sold here a moment ago. */
interface Cell { el: HTMLElement; bag?: Bag; i: number; id?: string; back?: Sold; key: string }
/** Something one can do with what was chosen. off: not now. sign: the button of a controller that does it at once. */
interface Act { word: string; icon: string; run(): void; off?: boolean; sign?: '$ok' | '$undo' }

const CSS = `
.ui-bagscreen{z-index:3}.ui-bagsure{z-index:4}.ui-bagscreen header h2{min-width:0;overflow-wrap:normal}.ui-bagscreen>.ui-panel{width:max-content;max-width:calc(100% - 20u)}.ui-bagscreen .ui-body{display:flex;flex-direction:column;gap:14u;padding:4u 24u 22u;-webkit-mask-image:none!important;mask-image:none!important}
.ui-bagsides,.ui-bagshelf,.ui-bagtell{flex:none}.ui-bagsides{display:flex;gap:26u;align-items:flex-start;justify-content:center}.ui-bagtall .ui-bagsides{flex-direction:column;align-items:stretch;gap:12u}
.ui-bagside{min-width:0}.ui-bagside h3{margin:0 0 8u;font:var(--head,400) 19t/1.1 var(--g-title);opacity:.8;display:flex;align-items:center;gap:8u}.ui-bagside h3 span{flex:1}
.ui-baggrid{display:grid;grid-template-columns:repeat(var(--n),calc(var(--sz)*1u));gap:6u}.ui-bagbar{--n:var(--nb);--sz:var(--sb);margin-top:12u;padding-top:12u;border-top:2u dashed var(--g-line)}
.ui-bagslot{position:relative;width:calc(var(--sz)*1u);height:calc(var(--sz)*1u);display:grid;place-items:center;border-radius:calc(var(--g-round)*.5 + 4u);cursor:pointer;outline:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;transition:transform .12s var(--spring),box-shadow .12s}
:is(.ui-bagslot,.ui-bagrow,.ui-bagtell)::before{content:"";position:absolute;inset:0;border-radius:inherit;background:currentColor;opacity:.1;pointer-events:none}.ui-bagslot::before{box-shadow:inset 0 2u 6u #000}
.ui-root .ui-bagslot .ui-ic>.ui-still{width:1.13em;height:1.13em;margin:0}.ui-root :is(.ui-bagrow,.ui-bagtell)>.ui-ic>.ui-still{width:1.08em;height:1.08em;margin:0}.ui-bagslot .ui-ic{position:relative;font-size:calc(var(--sz)*.84u);pointer-events:none;transition:transform .16s var(--spring)}.ui-bagslot .ui-q{position:absolute;right:5u;bottom:4u;font:800 15t/1 var(--g-font);color:#fff;text-shadow:0 0 3u #000,0 1u 2u #000,0 0 2u #000}
.ui-bagslot .ui-bagtag{position:absolute;left:4u;top:4u;display:flex;align-items:center;gap:2u;font:800 12t/1 var(--g-font);color:#fff;text-shadow:0 0 3u #000,0 1u 2u #000}.ui-bagtag .ui-ic{font-size:13u!important}.ui-bagsmall .ui-bagtag{display:none}
.ui-root:not([data-hand=touch]) .ui-bagslot.ui-on:not(.ui-bagpick){box-shadow:0 0 0 2u var(--g-ink);z-index:1}.ui-root .ui-bagslot.ui-bagpick{box-shadow:0 0 0 3.5u var(--g-accent);transform:scale(1.05);z-index:1}.ui-bagslot:is(.ui-on,.ui-bagpick) .ui-ic{transform:scale(1.08)}.ui-bagslot.ui-baglit::after{content:"";position:absolute;left:28%;right:28%;bottom:-6u;height:3.5u;border-radius:9u;background:var(--g-accent)}
.ui-bagname{position:absolute;z-index:3;left:50%;bottom:calc(100% + 5u);transform:translateX(-50%);padding:5u 9u;border-radius:calc(var(--g-round)*.4 + 3u);background:var(--g-ink);color:var(--g-paper);font:700 14t/1 var(--g-font);white-space:nowrap;pointer-events:none;display:none}[data-hand=mouse] .ui-bagslot.ui-on:not(.ui-bagup)>.ui-bagname{display:block}
.ui-bagslot.ui-bagup{opacity:.35}.ui-root .ui-bagslot.ui-bagto{box-shadow:0 0 0 3.5u var(--g-good);transform:scale(1.07)}
/*world*/.ui-baghand{position:absolute;left:0;top:0;z-index:9;pointer-events:none;width:64u;height:64u;margin:-38u 0 0 -32u;display:grid;place-items:center;filter:drop-shadow(0 9u 7u rgba(0,0,0,.4))}.ui-baghand .ui-ic{font-size:60u}/*page*/
.ui-bagtell{position:relative;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:8u 14u;align-items:center;align-content:center;min-height:max(78u,calc(var(--deep,0)*1px));padding:10u 14u;border-radius:calc(var(--g-round)*.8 + 3u)}.ui-bagtell>*{position:relative}.ui-bagtell>.ui-ic{font-size:56u;flex:none}.ui-bagtell>div{flex:1 1 10em;min-width:min(10em,60%);max-width:26em}.ui-bagtell b{font:var(--head,400) 20t/1.15 var(--g-title)}.ui-bagtell p{margin:2u 0 0;font-size:15t;line-height:1.3;opacity:.85}.ui-bagtell p.ui-bagwhy{opacity:1;font-weight:800;color:var(--g-bad)}
.ui-bagtell>:is(.ui-bagcost,nav){margin-left:auto}.ui-bagtell>.ui-bagcost+nav{margin-left:0}.ui-bagtell nav{display:flex;gap:7u;flex-wrap:wrap;justify-content:flex-end}.ui-bagtell .ui-btn{min-height:42u;padding:0 14u;font-size:15t}.ui-bagtell .ui-btn .geco-glyph{font-size:17t;margin:0}.ui-bagtall .ui-bagtell nav{width:100%}.ui-bagtall .ui-bagtell nav .ui-btn{flex:1 1 0;min-width:max-content;min-height:46u;padding:0 5u;gap:6u}.ui-bagsmall .ui-bagtell{padding:6u 12u}.ui-bagsmall .ui-bagtell>.ui-ic{font-size:44u}
.ui-bagshelf{display:flex;flex-direction:column;gap:5u;width:calc(var(--ws)*1u);max-width:100%;max-height:calc(var(--sh)*1u);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin}.ui-bagtall .ui-bagshelf{width:100%}.ui-bagshelf.ui-bagmore{-webkit-mask-image:linear-gradient(#000 calc(100% - 30u),transparent);mask-image:linear-gradient(#000 calc(100% - 30u),transparent)}
.ui-bagrow{display:flex;flex:none;align-items:center;gap:12u;min-height:58u;padding:5u 13u 5u 7u;border-radius:calc(var(--g-round)*.6 + 3u);position:relative;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}.ui-bagrow>.ui-ic{font-size:47u;flex:none}.ui-bagrow>div{flex:1;min-width:0}.ui-bagrow b{display:block;font-size:17t;line-height:1.15}.ui-bagrow small{display:block;font-size:13t;line-height:1.25;opacity:.8}
.ui-bagrow>*{position:relative}.ui-bagrow.ui-on::before{opacity:.2}.ui-bagrow.ui-bagpick{background:var(--g-accent);color:var(--g-accent-ink)}.ui-bagrow.ui-bagoff>:not(:first-child){opacity:.5}.ui-bagcost{display:flex;align-items:center;gap:5u;font:800 18t/1 var(--g-font);white-space:nowrap}.ui-bagcost .ui-ic{font-size:20u;color:var(--g-warn)}.ui-bagpick>.ui-bagcost .ui-ic{color:inherit}.ui-bagneed{display:inline-flex;align-items:center;gap:3u;margin-right:9u;font-weight:800}.ui-bagneed .ui-ic{font-size:20u}.ui-bagneed.ui-dear{color:var(--g-bad)}.ui-bagrow.ui-bagpick .ui-bagneed.ui-dear{color:inherit;text-decoration:line-through}
.ui-bagpurse{display:flex;align-items:center;gap:7u;font:800 20t/1 var(--g-font)}.ui-bagpurse .ui-ic{color:var(--g-warn);font-size:23u}`.replace(/(-?[\d.]+)u\b/g, 'calc($1*var(--u))').replace(/([\d.]+)t\b/g, 'calc($1*var(--t,var(--u)))')

export class BagScreen {
  private readonly el: HTMLElement; private readonly panel: HTMLElement; private readonly tell: HTMLElement; private readonly purse: HTMLElement; private shelf?: HTMLElement; private cells: Cell[] = []; private readonly layer: Layer; private readonly go?: () => void; private readonly unfit: () => void; private turn = -1; private open = true
  /** What the card tells of, and what lay there when it was chosen. */ private chosen?: { c: Cell; id?: string }; /** What stands on the card, its buttons, and how high it has been. */ private told = ''; private acts: Act[] = []; private deep = 0; private fits: 'no' | 'now' | 'yes' = 'no'; private signed?: boolean
  /** What is on its way: picked up with a button, or held by a pointer. */ private up?: { cell: Cell; n: number; by: 'keys' | 'pointer'; ghost?: HTMLElement; x: number; y: number }
  private down?: { cell: Cell; x: number; y: number; id: number }; private clicked?: { cell: Cell; at: number }
  constructor(readonly g: Game, readonly p: Player, readonly bag: Bag, readonly side: Side | undefined, private readonly done: () => void) {
    styles('geco-bag', CSS); const { ui } = g, el = this.el = div('ui-screen ui-bagscreen'), alone = g.players.filter((q) => !q.bot).length < 2 && !ui.shell.online && g.config.waits !== false; if (!alone) el.classList.add('ui-live'); el.append(div('ui-veil')); if (!alone) ui.boxes.part(el, p)
    const panel = this.panel = div('ui-panel'), head = div('', `<h2>${esc(side && !side.own ? side.title : bag.o.label ?? t`Bag` /* what one carries with one */)}</h2>`, 'header'), body = div('ui-body'), sides = div('ui-bagsides'); this.purse = div('ui-bagpurse', '', 'span'); head.append(this.purse)
    const x = div('ui-x', ui.icon('close'), 'button'); x.dataset.f = 'back'; x.addEventListener('pick', () => this.close()); head.append(x); if (side) sides.append(this.beside(side)); sides.append(this.slots(bag, side ? bag.o.label ?? t`Bag` : '')); this.tell = div('ui-bagtell'); body.append(sides, this.tell); panel.append(head, body); el.append(panel); ui.put(el)
    this.go = alone ? ui.hold() : undefined; this.layer = { el, at: null, player: alone ? undefined : p, picks: true, back: () => { if (this.up) this.drops(); else this.close() }, press: (m, _from, _p, again) => this.press(m, _from.key, again), hints: () => this.hints(), redraw: () => { for (const c of this.cells) c.key = ''; this.turn = -1; this.told = '' }, solve: () => this.deals() } as Layer & { solve(): void }
    const first = side && !side.own && this.cells.find((c) => c.id) /* in a shop what one can have, not what one could lose */ || this.cells.find((c) => c.bag === bag && !!bag.slots[c.i]) || this.cells[0]; this.draw(); this.choose(first); this.unfit = ui.onFit(() => this.fit()); ui.nav.open(this.layer, first?.el); this.hear(); ui.sound('ui_open')
  }
  /** Tells the rules what somebody wants: at once where one plays alone, for the world stands meanwhile; else with the step that all machines take. */
  private ask(w: Wish) { if (this.g.net?.session?.on) this.g.net.send('$bag', w, this.p); else this.bag.does.call(this.of(w.b), this.p, w) }
  private of(b: number) { return b === this.bag.index ? this.bag : this.side!.bag! }
  private get stall(): Stall { const { side } = this, i = side?.trade ?? side?.bench; return i === undefined ? {} : this.bag._stall(i) }
  /** By which hand it is used: a mouse and a finger point at something first, all others are where the light is. */
  private get points() { const { hand } = this.g.ui.nav; return hand === 'mouse' || hand === 'touch' }

  // ---- what is written ----
  /** The slots of a bag: those of its bar apart, below the others. */
  private slots(bag: Bag, title: string): HTMLElement {
    const box = div('ui-bagside'); if (title || bag === this.bag) { const h = div('', title ? `<span>${esc(title)}</span>` : '<span></span>', 'h3'); if (bag === this.bag && bag.slots.length > bag.bar + 7) { const b = this.g.ui.shell.button(t`Tidy` /* a button: puts the things in a bag in order */, 'sort_descending', () => this.ask({ do: 'sort', b: bag.index }), 'ui-minor'); b.dataset.f = ''; h.append(b) } if (title || h.childElementCount > 1) box.append(h) }
    const grid = (from: number, to: number, cls: string) => { const g = div(`ui-baggrid ${cls}`); for (let i = from; i < to; i++) { const el = div('ui-bagslot'); el.tabIndex = -1; this.cells.push(this.hears({ el, bag, i, key: '\0' })); g.append(el) } return g }
    if (bag.slots.length > bag.bar) box.append(grid(bag.bar, bag.slots.length, '')); if (bag.bar) box.append(grid(0, bag.bar, bag.slots.length > bag.bar ? 'ui-bagbar' : '')); return box
  }
  private beside(s: Side): HTMLElement {
    if (s.bag) return this.slots(s.bag, s.title); const { trade, bench } = this.stall, box = div('ui-bagside'), list = this.shelf = div('ui-bagshelf ui-stack'); list.addEventListener('scroll', () => this.more(), { passive: true }); if (s.own) box.append(div('', `<span>${esc(s.title)}</span>`, 'h3')); box.append(list)
    for (const id of trade ? Array.isArray(trade.sells) ? trade.sells : Object.keys(trade.sells ?? {}) : Object.keys(bench!.recipes)) { const c = this.hears({ el: div('ui-bagrow'), i: -1, id, key: '\0' }); this.cells.push(c); list.append(c.el) } return box
  }
  /** Its lower end fades as long as something follows. */
  private more() { const { shelf: s } = this; s?.classList.toggle('ui-bagmore', s.scrollHeight - s.clientHeight - s.scrollTop > 6) }
  private hears(c: Cell): Cell { c.el.dataset.f = ''; c.el.addEventListener('pick', () => this.takes(c)); c.el.addEventListener('light', () => { if (!this.points) this.choose(c) }); return c }
  /** What was sold here stands above the rest until one leaves, or takes it back. */
  private resold() {
    const all = this.stall.back ?? []; for (const c of this.cells.filter((x) => x.back && !all.includes(x.back))) { c.el.remove(); this.cells.splice(this.cells.indexOf(c), 1) }
    for (const back of [...all].reverse()) if (!this.cells.some((c) => c.back === back)) { const c = this.hears({ el: div('ui-bagrow'), i: -1, id: back.id, back, key: '\0' }); this.cells.unshift(c); this.shelf!.prepend(c.el) } this.more()
  }
  private static idOf(c: Cell) { return c.id ?? c.bag!.slots[c.i]?.id }
  /** Writes anew what has changed. */
  private draw() {
    const { g, bag, side } = this, { ui } = g, S = this.stall, { trade: T, bench } = S, coin = ui.icon(bag.o.coin ?? 'coin'); this.turn = bag.turn + (side?.bag?.turn ?? 0); this.purse.innerHTML = bag.rich ? `${coin}<span>${num(bag.money)}</span>` : ''; if (T) this.resold()
    for (const c of this.cells) {
      if (c.bag) {
        const s = c.bag.slots[c.i], x = s && c.bag.item(s.id), lit = c.bag === bag && c.i < bag.bar && c.i === bag.at(this.p.entity), pays = s && T && c.bag === bag ? bag.worth(T, s.id) : undefined, key = `${s?.id}|${s?.n}|${lit}|${pays}`; if (key === c.key) continue; c.key = key; c.el.classList.toggle('ui-baglit', lit); c.el.toggleAttribute('data-sideways', !!s) // a finger that starts on a stack drags that, and not the panel
        c.el.innerHTML = s ? `${ui.icon(iconOf(g, x!))}${s.n > 1 ? `<span class="ui-q">${num(s.n)}</span>` : ''}${pays !== undefined ? `<span class="ui-bagtag">${coin}${num(pays)}</span>` : ''}<span class="ui-bagname">${esc(x!.label)}</span>` : ''; c.el.setAttribute('aria-label', s ? `${shown(x!.label)} ${s.n}` : '')
      } else {
        const id = c.id!, x = bag.item(id), { back } = c, price = back ? back.price : T ? bag.priced(T, id)! : 0, r = T ? undefined : bag.recipe(bench!.recipes[id]), off = back ? price > bag.money : T ? price > bag.money || S.left?.[id] === 0 : !!bag.lacks(r!), had = bag.count(id), key = [had, off, S.left?.[id], back?.n, r && Object.keys(r.needs).map((k) => bag.count(k))].join('|'); if (key === c.key) continue; c.key = key; c.el.classList.toggle('ui-bagoff', off)
        const under = back ? t`Sold just now` /* beside something that somebody has sold in a shop a moment ago, and can have back */ + (back.n > 1 ? ` × ${num(back.n)}` : '') : r ? Object.entries(r.needs).map(([k, n]) => `<span class="ui-bagneed ${bag.count(k) < n ? 'ui-dear' : ''}">${ui.icon(iconOf(g, bag.item(k)))}${num(bag.count(k))}/${num(n)}</span>`).join('') : `${x.text ? esc(x.text) : ''}`
        c.el.innerHTML = `${ui.icon(iconOf(g, x))}<div><b>${esc(x.label)}${(r?.makes ?? 1) > 1 ? ` × ${num(r!.makes!)}` : ''}${had && !back ? ` <small style="display:inline">${esc(t`have ${had}`) /* beside something in a shop: so many one has already */}</small>` : ''}</b><small>${under}</small></div>${T ? `<span class="ui-bagcost">${coin}${num(price)}</span>` : ''}`
      }
    } this.tells()
  }
  /** The card is about this from now on. */
  private choose(c?: Cell) { const was = this.chosen?.c; if (was !== c) { was?.el.classList.remove('ui-bagpick'); c?.el.classList.add('ui-bagpick') } this.chosen = c && { c, id: BagScreen.idOf(c) }; this.tells() }
  /** Writes the card. If what was chosen is gone, it is empty: nothing else takes its place by itself. */
  private tells() {
    const { g, bag, chosen, tell, stall: S } = this, { ui } = g, c = chosen?.c, there = !!c && this.cells.includes(c) && BagScreen.idOf(c) === chosen!.id, id = there ? chosen!.id : undefined, x = id && bag.item(id); if (!x) { this.acts = []; this.told = ''; tell.style.visibility = 'hidden'; return }
    const T = S.trade, { back } = c!, r = c!.id && S.bench ? bag.recipe(S.bench.recipes[id]) : undefined, pays = c!.bag === bag && T ? bag.worth(T, id) : undefined, costs = back ? back.price : c!.id && T ? bag.priced(T, id) : pays
    const why = back ? back.price > bag.money ? t`That is too dear.` : bag.room(id) ? '' : t`The bag is full.` : c!.id ? T ? bag.denies(S, id) : bag.hinders(id, r!).trim() : T && c!.bag === bag && pays === undefined ? t`Nobody here buys that.` /* a shop has no use for what somebody would sell */ : '', acts = this.acts = this.can(c!, x.id, why, pays), signs = this.signs, words = [x.text, x.heals ? t`Gives back ${x.heals} health.` /* about something to eat or drink */ : ''].filter(Boolean).join(' ')
    const key = JSON.stringify([id, c!.i, c!.bag?.index, words, why, costs, signs, acts.map((a) => [a.word, a.off])]); if (key === this.told) return; this.told = key; tell.style.visibility = ''; const lit = [...tell.querySelectorAll('nav>*')].indexOf(this.layer?.at as Element)
    tell.innerHTML = `${ui.icon(iconOf(g, x))}<div><b>${esc(x.label)}</b>${why ? `<p class="ui-bagwhy">${ui.rich(why, this.p)}</p>` : `<p>${ui.rich(words, this.p)}</p>`}</div>${costs === undefined ? '' : `<span class="ui-bagcost">${ui.icon(bag.o.coin ?? 'coin')}${num(costs)}</span>`}`
    const nav = div('', '', 'nav'); acts.forEach((a, i) => { const b = ui.shell.button(a.word, a.icon, () => this.acts[i]?.run(), `ui-minor ${a.off ? 'ui-off' : ''}`); b.dataset.f = ''; if (signs && a.sign) b.querySelector('.ui-ic')?.replaceWith(div('', ui.glyph(a.sign, this.p), 'span')); nav.append(b) }); tell.append(nav)
    if (lit >= 0) ui.nav.focus((nav.children[Math.min(lit, acts.length - 1)] ?? c!.el) as HTMLElement, true); if (this.fits === 'yes') this.fit(c)
  }
  /** What has most to say on the card: there has to be room for that from the start, or all would hop when it is chosen. */
  private get wordy(): Cell | undefined {
    const { bag } = this, size = (c: Cell) => { const id = BagScreen.idOf(c), x = id === undefined ? undefined : bag.item(id); return x ? 1 + (x.text?.length ?? 0) + x.label.length + (c.bag && !this.stall.trade ? 30 * (+(c.bag.slots[c.i]!.n > 1) + +!!(x.use || x.heals)) : 0) : 0 }
    return this.cells.reduce<Cell | undefined>((best, c) => size(c) > (best ? size(best) : 0) ? c : best, undefined)
  }
  /** What can be done with it. */
  private can(c: Cell, id: string, why: string, pays?: number): Act[] {
    const { bag, side } = this, b = bag.index, S = this.stall, x = bag.item(id), s = c.bag?.slots[c.i], own = c.bag?.index ?? b
    if (c.back) { const { price } = c.back; return [{ word: t`Take back` /* a button in a shop: what was sold a moment ago */, icon: 'back', sign: '$ok', off: !!why, run: () => this.ask({ do: 'back', at: side!.trade!, b, id, price }) }] }
    if (c.id && S.trade) { const most = Math.min(5, S.left?.[id] ?? 5, bag.room(id), Math.floor(bag.money / Math.max(1e-9, bag.priced(S.trade, id)!))), n = most > 1 ? most : 5, buy = (k: number) => () => this.ask({ do: 'buy', at: side!.trade!, b, id, n: k }); return [{ word: t`Buy` /* a button in a shop */, icon: 'plus', sign: '$ok', off: !!why, run: buy(1) }, { word: t`Buy ${n}` /* a button in a shop: so many of them at once */, icon: 'plus', sign: '$undo', off: most < 2, run: buy(n) }] }
    if (c.id) return [{ word: t`Make it` /* a button at a workbench */, icon: 'hammer', sign: '$ok', off: !!why, run: () => this.ask({ do: 'make', at: side!.bench!, b, id, n: 1 }) }]
    if (S.trade) return pays === undefined ? [] : [{ word: t`Sell` /* a button in a shop: one of them */, icon: 'coin', sign: '$ok', run: () => this.sells(id, 1) }, { word: t`Sell all` /* a button in a shop */, icon: 'coins', sign: '$undo', off: bag.count(id) < 2, run: () => this.sells(id, bag.count(id)) }]
    const acts: Act[] = [], use = (word: string, icon: string, run: () => void) => acts.push({ word, icon, sign: '$undo', run }), i = { b: own, i: c.i }
    if (side?.bag) acts.push({ word: c.bag === bag ? t`Put in` /* a button: out of the bag into the chest */ : t`Take` /* a button: out of the chest into the bag */, icon: c.bag === bag ? 'next' : 'back', sign: '$ok', run: () => this.over(c) }); else if (x.use || x.heals) use(x.heals ? t`Eat` /* a button */ : t`Use` /* a button: does what the thing is for */, x.heals ? 'heart' : 'hand', () => this.ask({ do: 'use', ...i }))
    else if (x.stands && bag.bar) use(t`Place` /* a button: takes furniture into the hand, to set it down in the world */, 'hand', () => this.places(c)); else if (x.tool && c.i >= bag.bar && bag.bar) use(t`Hold` /* a button: takes a tool into the hand */, 'hand', () => this.ask({ do: 'hold', ...i }))
    if (s!.n > 1) acts.push({ word: t`Halve` /* a button: takes half of a pile */, icon: 'swap', ...(side?.bag ? { sign: '$undo' as const } : {}), run: () => this.lifts(c, Math.ceil(s!.n / 2)) }); if (this.p.entity && !(x.stands && !side?.bag)) acts.push({ word: t`Drop` /* a button: lets a thing fall to the ground */, icon: 'hand_arrow_down', run: () => this.ask({ do: 'drop', ...i }) }); return acts
  }
  /** Do its buttons say by which key or button of a controller they are pressed? */
  private get signs() { const { g, p, layer } = this; return layer?.player ? g.inputs.devices.kind(p) !== 'touch' && g.ui.nav.hand !== 'mouse' : !this.points }
  private hints(): [string, string][] { const { side, up } = this, { shell } = this.g.ui, on = this.layer.at?.closest('.ui-bagtell') ? undefined : up ? t`Put here` /* what a key does: the thing that one carries goes into this slot */ : side && !side.own || this.chosen?.c.id ? undefined : this.chosen?.id && t`Move` /* what a key does: picks up a thing, to lay it into another slot */; return [...(on ? [['$ok', on] as [string, string]] : []), ['$back', shell.word('back')]] }
  /** The slots as large as the screen allows, eight side by side if a finger still finds them; what stands beside the bag moves above it where that leaves more room. All of it goes by the room of this panel, which may be half a screen. */
  private fit(most?: Cell) {
    if (this.fits === 'now' || most && this.tell.offsetHeight <= this.deep + 1) return; most ??= this.wordy; this.fits = 'now'; const was = this.chosen?.c; this.tell.style.removeProperty('--deep'); this.choose(most)
    const { ui } = this.g, { panel, bag, side, el, tell } = this, u = ui.u * +(el.dataset.k ?? 1), wide = el.clientWidth / u - 20 - 50, high = el.clientHeight - 16 * u, P = panel.style, sides = panel.querySelector<HTMLElement>('.ui-bagsides')!, body = panel.querySelector<HTMLElement>('.ui-body')!, grids = panel.querySelectorAll<HTMLElement>('.ui-baggrid'), nb = Math.max(1, bag.bar), good = Math.max(40, (ui.touch ? 33 : 38) / u)
    const h = panel.querySelector('h2')!; h.style.fontSize = ''; for (let px = parseFloat(getComputedStyle(h).fontSize); h.scrollWidth > h.clientWidth + 1 && px > 14;) h.style.fontSize = `${(px *= 0.93).toFixed(1)}px` // a long word beside the purse
    const over = () => panel.offsetHeight + body.scrollHeight - body.clientHeight - high, set = (o: { tall: boolean; n: number; sz: number; sh: number }) => { P.setProperty('--n', String(o.n)); P.setProperty('--sz', o.sz.toFixed(1)); P.setProperty('--nb', String(nb)); P.setProperty('--sb', Math.min(o.sz * 1.12, (o.n * (o.sz + 6)) / nb - 6).toFixed(1)); P.setProperty('--sh', o.sh.toFixed(0)); P.setProperty('--ws', shelf.toFixed(0)); panel.classList.toggle('ui-bagtall', o.tall); panel.classList.toggle('ui-bagsmall', o.sz < 46) /* no room for a price on the picture: it stands on the card */ }
    const shelf = Math.min(400, Math.max(210, wide * 0.44)), rows = !!this.shelf; let best = { tall: false, n: 8, sz: 0, sh: 150 }; for (const tall of side ? [false, true] : [false]) {
      const room = tall || !side ? wide : side.bag ? (wide - 26) / 2 : wide - 26 - shelf; for (const n of [8, 6, 5]) {
        let sz = Math.min(66, room / n - 6); for (let i = 0; i < 14 && sz > 20; i++) { set({ tall, n, sz, sh: tall ? 126 : 150 }); const down = over(), out = Math.max(...[...grids].map((e) => e.scrollWidth - e.clientWidth), sides.scrollWidth - sides.clientWidth); if (down <= 1 && out <= 1) break; sz -= Math.max(down > 1 ? Math.max(1, down / u / 9) : 0, out > 1 ? out / u / n + 0.1 : 0) }
        if (sz > best.sz * 1.12) best = { tall, n, sz, sh: 150 }; if (sz >= good) break
      } if (best.sz >= good) break
    }
    best.sz = Math.max(22, best.sz); best.sh = best.tall ? 126 : 150; set(best); if (rows) { const own = sides.lastElementChild as HTMLElement, free = -over() / u; best.sh = best.tall ? Math.min(330, best.sh + Math.max(0, free)) : Math.max(best.sh, own.offsetHeight / u - (side!.own ? 27 : 0)); set(best); this.more() }
    this.deep = tell.offsetHeight; tell.style.setProperty('--deep', String(this.deep)); this.choose(was); this.fits = 'yes'
  }

  // ---- what is done ----
  private dealt = 0
  /** The computer at a shop or a bench, one thing at a time: sells what it has grown, buys what is of use just now, makes what it can, and goes. */
  private deals() {
    const { bag, side } = this, b = bag.index, { trade, bench } = this.stall, n = this.dealt++; if (trade) {
      const grown = bag.slots.find((s) => s && bag.item(s.id).pays === 1 && bag.worth(trade, s.id) !== undefined); if (grown) { this.ask({ do: 'sell', at: side!.trade!, b, id: grown.id, n: bag.count(grown.id) }); return }
      const wants = this.cells.flatMap((c) => c.id && !c.back && bag.item(c.id).now?.() && bag.count(c.id) < 8 && !bag.denies(this.stall, c.id) ? [c.id] : []); if (wants.length && n < 12) { this.ask({ do: 'buy', at: side!.trade!, b, id: wants[n % wants.length], n: 4 }); return }
    } else if (bench && n < 4) { const id = Object.keys(bench.recipes).find((k) => !bag.lacks(bag.recipe(bench.recipes[k]))); if (id) { this.ask({ do: 'make', at: side!.bench!, b, id, n: 1 }); return } } this.close()
  }
  /** The button of the card that a key stands for. */
  private does(sign: Act['sign'], c: Cell) { const a = this.acts.find((x) => x.sign === sign); if (a && !a.off) a.run(); else if (a || this.stall.trade) this.g.ui.nav.refuse(c.el) }
  /** Something was pressed. A mouse and a finger only choose it, twice does the nearest thing; keys and controllers are there already, so they act: what is carried is laid down, a shop, a bench and a chest do what the card says, else it is picked up. */
  private takes(c: Cell) {
    if (this.up) { if (c.bag) this.puts(c); else this.drops(); return } const fresh = this.chosen?.c !== c || this.chosen.id !== BagScreen.idOf(c); if (fresh) this.choose(c)
    if (this.points) { const now = performance.now(), twice = this.clicked?.cell === c && now - this.clicked.at < 380; this.clicked = twice ? undefined : { cell: c, at: now }; if (twice && c.bag && !this.stall.trade) this.twice(c); return }
    if (!fresh && BagScreen.idOf(c)) if (c.id || this.stall.trade || this.side?.bag) this.does('$ok', c); else this.lifts(c, c.bag!.slots[c.i]!.n)
  }
  /** Two clicks: over to the other side, eaten, used, or into the hand. */
  private twice(c: Cell) { if (this.side?.bag) this.over(c); else this.acts.find((a) => a.sign === '$undo')?.run() }
  private over(c: Cell) { const to = c.bag === this.bag ? this.side!.bag! : this.bag; this.ask({ do: 'over', b: c.bag!.index, i: c.i, to: to.index }) }
  /** Furniture comes into the hand, and the screen gives way to the world it is for. */
  private places(c: Cell) { this.ask({ do: 'hold', b: c.bag!.index, i: c.i }); this.close() }
  /** The last tool for a work is not sold by a slip. */
  private sells(id: string, n: number) {
    const { g, bag } = this, { shell, nav } = g.ui, x = bag.item(id), go = () => this.ask({ do: 'sell', at: this.side!.trade!, b: bag.index, id, n }); if (!x.tool || x.tool === 'sow' || bag.all(x.tool).length > 1 || bag.count(id) > n) { go(); return }
    const s = shell.sheet(`${shown(x.label)}?`, `<p>${esc(t`It is the only one you have.` /* somebody is about to sell his spade */)}</p>`, { cls: 'ui-sure ui-bagsure', game: true, player: this.layer.player, live: !!this.layer.player }), foot = div('', '', 'footer'), stay = shell.button(t`Keep it` /* a button: it is not sold after all */, 'back', () => s.close(), 'ui-lead')
    foot.append(shell.button(t`Sell`, 'coin', () => { s.close(); go() }), stay); s.el.querySelector('.ui-panel')!.append(foot); nav.focus(stay, true)
  }
  private lifts(c: Cell, n: number, by: 'keys' | 'pointer' = 'keys') { const s = c.bag?.slots[c.i]; if (!s) return; this.drops(); if (this.chosen?.c !== c) this.choose(c); const ghost = div('ui-baghand', this.g.ui.icon(iconOf(this.g, this.bag.item(s.id)))); this.el.append(ghost); c.el.classList.add('ui-bagup'); this.up = { cell: c, n, by, ghost, x: NaN, y: NaN }; this.g.ui.sound('ui_move'); if (by === 'keys' && this.layer.at !== c.el) this.g.ui.nav.focus(c.el, true); this.g.ui.shell.hints() }
  private drops() { const { up } = this; if (!up) return; up.ghost?.remove(); up.cell.el.classList.remove('ui-bagup'); for (const c of this.cells) c.el.classList.remove('ui-bagto'); this.up = undefined }
  private puts(c: Cell) { const { up } = this; if (!up) return; const from = up.cell, { n } = up; this.drops(); if (c !== from) this.ask({ do: 'move', b: from.bag!.index, i: from.i, to: c.bag!.index, j: c.i, n }); this.choose(c); this.g.ui.shell.hints() }
  /** The shoulders go from shelf to bag to card, so that whoever has chosen something gets to its buttons past all other things. */
  private jumps(by: number): boolean {
    const { cells, layer, tell, bag } = this, { nav } = this.g.ui, zones = [cells.filter((c) => c.bag !== bag), cells.filter((c) => c.bag === bag)].map((l) => l.map((c) => c.el)).concat([[...tell.querySelectorAll<HTMLElement>('nav>:not(.ui-off)')]]).filter((l) => l.length && l[0].getClientRects().length), at = zones.findIndex((l) => l.includes(layer.at!)), to = zones[(at + by + zones.length) % zones.length]
    if (to) nav.focus(to.find((e) => e === this.chosen?.c.el) ?? to[0]); return true
  }
  private press(m: Move, key: string | undefined, again?: boolean): boolean {
    if (again) return false; const at = this.cells.find((c) => c.el === this.layer.at), d = /^Digit([1-9])$/.exec(key ?? '')?.[1]; if (m === 'other' && (key === 'alt' || key === 'KeyX')) { const c = at ?? this.chosen?.c; if (c && this.acts.some((a) => a.sign === '$undo')) this.does('$undo', c); return true } if (m === 'other' && (key === 'KeyI' || key === 'KeyB')) { this.close(); return true }
    if (m === 'prev' || m === 'next') return this.jumps(m === 'prev' ? -1 : 1)
    if (d && at?.bag && at.bag.slots[at.i] && +d <= this.bag.bar) { this.ask({ do: 'move', b: at.bag.index, i: at.i, to: this.bag.index, j: +d - 1 }); return true } return false
  }
  /** Mouse and finger: something is dragged once it has moved a little. */
  private hear() {
    const cell = (e: PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.ui-bagslot'); return this.cells.find((c) => c.el === el) }, { el } = this
    el.addEventListener('pointerdown', (e) => { const c = cell(e); if (this.up?.by === 'keys') return; if (c?.bag?.slots[c.i]) { this.down = { cell: c, x: e.clientX, y: e.clientY, id: e.pointerId }; if (e.button === 2) { this.lifts(c, Math.ceil(c.bag.slots[c.i]!.n / 2), 'pointer'); this.follows(e) } } })
    el.addEventListener('pointermove', (e) => { const { down, up } = this; if (down && !up && down.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) this.lifts(down.cell, down.cell.bag!.slots[down.cell.i]?.n ?? 0, 'pointer'); if (this.up && (this.up.by === 'pointer' || e.pointerType === 'mouse')) this.follows(e) })
    const end = (e: PointerEvent, gone: boolean) => { const { up, down } = this; this.down = undefined; if (!up || up.by !== 'pointer' || down && down.id !== e.pointerId) return; const c = gone ? undefined : cell(e); if (c) this.puts(c); else { const out = !gone && !document.elementFromPoint(e.clientX, e.clientY)?.closest('.ui-panel'), { cell: from, n } = up; this.drops(); if (out && this.p.entity && !this.stall.trade) if (from.bag === this.bag && this.bag.bar && this.bag.item(from.bag.slots[from.i]!.id).stands) this.places(from); else this.ask({ do: 'drop', b: from.bag!.index, i: from.i, n }) } }
    el.addEventListener('pointerup', (e) => end(e, false)); el.addEventListener('pointercancel', (e) => end(e, true)); el.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  private follows(e: PointerEvent) { const { up } = this; if (!up) return; const r = this.el.getBoundingClientRect(); up.x = e.clientX - r.left; up.y = e.clientY - r.top; const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.ui-bagslot'); for (const c of this.cells) c.el.classList.toggle('ui-bagto', c.el === over && c !== up.cell) }
  frame(_dt: number) {
    if (!this.open) return; if (this.bag.turn + (this.side?.bag?.turn ?? 0) !== this.turn) { this.draw(); const { chosen: C, layer } = this; if (C && !this.points && C.c.el === layer.at && C.id !== BagScreen.idOf(C.c)) this.choose(C.c) /* keys are where the light is, whatever lies there now */; if (this.up && !this.up.cell.bag!.slots[this.up.cell.i]) this.drops() }
    if (this.signed !== this.signs) { this.signed = this.signs; this.tells() }
    const { up } = this; if (up?.ghost) { if (up.by === 'keys' && this.layer.at) { const a = this.layer.at.getBoundingClientRect(), r = this.el.getBoundingClientRect(); up.x = a.left + a.width * 0.5 - r.left; up.y = a.top + a.height * 0.3 - r.top } up.ghost.style.transform = Number.isFinite(up.x) ? `translate(${up.x}px,${up.y}px)` : 'translate(-999px,0)' }
  }
  close() { if (!this.open) return; this.open = false; this.drops(); this.unfit(); this.g.ui.nav.close(this.layer); this.go?.(); this.el.classList.add('ui-out'); this.g.ui.later(0.16, () => this.el.remove()); this.g.ui.boxes.answer(this.done) }
}
