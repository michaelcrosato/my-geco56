// The lobby: a seat for everybody with a stage, a turning figure, a name and bars; a strip with the faces of all there is to choose; and
// what the game is played by. One screen for one to eight players with any device. The online lobby uses the same seats and strip.
import type { Player } from '../input/input'
import type { Item } from './menu'
import type { From, Layer, Move } from './nav'
import type { Pick } from './shell'
import type { Shot } from './studio'
import type { Ui } from './ui'
import type { Pad } from '../input/gamepad'
import { framed, padChip } from '../input/glyphs'
import { clamp } from '../core/math'
import { cls, div, esc } from './ui'
import { legible } from './tint'

export const COLORS = ['#ff5a4e', '#3f9bff', '#ffc53a', '#49cf73', '#b678ff', '#ff8fd0', '#5fe0e0', '#ff9a3f']
export const bars = (s?: Record<string, number>) => s ? `<div class="geco-stats">${Object.entries(s).map(([k, v]) => `<div><span>${esc(k)}</span><i></i><u style="--v:${clamp(v).toFixed(2)}"></u></div>`).join('')}</div>` : ''

/** What a seat shows. */
export interface SeatView {
  /** Changes when the figure does. */ who: string; head: string; kind: 'person' | 'cpu' | 'empty'; item?: Item; icon: string
  /** What is chosen, one line for each of menu.picks. */ rows: { label: string; shut?: boolean }[]; lit?: number
  tail?: string; ready?: boolean; eye?: boolean; /** Whoever it is can be sent away. */ out?: boolean; /** Somebody else chooses here. */ fixed?: boolean; /** Another card has words here, or a line at its foot: this one leaves the same room. */ even?: [boolean, boolean]
}
export class SeatCard {
  readonly el = div('ui-seat'); private shot?: Shot; private who = ''; private said = ''
  constructor(readonly ui: Ui, i: number) { this.el.setAttribute('role', 'button'); this.color(COLORS[i % COLORS.length]) }
  color(c: string) { this.el.style.setProperty('--c', c); this.el.style.setProperty('--ct', legible(c, this.ui.plain)) }
  show(v: SeatView) {
    const said = JSON.stringify([v.who, v.head, v.rows, v.lit, v.tail, v.ready, v.eye, v.out, v.fixed, v.kind, v.even, this.ui.plain]); if (said === this.said) return; this.said = said
    const { ui, el } = this, it = v.item, shut = v.rows.some((r) => r.shut), why = it?.locked, arrow = (d: number, r: number) => v.fixed ? '' : `<button type="button" data-d="${d}" data-r="${r}" tabindex="-1">${ui.icon(d < 0 ? 'chevron_left' : 'chevron_right')}</button>`
    const pic = this.who === v.who ? el.querySelector<HTMLElement>('.ui-pic') : null; this.who = v.who; el.className = `ui-seat ${cls(v.kind !== 'person' && v.kind)} ${v.ready ? 'ui-ready' : ''} ${shut ? 'ui-shut' : ''} ${v.eye ? 'ui-eye' : ''}`
    el.innerHTML = `<b><span>${esc(v.head)}</span>${v.out ? `<button type="button" class="ui-off" data-out tabindex="-1" aria-label="${esc(ui.shell.word('back'))}">${ui.icon('close')}</button>` : ''}</b>`
    if (pic) el.appendChild(pic); else { this.shot?.stop(); this.shot = undefined; const f = div(`ui-pic ${it?.model || it?.image ? 'ui-stage' : ''}`, it?.model || it?.image ? '' : ui.icon(it?.icon ?? v.icon)); el.appendChild(f); if (it?.model) { this.shot = ui.studio.show(f, it.model, true); this.shot.spin = true } else if (it?.image) ui.studio.picture(f, it.image) }
    el.insertAdjacentHTML('beforeend', `${v.rows.map((r, i) => `<div class="geco-pick ${v.lit === i ? 'ui-lit' : ''}">${arrow(-1, i)}<span>${r.shut ? ui.icon('lock') : ''}${esc(r.label)}</span>${arrow(1, i)}</div>`).join('')}${typeof why === 'string' ? `<p class="ui-why">${ui.rich(why)}</p>` : it?.text ? `<p>${ui.rich(it.text)}</p>` : v.even?.[0] ? '<p class="ui-none"></p>' : ''}${v.kind !== 'empty' ? bars(it?.stats) : ''}<div class="ui-tail">${v.tail || (v.even?.[1] ? '&nbsp;' : '')}</div>`)
  }
  stop() { this.shot?.stop() }
}
/** The faces of all there is to choose, with the colours of those who have them. */
export class Strip {
  readonly el = div('ui-strip-faces'); private list?: Item[]; private mugs: HTMLElement[] = []
  constructor(readonly ui: Ui, readonly pick: (i: number) => void) { this.el.dataset.off = '' }
  show(list: Item[], owners: string[][], lit: number) {
    const { ui } = this
    if (list !== this.list) {
      this.list = list; this.el.textContent = ''; const words = !list.some((x) => x.model || x.image || x.icon); this.el.classList.toggle('ui-words', words); this.mugs = list.map((it, i) => {
        const b = div('ui-mug', `<span class="ui-face"></span>${it.locked ? ui.icon('lock', 'ui-bolt') : ''}<i></i>`, 'button') as HTMLButtonElement; b.type = 'button'; b.tabIndex = -1; b.title = it.label; b.setAttribute('aria-label', it.label); const f = b.firstElementChild as HTMLElement
        if (it.model) ui.studio.portrait(f, it.model); else if (it.image) { ui.studio.picture(f, it.image); f.classList.add('ui-seen') } else f.innerHTML = it.icon ? ui.icon(it.icon) : `<span>${esc(words ? it.label : it.label.slice(0, 2))}</span>`
        b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(i) }); this.el.appendChild(b); return b
      })
    }
    this.mugs.forEach((b, i) => { const o = owners[i] ?? []; b.classList.toggle('ui-lit', i === lit); b.classList.toggle('ui-has', o.length > 0); b.classList.toggle('ui-shut', !!list[i].locked); if (o[0]) b.style.setProperty('--c', o[0]); else b.style.removeProperty('--c'); const dots = o.map((c) => `<u style="background:${c}"></u>`).join(''), at = b.lastElementChild!; if (at.innerHTML !== dots) at.innerHTML = dots })
    const m = this.mugs[lit], box = this.el; if (m && box.scrollWidth > box.clientWidth + 2) box.scrollLeft = m.offsetLeft - (box.clientWidth - m.offsetWidth) / 2
    if (m && box.scrollHeight > box.clientHeight + 2) box.scrollTop = m.offsetTop - (box.clientHeight - m.offsetHeight) / 2
  }
}

interface Person { from: From; pick: Record<string, number>; row: number; /** Locked things it is only looking at. */ look?: Record<string, number>; ready: boolean }
export interface LobbyOptions { max: number; min: number; bots: boolean; picks: Record<string, Pick>; first: From; /** They went back. */ back?: () => void }
export interface SeatsOptions {
  /** Most people, 2 to 8. Default: max of players in game(), else 2. */
  max?: number
  /** Fewest, computer players included. Default: min of players in game(), else 1. */
  min?: number
  /** Computer players may take the seats that stay empty. Default: bots of players in game(). */
  bots?: boolean
}

/** Everyone joins with their own device, chooses, and says when they are ready. The first one there also sets the rules. Gives a function that runs on every frame. */
export function lobby(ui: Ui, o: LobbyOptions, go: () => void): (dt: number) => void {
  const { g } = ui, S = ui.shell, I = g.inputs, D = I.devices, keys = Object.keys(o.picks), people: Person[] = [], solo = o.max === 1, el = div(`ui-screen ui-pickscreen ui-lobby ${solo ? 'ui-solo' : ''} ${o.max > 4 ? 'ui-lots' : ''} ${keys.length ? '' : 'ui-bare'}`), under = ui.under(), layer: Layer = { el, at: null }
  el.dataset.layer = ''; let soon = 0, open = true, ticks = (_dt: number) => {}
  const item = (k: string, n: number) => o.picks[k].items[n], rivals: Record<string, number>[] = [], kept = (g.save.$rivals ?? []) as Record<string, string>[]; let bots = o.bots ? o.max : 0; if (o.bots && typeof g.save.$bots === 'number') bots = clamp(g.save.$bots, o.min, o.max)
  // Whom the strip shows and changes: a seat, and in the zones below the seats what is lit there.
  let eye = 0, zone: 'me' | 'cpu' | 'rules' = 'me'; const half: 'left' | 'right' = 'left'
  // The world behind stands still: who plays is changing under it.
  g.paused = true

  // ---- who has what ----
  const cpus = () => Math.max(0, bots - people.length), total = () => people.length + cpus(), seen = (p: Person, k: string) => p.look?.[k] ?? p.pick[k]
  const free = (k: string, n: number, me: Person) => o.picks[k].same || !people.some((p) => p !== me && p.pick[k] === n)
  const barred = (l: Person[]) => { const p = l.find((x) => keys.some((k) => x.look?.[k] !== undefined)); if (p) ui.nav.refuse(cards[people.indexOf(p)].el); return !!p }
  /** Computer players take what people leave: each keeps what it had while nobody else wants it. */
  const settle = () => {
    for (let i = 0; i < o.max; i++) { rivals[i] ??= {}; for (const k of keys) {
      const r = rivals[i], all = o.picks[k].items, taken = (n: number) => people.some((p) => p.pick[k] === n) || rivals.slice(0, i).some((x, j) => j < cpus() && x[k] === n), fine = (n: number) => n >= 0 && !!all[n] && !all[n].locked && (o.picks[k].same || !taken(n)); r[k] ??= all.findIndex((x) => x.id === kept[i]?.[k]); if (fine(r[k])) continue
      const from = Math.floor(Math.random() * all.length); let to = -1; for (let j = 0; j < all.length && to < 0; j++) if (fine((from + j) % all.length)) to = (from + j) % all.length; r[k] = to < 0 ? Math.max(0, all.findIndex((x, j) => !x.locked && (j + i) % all.length === from) ) : to
    } }
  }
  const turn = (p: Person, d: number, r = p.row) => { if (p.ready || !keys.length) return; const k = keys[r], n = o.picks[k].items.length; p.row = r; for (let i = 1; i <= n; i++) if (take(p, k, (seen(p, k) + d * i + n * i) % n)) break; ui.sound('ui_move'); draw() }
  /** Something locked can be looked at, with the reason, but not taken. */
  const take = (p: Person, k: string, n: number) => { if (!free(k, n, p)) return false; if (item(k, n).locked) p.look = { ...p.look, [k]: n }; else { p.pick[k] = n; delete p.look?.[k] } return true }
  const change = (i: number, d: number, r = 0) => { const k = keys[r], all = o.picks[k]?.items; if (!all) return; for (let j = 1; j < all.length; j++) if (give(i, k, (rivals[i][k] + d * j + all.length * j) % all.length)) break; ui.sound('ui_move'); draw() }
  const give = (i: number, k: string, n: number) => { if (item(k, n).locked || !o.picks[k].same && (people.some((p) => p.pick[k] === n) || rivals.some((x, j) => j !== i && j < cpus() && x[k] === n))) return false; rivals[i][k] = n; return true }

  // ---- coming and going ----
  const typists = () => people.filter((x) => x.from.id.startsWith('keys'))
  const claim = () => { for (const p of [...g.players].reverse()) I.leave(p); I.setPlayers(Math.max(1, people.length)); people.forEach((p, i) => I.join(D.controller(p.from.id), g.players[i])) }
  /** Whoever comes sits down where a controller is gone. */
  const relieve = (from: From) => { const p = people.find((x) => x.from.hand === 'gamepad' && !D.pads.connected.some((c) => x.from.id === `pad:${c.index}`)); if (!open || !p || people.some((x) => x.from.id === from.id)) return; p.from = from; claim(); draw(); return p }
  const join = (from: From) => {
    if (relieve(from) || !open || people.length >= o.max || people.some((p) => p.from.id === from.id)) return
    const p: Person = { from, pick: {}, row: 0, ready: false }; for (const k of keys) { const own = people.length ? -1 : o.picks[k].items.findIndex((x) => x.id === g.save.$picks?.[k] && !x.locked); p.pick[k] = own >= 0 ? own : Math.max(0, o.picks[k].items.findIndex((x, i) => !x.locked && free(k, i, p))) }
    people.push(p); for (const x of people) if (!keys.length) x.ready = false; if (o.bots) bots = Math.max(bots, people.length); soon = 0; claim(); if (people.length > 1) { ui.sound('ui_ok'); eye = people.length - 1 } draw()
  }
  // One person at a keyboard has all of it. J lets a second one in: the first keeps W A S D, the other gets the arrow keys.
  const share = () => { const t = typists(); if (!t.length) { join({ hand: 'keyboard', id: 'keys' }); return } if (t.length > 1 || people.length >= o.max) return; t[0].from = { hand: 'keyboard', id: `keys:${half}` }; join({ hand: 'keyboard', id: `keys:${half === 'left' ? 'right' : 'left'}` }) }
  const touches = () => { const id = ['touch', 'touch:2'].find((x) => !people.some((p) => p.from.id === x)); if (id) join({ hand: 'touch', id }) }
  const close = () => { if (!open) return; open = false; stop?.(); ticks = () => {}; for (const c of cards) c.stop(); ui.nav.close(layer); under?.classList.remove('ui-under'); el.classList.add('ui-out'); ui.later(0.16, () => el.remove()) }
  const leave = (p: Person) => { ui.sound('ui_back'); if (p.ready) { p.ready = false; soon = 0; draw(); return } if (people.length < 2) { layer.back!(); return } people.splice(people.indexOf(p), 1); eye = 0; const t = typists(); if (t.length === 1 && t[0].from.hand === 'keyboard') t[0].from = { hand: 'keyboard', id: 'keys' }; claim(); draw() }
  const start = () => { if (barred(people)) return; if (total() < o.min) { ui.nav.refuse(rules); return } settle(); close(); seat(ui, people.map((p) => ({ from: p.from, pick: p.pick })), rivals.slice(0, cpus()), o.picks); go() }
  const ready = (p: Person) => { if (barred([p])) return; if (people.length === 1) { start(); return } p.ready = true; ui.sound('ui_ok'); if (people.every((x) => x.ready)) soon = 0.9; draw() }

  // ---- what is on the screen ----
  el.append(div('ui-veil'), div('', esc(keys.length ? o.picks[keys[0]].label : S.word('players')), 'h2'))
  const row = div('ui-seats'), rules = div('ui-rules'), cards = Array.from({ length: o.max }, (_, i) => { const c = new SeatCard(ui, i); row.appendChild(c.el); c.el.addEventListener('click', (e) => tapped(i, e.target as Element)); return c })
  const pickFor = (n: number) => { const p = people[eye], k = keys[p?.row ?? 0]; if (p ? !p.ready && take(p, k, n) : give(eye - people.length, k, n)) ui.sound('ui_move'); else ui.nav.refuse(cards[eye]?.el ?? null); draw() }, strip = keys.length ? new Strip(ui, pickFor) : undefined
  const tapped = (i: number, t: Element) => {
    const p = people[i], side = t.closest<HTMLElement>('[data-d]'), cpu = !p && i < total(); if (t.closest('[data-out]')) { leave(p); return }
    if (side) { eye = i; if (p) turn(p, +side.dataset.d!, +side.dataset.r!); else change(i - people.length, +side.dataset.d!, +side.dataset.r!) } else if (p) { eye = i; if (ui.nav.hand === 'touch' && D.touchable && people.length > 1) { if (p.ready) { p.ready = false; soon = 0; draw() } else ready(p) } else draw() }
    // A finger on a seat nobody sits in is somebody who wants to play.
    else if (ui.nav.hand === 'touch' && D.touchable) touches(); else if (cpu) { eye = i; draw() } else if (o.bots) { bots = i + 1; ui.sound('ui_move'); draw() }
  }
  const back = S.button(S.word('back'), 'back', () => { close(); g.paused = false }, 'ui-minor ui-backbtn'), pills = div('ui-pills'), begin = S.button(S.word('start'), 'play', () => start(), 'ui-main'); back.dataset.f = 'back'; rules.append(back, pills, begin)
  if (o.bots) pills.append(S.pill({ label: S.word('cpus'), pick: Array.from({ length: o.max }, (_, n) => ({ id: n, label: String(n), locked: () => people.length + n > o.max || people.length + n < o.min })), get: () => cpus(), set: (n: number) => { bots = Math.max(o.min, people.length + n); if (eye >= total()) eye = 0; g.save.$bots = bots; draw() } }))
  for (const r of S.rules().slice(0, o.max > 1 ? 4 : 5)) pills.append(S.pill(r)); rules.classList.toggle('ui-many', pills.children.length > 4); const body = strip && solo ? div('ui-side') : undefined
  if (body) { const n = o.picks[keys[0]].items.length; strip!.el.style.setProperty('--mug', `calc(var(--u)*${n < 5 ? 150 : n < 7 ? 122 : n < 13 ? 92 : n < 21 ? 74 : 62}*${ui.short ? 0.62 : ui.tall ? 0.68 : 1})`); body.append(strip!.el); row.append(body) } el.append(row); if (strip && !body) el.append(strip.el); el.append(rules)
  /** Which button says that they are ready. */
  const okPad = (pad?: Pad) => { const f = D.signs(pad); return framed(padChip(f === 'nintendo' ? 'b' : 'a', f)) } // Nintendo has its A on the right
  const okKey = (f: From) => { const k = f.id === 'keys:left' ? 'Space' : f.id === 'keys:right' ? 'KeyJ' : f.id.startsWith('keys') ? 'Enter' : '', b = f.hand === 'touch' ? ui.icon('touch') : k ? `<kbd class="geco-key">${esc(D.keys.name(k))}</kbd>` : f.hand === 'gamepad' ? okPad(D.pads.all[+f.id.slice(4)]) : ''; return b && ` ${b}${esc(S.word('ready'))}` }
  const hands = (f: From) => f.id === 'keys:right' ? `${ui.icon('keyboard')}${esc(S.word('arrows'))}` : f.id === 'keys:left' ? `${ui.icon('keyboard')}W A S D` : f.hand === 'gamepad' ? `${ui.icon('gamepad')}${+f.id.slice(4) + 1}` : f.hand === 'touch' && people.filter((x) => x.from.hand === 'touch').length > 1 ? `${ui.icon('touch')}${esc(S.word(f.id === 'touch' ? ui.tall ? 'below' : 'lefthalf' : ui.tall ? 'above' : 'righthalf'))}` : ''
  const how = () => ui.nav.hand === 'touch' && D.touchable ? `${ui.icon('touch')}${esc(S.word('tapjoin'))}` : `${typists().length < 2 ? '<kbd class="geco-key">J</kbd>' : ''}${okPad(D.pads.connected.find((x) => !people.some((p) => p.from.id === `pad:${x.index}`)))}${esc(S.word('join'))}`
  /** Words of a setting that do not fit are written smaller, not cut; cards that are too full go without their description. */
  const snug = () => { el.classList.remove('ui-tight'); if (cards.some((c) => c.el.scrollHeight > c.el.clientHeight + 3)) el.classList.add('ui-tight'); for (const e of el.querySelectorAll<HTMLElement>('.ui-rules .ui-pick>span,.ui-rules .ui-pill>b,.ui-seat>.geco-pick>span,.ui-seat>.ui-tail')) { e.style.fontSize = ''; const k = e.clientWidth / Math.max(1, e.scrollWidth); if (k < 0.995) e.style.fontSize = `${(parseFloat(getComputedStyle(e).fontSize) * Math.max(0.62, k * 0.97)).toFixed(1)}px` } }
  const draw = () => {
    settle(); const n = total(), next = people.length < o.max ? people.length : -1; if (eye >= n) eye = 0
    const views = cards.map((_c, i): SeatView => {
      const p = people[i], cpu = !p && i < n, pick = p ? Object.fromEntries(keys.map((k) => [k, seen(p, k)])) : cpu ? rivals[i - people.length] : undefined, shows = pick && (keys.find((k) => item(k, pick[k])?.model || item(k, pick[k])?.image) ?? keys[0]), first = pick && shows ? item(shows, pick[shows]) : undefined, choice = pick && Object.fromEntries(keys.map((k) => [k, item(k, pick[k]).id])), whole = choice && S.figureOf(choice), it = first && whole ? { ...first, id: Object.values(choice!).join(), model: whole } : first, lit = p && keys.length > 1 && (zone === 'me' || i) ? p.row : undefined
      return { who: `${p ? 'p' : cpu ? 'c' : 'e'}|${it?.id ?? p?.from.hand ?? ''}`, head: cpu ? S.word('computer') : solo ? '' : p ? S.called(i + 1) : o.bots || i ? S.called(i + 1) : '', kind: p ? 'person' : cpu ? 'cpu' : 'empty', item: it, icon: p ? { gamepad: 'gamepad', touch: 'touch', keyboard: 'keyboard', mouse: 'mouse' }[p.from.hand] : cpu ? 'robot' : 'plus', rows: pick ? keys.map((k) => ({ label: item(k, pick[k]).label, shut: !!item(k, pick[k]).locked })) : [], lit: lit ?? (cpu && zone === 'cpu' && eye === i ? 0 : undefined), eye: eye === i && n > 1 && keys.length > 0, ready: !!p?.ready, out: !!p && i > 0, tail: p ? p.ready ? `${ui.icon('check')}${esc(S.word('ready'))}` : `${hands(p.from)}${people.length > 1 ? okKey(p.from) : ''}` : i === next ? how() : '' }
    }), sat = views.filter((v) => v.kind !== 'empty'), even: [boolean, boolean] = [sat.some((v) => !!v.item?.text), sat.some((v) => !!v.tail)]; cards.forEach((c, i) => c.show(solo || views[i].kind === 'empty' ? views[i] : { ...views[i], even }))
    if (strip && keys.length) { const p = people[eye], k = keys[p?.row ?? 0], list = o.picks[k].items, own: string[][] = []; people.forEach((x, i) => (own[x.pick[k]] ??= []).push(COLORS[i % 8])); for (let i = 0; i < cpus(); i++) (own[rivals[i][k]] ??= []).push(COLORS[(i + people.length) % 8]); const now = p?.pick ?? rivals[eye - people.length]; strip.show(now ? S.shownWith(k, list, Object.fromEntries(keys.map((x) => [x, item(x, now[x]).id]))) : list, own, p ? seen(p, k) : rivals[eye - people.length]?.[k] ?? -1) }
    for (const x of pills.children) (x as any)._sync?.(); el.classList.toggle('ui-alone', people.length === 1 && !solo); el.classList.toggle('geco-rules', zone === 'rules'); const n2 = people.length < 2; begin.classList.toggle('ui-dim', !n2 && !people.every((x) => x.ready)); ui.flow(el); snug()
  }

  // ---- buttons ----
  const below = () => [...pills.children as any as HTMLElement[], begin], light = (e: HTMLElement | null) => { if (e) ui.nav.focus(e, true); else { layer.at?.classList.remove('ui-on'); layer.at = null } }
  const to = (z: typeof zone) => { zone = z; ui.sound('ui_move'); if (z === 'rules') light(begin); else { light(null); eye = z === 'cpu' ? people.length : 0 } draw() }
  layer.press = (m: Move, from: From) => {
    if (from.key === 'KeyJ' && from.hand === 'keyboard') { const right = people.find((x) => x.from.id === 'keys:right'); /* the key that let them in also says that they are ready */ if (!right) share(); else if (right.ready) { right.ready = false; soon = 0; ui.sound('ui_back'); draw() } else ready(right); return true } if (m === 'other') return true
    const t = typists(), own: From = from.hand === 'keyboard' ? { hand: 'keyboard', id: 'keys' } : from, p = people.find((x) => x.from.id === from.id) ?? (from.hand === 'keyboard' && t.length === 1 ? t[0] : solo || from.hand === 'mouse' || from.hand === 'touch' ? people[0] : undefined) ?? relieve(own)
    if (!p) { if (m === 'ok' || m === 'start') join(own); return true }
    if (m === 'start') { ready(p); return true } if (m === 'back') { if (p === people[0] && zone !== 'me' && keys.length) to('me'); else leave(p); return true }
    // The first player goes on down: to the computer players, and to the rules.
    if (p === people[0] && zone === 'rules') { const l = below(), i = l.indexOf(layer.at!); if (m === 'up') to(keys.length && cpus() ? 'cpu' : keys.length ? 'me' : 'rules'); else if (m === 'left' || m === 'right') { const e = l[i + (m === 'left' ? -1 : 1)]; if (e) { ui.nav.focus(e) } } else if (m === 'ok') { if (layer.at === begin || i < 0) { if (people.length > 1) ready(p); else start() } else { ui.sound('ui_ok'); layer.at!.dispatchEvent(new CustomEvent('pick')) } } return true }
    if (p === people[0] && zone === 'cpu') { const a = people.length, n = total(); if (m === 'left' || m === 'right') { eye = a + (eye - a + (m === 'left' ? -1 : 1) + n - a) % (n - a); ui.sound('ui_move'); draw() } else if (m === 'ok') change(eye - a, 1); else if (m === 'up') to('me'); else if (m === 'down') to('rules'); return true }
    if (eye !== people.indexOf(p) && (m === 'left' || m === 'right')) eye = people.indexOf(p)
    if (m === 'left' || m === 'right') { if (keys.length) turn(p, m === 'left' ? -1 : 1); else if (p === people[0]) to('rules') }
    else if (m === 'up' || m === 'down') { const r = p.row + (m === 'up' ? -1 : 1); if (p === people[0] && (r >= keys.length || !keys.length)) { if (m === 'down') to(cpus() && keys.length ? 'cpu' : 'rules') } else if (!p.ready && r >= 0 && r < keys.length) { p.row = r; ui.sound('ui_move'); draw() } }
    else if (m === 'ok') ready(p)
    return true
  }
  layer.back = () => { close(); g.paused = false; o.back?.() }; ui.put(el); under?.classList.add('ui-under'); ui.nav.open(layer, begin); light(null); if (!keys.length) { zone = 'rules'; light(begin) } S.hints()
  const stop = solo ? undefined /* every device is theirs */ : I.joining((c) => c.id.startsWith('keys:') && typists().length ? share() : join({ id: c.id.startsWith('keys') ? 'keys' : c.id, hand: c.id.startsWith('pad') ? 'gamepad' : c.id.startsWith('keys') ? 'keyboard' : 'touch' }))
  // Whoever pressed Play is in.
  const f = o.first; join(f.hand === 'mouse' ? { hand: 'mouse', id: 'keys' } : f.id.startsWith('keys') ? { hand: 'keyboard', id: 'keys' } : f); ticks = (dt) => { if (soon > 0 && (soon -= dt) <= 0) start() }
  return (dt) => ticks(dt)
}
/** One person plays, with what is in their hands, and nobody was asked. */
export function alone(ui: Ui) { const { g } = ui; for (const p of [...g.players].reverse()) g.inputs.leave(p); seat(ui, [{ from: ui.nav.from, pick: {} }], [], {}) }
/** Gives everyone their place, their device and what they chose. */
function seat(ui: Ui, people: { from: From; pick: Record<string, number> }[], rivals: Record<string, number>[], picks: Record<string, Pick>) {
  const { g } = ui, names = (pick: Record<string, number>) => Object.fromEntries(Object.entries(picks).map(([k, c]) => [k, c.items[pick[k]].id])); ui.shell.seated = true; g.inputs.setPlayers(people.length + rivals.length); if (Object.keys(picks).length) g.save.$picks = names(people[0].pick); if (rivals.length) g.save.$rivals = rivals.map(names)
  g.players.forEach((p: Player, i) => { const who = people[i]; p.local = true; p.bot = !who; p.name = who ? ui.shell.called(i + 1) : `CPU ${i + 1 - people.length}`; p.device = !who ? 'bot' : who.from.hand === 'mouse' ? 'keyboard' : who.from.hand; Object.assign(p.data, names(who ? who.pick : rivals[i - people.length])) }); ui.shell.nameBots()
}
