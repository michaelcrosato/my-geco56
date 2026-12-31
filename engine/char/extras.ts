// People by the hundred, as in a film: the painted people of the library, each with a move, a colour of its own for hair, clothes and skin, and a head that turns, for a few draw calls. The moves of all of them
// lie on the card as pictures; one compute shader poses everybody before the picture is drawn (POSE), the processor does the same where there is none (pose()): whoever changes the one changes the other. Which of
// them an eye sees, and how finely, the card finds out as for all copies (gpu/copies.ts). They only live in the picture: whoever has them stand for something real says where they are.
import { BufferAttribute, BufferGeometry, DataTexture, DataUtils, HalfFloatType, Matrix4, NearestFilter, Object3D, Quaternion, RGBAFormat, Vector3, type Material, type Mesh, type SkinnedMesh } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Game } from '../game'
import { fail } from '../core/errors'
import { clamp, toColor, type Tint } from '../core/math'
import { hook, type Hook } from '../gpu/shader'
import type { Sheet } from '../gpu/pictures'
import { Work } from '../gpu/work'
import { offAt, Stand } from '../render/stand'
import { rigFor, skinnedIn, type Rig } from './anim'
import { Halfway } from './flesh/bones'
import { mergeSkinned } from './merge'

/** Bones of the people's skeleton, and how much is written down for each kind of figure: for every bone its place at rest with the one it hangs on, and the three rows that lead from the figure at rest to it; and what carries the first. */
const N = 60, KIND = N * 4 + 2, /** Moves are kept in so many pictures a second. */ FPS = 15, /** Rows of four for everybody. */ WHO = 4
/** What of a body takes which colour: skin, hair, what one wears above and below, a cap. A coat hides what is under it; whoever carries a pack has the colour of coats on that. */
const SLOTS: Record<string, number> = { skin: 1, hair: 2, top: 3, sleeves: 3, cloak: 3, legs: 4, hat: 5 }
/** A move on the card: where its pictures begin, how many there are, its seconds, and how fast it walks. */
interface Move { row: number; frames: number; dur: number; speed: number; loop: boolean }
/** A figure: its shapes from near to far, one for each material, and its colours. */
interface Figure { levels: { geo: BufferGeometry; mat: Material }[][]; rest: Float32Array; colors: Record<string, string>; /** Carries a pack and wears no coat. */ pack: boolean; tall: number; /** Metres to the top of what it has on its head. */ high: number; /** Its hips lie so much higher than those the moves were made for. */ hips: number }
/** Weak devices take the simpler shapes so much sooner. */ const COARSE: Record<string, number> = { low: 0.5, medium: 0.7 }
const figures = new Map<string, Figure>(), _v = new Vector3(), _q = new Quaternion(), _m = new Matrix4()

/** One of them. Write where it is and what it does; it is drawn like that in the next picture. */
export interface Extra {
  x: number; y: number; z: number; yaw: number; /** Leans, for whoever rides. */ pitch: number; roll: number; scale: number; /** 0 to 1: how much of it is there. */ there: number
  /** The move it makes, how far it is in it in seconds, and how fast that goes. */ move: string; t: number; rate: number; /** What it did before, and how much of that is left. */ was: string; wasT: number; left: number; fade: number
  /** How far its head is turned, in radians: to the left, and down. */ look: number; nod: number; /** A move from which its left arm takes the first picture and keeps it, whatever the rest does, and how firmly, 0 to 1: for whoever holds something up. */ hold: string; grip: number; readonly kind: number; /** @internal */ at: number; slot: number
}
export interface Wear { /** What it wears above, below, its hair and its skin. */ top?: Tint; legs?: Tint; hair?: Tint; skin?: Tint; /** Its pack and its cap. */ gear?: Tint }

const POSED: Hook = {
  name: 'extras', alike: true, flags: { PEOPLE: 1 }, uniforms: { poses: { value: null } }, corners: 'poses', attrs: 'skinIndex: vec4u,\nskinWeight: vec4f,\ncolor: vec4f,\niTop: vec4f,\niLegs: vec4f,\niHair: vec4f',
  defs: 'fn three(n: f32) -> vec3f { let v = u32(n + 0.5); let u = vec3f(vec3u(v & 127u, (v >> 7u) & 127u, (v >> 14u) & 127u)) / 127.0; return u * u * 8.0; }',
  vertex: /* wgsl */`
    { let row = i32(in.iTop.w + 0.5); var A = vec4f(0); var B = vec4f(0); var C = vec4f(0);
      for (var i = 0; i < 4; i++) { let t = in.skinWeight[i]; if (t > 0.0) { let k = i32(in.skinIndex[i]) * 3; A += textureLoad(poses, vec2i(k, row), 0) * t; B += textureLoad(poses, vec2i(k + 1, row), 0) * t; C += textureLoad(poses, vec2i(k + 2, row), 0) * t; } }
      let q = vec4f(p, 1); p = vec3f(dot(A, q), dot(B, q), dot(C, q)); n = vec3f(dot(A.xyz, n), dot(B.xyz, n), dot(C.xyz, n)); }
#if !SHADOW
    let part = u32(in.color.a * 8.0 + 0.5); var own = vec3f(1); if (part == 1u) { own = three(in.iLegs.w); } else if (part == 2u) { own = in.iHair.xyz; } else if (part == 3u) { own = in.iTop.xyz; } else if (part == 4u) { own = in.iLegs.xyz; } else if (part == 5u) { own = three(in.iHair.w); }
    c = vec4f(in.color.rgb * own, 1);
#endif`,
}
const POSE = /* wgsl */`
fn turned(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
fn times(a: vec4f, b: vec4f) -> vec4f { return vec4f(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
/// Between two turns: the short way.
fn mixed(a: vec4f, b: vec4f, k: f32) -> vec4f { return a + (select(-b, b, dot(a, b) >= 0.0) - a) * k; }
/// What a bone does at a moment of a move: at.x and at.y are the pictures before and after it, at.z how far it is from one to the other.
const ARM = vec2u(ARM_0u, ARM_1u);
fn doing(at: vec4f, b: i32) -> vec4f { let y = vec2i(at.xy + 0.5); return mixed(textureLoad(moves, vec2i(b, y.x), 0), textureLoad(moves, vec2i(b, y.y), 0), at.z); }
var<private> Q: array<vec4f, ${N}>; var<private> P: array<vec3f, ${N}>;
@compute @workgroup_size(1) fn pose(@builtin(global_invocation_id) id: vec3u) {
  let w = id.x * ${WHO}u; let a = who[w]; let b = who[w + 1u]; let c = who[w + 2u]; let d = who[w + 3u]; if (a.w < 0.0) { return; }
  let first = u32(a.w + 0.5) * ${KIND}u; let carryQ = rests[first + ${N * 4}u]; let carryP = rests[first + ${N * 4 + 1}u].xyz;
  for (var i = 0; i < ${N}; i++) {
    var q = doing(a, i); if (b.w > 0.0) { q = mixed(q, doing(b, i), b.w); } if (d.y > 0.0 && ((ARM[u32(i) >> 5u] >> (u32(i) & 31u)) & 1u) == 1u) { q = mixed(q, textureLoad(moves, vec2i(i, i32(d.x + 0.5)), 0), d.y); } q = normalize(q); let rest = rests[first + u32(i) * 4u]; var p = rest.xyz;
    if (i == 0) { var h = mix(textureLoad(moves, vec2i(${N}, i32(a.x + 0.5)), 0), textureLoad(moves, vec2i(${N}, i32(a.y + 0.5)), 0), a.z); if (b.w > 0.0) { h = mix(h, mix(textureLoad(moves, vec2i(${N}, i32(b.x + 0.5)), 0), textureLoad(moves, vec2i(${N}, i32(b.y + 0.5)), 0), b.z), b.w); } p = h.xyz * c.z; }
    let up = i32(rest.w); if (up < 0) { Q[i] = times(carryQ, q); P[i] = carryP + turned(carryQ, p); } else { Q[i] = times(Q[up], q); P[i] = P[up] + turned(Q[up], p); }
    if (i == i32(c.w + 0.5)) { let s = sin(c.xy * 0.5); let k = cos(c.xy * 0.5); Q[i] = times(times(vec4f(0, s.x, 0, k.x), vec4f(s.y, 0, 0, k.y)), Q[i]); } // the head
    let r = Q[i]; let at = first + u32(i) * 4u; let A = rests[at + 1u]; let B = rests[at + 2u]; let C = rests[at + 3u];
    let X = turned(r, vec3f(A.x, B.x, C.x)); let Y = turned(r, vec3f(A.y, B.y, C.y)); let Z = turned(r, vec3f(A.z, B.z, C.z)); let T = turned(r, vec3f(A.w, B.w, C.w)) + P[i];
    textureStore(to, vec2i(i * 3, i32(id.x)), vec4f(X.x, Y.x, Z.x, T.x)); textureStore(to, vec2i(i * 3 + 1, i32(id.x)), vec4f(X.y, Y.y, Z.y, T.y)); textureStore(to, vec2i(i * 3 + 2, i32(id.x)), vec4f(X.z, Y.z, Z.z, T.z));
  }
}`

/** The shapes of one of the painted people, all in the same measures, with what each corner wears written down beside its colour. */
function figure(g: Game, name: string): Figure {
  const md = g.assets.model(name, 'people'); let f = figures.get(name = md.name); if (f) return f; md.whole?.(); const meta = md.meta as any, root = cloneSkinned(md.root), rig = rigFor(g, name, md.root, meta.rig); if (meta.rig !== 'universal' || rig.names.length !== N) fail(`"${name}" cannot be one of many.`, "Use the painted people of the library: 'casual_f_1', 'casual_m_2', 'worker_m' … See: ./geco find --kind character modern. Or make your own with g.body.")
  root.updateMatrixWorld(true); const all = skinnedIn(root).map((m) => { const n = /_lod\d$/.test(m.parent?.name ?? '') || (m.parent as any)?.isGroup && m.parent !== root ? m.parent!.name : m.name; return { m, i: +(/_lod(\d)$/.exec(n)?.[1] ?? 0) } }), rest = new Float32Array(KIND * 4), levels: Figure['levels'] = [], zero = Array.from({ length: N }, () => new Matrix4()), known = new Set<number>(), pack = (meta.parts ?? []).includes('pack')
  for (let i = 0; i <= Math.max(...all.map((x) => x.i)); i++) {
    const box = new Object3D(); for (const x of all) if (x.i === i) box.add(x.m); if (!box.children.length) continue; mergeSkinned(box, `${name}|${i}|`); const parts = skinnedIn(box) /* each may have bones that the others lack, seen from a place of its own */
    // A body of the game's own has more bones than the family. What hangs on one of those goes with the nearest that everybody has, and what turns half as far as a joint is shared between both sides of it.
    const own = (b: Object3D | null): Kin => { while (b && !rig.index.has(b.name)) { if (b instanceof Halfway && !b.twist) { const i = rig.index.get(b.like); if (i !== undefined) return [Math.max(0, rig.parent[i]), i] } b = b.parent } const i = b ? rig.index.get(b.name)! : 0; return [i, i] }
    for (const p of parts) { const { bones, boneInverses: inv } = p.skeleton, at = bones.map((b) => rig.index.get(b.name) ?? -1), k0 = at.findIndex((b) => known.has(b)); if (k0 >= 0) _m.copy(inv[k0]).invert().multiply(zero[at[k0]]); else _m.identity(); at.forEach((b, k) => { if (b >= 0 && !known.has(b)) { known.add(b); zero[b].multiplyMatrices(inv[k], _m) } }) }
    levels.push(parts.map((p) => { const { bones, boneInverses: inv } = p.skeleton, k = bones.findIndex((b) => rig.index.has(b.name)), M = new Matrix4().copy(zero[rig.index.get(bones[k].name)!]).invert().multiply(inv[k]).multiply(p.bindMatrix); return { geo: plain(p, M, bones.map(own), !!meta.colors?.cloak && !pack, pack), mat: p.material as Material } }))
  }
  const own = new Map<string, Object3D>(); root.traverse((o) => own.set(o.name, o)); const big = own.get(rig.names[0])!.parent!.scale.x, s = meta.kin ? big : 1 /* what carries his bones is so much larger */; rig.names.forEach((b, i) => { const o = own.get(b)!; _v.copy(o.position).multiplyScalar(s).toArray(rest, i * 16); rest[i * 16 + 3] = rig.parent[i]; const e = zero[i].elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rest[i * 16 + 4 + r * 4 + c] = e[c * 4 + r] * s })
  let top = meta.tall ?? 1.8; md.outline?.traverse((o) => { const p = (o as Mesh).geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)) }); rig.baseQ.toArray(rest, N * 16); rig.baseP.toArray(rest, N * 16 + 4); figures.set(name, f = { levels, rest, colors: meta.colors ?? {}, pack, tall: meta.tall ?? 1.8, high: top, hips: Math.hypot(rest[0], rest[1], rest[2]) / Math.hypot(rig.restP[0], rig.restP[1], rig.restP[2]) || 1 }); return f
}
/** The two bones between which what hangs on a bone is shared, mostly one and the same. */ type Kin = [number, number]
/** A piece of a body in measures that all levels share. */
function plain(p: SkinnedMesh, M: Matrix4, bones: Kin[], coat: boolean, pack: boolean): BufferGeometry {
  const a = p.geometry.attributes, n = a.position.count, g = new BufferGeometry(), pos = new Float32Array(n * 3), nor = new Int16Array(n * 4), col = new Uint16Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), names: string[] = p.geometry.userData.regions ?? [], plainly = bones.every(([a, b]) => a === b)
  for (let i = 0; i < n; i++) {
    _v.fromBufferAttribute(a.position as BufferAttribute, i).applyMatrix4(M).toArray(pos, i * 3); _v.fromBufferAttribute(a.normal as BufferAttribute, i).transformDirection(M); nor[i * 4] = _v.x * 32767; nor[i * 4 + 1] = _v.y * 32767; nor[i * 4 + 2] = _v.z * 32767
    const r = a._region ? names[a._region.getX(i)] : '', slot = coat && (r === 'top' || r === 'sleeves') ? 0 : pack && r === 'cloak' ? 5 : SLOTS[r] ?? 0; for (let k = 0; k < 3; k++) col[i * 4 + k] = clamp(a.color ? a.color.getComponent(i, k) : 1) * 65535; col[i * 4 + 3] = slot * 65535 / 8
    let sum = 0, left = 255; const by: [number, number][] = []; for (let k = 0; k < 4; k++) { const w = a.skinWeight.getComponent(i, k); sum += w; if (plainly) by.push([bones[a.skinIndex.getComponent(i, k)]?.[0] ?? 0, w]); else for (const b of bones[a.skinIndex.getComponent(i, k)] ?? [0, 0]) { const had = by.find((x) => x[0] === b); if (had) had[1] += w / 2; else by.push([b, w / 2]) } }
    if (!plainly) by.sort((x, y) => y[1] - x[1]); for (let k = 3; k >= 0; k--) { si[i * 4 + k] = by[k]?.[0] ?? 0; const w = k ? Math.round((by[k]?.[1] ?? 0) / (sum || 1) * 255) : left; sw[i * 4 + k] = w; left -= w }
  }
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); if (a.uv) g.setAttribute('uv', a.uv); for (const n of ['gMat', 'aLie', 'aDye']) if (a[n]) g.setAttribute(n, a[n]) /* what a body of the game's own is made of */; g.setAttribute('color', new BufferAttribute(col, 4, true)); g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4, true)); g.setIndex(p.geometry.index); g.computeBoundingSphere(); g.computeBoundingBox(); return g
}

/** Three factors up to 8 in one number: three() in the shader takes them apart. */
const one = (c: number[]) => c.reduce((n, v, i) => n + Math.min(127, Math.round(Math.sqrt(v / 8) * 127)) * 128 ** i, 0)

export class Extras {
  /** Everybody, by number. */ readonly list: Extra[] = []; readonly root = new Object3D(); private stands: Stand[] = []; private figures: Figure[]; private free: number[] = []; private moves = new Map<string, Move>(); private table!: Float32Array; private film!: DataTexture; private poses: Sheet; private mats = new Map<Material, Material>()
  private who: Float32Array<ArrayBuffer>; private rests: Float32Array<ArrayBuffer>; private work?: Work; private on?: { who: GPUBuffer; rests: GPUBuffer }; private half?: Uint16Array<ArrayBuffer>; private turn = 0; /** Which bones are those of the left arm, a bit for each. */ private arm = [0, 0]; private head: number; private rig: Rig; /** Is one of them there at all? */ private near = new Float32Array(0)
  /** From so many metres on they are not drawn. */ far = 220
  constructor(readonly g: Game, readonly names: string[], readonly most: number, moves: string[]) {
    const { gpu } = g.render; this.figures = names.map((n) => figure(g, n)); this.rig = rigFor(g, names[0], g.assets.model(names[0]).root, 'universal'); this.head = this.rig.bones.head; this.rig.names.forEach((n, i) => { if (/^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)\w*_l$/.test(n)) this.arm[i >> 5] = (this.arm[i >> 5] | 1 << (i & 31)) >>> 0 }); this.record(moves)
    this.who = new Float32Array(most * WHO * 4).fill(-1); this.near = new Float32Array(most); this.rests = new Float32Array(names.length * KIND * 4); this.figures.forEach((f, i) => this.rests.set(f.rest, i * KIND * 4)); const webgpu = gpu.card.kind === 'webgpu'
    this.poses = gpu.pictures.sheet('poses of extras', N * 3, most, 'rgba16float', { storage: webgpu, hard: true }); const seen = { ...POSED, uniforms: { poses: { value: this.poses } } }, worn = (m: Material) => { let c = this.mats.get(m); if (!c) { c = m.clone(); (c as any).vertexColors = false; this.mats.set(m, hook(c, seen)) } return c }
    this.root.name = 'extras'; g.scene.add(this.root); for (const f of this.figures) { const s = new Stand(g, this.root, 'extras', f.levels.map((l, i) => ({ off: offAt(([0, 9, 24][i] ?? 60) * (COARSE[g.render.quality.name] ?? 1)), pieces: l.map((p) => ({ geo: p.geo, material: worn(p.mat) })) })), { far: this.far }); s.copies.rows(['iTop', 4], ['iLegs', 4], ['iHair', 4]); s.copies.ball.radius *= 1.15; this.stands.push(s) }
    if (webgpu) {
      const make = (label: string, d: Float32Array<ArrayBuffer>) => { const b = gpu.device.createBuffer({ label, size: d.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); gpu.device.queue.writeBuffer(b, 0, d); return b }; this.on = { who: make('extras', this.who), rests: make('extras at rest', this.rests) }
      this.work = new Work(gpu, { name: 'poses of extras', code: POSE.replace('ARM_0', String(this.arm[0])).replace('ARM_1', String(this.arm[1])), uniforms: { moves: { value: this.film } }, onto: { to: { sheet: this.poses } }, lists: { who: { buffer: this.on.who, type: 'array<vec4f>' }, rests: { buffer: this.on.rests, type: 'array<vec4f>' } } })
    }
  }
  /** Writes all moves into one picture: a line for each moment, a turn for each bone, and where the hips are. */
  private record(names: string[]) {
    const { assets } = this.g, info = assets.manifest['data:rig/universal'] as any, { rig } = this, rows: Float32Array[] = []; let row = 0
    for (const name of new Set(names)) {
      const key = `universal/${info?.moves?.[name] ?? name}`, c = assets.clip(key); if (!c) continue; const b = rig.bake(c, assets.meta('clip', key)), n = Math.max(2, Math.round(b.dur * FPS) + 1), hips = b.p.find((x) => x.bone === 0)?.data, d = new Float32Array(n * (N + 1) * 4)
      for (let f = 0; f < n; f++) { const x = f / (n - 1) * (b.frames - 1), f0 = Math.min(b.frames - 1, Math.floor(x)), f1 = Math.min(b.frames - 1, f0 + 1), k = x - f0; for (let i = 0; i < N; i++) { const o = (f * (N + 1) + i) * 4; if (b.has[i]) { _q.fromArray(b.q, (f0 * N + i) * 4); const p = (f1 * N + i) * 4; for (let j = 0; j < 4; j++) d[o + j] = b.q[(f0 * N + i) * 4 + j] * (1 - k) + b.q[p + j] * k } else for (let j = 0; j < 4; j++) d[o + j] = rig.restQ[i * 4 + j] } const o = (f * (N + 1) + N) * 4; for (let j = 0; j < 3; j++) d[o + j] = hips ? hips[f0 * 3 + j] * (1 - k) + hips[f1 * 3 + j] * k : rig.restP[j] }
      this.moves.set(name, { row, frames: n, dur: b.dur, speed: b.speed, loop: !!(assets.meta('clip', key) as { loop?: boolean } | undefined)?.loop /* whoever has fallen lies there */ }); rows.push(d); row += n
    }
    if (!row) fail('There are no moves for people in this build.', "Write their names in quotes in your code: game({ assets: ['walk', 'idle'] }).")
    this.table = new Float32Array(row * (N + 1) * 4); let at = 0; for (const d of rows) { this.table.set(d, at); at += d.length } const half = Uint16Array.from(this.table, (v) => DataUtils.toHalfFloat(v)); this.film = new DataTexture(half, N + 1, row, RGBAFormat, HalfFloatType); this.film.minFilter = this.film.magFilter = NearestFilter; this.film.generateMipmaps = false; this.film.needsUpdate = true
  }
  /** How long the legs of such a figure are beside those that the moves were made for. */ stride(kind: number) { return this.figures[kind].hips }
  /** Metres to the top of its hat. */ high(kind: number) { return this.figures[kind].high }
  /** Is this move there? */ has(move: string) { return this.moves.has(move) }
  /** Seconds a move takes, and metres per second it walks at its own pace; 0: it stays where it is. */
  about(move: string): Readonly<Move> | undefined { return this.moves.get(move) }
  /** Where the hips of such a figure are in a move, in metres from its feet: for whoever has to sit on something. */
  hips(kind: number, move: string): [number, number, number] { const at = this.most - 1, o = at * WHO * 4, had = this.who.slice(o, o + WHO * 4); this.moment(move, 0, o); this.who[o + 3] = kind; this.who[o + 7] = this.who[o + 8] = this.who[o + 9] = 0; this.who[o + 10] = this.figures[kind].hips; this.who[o + 11] = this.head; this.who[o + 13] = 0; this.pose(at, new Float32Array(N * 12)); this.who.set(had, o); return [this.P[0], this.P[1], this.P[2]] }
  /** Where the left hand of such a figure is while it holds something up as in a move. */
  grasp(kind: number, move: string): [number, number, number] { this.hips(kind, move); const i = this.rig.names.indexOf('hand_l') * 3; return [this.P[i], this.P[i + 1], this.P[i + 2]] }
  /** Metres from the nearest eye, as wide as it sees, in the last picture. */ distance(e: Extra) { return this.near[e.at] }
  /** Where its right hand is just now and how it is turned, for what it holds: after frame(). */
  wrist(e: Extra, out: Matrix4): Matrix4 {
    this.pose(e.at, this.spare); const i = this.rig.names.indexOf('hand_r'), c = Math.cos(e.yaw), s = Math.sin(e.yaw), { P, Q } = this, x = P[i * 3], z = P[i * 3 + 2]
    return out.compose(_v.set(e.x + (c * x + s * z) * e.scale, e.y + P[i * 3 + 1] * e.scale, e.z + (c * z - s * x) * e.scale), _q.fromArray(Q, i * 4).premultiply(_q2.setFromAxisAngle(_v2.set(0, 1, 0), e.yaw)), _v2.setScalar(e.scale))
  }
  private spare = new Float32Array(N * 12)
  /** One more, of the kind-th figure. Nothing if there is no room. */
  add(kind: number, wear: Wear = {}): Extra | undefined {
    const at = this.free.pop() ?? (this.list.length < this.most ? this.list.length : -1); if (at < 0) return; const s = this.stands[kind], e: Extra = { x: 0, y: -1e3, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1, there: 1, move: 'idle', t: 0, rate: 1, was: '', wasT: 0, left: 0, fade: 0.2, look: 0, nod: 0, hold: '', grip: 0, kind, at, slot: s.add(_m.makeScale(0, 0, 0)) }; this.list[at] = e; this.dress(e, wear); return e
  }
  dress(e: Extra, w: Wear) {
    const C = this.stands[e.kind].copies, { colors: has, pack } = this.figures[e.kind], k = (want: Tint | undefined, was: string | undefined): [number, number, number] => { if (want === undefined || !was) return [1, 1, 1]; const a = toColor(want), [r, g, b] = a.toArray(), o = toColor(was).toArray(); return [r / Math.max(o[0], 0.004), g / Math.max(o[1], 0.004), b / Math.max(o[2], 0.004)] }
    C.row(e.slot, 0, ...k(w.top, pack ? has.top : has.cloak ?? has.top), e.at); C.row(e.slot, 1, ...k(w.legs, has.legs), one(k(w.skin, has.skin))); C.row(e.slot, 2, ...k(w.hair, has.hair), one(k(w.gear, pack ? has.cloak : has.hat)))
  }
  /** Makes another move, from its beginning or from a moment of it. */
  play(e: Extra, move: string, fade = 0.2, t = 0) { if (e.move === move || !this.moves.has(move)) return; e.was = e.move; e.wasT = e.t; e.left = 1; e.fade = Math.max(0.01, fade); e.move = move; e.t = t; e.rate = 1 }
  remove(e: Extra) { this.stands[e.kind].remove(e.slot); this.who.fill(-1, e.at * WHO * 4, (e.at + 1) * WHO * 4); this.free.push(e.at); (this.list as (Extra | undefined)[])[e.at] = undefined }
  /** Where a moment of a move lies: the pictures before and after it. */
  private moment(name: string, t: number, o: number) { const m = this.moves.get(name) ?? this.moves.values().next().value!, x = (m.loop ? ((t % m.dur) + m.dur) % m.dur : clamp(t, 0, m.dur)) / m.dur * (m.frames - 1), f = Math.min(m.frames - 2, Math.floor(x)); this.who[o] = m.row + f; this.who[o + 1] = m.row + f + 1; this.who[o + 2] = x - f }
  /** Call it once a picture, after they have been moved. */
  frame(dt: number) {
    const { g, who, list, near } = this, eyes = g.render.eyes.list, low = g.render.quality.name === 'low', far = this.far * g.render.quality.view * (low ? 0.6 : 1); let n = 0
    for (const s of this.stands) s.copies.far = far
    for (const e of list) {
      if (!e) continue; e.t += dt * e.rate; if (e.left > 0) { e.wasT += dt; e.left = Math.max(0, e.left - dt / e.fade) } let d = Infinity; for (const { at: p, three, coarse } of eyes) d = Math.min(d, Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z) * three.fov / 60 * coarse); near[e.at] = d; const o = e.at * WHO * 4, gone = d > far || e.there <= 0, s = this.stands[e.kind]
      if (gone) { if (who[o + 3] >= 0) { who[o + 3] = -1; s.set(e.slot, _m.makeScale(0, 0, 0)) } continue } const cy = Math.cos(e.yaw), sy = Math.sin(e.yaw), S = e.scale, M = _m.elements
      if (e.pitch || e.roll) { _m.makeRotationFromQuaternion(_q.setFromAxisAngle(_v.set(0, 1, 0), e.yaw).multiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), e.pitch)).multiply(_q2.setFromAxisAngle(_v.set(0, 0, 1), e.roll))); for (let i = 0; i < 12; i++) M[i] *= S } else { M[0] = cy * S; M[1] = 0; M[2] = -sy * S; M[3] = 0; M[4] = 0; M[5] = S; M[6] = 0; M[7] = 0; M[8] = sy * S; M[9] = 0; M[10] = cy * S; M[11] = 0; M[15] = 1 } M[12] = e.x; M[13] = e.y; M[14] = e.z
      s.set(e.slot, _m); if (e.there < 1) s.copies.put(e.slot, 27, 0.25 + 0.75 * e.there); this.moment(e.move, e.t, o); who[o + 3] = e.kind; const k = e.left * e.left * (3 - 2 * e.left); if (k > 0) this.moment(e.was, e.wasT, o + 4); who[o + 7] = k; who[o + 8] = clamp(e.look, -1.25, 1.25); who[o + 9] = clamp(e.nod, -0.6, 0.6); who[o + 10] = this.figures[e.kind].hips; who[o + 11] = this.head; who[o + 13] = e.grip; if (e.grip > 0) who[o + 12] = this.moves.get(e.hold)?.row ?? 0; n = Math.max(n, e.at + 1)
    }
    if (!n) return; const { gpu } = g.render, W = this.work; if (W?.ready) { gpu.device.queue.writeBuffer(gpu.here(this.on!.who), 0, who, 0, n * WHO * 4); if (this.card !== gpu.device) { this.card = gpu.device; gpu.device.queue.writeBuffer(gpu.here(this.on!.rests), 0, this.rests) } W.run(n); return } this.hand(n)
  }
  private card?: GPUDevice
  // ---- the same on the processor ----
  private Q = new Float32Array(N * 4); private P = new Float32Array(N * 3)
  /** Poses those who are near, and in turns those who are not. */
  private hand(n: number) {
    const { gpu } = this.g.render, W = N * 3 * 4, h = this.half ??= new Uint16Array(this.most * W); this.turn++; let a = n, b = 0; for (let i = 0; i < n; i++) { if (this.who[i * WHO * 4 + 3] < 0 || (this.turn + i) % (this.near[i] < 14 ? 1 : this.near[i] < 40 ? 2 : 4) && h[i * W + 5]) continue; this.pose(i, h, i * W); a = Math.min(a, i); b = Math.max(b, i + 1) }
    if (b > a) gpu.device.queue.writeTexture({ texture: this.poses.tex, origin: [0, a] }, h.subarray(a * W, b * W), { bytesPerRow: W * 2, rowsPerImage: b - a }, [N * 3, b - a])
  }
  /** @internal Three rows for every bone of the i-th of them, as numbers or as half ones. */
  pose(i: number, out: Uint16Array | Float32Array, at = 0) {
    const { who: w, table: T, rests: R, Q, P } = this, o = i * WHO * 4, L = (N + 1) * 4, a0 = w[o] * L, a1 = w[o + 1] * L, ak = w[o + 2], b0 = w[o + 4] * L, b1 = w[o + 5] * L, bk = w[o + 6], k = w[o + 7], first = w[o + 3] * KIND * 4, half = out instanceof Uint16Array
    const near = (s: number, t: number, u: number, x: number[]) => { const d = T[s] * T[t] + T[s + 1] * T[t + 1] + T[s + 2] * T[t + 2] + T[s + 3] * T[t + 3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) x[j] = T[s + j] + (T[t + j] * d - T[s + j]) * u }
    for (let b = 0; b < N; b++) {
      near(a0 + b * 4, a1 + b * 4, ak, _a); if (k > 0) { near(b0 + b * 4, b1 + b * 4, bk, _b); const d = _a[0] * _b[0] + _a[1] * _b[1] + _a[2] * _b[2] + _a[3] * _b[3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) _a[j] += (_b[j] * d - _a[j]) * k } if (w[o + 13] > 0 && this.arm[b >> 5] >>> (b & 31) & 1) { const h = w[o + 12] * L + b * 4, d = _a[0] * T[h] + _a[1] * T[h + 1] + _a[2] * T[h + 2] + _a[3] * T[h + 3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) _a[j] += (T[h + j] * d - _a[j]) * w[o + 13] } const l = 1 / Math.hypot(_a[0], _a[1], _a[2], _a[3]), qx = _a[0] * l, qy = _a[1] * l, qz = _a[2] * l, qw = _a[3] * l
      const r = first + b * 16, up = R[r + 3]; let px = R[r], py = R[r + 1], pz = R[r + 2]; if (!b) { const h = (j: number) => { let v = T[a0 + N * 4 + j] * (1 - ak) + T[a1 + N * 4 + j] * ak; if (k > 0) v += (T[b0 + N * 4 + j] * (1 - bk) + T[b1 + N * 4 + j] * bk - v) * k; return v * w[o + 10] }; px = h(0); py = h(1); pz = h(2) }
      const S = up < 0 ? R : Q, s = up < 0 ? first + N * 16 : up * 4, ax = S[s], ay = S[s + 1], az = S[s + 2], aw = S[s + 3]; let x = aw * qx + ax * qw + ay * qz - az * qy, y = aw * qy - ax * qz + ay * qw + az * qx, z = aw * qz + ax * qy - ay * qx + az * qw, v = aw * qw - ax * qx - ay * qy - az * qz
      const tx = 2 * (ay * pz - az * py), ty = 2 * (az * px - ax * pz), tz = 2 * (ax * py - ay * px), bx = up < 0 ? R[s + 4] : P[up * 3], by = up < 0 ? R[s + 5] : P[up * 3 + 1], bz = up < 0 ? R[s + 6] : P[up * 3 + 2]; P[b * 3] = bx + px + aw * tx + ay * tz - az * ty; P[b * 3 + 1] = by + py + aw * ty + az * tx - ax * tz; P[b * 3 + 2] = bz + pz + aw * tz + ax * ty - ay * tx
      if (b === w[o + 11] && (w[o + 8] || w[o + 9])) { _q.setFromAxisAngle(_v.set(0, 1, 0), w[o + 8]).multiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), w[o + 9])).multiply(_q3.set(x, y, z, v)); x = _q.x; y = _q.y; z = _q.z; v = _q.w } Q[b * 4] = x; Q[b * 4 + 1] = y; Q[b * 4 + 2] = z; Q[b * 4 + 3] = v
      const xx = x * x * 2, yy = y * y * 2, zz = z * z * 2, xy = x * y * 2, xz = x * z * 2, yz = y * z * 2, wx = v * x * 2, wy = v * y * 2, wz = v * z * 2, m0 = 1 - yy - zz, m1 = xy - wz, m2 = xz + wy, m3 = xy + wz, m4 = 1 - xx - zz, m5 = yz - wx, m6 = xz - wy, m7 = yz + wx, m8 = 1 - xx - yy
      for (let c = 0; c < 4; c++) { const i0 = R[r + 4 + c], i1 = R[r + 8 + c], i2 = R[r + 12 + c], e = at + b * 12 + c, u0 = m0 * i0 + m1 * i1 + m2 * i2 + (c === 3 ? P[b * 3] : 0), u1 = m3 * i0 + m4 * i1 + m5 * i2 + (c === 3 ? P[b * 3 + 1] : 0), u2 = m6 * i0 + m7 * i1 + m8 * i2 + (c === 3 ? P[b * 3 + 2] : 0); if (half) { out[e] = DataUtils.toHalfFloat(u0); out[e + 4] = DataUtils.toHalfFloat(u1); out[e + 8] = DataUtils.toHalfFloat(u2) } else { out[e] = u0; out[e + 4] = u1; out[e + 8] = u2 } }
    }
  }
  /** @internal The meshes that draw them, for g.prepare and tests. */ get meshes(): Mesh[] { return this.stands.flatMap((s) => s.meshes as Mesh[]) }
  dispose() { for (const s of this.stands) s.end(); for (const m of this.mats.values()) m.dispose(); this.root.removeFromParent(); this.work?.dispose(); if (this.on) for (const b of [this.on.who, this.on.rests]) this.g.render.gpu.here(b).destroy(); this.film.dispose(); this.poses.dispose() }
}
const _a = [0, 0, 0, 0], _b = [0, 0, 0, 0], _v2 = new Vector3(), _q2 = new Quaternion(), _q3 = new Quaternion()
