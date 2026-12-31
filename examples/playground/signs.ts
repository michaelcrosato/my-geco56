// The signs: few and low, for what nobody would guess. Whoever stands still before one gets a small card with the buttons of the device in hand,
// and may have it shown. Everywhere else a line comes only to somebody who has stood there for a while and does nothing: so nobody who plays
// is told anything. A sign that comes between the eye and whoever plays thins out, and one that is run into bends and swings back.
import { THREE, type Entity, type Game } from 'geco'
import type { Yard } from './builder'
import { double } from './double'
import type { Body } from './keys'
import type { Place, Station } from './yard'

/** Metres from which one reads a sign, and seconds that one has to stand there; the same for a place without a sign. */ const NEAR = [2.6, 0.3], QUIET = [1.9, 2.2]
/** What a move is called the first time somebody does it. The rest nobody needs to hear of. */
const FIRST: Record<string, string> = {
  triple: 'And up!', long: 'Long jump!', backflip: 'Backflip!', sideflip: 'Side flip!', spin_jump: 'Like a top!', dive: 'Head first!', pound: 'Thump!', pound_jump: 'Sky high!', land_roll: 'Rolled it off!', wall_run: 'Along the wall!', wall_kick: 'Off the wall!', two_steps: 'Up the wall!', slide: 'Slide!', vault: 'Over it goes!', hill_slide: 'Wheee!',
  glide: 'Flying!', stomp: 'Boing!', rope: 'Swing!', high_bar: 'Round and round!', zip: 'Hold tight!', rail: 'Balance!', leap_out: 'Like a dolphin!', dive_in: 'Splash!', bonk: 'Ouch!', slip: 'Whoops!', hot_foot: 'Hot hot hot!',
}
/** What a sign speaks for: its own station, and those that say they go with it. */
export const groupOf = (all: readonly Station[], s: Station) => [s, ...all.filter((x) => x.with === s.id)]
/** The lines of its card: at most two, and none about a button that this game does not have. */
export const linesOf = (g: Game, all: readonly Station[], s: Station) => groupOf(all, s).flatMap((x) => x.say ?? []).filter((x) => [...x.matchAll(/\[(\w+)\]/g)].every(([, a]) => g.inputs.index.has(a))).slice(0, 2)
/** Where the sign of a station stands, and which way whoever reads it looks: to the right of where he begins and two steps ahead, if it does not say so itself. */
export function post({ at, from, face = 0, look: a = face, post: own }: Station) { const side = -1.9, on = 1.5; return own ? { x: at[0] + own[0], z: at[1] + own[1], a } : { x: at[0] + from[0] + Math.cos(a) * side + Math.sin(a) * on, z: at[1] + from[1] - Math.sin(a) * side + Math.cos(a) * on, a } }

export function signs(yard: Yard, place: Place) {
  const { g } = yard, all = place.stations, posts = all.filter((s) => s.sign).map((s) => {
    const { x, z, a } = post(s), y = g.groundAt(x, z), hides = (eye: THREE.Vector3, { pos }: Entity) => {
      const dx = pos.x - eye.x, dz = pos.z - eye.z, k = ((x - eye.x) * dx + (z - eye.z) * dz) / (dx * dx + dz * dz || 1); if (k >= 0.92) return false
      return Math.hypot(x - eye.x, z - eye.z) < 1.6 || k > 0 && Math.hypot(eye.x + dx * k - x, eye.z + dz * k - z) < 0.85 && Math.abs(eye.y + (pos.y - eye.y) * k - y) < 2.2
    }
    return { s, x, y, z, a, board: yard.board(s.sign!, { hides }), shown: 0, bent: new THREE.Vector2(), fast: new THREE.Vector2(), still: 0 }
  })
  for (const p of posts) {
    const group = groupOf(all, p.s), before = (e: Body) => !g.state.double && e.grounded && e.pacing < 1 && !e.skills?.by?.carries && (e.pos.x - p.x) * Math.sin(p.a) + (e.pos.z - p.z) * Math.cos(p.a) < 0.3 && e.forward.dot(e.dirTo([p.x, p.z])) > 0.5
    g.use(g.add(new THREE.Object3D(), { pos: [p.x, p.y, p.z], name: p.s.sign, tag: 'sign' }), { label: () => p.shown % group.length ? 'Show me more' : 'Show me', action: 'show', how: false, r: 2.6, prefer: -2, when: before, run: (e: Entity) => { const who = g.players.find((q) => q.entity === e && !q.bot); if (who) void double(g, place, group[p.shown++ % group.length], who) } })
  }

  // ---- how they stand ----
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), tip = new THREE.Quaternion(), foot = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3()
  const stand = (p: typeof posts[number]) => { const l = p.bent.length(); turn.setFromAxisAngle(axis.set(0, 1, 0), p.a); if (l > 1e-4) turn.premultiply(tip.setFromAxisAngle(axis.set(p.bent.y / l, 0, -p.bent.x / l), l)); p.board.stand(at.compose(foot.set(p.x, p.y, p.z), turn, one)) }; posts.forEach(stand)
  g.frame((dt) => {
    for (const p of posts) {
      // Whoever runs into it takes it along, and it swings back behind him.
      for (const { entity: h } of g.players) { if (!h) continue; const dx = p.x - h.pos.x, dz = p.z - h.pos.z, d = Math.hypot(dx, dz); if (d < 0.5 && Math.abs(h.pos.y - p.y) < 0.7) { const v = Math.max(1.5, (h as Body).pacing); p.fast.x += (dx / (d || 1) * v * 3 - p.fast.x) * 0.4; p.fast.y += (dz / (d || 1) * v * 3 - p.fast.y) * 0.4; if (p.still <= 0) g.sfx('impact_wood', { at: [p.x, p.y + 0.5, p.z], volume: 0.4, pitch: 1.3 }); p.still = 0.6 } }
      p.still -= dt; if (p.bent.lengthSq() + p.fast.lengthSq() < 1e-5) continue
      const n = Math.min(4, Math.ceil(dt * 120)), s = dt / n; for (let i = 0; i < n; i++) { p.fast.addScaledVector(p.bent, -160 * s).multiplyScalar(1 - 5 * s); p.bent.addScaledVector(p.fast, s).clampLength(0, 1.15) } if (p.bent.lengthSq() + p.fast.lengthSq() < 1e-5) { p.bent.set(0, 0); p.fast.set(0, 0) } stand(p)
    }
  })

  // ---- what one reads ----
  const quiet = all.filter((s) => s.say && !s.sign && !s.with).map((s) => ({ s, x: s.at[0] + s.from[0], z: s.at[1] + s.from[1] })), y0 = (s: { x: number; z: number }) => g.groundAt(s.x, s.z)
  for (const who of g.players) { // each in his part of the screen
    const card = who.hud.html('sign', '', { at: 'top-left', plate: true }), word = who.hud.html('move', '', { at: 'bottom', plate: false }), known = new Set<string>(); let read: Station | undefined, last = '', until = 0, still = 0
    card.style.cssText = 'max-width:min(17em,46vw);font-size:calc(14*var(--g-u,1px));transition:opacity .25s,transform .25s;opacity:0'; word.style.cssText = 'font:800 calc(24*var(--g-u,1px)) var(--g-title);transition:opacity .3s;opacity:0'
    g.frame((dt) => {
      const me = who.entity as Body | undefined; if (!me) return; still = me.pacing < 0.4 && me.grounded ? still + dt : 0
      // Of what is near the nearest: a sign soon, a place without one only when nothing at all happens.
      let best: Station | undefined, near = Infinity; if (still > NEAR[1] && !g.state.double) {
        for (const p of posts) { const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (d < NEAR[0] && d < near && Math.abs(me.pos.y - p.y) < 2) { near = d; best = p.s } }
        if (!best && still > QUIET[1]) for (const p of quiet) { const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (d < QUIET[0] && d < near && Math.abs(me.pos.y - y0(p)) < 2) { near = d; best = p.s } }
      }
      if (best !== read) {
        read = best; card.style.opacity = best ? '1' : '0'; card.style.transform = best ? 'none' : 'translateX(-1em)'
        if (best) card.innerHTML = `${best.sign ? `<b style="font:800 1.2em var(--g-title)">${g.ui.rich(best.sign, who)}</b>` : ''}${(best.sign ? linesOf(g, all, best) : [best.say!].flat().slice(0, 1)).map((l, i) => `<div style="${best!.sign || i ? 'margin-top:.3em;' : ''}line-height:1.35">${g.ui.rich(l, who)}</div>`).join('')}`
      }
      const now = me.skills?.by?.job || (me.motion?.name ?? me.doing); if (now !== last) { last = now; if (FIRST[now] && !known.has(now)) { known.add(now); word.innerHTML = g.ui.rich(FIRST[now], who); word.style.opacity = '1'; until = g.time + 1.3 } } if (until && g.time > until) { until = 0; word.style.opacity = '0' }
    })
  }
}
