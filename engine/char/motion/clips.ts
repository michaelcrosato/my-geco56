// Clips. Those of people come packed, a family of skeletons in one piece (pipeline/characters/pack.mjs says how), and what is in it gets
// worked out when somebody asks for it. The poser asks for tables of whole numbers: 22 bones at 30 pictures a second, and the same in the
// mirror. Today's Animator, faces and games ask for clips of three.js. Here a name also becomes a clip, once: by what a game has put in
// its place (opts.moves), what a model does instead, the shared names, and then by what comes closest.
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import type { AssetMeta } from '../../core/assets'
import type { Baked, Rig } from '../anim'
import type { Character } from '../character'
import { madePose } from '../poses'

const SIDES = ['l', 'r'], each = (names: string[], s: string) => names.map((n) => n + s)
/** The bones of a pose, in the order of every table, by the names of the family 'universal'. */
export const BONES: readonly string[] = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', ...SIDES.flatMap((s) => each(['clavicle_', 'upperarm_', 'lowerarm_', 'hand_'], s)), ...SIDES.flatMap((s) => each(['thigh_', 'calf_', 'foot_', 'ball_'], s))]
/** What the catalogue calls them (rigs.<family>.bones): so each family says which of its bones stand for the 22. A bone that it lacks goes with the one it would hang on. */
const ROLES = ['hips', 'spine', 'middle', 'chest', 'neck', 'head', ...['L', 'R'].flatMap((s) => each(['shoulder', 'arm', 'forearm', 'hand'], s)), ...['L', 'R'].flatMap((s) => each(['thigh', 'calf', 'foot', 'toe'], s))]
/** Which of the 22 each one hangs on. */
export const ON: readonly number[] = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
/** The bones of the fingers, in the order of Table.fingers: index, middle, ring, little finger and thumb from the palm outwards, the left hand first. */
export const FINGERS: readonly string[] = SIDES.flatMap((s) => ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_${s}`)))
/** What 1 in a table is worth: in a turn, and in metres. */
export const TURN = 1 / 32767, PLACE = 1e-4

/**
 * A clip unpacked. A turn tells how far a bone is away from its rest, in the axes of the model (x to his left, y up, z ahead), counted from the
 * bone it hangs on. With G the turn of a bone in the space of the model and R the same at rest: D = G · R⁻¹, turn = D(of what it hangs on)⁻¹ · D.
 * So at rest every turn is none, however the bones of a family lie, and in the mirror x and w stay while y and z change their sign.
 */
export interface Table {
  /** With its family: 'universal/run'. */ name: string
  dur: number; /** 30 a second, both ends counted. A loop ends with the picture it began with. */ frames: number; loop: boolean
  /** Turns: x y z w of each of the 22 bones of each picture, × 32767. From one picture to the next they never jump to the other sign. */ q: Int16Array
  /** Places of the hips: x y z of each picture in tenths of a millimetre, for a body of the family's own size, whose hips rest at rig.info.hips. */ hip: Int16Array
  /** Turns of the 30 fingers, about 10 pictures a second, spread evenly from the first moment to the last. */ fingers?: Int16Array
  /** Left foot down and up again, right foot down and up again, in shares of the round. */ feet?: [number, number, number, number]
  /** What a planted foot, or a hand that climbs, asks for: m/s, for a body of the family's own size. */ speed: number
  /** Second at which it strikes, takes hold or lets go. */ hit?: number
}
export interface Tables {
  /** By the name of a move, of a clip, or of what is playing (an action's clip.name). Made when first asked for. */ get(clip: string, mirrored?: boolean): Table | null
  /** Makes them now, also those in the mirror, and not in play. */ ready(clips: readonly string[]): void
}

// ---- what comes out of the file ----
type Four = ArrayLike<number>; type Turn = [number, number, number, number]
const mul = (a: Four, b: Four): Turn => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const four = (a: Four, i: number): Turn => [a[i], a[i + 1], a[i + 2], a[i + 3]], back = (q: Four): Turn => [-q[0], -q[1], -q[2], q[3]]
/** How a bone goes: the pictures of its keys and four numbers for each, a turn away from the resting one (q = rest · e) or a place in what it hangs on. */
interface Curve { bone: string; place: boolean; t: number[]; v: Float64Array }
interface Head { rig: string; bones: [name: string, parent: number, x: number, y: number, z: number, w: number][]; clips: Record<string, AssetMeta & { bytes: number; frames: number }> }

/** One family in one piece. */
class Pack {
  readonly head: Head; private readonly at = new Map<string, number>()
  constructor(private readonly b: Uint8Array) {
    const n = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24; this.head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)))
    let at = 4 + n; for (const [name, c] of Object.entries(this.head.clips)) { this.at.set(name, at); at += c.bytes }
  }
  has(name: string) { return this.at.has(name) }
  curves(name: string): Curve[] {
    const { b, head: { bones } } = this, out: Curve[] = []; let i = this.at.get(name)!
    const num = () => { const a = b[i++]; return a < 192 ? a : a < 240 ? 192 + (a - 192 << 8 | b[i++]) : 12480 + (a - 240 << 16 | b[i++] << 8 | b[i++]) }
    for (let c = num(); c > 0; c--) {
      const bone = num(), place = bone >= bones.length, n = num(), t = [0], v = new Float64Array(n * 4); for (let k = 1; k < n; k++) t.push(t[k - 1] + num())
      for (let a = 0; a < 3; a++) for (let k = 0; k < n; k++) { const x = num(), was = k ? v[k * 4 - 4 + a] : 0; v[k * 4 + a] = (x >>> 1 ^ -(x & 1)) + was + (k > 1 ? Math.round((was - v[k * 4 - 8 + a]) * 0.9 * Math.min(2, (t[k] - t[k - 1]) / (t[k - 1] - t[k - 2]))) : 0) }
      for (let k = 0; k < v.length; k += 4) { const l = place ? 0 : Math.sqrt(v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]), by = place ? 1 / 1e4 : l && Math.sin(l * 0.0006) / l; if (place) for (let a = 0; a < 3; a++) v[k + a] /= 1e4; else { v[k] *= by; v[k + 1] *= by; v[k + 2] *= by; v[k + 3] = Math.cos(l * 0.0006) } }
      out.push({ bone: bones[place ? bone - bones.length : bone][0], place, t, v })
    } return out
  }
  /** As three.js has clips: a turn against what the bone hangs on, keys where the recording has them. */
  clip(name: string): AnimationClip {
    const { bones, clips, rig } = this.head, rest = new Map(bones.map(([n, , ...q]) => [n, q])), last = clips[name].frames - 1
    return new AnimationClip(`${rig}/${name}`, Math.fround(last / 30), this.curves(name).map(({ bone, place, t, v }) => {
      const times = t.map((f) => f / 30), to = t.flatMap((_, k) => place ? four(v, k * 4).slice(0, 3) : mul(rest.get(bone)!, four(v, k * 4))); return place ? new VectorKeyframeTrack(bone + '.position', times, to) : new QuaternionKeyframeTrack(bone + '.quaternion', times, to)
    }))
  }
}
/** The clips of a game by name, 'universal/run'. What came in one piece becomes a clip of three.js when somebody first asks for it. */
export class Clips extends Map<string, AnimationClip> {
  readonly packs = new Map<string, Pack>()
  /** Takes a family in, and gives what the catalogue says of each of its clips. */
  open(bytes: Uint8Array): Record<string, AssetMeta> { const p = new Pack(bytes), { rig, clips } = p.head; this.packs.set(rig, p); return Object.fromEntries(Object.entries(clips).map(([n, meta]) => [`clip:${rig}/${n}`, meta])) }
  override get(name: string) { let c = super.get(name); if (!c) { const i = name.indexOf('/'), p = this.packs.get(name.slice(0, i)), n = name.slice(i + 1); if (p?.has(n)) this.set(name, c = p.clip(n)) } return c }
}
/** Filled while the game loads (core/assets.ts). */
export const library = new Clips()

// ---- tables ----
/** What v holds, turns or places, in the axes of the model instead of those that rest is turned to. */
function seen(v: Float64Array, [x, y, z, w]: Turn) {
  const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w), g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), i = 1 - 2 * (x * x + y * y)
  for (let k = 0; k < v.length; k += 4) { const p = v[k], q = v[k + 1], r = v[k + 2]; v[k] = a * p + b * q + c * r; v[k + 1] = d * p + e * q + f * r; v[k + 2] = g * p + h * q + i * r } return v
}
/** A curve at n moments, spread evenly over so many pictures: straight on from key to key, and turns the shorter way round. */
function sampled(v: Float64Array, { place, t }: Curve, n: number, frames: number) {
  const out = new Float64Array(n * 4), last = t.length - 1; let k = 0, on = -1, w = 0, s = 0
  for (let i = 0; i < n; i++) {
    const x = i * (frames - 1) / (n - 1); while (k < last - 1 && t[k + 1] <= x) k++; const a = k * 4, b = last ? a + 4 : a; let q = last ? Math.min(1, (x - t[k]) / (t[k + 1] - t[k])) : 0, p = 1 - q
    if (!place && p > 0 && q > 0) { if (on !== k) { on = k; const c = v[a] * v[b] + v[a + 1] * v[b + 1] + v[a + 2] * v[b + 2] + v[a + 3] * v[b + 3]; w = c < 0.99999 ? Math.acos(c) : 0; s = Math.sin(w) } if (w) { p = Math.sin(p * w) / s; q = Math.sin(q * w) / s } }
    for (let j = 0; j < 4; j++) out[i * 4 + j] = v[a + j] * p + v[b + j] * q
  } return out
}
/** The tables of one family. */
class Family implements Tables {
  private readonly made = [new Map<string, Table>(), new Map<string, Table>()]
  /** Turn and place of every bone at rest, in the space of the model; and of what the first ones hang on. */ private readonly R: Turn[] = []; private readonly P: number[][] = []; private readonly base: Turn
  /** For each of the 22, then for each finger: the bones from the one it hangs on down to its own. */ private readonly ways: number[][]
  constructor(readonly rig: Rig) {
    const { names, parent, restQ, restP, baseQ: b, baseP, index, info } = rig, { R, P } = this; this.base = [b.x, b.y, b.z, b.w]
    names.forEach((_, i) => { const up = parent[i], r = R[up] ?? this.base, p = P[up] ?? baseP.toArray(); P.push([...seen(Float64Array.of(...restP.subarray(i * 3, i * 3 + 3), 0), r)].slice(0, 3).map((x, j) => x + p[j])); R.push(mul(r, four(restQ, i * 4))) })
    const own = ROLES.map((k) => index.get(info?.bones?.[k]) ?? rig.bones[k] ?? -1), way = (to: number, from: number) => { const l: number[] = []; for (let i = to; i >= 0 && i !== from; i = parent[i]) l.unshift(i); return l }
    this.ways = [...own.map((b, s) => { let on = ON[s]; while (on >= 0 && own[on] < 0) on = ON[on]; return way(b, own[on] ?? -1) }), ...FINGERS.map((n) => index.get(n) ?? -1).map((b) => way(b, parent[b] ?? -1))]
  }
  get(clip: string, mirrored = false): Table | null { const M = this.made[+mirrored]; let t = M.get(clip) ?? null; if (!t && (t = mirrored ? turned(this.get(clip)) : this.find(clip))) M.set(clip, t); return t }
  ready(clips: readonly string[]) { for (const c of clips) this.get(c, true) }
  /** From the pack; else what today's Animator has: poses by hand, and clips that a model brings along. */
  private find(clip: string): Table | null {
    const { rig } = this, name = clip.startsWith(rig.id + '/') ? clip.slice(rig.id.length + 1) : clip, shared = rig.info?.moves?.[name] ?? name, p = library.packs.get(rig.id)
    const full = `${rig.id}/${shared}`, known = clip !== full && this.made[0].get(full); if (known) return known
    if (p?.has(shared)) { const m = p.head.clips[shared], t = this.table(full, m.frames, p.curves(shared), m); this.made[0].set(full, t); return t }
    const b = rig.baked.get(clip) ?? madePose(rig, name.replace(/^made:/, '')); return b && this.table(b.name, b.frames, curvesOf(rig, b), b)
  }
  private table(name: string, frames: number, curves: Curve[], m: AssetMeta | Baked): Table {
    const { rig, R, P, ways } = this, turns = new Map(curves.filter((c) => !c.place).map((c) => [c.bone, c])), t: Table = { name, dur: Math.fround((frames - 1) / 30), frames, loop: !!m.loop, q: new Int16Array(frames * 88), hip: new Int16Array(frames * 3), speed: (m as AssetMeta).asks ?? m.speed ?? 0 }
    if ('feet' in m) t.feet = m.feet; if (m.hit !== undefined) t.hit = m.hit; if (ways[22].length) t.fingers = new Int16Array(Math.max(2, Math.round((frames - 1) / 3) + 1) * 120)
    /** How far the bones of a way are turned all together, at n moments. */
    const go = (way: number[], n: number) => { let d: Float64Array | null = null; for (const i of way) { const c = turns.get(rig.names[i]); if (!c) continue; const e = sampled(seen(c.v.slice(), R[i]), c, n, frames); if (d) for (let k = 0; k < e.length; k += 4) e.set(mul(four(d, k), four(e, k)), k); d = e } return d }
    const fill = (to: Int16Array, many: number, first: number) => { const n = to.length / many / 4; for (let s = 0; s < many; s++) { const d = go(ways[first + s], n); for (let f = 0, k = s * 4; f < n; f++, k += many * 4) if (d) for (let j = 0; j < 4; j++) to[k + j] = Math.round(d[f * 4 + j] * 32767); else to[k + 3] = 32767 } }
    fill(t.q, 22, 0); if (t.fingers) fill(t.fingers, 30, 22)
    // The hips: where they rest, or where the clip has them in what they hang on, which may be turned itself.
    const h = ways[0][ways[0].length - 1], on = rig.parent[h], c = curves.find((c) => c.place && c.bone === rig.names[h]), p = c && sampled(seen(c.v.slice(), R[on] ?? this.base), c, frames, frames), up = p && go(ways[0].slice(0, -1), frames), from = P[on] ?? rig.baseP.toArray(), still = P[h] ?? [0, 0, 0]
    for (let f = 0; f < frames; f++) { const x = !p ? still : up ? seen(p.slice(f * 4, f * 4 + 4), four(up, f * 4)) : p.subarray(f * 4); for (let j = 0; j < 3; j++) t.hip[f * 3 + j] = Math.round((x[j] + (p ? from[j] : 0)) / PLACE) } return t
  }
}
/** What was baked for today's Animator, as curves with a key at every picture. */
function curvesOf({ names, restQ }: Rig, b: Baked): Curve[] {
  const n = names.length, t = Array.from({ length: b.frames }, (_, f) => f), turned = names.flatMap((bone, i): Curve[] => { if (!b.has[i]) return []; const r = back(four(restQ, i * 4)); return [{ bone, place: false, t, v: Float64Array.from(t.flatMap((f) => mul(r, four(b.q, (f * n + i) * 4)))) }] })
  return [...turned, ...b.p.map((p) => ({ bone: names[p.bone], place: true, t, v: Float64Array.from(t.flatMap((f) => [...p.data.subarray(f * 3, f * 3 + 3), 0])) }))]
}
const other = (names: readonly string[]) => names.map((n) => names.indexOf(n.replace(/_([lr])$/, (_, s) => (s === 'l' ? '_r' : '_l')))), BODY = other(BONES), HANDS = other(FINGERS)
/** The same in the mirror: left becomes right. */
function turned(t: Table | null): Table | null {
  if (!t) return null; const { feet, fingers } = t, hip = t.hip.map((x, i) => i % 3 ? x : -x), flip = (from: Int16Array, by: number[]) => { const to = new Int16Array(from.length); for (let i = 0; i < from.length; i += 4) { const s = (i >> 2) % by.length, k = i + (by[s] - s) * 4; to[i] = from[k]; to[i + 1] = -from[k + 1]; to[i + 2] = -from[k + 2]; to[i + 3] = from[k + 3] } return to }
  return { ...t, q: flip(t.q, BODY), hip, ...(fingers && { fingers: flip(fingers, HANDS) }), ...(feet && { feet: [feet[2], feet[3], feet[0], feet[1]] as Table['feet'] }) }
}
const families = new WeakMap<Rig, Tables>()
/** The clips of a skeleton family as tables. */
export const tablesOf = (rig: Rig): Tables => { let t = families.get(rig); if (!t) families.set(rig, t = new Family(rig)); return t }

// ---- names ----
/** What comes closest where somebody has no such clip: toys lack some, and bring only those of the simplest moves unless a game names more. */
export const INSTEAD: Record<string, readonly string[]> = {
  idle_alert: ['idle'], idle_calm: ['idle'], sprint: ['run'], run: ['walk'], walk: ['run'], back: ['walk', 'run'], strafe_left: ['walk', 'run'], strafe_right: ['walk', 'run'], back_walk: ['back', 'walk'], strafe_left_walk: ['strafe_left', 'walk'], strafe_right_walk: ['strafe_right', 'walk'], crouch: ['idle'], crouch_walk: ['walk'],
  walk_cautious: ['walk_slow', 'walk'], walk_relaxed: ['walk'], walk_happy: ['walk'], walk_hurt: ['walk_slow', 'walk'], walk_balance: ['walk_slow', 'walk'], walk_phone: ['walk'], rifle_run: ['run'], run_woman: ['run'], stalk: ['crouch_walk', 'walk'], fours_walk: ['crawl', 'crouch_walk'], zombie_walk: ['walk'], zombie_idle: ['idle'],
  jump: ['fall', 'idle'], fall: ['jump', 'idle'], freefall: ['fall'], jump_ninja: ['jump'], jump_run: ['jump'], tumble: ['backflip', 'roll'], backflip: ['roll'], land: [], land_hero: ['land'], roll: ['dodge'], dodge: ['roll'], dodge_left: ['dodge'], dodge_right: ['dodge'], slide: ['slide_loop'], slide_loop: ['crouch', 'idle'],
  climb: ['walk'], climb_idle: ['climb', 'idle'], climb_wall: ['climb'], climb_pipe: ['climb'], climb_up: ['jump'], ledge_hang: ['glide', 'climb_idle'], ledge_up: ['climb_up', 'jump'], rope_hang: ['glide', 'climb_idle'], rope_swing: ['rope_hang', 'glide'], zip_hang: ['rope_hang'], wall_slide: ['climb_idle'], wall_run: ['run'], rail_stand: ['crouch'], glide: ['fall'], pound: ['slide_loop'], pound_tuck: ['slide_loop'], pound_land: ['land'],
  swim: ['walk'], swim_idle: ['idle'], swim_crawl: ['swim'], carry: ['walk'], push: ['walk'], pull: ['push'], shield_dash: ['shield_bash', 'push'], pickup_table: ['interact'], open_chest: ['interact'], push_button: ['interact'], harvest: ['pickup'], plant: ['pickup'], sit_ground: ['sit_idle'], drive: ['sit_idle'], shake_head: ['no'], confused: ['think'], clap: ['cheer'], cheer: ['wave'], chop: ['attack'], mine: ['chop', 'attack'], hammer: ['chop', 'attack'], dig: ['chop', 'attack'], water: ['plant', 'interact'], eat: ['interact'], drink: ['eat', 'interact'], kneel: ['crouch'], sleep: ['die'], lean: ['interact'], dance2: ['dance'], dance_charleston: ['dance2', 'dance'], dance_hips: ['dance2', 'dance'], fist_pump: ['cheer'], win: ['cheer'], insult: ['angry'], sing: ['talk'], salute: ['wave'], fish_cast: ['throw'], fish_idle: ['idle'], fish_reel: ['pull'],
  attack2: ['attack'], attack3: ['attack2', 'attack'], heavy: ['attack3', 'attack'], punch: ['attack'], punch2: ['punch', 'attack'], spin: ['heavy', 'attack'], stab: ['attack'], dash_attack: ['attack3', 'attack'], kick: ['punch', 'attack'], zombie_attack: ['attack'], throw: ['attack'], block: ['idle_alert', 'idle'], cast_big: ['cast'], shoot: ['cast', 'attack'], rifle_shoot: ['shoot'], rifle_aim: ['aim'], bow_shoot: ['shoot'],
  hit_head: ['hit'], hit_big: ['hit'], knockdown: ['die'], die2: ['die'], stun: ['idle'], fall_back: ['knockdown', 'die'], fall_face: ['knockdown', 'die'], fall_side: ['knockdown', 'die'], fall_heap: ['die'], fall_knees: ['die'], fall_sit: ['knockdown', 'die'],
}
/** Is there nothing at all that somebody could show for it? has: knows a recording by its name. */
export const none = (name: string, has: (name: string) => boolean): boolean => { const near = [name]; for (const n of near) { if (has(n)) return false; for (const m of INSTEAD[n] ?? []) if (!near.includes(m)) near.push(m) } return true }
/** All that one person can show, by name. A name goes through what his game has put in its place, or else what his model does instead, and that once: { walk: 'run', run: 'walk' } changes the two. */
export class Repertoire {
  readonly tables: Tables; private readonly known = [new Map<string, Table | null>(), new Map<string, Table | null>()]; private by?: Record<string, string>
  constructor(private readonly c: Character) { this.tables = tablesOf(c.rig) }
  get(name: string, mirrored = false): Table | null {
    const { moves } = this.c.opts, m = this.known[+mirrored]; if (moves !== this.by) { this.by = moves; for (const k of this.known) k.clear() }
    let t = m.get(name); if (t === undefined) m.set(name, t = this.seek(name, mirrored)); return t
  }
  /** An explicit choice, before looking for the nearest name the family knows. */
  choice(name: string) { return this.c.opts.moves?.[name] ?? this.c.g.assets.meta('model', this.c.modelName)?.instead?.[name] }
  private seek(name: string, mirrored: boolean) {
    const { c, tables } = this, near = [this.choice(name) ?? name]
    for (const n of near) { const t = tables.get(n, mirrored); if (t) return t; for (const m of INSTEAD[n] ?? []) if (!near.includes(m)) near.push(m) } // then what comes closest to those
    const own = c._clip(name); return own && tables.get(own.name, mirrored) // what a model brings along goes by names of its own
  }
}
