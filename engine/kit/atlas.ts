// The map one opens: all that stands there from above, the places one has found, whom one plays with, where the game wants one to go, and a mark of one's own that g.guide leads to.
// It moves under mouse, fingers, keys and stick, for each part of a divided picture by itself, and the world waits only where it may.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { Entity } from '../core/entity'
import { check, fail, suggest, warn } from '../core/errors'
import { clamp, damp, toVec, type Place } from '../core/math'
import { PAD } from '../input/gamepad'
import { styles } from '../ui/mirror'
import { num, say, shown, sourceOf, t, texts } from '../ui/lines'
import type { Layer } from '../ui/nav'
import { esc } from '../ui/ui'
import { drawMap, type WorldMap } from '../world/map'
import { drawVeils } from '../world/veil/above'
import { hasPlan, inPlan } from './plan'

export interface MapPlaceOptions {
  /** So near, in metres, somebody has to come to find it. Default 40. */
  r?: number
  /** Its sign on the map, an icon: './geco find icon lighthouse'. Default: a small diamond. */
  icon?: string
  /** A line about it, shown when it is found and on the map. */
  text?: string
  /** It is on the map from the start. Default: only once somebody has been there. */
  known?: boolean
  /** #rrggbb. Default the accent colour. */
  color?: string
}
/** Something with a name on the map. */
export class MapPlace {
  readonly at = new Vector3(); /** @internal of the land, not of the game: nobody is told */ quiet = false; /** @internal found by walking into a zone (zone.ts), not by coming near */ entered = false
  constructor(/** @internal */ readonly g: Game, /** Its name, as the game wrote it. */ readonly name: string, readonly o: MapPlaceOptions) {}
  /** Has somebody been there? */ get found(): boolean { return !!this.o.known || foundOf(this.g).includes(this.name) }
  /** Takes it off the map. */ remove() { const l = kitOf(this.g).places, i = l.indexOf(this); if (i >= 0) l.splice(i, 1) }
}
export interface MapCall {
  /** Opens the map, on the part of the screen of whoever asked. The action 'map' does it too: controls: { map: true }. In a building of g.level it is the plan of the rooms one has seen. */
  (p?: Player): void
  /** Puts a place with a name on it, once somebody has been there: g.map.place('Old lighthouse', [900, -340], { r: 60, icon: 'lighthouse' }). g.on('found', (place) => …) hears of it. */
  place(name: string, at: Place | Entity, o?: MapPlaceOptions): MapPlace
  /** The places that the game has put on it: { name, at, found }. */ readonly places: readonly MapPlace[]
  /** Leads a player to a mark of their own, as a click on the map does; null takes it away. Only for looks: online every device knows its own. */
  mark(at: Place | null, p?: Player): void
  /** Where the player's own mark is. */ marked(p?: Player): Vector3 | undefined
}
declare module '../game' {
  interface Game {
    /**
     * Opens the map, and knows its places: g.map(), or controls: { map: true }. It shows the land, the streets or whatever else stands there from above, the way, a goal, and the places that have been found; a click, a tap or a button sets a mark that g.guide leads to.
     * g.map.place('Old lighthouse', [900, -340]) is there once somebody has been near. A picture of your own: g.worldMap = { image, area }.
     */
    map: MapCall
  }
}
/** What sights of a landscape are called on the map. */
const SIGHTS: Record<string, string> = texts({ /* a sight, its name on a map, max 18 */ giant_tree: 'Old tree', giant_autumn: 'Old tree', giant_cherry: 'Old cherry tree', baobab_lone: 'Lone baobab', stone_circle: 'Stone circle', ruin: 'Ruins', temple: 'Temple', arch: 'Stone arch', waterfall: 'Waterfall', cairn: 'Cairn', spires: 'Spires', kopje: 'Great rock', cabin_rocks: 'Crags', tree_circle: 'Ring of trees', shroom_ring: 'Ring of mushrooms', crystal_heart: 'Crystals', ice_crystals: 'Ice crystals', oasis: 'Oasis', graves: 'Graves', torii: 'Gate', camp: 'Camp', hut: 'Hut', farm: 'Farm', hay: 'Hay', cabin: 'Cabin', pier: 'Pier', tower: 'Old tower', obelisk: 'Standing stone', shipwreck: 'Shipwreck', bones: 'Great bones', windmill: 'Windmill' })

interface Kit { places: MapPlace[]; sights: number; open: Map<Player, Atlas> }
const kits = new WeakMap<Game, Kit>(), kitOf = (g: Game): Kit => { let k = kits.get(g); if (!k) kits.set(g, k = { places: [], sights: 0, open: new Map() }); return k }
/** The names of places that have been found: part of the round, so that a checkpoint keeps them. There is no list before the first one: a picture that asked would make it, and pictures come at other moments on every machine. */
const foundOf = (g: Game): readonly string[] => (g.state as any).$found ?? NONE, NONE: readonly string[] = []
/** The landscape's own sights belong to it wherever somebody can look at a map. */
function sights(g: Game, k: Kit) {
  const l = g.land?.landmarks; if (!l || k.sights === l.length || !g.inputs.index.has('map') && !g.land!.soil.wide) return
  for (; k.sights < l.length; k.sights++) { const m = l[k.sights], name = Object.hasOwn(SIGHTS, m.name) ? SIGHTS[m.name] : m.name, p = new MapPlace(g, `${name}|${Math.round(m.x)}|${Math.round(m.z)}`, { r: m.r + 45 }); p.at.set(m.x, g.groundAt(m.x, m.z), m.z); p.quiet = true; k.places.push(p) }
}
const title = (p: MapPlace) => p.quiet ? say(p.name.split('|')[0]) : shown(p.name)
/** Whose map it is: the way there and back is short, and nobody else's. */
const at = (p: Player) => p.entity?.place
const far = (m: number) => m < 995 ? t`${num(m < 100 ? Math.round(m) : Math.round(m / 10) * 10)} m` /* metres */ : t`${num(m / 1000, m < 9950 ? 1 : 0)} km` /* kilometres */

const CSS = `.ui-atlas{padding:0!important;overflow:hidden;color:#fff;background:#10151b;animation:ui-fade .18s both}.ui-atlas>*{animation:none!important}.ui-atlas.ui-out{animation:none;opacity:0;transition:opacity .16s}.ui-atlas>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;outline:none}.ui-atlas.ui-drag>canvas{cursor:grabbing}
.ui-atlas>header{position:absolute;left:calc(var(--g-left,0px) + 22u);top:calc(var(--g-top,0px) + 16u);pointer-events:none;text-shadow:0 1px 3px #000,0 0 14px rgba(0,0,0,.7)}.ui-atlas>header h2{margin:0!important;font-size:30t!important;line-height:1.1!important;color:#fff!important}.ui-atlas>header p{margin:2u 0 0;font:600 15t/1.2 var(--g-font);opacity:.92}
.ui-atlas>.ui-x{position:absolute;right:calc(var(--g-right,0px) + 16u);top:calc(var(--g-top,0px) + 14u);z-index:3;color:#fff;background:rgba(12,16,22,.72);width:max(44px,44u);height:max(44px,44u)}
.ui-atlas>aside{position:absolute;z-index:2;right:calc(var(--g-right,0px) + 16u);top:calc(var(--g-top,0px) + 70u);bottom:calc(var(--g-bottom,0px) + 58u);width:264u;pointer-events:none;display:flex;flex-direction:column;gap:10u;justify-content:flex-start}.ui-atlas>aside>div{pointer-events:auto;background:rgba(12,16,22,.74);border-radius:12u;padding:8u;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;min-height:0}.ui-atlas>aside>div:empty{display:none}
.ui-atlas aside button,.ui-atlas aside span{display:grid;grid-template-columns:24u 1fr auto;align-items:center;gap:9u;width:100%;min-height:max(var(--row,0px),36u);padding:3u 8u;margin:0;border:0;border-radius:8u;background:none;color:#fff;font:600 15t/1.15 var(--g-font);text-align:start;text-shadow:none;letter-spacing:0;text-transform:none}.ui-atlas aside button{cursor:pointer}.ui-atlas aside button small{font:600 13t/1 var(--g-font);opacity:.78;white-space:nowrap}.ui-atlas aside button.ui-on,.ui-atlas aside button:hover{background:rgba(255,255,255,.16)}.ui-atlas aside button.ui-sel{box-shadow:inset 0 0 0 2px var(--g-accent)}.ui-atlas aside span{min-height:25u;font-weight:500;font-size:14t;opacity:.95}.ui-atlas aside canvas{width:24u;height:24u;display:block}.ui-atlas aside em{color:inherit!important;font-style:normal;overflow:hidden;text-overflow:ellipsis}
.ui-atlas>nav{position:absolute;z-index:2;left:calc(var(--g-left,0px) + 18u);bottom:calc(var(--g-bottom,0px) + 48u);display:flex;flex-direction:column;gap:7u}.ui-atlas>nav button{width:max(44px,44u);height:max(44px,44u);border:0;border-radius:11u;background:rgba(12,16,22,.74);color:#fff;font:700 24t/1 var(--g-font);display:grid;place-items:center;cursor:pointer;padding:0}.ui-atlas>nav button:hover{background:rgba(40,50,62,.9)}
.ui-atlas:is([data-by=gamepad],[data-by=keyboard])>nav{display:none}.ui-atlas>.ui-hints{right:auto!important;left:50%!important;transform:translateX(-50%);bottom:calc(var(--g-bottom,0px) + 12u)!important;background:rgba(12,16,22,.74);border-radius:99u;padding:7u 16u;white-space:nowrap;text-shadow:none;color:#fff}
.ui-tall .ui-atlas>aside,.ui-atlas.ui-slim>aside{top:auto;left:calc(var(--g-left,0px) + 74u);right:calc(var(--g-right,0px) + 12u);width:auto;max-height:30%;bottom:calc(var(--g-bottom,0px) + 12u)}.ui-tall .ui-atlas>aside>.geco-legend,.ui-atlas.ui-slim>aside>.geco-legend{display:none}.ui-tall .ui-atlas>nav,.ui-atlas.ui-slim>nav{bottom:calc(var(--g-bottom,0px) + 12u);left:calc(var(--g-left,0px) + 12u)}
.ui-short .ui-atlas>aside{width:228u}.ui-short .ui-atlas>aside>.geco-legend{display:none}.ui-root[data-hand=touch] .ui-atlas aside{--row:40px}`.replace(/(\d+)([ut])\b/g, (_, n, k) => k === 'u' ? `calc(var(--u)*${n})` : `max(12px,calc(var(--u)*${n}))`)

/** Metres that a line under the map stands for. */
const nice = (m: number) => { const p = 10 ** Math.floor(Math.log10(m)), k = m / p; return (k >= 5 ? 5 : k >= 2 ? 2 : 1) * p }
type Mark = { x: number; z: number; name: string; note?: string; color: string; icon?: string; kind: 'place' | 'goal' | 'mine' | 'who' | 'thing'; place?: MapPlace }

/** One open map. */
class Atlas {
  private el = document.createElement('div'); private c = document.createElement('canvas'); private x = this.c.getContext('2d')!; private layer!: Layer; private go?: () => void; private under?: HTMLElement
  /** What lies in the middle, pixels of the page for a metre, and where both are going. */ private cx = 0; private cz = 0; private k = 1; private to = { x: 0, z: 0, k: 1 }; private least = 0.01; private most = 20
  private fingers = new Map<number, { x: number; y: number; x0: number; y0: number; t: number }>(); private spread = 0; /** Seconds for which Q or E is down. */ private holds = 0; private fling = { x: 0, z: 0 }; private over?: Mark; private marks: Mark[] = []; private turn = 0; private W = 1; private H = 1; /** The middle of what the list leaves free, in pixels of the page. */ private mx = 0; private my = 0; private wait = 0; private listed = ''; private stale = { move: true, zoom: true }; private font = 'sans-serif'
  constructor(readonly g: Game, readonly p: Player, private map: WorldMap, private last?: { k: number }) {
    const { ui } = g, S = ui.shell, { el, c } = this, part = g.render.rigs.length > 1; styles('geco-atlas', CSS); el.className = 'ui-screen ui-atlas'; el.dataset.layer = ''; el.append(c, S.button('', 'close', () => this.close(), 'ui-x')); const x = el.querySelector<HTMLElement>('.ui-x')!; x.dataset.f = 'back'; x.setAttribute('aria-label', S.word('back')); x.classList.remove('ui-btn')
    el.insertAdjacentHTML('beforeend', `<header><h2>${esc(S.word('map'))}</h2><p></p></header><aside><div class="geco-finds"></div><div class="geco-legend"></div></aside><nav></nav>`); const tools = el.querySelector('nav')!, tool = (sign: string, name: string, fn: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = sign; b.setAttribute('aria-label', name); b.addEventListener('click', (e) => { e.stopPropagation(); fn() }); tools.append(b) }
    tool('+', t`Closer` /* a button of the map: zoom in */, () => this.zoom(1.7)); tool('−', t`Further away` /* a button of the map: zoom out */, () => this.zoom(1 / 1.7)); tool(ui.icon('crosshair'), t`Where am I?` /* a button of the map */, () => this.home())
    this.under = ui.under(undefined, part ? p : undefined); ui.boxes.part(el, part ? p : undefined); this.under?.classList.add('ui-under'); ui.put(el); if (ui.waits({ player: p }) && !part) this.go = ui.hold(); this.hear()
    this.layer = ui.nav.open({ el, at: null, player: part ? p : undefined, eye: true, back: () => this.close(), press: (m, from, _p, again) => this.press(m, from.key, !!again), frame: (dt) => this.frame(dt), undo: () => this.gone(), hints: () => [['$move', t`Move`] /* the map */, ['$prev', ''], ['$next', t`Zoom` /* the map */], ['$ok', this.aimed()?.kind === 'mine' ? t`Take the mark away` /* one's own, from the map */ : t`Set a mark` /* on the map */], ['$undo', t`Next place` /* on the map */], ['$back', S.word('back')]] }, null)
    if (this.layer.at) { this.layer.at.classList.remove('ui-on'); this.layer.at = null } this.font = getComputedStyle(el).getPropertyValue('--g-font') || 'sans-serif'; this.size(); const me = at(p); this.gather(); this.list(); this.size(); const all = Math.min(this.mx * 2 / map.w, this.my * 2 / map.h); this.least = all * 0.9; this.most = Math.max(all * 4, Math.min(this.W, this.H) / 60)
    this.k = this.to.k = clamp(last?.k ?? Math.max(all * 1.12, Math.min(this.W, this.H) / 1500), this.least, this.most); this.cx = this.to.x = me?.x ?? map.x + map.w / 2; this.cz = this.to.z = me?.z ?? map.z + map.h / 2; this.keep(true); this.frame(0); S.hints(); ui.sound(g.assets.has('sfx', 'paper_slide') ? 'paper_slide' : 'ui_open', { volume: 0.4 })
  }
  close() { this.g.ui.nav.close(this.layer) }
  private gone() { this.under?.classList.remove('ui-under'); this.go?.(); this.el.classList.add('ui-out'); this.g.ui.later(0.16, () => this.el.remove()); kitOf(this.g).open.delete(this.p); (this.g as any)._atlasK = { k: this.to.k } }
  private size() { const { el, c } = this, dpr = Math.min(2, devicePixelRatio || 1), w = el.clientWidth || 1, h = el.clientHeight || 1; this.W = w; this.H = h; if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) } const slim = w < h * 1.1 || w < 480; el.classList.toggle('ui-slim', slim); this.mx = slim ? w / 2 : (w - el.querySelector('aside')!.offsetWidth) / 2; this.my = slim ? h * 0.44 : h / 2; return dpr }

  // ---- moving it ----
  private hear() {
    const { c } = this, at = (e: PointerEvent | WheelEvent): [number, number] => { const r = c.getBoundingClientRect(); return [e.clientX - r.left - this.mx, e.clientY - r.top - this.my] }
    c.addEventListener('pointerdown', (e) => { if (e.button > 0) { if (e.button === 2) this.close(); return } const [x, y] = at(e); try { c.setPointerCapture(e.pointerId) } catch { /* a script's finger */ } this.fingers.set(e.pointerId, { x, y, x0: x, y0: y, t: this.g.inputs.devices.when() }); this.spread = 0; this.fling.x = this.fling.z = 0; this.to.k = this.k; this.to.x = this.cx; this.to.z = this.cz })
    c.addEventListener('pointermove', (e) => {
      const [x, y] = at(e), f = this.fingers.get(e.pointerId); if (!f) { this.over = this.near(x, y, 20); c.style.cursor = this.over ? 'pointer' : ''; return } const dx = x - f.x, dy = y - f.y; f.x = x; f.y = y; const l = [...this.fingers.values()]
      if (l.length > 1) { const [a, b] = l, wide = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (this.spread) this.scale(wide / this.spread, mx, my, true); this.spread = wide; this.shift(dx / 2, dy / 2) } else if (this.el.classList.contains('ui-drag') || Math.hypot(x - f.x0, y - f.y0) > 6) { this.el.classList.add('ui-drag'); this.shift(dx, dy) }
    })
    const up = (e: PointerEvent) => { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); this.spread = 0; const drag = this.el.classList.contains('ui-drag'); if (!this.fingers.size) this.el.classList.remove('ui-drag'); if (e.type === 'pointerup' && !drag && Math.hypot(f.x - f.x0, f.y - f.y0) < 8 && this.g.inputs.devices.when() - f.t < 700) this.choose(f.x, f.y, e.pointerType === 'mouse' ? 18 : 28) }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', (e) => e.preventDefault()); c.addEventListener('click', (e) => e.stopPropagation())
    this.el.addEventListener('wheel', (e) => { if ((e.target as Element).closest('aside')) return; e.preventDefault(); const [x, y] = at(e); this.scale(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -240, 240) * 0.0024), x, y) }, { passive: false })
  }
  /** So many pixels of the page further. */
  private shift(dx: number, dy: number) { this.cx -= dx / this.k; this.cz -= dy / this.k; this.fling.x = damp(this.fling.x, -dx / this.k * 60, 18, 1 / 60); this.fling.z = damp(this.fling.z, -dy / this.k * 60, 18, 1 / 60); this.keep(true) }
  /** Larger, with what lies under a place of the screen staying there. */
  private scale(by: number, x = 0, y = 0, now = false) { const k = clamp(this.to.k * by, this.least, this.most), wx = this.to.x + x / this.to.k, wz = this.to.z + y / this.to.k; this.to.k = k; this.to.x = wx - x / k; this.to.z = wz - y / k; if (now) { this.k = k; this.cx = this.to.x; this.cz = this.to.z } this.keep() }
  private zoom(by: number) { this.fling.x = this.fling.z = 0; this.scale(by) }
  private home() { const q = at(this.p); if (q) this.fly(q.x, q.z) }
  private fly(x: number, z: number) { this.fling.x = this.fling.z = 0; this.to.x = x; this.to.z = z; this.to.k = Math.max(this.to.k, this.least * 1.6); this.keep() }
  /** The map does not leave the screen. */
  private keep(now = false) { const { map: m, to } = this; if (now) { to.x = this.cx; to.z = this.cz } const hold = (v: number, a: number, l: number, s: number) => { const e = Math.max(0, l / 2 - s / to.k * 0.5); return clamp(v, a + l / 2 - e, a + l / 2 + e) }; to.x = hold(to.x, m.x, m.w, this.mx); to.z = hold(to.z, m.z, m.h, this.my); if (now) { this.cx = to.x; this.cz = to.z } }

  // ---- what one presses ----
  private press(m: string, key: string | undefined, again: boolean): boolean {
    if (m === 'up' || m === 'down' || m === 'left' || m === 'right') return true // held keys and sticks move it smoothly, in frame()
    if (m === 'back' || m === 'start') return false
    if (!again && m === 'other' && key && this.g.inputs.actions.some((a) => a.name === 'map' && a.keys.includes(key))) { this.close(); return true }
    if (m === 'prev' || m === 'next') { this.zoom(m === 'next' ? 1.7 : 1 / 1.7); return true } if (again) return true
    if (m === 'ok') { this.choose(0, 0, 26); return true }
    if (m === 'other' && (!key || key === 'alt' || key === 'KeyX')) { const l = [undefined, ...this.marks.filter((q) => q.kind !== 'who' && q.kind !== 'thing')]; this.turn = (this.turn + 1) % l.length; const q = l[this.turn]; if (q) this.fly(q.x, q.z); else this.home(); this.g.ui.sound('ui_move') } return true
  }
  /** The mark under a place of the screen, counted from its middle. */
  private near(x: number, y: number, r: number): Mark | undefined { let best: Mark | undefined, d = r * r * this.g.ui.u ** 2; for (const m of this.marks) { const a = (m.x - this.cx) * this.k - x, b = (m.z - this.cz) * this.k - y, e = (a * a + b * b) * (m.kind === 'mine' ? 0.5 : 1); if (m.kind !== 'who' && e < d) { d = e; best = m } } return best }
  private aimed() { return this.near(0, 0, 26) }
  private choose(x: number, y: number, r: number) { const m = this.near(x, y, r), { g, p } = this; if (m?.kind === 'mine') { g.map.mark(null, p); g.ui.sound('ui_back') } else { const q: [number, number] = m ? [m.x, m.z] : [this.cx + x / this.k, this.cz + y / this.k], b = this.map; if (q[0] < b.x || q[1] < b.z || q[0] > b.x + b.w || q[1] > b.z + b.h) return; g.map.mark(q, p); g.ui.sound('ui_ok') } this.wait = 0; g.ui.shell.hints() }

  // ---- what one sees ----
  frame(dt: number) {
    const { g, p, to } = this, d = g.inputs.devices, seat = d.seat(p), { on } = d.keys, held = (...l: string[]) => l.some((c) => on.down(c)) ? 1 : 0; let x = 0, z = 0, zoom = 0; dt = Math.min(dt, 0.1)
    if (seat.keys || !this.layer.player) { const l = seat.keys !== 'right' && this.layer.player !== undefined || !this.layer.player, r = seat.keys !== 'left' || !this.layer.player; x += (l ? held('KeyD') - held('KeyA') : 0) + (r ? held('ArrowRight') - held('ArrowLeft') : 0); z += (l ? held('KeyS') - held('KeyW') : 0) + (r ? held('ArrowDown') - held('ArrowUp') : 0); zoom += held('Equal', 'NumpadAdd') - held('Minus', 'NumpadSubtract'); const e = l ? held('KeyE') - held('KeyQ') : 0; this.holds = e ? this.holds + dt : 0; if (this.holds > 0.3) zoom += e /* a tap is one step, press() has made it */ }
    for (const q of seat.pads) { x += q.left.x + q.v[PAD.right] - q.v[PAD.left]; z += -q.left.y + q.v[PAD.down] - q.v[PAD.up]; zoom += q.v[PAD.rt] - q.v[PAD.lt] + q.right.y }
    // What was held in the game when the map was opened counts once it has been let go: the throttle of a plane does not zoom, and the stick beside it moves the map.
    if (Math.hypot(x, z) < 0.12) this.stale.move = false; if (Math.abs(zoom) < 0.12) this.stale.zoom = false; const { move, zoom: still } = this.stale; this.pan(move ? 0 : x, move ? 0 : z, still ? 0 : zoom, dt)
    const by = g.ui.nav.hand; if (this.el.dataset.by !== by) this.el.dataset.by = by
    if (!this.fingers.size) { const f = this.fling; if (Math.hypot(f.x, f.z) * this.k > 8) { to.x += f.x * dt; to.z += f.z * dt; const s = Math.exp(-5 * dt); f.x *= s; f.z *= s; this.keep() } const s = 1 - Math.exp(-13 * dt), k = this.k; this.k *= (to.k / this.k) ** s; const u = Math.abs(to.k / k - 1) < 1e-4 ? s : (1 / k - 1 / this.k) / (1 / k - 1 / to.k); this.cx += (to.x - this.cx) * u; this.cz += (to.z - this.cz) * u }
    this.map = g.worldMap ?? this.map; this.gather(); this.draw(this.size()); if ((this.wait -= dt) <= 0) { this.wait = 0.25; this.list() }
  }
  private pan(x: number, z: number, zoom: number, dt: number) { const l = Math.hypot(x, z); if (l > 0.12) { const s = Math.min(1, l) / l * 620 * this.g.ui.u / this.to.k * dt; this.fling.x = this.fling.z = 0; this.to.x += x * s; this.to.z += z * s; this.keep() } if (Math.abs(zoom) > 0.12) this.scale(Math.exp(clamp(zoom, -1, 1) * 1.6 * dt)) }
  private gather() {
    const { g, p, marks } = this, C = g.ui.current; marks.length = 0; for (const q of kitOf(g).places) if (q.found) marks.push({ x: q.at.x, z: q.at.z, name: title(q), note: q.o.text && shown(q.o.text), color: q.o.color ?? (q.quiet ? '#e9e2d0' : C.accent), icon: q.o.icon, kind: 'place', place: q })
    const icons = g.hud.minimapIcons ?? (p.hud as any)?.minimapIcons, me = at(p); if (icons) for (const b of icons.list) for (const e of g.all(b.tag)) if (e !== p.entity && e._ob.visible && (b.edge || me && Math.hypot(e.pos.x - me.x, e.pos.z - me.z) < icons.range * 1.2)) { const q = e.place; marks.push({ x: q.x, z: q.z, name: '', color: b.color, icon: b.icon, kind: 'thing' }) }
    const lead = g.guide.of(p), goal = lead?.at(p), q = goal instanceof Entity ? goal.place : goal; if (q) marks.push({ x: q.x, z: q.z, name: lead!.o.label ? shown(lead!.o.label) : t`Goal` /* on a map: where one is meant to go */, color: lead!.o.color ?? C.accent, icon: lead!.o.icon ?? 'flag', kind: 'goal' })
    const own = g.map.marked(p); if (own) marks.push({ x: own.x, z: own.z, name: t`Your mark` /* on a map: set by the player */, color: '#ff5fa2', kind: 'mine' }); for (const o of g.players) if (o !== p && o.entity?.alive) { const q = o.entity.place; marks.push({ x: q.x, z: q.z, name: shown(o.name), color: o.color, kind: 'who' }) }
  }
  private draw(dpr: number) {
    const { x, W, H, k, cx, cz, map: m, g, p } = this, u = g.ui.u * (+(this.el.dataset.k ?? 1) || 1), { mx, my } = this, X = (v: number) => (v - cx) * k + mx, Y = (v: number) => (v - cz) * k + my; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = m.rim ?? '#141a21'; x.fillRect(0, 0, this.c.width, this.c.height)
    x.save(); x.translate(mx * dpr, my * dpr); x.beginPath(); x.rect((m.x - cx) * k * dpr, (m.z - cz) * k * dpr, m.w * k * dpr, m.h * k * dpr); x.clip(); x.imageSmoothingQuality = 'high'; { const wide = Math.max(mx, W - mx) / k, high = Math.max(my, H - my) / k; drawMap(x, m, cx, cz, k * dpr, Math.max(wide, high), [wide, high]) } if (g._veils.length) drawVeils(x, g, cx, cz, k * dpr, p.entity?.place.y); x.restore(); x.setTransform(dpr, 0, 0, dpr, 0, 0)
    // Its edge, and lines at round distances.
    const step = nice(Math.max(140, W / 6) / k), a = X(m.x), b = Y(m.z), e = X(m.x + m.w), f = Y(m.z + m.h); x.beginPath(); for (let v = Math.ceil(m.x / step) * step; v < m.x + m.w; v += step) { x.moveTo(X(v), Math.max(0, b)); x.lineTo(X(v), Math.min(H, f)) } for (let v = Math.ceil(m.z / step) * step; v < m.z + m.h; v += step) { x.moveTo(Math.max(0, a), Y(v)); x.lineTo(Math.min(W, e), Y(v)) } x.strokeStyle = 'rgba(255,255,255,.09)'; x.lineWidth = 1; x.stroke(); if (!m.rim) { x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 2; x.strokeRect(a, b, e - a, f - b) }
    // The way that the guide shows on the ground, and one's own mark.
    const way = g.guide.shown(p)?.way(p) ?? []; x.lineJoin = x.lineCap = 'round'; if (way.length > 1) { x.beginPath(); way.forEach((q, i) => i ? x.lineTo(X(q.x), Y(q.z)) : x.moveTo(X(q.x), Y(q.z))); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 7 * u; x.stroke(); x.strokeStyle = g.map.marked(p) ? '#ff5fa2' : '#fff'; x.lineWidth = 3.6 * u; x.stroke() } const me = at(p), own = g.map.marked(p); if (me && own && way.length < 2) { x.beginPath(); x.moveTo(X(me.x), Y(me.z)); x.lineTo(X(own.x), Y(own.z)); x.setLineDash([7 * u, 7 * u]); x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 4.5 * u; x.stroke(); x.strokeStyle = '#ff5fa2'; x.lineWidth = 2.2 * u; x.stroke(); x.setLineDash([]) }
    // The line that says how far is far keeps its place, and names keep off it.
    const long = nice(150 * u / k), l = long * k, low = this.el.classList.contains('ui-slim') || g.ui.tall, sx = (low ? 16 : 24) * u, sy = low ? 106 * u : H - 22 * u; const lit = this.g.ui.nav.hand === 'touch' ? undefined : this.g.ui.nav.hand === 'mouse' ? this.over && this.near((this.over.x - cx) * k, (this.over.z - cz) * k, 4) : this.aimed(), names: { l: number; t: number; r: number; b: number }[] = [{ l: 0, r: sx + l + 70 * u, t: sy - 16 * u, b: sy + 8 * u }]; for (const o of this.marks) if (o.kind !== 'who') { const s = o.kind === 'thing' ? 9 : 13; sign(x, g, o, X(o.x), Y(o.z), s * u * (o === lit ? 1.25 : 1)); names.push({ l: X(o.x) - s * u, r: X(o.x) + s * u, t: Y(o.z) - s * u * (o.kind === 'mine' ? 2 : 1), b: Y(o.z) + s * u * 0.8 }) }
    for (const o of this.marks) if (o.kind === 'who') dot(x, X(o.x), Y(o.z), 6.5 * u, o.color); if (me) arrow(x, X(me.x), Y(me.z), 13 * u, p.entity!.yaw, g.players.filter((q) => q.local && !q.bot).length > 1 ? p.color : '#fff')
    // Names: the lit one first, and none on top of another.
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = t.rtl ? 'rtl' : 'ltr'; for (const o of [...this.marks].sort((a, b) => +(b === lit) - +(a === lit) || RANK[a.kind] - RANK[b.kind])) {
      if (!o.name || o.kind === 'mine' && o !== lit) continue; const s = Math.max(12, (o.kind === 'place' && o.place!.quiet ? 13.5 : 15.5) * u); x.font = `700 ${s}px ${this.font}`; const w = x.measureText(o.name).width / 2 + 3, px = X(o.x); if (px < -w || px > W + w) continue
      for (const y of [Y(o.z) + 13 * u + s * 0.75, Y(o.z) - 14 * u - s * 0.75]) { if (y < -s || y > H + s || o !== lit && names.some((q) => px - w < q.r && px + w > q.l && y - s * 0.55 < q.b && y + s * 0.55 > q.t)) continue; names.push({ l: px - w, r: px + w, t: y - s * 0.6, b: y + s * 0.6 }); x.lineWidth = s * 0.28; x.strokeStyle = 'rgba(8,12,16,.82)'; x.strokeText(o.name, px, y); x.fillStyle = o === lit ? '#fff' : o.kind === 'place' && o.place!.quiet ? '#f0ead9' : '#fff'; x.fillText(o.name, px, y); if (o === lit && o.note) { x.font = `600 ${s * 0.86}px ${this.font}`; x.lineWidth = s * 0.24; x.strokeText(o.note, px, y + s * 1.15, W * 0.8); x.fillText(o.note, px, y + s * 1.15, W * 0.8) } break }
    }
    if (/gamepad|keyboard/.test(g.ui.nav.hand)) { x.strokeStyle = 'rgba(0,0,0,.6)'; for (const [w, c] of [[4.4, 'rgba(0,0,0,.55)'], [2, '#fff']] as const) { x.lineWidth = w * u; x.strokeStyle = c; x.beginPath(); for (const [q, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(mx + q * 9 * u, my + r * 9 * u); x.lineTo(mx + q * 19 * u, my + r * 19 * u) } x.stroke() } }
    x.lineCap = 'butt'; for (const [w, c] of [[5, 'rgba(0,0,0,.6)'], [2.2, '#fff']] as const) { x.lineWidth = w * u; x.strokeStyle = c; x.beginPath(); x.moveTo(sx, sy - 5 * u); x.lineTo(sx, sy); x.lineTo(sx + l, sy); x.lineTo(sx + l, sy - 5 * u); x.stroke() } x.textAlign = 'left'; x.font = `700 ${Math.max(12, 14 * u)}px ${this.font}`; x.lineWidth = 4 * u; x.strokeStyle = 'rgba(8,12,16,.8)'; const label = far(long); x.strokeText(label, sx + l + 9 * u, sy - 3 * u); x.fillStyle = '#fff'; x.fillText(label, sx + l + 9 * u, sy - 3 * u)
  }
  /** What has been found, with how far it is; and what the signs mean. */
  private list() {
    const { g, p, el } = this, me = at(p), all = kitOf(g).places.filter((q) => !q.quiet), have = all.filter((q) => q.found).length, own = g.map.marked(p), rows = this.marks.filter((m) => m.kind === 'goal' || m.kind === 'mine' || m.kind === 'place' && !m.place!.quiet).filter((m, _, l) => m.kind === 'place' || !l.some((q) => q.kind === 'place' && Math.hypot(q.x - m.x, q.z - m.z) < 2) /* a mark on a place is that place */).sort((a, b) => RANK[a.kind] - RANK[b.kind]).map((m) => ({ m, d: me ? far(Math.hypot(m.x - me.x, m.z - me.z)) : '' })), count = el.querySelector('header p')!, sum = all.length ? t`${have} of ${all.length} places found` /* on the map */ : ''; if (count.textContent !== sum) count.textContent = sum
    const paint = (into: HTMLElement, m: Mark) => { const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 48; if (m.kind === 'who') arrow(x, 24, 24, 17, Math.PI, m.color); else sign(x, g, m, 24, m.kind === 'mine' ? 44 : 24, 20); into.prepend(c) }, now = rows.map((r) => `${r.m.name} ${r.m.color} ${r.m.icon} ${own && own.x === r.m.x && own.z === r.m.z}`).join('|'); const list = el.querySelector<HTMLElement>('.geco-finds')!, key = el.querySelector<HTMLElement>('.geco-legend')!
    if (now !== this.listed) { this.listed = now; list.textContent = key.textContent = ''; for (const { m } of rows) { const b = document.createElement('button'); b.type = 'button'; b.dataset.f = ''; b.innerHTML = `<em>${esc(m.name)}</em><small></small>`; b.classList.toggle('ui-sel', !!own && own.x === m.x && own.z === m.z); paint(b, m); b.addEventListener('pick', () => { this.fly(m.x, m.z); if (m.kind === 'place') { g.map.mark([m.x, m.z], p); this.wait = 0 } }); list.append(b) }
      const say = (name: string, m: Partial<Mark>) => { const s = document.createElement('span'); s.innerHTML = `<em>${esc(name)}</em>`; paint(s, { x: 0, z: 0, name, color: '#fff', kind: 'thing', ...m } as Mark); key.append(s) }; say(t`You` /* on a map, max 14 */, { kind: 'who', color: g.players.filter((q) => q.local && !q.bot).length > 1 ? p.color : '#fff' }); if (this.marks.some((m) => m.place?.quiet)) say(t`Sight` /* on a map: something worth seeing, max 14 */, { kind: 'place', color: '#e9e2d0' }); say(t`Your mark` /* on a map: set by the player */, { kind: 'mine', color: '#ff5fa2' }) }
    list.querySelectorAll('small').forEach((s, i) => { if (s.textContent !== rows[i]?.d) s.textContent = rows[i]?.d ?? '' })
  }
}
const RANK = { mine: 0, goal: 1, place: 2, who: 3, thing: 4 }
const paths = new Map<string, { p: Path2D; w: number }>()
/** A sign on the map: an icon in a round field, a diamond, or the pin of one's own mark, which stands with its foot on the place. */
function sign(x: CanvasRenderingContext2D, g: Game, m: Mark, a: number, b: number, s: number) {
  x.lineJoin = 'round'; if (m.kind === 'mine') { x.beginPath(); x.moveTo(a, b); x.bezierCurveTo(a - s * 0.3, b - s * 0.7, a - s * 0.85, b - s * 0.95, a - s * 0.85, b - s * 1.45); x.arc(a, b - s * 1.45, s * 0.85, Math.PI, 0); x.bezierCurveTo(a + s * 0.85, b - s * 0.95, a + s * 0.3, b - s * 0.7, a, b); x.fillStyle = m.color; x.fill(); x.lineWidth = Math.max(1.5, s * 0.16); x.strokeStyle = 'rgba(8,12,16,.85)'; x.stroke(); x.beginPath(); x.arc(a, b - s * 1.45, s * 0.34, 0, 7); x.fillStyle = '#fff'; x.fill(); return }
  if (!m.icon) { const r = m.kind === 'thing' ? s * 0.5 : s * 0.62; x.beginPath(); if (m.kind === 'thing') x.arc(a, b, r, 0, 7); else { x.moveTo(a, b - r); x.lineTo(a + r, b); x.lineTo(a, b + r); x.lineTo(a - r, b); x.closePath() } x.fillStyle = m.color; x.fill(); x.lineWidth = Math.max(1.4, s * 0.17); x.strokeStyle = 'rgba(8,12,16,.85)'; x.stroke(); return }
  let p = paths.get(m.icon); if (!p) { const svg = g.ui.icon(m.icon), d = / d="([^"]+)"/.exec(svg)?.[1] ?? ''; paths.set(m.icon, p = { p: new Path2D(d), w: +(/viewBox="0 0 (\d+)/.exec(svg)?.[1] ?? 512) }) } x.beginPath(); x.arc(a, b, s, 0, 7); x.fillStyle = 'rgba(12,16,22,.86)'; x.fill(); x.lineWidth = Math.max(1.5, s * 0.14); x.strokeStyle = m.color; x.stroke(); const z = s * 1.24 / p.w; x.save(); x.translate(a - s * 0.62, b - s * 0.62); x.scale(z, z); x.fillStyle = m.color; x.fill(p.p); x.restore()
}
function dot(x: CanvasRenderingContext2D, a: number, b: number, r: number, color: string) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = color; x.fill(); x.lineWidth = r * 0.35; x.strokeStyle = '#fff'; x.stroke(); x.lineWidth = r * 0.2; x.strokeStyle = 'rgba(8,12,16,.8)'; x.beginPath(); x.arc(a, b, r * 1.25, 0, 7); x.stroke() }
function arrow(x: CanvasRenderingContext2D, a: number, b: number, s: number, yaw: number, color: string) { x.save(); x.translate(a, b); x.rotate(Math.PI - yaw); x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.7, s * 0.74); x.lineTo(0, s * 0.36); x.lineTo(-s * 0.7, s * 0.74); x.closePath(); x.fillStyle = color; x.fill(); x.lineWidth = Math.max(1.6, s * 0.15); x.lineJoin = 'round'; x.strokeStyle = 'rgba(8,12,16,.9)'; x.stroke(); x.restore() }

export const atlasPlugin: Plugin = {
  name: 'atlas', order: 61, // after the papers, which know the plans of buildings
  install(g) {
    const who = (p: Player | undefined, where: string) => { const q = p ?? g.player; if (!q?.input) fail(`${where}: that is no player.`, 'Leave it out for the player at this device, or pass one of g.players.'); return q }
    const open = (p?: Player) => {
      const q = who(p, 'g.map()'), K = kitOf(g); if (g.demo || K.open.has(q)) return; const map = hasPlan(g) && inPlan(g, q) ? undefined : g.worldMap; if (!map) return g._plan()
      sights(g, K); K.open.set(q, new Atlas(g, q, map, (g as any)._atlasK))
    }
    g.map = Object.defineProperties(open, {
      place: { value: (name: string, to: Place | Entity, o: MapPlaceOptions = {}) => {
        check(o, 'MapPlaceOptions', 'g.map.place'); if (typeof name !== 'string' || !name) fail('g.map.place() needs a name first.', "Example: g.map.place('Old lighthouse', [900, -340], { r: 60 }).")
        const K = kitOf(g), key = sourceOf(name); if (K.places.some((x) => x.name === key)) fail(`g.map.place('${key}'): there is a place of that name already.`, 'Names are how the game remembers what has been found: give each its own.'); if (o.r !== undefined && !(o.r > 0)) fail(`g.map.place('${key}'): r is ${o.r}.`, 'Give metres above 0: so near one has to come to find it.')
        if (o.icon && !g.ui.has(o.icon)) warn(`g.map.place('${key}'): there is no icon called "${o.icon}".`, suggest(o.icon, g.tool.catalog?.icon ?? []) || `Search with: ./geco find icon ${o.icon.replace(/_/g, ' ')}`); const p = new MapPlace(g, key, o); p.at.copy(to instanceof Entity ? to.place : toVec(to, p.at, (x, z) => g.groundAt(x, z), 'g.map.place()')); const far = g.land?.rim.far; if (far && Math.max(Math.abs(p.at.x), Math.abs(p.at.z)) > far) warn(`g.map.place('${key}'): [${p.at.x.toFixed(0)}, ${p.at.z.toFixed(0)}] lies beyond the end of the land, where nobody gets to: it is ${g.land!.size} m wide, so its border is ${g.land!.size / 2} m from the middle.`, 'Put it nearer, or make the land larger: g.world({ size: 8000 }).'); K.places.push(p); return p
      } },
      places: { get: () => kitOf(g).places.filter((q) => !q.quiet) }, mark: { value: (to: Place | null, p?: Player) => g.guide.mark(to === null ? null : toVec(to, new Vector3(), (x, z) => g.groundAt(x, z), 'g.map.mark()'), who(p, 'g.map.mark()')) }, marked: { value: (p?: Player) => g.guide.marked(who(p, 'g.map.marked()')) },
    }) as MapCall
  },
  sceneStart(g) { kits.delete(g); (g as any)._atlasK = undefined },
  tick(g) {
    if (g.demo) return; const K = kitOf(g); if (g.inputs.index.has('map')) { for (const p of g.players) p.input._own = true; for (const p of g.players) if (p.local && !p.bot && p.input.pressed('map') && !p.input._asked.has('map') /* a map of the game's own */) g.map(p); for (const p of g.players) p.input._own = false }
    if (g.clock.tick % 12 !== 5) return; sights(g, K); for (const q of K.places) if (!q.found && !q.entered) for (const p of g.players) { const e = p.entity; if (!e || p.bot) continue; const w = e.place, x = w.x - q.at.x, y = (w.y - q.at.y) * 0.5, z = w.z - q.at.z, r = q.o.r ?? 40; if (x * x + y * y + z * z < r * r) { find(g, K, q, p); break } }
  },
}
/** @internal Somebody has walked into it. */ export const foundAt = (g: Game, q: MapPlace, p: Player) => find(g, kitOf(g), q, p)
function find(g: Game, K: Kit, q: MapPlace, p: Player) {
  ((g.state as any).$found ??= []).push(q.name); if (q.quiet) return; const all = K.places.filter((x) => !x.quiet), n = all.filter((x) => x.found).length
  void g.hud.banner(title(q), q.o.text ? shown(q.o.text) : all.length > 1 ? t`Discovered: ${n} of ${all.length}` /* a place on the map; below its name */ : t`Discovered` /* a place on the map; below its name */); g.music?.stinger?.('discovery'); g.emit('found', q, p)
}
