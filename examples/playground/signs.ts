// The signs: a board with a name at each station, and within six metres what one can do there, in the words of the moves themselves and
// with the keys of the device in use. Whoever presses use there is shown it by a double. Also the bells, and the name of a move as it happens.
import { THREE, type Character, type Entity, type Game, type Prop } from 'geco'
import { habitNamed, HABITS, type Habit } from 'geco/char/motion/habits'
import { moveNamed } from 'geco/char/motion/move'
import 'geco/char/motion/sets/index'
import { double } from './double'
import { showing, type Body } from './keys'
import type { Letters } from './letters'
import type { Mason } from './mason'
import type { Place, Station } from './yard'

const ACROSS = new THREE.Vector3(1, 0, 0), NEAR = 6, WIDE = 1.36, TALL = 0.57
/** 'wall_kick' → 'Wall kick' */
const nice = (name: string) => name[0].toUpperCase() + name.slice(1).replace(/_/g, ' ')
/**
 * What a station says: its own line, or else that of walking, then the words of its other moves and habits as far as they are written, each
 * with its name. At most four lines, and none about a button that this game does not have.
 */
export function linesOf(g: Game, s: Station) {
  const words = s.moves.filter((m) => m !== 'go' || !s.say).map((m) => { const say = moveNamed(m)?.say ?? (m in HABITS ? habitNamed(m as Habit).say : ''); return say && `*${nice(m)}*: ${say}` })
  return [s.say ?? '', ...new Set(words)].filter((x) => x && [...x.matchAll(/\[(\w+)\]/g)].every(([, a]) => a === 'use' || g.inputs.index.has(a))).slice(0, 4)
}

/** Where the sign of a station stands: to the right of where he begins and two steps ahead, if it does not say so itself. */
function post({ at, from, face = 0, look: a = face, post: own }: Station) { const side = -1.75, on = 1.5; return own ? { x: at[0] + own[0], z: at[1] + own[1], a } : { x: at[0] + from[0] + Math.cos(a) * side + Math.sin(a) * on, z: at[1] + from[1] - Math.sin(a) * side + Math.cos(a) * on, a } }

export function signs(g: Game, place: Place, mason: Mason, letters: Letters) {
  const all = place.stations; if (!all.length) return; const spots = all.map(post)
  all.forEach((s, i) => {
    const { x, z, a } = spots[i], y = g.groundAt(x, z), top = y + 0.98 /* so low that the view goes over it to whoever plays there */, bx = x - Math.sin(a) * 0.02, bz = z - Math.cos(a) * 0.02
    mason.block('oak', [x, y + 0.43, z], [0.11, 0.86, 0.11], { turn: a }).block('oak', [bx, top, bz], [WIDE + 0.1, TALL + 0.1, 0.06], { turn: a, tip: 0.2 })
    // Its face looks at whoever comes, leaning back a little.
    letters.board(s.sign, WIDE, TALL, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.2, a, 0, 'YXZ')).setPosition(bx, top, bz).multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.036)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)))
    // For whoever stands before it and looks at it, or stands where the station begins, with empty hands. Whatever else is there to be used goes first.
    const from = place.start(s.id), calm = (e: Body) => e.grounded && e.pacing < 1 && !e.skills?.by?.carries, show = { label: 'Show me', how: false as const, run: (e: Entity) => { if (e === g.player.entity) void double(g, from, showing(g, s)) } }
    g.use(g.add(new THREE.Object3D(), { pos: [x, y, z], name: s.sign, tag: 'sign' }), { ...show, r: 2.4, prefer: -2, when: (e: Body) => calm(e) && e.forward.dot(e.dirTo([x, z])) > 0.6 })
    if (!s.show.startsWith('use')) g.use(g.add(new THREE.Object3D(), { pos: from.pos, name: s.sign }), { ...show, r: 0.7, prefer: -0.2 /* what is within arm's reach before him is nearer */, when: calm })
  })
  const gold = g.model((m) => { m.paint('gold'); m.lathe([[0.02, 0.3], [0.1, 0.29], [0.13, 0.2], [0.16, 0.06], [0.23, 0], [0.21, 0], [0.13, 0.08]]).at(0, -0.34); m.ball(0.05).at(0, -0.35); m.cylinder(0.015, 0.1).at(0, -0.02) }, { shape: 'none' }) // it hangs from where it is put
  for (const s of all) if (s.bell) bell(g, mason, gold, [s.at[0] + s.bell[0], s.bell[1], s.at[1] + s.bell[2]], s.face)

  // The card of the nearest one, for whoever stands or strolls there; it makes way for whoever runs.
  const card = g.hud.html('sign', '', { at: 'top-left', plate: true }), move = g.hud.html('move', '', { at: 'bottom', plate: false }); let shown = -1, last = '', until = 0, calm = 0
  card.style.cssText = 'max-width:min(23em,44vw);transition:opacity .25s,transform .25s;opacity:0'; move.style.cssText = 'font:800 calc(26*var(--g-u,1px)) var(--g-title);transition:opacity .3s;opacity:0'
  g.frame((dt) => {
    const me = g.player.entity as Body | undefined; if (!me) return; let best = -1, d = Infinity; const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw); calm = Math.max(0, Math.min(0.5, calm + (me.pacing < 2.5 ? dt : -dt)))
    // The nearest, and of two the one he looks at.
    if (calm > 0.1) spots.forEach((p, i) => { const x = p.x - me.pos.x, z = p.z - me.pos.z, far = Math.hypot(x, z), e = far - 2 * (x * fx + z * fz) / (far + 0.1); if (far < NEAR && e < d) { d = e; best = i } })
    if (best !== shown) { shown = best; card.style.opacity = best < 0 ? '0' : '1'; card.style.transform = best < 0 ? 'translateX(-1em)' : 'none'; if (best >= 0) card.innerHTML = `<b style="font:800 1.2em var(--g-title)">${g.ui.rich(all[best].sign)}</b>${linesOf(g, all[best]).map((l) => `<div style="margin-top:.35em;line-height:1.35">${g.ui.rich(l.replaceAll('[use]', '[interact]'))}</div>`).join('')}` }
    // What he does just now, by its name.
    const now = me.skills?.by?.job || (me.motion?.name ?? me.doing); if (now !== last) { last = now; if (!/^(go|stand|walk|run|fall|dead|carried)$/.test(now)) { move.textContent = nice(now); move.style.opacity = '1'; until = g.time + 1 } } if (until && g.time > until) { until = 0; move.style.opacity = '0' }
  })
}
/** Hangs from a post beside the way he comes. Whoever comes up to its rim with his head rings it. */
function bell(g: Game, mason: Mason, gold: { put(o: { pos: [number, number, number]; rot: number }): Prop }, [x, y, z]: [number, number, number], rot = 0) {
  // A post to his left, an arm that reaches over the way, and a strut between them.
  const wood = (left: number, up: number, size: readonly [number, number, number], tip = 0) => mason.block('oak', [x + Math.cos(rot) * left, up, z - Math.sin(rot) * left], size, { turn: rot + Math.PI / 2, tip, air: true }); wood(1.5, (y + 0.6) / 2, [0.16, y + 0.6, 0.16]); wood(0.75, y + 0.5, [0.12, 0.12, 1.7]); wood(1.21, y + 0.23, [0.09, 0.09, 0.72], 0.78)
  const e = gold.put({ pos: [x, y + 0.44, z], rot }), still = e.quat.clone(); let swing = 0, rest = 0
  g.update((dt) => { rest -= dt; const h = g.player.entity as (Character & Body) | undefined; if (!h || rest > 0) return; const up = h.pos.y + h.height, near = Math.hypot(h.pos.x - x, h.pos.z - z); if (near < 0.55 && up > y - 0.35 && h.pos.y < y + 0.2) { rest = 0.8; swing = 1; g.sfx('bell_ding', { at: [x, y, z] }); g.fx('sparkle', [x, y + 0.2, z]); g.emit('bell', [x, y, z]) } })
  g.update((dt) => { if (swing < 0.01) return; swing *= Math.exp(-1.4 * dt); e.quat.setFromAxisAngle(ACROSS, Math.sin(g.time * 9) * swing * 0.7).premultiply(still) })
}
