// How much light falls on somebody, as a number for rules. It is worked out in steps from what the rules know: hour and weather, lamps that burn, fires, torches, and
// the walls in between. What is drawn is finer and differs from card to card; this number is the same on every machine, also where nothing is drawn.
import { Color, Quaternion, Vector3, type Box3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { clamp, lerp, smooth, toColor, toVec, type Place } from '../core/math'
import { CORE } from '../kit/torch'
import type { Lamp } from '../render/renderer'
import type { Effect } from '../fx/effects'
import type { Gate } from '../physics/gates'
import type { Level } from './level/level'
import { HOODS } from './level/hoods'

declare module '../render/renderer' { interface Lamp { /** @internal Only for the picture, as the light of an effect: no rule counts it. */ _looks?: boolean } }
declare module '../game' {
  interface Game {
    /** How much light falls on a place or on somebody, 0 dark to 1 bright, for rules: 1 in the sun, 0.55 in the shade by day, 0.6 under a lamp, 0.15 in moonlight, under 0.05 in a dark room. Counts sun and moon, lamps of a level and of g.light that burn, fires, flares, torches and headlamps; nothing shines through walls, but through portals. The same on every machine. */
    lit(at: Place): number
  }
}
/** Something that shines, as rules see it. */
export interface Source {
  at: Vector3; /** Strength at a metre: 14 is a room lamp. */ power: number; range: number
  /** Which way a cone points, and the cosines at which it is full and at which it ends. */ dir?: Vector3; full: number; ends: number; /** Hand torches spill a little beside their beam. */ torch?: boolean
  /** The room its light stays in. */ box?: Box3
  /** The lamp, torch, effect or thing itself. */ of: object; /** Who carries it. */ on?: Entity
}

const NONE = '\u0000none', _p = new Vector3(), _d = new Vector3(), _to = new Vector3(), _q = new Vector3(), _r = new Quaternion(), _c = new Color()
/** How well one sees by light of a colour: white and warm lamps are alike, red ones give less than half. */
const worth = (c: Color) => Math.min(1, (c.r * 0.3 + c.g * 0.55 + c.b * 0.15) * 1.35)
/** Falls to nothing at the end of its range. */
const fade = (d2: number, range: number) => { const q = range > 0 ? d2 / (range * range) : 0; return q >= 1 ? 0 : (1 - q * q) ** 2 }
/** What comes out of a lamp's hood that far below it. */
const hooded = (y: number, h: number) => { const k = HOODS.leak[h] ?? 0; return k + (1 - k) * smooth(HOODS.from[h], HOODS.full[h], y) }
/** From the strength of light to 0..1: a room lamp two metres above gives 0.6, and no lamp is as bright as the sun. */
const curve = (e: number) => 0.9 * e / (e + 1.5)
/** Ways to look for the sky besides straight up: high and low all round, and how much each counts. */
const SKY = [[0.8, 0.6, 1, 0.3], [0.97, 0.24, 0.5, 0.82]].flatMap(([out, y, k, turn]) => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + turn; return { x: Math.sin(a) * out, y, z: Math.cos(a) * out, k } }))
/** Where something is that hangs on somebody, who may ride on somebody else. */
function carried(at: Vector3, on: Entity | undefined, out: Vector3) { out.copy(at); for (let e = on; e; e = e.parent) out.applyQuaternion(e.quat).add(e.pos); return out }
const alive = (e: Entity | undefined) => { for (; e; e = e.parent) if (!e.alive) return false; return true }

export class Light {
  private list: Source[] = []; private listed = -1; private memo = new WeakMap<Entity, { tick: number; at: Vector3; v: number }>(); private hues = new WeakMap<Effect, number>()
  constructor(readonly g: Game) {}
  reset() { this.listed = -1; this.memo = new WeakMap() }

  /** The middle of somebody's body, or a metre above a place. */
  private spot(what: Place): Vector3 { const x = what as any, tall = what instanceof Entity ? x.height ?? x._legs?.h ?? 0.6 : 1.7; toVec(what, _p, (a, b) => this.g.groundAt(a, b), 'g.lit()'); _p.y += tall * (x.crouching ? 0.36 : 0.6) - (what instanceof Entity ? x._legs?.foot ?? 0 : 0); return _p }
  /** Nothing solid between two places. What the lamp stands in, hangs on or belongs to does not count: a street lamp would leave the foot of its own post dark. */
  private free(a: Vector3, b: Vector3, short = 0.45, on?: Entity) {
    _d.copy(b).sub(a); const far = _d.length() - short, P = this.g.physics; if (far <= 0.05) return true
    const own: Entity[] = []; for (let e = on; e; e = e.parent) own.push(e)
    for (;;) { const h = P.ray(a, _d, { max: far, tag: NONE, ignore: own }); if (!h) return true; if (!h.entity || own.length > 6 || far - h.dist > 1.2 || !P.within(h.entity, b)) return false; own.push(h.entity) } // a house around a lamp is thicker, and keeps its light
  }

  at(what: Place): number {
    const { g } = this, p = this.spot(what), e = what instanceof Entity ? what : undefined, now = g._inTick, m = e && now ? this.memo.get(e) : undefined; if (m && m.tick === g.clock.tick && m.at.equals(p)) return m.v
    const at = p.clone(); let sky = 0, sum = 0, roofed = false
    for (const l of ((g as any)._levels?.() ?? []) as Level[]) {
      const c = at.y > l.origin.y - 1 && at.y < l.origin.y + l.size.h + 0.6 ? l.under(at) : undefined, inside = !!c && c.kind !== 'void'
      if (inside && !l.outdoors && !c.room?.outside) roofed = true; if (inside || l.outdoors) sum += this.lamps(l, at, c?.floor ?? 0, c?.room?.id ?? -1, inside)
    }
    if (!roofed) sky = this.sky(at); if (sky > 0) for (const v of g._veils) if (v._o.dark) sky *= 1 - 0.93 * v._o.dark * v._at(at.x, at.z, at.y) /* the night of a region: lamps shine in it as ever */; if (sky < 0.97) for (const s of this.sources()) { const v = this.gives(s, at); if (v > 0.012 && this.free(at, s.at, 0.45, s.on)) sum += v }
    for (const x of g.physics.gates?.all ?? []) if (x.open && x.before(at) > 0.02 && at.distanceToSquared(x.at) < 400) sum += this.beyond(x, at)
    const v = clamp(1 - (1 - sky) * (1 - curve(sum))); if (e && now) this.memo.set(e, { tick: g.clock.tick, at, v }); return v
  }
  /** What comes through a portal: whatever shines before its other end, as far as it is seen from here through the opening; and the day, if that end stands in it and this one does not (render/images.ts). */
  private beyond(x: Gate, p: Vector3): number {
    const o = x.other, q = x.place(p.clone()), deep = -o.before(q), c = new Vector3(); let sum = 0
    const add = (at: Vector3, v: () => number, on?: Entity) => {
      const d = o.before(at); if (d < 0.02 || !o.holds(c.lerpVectors(at, q, d / (d + deep)))) return; const w = v(); if (w > 0.012 && this.free(c.addScaledVector(o.front, 0.05).clone(), at, 0.45, on) && this.free(p, x.at.clone().addScaledVector(x.right, -o.across(c)).addScaledVector(x.up, o.above(c)), 0.1)) sum += w
    }
    for (const s of this.sources()) add(s.at, () => this.gives(s, q), s.on)
    for (const l of ((this.g as any)._levels?.() ?? []) as Level[]) if (l.light?.p) for (const m of l.lamps) if (m.pos.distanceToSquared(o.at) < 200) add(m.pos, () => { const d2 = m.pos.distanceToSquared(q); return 14 * m.power * this.burns(l, m) * worth(m.color) * fade(d2, m.range) / (d2 + 1) })
    const open = (g: Gate) => _to.copy(g.at).addScaledVector(g.front, 0.8), roofed = (v: Vector3) => ((this.g as any)._levels?.() as Level[] ?? []).some((l) => l.inside(v)); if (roofed(open(x)) && !roofed(open(o))) { const day = this.sky(open(o).clone()), at = o.at.clone().addScaledVector(o.front, 1.6).addScaledVector(o.up, 0.8), d2 = at.distanceToSquared(q); add(at, () => 84 * day * fade(d2, 14) / (d2 + 1)) }
    return sum
  }
  /** How much of its light a lamp of a level gives now, 0 to 1. */
  private burns(l: Level, q: Level['lamps'][0]): number { const on = Math.max(0, l.power), out = l.light!.p!.blackout && on < 0.45, night = l.outdoors ? this.g.sky.now.dark : 1; return !q.on || !(q.power > 0) ? 0 : (q.always ? 1 : out ? q.backup ? clamp(1 - on * 1.7) : 0 : q.backup ? 0 : on) * (q.outside ? night : 1) }
  /** Sun, moon and sky, as far as roofs, walls and hills let them through. */
  private sky(p: Vector3): number {
    const S = this.g.sky as any, night = S?.now?.dark ?? 0 /* a sky of the game's own may not say what falls from it */, F: { direct: number; round: number } = S?.falls?.(_to) ?? (_to.set(0.35, 0.9, 0.26), { direct: lerp(0.45, 0.09, night), round: lerp(0.55, 0.06, night) }), P = this.g.physics, open = (d: { x: number; y: number; z: number }, max: number) => !P.ray(p, d, { max, tag: NONE })
    const direct = F.direct > 0.004 && open(_to, 120) ? F.direct : 0, up = open({ x: 0, y: 1, z: 0 }, 60); if (direct && up) return direct + F.round
    let sees = up ? 2 : 0; for (const d of SKY) if (open(d, 40)) sees += d.k; return direct + F.round * sees / 11
  }

  // ---- lamps of a level ----
  private lamps(l: Level, p: Vector3, floor: number, room: number, inside: boolean): number {
    const L = l.light?.p; if (!L) return 0; let sum = 0, all = 0
    for (const q of l.lamps) {
      const burns = this.burns(l, q); if (burns <= 0.01 || q.floor !== floor && !q.outside) continue
      const P = 14 * q.power * burns * worth(q.color); if (q.room === room && room >= 0) all += P * (q.down ? 6.3 : 12.6)
      const d2 = q.pos.distanceToSquared(p), f = fade(d2, q.range); if (!f) continue; const v = P * f / (d2 + 1) * (q.down ? hooded((q.pos.y - p.y) / Math.sqrt(d2 + 1e-6), q.hood) : 1); if (v > 0.012 && this.free(p, q.pos)) sum += v
    }
    if (!inside) return sum
    // What walls, floor and ceiling throw back reaches every corner of a room.
    const r = l.rooms[room]; if (r && all) { const [w, d] = r.size; sum += 0.28 * all / (2 * w * d + 2 * (w + d) * Math.min(5, l.tallOf(r))) }
    // Windows: the sky in them, and the beam of the sun or the moon behind them.
    for (const a of L.panes) { if (a.floor !== floor) continue; _q.copy(a.pos).sub(p); const face = -(_q.x * a.n[0] + _q.z * a.n[2]), d2 = _q.lengthSq(); if (face <= 0 || d2 > 200) continue; const v = a.area * face * face / d2 / (d2 + a.area / 3.14) * (a.color.r * 0.3 + a.color.g * 0.55 + a.color.b * 0.15); if (v > 0.012 && this.free(p, a.pos, 0.1)) sum += v }
    if (L.sun) for (const w of L.suns) {
      const { dir, color } = L.sun; if (w.floor !== floor) continue; const t = w.alongX ? (w.z - p.z) / dir.z : (w.x - p.x) / dir.x; if (!(t > 0 && t < 30)) continue
      const y = p.y + dir.y * t, off = w.alongX ? p.x + dir.x * t - w.x : p.z + dir.z * t - w.z; if (y > w.y0 && y < w.y1 && Math.abs(off) < w.half && this.free(p, _q.copy(p).addScaledVector(dir, t), 0.35)) { sum += 0.8 * (color.r * 0.3 + color.g * 0.55 + color.b * 0.15); break }
    }
    return sum
  }

  // ---- everything else that shines ----
  /** All that shines besides sky and level: listed once in a step. */
  sources(): Source[] {
    const { g } = this, tick = g._inTick ? g.clock.tick : -1; if (tick >= 0 && tick === this.listed) return this.list; const out: Source[] = [], held = new Set<Lamp>()
    for (const [who, t] of g.torches ?? []) {
      held.add(t.lamp).add(t.bounce); if (!t.on || !(t.charge > 0) || !who.alive || who.hiding) continue; const half = Math.min(1.5, t.lamp.cone * CORE / 2), weak = isFinite(t.battery) ? clamp((0.2 - t.charge) / 0.2) : 0
      out.push({ at: who.eyes.setY(who.eyes.y - 0.3), dir: t.way.normalize(), power: 160 * ((t as any).power ?? 1) * (1 - 0.45 * weak), range: (t as any).reach ?? 34, full: Math.cos(half * 0.8), ends: Math.cos(half * 1.12), torch: true, of: t, on: who })
    }
    for (const l of g.render.lamps) {
      if (!l.alive || !l.enabled || l._out || !(l.power > 0) || l._looks || held.has(l) || !alive(l.on)) continue; const s: Source = { at: carried(l.pos, l.on, new Vector3()), power: l.power * (l.cone ? 60 : 14) * worth(l.color), range: l.range, full: -2, ends: -2, box: l.room, of: l, on: l.on }
      if (l.cone) { const half = Math.min(1.5, l.cone / 2); s.dir = l.dir.clone(); for (let e = l.on; e; e = e.parent) s.dir.applyQuaternion(_r.copy(e.quat)); s.full = Math.cos(half * 0.4); s.ends = Math.cos(half) } out.push(s)
    }
    // Fires and flames are effects: what they were told counts, not how far their picture has come.
    for (const f of (g.fx?.system.live ?? []) as Effect[]) {
      const r = f._r?.light, on = f._on ?? f._from; if (!r || f._o.light === false || f._stopped || !(f._loop || g.time - f._since < (f._o.seconds ?? 0)) || on && !(on instanceof Entity && alive(on))) continue
      let w = this.hues.get(f); if (w === undefined) this.hues.set(f, w = worth(toColor(f._o.color ?? r.color ?? f._r.color ?? '#ffffff', _c))); const at = on instanceof Entity ? on.pos.clone() : f.pos.clone(); at.y += (r.h ?? 0.4) * f.scale + (on ? ((on as any).height ?? 1) * 0.5 : 0)
      out.push({ at, power: 14 * (r.power ?? 2) * Math.min(3, f.scale ** 0.8) * w, range: (r.range ?? 8) * f.scale ** 0.6, full: -2, ends: -2, of: f, on: on as Entity | undefined })
    }
    for (const e of g.entities as any[]) { // headlamps and search lamps of realistic vehicles
      const on = e.lit?.on ?? e.lit; if (!on || !(on.head || on.work) || !e.alive) continue
      for (const k of ['head', 'work'] as const) if (on[k]) out.push({ at: e.local(0, k === 'head' ? 0.8 : 1.8, 2), dir: e.forward.setY(k === 'head' ? -0.09 : -0.3).normalize(), power: 420, range: k === 'head' ? 42 : 34, full: Math.cos(0.2), ends: Math.cos(0.5), of: e, on: e })
    }
    if (tick >= 0) { this.listed = tick; this.list = out } return out
  }
  /** What something gives a place if nothing is in the way. */
  gives(s: Source, p: Vector3): number {
    _q.copy(s.at).sub(p); const d2 = _q.lengthSq(), f = fade(d2, s.range); if (!f || s.box && !s.box.containsPoint(p)) return 0; if (!s.dir) return s.power * f / (d2 + 1)
    const d = Math.sqrt(d2), c = d > 1e-3 ? -(_q.x * s.dir.x + _q.y * s.dir.y + _q.z * s.dir.z) / d : 1, k = smooth(s.ends, s.full, c)
    // Whoever holds a torch stands in what comes back from the walls.
    return s.torch ? s.power * f * (k + (c > 0.35 ? 0.02 : 0)) / (d + 1.2) ** 1.85 + (d < 0.9 ? 1.1 : 0) : s.power * f * k / (d ** 1.6 + 1)
  }
  /** How strongly something shines for eyes that look for light, 0..1, from a place that nothing hides it from; else 0. */
  glare(s: Source, p: Vector3): number { const d2 = s.at.distanceToSquared(p), v = curve(s.power * (s.dir ? 0.5 : 1) / (d2 * 0.12 + 1)); return v > 0.05 && this.free(p, s.at, 0.45, s.on) ? v : 0 }
}
/** @internal */
export const lightOf = (g: Game): Light => (g as any)._light

export const litPlugin: Plugin = {
  name: 'lit', order: -6,
  install(g) { const L = (g as any)._light = new Light(g); g.lit = (at) => L.at(at) },
  sceneEnd(g) { lightOf(g).reset() },
}
