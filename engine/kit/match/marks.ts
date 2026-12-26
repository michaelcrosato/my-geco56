// Whose is whose: a ring in everybody's colour on the ground below them, a small name over those played by people, and effects that keep out of their way.
import { Color, Mesh, PlaneGeometry, Quaternion, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { clamp, damp, toColor } from '../../core/math'
import type { Paint } from '../../gpu/draw'
import { GLOBALS } from '../../gpu/globals'
import { Shader } from '../../gpu/shader'
import { styles } from '../../ui/mirror'
import { shown, t } from '../../ui/lines'

const _p = new Vector3(), _c = new Color(), _q = new Quaternion(), UP = new Vector3(0, 1, 0)
/** A bright ring with a dark edge, so that it is seen on any ground, a notch where they look, and a soft shade in it that lifts them off a bright floor. Its colour and strength are the tint of whatever wears it. */
const ring = () => new Shader({ name: 'player ring', transparent: true, depthWrite: false, depthTest: false, code: /* wgsl */`#include object, behind
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { q: vec2f, at: vec3f, @flat tint: vec4f, @flat up: vec3f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); let w = place(o, in.position); return Vary(g.viewProj * vec4f(w, 1), in.uv * 2.0 - 1.0, w, o.tint, normalize(vec3f(o.a.y, o.b.y, o.c.y) + vec3f(0, 1e-6, 0))); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let q = vec2f(abs(v.q.x), v.q.y); let d = length(q); let f = fwidth(d) * 1.2; let tip = 0.3 * (0.97 - q.y);
  let line = max(smoothstep(0.62 - f, 0.62, d) * smoothstep(0.76 + f, 0.76, d), smoothstep(tip, tip - f * 1.5, q.x) * step(0.74, q.y)); let dark = max(smoothstep(0.55 - f, 0.55, d) * smoothstep(0.83 + f, 0.83, d), smoothstep(tip + 0.033, tip + 0.033 - f, q.x) * step(0.72, q.y)) * 0.62; let shade = 0.24 * smoothstep(0.7, 0.1, d);
  let a = max(max(line, dark), shade) * v.tint.a * smoothstep(0.1, 0.05, standsOut(v.clip, v.at, v.up)); if (a < 0.01) { discard; } return vec4f(v.tint.rgb * line * g.white * 1.05, a);
}` })

/** Small names over the heads of people, each in a colour of its own. */
export class Names {
  private box?: HTMLElement; private list = new Map<unknown, { el: HTMLElement; said: string }>()
  constructor(readonly g: Game) {}
  /** Over whom, and where they stand; without a place it is gone. An empty name is an arrow alone. */
  show(who: unknown, name: string, color: string, at?: Vector3, tall = 1.4) {
    const { g } = this; let t = this.list.get(who); if (!at) { t?.el.classList.remove('ui-on'); return }
    if (!this.box) { css(); this.box = document.createElement('div'); this.box.className = 'ui-mt-tags'; g.root.insertBefore(this.box, (g as any).ui?.el ?? null) } if (!t) { this.list.set(who, t = { el: document.createElement('div'), said: '' }); this.box.appendChild(t.el) }
    if (t.said !== name + color || !t.el.firstChild) { t.said = name + color; t.el.innerHTML = name ? '<b></b><i></i>' : '<i></i>'; t.el.style.setProperty('--c', color); if (name) t.el.firstElementChild!.textContent = name }
    const cam = g.render.rigs[0].three; _p.copy(at); _p.y += tall * 1.16 + 0.12; _p.project(cam); const fine = _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.2, W = g.root.clientWidth, H = g.root.clientHeight; t.el.classList.toggle('ui-on', fine)
    if (fine) t.el.style.transform = `translate(${((_p.x + 1) / 2 * W).toFixed(1)}px,${Math.max(20, (1 - _p.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)`
  }
  end() { this.box?.remove(); this.box = undefined; this.list.clear() }
}
interface Mark { p: Player; ring: Mesh & { paint: Paint & { tint: Vector4 } }; k: number; tall: number }
export class Marks {
  private list = new Map<Player, Mark>(); private names: Names; private geo = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2).rotateY(Math.PI); private look = ring()
  constructor(readonly g: Game, /** Is this one still in? */ readonly inside: (p: Player) => boolean) { this.names = new Names(g) }
  frame(dt: number, on: boolean) {
    const { g } = this, clear = GLOBALS.gClear.value; let n = 0; if (!g.render) return; const people = g.players.filter((p) => !p.bot).length, one = g.render.rigs.length === 1, away = !!g.replay?.playing
    for (const p of g.players) {
      const e = p.entity as any; let m = this.list.get(p); if (!m) { if (!e?._ob) continue; const r = Object.assign(new Mesh(this.geo, this.look), { paint: { tint: new Vector4() } }); r.scale.setScalar(0); r.userData.noCollide = true; r.frustumCulled = false; r.name = 'player ring'; r.renderOrder = 3; g.scene.add(r); this.list.set(p, m = { p, ring: r, k: 0, tall: e.height ?? 1.4 }) }
      const live = on && !!e?.alive && e.visible !== false && !away && this.inside(p); m.k = damp(m.k, live ? 1 : 0, live ? 8 : 14, dt)
      if (e?._ob && live) {
        const at = e._ob.position, h = m.tall = e.height ?? 1.4, r = Math.max(e.radius ?? 0.4, h * 0.32) * 1.95, under = g.physics.ground(at.x, at.z, at.y + 0.4, e), sea = g.water?.height(at.x, at.z) ?? -1e9, on = sea > (under?.y ?? -1e9) && sea < at.y + h ? undefined : under, y = on?.y ?? (sea > -1e9 ? sea : at.y - 50), up = clamp((at.y - y) / 5)
        m.ring.position.set(at.x, y + 0.03, at.z); m.ring.quaternion.setFromAxisAngle(UP, e.yaw ?? 0); if (on && on.normal.y < 0.9995) m.ring.quaternion.premultiply(_q.setFromUnitVectors(UP, on.normal)) /* flat on a floor that leans */; m.ring.scale.setScalar(r * (1 + up * 0.25)); if (n < 8) clear[n++].set(at.x, at.y + h * 0.5, at.z, h * 0.62)
      }
      const k = m.k > 0.02 && e ? m.k * 0.95 : 0; if (!k) m.ring.scale.setScalar(0); toColor(p.color, _c); m.ring.paint.tint.set(_c.r, _c.g, _c.b, k); this.tag(m, live && one && !p.bot && (people > 1 || g.time < 9e9), people)
    }
    for (; n < 8; n++) clear[n].w = 0
  }
  /** Names hang over people only: whoever has none is played by the computer. */
  private tag(m: Mark, on: boolean, people: number) { const { g } = this, online = (g.net?.status ?? 'off') !== 'off'; this.names.show(m.p, people < 2 ? '' : online ? shown(m.p.name).slice(0, 12) : t`P${m.p.index + 1}` /* player 1, player 2: very short, over their heads */, m.p.color, on ? (m.p.entity as any)._ob.position : undefined, m.tall) }
  end() { this.names.end(); for (const m of this.list.values()) m.ring.removeFromParent(); this.list.clear(); this.geo.dispose(); this.look.dispose(); for (const v of GLOBALS.gClear.value) v.w = 0 }
}
const css = () => styles('geco-marks', `/*world*/.ui-mt-tags{--k:max(calc(1px*var(--g-u,1)),.8px);position:absolute;inset:0;overflow:hidden;pointer-events:none;transition:opacity .2s}.ui-mt-tags>div{position:absolute;left:0;top:0;opacity:0;display:flex;flex-direction:column;align-items:center;will-change:transform;filter:drop-shadow(0 calc(1.5*var(--k)) calc(1*var(--k)) #0009)}.ui-mt-tags>.ui-on{opacity:1}.ui-mt-tags b{padding:calc(4*var(--k)) calc(9*var(--k));border-radius:99px;background:var(--c);color:#fff;font:800 calc(17*var(--k))/1 var(--g-font,system-ui);text-shadow:0 1px 2px #000a}.ui-mt-tags i{margin-top:-1px;border:calc(9*var(--k)) solid transparent;border-top:calc(11*var(--k)) solid var(--c);border-bottom:0}`)
