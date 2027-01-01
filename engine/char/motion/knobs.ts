// Places for hands on things: latches, levers, wheels, lids, whatever g.use names. How a thing is worked is told by its game, or guessed from
// the words on its prompt, from its name and from its parts; where hands go is found on its shape as it was made, so it is the same on every
// machine whatever pictures have moved since. While it is drawn the place goes with the part that it is on.
import { Box3, Matrix4, Quaternion, Vector3, type BufferAttribute, type Mesh, type Object3D } from 'three'
import type { Entity } from '../../core/entity'
import { Prop } from '../../world/props'
import type { Character } from '../character'
import type { Grip, Knob, V3 } from './move'

const _m = new Matrix4(), _q = new Quaternion(), _v = new Vector3(), _l = new Vector3()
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
export type How = 'button' | 'lever' | 'valve' | 'crank' | 'pump' | 'key' | 'cord' | 'plate' | 'door' | 'gate' | 'drawer' | 'chest' | 'take' | 'put' | 'work' | 'read' | 'look' | 'knock' | 'touch' | 'talk' | 'sit' | 'push' | 'lift' | 'lie' | 'lean' | 'kneel' | 'chop' | 'mine' | 'hammer' | 'dig' | 'sweep' | 'pour' | 'plant' | 'pluck' | 'eat' | 'drink' | 'give' | Both | 'ride' | 'guitar' | 'drums' | 'saw' | 'fish'
/** What the hand before his eyes does for it in first person (kit/view.ts), also for moves that are made by name: hero.do('wave'). Nothing for what needs no hand. */
const SEEN: Record<string, string | undefined> = { door: 'open', gate: 'open', drawer: 'open', chest: 'open', lever: 'open', valve: 'open', crank: 'open', cord: 'open', button: 'press', key: 'press', pump: 'push', plate: undefined, touch: 'push', knock: 'push', work: 'push', put: 'give', give: 'give', talk: 'wave', wave: 'wave', beckon: 'wave', point: 'point', look: undefined, sit: undefined, lie: undefined, lean: undefined, kneel: undefined, nod: undefined, shake: undefined, fives: 'five', fived: 'five', shakes: 'shake', shaken: 'shake' }
export const seenOf = (how: string) => how in SEEN ? SEEN[how] : 'take'
/** What takes two: each is a move of that name with somebody (sets/two.ts), and these words on a prompt speak of it. */
export type Both = 'hug' | 'high_five' | 'handshake' | 'help_up' | 'carry' | 'shoulder' | 'lead' | 'leg_up' | 'boost' | 'hand_up' | 'take_hand' | 'pet' | 'tackle' | 'throw'
const BOTH: readonly (readonly [RegExp, Both])[] = [
  [/\b(hug|embrace|cuddle|comfort)\b/, 'hug'], [/\bhigh.?five\b/, 'high_five'], [/\bshake hands\b/, 'handshake'], [/\b(help|get|lift)\b.*\bup\b|\b(revive|wake)\b/, 'help_up'], [/\bpull\b.*\bup\b|\bhand up\b|\breach down\b/, 'hand_up'], [/\b(take|grab) (the|his|her|that) hand\b/, 'take_hand'], [/\bleg up\b/, 'leg_up'], [/\bboost\b/, 'boost'], [/\bshoulder\b/, 'shoulder'],
  [/\b(carry|piggyback|pick up)\b/, 'carry'], [/\b(take|hold) hands?\b|\b(lead|guide)\b/, 'lead'], [/\b(pet|stroke|pat|groom)\b/, 'pet'], [/\btackle\b/, 'tackle'], [/\b(throw|flip)\b/, 'throw'],
]
/** What he does with all of him, or with somebody: that he also does when one looks through his eyes, where of all else only a hand is seen. */
export const WHOLE = new Set<string>([...BOTH.map(([, how]) => how), 'ride', 'guitar', 'drums', 'fish'])
/** What the words on a prompt say, the first that fits. 'open' depends on the thing. */
const SAYS: readonly (readonly [RegExp, How | 'open'])[] = [
  [/\b(talk|speak|ask|greet|chat|trade|buy|sell|shop|hire|pay|bribe)\b/, 'talk'], [/\bknock\b/, 'knock'], [/\b(unlock|key)\b/, 'key'], [/\b(valve|tap|wheel)\b/, 'valve'], [/\b(crank|winch|wind)\b/, 'crank'], [/\bpump\b/, 'pump'], [/\b(bell|cord|rope|chain|curtain)\b/, 'cord'], [/\b(lever|pull)\b/, 'lever'],
  [/\b(drawer|cupboard|cabinet|locker|fridge|wardrobe)\b/, 'drawer'], [/\b(chest|lid|coffin|safe|hatch|trapdoor)\b/, 'chest'], [/\b(lift|raise|heave)\b.*\b(gate|grate|shutter|portcullis|barrier)\b/, 'gate'], [/\b(door|gate|enter|leave|exit)\b/, 'door'], [/\b(press|button|call|ring|start|activate|switch|power|turn (on|off)|code|play)\b/, 'button'], [/\b(sleep|lie|nap|to bed)\b/, 'lie'], [/\b(sit|rest)\b/, 'sit'], [/\b(kneel|pray)\b/, 'kneel'], [/\blean\b/, 'lean'],
  [/\b(read|note|letter|book|map|sign)\b/, 'read'], [/\b(look|see|watch|examine|inspect|study)\b/, 'look'], [/\b(take|pick|grab|collect|loot|gather|get|steal|catch)\b/, 'take'], [/\b(harvest|pluck|reap)\b/, 'pluck'], [/\b(chop|fell|split)\b/, 'chop'], [/\bmine\b/, 'mine'], [/\bsaw\b/, 'saw'], [/\b(fish|angle)\b/, 'fish'], [/\b(dig|bury|shovel)\b/, 'dig'], [/\b(hammer|forge|nail)\b/, 'hammer'], [/\b(sweep|mop|rake)\b/, 'sweep'], [/\bwater\b/, 'pour'], [/\b(plant|sow)\b/, 'plant'], [/\b(eat|bite)\b/, 'eat'], [/\bdrink\b/, 'drink'],
  [/\b(put|place|drop|insert|fit|plug|load|hang|set|give|feed|fill|pour)\b/, 'put'], [/\b(open|close|shut)\b/, 'open'],
  [/\b(cook|stir|work|repair|fix|mend|build|forge|brew|craft|mix|clean|wash|search|dig|chop|mine|plant|water|heal|help|free|untie|tie|cut|saw|light|kindle|relight|burn|charge)\b/, 'work'],
]
/** Parts of a model by the names that they have, for each way of working it, and the way they speak for by themselves. */
const CORD = /cord|rope|chain/
const PARTS: Partial<Record<How, RegExp>> = { valve: /wheel|valve|tap/, crank: /crank/, pump: /pump/, button: /button|knob|cap/, chest: /^lid|cover|hatch|trapdoor/, drawer: /drawer|tray/, door: /^door|leaf|gate/, gate: /gate|grate|shutter|portcullis/, cord: /cord|rope|chain|bell/, key: /key|lock/, lever: /lever|arm|handle|stick|switch/ }
/** Where such a part has another name, it is one of these. */
const ALSO: Partial<Record<How, RegExp>> = { valve: PARTS.lever, crank: /wheel|handle|arm/, pump: PARTS.lever, button: PARTS.lever, chest: /door|top/, drawer: /door|lid/, door: /lid/, cord: PARTS.lever, lever: /crank|pump/ }

/** A part as it was made: how big, in its own axes, where in the thing, and its end that is farthest from what it turns about. */
interface Piece { box: Box3; rest: Matrix4; tip: Vector3 }
interface Shape { box: Box3; /** Without the parts that hands move: what stands in his way. */ core: Box3; pieces: Map<string, Piece> }
const shapes = new WeakMap<Entity, Shape>(), alike = new Map<string, Shape>(), _box = new Box3()
/** A prop, or a thing that is drawn with its level, at the origin and as large as it stands there. */
function madeOf(e: Entity): Object3D | undefined { const p = e instanceof Prop, root = p ? e._made() : (e.data.$made as (() => Object3D) | undefined)?.(); if (!root) return; root.position.set(0, 0, 0); root.quaternion.identity(); if (p) root.scale.copy(e.scale); root.updateMatrixWorld(true); return root }
/** What a thing looks like, in metres and its own axes, as it was made: nothing here may hang on what pictures have moved since. */
function shapeOf(e: Entity): Shape {
  let s = shapes.get(e); if (s) return s; const p = e instanceof Prop ? e : undefined, key = p && `${p._like}|${e.scale.toArray().join()}`; if (key && (s = alike.get(key))) { shapes.set(e, s); return s }
  const made = madeOf(e), undo = new Matrix4(); if (!made) { undo.compose(e.pos, e.quat, ONE); for (let x = e.parent; x; x = x.parent) undo.premultiply(_m.compose(x.pos, x.quat, x.scale)); undo.invert() }
  s = made ? shaped(made, undo, e) : e._true((ob) => shaped(ob, undo, e)); shapes.set(e, s); if (key) alike.set(key, s); return s
}
/** The same of what stands somewhere: undo brings it back to the origin. */
function shaped(root: Object3D, undo: Matrix4, e: Entity): Shape {
  const pieces = new Map<string, Piece>(), box = new Box3(), size = e.data.$size as [number, number, number] | undefined
  const over = (o: Object3D, back: Matrix4, to: Box3) => { o.traverse((x) => { const g = (x as Mesh).geometry; if (!g || (x as Mesh).userData.noCollide || /_lod\d$/.test(x.name)) return; g.boundingBox ?? g.computeBoundingBox(); to.union(_box.copy(g.boundingBox!).applyMatrix4(_m.multiplyMatrices(back, x.matrixWorld))) }); return to }
  over(root, undo, box); if (box.isEmpty()) { const [w, h, d] = size ?? [0.3, 0.3, 0.3]; box.set(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2)) }
  root.traverse((o) => { if (!o.name || o === root || /_lod\d$/.test(o.name) || !Object.values(PARTS).some((r) => r.test(o.name.toLowerCase()))) return; const back = new Matrix4().copy(o.matrixWorld).invert(), b = over(o, back, new Box3()); if (!b.isEmpty()) pieces.set(o.name, { box: b, rest: new Matrix4().multiplyMatrices(undo, o.matrixWorld), tip: tipOf(o, back) }) })
  const core = new Box3(), moved = (o: Object3D | null): boolean => !!o && o !== root && (pieces.has(o.name) && !/^(lid|door|drawer|tray)/.test(o.name.toLowerCase()) || moved(o.parent)); if (pieces.size) root.traverse((o) => { if ((o as Mesh).geometry && !(o as Mesh).userData.noCollide && !moved(o)) core.union(_box.copy((o as Mesh).geometry.boundingBox!).applyMatrix4(_m.multiplyMatrices(undo, o.matrixWorld))) })
  return { box, core: core.isEmpty() ? box : core, pieces }
}
/** How big it is, in metres and its own axes, seen from its origin. */
export const boxOf = (e: Entity): Box3 => shapeOf(e).box
/** A loose thing as it lies now, whichever side of it is up: how it would have to be turned in its own axes to stand like that (nothing, if it stands as it was made), its box then, and which way it looks then; level: does it lie flat? */
export interface Lying { turn?: Quaternion; box: Box3; yaw: number; level: boolean }
const lying = new WeakMap<Entity, Lying & { side: number; q: Quaternion }>(), TURNS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => new Quaternion().setFromUnitVectors(new Vector3(x, y, z), new Vector3(0, 1, 0)))
export function lieOf(e: Entity): Lying {
  let l = lying.get(e); if (!l) lying.set(e, l = { box: boxOf(e), yaw: 0, level: true, side: 2, q: new Quaternion() }); const { x, y, z } = _l.set(0, 1, 0).applyQuaternion(_q.copy(e.quat).invert()), a = Math.abs(x), b = Math.abs(y), c = Math.abs(z), side = b >= a && b >= c ? y > 0 ? 2 : 3 : a > c ? x > 0 ? 0 : 1 : z > 0 ? 4 : 5
  l.level = Math.max(a, b, c) > 0.97; if (e.body?.colliders[0]?.shapeType() === 0) { l.turn = l.q.setFromUnitVectors(_l, UP); l.level = true /* a ball has no sides */ } else if (side !== l.side) { l.side = side; l.turn = side === 2 ? undefined : TURNS[side]; l.box = l.turn ? boxOf(e).clone().applyMatrix4(_m.makeRotationFromQuaternion(l.turn)) : boxOf(e) }
  if (l.turn) { _l.set(0, 0, 1).applyQuaternion(_q.copy(l.turn).invert().premultiply(e.quat)); l.yaw = Math.atan2(_l.x, _l.z) } else l.yaw = e.yaw; return l
}
/** A place that was worked out for a thing as it lies, in its own axes. */
export function asMade(g: Grip): Grip { const l = lying.get(g.host as Entity)!; if (l.turn) { _q.copy(l.turn).invert(); for (const v of [g.at, g.out, g.along]) if (v) { _l.set(v.x, v.y, v.z).applyQuaternion(_q); v.x = _l.x; v.y = _l.y; v.z = _l.z } } return g }
/** Where one sits or lies on a thing, as it was made: the middle of its seat, how big that is, and which way whoever sits there looks: away from its back, or 0 if it has none and every side will do. */
export interface Seat { at: Vector3; wide: Vector3; out: Vector3; pillow?: Vector3 }
const seats = new WeakMap<Shape, Seat>()
export function seatOf(e: Entity): Seat {
  const s = shapeOf(e); let S = seats.get(s); if (S) return S; const { box } = s, size = box.getSize(new Vector3()), top = Math.min(0.85, size.y), flat = new Map<number, { a: number; x: number; z: number; y: number; box: Box3 }>(), high: Vector3[] = [], a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
  madeOf(e)?.traverse((o) => {
    const g = (o as Mesh).geometry, P = g?.attributes.position; if (!P || /_lod\d$/.test(o.name)) return; const count = g.index?.count ?? P.count, at = (i: number, v: Vector3) => v.fromBufferAttribute(P as BufferAttribute, g.index ? g.index.getX(i) : i).applyMatrix4(o.matrixWorld)
    for (let i = 0; i + 2 < count; i += 3) { at(i, a); at(i + 1, b); at(i + 2, c); n.subVectors(b, a).cross(_v.subVectors(c, a)); const area = n.length() / 2, y = (a.y + b.y + c.y) / 3 - box.min.y; if (y > 0.18 && y <= top && n.y > 1.6 * area) { const k = Math.round(y / 0.05), f = flat.get(k) ?? { a: 0, x: 0, z: 0, y: 0, box: new Box3() }; f.a += area; f.x += (a.x + b.x + c.x) / 3 * area; f.z += (a.z + b.z + c.z) / 3 * area; f.y += (y + box.min.y) * area; f.box.expandByPoint(a).expandByPoint(b).expandByPoint(c); flat.set(k, f) } high.push(a.clone()) }
  })
  let best: { a: number; x: number; z: number; y: number; box: Box3 } | undefined; for (const f of flat.values()) if (!best || f.a > best.a * 1.15) best = f
  const at = best ? new Vector3(best.x / best.a, best.y / best.a, best.z / best.a) : box.getCenter(new Vector3()).setY(box.min.y + top), wide = (best?.box ?? box).getSize(new Vector3()), back = new Vector3(); let k = 0; for (const v of high) if (v.y > at.y + 0.2) { back.add(v); k++ }
  const out = new Vector3(); if (k > 5) { back.divideScalar(k).sub(at); if (Math.abs(back.x) / wide.x > 0.22 || Math.abs(back.z) / wide.z > 0.22) { if (Math.abs(back.x) / wide.x > Math.abs(back.z) / wide.z) out.x = -Math.sign(back.x); else out.z = -Math.sign(back.z) } }
  // A pillow has a small, nearly level patch above one end of the
  // mattress. A high back or a rail running the length of it does not count.
  let pillow: Vector3 | undefined, area = 0
  const along = wide.x > wide.z ? 'x' : 'z'
  if (best) for (const f of flat.values()) {
    if (f.a < best.a * 0.025 || f.a < area) continue
    const rise = f.y / f.a - at.y
    if (rise < 0.045 || rise > 0.215) continue
    const delta = new Vector3(f.x / f.a - at.x, rise, f.z / f.a - at.z)
    const d = Math.abs(delta[along])
    if (d < 0.21 * wide[along] || d > 0.47 * wide[along] || f.box.max[along] - f.box.min[along] > 0.4 * wide[along]) continue
    pillow = delta; area = f.a
  }
  seats.set(s, S = { at, wide, out, pillow }); return S
}
/** The far end of a part: the middle of what lies there. */
function tipOf(o: Object3D, back: Matrix4) {
  const all: Vector3[] = []; let far = 0; o.traverse((x) => { const a = (x as Mesh).geometry?.attributes.position; if (!a) return; const m = new Matrix4().multiplyMatrices(back, x.matrixWorld), every = Math.max(1, Math.floor(a.count / 600)); for (let i = 0; i < a.count; i += every) { const v = new Vector3().fromBufferAttribute(a as BufferAttribute, i).applyMatrix4(m); all.push(v); far = Math.max(far, v.length()) } })
  const way = new Vector3(); for (const v of all) if (v.length() > 0.97 * far) way.add(v); if (way.lengthSq() < 1e-8) return new Vector3(); way.normalize(); const end = new Vector3(); let n = 0; for (const v of all) if (v.dot(way) > 0.8 * far) { end.add(v); n++ } return n ? end.divideScalar(n) : way.multiplyScalar(far)
}
/** Metres from a place on a thing, on a way out of it over the ground, at which somebody of this width stands clear of it. All seen from the thing. */
export function clearOf(e: Entity, at: V3, way: V3, wide: number): number {
  let { min, max } = shapeOf(e).core; if (e.body?.kind === 'dynamic') { const l = lieOf(e); if (l.turn) { ({ min, max } = l.box); at = _v.set(at.x, at.y, at.z).applyQuaternion(l.turn); way = _l.set(way.x, way.y, way.z).applyQuaternion(l.turn) } } if (Math.abs(way.y) > 0.3) return wide + Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / 2 /* it has tipped over and lies on a side */; let far = Infinity; for (const k of ['x', 'z'] as const) { const a = min[k] - wide, b = max[k] + wide; if (at[k] <= a || at[k] >= b) return 0; if (Math.abs(way[k]) > 1e-3) far = Math.min(far, ((way[k] > 0 ? b : a) - at[k]) / way[k]) } return isFinite(far) ? far : 0
}
const pieceFor = (s: Shape, how: How): string | undefined => { for (const r of [how === 'cord' && CORD, PARTS[how], ALSO[how]]) if (r) for (const n of s.pieces.keys()) if (r.test(n.toLowerCase())) return n; return undefined }

/** How a thing is worked, if the game does not say: by the words on its prompt, else by what it is called, else by the parts it has. */
export function guess(e: Entity, label = ''): How {
  const said = label.toLowerCase(), called = `${e.name} ${[...e.tags].join(' ')}`.toLowerCase().replace(/[_\d]+/g, ' '), by = (text: string) => SAYS.find(([r]) => r.test(text))?.[1], one = by(said); if (e.actor) return BOTH.find(([r]) => r.test(said))?.[1] ?? (/\b(give|hand|feed)\b/.test(said) ? 'give' : one === 'talk' || !one || one === 'open' ? 'talk' : one === 'take' || one === 'work' || one === 'put' ? one : 'touch')
  if (one && one !== 'open' && !(one === 'lever' && /\bpull\b/.test(said) && !/lever/.test(said))) return one; const { pieces } = shapeOf(e); for (const [how, r] of Object.entries(PARTS)) for (const n of pieces.keys()) if (r.test(n.toLowerCase())) return how as How
  const two = by(called); return two && two !== 'open' && two !== 'talk' ? two : one === 'open' ? /box|crate|barrel|bag|sack/.test(called) ? 'chest' : 'touch' : one ?? 'touch'
}

/** The part of a thing that hands have opened, pulled out or down, with how far that is by now, 0 to 1. */ export const opened = new WeakMap<Entity, { readonly k: number }>()
/** Does it stand open, so that the next hand on it shuts it? */ export const ajar = (e: Entity) => (opened.get(e)?.k ?? 0) > 0.5

/** A part of a thing as a place. For the rules it stands as it was made, turned and moved with the thing; the picture has it where it is by now (grips.ts). */
export class PartKnob implements Knob {
  protected readonly m = new Matrix4()
  constructor(readonly e: Entity, readonly name: string, /** From the space of the part to that of the thing. */ readonly rest: Matrix4) {}
  matrix(_drawn: boolean): ArrayLike<number> { const { m } = this; m.copy(this.rest); for (let x: Entity | undefined = this.e; x; x = x.parent) m.premultiply(_m.compose(x.pos, x.quat, ONE)); return m.elements }
}
/** A hand on the rim of a wheel. As that turns the hand goes with it, until it is far from where it lies well: then it comes back over the rim, while the other one holds (grips.ts). */
export class RimKnob extends PartKnob {
  mate?: RimKnob
  /** hub, out and r: the middle of the wheel, which way it faces, and how far the rim is from there, in the space of the part. home: where the hand lies well, in radians to the left of up, seen from him. */
  constructor(e: Entity, name: string, rest: Matrix4, readonly hub: Vector3, readonly out: Vector3, readonly r: number, readonly home: number) { super(e, name, rest) }
  override matrix(drawn: boolean): ArrayLike<number> { return this.rim(_m2.fromArray(super.matrix(drawn)), this.home, 0, this.m) }
  /** The place on it at an angle, lifted off it by so much, for a wheel that is there. z points out of the wheel, x runs along its rim. */
  rim(at: Matrix4, angle: number, lift: number, to: Matrix4): number[] {
    const { n, up, left } = this.sides(at), c = Math.cos(angle), s = Math.sin(angle), spoke = _e.copy(up).multiplyScalar(c).addScaledVector(left, s), rim = _f.copy(left).multiplyScalar(c).addScaledVector(up, -s), far = this.r * _s.setFromMatrixColumn(at, 0).length() + lift * 0.4
    return to.makeBasis(rim, _g.crossVectors(n, rim), n).setPosition(_a.copy(this.hub).applyMatrix4(at).addScaledVector(spoke, far).addScaledVector(n, 0.01 + lift)).elements
  }
  /** Out of it, up and left as he sees it in the world: so that is where the hand lies however the wheel is turned. */
  sides(at: Matrix4) { const n = _b.copy(this.out).transformDirection(at), up = _c.set(0, 1, 0).addScaledVector(n, -n.y); if (up.lengthSq() < 0.01) up.set(0, 0, 1).addScaledVector(n, -n.z); up.normalize(); return { n, up, left: _d.crossVectors(n, up) } }
  /** How far it is turned, by a mark on it. */ spin(at: Matrix4) { const { up, left } = this.sides(at), x = Math.abs(this.out.x) < 0.7, mark = _e.set(x ? 1 : 0, x ? 0 : 1, 0).transformDirection(at); return Math.atan2(mark.dot(left), mark.dot(up)) }
}
/** The hand on something small that it turns: a key, a knob. */
export class TwistKnob implements Knob {
  private readonly m = new Matrix4(); /** Radians to the right that it has been turned. */ turn = 0
  constructor(readonly e: Entity, readonly on: Grip) {}
  matrix(_drawn: boolean): ArrayLike<number> { return this.at(gripPlace(this.on, _a), gripWay(this.on, this.on.out, _b)) }
  at(place: Vector3, out: Vector3): number[] { const z = out.normalize(), x = _c.set(0, 1, 0).cross(z); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize().applyAxisAngle(z, -this.turn); return this.m.makeBasis(x, _d.crossVectors(z, x), z).setPosition(place).elements }
}
const ONE = new Vector3(1, 1, 1), _m2 = new Matrix4(), _s = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3(), _f = new Vector3(), _g = new Vector3()

// ---- hands on it ----
/** Where hands go on a thing: one place, or one for each hand. */
export interface Spot { left: Grip; right: Grip; /** It takes both hands. */ both: boolean; /** The part that moves, and which way it does: radians about an axis of the thing, or metres along it. */ part?: PartKnob; axis?: Vector3; by?: number; slides?: boolean }
const grip = (host: Grip['host'], palm: Grip['palm'], at: Vector3, out: Vector3, along?: Vector3): Grip => ({ host, kind: 'point', palm, at: xyz(at), out: xyz(out), along: along && xyz(along) }), xyz = (v: Vector3): V3 => ({ x: v.x, y: v.y, z: v.z })
/** The axis along which a box is thinnest, and the ends of it. */
const thin = (b: Box3) => { const s = b.getSize(_s); return s.x < s.y && s.x < s.z ? 'x' : s.z <= s.y ? 'z' : 'y' }
/**
 * Finds where his hands go. him: the place of his shoulders, seen from the thing in its own axes, in metres; feet: how high it is on; tall: how high his shoulders are over that. mark: the place that the game names. short: arms are short relative to the whole figure.
 */
export function spotOn(e: Entity, how: How, him: Vector3, feet: number, tall: number, mark?: readonly number[], short = false): Spot {
  const least = (short ? 0.55 : 0.2) * tall
  const s = shapeOf(e), lie = how === 'lift' ? lieOf(e) : undefined, box = lie?.box ?? s.box; if (lie?.turn) him = him.clone().applyQuaternion(lie.turn); const name = mark ? undefined : pieceFor(s, how), piece = name !== undefined ? s.pieces.get(name)! : undefined, part = piece && new PartKnob(e, name!, piece.rest), size = box.getSize(new Vector3()), mid = box.getCenter(new Vector3()), high = feet + 0.8 * tall
  const side = () => { const d = new Vector3(him.x - mid.x, 0, him.z - mid.z); return Math.abs(d.x) / Math.max(0.1, size.x) > Math.abs(d.z) / Math.max(0.1, size.z) ? new Vector3(Math.sign(d.x) || 1, 0, 0) : new Vector3(0, 0, Math.sign(d.z) || 1) }
  /** Which way he is, seen from the part, and that along one of its own axes. */
  const own = piece && new Matrix4().copy(piece.rest).invert(), seen = own && him.clone().applyMatrix4(own), one = (g: Grip, more: Partial<Spot> = {}): Spot => ({ left: g, right: g, both: false, part, ...more })
  if (e.actor) { const c = e as Character, y = (c.alive ? 0.76 : 0.16) * (c.height ?? 1.7), d = new Vector3(him.x, 0, him.z).normalize(); return one(grip(e, 'flat', d.clone().multiplyScalar(0.55 * (c.radius ?? 0.3)).setY(y), d)) }
  if (mark) { const at = new Vector3(mark[0], mark[1], mark[2]), out = him.clone().sub(at).setY(0).normalize(); return one(grip(e, how === 'lever' || how === 'crank' || how === 'pump' || how === 'cord' ? 'bar' : 'flat', at, out, UP)) }
  if (piece && how === 'cord' && CORD.test(name!.toLowerCase())) {
    const { min, max } = piece.box, y = new Vector3().setFromMatrixColumn(piece.rest, 1).y
    if (y > 0 && (max.y - min.y) * y > 0.24) {
      // A hanging rope can be taken anywhere along its length, just above his shoulder.
      const at = piece.box.getCenter(new Vector3()), reach = feet + 1.16 * tall
      at.y = Math.max(min.y + 0.1 / y, Math.min(max.y - 0.1 / y, (reach - piece.rest.elements[13]) / y))
      const out = seen!.clone().sub(at).setY(0).normalize()
      return one(grip(part, 'bar', at, out, UP), { slides: true, axis: UP, by: -0.24 })
    }
  }
  if (piece && (how === 'lever' || how === 'crank' || how === 'pump' || how === 'cord')) {
    // Round the end of it, with the thumb towards its tip. It goes down, or if it stands upright towards him.
    const stick = piece.tip.clone(), long = stick.length() || 0.1, way = stick.clone().normalize(), at = way.clone().multiplyScalar(0.94 * long), from = seen!.clone().sub(at), out = from.addScaledVector(way, -from.dot(way)).normalize(), tip = way.clone().transformDirection(piece.rest), flat = side(), down = how === 'crank' ? flat : Math.abs(tip.y) > 0.75 ? new Vector3().crossVectors(tip, flat) : new Vector3().crossVectors(tip, UP).negate()
    if (how === 'crank') {
      // The arm of a crank is long, its handle shorter and across it: that is what the hand is round, and what it turns about.
      const b = piece.box.getSize(new Vector3()), [, k] = (['x', 'y', 'z'] as const).slice().sort((p, q) => b[p] - b[q]), a = new Vector3().setComponent('xyz'.indexOf(k), 1), hand = stick.clone(); hand[k] -= Math.sign(stick[k]) * 0.4 * b[k]; return one(grip(part, 'bar', hand, from.copy(seen!).sub(hand).addScaledVector(a, -from.dot(a)).normalize(), a), { axis: a.clone().transformDirection(piece.rest), by: Math.PI * 2 })
    } return one(grip(part, 'bar', at, out, way), { axis: down.normalize(), by: Math.min(1, 0.42 / (long * new Vector3().setFromMatrixColumn(piece.rest, 0).length())) })
  }
  if (how === 'valve') {
    const b = piece?.box ?? box, a = piece ? thin(b) : undefined, w = b.getSize(new Vector3())
    const hub = b.getCenter(new Vector3()), out = a ? new Vector3().setComponent('xyz'.indexOf(a), 1) : side()
    if (out.dot((seen ?? him).clone().sub(hub)) < 0) out.negate()
    // A long axle can put the centre of the bounding box behind the rim.
    // Use the plane through the pivot, limited to the part itself.
    if (a) hub[a] = Math.min(b.max[a], Math.max(b.min[a], 0))
    else hub.addScaledVector(out, 0.5 * Math.abs(out.dot(w)))
    const diameter = Math.min(...(['x', 'y', 'z'] as const).filter((k) => Math.abs(out[k]) < 0.5).map((k) => w[k]))
    const r = 0.5 * diameter * (piece ? 0.91 : 0.8), rest = piece?.rest ?? new Matrix4()
    const metres = r * new Vector3().setFromMatrixColumn(rest, 0).length()
    // Reach for the lower half of a wheel whose hub is above the shoulders.
    const rise = hub.clone().applyMatrix4(rest).y - feet - tall
    const home = Math.max(1.05, Math.min(2, 1.45 + 0.7 * rise / Math.max(0.1, metres)))
    const rim = (angle: number) => new RimKnob(e, name ?? '', rest, hub, out, r, angle)
    const L = rim(home), R = rim(-home)
    L.mate = R; R.mate = L
    const Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0), O = new Vector3()
    return { left: grip(L, 'bar', O, Z, X), right: grip(R, 'bar', O, Z, X), both: metres > 0.09, part, axis: out.clone().transformDirection(rest), by: -Math.PI * 2 }
  }
  if (piece && how === 'chest') {
    // The hinge lies at one end of the lid's depth, halfway along its width.
    const b = piece.box, w = b.getSize(new Vector3()), c = b.getCenter(new Vector3())
    const depth = Math.abs(c.x) * w.z > Math.abs(c.z) * w.x + 1e-6 ? 'x' : 'z'
    const across = depth === 'z' ? 'x' : 'z', far = b.max[depth] > -b.min[depth] ? 1 : -1
    const side = depth === 'x' ? 1 : -1, left = side * (seen![depth] * far > 0 ? far : -far)
    const span = Math.min(0.18, 0.32 * w[across]), axis = new Vector3().setComponent(across === 'x' ? 0 : 2, 1)
    const at = (i: number) => {
      const p = c.clone(), out = new Vector3(0, -0.5, 0)
      p[across] += i * span; p[depth] = far > 0 ? b.max[depth] : b.min[depth]; p.y = b.min.y + 0.35 * w.y
      out[depth] = far
      return grip(part, 'hook', p, out, axis)
    }
    return { left: at(left), right: at(-left), both: w[across] > 0.3, part, axis: axis.clone().transformDirection(piece.rest), by: 1.7 * side * far }
  }
  if (how === 'gate') {
    // By its lower edge, a hand on either side of him. It goes up until he can walk through below it.
    const b = piece?.box ?? box, w = b.getSize(new Vector3()), c = b.getCenter(new Vector3()), z = w.x < w.z ? 'x' : 'z', k = z === 'x' ? 'z' : 'x', at = seen ?? him, far = Math.min(0.28, 0.36 * w[k]), x = Math.min(b.max[k] - far, Math.max(b.min[k] + far, at[k])), face = Math.sign(at[z] - c[z]) || 1, left = z === 'z' ? -face : face
    const edge = c.clone().setY(b.min.y); if (piece) edge.applyMatrix4(piece.rest); const y = b.min.y + Math.min(0.3 * w.y, Math.max(0, feet + least - edge.y))
    const place = (s: number) => { const p = c.clone(), out = new Vector3(0, -1, 0); p[k] = x + s * far; p[z] += 0.4 * face * w[z]; p.y = y; out[z] = 0.5 * face; return grip(part ?? e, 'hook', p, out, new Vector3().setComponent('xyz'.indexOf(k), 1)) }
    return { left: place(left), right: place(-left), both: true, part, slides: true, axis: UP, by: feet + 1.5 * tall - edge.y }
  }
  if (piece && (how === 'button' || how === 'drawer' || how === 'door' || how === 'key')) {
    const b = piece.box, w = b.getSize(new Vector3()), c = b.getCenter(new Vector3())
    const swings = how === 'door' || how === 'drawer' && Math.max(w.x, w.z) < 0.8 * w.y
    const a = swings || how === 'drawer' ? (w.x < w.z ? 'x' : 'z') : thin(b)
    const out = new Vector3().setComponent('xyz'.indexOf(a), 1)
    if (out.dot(seen!.clone().sub(c)) < 0) out.negate()
    const at = c.clone(); at[a] = out[a] > 0 ? b.max[a] : b.min[a]
    if (swings) { const k = a === 'z' ? 'x' : 'z'; at[k] = Math.abs(b.max[k]) > Math.abs(b.min[k]) ? b.max[k] - 0.09 : b.min[k] + 0.09; at.y = Math.min(b.max.y - 0.1, Math.max(b.min.y + 0.1, high - 0.12 - new Vector3().setFromMatrixPosition(piece.rest).y)); return one(grip(part, 'bar', at, out, UP), { axis: UP, by: 1.7 * -Math.sign(at[k] * out[a]) * (a === 'z' ? 1 : -1) }) }
    const along = how === 'button' ? undefined : how === 'drawer' && a === 'x' ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)
    return one(grip(part, how === 'drawer' ? 'hook' : how === 'key' ? 'bar' : 'flat', at, out, along), { slides: true, axis: out.clone().transformDirection(piece.rest), by: how === 'drawer' ? 0.34 : how === 'button' ? -Math.min(0.05, 0.5 * w[a]) : 0 })
  }
  // The thing itself: on top of what is low, else on the side where he stands, at the height of his hands.
  const reach = how === 'knock' ? feet + tall : how === 'cord' ? feet + 1.2 * tall : high, n = side(), low = box.max.y < feet + 0.88 * tall, at = new Vector3(Math.min(box.max.x, Math.max(box.min.x, him.x)), Math.min(box.max.y - 0.03, Math.max(box.min.y + 0.03, reach)), Math.min(box.max.z, Math.max(box.min.z, him.z)))
  if (how === 'plate') return one(grip(e, 'flat', new Vector3(mid.x, box.max.y, mid.z), UP)); if (how === 'lever' || how === 'pump' || how === 'cord') return one(grip(e, 'bar', new Vector3(mid.x, Math.min(box.max.y - 0.06, reach), mid.z), n, UP))
  if (how === 'lift') {
    // By its sides, near him and under the middle, the lower the bigger it is; what is small in one hand, from below.
    if (Math.max(size.x, size.y, size.z) < 0.36) {
      const g = grip(e, 'flat', new Vector3(mid.x, box.min.y + 0.01, mid.z), UP.clone().negate())
      g.lift = { kind: 'one', radius: Math.max(0.02, size.y / 2 - 0.01) }
      return one(asMade(g))
    }
    const l = new Vector3(-n.z, 0, n.x), w = Math.abs(l.dot(size)) / 2, deep = Math.abs(n.dot(size)) / 2
    const y = box.min.y + Math.min(0.42, 0.4 * size.y), z = Math.max(0, deep - 0.13)
    const at = (k: number) => {
      const g = grip(e, 'flat', new Vector3(mid.x, y, mid.z).addScaledVector(l, k * w).addScaledVector(n, z), l.clone().multiplyScalar(k))
      g.lift = { kind: 'box', height: size.y, half: w, inset: deep - z }
      return asMade(g)
    }
    return { left: at(1), right: at(-1), both: true }
  }
  if (how === 'chest' || how === 'work' || (how === 'take' || how === 'put') && Math.min(size.x, size.z) > 0.28) {
    // Both hands, side by side as he stands before it: on its rim, or on its sides if it is no wider than that.
    const l = new Vector3(n.z, 0, -n.x).negate(), w = Math.abs(l.dot(size)), small = w < 0.55, x = small ? w / 2 : 0.2, edge = new Vector3(mid.x, low ? box.max.y - (small ? Math.min(0.12, size.y / 2) : 0) : at.y, mid.z).addScaledVector(n, 0.5 * Math.abs(n.dot(size)) * (low ? 0.6 : 1)), out = (k: number) => small ? l.clone().multiplyScalar(k) : low ? UP.clone() : n.clone(); return { left: grip(e, 'flat', edge.clone().addScaledVector(l, x), out(1)), right: grip(e, 'flat', edge.clone().addScaledVector(l, -x), out(-1)), both: true }
  }
  if (low) return one(grip(e, how === 'take' ? 'loose' : 'flat', new Vector3(at.x, box.max.y - (how === 'take' ? Math.min(0.05, size.y / 2) : 0), at.z).lerp(new Vector3(mid.x, box.max.y - (how === 'take' ? Math.min(0.05, size.y / 2) : 0), mid.z), Math.max(size.x, size.z) < 0.4 ? 1 : 0.2), UP))
  // Catch the shaft of a small key at its lower end. Projecting from far
  // out to one side of a solid key can pick the bow above his reach.
  const key = short && how === 'key' && Math.max(size.x, size.z) < 0.22 && size.y < 0.4
  if (key) at.y = Math.max(box.min.y + 0.005, at.y - 0.03)
  const world = at.clone().addScaledVector(n, key ? 0.01 : 0.3).applyQuaternion(e.quat).add(e.pos); let best = 0.6; for (const c of e.actor ? [] : e.body?.colliders ?? []) { const q = c.projectPoint(world, true); if (!q || q.isInside) continue; const d = Math.hypot(q.point.x - world.x, q.point.y - world.y, q.point.z - world.z); if (d < best && d > 1e-3) { best = d; at.set(q.point.x, q.point.y, q.point.z).sub(e.pos).applyQuaternion(_q.copy(e.quat).invert()); n.copy(world).sub(q.point as Vector3).setY(0).normalize().applyQuaternion(_q) } }
  return one(grip(e, how === 'key' || how === 'drawer' ? 'bar' : how === 'knock' ? 'fist' : how === 'take' ? 'loose' : 'flat', at, n, how === 'key' || how === 'drawer' ? UP : undefined))
}
const UP = new Vector3(0, 1, 0)
