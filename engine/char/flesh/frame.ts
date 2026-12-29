// The bones of a body of one's own. They are those of the library's people, turned alike, in lengths of their own: so every move fits, and
// whatever measures a body finds what it looks for. A body is not modelled in the pose in which it rests (arms straight out to the sides) but
// in one that is half way to all others: arms down at an angle, legs a little apart, fingers spread, the mouth open. Joints have to bend half
// as far from there, sleeves and shoulders lie as they do on somebody who stands, and lips and fingers are apart while they are made.
import { Quaternion, Vector3 } from 'three'
import type { V3 } from '../creature-mesh'

/** How somebody is built, as shares of somebody grown and in shares of 1. */
export interface Numbers {
  tall: number; head: number; neck: number; trunk: number; legs: number; arms: number; shoulders: number; hips: number; hands: number; feet: number
  /** How thick his limbs are. */ thick: number; fat: number; muscle: number; bust: number; waist: number; hunch: number
}
const GROWN: Numbers = { tall: 1.78, head: 1.12, neck: 1, trunk: 1, legs: 1, arms: 1, shoulders: 1, hips: 1, hands: 1.1, feet: 1.05, thick: 1, fat: 0.22, muscle: 0.35, bust: 0, waist: 1, hunch: 0 }
/** Ways to be built, by a word. */
export const BUILDS: Record<string, Partial<Numbers>> = {
  person: {},
  hero: { tall: 1.86, head: 1.04, legs: 1.06, shoulders: 1.14, thick: 1.06, muscle: 0.8, fat: 0.12, hands: 1.16 },
  child: { tall: 1.16, head: 1.86, neck: 0.95, legs: 0.86, arms: 0.84, trunk: 0.92, shoulders: 0.74, hips: 0.92, hands: 0.98, feet: 1.06, thick: 0.96, fat: 0.32, muscle: 0 },
  toy: { tall: 1.3, head: 2.5, neck: 0.35, legs: 0.6, arms: 0.8, trunk: 0.86, shoulders: 0.92, hips: 1.05, hands: 1.5, feet: 1.5, thick: 1.45, fat: 0.4, muscle: 0 },
  elder: { tall: 1.6, head: 1.24, neck: 0.85, legs: 0.93, shoulders: 0.94, hands: 1.16, feet: 1.1, fat: 0.36, muscle: 0.05, hunch: 0.5 },
  dwarf: { tall: 1.3, head: 1.62, neck: 0.6, legs: 0.62, arms: 0.88, trunk: 1.02, shoulders: 1.22, hips: 1.16, hands: 1.5, feet: 1.42, thick: 1.42, fat: 0.5, muscle: 0.6 },
  giant: { tall: 3.4, head: 0.86, neck: 0.55, legs: 0.82, arms: 1.24, trunk: 1.1, shoulders: 1.42, hips: 1.18, hands: 1.65, feet: 1.4, thick: 1.42, fat: 0.35, muscle: 0.9, hunch: 0.35 },
  ghost: { tall: 2.25, head: 0.86, neck: 1.7, legs: 1.14, arms: 1.42, trunk: 1.02, shoulders: 0.88, hips: 0.76, hands: 1.35, feet: 1.05, thick: 0.6, fat: 0, muscle: 0, hunch: 0.3 },
}
/** All numbers of somebody: those of his build, and what was said of him besides. */
export const numbers = (build = 'person', own: Partial<Numbers> = {}): Numbers => ({ ...GROWN, ...BUILDS[build], ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)) })

/** What each bone of the family hangs on, where from (x to his left, y up, z ahead, in metres of somebody grown), and what makes that way longer. */
const LIMB = (s: 'l' | 'r'): [string, string, V3, ('arms' | 'legs' | 'hands' | 'hips' | 'shoulders' | 'feet')?][] => {
  const x = s === 'l' ? 1 : -1, F = (n: string, z: number, y: number, l: number[]): [string, string, V3, 'hands'][] => [1, 2, 3].map((i) => [`${n}_0${i}_${s}`, i > 1 ? `${n}_0${i - 1}_${s}` : `hand_${s}`, i > 1 ? [x * l[i - 1], 0, 0] : [x * l[0], y, z], 'hands'])
  return [
    [`clavicle_${s}`, 'spine_03', [x * 0.029, 0.138, 0.018]], [`upperarm_${s}`, `clavicle_${s}`, [x * 0.121, -0.012, -0.066], 'shoulders'], [`lowerarm_${s}`, `upperarm_${s}`, [x * 0.237, 0, -0.004], 'arms'], [`hand_${s}`, `lowerarm_${s}`, [x * 0.245, 0, 0.007], 'arms'],
    ...F('index', 0.0335, -0.004, [0.087, 0.031, 0.027]), ...F('middle', 0.0095, -0.002, [0.086, 0.036, 0.029]), ...F('pinky', -0.036, -0.004, [0.068, 0.03, 0.026]), ...F('ring', -0.0145, -0.002, [0.079, 0.0345, 0.027]),
    [`thumb_01_${s}`, `hand_${s}`, [x * 0.004, -0.01, 0.03], 'hands'], [`thumb_02_${s}`, `thumb_01_${s}`, [x * 0.029, -0.017, 0.014], 'hands'], [`thumb_03_${s}`, `thumb_02_${s}`, [x * 0.028, -0.0165, 0.013], 'hands'],
  ]
}
const LEG = (s: 'l' | 'r'): [string, string, V3, ('legs' | 'hips' | 'feet')?][] => { const x = s === 'l' ? 1 : -1; return [[`thigh_${s}`, 'pelvis', [x * 0.104, 0.012, -0.006], 'hips'], [`calf_${s}`, `thigh_${s}`, [0, -0.403, 0.014], 'legs'], [`foot_${s}`, `calf_${s}`, [0, -0.456, -0.036], 'legs'], [`ball_${s}`, `foot_${s}`, [0, -0.055, 0.136], 'feet']] }
/** The face of the family has its bones too: they stand where the head says, see place(). */ const FACE = ['eye_l', 'eye_r', 'lids', 'jaw', 'brow_l', 'brow_r', 'mouth_l', 'mouth_r']

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), deg = Math.PI / 180, turn = (axis: Vector3, a: number) => new Quaternion().setFromAxisAngle(axis, a * deg)
/** How far his arms hang down and his legs stand apart while he is modelled, in degrees: whoever is round holds them further away from himself, or they would grow together with him. */
export interface Stance { arms: number; legs: number }
export const STANCE: Stance = { arms: 43, legs: 7 }
/** How far a joint is turned from its rest while the body is modelled, in the axes of the body, by what hangs on it. */
const MODELLED = (jaw: number, { arms, legs }: Stance): Record<string, Quaternion> => {
  const t: Record<string, Quaternion> = { jaw: turn(X, jaw) }; for (const [s, k] of [['l', 1], ['r', -1]] as const) {
    t[`clavicle_${s}`] = turn(Z, -5 * k); t[`upperarm_${s}`] = turn(Z, -arms * k); t[`lowerarm_${s}`] = turn(Y, -14 * k); t[`thigh_${s}`] = turn(Z, legs * k); t[`foot_${s}`] = turn(Z, -legs * k)
    ;['index', 'middle', 'ring', 'pinky'].forEach((f, i) => { t[`${f}_01_${s}`] = turn(Y, (i - 1.4) * 5.5 * k).multiply(turn(Z, -6 * k)); t[`${f}_02_${s}`] = turn(Z, -9 * k); t[`${f}_03_${s}`] = turn(Z, -7 * k) })
  } return t
}
/** Radians by which the mouth stands open while the head is modelled. */ export const OPEN = 11 * deg

/** One bone more than the family has. half: it turns half as far as its neighbour of that name, about the same joint; twist: only about its own length. */
export interface Extra { name: string; up: string; at: V3; half?: string; twist?: string; /** How far it is turned aside at rest, in radians: an eye at the side of a head. */ yaw?: number }
/** A bone: its name, the number of what it hangs on, where it rests (place and turn in that), and where it is and how it is turned while the body is modelled. */
export interface Joint { name: string; up: number; pos: V3; turn: [number, number, number, number]; at: Vector3; way: Quaternion; /** The same at rest. */ rests: Vector3; lies: Quaternion; extra?: Extra }

export class Frame {
  readonly list: Joint[] = []; private readonly by = new Map<string, number>(); private readonly bent: Quaternion[] = []; private readonly modelled: Record<string, Quaternion>
  /** Metres that 1 of the lengths above is for this body; and for his head. */ readonly k: number; readonly K: number
  /** turns: how each bone of the family is turned in what it hangs on, by its name. */
  constructor(readonly n: Numbers, private readonly turns: ReadonlyMap<string, readonly number[]>, stance = STANCE) {
    this.modelled = MODELLED(OPEN / deg, stance); const legs = 0.859 * n.legs, foot = 0.071 * (0.55 + 0.45 * n.feet), h = n.hunch, spine: [string, string, V3][] = [['spine_01', 'pelvis', [0, 0.123, 0.031]], ['spine_02', 'spine_01', [0, 0.11, 0.013]], ['spine_03', 'spine_02', [0, 0.127, 0]], ['neck_01', 'spine_03', [0, 0.194, -0.039]]], bow = [0.12, 0.22, 0.34, 0.5].map((a) => a * h)
    // Whoever stoops has a bent back at rest: the moves do not know it.
    const back = spine.map(([a, b, [x, y, z]], i): [string, string, V3] => [a, b, [x, n.trunk * (y * Math.cos(bow[i]) - z * Math.sin(bow[i])), n.trunk * (z * Math.cos(bow[i]) + y * Math.sin(bow[i])) - (i ? 0 : 0.035 * h)]]), neck: V3 = [0, 0.065 * n.neck * (1 - 0.35 * h), 0.03 + 0.05 * h * n.neck]
    const high = foot + legs - 0.012 + back.reduce((s, b) => s + b[2][1], 0) + neck[1] + 0.235 * n.head; this.k = n.tall / high; this.K = this.k * n.head
    const { k } = this, long = { arms: n.arms, legs: n.legs, hands: n.hands, hips: n.hips, shoulders: n.shoulders * (1 + 0.26 * Math.max(0, n.fat - 0.3) + 0.14 * Math.max(0, n.thick - 1)) /* his arms hang beside what he has there */, feet: n.feet }, all = [['root', '', [0, 0, 0]], ['pelvis', 'root', [0, foot + legs - 0.012, -0.045]], ...back, ['head', 'neck_01', neck], ...FACE.map((f) => [f, 'head', [0, 0.08 * n.head, 0]]), ...LIMB('l'), ...LIMB('r'), ...LEG('l'), ...LEG('r')] as [string, string, V3, (keyof typeof long)?][]
    for (const [name, up, [x, y, z], by] of all) { const f = by ? long[by] : 1, thigh = name.startsWith('thigh'), arm = name.startsWith('clavicle') ? n.trunk : 1; this.put(name, up, name.startsWith('ball') ? [x * k, (0.0155 - foot) * k, z * k * f] : thigh ? [x * k * f, y * k, z * k] : name.startsWith('upperarm') ? [x * k * f, y * k, z * k] : [x * k * f, y * k * f * arm, z * k * f]) }
  }
  /** Enters a bone. off: from what it hangs on, in the axes of the body at rest, in metres. */
  private put(name: string, up: string, off: V3, extra?: Extra) {
    const u = this.by.get(up) ?? -1, p = this.list[u], q = this.turns.get(name) ?? [0, 0, 0, 1], undo = p ? p.lies.clone().invert() : new Quaternion(), own = extra ? undo.clone().multiply(new Quaternion().setFromAxisAngle(Y, extra.yaw ?? 0)) : new Quaternion(q[0], q[1], q[2], q[3]).normalize(), lies = (p?.lies.clone() ?? new Quaternion()).multiply(own).normalize()
    const rests = new Vector3(...off).add(p?.rests ?? new Vector3()), bend = (this.bent[u]?.clone() ?? new Quaternion()), pos = new Vector3(...off).applyQuaternion(undo), at = new Vector3(...off).applyQuaternion(bend).add(p?.at ?? new Vector3()), t = this.modelled[name]; if (t) bend.multiply(t)
    this.by.set(name, this.list.length); this.bent.push(bend); this.list.push({ name, up: u, pos: pos.toArray() as V3, turn: own.toArray() as Joint['turn'], at, way: bend.clone().multiply(lies), rests, lies, extra })
  }
  /** One bone more: at is where it is while the body is modelled. */
  add(e: Extra): number {
    const had = this.by.get(e.name); if (had !== undefined) return had; const like = e.half ?? e.twist, j = like ? this.list[this.no(like)] : undefined
    if (j) { this.by.set(e.name, this.list.length); this.bent.push(this.bent[this.no(like!)].clone()); this.list.push({ name: e.name, up: j.up, pos: e.half ? [...j.pos] : new Vector3(...j.pos).multiplyScalar(0.62).toArray() as V3, turn: [...j.turn], at: e.half ? j.at.clone() : this.list[j.up].at.clone().lerp(j.at, 0.62), way: j.way.clone(), rests: j.rests.clone(), lies: j.lies.clone(), extra: e }); return this.list.length - 1 }
    const u = this.no(e.up), p = this.list[u], off = new Vector3(...e.at).sub(p.at).applyQuaternion(this.bent[u].clone().invert()); this.put(e.name, e.up, off.toArray() as V3, e); return this.list.length - 1
  }
  /** Moves a bone of the face to where the head has it, given while the body is modelled. */
  place(name: string, at: V3) { const j = this.list[this.no(name)], u = j.up, p = this.list[u], off = new Vector3(...at).sub(p.at).applyQuaternion(this.bent[u].clone().invert()); j.at.set(...at); j.rests.copy(p.rests).add(off); j.pos = off.applyQuaternion(p.lies.clone().invert()).toArray() as V3 }
  no(name: string): number { const i = this.by.get(name); if (i === undefined) throw new Error(`no bone ${name}`); return i }
  has(name: string) { return this.by.has(name) }
  /** Where a joint is while the body is modelled. */
  at(name: string): V3 { return this.list[this.no(name)].at.toArray() as V3 }
  /** A way in the axes of the body at rest, as it points there while that is modelled. */
  way(name: string, v: V3): V3 { return new Vector3(...v).applyQuaternion(this.bent[this.no(name)]).toArray() as V3 }
  /** The turn of a bone from its rest while the body is modelled. */
  bend(name: string) { return this.bent[this.no(name)] }
}
