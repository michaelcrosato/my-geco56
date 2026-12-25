// Who is where: faces, places, names, scores and what has changed since the last time. For the end of a round, a race, a cup, a match.
import type { Player } from '../input/input'
import type { Ui } from './ui'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { Player as Person } from '../input/input'
import { div, esc } from './ui'
import { num } from './lines'

export interface StandingOptions {
  /** Who it is. The name of somebody in g.players brings their face and colour along. */
  name: string
  /** Whose row it is, where the name is another than theirs: { name: 'You', player: p }. */
  player?: Player
  score?: number | string
  /** Small words under the name: 'Best lap 0:41.20'. */
  text?: string
  /** #rrggbb. */
  color?: string
  /** Their face: a library model, a kind of creature, a function that gives an object, or somebody in the world. Default: what the player of that name chose or plays. */
  portrait?: string | (() => any) | Entity
  /** Default: by the score, best first; the same score is the same place. */
  place?: number
  /** Place before this round. Default: where they stood in the last list. */
  was?: number
  /** Points of this round, shown as +3. Default: what was added since the last list. */
  gain?: number | string
  /** Stands out and always stays in view. Default: the people at this device. */
  me?: boolean
}
interface Row extends StandingOptions { place: number; me: boolean; who?: Player }

/** Remembers the last list, so that the next one can say what has changed. */
export class Standings {
  private last = new Map<string, { place: number; score: unknown }>()
  constructor(readonly ui: Ui) {}
  forget() { this.last.clear() }
  private rows(list: any[], where: string): Row[] {
    if (!Array.isArray(list)) fail(`${where}: the scores should be a list.`, "Give g.players, or [{ name: 'Moss', score: 3 }].")
    const { g } = this.ui, all = list.map((x): StandingOptions & { who?: Player } => {
      if (x instanceof Person) return { name: x.name, score: x.score, color: x.color, who: x, me: x.local && !x.bot }
      const o = check(x, 'StandingOptions', `${where} → scores`) as StandingOptions, who = o?.player ?? g.players.find((p) => p.name === o?.name); return { ...o, name: o?.name ?? '', color: o?.color ?? who?.color, me: o?.me ?? (!!who && who.local && !who.bot), who }
    }), placed = all.some((x) => x.place !== undefined), counted = !placed && all.every((x) => typeof x.score === 'number'), rows = placed ? [...all].sort((a, b) => (a.place ?? 99) - (b.place ?? 99)) : counted ? [...all].sort((a, b) => +b.score! - +a.score!) : all, known = rows.length > 0 && rows.every((x) => this.last.has(x.name))
    const out = rows.map((x, i): Row => { const old = known ? this.last.get(x.name)! : undefined, d = old && typeof x.score === 'number' && typeof old.score === 'number' ? x.score - old.score : 0; return { ...x, me: !!x.me, place: x.place ?? (counted ? rows.findIndex((y) => y.score === x.score) + 1 : i + 1), was: x.was ?? old?.place, gain: x.gain ?? (d > 0 ? d : undefined) } })
    this.last = new Map(out.map((r) => [r.name, { place: r.place, score: r.score }])); return out
  }
  /** Fills an element with the rows. Those who moved slide from where they stood. */
  list(el: HTMLElement, scores: any[], where: string) {
    const { ui } = this, rows = this.rows(scores, where), moves = rows.some((r) => r.was !== rows[0].was) /* not when all began side by side */, sum = rows.some((r) => r.gain !== undefined); el.className = `ui-table ${rows.length > 6 ? 'ui-lots' : ''}`; el.textContent = ''
    const made = rows.map((r) => {
      const moved = moves && r.was !== undefined && r.was !== r.place, e = div(r.me ? 'ui-me' : '', `<i class="ui-pl ui-p${r.place}">${num(r.place)}</i><span class="ui-face"></span><span class="ui-nm">${esc(r.name)}${r.text ? `<small>${ui.rich(r.text)}</small>` : ''}</span>${moved ? `<em class="${r.was! > r.place ? 'ui-up' : 'ui-dn'}">${ui.icon(r.was! > r.place ? 'arrow_up' : 'arrow_down')}${num(Math.abs(r.was! - r.place))}</em>` : ''}${sum ? `<u>${r.gain === undefined || r.gain === 0 ? '' : `${typeof r.gain === 'number' ? '+' : ''}${esc(r.gain)}`}</u>` : ''}<b>${esc(typeof r.score === 'number' ? num(r.score) : r.score ?? '')}</b>`)
      if (r.color) e.style.setProperty('--c', r.color); const from = r.portrait; if (from !== undefined && !(from instanceof Entity && !from.alive)) ui.studio.portrait(null, from, `who:${r.name}`, from instanceof Entity)
      ui.face(e.querySelector<HTMLElement>('.ui-face')!, from === undefined && r.who || r.name, r.color, r.name); el.appendChild(e); return e
    })
    const old = [...rows].map((r, i) => ({ i, at: r.was ?? r.place })).sort((a, b) => a.at - b.at || a.i - b.i), sound = moves && rows.some((r) => r.was !== undefined && r.was > r.place)
    const over = () => el.scrollHeight > el.clientHeight + 3
    return { /** Makes the rows as low as it takes for all of them to stand there. first: only a little, because the room around may still give way. False: some are out of sight. */ fit: (first = false) => {
      el.classList.remove('ui-tight', 'ui-over'); el.style.removeProperty('--row'); if (!over()) return true; el.classList.add('ui-tight'); if (!over()) return true; if (first) return false
      const c = getComputedStyle(el), px = (v: string) => parseFloat(v) || 0, rest = px(c.paddingTop) + px(c.paddingBottom) + px(c.rowGap) * (rows.length - 1), n = rows.length
      for (let i = 0; i < 3 && over(); i++) el.style.setProperty('--row', `${Math.max(22 * ui.u, Math.floor((el.clientHeight - rest) / n))}px`) /* what stands around it takes some of the room back */; el.classList.toggle('ui-over', over()); return !over()
    }, /** Up and down show the rows that are out of sight. True when there were some that way. */ scroll: (m: string) => {
      const d = m === 'up' ? -1 : m === 'down' ? 1 : 0; if (!d || (d < 0 ? el.scrollTop : el.scrollHeight - el.clientHeight - el.scrollTop) < 4) return false; el.scrollBy({ top: d * 90 * ui.u, behavior: 'smooth' }); return true
    }, slide: () => {
      old.forEach(({ i }, from) => { const d = made[from].offsetTop - made[i].offsetTop; made[i].animate?.(d ? [{ transform: `translateY(${d}px)` }, { transform: `translateY(${d}px)`, offset: 0.5 }, { transform: 'none' }] : [{ opacity: 0, transform: 'translateX(30px)' }, { opacity: 1, transform: 'none', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: d ? 1100 : 380 + i * 50, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'backwards' }) }); if (sound) ui.later(0.55, () => ui.sound('ui_move'))
    } }
  }
}
