// Things to climb, swing on, grind along and rise in: ladders, ropes, poles, bars, rails and updrafts; and things to lift and throw.
import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Matrix4, Mesh, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { fail, pickNamed } from '../core/errors'
import { clamp, toVec, type Place, type Tint } from '../core/math'
import { Body } from '../physics/physics'
import { finishSculpt, Maker } from '../render/sculpt'
import { Drawn } from '../world/level/pool'
import type { Knob } from './motion/move'
import { gearOf, type Bar, type Climbable, type Track } from './skills'
import { t } from '../ui/lines'

let serial = 0
const _v = new Vector3(), tags = (t: string | string[] | undefined, own: string) => [own, ...(typeof t === 'string' ? [t] : t ?? [])]

export interface LadderOptions {
  /** Its foot. In side-scrollers a little behind the line the hero walks on: [4, 0, -0.4]. */
  at: Place
  /** Metres it reaches up. Let it end level with the floor above. */
  h: number
  /** The way it faces, in radians. Default 0: towards +Z, with the wall behind it. */
  rot?: number
  /** Metres wide. Default 0.8. */
  width?: number
  /** 'wood', 'metal', 'rope' or 'vines'. */
  style?: 'wood' | 'metal' | 'rope' | 'vines'
  color?: Tint
  tag?: string | string[]
}
const LADDERS = { wood: ['#a9713f', '#c08a52', 'wood'], metal: ['#8d98a5', '#b9c3cd', 'metal'], rope: ['#c9a873', '#a9713f', 'wood'], vines: ['#4f8f3a', '#6fb34a', 'grass'] } as const
export function makeLadder(g: Game, o: LadderOptions): Entity {
  const style = o.style ?? 'wood', [rail, rung, sound] = pickNamed(LADDERS as Record<string, readonly [string, string, string]>, style, 'style', 'g.ladder'), h = o.h, w = o.width ?? 0.8; if (!(h > 0.5)) fail(`g.ladder: h is ${h}.`, 'Give the metres it reaches up, at least 1: g.ladder({ at: [4, 0, -0.4], h: 5 }).')
  const draw = () => {
    const m = new Maker(3); m.paint(o.color ?? rail, style === 'metal' ? 'metal' : 'wood'); const n = Math.max(2, Math.round(h / 0.36)), soft = style === 'rope' || style === 'vines'
    if (style === 'vines') { for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * w * 1.15, p: [number, number, number][] = []; for (let k = 0; k <= 8; k++) p.push([x + Math.sin(k * 1.7 + i * 2.1) * 0.07, h * k / 8, Math.sin(k * 2.3 + i) * 0.04]); m.tube(p, 0.03, 6) } m.paint(rung); for (let i = 0; i < h * 16; i++) { const a = m.rng.next(), b = m.rng.next(), c = m.rng.next(); m.ball(0.1 + c * 0.07, 7).scale(1, 0.45, 1.3).turn(c * 6, 0.6 + a, 0).at((a - 0.5) * w * 1.3, b * h, 0.05 + c * 0.07) } return finishSculpt(m, { shade: 0.3 }, 6) }
    for (const s of [-1, 1]) { if (soft) { const p: [number, number, number][] = []; for (let k = 0; k <= 8; k++) p.push([s * w / 2 + Math.sin(k * 2 + s) * 0.015, h * k / 8, 0]); m.tube(p, 0.035, 7) } else m.box(0.09, h + 0.12, 0.11, 0.025).at(s * w / 2, h / 2 + 0.04, 0) }
    m.paint(o.color ? '#f4ead8' : rung, style === 'metal' ? 'metal' : 'wood'); for (let i = 0; i < n; i++) m.cylinder(soft ? 0.04 : 0.035, w + (soft ? 0.1 : 0.02), { bevel: 0.008, sides: 9 }).turn(0, 0, Math.PI / 2 + (soft ? (m.rng.next() - 0.5) * 0.08 : 0)).at(0, (i + 0.5) * h / n, 0)
    return finishSculpt(m, {}, 6)
  }
  const e = new Drawn(g, { pos: o.at, rot: o.rot ?? 0, tag: tags(o.tag, 'ladder'), name: 'ladder' }, `ladder:${style},${h},${w},${o.color ?? ''}`, draw); e.data.surface = sound
  const every = h / rungs(h), c: Climbable = { e, kind: 'climb', h, out: new Vector3(Math.sin(o.rot ?? 0), 0, Math.cos(o.rot ?? 0)), w, at: (s, out) => out.copy(e.pos).setY(e.pos.y + s), every, first: every / 2 }; gearOf(g).climb.push(c); return e
}
/** How many a ladder of that height has. */
const rungs = (h: number) => Math.max(2, Math.round(h / 0.36))

export interface PoleOptions {
  /** Its foot. */
  at: Place
  /** Metres it reaches up. */
  h: number
  /** How thick it is, from its middle, in metres. Default 0.05. */
  r?: number
  color?: Tint
  tag?: string | string[]
}
/** An upright pole: jump at it, climb, go round it, slide down, stand on its top. */
export function makePole(g: Game, o: PoleOptions): Entity {
  const { h, r = 0.05 } = o; if (!(h > 1)) fail(`g.pole: h is ${h}.`, 'Give the metres it reaches up, at least 1: g.pole({ at: [4, 0], h: 5 }).'); if (!(r > 0.01 && r < 0.4)) fail(`g.pole: r is ${r}.`, 'Give the metres from its middle to its side: 0.05 is a pole for hands, 0.2 a trunk.')
  const e = new Drawn(g, { pos: o.at, tag: tags(o.tag, 'pole'), name: 'pole' }, `pole:${h},${r},${o.color ?? ''}`, () => {
    const m = new Maker(5); m.paint(o.color ?? '#ffc23d', 'paint'); m.cylinder(r, h, { sides: 14, bevel: 0.01 }).at(0, h / 2); m.paint('#4a5260', 'metal'); m.cylinder(r * 1.7, 0.07, { sides: 14 }).at(0, h - 0.035); m.cylinder(r + 0.14, 0.09, { top: r + 0.09, sides: 16 }).at(0, 0.045); return finishSculpt(m, { shade: 0.2 }, 6)
  }); solid(g, e, [[0, h / 2, 0, h / 2, r]]); hold(g, { e, kind: 'pole', long: h, half: r, rise: 0, every: 0 }); return e
}

export interface BarsOptions {
  /** Metres wide. Default 0.9. */
  w?: number
  /** Metres from one bar to the next. Default 0.45. */
  every?: number
  /** Posts down to the ground. Default true. */
  posts?: boolean
  color?: Tint
  tag?: string | string[]
}
/** A ladder overhead: jump up to it, and go along it hand over hand. */
export function makeBars(g: Game, from: Place, to: Place, o: BarsOptions): Entity {
  const a = over(from, 'g.bars from'), b = over(to, 'g.bars to'), x = b.x - a.x, z = b.z - a.z, long = Math.hypot(x, z), w = o.w ?? 0.9; if (!(long > 0.6)) fail(`g.bars: it is ${long.toFixed(2)} metres long.`, 'Give both ends: g.bars([0, 2.6, 0], [0, 2.6, 6]).')
  const n = Math.max(2, Math.round(long / clamp(o.every ?? 0.45, 0.2, 0.8))), rise = b.y - a.y, tip = Math.atan2(rise, long), full = Math.hypot(long, rise), rot = Math.atan2(x, z), legs = o.posts === false ? [] : [0, 1].flatMap((k) => posts(g, a, rot, w / 2, rise * k, long * k))
  const e = new Drawn(g, { pos: [a.x, a.y, a.z], rot, tag: tags(o.tag, 'bars'), name: 'bars' }, `bars:${++serial}`, () => {
    const m = new Maker(5); m.paint(o.color ?? '#ffc23d', 'paint'); for (let i = 0; i <= n; i++) m.cylinder(0.02, w, { sides: 9, bevel: 0 }).turn(0, 0, Math.PI / 2).at(0, rise * i / n, long * i / n)
    m.paint('#4a5260', 'metal'); for (const s of [-1, 1]) m.box(0.06, 0.08, full + 0.12, 0.012).turn(-tip).at(s * w / 2, rise / 2, long / 2); for (const [px, y, pz, deep] of legs) m.cylinder(0.045, deep, { sides: 9, bevel: 0 }).at(px, y - deep / 2, pz); return finishSculpt(m, { shade: 0.2 }, 6)
  }); solid(g, e, legs.map(([px, y, pz, deep]) => [px, y - deep / 2, pz, deep / 2, 0.045])); hold(g, { e, kind: 'bars', long, half: w / 2, rise, every: long / n }); return e
}

export interface BarOptions {
  /** Its middle: [x, y, z]. A little higher than hands reach from the ground makes him jump for it. */
  at: Place
  /** Metres wide. Default 2. */
  w?: number
  /** The way he looks who swings on it, in radians. Default 0: towards +Z, and back. */
  rot?: number
  /** Posts down to the ground. Default true. */
  posts?: boolean
  color?: Tint
  tag?: string | string[]
}
/** One bar to swing round: jump at it, push with the swing, and let go with a jump at the right moment. */
export function makeBar(g: Game, o: BarOptions): Entity {
  const at = over(o.at, 'g.bar at'), w = o.w ?? 2; if (!(w > 0.5)) fail(`g.bar: w is ${w}.`, 'Give the metres it is wide, at least 0.6: g.bar({ at: [0, 3, 6], w: 2 }).'); const legs = o.posts === false ? [] : posts(g, at, o.rot ?? 0, w / 2, 0, 0)
  const e = new Drawn(g, { pos: [at.x, at.y, at.z], rot: o.rot ?? 0, tag: tags(o.tag, 'bar'), name: 'bar' }, `bar:${++serial}`, () => {
    const m = new Maker(5); m.paint(o.color ?? '#ffc23d', 'paint'); m.cylinder(0.024, w, { sides: 12, bevel: 0 }).turn(0, 0, Math.PI / 2); m.paint('#4a5260', 'metal'); for (const s of [-1, 1]) m.ball(0.06).at(s * w / 2, 0, 0); for (const [px, y, pz, deep] of legs) { m.cylinder(0.05, deep, { sides: 10, bevel: 0 }).at(px, y - deep / 2, pz); m.cylinder(0.16, 0.07, { sides: 12 }).at(px, y - deep + 0.035, pz) } return finishSculpt(m, { shade: 0.2 }, 6)
  }); solid(g, e, legs.map(([px, y, pz, deep]) => [px, y - deep / 2, pz, deep / 2, 0.05])); hold(g, { e, kind: 'bar', long: 0, half: w / 2, rise: 0, every: 0 }); return e
}
const hold = (g: Game, b: Bar) => { b.e.data.surface = 'metal'; gearOf(g).bars.push(b) }
/** What hangs over people needs to be told how high. */
function over(p: Place, where: string) { if (Array.isArray(p) && p.length === 2) fail(`${where}: how high does it hang?`, 'Give [x, y, z], with y its height: 2.6 makes a grown person jump for it.'); return toVec(p, new Vector3(), undefined, where) }
/** Where posts go down to the ground, on both sides of something that stands at a place and is turned: x, y and z of their tops as it has them, and how long they are. */
function posts(g: Game, at: Vector3, rot: number, side: number, y: number, z: number): [number, number, number, number][] {
  g.physics.flush(); const c = Math.cos(rot), s = Math.sin(rot); return [-side, side].flatMap((x) => { const top = at.y + y, floor = g.physics.ground(at.x + x * c + z * s, at.z + z * c - x * s, top - 0.3)?.y; return floor === undefined || top - floor > 14 ? [] : [[x, y, z, top - floor] as [number, number, number, number]] })
}
/** Gives e a body of upright posts: x, y and z of the middle of each, half its length and half its width. Cameras look past them. */
function solid(g: Game, e: Entity, list: readonly (readonly [number, number, number, number, number])[]) { if (list.length) e.body = new Body(g.physics, e, { body: 'static' }, list.map(([x, y, z, half, r]) => g.physics.R.ColliderDesc.cylinder(half, r).setTranslation(x, y, z))) }

export interface RopeOptions {
  /** Where it hangs from: [x, y, z]. */
  at: Place
  /** Metres it hangs down. Default 5. */
  h?: number
  /** Swings under whoever holds it. Default true. */
  swing?: boolean
  /** 'rope', 'vine' or 'chain'. */
  style?: 'rope' | 'vine' | 'chain'
  tag?: string | string[]
}
/** A rope that hangs, swings and carries one at a time. */
export class Rope extends Entity {
  /** How far it leans to x and z, in radians, and how fast that changes. */ readonly swing = { x: 0, z: 0, vx: 0, vz: 0, rider: undefined as Entity | undefined, pushX: 0, pushZ: 0, held: 0 }
  private geo = new BufferGeometry(); private drawn = [NaN, 0, 0, 0, 0]; private readonly up = new Matrix4()
  /** @internal A place for hands and feet: where it hangs from, and y up along it. */ readonly line: Knob = { e: this, matrix: (drawn) => {
    const { swing: s, drawn: d } = this, x = Math.sin(drawn ? d[0] : s.x), z = Math.sin(drawn ? d[1] : s.z), y = Math.sqrt(Math.max(0.05, 1 - x * x - z * z)), l = Math.hypot(x, y, z), a = -x / l, b = y / l, c = -z / l, k = Math.hypot(a, b) || 1, p = drawn ? this._ob.position : this.pos
    return this.up.set(b / k, a, -a * c / k, p.x, -a / k, b, -b * c / k, p.y, 0, c, k, p.z, 0, 0, 0, 1).elements
  } }
  constructor(g: Game, readonly o: RopeOptions, readonly h: number) {
    if (!(h > 0.5)) fail(`g.rope: h is ${h}.`, 'Give the metres it hangs down, at least 1.'); if (Array.isArray(o.at) && o.at.length === 2) fail('g.rope was not told how high it hangs.', 'Give at: [x, y, z], with y the height of its upper end: g.rope({ at: [5, 9, 0], h: 5 }).'); const at = toVec(o.at, new Vector3(), undefined, 'g.rope at'); super(g, { pos: [at.x, at.y, at.z], tag: tags(o.tag, 'rope'), name: 'rope' }); const style = pickNamed({ rope: '#c9a06a', vine: '#5d9440', chain: '#8b96a3' } as Record<string, string>, o.style ?? 'rope', 'style', 'g.rope')
    const n = 18, k = 7, idx: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + (j + 1) % k; idx.push(a, b, a + k, b, b + k, a + k) } this.geo.setIndex(idx); this.geo.setAttribute('position', new Float32BufferAttribute(new Float32Array((n + 1) * k * 3), 3)); this.geo.setAttribute('normal', new Float32BufferAttribute(new Float32Array((n + 1) * k * 3), 3))
    const m = new Mesh(this.geo, g.mat({ color: style, rough: o.style === 'chain' ? 0.35 : 0.9, metal: o.style === 'chain' ? 0.8 : 0 })); m.castShadow = true; m.frustumCulled = false; this._ob.add(m); const knob = new Maker(1); knob.paint(style); knob.ball(0.13).at(0, 0, 0); const end = finishSculpt(knob, {}, 4); end.name = 'end'; this._ob.add(end)
  }
  /** One step of the swing. */
  update = (dt: number) => {
    const s = this.swing, G = this.g.physics.gravity / this.h, ride = s.rider?.alive ? 1 : 0; for (const [a, v, p] of [['x', 'vx', 'pushX'], ['z', 'vz', 'pushZ']] as const) {
      // Pushing with the swing makes it grow, pushing against it brakes; it never goes over the top.
      s[v] += (-G * Math.sin(s[a]) + (ride ? s[p] * G * 0.42 * (s[p] * s[v] >= 0 ? 1 : 1.6) : 0)) * dt; s[v] *= Math.exp(-(ride ? 0.12 : 0.9) * dt); if (this.o.swing === false) s[v] *= 0.8; s[a] += s[v] * dt; if (Math.abs(s[a]) > 1.15) { s[a] = Math.sign(s[a]) * 1.15; s[v] *= -0.1 }
    } s.pushX = s.pushZ = 0
  }
  at(d: number, out: Vector3) { const s = this.swing, x = Math.sin(s.x), z = Math.sin(s.z); return out.set(this.pos.x + x * d, this.pos.y - d * Math.sqrt(Math.max(0.05, 1 - x * x - z * z)), this.pos.z + z * d) }
  /** @internal */ _place(alpha: number) {
    super._place(alpha); if (!this.geo) return; const s = this.swing, t = this.g.time, idle = s.rider ? 0 : 0.02, sx = s.x + s.vx * (alpha - 1) / 60 + Math.sin(t * 0.9 + this.id) * idle, sz = s.z + s.vz * (alpha - 1) / 60, bx = clamp(-s.vx * 0.1, -0.2, 0.2), bz = clamp(-s.vz * 0.1, -0.2, 0.2), d = this.drawn, tight = s.rider ? Math.min(this.h - 0.05, s.held + 1.2) : 0; if (Math.abs(d[0] - sx) + Math.abs(d[1] - sz) + Math.abs(d[2] - bx) + Math.abs(d[3] - bz) + Math.abs(d[4] - tight) < 1e-4) return; d[0] = sx; d[1] = sz; d[2] = bx; d[3] = bz; d[4] = tight
    const P = this.geo.attributes.position.array as Float32Array, N = this.geo.attributes.normal.array as Float32Array, H = this.h, x = Math.sin(sx), z = Math.sin(sz), y = Math.sqrt(Math.max(0.05, 1 - x * x - z * z)), vine = this.o.style === 'vine', chain = this.o.style === 'chain'; let q = 0, ex = 0, ey = 0, ez = 0
    for (let i = 0; i <= 18; i++) { const u = i / 18, r = (vine ? 0.045 + 0.02 * Math.sin(i * 2.7) : chain ? 0.035 + 0.03 * (i % 2) : 0.045), loose = Math.max(0, u * H - tight), b = tight ? 1.6 * loose * loose / (H - tight) /* tight down to his feet, and what is below them comes after */ : 4 * u * (1 - u) * H * 0.5 + (u > 0.9 ? (u - 0.9) * H * -2 : 0), cx = x * u * H + bx * b, cy = -y * u * H, cz = z * u * H + bz * b; ex = cx; ey = cy; ez = cz; for (let j = 0; j < 7; j++) { const a = j / 7 * 6.2832 + i * 0.5, nx = Math.cos(a), nz = Math.sin(a); P[q] = cx + nx * r; P[q + 1] = cy; P[q + 2] = cz + nz * r; N[q] = nx; N[q + 1] = 0; N[q + 2] = nz; q += 3 } }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true; this._ob.children[1].position.set(ex, ey, ez)
  }
  /** @internal */ _dispose() { this.geo.dispose() }
}

export interface RailOptions {
  /** Metres per second it settles at on the level. Default 9. Slopes make it faster and slower. */
  speed?: number
  /** A line to hang from with both hands, instead of a rail to stand on. */
  hang?: boolean
  /** Joins the last point to the first. */
  closed?: boolean
  /** Default gold for rails, grey for lines. */
  color?: Tint
  /** Posts down to the ground. Default true. */
  posts?: boolean
  tag?: string | string[]
}
export function makeRail(g: Game, points: Place[], o: RailOptions): Entity {
  if (!Array.isArray(points) || points.length < 2) fail('g.rail needs at least two points.', 'Example: g.rail([[0, 3, 0], [8, 4, 0], [16, 2, 0]]).')
  const pts = points.map((p) => toVec(p, new Vector3(), (x, z) => g.groundAt(x, z) + 0.8, 'g.rail')), curve = new CatmullRomCurve3(pts, !!o.closed, 'centripetal'), length = curve.getLength(); if (!(length > 0.5)) fail(`g.rail: its points lie within ${length.toFixed(2)} metres.`, 'Give points along the way: g.rail([[0, 3, 0], [8, 4, 0], [16, 2, 0]]).'); const n = Math.max(4, Math.ceil(length / 0.3)); curve.arcLengthDivisions = n * 3; curve.updateArcLengths()
  const list = Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(i / n)), step = length / n, lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity); for (const p of list) { lo.min(p); hi.max(p) }
  const draw = () => {
    const m = new Maker(5), P = list.map((p) => [p.x - pts[0].x, p.y - pts[0].y, p.z - pts[0].z] as [number, number, number]), r = o.hang ? 0.03 : 0.075; m.paint(o.color ?? (o.hang ? '#5b636e' : '#ffc23d'), 'metal'); m.tube(P, r, 9); for (const e of o.closed ? [] : [P[0], P[n]]) m.ball(o.hang ? 0.1 : 0.13).at(...e)
    if (o.posts !== false) { m.paint('#4a5260', 'metal'); const every = Math.max(1, Math.round((o.hang ? length : 5) / step)), first = o.hang || o.closed ? 0 : Math.min(Math.round(1.2 / step), n >> 2); for (let i = first; i <= n - (o.closed ? every / 2 : 0); i += every) { const p = list[i], y = g.physics.ground(p.x, p.z, p.y - 0.2)?.y; if (y === undefined || p.y - y > 14) continue; m.cylinder(0.055, p.y - y, { bevel: 0, sides: 8 }).at(P[i][0], P[i][1] - (p.y - y) / 2 - r, P[i][2]); m.cylinder(0.16, 0.08, { sides: 12 }).at(P[i][0], P[i][1] - (p.y - y) + 0.04, P[i][2]) } }
    return finishSculpt(m, { shade: 0.2 }, 4)
  }
  g.physics.flush(); const at = pts[0], e = new Drawn(g, { pos: [at.x, at.y, at.z], tag: tags(o.tag, 'rail'), name: 'rail' }, `rail:${++serial}`, draw, 900); e.data.surface = 'metal'
  const look = (s: number) => { const u = o.closed ? ((s / step) % n + n) % n : clamp(s / step, 0, n - 1e-6), i = Math.floor(u); return [i, u - i] as const }
  const t: Track = { e, hang: !!o.hang, closed: !!o.closed, length, lo, hi, points: list, step, speed: o.speed ?? 9, at(s, out) { const [i, f] = look(s); return out.lerpVectors(list[i], list[i + 1], f) }, along(s, out) { const [i] = look(s); return out.copy(list[i + 1]).sub(list[i]).normalize() } }
  gearOf(g).rails.push(t); return e
}

export interface UpdraftOptions {
  /** Foot of the rising air. */
  at: Place
  /** Metres it rises. Default 8. */
  h?: number
  /** Radius. Default 1.6. */
  r?: number
  /** Metres per second it lifts a glider. Default 6. */
  power?: number
  /** Seconds it blows, and seconds it rests. Default always. */
  on?: number
  off?: number
  color?: Tint
  tag?: string | string[]
}
export function makeUpdraft(g: Game, o: UpdraftOptions): Entity {
  const h = o.h ?? 8, r = o.r ?? 1.6, power = o.power ?? 6; if (!(h > 0) || !(r > 0)) fail(`g.updraft: h is ${h} and r is ${r}.`, 'Give the metres it rises and its radius: g.updraft({ at: [4, 0], h: 8, r: 1.6 }).'); const e = new Entity(g, { pos: o.at, tag: tags(o.tag, 'updraft'), name: 'updraft' }), count = 22, geo = new BufferGeometry(), pos = new Float32Array(count * 12), idx: number[] = [], rnd = Array.from({ length: count }, (_, i) => [i * 2.399, Math.sqrt((i + 0.5) / count), (i * 0.618) % 1, 0.8 + (i * 0.37) % 0.5]); for (let i = 0; i < count; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
  geo.setIndex(idx); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); const mat = g.mat({ color: o.color ?? '#ffffff', glow: o.color ?? '#e8f7ff', power: 0.8, opacity: 0.32 } as any).clone(); mat.side = 2; mat.depthWrite = false; const m = new Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 5; e._ob.add(m); let blow = 1, t = 0
  e.update = (dt) => {
    if (o.off) { const c = (o.on ?? 2) + o.off; blow = g.time % c < (o.on ?? 2) ? 1 : 0 } if (!blow) return
    for (const w of g.entities as any[]) { if (!w.alive || !w.mover || w.parent) continue; const x = w.pos.x - e.pos.x, z = w.pos.z - e.pos.z, y = w.pos.y - e.pos.y; if (x * x + z * z > r * r || y < -0.5 || y > h) continue; const k = clamp((h - y) / 1.5, 0.05); if (w.skills?.glide) w.skills.lift = power * k; if (w.doing !== 'glide' && !w.grounded) w.vel.y += g.physics.gravity * 0.55 * dt }
  }
  const show = (dt: number) => { t += dt; m.visible = blow > 0 && e.alive; if (!m.visible) return; const cam = g.camera.three.position, a = Math.atan2(cam.x - e.pos.x, cam.z - e.pos.z), cx = Math.cos(a) * 0.02, cz = -Math.sin(a) * 0.02, p = geo.attributes.position.array as Float32Array; rnd.forEach(([q, d, f, s], i) => { const u = (f + t * power * 0.12 * s) % 1, x = Math.sin(q + u * 1.2) * d * r * 0.9, z = Math.cos(q + u * 1.2) * d * r * 0.9, y = u * h, l = Math.min(0.9, h * 0.12) * Math.sin(u * Math.PI); const k = i * 12; p[k] = x - cx; p[k + 1] = y; p[k + 2] = z - cz; p[k + 3] = x + cx; p[k + 4] = y; p[k + 5] = z + cz; p[k + 6] = x - cx; p[k + 7] = y + l; p[k + 8] = z - cz; p[k + 9] = x + cx; p[k + 10] = y + l; p[k + 11] = z + cz }); geo.attributes.position.needsUpdate = true }; show.of = e; g.frame(show)
  return e
}

let canopy: BufferGeometry | undefined
/** The cloth people glide under: seven bowed panels, 1 metre wide. */
function cloth() {
  if (canopy) return canopy; const pos: number[] = [], col: number[] = [], idx: number[] = [], n = 14, m = 4
  for (let i = 0; i < n; i++) { const light = (i >> 1) % 2, base = pos.length / 3; for (const u of [i / n, (i + 1) / n]) for (let j = 0; j <= m; j++) { const x = u * 2 - 1, v = j / m - 0.5, y = 0.3 * (1 - x * x) - 0.32 * v * v * (1 + x * x) - 0.05 * v - (Math.abs(x) > 0.99 ? 0.03 : 0); pos.push(x * 0.5, y, v * 0.5 * (1 - 0.35 * x * x)); col.push(light ? 1 : 0.0, light ? 1 : 0, light ? 1 : 0) } for (let j = 0; j < m; j++) { const a = base + j, b = base + m + 1 + j; idx.push(a, b, a + 1, b, b + 1, a + 1) } }
  canopy = new BufferGeometry(); canopy.setAttribute('position', new Float32BufferAttribute(pos, 3)); canopy.setAttribute('color', new Float32BufferAttribute(col, 3)); canopy.setIndex(idx); canopy.computeVertexNormals(); return canopy
}
interface Glider { mesh: Mesh; bar: Mesh; open: number }
const gliders = new WeakMap<Entity, Glider>()
/** Opens and folds the glider of a person. Only for looks. */
export function showGlider(g: Game, e: any, dt: number) {
  const on = e.skills.state === 'glide' && e.skills.glider !== false; let x = gliders.get(e); if (!on && !x) return
  if (!x) {
    const geo = cloth().clone(), c = new Color(e.skills.glider ?? e.player?.color ?? '#ff8a4c'), w = new Color('#fff6e2'), a = geo.attributes.color; for (let i = 0; i < a.count; i++) { const k = a.getX(i) > 0.5 ? w : c; a.setXYZ(i, k.r, k.g, k.b) }
    const mat = (g.mat({ color: '#ffffff', rough: 0.85 }) as any).clone(); mat.vertexColors = true; mat.side = 2; const mesh = new Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false; mesh.userData.noCollide = true; mesh.name = 'glider'; const bar = made(3, (k) => { k.paint('#4a3a2c', 'cloth'); for (const s of [-1, 1]) for (const z of [-0.13, 0.13]) k.tube([[s * 0.2, 0, 0], [s * 0.42, 0.24, z]], 0.004, 4); k.paint('#d8b04a', 'metal'); k.cylinder(0.011, 0.46, { sides: 9 }).turn(0, 0, Math.PI / 2) }); e.pivot.add(mesh, bar); gliders.set(e, x = { mesh, bar, open: 0 })
  }
  x.open += ((on ? 1 : 0) - x.open) * (1 - Math.exp(-(on ? 13 : 20) * dt)); const k = x.open, H = e.height, t = g.time; x.mesh.visible = k > 0.03; x.mesh.scale.set(H * 1.35 * k, H * (1.1 + Math.sin(t * 9) * 0.03) * (0.4 + 0.6 * k), H * 1.5 * k); x.mesh.position.set(0, H * (e._reach + 0.02), 0.08 * H); x.bar.visible = x.mesh.visible; x.bar.scale.setScalar(H * k); x.bar.position.set(0, H * (e._reach - GLIDES), 0.08 * H); const roll = on ? e.skills.tilt : 0; x.bar.rotation.z = roll; x.mesh.rotation.set(-0.12 + Math.sin(t * 2.6) * 0.03, 0, roll + Math.sin(t * 1.9) * 0.02)
}

/** So much lower than he reaches is the bar under a cloth, and the one under the wheel on a line: shares of his height, and metres. */
export const GLIDES = 0.075, HANGS = 0.12
const made = (soft: number, build: (k: Maker) => void) => { const k = new Maker(soft); build(k); const m = finishSculpt(k, {}, 4) as unknown as Mesh; m.userData.noCollide = true; return m }
const lines = new WeakMap<Entity, Mesh>()
/** What he hangs on under a line: a wheel with a bar for both hands. Somebody whose arms are shorter than its head has a strap, which it holds before its face. */
export function showWheel(g: Game, e: any) {
  const on = e.skills?.state === 'zip' && e.alive, S = e._strap; let m = lines.get(e); if (!on) { if (m) m.visible = false; return }
  if (!m) { m = made(3, (k) => { if (S) { k.paint('#4a3a2c', 'cloth'); for (const s of [-1, 1]) k.tube([[s * 0.012, 0, 0], [s * 0.05, -0.5, 0], [s * 0.012, -1, 0]], 0.02, 6) } else { k.paint('#ffc23d', 'paint'); k.cylinder(0.014, 0.56, { sides: 9 }).turn(0, 0, Math.PI / 2).at(0, -HANGS, 0); k.box(0.03, HANGS + 0.05, 0.05, 0.01).at(0, -HANGS / 2, 0) } k.paint('#d8b04a', 'metal'); k.cylinder(0.075, 0.05, { sides: 14 }).turn(0, 0, Math.PI / 2).at(0, 0.04, 0) }); m.name = 'wheel'; e.pivot.add(m); lines.set(e, m) }
  m.visible = true; if (!S) { m.position.set(0, e.height * e._reach, 0); return } const a = e.pivot.worldToLocal(e.part('left', _v)), up = e.height * S; m.position.set(0, up, a.z); m.scale.set(1, Math.max(0.05, up - a.y + 0.1), 1)
}

export interface CarryOptions {
  /** Said on the prompt. Default 'Lift'. */
  label?: string
  /** Metres per second it is thrown forward. Default 10. 0 puts it down. */
  throw?: number
  /** Damage to whom it hits when thrown. Default 0. */
  damage?: number
  /** Speed of whoever carries it, 0..1. Default 0.8. */
  pace?: number
  /** Runs when it is lifted, and when it is thrown. */
  lift?: (who: any, self: any) => void
  thrown?: (who: any, self: any) => void
}
interface Load { e: Entity; who: any; o: CarryOptions; t: number; size: number; told: boolean; was: number }
const loads = new WeakMap<Game, Load[]>()
export const loadsOf = (g: Game) => { let l = loads.get(g); if (!l) loads.set(g, l = []); return l }
export function makeCarry(g: Game, e: Entity, o: CarryOptions) {
  if (!(e instanceof Entity)) fail('g.carry() needs an entity first.', "Example: g.carry(g.prop('barrel', { pos: [2, 0], body: 'dynamic' }), { damage: 20 }).")
  if (e.body?.kind !== 'dynamic') fail(`g.carry(): ${e.label} is not loose, so it cannot fall or fly.`, "Make it with body: 'dynamic'.")
  let flies = 0; e.on('touch', (x) => { if (o.damage && g.time < flies && x?.maxHp > 0 && x !== e.data.$by) { x.hurt(o.damage, { from: e.data.$by, push: 5, kind: 'thrown' }); flies = 0 } })
  e.data.$lift = (who: any) => { if (!loadsOf(g).some((l) => l.who === who || l.e === e)) { lift(g, e, who, o); o.lift?.(who, e) } } // a hook puts it into his hands
  g.use(e, { label: o.label ?? t`Lift` /* button: a box or a barrel, max 14 */, when: (who) => !loadsOf(g).some((l) => l.who === who || l.e === e), run: (who) => { lift(g, e, who, o); o.lift?.(who, e) } }); e.on('$thrown', () => { flies = g.time + 1.6; o.thrown?.(e.data.$by, e) })
}
function lift(g: Game, e: Entity, who: any, o: CarryOptions) {
  const b = e.body!, box = b.colliders[0]?.shape as any, size = box?.halfExtents ? Math.max(box.halfExtents.x, box.halfExtents.y) : box?.radius ?? 0.35; for (const c of b.colliders) c.setEnabled(false); g.physics.dirty = true; who.pace *= o.pace ?? 0.8; loadsOf(g).push({ e, who, o, t: 0, size, told: false, was: o.pace ?? 0.8 }); e.data.$by = who; g.sfx?.('pickup', { at: e, volume: 0.4 }); if (who.can?.('carry')) who.play('carry', { upper: true, loop: true }); who.bump?.(-3); who.emit('lift', e)
}
/** Holds what is carried in front of or above its bearer. Runs after everything has moved. */
export function stepLoads(g: Game, dt: number) {
  const list = loadsOf(g); for (let i = list.length - 1; i >= 0; i--) {
    const l = list[i], { e, who: w } = l; l.t += dt; const p = w.player, front = !!w.can?.('carry'), gone = !w.alive || !e.alive || w.parent, go = !gone && l.t > 0.15 && p && !p.data.$use && g.inputs.index.has('interact') && p.input.pressed('interact', 0.15)
    if (p && !l.told && l.t > 0.05 && !p.data.$use) { l.told = true; g.emit('usable', p, { entity: e, label: l.o.throw === 0 ? t`Put down` /* button: what somebody carries, max 14 */ : t`Throw` /* button: what somebody carries, max 14 */, action: 'interact' }) }
    const f = _v.set(Math.sin(w.yaw), 0, Math.cos(w.yaw)), k = Math.min(1, l.t / 0.16)
    if (!gone && !go) { const r = front ? w.radius + l.size * 0.9 : 0, y = front ? w.height * 0.52 : w.height + l.size + 0.05 + (w.mover?.lift ?? 0); e.pos.set(e.pos.x + (w.pos.x + f.x * r - e.pos.x) * k, e.pos.y + (w.pos.y + y - e.pos.y) * k, e.pos.z + (w.pos.z + f.z * r - e.pos.z) * k); e.yaw = w.yaw; e.vel.set(0, 0, 0); e.body?.spin.set(0, 0, 0); continue }
    list.splice(i, 1); w.pace /= l.was; if (front) w.stop?.(undefined); if (p) g.emit('usable', p, null); if (!e.alive) continue
    for (const c of e.body?.colliders ?? []) c.setEnabled(true); g.physics.dirty = true; const v = go ? l.o.throw ?? 10 : 0, d = v ? w.radius + l.size * 0.6 : w.radius + l.size + 0.15; e.pos.set(w.pos.x + f.x * d, w.pos.y + (v ? w.height * 0.75 : l.size + 0.05), w.pos.z + f.z * d); e._snap(); e.vel.copy(f).multiplyScalar(v); if (v) { e.vel.y = 4.2; e.vel.addScaledVector(w.vel, 0.6); if (w.can?.('throw')) w.play('throw', { upper: true, speed: 1.6 }); g.sfx?.('whoosh', { at: e, volume: 0.5 }); w.bump?.(3); e.emit('$thrown', w); w.emit('throw', e) }
  }
}
