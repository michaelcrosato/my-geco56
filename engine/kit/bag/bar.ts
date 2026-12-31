// The bar of a bag on the display: its first slots with pictures, the lit one a little larger, the money, and what has just come in.
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { shown } from '../../ui/lines'
import type { Bag } from '../bag'
import type { BagItem } from './of'

/** Name of the icon of a thing: its own, or a picture of what it looks like, taken when it is first asked for. */
export function iconOf(g: Game, x: BagItem): string { if (x.model === undefined) return x.icon ?? 'package'; const name = `bag_${x.id.replace(/\W/g, '_')}`; g.picture(x.model, { name, size: 160, margin: 0.04, ...(x.stands && { lean: 0 }) /* a lamp stands, or it would look like a spear */ }); return name }

export class Bars {
  private readonly news = new Map<Player, { bag: Bag; ids: Map<string, number>; at: number }>(); private shown: { p: Player; bag: Bag; rich: boolean }[] = []
  constructor(readonly g: Game) {}
  /** Puts it on the display of everybody at this device whose bag it is. */
  show(bag: Bag) {
    const { g } = this, all = bag.o.for ? [bag.o.for] : g.players; for (const p of all) {
      if (!p.local || p.bot && g.players.some((q) => !q.bot)) continue; this.shown.push({ p, bag, rich: false }); if (!bag.bar) continue; const keys = !g.ui.touch
      p.hud.slots('bag', { keep: true, at: 'bottom', items: () => bag.slots.slice(0, bag.bar).map((s, i) => s ? { icon: iconOf(g, bag.item(s.id)), count: s.n > 1 ? s.n : undefined, key: keys ? String(i + 1) : undefined } : null), selected: () => bag.at(p.entity), title: () => { const h = bag.held(p.entity); return h && shown(h.item.label) }, pick: (i) => { if (i === bag.at(p.entity)) bag.open(p.entity); else g.net.send('$bag', { do: 'light', b: bag.index, i }, p) } })
    }
  }
  /** Something came in: said over his head, all of one moment together. */
  came(p: Player, bag: Bag, id: string, n: number) { let x = this.news.get(p); if (!x) this.news.set(p, x = { bag, ids: new Map(), at: this.g.time + 0.12 }); x.ids.set(id, (x.ids.get(id) ?? 0) + n) }
  frame() {
    const { g } = this; for (const x of this.shown) if (!x.rich && x.bag.rich) { x.rich = true; x.p.hud.count('money', { value: () => x.bag.money, icon: x.bag.o.coin ?? 'coin', at: 'top-right' }) }
    for (const [p, x] of this.news) if (g.time >= x.at) { this.news.delete(p); if (p.entity?.alive) for (const [id, n] of x.ids) p.hud.popup(p.entity, `+${n}`, { icon: iconOf(g, x.bag.item(id)), size: 1.15 }) }
  }
}
