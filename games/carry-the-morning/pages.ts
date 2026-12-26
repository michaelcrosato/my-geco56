// Our own menus: a picture book over the living tray. Every device goes through them with g.ui.nav.over.
import { t, type Game } from 'geco'
import { listen, seats, type Device } from './hands'
import { VALLEYS, type Valley } from './valleys'

export interface Page { el: HTMLElement; shut(): void; redraw(): void }
type Picks = Record<string, (el: HTMLElement) => void>

/** Upright and low screens have rules of their own in the style sheet. */
export const shaped = (g: Game, el: HTMLElement) => { el.classList.toggle('cm-tall', g.ui.tall); el.classList.toggle('cm-short', g.ui.short && !g.ui.tall) }

/** Opens a page of HTML. What has data-do is a button; the page is written anew when the language changes. */
export function page(g: Game, cls: string, html: () => string, pick: Picks, o: { back?: () => void; start?: string; keep?: () => boolean; fill?: (el: HTMLElement) => void } = {}): Page {
  const el = g.ui.el.appendChild(document.createElement('div')); el.className = 'cm ' + cls
  const draw = () => { el.innerHTML = html(); o.fill?.(el) }
  draw()
  const close = g.ui.nav.over(el, { back: () => o.back?.(), start: o.start, press: (key) => key !== 'back' && !!o.keep?.() })
  el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b) pick[b.dataset.do!]?.(b) })
  const off = g.on('language', draw), unfit = g.ui.onFit(() => shaped(g, el))
  let open = true; const shut = () => { if (open) { open = false; off(); unfit(); close(); el.remove() } }
  g.onEnd(shut)
  return { el, redraw: draw, shut }
}

const suns = (n: number) => `<span class="cm-suns">${[1, 2, 4].map((k) => `<i class="${n & k ? 'on' : ''}"></i>`).join('')}</span>`
const b = (what: string, text: string, cls = '') => `<button class="cm-b ${cls}" data-do="${what}">${text}</button>`
export const sleeps = (g: Game, v: Valley) => { const i = VALLEYS.indexOf(v); return i > 0 && !g.save.suns[VALLEYS[i - 1].id] }

export interface Doors { go(valley: string, two: boolean): void }

export function titlePage(g: Game, doors: Doors): Page {
  const next = VALLEYS.find((v) => !g.save.suns[v.id]) ?? VALLEYS.find((v) => v.id === g.save.last) ?? VALLEYS[0]
  const p: Page = page(g, 'cm-shade', () => `<div class="cm-title"><h1>${g.ui.rich(t`Carry *the* Morning` /* the title; what stands between stars is written small */)}</h1>
    <p>${t`A small sun, a sleeping valley, and a tray to tip.`}</p>
    <div class="cm-list">${b('go', `${t`Carry it`} <small>${next.name}</small>`, 'big')}${b('two', t`Carry it together` /* two players */)}${b('valleys', t`All valleys`)}${b('trials', t`Small carries` /* a list of little games of ten seconds */)}${b('set', t`Settings`)}</div></div>`,
  {
    go: () => doors.go(next.id, false),
    two: () => { p.el.style.visibility = 'hidden'; twoPage(g, () => { p.el.style.visibility = '' }, () => doors.go(next.id, true)) },
    valleys: () => { p.el.style.visibility = 'hidden'; valleysPage(g, false, doors, () => { p.el.style.visibility = '' }) },
    trials: async () => { p.el.style.visibility = 'hidden'; await g.challenges.open(); p.el.style.visibility = '' },
    set: () => { p.el.style.visibility = 'hidden'; settingsPage(g, () => { p.el.style.visibility = '' }) },
  })
  // left alone, the title shows the game by itself
  let quiet = 0; const stop = new AbortController(), wake = () => { quiet = 0 }
  for (const what of ['keydown', 'pointermove', 'pointerdown', 'wheel']) addEventListener(what, wake, { signal: stop.signal })
  g.onEnd(() => stop.abort())
  g.frame((dt) => {
    if (p.el.style.visibility || navigator.getGamepads().some((pad) => pad && (pad.buttons.some((x) => x.pressed) || Math.hypot(...pad.axes.slice(0, 2)) > 0.3))) quiet = 0
    if ((quiet += dt) > 14) { quiet = -1e9; g.attract.loop() }
  })
  return p
}

export function valleysPage(g: Game, two: boolean, doors: Doors, back: () => void): Page {
  const p = page(g, 'cm-dim', () => `<div class="cm-card"><h2>${t`All valleys`}</h2><div class="cm-valleys">${VALLEYS.map((v, i) => sleeps(g, v)
    ? `<button class="cm-v" disabled>${g.ui.icon('moon')}<span>${t`Still asleep`}</span></button>`
    : `<button class="cm-v" data-do="go" data-id="${v.id}"><b>${t.num(i + 1)}</b><span>${v.name}</span>${suns(g.save.suns[v.id] ?? 0)}</button>`).join('')}</div>
    <div class="cm-row">${b('back', t`Back`)}</div></div>`,
  { go: (el) => { p.shut(); doors.go(el.dataset.id!, two) }, back: () => { p.shut(); back() } }, { back: () => { p.shut(); back() } })
  return p
}

export function settingsPage(g: Game, back: () => void): Page {
  const s = g.settings, langs = ['en', 'de']
  const slide = (id: 'volume' | 'music' | 'effects', text: string) => `<label for="cm-${id}">${text}</label><input id="cm-${id}" type="range" min="0" max="1" step="0.05" value="${s[id]}">`
  const done = () => { p.shut(); back() }
  const p: Page = page(g, 'cm-dim', () => `<div class="cm-card"><h2>${t`Settings`}</h2><div class="cm-set">${slide('volume', t`Everything` /* volume of all sounds */)}${slide('music', t`Music`)}${slide('effects', t`Sounds`)}
    ${langs.length > 1 ? `<label for="cm-lang">${t`Language`}</label><select id="cm-lang">${langs.map((l) => `<option value="${l}" ${l === t.lang ? 'selected' : ''}>${new Intl.DisplayNames([l], { type: 'language' }).of(l)}</option>`).join('')}</select>` : ''}</div>
    <div class="cm-row">${b('back', t`Done`, 'big')}</div></div>`,
  { back: done }, {
    back: done,
    fill: (el) => {
      for (const id of ['volume', 'music', 'effects'] as const) el.querySelector<HTMLInputElement>('#cm-' + id)!.addEventListener('input', (e) => { s[id] = Number((e.target as HTMLInputElement).value) })
      el.querySelector('select')?.addEventListener('change', (e) => g.ui.language((e.target as HTMLSelectElement).value))
    },
  })
  return p
}

const WHO: Record<string, () => string> = {
  mouse: () => t`Mouse`, 'left-keys': () => t`Keys W A S D`, 'right-keys': () => t`Arrow keys`, 'left-thumb': () => t`Left thumb`, 'right-thumb': () => t`Right thumb`,
}
export const deviceName = (d: Device) => WHO[d]?.() ?? t`Controller ${Number(d.slice(3)) + 1}`

/** Two people take a handle each: whoever presses first tips it left and right. */
export function twoPage(g: Game, back: () => void, go: () => void): Page {
  seats.list = []
  const seat = (i: number, text: string) => `<div class="${seats.list[i] ? 'on' : ''}"><b>${text}</b>${seats.list[i] ? deviceName(seats.list[i]) : t`Press any button`}</div>`
  const done = () => { off(); p.shut(); back() }
  const p: Page = page(g, 'cm-dim', () => `<div class="cm-card"><h2>${t`Four hands, one tray`}</h2>
    <div class="cm-two">${seat(0, t`Left and right`)}${seat(1, t`Away and near` /* the second player tips the tray away from them and towards them */)}</div>
    <div class="cm-row">${seats.list.length === 2 ? b('go', t`Lift it`, 'big') : ''}${b('back', t`Back`)}</div></div>`,
  { go: () => { off(); p.shut(); go() }, back: done }, { back: done, keep: () => seats.list.length < 2 })
  const off = listen(g, (d) => {
    if (seats.list.length === 2 || seats.list.includes(d)) return
    seats.list.push(d); g.sfx('gem', { pitch: seats.list.length }); p.redraw()
    if (seats.list.length === 2) { g.ui.nav.focus(p.el.querySelector<HTMLElement>('[data-do=go]')!) }
  })
  return p
}

export function pausePage(g: Game, o: { on(): void; again(): void; valleys(): void; title(): void }): Page {
  const p: Page = page(g, 'cm-dim', () => `<div class="cm-card"><h2>${t`Put it down for a moment`}</h2><div class="cm-list">${b('on', t`Carry on`, 'big')}${b('again', t`From the beginning`)}${b('valleys', t`All valleys`)}${b('set', t`Settings`)}${b('title', t`To the title`)}</div></div>`,
  {
    on: () => { p.shut(); o.on() }, again: () => { p.shut(); o.again() }, title: () => { p.shut(); o.title() }, valleys: () => { p.shut(); o.valleys() },
    set: () => { p.el.style.visibility = 'hidden'; settingsPage(g, () => { p.el.style.visibility = '' }) },
  }, { back: () => { p.shut(); o.on() } })
  return p
}

export interface Result { valley: Valley; time: number; green: number; dips: number; suns: number; best: number }
export function endPage(g: Game, r: Result, o: { next?: () => void; again(): void; title(): void }): Page {
  const line = (won: boolean, text: string) => `<li>${g.ui.icon(won ? 'check' : 'circle')} ${text}</li>`
  const p: Page = page(g, 'cm-end', () => `<div class="cm-card"><h2>${t`Good morning, ${r.valley.name}!`}</h2>${suns(r.suns)}<ul>
    ${line(true, t`The sun is up`)}${line(!!(r.suns & 2), t`Before the rooster: ${t.num(r.time, 1)} of ${t.num(r.valley.rooster)} seconds`)}${line(!!(r.suns & 4), t`Every field green: ${t.num(Math.floor(r.green * 100))} %`)}</ul>
    <div class="cm-row">${o.next ? b('next', t`Next valley`, 'big') : ''}${b('again', t`Once more`, o.next ? '' : 'big')}${b('title', t`To the title`)}</div></div>`,
  { next: () => { p.shut(); o.next!() }, again: () => { p.shut(); o.again() }, title: () => { p.shut(); o.title() } }, { back: () => { p.shut(); o.title() } })
  return p
}
