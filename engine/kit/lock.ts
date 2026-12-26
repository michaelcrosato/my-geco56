// Keeping one's eyes on somebody: the action 'lock' takes the one before him, a flick of the right stick or the mouse goes on to the next on that side, and whoever is out of sight for a while is let go.
// Heroes of every kind can do it. A sign shows whom, and small arrows that there are others beside him.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import type { Hud } from '../ui/hud'
import { angleTo, clamp, yawOf } from '../core/math'
import { styles } from '../ui/mirror'
import { Character } from '../char/character'

/** What somebody's eyes remember: it hangs on the body, so that it can be played ahead of the world. */
interface Eyes { /** Radians the view was thrown aside lately. */ flick: number; /** Thrown once: it has to come to rest before it counts again. */ spent: boolean; /** Seconds without seeing him. */ blind: number }
/** Whoever can keep his eyes on somebody. */
type Watcher = Entity & { target?: Entity; _eyes?: Eyes; eyes?: Vector3; radius?: number }
/** Metres within which somebody is found, and from where on he is let go; seconds he may be out of sight. */
const FAR = 22, GONE = 26, BLIND = 2.2
/** Radians in a few steps that are a flick, and how little is rest. */
const FLICK = 0.2, REST = 0.05
const _a = new Vector3(), _b = new Vector3()
const mid = (e: Entity, out: Vector3) => out.copy(e.parent ? e.place : e.pos).setY((e.parent ? e.place.y : e.pos.y) + ((e as { height?: number }).height ?? 1) * 0.6)
/** Can he see him, from where his eyes are? */
const sees = (g: Game, w: Watcher, e: Entity) => g.physics.clear(w.eyes ?? mid(w, _a), mid(e, _b), [w, e])
/** Everybody he could keep his eyes on. */
const all = (g: Game, w: Watcher) => g.entities.filter((e) => e !== w && e.alive && e.maxHp > 0 && !e.is('nolock') && (e.is('enemy') || !!w.team && !!e.team && e.team !== 'neutral' && e.team !== w.team || !e.team && !w.team && !e.is('player') && e.actor) && !(w.team && e.team === w.team) && !(e.is('player') && !w.team) && w.dist(e) < FAR)
/** The one before him: near, and where he looks. Whoever he sees comes before whoever stands behind a wall. */
export function before(g: Game, w: Watcher, yaw: number, but?: Entity): Entity | undefined {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), list = all(g, w).filter((e) => e !== but).map((e) => { const d = w.dirTo(e); return { e, s: w.dist(e) * (1.6 - d.x * fx - d.z * fz) } }).sort((a, b) => a.s - b.s).slice(0, 5); return list.find(({ e }) => sees(g, w, e))?.e
}
/** The next one on a side: 1 to the right, -1 to the left. */
export function beside(g: Game, w: Watcher, side: number): Entity | undefined {
  const t = w.target; if (!t) return; const from = yawOf(t.pos.x - w.pos.x, t.pos.z - w.pos.z); let best: Entity | undefined, most = 2.2
  for (const e of all(g, w)) { if (e === t) continue; const a = -angleTo(from, yawOf(e.pos.x - w.pos.x, e.pos.z - w.pos.z)) * side; if (a < 0.02) continue; const s = a + w.dist(e) * 0.03; if (s < most && sees(g, w, e)) { most = s; best = e } } return best
}
/** One step of the eyes of somebody who is played. */
export function locks(g: Game, p: Player, w: Watcher, dt: number) {
  const i = p.input, has = (a: string) => g.inputs.index.has(a), T = w._eyes ??= { flick: 0, spent: false, blind: 0 }, was = w.target, to = (e?: Entity) => { w.target = e; T.blind = 0; p.camera.lock(e) }
  if (has('lock') && i.pressed('lock')) to(w.target ? undefined : before(g, w, i.yaw)); const t = w.target; T.flick = T.flick * 0.8 + i.look.x; if (Math.abs(T.flick) < REST) T.spent = false
  if (t) {
    if (!t.alive || w.dist(t) > GONE || t.maxHp <= 0) to(t.alive ? undefined : before(g, w, i.yaw, t))
    else {
      const side = Math.abs(T.flick) > FLICK && !T.spent ? Math.sign(T.flick) : has('lock') && has('next') && i.pressed('next') ? 1 : has('lock') && has('prev') && i.pressed('prev') ? -1 : 0; if (side) { T.spent = true; const e = beside(g, w, side); if (e) to(e) }
      if (g.clock.tick % 6 === 0 && w.target === t) T.blind = sees(g, w, t) ? 0 : T.blind + 6 * dt; if (T.blind > BLIND) to(undefined)
    }
  } if (w.target !== was) { if (p.local && !p.bot && !g._alone) g.ui?.sound(w.target ? 'ui_move' : 'ui_back'); w.emit('lock', w.target) }
}

const CSS = /* css */`/*world*/
.geco-lock { translate: -50% -50%; width: 3em; height: 3em; font-size: calc(var(--u)*10); color: #fff }
.geco-lock > i { position: absolute; inset: 0; border-radius: 50%; border: .17em solid #fff; box-shadow: 0 0 0 .1em rgba(8,11,18,.55),inset 0 0 0 .1em rgba(8,11,18,.55); animation: geco-lock .2s cubic-bezier(.2,1.4,.4,1) }
.geco-lock > u { position: absolute; left: 50%; top: 50%; width: .8em; height: .8em; margin: -.4em; border-radius: 50%; background: var(--g-hot,#ffc34d); box-shadow: 0 0 0 .12em rgba(8,11,18,.6) }
.geco-lock > b { position: absolute; top: 50%; translate: 0 -50%; width: 0; height: 0; border: .5em solid transparent; opacity: 0; transition: opacity .2s; filter: drop-shadow(0 0 .1em rgba(8,11,18,.9)) }
.geco-lock > b:nth-of-type(1) { right: calc(100% + .35em); border-right-color: #fff; border-left: 0 }
.geco-lock > b:nth-of-type(2) { left: calc(100% + .35em); border-left-color: #fff; border-right: 0 }
.geco-lock > b.ui-on { opacity: .9 }
@keyframes geco-lock { from { scale: 2.6; opacity: 0 } }
/*page*/`
interface Pin { el: HTMLElement; hud: Hud; on: Entity; look: number }
class LockShow {
  private pins = new Map<Player, Pin>(); private ready = false
  constructor(readonly g: Game) {}
  clear() { for (const p of this.pins.values()) p.el.remove(); this.pins.clear() }
  frame(dt: number) {
    const { g, pins } = this; for (const p of pins.keys()) if (!g.players.includes(p)) { pins.get(p)!.el.remove(); pins.delete(p) } if (!g.hud) return
    for (const p of g.players) {
      const w = p.entity as Watcher | undefined, t = p.local && !p.bot && w?.alive && !g.demo && !g.over && !(g as unknown as { filming?: boolean }).filming && !g.ui.busy ? w.target : undefined; let n = pins.get(p); if (n && (n.on !== t || n.hud !== p.hud)) { n.el.remove(); pins.delete(p); n = undefined } if (!t?.alive) continue
      if (!n) { if (!this.ready) { this.ready = true; styles('geco-locks', CSS) } const el = document.createElement('div'); el.className = 'ui-pin geco-lock'; el.dataset.world = el.dataset.off = ''; el.innerHTML = '<i></i><u></u><b></b><b></b>'; p.hud.float(el); pins.set(p, n = { el, hud: p.hud, on: t, look: 0 }) }
      if ((n.look -= dt) < 0) { n.look = 0.25; const arrows = n.el.querySelectorAll('b'); for (const k of [0, 1]) arrows[k].classList.toggle('ui-on', !!beside(g, w!, k ? 1 : -1)) }
      const at = t.drawnAt, tall = (t as { height?: number }).height ?? 1, q = g.render.toScreen(_a.set(at.x, at.y + tall * 0.6, at.z), Math.min(p.view, g.render.rigs.length - 1)), { area } = n.hud; n.el.style.visibility = q.front ? '' : 'hidden'; n.el.style.transform = `translate3d(${(q.x - area.l).toFixed(1)}px,${(q.y - area.t).toFixed(1)}px,0) scale(${clamp(9 / Math.max(3, at.distanceTo(g.render.rigs[Math.min(p.view, g.render.rigs.length - 1)].three.position)) + 0.35, 0.6, 1.25).toFixed(2)})`
    }
  }
}
const shows = new WeakMap<Game, LockShow>()
export const lockPlugin: Plugin = {
  name: 'lock', order: 2,
  install(g) { const show = new LockShow(g); shows.set(g, show); g.plugins.push({ name: 'locked', order: 78, frame: (_g, dt) => show.frame(dt) }) },
  // Whoever fights as a character does it on the way (kit/combat.ts), everybody else here.
  tick(g, dt) { if (!g.inputs.index.has('lock')) return; for (const p of g.players) { const w = p.entity as Watcher | undefined; if (w?.alive && !(w instanceof Character && w.fight) && !w.parent) { p.input._own = true; locks(g, p, w, dt); p.input._own = false } } },
  sceneEnd(g) { shows.get(g)!.clear() },
}
