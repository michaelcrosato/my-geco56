// Choosing on a board: the thing under each player's pointer, and a ring of choices around it that hides neither the thing, its reach nor the display.
import { CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RingGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import type { Player } from '../input/input'
import type { Layer } from '../ui/nav'
import type { Shot } from '../ui/studio'
import { Entity } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import { clamp, damp, toColor, toVec, type Place, type Tint } from '../core/math'
import { iconSvg } from '../ui/icons'
import { around as frameOf, RANK, type Box } from '../ui/room'
import { Sculpture } from '../render/sculpt'
import { styles } from '../ui/mirror'
import { num, shown as inWords, t as text } from '../ui/lines'
import { esc } from '../ui/ui'

export interface PickerOptions {
  /** What can be chosen: a tag, a list, or a function that gives the list. */ from: string | Entity[] | (() => Entity[])
  /** Runs when one is chosen by click, tap, confirm button or key, with the player who did. */ pick: (e: any, player: Player) => void
  /** Runs when a press lands on nothing. */ miss?: (at: Vector3, player: Player) => void
  /** Runs when the highlighted one changes. */ hover?: (e: any | undefined, player: Player) => void
  /** Ring colour. Default white; with several players each has their own. */ color?: Tint
  /** Ring radius in metres. Default from the thing's size. */ r?: number
  /** Metres it reaches, shown as a circle while it is highlighted: (tower) => tower.data.range. */ reach?: (e: any) => number | undefined
  /** Action that chooses with a controller or keyboard. Default 'confirm'. */ action?: string
}
export interface WheelItem {
  id: string
  /** Short name, under its picture. */ label?: string
  /** Heading of its card. Default: the label. */ title?: string
  /** Icon name. */ icon?: string
  /** Shows a turning model instead of the icon: a library name, a g.model, or a function that gives a three.js object. */ model?: string | Sculpture | (() => any)
  /** Shown as a price. With money set, what costs more is greyed and says how much is missing. */ cost?: number | string
  /** One line of what it does, shown while it is highlighted. */ text?: string
  /** Two or three numbers, shown as a small table: what it is now, and what it would become: [{ label: 'Reach', now: '4.6 m', next: '5.1 m' }]. worse: true shows the new one in red. */ facts?: { label: string; now: string | number; next?: string | number; worse?: boolean }[]
  /** Greyed out: cannot be chosen. A text says why. */ off?: boolean | string
  /** Has to be held for a moment, or pressed twice: for selling and pulling down. */ hold?: boolean
  /** Metres it would reach: drawn on the ground while it is highlighted. */ reach?: number
  /** Shows the model on the spot while it is highlighted. Default: when it has a model and is no hold. */ ghost?: boolean
  color?: string
}
export interface WheelOptions {
  /** Shown until something is highlighted. */ title?: string
  /** Its numbers, under the title. */ facts?: WheelItem['facts']
  /** What the player owns: () => g.state.gold. Prices are compared with it, also while the ring is open. */ money?: () => number
  /** Icon beside prices. Default 'coin'. */ coin?: string
  /** Who chooses. Default: whoever picked last. */ player?: Player
  /** Metres the thing reaches now. */ reach?: number
  /** Runs when another choice is lit, with its id; with null when none is any more. */ lit?: (id: string | null) => void
}
declare module '../game' {
  interface Game {
    /** Lets the players choose things in the world with mouse, touch, controller or keys. Highlights the one under each player's pointer. */ picker(o: PickerOptions): Picker
    /** A ring of choices around a thing or place, for building and upgrading; on upright phones a slim strip at the thumb. Gives the chosen id, or null. */ wheel(at: Entity | Place, items: WheelItem[], o?: WheelOptions): Promise<string | null>
    /** @internal for the pilot */ _pickers: { list: () => Entity[]; choose: (p: Player, e: Entity) => void }[]
  }
}
export interface Picker { /** The highlighted one, of whoever moved last. */ hovered?: Entity; /** Stops it. */ stop(): void; enabled: boolean }

/** Who has a ring open. Rules may ask: it opens and closes on the same step on every machine. */
const busy = new Map<Player, object>()
export const choosing = (p: Player) => busy.has(p)
/** Somebody aims at a place on a board (kit/ability): no ring opens and nothing else is picked until they have let go. */
export const engage = (p: Player, by: object, on = true) => { if (on) busy.set(p, by); else if (busy.get(p) === by) { busy.delete(p); quiet.set(p, p.g.clock.tick + 2) } }
let last: Player | undefined; const quiet = new Map<Player, number>()
/** A new scene: nobody has a ring open, whatever became of the last one. */
export const resetChoosing = () => { busy.clear(); quiet.clear(); last = undefined }
/** Whoever picked last is asked by the next ring. */
export const noteChooser = (p: Player) => { last = p }
const people = (g: Game) => g.players.filter((p) => !p.bot), _v = new Vector3(), _w = new Vector3()
/** Players who are looked after on this screen, in one shared view. */
const here = (g: Game, p: Player) => p.local && !p.bot

// ---- marks on the ground ----
let glow: CanvasTexture | undefined
const disc = () => { if (glow) return glow; const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d')!; x.beginPath(); x.arc(512, 512, 505, 0, 7); x.fillStyle = 'rgba(255,255,255,.045)'; x.fill(); for (const [w, k] of [[8, 'rgba(10,20,40,.5)'], [4, '#fff']] as const) { x.lineWidth = w; x.strokeStyle = k; x.stroke() } glow = new CanvasTexture(c); glow.anisotropy = 8; return glow }
/** A circle on the ground that shows how far something reaches. It grows out of the middle. */
export class Reach {
  readonly mesh: Mesh; private to = 0; private now = 0; private mat: MeshBasicMaterial
  constructor(readonly g: Game, color: Tint = '#ffffff') { this.mat = new MeshBasicMaterial({ map: disc(), color: toColor(color), transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0.85 }); this.mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.mat); this.mesh.name = 'reach'; this.mesh.renderOrder = 3; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noRoof = true; g.scene.add(this.mesh) }
  /** Shows it, or hides it without a radius. */
  show(at?: Vector3, r?: number, color?: Tint) { this.to = at && r ? r : 0; if (at && r) { this.mesh.position.copy(at); this.mesh.position.y += 0.12; if (!this.mesh.visible) this.now = r * 0.7 } if (color !== undefined) this.mat.color.copy(toColor(color)) }
  frame(dt: number) { this.now = damp(this.now, this.to, this.to ? 16 : 24, dt); this.mesh.visible = this.now > 0.15; this.mesh.scale.setScalar(Math.max(0.01, this.now)); this.mat.opacity = 0.85 * clamp(this.now / Math.max(0.5, this.to || 2)) }
  remove() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose() }
}
/** A thin picture of a model that stands where the real one would. */
function ghostOf(model: Object3D): Object3D {
  const out = new Object3D(), root = model.clone(true); out.add(root)
  root.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; if (/_lod[1-9]$/.test(m.name)) { m.visible = false; return } const a: any = Array.isArray(m.material) ? m.material[0] : m.material; m.material = new MeshStandardMaterial({ vertexColors: !!m.geometry.attributes.color, map: a.map ?? null, color: m.geometry.attributes.color ? '#ffffff' : a.color ?? '#ffffff', roughness: 0.7, transparent: true, opacity: 0.72, emissive: '#5fb4ff', emissiveIntensity: 0.14 }); m.castShadow = false; m.renderOrder = 6 }); return out
}
const objectOf = (g: Game, m: NonNullable<WheelItem['model']>): (() => Object3D) => m instanceof Sculpture ? () => m.copy() : typeof m === 'function' ? () => { const o = m(); return o?.object ?? o } : () => { const r = g.assets.model(m, 'g.wheel model').root.clone(true); return r }

// ---- the ring ----
const CSS = `/*world*/.geco-wheel{position:absolute;inset:0;z-index:30;pointer-events:none;font-family:var(--g-font,system-ui);color:var(--g-ink,#fff);--k:calc(var(--g-u,1)*1px)}
.geco-wheel>button{position:absolute;left:0;top:0;width:var(--b);height:var(--b);margin:calc(var(--b)/-2) 0 0 calc(var(--b)/-2);padding:0;border:0;border-radius:50%;background:none;color:inherit;font:inherit;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:none}
.geco-wheel>button>div{position:absolute;inset:0;border-radius:50%;background:var(--g-paper,#1c2430);box-shadow:0 0 0 calc(3*var(--k)) var(--g-line,#fff8),0 calc(5*var(--k)) calc(14*var(--k)) #0007;display:grid;place-items:center;overflow:hidden;transition:transform .16s cubic-bezier(.3,1.7,.5,1),box-shadow .14s;animation:geco-bead .28s cubic-bezier(.3,1.6,.5,1) both;animation-delay:var(--d,0s)}
@keyframes geco-bead{from{transform:scale(.2);opacity:0}}
.geco-wheel>button svg{width:56%;height:56%;display:block}.geco-wheel>button canvas,.geco-wheel>button img{width:100%;height:100%;display:block;border-radius:50%}
.geco-wheel>button.ui-on{z-index:2}.geco-wheel>button.ui-on>div{transform:scale(1.16);box-shadow:0 0 0 calc(4*var(--k)) var(--g-accent,#ffd34d),0 calc(8*var(--k)) calc(20*var(--k)) #0008}
.geco-wheel>button.ui-off>div>*{filter:grayscale(.9) brightness(.8);opacity:.55}
.geco-wheel i{position:absolute;left:50%;bottom:calc(-9*var(--k));transform:translateX(-50%);display:flex;align-items:center;gap:calc(3*var(--k));font:800 max(13px,calc(15*var(--k)))/1 var(--g-font,system-ui);font-style:normal;white-space:nowrap;background:#1a1f29;color:#fff;border-radius:99px;padding:calc(3.5*var(--k)) calc(9*var(--k));box-shadow:0 calc(2*var(--k)) calc(5*var(--k)) #0006;text-shadow:none}
.geco-wheel i svg{width:1em!important;height:1em!important;color:#ffcf3f}.geco-wheel .ui-off i{color:#ff9d8f}
.geco-wheel u{position:absolute;left:calc(-3*var(--k));top:calc(-3*var(--k));min-width:calc(20*var(--k));height:calc(20*var(--k));display:grid;place-items:center;text-decoration:none;font:800 max(11px,calc(12*var(--k)))/1 var(--g-font,system-ui);border-radius:calc(6*var(--k));background:#f5f6f8;color:#20242c;box-shadow:0 calc(2*var(--k)) 0 #a9afba}
.geco-wheel>button>em{position:absolute;left:50%;top:calc(100% + 11*var(--k));transform:translateX(-50%);max-width:var(--w,120px);overflow:hidden;text-overflow:ellipsis;font:700 max(13px,calc(14*var(--k)))/1.15 var(--g-font,system-ui);font-style:normal;white-space:nowrap;color:#fff;padding:0 3px;text-shadow:0 1px 2px #000,0 0 3px #000,0 0 5px #000c}.geco-wheel>button.ui-on>em{max-width:none;z-index:3}.geco-wheel.ui-tray>button>em{color:var(--g-ink,#fff);text-shadow:none;font-size:calc(max(.84,min(1,9/var(--n,1)))*max(13px,14*var(--k)))}.geco-wheel.ui-tray>button.ui-on>div{transform:scale(1.06)}.geco-wheel>button.ui-off>em{opacity:.7}/*page*/
.geco-wheel p dl{display:grid;grid-template-columns:1fr auto;gap:calc(2*var(--k)) calc(16*var(--k));margin:calc(5*var(--k)) 0 0;font-weight:600}.geco-wheel p dt{opacity:.8;white-space:nowrap}.geco-wheel p dd{margin:0;text-align:right;font-weight:800;white-space:nowrap}.geco-wheel p dd span{opacity:.6;font-weight:600}.geco-wheel p dd mark{background:none;color:var(--g-good,#7fe07a);font-weight:800}.geco-wheel p dd mark.ui-less{color:var(--g-bad,#ff6a5a)}
.geco-wheel s{position:absolute;inset:calc(-4*var(--k));border-radius:50%;background:conic-gradient(var(--g-bad,#ff5a4a) calc(var(--h,0)*360deg),transparent 0);-webkit-mask:radial-gradient(closest-side,transparent 84%,#000 85%);mask:radial-gradient(closest-side,transparent 84%,#000 85%);pointer-events:none}
/*world*/.geco-wheel p{position:absolute;left:0;top:0;margin:0;width:max-content;max-width:min(calc(290*var(--k)),88vw);background:var(--g-paper,#1c2430);color:var(--g-ink,#fff);border-radius:calc(12*var(--k));padding:calc(9*var(--k)) calc(14*var(--k));font:600 max(13px,calc(15*var(--k)))/1.3 var(--g-font,system-ui);text-shadow:none;box-shadow:0 calc(5*var(--k)) calc(16*var(--k)) #0006;opacity:0;transition:opacity .12s}/*page*/
.geco-wheel p.ui-in{opacity:1}.geco-wheel p q{quotes:none;margin-left:.6em;white-space:nowrap;opacity:.9}.geco-wheel p q svg{width:.95em!important;height:.95em!important;vertical-align:-.12em;margin-right:.18em;color:#e0a010}.geco-wheel p b{display:block;font-size:1.15em;font-weight:800}.geco-wheel p em{display:block;font-style:normal;color:var(--g-bad,#ff6a5a);font-weight:700}
/*world*/.geco-wheel .geco-bar{position:absolute;left:0;top:0;border-radius:calc(20*var(--k));background:var(--g-paper,#1c2430);box-shadow:0 calc(5*var(--k)) calc(18*var(--k)) #0006}`
/** Numbers side by side: now, and what they become. */
const table = (l: NonNullable<WheelItem['facts']>) => { const dl = document.createElement('dl'); for (const f of l) { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = inWords(f.label); if (f.next !== undefined) { const a = document.createElement('span'), b = document.createElement('mark'); a.textContent = `${f.now} ${text.rtl ? '←' : '→'} `; b.textContent = String(f.next); if (f.worse) b.className = 'ui-less'; d.append(a, b) } else d.textContent = String(f.now); dl.append(t, d) } return dl }
interface Bead { it: WheelItem; el: HTMLButtonElement; shot?: Shot; held: number; armed: number; why: string }
const hits = (a: Box, b: Box) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t))

function openWheel(g: Game, at: Entity | Place, items: WheelItem[], o: WheelOptions, p: Player, done: (id: string | null) => void): () => void {
  const ui = g.ui, el = document.createElement('div'), n = items.length, spot = toVec(at as Place, new Vector3(), (x, z) => g.groundAt(x, z)).clone(), own = at instanceof Entity ? at.data.radius ?? (at as any).radius ?? 0.8 : 0.8, coin = o.coin ?? 'coin'; el.className = 'geco-wheel'
  styles('geco-wheel', CSS)
  const bar = document.createElement('div'), tip = document.createElement('p'); bar.className = 'geco-bar'; bar.hidden = true; el.append(bar)
  let closed = false, cur = -1, holding = -1, ghost: Object3D | undefined, strip = false; const kind = () => g.inputs.devices.kind(p), reach = new Reach(g, items.length ? '#ffffff' : undefined), was = new Reach(g, '#ffffff'), bads: (() => void)[] = []
  const why = (it: WheelItem) => { if (it.off) return typeof it.off === 'string' ? it.off : text`Not now`; if (o.money && typeof it.cost === 'number') { const short = it.cost - o.money(); if (short > 0) return text.n(Math.ceil(short), { one: '{count} more needed', other: '{count} more needed' }) /* coins */ } return '' }
  const beads: Bead[] = items.map((it, k) => {
    const b = document.createElement('button'), face = document.createElement('div'); b.dataset.f = ''; b.type = 'button'; b.setAttribute('aria-label', inWords(it.title ?? it.label ?? it.id)); b.style.setProperty('--d', k * 0.025 + 's'); b.append(face); const bead: Bead = { it, el: b, held: 0, armed: -9, why: '' }
    if (it.model) bead.shot = ui.studio.show(face, typeof it.model === 'string' ? it.model : objectOf(g, it.model)); else face.innerHTML = it.icon ? iconSvg(g, it.icon, '56%') : `<b>${esc(inWords(it.label ?? '?')[0])}</b>`
    if (it.color && !it.model) face.style.color = it.color; if (it.cost !== undefined) { const c = document.createElement('i'); c.innerHTML = `${typeof it.cost === 'number' ? iconSvg(g, coin) : ''}<span></span>`; c.querySelector('span')!.textContent = typeof it.cost === 'number' ? num(it.cost) : it.cost; b.append(c) }
    { const label = inWords(it.label ?? ''); if (label && label.length < 18) { const e = document.createElement('em'); e.textContent = label; e.style.setProperty('--n', String(label.length)); b.append(e) } }
    if (n < 10 && kind() === 'keyboard' && !ui.touch) { const u = document.createElement('u'); u.textContent = String(k + 1) /* a key */; b.append(u) } if (it.hold) b.append(document.createElement('s'))
    b.addEventListener('light', () => on(k)); b.addEventListener('pick', () => go(k)); b.addEventListener('pointerdown', () => { if (it.hold && !why(it)) { on(k); holding = k } }); el.append(b); return bead })
  el.append(tip); ui.el.append(el)
  const on = (k: number) => {
    if (k === cur) return; cur = k; if (o.lit) guard('g.wheel lit', () => o.lit!(items[k]?.id ?? null)); beads.forEach((b, i) => { b.el.classList.toggle('ui-on', i === k); if (b.shot) b.shot.spin = i === k }); if (ghost) { ghost.removeFromParent(); ghost = undefined } const it = items[k]
    reach.show(it?.reach ? spot : undefined, it?.reach, it?.color ?? '#ffffff'); if (it?.model && it.ghost !== false && !it.hold && !(it.ghost === undefined && it.off)) ghost = guard('g.wheel model', () => { const x = ghostOf(objectOf(g, it.model!)()); x.position.copy(spot); x.position.y += at instanceof Entity ? at.data.top ?? 0 : 0; g.scene.add(x); return x }) ?? undefined; write()
  }
  const write = () => { const b = beads[cur]; tip.textContent = ''; if (b) { const t = document.createElement('b'); t.textContent = inWords(b.it.title ?? b.it.label ?? b.it.id); if (b.it.cost !== undefined) { const c = document.createElement('q'); c.innerHTML = typeof b.it.cost === 'number' ? iconSvg(g, coin) : ''; c.append(typeof b.it.cost === 'number' ? num(b.it.cost) : b.it.cost); t.append(c) } tip.append(t); if (b.it.text) tip.append(inWords(b.it.text)); if (b.it.facts?.length) tip.append(table(b.it.facts)); if (b.why) { const e = document.createElement('em'); e.textContent = inWords(b.why); tip.append(e) } else if (b.it.hold) { const e = document.createElement('em'); e.textContent = text`Hold to confirm` /* the button that is lit */; tip.append(e) } } else if (o.title) { const t = document.createElement('b'); t.textContent = inWords(o.title); tip.append(t); if (o.facts?.length) tip.append(table(o.facts)) } tip.classList.toggle('ui-in', !!tip.childNodes.length) }
  const end = (id: string | null) => { if (closed) return; closed = true; if (o.lit) guard('g.wheel lit', () => o.lit!(null)); ui.room.hold(el, 0); ui.nav.close(layer); for (const b of beads) b.shot?.stop(); for (const f of bads) f(); el.remove(); ghost?.removeFromParent(); reach.remove(); was.remove(); done(id) }
  const go = (k: number) => {
    const b = beads[k], late = ui.nav.hand === 'touch'; if (closed) return; if (b.why) { ui.nav.refuse(b.el); return }
    if (b.it.hold) { if (b.held >= 1) return; if (now - b.armed < 2.6 && now - b.armed > 0.25) { end(b.it.id); return } b.armed = now; tip.querySelector('em')!.textContent = late || kind() === 'keyboard' ? text`Hold, or press again` /* to confirm */ : text`Press again to confirm`; return }
    // A finger cannot hover: its first touch shows, the second chooses.
    if (late && b.armed < 0) { for (const x of beads) x.armed = -9; b.armed = now; return } end(b.it.id)
  }
  let now = 0
  const layer: Layer = ui.nav.open({ el, at: null, player: g.players.length > 1 ? p : undefined, light: true, picks: true, eye: true, back: () => end(null), press: (m) => {
    const w = m === 'up' ? [0, -1] : m === 'down' ? [0, 1] : m === 'left' ? [-1, 0] : m === 'right' ? [1, 0] : null; if (!w || strip) return false
    // In a ring the stick points at a choice.
    let best = -1, top = 0.2; const c = beads[cur] && spots[cur]; beads.forEach((_, k) => { if (k === cur) return; const s = spots[k], dx = s[0] - (c ? c[0] : mid[0]), dy = s[1] - (c ? c[1] : mid[1]), l = Math.hypot(dx, dy) || 1, dot = (dx * w[0] + dy * w[1]) / l - l * 0.0012; if (dot > top) { top = dot; best = k } }); if (best >= 0) ui.nav.focus(beads[best].el); return true
  } }, null)
  layer.at?.classList.remove('ui-on'); layer.at = null; on(-1)
  const listen = (n: string, f: (e: any) => void) => { addEventListener(n, f, true); bads.push(() => removeEventListener(n, f, true)) }, mine = () => p === g.inputs.devices.mousePlayer || g.players.length < 2
  listen('keydown', (e: KeyboardEvent) => { const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (d && mine() && +d[1] <= n) { e.preventDefault(); e.stopPropagation(); if (e.repeat) return; const k = +d[1] - 1; ui.nav.focus(beads[k].el); if (items[k].hold) holding = k; ui.nav.use('keyboard'); go(k) } else if (/Enter|Space/.test(e.code) && cur >= 0 && items[cur].hold && !beads[cur].why) holding = cur; else if (mine() && !e.repeat && !/Enter|Space|Escape|Tab|Arrow|Shift/.test(e.code) && g.inputs.actions.some((a) => a.keys.includes(e.code))) { const does = g.sieges?.length && g.inputs.actions.find((a) => a.keys.includes(e.code) && /^(speed|skip)$/.test(a.name)); if (does) { e.preventDefault(); e.stopPropagation(); g.net.send(does.name === 'skip' ? 'siege_call' : 'siege_speed'); return } end(null); g.inputs.devices.keys.on.pulse(e.code) } /* a key of the game closes the ring and does its work */ })
  listen('keyup', () => { holding = -1 }); listen('pointerup', () => { holding = -1 }); listen('pointercancel', () => { holding = -1 })
  // A press beside the ring closes it and does what it would have done without: a button of the display, a touch button, the next plot.
  listen('pointerdown', (e: PointerEvent) => {
    const t = e.target as Element; if (t.closest?.('.geco-wheel,.ui-screen') || !(p === g.inputs.devices.mousePlayer || p === g.inputs.devices.touchPlayer)) return; const x = e.clientX, y = e.clientY, r = g.root.getBoundingClientRect(), a = x - r.left, b = y - r.top, button = t.closest?.('[data-f],.ui-pause,button') || (g.inputs.touchRects() ?? []).some((q) => a > q.x && a < q.x + q.w && b > q.y && b < q.y + q.h)
    end(null); if (!button) again(g, p, x, y)
  })

  const spots: [number, number][] = items.map(() => [0, 0]), mid = [0, 0]; let u = ui.u, size = 0
  /** Where the display and the buttons are. Messages make way for the ring, not the ring for them. */
  const taken = (): Box[] => ui.room.near({ l: 0, t: 0, r: g.render.width, b: g.render.height }, RANK.part, el).map((b) => ({ l: b.l - 6, t: b.t - 6, r: b.r + 6, b: b.b + 6 }))
  let walls = taken(), age = 0, sum = ''
  const project = (x: number, y: number, z: number) => { const s = g.render.toScreen(_w.set(x, y, z), p.view); return [s.x, s.y] }
  const place = () => {
    const W = g.render.width, H = g.render.height, c = project(spot.x, spot.y + 0.3, spot.z), around = (r: number): Box => { const a = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => project(spot.x + Math.cos(i * 0.785) * r, spot.y, spot.z + Math.sin(i * 0.785) * r)); return { l: Math.min(...a.map((q) => q[0])), r: Math.max(...a.map((q) => q[0])), t: Math.min(...a.map((q) => q[1])), b: Math.max(...a.map((q) => q[1])) } }
    if (++age % 20 === 0) walls = taken(); const key = `${W}/${H}/${Math.round(c[0])}/${Math.round(c[1])}/${walls.length}`; if (key === sum && age % 20) return; sum = key; u = ui.u; mid[0] = c[0]; mid[1] = c[1]
    const lot = around(own), touch = ui.touch, tall = W < H * 0.92, edge = 10 * u; size = Math.max(touch ? 46 : 0, Math.min(62, Math.min(W, H) * 0.115) * Math.max(1, u * 0.95)); let B = size, gap = B * (items.some((i) => i.label) ? 1.34 : 1.2); const small = touch && Math.min(W, H) < 520 && n > 2 /* a ring would crowd a phone: a tray at its edge */
    // About a thumb between the plot and the beads; wider only where the edge or the display leaves too little of the circle.
    const cx = c[0], cy = (lot.t + lot.b) / 2, N = 120, flat = items.some((i) => i.label) ? 0.84 : 1 /* a bead with a name is taller than wide: those above each other stand further apart */, even0 = gap * n / (Math.PI * (1 + flat)), tight = Math.max((lot.r - lot.l) / 2, (lot.b - lot.t) / 2) + B * 0.5 + 16 * u; let rx = 0, ry = 0, ok: boolean[] = []
    const free = (x: number, y: number) => x > edge + B * 0.55 && x < W - edge - B * 0.55 && y > edge + B * 0.55 && y < H - edge - B * 0.95 && !walls.some((w) => x + B * 0.55 > w.l && x - B * 0.55 < w.r && y + B * 0.95 > w.t && y - B * 0.55 < w.b)
    const pt = (a: number): [number, number] => [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; strip = true
    if (!small) for (const wider of [1, 1.12, 1.26, 1.42, 1.6, 1.8, 2.05]) { if (!strip) break; rx = ry = Math.max(tight, even0) * wider; if (rx > Math.min(W, H) * 0.47) break; strip = false; ok = []; // the longest free stretch of the circle around the reach
      for (let i = 0; i < N; i++) ok.push(free(...pt(i / N * Math.PI * 2 - Math.PI / 2))); const run = (from: number, to: number) => { let l = 0, q = pt(from / N * Math.PI * 2 - Math.PI / 2); for (let i = from + 1; i <= to; i++) { const r = pt(i / N * Math.PI * 2 - Math.PI / 2); l += Math.hypot(r[0] - q[0], (r[1] - q[1]) * flat); q = r } return l }
      const all = ok.every(Boolean); let bf = 0, bt = 0, score = -1; if (all) { bf = -N / 2; bt = N / 2; score = run(bf, bt) } else for (let i = 0; i < N; i++) { if (!ok[i] || ok[(i + N - 1) % N]) continue; let j = i; while (ok[(j + 1) % N] && j - i < N) j++; const l = run(i, j); if (l > score) { score = l; bf = i; bt = j } }
      const need = gap * (n - (all && n > 2 ? 0 : 1)), room = all ? score : Math.min(score, run(0, N) - gap) /* the ends of a long stretch must not meet */; if (room < need) strip = true
      else { // beads lie side by side, in the middle of that stretch or at the top of the whole circle
        const even = all && score < gap * n * 1.6 ? score / n : Math.min(gap * 1.12, room / Math.max(1, n - (all ? 0 : 1))), total = even * (n - 1); let skip = Math.max(0, (score - total) / 2), l = 0, k = 0, q = pt(bf / N * Math.PI * 2 - Math.PI / 2); if (all && even * n >= score - 1) skip = 0; if (skip <= 0) spots[k++] = q
        for (let i = bf * 4 + 1; i <= bt * 4 && k < n; i++) { const r = pt(i / 4 / N * Math.PI * 2 - Math.PI / 2); l += Math.hypot(r[0] - q[0], (r[1] - q[1]) * flat); q = r; while (k < n && l >= skip + even * k) spots[k++] = r } while (k < n) spots[k++] = q
      }
    }
    const tw = tip.offsetWidth || 200 * u, th = tip.offsetHeight || 50 * u
    el.classList.toggle('ui-tray', strip); if (strip) { // a tray where it covers least: at the thumb if it can be, in two rows where names would not fit in one
      const wideOf = (k: number) => (W - 2 * edge - 12) / k, rows = wideOf(n) < 60 * Math.max(1, u * 0.9) && n > 4 ? 2 : 1, per = Math.ceil(n / rows); B = Math.min(B, wideOf(per) - 8, rows > 1 ? 54 * u : 99); size = B; const step = Math.min(B * 1.62, wideOf(per)), tallOne = B + 32 * u, long = step * per + 10 * u, deep = tallOne * rows + 8 * u, inset = tall ? 14 * u : 6 * u, lean = c[1] > H * 0.62 && !tall
      el.style.setProperty('--w', `${step + 10}px`); const fit = (x: number) => clamp(x, long / 2 + edge, W - long / 2 - edge), box = (x: number, y: number): Box => ({ l: x - long / 2, r: x + long / 2, t: y, b: y + deep }), low = H - inset - deep, cost = (b: Box) => hits(b, lot) * 40 + walls.reduce((s, w) => s + hits(b, w) * 30, 0)
      let best = box(fit(W / 2), low), least = Infinity; for (let y = low; y > edge; y -= 18 * u) for (const x of [W / 2, c[0], 0, W]) { const q = box(fit(x), y), v = cost(q) + (low - y) * (lean ? 1 : 3) * 4 + Math.abs(fit(x) - W / 2) * 0.5; if (v < least) { least = v; best = q } }
      for (let i = 0; i < n; i++) { const r = Math.floor(i / per), here = r === rows - 1 ? n - r * per : per; spots[i] = [(best.l + best.r) / 2 + (i % per - (here - 1) / 2) * step, best.t + 7 * u + B / 2 + r * tallOne] }
      bar.hidden = false; bar.style.cssText = `transform:translate(${best.l}px,${best.t}px);width:${long}px;height:${deep}px`; const X = clamp((spots[Math.max(0, cur)]?.[0] ?? c[0]) - tw / 2, edge, W - tw - edge), over = best.t - th - 8 * u > 8 * u, up: Box = { l: X, r: X + tw, t: best.t - th - 8 * u, b: best.t - 8 * u }
      // The words stand above the tray, or beside the plot if they would hide it.
      const away = over && hits(up, lot) > 0 ? c[0] > W / 2 ? Math.max(edge, lot.l - tw - 10 * u) : Math.min(W - tw - edge, lot.r + 10 * u) : X; tip.style.transform = `translate(${away}px,${over ? up.t : best.b + 8 * u}px)`
    } else {
      bar.hidden = true; const xs = spots.map((q) => q[0]), ys = spots.map((q) => q[1]), l = Math.min(...xs, lot.l) - B * 0.68, r = Math.max(...xs, lot.r) + B * 0.68, t = Math.min(...ys, lot.t) - B * 0.68, b = Math.max(...ys, lot.b) + B * 1.02, midY = clamp(cy - th / 2, edge, H - th - edge), midX = clamp(cx - tw / 2, edge, W - tw - edge)
      const bad = (x: number, y: number) => { const q = { l: x, t: y, r: x + tw, b: y + th }; return (tw * th - hits(q, { l: edge, t: edge, r: W - edge, b: H - edge })) * 20 + spots.reduce((q0, v) => q0 + hits(q, { l: v[0] - B * 0.55, t: v[1] - B * 0.55, r: v[0] + B * 0.55, b: v[1] + B * 0.75 }), 0) * 3 + walls.reduce((q0, w) => q0 + hits(q, w), 0) * 2 + hits(q, lot) * 3 }
      let best: [number, number] = [r, midY], low = Infinity; for (const [k, q] of ([[r, midY], [l - tw, midY], [midX, t - th], [midX, b]] as [number, number][]).entries()) { const v = bad(...q) + k * 0.5; if (v < low - 0.4) { low = v; best = q } } tip.style.transform = `translate(${clamp(best[0], edge, W - tw - edge)}px,${clamp(best[1], edge, H - th - edge)}px)`
    }
    el.style.setProperty('--b', B.toFixed(1) + 'px'); beads.forEach((b, i) => { b.el.style.transform = `translate(${spots[i][0].toFixed(1)}px,${spots[i][1].toFixed(1)}px)` }); ui.room.hold(el, RANK.part, [frameOf([...spots.map(([x, y]) => ({ l: x - B * 0.6, t: y - B * 0.6, r: x + B * 0.6, b: y + B * 0.8 })), ui.boxOf(tip)])])
  }
  const frame = (dt: number) => {
    if (g.over) { end(null); return }
    now += dt; if (o.reach) was.show(spot, o.reach, items[cur]?.reach && items[cur].reach !== o.reach ? '#b9c4d4' : '#ffffff'); was.frame(dt); reach.frame(dt); let fresh = false
    beads.forEach((b, i) => { const w = why(b.it); if (w !== b.why || !b.el.dataset.k) { b.el.dataset.k = '1'; b.why = w; b.el.classList.toggle('ui-off', !!w); if (i === cur) fresh = true } if (b.it.hold) { if (holding === i) { b.held += dt / 0.65; if (b.held >= 1) { ui.sound('ui_ok'); end(b.it.id) } } else b.held = Math.max(0, b.held - dt * 5); b.el.querySelector<HTMLElement>('s')?.style.setProperty('--h', b.held.toFixed(3)) } }); if (closed) return; if (fresh) write()
    if (ghost) { ghost.rotation.y = Math.sin(now * 1.6) * 0.12; ghost.scale.setScalar(damp(ghost.userData.s ?? 0.6, 1, 14, dt)); ghost.userData.s = ghost.scale.x } sum = cur === shown ? sum : ''; shown = cur; place()
  }; let shown = -2
  bads.push(g.frame(frame)); write(); place(); if (kind() === 'gamepad') { const first = beads.find((b) => !why(b.it)) ?? beads[0]; ui.nav.focus(first.el, true) }
  g.onEnd(() => end(null)); return () => end(null)
}

/** A short press beside an open ring closes it, and also counts for whatever lies there. */
function again(g: Game, p: Player, x: number, y: number) {
  let up = false, bad = false; const done = (e: PointerEvent) => { up = true; bad = Math.hypot(e.clientX - x, e.clientY - y) > 14 }; addEventListener('pointerup', done, { capture: true, once: true }); let tries = 0
  const look = () => { if (++tries > 40 || bad || g.over) { removeEventListener('pointerup', done, true); return } if (!up || busy.has(p)) { g.ui.later(0.03, look); return } const s = g.inputs.devices.seat(p); s.point.tap((x - s.rect.x) / s.rect.w, (y - s.rect.y) / s.rect.h) }; g.ui.later(0.05, look)
}

export function installChoose(g: Game) {
  g._pickers = []
  resetChoosing()
  g.wheel = async (at, items, o = {}) => {
    if (!Array.isArray(items) || !items.length) fail('g.wheel() needs a list of choices.', "Example: await g.wheel(pad, [{ id: 'archer', icon: 'bow', cost: 50 }, …]).")
    for (const it of items) check(it, 'WheelItem', 'g.wheel item'); check(o, 'WheelOptions', 'g.wheel'); const p = o.player ?? last ?? g.player; if (g.demo || p.bot || busy.has(p)) return null
    const mine = {}; busy.set(p, mine); try { return await g.net.choose<string | null>(p, (done) => openWheel(g, at, items, o, p, done)) ?? null } finally { if (busy.get(p) === mine) { busy.delete(p); quiet.set(p, g.clock.tick + 2) } }
  }
  g.picker = (o) => {
    check(o, 'PickerOptions', 'g.picker'); interface Cursor { at?: Entity; stick: number; keys: boolean; ring: Mesh; mat: MeshBasicMaterial; reach?: Reach }
    const cursors = new Map<Player, Cursor>(), act = o.action ?? 'confirm', list = () => (typeof o.from === 'string' ? g.all(o.from) : typeof o.from === 'function' ? o.from() : o.from).filter((e) => e.alive && e.visible), P: Picker = { stop() { off(); draw(); for (const c of cursors.values()) { c.ring.removeFromParent(); c.reach?.remove() } }, enabled: true }
    const of = (p: Player) => { let c = cursors.get(p); if (!c) { const color = people(g).length > 1 ? p.color : o.color ?? '#ffffff', mat = new MeshBasicMaterial({ color: toColor(color), transparent: true, opacity: here(g, p) ? 0.95 : 0.5, depthTest: false, fog: false, toneMapped: false }), ring = new Mesh(new RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2), mat); Object.assign(ring, { visible: false, rests: true, renderOrder: 4 }); ring.userData.noCollide = true; g.scene.add(ring); cursors.set(p, c = { stick: 0, keys: false, ring, mat }); if (o.reach) c.reach = new Reach(g, color) } return c }
    const set = (p: Player, c: Cursor, e?: Entity) => { if (e === c.at) return; c.at = e; P.hovered = e; o.hover?.(e, p); if (e && here(g, p)) g.sfx?.('ui_move', { volume: 0.25 }) }, room = (e: Entity) => o.r ?? e.data.radius ?? (e as any).radius ?? 0.9
    const choose = (p: Player, e: Entity) => { if (here(g, p)) g.sfx?.('ui_ok', { volume: 0.6 }); last = p; o.pick(e, p) }
    for (const a of [act, 'cancel']) if (g.inputs.index.has(a) && g.inputs.usesPointer) g.inputs.button(a, { show: false }) // a finger taps the thing itself
    const off = g.update((dt) => {
      if (g.demo) return; for (const p of people(g)) {
        const c = of(p), i = p.input, q = i.pointer; if (c.at && (!c.at.alive || !c.at.visible)) set(p, c); if (!P.enabled || g.over || busy.has(p)) continue
        // Looking for what lies under a pointer that rests need not happen on every step.
        const l = Math.hypot(i.move.x, i.move.y), act0 = g.inputs.index.has(act) && i.pressed(act); if (!(q.tap || q.pressed || act0 || l > 0.05 || c.stick > 0 || (g.clock.tick + p.index) % 4 === 0)) continue
        const all = list(), near = (at: Vector3, extra: number) => { let best: Entity | undefined, bd = Infinity; for (const e of all) { const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z) - room(e); if (d < extra && d < bd) { bd = d; best = e } } return best }
        if (q.active && (Math.abs(q.dragX) + Math.abs(q.dragY) > 0.002 || q.pressed)) c.keys = false
        if (q.active && !c.keys) { set(p, c, q.over && all.includes(q.over) ? q.over : near(q.ground, p.device === 'touch' ? 0.9 : 0.45)); if (q.tap) { if (c.at) choose(p, c.at); else o.miss?.(q.ground.clone(), p); if (p.device === 'touch' && !busy.has(p)) set(p, c) } }
        // Stick or arrows: on to the next thing in that direction, as this player's camera sees it.
        c.stick -= dt; if (l < 0.3) c.stick = 0; else if (l > 0.5 && c.stick <= 0) {
          c.keys = true; c.stick = 0.24; const from = c.at?.pos ?? _v.copy(q.ground), dir = i.dir; let best: Entity | undefined, bs = Infinity; if (!c.at) best = near(from, 1e9); else for (const e of all) { if (e === c.at) continue; const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz) || 1, dot = (dx * dir.x + dz * dir.z) / d / (Math.hypot(dir.x, dir.z) || 1); if (dot < 0.45) continue; const s = d * (2.2 - dot); if (s < bs) { bs = s; best = e } } if (best) set(p, c, best) }
        if (act0 && c.at && (quiet.get(p) ?? 0) <= g.clock.tick) choose(p, c.at)
      }
    })
    g._pickers.push({ list, choose }); const draw = g.frame((dt) => { for (const [p, c] of cursors) { const e = c.at, show = !!e && P.enabled && !g.over; c.ring.visible = show; const far = show && !busy.has(p) && here(g, p) ? o.reach?.(e) : undefined; c.reach?.show(far ? e!.pos : undefined, far); c.reach?.frame(dt); if (!show) continue; const r = room(e!) * 1.12 * (1 + Math.sin(g.time * 6) * 0.03); c.ring.position.copy(e!._ob.position); c.ring.position.y += 0.14; c.ring.scale.setScalar(damp(c.ring.scale.x || r, r, 18, dt)) } }); return P
  }
}
