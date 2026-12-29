// How to play, as cards: what to do, every move with its button and a picture of the hero doing it, what there is to find, and what is good to know.
import type { HelpRow } from '../input/input'
import type { Shell } from './shell'
import { check } from '../core/errors'
import { div, esc } from './ui'
import { shown } from './lines'

export interface HowtoCardOptions {
  /** A word or two. */
  title?: string
  text?: string
  icon?: string
  /** Library texture, or what g.portrait gives. */
  image?: string
  /** Library model, a kind of creature, or a function that gives an object. */
  model?: string | (() => any)
  /** #rrggbb behind the icon. */
  color?: string
  /** @internal an icon drawn by the engine */ art?: string
}
/** What the moves of characters are called, where the action has another name. */
const MOVES: Record<string, string[]> = { move: ['run', 'walk'], fire: ['shoot', 'aim'], aim: ['aim', 'rifle_aim'], dash: ['dash_attack', 'sprint', 'run'], heavy: ['heavy', 'attack3', 'attack2'], sprint: ['sprint', 'run'], crouch: ['crouch', 'crouch_walk'], interact: ['interact', 'pickup'], grab: ['pickup'], light: ['interact'], taunt: ['cheer', 'wave'], heal: ['drink'], special: ['cast_big', 'spin', 'cast'], melee: ['punch'], grenade: ['throw'], shove: ['push', 'punch'], shoot: ['kick', 'shoot'], pass: ['kick'] }
/** Cuts a long text into its sentences. */
const lines = (t: string) => t.length < 100 ? [t] : (t.match(/.+?(?:[.!?؟۔।]["”’)*]*(?=\s)|[。！？][”’」）*]*|$)/gs) ?? [t]).map((s) => s.trim()).reduce<string[]>((l, s) => { if (/\p{L}/u.test(s) || !l.length) l.push(s); else l[l.length - 1] += ` ${s}` /* only signs: they belong to the sentence before */; return l }, []).filter(Boolean)

/** Fills the sheet. Gives a function that puts the pictures in once it stands. */
export function howto(S: Shell, body: HTMLElement) {
  const { ui, g } = S, rows = g.inputs.help().filter((r) => r.action !== 'pause'), given = [S.o.howto ?? []].flat() as (string | HowtoCardOptions)[], own = given.filter((x): x is HowtoCardOptions => typeof x === 'object').map((x) => check(x, 'HowtoCardOptions', 'game({ menu }) → howto'))
  // A sentence about a button belongs on the card of that button. The first one about none is what the game is about.
  const told = new Map<string, string[]>(), rest: string[] = []; for (const t of given.filter((x): x is string => typeof x === 'string').map(shown).flatMap(lines)) { const at = [...t.matchAll(/\[(\w+)\]/g)].map((m) => m[1]).filter((n) => rows.some((r) => r.action === n)); if (new Set(at).size === 1 && (told.get(at[0])?.join(' ').length ?? 0) + t.length < 150) told.set(at[0], [...told.get(at[0]) ?? [], t]); else rest.push(t) }
  const goal = g.hud?.aim, lead = rest.length && !/\[\w+\]/.test(rest[0]) ? rest.shift()! : goal; if (goal && lead !== goal && !rest.length && !told.size) rest.unshift(goal)
  const hero: any = g.player?.entity, acts = hero?.alive && typeof hero.can === 'function', pose = (a: string) => acts ? (MOVES[a] ?? [a]).concat(a).find((m) => hero.can(m)) : undefined, posed = rows.filter((r) => pose(r.action)).length > 1
  const group = (k: string) => div('ui-group', esc(k)), list = (cls: string) => div(`ui-how-cards ${cls}`), jobs: (() => void)[] = []
  if (lead) body.appendChild(div('ui-how-lead', `${ui.icon('flag')}<p>${ui.rich(lead)}</p>`))
  // Each group is a part, so that parts can stand side by side where they would not fit below each other.
  const part = (name: string) => { const e = div('ui-how-part'); e.appendChild(group(name)); parts.appendChild(e); return e }, parts = div('ui-how-parts'); body.appendChild(parts)
  if (rows.length) {
    const into = part(S.word('controls')); const box = list(posed ? 'ui-posed' : 'ui-flat')
    for (const r of rows) { const m = posed ? pose(r.action) : undefined, e = div('ui-how-card', `${posed ? `<span class="ui-art ${m ? 'ui-stage' : ''}">${m ? '' : big(S, r)}</span>` : ''}<span class="ui-k">${r.glyph}</span><b>${esc(r.label)}</b>${told.has(r.action) ? `<small>${told.get(r.action)!.map((t) => ui.rich(t)).join(' ')}</small>` : r.how ? `<small${r.how.length < 16 ? ' class="ui-brief"' : ''}>${esc(r.how)}</small>` : ''}`); if (m) jobs.push(() => ui.studio.act(e.querySelector<HTMLElement>('.ui-art')!, hero, m)); box.appendChild(e) } into.appendChild(box)
  }
  const things = [...own, ...[...ui.lore.values()].filter((x: any) => x.text || x.image || x.model || x.art) /* a name alone explains nothing */].slice(0, 16)
  if (things.length) { const into = part(S.word('finds')); const box = list(things.some((x) => x.text) ? 'ui-things' : 'ui-things ui-brief'); for (const x of things) { const e = div('ui-how-card', `<span class="ui-art" ${x.color ? `style="--c:${esc(x.color)}"` : ''}>${x.art ?? ui.icon(x.icon ?? (x.image || x.model ? undefined : 'star'))}</span>${x.title ? `<b>${esc(x.title)}</b>` : ''}${x.text ? `<small>${ui.rich(x.text)}</small>` : ''}`), art = e.querySelector<HTMLElement>('.ui-art')!; if (x.image) { art.classList.add('ui-photo'); jobs.push(() => ui.studio.picture(art, x.image!)) } else if (x.model) { art.classList.add('ui-photo'); jobs.push(() => ui.studio.portrait(art, x.model!)) } box.appendChild(e) } into.appendChild(box) }
  if (rest.length) { part(S.word('tips')).appendChild(div('ui-how-tips', rest.map((t) => `<p>${ui.rich(t)}</p>`).join(''))) }
  return () => { fit(S, body, parts); for (const j of jobs) j() }
}
/** The smallest size of a page that has to shrink, as a share of the usual one. */
const LEAST = 0.56
/** One page without scrolling: the parts side by side, in the widths that leave the words largest, and all of it as much smaller as that needs. */
function fit(S: Shell, body: HTMLElement, parts: HTMLElement) {
  const over = () => body.scrollHeight > body.clientHeight + 2, sheet = body.closest<HTMLElement>('.ui-panel') ?? body; if (!over()) return
  const u = S.ui.u, least = parseFloat(getComputedStyle(body).getPropertyValue('--g-min')) || 13, wide = parts.childElementCount > 1 && body.clientWidth > 520 && body.clientWidth > body.clientHeight; let best = 0, excess = Infinity, how: [number, boolean] = [wide ? 0.42 : 0, true]
  if (wide) { sheet.classList.add('ui-how-wide'); parts.classList.add('ui-cols') }
  const each = [...parts.children].map((e) => `minmax(${Math.round(120 * u)}px, ${e.querySelectorAll('.ui-how-card').length || e.querySelectorAll('p').length + 1}fr)`).join(' ') // every part a column, as wide as it has cards
  const at = (k: number, share: number, rows: boolean) => {
    const set = body.style, z = Math.min(1, k + 0.05); parts.style.gridTemplateColumns = share > 0 ? `minmax(0,${share}fr) minmax(0,${1 - share}fr)` : share ? each : ''; parts.classList.toggle('ui-rows', rows); parts.classList.toggle('ui-below', share > 0); body.classList.toggle('ui-how-tight', k < 1)
    set.setProperty('--g-u', String(u * z)); set.setProperty('--u', `${u * z}px`); set.setProperty('--g-min', `${Math.max(11, least * Math.sqrt(z)).toFixed(1)}px`)
  }
  for (const share of wide ? [0.42, 0.34, 0.5, 0.6, -1] : [0]) for (const rows of [true, false]) for (let k = 1; k > Math.max(best, LEAST) + 0.01; k -= 0.05) { at(k, share, rows); if (!over()) { best = k; how = [share, rows]; break } if (!best && k < LEAST + 0.06) { const more = body.scrollHeight - body.clientHeight; if (more < excess) { excess = more; how = [share, rows] } } }
  at(best || LEAST, ...how)
  // Still too much for a small phone: wide cards for long words, then without the pictures.
  if (!best) for (const c of ['ui-how-spread', 'ui-how-plain']) if (over()) body.classList.add(c)
}
const big = (S: Shell, r: HelpRow) => { const a = S.g.inputs.actions.find((x) => x.name === r.action); return S.ui.icon(a ? S.ui.has(a.icon) ? a.icon : undefined : { move: 'move', look: 'sensitivity', ahead: 'arrow_up', tap: 'touch', zoom: 'zoom', pan: 'hand' }[r.action]) }
