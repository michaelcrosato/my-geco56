// Our own menus: a picture book over the living tray. g.ui.screen takes every device through them, hides one below the other and clears them away.
import { t, type Game } from 'geco'
import { listen, seats, type Device } from './hands'
import { VALLEYS, type Valley } from './valleys'

const button = (what: string, text: string, cls = '') => `<button class="cm-b ${cls}" data-do="${what}">${text}</button>`
const card = (html: string) => `<div class="cm-card">${html}</div>`
const suns = (n: number) => `<span class="cm-suns">${[1, 2, 4].map((k) => `<i class="${n & k ? 'on' : ''}"></i>`).join('')}</span>`
const sleeps = (g: Game, i: number) => i > 0 && !g.save.suns[VALLEYS[i - 1].id]
export const play = (g: Game, valley: string, two = false) => g.go('play', { valley, two })

export function title(g: Game) {
  const next = VALLEYS.find((v) => !g.save.suns[v.id]) ?? VALLEYS.find((v) => v.id === g.save.last) ?? VALLEYS[0]
  g.ui.screen(() => `<div class="cm-title"><h1>${g.ui.rich(t`Carry *the* Morning` /* the title; what stands between stars is written small */)}</h1><p>${t`A small sun, a sleeping valley, and a tray to tip.`}</p>
    <div class="cm-list">${button('go', `${t`Carry it`} <small>${next.name}</small>`, 'big')}${button('two', t`Carry it together` /* two players */)}${button('valleys', t`All valleys`)}${button('trials', t`Small carries` /* a list of little games of ten seconds */)}${button('set', t`Settings`)}</div></div>`,
  { class: 'cm cm-shade', title: true, do: { go: () => play(g, next.id), two: () => together(g, next.id), valleys: () => valleys(g), trials: () => g.challenges.open(), set: () => settings(g) } })
}

/** False: they went back. */
export async function valleys(g: Game, two = false) {
  const id = await g.ui.screen(() => card(`<h2>${t`All valleys`}</h2><div class="cm-valleys">${VALLEYS.map((v, i) => sleeps(g, i) ? `<button class="cm-v" disabled>${g.ui.icon('moon')}<span>${t`Still asleep`}</span></button>`
    : `<button class="cm-v" data-do="${v.id}"><b>${t.num(i + 1)}</b><span>${v.name}</span>${suns(g.save.suns[v.id] ?? 0)}</button>`).join('')}</div><div class="cm-row">${button('back', t`Back`)}</div>`), { class: 'cm cm-dim' })
  if (id) play(g, id, two); return !!id
}

export function settings(g: Game) {
  const s = g.settings, slide = (id: 'volume' | 'music' | 'effects', text: string) => `<label for="cm-${id}">${text}</label><input id="cm-${id}" type="range" min="0" max="1" step="0.05" value="${s[id]}" data-do="${id}">`
  return g.ui.screen(() => card(`<h2>${t`Settings`}</h2><div class="cm-set">${slide('volume', t`Everything` /* volume of all sounds */)}${slide('music', t`Music`)}${slide('effects', t`Sounds`)}
    ${t.langs.length ? `<label for="cm-lang">${t`Language`}</label><select id="cm-lang" data-do="speak">${t.langs.map((l) => `<option value="${l.id}" ${l.id === t.lang ? 'selected' : ''}>${l.label}</option>`).join('')}</select>` : ''}</div>
    <div class="cm-row">${button('back', t`Done`, 'big')}</div>`),
  { class: 'cm cm-dim', do: { volume: (v) => { s.volume = +v }, music: (v) => { s.music = +v }, effects: (v) => { s.effects = +v }, speak: (id) => g.ui.language(id) } })
}

const WHO: Record<string, () => string> = { mouse: () => t`Mouse`, 'left-keys': () => t`Keys W A S D`, 'right-keys': () => t`Arrow keys`, 'left-thumb': () => t`Left thumb`, 'right-thumb': () => t`Right thumb` }
const nameOf = (d: Device) => WHO[d]?.() ?? t`Controller ${Number(d.slice(3)) + 1}`
/** Two people take a pair of handles each: whoever presses first tips it left and right. */
export async function together(g: Game, valley: string) {
  seats.list = []
  const seat = (i: number, text: string) => `<div class="${seats.list[i] ? 'on' : ''}"><b>${text}</b>${seats.list[i] ? nameOf(seats.list[i]) : t`Press any button`}</div>`
  const page = g.ui.screen(() => card(`<h2>${t`Four hands, one tray`}</h2><div class="cm-two">${seat(0, t`Left and right`)}${seat(1, t`Away and near` /* the second player tips the tray away from them and towards them */)}</div>
    <div class="cm-row">${seats.list.length === 2 ? button('go', t`Lift it`, 'big') : ''}${button('back', t`Back`)}</div>`), { class: 'cm cm-dim', press: (key) => key !== 'back' && seats.list.length < 2 /* their presses are for us, not for the buttons */ })
  const off = listen(g, (d) => { if (seats.list.length === 2 || seats.list.includes(d)) return; seats.list.push(d); g.sfx('gem', { pitch: seats.list.length }); page.redraw(); const go = page.el.querySelector<HTMLElement>('[data-do=go]'); if (go) g.ui.nav.focus(go) })
  const what = await page; off(); if (what === 'go') play(g, valley, true)
}

export async function pause(g: Game, two: boolean) {
  const what = await g.ui.screen(() => card(`<h2>${t`Put it down for a moment`}</h2><div class="cm-list">${button('on', t`Carry on`, 'big')}${button('again', t`From the beginning`)}${button('valleys', t`All valleys`)}${button('set', t`Settings`)}${button('title', t`To the title`)}</div>`),
    { class: 'cm cm-dim', do: { set: () => settings(g), valleys: () => valleys(g, two) } })
  if (what === 'again') g.restart(); if (what === 'title') g.go('title')
}

export interface Result { valley: Valley; time: number; green: number; suns: number }
export async function end(g: Game, r: Result, two: boolean) {
  const next = VALLEYS[VALLEYS.indexOf(r.valley) + 1], line = (won: boolean, text: string) => `<li>${g.ui.icon(won ? 'check' : 'circle')} ${text}</li>`
  const what = await g.ui.screen(() => card(`<h2>${t`Good morning, ${r.valley.name}!`}</h2>${suns(r.suns)}<ul>${line(true, t`The sun is up`)}${line(!!(r.suns & 2), t`Before the rooster: ${t.num(r.time, 1)} of ${t.num(r.valley.rooster)} seconds`)}${line(!!(r.suns & 4), t`Every field green: ${t.num(Math.floor(r.green * 100))} %`)}</ul>
    <div class="cm-row">${next ? button('next', t`Next valley`, 'big') : ''}${button('again', t`Once more`, next ? '' : 'big')}${button('title', t`To the title`)}</div>`), { class: 'cm cm-end', live: true })
  if (what === 'next') play(g, next.id, two); else if (what === 'again') g.restart(); else g.go('title')
}
