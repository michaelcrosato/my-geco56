// Whose is whose: a ring in everybody's colour on the ground below them, a small name over those played by people, and effects that keep out of their way.
import { Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { clamp, damp, toColor } from '../../core/math'
import { GLOBALS } from '../../gpu/globals'
import { Shader } from '../../gpu/shader'

const _p = new Vector3(), _q = new Quaternion(), UP = new Vector3(0, 1, 0)
/** A bright ring with a dark edge, so that it is seen on any ground, a notch where they look, and a soft shade in it that lifts them off a bright floor. */
const ring = () => new Shader({ name: 'player ring', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { color: { value: toColor('#ffffff').clone() }, k: { value: 1 } }, code: /* wgsl */`#include object
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { q: vec2f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.q = in.uv * 2.0 - 1.0; v.clip = g.viewProj * vec4f(place(o, in.position), 1); return v; }
fn band(d: f32, a: f32, b: f32, f: f32) -> f32 { return smoothstep(a - f, a, d) * smoothstep(b + f, b, d); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let q = v.q; let d = length(q); let f = fwidth(d) * 1.2; let tip = smoothstep(0.3 * (0.97 - q.y), 0.3 * (0.97 - q.y) - f * 1.5, abs(q.x)) * step(0.74, q.y); let rim = smoothstep(0.3 * (1.08 - q.y), 0.3 * (1.08 - q.y) - f, abs(q.x)) * step(0.72, q.y);
  let line = max(band(d, 0.62, 0.76, f), tip); let a = max(max(line, max(band(d, 0.55, 0.83, f), rim) * 0.62), 0.34 * smoothstep(0.7, 0.1, d)) * m.k; if (a < 0.01) { discard; } return vec4f(m.color * line * g.white * 1.05, a);
}` })

interface Mark { p: Player; ring: Mesh; tag?: HTMLElement; k: number; tall: number; said: string }
export class Marks {
  private list = new Map<Player, Mark>(); private tags?: HTMLElement; private geo = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2).rotateY(Math.PI)
  constructor(readonly g: Game, /** Is this one still in? */ readonly inside: (p: Player) => boolean) {}
  frame(dt: number, on: boolean) {
    const { g } = this, clear = GLOBALS.gClear.value; let n = 0; if (!g.render) return; const people = g.players.filter((p) => !p.bot).length, one = g.render.rigs.length === 1, away = !!g.replay?.playing
    for (const p of g.players) {
      const e = p.entity as any; let m = this.list.get(p); if (!m) { if (!e?._ob) continue; const r = new Mesh(this.geo, ring()); r.userData.noCollide = true; r.frustumCulled = false; r.name = 'player ring'; r.renderOrder = 3; g.scene.add(r); this.list.set(p, m = { p, ring: r, k: 0, tall: e.height ?? 1.4, said: '' }) }
      const live = on && !!e?.alive && e.visible !== false && !away && this.inside(p); m.k = damp(m.k, live ? 1 : 0, live ? 8 : 14, dt); m.ring.visible = m.k > 0.02 && !!e
      if (e?._ob && live) {
        const at = e._ob.position, h = m.tall = e.height ?? 1.4, r = Math.max(e.radius ?? 0.4, h * 0.32) * 1.95, on = g.physics.ground(at.x, at.z, at.y + 0.4, e), y = on?.y ?? at.y - 50, up = clamp((at.y - y) / 5)
        m.ring.position.set(at.x, y + 0.03, at.z); m.ring.quaternion.setFromAxisAngle(UP, e.yaw ?? 0); if (on && on.normal.y < 0.9995) m.ring.quaternion.premultiply(_q.setFromUnitVectors(UP, on.normal)) /* flat on a floor that leans */; m.ring.scale.setScalar(r * (1 + up * 0.25)); if (n < 8) clear[n++].set(at.x, at.y + h * 0.5, at.z, h * 0.62)
      }
      const U = (m.ring.material as Shader).uniforms; U.k.value = m.k * 0.95; toColor(p.color, U.color.value); this.tag(m, live && one && !p.bot && (people > 1 || g.time < 9e9), people)
    }
    for (; n < 8; n++) clear[n].w = 0
  }
  /** Names hang over people only: whoever has none is played by the computer. */
  private tag(m: Mark, on: boolean, people: number) {
    const { g } = this, e = m.p.entity as any; if (!on) { m.tag?.classList.remove('ui-on'); return } if (!this.tags) { css(); this.tags = document.createElement('div'); this.tags.className = 'ui-mt-tags'; g.root.insertBefore(this.tags, (g as any).ui?.el ?? null) }
    const online = (g.net?.status ?? 'off') !== 'off', said = people < 2 ? '' : online ? m.p.name.slice(0, 12) : `P${m.p.index + 1}`; if (!m.tag) { m.tag = document.createElement('div'); this.tags.appendChild(m.tag) } if (m.said !== said + m.p.color || !m.tag.firstChild) { m.said = said + m.p.color; m.tag.innerHTML = said ? '<b></b><i></i>' : '<i></i>'; m.tag.style.setProperty('--c', m.p.color); if (said) m.tag.firstElementChild!.textContent = said }
    const cam = g.render.rigs[0].three; _p.copy(e._ob.position); _p.y += m.tall * 1.16 + 0.12; _p.project(cam); const fine = _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.2, W = g.root.clientWidth, H = g.root.clientHeight; m.tag.classList.toggle('ui-on', fine)
    if (fine) m.tag.style.transform = `translate(${((_p.x + 1) / 2 * W).toFixed(1)}px,${Math.max(20, (1 - _p.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)`
  }
  end() { this.tags?.remove(); for (const m of this.list.values()) { m.ring.removeFromParent(); (m.ring.material as Shader).dispose() } this.list.clear(); this.geo.dispose(); for (const v of GLOBALS.gClear.value) v.w = 0 }
}
const css = () => { if (document.getElementById('geco-marks')) return; const s = document.createElement('style'); s.id = 'geco-marks'; s.textContent = `.ui-mt-tags{--k:max(calc(1px*var(--g-u,1)),.8px);position:absolute;inset:0;overflow:hidden;pointer-events:none;transition:opacity .2s}.ui-mt-tags>div{position:absolute;left:0;top:0;opacity:0;display:flex;flex-direction:column;align-items:center;will-change:transform;filter:drop-shadow(0 calc(1.5*var(--k)) calc(1*var(--k)) #0009)}.ui-mt-tags>.ui-on{opacity:1}.ui-mt-tags b{padding:calc(4*var(--k)) calc(9*var(--k));border-radius:99px;background:var(--c);color:#fff;font:800 calc(17*var(--k))/1 var(--g-font,system-ui);text-shadow:0 1px 2px #000a}.ui-mt-tags i{margin-top:-1px;border:calc(9*var(--k)) solid transparent;border-top:calc(11*var(--k)) solid var(--c);border-bottom:0}`; document.head.appendChild(s) }
