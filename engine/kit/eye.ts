// A small eye on the display for games of sneaking: it opens as far as one can be seen, a ring round it fills while somebody grows sure of one, and arcs point to
// whoever that is. Only for looks: it reads what the minds know (ai/sense.ts) and changes nothing.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { angleTo, clamp, damp, yawOf } from '../core/math'
import type { AlarmLevel } from '../ai/alarm'
import type { Brain } from '../ai/brain'
import { Hud, type HudAnchor } from '../ui/hud'

declare module '../ui/hud' {
  interface Hud {
    /** A sign for games of sneaking: g.hud.eye(). The eye opens as far as one can be seen (light, crouching, moving, cover), its ring fills while somebody grows sure and then shows the clock of the alarm, waves beside it say that one was heard, and arcs point to whoever has noticed something. Each player gets their own. at: 'bottom' by default; false takes it away. */
    eye(at?: HudAnchor | false): void
  }
}
const MOST = 4, ROUND = 2 * Math.PI * 27, HUE = { calm: '#eef4ff', dawns: '#ffcf4a', seen: '#ff4a34' }, STAGE: Record<AlarmLevel, string> = { calm: '', caution: '#ffd75a', search: '#ff9a3a', alert: '#ff4a34' }
const CSS = '.geco-eye{display:block;width:calc(var(--u)*50);height:calc(var(--u)*50);overflow:visible;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6));transition:opacity .3s}.geco-eye path,.geco-eye circle{stroke-linecap:round;stroke-linejoin:round}.geco-arcs{position:absolute;inset:0;overflow:hidden;pointer-events:none}.geco-arcs svg{position:absolute;left:0;top:0;width:calc(var(--u)*92);height:calc(var(--u)*46);margin:calc(var(--u)*-23) 0 0 calc(var(--u)*-46);opacity:0;will-change:transform,opacity;filter:drop-shadow(0 1px 3px rgba(0,0,0,.65))}'
interface Sign { hud: Hud; svg: SVGElement; arcs: HTMLElement; bows: SVGElement[]; open: number; sure: number; lit: number; ear: number; drawn: Record<string, string>; /** Who had noticed it lately, and how sure they were. */ by: Map<Brain, number> }
const signs = new WeakMap<Game, Sign[]>(), _v = new Vector3()

/** Whose eye it is. */
const owner = (g: Game, s: Sign) => ((s.hud.player ?? g.player)?.entity) as (Entity & { hiding?: Entity }) | undefined
function make(hud: Hud, at: HudAnchor): Sign {
  const el = hud.html('$eye', '<svg class="geco-eye" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="27" stroke="#0009" stroke-width="5"/><circle cx="32" cy="32" r="27" stroke-width="4" transform="rotate(-90 32 32)"/><path stroke-width="3.4"/><circle cx="32" cy="32" r="6" stroke="none"/><path d="M57 22a14 14 0 0 1 0 20M63 17a22 22 0 0 1 0 30" stroke="#ffcf4a" stroke-width="3"/></svg>', { at, plate: false }), arcs = document.createElement('div'); arcs.className = 'geco-arcs'
  arcs.innerHTML = '<svg viewBox="-46 -23 92 46"><path d="M-38 12Q0 -18 38 12Q0 -4 -38 12Z"/><path d="M0 -20l7 9h-14z"/></svg>'.repeat(MOST); hud.el.append(arcs); return { hud, svg: el.querySelector('svg')!, arcs, bows: [...arcs.querySelectorAll('svg')], open: 0, sure: 0, lit: 0, ear: 0, drawn: {}, by: new Map() }
}
const drop = (s: Sign) => { s.hud.remove('$eye'); s.arcs.remove() }

export const eyePlugin: Plugin = {
  name: 'eye', order: 81,
  install(g) {
    const style = document.createElement('style'); style.textContent = CSS; g.root.append(style); signs.set(g, [])
    Hud.prototype.eye = function (this: Hud, at: HudAnchor | false = 'bottom') {
      const all = signs.get(g)!, mine = !this.player && g.render.rigs.length > 1 ? g.players.filter((p) => p.local && !p.bot).slice(0, g.render.rigs.length).map((p) => p.hud) : [this]
      for (const h of mine) { const i = all.findIndex((s) => s.hud === h); if (i >= 0) drop(all.splice(i, 1)[0]); if (at !== false) all.push(make(h, at)) }
    }
  },
  sceneStart(g) { const seen = (e: Entity, i: { what: string; by?: Entity }) => { if (/step|noise|door/.test(i?.what)) for (const s of signs.get(g)!) if (i.by && owner(g, s) === i.by) s.ear = 1.6; void e }; g.on('notice', seen) },
  sceneEnd(g) { for (const s of signs.get(g)!) s.arcs.remove(); signs.get(g)!.length = 0 },
  frame(g, dt) { for (const s of signs.get(g)!) show(g, s, dt) },
}
function show(g: Game, s: Sign, dt: number) {
  const me = owner(g, s), off = !me?.alive || g.over || !!(g as any).filming, D = s.drawn, set = (el: Element, k: string, v: string, id: string) => { if (D[id] !== v) { D[id] = v; el.setAttribute(k, v) } }
  s.svg.style.opacity = off ? '0' : '1'; if (off) { for (const b of s.bows) (b as any).style.opacity = '0'; return }
  const [, ring, lids, iris, waves] = s.svg.children, alarm = g.ai.alarms.get(''), stage = alarm && alarm.guards.length ? alarm.level : 'calm'; let sure = 0, sees = false
  const near: { b: Brain; k: number }[] = []; for (const b of g.ai.brains) { if (!b.on || b.target !== me || b.def.peaceful || !b.e.alive || b.asleep > 0) continue; const k = b.level === 'alert' ? 1 : Math.max(0, b.senses.sure); if (b.level === 'alert' ? b.sees || b.senses.unseen < 1.5 : k > 0.05) near.push({ b, k }); sure = Math.max(sure, k); sees ||= b.level === 'alert' && b.sees }
  s.open = damp(s.open, me.hiding ? 0 : clamp(Math.max(me.exposure, me.seen * 0.7)), 7, dt); s.sure = damp(s.sure, sure, sure > s.sure ? 14 : 4, dt); s.lit = damp(s.lit, me.hiding ? 0 : g.lit(me), 6, dt); s.ear = Math.max(0, s.ear - dt)
  // The lids: a line when shut, an almond when open. What falls on one brightens the iris.
  const h = 22 * s.open, hue = sees ? HUE.seen : s.sure > 0.06 ? HUE.dawns : HUE.calm; set(lids, 'd', h < 1.6 ? 'M12 30Q32 39 52 30M20 35l-3 5M32 37v6M44 35l3 5' : `M10 32Q32 ${(32 - h * 1.5).toFixed(1)} 54 32Q32 ${(32 + h * 1.5).toFixed(1)} 10 32Z`, 'd'); set(lids, 'stroke', hue, 'hue')
  set(iris, 'r', (h < 1.6 ? 0 : Math.min(8.5, h * 0.62)).toFixed(1), 'r'); set(iris, 'fill', hue, 'fill'); set(iris, 'opacity', (0.35 + 0.65 * s.lit).toFixed(2), 'lit'); set(waves, 'opacity', s.ear > 0 ? Math.min(1, s.ear * 2).toFixed(2) : '0', 'ear')
  const clock = stage === 'calm' ? 0 : stage === 'alert' ? 1 : clamp(alarm!.left / alarm!.clock[stage]), full = Math.max(clock, s.sure); set(ring, 'stroke', clock ? STAGE[stage] : sees ? HUE.seen : HUE.dawns, 'ring'); set(ring, 'stroke-dasharray', full < 0.02 ? `0 ${ROUND.toFixed(0)}` : `${(full * ROUND).toFixed(0)} ${ROUND.toFixed(0)}`, 'dash'); set(ring, 'opacity', full < 0.02 ? '0' : '1', 'ro')
  arrows(g, s, me, near)
}
/** Arcs round the middle of the picture, or round the hero where one looks from above, towards whoever has noticed something and is not in sight. */
function arrows(g: Game, s: Sign, me: Entity, near: { b: Brain; k: number }[]) {
  const view = Math.max(0, s.hud.player ? Math.min(s.hud.player.view, g.render.rigs.length - 1) : 0), rig = g.render.rigs[view], level = rig.mode === 'first' || rig.mode === 'third', R = g.render.rects()[view], W = R[2], H = R[3], top = g.render.height - R[1] - R[3]
  near.sort((a, b) => b.k - a.k); for (let i = 0; i < MOST; i++) {
    const n = near[i], q = (s.bows[i] as any).style as CSSStyleDeclaration; let x = W / 2, y = H / 2, far = Math.min(W, H) * 0.3, a = 0, show = n ? 0.35 + 0.65 * n.k : 0
    if (n) {
      const P = n.b.e._ob.position, at = g.render.toScreen(_v.copy(P).setY(P.y + 1.2), view), on = at.front && at.inside
      if (level) { a = -angleTo(rig.yaw, yawOf(P.x - me._ob.position.x, P.z - me._ob.position.z)); if (on) show *= rig.mode === 'first' ? 0.8 : 0.45 } else { const c = g.render.toScreen(_v.copy(me._ob.position).setY(me._ob.position.y + 0.9), view); x = c.x - R[0]; y = c.y - top; far = Math.min(W, H) * 0.16; a = Math.atan2(at.x - c.x, c.y - at.y); if (on) show = 0 }
    }
    q.opacity = show.toFixed(2); if (!show) continue; const k = 0.7 + 0.45 * n.k, hue = n.b.level === 'alert' ? HUE.seen : HUE.dawns; q.transform = `translate(${(x + Math.sin(a) * far).toFixed(1)}px,${(y - Math.cos(a) * far).toFixed(1)}px) rotate(${a.toFixed(3)}rad) scale(${k.toFixed(2)})`; if (q.fill !== hue) q.fill = hue
  }
}
