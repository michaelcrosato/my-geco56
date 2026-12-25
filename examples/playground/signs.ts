// The signs: a board with a name at each station, and within six metres what one can do there, in the words of the moves themselves and
// with the keys of the device in use. Whoever presses use there is shown it by a double. Also the bells, and the name of a move as it happens.
import { THREE, type Character, type Game } from 'geco'
import { HABITS } from 'geco/char/motion/habits'
import { moveNamed } from 'geco/char/motion/move'
import 'geco/char/motion/sets/index'
import { double } from './double'
import { keys, type Body } from './keys'
import type { Mason } from './mason'
import type { Place, Station } from './yard'

const NEAR = 6, WIDE = 1.36, TALL = 0.57, CELL = [512, 216] as const
/** 'wall_kick' → 'Wall kick' */
const nice = (name: string) => name[0].toUpperCase() + name.slice(1).replace(/_/g, ' ')
/** What a station says: its own line, then those of its moves with their names, and of its habits, as far as they are written. */
export function linesOf(s: Station) {
  const own = s.moves.map((m) => { const say = moveNamed(m)?.say, h = HABITS[m]; return say ? `*${nice(m)}*: ${say}` : typeof h === 'object' ? h.say : '' }); return [...new Set([s.say, ...own])].filter((x) => !!x) as string[]
}

/** Where the sign of a station stands: to the right of where he begins and two steps ahead, if it does not say so itself. */
function post({ at, from, face: a = 0, post: own }: Station) { const side = -1.75, on = 1.5; return own ? { x: at[0] + own[0], z: at[1] + own[1], a } : { x: at[0] + from[0] + Math.cos(a) * side + Math.sin(a) * on, z: at[1] + from[1] - Math.sin(a) * side + Math.cos(a) * on, a } }

export function signs(g: Game, place: Place, mason: Mason) {
  const all = place.stations; if (!all.length) return; const spots = all.map(post)
  // The boards: all names on one picture.
  const cv = document.createElement('canvas'), cols = 3, rows = Math.ceil(all.length / cols), font = g.assets.meta('font', g.ui.current.title)?.family ?? 'sans-serif'; cv.width = CELL[0] * cols; cv.height = CELL[1] * rows; const c = cv.getContext('2d')!
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = new THREE.Vector3(), turn = new THREE.Euler()
  all.forEach((s, i) => {
    const { x, z, a } = spots[i], y = g.groundAt(x, z), px = i % cols * CELL[0], py = Math.floor(i / cols) * CELL[1]
    c.fillStyle = '#efe5c8'; c.fillRect(px, py, CELL[0], CELL[1]); c.strokeStyle = '#2c5f93'; c.lineWidth = 9; c.beginPath(); c.roundRect(px + 16, py + 16, CELL[0] - 32, CELL[1] - 32, 20); c.stroke()
    c.fillStyle = '#14293f'; c.textAlign = 'center'; c.textBaseline = 'middle'; let size = 118; do { c.font = `700 ${size}px '${font}', sans-serif`; size -= 6 } while (c.measureText(s.sign).width > CELL[0] - 72); c.strokeStyle = c.fillStyle; c.lineWidth = 4; c.strokeText(s.sign, px + CELL[0] / 2, py + CELL[1] / 2 + 6); c.fillText(s.sign, px + CELL[0] / 2, py + CELL[1] / 2 + 6)
    mason.block('oak', [x, y + 0.62, z], [0.11, 1.24, 0.11], { turn: a }).block('oak', [x - Math.sin(a) * 0.02, y + 1.36, z - Math.cos(a) * 0.02], [WIDE + 0.1, TALL + 0.1, 0.06], { turn: a, tip: 0.2 })
    // Its face looks at whoever comes, leaning back a little.
    turn.set(0.2, a, 0, 'YXZ'); for (const [sx, sy] of [[1, -1], [-1, -1], [-1, 1], [1, 1]]) { v.set(sx * WIDE / 2, sy * TALL / 2, -0.036).applyEuler(turn); pos.push(x - Math.sin(a) * 0.02 + v.x, y + 1.36 + v.y, z - Math.cos(a) * 0.02 + v.z); uv.push((px + (sx > 0 ? 0 : CELL[0])) / cv.width, 1 - (py + (sy > 0 ? 0 : CELL[1])) / cv.height) }
    const k = i * 4; idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
    const at = g.add(new THREE.Object3D(), { pos: [x, y, z], name: s.sign, tag: 'sign' }); g.use(at, { label: 'Show me', r: 2.6, run: () => void double(g, place.start(s.id), keys(s.show, s.face)) })
  })
  const face = new THREE.BufferGeometry(); face.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); face.setIndex(idx); face.computeVertexNormals()
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; g.mesh(face, { pos: [0, 0, 0], mat: { map, rough: 1 }, body: 'none' })
  for (const s of all) if (s.bell) bell(g, [s.at[0] + s.bell[0], s.bell[1], s.at[1] + s.bell[2]])

  // The card of the nearest one.
  const card = g.hud.html('sign', '', { at: 'top-left' }), move = g.hud.html('move', '', { at: 'bottom', plate: false }); let shown = -1, last = '', until = 0
  card.style.cssText = 'max-width:min(23em,44vw);transition:opacity .25s,transform .25s;opacity:0'; move.style.cssText = 'font:800 calc(26*var(--g-u,1px)) var(--g-title);transition:opacity .3s;opacity:0'
  g.frame(() => {
    const me = g.player.entity as Body | undefined; if (!me) return; let best = -1, d = Infinity; const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw)
    // The nearest, and of two the one he looks at.
    spots.forEach((p, i) => { const x = p.x - me.pos.x, z = p.z - me.pos.z, far = Math.hypot(x, z), e = far - 2 * (x * fx + z * fz) / (far + 0.1); if (far < NEAR && e < d) { d = e; best = i } })
    if (best !== shown) { shown = best; card.style.opacity = best < 0 ? '0' : '1'; card.style.transform = best < 0 ? 'translateX(-1em)' : 'none'; if (best >= 0) card.innerHTML = `<b style="font:800 1.2em var(--g-title)">${g.ui.rich(all[best].sign)}</b>${linesOf(all[best]).map((l) => `<div style="margin-top:.35em;line-height:1.35">${g.ui.rich(l.replaceAll('[use]', '[interact]'))}</div>`).join('')}` }
    const now = me.motion?.name ?? me.doing; if (now !== last) { last = now; if (!/^(go|stand|walk|run|fall|dead|carried)$/.test(now)) { move.textContent = nice(now); move.style.opacity = '1'; until = g.time + 1 } } if (until && g.time > until) { until = 0; move.style.opacity = '0' }
  })
}
/** Hangs from a post beside it. Whoever touches it with his head or a raised hand rings it. */
function bell(g: Game, [x, y, z]: [number, number, number]) {
  const e = g.model((m) => {
    m.paint('#8a5f38', 'wood'); m.box(0.16, y + 0.6, 0.16).at(1.5, (y + 0.6) / 2); m.box(1.7, 0.12, 0.12).at(0.75, y + 0.5); m.box(0.7, 0.09, 0.09).turn(0, 0, 0.78).at(1.22, y + 0.24)
    m.part('bell', [0, y + 0.44, 0], () => { m.paint('gold'); m.lathe([[0.02, 0.3], [0.1, 0.29], [0.13, 0.2], [0.16, 0.06], [0.23, 0], [0.21, 0], [0.13, 0.08]]).at(0, y + 0.1); m.ball(0.05).at(0, y + 0.09); m.cylinder(0.015, 0.1).at(0, y + 0.42) })
  }, { shape: 'none' }).put({ pos: [x, 0, z] }), hang = e.part('bell'); let swing = 0, rest = 0
  g.update((dt) => { rest -= dt; const h = g.player.entity as (Character & Body) | undefined; if (!h || rest > 0) return; const up = h.pos.y + h.height, near = Math.hypot(h.pos.x - x, h.pos.z - z); if (near < 0.55 && up > y - 0.35 && h.pos.y < y + 0.2) { rest = 0.8; swing = 1; g.sfx('bell_ding', { at: [x, y, z] }); g.fx('sparkle', [x, y + 0.2, z]); g.emit('bell', [x, y, z]) } })
  g.frame((dt) => { if (swing < 0.01) return; swing *= Math.exp(-1.4 * dt); hang.rotation.x = Math.sin(g.time * 9) * swing * 0.7 })
}
