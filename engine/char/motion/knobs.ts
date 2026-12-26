// Places for hands on things: latches, levers, wheels, lids, whatever g.use names. How a thing is worked is told by its game, or guessed from
// the words on its prompt, from its name and from its parts; where hands go is found on its shape as it was made, so it is the same on every
// machine whatever pictures have moved since. While it is drawn the place goes with the part that it is on.
import { Box3, Matrix4, Quaternion, Vector3, type BufferAttribute, type Mesh, type Object3D } from 'three'
import type { Entity } from '../../core/entity'
import { wrapAngle } from '../../core/math'
import { Prop } from '../../world/props'
import type { Character } from '../character'
import { gripDrawn, wayDrawn } from './limbs'
import type { Grip, Knob, V3 } from './move'

const _m = new Matrix4(), _q = new Quaternion(), _v = new Vector3()
/** Where a grip on a point or a line is in the world as the rules have it. For the picture: gripDrawn in limbs.ts. */
export function gripPlace(g: Grip, out: Vector3): Vector3 {
  out.set(g.at.x, g.at.y, g.at.z); const h = g.host; if (!h) return out; if ('matrix' in h) return out.applyMatrix4(_m.fromArray(h.matrix(false)))
  for (let e: Entity | undefined = h; e; e = e.parent) out.applyQuaternion(e.quat).add(e.pos); return out
}
/** Which way something of a grip points in the world: its out, or its along. */
export function gripWay(g: Grip, way: V3, out: Vector3): Vector3 {
  out.set(way.x, way.y, way.z); const h = g.host; if (!h) return out; if ('matrix' in h) return out.transformDirection(_m.fromArray(h.matrix(false)))
  for (let e: Entity | undefined = h; e; e = e.parent) out.applyQuaternion(e.quat); return out
}
/** A place of the world as a grip that moves with the thing it is on. */
export function gripOn(host: Entity | undefined, kind: Grip['kind'], palm: Grip['palm'], at: V3, out: V3, along?: V3): Grip {
  const into = (v: V3, place: boolean): V3 => { inside(host, _v.set(v.x, v.y, v.z), place); return { x: _v.x, y: _v.y, z: _v.z } }
  return { host, kind, palm, at: into(at, true), out: into(out, false), along: along && into(along, false) }
}
/** A way of the world as the thing has it: what a grip that is filled in on every frame needs for its out. */
export function wayOn(host: Entity | undefined, way: V3, to: V3): V3 { inside(host, _v.set(way.x, way.y, way.z), false); to.x = _v.x; to.y = _v.y; to.z = _v.z; return to }
function inside(e: Entity | undefined, v: Vector3, place: boolean) { if (!e) return; inside(e.parent, v, place); if (place) v.sub(e.pos); v.applyQuaternion(_q.copy(e.quat).invert()) }

// ---- how a thing is worked ----
/** How hands work a thing; each is a move of that name (sets/hands.ts). What a game does not say is guessed from the thing and from the words on its prompt. */
export type How = 'button' | 'lever' | 'valve' | 'crank' | 'pump' | 'key' | 'cord' | 'plate' | 'door' | 'drawer' | 'chest' | 'take' | 'put' | 'work' | 'read' | 'knock' | 'touch' | 'talk' | 'sit' | 'push'
/** What the words on a prompt say, the first that fits. 'open' depends on the thing. */
const SAYS: readonly (readonly [RegExp, How | 'open'])[] = [
  [/\b(talk|speak|ask|greet|chat|trade|buy|sell|shop|hire|pay|bribe)\b/, 'talk'], [/\bknock\b/, 'knock'], [/\b(unlock|key)\b/, 'key'], [/\b(valve|tap|wheel)\b/, 'valve'], [/\b(crank|winch|wind)\b/, 'crank'], [/\bpump\b/, 'pump'], [/\b(bell|cord|rope|chain|curtain)\b/, 'cord'], [/\b(lever|pull)\b/, 'lever'],
  [/\b(drawer|cupboard|cabinet|locker|fridge|wardrobe)\b/, 'drawer'], [/\b(chest|lid|coffin|safe)\b/, 'chest'], [/\b(door|gate|hatch|enter|leave|exit)\b/, 'door'], [/\b(press|button|call|ring|start|activate|switch|power|turn (on|off)|code|play)\b/, 'button'], [/\b(sit|rest)\b/, 'sit'],
  [/\b(read|note|letter|book|map|sign|look|examine|inspect|study)\b/, 'read'], [/\b(take|pick|grab|collect|loot|gather|get|steal|harvest|catch)\b/, 'take'], [/\b(put|place|drop|insert|fit|plug|load|hang|set|give|feed|fill|pour)\b/, 'put'], [/\bopen\b/, 'open'],
  [/\b(cook|stir|work|repair|fix|mend|build|forge|brew|craft|mix|clean|wash|search|dig|chop|mine|plant|water|heal|help|free|untie|tie|cut|saw|light|kindle|relight|burn|charge)\b/, 'work'],
]
/** Parts of a model by the names that they have, for each way of working it, and the way they speak for by themselves. */
const PARTS: Partial<Record<How, RegExp>> = { valve: /wheel|valve|tap/, crank: /crank/, pump: /pump/, button: /button|knob|cap/, chest: /^lid|cover/, drawer: /drawer|tray/, door: /^door|leaf|gate/, cord: /cord|rope|chain|bell/, key: /key|lock/, lever: /lever|arm|handle|stick|switch/ }
/** Where such a part has another name, it is one of these. */
const ALSO: Partial<Record<How, RegExp>> = { valve: PARTS.lever, crank: /wheel|handle|arm/, pump: PARTS.lever, button: PARTS.lever, chest: /door|top/, drawer: /door|lid/, door: /lid/, cord: PARTS.lever, lever: /crank|pump/ }

/** A part as it was made: how big, in its own axes, where in the thing, and its end that is farthest from what it turns about. */
interface Piece { box: Box3; rest: Matrix4; tip: Vector3 }
interface Shape { box: Box3; pieces: Map<string, Piece> }
const shapes = new WeakMap<Entity, Shape>(), alike = new Map<string, Shape>(), _box = new Box3()
/** What a thing looks like, in metres and its own axes, as it was made: nothing here may hang on what pictures have moved since. */
function shapeOf(e: Entity): Shape {
  let s = shapes.get(e); if (s) return s; const p = e instanceof Prop ? e : undefined, key = p && `${p._like}|${e.scale.toArray().join()}`; if (key && (s = alike.get(key))) { shapes.set(e, s); return s }
  const root = p ? p._made() : e._ob, undo = new Matrix4(), pieces = new Map<string, Piece>(), box = new Box3(), size = e.data.$size as [number, number, number] | undefined; if (p) { root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.copy(e.scale); root.updateMatrixWorld(true) } else { e._true(); undo.compose(e.pos, e.quat, ONE).invert() }
  const over = (o: Object3D, back: Matrix4, to: Box3) => { o.traverse((x) => { const g = (x as Mesh).geometry; if (!g || (x as Mesh).userData.noCollide || /_lod\d$/.test(x.name)) return; g.boundingBox ?? g.computeBoundingBox(); to.union(_box.copy(g.boundingBox!).applyMatrix4(_m.multiplyMatrices(back, x.matrixWorld))) }); return to }
  over(root, undo, box); if (box.isEmpty()) { const [w, h, d] = size ?? [0.3, 0.3, 0.3]; box.set(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2)) }
  root.traverse((o) => { if (!o.name || o === root || /_lod\d$/.test(o.name) || !Object.values(PARTS).some((r) => r.test(o.name.toLowerCase()))) return; const back = new Matrix4().copy(o.matrixWorld).invert(), b = over(o, back, new Box3()); if (!b.isEmpty()) pieces.set(o.name, { box: b, rest: new Matrix4().multiplyMatrices(undo, o.matrixWorld), tip: tipOf(o, back) }) })
  shapes.set(e, s = { box, pieces }); if (key) alike.set(key, s); return s
}
/** The far end of a part: the middle of what lies there. */
function tipOf(o: Object3D, back: Matrix4) {
  const all: Vector3[] = []; let far = 0; o.traverse((x) => { const a = (x as Mesh).geometry?.attributes.position; if (!a) return; const m = new Matrix4().multiplyMatrices(back, x.matrixWorld), every = Math.max(1, Math.floor(a.count / 600)); for (let i = 0; i < a.count; i += every) { const v = new Vector3().fromBufferAttribute(a as BufferAttribute, i).applyMatrix4(m); all.push(v); far = Math.max(far, v.length()) } })
  const way = new Vector3(); for (const v of all) if (v.length() > 0.97 * far) way.add(v); if (way.lengthSq() < 1e-8) return new Vector3(); way.normalize(); const end = new Vector3(); let n = 0; for (const v of all) if (v.dot(way) > 0.8 * far) { end.add(v); n++ } return n ? end.divideScalar(n) : way.multiplyScalar(far)
}
/** Metres from a place on a thing, on a way out of it over the ground, at which somebody of this width stands clear of it. All seen from the thing. */
export function clearOf(e: Entity, at: V3, way: V3, wide: number): number {
  const { min, max } = shapeOf(e).box; let far = Infinity; for (const k of ['x', 'z'] as const) { const a = min[k] - wide, b = max[k] + wide; if (at[k] <= a || at[k] >= b) return 0; if (Math.abs(way[k]) > 1e-3) far = Math.min(far, ((way[k] > 0 ? b : a) - at[k]) / way[k]) } return isFinite(far) ? far : 0
}
const pieceFor = (s: Shape, how: How): string | undefined => { for (const r of [PARTS[how], ALSO[how]]) if (r) for (const n of s.pieces.keys()) if (r.test(n.toLowerCase())) return n; return undefined }

/** How a thing is worked, if the game does not say: by the words on its prompt, else by what it is called, else by the parts it has. */
export function guess(e: Entity, label = ''): How {
  const said = label.toLowerCase(), called = `${e.name} ${[...e.tags].join(' ')}`.toLowerCase().replace(/[_\d]+/g, ' '), by = (text: string) => SAYS.find(([r]) => r.test(text))?.[1], one = by(said); if (e.actor) return one === 'talk' || !one || one === 'open' ? 'talk' : one === 'take' || one === 'work' || one === 'put' ? one : 'touch'
  if (one && one !== 'open' && !(one === 'lever' && /\bpull\b/.test(said) && !/lever/.test(said))) return one; const { pieces } = shapeOf(e); for (const [how, r] of Object.entries(PARTS)) for (const n of pieces.keys()) if (r.test(n.toLowerCase())) return how as How
  const two = by(called); return two && two !== 'open' && two !== 'talk' ? two : one === 'open' ? /box|crate|barrel|bag|sack/.test(called) ? 'chest' : 'touch' : one ?? 'touch'
}

/** A part of a thing as a place: it goes where the picture has it; for the rules it stands as it was made, turned and moved with the thing. */
export class PartKnob implements Knob {
  private ob?: Object3D; protected readonly m = new Matrix4()
  constructor(readonly e: Entity, readonly name: string, protected readonly rest: Matrix4) {}
  /** The part itself, once it stands by itself in the scene. Until something moves it a batch may draw it. */ get object(): Object3D | undefined { let o = this.ob; for (; o; o = o.parent!) if (o === this.e._ob) return this.ob; return this.ob = this.e._ob.getObjectByName(this.name) }
  matrix(drawn: boolean): ArrayLike<number> {
    const { e, m, rest } = this, ob = drawn && this.name ? this.object : undefined; if (ob) { ob.updateWorldMatrix(true, false); return m.copy(ob.matrixWorld).elements }
    if (drawn) { e._ob.updateWorldMatrix(true, false); _s.setFromMatrixScale(e._ob.matrixWorld); return m.copy(e._ob.matrixWorld).scale(_s.set(1 / _s.x, 1 / _s.y, 1 / _s.z)).multiply(rest).elements } m.copy(rest); for (let x: Entity | undefined = e; x; x = x.parent) m.premultiply(_m.compose(x.pos, x.quat, ONE)); return m.elements
  }
}
/** A hand on the rim of a wheel. As that turns the hand goes with it, until it is far from where it lies well: then it comes back over the rim, while the other one holds. */
export class RimKnob extends PartKnob {
  /** Where it holds the wheel, in radians on it. */ private on = NaN; private from = 0; private t = 1; private last = NaN; mate?: RimKnob; private readonly turned = new Matrix4()
  /** hub, out and r: the middle of the wheel, which way it faces, and how far the rim is from there, in the space of the part. home: where the hand lies well, in radians to the left of up, seen from him. */
  constructor(e: Entity, name: string, rest: Matrix4, private readonly hub: Vector3, private readonly out: Vector3, private readonly r: number, private readonly home: number) { super(e, name, rest) }
  override matrix(drawn: boolean): ArrayLike<number> {
    // Up and left as he sees them, in the world: so that is where the hand lies however the wheel is turned.
    const m = _m2.fromArray(super.matrix(drawn)), hub = _a.copy(this.hub).applyMatrix4(m), n = _b.copy(this.out).transformDirection(m), up = _c.set(0, 1, 0).addScaledVector(n, -n.y); if (up.lengthSq() < 0.01) up.set(0, 0, 1).addScaledVector(n, -n.z); up.normalize(); const left = _d.crossVectors(n, up), scale = _s.setFromMatrixColumn(m, 0).length()
    let at = this.home, lift = 0; if (drawn) {
      // How the wheel is turned: a mark on it, seen from its middle.
      const mark = _e.set(Math.abs(this.out.x) < 0.7 ? 1 : 0, Math.abs(this.out.x) < 0.7 ? 0 : 1, 0).transformDirection(m), spin = Math.atan2(mark.dot(left), mark.dot(up)), { clock, alpha } = this.e.g, now = (clock.tick + alpha) / 60, dt = this.last === this.last ? Math.min(0.1, Math.max(0, now - this.last)) : 0; this.last = now; if (this.on !== this.on) this.on = this.home - spin
      const off = wrapAngle(this.on + spin - this.home); if (this.t >= 1 && Math.abs(off) > 0.75 && !(this.mate && this.mate.t < 1)) { this.t = 0; this.from = off } if (this.t < 1) { this.t = Math.min(1, this.t + dt / 0.18); const k = this.t * this.t * (3 - 2 * this.t); at = this.home + this.from * (1 - k) - Math.sign(this.from) * 0.55 * k; lift = 4 * k * (1 - k) * 0.06; this.on = at - spin } else at = this.home + off
    }
    // z out of the wheel, x along its rim.
    const c = Math.cos(at), s = Math.sin(at), spoke = _e.copy(up).multiplyScalar(c).addScaledVector(left, s), rim = _f.copy(left).multiplyScalar(c).addScaledVector(up, -s); return this.turned.makeBasis(rim, _g.crossVectors(n, rim), n).setPosition(hub.addScaledVector(spoke, this.r * scale + lift * 0.4).addScaledVector(n, 0.02 + lift)).elements
  }
}
/** The hand on something small that it turns: a key, a knob. */
export class TwistKnob implements Knob {
  private readonly m = new Matrix4(); /** Radians to the right that it has been turned. */ turn = 0
  constructor(readonly e: Entity, private readonly on: Grip) {}
  matrix(drawn: boolean): ArrayLike<number> { const at = _a, out = _b; if (drawn) { gripDrawn(this.on, at); wayDrawn(this.on, this.on.out, out) } else { gripPlace(this.on, at); gripWay(this.on, this.on.out, out) } const z = out.normalize(), x = _c.set(0, 1, 0).cross(z); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize().applyAxisAngle(z, -this.turn); return this.m.makeBasis(x, _d.crossVectors(z, x), z).setPosition(at).elements }
}
const ONE = new Vector3(1, 1, 1), _m2 = new Matrix4(), _s = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3(), _f = new Vector3(), _g = new Vector3()

// ---- hands on it ----
/** Where hands go on a thing: one place, or one for each hand. */
export interface Spot { left: Grip; right: Grip; /** It takes both hands. */ both: boolean; /** The part that moves, and which way it does: radians about an axis of the thing, or metres along it. */ part?: PartKnob; axis?: Vector3; by?: number; slides?: boolean }
const grip = (host: Grip['host'], palm: Grip['palm'], at: Vector3, out: Vector3, along?: Vector3): Grip => ({ host, kind: 'point', palm, at: xyz(at), out: xyz(out), along: along && xyz(along) }), xyz = (v: Vector3): V3 => ({ x: v.x, y: v.y, z: v.z })
/** The axis along which a box is thinnest, and the ends of it. */
const thin = (b: Box3) => { const s = b.getSize(_s); return s.x < s.y && s.x < s.z ? 'x' : s.z <= s.y ? 'z' : 'y' }
/**
 * Finds where his hands go. him: the place of his shoulders, seen from the thing in its own axes, in metres; feet: how high it is on; tall: how high his shoulders are over that. mark: the place that the game names.
 */
export function spotOn(e: Entity, how: How, him: Vector3, feet: number, tall: number, mark?: readonly number[]): Spot {
  const s = shapeOf(e), { box } = s, name = mark ? undefined : pieceFor(s, how), piece = name !== undefined ? s.pieces.get(name)! : undefined, part = piece && new PartKnob(e, name!, piece.rest), size = box.getSize(new Vector3()), mid = box.getCenter(new Vector3()), high = feet + 0.8 * tall
  const side = () => { const d = new Vector3(him.x - mid.x, 0, him.z - mid.z); return Math.abs(d.x) / Math.max(0.1, size.x) > Math.abs(d.z) / Math.max(0.1, size.z) ? new Vector3(Math.sign(d.x) || 1, 0, 0) : new Vector3(0, 0, Math.sign(d.z) || 1) }
  /** Which way he is, seen from the part, and that along one of its own axes. */
  const own = piece && new Matrix4().copy(piece.rest).invert(), seen = own && him.clone().applyMatrix4(own), one = (g: Grip, more: Partial<Spot> = {}): Spot => ({ left: g, right: g, both: false, part, ...more })
  if (e.actor) { const c = e as Character, y = (c.alive ? 0.76 : 0.16) * (c.height ?? 1.7), d = new Vector3(him.x, 0, him.z).normalize(); return one(grip(e, 'flat', d.clone().multiplyScalar(0.55 * (c.radius ?? 0.3)).setY(y), d)) }
  if (mark) { const at = new Vector3(mark[0], mark[1], mark[2]), out = him.clone().sub(at).setY(0).normalize(); return one(grip(e, how === 'lever' || how === 'crank' || how === 'pump' || how === 'cord' ? 'bar' : 'flat', at, out, UP)) }
  if (piece && (how === 'lever' || how === 'crank' || how === 'pump' || how === 'cord')) {
    // Round the end of it, with the thumb towards its tip. It goes down, or if it stands upright towards him.
    const stick = piece.tip.clone(), long = stick.length() || 0.1, way = stick.clone().normalize(), at = way.clone().multiplyScalar(0.94 * long), from = seen!.clone().sub(at), out = from.addScaledVector(way, -from.dot(way)).normalize(), tip = way.clone().transformDirection(piece.rest), flat = side(), down = how === 'crank' ? flat : Math.abs(tip.y) > 0.75 ? new Vector3().crossVectors(tip, flat) : new Vector3().crossVectors(tip, UP).negate()
    if (how === 'crank') {
      // The arm of a crank is long, its handle shorter and across it: that is what the hand is round, and what it turns about.
      const b = piece.box.getSize(new Vector3()), [, k] = (['x', 'y', 'z'] as const).slice().sort((p, q) => b[p] - b[q]), a = new Vector3().setComponent('xyz'.indexOf(k), 1), hand = stick.clone(); hand[k] -= Math.sign(stick[k]) * 0.4 * b[k]; return one(grip(part, 'bar', hand, from.copy(seen!).sub(hand).addScaledVector(a, -from.dot(a)).normalize(), a), { axis: a.clone().transformDirection(piece.rest), by: Math.PI * 3 })
    } return one(grip(part, 'bar', at, out, way), { axis: down.normalize(), by: Math.min(1, 0.42 / (long * new Vector3().setFromMatrixColumn(piece.rest, 0).length())) })
  }
  if (how === 'valve') {
    const b = piece?.box ?? box, a = piece ? thin(b) : undefined, hub = b.getCenter(new Vector3()), out = piece ? new Vector3().setComponent('xyz'.indexOf(a!), 1) : side(), w = b.getSize(new Vector3()); if (out.dot((seen ?? him).clone().sub(hub)) < 0) out.negate(); if (!piece) hub.addScaledVector(out, 0.5 * Math.abs(out.dot(w)))
    const r = 0.5 * Math.min(...(['x', 'y', 'z'] as const).filter((k) => Math.abs(out[k]) < 0.5).map((k) => w[k])) * (piece ? 0.95 : 0.8), rest = piece?.rest ?? new Matrix4(), rim = (home: number) => new RimKnob(e, name ?? '', rest, hub, out, r, home), L = rim(1.05), R = rim(-1.05); L.mate = R; R.mate = L; const Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0), O = new Vector3()
    return { left: grip(L, 'bar', O, Z, X), right: grip(R, 'bar', O, Z, X), both: r * new Vector3().setFromMatrixColumn(rest, 0).length() > 0.09, part, axis: out.clone().transformDirection(rest), by: -Math.PI * 2 }
  }
  if (piece && how === 'chest') {
    // The edge across from the hinge, one hand near each corner.
    const b = piece.box, w = b.getSize(new Vector3()), far = Math.abs(b.max.z) > Math.abs(b.min.z) ? 1 : -1, z = far > 0 ? b.max.z : b.min.z, x = Math.min(0.24, 0.32 * w.x), y = b.min.y + 0.35 * w.y, at = (k: number) => grip(part, 'hook', new Vector3(b.min.x + w.x / 2 + k * x, y, z), new Vector3(0, -0.5, far), new Vector3(1, 0, 0)), left = seen!.z * far > 0 ? 1 : -1 // whoever stands before it has +x on his right
    return { left: at(-far * left), right: at(far * left), both: w.x > 0.3, part, axis: new Vector3(1, 0, 0).transformDirection(piece.rest), by: -1.7 * far }
  }
  if (piece && (how === 'button' || how === 'drawer' || how === 'door' || how === 'key')) {
    const b = piece.box, w = b.getSize(new Vector3()), c = b.getCenter(new Vector3()), a = how === 'door' || how === 'drawer' && w.x < 0.8 * w.y ? (w.x < w.z ? 'x' : 'z') : how === 'drawer' ? 'z' : thin(b), out = new Vector3().setComponent('xyz'.indexOf(a), 1); if (out.dot(seen!.clone().sub(c)) < 0) out.negate(); const at = c.clone(); at[a] = out[a] > 0 ? b.max[a] : b.min[a]
    if (how === 'door' || how === 'drawer' && w.x < 0.8 * w.y) { const k = a === 'z' ? 'x' : 'z'; at[k] = Math.abs(b.max[k]) > Math.abs(b.min[k]) ? b.max[k] - 0.09 : b.min[k] + 0.09; at.y = Math.min(b.max.y - 0.1, Math.max(b.min.y + 0.1, high - 0.12 - new Vector3().setFromMatrixPosition(piece.rest).y)); return one(grip(part, 'bar', at, out, UP), { axis: UP, by: 1.7 * -Math.sign(at[k] * out[a]) * (a === 'z' ? 1 : -1) }) }
    return one(grip(part, how === 'drawer' ? 'hook' : how === 'key' ? 'bar' : 'flat', at, out, how === 'button' ? undefined : new Vector3(1, 0, 0)), { slides: true, axis: out.clone().transformDirection(piece.rest), by: how === 'drawer' ? 0.34 : how === 'button' ? -Math.min(0.05, 0.5 * w[a]) : 0 })
  }
  // The thing itself: on top of what is low, else on the side where he stands, at the height of his hands.
  const reach = how === 'knock' ? feet + tall : how === 'cord' ? feet + 1.2 * tall : high, n = side(), low = box.max.y < feet + 0.88 * tall, at = new Vector3(Math.min(box.max.x, Math.max(box.min.x, him.x)), Math.min(box.max.y - 0.03, Math.max(box.min.y + 0.03, reach)), Math.min(box.max.z, Math.max(box.min.z, him.z)))
  if (how === 'plate') return one(grip(e, 'flat', new Vector3(mid.x, box.max.y, mid.z), UP)); if (how === 'lever' || how === 'pump' || how === 'cord') return one(grip(e, 'bar', new Vector3(mid.x, Math.min(box.max.y - 0.06, reach), mid.z), n, UP))
  if (how === 'chest' || how === 'work' || (how === 'take' || how === 'put') && Math.min(size.x, size.z) > 0.28) {
    // Both hands, side by side as he stands before it: on its rim, or on its sides if it is no wider than that.
    const l = new Vector3(n.z, 0, -n.x).negate(), w = Math.abs(l.dot(size)), small = w < 0.55, x = small ? w / 2 : 0.2, edge = new Vector3(mid.x, low ? box.max.y - (small ? Math.min(0.12, size.y / 2) : 0) : at.y, mid.z).addScaledVector(n, 0.5 * Math.abs(n.dot(size)) * (low ? 0.6 : 1)), out = (k: number) => small ? l.clone().multiplyScalar(k) : low ? UP.clone() : n.clone(); return { left: grip(e, 'flat', edge.clone().addScaledVector(l, x), out(1)), right: grip(e, 'flat', edge.clone().addScaledVector(l, -x), out(-1)), both: true }
  }
  if (low) return one(grip(e, how === 'take' ? 'loose' : 'flat', new Vector3(at.x, box.max.y - (how === 'take' ? Math.min(0.05, size.y / 2) : 0), at.z).lerp(new Vector3(mid.x, box.max.y - (how === 'take' ? Math.min(0.05, size.y / 2) : 0), mid.z), Math.max(size.x, size.z) < 0.4 ? 1 : 0.2), UP))
  // A round trunk, a statue: where its body is, as the physics has it.
  const world = at.clone().addScaledVector(n, 0.3).applyQuaternion(e.quat).add(e.pos); let best = 0.6; for (const c of e.actor ? [] : e.body?.colliders ?? []) { const q = c.projectPoint(world, true); if (!q || q.isInside) continue; const d = Math.hypot(q.point.x - world.x, q.point.y - world.y, q.point.z - world.z); if (d < best && d > 1e-3) { best = d; at.set(q.point.x, q.point.y, q.point.z).sub(e.pos).applyQuaternion(_q.copy(e.quat).invert()); n.copy(world).sub(q.point as Vector3).setY(0).normalize().applyQuaternion(_q) } }
  return one(grip(e, how === 'key' || how === 'drawer' ? 'bar' : how === 'knock' ? 'fist' : how === 'take' ? 'loose' : 'flat', at, n, how === 'key' || how === 'drawer' ? UP : undefined))
}
const UP = new Vector3(0, 1, 0)
