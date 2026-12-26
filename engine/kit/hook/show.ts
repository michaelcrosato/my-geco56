// What one sees of hooks: the claw, its rope, and a sign on what it would catch. It only looks at what the rules say and decides nothing.
import { Color, Mesh, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import type { Hud } from '../../ui/hud'
import type { Grapple } from '../hook'
import { clamp, toColor } from '../../core/math'
import { STEP } from '../../core/time'
import { finishSculpt, Maker } from '../../render/sculpt'
import { heldObject } from '../../char/held'
import { iconHtml } from '../../input/glyphs'
import { styles } from '../../ui/mirror'
import { gripOf } from './aim'
import { Line } from './line'
import { CREAK } from './sounds'

interface Shown { h: Grapple; line: Line; claw: Object3D; /** Where the claw is drawn, where it was when it let go, and the way it points. */ tip: Vector3; left: Vector3; way: Vector3; /** Seconds since it holds. */ held: number; was: Grapple['doing']; next: number; pin?: HTMLElement; hud?: Hud; on?: Entity; /** In reach: else the sign is only a hint. */ near?: boolean; /** Whether its button is there on a touch screen. */ button?: boolean; html: string; /** Gives the camera back what a swing has changed. */ lens?: () => void }
const _h = new Vector3(), _v = new Vector3(), _q = new Quaternion(), AHEAD = new Vector3(0, 0, 1)
/** Seconds in which rope and claw are home again. */
const HOME = 0.2
/** Three prongs and an eye for the rope, with its point along +Z. */
function claw(): Object3D {
  const m = new Maker(7); m.paint('#59626d', 'iron'); m.cylinder(0.035, 0.2, { sides: 8 }).turn(Math.PI / 2, 0, 0).at(0, 0, -0.06); m.ring(0.045, 0.016).at(0, 0, -0.2)
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, x = Math.sin(a), y = Math.cos(a); m.tube([[x * 0.02, y * 0.02, 0], [x * 0.08, y * 0.08, 0.1], [x * 0.145, y * 0.145, 0.06], [x * 0.17, y * 0.17, -0.03]], (t) => 0.026 * (1 - t * 0.65), 7) } return finishSculpt(m, { shade: 0.3 }, 4)
}
const CSS = /* css */`/*world*/
.geco-hook { translate: -50% -50%; width: 4.6em; height: 4.6em; font-size: calc(var(--u)*10); color: #fff }
.geco-hook > i { position: absolute; inset: 0; border-radius: 50%; animation: geco-hook .24s cubic-bezier(.2,1.5,.4,1); filter: drop-shadow(0 0 .12em rgba(8,11,18,.9)); background: conic-gradient(from 20deg,var(--g-hot,#ffc34d) 0 50deg,transparent 0 90deg,var(--g-hot,#ffc34d) 0 140deg,transparent 0 180deg,var(--g-hot,#ffc34d) 0 230deg,transparent 0 270deg,var(--g-hot,#ffc34d) 0 320deg,transparent 0); -webkit-mask: radial-gradient(farthest-side,transparent calc(100% - .42em),#000 calc(100% - .34em)); mask: radial-gradient(farthest-side,transparent calc(100% - .42em),#000 calc(100% - .34em)) }
.geco-hook > u { position: absolute; left: 50%; top: 50%; width: .7em; height: .7em; margin: -.35em; border-radius: 50%; background: #fff; box-shadow: 0 0 0 .14em rgba(8,11,18,.55) }
/* Eyes are on it already: their sign is enough, and the button. */
.geco-hook.ui-on > :is(i,u) { display: none }
.geco-hook > b { position: absolute; left: 50%; top: calc(100% + .1em); translate: -50%; font-size: 1.5em; white-space: nowrap }
/* A few steps too far: only a hint. */
.geco-hook.ui-far > i { opacity: .4; inset: .9em; animation: none }
.geco-hook.ui-far > u { opacity: .6 }
/* On a touch screen the sign is the button. */
.geco-hook.ui-tap { width: 6.4em; height: 6.4em; pointer-events: auto; touch-action: none }
.geco-hook.ui-tap > u { width: 3em; height: 3em; margin: -1.5em; background: rgba(8,11,18,.6); display: block }
.geco-hook.ui-tap > b { inset: 0; translate: none; display: grid; place-items: center; font-size: 1.1em }
@keyframes geco-hook { from { scale: 1.9; rotate: -70deg; opacity: 0 } }
/*page*/`

export class HookShow {
  private list: Shown[] = []; private ready = false
  constructor(readonly g: Game) {}
  add(h: Grapple) {
    const { g } = this; if (!this.ready) { this.ready = true; styles('geco-hooks', CSS) } const line = new Line(toColor(h.opts.color ?? '#d9bd8b', new Color())), own = h.opts.model, body = own ? typeof own === 'string' ? g.assets.model(own, 'g.hook model').root.clone(true) : heldObject(own, 'g.hook model').clone(true) : claw(), box = new Object3D()
    box.add(body); box.traverse((x) => { if ((x as Mesh).isMesh) { x.castShadow = true; Object.assign(x, { rests: true }) } }); box.visible = false; box.name = 'claw'; g.scene.add(line.mesh, box); this.list.push({ h, line, claw: box, tip: new Vector3(), left: new Vector3(), way: new Vector3(0, 0, 1), held: 0, was: '', next: 0, html: '' })
  }
  /** On a swing the camera stands farther back and sees more: he goes a long way in a moment, and has to find the next ring. */
  private lens(s: Shown) { const { e, doing } = s.h, p = e.player, on = doing === 'swing' && !!p?.local && !p.bot && p.camera.mode === 'third'; if (on === !!s.lens) return; s.lens?.(); s.lens = on ? p!.camera.hint({ at: [0, 0, 0], r: 1e5, distance: 3.4 + e.height * 2.3, fov: 66 }) : undefined }
  clear() { for (const s of this.list) { this.sign(s); s.line.dispose(); s.claw.removeFromParent() } this.list = [] }
  frame(dt: number, alpha: number) {
    for (let i = this.list.length - 1; i >= 0; i--) { const s = this.list[i], { h } = s; if (!this.g.entities.includes(h.e) || h.e.skills.tow !== h) { this.sign(s); s.line.dispose(); s.claw.removeFromParent(); this.list.splice(i, 1); continue } this.rope(s, this.g.paused ? 0 : dt, alpha); this.lens(s); if (s.button !== h.on) { s.button = h.on; this.touch(h)?.look(h.action, { show: h.on }) } this.sign(s, this.wants(s) ? h.target ?? h.beyond : undefined) }
  }
  /** Where a thing has its grip, as it is drawn. */
  private grip(x: Entity, out: Vector3) { return gripOf(x, out).sub(x.parent ? x.place : x.pos).add(x.drawnAt) }
  private hand(e: Grapple['e'], out: Vector3) {
    // For whoever looks out of his own eyes it comes from below the picture, at arm's length: the hand itself is too near.
    const p = e.player, eyes = p?.local && !p.bot && p.camera.mode === 'first' ? this.g.render.rigs[p.view]?.three : undefined; if (eyes) return out.set(0.42, -0.7, -0.6).applyQuaternion(eyes.quaternion).add(eyes.position)
    const own = (e as unknown as { part?(n: string, out: Vector3): unknown; rig?: unknown; socket?: unknown }); if (own.part && (own.rig || own.socket)) { own.part('right', out); return out } return out.copy(e.drawnAt).setY(e.drawnAt.y + e.height * (hangs(e) ? 1 : 0.72)) }

  // ---- rope and claw ----
  private rope(s: Shown, dt: number, alpha: number) {
    const { h, line, claw, tip, way } = s, { doing, e, prey } = h, on = doing !== '' && e._ob.visible; if (doing !== s.was) { if (doing === 'back' || !doing) s.left.copy(tip); if (doing === 'fly' || doing === 'swing' || doing === 'pull') s.held = 0; s.was = doing } if (line.mesh.visible !== on) line.mesh.visible = claw.visible = on; if (!on) return
    const hand = this.hand(e, _h), { how, stir } = line, t = h.t + alpha * STEP; stir.set(0, 0, 0, 0)
    if (doing === 'out') { const k = clamp(t / h.span), to = prey ? this.grip(prey.e, _v) : _v.copy(h.at); tip.lerpVectors(hand, to, k); way.copy(to).sub(hand); how.set(0.12 * k, 0.2 * (1 - k * 0.7), t * 46, 26) }
    else if (doing === 'back') { const k = clamp(t / HOME), u = k * k * (3 - 2 * k); tip.lerpVectors(s.left, hand, u); way.copy(s.left).sub(hand); how.set(0.5 * Math.sin(k * Math.PI), 0.16 * (1 - k), t * -30, 18) }
    else { if (prey) this.grip(prey.e, tip); s.held += dt; way.copy(tip).sub(hand); const q = 0.1 * Math.exp(-s.held * 8); how.set(doing === 'pull' ? 0.05 : Math.max(0, 0.1 - s.held), 0, 0, 0); stir.set(Math.cos(s.held * 74) * q, Math.sin(s.held * 61) * q * 0.7, 0, 0); if (doing === 'swing' && (s.next -= dt) < 0) { s.next = 0.75; this.g.sfx?.(CREAK, { at: e, volume: clamp(e.vel.length() / 14, 0.2, 0.9) }) } }
    line.a.copy(hand); line.b.copy(tip); if (way.lengthSq() > 1e-4) claw.quaternion.slerp(_q.setFromUnitVectors(AHEAD, way.normalize()), doing === 'out' ? 1 : 0.35); claw.position.copy(tip); const k = clamp(e.height / 1.7, 0.6, 1.6); claw.scale.setScalar(k)
  }

  // ---- the sign on what it would catch ----
  /** Does somebody at this machine look through the eyes of its owner, and is he free to throw it? */
  private wants({ h }: Shown) { const { g } = this, p = h.e.player; return h.on && !!p?.local && !p.bot && !g.demo && !g.over && !g.paused && !(g as unknown as { filming?: boolean }).filming && !g.ui?.busy && h.e.steers !== false }
  /** The buttons on the touch screen of whoever plays him here. */
  private touch({ e: { player: p } }: Grapple) { const { devices: d } = this.g.inputs; return p?.local && !p.bot ? d.seat(p).touch === 2 ? d.touch2 : d.touch : undefined }
  private sign(s: Shown, on?: Entity) {
    const { g } = this, p = s.h.e.player, near = !!on && on === s.h.target; if (s.on !== on) { if (s.on) s.on.data.$aimed = undefined; s.on = on; s.near = false; s.pin?.remove(); s.pin = undefined; s.html = '' }
    if (s.near !== near) { s.near = near; if (on) on.data.$aimed = near || undefined; this.touch(s.h)?.look(s.h.action, { glow: near }) } if (!on || !p || !g.hud) return
    if (!s.pin) { s.hud = p.hud; const el = document.createElement('div'); el.className = 'ui-pin geco-hook'; el.dataset.world = el.dataset.off = ''; el.innerHTML = '<i></i><u></u><b></b>'; s.hud.float(s.pin = el)
      if (g.render.rigs.length < 2 && g.players.filter((x) => x.local && !x.bot).length > 1) el.style.setProperty('--g-hot', p.color) // several in one picture: whose it is
      const seat = g.inputs.devices.seat(p); el.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId) /* it goes away while the finger stays */; seat.finger = e.pointerId; seat.clicks.set(s.h.action, true) }) }
    const touch = p.device === 'touch', html = !near ? '' : touch ? iconHtml(g, g.inputs.actions.find((a) => a.name === s.h.action)?.icon ?? 'hook') ?? '' : g.ui.glyph(s.h.action, p); if (html !== s.html) s.pin.lastElementChild!.innerHTML = s.html = html; const c = s.pin.classList; c.toggle('ui-tap', touch && near); c.toggle('ui-far', !near)
    c.toggle('ui-on', near && !touch && (p.entity as { target?: Entity }).target === on)
    const { area } = s.hud!, q = g.render.toScreen(this.grip(on, _v), Math.min(p.view, g.render.rigs.length - 1)), rim = 30 * g.ui.u, w = area.r - area.l, h = area.b - area.t; let x = q.x - area.l, y = q.y - area.t; s.pin.style.visibility = q.front ? '' : 'hidden'
    // What hangs above the picture has its sign at the edge, and there it keeps out of the corners, where the display is.
    if (x < rim || x > w - rim || y < rim || y > h - rim) { x = clamp(x, rim, w - rim); y = clamp(y, Math.abs(x - w / 2) > w * 0.28 ? h * 0.2 : rim, h * 0.62) } s.pin.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
  }
}
/** Does he hang on it, with his hands over his head? */
const hangs = (e: Grapple['e']) => e.skills.state === 'swing'
