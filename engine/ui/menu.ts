// Choosing things: shops, upgrades, characters, levels, and players who join and choose side by side.
import type { CreatureLookOptions } from '../char/creature-kinds'
import type { Sculpture } from '../render/sculpt'
import type { Player } from '../input/input'
import type { Layer } from './nav'
import { alone, bars, lobby, SeatCard, Strip, type LobbyOptions } from './seats'
import { entries } from './shell'
import type { Ui } from './ui'
import type { Shot } from './studio'
import { closest, fail, guard, warn } from '../core/errors'
import { clamp } from '../core/math'
import { div, esc } from './ui'
import { t } from './lines'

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
  /** Shown in 3D: a library model, a kind of creature, a creature of your own ({ kind: 'panda', hat: 'crown' }), a g.model, or a function that gives a three.js object. */
  model?: string | Sculpture | CreatureLookOptions | (() => any)
  /** Library texture shown as a picture, or what g.picture(soup) gives. */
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
export type LevelItem = Omit<Item, 'id'> & { id: any; num?: number; stars?: number; done?: boolean; /** Records kept for it. */ best?: string; /** Short rows: what, how much. */ facts?: [string, string][]; /** Ticked off. */ met?: boolean; /** Heading over this one and those after it. */ group?: string }
interface Show extends Omit<MenuOptions, 'items'> { items: LevelItem[]; level?: boolean; at?: any; /** Stays open after a choice when it returns true, and shows what items() says now. */ stay?: (id: string) => boolean; again?: () => LevelItem[]; purse?: () => number | undefined }

export class MenuBox {
  private due: (() => void)[] = []; private seatsLive?: (dt: number) => void
  /** @internal reports that are counting */ readonly reports = new Set<(dt: number) => void>(); /** @internal closes the last report */ shut?: () => void
  constructor(readonly ui: Ui) {}
  /** @internal */ answer(fn: () => void) { this.due.push(fn) }
  /** g.menu */
  open(o: MenuOptions): Promise<string | null> {
    const { g } = this.ui
    if (Array.isArray(o?.items) && !o.items.length) { warn(`g.menu({ title: ${JSON.stringify(o.title ?? '')} }) was opened with an empty list.`, 'It shows the title and a way back. Better: do not offer it while there is nothing in it.'); return this.open({ ...o, text: o.text ?? t`Nothing here.` /* a shop or a list that is empty */, items: [{ id: ' ', label: this.ui.shell.word('back'), icon: 'back' }] }).then(() => null) }
    if (!Array.isArray(o?.items)) fail('g.menu() has no items.', "Example: await g.menu({ title: 'Shop', items: [{ id: 'sword', label: 'Sword', icon: 'sword', cost: 20 }], money: g.state.coins }).")
    const items = entries<MenuItemOptions>(o.items, 'MenuItemOptions', 'g.menu() → items')
    const n = items.filter((i) => !i.model && !i.image && i.icon && i.icon === items[0].icon).length; if (n > 2) warn(`g.menu({ title: ${JSON.stringify(o.title ?? '')} }): ${n} cards show the same icon.`, "Give each its own, or a turning preview: model: 'knight', or model: () => makeCoat('red').")
    if (items.length === 1 && (o.text?.length ?? 0) > 120) warn(`g.menu({ title: ${JSON.stringify(o.title ?? '')} }) has one item and a long text.`, 'To tell results use g.report({ title, rows: [{ icon, label, value, kind }], next }): its rows count up one by one.')
    if (g.demo && !this.ui.shell.acting) return this.ui.shell.nobody('g.menu()')
    return new Promise((done) => { this.show({ ...o, items: this.ui.shell.ready(items) }, (id) => { this.due.push(() => done(id)) }) })
  }
  /** g.shop */
  shop(o: ShopOptions, at: Record<string, any> = this.ui.g.save): Promise<string> {
    const { ui } = this, { g } = ui, S = ui.shell, all = entries<MenuItemOptions>(o.items ?? [], 'MenuItemOptions', 'g.shop() → items')
    if (typeof o.keep !== 'string' || !o.keep) fail('g.shop() needs keep: the name in g.save for what is in use.', "Example: g.shop({ keep: 'coat', title: 'Wardrobe', items: [{ id: 'red', model: 'fox' }] }), then read g.save.coat.")
    if (!all.length) fail('g.shop() has no items.', "Example: g.shop({ keep: 'coat', items: [{ id: 'red', model: 'fox' }] }).")
    if (!o.money && all.some((i) => i.cost)) fail('g.shop() has prices, but not what they are paid with.', "Say which value in g.save is the money: g.shop({ money: 'gems', … }).")
    if (g.demo && !S.acting) return S.nobody('g.shop()')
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
    el.classList.add('ui-part'); el.dataset.player = String(player!.index); const k = clamp(Math.min(view[2] / ui.u / 560, view[3] / ui.u / 420), 0.66, 1); el.classList.toggle('ui-short', view[3] / ui.u / k < 520); el.dataset.k = k.toFixed(3); el.style.cssText = `--u:calc(var(--g-u)*${k.toFixed(3)}px);--g-top:${10 * ui.u}px;--g-bottom:${10 * ui.u}px;left:${view[0]}px;width:${view[2]}px;top:${g.render.height - view[1] - view[3]}px;height:${view[3]}px;bottom:auto;right:auto`; return view
  }
  /** @internal answers arrive at the start of a step, so what follows runs in game time */
  tick() { if (this.due.length) { for (const f of this.due.splice(0)) f(); this.ui.g.clock.woke = true } }
  clear() { this.due = []; this.seatsLive = undefined; this.reports.clear() }
  frame(dt: number) { this.seatsLive?.(dt); for (const f of [...this.reports]) f(dt) }

  /** Shows cards and calls back with the id, or null. */
  show(o: Show, then: (id: string | null) => void) {
    const { ui } = this, { g } = ui, S = ui.shell, el = div(`ui-screen ui-pickscreen ${o.live ? 'ui-live' : ''}`), under = ui.under(undefined, o.player); if (!S.veiled(o.player)) { const v = div('ui-veil'), much = o.veil ?? (o.live ? 0.2 : undefined); if (much !== undefined) v.style.setProperty('--v', String(clamp(much))); el.appendChild(v) }
    this.part(el, o.player)
    if (o.title) el.appendChild(div('', esc(o.title), 'h2')); if (o.text) el.appendChild(div('ui-txt', ui.rich(o.text, o.player), 'p'))
    if (o.money !== undefined) el.appendChild(div('ui-purse', `${ui.icon(o.coin ?? 'coin')}<span>${t.num(o.money)}</span>`))
    const plain = o.items.every((i) => !i.icon && !i.text && !i.model && !i.image && !i.stats && i.cost === undefined) && !o.level && !o.stay, box = div(plain ? 'ui-stack' : `ui-cards ${o.level ? 'ui-level' : ''} ${o.level && !o.items.some((i) => i.label) ? 'ui-grid' : ''} ${o.items.some((i) => i.facts?.length) ? 'ui-told' : ''}`), shots: Shot[] = []
    el.dataset.layer = box.dataset.off = ''
    const go = !o.live && !o.player && !S.online && !g.demo && g.config.waits !== false ? ui.hold() : undefined; let open = true
    const close = (id: string | null | undefined) => { if (!open) return; open = false; unfit?.(); for (const s of shots) s.stop(); ui.nav.close(layer); under?.classList.remove('ui-under'); go?.(); el.classList.add('ui-out'); ui.later(0.16, () => el.remove()); if (id !== undefined) then(id) }
    o.items.forEach((it: LevelItem, i) => {
      if (it.group) box.appendChild(div('ui-group', esc(it.group))); const dear = o.money !== undefined && (it.cost ?? 0) > o.money, off = !!it.locked || dear
      const b = plain ? S.button(it.label, undefined, () => {}, i ? '' : 'ui-lead') : this.card(it, o, dear, shots); b.dataset.f = ''; b.dataset.id = it.id; b.style.setProperty('--i', String(Math.min(i, 12))); b.classList.toggle('ui-off', off); b.addEventListener('pick', () => { if (o.stay?.(it.id)) redo(); else close(it.id) }); box.appendChild(b)
    })
    // After buying or putting on, only what has changed is written again: the previews go on turning.
    const redo = () => { const now = o.again!(), money = o.purse?.(), coins = el.querySelector('.ui-purse>span:last-child'); if (coins && money !== undefined) coins.textContent = t.num(money); [...box.children].forEach((b, i) => { const it = now[i], dear = money !== undefined && (it.cost ?? 0) > money, tmp = this.words(it, { ...o, money }, dear); b.querySelector('.ui-say')!.replaceWith(tmp); b.classList.toggle('ui-off', !!it.locked || dear); b.classList.toggle('ui-worn', it.note === S.word('using')) }) }
    if (plain) { const p = div('ui-panel ui-slim'), body = div('ui-body'); body.appendChild(box); p.appendChild(body); el.appendChild(p) } else el.appendChild(box)
    const can = o.cancel !== false; if (can) { const b = S.button(S.word('back'), 'back', () => close(null), 'ui-minor ui-backbtn'); b.dataset.f = 'back'; el.appendChild(b) }
    ui.put(el); ui.flow(el); under?.classList.add('ui-under')
    // More words than fit below each other stand in two columns, and what is still too much scrolls.
    const unfit = ui.onFit(plain ? () => { box.classList.remove('ui-twin'); const body = box.parentElement!; if (body.scrollHeight > body.clientHeight + 2 && !ui.tall) box.classList.add('ui-twin') } : () => this.fill(el, box, o))
    const layer: Layer = { el, at: null, player: o.player, picks: true, back: can ? () => close(null) : undefined, drop: () => close(can ? null : undefined) }, want = o.start ?? o.at
    ui.nav.open(layer, (want !== undefined ? box.querySelector<HTMLElement>(`[data-id="${CSS.escape(String(want))}"]:not(.ui-off)`) : null) ?? box.querySelector<HTMLElement>('[data-f]:not(.ui-off)')); S.hints(); return { el, close }
  }
  /** Makes the cards as wide as the screen allows: in as few rows as they look good in, then smaller, and at last they scroll. */
  private fill(el: HTMLElement, box: HTMLElement, o: Show) {
    const { ui } = this, n = o.items.length, u = ui.u * +(el.dataset.k ?? 1), C = box.classList, grid = C.contains('ui-grid'), short = ui.short || el.classList.contains('ui-short'), gap = grid ? 10 : 14, s = getComputedStyle(el), room = (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / u, W = room * (ui.phone || el.dataset.k ? 1 : 0.88) - 26
    const wide = (c: number) => Math.min((W - gap * (c - 1)) / c, grid ? 150 : short ? 230 : n < 3 ? 330 : 300), over = () => { const e = [...box.children].reduce((m, c) => Math.max(m, (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight), 0); return e + 8 * u > box.clientHeight + 2 }, least = grid ? 90 : o.level ? short ? 124 : 140 : 150
    const put = (c: number, cls: 'tight' | 'over' | '' = '') => { C.remove('ui-tight', 'ui-over', 'geco-strip', 'ui-big', 'ui-roomy'); if (cls) C.add(`ui-${cls}`); const w = wide(c); C.toggle('ui-big', w >= 230); box.style.setProperty('--cw', w.toFixed(1)); box.style.setProperty('--bw', `calc(var(--u)*${(w * c + gap * (c - 1) + 25).toFixed(1)})`) }
    const fits = (c: number) => { put(c); if (!over()) { if (c >= n && !short && !ui.tall) { C.add('ui-roomy'); if (over()) C.remove('ui-roomy') } return true } if (short) return false; put(c, 'tight'); return !over() }, all = Array.from({ length: Math.min(n, 9) }, (_, i) => i + 1).filter((c) => !o.columns || c === Math.min(o.columns, n)), good = all.filter((c) => wide(c) >= least || c === 1)
    for (const c of good.reverse()) if (Math.ceil(n / c) < Math.ceil(n / (c - 1)) || c === 1 || o.columns) if (fits(c)) return
    if (short && !grid) { C.remove('ui-tight', 'ui-over', 'ui-big', 'ui-roomy'); box.style.setProperty('--cw', '158'); C.add('geco-strip'); return }
    for (const c of all) if (wide(c) >= 112 && wide(c) < least && fits(c)) return
    // Groups of a few cards each stand in one row, with their names at the side, before anything has to scroll.
    const heads = box.querySelectorAll(':scope>.ui-group').length, one = Math.min(250, (room - heads * 40 - gap * (n + heads)) / n); if (heads > 1 && !ui.tall && one >= 150) { C.remove('ui-tight', 'ui-over', 'ui-roomy'); C.add('geco-strip'); C.toggle('ui-big', one >= 230); box.style.setProperty('--cw', one.toFixed(1)); return }
    put(o.columns ?? Math.max(1, ...all.filter((c) => wide(c) >= Math.min(least, 170))), 'over')
  }
  private card(it: LevelItem, o: Show, dear: boolean, shots: Shot[]) {
    const { ui } = this, b = div('ui-card', '', 'button') as HTMLButtonElement; b.type = 'button'
    let pic = ''; if (it.image) pic = '<div class="ui-pic ui-live ui-photo"></div>'; else if (it.model) pic = `<div class="ui-pic ui-live ${ui.studio.living(it.model) ? 'ui-body' : ''}"></div>`; else if (o.level && !it.icon) pic = `<div class="ui-num">${it.num}</div>`; else if (it.icon) pic = `<div class="ui-pic">${ui.icon(it.icon)}</div>`
    b.innerHTML = pic; b.appendChild(this.words(it, o, dear)); if (it.note === ui.shell.word('using')) b.classList.add('ui-worn')
    if (it.model) { const s = ui.studio.show(b.querySelector<HTMLElement>('.ui-pic')!, it.model); shots.push(s); b.addEventListener('light', () => { for (const x of shots) x.spin = x === s }) }
    if (it.image) ui.studio.picture(b.querySelector<HTMLElement>('.ui-pic')!, it.image)
    return b
  }
  /** All of a card but its picture. */
  private words(it: LevelItem, o: Show, dear: boolean) {
    const { ui } = this, stars = it.stars !== undefined && it.done ? `<div class="ui-rank">${[0, 1, 2].map((i) => `<span class="${i < it.stars! ? '' : 'ui-no'}">${ui.icon('star')}</span>`).join('')}</div>` : ''
    return div('ui-say', `<b ${it.label ? '' : 'class="ui-hide"'}>${esc(it.label)}${it.note ? ` <small>${esc(it.note)}</small>` : ''}</b>${it.best ? `<span class="ui-best">${ui.rich(it.best)}</span>` : ''}${typeof it.locked === 'string' ? `<p class="ui-why">${ui.rich(it.locked)}</p>` : it.text ? `<p>${ui.rich(it.text)}</p>` : ''}${it.facts?.length ? `<dl class="ui-facts">${it.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${ui.rich(v)}</dd></div>`).join('')}</dl>` : ''}${bars(it.stats)}${it.cost !== undefined ? `<span class="ui-cost ${dear ? 'ui-dear' : ''}">${ui.icon(o.coin ?? 'coin')}${t.num(it.cost)}</span>` : ''}${stars}${it.locked ? `<span class="ui-bolt">${ui.icon('lock')}</span>` : it.met || it.note === ui.shell.word('using') ? `<span class="ui-bolt ${it.met ? 'ui-met' : ''}">${ui.icon('check')}</span>` : ''}`)
  }

  /** @internal a seat and the strip of faces, for the lobby of the net module */
  seat(i: number) { return new SeatCard(this.ui, i) }
  /** @internal */ strip(pick: (i: number) => void) { return new Strip(this.ui, pick) }
  /** @internal For one who plays alone and has nothing to choose, instead of the lobby. */ alone() { alone(this.ui) }
  /** Everyone joins with their own device, chooses, and says when they are ready. */
  lobby(o: LobbyOptions, go: () => void) { const over = (then?: () => void) => () => { this.seatsLive = undefined; then?.() }; this.seatsLive = lobby(this.ui, { ...o, back: over(o.back) }, over(go)) }
}
