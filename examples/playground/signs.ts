// The signs: few and low, one for things that belong together. Who strolls up to one gets a card with a line for each of them, in ten words at
// most and with the buttons of the device in hand; who stands before it with empty hands may have it shown. What is a surprise has no sign.
// A sign that comes between the eye and whoever plays thins out, and one that is run into bends and swings back.
import { damp, THREE, type Entity, type Game } from 'geco'
import { double } from './double'
import type { Body } from './keys'
import type { Letters } from './letters'
import type { Place, Station } from './yard'

/** Metres from which its card is there. */ const NEAR = 4.6
/** 'wall_kick' → 'Wall kick'. One move goes up masts, trees and ivy, so it is called what it is on all of them. */
const nice = (name: string) => ({ pole: 'Climb', pole_top: 'On top' })[name] ?? name[0].toUpperCase() + name.slice(1).replace(/_/g, ' ')
/** What a sign speaks for: its own station, and those that say they go with it. */
export const groupOf = (all: readonly Station[], s: Station) => [s, ...all.filter((x) => x.with === s.id)]
/** The lines of its card: at most four, and none about a button that this game does not have. */
export const linesOf = (g: Game, all: readonly Station[], s: Station) => groupOf(all, s).flatMap((x) => x.say ?? []).filter((x) => [...x.matchAll(/\[(\w+)\]/g)].every(([, a]) => g.inputs.index.has(a))).slice(0, 4)
/** Where the sign of a station stands, and which way whoever reads it looks: to the right of where he begins and two steps ahead, if it does not say so itself. */
export function post({ at, from, face = 0, look: a = face, post: own }: Station) { const side = -1.9, on = 1.5; return own ? { x: at[0] + own[0], z: at[1] + own[1], a } : { x: at[0] + from[0] + Math.cos(a) * side + Math.sin(a) * on, z: at[1] + from[1] - Math.sin(a) * side + Math.cos(a) * on, a } }

export function signs(g: Game, place: Place, letters: Letters) {
  const all = place.stations, posts = all.filter((s) => s.sign).map((s) => { const p = post(s); return { s, ...p, y: g.groundAt(p.x, p.z), n: letters.board(s.sign!), shown: 0, there: 1, bent: new THREE.Vector2(), fast: new THREE.Vector2(), still: 0 } }), boards = letters.done()
  for (const p of posts) {
    const group = groupOf(all, p.s), before = (e: Body) => !g.state.double && e.grounded && e.pacing < 1 && !e.skills?.by?.carries && (e.pos.x - p.x) * Math.sin(p.a) + (e.pos.z - p.z) * Math.cos(p.a) < 0.3 && e.forward.dot(e.dirTo([p.x, p.z])) > 0.5
    g.use(g.add(new THREE.Object3D(), { pos: [p.x, p.y, p.z], name: p.s.sign, tag: 'sign' }), { label: () => p.shown % group.length ? 'Show me more' : 'Show me', action: 'show', how: false, r: 2.6, prefer: -2, when: before, run: (e: Entity) => { const who = g.players.find((q) => q.entity === e && !q.bot); if (who) void double(g, place, group[p.shown++ % group.length], who) } })
  }

  // ---- how they stand ----
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Quaternion(), foot = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(), way = new THREE.Vector3(), eye = new THREE.Vector3()
  g.frame((dt) => {
    for (const p of posts) {
      let hides = false; for (const rig of g.render.rigs) {
        const h = rig.target as Body | undefined; if (!h?.pos) continue; eye.copy(rig.three.position); way.copy(h.pos).sub(eye); const l = way.x * way.x + way.z * way.z, k = ((p.x - eye.x) * way.x + (p.z - eye.z) * way.z) / (l || 1); if (k < 0.92 && Math.hypot(p.x - eye.x, p.z - eye.z) < 1.6 || k > 0 && k < 0.92 && Math.hypot(eye.x + way.x * k - p.x, eye.z + way.z * k - p.z) < 0.85 && Math.abs(eye.y + way.y * k - p.y) < 2.2) hides = true
        // Whoever runs into it takes it along, and it swings back behind him.
        const dx = p.x - h.pos.x, dz = p.z - h.pos.z, d = Math.hypot(dx, dz); if (d < 0.5 && Math.abs(h.pos.y - p.y) < 0.7) { const v = Math.max(1.5, h.pacing); p.fast.x += (dx / (d || 1) * v * 3 - p.fast.x) * 0.4; p.fast.y += (dz / (d || 1) * v * 3 - p.fast.y) * 0.4; if (p.still <= 0) g.sfx('impact_wood', { at: [p.x, p.y + 0.5, p.z], volume: 0.4, pitch: 1.3 }); p.still = 0.6 }
      }
      p.still -= dt; const there = damp(p.there, hides ? 0.1 : 1, hides ? 14 : 6, dt), moves = p.bent.lengthSq() + p.fast.lengthSq() > 1e-5
      if (moves) { const n = Math.min(4, Math.ceil(dt * 120)), s = dt / n; for (let i = 0; i < n; i++) { p.fast.addScaledVector(p.bent, -160 * s).multiplyScalar(1 - 5 * s); p.bent.addScaledVector(p.fast, s).clampLength(0, 1.15) } } else p.bent.set(0, 0)
      if (!moves && Math.abs(there - p.there) < 1e-3 && g.time > 0.1) continue; p.there = there
      const l = p.bent.length(); turn.setFromAxisAngle(axis.set(0, 1, 0), p.a); if (l > 1e-4) turn.premultiply(up.setFromAxisAngle(axis.set(p.bent.y / l, 0, -p.bent.x / l), l)); boards.put(p.n, at.compose(foot.set(p.x, p.y, p.z), turn, one), there)
    }
  })

  // ---- what one reads ----
  for (const who of g.players) { // each in his part of the screen
    const card = who.hud.html('sign', '', { at: 'top-left', plate: true }), move = who.hud.html('move', '', { at: 'bottom', plate: false }); let read = -1, last = '', until = 0, calm = 0
    card.style.cssText = 'max-width:min(20em,62vw);transition:opacity .25s,transform .25s;opacity:0'; move.style.cssText = 'font:800 calc(26*var(--g-u,1px)) var(--g-title);transition:opacity .3s;opacity:0'
    g.frame((dt) => {
      // The card of the nearest one, for whoever stands or strolls there; it makes way for whoever runs.
      const me = who.entity as Body | undefined; if (!me) return; let best = -1, near = g.state.double ? 0 : NEAR; calm = Math.max(0, Math.min(0.5, calm + (me.pacing < 2.5 ? dt : -dt))); if (calm > 0.1) posts.forEach((p, i) => { const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (d < near && Math.abs(me.pos.y - p.y) < 2) { near = d; best = i } })
      if (best !== read) { read = best; card.style.opacity = best < 0 ? '0' : '1'; card.style.transform = best < 0 ? 'translateX(-1em)' : 'none'; if (best >= 0) card.innerHTML = `<b style="font:800 1.2em var(--g-title)">${g.ui.rich(posts[best].s.sign!, who)}</b>${linesOf(g, all, posts[best].s).map((l) => `<div style="margin-top:.35em;line-height:1.35">${g.ui.rich(l, who)}</div>`).join('')}` }
      // What he does just now, by its name.
      const now = me.skills?.by?.job || (me.motion?.name ?? me.doing); if (now !== last) { last = now; if (!/^(go|stand|walk|run|fall|dead|carried)$/.test(now)) { move.textContent = nice(now); move.style.opacity = '1'; until = g.time + 1 } } if (until && g.time > until) { until = 0; move.style.opacity = '0' }
    })
  }
}
