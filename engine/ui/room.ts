// The keeper of space. Whatever stands on the screen is written down here with its rank: the buttons under the thumbs, every part of the display, a
// game's own HTML, whoever speaks, each message. Whoever comes later or matters less asks here for a place, and gets one beside the others, or none yet.

/** Edges in pixels of the game's picture, y from the top. */
export interface Box { l: number; t: number; r: number; b: number }
/** What nothing covers. The same pixels as in g.render.toScreen(). */
export interface FreeRect { left: number; top: number; right: number; bottom: number }
/** Who keeps their place when two want the same one. */
export const RANK = { part: 5, alarm: 4, speech: 3, news: 2, title: 1 } as const

interface Held extends Box { who: object | string; rank: number; stays: boolean }
export interface Wish { /** Where it would like to stand: its left upper corner. */ x: number; y: number; /** What a pixel aside costs, and one down or up. Infinity: it does not go there at all. */ side?: number; down?: number; up?: number; gap?: number }
/** What takes the width it gets asks for a row: from the top down, or from the bottom up. */
export interface RowWish { from: number; up?: boolean; /** It goes no further than this. */ till: number; mid: number; most: number; least: number; /** What a pixel off the middle costs, against one further into the picture. */ aside?: number; gap?: number }
export interface Row extends Box { /** What it was allowed to take. */ width: number }
export const wide = (b: Box) => b.r - b.l
export const tall = (b: Box) => b.b - b.t
export const meet = (a: Box, b: Box, gap = 0) => a.l < b.r + gap && a.r > b.l - gap && a.t < b.b + gap && a.b > b.t - gap
export const around = (l: readonly Box[]): Box => ({ l: Math.min(...l.map((b) => b.l)), t: Math.min(...l.map((b) => b.t)), r: Math.max(...l.map((b) => b.r)), b: Math.max(...l.map((b) => b.b)) })
/** Boxes that stand close together as one. */
export function together(l: readonly Box[], gap: number): Box[] { const out: Box[] = []; for (let b of l) { for (let i = out.length - 1; i >= 0; i--) if (meet(out[i], b, gap)) { b = around([b, ...out.splice(i, 1)]); i = out.length } out.push(b) } return out }
/** Where they stand in one word: as long as it is the same, nobody moved. */
export const spots = (l: readonly Box[]) => l.map((b) => `${Math.round(b.l)},${Math.round(b.t)},${Math.round(b.r)},${Math.round(b.b)}`).join(' ')
export const shift = (b: Box, x: number, y: number): Box => ({ l: b.l + x, t: b.t + y, r: b.r + x, b: b.b + y })

export class Room {
  /** Counts how often somebody came, moved or went; stood counts only those who stay. As long as a number is the same, so is every answer. */ turn = 0; stood = 0
  private held: Held[] = []
  /** Writes down where somebody stands; no boxes: they are gone. stays: a part of the display, and no message that passes. */
  hold(who: object | string, rank: number, boxes: readonly Box[] = [], stays = false) {
    const was = this.held.filter((h) => h.who === who), now = boxes.filter((b) => wide(b) > 1 && tall(b) > 1)
    if (was.length === now.length && was.every((h, i) => h.rank === rank && Math.abs(h.l - now[i].l) + Math.abs(h.t - now[i].t) + Math.abs(h.r - now[i].r) + Math.abs(h.b - now[i].b) < 1)) return
    this.held = this.held.filter((h) => h.who !== who); for (const { l, t, r, b } of now) this.held.push({ who, rank, stays, l, t, r, b }); this.turn++; if (stays || was.some((h) => h.stays)) this.stood++
  }
  /** Does somebody stand somewhere? */ has(who: object | string) { return this.held.some((h) => h.who === who) }
  /** Who stands in a part of the screen and matters at least so much, but for some; or who has just this rank. */
  near(area: Box, rank = 0, ...but: (object | string)[]): Box[] { return this.held.filter((h) => h.rank >= rank && !but.includes(h.who) && meet(h, area)) }
  /** What stays on the screen, and whose it is. */ stays(): readonly (Box & { who: object | string })[] { return this.held.filter((h) => h.stays) }
  just(area: Box, rank: number): Box[] { return this.held.filter((h) => h.rank === rank && meet(h, area)) }
  clear() { this.held = []; this.turn++; this.stood++ }
  /** The free place nearest to the one that is wished for: it lies flush against one of the walls, or is the wish itself. all: everything it must keep clear of, if that is more. */
  find(area: Box, w: number, h: number, wish: Wish, walls: readonly Box[], all = walls): { x: number; y: number; far: number } | undefined {
    const { side = 1, down = 1, up = down, gap = 8 } = wish, xs = [Math.max(area.l, Math.min(wish.x, area.r - w))], ys = [Math.max(area.t, Math.min(wish.y, area.b - h))]; for (const s of walls) { xs.push(s.r + gap, s.l - gap - w); ys.push(s.b + gap, s.t - gap - h) }
    let best: { x: number; y: number; far: number } | undefined, least = Infinity
    for (const x of xs) {
      const dx = x === wish.x ? 0 : Math.abs(x - wish.x) * side; if (dx >= least || x < area.l - 0.5 || x + w > area.r + 0.5) continue
      for (const y of ys) { const far = dx + (y > wish.y ? (y - wish.y) * down : y < wish.y ? (wish.y - y) * up : 0); if (far >= least || y < area.t - 0.5 || y + h > area.b + 0.5 || all.some((s) => x < s.r + gap - 0.5 && x + w > s.l - gap + 0.5 && y < s.b + gap - 0.5 && y + h > s.t - gap + 0.5)) continue; least = far; best = { x, y, far } }
    }
    return best
  }
  /** The row in which something takes least of the picture: at its edge between others, or further in where it gets more width. size tells how large it is when it may be so wide. */
  row(area: Box, wish: RowWish, walls: readonly Box[], size: (width: number) => [number, number]): Row | undefined {
    const { from, up, till, mid, most, least, aside = 0.3, gap = 8 } = wish, known: { most: number; w: number; h: number }[] = []
    // Measuring costs most of the time. What needs less than it was allowed looks the same with anything between.
    const sized = (width: number) => { const k = Math.floor(width); let s = known.find((x) => k <= x.most && k >= x.w); if (!s) { const [w, h] = size(k); known.push(s = { most: k, w, h }) } return s }
    const rows = [from, ...walls.map((s) => up ? s.t - gap : s.b + gap).filter((y) => up ? y < from && y > till : y > from && y < till)].sort((a, b) => up ? b - a : a - b); let best: Row | undefined, low = Infinity
    for (const y of rows) {
      const far = Math.abs(y - from); if (far >= low) break; let l = area.l; const thin = walls.filter((s) => up ? s.b > y - 3 * gap && s.t < y + gap : s.t < y + 3 * gap && s.b > y - gap).sort((a, b) => a.l - b.l)
      for (const s of [...thin, undefined]) {
        const r = s ? s.l - gap : area.r; if (r - l >= least) { const width = Math.min(most, r - l), { w, h } = sized(width), top = up ? y - h : y, p = this.find({ l, t: area.t, r, b: area.b }, w, h, { x: Math.min(Math.max(mid - w / 2, l), r - w), y: top, down: Infinity, gap }, walls); if (p) { const cost = far + h + Math.abs(p.x + w / 2 - mid) * aside; if (cost < low) { low = cost; best = { width: Math.floor(width), l: p.x, t: p.y, r: p.x + w, b: p.y + h } } } }
        if (s) l = Math.max(l, s.r + gap)
      }
    } return best
  }
  /** Moves something small out of what it would lie on, to the nearest free place: signs and words over things in the world, in every picture. x and y are its middle, side, up and down how far it reaches from there. */
  aside(area: Box, x: number, y: number, side: number, up: number, down: number, walls: readonly Box[], out = { x, y }) {
    out.x = x; out.y = y; if (!walls.some((s) => x > s.l - side && x < s.r + side && y > s.t - down && y < s.b + up)) return out
    const p = this.find(area, side * 2, up + down, { x: x - side, y: y - up, gap: 0 }, walls); if (p) { out.x = p.x + side; out.y = p.y + up } return out
  }
  /** The largest part of an area that nothing covers which stays there; of two about as large the one nearer to the middle. shape: width by height of what shall fit in as large as possible. */
  free(area: Box, shape = 0): Box {
    const walls = this.held.filter((h) => h.stays && meet(h, area)), W = wide(area), H = tall(area), ls = [area.l, ...walls.map((s) => s.r)], rs = [area.r, ...walls.map((s) => s.l)], cx = (area.l + area.r) / 2, cy = (area.t + area.b) / 2; let best = area, most = -1; walls.sort((a, b) => a.t - b.t)
    for (const l of ls) for (const r of rs) {
      if (l < area.l || r > area.r || r - l < W * 0.12) continue; let y = area.t
      const see = (b: number) => { const w = r - l, h = b - y; if (h < H * 0.12) return; const fits = shape ? Math.min(w / shape, h) ** 2 * shape : w * h, k = fits * (1 - 0.3 * Math.hypot(((l + r) / 2 - cx) / W, ((y + b) / 2 - cy) / H)); if (k > most) { most = k; best = { l, t: y, r, b } } }
      for (const s of walls) if (s.l < r - 0.5 && s.r > l + 0.5) { see(Math.min(s.t, area.b)); y = Math.max(y, s.b) } see(area.b)
    } return best
  }
}
