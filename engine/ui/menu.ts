// Choosing things: shops, upgrades, characters, levels, and players who join and choose side by side.
import type { Player } from '../input/input'
import type { From, Layer, Move } from './nav'
import { entries, type Pick } from './shell'
import type { Ui } from './ui'
import type { Shot } from './studio'
import { closest, fail, guard, warn } from '../core/errors'
import { clamp } from '../core/math'
import { div, esc } from './ui'
import { legible } from './tint'

export interface MenuItemOptions {
  /** What g.menu gives back when this is chosen. */
  id: string
  /** Default: the id. */
  label?: string
  /** One or two lines about it, or (save) => a text. */
  text?: string | ((save: any) => string | undefined)
  icon?: string
  /** Price. With money set, things that cost more cannot be chosen. */
  cost?: number
  /** Shown but cannot be chosen. A text says why. Or (save) => save.stars >= 5 ? false : 'Needs 5 stars'. */
  locked?: boolean | string | ((save: any) => boolean | string | undefined)
  /** Library model shown in 3D, a kind of creature, or a function that gives a three.js object. */
  model?: string | (() => any)
  /** Library texture shown as a picture, or what g.portrait('fox') gives. */
  image?: string
  /** Bars from 0 to 1 by name: { Speed: 0.8, Weight: 0.3 }. */
  stats?: Record<string, number>
  /** A short remark beside the name, such as 'Level 2', or (save) => a remark. */
  note?: string | ((save: any) => string | undefined)
}
export interface ShopOptions {
  /** What is in use is kept in g.save under this name: 'coat' → g.save.coat. */
  keep: string
  title?: string
  /** A line under the title. */
  text?: string
  /** What there is, like the items of g.menu. The first one without a price or lock is worn at the start; what has a cost is bought once. */
  items: (MenuItemOptions | string)[]
  /** Name in g.save of the money they pay with: 'gems' → g.save.gems. */
  money?: string
  /** Icon of the money. Default 'coin'. */
  coin?: string
  /** Cards side by side. Default: as many as fit. */
  columns?: number
  /** Runs when something else is put on. */
  change?: (id: string) => void
}
export interface MenuOptions {
  title?: string
  /** A line under the title. */
  text?: string
  /** What to choose from: words, or with options. */
  items: (MenuItemOptions | string)[]
  /** Cards side by side. Default: as many as fit. */
  columns?: number
  /** Can be left without choosing; the result is then null. Default true. */
  cancel?: boolean
  /** What the player owns: shown in the corner, and dearer things cannot be chosen. */
  money?: number
  /** Icon of the money. Default 'coin'. */
  coin?: string
  /** The id that is lit at first. */
  start?: string
  /** Only this player chooses, in their part of the screen, while the others play on. */
  player?: Player
  /** The world goes on meanwhile. Default false: the game waits. */
  live?: boolean
  /** How much the scene behind is darkened and blurred: 0 leaves it clear, 1 all but hides it. Default 0.5, with live 0.2. */
  veil?: number
}
export type Item = Omit<MenuItemOptions, 'text' | 'note' | 'locked'> & { label: string; text?: any; note?: any; locked?: any }
type LevelItem = Omit<Item, 'id'> & { id: any; num?: number; stars?: number; done?: boolean; /** Records kept for it. */ best?: string; /** Short rows: what, how much. */ facts?: [string, string][] }
interface Show extends Omit<MenuOptions, 'items'> { items: LevelItem[]; level?: boolean; at?: any; /** Stays open after a choice when it returns true, and shows what items() says now. */ stay?: (id: string) => boolean; again?: () => LevelItem[]; purse?: () => number | undefined }
interface Person { from: From; pick: Record<string, number>; row: number; /** Locked things it is only looking at. */ look?: Record<string, number>; ready: boolean }

export class MenuBox {
  private due: (() => void)[] = []; private seatsLive?: (dt: number) => void
  /** @internal reports that are counting */ readonly reports = new Set<(dt: number) => void>(); /** @internal closes the last report */ shut?: () => void
  constructor(readonly ui: Ui) {}
  /** @internal */ answer(fn: () => void) { this.due.push(fn) }
  /** g.menu */
  open(o: MenuOptions): Promise<string | null> {
    const { g } = this.ui
    if (Array.isArray(o?.items) && !o.items.length) { warn(`g.menu({ title: ${JSON.stringify(o.title ?? '')} }) was opened with an empty list.`, 'It shows the title and a way back. Better: do not offer it while there is nothing in it.'); return this.open({ ...o, text: o.text ?? 'Nothing here.', items: [{ id: ' ', label: 'Back', icon: 'back' }] }).then(() => null) }
    if (!Array.isArray(o?.items)) fail('g.menu() has no items.', "Example: await g.menu({ title: 'Shop', items: [{ id: 'sword', label: 'Sword', icon: 'sword', cost: 20 }], money: g.state.coins }).")
    const items = entries<MenuItemOptions>(o.items, 'MenuItemOptions', 'g.menu() → items')
    const n = items.filter((i) => !i.model && !i.image && i.icon && i.icon === items[0].icon).length; if (n > 2) warn(`g.menu({ title: ${JSON.stringify(o.title ?? '')} }): ${n} cards show the same icon.`, "Give each its own, or a turning preview: model: 'knight', or model: () => makeCoat('red').")
    if (items.length === 1 && (o.text?.length ?? 0) > 120) warn(`g.menu({ title: ${JSON.stringify(o.title ?? '')} }) has one item and a long text.`, 'To tell results use g.report({ title, rows: [{ icon, label, value, kind }], next }): its rows count up one by one.')
    if (g.demo && !this.ui.shell.acting) return new Promise(() => { /* the backdrop of the title never gets further */ })
    return new Promise((done) => { this.show({ ...o, items: this.ui.shell.ready(items) }, (id) => { this.due.push(() => done(id)) }) })
  }
  /** g.shop */
  shop(o: ShopOptions, at: Record<string, any> = this.ui.g.save): Promise<string> {
    const { ui } = this, { g } = ui, S = ui.shell, all = entries<MenuItemOptions>(o.items ?? [], 'MenuItemOptions', 'g.shop() → items')
    if (typeof o.keep !== 'string' || !o.keep) fail('g.shop() needs keep: the name in g.save for what is in use.', "Example: g.shop({ keep: 'coat', title: 'Wardrobe', items: [{ id: 'red', model: 'fox' }] }), then read g.save.coat.")
    if (!all.length) fail('g.shop() has no items.', "Example: g.shop({ keep: 'coat', items: [{ id: 'red', model: 'fox' }] }).")
    if (!o.money && all.some((i) => i.cost)) fail('g.shop() has prices, but not what they are paid with.', "Say which value in g.save is the money: g.shop({ money: 'gems', … }).")
    if (g.demo && !S.acting) return new Promise(() => { /* the backdrop of the title buys nothing */ })
    if (o.money && at[o.money] === undefined) { const near = closest(o.money, Object.keys(at).filter((k) => typeof at[k] === 'number')); if (near.length) warn(`g.shop() is paid with g.save.${o.money}, which is not there.`, `Did you mean "${near[0]}"?`) }
    const purse = () => o.money ? +(at[o.money] ?? 0) || 0 : undefined, own = (id: string) => (at.$own?.[o.keep] ?? []).includes(id), first = () => S.ready(all as Item[]).find((i) => !i.cost && !i.locked)
    const items = (): LevelItem[] => { const free = S.ready(all as Item[]); return free.map((i) => { const mine = !i.locked && (!i.cost || own(i.id)), on = at[o.keep] === i.id; return { ...i, locked: own(i.id) ? undefined : i.locked, cost: mine ? undefined : i.cost, note: on ? S.word('using') : mine && i.cost ? S.word('yours') : i.note } }) }
    if (!all.some((i) => i.id === at[o.keep])) { const f = first(); if (f) at[o.keep] = f.id }
    return new Promise((done) => {
      this.show({ title: o.title, text: o.text, columns: o.columns, coin: o.coin, money: purse(), purse, items: items(), again: items, at: at[o.keep], stay: (id) => {
        const it = items().find((i) => i.id === id)!; if (it.cost) { at[o.money!] = purse()! - it.cost; at.$own = { ...at.$own, [o.keep]: [...at.$own?.[o.keep] ?? [], id] }; ui.sound('coin') }
        if (at[o.keep] !== id) { at[o.keep] = id; if (o.change) guard('g.shop() change', () => o.change!(id)) } return true
      } }, () => { this.due.push(() => done(at[o.keep])) })
    })
  }
  /** Puts a screen over one player's part of a divided display. Gives that part. */
  part(el: HTMLElement, player?: Player) {
    const { ui } = this, { g } = ui, view = player && g.render.rigs.length > 1 ? g.render.rects()[player.view] : undefined; if (!view) return
    el.classList.add('part'); const k = clamp(Math.min(view[2] / ui.u / 560, view[3] / ui.u / 420), 0.66, 1); el.classList.toggle('short', view[3] / ui.u / k < 520); el.dataset.k = k.toFixed(3); el.style.cssText = `--u:calc(var(--g-u)*${k.toFixed(3)}px);--g-top:${10 * ui.u}px;--g-bottom:${10 * ui.u}px;left:${view[0]}px;width:${view[2]}px;top:${g.render.height - view[1] - view[3]}px;height:${view[3]}px;bottom:auto;right:auto`; return view
  }
  /** @internal answers arrive at the start of a step, so what follows runs in game time */
  tick() { if (this.due.length) { for (const f of this.due.splice(0)) f(); this.ui.g.clock.woke = true } }
  clear() { this.due = []; this.seatsLive = undefined; this.reports.clear() }
  frame(dt: number) { this.seatsLive?.(dt); for (const f of [...this.reports]) f(dt) }

  /** Shows cards and calls back with the id, or null. */
  show(o: Show, then: (id: string | null) => void) {
    const { ui } = this, { g } = ui, S = ui.shell, el = div(`ui-screen ui-pickscreen ${o.live ? 'live' : ''}`), under = ui.nav.top?.el.closest('.ui-screen'), veil = ![...ui.el.querySelectorAll('.ui-veil')].some((v) => !v.closest('.out')); if (veil) { const v = div('ui-veil'), much = o.veil ?? (o.live ? 0.2 : undefined); if (much !== undefined) v.style.setProperty('--v', String(clamp(much))); el.appendChild(v) }
    this.part(el, o.player)
    if (o.title) el.appendChild(div('', esc(o.title), 'h2')); if (o.text) el.appendChild(div('txt', ui.rich(o.text, o.player), 'p'))
    if (o.money !== undefined) el.appendChild(div('ui-purse', `${ui.icon(o.coin ?? 'coin')}<span>${o.money.toLocaleString('en')}</span>`))
    const plain = o.items.every((i) => !i.icon && !i.text && !i.model && !i.image && !i.stats && i.cost === undefined) && !o.level && !o.stay, box = div(plain ? 'ui-stack' : `ui-cards ${o.level ? 'level' : ''} ${o.level && !o.items.some((i) => i.label) ? 'grid' : ''} ${o.items.some((i) => i.facts?.length) ? 'told' : ''}`), shots: Shot[] = []
    el.dataset.layer = box.dataset.off = ''
    const go = !o.live && !o.player && !S.online && !g.demo ? ui.hold() : undefined; let open = true
    const close = (id: string | null) => { if (!open) return; open = false; unfit?.(); for (const s of shots) s.stop(); ui.nav.close(layer); under?.classList.remove('under'); go?.(); el.classList.add('out'); ui.later(0.16, () => el.remove()); then(id) }
    o.items.forEach((it: LevelItem, i) => {
      const dear = o.money !== undefined && (it.cost ?? 0) > o.money, off = !!it.locked || dear
      const b = plain ? S.button(it.label, undefined, () => {}, i ? '' : 'lead') : this.card(it, o, dear, shots); b.dataset.f = ''; b.dataset.id = it.id; b.style.setProperty('--i', String(Math.min(i, 12))); b.classList.toggle('off', off); b.addEventListener('pick', () => { if (o.stay?.(it.id)) redo(); else close(it.id) }); box.appendChild(b)
    })
    // After buying or putting on, only what has changed is written again: the previews go on turning.
    const redo = () => { const now = o.again!(), money = o.purse?.(), coins = el.querySelector('.ui-purse>span:last-child'); if (coins && money !== undefined) coins.textContent = money.toLocaleString('en'); [...box.children].forEach((b, i) => { const it = now[i], dear = money !== undefined && (it.cost ?? 0) > money, tmp = this.words(it, { ...o, money }, dear); b.querySelector('.ui-say')!.replaceWith(tmp); b.classList.toggle('off', !!it.locked || dear); b.classList.toggle('worn', it.note === S.word('using')) }) }
    if (plain) { const p = div('ui-panel ui-slim'); p.appendChild(box); el.appendChild(p) } else el.appendChild(box)
    const can = o.cancel !== false; if (can) { const b = S.button(S.word('back'), 'back', () => close(null), 'sub ui-backbtn'); b.dataset.f = 'back'; el.appendChild(b) }
    ui.el.insertBefore(el, ui.el.querySelector(':scope>.ui-wipe')); ui.flow(el); under?.classList.add('under')
    const unfit = plain ? undefined : ui.onFit(() => this.fill(el, box, o))
    const layer: Layer = { el, at: null, player: o.player, picks: true, back: can ? () => close(null) : undefined }, want = o.start ?? o.at
    ui.nav.open(layer, (want !== undefined ? box.querySelector<HTMLElement>(`[data-id="${CSS.escape(String(want))}"]:not(.off)`) : null) ?? box.querySelector<HTMLElement>('[data-f]:not(.off)')); S.hints(); return { el, close }
  }
  /** Makes the cards as wide as the screen allows: in as few rows as they look good in, then smaller, and at last they scroll. */
  private fill(el: HTMLElement, box: HTMLElement, o: Show) {
    const { ui } = this, n = o.items.length, u = ui.u * +(el.dataset.k ?? 1), C = box.classList, grid = C.contains('grid'), short = ui.short || el.classList.contains('short'), gap = grid ? 10 : 14, s = getComputedStyle(el), room = (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / u, W = room * (ui.phone || el.dataset.k ? 1 : 0.88) - 26
    const wide = (c: number) => Math.min((W - gap * (c - 1)) / c, grid ? 150 : short ? 230 : n < 3 ? 330 : 300), over = () => { const e = [...box.children].reduce((m, c) => Math.max(m, (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight), 0); return e + 8 * u > box.clientHeight + 2 }, least = grid ? 90 : o.level ? short ? 124 : 140 : 150
    const put = (c: number, cls = '') => { C.remove('tight', 'over', 'strip', 'big'); if (cls) C.add(cls); const w = wide(c); C.toggle('big', w >= 230); box.style.setProperty('--cw', w.toFixed(1)); box.style.width = cls === 'strip' ? '' : `calc(var(--u)*${(w * c + gap * (c - 1) + 25).toFixed(1)})` }
    const fits = (c: number) => { put(c); if (!over()) return true; if (short) return false; put(c, 'tight'); return !over() }, all = Array.from({ length: Math.min(n, 9) }, (_, i) => i + 1).filter((c) => !o.columns || c === Math.min(o.columns, n)), good = all.filter((c) => wide(c) >= least || c === 1)
    for (const c of good.reverse()) if (Math.ceil(n / c) < Math.ceil(n / (c - 1)) || c === 1 || o.columns) if (fits(c)) return
    if (short && !grid) { C.remove('tight', 'over', 'big'); box.style.width = ''; box.style.setProperty('--cw', '158'); C.add('strip'); return }
    for (const c of all) if (wide(c) >= 112 && wide(c) < least && fits(c)) return
    put(o.columns ?? Math.max(1, ...all.filter((c) => wide(c) >= Math.min(least, 170))), 'over')
  }
  private card(it: LevelItem, o: Show, dear: boolean, shots: Shot[]) {
    const { ui } = this, b = div('ui-card', '', 'button') as HTMLButtonElement; b.type = 'button'
    let pic = ''; if (it.image) pic = '<div class="pic live photo"></div>'; else if (it.model) pic = `<div class="pic live ${ui.studio.living(it.model) ? 'body' : ''}"></div>`; else if (o.level && !it.icon) pic = `<div class="num">${it.num}</div>`; else if (it.icon) pic = `<div class="pic">${ui.icon(it.icon)}</div>`
    b.innerHTML = pic; b.appendChild(this.words(it, o, dear)); if (it.note === ui.shell.word('using')) b.classList.add('worn')
    if (it.model) { const s = ui.studio.show(b.querySelector<HTMLElement>('.pic')!, it.model); shots.push(s); b.addEventListener('light', () => { for (const x of shots) x.spin = x === s }) }
    if (it.image) ui.studio.picture(b.querySelector<HTMLElement>('.pic')!, it.image)
    return b
  }
  /** All of a card but its picture. */
  private words(it: LevelItem, o: Show, dear: boolean) {
    const { ui } = this, stars = it.stars !== undefined && it.done ? `<div class="rank">${[0, 1, 2].map((i) => `<span class="${i < it.stars! ? '' : 'no'}">${ui.icon('star')}</span>`).join('')}</div>` : ''
    return div('ui-say', `<b ${it.label ? '' : 'class="ui-hide"'}>${esc(it.label)}${it.note ? ` <small>${esc(it.note)}</small>` : ''}</b>${it.best ? `<span class="best">${ui.rich(it.best)}</span>` : ''}${typeof it.locked === 'string' ? `<p class="why">${ui.rich(it.locked)}</p>` : it.text ? `<p>${ui.rich(it.text)}</p>` : ''}${it.facts?.length ? `<dl class="facts">${it.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${ui.rich(v)}</dd></div>`).join('')}</dl>` : ''}${this.stats(it.stats)}${it.cost !== undefined ? `<span class="cost ${dear ? 'dear' : ''}">${ui.icon(o.coin ?? 'coin')}${it.cost.toLocaleString('en')}</span>` : ''}${stars}${it.locked ? `<span class="bolt">${ui.icon('lock')}</span>` : it.note === ui.shell.word('using') ? `<span class="bolt">${ui.icon('check')}</span>` : ''}`)
  }
  private stats(s?: Record<string, number>) { return s ? `<div class="stats">${Object.entries(s).map(([k, v]) => `<div><span>${esc(k)}</span><i></i><u style="--v:${clamp(v).toFixed(2)}"></u></div>`).join('')}</div>` : '' }

  /** One player makes every choice of menu.picks in turn. */
  pickAll(picks: Record<string, Pick>, go: () => void) {
    const { g } = this.ui, keys = Object.keys(picks), one = (n: number) => { if (n >= keys.length) { go(); return } const k = keys[n], p = picks[k]; this.show({ title: p.label, items: p.items, cancel: true, start: g.save.$picks?.[k] }, (id) => { if (id === null) { if (n) one(n - 1); return } g.player.data[k] = id; g.save.$picks = { ...g.save.$picks, [k]: id }; one(n + 1) }) }; one(0)
  }

  /** Everyone joins with their own device, chooses, and says when they are ready. */
  lobby(o: { max: number; min: number; bots: boolean; picks: Record<string, Pick>; first: From }, go: () => void) {
    const { ui } = this, { g } = ui, S = ui.shell, I = g.inputs as any, keys = Object.keys(o.picks), people: Person[] = [], el = div('ui-screen ui-pickscreen ui-lobby'), under = ui.nav.top?.el.closest('.ui-screen'); el.dataset.layer = ''; let bots = o.bots ? o.max : 0, soon = 0, open = true
    el.append(div('ui-veil'), div('', esc(keys.length ? o.picks[keys[0]].label : S.word('players')), 'h2')); const row = div(`ui-seats ${o.max > 4 ? 'lots' : ''}`), foot = div('ui-foot'); el.append(row, foot)
    // The world behind stands still: who plays is changing under it.
    g.paused = true
    const shots: (Shot | undefined)[] = [], shown: string[] = [], item = (k: string, n: number) => o.picks[k].items[n], free = (k: string, n: number, me: Person) => o.picks[k].same || !people.some((p) => p !== me && p.pick[k] === n)
    const boxes = Array.from({ length: o.max }, (_, i) => {
      const b = div('ui-seat'); b.setAttribute('role', 'button'); b.style.setProperty('--c', COLORS[i % COLORS.length]); b.style.setProperty('--ct', legible(COLORS[i % COLORS.length], ui.plain)); row.appendChild(b)
      b.addEventListener('click', (e) => { const me = people[i], side = (e.target as Element).closest<HTMLElement>('[data-d]'); if (me) { if (side) turn(me, +side.dataset.d!, +side.dataset.r!) } else if (o.bots) { bots = i < bots ? Math.max(i, o.min, people.length) : i + 1; ui.sound('ui_move'); draw() } }); return b
    })
    // Something locked can be looked at, with the reason, but not taken.
    const seen = (p: Person, k: string) => p.look?.[k] ?? p.pick[k], barred = (l: Person[]) => { const p = l.find((x) => keys.some((k) => x.look?.[k] !== undefined)); if (p) ui.nav.refuse(boxes[people.indexOf(p)]); return !!p }
    const turn = (p: Person, d: number, r = p.row) => { if (p.ready || !keys.length) return; const k = keys[r], n = o.picks[k].items.length; p.row = r; for (let i = 1; i <= n; i++) { const next = (seen(p, k) + d * i + n * i) % n; if (!free(k, next, p)) continue; if (item(k, next).locked) p.look = { ...p.look, [k]: next }; else { p.pick[k] = next; delete p.look?.[k] } break } ui.sound('ui_move'); draw() }
    const claim = () => { if (!I.join) return; for (const p of [...g.players].reverse()) I.leave(p); g.inputs.setPlayers(Math.max(1, people.length)); people.forEach((p, i) => I.join(I.devices.controller(p.from.id), g.players[i])) }
    const join = (from: From) => {
      if (!open || people.length >= o.max || people.some((p) => p.from.id === from.id)) return
      const p: Person = { from, pick: {}, row: 0, ready: false }; for (const k of keys) { const own = people.length ? -1 : o.picks[k].items.findIndex((x) => x.id === g.save.$picks?.[k] && !x.locked); p.pick[k] = own >= 0 ? own : Math.max(0, o.picks[k].items.findIndex((x, i) => !x.locked && free(k, i, p))) }
      people.push(p); for (const x of people) if (!keys.length) x.ready = false; bots = o.bots ? Math.max(bots, people.length) : 0; soon = 0; claim(); if (people.length > 1) ui.sound('ui_ok'); draw()
    }
    const close = () => { if (!open) return; open = false; stop?.(); this.seatsLive = undefined; for (const s of shots) s?.stop(); ui.nav.close(layer); under?.classList.remove('under'); el.classList.add('out'); ui.later(0.16, () => el.remove()) }
    const leave = (p: Person) => { ui.sound('ui_back'); if (p.ready) { p.ready = false; soon = 0; draw(); return } people.splice(people.indexOf(p), 1); if (people.length) { claim(); draw() } else { close(); g.paused = false } }
    const total = () => Math.max(people.length, bots), start = () => { if (barred(people)) return; if (total() < o.min) { ui.nav.refuse(foot); return } close(); this.seat(people, total(), o.picks); go() }
    const ready = (p: Person) => { if (barred([p])) return; if (people.length === 1) { start(); return } p.ready = true; ui.sound('ui_ok'); if (people.every((x) => x.ready)) soon = 0.9; draw() }
    const btn = S.button(S.word('start'), 'play', start, 'lead'); foot.appendChild(btn)
    const draw = () => boxes.forEach((b, i) => {
      const p = people[i], cpu = !p && i < bots, k = keys[0], pick = p && k ? item(k, seen(p, k)) : undefined, shut = p && keys.map((x) => item(x, seen(p, x)).locked).find((x) => x), me = `${p ? `p${i}` : cpu ? 'c' : 'e'}|${pick?.id ?? ''}`, rows = p ? keys.map((key, r) => `<div class="pick ${keys.length > 1 && r === p.row ? 'lit' : ''}"><button type="button" data-d="-1" data-r="${r}" tabindex="-1">${ui.icon('chevron_left')}</button><span>${item(key, seen(p, key)).locked ? ui.icon('lock') : ''}${esc(item(key, seen(p, key)).label)}</span><button type="button" data-d="1" data-r="${r}" tabindex="-1">${ui.icon('chevron_right')}</button></div>`).join('') : ''
      const what = `${me}|${rows}|${p?.ready}`; if (shown[i] === what) return; const pic = shown[i]?.startsWith(me + '|') ? b.querySelector('.pic') : null; shown[i] = what; b.classList.toggle('empty', !p); b.classList.toggle('shut', !!shut); b.classList.toggle('ready', !!p?.ready)
      b.innerHTML = `<b>${esc(cpu ? S.word('computer') : `${S.word('player')} ${i + 1}`)}</b>`
      if (pic) b.appendChild(pic); else { shots[i]?.stop(); shots[i] = undefined; const f = div('pic', pick ? pick.model ? '' : ui.icon(pick.icon ?? 'user') : ui.icon(p ? { gamepad: 'gamepad', touch: 'touch', remote: 'tv', keyboard: 'keyboard', mouse: 'mouse' }[p.from.hand] : cpu ? 'robot' : 'plus')); b.appendChild(f); if (pick?.model) { shots[i] = ui.studio.show(f, pick.model); shots[i]!.spin = true } }
      b.insertAdjacentHTML('beforeend', `${rows}${typeof shut === 'string' ? `<p>${ui.rich(shut)}</p>` : p ? this.stats(pick?.stats) : ''}<div class="tail">${p ? p.ready ? `${ui.icon('check')}${esc(S.word('ready'))}` : hands(p.from) : cpu ? '' : esc(S.word('join'))}</div>`)
    })
    const hands = (f: From) => f.id === 'keys:right' ? `${ui.icon('keyboard')}${esc(S.word('arrows'))}` : f.id === 'keys:left' ? `${ui.icon('keyboard')}W A S D` : f.hand === 'gamepad' ? `${ui.icon('gamepad')}${+f.id.slice(4) + 1}` : ''
    const layer: Layer = { el, at: btn, press: (m: Move, from: From) => {
      const typing = people.filter((x) => x.from.hand === 'keyboard')
      // Someone alone at a keyboard may use all of it; only OK on the other half lets a second person in, and only while there is something to choose.
      const p = people.find((x) => x.from.id === from.id) ?? (from.hand === 'keyboard' && typing.length === 1 && (from.id === 'keys' || m !== 'ok' || people.length >= o.max) ? typing[0] : from.hand === 'mouse' || from.hand === 'touch' ? people[0] : undefined)
      if (!p) { if (m === 'ok' || m === 'start') join(from); return true }
      if (m === 'left' || m === 'right') turn(p, m === 'left' ? -1 : 1); else if (m === 'up' || m === 'down') { if (keys.length > 1 && !p.ready) { p.row = (p.row + (m === 'up' ? -1 : 1) + keys.length) % keys.length; ui.sound('ui_move'); draw() } }
      else if (m === 'ok' || m === 'start') ready(p); else if (m === 'back') leave(p)
      return true
    } }
    ui.el.insertBefore(el, ui.el.querySelector(':scope>.ui-wipe')); under?.classList.add('under'); ui.nav.open(layer, btn); S.hints()
    const stop: (() => void) | undefined = I.joining?.((c: any) => join({ id: c.id, hand: c.id.startsWith('pad') ? 'gamepad' : c.id.startsWith('keys') ? 'keyboard' : c.id }))
    // Whoever pressed Play is in. A keyboard is taken by halves, so that two can share it: the half with the key that was pressed.
    const at = (k: string) => I.devices?.keys?.on?.at?.(k) ?? 0, f = o.first; join(f.id !== 'keys' ? f : { hand: 'keyboard', id: Math.max(at('Enter'), at('ArrowUp'), at('ArrowDown')) > at('Space') ? 'keys:right' : 'keys:left' })
    this.seatsLive = (dt) => { if (soon > 0 && (soon -= dt) <= 0) start() }
  }
  /** Gives everyone their place, their device and what they chose; computer players take what is left. */
  private seat(people: Person[], total: number, picks: Record<string, Pick>) {
    const { g } = this.ui; this.ui.shell.seated = true; g.inputs.setPlayers(total); g.save.$picks = Object.fromEntries(Object.entries(people[0].pick).map(([k, n]) => [k, picks[k].items[n].id]))
    g.players.forEach((p, i) => {
      const who = people[i]; p.local = true; p.bot = !who; p.name = who ? `${this.ui.shell.word('player')} ${i + 1}` : `CPU ${i + 1 - people.length}`; if (who) p.device = who.from.hand === 'mouse' ? 'keyboard' : who.from.hand; else p.device = 'bot'
      for (const [k, o] of Object.entries(picks)) { const taken = new Set(g.players.slice(0, i).map((x) => x.data[k])), open = o.items.filter((x) => !x.locked && (o.same || !taken.has(x.id))), list = open.length ? open : o.items; p.data[k] = who ? o.items[who.pick[k]].id : list[Math.floor(Math.random() * list.length)].id }
    })
  }
}
const COLORS = ['#ff5a4e', '#3f9bff', '#ffc53a', '#49cf73', '#b678ff', '#ff8fd0', '#5fe0e0', '#ff9a3f']
