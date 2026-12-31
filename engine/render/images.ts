// Light that goes where one sees: through a portal, and back out of a mirror. Behind the other end, or behind the glass, stands an image of the lamp, whose light comes only through the opening.
// A lamp that shines one way, a torch above all, keeps its cone, its edge and its strength at every distance: its image has a map of shadows of its own, which begins at the opening and is dark beside it (Pipeline.shadows).
// Other lamps are many and near: for them the shaders cut out the opening themselves (kind 4 in gpu/parts.ts), and through mirrors they do not go.
import { Color, Matrix4, Vector3 } from 'three'
import { clamp } from '../core/math'
import type { Game, Plugin } from '../game'
import type { Pane } from './panes'
import type { Lamp } from './renderer'

/** An opening that light comes out of: its middle, its sides, the way it looks, and half its width and height. */
export interface Outlet { at: Vector3; right: Vector3; up: Vector3; front: Vector3; half: [number, number]; round: boolean; /** A mirror. */ glass?: boolean }
/** A lamp before an opening. */
interface Shining { of: object; at: Vector3; color: { r: number; g: number; b: number }; power: number; range: number }
/** So many images of cones at once, each with a map of its own, and of other lamps. */
const CAST = { low: 1, medium: 2, high: 2, ultra: 3 }, PLAIN = { low: 0, medium: 4, high: 8, ultra: 8 }
/** What a mirror or a door has to pass on of a lamp to be worth a map: as a share of what a square metre gets that is held to it one metre before it. */
const LEAST = { glass: 0.012, door: 0.002 }
/** Of the light that falls on it silver throws back so much. */
const SILVER = 0.88
const _a = new Vector3(), _q = new Vector3(), _m = new Matrix4(), _day = new Color()
const ids = new WeakMap<object, number>(); let last = 0; const idOf = (o: object) => { let i = ids.get(o); if (!i) ids.set(o, i = ++last); return i }

export class Images {
  private readonly all = new Map<string, Lamp>(); private readonly days = new WeakMap<Pane, number>(); private turn = 0
  constructor(readonly g: Game) {}
  /** The daylight before one end of a portal, 0 to 1, where that stands in the open and the other one in a room: it falls in as through a window. Looked at now and then. */
  private day(from: Pane, to: Pane): number {
    let v = this.days.get(from); if (v !== undefined && this.turn % 20) return v; const rooms = ((this.g as any)._levels?.() ?? []) as { inside(p: Vector3): boolean }[], at = (p: Pane) => p.at.clone().addScaledVector(p.front, 0.8), a = at(from), b = at(to)
    v = rooms.some((l) => l.inside(b)) && !rooms.some((l) => l.inside(a)) ? this.g.lit(a) : 0; this.days.set(from, v); return v
  }
  private image(key: string): Lamp { let l = this.all.get(key); if (!l) { l = this.g.light({ pos: [0, 0, 0], power: 0, range: 1 }); l._looks = true; this.all.set(key, l) } l._level = l._f = 1; l.enabled = true; return l }
  /** How much of a cone comes to an opening, by how near its axis passes and how large the opening is from there: 0 for nothing worth a map. */
  private meets(p: Pane, l: Lamp, at: Vector3, dir: Vector3): number {
    const d = _a.subVectors(at, p.at).dot(p.front); if (d < 0.005) return 0; const into = -dir.dot(p.front), q = _q.copy(at).addScaledVector(dir, into > 0.05 ? d / into : 30).sub(p.at), x = q.dot(p.right), y = q.dot(p.up)
    q.copy(p.at).addScaledVector(p.right, clamp(x, -p.wide / 2, p.wide / 2)).addScaledVector(p.up, clamp(y, -p.tall / 2, p.tall / 2)).sub(at); const far = q.length(); if (far > l.range * 0.8) return 0
    const outer = Math.min(1.5, l.cone / 2), off = Math.acos(clamp(q.dot(dir) / far, -1, 1)) / outer; const share = off >= 1 ? 0 : (l.beam ? off < 0.5 ? 1 : 0.3 * (1 - off) : 1 - off) * p.wide * p.tall * (d / far) / (1 + far * far); return share < (p.exit ? LEAST.door : LEAST.glass) ? 0 : share * l.power * l._f
  }
  frame() {
    const { g, all } = this, R = g.render, { panes, lamps } = R, seen = new Set<string>(), name = R.quality.name as keyof typeof CAST; this.turn++; for (const l of lamps) l._in = false
    const open = panes.all.filter((p) => p.on && (p.kind === 'glass' || p.exit) && panes.there(p)); if (!open.length && !all.size) return
    // Cones: the strongest few.
    const cones: { p: Pane; l: Lamp; at: Vector3; dir: Vector3; worth: number }[] = []
    for (const l of lamps) if (l.enabled && l.cone > 0 && !l.out && l.power * l._f > 0.02) { const at = l.on ? l._w : l.pos, dir = l.on ? l._d : l.dir; for (const p of open) { const worth = this.meets(p, l, at, dir); if (worth) cones.push({ p, l, at, dir, worth }) } }
    cones.sort((a, b) => b.worth - a.worth); for (const { p, l, at, dir } of cones.slice(0, CAST[name] ?? 2)) {
      const key = `${idOf(p)}/${idOf(l)}`, M = p.way(_m), x = p.exit ?? p; seen.add(key); const i = this.image(key); i.pos.copy(at).applyMatrix4(M); i.dir.copy(dir).transformDirection(M); i.color.copy(l.color); i.power = l.power; i._f = l._f; i.range = l.range; i.cone = l.cone; i.beam = l.beam; i.shadow = true; i._level = l._level; if (p.exit && _a.subVectors(at, p.at).dot(p.front) < 0.1) l._in = true // nearer than its map of shadows begins: none of it goes past the opening
      if (!p.exit) i.color.multiply(p.tint).multiplyScalar(SILVER * (1 - 0.7 * p.age)); i.out = { at: x.at, right: x.right, up: x.up, front: x.front, half: [x.wide / 2, x.tall / 2], round: x.round, glass: !p.exit }
    }
    // All others that stand near an end of a portal, and the day.
    let n = 0; for (const from of open) {
      const x = from.exit; if (!x) continue; const near: Shining[] = [], add = (of: object, at: Vector3, color: Shining['color'], power: number, range: number) => { if (power > 0.02 && _a.subVectors(at, from.at).dot(from.front) > 0.05 && at.distanceTo(from.at) < range * 0.9) near.push({ of, at, color, power, range }) }
      for (const l of lamps) if (l.enabled && !l.hole && !l.pane && !l.out && l.cone <= 0) add(l, l.on ? l._w : l.pos, l.color, l.power, l.range); const day = this.day(from, x)
      if (day > 0.05) near.push({ of: from, at: from.at.clone().addScaledVector(from.front, 1.6).addScaledVector(from.up, 0.8), color: _day.copy(R.sun.color).lerp(R.hemi.color, 0.5), power: day * 6, range: 12 })
      for (const L of ((g as any)._levels?.() ?? []) as { lamps: { on: boolean; power: number; pos: Vector3; range: number; color: Shining['color']; live?: number }[] }[]) for (const l of L.lamps) if (l.on && l.pos.distanceToSquared(from.at) < 81) add(l, l.pos, l.color, l.power * (l.live ?? 1), l.range)
      const worth = (s: Shining) => s.power / (1 + s.at.distanceToSquared(from.at)), M = from.way(_m); near.sort((a, b) => worth(b) - worth(a))
      for (const { of, at, color, power, range } of near.slice(0, 3)) {
        if (n >= (PLAIN[name] ?? 4)) break; n++; const key = `${idOf(from)}/${idOf(of)}`; seen.add(key); const i = this.image(key); i.pos.copy(at).applyMatrix4(M); i.color.setRGB(color.r, color.g, color.b); i.power = power; i.range = range * 1.15; i.dir.copy(x.front)
        i.hole = { at: x.at, right: x.right.clone().multiplyScalar(x.wide / 2), high: x.tall / 2, round: x.round, deep: Math.max(0.05, -_a.subVectors(i.pos, x.at).dot(x.front)) }
      }
    }
    for (const [k, l] of all) if (!seen.has(k)) { l.remove(); all.delete(k) }
  }
}
const kept = new WeakMap<Game, Images>()
/** The images want to be there before the renderer reads all lamps. */
export const imagesPlugin: Plugin = { name: 'images of lamps', order: 45, sceneStart(g) { kept.set(g, new Images(g)) }, frame(g) { kept.get(g)?.frame() }, sceneEnd(g) { kept.delete(g) } }
