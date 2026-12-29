// The way into what lies under another place: a hatch in the floor above, a ladder below it. A land has no holes, so the place below is built deep under it, and whoever climbs is taken there while it is dark for a moment.
import { Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from 'three'
import type { Character } from '../../char/character'
import { Entity } from '../../core/entity'
import { fail, warn } from '../../core/errors'
import { finishSculpt, Maker } from '../../render/sculpt'
import { t } from '../../ui/lines'
import type { Level } from './level'
import { DIRS, type LevelCell } from './map'

/** Metres of ground between the two places: walls go down a good way into the earth, and whoever looks at the lower one from above must not look through the upper one. */ export const ROCK = 45
/** One end of a way: the thing that is climbed through, and where one stands before it. */
export interface Climb { cell: LevelCell; at: Vector3; yaw: number; e: Entity; lid: Object3D; /** Letters of the map: a hatch leads down, a ladder up. */ down: boolean; /** It leads somewhere already. */ taken?: boolean }

/** Boards or steel in a frame, a metre wide, with the hinge at -Z. */
function lid(steel: boolean, frame: boolean): { root: Group; lid: Object3D } {
  const root = new Group(), hinge = new Group(), a = new Maker(3), b = new Maker(4), main = steel ? '#4b4f50' : '#4f3b28', dark = steel ? '#34383a' : '#2c231b', kind = steel ? 'metal' : 'wood'
  if (frame) { a.paint(dark, kind); for (const s of [-1, 1]) { a.box(0.1, 0.06, 1.2, 0.01).at(s * 0.55, 0.03, 0); a.box(1, 0.06, 0.1, 0.01).at(0, 0.03, s * 0.55) } root.add(finishSculpt(a, { fade: 0.1, vary: 0.1, shade: 0.8 }, 12)) }
  b.paint(main, kind); if (steel) { b.box(0.98, 0.03, 0.98, 0.006).at(0, 0, 0.49); b.paint(dark, kind); for (const z of [0.2, 0.49, 0.78]) b.box(0.9, 0.012, 0.03, 0.004).at(0, 0.02, z) } else for (let i = 0; i < 5; i++) b.box(0.186, 0.036, 0.98, 0.006).at(-0.392 + i * 0.196, 0, 0.49)
  b.paint('#2a2b2c', 'metal'); if (!steel) for (const z of [0.18, 0.8]) b.box(0.9, 0.008, 0.06, 0.002).at(0, 0.021, z); b.ring(0.055, 0.009).at(0, 0.03, 0.86)
  hinge.position.set(0, 0.04, -0.49); hinge.add(finishSculpt(b, { fade: 0.1, vary: 0.12, shade: 0.8 }, 12)); root.add(hinge); return { root, lid: hinge }
}
/** A ladder of that height, a little nearer at its foot, and the hatch above it with light in its cracks. */
function ladder(steel: boolean, high: number): { root: Group; lid: Object3D } {
  const m = new Maker(5), lean = 0.22, n = Math.round(high / 0.29); m.paint(steel ? '#4b4f50' : '#5a4530', steel ? 'metal' : 'wood'); const r = steel ? 0.018 : 0.03, rung = steel ? 0.012 : 0.018
  for (const s of [-1, 1]) m.tube([[s * 0.24, 0, lean], [s * 0.24, high, 0]], r, 8); for (let i = 1; i < n; i++) m.cylinder(rung, 0.48, { sides: 8 }).turn(0, 0, Math.PI / 2).at(0, i / n * high, lean * (1 - i / n))
  const top = lid(steel, false), light = new Maker(6), root = new Group(); light.paint('#a9b8cc', 'glow'); for (const s of [-1, 1]) { light.box(0.012, 0.006, 0.9, 0).at(s * 0.496, 0, 0); light.box(0.9, 0.006, 0.012, 0).at(0, 0, s * 0.496) }
  const hatch = new Group(); hatch.add(top.root, finishSculpt(light, {}, 12)); hatch.position.set(0, high - 0.05, 0.3); hatch.traverse((o) => { o.userData.noCollide = true }); root.add(finishSculpt(m, { fade: 0.05, vary: 0.1, shade: 0.8 }, 12), hatch); return { root, lid: top.lid }
}

/** Puts one end where the map has its letter: with its back to a wall if there is one, and room to stand before it. */
export function climb(l: Level, cell: LevelCell, down: boolean): Climb {
  const S = l.read.storeys[cell.floor], open = (d: number, n = 1) => S.kind(cell.col + DIRS[d][0] * n, cell.row + DIRS[d][1] * n) === 'floor', free = (d: number) => { let n = 0; while (n < 4 && open(d, n + 1)) n++; return n }, dir = [0, 1, 2, 3].reduce((a, b) => { const k = (d: number) => free(d) + (open(d) && !open((d + 2) % 4) ? 5 : 0); return k(b) > k(a) ? b : a })
  const [x, z] = DIRS[dir], yaw = Math.atan2(x, z), steel = !/wood|planks|barn|panel|stone/.test((l.o.door ?? l.style.door) as string), back = down ? 0 : l.cell / 2 - 0.45, foot = cell.pos.clone().add({ x: -x * back, y: 0, z: -z * back })
  const high = down ? 0 : Math.min(...[[-0.4, 0.2], [0.4, 0.2], [0, 0.6]].map(([a, b]) => l.ceiling(new Vector3(foot.x + a * z + b * x, foot.y + 0.5, foot.z - a * x + b * z)))) - foot.y, made = down ? lid(steel, true) : ladder(steel, Math.min(high, 6))
  const e = l.g.add(made.root, { pos: foot, rot: yaw, body: 'static', shape: down ? 'none' : 'box', tag: down ? 'hatch' : 'ladder', data: { surface: steel ? 'metal' : 'wood' } }); e.name = down ? 'hatch' : 'ladder'; l.ends.push(() => e.remove())
  return { cell, e, lid: made.lid, yaw, down, at: down ? foot.clone().add({ x: x * 1.05, y: 0, z: z * 1.05 }) : foot.clone().add({ x: x * 0.8, y: 0, z: z * 0.8 }) }
}

/** Joins a place to the one it lies under: the first hatch to the first ladder, and so on. */
export function join(low: Level, up: Level) {
  const { g } = low, a = up.climbs.filter((c) => c.down && !c.taken), b = low.climbs.filter((c) => !c.down), busy = new Set<Entity>()
  if (a.length !== b.length) warn(`g.level under: ${a.length} hatches above and ${b.length} ladders below.`, 'The first hatch leads to the first ladder, counted from the top left of the map. Draw as many of one as of the other.')
  const swing = (c: Climb) => { g.tween(c.lid.rotation, { x: c.down ? -1.75 : 1.2 }, 0.3, { ease: 'out' }); g.after(0.75, () => { g.tween(c.lid.rotation, { x: 0 }, 0.35, { ease: 'in' }) }); g.sfx?.(c.e.data.surface === 'wood' ? 'door_wood_1' : 'door_metal_1', { at: c.e, volume: 0.7, pitch: 0.9 }) }
  const pass = (e: Entity, from: Climb, to: Climb) => {
    if (busy.has(e) || !e.alive) return; const c = e as Character, p = g.players.find((q) => q.entity === e), shown = !!p?.local && !p.bot && g.render.rigs.length < 2 /* it would blind the others */; busy.add(e); swing(from)
    const go = () => {
      busy.delete(e); if (!e.alive) { if (shown) g.emit('fade', 'in', 0.4); return } e.pos.copy(to.at); e.yaw = to.yaw; e.vel?.set(0, 0, 0); (c as any)._snap?.(); low.moved(e); up.moved(e); swing(to)
      for (const { camera: k } of g.players.filter((q) => q.entity === e || q.camera.target === e)) { if (k.mode === 'third' || k.mode === 'first') { k.yaw = to.yaw; if (k.mode === 'first') k.pitch = 0 } k.cut() } if (p) low.fresh(); if (shown) g.emit('fade', 'in', 0.45); e.emit('climb', to.down ? 'up' : 'down')
    }
    if (!p) { go(); return } c.safe = Math.max(c.safe ?? 0, 1.2); (c as any).rooted = Math.max((c as any).rooted ?? 0, 0.4); if (shown) g.emit('fade', 'out', 0.28); g.after(0.34, go)
  }
  // From above one looks past its walls: into the earth, and not into the sky below the land.
  const earth = new Mesh(new PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#030303', fog: false })); earth.position.copy(low.origin).y -= 4; earth.userData.noCollide = true; earth.castShadow = false; g.scene.add(earth); low.ends.push(() => { earth.removeFromParent(); earth.geometry.dispose(); earth.material.dispose() })
  a.slice(0, b.length).forEach((h, i) => {
    const l = b[i]; h.taken = l.taken = true; const uses = [g.use(h.e, { label: t`Go down` /* button: through a hatch into the cellar, max 14 */, r: 1.7, run: (who: Entity) => pass(who, h, l) }), g.use(l.e, { label: t`Go up` /* button: a ladder, out of the cellar, max 14 */, r: 1.7, run: (who: Entity) => pass(who, l, h) })]
    const link = g.nav.link(h.at, l.at, { both: true, cost: 5, use: (e, to) => { if (to.distanceToSquared(l.at) < 1) pass(e, h, l); else pass(e, l, h) } }); low.ends.push(() => { link.remove(); h.taken = false; for (const u of uses) u.remove() })
  })
}
/** Where a place goes that lies under another one: its first ladder below the first hatch, deep under the lowest ground that is over it. */
export function below(up: Level, marks: readonly LevelCell[], ladders: string[], high: number, reach: number, ground: ((x: number, z: number) => number) | undefined): Vector3 {
  const h = up.climbs.find((c) => c.down && !c.taken), l = marks.find((c) => ladders.includes(c.ch)); if (!l) return fail('g.level under: this map has no ladder up to the hatch.', "Draw a letter where one comes down, and say so: legend: { L: 'ladder' }.")
  if (!h) return fail(up.climbs.some((c) => c.down) ? 'g.level under: every hatch of the place above leads somewhere already.' : 'g.level under: the place above has no hatch.', "Draw a letter where one climbs down, and say so: legend: { H: 'hatch' }. The map below gets a ladder: legend: { L: 'ladder' }.")
  let y = up.origin.y; if (ground) for (let i = 0; i < 25; i++) y = Math.min(y, ground(h.cell.pos.x + (i % 5 - 2) / 2 * reach, h.cell.pos.z + ((i / 5 | 0) - 2) / 2 * reach)); return new Vector3(h.cell.pos.x - l.pos.x, y - high - ROCK, h.cell.pos.z - l.pos.z)
}
